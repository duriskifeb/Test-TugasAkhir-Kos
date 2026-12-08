"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { PickedLocation } from "@/components/LocationPicker";
import { updateTenantProfile } from "./actions";

const LocationPicker = dynamic(() => import("@/components/LocationPicker").then((module) => module.LocationPicker), {
  ssr: false,
});
import { Loader2, Save, Home, MapPin, AlignLeft, Globe, CheckCircle2, XCircle } from "lucide-react";

const sourceLabels: Record<string, string> = {
  gps: "GPS perangkat",
  search: "Pencarian",
  manual_pin: "Pin manual",
  maps_link: "Link Maps",
  phone_gps: "GPS HP",
};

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

type TenantSettings = {
  id: string;
  name: string;
  subdomain: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  location_accuracy: number | null;
  location_source: string | null;
  location_updated_at: string | null;
  description: string | null;
  rent_daily_enabled: boolean | null;
  rent_weekly_enabled: boolean | null;
};

export function SettingsForm({ tenant }: { tenant: TenantSettings }) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const messageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (message) messageRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [message]);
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
  const [locationSource, setLocationSource] = useState<string | null>(tenant.location_source ?? null);
  const [locationUpdatedAt, setLocationUpdatedAt] = useState<string | null>(
    tenant.location_updated_at ?? null,
  );

  const [rentDailyEnabled, setRentDailyEnabled] = useState(tenant.rent_daily_enabled ?? true);
  const [rentWeeklyEnabled, setRentWeeklyEnabled] = useState(tenant.rent_weekly_enabled ?? true);

  // Alamat yang diketik pemilik lebih utama daripada saran reverse geocode.
  const [addressTouched, setAddressTouched] = useState(false);
  const [mapAddress, setMapAddress] = useState<{ street: string; region: string } | null>(null);
  const touchedRef = useRef(addressTouched);

  useEffect(() => {
    touchedRef.current = addressTouched;
  }, [addressTouched]);

  const parsedLatitude = Number(latitudeInput);
  const parsedLongitude = Number(longitudeInput);
  const hasCoords =
    latitudeInput.trim() !== "" &&
    longitudeInput.trim() !== "" &&
    Number.isFinite(parsedLatitude) &&
    Number.isFinite(parsedLongitude);

  const mapStreet = mapAddress?.street.trim() ?? "";
  const mapRegion = mapAddress?.region.trim() ?? "";
  const mapAddressText = [mapStreet, mapRegion].filter(Boolean).join(", ");
  const addressDiffers = Boolean(mapAddressText) && mapAddressText !== address.trim();

  function handleManualCoordinate(field: "latitude" | "longitude", value: string) {
    if (field === "latitude") setLatitudeInput(value);
    else setLongitudeInput(value);
    setAccuracy(null);
    // Koordinat disalin dari layanan peta, bukan hasil GPS perangkat.
    setLocationSource("maps_link");
    setLocationUpdatedAt(new Date().toISOString());
  }

  function handleMapPick(place: PickedLocation) {
    setLatitudeInput(String(place.lat));
    setLongitudeInput(String(place.lng));
    setAccuracy(place.accuracy);
    setLocationSource(place.source);
    setLocationUpdatedAt(new Date().toISOString());

    const pickedStreet = place.street.trim();
    const pickedRegion = place.region.trim();
    if (pickedStreet || pickedRegion) setMapAddress({ street: pickedStreet, region: pickedRegion });
    if (!touchedRef.current) {
      const pickedAddress = [pickedStreet, pickedRegion].filter(Boolean).join(", ");
      if (pickedAddress) setAddress(pickedAddress);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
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
    } catch {
      setMessage({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <input type="hidden" name="id" value={tenant.id} />
      <input type="hidden" name="location_accuracy" value={accuracy ?? ""} />
      <input type="hidden" name="location_source" value={locationSource ?? ""} />
      <input type="hidden" name="location_updated_at" value={locationUpdatedAt ?? ""} />
      <input type="hidden" name="rent_daily_enabled" value={rentDailyEnabled ? "1" : "0"} />
      <input type="hidden" name="rent_weekly_enabled" value={rentWeeklyEnabled ? "1" : "0"} />

      {message && (
        <div ref={messageRef} className={`p-4 rounded-xl flex items-start gap-3 border ${message.type === "success" ? "bg-green-50 border-green-200 text-green-700" : "bg-red-50 border-red-200 text-red-700"}`}>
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
              defaultValue={tenant.subdomain ?? ""}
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
            onChange={(event) => {
              setAddressTouched(true);
              setAddress(event.target.value);
            }}
            rows={2}
            className="field resize-none"
          />
          {addressTouched && addressDiffers && (
            <button
              type="button"
              onClick={() => {
                setAddress(mapAddressText);
                setAddressTouched(true);
              }}
              className="mt-2 rounded-lg border border-primary px-3 py-2 text-sm font-semibold text-primary hover:bg-indigo-50"
            >
              Pakai alamat dari peta
            </button>
          )}

          {hasCoords && (
            <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-sm text-gray-700">
              <p className="font-semibold text-primary">Lokasi kos</p>
              <p className="mt-1 font-mono text-xs">
                {parsedLatitude.toFixed(6)}, {parsedLongitude.toFixed(6)}
              </p>
              <p className="mt-1 text-xs">
                {locationSource ? `Sumber: ${sourceLabels[locationSource] ?? locationSource}` : "Sumber belum diketahui"}
                {" · "}
                {accuracy === null ? "Akurasi tidak tersedia" : `Akurasi ±${Math.round(accuracy)} m`}
              </p>
              {locationUpdatedAt && (
                <p className="mt-1 text-xs text-gray-500">
                  Diperbarui: {formatUpdatedAt(locationUpdatedAt)}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Peta: satu-satunya komponen peta yang dipakai wizard dan Settings */}
        <div className="group md:col-span-2">
          <label className="block text-sm font-bold text-gray-700 mb-2 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-gray-500" />
            Peta Lokasi Kos
          </label>
          <LocationPicker
            latitude={hasCoords ? parsedLatitude : null}
            longitude={hasCoords ? parsedLongitude : null}
            accuracy={accuracy}
            address={address}
            onPick={handleMapPick}
          />
          <p className="mt-2 text-xs text-gray-500">
            Cari jalan atau geser pin tepat ke bangunan kos. Hasil pencarian area dan GPS dengan akurasi lebih dari
            50 m tidak dipasang otomatis. Titik inilah yang dipakai di halaman publik dan `/peta`.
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

        {/* Jenis Sewa */}
        <div className="group md:col-span-2">
          <label className="block text-sm font-bold text-gray-700 mb-2">Jenis Sewa yang Tersedia</label>
          <p className="mb-3 text-xs text-gray-500">Pilih jenis sewa yang bisa dipesan penyewa. Bulanan selalu aktif. Tahunan otomatis mengikuti harga bulanan.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 cursor-pointer">
              <input
                type="checkbox"
                checked={rentDailyEnabled}
                onChange={(e) => setRentDailyEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
              />
              <span>
                <span className="block text-sm font-semibold text-gray-800">Harian</span>
                <span className="block text-xs text-gray-500">Penyewa bisa memesan per hari.</span>
              </span>
            </label>
            <label className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 cursor-pointer">
              <input
                type="checkbox"
                checked={rentWeeklyEnabled}
                onChange={(e) => setRentWeeklyEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
              />
              <span>
                <span className="block text-sm font-semibold text-gray-800">Mingguan</span>
                <span className="block text-xs text-gray-500">Penyewa bisa memesan per minggu.</span>
              </span>
            </label>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
              <span className="block text-sm font-semibold text-gray-800">Bulanan</span>
              <span className="block text-xs text-gray-500">Selalu aktif (harga wajib diisi per kamar).</span>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
              <span className="block text-sm font-semibold text-gray-800">Tahunan</span>
              <span className="block text-xs text-gray-500">Otomatis mengikuti harga bulanan (× 12).</span>
            </div>
          </div>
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
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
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
