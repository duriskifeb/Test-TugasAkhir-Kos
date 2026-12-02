import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { KosPetaClient } from "@/components/map/KosPetaClient";
import type { KosMapItem } from "@/components/map/KosPetaMap";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Peta Kos & Sewa Kamar Kos",
  description:
    "Jelajahi peta kos di Build Kos. Lihat lokasi, harga kamar, dan ketersediaan kos untuk menemukan tempat tinggal yang cocok.",
  keywords: ["peta kos", "kos", "sewa kos", "kamar kos", "booking kos", "kos murah", "Build Kos"],
  alternates: {
    canonical: "/peta",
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
    url: "/peta",
    siteName: "Build Kos",
    title: "Peta Kos & Sewa Kamar Kos",
    description:
      "Jelajahi peta kos di Build Kos. Lihat lokasi, harga kamar, dan ketersediaan kos untuk menemukan tempat tinggal yang cocok.",
  },
};

type TenantRow = {
  id: string;
  name: string;
  subdomain: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
};

type RoomRow = {
  boarding_house_id: string;
  status: string;
  price: number;
};

function ErrorState({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-4xl px-5 py-16 sm:px-8">
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
        <h1 className="text-xl font-bold text-red-800">Peta kos belum bisa dimuat</h1>
        <p className="mt-2 text-sm text-red-700">{message}</p>
        <Link href="/" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
          <ArrowLeft className="size-4" />
          Kembali ke beranda
        </Link>
      </div>
    </div>
  );
}

export default async function PetaKosPage() {
  const supabase = await createClient();

  const { data: tenants, error: tenantError } = await supabase
    .from("tenants")
    .select("id, name, subdomain, address, latitude, longitude")
    .eq("status", "VERIFIED");

  if (tenantError) {
    return <ErrorState message="Data kos gagal diambil dari server. Silakan coba beberapa saat lagi." />;
  }

  // Sama seperti ABK: item tanpa koordinat dilewati, tidak digambar di peta.
  // Kos yang akun pemiliknya disuspend admin tidak ditampilkan.
  const { data: closed } = await supabase.rpc("closed_kos");
  const located = (tenants ?? []).filter(
    (tenant): tenant is TenantRow & { latitude: number; longitude: number } =>
      !closed?.includes(tenant.id) && typeof tenant.latitude === "number" && typeof tenant.longitude === "number",
  );

  let rooms: RoomRow[] = [];
  if (located.length > 0) {
    const { data: roomRows, error: roomError } = await supabase
      .from("rooms")
      .select("boarding_house_id, status, price")
      .in("boarding_house_id", located.map((tenant) => tenant.id))
      .is("deleted_at", null);

    if (roomError) {
      return <ErrorState message="Data kamar gagal diambil dari server. Silakan coba beberapa saat lagi." />;
    }
    rooms = (roomRows ?? []) as RoomRow[];
  }

  const roomsByTenant = new Map<string, RoomRow[]>();
  for (const room of rooms) {
    const existing = roomsByTenant.get(room.boarding_house_id) ?? [];
    existing.push(room);
    roomsByTenant.set(room.boarding_house_id, existing);
  }

  const kos: KosMapItem[] = located.map((tenant) => {
    const tenantRooms = roomsByTenant.get(tenant.id) ?? [];
    const available = tenantRooms.filter((room) => room.status === "available");
    const maintenance = tenantRooms.filter((room) => room.status === "maintenance");

    let tone: KosMapItem["tone"];
    let statusLabel: string;
    if (available.length > 0) {
      tone = "green";
      statusLabel = `Ada ${available.length} kamar tersedia`;
    } else if (maintenance.length > 0) {
      tone = "orange";
      statusLabel = maintenance.length === tenantRooms.length ? "Semua kamar maintenance" : "Ada kamar maintenance";
    } else if (tenantRooms.length === 0) {
      tone = "orange";
      statusLabel = "Belum ada data kamar";
    } else {
      tone = "red";
      statusLabel = "Semua kamar penuh";
    }

    const prices = tenantRooms.map((room) => room.price).filter((price) => typeof price === "number");
    const minPrice = prices.length > 0 ? Math.min(...prices) : null;

    return {
      id: tenant.id,
      name: tenant.name,
      subdomain: tenant.subdomain,
      address: tenant.address,
      latitude: tenant.latitude,
      longitude: tenant.longitude,
      tone,
      statusLabel,
      minPrice,
    };
  });

  return (
    <div className="min-h-dvh bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-700 hover:text-gray-900">
            <ArrowLeft className="size-4" />
            Kembali ke beranda
          </Link>
          <span className="inline-flex items-center gap-2 text-sm font-bold text-primary">
            <MapPin className="size-4" />
            Peta Kos
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-5 py-10 sm:px-8">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-gray-900">Cari kos di sekitar Anda</h1>
          <p className="mt-2 max-w-2xl text-sm text-gray-600">
            Kos terverifikasi yang sudah memiliki koordinat ditampilkan sebagai titik di peta. Tampilan awal difokuskan
            ke Surabaya, tetapi peta bisa digeser ke kota lain. Klik titik untuk melihat detail dan mengunjungi halaman
            kos.
          </p>
        </div>

        <KosPetaClient kos={kos} />
      </main>
    </div>
  );
}
