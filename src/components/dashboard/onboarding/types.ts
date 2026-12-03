import {
  defaultRules,
  facilityGroups,
  highlightsFrom,
  parseFacilities,
  roomGroupIds,
  SKU_DOCUMENT_MAX_BYTES,
  SKU_DOCUMENT_MIME_TYPES,
  type Facilities,
  type KosPayload,
  type PhotoCategoryId,
  type Rules,
  type TenantType,
} from "@/lib/kos-options";
import { parseRoomNames } from "@/lib/room-map";

export type RoomTypeForm = {
  type: string;
  tenantType: TenantType | null;
  sizeLength: number;
  sizeWidth: number;
  /** Hanya angka, tanpa pemisah ribuan. */
  price: string;
  facilities: string[];
  /** Daftar nomor kamar dipisah koma, misalnya "101, 102, 201". */
  rooms: string;
};

export const emptyRoomType: RoomTypeForm = { type: "", tenantType: null, sizeLength: 3, sizeWidth: 3, price: "", facilities: [], rooms: "" };

export type WizardForm = {
  name: string;
  subdomain: string;
  subdomainTouched: boolean;
  skuDocument: File | null;
  existingSkuDocumentPath: string | null;
  existingSkuDocumentUrl: string | null;
  street: string;
  region: string;
  landmark: string;
  latitude: number | null;
  longitude: number | null;
  locationSource: string | null;
  locationAccuracy: number | null;
  /** Pemilik wajib memastikan sendiri bahwa pin berada di bangunan kos. */
  locationConfirmed: boolean;
  roomTypes: RoomTypeForm[];
  photos: Record<PhotoCategoryId, File[]>;
  existingPhotos: string[];
  /** Sampul yang sudah tersimpan (hanya saat revisi). */
  existingCover: string | null;
  facilities: Facilities;
  rules: Rules;
  description: string;
  agree: boolean;
};

export const initialForm: WizardForm = {
  name: "",
  subdomain: "",
  subdomainTouched: false,
  skuDocument: null,
  existingSkuDocumentPath: null,
  existingSkuDocumentUrl: null,
  street: "",
  region: "",
  landmark: "",
  latitude: null,
  longitude: null,
  locationSource: null,
  locationAccuracy: null,
  locationConfirmed: false,
  roomTypes: [emptyRoomType],
  photos: { cover: [], other: [] },
  existingPhotos: [],
  existingCover: null,
  facilities: {},
  rules: defaultRules,
  description: "",
  agree: false,
};

export const roomCount = (roomTypes: RoomTypeForm[]) => roomTypes.reduce((total, t) => total + parseRoomNames(t.rooms).names.length, 0);

/** Fasilitas kos yang disimpan: pilihan bersama ditambah gabungan fasilitas kamar semua tipe. */
/** Foto baru yang akan diunggah: sampul (bila ada) lebih dulu, lalu foto Galeri. */
export function photoFiles(form: WizardForm): File[] {
  return [...form.photos.cover, ...form.photos.other];
}

/** Memisahkan alamat hasil unggah photoFiles menjadi alamat sampul baru dan alamat foto Galeri baru. */
export function splitPhotoUrls(form: WizardForm, urls: string[]): { coverUrl: string | null; galleryUrls: string[] } {
  const coverCount = form.photos.cover.length;
  return { coverUrl: coverCount ? urls[0] ?? null : null, galleryUrls: urls.slice(coverCount) };
}

export function allFacilities(form: WizardForm): Facilities {
  const merged: Facilities = { ...form.facilities };
  for (const group of facilityGroups.filter((g) => roomGroupIds.includes(g.id))) {
    const picked = group.items.filter((item) => form.roomTypes.some((t) => t.facilities.includes(item)));
    // "Tanpa Kasur" tidak ditulis bila ada tipe lain yang memakai kasur.
    const kept = picked.filter((item) => !(item.startsWith("Tanpa ") && picked.includes(item.slice(6))));
    if (kept.length) merged[group.id] = kept;
    else delete merged[group.id];
  }
  return parseFacilities(merged);
}

/** Menyusun muatan untuk fungsi database dari isian wizard dan alamat foto yang sudah diunggah. */
export function buildPayload(
  form: WizardForm,
  photoUrls: string[],
  skuDocumentPath: string,
  coverUrl: string | null = null,
): KosPayload {
  const facilities = allFacilities(form);
  return {
    name: form.name.trim(),
    subdomain: form.subdomain,
    sku_document_path: skuDocumentPath,
    address: `${form.street.trim()}, ${form.region.trim()}`,
    landmark: form.landmark.trim(),
    latitude: form.latitude,
    longitude: form.longitude,
    location_source: form.locationSource,
    location_accuracy: form.locationAccuracy,
    description: form.description.trim(),
    facilities,
    rules: form.rules,
    highlights: highlightsFrom(facilities),
    photos: photoUrls,
    cover_url: coverUrl,
    room_types: form.roomTypes.map((t) => ({
      type: t.type.trim(),
      tenant_type: t.tenantType as TenantType,
      size_length: t.sizeLength,
      size_width: t.sizeWidth,
      price: Number(t.price),
      facilities: t.facilities,
      names: parseRoomNames(t.rooms).names,
    })),
  };
}

/** Masalah pertama pada daftar tipe kamar, atau null bila sudah lengkap. */
export function roomTypesProblem(roomTypes: RoomTypeForm[]): string | null {
  const required = facilityGroups.filter((g) => g.required);
  const seen = new Set<string>();

  for (const [i, t] of roomTypes.entries()) {
    const label = `Tipe ${i + 1}${t.type.trim() ? ` (${t.type.trim()})` : ""}`;
    if (roomTypes.length > 1 && !t.type.trim()) return `${label}: isi nama tipe supaya bisa dibedakan.`;
    if (!t.tenantType) return `${label}: pilih tipe penyewa yang diperbolehkan.`;
    if (!(Number(t.price) > 0)) return `${label}: isi harga sewa per bulan.`;
    const missing = required.filter((g) => !g.items.some((item) => t.facilities.includes(item)));
    if (missing.length) return `${label}: pilih fasilitas ${missing.map((g) => g.title).join(" dan ")}.`;
    const { names, error } = parseRoomNames(t.rooms);
    if (error) return `${label}: ${error}`;
    const taken = names.find((name) => seen.has(name.toLowerCase()));
    if (taken) return `${label}: nomor ${taken} sudah dipakai tipe lain.`;
    names.forEach((name) => seen.add(name.toLowerCase()));
  }

  return seen.size > 100 ? `Total ${seen.size} kamar. Paling banyak 100 saat pendaftaran; sisanya ditambah setelah kos diverifikasi.` : null;
}

export type Errors = Partial<Record<string, string>>;

export type StepProps = {
  form: WizardForm;
  set: (patch: Partial<WizardForm>) => void;
  errors: Errors;
  revisionFields?: string[];
};

export const stepTitles = ["Data Kos", "Kamar Kos", "Foto & Fasilitas"] as const;

export function validateStep(form: WizardForm, step: number): Errors {
  const errors: Errors = {};

  if (step === 0) {
    if (form.name.trim().length < 3) errors.name = "Nama kos minimal 3 karakter.";
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.subdomain) || form.subdomain.length < 3) {
      errors.subdomain = "Link website minimal 3 karakter: huruf kecil, angka, dan tanda hubung.";
    }
    if (!form.skuDocument && !form.existingSkuDocumentPath) errors.skuDocument = "Bukti SKU wajib diunggah.";
    else if (form.skuDocument && !SKU_DOCUMENT_MIME_TYPES.some((type) => type === form.skuDocument?.type)) {
      errors.skuDocument = "Bukti SKU harus berupa PDF, JPG, atau PNG.";
    } else if (form.skuDocument && form.skuDocument.size > SKU_DOCUMENT_MAX_BYTES) {
      errors.skuDocument = "Ukuran bukti SKU maksimal 5 MB.";
    }
    if (!form.street.trim()) errors.street = "Alamat jalan wajib diisi.";
    if (!form.region.trim()) errors.region = "Kelurahan, kecamatan, dan kota wajib diisi.";
    if (form.latitude === null || form.longitude === null) {
      errors.location = "Titik lokasi kos wajib ditandai di peta.";
    }
    if (!form.locationConfirmed) {
      errors.locationConfirmed = "Centang konfirmasi bahwa pin sudah tepat di bangunan kos.";
    }
    if (form.landmark.length > 500) errors.landmark = "Patokan alamat maksimal 500 karakter.";
  }

  if (step === 1) {
    const problem = roomTypesProblem(form.roomTypes);
    if (problem) errors.roomTypes = problem;
  }

  if (step === 2) {
    if (form.description.length > 1500) errors.description = "Deskripsi maksimal 1500 karakter.";
    if (!form.agree) errors.agree = "Anda perlu menyetujui Kebijakan Privasi untuk melanjutkan.";
  }

  return errors;
}
