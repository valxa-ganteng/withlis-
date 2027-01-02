# Withlis — titik simpan (Sabtu, 2 Januari 2027)

Baca ini dulu. Bagian build/rilis di HANDOFF.md masih versi lama (v8.1).

## Aturan dari pemilik
- Setiap perubahan langsung disimpan (commit + push) ke `main`, jangan menumpuk di lokal.
- Santai, bahasa Indonesia, ringkas.

## Yang sudah masuk main
| Bagian | Isi |
|---|---|
| Web `assets/peta.js` (#/peta) | Lokasi berdua, tempat + radius, satelit, Street View, riwayat (lokal), animasi jejak, peringatan ngebut/dekat/baterai |
| Web Pengaturan (tab Kita, hanya APK) | Wishlist latar belakang, lokasi latar belakang (tiap 1/5/15 menit) |
| App `LocationService.java` | Kirim lokasi terenkripsi lewat RPC |
| App `NotifyService.java` | Baca lewat RPC `withlis_get` (select tabel langsung sudah ditolak RLS) |

## Cara rilis (tanpa SDK lokal)
1. Push web `main` dulu (APK membundel web main).
2. Naikkan `versionCode`/`versionName`, push app `main`. GitHub Actions membuat Release `vX.Y`,
   ditandatangani keystore v2 dari secret. Jangan ganti keystore.
3. Unduh APK dari Release, hitung sha256, isi `apk`, `apkUrl`, `apkSha256` di `version.json` web.
4. Setiap file web berubah: naikkan cache `sw.js`, `web`, dan hash di `webSha256`.

## Enkripsi peta
AES-GCM, kunci PBKDF2-SHA256 200000 putaran, salt `withlis-peta|<kode>`, sandi diisi user di dua HP.
Data di baris sync: `locs[idAnggota] = {enc, at}`, `places[] = {id, enc, updatedAt}`.

## Belum dites
Peta asli (ubin), server Supabase asli, HP fisik, izin "sepanjang waktu", layanan latar setelah restart.

## Yang bisa dikerjakan berikutnya
1. Tes di dua HP, perbaiki yang error.
2. Peringatan tiba/ngebut/dekat saat app tertutup (sekarang hanya saat terbuka).
3. Laporan tidur/harian dari ell-ubill (di sana juga belum jadi).
4. Kode pairing `KITA-XXX` mudah ditebak: perpanjang (perlu migrasi, tanya pemilik).

## v9.1 — permintaan pemilik (2 Jan 04:57)
1. Peta jadi tab ke-4 (Wishlist · Patungan · Peta · Kita), langsung terbuka.
2. Layar penuh: bar atas & bawah transparan mengikuti latar.
3. Foto profil GIF tampil di peta dan tersinkron.
4. Semua fitur peta ell-ubill dibawa. Rilis APK baru.

## Aturan catatan (dari pemilik, 2 Jan 05:07)
- Setiap selesai satu kerjaan, ATAU pemilik bilang "limit": langsung tulis catatan di file ini
  (apa yang beres, apa yang belum, langkah berikutnya), lalu commit + push ke `main`.
- Sesi baru: baca file ini dulu, lanjutkan dari sini.

## v9.2 (2 Jan pagi) — latar & pindah tab
- Latar goyang: efek miring HP dihapus, animasi geser latar foto dihapus, partikel tidak diacak ulang saat tinggi layar berubah.
- Kotak & tersendat: bola `.aurora` (blur besar) disembunyikan, blur nav bawah dihapus.
- Peta tidak dimuat ulang tiap pindah tab (disembunyikan saja).
- Kartu "Peta Berdua" di tab Kita dihapus (sudah ada tab Peta).
- Peta buram: pemilik bilang biarkan dulu.
- APK v9.2 sudah rilis (GitHub Release) dan version.json sudah menunjuk ke sana.
- Belum dites di HP fisik; tunggu laporan pemilik apakah goyang/kotak/tersendat sudah hilang.
- Masih terbuka: kode pairing `KITA-XXX` mudah ditebak (tanya pemilik sebelum migrasi).

## v9.3 (2 Jan 05:2x) — layout peta berdua ala video pemilik
Yang dibuat, semua di `assets/peta.js` (ditulis ulang, ikon & warna Withlis, tanpa premium):
- `#/peta`: peta penuh, dua avatar + garis jarak, "Bersama selama", tombol Lokasi/Wishlist/Patungan/Kita.
- `#/peta/lokasi`: panel geser (status, alamat, Perlindungan, Tampilan Jalan, Sejarah, Tidur, Harian, Riwayat).
- Halaman: lapisan, aman, cepat, dekat, tempat, tambah, tidur, harian, sejarah (putar ulang), izin, notif.
- Dites di browser dengan data tiruan. BELUM di HP fisik / dua HP.
Belum ada: peringatan saat app tertutup, deteksi gerak/tidur otomatis, riwayat pasangan saat app tertutup.
Database: tidak diubah. `withlis_save` menolak data > 65536 byte, padahal upload GIF profil boleh 500 KB
(`assets/app.js`) → kalau dipakai, sinkron bisa gagal total. Tunggu keputusan pemilik.
- APK v9.3 sudah rilis dan version.json menunjuk ke sana.

## v9.4 (2 Jan ~05:50) — ikon, warna panel, peta, baterai/jaringan
- Pemilik bilang ikon di peta jelek/aneh dan warnanya norak: semua ikon/emoji UI di `peta.js` jadi SVG garis sendiri; kotak pastel dihapus (netral + aksen tema); latar panel ikut latar app.
- Peta: ubin jalan pindah ke Esri World_Street_Map (tanpa API key), cadangan OpenStreetMap kalau gagal.
- Baterai & jaringan dibaca dari Android (`deviceStatus`, dan `net` ikut dikirim LocationService).
- Cek sinkron (dari rekaman layar pemilik, 05:35): ruang baru 1 anggota & 1 lokasi → HP pasangan belum gabung. Proyek & publishable key Supabase di app sudah cocok.
- Dites di browser dengan data tiruan; ubin peta dan HP fisik BELUM dites.
- Langkah berikutnya: pasang v9.4 di dua HP, gabung kode pairing yang sama, sandi peta sama, nyalakan bagikan lokasi.
Tambahan permintaan (05:43), masuk v9.4 juga:
- Panel: nama WiFi, nama operator, ikon dicas (berkedip) & baterai lemah (merah). Kode: `DeviceStatus.java`.
- Lebih real-time: kirim tiap 30 dtk / geser 10 m, cas/jaringan berubah terkirim ±10 dtk; latar belakang default 1 menit (tetap harus nyalakan Mode Lanjutan).
- Kedua HP harus update ke v9.4. Nama WiFi butuh izin lokasi + GPS nyala.
- APK v9.4 sudah rilis dan version.json menunjuk ke sana.

## v9.5 (2 Jan ~06:00) — tampilan ikut video referensi pemilik + izin wajib
- `peta.js`: tema terang, ikon berwarna (gambar sendiri), kotak pastel, panel bisa digeser (kecil/setengah/penuh), tukar profil di header, halaman Peta/Perlindungan/Tempat/Kecepatan ikut tata letak referensi. Fitur tidak ditambah.
- `assets/izin.js` + `permStatus/askPerm/openPermSettings`: di APK wajib kamera, mikrofon, notifikasi, lokasi, lokasi sepanjang waktu, bebas penghemat baterai. Tidak bisa dilewati. "Mulai otomatis" MIUI hanya tombol (tidak bisa dicek).
- Dites di browser dengan data tiruan; HP fisik BELUM.
- APK v9.5 sudah rilis dan version.json menunjuk ke sana.

## v9.6 (2 Jan) — perbaikan dari tes pemilik
- Ikon cuaca di kartu peta: kode hujan/gerimis/salju dipetakan benar (sebelumnya semua di atas 48 jadi hujan).
- Cuaca "Ikut Cuaca" yang lebih dari 1 jam tidak lagi dianggap hujan (cache lama).
- Ikon WiFi di panel peta sekarang berkedip halus.
- Baterai ngecas & operator: kode Android sudah membaca, belum dites di HP. Kedua HP harus pasang v9.6.
- Belum dites di HP fisik.

## web 361 (2 Jan ~06:25) — baterai/jaringan HP sendiri, animasi, cuaca
Laporan pemilik (screenshot 06:21): baterai "–", jaringan "–", ikon hujan padahal tidak hujan.
- Penyebab "–": panel HP sendiri hanya memakai titik GPS (`where("aku")`), status dari `deviceStatus` tidak pernah digabung. Sudah diperbaiki, dibaca ulang tiap 3 dtk.
- Animasi loop WiFi / sinyal, ikon baterai mengisi + petir saat dicas, teks "· Dicas".
- Ikon/latar hujan hanya kalau kode hujan DAN curah hujan >= 0,2 mm (petir tetap). Open-Meteo itu model prakiraan, bisa tetap beda dengan kondisi nyata.
- Rilis lewat update web (tanpa APK baru). Dites di browser dengan data HP tiruan; HP fisik BELUM.
- Tunggu laporan pemilik.

## web 362 (2 Jan ~07:00) — foto besar bikin sinkron gagal
- Penyebab: foto profil (terutama GIF galeri sampai 500 KB) ikut data sinkron, padahal `withlis_save` menolak > 64 KB.
- `assets/app.js`: tiap foto dibatasi 12000 karakter. GIF kecil tetap bergerak, GIF besar jadi foto diam, foto lama yang kebesaran dikecilkan saat app dibuka.
- GIF dari "Pilih GIF" berupa link, jadi tetap bergerak. Database tidak diubah.
- Lewat update web (tanpa APK baru). Dites di browser dengan server tiruan; HP fisik BELUM.

## web 363 (2 Jan siang) — efek cuaca di peta
- Pemilik minta cek peta di branch ell-ubill `arena/0b9e9823-ell-ubill`. Hampir semua sudah ada di Withlis; yang kurang hanya efek cuaca bergerak di atas peta.
- `assets/peta.js` (`effect()`): matahari (siang saja), awan, hujan, petir; mati kalau HP memakai "kurangi gerakan".
- Lewat update web (tanpa APK baru). Dites di browser dengan cuaca tiruan, ubin peta tidak termuat; HP fisik BELUM.

## APK v9.7 (2 Jan siang) — update otomatis diperbaiki
- Update otomatis di v9.6 ke bawah tidak pernah jalan (NPE di `Updater.copy`). v9.7 memperbaikinya dan membundel web 363.
- Pasang v9.7 manual sekali di kedua HP. HP fisik BELUM dites.

## Catatan bug (2 Jan 11:32, dari pemilik) — BELUM selesai
- Peta saat digeser kembali sendiri ke posisi semula.
- Peta jelek/kurang HD. Pemilik tanya apakah kunci Google Maps dari ell-ubill bisa dipakai.

## web 364 / v9.8 (2 Jan) — geser peta & peta HD
- Bug balik sendiri: kalau hanya satu lokasi, `draw()` terus `fitBounds` setelah digeser. Sekarang posisi ditahan (`fitted = "geser"`) sampai tekan Pusatkan.
- Ubin Esri pakai `detectRetina`; ada isian kunci MapTiler di Jenis peta (localStorage tiap HP, jangan dikomit).
- ell-ubill: Google Maps (`KUNCI_MAPS`, Android) dan MapTiler (`KUNCI_PETA`) ada di GitHub Secrets, nilainya tidak bisa dibaca dari repo.
- Dites dengan Leaflet tiruan; ubin asli dan HP fisik BELUM.

## v9.9 / web 365 (2 Jan) — kunci MapTiler bawaan
- Secret `KUNCI_PETA` di repo app masuk APK (`assets/kunci-peta.txt`), dibaca lewat `WithlisNative.mapKey()`. Kunci isian manual di HP tetap menang.
- Sudah dicek: kunci ada di APK v9.9. Belum dites apakah diterima MapTiler dan di HP fisik.

## Permintaan pemilik (2 Jan 11:58) — SEDANG dikerjakan
1. Izin kamera & mikrofon tidak muncul / tidak diarahkan. Harus ada.
2. Begitu app dibuka: minta semua izin (notifikasi, latar belakang) dan Mode Lanjutan langsung aktif.
3. Ikon, tata letak, dan peta masih jelek; perbaiki.
4. Saat sudah tersambung: garis titik-titik + dua profil di peta.
Aturan: catat dulu, baru kerjakan (takut kena limit).

## v10.0 / web 366 (2 Jan ~12:05)
- Telepon: `isTrustedOrigin` kini menerima `file:///` (dugaan penyebab izin mic/kamera selalu ditolak). BELUM dites di HP.
- Mode Lanjutan aktif bawaan (`latar !== 0`); hanya jalan kalau pemilik HP menyalakan bagikan lokasi (sengaja tidak dinyalakan otomatis).
- Layar izin wajib (`izin.js`) sudah meminta kamera, mic, notif, lokasi, latar, baterai; izin yang sudah diberikan dilewati.
- Peta: dua profil + garis titik-titik di atas; panel bawah jadi status berdua (menu dobel dihapus).
- Belum: ganti gaya ikon; minta contoh/referensi dari pemilik.

## Laporan pemilik (2 Jan 12:11, sudah pakai v10.0) — SEDANG dikerjakan
- Ada bug di peta dan di panel bawah. Cari dan perbaiki, push ke main.

## v10.1 / web 367 (2 Jan ~12:20)
- Panel: posisi kecil di halaman utama tidak memotong isi; panel kosong tidak bisa ditarik penuh; isi panel & penanda peta hanya digambar ulang kalau berubah.
- APK: `setAllowFileAccess(true)`; sebelumnya update web (file:// di getFilesDir) pasti gagal dimuat.
- Semua sudah di `main`. Dites di browser dengan Leaflet tiruan; HP fisik BELUM.
- Berikutnya: tunggu laporan apakah popup update v10.1 muncul di v10.0. Pemilik belum merinci bug petanya.

## Laporan pemilik (2 Jan ~14:50) — SEDANG dikerjakan
1. Video di wishlist baru diputar ±15 detik lalu berhenti / tersendat, "kayak 1 akun dipakai berdua".
2. Panel peta masih ada bug (belum dirinci).
- Syarat: perbaikan masuk lewat update di dalam app. Jangan sampai harus hapus lalu instal ulang (data wishlist sudah banyak).
3. Saat pasangan menambah wishlist, layar di HP pemilik tersendat.
4. Peta patah-patah.
5. Ikon telepon & video call di pesan wishlist posisinya tidak pas.
- Temuan (14:55): video berhenti karena `render()` membangun ulang seluruh layar tiap data sinkron berubah (lokasi pasangan pun memicu). Sudah direproduksi di browser; perbaikan sedang dikerjakan di `assets/app.js`.

## web 368 (2 Jan ~15:00) — video berhenti & tombol telepon/VC
- `assets/app.js`: data dari luar (pasangan/lokasi/baterai) tidak lagi membangun ulang layar kalau isinya sama; elemen `<video>` dipakai ulang saat layar digambar ulang, jadi tetap jalan.
- `assets/screens.js`: tombol telepon + VC dikelompokkan di kanan, ikon telepon jadi SVG (seragam dengan VC).
- Lewat update web (tanpa APK baru, data aman). Dites di browser dengan server tiruan; HP fisik BELUM.
- YouTube: masih dimuat ulang kalau isi layar benar-benar berubah, kecuali pemutarnya sedang disentuh/fokus.
- Berikutnya: peta patah-patah, bug panel peta.

## web 369 (2 Jan ~17:00) — peta patah-patah & panel peta
- `assets/peta.js`: penanda & lingkaran lokasi diperbarui di tempat (tidak dibuat ulang), tidak memusatkan ulang kalau data sama, pegangan panel bisa diketuk/ditarik.
- `assets/background.js`: animasi latar & hujan berhenti selama peta dibuka.
- `sw.js` (v39) dan `version.json` (web 369 + hash) sudah diperbarui. PR #2 sudah di-merge.
- Lewat update web (tanpa APK baru, jangan hapus/instal ulang). Hash cocok dan sintaks JS dicek; BELUM dites di browser maupun HP untuk rilis ini.
- Berikutnya: cek popup update di kedua HP, tunggu laporan pemilik.
- Masih terbuka: kode pairing `KITA-XXX` mudah ditebak; `LocationService` menyimpan seluruh data (bisa menimpa perubahan pasangan).

## App PR #5 (2 Jan ~17:20) — lokasi tidak menimpa data pasangan
- Repo app, branch `fix/lokasi-atomik`: `LocationService` pakai RPC `withlis_loc` (hanya `locs[id]`), coba lagi kalau ditolak, versi 10.2. README app diperbarui.
- Build branch di GitHub Actions sukses. BELUM di-merge, BELUM dites di HP.
- Langkah berikutnya:
  1. Jalankan `supabase/lokasi_atomik.sql` (ada di repo app) di Supabase → SQL Editor. Perlu izin pemilik.
  2. Merge PR #5 → Release v10.2, lalu isi `apk`, `apkUrl`, `apkSha256` di `version.json`.
- Masih terbuka: kode pairing `KITA-XXX` mudah ditebak.
- README app versi lama memuat password keystore (repo publik). Sudah dihapus dari README di branch PR, tapi masih ada di `main` sampai di-merge dan tetap ada di riwayat git.

## v10.2 (2 Jan ~17:35) — sudah rilis
- Fungsi `withlis_loc` sudah dipasang di Supabase (izin pemilik; tabel dan data tidak diubah). PR #5 app sudah di-merge.
- `version.json` menunjuk APK v10.2 (hash dan sertifikat dicek). Hash `README.md` di `webSha256` juga dibetulkan.
- Catatan: README.md ikut di `webSha256`, jadi setiap mengubahnya hash harus diperbarui.
- Belum dites di HP fisik. Berikutnya: update kedua HP, cek lokasi dua-duanya muncul.
- Masih terbuka: kode pairing mudah ditebak; password keystore lama ada di riwayat git.

## Permintaan fitur (2 Jan 17:34) — BELUM dibuat
Daftar lengkap di README.md bagian "Fitur berikutnya": acak kencan, notif sampai rumah, notif pakai nama pasangan,
notif melayang + layar terkunci, balas cepat, tombol Kangen, hitung mundur anniversary (sinkron tab Kita dan peta).
- Catatan teknis: push apa pun ke `main` repo app memicu rilis ulang APK versi yang sama; naikkan versi dulu.

## v10.3 (2 Jan ~17:50) — di branch `fitur/notif-pasangan` (dua repo), BELUM rilis
- Selesai: notif pakai nama pasangan, balas cepat, melayang + layar kunci (wajib di layar izin), tiba/pergi saat app tertutup, kategori Photobooth.
- Build APK branch sukses; JS dicek sintaks. BELUM dites di HP.
- Rilis (tunggu izin pemilik): merge web dulu, baru app, lalu isi `apk`, `apkUrl`, `apkSha256` di `version.json`.
- Belum dibuat: acak kencan, hitung mundur anniversary. Tombol Kangen dibatalkan.

## v10.3 / web 370 (2 Jan ~17:55) — SUDAH rilis
- Di-merge (web PR #3, app PR #6), Release v10.3 jadi, `version.json` sudah menunjuk ke sana (hash + sertifikat dicek).
- Belum dites di HP. Berikutnya: update kedua HP, nyalakan "Mengambang" + "Layar kunci", tes balas cepat dan tiba di tempat.
- Belum dibuat: acak kencan, hitung mundur anniversary.

## Permintaan (2 Jan 18:21) — foto slide TikTok, BELUM dibuat
Rinciannya di README.md. Geser + titik-titik di halaman wishlist. Lewat update web saja.

## web 371 (2 Jan ~18:30) — foto slide TikTok
- `screens.js` (`slideBox`/`slides`): geser + titik di halaman wishlist; foto diambil dari link, tidak disimpan. `media.js`: postingan foto tidak lagi dianggap video.
- Dites di browser dengan API tiruan. BELUM dengan link asli maupun di HP.
- Data sinkron pemilik ~40 KB dari 64 KB: perlu dipikirkan.
