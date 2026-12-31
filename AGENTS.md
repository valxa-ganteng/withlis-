# Aturan kerja untuk agent — Withlis (web)

Baca `HANDOFF.md` di `/workspace/withlis-v8/` sebelum mengubah apa pun.
Dokumen ini aturan ringkas yang mengikat.

## 1. JANGAN sentuh database Supabase production

- Project: `https://yurrdewwffpptssxjqba.supabase.co`
- RLS ketat sudah aktif dan terverifikasi. `select` langsung ke tabel = `[]`; akses
  data hanya lewat **RPC** (`supabase/rls_ketat.sql`).
- **Dilarang**: menjalankan ulang `supabase/schema.sql`, `ALTER`/`DROP` policy tabel,
  mematikan RLS, mengganti publishable key, atau query langsung ke tabel dari kode.
- Semua query harus lewat helper/RPC yang sudah ada di `assets/sync.js` dan
  `assets/auth.js`. Kalau butuh data baru, pakai pola RPC yang sama.
- Kode pairing dan data user ada di Supabase, bukan di perangkat — jangan ubah
  format `Sync.join(code)` tanpa migrasi.

## 2. File yang sudah stabil — jangan dirombak

| File | Aturan |
|---|---|
| `assets/app.js` — `openModal`/`closeModal` + MutationObserver `#modal-root` | wajib dipertahankan; ini yang mencegah layar beku (`overflow:hidden` nyangkut) |
| `assets/background.js` — gambar ulang canvas setelah resize + event `withlis-bg` | wajib; dipakai sampling warna bar |
| `sw.js` | naikkan cache `withlis-vNN` setiap rilis web |
| `index.html` — `.screen-enter { animation: none; }` + nav translusen | jangan kembalikan animasi `screenIn` |

## 3. Alur rilis web

1. Edit di repo ini (sumber utama untuk aset web).
2. `sw.js`: `withlis-vNN` → `NN+1`.
3. Salin file web yang berubah ke `app/src/main/assets/www/` (repo app) sebelum build APK.
4. APK: lihat aturan di repo app (`AGENTS.md` di sana).
5. Commit + push `main`; tunggu ±45 detik; verifikasi `version.json` live:
   `web`/`apk` naik dan `apkSha256` cocok dengan `sha256sum` APK yang diunduh.
6. Update `CHANGELOG`/`README` di `/workspace/withlis-v8/`.

## 4. Yang dilarang

- Ganti keystore/signing config (hanya `~/.withlis/withlis-release-v2.jks`).
- Push `.github/workflows/*` (token tidak punya scope `workflow` → 403).
- Commit APK lama ke `apk/` — hapus versi lama, simpan satu versi aktif.
- Menyentuh `assets/sync.js` / `assets/auth.js` bagian RPC tanpa alasan.

## 5. Bahasa

User berbahasa Indonesia santai. Ringkas, pakai tabel, langsung ke inti.
Verifikasi live sebelum menyatakan selesai.
