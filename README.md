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
  peta.js             # peta berdua: lokasi, tempat, riwayat
  call.js             # telepon & video call
  izin.js             # layar izin wajib (APK)
  background.js       # latar & animasi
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

## Media & Lokasi Otomatis (v2.4)

Tempel link TikTok / Instagram / YouTube → app mengambil video bersih (tanpa watermark),
thumbnail, judul, caption, dan **mendeteksi nama tempat** di caption untuk link Google Maps.

- **TikTok** — `tikwm.com` (CORS `*`) dengan `&hd=1`: ambil `hdplay` (`.mp4` tanpa
  watermark), cover, judul, author. Slide foto TikTok (`images[]`) ikut ditangani.
- **YouTube** — oEmbed + thumbnail HD (`maxresdefault` → `hqdefault`), diputar lewat
  iframe `youtube-nocookie.com/embed/<id>?modestbranding=1&rel=0&controls=1`.
- **Instagram** — `instagram.com/share/...` di-resolve dulu ke URL kanonik (bridge native
  → fetch → microlink). Lalu coba `og:video` / `og:image` / `og:description` dari HTML
  publik. **Catatan 2026:** Instagram memasang `X-Frame-Options: DENY` di halaman utama
  *dan* `/embed/`, serta menampilkan gate "Watch this reel in the app" untuk pengunjung
  tanpa login — jadi video `.mp4` biasanya tidak bisa diambil otomatis. App tidak
  memblokir: cover/caption kalau ada tetap dipakai, kalau tidak user diarahkan mengisi
  judul + caption manual (field lokasi tetap tersedia).
- **Lokasi** — dua sumber digabung:
  1. **Hashtag TikTok** (`#gokana #ciwalk #bandung` → **Gokana Ciwalk Bandung**).
     Hashtag generik (`#fyp #viral #kuliner #racunshopee #2024` …) diabaikan, dan
     hashtag angka dianggap bukan nama tempat. Nama kota yang berdiri sendiri
     (`#bandung`) dipisah sebagai bagian kota.
  2. **Parser caption** — penanda `📍`, `Lokasi:`, `Alamat:`, `Address:`, `Tempat:`
     dan frasa `di` / `ke` / `kawasan` + `Nama Tempat` (kapital), plus suffix tempat
     (Cafe, Warung, Pantai, Villa, …) dan hint kota (Jakarta, Bandung, Bali, Labuan Bajo, …).
  3. **POI dari API TikTok** — `anchors` / `anchors_extras` / `location` / `poi` di
     respon `tikwm` dipakai kalau ada (lebih akurat daripada caption).
  Hasil → `locationName` + `mapsUrl`
  (`https://www.google.com/maps/search/?api=1&query=...`). Tanpa API berbayar.
  Field **Lokasi** di form Tambah bisa diisi manual dan selalu menang atas hasil deteksi.
- **Pemutar** — `<video controls playsinline webkit-playsinline preload="metadata">` untuk
  TikTok/IG (poster cover), iframe minimalis untuk YouTube, galeri untuk slide foto.
  Kartu wishlist menampilkan badge lokasi + tombol **Buka di Google Maps**, dan video
  bisa langsung diputar di kartu (tap untuk play).
- **Backend mati** — kalau Edge Function belum di-deploy (404 / CORS gagal), endpoint
  di-skip 5 menit (`backendDeadUntil`) supaya parse berikutnya tidak lambat, dan
  ekstraktor publik (tikwm/IG/YouTube) tetap dipakai.

### Share intent Android (v2.4)

Share dari TikTok/IG/Maps sekarang **langsung tersimpan**, bukan cuma mengisi form:

- `window.WithlisOnShare(text)` → parse link → ambil judul/caption/video/lokasi →
  simpan ke wishlist → balik ke Home. Judul diambil dari caption (hashtag dibuang),
  bukan judul oEmbed generik seperti `"... on TikTok"`.
- **Cegah dobel** — link yang sama (normalisasi URL) tidak disimpan dua kali; muncul
  toast **"Sudah ada di wishlist ✅"**.
- **Layar ikut segar** — `Store.subscribe()` di `app.js` memicu render ulang saat
  state berubah dari luar (share, sync pasangan, widget), tanpa reload halaman.
- Judul otomatis, form di-reset, dan notifikasi lokal dikirim setelah simpan.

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

### Login

Provider Google **belum aktif** di project Supabase default. Untuk mengaktifkannya:

1. Supabase → Authentication → Providers → Google → ON
2. Isi **Client ID** & **Client Secret** dari Google Cloud Console
   (OAuth client type = Web, Authorized redirect URI =
   `https://<ref>.supabase.co/auth/v1/callback`)
3. Tambahkan redirect URL app di Supabase → Authentication → URL Configuration:
   `https://valxa-ganteng.github.io/withlis-/` (dan `https://localhost` untuk APK)

Aplikasi memakai alur **OAuth 2.0 Authorization Code + PKCE** (tanpa client secret di
browser), jadi otomatis aman untuk PWA + APK.

**Kalau provider Google belum aktif** (kondisi sekarang), tombol *Masuk dengan Google*
tidak lagi melempar user ke halaman error Supabase:

- Sebelum redirect, `Auth.checkGoogleProvider()` memanggil `GET /auth/v1/settings` dan
  membaca `external.google`. Kalau `false`, app menyimpan `googleDisabled` dan
  menampilkan kartu panduan **"Login Google belum aktif di server"** — tanpa white screen.
- Tersedia **login Email OTP** (`POST /auth/v1/otp` → `POST /auth/v1/verify`): user
  memasukkan email, dapat kode 6 digit, lalu verifikasi. Tidak butuh provider eksternal.
- Tersedia **"Lanjut tanpa akun (mode lokal)"** — session lokal (`user.local = true`),
  data tetap tersimpan di perangkat dan sinkron lewat kode pairing.
- Error dari Supabase di URL (`?error=...` / `?error_description=...`) dibersihkan dari
  address bar dan ditampilkan sebagai toast, bukan crash.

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

## Widget & Share Android

- Widget membaca ringkasan dari `localStorage` lewat jembatan `WithlisNative.updateWidget`.
- Tombol **Bagikan** TikTok/IG/Maps di Android mengirim teks lewat `ACTION_SEND`; shell
  native memanggil `window.WithlisOnShare(text)` atau menulis
  `localStorage["withlis.share.pending"]` yang dibaca saat app dibuka → langsung diisi ke
  form Tambah dan di-parse otomatis.
- `WithlisNative.resolveUrl(url, cbId)` dipakai untuk mengikuti redirect link pendek
  (`vm.tiktok.com`, `instagram.com/share/...`) — callback lewat `window.__withlisResolve`.

## Peta berdua

Lokasi dienkripsi (AES-GCM) dengan sandi yang diisi di kedua HP, lalu disimpan di
`data.locs[id]`. Pengiriman saat app di latar belakang ditangani `LocationService` di repo
app `withlis-app-`.

## Perbaikan v10.2 (2 Jan 2027)

Lokasi latar belakang hanya mengubah lokasi sendiri (RPC `withlis_loc`), jadi data pasangan
tidak tertimpa. Fungsi sudah dipasang di Supabase. Belum dites di HP.

## Fitur v10.3 (sudah dibuat, belum dites di HP)

- Notifikasi memakai nama profil pasangan, bisa dibalas langsung.
- Notifikasi melayang dan muncul di layar kunci (diminta di layar izin, ada juga di tab Kita).
- Pasangan tiba/pergi dari tempat tersimpan dikabarkan walau app ditutup (kedua HP harus bagikan lokasi).
- Kategori wishlist Photobooth.

## Fitur berikutnya (belum dibuat)

1. **Acak kencan** — pilih satu wishlist secara acak.
2. **Hitung mundur anniversary** — tanggal di tab Kita dan angka hari di peta harus sinkron.

## Fitur diminta: foto slide TikTok (belum dibuat)

- Link TikTok berisi foto slide: semua fotonya ikut masuk.
- Di halaman wishlist bisa digeser kiri-kanan seperti TikTok, dengan titik-titik penanda.
- Kondisi sekarang: daftar foto sudah diambil (`images`), tapi yang ditampilkan hanya foto pertama.
- Perhatikan: data sinkron dibatasi 64 KB, dan link foto TikTok bisa kedaluwarsa.

## Service worker

`sw.js` cache `withlis-v7` (naik dari v6): aset app di-precache, request jaringan
fallback ke cache. Naikkan versi kalau ada perubahan aset besar.

## Menjalankan lokal

```bash
python3 -m http.server 8765
# buka http://localhost:8765/index.html
```

## Deploy

GitHub Pages: branch `main`, root repo.

## Update otomatis

Aplikasi Android membaca `version.json` saat dibuka.

- Ubah tampilan/fitur web: naikkan `web`, lalu push ke `main`.
- Rilis APK baru (repo withlis-app-): naikkan `versionCode`/`versionName`, lalu samakan `apk` dan `apkUrl` di sini.
