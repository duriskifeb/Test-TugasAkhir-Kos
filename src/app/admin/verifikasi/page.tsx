import { Ban, CheckCircle2, Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { VerifikasiTable } from "./VerifikasiTable";
import { VerificationNotice } from "./VerificationNotice";

const hasilPesan: Record<string, { text: string; tone: "ok" | "error" }> = {
  terverifikasi: { text: "Kos berhasil diverifikasi. Pemilik kini bisa memakai dashboard dan website kosnya.", tone: "ok" },
  dicabut: { text: "Akses kos berhasil dicabut. Kos tidak dapat diakses publik sampai diverifikasi kembali.", tone: "ok" },
  dikembalikan: { text: "Data kos dikembalikan kepada pemilik untuk melengkapi dokumen.", tone: "ok" },
  gagal: { text: "Perubahan status gagal disimpan. Pastikan Anda masuk sebagai admin, lalu coba lagi.", tone: "error" },
};

export default async function AdminVerifikasiPage({ searchParams }: { searchParams: Promise<{ hasil?: string }> }) {
  const { hasil } = await searchParams;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("tenants")
    .select(
      `
      id,
      name,
      subdomain,
      status,
      created_at,
      owner_id,
      profiles!tenants_owner_id_fkey (
        full_name,
        email,
        phone
      )
    `,
    )
    .order("created_at", { ascending: false });

  // Tampilkan kos yang menunggu verifikasi dan perlu perbaikan terlebih dahulu.
  const statusOrder = { UNVERIFIED: 0, NEEDS_REVISION: 1, REVOKED: 2, VERIFIED: 3 };
  const boardingHouses = (data ?? []).slice().sort((a, b) => {
    const aOrder = statusOrder[a.status as keyof typeof statusOrder] ?? 0;
    const bOrder = statusOrder[b.status as keyof typeof statusOrder] ?? 0;
    return aOrder - bOrder;
  });
  const verificationRows = boardingHouses.map((bh) => {
    const owner = Array.isArray(bh.profiles) ? bh.profiles[0] : bh.profiles;
    return {
      id: bh.id,
      name: bh.name,
      subdomain: bh.subdomain,
      status: bh.status,
      created_at: bh.created_at,
      owner: owner
        ? {
            full_name: owner.full_name,
            email: owner.email,
            phone: owner.phone,
          }
        : null,
    };
  });
  const pending = boardingHouses.filter((bh) => bh.status === "UNVERIFIED").length;
  const needsRevision = boardingHouses.filter((bh) => bh.status === "NEEDS_REVISION").length;
  const revoked = boardingHouses.filter((bh) => bh.status === "REVOKED").length;
  const notice = hasil ? hasilPesan[hasil] : undefined;
  const queueTone =
    pending > 0
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : needsRevision > 0
        ? "border-orange-200 bg-orange-50 text-orange-800"
        : revoked > 0
        ? "border-red-200 bg-red-50 text-red-800"
        : "border-green-200 bg-green-50 text-green-800";

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Validasi Pemilik Kos</h1>
          <p className="text-gray-500 mt-1">Periksa data kos yang didaftarkan pemilik, lalu verifikasi.</p>
        </div>
        <span
          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${queueTone}`}
        >
          {pending > 0 ? (
            <Clock className="size-4" />
          ) : needsRevision > 0 ? (
            <Clock className="size-4" />
          ) : revoked > 0 ? (
            <Ban className="size-4" />
          ) : (
            <CheckCircle2 className="size-4" />
          )}
          {pending > 0
            ? `${pending} menunggu verifikasi`
            : needsRevision > 0
              ? `${needsRevision} perlu perbaikan`
              : revoked > 0
                ? `${revoked} akses dicabut`
                : "Semua sudah diverifikasi"}
        </span>
      </div>

      {notice && <VerificationNotice notice={notice} />}

      {error && (
        <div className="p-4 bg-red-50 text-red-700 border border-red-200 rounded-lg">
          Error database: {error.message}
          <br />
          <span className="text-xs">
            (Ini berarti akun admin Anda tidak diizinkan membaca tabel tenants karena aturan Row Level Security di database).
          </span>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <VerifikasiTable rows={verificationRows} />
        </div>
      </div>
    </div>
  );
}
