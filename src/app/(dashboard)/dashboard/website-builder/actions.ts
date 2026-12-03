"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { detectImageFormat } from "@/lib/photo";
import { heroImageUrl } from "@/lib/kos-options";
import type { Json } from "@/types/database.types";

type SupabaseServer = Awaited<ReturnType<typeof createClient>>;

type SectionPayload = {
  tenantId: string;
  sectionType: string;
  content: Json;
  orderIndex: number;
};

/**
 * Update seksi bila sudah ada, insert bila belum.
 * Semua baris dengan section_type sama ikut diupdate supaya seksi duplikat
 * dari proses onboarding lama tidak menyimpan data yang berbeda.
 */
async function upsertSection(
  supabase: SupabaseServer,
  { tenantId, sectionType, content, orderIndex }: SectionPayload,
): Promise<string | null> {
  const { data: existing, error: selectError } = await supabase
    .from("page_sections")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("section_type", sectionType);

  if (selectError) return selectError.message;

  const ids = (existing ?? []).map((row) => row.id);
  if (ids.length > 0) {
    const { error } = await supabase
      .from("page_sections")
      .update({ content, order_index: orderIndex })
      .in("id", ids);
    return error?.message ?? null;
  }

  const { error } = await supabase.from("page_sections").insert({
    tenant_id: tenantId,
    section_type: sectionType,
    content,
    order_index: orderIndex,
  });
  return error?.message ?? null;
}

export async function saveWebsiteSettings(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Unauthorized" };
  }

  // 1. Simpan ke kos yang sedang dibuka di builder. Builder mengirim ID-nya sendiri,
  // dan server memastikan kos itu milik pengguna. Tanpa ini, pemilik dengan beberapa
  // cabang bisa menyimpan ke cabang lain, sehingga preview kembali ke data lama.
  const tenantId = formData.get("tenantId");
  if (typeof tenantId !== "string" || !tenantId) {
    return { error: "Kos yang sedang diedit tidak dikenali. Muat ulang halaman." };
  }

  const { data: tenant } = await supabase
    .from("tenants")
    .select("id, subdomain")
    .eq("id", tenantId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!tenant) {
    return { error: "Kos ini tidak ditemukan di akun Anda. Muat ulang halaman." };
  }

  const saveErrors: string[] = [];

  // 2. Ekstrak data tema
  const primaryColor = formData.get("primaryColor") as string;
  const fontFamily = formData.get("fontFamily") as string;
  const templateStyle = formData.get("templateStyle") as string || "modern";
  const theme = { primaryColor, fontFamily, templateStyle };

  const { error: themeError } = await supabase
    .from("tenants")
    .update({ theme })
    .eq("id", tenant.id);
  if (themeError) saveErrors.push(`tema (${themeError.message})`);

  // 3. Hero section
  const layoutOrderStr = formData.get("layoutOrder") as string;
  const layoutOrder = layoutOrderStr ? layoutOrderStr.split(",") : ["hero", "rooms", "features", "gallery"];

  // Hanya JPG, PNG, dan WebP sampai 5 MB. Jenis berkas ditentukan dari isinya,
  // bukan dari nama atau tipe kiriman, dan nama berkas dibuat sendiri.
  const IMAGE_TYPE = { jpeg: { ext: "jpg", mime: "image/jpeg" }, png: { ext: "png", mime: "image/png" }, webp: { ext: "webp", mime: "image/webp" } } as const;
  const rejected: string[] = [];

  async function uploadImage(file: File): Promise<string | null> {
    const format = file.size <= 5 * 1024 * 1024 ? await detectImageFormat(file) : null;
    if (!format) {
      rejected.push(file.name);
      return null;
    }
    const { ext, mime } = IMAGE_TYPE[format];
    // Folder pertama harus id pengguna, sama seperti unggahan pendaftaran kos yang sudah berhasil.
    // Kebijakan Storage dan validasi foto saat revisi kos sama-sama memeriksa folder ini.
    const fileName = `${user!.id}/builder/${tenant!.id}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from("tenant-assets")
      .upload(fileName, file, { contentType: mime });
    if (uploadError) {
      console.error("Website Builder: unggah foto gagal:", uploadError);
      rejected.push(`${file.name} (${uploadError.message})`);
      return null;
    }
    return supabase.storage.from("tenant-assets").getPublicUrl(fileName).data.publicUrl;
  }

  // Foto sampul (gambar pembuka) disimpan di konten hero, terpisah dari Galeri.
  // Sampul lama dibaca dari database, bukan dari kiriman browser, supaya tidak terhapus
  // atau tertukar saat menyimpan bagian lain.
  const { data: heroRows } = await supabase
    .from("page_sections")
    .select("content")
    .eq("tenant_id", tenant.id)
    .eq("section_type", "hero");
  let heroImage = heroRows?.map((row) => heroImageUrl(row.content)).find(Boolean) ?? null;
  const coverFile = formData.get("heroImage");
  if (coverFile instanceof File && coverFile.size > 0) {
    heroImage = (await uploadImage(coverFile)) ?? heroImage;
  }

  const heroContent = {
    title: formData.get("heroTitle") as string,
    subtitle: formData.get("heroSubtitle") as string,
    ctaText: formData.get("heroCtaText") as string,
    ...(heroImage ? { imageUrl: heroImage } : {}),
  };

  const heroError = await upsertSection(supabase, {
    tenantId: tenant.id,
    sectionType: "hero",
    content: heroContent,
    orderIndex: layoutOrder.indexOf("hero") + 1,
  });
  if (heroError) saveErrors.push(`teks pembuka (${heroError})`);

  // 4. Features section
  const feature1Text = formData.get("feature1Text") as string;
  const feature2Text = formData.get("feature2Text") as string;
  const feature3Text = formData.get("feature3Text") as string;

  const featuresContent = {
    title: formData.get("featuresTitle") as string || "Fasilitas & Keunggulan",
    roomsTitle: formData.get("roomsTitle") as string || "Pilihan Kamar",
    whatsappNumber: formData.get("whatsappNumber") as string || "",
    items: [
      { icon: "CheckCircle2", text: feature1Text },
      { icon: "CheckCircle2", text: feature2Text },
      { icon: "CheckCircle2", text: feature3Text },
    ].filter((item) => item.text),
  };

  const featuresError = await upsertSection(supabase, {
    tenantId: tenant.id,
    sectionType: "features",
    content: featuresContent,
    orderIndex: layoutOrder.indexOf("features") + 1,
  });
  if (featuresError) saveErrors.push(`fasilitas (${featuresError})`);

  // 5. Rooms section (hanya urutannya; kamar diambil otomatis dari Manajemen Kamar)
  const roomsError = await upsertSection(supabase, {
    tenantId: tenant.id,
    sectionType: "rooms",
    content: {},
    orderIndex: layoutOrder.indexOf("rooms") + 1,
  });
  if (roomsError) saveErrors.push(`daftar kamar (${roomsError})`);

  // 6. Gallery section
  const galleryImages: Array<{ url: string }> = [];
  const MAX_IMAGES = 6;

  for (let i = 0; i < MAX_IMAGES; i++) {
    const file = formData.get(`galleryImage${i}`) as File | null;
    const existingUrl = formData.get(`existingGalleryUrl${i}`) as string | null;

    if (file && file.size > 0) {
      const uploadedUrl = await uploadImage(file);
      // Foto baru ditolak: pertahankan foto lama di slot itu dan beri tahu pemilik.
      if (uploadedUrl) galleryImages.push({ url: uploadedUrl });
      else if (existingUrl) galleryImages.push({ url: existingUrl });
    } else if (existingUrl) {
      galleryImages.push({ url: existingUrl });
    }
  }

  const galleryError = await upsertSection(supabase, {
    tenantId: tenant.id,
    sectionType: "gallery",
    content: { title: "Galeri Foto", images: galleryImages } as Json,
    orderIndex: layoutOrder.indexOf("gallery") + 1,
  });
  if (galleryError) saveErrors.push(`galeri (${galleryError})`);

  if (saveErrors.length > 0) {
    return { error: `Perubahan gagal disimpan: ${saveErrors.join(", ")}.` };
  }

  revalidatePath("/dashboard/website-builder");
  revalidatePath(`/kos/${tenant.subdomain}`);

  const galleryUrls = galleryImages.map((image) => image.url);
  if (rejected.length) {
    return {
      success: "Perubahan lain disimpan.",
      photoError: `Foto ${rejected.join(", ")} gagal diunggah, jadi foto lama dipertahankan. Gunakan JPG, PNG, atau WebP maksimal 5 MB, lalu coba lagi.`,
      galleryUrls,
      heroImageUrl: heroImage,
    };
  }
  return { success: "Perubahan website berhasil disimpan!", galleryUrls, heroImageUrl: heroImage };
}
