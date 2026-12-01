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
          Nomor WhatsApp kos ini belum diisi, jadi calon penyewa belum bisa booking. Pemilik bisa mengisinya di{" "}
          <Link href="/dashboard/staff" className="font-semibold underline">
            Kelola Akun Staf
          </Link>{" "}
          (nomor pengelola),{" "}
          <Link href="/dashboard/website-builder" className="font-semibold underline">
            Website Builder, tab Kamar
          </Link>
          , atau{" "}
          <Link href="/dashboard/profile" className="font-semibold underline">
            Profil
          </Link>{" "}
          (nomor pemilik).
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
