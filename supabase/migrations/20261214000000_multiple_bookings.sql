-- Satu akun (penyewa atau pemilik kos) boleh memesan beberapa kamar, di kos yang sama atau berbeda.
-- Pemilik kos tetap hanya di kosnya sendiri (dijaga trigger 20261211000000).
-- Sama dengan create_booking di 20261210000000; hanya batas "satu booking per kos" yang dibuang.
-- Jalankan sesudah 20261210000000. Aman dijalankan ulang. Jangan jalankan ulang 20261210000000 sesudahnya.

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
  IF NOT public.can_book() THEN
    RAISE EXCEPTION 'Akun ini tidak bisa dipakai menyewa. Pengelola dan admin harus memakai email lain.' USING ERRCODE = '42501';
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
  -- Satu akun boleh memesan beberapa kamar; tiap booking punya bukti bayar dan persetujuan sendiri.
  IF EXISTS (SELECT 1 FROM public.bookings WHERE user_id = v_uid AND room_id = p_room_id
             AND status = 'pending' AND proof_path IS NOT NULL) THEN
    RAISE EXCEPTION 'Anda sudah mengirim bukti untuk kamar ini. Tunggu verifikasi pengelola.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE room_id = p_room_id AND status = 'pending' AND proof_path IS NOT NULL) THEN
    RAISE EXCEPTION 'Kamar ini sudah dibooking orang lain.' USING ERRCODE = '22023';
  END IF;
  -- Booking kamar yang sama yang belum dibayar diganti pilihan yang baru.
  DELETE FROM public.bookings
  WHERE user_id = v_uid AND room_id = p_room_id AND status = 'pending' AND proof_path IS NULL;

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
