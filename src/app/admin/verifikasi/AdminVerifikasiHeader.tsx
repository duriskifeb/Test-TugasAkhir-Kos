"use client";


import { Search, X } from "lucide-react";
import { VerificationQueuePopup } from "./VerificationQueuePopup";

type Props = {
  pending: number;
  needsRevision: number;
  revoked: number;
  searchQuery: string;
  onSearchChangeAction: (value: string) => void;
};

export function AdminVerifikasiHeader({ pending, needsRevision, revoked, searchQuery, onSearchChangeAction }: Props) {
  const updateSearch = (value: string) => onSearchChangeAction(value);

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
        <div className="min-w-0 shrink-0">
          <h1 className="text-2xl font-bold text-gray-900">Validasi Pemilik Kos</h1>
          <p className="mt-1 text-gray-500">Periksa data kos yang didaftarkan pemilik, lalu verifikasi.</p>
        </div>
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => updateSearch(event.target.value)}
            placeholder="Cari nama kos, pemilik, email, telepon, atau subdomain..."
            aria-label="Cari data verifikasi"
            className="field pl-10 pr-10"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => updateSearch("")}
              aria-label="Hapus pencarian"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-gray-500 hover:bg-gray-100"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>
      <VerificationQueuePopup pending={pending} needsRevision={needsRevision} revoked={revoked} />
    </>
  );
}
