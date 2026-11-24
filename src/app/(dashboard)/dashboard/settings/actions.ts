"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function updateTenantProfile(formData: FormData) {
    const supabase = await createClient();
    const id = formData.get("id") as string;
    const name = formData.get("name") as string;
    const address = formData.get("address") as string;
    const description = formData.get("description") as string;
    const subdomain = formData.get("subdomain") as string;

    // Koordinat opsional: bila tidak dikirim, data lama tidak ikut ditimpa.
    const latitudeRaw = formData.get("latitude");
    const longitudeRaw = formData.get("longitude");
    const accuracyRaw = formData.get("location_accuracy");
    const hasLatitude = latitudeRaw !== null && String(latitudeRaw).trim() !== "";
    const hasLongitude = longitudeRaw !== null && String(longitudeRaw).trim() !== "";
    const hasAccuracy = accuracyRaw !== null && String(accuracyRaw).trim() !== "";

    const latitude = hasLatitude ? Number(latitudeRaw) : null;
    const longitude = hasLongitude ? Number(longitudeRaw) : null;
    const locationAccuracy = hasAccuracy ? Number(accuracyRaw) : null;

    if (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) {
        return { error: "Latitude harus berada di antara -90 dan 90." };
    }
    if (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) {
        return { error: "Longitude harus berada di antara -180 dan 180." };
    }
    if (locationAccuracy !== null && (!Number.isFinite(locationAccuracy) || locationAccuracy < 0)) {
        return { error: "Akurasi lokasi tidak valid." };
    }

    const coordinates =
        latitude !== null && longitude !== null
            ? {
                latitude,
                longitude,
                location_accuracy: locationAccuracy,
                location_updated_at: new Date().toISOString(),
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
