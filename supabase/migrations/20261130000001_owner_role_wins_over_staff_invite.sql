-- Pastikan dua akun pemilik selalu menjadi owner, walaupun emailnya masih
-- terdaftar sebagai pengelola/staf aktif di tenant_staffs. Aman dijalankan ulang.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role user_role := 'owner'::user_role;
BEGIN
  IF lower(trim(new.email)) IN ('rizkiyfebriyanto@gmail.com', 'rizkydurfeb976@gmail.com') THEN
    v_role := 'owner'::user_role;
  ELSIF public.is_staff_invited(new.email) THEN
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

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'auth.users'::regclass
      AND tgname = 'on_auth_user_created'
      AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
  END IF;
END;
$$;

-- Hapus jejak undangan lama supaya helper akses staf tidak menimpa kepemilikan.
DELETE FROM public.tenant_staffs
WHERE lower(trim(email)) IN ('rizkiyfebriyanto@gmail.com', 'rizkydurfeb976@gmail.com');

-- Pastikan profil kedua akun tetap owner.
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
