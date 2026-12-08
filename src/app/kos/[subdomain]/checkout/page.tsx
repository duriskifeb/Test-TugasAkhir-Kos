import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canRent, isExpired } from "@/lib/rent";
import { CheckoutForm } from "./CheckoutForm";
import { Notice } from "./Notice";
import { ClosedKos } from "../ClosedKos";

export const dynamic = "force-dynamic";

// Akun pemilik hanya tertolak bila sedang bertugas sebagai pengelola.
const roleName: Record<string, string> = { owner: "pengelola kos", staff: "pengelola kos", admin: "admin" };

export default async function CheckoutPage(props: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<{ room?: string }>;
}) {
  const { subdomain } = await props.params;
  const { room: roomId } = await props.searchParams;
  const supabase = await createClient();

  const { data: tenantWithPeriods, error: tenantErr } = await supabase
    .from("tenants")
    .select("id, name, status, rent_daily_enabled, rent_weekly_enabled")
    .eq("subdomain", subdomain)
    .maybeSingle();
  // Fallback bila migrasi kolom periode sewa belum dijalankan.
  const tenantSafe = tenantWithPeriods ?? (!tenantErr ? null : (await supabase.from("tenants").select("id, name, status").eq("subdomain", subdomain).maybeSingle()).data);
  if (!tenantSafe || tenantSafe.status !== "VERIFIED") notFound();
  // Sebelum migrasi 20261212000000 fungsinya belum ada, jadi tidak ada kos yang ditutup.
  const { data: closed } = await supabase.rpc("closed_kos");
  if (closed?.includes(tenantSafe.id)) return <ClosedKos name={tenantSafe.name} />;

  const back = (
    <Link href={`/kos/${subdomain}#kamar`} className="btn btn-primary btn-lg w-full">
      Lihat Kamar
    </Link>
  );

  const [{ data: room }, { data: held }, { data: auth }] = await Promise.all([
    roomId
      ? supabase.from("rooms").select("*").eq("id", roomId).eq("boarding_house_id", tenantSafe.id).is("deleted_at", null).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.rpc("held_rooms", { p_tenant_id: tenantSafe.id }),
    supabase.auth.getUser(),
  ]);

  const user = auth.user;
  let account: { name: string; phone: string; email: string } | null = null;
  let pending: { href: string; paid: boolean } | null = null;

  if (user) {
    const { data: profile } = await supabase.from("profiles").select("role, full_name, phone").eq("id", user.id).single();
    if (!(await canRent(supabase, profile?.role))) {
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
    // Pemilik kos hanya menyewa di kosnya sendiri (dijaga juga oleh database, migrasi 20261211000000).
    const { data: owned } = await supabase.from("tenants").select("id").eq("owner_id", user.id);
    if (owned?.length && !owned.some((kos) => kos.id === tenantSafe.id)) {
      return (
        <Notice title="Akun ini tidak bisa menyewa di sini">
          <p>
            Anda sedang masuk sebagai pemilik kos lain. Akun pemilik hanya bisa booking di kos miliknya sendiri. Untuk menyewa di{" "}
            {tenantSafe.name}, keluar dulu lalu pesan dengan email lain.
          </p>
          {back}
        </Notice>
      );
    }
    account = { name: profile?.full_name ?? "", phone: profile?.phone ?? "", email: user.email ?? "" };

    // Booking kamar ini yang masih berjalan: belum dibayar bisa dilanjutkan, sudah dibayar bisa dilihat statusnya.
    // Booking kamar lain tidak terganggu, karena satu akun boleh memesan beberapa kamar.
    const { data: latest } = room
      ? await supabase
          .from("bookings")
          .select("id, status, proof_path, rent_period, created_at")
          .eq("user_id", user.id)
          .eq("room_id", room.id)
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .limit(1)
      : { data: null };
    if (latest?.[0] && !isExpired(latest[0])) {
      pending = { href: `/kos/${subdomain}/checkout/bayar?booking=${latest[0].id}`, paid: !!latest[0].proof_path };
    }
  }

  if (!room) {
    return (
      <Notice title="Pilih kamar terlebih dahulu">
        <p>Kamar yang dipilih tidak ditemukan. Kembali ke halaman {tenantSafe.name} untuk memilih kamar.</p>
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

  // Penyewa harus bisa menghubungi pengelola. Galat berarti migrasinya belum dijalankan, jadi tidak diblokir.
  const { data: hasContact, error: contactError } = await supabase.rpc("kos_has_contact", { p_tenant_id: tenantSafe.id });
  if (!contactError && !hasContact) {
    return (
      <Notice title="Kos ini belum bisa menerima booking">
        <p>{tenantSafe.name} belum mengisi nomor WhatsApp untuk konfirmasi pembayaran. Coba lagi nanti.</p>
        {back}
      </Notice>
    );
  }

  return (
    <CheckoutForm
      subdomain={subdomain}
      tenantName={tenantSafe.name}
      room={room}
      account={account}
      pending={pending}
      rentDailyEnabled={(tenantWithPeriods as { rent_daily_enabled?: boolean | null } | null)?.rent_daily_enabled ?? true}
      rentWeeklyEnabled={(tenantWithPeriods as { rent_weekly_enabled?: boolean | null } | null)?.rent_weekly_enabled ?? true}
    />
  );
}
