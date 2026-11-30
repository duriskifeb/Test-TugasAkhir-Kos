import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_HOSTS = new Set([
  "maps.app.goo.gl",
  "goo.gl",
  "google.com",
  "www.google.com",
  "maps.google.com",
]);
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 5000;
const FAILURE_MESSAGE = "Tempel link panjang atau ketik koordinatnya.";

/** Hanya https dan host Google yang diizinkan, termasuk setiap tujuan redirect. */
function allowedUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (url.port && url.port !== "443") return null;
    if (url.username || url.password) return null;
    if (!ALLOWED_HOSTS.has(url.hostname.toLowerCase())) return null;
    return url;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Masuk terlebih dahulu untuk memasang titik." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: FAILURE_MESSAGE }, { status: 400 });
  }

  const rawUrl =
    typeof body === "object" && body !== null && "url" in body
      ? (body as { url?: unknown }).url
      : null;
  if (typeof rawUrl !== "string" || !rawUrl.trim() || rawUrl.length > 2000) {
    return NextResponse.json({ error: FAILURE_MESSAGE }, { status: 400 });
  }

  let current = allowedUrl(rawUrl.trim());
  if (!current) {
    return NextResponse.json({ error: FAILURE_MESSAGE }, { status: 400 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const response = await fetch(current, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
      });
      const location = response.headers.get("location");

      if (response.status >= 300 && response.status < 400 && location) {
        if (hop === MAX_REDIRECTS) {
          return NextResponse.json({ error: FAILURE_MESSAGE }, { status: 400 });
        }
        const next = allowedUrl(new URL(location, current).toString());
        if (!next) {
          return NextResponse.json({ error: FAILURE_MESSAGE }, { status: 400 });
        }
        current = next;
        continue;
      }

      if (!response.ok) {
        return NextResponse.json({ error: FAILURE_MESSAGE }, { status: 400 });
      }
      return NextResponse.json({ url: current.toString() });
    }
  } catch {
    return NextResponse.json({ error: FAILURE_MESSAGE }, { status: 400 });
  } finally {
    clearTimeout(timeout);
  }

  return NextResponse.json({ error: FAILURE_MESSAGE }, { status: 400 });
}
