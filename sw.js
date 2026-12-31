/* Withlis service worker — offline-first app shell */
var CACHE = "withlis-v2";
var ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/tailwind-config.js",
  "./assets/store.js",
  "./assets/icons.js",
  "./assets/screens.js",
  "./assets/sync.js",
  "./assets/app.js",
  "./assets/icon.svg",
  "./assets/icon-maskable.svg"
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
