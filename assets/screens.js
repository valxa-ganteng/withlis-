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
    { key: "kado", label: "Kado" }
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
        'class="absolute inset-0 w-full h-full object-contain bg-black"></video>' +
        "</div>";
    }

    // Foto (slide TikTok / carousel IG) atau hanya thumbnail
    var gallery = it.images && it.images.length ? it.images : (poster ? [poster] : []);
    if (gallery.length) {
      return '<div class="relative w-full bg-black overflow-hidden" style="aspect-ratio:' + ratio + '">' +
        '<img src="' + esc(gallery[0]) + '" alt="' + esc(it.title || "") + '" class="absolute inset-0 w-full h-full object-contain" onerror="this.style.opacity=0">' +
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
    var compact = opts.compact;

    var badge =
      '<span class="inline-flex items-center gap-1 bg-tertiary-container ink-on-tertiary px-2 py-1 rounded-full font-bold text-[11px] max-w-full">' +
      ms("location_on", "text-[13px]", true) +
      '<span class="truncate">' + esc(label) + "</span></span>";

    if (compact) {
      /* Di kartu: badge lokasi + tombol pintas "Buka di Google Maps" (stopPropagation
         karena kartu dibungkus <a> ke detail). */
      var open = maps
        ? '<a href="' + esc(maps) + '" target="_blank" rel="noopener" data-maps="1" onclick="event.stopPropagation();event.preventDefault();if(window.WithlisNative&&WithlisNative.openExternal){WithlisNative.openExternal(this.href);}else{window.open(this.href,\'_blank\',\'noopener\');}" class="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-full bg-primary ink-on-primary font-bold text-[11px] leading-tight">' +
          brand("maps", 12) + "<span>Buka di Google Maps</span></a>"
        : "";
      return '<div class="flex flex-col gap-1.5">' + badge + open + "</div>";
    }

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
    return "Rp " + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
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

  function avatar(size) {
    var p = Store.get().profile;
    var s = size || 40;
    var photo = p.photo || "";
    var inner = photo
      ? '<img src="' + esc(photo) + '" alt="' + esc(p.name) + '" class="w-full h-full object-cover">'
      : esc(p.name.slice(0, 1));
    return '<div class="rounded-full bg-secondary-container ink-on-secondary overflow-hidden shrink-0 flex items-center justify-center font-title font-bold" ' +
      'style="width:' + s + 'px;height:' + s + 'px;font-size:' + Math.round(s * 0.32) + 'px">' +
      inner + "</div>";
  }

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

  function statusPill(it) {
    if (it.status === "patungan") {
      var g = goalOfItem(it.id);
      var pct = g ? Store.goalPct(g) : 0;
      return '<span class="self-start inline-flex items-center bg-tertiary-container ink-on-tertiary px-2 py-1 rounded-full font-bold text-[12px] tabular-nums">Patungan ' + pct + "%</span>";
    }
    if (it.status === "dibeli") {
      return '<span class="self-start inline-flex items-center gap-1 bg-tertiary-container ink-on-tertiary px-2 py-1 rounded-full font-bold text-[12px]">' +
        ms("check_circle", "text-[13px]", true) + "<span>Sudah Dibeli</span></span>";
    }
    return '<span class="self-start inline-flex items-center bg-muted-3 ink-muted px-2 py-1 rounded-full font-bold text-[12px]">Belum Dibeli</span>';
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
      ? 'inline-flex flex-1 items-center justify-center gap-1 bg-secondary-container ink-on-secondary px-2 py-2 rounded-full font-bold text-[12px]'
      : "inline-flex flex-1 items-center justify-center gap-1 ink-muted px-2 py-2 rounded-full font-bold text-[12px]";
  }

  function bgStyle() {
    return theme() === "dark"
      ? 'style="background:var(--app-bg);color:var(--app-fg);"'
      : "";
  }

  /* ---------- shell ---------- */

  function bottomNav(active) {
    return '<div class="bottom-nav">' +
      '<nav class="flex-1 min-w-0 surface rounded-full px-1 py-1 shadow-lg flex items-center justify-around border border-line" aria-label="Navigasi Utama">' +
      '<a href="#/home" class="' + navActive(active === "home") + '">' + ms("grid_view", "text-[19px]", active === "home") + "<span>Wishlist</span></a>" +
      '<a href="#/patungan" class="' + navActive(active === "patungan") + '">' + ms("savings", "text-[19px]", active === "patungan") + "<span>Patungan</span></a>" +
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

    var cols = [[], []];
    s.items.forEach(function (it, idx) { cols[idx % 2].push(it); });

    function card(it) {
      var src = SOURCE_LABEL[it.source] || "Link";
      var ico = SOURCE_ICON[it.source] || "link";
      var playable = hasCleanVideo(it);
      return '<a href="#/item/' + it.id + '" class="wish-card block surface card-paper p-2 shadow-sm flex flex-col gap-2 active:scale-[.98] transition-transform" data-category="' + it.category + '">' +
        '<div class="relative rounded-xl overflow-hidden bg-muted">' +
        (playable
          ? '<div class="relative w-full bg-black" style="aspect-ratio:9/16">' +
            (isYouTube(it)
              ? '<iframe src="' + esc(ytEmbed(it)) + '" title="' + esc(it.title) + '" class="absolute inset-0 w-full h-full" style="border:0" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe>'
              : (cleanVideoUrl(it)
                ? '<video src="' + esc(cleanVideoUrl(it)) + '"' + (thumbOf(it) ? ' poster="' + esc(thumbOf(it)) + '"' : "") +
                  ' controls playsinline webkit-playsinline preload="none" class="absolute inset-0 w-full h-full object-contain bg-black"></video>'
                : '<img src="' + esc((it.images && it.images[0]) || thumbOf(it)) + '" alt="' + esc(it.title) + '" class="absolute inset-0 w-full h-full object-contain">')) +
            "</div>"
          : itemImage(it, "h-40")) +
        '<span class="absolute top-2 left-2 inline-flex items-center gap-1 bg-inverse ink-on-inverse px-2 py-1 rounded-full font-bold text-[12px]">' +
        brand(it.source, 12) + "<span>" + src + "</span></span>" +
        (playable && cleanVideoUrl(it) ? '<span class="absolute top-2 right-2 pointer-events-none inline-flex items-center justify-center w-8 h-8 rounded-full bg-black/55 ink-on-inverse">' + ms("play_arrow", "text-[20px]", true) + "</span>" : "") +
        "</div>" +
        '<div class="px-1 pb-1 flex flex-col gap-1">' +
        '<h2 class="font-title font-bold text-[15px] ink leading-snug">' + esc(it.title) + "</h2>" +
        '<p class="text-[12px] ink-muted tabular-nums">' + rupiah(it.price) + "</p>" +
        (locationNameOf(it) ? locationBadge(it, { compact: true }) : "") +
        statusPill(it) +
        "</div></a>";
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
      content = '<main class="relative z-10 px-5 grid grid-cols-2 gap-3 items-start">' +
        '<div class="flex flex-col gap-3">' + cols[0].map(card).join("") + "</div>" +
        '<div class="flex flex-col gap-3">' + cols[1].map(card).join("") + "</div>" +
        "</main>";
    }

    return '<main class="screen relative min-h-screen w-full overflow-x-hidden pb-28 screen-enter" ' + bgStyle() + ">" +
      '<div class="aurora -top-16 -left-16 w-64 h-64 bg-aurora-blush opacity-40"></div>' +
      '<div class="aurora top-28 -right-16 w-60 h-60 bg-aurora-peach opacity-40"></div>' +

      '<header class="relative z-10 px-5 pt-5 pb-3 flex items-center justify-between gap-2">' +
      '<div class="flex items-center gap-2 min-w-0">' + pairAvatars() +
      '<div class="flex flex-col min-w-0"><span class="font-title font-bold text-[15px] ink leading-tight truncate">' + esc(p.name) + " &amp; " + esc(p.partner) + "</span>" +
      '<span class="text-[12px] ink-muted">' + wish + " Wishlist • " + done + " Terwujud</span></div></div>" +
      "</header>" +

      '<section class="relative z-10 px-5 pt-2 pb-4">' +
      '<h1 class="font-display font-bold text-[30px] leading-[36px] tracking-[-0.4px] ink">Bucket List Berdua</h1>' +
      '<p class="text-[14px] ink-muted mt-1.5">Semua link TikTok, Reels &amp; tempat kopi incaran kita minggu ini.</p>' +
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
      return '<main class="screen relative min-h-screen w-full pb-28 screen-enter" ' + bgStyle() + ">" +
        '<header class="px-5 pt-5 pb-3 flex items-center gap-3">' +
        '<a href="#/home" aria-label="Kembali" class="inline-flex items-center justify-center w-10 h-10 rounded-full surface-muted ink border border-line">' + ms("arrow_back", "text-[20px]", false) + "</a>" +
        "</header>" +
        '<p class="px-5 py-8 text-center ink-muted text-[14px]">Wishlist nggak ditemukan.</p>' +
        bottomNav("home") + "</main>";
    }

    var srcLabel = (SOURCE_LABEL[it.source] || "Link") + (it.handle ? " • " + it.handle : "");
    var hasPlace = !!it.place;

    function noteRow(n) {
      var who = n.by === "me" ? Store.get().profile.name : Store.get().profile.partner;
      return '<div class="flex items-start gap-2 surface border border-line rounded-xl p-3">' +
        avatar(32) +
        '<div class="flex flex-col gap-1"><div class="flex items-center gap-2">' +
        '<span class="font-bold text-[12px] ink">' + esc(who) + "</span>" +
        '<span class="text-[12px] ink-muted">' + esc(n.at || "") + "</span></div>" +
        '<p class="text-[14px] ink">' + esc(n.text) + "</p></div></div>";
    }

    return '<main class="screen relative min-h-screen w-full overflow-x-hidden pb-28 screen-enter" ' + bgStyle() + ">" +
      '<header class="px-5 pt-5 pb-3 flex items-center justify-between gap-3">' +
      '<a href="#/home" aria-label="Kembali" class="inline-flex items-center justify-center w-10 h-10 rounded-full surface-muted ink border border-line">' + ms("arrow_back", "text-[20px]", false) + "</a>" +
      '<span class="font-bold text-[12px] ink-muted uppercase tracking-wider">' + esc(catLabel(it.category)) + "</span>" +
      '<button type="button" data-action="more" aria-label="Opsi lainnya" class="inline-flex items-center justify-center w-10 h-10 rounded-full surface-muted ink border border-line">' + ms("more_horiz", "text-[20px]", false) + "</button>" +
      "</header>" +

      '<div class="px-5 flex flex-col gap-5">' +
      '<section class="relative rounded-3xl overflow-hidden bg-inverse shadow-md">' +
      (hasCleanVideo(it)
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
      '<h1 class="font-headline font-semibold text-[26px] leading-[32px] ink">' + esc(it.title) + "</h1>" +
      (it.price
        ? '<p class="font-title font-bold text-[18px] ink-primary tabular-nums">' + rupiah(it.price) +
          ' <span class="text-[12px] font-normal ink-muted">/ berdua</span></p>'
        : "") +
      (it.url
        ? '<div class="flex gap-2 pt-1 flex-wrap">' +
          '<a href="' + esc(it.url) + '" target="_blank" rel="noopener" class="btn-ghost flex-1 px-4 py-2.5 text-[12px]">' +
          brand(it.source, 14) + "<span>Buka di " + (SOURCE_LABEL[it.source] || "Link") + "</span></a>" +
          '<button type="button" data-action="copy-link" data-url="' + esc(it.url) + '" class="btn-ghost px-4 py-2.5 text-[12px]">' + ms("content_copy", "text-[15px]", false) + "<span>Salin Link</span></button>" +
          (mapsUrlOf(it)
            ? '<a href="' + esc(mapsUrlOf(it)) + '" target="_blank" rel="noopener" data-maps="1" class="btn-primary w-full px-4 py-2.5 text-[12px]">' +
              brand("maps", 14) + "<span>Buka di Google Maps</span></a>"
            : "") +
          "</div>"
        : "") +
      (it.desc
        ? '<article class="surface card-paper p-4 flex flex-col gap-1.5">' +
          '<span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Caption</span>' +
          '<p class="text-[13px] ink leading-relaxed whitespace-pre-line break-words">' + esc(it.desc) + "</p>" +
          "</article>"
        : "") +
      (locationNameOf(it) ? locationBadge(it, { compact: false, showButton: false }) : "") +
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
      "<span>" + (it.status === "dibeli" ? "Sudah Dibeli" : "Mark as Bought") + "</span></button>" +
      "</section>" +

      '<section class="flex flex-col gap-3 pt-1">' +
      '<h2 class="font-headline font-semibold text-[20px] ink">Catatan Berdua</h2>' +
      '<div class="flex flex-col gap-2" id="notes-list">' +
      (it.notes.length ? it.notes.map(noteRow).join("") : '<p class="text-[12px] ink-muted">Belum ada catatan. Yuk tulis rencana kalian!</p>') +
      "</div>" +
      '<div class="flex items-center gap-2">' +
      '<input id="note-input" type="text" placeholder="Tulis catatan buat ' + esc(Store.get().profile.partner) + '..." aria-label="Tulis catatan" class="ifield flex-1 rounded-full px-4 py-2">' +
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
      return '<main class="screen relative min-h-screen w-full overflow-x-hidden pb-28 screen-enter" ' + bgStyle() + ">" +
        '<div class="aurora -top-16 -right-16 w-64 h-64 bg-aurora-peach opacity-40"></div>' +
        '<header class="relative z-10 px-5 pt-5 pb-3">' +
        '<h1 class="font-display font-bold text-[30px] leading-[36px] ink">Patungan Berdua</h1>' +
        '<p class="text-[14px] ink-muted mt-1">Nabung bareng buat wishlist impian</p>' +
        "</header>" +
        '<section class="relative z-10 px-5">' +
        '<div class="surface card-paper p-8 flex flex-col items-center text-center gap-3">' +
        '<div class="w-16 h-16 rounded-full bg-tertiary-container ink-on-tertiary flex items-center justify-center">' + ms("savings", "text-[28px]", false) + "</div>" +
        '<h2 class="font-headline font-semibold text-[22px] leading-[28px] ink">Belum ada target patungan</h2>' +
        '<p class="text-[13px] ink-muted leading-relaxed">Tandai sebuah wishlist sebagai <b>patungan</b> saat menambah item, lalu catat tabungan kalian di sini.</p>' +
        '<a href="#/tambah" class="btn-primary w-full px-5 py-3 text-[14px] mt-1">' + ms("add", "text-[18px]", false) + "<span>Tambah Wishlist</span></a>" +
        "</div></section>" +
        bottomNav("patungan") + "</main>";
    }

    var pct = Store.goalPct(g);
    var circ = 2 * Math.PI * 40;
    var offset = circ * (1 - pct / 100);
    var mePct = g.saved ? Math.round((g.contributions.me / g.saved) * 100) : 0;
    var partnerPct = g.saved ? Math.round((g.contributions.partner / g.saved) * 100) : 0;

    var secondary = s.goals.slice(1).map(function (gg) {
      var gp = Store.goalPct(gg);
      return '<article class="surface card-paper p-4 flex flex-col gap-3">' +
        '<div class="flex items-center justify-between gap-3">' +
        '<div class="flex flex-col gap-1 min-w-0"><h3 class="font-title font-bold text-[15px] ink truncate">' + esc(gg.title) + "</h3>" +
        '<span class="text-[12px] ink-muted tabular-nums">' + rupiah(gg.saved) + " / " + rupiah(gg.target) + "</span></div>" +
        '<span class="font-bold text-[12px] ink-tertiary tabular-nums shrink-0">' + gp + "%</span></div>" +
        '<div class="w-full h-2 rounded-full bg-muted-3 overflow-hidden"><div class="h-full rounded-full bg-tertiary" style="width:' + gp + '%"></div></div>' +
        '<button type="button" data-action="add-saving" data-goal="' + gg.id + '" class="btn-primary w-full px-4 py-3 text-[13px]">' + ms("add_circle", "text-[17px]", false) + "<span>+ Catat Tabungan</span></button>" +
        "</article>";
    }).join("");

    return '<main class="screen relative min-h-screen w-full overflow-x-hidden pb-28 screen-enter" ' + bgStyle() + ">" +
      '<div class="aurora -top-16 -left-16 w-64 h-64 bg-aurora-blush opacity-35"></div>' +
      '<header class="relative z-10 px-5 pt-5 pb-4">' +
      '<h1 class="font-display font-bold text-[30px] leading-[36px] ink">Patungan Berdua</h1>' +
      '<p class="text-[14px] ink-muted mt-1">Nabung bareng buat wishlist impian</p>' +
      "</header>" +

      '<div class="relative z-10 px-5 flex flex-col gap-4">' +
      '<article class="surface card-paper p-5 shadow-sm flex flex-col gap-5">' +
      '<div class="flex items-center gap-3">' +
      '<div class="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center ink-muted shrink-0">' + ms("savings", "text-[26px]", false) + "</div>" +
      '<div class="flex flex-col gap-1.5">' +
      '<span class="self-start inline-flex items-center bg-tertiary-container ink-on-tertiary px-2.5 py-1 rounded-full font-bold text-[11px]">Target ' + esc(g.deadline) + "</span>" +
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
      contribRow(Store.get().profile.name, g.contributions.me, mePct, "var(--primary)") +
      contribRow(Store.get().profile.partner, g.contributions.partner, partnerPct, "var(--tertiary)") +
      "</div>" +

      '<button type="button" data-action="add-saving" data-goal="' + g.id + '" class="btn-primary w-full px-5 py-3.5 text-[14px]">' +
      ms("add_circle", "text-[18px]", false) + "<span>+ Catat Tabungan</span></button>" +
      "</article>" +
      secondary +
      "</div>" +
      bottomNav("patungan") +
      "</main>";
  }

  function contribRow(name, amount, pct, color) {
    return '<div class="flex flex-col gap-1.5">' +
      '<div class="flex items-center justify-between gap-2">' +
      '<div class="flex items-center gap-2">' + avatar(28) + '<span class="font-bold text-[12px] ink">' + esc(name) + "</span></div>" +
      '<span class="font-bold text-[12px] ink tabular-nums">' + rupiah(amount) + "</span></div>" +
      '<div class="w-full h-2 rounded-full bg-muted-3 overflow-hidden"><div class="h-full rounded-full" style="width:' + Math.max(pct, 4) + "%;background:" + color + '"></div></div></div>';
  }

  /* ======================================================================
     SCREEN: couple space / kita
     ====================================================================== */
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
        '<div class="flex flex-col gap-1 min-w-0"><h3 class="font-title font-bold text-[15px] ink truncate">' + esc(d.label) + (d.days ? " • " + d.days + " hari lagi" : "") + "</h3>" +
        '<p class="text-[12px] ink-muted">' + esc(d.date || "") + (item ? " • " + esc(item.title) : "") + "</p></div></div>" +
        '<button type="button" data-action="del-date" data-id="' + esc(d.id) + '" aria-label="Hapus tanggal" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink-muted border border-line shrink-0">' + ms("delete", "text-[18px]", false) + "</button></div>";
    }).join("");

    var g = s.goals[0];
    var gPct = g ? Store.goalPct(g) : 0;
    var nextWish = s.items[0];

    return '<main class="screen relative min-h-screen w-full overflow-x-hidden pb-28 screen-enter" ' + bgStyle() + ">" +
      '<div class="aurora -top-14 -right-14 w-60 h-60 bg-aurora-blush opacity-40"></div>' +
      '<div class="aurora top-44 -left-14 w-56 h-56 bg-aurora-peach opacity-40"></div>' +

      '<header class="relative z-10 px-5 pt-5 pb-4">' +
      '<h1 class="font-display font-bold text-[30px] leading-[36px] ink">Ruang Berdua</h1>' +
      '<p class="text-[14px] ink-muted mt-1">Momen spesial, pengingat &amp; pengaturan</p>' +
      "</header>" +

      '<div class="relative z-10 px-5 flex flex-col gap-4">' +
      syncBanner() +
      '<article class="surface card-paper p-5 shadow-sm flex flex-col gap-4">' +
      '<div class="flex items-center justify-between gap-3">' +
      '<div class="flex items-center gap-3">' + pairAvatars() +
      '<div class="flex flex-col gap-1"><h2 class="font-headline font-semibold text-[21px] leading-[27px] ink">' + esc(p.name) + " &amp; " + esc(p.partner) + "</h2>" +
      '<span class="inline-flex items-center gap-1 ink-success font-bold text-[12px]">' + ms("link", "text-[13px]", true) + "<span>Connected • " + days + " hari</span></span></div></div>" +
      '<button type="button" data-action="edit-profile" aria-label="Edit profil" class="inline-flex items-center justify-center w-10 h-10 rounded-full surface-muted ink border border-line">' + ms("edit", "text-[18px]", false) + "</button>" +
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
      '<button type="button" data-action="open-invite" class="btn-ghost px-3 py-2 text-[12px]">' + ms("qr_code_2", "text-[15px]", false) + "<span>Kode &amp; QR</span></button></div>" +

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
    var chips = ['kuliner', 'liburan', 'barang', 'kado'].map(function (k, i) {
      var on = i === 0;
      return '<button type="button" data-cat="' + k + '" class="px-3.5 py-2 rounded-full font-bold text-[12px] transition-colors ' +
        (on ? "bg-primary ink-on-primary" : "surface-muted ink-muted border border-line") + '">' + catLabel(k) + "</button>";
    }).join("");

    return '<main class="screen relative min-h-screen w-full overflow-x-hidden flex flex-col pb-6 screen-enter" ' + bgStyle() + ">" +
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

      '<div class="flex flex-col gap-1.5">' +
      '<label class="font-bold text-[11px] ink-muted uppercase tracking-wider" for="add-price">Estimasi Harga</label>' +
      '<div class="relative flex items-center">' +
      '<span class="absolute left-3 text-[13px] font-bold ink-muted">Rp</span>' +
      '<input id="add-price" type="text" inputmode="numeric" value="" placeholder="100000" class="ifield pl-9 font-title font-bold text-[15px] tabular-nums px-3 py-2.5"></div></div>' +
      "</article></section>" +

      "</div>" +

      '<footer class="fixed left-0 right-0 bottom-0 z-20 px-5 pt-3 pb-4" style="background:linear-gradient(to top, var(--app-bg) 70%, transparent)">' +
      '<button type="button" data-action="save-item" class="btn-primary w-full px-5 py-4 text-[14px] shadow-md">' +
      ms("bookmark_add", "text-[18px]", false) + "<span>Simpan ke Wishlist Berdua</span></button>" +
      "</footer></main>";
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
      '<p class="text-[14px] ink-muted">Scan QR code ini atau bagikan kode pairing supaya wishlist &amp; patungan kalian langsung terhubung.</p>' +
      "</div>" +

      '<div class="surface card-paper p-4 flex flex-col items-center gap-3 shadow-sm">' +
      '<div class="p-3 rounded-xl bg-muted border border-line">' + qrSvg() + "</div>" +
      '<div class="w-full flex items-center justify-between gap-2 bg-muted border border-line rounded-xl px-3 py-2">' +
      '<div class="flex flex-col"><span class="font-bold text-[12px] ink-muted uppercase tracking-wider">Kode Pairing</span>' +
      '<span class="font-title font-bold text-[18px] ink tracking-widest tabular-nums">' + esc(p.pairingCode) + "</span></div>" +
      '<button type="button" data-action="copy-code" class="inline-flex items-center gap-1 bg-secondary-container ink-on-secondary px-3 py-2 rounded-full font-bold text-[12px]">' +
      ms("content_copy", "text-[13px]", false) + '<span id="copy-code-label">Salin Kode</span></button></div>' +
      "</div>" +

      '<div class="flex flex-col gap-2">' +
      '<button type="button" data-action="share-invite" class="btn-primary w-full px-5 py-3 text-[14px]">' + ms("share", "text-[18px]", false) + "<span>Bagikan Link Undangan</span></button>" +
      '<button type="button" data-action="pull-invite" class="btn-ghost w-full px-5 py-3 text-[14px]">' + ms("qr_code_scanner", "text-[18px]", false) + "<span>Scan QR Partner &amp; Ambil Data</span></button>" +
      "</div></section></div>";
  }

  function qrSvg() {
    return '<svg class="w-40 h-40 ink" viewBox="0 0 120 120" fill="currentColor" aria-label="QR Code Pairing">' +
      '<path d="M10 10h32v32H10V10zm6 6v20h20V16H16zm4 4h12v12H20V20z"></path>' +
      '<path d="M78 10h32v32H78V10zm6 6v20h20V16H84zm4 4h12v12H88V20z"></path>' +
      '<path d="M10 78h32v32H10V78zm6 6v20h20V84H16zm4 4h12v12H20V88z"></path>' +
      '<rect x="50" y="10" width="6" height="6"></rect><rect x="62" y="10" width="6" height="6"></rect>' +
      '<rect x="50" y="22" width="12" height="6"></rect><rect x="50" y="34" width="6" height="6"></rect>' +
      '<rect x="62" y="34" width="8" height="8"></rect>' +
      '<rect x="10" y="50" width="6" height="6"></rect><rect x="22" y="50" width="12" height="6"></rect>' +
      '<rect x="40" y="50" width="6" height="12"></rect><rect x="54" y="52" width="12" height="12" rx="2"></rect>' +
      '<rect x="74" y="50" width="8" height="6"></rect><rect x="90" y="50" width="12" height="6"></rect>' +
      '<rect x="10" y="64" width="12" height="6"></rect><rect x="28" y="62" width="6" height="8"></rect>' +
      '<rect x="72" y="64" width="6" height="6"></rect><rect x="86" y="64" width="10" height="6"></rect>' +
      '<rect x="102" y="62" width="8" height="8"></rect>' +
      '<rect x="50" y="74" width="6" height="12"></rect><rect x="62" y="74" width="10" height="6"></rect>' +
      '<rect x="78" y="78" width="8" height="8"></rect><rect x="94" y="78" width="16" height="6"></rect>' +
      '<rect x="50" y="92" width="12" height="6"></rect><rect x="68" y="92" width="6" height="18"></rect>' +
      '<rect x="80" y="94" width="12" height="6"></rect><rect x="98" y="92" width="12" height="12"></rect>' +
      '<rect x="50" y="104" width="8" height="6"></rect><rect x="80" y="104" width="10" height="6"></rect>' +
      "</svg>";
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
    return '<main class="screen relative min-h-screen w-full overflow-x-hidden flex flex-col justify-center px-5 py-10 screen-enter">' +
      '<div class="aurora -top-14 -right-14 w-60 h-60 bg-aurora-blush opacity-40"></div>' +
      '<div class="aurora bottom-0 -left-14 w-56 h-56 bg-aurora-peach opacity-40"></div>' +
      '<div class="relative z-10 flex flex-col items-center text-center gap-3 mb-7">' +
      '<img src="assets/icon-192.png" alt="Withlis" class="w-20 h-20 rounded-3xl shadow-md">' +
      '<h1 class="font-display font-bold text-[30px] leading-[36px] ink">Withlis</h1>' +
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
      '<label class="flex flex-col gap-1.5"><span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Harga (Rp)</span>' +
      '<input id="m-price" type="text" inputmode="numeric" placeholder="100000" class="ifield tabular-nums px-3 py-2.5"></label>' +
      '<label class="flex flex-col gap-1.5"><span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Link</span>' +
      '<input id="m-url" type="url" placeholder="https://vt.tiktok.com/..." class="ifield px-3 py-2.5"></label>' +
      '<button type="button" data-action="save-item-modal" class="btn-primary w-full px-5 py-3 text-[14px]">' + ms("bookmark_add", "text-[18px]", false) + "<span>Simpan ke Wishlist</span></button>" +
      "</section></div>";
  }

  /* ======================================================================
     MODAL: edit profil (nama + foto/GIF)
     ====================================================================== */
  function profileModal() {
    var p = Store.get().profile;
    var locked = !!(Store.accountLocked && Store.accountLocked());
    function picker(key, label, current) {
      var head = '<div class="w-14 h-14 rounded-full bg-secondary-container ink-on-secondary overflow-hidden shrink-0 flex items-center justify-center font-title font-bold text-[20px]">' +
        (current ? '<img src="' + esc(current) + '" alt="" class="w-full h-full object-cover">' : esc((key === "photo" ? p.name : p.partner).slice(0, 1))) + "</div>";
      if (locked && key === "photo") {
        return '<div class="flex items-center gap-3 surface card-paper p-3">' + head +
          '<div class="flex flex-col gap-1 min-w-0 flex-1"><span class="font-bold text-[12px] ink">' + label + "</span>" +
          '<span class="inline-flex items-center gap-1 text-[11px] ink-muted">' + ms("lock", "text-[13px]", false) + "<span>Ikut akun Google — tidak bisa diubah</span></span></div></div>";
      }
      return '<div class="flex items-center gap-3 surface card-paper p-3">' + head +
        '<div class="flex flex-col gap-2 min-w-0 flex-1"><span class="font-bold text-[12px] ink">' + label + "</span>" +
        '<div class="flex gap-2">' +
        '<label class="btn-primary px-3 py-2 text-[12px] cursor-pointer">' + ms("photo_camera", "text-[15px]", false) + "<span>Pilih Foto/GIF</span>" +
        '<input type="file" accept="image/*" data-photo="' + key + '" class="hidden"></label>' +
        (current ? '<button type="button" data-action="clear-photo" data-photo="' + key + '" class="btn-ghost px-3 py-2 text-[12px]">Hapus</button>' : "") +
        "</div></div></div>";
    }
    var nameField = locked
      ? '<div class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Nama kamu</span>' +
        '<div class="flex items-center gap-2 ifield opacity-70">' + ms("lock", "text-[15px] ink-muted", false) +
        '<span class="text-[13px] ink truncate">' + esc(p.name) + "</span></div>" +
        '<span class="text-[11px] ink-muted">Nama mengikuti akun Google kamu.</span></div>'
      : '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Nama kamu</span>' +
        '<input id="pf-name" type="text" value="' + esc(p.name) + '" class="ifield"></label>';
    return '<div class="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true">' +
      '<div class="absolute inset-0" style="background:var(--scrim)" data-action="close-modal"></div>' +
      '<section class="relative z-20 w-full max-h-[92vh] overflow-y-auto no-scrollbar surface rounded-t-3xl border-t border-line px-5 pt-3 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
      '<div class="flex items-center justify-between">' +
      '<div class="w-10"></div><div class="w-12 h-1.5 rounded-full bg-muted-3"></div>' +
      '<button type="button" data-action="close-modal" aria-label="Tutup" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink border border-line">' + ms("close", "text-[18px]", false) + "</button></div>" +
      '<div class="flex flex-col gap-1"><h1 class="font-headline font-semibold text-[24px] leading-[30px] ink">Edit Profil</h1>' +
      '<p class="text-[14px] ink-muted">' + (locked
        ? "Nama dan foto kamu ikut akun Google (terkunci). Nama dan foto pasangan bisa kamu atur sendiri di HP ini."
        : "Nama dan foto profil kalian (foto biasa atau GIF).") + "</p></div>" +
      nameField +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Nama pasangan</span>' +
      '<input id="pf-partner" type="text" value="' + esc(p.partner) + '" class="ifield"></label>' +
      picker("photo", "Foto profil kamu", p.photo || "") +
      picker("partnerPhoto", "Foto profil pasangan", p.partnerPhoto || "") +
      '<p class="text-[11px] ink-muted leading-relaxed">' + ms("smartphone", "text-[13px]", false) + " Nama &amp; foto pasangan disimpan di HP ini saja — tidak ikut pindah ke HP pasangan.</p>" +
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

  function syncModal() {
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
      '<p class="text-[14px] ink-muted">Wishlist &amp; tabungan tersimpan di database online. Dua HP pakai <b>kode space yang sama</b> → datanya sama.</p></div>' +

      '<div class="surface card-paper p-4 flex flex-col gap-3">' +
      '<div class="flex items-center justify-between gap-3">' +
      '<div class="flex flex-col"><span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Kode Space kamu</span>' +
      '<span class="font-title font-bold text-[22px] ink tracking-widest tabular-nums">' + esc(code) + '</span></div>' +
      '<button type="button" data-action="share-code" class="btn-ghost px-3 py-2 text-[12px]">' + ms("share", "text-[16px]", false) + "<span>Bagikan</span></button></div>" +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Pakai kode pasangan</span>' +
      '<div class="flex gap-2"><input id="sync-code" type="text" placeholder="mis. KITA-123" class="ifield font-title font-bold tracking-widest uppercase">' +
      '<button type="button" data-action="join-code" class="btn-primary px-4 py-2 text-[13px] shrink-0">Gabung</button></div></label></div>' +

      (rows ? '<div class="flex flex-col gap-2"><span class="font-bold text-[11px] ink-muted uppercase tracking-wider">Kode yang pernah aktif di HP ini</span>' + rows + '</div>' : '') +

      '<div class="flex items-center gap-2 surface card-paper px-4 py-3">' + ms("cloud_done", "text-[18px] ink-success", true) +
      '<span class="text-[12px] ink-muted">Database Supabase sudah tersambung otomatis. ID device: ' + deviceId() + '</span></div>' +

      '<div class="grid grid-cols-2 gap-2">' +
      '<button type="button" data-action="pull-invite" class="btn-ghost px-4 py-3 text-[13px]">' + ms("download", "text-[16px]", false) + "<span>Tarik Data</span></button>" +
      '<button type="button" data-action="push-now" class="btn-ghost px-4 py-3 text-[13px]">' + ms("cloud_upload", "text-[16px]", false) + "<span>Kirim Data</span></button>" +
      "</div>" +
      "</section></div>";
  }

  window.Screens = {
    home: home,
    itemDetail: itemDetail,
    patungan: patungan,
    kita: kita,
    loginScreen: loginScreen,
    tambah: tambah,
    inviteModal: inviteModal,
    addModal: addModal,
    profileModal: profileModal,
    dateModal: dateModal,
    waitlistModal: waitlistModal,
    syncModal: syncModal,
    savingModal: savingModal,
    rupiah: rupiah,
    catLabel: catLabel
  };
})();
