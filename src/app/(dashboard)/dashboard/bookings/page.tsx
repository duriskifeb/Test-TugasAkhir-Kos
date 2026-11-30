import { BookingsClient } from "./BookingsClient";
import { getBookings } from "./actions";
import Link from "next/link";

export const metadata = {
  title: "Pengajuan Booking",
};

export default async function BookingsPage() {
  const { data, error, hasWhatsapp } = await getBookings();

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Pengajuan Pemesanan</h1>
          <p className="text-gray-500 mt-2 text-base">Tinjau pengajuan sewa kamar dari calon penghuni melalui website publik.</p>
        </div>
      </div>

      {hasWhatsapp === false && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Nomor WhatsApp kos belum diisi, jadi penyewa tidak bisa bertanya rekening atau konfirmasi pembayaran.{" "}
          <Link href="/dashboard/website-builder" className="font-semibold underline">
            Isi di Website Builder, tab Kamar
          </Link>
          .
        </div>
      )}

      {error ? (
        <div className="p-4 bg-red-50 text-red-600 rounded-xl border border-red-100 font-medium">
          Error memuat data pengajuan: {error}
        </div>
      ) : (
        <BookingsClient initialData={data || []} />
      )}
    </div>
  );
}
