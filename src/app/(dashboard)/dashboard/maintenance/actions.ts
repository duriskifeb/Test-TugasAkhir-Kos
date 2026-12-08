"use server";

import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/current-tenant";
import { revalidatePath } from "next/cache";

// Ambil tenant_id aktif (owner atau staff)
async function getActiveTenantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user ? getCurrentTenantId(supabase, user) : null;
}

// Ambil semua laporan keluhan
export async function getMaintenanceReports() {
  const supabase = await createClient();
  const tenantId = await getActiveTenantId();
  if (!tenantId) return [];

  const { data, error } = await supabase
    .from("maintenance_requests")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching maintenance:", error);
    return [];
  }
  return data || [];
}

// Tambah laporan keluhan baru (bisa dari staff maupun owner)
export async function createMaintenanceReport(formData: FormData) {
  const supabase = await createClient();
  const tenantId = await getActiveTenantId();
  if (!tenantId) return { error: "Tidak terautentikasi" };

  const roomId = (formData.get("roomId") as string) || "";
  const description = formData.get("description") as string;
  const priority = formData.get("priority") as string;
  const title = formData.get("title") as string || "Laporan Baru";

  if (roomId) {
    const { data: room } = await supabase
      .from("rooms")
      .select("id")
      .eq("id", roomId)
      .eq("boarding_house_id", tenantId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!room) return { error: "Kamar tidak ditemukan atau tidak berada di kos ini." };
  }

  const { error } = await supabase.from("maintenance_requests").insert({
    tenant_id: tenantId,
    room_id: roomId || null,
    title: title,
    reported_by: "Staff/Owner",
    description,
    status: "pending",
  });

  if (error) return { error: error.message };

  revalidatePath("/dashboard/maintenance");
  return { success: true };
}

// Update status laporan (open → in_progress → resolved)
export async function updateMaintenanceStatus(formData: FormData) {
  const supabase = await createClient();
  const tenantId = await getActiveTenantId();
  if (!tenantId) return { error: "Tidak terautentikasi" };

  const id = formData.get("id") as string;
  const status = formData.get("status") as string;

  const { data, error } = await supabase
    .from("maintenance_requests")
    .update({ status })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .select("id");

  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: "Laporan tidak ditemukan atau Anda tidak memiliki akses." };

  revalidatePath("/dashboard/maintenance");
  return { success: true };
}
