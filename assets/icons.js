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
})();
