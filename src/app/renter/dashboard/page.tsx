import Link from "next/link";
import { AlertTriangle, Bell, CheckCircle2, MessageCircle } from "lucide-react";
import { getRenterData } from "@/lib/renter-data";
import { bookingCode, isExpired, rentPeriod, rupiah, tanggal, waLink } from "@/lib/rent";

const toneClass = {
  bahaya: "border-red-200 bg-red-50 text-red-800",
  ingat: "border-amber-300 bg-amber-50 text-amber-900",
  info: "border-gray-200 bg-gray-50 text-gray-800",
};

export default async function RenterHomePage() {
  const { name, rentals, bookings, kos, notices } = await getRenterData();
  // Booking yang sudah disetujui tampil sebagai sewa; yang lain masih perlu dipantau.
  const openBookings = bookings.filter((b) => b.status !== "approved" && !isExpired(b));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-gray-900">Halo, {name.split(" ")[0]}</h1>
        <p className="mt-1 text-gray-600">Ringkasan sewa, tagihan, dan keluhan Anda.</p>
      </div>

      <section aria-labelledby="pengingat">
        <h2 id="pengingat" className="sr-only">Pengingat</h2>
        {notices.length === 0 ? (
          <p className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-800">
            <CheckCircle2 aria-hidden className="size-5 shrink-0" />
            Tidak ada tagihan yang perlu dibayar saat ini.
          </p>
        ) : (
          <ul className="space-y-3">
            {notices.map((notice) => (
              <li key={notice.id}>
                <Link href={notice.href} className={`flex items-start gap-3 rounded-xl border p-4 text-sm font-medium hover:brightness-95 ${toneClass[notice.tone]}`}>
                  {notice.tone === "bahaya" ? <AlertTriangle aria-hidden className="size-5 shrink-0" /> : <Bell aria-hidden className="size-5 shrink-0" />}
                  {notice.text}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sewa">
        <h2 id="sewa" className="mb-3 text-lg font-bold text-gray-900">Sewa saya</h2>
        {rentals.length === 0 ? (
          <p className="card p-6 text-sm text-gray-600">Belum ada sewa yang berjalan. Pesan kamar lewat halaman kos yang Anda pilih.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {rentals.map((rental) => {
              const place = kos.get(rental.tenant_id);
              const contact = waLink(place?.whatsapp, `Halo Admin ${place?.name}, saya ${name}, penghuni ${rental.room_name_snapshot}.`);
              const rows = [
                ["Kamar", rental.room_name_snapshot ?? "-"],
                ["Jenis sewa", rentPeriod(rental.rent_period)?.label ?? "-"],
                ["Mulai", tanggal(rental.check_in_date)],
                ["Selesai", rental.check_out_date ? tanggal(rental.check_out_date) : "-"],
              ];
              return (
                <li key={rental.id} className="card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-bold text-gray-900">{place?.name ?? "Kos"}</h3>
                    <span className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${rental.status === "active" ? "bg-primary-soft text-primary" : "bg-gray-100 text-gray-700"}`}>
                      {rental.status === "active" ? "Aktif" : "Selesai"}
                    </span>
                  </div>
                  <dl className="mt-3 divide-y divide-gray-100 text-sm">
                    {rows.map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-3 py-2">
                        <dt className="text-gray-600">{label}</dt>
                        <dd className="font-medium text-gray-900">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-3 text-sm font-semibold">
                    {place?.subdomain && (
                      <Link href={`/kos/${place.subdomain}`} className="text-primary hover:underline">Halaman kos</Link>
                    )}
                    {contact && (
                      <a href={contact} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-primary hover:underline">
                        <MessageCircle aria-hidden className="size-4" />
                        Hubungi pemilik
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {openBookings.length > 0 && (
        <section aria-labelledby="booking">
          <h2 id="booking" className="mb-3 text-lg font-bold text-gray-900">Booking</h2>
          <ul className="card divide-y divide-gray-100">
            {openBookings.map((booking) => {
              const place = kos.get(booking.boarding_house_id);
              const status = booking.status === "rejected" ? "Ditolak" : booking.proof_path ? "Menunggu verifikasi" : "Menunggu pembayaran";
              return (
                <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <div>
                    <p className="font-semibold text-gray-900">{booking.room_name_snapshot} · {place?.name}</p>
                    <p className="text-gray-600">
                      {bookingCode(booking.id)}
                      {booking.amount_payable ? ` · ${rupiah(Number(booking.amount_payable))}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${booking.status === "rejected" ? "bg-red-50 text-red-800" : "bg-brand-soft text-gray-900"}`}>{status}</span>
                    {place?.subdomain && booking.rent_period && (
                      <Link href={`/kos/${place.subdomain}/checkout/bayar?booking=${booking.id}`} className="font-semibold text-primary hover:underline">
                        Lihat
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
