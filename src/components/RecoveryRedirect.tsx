"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

const RESET_PATH = "/atur-sandi-baru";

/**
 * Tautan recovery dari email kadang mendarat di Site URL (dashboard), bukan di
 * halaman ganti sandi. Belokkan ke halaman ganti sandi untuk semua peran akun,
 * dengan tetap membawa parameter code/token_hash Supabase.
 */
export function RecoveryRedirect() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (pathname === RESET_PATH) return;

    const { search, hash } = window.location;
    const query = new URLSearchParams(search);
    const fragment = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : "");
    const type = query.get("type") ?? fragment.get("type");
    const isRecovery =
      type === "recovery" ||
      query.has("token_hash") ||
      fragment.has("token_hash") ||
      (query.has("code") && !pathname.startsWith("/auth/"));

    if (!isRecovery) return;

    router.replace(`${RESET_PATH}${search}${hash}`);
  }, [pathname, router]);

  return null;
}
