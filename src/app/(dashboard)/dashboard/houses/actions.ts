"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { heroImageUrl, type KosPayload } from "@/lib/kos-options";
import { isOwnCoverUrl, setHeroCover } from "@/lib/hero-cover";
import type { Json } from "@/types/database.types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SKU_DOCUMENT_FILENAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|png)$/i;

export type TenantSummary = {
  id: string;
  name: string;
  subdomain: string | null;
  address: string | null;
  status: string;
  created_at: string;
  revision_note: string | null;
  revision_fields: string[];
};

export async function getOwnerTenants(): Promise<{ tenants: TenantSummary[]; error: string | null }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { tenants: [], error: null };

  const { data: tenants, error } = await supabase
    .from("tenants")
    .select("id, name, subdomain, address, status, created_at, revision_note, revision_fields")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Error fetching tenants:", error);
    return {
      tenants: [],
      error: "Daftar kos gagal dimuat. Pastikan migrasi database terbaru sudah diterapkan, lalu muat ulang halaman.",
    };
  }

  return { tenants: (tenants as TenantSummary[]) || [], error: null };
}

export async function checkVerificationStatus() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { hasUnverified: false, hasVerified: false };

  const { data: tenants } = await supabase
    .from("tenants")
    .select("status")
    .eq("owner_id", user.id);

  if (!tenants || tenants.length === 0) return { hasUnverified: false, hasVerified: false };

  const hasUnverified = tenants.some(t => t.status === "UNVERIFIED");
  const hasVerified = tenants.some(t => t.status === "VERIFIED");

  return { hasUnverified, hasVerified };
}

export async function resubmitTenantRevision(
  tenantId: string,
  payload: KosPayload,
): Promise<{ success: true } | { success: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { success: false, error: "Sesi Anda berakhir. Silakan masuk kembali." };
  if (!UUID.test(tenantId)) {
    return { success: false, error: "Data kos tidak valid." };
  }
  if (!payload || typeof payload !== "object") {
    return { success: false, error: "Data revisi tidak valid." };
  }
  if (!Array.isArray(payload.photos) || payload.photos.length > 6 ||
      payload.photos.some((photo) => typeof photo !== "string")) {
    return { success: false, error: "Daftar foto tidak valid. Maksimal 6 foto dapat dikirim." };
  }
  const coverUrl = payload.cover_url ?? null;
  if (coverUrl !== null && !isOwnCoverUrl(coverUrl, user.id)) {
    return { success: false, error: "Foto sampul tidak valid. Silakan unggah ulang." };
  }
  const skuDocumentPath = payload.sku_document_path;
  if (typeof skuDocumentPath !== "string" || skuDocumentPath.length > 255) {
    return { success: false, error: "Bukti SKU tidak valid. Silakan unggah ulang dokumen." };
  }
  const [documentOwnerId, folder, filename, ...extraPathParts] = skuDocumentPath.split("/");
  if (
    documentOwnerId !== user.id ||
    folder !== "onboarding" ||
    extraPathParts.length > 0 ||
    !SKU_DOCUMENT_FILENAME.test(filename ?? "")
  ) {
    return { success: false, error: "Bukti SKU tidak valid. Silakan unggah ulang dokumen." };
  }

  const { data: uploadedFiles, error: fileError } = await supabase.storage
    .from("tenant-documents")
    .list(`${user.id}/onboarding`, { search: filename, limit: 100 });
  if (fileError) {
    console.error("Failed to verify uploaded tenant SKU document:", fileError);
    return { success: false, error: "Bukti SKU tidak dapat diverifikasi. Silakan unggah ulang." };
  }
  if (!uploadedFiles?.some((uploadedFile) => uploadedFile.name === filename)) {
    return { success: false, error: "Bukti SKU belum berhasil diunggah. Silakan unggah ulang." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profileError || profile?.role !== "owner") {
    if (profileError) console.error("Failed to verify tenant document resubmission owner:", profileError);
    return { success: false, error: "Hanya pemilik kos yang dapat mengirim ulang dokumen." };
  }

  const { data: tenant, error: tenantError } = await supabase
    .from("tenants")
    .select("id, owner_id, status, sku_document_path")
    .eq("id", tenantId)
    .eq("owner_id", user.id)
    .single();

  if (tenantError || !tenant) {
    if (tenantError) console.error("Failed to load tenant for document resubmission:", tenantError);
    return { success: false, error: "Data kos tidak ditemukan atau bukan milik akun Anda." };
  }
  if (tenant.status !== "NEEDS_REVISION") {
    return { success: false, error: "Dokumen kos ini tidak sedang menunggu perbaikan." };
  }

  const { data: gallery, error: galleryError } = await supabase
    .from("page_sections")
    .select("content")
    .eq("tenant_id", tenantId)
    .eq("section_type", "gallery")
    .maybeSingle();
  const { data: heroRows, error: heroError } = await supabase
    .from("page_sections")
    .select("content")
    .eq("tenant_id", tenantId)
    .eq("section_type", "hero");
  if (galleryError || heroError) {
    console.error("Failed to load current tenant photos before revision:", galleryError ?? heroError);
    return { success: false, error: "Data foto kos gagal dimuat. Silakan coba kembali." };
  }
  const oldCoverUrls = (heroRows ?? []).map((row) => heroImageUrl(row.content)).filter((url): url is string => !!url);

  const { error: updateError } = await supabase.rpc("resubmit_tenant_revision_types", {
    p_tenant_id: tenantId,
    p_data: payload as unknown as Json,
  });
  if (updateError) {
    console.error("Failed to resubmit tenant revision:", updateError);
    if (["22023", "23505", "28000", "42501"].includes(updateError.code)) {
      return { success: false, error: updateError.message };
    }
    if (updateError.code === "PGRST202") {
      return { success: false, error: "Fitur revisi belum siap. Jalankan migrasi 20261209000000 di Supabase." };
    }
    return { success: false, error: "Data revisi gagal dikirim. Silakan coba kembali." };
  }

  // Sampul disimpan di konten hero, terpisah dari Galeri. null berarti sampul dihapus,
  // dan halaman kos kembali memakai foto Galeri pertama.
  const coverError = await setHeroCover(supabase, tenantId, coverUrl);
  if (coverError) console.error("Failed to update tenant cover photo:", coverError);

  if (tenant.sku_document_path && tenant.sku_document_path !== skuDocumentPath) {
    const { error: removeError } = await supabase.storage
      .from("tenant-documents")
      .remove([tenant.sku_document_path]);
    if (removeError) {
      console.error("Failed to remove replaced tenant SKU document:", removeError);
    }
  }

  const oldPhotoUrls = ((gallery?.content as { images?: { url?: unknown }[] } | null)?.images ?? [])
    .map((image) => image?.url)
    .filter((url): url is string => typeof url === "string");
  // Foto yang masih dipakai di Galeri atau sebagai sampul tidak dihapus.
  const keptPhotoUrls = new Set(coverError ? [...payload.photos, ...oldCoverUrls] : payload.photos);
  if (coverUrl) keptPhotoUrls.add(coverUrl);
  const publicStoragePrefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/tenant-assets/${user.id}/`;
  const removedPhotoPaths = [...new Set([...oldPhotoUrls, ...oldCoverUrls])]
    .filter((url) => !keptPhotoUrls.has(url) && url.startsWith(publicStoragePrefix))
    .map((url) => url.slice(publicStoragePrefix.length))
    .filter((path) => /^onboarding\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(path));
  if (removedPhotoPaths.length) {
    const { error: removePhotosError } = await supabase.storage.from("tenant-assets").remove(removedPhotoPaths);
    if (removePhotosError) console.error("Failed to remove replaced tenant photos:", removePhotosError);
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/houses");
  revalidatePath("/admin/verifikasi");
  return { success: true };
}

export async function submitBoardingHouse(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Unauthorized" };
  }

  const name = formData.get("name") as string;
  const address = formData.get("address") as string;
  const branchName = formData.get("branchName") as string;
  const branchAddress = formData.get("branchAddress") as string;

  // 1. Insert Kos Utama dengan status 'UNVERIFIED'
  const { error: tenantError } = await supabase
    .from("tenants")
    .insert({
      owner_id: user.id,
      name: name,
      address: address,
      status: "UNVERIFIED" // Ini yang akan dicek oleh admin
    })
    .select()
    .single();

  if (tenantError) {
    return { error: tenantError.message };
  }

  // 2. Jika ada data Extend (Cabang Baru), insert juga
  if (branchName && branchName.trim() !== "") {
    await supabase
      .from("tenants")
      .insert({
        owner_id: user.id,
        name: branchName,
        address: branchAddress,
        status: "UNVERIFIED"
      });
  }

  return { success: true };
}

export async function createCabangBaru(name: string, subdomain: string) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "owner") {
      return { success: false, error: "Hanya Pemilik Kos yang dapat menambah cabang." };
    }

    const { data, error } = await supabase
      .from("tenants")
      .insert({
        owner_id: user.id,
        name: name,
        subdomain: subdomain,
        status: "UNVERIFIED"
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") { // unique violation
        return { success: false, error: "Subdomain tersebut sudah digunakan oleh kos lain." };
      }
      throw error;
    }

    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Terjadi kesalahan",
    };
  }
}
