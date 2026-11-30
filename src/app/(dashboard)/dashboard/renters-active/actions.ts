"use server";

import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/current-tenant";

export type ActiveRenter = {
  id: string;
  full_name: string;
  phone_number: string | null;
  check_in_date: string;
  room_name_snapshot: string | null;
};

/** Penghuni berstatus aktif di kos yang sedang dibuka (pemilik atau pengelola). */
export async function getActiveRenters(): Promise<{ renters: ActiveRenter[]; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { renters: [], error: "Sesi Anda berakhir. Silakan masuk lagi." };

  const tenantId = await getCurrentTenantId(supabase, user);
  if (!tenantId) return { renters: [], error: "Data kos tidak ditemukan." };

  const { data, error } = await supabase
    .from("renters")
    .select("id, full_name, phone_number, check_in_date, room_name_snapshot")
    .eq("tenant_id", tenantId)
    .eq("status", "active")
    .order("check_in_date", { ascending: false });

  if (error) {
    console.error("Gagal memuat penghuni aktif:", error);
    return { renters: [], error: "Gagal memuat data penghuni. Coba muat ulang halaman." };
  }
  return { renters: data ?? [] };
}
