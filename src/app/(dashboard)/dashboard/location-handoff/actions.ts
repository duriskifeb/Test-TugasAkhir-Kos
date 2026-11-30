"use server";

import { randomBytes } from "node:crypto";
import { createClient } from "@/lib/supabase/server";

type HandoffResult =
  | { status: "pending" }
  | { status: "ready"; lat: number; lng: number; accuracy: number | null }
  | { status: "expired" }
  | { status: "used" }
  | { status: "invalid" };

const TOKEN_PATTERN = /^[0-9a-f]{48}$/i;

/** Membuat sesi handoff baru milik pemilik yang sedang masuk. */
export async function createLocationHandoff(): Promise<{ token: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Anda belum masuk.");

  // Token tidak ditebak dan tidak bergantung pada data form yang bisa diubah klien.
  const token = randomBytes(24).toString("hex");
  const { error } = await supabase
    .from("location_handoffs")
    .insert({ token, owner_id: user.id });

  if (error) throw new Error(error.message);
  return { token };
}

/** Dipanggil berkala oleh laptop; RLS membatasi baris hanya untuk pemiliknya. */
export async function pollLocationHandoff(token: string): Promise<HandoffResult> {
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) return { status: "invalid" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: "invalid" };

  const { data: row, error } = await supabase
    .from("location_handoffs")
    .select("latitude, longitude, accuracy, expires_at, used")
    .eq("token", token)
    .maybeSingle();

  if (error || !row) return { status: "invalid" };
  if (row.latitude != null && row.longitude != null) {
    return {
      status: "ready",
      lat: row.latitude,
      lng: row.longitude,
      accuracy: row.accuracy,
    };
  }
  if (row.used) return { status: "used" };
  if (new Date(row.expires_at).getTime() <= Date.now()) return { status: "expired" };
  return { status: "pending" };
}
