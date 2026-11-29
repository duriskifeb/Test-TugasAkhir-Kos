"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { reversePlace, snapToNearestRoad, type RoadSnap } from "@/lib/geocode";

export type PickedLocation = {
  lat: number;
  lng: number;
  street: string;
  region: string;
  source: "map" | "snap";
};

const SURABAYA: [number, number] = [-7.2575, 112.7521];
const REVERSE_DEBOUNCE_MS = 500;
const REVERSE_MIN_INTERVAL_MS = 1000;
const pinHtml =
  '<div style="width:30px;height:30px;border-radius:50% 50% 50% 0;background:#2f5bdc;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 6px rgba(28,37,65,.35)"></div>';

function makeIcon() {
  // divIcon dipakai supaya tidak bergantung pada aset marker default Leaflet
  // yang sering hilang saat dibundling.
  return L.divIcon({ className: "", html: pinHtml, iconSize: [30, 30], iconAnchor: [15, 30] });
}

function Recenter({ center, zoom }: { center: [number, number]; zoom: number }) {
  const [lat, lng] = center;
  const map = useMap();

  useEffect(() => {
    map.setView([lat, lng], zoom);
  }, [map, lat, lng, zoom]);

  return null;
}

function MapClick({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

export function LocationPicker({
  latitude,
  longitude,
  accuracy,
  onPick,
}: {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  onPick: (place: PickedLocation) => void;
}) {
  const initial: [number, number] =
    latitude != null && longitude != null ? [latitude, longitude] : SURABAYA;
  const precise = latitude != null && longitude != null && (accuracy == null || accuracy <= 50);
  const zoom = precise ? 18 : 15;

  const [position, setPosition] = useState<[number, number]>(initial);
  const [snap, setSnap] = useState<RoadSnap | null>(null);
  const [snapping, setSnapping] = useState(false);
  const [addressNote, setAddressNote] = useState<string | null>(null);

  const pickRef = useRef(onPick);
  const lastReverseAt = useRef(0);
  const reverseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reverseSeq = useRef(0);
  const icon = useMemo(() => makeIcon(), []);
  const initialDetection = useRef<[number, number] | null>(
    accuracy != null && latitude != null && longitude != null ? [latitude, longitude] : null,
  );

  useEffect(() => {
    pickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    return () => {
      if (reverseTimer.current) clearTimeout(reverseTimer.current);
    };
  }, []);

  const pickAt = useCallback((lat: number, lng: number, source: "map" | "snap" = "map") => {
    setPosition([lat, lng]);
    setSnap(null);
    pickRef.current({ lat, lng, street: "", region: "", source });

    // Nominatim: debounce 500 ms dan maksimal 1 request/detik.
    const sequence = ++reverseSeq.current;
    if (reverseTimer.current) clearTimeout(reverseTimer.current);
    const wait = Math.max(REVERSE_DEBOUNCE_MS, lastReverseAt.current + REVERSE_MIN_INTERVAL_MS - Date.now());
    reverseTimer.current = setTimeout(async () => {
      lastReverseAt.current = Date.now();
      try {
        const place = await reversePlace(lat, lng);
        if (sequence !== reverseSeq.current) return;
        const text = place ? [place.street || place.title, place.region].filter(Boolean).join(", ") : null;
        setAddressNote(text);
        pickRef.current({
          lat,
          lng,
          street: place?.street ?? "",
          region: place?.region ?? "",
          source,
        });
      } catch {
        if (sequence === reverseSeq.current) setAddressNote("Alamat titik ini tidak dapat dimuat dari peta.");
      }
    }, wait);
  }, []);

  const requestSnap = useCallback(async (lat: number, lng: number) => {
    setSnapping(true);
    setSnap(null);
    const result = await snapToNearestRoad(lat, lng);
    setSnapping(false);
    // OSRM mengembalikan titik yang sama bila sudah berada di jalan.
    if (result && result.distanceMeters > 0.5) setSnap(result);
  }, []);

  // Deteksi GPS membuat LocationPicker di-remount oleh induknya, jadi posisi
  // awal sudah tepat. Snap tetap diminta, tetapi hasilnya baru dipakai setelah
  // owner memilih "Pakai hasil snap".
  useEffect(() => {
    const target = initialDetection.current;
    if (!target) return;
    void Promise.resolve().then(() => requestSnap(target[0], target[1]));
  }, [requestSnap]);

  return (
    <div className="overflow-hidden rounded-xl border border-gray-300 bg-white">
      <div className="relative isolate h-64 w-full bg-gray-100 sm:h-72">
        <MapContainer
          center={initial}
          zoom={zoom}
          scrollWheelZoom={false}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
          <Recenter center={position} zoom={zoom} />
          <MapClick onPick={pickAt} />
          {accuracy != null && accuracy > 0 && (
            <Circle
              center={position}
              radius={accuracy}
              pathOptions={{ color: "#2f5bdc", fillColor: "#2f5bdc", fillOpacity: 0.12, weight: 2 }}
            />
          )}
          <Marker
            position={position}
            icon={icon}
            draggable
            alt="Lokasi kos"
            eventHandlers={{
              dragend: (event) => {
                const marker = event.target as L.Marker;
                const moved = marker.getLatLng();
                pickAt(moved.lat, moved.lng);
              },
            }}
          />
        </MapContainer>
      </div>

      <div className="space-y-2 border-t border-gray-200 px-3 py-3 text-xs text-gray-600">
        <p>
          Deteksi paling akurat dari HP di luar ruangan, dengan izin lokasi presisi (bukan perkiraan). Klik peta atau
          geser pin tepat ke bangunan kos.
        </p>

        {snapping && (
          <p role="status" className="font-medium text-gray-700">
            Mencari jalan terdekat...
          </p>
        )}

        {snap && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-gray-800">
            <p className="font-semibold">Jalan terdekat ditemukan (~{Math.round(snap.distanceMeters)} m).</p>
            <p className="mt-1 font-mono">
              Pin asli: {position[0].toFixed(6)}, {position[1].toFixed(6)}
            </p>
            <p className="font-mono">
              Hasil snap: {snap.lat.toFixed(6)}, {snap.lng.toFixed(6)}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const result = snap;
                  if (!result) return;
                  setSnap(null);
                  pickAt(result.lat, result.lng, "snap");
                }}
              >
                Pakai hasil snap
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setSnap(null)}>
                Tetap pakai pin asli
              </button>
            </div>
          </div>
        )}

        {addressNote && <p>Saran alamat: {addressNote}</p>}
        <p>Peta © kontributor OpenStreetMap; alamat oleh Nominatim; jalan oleh OSRM.</p>
      </div>
    </div>
  );
}
