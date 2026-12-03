import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { defaultRules, heroImageUrl, parseFacilities, parseRules, type TenantType } from "@/lib/kos-options";
import { emptyRoomType, initialForm, type WizardForm } from "@/components/dashboard/onboarding/types";
import { facilityList, groupByType } from "@/lib/room-map";
import { TenantRevisionWizard } from "./TenantRevisionWizard";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_REVISION_FIELDS = ["data_kos", "dokumen_sku", "kamar", "foto_fasilitas", "peraturan_deskripsi"];

function storedImages(content: unknown): string[] {
  if (!content || typeof content !== "object" || !("images" in content) || !Array.isArray(content.images)) return [];
  return content.images
    .map((image) => (image && typeof image === "object" && "url" in image ? image.url : null))
    .filter((url): url is string => typeof url === "string" && /^https?:\/\//.test(url))
    .slice(0, 6);
}

export default async function TenantRevisionPage({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  if (!UUID.test(tenantId)) notFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: tenant, error: tenantError } = await supabase
    .from("tenants")
    .select("id, owner_id, name, subdomain, address, sku_document_path, landmark, latitude, longitude, location_source, location_accuracy, description, facilities, rules, status, revision_note, revision_fields")
    .eq("id", tenantId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (tenantError) {
    console.error("Gagal memuat data kos untuk revisi:", tenantError);
    throw new Error("Data kos gagal dimuat. Silakan coba kembali.");
  }
  if (!tenant) notFound();
  if (tenant.status !== "NEEDS_REVISION") redirect("/dashboard/houses");

  const [
    { data: rooms, error: roomsError },
    { data: gallery, error: galleryError },
    { data: skuLink, error: skuLinkError },
    { data: heroRows },
  ] = await Promise.all([
    supabase
      .from("rooms")
      .select("name, price, room_type, tenant_type, size_length, size_width, facilities, created_at")
      .eq("boarding_house_id", tenantId)
      .is("deleted_at", null)
      .order("created_at", { ascending: true }),
    supabase.from("page_sections").select("content").eq("tenant_id", tenantId).eq("section_type", "gallery").maybeSingle(),
    tenant.sku_document_path
      ? supabase.storage
          .from("tenant-documents")
          .createSignedUrl(tenant.sku_document_path, 3600)
      : Promise.resolve({ data: null, error: null }),
    supabase.from("page_sections").select("content").eq("tenant_id", tenantId).eq("section_type", "hero").limit(1),
  ]);
  if (roomsError || galleryError) {
    console.error("Gagal memuat kamar atau foto kos untuk revisi:", roomsError ?? galleryError);
    throw new Error("Data kamar atau foto kos gagal dimuat. Silakan coba kembali.");
  }
  if (skuLinkError) console.error("Gagal membuat tautan bukti SKU untuk revisi:", skuLinkError);
  const skuDocumentUrl = skuLink?.signedUrl ?? null;

  const address = tenant.address ?? "";
  const splitAt = address.lastIndexOf(",");
  const roomTypes = groupByType(rooms ?? []).map((list) => ({
    type: list[0].room_type ?? "",
    tenantType: (list[0].tenant_type as TenantType | null) ?? null,
    sizeLength: Number(list[0].size_length ?? 3),
    sizeWidth: Number(list[0].size_width ?? 3),
    price: String(Math.round(Number(list[0].price))),
    facilities: facilityList(list[0].facilities),
    rooms: list.map((room) => room.name).join(", "),
  }));
  const existingPhotos = storedImages(gallery?.content);
  const form: WizardForm = {
    ...initialForm,
    name: tenant.name,
    subdomain: tenant.subdomain ?? "",
    subdomainTouched: true,
    existingSkuDocumentPath: tenant.sku_document_path,
    existingSkuDocumentUrl: skuDocumentUrl,
    street: splitAt >= 0 ? address.slice(0, splitAt).trim() : address,
    region: splitAt >= 0 ? address.slice(splitAt + 1).trim() : "",
    landmark: tenant.landmark ?? "",
    latitude: tenant.latitude,
    longitude: tenant.longitude,
    locationSource: tenant.location_source,
    locationAccuracy: tenant.location_accuracy,
    // Konfirmasi lama tidak berlaku: pemilik harus memeriksa ulang pin setelah revisi.
    locationConfirmed: false,
    roomTypes: roomTypes.length ? roomTypes : [emptyRoomType],
    existingPhotos,
    existingCover: heroImageUrl(heroRows?.[0]?.content),
    facilities: parseFacilities(tenant.facilities),
    rules: parseRules(tenant.rules) ?? defaultRules,
    description: tenant.description ?? "",
    agree: true,
  };
  const revisionFields = tenant.revision_fields?.length ? tenant.revision_fields : DEFAULT_REVISION_FIELDS;

  return (
    <TenantRevisionWizard
      tenantId={tenant.id}
      initialForm={form}
      revisionFields={revisionFields}
      revisionNote={tenant.revision_note}
    />
  );
}
