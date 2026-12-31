/* ==========================================================================
   icons.js — Material Symbols helper + small inline SVG glyph set
   ========================================================================== */
(function () {
  "use strict";

  // Renders a Material Symbols Outlined span. `desc` = false -> decorative (aria-hidden)
  window.ms = function (name, cls, filled, label) {
    var c = "material-symbols-outlined" + (filled ? " ms-fill" : "") + (cls ? " " + cls : "");
    var aria = label ? ' role="img" aria-label="' + label + '"' : ' aria-hidden="true"';
    return '<span class="' + c + '"' + aria + ">" + name + "</span>";
  };

  window.esc = function (s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };
  /* ---------- brand glyphs: TikTok & Instagram (official marks) ---------- */
  window.brandSvg = function (name, size) {
    var s = size || 16;
    if (name === "tiktok") {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
        '<path d="M8.5.5h2.4c.2 1.9 1.4 3.1 3.1 3.4v2.4c-1.2 0-2.3-.4-3.1-1v5.4a4.5 4.5 0 1 1-4.5-4.5c.3 0 .6 0 .8.1v2.5a2 2 0 1 0 1.3 1.9V.5z"/></svg>';
    }
    if (name === "instagram") {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
        '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none"/></svg>';
    }
    if (name === "maps") {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
        '<path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>';
    }
    if (name === "shopee") {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
        '<path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>';
    }
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>';
  };

})();
