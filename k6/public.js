// S1 + S2 — Uji beban halaman publik kos dan landing page platform (FR10, FR18, NFR03).
//
// Cara menjalankan (lihat docs/pengujian/PANDUAN-MENJALANKAN-PENGUJIAN.md):
//   k6 run k6/public.js --out json=k6/hasil-public.json
//
// Slug kos harus milik tenant berstatus VERIFIED. Nilai bawaan "kos-sejahtera";
// ganti dengan slug tenant uji Rizky lewat env KOS_SUBDOMAIN bila berbeda.
// Catatan: "kos-lindah" TIDAK dipakai karena statusnya REVOKED (halaman 404).
//
// KRITERIA (Tabel 3.6, ditetapkan SEBELUM pengujian — jangan diubah):
//   - waktu respons rata-rata < 300 ms;
//   - error rate 0%.
// Bila hasil pengukuran tidak memenuhi kriteria, laporkan apa adanya pada Bab IV/V.
// Threshold di bawah ini adalah kriteria tersebut, BUKAN hasil.

import http from "k6/http";
import { check, sleep } from "k6";

const BASE_URL = __ENV.K6_BASE_URL || "https://www.buildkos.web.id";
const KOS_SUBDOMAIN = __ENV.KOS_SUBDOMAIN || "kos-sejahtera";
const KOS_URL = `${BASE_URL}/kos/${KOS_SUBDOMAIN}`;

const STAGES = [
  { duration: "1m", target: 50 }, // naik bertahap 0 → 50 VU
  { duration: "2m", target: 50 }, // tahan pada 50 VU
  { duration: "1m", target: 0 }, // turun bertahap
];

export const options = {
  scenarios: {
    // S1 — halaman publik kos (SSR force-dynamic), 50 VU.
    public_kos: {
      executor: "ramping-vus",
      exec: "publicKos",
      startVUs: 0,
      stages: STAGES,
      gracefulRampDown: "10s",
    },
    // S2 — landing page platform, 50 VU, dijalankan setelah S1 selesai.
    landing: {
      executor: "ramping-vus",
      exec: "landing",
      startVUs: 0,
      stages: STAGES,
      startTime: "4m10s",
      gracefulRampDown: "10s",
    },
  },
  thresholds: {
    // Tag `scenario` diisi otomatis oleh k6 sesuai nama skenario di atas.
    "http_req_failed{scenario:public_kos}": ["rate==0"],
    "http_req_duration{scenario:public_kos}": ["avg<300"],
    "http_req_failed{scenario:landing}": ["rate==0"],
    "http_req_duration{scenario:landing}": ["avg<300"],
  },
};

export function publicKos() {
  const response = http.get(KOS_URL);
  check(response, {
    "halaman publik kos merespons 2xx": (r) => r.status >= 200 && r.status < 300,
    "isi halaman publik kos terkirim utuh": (r) => typeof r.body === "string" && r.body.length > 1000,
  });
  sleep(1);
}

export function landing() {
  const response = http.get(`${BASE_URL}/`);
  check(response, {
    "landing page merespons 2xx": (r) => r.status >= 200 && r.status < 300,
    "isi landing page terkirim utuh": (r) => typeof r.body === "string" && r.body.length > 1000,
  });
  sleep(1);
}
