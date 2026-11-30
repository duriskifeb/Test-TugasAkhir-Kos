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

  return { 
    payments: payments || [], 
    renters: renters || []
  };
}

// Membuat tagihan baru
export async function createPayment(formData: FormData) {
  const supabase = await createClient();
  const tenantId = formData.get("tenantId") as string;
  const renterId = formData.get("renterId") as string;
  const amount = formData.get("amount") as string;
  const dueDate = formData.get("dueDate") as string;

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
  
  const { error } = await supabase
    .from("payments")
    .update({ 
      status: "paid", 
      paid_at: new Date().toISOString() 
    })
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/dashboard/payments");
  return { success: true };
}