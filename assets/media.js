/* ==========================================================================
   media.js — Withlis auto-fetch media sosial + deteksi lokasi
   ------------------------------------------------------------------
   Tanggung jawab:
     1. Memanggil backend extractor (Supabase Edge Function / Vercel API)
        → video bersih .mp4, thumbnail, caption, nama tempat, link Maps.
     2. Kalau backend tidak tersedia / gagal → fallback ke parser lokal
        (regex + keyword) supaya aplikasi tetap jalan mulus.
     3. Selalu menyertakan opsi input manual (tidak pernah memblokir user).

   Konfigurasi backend (opsional, ada di localStorage):
     withlis.extractor.v1 = { url: "https://xxx.supabase.co/functions/v1/withlis-extract" }
   Kalau kosong → pakai default Supabase Edge Function Withlis.
   ========================================================================== */
(function () {
  "use strict";

  var CONFIG_KEY = "withlis.extractor.v1";

  /* Default: Supabase Edge Function Withlis (deploy via README).
     Kalau belum di-deploy, extractor otomatis nonaktif & fallback ke parser lokal. */
  var DEFAULT_ENDPOINTS = [
    "https://yurrdewwffpptssxjqba.supabase.co/functions/v1/withlis-extract"
  ];

  var TIMEOUT_MS = 22000;

  function endpoints() {
    var list = [];
    try {
      var cfg = JSON.parse(localStorage.getItem(CONFIG_KEY) || "null");
      if (cfg && cfg.url) list.push(cfg.url);
    } catch (e) {}
    return list.concat(DEFAULT_ENDPOINTS);
  }

  /* ---------------------------------------------------------- parser lokal
     Mirrors backend/extract-core.js supaya lokasi tetap terdeteksi walau
     backend tidak hidup.                        */

  function decodeEntities(s) {
    return String(s || "")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&#x27;/g, "'")
      .replace(/&#(\d+);/g, function (_, d) { return String.fromCharCode(Number(d)); });
  }

  function cleanCaption(text) {
    var t = String(text || "");
    t = t.replace(/https?:\/\/\S+/gi, " ");
    t = t.replace(/#[\p{L}\p{N}_]+/gu, " ");
    t = t.replace(/@[\p{L}\p{N}_.]+/gu, " ");
    t = t.replace(/[\p{So}\p{Sk}\p{Cf}\uFE0F\u200D]/gu, " ");
    return t.replace(/\s+/g, " ").trim();
  }

  function captionWithMarkers(text) {
    var t = String(text || "");
    t = t.replace(/https?:\/\/\S+/gi, " ");
    t = t.replace(/#[\p{L}\p{N}_]+/gu, " ");
    t = t.replace(/[\p{So}\p{Sk}\p{Cf}\uFE0F\u200D]/gu, function (m) {
      return m === "\u{1F4CD}" ? " \u{1F4CD} " : " ";
    });
    t = t.replace(/@[\p{L}\p{N}_.]+/gu, " ");
    return t.replace(/\s+/g, " ").trim();
  }

  var RE_MARKER =
    /(?:\u{1F4CD}|\b(?:lokasi|alamat|address|location|spot|tempat)\b)\s*[:\-–—]?\s*([^,;\n\r]{2,90})/iu;
  var RE_DI = /\b(?:di|at|kawasan)\s+((?:[A-Z][\p{L}\p{N}'&.-]*)(?:\s+[A-Z][\p{L}\p{N}'&.-]*){0,3})/u;
  var PLACE_SUFFIX =
    /(?:Cafe|Kafe|Coffee|Restaurant|Restoran|Resto|Bakery|Gery|Bakso|Warung|Kedai|Rumah Makan|Hotel|Resort|Mall|Plaza|Pasar|Taman|Park|Museum|Galeri|Gallery|Kebun|Hutan|Pantai|Beach|Gunung|Kawah|Village|Kampung|Desa|Sekolah|Universitas|Kampus|Rumah|Bistro|Studio|Store|Group|Center|Centre|Tower|House|Outlet|Roastery)\b/iu;
  var GENERIC_PLACE_WORD =
    /^(?:Kafe|Cafe|Coffee|Restoran|Restaurant|Resto|Rumah Makan|Warung|Kedai|Bakery|Bakso|Gery|Mart|Shop|Toko|Store|Hotel|Resort|Mall|Plaza|Pasar|Taman|Park|Museum|Galeri|Gallery|Kebun|Hutan|Pantai|Beach|Gunung|Kawah|Village|Kampung|Desa|Sekolah|Universitas|Kampus|Rumah|Bistro|Studio|Group|Center|Centre|Tower|House|Outlet|Roastery)\b/i;
  var NOISE_WORDS = {
    "the": 1, "this": 1, "that": 1, "these": 1, "those": 1, "kalian": 1, "kita": 1,
    "anda": 1, "saya": 1, "yuk": 1, "yok": 1, "here": 1, "there": 1, "video": 1,
    "fyp": 1, "viral": 1, "cantik": 1, "bagus": 1, "enak": 1, "murah": 1,
    "instagram": 1, "tiktok": 1, "recommend": 1, "cobain": 1, "coba": 1
  };
  var CITY_HINT =
    /\b(Labuan Bajo|Jakarta|Bandung|Surabaya|Yogyakarta|Yogya|Surakarta|Semarang|Makassar|Medan|Bekasi|Tangerang|Depok|Bogor|Cirebon|Palu|Manado|Ambon|Banda|Papua|Bali|Lombok|Sumbawa|Komodo|Bromo|Ijen|Mandalika|Labuan|Danau|Tanjung|Karang|Banyuwangi|Jember|Probolinggo|Pasuruan|Sidoarjo|Malang|Kediri|Nganjuk|Madiun|Lima|Cebu|Manila|Bangkok|Singapore|Johor|Kuala Lumpur|Kota|Kabupaten|Kecamatan|Desa)\b/gi;

  function isPlausiblePlace(name) {
    var n = String(name || "").trim();
    if (!n || n.length < 3 || n.length > 70) return false;
    var words = n.split(/\s+/);
    if (words.length > 5) return false;
    var allNoise = words.every(function (w) { return NOISE_WORDS[w.toLowerCase()]; });
    if (allNoise) return false;
    if (PLACE_SUFFIX.test(n)) return true;
    if (/^[\p{Lu}]/u.test(n)) return true;
    if (GENERIC_PLACE_WORD.test(n) && words.length >= 2) return true;
    return false;
  }

  function pickCity(text, placeName) {
    if (!placeName) return "";
    var rest = String(text).split(placeName).slice(1).join(" ");
    var re = new RegExp(CITY_HINT.source, "gi");
    var hits = [];
    var m;
    while ((m = re.exec(rest)) !== null) hits.push(m[0]);
    if (!hits.length) {
      re.lastIndex = 0;
      while ((m = re.exec(String(text))) !== null) hits.push(m[0]);
    }
    if (!hits.length) return "";
    hits.sort(function (a, b) { return b.length - a.length; });
    var city = hits[0];
    if (placeName.toLowerCase().indexOf(city.toLowerCase()) !== -1) return "";
    return city;
  }

  function extractPlaceFromText(text) {
    var raw = captionWithMarkers(text);
    if (!raw || raw.length < 3) return null;

    var m1 = RE_MARKER.exec(raw);
    if (m1) {
      var name = m1[1].trim()
        .replace(/^\s*(?:lokasi|alamat|address|location|spot|tempat)\s*[:\-–—]?\s*/i, "")
        .replace(/^(?:adalah|yaitu|at|di)\s+/i, "")
        .split(/\s+(?:dan|yang|dengan|buka|hari|weekend|malam|siang|pagi|sore|jam)\s+/i)[0]
        .trim();
      if (isPlausiblePlace(name)) {
        var c1 = pickCity(raw, name);
        return { name: c1 ? name + ", " + c1 : name, city: c1, method: "marker" };
      }
    }

    var m2 = RE_DI.exec(raw);
    if (m2) {
      var n2 = m2[1].trim();
      if (isPlausiblePlace(n2) && !NOISE_WORDS[n2.toLowerCase()]) {
        var c2 = pickCity(raw, n2);
        return { name: c2 ? n2 + ", " + c2 : n2, city: c2, method: "phrase" };
      }
    }

    var m3 = /((?:[A-Z][\p{L}\p{N}'&.-]*\s+){0,2}[A-Z][\p{L}\p{N}'&.-]*(?:Cafe|Kafe|Restaurant|Resto|Coffee|Studio|Store|Bakery|Gallery|Museum|Mall|Taman|Hotel|Resort|Bistro|Group|Bar)\b)/u.exec(raw);
    if (m3 && isPlausiblePlace(m3[1])) {
      var c3 = pickCity(raw, m3[1]);
      var nm3 = m3[1].trim();
      return { name: c3 ? nm3 + ", " + c3 : nm3, city: c3, method: "suffix" };
    }

    return null;
  }

  function buildMapsUrl(placeName) {
    var q = String(placeName || "").trim();
    if (!q) return "";
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
  }

  function resolveLocation(caption) {
    var hit = extractPlaceFromText(caption);
    if (!hit) return { location_name: "", maps_url: "", location_method: "" };
    return {
      location_name: hit.name,
      maps_url: buildMapsUrl(hit.name),
      location_method: hit.method
    };
  }

  /* ------------------------------------------------------ backend call */

  function fetchWithTimeout(url, opts, ms) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms || TIMEOUT_MS);
    var opt = opts || {};
    if (ctl) opt.signal = ctl.signal;
    // PENTING: pakai window.fetch — fungsi lokal bernama "fetch" akan
    // memblokir referensi global dan memicu rekursi tak terbatas.
    return window.fetch(url, opt).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error("http_" + r.status);
      return r.json();
    }, function (e) {
      clearTimeout(timer);
      throw e;
    });
  }

  /**
   * Panggil backend extractor. Coba endpoint berurutan; balik null kalau semua gagal.
   */
  function callBackend(url) {
    var list = endpoints();
    var i = 0;
    function attempt() {
      if (i >= list.length) return Promise.resolve(null);
      var ep = list[i++];
      return fetchWithTimeout(ep, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url })
      }, TIMEOUT_MS).then(function (j) {
        if (j && j.ok) return j;
        throw new Error((j && j.reason) || "bad_response");
      }).catch(function () {
        return attempt();
      });
    }
    return attempt();
  }

  /* -------------------------------------------------------------- public */

  /**
   * Ambil media + lokasi dari sebuah URL.
   * Selalu resolve (tidak pernah reject) dengan bentuk:
   *   { ok, videoUrl, poster, title, caption, platform, locationName, mapsUrl, reason }
   */
  function extract(url) {
    var u = String(url || "").trim();
    if (!/^https?:\/\//i.test(u)) {
      return Promise.resolve({ ok: false, reason: "invalid_url" });
    }

    return callBackend(u).then(function (data) {
      if (data && data.ok) {
        var loc = {
          location_name: data.location_name || "",
          maps_url: data.maps_url || ""
        };
        // Kalau backend tidak menemukan lokasi, coba lagi di frontend
        if (!loc.location_name) {
          var l2 = resolveLocation(data.caption || data.title || "");
          loc.location_name = l2.location_name;
          loc.maps_url = l2.maps_url;
        }
        return {
          ok: true,
          backend: true,
          platform: data.platform || "",
          kind: data.kind || "video",
          videoUrl: data.video_url || "",
          poster: data.thumbnail_url || "",
          title: data.title || "",
          caption: data.caption || "",
          author: data.author || "",
          youtubeEmbed: data.youtube_embed || "",
          youtubeId: data.youtube_id || "",
          locationName: loc.location_name,
          mapsUrl: loc.maps_url,
          reason: ""
        };
      }
      // Backend tidak tersedia / gagal → tetap coba ambil caption lokal
      return localFallback(u, data && data.reason);
    }, function () {
      return localFallback(u, "network_error");
    });
  }

  /* ------------------------------------------------------ client fallback
     TikTok: endpoint tikwm.com mengizinkan CORS → bisa dipanggil langsung
     dari browser tanpa backend. dipakai kalau backend extractor tidak ada. */

  function fetchTikwmDirect(url) {
    var api = "https://www.tikwm.com/api/?url=" + encodeURIComponent(url);
    return window.fetch(api, { headers: { Accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error("http_" + r.status); return r.json(); })
      .then(function (j) {
        if (!j || j.code !== 0 || !j.data) throw new Error("tikwm_parse");
        var d = j.data;
        return {
          ok: true,
          backend: false,
          platform: "tiktok",
          kind: "video",
          videoUrl: d.play || d.wmplay || "",
          poster: d.cover || d.origin_cover || d.ai_dynamic_cover || "",
          title: cleanCaption(d.title || ""),
          caption: d.title || "",
          author: d.author ? (d.author.unique_id || d.author.nickname || "") : "",
          youtubeEmbed: "",
          youtubeId: "",
          locationName: "",
          mapsUrl: "",
          reason: ""
        };
      });
  }

  function isTikTok(u) { return /tiktok\.com|douyin\.com/i.test(String(u || "")); }

  function isYouTube(u) { return /youtube\.com|youtu\.be/i.test(String(u || "")); }

  /* YouTube: thumbnail & embed bisa disusun langsung dari video ID
     (tidak butuh API) → bisa dipakai sebagai fallback client-side. */
  function youtubeIdOf(u) {
    var s = String(u || "");
    var m = s.match(/[?&]v=([A-Za-z0-9_-]{11})/) ||
            s.match(/youtu\.be\/([A-Za-z0-9_-]{11})/) ||
            s.match(/(?:embed|shorts|v)\/([A-Za-z0-9_-]{11})/);
    return m ? m[1] : "";
  }

  function fetchYoutubeDirect(url) {
    var id = youtubeIdOf(url);
    if (!id) return Promise.resolve(null);
    return window.fetch("https://i.ytimg.com/vi/" + id + "/maxresdefault.jpg", { method: "HEAD" })
      .then(function (r) {
        var thumb = r.ok
          ? "https://i.ytimg.com/vi/" + id + "/maxresdefault.jpg"
          : "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg";
        return {
          ok: true,
          backend: false,
          platform: "youtube",
          kind: "video",
          videoUrl: "",
          poster: thumb,
          title: "",
          caption: "",
          author: "",
          youtubeEmbed: "https://www.youtube-nocookie.com/embed/" + id +
            "?modestbranding=1&rel=0&controls=1&playsinline=1&iv_load_policy=3",
          youtubeId: id,
          locationName: "",
          mapsUrl: "",
          reason: ""
        };
      })
      .catch(function () { return null; });
  }

  /**
   * Fallback lokal: pakai TikTok direct (CORS-ok) lalu LinkParser
   * (microlink / oembed) untuk sumber lain. Tidak pernah gagal total —
   * kalau tidak ada metadata, tetap return objek dengan reason supaya UI
   * bisa fallback ke input manual.
   */
  function localFallback(url, reason) {
    // 1) TikTok langsung (CORS-friendly)
    var tt = isTikTok(url)
      ? fetchTikwmDirect(url).then(function (res) {
          var loc = resolveLocation(res.caption || res.title || "");
          res.locationName = loc.location_name;
          res.mapsUrl = loc.maps_url;
          return res;
        }).catch(function () { return null; })
      : Promise.resolve(null);

    return tt.then(function (direct) {
      if (direct) return direct;

      // 2) YouTube langsung (thumbnail + embed, tanpa API)
      var yt = isYouTube(url)
        ? fetchYoutubeDirect(url).then(function (res) {
            if (!res) return null;
            var loc = resolveLocation(res.caption || res.title || "");
            res.locationName = loc.location_name;
            res.mapsUrl = loc.maps_url;
            return res;
          })
        : Promise.resolve(null);

      return yt.then(function (ydirect) {
        if (ydirect) return ydirect;
        return linkParserFallback(url, reason);
      });
    });
  }

  function linkParserFallback(url, reason) {
    if (!window.LinkParser) {
      return { ok: false, reason: reason || "no_parser" };
    }
    var p;
    try { p = LinkParser.parse(url); } catch (e) { p = null; }
    if (!p) return { ok: false, reason: reason || "parse_failed" };

    var work = Promise.resolve(null);
    try {
      work = LinkParser.resolve ? LinkParser.resolve(url) : LinkParser.enrich(p);
    } catch (e) { work = Promise.resolve(null); }

    return work.then(function (q) {
      var meta = q && q.kind !== "short" ? q : p;
      var caption = (meta.desc || meta.title || "");
      var loc = resolveLocation(caption);
      var hasSomething = !!(meta.title || meta.desc || meta.thumb);
      return {
        ok: hasSomething,
        backend: false,
        platform: meta.source || "",
        kind: meta.kind || "link",
        videoUrl: "",
        poster: meta.thumb || "",
        title: meta.title || "",
        caption: caption,
        author: meta.handle || "",
        youtubeEmbed: "",
        youtubeId: "",
        locationName: loc.location_name,
        mapsUrl: loc.maps_url,
        reason: hasSomething ? "" : (reason || "no_metadata")
      };
    }).catch(function () {
      return { ok: false, reason: reason || "fallback_failed" };
    });
  }

  window.WithlisMedia = {
    fetch: extract,
    extract: extract,
    resolveLocation: resolveLocation,
    extractPlaceFromText: extractPlaceFromText,
    cleanCaption: cleanCaption,
    buildMapsUrl: buildMapsUrl,
    setEndpoint: function (u) {
      try { localStorage.setItem(CONFIG_KEY, JSON.stringify({ url: u })); } catch (e) {}
    },
    getEndpoint: function () {
      try { return JSON.parse(localStorage.getItem(CONFIG_KEY) || "null"); } catch (e) { return null; }
    }
  };
})();
