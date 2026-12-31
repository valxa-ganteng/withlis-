/* ==========================================================================
   call.js — telepon suara berdua (WebRTC). Suara mengalir antar HP, tidak
   disimpan. Supabase Realtime cuma dipakai untuk menyambungkan.
   Kedua HP harus sedang membuka app.
   ========================================================================== */
(function () {
  "use strict";

  var ICE = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
  var ws = null, topic = "", ref = 0, joined = false, beat = null;
  var done = {};     // panggilan yang sudah selesai, supaya tidak berdering lagi
  var call = null;   // { id, state, peer, pc, stream, offer, ice[], muted, mini, since }
  var box = null, audio = null, resend = null, limit = null, ringer = null, clock = null, actx = null;

  function code() { return (Store.get().profile || {}).pairingCode || ""; }

  /* ---------- sinyal (Supabase Realtime, protokol Phoenix) ---------- */
  function raw(t, event, payload) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: t, event: event, payload: payload, ref: String(++ref) }));
  }
  function connect() {
    var c = window.Sync && Sync.config();
    if (!c || !code() || document.hidden && !ws && !call) return;
    var want = "realtime:withlis-call-" + code();
    if (ws && ws.readyState < 2 && topic === want) return;
    if (ws) { ws.onclose = null; ws.close(); }
    topic = want; joined = false;
    ws = new WebSocket(c.url.replace(/^http/, "ws") + "/realtime/v1/websocket?apikey=" + encodeURIComponent(c.anonKey) + "&vsn=1.0.0");
    ws.onopen = function () { raw(topic, "phx_join", { config: { broadcast: { self: false } } }); };
    ws.onmessage = function (e) {
      var m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.topic !== topic) return;
      if (m.event === "phx_reply" && m.payload && m.payload.status === "ok") joined = true;
      if (m.event === "broadcast" && m.payload && m.payload.event === "call") receive(m.payload.payload || {});
    };
    ws.onclose = function () { joined = false; };
  }
  function send(msg) {
    msg.from = Store.myId();
    raw(topic, "broadcast", { type: "broadcast", event: "call", payload: msg });
  }

  /* ---------- panggilan ---------- */
  function start() {
    if (call) return;
    connect();
    if (!ws) return say("Sinkron belum aktif");
    var c = call = { id: Math.random().toString(36).slice(2), state: "calling", ice: [], out: [] };
    draw();
    prepare(c).then(function () {
      return c.pc.createOffer();
    }).then(function (o) {
      return c.pc.setLocalDescription(o).then(function () {
        if (call !== c) return;
        c.offer = o.sdp;
        var ring = function () {
          connect();
          if (!joined) return;
          send({ t: "offer", id: c.id, sdp: c.offer });
          c.out.forEach(function (x) { send({ t: "ice", id: c.id, c: x }); });
        };
        ring();
        resend = setInterval(ring, 2000);
        limit = setTimeout(function () { hangup("Tidak diangkat"); }, 45000);
      });
    }).catch(function (e) { fail(c, e); });
  }

  function prepare(c) {
    if (!navigator.mediaDevices || !window.RTCPeerConnection) return Promise.reject(new Error("unsupported"));
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (s) {
      if (call !== c) { stopStream(s); throw new Error("batal"); }
      c.stream = s;
      var pc = c.pc = new RTCPeerConnection(ICE);
      s.getTracks().forEach(function (t) { pc.addTrack(t, s); });
      pc.onicecandidate = function (e) {
        if (!e.candidate) return;
        var j = e.candidate.toJSON();
        c.out.push(j);
        send({ t: "ice", id: c.id, c: j });
      };
      pc.ontrack = function (e) {
        audio.srcObject = e.streams[0];
        audio.play().catch(function () {});
      };
      pc.onconnectionstatechange = function () {
        if (call !== c) return;
        if (pc.connectionState === "connected" && c.state !== "on") {
          c.state = "on"; c.since = Date.now(); quiet();
          clock = setInterval(tick, 1000); draw();
        }
        if (pc.connectionState === "failed") hangup("Sambungan gagal. Coba pakai WiFi.");
      };
    });
  }

  function accept() {
    var c = call;
    if (!c || c.state !== "incoming") return;
    c.state = "connecting"; quiet(); draw();
    prepare(c).then(function () {
      return c.pc.setRemoteDescription({ type: "offer", sdp: c.offer });
    }).then(function () {
      flush(c);
      return c.pc.createAnswer();
    }).then(function (a) {
      return c.pc.setLocalDescription(a).then(function () {
        c.answer = a.sdp;
        send({ t: "answer", id: c.id, sdp: a.sdp, to: c.peer });
        limit = setTimeout(function () { if (c.state !== "on") hangup("Sambungan gagal. Coba pakai WiFi."); }, 20000);
      });
    }).catch(function (e) { fail(c, e); });
  }

  function flush(c) {
    c.ice.splice(0).forEach(function (x) { c.pc.addIceCandidate(x).catch(function () {}); });
  }

  function receive(m) {
    if (m.from === Store.myId() || (m.to && m.to !== Store.myId())) return;
    if (m.t === "offer") {
      if (done[m.id]) return send({ t: "end", id: m.id, to: m.from });
      if (call && call.id === m.id) {   // ulangan: jawaban mungkin belum sampai
        if (call.state === "incoming") watchRing();
        if (call.answer) send({ t: "answer", id: m.id, sdp: call.answer, to: m.from });
        return;
      }
      if (call) return send({ t: "busy", id: m.id, to: m.from });
      call = { id: m.id, state: "incoming", peer: m.from, offer: m.sdp, ice: [], out: [] };
      ring(); draw(); watchRing();
      return;
    }
    if (!call || call.id !== m.id) return;
    var c = call;
    if (m.t === "ice") {
      c.ice.push(m.c);
      if (c.pc && c.pc.remoteDescription) flush(c);
    } else if (m.t === "answer" && c.state === "calling") {
      c.state = "connecting"; c.peer = m.from;
      clearInterval(resend); clearTimeout(limit);
      limit = setTimeout(function () { if (c.state !== "on") hangup("Sambungan gagal. Coba pakai WiFi."); }, 20000);
      c.pc.setRemoteDescription({ type: "answer", sdp: m.sdp }).then(function () { flush(c); }).catch(function (e) { fail(c, e); });
      draw();
    } else if (m.t === "end" || m.t === "busy") {
      if (c.peer && m.from !== c.peer) return;
      finish(m.t === "busy" ? "Lagi di panggilan lain" : "Panggilan selesai");
    }
  }

  /* dering masuk berhenti sendiri kalau penelepon menghilang */
  function watchRing() {
    clearTimeout(limit);
    limit = setTimeout(function () { if (call && call.state === "incoming") finish("Panggilan terlewat"); }, 46000);
  }

  function fail(c, e) {
    if (call !== c) return;
    console.warn("[call]", e);
    var nm = e && e.name;
    var msg = nm === "NotAllowedError" || nm === "SecurityError" ? "Izin mikrofon belum diberikan — cek Pengaturan HP → Izin"
      : nm === "NotFoundError" ? "Mikrofon tidak ditemukan"
      : nm === "NotReadableError" ? "Mikrofon sedang dipakai aplikasi lain"
      : "Telepon tidak bisa dimulai";
    hangup(msg);
  }
  function hangup(msg) {
    if (!call) return;
    send({ t: "end", id: call.id, to: call.peer });
    finish(msg || "Panggilan selesai");
  }
  function finish(msg) {
    var c = call; call = null;
    if (c) done[c.id] = 1;
    clearInterval(resend); clearTimeout(limit); clearInterval(clock); quiet();
    if (c && c.pc) c.pc.close();
    if (c && c.stream) stopStream(c.stream);
    if (audio) audio.srcObject = null;
    draw(); say(msg);
  }
  function stopStream(s) { s.getTracks().forEach(function (t) { t.stop(); }); }

  /* ---------- bunyi dering ---------- */
  function ring() {
    var beep = function () {
      if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        actx.resume();
        [0, 0.25].forEach(function (d) {
          var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + d;
          o.frequency.value = d ? 1175 : 880;
          g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
          o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.22);
        });
      } catch (e) {}
    };
    beep(); ringer = setInterval(beep, 1800);
  }
  function quiet() { clearInterval(ringer); if (navigator.vibrate) navigator.vibrate(0); }

  /* ---------- tampilan ---------- */
  function say(t) {
    var el = document.getElementById("toast");
    if (!el || !t) return;
    el.textContent = t; el.classList.add("show");
    setTimeout(function () { el.classList.remove("show"); }, 2600);
  }
  function duration() {
    var s = Math.floor((Date.now() - call.since) / 1000);
    return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2);
  }
  function tick() {
    var el = box.querySelector("[data-time]");
    if (call && el) el.textContent = duration();
  }
  function btn(act, icon, label, bg) {
    return '<button type="button" data-call="' + act + '" aria-label="' + label + '" style="display:flex;flex-direction:column;align-items:center;gap:8px;color:#fff;font-size:12px">' +
      '<span class="material-symbols-outlined" style="width:64px;height:64px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:28px;background:' + bg + '">' + icon + "</span>" + label + "</button>";
  }
  /* latar motif buatan sendiri + foto profil pasangan */
  var BG = 'background:#0b1a1c url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20width%3D%22180%22%20height%3D%22180%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.07%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M30%2030c-6-10-20-2-12%209l12%2011%2012-11c8-11-6-19-12-9z%22/%3E%3Cpath%20d%3D%22M108%2014l4%2010%2011%201-9%207%203%2011-9-6-9%206%203-11-9-7%2011-1z%22/%3E%3Cpath%20d%3D%22M140%2078h26a9%209%200%200%200-2-18%2013%2013%200%200%200-24%203%208%208%200%200%200%200%2015z%22/%3E%3Cpath%20d%3D%22M66%2096V70l22-5v26%22/%3E%3Ccircle%20cx%3D%2260%22%20cy%3D%2296%22%20r%3D%226%22/%3E%3Ccircle%20cx%3D%2282%22%20cy%3D%2291%22%20r%3D%226%22/%3E%3Cpath%20d%3D%22M14%20118l38-14-14%2038-8-16zM30%20126l22-22%22/%3E%3Ccircle%20cx%3D%22124%22%20cy%3D%22132%22%20r%3D%229%22/%3E%3Cpath%20d%3D%22M124%20114v6M124%20144v6M106%20132h6M136%20132h6%22/%3E%3Cpath%20d%3D%22M62%20152h20v10a10%2010%200%200%201-20%200zM82%20154a6%206%200%200%201%200%2012M68%20144v-5M76%20144v-5%22/%3E%3C/svg%3E") repeat;';
  function face(p, name) {
    var d = document.createElement("div");
    d.style.cssText = "width:144px;height:144px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:56px;font-weight:700;background:#2a3f42";
    if (p.partnerPhoto) {
      var img = document.createElement("img");
      img.src = p.partnerPhoto; img.alt = name;
      img.style.cssText = "width:100%;height:100%;object-fit:cover";
      d.appendChild(img);
    } else d.textContent = name.slice(0, 1);
    if (call.state !== "on" && d.animate) {
      requestAnimationFrame(function () {
        var el = box.querySelector("[data-face] > div");
        if (el) el.animate([{ boxShadow: "0 0 0 0 rgba(255,255,255,.35)" }, { boxShadow: "0 0 0 28px rgba(255,255,255,0)" }], { duration: 1600, iterations: Infinity });
      });
    }
    return d.outerHTML;
  }

  function draw() {
    if (!call) { box.style.cssText = "display:none"; box.innerHTML = ""; return; }
    var p = Store.get().profile, name = p.partner || "Pasangan";
    var status = { calling: "Memanggil…", incoming: "Menelepon kamu", connecting: "Menyambungkan…", on: "" }[call.state] || duration();
    if (call.mini) {
      box.style.cssText = "display:block;position:fixed;right:12px;top:72px;z-index:9999";
      box.innerHTML = '<button type="button" data-call="max" aria-label="Buka panggilan" style="display:flex;align-items:center;gap:6px;padding:10px 14px;border-radius:999px;background:#2e7d52;color:#fff;font-size:13px;box-shadow:0 4px 16px rgba(0,0,0,.35)">' +
        '<span class="material-symbols-outlined" style="font-size:18px">call</span><span data-time>' + (status || "") + "</span></button>";
      return;
    }
    box.style.cssText = "display:flex;position:fixed;inset:0;z-index:9999;flex-direction:column;align-items:center;justify-content:space-between;padding:64px 24px;color:#fff;" + BG;
    var nm = document.createElement("div"); nm.textContent = name;
    box.innerHTML =
      '<div style="align-self:flex-start;min-height:32px">' + (call.state === "incoming" ? "" :
        '<button type="button" data-call="min" aria-label="Perkecil" class="material-symbols-outlined" style="color:#fff;font-size:28px">expand_more</button>') + "</div>" +
      '<div style="text-align:center"><div style="font-size:26px;font-weight:700">' + nm.innerHTML + "</div>" +
      '<div data-time style="margin-top:8px;opacity:.75">' + status + "</div></div>" +
      "<div data-face>" + face(p, name) + "</div>" +
      '<div style="display:flex;gap:40px">' +
      (call.state === "incoming"
        ? btn("reject", "call_end", "Tolak", "#c8423c") + btn("accept", "call", "Angkat", "#2e7d52")
        : btn("mute", call.muted ? "mic_off" : "mic", call.muted ? "Bisu" : "Mik", call.muted ? "#c8423c" : "rgba(255,255,255,.2)") +
          btn("end", "call_end", "Tutup", "#c8423c")) +
      "</div>";
  }

  function onClick(e) {
    var t = e.target.closest("[data-call]");
    if (!t) return;
    var act = t.getAttribute("data-call");
    if (act === "voice") start();
    else if (!call) return;
    else if (act === "accept") accept();
    else if (act === "reject" || act === "end") hangup();
    else if (act === "min" || act === "max") { call.mini = act === "min"; draw(); }
    else if (act === "mute" && call.stream) {
      call.muted = !call.muted;
      call.stream.getAudioTracks().forEach(function (tr) { tr.enabled = !call.muted; });
      draw();
    }
  }

  box = document.createElement("div");
  box.id = "call-root"; box.style.display = "none";
  audio = document.createElement("audio");
  audio.autoplay = true;
  document.body.appendChild(box);
  document.body.appendChild(audio);
  document.addEventListener("click", onClick);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) connect(); });
  /* detak jantung + sambung ulang (termasuk kalau kode pasangan berganti) */
  beat = setInterval(function () { raw("phoenix", "heartbeat", {}); connect(); }, 20000);
  setTimeout(connect, 1500);
})();
