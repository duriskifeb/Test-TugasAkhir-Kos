-- Booking dengan jenis sewa (harian, mingguan, bulanan, tahunan), nominal berkode unik, dan bukti bayar.
-- Aman dijalankan ulang. Tidak ada payment gateway: pemilik/pengelola mencocokkan sendiri mutasi rekeningnya.
--
-- Juga menutup celah: kebijakan lama "Allow public to submit bookings" (WITH CHECK true) membolehkan siapa pun,
-- tanpa akun, memasukkan booking lewat API, termasuk yang langsung berstatus approved.

-- ====================================================================
-- 1. Kolom baru
-- ====================================================================
-- Harga per jenis sewa. Kosong = dihitung dari harga bulanan (lihat rent_period_price).
ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS price_daily NUMERIC(12,2) CHECK (price_daily > 0),
  ADD COLUMN IF NOT EXISTS price_weekly NUMERIC(12,2) CHECK (price_weekly > 0),
  ADD COLUMN IF NOT EXISTS price_yearly NUMERIC(12,2) CHECK (price_yearly > 0);

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rent_period TEXT CHECK (rent_period IN ('harian', 'mingguan', 'bulanan', 'tahunan')),
  ADD COLUMN IF NOT EXISTS rent_count INTEGER CHECK (rent_count > 0),
  ADD COLUMN IF NOT EXISTS period_price NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS total_price NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS unique_code INTEGER,
  ADD COLUMN IF NOT EXISTS amount_payable NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS proof_path TEXT,
  ADD COLUMN IF NOT EXISTS proof_submitted_at TIMESTAMPTZ;

ALTER TABLE public.renters
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rent_period TEXT,
  ADD COLUMN IF NOT EXISTS check_out_date DATE;

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS proof_path TEXT,
  ADD COLUMN IF NOT EXISTS unique_code INTEGER;

-- ====================================================================
-- 2. Fungsi bantu
-- ====================================================================
-- Rumus yang sama dipakai di tampilan (src/lib/rent.ts).
CREATE OR REPLACE FUNCTION public.rent_period_price(
  p_monthly NUMERIC, p_daily NUMERIC, p_weekly NUMERIC, p_yearly NUMERIC, p_period TEXT
)
RETURNS NUMERIC
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_period
    WHEN 'harian' THEN COALESCE(p_daily, GREATEST(round(p_monthly / 30, -3), 1000))
    WHEN 'mingguan' THEN COALESCE(p_weekly, GREATEST(round(p_monthly / 4, -3), 1000))
    WHEN 'bulanan' THEN p_monthly
    WHEN 'tahunan' THEN COALESCE(p_yearly, p_monthly * 12)
  END
$$;

-- Kode 1-999 sehingga nominalnya tidak sama dengan tagihan lain yang masih menunggu di kos yang sama.
CREATE OR REPLACE FUNCTION public.new_unique_code(p_tenant_id UUID, p_base NUMERIC)
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_code INTEGER;
BEGIN
  FOR i IN 1..60 LOOP
    v_code := 1 + floor(random() * 999)::INTEGER;
    EXIT WHEN NOT EXISTS (
        SELECT 1 FROM public.bookings
        WHERE boarding_house_id = p_tenant_id AND status = 'pending' AND amount_payable = p_base + v_code
      ) AND NOT EXISTS (
        SELECT 1 FROM public.payments
        WHERE tenant_id = p_tenant_id AND status <> 'paid' AND amount = p_base + v_code
      );
  END LOOP;
  RETURN v_code;
END;
$$;

-- Kamar yang bukti bayarnya sudah dikirim dan menunggu verifikasi: ditampilkan "Sudah dibooking".
-- Hanya mengembalikan id kamar, tidak ada data penyewa, jadi aman untuk halaman publik.
CREATE OR REPLACE FUNCTION public.held_rooms(p_tenant_id UUID)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT room_id FROM public.bookings
  WHERE boarding_house_id = p_tenant_id AND status = 'pending' AND proof_path IS NOT NULL
$$;

-- ====================================================================
-- 3. Membuat booking (satu-satunya jalan memasukkan booking)
-- ====================================================================
CREATE OR REPLACE FUNCTION public.create_booking(
  p_room_id UUID, p_period TEXT, p_count INTEGER, p_check_in DATE, p_name TEXT, p_phone TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_room public.rooms%ROWTYPE;
  v_max INTEGER;
  v_price NUMERIC;
  v_due NUMERIC;
  v_code INTEGER;
  v_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Silakan masuk atau buat akun penyewa terlebih dahulu.' USING ERRCODE = '28000';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid AND role = 'renter') THEN
    RAISE EXCEPTION 'Akun ini bukan akun penyewa. Gunakan email lain untuk menyewa.' USING ERRCODE = '42501';
  END IF;

  v_max := CASE p_period WHEN 'harian' THEN 30 WHEN 'mingguan' THEN 12 WHEN 'bulanan' THEN 12 WHEN 'tahunan' THEN 3 END;
  IF v_max IS NULL OR p_count IS NULL OR p_count < 1 OR p_count > v_max THEN
    RAISE EXCEPTION 'Jenis atau lama sewa tidak sesuai.' USING ERRCODE = '22023';
  END IF;
  IF p_check_in IS NULL OR p_check_in < current_date OR p_check_in > current_date + 365 THEN
    RAISE EXCEPTION 'Tanggal masuk tidak sesuai. Pilih hari ini sampai satu tahun ke depan.' USING ERRCODE = '22023';
  END IF;
  IF char_length(trim(COALESCE(p_name, ''))) NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'Nama lengkap wajib diisi.' USING ERRCODE = '22023';
  END IF;
  IF COALESCE(p_phone, '') !~ '^[0-9+() -]{8,20}$' THEN
    RAISE EXCEPTION 'Nomor WhatsApp tidak sesuai.' USING ERRCODE = '22023';
  END IF;

  SELECT r.* INTO v_room
  FROM public.rooms r
  JOIN public.tenants t ON t.id = r.boarding_house_id AND t.status = 'VERIFIED'
  WHERE r.id = p_room_id AND r.deleted_at IS NULL
  FOR UPDATE OF r;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kamar tidak ditemukan.' USING ERRCODE = '22023';
  END IF;
  IF v_room.status <> 'available' THEN
    RAISE EXCEPTION 'Kamar ini sudah terisi atau sedang diperbaiki.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE room_id = p_room_id AND status = 'pending' AND proof_path IS NOT NULL) THEN
    RAISE EXCEPTION 'Kamar ini sudah dibooking orang lain.' USING ERRCODE = '22023';
  END IF;

  -- Satu email boleh menyewa di beberapa kos, tetapi hanya satu sewa berjalan di kos yang sama.
  IF EXISTS (SELECT 1 FROM public.renters WHERE user_id = v_uid AND tenant_id = v_room.boarding_house_id AND status = 'active') THEN
    RAISE EXCEPTION 'Anda masih menyewa kamar di kos ini.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE user_id = v_uid AND boarding_house_id = v_room.boarding_house_id
             AND status = 'pending' AND proof_path IS NOT NULL) THEN
    RAISE EXCEPTION 'Anda sudah punya booking di kos ini yang menunggu verifikasi.' USING ERRCODE = '22023';
  END IF;
  -- Booking lama yang belum dibayar diganti pilihan yang baru.
  DELETE FROM public.bookings
  WHERE user_id = v_uid AND boarding_house_id = v_room.boarding_house_id AND status = 'pending' AND proof_path IS NULL;

  v_price := public.rent_period_price(v_room.price, v_room.price_daily, v_room.price_weekly, v_room.price_yearly, p_period);
  -- Harian dan mingguan dibayar penuh; bulanan dan tahunan dibayar per periode.
  v_due := CASE WHEN p_period IN ('harian', 'mingguan') THEN v_price * p_count ELSE v_price END;
  v_code := public.new_unique_code(v_room.boarding_house_id, v_due);

  INSERT INTO public.bookings (
    boarding_house_id, room_id, user_id, renter_name, renter_phone, renter_email, planned_check_in, status,
    rent_period, rent_count, period_price, total_price, unique_code, amount_payable
  )
  VALUES (
    v_room.boarding_house_id, v_room.id, v_uid, trim(p_name), trim(p_phone),
    (SELECT email FROM auth.users WHERE id = v_uid), p_check_in, 'pending',
    p_period, p_count, v_price, v_price * p_count, v_code, v_due + v_code
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- ====================================================================
-- 4. Mengirim bukti bayar
-- ====================================================================
CREATE OR REPLACE FUNCTION public.submit_payment_proof(p_booking_id UUID, p_path TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_booking public.bookings%ROWTYPE;
BEGIN
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking tidak ditemukan.' USING ERRCODE = '22023';
  END IF;
  IF v_booking.status <> 'pending' THEN
    RAISE EXCEPTION 'Booking ini sudah diproses.' USING ERRCODE = '22023';
  END IF;
  IF v_booking.proof_path IS NOT NULL THEN
    RAISE EXCEPTION 'Bukti pembayaran sudah dikirim.' USING ERRCODE = '22023';
  END IF;
  IF v_booking.created_at < now() - INTERVAL '24 hours' THEN
    RAISE EXCEPTION 'Booking ini sudah kedaluwarsa. Silakan booking ulang.' USING ERRCODE = '22023';
  END IF;
  -- Berkas harus berada di folder penyewa sendiri dan benar-benar sudah terunggah.
  IF p_path IS NULL OR p_path NOT LIKE v_uid::TEXT || '/%' OR p_path LIKE '%..%'
     OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'payment-proofs' AND name = p_path) THEN
    RAISE EXCEPTION 'Berkas bukti belum terunggah.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE proof_path = p_path) THEN
    RAISE EXCEPTION 'Berkas bukti sudah dipakai.' USING ERRCODE = '22023';
  END IF;

  -- Baris kamar dikunci agar dua orang tidak bisa menahan kamar yang sama sekaligus.
  PERFORM 1 FROM public.rooms WHERE id = v_booking.room_id AND status = 'available' AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR EXISTS (SELECT 1 FROM public.bookings WHERE room_id = v_booking.room_id AND status = 'pending'
                          AND proof_path IS NOT NULL AND id <> v_booking.id) THEN
    RAISE EXCEPTION 'Kamar ini baru saja diambil orang lain. Kalau sudah transfer, hubungi pemilik lewat WhatsApp.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.bookings SET proof_path = p_path, proof_submitted_at = now(), updated_at = now() WHERE id = p_booking_id;
END;
$$;

-- ====================================================================
-- 5. Menyetujui booking: penghuni, kamar terisi, pembayaran pertama lunas, tagihan berikutnya
-- ====================================================================
CREATE OR REPLACE FUNCTION public.approve_booking(p_booking_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_booking public.bookings%ROWTYPE;
    v_renter_id UUID;
    v_rent DECIMAL(12,2);
    v_step INTERVAL;
    v_code INTEGER;
BEGIN
    SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Booking tidak ditemukan.';
    END IF;
    IF v_booking.status <> 'pending' THEN
        RAISE EXCEPTION 'Booking sudah diproses.';
    END IF;
    IF v_booking.rent_period IS NOT NULL AND v_booking.proof_path IS NULL THEN
        RAISE EXCEPTION 'Penyewa belum mengunggah bukti pembayaran.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.rooms WHERE id = v_booking.room_id AND status = 'available') THEN
        RAISE EXCEPTION 'Kamar sudah tidak tersedia.';
    END IF;

    UPDATE public.bookings SET status = 'approved', updated_at = now() WHERE id = p_booking_id;

    v_step := CASE v_booking.rent_period
        WHEN 'harian' THEN INTERVAL '1 day'
        WHEN 'mingguan' THEN INTERVAL '7 days'
        WHEN 'tahunan' THEN INTERVAL '1 year'
        ELSE INTERVAL '1 month'
    END;

    INSERT INTO public.renters (tenant_id, room_id, full_name, phone_number, check_in_date, status,
                                user_id, rent_period, check_out_date)
    VALUES (v_booking.boarding_house_id, v_booking.room_id, v_booking.renter_name,
            v_booking.renter_phone, v_booking.planned_check_in, 'active',
            v_booking.user_id, COALESCE(v_booking.rent_period, 'bulanan'),
            CASE WHEN v_booking.rent_count IS NOT NULL THEN (v_booking.planned_check_in + v_step * v_booking.rent_count)::DATE END)
    RETURNING id, monthly_rent_snapshot INTO v_renter_id, v_rent;

    UPDATE public.rooms SET status = 'occupied' WHERE id = v_booking.room_id;

    IF v_booking.rent_period IS NULL THEN
        -- Booking lama (tanpa jenis sewa): tagihan pertama jatuh tempo 7 hari setelah check-in, seperti sebelumnya.
        INSERT INTO public.payments (tenant_id, renter_id, amount, due_date, status)
        VALUES (v_booking.boarding_house_id, v_renter_id, COALESCE(v_rent, 0), v_booking.planned_check_in + 7, 'unpaid');
    ELSE
        -- Buktinya sudah diperiksa saat booking diterima, jadi pembayaran pertama tercatat lunas.
        INSERT INTO public.payments (tenant_id, renter_id, amount, due_date, status, paid_at, proof_path, unique_code)
        VALUES (v_booking.boarding_house_id, v_renter_id, v_booking.amount_payable, v_booking.planned_check_in,
                'paid', now(), v_booking.proof_path, v_booking.unique_code);

        IF v_booking.rent_period IN ('bulanan', 'tahunan') THEN
            FOR i IN 1..(v_booking.rent_count - 1) LOOP
                v_code := public.new_unique_code(v_booking.boarding_house_id, v_booking.period_price);
                INSERT INTO public.payments (tenant_id, renter_id, amount, due_date, status, unique_code)
                VALUES (v_booking.boarding_house_id, v_renter_id, v_booking.period_price + v_code,
                        (v_booking.planned_check_in + v_step * i)::DATE, 'unpaid', v_code);
            END LOOP;
        END IF;
    END IF;

    -- Pengajuan lain untuk kamar yang sama tidak bisa diterima lagi.
    UPDATE public.bookings SET status = 'rejected', updated_at = now()
    WHERE room_id = v_booking.room_id AND status = 'pending' AND id <> p_booking_id;

    RETURN v_renter_id;
END;
$$;

-- Penghuni pindah keluar: tagihan yang belum jatuh tempo tidak ditagih lagi.
CREATE OR REPLACE FUNCTION public.drop_future_bills()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.payments WHERE renter_id = NEW.id AND status <> 'paid' AND due_date > current_date;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS renters_drop_future_bills ON public.renters;
CREATE TRIGGER renters_drop_future_bills
  AFTER UPDATE OF status ON public.renters
  FOR EACH ROW WHEN (OLD.status = 'active' AND NEW.status <> 'active')
  EXECUTE FUNCTION public.drop_future_bills();

-- ====================================================================
-- 6. Hak akses
-- ====================================================================
DROP POLICY IF EXISTS "Allow public to submit bookings" ON public.bookings;
DROP POLICY IF EXISTS "Renter can view own bookings" ON public.bookings;
CREATE POLICY "Renter can view own bookings"
  ON public.bookings FOR SELECT TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON FUNCTION public.create_booking(UUID, TEXT, INTEGER, DATE, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_booking(UUID, TEXT, INTEGER, DATE, TEXT, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.submit_payment_proof(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_payment_proof(UUID, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.approve_booking(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_booking(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.new_unique_code(UUID, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.new_unique_code(UUID, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.held_rooms(UUID) TO anon, authenticated;

-- ====================================================================
-- 7. Penyimpanan bukti bayar: privat, hanya gambar, maksimal 5 MB
-- ====================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('payment-proofs', 'payment-proofs', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "payment_proofs_insert_own_folder" ON storage.objects;
CREATE POLICY "payment_proofs_insert_own_folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'payment-proofs' AND (storage.foldername(name))[1] = auth.uid()::TEXT);

-- Dibaca penyewa pengunggah, serta pemilik/pengelola kos yang booking atau tagihannya memakai berkas itu.
-- (Kebijakan bookings dan payments sudah membatasi baris yang boleh dilihat pemilik/pengelola.)
DROP POLICY IF EXISTS "payment_proofs_select" ON storage.objects;
CREATE POLICY "payment_proofs_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'payment-proofs' AND (
      (storage.foldername(name))[1] = auth.uid()::TEXT
      OR EXISTS (SELECT 1 FROM public.bookings b WHERE b.proof_path = storage.objects.name)
      OR EXISTS (SELECT 1 FROM public.payments p WHERE p.proof_path = storage.objects.name)
    )
  );

-- Hanya berkas yang belum dipakai (unggahan batal) yang boleh dihapus pengunggahnya.
DROP POLICY IF EXISTS "payment_proofs_delete_unused" ON storage.objects;
CREATE POLICY "payment_proofs_delete_unused"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'payment-proofs' AND (storage.foldername(name))[1] = auth.uid()::TEXT
    AND NOT EXISTS (SELECT 1 FROM public.bookings b WHERE b.proof_path = storage.objects.name)
  );
