import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import { absoluteUrl } from "@/lib/seo";

// Sitemap diperbarui tiap jam agar kos yang baru diverifikasi cepat ditemukan.
export const revalidate = 3600;

const staticRoutes: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/peta", changeFrequency: "daily", priority: 0.9 },
  { path: "/register", changeFrequency: "monthly", priority: 0.8 },
  { path: "/login", changeFrequency: "monthly", priority: 0.4 },
  { path: "/lupa-sandi", changeFrequency: "yearly", priority: 0.2 },
  { path: "/kebijakan-privasi", changeFrequency: "yearly", priority: 0.3 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const routes: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: absoluteUrl(route.path),
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Saat build tanpa kredensial asli (misalnya CI atau build lokal), cukup
  // tampilkan halaman utama. Jangan menggagalkan build karena database.
  if (
    !supabaseUrl ||
    !supabaseKey ||
    supabaseUrl.includes("your-project") ||
    supabaseUrl.includes("example.")
  ) {
    return routes;
  }

  try {
    const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase
      .from("tenants")
      .select("subdomain")
      .eq("status", "VERIFIED")
      .not("subdomain", "is", null)
      .order("subdomain", { ascending: true });

    if (error) return routes;

    for (const tenant of data ?? []) {
      if (!tenant.subdomain) continue;
      routes.push({
        url: absoluteUrl(`/kos/${tenant.subdomain}`),
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }
  } catch {
    // Jaringan atau konfigurasi database bermasalah: sitemap statis tetap dipakai.
  }

  return routes;
}
