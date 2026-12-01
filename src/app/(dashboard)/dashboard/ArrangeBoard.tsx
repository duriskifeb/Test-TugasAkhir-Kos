"use client";

import { useState, type ReactNode } from "react";
import { DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { TileButton, type MapTile } from "@/components/rooms/RoomMap";
import { MAP_COLUMNS, type Floor } from "@/lib/room-map";

type Props = {
  floors: Floor<MapTile>[];
  /** Kamar yang dipilih dengan klik, menunggu kotak tujuan. */
  picked: string | null;
  onPress: (floor: number, cell: number, id: string | null) => void;
  onDrop: (id: string, floor: number, cell: number) => void;
  onAddRow: (floor: number, rows: number) => void;
};

function Cell({ floor, cell, children }: { floor: number; cell: number; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `${floor}:${cell}` });
  return (
    <div ref={setNodeRef} className={`grid min-h-20 min-w-0 rounded-lg ${isOver ? "outline-2 outline-offset-1 outline-primary" : ""}`}>
      {children}
    </div>
  );
}

function DraggableTile({ room, selected, onClick }: { room: MapTile; selected: boolean; onClick: () => void }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: room.id });
  return (
    <TileButton
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      room={room}
      selected={selected}
      onClick={onClick}
      className={`cursor-grab touch-manipulation ${isDragging ? "opacity-40" : ""}`}
    />
  );
}

/** Papan susun denah: kamar diseret (mouse, atau tekan tahan di layar sentuh) atau diklik lalu klik tujuannya. */
export function ArrangeBoard({ floors, picked, onPress, onDrop, onAddRow }: Props) {
  const [dragged, setDragged] = useState<MapTile | null>(null);
  // Jarak dan jeda kecil supaya klik biasa dan menggulir layar tidak dianggap menyeret.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  return (
    <DndContext
      id="denah"
      sensors={sensors}
      collisionDetection={pointerWithin}
      accessibility={{
        screenReaderInstructions: { draggable: "Seret kamar ke kotak tujuan, atau klik kamar lalu klik kotak tujuannya." },
        announcements: {
          onDragStart: () => "Kamar diangkat.",
          onDragOver: () => undefined,
          onDragEnd: ({ over }) => (over ? "Kamar dipindahkan." : "Kamar dikembalikan."),
          onDragCancel: () => "Pemindahan dibatalkan.",
        },
      }}
      onDragStart={({ active }) => setDragged(floors.flatMap((f) => f.cells).find((room) => room?.id === active.id) ?? null)}
      onDragCancel={() => setDragged(null)}
      onDragEnd={({ active, over }) => {
        setDragged(null);
        if (!over) return;
        const [floor, cell] = String(over.id).split(":").map(Number);
        onDrop(String(active.id), floor, cell);
      }}
    >
      <div className="space-y-4">
        {floors.map(({ floor, cells }) => (
          <div key={floor}>
            <p className="mb-2 text-xs font-semibold text-gray-600">Lantai {floor}</p>
            <div className="overflow-x-auto p-1">
              <div className="grid min-w-[35rem] gap-1" style={{ gridTemplateColumns: `repeat(${MAP_COLUMNS}, minmax(0, 1fr))` }}>
                {cells.map((room, i) => (
                  <Cell key={room?.id ?? `kosong-${i}`} floor={floor} cell={i}>
                    {room ? (
                      <DraggableTile room={room} selected={picked === room.id} onClick={() => onPress(floor, i, room.id)} />
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPress(floor, i, null)}
                        aria-label={`Kotak kosong lantai ${floor}, baris ${Math.floor(i / MAP_COLUMNS) + 1}, kolom ${(i % MAP_COLUMNS) + 1}`}
                        className="rounded-lg border border-dashed border-gray-300 bg-gray-50 hover:border-primary hover:bg-primary-soft"
                      />
                    )}
                  </Cell>
                ))}
              </div>
            </div>
            <button type="button" onClick={() => onAddRow(floor, cells.length / MAP_COLUMNS)} className="mt-1 text-sm font-semibold text-primary hover:underline">
              + Tambah baris di lantai {floor}
            </button>
          </div>
        ))}
      </div>
      <DragOverlay>{dragged && <TileButton room={dragged} className="h-full w-full cursor-grabbing shadow-pop" />}</DragOverlay>
    </DndContext>
  );
}
