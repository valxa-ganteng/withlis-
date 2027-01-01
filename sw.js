/* Withlis service worker — offline-first app shell */
var CACHE = "withlis-v25";
var ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/tailwind-config.js",
  "./assets/background.js",
  "./assets/store.js",
  "./assets/icons.js",
  "./assets/link.js",
  "./assets/media.js",
  "./assets/screens.js",
  "./assets/maps.css",
  "./assets/maps.js",
  "./assets/maps-icons.svg",
  "./assets/sync.js",
  "./assets/auth.js",
  "./assets/notify.js",
  "./assets/app.js",
  "./assets/call.js",
  "./assets/widget.js",
  "./assets/icon.svg",
  "./assets/icon-maskable.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/apple-touch-icon.png",
  "./assets/icon-maskable-192.png",
  "./assets/icon-maskable-512.png",
  "./assets/favicon-32.png",
  "./assets/favicon-16.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* notifikasi dari halaman app (Notification API di luar app) */
self.addEventListener("message", function (e) {
  var d = e.data || {};
  if (d.type !== "withlis.notify") return;
  e.waitUntil(self.registration.showNotification(d.title || "Withlis", {
    body: d.body || "",
    icon: "assets/icon-192.png",
    badge: "assets/icon-192.png",
    tag: d.tag || "withlis",
    renotify: false,
    data: { url: d.url || "" },
    vibrate: [40, 30, 40]
  }));
});

/* push dari server (web push / FCM) */
self.addEventListener("push", function (e) {
  var payload = {};
  try { payload = e.data ? e.data.json() : {}; } catch (err) { payload = { title: "Withlis", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(payload.title || "Withlis", {
    body: payload.body || "",
    icon: "assets/icon-192.png",
    badge: "assets/icon-192.png",
    tag: payload.tag || "withlis",
    renotify: false,
    data: { url: payload.url || "" },
    vibrate: [40, 30, 40]
  }));
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || "";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if ("focus" in list[i]) {
          if (url && list[i].url.indexOf(url.split("#")[1] ? "#" + url.split("#")[1] : url) === -1) {
            try { list[i].navigate(url); } catch (err) {}
          }
          return list[i].focus();
        }
      }
      if (url && self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  // never cache Supabase API calls
  if (url.hostname.endsWith(".supabase.co")) return;

  e.respondWith(
    caches.match(req).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && res.status === 200 && url.origin === location.origin) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});
