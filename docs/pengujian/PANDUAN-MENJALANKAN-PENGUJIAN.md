# Panduan Menjalankan Pengujian Fase 4

Panduan ini untuk **Rizky** sebagai pelaksana pengujian. Agen hanya menyiapkan perangkat dan
berkas uji; seluruh eksekusi dan pengisian hasil dilakukan oleh Rizky.

Lingkup: Black-box (EP/BVA/Decision Table), Cypress, dan k6. **UAT dan UEQ-S tidak termasuk**
(keduanya lewat Google Forms).

- Target: `https://www.buildkos.web.id/`
- Commit aplikasi yang diuji: `fb08ce5` (produksi). Perubahan lokal yang belum di-commit
  **tidak** ikut teruji.
- Jangan mengubah `black-box-kasus-uji.md` selain mengisi kolom hasil.

---

## 0. Perangkat yang sudah terpasang

| Alat | Versi | Lokasi |
|---|---|---|
| Cypress | 16.5.0 (devDependency `package.json`) | `node_modules/.bin/cypress`, biner di `~/.cache/Cypress` |
| k6 | 2.4.0 (biner resmi, bukan npm) | `~/.local/bin/k6` |

Bila `k6` tidak ditemukan di terminal:

```bash
export PATH="$HOME/.local/bin:$PATH"   # tambahkan ke ~/.bashrc bila perlu
k6 version
```

Verifikasi cepat tanpa menjalankan suite:

```bash
npx cypress verify          # memastikan biner Cypress siap
npx cypress --version
k6 inspect k6/public.js     # memuat skrip tanpa menjalankan beban
k6 inspect k6/dashboard.js
```

---

## 1. Menyiapkan kredensial Cypress

Cypress 16 membaca variabel dari `cypress.env.json` (tidak di-commit) atau dari shell.
Di dalam `cypress.env.json` nama kunci **tanpa** awalan `CYPRESS_`; di shell gunakan
awalan `CYPRESS_` (Cypress membuang awalan itu).

1. Salin contoh:

```bash
cp cypress.env.example cypress.env.json
```

2. Isi nilainya. **Jangan menulis kata sandi ke repo, laporan, atau chat.**

| Kunci di `cypress.env.json` | Variabel shell | Isi |
|---|---|---|
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | `CYPRESS_ADMIN_EMAIL`, `CYPRESS_ADMIN_PASSWORD` | Akun admin platform (`admin@admin.com`, kata sandi dari seed migrasi) |
| `OWNER_EMAIL`, `OWNER_PASSWORD` | `CYPRESS_OWNER_EMAIL`, `CYPRESS_OWNER_PASSWORD` | Owner tenant uji yang sudah VERIFIED |
| `STAFF_EMAIL`, `STAFF_PASSWORD` | `CYPRESS_STAFF_EMAIL`, `CYPRESS_STAFF_PASSWORD` | Staff cabang tugas owner uji |
| `RENTER_EMAIL`, `RENTER_PASSWORD` | `CYPRESS_RENTER_EMAIL`, `CYPRESS_RENTER_PASSWORD` | Penyewa yang **belum punya sewa aktif** |
| `KOS_SUBDOMAIN` | `CYPRESS_KOS_SUBDOMAIN` | Subdomain tenant uji yang VERIFIED, mis. `kos-sejahtera` |
| `KOS_UNVERIFIED_SUBDOMAIN` | `CYPRESS_KOS_UNVERIFIED_SUBDOMAIN` | Subdomain yang REVOKED/UNVERIFIED untuk uji 404, mis. `kos-lindah` |
| `ALLOW_WRITES` | `CYPRESS_ALLOW_WRITES` | `"true"` hanya bila boleh menulis data uji ke database produksi |
| `ALLOW_REGISTRATION` | `CYPRESS_ALLOW_REGISTRATION` | `"true"` hanya bila boleh membuat akun owner baru |
| `TEST_EMAIL` | `CYPRESS_TEST_EMAIL` | Opsional; email `@gmail.com` untuk pendaftaran uji (plus-addressing diperbolehkan) |

Catatan penting:

- **Cypress 16 menghapus `Cypress.env()`.** Kredensial dibaca asinkron dengan `cy.env()`
  di `cypress/support/helpers.ts`; slug dan flag non-rahasia disalin oleh
  `cypress.config.ts` ke `expose` agar dapat dibaca sinkron. Bila mekanisme ini diubah,
  sesuaikan `cypress.config.ts` dan `helpers.ts` bersama-sama.
- **`kos-lindah` berstatus REVOKED** sehingga halamannya 404. Karena itu skrip k6 memakai
  `kos-sejahtera` sebagai bawaan, bukan `kos-lindah`. Ganti lewat `KOS_SUBDOMAIN` bila perlu.
- Registrasi di lingkungan ini memakai konfirmasi email otomatis (akun langsung aktif), tetapi
  pendaftaran tetap **menulis akun baru** ke database produksi. Karena itu bawaannya
  `ALLOW_REGISTRATION=false`.
- Nilai `ALLOW_WRITES=false` membuat kasus yang menulis/menghapus data tampil sebagai
  **pending**, bukan lulus. Jalankan sekali tanpa izin tulis untuk kasus baca saja, lalu ulangi
  dengan `"true"` pada tenant uji setelah datanya siap.
- Cara alternatif tanpa `cypress.env.json`: ekspor variabel shell, mis.
  `CYPRESS_OWNER_EMAIL=... CYPRESS_OWNER_PASSWORD=... npx cypress run`.

---

## 2. Menjalankan Cypress

Semua perintah dari akar repo.

```bash
# Seluruh spec, headless
npx cypress run

# Satu spec (urutan disarankan 01 → 05; spec 05 memakai booking dari spec 04)
npx cypress run --spec cypress/e2e/01-autentikasi-onboarding.cy.ts
npx cypress run --spec cypress/e2e/02-pengelolaan-tenant-kamar.cy.ts
npx cypress run --spec cypress/e2e/03-website-builder-halaman-publik.cy.ts
npx cypress run --spec cypress/e2e/04-pemesanan.cy.ts
npx cypress run --spec cypress/e2e/05-pembayaran-keluhan.cy.ts

# Mode interaktif (pilih spec satu per satu)
npx cypress open
```

> **Peramban.** Cypress 16 menandai Electron (bawaan) sebagai peramban *deprecated*. Mesin
> ini hanya memiliki Firefox, jadi jalankan suite dengan `--browser firefox`:
>
> ```bash
> npx cypress run --browser firefox
> ```
>
> Rekaman video dan tangkapan layar tetap dibuat. Bila kelak Chrome/Chromium dipasang,
> ganti nilainya dengan `--browser chrome`.

Bukti otomatis:

- Tangkapan layar kegagalan: `cypress/screenshots/<nama-spec>/...png`
- Video tiap spec: `cypress/videos/<nama-spec>.mp4`
- Ringkasan lulus/gagal per spec tercetak di terminal.

Bila perlu mengarahkan ke alamat lain (mis. deployment uji):

```bash
CYPRESS_BASE_URL=http://localhost:3000 npx cypress run
```

### Yang diuji tiap spec

| Spec | Alur | Kasus black-box terkait |
|---|---|---|
| `01-autentikasi-onboarding.cy.ts` | Login semua peran, validasi login/registrasi, onboarding awal, logout | BB-FR01, FR02, FR03, FR18 |
| `02-pengelolaan-tenant-kamar.cy.ts` | Tambah/hapus kamar, batas harga, akses staff, isolasi tenant | BB-FR05, FR07, FR13, NFR01, BVA harga |
| `03-website-builder-halaman-publik.cy.ts` | Batas 6 foto, simpan judul hero, halaman publik VERIFIED/404 | BB-FR09, FR10, FR18, BVA galeri |
| `04-pemesanan.cy.ts` | Kartu kamar → checkout, validasi tanggal, booking + unggah bukti | BB-FR11, FR15, BVA tanggal |
| `05-pembayaran-keluhan.cy.ts` | Daftar booking, persetujuan booking uji, tagihan, laporan, keluhan, dasbor penyewa | BB-FR08, FR12, FR15, FR16, FR17 |

Catatan saat menjalankan:

- Spec 04 menyimpan kode booking uji ke `cypress/.tmp/booking.json`. Spec 05 hanya menyetujui
  booking dengan kode itu, sehingga booking pengguna asli tidak tersentuh.
- Spec 03 mengubah judul hero lalu mengembalikannya. Bila pengujian berhenti di tengah,
  periksa dan kembalikan judul hero tenant uji secara manual.
- Tombol "Booking" di halaman publik pernah tidak bereaksi (Lampiran B). Bila kasus
  `BB-FR11-04` gagal, **catat sebagai temuan** beserta tangkapan layarnya; jangan ubah kode.

---

## 3. Menjalankan k6

### S1 dan S2 — halaman publik kos + landing page (50 VU)

```bash
k6 run k6/public.js --out json=k6/hasil-public.json
```

- Naik 0 → 50 VU (1 menit), tahan 2 menit, turun 1 menit.
- S1 pada `/kos/<KOS_SUBDOMAIN>`, S2 pada `/`. S2 berjalan setelah S1 selesai.
- Ganti slug: `KOS_SUBDOMAIN=nama-kos k6 run k6/public.js --out json=k6/hasil-public.json`.

### S3 — login dan dasbor owner (25 VU)

Sesi login dibuat sekali lewat Supabase Auth, lalu cookie sesi dipasang pada tiap VU.
Kredensial dan kunci hanya dari env:

```bash
set -a; . ./.env.local; set +a
export K6_SUPABASE_URL="$NEXT_PUBLIC_SUPABASE_URL"
export K6_SUPABASE_ANON_KEY="$NEXT_PUBLIC_SUPABASE_ANON_KEY"
export K6_OWNER_EMAIL="owner-uji@contoh.com"
export K6_OWNER_PASSWORD="kata-sandi-owner-uji"

k6 run k6/dashboard.js --out json=k6/hasil-dashboard.json
```

- Naik 0 → 25 VU (1 menit), tahan 2 menit, turun 1 menit.
- Bila login gagal, k6 berhenti dengan pesan jelas; periksa kredensial.

### Membaca hasil

Di akhir tiap skenario k6 mencetak ringkasan: `http_req_duration` (avg, p(95), max),
`http_req_failed`, `http_req_duration` per skenario, `http_reqs` (jumlah dan laju), serta status
threshold (`✓`/`✗`).

- Kriteria Tabel 3.6: waktu respons rata-rata **< 300 ms** dan error rate **0%** untuk S1/S2;
  S3 cukup **tidak ada 5xx**, waktunya dicatat dan dianalisis.
- **Jangan mengubah threshold agar lulus.** Bila `✗`, laporkan apa adanya beserta analisis.
- Simpan tangkapan layar ringkasan terminal dan berkas `k6/hasil-*.json`.

---

## 4. Menjalankan Black-box manual

1. Buka `docs/pengujian/black-box-kasus-uji.md`.
2. Jalankan kasus bertanda **Manual** satu per satu di `https://www.buildkos.web.id/`.
3. Isi kolom **Hasil aktual** dengan keluaran yang benar-benar terlihat (bukan dugaan), dan
   **Status** dengan `Lulus` atau `Gagal`.
4. Untuk kasus bertanda Otomatis, salin hasil dari terminal Cypress dengan menyebut nama spec.
5. Bila gagal, simpan tangkapan layar dan catat di daftar temuan laporan.

Saran urutan: FR01–FR03 → FR05–FR07 → FR09–FR10 → FR11/F15 → FR08/FR12 → FR13/FR14 → FR16–FR18,
lalu BVA dan kedua decision table.

---

## 5. Mengisi laporan

Buka `docs/pengujian/HASIL-PENGUJIAN-FASE-4.md` dan isi:

1. **Info pelaksanaan**: tanggal, commit `fb08ce5`, URL, perangkat/peramban, versi Cypress dan k6.
2. **Rekap per modul**: jumlah test case, passed, not passed, keterangan — angka, bukan hanya gambar.
3. **Tabel black-box**: salin status dari `black-box-kasus-uji.md`.
4. **Tabel Cypress per spec**: jumlah skenario lulus/gagal dan tautan tangkapan layar kegagalan.
5. **Tabel k6 per skenario**: VU, rata-rata, p95, maks, error rate, requests/detik, dan
   kesimpulan terhadap kriteria (tercapai / tidak tercapai).
6. **Daftar temuan**: termasuk bug Lampiran B bila muncul lagi.

Sertakan tangkapan layar sebagai **pendukung** di samping tabel, bukan pengganti tabel.

---

## 6. Pemecahan masalah

| Gejala | Tindakan |
|---|---|
| `Cypress could not verify...` | `npx cypress install` lalu `npx cypress verify` |
| Semua kasus tampil "pending" | Isi `cypress.env.json`; periksa `ALLOW_WRITES`/`ALLOW_REGISTRATION` |
| Login Cypress gagal | Pastikan akun benar-benar ada dan kata sandi benar; akun tersuspend akan ditolak |
| Asersi gagal karena lambat | Konfigurasi sudah menaikkan `defaultCommandTimeout` 15 dtk, `responseTimeout` 60 dtk; catat bila perlu dinaikkan lagi |
| `k6: command not found` | `export PATH="$HOME/.local/bin:$PATH"` |
| k6 login gagal (401) | Periksa `K6_OWNER_EMAIL`, `K6_OWNER_PASSWORD`, dan `K6_SUPABASE_ANON_KEY` |
| Halaman 404 padahal slug benar | Pastikan tenant `VERIFIED`; slug REVOKED memang 404 |
| Spec 05 gagal "kode booking dari spec 04" | Jalankan `04-pemesanan.cy.ts` lebih dulu dengan `ALLOW_WRITES=true` |

---

## 7. Batasan yang perlu ditulis di laporan

- Pengujian menulis data uji ke database **produksi** (akun, kamar, booking, keluhan) bila
  `ALLOW_WRITES`/`ALLOW_REGISTRATION` diaktifkan. Gunakan tenant uji khusus.
- Formulir pemesanan tidak memiliki tanggal check-out; BVA "check-in = check-out" diuji lewat
  padanan tanggal masuk hari ini + durasi 1 periode (lihat catatan BVA-09).
- Persetujuan/penolakan booking oleh owner hanya diotomatiskan untuk booking buatan pengujian;
  penolakan booking nyata diuji manual agar data pengguna tidak berubah.
