"use client";

import { useState } from "react";
import { CheckCircle2, XCircle, Clock, CalendarDays, User, Phone, FileText } from "lucide-react";
import { updateBookingStatus } from "./actions";
import { bookingCode, rentPeriod, rupiah } from "@/lib/rent";
import { useRouter } from "next/navigation";

export function BookingsClient({ initialData }: { initialData: any[] }) {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  // Booking yang nominalnya sudah dicocokkan pemilik di mutasi; baru boleh diterima.
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null);
  const router = useRouter();

  const handleUpdateStatus = async (id: string, status: "approved" | "rejected") => {
    setLoadingId(id);
    const formData = new FormData();
    formData.append("id", id);
    formData.append("status", status);
    
    setFailed(null);
    const result = await updateBookingStatus(formData);
    if (result?.error) setFailed({ id, message: result.error });
    setLoadingId(null);
    router.refresh();
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-green-50 text-green-700 border border-green-200"><CheckCircle2 className="w-3.5 h-3.5" /> Disetujui</span>;
      case "rejected":
        return <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-700 border border-red-200"><XCircle className="w-3.5 h-3.5" /> Ditolak</span>;
      default:
        return <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200"><Clock className="w-3.5 h-3.5" /> Menunggu Review</span>;
    }
  };

  if (!initialData || initialData.length === 0) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
        <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
          <CalendarDays className="w-8 h-8 text-gray-500" />
        </div>
        <h3 className="text-lg font-bold text-gray-900 mb-1">Belum ada pengajuan pemesanan</h3>
        <p className="text-gray-500 max-w-sm mx-auto">Pengajuan dari website publik akan muncul di sini untuk Anda tinjau.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {initialData.map((booking) => (
        <div key={booking.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col transition-all hover:shadow-md">
          <div className="p-5 border-b border-gray-50">
            <div className="flex justify-between items-start mb-4">
              {booking.status === "pending" && booking.rent_period ? (
                <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  booking.proof_path ? "bg-amber-50 text-amber-800 border-amber-200" : "bg-gray-100 text-gray-700 border-gray-200"
                }`}>
                  <Clock className="w-3.5 h-3.5" />
                  {booking.proof_path ? "Menunggu verifikasi" : "Menunggu pembayaran"}
                </span>
              ) : (
                getStatusBadge(booking.status)
              )}
              <span className="text-xs text-gray-500 font-medium">
                {new Date(booking.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
              </span>
            </div>
            
            <h3 className="text-lg font-bold text-gray-900 line-clamp-1">{booking.renter_name}</h3>
            <div className="flex items-center gap-2 text-sm text-gray-500 mt-2">
              <Phone className="w-4 h-4" />
              <a href={`https://wa.me/${booking.renter_phone.replace(/\D/g, '')}`} target="_blank" className="hover:text-indigo-600 hover:underline">
                {booking.renter_phone}
              </a>
            </div>
          </div>
          
          <div className="p-5 flex-1 bg-gray-50/50 space-y-4">
            <div>
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Kamar Pilihan</span>
              <p className="text-sm font-medium text-gray-900">{booking.room_name_snapshot}</p>
            </div>
            
            <div>
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Rencana Check-in</span>
              <p className="text-sm font-medium text-gray-900 flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-indigo-500" />
                {new Date(booking.planned_check_in).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>

            {booking.rent_period && (
              <div className="space-y-3">
                <div className="rounded-xl border border-gray-200 bg-white p-3 text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-600">Sewa</span>
                    <span className="font-medium text-gray-900">
                      {rentPeriod(booking.rent_period)?.label}, {booking.rent_count} {rentPeriod(booking.rent_period)?.unit}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between gap-3">
                    <span className="text-gray-600">Total sewa</span>
                    <span className="font-medium text-gray-900">{rupiah(Number(booking.total_price))}</span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-gray-100 pt-2">
                    <span className="font-semibold text-gray-900">Harus ditransfer</span>
                    <span className="font-mono text-lg font-bold text-primary">{rupiah(Number(booking.amount_payable))}</span>
                  </div>
                  <p className="mt-1 text-right text-xs text-gray-600">Kode booking {bookingCode(booking.id)}</p>
                </div>
                {booking.proof_url ? (
                  <a href={booking.proof_url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-gray-200 bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={booking.proof_url} alt={`Bukti pembayaran ${booking.renter_name}`} className="h-40 w-full bg-gray-100 object-contain" />
                    <span className="block px-3 py-2 text-xs font-semibold text-primary">Buka bukti ukuran penuh</span>
                  </a>
                ) : (
                  <p className="text-sm text-gray-600">{booking.proof_path ? "Bukti tidak bisa dimuat." : "Belum ada bukti pembayaran."}</p>
                )}
              </div>
            )}

            {booking.additional_notes && (
              <div>
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Catatan</span>
                <p className="text-sm text-gray-600 italic bg-white p-3 rounded-xl border border-gray-100">
                  "{booking.additional_notes}"
                </p>
              </div>
            )}
          </div>

          {booking.status === 'pending' && (
            <div className="p-5 border-t border-gray-50 bg-white grid grid-cols-2 gap-3">
              {booking.rent_period && booking.proof_path && (
                <label className="col-span-2 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={!!checked[booking.id]}
                    onChange={(e) => setChecked((c) => ({ ...c, [booking.id]: e.target.checked }))}
                  />
                  <span>
                    Saya sudah mencocokkan <strong>{rupiah(Number(booking.amount_payable))}</strong> di mutasi rekening atau e-wallet.
                    Foto bukti saja bisa dipalsukan.
                  </span>
                </label>
              )}
              {failed?.id === booking.id && (
                <p role="alert" className="col-span-2 text-sm font-medium text-red-700">{failed?.message}</p>
              )}
              <button 
                onClick={() => handleUpdateStatus(booking.id, 'rejected')}
                disabled={loadingId === booking.id}
                className="py-2.5 px-4 rounded-xl text-sm font-bold border-2 border-red-100 text-red-600 hover:bg-red-50 hover:border-red-200 transition-colors disabled:opacity-50"
              >
                Tolak
              </button>
              <button 
                onClick={() => handleUpdateStatus(booking.id, 'approved')}
                disabled={loadingId === booking.id || (!!booking.rent_period && (!booking.proof_path || !checked[booking.id]))}
                className="btn btn-primary"
              >
                Terima
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
