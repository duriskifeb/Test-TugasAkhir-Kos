import type { Metadata } from "next";
import { RenterShell } from "@/components/renter/RenterShell";
import { WaitingApproval } from "@/components/renter/WaitingApproval";
import { getRenterData } from "@/lib/renter-data";

export const metadata: Metadata = {
  title: "Dashboard Penyewa",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function RenterLayout({ children }: { children: React.ReactNode }) {
  const { user, name, isOwner, notices, schedule, ready, rentals, bookings, kos } = await getRenterData();
  // Dashboard baru terbuka setelah ada booking yang disetujui (tercatat sebagai sewa).
  const locked = ready && rentals.length === 0;
  const billCount = notices.filter((n) => n.href === "/renter/dashboard/tagihan" && n.tone !== "info").length;

  return (
    <RenterShell
      name={name}
      email={user.email ?? ""}
      isOwner={isOwner}
      billCount={billCount}
      notices={notices}
      schedule={schedule}
      locked={locked}
    >
      {!ready && (
        <div role="alert" className="mx-auto mt-6 max-w-3xl rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Dashboard penyewa belum aktif: migrasi database terbaru belum dijalankan.
        </div>
      )}
      {locked ? (
        <div className="px-5 pt-12">
          <WaitingApproval bookings={bookings} kos={kos} />
        </div>
      ) : (
        children
      )}
    </RenterShell>
  );
}
