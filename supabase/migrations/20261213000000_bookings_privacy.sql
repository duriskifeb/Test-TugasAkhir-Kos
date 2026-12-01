-- Menutup kebocoran data booking: di database yang berjalan, tabel bookings (nama, telepon, email penyewa)
-- terbaca oleh siapa pun yang memegang kunci publik. Kebijakan di migrasi tidak mengizinkan itu, jadi RLS-nya
-- mati atau ada kebijakan tambahan yang dibuat manual. Tidak mengubah data. Aman dijalankan ulang.

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- Buang semua kebijakan yang ada, lalu pasang kembali hanya yang dipakai aplikasi.
DO $$
DECLARE
  p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'bookings' LOOP
    EXECUTE format('DROP POLICY %I ON public.bookings', p.policyname);
  END LOOP;
END;
$$;

-- Tidak ada kebijakan INSERT: booking hanya dibuat lewat create_booking().
CREATE POLICY "Owner can view their bookings" ON public.bookings FOR SELECT TO authenticated
  USING (boarding_house_id IN (SELECT id FROM public.tenants WHERE owner_id = auth.uid()));

CREATE POLICY "Owner can update their bookings" ON public.bookings FOR UPDATE TO authenticated
  USING (boarding_house_id IN (SELECT id FROM public.tenants WHERE owner_id = auth.uid()));

CREATE POLICY "Staff can view assigned bookings" ON public.bookings FOR SELECT TO authenticated
  USING (boarding_house_id IN (
    SELECT tenant_id FROM public.tenant_staffs WHERE lower(email) = lower(auth.jwt()->>'email') AND status = 'active'
  ));

CREATE POLICY "Staff can update assigned bookings" ON public.bookings FOR UPDATE TO authenticated
  USING (boarding_house_id IN (
    SELECT tenant_id FROM public.tenant_staffs WHERE lower(email) = lower(auth.jwt()->>'email') AND status = 'active'
  ));

CREATE POLICY "Renter can view own bookings" ON public.bookings FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Hasil pemeriksaan semua tabel. "[terbuka]" = kebijakan tanpa syarat.
SELECT
  c.relname AS tabel,
  c.relrowsecurity AS rls_aktif,
  string_agg(
    p.cmd || ' ' || p.policyname || CASE WHEN p.qual = 'true' OR p.with_check = 'true' THEN ' [terbuka]' ELSE '' END,
    '; ' ORDER BY p.cmd, p.policyname
  ) AS kebijakan
FROM pg_class c
LEFT JOIN pg_policies p ON p.schemaname = 'public' AND p.tablename = c.relname
WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
GROUP BY c.relname, c.relrowsecurity
ORDER BY c.relname;
