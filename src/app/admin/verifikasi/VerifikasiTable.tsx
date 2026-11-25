"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Ban, CheckCircle2, Clock, Eye, Filter, Menu } from "lucide-react";
import { setTenantStatus } from "./actions";
import { ConfirmStatusToggle } from "@/components/admin/ConfirmStatusToggle";
import { ReturnForRevisionButton } from "./ReturnForRevisionButton";

type VerificationRow = {
  id: string;
  name: string;
  subdomain: string | null;
  status: string | null;
  created_at: string;
  owner: {
    full_name: string | null;
    email: string | null;
    phone: string | null;
  } | null;
};

type ColumnKey = "name" | "owner" | "contact" | "created_at" | "status" | "actions";
type SortDirection = "asc" | "desc";
type StatusFilter = "all" | "pending" | "revision" | "revoked" | "verified";

type Column = {
  key: ColumnKey;
  label: string;
};

type ColumnWidths = Record<ColumnKey, number>;

const initialColumns: Column[] = [
  { key: "name", label: "Nama Kos" },
  { key: "owner", label: "Pemilik" },
  { key: "contact", label: "Kontak" },
  { key: "created_at", label: "Tanggal Daftar" },
  { key: "status", label: "Status" },
  { key: "actions", label: "Aksi" },
];

const initialColumnWidths: ColumnWidths = {
  name: 200,
  owner: 180,
  contact: 200,
  created_at: 160,
  status: 220,
  actions: 460,
};

const minimumColumnWidths: ColumnWidths = {
  name: 140,
  owner: 120,
  contact: 160,
  created_at: 160,
  status: 180,
  actions: 420,
};

function getSortValue(row: VerificationRow, key: ColumnKey): string {
  switch (key) {
    case "name":
      return row.name;
    case "owner":
      return row.owner?.full_name ?? "";
    case "contact":
      return row.owner?.email ?? "";
    case "created_at":
      return row.created_at;
    case "status":
      if (row.status === "VERIFIED") return "Terverifikasi";
      if (row.status === "NEEDS_REVISION") return "Perlu Perbaikan";
      if (row.status === "REVOKED") return "Akses Dicabut";
      return "Menunggu Verifikasi";
    case "actions":
      return row.status === "VERIFIED" ? "Cabut Akses" : "Verifikasi";
  }
}

export function VerifikasiTable({ rows, searchQuery }: { rows: VerificationRow[]; searchQuery: string }) {
  const [openMenu, setOpenMenu] = useState<ColumnKey | null>(null);
  const [sort, setSort] = useState<{ key: ColumnKey; direction: SortDirection } | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [columnWidths, setColumnWidths] = useState(initialColumnWidths);
  const resizeStart = useRef<{
    key: ColumnKey;
    startX: number;
    startWidth: number;
    pointerId: number;
  } | null>(null);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest("[data-verification-column-menu]")) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const sortedRows = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("id-ID");
    const filteredRows = rows.filter((row) => {
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "pending" && row.status === "UNVERIFIED") ||
        (statusFilter === "revision" && row.status === "NEEDS_REVISION") ||
        (statusFilter === "revoked" && row.status === "REVOKED") ||
        (statusFilter === "verified" && row.status === "VERIFIED");
      const searchableText = [
        row.name,
        row.subdomain,
        row.owner?.full_name,
        row.owner?.email,
        row.owner?.phone,
      ].filter(Boolean).join(" ").toLocaleLowerCase("id-ID");
      return matchesStatus && (!query || searchableText.includes(query));
    });
    if (!sort) return filteredRows;
    return [...filteredRows].sort((a, b) => {
      const comparison =
        sort.key === "created_at"
          ? Date.parse(a.created_at) - Date.parse(b.created_at)
          : getSortValue(a, sort.key).localeCompare(getSortValue(b, sort.key), "id-ID", {
              sensitivity: "base",
            });
      return sort.direction === "asc" ? comparison : -comparison;
    });
  }, [rows, sort, statusFilter, searchQuery]);

  const selectSort = (key: ColumnKey, direction: SortDirection) => {
    setSort({ key, direction });
    setOpenMenu(null);
  };

  const selectStatusFilter = (filter: StatusFilter) => {
    setStatusFilter(filter);
    setOpenMenu(null);
  };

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

  const resizeColumnWithKeyboard = (key: ColumnKey, event: React.KeyboardEvent<HTMLDivElement>) => {
    const adjustment = event.key === "ArrowRight" ? 20 : event.key === "ArrowLeft" ? -20 : 0;
    if (adjustment === 0) return;

    event.preventDefault();
    setColumnWidths((current) => ({
      ...current,
      [key]: Math.max(
        minimumColumnWidths[key],
        current[key] + adjustment,
      ),
    }));
  };

  const renderHeading = (column: Column) => {
    const isSorted = sort?.key === column.key;
    const hasColumnMenu = column.key !== "status";

    return (
      <th
        key={column.key}
        scope="col"
        className="relative border border-gray-300 px-4 py-3 font-semibold first:pl-6 last:pr-6"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="whitespace-nowrap">{column.label}</span>
          {hasColumnMenu && column.key !== "actions" ? <div className="relative" data-verification-column-menu>
            <button
              type="button"
              aria-label={`Menu kolom ${column.label}`}
              aria-haspopup="menu"
              aria-expanded={openMenu === column.key}
              onClick={() => setOpenMenu(openMenu === column.key ? null : column.key)}
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-gray-200 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Menu className="size-4" aria-hidden="true" />
            </button>
            {openMenu === column.key && (
              <div
                role="menu"
                aria-label={`Aksi kolom ${column.label}`}
                className="absolute right-0 top-full z-20 mt-1 w-48 rounded-lg border border-gray-200 bg-white py-1 text-left shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => selectSort(column.key, "asc")}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm font-normal text-gray-700 hover:bg-gray-100"
                >
                  <ArrowUp className="size-4" />
                  {column.key === "created_at" ? "Oldest to Newest" : "Sort Ascending"}
                  {isSorted && sort.direction === "asc" && <span className="ml-auto">✓</span>}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => selectSort(column.key, "desc")}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm font-normal text-gray-700 hover:bg-gray-100"
                >
                  <ArrowDown className="size-4" />
                  {column.key === "created_at" ? "Newest to Oldest" : "Sort Descending"}
                  {isSorted && sort.direction === "desc" && <span className="ml-auto">✓</span>}
                </button>
              </div>
            )}
          </div> : column.key === "actions" ? (
            <div className="relative" data-verification-column-menu>
              <button
                type="button"
                aria-label="Filter status verifikasi"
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
                  aria-label="Filter status verifikasi"
                  className="absolute right-0 top-full z-20 mt-1 w-52 rounded-lg border border-gray-200 bg-white py-1 text-left shadow-lg"
                >
                  {([
                    ["all", "Semua status"],
                    ["pending", "Menunggu verifikasi"],
                    ["revision", "Perlu perbaikan"],
                    ["revoked", "Akses dicabut"],
                    ["verified", "Sudah diverifikasi"],
                  ] as const).map(([filter, label]) => (
                    <button
                      key={filter}
                      type="button"
                      role="menuitemradio"
                      aria-checked={statusFilter === filter}
                      onClick={() => selectStatusFilter(filter)}
                      className="flex w-full items-center justify-between px-3 py-2 text-sm font-normal text-gray-700 hover:bg-gray-100"
                    >
                      {label}
                      {statusFilter === filter && <span aria-hidden="true">✓</span>}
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

  const tableWidth = initialColumns.reduce(
    (total, column) => total + columnWidths[column.key],
    0,
  );

  return (
    <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain">
    <table
      className="table-fixed border-collapse border border-gray-300 text-left text-sm text-gray-600"
      style={{ width: `${tableWidth}px` }}
    >
      <colgroup>
        {initialColumns.map((column) => (
          <col key={column.key} style={{ width: `${columnWidths[column.key]}px` }} />
        ))}
      </colgroup>
      <thead className="border-b border-gray-200 bg-gray-50 text-gray-700">
        <tr>{initialColumns.map(renderHeading)}</tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {sortedRows.length > 0 ? (
          sortedRows.map((bh) => {
            const verified = bh.status === "VERIFIED";
            const revoked = bh.status === "REVOKED";
            return (
              <tr key={bh.id} className="transition-colors hover:bg-gray-50">
                <td className="break-words border border-gray-300 px-6 py-4 font-medium text-gray-900">
                  <div>{bh.name}</div>
                  <div className="mt-0.5 break-all text-xs text-gray-500">/kos/{bh.subdomain || "-"}</div>
                </td>
                <td className="break-words border border-gray-300 px-6 py-4">{bh.owner?.full_name || "Unknown"}</td>
                <td className="break-words border border-gray-300 px-6 py-4">
                  <div className="break-all">{bh.owner?.email || "-"}</div>
                  <div className="text-xs text-gray-500">{bh.owner?.phone || "-"}</div>
                </td>
                <td className="whitespace-nowrap border border-gray-300 px-6 py-4">
                  {new Date(bh.created_at).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </td>
                <td className="whitespace-nowrap border border-gray-300 px-6 py-4">
                  {verified ? (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">
                      <CheckCircle2 className="size-3.5" />
                      Terverifikasi
                    </span>
                  ) : bh.status === "NEEDS_REVISION" ? (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-800">
                      <Clock className="size-3.5" />
                      Perlu Perbaikan
                    </span>
                  ) : revoked ? (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700">
                      <Ban className="size-3.5" />
                      Akses Dicabut
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                      <Clock className="size-3.5" />
                      Menunggu Verifikasi
                    </span>
                  )}
                </td>
                <td className="min-w-0 border border-gray-300 px-4 py-4 align-middle">
                  <div className="flex min-w-0 items-center justify-end gap-1.5">
                    <Link
                      href={`/admin/verifikasi/${bh.id}`}
                      aria-label={`Periksa data ${bh.name}`}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      <Eye className="size-3.5" />
                      Periksa Data
                    </Link>
                    {bh.status !== "NEEDS_REVISION" ? (
                      <div className="min-w-0">
                        <ConfirmStatusToggle
                          action={setTenantStatus}
                          fields={{ id: bh.id, to: verified ? "REVOKED" : "VERIFIED" }}
                          checked={verified}
                          onLabel="Terverifikasi"
                          offLabel={revoked ? "Akses Dicabut" : "Verifikasi"}
                          title={verified ? `Cabut akses ${bh.name}?` : `Verifikasi ${bh.name}?`}
                          description={
                            verified
                              ? "Akses kos akan dicabut dan pemilik tidak bisa memakai dashboard sampai diverifikasi ulang."
                              : "Kos akan disetujui dan pemilik bisa memakai dashboard serta website kos."
                          }
                          confirmLabel={verified ? "Cabut Akses" : "Verifikasi"}
                          destructive={verified}
                          ariaLabel={`${verified ? "Cabut akses" : "Verifikasi"} ${bh.name}`}
                          onIcon={<CheckCircle2 className="size-3.5" />}
                          offIcon={revoked ? <Ban className="size-3.5" /> : undefined}
                        />
                      </div>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-2 text-xs font-semibold text-orange-800">
                        <Clock className="size-3.5" />
                        Menunggu Pemilik
                      </span>
                    )}
                    {bh.status === "UNVERIFIED" && (
                      <div className="shrink-0">
                        <ReturnForRevisionButton tenantId={bh.id} tenantName={bh.name} />
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            );
          })
        ) : (
          <tr>
            <td
              colSpan={initialColumns.length}
              className="border border-gray-300 px-6 py-8 text-center text-gray-500"
            >
              {searchQuery.trim()
                ? "Tidak ada data yang cocok dengan pencarian."
                : statusFilter === "all"
                  ? "Belum ada pendaftaran kos."
                  : "Tidak ada kos dengan status yang dipilih."}
            </td>
          </tr>
        )}
      </tbody>
    </table>
    </div>
  );
}
