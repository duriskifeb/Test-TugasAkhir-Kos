-- Suspend benar-benar memblokir akun, dan bisa dipulihkan. Data kos, penyewa, dan tagihan tidak dihapus.
-- Jalankan setelah 20261211000000. Aman dijalankan ulang.

-- 1. Tanda suspend hanya bisa diubah admin. Tanpa ini pemilik akun bisa membuka blokirnya sendiri.
CREATE OR REPLACE FUNCTION public.protect_profile_suspension()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() AND NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
    RAISE EXCEPTION 'Status suspend hanya dapat diubah oleh admin.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS profiles_protect_suspension ON public.profiles;
CREATE TRIGGER profiles_protect_suspension
  BEFORE UPDATE OF is_suspended ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_suspension();

-- 2. Akun yang disuspend tidak bisa diundang, diaktifkan, atau dipindahkan sebagai pengelola.
CREATE OR REPLACE FUNCTION public.reject_suspended_staff()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM auth.users u JOIN public.profiles p ON p.id = u.id
    WHERE p.is_suspended AND lower(trim(u.email)) = lower(trim(NEW.email))
  ) THEN
    RAISE EXCEPTION 'Akun email ini sedang diblokir admin, tidak bisa dijadikan pengelola.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tenant_staffs_reject_suspended ON public.tenant_staffs;
CREATE TRIGGER tenant_staffs_reject_suspended
  BEFORE INSERT OR UPDATE OF email, status, tenant_id ON public.tenant_staffs
  FOR EACH ROW EXECUTE FUNCTION public.reject_suspended_staff();

-- 3. Kos milik pemilik yang disuspend ditutup: disembunyikan dari publik dan tidak menerima booking baru.
CREATE OR REPLACE FUNCTION public.closed_kos()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.id FROM public.tenants t JOIN public.profiles p ON p.id = t.owner_id WHERE p.is_suspended
$$;
GRANT EXECUTE ON FUNCTION public.closed_kos() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.reject_suspended_booking()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.user_id AND is_suspended) THEN
    RAISE EXCEPTION 'Akun Anda sedang diblokir admin.' USING ERRCODE = '42501';
  END IF;
  IF NEW.boarding_house_id IN (SELECT public.closed_kos()) THEN
    RAISE EXCEPTION 'Kos ini sedang tidak menerima booking.' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS bookings_reject_suspended ON public.bookings;
CREATE TRIGGER bookings_reject_suspended
  BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.reject_suspended_booking();

-- 4. Pengelola yang disuspend tidak lagi dihubungi penyewa. Sama dengan 20261206000000 ditambah syarat itu.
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
        AND NOT EXISTS (
          SELECT 1 FROM auth.users u JOIN public.profiles p ON p.id = u.id
          WHERE p.is_suspended AND lower(trim(u.email)) = lower(trim(s.email))
        )
      ORDER BY s.created_at LIMIT 1),
    (SELECT p.content->>'whatsappNumber' FROM public.page_sections p
      WHERE p.tenant_id = p_tenant_id AND p.section_type = 'features'
        AND length(regexp_replace(COALESCE(p.content->>'whatsappNumber', ''), '[^0-9]', '', 'g')) >= 9
      LIMIT 1),
    (SELECT o.phone FROM public.tenants t JOIN public.profiles o ON o.id = t.owner_id
      WHERE t.id = p_tenant_id
        AND length(regexp_replace(COALESCE(o.phone, ''), '[^0-9]', '', 'g')) >= 9)
  )
$$;
REVOKE ALL ON FUNCTION public.kos_contact_source(UUID) FROM PUBLIC, anon, authenticated;

-- 5. Akun yang sudah bertanda suspend sebelum ini ikut diblokir di sistem login.
DO $$
BEGIN
  UPDATE auth.users u SET banned_until = now() + interval '100 years'
  FROM public.profiles p
  WHERE p.id = u.id AND p.is_suspended;
EXCEPTION WHEN insufficient_privilege OR undefined_column THEN
  RAISE NOTICE 'Blokir di sistem login tidak bisa dipasang lewat SQL; akun tersebut tetap diblokir oleh aplikasi.';
END;
$$;
