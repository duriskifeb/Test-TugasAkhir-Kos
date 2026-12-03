# Template Laporan Hasil Pengujian Fase 4

> **Semua sel hasil pada dokumen ini sengaja kosong.** Diisi oleh Rizky setelah pengujian
> benar-benar dijalankan. Jangan menyalin angka dari dokumen lain atau dari buku tolok ukur.
> UAT (3.11.4) dan UEQ-S (3.11.5) tidak termasuk dalam laporan ini.

## 1. Info pelaksanaan

| Item | Isi |
|---|---|
| Tanggal pengujian | |
| Commit aplikasi yang diuji | `fb08ce5` (isi bila berbeda) |
| URL target | `https://www.buildkos.web.id/` |
| Perangkat keras | |
| Sistem operasi | |
| Peramban (versi) | |
| Versi Cypress | |
| Versi k6 | |
| Pelaksana | |

## 2. Rekap per modul

| Modul pengujian | Total test case | Passed | Not passed | Keterangan |
|---|---|---|---|---|
| Black-box (EP/BVA/Decision Table) — pengujian fungsional FR01–FR18 dan NFR01 tanpa melihat kode | | | | |
| Cypress — pengujian end-to-end otomatis alur utama pada peramban | | | | |
| k6 — pengujian beban halaman publik, landing page, login, dan dasbor | | | | |

## 3. Hasil black-box (format Tabel 4.1)

Rincian tiap kasus, termasuk ID, masukan, dan metode, ada di `black-box-kasus-uji.md`.
Kolom hasil di bawah diringkas per kebutuhan.

| No | Modul / FR | Partisi valid | Partisi tidak valid | Hasil yang diharapkan | Hasil / Kesimpulan |
|---|---|---|---|---|---|
| 1 | Login (FR01) | Email terdaftar + kata sandi benar | Kata sandi salah; email tidak terdaftar; kolom kosong | Valid: masuk ke dasbor sesuai peran. Tidak valid: pesan galat, tetap di halaman login. | |
| 2 | Logout (FR02) | Klik Keluar | Membuka dasbor setelah logout | Sesi berakhir dan kembali ke landing page; dasbor meminta login lagi. | |
| 3 | Registrasi & onboarding (FR03) | Data lengkap, email `@gmail.com`, subdomain belum dipakai | Subdomain sudah dipakai; email bukan `@gmail.com`; kata sandi < 6 karakter | Valid: akun dan tenant UNVERIFIED terbentuk. Tidak valid: ditolak dengan pesan galat. | |
| 4 | Manajemen staff (FR04) | Undangan staff dengan data valid | Email tidak valid / sudah terdaftar | Staff tercatat; undangan tidak valid ditolak. | |
| 5 | Dasbor (FR05) | Owner/staff membuka dasbor | Pengunjung membuka dasbor | Ringkasan tampil; pengunjung dialihkan ke login. | |
| 6 | Cabang (FR06) | Tambah cabang, subdomain unik | Subdomain sudah dipakai | Cabang tersimpan; subdomain ganda ditolak. | |
| 7 | Kamar (FR07) | Harga dan status valid | Harga kosong/0/negatif; nama kosong | Kamar tersimpan; masukan tidak valid ditolak. | |
| 8 | Penyewa & tagihan (FR08) | Jumlah dan jatuh tempo valid | Jumlah kosong/0/negatif | Tagihan tersimpan dan status dapat diperbarui; jumlah tidak valid ditolak. | |
| 9 | Website Builder (FR09) | Simpan tema, urutan, dan 6 foto | Foto ke-7; nomor WhatsApp tidak valid | Perubahan tersimpan; foto ke-7 ditolak/dibatasi. | |
| 10 | Publikasi (FR10) | Tenant VERIFIED | Tenant UNVERIFIED/REVOKED | Halaman 200; tenant tidak aktif 404. | |
| 11 | Pemesanan (FR11) | Formulir lengkap untuk kamar `available` | Kamar tidak tersedia; nomor telepon kosong; tanggal lampau | Booking `pending` tercatat pada kamar yang dipilih; masukan tidak valid ditolak. | |
| 12 | Keluhan (FR12) | Laporan dengan deskripsi dan prioritas | Deskripsi kosong | Laporan tersimpan dan status dapat diubah; deskripsi kosong ditolak. | |
| 13 | Verifikasi tenant (FR13) | Admin verify/unverify/suspend | Non-admin membuka halaman verifikasi | Aksi admin berhasil; non-admin tidak punya akses. | |
| 14 | Pengaturan profil kos (FR14) | Nama/alamat/deskripsi valid | Subdomain milik kos lain | Perubahan tersimpan; subdomain ganda ditolak. | |
| 15 | Booking (FR15) | Setujui/tolak pengajuan | Menyetujui tanpa mencocokkan bukti | Status berubah; persetujuan tanpa verifikasi bukti tidak dapat dilakukan. | |
| 16 | Laporan keuangan (FR16) | Owner membuka laporan | Tenant tanpa transaksi | Ringkasan dan 12 bulan tampil; data kosong tidak menghasilkan galat. | |
| 17 | Dasbor penyewa (FR17) | Penyewa membuka dasbor/tagihan | Membuka tagihan penyewa lain | Data miliknya tampil; data penyewa lain tidak tampil. | |
| 18 | Landing page (FR18) | Buka `/` | Buka route tidak dikenal | Landing page tampil; route tidak dikenal 404. | |
| 19 | Isolasi antar-tenant (NFR01) | Owner membuka data sendiri | Owner membuka data tenant lain | Data tenant lain tidak tampil dan tidak dapat diubah (RLS). | |
| 20 | BVA harga kamar | Harga = 1 | Harga = 0; harga negatif | Nilai 1 diterima; 0 dan negatif ditolak. | |
| 21 | BVA galeri | 6 foto | Foto ke-7 | 6 diterima; ke-7 ditolak/dibatasi. | |
| 22 | BVA tanggal masuk | Hari ini | Kemarin; kosong; check-in = check-out | Hari ini diterima; tanggal lampau/kosong ditolak; padanan tanggal sama mengikuti catatan BVA-09. | |
| 23 | BVA jumlah kamar | Jumlah = 1 | Jumlah = 0 | 1 kamar dibuat; 0 ditolak. | |
| 24 | Decision Table hak akses | Aksi sesuai peran | Aksi di luar peran | Hanya aksi yang diizinkan yang berhasil. | |
| 25 | Decision Table booking | Kamar tersedia + tenant VERIFIED | Kamar terisi/perawatan; tenant tidak VERIFIED | Booking dibuat/menunggu validasi; kombinasi lain ditolak. | |

## 4. Hasil Cypress per berkas spec

| Berkas spec | Jumlah skenario | Lulus | Gagal | Tautan tangkapan layar kegagalan |
|---|---|---|---|---|
| `01-autentikasi-onboarding.cy.ts` | | | | |
| `02-pengelolaan-tenant-kamar.cy.ts` | | | | |
| `03-website-builder-halaman-publik.cy.ts` | | | | |
| `04-pemesanan.cy.ts` | | | | |
| `05-pembayaran-keluhan.cy.ts` | | | | |
| **Total** | | | | |

Catatan pelaksanaan Cypress (mis. kasus pending karena akun belum diisi, kenaikan batas waktu):

| Spec | Catatan |
|---|---|
| | |

## 5. Hasil k6 per skenario

| Skenario | Beban (rencana) | Waktu respons rata-rata | p(95) | Maks | Error rate | Requests/detik | Kriteria Tabel 3.6 | Kesimpulan |
|---|---|---|---|---|---|---|---|---|
| S1 — Halaman publik kos | 50 VU | | | | | | Rata-rata < 300 ms; error 0% | |
| S2 — Landing page platform | 50 VU | | | | | | Rata-rata < 300 ms; error 0% | |
| S3 — Login dan dasbor owner | 25 VU | | | | | | Tidak ada error 5xx | |

## 6. Daftar temuan / ketidaksesuaian

| No | Tanggal | Modul/FR | Uraian temuan | Bukti | Dampak | Status |
|---|---|---|---|---|---|---|
| | | | | | | |

Termasuk di sini bila bug Lampiran B (mis. tombol Booking tidak bereaksi) muncul kembali.
