-- Let an owner resubmit only the SKU document for a tenant returned by an admin.
-- All other tenant status transitions remain admin-only.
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

  IF tg_op = 'UPDATE' AND new.status IS DISTINCT FROM old.status THEN
    IF old.status = 'NEEDS_REVISION'
       AND new.status = 'UNVERIFIED'
       AND old.owner_id = auth.uid()
       AND new.owner_id = old.owner_id THEN
      RETURN new;
    END IF;

    RAISE EXCEPTION 'Status verifikasi kos hanya dapat diubah oleh admin.' USING ERRCODE = '42501';
  END IF;

  RETURN new;
END;
$$;

COMMENT ON COLUMN public.tenants.status IS
  'Verification state: UNVERIFIED (awaiting review), NEEDS_REVISION (owner must resubmit SKU document), VERIFIED (approved), or REVOKED (access revoked by admin).';
