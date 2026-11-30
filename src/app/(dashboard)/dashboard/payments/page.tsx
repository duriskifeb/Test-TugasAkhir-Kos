import PaymentsClient from "./PaymentsClient";
import { getPaymentsData } from "./actions";
import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/current-tenant";

export default async function PaymentsPage() {
  const data = await getPaymentsData();

  // Get tenantId for the client component
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  const tenantId = (user && (await getCurrentTenantId(supabase, user))) || "";

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto">
      <PaymentsClient 
        initialPayments={data.payments} 
        renters={data.renters} 
        tenantId={tenantId}
      />
    </div>
  );
}
