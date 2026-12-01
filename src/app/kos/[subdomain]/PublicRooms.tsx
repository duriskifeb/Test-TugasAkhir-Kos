"use client";

import { useRef, useState } from "react";
import { RoomLegend } from "@/components/landing/RoomBoard";
import { RoomMap } from "@/components/rooms/RoomMap";
import type { TileStatus } from "@/components/ui/StatusTile";
import { rupiah } from "@/lib/rent";
import { layoutRooms } from "@/lib/room-map";
import type { Database } from "@/types/database.types";
import { looks, type TemplateStyle } from "./looks";
import { RoomCard, type RoomState } from "./RoomCard";

type Room = Database["public"]["Tables"]["rooms"]["Row"] & { state: RoomState };

const tileOf: Record<RoomState, TileStatus> = { tersedia: "available", dibooking: "pending", terisi: "occupied", perbaikan: "repair" };
const labels: Record<TileStatus, string> = { available: "Tersedia", occupied: "Terisi", repair: "Perbaikan", pending: "Dibooking" };
const shortPrice = (price: number) =>
  price >= 1_000_000 ? `${(price / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })}jt` : `${Math.round(price / 1000)}rb`;
const facilitiesOf = (room: Room) => (Array.isArray(room.facilities) ? (room.facilities as string[]) : []);

/** Pilihan kamar di halaman publik: ringkasan per tipe, denah, dan kartu kamar yang diklik. */
export function PublicRooms({ rooms, template, subdomain, newTab }: { rooms: Room[]; template: TemplateStyle; subdomain: string; newTab?: boolean }) {
  const look = looks[template];
  const [selectedId, setSelectedId] = useState(() => (rooms.find((room) => room.state === "tersedia") ?? rooms[0]).id);
  const detail = useRef<HTMLDivElement>(null);
  const selected = rooms.find((room) => room.id === selectedId) ?? rooms[0];

  // Satu tipe = nama tipe dan harga yang sama.
  const types = new Map<string, Room[]>();
  for (const room of rooms) {
    const key = JSON.stringify([room.room_type, room.price]);
    types.set(key, [...(types.get(key) ?? []), room]);
  }

  const floors = layoutRooms(
    rooms.map((room) => ({
      id: room.id,
      name: room.name,
      floor: room.floor,
      map_row: room.map_row,
      map_col: room.map_col,
      status: tileOf[room.state],
      label: labels[tileOf[room.state]],
      caption: shortPrice(room.price),
    })),
  );

  return (
    <>
      <ul aria-label="Tipe kamar" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[...types].map(([key, list]) => {
          // Yang ditulis hanya fasilitas milik semua kamar tipe itu; selebihnya terlihat saat kamarnya diklik.
          const shared = facilitiesOf(list[0]).filter((facility) => list.every((room) => facilitiesOf(room).includes(facility)));
          const differs = list.some((room) => facilitiesOf(room).length > shared.length);
          return (
            <li key={key} className={`${look.card} p-5`}>
              <p className="font-bold text-gray-900">{list[0].room_type || "Kamar"}</p>
              <p className="mt-1 text-xl font-extrabold text-gray-900">
                {rupiah(list[0].price)}
                <span className="text-sm font-medium text-gray-600">/bulan</span>
              </p>
              <p className="mt-2 text-sm text-gray-600">
                {shared.join(", ") || (differs ? "" : "Fasilitas belum diisi")}
                {differs && <span className="block">Sebagian kamar punya fasilitas tambahan.</span>}
              </p>
              <p className="mt-2 text-sm font-semibold text-primary">
                {list.filter((room) => room.state === "tersedia").length} dari {list.length} tersedia
              </p>
            </li>
          );
        })}
      </ul>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className={`${look.card} min-w-0 p-4 sm:p-5`}>
          <p className="mb-4 text-sm text-gray-600">Pilih satu kamar pada denah untuk melihat rinciannya.</p>
          <RoomMap
            floors={floors}
            selected={selected.id}
            onSelect={(id) => {
              setSelectedId(id);
              requestAnimationFrame(() => detail.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
            }}
          />
          <div className="mt-4">
            <RoomLegend labels={labels} />
          </div>
        </div>
        <div ref={detail} aria-live="polite" className="scroll-mt-20">
          <RoomCard room={selected} state={selected.state} template={template} subdomain={subdomain} newTab={newTab} />
        </div>
      </div>
    </>
  );
}
