"use client";

import Link from "next/link";
import { useLinkStatus } from "next/link";
import { Loader2 } from "lucide-react";

/**
 * Tombol "Lengkapi Dokumen" dengan umpan balik instan saat navigasi masih tertahan.
 * useLinkStatus harus dipakai di turunan Link (dokumentasi Next.js 16).
 */
function PendingHint() {
  const { pending } = useLinkStatus();

  return (
    <>
      {/* Slot ukuran tetap agar tombol tidak bergeser saat indikator muncul. */}
      <span
        aria-hidden
        className={`inline-flex w-4 shrink-0 items-center justify-center transition-opacity duration-150 ${
          pending ? "opacity-100" : "opacity-0"
        }`}
      >
        <Loader2 className="size-4 animate-spin" />
      </span>
      <span role="status" aria-live="polite" className="sr-only">
        {pending ? "Membuka formulir perbaikan data kos..." : ""}
      </span>
    </>
  );
}

export function RevisionCtaLink({ href, className }: { href: string; className?: string }) {
  return (
    <Link href={href} className={className}>
      Lengkapi Dokumen
      <PendingHint />
    </Link>
  );
}
