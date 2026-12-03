import fs from "node:fs";
import { defineConfig } from "cypress";

/**
 * Basis URL pengujian.
 *
 * Sesuai Subbab 3.11.3, pengujian dijalankan pada lingkungan produksi. Nilai
 * bawaan menunjuk ke aplikasi produksi; Rizky dapat mengarahkannya ke alamat
 * lain tanpa mengubah berkas ini dengan:
 *
 *   CYPRESS_BASE_URL=http://localhost:3000 npx cypress run
 *
 * (Saat memakai `npx cypress open`, isi lewat `CYPRESS_BASE_URL` di shell atau
 * ubah nilai cadangan di bawah.)
 */
const baseUrl = process.env.CYPRESS_BASE_URL?.trim() || "https://www.buildkos.web.id";

export default defineConfig({
  e2e: {
    baseUrl,
    specPattern: "cypress/e2e/**/*.cy.ts",
    supportFile: "cypress/support/e2e.ts",

    /**
     * Latensi Supabase jarak jauh (Subbab 3.11.2).
     *
     * Asersi Cypress bawaan hanya menunggu 4 detik, sedangkan setiap halaman
     * memanggil Supabase di jarak jauh. Nilai berikut dinaikkan agar asersi
     * tidak gagal semata-mata karena waktu tunggu jaringan:
     *   - defaultCommandTimeout 15.000 ms (bawaan 4.000 ms) untuk asersi elemen;
     *   - responseTimeout 60.000 ms (bawaan 30.000 ms) untuk permintaan XHR;
     *   - pageLoadTimeout 120.000 ms (bawaan 60.000 ms) untuk pemuatan halaman.
     * Nilai ini yang dicatat pada laporan pengujian.
     */
    defaultCommandTimeout: 15000,
    responseTimeout: 60000,
    requestTimeout: 30000,
    pageLoadTimeout: 120000,

    // Bukti untuk Bab IV: tangkapan layar saat gagal dan rekaman video tiap spec.
    video: true,
    screenshotOnRunFailure: true,
    videosFolder: "cypress/videos",
    screenshotsFolder: "cypress/screenshots",

    viewportWidth: 1280,
    viewportHeight: 800,

    // Tidak ada percobaan ulang otomatis: kegagalan pertama dilaporkan apa adanya
    // agar hasil pada Bab IV tidak menyamarkan kerapuhan (flakiness) alur.
    retries: { runMode: 0, openMode: 0 },

    setupNodeEvents(on, config) {
      // Spec 04 menyimpan kode booking yang dibuatnya; spec 05 membacanya agar
      // hanya booking buatan pengujian yang disetujui, bukan booking pengguna asli.
      on("task", {
        readBookingState() {
          try {
            return JSON.parse(fs.readFileSync("cypress/.tmp/booking.json", "utf8"));
          } catch {
            return null;
          }
        },
      });

      // Cypress 16 menghapus Cypress.env(). Nilai dari cypress.env.json dan
      // variabel shell CYPRESS_* masih masuk ke `config.env`, tetapi hanya dapat
      // dibaca secara asinkron oleh cy.env() di dalam test. Spec perlu memutuskan
      // lebih awal (saat koleksi) apakah sebuah kasus dapat berjalan, jadi nilai
      // NON-rahasia disalin ke `expose` agar terbaca sinkron lewat Cypress.expose().
      // Email dan kata sandi TIDAK disalin; keduanya dibaca lewat cy.env() pada
      // helper loginAs(). Yang diekspos hanya penanda kesiapan akun.
      const env = (config.env ?? {}) as Record<string, unknown>;
      const text = (key: string) => (typeof env[key] === "string" ? (env[key] as string).trim() : "");
      const ready = (prefix: string) =>
        Boolean(text(`${prefix}_EMAIL`) && text(`${prefix}_PASSWORD`));

      return {
        ...config,
        expose: {
          ...(config.expose ?? {}),
          KOS_SUBDOMAIN: text("KOS_SUBDOMAIN"),
          KOS_UNVERIFIED_SUBDOMAIN: text("KOS_UNVERIFIED_SUBDOMAIN"),
          TEST_EMAIL: text("TEST_EMAIL"),
          ALLOW_WRITES: text("ALLOW_WRITES"),
          ALLOW_REGISTRATION: text("ALLOW_REGISTRATION"),
          READY_ADMIN: ready("ADMIN"),
          READY_OWNER: ready("OWNER"),
          READY_STAFF: ready("STAFF"),
          READY_RENTER: ready("RENTER"),
        },
      };
    },
  },
});
