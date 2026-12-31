/* ==========================================================================
   link.js — parse shared links (TikTok, Instagram, Google Maps, Shopee)
   from Instagram / TikTok / Maps; resolve short links; fetch oEmbed meta.
   ========================================================================== */
(function () {
  "use strict";

  var SHORT_TT = /^(https?:\/\/)?(vm\.tiktok\.com|vt\.tiktok\.com|m\.tiktok\.com|s\.tiktok\.com|tiktok\.com\/t)\//i;
  var SHORT_IG = /^(https?:\/\/)?(instagram\.com\/share\/|instagr\.am\/)/i;
  var SHORT_MAPS = /^(https?:\/\/)?(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)/i;

  function cleanUrl(u) {
    u = String(u || "").trim();
    u = u.replace(/[\u200B-\u200D\uFEFF]/g, "");
    var m = u.match(/https?:\/\/[^\s"<>]+/i);
    if (m) return m[0].replace(/[),.]+$/, "");
    return u;
  }

  function placeQuery(q) {
    try {
      if (globalThis.URLSearchParams && q) {
        var sp = new URLSearchParams(q);
        var want = ["q", "query", "destination", "daddr", "ll", "center"];
        for (var i = 0; i < want.length; i++) {
          var v = sp.get(want[i]);
          if (v && String(v).trim()) return String(v).trim();
        }
      }
    } catch (e) {}
    return "";
  }

  function sourceOf(u) {
    if (/tiktok|douyin/i.test(u)) return "tiktok";
    if (/instagram|instagr\.am/i.test(u)) return "instagram";
    if (/shopee|tokopedia|lazada|blibli/i.test(u)) return "shopee";
    if (/google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google|g\.co\/kgs/i.test(u)) return "maps";
    return "link";
  }

  function parse(raw) {
    var u = cleanUrl(raw);
    if (!u) return null;

    // TikTok video / photo
    var m = u.match(/tiktok\.com\/(@[^\/\?#]+)\/(video|photo)\/(\d+)/i);
    if (m) {
      var isPhoto = m[2].toLowerCase() === "photo";
      return {
        url: u, source: "tiktok", platform: "TikTok", kind: isPhoto ? "photo" : "video",
        handle: m[1], videoId: m[3],
        embed: isPhoto ? null : "https://www.tiktok.com/player/v1/" + m[3] + "?autoplay=1&music_info=0&description=0",
        thumb: "", title: "", desc: "",
        canonical: "https://www.tiktok.com/" + m[1] + "/" + m[2] + "/" + m[3]
      };
    }
    if (SHORT_TT.test(u)) {
      return { url: u, source: "tiktok", platform: "TikTok", kind: "short", handle: "", videoId: "", embed: null, thumb: "", title: "", desc: "", canonical: u };
    }
    // Instagram reel / post / tv
    m = u.match(/instagram\.com\/(?:[^\/\?#]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
    if (m) {
      var kind = m[1].toLowerCase().indexOf("reel") === 0 ? "reel" : "post";
      return {
        url: u, source: "instagram", platform: "Instagram", kind: kind,
        handle: "", videoId: m[2],
        embed: "https://www.instagram.com/" + (kind === "reel" ? "reel" : "p") + "/" + m[2] + "/embed/",
        thumb: "", title: "", desc: "",
        canonical: "https://www.instagram.com/" + (kind === "reel" ? "reel" : "p") + "/" + m[2] + "/"
      };
    }
    if (SHORT_IG.test(u)) {
      return { url: u, source: "instagram", platform: "Instagram", kind: "short", handle: "", videoId: "", embed: null, thumb: "", title: "", desc: "", canonical: u };
    }
    // Google Maps
    if (sourceOf(u) === "maps") {
      var q = placeQuery(u.split("?")[1] || "");
      var coord = u.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
      var title = q || (coord ? coord[1] + ", " + coord[2] : "");
      return {
        url: u, source: "maps", platform: "Google Maps", kind: SHORT_MAPS.test(u) ? "short" : "place",
        handle: "", videoId: "", embed: null, thumb: "", title: title, desc: "", mapsUrl: u,
        canonical: u
      };
    }
    if (sourceOf(u) === "shopee") {
      return { url: u, source: "shopee", platform: "Shopee", kind: "link", handle: "", videoId: "", embed: null, thumb: "", title: "", desc: "", canonical: u };
    }
    return { url: u, source: "link", platform: "Link", kind: "link", handle: "", videoId: "", embed: null, thumb: "", title: "", desc: "", canonical: u };
  }

  function decodeEntities(s) {
    return String(s || "")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'")
      .replace(/&#x2F;/g, "/").replace(/&#x2F;/g, "/");
  }

  function metaFromHtml(html) {
    var out = {};
    var t = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i);
    if (t) out.title = decodeEntities(t[1]);
    var d = html.match(/<meta[^>]+(?:property|name)=["'](?:og:description|description)["'][^>]+content=["']([^"']*)["']/i);
    if (d) out.desc = decodeEntities(d[1]);
    var im = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']*)["']/i);
    if (im) out.image = decodeEntities(im[1]);
    return out;
  }

  function fetchText(url) {
    return fetch(url, { method: "GET", redirect: "follow" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); });
  }

  /* microlink free tier: CORS-enabled metadata (title/desc/image) for TikTok & IG */
  function microlink(url) {
    return fetch("https://api.microlink.io/?url=" + encodeURIComponent(url) + "&meta=true")
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || j.status !== "success" || !j.data) return null;
        return j.data;
      })
      .catch(function () { return null; });
  }

  function tiktokOembed(canonical) {
    return fetch("https://www.tiktok.com/oembed?url=" + encodeURIComponent(canonical))
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  /* Resolve short links. Native bridge (Capacitor) follows redirects for real;
     on the web, try microlink first (it follows redirects), then plain fetch. */
  function resolveShort(raw) {
    var p = parse(raw);
    if (!p || p.kind !== "short") return Promise.resolve(p);

    if (window.WithlisNative && window.WithlisNative.resolveUrl) {
      return new Promise(function (resolve) {
        var cbId = "r" + Date.now() + Math.floor(Math.random() * 1000);
        try {
          window.__withlisResolve = function (finalUrl) {
            try { delete window.__withlisResolve; } catch (e) {}
            var q = parse(finalUrl || "");
            resolve(q && q.kind !== "short" ? q : p);
          };
          window.WithlisNative.resolveUrl(p.url, cbId);
          // fallback kalau bridge tidak merespons
          setTimeout(function () {
            if (window.__withlisResolve) {
              try { delete window.__withlisResolve; } catch (e) {}
              resolve(p);
            }
          }, 6000);
        } catch (e) { resolve(p); }
      });
    }

    return microlink(p.url).then(function (d) {
      if (d && d.url) {
        var q = parse(d.url);
        if (q && q.kind !== "short") {
          if (d.title) q.title = d.title;
          if (d.description) q.desc = d.description;
          if (d.image && d.image.url) q.thumb = d.image.url;
          return q;
        }
      }
      return p;
    });
  }

  /* Metadata (caption + thumbnail) for a parsed link. Never throws. */
  function enrich(p) {
    if (!p) return Promise.resolve(p);
    var jobs = [];

    if (p.source === "tiktok" && p.kind !== "short") {
      jobs.push(tiktokOembed(p.canonical).then(function (o) {
        if (!o) return;
        if (o.title && !p.title) p.title = decodeEntities(o.title);
        if (o.thumbnail_url) p.thumb = o.thumbnail_url;
        if (o.author_name && !p.handle) p.handle = "@" + String(o.author_name).replace(/^@/, "");
      }));
    }

    if ((p.source === "instagram" && p.kind !== "short") || p.source === "tiktok") {
      jobs.push(microlink(p.canonical).then(function (d) {
        if (!d) return;
        if (d.title && !p.title) p.title = d.title;
        if (d.description && !p.desc) p.desc = d.description;
        if (d.image && d.image.url && !p.thumb) p.thumb = d.image.url;
        if (d.author && !p.handle) p.handle = "";
      }));
    }

    if (p.source === "maps" && p.kind !== "short") {
      jobs.push(microlink(p.canonical).then(function (d) {
        if (d && d.title && !p.title) p.title = d.title;
        if (d && d.description && !p.desc) p.desc = d.description;
      }));
    }

    return Promise.all(jobs).then(function () {
      // tidy tiktok caption: strip trailing hashtags noise only for display title
      return p;
    });
  }

  function resolve(raw) {
    return resolveShort(raw).then(enrich);
  }

  /* Extract a Google Maps deep link from free text (caption) or a maps URL. */
  function mapsFromText(text) {
    if (!text) return "";
    var m = String(text).match(/https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|(?:www\.)?google\.[a-z.]+\/maps)[^\s"<>]+/i);
    return m ? m[0] : "";
  }

  window.LinkParser = {
    parse: parse,
    sourceOf: sourceOf,
    resolve: resolve,
    enrich: enrich,
    cleanUrl: cleanUrl,
    placeQuery: placeQuery,
    mapsFromText: mapsFromText,
    metaFromHtml: metaFromHtml,
    microlink: microlink
  };
})();
