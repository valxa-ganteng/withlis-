/* ==========================================================================
   app.js — Withlis router + interactions + online sync hooks
   ========================================================================== */
(function () {
  "use strict";

  var appEl = document.getElementById("app");
  var modalRoot = document.getElementById("modal-root");

  /* ---------- routing ---------- */
  function parseHash() {
    var h = (location.hash || "#/home").replace(/^#\/?/, "");
    var parts = h.split("/").filter(Boolean);
    return { name: parts[0] || "home", param: parts[1] || "" };
  }

  function render() {
    var r = parseHash();
    var html = "";
    if (r.name === "home") html = Screens.home();
    else if (r.name === "item") html = Screens.itemDetail(r.param);
    else if (r.name === "patungan") html = Screens.patungan();
    else if (r.name === "kita") html = Screens.kita();
    else if (r.name === "tambah") html = Screens.tambah();
    else html = Screens.home();

    appEl.innerHTML = html;
    applyTheme();
    bindScreen(r);
    window.scrollTo(0, 0);
  }

  function applyTheme() {
    var t = Store.get().theme;
    document.documentElement.classList.toggle("dark", t === "dark");
    document.documentElement.classList.toggle("light", t !== "dark");
    var meta = document.getElementById("theme-color-meta");
    if (meta) meta.setAttribute("content", t === "dark" ? "#0E0E0D" : "#FEFCFB");
  }

  /* ---------- toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 1800);
  }
  window.toast = toast;

  /* ---------- actions ---------- */
  function bindScreen(r) {
    // category chips (home)
    var chips = document.querySelectorAll("#category-chips button");
    if (chips.length) {
      chips.forEach(function (chip) {
        chip.addEventListener("click", function () {
          var cat = chip.getAttribute("data-cat");
          chips.forEach(function (c) {
            var on = c === chip;
            c.setAttribute("aria-pressed", String(on));
            c.className = "shrink-0 px-4 py-2 rounded-full font-bold text-[12px] transition-colors " +
              (on ? "bg-primary ink-on-primary" : "surface ink border border-line");
          });
          document.querySelectorAll(".wish-card").forEach(function (card) {
            card.style.display = (cat === "all" || card.getAttribute("data-category") === cat) ? "" : "none";
          });
        });
      });
    }

    // invite button (header + empty state)
    ["btn-invite", "btn-invite-empty"].forEach(function (id) {
      var inv = document.getElementById(id);
      if (inv) inv.addEventListener("click", function () { openModal(Screens.inviteModal()); });
    });

    // add-item form
    if (r.name === "tambah") {
      var cats = document.querySelectorAll("#add-cats button");
      cats.forEach(function (b) {
        b.addEventListener("click", function () {
          cats.forEach(function (x) {
            x.className = "px-3 py-1 rounded-full font-bold text-[12px] " +
              (x === b ? "bg-secondary-container ink-on-secondary" : "surface-muted ink-muted border border-line");
          });
        });
      });
    }

    // delegation for data-action
    appEl.querySelectorAll("[data-action]").forEach(function (el) {
      el.addEventListener("click", function (e) {
        var act = el.getAttribute("data-action");
        handleAction(act, el, e, r);
      });
    });

    // note send
    var sendBtn = appEl.querySelector('[data-action="send-note"]');
    if (sendBtn && r.name === "item") {
      var input = document.getElementById("note-input");
      if (input) {
        input.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter") sendNote(r.param, input);
        });
      }
    }
  }

  function sendNote(itemId, input) {
    var text = (input.value || "").trim();
    if (!text) return;
    Store.addNote(itemId, "me", text);
    input.value = "";
    render();
    toast("Catatan tersimpan ✨");
  }

  function handleAction(act, el, e, r) {
    if (act === "theme") {
      Store.setTheme(Store.get().theme === "dark" ? "light" : "dark");
      render();
    } else if (act === "notify") {
      Store.setProfile({ notify: !Store.get().profile.notify });
      render();
    } else if (act === "reset") {
      Store.reset();
      try { localStorage.removeItem("withlis.codes.v1"); } catch (e) {}
      window.SyncCodes = [];
      render();
      toast("Semua data direset");
    } else if (act === "close-modal") {
      closeModal();
    } else if (act === "copy-code") {
      var code = Store.get().profile.pairingCode;
      if (navigator.clipboard) navigator.clipboard.writeText(code).catch(function () {});
      var lbl = document.getElementById("copy-code-label");
      if (lbl) { lbl.textContent = "Tersalin!"; setTimeout(function () { lbl.textContent = "Salin Kode"; }, 1800); }
      toast("Kode pairing disalin");
    } else if (act === "share-invite") {
      var url = location.href.split("#")[0] + "#/pair/" + Store.get().profile.pairingCode;
      if (navigator.share) {
        navigator.share({ title: "Withlis — Bucket List Berdua", text: "Gabung wishlist berdua yuk!", url: url }).catch(function () {});
      } else {
        if (navigator.clipboard) navigator.clipboard.writeText(url).catch(function () {});
        toast("Link undangan disalin");
      }
    } else if (act === "save-item") {
      saveNewItem();
    } else if (act === "send-note") {
      var inp = document.getElementById("note-input");
      if (inp) sendNote(r.param, inp);
    } else if (act === "add-saving") {
      openModal(Screens.savingModal(el.getAttribute("data-goal")));
    } else if (act === "surprise") {
      var it = Store.getItem(r.param);
      if (it) { Store.updateItem(it.id, { surprise: true, status: "surprise" }); render(); toast("Surprise Mode aktif 🤫"); }
    } else if (act === "bought") {
      var it2 = Store.getItem(r.param);
      if (it2) {
        var done = it2.status === "dibeli";
        Store.updateItem(it2.id, { status: done ? "belum" : "dibeli" });
        render();
        toast(done ? "Ditandai belum dibeli" : "Yeay, ditandai sudah dibeli 🎉");
      }
    } else if (act === "more") {
      toast("Menu lain segera hadir");
    } else if (act === "add-item") {
      openModal(Screens.addModal());
    } else if (act === "open-sync") {
      openModal(Screens.syncModal());
    } else if (act === "join-code") {
      var codeIn = (document.getElementById("sync-code").value || "").trim().toUpperCase();
      if (!codeIn) { toast("Isi kode pasangan dulu"); return; }
      Sync.pull(codeIn).then(function (remote) {
        if (remote && remote.savedAt) {
          remote.profile = remote.profile || {};
          remote.profile.pairingCode = codeIn;
          Sync.rememberCode(codeIn);
          Sync.saveStateRemote(remote);
          return;
        }
        // belum ada data di cloud untuk kode ini → jadikan kode ini dan kirim data kita
        var st = Store.get();
        st.profile.pairingCode = codeIn;
        Store.save();
        Sync.rememberCode(codeIn);
        Sync.push(st).then(function (ok) {
          closeModal(); render();
          toast(ok ? "Kode " + codeIn + " aktif — data terkirim ☁️" : "Gagal kirim — coba lagi");
        });
      });
    } else if (act === "use-code") {
      var c2 = el.getAttribute("data-code");
      Sync.pull(c2).then(function (remote) {
        if (!remote) { toast("Belum ada data untuk kode " + c2); return; }
        remote.profile = remote.profile || {};
        remote.profile.pairingCode = c2;
        Sync.saveStateRemote(remote);
      });
    } else if (act === "share-code") {
      var codeVal = Store.get().profile.pairingCode;
      var txt = "Gabung Withlis pakai kode: " + codeVal + " — buka app Withlis → tab Kita → Sync Online Berdua → tempel kode ini.";
      if (navigator.share) { navigator.share({ title: "Withlis", text: txt }).catch(function () {}); }
      else if (navigator.clipboard) { navigator.clipboard.writeText(txt).then(function () { toast("Kode disalin 📋"); }); }
      else { toast("Kode: " + codeVal); }
    } else if (act === "pull-invite") {
      var code = Store.get().profile.pairingCode;
      Sync.pull(code).then(function (remote) {
        if (!remote) { toast("Belum ada data di cloud untuk kode " + code); return; }
        Sync.saveStateRemote(remote);
      });
    } else if (act === "push-now") {
      Sync.push(Store.get()).then(function (ok) {
        toast(ok ? "Data terkirim ke cloud ☁️" : "Gagal kirim — cek konfigurasi sync");
      });
    } else if (act === "save-item-modal") {
      var t = (document.getElementById("m-title").value || "").trim();
      var pr = (document.getElementById("m-price").value || "0").replace(/[^\d]/g, "");
      var u = (document.getElementById("m-url").value || "").trim();
      if (!t) { toast("Judul masih kosong"); return; }
      var src = /tiktok/i.test(u) ? "tiktok" : /instagram/i.test(u) ? "instagram" : /shopee/i.test(u) ? "shopee" : /maps|goo\.gl/i.test(u) ? "maps" : "link";
      Store.addItem({ title: t, category: "kuliner", price: Number(pr) || 0, source: src, handle: "", image: "", place: "", address: "", mapsUrl: "", status: "belum", priority: "normal", surprise: false, notes: [] });
      closeModal();
      render();
      toast("Wishlist tersimpan 💾");
    }
  }

  function saveNewItem() {
    var title = (document.getElementById("add-title").value || "").trim();
    var priceRaw = (document.getElementById("add-price").value || "0").replace(/[^\d]/g, "");
    var url = (document.getElementById("add-url").value || "").trim();
    var activeCat = document.querySelector("#add-cats button.bg-secondary-container");
    var cat = activeCat ? activeCat.getAttribute("data-cat") : "kuliner";
    var surprise = document.getElementById("add-surprise").getAttribute("aria-checked") === "true";
    if (!title) { toast("Judul wishlist masih kosong"); return; }

    var source = "link";
    if (/tiktok/i.test(url)) source = "tiktok";
    else if (/instagram/i.test(url)) source = "instagram";
    else if (/shopee/i.test(url)) source = "shopee";
    else if (/maps|goo\.gl/i.test(url)) source = "maps";

    Store.addItem({
      title: title,
      category: cat,
      price: Number(priceRaw) || 0,
      source: source,
      handle: "",
      image: "",
      place: "",
      address: "",
      mapsUrl: "",
      status: surprise ? "surprise" : "belum",
      priority: "normal",
      surprise: surprise,
      notes: []
    });
    location.hash = "#/home";
    toast("Wishlist tersimpan 💾");
  }

  /* ---------- modal ---------- */
  function openModal(html) {
    modalRoot.innerHTML = html;
    document.body.style.overflow = "hidden";
    bindModal();
  }
  function closeModal() {
    modalRoot.innerHTML = "";
    document.body.style.overflow = "";
  }
  window.closeModal = closeModal;

  function bindModal() {
    modalRoot.querySelectorAll("[data-action]").forEach(function (el) {
      if (el.getAttribute("data-action") === "close-modal") {
        el.addEventListener("click", closeModal);
      }
    });
    var saver = modalRoot.querySelectorAll("[data-saver]");
    saver.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var amount = Number((document.getElementById("saving-amount").value || "0").replace(/[^\d]/g, ""));
        if (!amount) { toast("Isi nominal dulu ya"); return; }
        var who = btn.getAttribute("data-saver");
        var sec = btn.closest("section[data-goal]");
        var goalId = sec ? sec.getAttribute("data-goal") : null;
        if (!goalId) return;
        Store.addSaving(goalId, amount, who);
        closeModal();
        render();
        toast("Tabungan tercatat 🎉");
      });
    });

    // bind FAB add-item handlers
    modalRoot.querySelectorAll("[data-action=\"save-item-modal\"]").forEach(function (el) {
      el.addEventListener("click", function () { handleAction("save-item-modal", el, null, parseHash()); });
    });

    // bind all other modal actions (sync modal: join-code, use-code, push-now, pull-invite, share-code, etc.)
    modalRoot.querySelectorAll("[data-action]").forEach(function (el) {
      var a = el.getAttribute("data-action");
      if (a === "close-modal" || a === "save-item-modal" || el.hasAttribute("data-saver")) return;
      el.addEventListener("click", function () { handleAction(a, el, el.getAttribute("data-param"), parseHash()); });
    });
  }

  var currentGoal = null;

  /* ---------- boot ---------- */
  window.addEventListener("hashchange", render);
  window.addEventListener("beforeunload", function () {});

  applyTheme();
  render();
  if (window.Sync && Sync.init) Sync.init();

  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    });
  }
})();
