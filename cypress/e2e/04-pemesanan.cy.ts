/// <reference types="cypress" />

import { credentialsReady, envValue, loginAs, testIf, writesAllowed } from "../support/helpers";

/**
 * 04 — Pemesanan (FR11, FR15, NFR04).
 * Padanan otomatis untuk BB-FR11, BB-FR15, dan BVA tanggal rencana masuk.
 *
 * Alur prioritas (panduan pengujian): calon penyewa membuka halaman publik kos →
 * memilih kamar → booking. Kasus yang membuat booking baru menulis ke database
 * produksi, jadi hanya berjalan bila ALLOW_WRITES = "true".
 */

const renterReady = credentialsReady("RENTER");
const slug = envValue("KOS_SUBDOMAIN");

function checkoutUrl(): Cypress.Chainable<string> {
  return cy.visit(`/kos/${slug}`).then(() => {
    return cy
      .get('a[href*="/checkout?room="]')
      .first()
      .invoke("attr", "href")
      .then((href) => {
        expect(href, "tautan checkout pada kartu kamar").to.match(/\/kos\/.+\/checkout\?room=.+/);
        return href!;
      });
  });
}

describe("04 — Pemesanan kamar", () => {
  testIf(
    Boolean(slug),
    "BB-FR11: halaman publik menampilkan kamar dengan tautan booking yang valid",
    "KOS_SUBDOMAIN belum diisi",
    () => {
      cy.visit(`/kos/${slug}`);
      cy.get('a[href*="/checkout?room="]').should("have.length.at.least", 1);
      cy.get('a[href*="/checkout?room="]').first().should("contain.text", "Booking");
      // Tautan WhatsApp kos juga harus tersedia (FR11).
      cy.get('a[href*="wa.me"], a[href*="whatsapp"]').should("have.length.at.least", 1);
    },
  );

  testIf(
    Boolean(slug),
    "BB-FR11: tombol Booking membuka halaman checkout (kandidat bug Lampiran B bila gagal)",
    "KOS_SUBDOMAIN belum diisi",
    () => {
      cy.visit(`/kos/${slug}`);
      cy.get('a[href*="/checkout?room="]').first().click();
      cy.location("pathname", { timeout: 15000 }).should("match", /\/checkout$/);
      cy.contains("Form Pemesanan").should("be.visible");
    },
  );

  testIf(
    Boolean(slug),
    "BB-FR11: halaman checkout dapat dibuka dari tautan kamar",
    "KOS_SUBDOMAIN belum diisi",
    () => {
      checkoutUrl().then((href) => {
        cy.visit(href);
        cy.contains("Form Pemesanan").should("be.visible");
        cy.get('input[name="full_name"]').should("exist");
        cy.get('input[name="phone"]').should("exist");
        cy.get('input[name="start_date"]').should("exist");
      });
    },
  );

  testIf(
    Boolean(slug),
    "BVA tanggal masuk: tanggal lampau dan kolom kosong ditolak, hari ini diterima",
    "KOS_SUBDOMAIN belum diisi",
    () => {
      checkoutUrl().then((href) => {
        cy.visit(href);
        const kemarin = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        cy.get('input[name="start_date"]').clear().type(kemarin);
        cy.get('input[name="start_date"]').then(($input) => {
          const input = $input[0] as HTMLInputElement;
          expect(input.checkValidity(), "tanggal lampau harus tidak valid").to.eq(false);
        });

        cy.get('input[name="start_date"]').clear();
        cy.get('input[name="start_date"]').then(($input) => {
          const input = $input[0] as HTMLInputElement;
          expect(input.checkValidity(), "tanggal kosong harus tidak valid").to.eq(false);
        });

        const hariIni = new Date().toISOString().slice(0, 10);
        cy.get('input[name="start_date"]').type(hariIni);
        cy.get('input[name="start_date"]').then(($input) => {
          const input = $input[0] as HTMLInputElement;
          expect(input.checkValidity(), "tanggal hari ini harus valid").to.eq(true);
        });
      });
    },
  );

  testIf(
    Boolean(slug) && renterReady && writesAllowed(),
    "BB-FR11/FR15: booking dan bukti pembayaran tersimpan, kode booking tercatat",
    "butuh CYPRESS_RENTER_*, KOS_SUBDOMAIN, dan ALLOW_WRITES=true",
    () => {
      loginAs("RENTER", `/kos/${slug}`);
      checkoutUrl().then((href) => {
        cy.visit(href);
        const hariIni = new Date().toISOString().slice(0, 10);
        cy.get('input[name="start_date"]').clear().type(hariIni);
        cy.contains("button", "Lanjut ke Pembayaran").click();

        cy.location("pathname", { timeout: 30000 }).should("match", /\/checkout\/bayar$/);
        cy.contains("Kode booking").should("be.visible");

        cy.get("body")
          .invoke("text")
          .then((text) => {
            const kode = text.match(/BK-[A-Z0-9]{4,}/)?.[0];
            expect(kode, "kode booking pada halaman pembayaran").to.be.a("string");
            cy.writeFile("cypress/.tmp/booking.json", { code: kode });
          });

        // Unggah bukti pembayaran (fixture lokal) lalu kirim.
        cy.get('input[type="file"]').selectFile("cypress/fixtures/bukti-pembayaran.png", { force: true });
        cy.contains("button", "Kirim Bukti", { timeout: 30000 }).click();
        cy.contains("Bukti terkirim", { timeout: 30000 }).should("be.visible");
      });
    },
  );
});
