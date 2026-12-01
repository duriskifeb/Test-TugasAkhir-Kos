-- Akun pemilik kos (akun yang punya kos) dikunci: tidak bisa jadi pengelola, dan hanya menyewa di kosnya sendiri.
-- Admin juga bisa melihat daftar pengelola. Jalankan setelah 20261210000000. Aman dijalankan ulang.

-- 1. Undangan pengelola yang menunjuk akun pemilik kos dihapus.
--    Sudah tidak berpengaruh: pemilik yang punya kos selalu diperlakukan sebagai pemilik.
DELETE FROM public.tenant_staffs s
USING auth.users u
WHERE lower(trim(s.email)) = lower(trim(u.email))
  AND EXISTS (SELECT 1 FROM public.tenants t WHERE t.owner_id = u.id);

-- 2. Email pemilik kos tidak bisa diundang, diaktifkan, atau dipindahkan sebagai pengelola.
CREATE OR REPLACE FUNCTION public.reject_owner_as_staff()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM auth.users u JOIN public.tenants t ON t.owner_id = u.id
    WHERE lower(trim(u.email)) = lower(trim(NEW.email))
  ) THEN
    RAISE EXCEPTION 'Email ini milik akun pemilik kos, tidak bisa dijadikan pengelola.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tenant_staffs_reject_owner ON public.tenant_staffs;
CREATE TRIGGER tenant_staffs_reject_owner
  BEFORE INSERT OR UPDATE OF email, status, tenant_id ON public.tenant_staffs
  FOR EACH ROW EXECUTE FUNCTION public.reject_owner_as_staff();

-- 3. Pemilik kos hanya bisa booking di kos miliknya sendiri.
CREATE OR REPLACE FUNCTION public.owner_books_own_kos()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.tenants WHERE owner_id = NEW.user_id)
     AND NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = NEW.boarding_house_id AND owner_id = NEW.user_id) THEN
    RAISE EXCEPTION 'Akun pemilik kos hanya bisa booking di kos miliknya sendiri.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS bookings_owner_own_kos ON public.bookings;
CREATE TRIGGER bookings_owner_own_kos
  BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.owner_books_own_kos();

-- 4. Admin melihat semua pengelola (untuk halaman Manajemen Pengguna).
DROP POLICY IF EXISTS "Admins can view all staffs" ON public.tenant_staffs;
CREATE POLICY "Admins can view all staffs"
  ON public.tenant_staffs FOR SELECT TO authenticated
  USING (public.is_admin());
