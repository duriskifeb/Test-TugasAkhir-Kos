/// <reference types="cypress" />

import { credentialsReady, loginAs, testIf, writesAllowed } from "../support/helpers";

/**
 * 05 — Pembayaran dan keluhan (FR08, FR12, FR15, FR16, FR17).
 * Padanan otomatis untuk BB-FR08, BB-FR12, BB-FR15, BB-FR16, BB-FR17.
 *
 * Persetujuan booking memakai kode booking yang dibuat spec 04 (berkas
 * cypress/.tmp/booking.json), sehingga booking pengguna asli tidak tersentuh.
 * Kasus yang menulis data hanya berjalan bila ALLOW_WRITES = "true".
 */

const ownerReady = credentialsReady("OWNER");
const renterReady = credentialsReady("RENTER");

describe("05 — Pembayaran, booking, dan keluhan", () => {
  testIf(
    ownerReady,
    "BB-FR15: owner dapat membuka daftar pengajuan pemesanan",
    "CYPRESS_OWNER_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("OWNER", "/dashboard/bookings");
      cy.location("pathname").should("eq", "/dashboard/bookings");
      cy.contains("Pengajuan Pemesanan").should("be.visible");
    },
  );

  testIf(
    ownerReady,
    "BB-FR08/FR16: owner dapat membuka halaman tagihan dan laporan keuangan",
    "CYPRESS_OWNER_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("OWNER", "/dashboard/payments");
      cy.contains("Kelola Tagihan & Pembayaran").should("be.visible");

      cy.visit("/dashboard/financial-report");
      cy.location("pathname").should("eq", "/dashboard/financial-report");
    },
  );

  testIf(
    ownerReady && writesAllowed(),
    "BB-FR15: owner menyetujui booking uji beserta bukti pembayaran",
    "butuh CYPRESS_OWNER_*, ALLOW_WRITES=true, dan spec 04 sudah berjalan",
    () => {
      cy.task<{ code: string } | null>("readBookingState").then((state) => {
        expect(state?.code, "kode booking dari spec 04").to.be.a("string");

        loginAs("OWNER", "/dashboard/bookings");
        cy.contains(state!.code)
          .closest("div.rounded-2xl")
          .within(() => {
            // Wajib dicentang: pemilik mencocokkan nominal di mutasi rekening.
            cy.get('input[type="checkbox"]').check({ force: true });
            cy.contains("button", "Terima").click();
          });
        cy.contains("Disetujui", { timeout: 30000 }).should("be.visible");
      });
    },
  );

  testIf(
    ownerReady,
    "BB-FR12: owner dapat membuka modul keluhan",
    "CYPRESS_OWNER_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("OWNER", "/dashboard/maintenance");
      cy.contains("Pelaporan Keluhan").should("be.visible");
    },
  );

  testIf(
    ownerReady && writesAllowed(),
    "BB-FR12: laporan keluhan baru tersimpan dan tampil pada daftar",
    "butuh CYPRESS_OWNER_* dan ALLOW_WRITES=true",
    () => {
      const keluhan = `Uji Cypress keluhan ${Date.now().toString().slice(-6)}`;
      loginAs("OWNER", "/dashboard/maintenance");
      cy.contains("button", "Tambah Laporan").click();
      cy.contains("Tambah Laporan Keluhan").should("be.visible");
      cy.get('textarea[name="description"]').type(keluhan);
      cy.contains("button", "Simpan Laporan").click();
      cy.contains(keluhan, { timeout: 30000 }).should("be.visible");
    },
  );

  testIf(
    renterReady,
    "BB-FR17: penyewa dapat membuka dasbor dan tagihannya",
    "CYPRESS_RENTER_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("RENTER", "/renter/dashboard");
      cy.contains("Halo").should("be.visible");
      cy.visit("/renter/dashboard/tagihan");
      cy.location("pathname").should("eq", "/renter/dashboard/tagihan");
    },
  );
});
