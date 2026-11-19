"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { returnTenantForRevision } from "./actions";

const sections = [
  ["data_kos", "Data kos dan alamat"],
  ["dokumen_sku", "Bukti SKU"],
  ["kamar", "Data kamar"],
  ["foto_fasilitas", "Foto dan fasilitas"],
  ["peraturan_deskripsi", "Peraturan dan deskripsi"],
] as const;

export function ReturnForRevisionButton({ tenantId, tenantName }: { tenantId: string; tenantName: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Kembalikan ${tenantName} untuk dilengkapi`}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-800 hover:bg-orange-100"
      >
        <RotateCcw className="size-3.5" />
        Kembalikan
      </button>
      {open && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-gray-900/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <form
            action={returnTenantForRevision}
            className="w-full max-w-lg space-y-4 rounded-xl bg-white p-5 shadow-xl"
            aria-labelledby={`revision-title-${tenantId}`}
          >
            <input type="hidden" name="id" value={tenantId} />
            <div>
              <h2 id={`revision-title-${tenantId}`} className="text-lg font-bold text-gray-900">
                Kembalikan data {tenantName}
              </h2>
              <p className="mt-1 text-sm text-gray-600">Pilih bagian yang perlu diperbaiki dan tulis instruksi untuk pemilik.</p>
            </div>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-semibold text-gray-800">Bagian yang perlu diperbaiki</legend>
              {sections.map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" name="fields" value={value} className="size-4 rounded border-gray-300 text-primary" />
                  {label}
                </label>
              ))}
            </fieldset>
            <label className="block text-sm font-semibold text-gray-800" htmlFor={`revision-note-${tenantId}`}>
              Catatan perbaikan <span className="font-normal text-gray-500">(wajib, minimal 8 karakter)</span>
            </label>
            <textarea
              id={`revision-note-${tenantId}`}
              name="note"
              required
              minLength={8}
              maxLength={1000}
              rows={4}
              className="field"
              placeholder="Contoh: Mohon sesuaikan alamat dengan dokumen SKU dan unggah foto tampak depan yang jelas."
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="btn btn-secondary">
                Batal
              </button>
              <button type="submit" className="btn border border-orange-300 bg-orange-600 text-white hover:bg-orange-700">
                Kirim ke Pemilik
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
