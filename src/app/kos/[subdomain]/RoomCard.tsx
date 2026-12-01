import Link from "next/link";
import { CircleCheck, Clock, Lock, Wrench, type LucideIcon } from "lucide-react";
import { formatSize, tenantTypeLabel, type TenantType } from "@/lib/kos-options";
import { periodPrice, rupiah } from "@/lib/rent";
import type { Database } from "@/types/database.types";
import { looks, type TemplateStyle } from "./looks";

export type RoomState = "tersedia" | "dibooking" | "terisi" | "perbaikan";

type Room = Database["public"]["Tables"]["rooms"]["Row"];

const states: Record<RoomState, { label: string; icon: LucideIcon; badge?: string; note?: string }> = {
  // Lencana "Tersedia" mengikuti template; tiga lainnya berwarna tetap supaya jelas berbeda.
  tersedia: { label: "Tersedia", icon: CircleCheck },
  dibooking: { label: "Sudah dibooking", icon: Clock, badge: "rounded-full bg-amber-100 text-amber-900", note: "Menunggu verifikasi pemilik" },
  terisi: { label: "Terisi", icon: Lock, badge: "rounded-full bg-gray-200 text-gray-800", note: "Kamar sedang dihuni" },
  perbaikan: { label: "Dalam perbaikan", icon: Wrench, badge: "rounded-full bg-gray-200 text-gray-800", note: "Belum bisa disewa" },
};

type Props = {
  room: Room;
  state: RoomState;
  template: TemplateStyle;
  subdomain: string;
  /** Panel preview Website Builder: form booking dibuka di tab baru, tidak di dalam bingkai kecil. */
  newTab?: boolean;
};

/** Kartu kamar di halaman publik: tipe, status, harga tiap jenis sewa, dan tombol booking bila tersedia. */
export function RoomCard({ room, state, template, subdomain, newTab }: Props) {
  const look = looks[template];
  const { label, icon: Icon, badge, note } = states[state];
  const facilities = Array.isArray(room.facilities) ? (room.facilities as string[]) : [];
  const type = [
    room.room_type,
    room.tenant_type && `Kamar ${tenantTypeLabel[room.tenant_type as TenantType] ?? ""}`.trim(),
    room.size_length && room.size_width && formatSize(room.size_length, room.size_width),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className={`flex flex-col ${look.card}`} data-room-state={state}>
      <div className={look.roomHead}>
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold ${badge ?? look.roomStatus}`}>
          <Icon aria-hidden className="size-3.5" />
          {label}
        </span>
        <h3 className="mt-3 text-2xl font-bold">{room.name}</h3>
        {type && <p className={`mt-1 text-sm ${look.roomMeta}`}>{type}</p>}
        <p className={`mt-2 text-3xl font-extrabold tracking-tight ${look.roomPrice}`}>
          {rupiah(room.price)}
          <span className={`text-base font-medium ${look.roomMeta}`}>/bulan</span>
        </p>
        <p className={`mt-1 text-xs ${look.roomMeta}`}>
          Harian {rupiah(periodPrice(room, "harian"))} · Mingguan {rupiah(periodPrice(room, "mingguan"))} · Tahunan{" "}
          {rupiah(periodPrice(room, "tahunan"))}
        </p>
      </div>

      <div className={`flex flex-1 flex-col px-7 pb-7 ${template === "bold" ? "pt-1" : ""}`}>
        {facilities.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-2">
            {facilities.map((facility) => (
              <li key={facility} className="rounded-md bg-primary-soft px-3 py-1.5 text-sm font-medium text-primary">
                {facility}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto pt-6">
          {state === "tersedia" ? (
            <Link href={`/kos/${subdomain}/checkout?room=${room.id}`} target={newTab ? "_blank" : undefined} className={look.button}>
              Booking
            </Link>
          ) : (
            <>
              <span aria-disabled="true" className="btn btn-lg w-full cursor-not-allowed !rounded-lg bg-gray-200 text-gray-600">
                Tidak bisa dipesan
              </span>
              <p className="mt-2 text-center text-xs text-gray-600">{note}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
