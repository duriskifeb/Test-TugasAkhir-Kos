"use server";

import { revalidatePath } from "next/cache";
import { getCurrentTenantId } from "@/lib/current-tenant";
import { createClient } from "@/lib/supabase/server";
import { isOwnCoverUrl, setHeroCover } from "@/lib/hero-cover";
import type { KosPayload } from "@/lib/kos-options";
import type { Json } from "@/types/database.types";

/**
 * Mendaftarkan kos pertama pemilik: kos, kamar, dan bagian halaman publik dibuat oleh satu fungsi
 * database (setup_boarding_house_types) dalam satu transaksi. Validasi utama ada di fungsi itu.
 */
export async function setupBoardingHouse(payload: KosPayload): Promise<{ error?: string; success?: true }> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sesi Anda berakhir. Silakan masuk lagi." };

  const { error: documentSchemaError } = await supabase
    .from("tenants")
    .select("sku_document_path")
    .limit(0);

  if (documentSchemaError) {
    console.error("Kolom bukti SKU belum tersedia:", documentSchemaError);
    return { error: "Fitur bukti SKU belum siap. Jalankan migrasi database terbaru sebelum mendaftarkan kos." };
  }

  const coverUrl = payload.cover_url ?? null;
  if (coverUrl !== null && !isOwnCoverUrl(coverUrl, user.id)) {
    return { error: "Foto sampul tidak valid. Silakan unggah ulang." };
  }

  const { data: tenantId, error } = await supabase.rpc("setup_boarding_house_types", { p_data: payload as unknown as Json });

  // Sampul disimpan di konten hero, terpisah dari Galeri. Kos sudah terdaftar, jadi kegagalan di sini
  // tidak membatalkan pendaftaran: sampul bisa dipasang lagi lewat Website Builder.
  if (!error && coverUrl && typeof tenantId === "string") {
    const coverError = await setHeroCover(supabase, tenantId, coverUrl);
    if (coverError) console.error("Gagal memasang foto sampul:", coverError);
  }

  if (error) {
    console.error("Gagal mendaftarkan kos:", error);
    // Pesan dari fungsi database sudah berbahasa Indonesia dan aman ditampilkan.
    // Kode 22023 (data tidak valid), 23505 (link sudah dipakai), dan 28000 (belum masuk) berasal dari fungsi itu.
    if (["22023", "23505", "28000"].includes(error.code)) return { error: error.message };
    if (error.code === "PGRST202") {
      return { error: "Pendaftaran kos belum siap. Jalankan migrasi 20261209000000 di Supabase." };
    }
    return { error: "Gagal menyimpan data kos. Silakan coba lagi." };
  }

  // Sengaja tanpa revalidatePath: itu membuat Next langsung memuat ulang halaman, lalu layout mengganti isinya dengan
  // layar "menunggu konfirmasi admin" dan popup "berhasil disimpan" ikut hilang. Wizard memuat ulang sendiri
  // (router.refresh) setelah pemilik menutup popup.
  return { success: true };
}

/** Menyimpan susunan denah. Database menolak selain pemilik kos itu. */
export async function saveRoomMap(tenantId: string, rooms: { id: string; floor: number; row: number; col: number }[]): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_room_layout", { p_tenant_id: tenantId, p_rooms: rooms as unknown as Json });
  if (error) {
    if (error.code === "PGRST202") return { error: "Denah belum bisa disimpan. Jalankan migrasi 20261208000000 di Supabase." };
    if (["22023", "42501"].includes(error.code)) return { error: error.message };
    console.error("Gagal menyimpan denah:", error);
    return { error: "Gagal menyimpan denah. Silakan coba lagi." };
  }
  revalidatePath("/dashboard");
  return {};
}

/** Menandai kamar kosong sedang diperbaiki, atau mengembalikannya. */
export async function setRoomRepair(roomId: string, repair: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const tenantId = user ? await getCurrentTenantId(supabase, user) : null;
  if (!tenantId) return { error: "Sesi Anda berakhir. Silakan masuk lagi." };

  const { data, error } = await supabase
    .from("rooms")
    .update({ status: repair ? "maintenance" : "available" })
    .eq("id", roomId)
    .eq("boarding_house_id", tenantId)
    .eq("status", repair ? "available" : "maintenance")
    .is("deleted_at", null)
    .select("id");
  if (error || !data?.length) return { error: "Status kamar tidak bisa diubah. Muat ulang halaman." };
  revalidatePath("/dashboard");
  return {};
}
