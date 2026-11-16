"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function toggleSuspend(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const suspendedValue = formData.get("is_suspended");
  if (!UUID.test(id) || (suspendedValue !== "true" && suspendedValue !== "false")) {
    throw new Error("Data pengguna untuk perubahan status tidak valid.");
  }

  const supabase = await createClient();
  if (!(await isAdmin(supabase))) {
    throw new Error("Hanya admin yang dapat mengubah status akun pengguna.");
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ is_suspended: suspendedValue !== "true" })
    .eq("id", id)
    .eq("role", "owner")
    .select("id");

  if (error) {
    console.error("Failed to update user suspension status:", error);
    throw new Error("Gagal memperbarui status akun pengguna.");
  }
  if (!data?.length) {
    throw new Error("Status akun pengguna tidak berubah. Pastikan pengguna masih tersedia.");
  }

  revalidatePath("/admin/users");
}
