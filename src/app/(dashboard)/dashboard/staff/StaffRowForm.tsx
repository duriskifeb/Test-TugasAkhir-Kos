"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateStaff } from "./actions";

type Props = {
  staff: { id: string; name: string; tenant_id: string; phone?: string | null };
  tenants: { id: string; name: string }[];
};

/** Ubah nomor WhatsApp pengelola dan pindahkan ke cabang lain. */
export function StaffRowForm({ staff, tenants }: Props) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const target = tenants.find((t) => t.id === data.get("tenant_id"));
    const moved = !!target && target.id !== staff.tenant_id;
    if (moved && !confirm(`Pindahkan ${staff.name} ke ${target.name}? Booking, pembayaran, dan keluhan yang dilihatnya akan berganti ke cabang itu.`)) return;

    setSaving(true);
    setMessage(null);
    const result = await updateStaff(data);
    setSaving(false);
    if ("error" in result) return setMessage({ ok: false, text: result.error });
    setMessage({ ok: true, text: moved ? `Dipindahkan ke ${target.name}.` : "Tersimpan." });
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} aria-label={`Pengaturan ${staff.name}`} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <input type="hidden" name="id" value={staff.id} />
      <div>
        <label htmlFor={`phone-${staff.id}`} className="mb-1 block text-xs font-semibold text-gray-700">Nomor WhatsApp</label>
        <input id={`phone-${staff.id}`} name="phone" type="tel" defaultValue={staff.phone ?? ""} placeholder="081234567890" pattern="[0-9+\(\) \-]{8,20}" className="field" />
      </div>
      <div>
        <label htmlFor={`tenant-${staff.id}`} className="mb-1 block text-xs font-semibold text-gray-700">Cabang tugas</label>
        <select id={`tenant-${staff.id}`} name="tenant_id" defaultValue={staff.tenant_id} className="field">
          {tenants.map((tenant) => (
            <option key={tenant.id} value={tenant.id}>{tenant.name}</option>
          ))}
        </select>
      </div>
      <button type="submit" disabled={saving} className="btn btn-secondary">
        {saving ? "Menyimpan..." : "Simpan"}
      </button>
      {message && (
        <p role={message.ok ? "status" : "alert"} className={`text-sm font-medium sm:col-span-3 ${message.ok ? "text-green-700" : "text-red-700"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}
