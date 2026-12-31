/* ==========================================================================
   screens.js — Withlis screen templates (Duaan design system)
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

  var SOURCE_ICON = { tiktok: "smart_display", instagram: "movie", reels: "movie", maps: "location_on", shopee: "shopping_bag", link: "link" };
  var SOURCE_LABEL = { tiktok: "TikTok", instagram: "Instagram", reels: "Reels", maps: "Maps", shopee: "Shopee", link: "Link" };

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
    return '<div class="rounded-full bg-secondary-container ink-on-secondary overflow-hidden shrink-0 flex items-center justify-center font-title font-bold" ' +
      'style="width:' + s + 'px;height:' + s + 'px;font-size:' + Math.round(s * 0.32) + 'px">' +
      esc(p.name.slice(0, 1)) + "</div>";
  }

  function pairAvatars(cls) {
    var p = Store.get().profile;
    return '<div class="flex items-center ' + (cls || "") + '">' +
      '<div class="rounded-full bg-secondary-container ink-on-secondary overflow-hidden flex items-center justify-center font-title font-bold wizard-avatar" ' +
      'style="width:40px;height:40px;font-size:13px">' + esc(p.name.slice(0, 1)) + "</div>" +
      '<div class="w-6 h-6 -mx-2 z-10 rounded-full bg-primary ink-on-primary flex items-center justify-center">' + ms("favorite", "text-[12px]", true) + "</div>" +
      '<div class="rounded-full bg-secondary-container ink-on-secondary overflow-hidden flex items-center justify-center font-title font-bold" ' +
      'style="width:40px;height:40px;font-size:13px">' + esc(p.partner.slice(0, 1)) + "</div>" +
      "</div>";
  }

  /* ---------- helpers ---------- */

  function statusPill(it) {
    if (it.surprise || it.status === "surprise") {
      return '<span class="self-start inline-flex items-center gap-1 bg-secondary-container ink-on-secondary px-2 py-1 rounded-full font-bold text-[12px]">' +
        ms("lock", "text-[13px]", true) + '<span>Surprise Mode</span></span>';
    }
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
    if (it.image) {
      return '<img src="' + esc(it.image) + '" alt="' + esc(it.title) + '" loading="lazy" class="w-full ' + h + ' object-cover" onerror="this.style.display=\'none\'">';
    }
    return '<div class="w-full ' + h + ' bg-muted flex items-center justify-center ink-muted">' + ms("image", "text-[32px]", false) + "</div>";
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
      return '<a href="#/item/' + it.id + '" class="wish-card block surface card-paper p-2 shadow-sm flex flex-col gap-2 active:scale-[.98] transition-transform" data-category="' + it.category + '">' +
        '<div class="relative rounded-xl overflow-hidden bg-muted">' +
        itemImage(it, "h-40") +
        '<span class="absolute top-2 left-2 inline-flex items-center gap-1 bg-inverse ink-on-inverse px-2 py-1 rounded-full font-bold text-[12px]">' +
        ms(ico, "text-[13px]", false) + "<span>" + src + "</span></span>" +
        "</div>" +
        '<div class="px-1 pb-1 flex flex-col gap-1">' +
        '<h2 class="font-title font-bold text-[15px] ink leading-snug">' + esc(it.title) + "</h2>" +
        '<p class="text-[12px] ink-muted tabular-nums">' + rupiah(it.price) + "</p>" +
        statusPill(it) +
        "</div></a>";
    }

    return '<main class="screen relative min-h-screen w-full max-w-[390px] mx-auto overflow-x-hidden pb-28 screen-enter" ' + bgStyle() + ">" +
      '<div class="aurora -top-12 -left-12 w-56 h-56 bg-aurora-blush opacity-60"></div>' +
      '<div class="aurora top-24 -right-12 w-52 h-52 bg-aurora-peach opacity-70"></div>' +

      '<header class="relative z-10 px-4 pt-4 pb-3 flex items-center justify-between gap-2">' +
      '<div class="flex items-center gap-2 min-w-0">' + pairAvatars() +
      '<div class="flex flex-col min-w-0"><span class="font-title font-bold text-[15px] ink leading-tight truncate">' + esc(p.name) + " &amp; " + esc(p.partner) + "</span>" +
      '<span class="text-[12px] ink-muted">' + wish + " Wishlist • " + done + " Terwujud</span></div></div>" +
      '<button id="btn-invite" type="button" class="shrink-0 inline-flex items-center gap-1 bg-secondary-container ink-on-secondary px-3 py-2 rounded-full font-bold text-[12px] active:scale-95 transition-transform">' +
      ms("qr_code_2", "text-[15px]", false) + "<span>Invite / QR</span></button>" +
      "</header>" +

      '<section class="relative z-10 px-4 pt-1 pb-3">' +
      '<h1 class="font-display font-bold text-[28px] leading-[34px] tracking-[-0.4px] ink">Bucket List Berdua</h1>' +
      '<p class="text-[14px] ink-muted mt-1">Semua link TikTok, Reels &amp; tempat kopi incaran kita minggu ini.</p>' +
      "</section>" +

      '<nav aria-label="Kategori Wishlist" class="relative z-10 pl-4 pb-4">' +
      '<div class="flex items-center gap-2 overflow-x-auto no-scrollbar pr-4" id="category-chips">' +
      CATS.map(function (c) {
        var active = c.key === "all";
        return '<button data-cat="' + c.key + '" aria-pressed="' + active + '" type="button" class="shrink-0 px-4 py-2 rounded-full font-bold text-[12px] transition-colors ' +
          (active ? "bg-primary ink-on-primary" : "surface ink border border-line") + '">' + esc(c.label) + "</button>";
      }).join("") +
      "</div></nav>" +

      '<main class="relative z-10 px-4 grid grid-cols-2 gap-3 items-start">' +
      '<div class="flex flex-col gap-3">' + cols[0].map(card).join("") + "</div>" +
      '<div class="flex flex-col gap-3">' + cols[1].map(card).join("") + "</div>" +
      "</main>" +
      bottomNav("home") +
      "</main>";
  }

  /* ======================================================================
     SCREEN: item detail
     ====================================================================== */
  function itemDetail(id) {
    var it = Store.getItem(id);
    if (!it) return '<div class="p-8 text-center ink-muted">Wishlist nggak ditemukan.</div>';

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

    return '<main class="screen relative min-h-screen w-full max-w-[390px] mx-auto overflow-x-hidden pb-28 screen-enter" ' + bgStyle() + ">" +
      '<header class="px-4 pt-4 pb-3 flex items-center justify-between gap-3">' +
      '<a href="#/home" aria-label="Kembali" class="inline-flex items-center justify-center w-10 h-10 rounded-full surface-muted ink border border-line">' + ms("arrow_back", "text-[20px]", false) + "</a>" +
      '<span class="font-bold text-[12px] ink-muted uppercase tracking-wider">' + esc(catLabel(it.category)) + "</span>" +
      '<button type="button" data-action="more" aria-label="Opsi lainnya" class="inline-flex items-center justify-center w-10 h-10 rounded-full surface-muted ink border border-line">' + ms("more_horiz", "text-[20px]", false) + "</button>" +
      "</header>" +

      '<div class="px-4 flex flex-col gap-4">' +
      '<section class="relative rounded-3xl overflow-hidden bg-inverse shadow-md">' +
      itemImage(it, "h-80") +
      '<div class="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/60 to-transparent"></div>' +
      '<div class="absolute top-3 left-3 inline-flex items-center gap-1 bg-black/70 ink-on-inverse px-3 py-1 rounded-full font-bold text-[12px]">' +
      ms(SOURCE_ICON[it.source] || "link", "text-[13px]", false) + "<span>" + (SOURCE_LABEL[it.source] || "Link") + " Reel</span></div>" +
      "</section>" +

      '<section class="flex flex-col gap-2">' +
      '<div class="flex items-center justify-between gap-2">' +
      '<span class="font-bold text-[12px] ink-muted">' + esc(srcLabel) + "</span>" +
      (it.priority === "high"
        ? '<span class="inline-flex items-center gap-1 bg-primary-container ink-on-primary-container px-3 py-1 rounded-full font-bold text-[12px]">' + ms("local_fire_department", "text-[13px]", true) + "<span>High Priority</span></span>"
        : "") +
      "</div>" +
      '<h1 class="font-headline font-semibold text-[24px] leading-[30px] ink">' + esc(it.title) + "</h1>" +
      '<p class="font-title font-bold text-[18px] ink-primary tabular-nums">' + rupiah(it.price) +
      ' <span class="text-[12px] font-normal ink-muted">/ berdua</span></p>' +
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

      '<section class="grid grid-cols-2 gap-2">' +
      '<button type="button" data-action="surprise" class="btn-ghost px-3 py-3 text-[12px]">' + ms("lock", "text-[16px]", false) + "<span>Surprise Reserve</span></button>" +
      '<button type="button" data-action="bought" class="btn-ghost px-3 py-3 text-[12px]">' +
      ms(it.status === "dibeli" ? "check_circle" : "check_circle", "text-[16px] ink-success", it.status === "dibeli") +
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
    var pct = g ? Store.goalPct(g) : 0;
    var circ = 2 * Math.PI * 40;
    var offset = circ * (1 - pct / 100);

    var goalsList = s.goals.map(function (gg, i) {
      var other = i === 0 ? null : gg;
      if (other) return "";
      return "";
    }).join("");

    var secondary = s.goals.slice(1).map(function (gg) {
      var gp = Store.goalPct(gg);
      var item = Store.getItem(gg.itemId);
      return '<article class="surface card-paper p-4 flex flex-col gap-3">' +
        '<div class="flex items-center justify-between gap-3">' +
        '<div class="flex items-center gap-2 min-w-0">' + (item ? avatar(40) : "") +
        '<div class="flex flex-col gap-1 min-w-0"><h3 class="font-title font-bold text-[15px] ink truncate">' + esc(gg.title) + "</h3>" +
        '<span class="text-[12px] ink-muted tabular-nums">' + rupiah(gg.saved) + " / " + rupiah(gg.target) + "</span></div></div>" +
        '<span class="font-bold text-[12px] ink-tertiary tabular-nums shrink-0">' + gp + "%</span></div>" +
        '<div class="w-full h-2.5 rounded-full bg-muted-3 overflow-hidden"><div class="h-full rounded-full bg-tertiary" style="width:' + gp + '%"></div></div>' +
        '<button type="button" data-action="add-saving" data-goal="' + gg.id + '" class="btn-primary w-full px-4 py-3 text-[13px]">' + ms("add_circle", "text-[17px]", false) + "<span>+ Catat Tabungan</span></button>" +
        "</article>";
    }).join("");

    if (!g) {
      return '<main class="screen relative min-h-screen w-full max-w-[390px] mx-auto pb-28 screen-enter" ' + bgStyle() + ">" +
        '<header class="px-4 pt-5 pb-3"><h1 class="font-display font-bold text-[28px] ink">Patungan Berdua</h1></header>' +
        '<p class="px-4 ink-muted text-[14px]">Belum ada target patungan.</p>' + bottomNav("patungan") + "</main>";
    }

    var mePct = g.saved ? Math.round((g.contributions.me / g.saved) * 100) : 0;
    var partnerPct = g.saved ? Math.round((g.contributions.partner / g.saved) * 100) : 0;

    return '<main class="screen relative min-h-screen w-full max-w-[390px] mx-auto overflow-x-hidden pb-28 screen-enter" ' + bgStyle() + ">" +
      '<header class="relative z-10 px-4 pt-4 pb-3">' +
      '<h1 class="font-display font-bold text-[28px] leading-[34px] ink">Patungan Berdua</h1>' +
      '<p class="text-[14px] ink-muted">Nabung bareng buat wishlist impian</p>' +
      "</header>" +

      '<div class="px-4 flex flex-col gap-4">' +
      '<article class="surface-muted card-paper p-4 shadow-sm flex flex-col gap-4">' +
      '<div class="flex items-center gap-3">' +
      '<div class="w-16 h-16 rounded-xl bg-muted flex items-center justify-center ink-muted shrink-0">' + ms("savings", "text-[26px]", false) + "</div>" +
      '<div class="flex flex-col gap-1">' +
      '<span class="self-start inline-flex items-center bg-tertiary-container ink-on-tertiary px-2 py-1 rounded-full font-bold text-[12px]">Target ' + esc(g.deadline) + "</span>" +
      '<h2 class="font-headline font-semibold text-[20px] leading-[26px] ink">' + esc(g.title) + "</h2>" +
      "</div></div>" +

      '<div class="flex items-center gap-4 surface rounded-xl p-3">' +
      '<div class="relative w-24 h-24 shrink-0 flex items-center justify-center">' +
      '<svg class="w-24 h-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="40" fill="none" stroke="var(--muted-bg-3)" stroke-width="10"></circle>' +
      '<circle cx="50" cy="50" r="40" fill="none" stroke="var(--tertiary)" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '"></circle>' +
      "</svg>" +
      '<span class="absolute font-title font-bold text-[18px] ink tabular-nums">' + pct + "%</span></div>" +
      '<div class="flex flex-col gap-1">' +
      '<span class="font-bold text-[12px] ink-muted uppercase tracking-wider">Terkumpul</span>' +
      '<span class="font-headline font-semibold text-[20px] leading-[26px] ink tabular-nums">' + rupiah(g.saved) + "</span>" +
      '<span class="text-[12px] ink-muted tabular-nums">dari target ' + rupiah(g.target) + "</span>" +
      "</div></div>" +

      '<div class="flex flex-col gap-3">' +
      '<span class="font-bold text-[12px] ink">Kontribusi Masing-masing</span>' +
      contribRow(Store.get().profile.name, g.contributions.me, mePct, "var(--primary)") +
      contribRow(Store.get().profile.partner, g.contributions.partner, partnerPct, "var(--tertiary)") +
      "</div>" +

      '<button type="button" data-action="add-saving" data-goal="' + g.id + '" class="btn-primary w-full px-5 py-3 text-[14px]">' +
      ms("add_circle", "text-[18px]", false) + "<span>+ Catat Tabungan</span></button>" +
      "</article>" +
      secondary +
      "</div>" +
      bottomNav("patungan") +
      "</main>";
  }

  function contribRow(name, amount, pct, color) {
    return '<div class="flex flex-col gap-1">' +
      '<div class="flex items-center justify-between gap-2">' +
      '<div class="flex items-center gap-2">' + avatar(28) + '<span class="font-bold text-[12px] ink">' + esc(name) + "</span></div>" +
      '<span class="font-bold text-[12px] ink tabular-nums">' + rupiah(amount) + "</span></div>" +
      '<div class="w-full h-2.5 rounded-full bg-muted-3 overflow-hidden"><div class="h-full rounded-full" style="width:' + Math.max(pct, 4) + "%;background:" + color + '"></div></div></div>';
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
    var days = Math.max(1, Math.round((Date.now() - since.getTime()) / 86400000));

    var dateRows = s.dates.map(function (d) {
      var item = Store.getItem(d.itemId);
      var nm = item ? item.title : "—";
      return '<a href="#/item/' + d.itemId + '" class="surface card-paper p-3 flex items-center justify-between gap-3">' +
        '<div class="flex items-center gap-3">' +
        '<div class="w-12 h-12 shrink-0 rounded-xl bg-secondary-container ink-on-secondary flex flex-col items-center justify-center">' +
        '<span class="font-bold text-[10px] uppercase tracking-wider">' + esc(d.month) + "</span>" +
        '<span class="font-title font-bold text-[15px] leading-none tabular-nums">' + esc(d.day) + "</span></div>" +
        '<div class="flex flex-col gap-1"><h3 class="font-title font-bold text-[15px] ink">' + esc(d.label) + (d.days ? " in " + d.days + " days" : "") + "</h3>" +
        '<p class="text-[12px] ink-muted">Top wish: ' + esc(nm) + "</p></div></div>" +
        '<div class="w-11 h-11 rounded-xl bg-muted flex items-center justify-center ink-muted shrink-0">' + ms("image", "text-[18px]", false) + "</div></a>";
    }).join("");

    var g = s.goals[0];
    var pct = g ? Store.goalPct(g) : 0;
    var circ = 2 * Math.PI * 40;
    var offset = circ * (1 - pct / 100);

    var goalsList = s.goals.map(function (gg, i) {
      var other = i === 0 ? null : gg;
      if (other) return "";
      return "";
    }).join("");

    var secondary = s.goals.slice(1).map(function (gg) {
      var gp = Store.goalPct(gg);
      var item = Store.getItem(gg.itemId);
      return '<article class="surface card-paper p-4 flex flex-col gap-3">' +
        '<div class="flex items-center justify-between gap-3">' +
        '<div class="flex items-center gap-2 min-w-0">' + (item ? avatar(40) : "") +
        '<div class="flex flex-col gap-1 min-w-0"><h3 class="font-title font-bold text-[15px] ink truncate">' + esc(gg.title) + "</h3>" +
        '<span class="text-[12px] ink-muted tabular-nums">' + rupiah(gg.saved) + " / " + rupiah(gg.target) + "</span></div></div>" +
        '<span class="font-bold text-[12px] ink-tertiary tabular-nums shrink-0">' + gp + "%</span></div>" +
        '<div class="w-full h-2.5 rounded-full bg-muted-3 overflow-hidden"><div class="h-full rounded-full bg-tertiary" style="width:' + gp + '%"></div></div>' +
        '<button type="button" data-action="add-saving" data-goal="' + gg.id + '" class="btn-primary w-full px-4 py-3 text-[13px]">' + ms("add_circle", "text-[17px]", false) + "<span>+ Catat Tabungan</span></button>" +
        "</article>";
    }).join("");

    if (!g) {
      return '<main class="screen relative min-h-screen w-full max-w-[390px] mx-auto pb-28 screen-enter" ' + bgStyle() + ">" +
        '<header class="px-4 pt-5 pb-3"><h1 class="font-display font-bold text-[28px] ink">Patungan Berdua</h1></header>' +
        '<p class="px-4 ink-muted text-[14px]">Belum ada target patungan.</p>' + bottomNav("patungan") + "</main>";
    }

    var mePct = g.saved ? Math.round((g.contributions.me / g.saved) * 100) : 0;
    var partnerPct = g.saved ? Math.round((g.contributions.partner / g.saved) * 100) : 0;

    return '<main class="screen relative min-h-screen w-full max-w-[390px] mx-auto overflow-x-hidden pb-28 screen-enter" ' + bgStyle() + ">" +
      '<header class="relative z-10 px-4 pt-4 pb-3">' +
      '<h1 class="font-display font-bold text-[28px] leading-[34px] ink">Patungan Berdua</h1>' +
      '<p class="text-[14px] ink-muted">Nabung bareng buat wishlist impian</p>' +
      "</header>" +

      '<div class="px-4 flex flex-col gap-4">' +
      '<article class="surface-muted card-paper p-4 shadow-sm flex flex-col gap-4">' +
      '<div class="flex items-center gap-3">' +
      '<div class="w-16 h-16 rounded-xl bg-muted flex items-center justify-center ink-muted shrink-0">' + ms("savings", "text-[26px]", false) + "</div>" +
      '<div class="flex flex-col gap-1">' +
      '<span class="self-start inline-flex items-center bg-tertiary-container ink-on-tertiary px-2 py-1 rounded-full font-bold text-[12px]">Target ' + esc(g.deadline) + "</span>" +
      '<h2 class="font-headline font-semibold text-[20px] leading-[26px] ink">' + esc(g.title) + "</h2>" +
      "</div></div>" +

      '<div class="flex items-center gap-4 surface rounded-xl p-3">' +
      '<div class="relative w-24 h-24 shrink-0 flex items-center justify-center">' +
      '<svg class="w-24 h-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="40" fill="none" stroke="var(--muted-bg-3)" stroke-width="10"></circle>' +
      '<circle cx="50" cy="50" r="40" fill="none" stroke="var(--tertiary)" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '"></circle>' +
      "</svg>" +
      '<span class="absolute font-title font-bold text-[18px] ink tabular-nums">' + pct + "%</span></div>" +
      '<div class="flex flex-col gap-1">' +
      '<span class="font-bold text-[12px] ink-muted uppercase tracking-wider">Terkumpul</span>' +
      '<span class="font-headline font-semibold text-[20px] leading-[26px] ink tabular-nums">' + rupiah(g.saved) + "</span>" +
      '<span class="text-[12px] ink-muted tabular-nums">dari target ' + rupiah(g.target) + "</span>" +
      "</div></div>" +

      '<div class="flex flex-col gap-3">' +
      '<span class="font-bold text-[12px] ink">Kontribusi Masing-masing</span>' +
      contribRow(Store.get().profile.name, g.contributions.me, mePct, "var(--primary)") +
      contribRow(Store.get().profile.partner, g.contributions.partner, partnerPct, "var(--tertiary)") +
      "</div>" +

      '<button type="button" data-action="add-saving" data-goal="' + g.id + '" class="btn-primary w-full px-5 py-3 text-[14px]">' +
      ms("add_circle", "text-[18px]", false) + "<span>+ Catat Tabungan</span></button>" +
      "</article>" +
      secondary +
      "</div>" +
      bottomNav("patungan") +
      "</main>";
  }

  function contribRow(name, amount, pct, color) {
    return '<div class="flex flex-col gap-1">' +
      '<div class="flex items-center justify-between gap-2">' +
      '<div class="flex items-center gap-2">' + avatar(28) + '<span class="font-bold text-[12px] ink">' + esc(name) + "</span></div>" +
      '<span class="font-bold text-[12px] ink tabular-nums">' + rupiah(amount) + "</span></div>" +
      '<div class="w-full h-2.5 rounded-full bg-muted-3 overflow-hidden"><div class="h-full rounded-full" style="width:' + Math.max(pct, 4) + "%;background:" + color + '"></div></div></div>';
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
    var days = Math.max(1, Math.round((Date.now() - since.getTime()) / 86400000));

    var dateRows = s.dates.map(function (d) {
      var item = Store.getItem(d.itemId);
      return '<a href="#/item/' + d.itemId + '" class="surface card-paper p-3 flex items-center justify-between gap-3">' +
        '<div class="flex items-center gap-3">' +
        '<div class="w-12 h-12 shrink-0 rounded-xl bg-secondary-container ink-on-secondary flex flex-col items-center justify-center">' +
        '<span class="font-bold text-[10px] uppercase tracking-wider">' + esc(d.month) + "</span>" +
        '<span class="font-title font-bold text-[15px] leading-none tabular-nums">' + esc(d.day) + "</span></div>" +
        '<div class="flex flex-col gap-1"><h3 class="font-title font-bold text-[15px] ink">' + esc(d.label) + (d.days ? " in " + d.days + " days" : "") + "</h3>" +
        '<p class="text-[12px] ink-muted">Top wish: ' + esc(item ? item.title : "—") + "</p></div></div>" +
        (item ? avatar(40) : "") + "</a>";
    }).join("");

    var g = s.goals[0];
    var gPct = g ? Store.goalPct(g) : 0;

    return '<main class="screen relative min-h-screen w-full max-w-[390px] mx-auto overflow-x-hidden pb-28 screen-enter" ' + bgStyle() + ">" +
      '<div class="aurora -top-10 -right-10 w-48 h-48 bg-aurora-blush opacity-60"></div>' +
      '<div class="aurora top-40 -left-12 w-48 h-48 bg-aurora-peach opacity-60"></div>' +

      '<header class="relative z-10 px-4 pt-4 pb-3">' +
      '<h1 class="font-display font-bold text-[28px] leading-[34px] ink">Ruang Berdua</h1>' +
      '<p class="text-[14px] ink-muted">Momen spesial, pengingat &amp; pengaturan</p>' +
      "</header>" +

      '<div class="relative z-10 px-4 flex flex-col gap-4">' +
      syncBanner() +
      '<article class="surface card-paper p-4 shadow-sm flex flex-col gap-4">' +
      '<div class="flex items-center justify-between gap-3">' +
      '<div class="flex items-center gap-3">' + pairAvatars() +
      '<div class="flex flex-col gap-1"><h2 class="font-headline font-semibold text-[20px] leading-[26px] ink">' + esc(p.name) + " &amp; " + esc(p.partner) + "</h2>" +
      '<span class="inline-flex items-center gap-1 ink-success font-bold text-[12px]">' + ms("link", "text-[13px]", true) + "<span>Connected • " + days + " hari</span></span></div></div>" +
      "</div>" +
      '<div class="grid grid-cols-2 gap-3 pt-3 border-t border-line">' +
      '<div class="surface-muted rounded-xl p-3 flex flex-col gap-1"><span class="font-bold text-[12px] ink-muted uppercase tracking-wider">Total Wishes</span>' +
      '<span class="font-headline font-semibold text-[24px] ink tabular-nums">' + wish + "</span></div>" +
      '<div class="bg-tertiary-container rounded-xl p-3 flex flex-col gap-1"><span class="font-bold text-[12px] ink-on-tertiary uppercase tracking-wider">Fulfilled Dreams</span>' +
      '<span class="font-headline font-semibold text-[24px] ink-on-tertiary tabular-nums">' + done + "</span></div>" +
      "</div></article>" +

      '<section class="flex flex-col gap-3">' +
      '<h2 class="font-headline font-semibold text-[20px] ink">Tanggal Spesial</h2>' + dateRows + "</section>" +

      '<section class="flex flex-col gap-3">' +
      '<h2 class="font-headline font-semibold text-[20px] ink">Pengaturan &amp; Widget</h2>' +
      '<div class="surface rounded-2xl border border-line overflow-hidden">' +

      '<div class="flex items-center justify-between gap-3 p-4">' +
      '<div class="flex items-center gap-3">' + ms("dark_mode", "text-[20px] ink-muted", false) + '<span class="text-[14px] ink">Dark Mode</span></div>' +
      '<button type="button" role="switch" aria-checked="' + (theme() === "dark") + '" data-action="theme" class="switch">' + "<span></span></button></div>" +

      '<div class="flex items-center justify-between gap-3 p-4 border-t border-line">' +
      '<div class="flex items-center gap-3">' + ms("notifications", "text-[20px] ink-muted", false) + '<span class="text-[14px] ink">Notifications</span></div>' +
      '<button type="button" role="switch" aria-checked="' + (p.notify ? "true" : "false") + '" data-action="notify" class="switch"><span></span></button></div>' +

      '<div class="p-4 border-t border-line flex flex-col gap-3">' +
      '<div class="flex items-center justify-between gap-3">' +
      '<div class="flex items-center gap-3">' + ms("widgets", "text-[20px] ink-muted", false) + '<span class="text-[14px] ink">Home Screen Widget</span></div>' +
      '<span class="font-bold text-[12px] ink-primary">Aktif</span></div>' +
      '<div class="bg-aurora-peach rounded-xl p-3 border border-line flex items-center justify-between gap-3">' +
      '<div class="flex flex-col gap-1 min-w-0"><span class="font-bold text-[12px] ink-on-secondary uppercase tracking-wider">Next Weekend</span>' +
      '<span class="font-title font-bold text-[15px] ink truncate">Hidden Gem Cafe Lembang</span>' +
      '<span class="text-[12px] ink-muted tabular-nums">Patungan Glamping: ' + gPct + "%</span></div>" +
      '<div class="w-14 h-14 rounded-xl bg-muted flex items-center justify-center ink-muted shrink-0">' + ms("image", "text-[22px]", false) + "</div>" +
      "</div></div>" +

      '<div class="p-4 border-t border-line flex items-center justify-between gap-3">' +
      '<span class="text-[12px] ink-muted">Reset data demo</span>' +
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
    return '<main class="screen relative min-h-screen w-full max-w-[390px] mx-auto overflow-x-hidden flex flex-col justify-between pb-6 screen-enter" ' + bgStyle() + ">" +
      '<div class="aurora -top-10 -right-10 w-48 h-48 bg-aurora-peach opacity-70"></div>' +
      '<div class="relative z-10 flex flex-col gap-4">' +
      '<header class="px-4 pt-4 pb-1 flex items-center justify-between gap-3">' +
      '<a href="#/home" aria-label="Kembali" class="inline-flex items-center justify-center w-10 h-10 rounded-full surface-muted ink border border-line">' + ms("arrow_back", "text-[20px]", false) + "</a>" +
      '<h1 class="font-headline font-semibold text-[20px] leading-[26px] ink">Tambah dari Link</h1>' +
      '<div class="w-10"></div></header>' +

      '<section class="px-4 flex flex-col gap-2">' +
      '<div class="flex items-center justify-between gap-2">' +
      '<span class="font-bold text-[12px] ink">Link yang Dibagikan</span>' +
      '<span class="inline-flex items-center gap-1 bg-tertiary-container ink-on-tertiary px-3 py-1 rounded-full font-bold text-[12px]">' + ms("auto_awesome", "text-[12px]", false) + "<span>Auto-Extracted</span></span></div>" +
      '<label class="relative flex items-center">' +
      ms("link", "absolute left-3 text-[18px] ink-primary", false) +
      '<input id="add-url" type="url" value="https://vt.tiktok.com/ZS2k9xLm/" aria-label="Link TikTok, Instagram, atau Google Maps" class="ifield pl-10 pr-10">' +
      ms("check_circle", "absolute right-3 text-[18px] ink-success", true) +
      "</label></section>" +

      '<section class="px-4">' +
      '<article class="surface card-paper p-4 shadow-sm flex flex-col gap-3">' +
      '<div class="relative rounded-xl overflow-hidden bg-muted h-40 flex items-center justify-center">' +
      ms("image", "text-[36px] ink-muted", false) +
      '<span class="absolute top-3 left-3 inline-flex items-center gap-1 bg-inverse ink-on-inverse px-3 py-1 rounded-full font-bold text-[12px]">' +
      ms("smart_display", "text-[13px]", false) + "<span>TikTok • @bandungfoodies</span></span></div>" +

      '<div class="flex flex-col gap-1">' +
      '<span class="font-bold text-[12px] ink-muted uppercase tracking-wider">Judul AI</span>' +
      '<input id="add-title" type="text" value="" placeholder="Hidden Gem Cafe Lembang" aria-label="Judul Wishlist" class="ifield font-headline font-semibold text-[20px] px-3 py-2"></div>' +

      '<div class="flex flex-col gap-1">' +
      '<span class="font-bold text-[12px] ink-muted uppercase tracking-wider">Kategori</span>' +
      '<div class="flex flex-wrap gap-2" id="add-cats">' +
      ['kuliner', 'liburan', 'barang', 'kado'].map(function (k, i) {
        var on = i === 0;
        return '<button type="button" data-cat="' + k + '" class="px-3 py-1 rounded-full font-bold text-[12px] ' +
          (on ? "bg-secondary-container ink-on-secondary" : "surface-muted ink-muted border border-line") + '">' + catLabel(k) + "</button>";
      }).join("") +
      "</div></div>" +

      '<div class="flex flex-col gap-1">' +
      '<span class="font-bold text-[12px] ink">Estimasi Harga</span>' +
      '<input id="add-price" type="text" inputmode="numeric" value="" placeholder="185000" class="ifield font-title font-bold text-[15px] tabular-nums"></div>' +
      "</article></section>" +

      '<section class="px-4">' +
      '<div class="surface-muted card-paper p-4 flex items-center justify-between gap-3">' +
      '<div class="flex items-start gap-3">' +
      '<div class="w-10 h-10 shrink-0 rounded-full bg-secondary-container ink-on-secondary flex items-center justify-center">' + ms("lock", "text-[18px]", true) + "</div>" +
      '<div class="flex flex-col gap-1"><span class="font-title font-bold text-[15px] ink">Surprise Mode</span>' +
      '<span class="text-[12px] ink-muted">Hide purchase status from partner</span></div></div>' +
      '<button type="button" id="add-surprise" role="switch" aria-checked="false" class="switch"><span></span></button>' +
      "</div></section>" +
      "</div>" +

      '<footer class="relative z-10 px-4 pt-4">' +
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
      '<section class="relative z-20 w-full max-w-[390px] surface rounded-t-3xl border-t border-line px-4 pt-3 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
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

  /* ======================================================================
     MODAL: add saving
     ====================================================================== */
  function savingModal(goalId) {
    var g = Store.getGoal(goalId);
    if (!g) return "";
    return '<div class="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true">' +
      '<div class="absolute inset-0" style="background:var(--scrim)" data-action="close-modal"></div>' +
      '<section data-goal="' + goalId + '" class="relative z-20 w-full max-w-[390px] surface rounded-t-3xl border-t border-line px-4 pt-3 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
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
     export
     ====================================================================== */

  /* ======================================================================
     MODAL: add wishlist (from home FAB)
     ====================================================================== */
  function addModal() {
    return '<div class="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true">' +
      '<div class="absolute inset-0" style="background:var(--scrim)" data-action="close-modal"></div>' +
      '<section class="relative z-20 w-full max-w-[390px] surface rounded-t-3xl border-t border-line px-4 pt-3 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
      '<div class="flex items-center justify-between">' +
      '<div class="w-10"></div><div class="w-12 h-1.5 rounded-full bg-muted-3"></div>' +
      '<button type="button" data-action="close-modal" aria-label="Tutup" class="inline-flex items-center justify-center w-9 h-9 rounded-full surface-muted ink border border-line">' + ms("close", "text-[18px]", false) + "</button></div>" +
      '<h1 class="font-headline font-semibold text-[24px] leading-[30px] ink">Tambah Wishlist</h1>' +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Judul</span>' +
      '<input id="m-title" type="text" placeholder="Contoh: Kopi Tuku Weekend Box" class="ifield"></label>' +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Harga (Rp)</span>' +
      '<input id="m-price" type="text" inputmode="numeric" placeholder="100000" class="ifield tabular-nums"></label>' +
      '<label class="flex flex-col gap-1"><span class="font-bold text-[12px] ink">Link (opsional)</span>' +
      '<input id="m-url" type="url" placeholder="https://vt.tiktok.com/..." class="ifield"></label>' +
      '<button type="button" data-action="save-item-modal" class="btn-primary w-full px-5 py-3 text-[14px]">' + ms("bookmark_add", "text-[18px]", false) + "<span>Simpan ke Wishlist</span></button>" +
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
      '<section class="relative z-20 w-full max-w-[390px] max-h-[92vh] overflow-y-auto no-scrollbar surface rounded-t-3xl border-t border-line px-4 pt-3 pb-6 shadow-2xl flex flex-col gap-4 sheet-enter">' +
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
      '<div class="flex gap-2"><input id="sync-code" type="text" placeholder="mis. DUA-849" class="ifield font-title font-bold tracking-widest uppercase">' +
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
    tambah: tambah,
    inviteModal: inviteModal,
    addModal: addModal,
    syncModal: syncModal,
    savingModal: savingModal,
    rupiah: rupiah,
    catLabel: catLabel
  };
})();
