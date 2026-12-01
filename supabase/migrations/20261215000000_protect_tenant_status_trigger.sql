-- Memasang penjaga status verifikasi kos. Pemeriksaan 2026-12-01: tabel tenants di database yang berjalan
-- tidak punya trigger sama sekali, sehingga pemilik bisa memverifikasi kosnya sendiri lewat API.
-- Fungsinya sama dengan 20261109000000. Tidak mengubah data. Aman dijalankan ulang.

CREATE OR REPLACE FUNCTION public.protect_tenant_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN new;
  END IF;

  IF tg_op = 'INSERT' AND new.status IS DISTINCT FROM 'UNVERIFIED' THEN
    RAISE EXCEPTION 'Kos baru harus berstatus UNVERIFIED sampai admin memverifikasinya.' USING ERRCODE = '42501';
  END IF;

  IF tg_op = 'UPDATE' THEN
    IF new.status IS DISTINCT FROM old.status THEN
      IF old.status = 'NEEDS_REVISION'
         AND new.status = 'UNVERIFIED'
         AND old.owner_id = auth.uid()
         AND new.owner_id = old.owner_id
         AND new.revision_note IS NULL
         AND cardinality(new.revision_fields) = 0 THEN
        RETURN new;
      END IF;

      RAISE EXCEPTION 'Status verifikasi kos hanya dapat diubah oleh admin.' USING ERRCODE = '42501';
    END IF;

    IF old.owner_id = auth.uid()
       AND (new.revision_note IS DISTINCT FROM old.revision_note
         OR new.revision_fields IS DISTINCT FROM old.revision_fields) THEN
      RAISE EXCEPTION 'Catatan revisi hanya dapat diubah oleh admin.' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS tenants_protect_status ON public.tenants;
CREATE TRIGGER tenants_protect_status
  BEFORE INSERT OR UPDATE OF status, revision_note, revision_fields ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.protect_tenant_status();

-- Hasil pemeriksaan: kedua kolom harus true.
SELECT
  EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'tenants_protect_status' AND tgrelid = 'public.tenants'::regclass
  ) AS penjaga_status_kos,
  COALESCE((
    SELECT prosrc LIKE '%beberapa kamar%' FROM pg_proc
    WHERE oid = to_regprocedure('public.create_booking(uuid,text,integer,date,text,text)')
  ), false) AS banyak_booking_aktif;
