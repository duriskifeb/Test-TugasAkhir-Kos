"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Loader2,
  LocateFixed,
  Search,
  Smartphone,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Circle, MapContainer, Marker, useMap, useMapEvents } from "react-leaflet";
import {
  haversineMeters,
  isInIndonesia,
  reversePlace,
  searchPlaces,
  type Place,
  type SearchResult,
} from "@/lib/geocode";
import { parseMapInput } from "@/lib/parse-map-input";
import {
  createLocationHandoff,
  pollLocationHandoff,
} from "@/app/(dashboard)/dashboard/location-handoff/actions";

export type PickedLocation = {
  lat: number;
  lng: number;
  street: string;
  region: string;
  /** Asal titik: pencarian, GPS, pin manual, link Maps, atau GPS dari HP. */
  source: "search" | "gps" | "manual_pin" | "maps_link" | "phone_gps";
  accuracy: number | null;
};

const SURABAYA: [number, number] = [-7.2575, 112.7521];
const INITIAL_ZOOM = 12;
const AREA_ZOOM = 16;
const PIN_ZOOM = 18;
const GPS_MAX_ACCEPTED_ACCURACY_METERS = 50;
const GPS_TARGET_ACCURACY_METERS = 20;
const GPS_SAMPLE_WINDOW_MS = 12000;
const FINE_NUDGE_METERS = 3;
const SEARCH_DEBOUNCE_MS = 350;
const REVERSE_DEBOUNCE_MS = 500;
const REVERSE_MIN_INTERVAL_MS = 1000;
const ADDRESS_DEBOUNCE_MS = 800;
const PHOTON_MIN_INTERVAL_MS = 1000;
const ADDRESS_DISTANCE_LIMIT_METERS = 500;
const HANDOFF_POLL_MS = 3000;
const HANDOFF_MAX_MS = 10 * 60 * 1000;
const MAP_LINK_FAILURE = "Tempel link panjang atau ketik koordinatnya.";
const LISTBOX_ID = "location-picker-suggestions";
const pinHtml =
  '<div style="width:30px;height:30px;border-radius:50% 50% 50% 0;background:#2f5bdc;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 6px rgba(28,37,65,.35)"></div>';
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const ESRI_ATTRIBUTION =
  'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &mdash; Sumber: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, dan GIS User Community';

type Status = "idle" | "loading" | "empty" | "error";
type Message = { text: string; tone: "default" | "warning" };

function makeIcon() {
  return L.divIcon({ className: "", html: pinHtml, iconSize: [30, 30], iconAnchor: [15, 30] });
}

function Recenter({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  const [lat, lng] = center;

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

function MapBridge({ mapRef }: { mapRef: { current: L.Map | null } }) {
  const map = useMap();

  useEffect(() => {
    mapRef.current = map;
    return () => {
      mapRef.current = null;
    };
  }, [map, mapRef]);

  return null;
}

/** Dua basemap gratis. Atribusi Esri otomatis muncul saat lapisannya dipilih. */
function BasemapControl() {
  const map = useMap();

  useEffect(() => {
    const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: OSM_ATTRIBUTION,
    }).addTo(map);
    const satellite = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19, attribution: ESRI_ATTRIBUTION },
    );
    const control = L.control
      .layers({ OpenStreetMap: osm, "Citra Satelit (Esri)": satellite }, {}, { position: "topright" })
      .addTo(map);

    return () => {
      control.remove();
      map.removeLayer(osm);
      map.removeLayer(satellite);
    };
  }, [map]);

  return null;
}

export function LocationPicker({
  latitude,
  longitude,
  accuracy,
  address,
  onPick,
}: {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  /** Alamat yang diketik pemilik; dipakai untuk mengecek jarak terhadap pin. */
  address?: string;
  onPick: (place: PickedLocation) => void;
}) {
  const initialPin: [number, number] | null =
    latitude != null && longitude != null ? [latitude, longitude] : null;
  const initialZoom = initialPin
    ? accuracy == null || accuracy <= GPS_MAX_ACCEPTED_ACCURACY_METERS
      ? PIN_ZOOM
      : AREA_ZOOM
    : INITIAL_ZOOM;

  const [position, setPosition] = useState<[number, number] | null>(initialPin);
  const [pinAccuracy, setPinAccuracy] = useState<number | null>(initialPin ? accuracy : null);
  const [view, setView] = useState<{ center: [number, number]; zoom: number }>({
    center: initialPin ?? SURABAYA,
    zoom: initialZoom,
  });

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [usedQuery, setUsedQuery] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [linkInput, setLinkInput] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkMessage, setLinkMessage] = useState<string | null>(null);
  const [addressCheck, setAddressCheck] = useState<{ key: string; far: boolean } | null>(null);
  const [handoff, setHandoff] = useState<{ token: string; origin: string } | null>(null);
  const [handoffBusy, setHandoffBusy] = useState(false);
  const [handoffError, setHandoffError] = useState<string | null>(null);
  const handoffInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const handoffPolling = useRef(false);
  const addressCache = useRef(new Map<string, { lat: number; lng: number }>());
  const lastAddressRequestAt = useRef(0);

  const mapRef = useRef<L.Map | null>(null);
  const pickRef = useRef(onPick);
  const cache = useRef(new Map<string, SearchResult>());
  const skipNextSearch = useRef(false);
  const reverseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastReverseAt = useRef(0);
  const reverseSeq = useRef(0);
  const icon = useMemo(() => makeIcon(), []);

  const addressText = address?.trim() ?? "";
  const addressLookupKey = addressText.toLowerCase().replace(/\s+/g, " ");
  const addressCheckKey = `${addressLookupKey}|${position?.[0] ?? ""},${position?.[1] ?? ""}`;
  const addressFar = addressCheck?.key === addressCheckKey && addressCheck.far;

  useEffect(() => {
    pickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    return () => {
      if (reverseTimer.current) clearTimeout(reverseTimer.current);
      if (handoffInterval.current !== null) clearInterval(handoffInterval.current);
    };
  }, []);

  function notify(text: string | null, tone: Message["tone"] = "default") {
    setMessage(text ? { text, tone } : null);
  }

  /** Pasang pin lalu minta alamat dari titik tersebut (gratis, lewat Nominatim). */
  const placePin = useCallback(
    (
      lat: number,
      lng: number,
      source: PickedLocation["source"],
      nextAccuracy: number | null,
      from?: Place,
    ) => {
      setPosition([lat, lng]);
      setPinAccuracy(nextAccuracy);
      setView({ center: [lat, lng], zoom: PIN_ZOOM });
      setBusy(true);

      pickRef.current({
        lat,
        lng,
        street: from?.street ?? "",
        region: from?.region ?? "",
        source,
        accuracy: nextAccuracy,
      });

      const sequence = ++reverseSeq.current;
      if (reverseTimer.current) clearTimeout(reverseTimer.current);
      const wait = Math.max(
        REVERSE_DEBOUNCE_MS,
        lastReverseAt.current + REVERSE_MIN_INTERVAL_MS - Date.now(),
      );
      reverseTimer.current = setTimeout(async () => {
        lastReverseAt.current = Date.now();
        try {
          const place = await reversePlace(lat, lng);
          if (sequence !== reverseSeq.current) return;
          pickRef.current({
            lat,
            lng,
            street: place?.street ?? "",
            region: place?.region ?? "",
            source,
            accuracy: nextAccuracy,
          });
        } catch {
          if (sequence === reverseSeq.current) {
            setMessage({ text: "Alamat titik ini tidak dapat dimuat dari peta.", tone: "warning" });
          }
        } finally {
          if (sequence === reverseSeq.current) setBusy(false);
        }
      }, wait);
    },
    [],
  );

  async function handleLinkSubmit() {
    const raw = linkInput.trim();
    if (!raw || linkBusy) return;

    const candidate = /^https?:\/\//i.test(raw)
      ? raw
      : /^(maps\.app\.goo\.gl|goo\.gl|www\.google\.com|maps\.google\.com|google\.com)\//i.test(raw)
        ? `https://${raw}`
        : raw;

    setLinkBusy(true);
    setLinkMessage(null);
    try {
      let point = parseMapInput(candidate);
      if (!point && /^https?:\/\//i.test(candidate)) {
        const response = await fetch("/api/resolve-maps-link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: candidate }),
        });
        const data: unknown = await response.json();
        const finalUrl =
          typeof data === "object" && data !== null && "url" in data && typeof data.url === "string"
            ? data.url
            : null;
        const serverMessage =
          typeof data === "object" && data !== null && "error" in data && typeof data.error === "string"
            ? data.error
            : null;
        if (!response.ok || !finalUrl) {
          setLinkMessage(serverMessage ?? MAP_LINK_FAILURE);
          return;
        }
        point = parseMapInput(finalUrl);
      }

      if (!point) {
        setLinkMessage(MAP_LINK_FAILURE);
        return;
      }

      notify(null);
      placePin(point.lat, point.lng, "maps_link", null);
      setLinkInput("");
    } catch {
      setLinkMessage(MAP_LINK_FAILURE);
    } finally {
      setLinkBusy(false);
    }
  }

  function stopHandoffPolling() {
    if (handoffInterval.current !== null) {
      clearInterval(handoffInterval.current);
      handoffInterval.current = null;
    }
    handoffPolling.current = false;
  }

  function closeHandoff() {
    stopHandoffPolling();
    setHandoff(null);
    setHandoffError(null);
    setHandoffBusy(false);
  }

  async function startHandoff() {
    if (handoffBusy || handoff) return;
    setHandoffBusy(true);
    try {
      const { token } = await createLocationHandoff();
      // origin dibaca saat klik, bukan saat render, agar aman di server.
      setHandoff({ token, origin: window.location.origin });
      setHandoffError(null);
      setHandoffBusy(false);

      const deadline = Date.now() + HANDOFF_MAX_MS;
      stopHandoffPolling();
      handoffInterval.current = setInterval(async () => {
        if (handoffPolling.current) return;
        if (Date.now() >= deadline) {
          stopHandoffPolling();
          setHandoffError("Waktu handoff habis. Tutup dan buat QR baru.");
          return;
        }

        handoffPolling.current = true;
        try {
          const result = await pollLocationHandoff(token);
          if (result.status === "ready") {
            stopHandoffPolling();
            placePin(result.lat, result.lng, "phone_gps", result.accuracy);
            notify("Lokasi dari HP berhasil dipasang. Periksa kembali pin Anda.");
            setHandoff(null);
            setHandoffError(null);
          } else if (result.status === "expired") {
            stopHandoffPolling();
            setHandoffError("Tautan QR sudah kedaluwarsa. Tutup dan buat QR baru.");
          } else if (result.status === "used") {
            stopHandoffPolling();
            setHandoffError("Tautan QR sudah dipakai. Tutup dan buat QR baru.");
          } else if (result.status === "invalid") {
            stopHandoffPolling();
            setHandoffError("Tautan QR tidak valid. Tutup dan buat QR baru.");
          }
        } catch {
          // Gangguan jaringan sementara tidak membatalkan polling.
        } finally {
          handoffPolling.current = false;
        }
      }, HANDOFF_POLL_MS);
    } catch (error) {
      setHandoffBusy(false);
      notify(
        error instanceof Error ? error.message : "Gagal membuat QR lokasi. Coba lagi.",
        "warning",
      );
    }
  }

  // Peringatan saja: gagal geocode tidak mengubah pin atau menghalangi simpan.
  useEffect(() => {
    if (!addressText || !position) return;

    const pin = position;
    const cached = addressCache.current.get(addressLookupKey);
    if (cached) {
      const far = haversineMeters(cached.lat, cached.lng, pin[0], pin[1]) > ADDRESS_DISTANCE_LIMIT_METERS;
      queueMicrotask(() => setAddressCheck({ key: addressCheckKey, far }));
      return;
    }

    const controller = new AbortController();
    let requestTimer: ReturnType<typeof setTimeout> | null = null;
    const debounceTimer = setTimeout(() => {
      const wait = Math.max(0, lastAddressRequestAt.current + PHOTON_MIN_INTERVAL_MS - Date.now());
      requestTimer = setTimeout(async () => {
        lastAddressRequestAt.current = Date.now();
        try {
          const { places } = await searchPlaces(addressText, { signal: controller.signal });
          if (controller.signal.aborted) return;
          // Area (kecamatan/kota) tidak dipakai agar tidak memberi peringatan palsu.
          const closest = places.find((place) => !place.isArea);
          if (!closest) {
            setAddressCheck({ key: addressCheckKey, far: false });
            return;
          }
          addressCache.current.set(addressLookupKey, { lat: closest.lat, lng: closest.lng });
          setAddressCheck({
            key: addressCheckKey,
            far: haversineMeters(closest.lat, closest.lng, pin[0], pin[1]) > ADDRESS_DISTANCE_LIMIT_METERS,
          });
        } catch {
          if (!controller.signal.aborted) setAddressCheck({ key: addressCheckKey, far: false });
        }
      }, wait);
    }, ADDRESS_DEBOUNCE_MS);

    return () => {
      clearTimeout(debounceTimer);
      if (requestTimer) clearTimeout(requestTimer);
      controller.abort();
    };
  }, [addressCheckKey, addressLookupKey, addressText, position]);

  /** Area atau GPS kasar hanya menggeser tampilan, tidak pernah memasang pin. */
  const showAreaOnly = useCallback((lat: number, lng: number, text: string) => {
    setView({ center: [lat, lng], zoom: AREA_ZOOM });
    setMessage({ text, tone: "warning" });
  }, []);

  const handleMapClick = useCallback(
    (lat: number, lng: number) => {
      placePin(lat, lng, "manual_pin", null);
      notify(null);
    },
    [placePin],
  );

  useEffect(() => {
    if (skipNextSearch.current) {
      skipNextSearch.current = false;
      return;
    }

    const searchQuery = query.trim();
    if (searchQuery.length < 3) return;

    const key = searchQuery.toLowerCase();
    const cached = cache.current.get(key);
    if (cached) {
      setResults(cached.places);
      setUsedQuery(cached.usedQuery);
      setStatus(cached.places.length ? "idle" : "empty");
      setActive(-1);
      setOpen(true);
      return;
    }

    setStatus("loading");
    setOpen(true);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const map = mapRef.current;
        const center = map && map.getZoom() >= 8 ? map.getCenter() : null;
        const found = await searchPlaces(searchQuery, {
          signal: controller.signal,
          near: center ? { lat: center.lat, lng: center.lng } : undefined,
        });
        cache.current.set(key, found);
        setResults(found.places);
        setUsedQuery(found.usedQuery);
        setStatus(found.places.length ? "idle" : "empty");
        setActive(-1);
      } catch (error) {
        if ((error as Error).name !== "AbortError") setStatus("error");
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function pick(place: Place) {
    skipNextSearch.current = true;
    setQuery([place.title, place.subtitle.split(", ")[0]].filter(Boolean).join(", "));
    setOpen(false);
    setResults([]);
    setStatus("idle");
    setActive(-1);

    if (place.isArea) {
      showAreaOnly(place.lat, place.lng, "Ini hanya area. Klik atau geser pin ke bangunan kos");
      return;
    }

    notify(null);
    placePin(place.lat, place.lng, "search", null, place);
  }

  function locateMe() {
    if (!("geolocation" in navigator)) {
      notify("Peramban tidak mendukung lokasi. Cari alamat atau klik peta untuk memilih titik.", "warning");
      return;
    }

    setLocating(true);
    notify("Mencari sinyal GPS hingga 12 detik...");
    let best: GeolocationPosition | null = null;
    let watchId: number | null = null;
    let finished = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const finish = (error?: GeolocationPositionError) => {
      if (finished) return;
      finished = true;
      if (timeoutId) clearTimeout(timeoutId);
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      setLocating(false);

      if (!best) {
        notify(
          error?.code === 1
            ? "Izin lokasi ditolak. Aktifkan izin lokasi peramban, atau klik titik kos langsung di peta."
            : error?.code === 2
              ? "Posisi GPS tidak tersedia. Periksa layanan lokasi perangkat, atau klik titik kos langsung di peta."
              : "GPS tidak mendapatkan posisi. Coba lagi di area terbuka atau klik titik kos langsung di peta.",
          "warning",
        );
        return;
      }

      const lat = best.coords.latitude;
      const lng = best.coords.longitude;
      const gpsAccuracy = best.coords.accuracy;
      if (!isInIndonesia(lat, lng)) {
        notify("Titik GPS berada di luar wilayah Indonesia. Cari alamat kos secara manual.", "warning");
        return;
      }

      if (gpsAccuracy > GPS_MAX_ACCEPTED_ACCURACY_METERS) {
        showAreaOnly(
          lat,
          lng,
          `Akurasi GPS perkiraan ±${Math.round(gpsAccuracy)} m. Pin belum dipasang. Klik atau geser pin sendiri tepat ke bangunan kos.`,
        );
        return;
      }

      // Tidak ada snap otomatis: GPS yang tampak dekat pun bisa salah bangunan.
      placePin(lat, lng, "gps", gpsAccuracy);
      notify(
        `Akurasi GPS ±${Math.round(gpsAccuracy)} m. Pin dipasang apa adanya; periksa dan geser bila belum tepat di bangunan kos.`,
        gpsAccuracy > GPS_TARGET_ACCURACY_METERS ? "warning" : "default",
      );
    };

    watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (finished) return;
        if (!best || position.coords.accuracy < best.coords.accuracy) {
          best = position;
          notify(`Mencari sinyal GPS... akurasi saat ini ±${Math.round(position.coords.accuracy)} m`);
        }
        if (position.coords.accuracy <= GPS_TARGET_ACCURACY_METERS) finish();
      },
      (error) => finish(error),
      { enableHighAccuracy: true, timeout: GPS_SAMPLE_WINDOW_MS + 3000, maximumAge: 0 },
    );
    if (finished) {
      navigator.geolocation.clearWatch(watchId);
      return;
    }
    timeoutId = setTimeout(() => finish(), GPS_SAMPLE_WINDOW_MS);
  }

  function nudgePin(northMeters: number, eastMeters: number) {
    if (!position) return;
    const lat = position[0] + northMeters / 111320;
    const lng = position[1] + eastMeters / (111320 * Math.cos((position[0] * Math.PI) / 180));
    placePin(lat, lng, "manual_pin", null);
    notify(null);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    const count = results.length;
    if (event.key === "ArrowDown" && count) {
      event.preventDefault();
      setOpen(true);
      setActive((current) => (current + 1) % count);
    } else if (event.key === "ArrowUp" && count) {
      event.preventDefault();
      setOpen(true);
      setActive((current) => (current <= 0 ? count - 1 : current - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (open && count) pick(results[active >= 0 ? active : 0]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      setOpen(false);
    }
  }

  const showList = open && (results.length > 0 || status !== "idle");

  return (
    <div className="overflow-hidden rounded-xl border border-gray-300 bg-white">
      <div className="relative z-[1200] border-b border-gray-200 p-2">
        <div
          className="flex gap-2"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-500" />
            <input
              type="text"
              role="combobox"
              aria-expanded={showList}
              aria-controls={LISTBOX_ID}
              aria-autocomplete="list"
              aria-activedescendant={active >= 0 ? `${LISTBOX_ID}-${active}` : undefined}
              aria-label="Cari lokasi kos"
              autoComplete="off"
              value={query}
              onChange={(event) => {
                const value = event.target.value;
                setQuery(value);
                if (value.trim().length < 3) {
                  setResults([]);
                  setStatus("idle");
                  setOpen(false);
                  setActive(-1);
                }
              }}
              onFocus={() => results.length > 0 && setOpen(true)}
              onKeyDown={onKeyDown}
              placeholder="Ketik nama jalan, mis. Jl. Ketintang Madya Surabaya"
              className="field pr-9 pl-9"
            />
            {query.trim().length >= 3 && status === "loading" && (
              <Loader2 aria-hidden className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-gray-500" />
            )}

            {showList && (
              <ul
                id={LISTBOX_ID}
                role="listbox"
                aria-label="Saran lokasi"
                className="absolute inset-x-0 top-full z-[1300] mt-1 max-h-72 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-pop"
              >
                {results.length > 0 &&
                  status !== "loading" &&
                  usedQuery.toLowerCase() !== query.trim().replace(/\s+/g, " ").toLowerCase() && (
                    <li role="presentation" className="px-3 pt-1.5 pb-1 text-xs text-gray-600">
                      Menampilkan hasil untuk &ldquo;{usedQuery}&rdquo;
                    </li>
                  )}
                {results.map((place, index) => (
                  <li
                    key={`${place.lat},${place.lng},${place.title}`}
                    id={`${LISTBOX_ID}-${index}`}
                    role="option"
                    aria-selected={index === active}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pick(place)}
                    onMouseEnter={() => setActive(index)}
                    className={`cursor-pointer px-3 py-2 ${index === active ? "bg-primary-soft" : "hover:bg-gray-50"}`}
                  >
                    <span className="block text-sm font-semibold text-gray-900">{place.title}</span>
                    {place.subtitle && <span className="block text-xs text-gray-600">{place.subtitle}</span>}
                    {place.isArea && (
                      <span className="mt-0.5 block text-[11px] font-medium text-amber-700">Area, bukan titik bangunan</span>
                    )}
                  </li>
                ))}
                {status === "loading" && results.length === 0 && (
                  <li role="status" className="px-3 py-2 text-sm text-gray-600">Mencari lokasi...</li>
                )}
                {status === "empty" && (
                  <li role="status" className="px-3 py-2 text-sm text-gray-700">
                    Lokasi tidak ditemukan. Tambahkan nama kecamatan atau kota, lalu geser pin ke titik kos.
                  </li>
                )}
                {status === "error" && (
                  <li role="status" className="px-3 py-2 text-sm text-red-700">
                    Pencarian lokasi gagal. Klik peta untuk memilih titik atau isi alamat secara manual.
                  </li>
                )}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={locateMe}
            disabled={locating}
            aria-label="Gunakan lokasi saya"
            className="btn btn-secondary shrink-0"
          >
            {locating ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}
            <span className="hidden sm:inline">Lokasi saya</span>
          </button>
        </div>

        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="maps-link-input" className="sr-only">
            Tempel link Google Maps atau koordinat
          </label>
          <input
            id="maps-link-input"
            type="text"
            value={linkInput}
            onChange={(event) => {
              setLinkInput(event.target.value);
              if (linkMessage) setLinkMessage(null);
            }}
            onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
              // Jangan sampai Enter ikut mengirim form wizard/Settings di luar peta.
              if (event.key === "Enter") {
                event.preventDefault();
                void handleLinkSubmit();
              }
            }}
            placeholder="Tempel link Google Maps atau koordinat, mis. -7.2575, 112.7521"
            autoComplete="off"
            className="field min-w-0 flex-1"
          />
          <button
            type="button"
            onClick={() => void handleLinkSubmit()}
            disabled={linkBusy || !linkInput.trim()}
            className="btn btn-secondary shrink-0"
          >
            {linkBusy && <Loader2 aria-hidden className="size-4 animate-spin" />}
            Pasang
          </button>
        </div>
        {linkMessage && (
          <p role="alert" className="mt-2 text-xs font-medium text-red-700">
            {linkMessage}
          </p>
        )}
        <button
          type="button"
          onClick={startHandoff}
          disabled={handoffBusy || !!handoff}
          className="btn btn-secondary mt-2 w-full justify-center"
        >
          {handoffBusy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Smartphone aria-hidden className="size-4" />}
          Ambil lokasi dari HP
        </button>
      </div>

      <div className="relative isolate h-64 w-full bg-gray-100 sm:h-72">
        <MapContainer center={view.center} zoom={view.zoom} scrollWheelZoom={false} className="h-full w-full">
          <BasemapControl />
          <MapBridge mapRef={mapRef} />
          <Recenter center={view.center} zoom={view.zoom} />
          <MapClick onPick={handleMapClick} />
          {position && pinAccuracy != null && pinAccuracy > 0 && (
            <Circle
              center={position}
              radius={pinAccuracy}
              pathOptions={{ color: "#2f5bdc", fillColor: "#2f5bdc", fillOpacity: 0.12, weight: 2 }}
            />
          )}
          {position && (
            <Marker
              position={position}
              icon={icon}
              draggable
              alt="Lokasi kos"
              eventHandlers={{
                dragend: (event) => {
                  const marker = event.target as L.Marker;
                  const moved = marker.getLatLng();
                  placePin(moved.lat, moved.lng, "manual_pin", null);
                  notify(null);
                },
              }}
            />
          )}
        </MapContainer>
        {busy && (
          <span className="absolute top-2 right-2 z-[500] inline-flex items-center gap-1.5 rounded-md bg-white/95 px-2 py-1 text-xs text-gray-700 shadow-card">
            <Loader2 className="size-3 animate-spin" />
            Memuat alamat...
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-gray-200 px-3 py-2">
        <span className="text-xs font-medium text-gray-700">Geser halus pin ({FINE_NUDGE_METERS} m)</span>
        <div className="grid grid-cols-3 gap-0.5" aria-label="Geser pin kecil">
          <span />
          <button
            type="button"
            onClick={() => nudgePin(FINE_NUDGE_METERS, 0)}
            disabled={!position}
            aria-label="Geser pin ke utara"
            className="flex size-7 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowUp className="size-3.5" />
          </button>
          <span />
          <button
            type="button"
            onClick={() => nudgePin(0, -FINE_NUDGE_METERS)}
            disabled={!position}
            aria-label="Geser pin ke barat"
            className="flex size-7 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft className="size-3.5" />
          </button>
          <span className="flex items-center justify-center text-[10px] text-gray-500">pin</span>
          <button
            type="button"
            onClick={() => nudgePin(0, FINE_NUDGE_METERS)}
            disabled={!position}
            aria-label="Geser pin ke timur"
            className="flex size-7 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowRight className="size-3.5" />
          </button>
          <span />
          <button
            type="button"
            onClick={() => nudgePin(-FINE_NUDGE_METERS, 0)}
            disabled={!position}
            aria-label="Geser pin ke selatan"
            className="flex size-7 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowDown className="size-3.5" />
          </button>
          <span />
        </div>
      </div>

      <div className="space-y-2 px-3 py-3 text-xs text-gray-600">
        {addressFar && (
          <p
            role="status"
            className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 font-medium text-amber-900"
          >
            Alamat dan titik tampaknya berjauhan. Periksa lagi.
          </p>
        )}
        {message ? (
          <p
            aria-live="polite"
            className={
              message.tone === "warning"
                ? "rounded-lg bg-amber-50 px-2 py-1.5 font-medium text-amber-800"
                : "text-gray-700"
            }
          >
            {message.text}
          </p>
        ) : (
          <p aria-live="polite">
            {position
              ? "Geser pin untuk menyesuaikan titik lokasi kos."
              : "Cari jalan, gunakan GPS, atau klik langsung pada peta untuk memasang pin di bangunan kos."}
          </p>
        )}
        <p>Deteksi paling akurat dari HP di luar ruangan dengan izin lokasi presisi (bukan perkiraan).</p>
        <p>Peta © kontributor OpenStreetMap; pencarian oleh Photon; citra satelit oleh Esri; alamat oleh Nominatim.</p>
      </div>

      {handoff && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ambil lokasi dari HP"
          className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-bold text-gray-900">Ambil lokasi dari HP</h3>
              <button
                type="button"
                onClick={closeHandoff}
                aria-label="Tutup QR"
                className="rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
              >
                <X aria-hidden className="size-5" />
              </button>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-gray-600">
              Pindai QR dengan HP di depan bangunan kos, lalu tekan &ldquo;Ambil lokasi saya&rdquo;. Pin
              akan terpasang otomatis di sini.
            </p>
            <div className="mt-5 flex justify-center rounded-xl border border-gray-200 bg-white p-4">
              <QRCodeSVG
                value={`${handoff.origin}/lokasi/${handoff.token}`}
                size={200}
                marginSize={2}
                level="M"
                title="QR kirim lokasi dari HP"
              />
            </div>
            <p className="mt-2 break-all text-center text-[11px] leading-relaxed text-gray-500">
              {`${handoff.origin}/lokasi/${handoff.token}`}
            </p>
            <p className="mt-3 flex items-center justify-center gap-2 text-sm font-medium text-gray-700">
              <Loader2 aria-hidden className="size-4 animate-spin" />
              Menunggu lokasi dari HP...
            </p>
            {handoffError && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2 text-xs text-red-700">
                {handoffError}
              </p>
            )}
            <p className="mt-3 text-center text-xs text-gray-500">
              Berlaku 10 menit · sekali pakai · HP perlu HTTPS
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
