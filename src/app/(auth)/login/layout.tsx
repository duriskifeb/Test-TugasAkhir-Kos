import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Masuk ke Dashboard Kos",
  description:
    "Masuk ke akun Build Kos untuk mengelola properti, kamar, penyewa, booking, tagihan, dan website kos Anda.",
  keywords: ["masuk build kos", "login build kos", "dashboard kos", "manajemen kos"],
  alternates: {
    canonical: "/login",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: "/login",
    siteName: SITE_NAME,
    title: "Masuk ke Dashboard Kos",
    description:
      "Masuk ke akun Build Kos untuk mengelola properti, kamar, penyewa, booking, tagihan, dan website kos Anda.",
  },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
