---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["src/app/globals.css","src/app/layout.tsx"]
---

# Surface brief: Build Kos (landing, auth, dashboard, admin, halaman publik kos)

Scope dan mode: satu sistem desain untuk seluruh aplikasi. Landing dan halaman publik kos = Persuade. Auth, dashboard owner/staff/renter, dan admin = Operate. Tampilan terang saja (PRODUCT.md).

Audiens dan tugas: empat aktor setara. Pemilik dan staf mengelola kamar, penyewa, pembayaran, keluhan; calon penyewa mencari dan memesan kamar; admin memverifikasi pemilik.

Konten dan bukti: tidak ada testimoni, pelanggan, atau harga; jangan mengarang. Data contoh pada landing diberi label contoh.

Keputusan terbuka: foto properti asli belum ada; halaman publik memakai foto yang diunggah pemilik.

## Direction contract

THESIS: Satu lantai tegel. Setiap kamar adalah satu ubin dan motifnya adalah statusnya. Menolak hero dua kolom dengan mockup dashboard palsu dan tiga kartu fitur sama besar.

OWN-WORLD: Terang saja. Alas abu-biru muda, garis spesi tipis, biru kobalt sebagai satu-satunya aksen sistem, amber hanya untuk logo dan status perbaikan. Tinta datar dengan pola bertepi tegas, nol gradasi, nol blur dekoratif. Judul Bricolage Grotesque, UI Geist, angka Geist Mono tabular. Radius 8 untuk kontrol dan ubin, 14 untuk kartu dan modal. Status memakai motif (kosong: kontur, terisi: isi + berlian, perbaikan: garis diagonal, menunggu: titik), tidak hanya warna.

STORY: Pengunjung paham dalam beberapa detik bahwa kamar, tagihan, keluhan, dan website kos ada di satu tempat, lalu mendaftar atau masuk. Calon penyewa melihat ubin kamar kosong dan memesan.

FIRST VIEWPORT: Nav satu baris 64px: logo rumah amber, tautan, Masuk, Daftar. Judul besar rata kiri maksimal dua baris, subteks maksimal 20 kata, tombol utama Daftar dan satu tombol sekunder Masuk. Di bawahnya lantai tegel penuh lebar berisi 24 ubin kamar dengan keempat status: 12 kolom dua baris (dua lantai) pada layar lebar, 8 kolom di tablet, 4 kolom di ponsel. Keputusan: 12x2 menggantikan 6x4 yang semula ditulis, supaya kedua tombol dan lantai muat di layar 1366x768 tanpa scroll. Ubin menyala saat disentuh atau difokus (isian berbalik). Tombol utama terlihat tanpa scroll.

FORM: Tegel Kunci, posisi 7 dari 7 daftar saya. seed:786365f34cd9a127

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
