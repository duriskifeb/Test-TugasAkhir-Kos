"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Ban, CheckCircle2, Filter, Menu, ShieldAlert } from "lucide-react";
import { toggleSuspend } from "./actions";
import { ConfirmStatusToggle } from "@/components/admin/ConfirmStatusToggle";
import type { AccountRow } from "./accounts";

type ColumnKey = "full_name" | "email" | "phone" | "role" | "kos" | "is_suspended" | "actions";
type SortDirection = "asc" | "desc";
type AccountFilter = "all" | "active" | "suspended";

type Column = {
  key: ColumnKey;
  label: string;
};

type ColumnWidths = Record<ColumnKey, number>;

const columns: Column[] = [
  { key: "full_name", label: "Nama Lengkap" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Telepon" },
  { key: "role", label: "Peran" },
  { key: "kos", label: "Kos" },
  { key: "is_suspended", label: "Status Akun" },
  { key: "actions", label: "Aksi" },
];

const initialColumnWidths: ColumnWidths = {
  full_name: 140,
  email: 200,
  phone: 130,
  role: 130,
  kos: 180,
  is_suspended: 170,
  actions: 130,
};

const minimumColumnWidths: ColumnWidths = {
  full_name: 120,
  email: 160,
  phone: 120,
  role: 120,
  kos: 150,
  is_suspended: 150,
  actions: 120,
};

function getSortValue(user: AccountRow, key: "full_name" | "email") {
  return (user[key] ?? "").trim();
}

export function AdminUsersTable({
  users,
  hasLoadError,
  searchQuery,
}: {
  users: AccountRow[];
  hasLoadError: boolean;
  searchQuery: string;
}) {
  const [openMenu, setOpenMenu] = useState<"full_name" | "email" | "actions" | null>(null);
  const [sort, setSort] = useState<{
    key: "full_name" | "email";
    direction: SortDirection;
  } | null>(null);
  const [accountFilter, setAccountFilter] = useState<AccountFilter>("all");
  const [columnWidths, setColumnWidths] = useState(initialColumnWidths);
  const resizeStart = useRef<{
    key: ColumnKey;
    startX: number;
    startWidth: number;
    pointerId: number;
  } | null>(null);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest("[data-user-table-menu]")) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenu(null);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const visibleUsers = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("id-ID");
    const filteredUsers = users.filter((user) => {
      const matchesAccount =
        accountFilter === "all" ||
        (accountFilter === "suspended" && user.is_suspended === true) ||
        (accountFilter === "active" && user.is_suspended !== true);
      const searchableText = [user.full_name, user.email, user.phone, user.kos]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("id-ID");
      return matchesAccount && (!query || searchableText.includes(query));
    });

    if (!sort) return filteredUsers;
    return [...filteredUsers].sort((a, b) => {
      const comparison = getSortValue(a, sort.key).localeCompare(
        getSortValue(b, sort.key),
        "id-ID",
        { sensitivity: "base" },
      );
      return sort.direction === "asc" ? comparison : -comparison;
    });
  }, [users, accountFilter, sort, searchQuery]);

  const startResize = (key: ColumnKey, event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeStart.current = {
      key,
      startX: event.clientX,
      startWidth: columnWidths[key],
      pointerId: event.pointerId,
    };
  };

  const resizeColumn = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = resizeStart.current;
    if (!start || start.pointerId !== event.pointerId) return;

    setColumnWidths((current) => ({
      ...current,
      [start.key]: Math.max(
        minimumColumnWidths[start.key],
        start.startWidth + event.clientX - start.startX,
      ),
    }));
  };

  const stopResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (resizeStart.current?.pointerId === event.pointerId) {
      resizeStart.current = null;
    }
  };

  const resizeColumnWithKeyboard = (
    key: ColumnKey,
    event: React.KeyboardEvent<HTMLDivElement>,
  ) => {
    const adjustment = event.key === "ArrowRight" ? 20 : event.key === "ArrowLeft" ? -20 : 0;
    if (adjustment === 0) return;

    event.preventDefault();
    setColumnWidths((current) => ({
      ...current,
      [key]: Math.max(minimumColumnWidths[key], current[key] + adjustment),
    }));
  };

  const selectSort = (key: "full_name" | "email", direction: SortDirection) => {
    setSort({ key, direction });
    setOpenMenu(null);
  };

  const setFilter = (filter: AccountFilter) => {
    setAccountFilter(filter);
    setOpenMenu(null);
  };

  const renderHeading = (column: Column) => {
    const sortableKey =
      column.key === "full_name" || column.key === "email" ? column.key : null;
    const isSortable = sortableKey !== null;
    const isSorted = isSortable && sort?.key === column.key;

    return (
      <th
        key={column.key}
        scope="col"
        className="relative border border-gray-300 px-3 py-3 font-semibold"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="whitespace-nowrap">{column.label}</span>
          {isSortable ? (
            <div className="relative" data-user-table-menu>
              <button
                type="button"
                aria-label={`Menu kolom ${column.label}`}
                aria-haspopup="menu"
                aria-expanded={openMenu === column.key}
                onClick={() =>
                  setOpenMenu(openMenu === column.key ? null : sortableKey)
                }
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-gray-200 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Menu className="size-4" aria-hidden="true" />
              </button>
              {openMenu === column.key && (
                <div
                  role="menu"
                  aria-label={`Urutkan ${column.label}`}
                  className="absolute right-0 top-full z-20 mt-1 w-48 rounded-lg border border-gray-200 bg-white py-1 text-left shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => selectSort(sortableKey, "asc")}
                    className="flex w-full items-center gap-2 px-3 py-2 text-sm font-normal text-gray-700 hover:bg-gray-100"
                  >
                    <ArrowUp className="size-4" />
                    Sort Ascending
                    {isSorted && sort.direction === "asc" && <span className="ml-auto">✓</span>}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => selectSort(sortableKey, "desc")}
                    className="flex w-full items-center gap-2 px-3 py-2 text-sm font-normal text-gray-700 hover:bg-gray-100"
                  >
                    <ArrowDown className="size-4" />
                    Sort Descending
                    {isSorted && sort.direction === "desc" && <span className="ml-auto">✓</span>}
                  </button>
                </div>
              )}
            </div>
          ) : column.key === "actions" ? (
            <div className="relative" data-user-table-menu>
              <button
                type="button"
                aria-label="Filter status akun"
                aria-haspopup="menu"
                aria-expanded={openMenu === "actions"}
                onClick={() => setOpenMenu(openMenu === "actions" ? null : "actions")}
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-gray-200 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Filter className="size-4" aria-hidden="true" />
              </button>
              {openMenu === "actions" && (
                <div
                  role="menu"
                  aria-label="Filter status akun"
                  className="absolute right-0 top-full z-20 mt-1 w-48 rounded-lg border border-gray-200 bg-white py-1 text-left shadow-lg"
                >
                  {([
                    ["all", "Semua akun"],
                    ["active", "Active"],
                    ["suspended", "Suspended"],
                  ] as const).map(([filter, label]) => (
                    <button
                      key={filter}
                      type="button"
                      role="menuitemradio"
                      aria-checked={accountFilter === filter}
                      onClick={() => setFilter(filter)}
                      className="flex w-full items-center justify-between px-3 py-2 text-sm font-normal text-gray-700 hover:bg-gray-100"
                    >
                      {label}
                      {accountFilter === filter && <span aria-hidden="true">✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
        <div
          role="separator"
          aria-label={`Ubah lebar kolom ${column.label}`}
          aria-orientation="vertical"
          aria-valuemin={minimumColumnWidths[column.key]}
          aria-valuenow={columnWidths[column.key]}
          tabIndex={0}
          onPointerDown={(event) => startResize(column.key, event)}
          onPointerMove={resizeColumn}
          onPointerUp={stopResize}
          onPointerCancel={stopResize}
          onLostPointerCapture={stopResize}
          onKeyDown={(event) => resizeColumnWithKeyboard(column.key, event)}
          className="absolute right-0 top-0 z-10 h-full w-2 touch-none cursor-col-resize bg-transparent transition-colors hover:bg-primary/30 focus-visible:bg-primary/40 focus-visible:outline-none"
        />
      </th>
    );
  };

  const tableWidth = columns.reduce((total, column) => total + columnWidths[column.key], 0);

  return (
      <table
      className="min-w-full table-fixed border-collapse border border-gray-300 text-left text-sm text-gray-600"
      style={{ width: `${tableWidth}px` }}
    >
      <colgroup>
        {columns.map((column) => (
          <col key={column.key} style={{ width: `${columnWidths[column.key]}px` }} />
        ))}
      </colgroup>
      <thead className="border-b border-gray-200 bg-gray-50 text-gray-700">
        <tr>{columns.map(renderHeading)}</tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {visibleUsers.length > 0 ? (
          visibleUsers.map((user) => (
            <tr
              key={user.key}
              className={`transition-colors hover:bg-gray-50 ${user.is_suspended ? "bg-red-50/30" : ""}`}
            >
              <td className="break-words border border-gray-300 px-3 py-4 font-medium text-gray-900">
                {user.full_name || "Unknown"}
              </td>
              <td className="break-all border border-gray-300 px-3 py-4">{user.email || "-"}</td>
              <td className="break-words border border-gray-300 px-3 py-4">{user.phone || "-"}</td>
              <td className="border border-gray-300 px-3 py-4">
                <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${user.role === "Pemilik Kos" ? "bg-primary-soft text-primary" : "bg-amber-50 text-amber-800"}`}>
                  {user.role}
                </span>
              </td>
              <td className="break-words border border-gray-300 px-3 py-4">{user.kos}</td>
              <td className="whitespace-nowrap border border-gray-300 px-3 py-4">
                {user.pending ? (
                  <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                    Undangan menunggu
                  </span>
                ) : user.is_suspended ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700">
                    <Ban className="size-3.5" />
                    Suspended
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">
                    <CheckCircle2 className="size-3.5" />
                    Active
                  </span>
                )}
              </td>
              <td className="whitespace-nowrap border border-gray-300 px-3 py-4 text-right">
                {!user.id ? (
                  <span className="text-xs text-gray-600">Belum punya akun</span>
                ) : (
                <ConfirmStatusToggle
                  action={toggleSuspend}
                  fields={{ id: user.id, is_suspended: user.is_suspended ? "true" : "false" }}
                  checked={!user.is_suspended}
                  onLabel="Aktif"
                  offLabel="Suspended"
                  title={user.is_suspended ? `Pulihkan akun ${user.full_name ?? user.email ?? "pengguna ini"}?` : `Suspend akun ${user.full_name ?? user.email ?? "pengguna ini"}?`}
                  description={
                    user.is_suspended
                      ? "Akun bisa login lagi dan perannya kembali seperti semula."
                      : user.role === "Pemilik Kos"
                        ? "Akun tidak bisa login, halaman kosnya disembunyikan, dan tidak menerima booking baru. Data tidak dihapus."
                        : "Akun tidak bisa login dan tidak dihubungi penyewa. Data tidak dihapus."
                  }
                  confirmLabel={user.is_suspended ? "Pulihkan Akun" : "Suspend"}
                  destructive={!user.is_suspended}
                  ariaLabel={`${user.is_suspended ? "Pulihkan" : "Suspend"} akun ${user.full_name ?? user.email ?? "pengguna ini"}`}
                  onIcon={<CheckCircle2 className="size-3.5" />}
                  offIcon={<ShieldAlert className="size-3.5" />}
                />
                )}
              </td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan={columns.length} className="border border-gray-300 px-6 py-8 text-center text-gray-500">
              {hasLoadError
                ? "Data akun tidak dapat dimuat."
                : users.length === 0
                  ? "Belum ada akun terdaftar."
                  : searchQuery.trim()
                    ? "Tidak ada data yang cocok dengan pencarian."
                    : accountFilter === "suspended"
                      ? "Tidak ada akun yang disuspend."
                      : accountFilter === "active"
                        ? "Tidak ada akun aktif."
                        : "Tidak ada akun yang sesuai."}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}
