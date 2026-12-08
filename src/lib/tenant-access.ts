import type { createClient } from "@/lib/supabase/server";
import { getActiveStaffTenantId, getAssignedStaffTenantId } from "@/lib/staff";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Apakah user boleh mengelola tenant ini.
 * - admin: boleh (sesuai desain admin).
 * - staff penugasan aktif: tenant tugasnya.
 * - owner: semua tenant miliknya.
 * Catatan: user bisa sekaligus staff di satu tenant dan owner di tenant lain;
 * cek staff tidak boleh menggugurkan cek owner.
 */
export async function canAccessTenant(
  supabase: SupabaseClient,
  user: { id: string; email?: string | null },
  tenantId: string,
): Promise<boolean> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const role = profile?.role;

  if (role === "admin") return true;

  // Cek staff penugasan. Jika cocok, izinkan. Jika tidak cocok, lanjut cek owner
  // (jangan return false) karena user bisa owner tenant lain.
  const staffTenantId = await getAssignedStaffTenantId(supabase, user, role);
  if (staffTenantId === tenantId) return true;

  const { data: tenant } = await supabase
    .from("tenants")
    .select("id")
    .eq("id", tenantId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (tenant) return true;

  // Kasus: akun owner yang punya kos, tetapi juga punya undangan staff aktif di tenant lain.
  // getAssignedStaffTenantId sengaja mengembalikan null untuk owner-ber-kos; cek langsung undangan aktif.
  if (role === "owner") {
    const activeStaffTenantId = await getActiveStaffTenantId(supabase, user.email);
    if (activeStaffTenantId === tenantId) return true;
  }

  return false;
}
