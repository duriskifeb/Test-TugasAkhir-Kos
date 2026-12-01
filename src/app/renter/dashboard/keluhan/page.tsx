import { RenterPage } from "@/components/renter/RenterPage";
import { getRenterData } from "@/lib/renter-data";
import { complaintStatus, tanggal } from "@/lib/rent";
import { ComplaintForm } from "./ComplaintForm";

const statusTone: Record<string, string> = {
  in_progress: "bg-brand-soft text-gray-900",
  resolved: "bg-green-50 text-green-800",
};

export default async function RenterComplaintsPage() {
  const { rentals, complaints, kos } = await getRenterData();
  const rooms = rentals
    .filter((r) => r.status === "active")
    .map((r) => ({ id: r.id, label: `${r.room_name_snapshot} · ${kos.get(r.tenant_id)?.name}` }));

  return (
    <RenterPage title="Keluhan" subtitle="Laporkan kerusakan atau masalah kamar, lalu pantau penanganannya.">
      <section aria-labelledby="lapor">
        <h2 id="lapor" className="mb-4 font-display text-xl font-bold tracking-tight text-gray-900">Kirim keluhan</h2>
        {rooms.length > 0 ? (
          <ComplaintForm rooms={rooms} />
        ) : (
          <p className="text-sm text-gray-600">Keluhan bisa dikirim setelah booking Anda diterima dan Anda menempati kamar.</p>
        )}
      </section>

      <section aria-labelledby="riwayat">
        <h2 id="riwayat" className="font-display text-xl font-bold tracking-tight text-gray-900">Keluhan saya</h2>
        <p className="mt-1 mb-4 text-sm text-gray-600">Statusnya berjalan dari Dilaporkan, Diproses, lalu Selesai.</p>
        {complaints.length === 0 ? (
          <p className="text-sm text-gray-600">Belum ada keluhan.</p>
        ) : (
          <ul className="divide-y divide-gray-200 border-y border-gray-200">
            {complaints.map((complaint) => (
              <li key={complaint.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-semibold text-gray-900">{complaint.title}</h3>
                  <span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${statusTone[complaint.status] ?? "bg-gray-100 text-gray-800"}`}>
                    {complaintStatus[complaint.status] ?? complaint.status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-700">{complaint.description}</p>
                <p className="mt-1 text-xs text-gray-600">
                  {complaint.room_name_snapshot ?? "-"} · {tanggal(complaint.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </RenterPage>
  );
}
