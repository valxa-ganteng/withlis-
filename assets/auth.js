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
    // beri tahu shell Android: sesi login berubah (dipakai untuk deep link OAuth)
    try {
      if (window.WithlisNative && WithlisNative.setAuth) WithlisNative.setAuth(s ? "1" : "0");
    } catch (e) {}
  }

  /* Sesi dianggap kedaluwarsa kalau token sudah lewat masa berlakunya.
     Sesi lokal (mode tanpa akun) tidak punya token → selalu valid. */
  function sessionValid(s) {
    if (!s || !s.user) return false;
    if (s.local === true || !s.access_token) return true;
    if (s.expires_at && Date.now() / 1000 >= Number(s.expires_at) - 60) return false;
    return true;
  }

  function user() {
    var s = loadSession();
    if (!sessionValid(s)) return null;
    return s.user;
  }

  /* ---------- OAuth Google ---------- */
  var SETTINGS_KEY = "withlis.auth.settings.v1";

  function loadSettings() {
    try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function saveSettings(s) {
    try {
      // gabung dengan setting lama supaya googleDisabled tidak hilang saat menyimpan lastError
      var cur = loadSettings();
      var next = {};
      for (var k in cur) next[k] = cur[k];
      for (var k2 in (s || {})) next[k2] = s[k2];
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch (e) {}
  }

  function authHeaders() {
    return { "apikey": ANON, "Authorization": "Bearer " + ANON, "Content-Type": "application/json" };
  }

  /**
   * Cek ke Supabase apakah provider Google sudah aktif (/auth/v1/settings).
   * Mengembalikan { enabled, external: [] }. Tidak pernah reject.
   */
  function checkGoogleProvider() {
    if (!URL_BASE || !ANON) return Promise.resolve({ enabled: false, reason: "no_config" });
    return fetch(URL_BASE + "/auth/v1/settings", { headers: { "apikey": ANON } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j) return { enabled: false, reason: "settings_unavailable" };
        var ext = j.external || {};
        var enabled = !!(ext.google === true || (ext.google && ext.google.enabled));
        var list = [];
        for (var k in ext) { if (ext[k] === true || (ext[k] && ext[k].enabled)) list.push(k); }
        return { enabled: enabled, external: list };
      })
      .catch(function () { return { enabled: false, reason: "offline" }; });
  }

  /* APK memakai deep link withlis://auth; web tetap memakai URL asal. */
  function redirectTo() {
    try {
      if (window.WithlisNative && WithlisNative.authRedirect) {
        var r = WithlisNative.authRedirect();
        if (r) return r;
      }
    } catch (e) {}
    if (location.hostname === "appassets.androidplatform.net") return "withlis://auth";
    return location.origin + location.pathname;
  }
  function safeRedirect() { return redirectTo(); }

  /* Halaman APK dimuat dari file:// → location.origin = "null", jadi URL
     pembersih harus dibangun dari pathname saja (tetap file:///...). */
  function cleanBase() {
    if (location.protocol === "file:") return "file://" + location.pathname;
    return location.origin + location.pathname;
  }

  /**
   * Sign in Google. Sebelum redirect, cek dulu apakah provider aktif.
   * Kalau provider BELUM aktif di Supabase → TIDAK redirect (tidak pernah
   * berakhir di halaman error putih); balik Promise.reject dengan
   * err.code = "provider_disabled" supaya UI menampilkan panduan + fallback.
   */
  function signInGoogle() {
    if (!URL_BASE) {
      var e0 = new Error("Supabase belum dikonfigurasi");
      e0.code = "no_config";
      return Promise.reject(e0);
    }
    return checkGoogleProvider().then(function (st) {
      if (!st.enabled) {
        var err = new Error("Provider Google belum aktif di Supabase");
        err.code = "provider_disabled";
        err.external = st.external || [];
        throw err;
      }
      var verifier = randomStr(48);
      return sha256(verifier).then(function (challenge) {
        try { sessionStorage.setItem(PKCE_KEY, verifier); } catch (e) {}
        try { localStorage.setItem(PKCE_KEY, verifier); } catch (e) {}
        var url = URL_BASE + "/auth/v1/authorize?provider=google" +
          "&redirect_to=" + encodeURIComponent(safeRedirect()) +
          "&code_challenge=" + encodeURIComponent(challenge) +
          "&code_challenge_method=s256";
        if (window.WithlisNative && WithlisNative.openAuthUrl) {
          WithlisNative.openAuthUrl(url);
          return { redirecting: true, native: true };
        }
        location.href = url;
        return { redirecting: true };
      });
    });
  }

  /* Fallback: login email OTP (magic link / kode 6 digit) lewat Supabase —
     jalan walau provider Google belum aktif, asal Email provider aktif. */
  function signInEmailOtp(email) {
    email = String(email || "").trim();
    if (!email || email.indexOf("@") < 1) return Promise.reject(new Error("Email belum valid"));
    if (!URL_BASE) return Promise.reject(new Error("Supabase belum dikonfigurasi"));
    return fetch(URL_BASE + "/auth/v1/otp", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ email: email, create_user: true, gotrue_meta_security: {} })
    }).then(function (r) {
      if (r.ok) return { ok: true };
      return r.json().catch(function () { return {}; }).then(function (j) {
        var e = new Error(j.msg || j.message || j.error_description || ("http_" + r.status));
        e.code = (j.error_code || j.error || "").toString();
        throw e;
      });
    });
  }

  function verifyEmailOtp(email, token) {
    email = String(email || "").trim();
    token = String(token || "").replace(/\D/g, "");
    if (!email || token.length !== 6) return Promise.reject(new Error("Kode OTP harus 6 angka"));
    return fetch(URL_BASE + "/auth/v1/verify", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ type: "email", email: email, token: token })
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.access_token) throw new Error("Kode salah atau kedaluwarsa");
        var u = j.user || {};
        var meta = u.user_metadata || {};
        var session = {
          access_token: j.access_token,
          refresh_token: j.refresh_token || "",
          user: {
            id: u.id || "",
            email: u.email || email,
            name: meta.full_name || meta.name || (u.email || email).split("@")[0],
            avatar: meta.avatar_url || meta.picture || ""
          }
        };
        saveSession(session);
        return session;
      });
  }

  /* Mode offline / lokal (tanpa akun): cukup simpan nama panggilan di HP. */
  function signInLocal(name) {
    name = String(name || "").trim() || "Pasangan";
    var session = {
      local: true,
      access_token: "",
      refresh_token: "",
      user: { id: "local", email: "", name: name, avatar: "" }
    };
    saveSession(session);
    return session;
  }

  function exchangeCode(code) {
    var verifier = "";
    try { verifier = sessionStorage.getItem(PKCE_KEY) || ""; } catch (e) {}
    if (!verifier) { try { verifier = localStorage.getItem(PKCE_KEY) || ""; } catch (e) {} }
    if (!verifier) return Promise.resolve(null);
    return fetch(URL_BASE + "/auth/v1/token?grant_type=pkce", {
      method: "POST",
      headers: { "apikey": ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ auth_code: code, code_verifier: verifier })
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        try { sessionStorage.removeItem(PKCE_KEY); } catch (e) {}
        try { localStorage.removeItem(PKCE_KEY); } catch (e) {}
        if (!j || !j.access_token) return null;
        var u = j.user || {};
        var meta = u.user_metadata || {};
        var session = {
          access_token: j.access_token,
          refresh_token: j.refresh_token || "",
          expires_at: j.expires_at || (j.expires_in ? Math.floor(Date.now() / 1000) + Number(j.expires_in) : 0),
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
    var done = function (ok) {
      var list = localList();
      list.unshift({ code: code, name: name, email: email, at: row.data.at });
      saveLocal(list);
      return { code: code, ok: ok };
    };
    if (!URL_BASE) return Promise.resolve(done(false));
    // lewat RPC (lihat supabase/rls_ketat.sql); data.waitlist tidak punya profile
    // jadi dibungkus profile.pairingCode == kode agar lolos validasi penyimpanan
    row.data.profile = { pairingCode: code, since: row.data.at };
    return fetch(URL_BASE + "/rest/v1/rpc/withlis_save", {
      method: "POST",
      headers: wlHeaders(),
      body: JSON.stringify({ p_code: code, p_data: row.data })
    }).then(function (r) { if (!r.ok) return false; return r.json().then(function (v) { return v === true; }); })
      .catch(function () { return false; }).then(done);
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
    // RPC hanya mengembalikan {valid, name}; isi baris tidak pernah dikirim ke browser
    return fetch(URL_BASE + "/rest/v1/rpc/withlis_wl_check", {
      method: "POST",
      headers: { "apikey": ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ p_code: code })
    })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        if (!rows || !rows.length || !rows[0].valid) return { valid: false, reason: "notfound" };
        return { valid: true, name: rows[0].name || "" };
      })
      .catch(function () { return { valid: false, reason: "offline" }; });
  }

  /* Perpanjang sesi pakai refresh_token (Supabase grant_type=refresh_token). */
  function refreshSession() {
    var s = loadSession();
    if (!s || !s.refresh_token || !URL_BASE) return Promise.resolve(user());
    return fetch(URL_BASE + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: { "apikey": ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.access_token) return null;
        var u = j.user || {};
        var meta = u.user_metadata || {};
        var next = {
          access_token: j.access_token,
          refresh_token: j.refresh_token || s.refresh_token || "",
          expires_at: j.expires_at || (j.expires_in ? Math.floor(Date.now() / 1000) + Number(j.expires_in) : 0),
          user: {
            id: u.id || s.user.id || "",
            email: u.email || s.user.email || "",
            name: meta.full_name || meta.name || s.user.name || (u.email || "").split("@")[0],
            avatar: meta.avatar_url || meta.picture || s.user.avatar || ""
          }
        };
        saveSession(next);
        return next;
      })
      .catch(function () { return null; });
  }

  /* ---------- boot: tangani callback OAuth (?code=...) ---------- */
  function init() {
    // callback OAuth dari APK (deep link withlis://auth) → shell menitipkan
    // query string lewat WithlisNative.consumeAuthUrl("?code=...")
    var nativeQuery = "";
    var nativeAuthError = "";
    try {
      if (window.WithlisNative && WithlisNative.consumeAuthUrl) nativeQuery = WithlisNative.consumeAuthUrl() || "";
      if (window.WithlisNative && WithlisNative.consumeAuthError) nativeAuthError = WithlisNative.consumeAuthError() || "";
    } catch (e) { nativeQuery = ""; }
    if (nativeQuery && nativeQuery.charAt(0) === "?") nativeQuery = nativeQuery.slice(1);
    var params = new URLSearchParams(nativeQuery || location.search || "");
    var hashQ = (location.hash || "").indexOf("#?") === 0 ? new URLSearchParams(location.hash.slice(2)) : null;
    var code = params.get("code");
    var errDesc = params.get("error_description") || params.get("error") || (hashQ && hashQ.get("error_description")) || "";
    if (!errDesc && !code && nativeAuthError) errDesc = nativeAuthError;
    var codeVerifier = params.get("code_verifier") || "";

    // Provider belum aktif / ditolak Supabase → jangan tampilkan halaman putih,
    // simpan alasannya lalu bersihkan URL.
    if (errDesc) {
      saveSettings({ lastError: String(errDesc), at: Date.now() });
      if (typeof window.onWithlisAuthError === "function") {
        try { window.onWithlisAuthError(String(errDesc)); } catch (e) {}
      }
      try {
        var cleanErr = cleanBase() + "#/kita";
        history.replaceState(null, "", cleanErr);
      } catch (e) {}
      try { if (window.WithlisNative && WithlisNative.clearPendingAuth) WithlisNative.clearPendingAuth(); } catch (e) {}
      return Promise.resolve(user());
    }

    if (code) {
      if (codeVerifier) { try { sessionStorage.setItem(PKCE_KEY, codeVerifier); } catch (e) {} }
      return exchangeCode(code).then(function (s) {
        // bersihkan query dari URL lalu pindah ke tab Akun supaya hasil login terlihat
        try {
          var clean = cleanBase() + "#/kita";
          history.replaceState(null, "", clean);
        } catch (e) {}
        if (s) {
          try {
            location.hash = "#/kita";
            if (typeof window.onWithlisAuth === "function") window.onWithlisAuth(s);
          } catch (e) {}
        } else if (nativeQuery) {
          var msg2 = codeVerifier ? "Kode login tidak valid — coba masuk lagi" : "Kode login kedaluwarsa — coba masuk lagi";
          saveSettings({ lastError: msg2, at: Date.now() });
          if (typeof window.onWithlisAuthError === "function") {
            try { window.onWithlisAuthError(msg2); } catch (e) {}
          }
          try { if (window.WithlisNative && WithlisNative.clearPendingAuth) WithlisNative.clearPendingAuth(); } catch (e) {}
        }
        return s;
      });
    }
    var cur = loadSession();
    if (cur && cur.user && !sessionValid(cur) && cur.refresh_token) {
      return refreshSession().then(function (s2) { return s2 ? s2.user : null; });
    }
    return Promise.resolve(user());
  }

  window.Auth = {
    init: init,
    user: user,
    signInGoogle: signInGoogle,
    checkGoogleProvider: checkGoogleProvider,
    signInEmailOtp: signInEmailOtp,
    verifyEmailOtp: verifyEmailOtp,
    signInLocal: signInLocal,
    signOut: signOut,
    joinWaitlist: joinWaitlist,
    checkCode: checkCode,
    normCode: normCode,
    genCode: genCode,
    localList: localList,
    loadSettings: loadSettings,
    saveSettings: saveSettings
  };
})();
