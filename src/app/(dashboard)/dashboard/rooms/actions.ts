"use server";

import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/current-tenant";
import { canAccessTenant } from "@/lib/tenant-access";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Json } from "@/types/database.types";
import { parseRoomNames } from "@/lib/room-map";

type RoomStatus = "available" | "occupied" | "maintenance";

const floorMissing = "Isian lantai belum aktif. Jalankan migrasi 20261207000000 di Supabase, atau kosongkan Lantai.";

// Validasi form kamar yang dipakai bersama oleh createRoom dan updateRoom.
function parseRoomForm(formData: FormData) {
  const name = ((formData.get("name") as string) || "").trim();
  const priceStr = formData.get("price") as string;
  const status = formData.get("status") as string;
  const facilitiesString = formData.get("facilities") as string;

  if (!name || !priceStr) {
    return { error: "Nomor kamar dan harga wajib diisi." };
  }

  const price = parseFloat(priceStr.replace(/[^0-9.-]+/g, ""));
  if (isNaN(price)) {
    return { error: "Harga tidak valid." };
  }

  let facilities: string[] = [];
  try {
    const raw: unknown = facilitiesString ? JSON.parse(facilitiesString) : [];
    if (Array.isArray(raw)) facilities = raw.filter((item): item is string => typeof item === "string" && item.trim() !== "");
  } catch {
    facilities = [];
  }
  if (!facilities.length) return { error: "Pilih atau tulis minimal satu fasilitas kamar." };

  // Data tambahan kamar, semuanya opsional.
  const roomType = ((formData.get("room_type") as string) || "").trim().slice(0, 40) || null;
  const tenantTypeRaw = (formData.get("tenant_type") as string) || "";
  const tenantType = ["putra", "putri", "campur"].includes(tenantTypeRaw) ? tenantTypeRaw : null;
  const size = (key: string) => {
    const value = parseFloat((formData.get(key) as string) || "");
    return Number.isFinite(value) && value > 0 && value < 100 ? value : null;
  };

  // Harga per jenis sewa. Kolom hanya dikirim bila diisi atau sebelumnya terisi (dikirim null untuk mengosongkan),
  // sehingga kamar tetap bisa disimpan walau migrasi kolom harga belum dijalankan.
  const periodPrices: { price_daily?: number | null; price_weekly?: number | null; price_yearly?: number | null } = {};
  for (const key of ["price_daily", "price_weekly", "price_yearly"] as const) {
    const value = Number(formData.get(key) || 0);
    if (value > 0) periodPrices[key] = value;
    else if (formData.get(`had_${key}`)) periodPrices[key] = null;
  }

  // Sama seperti harga di atas: lantai hanya dikirim bila diisi atau sebelumnya terisi.
  const floorPatch: { floor?: number | null } = {};
  const floor = Number(formData.get("floor") || 0);
  if (Number.isInteger(floor) && floor >= 1 && floor <= 20) floorPatch.floor = floor;
  else if (formData.get("had_floor")) floorPatch.floor = null;

  return {
    floorPatch,
    periodPrices,
    name,
    price,
    status: (status || "available") as RoomStatus,
    facilities,
    roomType,
    tenantType,
    sizeLength: size("size_length"),
    sizeWidth: size("size_width"),
  };
}

export async function createRoom(formData: FormData) {
  const supabase = await createClient();
  const parsed = parseRoomForm(formData);
  if ("error" in parsed) return { error: parsed.error };
  const { name, price, status, facilities, roomType, tenantType, sizeLength, sizeWidth, periodPrices, floorPatch } = parsed;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const tenantId = await getCurrentTenantId(supabase, user);

  if (!tenantId) {
    return { error: "Kos belum terdaftar." };
  }

  const { names, error: nameError } = parseRoomNames(name);
  if (nameError) return { error: nameError };
  const { data: existing } = await supabase.from("rooms").select("name").eq("boarding_house_id", tenantId).is("deleted_at", null);
  const used = new Set((existing ?? []).map((room) => room.name.toLowerCase()));
  const taken = names.find((roomName) => used.has(roomName.toLowerCase()));
  if (taken) return { error: `Kamar ${taken} sudah ada.` };

  const { error } = await supabase.from("rooms").insert(
    names.map((roomName) => ({
      ...periodPrices,
      ...floorPatch,
      boarding_house_id: tenantId,
      name: roomName,
      price,
      status,
      facilities: facilities as unknown as Json,
      room_type: roomType,
      tenant_type: tenantType,
      size_length: sizeLength,
      size_width: sizeWidth,
    })),
  );

  if (error) {
    console.error("Gagal menambah kamar:", error);
    return { error: error.code === "PGRST204" ? floorMissing : "Terjadi kesalahan saat menyimpan data kamar." };
  }

  revalidatePath("/dashboard/rooms");
  return { success: true };
}

export async function deleteRoom(formData: FormData) {
  const supabase = await createClient();
  const id = formData.get("id") as string;

  if (!id) throw new Error("ID kamar tidak valid.");

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { data: room } = await supabase
    .from("rooms")
    .select("id, boarding_house_id")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!room || !(await canAccessTenant(supabase, user, room.boarding_house_id))) {
    throw new Error("Kamar tidak ditemukan atau Anda tidak memiliki akses.");
  }

  // Soft delete: baris kamar tetap ada agar riwayat booking, penghuni, dan tagihan tidak hilang.
  // Terikat ke tenant hasil pemeriksaan, bukan hanya id dari form.
  const { data, error } = await supabase
    .from("rooms")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("boarding_house_id", room.boarding_house_id)
    .is("deleted_at", null)
    .select("id");

  if (error) {
    console.error("Gagal menghapus kamar:", error);
    throw new Error("Terjadi kesalahan saat menghapus kamar.");
  }
  if (!data || data.length === 0) {
    throw new Error("Kamar tidak ditemukan atau Anda tidak memiliki akses.");
  }

  revalidatePath("/dashboard/rooms");
  redirect("/dashboard/rooms");
}

export async function updateRoom(formData: FormData) {
  const supabase = await createClient();
  const id = formData.get("id") as string;
  if (!id) return { error: "ID kamar tidak valid." };

  const parsed = parseRoomForm(formData);
  if ("error" in parsed) return { error: parsed.error };
  const { name, price, status, facilities, roomType, tenantType, sizeLength, sizeWidth } = parsed;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  // Data lama: untuk memeriksa nama baru, dan supaya "terapkan ke kamar setipe" mengenai kelompok yang sama.
  const { data: before } = await supabase.from("rooms").select("name, room_type, boarding_house_id").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!before) return { error: "Kamar tidak ditemukan atau Anda tidak memiliki akses." };
  if (!(await canAccessTenant(supabase, user, before.boarding_house_id))) {
    return { error: "Kamar tidak ditemukan atau Anda tidak memiliki akses." };
  }

  if (name.toLowerCase() !== before.name.toLowerCase()) {
    if (name.includes(",")) return { error: "Satu kamar satu nama, tanpa koma." };
    const { data: others } = await supabase.from("rooms").select("name").eq("boarding_house_id", before.boarding_house_id).neq("id", id).is("deleted_at", null);
    if (others?.some((room) => room.name.toLowerCase() === name.toLowerCase())) return { error: `Kamar ${name} sudah ada.` };
  }

  // Mengubah nama atau harga kamar tidak mengubah booking, penghuni, dan tagihan yang sudah dibuat:
  // nilai lama tersimpan sebagai snapshot di tabel transaksi masing-masing.
  // Terikat ke tenant hasil pemeriksaan, bukan hanya id dari form.
  const { data, error } = await supabase
    .from("rooms")
    .update({
      ...parsed.periodPrices,
      ...parsed.floorPatch,
      name,
      price,
      status,
      facilities: facilities as unknown as Json,
      room_type: roomType,
      tenant_type: tenantType,
      size_length: sizeLength,
      size_width: sizeWidth,
    })
    .eq("id", id)
    .eq("boarding_house_id", before.boarding_house_id)
    .is("deleted_at", null)
    .select("id");

  if (error) {
    console.error("Gagal mengubah kamar:", error);
    return { error: error.code === "PGRST204" ? floorMissing : "Terjadi kesalahan saat menyimpan data kamar." };
  }
  if (!data || data.length === 0) {
    return { error: "Kamar tidak ditemukan atau Anda tidak memiliki akses." };
  }

  if (formData.get("apply_type") && before?.room_type) {
    const { error: groupError } = await supabase
      .from("rooms")
      .update({
        price,
        price_daily: parsed.periodPrices.price_daily ?? null,
        price_weekly: parsed.periodPrices.price_weekly ?? null,
        price_yearly: parsed.periodPrices.price_yearly ?? null,
        facilities: facilities as unknown as Json,
        room_type: roomType,
        tenant_type: tenantType,
        size_length: sizeLength,
        size_width: sizeWidth,
      })
      .eq("boarding_house_id", before.boarding_house_id)
      .eq("room_type", before.room_type)
      .neq("id", id)
      .is("deleted_at", null);
    if (groupError) {
      console.error("Gagal mengubah kamar setipe:", groupError);
      return { error: "Kamar ini tersimpan, tetapi kamar lain bertipe sama gagal diubah." };
    }
  }

  revalidatePath("/dashboard/rooms");
  return { success: true };
}
