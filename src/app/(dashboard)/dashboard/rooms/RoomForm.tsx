"use client";

import { useState } from "react";
import { Loader2, Plus, Save } from "lucide-react";
import { RupiahInput } from "@/components/ui/RupiahInput";
import { periodPrice, type RentPeriod } from "@/lib/rent";
import { parseRoomNames } from "@/lib/room-map";

type RoomFormProps = {
  action: (formData: FormData) => Promise<{ error?: string; success?: boolean } | undefined>;
  submitLabel: string;
  room?: {
    id: string;
    name: string;
    price: number;
    status: string;
    facilities: unknown;
    room_type?: string | null;
    tenant_type?: string | null;
    size_length?: number | null;
    size_width?: number | null;
    price_daily?: number | null;
    price_weekly?: number | null;
    price_yearly?: number | null;
    floor?: number | null;
  };
  /** Jumlah kamar lain bertipe sama, untuk pilihan "terapkan sekaligus". */
  sameTypeCount?: number;
};

const sizeOptions = Array.from({ length: 15 }, (_, i) => 3 + i * 0.5);

const periods = [
  { key: "price_daily", period: "harian", label: "Harga Harian" },
  { key: "price_weekly", period: "mingguan", label: "Harga Mingguan" },
  { key: "price_yearly", period: "tahunan", label: "Harga Tahunan" },
] as const satisfies readonly { key: string; period: RentPeriod; label: string }[];

type PeriodKey = (typeof periods)[number]["key"];

const quickFacilities = [
  "K. Mandi Dalam", "K. Mandi Luar", "AC", "Kipas Angin", "Ventilasi", "Jendela", "Kasur",
  "Bantal", "Lemari Pakaian", "Meja", "Kursi", "Water Heater", "TV", "Wifi",
];

const digits = (value: number | null | undefined) => (value ? String(Math.round(Number(value))) : undefined);

const chip = "rounded-lg border px-3 py-2 text-sm font-medium transition-colors";

// Form kamar yang dipakai bersama halaman tambah dan halaman ubah.
export function RoomForm({ action, submitLabel, room, sameTypeCount = 0 }: RoomFormProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(room?.name ?? "");
  const [price, setPrice] = useState(digits(room?.price) ?? "");
  // undefined = otomatis dari harga bulanan; selain itu diisi sendiri.
  const [custom, setCustom] = useState<Partial<Record<PeriodKey, string>>>(() => ({
    price_daily: digits(room?.price_daily),
    price_weekly: digits(room?.price_weekly),
    price_yearly: digits(room?.price_yearly),
  }));
  const [facilities, setFacilities] = useState<string[]>(
    Array.isArray(room?.facilities) ? (room.facilities as string[]) : [],
  );
  const [newFacility, setNewFacility] = useState("");

  const preview = !room && name.trim() ? parseRoomNames(name) : null;

  const toggleFacility = (item: string) => {
    const opposite = item === "K. Mandi Dalam" ? "K. Mandi Luar" : item === "K. Mandi Luar" ? "K. Mandi Dalam" : null;
    setFacilities((current) => (current.includes(item) ? current.filter((f) => f !== item) : [...current.filter((f) => f !== opposite), item]));
    setError(null);
  };

  const addFacility = () => {
    const item = newFacility.trim();
    if (item && !facilities.includes(item)) setFacilities([...facilities, item]);
    setNewFacility("");
    setError(null);
  };

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    // Yang sudah diketik tetapi belum ditekan "Tambah" ikut disimpan.
    const typed = newFacility.trim();
    const all = typed && !facilities.includes(typed) ? [...facilities, typed] : facilities;
    if (!all.length) {
      setError("Pilih atau tulis minimal satu fasilitas kamar.");
      return;
    }

    setLoading(true);
    const formData = new FormData(e.currentTarget);
    formData.append("facilities", JSON.stringify(all));

    try {
      const result = await action(formData);
      if (result?.error) {
        setError(result.error);
        setLoading(false);
      } else if (result?.success) {
        window.location.href = "/dashboard/rooms";
      }
    } catch (err) {
      console.error(err);
      setError("Terjadi kesalahan sistem.");
      setLoading(false);
    }
  }

  return (
    <div className="card p-6 sm:p-8">
      <form onSubmit={handleSubmit} className="space-y-6">
        {room && <input type="hidden" name="id" value={room.id} />}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="md:col-span-2">
            <label htmlFor="room-name" className="mb-2 block text-sm font-bold text-gray-700">
              Nomor / Nama Kamar <span className="text-red-500">*</span>
            </label>
            <input
              id="room-name"
              type="text"
              name="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={room ? "Contoh: 101" : "Contoh: 101, 102, 103 atau 101-120"}
              required
              aria-describedby="room-name-hint"
              autoComplete="off"
              className="field"
            />
            <p id="room-name-hint" className="mt-1 text-xs text-gray-600">
              {room
                ? "Tulis seperti yang tertera di pintu kamar."
                : "Tulis seperti di pintu kamar. Beberapa kamar sekaligus: pisahkan dengan koma, atau pakai rentang seperti A1-A5."}
            </p>
            {preview && (
              <p aria-live="polite" className={`mt-1 text-sm font-semibold ${preview.error ? "text-red-700" : "text-primary"}`}>
                {preview.error ??
                  `${preview.names.length} kamar: ${preview.names.slice(0, 8).join(", ")}${preview.names.length > 8 ? ", …" : ""}`}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="room-price" className="mb-2 block text-sm font-bold text-gray-700">
              Harga per Bulan <span className="text-red-500">*</span>
            </label>
            <RupiahInput id="room-price" value={price} onChange={setPrice} required placeholder="1.500.000" />
            <input type="hidden" name="price" value={price} />
            <p className="mt-1 text-xs text-gray-600">Tiga harga lain dihitung dari angka ini.</p>
          </div>

          {periods.map(({ key, period, label }) => {
            const auto = custom[key] === undefined;
            const computed = price ? String(periodPrice({ price: Number(price) }, period)) : "";
            return (
              <div key={key}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label htmlFor={key} className="text-sm font-bold text-gray-700">
                    {label}
                  </label>
                  {auto ? (
                    <span className="rounded-md bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">otomatis</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCustom((c) => ({ ...c, [key]: undefined }))}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Kembali otomatis
                    </button>
                  )}
                </div>
                <RupiahInput
                  id={key}
                  value={custom[key] ?? computed}
                  onChange={(value) => setCustom((c) => ({ ...c, [key]: value }))}
                  onFocus={(e) => e.target.select()}
                  onBlur={() => setCustom((c) => (c[key] === "" ? { ...c, [key]: undefined } : c))}
                />
                {/* Harga otomatis tidak disimpan, supaya tetap mengikuti harga bulanan. */}
                <input type="hidden" name={key} value={custom[key] ?? ""} />
                {room?.[key] != null && <input type="hidden" name={`had_${key}`} value="1" />}
              </div>
            );
          })}

          <div>
            <label htmlFor="room-status" className="mb-2 block text-sm font-bold text-gray-700">
              Status Ketersediaan <span className="text-red-500">*</span>
            </label>
            <select id="room-status" name="status" defaultValue={room?.status ?? "available"} className="field appearance-none">
              <option value="available">Tersedia (Bisa Disewa)</option>
              <option value="occupied">Terisi (Sudah Disewa)</option>
              <option value="maintenance">Perbaikan (Maintenance)</option>
            </select>
          </div>

          {/* Detail kamar, semuanya opsional */}
          <div className="border-t border-gray-100 pt-6 md:col-span-2">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              <div>
                <label htmlFor="room-type" className="mb-2 block text-sm font-bold text-gray-700">
                  Tipe Kamar <span className="text-xs font-normal text-gray-500">(opsional)</span>
                </label>
                <input
                  id="room-type"
                  type="text"
                  name="room_type"
                  maxLength={40}
                  defaultValue={room?.room_type ?? ""}
                  placeholder="Contoh: Standar, VIP"
                  className="field"
                />
              </div>
              <div>
                <label htmlFor="room-tenant-type" className="mb-2 block text-sm font-bold text-gray-700">
                  Tipe Penyewa <span className="text-xs font-normal text-gray-500">(opsional)</span>
                </label>
                <select id="room-tenant-type" name="tenant_type" defaultValue={room?.tenant_type ?? ""} className="field appearance-none">
                  <option value="">Belum ditentukan</option>
                  <option value="putra">Putra</option>
                  <option value="putri">Putri</option>
                  <option value="campur">Campur</option>
                </select>
              </div>
              <div>
                <span className="mb-2 block text-sm font-bold text-gray-700">
                  Ukuran (meter) <span className="text-xs font-normal text-gray-500">(opsional)</span>
                </span>
                <div className="flex items-center gap-2">
                  <label className="sr-only" htmlFor="room-size-length">Panjang kamar</label>
                  <select id="room-size-length" name="size_length" defaultValue={room?.size_length ?? ""} className="field appearance-none">
                    <option value="">-</option>
                    {sizeOptions.map((n) => (
                      <option key={n} value={n}>{String(n).replace(".", ",")}</option>
                    ))}
                  </select>
                  <span aria-hidden className="text-gray-500">×</span>
                  <label className="sr-only" htmlFor="room-size-width">Lebar kamar</label>
                  <select id="room-size-width" name="size_width" defaultValue={room?.size_width ?? ""} className="field appearance-none">
                    <option value="">-</option>
                    {sizeOptions.map((n) => (
                      <option key={n} value={n}>{String(n).replace(".", ",")}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="room-floor" className="mb-2 block text-sm font-bold text-gray-700">
                  Lantai <span className="text-xs font-normal text-gray-500">(opsional)</span>
                </label>
                <input id="room-floor" type="number" name="floor" min={1} max={20} defaultValue={room?.floor ?? ""} placeholder="1" className="field" />
                {room?.floor != null && <input type="hidden" name="had_floor" value="1" />}
              </div>
            </div>
          </div>

          <fieldset className="border-t border-gray-100 pt-6 md:col-span-2">
            <legend className="mb-2 text-sm font-bold text-gray-700">
              Fasilitas Kamar <span className="text-red-500">*</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {quickFacilities.map((item) => {
                const on = facilities.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleFacility(item)}
                    className={`${chip} ${on ? "border-primary bg-primary-soft text-primary" : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"}`}
                  >
                    {item}
                  </button>
                );
              })}
              {facilities
                .filter((item) => !quickFacilities.includes(item))
                .map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleFacility(item)}
                    aria-label={`Hapus fasilitas ${item}`}
                    className={`${chip} border-primary bg-primary-soft text-primary`}
                  >
                    {item} <span aria-hidden>&times;</span>
                  </button>
                ))}
            </div>

            <div className="mt-3 flex gap-2">
              <label htmlFor="room-facility" className="sr-only">
                Fasilitas lain
              </label>
              <input
                id="room-facility"
                type="text"
                value={newFacility}
                onChange={(e) => setNewFacility(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addFacility();
                  }
                }}
                placeholder="Fasilitas lain, misalnya Balkon"
                className="field flex-1"
              />
              <button type="button" onClick={addFacility} className="btn btn-secondary">
                Tambah
              </button>
            </div>
          </fieldset>
        </div>

        {sameTypeCount > 0 && (
          <label className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-800">
            <input type="checkbox" name="apply_type" value="1" className="mt-0.5 size-4 accent-primary" />
            <span>
              Terapkan juga harga, fasilitas, tipe, tipe penyewa, dan ukuran ke <strong>{sameTypeCount} kamar lain</strong> bertipe {room?.room_type}.
              <span className="mt-0.5 block text-xs text-gray-600">Nama, status, dan lantai kamar lain tidak berubah.</span>
            </span>
          </label>
        )}

        {/* Dekat tombol simpan supaya langsung terlihat. */}
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="mt-6 flex justify-end border-t border-gray-100 pt-6">
          <button type="submit" disabled={loading} className="btn btn-primary">
            {loading ? <Loader2 className="size-4 animate-spin" /> : room ? <Save className="size-4" /> : <Plus className="size-4" />}
            {submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
