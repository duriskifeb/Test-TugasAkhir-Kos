"use server";

import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/current-tenant";
import { isExpired } from "@/lib/rent";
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

  // Booking yang tidak dibayar dalam 24 jam sudah hangus, jadi tidak perlu ditinjau.
  const visible = (data ?? []).filter((booking) => !isExpired(booking));

  // Bukti bayar ada di penyimpanan privat: dibuatkan tautan sementara (1 jam) untuk yang berhak.
  const paths = visible.map((booking) => booking.proof_path).filter((path): path is string => !!path);
  const { data: signed } = paths.length
    ? await supabase.storage.from("payment-proofs").createSignedUrls(paths, 60 * 60)
    : { data: [] };
  const urls = new Map((signed ?? []).map((item) => [item.path, item.signedUrl]));

  // Kos tanpa nomor (pengelola maupun kos) tidak bisa menerima booking, jadi pemilik diingatkan.
  const { data: hasContact, error: contactError } = await supabase.rpc("kos_has_contact", { p_tenant_id: tenantId });
  let hasWhatsapp = hasContact === true;
  if (contactError) {
    const { data: features } = await supabase
      .from("page_sections")
      .select("content")
      .eq("tenant_id", tenantId)
      .eq("section_type", "features")
      .maybeSingle();
    hasWhatsapp = !!(features?.content as { whatsappNumber?: string } | null)?.whatsappNumber?.trim();
  }

  return {
    error: null,
    data: visible.map((booking) => ({ ...booking, proof_url: booking.proof_path ? urls.get(booking.proof_path) ?? null : null })),
    tenantId,
    hasWhatsapp,
  };
}

export async function updateBookingStatus(formData: FormData) {
  const id = formData.get("id") as string;
  const status = formData.get("status") as "pending" | "approved" | "rejected";

  if (!id || !status) return { error: "Invalid data" };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const tenantId = await getCurrentTenantId(supabase, user);
  if (!tenantId) return { error: "Tenant not found" };

  // Pastikan booking milik tenant yang sedang diakses.
  const { data: booking } = await supabase
    .from("bookings")
    .select("id")
    .eq("id", id)
    .eq("boarding_house_id", tenantId)
    .maybeSingle();
  if (!booking) return { error: "Booking tidak ditemukan atau Anda tidak memiliki akses." };

  if (status === "approved") {
    // Satu transaksi database: status booking, penghuni baru, status kamar, dan tagihan pertama.
    // Snapshot nama kamar dan harga disalin oleh database (lihat migration 20261031000000).
    const { error } = await supabase.rpc("approve_booking", { p_booking_id: id });
    if (error) return { error: error.message };
  } else {
    const { data, error } = await supabase
      .from("bookings")
      .update({ status })
      .eq("id", id)
      .eq("boarding_house_id", tenantId)
      .select("id");
    if (error) return { error: error.message };
    if (!data || data.length === 0) return { error: "Booking tidak ditemukan atau Anda tidak memiliki akses." };
  }

  revalidatePath("/dashboard/bookings");
  revalidatePath("/dashboard/rooms");
  revalidatePath("/dashboard/tenants");
  revalidatePath("/dashboard/payments");

  return { success: true };
}
