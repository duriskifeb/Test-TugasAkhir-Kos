"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";
import { AdminUsersTable } from "./AdminUsersTable";

type UserRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  is_suspended: boolean | null;
};

export function AdminUsersClient({ users, hasLoadError }: { users: UserRow[]; hasLoadError: boolean }) {
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
        <div className="min-w-0 shrink-0">
          <h1 className="text-2xl font-bold text-gray-900">Manajemen Pengguna</h1>
          <p className="mt-1 text-gray-500">
            Kelola akun Pemilik Kos, tangguhkan (suspend) jika ada pelanggaran.
          </p>
        </div>
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Cari nama, email, atau nomor telepon..."
            aria-label="Cari pengguna"
            className="field pl-10 pr-10"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Hapus pencarian"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-gray-500 hover:bg-gray-100"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>
      <div className="min-w-0 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto p-4 sm:p-5">
          <AdminUsersTable users={users} hasLoadError={hasLoadError} searchQuery={searchQuery} />
        </div>
      </div>
    </>
  );
}
