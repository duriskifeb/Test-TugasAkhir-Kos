"use server";

import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/current-tenant";
import { revalidatePath } from "next/cache";

// Mengambil data tagihan
export async function getPaymentsData() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { payments: [], renters: [] };

  const tenantId = await getCurrentTenantId(supabase, user);

  if (!tenantId) return { payments: [], renters: [] };

  // Fetch payments dan relasi ke renter & room
  const { data: payments, error: payError } = await supabase
    .from("payments")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false });

  // Fetch active renters untuk form tagihan baru
  const { data: renters, error: rentError } = await supabase
    .from("renters")
    .select(`id, full_name, rooms(name)`)
    .eq("tenant_id", tenantId)
    .eq("status", "active");

  // Bukti bayar ada di penyimpanan privat: dibuatkan tautan sementara (1 jam).
  const paths = (payments ?? []).map((p) => p.proof_path).filter((path): path is string => !!path);
  const { data: signed } = paths.length
    ? await supabase.storage.from("payment-proofs").createSignedUrls(paths, 60 * 60)
    : { data: [] };
  const urls = new Map((signed ?? []).map((item) => [item.path, item.signedUrl]));

  return {
    payments: (payments || []).map((p) => ({ ...p, proof_url: p.proof_path ? urls.get(p.proof_path) ?? null : null })),
    renters: renters || []
  };
}

// Membuat tagihan baru
export async function createPayment(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  // Jangan percaya tenantId dari form; pakai tenant aktif yang berhak diakses user.
  const tenantId = await getCurrentTenantId(supabase, user);
  if (!tenantId) return { error: "Tenant not found" };

  const renterId = formData.get("renterId") as string;
  const amount = formData.get("amount") as string;
  const dueDate = formData.get("dueDate") as string;

  const { data: renter } = await supabase
    .from("renters")
    .select("id")
    .eq("id", renterId)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (!renter) return { error: "Penghuni tidak ditemukan atau tidak berada di kos ini." };

  const { error } = await supabase.from("payments").insert({
    tenant_id: tenantId,
    renter_id: renterId,
    amount: parseFloat(amount),
    due_date: dueDate,
    status: "unpaid"
  });

  if (error) return { error: error.message };

  revalidatePath("/dashboard/payments");
  return { success: true };
}

// Verifikasi Pembayaran (Ubah status jadi Lunas)
export async function verifyPayment(id: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };
  const tenantId = await getCurrentTenantId(supabase, user);
  if (!tenantId) return { error: "Tenant not found" };

  const { data, error } = await supabase
    .from("payments")
    .update({ 
      status: "paid", 
      paid_at: new Date().toISOString() 
    })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .select("id");

  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: "Tagihan tidak ditemukan atau Anda tidak memiliki akses." };

  revalidatePath("/dashboard/payments");
  return { success: true };
}

// Bukti tidak sesuai: dilepas dari tagihan dan penyewa diminta mengunggah ulang.
export async function rejectProof(id: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };
  const tenantId = await getCurrentTenantId(supabase, user);
  if (!tenantId) return { error: "Tenant not found" };

  const { data, error } = await supabase
    .from("payments")
    .update({ proof_path: null, proof_submitted_at: null, proof_rejected_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .eq("status", "unpaid")
    .select("id");

  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: "Tagihan tidak ditemukan atau Anda tidak memiliki akses." };

  revalidatePath("/dashboard/payments");
  return { success: true };
}
