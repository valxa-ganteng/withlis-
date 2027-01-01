/* Tab Peta tahap 1: lokasi sendiri saja, data disimpan di HP (tidak menyentuh Supabase). */
(function () {
  "use strict";
  var CDN = "https://unpkg.com/leaflet@1.9.4/dist/";
  var IKON = { bawaan: "📍", rumah: "🏠", sekolah: "🏫", kerja: "🏢", bandara: "✈️", stasiun: "🚉", super: "🛒", mini: "🏪",
    gym: "🏋️", minum: "🧋", kopi: "☕", bar: "🍸", resto: "🍽️", pantai: "🏖️", konser: "🎤", taman: "🌳", museum: "🏛️", hiburan: "🎡" };
  var map, marker, layers, satelit = false, pos = null, pending = false, timer = null, info = {};

  function read(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var places = function () { return read("withlis.peta.tempat", []); };
  var history_ = function () { return read("withlis.peta.riwayat", []); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function $(id) { return document.getElementById(id); }
  function meter(a, b) {
    var r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) * r / 2), y = (b.lat - a.lat) * r;
    return Math.round(Math.sqrt(x * x + y * y) * 6371000);
  }

  function screen() {
    var btn = "btn-ghost px-3 py-2 text-[12px]";
    return '<div class="screen px-4 pt-6 pb-28 flex flex-col gap-3">' +
      '<h1 class="font-display text-[26px] font-bold flex items-center gap-2">🗺️ Peta</h1>' +
      '<div id="peta" class="card-paper overflow-hidden flex items-center justify-center text-center ink-muted text-[13px]" style="height:52vh;position:relative;z-index:0">Memuat peta…</div>' +
      '<div class="grid grid-cols-3 gap-2"><button id="peta-lokasi" class="btn-primary px-3 py-2 text-[12px]">Lokasi saya</button>' +
      '<button id="peta-satelit" class="' + btn + '">Satelit</button><button id="peta-simpan" class="' + btn + '">Simpan tempat</button></div>' +
      '<div id="peta-info" class="card-paper px-4 py-3 text-[13px]"></div>' +
      '<div id="peta-daftar" class="flex flex-col gap-2"></div></div>';
  }

  function panel() {
    var el = $("peta-info");
    if (!el) return;
    if (!pos) { el.textContent = info.error || "Tekan “Lokasi saya” untuk mulai."; return; }
    var near = places().filter(function (t) { return meter(pos, t) <= t.r; })[0];
    var net = navigator.connection && navigator.connection.effectiveType;
    el.innerHTML = [near ? "<b>" + IKON[near.ik] + " Di " + esc(near.nama) + "</b>" : "",
      info.alamat ? esc(info.alamat) : pos.lat.toFixed(5) + ", " + pos.lon.toFixed(5),
      [info.cuaca, info.baterai, net ? "Sinyal " + esc(net.toUpperCase()) : ""].filter(Boolean).join(" · ")]
      .filter(Boolean).join("<br>");
  }

  function list() {
    var el = $("peta-daftar");
    if (!el) return;
    var saved = places().map(function (t, i) {
      return '<div class="card-paper px-4 py-2 flex items-center gap-2 text-[13px]"><button class="flex-1 text-left" data-go="' + i + '">' +
        IKON[t.ik] + " " + esc(t.nama) + ' <span class="ink-muted">· ' + t.r + ' m</span></button><button data-del="' + i + '" aria-label="Hapus">✕</button></div>';
    }).join("");
    var hist = history_().slice(0, 10).map(function (h) {
      return "<div>" + new Date(h.at).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" }) + " · " + h.lat.toFixed(4) + ", " + h.lon.toFixed(4) + "</div>";
    }).join("");
    el.innerHTML = saved + (hist ? '<div class="card-paper px-4 py-3 text-[12px] ink-muted"><b>Riwayat</b>' + hist + "</div>" : "");
  }

  function place() {
    if (!map || !pos) return;
    var p = [pos.lat, pos.lon];
    if (!marker) {
      marker = L.marker(p, { icon: L.divIcon({ className: "", iconSize: [28, 28],
        html: '<div style="width:28px;height:28px;border-radius:50%;background:#9B7BFF;border:5px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.4)"></div>' }) }).addTo(map);
    } else marker.setLatLng(p);
    map.setView(p, 16);
  }

  function located(lat, lon) {
    pending = false; clearTimeout(timer);
    if (lat == null || lon == null) { info.error = "Izin lokasi belum diberikan atau GPS mati."; pos = null; panel(); return; }
    pos = { lat: +lat, lon: +lon }; info = {};
    var h = history_();
    if (!h[0] || meter(h[0], pos) > 50) { h.unshift({ lat: pos.lat, lon: pos.lon, at: Date.now() }); write("withlis.peta.riwayat", h.slice(0, 50)); }
    place(); panel(); list(); details(info);
  }

  function details(target) {
    var q = "lat=" + pos.lat.toFixed(5);
    function get(u) { return fetch(u).then(function (r) { return r.json(); }); }
    get("https://nominatim.openstreetmap.org/reverse?format=json&accept-language=id&" + q + "&lon=" + pos.lon.toFixed(5))
      .then(function (d) { target.alamat = d.display_name; panel(); }).catch(function () {});
    get("https://api.open-meteo.com/v1/forecast?latitude=" + pos.lat.toFixed(2) + "&longitude=" + pos.lon.toFixed(2) + "&current=temperature_2m")
      .then(function (d) { target.cuaca = Math.round(d.current.temperature_2m) + "°C"; panel(); }).catch(function () {});
    if (navigator.getBattery) navigator.getBattery().then(function (b) { target.baterai = "Baterai " + Math.round(b.level * 100) + "%"; panel(); });
  }

  /* APK sudah punya jalur lokasi native (dipakai "Ikut Cuaca"); hasilnya kita teruskan ke Peta. */
  var weatherHook = window.__withlisLocation;
  window.__withlisLocation = function (lat, lon) {
    if (pending) located(lat, lon);
    if (weatherHook && window.Background && window.Background.follow()) weatherHook(lat, lon);
  };

  function locate() {
    pending = true; info.error = "Mencari lokasi…"; panel();
    clearTimeout(timer);
    timer = setTimeout(function () { if (pending) located(null, null); }, 30000);
    if (window.WithlisNative && WithlisNative.requestLocation) WithlisNative.requestLocation();
    else if (navigator.geolocation) navigator.geolocation.getCurrentPosition(
      function (p) { located(p.coords.latitude, p.coords.longitude); }, function () { located(null, null); },
      { enableHighAccuracy: true, timeout: 20000 });
    else located(null, null);
  }

  function tiles() {
    if (layers) map.removeLayer(layers);
    layers = satelit
      ? L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Tiles © Esri" })
      : L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" });
    layers.addTo(map);
  }

  var loading;
  function leaflet() {
    if (window.L) return Promise.resolve();
    if (loading) return loading;
    var css = document.createElement("link"); css.rel = "stylesheet"; css.href = CDN + "leaflet.css"; document.head.appendChild(css);
    loading = new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = CDN + "leaflet.js"; s.onload = ok;
      s.onerror = function () { loading = null; s.remove(); no(); };
      document.head.appendChild(s);
    });
    return loading;
  }

  function mount() {
    if (map) { map.remove(); map = marker = layers = null; }
    var el = $("peta");
    if (!el) return;
    panel(); list();
    $("peta-lokasi").onclick = locate;
    $("peta-satelit").onclick = function () { satelit = !satelit; this.textContent = satelit ? "Peta biasa" : "Satelit"; if (map) tiles(); };
    $("peta-satelit").textContent = satelit ? "Peta biasa" : "Satelit";
    $("peta-simpan").onclick = function () {
      if (!pos) return window.toast("Ambil lokasi dulu ya");
      var nama = (prompt("Nama tempat?") || "").trim();
      if (!nama) return;
      var ik = (prompt("Ikon? " + Object.keys(IKON).join(", "), "rumah") || "").trim().toLowerCase();
      var r = +prompt("Radius (meter)?", "200") || 200;
      var all = places(); all.push({ nama: nama, ik: IKON[ik] ? ik : "bawaan", r: r, lat: pos.lat, lon: pos.lon });
      write("withlis.peta.tempat", all); panel(); list();
    };
    $("peta-daftar").onclick = function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      var all = places();
      if (b.hasAttribute("data-del")) { all.splice(+b.getAttribute("data-del"), 1); write("withlis.peta.tempat", all); panel(); list(); }
      else { var t = all[+b.getAttribute("data-go")]; if (t && map) map.setView([t.lat, t.lon], 16); }
    };
    leaflet().then(function () {
      if (!el.isConnected || map) return;
      el.textContent = "";
      map = L.map(el).setView([-2.5, 118], 4);
      tiles(); place();
    }).catch(function () { el.textContent = "Peta gagal dimuat, cek internet."; });
  }

  window.Peta = { screen: screen, mount: mount };
})();
