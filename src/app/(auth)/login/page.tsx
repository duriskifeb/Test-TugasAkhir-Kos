"use client";

import Image from "next/image";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-error-message";
import { AuthShell } from "@/components/ui/AuthShell";
import { canRent } from "@/lib/rent";
import { BLOCKED_MESSAGE } from "@/lib/suspension";

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-4 shrink-0">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.94 23.94 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  // Masuk penyewa: tanpa daftar dan tanpa Google, karena akun penyewa dibuat saat memesan kamar.
  const asRenter = useSearchParams().get("sebagai") === "penyewa";
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [authenticated, setAuthenticated] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reason = params.get("diblokir") ? "blocked" : params.get("oauth_error");
    if (!reason) return;
    void Promise.resolve().then(() => {
      if (reason === "blocked") {
        setError(BLOCKED_MESSAGE);
      } else if (reason === "role") {
        setError("Akun Google berhasil masuk, tetapi peran akun belum terdaftar. Hubungi administrator.");
      } else if (reason === "cancelled") {
        setError("Proses login Google dibatalkan. Silakan coba lagi.");
      } else if (reason === "already") {
        setError(
          "Akun Google ini sudah digunakan. Silakan masuk memakai metode yang sama seperti sebelumnya, atau hubungi administrator jika ini bukan akun Anda.",
        );
      } else {
        setError("Sesi login Google gagal dibuat. Silakan coba lagi.");
      }
    });
  }, []);

  const supabase = createClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim()) {
      nextErrors.email = "Email wajib diisi.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Harap menggunakan @ pada alamat email.";
    }
    if (!password) {
      nextErrors.password = "Kata sandi wajib diisi.";
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setLoading(true);

    try {
      const { data: signInData, error: signInError } =
        await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });

      if (signInError) {
        setError(getAuthErrorMessage(signInError, "login"));
        return;
      }
      if (!signInData.user) {
        setError("Login belum berhasil. Akun tidak ditemukan dari respons layanan.");
        return;
      }

      let redirectUrl = "/dashboard";
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, is_suspended")
        .eq("id", signInData.user.id)
        .maybeSingle();

      if (profileError) {
        console.error("Gagal membaca role profil setelah login:", profileError);
        setError("Login berhasil, tetapi profil akun gagal dimuat. Coba muat ulang halaman atau hubungi administrator.");
        return;
      }

      if (profile?.is_suspended) {
        await supabase.auth.signOut();
        setError(BLOCKED_MESSAGE);
        return;
      }

      const storedRole = profile?.role || signInData.user.user_metadata?.role;
      // Akun register/Google tanpa peran yang dikenal dibawa sebagai pemilik kos.
      const finalRole =
        storedRole === "admin" ||
        storedRole === "owner" ||
        storedRole === "staff" ||
        storedRole === "renter"
          ? storedRole
          : "owner";

      if (asRenter && !(await canRent(supabase, finalRole))) {
        await supabase.auth.signOut();
        setError("Akun ini tidak bisa dipakai menyewa. Pengelola dan admin masuk lewat halaman masuk biasa.");
        return;
      }

      if (asRenter || finalRole === "renter") {
        redirectUrl = "/renter/dashboard";
      } else if (finalRole === "admin") {
        redirectUrl = "/admin/dashboard";
      }

      setAuthenticated(true);
      router.replace(redirectUrl);
      router.refresh();
    } catch (err: unknown) {
      console.error("Login gagal karena kesalahan tak terduga:", err);
      setError(getAuthErrorMessage(err, "login"));
    } finally {
      setLoading(false);
    }
  };

  async function handleGoogleLogin() {
    setError(null);
    setGoogleLoading(true);
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?flow=oauth`,
        },
      });
      if (oauthError) throw oauthError;
      // Browser akan dialihkan ke Google; loading sengaja tidak dimatikan.
    } catch (err: unknown) {
      setError(getAuthErrorMessage(err, "oauth"));
      setGoogleLoading(false);
    }
  }

  return (
    <AuthShell
      title={
        <>
          <Image
            src="/Icon-Build-Kos.png"
            alt=""
            width={48}
            height={48}
            className="mx-auto mb-3 size-12 object-contain"
          />
          <span className="block whitespace-nowrap text-[1.4rem] sm:text-4xl">{asRenter ? "Masuk Penyewa" : "Selamat Datang Kembali"}</span>
        </>
      }
      subtitle={asRenter ? "Pakai email dan kata sandi yang Anda buat saat memesan kamar." : "Masukkan email dan kata sandi untuk mengakses akun Anda."}
      footer={
        asRenter ? (
          <>
            Belum punya akun? Akun penyewa dibuat otomatis saat Anda memesan kamar.{" "}
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Masuk sebagai pengelola atau pemilik
            </Link>
          </>
        ) : (
          <>
            Belum punya akun?{" "}
            <Link href="/register" className="font-semibold text-primary hover:underline">
              Daftar sekarang
            </Link>
          </>
        )
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-gray-800">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setFieldErrors((prev) => ({ ...prev, email: undefined }));
              setError(null);
            }}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "email-error" : undefined}
            placeholder="nama@email.com"
            className="field"
          />
          {fieldErrors.email && (
            <p id="email-error" role="alert" className="mt-1.5 text-xs leading-relaxed text-red-700">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-gray-800">
            Kata Sandi
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
                setError(null);
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "password-error" : undefined}
              placeholder="Masukkan kata sandi"
              className="field pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-900"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {fieldErrors.password && (
            <p id="password-error" role="alert" className="mt-1.5 text-xs leading-relaxed text-red-700">
              {fieldErrors.password}
            </p>
          )}
          <div className="mt-2 text-right">
            <Link href="/lupa-sandi" className="text-sm font-semibold text-primary hover:underline">
              Lupa kata sandi?
            </Link>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || authenticated || googleLoading}
          className="btn btn-primary btn-lg w-full"
        >
          {loading ? "Memproses..." : authenticated ? "Mengalihkan..." : "Masuk"}
        </button>
      </form>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm leading-relaxed text-red-700">
          {error}
        </div>
      )}

      {!asRenter && (
        <>
      <div className="mt-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-gray-200" aria-hidden="true" />
        <span className="text-xs font-semibold text-gray-500">or</span>
        <span className="h-px flex-1 bg-gray-200" aria-hidden="true" />
      </div>

      <button
        type="button"
        onClick={handleGoogleLogin}
        disabled={loading || authenticated || googleLoading}
        className="btn btn-primary btn-lg mt-5 w-full"
      >
        <GoogleIcon />
        {googleLoading ? "Menghubungkan..." : "Masuk dengan Google"}
      </button>
        </>
      )}
    </AuthShell>
  );
}
