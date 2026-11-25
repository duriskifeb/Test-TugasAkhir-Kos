"use client";

import { useActionState, useId, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";

type FormAction = (formData: FormData) => void | Promise<void>;
type ToggleState = { error: string | null };

const initialState: ToggleState = { error: null };

function isRedirectError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

/**
 * Toggle status dengan dialog konfirmasi. Server Action tetap dijalankan lewat
 * form action, sehingga redirect/revalidatePath dan pengecekan admin di action
 * berperilaku sama seperti tombol lama.
 */
export function ConfirmStatusToggle({
  action,
  fields,
  checked,
  onLabel,
  offLabel,
  title,
  description,
  confirmLabel,
  destructive,
  ariaLabel,
  onIcon,
  offIcon,
}: {
  action: FormAction;
  fields: Record<string, string>;
  checked: boolean;
  onLabel: string;
  offLabel: string;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  ariaLabel: string;
  onIcon?: ReactNode;
  offIcon?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();

  const runAction = async (_previous: ToggleState, formData: FormData): Promise<ToggleState> => {
    try {
      await action(formData);
      setOpen(false);
      return { error: null };
    } catch (error) {
      // redirect() dari Server Action ditangani router Next.js, bukan error UI.
      if (isRedirectError(error)) throw error;
      return {
        error: error instanceof Error ? error.message : "Gagal memperbarui status. Silakan coba lagi.",
      };
    }
  };

  const [state, formAction, pending] = useActionState(runAction, initialState);

  return (
    <>
      <div className="flex min-w-0 max-w-full items-center justify-end gap-2">
        <span
          className={`inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold ${
            checked ? "text-green-700" : "text-gray-600"
          }`}
          title={checked ? onLabel : offLabel}
        >
          {checked ? onIcon : offIcon}
          <span className="min-w-0 truncate">{checked ? onLabel : offLabel}</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={ariaLabel}
          onClick={() => setOpen(true)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            checked ? "bg-primary" : "bg-gray-300"
          }`}
        >
          <span
            className={`inline-block size-5 transform rounded-full bg-white shadow transition-transform ${
              checked ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-gray-900/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl"
          >
            <div>
              <h2 id={titleId} className="text-lg font-bold text-gray-900">
                {title}
              </h2>
              <p className="mt-1 text-sm text-gray-600">{description}</p>
            </div>
            {state.error && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
                {state.error}
              </p>
            )}
            <form action={formAction} className="flex justify-end gap-2">
              {Object.entries(fields).map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))}
              <button type="button" onClick={() => setOpen(false)} className="btn btn-secondary">
                Batal
              </button>
              <button
                type="submit"
                disabled={pending}
                className={`inline-flex min-w-24 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  destructive ? "bg-red-600 hover:bg-red-700" : "bg-primary hover:bg-primary-hover"
                }`}
              >
                {pending && <Loader2 className="size-3.5 animate-spin" />}
                {pending ? "Memproses..." : confirmLabel}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
