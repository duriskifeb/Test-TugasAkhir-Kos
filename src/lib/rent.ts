// Aturan sewa yang dipakai halaman publik, form booking, dan layar pemilik.
// Harga dan kode unik yang berlaku dihitung database (migrasi 20261201000000); di sini hanya untuk tampilan.

export const rentPeriods = [
  { id: "harian", label: "Harian", unit: "hari", max: 30 },
  { id: "mingguan", label: "Mingguan", unit: "minggu", max: 12 },
  { id: "bulanan", label: "Bulanan", unit: "bulan", max: 12 },
  { id: "tahunan", label: "Tahunan", unit: "tahun", max: 3 },
] as const;

export type RentPeriod = (typeof rentPeriods)[number]["id"];

export const rentPeriod = (id: string | null | undefined) => rentPeriods.find((p) => p.id === id);

type RoomPrices = { price: number; price_daily?: number | null; price_weekly?: number | null; price_yearly?: number | null };

/** Harga satu satuan sewa. Sama dengan fungsi rent_period_price di database. */
export function periodPrice(room: RoomPrices, period: RentPeriod): number {
  const monthly = Number(room.price);
  const rounded = (n: number) => Math.max(Math.round(n / 1000) * 1000, 1000);
  if (period === "harian") return Number(room.price_daily) || rounded(monthly / 30);
  if (period === "mingguan") return Number(room.price_weekly) || rounded(monthly / 4);
  if (period === "tahunan") return Number(room.price_yearly) || monthly * 12;
  return monthly;
}

/** Harian dan mingguan dibayar penuh; bulanan dan tahunan dibayar per periode. Belum termasuk kode unik. */
export const dueNow = (period: RentPeriod, price: number, count: number) =>
  period === "harian" || period === "mingguan" ? price * count : price;

export const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString("id-ID")}`;

export const tanggal = (value: string) =>
  new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export const bookingCode = (id: string) => `BK-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;

/** Booking tanpa bukti bayar hangus setelah 24 jam (sama dengan submit_payment_proof). */
export const isExpired = (booking: { status: string; proof_path: string | null; rent_period: string | null; created_at: string }) =>
  booking.status === "pending" && !booking.proof_path && !!booking.rent_period && Date.now() - new Date(booking.created_at).getTime() > 24 * 60 * 60 * 1000;

/** Tautan chat WhatsApp berisi pesan siap kirim. Null bila nomornya kosong atau tidak masuk akal. */
export function waLink(number: string | null | undefined, text: string): string | null {
  const digits = (number ?? "").replace(/\D/g, "").replace(/^0/, "62");
  return digits.length >= 9 ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null;
}
