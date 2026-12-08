"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/current-tenant";
import { canAccessTenant } from "@/lib/tenant-access";
import { hasStaffAccess } from "@/lib/staff";
import type { Database } from "@/types/database.types";

type RoomStatus = Database["public"]["Enums"]["room_status"];

const roomStatuses: RoomStatus[] = ["available", "occupied", "maintenance"];

export async function getStaffRooms() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sesi Anda berakhir. Silakan masuk kembali.", data: [] as const };

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const isStaff = await hasStaffAccess(supabase, user.email, profile?.role);
  const isOwner = profile?.role === "owner" || profile?.role === "admin";
  if (!isStaff && !isOwner) return { error: "Anda tidak memiliki akses.", data: [] as const };

  const tenantId = await getCurrentTenantId(supabase, user);
  if (!tenantId) return { error: null, data: [] as const };

  const { data, error } = await supabase
    .from("rooms")
    .select("id, name, price, status, tenants(name)")
    .eq("boarding_house_id", tenantId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Gagal menarik data kamar:", error);
    return { error: "Gagal memuat data kamar.", data: [] as const };
  }
  return { error: null, data: data ?? [] };
}

export async function updateStaffRoomStatus(roomId: string, status: RoomStatus) {
  if (!roomId || !roomStatuses.includes(status)) {
    return { error: "Data perubahan status kamar tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda berakhir. Silakan masuk kembali." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Gagal memeriksa akses staf:", profileError);
    return { error: "Tidak dapat memeriksa akses akun Anda." };
  }
  if (!(await hasStaffAccess(supabase, user.email, profile?.role))) {
    return { error: "Hanya staf terdaftar yang dapat mengubah status kamar." };
  }

  const { data: room } = await supabase
    .from("rooms")
    .select("id, boarding_house_id")
    .eq("id", roomId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!room || !(await canAccessTenant(supabase, user, room.boarding_house_id))) {
    return { error: "Kamar tidak ditemukan atau Anda tidak memiliki akses." };
  }

  const { data: updatedRoom, error } = await supabase
    .from("rooms")
    .update({ status })
    .eq("id", roomId)
    .eq("boarding_house_id", room.boarding_house_id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal mengubah status kamar staf:", error);
    return { error: "Status kamar gagal disimpan. Silakan coba lagi." };
  }
  if (!updatedRoom) {
    return { error: "Kamar tidak ditemukan atau Anda tidak memiliki akses." };
  }

  revalidatePath("/dashboard/staff-rooms");
  return { success: true };
}
