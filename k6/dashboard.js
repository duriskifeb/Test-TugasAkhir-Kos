// S3 — Uji beban halaman login dan dasbor owner dengan sesi terotentikasi, 25 VU
// (FR01, FR05, NFR03). Lihat docs/pengujian/PANDUAN-MENJALANKAN-PENGUJIAN.md.
//
// Cara menjalankan:
//   K6_OWNER_EMAIL=... K6_OWNER_PASSWORD=... \
//   K6_SUPABASE_URL=... K6_SUPABASE_ANON_KEY=... \
//   k6 run k6/dashboard.js --out json=k6/hasil-dashboard.json
//
// Kredensial hanya lewat env; tidak boleh ditulis di repo.
// Sesi login dibuat sekali di setup() lewat endpoint Supabase Auth, lalu cookie
// sesi (@supabase/ssr, cookieEncoding "base64url") dipasang pada tiap VU.
//
// KRITERIA (Tabel 3.6): tidak ada error 5xx. Waktu respons dicatat dan dianalisis
// pada Bab V, tanpa ambang kelulusan. Jangan mengubah batas berikut agar lulus.

import http from "k6/http";
import encoding from "k6/encoding";
import { check, sleep } from "k6";
import { Rate } from "k6/metrics";

const BASE_URL = __ENV.K6_BASE_URL || "https://www.buildkos.web.id";
const SUPABASE_URL = __ENV.K6_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = __ENV.K6_SUPABASE_ANON_KEY || "";
const OWNER_EMAIL = __ENV.K6_OWNER_EMAIL || "";
const OWNER_PASSWORD = __ENV.K6_OWNER_PASSWORD || "";

// 0 berarti tidak ada respons 5xx sama sekali.
const serverErrors = new Rate("server_errors_5xx");
// Menangkap juga pengalihan tak terduga (mis. sesi ditolak lalu diarahkan ke /login).
const dashboardErrors = new Rate("dashboard_errors");

export const options = {
  scenarios: {
    dashboard: {
      executor: "ramping-vus",
      exec: "dashboard",
      startVUs: 0,
      stages: [
        { duration: "1m", target: 25 }, // naik bertahap 0 → 25 VU
        { duration: "2m", target: 25 }, // tahan pada 25 VU
        { duration: "1m", target: 0 }, // turun bertahap
      ],
      gracefulRampDown: "10s",
    },
  },
  thresholds: {
    server_errors_5xx: ["rate==0"],
    dashboard_errors: ["rate==0"],
  },
};

/** base64url tanpa padding, sama seperti stringToBase64URL pada @supabase/ssr. */
function base64url(value) {
  return encoding
    .b64encode(value, "std")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Cookie sesi Supabase SSR.
 * Nilai = "base64-" + base64url(JSON sesi), dipecah per 3180 karakter
 * (MAX_CHUNK_SIZE @supabase/ssr) menjadi <key>.0, <key>.1, ...
 */
function authCookies(session) {
  const host = SUPABASE_URL.replace(/^https?:\/\//, "").split("/")[0];
  const ref = host.split(".")[0];
  const key = `sb-${ref}-auth-token`;
  const value = `base64-${base64url(JSON.stringify(session))}`;

  if (encodeURIComponent(value).length <= 3180) return [{ name: key, value }];

  const encoded = encodeURIComponent(value);
  const chunks = [];
  for (let i = 0, index = 0; i < encoded.length; i += 3180, index += 1) {
    chunks.push({
      name: `${key}.${index}`,
      // base64url tidak memuat "%", jadi potongan aman didekode langsung.
      value: decodeURIComponent(encoded.slice(i, i + 3180)),
    });
  }
  return chunks;
}

export function setup() {
  const missing = [
    ["K6_SUPABASE_URL", SUPABASE_URL],
    ["K6_SUPABASE_ANON_KEY", SUPABASE_ANON_KEY],
    ["K6_OWNER_EMAIL", OWNER_EMAIL],
    ["K6_OWNER_PASSWORD", OWNER_PASSWORD],
  ].filter(([, value]) => !value);

  if (missing.length) {
    throw new Error(`Variabel env belum diisi: ${missing.map(([name]) => name).join(", ")}`);
  }

  const response = http.post(
    `${SUPABASE_URL}/auth/v1/token?grant_type=password`,
    JSON.stringify({ email: OWNER_EMAIL, password: OWNER_PASSWORD }),
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      tags: { name: "supabase_login" },
    },
  );

  if (response.status !== 200) {
    throw new Error(
      `Login owner gagal (${response.status}). Periksa K6_OWNER_EMAIL/K6_OWNER_PASSWORD. ` +
        `Respons: ${String(response.body).slice(0, 200)}`,
    );
  }

  const session = response.json();
  if (!session || !session.access_token) {
    throw new Error("Respons Supabase Auth tidak memuat access_token.");
  }
  if (!session.expires_at) {
    session.expires_at = Math.floor(Date.now() / 1000) + (session.expires_in || 3600);
  }

  return { cookies: authCookies(session) };
}

export function dashboard(data) {
  // Setiap VU memasang cookie sesi yang sama sebelum memuat halaman.
  data.cookies.forEach((cookie) => {
    http.cookieJar().set(BASE_URL, cookie.name, cookie.value, { path: "/" });
  });

  const login = http.get(`${BASE_URL}/login`);
  check(login, {
    "halaman login merespons 2xx": (r) => r.status >= 200 && r.status < 300,
  });
  serverErrors.add(login.status >= 500);

  // redirects: 0 agar pengalihan ke /login (sesi ditolak) terlihat sebagai kegagalan,
  // bukan tersamar sebagai halaman 200.
  const dashboardPage = http.get(`${BASE_URL}/dashboard`, { redirects: 0 });
  check(dashboardPage, {
    "dasbor merespons 2xx tanpa pengalihan": (r) => r.status >= 200 && r.status < 300,
  });
  serverErrors.add(dashboardPage.status >= 500);
  dashboardErrors.add(dashboardPage.status < 200 || dashboardPage.status >= 300);

  sleep(1);
}
