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
    jalan: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", "© Esri"],
    satelit: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", "© Esri"]
  };
  var root, map, layer, peopleMarkers = Object.create(null), placeCircles = Object.create(null), linePath = null, lineLabel = null, viewKey = "", watch = null, last = null, lastSent = null, timer = null;
  var pending = null, follow = "", fitted = false, inside = {}, cache = {}, view = { locs: {}, places: [], salah: false };
  var who_ = "dia", big = false, low = false, shownPage = "", day = "", replay = null;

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

  /* ---------- ikon SVG (tidak bergantung font dari internet) ---------- */
  var IC = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    shield: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
    layers: '<path d="M12 4l9 5-9 5-9-5z"/><path d="M3 14l9 5 9-5"/>',
    target: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    sync: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>',
    wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M6 12.5a9 9 0 0 1 12 0M9.5 16a4 4 0 0 1 5 0"/><circle cx="12" cy="19.5" r="1"/>',
    signal: '<path d="M4 20v-3M9 20v-7M14 20V9M19 20V4"/>',
    pin: '<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/>',
    heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>',
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    car: '<path d="M5 17H3v-5l2-5h14l2 5v5h-2M3 12h18M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
    batt: '<rect x="3" y="8" width="16" height="8" rx="2"/><path d="M22 11v2"/>',
    cas: '<rect x="3" y="8" width="16" height="8" rx="2"/><path d="M22 11v2M12 5l-3 7h4l-3 7"/>',
    lemah: '<rect x="3" y="8" width="16" height="8" rx="2"/><path d="M22 11v2M6.5 11v2"/>',
    near: '<path d="M21 3l-7 18-3-8-8-3z"/>',
    route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    cloud: '<path d="M7 18a4.5 4.5 0 0 1 0-9 6 6 0 0 1 11 1.5 3.8 3.8 0 0 1-.5 7.5z"/>',
    rain: '<path d="M7 15a4.5 4.5 0 0 1 0-9 6 6 0 0 1 11 1.5 3.8 3.8 0 0 1-.5 7.5M8 18l-1 3M13 18l-1 3M18 18l-1 3"/>',
    storm: '<path d="M7 15a4.5 4.5 0 0 1 0-9 6 6 0 0 1 11 1.5 3.8 3.8 0 0 1-.5 7.5M13 12l-3 5h4l-3 5"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'
  };
  function ic(n, size) {
    return '<svg class="pt-ic" width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[n] + "</svg>";
  }

  /* ikon berwarna, digambar sendiri */
  var CI = {
    lokasi: '<path d="M3 8l8-3 10 3 8-3v19l-8 3-10-3-8 3z" fill="#9fdcae"/><path d="M11 5l10 3v19l-10-3z" fill="#c9ecd0"/><path d="M19 3a7 7 0 0 1 7 7c0 5-7 12-7 12s-7-7-7-12a7 7 0 0 1 7-7z" fill="#ff6b6b"/><circle cx="19" cy="10" r="2.6" fill="#fff"/>',
    wishlist: '<rect x="5" y="6" width="17" height="21" rx="4" fill="#8f86f5"/><rect x="10" y="3" width="17" height="21" rx="4" fill="#c3bdfb"/><path d="M18.5 19s-5-3-5-6.5a2.8 2.8 0 0 1 5-1.6 2.8 2.8 0 0 1 5 1.6c0 3.5-5 6.5-5 6.5z" fill="#ff7bab"/>',
    dompet: '<rect x="3" y="8" width="26" height="19" rx="5" fill="#ff7bab"/><path d="M7 8l15-4 3 4z" fill="#ffd25e"/><rect x="19" y="14" width="10" height="8" rx="3" fill="#ffd0e2"/><circle cx="23" cy="18" r="1.7" fill="#d9467c"/>',
    hati: '<path d="M16 28S3 20 3 11.5A6.8 6.8 0 0 1 16 8a6.8 6.8 0 0 1 13 3.500C29 20 16 28 16 28z" fill="#ff5d7e"/><circle cx="9.500" cy="11" r="2.500" fill="#ffb3c2"/>',
    rumah: '<path d="M6 14h20v14H6z" fill="#ffd9a3"/><path d="M2 16L16 4l14 12z" fill="#ff7a59"/><rect x="13" y="19" width="6" height="9" rx="1" fill="#8a5a44"/>',
    mobil: '<path d="M4 17l4-8h15l5 8v7H4z" fill="#ff5a4e"/><path d="M10 11h5v5H7.500zM17 11h5l3 5h-8z" fill="#cfeaff"/><circle cx="10" cy="24" r="3.500" fill="#33343c"/><circle cx="23" cy="24" r="3.500" fill="#33343c"/>',
    baterai: '<rect x="8" y="5" width="16" height="24" rx="4" fill="#fff" stroke="#9a9aa6" stroke-width="2"/><rect x="13" y="2" width="6" height="3" rx="1" fill="#9a9aa6"/><rect x="11" y="19" width="10" height="7" rx="1.500" fill="#ff5a5f"/>',
    pin: '<ellipse cx="16" cy="28" rx="7" ry="2" fill="#d8d8e0"/><path d="M15 16h2v12h-2z" fill="#9a9aa6"/><circle cx="16" cy="10" r="8" fill="#ff4d5e"/><circle cx="13" cy="7.500" r="2.500" fill="#ff9aa4"/>',
    jalan: '<path d="M3 9l8-3 10 3 8-3v18l-8 3-10-3-8 3z" fill="#8fd3a0"/><path d="M11 6l10 3v18l-10-3z" fill="#bde8c6"/><circle cx="17" cy="11" r="4" fill="#ffb347"/><path d="M11 25a6 7 0 0 1 12 0z" fill="#4c8dff"/>',
    sejarah: '<rect x="3" y="3" width="26" height="26" rx="7" fill="#ffb36b"/><path d="M8 24c0-9 16-5 16-16" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="3 3"/><circle cx="8" cy="23" r="4" fill="#4c8dff"/><circle cx="24" cy="9" r="4" fill="#ff4d5e"/>',
    tidur: '<rect x="5" y="4" width="22" height="25" rx="7" fill="#7f86f2"/><rect x="9" y="2" width="14" height="5" rx="2" fill="#b9bdfa"/><path d="M19 13a7 7 0 1 0 3 10 6 6 0 0 1-3-10z" fill="#ffe27a"/>',
    laporan: '<rect x="5" y="4" width="20" height="25" rx="4" fill="#65c877"/><rect x="8" y="9" width="14" height="17" rx="2" fill="#fff"/><path d="M11 14h8M11 18h8M11 22h5" stroke="#65c877" stroke-width="2"/><circle cx="23" cy="23" r="5" fill="#ffd25e" stroke="#fff" stroke-width="2"/>'
  };
  function cic(n, size) { return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 32 32" aria-hidden="true" style="flex:none">' + CI[n] + "</svg>"; }

  /* baterai & jaringan: dari Android kalau ada, kalau tidak dari browser */
  function device() {
    var n = window.WithlisNative, d = {};
    if (n && n.deviceStatus) { try { d = JSON.parse(n.deviceStatus()); } catch (e) {} }
    if (!d.net && navigator.connection && navigator.connection.type) d.net = navigator.connection.type === "wifi" ? "Wi-Fi" : "Data seluler";
    if (d.batt == null && navigator.getBattery) return navigator.getBattery().then(function (b) { d.batt = Math.round(b.level * 100); return d; }, function () { return d; });
    return Promise.resolve(d);
  }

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
    var on = c.latar !== 0 && sharing() && !!get(PASS);
    var menit = c.menit || 1;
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
      if (locs.dia) note(locs.dia, "dia", Date.parse(locs.dia.at));
      arrivals();
      draw();
    });
  }

  function meter(a, b) {
    var r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
    return Math.sqrt(x * x + y * y) * 6371000;
  }
  function jarak(m) { return m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(m < 10000 ? 1 : 0) + " km"; }
  function names() { var p = Store.get().profile; return { aku: p.name || "Kamu", dia: p.partner || "Pasangan" }; }
  function days() { return Math.max(1, Math.floor((Date.now() - new Date(Store.get().profile.since)) / 86400000) + 1); }
  function jam(t) { return new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }); }
  function ymd(t) { var d = new Date(t); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }

  /* ---------- notifikasi (disimpan di HP ini) ---------- */
  function json(k, d) { try { return JSON.parse(get(k)) || d; } catch (e) { return d; } }
  function alerts() { return json("withlis.peta.notif", []); }
  function alertUser(text, dariService) {
    var a = alerts(); a.unshift({ t: Date.now(), text: text, baru: 1 });
    set("withlis.peta.notif", JSON.stringify(a.slice(0, 50)));
    say(text);
    var n = window.WithlisNative;
    if (!(dariService && n && n.identitas && conf().wishlist !== 0) && window.Notify && Notify.local) Notify.local("Peta Berdua", text);
    badge();
  }

  /* Peringatan berjalan selama app terbuka. */
  function arrivals() {
    var d = view.locs.dia;
    if (!d) return;
    var c = conf(), me = view.locs.aku, who = names().dia;
    function warn(k, on, text) { if (on && !inside[k]) alertUser(text); inside[k] = on; }
    warn("!cepat", c.cepat > 0 && d.kmj > c.cepat, who + " melaju " + Number(d.kmj) + " km/j");
    warn("!batt", c.batt !== 0 && d.batt != null && d.batt < 20, "Baterai " + who + " tinggal " + Number(d.batt) + "%");
    warn("!dekat", c.dekat > 0 && !!me && meter(me, d) <= c.dekat, who + " sudah dekat denganmu");
    view.places.forEach(function (p) {
      var now = meter(d, p) <= p.r;
      if (inside[p.id] !== undefined && inside[p.id] !== now && p.bunyi !== 0 && (now ? p.tiba !== 0 : p.pergi !== 0))
        alertUser(who + (now ? " tiba di " : " pergi dari ") + p.name, true);
      inside[p.id] = now;
    });
  }
  setInterval(function () {
    var c = conf(), h = new Date(), t = ("0" + h.getHours()).slice(-2) + ":" + ("0" + h.getMinutes()).slice(-2);
    if (c.ingattidur && t === (c.tidur || "22:00") && get("withlis.peta.diingatkan") !== ymd(h)) {
      set("withlis.peta.diingatkan", ymd(h)); alertUser("Waktunya tidur");
    }
  }, 30000);

  /* ---------- kirim lokasi ---------- */
  function send(force) {
    if (!sharing() || !last || !get(PASS)) return;
    var now = Date.now();
    if (!force && lastSent && now - lastSent.t < 30000 && (now - lastSent.t < 5000 || meter(lastSent, last) < 10)) return;
    var spot = json("withlis.peta.diam", null);
    if (!spot || meter(spot, last) > 100) { spot = { lat: last.lat, lng: last.lng, t: now }; set("withlis.peta.diam", JSON.stringify(spot)); }
    var c = conf(), point = { lat: last.lat, lng: last.lng, kmj: last.kmj, sejak: spot.t, tidur: c.tidur || "22:00", bangun: c.bangun || "06:00" };
    lastSent = { t: now, lat: point.lat, lng: point.lng };
    device().then(function (d) {
      ["batt", "cas", "net", "wifi", "op"].forEach(function (k) { if (d[k] != null) point[k] = d[k]; });
      devSig = sig(d);
      return seal(point);
    }).then(function (enc) {
      if (sharing()) Store.setLoc(enc);
    });
  }

  /* cas dicabut/dipasang atau ganti jaringan: langsung kirim, tidak menunggu */
  var devSig = "";
  function sig(d) { return [d.cas, d.net, d.wifi, d.op].join("|"); }
  function tick() {
    if (!sharing() || !last) return;
    device().then(function (d) { send(sig(d) !== devSig); });
  }

  /* Riwayat hanya di HP ini; titik pasangan dicatat saat diterima (app terbuka). */
  function history(who) { return json("withlis.peta.riwayat", []).filter(function (h) { return !who || (h.w || "aku") === who; }); }
  function note(p, who, t) {
    var all = history(), x = history(who)[0];
    t = t || Date.now();
    if (x && (t <= x.t || (t - x.t < 180000 && meter(x, p) < 100))) return;
    all.unshift({ t: t, lat: p.lat, lng: p.lng, w: who });
    set("withlis.peta.riwayat", JSON.stringify(all.sort(function (a, b) { return b.t - a.t; }).slice(0, 600)));
  }

  function start() {
    if (watch !== null || !sharing() || !get(PASS) || !navigator.geolocation) return;
    watch = navigator.geolocation.watchPosition(function (p) {
      var c = p.coords, kmj = (c.speed || 0) * 3.6;
      last = { lat: c.latitude, lng: c.longitude, kmj: kmj < 2 ? 0 : Math.round(kmj) };
      note(last, "aku");
      send(false);
      draw();
    }, function () { say("Lokasi belum terbaca. Cek GPS & izin lokasi."); }, { enableHighAccuracy: true, maximumAge: 5000 });
    timer = setInterval(tick, 10000);
  }
  function stop() {
    if (watch !== null) navigator.geolocation.clearWatch(watch);
    watch = null; last = null; lastSent = null;
    clearInterval(timer);
  }

  /* ---------- data tampilan ---------- */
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
    return m < 1 ? "Baru saja" : m < 60 ? m + " mnt lalu" : m < 1440 ? Math.round(m / 60) + " jam lalu" : Math.round(m / 1440) + " hari lalu";
  }
  function lama(t) { var m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 60 ? m + " mnt" : Math.floor(m / 60) + " j " + (m % 60) + " mnt"; }
  function where(who) {
    if (who !== "aku") return view.locs[who];
    var v = last || view.locs.aku;
    return v && Object.assign({}, v, myDev);
  }
  /* status HP ini dibaca langsung, tidak menunggu kirim/terima lokasi */
  var myDev = {};
  function readMine() {
    if (document.hidden || !root || root.style.display === "none") return;
    device().then(function (d) {
      if (d.batt === myDev.batt && sig(d) === sig(myDev)) return;
      myDev = d;
      draw();
    });
  }
  setInterval(readMine, 3000);
  var geo = {}, weather = {};
  function address(v) {
    var k = v.lat.toFixed(3) + "," + v.lng.toFixed(3);
    if (geo[k] === undefined) {
      geo[k] = "";
      fetch("https://nominatim.openstreetmap.org/reverse?format=json&accept-language=id&lat=" + v.lat.toFixed(4) + "&lon=" + v.lng.toFixed(4))
        .then(function (r) { return r.json(); })
        .then(function (d) { geo[k] = String(d.display_name || "").split(",").slice(0, 4).join(","); draw(); })
        .catch(function () {});
    }
    return geo[k];
  }
  function sky(v) {
    var k = v.lat.toFixed(1) + "," + v.lng.toFixed(1), w = weather[k];
    if (!w || Date.now() - w.at > 900000) {
      w = weather[k] = { at: Date.now(), text: w ? w.text : "", kind: w ? w.kind : "" };
      fetch("https://api.open-meteo.com/v1/forecast?latitude=" + v.lat.toFixed(2) + "&longitude=" + v.lng.toFixed(2) + "&current=weather_code,precipitation,temperature_2m,is_day")
        .then(function (r) { return r.json(); }).then(function (d) {
          var c = d.current.weather_code;
          var jenis = c === 0 ? "sun" : c >= 95 ? "storm" : ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) && d.current.precipitation >= 0.2 ? "rain" : "cloud";
          w.kind = jenis === "sun" && d.current.is_day === 0 ? "" : jenis;
          w.text = ic(jenis, 16) + " " + Math.round(d.current.temperature_2m) + "°";
          draw();
        }).catch(function () {});
    }
    return w.text;
  }
  /* efek cuaca bergerak di atas peta, mengikuti cuaca di titik yang sedang dilihat */
  function effect() {
    var box = $("peta-cuaca"), v = where(page() === "lokasi" ? who_ : "aku") || where("dia");
    if (v) sky(v);
    var w = v && weather[v.lat.toFixed(1) + "," + v.lng.toFixed(1)], kind = (w && w.kind) || "";
    if (box.getAttribute("data-kind") === kind) return; /* jangan ulang animasi */
    var html = "", i;
    if (kind === "sun") html = '<i class="fx-sun"></i>';
    else if (kind === "cloud") for (i = 0; i < 3; i++) html += '<i class="fx-cloud" style="top:' + (90 + i * 55) + "px;animation-delay:-" + i * 9 + 's"></i>';
    else if (kind) for (i = 0; i < 24; i++) html += '<i class="fx-rain" style="left:' + ((i * 53) % 100) + "%;animation-duration:" + (1.1 - (i % 3) * 0.18).toFixed(2) + "s;animation-delay:-" + ((i * 17) % 100) / 100 + 's"></i>';
    if (kind === "storm") html += '<i class="fx-flash"></i>';
    box.innerHTML = html;
    box.setAttribute("data-kind", kind);
  }
  function placeAt(v) { return view.places.filter(function (p) { return meter(v, p) <= p.r; })[0]; }
  function avatar(who, size) {
    var p = Store.get().profile, src = who === "aku" ? p.photo : p.partnerPhoto;
    var inner = src ? '<img src="' + esc(src) + '" alt="">' : esc(names()[who].charAt(0).toUpperCase());
    return '<span class="pt-ava pt-' + who + '" style="width:' + size + 'px;height:' + size + 'px">' + inner + "</span>";
  }

  /* ---------- potongan tampilan ---------- */
  function act(a, id, cls, html, label) {
    return '<button type="button" data-peta="' + a + '" data-id="' + esc(id == null ? "" : id) + '" class="' + cls + '"' + (label ? ' aria-label="' + label + '"' : "") + ">" + html + "</button>";
  }
  function fab(a, icon, label, id) { return act(a, id, "pt-fab", ic(icon, 21), label); }
  function sw(a, id, on, label) { return act(a, id, "pt-sw" + (on ? " on" : ""), "<i></i>", label); }
  function line(title, sub, right) { return '<div class="pt-card pt-row"><span class="pt-grow"><b>' + title + "</b>" + (sub ? "<small>" + sub + "</small>" : "") + "</span>" + (right || "") + "</div>"; }
  function chip(a, val, now, label) { return act(a, val, "pt-chip" + (String(val) === String(now) ? " on" : ""), label); }
  function big_(a, label, id) { return act(a, id, "pt-primary", label); }
  function top(title, right) { return '<header class="pt-head">' + fab("back", "back", "Kembali") + "<h2>" + title + "</h2>" + (right || '<span style="width:42px"></span>') + "</header>"; }

  function banner() {
    var text = !get(PASS) ? "" : !sharing() ? "Lokasimu belum dibagikan." : native() && !native().petaAllowed() ? 'Aktifkan Lokasi dan pilih "Selalu izinkan".' : "";
    return (view.salah ? '<div class="pt-banner"><span class="pt-grow">Samakan kata sandi peta di dua HP.</span>' + act("repass", "", "pt-mini", "Ganti") + "</div>" : "") +
      (text ? '<div class="pt-banner"><span class="pt-grow">' + text + "</span>" + act("izin", "", "pt-mini", "Mulai ›") + "</div>" : "");
  }
  function gate() {
    return '<b class="pt-title">Buat kata sandi peta</b><small>Isi sandi yang SAMA di dua HP (minimal 6 huruf). Dipakai untuk mengunci lokasi.</small>' +
      '<input id="peta-pass" class="ifield" type="password" autocomplete="off" placeholder="Kata sandi peta">' + big_("pass", "Simpan");
  }

  function tile4(a, icon, label, color, id) { return act(a, id, "pt-tile4 " + color, cic(icon, 40) + "<b>" + label + "</b>"); }
  function tile2(a, icon, label, color, id) { return act(a, id, "pt-tile2 " + color, "<b>" + label + "</b>" + cic(icon, 36)); }
  function overviewSheet() {
    var n = names();
    var html = ["aku", "dia"].map(function (who) {
      var v = where(who), sub;
      if (v) sub = (who === "dia" && v.at ? ago(v.at) + " · " : "") + esc(address(v) || v.lat.toFixed(4) + ", " + v.lng.toFixed(4));
      else sub = who === "dia" ? "Belum membagikan lokasi" : sharing() ? "Mencari lokasi…" : "Bagikan lokasi masih mati";
      return act("orang", who, "pt-card pt-row pt-full", avatar(who, 44) + '<span class="pt-grow"><b>' + esc(n[who]) + "</b><small>" + sub + "</small></span>" +
        (v && v.batt != null ? '<span class="pt-baterai">' + battery(v) + "</span>" : ic("next", 18)));
    }).join("");
    if (!sharing()) html += big_("share", "Nyalakan bagikan lokasi");
    else if (!where("dia")) html += "<small class=\"pt-center\">Di HP pasangan: gabung kode yang sama, isi sandi peta yang sama, lalu nyalakan bagikan lokasi.</small>";
    return html;
  }

  function personSheet() {
    var who = who_, other = who === "dia" ? "aku" : "dia", v = where(who), n = names();
    var w = v ? sky(v) : "";
    var html = '<div class="pt-row pt-who" data-grab>' + avatar(who, 40) + '<b class="pt-name">' + esc(n[who]) + "</b>" +
      (v ? '<span class="pt-weather">' + (w ? w + " " : "") + jam(v.at || Date.now()) + "</span>" : "") + '<span class="pt-grow"></span>' +
      act("who", other, "pt-other", avatar(other, 30), "Lihat " + esc(n[other])) + act("sync", "", "pt-plain", ic("sync", 20), "Muat ulang") + "</div>";
    if (!v) return html + line(esc(n[who]), who === "dia" ? "Belum membagikan lokasi." : sharing() ? "Mencari lokasi…" : "Nyalakan bagikan lokasi dulu.",
      who === "aku" && !sharing() ? act("share", "", "pt-mini", "Nyalakan") : "");
    var c = conf(), at = placeAt(v), addr = address(v), wifi = v.net === "Wi-Fi";
    html += '<div class="pt-status"><span>' + ic("phone", 18) + " " + (v.at ? ago(v.at) : "Baru saja") + "</span>" + battery(v) +
      "<span>" + netIcon(v.net) + " " + esc(wifi ? v.wifi || "Wi-Fi" : v.op || v.net || "–") + "</span></div>" +
      (wifi && v.op ? '<small class="pt-op">Operator: ' + esc(v.op) + "</small>" : "") +
      '<div class="pt-address pt-row"><span class="pt-grow">' + esc(addr || (v.lat.toFixed(5) + ", " + v.lng.toFixed(5))) + (at ? ' (Di <em>' + esc(at.name) + "</em>)" : "") + "</span>" +
      act("go", "tempat", "pt-round", cic("rumah", 22), "Tempat tersimpan") + "</div>";

    var aktif = [view.places.length > 0, c.cepat > 0, c.batt !== 0, c.dekat > 0].filter(Boolean).length;
    var far = where("aku") && where("dia") ? jarak(meter(where("aku"), where("dia"))) : "–";
    function item(p, icon, label, sub, atur) {
      return act("go", p, "pt-guarditem", "<i>" + cic(icon, 28) + "</i><b>" + label + "</b>" + (atur ? '<span class="pt-atur">Atur</span>' : "<small>" + sub + "</small>"));
    }
    html += '<div class="pt-guard"><div class="pt-row"><b class="pt-h">Perlindungan aman</b><span class="pt-badge">' + aktif + '/4 Aktif</span><span class="pt-grow"></span>' +
      act("go", "notif", "pt-plain", ic("bell", 20), "Pemberitahuan") + "</div>" +
      (c.status !== 0 && v.sejak ? '<small>Di ' + esc(at ? at.name : "titik ini") + " selama " + lama(v.sejak) + " | " + jam(v.sejak) + "</small>" : "") +
      '<div class="pt-inner"><div class="pt-grid4">' +
      item("tempat", "rumah", "Tempat", view.places.length + " disimpan", !view.places.length) +
      item("cepat", "mobil", "Kecepatan", c.cepat + " km/j", !(c.cepat > 0)) +
      item("aman", "baterai", "Baterai", c.batt === 0 ? "Mati" : "Aktif") +
      item("dekat", "pin", "Terdekat", far) +
      "</div>" + act("go", "aman", "pt-custom", "Kustomisasi Perlindungan ›") + "</div></div>" +
      '<div class="pt-tiles2">' + tile2("street", "jalan", "Tampilan Jalan", "yellow") + tile2("go", "sejarah", "Sejarah sepanjang hari", "peach", "sejarah") +
      tile2("go", "tidur", "Laporan tidur", "blue", "tidur") + tile2("go", "laporan", "Laporan harian", "green", "harian") + "</div>" +
      '<b class="pt-h">Riwayat Lokasi</b><div class="pt-datebar">• ' + new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "short" }) + " Hari ini</div>" + timeline(who, ymd(Date.now()), 8);
    return html;
  }
  function timeline(who, d, max) {
    var list = history(who).filter(function (h) { return ymd(h.t) === d; }).slice(0, max);
    if (!list.length) return '<small>Belum ada riwayat. Riwayat tercatat di HP ini selama Withlis terbuka.</small>';
    return list.map(function (h) {
      var p = placeAt(h);
      return act("jejak", h.t, "pt-tl", '<span class="pt-time">' + jam(h.t) + '</span><span class="pt-card pt-row pt-grow"><span class="pt-sq">' + cic(p ? "rumah" : "pin", 22) +
        '</span><span class="pt-grow"><b>' + esc(p ? p.name : "Titik lokasi") + "</b><small>" + esc(address(h) || "") + "</small></span></span>");
    }).join("");
  }
  function svg(cls, isi) {
    return '<svg class="pt-ic ' + cls + '" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + isi + "</svg>";
  }
  function battery(v) {
    var ada = v.batt != null, cas = v.cas === 1, lemah = !cas && ada && v.batt <= 20;
    var lebar = cas ? 12 : ada ? Math.max(1.5, 12 * Math.min(100, v.batt) / 100) : 0;
    var isi = '<rect x="2" y="7" width="17" height="10" rx="2.5"/><path d="M22 10.5v3"/>' +
      (ada ? '<rect class="pt-isi" x="4.5" y="9.5" width="' + lebar.toFixed(1) + '" height="5" rx="1" fill="currentColor" stroke="none"/>' : "") +
      (cas ? '<path class="pt-petir" d="M11.5 4.5 7.5 13h3.5l-1.5 6.5 5-9h-3.5z" fill="currentColor" stroke="#fff" stroke-width="1"/>' : "");
    return '<span class="' + (cas ? "pt-cas" : lemah ? "pt-lemah" : "") + '">' + svg("", isi) + " " +
      (ada ? Number(v.batt) + "%" + (cas ? " · Dicas" : "") : "–") + "</span>";
  }
  function netIcon(net) {
    if (!net) return '<i class="pt-net mati">' + ic("signal", 18) + "</i>";
    return '<i class="pt-net">' + svg("pt-loop", net === "Wi-Fi"
      ? '<circle class="l1" cx="12" cy="19" r="1.2" fill="currentColor"/><path class="l2" d="M9 15.5a4.5 4.5 0 0 1 6 0"/><path class="l3" d="M5.8 12a9 9 0 0 1 12.4 0"/><path class="l4" d="M2.5 8.5a14 14 0 0 1 19 0"/>'
      : '<path class="l1" d="M4 19v-2"/><path class="l2" d="M9 19v-6"/><path class="l3" d="M14 19V9"/><path class="l4" d="M19 19V5"/>') + "</i>";
  }

  /* ---------- halaman ---------- */
  var IKON_NAMA = ["Bawaan","Rumah","Sekolah","Tempat Kerja","Bandara","Stasiun","Supermarket","Minimarket","Olahraga","Minuman","Kopi","Bar","Restoran","Pantai","Konser","Taman","Museum","Hiburan"];
  var ICONS = ["📍","🏠","🏫","💼","✈️","🚉","🛒","🏪","🏋️","🥤","☕","🍸","🍽️","🏖️","🎤","🌳","🏛️","🎡"];
  var TRAIL = { "": "Mati", "❄️": "Salju", "🫧": "Gelembung", "🌸": "Sakura", "💗": "Hati", "🌈": "Pelangi" };
  var PAGES = {
    lapisan: function () {
      var c = conf();
      function jenis(k, label) { return act("jenis", k, "pt-type" + ((c.peta === "satelit" ? "satelit" : "jalan") === k ? " on" : ""), '<i class="' + k + '"></i><span>' + label + "</span>"); }
      function mode(v, title, sub) {
        var on = (c.latar !== 0) === !!v;
        return act("modelatar", v, "pt-mode" + (on ? " on" : ""), '<span class="pt-grow"><b>' + title + "</b><small>" + sub + '</small></span><i class="pt-radio"></i>');
      }
      var h = top("Peta") + '<b class="pt-h">Jenis peta</b><div class="pt-box pt-tiles2">' + jenis("jalan", "Default") + jenis("satelit", "Satelit") + "</div>" +
        '<b class="pt-h">Peta HD (MapTiler)</b><div class="pt-box"><div class="pt-row"><input id="peta-kunci" type="password" class="ifield pt-grow" autocomplete="off" placeholder="Tempel kunci MapTiler" value="' + esc(c.maptiler || "") + '">' +
        act("kunci", "", "pt-mini", "Simpan") + "</div><small>Disimpan di HP ini saja. Kosongkan lalu simpan untuk peta biasa.</small></div>";
      if (native()) h += '<b class="pt-h">Pilih Mode</b>' + mode(1, "Mode Lanjutan", "Lokasi tetap terkirim di latar belakang saat app ditutup. (Sedikit lebih boros baterai)") +
        mode(0, "Mode Standar", "Lokasi terkirim hanya saat app terbuka. (Hemat baterai)");
      return h + '<b class="pt-h">Real-Time</b><div class="pt-box pt-scroll">' + [["label", "Kecepatan", "mobil"], ["status", "Durasi Singgah", "rumah"], ["lingkar", "Tempat", "pin"], ["garis", "Garis Jarak", "sejarah"]].map(function (x) {
        return act("flip", x[0], "pt-pick" + (c[x[0]] !== 0 ? " on" : ""), "<i>" + cic(x[2], 30) + "</i><span>" + x[1] + "</span>");
      }).join("") + '</div><b class="pt-h">Animasi</b><div class="pt-box pt-scroll">' + Object.keys(TRAIL).map(function (k) {
        return act("jejakan", k, "pt-pick" + ((c.jejak || "") === k ? " on" : ""), "<i>" + (k || "–") + "</i><span>" + TRAIL[k] + "</span>");
      }).join("") + "</div>";
    },
    aman: function () {
      var c = conf(), n = esc(names().dia);
      return top("Perlindungan") + '<div class="pt-hero"><div class="pt-duo">' + avatar("aku", 58) + avatar("dia", 58) + "</div><b>Perlindungan Langsung</b></div>" +
        [["cepat", "mobil", "Peringatan kecepatan", c.cepat > 0 ? "Beri tahu saat " + n + " melebihi " + c.cepat + " km/j" : "Mati"], ["tempat", "rumah", "Peringatan Lokasi", "Beri tahu saat " + n + " tiba atau pergi"],
          ["dekat", "hati", "Peringatan Sekitar", c.dekat > 0 ? "Saat jarak kalian dalam " + c.dekat + " meter" : "Mati"], ["tidur", "tidur", "Peringatan Tidur", (c.tidur || "22:00") + " – " + (c.bangun || "06:00")]].map(function (x) {
          return act("go", x[0], "pt-card pt-row pt-full", cic(x[1], 32) + '<span class="pt-grow"><b>' + x[2] + "</b><small>" + x[3] + "</small></span>" + ic("next", 18));
        }).join("") + line("Peringatan Baterai Lemah", "Beri tahu saat baterai " + n + " di bawah 20%", sw("flip", "batt", c.batt !== 0, "Peringatan baterai")) +
        "<small>Peringatan muncul selama Withlis terbuka.</small>";
    },
    cepat: function () { return slider("Peringatan Kecepatan", "cepat", 40, 160, 10, 100, "km/j", "Beri tahu saat " + esc(names().dia) + " melebihi kecepatan"); },
    dekat: function () { return slider("Peringatan Terdekat", "dekat", 100, 1000, 100, 300, "meter", "Beri tahu saat " + esc(names().dia) + " berada sedekat ini"); },
    tempat: function () {
      return top("") + '<h1 class="pt-h1">Peringatan Lokasi</h1><small class="pt-desc">Tetapkan tempat favorit seperti Rumah, Kantor, atau Sekolah untuk tahu saat pasanganmu tiba atau berangkat.</small>' + act("baru", "", "pt-outline", "⊕ Tambahkan tempat baru") +
        view.places.map(function (x) {
          return '<div class="pt-card pt-row"><span class="pt-sq">' + esc(x.icon || "📍") + '</span>' + act("lihat", x.id, "pt-grow pt-left", "<b>" + esc(x.name) + "</b><small>Radius " + Number(x.r) + " m</small>") +
            act("hapus", x.id, "pt-mini", "Hapus") + "</div>";
        }).join("");
    },
    tambah: function () {
      if (!pending) return top("Menambahkan Tempat") + "<small>Peta belum siap.</small>";
      return top("Menambahkan <em>Tempat</em>") + '<div class="pt-row">' + act("pilihikon", "", "pt-fab", esc(pending.icon), "Pilih ikon") +
        '<input id="peta-nama" class="ifield pt-grow" maxlength="40" placeholder="Nama tempat" value="' + esc(pending.name) + '"></div>' +
        (pending.pilih ? '<div class="pt-grid3">' + ICONS.map(function (i, k) { return act("ikon", i, "pt-ikon" + (i === pending.icon ? " on" : ""), "<i>" + i + "</i><span>" + IKON_NAMA[k] + "</span>"); }).join("") + "</div>" : "") +
        "<small>Geser peta kecil sampai pin ada di tempatnya.</small>" + '<div class="pt-minimap"><div id="peta-mini"></div><span>📍</span></div>' +
        '<div class="pt-row"><input type="range" class="pt-grow" min="100" max="1500" step="50" data-range="r" value="' + pending.r + '" aria-label="Radius"><b id="peta-val">' + pending.r + " m</b></div>" +
        line("Kabari saat tiba", "", sw("ptiba", "", pending.tiba, "Tiba")) + line("Kabari saat pergi", "", sw("ppergi", "", pending.pergi, "Pergi")) + big_("simpantempat", "Simpan");
    },
    tidur: function () {
      var c = conf(), d = view.locs.dia, mins = function (t) { var a = t.split(":"); return a[0] * 60 + +a[1]; };
      var a = mins(c.tidur || "22:00"), len = (mins(c.bangun || "06:00") - a + 1440) % 1440;
      return top("Jadwal Tidur") + '<div class="pt-clock" style="background:conic-gradient(from ' + (a / 4) + "deg,var(--primary) " + (len / 4) + 'deg,var(--muted-bg-3) 0)"><span><b>' + Math.floor(len / 60) + " j " + (len % 60) + ' m</b><small>Durasi</small></span></div>' +
        line("Waktu tidur", "", '<input type="time" data-jam="tidur" class="ifield" style="width:auto" value="' + esc(c.tidur || "22:00") + '">') +
        line("Waktu bangun", "", '<input type="time" data-jam="bangun" class="ifield" style="width:auto" value="' + esc(c.bangun || "06:00") + '">') +
        line("Ingatkan aku", "Saat jam tidur, selama app terbuka", sw("flip", "ingattidur", !!c.ingattidur, "Ingatkan tidur")) +
        line("Jadwal " + esc(names().dia), d && d.tidur ? esc(d.tidur) + " – " + esc(d.bangun) : "Belum dibagikan");
    },
    harian: function () {
      return top("Laporan Harian") + ["dia", "aku"].map(function (w) {
        var list = history(w).filter(function (h) { return ymd(h.t) === ymd(Date.now()); }), m = 0, seen = [];
        list.forEach(function (h, i) { if (i) m += meter(h, list[i - 1]); var p = placeAt(h); if (p && seen.indexOf(p.name) < 0) seen.push(p.name); });
        return '<div class="pt-card">' + '<div class="pt-row">' + avatar(w, 34) + "<b>" + esc(names()[w]) + '</b></div><div class="pt-grid3">' +
          "<span><b>" + jarak(m) + "</b><small>Perjalanan</small></span><span><b>" + seen.length + "</b><small>Tempat</small></span><span><b>" + (list.length ? jam(list[list.length - 1].t) : "–") + "</b><small>Mulai tercatat</small></span></div>" +
          (seen.length ? "<small>" + esc(seen.join(", ")) + "</small>" : "") + "</div>";
      }).join("") + "<small>Dihitung dari titik yang tercatat di HP ini.</small>";
    },
    sejarah: function () {
      var h = top("Sejarah " + esc(names()[who_])) + '<div class="pt-days">', i, t, k;
      for (i = 6; i >= 0; i--) {
        t = new Date(Date.now() - i * 86400000); k = ymd(t);
        h += act("hari", k, "pt-day" + (k === (day || ymd(Date.now())) ? " on" : ""), "<small>" + t.toLocaleDateString("id-ID", { weekday: "narrow" }) + "</small><b>" + t.getDate() + "</b>");
      }
      return h + "</div>" + big_("putar", "▶ Putar ulang di peta") + timeline(who_, day || ymd(Date.now()), 60) + act("hapusriwayat", "", "pt-mini", "Hapus riwayat");
    },
    izin: function () {
      var n = native(), rows = [["izinlokasi", "pin", "Lokasi", 'Pilih "Sepanjang waktu" dan lokasi presisi.', n ? n.petaAllowed() : false],
        ["izinnotif", "bell", "Pemberitahuan", "Peringatan tentang lokasi pasanganmu.", n && n.notifPermission ? n.notifPermission() === "granted" : false]];
      if (n && n.requestBatteryExempt) rows.push(["izinbaterai", "batt", "Optimasi baterai", "Supaya status tetap tersinkron.", n.batteryExempt()]);
      return top("Aktifkan izin") + rows.map(function (x) {
        return act(x[0], "", "pt-card pt-row pt-full", '<span class="ink-primary">' + ic(x[1], 24) + "</span>" + '<span class="pt-grow"><b>' + x[2] + "</b><small>" + x[3] + "</small></span>" + (x[4] ? "<small>Aktif</small>" : ic("next", 18)));
      }).join("") + line("Bagikan lokasiku", "Pasanganmu bisa melihat posisimu. Bisa dimatikan kapan saja.", sw("share", "", sharing(), "Bagikan lokasi")) + big_("back", "Lanjut");
    },
    notif: function () {
      var a = alerts();
      set("withlis.peta.notif", JSON.stringify(a.map(function (x) { x.baru = 0; return x; })));
      return top("Pemberitahuan") + (a.length ? a.map(function (x) { return line(esc(x.text), ago(x.t)); }).join("") : "<small>Belum ada pemberitahuan.</small>");
    }
  };
  function pct(v, a, b) { return Math.max(1, Math.round((v - a) / (b - a) * 100)); }
  function slider(title, key, min, max, step, def, unit, sub) {
    var c = conf(), val = c[key] > 0 ? c[key] : def;
    return top(title) + '<small class="pt-center">' + sub + '</small><div class="pt-gauge"><svg viewBox="0 0 200 120" aria-hidden="true"><path d="M20 110a80 80 0 0 1 160 0" fill="none" stroke="#e6e6ec" stroke-width="16" stroke-linecap="round"/><path id="peta-arc" d="M20 110a80 80 0 0 1 160 0" fill="none" stroke="#4cc261" stroke-width="16" stroke-linecap="round" pathLength="100" stroke-dasharray="' + pct(val, min, max) + ' 100"/></svg><b id="peta-val">' + val + "</b><small>" + unit + "</small></div>" +
      '<input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-range="' + key + '" aria-label="' + title + '">' +
      big_("simpanbatas", "Simpan", key) + (c[key] > 0 ? act("matikan", key, "pt-mini", "Matikan peringatan") : '<small class="pt-center">Peringatan belum aktif.</small>');
  }

  /* ---------- kerangka ---------- */
  var CSS = [
    "#peta{position:fixed;inset:0;z-index:35;--card:#fff;--app-bg:#f7f7fa;--app-fg:#1c1c22;--muted:#8b8b95;--muted-bg-3:#f1f1f5;--outline-variant:#e8e8ee;--primary:#8b6cf6;--on-primary:#fff;background:var(--app-bg);color:var(--app-fg);color-scheme:light}",
    "#peta-map{position:absolute;inset:0;z-index:0;isolation:isolate}#peta button{font:inherit;color:inherit;cursor:pointer;border:0;background:none;padding:0}#peta b{font-size:14px}#peta small{display:block;font-size:11px;color:var(--muted);font-weight:400}#peta em{font-style:normal;color:var(--primary)}",
    "#peta input[type=range]{width:100%;accent-color:var(--primary)}.pt-ic{flex:none;vertical-align:middle}",
    ".pt-top{position:absolute;z-index:2;left:12px;right:12px;top:calc(10px + var(--wl-system-inset-top,0px));display:flex;flex-direction:column;gap:10px;pointer-events:none}.pt-top>*,#peta .pt-top button{pointer-events:auto}",
    "#peta .pt-fab{width:40px;height:40px;flex:none;border-radius:14px;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.14);display:inline-flex;align-items:center;justify-content:center;position:relative}.pt-fab em{position:absolute;top:5px;right:6px;width:8px;height:8px;border-radius:8px;background:#ff4d5e}",
    ".pt-days-pill{background:#fff;border:2.5px solid #ffc2da;border-radius:14px;padding:3px 16px;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,.1)}#peta .pt-days-pill small{color:var(--app-fg)}#peta .pt-days-pill b{font-size:15px}",
    ".pt-title-top{font-size:17px;font-weight:700}.pt-side{align-self:flex-end;display:flex;flex-direction:column;gap:10px}",
    ".pt-sheet{position:absolute;z-index:3;left:0;right:0;bottom:0;max-height:46%;display:flex;flex-direction:column;background:#fff;border-radius:22px 22px 0 0;box-shadow:0 -4px 20px rgba(0,0,0,.12);transition:max-height .25s ease,height .25s ease}",
    ".pt-sheet.big{height:calc(100% - 62px - var(--wl-system-inset-top,0px));max-height:none}.pt-sheet.low{max-height:120px}.pt-sheet.nav.low .pt-body{display:none}.pt-sheet.drag{transition:none;max-height:none}.pt-sheet.nav{padding-bottom:calc(84px + var(--wl-system-inset-bottom,0px))}",
    "#peta .pt-handle{flex:none;height:24px;touch-action:none;display:flex;align-items:center;justify-content:center}.pt-handle i{width:38px;height:4px;border-radius:4px;background:#d6d6de}.pt-who{touch-action:none}",
    ".pt-body{overflow:auto;overscroll-behavior:contain;padding:3px 14px calc(14px + var(--wl-system-inset-bottom,0px));display:flex;flex-direction:column;gap:12px}.pt-body>*,.pt-page>*{flex:none}.pt-sheet.nav .pt-body{padding-bottom:8px}",
    ".pt-page{position:absolute;z-index:6;inset:0;overflow:auto;background:var(--app-bg);padding:calc(10px + var(--wl-system-inset-top,0px)) 16px calc(24px + var(--wl-system-inset-bottom,0px));display:flex;flex-direction:column;gap:12px}.pt-page.in{animation:ptIn .22s ease}@keyframes ptIn{from{transform:translateX(30px);opacity:0}}",
    ".pt-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.pt-head h2{font-size:18px;font-weight:700}.pt-h{display:block;font-size:16px!important;font-weight:700}.pt-h1{font-size:24px;font-weight:800}.pt-desc{font-size:13px!important;line-height:1.5}",
    ".pt-row{display:flex;align-items:center;gap:10px}.pt-grow{flex:1;min-width:0}#peta .pt-left{text-align:left}#peta .pt-full{width:100%;text-align:left}.pt-center{text-align:center}.pt-title{display:block;margin-top:4px}",
    ".pt-name{font-size:16px!important}.pt-weather{display:inline-flex;align-items:center;gap:4px;background:var(--muted-bg-3);border-radius:99px;padding:4px 10px;font-size:12px;font-weight:700}#peta .pt-other{opacity:.65}#peta .pt-plain{display:inline-flex;padding:4px}",
    ".pt-status{display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:700}.pt-status>span{display:flex;align-items:center;gap:5px;min-width:0;white-space:nowrap;overflow:hidden}.pt-net{display:inline-flex;color:var(--primary)}.pt-op{text-align:right;margin-top:-8px}",
    ".pt-address{padding:12px;border-radius:16px;font-size:12px;color:#5d5d68;background:linear-gradient(115deg,#f1f1f5 60%,#e3f4e6)}#peta .pt-round{width:34px;height:34px;flex:none;border-radius:99px;background:#fff;display:flex;align-items:center;justify-content:center}",
    ".pt-guard{background:linear-gradient(#fff0f7,#ffe3f1);border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:8px}.pt-badge{background:#e9ddff;color:#7a55e8;border-radius:7px;padding:2px 7px;font-size:11px;font-weight:700}",
    ".pt-inner{background:#ffd3ea;border-radius:16px;padding:10px 4px 4px;margin:0 -6px}.pt-grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}#peta .pt-guarditem{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:4px}.pt-guarditem i{width:46px;height:46px;border-radius:99px;background:#fff;display:flex;align-items:center;justify-content:center}#peta .pt-guarditem b{font-size:12px}",
    ".pt-atur{background:#1c1c22;color:#fff;border-radius:99px;padding:2px 14px;font-size:11px;font-weight:700}#peta .pt-custom{display:block;width:100%;border-top:1px solid rgba(0,0,0,.07);margin-top:10px;padding:9px;font-size:12px;color:#8b6877}",
    ".pt-tiles4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}#peta .pt-tile4{border-radius:16px;padding:12px 4px 10px;display:flex;flex-direction:column;align-items:center;gap:6px}#peta .pt-tile4 b{font-size:12px}",
    ".pt-tiles2{display:grid;grid-template-columns:1fr 1fr;gap:10px}#peta .pt-tile2{border-radius:16px;padding:12px;min-height:62px;display:flex;align-items:center;justify-content:space-between;gap:6px;text-align:left}#peta .pt-tile2 b{font-size:12px}",
    "#peta .blue{background:#d6f0ff}#peta .violet{background:#e4e0ff}#peta .pink{background:#ffdcee}#peta .yellow{background:#fff0b8}#peta .peach{background:#ffe2d2}#peta .green{background:#d7f5dd}",
    ".pt-datebar{background:#efecff;color:#6f62b5;font-size:11px;padding:6px 12px;border-radius:8px}#peta .pt-tl{display:flex;align-items:center;gap:8px;width:100%;text-align:left}.pt-time{font-size:11px;font-weight:700;width:40px;flex:none}",
    ".pt-sq{width:38px;height:38px;flex:none;border-radius:12px;background:#ffe0ee;display:flex;align-items:center;justify-content:center;font-size:20px}",
    ".pt-card{background:#fff;border:1px solid var(--outline-variant);border-radius:16px;padding:12px}.pt-box{background:var(--muted-bg-3);border-radius:16px;padding:10px}.pt-scroll{display:flex;gap:6px;overflow-x:auto}",
    "#peta .pt-pick{flex:none;width:68px;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:10.5px}.pt-pick i{width:52px;height:52px;border-radius:14px;background:#fff;border:2px solid transparent;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:24px}.pt-pick.on i{border-color:var(--primary)}",
    "#peta .pt-type{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12px}.pt-type i{display:block;width:100%;height:62px;border-radius:12px;border:2.5px solid transparent}.pt-type i.jalan{background:linear-gradient(135deg,#bfe9c8,#f4f2ea 55%,#a9d6f3)}.pt-type i.satelit{background:linear-gradient(135deg,#2f4a2c,#6b6a52 55%,#24405a)}.pt-type.on i{border-color:var(--primary)}#peta .pt-type.on span{color:var(--primary)}",
    "#peta .pt-mode{display:flex;align-items:center;gap:10px;text-align:left;width:100%;background:#fff;border:1.5px solid var(--outline-variant);border-radius:16px;padding:13px}#peta .pt-mode.on{border-color:var(--primary)}.pt-radio{width:18px;height:18px;flex:none;border-radius:99px;border:2px solid #c9c9d2}.pt-mode.on .pt-radio{border:6px solid var(--primary)}",
    ".pt-banner{display:flex;align-items:center;gap:8px;background:#fff;border-radius:14px;padding:8px 8px 8px 14px;font-size:12px;box-shadow:0 2px 10px rgba(0,0,0,.12)}#peta .pt-mini{border-radius:99px;padding:6px 14px;background:var(--primary);color:#fff;font-size:12px;font-weight:700;align-self:center}",
    "#peta .pt-primary{border-radius:99px;padding:14px;background:var(--primary);color:#fff;font-weight:700}#peta .pt-outline{border:2px solid var(--primary);border-radius:14px;padding:12px;color:var(--primary);font-weight:700;background:#fff}",
    ".pt-sw{width:46px;height:28px;flex:none;border-radius:99px}#peta .pt-sw{background:#d6d6de;padding:3px}#peta .pt-sw.on{background:var(--primary)}.pt-sw i{display:block;width:22px;height:22px;border-radius:99px;background:#fff;transition:transform .15s}.pt-sw.on i{transform:translateX(18px)}",
    ".pt-grid3{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;gap:8px;margin:6px 0}#peta .pt-ikon{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 4px;border-radius:14px;background:#fff;border:2px solid var(--outline-variant);font-size:11px}#peta .pt-ikon.on{border-color:var(--primary)}.pt-ikon i{font-style:normal;font-size:24px}",
    ".pt-ava{display:inline-flex;flex:none;overflow:hidden;border-radius:99px;align-items:center;justify-content:center;color:#fff;font-weight:700;border:3px solid}.pt-ava img{width:100%;height:100%;object-fit:cover}.pt-aku{background:#8b6cf6;border-color:#fff;box-shadow:0 0 0 2px #8b6cf6}.pt-dia{background:#ff6f9c;border-color:#fff;box-shadow:0 0 0 2px #ff6f9c}",
    ".pt-hero{display:flex;flex-direction:column;align-items:center;gap:10px;padding:18px;border-radius:22px;background:radial-gradient(circle at 50% 30%,#ffb7d8,#f1ddff 65%,#f7f7fa)}.pt-duo{display:flex;gap:6px}",
    ".pt-gauge{align-self:center;position:relative;width:240px;text-align:center}.pt-gauge svg{display:block;width:100%}#peta .pt-gauge b{display:block;margin-top:-62px;font-size:42px}",
    ".pt-clock{align-self:center;width:200px;height:200px;border-radius:999px;display:flex;align-items:center;justify-content:center}.pt-clock span{width:150px;height:150px;border-radius:999px;background:var(--app-bg);display:flex;flex-direction:column;align-items:center;justify-content:center}#peta .pt-clock b{font-size:24px}",
    ".pt-days{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}#peta .pt-day{border-radius:14px;background:#fff;padding:6px 0}#peta .pt-day.on{background:var(--primary);color:#fff}#peta .pt-day.on small{color:#fff}",
    ".pt-net.mati{opacity:.35}.pt-loop>*{animation:ptLoop 1.6s ease-in-out infinite}.pt-loop .l2{animation-delay:.2s}.pt-loop .l3{animation-delay:.4s}.pt-loop .l4{animation-delay:.6s}@keyframes ptLoop{0%,100%{opacity:.25}35%,60%{opacity:1}}.pt-cas{color:#2fae5b}.pt-cas .pt-isi{transform-box:fill-box;transform-origin:left;animation:ptIsi 1.8s ease-in-out infinite}@keyframes ptIsi{0%{transform:scaleX(.25)}75%,100%{transform:scaleX(1)}}.pt-cas .pt-isi{opacity:.65}.pt-cas .pt-petir{animation:ptCas 1.2s ease-in-out infinite}@keyframes ptCas{50%{opacity:.45}}.pt-lemah{color:#ff4d5e}",
    ".pt-minimap{position:relative;height:190px;border-radius:18px;overflow:hidden;isolation:isolate}#peta-mini{position:absolute;inset:0}.pt-minimap>span{position:absolute;left:50%;top:50%;transform:translate(-50%,-100%);font-size:28px;z-index:1000;pointer-events:none}",
    ".pt-lbl{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;background:#fff;color:#1c1c22;border-radius:8px;padding:3px 9px;font-size:11px;font-weight:700;box-shadow:0 1px 6px rgba(0,0,0,.2)}.pt-lbl.jarak{background:#a28bf8;color:#fff;border-radius:99px}",
    "#peta-cuaca{position:absolute;z-index:1;left:0;right:0;top:0;height:55%;overflow:hidden;pointer-events:none}#peta-cuaca i{position:absolute;display:block}",
    ".fx-sun{width:220px;height:220px;right:-50px;top:-10px;border-radius:999px;background:radial-gradient(circle,rgba(253,224,90,.55),rgba(253,230,138,0) 70%);animation:fxSun 3s ease-in-out infinite}@keyframes fxSun{50%{transform:scale(1.18);opacity:.75}}",
    ".fx-cloud{left:-120px;width:110px;height:34px;border-radius:99px;background:rgba(255,255,255,.75);box-shadow:0 2px 10px rgba(110,125,150,.25);animation:fxCloud 28s linear infinite}.fx-cloud:after{content:'';position:absolute;left:40px;top:-14px;width:54px;height:32px;border-radius:99px;background:inherit}@keyframes fxCloud{to{transform:translateX(calc(100vw + 260px))}}",
    ".fx-rain{top:-20px;width:1.6px;height:17px;border-radius:2px;background:rgba(59,130,246,.55);rotate:20deg;animation:fxRain 1s linear infinite}@keyframes fxRain{to{transform:translateY(60vh)}}",
    ".fx-flash{inset:0;background:#fff;opacity:0;animation:fxFlash 4s linear infinite}@keyframes fxFlash{0%,92%,100%{opacity:0}94%{opacity:.35}}@media (prefers-reduced-motion:reduce){#peta-cuaca{display:none}}",
    ".pt-duopill{display:flex;align-items:center;gap:7px;background:#fff;border-radius:99px;padding:5px 7px;box-shadow:0 3px 14px rgba(0,0,0,.16)}.pt-duopill>i{width:22px;border-top:3px dotted #ff8fb4}.pt-duopill>span{text-align:center;line-height:1.15}#peta .pt-duopill b{display:block;font-size:13px}.pt-off{opacity:.4;filter:grayscale(1)}.pt-baterai{font-size:12px;font-weight:700;white-space:nowrap}",
    "@keyframes petaDenyut{from{transform:scale(1);opacity:.4}to{transform:scale(1.8);opacity:0}}@keyframes petaJejak{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(34px)}}"
  ].join("");

  function page() { var m = location.hash.match(/^#\/?peta\/?(\w*)/); return m ? m[1] : ""; }
  function go(p) { location.hash = "#/peta" + (p ? "/" + p : ""); }

  function shell() {
    var style = document.createElement("style"); style.textContent = CSS; document.head.appendChild(style);
    root = document.createElement("div");
    root.id = "peta";
    root.innerHTML = '<div id="peta-map"></div><div id="peta-cuaca" aria-hidden="true"></div><div id="peta-atas" class="pt-top"></div>' +
      '<section id="peta-sheet" class="pt-sheet">' + act("besar", "", "pt-handle", "<i></i>", "Perbesar panel") + '<div id="peta-panel" class="pt-body"></div></section>' +
      '<div id="peta-page"></div><div id="peta-nav"></div>';
    document.body.appendChild(root);
    root.addEventListener("click", click);
    root.addEventListener("change", function (e) {
      var j = e.target.getAttribute("data-jam");
      if (j) { setConf(j, e.target.value); send(true); renderPage(); }
    });
    root.addEventListener("input", function (e) {
      var k = e.target.getAttribute("data-range");
      if (e.target.id === "peta-nama" && pending) pending.name = e.target.value;
      if (!k) return;
      if (k === "r" && pending) { pending.r = Number(e.target.value); if (miniRing) miniRing.setRadius(pending.r); }
      $("peta-val").textContent = e.target.value + (k === "r" ? " m" : "");
      if ($("peta-arc")) $("peta-arc").setAttribute("stroke-dasharray", pct(+e.target.value, +e.target.min, +e.target.max) + " 100");
    });
    /* geser panel: ikut jari, lalu menempel di posisi kecil / setengah / penuh */
    var sheet = root.querySelector("#peta-sheet"), y = null, h0 = 0, moved = false;
    sheet.addEventListener("pointerdown", function (e) {
      var t = e.target;
      if (!t.closest(".pt-handle") && (!t.closest("[data-grab]") || t.closest("button"))) return;
      y = e.clientY; h0 = sheet.offsetHeight; moved = false;
      /* Tangkap pointer pada handle, bukan sheet: target klik tetap handle. */
      var capture = t.closest(".pt-handle") || t.closest("[data-grab]") || sheet;
      if (capture && capture.setPointerCapture) { try { capture.setPointerCapture(e.pointerId); } catch (err) {} }
    });
    sheet.addEventListener("pointermove", function (e) {
      if (y === null || Math.abs(e.clientY - y) < 6) return;
      moved = true; sheet.classList.add("drag");
      sheet.style.height = Math.max(90, Math.min(root.clientHeight - 62, h0 + y - e.clientY)) + "px";
    });
    function done() {
      if (y === null) return;
      y = null;
      if (!moved) return;
      var h = sheet.offsetHeight / root.clientHeight;
      big = page() === "lokasi" && !!where(who_) && h > 0.62; low = !big && h < 0.28;
      sheet.style.height = ""; sheet.classList.remove("drag");
      sizeSheet();
    }
    sheet.addEventListener("pointerup", done);
    sheet.addEventListener("pointercancel", done);
    sheet.querySelector(".pt-handle").addEventListener("click", function (e) {
      e.stopPropagation();
      if (moved) { moved = false; return; }
      if (low) low = false; else if (page() === "lokasi") big = !big && !!where(who_); else low = true;
      sizeSheet();
    });
  }
  function sizeSheet() {
    $("peta-sheet").classList.toggle("big", big && page() === "lokasi");
    $("peta-sheet").classList.toggle("low", low);
    chrome();
    setTimeout(function () { if (fitted !== "geser") fitted = false; draw(); }, 280);
  }
  function fill(el, html) {
    if (el._h === html && el.firstChild) return;
    el._h = html; el.innerHTML = html;
  }
  function badge() {
    if (!root) return;
    var b = root.querySelector('[data-id="notif"]');
    if (b && alerts().some(function (a) { return a.baru; }) && !b.querySelector("em")) b.appendChild(document.createElement("em"));
  }

  function duo() {
    var a = where("aku"), d = where("dia");
    return '<div class="pt-duopill">' + avatar("aku", 34) + '<i></i><span><b>' + (a && d ? jarak(meter(a, d)) : "♥") + "</b><small>" + days() + " hari</small></span><i></i>" +
      '<span class="' + (d ? "" : "pt-off") + '">' + avatar("dia", 34) + "</span></div>";
  }

  function chrome() {
    var p = page(), detail = p === "lokasi", n = names();
    var bell = act("go", "notif", "pt-fab", ic("bell"), "Pemberitahuan");
    fill($("peta-atas"), '<div class="pt-row" style="justify-content:space-between">' +
      (detail ? fab("back", "back", "Kembali") : fab("go", "shield", "Perlindungan", "aman")) +
      (detail ? '<span class="pt-title-top">' + (big ? "Lokasi" : "") + "</span>" : duo()) + bell + "</div>" + (big && detail ? "" : banner()) +
      '<div class="pt-side">' + fab("go", "layers", "Jenis peta", "lapisan") + fab("pusat", "target", "Pusatkan") +
      (detail ? fab("street", "eye", "Tampilan jalan") : "") + "</div>" + (alerts().some(function (a) { return a.baru; }) ? "<!--baru-->" : ""));
    badge();
    var sheet = $("peta-sheet"), panel = $("peta-panel");
    sheet.classList.toggle("nav", !detail);
    sheet.classList.toggle("big", big && detail);
    var nav = detail || !window.Screens || !Screens.bottomNav ? "" : Screens.bottomNav("peta");
    if ($("peta-nav").getAttribute("data-on") !== (nav ? "1" : "0")) { $("peta-nav").innerHTML = nav; $("peta-nav").setAttribute("data-on", nav ? "1" : "0"); $("peta-nav").style.cssText = "position:relative;z-index:4"; }
    if (!window.crypto || !crypto.subtle) { panel.textContent = "Peta butuh koneksi https."; return; }
    if (!get(PASS)) { if (!$("peta-pass")) panel.innerHTML = gate(); return; }
    var scroll = panel.scrollTop;
    fill(panel, detail ? personSheet() : overviewSheet());
    panel.scrollTop = scroll;
  }

  var mini = null, miniRing = null;
  function renderPage() {
    var p = page(), box = $("peta-page"), fn = PAGES[p];
    if (mini) { mini.remove(); mini = miniRing = null; }
    if (!fn) { box.className = ""; box.innerHTML = ""; shownPage = p; return; }
    var scroll = box.scrollTop, baru = shownPage !== p;
    box.className = "pt-page" + (baru ? " in" : "");
    box.innerHTML = fn();
    box.scrollTop = baru ? 0 : scroll;
    shownPage = p;
    if (p === "tambah" && pending && window.L) {
      mini = L.map($("peta-mini"), { zoomControl: false, attributionControl: false }).setView([pending.lat, pending.lng], 16);
      base(mini, "jalan", { maxZoom: 19 });
      miniRing = L.circle([pending.lat, pending.lng], { radius: pending.r, color: "#8E5BB5", weight: 1 }).addTo(mini);
      mini.on("move", function () { var c = mini.getCenter(); pending.lat = c.lat; pending.lng = c.lng; miniRing.setLatLng(c); });
    }
  }

  function face(who) {
    var v = where(who), c = conf(), color = who === "aku" ? "#8E5BB5" : "#E0567A", e = c.jejak;
    var lbl = c.label !== 0 && v.kmj >= 2 ? Number(v.kmj) + " km/j" : c.status !== 0 && v.sejak && Date.now() - v.sejak > 120000 ? "🏠 Tinggal " + lama(v.sejak) : esc(names()[who]) + " ›";
    var trail = e && TRAIL[e] ? [0, 1, 2].map(function (i) {
      return '<span style="position:absolute;left:' + (i * 20) + 'px;top:48px;animation:petaJejak 1.8s ' + (i * 0.6) + 's linear infinite;opacity:0">' + e + "</span>";
    }).join("") : "";
    return L.divIcon({ className: "", iconSize: [54, 54], iconAnchor: [27, 27],
      html: '<span style="position:absolute;inset:0;border-radius:99px;background:' + color + ';animation:petaDenyut 2s infinite"></span>' +
        '<span class="pt-lbl" style="top:-22px">' + lbl + "</span>" + trail + '<span style="position:relative;display:block">' + avatar(who, 54) + "</span>" });
  }

  function draw() {
    if (!root || root.style.display === "none") return;
    /* jangan bangun ulang saat pengguna sedang mengetik */
    var a = document.activeElement;
    if (!(a && root.contains(a) && a.tagName === "INPUT")) chrome();
    effect();
    if (!map || !layer) return;

    var c = conf(), a1 = where("aku"), d = where("dia");
    var p = Store.get().profile, kunci = JSON.stringify([c, view.places, names(), p.photo, p.partnerPhoto, ["aku", "dia"].map(function (w) {
      var v = where(w); return v && [v.lat, v.lng, v.kmj, v.sejak && Date.now() - v.sejak > 120000 && lama(v.sejak)];
    })]);

    /* Rekonsiliasi layer: objek penanda dipakai ulang, bukan clearLayers() setiap refresh. */
    if (layer._kunci !== kunci) {
      layer._kunci = kunci;

      var wantedPlaces = Object.create(null);
      if (c.lingkar !== 0) view.places.forEach(function (x) {
        var id = String(x.id), circle = placeCircles[id];
        wantedPlaces[id] = true;
        if (!circle) {
          circle = L.circle([x.lat, x.lng], { radius: x.r, color: "#8E5BB5", weight: 1, fillOpacity: 0.12 }).addTo(layer);
          placeCircles[id] = circle;
        } else {
          circle.setLatLng([x.lat, x.lng]);
          circle.setRadius(x.r);
          circle.setStyle({ color: "#8E5BB5", weight: 1, fillOpacity: 0.12 });
        }
        circle.bindTooltip(esc((x.icon || "📍") + " " + x.name));
      });
      Object.keys(placeCircles).forEach(function (id) {
        if (!wantedPlaces[id]) {
          layer.removeLayer(placeCircles[id]);
          delete placeCircles[id];
        }
      });

      if (a1 && d && c.garis !== 0) {
        var linePoints = [[a1.lat, a1.lng], [d.lat, d.lng]];
        if (!linePath) linePath = L.polyline(linePoints, { color: "#8E5BB5", weight: 3, dashArray: "6 8" }).addTo(layer);
        else linePath.setLatLngs(linePoints);

        var mid = [(a1.lat + d.lat) / 2, (a1.lng + d.lng) / 2];
        var labelIcon = L.divIcon({ className: "", iconSize: [0, 0], html: '<span class="pt-lbl jarak" style="top:-10px">' + jarak(meter(a1, d)) + "</span>" });
        if (!lineLabel) lineLabel = L.marker(mid, { interactive: false, icon: labelIcon }).addTo(layer);
        else { lineLabel.setLatLng(mid); lineLabel.setIcon(labelIcon); }
      } else {
        if (linePath) { layer.removeLayer(linePath); linePath = null; }
        if (lineLabel) { layer.removeLayer(lineLabel); lineLabel = null; }
      }

      ["aku", "dia"].forEach(function (who) {
        var v = where(who), marker = peopleMarkers[who];
        if (!v) {
          if (marker) { layer.removeLayer(marker); delete peopleMarkers[who]; }
          return;
        }
        var position = [v.lat, v.lng], icon = face(who);
        if (!marker) {
          marker = L.marker(position, { icon: icon }).on("click", function () {
            who_ = who; follow = who; viewKey = "";
            if (page() === "lokasi") draw(); else go("lokasi");
          }).addTo(layer);
          marker._petaIconHtml = icon.options && icon.options.html;
          peopleMarkers[who] = marker;
        } else {
          var current = marker.getLatLng();
          if (current.lat !== v.lat || current.lng !== v.lng) marker.setLatLng(position);
          var iconHtml = icon.options && icon.options.html;
          if (marker._petaIconHtml !== iconHtml) {
            marker.setIcon(icon);
            marker._petaIconHtml = iconHtml;
          }
        }
      });
    }

    if (replay) return;
    var sheet = $("peta-sheet"), bottom = sheet ? sheet.offsetHeight : 0;
    if (follow && where(follow)) {
      var v = where(follow), zoom = fitted ? map.getZoom() : 16;
      var targetKey = JSON.stringify(["follow", follow, v.lat, v.lng, bottom, zoom]);
      if (!fitted || viewKey !== targetKey) {
        map.setView([v.lat, v.lng], zoom, { animate: false });
        map.panBy([0, bottom / 2], { animate: false });
        fitted = true;
        viewKey = JSON.stringify(["follow", follow, v.lat, v.lng, bottom, map.getZoom()]);
      }
    } else if ((a1 || d) && fitted !== "geser" && !follow) {
      var fitMode = a1 && d ? 2 : 1;
      var fitKey = JSON.stringify(["bounds", fitMode, bottom,
        a1 && [a1.lat, a1.lng], d && [d.lat, d.lng]]);
      if (fitted !== fitMode || viewKey !== fitKey) {
        var pts = [a1, d].filter(Boolean).map(function (v) { return [v.lat, v.lng]; });
        map.fitBounds(pts, { paddingTopLeft: [60, 130], paddingBottomRight: [60, bottom + 40], maxZoom: 16, animate: false });
        fitted = fitMode;
        viewKey = fitKey;
      }
    }
  }

  /* Ubin HD: pakai kunci MapTiler milik pengguna (disimpan di HP saja), kalau tidak ada pakai Esri versi tajam.
     Kalau ubin gagal dimuat, pindah ke sumber cadangan supaya peta tetap ada. */
  function base(m, kind, opt) {
    var n = native(), key = conf().maptiler || (n && n.mapKey ? n.mapKey() : "");
    var cadangan = key ? TILES[kind][0] : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
    var url = key ? "https://api.maptiler.com/maps/" + (kind === "satelit" ? "hybrid" : "streets-v2") + "/256/{z}/{x}/{y}{r}." + (kind === "satelit" ? "jpg" : "png") + "?key=" + encodeURIComponent(key) : TILES[kind][0];
    var o = Object.assign({ maxZoom: 19 }, opt);
    if (key) o.attribution = "© MapTiler © OpenStreetMap";
    else { o.detectRetina = true; o.maxNativeZoom = 17; }
    var t = L.tileLayer(url, o).addTo(m), pindah = false;
    t.on("tileerror", function () {
      if (pindah) return;
      pindah = true; t.setUrl(cadangan);
    });
    return t;
  }
  function tiles() {
    if (tile_) tile_.remove();
    var kind = conf().peta === "satelit" ? "satelit" : "jalan";
    tile_ = base(map, kind, { attribution: TILES[kind][1] });
  }

  function endReplay() { if (!replay) return; clearInterval(replay.timer); replay.group.remove(); replay = null; }
  function playReplay() {
    var list = history(who_).filter(function (h) { return ymd(h.t) === (day || ymd(Date.now())); }).reverse();
    if (!map || list.length < 2) return say("Riwayat hari itu belum cukup");
    go("lokasi"); big = false;
    setTimeout(function () {
      endReplay(); sizeSheet();
      var group = L.layerGroup().addTo(map), path = L.polyline([], { color: "#E0567A", weight: 5 }).addTo(group);
      var dot = L.circleMarker([list[0].lat, list[0].lng], { radius: 9, color: "#fff", weight: 3, fillColor: "#E0567A", fillOpacity: 1 }).addTo(group), i = 0;
      map.fitBounds(list.map(function (h) { return [h.lat, h.lng]; }), { padding: [60, 60], paddingBottomRight: [60, $("peta-sheet").offsetHeight + 30] });
      replay = { group: group, timer: setInterval(function () {
        var h = list[i++];
        if (!h) return endReplay();
        path.addLatLng([h.lat, h.lng]); dot.setLatLng([h.lat, h.lng]).bindTooltip(jam(h.t), { permanent: true }).openTooltip();
      }, Math.max(80, Math.min(700, 8000 / list.length))) };
    }, 60);
  }

  function setShare(on) {
    set(SHARE, on ? "1" : "");
    if (on) {
      follow = "aku";
      if (native() && !native().petaAllowed()) native().petaPermission();
      start();
    } else { stop(); Store.setLoc(""); }
    syncNative();
    refresh();
  }

  function click(e) {
    var el = e.target.closest("[data-peta]");
    if (!el) return;
    var a = el.getAttribute("data-peta"), id = el.getAttribute("data-id"), c = conf(), n = native(), x;
    if (a === "back") {
      var p = page();
      go(p === "tambah" ? "tempat" : p && p !== "lokasi" ? (get("withlis.peta.dari") || "") : "");
    } else if (a === "go") { if (page() === "" || page() === "lokasi") set("withlis.peta.dari", page()); go(id); }
    else if (a === "hash") location.hash = id;
    else if (a === "orang") { who_ = follow = id; fitted = false; go("lokasi"); }
    else if (a === "who") { who_ = follow = id; fitted = false; draw(); }
    else if (a === "sync") { send(true); refresh(); say("Memuat ulang…"); }
    else if (a === "pusat") { follow = page() === "lokasi" ? who_ : ""; fitted = false; endReplay(); draw(); }
    else if (a === "street") {
      var v = where(page() === "lokasi" ? who_ : "dia");
      if (!v) return say("Lokasinya belum ada");
      var link = "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" + v.lat + "," + v.lng;
      if (window.WithlisNative) location.href = link; else window.open(link, "_blank", "noopener");
    } else if (a === "pass") {
      var pass = $("peta-pass").value.trim();
      if (pass.length < 6) return say("Minimal 6 huruf");
      set(PASS, pass); document.activeElement.blur(); $("peta-panel").innerHTML = ""; draw(); refresh(); start(); syncNative();
      if (!sharing()) go("izin");
    } else if (a === "repass") { set(PASS, ""); stop(); view = { locs: {}, places: [], salah: false }; draw(); syncNative(); }
    else if (a === "izin") go("izin");
    else if (a === "share") { setShare(!sharing()); renderPage(); }
    else if (a === "izinlokasi") { if (n) n.petaPermission(); else setShare(true); }
    else if (a === "izinnotif") { if (n && n.requestNotifPermission) n.requestNotifPermission(); else if (window.Notification) Notification.requestPermission(); }
    else if (a === "izinbaterai") n.requestBatteryExempt();
    else if (a === "jenis") { setConf("peta", id); if (map) tiles(); renderPage(); }
    else if (a === "kunci") { setConf("maptiler", $("peta-kunci").value.trim()); if (map) tiles(); say("Disimpan"); renderPage(); }
    else if (a === "modelatar") { setConf("latar", Number(id)); syncNative(); renderPage(); }
    else if (a === "flip") { setConf(id, id === "ingattidur" ? (c[id] ? 0 : 1) : (c[id] === 0 ? 1 : 0)); renderPage(); draw(); }
    else if (a === "jejakan") { setConf("jejak", id); renderPage(); draw(); }
    else if (a === "simpanbatas") { setConf(id, Number(root.querySelector('[data-range="' + id + '"]').value)); say("Disimpan"); renderPage(); }
    else if (a === "matikan") { setConf(id, 0); renderPage(); }
    else if (a === "baru") {
      if (!map) return say("Peta belum termuat");
      var at = where("aku") || map.getCenter();
      pending = { name: "", lat: at.lat, lng: at.lng, r: 200, icon: "📍", tiba: 1, pergi: 1 };
      go("tambah");
    } else if (a === "pilihikon") { pending.pilih = !pending.pilih; renderPage(); }
    else if (a === "ikon") { pending.icon = id; pending.pilih = false; renderPage(); }
    else if (a === "ptiba" || a === "ppergi") { var k = a.slice(1); pending[k] = pending[k] ? 0 : 1; renderPage(); }
    else if (a === "simpantempat") {
      var baru = pending;
      baru.name = baru.name.trim();
      if (!baru.name) return say("Isi nama tempatnya");
      delete baru.pilih; pending = null;
      seal(baru).then(function (enc) { Store.addPlace(enc); go("tempat"); });
    } else if (a === "hapus") { if (confirm("Hapus tempat ini?")) { Store.removePlace(id); setTimeout(renderPage, 300); } }
    else if (a === "lihat") {
      x = view.places.filter(function (p) { return p.id === id; })[0];
      if (x && map) { follow = ""; fitted = "geser"; go(""); setTimeout(function () { map.setView([x.lat, x.lng], 16); }, 60); }
    } else if (a === "hari") { day = id; renderPage(); }
    else if (a === "putar") playReplay();
    else if (a === "jejak") {
      x = history().filter(function (p) { return String(p.t) === id; })[0];
      if (x && map) { follow = ""; fitted = "geser"; big = false; go("lokasi"); setTimeout(function () { sizeSheet(); map.setView([x.lat, x.lng], 17); }, 60); }
    } else if (a === "hapusriwayat") { if (confirm("Hapus semua riwayat di HP ini?")) { set("withlis.peta.riwayat", "[]"); renderPage(); } }
  }

  var tile_ = null;
  function show() {
    if (window.Background && typeof Background.pause === "function") Background.pause();
    if (!root) {
      shell();
      var mounted = root;
      loadLeaflet().then(function () {
        if (root !== mounted) return;
        map = L.map($("peta-map"), { zoomControl: false }).setView([-6.9175, 107.6191], 12);
        var hold = function () { follow = ""; fitted = "geser"; viewKey = ""; };
        map.on("dragstart", hold);
        $("peta-map").addEventListener("touchstart", function (e) { if (e.touches.length > 1) hold(); }, { passive: true }); /* cubit */
        $("peta-map").addEventListener("wheel", hold, { passive: true });
        layer = L.layerGroup().addTo(map);
        tiles(); draw(); if (page() === "tambah") renderPage();
      }, function () { say("Peta gagal dimuat, cek internet"); });
    }
    if (root.style.display === "none") { root.style.display = ""; fitted = false; }
    if (get(PASS)) { refresh(); start(); }
    if (page() !== "lokasi") { big = false; if (!page()) follow = ""; endReplay(); }
    if (page() !== shownPage && (page() === "" || page() === "lokasi")) fitted = false;
    if (map) map.invalidateSize();
    draw(); renderPage(); readMine();
  }
  function hide() {
    if (root) {
      endReplay();
      root.style.display = "none";
    }
    if (window.Background && typeof Background.resume === "function") Background.resume();
  }
  function route() { if (/^#\/?peta/.test(location.hash)) show(); else hide(); }

  window.addEventListener("hashchange", route);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) return;
    if (!last) { stop(); start(); }
    if (page() === "izin") renderPage();
  });
  Store.subscribe(function () { refresh(); syncNative(); });
  window.Peta = { sync: syncNative, sharing: sharing, ready: function () { return !!get(PASS); }, conf: conf, setConf: setConf };
  syncNative();
  start();
  refresh();
  route();
})();
