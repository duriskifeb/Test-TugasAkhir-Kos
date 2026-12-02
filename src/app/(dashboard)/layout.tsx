import { MobileNav, Sidebar } from "@/components/dashboard/Sidebar";
import { Topbar } from "@/components/dashboard/Topbar";
import { createClient } from "@/lib/supabase/server";
import { getAssignedStaffTenantId } from "@/lib/staff";
import { DashboardGate } from "@/components/dashboard/DashboardGate";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import type { Metadata } from "next";

// Dashboard hanya untuk pengguna yang sudah masuk; jangan diindeks mesin pencari.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Profil dan undangan staf hanya bergantung pada user, jadi diambil bersamaan.
  const [{ data: profile }, { data: staffData }, { count: ownBookings }] = await Promise.all([
    supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single(),
    supabase
      .from("tenant_staffs")
      .select("tenant_id, status")
      .eq("email", user.email ?? "")
      .eq("status", "active")
      .limit(1)
      .maybeSingle(),
    // Akun yang pernah memesan kamar mendapat menu "Sewa Saya".
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("user_id", user.id),
  ]);
  const hasRentals = (ownBookings ?? 0) > 0;

  if (profile?.role === "admin") {
    redirect("/admin/dashboard");
  }
  // Penyewa punya dashboard sendiri; jangan sampai melihat layar pendaftaran kos milik pemilik.
  if (profile?.role === "renter" && !staffData) {
    redirect("/renter/dashboard");
  }

  // Cek apakah user punya kos (atau staff)
  let role = profile?.role || "tenant";
  let boardingHouse = null;
  let allTenants: {
    id: string;
    status: string | null;
    name: string;
    subdomain: string | null;
  }[] = [];
  let currentTenantId: string | null = null;

  // Pemilik yang sudah punya kos tetap owner walaupun emailnya masih tertinggal sebagai pengelola;
  // selain itu (termasuk akun pemilik tanpa kos) undangan aktif menentukan.
  if (staffData && role !== "staff" && (await getAssignedStaffTenantId(supabase, user, role))) {
    role = "staff";
  }

  if (role === "staff") {
    if (staffData && staffData.status === "active") {
      const { data: tenantData } = await supabase
        .from("tenants")
        .select("id, status, name, subdomain")
        .eq("id", staffData.tenant_id)
        .maybeSingle();
      boardingHouse = tenantData;
      if (tenantData) {
        allTenants = [tenantData];
        currentTenantId = tenantData.id;
      }
    }
  } else {
    // Owner logic - Get ALL their tenants
    const { data: tenantsData } = await supabase
      .from("tenants")
      .select("id, status, name, subdomain")
      .eq("owner_id", user.id)
      .order('created_at', { ascending: true });
      
    if (tenantsData && tenantsData.length > 0) {
      allTenants = tenantsData;
      
      // Ambil active tenant dari cookie (dibuat oleh Topbar UI Switcher)
      const cookieStore = await cookies();
      const savedTenantId = cookieStore.get('active_tenant_id')?.value;
      
      if (savedTenantId && allTenants.some(t => t.id === savedTenantId)) {
        currentTenantId = savedTenantId;
        boardingHouse = allTenants.find(t => t.id === savedTenantId);
      } else {
        // Jika tidak ada cookie atau cookie tidak valid, pakai cabang pertama
        currentTenantId = allTenants[0].id;
        boardingHouse = allTenants[0];
      }
    }
  }

  const hasBoardingHouse = boardingHouse?.status === "VERIFIED";
  // Cabang mana pun yang dicabut memblokir seluruh dashboard (pemilik & staf).
  const hasRevokedTenant = allTenants.some((tenant) => tenant.status === "REVOKED");

  return (
    <div className="app-shell min-h-dvh bg-white font-sans text-gray-900">
      <div className="fixed inset-y-0 left-0 z-30 hidden w-56 md:block">
        <Sidebar hasBoardingHouse={hasBoardingHouse} isRevoked={hasRevokedTenant} role={role} hasRentals={hasRentals} />
      </div>
      <div className="flex min-h-dvh min-w-0 flex-col md:ml-56">
        <Topbar
          tenants={allTenants}
          currentTenantId={currentTenantId}
          role={role}
          isRevoked={hasRevokedTenant}
        />
        <MobileNav hasBoardingHouse={hasBoardingHouse} isRevoked={hasRevokedTenant} role={role} hasRentals={hasRentals} />
        <DashboardGate
          role={role}
          boardingHouse={boardingHouse ?? null}
          allTenants={allTenants}
          isRevoked={hasRevokedTenant}
        >
          {children}
        </DashboardGate>
      </div>
    </div>
  );
}
