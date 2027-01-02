/* ==========================================================================
   media.js — Withlis auto-fetch media sosial + deteksi lokasi
   ------------------------------------------------------------------
   Tanggung jawab:
     1. Memanggil backend extractor (Supabase Edge Function / Vercel API)
        → video bersih .mp4, thumbnail, caption, nama tempat, link Maps.
     2. Kalau backend tidak tersedia / gagal → fallback ke ekstraktor publik
        bebas CORS langsung dari browser:
          • TikTok    → tikwm.com (hdplay / play = mp4 tanpa watermark)
          • YouTube   → thumbnail HD + iframe embed minimalis
          • Instagram → unduh HTML publik (og:video / og:image / caption)
     3. Selalu menyertakan opsi input manual (tidak pernah memblokir user).

   Konfigurasi backend (opsional, ada di localStorage):
     withlis.extractor.v1 = { url: "https://xxx.supabase.co/functions/v1/withlis-extract" }
   ========================================================================== */
(function () {
  "use strict";

  var CONFIG_KEY = "withlis.extractor.v1";

  /* Default: Supabase Edge Function Withlis. Kalau belum di-deploy (404),
     backend otomatis di-skip selama sesi ini dan fallback lokal dipakai. */
  /* Backend extractor opsional. Kalau endpoint tidak ada (belum di-deploy),
     backend otomatis di-skip dan ekstraktor publik (tikwm/IG/YouTube) dipakai. */
  var DEFAULT_ENDPOINTS = [
    "https://yurrdewwffpptssxjqba.supabase.co/functions/v1/withlis-extract"
  ];

  var TIMEOUT_MS = 12000;
  var backendDeadUntil = 0; // jangan coba backend lagi kalau baru saja 404
  var backendProbed = false; // cukup satu probe per sesi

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
      .replace(/&#x2F;/g, "/")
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
  var RE_DI = /\b(?:di|at|kawasan|ke)\s+((?:[A-Z][\p{L}\p{N}'&.-]*)(?:\s+[A-Z][\p{L}\p{N}'&.-]*){0,3})/u;
  var PLACE_SUFFIX =
    /(?:Cafe|Kafe|Coffee|Restaurant|Restoran|Resto|Bakery|Gery|Bakso|Warung|Kedai|Rumah Makan|Hotel|Resort|Mall|Plaza|Pasar|Taman|Park|Museum|Galeri|Gallery|Kebun|Hutan|Pantai|Beach|Gunung|Kawah|Village|Kampung|Desa|Sekolah|Universitas|Kampus|Rumah|Bistro|Studio|Store|Group|Center|Centre|Tower|House|Outlet|Roastery|Bar|Hangar|Gudang|Beras|Pangan|Mainan|Villa|Homestay|Guesthouse|Cottage)\b/iu;
  var GENERIC_PLACE_WORD =
    /^(?:Kafe|Cafe|Coffee|Restoran|Restaurant|Resto|Rumah Makan|Warung|Kedai|Bakery|Bakso|Gery|Mart|Shop|Toko|Store|Hotel|Resort|Mall|Plaza|Pasar|Taman|Park|Museum|Galeri|Gallery|Kebun|Hutan|Pantai|Beach|Gunung|Kawah|Village|Kampung|Desa|Sekolah|Universitas|Kampus|Rumah|Bistro|Studio|Group|Center|Centre|Tower|House|Outlet|Roastery|Hangar|Gudang|Beras|Pangan|Mainan|Villa)\b/i;
  var NOISE_WORDS = {
    "the": 1, "this": 1, "that": 1, "these": 1, "those": 1, "kalian": 1, "kita": 1,
    "anda": 1, "saya": 1, "yuk": 1, "yok": 1, "here": 1, "there": 1, "video": 1,
    "fyp": 1, "viral": 1, "cantik": 1, "bagus": 1, "enak": 1, "murah": 1,
    "instagram": 1, "tiktok": 1, "recommend": 1, "rekomen": 1, "cobain": 1,
    "coba": 1, "comodity": 1, "pasti": 1, "worth": 1, "worthit": 1, "dibagian": 1,
    "bagian": 1, "sini": 1, "situ": 1, "tempat": 1, "sana": 1, "rumah": 1, "kamar": 1
  };
  var CITY_HINT =
    /\b(Labuan Bajo|Jakarta|Bandung|Surabaya|Yogyakarta|Yogya|Surakarta|Semarang|Makassar|Medan|Bekasi|Tangerang|Depok|Bogor|Cirebon|Palu|Manado|Ambon|Banda|Papua|Bali|Lombok|Sumbawa|Komodo|Bromo|Ijen|Mandalika|Labuan|Danau|Tanjung|Karang|Banyuwangi|Jember|Probolinggo|Pasuruan|Sidoarjo|Malang|Kediri|Nganjuk|Madiun|Lima|Cebu|Manila|Bangkok|Singapore|Johor|Kuala Lumpur|Kota|Kabupaten|Kecamatan|Desa|Bintaro|BSD|Kemang|Senayan|Sudirman|Blok M|Kuta|Ubud|Canggu|Seminyak|Sanur|Nusa Dua)\b/gi;

  /* ---------------------------------------------------------------------
     POI TikTok: hashtag (#gokana #ciwalk #bandung) + teks caption.
     Contoh: "#gokana #ciwalk #bandung" -> "Gokana Ciwalk Bandung"
     --------------------------------------------------------------------- */
  var RE_HASHTAG = /#([\p{L}\p{N}_]+)/gu;
  var TAG_NOISE = {
    "fyp": 1, "fypシ": 1, "fy": 1, "foryou": 1, "foryoupage": 1, "viral": 1, "viralvideo": 1,
    "trending": 1, "tiktok": 1, "tiktokindonesia": 1, "explore": 1, "reels": 1, "reel": 1,
    "recommended": 1, "rekomendasi": 1, "kuliner": 1, "kulinerindonesia": 1, "foodie": 1,
    "food": 1, "makanan": 1, "makan": 1, "jajan": 1, "jajanan": 1, "vlog": 1, "shorts": 1,
    "video": 1, "indonesia": 1, "info": 1, "promo": 1, "murah": 1, "enak": 1, "wisata": 1,
    "travel": 1, "holiday": 1, "liburan": 1, "cafe": 1, "coffee": 1, "kopi": 1, "resto": 1,
    "sponsored": 1, "ads": 1, "ad": 1, "ootd": 1, "aesthetic": 1,
    "semangat": 1, "inbox": 1, "dong": 1, "banged": 1, "ganteng": 1, "macamacam": 1,
    "petsoftiktok": 1, "pets": 1, "puppy": 1, "catsoftiktok": 1, "dogsoftiktok": 1,
    "petlovers": 1, "petlover": 1, "doglovers": 1, "catlovers": 1, "animalsoftiktok": 1,
    "prank": 1, "pranks": 1, "comedy": 1, "funny": 1, "meme": 1, "memes": 1,
    "love": 1, "couplegoals": 1, "relationshipgoals": 1, "wedding": 1, "dance": 1,
    "checkout": 1, "keranjang": 1, "keranjang": 1, "cod": 1, "ready": 1, "readytostock": 1,
    "fix": 1, "fixbogus": 1, "original": 1, "resmi": 1, "official": 1, "promo": 1,
    "diskon": 1, "discount": 1, "giveaway": 1, "giveawayindonesia": 1, "giveawayindonesian": 1,
    "gratis": 1, "free": 1, "shopeepay": 1, "tokopedia": 1, "shopeeid": 1, "seller": 1,
    "racun": 1, "racunshopee": 1, "racundunia": 1, "racunstore": 1, "racunolshop": 1,
    "2024": 1, "2025": 1, "2026": 1, "2023": 1, "2022": 1, "2021": 1
  };
  /* Tag yang Isinya cuma angka → bukan nama tempat. */
  var TAG_NUMERIC = /^[\d\s]+$/;
  var CITY_HINT_EXACT = /^(?:Jakarta|Bandung|Surabaya|Yogyakarta|Yogya|Semarang|Medan|Makassar|Bekasi|Tangerang|Depok|Bogor|Cirebon|Malang|Kediri|Denpasar|Bali|Lombok|Banten|Jawa|Sumatra|Kalimantan|Sulawesi|Papua)$/i;

  function hashtagsOf(text) {
    var out = [];
    var m;
    RE_HASHTAG.lastIndex = 0;
    while ((m = RE_HASHTAG.exec(String(text || ""))) !== null) {
      var tag = m[1].replace(/_/g, " ").trim();
      if (!tag || tag.length < 2) continue;
      var low = tag.toLowerCase().replace(/\s+/g, "");
      if (TAG_NOISE[low]) continue;
      if (TAG_NUMERIC.test(tag)) continue;
      if (tag.indexOf(" ") === -1 && tag.length < 3) continue;
      out.push(tag);
    }
    return out;
  }

  function titleCaseWords(t) {
    return String(t || "").split(/\s+/).map(function (w) {
      if (!w) return w;
      if (/^[A-Z0-9]{2,}$/.test(w)) return w; // singkatan / kode
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    }).join(" ");
  }

  function extractPlaceFromHashtags(text) {
    var tags = hashtagsOf(text);
    if (!tags.length) return null;
    var place = [];
    var city = "";
    var tagHasSuffix = tags.some(function (t) { return PLACE_SUFFIX.test(t); });
    tags.forEach(function (t) {
      var words = t.split(/\s+/).filter(Boolean);
      var isCity = CITY_HINT_EXACT.test(t) || CITY_HINT_EXACT.test(words[0]);
      if (isCity && !city) {
        city = titleCaseWords(words[0]);
        // sisanya (kalau ada) tetap dianggap nama tempat
        words.slice(1).forEach(function (w) { if (!NOISE_WORDS[w.toLowerCase()]) place.push(w); });
        return;
      }
      words.forEach(function (w) {
        if (NOISE_WORDS[w.toLowerCase()]) return;
        // tag generik tanpa indikasi tempat (mis. #makan #enak) diabaikan
        if (!tagHasSuffix && words.length === 1 && w.length < 4) return;
        place.push(w);
      });
    });
    if (!place.length && !city) return null;
    var name = titleCaseWords(place.slice(0, 4).join(" "));
    if (city && name.toLowerCase().indexOf(city.toLowerCase()) === -1) {
      name = (name ? name + " " : "") + city;
    }
    if (!name || name.length < 3) return null;
    return { name: name, city: city, method: "hashtag" };
  }

  /* Gabungan hashtag + teks caption → satu nama tempat. */
  /* Alamat jalan ("di Jl Arjuna Bandung") + nama usaha setelah 📍. */
  function extractAddress(text) {
    var raw = String(text || "");
    var m = /\b(?:[Jj]l|[Jj]ln|[Jj]alan|JL|JALAN)\b\.?[ \t]*([A-Z0-9][\w'.-]*(?:[ \t]+[A-Z0-9][\w'.-]*){0,3}(?:[ \t]+[Nn]o\.?[ \t]*\d+)?)/.exec(raw);
    if (!m) return null;
    var name = "Jl " + m[1].replace(/[.\-]+$/, "");
    var city = (raw.match(new RegExp(CITY_HINT.source, "i")) || [""])[0];
    if (city && name.toLowerCase().indexOf(city.toLowerCase()) === -1) name += " " + city;
    var venue = /\u{1F4CD}[ \t]*@?([A-Z][\w'&.-]*(?:[ \t]+[A-Z][\w'&.-]*){0,3})/u.exec(raw);
    if (venue && !/^(?:Jl|Jln|Jalan)\b/i.test(venue[1])) name = venue[1] + ", " + name;
    return { name: name, city: city, method: "address" };
  }

  function extractPlace(text) {
    var address = extractAddress(text);
    if (address) return address;
    var fromTags = extractPlaceFromHashtags(text);
    var fromText = extractPlaceFromText(text);
    if (fromTags && fromText) {
      var a = fromTags.name.toLowerCase();
      var b = fromText.name.toLowerCase();
      if (b.indexOf(a) !== -1) return fromText;      // caption lebih lengkap
      if (a.indexOf(b) !== -1) return fromTags;
      return fromTags;                               // hashtag biasanya POI eksplisit
    }
    return fromTags || fromText || null;
  }

  function isPlausiblePlace(name, opts) {
    var strict = opts && opts.strict;
    var n = String(name || "").trim();
    if (!n || n.length < 3 || n.length > 70) return false;
    var words = n.split(/\s+/);
    if (words.length > 5) return false;
    var allNoise = words.every(function (w) { return NOISE_WORDS[w.toLowerCase()]; });
    if (allNoise) return false;
    if (PLACE_SUFFIX.test(n)) return true;
    if (/^[\p{Lu}]/u.test(n)) return true;
    if (!strict && GENERIC_PLACE_WORD.test(n) && words.length >= 2) return true;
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
      if (isPlausiblePlace(name, { strict: false })) {
        var c1 = pickCity(raw, name);
        return { name: c1 ? name + ", " + c1 : name, city: c1, method: "marker" };
      }
    }

    var m2 = RE_DI.exec(raw);
    if (m2) {
      var n2 = m2[1].trim();
      if (isPlausiblePlace(n2, { strict: false }) && !NOISE_WORDS[n2.toLowerCase()]) {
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
    var hit = extractPlace(caption);
    if (!hit) return { location_name: "", maps_url: "", location_method: "" };
    return {
      location_name: hit.name,
      maps_url: buildMapsUrl(hit.name),
      location_method: hit.method
    };
  }

  /* ------------------------------------------------------ http helpers */

  /* fetch dengan timeout + abort. PENTING: selalu window.fetch (bukan nama lokal). */
  function fetchAbortable(url, opts, ms) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var opt = {};
    for (var k in (opts || {})) opt[k] = opts[k];
    if (ctl) opt.signal = ctl.signal;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms || TIMEOUT_MS);
    return window.fetch(url, opt).then(function (r) {
      clearTimeout(timer);
      return r;
    }, function (e) {
      clearTimeout(timer);
      throw e;
    });
  }

  function fetchJson(url, opts, ms) {
    return fetchAbortable(url, opts, ms).then(function (r) {
      if (!r.ok) { var err = new Error("http_" + r.status); err.status = r.status; throw err; }
      return r.json();
    });
  }

  /* ----------------------------------------------- platform detectors */

  function isTikTok(u) { return /tiktok\.com|douyin\.com/i.test(String(u || "")); }
  function isInstagram(u) { return /instagram\.com|instagr\.am/i.test(String(u || "")); }
  function isYouTube(u) { return /youtube\.com|youtu\.be/i.test(String(u || "")); }

  function instagramIdOf(u) {
    var m = String(u || "").match(/instagram\.com\/(?:[^\/\?#]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
    return m ? { type: (m[1].toLowerCase().indexOf("reel") === 0 ? "reel" : m[1].toLowerCase()), id: m[2] } : null;
  }

  /* ------------------------------------------------------ backend call */

  function callBackend(url) {
    if (Date.now() < backendDeadUntil) return Promise.resolve(null);
    var list = endpoints();
    var i = 0;
    function attempt() {
      if (i >= list.length) return Promise.resolve(null);
      var ep = list[i++];
      return fetchJson(ep, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url })
      }, TIMEOUT_MS).then(function (j) {
        if (j && j.ok) return j;
        throw new Error((j && j.reason) || "bad_response");
      }).catch(function (e) {
        // 404 / network error → tandai backend mati sebentar supaya tidak lambat
        if (e && (e.status === 404 || e.name === "AbortError" || e.name === "TypeError" || e.message === "Failed to fetch")) {
          backendDeadUntil = Date.now() + 5 * 60 * 1000;
          return null;
        }
        return attempt();
      });
    }
    // backend opsional: kalau tidak hidup, PENTING fallback ke ekstraktor publik
    // tanpa memunculkan error CORS di konsol.
    return attempt().catch(function () { return null; });
  }

  /* ------------------------------------------------------ public API */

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
      return localFallback(u, data && data.reason);
    }, function () {
      return localFallback(u, "network_error");
    });
  }

  /* ------------------------------------------------------ TikTok (tikwm) */

  function absoluteTikwm(u) {
    if (!u) return "";
    if (/^https?:\/\//i.test(u)) return u;
    return "https://www.tikwm.com" + (u.charAt(0) === "/" ? "" : "/") + u;
  }

  /* POI / lokasi dari respon tikwm (kalau ada): anchors, poi, location, place. */
  function tiktokPoiOf(d) {
    var out = { name: "", maps: "" };
    if (!d) return out;
    var cand = [d.location, d.poi, d.place, d.location_name, d.address];
    if (d.anchors && typeof d.anchors === "object") {
      cand.push(d.anchors);
      if (d.anchors.extra) cand.push(d.anchors.extra);
      if (d.anchors.name) cand.push(d.anchors.name);
    }
    if (Array.isArray(d.anchors_extras)) cand = cand.concat(d.anchors_extras);
    for (var i = 0; i < cand.length; i++) {
      var c = cand[i];
      if (!c) continue;
      if (typeof c === "string") {
        var t = c.trim();
        if (t.length >= 3 && t.length < 90 && !/^\{/.test(t)) { out.name = t; break; }
      } else if (typeof c === "object") {
        var nm = c.name || c.title || c.poi_name || c.location_name || "";
        if (nm) { out.name = String(nm).trim(); }
        var addr = c.address || c.address_info || c.full_address || "";
        if (addr && out.name && String(addr).toLowerCase().indexOf(out.name.toLowerCase()) === -1) {
          out.name = out.name + ", " + String(addr).trim();
        }
        if (out.name) break;
      }
    }
    if (out.name) {
      var hit = extractPlace(out.name);
      if (hit) out.name = hit.name;
      out.maps = buildMapsUrl(out.name);
    }
    return out;
  }

  /**
   * tikwm.com → CORS `*`, gratis, tanpa key.
   * `hd=1` → field `hdplay` (mp4 HD tanpa watermark); fallback `play`.
   */
  function fetchTikwmDirect(url) {
    var api = "https://www.tikwm.com/api/?url=" + encodeURIComponent(url) + "&hd=1";
    return fetchJson(api, { headers: { Accept: "application/json" } }, TIMEOUT_MS)
      .then(function (j) {
        if (!j || j.code !== 0 || !j.data) throw new Error("tikwm_parse");
        var d = j.data;
        var images = [];
        if (Array.isArray(d.images)) {
          images = d.images.map(absoluteTikwm).filter(Boolean);
        }
        /* postingan foto slide: "play" hanya musiknya, bukan video */
        var video = images.length ? "" : d.hdplay || d.play || d.wmplay || "";
        var poi = tiktokPoiOf(d);
        var loc = poi.name || "";
        var maps = poi.maps || "";
        if (!loc) {
          var hit = extractPlace(d.title || "");
          if (hit) { loc = hit.name; maps = buildMapsUrl(hit.name); }
        } else if (!maps) {
          maps = buildMapsUrl(loc);
        }
        return {
          ok: true,
          backend: false,
          platform: "tiktok",
          kind: video ? "video" : (images.length ? "photo" : "video"),
          videoUrl: video,
          poster: d.cover || d.origin_cover || d.ai_dynamic_cover || images[0] || "",
          images: images,
          title: cleanCaption(d.title || ""),
          caption: d.title || "",
          author: d.author ? (d.author.unique_id || d.author.nickname || "") : "",
          youtubeEmbed: "",
          youtubeId: "",
          locationName: loc,
          mapsUrl: maps,
          reason: ""
        };
      });
  }

  /* ------------------------------------------------------ YouTube direct */

  function youtubeIdOf(u) {
    var s = String(u || "");
    var m = s.match(/[?&]v=([A-Za-z0-9_-]{11})/) ||
            s.match(/youtu\.be\/([A-Za-z0-9_-]{11})/) ||
            s.match(/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/);
    return m ? m[1] : "";
  }

  function fetchYoutubeDirect(url) {
    var id = youtubeIdOf(url);
    if (!id) return Promise.resolve(null);
    return fetchAbortable("https://i.ytimg.com/vi/" + id + "/maxresdefault.jpg", { method: "HEAD" }, 6000)
      .then(function (r) {
        var thumb = (r.ok && Number(r.headers.get("content-length") || 1) > 5000)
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

  /* ------------------------------------------------------ Instagram */

  /* Instagram memblokir scraping server-side: halaman utama memasang
     X-Frame-Options: DENY dan versi login-less hanya menampilkan "Watch this
     reel in the app". Dua jalur yang masih bisa dipakai dari browser:
       1) embed resmi /embed/captioned/ (boleh di-iframe) → og:image + caption
       2) fetch halaman utama (redirect follow) → og:description/og:image
     Video .mp4 biasanya baru muncul kalau user sudah login di browser itu;
     kalau tidak, kita tampilkan cover + caption dan user bisa tempel link. */

  var IG_FRAME_ID = "withlis-ig-probe";

  function igEmbedUrl(canon) {
    var info = instagramIdOf(canon);
    if (!info) return canon;
    return "https://www.instagram.com/" + info.type + "/" + info.id +
      "/embed/captioned/?cr=1&v=14&wp=540&rd=https%3A%2F%2Fwithlis.app";
  }

  function probeInstagramInFrame(canon, timeoutMs) {
    return new Promise(function (resolve) {
      var doc = document;
      var body = doc.body || doc.getElementsByTagName("body")[0];
      if (!body) { resolve(null); return; }

      var old = doc.getElementById(IG_FRAME_ID);
      if (old && old.parentNode) old.parentNode.removeChild(old);

      var iframe = doc.createElement("iframe");
      iframe.id = IG_FRAME_ID;
      iframe.setAttribute("aria-hidden", "true");
      iframe.setAttribute("title", "probe");
      iframe.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;border:0;left:-9999px;top:0;";
      iframe.src = igEmbedUrl(canon);
      body.appendChild(iframe);

      var done = false;
      function finish(res) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { if (iframe.parentNode) iframe.parentNode.removeChild(iframe); } catch (e) {}
        resolve(res);
      }

      var timer = setTimeout(function () { finish(null); }, timeoutMs || 9000);

      iframe.onload = function () {
        var tries = 0;
        (function poll() {
          tries++;
          var res = readIgFrame(iframe);
          if (res) { finish(res); return; }
          if (tries > 12) { finish(null); return; }
          setTimeout(poll, 400);
        })();
      };
      iframe.onerror = function () { finish(null); };
    });
  }

  function readIgFrame(iframe) {
    var d;
    try { d = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document); } catch (e) { return null; }
    if (!d) return null;
    var meta = function (prop) {
      var el = d.querySelector('meta[property="' + prop + '"]') || d.querySelector('meta[name="' + prop + '"]');
      return el ? el.getAttribute("content") || "" : "";
    };
    var caption = meta("og:description") || meta("description") || "";
    var thumb = meta("og:image");
    if (!caption && !thumb) return null;
    // embed IG menaruh caption di .Caption / .CaptionComments
    if (!caption) {
      try {
        var cap = d.querySelector(".Caption, .CaptionComments, .EmbeddedCaption");
        if (cap) caption = (cap.textContent || "").trim();
      } catch (e) {}
    }
    var video = "";
    try {
      var vids = d.querySelectorAll("video");
      for (var i = 0; i < vids.length; i++) {
        var src = vids[i].getAttribute("src") || "";
        if (/^https?:/.test(src)) { video = src; break; }
      }
    } catch (e) {}
    return {
      ok: true,
      backend: false,
      platform: "instagram",
      kind: video ? "video" : (thumb ? "photo" : "reel"),
      videoUrl: video || "",
      poster: thumb || "",
      title: cleanCaption(caption).slice(0, 300),
      caption: caption || "",
      author: "",
      youtubeEmbed: "",
      youtubeId: "",
      locationName: "",
      mapsUrl: "",
      reason: ""
    };
  }

  /* Resolve link pendek instagram.com/share/... → URL kanonik.
     Di Android, bridge native (WithlisNative.resolveUrl) mengikuti redirect
     sungguhan; di web kita coba fetch (kalau CORS mengizinkan) lalu microlink. */
  function resolveInstagramUrl(raw) {
    var u = String(raw || "");
    if (instagramIdOf(u)) return Promise.resolve(u);

    var jobs = [];
    // 1) Bridge native Android
    if (window.WithlisNative && window.WithlisNative.resolveUrl) {
      jobs.push(new Promise(function (resolve) {
        var done = false;
        function fin(v) { if (!done) { done = true; resolve(v || ""); } }
        var cbId = "ig" + Date.now();
        try {
          window.__withlisResolve = function (finalUrl) { fin(finalUrl); };
          window.WithlisNative.resolveUrl(u, cbId);
          setTimeout(function () { fin(""); }, 5000);
        } catch (e) { fin(""); }
      }));
    }
    // 2) fetch biasa (IG kadang 301 tanpa CORS; kalau gagal → null)
    jobs.push(fetchAbortable(u, { redirect: "follow" }, 6000)
      .then(function (r) { return r.url || ""; })
      .catch(function () { return ""; }));
    // 3) microlink (CORS ok, mengikuti redirect)
    jobs.push(window.LinkParser && LinkParser.microlink
      ? LinkParser.microlink(u).then(function (d) { return (d && d.url) || ""; }).catch(function () { return ""; })
      : Promise.resolve(""));

    return Promise.all(jobs).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var v = list[i];
        if (v && instagramIdOf(v)) return v;
      }
      return u;
    });
  }

  function grabMeta(html, prop) {
    var re1 = new RegExp('<meta[^>]+property=["\']' + prop + '["\'][^>]+content=["\']([^"\']*)["\']', "i");
    var re2 = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]+property=["\']' + prop + '["\']', "i");
    var m = html.match(re1) || html.match(re2);
    return m ? decodeEntities(m[1]) : "";
  }

  function unescapeJson(s) {
    return String(s || "")
      .replace(/\\u0026/g, "&").replace(/\\\//g, "/").replace(/\\u003D/g, "=")
      .replace(/\\u0025/g, "%").replace(/&amp;/g, "&");
  }

  /* Parse HTML publik IG: og:video / og:image / caption, plus JSON video_url. */
  function parseInstagramHtml(html) {
    if (!html || html.length < 500) return null;
    var video = grabMeta(html, "og:video") || grabMeta(html, "og:video:secure_url");
    if (!video) {
      var mv = html.match(/"video_url":"([^"]+?)"/) || html.match(/"contentUrl":"([^"]+?)"/);
      if (mv) video = unescapeJson(mv[1]);
    }
    var thumb = grabMeta(html, "og:image");
    var caption = grabMeta(html, "og:description") || grabMeta(html, "og:title");
    var title = "";
    var mt = caption.match(/^["“](.+?)["”]/) || caption.match(/"([^"]{6,})"/);
    if (mt) title = mt[1];
    if (!title) title = cleanCaption(caption);
    var author = "";
    var ma = caption.match(/@([a-zA-Z0-9_.]+)/) || caption.match(/on Instagram[:\s]+["“]?(.+?)[:—]/);
    if (ma) author = ma[1].replace(/^@/, "");
    if (!caption && !thumb && !video) return null;
    return {
      ok: true,
      backend: false,
      platform: "instagram",
      kind: video ? "video" : "photo",
      videoUrl: video || "",
      poster: thumb || "",
      title: (title || "").slice(0, 300),
      caption: caption || "",
      author: author,
      youtubeEmbed: "",
      youtubeId: "",
      locationName: "",
      mapsUrl: "",
      reason: ""
    };
  }

  function fetchInstagramDirect(rawUrl) {
    return resolveInstagramUrl(rawUrl).then(function (canon) {
      var info = instagramIdOf(canon);
      var candidates = [];
      if (info) {
        candidates.push("https://www.instagram.com/" + info.type + "/" + info.id + "/");
        candidates.push("https://www.instagram.com/" + info.type + "/" + info.id + "/embed/captioned/");
      }
      candidates.push(canon);

      function tryAt(i) {
        if (i >= candidates.length) return Promise.resolve(null);
        var target = candidates[i];
        return fetchAbortable(target, {
          headers: { Accept: "text/html,application/xhtml+xml" },
          redirect: "follow"
        }, 9000).then(function (r) { return r.text(); }).then(function (html) {
          var parsed = parseInstagramHtml(html);
          if (parsed && (parsed.videoUrl || parsed.poster || parsed.caption)) return parsed;
          return tryAt(i + 1);
        }).catch(function () { return tryAt(i + 1); });
      }

      /* Instagram (2026): halaman utama & embed sama-sama X-Frame-Options: DENY
         dan versi tanpa-login hanya menampilkan gate "Watch this reel in the app".
         Jadi kita coba fetch HTML publik (redirect follow); kalau kosong, kembalikan
         partial supaya UI menampilkan panduan tempel caption/link manual.
         Bridge native (WithlisNative.resolveUrl) dipakai di resolveInstagramUrl. */
      return tryAt(0).then(function (res) {
        if (res) { res.url = canon; return res; }
        return {
          ok: true,
          partial: true,
          backend: false,
          platform: "instagram",
          kind: "reel",
          videoUrl: "",
          poster: "",
          title: "",
          caption: "",
          author: "",
          youtubeEmbed: "",
          youtubeId: "",
          locationName: "",
          mapsUrl: "",
          url: canon,
          reason: "ig_login_required"
        };
      });
    });
  }

  /* ------------------------------------------------------ fallback chain */

  function attachLocation(res) {
    if (!res) return res;
    var precise = extractAddress(res.caption || res.title || "");
    if (!res.locationName || precise) {
      var loc = resolveLocation(res.caption || res.title || "");
      res.locationName = loc.location_name;
      res.mapsUrl = loc.maps_url;
    }
    return res;
  }

  function localFallback(url, reason) {
    // 1) TikTok langsung (tikwm, CORS ok)
    if (isTikTok(url)) {
      return fetchTikwmDirect(url).then(attachLocation).catch(function () {
        return linkParserFallback(url, reason);
      });
    }

    // 2) YouTube langsung (thumbnail + embed, tanpa API)
    if (isYouTube(url)) {
      return fetchYoutubeDirect(url).then(function (res) {
        if (!res) return linkParserFallback(url, reason);
        return attachLocation(res);
      });
    }

    // 3) Instagram: HTML publik → fallback LinkParser (caption/thumb) → manual
    if (isInstagram(url)) {
      return fetchInstagramDirect(url).then(function (res) {
        if (res && (res.videoUrl || res.poster || res.caption)) return attachLocation(res);
        return linkParserFallback(url, reason).then(function (fb) {
          if (fb && fb.ok) return fb;
          return res || fb;
        });
      }).catch(function () {
        return linkParserFallback(url, reason);
      });
    }

    return linkParserFallback(url, reason);
  }

  function linkParserFallback(url, reason) {
    if (!window.LinkParser) {
      return Promise.resolve({ ok: false, reason: reason || "no_parser" });
    }
    var p;
    try { p = LinkParser.parse(url); } catch (e) { p = null; }
    if (!p) return Promise.resolve({ ok: false, reason: reason || "parse_failed" });

    var work;
    try {
      work = LinkParser.resolve ? LinkParser.resolve(url) : LinkParser.enrich(p);
    } catch (e) { work = Promise.resolve(null); }

    return Promise.resolve(work).then(function (q) {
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
    extractPlace: extractPlace,
    extractPlaceFromHashtags: extractPlaceFromHashtags,
    hashtagsOf: hashtagsOf,
    cleanCaption: cleanCaption,
    buildMapsUrl: buildMapsUrl,
    fetchTikwmDirect: fetchTikwmDirect,
    fetchInstagramDirect: fetchInstagramDirect,
    parseInstagramHtml: parseInstagramHtml,
    resolveInstagramUrl: resolveInstagramUrl,
    setEndpoint: function (u) {
      backendDeadUntil = 0;
      try { localStorage.setItem(CONFIG_KEY, JSON.stringify({ url: u })); } catch (e) {}
    },
    getEndpoint: function () {
      try { return JSON.parse(localStorage.getItem(CONFIG_KEY) || "null"); } catch (e) { return null; }
    }
  };
})();
