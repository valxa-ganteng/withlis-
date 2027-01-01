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
  var root, map, layer, watch = null, last = null, lastSent = null, timer = null;
  var pending = null, follow = "", fitted = false, inside = {}, cache = {}, view = { locs: {}, places: [], salah: false };
  var who_ = "dia", big = false, shownPage = "", day = "", replay = null;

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
  function alertUser(text) {
    var a = alerts(); a.unshift({ t: Date.now(), text: text, baru: 1 });
    set("withlis.peta.notif", JSON.stringify(a.slice(0, 50)));
    say(text);
    if (window.Notify && Notify.local) Notify.local("Peta Berdua", text);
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
        alertUser(who + (now ? " tiba di " : " pergi dari ") + p.name);
      inside[p.id] = now;
    });
  }
  setInterval(function () {
    var c = conf(), h = new Date(), t = ("0" + h.getHours()).slice(-2) + ":" + ("0" + h.getMinutes()).slice(-2);
    if (c.ingattidur && t === (c.tidur || "22:00") && get("withlis.peta.diingatkan") !== ymd(h)) {
      set("withlis.peta.diingatkan", ymd(h)); alertUser("Waktunya tidur 🌙");
    }
  }, 30000);

  /* ---------- kirim lokasi ---------- */
  function send(force) {
    if (!sharing() || !last || !get(PASS)) return;
    var now = Date.now();
    if (!force && lastSent && now - lastSent.t < 60000 && (now - lastSent.t < 10000 || meter(lastSent, last) < 25)) return;
    var spot = json("withlis.peta.diam", null);
    if (!spot || meter(spot, last) > 100) { spot = { lat: last.lat, lng: last.lng, t: now }; set("withlis.peta.diam", JSON.stringify(spot)); }
    var c = conf(), point = { lat: last.lat, lng: last.lng, kmj: last.kmj, sejak: spot.t, tidur: c.tidur || "22:00", bangun: c.bangun || "06:00" };
    if (navigator.connection && navigator.connection.type) point.net = navigator.connection.type === "wifi" ? "Wi-Fi" : "Data seluler";
    lastSent = { t: now, lat: point.lat, lng: point.lng };
    var battery = navigator.getBattery ? navigator.getBattery().then(function (b) { point.batt = Math.round(b.level * 100); }, function () {}) : Promise.resolve();
    battery.then(function () { return seal(point); }).then(function (enc) {
      if (sharing()) Store.setLoc(enc);
    });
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
    timer = setInterval(function () { send(false); }, 60000);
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
  function where(who) { return who === "aku" && last ? last : view.locs[who]; }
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
      w = weather[k] = { at: Date.now(), text: w ? w.text : "" };
      fetch("https://api.open-meteo.com/v1/forecast?latitude=" + v.lat.toFixed(2) + "&longitude=" + v.lng.toFixed(2) + "&current=weather_code,temperature_2m")
        .then(function (r) { return r.json(); }).then(function (d) {
          var c = d.current.weather_code;
          w.text = (c === 0 ? "☀️" : c <= 48 ? "☁️" : c >= 95 ? "⛈️" : "🌧️") + " " + Math.round(d.current.temperature_2m) + "°";
          draw();
        }).catch(function () {});
    }
    return w.text;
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
  function fab(a, icon, label, id) { return act(a, id, "pt-fab", ms(icon, "text-[22px]"), label); }
  function sw(a, id, on, label) { return act(a, id, "pt-sw" + (on ? " on" : ""), "<i></i>", label); }
  function line(title, sub, right) { return '<div class="pt-card pt-row"><span class="pt-grow"><b>' + title + "</b>" + (sub ? "<small>" + sub + "</small>" : "") + "</span>" + (right || "") + "</div>"; }
  function chip(a, val, now, label) { return act(a, val, "pt-chip" + (String(val) === String(now) ? " on" : ""), label); }
  function big_(a, label, id) { return act(a, id, "pt-primary", label); }
  function top(title, right) { return '<header class="pt-head">' + fab("back", "arrow_back_ios_new", "Kembali") + "<h2>" + title + "</h2>" + (right || '<span style="width:42px"></span>') + "</header>"; }

  function banner() {
    var text = !get(PASS) ? "" : !sharing() ? "Lokasimu belum dibagikan." : native() && !native().petaAllowed() ? 'Izinkan lokasi "Sepanjang waktu".' : "";
    return (view.salah ? '<div class="pt-banner"><span class="pt-grow">Samakan kata sandi peta di dua HP.</span>' + act("repass", "", "pt-mini", "Ganti") + "</div>" : "") +
      (text ? '<div class="pt-banner"><span class="pt-grow">' + text + "</span>" + act("izin", "", "pt-mini", "Buka ›") + "</div>" : "");
  }
  function gate() {
    return '<b class="pt-title">Buat kata sandi peta</b><small>Isi sandi yang SAMA di dua HP (minimal 6 huruf). Dipakai untuk mengunci lokasi.</small>' +
      '<input id="peta-pass" class="ifield" type="password" autocomplete="off" placeholder="Kata sandi peta">' + big_("pass", "Simpan");
  }

  function tile(a, icon, label, color, id) { return act(a, id, "pt-tile " + color, ms(icon, "text-[28px]", true) + "<b>" + label + "</b>"); }
  function overviewSheet() {
    return '<div class="pt-tiles4">' + tile("go", "location_on", "Lokasi", "blue", "lokasi") + tile("hash", "grid_view", "Wishlist", "violet", "#/home") +
      tile("hash", "savings", "Patungan", "pink", "#/patungan") + tile("hash", "favorite", "Kita", "yellow", "#/kita") + "</div>";
  }

  function personSheet() {
    var who = who_, v = where(who), n = names();
    var html = '<div class="pt-row">' + ["dia", "aku"].map(function (w) {
      return act("who", w, "pt-person" + (w === who ? " on" : ""), avatar(w, 34) + "<b>" + esc(n[w]) + "</b>");
    }).join("") + '<span class="pt-grow"></span>' + fab("sync", "sync", "Muat ulang") + "</div>";
    if (!v) return html + line(esc(n[who]), who === "dia" ? "Belum membagikan lokasi." : sharing() ? "Mencari lokasi…" : "Nyalakan bagikan lokasi dulu.",
      who === "aku" && !sharing() ? act("share", "", "pt-mini", "Nyalakan") : "");
    var c = conf(), at = placeAt(v), addr = address(v), w = sky(v);
    html += '<div class="pt-row pt-meta"><span>' + ms("smartphone", "text-[15px]") + " " + (v.at ? ago(v.at) : "Baru saja") + "</span>" +
      "<span>" + ms("battery_full", "text-[15px]") + " " + (v.batt != null ? Number(v.batt) + "%" : "–") + "</span>" +
      "<span>" + ms("wifi", "text-[15px]") + " " + esc(v.net || "–") + "</span>" + (w ? "<span>" + w + "</span>" : "") + "</div>" +
      line(esc(addr || (v.lat.toFixed(5) + ", " + v.lng.toFixed(5))), at ? "Di " + esc(at.name) : "", c.status !== 0 && v.sejak ? '<span class="pt-pill">' + lama(v.sejak) + "</span>" : "");
    var far = where("aku") && where("dia") ? jarak(meter(where("aku"), where("dia"))) : "–";
    html += '<div class="pt-card pt-guard"><div class="pt-row"><b class="pt-grow">Perlindungan aman</b>' + act("go", "aman", "pt-mini", "Atur ›") + '</div><div class="pt-grid4">' +
      [["tempat", "home", "Tempat", view.places.length + " disimpan"], ["cepat", "directions_car", "Kecepatan", c.cepat > 0 ? c.cepat + " km/j" : "Mati"],
        ["aman", "battery_alert", "Baterai", c.batt === 0 ? "Mati" : "< 20%"], ["dekat", "near_me", "Terdekat", far]].map(function (x) {
        return act("go", x[0], "pt-guarditem", "<i>" + ms(x[1], "text-[22px]", true) + "</i><b>" + x[2] + "</b><small>" + x[3] + "</small>");
      }).join("") + "</div></div>" +
      '<div class="pt-tiles2">' + tile("street", "streetview", "Tampilan Jalan", "yellow") + tile("go", "route", "Sejarah hari ini", "peach", "sejarah") +
      tile("go", "bedtime", "Laporan tidur", "blue", "tidur") + tile("go", "summarize", "Laporan harian", "green", "harian") + "</div>" +
      '<b class="pt-title">Riwayat Lokasi</b>' + timeline(who, ymd(Date.now()), 8);
    return html;
  }
  function timeline(who, d, max) {
    var list = history(who).filter(function (h) { return ymd(h.t) === d; }).slice(0, max);
    if (!list.length) return '<small>Belum ada riwayat. Riwayat tercatat di HP ini selama Withlis terbuka.</small>';
    return list.map(function (h) {
      var p = placeAt(h);
      return act("jejak", h.t, "pt-card pt-row pt-full", "<small>" + jam(h.t) + '</small><span class="pt-grow"><b>' + esc(p ? p.name : address(h) || "Titik lokasi") + "</b></span>");
    }).join("");
  }

  /* ---------- halaman ---------- */
  var ICONS = ["📍","🏠","🏫","💼","✈️","🚉","🛒","🏪","🏋️","🥤","☕","🍸","🍽️","🏖️","🎤","🌳","🏛️","🎡"];
  var TRAIL = { "": "Mati", "❄️": "Salju", "🫧": "Gelembung", "🌸": "Sakura", "💗": "Hati", "🌈": "Pelangi" };
  var PAGES = {
    lapisan: function () {
      var c = conf(), h = top("Peta") + '<b class="pt-title">Jenis peta</b><div class="pt-tiles2">' +
        act("jenis", "jalan", "pt-type jalan" + (c.peta !== "satelit" ? " on" : ""), "<b>Default</b>") + act("jenis", "satelit", "pt-type satelit" + (c.peta === "satelit" ? " on" : ""), "<b>Satelit</b>") + "</div>";
      if (native()) h += '<b class="pt-title">Pilih mode</b>' +
        act("modelatar", 1, "pt-card pt-row pt-full" + (c.latar ? " on" : ""), '<span class="pt-grow"><b>Mode Lanjutan</b><small>Lokasi tetap terkirim saat app ditutup (lebih boros baterai).</small></span>') +
        act("modelatar", 0, "pt-card pt-row pt-full" + (!c.latar ? " on" : ""), '<span class="pt-grow"><b>Mode Standar</b><small>Lokasi terkirim hanya saat app terbuka (hemat baterai).</small></span>');
      return h + '<b class="pt-title">Real-time</b>' + [["label", "Kecepatan"], ["status", "Durasi singgah"], ["lingkar", "Tempat di peta"], ["garis", "Garis jarak"]].map(function (x) {
        return line(x[1], "", sw("flip", x[0], c[x[0]] !== 0, x[1]));
      }).join("") + '<b class="pt-title">Animasi</b><div class="pt-wrap">' + Object.keys(TRAIL).map(function (k) { return chip("jejakan", k, c.jejak || "", (k ? k + " " : "") + TRAIL[k]); }).join("") + "</div>";
    },
    aman: function () {
      var c = conf(), n = esc(names().dia);
      return top("Perlindungan") + '<div class="pt-hero">' + avatar("dia", 84) + "<b>Perlindungan langsung</b></div>" +
        [["cepat", "🚗", "Peringatan kecepatan", c.cepat > 0 ? "Di atas " + c.cepat + " km/j" : "Mati"], ["tempat", "🏠", "Peringatan lokasi", "Saat " + n + " tiba atau pergi"],
          ["dekat", "💗", "Peringatan sekitar", c.dekat > 0 ? "Dalam " + c.dekat + " meter" : "Mati"], ["tidur", "😴", "Jadwal tidur", (c.tidur || "22:00") + " – " + (c.bangun || "06:00")]].map(function (x) {
          return act("go", x[0], "pt-card pt-row pt-full", '<span class="pt-emo">' + x[1] + '</span><span class="pt-grow"><b>' + x[2] + "</b><small>" + x[3] + "</small></span>›");
        }).join("") + line("Peringatan baterai lemah", "Saat baterai " + n + " di bawah 20%", sw("flip", "batt", c.batt !== 0, "Peringatan baterai")) +
        "<small>Peringatan muncul selama Withlis terbuka.</small>";
    },
    cepat: function () { return slider("Peringatan Kecepatan", "cepat", 40, 160, 10, 100, "km/j", "Beri tahu saat " + esc(names().dia) + " melebihi kecepatan"); },
    dekat: function () { return slider("Peringatan Terdekat", "dekat", 100, 1000, 100, 300, "meter", "Beri tahu saat " + esc(names().dia) + " berada sedekat ini"); },
    tempat: function () {
      return top("Peringatan Lokasi") + "<small>Simpan Rumah, Kampus, atau Kantor untuk tahu saat pasangan tiba atau pergi.</small>" + big_("baru", "＋ Tambahkan tempat baru") +
        view.places.map(function (x) {
          return '<div class="pt-card pt-row"><span class="pt-emo">' + esc(x.icon || "📍") + '</span>' + act("lihat", x.id, "pt-grow pt-left", "<b>" + esc(x.name) + "</b><small>Radius " + Number(x.r) + " m</small>") +
            act("hapus", x.id, "pt-mini", "Hapus") + "</div>";
        }).join("");
    },
    tambah: function () {
      if (!pending) return top("Menambahkan Tempat") + "<small>Peta belum siap.</small>";
      return top("Menambahkan Tempat") + '<div class="pt-row">' + act("pilihikon", "", "pt-fab", esc(pending.icon), "Pilih ikon") +
        '<input id="peta-nama" class="ifield pt-grow" maxlength="40" placeholder="Nama tempat" value="' + esc(pending.name) + '"></div>' +
        (pending.pilih ? '<div class="pt-wrap">' + ICONS.map(function (i) { return chip("ikon", i, pending.icon, i); }).join("") + "</div>" : "") +
        "<small>Geser peta kecil sampai pin ada di tempatnya.</small>" + '<div class="pt-minimap"><div id="peta-mini"></div><span>📍</span></div>' +
        '<div class="pt-row"><input type="range" class="pt-grow" min="100" max="1500" step="50" data-range="r" value="' + pending.r + '" aria-label="Radius"><b id="peta-val">' + pending.r + " m</b></div>" +
        line("Kabari saat tiba", "", sw("ptiba", "", pending.tiba, "Tiba")) + line("Kabari saat pergi", "", sw("ppergi", "", pending.pergi, "Pergi")) + big_("simpantempat", "Simpan");
    },
    tidur: function () {
      var c = conf(), d = view.locs.dia, mins = function (t) { var a = t.split(":"); return a[0] * 60 + +a[1]; };
      var a = mins(c.tidur || "22:00"), len = (mins(c.bangun || "06:00") - a + 1440) % 1440;
      return top("Jadwal Tidur") + '<div class="pt-clock" style="background:conic-gradient(from ' + (a / 4) + "deg,var(--primary) " + (len / 4) + 'deg,var(--muted-bg-3) 0)"><span><b>' + Math.floor(len / 60) + " j " + (len % 60) + ' m</b><small>Durasi</small></span></div>' +
        line("🛏️ Waktu tidur", "", '<input type="time" data-jam="tidur" class="ifield" style="width:auto" value="' + esc(c.tidur || "22:00") + '">') +
        line("☀️ Waktu bangun", "", '<input type="time" data-jam="bangun" class="ifield" style="width:auto" value="' + esc(c.bangun || "06:00") + '">') +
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
      var n = native(), rows = [["izinlokasi", "location_on", "Lokasi", 'Pilih "Sepanjang waktu" dan lokasi presisi.', n ? n.petaAllowed() : false],
        ["izinnotif", "notifications", "Pemberitahuan", "Peringatan tentang lokasi pasanganmu.", n && n.notifPermission ? n.notifPermission() === "granted" : false]];
      if (n && n.requestBatteryExempt) rows.push(["izinbaterai", "battery_charging_full", "Optimasi baterai", "Supaya status tetap tersinkron.", n.batteryExempt()]);
      return top("Aktifkan izin") + rows.map(function (x) {
        return act(x[0], "", "pt-card pt-row pt-full", ms(x[1], "text-[28px] ink-primary", true) + '<span class="pt-grow"><b>' + x[2] + "</b><small>" + x[3] + "</small></span>" + (x[4] ? "✅" : "›"));
      }).join("") + line("Bagikan lokasiku", "Pasanganmu bisa melihat posisimu. Bisa dimatikan kapan saja.", sw("share", "", sharing(), "Bagikan lokasi")) + big_("back", "Lanjut");
    },
    notif: function () {
      var a = alerts();
      set("withlis.peta.notif", JSON.stringify(a.map(function (x) { x.baru = 0; return x; })));
      return top("Pemberitahuan") + (a.length ? a.map(function (x) { return line(esc(x.text), ago(x.t)); }).join("") : "<small>Belum ada pemberitahuan.</small>");
    }
  };
  function slider(title, key, min, max, step, def, unit, sub) {
    var c = conf(), val = c[key] > 0 ? c[key] : def;
    return top(title) + '<small class="pt-center">' + sub + '</small><div class="pt-gauge"><b id="peta-val">' + val + "</b><small>" + unit + "</small></div>" +
      '<input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-range="' + key + '" aria-label="' + title + '">' +
      big_("simpanbatas", "Simpan", key) + (c[key] > 0 ? act("matikan", key, "pt-mini", "Matikan peringatan") : '<small class="pt-center">Peringatan belum aktif.</small>');
  }

  /* ---------- kerangka ---------- */
  var CSS = "#peta{position:fixed;inset:0;z-index:35;background:var(--app-bg);color:var(--app-fg)}#peta-map{position:absolute;inset:0;z-index:0;isolation:isolate}" +
    "#peta button{font:inherit;color:inherit;cursor:pointer}#peta b{font-size:14px}#peta small{display:block;font-size:11px;color:var(--muted);font-weight:400}" +
    "#peta input[type=range]{width:100%;accent-color:var(--primary)}" +
    ".pt-top{position:absolute;z-index:2;left:12px;right:12px;top:calc(10px + var(--wl-system-inset-top,0px));display:flex;flex-direction:column;gap:10px;pointer-events:none}.pt-top>*,.pt-top button{pointer-events:auto}" +
    ".pt-fab{width:42px;height:42px;flex:none;border-radius:99px;background:var(--card);border:0;box-shadow:0 2px 10px rgba(0,0,0,.18);display:inline-flex;align-items:center;justify-content:center;position:relative}" +
    ".pt-fab em{position:absolute;top:6px;right:7px;width:9px;height:9px;border-radius:9px;background:#e5484d}" +
    ".pt-days-pill{background:var(--card);border:2px solid #f3b6cf;border-radius:16px;padding:4px 16px;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,.12)}" +
    ".pt-side{align-self:flex-end;display:flex;flex-direction:column;gap:10px}" +
    ".pt-sheet{position:absolute;z-index:3;left:0;right:0;bottom:0;max-height:46%;display:flex;flex-direction:column;background:var(--card);border-radius:24px 24px 0 0;box-shadow:0 -4px 20px rgba(0,0,0,.16);transition:max-height .25s ease,height .25s ease}" +
    ".pt-sheet.big{height:86%;max-height:86%}.pt-sheet.nav{padding-bottom:calc(84px + var(--wl-system-inset-bottom,0px))}.pt-handle{flex:none;height:24px;touch-action:none;display:flex;align-items:center;justify-content:center;border:0;background:none}.pt-handle i{width:40px;height:4px;border-radius:4px;background:var(--outline-variant)}" +
    ".pt-body{overflow:auto;overscroll-behavior:contain;padding:0 14px calc(14px + var(--wl-system-inset-bottom,0px));display:flex;flex-direction:column;gap:12px}.pt-body>*,.pt-page>*{flex:none}.pt-sheet.nav .pt-body{padding-bottom:8px}" +
    ".pt-page{position:absolute;z-index:6;inset:0;overflow:auto;background:var(--app-bg);padding:calc(10px + var(--wl-system-inset-top,0px)) 16px calc(24px + var(--wl-system-inset-bottom,0px));display:flex;flex-direction:column;gap:12px}.pt-page.in{animation:ptIn .22s ease}@keyframes ptIn{from{transform:translateX(30px);opacity:0}}" +
    ".pt-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.pt-head h2{font-size:18px;font-weight:700}" +
    ".pt-row{display:flex;align-items:center;gap:10px}.pt-grow{flex:1;min-width:0}.pt-left{text-align:left;border:0;background:none;padding:0}.pt-full{width:100%;text-align:left}.pt-center{text-align:center}.pt-wrap{display:flex;flex-wrap:wrap;gap:8px}.pt-title{display:block;margin-top:4px}" +
    ".pt-meta>span{display:flex;align-items:center;gap:4px}#peta .pt-meta .material-symbols-outlined{font-size:16px}.pt-card{background:var(--muted-bg-3);border:2px solid transparent;border-radius:18px;padding:12px}.pt-card.on,.pt-type.on{border-color:var(--primary)}.pt-meta{justify-content:space-between;font-size:12px;flex-wrap:wrap}" +
    ".pt-person{display:flex;align-items:center;gap:6px;border:2px solid transparent;border-radius:99px;background:none;padding:2px 10px 2px 2px}.pt-person.on{border-color:var(--primary)}" +
    ".pt-ava{display:inline-flex;flex:none;overflow:hidden;border-radius:99px;align-items:center;justify-content:center;color:#fff;font-weight:700;border:3px solid}.pt-ava img{width:100%;height:100%;object-fit:cover}.pt-aku{background:#8E5BB5;border-color:#8E5BB5}.pt-dia{background:#E0567A;border-color:#E0567A}" +
    ".pt-guard{background:color-mix(in srgb,#f59ac4 22%,var(--card));display:flex;flex-direction:column;gap:10px}.pt-grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.pt-guarditem{border:0;background:none;display:flex;flex-direction:column;align-items:center;gap:2px;padding:0}.pt-guarditem i{width:44px;height:44px;border-radius:99px;background:var(--card);display:flex;align-items:center;justify-content:center;font-style:normal}#peta .pt-guarditem b{font-size:12px}" +
    ".pt-tiles4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.pt-tiles2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.pt-tile{border:0;border-radius:18px;padding:12px 6px;display:flex;flex-direction:column;align-items:center;gap:4px}#peta .pt-tile b{font-size:12px}.pt-tiles2 .pt-tile{flex-direction:row-reverse;justify-content:space-between;padding:14px}" +
    ".blue{background:color-mix(in srgb,#5bc0eb 28%,var(--card))}.violet{background:color-mix(in srgb,#8f8cf0 28%,var(--card))}.pink{background:color-mix(in srgb,#f279b8 28%,var(--card))}.yellow{background:color-mix(in srgb,#ffd84d 35%,var(--card))}.peach{background:color-mix(in srgb,#ffa77a 30%,var(--card))}.green{background:color-mix(in srgb,#6fdc8c 28%,var(--card))}" +
    ".pt-banner{display:flex;align-items:center;gap:8px;background:var(--card);border-radius:16px;padding:8px 8px 8px 14px;font-size:12px;box-shadow:0 2px 10px rgba(0,0,0,.15)}" +
    ".pt-mini{border:0;border-radius:99px;padding:6px 12px;background:var(--primary);color:var(--on-primary)!important;font-size:12px!important;font-weight:700!important;align-self:center}.pt-pill{border-radius:99px;padding:3px 10px;background:var(--card);font-size:11px}" +
    ".pt-primary{border:0;border-radius:99px;padding:13px;background:var(--primary);color:var(--on-primary)!important;font-weight:700!important}.pt-chip{border:2px solid transparent;border-radius:14px;padding:8px 12px;background:var(--muted-bg-3);font-size:13px!important}.pt-chip.on{border-color:var(--primary)}" +
    ".pt-sw{width:46px;height:28px;flex:none;border:0;border-radius:99px;background:var(--outline-variant);padding:3px}.pt-sw i{display:block;width:22px;height:22px;border-radius:99px;background:#fff;transition:transform .15s}.pt-sw.on{background:var(--primary)}.pt-sw.on i{transform:translateX(18px)}" +
    ".pt-type{height:84px;border:3px solid transparent;border-radius:18px;display:flex;align-items:flex-end;justify-content:center;padding:6px}.pt-type.jalan{background:linear-gradient(135deg,#bfe6c8,#f4f1e8 55%,#a9d3f0)}.pt-type.satelit{background:linear-gradient(135deg,#2f4a2c,#6b6a52 55%,#24405a)}.pt-type b{background:var(--card);border-radius:99px;padding:1px 10px}" +
    ".pt-hero{display:flex;flex-direction:column;align-items:center;gap:8px;padding:18px;border-radius:22px;background:linear-gradient(160deg,color-mix(in srgb,#c9a6ff 40%,var(--card)),var(--card))}.pt-emo{font-size:26px}" +
    ".pt-gauge{align-self:center;width:180px;height:180px;border-radius:999px;border:14px solid var(--primary);display:flex;flex-direction:column;align-items:center;justify-content:center}#peta .pt-gauge b{font-size:44px}" +
    ".pt-clock{align-self:center;width:200px;height:200px;border-radius:999px;display:flex;align-items:center;justify-content:center}.pt-clock span{width:150px;height:150px;border-radius:999px;background:var(--app-bg);display:flex;flex-direction:column;align-items:center;justify-content:center}#peta .pt-clock b{font-size:24px}" +
    ".pt-grid3{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;margin:10px 0}.pt-days{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}.pt-day{border:0;border-radius:14px;background:var(--muted-bg-3);padding:6px 0}.pt-day.on{background:var(--primary);color:var(--on-primary)!important}#peta .pt-day.on small{color:var(--on-primary)}" +
    ".pt-minimap{position:relative;height:190px;border-radius:18px;overflow:hidden;isolation:isolate}#peta-mini{position:absolute;inset:0}.pt-minimap>span{position:absolute;left:50%;top:50%;transform:translate(-50%,-100%);font-size:28px;z-index:1000;pointer-events:none}" +
    ".pt-lbl{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;background:var(--card);color:var(--app-fg);border-radius:10px;padding:2px 8px;font-size:11px;font-weight:700;box-shadow:0 1px 6px rgba(0,0,0,.25)}" +
    "@keyframes petaDenyut{from{transform:scale(1);opacity:.5}to{transform:scale(1.8);opacity:0}}@keyframes petaJejak{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(34px)}}";

  function page() { var m = location.hash.match(/^#\/?peta\/?(\w*)/); return m ? m[1] : ""; }
  function go(p) { location.hash = "#/peta" + (p ? "/" + p : ""); }

  function shell() {
    var style = document.createElement("style"); style.textContent = CSS; document.head.appendChild(style);
    root = document.createElement("div");
    root.id = "peta";
    root.innerHTML = '<div id="peta-map"></div><div id="peta-atas" class="pt-top"></div>' +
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
    });
    /* geser pegangan panel: naik = besar, turun = kecil */
    var y = null, handle = root.querySelector(".pt-handle"), dragged = false;
    handle.addEventListener("pointerdown", function (e) { y = e.clientY; dragged = false; handle.setPointerCapture(e.pointerId); });
    handle.addEventListener("pointerup", function (e) {
      if (y !== null && Math.abs(e.clientY - y) > 20) { big = e.clientY < y; dragged = true; sizeSheet(); }
      y = null;
    });
    handle.addEventListener("click", function (e) { e.stopPropagation(); if (!dragged) { big = !big; sizeSheet(); } dragged = false; });
  }
  function sizeSheet() {
    $("peta-sheet").classList.toggle("big", big && page() === "lokasi");
    setTimeout(function () { fitted = false; draw(); }, 280);
  }
  function badge() {
    if (!root) return;
    var b = root.querySelector('[data-id="notif"]');
    if (b && alerts().some(function (a) { return a.baru; }) && !b.querySelector("em")) b.appendChild(document.createElement("em"));
  }

  function chrome() {
    var p = page(), detail = p === "lokasi", n = names();
    var bell = act("go", "notif", "pt-fab", ms("notifications", "text-[22px]"), "Pemberitahuan");
    $("peta-atas").innerHTML = '<div class="pt-row" style="justify-content:space-between">' +
      (detail ? fab("back", "arrow_back_ios_new", "Kembali") : fab("go", "shield", "Perlindungan", "aman")) +
      (detail ? "" : '<div class="pt-days-pill"><small>Bersama selama</small><b>' + days() + " hari</b></div>") + bell + "</div>" + banner() +
      '<div class="pt-side">' + fab("go", "layers", "Jenis peta", "lapisan") + fab("pusat", "my_location", "Pusatkan") +
      (detail ? fab("street", "streetview", "Tampilan jalan") : "") + "</div>";
    badge();
    var sheet = $("peta-sheet"), panel = $("peta-panel");
    sheet.classList.toggle("nav", !detail);
    sheet.classList.toggle("big", big && detail);
    var nav = detail || !window.Screens || !Screens.bottomNav ? "" : Screens.bottomNav("peta");
    if ($("peta-nav").getAttribute("data-on") !== (nav ? "1" : "0")) { $("peta-nav").innerHTML = nav; $("peta-nav").setAttribute("data-on", nav ? "1" : "0"); $("peta-nav").style.cssText = "position:relative;z-index:4"; }
    if (!window.crypto || !crypto.subtle) { panel.textContent = "Peta butuh koneksi https."; return; }
    if (!get(PASS)) { if (!$("peta-pass")) panel.innerHTML = gate(); return; }
    var scroll = panel.scrollTop;
    panel.innerHTML = detail ? personSheet() : overviewSheet();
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
      L.tileLayer(url("jalan"), { maxZoom: 19 }).addTo(mini);
      miniRing = L.circle([pending.lat, pending.lng], { radius: pending.r, color: "#8E5BB5", weight: 1 }).addTo(mini);
      mini.on("move", function () { var c = mini.getCenter(); pending.lat = c.lat; pending.lng = c.lng; miniRing.setLatLng(c); });
    }
  }

  function face(who) {
    var v = where(who), c = conf(), color = who === "aku" ? "#8E5BB5" : "#E0567A", e = c.jejak;
    var lbl = c.label !== 0 && v.kmj >= 2 ? Number(v.kmj) + " km/j" : c.status !== 0 && v.sejak && Date.now() - v.sejak > 120000 ? "🏠 " + lama(v.sejak) : esc(names()[who]);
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
    if (!map) return;
    var c = conf(), a1 = where("aku"), d = where("dia");
    layer.clearLayers();
    if (c.lingkar !== 0) view.places.forEach(function (x) {
      L.circle([x.lat, x.lng], { radius: x.r, color: "#8E5BB5", weight: 1, fillOpacity: 0.12 }).bindTooltip(esc((x.icon || "📍") + " " + x.name)).addTo(layer);
    });
    if (a1 && d && c.garis !== 0) {
      L.polyline([[a1.lat, a1.lng], [d.lat, d.lng]], { color: "#8E5BB5", weight: 3, dashArray: "6 8" }).addTo(layer);
      L.marker([(a1.lat + d.lat) / 2, (a1.lng + d.lng) / 2], { interactive: false, icon: L.divIcon({ className: "", iconSize: [0, 0], html: '<span class="pt-lbl" style="top:-10px">' + jarak(meter(a1, d)) + "</span>" }) }).addTo(layer);
    }
    ["aku", "dia"].forEach(function (who) {
      var v = where(who);
      if (v) L.marker([v.lat, v.lng], { icon: face(who) }).on("click", function () { who_ = who; follow = who; if (page() === "lokasi") draw(); else go("lokasi"); }).addTo(layer);
    });
    if (replay) return;
    var bottom = $("peta-sheet").offsetHeight;
    if (follow && where(follow)) {
      var v = where(follow);
      map.setView([v.lat, v.lng], fitted ? map.getZoom() : 16, { animate: false });
      map.panBy([0, bottom / 2], { animate: false }); fitted = true;
    } else if ((a1 || d) && fitted !== (a1 && d ? 2 : 1) && (!follow)) {
      var pts = [a1, d].filter(Boolean).map(function (v) { return [v.lat, v.lng]; });
      map.fitBounds(pts, { paddingTopLeft: [60, 130], paddingBottomRight: [60, bottom + 40], maxZoom: 16, animate: false }); fitted = a1 && d ? 2 : 1;
    }
  }

  function url(kind) { var u = TILES[kind][0]; return kind === "jalan" && window.devicePixelRatio > 1 ? u.replace(".png", "@2x.png") : u; }
  function tiles() {
    if (tile_) tile_.remove();
    var kind = conf().peta === "satelit" ? "satelit" : "jalan";
    tile_ = L.tileLayer(url(kind), { maxZoom: 19, attribution: TILES[kind][1] }).addTo(map);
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
      if (x && map) { follow = ""; fitted = 2; go(""); setTimeout(function () { map.setView([x.lat, x.lng], 16); }, 60); }
    } else if (a === "hari") { day = id; renderPage(); }
    else if (a === "putar") playReplay();
    else if (a === "jejak") {
      x = history().filter(function (p) { return String(p.t) === id; })[0];
      if (x && map) { follow = ""; big = false; go("lokasi"); setTimeout(function () { sizeSheet(); map.setView([x.lat, x.lng], 17); }, 60); }
    } else if (a === "hapusriwayat") { if (confirm("Hapus semua riwayat di HP ini?")) { set("withlis.peta.riwayat", "[]"); renderPage(); } }
  }

  var tile_ = null;
  function show() {
    if (!root) {
      shell();
      var mounted = root;
      loadLeaflet().then(function () {
        if (root !== mounted) return;
        map = L.map($("peta-map"), { zoomControl: false }).setView([-6.9175, 107.6191], 12);
        map.on("dragstart", function () { follow = ""; fitted = 2; });
        layer = L.layerGroup().addTo(map);
        tiles(); draw(); if (page() === "tambah") renderPage();
      }, function () { say("Peta gagal dimuat, cek internet"); });
    }
    if (root.style.display === "none") { root.style.display = ""; fitted = false; }
    if (get(PASS)) { refresh(); start(); }
    if (page() !== "lokasi") { big = false; if (!page()) follow = ""; endReplay(); }
    if (page() !== shownPage && (page() === "" || page() === "lokasi")) fitted = false;
    if (map) map.invalidateSize();
    draw(); renderPage();
  }
  function hide() {
    if (!root) return;
    endReplay();
    root.style.display = "none";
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
