// Identitas dan pengaturan SEO Build Kos.
//
// Satu tempat untuk nama, deskripsi, kata kunci, dan alamat situs. Halaman yang
// punya metadata sendiri (landing, halaman kos publik) mengambil nilai dari sini
// supaya judul dan deskripsi tetap konsisten di seluruh situs.

const FALLBACK_SITE_URL = "https://build-kos.id";

function resolveSiteUrl() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");

  // Vercel menyediakan domain produksi walau NEXT_PUBLIC_SITE_URL belum diisi.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercel) return `https://${vercel.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;

  return FALLBACK_SITE_URL;
}

export const SITE_URL = resolveSiteUrl();
export const SITE_NAME = "Build Kos";
export const SITE_TAGLINE = "Website Builder Kos & Manajemen Kos";
export const SITE_DESCRIPTION =
  "Build Kos adalah website builder kos dan aplikasi manajemen kos gratis. Buat website kos sendiri, kelola kamar, penyewa, booking, tagihan, dan peta kos dalam satu dashboard.";

export const SITE_KEYWORDS = [
  "Build Kos",
  "build kos",
  "website builder kos",
  "website kos",
  "website kos gratis",
  "aplikasi kos",
  "aplikasi manajemen kos",
  "manajemen kos",
  "software kos",
  "sistem informasi kos",
  "booking kos",
  "booking kamar kos",
  "kos",
  "kosan",
  "indekos",
  "kos-kosan",
  "pemilik kos",
  "pengelola kos",
  "sewa kos",
  "sewa kamar kos",
  "kamar kos",
  "peta kos",
  "aplikasi pemilik kos",
];

export const SITE_LOGO = "/Icon-Build-Kos.png";
export const SITE_OG_IMAGE = "/opengraph-image.png";

export function absoluteUrl(path = "/") {
  return new URL(path, `${SITE_URL}/`).toString();
}

/** Data organisasi untuk Google dan mesin pencari lain. */
export const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE_NAME,
  alternateName: ["BuildKos", "Build Kos Indonesia"],
  url: SITE_URL,
  logo: absoluteUrl(SITE_LOGO),
  description: SITE_DESCRIPTION,
};

/** Data situs: nama, bahasa, dan deskripsi singkat. */
export const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  alternateName: ["BuildKos", "Build Kos Indonesia"],
  url: SITE_URL,
  inLanguage: "id-ID",
  description: SITE_DESCRIPTION,
  publisher: {
    "@type": "Organization",
    name: SITE_NAME,
    url: SITE_URL,
  },
};

/** Build Kos sebagai aplikasi perangkat lunak gratis berbasis web. */
export const softwareApplicationJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE_NAME,
  applicationCategory: "BusinessApplication",
  applicationSubCategory: "Property Management",
  operatingSystem: "Web",
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  inLanguage: "id-ID",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "IDR",
    availability: "https://schema.org/InStock",
  },
  featureList: [
    "Website builder kos",
    "Manajemen kamar dan denah kos",
    "Data penyewa dan booking",
    "Tagihan dan pembayaran",
    "Laporan keuangan kos",
    "Peta kos",
  ],
};

export function faqJsonLd(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

/** Judul halaman yang aman dan ringkas untuk hasil pencarian. */
export function trimForTitle(value: string | null | undefined, max = 48) {
  const text = value?.replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}
