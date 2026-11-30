// Tiga template halaman publik yang dipilih di Website Builder. Isi halaman sama; yang beda susunan dan tampilannya.
// Warna selalu mengikuti "Warna Utama" pemilik lewat --color-primary dan --color-on-primary.

export type TemplateStyle = "modern" | "minimalist" | "bold";

export const toTemplateStyle = (value: unknown): TemplateStyle => (value === "minimalist" || value === "bold" ? value : "modern");

export const looks = {
  // Foto lebar, kartu membulat, bayangan halus.
  modern: {
    nav: "border-b border-gray-200",
    heading: "text-3xl font-bold tracking-tight md:text-4xl",
    section: { features: "bg-white", rooms: "bg-gray-50", gallery: "bg-white", info: "bg-gray-50", location: "bg-white" },
    card: "rounded-xl border border-gray-200 bg-white shadow-card",
    media: "rounded-xl",
    button: "btn btn-primary btn-lg w-full",
    featureList: "mt-8 grid gap-x-10 gap-y-4 sm:grid-cols-2",
    // Ikon centang dari CSS (.check-item) supaya tidak hilang saat teksnya diedit langsung di preview.
    featureItem: "check-item text-lg text-gray-800",
    roomHead: "px-7 pt-7",
    roomStatus: "rounded-full bg-green-50 text-green-800",
    roomMeta: "text-gray-600",
    roomPrice: "text-primary",
    gallery: "gap-3 md:gap-5",
    galleryItem: "rounded-xl",
  },
  // Garis tipis, sudut tegas, banyak ruang kosong.
  minimalist: {
    nav: "border-b border-gray-300",
    heading: "text-2xl font-semibold tracking-tight md:text-3xl",
    section: {
      features: "border-t border-gray-200 bg-white",
      rooms: "border-t border-gray-200 bg-white",
      gallery: "border-t border-gray-200 bg-white",
      info: "border-t border-gray-200 bg-white",
      location: "border-t border-gray-200 bg-white",
    },
    card: "rounded-none border border-gray-300 bg-white",
    media: "rounded-none",
    button: "btn btn-lg w-full !rounded-none border-primary bg-white text-primary hover:bg-primary-soft",
    featureList: "mt-8 grid gap-x-12 sm:grid-cols-2",
    featureItem: "border-t border-gray-200 py-4 text-lg text-gray-800",
    roomHead: "px-7 pt-7",
    roomStatus: "border border-green-300 text-green-800",
    roomMeta: "text-gray-600",
    roomPrice: "text-gray-900",
    gallery: "gap-2",
    galleryItem: "rounded-none",
  },
  // Blok warna tema, huruf besar, kontras tinggi.
  bold: {
    nav: "border-b-4 border-primary",
    heading: "text-4xl font-black tracking-tight md:text-5xl",
    section: { features: "bg-white", rooms: "bg-gray-100", gallery: "bg-white", info: "bg-primary-soft", location: "bg-white" },
    card: "overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-card",
    media: "rounded-2xl",
    button: "btn btn-primary btn-lg w-full !rounded-full",
    featureList: "mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3",
    featureItem: "rounded-2xl bg-primary-soft p-6 text-xl leading-snug font-bold text-gray-900",
    roomHead: "bg-primary px-7 py-6 text-(color:--color-on-primary)",
    roomStatus: "rounded-full bg-(--color-on-primary) text-primary",
    roomMeta: "",
    roomPrice: "",
    gallery: "gap-3",
    galleryItem: "rounded-2xl",
  },
} satisfies Record<TemplateStyle, unknown>;
