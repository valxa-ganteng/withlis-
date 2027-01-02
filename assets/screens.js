/* ==========================================================================
   screens.js — Withlis screen templates (vintage earth-tone minimal)
   Pure string-returning functions; no side effects.
   ========================================================================== */
(function () {
  "use strict";

  var CATS = [
    { key: "all", label: "All" },
    { key: "kuliner", label: "Kuliner & Cafe" },
    { key: "liburan", label: "Liburan" },
    { key: "barang", label: "Barang Impian" },
    { key: "kado", label: "Kado" },
    { key: "photobooth", label: "Photobooth" }
  ];

  var SOURCE_ICON = { tiktok: "play_circle", instagram: "movie", reels: "movie", maps: "location_on", shopee: "shopping_bag", link: "link" };
  var SOURCE_LABEL = { tiktok: "TikTok", instagram: "Instagram", reels: "Reels", maps: "Google Maps", shopee: "Shopee", link: "Link" };

  function brand(src, size) {
    try { if (window.brandSvg) return brandSvg(src, size); } catch (e) {}
    return "";
  }

  function thumbOf(it) { return it.thumb || it.image || ""; }

  function hasEmbed(it) {
    return it.source === "instagram" || it.source === "tiktok" ? !!it.embed : false;
  }

  /* ======================================================================
     MEDIA — pemutar video bersih + badge lokasi
     ====================================================================== */

  /* URL video .mp4 bersih (tidak ada watermark / UI aplikasi asal). */
  function cleanVideoUrl(it) {
    if (!it) return "";
    return it.videoUrl || it.video_url || it.cleanVideo || "";
  }

  /* URL pemutar YouTube minimalis (modestbranding=1&rel=0&controls=1). */
  function ytEmbed(it) {
    if (!it) return "";
    if (it.youtubeEmbed) return it.youtubeEmbed;
    if (it.embed && /youtube/i.test(it.embed)) return it.embed;
    var id = it.youtubeId || it.youtube_id || "";
    if (!id) {
      var m = String(it.url || "").match(/[?&]v=([A-Za-z0-9_-]{11})/) ||
              String(it.url || "").match(/youtu\.be\/([A-Za-z0-9_-]{11})/) ||
              String(it.url || "").match(/shorts\/([A-Za-z0-9_-]{11})/);
      if (m) id = m[1];
    }
    if (!id) return "";
    return "https://www.youtube-nocookie.com/embed/" + id +
      "?modestbranding=1&rel=0&controls=1&playsinline=1&iv_load_policy=3";
  }

  function isYouTube(it) {
    if (!it) return false;
    if (it.source === "youtube") return true;
    return /youtube\.com|youtu\.be/i.test(it.url || "");
  }

  /* ---------- foto slide TikTok ---------- */
  /* Daftar foto tidak disimpan di data bersama (batas 64 KB, link kedaluwarsa):
     yang disimpan link TikTok-nya, fotonya diambil saat wishlist dibuka. */
  var slideCache = {}, slidePos = {};
  function isSlide(it) {
    return !!it && it.source === "tiktok" &&
      (it.kind === "photo" || !!(it.images && it.images.length) || /\/photo\//.test(it.url || ""));
  }

  function slideBox(it) {
    var first = thumbOf(it) || (it.images && it.images[0]) || "";
    return '<div class="slides relative w-full bg-black overflow-hidden" style="aspect-ratio:9/16" data-slides="' + esc(it.id) + '">' +
      (first ? '<img src="' + esc(first) + '" alt="' + esc(it.title || "") + '" class="absolute inset-0 w-full h-full object-contain">' : "") +
      '<span class="slides-info" style="position:absolute;left:0;right:0;bottom:12px;text-align:center;color:#fff;font-size:12px;text-shadow:0 1px 4px #000">Memuat foto…</span></div>';
  }

  function drawSlides(box, id, list) {
    box.innerHTML = '<div class="no-scrollbar" style="position:absolute;inset:0;display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory">' +
      list.map(function (src, i) {
        return '<img src="' + esc(src) + '" alt="Foto ' + (i + 1) + '"' + (i > 1 ? ' loading="lazy"' : "") +
          ' style="flex:0 0 100%;width:100%;height:100%;object-fit:contain;scroll-snap-align:start;scroll-snap-stop:always">';
      }).join("") + "</div>" +
      (list.length > 1
        ? '<span class="slides-count" style="position:absolute;right:12px;top:12px;background:rgba(0,0,0,.65);color:#fff;border-radius:99px;padding:4px 10px;font-size:11px;font-weight:700"></span>' +
          '<div style="position:absolute;left:0;right:0;bottom:12px;display:flex;justify-content:center;flex-wrap:wrap;gap:5px;pointer-events:none">' +
          list.map(function () { return '<i class="slides-dot" style="width:7px;height:7px;border-radius:99px;background:#fff;box-shadow:0 0 3px #000"></i>'; }).join("") + "</div>"
        : "");
    var track = box.firstChild, dots = box.querySelectorAll(".slides-dot"), count = box.querySelector(".slides-count");
    function mark() {
      var i = Math.max(0, Math.min(list.length - 1, Math.round(track.scrollLeft / (track.clientWidth || 1))));
      slidePos[id] = i;
      dots.forEach(function (d, k) { d.style.opacity = k === i ? "1" : ".4"; });
      if (count) count.textContent = i + 1 + "/" + list.length;
    }
    track.scrollLeft = (slidePos[id] || 0) * track.clientWidth;
    track.addEventListener("scroll", mark, { passive: true });
    mark();
  }

  /* Dipanggil setiap layar selesai digambar. */
  function slides(root) {
    root.querySelectorAll("[data-slides]").forEach(function (box) {
      var id = box.getAttribute("data-slides"), it = window.Store.getItem(id);
      if (!it) return;
      if (slideCache[it.url]) return drawSlides(box, id, slideCache[it.url]);
      function gagal() {
        if (it.images && it.images.length) return drawSlides(box, id, it.images);
        var info = box.querySelector(".slides-info");
        if (info) info.textContent = "Foto belum bisa dimuat. Cek internet, lalu buka lagi.";
      }
      window.WithlisMedia.fetchTikwmDirect(it.url).then(function (r) {
        if (!r.images.length) return gagal();
        slideCache[it.url] = r.images;
        if (box.isConnected) drawSlides(box, id, r.images);
      }).catch(gagal);
    });
  }

  /* Pemutar video bersih: HTML5 <video> untuk TikTok/IG, iframe untuk YouTube. */
  function mediaPlayer(it, opts) {
    opts = opts || {};
    var cls = opts.cls || "w-full";
    var ratio = opts.ratio || "9/16";
    var poster = thumbOf(it);

    if (isYouTube(it)) {
      var src = ytEmbed(it);
      if (!src) return "";
      return '<div class="relative w-full bg-black overflow-hidden" style="aspect-ratio:' + ratio + '">' +
        '<iframe src="' + esc(src) + '" title="' + esc(it.title || "Video") + '" ' +
        'class="absolute inset-0 w-full h-full" style="border:0" frameborder="0" ' +
        'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" ' +
        'allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe>' +
        "</div>";
    }

    var v = cleanVideoUrl(it);
    if (v) {
      return '<div class="relative w-full bg-black overflow-hidden" style="aspect-ratio:' + ratio + '">' +
        '<video src="' + esc(v) + '"' +
        (poster ? ' poster="' + esc(poster) + '"' : "") +
        ' controls playsinline webkit-playsinline preload="metadata" ' +
        'class="absolute inset-0 w-full h-full object-cover bg-black"></video>' +
        "</div>";
    }

    // Foto (slide TikTok / carousel IG) atau hanya thumbnail
    var gallery = it.images && it.images.length ? it.images : (poster ? [poster] : []);
    if (gallery.length) {
      return '<div class="relative w-full bg-black overflow-hidden" style="aspect-ratio:' + ratio + '">' +
        '<img src="' + esc(gallery[0]) + '" alt="' + esc(it.title || "") + '" class="absolute inset-0 w-full h-full object-cover" onerror="this.style.opacity=0">' +
        "</div>";
    }

    // Tidak ada video bersih → pakai embed lama (kalau ada)
    if (hasEmbed(it)) {
      return '<div class="relative w-full bg-black" style="aspect-ratio:' + ratio + '">' +
        '<iframe src="' + esc(it.embed) + '" title="' + esc(it.title) + '" ' +
        'class="absolute inset-0 w-full h-full" style="border:0" frameborder="0" ' +
        'allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe>' +
        "</div>";
    }
    return "";
  }

  /* Punya video yang bisa diputar bersih? (video .mp4 / YouTube / foto slide) */
  function hasCleanVideo(it) {
    if (!it) return false;
    if (cleanVideoUrl(it) || ytEmbed(it)) return true;
    if (it.images && it.images.length) return true;
    return false;
  }

  /* Link Google Maps universal untuk nama tempat. */
  function mapsUrlOf(it) {
    if (!it) return "";
    if (it.mapsUrl) return it.mapsUrl;
    if (it.maps_url) return it.maps_url;
    if (it.locationName || it.location_name) {
      return "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(it.locationName || it.location_name);
    }
    if (it.source === "maps") return it.mapsUrl || it.url || "";
    return "";
  }

  function locationNameOf(it) {
    if (!it) return "";
    return it.locationName || it.location_name || (it.source === "maps" ? (it.place || "") : "");
  }

  /* Badge lokasi + tombol "Buka di Google Maps". */
  function locationBadge(it, opts) {
    opts = opts || {};
    var name = locationNameOf(it);
    var maps = mapsUrlOf(it);
    if (!name && !maps) return "";
    var label = name || "Lihat di Google Maps";
    var badge =
      '<span class="inline-flex items-center gap-1 bg-tertiary-container ink-on-tertiary px-2 py-1 rounded-full font-bold text-[11px] max-w-full">' +
      ms("location_on", "text-[13px]", true) +
      '<span class="truncate">' + esc(label) + "</span></span>";

    var wantBtn = opts.showButton !== false;
    var btn = (maps && wantBtn)
      ? '<a href="' + esc(maps) + '" target="_blank" rel="noopener" data-maps="1" class="btn-primary flex-1 px-4 py-2.5 text-[12px]">' +
        brand("maps", 14) + "<span>Buka di Google Maps</span></a>"
      : "";

    return '<div class="flex flex-col gap-2">' +
      '<div class="flex items-center gap-2 flex-wrap">' + badge + "</div>" +
      (btn ? '<div class="flex gap-2">' + btn + "</div>" : "") +
      "</div>";
  }

  function rupiah(n) {
    n = Math.round(Number(n) || 0);
    return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function catLabel(key) {
    for (var i = 0; i < CATS.length; i++) if (CATS[i].key === key) return CATS[i].label;
    return "Lainnya";
  }

  function theme() { return Store.get().theme; }

  function deviceId() {
    var k = "withlis.device.v1";
    var d = localStorage.getItem(k);
    if (!d) { d = Math.random().toString(36).slice(2, 8).toUpperCase(); localStorage.setItem(k, d); }
    return d;
  }

  function mergeById(a, b) {
    var map = {};
    (a || []).concat(b || []).forEach(function (x) { if (x && x.id) map[x.id] = x; });
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  function syncReady() { return !!(window.Sync && Sync.config && Sync.config()); }

  function syncBanner() {
    var on = syncReady();
    return '<button type="button" data-action="open-sync" class="w-full flex items-center justify-between gap-3 surface card-paper p-4 text-left">' +
      '<div class="flex items-center gap-3">' + ms(on ? "cloud_done" : "cloud_off", "text-[22px] " + (on ? "ink-success" : "ink-muted"), on) +
      '<div class="flex flex-col gap-1"><span class="font-title font-bold text-[15px] ink">' + (on ? "Sync Online Aktif" : "Sync Online Berdua") + "</span>" +
      '<span class="text-[12px] ink-muted">' + (on ? "Tersambung ke Supabase • tersimpan otomatis" : "Sambungkan Supabase biar wishlist tersimpan & cair ke dua HP") + "</span></div></div>" +
      ms("chevron_right", "text-[20px] ink-muted", false) + "</button>";
  }

  function avatar(size, partner) {
    var p = Store.get().profile;
    var s = size || 40;
    var name = partner ? p.partner : p.name;
    var photo = (partner ? p.partnerPhoto : p.photo) || "";
    var inner = photo
      ? '<img src="' + esc(photo) + '" alt="' + esc(name) + '" class="w-full h-full object-cover">'
      : esc(name.slice(0, 1));
    return '<div class="rounded-full bg-secondary-container ink-on-secondary overflow-hidden shrink-0 flex items-center justify-center font-title font-bold" ' +
      'style="width:' + s + 'px;height:' + s + 'px;font-size:' + Math.round(s * 0.32) + 'px">' +
      inner + "</div>";
  }

  /* Catatan milik siapa: dicocokkan dengan id HP/akun ini. */
  function noteIsMine(n) { return n.uid ? n.uid === Store.myId() : n.by === "me"; }

  function pairAvatars(cls) {
    var p = Store.get().profile;
    var mePhoto = p.photo || "";
    var partnerPhoto = p.partnerPhoto || "";
    var me = mePhoto
      ? '<img src="' + esc(mePhoto) + '" alt="' + esc(p.name) + '" class="w-full h-full object-cover">'
      : esc(p.name.slice(0, 1));
    var partner = partnerPhoto
      ? '<img src="' + esc(partnerPhoto) + '" alt="' + esc(p.partner) + '" class="w-full h-full object-cover">'
      : esc(p.partner.slice(0, 1));
    return '<div class="flex items-center ' + (cls || "") + '">' +
      '<div class="rounded-full bg-secondary-container ink-on-secondary overflow-hidden flex items-center justify-center font-title font-bold wizard-avatar" ' +
      'style="width:40px;height:40px;font-size:13px">' + me + "</div>" +
      '<div class="w-6 h-6 -mx-2 z-10 rounded-full bg-primary ink-on-primary flex items-center justify-center">' + ms("favorite", "text-[12px]", true) + "</div>" +
      '<div class="rounded-full bg-secondary-container ink-on-secondary overflow-hidden flex items-center justify-center font-title font-bold" ' +
      'style="width:40px;height:40px;font-size:13px">' + partner + "</div>" +
      "</div>";
  }

  /* ---------- helpers ---------- */

  /* Tempat "dikunjungi", barang "dibeli". */
  function verb(it) { return it.category === "kuliner" || it.category === "liburan" || it.category === "photobooth" ? "dikunjungi" : "dibeli"; }

  function statusPill(it) {
    var g = goalOfItem(it.id);
    if (g && it.status !== "dibeli") {
      var pct = Store.goalPct(g);
      return '<span class="self-start inline-flex items-center bg-tertiary-container ink-on-tertiary px-2 py-1 rounded-full font-bold text-[12px] tabular-nums">Patungan ' + pct + "%</span>";
    }
    if (it.status === "dibeli") {
      return '<span class="self-start inline-flex items-center gap-1 bg-tertiary-container ink-on-tertiary px-2 py-1 rounded-full font-bold text-[12px]">' +
        ms("check_circle", "text-[13px]", true) + "<span>Sudah " + verb(it) + "</span></span>";
    }
    return '<span class="self-start inline-flex items-center bg-muted-3 ink-muted px-2 py-1 rounded-full font-bold text-[12px]">Belum ' + verb(it) + "</span>";
  }

  function goalOfItem(itemId) {
    var gs = Store.get().goals;
    for (var i = 0; i < gs.length; i++) if (gs[i].itemId === itemId) return gs[i];
    return null;
  }

  function itemImage(it, h) {
    var t = thumbOf(it) || (it.images && it.images[0]) || "";
    if (t) {
      return '<img src="' + esc(t) + '" alt="' + esc(it.title) + '" loading="lazy" class="w-full ' + h + ' object-cover" onerror="this.style.opacity=0">';
    }
    return '<div class="w-full ' + h + ' bg-muted flex items-center justify-center ink-muted">' +
      (it.source === "tiktok" || it.source === "instagram" ? brand(it.source, 44) : ms("image", "text-[32px]", false)) + "</div>";
  }

  function navActive(item) {
    return item === "active"
      ? 'inline-flex flex-col flex-1 items-center justify-center bg-secondary-container ink-on-secondary px-1 py-1 rounded-full font-bold text-[10px]'
      : "inline-flex flex-col flex-1 items-center justify-center ink-muted px-1 py-1 rounded-full font-bold text-[10px]";
  }

  function bgStyle() {
    return "";
  }

  /* ---------- shell ---------- */

  function bottomNav(active) {
    return '<div class="bottom-nav">' +
      '<nav class="flex-1 min-w-0 surface rounded-full px-1 py-1 shadow-lg flex items-center justify-around border border-line" aria-label="Navigasi Utama">' +
      '<a href="#/home" class="' + navActive(active === "home") + '">' + ms("grid_view", "text-[19px]", active === "home") + "<span>Wishlist</span></a>" +
      '<a href="#/patungan" class="' + navActive(active === "patungan") + '">' + ms("savings", "text-[19px]", active === "patungan") + "<span>Patungan</span></a>" +
      '<a href="#/peta" class="' + navActive(active === "peta") + '">' + ms("map", "text-[19px]", active === "peta") + "<span>Peta</span></a>" +
      '<a href="#/kita" class="' + navActive(active === "kita") + '">' + ms("diversity_1", "text-[19px]", active === "kita") + "<span>Kita</span></a>" +
      "</nav>" +
      '<a href="#/tambah" aria-label="Tambah Wishlist atau Tempel Link" class="w-14 h-14 shrink-0 rounded-full bg-primary ink-on-primary shadow-lg flex items-center justify-center active:scale-95 transition-transform">' +
      ms("add", "text-[26px]", false) + "</a>" +
      "</div>";
  }

  /* ======================================================================
     SCREEN: home
     ====================================================================== */
  function home() {
    var s = Store.get();
    var p = s.profile;
    var wish = s.items.length;
    var done = s.items.filter(function (i) { return i.status === "dibeli"; }).length;

    function card(it) {
      var src = SOURCE_LABEL[it.source] || "Link";
      var maps = mapsUrlOf(it);
      var place = locationNameOf(it);
      var bought = it.status === "dibeli";
      var notes = it.notes || [];
      var last = notes[notes.length - 1];
      var href = "#/item/" + it.id;
      var act = "flex-1 inline-flex items-center justify-center gap-1.5 py-2 font-bold text-[12px]";

      /* Satu kartu utuh. Jangan bungkus kartu dengan <a>: link di dalam link
         dipecah browser jadi potongan-potongan terpisah. */
      return '<article class="wish-card surface card-paper overflow-hidden shadow-md" data-id="' + esc(it.id) + '" data-category="' + it.category + '">' +
        '<div class="wish-head px-3 py-2 flex items-center justify-between gap-2">' +
        '<span class="inline-flex items-center gap-1.5 min-w-0 font-bold text-[12px] ink-muted">' + brand(it.source, 14) +
        '<span class="truncate">' + esc(src + (it.handle ? " • " + it.handle : "")) + "</span></span>" +
        "</div>" +

        (hasCleanVideo(it) && !isSlide(it)
          ? mediaPlayer(it, { ratio: "9/16" })
          : '<a href="' + href + '" class="block">' + itemImage(it, "h-56") + "</a>") +

        '<a href="' + href + '" class="wish-text block px-3 pt-2 pb-2">' +
        '<h2 class="font-headline font-semibold text-[17px] leading-[21px] ink">' + esc(it.title) + "</h2>" +
        (it.desc && it.desc !== it.title
          ? '<p class="text-[12px] ink-muted leading-snug mt-0.5 break-words" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' + esc(it.desc) + "</p>"
          : "") +
        "</a>" +

        '<div class="wish-status">' + statusPill(it) + "</div>" +

        (maps
          ? '<a href="' + esc(maps) + '" target="_blank" rel="noopener" data-maps="1" class="wish-maps mx-3 mb-2 flex items-center gap-2 bg-tertiary-container ink-on-tertiary rounded-lg px-2.5 py-1.5 font-bold text-[12px]">' +
            ms("location_on", "text-[18px]", true) +
            '<span class="truncate flex-1">' + esc(place || "Lokasi") + "</span>" +
            '<span class="maps-go shrink-0">Buka Maps</span>' + ms("chevron_right", "text-[16px]", false) + "</a>"
          : "") +

        (last
          ? '<a href="' + href + '" class="wish-note mx-3 mb-2 block surface-muted rounded-lg px-2.5 py-1.5 text-[12px] ink truncate"><b>' +
            esc(noteIsMine(last) ? p.name : p.partner) + "</b> " + esc(last.text) + "</a>"
          : "") +

        '<div class="wish-actions flex items-stretch border-t border-line">' +
        '<a href="' + href + '" class="' + act + ' ink-muted">' + ms("chat_bubble", "text-[17px]", false) +
        "<span>" + (notes.length ? notes.length + " catatan" : "Catatan") + "</span></a>" +
        '<button type="button" data-action="edit-item" data-id="' + esc(it.id) + '" class="' + act + ' ink-muted">' + ms("edit", "text-[17px]", false) + "<span>Edit</span></button>" +
        '<button type="button" data-action="toggle-bought" data-id="' + esc(it.id) + '" class="' + act + (bought ? " ink-success" : " ink-muted") + '">' +
        ms("check_circle", "text-[17px]", bought) + "<span>" + (bought ? "Sudah " : "Tandai ") + verb(it) + "</span></button>" +
        "</div></article>";
    }

    var content;
    if (!s.items.length) {
      content = '<section class="relative z-10 px-5">' +
        '<div class="surface card-paper p-8 flex flex-col items-center text-center gap-3">' +
        '<div class="w-16 h-16 rounded-full bg-muted flex items-center justify-center ink-muted">' + ms("auto_stories", "text-[28px]", false) + "</div>" +
        '<h2 class="font-headline font-semibold text-[22px] leading-[28px] ink">Belum ada wishlist</h2>' +
        '<p class="text-[13px] ink-muted leading-relaxed">Tempel link TikTok, Reels, Shopee, atau tempat favorit kalian. Semua incaran bakal tersimpan rapi di sini.</p>' +
        '<a href="#/tambah" class="btn-primary w-full px-5 py-3 text-[14px] mt-1">' + ms("add", "text-[18px]", false) + "<span>Tambah Wishlist Pertama</span></a>" +
        "</div></section>";
    } else {
      content = '<div class="relative z-10 px-3"><div class="wish-grid">' +
        [0, 1].map(function (col) {
          return '<div class="wish-col">' + s.items.filter(function (_, i) { return i % 2 === col; }).map(card).join("") + "</div>";
        }).join("") + "</div>" +
        '<p id="empty-cat" hidden class="text-center text-[13px] ink-muted py-8">Belum ada wishlist di kategori ini.</p></div>';
    }

    return '<main class="screen relative min-h-screen w-full overflow-x-hidden pb-28" ' + bgStyle() + ">" +
      '<div class="aurora -top-16 -left-16 w-64 h-64 bg-aurora-blush opacity-40"></div>' +
      '<div class="aurora top-28 -right-16 w-60 h-60 bg-aurora-peach opacity-40"></div>' +

      '<header class="relative z-10 px-4 pt-3 pb-2 flex items-center justify-between gap-2">' +
      '<div class="flex items-center gap-2 min-w-0">' + pairAvatars() +
      '<div class="flex flex-col min-w-0"><span class="font-title font-bold text-[15px] ink leading-tight truncate">' + esc(p.name) + " &amp; " + esc(p.partner) + "</span>" +
      '<span class="text-[12px] ink-muted">' + wish + " Wishlist • " + done + " Terwujud</span></div></div>" +
      "</header>" +

      '<section class="relative z-10 px-4 pb-2">' +
      '<h1 class="font-display font-bold italic text-[24px] leading-[28px] ink">Bucket List Berdua</h1>' +
      '<svg width="232" height="14" viewBox="0 0 232 14" fill="none" aria-hidden="true" class="mt-0.5">' +
      '<path d="M3 8 Q 20 1 37 8 T 71 8 T 105 8 T 139 8 T 173 8 T 207 8" stroke="var(--primary)" stroke-width="2.5" stroke-linecap="round"/><path d="M222 13c-9-5-9-11-5-12 2-.5 4 .5 5 2.500 1-2 3-3 5-2.500 4 1 4 7-5 12z" fill="var(--primary)"/></svg>' +
      "</section>" +

      (s.items.length
        ? '<nav aria-label="Kategori Wishlist" class="relative z-10 pl-5 pb-4">' +
          '<div class="flex items-center gap-2 overflow-x-auto no-scrollbar pr-5" id="category-chips">' +
          CATS.map(function (c) {
            var active = c.key === "all";
            return '<button data-cat="' + c.key + '" aria-pressed="' + active + '" type="button" class="shrink-0 px-4 py-2 rounded-full font-bold text-[12px] transition-colors ' +
              (active ? "bg-primary ink-on-primary" : "surface ink border border-line") + '">' + esc(c.label) + "</button>";
          }).join("") +
          "</div></nav>"
        : "") +

      '<div class="relative z-10 flex-1 flex flex-col justify-center">' + content + "</div>" +
      bottomNav("home") +
      "</main>";
  }

  /* ======================================================================
     SCREEN: item detail
     ====================================================================== */
  function itemDetail(id) {
    var it = Store.getItem(id);
    if (!it) {
      return '<main class="screen relative min-h-screen w-full pb-28" ' + bgStyle() + ">" +
        '<header class="px-5 pt-5 pb-3 flex items-center gap-3">' +
        '<a href="#/home" aria-label="Kembali" class="inline-flex items-center justify-center w-10 h-10 rounded-full surface-muted ink border border-line">' + ms("arrow_back", "text-[20px]", false) + "</a>" +
        "</header>" +
        '<p class="px-5 py-8 text-center ink-muted text-[14px]">Wishlist nggak ditemukan.</p>' +
        bottomNav("home") + "</main>";
    }

    var srcLabel = (SOURCE_LABEL[it.source] || "Link") + (it.handle ? " • " + it.handle : "");
    var hasPlace = !!it.place;

    function noteRow(n) {
      var mine = noteIsMine(n);
      var name = mine ? Store.get().profile.name : Store.get().profile.partner;
      var time = n.ts ? new Date(n.ts).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
      return '<div class="flex items-end gap-2 ' + (mine ? "justify-end" : "justify-start") + '">' +
        (mine ? "" : avatar(28, true)) +
        '<div class="px-3 py-2 rounded-2xl ' + (mine ? "rounded-br-sm bg-primary-container ink-on-primary-container" : "rounded-bl-sm surface border border-line ink") + '" style="max-width:78%">' +
        (mine ? "" : '<span class="block font-bold text-[11px] ink-primary">' + esc(name) + "</span>") +
        '<p class="text-[14px] break-words whitespace-pre-line">' + esc(n.text) + "</p>" +
        '<span class="block text-right text-[10px] opacity-60">' + esc(time) + "</span></div></div>";
    }

    return '<main class="screen relative min-h-screen w-full overflow-x-hidden pb-28" ' + bgStyle() + ">" +
      '<header class="px-5 pt-5 pb-3 flex items-center justify-between gap-3">' +
      '<a href="#/home" aria-label="Kembali" class="inline-flex items-center justify-center w-10 h-10 rounded-full surface-muted ink border border-line">' + ms("arrow_back", "text-[20px]", false) + "</a>" +
      '<span class="font-bold text-[12px] ink-muted uppercase tracking-wider">' + esc(catLabel(it.category)) + "</span>" +
      '<button type="button" data-action="edit-item" data-id="' + esc(it.id) + '" aria-label="Edit wishlist" class="inline-flex items-center justify-center w-10 h-10 rounded-full surface-muted ink border border-line">' + ms("edit", "text-[20px]", false) + "</button>" +
      "</header>" +

      '<div class="px-5 flex flex-col gap-5">' +
      '<section class="detail-media relative rounded-3xl overflow-hidden bg-inverse shadow-md">' +
      (isSlide(it)
        ? slideBox(it)
        : hasCleanVideo(it)
        ? mediaPlayer(it, { ratio: "9/16" })
        : itemImage(it, "h-72")) +
      '<div class="absolute top-3 left-3 inline-flex items-center gap-1.5 bg-black/70 ink-on-inverse px-3 py-1.5 rounded-full font-bold text-[12px]">' +
      brand(it.source, 14) + "<span>" + (SOURCE_LABEL[it.source] || "Link") + "</span></div>" +
      "</section>" +

      '<section class="flex flex-col gap-2">' +
      '<div class="flex items-center justify-between gap-2">' +
      '<span class="inline-flex items-center gap-1.5 font-bold text-[12px] ink-muted">' + brand(it.source, 13) + esc(srcLabel) + "</span>" +
      (it.priority === "high"
        ? '<span class="inline-flex items-center gap-1 bg-primary-container ink-on-primary-container px-3 py-1 rounded-full font-bold text-[12px]">' + ms("local_fire_department", "text-[13px]", true) + "<span>High Priority</span></span>"
        : "") +
      "</div>" +
      '<h1 class="font-headline font-semibold text-[20px] leading-[25px] ink">' + esc(it.title) + "</h1>" +
      (it.url
        ? '<div class="flex gap-2 pt-1 flex-wrap">' +
          '<a href="' + esc(it.url) + '" target="_blank" rel="noopener" class="btn-ghost flex-1 px-4 py-2.5 text-[12px]">' +
          brand(it.source, 14) + "<span>Buka di " + (SOURCE_LABEL[it.source] || "Link") + "</span></a>" +
          '<button type="button" data-action="copy-link" data-url="' + esc(it.url) + '" class="btn-ghost px-4 py-2.5 text-[12px]">' + ms("content_copy", "text-[15px]", false) + "<span>Salin Link</span></button>" +
          "</div>"
        : "") +
      (it.desc
        ? '<article class="surface card-paper p-4 flex flex-col gap-1.5">' +
          '<span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Caption</span>' +
          '<p class="text-[13px] ink leading-relaxed whitespace-pre-line break-words">' + esc(it.desc) + "</p>" +
          "</article>"
        : "") +
      locationBadge(it, { showButton: !hasPlace }) +
      "</section>" +

      (hasPlace
        ? '<article class="card-paper surface-muted p-4 flex flex-col gap-3">' +
          '<header class="flex items-start gap-3">' +
          '<div class="w-10 h-10 shrink-0 rounded-full bg-secondary-container ink-on-secondary flex items-center justify-center">' + ms("storefront", "text-[20px]", false) + "</div>" +
          '<div class="flex flex-col gap-1"><h2 class="font-title font-bold text-[15px] ink">' + esc(it.place) + "</h2>" +
          '<p class="text-[12px] ink-muted">' + esc(it.address) + "</p></div></header>" +
          '<a href="' + esc(it.mapsUrl || "#") + '" target="_blank" rel="noopener" class="btn-primary w-full px-5 py-3 text-[14px]">' +
          ms("location_on", "text-[18px]", false) + "<span>Buka di Google Maps</span></a>" +
          "</article>"
        : "") +

      '<section class="flex flex-col gap-2">' +
      '<button type="button" data-action="bought" class="btn-ghost w-full px-3 py-3 text-[12px]">' +
      ms("check_circle", "text-[16px] ink-success", it.status === "dibeli") +
      "<span>" + (it.status === "dibeli" ? "Sudah " : "Tandai sudah ") + verb(it) + "</span></button>" +
      (goalOfItem(it.id)
        ? '<a href="#/patungan" class="btn-ghost w-full px-3 py-3 text-[12px]">' + ms("savings", "text-[16px]", false) + "<span>Lihat Patungan</span></a>"
        : '<button type="button" data-action="new-goal" data-id="' + esc(it.id) + '" class="btn-ghost w-full px-3 py-3 text-[12px]">' + ms("savings", "text-[16px]", false) + "<span>Jadikan Target Patungan</span></button>") +
      "</section>" +

      '<section class="flex flex-col gap-3 pt-1">' +
      '<div class="flex items-center justify-between"><h2 class="font-headline font-semibold text-[20px] ink">Obrolan Berdua</h2>' +
      '<div class="flex items-center gap-2 shrink-0"><button type="button" data-call="voice" aria-label="Telepon suara" class="btn-ghost w-10 h-10 rounded-full flex items-center justify-center"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z"/></svg></button></div></div>' +
      '<div class="flex flex-col gap-2" id="notes-list">' +
      (it.notes.length ? it.notes.map(noteRow).join("") : '<p class="text-[12px] ink-muted">Belum ada obrolan. Sapa duluan, yuk.</p>') +
      "</div>" +
      '<div class="flex items-center gap-2">' +
      '<input id="note-input" type="text" placeholder="Kirim pesan ke ' + esc(Store.get().profile.partner) + '..." aria-label="Tulis catatan" class="ifield flex-1 rounded-full px-4 py-2">' +
      '<button type="button" data-action="send-note" aria-label="Kirim catatan" class="w-10 h-10 shrink-0 rounded-full bg-primary ink-on-primary flex items-center justify-center">' + ms("send", "text-[18px]", false) + "</button>" +
      "</div></section>" +
      "</div></main>";
  }

  /* ======================================================================
     SCREEN: split goal / patungan
     ====================================================================== */
  function patungan() {
    var s = Store.get();
    var g = s.goals[0];

    if (!g) {
      return '<main class="screen relative min-h-screen w-full overflow-x-hidden pb-28" ' + bgStyle() + ">" +
        '<div class="aurora -top-16 -right-16 w-64 h-64 bg-aurora-peach opacity-40"></div>' +
        '<header class="relative z-10 px-5 pt-5 pb-3">' +
        '<h1 class="font-display font-bold text-[24px] leading-[30px] ink">Patungan Berdua</h1>' +
        '<p class="text-[14px] ink-muted mt-1">Nabung bareng buat wishlist impian</p>' +
        "</header>" +
        '<section class="relative z-10 px-5">' +
        '<div class="surface card-paper p-8 flex flex-col items-center text-center gap-3">' +
        '<div class="w-16 h-16 rounded-full bg-tertiary-container ink-on-tertiary flex items-center justify-center">' + ms("savings", "text-[28px]", false) + "</div>" +
        '<h2 class="font-headline font-semibold text-[22px] leading-[28px] ink">Belum ada target patungan</h2>' +
        '<p class="text-[13px] ink-muted leading-relaxed">Bikin target, lalu catat tabungan kalian berdua di sini.</p>' +
        '<button type="button" data-action="new-goal" class="btn-primary w-full px-5 py-3 text-[14px] mt-1">' + ms("add", "text-[18px]", false) + "<span>Bikin Target Tabungan</span></button>" +
        "</div></section>" +
        bottomNav("patungan") + "</main>";
    }

    var pct = Store.goalPct(g);
    var circ = 2 * Math.PI * 40;
    var offset = circ * (1 - pct / 100);
    function mineOf(x) {
      var me = Store.myId();
      return (x.entries || []).reduce(function (a, e) { return a + (e.uid === me ? e.amount : 0); }, 0);
    }
    var mineAmt = mineOf(g), partnerAmt = (g.saved || 0) - mineAmt;
    var mePct = g.saved ? Math.round((mineAmt / g.saved) * 100) : 0;
    var partnerPct = g.saved ? 100 - mePct : 0;
    function delGoal(id) {
      return '<button type="button" data-action="del-goal" data-id="' + esc(id) + '" class="self-center text-[12px] ink-muted underline">Hapus target</button>';
    }

    var secondary = s.goals.slice(1).map(function (gg) {
      var gp = Store.goalPct(gg);
      return '<article class="surface card-paper p-4 flex flex-col gap-3">' +
        '<div class="flex items-center justify-between gap-3">' +
        '<div class="flex flex-col gap-1 min-w-0"><h3 class="font-title font-bold text-[15px] ink truncate">' + esc(gg.title) + "</h3>" +
        '<span class="text-[12px] ink-muted tabular-nums">' + rupiah(gg.saved) + " / " + rupiah(gg.target) + "</span></div>" +
        '<span class="font-bold text-[12px] ink-tertiary tabular-nums shrink-0">' + gp + "%</span></div>" +
        '<div class="w-full h-2 rounded-full bg-muted-3 overflow-hidden"><div class="h-full rounded-full bg-tertiary" style="width:' + gp + '%"></div></div>' +
        '<button type="button" data-action="add-saving" data-goal="' + gg.id + '" class="btn-primary w-full px-4 py-3 text-[13px]">' + ms("add_circle", "text-[17px]", false) + "<span>+ Catat Tabungan</span></button>" +
        delGoal(gg.id) +
        "</article>";
    }).join("");

    return '<main class="screen relative min-h-screen w-full overflow-x-hidden pb-28" ' + bgStyle() + ">" +
      '<div class="aurora -top-16 -left-16 w-64 h-64 bg-aurora-blush opacity-35"></div>' +
      '<header class="relative z-10 px-5 pt-5 pb-4">' +
      '<h1 class="font-display font-bold text-[24px] leading-[30px] ink">Patungan Berdua</h1>' +
      '<p class="text-[14px] ink-muted mt-1">Nabung bareng buat wishlist impian</p>' +
      "</header>" +

      '<div class="relative z-10 px-5 flex flex-col gap-4">' +
      '<article class="surface card-paper p-5 shadow-sm flex flex-col gap-5">' +
      '<div class="flex items-center gap-3">' +
      '<div class="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center ink-muted shrink-0">' + ms("savings", "text-[26px]", false) + "</div>" +
      '<div class="flex flex-col gap-1.5">' +
      (g.deadline ? '<span class="self-start inline-flex items-center bg-tertiary-container ink-on-tertiary px-2.5 py-1 rounded-full font-bold text-[11px]">Target ' + esc(g.deadline) + "</span>" : "") +
      '<h2 class="font-headline font-semibold text-[21px] leading-[27px] ink">' + esc(g.title) + "</h2>" +
      "</div></div>" +

      '<div class="flex items-center gap-5 surface-muted rounded-2xl p-4">' +
      '<div class="relative w-24 h-24 shrink-0 flex items-center justify-center">' +
      '<svg class="w-24 h-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="40" fill="none" stroke="var(--muted-bg-3)" stroke-width="8"></circle>' +
      '<circle cx="50" cy="50" r="40" fill="none" stroke="var(--tertiary)" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '"></circle>' +
      "</svg>" +
      '<span class="absolute font-title font-bold text-[18px] ink tabular-nums">' + pct + "%</span></div>" +
      '<div class="flex flex-col gap-1">' +
      '<span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Terkumpul</span>' +
      '<span class="font-headline font-semibold text-[21px] leading-[27px] ink tabular-nums">' + rupiah(g.saved) + "</span>" +
      '<span class="text-[12px] ink-muted tabular-nums">dari target ' + rupiah(g.target) + "</span>" +
      "</div></div>" +

      '<div class="flex flex-col gap-3">' +
      '<span class="font-bold text-[12px] ink">Kontribusi Masing-masing</span>' +
      contribRow(Store.get().profile.name, mineAmt, mePct, "var(--primary)") +
      contribRow(Store.get().profile.partner, partnerAmt, partnerPct, "var(--tertiary)") +
      "</div>" +

      '<button type="button" data-action="add-saving" data-goal="' + g.id + '" class="btn-primary w-full px-5 py-3.5 text-[14px]">' +
      ms("add_circle", "text-[18px]", false) + "<span>+ Catat Tabungan</span></button>" +
      delGoal(g.id) +
      "</article>" +
      secondary +
      '<button type="button" data-action="new-goal" class="btn-ghost w-full px-5 py-3 text-[13px]">' + ms("add", "text-[17px]", false) + "<span>Bikin Target Lain</span></button>" +
      "</div>" +
      bottomNav("patungan") +
      "</main>";
  }

  function contribRow(name, amount, pct, color) {
    var isPartner = name === Store.get().profile.partner && name !== Store.get().profile.name;
    return '<div class="flex flex-col gap-1.5">' +
      '<div class="flex items-center justify-between gap-2">' +
      '<div class="flex items-center gap-2">' + avatar(28, isPartner) + '<span class="font-bold text-[12px] ink">' + esc(name) + "</span></div>" +
      '<span class="font-bold text-[12px] ink tabular-nums">' + rupiah(amount) + "</span></div>" +
      '<div class="w-full h-2 rounded-full bg-muted-3 overflow-hidden"><div class="h-full rounded-full" style="width:' + Math.max(pct, 4) + "%;background:" + color + '"></div></div></div>';
  }

  /* ======================================================================
     SCREEN: couple space / kita
     ====================================================================== */
  function countDate(iso) {
    var a = String(iso || "").split("-").map(Number);
    if (a.length !== 3 || !a[0]) return "";
    var now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    var start = Date.UTC(a[0], a[1] - 1, a[2]), day = 86400000;
    if (start > today) return Math.round((start - today) / day) + " hari lagi";
    var year = now.getFullYear(), next = Date.UTC(year, a[1] - 1, a[2]);
    if (next < today) next = Date.UTC(++year, a[1] - 1, a[2]);
    var since = Math.round((today - start) / day), left = Math.round((next - today) / day), nth = year - a[0];
    if (since === 0) return "Hari ini dimulai";
    if (left === 0) return "Hari ini anniversary ke-" + nth + " · " + since + " hari";
    return "Sudah " + since + " hari · ke-" + nth + " dalam " + left + " hari";
  }

  /* Izin supaya pemantau notifikasi tidak dimatikan HP (hanya di APK). */
  function backgroundRun() {
    var n = window.WithlisNative;
    if (!n || !n.batteryExempt) return "";
    var ok = false;
    try { ok = n.batteryExempt(); } catch (e) {}
    return '<div class="p-4 border-b border-line flex flex-col gap-2">' +
      '<span class="text-[14px] ink">Jalan di Latar Belakang</span>' +
      '<p class="text-[12px] ink-muted">Biar notifikasi nggak mati sendiri. Di Xiaomi/Redmi, nyalakan juga Mulai Otomatis.</p>' +
      '<div class="flex gap-2 flex-wrap">' +
      '<button type="button" data-action="bg-battery" class="px-3 py-1.5 rounded-full font-bold text-[12px] ' +
      (ok ? "bg-primary ink-on-primary" : "surface ink border border-line") + '">' + (ok ? "Baterai: diizinkan" : "Izinkan baterai") + "</button>" +
      '<button type="button" data-action="bg-autostart" class="px-3 py-1.5 rounded-full font-bold text-[12px] surface ink border border-line">Mulai Otomatis</button>' +
      "</div></div>";
  }

  /* Pengaturan latar belakang (hanya di APK). */
  function latarSettings() {
    var n = window.WithlisNative;
    if (!n || !n.bgLocation || !window.Peta) return "";
    var c = window.Peta.conf();
    function row(label, on, act) {
      return '<div class="flex items-center justify-between gap-3"><span class="text-[14px] ink">' + label + "</span>" +
        '<button type="button" role="switch" aria-label="' + label + '" aria-checked="' + on + '" data-action="' + act + '" class="switch"><span></span></button></div>';
    }
    return '<div class="p-4 border-b border-line flex flex-col gap-3">' +
      row("Wishlist jalan di latar belakang", c.wishlist !== 0, "latar-wishlist") +
      row("Bagikan lokasi di latar belakang", !!c.latar, "latar-lokasi") +
      (n.identitas ? '<button type="button" data-action="notif-popup" class="self-start px-3 py-1.5 rounded-full font-bold text-[12px] surface ink border border-line">Notifikasi melayang &amp; layar kunci</button>' : "") +
      (c.latar ? '<div class="flex gap-2 flex-wrap">' + [1, 5, 15].map(function (m) {
        return '<button type="button" data-action="latar-menit" data-m="' + m + '" class="px-3 py-1.5 rounded-full font-bold text-[12px] ' +
          ((c.menit || 5) === m ? "bg-primary ink-on-primary" : "surface ink border border-line") + '">Tiap ' + m + " mnt</button>";
      }).join("") + "</div>" : "") +
      '<p class="text-[12px] ink-muted">' + (c.latar && !(window.Peta.sharing() && window.Peta.ready())
        ? "Buka Peta Berdua, buat kata sandi, lalu nyalakan Bagikan lokasiku."
        : "Makin sering dikirim, makin boros baterai.") + "</p></div>";
  }

  function kita() {
    var s = Store.get();
    var p = s.profile;
    var wish = s.items.length;
    var done = s.items.filter(function (i) { return i.status === "dibeli"; }).length;
    var since = new Date(p.since);
    var days = isNaN(since.getTime()) ? 1 : Math.max(1, Math.round((Date.now() - since.getTime()) / 86400000));

    var dateRows = (s.dates || []).map(function (d) {
      var item = Store.getItem(d.itemId);
      return '<div class="surface card-paper p-3 flex items-center justify-between gap-3">' +
        '<div class="flex items-center gap-3 min-w-0">' +
        '<div class="w-12 h-12 shrink-0 rounded-xl bg-secondary-container ink-on-secondary flex flex-col items-center justify-center">' +
        '<span class="font-bold text-[10px] uppercase tracking-wider">' + esc(d.month) + "</span>" +
        '<span class="font-title font-bold text-[15px] leading-none tabular-nums">' + esc(d.day) + "</span></div>" +
        '<div class="flex flex-col gap-1 min-w-0"><h3 class="font-title font-bold text-[15px] ink truncate">' + esc(d.label) + "</h3>" +
        '<p class="text-[13px] font-bold ink-primary">' + countDate(d.date) + "</p>" +
        '<p class="text-[12px] ink-muted">' + esc(d.date || "") + (item ? " • " + esc(item.title) : "") + "</p></div></div>" +
        '<button type="button" data-action="del-date" data-id="' + esc(d.id) + '" aria-label="Hapus tanggal" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink-muted border border-line shrink-0">' + ms("delete", "text-[18px]", false) + "</button></div>";
    }).join("");

    var g = s.goals[0];
    var gPct = g ? Store.goalPct(g) : 0;
    var nextWish = s.items[0];

    return '<main class="screen relative min-h-screen w-full overflow-x-hidden pb-28" ' + bgStyle() + ">" +
      '<div class="aurora -top-14 -right-14 w-60 h-60 bg-aurora-blush opacity-40"></div>' +
      '<div class="aurora top-44 -left-14 w-56 h-56 bg-aurora-peach opacity-40"></div>' +

      '<header class="relative z-10 px-5 pt-5 pb-4">' +
      '<h1 class="font-display font-bold text-[24px] leading-[30px] ink">Ruang Berdua</h1>' +
      '<p class="text-[14px] ink-muted mt-1">Momen spesial, pengingat &amp; pengaturan</p>' +
      "</header>" +

      '<div class="relative z-10 px-5 flex flex-col gap-4">' +
      syncBanner() +
      '<article class="surface card-paper p-5 shadow-sm flex flex-col gap-4">' +
      '<div class="flex flex-wrap items-center justify-between gap-3">' +
      '<div class="flex items-center gap-3">' + pairAvatars() +
      '<div class="flex flex-col gap-1"><h2 class="font-headline font-semibold text-[21px] leading-[27px] ink">' + esc(p.name) + " &amp; " + esc(p.partner) + "</h2>" +
      '<span class="inline-flex items-center gap-1 ink-success font-bold text-[12px]">' + ms("link", "text-[13px]", true) + "<span>Kode " + esc(p.pairingCode) + " • " + days + " hari</span></span></div></div>" +
      '<div class="flex items-center gap-2 shrink-0 ml-auto"><button type="button" data-action="edit-profile" aria-label="Edit profil" class="inline-flex items-center justify-center w-10 h-10 rounded-full surface-muted ink border border-line">' + ms("edit", "text-[18px]", false) + "</button></div>" +
      "</div>" +
      '<div class="grid grid-cols-2 gap-3 pt-4 border-t border-line">' +
      '<div class="surface-muted rounded-2xl p-4 flex flex-col gap-1"><span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Total Wishes</span>' +
      '<span class="font-headline font-semibold text-[26px] ink tabular-nums">' + wish + "</span></div>" +
      '<div class="bg-tertiary-container rounded-2xl p-4 flex flex-col gap-1"><span class="font-bold text-[11px] ink-on-tertiary uppercase tracking-wider">Fulfilled Dreams</span>' +
      '<span class="font-headline font-semibold text-[26px] ink-on-tertiary tabular-nums">' + done + "</span></div>" +
      "</div></article>" +

      '<section class="flex flex-col gap-3">' +
      '<div class="flex items-center justify-between gap-2">' +
      '<h2 class="font-headline font-semibold text-[20px] ink">Tanggal Spesial</h2>' +
      '<button type="button" data-action="add-date" class="inline-flex items-center gap-1 bg-secondary-container ink-on-secondary px-3 py-2 rounded-full font-bold text-[12px]">' + ms("add", "text-[15px]", false) + "<span>Tambah</span></button>" +
      "</div>" +
      (dateRows || '<p class="text-[13px] ink-muted">Belum ada tanggal spesial. Tambahkan anniversary atau ulang tahun.</p>') +
      "</section>" +

      loginSection() +

      '<section class="flex flex-col gap-3">' +
      '<h2 class="font-headline font-semibold text-[20px] ink">Pengaturan &amp; Widget</h2>' +
      '<div class="surface rounded-2xl border border-line overflow-hidden">' +

      '<div class="p-4 border-b border-line flex flex-col gap-2"><span class="text-[14px] ink">Latar Belakang</span>' +
      '<div class="flex gap-2 flex-wrap">' +
      [["polos", "Polos"], ["bokeh", "Bokeh"], ["hujan", "Hujan"], ["sinar", "Sinar"]].map(function (b) {
        return '<button type="button" data-action="set-bg" data-bg="' + b[0] + '" class="px-3 py-1.5 rounded-full font-bold text-[12px] ' +
          (window.Background.get() === b[0] ? "bg-primary ink-on-primary" : "surface ink border border-line") + '">' + b[1] + "</button>";
      }).join("") +
      '<label class="px-3 py-1.5 rounded-full font-bold text-[12px] cursor-pointer ' + (window.Background.get() === "foto" ? "bg-primary ink-on-primary" : "surface ink border border-line") + '">Foto buram' +
      '<input type="file" accept="image/*" id="bg-file" class="hidden"></label></div>' +
      "</div>" +
      '<div class="p-4 border-b border-line flex flex-col gap-2">' +
      '<div class="flex items-center justify-between gap-3">' +
      '<div class="flex items-center gap-3">' + ms("rainy", "text-[20px] ink-muted", false) + '<span class="text-[14px] ink">Ikut Cuaca</span></div>' +
      '<button type="button" role="switch" aria-label="Ikut Cuaca" aria-checked="' + window.Background.follow() + '" data-action="weather" class="switch"><span></span></button></div>' +
      '<p class="text-[12px] ink-muted">' + (window.Background.follow()
        ? esc(window.Background.status()) + ' · <a class="underline" href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>'
        : "Kalau di lokasimu hujan, latar otomatis jadi hujan.") + "</p>" +
      "</div>" +
      backgroundRun() +
      latarSettings() +

      '<div class="flex items-center justify-between gap-3 p-4">' +
      '<div class="flex items-center gap-3">' + ms("dark_mode", "text-[20px] ink-muted", false) + '<span class="text-[14px] ink">Dark Mode</span></div>' +
      '<button type="button" role="switch" aria-checked="' + (theme() === "dark") + '" data-action="theme" class="switch">' + "<span></span></button></div>" +

      '<div class="flex items-center justify-between gap-3 p-4 border-t border-line">' +
      '<div class="flex items-center gap-3">' + ms("notifications", "text-[20px] ink-muted", false) + '<span class="text-[14px] ink">Notifikasi</span></div>' +
      '<button type="button" role="switch" aria-checked="' + (p.notify ? "true" : "false") + '" data-action="notify" class="switch"><span></span></button></div>' +
      '<div class="px-4 pb-4 pt-1 border-t border-line">' +
      '<p class="text-[12px] ink-muted leading-relaxed">' + notifHint() + "</p></div>" +

      '<div class="p-4 border-t border-line flex flex-col gap-3">' +
      '<div class="flex items-center justify-between gap-3">' +
      '<div class="flex items-center gap-3">' + ms("widgets", "text-[20px] ink-muted", false) + '<span class="text-[14px] ink">Home Screen Widget</span></div>' +
      '<span class="font-bold text-[12px] ink-primary">' + (nextWish ? "Aktif" : "Kosong") + "</span></div>" +
      '<div class="bg-aurora-peach rounded-xl p-3 border border-line flex items-center justify-between gap-3">' +
      '<div class="flex flex-col gap-1 min-w-0"><span class="font-bold text-[11px] ink-on-secondary uppercase tracking-wider">Next Weekend</span>' +
      '<span class="font-title font-bold text-[15px] ink truncate">' + esc(nextWish ? nextWish.title : "Belum ada wishlist") + "</span>" +
      '<span class="text-[12px] ink-muted tabular-nums">' + (g ? "Patungan: " + gPct + "%" : "Belum ada target patungan") + "</span></div>" +
      '<div class="w-14 h-14 rounded-xl bg-muted flex items-center justify-center ink-muted shrink-0">' + ms("image", "text-[22px]", false) + "</div>" +
      "</div></div>" +

      '<div class="p-4 border-t border-line flex items-center justify-between gap-3">' +
      '<div class="flex items-center gap-3">' + ms("group_add", "text-[20px] ink-muted", false) + '<span class="text-[14px] ink">Undang Partner</span></div>' +
      '<button type="button" data-action="open-invite" class="btn-ghost px-3 py-2 text-[12px]">' + ms("key", "text-[15px]", false) + "<span>Lihat Kode</span></button></div>" +

      '<div class="p-4 border-t border-line flex items-center justify-between gap-3">' +
      '<span class="text-[12px] ink-muted">Reset semua data</span>' +
      '<button type="button" data-action="reset" class="btn-ghost px-3 py-2 text-[12px]">Reset</button></div>' +
      "</div></section>" +
      "</div>" +
      bottomNav("kita") +
      "</main>";
  }

  /* ======================================================================
     SCREEN: add item
     ====================================================================== */
  function tambah() {
    var chips = ['kuliner', 'liburan', 'barang', 'kado', 'photobooth'].map(function (k, i) {
      var on = i === 0;
      return '<button type="button" data-cat="' + k + '" class="px-3.5 py-2 rounded-full font-bold text-[12px] transition-colors ' +
        (on ? "bg-primary ink-on-primary" : "surface-muted ink-muted border border-line") + '">' + catLabel(k) + "</button>";
    }).join("");

    return '<main class="screen relative min-h-screen w-full overflow-x-hidden flex flex-col pb-6" ' + bgStyle() + ">" +
      '<div class="aurora -top-14 -right-14 w-60 h-60 bg-aurora-peach opacity-45"></div>' +
      '<div class="relative z-10 flex flex-col gap-4 pb-28">' +
      '<header class="px-5 pt-5 pb-1 flex items-center justify-between gap-3">' +
      '<a href="#/home" aria-label="Kembali" class="inline-flex items-center justify-center w-10 h-10 rounded-full surface-muted ink border border-line">' + ms("arrow_back", "text-[20px]", false) + "</a>" +
      '<h1 class="font-headline font-semibold text-[22px] leading-[26px] ink">Tambah Wishlist</h1>' +
      '<div class="w-10"></div></header>' +

      '<section class="px-5 flex flex-col gap-2.5">' +
      '<div class="flex items-center justify-between gap-2">' +
      '<span class="font-bold text-[12px] ink inline-flex items-center gap-1.5">' + ms("link", "text-[16px] ink-primary", false) + "Tempel Link / Bagikan dari Aplikasi</span>" +
      '<span class="inline-flex items-center gap-1 bg-tertiary-container ink-on-tertiary px-3 py-1 rounded-full font-bold text-[11px]">' + ms("auto_awesome", "text-[12px]", false) + "<span>Auto</span></span></div>" +
      '<label class="relative flex items-center">' +
      '<input id="add-url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" value="" placeholder="https://vt.tiktok.com/... · instagram.com/reel/... · Maps" aria-label="Link TikTok, Instagram, atau Google Maps" class="ifield pl-4 pr-10 py-3 text-[13px]">' +
      '<button type="button" id="btn-paste-link" aria-label="Tempel dari clipboard" class="absolute right-1.5 inline-flex items-center justify-center w-9 h-9 rounded-full bg-secondary-container ink-on-secondary">' + ms("content_paste", "text-[17px]", false) + "</button>" +
      "</label>" +
      '<p class="text-[11px] ink-muted leading-snug">Didukung: TikTok, Instagram Reels &amp; share link, YouTube, Google Maps, Shopee. Video, caption &amp; lokasi diambil otomatis.</p>' +
      '<div id="link-preview" class="hidden surface card-paper p-3 flex-col gap-3"></div>' +
      "</section>" +

      '<section class="px-5">' +
      '<article class="surface card-paper p-4 shadow-sm flex flex-col gap-4">' +
      '<div class="flex flex-col gap-1.5">' +
      '<label class="font-bold text-[11px] ink-muted uppercase tracking-wider" for="add-title">Judul</label>' +
      '<input id="add-title" type="text" value="" placeholder="Contoh: Kopi Tuku Weekend Box" aria-label="Judul Wishlist" class="ifield font-headline font-semibold text-[17px] leading-[24px] px-3 py-2.5"></div>' +

      '<div class="flex flex-col gap-1.5">' +
      '<label class="font-bold text-[11px] ink-muted uppercase tracking-wider" for="add-desc">Caption / Catatan</label>' +
      '<textarea id="add-desc" rows="3" placeholder="Otomatis dari caption TikTok / Instagram" aria-label="Caption" class="ifield text-[13px] leading-[19px] px-3 py-2.5 resize-none"></textarea></div>' +

      '<div class="flex flex-col gap-1.5">' +
      '<label class="font-bold text-[11px] ink-muted uppercase tracking-wider" for="add-location">Lokasi <span class="normal-case tracking-normal font-normal">(opsional — auto dari caption)</span></label>' +
      '<div class="relative flex items-center">' +
      ms("location_on", "absolute left-3 text-[18px] ink-primary", false) +
      '<input id="add-location" type="text" value="" placeholder="Nama tempat / kafe / kota" aria-label="Lokasi" class="ifield pl-10 px-3 py-2.5 text-[13px]"></div></div>' +

      '<div class="flex flex-col gap-2">' +
      '<span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Kategori</span>' +
      '<div class="flex flex-wrap gap-2" id="add-cats">' + chips + "</div></div>" +

      "</article></section>" +

      "</div>" +

      '<footer class="fixed left-0 right-0 bottom-0 z-20 px-5 pt-3 pb-4" style="background:linear-gradient(to top, var(--app-bg) 70%, transparent)">' +
      '<button type="button" data-action="save-item" class="btn-primary w-full px-5 py-4 text-[14px] shadow-md">' +
      ms("bookmark_add", "text-[18px]", false) + "<span>Simpan ke Wishlist Berdua</span></button>" +
      "</footer></main>";
  }

  /* ======================================================================
     MODAL: edit wishlist
     ====================================================================== */
  function editModal(id) {
    var it = Store.getItem(id);
    if (!it) return "";
    function field(label, inner) {
      return '<label class="flex flex-col gap-1.5"><span class="font-bold text-[11px] ink-muted uppercase tracking-wider">' + label + "</span>" + inner + "</label>";
    }
    var cats = CATS.slice(1).map(function (c) {
      return '<option value="' + c.key + '"' + (c.key === it.category ? " selected" : "") + ">" + esc(c.label) + "</option>";
    }).join("");
    return '<div class="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true">' +
      '<div class="absolute inset-0" style="background:var(--scrim)" data-action="close-modal"></div>' +
      '<section class="relative z-20 w-full max-h-[92vh] overflow-y-auto no-scrollbar surface rounded-t-3xl border-t border-line px-5 pt-4 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
      '<div class="flex items-center justify-between"><h1 class="font-headline font-semibold text-[24px] ink">Edit Wishlist</h1>' +
      '<button type="button" data-action="close-modal" aria-label="Tutup" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink border border-line">' + ms("close", "text-[18px]", false) + "</button></div>" +
      field("Judul", '<input id="ed-title" type="text" value="' + esc(it.title) + '" class="ifield">') +
      field("Caption / Catatan", '<textarea id="ed-desc" rows="4" class="ifield">' + esc(it.desc || "") + "</textarea>") +
      field("Lokasi", '<input id="ed-location" type="text" value="' + esc(locationNameOf(it)) + '" placeholder="Nama tempat + kota" class="ifield">') +
      field("Kategori", '<select id="ed-cat" class="ifield">' + cats + "</select>") +
      '<button type="button" data-action="save-edit" data-id="' + esc(it.id) + '" class="btn-primary w-full px-5 py-3 text-[14px]">' + ms("save", "text-[18px]", false) + "<span>Simpan Perubahan</span></button>" +
      '<button type="button" data-action="delete-item" data-id="' + esc(it.id) + '" class="btn-ghost w-full px-5 py-3 text-[13px]">' + ms("delete", "text-[17px]", false) + "<span>Hapus Wishlist</span></button>" +
      "</section></div>";
  }

  /* ======================================================================
     MODAL: invite / QR
     ====================================================================== */
  function inviteModal() {
    var p = Store.get().profile;
    return '<div class="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true" aria-labelledby="qr-modal-title">' +
      '<div class="absolute inset-0" style="background:var(--scrim)" data-action="close-modal"></div>' +
      '<section class="relative z-20 w-full surface rounded-t-3xl border-t border-line px-5 pt-3 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
      '<div class="flex items-center justify-between">' +
      '<div class="w-10"></div><div class="w-12 h-1.5 rounded-full bg-muted-3"></div>' +
      '<button type="button" data-action="close-modal" aria-label="Tutup modal" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink border border-line">' + ms("close", "text-[18px]", false) + "</button></div>" +

      '<div class="flex flex-col items-center text-center gap-2">' +
      '<div class="flex items-center justify-center">' +
      '<div class="w-12 h-12 rounded-full ring-card bg-secondary-container ink-on-secondary flex items-center justify-center font-title font-bold">' + esc(p.name.slice(0, 1)) + "</div>" +
      '<div class="w-7 h-7 -mx-2 z-10 rounded-full bg-primary ink-on-primary flex items-center justify-center ring-card">' + ms("link", "text-[12px]", true) + "</div>" +
      '<div class="w-12 h-12 rounded-full border-2 border-dashed border-line bg-muted flex items-center justify-center ink-muted">' + ms("person_add", "text-[18px]", false) + "</div></div>" +
      '<h1 id="qr-modal-title" class="font-headline font-semibold text-[24px] leading-[30px] ink">Ajak Partner atau Bestie</h1>' +
      '<p class="text-[14px] ink-muted">Kirim kode ini ke pasangan. Di HP dia: tab Kita → Sync Online Berdua → tempel kode → Gabung.</p>' +
      "</div>" +

      '<div class="surface card-paper p-4 flex flex-col items-center gap-3 shadow-sm">' +
      '<div class="w-full flex items-center justify-between gap-2 bg-muted border border-line rounded-xl px-3 py-2">' +
      '<div class="flex flex-col"><span class="font-bold text-[12px] ink-muted uppercase tracking-wider">Kode Pairing</span>' +
      '<span class="font-title font-bold text-[18px] ink tracking-widest tabular-nums">' + esc(p.pairingCode) + "</span></div>" +
      '<button type="button" data-action="copy-code" class="inline-flex items-center gap-1 bg-secondary-container ink-on-secondary px-3 py-2 rounded-full font-bold text-[12px]">' +
      ms("content_copy", "text-[13px]", false) + '<span id="copy-code-label">Salin Kode</span></button></div>' +
      "</div>" +

      '<div class="flex flex-col gap-2">' +
      '<button type="button" data-action="share-invite" class="btn-primary w-full px-5 py-3 text-[14px]">' + ms("share", "text-[18px]", false) + "<span>Bagikan Link Undangan</span></button>" +
      '<button type="button" data-action="open-sync" class="btn-ghost w-full px-5 py-3 text-[14px]">' + ms("link", "text-[18px]", false) + "<span>Saya Punya Kode Pasangan</span></button>" +
      "</div></section></div>";
  }

  function googleIcon() {
    return '<svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">' +
      '<path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.2 17.7 9.5 24 9.5z"/>' +
      '<path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.6-4.8 7.3l7.7 6c4.5-4.1 6.9-10.2 6.9-17.8z"/>' +
      '<path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.8 24c0-1.6.3-3.2.7-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/>' +
      '<path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.5l-7.7-6c-2.1 1.4-4.8 2.3-7.5 2.3-6.3 0-11.6-3.7-13.5-9.1l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>' +
      "</svg>";
  }

  function notifHint() {
    var st = window.Notify && Notify.permission ? Notify.permission() : "unsupported";
    var isNative = !!(window.WithlisNative && WithlisNative.notify);
    if (st === "granted") return isNative
      ? "Notifikasi aktif — wishlist, catatan, atau tabungan baru dari pasangan langsung muncul di layar HP, walau app lagi ditutup."
      : "Izin notifikasi aktif — pembaruan dari pasangan muncul di layar HP kamu, walau app lagi nggak dibuka.";
    if (st === "denied") return "Notifikasi diblokir di pengaturan HP. Buka izin notifikasi Withlis biar bisa dapat kabar dari pasangan.";
    if (st === "unsupported") return "HP kamu belum mendukung notifikasi web. Update ke Chrome/Edge terbaru biar bisa.";
    return "Ketuk saklar Notifikasi lalu izinkan, biar kabar dari pasangan muncul di luar aplikasi.";
  }

  function loginSection() {
    var u = window.Auth && Auth.user ? Auth.user() : null;
    var body;
    if (u) {
      var nm = u.name || (u.email || "").split("@")[0] || "Pengguna";
      body = '<div class="flex items-center gap-3">' +
        '<div class="w-10 h-10 rounded-full bg-secondary-container ink-on-secondary overflow-hidden shrink-0 flex items-center justify-center font-title font-bold">' +
        (u.avatar ? '<img src="' + esc(u.avatar) + '" alt="" class="w-full h-full object-cover">' : esc(nm.slice(0, 1))) + "</div>" +
        '<div class="flex flex-col min-w-0"><span class="font-bold text-[14px] ink truncate">' + esc(nm) + "</span>" +
        '<span class="text-[12px] ink-muted truncate">' + esc(u.email || (u.local ? "Mode lokal (HP ini saja)" : "")) + "</span></div></div>" +
        '<button type="button" data-action="logout" class="btn-ghost w-full px-4 py-3 text-[13px]">' + ms("logout", "text-[17px]", false) + "<span>Keluar</span></button>";
    } else {
      var st = window.Auth && Auth.loadSettings ? Auth.loadSettings() : {};
      var providerOff = st.googleDisabled === true;
      var lastErr = (st.lastError && Date.now() - (st.at || 0) < 10 * 60 * 1000) ? String(st.lastError) : "";
      var notice = providerOff
        ? '<div class="rounded-2xl p-3 bg-aurora-peach border border-line flex items-start gap-2">' +
          ms("info", "text-[18px] ink-primary", false) +
          '<div class="flex flex-col gap-1">' +
          '<span class="font-bold text-[12px] ink">Login Google belum aktif di server</span>' +
          '<span class="text-[12px] ink-muted leading-relaxed">Provider Google belum dinyalakan di Supabase. Sementara ini kamu tetap bisa pakai Withlis: <b>sinkron lewat kode pasangan</b> atau <b>login email (OTP)</b>. Kalau kamu admin, aktifkan di Supabase → Authentication → Providers → Google.</span>' +
          "</div></div>"
        : "";
      if (lastErr && !providerOff) {
        notice = '<div class="rounded-2xl p-3 bg-aurora-peach border border-line flex items-start gap-2">' +
          ms("info", "text-[18px] ink-primary", false) +
          '<div class="flex flex-col gap-1">' +
          '<span class="font-bold text-[12px] ink">Login Google gagal</span>' +
          '<span class="text-[12px] ink-muted leading-relaxed">' + esc(lastErr) + '</span>' +
          "</div></div>";
      }
      body = notice +
        '<button type="button" data-action="login-google" class="w-full px-4 py-3 text-[14px] rounded-full font-bold inline-flex items-center justify-center gap-2 surface ink border border-line active:scale-[.98] transition-transform">' +
        googleIcon() + "<span>Masuk dengan Google</span></button>" +
        '<div class="flex flex-col gap-1.5">' +
        '<span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Atau masuk pakai email (kode OTP 6 angka)</span>' +
        '<div class="flex gap-2">' +
        '<input id="otp-email" type="email" inputmode="email" autocomplete="email" placeholder="nama@email.com" class="ifield flex-1 text-[13px]">' +
        '<button type="button" data-action="otp-send" class="btn-ghost px-3 py-2 text-[12px] shrink-0">' + ms("send", "text-[15px]", false) + "<span>Kirim</span></button>" +
        "</div>" +
        '<div class="flex gap-2">' +
        '<input id="otp-code" type="text" inputmode="numeric" maxlength="6" placeholder="6 angka" class="ifield flex-1 text-[13px] tracking-[0.3em] tabular-nums">' +
        '<button type="button" data-action="otp-verify" class="btn-primary px-3 py-2 text-[12px] shrink-0">Verifikasi</button>' +
        "</div></div>" +
        '<button type="button" data-action="login-local" class="btn-ghost w-full px-4 py-3 text-[13px]">' + ms("smartphone", "text-[17px]", false) + "<span>Lanjut tanpa akun (mode lokal)</span></button>" +
        '<button type="button" data-action="open-waitlist" class="btn-ghost w-full px-4 py-3 text-[13px]">' + ms("confirmation_number", "text-[17px]", false) + "<span>Punya kode undangan? Gabung waitlist</span></button>";
    }
    return '<section class="flex flex-col gap-3">' +
      '<h2 class="font-headline font-semibold text-[20px] ink">Akun</h2>' +
      '<div class="surface card-paper p-4 flex flex-col gap-3">' +
      '<p class="text-[13px] ink-muted leading-relaxed">' + (u ? "Kamu sudah masuk. Data wishlist tetap tersimpan di HP ini." : "Masuk biar profil dan wishlist kalian tersimpan aman di cloud.") + "</p>" +
      body + "</div></section>";
  }

  /* ======================================================================
     SCREEN: login (wajib di APK — tanpa tab bar, tanpa tombol lewati)
     ====================================================================== */
  function loginScreen() {
    var st = (window.Auth && Auth.loadSettings) ? Auth.loadSettings() : {};
    var lastErr = (st.lastError && Date.now() - (st.at || 0) < 10 * 60 * 1000) ? String(st.lastError) : "";
    var errBox = lastErr
      ? '<div class="rounded-2xl p-3 bg-aurora-peach border border-line flex items-start gap-2">' +
        ms("info", "text-[18px] ink-primary", false) +
        '<div class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Login Google gagal</span>' +
        '<span class="text-[12px] ink-muted leading-relaxed">' + esc(lastErr) + "</span></div></div>"
      : "";
    return '<main class="screen relative min-h-screen w-full overflow-x-hidden flex flex-col justify-center px-5 py-10">' +
      '<div class="aurora -top-14 -right-14 w-60 h-60 bg-aurora-blush opacity-40"></div>' +
      '<div class="aurora bottom-0 -left-14 w-56 h-56 bg-aurora-peach opacity-40"></div>' +
      '<div class="relative z-10 flex flex-col items-center text-center gap-3 mb-7">' +
      '<img src="assets/icon-192.png" alt="Withlis" class="w-20 h-20 rounded-3xl shadow-md">' +
      '<h1 class="font-display font-bold text-[24px] leading-[30px] ink">Withlis</h1>' +
      '<p class="text-[14px] ink-muted leading-relaxed max-w-[280px]">Bucket list berdua. Masuk dulu biar wishlist dan profil kalian tersimpan aman.</p>' +
      "</div>" +
      '<div class="relative z-10 surface card-paper rounded-3xl p-5 shadow-sm flex flex-col gap-3">' +
      errBox +
      '<button type="button" data-action="login-google" class="w-full px-4 py-3.5 text-[15px] rounded-full font-bold inline-flex items-center justify-center gap-2 surface ink border border-line active:scale-[.98] transition-transform">' +
      googleIcon() + "<span>Masuk dengan Google</span></button>" +
      '<span class="text-[11px] ink-muted text-center leading-relaxed">Pakai akun Google kamu — nama &amp; foto profil otomatis terpasang.</span>' +
      "</div></main>";
  }

  /* ======================================================================
     MODAL: waitlist (kode undangan)
     ====================================================================== */
  function waitlistModal() {
    return '<div class="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true">' +
      '<div class="absolute inset-0" style="background:var(--scrim)" data-action="close-modal"></div>' +
      '<section class="relative z-20 w-full surface rounded-t-3xl border-t border-line px-5 pt-3 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
      '<div class="flex items-center justify-between">' +
      '<div class="w-10"></div><div class="w-12 h-1.5 rounded-full bg-muted-3"></div>' +
      '<button type="button" data-action="close-modal" aria-label="Tutup" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink border border-line">' + ms("close", "text-[18px]", false) + "</button></div>" +
      '<div class="flex flex-col gap-1"><h1 class="font-headline font-semibold text-[24px] leading-[30px] ink">Gabung Waitlist</h1>' +
      '<p class="text-[14px] ink-muted">Pakai kode undangan yang kamu terima, atau daftar dulu buat dapat kode.</p></div>' +

      '<div class="surface card-paper p-4 flex flex-col gap-3">' +
      '<span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Punya kode?</span>' +
      '<div class="flex gap-2">' +
      '<input id="wl-code" type="text" placeholder="WL-XX-XXX" autocapitalize="characters" class="ifield font-title font-bold tracking-widest uppercase flex-1">' +
      '<button type="button" data-action="wl-check" class="btn-primary px-4 py-2 text-[13px] shrink-0">Cek</button>' +
      "</div></div>" +

      '<div class="surface card-paper p-4 flex flex-col gap-3">' +
      '<span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Belum punya kode?</span>' +
      '<input id="wl-name" type="text" placeholder="Nama kamu" class="ifield">' +
      '<input id="wl-email" type="email" placeholder="Email (buat info rilis)" class="ifield">' +
      '<button type="button" data-action="wl-join" class="btn-primary w-full px-4 py-3 text-[13px]">' + ms("celebration", "text-[17px]", false) + "<span>Daftar &amp; Dapat Kode</span></button>" +
      "</div></section></div>";
  }

  /* ======================================================================
     MODAL: add saving
     ====================================================================== */
  function savingModal(goalId) {
    var g = Store.getGoal(goalId);
    if (!g) return "";
    return '<div class="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true">' +
      '<div class="absolute inset-0" style="background:var(--scrim)" data-action="close-modal"></div>' +
      '<section data-goal="' + goalId + '" class="relative z-20 w-full surface rounded-t-3xl border-t border-line px-5 pt-3 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
      '<div class="flex items-center justify-between">' +
      '<div class="w-10"></div><div class="w-12 h-1.5 rounded-full bg-muted-3"></div>' +
      '<button type="button" data-action="close-modal" aria-label="Tutup" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink border border-line">' + ms("close", "text-[18px]", false) + "</button></div>" +
      '<div class="flex flex-col gap-1"><h1 class="font-headline font-semibold text-[24px] leading-[30px] ink">Catat Tabungan</h1>' +
      '<p class="text-[14px] ink-muted">' + esc(g.title) + " • target " + rupiah(g.target) + "</p></div>" +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Nominal</span>' +
      '<input id="saving-amount" type="text" inputmode="numeric" placeholder="100000" class="ifield font-title font-bold text-[18px] tabular-nums"></label>' +
      '<div class="flex gap-2">' +
      '<button type="button" data-saver="me" class="flex-1 btn-primary px-4 py-3 text-[13px]">' + esc(Store.get().profile.name) + "</button>" +
      '<button type="button" data-saver="partner" class="flex-1 btn-ghost px-4 py-3 text-[13px]">' + esc(Store.get().profile.partner) + "</button>" +
      "</div>" +
      '<p class="text-[12px] ink-muted text-center">Pilih siapa yang nabung, lalu nominalnya langsung masuk.</p>' +
      "</section></div>";
  }

  /* ======================================================================
     MODAL: add wishlist (from home FAB)
     ====================================================================== */
  function addModal() {
    return '<div class="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true">' +
      '<div class="absolute inset-0" style="background:var(--scrim)" data-action="close-modal"></div>' +
      '<section class="relative z-20 w-full surface rounded-t-3xl border-t border-line px-5 pt-3 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
      '<div class="flex items-center justify-between">' +
      '<div class="w-10"></div><div class="w-12 h-1.5 rounded-full bg-muted-3"></div>' +
      '<button type="button" data-action="close-modal" aria-label="Tutup" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink border border-line">' + ms("close", "text-[18px]", false) + "</button></div>" +
      '<h1 class="font-headline font-semibold text-[24px] leading-[30px] ink">Tambah Wishlist</h1>' +
      '<label class="flex flex-col gap-1.5"><span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Judul</span>' +
      '<input id="m-title" type="text" placeholder="Contoh: Kopi Tuku Weekend Box" class="ifield px-3 py-2.5"></label>' +
      '<label class="flex flex-col gap-1.5"><span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Link</span>' +
      '<input id="m-url" type="url" placeholder="https://vt.tiktok.com/..." class="ifield px-3 py-2.5"></label>' +
      '<button type="button" data-action="save-item-modal" class="btn-primary w-full px-5 py-3 text-[14px]">' + ms("bookmark_add", "text-[18px]", false) + "<span>Simpan ke Wishlist</span></button>" +
      "</section></div>";
  }

  function goalModal(itemId) {
    var it = itemId ? Store.getItem(itemId) : null;
    return '<div class="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true">' +
      '<div class="absolute inset-0" style="background:var(--scrim)" data-action="close-modal"></div>' +
      '<section class="relative z-20 w-full surface rounded-t-3xl border-t border-line px-5 pt-4 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
      '<div class="flex items-center justify-between"><h1 class="font-headline font-semibold text-[24px] ink">Target Tabungan</h1>' +
      '<button type="button" data-action="close-modal" aria-label="Tutup" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink border border-line">' + ms("close", "text-[18px]", false) + "</button></div>" +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Nabung buat apa?</span>' +
      '<input id="gl-title" type="text" value="' + esc(it ? it.title : "") + '" placeholder="Contoh: Liburan ke Bali" class="ifield"></label>' +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Jumlah target</span>' +
      '<input id="gl-target" type="text" inputmode="numeric" placeholder="500000" class="ifield tabular-nums"></label>' +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Tenggat (opsional)</span>' +
      '<input id="gl-date" type="date" class="ifield"></label>' +
      '<button type="button" data-action="save-goal" data-id="' + esc(itemId || "") + '" class="btn-primary w-full px-5 py-3 text-[14px]">' + ms("savings", "text-[18px]", false) + "<span>Simpan Target</span></button>" +
      "</section></div>";
  }

  /* ======================================================================
     MODAL: edit profil (hanya profil sendiri; pasangan ikut dari HP dia)
     ====================================================================== */
  function profileModal() {
    var p = Store.get().profile;
    return '<div class="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true">' +
      '<div class="absolute inset-0" style="background:var(--scrim)" data-action="close-modal"></div>' +
      '<section class="relative z-20 w-full max-h-[92vh] overflow-y-auto no-scrollbar surface rounded-t-3xl border-t border-line px-5 pt-4 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
      '<div class="flex items-center justify-between"><h1 class="font-headline font-semibold text-[24px] ink">Profil Kamu</h1>' +
      '<button type="button" data-action="close-modal" aria-label="Tutup" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink border border-line">' + ms("close", "text-[18px]", false) + "</button></div>" +
      '<div class="self-center" id="pf-preview">' + avatar(96) + "</div>" +
      '<div class="flex gap-2 justify-center flex-wrap">' +
      '<button type="button" data-action="gif-open" class="btn-primary px-4 py-2 text-[12px]">' + ms("gif_box", "text-[17px]", false) + "<span>Pilih GIF</span></button>" +
      '<label class="btn-ghost px-4 py-2 text-[12px] cursor-pointer">' + ms("photo_camera", "text-[16px]", false) + "<span>Galeri</span>" +
      '<input type="file" accept="image/*" data-photo="photo" class="hidden"></label>' +
      (p.photo ? '<button type="button" data-action="clear-photo" data-photo="photo" class="btn-ghost px-4 py-2 text-[12px]">Hapus</button>' : "") +
      "</div>" +
      '<div id="gif-box" hidden class="flex flex-col gap-2"></div>' +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Nama kamu</span>' +
      '<input id="pf-name" type="text" maxlength="30" value="' + esc(p.name) + '" class="ifield"></label>' +
      '<button type="button" data-action="save-profile" class="btn-primary w-full px-5 py-3 text-[14px]">' + ms("save", "text-[18px]", false) + "<span>Simpan Profil</span></button>" +
      "</section></div>";
  }

  /* ======================================================================
     MODAL: tambah tanggal spesial
     ====================================================================== */
  function dateModal() {
    return '<div class="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true">' +
      '<div class="absolute inset-0" style="background:var(--scrim)" data-action="close-modal"></div>' +
      '<section class="relative z-20 w-full surface rounded-t-3xl border-t border-line px-5 pt-3 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
      '<div class="flex items-center justify-between">' +
      '<div class="w-10"></div><div class="w-12 h-1.5 rounded-full bg-muted-3"></div>' +
      '<button type="button" data-action="close-modal" aria-label="Tutup" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink border border-line">' + ms("close", "text-[18px]", false) + "</button></div>" +
      '<div class="flex flex-col gap-1"><h1 class="font-headline font-semibold text-[24px] leading-[30px] ink">Tanggal Spesial</h1>' +
      '<p class="text-[14px] ink-muted">Anniversary, ulang tahun, atau hari jadian kalian.</p></div>' +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Nama momen</span>' +
      '<input id="dt-label" type="text" placeholder="Contoh: Anniversary ke-2" class="ifield"></label>' +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Tanggal</span>' +
      '<input id="dt-date" type="date" class="ifield"></label>' +
      '<button type="button" data-action="save-date" class="btn-primary w-full px-5 py-3 text-[14px]">' + ms("event_available", "text-[18px]", false) + "<span>Simpan Tanggal</span></button>" +
      "</section></div>";
  }

  function syncModal(prefill) {
    var c = (window.Sync && Sync.config && Sync.config()) || {};
    var code = Store.get().profile.pairingCode;
    var rows = '';
    (window.SyncCodes || []).forEach(function (x) {
      rows += '<div class="flex items-center justify-between gap-2 bg-muted border border-line rounded-xl px-3 py-2">' +
        '<div class="flex flex-col"><span class="font-title font-bold text-[14px] ink tracking-widest">' + esc(x) + '</span>' +
        '<span class="text-[11px] ink-muted">tap untuk pakai kode ini</span></div>' +
        '<button type="button" data-action="use-code" data-code="' + esc(x) + '" class="text-[12px] font-bold ink-accent">Pakai</button></div>';
    });
    return '<div class="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true">' +
      '<div class="absolute inset-0" style="background:var(--scrim)" data-action="close-modal"></div>' +
      '<section class="relative z-20 w-full max-h-[92vh] overflow-y-auto no-scrollbar surface rounded-t-3xl border-t border-line px-5 pt-3 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
      '<div class="flex items-center justify-between">' +
      '<div class="w-10"></div><div class="w-12 h-1.5 rounded-full bg-muted-3"></div>' +
      '<button type="button" data-action="close-modal" aria-label="Tutup" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink border border-line">' + ms("close", "text-[18px]", false) + "</button></div>" +
      '<div class="flex flex-col gap-1"><h1 class="font-headline font-semibold text-[24px] leading-[30px] ink">Sync Online Berdua</h1>' +
      '<p class="text-[14px] ink-muted">Wishlist &amp; tabungan tersimpan di database online. Dua HP harus pakai <b>kode yang sama</b>.</p></div>' +
      '<div class="surface-muted rounded-2xl px-4 py-3 text-[13px] ink leading-relaxed">' +
      "<p><b>1.</b> Di HP kamu: tekan Bagikan, kirim kodenya ke pasangan.</p>" +
      "<p><b>2.</b> Di HP pasangan: isi kode itu lalu tekan Gabung. Wishlist di HP itu ikut digabung.</p></div>" +

      '<div class="surface card-paper p-4 flex flex-col gap-3">' +
      '<div class="flex items-center justify-between gap-3">' +
      '<div class="flex flex-col"><span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Kode Space kamu</span>' +
      '<span class="font-title font-bold text-[22px] ink tracking-widest tabular-nums">' + esc(code) + '</span></div>' +
      '<button type="button" data-action="share-code" class="btn-ghost px-3 py-2 text-[12px]">' + ms("share", "text-[16px]", false) + "<span>Bagikan</span></button></div>" +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Pakai kode pasangan</span>' +
      '<div class="flex gap-2"><input id="sync-code" type="text" value="' + esc(prefill || "") + '" placeholder="mis. KITA-123" class="ifield font-title font-bold tracking-widest uppercase">' +
      '<button type="button" data-action="join-code" class="btn-primary px-4 py-2 text-[13px] shrink-0">Gabung</button></div></label></div>' +

      (rows ? '<div class="flex flex-col gap-2"><span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Kode yang pernah aktif di HP ini</span>' + rows + '</div>' : '') +

      '<div class="flex items-center gap-2 surface card-paper px-4 py-3">' + ms("cloud_done", "text-[18px] ink-success", true) +
      '<span class="text-[12px] ink-muted">Database Supabase sudah tersambung otomatis. ID device: ' + deviceId() + '</span></div>' +

      '<button type="button" data-action="push-now" class="btn-ghost px-4 py-3 text-[13px]">' + ms("sync", "text-[16px]", false) + "<span>Sinkronkan Sekarang</span></button>" +
      "</section></div>";
  }

  window.Screens = {
    home: home,
    slides: slides,
    itemDetail: itemDetail,
    patungan: patungan,
    kita: kita,
    bottomNav: bottomNav,
    loginScreen: loginScreen,
    tambah: tambah,
    inviteModal: inviteModal,
    editModal: editModal,
    addModal: addModal,
    profileModal: profileModal,
    goalModal: goalModal,
    dateModal: dateModal,
    waitlistModal: waitlistModal,
    syncModal: syncModal,
    savingModal: savingModal,
    rupiah: rupiah,
    catLabel: catLabel
  };
})();
