import { MessageCircle } from "lucide-react";
import { RenterPage } from "@/components/renter/RenterPage";
import { getRenterData } from "@/lib/renter-data";
import { billState, rupiah, tanggal, waLink, type BillState } from "@/lib/rent";
import { PaymentStep } from "@/app/kos/[subdomain]/checkout/bayar/PaymentStep";
import { submitBillProof } from "../../actions";

const label: Record<BillState, { text: string; tone: string }> = {
  lunas: { text: "Lunas", tone: "bg-green-50 text-green-800" },
  menunggu: { text: "Menunggu verifikasi", tone: "bg-brand-soft text-gray-900" },
  terlambat: { text: "Lewat jatuh tempo", tone: "bg-red-50 text-red-800" },
  "jatuh-tempo": { text: "Saatnya dibayar", tone: "bg-amber-100 text-amber-900" },
  terjadwal: { text: "Terjadwal", tone: "bg-gray-100 text-gray-700" },
};

const billCode = (id: string) => `TG-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;

export default async function RenterBillsPage() {
  const { user, name, rentals, payments, kos } = await getRenterData();

  return (
    <RenterPage title="Tagihan" subtitle="Tagihan muncul 7 hari sebelum jatuh tempo.">
      {rentals.length === 0 && <p className="text-sm text-gray-600">Belum ada tagihan.</p>}

      {rentals.map((rental) => {
        const place = kos.get(rental.tenant_id);
        const mine = payments.filter((p) => p.renter_id === rental.id);
        // Yang belum saatnya tidak ditampilkan sebagai tagihan, cukup diberitahukan tanggal berikutnya.
        const shown = mine.filter((p) => billState(p) !== "terjadwal");
        const next = mine.find((p) => billState(p) === "terjadwal");
        return (
          <section key={rental.id} aria-label={`Tagihan ${place?.name} ${rental.room_name_snapshot}`}>
            <h2 className="mb-4 font-display text-xl font-bold tracking-tight text-gray-900">
              {rental.room_name_snapshot} · {place?.name}
            </h2>
            {shown.length === 0 && <p className="text-sm text-gray-600">Belum ada tagihan yang perlu dibayar.</p>}
            <ul className="divide-y divide-gray-200 border-y border-gray-200 empty:hidden">
              {shown
                .slice()
                .sort((a, b) => Number(a.status === "paid") - Number(b.status === "paid"))
                .map((bill) => {
                  const state = billState(bill);
                  const amount = Number(bill.amount);
                  const intro = `Halo Admin ${place?.name}, saya ${name}.`;
                  const about = `tagihan sewa ${rental.room_name_snapshot} jatuh tempo ${tanggal(bill.due_date)} (kode ${billCode(bill.id)})`;
                  const confirm = waLink(
                    place?.whatsapp,
                    [`${intro} Saya sudah transfer ${about}.`, `Jumlah transfer: ${rupiah(amount)}`, "Bukti sudah saya unggah. Mohon dicek dan disetujui, terima kasih."].join("\n"),
                  );
                  return (
                    <li key={bill.id} className="py-6" data-bill-state={state}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-mono text-lg font-bold text-gray-900">{rupiah(amount)}</p>
                          <p className="text-sm text-gray-600">
                            Jatuh tempo {tanggal(bill.due_date)}
                            {bill.paid_at ? ` · dibayar ${tanggal(bill.paid_at)}` : ""}
                          </p>
                        </div>
                        <span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${label[state].tone}`}>{label[state].text}</span>
                      </div>

                      {bill.proof_rejected_at && !bill.proof_path && bill.status !== "paid" && (
                        <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                          Bukti sebelumnya ditolak. Periksa nominal transfernya, lalu unggah ulang.
                        </p>
                      )}

                      {state === "menunggu" && confirm && (
                        <a href={confirm} target="_blank" rel="noopener noreferrer" className="btn btn-secondary mt-4">
                          <MessageCircle aria-hidden className="size-4" />
                          Konfirmasi via WhatsApp
                        </a>
                      )}

                      {(state === "terlambat" || state === "jatuh-tempo") && (
                        <details className="mt-4">
                          <summary className="btn btn-primary cursor-pointer list-none [&::-webkit-details-marker]:hidden">Bayar tagihan ini</summary>
                          <div className="mt-6 max-w-md">
                            <PaymentStep
                              numbered
                              id={bill.id}
                              userId={user.id}
                              amount={amount}
                              askLink={waLink(place?.whatsapp, `${intro} Saya mau membayar ${about} sebesar ${rupiah(amount)}. Mohon info rekening atau e-wallet tujuan. Terima kasih.`)}
                              submit={submitBillProof}
                            />
                          </div>
                        </details>
                      )}
                    </li>
                  );
                })}
            </ul>
            {next && (
              <p className="mt-3 text-sm text-gray-600">
                Tagihan berikutnya {rupiah(Number(next.amount))}, jatuh tempo {tanggal(next.due_date)}.
              </p>
            )}
          </section>
        );
      })}
    </RenterPage>
  );
}
