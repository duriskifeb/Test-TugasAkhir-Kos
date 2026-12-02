import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, Check, MapPin, X } from "lucide-react";
import { type RoomState } from "./RoomCard";
import { PublicRooms } from "./PublicRooms";
import { ClosedKos } from "./ClosedKos";
import { EditableField } from "@/components/builder/EditableField";
import { PreviewImage } from "@/components/builder/PreviewImage";
import { PreviewLiveBridge } from "@/components/builder/PreviewLiveBridge";
import { TenantHero } from "./TenantHero";
import { looks, toTemplateStyle } from "./looks";
import { KosMap } from "@/components/KosMap";
import { PublicNavbar } from "@/components/PublicNavbar";
import { facilityGroups, parseFacilities, parseRules, rulesToLines } from "@/lib/kos-options";
import { absoluteUrl, SITE_NAME, trimForTitle } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ subdomain: string }>;
}): Promise<Metadata> {
  const { subdomain } = await params;
  const supabase = await createClient();

  const { data: tenant } = await supabase
    .from("tenants")
    .select("name, description, address, landmark, status")
    .eq("subdomain", subdomain)
    .maybeSingle();

  if (!tenant || tenant.status !== "VERIFIED") {
    return {
      title: "Kos tidak ditemukan",
      robots: { index: false, follow: false },
    };
  }

  const place = trimForTitle(tenant.address || tenant.landmark, 48);
  const title = place ? `${tenant.name} — Kos di ${place}` : `${tenant.name} — Kos & Sewa Kamar`;
  const description =
    tenant.description?.replace(/\s+/g, " ").trim() ||
    `Lihat kamar, harga, fasilitas, dan lokasi ${tenant.name}${place ? ` di ${place}` : ""}. Booking kamar kos langsung dari halaman resmi Build Kos.`;

  return {
    title,
    description,
    keywords: [
      tenant.name,
      "kos",
      "sewa kos",
      "sewa kamar kos",
      "kamar kos",
      "booking kos",
      place,
      "kos murah",
      SITE_NAME,
    ].filter(Boolean),
    alternates: {
      canonical: `/kos/${subdomain}`,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    openGraph: {
      type: "website",
      locale: "id_ID",
      url: `/kos/${subdomain}`,
      siteName: SITE_NAME,
      title,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

// Default content if not configured
const defaultContent = {
  hero: {
    title: "Selamat Datang di Kos Kami",
    subtitle: "Pilihan terbaik untuk kenyamanan dan keamanan tempat tinggal Anda.",
    ctaText: "Lihat Kamar",
  },
  features: {
    title: "Fasilitas & Keunggulan",
    items: [
      { icon: "CheckCircle2", text: "Lokasi Strategis" },
      { icon: "CheckCircle2", text: "Keamanan 24 Jam" },
      { icon: "CheckCircle2", text: "Kebersihan Terjamin" },
    ],
  },
};

const fontStacks: Record<string, string> = {
  Inter: "var(--font-tenant-inter), ui-sans-serif, system-ui, sans-serif",
  "Plus Jakarta Sans": "var(--font-tenant-jakarta), ui-sans-serif, system-ui, sans-serif",
  Merriweather: "'Merriweather', Georgia, serif",
};

const DEFAULT_PRIMARY = "#2f5bdc";

// Pilih teks putih atau tua mana yang kontrasnya lebih tinggi terhadap warna pilihan pemilik.
function onColor(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const inkL = 0.019;
  return 1.05 / (L + 0.05) >= (L + 0.05) / (inkL + 0.05) ? "#ffffff" : "#1c2541";
}

export default async function PublicTenantPage(props: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<{ preview?: string }>;
}) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  // Hanya panel tengah builder yang memakai ?preview=... . Field dieditabel
  // lewat props SSR yang sama, bukan mutasi DOM setelah hydration.
  const isBuilderPreview = searchParams.preview !== undefined;
  const supabase = await createClient();

  // 1. Ambil data tenant (Gunakan maybeSingle agar tidak melempar error keras jika tidak ketemu)
  const { data: tenant, error: tenantError } = await supabase
    .from("tenants")
    .select("*")
    .eq("subdomain", params.subdomain)
    .maybeSingle();

  if (tenantError) {
    console.error("Error fetching tenant:", JSON.stringify(tenantError));
  }

  // Jika tidak ditemukan atau belum diverifikasi, tampilkan 404
  if (!tenant || tenant.status !== "VERIFIED") {
    notFound();
  }
  // Kos yang akun pemiliknya disuspend admin ditutup untuk publik.
  const { data: closed } = await supabase.rpc("closed_kos");
  if (closed?.includes(tenant.id)) return <ClosedKos name={tenant.name} />;

  // 2. Ambil tema
  const theme: { primaryColor: string; fontFamily: string; templateStyle?: string } =
    (tenant.theme as { primaryColor: string; fontFamily: string; templateStyle?: string } | null) ?? {
      primaryColor: DEFAULT_PRIMARY,
      fontFamily: "Inter",
    };

  // Nilai warna dari database divalidasi sebelum masuk ke style, bukan disisipkan sebagai CSS mentah.
  const primary = /^#[0-9a-f]{6}$/i.test(theme.primaryColor ?? "") ? theme.primaryColor : DEFAULT_PRIMARY;
  const themeVars = {
    fontFamily: fontStacks[theme.fontFamily] ?? fontStacks.Inter,
    "--color-primary": primary,
    "--color-primary-hover": `color-mix(in srgb, ${primary} 86%, #000)`,
    "--color-primary-soft": `color-mix(in srgb, ${primary} 9%, #fff)`,
    "--color-primary-tint": `color-mix(in srgb, ${primary} 22%, #fff)`,
    "--color-on-primary": onColor(primary),
  } as React.CSSProperties;

  // 3. Ambil seksi halaman (page sections)
  const { data: sections } = await supabase
    .from("page_sections")
    .select("*")
    .eq("tenant_id", tenant.id)
    .order("order_index", { ascending: true });

  // Parsing seksi fallback
  const heroSection = (sections?.find((s) => s.section_type === "hero")?.content as any) ?? defaultContent.hero;
  const featuresSection =
    (sections?.find((s) => s.section_type === "features")?.content as any) ?? defaultContent.features;
  const gallerySection =
    (sections?.find((s) => s.section_type === "gallery")?.content as any) ?? { title: "Galeri Foto", images: [] };

  // Foto hero memakai foto galeri yang sudah diunggah pemilik, supaya tidak perlu kolom baru di database.
  const heroImageUrl: string | undefined = Array.isArray(gallerySection.images)
    ? gallerySection.images.map((img: { url?: unknown }) => img?.url).find((url: unknown) => typeof url === "string" && url.length > 0)
    : undefined;

  // Informasi kos dari pendaftaran (lokasi, fasilitas, peraturan). JSON dari database dibaca lewat penyaring.
  const facilities = parseFacilities(tenant.facilities);
  const facilityList = facilityGroups.map((g) => ({ title: g.title, items: facilities[g.id] ?? [] })).filter((g) => g.items.length > 0);
  const rules = parseRules(tenant.rules);
  const ruleLines = rules ? rulesToLines(rules) : [];
  const hasCoords = typeof tenant.latitude === "number" && typeof tenant.longitude === "number";
  const location = hasCoords
    ? {
        latitude: tenant.latitude as number,
        longitude: tenant.longitude as number,
        accuracy: typeof tenant.location_accuracy === "number" ? tenant.location_accuracy : null,
      }
    : null;
  const hasInfo = !!tenant.landmark || hasCoords || facilityList.length > 0 || ruleLines.length > 0;

  // 4. Semua kamar ditampilkan beserta statusnya; hanya yang tersedia bisa dipesan.
  const [{ data: allRooms }, { data: held }] = await Promise.all([
    supabase.from("rooms").select("*").eq("boarding_house_id", tenant.id).is("deleted_at", null).order("price", { ascending: true }),
    // Kamar yang bukti bayarnya menunggu verifikasi. Sebelum migrasi dijalankan, daftar ini kosong.
    supabase.rpc("held_rooms", { p_tenant_id: tenant.id }),
  ]);
  const heldIds = new Set(held ?? []);
  const roomState = (room: { id: string; status: string }): RoomState =>
    room.status === "occupied" ? "terisi" : room.status === "maintenance" ? "perbaikan" : heldIds.has(room.id) ? "dibooking" : "tersedia";
  const rooms = (allRooms ?? []).map((room) => ({ ...room, state: roomState(room) }));
  const availableCount = rooms.filter((room) => room.state === "tersedia").length;

  // 5. Tentukan Urutan Render Layout Berdasarkan Database
  const sectionTypesToRender =
    sections && sections.length > 0 ? sections.map((s) => s.section_type) : ["hero", "rooms", "features", "gallery"];

  // Gaya template: modern, minimalist, bold (lihat looks.ts)
  const templateStyle = toTemplateStyle(theme.templateStyle);
  const look = looks[templateStyle];
  const containerClass = look.card;
  const mediaClass = look.media;

  // Kontak WhatsApp pemilik diambil dari Website Builder → Daftar Kamar.
  // Nomor yang kosong membuat tombol WhatsApp tidak ditampilkan sama sekali.
  const waNumber = String(featuresSection.whatsappNumber ?? "").replace(/\D/g, "");
  const whatsappLink = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(
        `Halo, saya tertarik dengan kos ${tenant.name}. Apakah masih ada kamar tersedia?`,
      )}`
    : null;

  // Laporan keluhan tetap bisa dijangkau dari halaman publik. Bila nomor kosong,
  // tautan jatuh ke dashboard penyewa agar tidak menjadi tautan mati.
  const generateComplaintLink = () => {
    if (!waNumber) return "/renter/dashboard/keluhan";
    const message = encodeURIComponent(
      `Halo Admin ${tenant.name}, saya penghuni kos ingin mengajukan laporan keluhan/kerusakan fasilitas. [Jelaskan keluhan di sini]`,
    );
    return `https://wa.me/${waNumber}?text=${message}`;
  };
  const complaintLink = generateComplaintLink();

  // Data terstruktur halaman kos membantu Google memahami nama, lokasi, harga,
  // fasilitas, dan foto kos sebagai satu entitas bisnis penginapan.
  const kosUrl = absoluteUrl(`/kos/${params.subdomain}`);
  const galleryImageUrls = Array.isArray(gallerySection.images)
    ? gallerySection.images
        .map((img: { url?: unknown }) => (typeof img?.url === "string" ? img.url : null))
        .filter((url: string | null): url is string => Boolean(url))
        .slice(0, 6)
    : [];
  const roomPrices = rooms
    .map((room) => room.price)
    .filter((price): price is number => typeof price === "number");
  const minPrice = roomPrices.length > 0 ? Math.min(...roomPrices) : null;

  const kosJsonLd = {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    "@id": `${kosUrl}#kos`,
    name: tenant.name,
    url: kosUrl,
    description: tenant.description || heroSection.subtitle,
    image: galleryImageUrls.length > 0 ? galleryImageUrls : undefined,
    address: tenant.address
      ? {
          "@type": "PostalAddress",
          streetAddress: tenant.address,
          addressCountry: "ID",
        }
      : undefined,
    geo:
      hasCoords && location
        ? {
            "@type": "GeoCoordinates",
            latitude: location.latitude,
            longitude: location.longitude,
          }
        : undefined,
    priceRange: minPrice !== null ? `Rp ${minPrice.toLocaleString("id-ID")} per bulan` : undefined,
    amenityFeature:
      facilityList.length > 0
        ? facilityList
            .flatMap((group) => group.items)
            .map((name) => ({
              "@type": "LocationFeatureSpecification",
              name,
              value: true,
            }))
        : undefined,
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Beranda",
        item: absoluteUrl("/"),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Peta Kos",
        item: absoluteUrl("/peta"),
      },
      {
        "@type": "ListItem",
        position: 3,
        name: tenant.name,
        item: kosUrl,
      },
    ],
  };

  return (
    <div style={themeVars} className="tenant-theme flex min-h-dvh flex-col bg-gray-50 text-gray-900">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([kosJsonLd, breadcrumbJsonLd]).replace(/</g, "\\u003c"),
        }}
      />
      {isBuilderPreview && <PreviewLiveBridge />}
      {/* Navbar */}
      <PublicNavbar
        tenantName={tenant.name}
        waLink={whatsappLink}
        complaintLink={complaintLink}
        hasGalleryImages={Boolean(gallerySection.images?.length)}
        templateStyle={templateStyle}
      />

      {/* Render Sections Dinamis sesuai urutan Drag-and-Drop */}
      {sectionTypesToRender.map((type, index) => {
        if (type === "hero") {
          return (
            <section key={`sec-${index}`} id="hero" className="scroll-mt-16">
              <TenantHero
                template={templateStyle}
                title={heroSection.title}
                subtitle={heroSection.subtitle}
                ctaText={heroSection.ctaText}
                imageUrl={heroImageUrl}
                editable={isBuilderPreview}
              />
            </section>
          );
        }

        if (type === "features") {
          return (
            <section key={`sec-${index}`} id="fasilitas" className={`scroll-mt-16 py-16 md:py-20 ${look.section.features}`}>
              <div className="mx-auto max-w-6xl px-5 md:px-6">
                <h2 className={look.heading}>{featuresSection.title}</h2>
                <ul className={look.featureList}>
                  {featuresSection.items.map((item: any, idx: number) => (
                    <EditableField
                      key={idx}
                      as="li"
                      field={`feature${idx + 1}Text`}
                      enabled={isBuilderPreview}
                      className={look.featureItem}
                    >
                      {item.text}
                    </EditableField>
                  ))}
                </ul>
              </div>
            </section>
          );
        }

        if (type === "rooms") {
          return (
            <section key={`sec-${index}`} id="kamar" className={`flex-1 scroll-mt-16 py-16 md:py-20 ${look.section.rooms}`}>
              <div className="mx-auto max-w-6xl px-5 md:px-6">
                <EditableField as="h2" field="roomsTitle" enabled={isBuilderPreview} className={look.heading}>
                  {featuresSection.roomsTitle || "Pilihan Kamar"}
                </EditableField>
                {rooms.length > 0 && (
                  <p className="mt-2 text-gray-600">
                    {availableCount} dari {rooms.length} kamar tersedia.
                  </p>
                )}

                {rooms.length > 0 ? (
                  <PublicRooms rooms={rooms} template={templateStyle} subdomain={params.subdomain} newTab={isBuilderPreview} />
                ) : (
                  <div className="mt-8 rounded-xl border border-dashed border-gray-300 bg-white p-12 text-center">
                    <BedDouble className="mx-auto mb-4 size-10 text-gray-500" />
                    <h3 className="text-lg font-bold text-gray-900">Belum ada data kamar</h3>
                    <p className="mt-1 text-gray-600">Pemilik kos belum menambahkan data kamar.</p>
                  </div>
                )}
              </div>
            </section>
          );
        }

        if (type === "gallery") {
          return (
            <section key={`sec-${index}`} id="galeri" className={`scroll-mt-16 py-16 md:py-20 ${look.section.gallery}`}>
              <div className="mx-auto max-w-6xl px-5 md:px-6">
                <h2 className={look.heading}>{gallerySection.title}</h2>

                {gallerySection.images && gallerySection.images.length > 0 ? (
                  <div
                    className={`mt-8 grid grid-cols-2 md:grid-cols-3 ${look.gallery} ${
                      // Bold: foto pertama dibuat besar bila jumlahnya cukup untuk mengisi di sekitarnya.
                      templateStyle === "bold" && gallerySection.images.length >= 3 ? "[&>*:first-child]:col-span-2 [&>*:first-child]:row-span-2" : ""
                    }`}
                  >
                    {gallerySection.images.map((img: any, idx: number) => (
                      <div key={idx} className={`aspect-[4/3] overflow-hidden bg-gray-100 ${look.galleryItem}`}>
                        <PreviewImage
                          imageKey={`galleryImage${idx}`}
                          src={img.url}
                          alt={`Foto galeri ${tenant.name} ${idx + 1}`}
                          className="size-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-8 rounded-xl border border-dashed border-gray-300 bg-gray-50 p-12 text-center font-medium text-gray-600">
                    Belum ada foto yang diunggah ke Galeri.
                  </div>
                )}
              </div>
            </section>
          );
        }

        return null;
      })}

      {/* Informasi kos: fasilitas dan peraturan dari pendaftaran */}
      {(facilityList.length > 0 || ruleLines.length > 0) && (
        <section id="info" className={`scroll-mt-16 py-16 md:py-20 ${look.section.info}`}>
          <div className="mx-auto max-w-6xl px-5 md:px-6">
            <h2 className={look.heading}>Tentang Kos</h2>

            <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
              {facilityList.length > 0 && (
                <div className={`p-6 ${containerClass}`}>
                  <h3 className="text-lg font-bold">Fasilitas</h3>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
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
                </div>
              )}

              {ruleLines.length > 0 && (
                <div className={`p-6 ${containerClass}`}>
                  <h3 className="text-lg font-bold">Peraturan Kos</h3>
                  <ul className="mt-3 grid gap-x-6 gap-y-2 text-sm text-gray-700 sm:grid-cols-2">
                    {ruleLines.map((line) => {
                      // Larangan dan jawaban "Tidak" diberi tanda silang, sisanya centang.
                      const forbidden = line.startsWith("Dilarang") || line.endsWith(": Tidak");
                      const Icon = forbidden ? X : Check;
                      return (
                        <li key={line} className="flex gap-2">
                          <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${forbidden ? "text-gray-500" : "text-primary"}`} />
                          {line}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Lokasi dan peta: bagian tersendiri, paling bawah, di semua template */}
      {hasInfo && (tenant.address || tenant.landmark || hasCoords) && (
        <section id="lokasi" className={`scroll-mt-16 py-16 md:py-20 ${look.section.location}`}>
          <div className="mx-auto max-w-6xl px-5 md:px-6">
            <h2 className={look.heading}>Lokasi</h2>
            {tenant.address && <p className="mt-4 text-lg text-gray-800">{tenant.address}</p>}
            {tenant.landmark && (
              <p className="mt-1 text-gray-600">
                <span className="font-semibold text-gray-800">Patokan: </span>
                {tenant.landmark}
              </p>
            )}

            {location && (
              // isolate: lapisan Leaflet tidak boleh menimpa menu atas saat halaman digulir.
              <div className={`isolate mt-8 overflow-hidden border border-gray-200 ${mediaClass}`}>
                <KosMap latitude={location.latitude} longitude={location.longitude} accuracy={location.accuracy} name={tenant.name} />
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
              {location && (
                <>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=17/${location.latitude}/${location.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
                >
                  <MapPin className="size-4" />
                  Lihat di peta
                </a>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
                >
                  <MapPin className="size-4" />
                  Lihat di Google Maps
                </a>
                </>
              )}
                <Link
                  href="/peta"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
                >
                  <MapPin className="size-4" />
                  Lihat semua kos di peta
                </Link>
            </div>
          </div>
        </section>
      )}

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-white px-5 py-10 md:px-12">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div>
            <div className="mb-2 text-xl font-bold text-primary">{tenant.name}</div>
            {tenant.address && (
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <MapPin className="size-4" />
                {tenant.address}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-3 text-sm text-gray-600 md:items-end">
            <a
              href={complaintLink}
              target={complaintLink.startsWith("http") ? "_blank" : undefined}
              rel={complaintLink.startsWith("http") ? "noopener noreferrer" : undefined}
              className="font-semibold text-red-600 hover:text-red-700 hover:underline"
            >
              Lapor Keluhan
            </a>
            <div>
              Dibuat dengan{" "}
              <Link href="/" className="font-semibold text-primary hover:underline">
                Build Kos
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
