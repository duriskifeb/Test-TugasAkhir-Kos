"use server";

import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_INVITES_PER_HOUR = 10;
const INVITE_WINDOW_MS = 60 * 60 * 1000;

export async function addStaff(formData: FormData) {
  const supabase = await createClient();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const selectedTenantId = String(formData.get("tenant_id") ?? "");

  if (!name || !email || !selectedTenantId) {
    return { error: "Nama, email, dan cabang kos wajib diisi." };
  }

  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return { error: "Format email tidak valid." };
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    console.error("SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.");
    return { error: "Undangan email belum dapat dikirim karena konfigurasi server belum lengkap." };
  }

  const adminClient = createSupabaseAdminClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceRoleKey,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const { data: ownedTenants } = await supabase
    .from("tenants")
    .select("id")
    .eq("owner_id", user.id);

  const ownedTenantIds = (ownedTenants ?? []).map((tenant) => tenant.id);
  if (!ownedTenantIds.includes(selectedTenantId)) {
    return { error: "Cabang kos tidak valid atau Anda tidak memiliki akses ke cabang ini." };
  }

  // Satu akun pengelola hanya boleh terikat ke satu kos. Pengecekan memakai
  // service role karena owner tidak bisa melihat undangan di tenant lain.
  const { data: existingAssignment } = await adminClient
    .from("tenant_staffs")
    .select("tenant_id")
    .eq("email", email)
    .limit(1)
    .maybeSingle();

  if (existingAssignment) {
    if (existingAssignment.tenant_id === selectedTenantId) {
      return { error: "Email ini sudah diundang sebagai pengelola di cabang ini." };
    }

    const { data: assignedTenant } = await adminClient
      .from("tenants")
      .select("name")
      .eq("id", existingAssignment.tenant_id)
      .maybeSingle();

    return {
      error: `Email ini sudah ditugaskan sebagai pengelola di cabang "${assignedTenant?.name ?? "kos lain"}". Satu akun pengelola hanya bisa mengelola satu kos.`,
    };
  }

  // Batasi jumlah undangan per pemilik agar fitur tidak bisa dipakai untuk spam email.
  const since = new Date(Date.now() - INVITE_WINDOW_MS).toISOString();
  const { count, error: rateLimitError } = await supabase
    .from("tenant_staffs")
    .select("id", { count: "exact", head: true })
    .in("tenant_id", ownedTenantIds)
    .gte("created_at", since);

  if (rateLimitError) {
    console.error("Gagal memeriksa batas undangan staf:", rateLimitError);
    return { error: "Undangan belum dapat diproses. Silakan coba lagi." };
  }

  if ((count ?? 0) >= MAX_INVITES_PER_HOUR) {
    return {
      error: "Terlalu banyak undangan dikirim dalam waktu singkat. Coba lagi beberapa saat.",
    };
  }

  const { error: insertError } = await supabase.from("tenant_staffs").insert({
    tenant_id: selectedTenantId,
    name,
    email,
    status: "pending",
  });

  if (insertError) {
    console.error("Gagal membuat undangan staf:", insertError);
    if (insertError.code === "23505") {
      return { error: "Email ini sudah diundang sebagai staf." };
    }
    return { error: "Terjadi kesalahan saat mengundang staf." };
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const { error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { full_name: name, role: "staff" },
    redirectTo: new URL("/auth/callback", siteUrl).toString(),
  });

  if (inviteError) {
    console.error("Gagal mengirim email undangan staf:", inviteError.message);

    // Akun sudah terdaftar tidak bisa dikirimi undangan Supabase. Akses
    // pengelola tetap bisa langsung aktif tanpa mengubah role akun tersebut.
    if (/already|registered|terdaftar/i.test(inviteError.message)) {
      const { error: activationError } = await adminClient
        .from("tenant_staffs")
        .update({ status: "active" })
        .eq("tenant_id", selectedTenantId)
        .eq("email", email);

      if (activationError) {
        console.error("Gagal mengaktifkan akses pengelola akun existing:", activationError);
        return {
          error:
            "Email ini sudah memiliki akun, tetapi akses pengelola gagal diaktifkan. Hubungi administrator.",
        };
      }

      // Akun existing tidak bisa dikirimi undangan. Magic Link memakai template
      // email yang terpisah dari "lupa sandi", jadi bisa berbunyi "buat kata sandi".
      const { error: magicLinkError } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: new URL("/atur-sandi-baru", siteUrl).toString(),
        },
      });

      if (magicLinkError) {
        console.error("Gagal mengirim magic link pengaturan kata sandi:", magicLinkError.message);
        return {
          error:
            "Akses pengelola sudah aktif, tetapi email pengaturan kata sandi gagal dikirim. Pengelola masih bisa masuk dengan kata sandi yang ada.",
        };
      }

      revalidatePath("/dashboard/staff");
      return {
        success:
          "Akses pengelola aktif. Email untuk mengatur kata sandi telah dikirim ke alamat tersebut.",
      };
    }

    const { error: cleanupError } = await supabase
      .from("tenant_staffs")
      .delete()
      .eq("tenant_id", selectedTenantId)
      .eq("email", email);

    if (cleanupError) {
      console.error("Gagal membatalkan undangan staf yang emailnya tidak terkirim:", cleanupError);
      return {
        error:
          "Email undangan gagal dikirim dan data undangan belum dapat dibatalkan. Hubungi administrator.",
      };
    }

    return {
      error:
        "Email undangan gagal dikirim. Pastikan konfigurasi email Supabase sudah benar lalu coba lagi.",
    };
  }

  revalidatePath("/dashboard/staff");
  return { success: "Undangan berhasil dikirim. Pengelola dapat membuat kata sandi melalui tautan di email." };
}

export async function removeStaff(formData: FormData) {
  const supabase = await createClient();
  const id = formData.get("id") as string;

  if (!id) throw new Error("ID staf tidak valid.");

  const { error } = await supabase.from("tenant_staffs").delete().eq("id", id);
  
  if (error) {
    console.error("Gagal menghapus staf:", error);
    throw new Error("Terjadi kesalahan saat menghapus staf.");
  }

  revalidatePath("/dashboard/staff");
  redirect("/dashboard/staff");
}
