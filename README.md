# Withlis — Bucket List Berdua

Aplikasi wishlist & patungan untuk pasangan. Tempel link TikTok / Instagram Reels /
Google Maps / Shopee langsung ke dalam app, video bisa diputar di dalam, dan wishlist
tersinkron antar dua HP lewat Supabase.

## Struktur

```
index.html            # app shell + token Supabase (publishable key)
assets/
  store.js            # state (localStorage, versioned)
  icons.js            # Material Symbols + brand SVG (TikTok/IG/Maps/Shopee)
  link.js             # parser link TikTok/IG/Maps/Shopee + oEmbed/microlink
  media.js            # extractor media + lokasi (backend / fallback lokal)
  screens.js          # semua template layar (home, item, patungan, kita, tambah, modal)
  sync.js             # sync Supabase per kode pairing
  auth.js             # login Google (OAuth PKCE) + waitlist kode undangan
  notify.js           # notifikasi dalam & luar aplikasi
  widget.js           # jembatan home screen widget Android
  app.js              # router + interaksi
  icon-192.png        # ikon PWA (foto, 1:1)
  icon-512.png
  icon-maskable-192.png / icon-maskable-512.png   # versi safe-zone 78%
  apple-touch-icon.png / favicon-16.png / favicon-32.png
  icon.svg / icon-maskable.svg                    # fallback (foto di-embed)
sw.js                 # service worker (offline + push handler)
manifest.webmanifest  # manifest PWA (any + maskable)
backend/extract-core.js                 # inti extractor (dipakai Edge Function & Vercel)
supabase/functions/withlis-extract/index.ts  # Edge Function (Deno)
api/extract.js        # alternatif Vercel serverless (/api/extract)
supabase/schema.sql   # DDL tabel withlis_space + bucket storage wishlist-media
```

## Media & Lokasi Otomatis (v2.3)

Tempel link TikTok / Instagram / YouTube → app mengambil video bersih (tanpa watermark),
thumbnail, judul, caption, dan **mendeteksi nama tempat** di caption untuk link Google Maps.

- **TikTok** — `tikwm.com` (CORS `*`), dapat `.mp4` tanpa watermark + cover + judul.
- **YouTube** — oEmbed + thumbnail HD (`maxresdefault` → `hqdefault`), diputar lewat
  iframe `youtube-nocookie.com/embed/<id>?modestbranding=1&rel=0&controls=1`.
- **Instagram** — `og:video` / `og:image` / `og:description` (tanpa login). Kalau akun
  privat / login wall, app jatuh mulus ke input manual.
- **Lokasi** — parser caption: penanda `📍`, `Lokasi:`, `Alamat:`, `Address:` dan frasa
  `di <Nama Tempat>`; hasil → `locationName` + `mapsUrl`
  (`https://www.google.com/maps/search/?api=1&query=...`). Tanpa API berbayar.
- **Pemutar** — `<video poster controls playsinline preload="metadata">` untuk TikTok/IG,
  iframe minimalis untuk YouTube. Kartu wishlist menampilkan badge lokasi + tombol
  **Buka di Google Maps**.

### Deploy backend (opsional tapi disarankan)

Tanpa backend, TikTok & YouTube sudah jalan dari browser (fallback lokal). Untuk
Instagram + penyimpanan permanen ke Supabase Storage, deploy salah satu:

**Supabase Edge Function**

```bash
supabase functions deploy withlis-extract --no-verify-jwt
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<service_role_key>
```

**Vercel** — file `api/extract.js` otomatis jadi `/api/extract`; set env
`SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` di dashboard Vercel.

Lalu di Supabase → SQL Editor jalankan bagian **STORAGE** di `supabase/schema.sql`
(membuat bucket publik `wishlist-media`, limit 20 MB, read-only untuk anon; tulis hanya
lewat service role). Tanpa `SUPABASE_SERVICE_ROLE_KEY`, extractor tetap mengembalikan URL
CDN langsung.

Frontend memanggil endpoint default
`https://<ref>.supabase.co/functions/v1/withlis-extract`; bisa diganti lewat
`WithlisMedia.setEndpoint(url)` (tersimpan di `localStorage` key `withlis.extractor.v1`).

## Konfigurasi Supabase

Nilai ada di `index.html`:

```html
window.WITHLIS_SUPABASE = { url: "https://<ref>.supabase.co", key: "sb_publishable_..." };
```

Jalankan `supabase/schema.sql` di Supabase → SQL Editor → Run (sekali saja).

### Login Google

Provider Google **belum aktif** di project Supabase default. Untuk mengaktifkannya:

1. Supabase → Authentication → Providers → Google → ON
2. Isi **Client ID** & **Client Secret** dari Google Cloud Console
   (OAuth client type = Web, Authorized redirect URI =
   `https://<ref>.supabase.co/auth/v1/callback`)
3. Tambahkan redirect URL app di Supabase → Authentication → URL Configuration:
   `https://valxa-ganteng.github.io/withlis-/`

Aplikasi memakai alur **OAuth 2.0 Authorization Code + PKCE** (tanpa client secret di
browser), jadi otomatis aman untuk PWA + APK.

## Waitlist

Pendaftaran waitlist menghasilkan kode berbentuk `WL-XX-XXX`. Kode disimpan di tabel
`withlis_space` dengan `data.kind = 'waitlist'`. Kode bisa dicek dari app lewat
menu **Akun → Gabung waitlist**.

## Ikon aplikasi

Ikon memakai foto (1:1, fokus wajah berdua). Ukuran tersedia: `icon-192`, `icon-512`,
`apple-touch-icon` (180), `favicon-16/32`, `icon-maskable-192/512` (isi 78% di atas latar
krem agar aman di safe-zone Android). `manifest.webmanifest` mendaftarkan `any` +
`maskable` terpisah, dan `index.html` memuat semua `<link rel="icon">` / `apple-touch-icon`.

## Notifikasi

Notifikasi memakai Web Notifications API + service worker (`sw.js`):

- Saklar **Notifikasi** di tab *Kita* meminta izin sistem → notifikasi muncul di
  notification bar / lock screen HP, walau app sedang tidak dibuka.
- Perubahan dari pasangan (wishlist baru, catatan baru, tabungan naik) otomatis
  memicu notifikasi saat sinkronisasi polling mendeteksi state remote yang lebih baru.
- `sw.js` juga punya handler `push` untuk web push / FCM dari shell Android.

## Widget Android

Widget membaca ringkasan dari `localStorage` lewat jembatan `WithlisNative.updateWidget`.

## Menjalankan lokal

```bash
python3 -m http.server 8765
# buka http://localhost:8765/index.html
```

## Deploy

GitHub Pages: branch `main`, root repo.
