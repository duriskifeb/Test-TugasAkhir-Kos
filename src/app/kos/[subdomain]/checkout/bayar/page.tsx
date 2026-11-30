import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { bookingCode, isExpired, rentPeriod, rupiah, tanggal, waLink } from "@/lib/rent";
import { Notice } from "../Notice";
import { PaymentStep } from "./PaymentStep";
import { submitProof } from "../actions";

export const dynamic = "force-dynamic";

export default async function PaymentPage(props: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<{ booking?: string }>;
}) {
  const { subdomain } = await props.params;
  const { booking: bookingId } = await props.searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?sebagai=penyewa");
  if (!bookingId) notFound();

  // Hanya booking milik sendiri di kos ini.
  const [{ data: booking }, { data: tenant }] = await Promise.all([
    supabase.from("bookings").select("*").eq("id", bookingId).eq("user_id", user.id).maybeSingle(),
    supabase.from("tenants").select("id, name").eq("subdomain", subdomain).maybeSingle(),
  ]);
  if (!booking || !tenant || booking.boarding_house_id !== tenant.id) notFound();

  const { data: features } = await supabase
    .from("page_sections")
    .select("content")
    .eq("tenant_id", tenant.id)
    .eq("section_type", "features")
    .maybeSingle();
  const waNumber = (features?.content as { whatsappNumber?: string } | null)?.whatsappNumber;

  const period = rentPeriod(booking.rent_period);
  const amount = Number(booking.amount_payable ?? 0);
  const code = bookingCode(booking.id);
  const summary = (
    <dl className="divide-y divide-gray-100 rounded-lg border border-gray-200 px-4 text-left text-sm">
      {[
        ["Kamar", booking.room_name_snapshot],
        ["Sewa", period ? `${period.label}, ${booking.rent_count} ${period.unit}` : "-"],
        ["Tanggal masuk", tanggal(booking.planned_check_in)],
        ["Jumlah transfer", rupiah(amount)],
        ["Kode booking", code],
      ].map(([name, value]) => (
        <div key={name} className="flex justify-between gap-4 py-2">
          <dt className="text-gray-600">{name}</dt>
          <dd className="text-right font-semibold text-gray-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
  const rooms = (
    <Link href={`/kos/${subdomain}#kamar`} className="btn btn-secondary btn-lg w-full">
      Lihat Kamar
    </Link>
  );
  const dashboard = (
    <Link href="/login?sebagai=penyewa" className="btn btn-secondary btn-lg w-full">
      Masuk ke Dashboard Penyewa
    </Link>
  );

  if (booking.status === "approved") {
    return (
      <Notice title="Booking diterima">
        <p>Pembayaran Anda sudah diverifikasi. Selamat datang di {tenant.name}.</p>
        {summary}
        {dashboard}
      </Notice>
    );
  }
  if (booking.status === "rejected") {
    return (
      <Notice title="Booking ditolak">
        <p>Booking ini tidak diterima. Kalau Anda sudah transfer, hubungi pemilik kos dengan menyebut kode {code}.</p>
        {summary}
        {rooms}
      </Notice>
    );
  }
  if (isExpired(booking)) {
    return (
      <Notice title="Booking kedaluwarsa">
        <p>Bukti pembayaran tidak dikirim dalam 24 jam. Silakan booking ulang.</p>
        {rooms}
      </Notice>
    );
  }

  if (booking.proof_path) {
    const confirm = waLink(
      waNumber,
      [
        `Halo Admin ${tenant.name}, saya ${booking.renter_name}. Saya sudah transfer untuk booking ${booking.room_name_snapshot}.`,
        `Sewa: ${period?.label}, ${booking.rent_count} ${period?.unit}, masuk ${tanggal(booking.planned_check_in)}`,
        `Jumlah transfer: ${rupiah(amount)}`,
        `Kode booking: ${code}`,
        "Bukti sudah saya unggah. Mohon dicek, terima kasih.",
      ].join("\n"),
    );
    return (
      <Notice title="Bukti terkirim">
        <p>Menunggu verifikasi pemilik. Kamar ini ditahan untuk Anda sampai bookingnya diterima atau ditolak.</p>
        {summary}
        {confirm ? (
          <a href={confirm} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-lg w-full">
            <MessageCircle aria-hidden className="size-5" />
            Konfirmasi via WhatsApp
          </a>
        ) : (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
            Pemilik kos belum mengisi nomor WhatsApp. Pemilik akan menghubungi Anda di {booking.renter_phone}.
          </p>
        )}
        {dashboard}
      </Notice>
    );
  }

  const ask = waLink(
    waNumber,
    `Halo Admin ${tenant.name}, saya ${booking.renter_name}. Saya mau membayar booking ${booking.room_name_snapshot} (kode ${code}) sebesar ${rupiah(amount)}. Mohon info rekening atau e-wallet tujuan. Terima kasih.`,
  );
  return (
    <Notice title="Pembayaran">
      <p>Langkah 2 dari 2. Kirim bukti dalam 24 jam; setelah itu booking hangus.</p>
      {summary}
      <PaymentStep id={booking.id} userId={user.id} amount={amount} askLink={ask} submit={submitProof} />
    </Notice>
  );
}
