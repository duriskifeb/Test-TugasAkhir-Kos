"use client";

import { useState } from "react";
import { AdminVerifikasiHeader } from "./AdminVerifikasiHeader";
import { VerifikasiTable } from "./VerifikasiTable";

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

type Props = {
  rows: VerificationRow[];
  pending: number;
  needsRevision: number;
  revoked: number;
};

export function AdminVerifikasiClient({ rows, pending, needsRevision, revoked }: Props) {
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <>
      <AdminVerifikasiHeader
        pending={pending}
        needsRevision={needsRevision}
        revoked={revoked}
        searchQuery={searchQuery}
        onSearchChangeAction={setSearchQuery}
      />
      <div className="min-w-0 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="min-w-0 p-4 sm:p-5">
          <VerifikasiTable rows={rows} searchQuery={searchQuery} />
        </div>
      </div>
    </>
  );
}
