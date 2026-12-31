/* ==========================================================================
   extract-core.js — Withlis media extractor (shared logic)
   Dipakai oleh:
     - Supabase Edge Function  (supabase/functions/withlis-extract/index.ts)
     - Vercel API               (api/extract.js)

   Tugas:
     1. Ambil metadata + URL video BERSIH (no watermark) dari:
        - TikTok    → https://www.tikwm.com/api/?url=...
        - Instagram → og:video / og:image / og:description dari HTML publik
        - YouTube   → oEmbed + thumbnail HD
     2. Unduh file .mp4 (batas ~15-20MB) + thumbnail, simpan permanen ke
        bucket Supabase Storage `wishlist-media`.
     3. Ekstrak nama tempat dari caption → location_name + maps_url
        (Google Maps universal search link).

   Semua fungsi TIDAK pernah melempar error: kegagalan dikembalikan sebagai
   `{ ok:false, reason }` supaya frontend bisa jatuh ke input manual.
   ========================================================================== */

const UA_DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
const UA_MOBILE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

/* Batas unduh: 15MB video, 3MB gambar (cukup & tetap cepat) */
const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const BUCKET = "wishlist-media";

/* ---------------------------------------------------------------- utils */

export function jsonResponse(body, status = 200, corsHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info",
      ...corsHeaders,
    },
  });
}

function decodeEntities(s) {
  return String(s || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, "/")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
}

function stripTags(s) {
  return decodeEntities(String(s || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

/* ---------------------------------------------------------------- parse */

export function detectPlatform(url) {
  const u = String(url || "").toLowerCase();
  if (/tiktok\.com|douyin\.com/.test(u)) return "tiktok";
  if (/instagram\.com|instagr\.am/.test(u)) return "instagram";
  if (/youtube\.com|youtu\.be/.test(u)) return "youtube";
  if (/maps\.google|goo\.gl\/maps|maps\.app\.goo\.gl|g\.co\/kgs/.test(u)) return "maps";
  return null;
}

/** Ambil jenis + id post Instagram dari URL (reel/p/tv), termasuk share link. */
export function instagramIdOf(url) {
  const m = String(url || "").match(
    /instagram\.com\/(?:[^\/\?#]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i
  );
  if (!m) return null;
  const type = m[1].toLowerCase().startsWith("reel") ? "reel" : m[1].toLowerCase();
  return { type, id: m[2] };
}

export function extractYoutubeId(url) {
  const u = String(url || "");
  let m = u.match(/[?&]v=([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  m = u.match(/youtu\.be\/([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  m = u.match(/youtube\.com\/(?:embed|shorts|v)\/([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  m = u.match(/youtube\.com\/shorts\?[^#]*v=([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  return "";
}

/* --------------------------------------------------- location extractor */

/**
 * Bersihkan caption: buang hashtag berlebihan, emoji, URL, dan mention.
 */
export function cleanCaption(text) {
  let t = String(text || "");
  t = t.replace(/https?:\/\/\S+/gi, " ");
  t = t.replace(/#[\p{L}\p{N}_]+/gu, " ");
  t = t.replace(/@[\p{L}\p{N}_.]+/gu, " ");
  // emoji & simbol (So = symbol-other), variation selector, ZWJ
  t = t.replace(/[\p{So}\p{Sk}\p{Cf}\uFE0F\u200D]/gu, " ");
  t = t.replace(/[ \t]{2,}/g, " ");
  return t.replace(/\s+/g, " ").trim();
}

/**
 * Teks caption yang mempertahankan penanda lokasi (📍 / Lokasi: / Alamat:)
 * sebelum emoji dibuang. Emoji 📍 adalah simbol, jadi harus dicari SEBELUM
 * dibersihkan.
 */
function captionWithMarkers(text) {
  let t = String(text || "");
  t = t.replace(/https?:\/\/\S+/gi, " ");
  t = t.replace(/#[\p{L}\p{N}_]+/gu, " ");
  // ganti emoji lain dengan spasi, TAPI pertahankan 📍 sebagai penanda
  t = t.replace(/[\p{So}\p{Sk}\p{Cf}\uFE0F\u200D]/gu, (m) => (m === "\u{1F4CD}" ? " \u{1F4CD} " : " "));
  t = t.replace(/@[\p{L}\p{N}_.]+/gu, " ");
  return t.replace(/\s+/g, " ").trim();
}

/* Penanda eksplisit lokasi: 📍, Lokasi:, Alamat:, Address:, Location:
   Catatan: \b tidak boleh langsung menempel ke emoji 📍 (bukan word char),
   jadi tiap cabang punya pola sendiri lalu digabung. */
const RE_MARKER =
  /(?:\u{1F4CD}|\b(?:lokasi|alamat|address|location|spot|tempat)\b)\s*[:\-–—]?\s*([^,;\n\r]{2,90})/iu;
/* Frasa "di [Nama Tempat]" — huruf kapital di awal, 1-4 kata */
const RE_DI = /\b(?:di|at|kawasan)\s+((?:[A-Z][\p{L}\p{N}'&.-]*)(?:\s+[A-Z][\p{L}\p{N}'&.-]*){0,3})/u;
/* Akhiran yang menandakan nama tempat */
const PLACE_SUFFIX =
  /(?:Cafe|Kafe|Coffee|Restaurant|Restoran|Resto|Bakery|Gery|Bakso|Warung|Kedai|Rumah Makan|Hotel|Resort|Mall|Plaza|Pasar|Taman|Park|Museum|Galeri|Gallery|Kebun|Hutan|Pantai|Beach|Gunung|Kawah|Village|Kampung|Desa|Sekolah|Universitas|Kampus|Rumah|Bistro|Studio|Store|Group|Center|Centre|Tower|House|Outlet|Roastery|Outlet)$/iu;

/* ---------------------------------------------------------------------
   POI TikTok dari hashtag: #gokana #ciwalk #bandung → "Gokana Ciwalk Bandung"
   --------------------------------------------------------------------- */
const RE_HASHTAG = /#([\p{L}\p{N}_]+)/gu;

/* Hashtag generik / noise yang bukan nama tempat */
const TAG_NOISE = new Set([
  "fyp", "fypシ", "fy", "foryou", "foryoupage", "viral", "viralvideo",
  "trending", "tiktok", "tiktokindonesia", "explore", "reels", "reel",
  "recommended", "rekomendasi", "kuliner", "kulinerindonesia", "foodie",
  "food", "makanan", "makan", "jajan", "jajanan", "vlog", "shorts",
  "video", "indonesia", "info", "promo", "murah", "enak", "wisata",
  "travel", "holiday", "liburan", "cafe", "coffee", "kopi", "resto",
  "sponsored", "ads", "ad", "ootd", "aesthetic",
  "semangat", "inbox", "dong", "banged", "ganteng", "macamacam",
  "petsoftiktok", "pets", "puppy", "catsoftiktok", "dogsoftiktok",
  "petlovers", "petlover", "doglovers", "catlovers", "animalsoftiktok",
  "prank", "pranks", "comedy", "funny", "meme", "memes",
  "love", "couplegoals", "relationshipgoals", "wedding", "dance",
  "checkout", "keranjang", "cod", "ready", "readytostock", "fix",
  "fixbogus", "original", "resmi", "official", "diskon", "discount",
  "giveaway", "giveawayindonesia", "giveawayindonesian", "gratis", "free",
  "shopeepay", "tokopedia", "shopeeid", "seller", "racun", "racunshopee",
  "racundunia", "racunstore", "racunolshop",
  "2021", "2022", "2023", "2024", "2025", "2026",
]);

/* Kata kota/kabupaten yang berdiri sendiri sebagai hashtag (#bandung) */
const CITY_HINT_EXACT = /^(?:Jakarta|Bandung|Surabaya|Yogyakarta|Yogya|Semarang|Medan|Makassar|Bekasi|Tangerang|Depok|Bogor|Cirebon|Malang|Kediri|Denpasar|Bali|Lombok|Banten|Jawa|Sumatra|Kalimantan|Sulawesi|Papua)$/i;

function hashtagsOf(text) {
  const out = [];
  const src = String(text || "");
  RE_HASHTAG.lastIndex = 0;
  let m;
  while ((m = RE_HASHTAG.exec(src)) !== null) {
    const tag = m[1].replace(/_/g, " ").trim();
    if (!tag || tag.length < 2) continue;
    const low = tag.toLowerCase().replace(/\s+/g, "");
    if (TAG_NOISE.has(low)) continue;
    if (/^[\d\s]+$/.test(tag)) continue;
    if (!tag.includes(" ") && tag.length < 3) continue;
    out.push(tag);
  }
  return out;
}

function titleCaseWords(t) {
  return String(t || "")
    .split(/\s+/)
    .map((w) => {
      if (!w) return w;
      if (/^[A-Z0-9]{2,}$/.test(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(" ");
}

/** Nama tempat dari hashtag (POI TikTok). */
export function extractPlaceFromHashtags(text) {
  const tags = hashtagsOf(text);
  if (!tags.length) return null;

  const place = [];
  let city = "";
  const tagHasSuffix = tags.some((t) => PLACE_SUFFIX.test(t));

  for (const t of tags) {
    const words = t.split(/\s+/).filter(Boolean);
    const isCity = CITY_HINT_EXACT.test(t) || CITY_HINT_EXACT.test(words[0]);
    if (isCity && !city) {
      city = titleCaseWords(words[0]);
      words.slice(1).forEach((w) => { if (!NOISE_WORDS.has(w.toLowerCase())) place.push(w); });
      continue;
    }
    for (const w of words) {
      if (NOISE_WORDS.has(w.toLowerCase())) continue;
      // tag generik tanpa indikasi tempat (mis. #makan #enak) diabaikan
      if (!tagHasSuffix && words.length === 1 && w.length < 4) continue;
      place.push(w);
    }
  }

  if (!place.length && !city) return null;
  let name = titleCaseWords(place.slice(0, 4).join(" "));
  if (city && !name.toLowerCase().includes(city.toLowerCase())) {
    name = (name ? name + " " : "") + city;
  }
  if (!name || name.length < 3) return null;
  return { name, city, method: "hashtag" };
}

/* Kata umum yang bukan nama tempat */
const NOISE_WORDS = new Set([
  "the", "this", "that", "these", "those", "kalian", "kita", "anda", "saya",
  "yuk", "yok", "here", "there", "video", "fyp", "viral", "cantik", "bagus",
  "enak", "murah", "instagram", "tiktok", "recommend", "rekomen", "cobain",
  "coba", " comodity", "pasti", "worth", "worthit", "dibagian", "bagian",
]);

/* Kata penanda kota/kabupaten yang sering muncul setelah nama tempat.
   Urutan dari yang paling spesifik ("Labuan Bajo" sebelum "Labuan"). */
const CITY_HINT =
  /\b(Labuan Bajo|Jakarta|Bandung|Surabaya|Yogyakarta|Yogya|Surakarta|Semarang|Makassar|Medan|Bekasi|Tangerang|Depok|Bogor|Cirebon|Palu|Manado|Ambon|Banda|Papua|Bali|Lombok|Sumbawa|Komodo|Bromo|Ijen|Mandalika|Labuan|Danau|Tanjung|Karang|Banyuwangi|Jember|Probolinggo|Pasuruan|Sidoarjo|Malang|Kediri|Nganjuk|Madiun|Lima|Cebu|Manila|Bangkok|Singapore|Johor|Kuala Lumpur|Kota|Kabupaten|Kecamatan|Desa)\b/gi;

/* Kata generik yang menandai jenis usaha (bukan nama tempat) */
const GENERIC_PLACE_WORD =
  /^(?:Kafe|Cafe|Coffee|Restoran|Restaurant|Resto|Rumah Makan|Warung|Kedai|Bakery|Bakso|Gery|Mart|Shop|Toko|Store|Hotel|Resort|Mall|Plaza|Pasar|Taman|Park|Museum|Galeri|Gallery|Kebun|Hutan|Pantai|Beach|Gunung|Kawah|Village|Kampung|Desa|Sekolah|Universitas|Kampus|Rumah|Bistro|Studio|Group|Center|Centre|Tower|House|Outlet|Roastery|Hangar|Gudang|Beras|Pangan|Mainan|Taman)\b/i;

function isPlausiblePlace(name, opts) {
  const strict = opts && opts.strict;
  const n = String(name || "").trim();
  if (!n || n.length < 3 || n.length > 70) return false;
  const words = n.split(/\s+/);
  if (words.length > 5) return false;
  if (words.every((w) => NOISE_WORDS.has(w.toLowerCase()))) return false;
  if (PLACE_SUFFIX.test(n)) return true;
  if (/^[\p{Lu}]/u.test(n)) return true;
  // generic prefix (Kopi, Warung, Nasi Goreng…) — hanya sah bila ada konteks
  // penanda eksplisit, DAN diikuti kata yang tampak seperti nama°.
  if (!strict && GENERIC_PLACE_WORD.test(n) && words.length >= 2) return true;
  return false;
}

/**
 * Ekstrak nama tempat dari caption (regex + keyword, tanpa API berbayar).
 * Return { name, city, method } atau null.
 */
export function extractPlaceFromText(text) {
  const raw = captionWithMarkers(text);
  if (!raw || raw.length < 3) return null;

  // 1) Penanda eksplisit (📍 / Lokasi: / Alamat:) — dicek di teks BERMARKA
  const m1 = RE_MARKER.exec(raw);
  if (m1) {
    let name = m1[1].trim();
    // buang kata penanda yang ikut tertangkap ("Lokasi:", "Alamat:", ...)
    name = name.replace(/^\s*(?:lokasi|alamat|address|location|spot|tempat)\s*[:\-–—]?\s*/i, "");
    name = name.replace(/^(?:adalah|yaitu|at|di)\s+/i, "");
    // Buang sisa kata umum di ekor
    name = name.split(/\s+(?:dan|yang|dengan|buka|hari|weekend|malam|siang|pagi|sore|jam)\s+/i)[0].trim();
    if (isPlausiblePlace(name, { strict: false })) {
      const city = pickCity(raw, name);
      return { name: city ? name + ", " + city : name, city, method: "marker" };
    }
  }

  // 2) Frasa "di [Nama Tempat]"
  const m2 = RE_DI.exec(raw);
  if (m2) {
    const name = m2[1].trim();
    if (isPlausiblePlace(name, { strict: false }) && !NOISE_WORDS.has(name.toLowerCase())) {
      const city = pickCity(raw, name);
      return { name: city ? name + ", " + city : name, city, method: "phrase" };
    }
  }

  // 3) Nama tempat yang berdiri sendiri diakhiri kata penanda
  const m3 = /((?:[A-Z][\p{L}\p{N}'&.-]*\s+){0,2}[A-Z][\p{L}\p{N}'&.-]*(?:Cafe|Kafe|Restaurant|Resto|Coffee|Studio|Store|Bakery|Gallery|Museum|Mall|Taman|Hotel|Resort|Bistro|Group|Bar)\b)/u.exec(raw);
  if (m3 && isPlausiblePlace(m3[1])) {
    const city = pickCity(raw, m3[1]);
    const nm = city ? m3[1].trim() + ", " + city : m3[1].trim();
    return { name: nm, city, method: "suffix" };
  }

  return null;
}

/** Cari nama kota/kabupaten di dekat nama tempat. */
function pickCity(text, placeName) {
  if (!placeName) return "";
  const rest = String(text).split(placeName).slice(1).join(" ");
  // Cari SEMUA kandidat di sisa teks, lalu ambil yang terpanjang (paling spesifik)
  const re = new RegExp(CITY_HINT.source, "gi");
  const hits = [];
  let m;
  while ((m = re.exec(rest)) !== null) hits.push(m[0]);
  if (!hits.length) {
    re.lastIndex = 0;
    while ((m = re.exec(String(text))) !== null) hits.push(m[0]);
  }
  if (!hits.length) return "";
  // kota terpanjang wins ("Labuan Bajo" > "Labuan")
  hits.sort((a, b) => b.length - a.length);
  const city = hits[0];
  // jangan ikut kalau kota sudah ada di nama tempat
  if (placeName.toLowerCase().includes(city.toLowerCase())) return "";
  return city;
}

/**
 * Rakit link pencarian Google Maps universal.
 */
export function buildMapsUrl(placeName) {
  const q = String(placeName || "").trim();
  if (!q) return "";
  return (
    "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q)
  );
}

/**
 * Ekstrak lokasi dari caption → { location_name, maps_url, location_method }
 */
export function extractPlace(text) {
  const fromTags = extractPlaceFromHashtags(text);
  const fromText = extractPlaceFromText(text);
  if (fromTags && fromText) {
    const a = fromTags.name.toLowerCase();
    const b = fromText.name.toLowerCase();
    if (b.includes(a)) return fromText;   // caption lebih lengkap
    if (a.includes(b)) return fromTags;
    return fromTags;                      // hashtag biasanya POI eksplisit
  }
  return fromTags || fromText || null;
}

export function resolveLocation(caption) {
  const hit = extractPlace(caption);
  if (!hit) return { location_name: "", maps_url: "", location_method: "" };
  return {
    location_name: hit.name,
    maps_url: buildMapsUrl(hit.name),
    location_method: hit.method,
  };
}

/* ------------------------------------------------------- platform fetch */

/** TikTok via tikwm — video bersih (play), cover, title. */
async function fetchTikTok(url) {
  const api = "https://www.tikwm.com/api/?url=" + encodeURIComponent(url);
  const r = await fetch(api, { headers: { "User-Agent": UA_DESKTOP, Accept: "application/json" } });
  if (!r.ok) return { ok: false, reason: "tikwm_http_" + r.status };
  const j = await r.json();
  if (!j || j.code !== 0 || !j.data) {
    return { ok: false, reason: "tikwm_parse" };
  }
  const d = j.data;
  const videoUrl = d.hdplay || d.play || d.wmplay || "";
  if (!videoUrl) return { ok: false, reason: "tikwm_no_video" };

  // POI TikTok (kalau ada): anchors / location / poi / place
  const poi = tiktokPoiOf(d);

  return {
    ok: true,
    platform: "tiktok",
    kind: "video",
    title: cleanCaption(d.title || "").slice(0, 300),
    caption: d.title || "",
    thumbnail: d.cover || d.origin_cover || d.ai_dynamic_cover || "",
    video_url: videoUrl,
    video_size: Number(d.hd_size || d.size || d.wm_size || 0),
    author: d.author ? d.author.unique_id || d.author.nickname || "" : "",
    duration: Number(d.duration || 0),
    location_name: poi.name,
    maps_url: poi.maps,
  };
}

/** Ambil nama POI dari respon tikwm (anchors, poi, location, place, address). */
function tiktokPoiOf(d) {
  const out = { name: "", maps: "" };
  if (!d) return out;

  const cand = [d.location, d.poi, d.place, d.location_name, d.address];
  if (d.anchors && typeof d.anchors === "object") {
    cand.push(d.anchors);
    if (d.anchors.extra) cand.push(d.anchors.extra);
    if (d.anchors.name) cand.push(d.anchors.name);
  }
  if (Array.isArray(d.anchors_extras)) cand.push(...d.anchors_extras);

  for (const c of cand) {
    if (!c) continue;
    if (typeof c === "string") {
      const t = c.trim();
      if (t.length >= 3 && t.length < 90 && !t.startsWith("{")) { out.name = t; break; }
    } else if (typeof c === "object") {
      const nm = c.name || c.title || c.poi_name || c.location_name || "";
      if (nm) out.name = String(nm).trim();
      const addr = c.address || c.address_info || c.full_address || "";
      if (addr && out.name && !String(addr).toLowerCase().includes(out.name.toLowerCase())) {
        out.name = out.name + ", " + String(addr).trim();
      }
      if (out.name) break;
    }
  }

  if (out.name) {
    const hit = extractPlace(out.name);
    if (hit) out.name = hit.name;
    out.maps = buildMapsUrl(out.name);
  }
  return out;
}

/** Instagram — ambil og:video / og:image / og:description dari HTML publik.
 *  Mendukung juga link pendek `instagram.com/share/...` (dicek lewat /embed/).
 *  Kalau IG memaksa login wall → fallback ke oEmbed API publik. */
async function fetchInstagram(url) {
  const info = instagramIdOf(url);
  const targets = [];
  if (info) {
    targets.push(`https://www.instagram.com/${info.type}/${info.id}/`);
    targets.push(`https://www.instagram.com/${info.type}/${info.id}/embed/captioned/`);
  }
  targets.push(url);

  let html = "";
  for (const target of targets) {
    try {
      const r = await fetch(target, {
        headers: {
          "User-Agent": UA_MOBILE,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
        },
        redirect: "follow",
      });
      const body = await r.text();
      if (body && body.length > 500) { html = body; break; }
    } catch (_) { /* coba target berikutnya */ }
  }
  if (!html) return { ok: false, reason: "ig_empty" };

  const grab = (prop) => {
    const re1 = new RegExp(
      `<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']*)["']`,
      "i"
    );
    const re2 = new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]+property=["']${prop}["']`,
      "i"
    );
    const m = html.match(re1) || html.match(re2);
    return m ? decodeEntities(m[1]) : "";
  };

  let videoUrl = grab("og:video");
  const videoSecure = grab("og:video:secure_url");
  if (!videoUrl && videoSecure) videoUrl = videoSecure;

  // some posts embed the mp4 in JSON blobs
  if (!videoUrl) {
    const m = html.match(/"video_url":"([^"]+?)"/) || html.match(/"contentUrl":"([^"]+?)"/);
    if (m) videoUrl = m[1].replace(/\\u0026/g, "&").replace(/\\\//g, "/");
  }

  let thumbnail = grab("og:image");
  let caption = grab("og:description") || grab("og:title");
  let author = "";

  // oEmbed publik Instagram (caption + thumbnail) — cadangan saat og: kosong
  if ((!caption || !thumbnail) && info) {
    try {
      const oe = await fetch(
        `https://graph.facebook.com/v18.0/instagram_oembed?url=${encodeURIComponent(
          `https://www.instagram.com/${info.type}/${info.id}/`
        )}`,
        { headers: { "User-Agent": UA_DESKTOP } }
      );
      if (oe.ok) {
        const j = await oe.json();
        if (j) {
          if (!caption && j.title) caption = stripTags(j.title);
          if (!thumbnail && j.thumbnail_url) thumbnail = j.thumbnail_url;
          if (j.author_name) author = j.author_name;
        }
      }
    } catch (_) { /* abaikan */ }
  }

  // login wall → tidak ada metadata
  if (!caption && !thumbnail && !videoUrl) {
    return { ok: false, reason: "ig_login_required" };
  }
  if (!videoUrl) {
    // IG post foto (tidak ada video) — tetap sukses dengan thumbnail
    return {
      ok: true,
      platform: "instagram",
      kind: "photo",
      title: cleanCaption(caption).slice(0, 300),
      caption,
      thumbnail,
      video_url: "",
      video_size: 0,
      author,
    };
  }
  return {
    ok: true,
    platform: "instagram",
    kind: "video",
    title: cleanCaption(caption).slice(0, 300),
    caption,
    thumbnail,
    video_url: videoUrl,
    video_size: 0,
    author,
  };
}

/** YouTube — oEmbed + thumbnail HD. */
async function fetchYoutube(url) {
  const id = extractYoutubeId(url);
  if (!id) return { ok: false, reason: "yt_no_id" };

  const r = await fetch(
    "https://www.youtube.com/oembed?url=" + encodeURIComponent(url) +
      "&format=json",
    { headers: { "User-Agent": UA_DESKTOP } }
  );
  if (!r.ok) return { ok: false, reason: "yt_oembed_" + r.status };
  const j = await r.json();

  // pilih thumbnail HD
  const candidates = [
    `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
    `https://i.ytimg.com/vi/${id}/sddefault.jpg`,
    `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  ];
  let thumbnail = j.thumbnail_url || "";
  for (const c of candidates) {
    try {
      const hr = await fetch(c, { method: "HEAD", headers: { "User-Agent": UA_DESKTOP } });
      if (hr.ok) { thumbnail = c; break; }
    } catch (_) { /* lanjut */ }
  }

  const title = j.title || "";
  return {
    ok: true,
    platform: "youtube",
    kind: "video",
    title: cleanCaption(title).slice(0, 300),
    caption: title,
    thumbnail,
    video_url: "",
    video_size: 0,
    author: j.author_name || "",
    youtube_id: id,
    youtube_embed: `https://www.youtube-nocookie.com/embed/${id}?modestbranding=1&rel=0&controls=1&playsinline=1&iv_load_policy=3`,
  };
}

/** Dispatcher utama sesuai platform. */
export async function fetchMedia(url) {
  const platform = detectPlatform(url);
  if (!platform) return { ok: false, reason: "unsupported_platform" };
  try {
    if (platform === "tiktok") return await fetchTikTok(url);
    if (platform === "instagram") return await fetchInstagram(url);
    if (platform === "youtube") return await fetchYoutube(url);
  } catch (e) {
    return { ok: false, reason: "fetch_error", detail: String(e && e.message || e) };
  }
  return { ok: false, reason: "unsupported_platform" };
}

/* ---------------------------------------------------------- storage */

function safeExt(path, fallback) {
  const m = String(path || "").match(/\.([a-z0-9]{2,5})(?:\?|$)/i);
  return m ? m[1].toLowerCase() : fallback;
}

/**
 * Unduh URL (dengan batas ukuran) → Buffer.
 * Melewati aturan "no-store" Supabase Storage.
 */
export async function downloadLimited(url, maxBytes, contentTypeHint) {
  const r = await fetch(url, {
    headers: { "User-Agent": UA_DESKTOP, Accept: "*/*" },
    redirect: "follow",
  });
  if (!r.ok) throw new Error("download_http_" + r.status);

  const lenHeader = Number(r.headers.get("content-length") || 0);
  if (lenHeader && lenHeader > maxBytes) {
    throw new Error("too_large_" + Math.round(lenHeader / 1048576) + "mb");
  }

  const reader = r.body && r.body.getReader ? r.body.getReader() : null;
  if (!reader) {
    const ab = await r.arrayBuffer();
    if (ab.byteLength > maxBytes) throw new Error("too_large");
    return { buffer: new Uint8Array(ab), type: r.headers.get("content-type") || contentTypeHint };
  }

  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      try { await reader.cancel(); } catch (_) {}
      throw new Error("too_large");
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
  return { buffer: buf, type: r.headers.get("content-type") || contentTypeHint };
}

/**
 * Upload buffer ke bucket Supabase Storage (publik).
 * Butuh service-role key; kalau tidak tersedia -> return null (fallback ke URL langsung).
 */
export async function uploadToStorage(supabaseUrl, serviceKey, path, buffer, contentType) {
  if (!supabaseUrl || !serviceKey) return null;
  const base = String(supabaseUrl).replace(/\/+$/, "");
  const url = `${base}/storage/v1/object/${BUCKET}/${path}`;
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": contentType || "application/octet-stream",
        "x-upsert": "true",
        "Cache-Control": "31536000",
      },
      body: buffer,
    });
    if (!r.ok) return null;
    return `${base}/storage/v1/object/public/${BUCKET}/${path}`;
  } catch (_) {
    return null;
  }
}

/**
 * Simpan media permanen: unduh video + thumbnail, upload ke Storage.
 * Mengembalikan { video_url, thumbnail_url, stored }.
 * Kalau upload gagal -> pakai URL CDN asli (tetap berfungsi, kal saja expire).
 */
export async function persistMedia(media, supabaseUrl, serviceKey, uid) {
  const out = {
    video_url: media.video_url || "",
    thumbnail_url: media.thumbnail || "",
    stored: false,
  };

  const stamp = Date.now();
  const safe = String(uid || "item").replace(/[^a-z0-9_-]/gi, "").slice(0, 32);

  // 1) Video
  if (media.video_url) {
    try {
      const { buffer, type } = await downloadLimited(
        media.video_url,
        MAX_VIDEO_BYTES,
        "video/mp4"
      );
      const ext = safeExt(media.video_url, "mp4");
      const path = `${safe}/${stamp}.${ext}`;
      const up = await uploadToStorage(
        supabaseUrl,
        serviceKey,
        path,
        buffer,
        type && type.indexOf("video") === 0 ? type : "video/mp4"
      );
      if (up) {
        out.video_url = up;
        out.stored = true;
      }
    } catch (e) {
      // gagal unduh/unggah -> pakai URL asli
      out.stored = false;
      out.video_error = String(e && e.message || e);
    }
  }

  // 2) Thumbnail
  if (media.thumbnail) {
    try {
      const { buffer, type } = await downloadLimited(
        media.thumbnail,
        MAX_IMAGE_BYTES,
        "image/jpeg"
      );
      const ext = safeExt(media.thumbnail, "jpg");
      const path = `${safe}/${stamp}.${ext}`;
      const up = await uploadToStorage(
        supabaseUrl,
        serviceKey,
        path,
        buffer,
        type && type.indexOf("image") === 0 ? type : "image/jpeg"
      );
      if (up) out.thumbnail_url = up;
    } catch (e) {
      /* pakai URL asli */
    }
  }

  return out;
}

/* ------------------------------------------------------------ handler */

/**
 * Handler utama: menerima { url } → hasil ekstraksi.
 * Selalu balas JSON; tidak pernah 500 tanpa penjelasan.
 * Mengembalikan { status, body } agar bisa dipakai baik oleh
 * Supabase Edge Function (Deno) maupun Vercel (Node).
 */
export async function handleExtract(req, env = {}) {
  let body = {};
  try {
    body = await req.json();
  } catch (_) {
    body = {};
  }
  // izinkan GET ?url=... juga
  if (!body.url) {
    try {
      const u = new URL(req.url);
      body.url = u.searchParams.get("url") || "";
    } catch (_) {}
  }

  const url = String(body.url || "").trim();
  if (!/^https?:\/\//i.test(url)) {
    return { status: 400, body: { ok: false, reason: "invalid_url" } };
  }

  const media = await fetchMedia(url);
  if (!media.ok) {
    return {
      status: 200,
      body: { ok: false, reason: media.reason, detail: media.detail || "" },
    };
  }

  // Simpan permanen ke Storage bila service-role tersedia
  const supabaseUrl =
    env.SUPABASE_URL ||
    env.SUPABASE_PROJECT_URL ||
    env.VITE_SUPABASE_URL ||
    "";
  const serviceKey =
    env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY || "";

  let persisted = {
    video_url: media.video_url || "",
    thumbnail_url: media.thumbnail || "",
    stored: false,
  };
  if (supabaseUrl && serviceKey) {
    persisted = await persistMedia(media, supabaseUrl, serviceKey, body.uid || "wl");
  }

  // Lokasi: (1) POI dari API (tikwm anchors/location), (2) caption/hashtag
  const fromCaption = resolveLocation(media.caption || media.title || "");
  const loc = media.location_name
    ? {
        location_name: media.location_name,
        maps_url: media.maps_url || buildMapsUrl(media.location_name),
        location_method: "api_poi",
      }
    : fromCaption;

  return {
    status: 200,
    body: {
      ok: true,
      platform: media.platform,
      kind: media.kind,
      title: media.title || "",
      caption: media.caption || "",
      thumbnail_url: persisted.thumbnail_url || media.thumbnail || "",
      video_url: persisted.video_url || media.video_url || "",
      youtube_embed: media.youtube_embed || "",
      youtube_id: media.youtube_id || "",
      author: media.author || "",
      duration: media.duration || 0,
      stored: persisted.stored,
      location_name: loc.location_name,
      maps_url: loc.maps_url,
      location_method: loc.location_method,
      source_url: url,
    },
  };
}
