/* ==========================================================================
   widget.js — sinkronkan ringkasan wishlist ke Android home screen widget
   (jembatan WithlisNative.updateWidget, di-inject oleh shell Capacitor)
   ========================================================================== */
(function () {
  "use strict";

  function state() {
    try { return JSON.parse(localStorage.getItem("withlis.state.v1") || "null") || {}; } catch (e) { return {}; }
  }

  function sync() {
    if (!window.WithlisNative || !window.WithlisNative.updateWidget) return;
    var s = state();
    var items = Array.isArray(s.items) ? s.items : [];
    var goals = Array.isArray(s.goals) ? s.goals : [];
    var profile = s.profile || {};
    var next = items[0] || null;
    var g = goals[0] || null;
    var pct = g && g.target ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
    var payload = {
      title: (profile.name || "Kamu") + " & " + (profile.partner || "Pasangan"),
      total: items.length,
      done: items.filter(function (i) { return i.status === "dibeli"; }).length,
      nextTitle: next ? next.title : "",
      nextThumb: next ? (next.thumb || next.image || "") : "",
      nextSource: next ? (next.source || "link") : "",
      goalTitle: g ? g.title : "",
      goalPct: pct
    };
    try { window.WithlisNative.updateWidget(JSON.stringify(payload)); } catch (e) {}
  }

  window.WithlisWidget = { sync: sync };

  if (window.WithlisNative && window.WithlisNative.onWidgetAction) {
    try {
      window.WithlisNative.onWidgetAction(function (action) {
        location.hash = action === "add" ? "#/tambah" : "#/home";
      });
    } catch (e) {}
  }

  /* Kirim payload ke native setiap kali state berubah (dipanggil sync.js). */
  if (window.WithlisNative && window.WithlisNative.updateWidget) {
    try {
      var nativeSync = sync;
      window.WithlisWidget.sync = function () {
        nativeSync();
        var s = state();
        var items = Array.isArray(s.items) ? s.items : [];
        var goals = Array.isArray(s.goals) ? s.goals : [];
        var profile = s.profile || {};
        var next = items[0] || null;
        var g = goals[0] || null;
        var pct = g && g.target ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
        try {
          window.WithlisNative.updateWidget(JSON.stringify({
            title: (profile.name || "Kamu") + " & " + (profile.partner || "Pasangan"),
            total: items.length,
            done: items.filter(function (i) { return i.status === "dibeli"; }).length,
            nextTitle: next ? next.title : "",
            nextThumb: next ? (next.thumb || next.image || "") : "",
            nextSource: next ? (next.source || "link") : "",
            goalTitle: g ? g.title : "",
            goalPct: pct
          }));
        } catch (e) {}
      };
    } catch (e) {}
  }
})();
