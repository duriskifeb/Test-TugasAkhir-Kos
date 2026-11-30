-- Peran default pemilik kos untuk akun register/Google, dan penetapan dua akun pemilik.
-- Aman dijalankan ulang. Peran admin, staf, dan penyewa yang sudah ada tidak diubah.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role user_role := 'owner'::user_role;
BEGIN
  -- Undangan pengelola dan pendaftaran penyewa tetap dihormati; selainnya owner.
  IF public.is_staff_invited(new.email) THEN
    v_role := 'staff'::user_role;
  ELSIF new.raw_user_meta_data->>'role' = 'renter' THEN
    v_role := 'renter'::user_role;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone, role)
  VALUES (
    new.id,
    new.email,
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'phone',
    v_role
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN new;
END;
$$;

-- Pastikan trigger pembuat profil terpasang, tanpa duplikat trigger lama.
DO $$
DECLARE
  t RECORD;
BEGIN
  FOR t IN
    SELECT tgname
    FROM pg_trigger
    WHERE tgrelid = 'auth.users'::regclass
      AND NOT tgisinternal
      AND tgfoid = 'public.handle_new_user'::regproc
  LOOP
    EXECUTE format('DROP TRIGGER %I ON auth.users', t.tgname);
  END LOOP;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Dua akun pemilik kos: paksa role owner, buat profilnya bila belum ada.
-- Dijalankan lewat SQL Editor/service role, jadi trigger proteksi role mengizinkan.
INSERT INTO public.profiles (id, email, full_name, phone, role)
SELECT
  u.id,
  u.email,
  u.raw_user_meta_data->>'full_name',
  u.raw_user_meta_data->>'phone',
  'owner'::user_role
FROM auth.users u
WHERE lower(trim(u.email)) IN ('rizkiyfebriyanto@gmail.com', 'rizkydurfeb976@gmail.com')
ON CONFLICT (id) DO UPDATE SET role = 'owner'::user_role;
