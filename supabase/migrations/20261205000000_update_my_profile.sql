-- Pemilik dan pengelola mengubah nama dan nomor telepon sendiri.
-- Jalankan setelah 20261204000000. Aman dijalankan ulang.

CREATE OR REPLACE FUNCTION public.update_my_profile(p_name TEXT, p_phone TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_name TEXT := trim(COALESCE(p_name, ''));
  v_phone TEXT := NULLIF(trim(COALESCE(p_phone, '')), '');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesi berakhir. Silakan masuk lagi.' USING ERRCODE = '28000';
  END IF;
  IF char_length(v_name) NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'Nama lengkap wajib diisi, 2 sampai 100 huruf.' USING ERRCODE = '22023';
  END IF;
  IF v_phone IS NOT NULL AND v_phone !~ '^[0-9+() -]{8,20}$' THEN
    RAISE EXCEPTION 'Nomor telepon tidak sesuai. Isi 8 sampai 20 angka.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.profiles SET full_name = v_name, phone = v_phone, updated_at = now() WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil tidak ditemukan.' USING ERRCODE = '22023';
  END IF;

  -- Pengelola: data yang sama dipakai di Kelola Akun Staf dan WhatsApp penyewa.
  -- Pemilik yang sudah punya kos tetap dianggap pemilik (sama seperti aplikasi), jadi dilewati.
  -- Email diambil dari auth.users, bukan profiles.email yang bisa diubah kalau pengunci email belum terpasang.
  UPDATE public.tenant_staffs s SET name = v_name, phone = v_phone
  FROM auth.users u
  WHERE u.id = v_uid AND s.status = 'active' AND lower(trim(s.email)) = lower(trim(u.email))
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p JOIN public.tenants t ON t.owner_id = p.id
      WHERE p.id = v_uid AND p.role = 'owner'
    );
END;
$$;
REVOKE ALL ON FUNCTION public.update_my_profile(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_profile(TEXT, TEXT) TO authenticated;
