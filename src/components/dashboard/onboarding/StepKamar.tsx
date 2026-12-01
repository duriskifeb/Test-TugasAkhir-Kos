"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { RupiahInput } from "@/components/ui/RupiahInput";
import { facilityGroups, formatSize, quickSizes, roomGroupIds, sizeOptions, tenantTypeLabel, type FacilityGroup, type TenantType } from "@/lib/kos-options";
import { parseRoomNames } from "@/lib/room-map";
import { Choice, Field, Group } from "./fields";
import { emptyRoomType, roomCount, type RoomTypeForm, type StepProps } from "./types";

const tenantTypes: TenantType[] = ["putra", "putri", "campur"];
const sizeLabel = (n: number) => String(n).replace(".", ",");
const roomGroups = facilityGroups.filter((group) => roomGroupIds.includes(group.id));

function toggled(list: string[], group: FacilityGroup, item: string): string[] {
  if (list.includes(item)) return list.filter((f) => f !== item);
  const opposite = group.opposites?.[item];
  return [...list.filter((f) => f !== opposite), item];
}

/** Nomor kamar ditambahkan ke daftar lewat tombol; nilainya tetap teks dipisah koma yang dibaca parseRoomNames. */
function RoomNumbers({ id, value, onChange }: { id: string; value: string; onChange: (rooms: string) => void }) {
  const [draft, setDraft] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const [error, setError] = useState("");
  const names = value.trim() ? parseRoomNames(value).names : [];

  const add = (text: string) => {
    const next = parseRoomNames(value.trim() ? `${value}, ${text}` : text);
    setError(next.error ?? "");
    if (!next.error) onChange(next.names.join(", "));
    return !next.error;
  };
  const addOne = () => {
    if (draft.trim() && add(draft)) setDraft("");
  };
  const addRange = () => {
    const text = `${range.from.trim()}-${range.to.trim()}`;
    const made = parseRoomNames(text);
    if (made.error || made.names.length < 2) setError(made.error ?? "Isi dari nomor kecil ke besar, misalnya 101 sampai 120.");
    else if (add(text)) setRange({ from: "", to: "" });
  };
  const onEnter = (action: () => void) => (e: React.KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    action();
  };

  return (
    <Field id={id} label="Nomor Kamar" hint="Tulis satu nomor atau nama seperti di pintu kamar, lalu tekan Tambah kamar.">
      <div className="flex gap-2">
        {/* onBlur: nomor yang sudah diketik tidak hilang bila pemilik langsung menekan Lanjut. */}
        <input
          id={id}
          type="text"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setError("");
          }}
          onKeyDown={onEnter(addOne)}
          onBlur={addOne}
          placeholder="Contoh: 101"
          aria-describedby={`${id}-hint`}
          autoComplete="off"
          className="field min-w-0 flex-1"
        />
        <button type="button" onClick={addOne} className="btn btn-secondary shrink-0">
          <Plus className="size-4" aria-hidden />
          Tambah kamar
        </button>
      </div>
      {error && <p role="alert" className="mt-1.5 text-sm font-semibold text-red-700">{error}</p>}

      <div aria-live="polite" className="mt-3 flex min-h-9 flex-wrap items-center gap-2">
        {names.length === 0 ? (
          <p className="text-sm text-gray-600">Belum ada kamar di daftar.</p>
        ) : (
          <>
            <p className="text-sm font-semibold text-primary">{names.length} kamar:</p>
            <ul aria-label="Daftar nomor kamar" className="contents">
              {names.map((name) => (
                <li key={name}>
                  <button
                    type="button"
                    aria-label={`Hapus kamar ${name}`}
                    onClick={() => {
                      setError("");
                      onChange(names.filter((other) => other !== name).join(", "));
                    }}
                    className="flex h-9 items-center gap-2 rounded-lg border border-primary bg-primary-soft px-3 text-sm font-medium text-primary"
                  >
                    {name}
                    <span aria-hidden>&times;</span>
                  </button>
                </li>
              ))}
            </ul>
            {names.length > 1 && (
              <button type="button" onClick={() => onChange("")} className="text-sm font-semibold text-red-700 hover:underline">
                Hapus semua
              </button>
            )}
          </>
        )}
      </div>

      <details className="mt-3 rounded-lg border border-gray-200 p-3">
        <summary className="cursor-pointer text-sm font-semibold text-primary">Banyak kamar berurutan? Tambah sekaligus</summary>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          {(["from", "to"] as const).map((key) => (
            <label key={key} className="min-w-0 flex-1 basis-24 text-xs font-medium text-gray-700">
              {key === "from" ? "Dari nomor" : "Sampai nomor"}
              <input
                type="text"
                value={range[key]}
                onChange={(e) => {
                  setRange({ ...range, [key]: e.target.value });
                  setError("");
                }}
                onKeyDown={onEnter(addRange)}
                placeholder={key === "from" ? "101" : "110"}
                autoComplete="off"
                className="field mt-1"
              />
            </label>
          ))}
          <button type="button" onClick={addRange} disabled={!range.from.trim() || !range.to.trim()} className="btn btn-secondary">
            Tambah berurutan
          </button>
        </div>
      </details>
    </Field>
  );
}

function RoomTypeFields({
  index,
  value,
  only,
  onChange,
  onRemove,
}: {
  index: number;
  value: RoomTypeForm;
  only: boolean;
  onChange: (patch: Partial<RoomTypeForm>) => void;
  onRemove: () => void;
}) {
  const facilityChoices = (group: FacilityGroup) => (
    <Group key={group.id} legend={group.title} optional={!group.required}>
      <div className="flex flex-wrap gap-2">
        {group.items.map((item) => (
          <Choice
            key={item}
            type="checkbox"
            name={`ob-fac-${index}-${group.id}`}
            checked={value.facilities.includes(item)}
            onChange={() => onChange({ facilities: toggled(value.facilities, group, item) })}
          >
            {item}
          </Choice>
        ))}
      </div>
    </Group>
  );

  return (
    <section aria-label={`Tipe kamar ${index + 1}`} className="space-y-5 rounded-xl border border-gray-200 p-4">
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-semibold text-gray-900">Tipe {index + 1}</h4>
        {!only && (
          <button type="button" onClick={onRemove} className="flex items-center gap-1.5 text-sm font-semibold text-red-700 hover:underline">
            <Trash2 className="size-4" aria-hidden />
            Hapus tipe
          </button>
        )}
      </div>

      <Field id={`ob-roomtype-${index}`} label="Nama Tipe Kamar" optional={only} hint="Pembeda antar tipe, misalnya Standar atau VIP.">
        <input
          id={`ob-roomtype-${index}`}
          type="text"
          maxLength={40}
          value={value.type}
          onChange={(e) => onChange({ type: e.target.value })}
          placeholder="Contoh: Standar"
          className="field"
          autoComplete="off"
        />
      </Field>

      <Field id={`ob-price-${index}`} label="Harga Sewa Per Bulan">
        <RupiahInput id={`ob-price-${index}`} value={value.price} onChange={(price) => onChange({ price })} placeholder="1.500.000" className="sm:max-w-xs" />
      </Field>

      <RoomNumbers id={`ob-rooms-${index}`} value={value.rooms} onChange={(rooms) => onChange({ rooms })} />

      <Group legend="Tipe Penyewa yang Diperbolehkan" hint="Campur berarti kamar dapat disewa oleh putra maupun putri.">
        <div className="grid grid-cols-3 gap-2">
          {tenantTypes.map((tenant) => (
            <Choice key={tenant} type="radio" name={`ob-tenant-type-${index}`} checked={value.tenantType === tenant} onChange={() => onChange({ tenantType: tenant })}>
              {tenantTypeLabel[tenant]}
            </Choice>
          ))}
        </div>
      </Group>

      <Group legend="Ukuran Kamar">
        <div className="mb-2 flex flex-wrap gap-2">
          {quickSizes.map(([l, w]) => (
            <Choice
              key={`${l}x${w}`}
              type="radio"
              name={`ob-size-quick-${index}`}
              checked={value.sizeLength === l && value.sizeWidth === w}
              onChange={() => onChange({ sizeLength: l, sizeWidth: w })}
            >
              {formatSize(l, w)}
            </Choice>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {(["sizeLength", "sizeWidth"] as const).map((key, i) => (
            <label key={key} className="flex min-w-0 flex-1 items-center gap-2">
              {i === 1 && <span aria-hidden className="text-gray-600">×</span>}
              <span className="sr-only">{i === 0 ? "Panjang" : "Lebar"} kamar dalam meter</span>
              <select value={value[key]} onChange={(e) => onChange({ [key]: Number(e.target.value) })} className="field">
                {sizeOptions.map((n) => (
                  <option key={n} value={n}>{sizeLabel(n)}</option>
                ))}
              </select>
            </label>
          ))}
          <span className="shrink-0 text-sm text-gray-600">meter</span>
        </div>
      </Group>

      <div className="space-y-4">
        <p className="text-sm font-semibold text-gray-900">Fasilitas di Dalam Kamar</p>
        {roomGroups.filter((group) => group.required).map(facilityChoices)}
        <details className="rounded-lg border border-gray-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-primary">Fasilitas lainnya (perabot, hiburan)</summary>
          <div className="mt-3 space-y-4">{roomGroups.filter((group) => !group.required).map(facilityChoices)}</div>
        </details>
      </div>
    </section>
  );
}

export function StepKamar({ form, set, errors, revisionFields = [] }: StepProps) {
  const needsRevision = revisionFields.includes("kamar");
  const types = form.roomTypes;
  const last = types[types.length - 1];

  return (
    <div
      data-revision-field="kamar"
      tabIndex={-1}
      className={`space-y-6 ${needsRevision ? "rounded-xl border-2 border-orange-300 bg-orange-50/30 p-4" : ""}`}
    >
      {needsRevision && <p className="rounded-lg bg-orange-100 p-3 text-sm font-medium text-orange-900">Periksa dan perbaiki data kamar yang diminta.</p>}
      <p className="rounded-lg bg-primary-soft p-3 text-sm text-gray-800">
        Satu tipe adalah sekelompok kamar dengan harga dan fasilitas yang sama. Tambahkan tipe lain bila ada kamar yang berbeda.
        Semua kamar dibuat berstatus <strong>tersedia</strong>; penghuni yang sudah menempati ditambahkan lewat menu Penyewa.
      </p>

      {errors.roomTypes && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">{errors.roomTypes}</p>
      )}

      {types.map((value, index) => (
        <RoomTypeFields
          key={index}
          index={index}
          value={value}
          only={types.length === 1}
          onChange={(patch) => set({ roomTypes: types.map((t, i) => (i === index ? { ...t, ...patch } : t)) })}
          onRemove={() => set({ roomTypes: types.filter((_, i) => i !== index) })}
        />
      ))}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={types.length >= 20}
          onClick={() => set({ roomTypes: [...types, { ...emptyRoomType, tenantType: last.tenantType, sizeLength: last.sizeLength, sizeWidth: last.sizeWidth }] })}
          className="btn btn-secondary"
        >
          <Plus className="size-4" aria-hidden />
          Tambah tipe kamar
        </button>
        <p aria-live="polite" className="text-sm font-semibold text-gray-900">
          Total: {roomCount(types)} kamar <span className="font-normal text-gray-600">(maksimal 100)</span>
        </p>
      </div>
    </div>
  );
}
