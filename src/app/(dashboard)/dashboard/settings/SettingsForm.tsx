"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { PickedLocation } from "@/components/LocationPicker";
import { updateTenantProfile } from "./actions";

const LocationPicker = dynamic(() => import("@/components/LocationPicker").then((module) => module.LocationPicker), {
  ssr: false,
});
import {
  Loader2,
  Save,
  Home,
  MapPin,
  AlignLeft,
  Globe,
  CheckCircle2,
  XCircle,
  LocateFixed,
} from "lucide-react";

// timeZone eksplisit supaya hasil format identik di server dan di browser.
const updatedAtFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

function formatUpdatedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : updatedAtFormatter.format(date);
}

export function SettingsForm({ tenant }: { tenant: any }) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [address, setAddress] = useState(tenant.address || "");

  const [latitudeInput, setLatitudeInput] = useState(
    typeof tenant.latitude === "number" ? String(tenant.latitude) : "",
  );
  const [longitudeInput, setLongitudeInput] = useState(
    typeof tenant.longitude === "number" ? String(tenant.longitude) : "",
  );
  const [accuracy, setAccuracy] = useState<number | null>(
    typeof tenant.location_accuracy === "number" ? tenant.location_accuracy : null,
  );
  const [locationUpdatedAt, setLocationUpdatedAt] = useState<string | null>(
    tenant.location_updated_at ?? null,
  );

  const [detecting, setDetecting] = useState(false);
  const [liveAccuracy, setLiveAccuracy] = useState<number | null>(null);
  const [readingCount, setReadingCount] = useState(0);
  const [hasDetected, setHasDetected] = useState(false);
  const [needsPinConfirmation, setNeedsPinConfirmation] = useState(false);
  const [pinConfirmed, setPinConfirmed] = useState(false);
  // Deteksi GPS mengganti key supaya peta pasang ulang dari koordinat terbaru.
  const [locationKey, setLocationKey] = useState(0);
  const [locationMessage, setLocationMessage] = useState<{
    type: "success" | "warning" | "error";
    text: string;
  } | null>(null);
  const [suggestedAddress, setSuggestedAddress] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const fixTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const watchId = watchIdRef;
    const fixTimer = fixTimerRef;
    return () => {
      if (watchId.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId.current);
      }
      if (fixTimer.current) clearTimeout(fixTimer.current);
    };
  }, []);

  const parsedLatitude = Number(latitudeInput);
  const parsedLongitude = Number(longitudeInput);
  const hasCoords =
    latitudeInput.trim() !== "" &&
    longitudeInput.trim() !== "" &&
    Number.isFinite(parsedLatitude) &&
    Number.isFinite(parsedLongitude);
  const lowAccuracy = accuracy !== null && accuracy > 50;

  function stopWatching() {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (fixTimerRef.current) {
      clearTimeout(fixTimerRef.current);
      fixTimerRef.current = null;
    }
  }

  async function fetchSuggestedAddress(latitude: number, longitude: number) {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
        { headers: { "Accept-Language": "id-ID,id;q=0.9,en;q=0.8" } },
      );
      if (!response.ok) throw new Error("Reverse geocode gagal");
      const data = (await response.json()) as { display_name?: string };
      if (data.display_name) setSuggestedAddress(data.display_name);
    } catch {
      // Koordinat tetap tersimpan walaupun saran alamat gagal diambil.
    }
  }

  function handleManualCoordinate(field: "latitude" | "longitude", value: string) {
    if (field === "latitude") setLatitudeInput(value);
    else setLongitudeInput(value);
    setAccuracy(null); // Koordinat manual tidak punya angka akurasi GPS.
    setLocationUpdatedAt(new Date().toISOString());
    setLocationMessage(null);
    setSuggestedAddress(null);
  }

  // Pin dari peta dipilih manual, jadi akurasi GPS tidak lagi relevan.
  // LocationPicker memanggil onPick lebih dari sekali (sebelum/sesudah reverse
  // geocode), sehingga alamat hanya ditimpa bila teksnya benar-benar tersedia.
  function handleMapPick(place: PickedLocation) {
    setLatitudeInput(String(place.lat));
    setLongitudeInput(String(place.lng));
    setAccuracy(null);
    setLocationUpdatedAt(new Date().toISOString());
    setLocationMessage(null);
    setSuggestedAddress(null);
    setPinConfirmed(false);

    const pickedAddress = [place.street, place.region].filter(Boolean).join(", ");
    if (pickedAddress) setAddress(pickedAddress);
  }

  function detectLocation() {
    if (!navigator.geolocation) {
      setLocationMessage({
        type: "error",
        text: "Browser Anda tidak mendukung akses lokasi.",
      });
      return;
    }

    stopWatching();
    setDetecting(true);
    setLiveAccuracy(null);
    setReadingCount(0);
    setLocationMessage(null);
    setSuggestedAddress(null);
    setNeedsPinConfirmation(false);
    setPinConfirmed(false);

    let best: { latitude: number; longitude: number; accuracy: number } | null = null;
    let settled = false;

    function finish() {
      if (settled) return;
      settled = true;
      stopWatching();
      setDetecting(false);

      if (!best) {
        setLocationMessage({
          type: "error",
          text: "Waktu pengambilan lokasi habis. Coba lagi.",
        });
        return;
      }

      // Akurasi > 50 m ditolak: koordinat yang meleset tidak boleh menimpa
      // titik kos yang sudah benar.
      if (best.accuracy > 50) {
        setLocationMessage({
          type: "error",
          text: "Tidak akurat — ulangi deteksi di luar ruangan.",
        });
        return;
      }

      setHasDetected(true);
      setLatitudeInput(String(best.latitude));
      setLongitudeInput(String(best.longitude));
      setAccuracy(best.accuracy);
      setLocationUpdatedAt(new Date().toISOString());
      setLocationKey((key) => key + 1);

      if (best.accuracy >= 20) {
        setNeedsPinConfirmation(true);
        setPinConfirmed(false);
        setLocationMessage({
          type: "warning",
          text: `Cukup (±${Math.round(best.accuracy)} m) — disarankan geser pin di peta, lalu konfirmasi sebelum simpan.`,
        });
      } else {
        setNeedsPinConfirmation(false);
        setPinConfirmed(false);
        setLocationMessage({
          type: "success",
          text: `Akurat — lokasi terdeteksi dengan akurasi ±${Math.round(best.accuracy)} m.`,
        });
      }
      void fetchSuggestedAddress(best.latitude, best.longitude);
    }

    function onSuccess(position: GeolocationPosition) {
      const { latitude, longitude, accuracy: currentAccuracy } = position.coords;
      setReadingCount((count) => count + 1);
      if (!best || currentAccuracy < best.accuracy) {
        best = { latitude, longitude, accuracy: currentAccuracy };
        // Progres: akurasi terbaik sejauh ini, bukan bacaan terakhir.
        setLiveAccuracy(best.accuracy);
      }
      // Hentikan lebih awal begitu dapat fix yang benar-benar presisi.
      if (currentAccuracy <= 20) finish();
    }

    function onError(error: GeolocationPositionError) {
      if (settled) return;
      settled = true;
      stopWatching();
      setDetecting(false);
      if (error.code === 1) {
        setLocationMessage({
          type: "error",
          text: "Izinkan akses lokasi di browser, lalu coba lagi.",
        });
      } else if (error.code === 2) {
        setLocationMessage({ type: "error", text: "Lokasi tidak bisa ditentukan. Coba lagi." });
      } else {
        setLocationMessage({
          type: "error",
          text: "Waktu pengambilan lokasi habis. Coba lagi.",
        });
      }
    }

    watchIdRef.current = navigator.geolocation.watchPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      timeout: 30000,
      maximumAge: 0,
    });
    // GPS butuh waktu mengunci satelit: kumpulkan bacaan sampai 30 detik,
    // lalu pakai fix dengan akurasi terkecil (lebih awal jika sudah ≤ 20 m).
    fixTimerRef.current = setTimeout(finish, 30000);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (needsPinConfirmation && !pinConfirmed) {
      setMessage({ type: "error", text: "Periksa dan konfirmasi pin di peta sebelum menyimpan." });
      return;
    }
    setLoading(true);
    setMessage(null);

    const formData = new FormData(e.currentTarget);
    try {
      const result = await updateTenantProfile(formData);
      if (result?.error) {
        setMessage({ type: "error", text: result.error });
      } else if (result?.success) {
        setMessage({ type: "success", text: result.success });
      }
    } catch (err: any) {
      setMessage({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <input type="hidden" name="id" value={tenant.id} />
      <input type="hidden" name="location_accuracy" value={accuracy ?? ""} />

      {message && (
        <div className={`p-4 rounded-xl flex items-start gap-3 border ${message.type === "success" ? "bg-green-50 border-green-200 text-green-700" : "bg-red-50 border-red-200 text-red-700"}`}>
          {message.type === "success" ? <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0" /> : <XCircle className="w-5 h-5 mt-0.5 shrink-0" />}
          <p className="text-sm font-medium">{message.text}</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Nama Kos */}
        <div className="group">
          <label className="block text-sm font-bold text-gray-700 mb-2 flex items-center gap-2">
            <Home className="w-4 h-4 text-gray-500" />
            Nama Kos / Properti <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="name"
            defaultValue={tenant.name}
            required
            className="field"
          />
        </div>

        {/* Subdomain */}
        <div className="group">
          <label className="block text-sm font-bold text-gray-700 mb-2 flex items-center gap-2">
            <Globe className="w-4 h-4 text-gray-500" />
            Subdomain Website <span className="text-red-500">*</span>
          </label>
          <div className="flex rounded-xl overflow-hidden border border-gray-200 focus-within:ring-2 focus-within:ring-primary transition-all bg-gray-50 focus-within:bg-white">
            <input
              type="text"
              name="subdomain"
              defaultValue={tenant.subdomain}
              required
              className="w-full bg-transparent border-none px-4 py-3 text-sm outline-none"
            />
            <div className="bg-gray-100 border-l border-gray-200 px-4 py-3 text-sm text-gray-500 font-bold flex items-center">
              .saaskos.com
            </div>
          </div>
        </div>

        {/* Alamat Lengkap */}
        <div className="group md:col-span-2">
          <label className="block text-sm font-bold text-gray-700 mb-2 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-gray-500" />
            Alamat Lengkap
          </label>
          <textarea
            name="address"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            rows={2}
            className="field resize-none"
          />
          <button
            type="button"
            onClick={detectLocation}
            disabled={detecting}
            className="mt-3 inline-flex items-center gap-2 rounded-lg border border-primary px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {detecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" />}
            {detecting ? "Mendeteksi lokasi..." : hasDetected ? "Deteksi ulang" : "Deteksi Lokasi Saya"}
          </button>

          {detecting && (
            <p role="status" aria-live="polite" className="mt-2 text-xs text-primary">
              {liveAccuracy !== null
                ? `Mencari sinyal GPS... ${readingCount} bacaan terkumpul, akurasi terbaik ±${Math.round(liveAccuracy)} m`
                : `Mencari sinyal GPS... ${readingCount} bacaan terkumpul`}
            </p>
          )}

          {locationMessage && (
            <p
              role="alert"
              className={`mt-2 text-xs ${
                locationMessage.type === "error"
                  ? "text-red-600"
                  : locationMessage.type === "warning"
                    ? "text-amber-600"
                    : "text-green-600"
              }`}
            >
              {locationMessage.text}
            </p>
          )}

          {hasCoords && (
            <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-sm text-gray-700">
              <p className="font-semibold text-primary">Lokasi kos</p>
              <p className="mt-1 font-mono text-xs">
                {parsedLatitude.toFixed(6)}, {parsedLongitude.toFixed(6)}
              </p>
              <p className="mt-1 text-xs">
                {accuracy === null
                  ? "Titik dipilih manual (peta/koordinat)"
                  : `Akurasi: ±${Math.round(accuracy)} m`}
              </p>
              {locationUpdatedAt && (
                <p className="mt-1 text-xs text-gray-500">
                  Diperbarui: {formatUpdatedAt(locationUpdatedAt)}
                </p>
              )}
            </div>
          )}

          {suggestedAddress && (
            <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
              <p className="text-xs font-semibold text-gray-500">Saran alamat dari koordinat:</p>
              <p className="mt-1 text-sm text-gray-700">{suggestedAddress}</p>
              <button
                type="button"
                disabled={lowAccuracy}
                onClick={() => {
                  setAddress(suggestedAddress);
                  setSuggestedAddress(null);
                }}
                title={lowAccuracy ? "Akurasi masih rendah, gunakan koordinat manual" : undefined}
                className="mt-2 text-sm font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                Pakai alamat ini
              </button>
            </div>
          )}
        </div>

        {/* Peta: geser pin ke bangunan kos untuk titik yang presisi */}
        <div className="group md:col-span-2">
          <label className="block text-sm font-bold text-gray-700 mb-2 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-gray-500" />
            Peta Lokasi Kos
          </label>
          <LocationPicker
            key={locationKey}
            latitude={hasCoords ? parsedLatitude : null}
            longitude={hasCoords ? parsedLongitude : null}
            accuracy={accuracy}
            onPick={handleMapPick}
          />
          <p className="mt-2 text-xs text-gray-500">
            Deteksi paling akurat dari HP di luar ruangan dengan izin lokasi presisi (bukan perkiraan). Klik peta atau
            geser pin tepat ke bangunan kos — titik inilah yang dipakai di halaman publik dan `/peta`.
          </p>
        </div>

        {/* Koordinat manual: cadangan bila peta tidak bisa dimuat */}
        <div className="group md:col-span-2">
          <label className="block text-sm font-bold text-gray-700 mb-2 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-gray-500" />
            Koordinat (opsional, cadangan)
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="number"
              step="any"
              name="latitude"
              value={latitudeInput}
              onChange={(event) => handleManualCoordinate("latitude", event.target.value)}
              placeholder="-7.257472"
              className="field"
              aria-label="Latitude"
            />
            <input
              type="number"
              step="any"
              name="longitude"
              value={longitudeInput}
              onChange={(event) => handleManualCoordinate("longitude", event.target.value)}
              placeholder="112.752088"
              className="field"
              aria-label="Longitude"
            />
          </div>
          <p className="mt-2 text-xs text-gray-500">
            Buka Google Maps, klik titik lokasi kos, lalu salin angka latitude dan longitude ke sini. Mengisi manual
            akan menggantikan hasil deteksi GPS.
          </p>
        </div>

        {/* Deskripsi */}
        <div className="group md:col-span-2">
          <label className="block text-sm font-bold text-gray-700 mb-2 flex items-center gap-2">
            <AlignLeft className="w-4 h-4 text-gray-500" />
            Fasilitas Umum & Deskripsi
          </label>
          <textarea
            name="description"
            defaultValue={tenant.description || ""}
            rows={4}
            className="field resize-none"
          />
        </div>
      </div>

      <div className="space-y-4 border-t border-gray-100 pt-4">
        {needsPinConfirmation && (
          <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <input
              type="checkbox"
              checked={pinConfirmed}
              onChange={(event) => setPinConfirmed(event.target.checked)}
              className="mt-0.5 size-4 shrink-0"
            />
            <span>Saya sudah memeriksa pin di peta dan menyetujui lokasi kos ini.</span>
          </label>
        )}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading || (needsPinConfirmation && !pinConfirmed)}
            className="btn btn-primary"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Simpan Perubahan
          </button>
        </div>
      </div>
    </form>
  );
}
