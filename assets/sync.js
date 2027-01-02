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

  // RPC Supabase (SQL: supabase/rls_ketat.sql). Semua akses tabel lewat sini
  // supaya role anon tidak bisa membaca tabel dengan select=* / filter bebas.
  function rpc(c, fn, args) {
    return fetch(base(c) + "/rpc/" + fn, {
      method: "POST",
      headers: headers(c),
      cache: "no-store",
      body: JSON.stringify(args || {})
    }).then(function (r) { if (!r.ok) throw new Error("rpc " + fn + " " + r.status); return r.json(); });
  }

  // fetch shared state for a pairing code. Melempar error kalau server gagal,
  // supaya "gagal ambil" tidak dianggap "belum ada data".
  function fetchSpace(code) {
    var c = config();
    if (!c) return Promise.reject(new Error("sync belum dikonfigurasi"));
    return rpc(c, "withlis_get", { p_code: code }).then(function (rows) {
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

  var busy = false, again = false;
  /* Satu putaran sync: ambil → gabung → kirim kalau server ketinggalan.
     Kalau dua HP menulis bersamaan, putaran berikutnya menyatukan lagi. */
  function cycle() {
    if (!config()) return Promise.resolve(false);
    if (busy) { again = true; return Promise.resolve(false); }
    busy = true;
    var code = Store.get().profile.pairingCode;
    function done(ok) {
      busy = false;
      if (again) { again = false; schedulePush(); }
      return ok;
    }
    return fetchSpace(code).then(function (remote) {
      if (Store.get().profile.pairingCode !== code) return false;
      if (remote && !isSamePair(remote, code)) return false;
      var local = Store.get();
      var merged = Store.combine(local, remote);
      if (Store.signature(merged) !== Store.signature(local)) applyMerged(merged, remote);
      if (!remote || Store.signature(Store.get()) !== Store.signature(remote)) return push(Store.get());
      return true;
    }).then(done, function (e) { console.warn("[sync] gagal", e); return done(false); });
  }

  /* Gabung ke kode pasangan: isi HP ini digabung dengan isi kode itu. */
  function join(code) {
    return fetchSpace(code).then(function (remote) {
      var local = JSON.parse(JSON.stringify(Store.get()));
      local.members = {};   // anggota ruang lama tidak ikut pindah
      local.profile.pairingCode = code;
      rememberCode(code);
      applyMerged(Store.combine(local, remote), null);
      return push(Store.get()).then(function (ok) { return { sent: ok, found: !!remote }; });
    });
  }

  /* Salinan state untuk dikirim ke server: tanpa data profil yang khusus
     HP ini (nama/foto kamu, nama/foto pasangan, saklar notifikasi). */
  function sharedCopy(state) {
    var c;
    try { c = JSON.parse(JSON.stringify(state || {})); } catch (e) { return state; }
    if (c.profile) c.profile = { pairingCode: c.profile.pairingCode, since: c.profile.since };
    c.savedAt = new Date().toISOString();
    return c;
  }

  // push full state for a pairing code (upsert on code)
  function push(state) {
    var c = config();
    if (!c) return Promise.resolve(false);
    var code = state.profile && state.profile.pairingCode;
    if (!code) return Promise.resolve(false);
    var payload = [{ code: code, data: sharedCopy(state), updated_at: new Date().toISOString() }];
    return rpc(c, "withlis_save", { p_code: code, p_data: payload[0].data })
      .then(function (ok) { return ok === true; })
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
    if (!config()) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(cycle, 800);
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
    if (!config()) return;
    clearInterval(pullTimer);
    pullTimer = setInterval(cycle, 8000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) cycle(); });
  }

  var applyingRemote = false;
  function applyMerged(merged, remote) {
    if (remote && window.Notify && Notify.notifyDiff) {
      try { Notify.notifyDiff(remote); } catch (e) {}
    }
    applyingRemote = true;
    try { Store.apply(merged); } finally { applyingRemote = false; }
  }
  /* Pindah ruang (tombol "Pakai"): ganti isi dengan milik kode itu. */
  function applyRemote(remote) {
    if (!remote) return;
    applyingRemote = true;
    try { Store.replace(remote); } finally { applyingRemote = false; }
    schedulePush();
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
    nativeCall("identitas", [Store.myId(), JSON.stringify(Store.myIds())]);
    nativeCall("watch", [code, c.url, c.anonKey, p.notify ? "1" : "0"]);
  }

  function init() {
    var c = config();
    if (c) {
      rememberCode(Store.get().profile.pairingCode);
      cycle();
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
    now: cycle,
    push: push,
    rememberCode: rememberCode,
    applyRemote: applyRemote,
    saveStateRemote: applyRemote
  };
})();
