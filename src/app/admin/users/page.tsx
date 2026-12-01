import { createClient } from "@/lib/supabase/server";
import { AdminUsersClient } from "./AdminUsersClient";
import { buildAccounts } from "./accounts";

export default async function AdminUsersPage() {
  const supabase = await createClient();
  // Semua profil dibaca supaya undangan bisa dicocokkan dengan akunnya, apa pun perannya.
  const [profiles, tenants, staffs] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, phone, is_suspended, role").order("created_at", { ascending: false }),
    supabase.from("tenants").select("id, name, owner_id"),
    supabase.from("tenant_staffs").select("id, email, name, phone, status, tenant_id"),
  ]);
  const error = profiles.error ?? tenants.error ?? staffs.error;

  if (error) {
    console.error("Error fetching users:", error);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 sm:p-8">
      <AdminUsersClient users={buildAccounts(profiles.data ?? [], tenants.data ?? [], staffs.data ?? [])} hasLoadError={Boolean(error)} />

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Gagal memuat data pengguna: {error.message}
        </div>
      )}
    </div>
  );
}
