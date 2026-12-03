/// <reference types="cypress" />

type Role = "ADMIN" | "OWNER" | "STAFF" | "RENTER";

/**
 * Nilai NON-rahasia dari cypress.env.json atau variabel shell CYPRESS_*.
 *
 * Cypress 16 menghapus Cypress.env(). Nilai env hanya terbaca asinkron lewat
 * cy.env(), sedangkan spec perlu memutuskan lebih awal apakah sebuah kasus dapat
 * berjalan. Karena itu cypress.config.ts menyalin slug, flag, dan penanda
 * kesiapan akun ke `expose` (lihat setupNodeEvents), lalu dibaca sinkron di sini.
 *
 * Email dan kata sandi TIDAK pernah diekspos; keduanya dibaca lewat cy.env()
 * di dalam loginAs().
 */
export function envValue(name: string): string | undefined {
  const value = Cypress.expose(name) ?? Cypress.expose(`CYPRESS_${name}`);
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** True bila email dan kata sandi untuk peran ini sama-sama terisi. */
export function credentialsReady(role: Role): boolean {
  return Cypress.expose(`READY_${role}`) === true;
}

/** Penulisan data (kamar, booking, konten) hanya berjalan bila diizinkan eksplisit. */
export function writesAllowed(): boolean {
  return envValue("ALLOW_WRITES") === "true";
}

/** Pendaftaran akun baru ke database produksi hanya berjalan bila diizinkan eksplisit. */
export function registrationAllowed(): boolean {
  return envValue("ALLOW_REGISTRATION") === "true";
}

/**
 * Daftarkan test sebagai `it` bila syaratnya terpenuhi, atau `it.skip` bila tidak.
 * Kasus yang dilewati tampil sebagai pending di terminal dan laporan, bukan lulus.
 */
export function testIf(ready: boolean, title: string, reason: string, body: () => void) {
  if (ready) it(title, body);
  else it.skip(`${title} — dilewati: ${reason}`, () => {});
}

/**
 * Masuk lewat halaman /login, lalu buka `path`.
 *
 * Kredensial dibaca dengan cy.env() (Cypress 16) agar kata sandi tidak masuk ke
 * konfigurasi publik `expose`. Sesi di-cache per email agar tiap spec tidak
 * membebani Auth berulang kali.
 */
export function loginAs(role: Role, path = "/dashboard") {
  cy.env([`${role}_EMAIL`, `${role}_PASSWORD`], { timeout: 15000 }).then((values) => {
    const email = String(values[`${role}_EMAIL`] ?? "").trim();
    const password = String(values[`${role}_PASSWORD`] ?? "");

    if (!email || !password) {
      throw new Error(`Kredensial ${role} belum diisi; kasus ini seharusnya dilewati testIf().`);
    }

    cy.session(
      [email],
      () => {
        cy.visit("/login");
        cy.get("#email").clear().type(email);
        cy.get("#password").clear().type(password, { log: false });
        cy.get('button[type="submit"]').click();
        cy.location("pathname", { timeout: 30000 }).should("not.equal", "/login");
      },
      { cacheAcrossSpecs: true },
    );
    cy.visit(path);
  });
}
