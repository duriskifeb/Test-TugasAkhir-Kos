import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { BuilderForm } from "@/components/builder/BuilderForm";

export default async function WebsiteBuilderPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 1. Ambil data tenant yang sedang aktif dari cookies atau tenant pertama
  const { data: allTenants } = await supabase
    .from("tenants")
    .select("*")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true });

  if (!allTenants || allTenants.length === 0) {
    redirect("/dashboard");
  }

  const { cookies } = await import("next/headers");
  const cookieStore = await cookies();
  const savedTenantId = cookieStore.get('active_tenant_id')?.value;
  
  let tenant = null;
  if (savedTenantId) {
    tenant = allTenants.find(t => t.id === savedTenantId);
  }
  
  if (!tenant) {
    tenant = allTenants[0];
  }

  // 2. Ambil data page sections sesuai urutan yang tersimpan
  const { data: sections } = await supabase
    .from("page_sections")
    .select("*")
    .eq("tenant_id", tenant.id)
    .order("order_index", { ascending: true });

  const heroData = sections?.find((s) => s.section_type === "hero")?.content;
  const featuresData = sections?.find((s) => s.section_type === "features")?.content;
  const galleryData = sections?.find((s) => s.section_type === "gallery")?.content;
  const layoutOrder = sections?.length ? sections.map((s) => s.section_type) : null;

  return (
    // Container dibuat p-0 agar panel builder bisa mengambil full lebar dan tinggi sisa
    <div className="w-full h-full bg-white">
      <BuilderForm
        tenant={tenant}
        heroData={heroData}
        featuresData={featuresData}
        galleryData={galleryData}
        layoutOrder={layoutOrder}
      />
    </div>
  );
}