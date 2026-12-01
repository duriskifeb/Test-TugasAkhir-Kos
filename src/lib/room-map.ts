/** Lebar papan denah. Posisi disimpan sebagai baris dan kolom, jadi sama di semua layar. */
export const MAP_COLUMNS = 10;
/** Kamar yang belum disusun berjajar sebanyak ini per baris. */
const AUTO_COLUMNS = 6;

export type MapPosition = { id: string; name: string; floor?: number | null; map_row?: number | null; map_col?: number | null };

/** cells berisi MAP_COLUMNS kotak per baris. */
export type Floor<T> = { floor: number; cells: (T | null)[] };

/** Susunan denah: posisi tersimpan dipakai dulu; kamar tanpa posisi (atau bentrok) mengisi kotak kosong urut nama. */
export function layoutRooms<T extends MapPosition>(rooms: T[]): Floor<T>[] {
  const floors = new Map<number, Map<number, T>>();
  const rest: T[] = [];
  const cellsOf = (room: T) => {
    const floor = room.floor ?? 1;
    if (!floors.has(floor)) floors.set(floor, new Map());
    return floors.get(floor)!;
  };

  for (const room of [...rooms].sort((a, b) => a.name.localeCompare(b.name, "id", { numeric: true }))) {
    const cells = cellsOf(room);
    const cell = room.map_row != null && room.map_col != null ? room.map_row * MAP_COLUMNS + room.map_col : null;
    if (cell !== null && !cells.has(cell)) cells.set(cell, room);
    else rest.push(room);
  }
  for (const room of rest) {
    const cells = cellsOf(room);
    let free = 0;
    while (cells.has(free) || free % MAP_COLUMNS >= AUTO_COLUMNS) free++;
    cells.set(free, room);
  }

  return [...floors]
    .sort(([a], [b]) => a - b)
    .map(([floor, cells]) => ({
      floor,
      cells: Array.from({ length: (Math.floor(Math.max(...cells.keys()) / MAP_COLUMNS) + 1) * MAP_COLUMNS }, (_, i) => cells.get(i) ?? null),
    }));
}

/** Kolom yang ditampilkan di luar mode susun: hanya yang terpakai, sama untuk semua lantai, paling sedikit enam. */
export function mapWindow(floors: Floor<unknown>[]): { start: number; count: number } {
  const used = floors.flatMap((floor) => floor.cells.flatMap((cell, i) => (cell ? [i % MAP_COLUMNS] : [])));
  if (!used.length) return { start: 0, count: AUTO_COLUMNS };
  const first = Math.min(...used);
  const count = Math.max(AUTO_COLUMNS, Math.max(...used) - first + 1);
  return { start: Math.min(first, MAP_COLUMNS - count), count };
}

/**
 * Nomor atau nama kamar yang ditulis pemilik: dipisah koma, boleh rentang ("101-120", "A1-A5").
 * Sistem tidak menambahkan apa pun di belakang nama.
 */
export function parseRoomNames(input: string): { names: string[]; error?: string } {
  const names: string[] = [];
  const fail = (error: string) => ({ names: [], error });

  for (const raw of input.split(/[,;\n]+/)) {
    const part = raw.trim();
    if (!part) continue;
    const range = part.match(/^(.*?)(\d+)\s*-\s*(?:\1)?(\d+)$/);
    if (range && Number(range[3]) > Number(range[2])) {
      const [, prefix, from, to] = range;
      if (Number(to) - Number(from) >= 100) return fail(`Rentang ${part} lebih dari 100 kamar.`);
      for (let n = Number(from); n <= Number(to); n++) names.push(prefix + String(n).padStart(from.length, "0"));
    } else {
      names.push(part);
    }
  }

  if (!names.length) return fail("Isi nomor atau nama kamar.");
  if (names.length > 100) return fail("Paling banyak 100 kamar sekali isi.");
  if (names.some((name) => name.length > 60)) return fail("Satu nomor kamar paling panjang 60 huruf.");
  const twice = names.find((name, i) => names.findIndex((other) => other.toLowerCase() === name.toLowerCase()) !== i);
  if (twice) return fail(`Nomor ${twice} ditulis dua kali.`);
  return { names };
}

type Typed = {
  room_type: string | null;
  price: number;
  tenant_type: string | null;
  size_length: number | null;
  size_width: number | null;
  facilities: unknown;
};

export const facilityList = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : []);

/** Kamar dikelompokkan menjadi tipe: nama tipe, harga, tipe penyewa, ukuran, dan fasilitasnya sama. */
export function groupByType<T extends Typed>(rooms: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const room of rooms) {
    const key = JSON.stringify([room.room_type, Number(room.price), room.tenant_type, room.size_length, room.size_width, [...facilityList(room.facilities)].sort()]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(room);
  }
  return [...groups.values()];
}
