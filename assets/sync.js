/* ==========================================================================
   sync.js — optional online sync via Supabase REST (shared space per code)
   Cloudflare/GitHub-hosted app + Supabase free tier = works for two phones.
   ========================================================================== */
(function () {
  "use strict";

  var CONFIG_KEY = "withlis.supabase.v1";
  var DEFAULTS = (typeof window !== "undefined" && window.WITHLIS_SUPABASE) || null;
  function defaultConfig() {
    if (DEFAULTS && DEFAULTS.url && DEFAULTS.key) return { url: normUrl(DEFAULTS.url), anonKey: DEFAULTS.key, table: "withlis_space" };
    return null;
  }

  function normUrl(u) {
    u = String(u || "").trim().replace(/\/+$/, "");
    u = u.replace(/\/rest\/v1$/, "");
    return u;
  }

  function isJwt(k) { return /^eyJ/.test(k || ""); }

  function config() {
    try {
      var c = JSON.parse(localStorage.getItem(CONFIG_KEY) || "null");
      if (!c || !c.url || !c.anonKey) {
        var d = defaultConfig();
        return d || c || null;
      }
      c.url = normUrl(c.url);
      return c;
    } catch (e) { return null; }
  }
  function setConfig(c) {
    c.url = normUrl(c.url);
    localStorage.setItem(CONFIG_KEY, JSON.stringify(c));
  }

  function headers(c) {
    var h = {
      "apikey": c.anonKey,
      "Content-Type": "application/json",
      "Prefer": "resolution=merge-duplicates,return=minimal"
    };
    if (isJwt(c.anonKey)) h["Authorization"] = "Bearer " + c.anonKey;
    return h;
  }

  function base(c) { return c.url.replace(/\/+$/, "") + "/rest/v1"; }

  function table(c) { return c.table || "withlis_space"; }

  // fetch shared state for a pairing code. Melempar error kalau server gagal,
  // supaya "gagal ambil" tidak dianggap "belum ada data".
  function fetchSpace(code) {
    var c = config();
    if (!c) return Promise.reject(new Error("sync belum dikonfigurasi"));
    var url = base(c) + "/" + table(c) + "?code=eq." + encodeURIComponent(code) + "&select=*";
    return fetch(url, { headers: headers(c), cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("pull " + r.status); return r.json(); })
      .then(function (rows) {
        if (!rows || !rows.length) return null;
        var row = rows[0];
        // cek ulang: baris harus milik pairing code yang diminta
        if (row.code && code && row.code !== code) return null;
        return row.data || null;
      });
  }

  function pull(code) {
    return fetchSpace(code).catch(function (e) { console.warn("[sync] pull failed", e); return null; });
  }

  function mergeList(mine, theirs) {
    var ids = {};
    (theirs || []).forEach(function (x) { ids[x.id] = 1; });
    return (mine || []).filter(function (x) { return !ids[x.id]; }).concat(theirs || []);
  }

  /* Gabung ke kode pasangan: isi HP ini digabung dengan isi kode itu. */
  function join(code) {
    return fetchSpace(code).then(function (remote) {
      var local = Store.get();
      var next = JSON.parse(JSON.stringify(remote || local));
      if (remote) {
        ["items", "goals", "dates"].forEach(function (k) { next[k] = mergeList(local[k], remote[k]); });
      }
      next.profile = next.profile || {};
      next.profile.pairingCode = code;
      next.savedAt = new Date().toISOString();
      rememberCode(code);
      Store.replace(next);
      return push(Store.get()).then(function (ok) { return { sent: ok, found: !!remote }; });
    });
  }

  /* Salinan state untuk dikirim ke server: tanpa data profil yang khusus
     HP ini (nama/foto kamu, nama/foto pasangan, saklar notifikasi). */
  function sharedCopy(state) {
    var c;
    try { c = JSON.parse(JSON.stringify(state || {})); } catch (e) { return state; }
    if (c.profile) {
      ["name", "photo", "partner", "partnerPhoto", "notify"].forEach(function (k) { delete c.profile[k]; });
    }
    return c;
  }

  // push full state for a pairing code (upsert on code)
  function push(state) {
    var c = config();
    if (!c) return Promise.resolve(false);
    var code = state.profile && state.profile.pairingCode;
    if (!code) return Promise.resolve(false);
    var payload = [{ code: code, data: sharedCopy(state), updated_at: new Date().toISOString() }];
    var url = base(c) + "/" + table(c) + "?on_conflict=code";
    return fetch(url, { method: "POST", headers: headers(c), body: JSON.stringify(payload) })
      .then(function (r) { if (!r.ok) throw new Error("push " + r.status); return true; })
      .catch(function (e) { console.warn("[sync] push failed", e); return false; });
  }

  var CODES_KEY = "withlis.codes.v1";
  function rememberCode(code) {
    if (!code) return;
    try {
      var arr = JSON.parse(localStorage.getItem(CODES_KEY) || "[]");
      if (arr.indexOf(code) < 0) { arr.unshift(code); localStorage.setItem(CODES_KEY, JSON.stringify(arr.slice(0, 6))); }
      window.SyncCodes = arr;
    } catch (e) {}
  }
  try { window.SyncCodes = JSON.parse(localStorage.getItem(CODES_KEY) || "[]"); } catch (e) { window.SyncCodes = []; }

  var pushTimer = null;
  function schedulePush() {
    var c = config();
    if (!c) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { push(Store.get()); }, 800);
  }

  /* pulled state hanya valid kalau pairing code-nya sama dengan yang diminta.
     Tanpa guard ini, state lokal bisa tertimpa baris milik pasangan lain
     (mis. saat code berganti / cache lama masih ada). */
  function isSamePair(remote, code) {
    if (!remote || !code) return false;
    var rc = remote && remote.profile && remote.profile.pairingCode;
    return !!rc && rc === code;
  }

  var pullTimer = null;
  function startPolling() {
    var c = config();
    if (!c) return;
    clearInterval(pullTimer);
    pullTimer = setInterval(function () {
      var code = Store.get().profile.pairingCode;
      pull(code).then(function (remote) {
        if (!remote) return;
        if (!isSamePair(remote, code)) return;   // guard: jangan timpa state lain
        var local = Store.get();
        if (remote.savedAt && local.savedAt && remote.savedAt > local.savedAt) {
          // adopt remote (partner changed something)
          applyRemote(remote);
        }
      });
    }, 8000);
  }

  /* Terapkan state dari pasangan tanpa reload halaman (layar ikut segar
     lewat Store.subscribe di app.js). */
  var applyingRemote = false;
  function applyRemote(remote) {
    if (!remote) return;
    if (window.Notify && Notify.notifyDiff) {
      try { Notify.notifyDiff(remote); } catch (e) {}
    }
    applyingRemote = true;
    try {
      if (Store.replace) {
        Store.replace(remote);
      } else {
        try { localStorage.setItem("withlis.state.v1", JSON.stringify(remote)); } catch (e) {}
        location.reload();
      }
    } finally { applyingRemote = false; }
  }

  /* ---------- jembatan ke shell Android (notifikasi latar belakang) ---------- */
  function nativeCall(name, args) {
    try {
      var n = window.WithlisNative;
      if (!n || !n[name]) return;
      n[name].apply(n, args || []);
    } catch (e) {}
  }

  function snapshotOf(s) {
    s = s || {};
    var items = s.items || [];
    var notes = 0;
    items.forEach(function (i) { notes += (i.notes || []).length; });
    var saved = 0;
    (s.goals || []).forEach(function (g) { saved += Number(g.saved) || 0; });
    return JSON.stringify({
      items: items.length,
      notes: notes,
      saved: saved,
      dates: (s.dates || []).length
    });
  }

  function nativeWatch() {
    var c = config();
    var p = Store.get().profile || {};
    var code = p.pairingCode;
    if (!c || !code) { nativeCall("unwatch", []); return; }
    nativeCall("watch", [code, c.url, c.anonKey, p.notify ? "1" : "0"]);
  }

  function init() {
    var c = config();
    if (c) {
      rememberCode(Store.get().profile.pairingCode);
      // pull once on load, then poll
      var code = Store.get().profile.pairingCode;
      pull(code).then(function (remote) {
        if (remote && remote.savedAt && isSamePair(remote, code)) {
          var local = Store.get();
          if (!local.savedAt || remote.savedAt > local.savedAt) {
            applyRemote(remote);
          }
        }
      });
      startPolling();
    }
    nativeWatch();
    Store.subscribe(function () {
      // perubahan dari HP ini → snapshot native ikut diperbarui supaya
      // perubahan sendiri tidak memicu notifikasi
      if (!applyingRemote) nativeCall("watchSnapshot", [snapshotOf(Store.get())]);
      nativeWatch();
      if (!applyingRemote) schedulePush();
      if (window.WithlisWidget && WithlisWidget.sync) WithlisWidget.sync();
    });
  }

  window.Sync = {
    init: init,
    config: config,
    setConfig: setConfig,
    pull: pull,
    join: join,
    push: push,
    rememberCode: rememberCode,
    applyRemote: applyRemote,
    saveStateRemote: applyRemote
  };
})();
