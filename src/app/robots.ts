import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

// Halaman publik boleh diindeks. Area akun, dashboard, admin, dan API ditutup
// supaya Google tidak menghabiskan kuota crawl pada halaman yang butuh login.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/kos/", "/peta", "/login", "/register", "/lupa-sandi", "/kebijakan-privasi"],
        disallow: ["/dashboard/", "/admin/", "/renter/", "/api/", "/auth/", "/onboarding/", "/atur-sandi-baru"],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: absoluteUrl("/"),
  };
}
