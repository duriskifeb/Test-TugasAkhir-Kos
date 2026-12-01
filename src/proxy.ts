import { NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { createServerClient } from "@supabase/ssr";

const RESET_PATH = "/atur-sandi-baru";

/**
 * Tautan recovery Supabase bisa mendarat di Site URL (/ atau /login) ketika
 * redirectTo belum terdaftar di Supabase. Karena user biasanya masih login,
 * aturan /login -> /dashboard menjadikan halaman ganti sandi tidak pernah tampil.
 * Deteksi lebih awal di sini agar semua peran akun dibelokkan ke halaman reset.
 */
function isRecoveryLink(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname === RESET_PATH || pathname.startsWith("/auth/")) return false;
  return (
    searchParams.get("type") === "recovery" ||
    searchParams.has("token_hash") ||
    searchParams.has("code")
  );
}

function sessionClient(request: NextRequest, response?: NextResponse) {
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookies) => cookies.forEach(({ name, value, options }) => response?.cookies.set(name, value, options)),
    },
  });
}

async function isSuspended(request: NextRequest, userId: string) {
  const { data } = await sessionClient(request).from("profiles").select("is_suspended").eq("id", userId).maybeSingle();
  return data?.is_suspended === true;
}

/** Mengakhiri semua sesi akun itu lalu mengarahkan ke halaman masuk dengan penjelasan. */
async function signOutBlocked(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname.startsWith("/renter") ? "?sebagai=penyewa&diblokir=1" : "?diblokir=1";
  // Di halaman masuk sendiri cukup keluarkan, tanpa mengalihkan lagi.
  const response = pathname === "/login" ? NextResponse.next() : NextResponse.redirect(url);
  await sessionClient(request, response).auth.signOut();
  // Jaga-jaga bila layanan login menolak permintaan keluar: cookie sesi tetap dibuang.
  request.cookies.getAll().forEach(({ name }) => name.startsWith("sb-") && response.cookies.delete(name));
  return response;
}

/**
 * Root Next.js Proxy (sebelumnya: Middleware).
 * Di Next.js 16, `middleware.ts` sudah deprecated → gunakan `proxy.ts`.
 *
 * Tugas:
 * 1. Me-refresh session Supabase di setiap request (agar token tidak expired)
 * 2. Melindungi route /dashboard — redirect ke /login jika belum login
 * 3. Redirect user yang sudah login dari /login ke /dashboard
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);
  const pathAwareRequest = new NextRequest(request, { headers: requestHeaders });
  const { supabaseResponse, user } = await updateSession(pathAwareRequest);

  // Akun yang disuspend admin dikeluarkan di halaman mana pun, termasuk yang masuk lewat Google.
  if (user && (await isSuspended(pathAwareRequest, user.id))) {
    return signOutBlocked(pathAwareRequest);
  }

  // Tautan ganti sandi harus menang sebelum aturan login/dashboard di bawah.
  if (isRecoveryLink(request)) {
    const resetUrl = request.nextUrl.clone();
    resetUrl.pathname = RESET_PATH;
    const resetResponse = NextResponse.redirect(resetUrl);
    supabaseResponse.cookies.getAll().forEach((cookie) => resetResponse.cookies.set(cookie));
    return resetResponse;
  }

  // Proteksi semua route di bawah /dashboard
  if (pathname.startsWith("/dashboard") && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  // Dashboard penyewa
  if (pathname.startsWith("/renter") && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "?sebagai=penyewa";
    return NextResponse.redirect(loginUrl);
  }

  // Redirect user yang sudah login dari halaman /login ke dashboard.
  // Pengecualian: tautan masuk penyewa selalu menampilkan form masuk.
  if (pathname === "/login" && user && request.nextUrl.searchParams.get("sebagai") !== "penyewa") {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    return NextResponse.redirect(dashboardUrl);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match semua request path kecuali:
     * - _next/static (file statis)
     * - _next/image (image optimization)
     * - favicon.ico
     * - File gambar (svg, png, jpg, dll)
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
