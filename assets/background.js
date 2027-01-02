/* Latar belakang pilihan (disimpan per HP). Bokeh, hujan, dan sinar digambar
   bergerak di canvas dengan beberapa lapis kedalaman supaya terasa 3D. */
(function () {
  "use strict";
  var KEY = "withlis.bg.v1", PHOTO = "withlis.bgphoto.v1";
  function read(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function get() { var v = read(KEY); return !v || v === "cuaca" ? "bokeh" : v; }

  /* "Ikut Cuaca" tombol tersendiri: saat hujan latar jadi hujan, selain itu pilihanmu. */
  var ONKEY = "withlis.weather.on";
  if (read(KEY) === "cuaca") { try { localStorage.setItem(ONKEY, "1"); localStorage.setItem(KEY, "bokeh"); } catch (e) {} }
  function follow() { return read(ONKEY) === "1"; }
  function fresh() { return !!weather && Date.now() - weather.at < 60 * 60000; }
  function raining() { return follow() && fresh() && wet(); }
  function wet() { return isRain(weather.code) && (weather.code >= 95 || weather.rain >= 0.2); }
  function setFollow(on) {
    try { localStorage.setItem(ONKEY, on ? "1" : "0"); } catch (e) {}
    apply(); try { window.dispatchEvent(new Event("withlis-bg")); } catch (e) {}
    if (on) updateWeather(true);
  }

  /* ---------- "Ikut Cuaca": lokasi HP → Open-Meteo ---------- */
  var WKEY = "withlis.weather.v1", weather = null, note = "Menunggu lokasi…", fetching = false;
  try { weather = JSON.parse(read(WKEY) || "null"); } catch (e) {}
  function isRain(c) { return (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95; }
  /* 0.35 gerimis … 1 deras */
  function rainAmount() {
    if (!raining()) return 1;
    return Math.max(.35, Math.min(1, .35 + (weather.rain || 0) / 4));
  }
  function label() {
    if (!weather) return note;
    var c = weather.code;
    var name = wet() ? (c >= 95 ? "Hujan petir" : "Hujan") : c <= 1 ? "Cerah" : c <= 48 ? "Berawan" : "Salju";
    return name + " · " + Math.round(weather.temp) + "°C" + (note ? " · " + note : "");
  }
  function changed() { window.dispatchEvent(new Event("withlis-weather")); }
  function fail(msg) { fetching = false; note = msg; changed(); }
  function located(lat, lon) {
    if (lat == null || lon == null) { fail("Izin lokasi belum diberikan atau GPS mati"); return; }
    /* dibulatkan ±1 km, cukup untuk cuaca */
    var url = "https://api.open-meteo.com/v1/forecast?latitude=" + (+lat).toFixed(2) + "&longitude=" + (+lon).toFixed(2) +
      "&current=weather_code,precipitation,temperature_2m,is_day";
    fetch(url).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (d) {
      var c = d.current;
      weather = { code: c.weather_code, rain: c.precipitation, temp: c.temperature_2m, day: !!c.is_day, at: Date.now() };
      try { localStorage.setItem(WKEY, JSON.stringify(weather)); } catch (e) {}
      fetching = false; note = "";
      if (follow()) apply();
      changed();
    }).catch(function () { fail("Cuaca gagal dimuat, cek internet"); });
  }
  window.__withlisLocation = located;
  function updateWeather(force) {
    if (!follow() || fetching) return;
    if (!force && weather && Date.now() - weather.at < 15 * 60000) return;
    fetching = true;
    if (window.WithlisNative && WithlisNative.requestLocation) WithlisNative.requestLocation();
    else if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(function (p) { located(p.coords.latitude, p.coords.longitude); },
        function () { located(null, null); }, { timeout: 15000, maximumAge: 600000 });
    } else located(null, null);
    /* jangan macet kalau tidak pernah dijawab */
    setTimeout(function () { fetching = false; }, 30000);
  }
  setInterval(function () { if (!document.hidden) updateWeather(false); }, 60000);

  var canvas = null, ctx = null, W = 0, H = 0, mode = "", parts = [], raf = 0, last = 0, paused = false;
  var tiltX = 0, tiltY = 0; // sengaja 0: sensor miring bikin latar goyang
  var COLORS = ["176,112,220", "240,140,190", "150,120,230", "255,180,140", "130,190,255"];
  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* Satu bola cahaya per warna, digambar sekali lalu dipakai berulang (hemat baterai). */
  var orbs = COLORS.map(function (c) {
    var o = document.createElement("canvas"); o.width = o.height = 128;
    var g = o.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(" + c + ",.85)"); r.addColorStop(.7, "rgba(" + c + ",.55)"); r.addColorStop(1, "rgba(" + c + ",0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return o;
  });
  function orb(i, x, y, size, alpha) { ctx.globalAlpha = alpha; ctx.drawImage(orbs[i], x - size / 2, y - size / 2, size, size); ctx.globalAlpha = 1; }

  function seed() {
    parts = [];
    var i, z;
    if (mode === "bokeh") {
      for (i = 0; i < 30; i++) { z = i / 30; parts.push({ x: rnd(0, W), y: rnd(0, H), z: z, c: i % 5, p: rnd(0, 6.28) }); }
    } else if (mode === "hujan") {
      for (i = 0; i < 9; i++) parts.push({ lamp: true, x: rnd(0, W), y: rnd(H * .15, H * .85), z: rnd(.3, 1), c: i % 5, p: rnd(0, 6.28) });
      var drops = Math.round(140 * rainAmount());
      for (i = 0; i < drops; i++) { z = i / drops; parts.push({ x: rnd(0, W), y: rnd(0, H), z: z }); }
      for (i = 0; i < 22; i++) parts.push({ bead: true, x: rnd(0, W), y: rnd(0, H), r: rnd(2, 5), v: rnd(0, 1) < .3 ? rnd(8, 30) : 0 });
    }
  }

  function draw(t, dt) {
    var dark = document.documentElement.classList.contains("dark");
    ctx.clearRect(0, 0, W, H);
    if (mode === "bokeh") {
      parts.forEach(function (d) {
        var depth = .25 + d.z;
        d.y -= (6 + 26 * d.z) * dt;
        d.x += Math.sin(t * .5 + d.p) * 10 * depth * dt;
        var size = 30 + 130 * d.z * d.z;
        if (d.y < -size) { d.y = H + size; d.x = rnd(0, W); }
        orb(d.c, d.x + tiltX * 30 * depth, d.y + tiltY * 30 * depth, size * (1 + .08 * Math.sin(t + d.p)), (dark ? .38 : .45) * (1 - d.z * .45));
      });
    } else if (mode === "hujan") {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, dark ? "#141b2e" : "#c9d6ea"); g.addColorStop(1, dark ? "#2a2140" : "#e6dcf0");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.lineCap = "round";
      parts.forEach(function (d) {
        if (d.lamp) {
          orb(d.c, d.x + tiltX * 18 * d.z, d.y + tiltY * 18 * d.z, 60 + 90 * d.z, .35 + .1 * Math.sin(t * .8 + d.p));
        } else if (d.bead) {
          d.y += d.v * dt;
          if (d.y > H + 6) { d.y = -6; d.x = rnd(0, W); }
          ctx.fillStyle = dark ? "rgba(200,220,255,.28)" : "rgba(255,255,255,.75)";
          ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r * .8, d.r, 0, 0, 6.283); ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,.8)";
          ctx.beginPath(); ctx.arc(d.x - d.r * .25, d.y - d.r * .35, d.r * .22, 0, 6.283); ctx.fill();
        } else {
          var speed = 260 + 620 * d.z, len = 8 + 22 * d.z;
          d.y += speed * dt; d.x -= speed * .14 * dt;
          if (d.y > H) { d.y = -len; d.x = rnd(0, W * 1.2); }
          var x = d.x + tiltX * 26 * d.z;
          ctx.strokeStyle = (dark ? "rgba(185,210,255," : "rgba(80,110,165,") + (.15 + .4 * d.z) + ")";
          ctx.lineWidth = .6 + 1.4 * d.z;
          ctx.beginPath(); ctx.moveTo(x, d.y); ctx.lineTo(x - len * .14, d.y + len); ctx.stroke();
        }
      });
    } else if (mode === "sinar") {
      var cx = W * .8 + tiltX * 30, cy = -20 + tiltY * 20, R = Math.sqrt(W * W + H * H) * 1.1;
      [{ n: 12, s: .06, a: .13 }, { n: 8, s: -.04, a: .10 }].forEach(function (layer, k) {
        for (var i = 0; i < layer.n; i++) {
          var a = i * 6.283 / layer.n + t * layer.s, w = 3.1416 / layer.n * (.6 + .3 * Math.sin(t * .7 + i + k));
          var f = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
          f.addColorStop(0, "rgba(" + COLORS[k] + "," + layer.a * 2.4 + ")"); f.addColorStop(1, "rgba(" + COLORS[k] + ",0)");
          ctx.fillStyle = f;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a, a + w); ctx.closePath(); ctx.fill();
        }
      });
      orb(1, cx, cy + 20, 260 + 20 * Math.sin(t), .55);
    }
  }

  /* ---------- hujan lapisan depan: mengenai kartu wishlist ---------- */
  var front = null, fx = null, FW = 0, FH = 0, falling = [], splashes = [], trickles = [];
  function frontOff() {
    if (front) front.remove();
    front = fx = null; FW = FH = 0;
  }
  function frontOn() {
    front = document.createElement("canvas");
    front.id = "rain-front";
    front.setAttribute("aria-hidden", "true");
    /* di atas layar, di bawah modal (z 80); sentuhan tembus ke tombol */
    front.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:50";
    document.body.appendChild(front);
    fx = front.getContext("2d");
    if (paused) front.style.visibility = "hidden";
  }
  function drawFront(dt) {
    if (!front) return;
    var w = window.innerWidth, h = window.innerHeight;
    if (w !== FW || h !== FH) {
      FW = front.width = w; FH = front.height = h;
      falling = []; splashes = []; trickles = [];
    }
    fx.clearRect(0, 0, FW, FH);
    var cards = Array.prototype.map.call(document.querySelectorAll(".wish-card"), function (c) { return c.getBoundingClientRect(); })
      .filter(function (r) { return r.width && r.bottom > 0 && r.top < FH; });
    if (!cards.length) return;
    var dark = document.documentElement.classList.contains("dark");
    var ink = dark ? "210,228,255" : "70,105,165";
    var amount = rainAmount();
    fx.lineCap = "round";

    /* tetes yang jatuh ke tepi atas kartu */
    while (falling.length < Math.round(10 * cards.length * amount)) {
      var c = cards[Math.floor(Math.random() * cards.length)];
      falling.push({ x: rnd(c.left + 6, c.right - 6), y: c.top - rnd(20, 260), v: rnd(520, 820), card: c.left });
    }
    falling = falling.filter(function (d) {
      var card = cards.filter(function (r) { return Math.abs(r.left - d.card) < 2 && d.x >= r.left && d.x <= r.right; })[0];
      if (!card) return false;
      d.y += d.v * dt;
      if (d.y >= card.top) {
        for (var i = 0; i < 4; i++) splashes.push({ x: d.x, y: card.top, vx: rnd(-70, 70), vy: rnd(-150, -50), life: 1, floor: card.top });
        return false;
      }
      fx.strokeStyle = "rgba(" + ink + ",.75)"; fx.lineWidth = 1.8;
      fx.beginPath(); fx.moveTo(d.x + 2, d.y - 18); fx.lineTo(d.x, d.y); fx.stroke();
      return true;
    });

    /* cipratan */
    splashes = splashes.filter(function (s) {
      s.life -= dt * 3.2; s.vy += 620 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life <= 0 || s.y > s.floor + 4) return false;
      fx.fillStyle = "rgba(" + ink + "," + (.85 * s.life) + ")";
      fx.beginPath(); fx.arc(s.x, s.y, 1.5, 0, 6.283); fx.fill();
      return true;
    });

    /* air yang mengalir turun di permukaan kartu */
    if (trickles.length < Math.round(6 * cards.length * amount) && Math.random() < .2) {
      var k = cards[Math.floor(Math.random() * cards.length)];
      trickles.push({ dx: rnd(8, k.width - 8), dy: rnd(0, k.height * .5), r: rnd(1.6, 3.2), v: rnd(12, 46), card: k.left, run: 0, life: rnd(2.5, 5) });
    }
    trickles = trickles.filter(function (t) {
      var r = cards.filter(function (q) { return Math.abs(q.left - t.card) < 2; })[0];
      t.life -= dt; t.dy += t.v * dt; t.run = Math.min(26, t.run + t.v * dt);
      if (!r || t.life <= 0 || t.dy > r.height - 4) return false;
      var x = r.left + t.dx, y = r.top + t.dy, a = Math.min(1, t.life);
      fx.strokeStyle = "rgba(" + ink + "," + (.22 * a) + ")"; fx.lineWidth = t.r;
      fx.beginPath(); fx.moveTo(x, Math.max(r.top, y - t.run)); fx.lineTo(x, y); fx.stroke();
      fx.fillStyle = "rgba(" + ink + "," + (.45 * a) + ")";
      fx.beginPath(); fx.ellipse(x, y, t.r, t.r * 1.35, 0, 0, 6.283); fx.fill();
      fx.fillStyle = "rgba(255,255,255," + (.9 * a) + ")";
      fx.beginPath(); fx.arc(x - t.r * .3, y - t.r * .4, t.r * .32, 0, 6.283); fx.fill();
      return true;
    });
  }

  function loop(now) {
    if (paused || document.hidden) { raf = 0; return; }
    raf = requestAnimationFrame(loop);
    if (now - last < 32) return; // cukup 30 fps
    var dt = Math.min(.05, (now - last) / 1000 || .033);
    last = now;
    draw(now / 1000, dt);
    drawFront(dt);
  }

  function pause() {
    paused = true;
    cancelAnimationFrame(raf); raf = 0;
    if (front) front.style.visibility = "hidden";
  }
  function resume() {
    paused = false;
    if (front) front.style.visibility = "";
    if (!document.hidden && canvas && !raf) { last = 0; raf = requestAnimationFrame(loop); }
  }

  function resize(el) {
    var w = el.clientWidth, h = el.clientHeight;
    if (!canvas || (w === W && Math.abs(h - H) < 2)) return;
    /* bar browser/keyboard mengubah tinggi: geser partikel, jangan diacak ulang (latar melompat) */
    var kx = W ? w / W : 0, ky = H ? h / H : 0;
    W = canvas.width = w; H = canvas.height = h;
    if (kx && parts.length) parts.forEach(function (d) { d.x *= kx; d.y *= ky; });
    else seed();
    /* gambar sekali di sini supaya piksel tepi atas/bawah langsung ada
       (page-theme.js men-sampling canvas untuk warna system bar). */
    if (ctx) draw(0, 0);
  }

  function apply() {
    var el = document.getElementById("bg");
    if (!el) return;
    var v = raining() ? "hujan" : get();
    cancelAnimationFrame(raf); raf = 0;
    el.className = "bg-" + v;
    el.style.backgroundImage = v === "foto" && read(PHOTO) ? "url(" + read(PHOTO) + ")" : "";
    el.textContent = ""; canvas = null; mode = v; W = H = 0;
    frontOff();
    if (v === "hujan") frontOn();
    if (v !== "bokeh" && v !== "hujan" && v !== "sinar") return;
    canvas = document.createElement("canvas");
    el.appendChild(canvas);
    ctx = canvas.getContext("2d");
    resize(el);
    draw(0, 0);
    if (!document.hidden && !paused) raf = requestAnimationFrame(loop);
  }

  document.addEventListener("visibilitychange", function () {
    cancelAnimationFrame(raf); raf = 0;
    if (!document.hidden && canvas && !paused) raf = requestAnimationFrame(loop);
    if (!document.hidden) updateWeather(false);
  });
  window.addEventListener("resize", function () { var el = document.getElementById("bg"); if (el) resize(el); });

  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} apply(); try { window.dispatchEvent(new Event("withlis-bg")); } catch (e) {} }
  function setPhoto(file, done) {
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        var k = Math.min(1, 720 / Math.max(img.width, img.height));
        var c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        try { localStorage.setItem(PHOTO, c.toDataURL("image/jpeg", 0.75)); } catch (e) { done(false); return; }
        set("foto"); done(true);
      };
      img.onerror = function () { done(false); };
      img.src = String(fr.result);
    };
    fr.readAsDataURL(file);
  }
  window.Background = { get: get, set: set, setPhoto: setPhoto, apply: apply, status: label, follow: follow, setFollow: setFollow, pause: pause, resume: resume };
  apply();
  /* tunggu skrip lain siap sebelum minta lokasi */
  window.addEventListener("load", function () { updateWeather(true); });
})();
