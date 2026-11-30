import type { Metadata } from "next";
import { RenterShell } from "@/components/renter/RenterShell";
import { getRenterData } from "@/lib/renter-data";

export const metadata: Metadata = { title: "Dashboard Penyewa" };
export const dynamic = "force-dynamic";

export default async function RenterLayout({ children }: { children: React.ReactNode }) {
  const { name, notices, ready } = await getRenterData();

  return (
    <RenterShell name={name} notices={notices}>
      {!ready && (
        <div role="alert" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Dashboard penyewa belum aktif: migrasi database terbaru belum dijalankan.
        </div>
      )}
      {children}
    </RenterShell>
  );
}
