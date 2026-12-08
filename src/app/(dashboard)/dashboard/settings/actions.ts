"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import {
  INDONESIA_LAT_MAX,
  INDONESIA_LAT_MIN,
  INDONESIA_LNG_MAX,
  INDONESIA_LNG_MIN,
} from "@/lib/geocode";

const VALID_LOCATION_SOURCES = ["search", "gps", "manual_pin", "maps_link", "phone_gps"];

export async function updateTenantProfile(formData: FormData) {
    const supabase = await createClient();
    const id = formData.get("id") as string;
    const name = formData.get("name") as string;
    const address = formData.get("address") as string;
    const description = formData.get("description") as string;
    const subdomain = formData.get("subdomain") as string;
    const rentDailyEnabled = formData.get("rent_daily_enabled") !== "0";
    const rentWeeklyEnabled = formData.get("rent_weekly_enabled") !== "0";

    // Koordinat opsional: bila tidak dikirim, data lama tidak ikut ditimpa.
    // Bila salah satu dikirim, keduanya wajib ada agar titiknya tidak ambigu.
    const latitudeRaw = formData.get("latitude");
    const longitudeRaw = formData.get("longitude");
    const accuracyRaw = formData.get("location_accuracy");
    const sourceRaw = formData.get("location_source");
    const updatedAtRaw = formData.get("location_updated_at");
    const hasLatitude = latitudeRaw !== null && String(latitudeRaw).trim() !== "";
    const hasLongitude = longitudeRaw !== null && String(longitudeRaw).trim() !== "";

    if (hasLatitude !== hasLongitude) {
        return { error: "Titik lokasi kos wajib ditandai di peta." };
    }

    const latitude = hasLatitude ? Number(latitudeRaw) : null;
    const longitude = hasLongitude ? Number(longitudeRaw) : null;
    const hasAccuracy = accuracyRaw !== null && String(accuracyRaw).trim() !== "";
    const locationAccuracy = hasAccuracy ? Number(accuracyRaw) : null;
    const locationSource =
        sourceRaw !== null && String(sourceRaw).trim() !== "" ? String(sourceRaw).trim() : null;

    if (latitude !== null && longitude !== null) {
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            return { error: "Titik lokasi kos wajib ditandai di peta." };
        }
        if (
            latitude < INDONESIA_LAT_MIN ||
            latitude > INDONESIA_LAT_MAX ||
            longitude < INDONESIA_LNG_MIN ||
            longitude > INDONESIA_LNG_MAX
        ) {
            return { error: "Titik lokasi berada di luar wilayah Indonesia." };
        }
    }
    if (locationAccuracy !== null && (!Number.isFinite(locationAccuracy) || locationAccuracy < 0)) {
        return { error: "Akurasi lokasi tidak valid." };
    }
    if (locationSource !== null && !VALID_LOCATION_SOURCES.includes(locationSource)) {
        return { error: "Sumber titik lokasi tidak valid." };
    }

    const parsedUpdatedAt = updatedAtRaw ? new Date(String(updatedAtRaw)) : null;
    const locationUpdatedAt =
        parsedUpdatedAt && !Number.isNaN(parsedUpdatedAt.getTime())
            ? parsedUpdatedAt.toISOString()
            : new Date().toISOString();

    const coordinates =
        latitude !== null && longitude !== null
            ? {
                latitude,
                longitude,
                location_accuracy: locationAccuracy,
                location_source: locationSource,
                location_updated_at: locationUpdatedAt,
            }
            : {};

    if (!id || !name || !subdomain) {
        return { error: "ID, Nama Kos, dan Subdomain wajib diisi." };
    }

    const formattedSubdomain = subdomain.toLowerCase().replace(/[^a-z0-9-]/g, '-');

    // Cek apakah subdomain sudah dipakai orang lain (selain tenant ini sendiri)
    const { data: existing } = await supabase
        .from("tenants")
        .select("id")
        .eq("subdomain", formattedSubdomain)
        .neq("id", id)
        .single();

    if (existing) {
        return { error: "Subdomain ini sudah digunakan oleh kos lain, silakan pilih yang berbeda." };
    }

    // Update tabel tenants
    const { error } = await supabase
        .from("tenants")
        .update({
            name: name,
            address: address,
            description: description,
            subdomain: formattedSubdomain,
            rent_daily_enabled: rentDailyEnabled,
            rent_weekly_enabled: rentWeeklyEnabled,
            ...coordinates,
        })
        .eq("id", id);

    if (error) {
        console.error("Gagal update profil kos:", error);
        return { error: "Gagal menyimpan perubahan. Silakan coba lagi." };
    }

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard");
    return { success: "Profil kos berhasil diperbarui!" };
}
