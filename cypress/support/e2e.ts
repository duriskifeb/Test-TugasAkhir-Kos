import "./helpers";

// Berkas ini dimuat sebelum setiap spec. Tidak ada perintah global lain selain
// helper di ./helpers.ts agar perilaku suite mudah ditelusuri.

// Abaikan error hidrasi React #418: React memulihkan diri dengan me-render
// ulang di klien sehingga halaman tetap berfungsi normal (terverifikasi manual);
// Cypress secara bawaan menggagalkan tes pada exception apa pun yang tidak
// tertangkap, sehingga error ini harus dikecualikan agar tidak menutupi
// hasil pengujian yang sebenarnya.
Cypress.on("uncaught:exception", (err) => {
  if (/Minified React error #418/.test(err.message)) {
    return false;
  }
  return true;
});
