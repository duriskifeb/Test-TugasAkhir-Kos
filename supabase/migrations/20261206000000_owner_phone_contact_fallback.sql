-- Cadangan terakhir nomor WhatsApp kos: nomor telepon di profil pemiliknya.
-- Urutan: pengelola aktif, nomor kos di Website Builder, lalu pemilik.
-- Siapa yang boleh melihat nomornya tidak berubah (kos_contact di 20261204000000).
-- Jalankan setelah 20261204000000. Aman dijalankan ulang.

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
      LIMIT 1),
    (SELECT o.phone FROM public.tenants t JOIN public.profiles o ON o.id = t.owner_id
      WHERE t.id = p_tenant_id
        AND length(regexp_replace(COALESCE(o.phone, ''), '[^0-9]', '', 'g')) >= 9)
  )
$$;
REVOKE ALL ON FUNCTION public.kos_contact_source(UUID) FROM PUBLIC, anon, authenticated;
