-- RLS-01: isolasi antar-tenant untuk tabel rooms.
-- Masalah: policy "Public can view rooms" (20261031000000) memberi SELECT ke semua
-- baris rooms yang tidak di-soft-delete, termasuk kamar milik tenant lain/non-VERIFIED.
-- Karena policy SELECT bersifat permissive (OR), user login dari tenant lain bisa membaca kamar tenant mana pun.
--
-- Perbaikan:
-- 1) Baca publik HANYA untuk kamar milik tenant berstatus VERIFIED (halaman publik/peta/checkout).
-- 2) Policy owner/staff yang ada dipertahankan (sudah scoped ke tenant).
-- 3) RLS dipastikan aktif.
--
-- Rollback (manual, jika perlu): kembalikan policy publik lama
--   DROP POLICY IF EXISTS "Public can view rooms" ON public.rooms;
--   CREATE POLICY "Public can view rooms" ON public.rooms FOR SELECT USING (deleted_at IS NULL);
--   DROP POLICY IF EXISTS "Anyone can view available rooms" ON public.rooms;
--   CREATE POLICY "Anyone can view available rooms" ON public.rooms FOR SELECT USING (status = 'available'::room_status AND deleted_at IS NULL);
-- lalu tinjau ulang risiko kebocoran data antar-tenant.

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

-- Hapus policy publik lama yang terlalu longgar.
DROP POLICY IF EXISTS "Public can view rooms" ON public.rooms;
DROP POLICY IF EXISTS "Anyone can view available rooms" ON public.rooms;

-- Publik (anon/authenticated) hanya boleh membaca kamar dari kos yang sudah VERIFIED.
-- Ini menjaga halaman publik /kos/[subdomain], peta, dan checkout tetap bekerja,
-- tanpa membuka kamar tenant lain/non-VERIFIED.
CREATE POLICY "Public can view rooms"
  ON public.rooms FOR SELECT
  USING (
    deleted_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = rooms.boarding_house_id
        AND t.status = 'VERIFIED'
    )
  );

-- Catatan: policy owner/staff INSERT/SELECT/UPDATE/DELETE yang sudah ada tetap berlaku.
-- Tidak ada policy INSERT/UPDATE/DELETE publik.
