/* Latar belakang pilihan (disimpan per HP). */
(function () {
  "use strict";
  var KEY = "withlis.bg.v1", PHOTO = "withlis.bgphoto.v1";
  function read(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function get() { return read(KEY) || "bokeh"; }
  function apply() {
    var el = document.getElementById("bg");
    if (!el) return;
    el.className = "bg-" + get();
    el.style.backgroundImage = get() === "foto" && read(PHOTO) ? "url(" + read(PHOTO) + ")" : "";
  }
  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} apply(); }
  function setPhoto(file, done) {
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        var k = Math.min(1, 720 / Math.max(img.width, img.height));
        var c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        try { localStorage.setItem(PHOTO, c.toDataURL("image/jpeg", 0.75)); } catch (e) { done(false); return; }
        set("foto"); done(true);
      };
      img.onerror = function () { done(false); };
      img.src = String(fr.result);
    };
    fr.readAsDataURL(file);
  }
  window.Background = { get: get, set: set, setPhoto: setPhoto, apply: apply };
  apply();
})();
