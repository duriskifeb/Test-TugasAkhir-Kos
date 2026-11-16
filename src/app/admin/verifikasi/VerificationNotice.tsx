"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, X, XCircle } from "lucide-react";

type Notice = {
  text: string;
  tone: "ok" | "error";
};

export function VerificationNotice({ notice }: { notice: Notice }) {
  const router = useRouter();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    router.replace("/admin/verifikasi", { scroll: false });
    const timeout = window.setTimeout(() => setVisible(false), 5000);
    return () => window.clearTimeout(timeout);
  }, [router]);

  if (!visible) return null;

  const isSuccess = notice.tone === "ok";

  return (
    <div
      role={isSuccess ? "status" : "alert"}
      className={`flex items-start justify-between gap-4 rounded-lg border p-4 text-sm font-medium ${
        isSuccess
          ? "border-green-200 bg-green-50 text-green-800"
          : "border-red-200 bg-red-50 text-red-800"
      }`}
    >
      <div className="flex items-start gap-2">
        {isSuccess ? (
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
        ) : (
          <XCircle className="mt-0.5 size-4 shrink-0" />
        )}
        <span>{notice.text}</span>
      </div>
      <button
        type="button"
        aria-label="Tutup notifikasi"
        onClick={() => setVisible(false)}
        className="shrink-0 rounded p-0.5 hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
