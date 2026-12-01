"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";
import { AdminUsersTable } from "./AdminUsersTable";
import type { AccountRow } from "./accounts";

const roleTabs = ["Semua", "Pemilik Kos", "Pengelola Kos"] as const;

export function AdminUsersClient({ users, hasLoadError }: { users: AccountRow[]; hasLoadError: boolean }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [role, setRole] = useState<(typeof roleTabs)[number]>("Semua");
  const shown = role === "Semua" ? users : users.filter((user) => user.role === role);

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
        <div className="min-w-0 shrink-0">
          <h1 className="text-2xl font-bold text-gray-900">Manajemen Pengguna</h1>
          <p className="mt-1 text-gray-500">
            Akun Pemilik Kos dan Pengelola Kos beserta kosnya.
          </p>
        </div>
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Cari nama, email, telepon, atau kos..."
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
      <div role="group" aria-label="Saring menurut peran" className="flex flex-wrap gap-2">
        {roleTabs.map((tab) => (
          <button
            key={tab}
            type="button"
            aria-pressed={role === tab}
            onClick={() => setRole(tab)}
            className={`rounded-lg border px-4 py-2 text-sm font-semibold ${
              role === tab ? "border-primary bg-primary-soft text-primary" : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"
            }`}
          >
            {tab} ({tab === "Semua" ? users.length : users.filter((user) => user.role === tab).length})
          </button>
        ))}
      </div>
      <div className="min-w-0 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto p-4 sm:p-5">
          <AdminUsersTable users={shown} hasLoadError={hasLoadError} searchQuery={searchQuery} />
        </div>
      </div>
    </>
  );
}
