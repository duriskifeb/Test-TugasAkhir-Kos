"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { detectImageFormat } from "@/lib/photo";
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

  // 1. Ambil tenant dengan dukungan multi-cabang (cookie)
  const { data: allTenants } = await supabase
    .from("tenants")
    .select("id, subdomain")
    .eq("owner_id", user.id);

  if (!allTenants || allTenants.length === 0) {
    return { error: "Kos belum terdaftar." };
  }

  const { cookies } = await import("next/headers");
  const cookieStore = await cookies();
  const savedTenantId = cookieStore.get('active_tenant_id')?.value;

  let tenant = allTenants[0];
  if (savedTenantId) {
    tenant = allTenants.find((item) => item.id === savedTenantId) ?? tenant;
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

  const heroContent = {
    title: formData.get("heroTitle") as string,
    subtitle: formData.get("heroSubtitle") as string,
    ctaText: formData.get("heroCtaText") as string,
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
  // Hanya JPG, PNG, dan WebP sampai 5 MB. Jenis berkas ditentukan dari isinya,
  // bukan dari nama atau tipe kiriman, dan nama berkas dibuat sendiri.
  const IMAGE_TYPE = { jpeg: { ext: "jpg", mime: "image/jpeg" }, png: { ext: "png", mime: "image/png" }, webp: { ext: "webp", mime: "image/webp" } } as const;
  const rejected: string[] = [];

  for (let i = 0; i < MAX_IMAGES; i++) {
    const file = formData.get(`galleryImage${i}`) as File | null;
    const existingUrl = formData.get(`existingGalleryUrl${i}`) as string | null;

    if (file && file.size > 0) {
      const format = file.size <= 5 * 1024 * 1024 ? await detectImageFormat(file) : null;
      let uploaded = false;

      if (format) {
        const { ext, mime } = IMAGE_TYPE[format];
        const fileName = `${tenant.id}/${crypto.randomUUID()}.${ext}`;
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('tenant-assets')
          .upload(fileName, file, { contentType: mime });

        if (!uploadError && uploadData) {
          const { data: { publicUrl } } = supabase.storage
            .from('tenant-assets')
            .getPublicUrl(fileName);
          galleryImages.push({ url: publicUrl });
          uploaded = true;
        } else if (uploadError) {
          rejected.push(`${file.name} (${uploadError.message})`);
        }
      }

      if (!uploaded) {
        // Foto baru ditolak: pertahankan foto lama di slot itu dan beri tahu pemilik.
        if (!format || !rejected.some((name) => name.startsWith(`${file.name} (`))) {
          rejected.push(file.name);
        }
        if (existingUrl) galleryImages.push({ url: existingUrl });
      }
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
      success: `Perubahan disimpan, tetapi foto ${rejected.join(", ")} tidak diunggah. Gunakan JPG, PNG, atau WebP maksimal 5 MB.`,
      galleryUrls,
    };
  }
  return { success: "Perubahan website berhasil disimpan!", galleryUrls };
}
