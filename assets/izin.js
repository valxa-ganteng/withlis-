/* izin.js — layar izin wajib saat APK dibuka. Tidak bisa dilewati. Di browser/PWA tidak muncul. */
(function () {
  "use strict";
  var n = window.WithlisNative;
  if (!n || !n.permStatus) return;

  var ITEMS = [
    ["camera", "Kamera", "Untuk video call."],
    ["mic", "Mikrofon / telepon", "Untuk telepon suara dan video call."],
    ["notif", "Notifikasi", "Supaya panggilan dan pesan pasangan masuk."],
    ["location", "Lokasi", 'Untuk Peta Berdua. Pilih lokasi "Presisi".'],
    ["background", "Lokasi sepanjang waktu", 'Di pengaturan, pilih "Izinkan sepanjang waktu".'],
    ["battery", "Penghemat baterai", 'Matikan pembatasan baterai untuk Withlis ("Tanpa batasan").'],
    ["popup", "Notifikasi melayang & layar kunci", 'Nyalakan "Mengambang" dan "Layar kunci", lalu kembali ke sini.']
  ];
  var box, tried = {}, sig = "";

  function check() {
    var s;
    try { s = JSON.parse(n.permStatus()); } catch (e) { return; }
    var next = ITEMS.filter(function (x) { return x[0] in s && !s[x[0]]; })[0];
    if (!next) {
      if (box) { box.remove(); box = null; sig = ""; document.documentElement.style.overflow = ""; }
      return;
    }
    var now = JSON.stringify(s) + JSON.stringify(tried);
    if (box && now === sig) return;
    sig = now;
    if (!box) {
      box = document.createElement("div");
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      box.style.cssText = "position:fixed;inset:0;z-index:2000;overflow:auto;background:#f7f7fa;color:#1c1c22;padding:calc(28px + var(--wl-system-inset-top,0px)) 18px calc(28px + var(--wl-system-inset-bottom,0px))";
      box.addEventListener("click", function (e) {
        var b = e.target.closest("[data-izin]");
        if (!b) return;
        var k = b.getAttribute("data-izin");
        /* kalau Android tidak memunculkan dialog lagi, ketukan berikutnya membuka Pengaturan */
        if (tried[k] && k !== "battery" && k !== "popup") n.openPermSettings(k); else n.askPerm(k);
        tried[k] = 1;
      });
      document.body.appendChild(box);
      document.documentElement.style.overflow = "hidden";
    }
    box.innerHTML = '<h1 style="font-size:24px;font-weight:800;margin:0 0 6px">Aktifkan izin dulu</h1>' +
      '<p style="font-size:13px;color:#6d6d78;margin:0 0 16px">Semua izin ini wajib supaya Withlis bisa dipakai.</p>' +
      ITEMS.filter(function (x) { return x[0] in s; }).map(function (x) {
        var ok = !!s[x[0]];
        return '<div style="display:flex;align-items:center;gap:12px;background:#fff;border:1.5px solid ' + (x === next ? "#8b6cf6" : "#e8e8ee") + ';border-radius:16px;padding:13px;margin-bottom:10px">' +
          '<div style="flex:1"><b style="font-size:14px">' + x[1] + '</b><div style="font-size:12px;color:#8b8b95">' + x[2] + "</div></div>" +
          (ok ? '<span style="color:#2fae5b;font-weight:700;font-size:13px">Aktif ✓</span>'
            : '<button type="button" data-izin="' + x[0] + '" style="border:0;border-radius:99px;background:#8b6cf6;color:#fff;font-weight:700;font-size:12px;padding:8px 14px">' + (tried[x[0]] ? "Pengaturan" : "Izinkan") + "</button>") +
          "</div>";
      }).join("") +
      (n.openAutostart ? '<button type="button" data-auto style="border:0;background:none;color:#8b6cf6;font-weight:700;font-size:13px;width:100%;padding:10px">HP Xiaomi dll: nyalakan juga "Mulai otomatis" ›</button>' : "");
    var auto = box.querySelector("[data-auto]");
    if (auto) auto.onclick = function () { n.openAutostart(); };
  }

  check();
  setInterval(check, 1000);
})();
