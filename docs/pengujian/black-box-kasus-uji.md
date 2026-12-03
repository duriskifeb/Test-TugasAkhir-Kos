# Kasus Uji Black-box — EP, BVA, dan Decision Table (Fase 4)

Dokumen ini disiapkan untuk **Subbab 3.11.1** dan menjadi kerangka **Tabel 4.1** pada laporan.

- Aplikasi yang diuji: `https://www.buildkos.web.id/` (lingkungan produksi).
- Cakupan: FR01–FR18 (Tabel 3.4) dan NFR01 (isolasi data antar-tenant).
- Teknik: Equivalence Partitioning (EP), Boundary Value Analysis (BVA), dan Decision Table.
- Kolom **Hasil aktual** dan **Status** sengaja **kosong**. Rizky mengisinya setelah menjalankan
  setiap kasus. Status yang dipakai: `Lulus` atau `Gagal`.

## Keterangan kolom Metode

Kolom `Metode` adalah tambahan untuk pelacakan pelaksanaan (bukan bagian Tabel 4.1 proposal):

- **Otomatis** — dijalankan Rizky lewat Cypress. Nama spec dicantumkan.
- **Manual** — dijalankan Rizky sendiri di peramban.

Kasus Cypress yang memerlukan penulisan data hanya berjalan bila `ALLOW_WRITES=true`
(lihat `PANDUAN-MENJALANKAN-PENGUJIAN.md`). Kasus yang tidak punya padanan otomatis tetap
manual, termasuk kasus yang menyentuh data pengguna asli.

---

## 1. Tabel kasus uji (Equivalence Partitioning)

| ID | Kebutuhan (FR) | Masukan | Hasil yang diharapkan | Metode | Hasil aktual | Status |
|---|---|---|---|---|---|---|
| BB-FR01-01 | FR01 Login | Email terdaftar + kata sandi benar (owner) | Masuk ke `/dashboard` | Otomatis — `01-autentikasi-onboarding.cy.ts` | | |
| BB-FR01-02 | FR01 Login | Email terdaftar + kata sandi salah | Ditolak, pesan "Email atau kata sandi salah", tetap di `/login` | Otomatis — `01-autentikasi-onboarding.cy.ts` | | |
| BB-FR01-03 | FR01 Login | Email dan kata sandi kosong | Pesan "Email wajib diisi." dan "Kata sandi wajib diisi.", tetap di `/login` | Otomatis — `01-autentikasi-onboarding.cy.ts` | | |
| BB-FR01-04 | FR01 Login | Email tanpa tanda `@` | Pesan "Harap menggunakan @ pada alamat email." | Otomatis — `01-autentikasi-onboarding.cy.ts` | | |
| BB-FR01-05 | FR01 Login | Login admin | Masuk ke `/admin/dashboard` | Otomatis — `01-autentikasi-onboarding.cy.ts` | | |
| BB-FR01-06 | FR01 Login | Login staff | Masuk ke `/dashboard` sesuai peran staff | Otomatis — `01-autentikasi-onboarding.cy.ts` | | |
| BB-FR01-07 | FR01 Login | Login penyewa | Masuk ke `/renter/dashboard` | Otomatis — `01-autentikasi-onboarding.cy.ts` | | |
| BB-FR02-01 | FR02 Logout | Klik Keluar dari menu akun | Sesi berakhir, kembali ke landing page `/` | Otomatis — `01-autentikasi-onboarding.cy.ts` | | |
| BB-FR02-02 | FR02 Logout | Membuka `/dashboard` setelah logout | Dialihkan ke `/login` | Otomatis — `01-autentikasi-onboarding.cy.ts` | | |
| BB-FR03-01 | FR03 Registrasi | Data lengkap, email `@gmail.com`, subdomain belum dipakai | Akun aktif, diarahkan ke onboarding, tenant UNVERIFIED | Otomatis — `01-autentikasi-onboarding.cy.ts` (perlu `ALLOW_REGISTRATION=true`) | | |
| BB-FR03-02 | FR03 Registrasi | Email bukan `@gmail.com` | Ditolak, pesan "Harap menggunakan email Google (@gmail.com)." | Otomatis — `01-autentikasi-onboarding.cy.ts` | | |
| BB-FR03-03 | FR03 Registrasi | Konfirmasi kata sandi berbeda | Ditolak, pesan "Konfirmasi kata sandi tidak cocok." | Otomatis — `01-autentikasi-onboarding.cy.ts` | | |
| BB-FR03-04 | FR03 Registrasi | Kata sandi 5 karakter | Ditolak, pesan "Kata sandi minimal 6 karakter." | Otomatis — `01-autentikasi-onboarding.cy.ts` | | |
| BB-FR03-05 | FR03 Onboarding | Subdomain sudah dipakai kos lain | Ditolak saat pendaftaran/onboarding dengan pesan galat | Manual | | |
| BB-FR03-06 | FR03 Onboarding | Nama kos kurang dari 3 karakter atau kosong, lalu klik Lanjut | Pesan "Nama kos minimal 3 karakter.", tidak lanjut ke langkah berikut | Otomatis — `01-autentikasi-onboarding.cy.ts`; sisanya manual (unggah SKU & pin peta) | | |
| BB-FR04-01 | FR04 Staff | Owner mengundang staff dengan nama, email, dan nomor telepon valid | Staff tercatat dan menerima tautan undangan | Manual | | |
| BB-FR04-02 | FR04 Staff | Email staff tidak valid / sudah terdaftar | Ditolak dengan pesan galat, staff tidak dibuat | Manual | | |
| BB-FR05-01 | FR05 Dasbor | Owner membuka `/dashboard` | Ringkasan okupansi, jumlah kamar, dan pendapatan tampil | Manual (halaman dimuat; angka harus cocok dengan data) | | |
| BB-FR05-02 | FR05 Dasbor | Pengunjung belum masuk membuka `/dashboard` | Dialihkan ke `/login` | Manual | | |
| BB-FR06-01 | FR06 Cabang | Tambah cabang dengan nama, subdomain unik, alamat, deskripsi | Cabang baru tersimpan dan tampil di daftar cabang | Manual (formulir onboarding cabang) | | |
| BB-FR06-02 | FR06 Cabang | Subdomain cabang sudah dipakai | Ditolak dengan pesan galat, tidak ada cabang ganda | Manual | | |
| BB-FR07-01 | FR07 Kamar | Tambah kamar: nama, harga, fasilitas, status `available` | Kamar tersimpan dan tampil di daftar kamar | Otomatis — `02-pengelolaan-tenant-kamar.cy.ts` (perlu `ALLOW_WRITES=true`) | | |
| BB-FR07-02 | FR07 Kamar | Nama kamar kosong / harga kosong | Ditolak, kamar tidak tersimpan | Otomatis — `02-pengelolaan-tenant-kamar.cy.ts` (BVA harga 0) | | |
| BB-FR07-03 | FR07 Kamar | Hapus kamar | Kamar hilang dari daftar | Otomatis — `02-pengelolaan-tenant-kamar.cy.ts` | | |
| BB-FR07-04 | FR07 Kamar | Staff membuka `/dashboard/staff-rooms` | Hanya kamar cabang tugasnya yang tampil | Otomatis — `02-pengelolaan-tenant-kamar.cy.ts` | | |
| BB-FR08-01 | FR08 Tagihan | Tagihan dengan jumlah dan jatuh tempo valid | Tagihan tersimpan dan status dapat diperbarui | Manual | | |
| BB-FR08-02 | FR08 Tagihan | Jumlah tagihan kosong atau negatif | Ditolak dengan pesan galat | Manual (BVA jumlah tagihan) | | |
| BB-FR08-03 | FR08 Tagihan | Verifikasi bukti pembayaran penyewa sebagai lunas | Status tagihan berubah menjadi lunas | Manual (data penyewa asli) | | |
| BB-FR09-01 | FR09 Builder | Ubah judul hero, tema, dan urutan section lalu simpan | Perubahan tersimpan dan tampil pada pratinjau/halaman publik | Otomatis untuk judul hero — `03-...cy.ts`; tema & drag-and-drop manual | | |
| BB-FR09-02 | FR09 Builder | Galeri berisi 6 foto | Enam foto diterima | Otomatis (batas ditampilkan) + manual unggah; lihat BVA-04 | | |
| BB-FR09-03 | FR09 Builder | Unggah foto galeri ke-7 | Ditolak/dibatasi; slot ke-7 tidak tersedia | Otomatis (slot 7 tidak ada) + manual unggah; lihat BVA-05 | | |
| BB-FR09-04 | FR09 Builder | Nomor WhatsApp kos diisi nomor tidak valid | Ditolak atau tidak tersimpan dengan pesan galat | Manual | | |
| BB-FR10-01 | FR10 Publikasi | Buka `/kos/[subdomain]` tenant VERIFIED | Halaman publik tampil (HTTP 200) | Otomatis — `03-website-builder-halaman-publik.cy.ts` | | |
| BB-FR10-02 | FR10 Publikasi | Buka `/kos/[subdomain]` tenant UNVERIFIED/REVOKED | HTTP 404, halaman tidak tampil | Otomatis — `03-website-builder-halaman-publik.cy.ts` | | |
| BB-FR11-01 | FR11 Pemesanan | Formulir lengkap: nama, telepon, email, tanggal masuk, kamar `available` | Booking `pending` tercatat pada kamar yang dipilih | Otomatis — `04-pemesanan.cy.ts` (perlu `ALLOW_WRITES=true`) | | |
| BB-FR11-02 | FR11 Pemesanan | Nomor telepon kosong | Ditolak, tetap di halaman checkout | Otomatis — `04-pemesanan.cy.ts` (validasi formulir) | | |
| BB-FR11-03 | FR11 Pemesanan | Kamar berstatus `occupied`/`maintenance` | Ditolak, pesan "Kamar ini tidak bisa dipesan" | Manual | | |
| BB-FR11-04 | FR11 Pemesanan | Klik tombol Booking pada kartu kamar | Halaman checkout terbuka | Otomatis — `04-pemesanan.cy.ts` (kandidat bug Lampiran B bila gagal) | | |
| BB-FR12-01 | FR12 Keluhan | Tambah laporan keluhan dengan deskripsi dan prioritas | Laporan tersimpan dan tampil di daftar | Otomatis — `05-pembayaran-keluhan.cy.ts` (perlu `ALLOW_WRITES=true`) | | |
| BB-FR12-02 | FR12 Keluhan | Deskripsi keluhan kosong | Ditolak (kolom wajib), laporan tidak dibuat | Manual | | |
| BB-FR12-03 | FR12 Keluhan | Ubah status keluhan menjadi "sedang dikerjakan"/"selesai" | Status berubah dan tampil pada daftar | Manual | | |
| BB-FR13-01 | FR13 Verifikasi | Admin memverifikasi tenant | Status tenant menjadi VERIFIED dan halaman publik aktif | Manual (data tenant uji) | | |
| BB-FR13-02 | FR13 Verifikasi | Non-admin membuka `/admin/verifikasi` | Dialihkan keluar dari halaman admin | Otomatis — `02-pengelolaan-tenant-kamar.cy.ts` | | |
| BB-FR13-03 | FR13 Verifikasi | Admin mencabut akses (suspend) tenant | Status REVOKED, halaman publik 404 | Manual | | |
| BB-FR14-01 | FR14 Pengaturan | Ubah nama, alamat, deskripsi kos | Tersimpan dan tampil pada halaman publik | Manual | | |
| BB-FR14-02 | FR14 Pengaturan | Subdomain diubah ke subdomain milik kos lain | Ditolak, pesan subdomain sudah dipakai | Manual | | |
| BB-FR15-01 | FR15 Booking | Owner membuka `/dashboard/bookings` | Daftar pengajuan pemesanan tampil | Otomatis — `05-pembayaran-keluhan.cy.ts` | | |
| BB-FR15-02 | FR15 Booking | Owner menyetujui booking uji yang sudah ada bukti pembayaran | Status menjadi "Disetujui" | Otomatis — `05-pembayaran-keluhan.cy.ts` (perlu `ALLOW_WRITES=true`) | | |
| BB-FR15-03 | FR15 Booking | Owner menolak booking | Status menjadi "Ditolak" | Manual (agar booking pengguna asli tidak tersentuh) | | |
| BB-FR16-01 | FR16 Laporan | Owner membuka `/dashboard/financial-report` | Ringkasan pendapatan dan 12 bulan tampil | Otomatis (halaman terbuka) + manual (angka cocok) | | |
| BB-FR16-02 | FR16 Laporan | Tenant tanpa transaksi membuka laporan | Tampil ringkasan nol/kosong tanpa galat | Manual | | |
| BB-FR17-01 | FR17 Penyewa | Penyewa membuka `/renter/dashboard` dan `/renter/dashboard/tagihan` | Hunian, kamar, dan tagihan miliknya tampil | Otomatis — `05-pembayaran-keluhan.cy.ts` | | |
| BB-FR17-02 | FR17 Penyewa | Penyewa membuka tagihan milik penyewa lain | Data tidak tampil (ditolak/difilter RLS) | Manual | | |
| BB-FR18-01 | FR18 Landing | Buka `/` tanpa login | Landing page tampil dengan tautan daftar/masuk | Otomatis — `01-...cy.ts`, `03-...cy.ts` | | |
| BB-FR18-02 | FR18 Landing | Buka route yang tidak ada, mis. `/tidak-ada` | HTTP 404 | Manual | | |
| BB-NFR01-01 | NFR01 Isolasi | Owner membuka data tenant miliknya | Data tampil | Manual | | |
| BB-NFR01-02 | NFR01 Isolasi | Owner membuka URL data tenant lain (UUID acak) | 404/ditolak, data tenant lain tidak tampil | Otomatis — `02-pengelolaan-tenant-kamar.cy.ts` | | |

---

## 2. Boundary Value Analysis

| ID | Kebutuhan (FR) | Masukan (nilai batas) | Hasil yang diharapkan | Metode | Hasil aktual | Status |
|---|---|---|---|---|---|---|
| BB-BVA-01 | FR07 Kamar | Harga kamar = 0 | Ditolak, kamar tidak tersimpan | Otomatis — `02-pengelolaan-tenant-kamar.cy.ts` | | |
| BB-BVA-02 | FR07 Kamar | Harga kamar negatif (mis. −1) | Ditolak; kolom harga tidak menerima tanda minus | Manual | | |
| BB-BVA-03 | FR07 Kamar | Harga kamar = 1 (positif terkecil) | Diterima dan tersimpan | Otomatis — `02-pengelolaan-tenant-kamar.cy.ts` | | |
| BB-BVA-04 | FR09 Builder | Galeri tepat 6 foto | Diterima; enam foto tersimpan | Manual + batas kapasitas diperiksa otomatis | | |
| BB-BVA-05 | FR09 Builder | Galeri foto ke-7 | Ditolak/dibatasi; tidak ada slot ke-7 | Otomatis (slot ke-7 tidak tersedia) + manual unggah | | |
| BB-BVA-06 | FR11 Pemesanan | Tanggal masuk = hari ini | Diterima (batas bawah tanggal) | Otomatis — `04-pemesanan.cy.ts` | | |
| BB-BVA-07 | FR11 Pemesanan | Tanggal masuk = kemarin (tanggal lampau) | Ditolak oleh validasi tanggal | Otomatis — `04-pemesanan.cy.ts` | | |
| BB-BVA-08 | FR11 Pemesanan | Tanggal masuk kosong | Ditolak, tetap di halaman checkout | Otomatis — `04-pemesanan.cy.ts` | | |
| BB-BVA-09 | FR11 Pemesanan | Check-in dan check-out pada tanggal yang sama | Diterima sebagai sewa mulai hari ini dengan durasi 1 periode; **aplikasi tidak memiliki kolom check-out terpisah** (lihat catatan di bawah) | Manual | | |
| BB-BVA-10 | FR06/FR03 Jumlah kamar | Jumlah kamar pada tipe kamar = 0 | Ditolak, tidak ada kamar dibuat | Manual | | |
| BB-BVA-11 | FR06/FR03 Jumlah kamar | Jumlah kamar pada tipe kamar = 1 | Diterima, satu kamar dibuat | Manual | | |
| BB-BVA-12 | FR08 Tagihan | Jumlah tagihan = 0 | Ditolak, tagihan tidak dibuat | Manual | | |
| BB-BVA-13 | FR08 Tagihan | Jumlah tagihan negatif | Ditolak, tagihan tidak dibuat | Manual | | |

**Catatan BVA tanggal (jujur pada laporan):** formulir pemesanan hanya memiliki **Tanggal Masuk**
dan **lama sewa**, bukan tanggal check-out. Karena itu "check-in dan check-out di tanggal yang sama"
tidak dapat diuji persis seperti bunyi proposal; padanan terdekat adalah tanggal masuk = hari ini
dengan lama sewa 1 periode (BB-BVA-09). Hal ini perlu ditulis pada Bab IV agar tidak menimbulkan
kesan bahwa kolom check-out diuji padahal tidak ada.

---

## 3. Decision Table 1 — Matriks hak akses 4 aktor

Keterangan sel: **D** = diizinkan, **T** = ditolak/dialihkan, **S** = hanya data tenant sendiri.

| Aksi | Admin Platform | Owner | Staff | Penyewa/Pengunjung |
|---|---|---|---|---|
| Melihat data tenant lain | D (semua tenant) | T (hanya tenant sendiri) | T (hanya cabang tugas) | T |
| Mengubah data kamar | T (bukan pemilik) | D (tenant sendiri) | D (cabang tugas) | T |
| Memvalidasi pembayaran | T | D (tenant sendiri) | D (cabang tugas) | T |
| Memverifikasi/menangguhkan tenant | D | T | T | T |
| Menambah/menghapus staff | T | D (tenant sendiri) | T | T |
| Mengubah website builder | T | D (tenant sendiri) | T | T |
| Membuat booking | T (akun pengelola tidak boleh menyewa) | T | T | D |
| Melihat dasbor penyewa | T | T | T | D (milik sendiri) |

Kasus uji yang diturunkan:

| ID | Aksi | Aktor | Hasil yang diharapkan | Metode | Hasil aktual | Status |
|---|---|---|---|---|---|---|
| BB-DT1-01 | Buka halaman verifikasi | Admin | Halaman tampil | Otomatis — `02-...cy.ts` | | |
| BB-DT1-02 | Buka halaman verifikasi | Owner | Dialihkan keluar | Otomatis — `02-...cy.ts` | | |
| BB-DT1-03 | Buka kamar cabang tugas | Staff | Hanya kamar cabang tugas tampil | Otomatis — `02-...cy.ts` | | |
| BB-DT1-04 | Buka data tenant lain | Owner | 404/ditolak | Otomatis — `02-...cy.ts` (UUID acak) | | |
| BB-DT1-05 | Ubah kamar tenant lain | Owner | Ditolak (RLS) | Manual | | |
| BB-DT1-06 | Validasi pembayaran | Staff cabang tugas | Diizinkan untuk cabang tugasnya | Manual | | |
| BB-DT1-07 | Buat booking sebagai pengelola | Owner/Staff | Ditolak ("tidak bisa dipakai menyewa") | Manual | | |

---

## 4. Decision Table 2 — Aturan pembuatan booking

Kondisi: status kamar (C1), status tenant (C2), ada/tidak bukti pembayaran (C3).

| Aturan | C1 Status kamar | C2 Status tenant | C3 Bukti pembayaran | Aksi/keluaran |
|---|---|---|---|---|
| R1 | available | VERIFIED | Tidak ada | Booking dibuat, status `pending`, menunggu pembayaran |
| R2 | available | VERIFIED | Ada | Booking dibuat, menunggu validasi pembayaran owner/staff |
| R3 | available | Selain VERIFIED | Tidak ada | Ditolak (halaman kos 404/tidak menerima booking) |
| R4 | available | Selain VERIFIED | Ada | Ditolak (halaman kos 404/tidak menerima booking) |
| R5 | occupied | VERIFIED | Tidak ada | Ditolak ("Kamar ini tidak bisa dipesan") |
| R6 | occupied | VERIFIED | Ada | Ditolak ("Kamar ini tidak bisa dipesan") |
| R7 | occupied | Selain VERIFIED | Tidak ada | Ditolak (kos tidak aktif) |
| R8 | occupied | Selain VERIFIED | Ada | Ditolak (kos tidak aktif) |
| R9 | maintenance | VERIFIED | Tidak ada | Ditolak ("Kamar ini tidak bisa dipesan") |
| R10 | maintenance | VERIFIED | Ada | Ditolak ("Kamar ini tidak bisa dipesan") |
| R11 | maintenance | Selain VERIFIED | Tidak ada | Ditolak (kos tidak aktif) |
| R12 | maintenance | Selain VERIFIED | Ada | Ditolak (kos tidak aktif) |

| ID | Aturan | Masukan | Hasil yang diharapkan | Metode | Hasil aktual | Status |
|---|---|---|---|---|---|---|
| BB-DT2-01 | R1 | Kamar tersedia, tenant VERIFIED, tanpa bukti | Booking `pending` dibuat, halaman pembayaran tampil | Otomatis — `04-...cy.ts` (perlu `ALLOW_WRITES=true`) | | |
| BB-DT2-02 | R2 | Kamar tersedia, tenant VERIFIED, bukti diunggah | Status "Bukti terkirim", menunggu validasi | Otomatis — `04-...cy.ts` | | |
| BB-DT2-03 | R3, R4 | Tenant tidak VERIFIED | 404 saat halaman kos dibuka | Otomatis — `03-...cy.ts` (`KOS_UNVERIFIED_SUBDOMAIN`) | | |
| BB-DT2-04 | R5–R6 | Kamar `occupied` | Ditolak dengan pesan kamar tidak bisa dipesan | Manual | | |
| BB-DT2-05 | R9–R10 | Kamar `maintenance` | Ditolak dengan pesan kamar tidak bisa dipesan | Manual | | |
| BB-DT2-06 | R7, R8, R11, R12 | Tenant tidak VERIFIED + kamar tidak tersedia | 404; booking tidak dapat dibuat | Manual | | |

---

## 5. Pemetaan FR → kasus uji

| FR | Kasus uji |
|---|---|
| FR01 | BB-FR01-01 … 07 |
| FR02 | BB-FR02-01 … 02 |
| FR03 | BB-FR03-01 … 06, BB-BVA-10/11 |
| FR04 | BB-FR04-01 … 02 |
| FR05 | BB-FR05-01 … 02 |
| FR06 | BB-FR06-01 … 02, BB-BVA-10/11 |
| FR07 | BB-FR07-01 … 04, BB-BVA-01 … 03 |
| FR08 | BB-FR08-01 … 03, BB-BVA-12/13 |
| FR09 | BB-FR09-01 … 04, BB-BVA-04/05 |
| FR10 | BB-FR10-01 … 02 |
| FR11 | BB-FR11-01 … 04, BB-BVA-06 … 09, BB-DT2-01 … 06 |
| FR12 | BB-FR12-01 … 03 |
| FR13 | BB-FR13-01 … 03, BB-DT1-01/02 |
| FR14 | BB-FR14-01 … 02 |
| FR15 | BB-FR15-01 … 03, BB-DT2-01/02 |
| FR16 | BB-FR16-01 … 02 |
| FR17 | BB-FR17-01 … 02 |
| FR18 | BB-FR18-01 … 02 |
| NFR01 | BB-NFR01-01 … 02, BB-DT1-01 … 07 |
