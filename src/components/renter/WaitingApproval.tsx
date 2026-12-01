import Link from "next/link";
import { Clock, MessageCircle } from "lucide-react";
import type { getRenterData } from "@/lib/renter-data";
import { bookingCode, bookingConfirmText, isExpired, rupiah, waLink } from "@/lib/rent";

type Data = Awaited<ReturnType<typeof getRenterData>>;

/** Pengganti dashboard selama belum ada booking yang disetujui. */
export function WaitingApproval({ bookings, kos }: Pick<Data, "bookings" | "kos">) {
  const sent = bookings.some((b) => b.status === "pending" && b.proof_path);

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="text-center">
        <Clock aria-hidden className="mx-auto size-10 text-primary" />
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-gray-900">
          {sent ? "Menunggu persetujuan" : "Dashboard belum terbuka"}
        </h1>
        <p className="mt-2 text-gray-600">Dashboard terbuka setelah pengelola kos menyetujui booking Anda.</p>
      </div>

      {bookings.length === 0 ? (
        <p className="card p-5 text-center text-sm text-gray-600">Anda belum punya booking. Pesan kamar lewat halaman kos yang Anda pilih.</p>
      ) : (
        <ul className="space-y-3">
          {bookings.map((booking) => {
            const place = kos.get(booking.boarding_house_id);
            const expired = isExpired(booking);
            const open = booking.status === "pending" && !expired;
            const status =
              booking.status === "rejected" ? "Ditolak"
              : booking.status === "approved" ? "Disetujui"
              : expired ? "Kedaluwarsa"
              : booking.proof_path ? "Menunggu persetujuan"
              : "Bukti belum diunggah";
            const confirm = open && booking.proof_path ? waLink(place?.whatsapp, bookingConfirmText(place?.name, booking)) : null;
            const page = booking.rent_period && place?.subdomain ? `/kos/${place.subdomain}/checkout/bayar?booking=${booking.id}` : null;

            return (
              <li key={booking.id} className="card p-5 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-gray-900">{booking.room_name_snapshot} · {place?.name}</p>
                    <p className="text-gray-600">
                      {bookingCode(booking.id)}
                      {booking.amount_payable ? ` · ${rupiah(Number(booking.amount_payable))}` : ""}
                    </p>
                  </div>
                  <span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${booking.status === "rejected" ? "bg-red-50 text-red-800" : "bg-brand-soft text-gray-900"}`}>
                    {status}
                  </span>
                </div>
                {confirm && (
                  <a href={confirm} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-4 w-full">
                    <MessageCircle aria-hidden className="size-4" />
                    Konfirmasi via WhatsApp
                  </a>
                )}
                {open && page && (
                  <Link href={page} className={`mt-3 w-full ${booking.proof_path ? "btn btn-secondary" : "btn btn-primary"}`}>
                    {booking.proof_path ? "Lihat booking" : "Lanjutkan pembayaran"}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Muat ulang penuh supaya persetujuan terbaru terbaca. */}
      <a href="/renter/dashboard" className="btn btn-secondary w-full">Periksa lagi</a>
    </div>
  );
}
