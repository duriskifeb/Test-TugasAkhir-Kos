/// <reference types="cypress" />

import { credentialsReady, loginAs, testIf, writesAllowed } from "../support/helpers";

/**
 * 02 — Pengelolaan tenant dan kamar (FR05–FR07, FR13, NFR01).
 * Padanan otomatis untuk BB-FR05, BB-FR07, BB-FR13, BB-NFR01, dan BVA harga kamar.
 *
 * Kasus yang menulis data (tambah/hapus kamar) hanya berjalan bila
 * ALLOW_WRITES = "true", karena database yang diuji adalah database produksi.
 */

const ready = {
  owner: credentialsReady("OWNER"),
  staff: credentialsReady("STAFF"),
  admin: credentialsReady("ADMIN"),
};

describe("02 — Pengelolaan tenant dan kamar", () => {
  testIf(
    ready.owner,
    "BB-FR05/FR07: owner dapat membuka daftar kamar dan formulir tambah kamar",
    "CYPRESS_OWNER_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("OWNER", "/dashboard/rooms");
      cy.location("pathname").should("eq", "/dashboard/rooms");
      cy.contains("Tambah Kamar").should("exist");

      cy.visit("/dashboard/rooms/create");
      cy.contains("Tambah Kamar Baru").should("be.visible");
      cy.get("#room-name").should("exist");
      cy.get("#room-price").should("exist");
    },
  );

  testIf(
    ready.owner && writesAllowed(),
    "BVA harga 0: kamar tanpa harga tidak tersimpan",
    "butuh CYPRESS_OWNER_* dan ALLOW_WRITES=true",
    () => {
      loginAs("OWNER", "/dashboard/rooms/create");
      cy.get("#room-name").type(`CY-HARGA0-${Date.now().toString().slice(-6)}`);
      cy.get("#room-price").type("0");
      // RupiahInput membuang angka nol di depan, jadi kolom harga kembali kosong.
      cy.get("#room-price").should("have.value", "");
      cy.contains("button", "Simpan Kamar Baru").click();
      cy.location("pathname").should("eq", "/dashboard/rooms/create");
      cy.get("#room-price").then(($input) => {
        expect(($input[0] as HTMLInputElement).checkValidity()).to.eq(false);
      });
    },
  );

  testIf(
    ready.owner && writesAllowed(),
    "BVA harga 1 (positif terkecil): kamar tersimpan lalu dihapus kembali",
    "butuh CYPRESS_OWNER_* dan ALLOW_WRITES=true",
    () => {
      const name = `CY-KAMAR-${Date.now().toString().slice(-6)}`;
      loginAs("OWNER", "/dashboard/rooms/create");
      cy.get("#room-name").type(name);
      cy.get("#room-price").type("1");
      // Fasilitas wajib dipilih minimal satu.
      cy.get('button[aria-pressed="false"]').contains("AC").click();
      cy.contains("button", "Simpan Kamar Baru").click();

      cy.location("pathname", { timeout: 30000 }).should("eq", "/dashboard/rooms");
      cy.contains(name).should("be.visible");

      cy.get(`[aria-label="Hapus ${name}"]`).click();
      cy.contains(name, { timeout: 30000 }).should("not.exist");
    },
  );

  testIf(
    ready.staff,
    "BB-FR07: staff dapat membuka halaman kamar cabang tugasnya",
    "CYPRESS_STAFF_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("STAFF", "/dashboard/staff-rooms");
      cy.location("pathname", { timeout: 30000 }).should("eq", "/dashboard/staff-rooms");
    },
  );

  testIf(
    ready.admin,
    "BB-FR13: admin dapat membuka halaman verifikasi tenant",
    "CYPRESS_ADMIN_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("ADMIN", "/admin/verifikasi");
      cy.location("pathname").should("eq", "/admin/verifikasi");
      cy.contains("Verifikasi").should("exist");
    },
  );

  testIf(
    ready.owner,
    "BB-NFR01/FR13: owner biasa tidak dapat membuka halaman verifikasi admin",
    "CYPRESS_OWNER_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("OWNER", "/dashboard");
      cy.visit("/admin/verifikasi", { failOnStatusCode: false });
      cy.location("pathname", { timeout: 30000 }).should("not.eq", "/admin/verifikasi");
    },
  );

  testIf(
    ready.owner,
    "BB-NFR01: owner tidak dapat membuka data tenant milik akun lain",
    "CYPRESS_OWNER_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("OWNER", "/dashboard");
      // UUID acak: bukan milik akun ini. Halaman harus 404, bukan menampilkan data.
      const asing = "00000000-0000-4000-8000-000000000000";
      cy.visit(`/dashboard/houses/${asing}/revision`, { failOnStatusCode: false });
      cy.get("body").should("not.contain", "Lengkapi Data Kos");
    },
  );
});
