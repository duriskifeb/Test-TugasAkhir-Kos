"use server";

import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/current-tenant";
import { revalidatePath } from "next/cache";

export async function getBookings() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized", data: null };

  const tenantId = await getCurrentTenantId(supabase, user);

  if (!tenantId) return { error: "Tenant not found", data: null };

  // Fetch bookings WITH room details
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("boarding_house_id", tenantId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Fetch bookings error details:", JSON.stringify(error, null, 2));
    return { error: error.message || "Failed to fetch bookings", data: null };
  }

  return { error: null, data, tenantId };
}

export async function updateBookingStatus(formData: FormData) {
  const id = formData.get("id") as string;
  const status = formData.get("status") as "pending" | "approved" | "rejected";

  if (!id || !status) return { error: "Invalid data" };

  const supabase = await createClient();

  if (status === "approved") {
    // Satu transaksi database: status booking, penghuni baru, status kamar, dan tagihan pertama.
    // Snapshot nama kamar dan harga disalin oleh database (lihat migration 20261031000000).
    const { error } = await supabase.rpc("approve_booking", { p_booking_id: id });
    if (error) return { error: error.message };
  } else {
    const { error } = await supabase.from("bookings").update({ status }).eq("id", id);
    if (error) return { error: error.message };
  }

  revalidatePath("/dashboard/bookings");
  revalidatePath("/dashboard/rooms");
  revalidatePath("/dashboard/tenants");
  revalidatePath("/dashboard/payments");

  return { success: true };
}
