"use client";

import type { ButtonHTMLAttributes, Ref } from "react";
import { statusClass, statusIcon } from "@/components/landing/RoomBoard";
import type { TileStatus } from "@/components/ui/StatusTile";
import { MAP_COLUMNS, mapWindow, type Floor, type MapPosition } from "@/lib/room-map";

export type MapTile = MapPosition & { status: TileStatus; label: string; caption: string };

type TileProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & { room: MapTile; selected?: boolean; ref?: Ref<HTMLButtonElement> };

/** Satu kotak kamar, tampilannya sama dengan demo denah di halaman awal. */
export function TileButton({ room, selected = false, className = "", ...props }: TileProps) {
  const Icon = statusIcon[room.status];
  return (
    <button
      type="button"
      {...props}
      aria-pressed={selected}
      aria-label={`${room.name}, ${room.label.toLowerCase()}`}
      className={`flex min-w-0 flex-col items-center gap-1 rounded-lg border px-0.5 py-3 transition-colors select-none active:scale-[0.98] sm:px-1 ${statusClass[room.status]} ${
        selected ? "outline-2 outline-offset-2 outline-gray-900" : ""
      } ${className}`}
    >
      <Icon aria-hidden className="size-5" strokeWidth={1.75} />
      <span className="line-clamp-2 w-full text-center text-xs font-bold break-words">{room.name}</span>
      <span className="w-full truncate text-center text-xs">{room.caption}</span>
    </button>
  );
}

/** Denah kamar per lantai untuk dilihat. Menyusunnya ada di ArrangeBoard. */
export function RoomMap({ floors, selected, onSelect }: { floors: Floor<MapTile>[]; selected: string | null; onSelect: (id: string) => void }) {
  const { start, count } = mapWindow(floors);

  return (
    <div className="space-y-4">
      {floors.map(({ floor, cells }) => (
        <div key={floor}>
          <p className="mb-2 text-xs font-semibold text-gray-600">Lantai {floor}</p>
          {/* Denah yang lebih lebar dari layar digeser, bukan disusun ulang. */}
          <div className="overflow-x-auto p-1">
            <div className="grid gap-1 sm:gap-2" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`, minWidth: `${count * 2.6}rem` }}>
              {cells.map((room, i) => {
                const column = i % MAP_COLUMNS;
                if (column < start || column >= start + count) return null;
                // Baris yang sengaja dikosongkan tetap tampak sebagai jarak (lorong).
                if (!room) return <span key={`kosong-${i}`} aria-hidden className="min-h-8" />;
                return <TileButton key={room.id} room={room} selected={selected === room.id} onClick={() => onSelect(room.id)} />;
              })}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
