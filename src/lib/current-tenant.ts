import { cookies } from "next/headers";
import type { createClient } from "@/lib/supabase/server";
import { getActiveStaffTenantId } from "@/lib/staff";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Kos yang sedang dikerjakan pengguna: cabang aktif bagi pemilik, kos tugas bagi pengelola.
 * Aturannya sama dengan layout dashboard: akun pemilik tetap pemilik walau emailnya masih tercatat
 * sebagai pengelola di tenant_staffs, jadi tidak pernah membuka data kos orang lain.
 */
export async function getCurrentTenantId(
  supabase: SupabaseClient,
  user: { id: string; email?: string | null },
): Promise<string | null> {
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();

  if (profile?.role !== "owner") {
    const staffTenantId = await getActiveStaffTenantId(supabase, user.email);
    if (staffTenantId) return staffTenantId;
    if (profile?.role === "staff") return null;
  }

  const { data: tenants } = await supabase
    .from("tenants")
    .select("id")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true });
  if (!tenants?.length) return null;

  // Cabang yang dipilih lewat menu di bagian atas; bila tidak ada, cabang pertama.
  const saved = (await cookies()).get("active_tenant_id")?.value;
  return tenants.find((tenant) => tenant.id === saved)?.id ?? tenants[0].id;
}
