"use client";

import Image from "next/image";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-error-message";
import { AuthShell } from "@/components/ui/AuthShell";

export default function RegisterPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    phone?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  const supabase = createClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const nextErrors: {
      fullName?: string;
      phone?: string;
      email?: string;
      password?: string;
      confirmPassword?: string;
    } = {};

    if (!fullName.trim()) {
      nextErrors.fullName = "Nama lengkap wajib diisi.";
    }
    if (!phone.trim()) {
      nextErrors.phone = "Nomor telepon wajib diisi.";
    } else if (!/^[0-9+\-()\s]{8,}$/.test(phone.trim())) {
      nextErrors.phone = "Nomor telepon tidak valid.";
    }
    if (!email.trim()) {
      nextErrors.email = "Email wajib diisi.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Harap menggunakan @ pada alamat email.";
    } else if (!email.trim().toLowerCase().endsWith("@gmail.com")) {
      nextErrors.email = "Harap menggunakan email Google (@gmail.com).";
    }
    if (!password) {
      nextErrors.password = "Kata sandi wajib diisi.";
    } else if (password.length < 6) {
      nextErrors.password = "Kata sandi minimal 6 karakter.";
    }
    if (!confirmPassword) {
      nextErrors.confirmPassword = "Konfirmasi kata sandi wajib diisi.";
    } else if (password !== confirmPassword) {
      nextErrors.confirmPassword = "Konfirmasi kata sandi tidak cocok.";
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setLoading(true);

    try {
      const { data: invited, error: inviteError } = await supabase.rpc("is_staff_invited", {
        p_email: email.trim().toLowerCase(),
      });
      if (inviteError) {
        setError(
          inviteError.code === "PGRST202"
            ? "Pendaftaran belum siap karena pembaruan database belum diterapkan. Silakan hubungi pengelola aplikasi."
            : "Kami belum dapat memeriksa status undangan. Silakan coba lagi beberapa saat.",
        );
        return;
      }

      if (invited) {
        setError("Email ini sudah diundang sebagai pengelola kos. Silakan buka tautan undangan yang dikirim ke email Anda.");
        return;
      }

      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            full_name: fullName,
            phone: phone,
            role: "owner",
          },
        },
      });

      if (signUpError) {
        setError(getAuthErrorMessage(signUpError, "register"));
        return;
      }

      if (!signUpData.session) {
        setMessage("Akun berhasil dibuat. Silakan cek email untuk verifikasi sebelum masuk. Periksa juga folder spam.");
        return;
      }

      setMessage("Akun berhasil dibuat! Mengalihkan ke halaman masuk...");
      window.setTimeout(() => router.push("/login"), 1500);
    } catch (err: unknown) {
      setError(getAuthErrorMessage(err, "register"));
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
          <span>Buat Akun Baru</span>
        </>
      }
      subtitle="Isi data berikut untuk membuat akun Build Kos Anda."
      footer={
        <>
          Sudah punya akun?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Masuk sekarang
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="fullName" className="mb-1.5 block text-sm font-medium text-gray-800">
            Nama Lengkap
          </label>
          <input
            id="fullName"
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
              setError(null);
            }}
            aria-invalid={Boolean(fieldErrors.fullName)}
            aria-describedby={fieldErrors.fullName ? "fullName-error" : undefined}
            placeholder="Contoh: Rizky Febriyanto"
            className="field"
          />
          {fieldErrors.fullName && (
            <p id="fullName-error" role="alert" className="mt-1.5 text-xs leading-relaxed text-red-700">
              {fieldErrors.fullName}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="phone" className="mb-1.5 block text-sm font-medium text-gray-800">
            Nomor Telepon
          </label>
          <input
            id="phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setFieldErrors((prev) => ({ ...prev, phone: undefined }));
              setError(null);
            }}
            aria-invalid={Boolean(fieldErrors.phone)}
            aria-describedby={fieldErrors.phone ? "phone-error" : undefined}
            placeholder="Contoh: 08123456789"
            className="field"
          />
          {fieldErrors.phone && (
            <p id="phone-error" role="alert" className="mt-1.5 text-xs leading-relaxed text-red-700">
              {fieldErrors.phone}
            </p>
          )}
        </div>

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
            placeholder="nama@gmail.com"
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
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
                setError(null);
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "password-error" : undefined}
              placeholder="Minimal 6 karakter"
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
        </div>

        <div>
          <label htmlFor="confirmPassword" className="mb-1.5 block text-sm font-medium text-gray-800">
            Konfirmasi Kata Sandi
          </label>
          <div className="relative">
            <input
              id="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                setError(null);
              }}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={fieldErrors.confirmPassword ? "confirmPassword-error" : undefined}
              placeholder="Ulangi kata sandi"
              className="field pr-11"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              aria-label={showConfirmPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-900"
            >
              {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {fieldErrors.confirmPassword && (
            <p id="confirmPassword-error" role="alert" className="mt-1.5 text-xs leading-relaxed text-red-700">
              {fieldErrors.confirmPassword}
            </p>
          )}
        </div>

        <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full">
          {loading ? "Memproses..." : "Daftar"}
        </button>
      </form>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm leading-relaxed text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm leading-relaxed text-emerald-700">
          {message}
        </div>
      )}
    </AuthShell>
  );
}
