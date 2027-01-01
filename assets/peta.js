/* ==========================================================================
   peta.js — Peta Berdua (#/peta): lokasi kamu & pasangan + tempat tersimpan.
   Lokasi dan tempat dienkripsi (AES-GCM) dengan "kata sandi peta" sebelum
   disimpan, karena kode pairing pendek dan bisa ditebak.
   ========================================================================== */
(function () {
  "use strict";

  var PASS = "withlis.peta.pass", SHARE = "withlis.peta.share";
  var LEAFLET = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min";
  var TILES = {
    jalan: ["https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png", "© OpenStreetMap © CARTO"],
    satelit: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", "© Esri"]
  };
  var root, map, tile, layer, watch = null, last = null, lastSent = null, timer = null;
  var pending = null, openHistory = false, mode = "jalan", follow = "aku", centered = false, inside = {}, cache = {}, view = { locs: {}, places: [], salah: false };

  function $(id) { return document.getElementById(id); }
  function get(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function sharing() { return get(SHARE) === "1"; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function say(t) { if (window.toast) window.toast(t); }
  function conf() { try { return JSON.parse(get("withlis.peta.conf")) || {}; } catch (e) { return {}; } }
  function setConf(k, v) { var c = conf(); c[k] = v; set("withlis.peta.conf", JSON.stringify(c)); }
  function native() { var n = window.WithlisNative; return n && n.bgLocation ? n : null; }
  function mine(id) { var ids = []; try { ids = JSON.parse(get("withlis.myids.v1")) || []; } catch (e) {} return id === Store.myId() || ids.indexOf(id) >= 0; }

  /* ---------- enkripsi ---------- */
  var keyFor = "", keyPromise = null;
  function key() {
    var id = Store.get().profile.pairingCode + "|" + get(PASS);
    if (id !== keyFor) {
      keyFor = id; cache = {};
      var enc = new TextEncoder();
      keyPromise = crypto.subtle.importKey("raw", enc.encode(get(PASS)), "PBKDF2", false, ["deriveKey"]).then(function (k) {
        return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", iterations: 200000, salt: enc.encode("withlis-peta|" + Store.get().profile.pairingCode) },
          k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      });
    }
    return keyPromise;
  }
  function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))); }
  function unb64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function seal(obj) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return key().then(function (k) {
      return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
    }).then(function (c) { return b64(iv) + "." + b64(c); });
  }
  function open(str) {
    if (cache[str] !== undefined) return Promise.resolve(cache[str]);
    var p = String(str).split(".");
    return key().then(function (k) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(p[0]) }, k, unb64(p[1])); })
      .then(function (b) { return (cache[str] = JSON.parse(new TextDecoder().decode(b))); })
      .catch(function () { return null; });
  }

  /* ---------- latar belakang (hanya APK) ---------- */
  var nativeSig = "";
  function syncNative() {
    var n = native();
    if (!n) return;
    var c = conf(), code = Store.get().profile.pairingCode;
    var on = !!(c.latar && sharing() && get(PASS));
    var menit = c.menit || 5;
    var sig = [on, code, Store.myId(), get(PASS), menit].join("|");
    if (sig === nativeSig) return;
    nativeSig = sig;
    if (!on) return n.bgLocation(false, "", "", "", menit);
    var enc = new TextEncoder(), id = Store.myId();
    crypto.subtle.importKey("raw", enc.encode(get(PASS)), "PBKDF2", false, ["deriveBits"]).then(function (k) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 200000, salt: enc.encode("withlis-peta|" + code) }, k, 256);
    }).then(function (bits) { n.bgLocation(true, code, id, b64(bits), menit); });
  }

  /* ---------- baca data bersama ---------- */
  function refresh() {
    if (!get(PASS)) return Promise.resolve();
    var s = Store.get(), locs = {}, places = [], salah = false, jobs = [];
    Object.keys(s.locs || {}).forEach(function (id) {
      var row = s.locs[id];
      if (!row.enc) return;
      jobs.push(open(row.enc).then(function (v) {
        if (!v) { if (!mine(id)) salah = true; return; }
        var who = mine(id) ? "aku" : "dia";
        v.at = row.at;
        if (!locs[who] || locs[who].at < v.at) locs[who] = v;
      }));
    });
    (s.places || []).forEach(function (row) {
      jobs.push(open(row.enc).then(function (v) { if (v) { v.id = row.id; places.push(v); } else salah = true; }));
    });
    return Promise.all(jobs).then(function () {
      view = { locs: locs, places: places, salah: salah };
      arrivals();
      draw();
    });
  }

  function meter(a, b) {
    var r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
    return Math.sqrt(x * x + y * y) * 6371000;
  }

  /* Kabari saat pasangan tiba / pergi dari tempat tersimpan (selama app terbuka). */
  function arrivals() {
    var d = view.locs.dia;
    if (!d) return;
    var c = conf(), me = view.locs.aku, who = Store.get().profile.partner || "Pasangan";
    function warn(k, on, text) {
      if (on && !inside[k]) { say(text); if (window.Notify && Notify.local) Notify.local("Peta Berdua", text); }
      inside[k] = on;
    }
    warn("!cepat", c.cepat > 0 && d.kmj > c.cepat, who + " melaju " + d.kmj + " km/j");
    warn("!batt", !!c.batt && d.batt != null && d.batt < 20, "Baterai " + who + " tinggal " + d.batt + "%");
    warn("!dekat", c.dekat > 0 && !!me && meter(me, d) <= c.dekat, who + " sudah dekat denganmu");
    view.places.forEach(function (p) {
      var now = meter(d, p) <= p.r;
      if (inside[p.id] !== undefined && inside[p.id] !== now && (now ? p.tiba !== 0 : p.pergi !== 0)) {
        var text = (Store.get().profile.partner || "Pasangan") + (now ? " tiba di " : " pergi dari ") + p.name;
        say(text);
        if (window.Notify && Notify.local) Notify.local("Peta Berdua", text);
      }
      inside[p.id] = now;
    });
  }

  /* ---------- kirim lokasi ---------- */
  function send(force) {
    if (!sharing() || !last || !get(PASS)) return;
    var now = Date.now();
    if (!force && lastSent && now - lastSent.t < 60000 && (now - lastSent.t < 10000 || meter(lastSent, last) < 25)) return;
    var spot = null;
    try { spot = JSON.parse(get("withlis.peta.diam")); } catch (e) {}
    if (!spot || meter(spot, last) > 100) { spot = { lat: last.lat, lng: last.lng, t: now }; set("withlis.peta.diam", JSON.stringify(spot)); }
    var point = { lat: last.lat, lng: last.lng, kmj: last.kmj, sejak: spot.t };
    if (navigator.connection && navigator.connection.type) point.net = navigator.connection.type === "wifi" ? "WiFi" : "Data seluler";
    lastSent = { t: now, lat: point.lat, lng: point.lng };
    var battery = navigator.getBattery ? navigator.getBattery().then(function (b) { point.batt = Math.round(b.level * 100); }, function () {}) : Promise.resolve();
    battery.then(function () { return seal(point); }).then(function (enc) {
      if (sharing()) Store.setLoc(enc);
    });
  }

  /* Riwayat hanya disimpan di HP ini. */
  function history() { try { return JSON.parse(get("withlis.peta.riwayat")) || []; } catch (e) { return []; } }
  function note(p) {
    var h = history(), x = h[0];
    if (x && Date.now() - x.t < 180000 && meter(x, p) < 100) return;
    h.unshift({ t: Date.now(), lat: p.lat, lng: p.lng });
    set("withlis.peta.riwayat", JSON.stringify(h.slice(0, 200)));
  }

  function start() {
    if (watch !== null || !sharing() || !get(PASS) || !navigator.geolocation) return;
    watch = navigator.geolocation.watchPosition(function (p) {
      var c = p.coords, kmj = (c.speed || 0) * 3.6;
      last = { lat: c.latitude, lng: c.longitude, kmj: kmj < 2 ? 0 : Math.round(kmj) };
      note(last);
      send(false);
      draw();
    }, function () { say("Lokasi belum terbaca. Cek GPS & izin lokasi."); }, { enableHighAccuracy: true, maximumAge: 5000 });
    timer = setInterval(function () { send(false); }, 60000);
  }
  function stop() {
    if (watch !== null) navigator.geolocation.clearWatch(watch);
    watch = null; last = null; lastSent = null;
    clearInterval(timer);
  }

  /* ---------- tampilan ---------- */
  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    var css = document.createElement("link");
    css.rel = "stylesheet"; css.href = LEAFLET + ".css";
    document.head.appendChild(css);
    return new Promise(function (ok, fail) {
      var s = document.createElement("script");
      s.src = LEAFLET + ".js"; s.onload = ok; s.onerror = function () { s.remove(); fail(); };
      document.head.appendChild(s);
    });
  }

  function ago(at) {
    var m = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60000));
    return m < 1 ? "baru saja" : m < 60 ? m + " mnt lalu" : m < 1440 ? Math.round(m / 60) + " jam lalu" : Math.round(m / 1440) + " hari lalu";
  }

  var BTN = 'class="px-3 py-2 rounded-full font-bold text-[12px] surface ink border border-line"';
  var ON = 'class="px-3 py-2 rounded-full font-bold text-[12px] bg-primary ink-on-primary"';

  function shell() {
    root = document.createElement("div");
    root.id = "peta";
    root.className = "screen";
    root.style.cssText = "position:fixed;inset:0;z-index:35;display:flex;flex-direction:column;background:var(--app-bg);padding:var(--wl-system-inset-top,0px) 0 calc(86px + var(--wl-system-inset-bottom,0px))";
    root.innerHTML = '<header class="flex items-center justify-between gap-2 p-3">' +
      '<h1 class="font-display font-bold text-[20px] ink">Peta Berdua</h1><span id="peta-cuaca" class="text-[12px] ink-muted"></span>' +
      '<div class="flex gap-2"><button type="button" id="peta-besar" ' + BTN + '>⇅</button><button type="button" id="peta-mode" ' + BTN + '>Satelit</button></div></header>' +
      '<div style="flex:1;min-height:0;position:relative;isolation:isolate"><div id="peta-map" style="position:absolute;inset:0"></div><div id="peta-efek" style="position:absolute;inset:0;z-index:500;pointer-events:none;overflow:hidden"></div></div>' +
      '<div id="peta-panel" class="surface p-3 flex flex-col gap-2 safe-bottom" style="max-height:38%;overflow:auto"></div>' + (window.Screens && Screens.bottomNav ? Screens.bottomNav("peta") : "");
    document.body.appendChild(root);
    var style = document.createElement("style");
    style.textContent = "@keyframes petaDenyut{from{transform:scale(1);opacity:.6}to{transform:scale(2);opacity:0}}@keyframes petaCuaca{from{transform:translateY(-20px)}to{transform:translateY(420px)}}@keyframes petaJejak{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(34px)}}";
    root.appendChild(style);
    root.addEventListener("toggle", function (e) { openHistory = e.target.open; }, true);
    root.addEventListener("click", click);
    root.addEventListener("change", function (e) { var j = e.target.getAttribute("data-jam"); if (j) { setConf(j, e.target.value); panel(); } });
  }

  function gate() {
    $("peta-panel").innerHTML = '<p class="text-[14px] ink font-bold">Buat kata sandi peta</p>' +
      '<p class="text-[12px] ink-muted">Isi kata sandi yang SAMA di dua HP (minimal 6 huruf). Dipakai untuk mengunci lokasi, jadi jangan pakai kode pairing.</p>' +
      '<input id="peta-pass" class="ifield" type="password" autocomplete="off" placeholder="Kata sandi peta">' +
      '<button type="button" data-peta="pass" ' + ON + ">Simpan</button>";
  }

  var ICONS = ["📍","🏠","🏫","💼","✈️","🚉","🛒","🏪","🏋️","🥤","☕","🍸","🍽️","🏖️","🎤","🌳","🏛️","🎡"];
  var geo = {}, weather = null, weatherAt = 0;
  function address(v) {
    var k = v.lat.toFixed(3) + "," + v.lng.toFixed(3);
    if (geo[k] === undefined) {
      geo[k] = "";
      fetch("https://nominatim.openstreetmap.org/reverse?format=json&accept-language=id&lat=" + v.lat.toFixed(4) + "&lon=" + v.lng.toFixed(4))
        .then(function (r) { return r.json(); })
        .then(function (d) { geo[k] = String(d.display_name || "").split(",").slice(0, 3).join(","); if (root) panel(); })
        .catch(function () {});
    }
    return geo[k];
  }
  function sky(v) {
    if (!v || Date.now() - weatherAt < 900000) return;
    weatherAt = Date.now();
    fetch("https://api.open-meteo.com/v1/forecast?latitude=" + v.lat.toFixed(2) + "&longitude=" + v.lng.toFixed(2) + "&current=weather_code,temperature_2m")
      .then(function (r) { return r.json(); }).then(function (d) { weather = d.current; paintSky(); }).catch(function () { weatherAt = 0; });
  }
  function paintSky() {
    if (!root || !weather) return;
    var c = weather.weather_code, icon = c === 0 ? "☀️" : c <= 48 ? "☁️" : c >= 95 ? "⛈️" : "🌧️";
    $("peta-cuaca").textContent = icon + " " + Math.round(weather.temperature_2m) + "°";
    var drops = "";
    if (c >= 51) for (var i = 0; i < 24; i++) drops += '<span style="position:absolute;top:0;left:' + (i * 4.2) + '%;width:2px;height:14px;background:rgba(90,130,220,.55);animation:petaCuaca ' + (0.8 + (i % 5) * 0.15) + "s " + (i % 7) * 0.2 + 's linear infinite"></span>';
    $("peta-efek").innerHTML = drops;
  }
  function lama(t) { var m = Math.round((Date.now() - t) / 60000); return m < 60 ? m + " mnt" : Math.floor(m / 60) + " jam " + (m % 60) + " mnt"; }

  function row(who, name) {
    var v = view.locs[who];
    var info = !v ? (who === "dia" ? "Belum membagikan lokasi" : sharing() ? "Mencari lokasi..." : "Tidak dibagikan")
      : ago(v.at) + (v.sejak && Date.now() - v.sejak > 120000 ? " · di sini " + lama(v.sejak) : "") + (v.net ? " · " + v.net : "") + (v.kmj >= 2 ? " · " + v.kmj + " km/j" : "") + (v.batt != null ? " · baterai " + v.batt + "%" : "");
    var far = who === "dia" && v && view.locs.aku ? meter(view.locs.aku, v) : null;
    if (far != null) info += " · " + (far < 1000 ? Math.round(far) + " m" : (far / 1000).toFixed(1) + " km") + " darimu";
    var p = Store.get().profile, src = who === "aku" ? p.photo : p.partnerPhoto, where = v ? address(v) : "";
    var pic = src ? '<img src="' + esc(src) + '" class="w-full h-full object-cover">' : esc(String(name || "?").charAt(0));
    return '<button type="button" data-peta="go" data-who="' + who + '" class="flex items-center gap-2 text-left">' +
      '<span class="w-10 h-10 shrink-0 rounded-full overflow-hidden bg-secondary-container ink-on-secondary flex items-center justify-center font-bold">' + pic + "</span>" +
      '<span class="flex flex-col min-w-0"><span class="text-[14px] ink font-bold">' + esc(name) + '</span><span class="text-[12px] ink-muted">' +
      (conf().status === 0 ? "" : esc(info)) + "</span>" + (where ? '<span class="text-[11px] ink-muted">' + esc(where) + "</span>" : "") + "</span></button>";
  }

  function panel() {
    if (!get(PASS)) return;
    var p = Store.get().profile;
    if (pending) {
      $("peta-panel").innerHTML = '<p class="text-[14px] font-bold ink">' + esc(pending.name) + " · pilih ikon</p>" +
        '<div class="flex gap-2 flex-wrap">' + ICONS.map(function (i) { return chip("ikon", i, pending.icon || "📍", i); }).join("") + "</div>" +
        '<div class="flex gap-2 flex-wrap">' + chip("tiba", 1, pending.tiba, "Kabari saat tiba") + chip("pergi", 1, pending.pergi, "Kabari saat pergi") + "</div>" +
        '<div class="flex gap-2"><button type="button" data-peta="simpantempat" ' + ON + '>Simpan tempat</button><button type="button" data-peta="bataltempat" ' + BTN + ">Batal</button></div>";
      return;
    }
    $("peta-panel").innerHTML =
      (view.salah ? '<p class="text-[12px] font-bold ink-primary">Sebagian data tidak bisa dibuka. Samakan kata sandi peta di dua HP.</p>' : "") +
      '<p class="text-[12px] font-bold ink-primary">💗 Bersama selama ' + Math.max(1, Math.floor((Date.now() - new Date(p.since)) / 86400000) + 1) + " hari</p>" +
      row("aku", p.name) + row("dia", p.partner) +
      '<div class="flex gap-2 flex-wrap">' +
      '<button type="button" data-peta="share" ' + (sharing() ? ON : BTN) + ">" + (sharing() ? "Bagikan lokasi: nyala" : "Bagikan lokasiku") + "</button>" +
      '<button type="button" data-peta="add" ' + BTN + ">+ Tempat di tengah peta</button>" +
      '<button type="button" data-peta="repass" ' + BTN + ">Ganti sandi</button></div>" +
      view.places.map(function (x) {
        return '<div class="flex items-center justify-between gap-2"><button type="button" data-peta="place" data-id="' + esc(x.id) + '" class="text-[13px] ink text-left">' +
          esc(x.icon || "📍") + " " + esc(x.name) + " · " + x.r + ' m</button><button type="button" data-peta="del" data-id="' + esc(x.id) + '" class="text-[12px] ink-muted">Hapus</button></div>';
      }).join("") +
      extras() +
      '<p class="text-[11px] ink-muted">' + (native() && conf().latar ? "Lokasi tetap terkirim di latar belakang."
        : "Lokasi terkirim selama Withlis terbuka. Di APK bisa dinyalakan latar belakang di Pengaturan.") + "</p>";
  }

  var TRAIL = { "": "Mati", "❄️": "Salju", "🫧": "Gelembung", "🌸": "Sakura", "💗": "Hati" };
  function chip(act, val, now, label) {
    return '<button type="button" data-peta="' + act + '" data-id="' + val + '" ' + (String(val) === String(now) ? ON : BTN) + ">" + label + "</button>";
  }
  function group(title, html) { return '<p class="text-[12px] font-bold ink mt-1">' + title + '</p><div class="flex gap-2 flex-wrap">' + html + "</div>"; }

  function tidur(c) {
    function m(t) { var a = t.split(":"); return a[0] * 60 + +a[1]; }
    var d = (m(c.bangun || "06:00") - m(c.tidur || "22:00") + 1440) % 1440;
    return Math.floor(d / 60) + " jam " + (d % 60) + " menit";
  }
  function extras() {
    var c = conf(), d = view.locs.dia;
    var days = history().slice(0, 30).map(function (h) {
      return '<button type="button" data-peta="jejak" data-id="' + h.t + '" class="text-[12px] ink-muted text-left">' +
        esc(new Date(h.t).toLocaleString("id-ID", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })) + "</button>";
    }).join("");
    return (d ? '<div class="flex gap-2"><button type="button" data-peta="street" ' + BTN + ">Street View pasangan</button></div>" : "") +
      group("Kabari kalau pasangan ngebut", chip("cepat", 0, c.cepat || 0, "Mati") + [60, 80, 100].map(function (v) { return chip("cepat", v, c.cepat, v + " km/j"); }).join("")) +
      group("Kabari kalau sudah dekat", chip("dekat", 0, c.dekat || 0, "Mati") + [300, 500, 1000].map(function (v) { return chip("dekat", v, c.dekat, v + " m"); }).join("")) +
      group("Baterai pasangan di bawah 20%", chip("batt", 0, c.batt || 0, "Mati") + chip("batt", 1, c.batt, "Kabari")) +
      group("Animasi jejak", Object.keys(TRAIL).map(function (k) { return chip("jejakan", k, c.jejak || "", TRAIL[k]); }).join("")) +
      group("Lapisan", chip("status", 1, c.status === 0 ? 0 : 1, "Info status") + chip("cepatlabel", 1, c.label === 0 ? 0 : 1, "Label kecepatan")) +
      '<div class="flex gap-2 items-center text-[12px] ink">😴 Tidur <input type="time" data-jam="tidur" class="ifield" style="width:auto" value="' + esc(c.tidur || "22:00") + '">' +
      'Bangun <input type="time" data-jam="bangun" class="ifield" style="width:auto" value="' + esc(c.bangun || "06:00") + '"></div>' +
      '<p class="text-[12px] ink-muted">Target tidurmu: ' + tidur(c) + "</p>" +
      (days ? '<details' + (openHistory ? " open" : "") + '><summary class="text-[12px] font-bold ink">Riwayat lokasiku</summary><div class="flex flex-col gap-1">' + days +
        '<button type="button" data-peta="hapusriwayat" class="text-[12px] ink-primary text-left">Hapus riwayat</button></div></details>' : "");
  }

  function trail(who) {
    var e = conf().jejak;
    if (who !== "aku" || !TRAIL[e] || !e) return "";
    return [0, 1, 2].map(function (i) {
      return '<span style="position:absolute;left:' + (i * 16) + 'px;top:34px;animation:petaJejak 1.8s ' + (i * 0.6) + 's linear infinite;opacity:0">' + e + "</span>";
    }).join("");
  }

  function face(who) {
    var p = Store.get().profile;
    var src = who === "aku" ? p.photo : p.partnerPhoto;
    var color = who === "aku" ? "#8E5BB5" : "#E0567A";
    var inner = src ? '<img src="' + esc(src) + '" style="width:100%;height:100%;object-fit:cover">'
      : '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;background:' + color + '">' +
        esc(String((who === "aku" ? p.name : p.partner) || "?").charAt(0).toUpperCase()) + "</div>";
    var v = who === "aku" && last ? last : view.locs[who];
    var speed = v && v.kmj >= 2 && conf().label !== 0 ? '<span style="position:absolute;top:-18px;left:0;background:#222;color:#fff;border-radius:9px;padding:1px 6px;font-size:10px;white-space:nowrap">' + v.kmj + " km/j</span>" : "";
    var pulse = '<span style="position:absolute;inset:0;border-radius:999px;background:' + color + ';animation:petaDenyut 1.8s infinite"></span>';
    return L.divIcon({ className: "", iconSize: [48, 48], iconAnchor: [24, 24],
      html: pulse + speed + trail(who) + '<div style="position:relative;width:48px;height:48px;border-radius:999px;overflow:hidden;border:3px solid ' + color + ';box-shadow:0 2px 10px rgba(0,0,0,.35)">' + inner + "</div>" });
  }

  function draw() {
    if (!root || root.style.display === "none") return;
    panel();
    if (!map) return;
    layer.clearLayers();
    view.places.forEach(function (x) {
      L.circle([x.lat, x.lng], { radius: x.r, color: "#8E5BB5", weight: 1, fillOpacity: 0.12 }).bindTooltip(esc(x.name)).addTo(layer);
    });
    ["dia", "aku"].forEach(function (who) {
      var v = who === "aku" && last ? last : view.locs[who];
      if (!v) return;
      L.circle([v.lat, v.lng], { radius: 60, color: "#fff", weight: 2, fillColor: "#8E5BB5", fillOpacity: 0.2 }).addTo(layer);
      L.marker([v.lat, v.lng], { icon: face(who) }).addTo(layer);
      if (who === "aku" || !last) sky(v);
      if (follow === who) { map.setView([v.lat, v.lng], centered ? map.getZoom() : 16); centered = true; }
    });
  }

  function tiles() {
    if (tile) tile.remove();
    tile = L.tileLayer(TILES[mode][0], { maxZoom: 19, attribution: TILES[mode][1] }).addTo(map);
    $("peta-mode").textContent = mode === "jalan" ? "Satelit" : "Jalan";
  }

  function click(e) {
    if (e.target.id === "peta-besar") {
      var pn = $("peta-panel"); pn.style.maxHeight = pn.style.maxHeight === "70%" ? "38%" : "70%";
      if (map) map.invalidateSize();
      return;
    }
    if (e.target.id === "peta-mode") { mode = mode === "jalan" ? "satelit" : "jalan"; if (map) tiles(); return; }
    var el = e.target.closest("[data-peta]");
    if (!el) return;
    var act = el.getAttribute("data-peta"), id = el.getAttribute("data-id");
    if (act === "status" || act === "cepatlabel") {
      var k = act === "status" ? "status" : "label";
      setConf(k, conf()[k] === 0 ? 1 : 0); draw();
    } else if (act === "cepat" || act === "dekat" || act === "batt") {
      setConf(act, Number(id)); draw();
    } else if (act === "jejakan") {
      setConf("jejak", id); draw();
    } else if (act === "jejak") {
      var h = history().filter(function (p) { return String(p.t) === id; })[0];
      if (h && map) { follow = ""; map.setView([h.lat, h.lng], 17); }
    } else if (act === "hapusriwayat") {
      set("withlis.peta.riwayat", "[]"); draw();
    } else if (act === "street") {
      var d = view.locs.dia;
      var url = "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" + d.lat + "," + d.lng;
      if (window.WithlisNative) location.href = url; else window.open(url, "_blank", "noopener");
    } else if (act === "pass") {
      var pass = $("peta-pass").value.trim();
      if (pass.length < 6) return say("Minimal 6 huruf");
      set(PASS, pass); draw(); refresh(); start(); syncNative();
    } else if (act === "repass") {
      gate();
    } else if (act === "share") {
      set(SHARE, sharing() ? "" : "1");
      if (sharing()) {
        follow = "aku";
        if (native() && !native().petaAllowed()) native().petaPermission();
        start();
      } else { stop(); Store.setLoc(""); }
      syncNative();
      refresh();
    } else if (act === "go") {
      follow = el.getAttribute("data-who"); draw();
    } else if (act === "place") {
      var x = view.places.filter(function (p) { return p.id === id; })[0];
      if (x && map) { follow = ""; map.setView([x.lat, x.lng], 16); }
    } else if (act === "del") {
      if (confirm("Hapus tempat ini?")) Store.removePlace(id);
    } else if (act === "add") {
      if (!map) return say("Peta belum termuat");
      var name = (prompt("Nama tempat (Rumah, Kampus, ...)") || "").trim();
      if (!name) return;
      var r = Math.min(1000, Math.max(100, parseInt(prompt("Radius dalam meter (100-1000)", "150"), 10) || 150));
      var c = map.getCenter();
      pending = { name: name.slice(0, 40), lat: c.lat, lng: c.lng, r: r, tiba: 1, pergi: 1 };
      panel();
    } else if (act === "ikon" || act === "tiba" || act === "pergi") {
      if (act === "ikon") pending.icon = id; else pending[act] = pending[act] ? 0 : 1;
      panel();
    } else if (act === "simpantempat" || act === "bataltempat") {
      var baru = pending; pending = null;
      if (act === "simpantempat") seal(baru).then(function (enc) { Store.addPlace(enc); });
      panel();
    }
  }

  function show() {
    if (root) {
      /* sudah pernah dibuka: tampilkan lagi tanpa memuat ulang peta */
      if (root.style.display === "none") {
        root.style.display = "flex"; follow = "aku";
        if (get(PASS)) { refresh(); start(); }
        if (map) { map.invalidateSize(); draw(); }
      }
      return;
    }
    shell();
    follow = "aku"; centered = false;
    if (!window.crypto || !crypto.subtle) { $("peta-panel").textContent = "Peta butuh koneksi https."; return; }
    if (get(PASS)) { panel(); refresh(); start(); } else gate();
    var mounted = root;
    loadLeaflet().then(function () {
      if (root !== mounted) return;
      map = L.map($("peta-map"), { zoomControl: false }).setView([-6.9175, 107.6191], 12);
      map.on("dragstart", function () { follow = ""; });
      layer = L.layerGroup().addTo(map);
      weatherAt = 0;
      tiles(); draw();
    }, function () { say("Peta gagal dimuat, cek internet"); });
  }
  function hide() {
    if (root) root.style.display = "none";
  }
  function route() { if (/^#\/?peta/.test(location.hash)) show(); else hide(); }

  window.addEventListener("hashchange", route);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && !last) { stop(); start(); } });
  Store.subscribe(function () { refresh(); syncNative(); });
  window.Peta = { sync: syncNative, sharing: sharing, ready: function () { return !!get(PASS); }, conf: conf, setConf: setConf };
  syncNative();
  start();
  refresh();
  route();
})();
