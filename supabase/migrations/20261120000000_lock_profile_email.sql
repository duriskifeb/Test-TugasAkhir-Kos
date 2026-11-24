-- Email di tabel profiles dipakai sebagai kunci otorisasi pengelola kos
-- (tenant_staffs di-join lewat profiles.email). Karena itu email tidak boleh
-- diubah sendiri oleh user, kalau tidak akun biasa bisa menyamar sebagai staf.
--
-- Service role / SQL Editor (auth.uid() NULL) dan admin tetap boleh mengubah,
-- misalnya untuk memperbaiki data lama.

CREATE OR REPLACE FUNCTION public.protect_profile_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'Email profil hanya dapat diubah oleh administrator.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_protect_email ON public.profiles;
CREATE TRIGGER profiles_protect_email
  BEFORE U  PDATE OF email ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_email();
