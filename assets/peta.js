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
    jalan: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png", "© OpenStreetMap"],
    satelit: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", "© Esri"]
  };
  var root, map, tile, layer, watch = null, last = null, lastSent = null, timer = null;
  var mode = "jalan", follow = "aku", centered = false, inside = {}, cache = {}, view = { locs: {}, places: [], salah: false };

  function $(id) { return document.getElementById(id); }
  function get(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function sharing() { return get(SHARE) === "1"; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function say(t) { if (window.toast) window.toast(t); }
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
    view.places.forEach(function (p) {
      var now = meter(d, p) <= p.r;
      if (inside[p.id] !== undefined && inside[p.id] !== now) {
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
    var point = { lat: last.lat, lng: last.lng, kmj: last.kmj };
    lastSent = { t: now, lat: point.lat, lng: point.lng };
    var battery = navigator.getBattery ? navigator.getBattery().then(function (b) { point.batt = Math.round(b.level * 100); }, function () {}) : Promise.resolve();
    battery.then(function () { return seal(point); }).then(function (enc) {
      if (sharing()) Store.setLoc(enc);
    });
  }

  function start() {
    if (watch !== null || !sharing() || !get(PASS) || !navigator.geolocation) return;
    watch = navigator.geolocation.watchPosition(function (p) {
      var c = p.coords, kmj = (c.speed || 0) * 3.6;
      last = { lat: c.latitude, lng: c.longitude, kmj: kmj < 2 ? 0 : Math.round(kmj) };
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
    root.style.cssText = "position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;background:var(--app-bg)";
    root.innerHTML = '<header class="flex items-center justify-between gap-2 p-3">' +
      '<a href="#/kita" ' + BTN + '>← Kembali</a><h1 class="font-display font-bold text-[20px] ink">Peta Berdua</h1>' +
      '<button type="button" id="peta-mode" ' + BTN + '>Satelit</button></header>' +
      '<div id="peta-map" style="flex:1;min-height:0;isolation:isolate"></div>' +
      '<div id="peta-panel" class="surface p-3 flex flex-col gap-2 safe-bottom" style="max-height:44%;overflow:auto"></div>';
    document.body.appendChild(root);
    root.addEventListener("click", click);
  }

  function gate() {
    $("peta-panel").innerHTML = '<p class="text-[14px] ink font-bold">Buat kata sandi peta</p>' +
      '<p class="text-[12px] ink-muted">Isi kata sandi yang SAMA di dua HP (minimal 6 huruf). Dipakai untuk mengunci lokasi, jadi jangan pakai kode pairing.</p>' +
      '<input id="peta-pass" class="ifield" type="password" autocomplete="off" placeholder="Kata sandi peta">' +
      '<button type="button" data-peta="pass" ' + ON + ">Simpan</button>";
  }

  function row(who, name) {
    var v = view.locs[who];
    var info = !v ? (who === "dia" ? "Belum membagikan lokasi" : sharing() ? "Mencari lokasi..." : "Tidak dibagikan")
      : ago(v.at) + (v.kmj >= 2 ? " · " + v.kmj + " km/j" : "") + (v.batt != null ? " · baterai " + v.batt + "%" : "");
    var far = who === "dia" && v && view.locs.aku ? meter(view.locs.aku, v) : null;
    if (far != null) info += " · " + (far < 1000 ? Math.round(far) + " m" : (far / 1000).toFixed(1) + " km") + " darimu";
    return '<button type="button" data-peta="go" data-who="' + who + '" class="flex flex-col text-left"><span class="text-[14px] ink font-bold">' + esc(name) +
      '</span><span class="text-[12px] ink-muted">' + esc(info) + "</span></button>";
  }

  function panel() {
    if (!get(PASS)) return;
    var p = Store.get().profile;
    $("peta-panel").innerHTML =
      (view.salah ? '<p class="text-[12px] font-bold ink-primary">Sebagian data tidak bisa dibuka. Samakan kata sandi peta di dua HP.</p>' : "") +
      row("aku", p.name) + row("dia", p.partner) +
      '<div class="flex gap-2 flex-wrap">' +
      '<button type="button" data-peta="share" ' + (sharing() ? ON : BTN) + ">" + (sharing() ? "Bagikan lokasi: nyala" : "Bagikan lokasiku") + "</button>" +
      '<button type="button" data-peta="add" ' + BTN + ">+ Tempat di tengah peta</button>" +
      '<button type="button" data-peta="repass" ' + BTN + ">Ganti sandi</button></div>" +
      view.places.map(function (x) {
        return '<div class="flex items-center justify-between gap-2"><button type="button" data-peta="place" data-id="' + esc(x.id) + '" class="text-[13px] ink text-left">📍 ' +
          esc(x.name) + " · " + x.r + ' m</button><button type="button" data-peta="del" data-id="' + esc(x.id) + '" class="text-[12px] ink-muted">Hapus</button></div>';
      }).join("") +
      '<p class="text-[11px] ink-muted">Lokasi terkirim selama Withlis terbuka.</p>';
  }

  function face(who) {
    var p = Store.get().profile;
    var src = who === "aku" ? p.photo : p.partnerPhoto;
    var color = who === "aku" ? "#8E5BB5" : "#E0567A";
    var inner = src ? '<img src="' + esc(src) + '" style="width:100%;height:100%;object-fit:cover">'
      : '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;background:' + color + '">' +
        esc(String((who === "aku" ? p.name : p.partner) || "?").charAt(0).toUpperCase()) + "</div>";
    return L.divIcon({ className: "", iconSize: [48, 48], iconAnchor: [24, 24],
      html: '<div style="width:48px;height:48px;border-radius:999px;overflow:hidden;border:3px solid ' + color + ';box-shadow:0 2px 10px rgba(0,0,0,.35)">' + inner + "</div>" });
  }

  function draw() {
    if (!root) return;
    panel();
    if (!map) return;
    layer.clearLayers();
    view.places.forEach(function (x) {
      L.circle([x.lat, x.lng], { radius: x.r, color: "#8E5BB5", weight: 1, fillOpacity: 0.12 }).bindTooltip(esc(x.name)).addTo(layer);
    });
    ["dia", "aku"].forEach(function (who) {
      var v = who === "aku" && last ? last : view.locs[who];
      if (!v) return;
      L.marker([v.lat, v.lng], { icon: face(who) }).addTo(layer);
      if (follow === who) { map.setView([v.lat, v.lng], centered ? map.getZoom() : 16); centered = true; }
    });
  }

  function tiles() {
    if (tile) tile.remove();
    tile = L.tileLayer(TILES[mode][0], { maxZoom: 19, attribution: TILES[mode][1] }).addTo(map);
    $("peta-mode").textContent = mode === "jalan" ? "Satelit" : "Jalan";
  }

  function click(e) {
    if (e.target.id === "peta-mode") { mode = mode === "jalan" ? "satelit" : "jalan"; if (map) tiles(); return; }
    var el = e.target.closest("[data-peta]");
    if (!el) return;
    var act = el.getAttribute("data-peta"), id = el.getAttribute("data-id");
    if (act === "pass") {
      var pass = $("peta-pass").value.trim();
      if (pass.length < 6) return say("Minimal 6 huruf");
      set(PASS, pass); draw(); refresh(); start();
    } else if (act === "repass") {
      gate();
    } else if (act === "share") {
      set(SHARE, sharing() ? "" : "1");
      if (sharing()) { follow = "aku"; start(); } else { stop(); Store.setLoc(""); }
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
      seal({ name: name.slice(0, 40), lat: c.lat, lng: c.lng, r: r }).then(function (enc) { Store.addPlace(enc); });
    }
  }

  function show() {
    if (root) return;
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
      tiles(); draw();
    }, function () { say("Peta gagal dimuat, cek internet"); });
  }
  function hide() {
    if (!root) return;
    if (map) map.remove();
    map = tile = layer = null;
    root.remove(); root = null;
  }
  function route() { if (/^#\/?peta/.test(location.hash)) show(); else hide(); }

  window.addEventListener("hashchange", route);
  Store.subscribe(function () { refresh(); });
  start();
  refresh();
  route();
})();
