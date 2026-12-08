"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { startBooking } from "./actions";
import { formatSize, tenantTypeLabel, type TenantType } from "@/lib/kos-options";
import { dueNow, periodPrice, rentPeriod, rentPeriods, rupiah, type RentPeriod } from "@/lib/rent";
import { chipClass } from "@/lib/builder-options";
import type { Database } from "@/types/database.types";

type Props = {
  subdomain: string;
  tenantName: string;
  room: Database["public"]["Tables"]["rooms"]["Row"];
  account: { name: string; phone: string; email: string } | null;
  pending: { href: string; paid: boolean } | null;
  rentDailyEnabled: boolean;
  rentWeeklyEnabled: boolean;
};

const labelClass = "mb-1.5 block text-sm font-medium text-gray-800";

// Tanggal hari ini menurut jam perangkat (bukan UTC), untuk batas bawah tanggal masuk.
const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export function CheckoutForm({ subdomain, tenantName, room, account, pending, rentDailyEnabled, rentWeeklyEnabled }: Props) {
  const router = useRouter();
  const availablePeriods = rentPeriods.filter((option) => {
    if (option.id === "harian") return rentDailyEnabled;
    if (option.id === "mingguan") return rentWeeklyEnabled;
    return true; // bulanan & tahunan selalu tersedia
  });
  const [period, setPeriod] = useState<RentPeriod>("bulanan");
  const [count, setCount] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const selected = availablePeriods.some((option) => option.id === period) ? period : "bulanan";
  const info = rentPeriod(selected)!;
  const price = periodPrice(room, selected);
  const total = price * count;
  const payNow = dueNow(selected, price, count);
  const facilities = Array.isArray(room.facilities) ? (room.facilities as string[]) : [];
  const details: [string, string][] = [
    ["Tipe", room.room_type || "-"],
    ["Untuk", room.tenant_type ? tenantTypeLabel[room.tenant_type as TenantType] ?? "-" : "-"],
    ["Ukuran", room.size_length && room.size_width ? formatSize(room.size_length, room.size_width) : "-"],
  ];

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setErrorMsg("");
    const result = await startBooking(new FormData(event.currentTarget));
    if ("error" in result) {
      setErrorMsg(result.error);
      setLoading(false);
      return;
    }
    router.push(`/kos/${subdomain}/checkout/bayar?booking=${result.bookingId}`);
  }

  return (
    <div className="min-h-dvh bg-gray-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto grid max-w-4xl grid-cols-1 gap-8 md:grid-cols-3">
        <div className="md:col-span-2">
          <form onSubmit={handleSubmit} className="card overflow-hidden">
            <input type="hidden" name="room_id" value={room.id} />
            <div className="border-b border-gray-200 p-6">
              <p className="text-sm font-semibold text-primary">Langkah 1 dari 2</p>
              <h1 className="mt-1 font-display text-2xl font-bold">Form Pemesanan</h1>
              <p className="mt-1 text-sm text-gray-600">
                {account ? `Anda masuk sebagai ${account.email}.` : `Akun penyewa untuk ${tenantName} dibuat otomatis dari data ini. Pemilik kos cukup memakai akunnya sendiri.`}
              </p>
            </div>

            <div className="space-y-8 p-6">
              {pending && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
                  {pending.paid ? "Booking Anda untuk kamar ini sedang menunggu verifikasi. " : "Anda punya booking kamar ini yang belum dibayar. "}
                  <Link href={pending.href} className="font-semibold underline">
                    {pending.paid ? "Lihat statusnya" : "Lanjutkan pembayaran"}
                  </Link>
                  {pending.paid ? "." : ", atau isi form ini untuk menggantinya."}
                </div>
              )}
              {errorMsg && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">
                  {errorMsg}
                </div>
              )}

              <fieldset>
                <legend className="mb-3 text-lg font-semibold text-gray-900">Data diri</legend>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="full_name" className={labelClass}>Nama Lengkap</label>
                    <input id="full_name" name="full_name" required minLength={2} maxLength={100} defaultValue={account?.name} autoComplete="name" className="field" />
                  </div>
                  <div>
                    <label htmlFor="phone" className={labelClass}>Nomor WhatsApp</label>
                    <input id="phone" type="tel" name="phone" required pattern="[0-9+\(\) \-]{8,20}" title="8 sampai 20 angka, boleh dengan +, spasi, kurung, atau strip" defaultValue={account?.phone} autoComplete="tel" className="field" />
                  </div>
                  {!account && (
                    <>
                      <div>
                        <label htmlFor="email" className={labelClass}>Alamat Email</label>
                        <input id="email" type="email" name="email" required autoComplete="email" className="field" />
                      </div>
                      <div>
                        <label htmlFor="password" className={labelClass}>Kata Sandi</label>
                        <input id="password" type="password" name="password" required minLength={6} autoComplete="new-password" className="field" />
                        <p className="mt-1 text-xs text-gray-600">Akun baru minimal 8 karakter. Sudah punya akun penyewa atau pemilik kos? Pakai email dan sandi yang sama.</p>
                      </div>
                    </>
                  )}
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-3 text-lg font-semibold text-gray-900">Detail sewa</legend>
                <p className={labelClass}>Jenis sewa</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {availablePeriods.map((option) => (
                    <label key={option.id} className={`${chipClass} flex-col`}>
                      <input
                        type="radio"
                        name="period"
                        value={option.id}
                        checked={selected === option.id}
                        onChange={() => {
                          setPeriod(option.id);
                          setCount((c) => Math.min(c, option.max));
                        }}
                        className="sr-only"
                      />
                      {option.label}
                      <span className="font-normal">{rupiah(periodPrice(room, option.id))}</span>
                    </label>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="count" className={labelClass}>Lama sewa</label>
                    <select id="count" name="count" value={count} onChange={(e) => setCount(Number(e.target.value))} className="field">
                      {Array.from({ length: info.max }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n} {info.unit}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="start_date" className={labelClass}>Tanggal Masuk</label>
                    <input id="start_date" type="date" name="start_date" required min={today()} className="field" />
                  </div>
                </div>
              </fieldset>

              <section aria-labelledby="detail-kamar">
                <h2 id="detail-kamar" className="mb-3 text-lg font-semibold text-gray-900">Detail kamar</h2>
                <dl className="divide-y divide-gray-100 rounded-lg border border-gray-200 px-4">
                  {details.map(([name, value]) => (
                    <div key={name} className="flex justify-between gap-4 py-2.5 text-sm">
                      <dt className="text-gray-600">{name}</dt>
                      <dd className="text-right font-medium text-gray-900">{value}</dd>
                    </div>
                  ))}
                  <div className="py-2.5 text-sm">
                    <dt className="text-gray-600">Fasilitas</dt>
                    <dd className="mt-2 flex flex-wrap gap-2">
                      {facilities.length ? (
                        facilities.map((facility) => (
                          <span key={facility} className="rounded-md bg-gray-100 px-2.5 py-1 text-gray-800">{facility}</span>
                        ))
                      ) : (
                        <span className="text-gray-900">-</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            <div className="flex justify-end border-t border-gray-200 bg-gray-50 p-6">
              <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full md:w-auto">
                {loading ? "Memproses..." : "Lanjut ke Pembayaran"}
              </button>
            </div>
          </form>
        </div>

        <aside className="md:col-span-1">
          <div className="card sticky top-6 p-6">
            <h2 className="mb-4 font-display text-lg font-bold text-gray-900">Ringkasan</h2>
            <div className="mb-5 flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/Icon-add-kos.png" alt="" className="size-16 shrink-0 object-contain" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-gray-900">{room.name}</p>
                <p className="mt-0.5 truncate text-xs text-gray-600">{tenantName}</p>
              </div>
            </div>

            <dl className="space-y-3 border-b border-gray-200 pb-4 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-gray-600">Harga per {info.unit}</dt>
                <dd className="font-medium text-gray-900">{rupiah(price)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-gray-600">Lama sewa</dt>
                <dd className="font-medium text-gray-900">{count} {info.unit}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-gray-600">Total sewa</dt>
                <dd className="font-medium text-gray-900">{rupiah(total)}</dd>
              </div>
            </dl>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="font-bold text-gray-900">Dibayar sekarang</span>
              <span className="font-display text-xl font-bold whitespace-nowrap text-primary">{rupiah(payNow)}</span>
            </div>
            <p className="mt-3 rounded-lg border border-primary-tint bg-primary-soft p-3 text-xs leading-relaxed text-gray-700">
              Di langkah berikutnya nominal ini ditambah kode unik (Rp 1 sampai 999) agar pembayaran Anda mudah dicocokkan.
              {payNow < total && ` Sisanya ditagih tiap ${info.unit}.`}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
