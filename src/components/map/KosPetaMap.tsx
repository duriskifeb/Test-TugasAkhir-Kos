"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import { Loader2, MapPin } from "lucide-react";
import { formatRupiah } from "@/lib/utils";

export type KosMapItem = {
  id: string;
  name: string;
  subdomain: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
  tone: "green" | "orange" | "red";
  statusLabel: string;
  minPrice: number | null;
};

const SURABAYA: [number, number] = [-7.2575, 112.7521];
const SURABAYA_ZOOM = 12;
const USER_ZOOM = 15;
const TONE_COLORS: Record<KosMapItem["tone"], string> = {
  green: "#16a34a",
  orange: "#f97316",
  red: "#dc2626",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[char];
  });
}

function pinHtml(color: string) {
  return `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 6px rgba(28,37,65,.35)"></div>`;
}

const youAreHereHtml =
  '<div style="width:20px;height:20px;border-radius:50%;background:#2f5bdc;border:4px solid #fff;box-shadow:0 2px 8px rgba(28,37,65,.45)"></div>';

export function KosPetaMap({ kos }: { kos: KosMapItem[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const userMarkerRef = useRef<Marker | null>(null);
  const locateRef = useRef<() => void>(() => {});
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let map: LeafletMap | null = null;

    void (async () => {
      try {
        const L = (await import("leaflet")).default;
        if (cancelled || !containerRef.current) return;

        map = L.map(containerRef.current).setView(SURABAYA, SURABAYA_ZOOM);
        mapRef.current = map;
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map);

        for (const item of kos) {
          const icon = L.divIcon({
            className: "",
            html: pinHtml(TONE_COLORS[item.tone]),
            iconSize: [28, 28],
            iconAnchor: [14, 28],
          });
          const marker = L.marker([item.latitude, item.longitude], {
            icon,
            draggable: false,
            keyboard: false,
            alt: item.name,
          }).addTo(map);

          const price = item.minPrice !== null ? formatRupiah(item.minPrice) : "Harga belum tersedia";
          const address = item.address ? escapeHtml(item.address) : "Alamat belum diisi";
          const link = item.subdomain
            ? `<a href="/kos/${encodeURIComponent(item.subdomain)}" style="display:inline-block;margin-top:8px;font-size:12px;font-weight:700;color:#2f5bdc;text-decoration:underline">Lihat Kos</a>`
            : "";
          marker.bindPopup(
            `<div style="min-width:210px;max-width:280px;font-family:inherit;line-height:1.5">` +
              `<strong style="display:block;font-size:14px;color:#111827">${escapeHtml(item.name)}</strong>` +
              `<span style="display:block;margin-top:4px;font-size:12px;color:#4b5563">${address}</span>` +
              `<span style="display:block;margin-top:6px;font-size:12px;font-weight:700;color:#111827">${price}</span>` +
              `<span style="display:block;margin-top:2px;font-size:12px;color:#4b5563">${escapeHtml(item.statusLabel)}</span>` +
              link +
              `</div>`,
          );
        }

        locateRef.current = () => {
          if (!navigator.geolocation) {
            setMessage({
              tone: "error",
              text: "Browser tidak mendukung lokasi. Peta tetap menampilkan kos di sekitar Surabaya.",
            });
            return;
          }

          setLocating(true);
          setMessage(null);
          navigator.geolocation.getCurrentPosition(
            (position) => {
              setLocating(false);
              if (!map) return;
              const { latitude, longitude, accuracy } = position.coords;
              map.setView([latitude, longitude], USER_ZOOM);
              const icon = L.divIcon({
                className: "",
                html: youAreHereHtml,
                iconSize: [20, 20],
                iconAnchor: [10, 10],
              });
              if (userMarkerRef.current) {
                userMarkerRef.current.setLatLng([latitude, longitude]);
              } else {
                userMarkerRef.current = L.marker([latitude, longitude], { icon }).addTo(map);
                userMarkerRef.current.bindTooltip("Kamu di sini", {
                  permanent: true,
                  direction: "top",
                  offset: [0, -10],
                });
              }
              setMessage({
                tone: "success",
                text: `Lokasi Anda ditemukan dengan akurasi ±${Math.round(accuracy)} m.`,
              });
            },
            (error) => {
              setLocating(false);
              setMessage({
                tone: "error",
                text:
                  error.code === 1
                    ? "Izin lokasi ditolak. Peta tetap menampilkan kos di sekitar Surabaya."
                    : error.code === 2
                      ? "Lokasi tidak tersedia. Peta tetap menampilkan kos di sekitar Surabaya."
                      : "Waktu deteksi lokasi habis. Coba lagi dengan tombol Lokasi Saya.",
              });
            },
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
          );
        };

        // Sesuai pola ABK: data sudah dimuat dari server, dan lokasi diminta saat peta dibuka.
        locateRef.current();
      } catch {
        if (!cancelled) {
          setMessage({ tone: "error", text: "Peta gagal dimuat. Periksa koneksi internet lalu muat ulang halaman." });
        }
      }
    })();

    return () => {
      cancelled = true;
      locateRef.current = () => {};
      map?.remove();
      mapRef.current = null;
      userMarkerRef.current = null;
    };
    // Peta dan marker dibuat sekali dari data awal halaman.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      {kos.length === 0 && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Belum ada kos terverifikasi yang memiliki koordinat. Setelah pemilik kos menambahkan lokasi, titiknya akan
          muncul di peta ini.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-4 text-xs text-gray-600">
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-green-600" /> Ada kamar</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-orange-500" /> Maintenance / belum ada data</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-red-600" /> Penuh</span>
        </div>
        <button
          type="button"
          onClick={() => locateRef.current()}
          disabled={locating}
          className="btn btn-secondary"
        >
          {locating ? <Loader2 className="size-4 animate-spin" /> : <MapPin className="size-4" />}
          {locating ? "Mencari lokasi..." : "Lokasi Saya"}
        </button>
      </div>

      {message && (
        <div
          role="status"
          className={`rounded-xl border p-3 text-sm ${
            message.tone === "success"
              ? "border-green-200 bg-green-50 text-green-700"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          {message.text}
        </div>
      )}

      <div
        ref={containerRef}
        role="application"
        aria-label="Peta lokasi kos di Surabaya dan sekitarnya"
        className="h-[28rem] w-full overflow-hidden rounded-2xl border border-gray-200 bg-gray-100"
      />
    </div>
  );
}
