import { BLOCKED_MESSAGE } from "@/lib/suspension";
type AuthErrorContext = "login" | "register" | "oauth";

function getErrorDetails(error: unknown): {
  code?: string;
  status?: number;
  message?: string;
} {
  if (typeof error !== "object" || error === null) return {};

  const details = error as { code?: unknown; status?: unknown; message?: unknown };
  return {
    code: typeof details.code === "string" ? details.code : undefined,
    status: typeof details.status === "number" ? details.status : undefined,
    message: typeof details.message === "string" ? details.message : undefined,
  };
}

export function getAuthErrorMessage(error: unknown, context: AuthErrorContext): string {
  const { code, status, message } = getErrorDetails(error);
  const detail = (message ?? "").toLowerCase();

  if (code === "user_banned" || /banned/.test(detail)) return BLOCKED_MESSAGE;

  if (context === "oauth") {
    if (/provider is not enabled|unsupported provider/i.test(detail)) {
      return "Login Google belum tersedia. Hubungi administrator untuk mengaktifkan provider Google.";
    }
    if (
      /already|linked|in use|exists/i.test(detail) ||
      code === "email_exists" ||
      code === "user_already_exists"
    ) {
      return "Akun Google ini sudah digunakan. Silakan masuk memakai metode yang sama seperti sebelumnya, atau hubungi administrator jika ini bukan akun Anda.";
    }
    if (/cancel|access_denied|popup/i.test(detail)) {
      return "Proses login Google dibatalkan. Silakan coba lagi.";
    }
    if (/redirect|callback/i.test(detail)) {
      return "Pengalihan login Google belum dikonfigurasi dengan benar. Hubungi administrator.";
    }
    if (/client|secret|credential/i.test(detail)) {
      return "Konfigurasi Google belum lengkap. Hubungi administrator.";
    }
    return "Login Google belum berhasil. Silakan coba lagi atau masuk memakai email dan kata sandi.";
  }

  if (/invalid login credentials|invalid credentials/i.test(detail)) {
    return "Email atau kata sandi salah. Periksa kembali lalu coba lagi.";
  }

  switch (code) {
    case "invalid_credentials":
      return "Email atau kata sandi salah. Periksa kembali lalu coba lagi.";
    case "email_not_confirmed":
      return "Email Anda belum diverifikasi. Silakan cek email dan klik tautan verifikasi sebelum masuk.";
    case "email_exists":
    case "user_already_exists":
      return "Email ini sudah terdaftar. Silakan masuk atau gunakan fitur lupa kata sandi.";
    case "weak_password":
      return "Kata sandi belum cukup kuat. Silakan gunakan kata sandi yang lebih kuat.";
    case "email_address_invalid":
      return "Format email tidak valid. Periksa kembali alamat email Anda.";
    case "over_request_rate_limit":
    case "too_many_requests":
      return "Terlalu banyak percobaan. Silakan tunggu beberapa saat sebelum mencoba lagi.";
    case "signup_disabled":
      return "Pendaftaran akun sedang dinonaktifkan. Silakan hubungi pengelola aplikasi.";
    case "user_banned":
      return "Akun Anda sedang dinonaktifkan. Silakan hubungi pengelola aplikasi.";
    case "validation_failed":
      return "Data yang dimasukkan belum sesuai. Periksa kembali formulir Anda.";
  }

  if (error instanceof TypeError || /network|fetch/i.test(message ?? "")) {
    return "Tidak dapat terhubung ke layanan. Periksa koneksi internet Anda lalu coba lagi.";
  }
  if (status === 429) {
    return "Terlalu banyak percobaan. Silakan tunggu beberapa saat sebelum mencoba lagi.";
  }
  if (status !== undefined && status >= 500) {
    return "Layanan sedang mengalami gangguan. Silakan coba lagi beberapa saat.";
  }

  return context === "login"
    ? "Login belum berhasil. Periksa data Anda dan coba lagi."
    : "Pendaftaran belum berhasil. Periksa data Anda dan coba lagi.";
}
