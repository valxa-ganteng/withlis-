/* ==========================================================================
   notify.js — Notifikasi aplikasi (dalam app & di luar app)
   - Web Notifications API (bisa muncul di lock screen / notification bar)
   - Service worker push handler (untuk web push / FCM bawaan Android shell)
   - Deteksi perubahan dari partner → notifikasi otomatis
   ========================================================================== */
(function () {
  "use strict";

  var SEEN_KEY = "withlis.notify.seen.v1";

  function supported() {
    return typeof window !== "undefined" && "Notification" in window;
  }

  function permission() {
    return supported() ? Notification.permission : "unsupported";
  }

  function request(cb) {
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
    if (!supported() || Notification.permission !== "granted") return false;
    opts = opts || {};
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
