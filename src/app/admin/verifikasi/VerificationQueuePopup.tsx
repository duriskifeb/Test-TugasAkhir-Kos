"use client";

import { useEffect, useState } from "react";
import { Ban, CheckCircle2, Clock, X } from "lucide-react";

type Props = {
  pending: number;
  needsRevision: number;
  revoked: number;
};

export function VerificationQueuePopup({ pending, needsRevision, revoked }: Props) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!visible) return;
    const timeout = window.setTimeout(() => setVisible(false), 6000);
    return () => window.clearTimeout(timeout);
  }, [visible]);

  if (!visible) return null;

  const tone = pending > 0
    ? "border-amber-200 bg-amber-50 text-amber-900"
    : needsRevision > 0
      ? "border-orange-200 bg-orange-50 text-orange-900"
      : revoked > 0
        ? "border-red-200 bg-red-50 text-red-900"
        : "border-green-200 bg-green-50 text-green-900";
  const Icon = pending > 0 || needsRevision > 0
    ? Clock
    : revoked > 0
      ? Ban
      : CheckCircle2;
  const message = pending > 0
    ? `${pending} menunggu verifikasi`
    : needsRevision > 0
      ? `${needsRevision} perlu perbaikan`
      : revoked > 0
        ? `${revoked} akses dicabut`
        : "Semua sudah diverifikasi";

  return (
    <div className="fixed right-4 top-4 z-[60] w-[calc(100vw-2rem)] max-w-sm sm:right-6 sm:top-6">
      <div
        role="status"
        className={`flex min-h-[2.75rem] items-center gap-3 rounded-xl border px-4 py-2 text-sm font-semibold shadow-pop animate-in fade-in slide-in-from-top-2 ${tone}`}
      >
        <Icon className="size-5 shrink-0" />
        <span className="flex-1">{message}</span>
        <button
          type="button"
          aria-label="Tutup ringkasan antrean verifikasi"
          onClick={() => setVisible(false)}
          className="shrink-0 rounded p-0.5 hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
