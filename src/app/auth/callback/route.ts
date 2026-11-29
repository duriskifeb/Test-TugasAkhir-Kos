import { createClient } from "@/lib/supabase/server";
import { NextResponse, type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const isOAuth = url.searchParams.get("flow") === "oauth";
  const supabase = await createClient();

  // Login Google memakai callback yang sama dengan undangan staf. Penanda
  // ?flow=oauth membedakan alurnya supaya Google tidak diarahkan ke halaman
  // "atur sandi baru" atau mengaktifkan undangan staf.
  if (isOAuth) {
    const providerError = url.searchParams.get("error");
    if (providerError) {
      const reason = /access_denied|cancel/i.test(providerError) ? "cancelled" : "session";
      return NextResponse.redirect(new URL(`/login?oauth_error=${reason}`, request.url));
    }

    if (!code) {
      return NextResponse.redirect(new URL("/login?oauth_error=session", request.url));
    }

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("Gagal menyelesaikan login Google:", error.message);
      const reason = /already|linked|exists/i.test(error.message) ? "already" : "session";
      return NextResponse.redirect(new URL(`/login?oauth_error=${reason}`, request.url));
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.redirect(new URL("/login?oauth_error=session", request.url));
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const metadataRole = user.user_metadata?.role;
    const role = profile?.role ?? (typeof metadataRole === "string" ? metadataRole : null);

    let target = "/dashboard";
    if (role === "admin") {
      target = "/admin/dashboard";
    } else if (role === "renter") {
      target = "/renter/dashboard";
    } else if (role !== "owner" && role !== "staff") {
      console.error("Role akun Google tidak dikenali:", role);
      return NextResponse.redirect(new URL("/login?oauth_error=role", request.url));
    }

    return NextResponse.redirect(new URL(target, request.url));
  }

  let verified = false;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      verified = true;
    } else {
      console.error("Gagal memverifikasi kode undangan staf:", error.message);
    }
  } else if (tokenHash && type === "invite") {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: "invite",
    });
    if (!error) {
      verified = true;
    } else {
      console.error("Gagal memverifikasi tautan undangan staf:", error.message);
    }
  }

  if (verified) {
    const { data: activated, error } = await supabase.rpc("activate_staff_invitation");
    if (error || !activated) {
      console.error(
        "Undangan terverifikasi, tetapi akses staf gagal diaktifkan:",
        error?.message ?? "Tidak ditemukan undangan untuk akun ini.",
      );
      return NextResponse.redirect(
        new URL("/atur-sandi-baru?invite_error=activation", request.url),
      );
    }

    return NextResponse.redirect(new URL("/atur-sandi-baru", request.url));
  }

  return NextResponse.redirect(new URL("/atur-sandi-baru", request.url));
}
