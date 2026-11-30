-- Perbaikan sekali jalan untuk akun pengelola yang terlanjur tersimpan dengan peran salah.
-- Jalankan MANUAL di Supabase SQL Editor, SETELAH migrasi 20261101000000.
-- Folder ini sengaja di luar supabase/migrations agar tidak ikut berjalan otomatis.
--
-- Hanya mengubah akun yang:
--   a. emailnya ada di daftar undangan pengelola (menu Kelola Akun Staf milik pemilik), dan
--   b. bukan pemilik kos (tidak punya kos atas namanya).
-- Setelah dijalankan, pengelola perlu logout lalu login ulang.

UPDATE public.profiles p
SET role = 'staff',
    email = lower(u.email)
FROM auth.users u
WHERE u.id = p.id
  AND lower(u.email) IN ('karyawanpintuberkah@gmail.com', 'karyawanpintuberkah1@gmail.com')
  AND p.role <> 'staff'
  AND EXISTS (SELECT 1 FROM public.tenant_staffs ts WHERE lower(ts.email) = lower(u.email))
  AND NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.owner_id = p.id);

UPDATE public.tenant_staffs
SET status = 'active'
WHERE lower(email) IN ('karyawanpintuberkah@gmail.com', 'karyawanpintuberkah1@gmail.com')
  AND status <> 'active';

-- Periksa hasilnya: kolom role harus 'staff', status 'active', dan kolom kos terisi.
-- Baris dengan kos kosong berarti emailnya belum diundang pemilik, atau akunnya belum terdaftar.
SELECT u.email, p.role, ts.status, t.name AS kos
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
LEFT JOIN public.tenant_staffs ts ON lower(ts.email) = lower(u.email)
LEFT JOIN public.tenants t ON t.id = ts.tenant_id
WHERE lower(u.email) IN ('karyawanpintuberkah@gmail.com', 'karyawanpintuberkah1@gmail.com');
