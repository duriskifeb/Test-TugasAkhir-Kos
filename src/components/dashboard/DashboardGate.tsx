"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { RevisionCtaLink } from "./RevisionCtaLink";

type GateTenant = {
  id: string;
  status: string | null;
  name: string;
  subdomain: string | null;
};

const REVISION_ROUTE = /^\/dashboard\/houses\/([0-9a-f-]+)\/revision\/?$/i;
const PROFILE_ROUTE = /^\/dashboard\/profile\/?$/i;

/**
 * Layout induk tidak di-render ulang saat client-side navigation, sehingga nilai
 * pathname dari `headers()` menjadi stale (next docs: file-conventions/layout.md:240).
 * Karena itu keputusan kunci dashboard dibaca dari `usePathname()` di Client Component
 * yang ikut re-render saat rute berubah.
 */
export function DashboardGate({
  children,
  role,
  boardingHouse,
  allTenants,
  isRevoked = false,
}: {
  children: ReactNode;
  role: string;
  boardingHouse: GateTenant | null;
  allTenants: GateTenant[];
  isRevoked?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const revisionRoute = pathname.match(REVISION_ROUTE);
  const canOpenRevision = Boolean(
    role === "owner" &&
      revisionRoute &&
      allTenants.some(
        (tenant) => tenant.id === revisionRoute[1] && tenant.status === "NEEDS_REVISION",
      ),
  );
  // Profil adalah data akun, bukan fitur kos — tetap bisa dibuka walau kos
  // belum terverifikasi atau akses kos dicabut.
  const canOpenProfile = PROFILE_ROUTE.test(pathname);
  const isDashboardLocked = Boolean(
    !canOpenProfile && (isRevoked || (boardingHouse && boardingHouse.status !== "VERIFIED" && !canOpenRevision)),
  );
  const waitingForAdmin = allTenants.some((tenant) => tenant.status !== "VERIFIED");
  const revokedTenant = allTenants.find((tenant) => tenant.status === "REVOKED");

  // Data tenant di layout bisa stale karena layout tidak ikut di-fetch saat client navigation.
  // Saat admin mengubah status dari tab/sesi lain, segarkan saat tab owner aktif kembali.
  useEffect(() => {
    if (!waitingForAdmin) return;
    const refresh = () => router.refresh();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [waitingForAdmin, router]);

  return (
    <main
      className={`min-h-0 flex-1 overflow-x-hidden pb-10 ${canOpenRevision ? "md:min-h-dvh md:flex-none" : ""}`}
    >
      {/* Kos non-verified hanya dapat membuka formulir revisinya; fitur dashboard tetap terkunci. */}
      {isDashboardLocked && (isRevoked || boardingHouse) ? (
        <div className="flex h-full flex-col items-center justify-center p-8 text-center">
          <span className="tile tile-pending mb-6 flex !aspect-square w-20 items-center justify-center">
            <Lock className="relative z-10 size-7 text-primary" />
          </span>
          <h2 className="mb-2 font-display text-2xl font-bold text-gray-900">
            {isRevoked
              ? "Akses Kos Dicabut"
              : boardingHouse?.status === "NEEDS_REVISION"
                ? "Dokumen Perlu Dilengkapi"
                : "Menunggu Konfirmasi Admin"}
          </h2>
          <p className="mb-6 max-w-md text-gray-600">
            {isRevoked
              ? `Akses kos "${revokedTenant?.name ?? "Anda"}" telah dicabut oleh Admin. Hubungi Admin untuk informasi lebih lanjut dan pemulihan akses.`
              : boardingHouse?.status === "NEEDS_REVISION"
                ? "Harap lengkapi dokumen Anda sesuai ketentuan!"
                : `Data kos "${boardingHouse?.name}" sudah tersimpan dan sedang menunggu konfirmasi Admin. Dashboard, Website Builder, dan data kos ini bisa dipakai setelah Admin mengonfirmasi.`}
          </p>
          {!isRevoked && boardingHouse?.status === "NEEDS_REVISION" && (
            <RevisionCtaLink
              href={`/dashboard/houses/${boardingHouse.id}/revision`}
              className="btn btn-primary"
            />
          )}
          {!isRevoked && allTenants.length > 1 && (
            <p className="text-sm text-gray-500">
              Gunakan menu cabang di bagian atas untuk beralih ke cabang kos Anda yang sudah diverifikasi.
            </p>
          )}
        </div>
      ) : (
        children
      )}
    </main>
  );
}
