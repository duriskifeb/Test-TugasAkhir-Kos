import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { billState, canRent, daysUntil, isExpired, kosContact, rupiah, tanggal } from "@/lib/rent";

export type RenterNotice = { id: string; tone: "bahaya" | "ingat" | "info"; text: string; href: string };

/** Semua data milik penyewa yang sedang masuk. Dipakai layout dan halaman dalam satu permintaan. */
export const getRenterData = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?sebagai=penyewa");

  const { data: profile } = await supabase.from("profiles").select("role, full_name, email, phone").eq("id", user.id).single();
  if (!(await canRent(supabase, profile?.role))) redirect("/dashboard");

  const [rentalQuery, bookingQuery, complaintQuery] = await Promise.all([
    supabase.from("renters").select("*").eq("user_id", user.id).order("check_in_date", { ascending: false }),
    supabase.from("bookings").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("maintenance_requests").select("*").eq("reporter_user_id", user.id).order("created_at", { ascending: false }),
  ]);
  // Galat di sini berarti kolomnya belum ada: migrasi booking atau dashboard penyewa belum dijalankan.
  const ready = !rentalQuery.error && !complaintQuery.error;
  const rentals = (rentalQuery.data ?? []).slice().sort((a, b) => Number(a.status !== "active") - Number(b.status !== "active"));
  const bookings = bookingQuery.data ?? [];

  const rentalIds = rentals.map((r) => r.id);
  const { data: paymentRows } = rentalIds.length
    ? await supabase.from("payments").select("*").in("renter_id", rentalIds).order("due_date", { ascending: true })
    : { data: [] };
  const payments = paymentRows ?? [];

  const tenantIds = [...new Set([...rentals.map((r) => r.tenant_id), ...bookings.map((b) => b.boarding_house_id)])];
  const { data: tenantRows } = tenantIds.length
    ? await supabase.from("tenants").select("id, name, subdomain").in("id", tenantIds)
    : { data: [] };
  const kos = new Map(
    await Promise.all(
      (tenantRows ?? []).map(async (t) => [t.id, { name: t.name, subdomain: t.subdomain, whatsapp: await kosContact(supabase, t.id) }] as const),
    ),
  );
  const kosName = (id: string) => kos.get(id)?.name ?? "kos Anda";

  // ---- pengingat di dalam aplikasi
  const notices: RenterNotice[] = [];
  const bills = "/renter/dashboard/tagihan";
  for (const payment of payments) {
    const state = billState(payment);
    const amount = rupiah(Number(payment.amount));
    const place = kosName(payment.tenant_id);
    if (payment.proof_rejected_at && !payment.proof_path && payment.status !== "paid") {
      notices.push({ id: payment.id, tone: "bahaya", href: bills, text: `Bukti pembayaran ${amount} di ${place} ditolak. Unggah ulang buktinya.` });
    } else if (state === "terlambat") {
      notices.push({ id: payment.id, tone: "bahaya", href: bills, text: `Tagihan ${amount} di ${place} lewat jatuh tempo ${tanggal(payment.due_date)}.` });
    } else if (state === "jatuh-tempo") {
      const days = daysUntil(payment.due_date);
      notices.push({ id: payment.id, tone: "ingat", href: bills, text: `Saatnya membayar ${amount} di ${place}, jatuh tempo ${days === 0 ? "hari ini" : `${days} hari lagi`}.` });
    }
  }
  for (const booking of bookings) {
    if (booking.status !== "pending" || !booking.rent_period || isExpired(booking)) continue;
    const href = `/kos/${kos.get(booking.boarding_house_id)?.subdomain}/checkout/bayar?booking=${booking.id}`;
    notices.push(
      booking.proof_path
        ? { id: booking.id, tone: "info", href, text: `Booking ${booking.room_name_snapshot} menunggu persetujuan pengelola.` }
        : { id: booking.id, tone: "ingat", href, text: `Selesaikan pembayaran booking ${booking.room_name_snapshot} dalam 24 jam.` },
    );
  }
  for (const rental of rentals) {
    if (rental.status !== "active" || !rental.check_out_date) continue;
    const days = daysUntil(rental.check_out_date);
    if (days >= 0 && days <= 7) {
      notices.push({ id: `end-${rental.id}`, tone: "info", href: "/renter/dashboard", text: `Masa sewa ${rental.room_name_snapshot ?? "kamar"} berakhir ${tanggal(rental.check_out_date)}.` });
    }
  }
  // ---- jadwal bayar berikutnya per kamar, untuk ikon pengingat
  const schedule = rentals
    .filter((rental) => rental.status === "active")
    .map((rental) => {
      const next = payments.find((p) => p.renter_id === rental.id && billState(p) === "terjadwal");
      const ends = rental.check_out_date ? ` Sewa berakhir ${tanggal(rental.check_out_date)}.` : "";
      return {
        id: rental.id,
        room: `${rental.room_name_snapshot ?? "Kamar"} · ${kosName(rental.tenant_id)}`,
        text: next
          ? `Bayar ${rupiah(Number(next.amount))} pada ${tanggal(next.due_date)}, ${daysUntil(next.due_date)} hari lagi.`
          : `Tidak ada tagihan terjadwal.${ends}`,
      };
    });

  const order = { bahaya: 0, ingat: 1, info: 2 };
  notices.sort((a, b) => order[a.tone] - order[b.tone]);

  return {
    user,
    name: profile?.full_name || user.email || "Penyewa",
    schedule,
    // Pemilik kos yang menyewa diberi jalan kembali ke dashboardnya.
    isOwner: profile?.role === "owner",
    ready,
    rentals,
    bookings,
    payments,
    complaints: complaintQuery.data ?? [],
    kos,
    notices,
  };
});
