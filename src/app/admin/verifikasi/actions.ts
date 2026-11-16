"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Admin verifies, revokes, or returns a tenant for document revision, then redirects with a result notice. */
export async function setTenantStatus(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const requestedStatus = formData.get("to");
  if (requestedStatus !== "VERIFIED" && requestedStatus !== "REVOKED") {
    redirect("/admin/verifikasi?hasil=gagal");
  }
  const to = requestedStatus;
  if (!UUID.test(id)) redirect("/admin/verifikasi?hasil=gagal");

  const supabase = await createClient();
  if (!(await isAdmin(supabase))) redirect("/admin/verifikasi?hasil=gagal");

  // Batasi transisi status agar tindakan admin sesuai status saat ini.
  let updateQuery = supabase.from("tenants").update({ status: to }).eq("id", id);
  if (to === "REVOKED") updateQuery = updateQuery.eq("status", "VERIFIED");
  else updateQuery = updateQuery.neq("status", "VERIFIED").neq("status", "NEEDS_REVISION");

  const { data, error } = await updateQuery.select("id");
  if (error || !data?.length) redirect("/admin/verifikasi?hasil=gagal");

  revalidatePath("/admin/verifikasi");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/dashboard/verifications");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/houses");
  const result = to === "VERIFIED" ? "terverifikasi" : "dicabut";
  redirect(`/admin/verifikasi?hasil=${result}`);
}

const revisionFieldIds = new Set([
  "data_kos",
  "dokumen_sku",
  "kamar",
  "foto_fasilitas",
  "peraturan_deskripsi",
]);

/** Return a pending tenant with a required note and the exact wizard sections to review. */
export async function returnTenantForRevision(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  const fields = formData.getAll("fields").map(String);
  if (!UUID.test(id) || note.length < 8 || note.length > 1000 || fields.length === 0 ||
      fields.some((field) => !revisionFieldIds.has(field))) {
    redirect("/admin/verifikasi?hasil=gagal");
  }

  const supabase = await createClient();
  if (!(await isAdmin(supabase))) redirect("/admin/verifikasi?hasil=gagal");

  const { data, error } = await supabase
    .from("tenants")
    .update({ status: "NEEDS_REVISION", revision_note: note, revision_fields: [...new Set(fields)] })
    .eq("id", id)
    .eq("status", "UNVERIFIED")
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("Gagal mengembalikan data kos untuk revisi:", error);
    redirect("/admin/verifikasi?hasil=gagal");
  }

  revalidatePath("/admin/verifikasi");
  revalidatePath(`/admin/verifikasi/${id}`);
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/houses");
  redirect("/admin/verifikasi?hasil=dikembalikan");
}
