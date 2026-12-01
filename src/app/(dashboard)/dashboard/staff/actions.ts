"use server";

import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_INVITES_PER_HOUR = 10;
const INVITE_WINDOW_MS = 60 * 60 * 1000;
const PHONE_ERROR = "Nomor WhatsApp tidak sesuai. Contoh: 081234567890.";
const MIGRATION_ERROR = "Nomor dan pemindahan pengelola belum aktif: jalankan migrasi database terbaru.";
const OWNER_ERROR = "Email ini milik akun pemilik kos, tidak bisa dijadikan pengelola. Pakai email lain.";
const validPhone = (phone: string) => /^[0-9+() -]{8,20}$/.test(phone) && phone.replace(/\D/g, "").length >= 9;

export async function addStaff(formData: FormData) {
  const supabase = await createClient();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const selectedTenantId = String(formData.get("tenant_id") ?? "");
  const phone = String(formData.get("phone") ?? "").trim();

  if (!name || !email || !selectedTenantId) {
    return { error: "Nama, email, dan cabang kos wajib diisi." };
  }

  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return { error: "Format email tidak valid." };
  }

  if (phone && !validPhone(phone)) return { error: PHONE_ERROR };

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

  // Akun pemilik kos dikunci: tidak bisa dijadikan pengelola, termasuk akun sendiri. Database juga menolaknya.
  const { data: accounts } = await adminClient.from("profiles").select("id, is_suspended").eq("email", email);
  if (accounts?.some((account) => account.is_suspended)) {
    return { error: "Akun email ini sedang diblokir admin, tidak bisa diundang." };
  }
  if (accounts?.length) {
    const { data: theirKos } = await adminClient.from("tenants").select("id").in("owner_id", accounts.map((a) => a.id)).limit(1);
    if (theirKos?.length) return { error: OWNER_ERROR };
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
    ...(phone ? { phone } : {}),
  });

  if (insertError) {
    console.error("Gagal membuat undangan staf:", insertError);
    if (/pemilik kos/.test(insertError.message)) return { error: OWNER_ERROR };
    if (/diblokir admin/.test(insertError.message)) return { error: insertError.message };
    if (insertError.code === "PGRST204" || insertError.code === "42703") return { error: MIGRATION_ERROR };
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

    if (/is invalid/i.test(inviteError.message)) {
      return { error: "Alamat email ini dianggap tidak sah oleh layanan email. Periksa ejaannya, atau pakai alamat lain." };
    }
    if (/rate limit/i.test(inviteError.message)) {
      return { error: "Batas pengiriman email sudah tercapai. Coba lagi beberapa saat." };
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

/** Ubah nomor WhatsApp pengelola, atau pindahkan ke cabang lain milik pemilik yang sama. */
export async function updateStaff(formData: FormData): Promise<{ error: string } | { success: true }> {
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const tenantId = String(formData.get("tenant_id") ?? "");
  const phone = String(formData.get("phone") ?? "").trim();
  if (!id || !tenantId) return { error: "Data pengelola tidak lengkap." };
  if (phone && !validPhone(phone)) return { error: PHONE_ERROR };

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };
  const { data: owned } = await supabase.from("tenants").select("id").eq("owner_id", user.id);
  if (!owned?.some((tenant) => tenant.id === tenantId)) {
    return { error: "Cabang kos tidak valid atau Anda tidak memiliki akses ke cabang ini." };
  }

  // Database hanya mengizinkan pemilik mengubah pengelola di cabang miliknya.
  const { data, error } = await supabase
    .from("tenant_staffs")
    .update({ tenant_id: tenantId, phone: phone || null })
    .eq("id", id)
    .select("id");

  if (error || !data?.length) {
    console.error("Gagal mengubah pengelola:", error);
    return { error: !error || error.code === "PGRST204" || error.code === "42703" ? MIGRATION_ERROR : "Perubahan pengelola gagal disimpan." };
  }

  revalidatePath("/dashboard/staff");
  return { success: true };
}
