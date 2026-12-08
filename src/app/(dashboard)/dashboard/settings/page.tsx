import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getAssignedStaffTenantId } from "@/lib/staff";
import { SettingsForm } from "./SettingsForm";

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  // Sama dengan layout/dasbor: pemilik dengan undangan aktif tetap diperlakukan
  // sebagai pemilik bila ia memang punya kos sendiri.
  const staffTenantId = await getAssignedStaffTenantId(supabase, user, profile?.role);
  const role = profile?.role === "staff" || staffTenantId ? "staff" : profile?.role || "owner";

  let tenant = null;

  if (role === "staff") {
    if (staffTenantId) {
      const { data: staffTenant } = await supabase
        .from("tenants")
        .select("*")
        .eq("id", staffTenantId)
        .maybeSingle();
      tenant = staffTenant;
    }
  } else {
    // Owner bisa punya lebih dari satu kos: pakai kos aktif dari cookie header,
    // lalu fallback ke kos pertama (created_at paling awal) agar deterministik.
    const { data: tenants } = await supabase
      .from("tenants")
      .select("*")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: true });

    if (tenants && tenants.length > 0) {
      const cookieStore = await cookies();
      const savedTenantId = cookieStore.get("active_tenant_id")?.value;
      tenant = (savedTenantId ? tenants.find((t) => t.id === savedTenantId) : null) ?? tenants[0];
    }
  }

  if (!tenant) {
    // Redirect hanya bila owner benar-benar tidak punya tenant.
    redirect("/dashboard");
  }

  return (
    <div className="p-6 sm:p-8 max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Pengaturan Profil Kos</h1>
        <p className="text-gray-500 mt-1">Perbarui informasi utama kos Anda yang akan ditampilkan di website pencarian.</p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sm:p-8">
        <SettingsForm tenant={tenant} />
      </div>
    </div>
  );
}
