import { createClient } from "@/lib/supabase/server";
import { AdminUsersTable } from "./AdminUsersTable";

export default async function AdminUsersPage() {
  const supabase = await createClient();
  const { data: users, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, is_suspended")
    .eq("role", "owner")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching users:", error);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 sm:p-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Manajemen Pengguna</h1>
        <p className="mt-1 text-gray-500">
          Kelola akun Pemilik Kos, tangguhkan (suspend) jika ada pelanggaran.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Gagal memuat data pengguna: {error.message}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <AdminUsersTable users={users ?? []} hasLoadError={Boolean(error)} />
        </div>
      </div>
    </div>
  );
}
