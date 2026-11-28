import type { ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2, X, XCircle } from "lucide-react";

export function AuthShell({
  title,
  subtitle,
  footer,
  children,
}: {
  title: ReactNode;
  subtitle: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="auth-shell flex min-h-dvh items-center justify-center px-5 py-10 lg:h-dvh lg:overflow-hidden lg:py-5">
      <div className="auth-form-panel flex w-full max-w-md flex-col">
        <div className="auth-form-content">
          <div>
            <div className="auth-form-scroll">
              <h1 className="text-center font-display text-3xl font-bold tracking-tight text-balance text-gray-900 sm:text-4xl">
                {title}
              </h1>
              <p className="mx-auto mt-3 max-w-sm text-center text-gray-600">{subtitle}</p>
              <div className="auth-form-fields mt-10">{children}</div>
              <p className="mt-6 text-center text-sm text-gray-600">{footer}</p>
            </div>
            <div className="auth-legal">
              <span>&copy; 2026 Build Kos</span>
              <span aria-hidden className="size-1 rounded-full bg-emerald-500" />
              <Link href="/kebijakan-privasi" className="hover:text-emerald-800 hover:underline">
                Kebijakan Privasi
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthToast({
  error,
  message,
  onClose,
}: {
  error: string | null;
  message: string | null;
  onClose: () => void;
}) {
  if (!error && !message) return null;
  return (
    <div className="fixed inset-x-4 top-4 z-50 sm:inset-x-auto sm:right-5 sm:top-5 sm:w-80">
      <div
        role={error ? "alert" : "status"}
        className={`flex items-start gap-3 rounded-xl border bg-white p-4 shadow-pop ${
          error ? "border-red-200" : "border-green-200"
        }`}
      >
        {error ? (
          <XCircle className="mt-0.5 size-5 shrink-0 text-red-600" />
        ) : (
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-green-600" />
        )}
        <p className="flex-1 text-sm text-gray-800">{error || message}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pemberitahuan"
          className="shrink-0 text-gray-500 hover:text-gray-900"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
