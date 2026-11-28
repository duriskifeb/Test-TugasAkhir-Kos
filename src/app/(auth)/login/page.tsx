"use client";

import Image from "next/image";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-error-message";
import { AuthShell } from "@/components/ui/AuthShell";

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [authenticated, setAuthenticated] = useState(false);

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
        .select("role")
        .eq("id", signInData.user.id)
        .maybeSingle();

      if (profileError) {
        console.error("Gagal membaca role profil setelah login:", profileError);
        setError("Login berhasil, tetapi profil akun gagal dimuat. Coba muat ulang halaman atau hubungi administrator.");
        return;
      }

      const finalRole = profile?.role || signInData.user.user_metadata?.role;
      if (finalRole === "admin") {
        redirectUrl = "/admin/dashboard";
      } else if (finalRole === "renter") {
        redirectUrl = "/renter/dashboard";
      } else if (finalRole !== "owner" && finalRole !== "staff") {
        console.error("Role akun tidak dikenali setelah login:", finalRole);
        setError("Login berhasil, tetapi peran akun belum terdaftar dengan benar. Hubungi administrator.");
        return;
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
          <span className="block whitespace-nowrap text-[1.4rem] sm:text-4xl">Selamat Datang Kembali</span>
        </>
      }
      subtitle="Masukkan email dan kata sandi untuk mengakses akun Anda."
      footer={
        <>
          Belum punya akun?{" "}
          <Link href="/register" className="font-semibold text-primary hover:underline">
            Daftar sekarang
          </Link>
        </>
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

        <button type="submit" disabled={loading || authenticated} className="btn btn-primary btn-lg w-full">
          {loading ? "Memproses..." : authenticated ? "Mengalihkan..." : "Masuk"}
        </button>
      </form>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm leading-relaxed text-red-700">
          {error}
        </div>
      )}
    </AuthShell>
  );
}
