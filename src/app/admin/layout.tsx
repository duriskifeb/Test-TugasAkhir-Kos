import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AdminMobileNav, AdminSidebar } from "@/components/dashboard/AdminSidebar";
import { Topbar } from "@/components/dashboard/Topbar";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin") {
    // If not admin, redirect to normal dashboard
    redirect("/dashboard");
  }

  return (
    <div className="app-shell flex h-dvh flex-col overflow-hidden bg-white font-sans text-gray-900 md:flex-row">
      <AdminSidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar isAdmin={true} />
        <AdminMobileNav />
        <main className="flex-1 overflow-x-hidden overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
