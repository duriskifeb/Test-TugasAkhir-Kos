-- Add a dedicated tenant status for access revoked by an admin.
-- Tenant status is stored as text; protect_tenant_status already restricts changes to admins.
COMMENT ON COLUMN public.tenants.status IS
  'Verification state: UNVERIFIED (awaiting review), VERIFIED (approved), or REVOKED (access revoked by admin).';
