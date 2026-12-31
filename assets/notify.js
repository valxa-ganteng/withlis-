/* ==========================================================================
   notify.js — Notifikasi aplikasi (dalam app & di luar app)
   - Di APK Android: notifikasi native (NotificationManager) lewat jembatan
     window.WithlisNative.notify — muncul di status bar walau app ditutup.
     Perubahan dari pasangan dideteksi service latar belakang (NotifyService).
   - Di browser/PWA: Web Notifications API + service worker.
   ========================================================================== */
(function () {
  "use strict";

  var SEEN_KEY = "withlis.notify.seen.v1";

  function native() {
    try {
      if (typeof window === "undefined" || !window.WithlisNative) return null;
      return window.WithlisNative.notify ? window.WithlisNative : null;
    } catch (e) { return null; }
  }

  function supported() {
    if (native()) return true;
    return typeof window !== "undefined" && "Notification" in window;
  }

  function permission() {
    if (native()) {
      try { return String(native().notifPermission()); } catch (e) { return "unsupported"; }
    }
    return supported() ? Notification.permission : "unsupported";
  }

  function request(cb) {
    if (native()) {
      try { native().requestNotifPermission(); } catch (e) {}
      // izin berubah lewat dialog sistem — cek ulang beberapa kali
      var tries = 0;
      var check = function () {
        var p = permission();
        if (p === "granted" || tries >= 4) { if (cb) cb(p === "granted", p); return; }
        tries++;
        setTimeout(check, 700);
      };
      setTimeout(check, 700);
      return;
    }
    if (!supported()) { if (cb) cb(false, "unsupported"); return; }
    if (Notification.permission === "granted") { if (cb) cb(true, "granted"); return; }
    if (Notification.permission === "denied") { if (cb) cb(false, "denied"); return; }
    try {
      Notification.requestPermission().then(function (p) { if (cb) cb(p === "granted", p); })
        .catch(function () { if (cb) cb(false, "error"); });
    } catch (e) { if (cb) cb(false, "error"); }
  }

  /* Notifikasi system-level (bisa muncul di luar aplikasi) */
  function show(title, body, opts) {
    opts = opts || {};
    var nb = native();
    if (nb) {
      try { nb.notify(String(title || "Withlis"), String(body || ""), String(opts.url || "")); return true; }
      catch (e) { /* lanjut ke web notification */ }
    }
    if (!supported() || Notification.permission !== "granted") return false;
    try {
      var n = new Notification(title, {
        body: body || "",
        icon: opts.icon || "assets/icon-192.png",
        badge: "assets/icon-192.png",
        tag: opts.tag || "withlis",
        renotify: false,
        data: opts.data || {},
        vibrate: [40, 30, 40]
      });
      n.onclick = function () {
        try { window.focus(); } catch (e) {}
        if (opts.url) location.hash = opts.url;
        try { n.close(); } catch (e) {}
      };
      return true;
    } catch (e) { return false; }
  }

  /* Tampilkan lewat service worker (lebih andal di Android/PWA) */
  function showViaSW(title, body, opts) {
    opts = opts || {};
    var nb = native();
    if (nb) {
      try { nb.notify(String(title || "Withlis"), String(body || ""), String(opts.url || "")); return true; }
      catch (e) { /* fallback */ }
    }
    if (!navigator.serviceWorker || !navigator.serviceWorker.ready) {
      return show(title, body, opts);
    }
    navigator.serviceWorker.ready.then(function (reg) {
      if (reg.active && reg.active.postMessage) {
        reg.active.postMessage({
          type: "withlis.notify",
          title: title,
          body: body || "",
          tag: opts.tag || "withlis",
          url: opts.url || ""
        });
      } else {
        show(title, body, opts);
      }
    }).catch(function () { show(title, body, opts); });
    return true;
  }

  /* ---------- deteksi perubahan dari partner ---------- */
  function seen() {
    try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}"); } catch (e) { return {}; }
  }
  function markSeen(k) {
    var s = seen();
    s[k] = true;
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(s)); } catch (e) {}
  }

  function countOf(arr) { return Array.isArray(arr) ? arr.length : 0; }

  /* Dipanggil setelah state remote diadopsi → bandingkan & beri tahu */
  function diff(remote) {
    var local = Store.get();
    var out = [];

    var remoteItems = remote.items || [];
    var localItems = local.items || [];
    if (countOf(remoteItems) > countOf(localItems)) {
      var n = countOf(remoteItems) - countOf(localItems);
      out.push({ title: "Wishlist baru masuk 🎁", body: "Pasanganmu menambah " + n + " wishlist baru.", url: "#/home", key: "items" });
    }

    var remoteNotes = remoteItems.reduce(function (a, i) { return a + countOf(i.notes); }, 0);
    var localNotes = localItems.reduce(function (a, i) { return a + countOf(i.notes); }, 0);
    if (remoteNotes > localNotes) {
      out.push({ title: "Catatan baru 💬", body: "Ada " + (remoteNotes - localNotes) + " catatan baru dari pasanganmu.", url: "#/home", key: "notes" });
    }

    var remoteSaved = (remote.goals || []).reduce(function (a, g) { return a + (g.saved || 0); }, 0);
    var localSaved = (local.goals || []).reduce(function (a, g) { return a + (g.saved || 0); }, 0);
    if (remoteSaved > localSaved) {
      out.push({
        title: "Tabungan naik 💰",
        body: "Patungan bertambah " + rupiah(remoteSaved - localSaved) + ".",
        url: "#/patungan", key: "goal"
      });
    }

    return out;
  }

  function rupiah(n) {
    n = Math.round(Number(n) || 0);
    return "Rp " + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function notifyDiff(remote) {
    // Di APK, service latar belakang yang mengabarkan perubahan pasangan
    // (supaya tidak dobel dengan notifikasi native).
    if (native()) return [];
    if (!Store.get().profile.notify) return [];
    var list = diff(remote);
    var s = seen();
    var fresh = list.filter(function (x) { return !s[x.key]; });
    fresh.forEach(function (x) {
      showViaSW(x.title, x.body, { url: x.url, tag: "withlis-" + x.key });
      markSeen(x.key);
    });
    return fresh;
  }

  /* Notifikasi lokal (dipakai event dalam app) */
  function local(title, body, url) {
    if (!Store.get().profile.notify) return false;
    // Di APK aksi sendiri sudah ada toast — jangan spam notifikasi sistem.
    if (native()) return true;
    return showViaSW(title, body, { url: url || "" });
  }

  window.Notify = {
    supported: supported,
    permission: permission,
    request: request,
    show: show,
    showViaSW: showViaSW,
    local: local,
    notifyDiff: notifyDiff,
    markSeen: markSeen
  };
})();
