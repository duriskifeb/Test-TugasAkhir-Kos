"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthErrorMessage } from "@/lib/auth-error-message";

type Failure = { error: string };

// Kode galat dari fungsi database; pesannya sudah berbahasa Indonesia dan aman ditampilkan.
const SHOWABLE = ["22023", "42501", "28000"];

function databaseError(error: { code?: string; message: string }): Failure {
  console.error("Pemesanan gagal:", error);
  if (error.code && SHOWABLE.includes(error.code)) return { error: error.message };
  if (error.code === "PGRST202") return { error: "Pemesanan belum siap: migrasi database terbaru belum dijalankan." };
  return { error: "Pemesanan gagal diproses. Silakan coba lagi." };
}

/** Langkah 1: siapkan akun penyewa, lalu buat booking. Harga dan kode unik ditentukan database. */
export async function startBooking(formData: FormData): Promise<Failure | { bookingId: string }> {
  const supabase = await createClient();
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const fullName = text("full_name");
  const phone = text("phone");

  let {
    data: { user },
  } = await supabase.auth.getUser();
  // Hanya sesi yang dibuat di sini yang boleh diakhiri bila ternyata bukan akun penyewa.
  let signedInHere = false;

  if (!user) {
    const email = text("email").toLowerCase();
    const password = String(formData.get("password") ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Alamat email tidak sesuai." };
    if (password.length < 8) return { error: "Kata sandi minimal 8 karakter." };

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName, phone, role: "renter" } },
    });

    if (error) {
      const exists = error.code === "user_already_exists" || error.code === "email_exists" || /already (been )?registered/i.test(error.message);
      if (!exists) return { error: getAuthErrorMessage(error, "register") };
      // Email sudah punya akun: boleh menyewa lagi dengan kata sandi akun itu.
      const signIn = await supabase.auth.signInWithPassword({ email, password });
      if (signIn.error) return { error: "Email ini sudah punya akun. Masukkan kata sandi akun tersebut, atau pakai email lain." };
      user = signIn.data.user;
    } else {
      if (!data.session) return { error: "Akun dibuat. Konfirmasi email Anda terlebih dahulu, lalu ulangi pemesanan." };
      user = data.user;
    }
    signedInHere = true;
  }
  if (!user) return { error: "Gagal menyiapkan akun. Silakan coba lagi." };

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "renter") {
    if (signedInHere) await supabase.auth.signOut();
    return { error: "Email ini terdaftar sebagai pemilik, pengelola, atau admin. Gunakan email lain untuk menyewa." };
  }

  const { data: bookingId, error } = await supabase.rpc("create_booking", {
    p_room_id: text("room_id"),
    p_period: text("period"),
    p_count: Number(text("count")),
    p_check_in: text("start_date"),
    p_name: fullName,
    p_phone: phone,
  });
  if (error || !bookingId) return databaseError(error ?? { message: "tanpa id booking" });
  return { bookingId };
}

/** Langkah 2: catat bukti bayar yang sudah diunggah ke folder penyewa. */
export async function submitProof(bookingId: string, path: string): Promise<Failure | { success: true }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_payment_proof", { p_booking_id: bookingId, p_path: path });
  return error ? databaseError(error) : { success: true };
}
