"use client";

import { useState } from "react";
import { Banknote, CheckCircle, Clock, AlertCircle, Info } from "lucide-react";
import { rejectProof, verifyPayment } from "./actions";
import { billState } from "@/lib/rent";

export default function PaymentsClient({ initialPayments, renters, tenantId }: { initialPayments: any[], renters: any[], tenantId: string }) {
  const [payments, setPayments] = useState(initialPayments);
  const [isLoading, setIsLoading] = useState(false);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount);
  };

  const badge = "flex w-fit items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border";
  const getStatusBadge = (payment: Parameters<typeof billState>[0]) => {
    switch (billState(payment)) {
      case "lunas":
        return <span className={`${badge} bg-green-50 text-green-700 border-green-200`}><CheckCircle className="w-3 h-3" /> Lunas</span>;
      case "menunggu":
        return <span className={`${badge} bg-amber-50 text-amber-800 border-amber-200`}><Clock className="w-3 h-3" /> Menunggu Verifikasi</span>;
      case "terlambat":
        return <span className={`${badge} bg-red-50 text-red-700 border-red-200`}><AlertCircle className="w-3 h-3" /> Jatuh Tempo</span>;
      case "terjadwal":
        return <span className={`${badge} bg-gray-100 text-gray-700 border-gray-200`}><Clock className="w-3 h-3" /> Terjadwal</span>;
      default:
        return <span className={`${badge} bg-orange-50 text-orange-700 border-orange-200`}><Clock className="w-3 h-3" /> Belum Lunas</span>;
    }
  };

  const handleVerify = async (payment: { id: string; amount: number; proof_path?: string | null }) => {
    const question = payment.proof_path
      ? `Sudah mencocokkan ${formatCurrency(payment.amount)} di mutasi rekening atau e-wallet? Foto bukti saja bisa dipalsukan.`
      : "Verifikasi bahwa tagihan ini telah LUNAS?";
    if (!confirm(question)) return;
    const res = await verifyPayment(payment.id);
    if (res.success) {
      window.location.reload();
    } else {
      alert("Gagal memverifikasi: " + res.error);
    }
  };

  const handleReject = async (id: string) => {
    if (!confirm("Tolak bukti ini? Penyewa akan diminta mengunggah ulang.")) return;
    const res = await rejectProof(id);
    if (res.success) {
      window.location.reload();
    } else {
      alert("Gagal menolak bukti: " + res.error);
    }
  };

  const totalPaid = payments.filter(p => p.status === 'paid').reduce((acc, curr) => acc + curr.amount, 0);
  const totalUnpaid = payments.filter(p => p.status === 'unpaid' && billState(p) !== "terjadwal").reduce((acc, curr) => acc + curr.amount, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Kelola Tagihan & Pembayaran</h1>
          <p className="text-gray-500 mt-1">
            Tagihan sewa dibuat otomatis saat booking disetujui. Verifikasi pembayaran dari penghuni kos di sini.
          </p>
        </div>
        <a
          href="/dashboard/bookings"
          className="btn btn-primary"
        >
          Tinjau Booking
        </a>
      </div>

      {/* Info Banner: Alur Tagihan */}
      <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 flex items-start gap-3">
        <Info className="mt-0.5 size-5 shrink-0 text-primary" />
        <div className="text-sm text-indigo-800">
          <strong>Alur Tagihan Otomatis:</strong> Tagihan sewa akan otomatis terbuat saat Anda menyetujui (Approve) pengajuan booking dari calon penyewa. Anda hanya perlu memverifikasi status lunas setelah penyewa melakukan pembayaran.
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 bg-green-50 text-green-600 rounded-full flex items-center justify-center">
            <CheckCircle className="w-6 h-6" />
          </div>
          <div>
            <div className="text-sm text-gray-500 font-medium">Total Terbayar Lunas</div>
            <div className="text-xl font-bold text-gray-900">{formatCurrency(totalPaid)}</div>
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 bg-orange-50 text-orange-600 rounded-full flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <div className="text-sm text-gray-500 font-medium">Belum Dibayar (jatuh tempo ≤ 7 hari)</div>
            <div className="text-xl font-bold text-gray-900">{formatCurrency(totalUnpaid)}</div>
          </div>
        </div>
      </div>

      {/* Tabel Tagihan */}
      {payments.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12 flex flex-col items-center justify-center text-center mt-6">
          <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mb-4">
            <Banknote className="w-8 h-8 text-blue-600" />
          </div>
          <h3 className="text-lg font-bold text-gray-900 mb-2">Belum Ada Tagihan</h3>
          <p className="text-gray-500 max-w-md">
            Tagihan akan muncul otomatis setelah pengajuan booking dari calon penyewa disetujui. Tinjau pengajuan booking terlebih dahulu.
          </p>
          <a href="/dashboard/bookings" className="btn btn-primary mt-4">
            Tinjau Booking
          </a>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden mt-6">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500 font-bold">
                <th className="p-4">Tanggal Tempo</th>
                <th className="p-4">Penghuni / Kamar</th>
                <th className="p-4">Nominal</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50/50 transition-colors">
                  <td className="p-4 text-sm text-gray-600 font-medium">
                    {new Date(p.due_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </td>
                  <td className="p-4">
                    <div className="font-bold text-gray-900">{p.renter_name_snapshot}</div>
                    <div className="text-xs text-gray-500">{p.room_name_snapshot || "Tanpa kamar"}</div>
                  </td>
                  <td className="p-4 font-bold text-gray-900">
                    {formatCurrency(p.amount)}
                  </td>
                  <td className="p-4">
                    {getStatusBadge(p)}
                    {p.proof_url && (
                      <a href={p.proof_url} target="_blank" rel="noopener noreferrer" className="mt-1 block text-xs font-semibold text-primary hover:underline">
                        Lihat bukti
                      </a>
                    )}
                    {p.status === 'paid' && p.paid_at && (
                      <div className="text-[10px] text-gray-500 mt-1">
                        Tgl bayar: {new Date(p.paid_at).toLocaleDateString('id-ID')}
                      </div>
                    )}
                  </td>
                  <td className="p-4 text-right">
                    {p.status === 'unpaid' ? (
                      <div className="flex flex-wrap justify-end gap-2">
                        {p.proof_path && (
                          <button
                            onClick={() => handleReject(p.id)}
                            className="text-xs bg-red-50 text-red-700 border border-red-200 font-bold rounded-lg px-3 py-1.5 hover:bg-red-100 transition-colors"
                          >
                            Tolak Bukti
                          </button>
                        )}
                        <button
                          onClick={() => handleVerify(p)}
                          className="text-xs bg-green-50 text-green-700 border border-green-200 font-bold rounded-lg px-3 py-1.5 hover:bg-green-100 transition-colors"
                        >
                          Verifikasi Lunas
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-gray-500 font-medium">Selesai</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
