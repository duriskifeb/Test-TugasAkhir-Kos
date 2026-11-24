"use client";

import dynamic from "next/dynamic";
import type { KosMapItem } from "./KosPetaMap";

// `ssr: false` hanya diperbolehkan di Client Component (dokumentasi Next.js 16).
const KosPetaMap = dynamic(() => import("./KosPetaMap").then((mod) => mod.KosPetaMap), {
  ssr: false,
  loading: () => (
    <div className="flex h-[28rem] items-center justify-center rounded-2xl border border-gray-200 bg-gray-100 text-sm text-gray-600">
      Memuat peta...
    </div>
  ),
});

export function KosPetaClient({ kos }: { kos: KosMapItem[] }) {
  return <KosPetaMap kos={kos} />;
}
