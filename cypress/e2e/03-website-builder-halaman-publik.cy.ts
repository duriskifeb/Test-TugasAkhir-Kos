/// <reference types="cypress" />

import { credentialsReady, envValue, loginAs, testIf, writesAllowed } from "../support/helpers";

/**
 * 03 — Website Builder dan halaman publik (FR09–FR10, FR18).
 * Padanan otomatis untuk BB-FR09, BB-FR10, BVA galeri 6/7 foto.
 *
 * Pengujian yang mengubah konten (judul hero) hanya berjalan bila
 * ALLOW_WRITES = "true", dan judul asli dikembalikan setelah diperiksa.
 */

const ownerReady = credentialsReady("OWNER");
const slug = envValue("KOS_SUBDOMAIN");
const unverifiedSlug = envValue("KOS_UNVERIFIED_SUBDOMAIN");

describe("03 — Website Builder dan halaman publik", () => {
  testIf(
    Boolean(slug),
    "BB-FR10: halaman publik tenant VERIFIED dapat diakses pengunjung",
    "KOS_SUBDOMAIN belum diisi",
    () => {
      cy.request({ url: `/kos/${slug}`, failOnStatusCode: false }).then((response) => {
        expect(response.status, "status halaman publik").to.eq(200);
        expect(response.body).to.contain("Booking");
      });
    },
  );

  testIf(
    Boolean(unverifiedSlug),
    "BB-FR10: halaman publik tenant yang belum/tidak terverifikasi mengembalikan 404",
    "KOS_UNVERIFIED_SUBDOMAIN belum diisi",
    () => {
      cy.request({ url: `/kos/${unverifiedSlug}`, failOnStatusCode: false }).then((response) => {
        expect(response.status, "status tenant belum terverifikasi").to.eq(404);
      });
    },
  );

  testIf(
    ownerReady,
    "BB-FR09/BVA galeri: builder menampilkan batas maksimal 6 foto",
    "CYPRESS_OWNER_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("OWNER", "/dashboard/website-builder");
      cy.contains("button", "Galeri").click();
      cy.contains(/maksimal 6 foto/i, { timeout: 30000 }).should("be.visible");
      // Slot ke-7 tidak boleh tersedia sebagai masukan berkas.
      cy.get('input[type="file"][aria-label*="galeri 7"]').should("not.exist");
    },
  );

  testIf(
    ownerReady && Boolean(slug) && writesAllowed(),
    "BB-FR09/FR10: perubahan judul hero tersimpan dan tampil di halaman publik",
    "butuh CYPRESS_OWNER_*, KOS_SUBDOMAIN, dan ALLOW_WRITES=true",
    () => {
      const judulBaru = `Uji Cypress ${Date.now().toString().slice(-6)}`;
      loginAs("OWNER", "/dashboard/website-builder");
      cy.contains("button", "Hero").click();

      cy.get('input[name="heroTitle"]').invoke("val").then((judulAsli) => {
        cy.get('input[name="heroTitle"]').clear().type(judulBaru);
        // Status simpan otomatis di kanan atas: "Menyimpan..." lalu "Tersinkron".
        cy.contains("Tersinkron", { timeout: 30000 }).should("be.visible");

        cy.request({ url: `/kos/${slug}`, failOnStatusCode: false })
          .its("body")
          .should("contain", judulBaru);

        // Kembalikan isi asli supaya data tenant tidak berubah setelah pengujian.
        cy.get('input[name="heroTitle"]').clear().type(String(judulAsli ?? ""));
        cy.contains("Tersinkron", { timeout: 30000 }).should("be.visible");
      });
    },
  );

  testIf(
    Boolean(slug),
    "BB-FR18: landing page platform dapat diakses tanpa login",
    "KOS_SUBDOMAIN belum diisi",
    () => {
      cy.request({ url: "/", failOnStatusCode: false }).then((response) => {
        expect(response.status, "status landing page").to.eq(200);
      });
    },
  );
});
