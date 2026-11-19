"use client";

import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-error-message";
import { AuthShell, AuthToast } from "@/components/ui/AuthShell";

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [authenticated, setAuthenticated] = useState(false);

  const supabase = createClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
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
      setMessage("Login berhasil. Mengalihkan ke dashboard...");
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
      title="Selamat Datang Kembali"
      subtitle="Masukkan email dan kata sandi untuk mengakses akun Anda."
      aside={{
        title: "Kelola kos Anda dengan mudah, dari kamar sampai laporan.",
        text: "Masuk untuk mengakses dashboard dan mengelola kos Anda.",
      }}
      footer={
        <>
          Belum punya akun?{" "}
          <Link href="/register" className="font-semibold text-primary hover:underline">
            Daftar sekarang
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-gray-800">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            className="field"
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-gray-800">
            Kata Sandi
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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

      <AuthToast
        error={error}
        message={message}
        onClose={() => {
          setError(null);
          setMessage(null);
        }}
      />
    </AuthShell>
  );
}
