/* ==========================================================================
   store.js — Withlis persistent state (localStorage, versioned)
   ========================================================================== */
(function () {
  "use strict";

  var KEY = "withlis.state.v1";

  function uid() {
    return Math.random().toString(36).slice(2, 10);
  }

  function defaultState() {
    return {
      v: 1,
      theme: "light",
      profile: {
        name: "Tania",
        partner: "Dinda",
        since: "2024-01-12",
        pairingCode: "DUA-849",
        notify: true
      },
      items: [
        {
          id: "cafe-lembang",
          title: "Hidden Gem Cafe Lembang",
          category: "kuliner",
          price: 185000,
          source: "tiktok",
          handle: "@bandungfoodies",
          image: "https://lh3.googleusercontent.com/aida/ALJJyrCdiEsTN8r9t8UPDu2iECVA5hQSqeHo6VE7wbepscuFw9zUisus7MF691lxbjHE6X12Njbn_PNefT-vhOqQNCDZ-5dQZWEZKqFgJd2TkJpmtOC9I2v9TnUPWuJv_OqimplFNpwOWWYLFiPymJXjxotHCgMBev6eafLaDGyOheGKo1cZUaeYnatuVsZ36Hfh4DvaRliPIjQJ1eIp3goBD1t5PGjiwe-uriVojZdB1BNqGes65W6KM74-uHmf",
          place: "Kopi Konon Lembang",
          address: "Jl. Maribaya No. 42, Lembang, Kab. Bandung Barat",
          mapsUrl: "https://www.google.com/maps/search/?api=1&query=Kopi+Konon+Lembang",
          status: "belum",        // belum | dibeli | surprise
          priority: "high",
          surprise: false,
          notes: [
            { by: "partner", text: "Sabtu pagi jam 9 yuk ke sini, sekalian cobain croissant almond-nya!", at: "Kemarin, 19:20" },
            { by: "me", text: "Gas! Aku pakai jaket cream biar senada sama tempatnya.", at: "Hari ini, 08:15" }
          ]
        },
        {
          id: "sony-zve10",
          title: "Sony ZV-E10 Vlogging Kit",
          category: "barang",
          price: 9500000,
          source: "shopee",
          handle: "Shopee Official",
          image: "https://lh3.googleusercontent.com/aida/ALJJyrAwzg53dBXVX5Pp5cUpbdmx_YD7XC1XqmUeT17bfHQypcRaaajlZ7lO_RNUsAm3ZrnK-lL_cXTuttnEX_amEWulD0glz2yCVIWEsD7WN42yZD0ypsHjfY2vGIoxwCqK7miHaGIWzez8lY9_j6M2myED1Fckzt3DHywB-XHWZziQeiucq6Rleoh1704ImMgWdwSXu4FeoudsIjHBpaSWlYqiCnH8JwPTKVTg3XQtqIoLZ6sa0sKVuzUZYBo",
          place: "",
          address: "",
          mapsUrl: "",
          status: "patungan",     // belum | dibeli | patungan | surprise
          priority: "normal",
          surprise: false,
          notes: []
        },
        {
          id: "kopi-tuku",
          title: "Kopi Tuku Weekend Box",
          category: "kuliner",
          price: 145000,
          source: "maps",
          handle: "Kopi Tuku",
          image: "https://lh3.googleusercontent.com/aida/ALJJyrAwzg53dBXVX5Pp5cUpbdmx_YD7XC1XqmUeT17bfHQypcRaaajlZ7lO_RNUsAm3ZrnK-lL_cXTuttnEX_amEWulD0glz2yCVIWEsD7WN42yZD0ypsHjfY2vGIoxwCqK7miHaGIWzez8lY9_j6M2myED1Fckzt3DHywB-XHWZziQeiucq6Rleoh1704ImMgWdwSXu4FeoudsIjHBpaSWlYqiCnH8JwPTKVTg3XQtqIoLZ6sa0sKVuzUZYBo",
          place: "Kopi Tuku",
          address: "Jl. Kebon Sirih No. 3, Jakarta",
          mapsUrl: "https://www.google.com/maps/search/?api=1&query=Kopi+Tuku",
          status: "belum",
          priority: "normal",
          surprise: false,
          notes: []
        },
        {
          id: "kintamani",
          title: "Kintamani Glamping Escape",
          category: "liburan",
          price: 3600000,
          source: "reels",
          handle: "@explore.bali",
          image: "",
          place: "Kintamani, Bali",
          address: "Kintamani, Bangli, Bali",
          mapsUrl: "https://www.google.com/maps/search/?api=1&query=Kintamani+Glamping",
          status: "patungan",
          priority: "high",
          surprise: false,
          notes: [{ by: "me", text: "Target Maret 2027, nabung 1.2jt per orang ya!", at: "3 hari lalu" }]
        },
        {
          id: "jellycat",
          title: "Jellycat Bashful Bunny",
          category: "kado",
          price: 520000,
          source: "shopee",
          handle: "Shopee Official",
          image: "https://lh3.googleusercontent.com/aida/ALJJyrCqZCdPU8RK2G3Vfoj4LfliqZL65LFPxcCCQEAaww_UU3NK6GOiRGBNhrt-8b4JAPppFU2823fccg-ZpapLPNDqNtOHsfm53L3EQWB5yGedgopktxlUOu3V6uBppxMc4UGXT9VcIK5pTeWVaLeoqDXJQAh9CA29CIcnH8JURDgLyOcrhVR1vV8MghOsEUvnW4eBG6E2CLRjOnlJx20ruloypsxC28IHFEK3HsoRhz9j-wqkXGFWz3F_R7DyfQc",
          place: "",
          address: "",
          mapsUrl: "",
          status: "surprise",
          priority: "normal",
          surprise: true,
          notes: []
        },
        {
          id: "pottery-kemang",
          title: "Pottery Studio Kemang",
          category: "liburan",
          price: 350000,
          source: "tiktok",
          handle: "@jakartadate",
          image: "https://lh3.googleusercontent.com/aida/ALJJyrCGketlu2kgL_yZVOhQokf4PKGR-OqCMWq45hzgrpy6M0AHzpt642h6nfnJ9a5pt2euFpTAQ_IUAmgQK9I52SvnsVQi4VC4gmea0sjyuL6FFUDeXrZDUPBvE5LPyAVrEYPJoIUBYMgRjGygnwZANKkdk5YpqwrXzThVC5ICWrrC6Tx4EWJnD7LJY0H_INkBQqdHMfA2SZOvd5T5Tb0LrCaL9R-R5IV5unNBsNKKz34h4HQ0XzF_yH87Dv23tSw",
          place: "Kemang, Jakarta Selatan",
          address: "Kemang, Jakarta Selatan",
          mapsUrl: "https://www.google.com/maps/search/?api=1&query=Pottery+Studio+Kemang",
          status: "belum",
          priority: "normal",
          surprise: false,
          notes: []
        }
      ],
      goals: [
        {
          id: "goal-kintamani",
          itemId: "kintamani",
          title: "Kintamani Glamping Escape",
          target: 3600000,
          deadline: "Maret 2027",
          saved: 2160000,
          contributions: { me: 1200000, partner: 960000 }
        },
        {
          id: "goal-sony",
          itemId: "sony-zve10",
          title: "Sony ZV-E10 Vlogging Kit",
          target: 9500000,
          deadline: "Juni 2027",
          saved: 4275000,
          contributions: { me: 2275000, partner: 2000000 }
        }
      ],
      dates: [
        { id: "d1", label: "Anniversary", month: "JAN", day: "12", days: 14, itemId: "sony-zve10" },
        { id: "d2", label: "Partner's Birthday", month: "FEB", day: "22", days: 0, itemId: "jellycat" }
      ],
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
    reset: function () { state = defaultState(); save(); emit(); },

    // --- items ---
    addItem: function (item) {
      item.id = item.id || uid();
      item.notes = item.notes || [];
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
      Object.keys(patch).forEach(function (k) { state.profile[k] = patch[k]; });
      save(); emit();
    }
  };
})();
