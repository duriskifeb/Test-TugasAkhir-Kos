/// <reference types="cypress" />

import { credentialsReady, envValue, loginAs, registrationAllowed, testIf } from "../support/helpers";

/**
 * 01 — Autentikasi dan onboarding (FR01–FR03, FR18).
 * Padanan otomatis untuk kasus BB-FR01, BB-FR02, BB-FR03, BB-FR18 dan
 * sebagian BB-FR07 pada docs/pengujian/black-box-kasus-uji.md.
 *
 * Semua kasus baca/tulis akun memakai kredensial dari cypress.env.json.
 * Kasus yang memerlukan akun atau penulisan data ditandai `testIf` dan tampil
 * sebagai pending bila variabelnya belum diisi — bukan lulus.
 */

const ready = {
  admin: credentialsReady("ADMIN"),
  owner: credentialsReady("OWNER"),
  staff: credentialsReady("STAFF"),
  renter: credentialsReady("RENTER"),
};

/** Email uji pendaftaran: boleh diisi lewat TEST_EMAIL, atau dibuat unik. */
function newTestEmail(): string {
  const configured = envValue("TEST_EMAIL");
  if (configured) {
    const [name, domain] = configured.split("@");
    return `${name}+cy${Date.now()}@${domain ?? "gmail.com"}`;
  }
  return `cypress.uji.${Date.now()}@gmail.com`;
}

describe("01 — Autentikasi, registrasi, dan onboarding", () => {
  it("BB-FR18: landing page tampil dan menautkan pendaftaran serta login", () => {
    cy.visit("/");
    cy.get('a[href="/register"]').should("have.length.at.least", 1);
    cy.get('a[href="/login"]').should("have.length.at.least", 1);
  });

  it("BB-FR01: login dengan kolom kosong ditolak di halaman login", () => {
    cy.visit("/login");
    cy.get('button[type="submit"]').click();
    cy.contains("Email wajib diisi.").should("be.visible");
    cy.contains("Kata sandi wajib diisi.").should("be.visible");
    cy.location("pathname").should("eq", "/login");
  });

  it("BB-FR01: email tanpa tanda @ ditolak", () => {
    cy.visit("/login");
    cy.get("#email").type("bukan-email");
    cy.get("#password").type("kata-sandi-apa-saja", { log: false });
    cy.get('button[type="submit"]').click();
    cy.contains("Harap menggunakan @ pada alamat email.").should("be.visible");
    cy.location("pathname").should("eq", "/login");
  });

  it("BB-FR01: kata sandi salah ditolak dan tetap di halaman login", () => {
    cy.visit("/login");
    cy.get("#email").type(`tidak.terdaftar.${Date.now()}@gmail.com`);
    cy.get("#password").type("kata-sandi-salah", { log: false });
    cy.get('button[type="submit"]').click();
    cy.get('[role="alert"]').should("be.visible").and("contain.text", "salah");
    cy.location("pathname").should("eq", "/login");
  });

  it("BB-FR03: registrasi dengan email bukan @gmail.com ditolak", () => {
    cy.visit("/register");
    cy.get("#fullName").type("Uji Cypress");
    cy.get("#phone").type("081234567890");
    cy.get("#email").type("uji.cypress@example.com");
    cy.get("#password").type("rahasia123", { log: false });
    cy.get("#confirmPassword").type("rahasia123", { log: false });
    cy.get('button[type="submit"]').click();
    cy.contains("Harap menggunakan email Google (@gmail.com).").should("be.visible");
    cy.location("pathname").should("eq", "/register");
  });

  it("BB-FR03: konfirmasi kata sandi yang berbeda ditolak", () => {
    cy.visit("/register");
    cy.get("#fullName").type("Uji Cypress");
    cy.get("#phone").type("081234567890");
    cy.get("#email").type("uji.cypress.beda@gmail.com");
    cy.get("#password").type("rahasia123", { log: false });
    cy.get("#confirmPassword").type("rahasia456", { log: false });
    cy.get('button[type="submit"]').click();
    cy.contains("Konfirmasi kata sandi tidak cocok.").should("be.visible");
    cy.location("pathname").should("eq", "/register");
  });

  it("BB-FR03: kata sandi kurang dari 6 karakter ditolak", () => {
    cy.visit("/register");
    cy.get("#fullName").type("Uji Cypress");
    cy.get("#phone").type("081234567890");
    cy.get("#email").type("uji.cypress.pendek@gmail.com");
    cy.get("#password").type("12345", { log: false });
    cy.get("#confirmPassword").type("12345", { log: false });
    cy.get('button[type="submit"]').click();
    cy.contains("Kata sandi minimal 6 karakter.").should("be.visible");
  });

  testIf(
    registrationAllowed(),
    "BB-FR03: registrasi akun owner baru langsung aktif dan mengarah ke onboarding",
    "ALLOW_REGISTRATION bukan \"true\" (pendaftaran menulis akun baru ke database produksi)",
    () => {
      const email = newTestEmail();
      const password = "rahasia123";

      cy.visit("/register");
      cy.get("#fullName").type("Uji Cypress Onboarding");
      cy.get("#phone").type("081234567890");
      cy.get("#email").type(email);
      cy.get("#password").type(password, { log: false });
      cy.get("#confirmPassword").type(password, { log: false });
      cy.get('button[type="submit"]').click();

      // Supabase pada lingkungan ini memakai konfirmasi email otomatis,
      // sehingga akun langsung punya sesi dan diarahkan ke halaman masuk.
      cy.contains(/Akun berhasil dibuat/i, { timeout: 30000 }).should("be.visible");
      cy.location("pathname", { timeout: 30000 }).should("eq", "/login");

      cy.visit("/login");
      cy.get("#email").type(email);
      cy.get("#password").type(password, { log: false });
      cy.get('button[type="submit"]').click();

      // Owner baru belum punya tenant: layout mengarahkan ke /onboarding.
      cy.location("pathname", { timeout: 30000 }).should("match", /^\/(onboarding|dashboard)/);

      cy.location("pathname").then((path) => {
        if (path !== "/onboarding") {
          cy.log("Akun baru sudah memiliki tenant; langkah validasi onboarding tidak berlaku.");
          return;
        }
        cy.contains("button", "Lanjut").click();
        cy.contains("Nama kos minimal 3 karakter.").should("be.visible");
      });
    },
  );

  testIf(
    ready.owner,
    "BB-FR01: login owner diarahkan ke dasbor",
    "CYPRESS_OWNER_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("OWNER", "/dashboard");
      cy.location("pathname", { timeout: 30000 }).should("eq", "/dashboard");
    },
  );

  testIf(
    ready.admin,
    "BB-FR01: login admin diarahkan ke dasbor admin",
    "CYPRESS_ADMIN_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("ADMIN", "/admin/dashboard");
      cy.location("pathname", { timeout: 30000 }).should("eq", "/admin/dashboard");
    },
  );

  testIf(
    ready.staff,
    "BB-FR01: login staff diarahkan ke dasbor",
    "CYPRESS_STAFF_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("STAFF", "/dashboard");
      cy.location("pathname", { timeout: 30000 }).should("eq", "/dashboard");
    },
  );

  testIf(
    ready.renter,
    "BB-FR01: login penyewa diarahkan ke dasbor penyewa",
    "CYPRESS_RENTER_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("RENTER", "/renter/dashboard");
      cy.location("pathname", { timeout: 30000 }).should("eq", "/renter/dashboard");
    },
  );

  testIf(
    ready.owner,
    "BB-FR02: logout mengakhiri sesi dan kembali ke landing page",
    "CYPRESS_OWNER_EMAIL/PASSWORD belum diisi",
    () => {
      loginAs("OWNER", "/dashboard");
      cy.get('button[aria-label="Menu akun"]').click();
      cy.contains("button", "Keluar").click();
      cy.location("pathname", { timeout: 30000 }).should("eq", "/");
      cy.visit("/dashboard");
      cy.location("pathname", { timeout: 30000 }).should("eq", "/login");
    },
  );
});
