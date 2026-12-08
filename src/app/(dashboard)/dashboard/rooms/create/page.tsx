import { createRoom } from "../actions";
import { RoomForm } from "../RoomForm";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/current-tenant";

export default async function CreateRoomPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const tenantId = user ? await getCurrentTenantId(supabase, user) : null;
  const { data: tenant } = tenantId
    ? await supabase.from("tenants").select("rent_daily_enabled, rent_weekly_enabled").eq("id", tenantId).maybeSingle()
    : { data: null };

  return (
    <div className="p-6 sm:p-8 max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link
          href="/dashboard/rooms"
          aria-label="Kembali ke daftar kamar"
          className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-500"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Tambah Kamar Baru</h1>
          <p className="text-gray-500 mt-1">Satu kali isi bisa untuk beberapa kamar yang harga dan fasilitasnya sama.</p>
        </div>
      </div>

      <RoomForm
        action={createRoom}
        submitLabel="Simpan Kamar Baru"
        rentDailyEnabled={tenant?.rent_daily_enabled ?? true}
        rentWeeklyEnabled={tenant?.rent_weekly_enabled ?? true}
      />
    </div>
  );
}
