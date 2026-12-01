import { createClient } from "@/lib/supabase/server";
import { getAssignedStaffTenantId } from "@/lib/staff";
import { redirect } from "next/navigation";
import { DashboardClient } from "./DashboardClient";
import type { DashboardRoom } from "./DashboardRoomMap";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Cek profile role
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  // Sama dengan layout: pemilik yang punya kos tetap pemilik walau emailnya masih tercatat sebagai pengelola.
  const staffTenantId = await getAssignedStaffTenantId(supabase, user, profile?.role);
  const role = profile?.role === "staff" || staffTenantId ? "staff" : profile?.role || "owner";
  let boardingHouse: { id: string; status: string; name?: string } | null = null;
  let tenantId = null;

  if (role === "staff") {
    if (staffTenantId) {
      tenantId = staffTenantId;
      const { data: tenantData } = await supabase
        .from("tenants")
        .select("id, status, name")
        .eq("id", tenantId)
        .maybeSingle();
      if (tenantData) {
        boardingHouse = { id: tenantData.id, status: tenantData.status ?? "UNVERIFIED", name: tenantData.name };
      }
    }
  } else {
    // OWNER LOGIC: Retrieve the correct active tenant from cookie or fallback to first tenant
    const { data: allTenants } = await supabase
      .from("tenants")
      .select("id, status, name")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: true });
      
    if (allTenants && allTenants.length > 0) {
      // Ambil ID dari cookies yang dikirim oleh client/browser
      const { cookies } = await import("next/headers");
      const cookieStore = await cookies();
      const savedTenantId = cookieStore.get('active_tenant_id')?.value;
      
      let activeTenant = null;
      if (savedTenantId) {
        activeTenant = allTenants.find(t => t.id === savedTenantId);
      }
      
      // Jika cookie tidak valid/tidak ada, pakai tenant yang pertama dibuat
      if (!activeTenant) {
        activeTenant = allTenants[0];
      }

      boardingHouse = { id: activeTenant.id, status: activeTenant.status ?? "UNVERIFIED", name: activeTenant.name };
      tenantId = activeTenant.id;
    }
  }

  const userName = user.user_metadata?.full_name?.split(" ")[0] || "Owner";

  // Fetch metrics if boarding house exists
  const metrics = {
    occupancyRate: 0,
    monthlyRevenue: 0,
    availableRooms: 0,
    totalRooms: 0,
    pendingBookings: 0,
    newTenants: 0
  };

  let mapRooms: DashboardRoom[] = [];

  if (tenantId) {
    // 1. Rooms data (total and available)
    const { data: rooms } = await supabase
      .from("rooms")
      .select("*")
      .eq("boarding_house_id", tenantId)
      .is("deleted_at", null);
    
    if (rooms) {
      metrics.totalRooms = rooms.length;
      metrics.availableRooms = rooms.filter(r => r.status === 'available').length;
      const occupiedRooms = rooms.filter(r => r.status === 'occupied').length;
      metrics.occupancyRate = metrics.totalRooms > 0 
        ? Math.round((occupiedRooms / metrics.totalRooms) * 100) 
        : 0;
    }

    // 2. Payments data (Monthly revenue - assuming paid this month)
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0,0,0,0);
    
    const { data: payments } = await supabase
      .from("payments")
      .select("amount")
      .eq("tenant_id", tenantId)
      .eq("status", "paid")
      .gte("paid_at", startOfMonth.toISOString());
    
    if (payments) {
      metrics.monthlyRevenue = payments.reduce((sum, p) => sum + Number(p.amount), 0);
    }

    // 3. Active Tenants
    const { count: newTenantsCount } = await supabase
      .from("renters")
      .select("*", { count: 'exact', head: true })
      .eq("tenant_id", tenantId)
      .eq("status", "active");
    metrics.newTenants = newTenantsCount || 0;

    // 5. Isi denah: penghuni, tagihan terdekat, dan booking yang menunggu persetujuan.
    const [{ data: renters }, { data: bills }, { data: waiting }] = await Promise.all([
      supabase.from("renters").select("*").eq("tenant_id", tenantId).eq("status", "active"),
      supabase.from("payments").select("renter_id, amount, due_date").eq("tenant_id", tenantId).neq("status", "paid").order("due_date", { ascending: true }),
      supabase.from("bookings").select("room_id, renter_name, proof_path").eq("boarding_house_id", tenantId).eq("status", "pending"),
    ]);
    mapRooms = (rooms ?? []).map((room) => {
      const booker = waiting?.find((b) => b.room_id === room.id && b.proof_path)?.renter_name ?? null;
      return {
        id: room.id,
        name: room.name,
        floor: room.floor,
        map_row: room.map_row,
        map_col: room.map_col,
        status: room.status === "occupied" ? "occupied" : room.status === "maintenance" ? "repair" : booker ? "pending" : "available",
        type: room.room_type ?? "",
        price: Number(room.price),
        facilities: Array.isArray(room.facilities) ? (room.facilities as string[]) : [],
        booker,
        renters: (renters ?? [])
          .filter((renter) => renter.room_id === room.id)
          .map((renter) => {
            const bill = bills?.find((b) => b.renter_id === renter.id);
            return {
              name: renter.full_name,
              phone: renter.phone_number,
              since: renter.check_in_date,
              until: renter.check_out_date ?? null,
              bill: bill ? { amount: Number(bill.amount), due: bill.due_date } : null,
            };
          }),
      };
    });

    // 4. Pending Bookings
    const { count: pendingCount } = await supabase
      .from("bookings")
      .select("*", { count: 'exact', head: true })
      .eq("boarding_house_id", tenantId)
      .eq("status", "pending");
    metrics.pendingBookings = pendingCount || 0;
  }

  return (
    <DashboardClient 
      boardingHouse={boardingHouse} 
      userName={userName} 
      role={role}
      metrics={metrics}
      rooms={mapRooms}
    />
  );
}
