import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isExpired } from "@/lib/rent";
import { CheckoutForm } from "./CheckoutForm";
import { Notice } from "./Notice";

export const dynamic = "force-dynamic";

const roleName: Record<string, string> = { owner: "pemilik kos", staff: "pengelola kos", admin: "admin" };

export default async function CheckoutPage(props: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<{ room?: string }>;
}) {
  const { subdomain } = await props.params;
  const { room: roomId } = await props.searchParams;
  const supabase = await createClient();

  const { data: tenant } = await supabase.from("tenants").select("id, name, status").eq("subdomain", subdomain).maybeSingle();
  if (!tenant || tenant.status !== "VERIFIED") notFound();

  const back = (
    <Link href={`/kos/${subdomain}#kamar`} className="btn btn-primary btn-lg w-full">
      Lihat Kamar
    </Link>
  );

  const [{ data: room }, { data: held }, { data: auth }] = await Promise.all([
    roomId
      ? supabase.from("rooms").select("*").eq("id", roomId).eq("boarding_house_id", tenant.id).is("deleted_at", null).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.rpc("held_rooms", { p_tenant_id: tenant.id }),
    supabase.auth.getUser(),
  ]);

  const user = auth.user;
  let account: { name: string; phone: string; email: string } | null = null;
  let pending: { href: string; paid: boolean } | null = null;

  if (user) {
    const { data: profile } = await supabase.from("profiles").select("role, full_name, phone").eq("id", user.id).single();
    if (profile?.role !== "renter") {
      return (
        <Notice title="Akun ini tidak bisa dipakai menyewa">
          <p>
            Anda sedang masuk sebagai {roleName[profile?.role ?? ""] ?? "pengguna lain"}. Keluar dulu dari akun itu, atau buka halaman
            ini di jendela penyamaran, lalu pesan dengan email penyewa.
          </p>
          {back}
        </Notice>
      );
    }
    account = { name: profile.full_name ?? "", phone: profile.phone ?? "", email: user.email ?? "" };

    // Booking yang masih berjalan di kos ini: belum dibayar bisa dilanjutkan, sudah dibayar bisa dilihat statusnya.
    const { data: latest } = await supabase
      .from("bookings")
      .select("id, status, proof_path, rent_period, created_at")
      .eq("user_id", user.id)
      .eq("boarding_house_id", tenant.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1);
    if (latest?.[0] && !isExpired(latest[0])) {
      pending = { href: `/kos/${subdomain}/checkout/bayar?booking=${latest[0].id}`, paid: !!latest[0].proof_path };
    }
  }

  if (!room) {
    return (
      <Notice title="Pilih kamar terlebih dahulu">
        <p>Kamar yang dipilih tidak ditemukan. Kembali ke halaman {tenant.name} untuk memilih kamar.</p>
        {back}
      </Notice>
    );
  }

  if (room.status !== "available" || (held ?? []).includes(room.id)) {
    return (
      <Notice title="Kamar ini tidak bisa dipesan">
        <p>{room.name} sudah dibooking, terisi, atau sedang diperbaiki. Silakan pilih kamar lain.</p>
        {pending && (
          <p>
            <Link href={pending.href} className="font-semibold text-primary underline">
              Lihat booking Anda
            </Link>
          </p>
        )}
        {back}
      </Notice>
    );
  }

  return (
    <CheckoutForm
      subdomain={subdomain}
      tenantName={tenant.name}
      room={room}
      account={account}
      pending={pending}
    />
  );
}
