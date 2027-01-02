/* ==========================================================================
   store.js — Withlis persistent state (localStorage, versioned)
   ========================================================================== */
(function () {
  "use strict";

  var KEY = "withlis.state.v1";

  function uid() {
    return Math.random().toString(36).slice(2, 10);
  }

  /* Sedang login pakai akun Google/Supabase? Profil (nama + foto) dikunci
     supaya selalu ikut akun; pasangan tetap bisa diatur manual. */
  function googleUser() {
    try {
      if (!window.Auth || !window.Auth.user) return null;
      var u = window.Auth.user();
      if (!u) return null;
      if (u.local === true || u.id === "local") return null;
      return (u.id || u.email) ? u : null;
    } catch (e) { return null; }
  }
  function accountLocked() { return !!googleUser(); }

  /* Data profil yang MENEMPEL DI HP INI saja (tidak ikut tersinkron):
     nama + foto kamu, nama + foto pasangan, dan saklar notifikasi.
     Jadi foto yang diatur di HP kedua tidak akan muncul di HP ini. */
  var LOCAL_PROFILE_KEYS = ["name", "photo", "notify", "nameCustom", "photoCustom"];

  function defaultState() {
    return {
      v: 1,
      theme: "light",
      profile: {
        name: "Kamu",
        partner: "Pasangan",
        since: new Date().toISOString().slice(0, 10),
        pairingCode: "KITA-" + uid().slice(0, 3).toUpperCase(),
        notify: true,
        photo: "",
        partnerPhoto: "",
        nameCustom: false,
        photoCustom: false
      },
      members: {},
      deleted: {},
      items: [],
      goals: [],
      dates: [],
      locs: {},
      places: [],
      savedAt: null
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || data.v !== 1) return null;
      var base = defaultState();
      Object.keys(base).forEach(function (k) { if (data[k] === undefined) data[k] = base[k]; });
      ['profile', 'dates'].forEach(function (k) {
        Object.keys(base[k]).forEach(function (x) { if (data[k][x] === undefined) data[k][x] = base[k][x]; });
      });
      if (!Array.isArray(data.items)) data.items = base.items;
      if (!Array.isArray(data.goals)) data.goals = base.goals;
      if (!Array.isArray(data.dates)) data.dates = base.dates;
      // prune legacy sample data (v1 seeds) so users start from a clean slate
      var SAMPLE_IDS = { "cafe-lembang": 1, "sony-zve10": 1, "kopi-tuku": 1, "kintamani": 1, "jellycat": 1, "pottery-kemang": 1 };
      var SAMPLE_GOALS = { "goal-kintamani": 1, "goal-sony": 1 };
      data.items = data.items.filter(function (i) { return i && !SAMPLE_IDS[i.id]; });
      data.goals = data.goals.filter(function (g) { return g && !SAMPLE_GOALS[g.id] && !SAMPLE_IDS[g.itemId]; });
      data.dates = data.dates.filter(function (d) { return d && !SAMPLE_IDS[d.itemId]; });
      // legacy pairing code from demo
      if (data.profile.pairingCode === "DUA-849") data.profile.pairingCode = "KITA-" + uid().slice(0, 3).toUpperCase();
      return data;
    } catch (e) {
      return null;
    }
  }

  var state = load() || defaultState();
  if (!state.members) state.members = {};
  if (!state.deleted) state.deleted = {};

  /* ---------- anggota (kamu + pasangan) ---------- */
  function readJson(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function myId() {
    var u = googleUser();
    var id = u ? "u-" + (u.id || u.email) : readJson("withlis.member.v1", "");
    if (!id) { id = "d-" + uid(); try { localStorage.setItem("withlis.member.v1", JSON.stringify(id)); } catch (e) {} }
    var mine = readJson("withlis.myids.v1", []);
    if (mine.indexOf(id) < 0) { mine.push(id); try { localStorage.setItem("withlis.myids.v1", JSON.stringify(mine)); } catch (e) {} }
    return id;
  }
  function myIds() { myId(); return readJson("withlis.myids.v1", []); }

  /* Profil HP ini ditaruh di data bersama; profil pasangan diambil dari sana. */
  function refreshMembers(st) {
    st.members = st.members || {};
    var id = myId(), p = st.profile, old = st.members[id];
    if (!old || old.name !== p.name || old.photo !== p.photo) {
      st.members[id] = { name: p.name, photo: p.photo || "", at: new Date().toISOString() };
    }
    var mine = myIds();
    var other = Object.keys(st.members).filter(function (k) { return mine.indexOf(k) < 0; })
      .sort(function (a, b) { return String(st.members[b].at).localeCompare(String(st.members[a].at)); })[0];
    var m = other ? st.members[other] : null;
    p.partner = m && m.name && m.name !== "Kamu" ? m.name : "Pasangan";
    p.partnerPhoto = m ? m.photo || "" : "";
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode / penuh */ } }

  /* ---------- gabung dua versi data tanpa saling timpa ---------- */
  function unionBy(a, b, key) {
    var map = {}, order = [];
    (a || []).concat(b || []).forEach(function (x) {
      var k = key(x);
      if (!(k in map)) order.push(k);
      map[k] = x;
    });
    return order.map(function (k) { return map[k]; });
  }
  function mergeRows(mine, theirs, deleted, extra) {
    var map = {}, order = [];
    (mine || []).forEach(function (x) { map[x.id] = x; order.push(x.id); });
    (theirs || []).slice().reverse().forEach(function (y) {
      var x = map[y.id];
      if (!x) { map[y.id] = y; order.unshift(y.id); return; }
      var win = String(x.updatedAt || "") > String(y.updatedAt || "") ? x : y;
      var out = JSON.parse(JSON.stringify(win));
      if (extra) extra(out, x, y);
      map[y.id] = out;
    });
    return order.filter(function (id) { return !deleted[id]; }).map(function (id) { return map[id]; });
  }
  function sumGoal(g) {
    g.saved = (g.entries || []).reduce(function (a, e) { return a + (Number(e.amount) || 0); }, 0);
  }
  function combine(local, remote) {
    var out = JSON.parse(JSON.stringify(local));
    if (!remote) return out;
    var del = {};
    [local.deleted, remote.deleted].forEach(function (d) { Object.keys(d || {}).forEach(function (k) { del[k] = d[k]; }); });
    out.deleted = del;
    out.items = mergeRows(local.items, remote.items, del, function (o, x, y) {
      o.notes = unionBy(x.notes, y.notes, function (n) { return n.id || n.by + "|" + n.text; })
        .sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
    });
    out.goals = mergeRows(local.goals, remote.goals, del, function (o, x, y) {
      o.entries = unionBy(x.entries, y.entries, function (e) { return e.id; });
      sumGoal(o);
    });
    out.dates = mergeRows(local.dates, remote.dates, del);
    out.places = mergeRows(local.places, remote.places, del);
    out.locs = out.locs || {};
    Object.keys(remote.locs || {}).forEach(function (k) {
      var a = out.locs[k], b = remote.locs[k];
      if (!a || String(b.at) > String(a.at)) out.locs[k] = b;
    });
    out.members = out.members || {};
    Object.keys(remote.members || {}).forEach(function (k) {
      var a = out.members[k], b = remote.members[k];
      if (!a || String(b.at) >= String(a.at)) out.members[k] = b;
    });
    var since = remote.profile && remote.profile.since;
    if (since && since < out.profile.since) out.profile.since = since;
    return out;
  }
  /* Sidik jari data bersama (urutan tidak berpengaruh). */
  function signature(st) {
    if (!st) return "";
    function sorted(v) {
      if (Array.isArray(v)) return v.map(sorted).sort(function (a, b) { return JSON.stringify(a) < JSON.stringify(b) ? -1 : 1; });
      if (v && typeof v === "object") { var o = {}; Object.keys(v).sort().forEach(function (k) { o[k] = sorted(v[k]); }); return o; }
      return v;
    }
    return JSON.stringify(sorted({ items: st.items || [], goals: st.goals || [], dates: st.dates || [],
      members: st.members || {}, deleted: st.deleted || {}, locs: st.locs || {}, places: st.places || [], since: (st.profile || {}).since }));
  }

  function save() {
    refreshMembers(state);
    state.savedAt = new Date().toISOString();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }

  var listeners = [];
  function subscribe(fn) { listeners.push(fn); }
  function emit() { listeners.forEach(function (fn) { fn(state); }); }

  window.Store = {
    get: function () { return state; },
    myId: myId,
    myIds: myIds,
    combine: combine,
    signature: signature,
    /* Pakai hasil gabungan dari server. */
    apply: function (next) {
      state = next;
      refreshMembers(state);
      persist();
      emit();
    },
    save: function () { save(); emit(); },
    subscribe: subscribe,
    uid: uid,
    reset: function () { state = defaultState(); state.savedAt = null; emit(); try { localStorage.removeItem(KEY); } catch (e) {} },

    // --- items ---
    addItem: function (item) {
      item.id = item.id || uid();
      item.notes = item.notes || [];
      // normalisasi field media & lokasi (aman untuk item lama)
      if (!item.videoUrl && item.video_url) item.videoUrl = item.video_url;
      if (!item.locationName && item.location_name) item.locationName = item.location_name;
      if (!item.mapsUrl && item.maps_url) item.mapsUrl = item.maps_url;
      item.updatedAt = new Date().toISOString();
      state.items.unshift(item);
      save(); emit();
      return item;
    },
    getItem: function (id) {
      for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i];
      return null;
    },
    updateItem: function (id, patch) {
      var it = this.getItem(id);
      if (!it) return null;
      Object.keys(patch).forEach(function (k) { it[k] = patch[k]; });
      it.updatedAt = new Date().toISOString();
      save(); emit();
      return it;
    },
    removeItem: function (id) {
      state.deleted = state.deleted || {};
      state.deleted[id] = new Date().toISOString();
      state.items = state.items.filter(function (i) { return i.id !== id; });
      // tabungan tidak ikut hilang, hanya dilepas dari wishlist
      state.goals.forEach(function (g) { if (g.itemId === id) g.itemId = ""; });
      save(); emit();
    },
    addNote: function (id, by, text) {
      var it = this.getItem(id);
      if (!it) return;
      it.notes.push({ id: uid(), uid: myId(), by: by, text: text, ts: Date.now(), at: "" });
      save(); emit();
    },

    // --- special dates ---
    addDate: function (d) {
      d.id = d.id || "d-" + uid();
      state.dates.unshift(d);
      save(); emit();
      return d;
    },
    removeDate: function (id) {
      state.deleted = state.deleted || {};
      state.deleted[id] = new Date().toISOString();
      state.dates = state.dates.filter(function (d) { return d.id !== id; });
      save(); emit();
    },

    // --- peta (isi sudah terenkripsi; lihat peta.js) ---
    setLoc: function (enc) {
      state.locs = state.locs || {};
      state.locs[myId()] = { enc: enc, at: new Date().toISOString() };
      save(); emit();
    },
    addPlace: function (enc) {
      state.places = state.places || [];
      state.places.push({ id: "p-" + uid(), enc: enc, updatedAt: new Date().toISOString() });
      save(); emit();
    },
    removePlace: function (id) {
      state.deleted = state.deleted || {};
      state.deleted[id] = new Date().toISOString();
      state.places = (state.places || []).filter(function (p) { return p.id !== id; });
      save(); emit();
    },

    // --- goals ---
    addGoal: function (g) {
      g.id = "g-" + uid(); g.entries = []; g.saved = 0; g.updatedAt = new Date().toISOString();
      state.goals.unshift(g);
      save(); emit();
      return g;
    },
    removeGoal: function (id) {
      state.deleted = state.deleted || {};
      state.deleted[id] = new Date().toISOString();
      state.goals = state.goals.filter(function (g) { return g.id !== id; });
      save(); emit();
    },
    addSaving: function (goalId, amount, who) {
      var g = state.goals.filter(function (x) { return x.id === goalId; })[0];
      if (!g) return null;
      var mine = myIds();
      var partnerId = Object.keys(state.members || {}).filter(function (k) { return mine.indexOf(k) < 0; })[0];
      g.entries = g.entries || [];
      g.entries.push({ id: uid(), uid: who === "me" ? myId() : (partnerId || "partner"), amount: amount, ts: Date.now() });
      sumGoal(g);
      save(); emit();
      return g;
    },
    getGoal: function (id) {
      return state.goals.filter(function (x) { return x.id === id; })[0] || null;
    },
    goalPct: function (g) {
      return Math.max(0, Math.min(100, Math.round((g.saved / g.target) * 100))) || 0;
    },

    // --- profile / theme ---
    setTheme: function (theme) {
      state.theme = theme;
      save(); emit();
    },
    setProfile: function (patch) {
      var next = {};
      Object.keys(patch || {}).forEach(function (k) {
        next[k] = patch[k];
      });
      Object.keys(next).forEach(function (k) { state.profile[k] = next[k]; });
      if ("name" in next) state.profile.nameCustom = true;
      if ("photo" in next) state.profile.photoCustom = true;
      save(); emit();
    },

    /* Isi awal nama + foto dari akun yang sedang login (dipanggil setelah
       login sukses). Hanya field milik sendiri; pasangan tidak disentuh. */
    applyAuthProfile: function (u) {
      if (!u || u.local === true || u.id === "local") return false;
      var nm = String(u.name || "").trim();
      var av = String(u.avatar || "").trim();
      var changed = false;
      if (nm && !state.profile.nameCustom && state.profile.name !== nm) { state.profile.name = nm; changed = true; }
      if (av && !state.profile.photoCustom && state.profile.photo !== av) { state.profile.photo = av; changed = true; }
      if (changed) { save(); emit(); }
      return changed;
    },

    accountLocked: accountLocked,

    /* Ganti seluruh state (dipakai saat tarik data dari pasangan / server). */
    replace: function (next) {
      if (!next || typeof next !== "object") return false;
      var base = defaultState();
      var merged = {};
      Object.keys(base).forEach(function (k) {
        merged[k] = next[k] === undefined ? base[k] : next[k];
      });
      if (merged.profile && typeof merged.profile === "object") {
        Object.keys(base.profile).forEach(function (k) {
          if (merged.profile[k] === undefined) merged.profile[k] = base.profile[k];
        });
      } else {
        merged.profile = base.profile;
      }
      if (!Array.isArray(merged.items)) merged.items = [];
      if (!Array.isArray(merged.goals)) merged.goals = [];
      if (!Array.isArray(merged.dates)) merged.dates = [];
      // Profil (nama/foto kamu & pasangan) + saklar notifikasi milik HP ini
      // tidak boleh ditimpa state dari HP lain.
      if (state && state.profile) {
        LOCAL_PROFILE_KEYS.forEach(function (k) {
          if (merged.profile && state.profile[k] !== undefined) merged.profile[k] = state.profile[k];
        });
      }
      merged.theme = state.theme;   // tema milik HP ini
      merged.members = next.members || {};
      merged.deleted = next.deleted || {};
      state = merged;
      refreshMembers(state);
      /* Jangan ganti savedAt: kalau dianggap "perubahan baru", dua HP akan
         saling kirim-terima tanpa henti. */
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
      emit();
      return true;
    }
  };
})();
