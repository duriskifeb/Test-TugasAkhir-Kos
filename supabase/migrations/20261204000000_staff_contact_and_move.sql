-- Nomor WhatsApp pengelola, pemindahan pengelola antar cabang, dan kontak kos yang mengikuti penugasan.
-- Jalankan setelah 20261203000000. Aman dijalankan ulang.

ALTER TABLE public.tenant_staffs ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.tenant_staffs DROP CONSTRAINT IF EXISTS tenant_staffs_phone_format;
ALTER TABLE public.tenant_staffs ADD CONSTRAINT tenant_staffs_phone_format CHECK (phone IS NULL OR phone ~ '^[0-9+() -]{8,20}$');

-- Pemilik boleh mengubah nomor dan memindahkan pengelola, hanya di antara cabang miliknya sendiri.
DROP POLICY IF EXISTS "Owners can update staffs" ON public.tenant_staffs;
CREATE POLICY "Owners can update staffs"
  ON public.tenant_staffs FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = tenant_staffs.tenant_id AND t.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = tenant_staffs.tenant_id AND t.owner_id = auth.uid()));

-- Nomor yang dihubungi penyewa: pengelola aktif kos itu (yang paling lama terdaftar), kalau tidak ada, nomor kos.
CREATE OR REPLACE FUNCTION public.kos_contact_source(p_tenant_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT s.phone FROM public.tenant_staffs s
      WHERE s.tenant_id = p_tenant_id AND s.status = 'active'
        AND length(regexp_replace(COALESCE(s.phone, ''), '[^0-9]', '', 'g')) >= 9
      ORDER BY s.created_at LIMIT 1),
    (SELECT p.content->>'whatsappNumber' FROM public.page_sections p
      WHERE p.tenant_id = p_tenant_id AND p.section_type = 'features'
        AND length(regexp_replace(COALESCE(p.content->>'whatsappNumber', ''), '[^0-9]', '', 'g')) >= 9
      LIMIT 1)
  )
$$;
REVOKE ALL ON FUNCTION public.kos_contact_source(UUID) FROM PUBLIC, anon, authenticated;

-- Hanya menjawab ada atau tidak, tanpa membocorkan nomornya.
CREATE OR REPLACE FUNCTION public.kos_has_contact(p_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.kos_contact_source(p_tenant_id) IS NOT NULL
$$;
GRANT EXECUTE ON FUNCTION public.kos_has_contact(UUID) TO anon, authenticated;

-- Nomornya hanya untuk orang yang punya booking atau sewa di kos itu.
CREATE OR REPLACE FUNCTION public.kos_contact(p_tenant_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.kos_contact_source(p_tenant_id)
  WHERE EXISTS (SELECT 1 FROM public.bookings WHERE boarding_house_id = p_tenant_id AND user_id = auth.uid())
     OR EXISTS (SELECT 1 FROM public.renters WHERE tenant_id = p_tenant_id AND user_id = auth.uid())
$$;
REVOKE ALL ON FUNCTION public.kos_contact(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kos_contact(UUID) TO authenticated;

-- Sama dengan create_booking di 20261203000000, ditambah syarat kos punya nomor yang bisa dihubungi.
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
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid AND role = 'renter') AND NOT public.is_booking_tester() THEN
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
  IF NOT public.kos_has_contact(v_room.boarding_house_id) THEN
    RAISE EXCEPTION 'Kos ini belum bisa menerima booking karena nomor WhatsApp belum diisi.' USING ERRCODE = '22023';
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
