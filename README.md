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
  screens.js          # semua template layar (home, item, patungan, kita, tambah, modal)
  sync.js             # sync Supabase per kode pairing
  auth.js             # login Google (OAuth PKCE) + waitlist kode undangan
  notify.js           # notifikasi dalam & luar aplikasi
  widget.js           # jembatan home screen widget Android
  app.js              # router + interaksi
sw.js                 # service worker (offline + push handler)
supabase/schema.sql   # DDL untuk tabel withlis_space
```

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
