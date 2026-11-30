"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type Result = { error: string } | { success: true };

function failure(error: { code?: string; message: string }): { error: string } {
  console.error("Aksi penyewa gagal:", error);
  // 22023 berasal dari fungsi database; pesannya berbahasa Indonesia dan aman ditampilkan.
  if (error.code === "22023") return { error: error.message };
  if (error.code === "PGRST202") return { error: "Fitur belum siap: migrasi database terbaru belum dijalankan." };
  return { error: "Gagal diproses. Silakan coba lagi." };
}

/** Catat bukti bayar tagihan yang sudah diunggah ke folder penyewa. */
export async function submitBillProof(paymentId: string, path: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_bill_proof", { p_payment_id: paymentId, p_path: path });
  if (error) return failure(error);
  revalidatePath("/renter", "layout");
  return { success: true };
}

export async function sendComplaint(formData: FormData): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_complaint", {
    p_renter_id: String(formData.get("renter_id") ?? ""),
    p_title: String(formData.get("title") ?? ""),
    p_description: String(formData.get("description") ?? ""),
  });
  if (error) return failure(error);
  revalidatePath("/renter", "layout");
  return { success: true };
}
