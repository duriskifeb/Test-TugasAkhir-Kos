# Zed Toolkit — SaaS Indekos

Toolkit ini berisi instruksi proyek dan lima Skills untuk membantu AI memahami proyek TA SaaS Indekos.

## Isi
- `AGENTS.md` — instruksi yang selalu menjadi konteks Zed Agent.
- `.agents/skills/frontend-design/SKILL.md`
- `.agents/skills/nextjs-app-router/SKILL.md`
- `.agents/skills/supabase-multitenant/SKILL.md`
- `.agents/skills/testing-debugging/SKILL.md`
- `.agents/skills/code-review/SKILL.md`

## Cara memasang di Debian
1. Ekstrak ZIP ini.
2. Buka terminal pada root repository `Test-TugasAkhir-Kos`.
3. Salin `AGENTS.md` ke root repository.
4. Salin folder `.agents` ke root repository.

Contoh jika ZIP diekstrak ke `~/Downloads/zed-saas-indekos-toolkit`:

```bash
cd ~/Test-TugasAkhir-Kos
cp ~/Downloads/zed-saas-indekos-toolkit/AGENTS.md ./AGENTS.md
cp -r ~/Downloads/zed-saas-indekos-toolkit/.agents ./.agents
```

Jika folder `.agents` sudah ada, jangan langsung menimpanya. Gabungkan folder skill satu per satu dan pertahankan file yang sudah ada.

## Aktifkan di Zed
- Pastikan repository dibuka sebagai project/worktree tepercaya.
- Gunakan Zed Agent untuk mendapatkan dukungan langsung dari Zed terhadap `AGENTS.md` dan Zed Skills.
- Buka Settings → AI → Skills untuk melihat Skills project.
- Skills dapat dipanggil manual dengan `/frontend-design`, `/nextjs-app-router`, `/supabase-multitenant`, `/testing-debugging`, atau `/code-review`.
- Zed Agent juga dapat memilih skill yang relevan secara otomatis berdasarkan deskripsinya.

## Penting: jenis agent
Zed Agent native menggunakan konfigurasi Zed untuk Skills dan Instructions. External Agents melalui ACP atau Terminal Threads dapat memakai sistem instruksi/skills milik masing-masing. Jangan menganggap semua agent eksternal otomatis membaca Zed Skills. Periksa dokumentasi agent yang dipakai.

## Sebelum mulai
Minta agent melakukan audit read-only terhadap repository. Toolkit ini sengaja meminta AI memeriksa implementasi aktual terlebih dahulu, karena stack, schema, dan struktur kode dapat berubah.
