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
  var LOCAL_PROFILE_KEYS = ["name", "photo", "partner", "partnerPhoto", "notify"];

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
        partnerPhoto: ""
      },
      items: [],
      goals: [],
      dates: [],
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

  function save() {
    state.savedAt = new Date().toISOString();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }

  var listeners = [];
  function subscribe(fn) { listeners.push(fn); }
  function emit() { listeners.forEach(function (fn) { fn(state); }); }

  window.Store = {
    get: function () { return state; },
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
      save(); emit();
      return it;
    },
    removeItem: function (id) {
      state.items = state.items.filter(function (i) { return i.id !== id; });
      state.goals = state.goals.filter(function (g) { return g.itemId !== id; });
      save(); emit();
    },
    addNote: function (id, by, text) {
      var it = this.getItem(id);
      if (!it) return;
      it.notes.push({ by: by, text: text, at: "Baru saja" });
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
      state.dates = state.dates.filter(function (d) { return d.id !== id; });
      save(); emit();
    },

    // --- goals ---
    addSaving: function (goalId, amount, who) {
      var g = state.goals.filter(function (x) { return x.id === goalId; })[0];
      if (!g) return null;
      g.saved += amount;
      g.contributions[who] = (g.contributions[who] || 0) + amount;
      save(); emit();
      return g;
    },
    getGoal: function (id) {
      return state.goals.filter(function (x) { return x.id === id; })[0] || null;
    },
    goalPct: function (g) {
      return Math.max(0, Math.min(100, Math.round((g.saved / g.target) * 100)));
    },

    // --- profile / theme ---
    setTheme: function (theme) {
      state.theme = theme;
      save(); emit();
    },
    setProfile: function (patch) {
      var next = {};
      Object.keys(patch || {}).forEach(function (k) {
        // saat login Google, nama + foto kamu selalu ikut akun
        if ((k === "name" || k === "photo") && accountLocked()) return;
        next[k] = patch[k];
      });
      Object.keys(next).forEach(function (k) { state.profile[k] = next[k]; });
      save(); emit();
    },

    /* Samakan nama + foto dengan akun yang sedang login (dipanggil setelah
       login sukses). Hanya field milik sendiri; pasangan tidak disentuh. */
    applyAuthProfile: function (u) {
      if (!u || u.local === true || u.id === "local") return false;
      var nm = String(u.name || "").trim();
      var av = String(u.avatar || "").trim();
      var changed = false;
      if (nm && state.profile.name !== nm) { state.profile.name = nm; changed = true; }
      if (av && state.profile.photo !== av) { state.profile.photo = av; changed = true; }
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
      state = merged;
      /* Jangan ganti savedAt: kalau dianggap "perubahan baru", dua HP akan
         saling kirim-terima tanpa henti. */
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
      emit();
      return true;
    }
  };
})();
