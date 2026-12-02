import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Daftar Akun Pemilik Kos Gratis",
  description:
    "Daftar akun Build Kos gratis untuk membuat website kos, mengelola kamar, penyewa, booking, dan tagihan dalam satu dashboard.",
  keywords: ["daftar build kos", "akun pemilik kos", "website builder kos", "aplikasi kos gratis"],
  alternates: {
    canonical: "/register",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: "/register",
    siteName: SITE_NAME,
    title: "Daftar Akun Pemilik Kos Gratis",
    description:
      "Daftar akun Build Kos gratis untuk membuat website kos, mengelola kamar, penyewa, booking, dan tagihan dalam satu dashboard.",
  },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
