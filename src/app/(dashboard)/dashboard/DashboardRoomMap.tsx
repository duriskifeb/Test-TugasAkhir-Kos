"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { BedDouble, LayoutGrid, Loader2 } from "lucide-react";
import { RoomLegend, StatusBadge } from "@/components/landing/RoomBoard";
import { RoomMap, type MapTile } from "@/components/rooms/RoomMap";
import { tileStatusLabel, type TileStatus } from "@/components/ui/StatusTile";
import { rupiah, tanggal } from "@/lib/rent";
import { layoutRooms, MAP_COLUMNS, type Floor, type MapPosition } from "@/lib/room-map";
import { saveRoomMap, setRoomRepair } from "./actions";
import { ArrangeBoard } from "./ArrangeBoard";

export type DashboardRoom = MapPosition & {
  status: TileStatus;
  type: string;
  price: number;
  facilities: string[];
  renters: { name: string; phone: string | null; since: string; until: string | null; bill: { amount: number; due: string } | null }[];
  /** Pemesan yang buktinya menunggu persetujuan. */
  booker: string | null;
};

type Spot = { floor: number; cell: number };

const tile = (room: DashboardRoom): MapTile => ({
  id: room.id,
  name: room.name,
  floor: room.floor,
  map_row: room.map_row,
  map_col: room.map_col,
  status: room.status,
  label: tileStatusLabel[room.status],
  caption: (room.renters[0]?.name ?? room.booker)?.split(" ")[0] ?? tileStatusLabel[room.status],
});

/** Denah saat disusun: semua lantai sampai yang tertinggi, ditambah satu baris kosong sebagai tempat tujuan. */
function arrangeFloors(rooms: DashboardRoom[], spots: Record<string, Spot>, rowsWanted: Record<number, number>): Floor<MapTile>[] {
  const top = Math.max(1, ...Object.values(spots).map((s) => s.floor), ...Object.keys(rowsWanted).map(Number));
  return Array.from({ length: top }, (_, index) => {
    const floor = index + 1;
    const here = rooms.filter((room) => spots[room.id]?.floor === floor);
    const used = Math.floor(Math.max(-1, ...here.map((room) => spots[room.id].cell)) / MAP_COLUMNS) + 1;
    const rows = Math.max(used + 1, rowsWanted[floor] ?? 0);
    return {
      floor,
      cells: Array.from({ length: rows * MAP_COLUMNS }, (_, cell) => {
        const room = here.find((r) => spots[r.id].cell === cell);
        return room ? tile(room) : null;
      }),
    };
  });
}

export function DashboardRoomMap({ rooms, tenantId, canArrange }: { rooms: DashboardRoom[]; tenantId: string; canArrange: boolean }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [spots, setSpots] = useState<Record<string, Spot> | null>(null);
  const [rowsWanted, setRowsWanted] = useState<Record<number, number>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const arranging = spots !== null;
  const floors = arranging ? arrangeFloors(rooms, spots, rowsWanted) : layoutRooms(rooms.map(tile));
  const room = rooms.find((r) => r.id === selectedId);

  function startArranging() {
    const next: Record<string, Spot> = {};
    for (const { floor, cells } of layoutRooms(rooms)) cells.forEach((r, cell) => r && (next[r.id] = { floor, cell }));
    setSpots(next);
    setRowsWanted({});
    setPicked(null);
    setSelectedId(null);
    setMessage(null);
  }

  /** Memindahkan kamar; bila tujuannya terisi, keduanya bertukar. */
  function move(id: string, floor: number, cell: number) {
    setSpots((current) => {
      if (!current?.[id]) return current;
      const other = Object.keys(current).find((key) => key !== id && current[key].floor === floor && current[key].cell === cell);
      const next = { ...current, [id]: { floor, cell } };
      if (other) next[other] = current[id];
      return next;
    });
    setPicked(null);
  }

  /** Klik pertama memilih kamar, klik kedua menentukan tujuan. */
  function press(floor: number, cell: number, id: string | null) {
    if (picked) move(picked, floor, cell);
    else if (id) setPicked(id);
  }

  function run(action: () => Promise<{ error?: string }>, done?: () => void) {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      // Setelah await harus ditandai transisi lagi, supaya tampil bersamaan dengan data baru dari server.
      startTransition(() => {
        if (result.error) setMessage({ text: result.error, error: true });
        else done?.();
      });
    });
  }

  const save = () =>
    spots &&
    run(
      () =>
        saveRoomMap(
          tenantId,
          Object.entries(spots).map(([id, { floor, cell }]) => ({ id, floor, row: Math.floor(cell / MAP_COLUMNS), col: cell % MAP_COLUMNS })),
        ),
      () => {
        setSpots(null);
        setMessage({ text: "Denah tersimpan." });
      },
    );

  return (
    <>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-gray-900">Denah Hunian</h2>
          <p className="mt-1 text-sm text-gray-600">
            {arranging
              ? "Seret kamar ke kotak tujuan (di layar sentuh: tekan tahan dulu). Bisa juga klik kamar lalu klik tujuannya. Kotak kosong menjadi lorong, tangga, atau taman."
              : "Satu kotak mewakili satu kamar."}
          </p>
        </div>
        {canArrange && rooms.length > 0 && !arranging && (
          <button type="button" onClick={startArranging} className="btn btn-secondary">
            <LayoutGrid className="size-4" aria-hidden />
            Atur Denah
          </button>
        )}
        {arranging && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setSpots(null)} disabled={busy} className="btn btn-secondary">
              Batal
            </button>
            <button type="button" onClick={save} disabled={busy} className="btn btn-primary">
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Simpan Denah
            </button>
          </div>
        )}
      </div>

      {message && (
        <p role={message.error ? "alert" : "status"} className={`mb-4 text-sm font-semibold ${message.error ? "text-red-700" : "text-primary"}`}>
          {message.text}
        </p>
      )}

      {rooms.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center">
          <BedDouble className="mx-auto mb-3 size-8 text-gray-500" />
          <p className="font-semibold text-gray-900">Belum ada kamar</p>
          <p className="mt-1 text-sm text-gray-600">Tambahkan kamar pertama agar denah hunian muncul di sini.</p>
          <Link href="/dashboard/rooms" className="btn btn-primary mt-4">
            Kelola Kamar
          </Link>
        </div>
      ) : (
        <>
          {arranging ? (
            <ArrangeBoard
              floors={floors}
              picked={picked}
              onPress={press}
              onDrop={move}
              onAddRow={(floor, rows) => setRowsWanted((w) => ({ ...w, [floor]: rows + 1 }))}
            />
          ) : (
            <RoomMap floors={floors} selected={selectedId} onSelect={setSelectedId} />
          )}

          {arranging ? (
            floors.length < 20 && (
              <button type="button" onClick={() => setRowsWanted((w) => ({ ...w, [floors.length + 1]: 2 }))} className="btn btn-secondary mt-4">
                Tambah lantai
              </button>
            )
          ) : (
            <div aria-live="polite" className="mt-5 min-h-32 rounded-lg bg-gray-50 p-4 text-sm">
              {!room ? (
                <p className="text-gray-600">Pilih satu kamar untuk melihat harga, fasilitas, dan penghuninya.</p>
              ) : (
                <div className="space-y-3">
                  <div>
                    <p className="flex flex-wrap items-center gap-2 font-display text-base font-bold text-gray-900">
                      <StatusBadge status={room.status} />
                      {room.name}
                      <span className="text-sm font-medium text-gray-600">{tileStatusLabel[room.status]}</span>
                    </p>
                    <p className="mt-1 text-gray-700">
                      {room.type ? `${room.type} · ` : ""}
                      {rupiah(room.price)} per bulan
                    </p>
                    <p className="text-gray-600">{room.facilities.join(", ") || "Fasilitas belum diisi"}</p>
                  </div>

                  {room.renters.map((renter) => (
                    <div key={`${renter.name}-${renter.since}`} className="rounded-lg border border-gray-200 bg-white p-3">
                      <p className="font-semibold text-gray-900">
                        {renter.name}
                        {renter.phone ? <span className="font-normal text-gray-600"> · {renter.phone}</span> : null}
                      </p>
                      <p className="text-gray-600">
                        Masuk {tanggal(renter.since)}
                        {renter.until ? `, sewa sampai ${tanggal(renter.until)}` : ""}
                      </p>
                      <p className="text-gray-700">
                        {renter.bill ? `Tagihan ${rupiah(renter.bill.amount)} jatuh tempo ${tanggal(renter.bill.due)}` : "Tidak ada tagihan yang belum lunas."}
                      </p>
                    </div>
                  ))}
                  {room.booker && <p className="text-gray-700">Booking dari {room.booker} menunggu persetujuan.</p>}

                  <div className="flex flex-wrap gap-2">
                    <Link href={`/dashboard/rooms/${room.id}/edit`} className="btn btn-secondary">
                      Ubah kamar
                    </Link>
                    {room.booker && (
                      <Link href="/dashboard/bookings" className="btn btn-primary">
                        Lihat booking
                      </Link>
                    )}
                    {(room.status === "available" || room.status === "repair") && (
                      <button type="button" disabled={busy} onClick={() => run(() => setRoomRepair(room.id, room.status === "available"))} className="btn btn-secondary">
                        {room.status === "available" ? "Tandai perbaikan" : "Tandai selesai"}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="mt-4">
            <RoomLegend />
          </div>
        </>
      )}
    </>
  );
}
