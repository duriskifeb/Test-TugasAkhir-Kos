import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, CalendarDays, Mail, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getAssignedStaffTenantId } from "@/lib/staff";
import { ProfileForm } from "./ProfileForm";
import { ResetPasswordCard } from "./ResetPasswordCard";

export const dynamic = "force-dynamic";

type TenantInfo = {
  id: string;
  name: string;
  status: string | null;
  subdomain: string | null;
};

const statusLabels: Record<string, string> = {
  VERIFIED: "Terverifikasi",
  UNVERIFIED: "Menunggu verifikasi",
  NEEDS_REVISION: "Perlu perbaikan",
  REVOKED: "Akses dicabut",
};

const statusClasses: Record<string, string> = {
  VERIFIED: "bg-primary-soft text-primary",
  UNVERIFIED: "bg-amber-100 text-amber-800",
  NEEDS_REVISION: "bg-orange-100 text-orange-800",
  REVOKED: "bg-red-100 text-red-800",
};

const joinedFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});

function formatJoined(value: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : joinedFormatter.format(date);
}

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profileRow } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, role, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();
  // Sama seperti layout: pemilik yang punya kos tetap pemilik; selain itu undangan aktif menentukan.
  const staffTenantId = await getAssignedStaffTenantId(supabase, user, profileRow?.role);
  const isStaff = profileRow?.role === "staff" || staffTenantId !== null;
  const isOwner = !isStaff && profileRow?.role === "owner";
  if (!isStaff && !isOwner) {
    redirect("/dashboard");
  }

  let tenants: TenantInfo[] = [];
  if (isStaff) {
    if (staffTenantId) {
      const { data } = await supabase
        .from("tenants")
        .select("id, name, status, subdomain")
        .eq("id", staffTenantId)
        .maybeSingle();
      if (data) tenants = [data];
    }
  } else {
    const { data } = await supabase
      .from("tenants")
      .select("id, name, status, subdomain")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: true });
    tenants = data ?? [];
  }

  // Untuk pengelola, nama dan nomor yang berlaku adalah yang tampil di Kelola Akun Staf pemilik.
  const { data: staffRow } = staffTenantId
    ? await supabase
        .from("tenant_staffs")
        .select("name, phone")
        .eq("email", user.email ?? "")
        .eq("tenant_id", staffTenantId)
        .eq("status", "active")
        .limit(1)
        .maybeSingle()
    : { data: null };

  const metadataName = user.user_metadata?.full_name;
  const fullName = staffRow?.name || profileRow?.full_name || (typeof metadataName === "string" ? metadataName : "");
  const displayName = fullName || "-";
  const phoneHint = !isStaff
    ? "Dipakai untuk WhatsApp booking kalau kos belum punya nomor pengelola atau nomor kos, jadi bisa terlihat oleh orang yang booking."
    : staffRow?.phone
      ? "Nomor ini juga tampil di Kelola Akun Staf dan dipakai untuk WhatsApp penyewa."
      : "Belum dipakai untuk WhatsApp penyewa. Isi lalu simpan.";
  const email = profileRow?.email || user.email || "";
  const roleLabel = isStaff ? "Pengelola Kos" : "Pemilik Kos";

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-primary">Akun Saya</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-gray-900 sm:text-3xl">Profil {roleLabel}</h1>
          <p className="mt-1 text-sm text-gray-600">Ubah data diri dan lihat kos yang terhubung dengan akun Anda.</p>
        </div>
        <Link href="/dashboard" className="btn btn-secondary">
          Kembali ke Dashboard
        </Link>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="card p-6">
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-full bg-primary-tint text-lg font-bold text-primary">
              {displayName === "-" ? "U" : displayName.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold text-gray-900">{displayName}</h2>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-primary-soft px-2 py-1 text-xs font-semibold text-primary">
                <ShieldCheck className="size-3.5" aria-hidden />
                {roleLabel}
              </span>
            </div>
          </div>

          <ProfileForm name={fullName} phone={staffRow?.phone ?? profileRow?.phone ?? ""} phoneHint={phoneHint} />

          <dl className="mt-6 space-y-4 border-t border-gray-100 pt-5 text-sm">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <div className="min-w-0 break-all">
                <dt className="text-xs font-semibold text-gray-500">Email</dt>
                <dd className="mt-0.5 font-medium text-gray-900">{email || "-"}</dd>
                <dd className="mt-0.5 text-xs text-gray-600">Email tidak bisa diubah.</dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CalendarDays className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <div className="min-w-0">
                <dt className="text-xs font-semibold text-gray-500">Akun Dibuat</dt>
                <dd className="mt-0.5 font-medium text-gray-900">{formatJoined(profileRow?.created_at ?? null)}</dd>
              </div>
            </div>
          </dl>
        </section>

        <section className="card p-6">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-lg bg-primary-soft text-primary">
              <Building2 className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="text-lg font-bold text-gray-900">Info Kos Terkait</h2>
              <p className="mt-0.5 text-sm text-gray-600">
                {isStaff ? "Kos yang ditugaskan kepada Anda." : "Semua cabang kos yang Anda daftarkan."}
              </p>
            </div>
          </div>

          {tenants.length === 0 ? (
            <p className="mt-5 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4 text-sm text-gray-600">
              Belum ada kos yang terhubung dengan akun ini.
            </p>
          ) : (
            <ul className="mt-5 space-y-3">
              {tenants.map((tenant) => {
                const key = tenant.status ?? "UNKNOWN";
                return (
                  <li key={tenant.id} className="rounded-lg border border-gray-200 bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-gray-900">{tenant.name}</p>
                        {tenant.subdomain && (
                          <Link
                            href={`/kos/${tenant.subdomain}`}
                            className="mt-1 inline-block text-xs font-semibold text-primary hover:underline"
                          >
                            Lihat website kos
                          </Link>
                        )}
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-1 text-xs font-semibold ${
                          statusClasses[key] ?? "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {statusLabels[key] ?? tenant.status ?? "-"}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-6">
        <ResetPasswordCard email={email} />
      </div>
    </div>
  );
}
