import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Ban, CheckCircle2, Clock, ExternalLink, MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  facilityGroups,
  formatRupiah,
  formatSize,
  parseFacilities,
  parseRules,
  rulesToLines,
  tenantTypeLabel,
  type TenantType,
} from "@/lib/kos-options";
import { facilityList as roomFacilityList, groupByType } from "@/lib/room-map";
import { ConfirmStatusToggle } from "@/components/admin/ConfirmStatusToggle";
import { setTenantStatus } from "../actions";
import { ReturnForRevisionButton } from "../ReturnForRevisionButton";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const locationSourceLabels: Record<string, string> = {
  gps: "GPS perangkat",
  manual_pin: "Pin manual",
  search: "Pencarian",
  maps_link: "Link Maps",
  phone_gps: "GPS HP",
};

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <h2 className="text-base font-bold text-gray-900">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-sm text-gray-600">{label}</dt>
      <dd className="text-sm font-medium text-gray-900">{children}</dd>
    </div>
  );
}

/** Rentang harga dari semua kamar, mis. "Rp 1.200.000" atau "Rp 1.000.000 - Rp 1.500.000". */
function priceRange(prices: number[]) {
  if (!prices.length) return "-";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatRupiah(min) : `${formatRupiah(min)} - ${formatRupiah(max)}`;
}

export default async function AdminVerifikasiDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: tenant } = await supabase
    .from("tenants")
    .select("*, profiles!tenants_owner_id_fkey (full_name, email, phone)")
    .eq("id", id)
    .maybeSingle();
  if (!tenant) notFound();

  let skuDocumentUrl: string | null = null;
  let skuDocumentError = false;
  if (tenant.sku_document_path) {
    const { data, error } = await supabase.storage
      .from("tenant-documents")
      .createSignedUrl(tenant.sku_document_path, 300);
    if (error) {
      console.error("Gagal membuat tautan bukti SKU:", error);
      skuDocumentError = true;
    }
    else skuDocumentUrl = data.signedUrl;
  }

  const [{ data: rooms }, { data: gallery }] = await Promise.all([
    supabase
      .from("rooms")
      .select("id, name, price, room_type, tenant_type, size_length, size_width, facilities")
      .eq("boarding_house_id", id)
      .is("deleted_at", null)
      .order("name"),
    supabase.from("page_sections").select("content").eq("tenant_id", id).eq("section_type", "gallery").maybeSingle(),
  ]);

  const owner = Array.isArray(tenant.profiles) ? tenant.profiles[0] : tenant.profiles;
  const verified = tenant.status === "VERIFIED";
  const revoked = tenant.status === "REVOKED";
  const needsRevision = tenant.status === "NEEDS_REVISION";
  const roomList = rooms ?? [];
  const facilities = parseFacilities(tenant.facilities);
  const facilityList = facilityGroups.map((g) => ({ title: g.title, items: facilities[g.id] ?? [] })).filter((g) => g.items.length > 0);
  const rules = parseRules(tenant.rules);
  const ruleLines = rules ? rulesToLines(rules) : [];
  const hasCoords = typeof tenant.latitude === "number" && typeof tenant.longitude === "number";
  const locationSource = typeof tenant.location_source === "string" ? tenant.location_source : null;
  const locationAccuracy =
    typeof tenant.location_accuracy === "number" ? tenant.location_accuracy : null;
  const locationWarningReasons: string[] = [];
  if (!hasCoords) locationWarningReasons.push("Titik belum ditandai di peta.");
  if (!locationSource) locationWarningReasons.push("Sumber titik belum tercatat.");
  if (locationSource === "search") {
    locationWarningReasons.push("Titik berasal dari hasil pencarian, bukan pin pada bangunan kos.");
  }
  if (locationAccuracy !== null && locationAccuracy > 50) {
    locationWarningReasons.push(`Akurasi ±${Math.round(locationAccuracy)} m terlalu rendah.`);
  }
  const images = ((gallery?.content as { images?: { url?: unknown }[] } | null)?.images ?? [])
    .map((i) => i?.url)
    .filter((u): u is string => typeof u === "string" && /^https?:\/\//.test(u));
  const types = [...new Set(roomList.map((r) => r.tenant_type).filter((t): t is TenantType => t === "putra" || t === "putri" || t === "campur"))];

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 sm:p-8">
      <Link href="/admin/verifikasi" className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-900">
        <ArrowLeft className="size-4" />
        Kembali ke daftar
      </Link>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-gray-900">{tenant.name}</h1>
            {verified ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">
                <CheckCircle2 className="size-3.5" />
                Terverifikasi
              </span>
            ) : revoked ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700">
                <Ban className="size-3.5" />
                Akses Dicabut
              </span>
            ) : needsRevision ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-800">
                <Clock className="size-3.5" />
                Perlu Perbaikan
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                <Clock className="size-3.5" />
                Menunggu Verifikasi
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-gray-600">
            Didaftarkan {new Date(tenant.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })} · /kos/{tenant.subdomain}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {needsRevision ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm font-semibold text-orange-800">
              <Clock className="size-4" />
              Menunggu perbaikan dari pemilik
            </span>
          ) : (
            <ConfirmStatusToggle
              action={setTenantStatus}
              fields={{ id: tenant.id, to: verified ? "REVOKED" : "VERIFIED" }}
              checked={verified}
              onLabel="Terverifikasi"
              offLabel={revoked ? "Akses Dicabut" : "Menunggu Verifikasi"}
              title={verified ? `Cabut akses ${tenant.name}?` : `Verifikasi ${tenant.name}?`}
              description={
                verified
                  ? "Akses kos akan dicabut dan pemilik tidak bisa memakai dashboard sampai diverifikasi ulang."
                  : "Kos akan disetujui dan pemilik bisa memakai dashboard serta website kos."
              }
              confirmLabel={verified ? "Cabut Akses" : "Verifikasi Kos Ini"}
              destructive={verified}
              ariaLabel={`${verified ? "Cabut akses" : "Verifikasi"} ${tenant.name}`}
              onIcon={<CheckCircle2 className="size-3.5" />}
              offIcon={revoked ? <Ban className="size-3.5" /> : <Clock className="size-3.5" />}
            />
          )}
          {tenant.status === "UNVERIFIED" && (
            <ReturnForRevisionButton tenantId={tenant.id} tenantName={tenant.name} />
          )}
        </div>
      </header>

      <Card title="Pemilik">
        <dl className="divide-y divide-gray-100">
          <Row label="Nama">{owner?.full_name || "-"}</Row>
          <Row label="Email">{owner?.email || "-"}</Row>
          <Row label="Telepon">{owner?.phone || "-"}</Row>
        </dl>
      </Card>

      {needsRevision && (
        <Card title="Instruksi Revisi">
          <p className="whitespace-pre-wrap text-sm text-gray-800">
            {tenant.revision_note || "Pemilik diminta melengkapi data kos."}
          </p>
          {!!tenant.revision_fields?.length && (
            <ul className="mt-3 list-inside list-disc text-sm text-gray-700">
              {tenant.revision_fields.map((field: string) => <li key={field}>{field}</li>)}
            </ul>
          )}
        </Card>
      )}

      <Card title="Lokasi">
        <dl className="divide-y divide-gray-100">
          <Row label="Alamat">{tenant.address || "-"}</Row>
          <Row label="Patokan">{tenant.landmark || "-"}</Row>
          <Row label="Titik peta">
            {hasCoords ? (
              <a
                href={`https://www.openstreetmap.org/?mlat=${tenant.latitude}&mlon=${tenant.longitude}#map=17/${tenant.latitude}/${tenant.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-primary hover:underline"
              >
                <MapPin className="size-4" />
                Lihat di peta ({Number(tenant.latitude).toFixed(5)}, {Number(tenant.longitude).toFixed(5)})
              </a>
            ) : (
              "Belum ditandai di peta"
            )}
          </Row>
          <Row label="Sumber titik">
            <span className="inline-flex items-center rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700">
              {locationSource ? locationSourceLabels[locationSource] ?? locationSource : "Belum diketahui"}
            </span>
          </Row>
          <Row label="Akurasi titik">
            {locationAccuracy === null ? "Tidak tersedia" : `±${Math.round(locationAccuracy)} m`}
          </Row>
        </dl>
        {locationWarningReasons.length > 0 && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-semibold">Periksa kembali titik lokasi sebelum menyetujui.</p>
            <p className="mt-1">
              {locationWarningReasons.join(" ")} Minta pemilik menggeser pin manual tepat ke bangunan kos.
            </p>
          </div>
        )}
      </Card>

      <Card title="Bukti Surat Keterangan Usaha (SKU)">
        {skuDocumentUrl ? (
          <a
            href={skuDocumentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            <ExternalLink className="size-4" />
            Buka bukti SKU
          </a>
        ) : skuDocumentError ? (
          <p role="alert" className="text-sm text-red-700">
            Bukti SKU terdaftar, tetapi tautan dokumen gagal dibuat. Muat ulang halaman atau hubungi dukungan teknis.
          </p>
        ) : (
          <p className="text-sm text-gray-600">Bukti SKU belum tersedia.</p>
        )}
        <p className="mt-2 text-xs text-gray-600">
          Periksa apakah dokumen memuat perincian, tanda tangan desa, dan stempel desa.
        </p>
      </Card>

      <Card title="Kamar">
        <dl className="divide-y divide-gray-100">
          <Row label="Jumlah kamar">{roomList.length}</Row>
          <Row label="Jenis penghuni">{types.length ? types.map((t) => tenantTypeLabel[t]).join(", ") : "-"}</Row>
          <Row label="Harga per bulan">{priceRange(roomList.map((r) => r.price))}</Row>
        </dl>
        <ul aria-label="Tipe kamar" className="mt-4 space-y-3">
          {groupByType(roomList).map((list) => (
            <li key={list[0].id} className="rounded-lg border border-gray-200 p-3 text-sm">
              <p className="font-semibold text-gray-900">
                {list[0].room_type || "Kamar"} · {list.length} kamar · {formatRupiah(Number(list[0].price))} per bulan
              </p>
              <p className="text-gray-700">
                {[
                  list[0].tenant_type && tenantTypeLabel[list[0].tenant_type as TenantType],
                  list[0].size_length && list[0].size_width && formatSize(list[0].size_length, list[0].size_width),
                  roomFacilityList(list[0].facilities).join(", "),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className="break-words text-gray-600">Nomor: {list.map((room) => room.name).join(", ")}</p>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Deskripsi">
        {tenant.description ? <p className="whitespace-pre-line text-sm text-gray-800">{tenant.description}</p> : <p className="text-sm text-gray-600">Belum diisi.</p>}
      </Card>

      <Card title="Fasilitas">
        {facilityList.length ? (
          <div className="space-y-4">
            {facilityList.map((group) => (
              <div key={group.title}>
                <p className="text-sm font-semibold text-gray-800">{group.title}</p>
                <ul className="mt-1.5 flex flex-wrap gap-2">
                  {group.items.map((item) => (
                    <li key={item} className="rounded-md bg-gray-100 px-2.5 py-1 text-sm text-gray-700">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-600">Belum diisi.</p>
        )}
      </Card>

      <Card title="Peraturan">
        {ruleLines.length ? (
          <ul className="list-disc space-y-1 pl-5 text-sm text-gray-800">
            {ruleLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-600">Belum diisi.</p>
        )}
      </Card>

      <Card title={`Foto (${images.length})`}>
        {images.length ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {images.map((url) => (
              <li key={url} className="aspect-[4/3] overflow-hidden rounded-lg border border-gray-200 bg-gray-100">
                <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Buka foto ukuran penuh" className="block size-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`Foto ${tenant.name}`} className="size-full object-contain" />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-600">Pemilik belum mengunggah foto.</p>
        )}
      </Card>

      <Link href={`/kos/${tenant.subdomain}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
        <ExternalLink className="size-4" />
        Buka halaman publik kos
      </Link>
    </div>
  );
}
