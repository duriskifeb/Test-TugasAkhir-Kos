import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/current-tenant";
import { redirect } from "next/navigation";
import { getMaintenanceReports } from "./actions";
import { MaintenanceClient } from "./MaintenanceClient";

export const metadata = {
  title: "Keluhan & Maintenance - Dashboard",
};

export default async function MaintenancePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const tenantId = await getCurrentTenantId(supabase, user);

  if (!tenantId) redirect("/dashboard");

  // Fetch rooms untuk dropdown
  const { data: rooms } = await supabase
    .from("rooms")
    .select("id, name")
    .eq("boarding_house_id", tenantId)
    .is("deleted_at", null)
    .order("name", { ascending: true });

  // Fetch laporan keluhan
  const reports = await getMaintenanceReports();

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto">
      <MaintenanceClient initialReports={reports} rooms={rooms || []} />
    </div>
  );
}
