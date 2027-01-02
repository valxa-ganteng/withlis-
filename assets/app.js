/* ==========================================================================
   app.js — Withlis router + interactions + online sync hooks
   ========================================================================== */
(function () {
  "use strict";

  var appEl = document.getElementById("app");
  var modalRoot = document.getElementById("modal-root");
  var shownHtml = "";

  /* ---------- routing ---------- */
  function parseHash() {
    var h = (location.hash || "#/home").replace(/^#\/?/, "");
    var parts = h.split("/").filter(Boolean);
    return { name: parts[0] || "home", param: parts[1] || "" };
  }

  /* APK mewajibkan login (window.WithlisNative.loginRequired). Sampai user
     masuk, seluruh layar diganti halaman login Google — tab bar & tombol
     "lanjut tanpa akun" tidak muncul. */
  function loginRequired() {
    try { return !!(window.WithlisNative && WithlisNative.loginRequired && WithlisNative.loginRequired()); } catch (e) { return false; }
  }
  function needsLogin() {
    if (!loginRequired()) return false;
    var u = window.Auth && Auth.user ? Auth.user() : null;
    if (!u) return true;
    // mode lokal tidak dihitung login di APK
    return u.local === true || u.id === "local";
  }

  function render(opts) {
    var keepScroll = !!(opts && opts.keepScroll);
    var r = parseHash();
    var mustLogin = needsLogin();
    if (mustLogin && r.name !== "login") {
      try { history.replaceState(null, "", location.pathname + location.search + "#/login"); } catch (e) {}
      r = { name: "login", param: "" };
    } else if (!mustLogin && r.name === "login") {
      // sudah login (atau tidak wajib login) → jangan tertahan di #/login
      try { history.replaceState(null, "", location.pathname + location.search + "#/home"); } catch (e) {}
      r = { name: "home", param: "" };
    }
    var pairCode = "";
    if (!mustLogin && r.name === "pair") {
      pairCode = decodeURIComponent(r.param).toUpperCase();
      try { history.replaceState(null, "", location.pathname + location.search + "#/kita"); } catch (e) {}
      r = { name: "kita", param: "" };
    }
    var html = "";
    if (mustLogin) html = Screens.loginScreen ? Screens.loginScreen() : "";
    else if (r.name === "home") html = Screens.home();
    else if (r.name === "item") html = Screens.itemDetail(r.param);
    else if (r.name === "patungan") html = Screens.patungan();
    else if (r.name === "kita") html = Screens.kita();
    else if (r.name === "tambah") html = Screens.tambah();
    else html = Screens.home();

    /* Data masuk dari luar (pasangan, lokasi, baterai) tapi isi layar sama:
       jangan bangun ulang, supaya video & layar tidak tersendat. */
    if (opts && opts.fromOutside) {
      if (html === shownHtml) { applyTheme(); return; }
      /* YouTube tidak bisa dipindah tanpa dimuat ulang: tunggu selesai disentuh */
      var frame = document.activeElement;
      if (frame && frame.tagName === "IFRAME" && appEl.contains(frame)) {
        window.addEventListener("focus", refreshWhenIdle, { once: true });
        return;
      }
    }
    shownHtml = html;

    var y = window.scrollY, note = document.getElementById("note-input");
    var typed = note ? note.value : "", typing = note && document.activeElement === note;
    var videos = {};
    if (keepScroll) appEl.querySelectorAll("video").forEach(function (v) { videos[v.getAttribute("src")] = v; });
    appEl.innerHTML = html;
    /* pakai lagi elemen video yang lama: dipindah dalam satu giliran, jadi tetap jalan */
    appEl.querySelectorAll("video").forEach(function (v) {
      var src = v.getAttribute("src"), old = videos[src];
      if (old) { delete videos[src]; v.replaceWith(old); }
    });
    /* layar baru tidak boleh memakai sisa scroll layar sebelumnya — kadang
       WebView masih memaksa posisi lama sampai pengguna menyentuh layar. */
    if (!keepScroll) {
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
    applyTheme();
    bindScreen(r);
    Screens.slides(appEl);
    if (!keepScroll) window.scrollTo(0, 0);
    else {
      var screen = appEl.querySelector(".screen-enter");
      if (screen) screen.classList.remove("screen-enter");
      window.scrollTo(0, y);
      var again = document.getElementById("note-input");
      if (again) { again.value = typed; if (typing) again.focus({ preventScroll: true }); }
    }
    if (pairCode) openModal(Screens.syncModal(pairCode));
  }

  function applyTheme() {
    var t = Store.get().theme;
    document.documentElement.classList.toggle("dark", t === "dark");
    document.documentElement.classList.toggle("light", t !== "dark");
    var meta = document.getElementById("theme-color-meta");
    if (meta) meta.setAttribute("content", t === "dark" ? "#0E0E0D" : "#F7F3FA");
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
  /* Bingkai video mengikuti bentuk asli videonya: utuh, tidak terpotong. */
  function fitMedia() {
    appEl.querySelectorAll(".wish-card video, .detail-media video").forEach(function (v) {
      var box = v.parentNode;
      function set(w, h) { if (w && h) box.style.aspectRatio = String(Math.max(0.5, Math.min(1.8, w / h))); }
      function fromVideo() { set(v.videoWidth, v.videoHeight); }
      v.addEventListener("loadedmetadata", fromVideo);
      if (v.videoWidth) fromVideo();
      else if (v.getAttribute("poster")) {
        var img = new Image();
        img.onload = function () { if (!v.videoWidth) set(img.naturalWidth, img.naturalHeight); };
        img.src = v.getAttribute("poster");
      }
    });
  }

  function bindScreen(r) {
    fitMedia();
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
            var show = cat === "all" || card.getAttribute("data-category") === cat;
            card.style.display = show ? "" : "none";
            if (!show) card.querySelectorAll("video").forEach(function (v) { v.pause(); });
          });
          /* susun ulang yang tampil supaya dua kolomnya tetap seimbang */
          var cols = document.querySelectorAll(".wish-col");
          if (cols.length === 2) {
            var order = Store.get().items.map(function (i) { return i.id; });
            var all = Array.prototype.slice.call(document.querySelectorAll(".wish-card"));
            all.sort(function (a, b) { return order.indexOf(a.getAttribute("data-id")) - order.indexOf(b.getAttribute("data-id")); });
            var n = 0;
            all.forEach(function (c) { cols[c.style.display === "none" ? 0 : n++ % 2].appendChild(c); });
          }
          var empty = document.getElementById("empty-cat");
          if (empty) empty.hidden = Array.prototype.some.call(document.querySelectorAll(".wish-card"), function (c) { return c.style.display !== "none"; });
        });
      });
    }

    // invite button (dari pengaturan)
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
            x.className = "px-3.5 py-2 rounded-full font-bold text-[12px] transition-colors " +
              (x === b ? "bg-primary ink-on-primary" : "surface-muted ink-muted border border-line");
          });
        });
      });
      bindTambah();
    }

    var bgFile = document.getElementById("bg-file");
    if (bgFile) bgFile.addEventListener("change", function () {
      if (!bgFile.files[0]) return;
      Background.setPhoto(bgFile.files[0], function (ok) {
        if (ok) render({ keepScroll: true }); else toast("Foto tidak bisa dipakai");
      });
    });

    // delegation for data-action
    appEl.querySelectorAll("[data-action]").forEach(function (el) {
      el.addEventListener("click", function (e) {
        var act = el.getAttribute("data-action");
        handleAction(act, el, e, r);
      });
    });

    // note send
    var sendBtn = appEl.querySelector('[data-action="send-note"]');
    /* tombol kirim tidak boleh mencuri fokus (keyboard jangan nutup) */
    if (sendBtn) sendBtn.addEventListener("pointerdown", function (ev) { ev.preventDefault(); });
    if (sendBtn && r.name === "item") {
      var input = document.getElementById("note-input");
      if (input) {
        input.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter") sendNote(r.param, input);
        });
      }
    }
  }

  /* Perbarui daftar obrolan saja, tanpa menggambar ulang seluruh layar. */
  function refreshNotes(itemId) {
    var list = document.getElementById("notes-list");
    if (!list) return false;
    var tmp = document.createElement("div");
    tmp.innerHTML = Screens.itemDetail(itemId);
    var next = tmp.querySelector("#notes-list");
    if (!next) return false;
    list.innerHTML = next.innerHTML;
    return true;
  }

  function sendNote(itemId, input) {
    markLocalAction();
    var text = (input.value || "").trim();
    if (!text) return;
    Store.addNote(itemId, "me", text);
    input.value = "";
    /* Kolom ketik tidak diganti, jadi keyboard tetap terbuka. */
    refreshNotes(itemId);
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: "nearest" });
    if (window.Notify) Notify.local("Catatan terkirim", text.slice(0, 80), "#/home");
  }

  function latar(act, el) {
    var c = Peta.conf();
    if (act === "latar-wishlist") {
      var on = c.wishlist === 0;
      Peta.setConf("wishlist", on ? 1 : 0);
      WithlisNative.bgWishlist(on);
    } else {
      if (act === "latar-lokasi") Peta.setConf("latar", c.latar ? 0 : 1);
      else Peta.setConf("menit", Number(el.getAttribute("data-m")));
      Peta.sync();
    }
    render({ keepScroll: true });
  }

  function handleAction(act, el, e, r) {
    markLocalAction();
    if (act.indexOf("latar-") === 0) return latar(act, el);
    if (act === "theme") {
      Store.setTheme(Store.get().theme === "dark" ? "light" : "dark");
      render();
    } else if (act === "notify") {
      var on = !Store.get().profile.notify;
      Store.setProfile({ notify: on });
      if (on && window.Notify) {
        Notify.request(function (granted) {
          if (granted) {
            Notify.showViaSW("Withlis aktif", "Kabar dari pasangan akan muncul di layar HP kamu.", { tag: "withlis-welcome" });
            toast("Notifikasi diizinkan");
          } else {
            toast("Izin notifikasi belum diberikan");
          }
          render();
        });
      } else {
        render();
        toast("Notifikasi dimatikan");
      }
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
      // di APK alamatnya https://localhost, tidak bisa dibuka pasangan
      var appUrl = location.hostname === "localhost" ? "https://valxa-ganteng.github.io/withlis-/" : location.href.split("#")[0];
      var url = appUrl + "#/pair/" + Store.get().profile.pairingCode;
      if (navigator.share) {
        navigator.share({ title: "Withlis — Bucket List Berdua", text: "Gabung wishlist berdua yuk!", url: url }).catch(function () {});
      } else {
        if (navigator.clipboard) navigator.clipboard.writeText(url).catch(function () {});
        toast("Link undangan disalin");
      }
    } else if (act === "save-item") {
      if (el && el.getAttribute("data-busy") === "1") return;
      if (el) { el.setAttribute("data-busy", "1"); el.style.opacity = ".7"; }
      var saved = saveNewItem();
      if (saved && saved.duplicate) toast("Sudah ada di wishlist");
      if (!saved && el) { el.removeAttribute("data-busy"); el.style.opacity = ""; }
    } else if (act === "send-note") {
      var inp = document.getElementById("note-input");
      if (inp) sendNote(r.param, inp);
    } else if (act === "edit-profile") {
      openModal(Screens.profileModal());
    } else if (act === "save-profile") {
      var nm2 = (document.getElementById("pf-name").value || "").trim();
      if (!nm2) { toast("Nama masih kosong"); return; }
      if (nm2 !== Store.get().profile.name) Store.setProfile({ name: nm2 });
      closeModal();
      render();
      toast("Profil tersimpan");
    } else if (act === "clear-photo") {
      var pk = el.getAttribute("data-photo");
      var patch = {};
      patch[pk] = "";
      Store.setProfile(patch);
      openModal(Screens.profileModal());
      render();
    } else if (act === "open-invite") {
      openModal(Screens.inviteModal());
    } else if (act === "login-google") {
      if (!window.Auth || !Auth.signInGoogle) { toast("Login belum siap"); return; }
      if (el) { el.disabled = true; el.style.opacity = ".6"; }
      Auth.signInGoogle().then(function (res) {
        if (res && res.redirecting) toast("Mengarahkan ke Google…");
      }).catch(function (err) {
        var code = err && err.code;
        if (code === "cancelled" || code === "auth_cancelled") {
          if (el) { el.disabled = false; el.style.opacity = ""; }
          render();
          return;
        }
        if (code === "provider_disabled") {
          if (Auth.saveSettings) Auth.saveSettings({ googleDisabled: true, at: Date.now() });
          render();
          toast("Login Google belum aktif — pakai email OTP / mode lokal dulu ya");
        } else if (code === "no_config") {
          toast("Supabase belum dikonfigurasi");
        } else {
          toast((err && err.message) || "Login Google gagal — coba lagi");
        }
      });
    } else if (act === "otp-send") {
      var oe = (document.getElementById("otp-email") || {}).value || "";
      if (!window.Auth || !Auth.signInEmailOtp) { toast("Belum tersedia"); return; }
      toast("Mengirim kode…");
      Auth.signInEmailOtp(oe).then(function () {
        toast("Kode 6 angka sudah dikirim ke email");
        var c = document.getElementById("otp-code"); if (c) c.focus();
      }).catch(function (err) {
        var msg = (err && err.message) || "Gagal kirim kode";
        if (/not.*enabled|disabled|signup/i.test(msg)) msg = "Login email belum aktif di server";
        toast(msg);
      });
    } else if (act === "otp-verify") {
      var ve = (document.getElementById("otp-email") || {}).value || "";
      var vc = (document.getElementById("otp-code") || {}).value || "";
      Auth.verifyEmailOtp(ve, vc).then(function (s) {
        if (!s) throw new Error("Kode salah atau kedaluwarsa");
        render();
        toast("Berhasil masuk");
      }).catch(function (err) { toast((err && err.message) || "Verifikasi gagal"); });
    } else if (act === "login-local") {
      if (loginRequired()) { toast("Masuk dengan Google dulu ya"); return; }
      if (window.Auth && Auth.signInLocal) {
        Auth.signInLocal(Store.get().profile.name);
        render();
        toast("Mode lokal aktif — data tetap di HP ini");
      }
    } else if (act === "logout") {
      if (window.Auth) Auth.signOut();
      render();
      toast("Sudah keluar");
    } else if (act === "open-waitlist") {
      openModal(Screens.waitlistModal());
    } else if (act === "wl-join") {
      var wn = (document.getElementById("wl-name").value || "").trim();
      var we = (document.getElementById("wl-email").value || "").trim();
      if (!wn) { toast("Nama masih kosong"); return; }
      if (window.Auth) {
        Auth.joinWaitlist(wn, we).then(function (res) {
          closeModal();
          toast("Kode kamu: " + res.code + "");
        }).catch(function (e) { toast(e && e.message ? e.message : "Gagal daftar"); });
      }
    } else if (act === "wl-check") {
      var wc = (document.getElementById("wl-code").value || "").trim();
      if (!wc) { toast("Isi kode dulu"); return; }
      if (window.Auth) {
        Auth.checkCode(wc).then(function (res) {
          if (res.valid) { closeModal(); toast("Kode valid — selamat bergabung!"); }
          else if (res.reason === "format") toast("Format kode: WL-XX-XXX");
          else if (res.reason === "offline") toast("Tidak bisa cek kode — cek internet");
          else toast("Kode tidak ditemukan");
        });
      }
    } else if (act === "add-date") {
      openModal(Screens.dateModal());
    } else if (act === "save-date") {
      var dl = (document.getElementById("dt-label").value || "").trim();
      var dd = (document.getElementById("dt-date").value || "").trim();
      if (!dl) { toast("Nama momen masih kosong"); return; }
      if (!dd) { toast("Pilih tanggalnya dulu"); return; }
      var dt = new Date(dd + "T00:00:00");
      if (isNaN(dt.getTime())) { toast("Tanggal tidak valid"); return; }
      var MON = ["JAN", "FEB", "MAR", "APR", "MEI", "JUN", "JUL", "AGU", "SEP", "OKT", "NOV", "DES"];
      var today = new Date();
      today.setHours(0, 0, 0, 0);
      var diff = Math.round((dt.getTime() - today.getTime()) / 86400000);
      Store.addDate({
        label: dl,
        date: dd,
        day: String(dt.getDate()).padStart(2, "0"),
        month: MON[dt.getMonth()],
        days: diff > 0 ? diff : 0,
        itemId: ""
      });
      closeModal();
      render();
      toast("Tanggal spesial tersimpan");
    } else if (act === "del-date") {
      Store.removeDate(el.getAttribute("data-id"));
      render();
      toast("Tanggal dihapus");
    } else if (act === "add-saving") {
      openModal(Screens.savingModal(el.getAttribute("data-goal")));
    } else if (act === "bought") {
      var it2 = Store.getItem(r.param);
      if (it2) {
        var done = it2.status === "dibeli";
        Store.updateItem(it2.id, { status: done ? "belum" : "dibeli" });
        render({ keepScroll: true });
        toast(done ? "Tanda dibatalkan" : "Yeay, sudah ditandai");
      }
    } else if (act === "new-goal") {
      openModal(Screens.goalModal(el.getAttribute("data-id")));
    } else if (act === "save-goal") {
      var gt = (document.getElementById("gl-title").value || "").trim();
      var target = Number((document.getElementById("gl-target").value || "").replace(/[^\d]/g, ""));
      if (!gt || !target) { toast("Isi nama dan jumlah target"); return; }
      var dv = document.getElementById("gl-date").value;
      Store.addGoal({
        title: gt, target: target, itemId: el.getAttribute("data-id") || "",
        deadline: dv ? new Date(dv + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : ""
      });
      closeModal();
      if (location.hash === "#/patungan") render(); else location.hash = "#/patungan";
      toast("Target dibuat");
    } else if (act === "del-goal") {
      if (el.getAttribute("data-sure") !== "1") {
        el.setAttribute("data-sure", "1");
        el.textContent = "Ketuk sekali lagi untuk hapus";
        return;
      }
      Store.removeGoal(el.getAttribute("data-id"));
      render();
    } else if (act === "set-bg") {
      Background.set(el.getAttribute("data-bg"));
      render({ keepScroll: true });
    } else if (act === "weather") {
      Background.setFollow(!Background.follow());
      render({ keepScroll: true });
    } else if (act === "bg-battery") {
      try { WithlisNative.requestBatteryExempt(); } catch (e) {}
    } else if (act === "notif-popup") {
      WithlisNative.askPerm("popup");
    } else if (act === "bg-autostart") {
      try { WithlisNative.openAutostart(); } catch (e) {}
    } else if (act === "gif-open") {
      openGifBox();
    } else if (act === "edit-item") {
      openModal(Screens.editModal(el.getAttribute("data-id")));
    } else if (act === "toggle-bought") {
      var tb = Store.getItem(el.getAttribute("data-id"));
      if (tb) {
        Store.updateItem(tb.id, { status: tb.status === "dibeli" ? "belum" : "dibeli" });
        render({ keepScroll: true });
      }
    } else if (act === "save-edit") {
      var title = (document.getElementById("ed-title").value || "").trim();
      if (!title) { toast("Judul masih kosong"); return; }
      var item = Store.getItem(el.getAttribute("data-id"));
      if (!item) return;
      var loc = (document.getElementById("ed-location").value || "").trim();
      var patch = {
        title: title,
        desc: (document.getElementById("ed-desc").value || "").trim(),
        category: document.getElementById("ed-cat").value
      };
      if (loc !== (item.locationName || item.location_name || (item.source === "maps" ? item.place || "" : ""))) {
        patch.locationName = loc;
        patch.location_name = "";
        patch.maps_url = "";
        patch.mapsUrl = loc ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(loc)
          : (item.source === "maps" ? item.url : "");
        if (item.source === "maps") { patch.place = ""; patch.address = ""; }
      }
      Store.updateItem(item.id, patch);
      closeModal();
      render({ keepScroll: true });
      toast("Perubahan tersimpan");
    } else if (act === "delete-item") {
      // ketuk dua kali (confirm() tidak selalu jalan di WebView)
      if (el.getAttribute("data-sure") !== "1") {
        el.setAttribute("data-sure", "1");
        el.textContent = "Ketuk sekali lagi untuk hapus";
        return;
      }
      Store.removeItem(el.getAttribute("data-id"));
      closeModal();
      if ((location.hash || "#/home") === "#/home") render(); else location.hash = "#/home";
      toast("Wishlist dihapus");
    } else if (act === "add-item") {
      openModal(Screens.addModal());
    } else if (act === "open-sync") {
      openModal(Screens.syncModal());
    } else if (act === "join-code") {
      var codeIn = (document.getElementById("sync-code").value || "").trim().toUpperCase();
      if (!codeIn) { toast("Isi kode pasangan dulu"); return; }
      if (el.getAttribute("data-busy") === "1") return;
      el.setAttribute("data-busy", "1");
      toast("Menyambungkan…");
      Sync.join(codeIn).then(function (res) {
        closeModal(); render();
        if (!res.sent) toast("Gagal kirim — tekan Kirim Data lagi");
        else toast(res.found ? "Tersambung ke " + codeIn + "" : "Kode " + codeIn + " masih kosong — cek lagi");
      }).catch(function () {
        el.removeAttribute("data-busy");
        toast("Gagal tersambung — cek internet");
      });
    } else if (act === "use-code") {
      var c2 = el.getAttribute("data-code");
      Sync.pull(c2).then(function (remote) {
        if (!remote) { toast("Belum ada data untuk kode " + c2); return; }
        remote.profile = remote.profile || {};
        remote.profile.pairingCode = c2;
        Sync.saveStateRemote(remote);
        closeModal(); render();
        toast("Pakai kode " + c2 + "");
      });
    } else if (act === "share-code") {
      var codeVal = Store.get().profile.pairingCode;
      var txt = "Gabung Withlis pakai kode: " + codeVal + " — buka app Withlis → tab Kita → Sync Online Berdua → tempel kode ini.";
      if (navigator.share) { navigator.share({ title: "Withlis", text: txt }).catch(function () {}); }
      else if (navigator.clipboard) { navigator.clipboard.writeText(txt).then(function () { toast("Kode disalin"); }); }
      else { toast("Kode: " + codeVal); }
    } else if (act === "pull-invite") {
      var code = Store.get().profile.pairingCode;
      Sync.pull(code).then(function (remote) {
        if (!remote) { toast("Belum ada data di cloud untuk kode " + code); return; }
        Sync.saveStateRemote(remote);
        closeModal(); render();
        toast("Data terbaru diambil");
      });
    } else if (act === "push-now") {
      Sync.now().then(function (ok) {
        closeModal(); render();
        toast(ok ? "Sudah sinkron" : "Belum berhasil — cek internet");
      });
    } else if (act === "copy-link") {
      var lk = el.getAttribute("data-url") || "";
      if (navigator.clipboard) navigator.clipboard.writeText(lk).catch(function () {});
      toast("Link disalin");
    } else if (act === "save-item-modal") {
      var t = (document.getElementById("m-title").value || "").trim();
      var u = (document.getElementById("m-url").value || "").trim();
      if (!t) { toast("Judul masih kosong"); return; }
      var src = /tiktok/i.test(u) ? "tiktok" : /instagram/i.test(u) ? "instagram" : /shopee/i.test(u) ? "shopee" : /maps|goo\.gl/i.test(u) ? "maps" : "link";
      Store.addItem({ title: t, category: "kuliner", source: src, handle: "", image: "", place: "", address: "", mapsUrl: "", status: "belum", priority: "normal", notes: [] });
      closeModal();
      render();
      toast("Wishlist tersimpan");
    }
  }

  var _linkMeta = null;   // hasil LinkParser.resolve terakhir di layar tambah
  var _linkResolveSeq = 0;

  function linkPreviewHtml(p, status) {
    if (!p) return "";
    var badge = brandSvg ? brandSvg(p.source, 14) : "";
    var title = p.title || (p.source === "maps" ? p.title : "") || "Link " + p.platform;
    if (status === "loading") {
      return '<div class="flex items-center gap-3">' + badge +
        '<span class="text-[13px] ink-muted">Membaca link ' + p.platform + '…</span></div>';
    }
    var video = p.videoUrl || "";
    var yt = p.youtubeEmbed || "";
    var hasVideo = !!(video || yt);
    var loc = p.locationName || p.location_name || "";
    var maps = p.mapsUrl || "";
    var thumb = p.thumb || p.poster || "";
    var media = "";
    if (video) {
      media = '<div class="relative w-full rounded-xl overflow-hidden bg-black" style="aspect-ratio:9/16;max-height:260px">' +
        '<video src="' + esc(video) + '"' + (thumb ? ' poster="' + esc(thumb) + '"' : "") +
        ' controls playsinline webkit-playsinline preload="metadata" class="absolute inset-0 w-full h-full object-contain"></video></div>';
    } else if (yt) {
      media = '<div class="relative w-full rounded-xl overflow-hidden bg-black" style="aspect-ratio:16/9">' +
        '<iframe src="' + esc(yt) + '" title="' + esc(title) + '" class="absolute inset-0 w-full h-full" style="border:0" frameborder="0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>';
    } else if (thumb) {
      media = '<div class="w-16 h-16 rounded-xl overflow-hidden bg-muted shrink-0"><img src="' + esc(thumb) + '" alt="" class="w-full h-full object-cover" onerror="this.style.opacity=0"></div>';
    }
    var head = '<div class="flex items-start gap-3">' +
      (video || yt ? "" : (thumb
        ? media
        : '<div class="w-16 h-16 rounded-xl bg-muted shrink-0 flex items-center justify-center ink-muted">' + badge + "</div>")) +
      '<div class="flex flex-col gap-1 min-w-0 flex-1">' +
      '<span class="inline-flex items-center gap-1 font-bold text-[11px] uppercase tracking-wider ink-primary">' + badge + esc(p.platform || "Link") +
      (p.kind === "video" ? " · Video" : p.kind === "reel" ? " · Reel" : p.kind === "photo" ? " · Foto" : "") + "</span>" +
      '<span class="font-title font-bold text-[14px] ink leading-snug line-clamp-2">' + esc(title) + "</span>" +
      (p.desc ? '<span class="text-[12px] ink-muted line-clamp-2">' + esc(p.desc) + "</span>" : "") +
      (hasVideo
        ? '<span class="text-[11px] ink-success font-bold inline-flex items-center gap-1">' + ms("play_circle", "text-[13px]", true) + "Video bersih siap diputar</span>"
        : ((p.source === "instagram" || p.reason === "ig_login_required")
          ? '<span class="text-[11px] ink-muted inline-flex items-start gap-1">' + ms("info", "text-[13px] shrink-0", false) + "<span>Instagram membatasi akses tanpa login. Judul &amp; caption sudah bisa kamu isi manual — atau tempel link TikTok/YouTube biar otomatis.</span></span>"
          : ((p.source === "tiktok")
            ? '<span class="text-[11px] ink-muted inline-flex items-center gap-1">' + ms("info", "text-[13px]", false) + "Video belum bisa diambil otomatis — isi judul &amp; caption manual ya</span>"
            : ""))) +
      "</div></div>";

    var foot = "";
    if (loc || maps) {
      foot += '<div class="flex items-center gap-2 flex-wrap">' +
        (loc ? '<span class="inline-flex items-center gap-1 bg-tertiary-container ink-on-tertiary px-2.5 py-1 rounded-full font-bold text-[11px]">' + ms("location_on", "text-[13px]", true) + '<span class="truncate max-w-[200px]">' + esc(loc) + "</span></span>" : "") +
        (maps ? '<a href="' + esc(maps) + '" target="_blank" rel="noopener" data-maps="1" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-primary ink-on-primary font-bold text-[11px]">' + (brandSvg ? brandSvg("maps", 12) : "") + "<span>Buka di Google Maps</span></a>" : "") +
        "</div>";
    }
    return media + head + foot;
  }

  function setPreview(p, status) {
    var box = document.getElementById("link-preview");
    if (!box) return;
    if (!p) { box.className = "hidden surface card-paper p-3 flex-col gap-3"; box.innerHTML = ""; return; }
    box.className = "surface card-paper p-3 flex flex-col gap-3";
    box.innerHTML = linkPreviewHtml(p, status);
  }

  function applyResolved(p) {
    _linkMeta = p;
    var t = document.getElementById("add-title");
    var d = document.getElementById("add-desc");
    var l = document.getElementById("add-location");
    if (t && !t.value.trim() && p.title) t.value = p.title;
    if (d && !d.value.trim() && (p.desc || p.caption)) d.value = p.desc || p.caption;
    if (l && !l.value.trim() && (p.locationName || p.location_name)) l.value = p.locationName || p.location_name;
    if (p.thumb || p.videoUrl || p.youtubeEmbed) setPreview(p, "ok");
  }

  function mapPlatform(p) {
    var s = String(p || "").toLowerCase();
    if (s === "tiktok") return "tiktok";
    if (s === "instagram") return "instagram";
    if (s === "youtube") return "youtube";
    if (s === "maps") return "maps";
    return "link";
  }

  /**
   * Ambil media + lokasi dari backend extractor (WithlisMedia).
   * Selalu fallback ke parser lokal; tidak pernah menggagalkan form.
   */
  function fetchMediaFor(rawUrl) {
    if (!window.WithlisMedia) return Promise.resolve(null);
    return WithlisMedia.fetch(rawUrl).then(function (res) {
      return (res && res.ok) ? res : null;
    }).catch(function () { return null; });
  }

  function parseLinkField(raw, opts) {
    opts = opts || {};
    var p = window.LinkParser ? LinkParser.parse(raw) : null;
    if (!p) return;
    var seq = ++_linkResolveSeq;
    setPreview(p, "loading");
    var doneFired = false;
    var done = function () {
      if (doneFired) return;
      doneFired = true;
      if (typeof opts.onDone === "function") { try { opts.onDone(_linkMeta); } catch (e) {} }
    };
    // auto-pick category
    var cats = document.querySelectorAll("#add-cats button");
    if (p.source === "maps") {
      cats.forEach(function (b) { if (b.getAttribute("data-cat") === "liburan") b.click(); });
    } else if (p.source === "shopee") {
      cats.forEach(function (b) { if (b.getAttribute("data-cat") === "barang") b.click(); });
    }

    // 1) Backend extractor + ekstraktor publik (tikwm/IG) — paralel dengan parser lokal
    var mediaJob = fetchMediaFor(raw);

    // 2) Parser lokal (judul/caption/thumbnail)
    var localJob;
    if (p.source === "link" || p.kind === "short") {
      localJob = LinkParser.resolve(p.url).then(function (q) {
        return (q && q.kind !== "short") ? q : p;
      }).catch(function () { return p; });
    } else {
      localJob = LinkParser.enrich(p).then(function (q) { return q || p; }).catch(function () { return p; });
    }

    localJob.then(function (q) {
      if (seq !== _linkResolveSeq) return;
      // Jangan timpa hasil extractor yang sudah lebih kaya
      if (_linkMeta && (_linkMeta.videoUrl || _linkMeta.youtubeEmbed)) return;
      var merged = {
        source: q.source || p.source,
        platform: q.platform || p.platform,
        kind: q.kind || p.kind,
        title: q.title || "",
        desc: q.desc || "",
        thumb: q.thumb || "",
        handle: q.handle || "",
        embed: q.embed || "",
        mapsUrl: q.mapsUrl || "",
        url: q.url || raw
      };
      // kalau sudah ada lokasi dari extractor, pertahankan
      if (_linkMeta && _linkMeta.locationName) {
        merged.locationName = _linkMeta.locationName;
        merged.mapsUrl = _linkMeta.mapsUrl || merged.mapsUrl;
      }
      _linkMeta = merged;
      setPreview(merged, "ok");
      applyResolved(merged);
    });

    // Hasil extractor menimpa kalau lebih kaya (video bersih + lokasi)
    mediaJob.then(function (res) {
      if (seq !== _linkResolveSeq) return;
      if (!res || !res.ok) { done(); return; }
      var cur = _linkMeta || {};
      var merged = {
        source: res.platform ? mapPlatform(res.platform) : (cur.source || p.source),
        platform: res.platform || cur.platform,
        kind: res.kind || cur.kind,
        // caption extractor lebih bernilai daripada judul oEmbed generik
        // ("... on TikTok") → pakai caption kalau judul ini cuma templat
        title: (res.caption ? titleFromCaption(res.caption) : "") || res.title || cur.title || "",
        desc: res.caption || cur.desc || "",
        thumb: res.poster || cur.thumb || "",
        handle: res.author || cur.handle || "",
        embed: cur.embed || "",
        videoUrl: res.videoUrl || cur.videoUrl || "",
        images: res.images || [],
        youtubeEmbed: res.youtubeEmbed || "",
        youtubeId: res.youtubeId || "",
        locationName: res.locationName || cur.locationName || "",
        mapsUrl: res.mapsUrl || cur.mapsUrl || "",
        reason: res.reason || "",
        url: res.url || raw
      };
      _linkMeta = merged;
      setPreview(merged, "ok");
      applyResolved(merged);
      // judul generik oEmbed ("... on TikTok") diganti judul dari caption
      if (res.caption) {
        var tj = document.getElementById("add-title");
        var generic = /\bon TikTok\b$/i.test(tj ? tj.value : "");
        if (tj && generic) tj.value = merged.title || tj.value;
      }
      if (res.locationName) toast("Lokasi terdeteksi " + res.locationName);
      done();
    });
    mediaJob.catch(function () { done(); });
    // jaring pengaman: kalau extractor lambat (>9 dtk), simpan dengan data yang ada
    if (opts.autoSave) setTimeout(done, 9000);
  }

  function bindTambah() {
    var urlIn = document.getElementById("add-url");
    if (!urlIn) return;
    var tmr = null;
    urlIn.addEventListener("input", function () {
      clearTimeout(tmr);
      var v = urlIn.value.trim();
      if (!v) { _linkMeta = null; setPreview(null); return; }
      tmr = setTimeout(function () { if (/^https?:\/\//i.test(v)) parseLinkField(v); }, 700);
    });
    urlIn.addEventListener("blur", function () {
      var v = urlIn.value.trim();
      if (v && /^https?:\/\//i.test(v) && !_linkMeta) parseLinkField(v);
    });

    var pasteBtn = document.getElementById("btn-paste-link");
    if (pasteBtn) pasteBtn.addEventListener("click", function () {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (txt) {
          var u = LinkParser.cleanUrl(txt || "");
          if (!u) { toast("Clipboard kosong"); return; }
          urlIn.value = u;
          parseLinkField(u);
          toast("Link ditempel");
        }).catch(function () { toast("Standarkan izin clipboard / tempel manual ya"); urlIn.focus(); });
      } else { urlIn.focus(); toast("Tempel link di kolom atas"); }
    });

    var shareBtn = document.getElementById("btn-share-link");
    if (shareBtn) shareBtn.addEventListener("click", function () {
      if (navigator.share) {
        navigator.share({ title: "Withlis", text: "Link buat wishlist kita", url: urlIn.value || location.href }).catch(function () {});
      } else {
        urlIn.focus();
        toast("Pakai tombol Bagikan dari TikTok/IG lalu pilih Withlis");
      }
    });
  }

  /* Judul otomatis dari caption: ambil kalimat/kata pertama yang masuk akal. */
  function titleFromCaption(caption) {
    var t = String(caption || "");
    t = t.replace(/https?:\/\/\S+/gi, " ");
    t = t.replace(/[\p{So}\p{Sk}\p{Cf}\uFE0F\u200D]/gu, " ");
    // hashtag dibuang dari judul (tetap ada di caption/desc)
    t = t.replace(/#[\p{L}\p{N}_]+/gu, " ");
    t = t.replace(/@[\p{L}\p{N}_.]+/gu, " ");
    t = t.replace(/\s+/g, " ").trim();
    if (!t) return "";
    var first = t.split(/(?<=[.!?])\s+/)[0] || t;
    var words = first.split(/\s+/).filter(Boolean);
    if (words.length > 10) words = words.slice(0, 10);
    var out = words.join(" ").replace(/^[\-–—:;,]+/, "").replace(/[\-–—:;,]+$/, "").trim();
    if (out.length > 70) out = out.slice(0, 67).trim() + "…";
    return out;
  }

  function resetAddForm() {
    ["add-url", "add-title", "add-desc", "add-location"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = "";
    });
    _linkMeta = null;
    _linkResolveSeq++;
    setPreview(null);
  }

  function goHome() {
    closeModal();
    if ((location.hash || "") === "#/home") {
      render();
    } else {
      location.hash = "#/home";
    }
  }

  /* Cari item wishlist dengan URL yang sama (abaikan garis miring akhir). */
  function findDuplicate(url) {
    if (!url) return null;
    var norm = function (u) { return String(u || "").trim().replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase(); };
    var target = norm(url);
    if (!target) return null;
    var items = Store.get().items || [];
    for (var i = 0; i < items.length; i++) {
      if (norm(items[i].url) === target) return items[i];
    }
    return null;
  }

  function saveNewItem() {
    markLocalAction();
    var title = (document.getElementById("add-title").value || "").trim();
    var url = (document.getElementById("add-url").value || "").trim();
    var desc = (document.getElementById("add-desc").value || "").trim();
    var locEl = document.getElementById("add-location");
    var locManual = locEl ? (locEl.value || "").trim() : "";
    // kalau user tidak mengubah field lokasi, pakai hasil deteksi terbaru
    if (locManual && _linkMeta && locManual === (_linkMeta.locationName || "")) locManual = "";
    var activeCat = document.querySelector("#add-cats button.bg-primary, #add-cats button.bg-secondary-container");
    var cat = activeCat ? activeCat.getAttribute("data-cat") : "kuliner";

    if (!url && _linkMeta && _linkMeta.url) url = _linkMeta.url;

    var p = null;
    if (url) p = (window.LinkParser ? LinkParser.parse(url) : null);
    var meta = _linkMeta && (!p || _linkMeta.source === p.source) ? _linkMeta : p;

    if (!title && meta && meta.title) title = meta.title;
    if (!title) title = titleFromCaption(desc || (meta && (meta.desc || meta.caption)) || "");
    if (!title) { toast("Judul wishlist masih kosong"); return null; }
    if (!desc && meta && meta.desc) desc = meta.desc;

    var source = (meta && meta.source) || "link";
    if (!meta && url) {
      if (/tiktok/i.test(url)) source = "tiktok";
      else if (/instagram/i.test(url)) source = "instagram";
      else if (/shopee/i.test(url)) source = "shopee";
      else if (/maps|goo\.gl|g\.co/i.test(url)) source = "maps";
    }

    // Lokasi: input manual menang; kalau kosong pakai hasil deteksi caption.
    var locName = locManual || (meta && (meta.locationName || meta.location_name)) || "";
    var mapsUrl = "";
    if (source === "maps") {
      mapsUrl = (meta && (meta.mapsUrl || meta.url)) || url || "";
    } else if (locName) {
      mapsUrl = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(locName);
    }

    // cegah dobel: link yang sama sudah pernah di-wishlist
    var dup = findDuplicate(url);
    if (dup) {
      resetAddForm();
      goHome();
      toast("Sudah ada di wishlist");
      return { duplicate: true, title: dup.title, item: dup };
    }

    var foto = source === "tiktok" && !!meta && (meta.kind === "photo" || !!(meta.images && meta.images.length));
    var added = Store.addItem({
      title: title,
      category: cat,
      source: source,
      handle: (meta && meta.handle) || "",
      image: (meta && meta.thumb) || "",
      thumb: (meta && meta.thumb) || "",
      images: source !== "tiktok" && meta && meta.images || [],
      place: source === "maps" ? ((meta && meta.title) || title) : "",
      address: source === "maps" ? ((meta && meta.desc) || "") : "",
      mapsUrl: mapsUrl,
      locationName: locName,
      videoUrl: !foto && meta && (meta.videoUrl || meta.video_url) || "",
      youtubeEmbed: (meta && (meta.youtubeEmbed || meta.youtube_embed)) || "",
      youtubeId: (meta && (meta.youtubeId || meta.youtube_id)) || "",
      url: (meta && meta.url) || url,
      embed: (meta && meta.embed) || "",
      desc: desc,
      kind: foto ? "photo" : (meta && meta.kind) || "link",
      status: "belum",
      priority: "normal",
      notes: []
    });
    resetAddForm();
    goHome();
    toast("Wishlist tersimpan");
    if (window.Notify) Notify.local("Wishlist baru tersimpan", title.slice(0, 80), "#/home");
    return added;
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
  /* Modal bisa hilang lewat render ulang (mis. hash berubah / data tersinkron)
     tanpa lewat closeModal(). Tanpa ini overflow:hidden nyangkut di body dan
     halaman berhenti bisa digeser. */
  if (window.MutationObserver && modalRoot) {
    new MutationObserver(function () {
      if (!modalRoot.children.length && document.body.style.overflow === "hidden") {
        document.body.style.overflow = "";
      }
    }).observe(modalRoot, { childList: true });
  }
  window.closeModal = closeModal;
  window.render = render;

  /* ---------- photo picker (foto / GIF) ---------- */
  /* Foto profil ikut data bersama yang dibatasi server 64 KB (dua orang + semua isi),
     jadi data URL tiap foto harus kecil. */
  var PHOTO_MAX = 12000;

  function shrinkPhoto(src, cb) {
    var img = new Image();
    img.onerror = function () { cb(""); };
    img.onload = function () {
      var side = Math.min(img.width, img.height), out = "";
      var c = document.createElement("canvas"), g = c.getContext("2d");
      [[256, 0.82], [256, 0.6], [192, 0.7], [160, 0.65], [128, 0.6], [96, 0.5]].some(function (t) {
        c.width = c.height = t[0];
        g.fillStyle = "#fff"; // bagian transparan jangan jadi hitam
        g.fillRect(0, 0, t[0], t[0]);
        g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, t[0], t[0]);
        out = c.toDataURL("image/jpeg", t[1]);
        return out.length <= PHOTO_MAX;
      });
      cb(out);
    };
    img.src = src;
  }

  function readPhoto(file, cb) {
    if (!file) return;
    var isGif = /gif/i.test(file.type || "") || /\.gif$/i.test(file.name || "");
    var fr = new FileReader();
    fr.onerror = function () { toast("Gagal membaca file"); };
    fr.onload = function () {
      var url = String(fr.result);
      if (isGif && url.length <= PHOTO_MAX) { cb(url); return; } // GIF kecil tetap bergerak
      shrinkPhoto(url, function (small) {
        if (!small) { toast("Gagal membaca file"); return; }
        cb(small, isGif ? "GIF kebesaran, jadi foto diam. Mau gerak? Pilih GIF" : "");
      });
    };
    fr.readAsDataURL(file);
  }

  /* Foto lama yang kebesaran bikin sinkron selalu ditolak: kecilkan sekali. */
  function fixBigPhoto() {
    var old = (Store.get().profile || {}).photo || "";
    if (old.indexOf("data:") !== 0 || old.length <= PHOTO_MAX) return;
    shrinkPhoto(old, function (small) {
      if (!small || Store.get().profile.photo !== old) return;
      Store.setProfile({ photo: small });
      refreshWhenIdle();
    });
  }

  function setPhoto(url, note) {
    var typed = (document.getElementById("pf-name") || {}).value;
    Store.setProfile({ photo: url });
    render({ keepScroll: true });
    openModal(Screens.profileModal());
    if (typed) document.getElementById("pf-name").value = typed;
    toast(note || "Foto profil tersimpan");
  }

  function bindPhotoInputs() {
    modalRoot.querySelectorAll("input[type=file][data-photo]").forEach(function (inp) {
      inp.addEventListener("change", function () {
        readPhoto(inp.files && inp.files[0], setPhoto);
      });
    });
  }

  /* ---------- pencarian GIF (GIPHY) ---------- */
  function giphyKey() {
    try { return window.WITHLIS_GIPHY_KEY || localStorage.getItem("withlis.giphy.v1") || ""; } catch (e) { return ""; }
  }
  /* GIF bawaan (Noto Animated Emoji), jalan tanpa daftar apa pun. */
  var GIFS = ("1f970 1f60d 1f618 1f617 1f61a 263a_fe0f 1f917 1f979 1f97a 1f602 1f923 1f61c 1f92a 1f60e 1f973 1f929 " +
    "1f607 1f634 1f60b 1f924 1f62d 1f621 1f644 1f92d 1f495 1f496 1f497 1f493 1f49e 1f498 1f49d 1f49c " +
    "2764_fe0f 1f48b 1f339 1f338 1f525 2728 1f389 1f381 1f436 1f431 1f98a 1f43b 1f438 1f984 1f425 1f98b").split(" ");
  function openGifBox() {
    var box = document.getElementById("gif-box");
    if (!box) return;
    box.hidden = false;
    box.innerHTML = '<div class="grid grid-cols-4 gap-2 overflow-y-auto" style="max-height:220px" id="gif-own"></div>' +
      '<span class="text-[10px] ink-muted text-right">Noto Animated Emoji, CC BY 4.0</span><div id="gif-web" class="flex flex-col gap-2"></div>';
    var grid = document.getElementById("gif-own");
    GIFS.forEach(function (code) {
      var url = "https://fonts.gstatic.com/s/e/notoemoji/latest/" + code + "/512.gif";
      var b = document.createElement("button");
      b.type = "button";
      b.className = "rounded-xl bg-muted p-1";
      var img = document.createElement("img");
      img.src = url; img.alt = "GIF"; img.loading = "lazy"; img.className = "w-full";
      img.onerror = function () { b.remove(); };
      b.appendChild(img);
      b.addEventListener("click", function () { setPhoto(url); });
      grid.appendChild(b);
    });
    if (giphyKey()) openGiphy(document.getElementById("gif-web"));
  }

  function openGiphy(box) {
    box.innerHTML = '<input id="gif-q" type="search" placeholder="Cari GIF: kucing, peluk, love…" class="ifield text-[13px]">' +
      '<div id="gif-grid" class="grid grid-cols-3 gap-2 overflow-y-auto" style="max-height:240px"></div>' +
      '<span class="text-[10px] ink-muted text-right">Powered by GIPHY</span>';
    var timer = null, seq = 0;
    var input = document.getElementById("gif-q");
    var grid = document.getElementById("gif-grid");
    function note(t) { grid.innerHTML = '<p class="col-span-3 text-[12px] ink-muted text-center py-4"></p>'; grid.firstChild.textContent = t; }
    function search() {
      var mine = ++seq, q = input.value.trim();
      var url = "https://api.giphy.com/v1/gifs/" + (q ? "search?q=" + encodeURIComponent(q) + "&" : "trending?") +
        "limit=18&rating=g&api_key=" + encodeURIComponent(giphyKey());
      note("Memuat…");
      fetch(url).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (res) {
        if (mine !== seq) return;
        if (!res.data.length) { note("Tidak ketemu"); return; }
        grid.innerHTML = "";
        res.data.forEach(function (g) {
          var im = g.images.fixed_height_small || g.images.fixed_height;
          var b = document.createElement("button");
          b.type = "button";
          b.className = "rounded-xl overflow-hidden bg-muted";
          var i = document.createElement("img");
          i.src = im.url; i.alt = g.title || "GIF"; i.loading = "lazy";
          i.className = "w-full h-20 object-cover";
          b.appendChild(i);
          b.addEventListener("click", function () { setPhoto(im.url); });
          grid.appendChild(b);
        });
      }).catch(function (status) {
        if (mine !== seq) return;
        if (status === 401 || status === 403) { try { localStorage.removeItem("withlis.giphy.v1"); } catch (e) {} note("API key ditolak — tekan Cari GIF lagi"); }
        else note("Gagal memuat GIF — cek internet");
      });
    }
    input.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(search, 600); });
    search();
  }

  function bindModal() {
    var saver = modalRoot.querySelectorAll("[data-saver]");
    saver.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var amount = Number((document.getElementById("saving-amount").value || "0").replace(/[^\d]/g, ""));
        if (!amount) { toast("Isi nominal dulu ya"); return; }
        var who = btn.getAttribute("data-saver");
        var sec = btn.closest("section[data-goal]");
        var goalId = sec ? sec.getAttribute("data-goal") : null;
        if (!goalId) return;
        markLocalAction();
        Store.addSaving(goalId, amount, who);
        closeModal();
        render();
        toast("Tabungan tercatat");
      });
    });

    // close modal (backdrop + tombol tutup)
    modalRoot.querySelectorAll('[data-action="close-modal"]').forEach(function (el) {
      el.addEventListener("click", closeModal);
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

    bindPhotoInputs();
  }

  var currentGoal = null;

  /* Semua tautan data-maps → buka di aplikasi luar (Maps) lewat bridge native. */
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[data-maps]") : null;
    if (!a) return;
    var href = a.getAttribute("href") || "";
    if (!href) return;
    if (window.WithlisNative && WithlisNative.openExternal) {
      e.preventDefault();
      e.stopPropagation();
      try { WithlisNative.openExternal(href); } catch (err) {}
    }
  }, true);

  /* ---------- boot ---------- */
  window.addEventListener("hashchange", function () {
    if (needsLogin()) {
      try { history.replaceState(null, "", location.pathname + "#/login"); } catch (e) {}
    } else if (location.hash === "#/login") {
      try { history.replaceState(null, "", location.pathname + "#/home"); } catch (e) {}
    }
    render();
  });

  /* Store berubah (dari intent share, sync, widget, dsb) → layar ikut segar.
     Jangan render ulang saat user sedang mengetik di form tambah. */
  /* Render langsung oleh handler hanya berlaku 120 ms setelah aksi store
     (theme, profil, catatan, status, tabungan). Lewat dari itu → perubahan
     datang dari luar (share, sync, widget) sehingga layar harus disegarkan. */
  var _lastLocalAction = 0;
  var _localActionDepth = 0;
  function markLocalAction() {
    _lastLocalAction = Date.now();
    _localActionDepth++;
    // lepaskan penanda setelah aksi selesai, tapi sisakan jejak waktu singkat
    setTimeout(function () { if (_localActionDepth > 0) _localActionDepth--; }, 60);
  }

  /* Data pasangan masuk saat lagi ngetik: jangan sentuh kolom ketiknya. */
  var _waiting = null;
  function refreshWhenIdle() {
    var a = document.activeElement;
    var typing = a && appEl.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
    if (!typing) { render({ keepScroll: true, fromOutside: true }); return; }
    var r = parseHash();
    if (a.id === "note-input" && r.name === "item") refreshNotes(r.param);
    if (_waiting === a) return;
    _waiting = a;
    a.addEventListener("blur", function () {
      _waiting = null;
      /* jeda supaya tap tombol (Simpan/Kirim) sempat diproses dulu */
      setTimeout(function () { if (a.isConnected) refreshWhenIdle(); }, 350);
    }, { once: true });
  }

  var _storeRerender = null;
  if (window.Store && Store.subscribe) {
    Store.subscribe(function () {
      if (_storeRerender) return;
      _storeRerender = setTimeout(function () {
        _storeRerender = null;
        if (_localActionDepth > 0 || Date.now() - _lastLocalAction < 120) return;
        refreshWhenIdle();
      }, 40);
    });
  }
  window.addEventListener("beforeunload", function () {});

  /* callback dari auth.js setelah login Google berhasil / gagal */
  window.onWithlisAuth = function (session) {
    var u = session && session.user ? session.user : null;
    var nm = (u && (u.name || u.email)) || "kamu";
    try {
      if (Auth.saveSettings) Auth.saveSettings({ googleDisabled: false, lastError: "", at: 0 });
    } catch (e) {}
    try { if (u && Store.applyAuthProfile) Store.applyAuthProfile(u); } catch (e) {}
    try { if (window.WithlisNative && WithlisNative.clearPendingAuth) WithlisNative.clearPendingAuth(); } catch (e) {}
    try { history.replaceState(null, "", location.pathname + "#/kita"); } catch (e) {}
    try { render(); } catch (e) {}
    try { toast("Berhasil masuk sebagai " + nm + ""); } catch (e) {}
  };
  window.onWithlisAuthError = function (msg) {
    render();
    toast("Login Google gagal: " + (msg || "coba lagi"));
  };

  /* status cuaca berubah, atau balik dari layar izin HP → segarkan menu Kita */
  function refreshKita() { if (parseHash().name === "kita") refreshWhenIdle(); }
  window.addEventListener("withlis-weather", refreshKita);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) refreshKita(); });

  applyTheme();
  render();
  fixBigPhoto();
  if (window.Auth && Auth.init) {
    Auth.init().then(function (u) {
      if (u) {
        try { if (Store.applyAuthProfile) Store.applyAuthProfile(u); } catch (e) {}
        try { render(); } catch (e) {}
      }
      if (window.Sync && Sync.init) Sync.init();
    }).catch(function () {
      if (window.Sync && Sync.init) Sync.init();
    });
  } else if (window.Sync && Sync.init) {
    Sync.init();
  }

  /* native share: Android mengirim link dari tombol Bagikan TikTok/IG/Maps */
  function notifyShareSaved(title) {
    try { toast("Tersimpan ke Wishlist!"); } catch (e) {}
    try {
      if (window.WithlisNative && WithlisNative.toast) WithlisNative.toast("Tersimpan ke Wishlist!");
    } catch (e) {}
    try {
      if (window.WithlisNative && WithlisNative.shareDone) WithlisNative.shareDone(title || "");
    } catch (e) {}
  }

  window.WithlisOnShare = function (text) {
    var u = (window.LinkParser && LinkParser.cleanUrl(text || "")) || "";
    if (!u || !/^https?:\/\//i.test(u)) { toast("Link tidak terbaca"); return; }
    if ((location.hash || "").indexOf("#/tambah") !== 0) location.hash = "#/tambah";
    setTimeout(function () {
      var inp = document.getElementById("add-url");
      if (!inp) return;
      inp.value = u;
      var finished = false;
      parseLinkField(u, {
        autoSave: true,
        onDone: function (meta) {
          if (finished) return;
          finished = true;
          var title = (document.getElementById("add-title") || {}).value || "";
          if (!title && meta) {
            title = meta.title || titleFromCaption(meta.desc || meta.caption || "");
            var ti = document.getElementById("add-title");
            if (ti && title) ti.value = title;
          }
          if (!title) title = titleFromCaption((document.getElementById("add-desc") || {}).value || "");
          if (title) {
            var t2 = document.getElementById("add-title");
            if (t2 && !t2.value.trim()) t2.value = title;
          }
          var saved = saveNewItem();
          if (saved && saved.duplicate) {
            toast("Sudah ada di wishlist");
            try { if (window.WithlisNative && WithlisNative.shareDone) WithlisNative.shareDone(saved.title); } catch (e) {}
          } else if (saved) {
            notifyShareSaved(saved.title);
          } else {
            toast("Gagal menyimpan — cek judul wishlist");
          }
        }
      });
    }, 320);
  };
  try {
    var pending = localStorage.getItem("withlis.share.pending");
    if (pending) {
      localStorage.removeItem("withlis.share.pending");
      window.WithlisOnShare(pending);
    }
  } catch (e) {}

  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    });
  }
})();

/* beri tahu app Android bahwa tampilan berhasil dimuat (pengaman update) */
if (window.WithlisNative && WithlisNative.webReady) WithlisNative.webReady();
