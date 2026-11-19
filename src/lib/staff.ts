import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Tenant tempat user bertindak sebagai pengelola.
 *
 * Undangan aktif diutamakan daripada role profil. Akun yang sudah terdaftar
 * sebelum diundang tidak perlu diubah role-nya, cukup memiliki undangan aktif.
 */
export async function getActiveStaffTenantId(
  supabase: SupabaseClient,
  email: string | undefined | null,
): Promise<string | null> {
  if (!email) return null;

  const { data } = await supabase
    .from("tenant_staffs")
    .select("tenant_id")
    .eq("email", email)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  return data?.tenant_id ?? null;
}

/** Cek akses pengelola: undangan aktif atau role staf bawaan. */
export async function hasStaffAccess(
  supabase: SupabaseClient,
  email: string | undefined | null,
  profileRole?: string | null,
): Promise<boolean> {
  if (profileRole === "staff") return true;
  return (await getActiveStaffTenantId(supabase, email)) !== null;
}
