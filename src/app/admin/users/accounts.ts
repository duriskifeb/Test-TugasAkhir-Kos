export type AccountRow = {
  key: string;
  /** Id akun; null bila undangan pengelola belum punya akun. */
  id: string | null;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  is_suspended: boolean | null;
  role: "Pemilik Kos" | "Pengelola Kos";
  /** Kos miliknya, atau kos tempatnya bertugas beserta pemiliknya. */
  kos: string;
  /** Undangan pengelola yang belum aktif. */
  pending: boolean;
};

type Profile = { id: string; full_name: string | null; email: string | null; phone: string | null; is_suspended: boolean | null; role: string };
type Tenant = { id: string; name: string; owner_id: string };
type Staff = { id: string; email: string; name: string | null; phone?: string | null; status: string | null; tenant_id: string };

const lower = (value: string | null | undefined) => (value ?? "").trim().toLowerCase();

/** Satu baris per akun: pemilik (punya kos atau akun pemilik tanpa undangan) atau pengelola (diundang). */
export function buildAccounts(profiles: Profile[], tenants: Tenant[], staffs: Staff[]): AccountRow[] {
  const names = new Map(profiles.map((p) => [p.id, p.full_name || p.email || "-"]));
  const assignment = (invites: Staff[]) =>
    invites
      .map((invite) => {
        const tenant = tenants.find((t) => t.id === invite.tenant_id);
        return tenant ? `${tenant.name} (pemilik: ${names.get(tenant.owner_id) ?? "-"})` : "-";
      })
      .join(", ");

  const rows: AccountRow[] = [];
  const matched = new Set<string>();

  for (const profile of profiles) {
    if (profile.role === "admin") continue;
    const email = lower(profile.email);
    const invites = staffs.filter((s) => email && lower(s.email) === email);
    invites.forEach((s) => matched.add(s.id));
    const owned = tenants.filter((t) => t.owner_id === profile.id);
    const base = { key: profile.id, id: profile.id, full_name: profile.full_name, email: profile.email, phone: profile.phone, is_suspended: profile.is_suspended };

    if (owned.length) {
      rows.push({ ...base, role: "Pemilik Kos", kos: owned.map((t) => t.name).join(", "), pending: false });
    } else if (invites.length) {
      rows.push({
        ...base,
        phone: profile.phone || invites[0].phone || null,
        role: "Pengelola Kos",
        kos: assignment(invites),
        pending: invites.every((s) => s.status !== "active"),
      });
    } else if (profile.role === "owner") {
      rows.push({ ...base, role: "Pemilik Kos", kos: "Belum punya kos", pending: false });
    } else if (profile.role === "staff") {
      rows.push({ ...base, role: "Pengelola Kos", kos: "Tidak ditugaskan", pending: false });
    }
  }

  // Undangan yang emailnya belum punya akun.
  for (const invite of staffs.filter((s) => !matched.has(s.id))) {
    rows.push({
      key: invite.id,
      id: null,
      full_name: invite.name,
      email: invite.email,
      phone: invite.phone ?? null,
      is_suspended: false,
      role: "Pengelola Kos",
      kos: assignment([invite]),
      pending: true,
    });
  }

  return rows;
}
