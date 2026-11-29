"use client";

import dynamic from "next/dynamic";
import type { KosMapInnerProps } from "./map/KosMapInner";

// Leaflet butuh DOM/browser, jadi peta hanya dimuat di client.
const KosMapInner = dynamic(() => import("./map/KosMapInner").then((module) => module.KosMapInner), {
  ssr: false,
  loading: () => <div className="h-[300px] w-full animate-pulse bg-gray-100" aria-hidden />,
});

export function KosMap(props: KosMapInnerProps) {
  return <KosMapInner {...props} />;
}
