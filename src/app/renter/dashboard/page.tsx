import Link from "next/link";
import { AlertTriangle, MessageCircle } from "lucide-react";
import { RenterPage } from "@/components/renter/RenterPage";
import { getRenterData } from "@/lib/renter-data";
import { billState, bookingCode, isExpired, rentPeriod, rupiah, tanggal, waLink } from "@/lib/rent";

const dot = { bahaya: "bg-red-600", ingat: "bg-amber-500", info: "bg-gray-400" };
const badge = "shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold";
const heading = "font-display text-xl font-bold tracking-tight text-gray-900";

export default async function RenterHomePage() {
  const { name, rentals, bookings, payments, kos, notices } = await getRenterData();
  // Booking yang sudah disetujui tampil sebagai sewa; yang lain masih perlu dipantau.
  const openBookings = bookings.filter((b) => b.status !== "approved" && !isExpired(b));
  const active = rentals.filter((r) => r.status === "active");

  // Di pita atas hanya satu hal: yang paling mendesak. Pengingat lainnya di bawahnya.
  const urgent = notices.find((n) => n.tone !== "info");
  const others = notices.filter((n) => n !== urgent);
  const checking = payments.some((p) => billState(p) === "menunggu");
  const next = payments.find((p) => billState(p) === "terjadwal");
  const message = urgent
    ? urgent.text
    : checking
      ? "Pembayaran Anda sedang diperiksa pengelola."
      : `Tidak ada tagihan yang perlu dibayar saat ini.${next ? ` Tagihan berikutnya jatuh tempo ${tanggal(next.due_date)}.` : ""}`;
  const action = urgent
    ? { href: urgent.href, text: urgent.href.endsWith("/tagihan") ? "Bayar sekarang" : "Lanjutkan" }
    : checking
      ? { href: "/renter/dashboard/tagihan", text: "Lihat tagihan" }
      : null;

  return (
    <RenterPage
      title={`Halo, ${name.split(" ")[0]}`}
      subtitle={
        active.length === 1
          ? `${active[0].room_name_snapshot} · ${kos.get(active[0].tenant_id)?.name}`
          : active.length > 1
            ? `Anda menyewa ${active.length} kamar.`
            : "Ringkasan sewa Anda."
      }
      banner={
        <div className="mt-7 flex flex-col gap-4 border-t border-white/30 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-lg font-semibold text-white">
            {urgent?.tone === "bahaya" && <AlertTriangle aria-hidden className="mt-1 size-5 shrink-0" />}
            {message}
          </p>
          {action && (
            <Link href={action.href} className="btn btn-secondary btn-lg shrink-0">
              {action.text}
            </Link>
          )}
        </div>
      }
    >
      {others.length > 0 && (
        <section aria-labelledby="pengingat">
          <h2 id="pengingat" className="sr-only">Pengingat lain</h2>
          <ul className="divide-y divide-gray-200 border-y border-gray-200">
            {others.map((notice) => (
              <li key={notice.id}>
                <Link href={notice.href} className="flex items-start gap-3 py-3 text-sm text-gray-800 hover:text-primary">
                  <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${dot[notice.tone]}`} />
                  {notice.text}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="sewa">
        <h2 id="sewa" className={heading}>Kamar saya</h2>
        {rentals.length === 0 ? (
          <p className="mt-3 text-sm text-gray-600">Belum ada sewa yang berjalan. Pesan kamar lewat halaman kos yang Anda pilih.</p>
        ) : (
          <ul className="mt-4 divide-y divide-gray-200 border-y border-gray-200">
            {rentals.map((rental) => {
              const place = kos.get(rental.tenant_id);
              const contact = waLink(place?.whatsapp, `Halo Admin ${place?.name}, saya ${name}, penghuni ${rental.room_name_snapshot}.`);
              const rows = [
                ["Jenis sewa", rentPeriod(rental.rent_period)?.label ?? "-"],
                ["Mulai", tanggal(rental.check_in_date)],
                ["Selesai", rental.check_out_date ? tanggal(rental.check_out_date) : "-"],
              ];
              return (
                <li key={rental.id} className="py-6">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-bold text-gray-900">
                      {rental.room_name_snapshot ?? "Kamar"} · {place?.name ?? "Kos"}
                    </h3>
                    <span className={`${badge} ${rental.status === "active" ? "bg-primary-soft text-primary" : "bg-gray-100 text-gray-700"}`}>
                      {rental.status === "active" ? "Aktif" : "Selesai"}
                    </span>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
                    {rows.map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-gray-600">{label}</dt>
                        <dd className="mt-0.5 font-semibold text-gray-900">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm font-semibold">
                    {contact && (
                      <a href={contact} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                        <MessageCircle aria-hidden className="size-4" />
                        Hubungi pengelola
                      </a>
                    )}
                    {place?.subdomain && (
                      <Link href={`/kos/${place.subdomain}`} className="text-primary hover:underline">Halaman kos</Link>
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
          <h2 id="booking" className={heading}>Booking</h2>
          <ul className="mt-4 divide-y divide-gray-200 border-y border-gray-200">
            {openBookings.map((booking) => {
              const place = kos.get(booking.boarding_house_id);
              const status = booking.status === "rejected" ? "Ditolak" : booking.proof_path ? "Menunggu persetujuan" : "Menunggu pembayaran";
              return (
                <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
                  <div>
                    <p className="font-semibold text-gray-900">{booking.room_name_snapshot} · {place?.name}</p>
                    <p className="text-gray-600">
                      {bookingCode(booking.id)}
                      {booking.amount_payable ? ` · ${rupiah(Number(booking.amount_payable))}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`${badge} ${booking.status === "rejected" ? "bg-red-50 text-red-800" : "bg-brand-soft text-gray-900"}`}>{status}</span>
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
    </RenterPage>
  );
}
