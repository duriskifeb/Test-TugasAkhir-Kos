"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthErrorMessage } from "@/lib/auth-error-message";
import { canRent } from "@/lib/rent";
import { BLOCKED_MESSAGE } from "@/lib/suspension";

type Failure = { error: string };

// Kode galat dari fungsi database; pesannya sudah berbahasa Indonesia dan aman ditampilkan.
const SHOWABLE = ["22023", "42501", "28000"];

function databaseError(error: { code?: string; message: string }): Failure {
  // Kode dan pesan ditulis terpisah: objek galatnya sendiri tercetak sebagai {} di log.
  console.error("Pemesanan gagal:", error.code, error.message);
  if (error.code && SHOWABLE.includes(error.code)) return { error: error.message };
  if (error.code === "PGRST202") return { error: "Pemesanan belum siap: migrasi database terbaru belum dijalankan." };
  return { error: "Pemesanan gagal diproses. Silakan coba lagi." };
}

/** Langkah 1: siapkan akun, lalu buat booking. Harga dan kode unik ditentukan database. */
export async function startBooking(formData: FormData): Promise<Failure | { bookingId: string }> {
  const supabase = await createClient();
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const fullName = text("full_name");
  const phone = text("phone");

  let {
    data: { user },
  } = await supabase.auth.getUser();
  // Hanya sesi yang dibuat di sini yang boleh diakhiri bila ternyata akunnya tidak boleh menyewa.
  let signedInHere = false;

  if (!user) {
    const email = text("email").toLowerCase();
    const password = String(formData.get("password") ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Alamat email tidak sesuai." };
    if (password.length < 6) return { error: "Kata sandi minimal 8 karakter." };

    // Akun yang sudah ada (penyewa lama atau pemilik kos) cukup masuk; sandi akun pemilik boleh 6 karakter.
    const existing = await supabase.auth.signInWithPassword({ email, password });
    if (existing.data.user) {
      user = existing.data.user;
    } else if (existing.error?.code === "user_banned") {
      return { error: BLOCKED_MESSAGE };
    } else {
      if (password.length < 8) return { error: "Kata sandi akun baru minimal 8 karakter. Sudah punya akun? Periksa lagi kata sandinya." };
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName, phone, role: "renter" } },
      });
      if (error) {
        const exists = error.code === "user_already_exists" || error.code === "email_exists" || /already (been )?registered/i.test(error.message);
        if (exists) return { error: "Email ini sudah punya akun. Masukkan kata sandi akun tersebut, atau pakai email lain." };
        return { error: getAuthErrorMessage(error, "register") };
      }
      if (!data.session) return { error: "Akun dibuat. Konfirmasi email Anda terlebih dahulu, lalu ulangi pemesanan." };
      user = data.user;
    }
    signedInHere = true;
  }
  if (!user) return { error: "Gagal menyiapkan akun. Silakan coba lagi." };

  const { data: profile } = await supabase.from("profiles").select("role, is_suspended").eq("id", user.id).single();
  if (profile?.is_suspended) {
    await supabase.auth.signOut();
    return { error: BLOCKED_MESSAGE };
  }
  if (!(await canRent(supabase, profile?.role))) {
    if (signedInHere) await supabase.auth.signOut();
    return { error: "Email ini terdaftar sebagai pengelola atau admin. Gunakan email lain untuk menyewa." };
  }

  const period = text("period");
  if (period === "harian" || period === "mingguan") {
    const { data: roomRow } = await supabase
      .from("rooms")
      .select("boarding_house_id")
      .eq("id", text("room_id"))
      .maybeSingle();
    if (roomRow?.boarding_house_id) {
      const { data: tenantRow } = await supabase
        .from("tenants")
        .select("rent_daily_enabled, rent_weekly_enabled")
        .eq("id", roomRow.boarding_house_id)
        .maybeSingle();
      if (period === "harian" && tenantRow?.rent_daily_enabled === false) {
        return { error: "Sewa harian tidak tersedia untuk kos ini." };
      }
      if (period === "mingguan" && tenantRow?.rent_weekly_enabled === false) {
        return { error: "Sewa mingguan tidak tersedia untuk kos ini." };
      }
    }
  }

  const { data: bookingId, error } = await supabase.rpc("create_booking", {
    p_room_id: text("room_id"),
    p_period: period,
    p_count: Number(text("count")),
    p_check_in: text("start_date"),
    p_name: fullName,
    p_phone: phone,
  });
  if (error || !bookingId) {
    // Akun yang baru masuk di form ini tetapi ditolak database tidak dibiarkan tetap masuk.
    if (signedInHere && error?.code === "42501") await supabase.auth.signOut();
    return databaseError(error ?? { message: "tanpa id booking" });
  }
  return { bookingId };
}

/** Langkah 2: catat bukti bayar yang sudah diunggah ke folder penyewa. */
export async function submitProof(bookingId: string, path: string): Promise<Failure | { success: true }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_payment_proof", { p_booking_id: bookingId, p_path: path });
  return error ? databaseError(error) : { success: true };
}
