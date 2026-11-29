"use client";

import { useState } from "react";
import { Loader2, MailCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function ResetPasswordCard({ email }: { email: string }) {
  const [value, setValue] = useState(email);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const target = value.trim();
    if (!target) {
      setError("Harap masukkan alamat email.");
      return;
    }
    if (!target.includes("@")) {
      setError("Harap menggunakan @ pada alamat email.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(target, {
        redirectTo: `${window.location.origin}/atur-sandi-baru`,
      });
      if (resetError) throw resetError;
      setSent(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Tautan reset belum bisa dikirim. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-lg bg-primary-soft text-primary">
          <MailCheck className="size-5" aria-hidden />
        </span>
        <div>
          <h2 className="text-lg font-bold text-gray-900">Ganti Kata Sandi</h2>
          <p className="mt-0.5 text-sm text-gray-600">
            Kami kirim tautan reset ke email Anda. Lewat tautan itulah kata sandi baru dibuat.
          </p>
        </div>
      </div>

      {sent ? (
        <div role="status" className="mt-5 rounded-lg border border-primary-tint bg-primary-soft p-4 text-sm text-gray-800">
          <p className="font-semibold text-primary">Tautan reset sudah dikirim.</p>
          <p className="mt-1">
            Periksa kotak masuk <span className="font-medium">{value.trim()}</span> dan folder spam. Tautan berlaku
            untuk sementara waktu.
          </p>
          <button type="button" className="btn btn-secondary mt-3" onClick={() => setSent(false)}>
            Kirim ke email lain
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <div>
            <label htmlFor="reset-email" className="mb-1.5 block text-sm font-medium text-gray-800">
              Email akun
            </label>
            <input
              id="reset-email"
              type="email"
              autoComplete="email"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                if (error) setError(null);
              }}
              aria-invalid={error ? "true" : undefined}
              aria-describedby={error ? "reset-email-error" : undefined}
              className="field"
            />
            {error && (
              <p id="reset-email-error" role="alert" className="mt-1.5 text-sm text-red-700">
                {error}
              </p>
            )}
          </div>

          <button type="submit" disabled={loading} className="btn btn-primary">
            {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {loading ? "Mengirim..." : "Kirim Tautan Reset"}
          </button>
        </form>
      )}
    </section>
  );
}
