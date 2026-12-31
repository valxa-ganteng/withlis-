/* ==========================================================================
   auth.js — Login Google (Supabase Auth OAuth PKCE) + Waitlist kode undangan
   ========================================================================== */
(function () {
  "use strict";

  var CFG = (typeof window !== "undefined" && window.WITHLIS_SUPABASE) || {};
  var URL_BASE = (CFG.url || "").replace(/\/+$/, "");
  var ANON = CFG.key || "";

  var SESSION_KEY = "withlis.auth.v1";
  var PKCE_KEY = "withlis.auth.pkce";
  var WAITLIST_KEY = "withlis.waitlist.v1";
  var TABLE = "withlis_space";
  var WL_PREFIX = "WL-";

  /* ---------- PKCE helpers ---------- */
  function b64url(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function randomStr(n) {
    var a = new Uint8Array(n);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return b64url(a);
  }

  function sha256(str) {
    return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(str))
      .then(function (buf) { return b64url(new Uint8Array(buf)); });
  }

  /* ---------- session storage ---------- */
  function loadSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
  }
  function saveSession(s) {
    try {
      if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  function user() {
    var s = loadSession();
    return s && s.user ? s.user : null;
  }

  /* ---------- OAuth Google ---------- */
  function signInGoogle() {
    if (!URL_BASE) return Promise.reject(new Error("Supabase belum dikonfigurasi"));
    var verifier = randomStr(48);
    return sha256(verifier).then(function (challenge) {
      try {
        sessionStorage.setItem(PKCE_KEY, verifier);
      } catch (e) {}
      var redirect = location.origin + location.pathname;
      var url = URL_BASE + "/auth/v1/authorize?provider=google" +
        "&code_challenge=" + encodeURIComponent(challenge) +
        "&code_challenge_method=s256" +
        "&redirect_to=" + encodeURIComponent(redirect);
      location.href = url;
    });
  }

  function exchangeCode(code) {
    var verifier = "";
    try { verifier = sessionStorage.getItem(PKCE_KEY) || ""; } catch (e) {}
    if (!verifier) return Promise.resolve(null);
    return fetch(URL_BASE + "/auth/v1/token?grant_type=pkce", {
      method: "POST",
      headers: { "apikey": ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ auth_code: code, code_verifier: verifier })
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        try { sessionStorage.removeItem(PKCE_KEY); } catch (e) {}
        if (!j || !j.access_token) return null;
        var u = j.user || {};
        var meta = u.user_metadata || {};
        var session = {
          access_token: j.access_token,
          refresh_token: j.refresh_token || "",
          user: {
            id: u.id || "",
            email: u.email || "",
            name: meta.full_name || meta.name || (u.email || "").split("@")[0],
            avatar: meta.avatar_url || meta.picture || ""
          }
        };
        saveSession(session);
        return session;
      })
      .catch(function () { return null; });
  }

  function signOut() {
    saveSession(null);
  }

  /* ---------- Waitlist (kode undangan) ---------- */
  function genCode() {
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var out = "";
    var a = new Uint8Array(5);
    (window.crypto || window.msCrypto).getRandomValues(a);
    for (var i = 0; i < 5; i++) out += alphabet[a[i] % alphabet.length];
    return out.slice(0, 2) + "-" + out.slice(2);
  }

  function normCode(c) {
    return String(c || "").trim().toUpperCase().replace(/\s+/g, "");
  }

  function wlHeaders() {
    return {
      "apikey": ANON,
      "Content-Type": "application/json",
      "Prefer": "resolution=merge-duplicates,return=minimal"
    };
  }

  function localList() {
    try { return JSON.parse(localStorage.getItem(WAITLIST_KEY) || "[]"); } catch (e) { return []; }
  }
  function saveLocal(list) {
    try { localStorage.setItem(WAITLIST_KEY, JSON.stringify(list.slice(0, 12))); } catch (e) {}
  }

  /* Daftar waitlist → dapat kode unik (disimpan di Supabase + lokal) */
  function joinWaitlist(name, email) {
    name = String(name || "").trim();
    email = String(email || "").trim();
    if (!name) return Promise.reject(new Error("Nama masih kosong"));
    var code = WL_PREFIX + genCode();
    var row = {
      code: code,
      data: {
        kind: "waitlist",
        name: name,
        email: email,
        at: new Date().toISOString()
      },
      updated_at: new Date().toISOString()
    };
    var payload = [{ code: row.code, data: row.data, updated_at: row.updated_at }];
    var done = function (ok) {
      var list = localList();
      list.unshift({ code: code, name: name, email: email, at: row.data.at });
      saveLocal(list);
      return { code: code, ok: ok };
    };
    if (!URL_BASE) return Promise.resolve(done(false));
    return fetch(URL_BASE + "/rest/v1/" + TABLE + "?on_conflict=code", {
      method: "POST",
      headers: wlHeaders(),
      body: JSON.stringify(payload)
    }).then(function (r) { return r.ok; }).catch(function () { return false; }).then(done);
  }

  /* Cek kode waitlist → valid/tidak (dari Supabase, fallback lokal) */
  function checkCode(raw) {
    var code = normCode(raw);
    if (!code) return Promise.resolve({ valid: false, reason: "empty" });
    if (code.indexOf(WL_PREFIX) !== 0) code = WL_PREFIX + code;
    var local = localList();
    for (var i = 0; i < local.length; i++) {
      if (local[i].code === code) return Promise.resolve({ valid: true, local: true, name: local[i].name });
    }
    if (!URL_BASE) return Promise.resolve({ valid: false, reason: "offline" });
    var url = URL_BASE + "/rest/v1/" + TABLE + "?code=eq." + encodeURIComponent(code) + "&select=code,data";
    return fetch(url, { headers: { "apikey": ANON } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        if (!rows || !rows.length) return { valid: false, reason: "notfound" };
        var d = rows[0].data || {};
        if (d.kind !== "waitlist") return { valid: false, reason: "notfound" };
        return { valid: true, name: d.name || "" };
      })
      .catch(function () { return { valid: false, reason: "offline" }; });
  }

  /* ---------- boot: tangani callback OAuth (?code=...) ---------- */
  function init() {
    var params = new URLSearchParams(location.search || "");
    var code = params.get("code");
    if (code && params.get("state") !== null) {
      return exchangeCode(code).then(function (s) {
        // bersihkan query dari URL
        try {
          var clean = location.origin + location.pathname + (location.hash || "#/kita");
          history.replaceState(null, "", clean);
        } catch (e) {}
        return s;
      });
    }
    return Promise.resolve(user());
  }

  window.Auth = {
    init: init,
    user: user,
    signInGoogle: signInGoogle,
    signOut: signOut,
    joinWaitlist: joinWaitlist,
    checkCode: checkCode,
    normCode: normCode,
    genCode: genCode,
    localList: localList
  };
})();
