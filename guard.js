/* Stew Guard widget v3 — 3D press-and-hold gate.
 *
 * Works on any domain: absolute API base, configurable with data-api.
 * The hold, the taps and the pointer path are recorded as signals; the server
 * decides. Nothing here decides on its own.
 */
(function () {
  var SELF = document.currentScript;
  var API = (SELF && SELF.getAttribute("data-api")) || "https://stew-cloud.vercel.app/api";
  if (SELF && SELF.src && !SELF.getAttribute("data-api")) {
    try { API = new URL(SELF.src).origin + "/api"; } catch (e) {}
  }
  var HOLD_MS = 900;
  var CSS = [
    ".sg3{--sg-fg:#0b0b0c;--sg-mut:#6b6b73;--sg-line:#e6e4dc;--sg-ok:#0a7a43;--sg-bad:#b42318;font:14px/1.45 ui-sans-serif,-apple-system,Segoe UI,Roboto,sans-serif;color:var(--sg-fg);max-width:420px}",
    ".sg3-card{position:relative;border:1px solid var(--sg-line);border-radius:18px;padding:18px;background:linear-gradient(160deg,#ffffff,#faf9f4 55%,#f4f2e9);box-shadow:0 1px 0 #fff inset,0 10px 30px -18px rgba(0,0,0,.45);transform-style:preserve-3d;transition:transform .18s ease,box-shadow .18s ease;overflow:hidden}",
    ".sg3-card:before{content:'';position:absolute;inset:-40%;background:radial-gradient(420px 220px at var(--mx,50%) var(--my,0%),rgba(255,255,255,.95),rgba(255,255,255,0) 60%);pointer-events:none}",
    ".sg3-shine{position:absolute;inset:0;border-radius:18px;pointer-events:none;background:linear-gradient(115deg,rgba(255,255,255,0) 35%,rgba(255,255,255,.75) 50%,rgba(255,255,255,0) 65%);transform:translateX(-120%);transition:transform .9s ease}",
    ".sg3-card:hover .sg3-shine{transform:translateX(120%)}",
    ".sg3-head{display:flex;align-items:center;gap:10px;margin-bottom:14px}",
    ".sg3-dot{width:9px;height:9px;border-radius:50%;background:linear-gradient(140deg,#c9c7bd,#8f8d84);box-shadow:0 0 0 3px #fff inset}",
    ".sg3-title{font-weight:650;letter-spacing:-.01em}",
    ".sg3-tag{margin-left:auto;font:500 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--sg-mut);border:1px solid var(--sg-line);border-radius:999px;padding:5px 8px;background:#fff}",
    ".sg3-stage{display:grid;place-items:center;min-height:132px;perspective:700px}",
    ".sg3-ring{position:relative;width:118px;height:118px;border-radius:50%;display:grid;place-items:center;cursor:pointer;user-select:none;touch-action:manipulation;background:conic-gradient(#111 0deg,#111 var(--p,0deg),#e9e7de var(--p,0deg),#e9e7de 360deg);transform:translateZ(28px);box-shadow:0 18px 30px -18px rgba(0,0,0,.55),0 1px 0 #fff inset;transition:transform .12s ease}",
    ".sg3-ring:active{transform:translateZ(28px) scale(.975)}",
    ".sg3-ring i{position:absolute;inset:7px;border-radius:50%;background:radial-gradient(circle at 35% 28%,#ffffff,#f2f0e7 70%,#e8e5da);display:grid;place-items:center;font-style:normal;text-align:center;padding:0 12px;box-shadow:0 1px 0 #fff inset,0 -8px 18px -12px rgba(0,0,0,.35) inset}",
    ".sg3-ring b{display:block;font-size:12px;font-weight:650;letter-spacing:.01em}",
    ".sg3-ring small{display:block;font-size:10.5px;color:var(--sg-mut);margin-top:3px}",
    ".sg3-q{font:600 15px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.02em;margin:2px 0 12px;text-align:center}",
    ".sg3-pad{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;transform-style:preserve-3d}",
    ".sg3-key{appearance:none;border:1px solid var(--sg-line);background:linear-gradient(180deg,#fff,#f7f5ee);border-radius:12px;padding:13px 0;font:600 16px/1 ui-monospace,Menlo,monospace;color:var(--sg-fg);cursor:pointer;box-shadow:0 1px 0 #fff inset,0 3px 0 #e3e0d5,0 6px 14px -10px rgba(0,0,0,.5);transition:transform .06s ease,box-shadow .06s ease}",
    ".sg3-key:active{transform:translateY(2px);box-shadow:0 1px 0 #fff inset,0 1px 0 #e3e0d5}",
    ".sg3-key.wide{grid-column:span 2}",
    ".sg3-key.go{background:linear-gradient(180deg,#111,#2b2b30);color:#fff;border-color:#111;box-shadow:0 1px 0 rgba(255,255,255,.18) inset,0 3px 0 #000}",
    ".sg3-in{font:600 22px/1 ui-monospace,Menlo,monospace;letter-spacing:.16em;text-align:center;min-height:26px;margin-bottom:10px}",
    ".sg3-in span{color:#c8c5ba}",
    ".sg3-foot{display:flex;align-items:center;gap:8px;margin-top:12px;font-size:11.5px;color:var(--sg-mut)}",
    ".sg3-msg{margin-top:10px;font-size:12px;padding:9px 10px;border-radius:10px;display:none}",
    ".sg3-msg.bad{display:block;background:#fdf3f2;border:1px solid #f3c9c4;color:var(--sg-bad)}",
    ".sg3-msg.ok{display:block;background:#f1f8f3;border:1px solid #c7e6d2;color:var(--sg-ok)}",
    ".sg3-shake{animation:sg3sh .32s}",
    "@keyframes sg3sh{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}",
    "@media (prefers-color-scheme:dark){.sg3{--sg-fg:#f2f2f0;--sg-mut:#9a9a95;--sg-line:#2a2a2c}.sg3-card{background:linear-gradient(160deg,#17171a,#121214 60%,#0d0d0f);box-shadow:0 1px 0 rgba(255,255,255,.06) inset,0 12px 34px -20px #000}.sg3-tag,.sg3-key{background:linear-gradient(180deg,#1b1b1f,#141417);color:#f2f2f0}.sg3-ring i{background:radial-gradient(circle at 35% 28%,#232327,#141416 70%,#0e0e10)}.sg3-in span{color:#4a4a50}}"
  ].join("");

    // SHA-256 for proof of work, verified against node crypto on 8 vectors
  var K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];

  function utf8(str) {
    var bytes = [], i, c;
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      if (c < 128) bytes.push(c);
      else if (c < 2048) bytes.push(192 | (c >> 6), 128 | (c & 63));
      else if (c < 0xd800 || c >= 0xe000) bytes.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63));
      else {
        var cp = 0x10000 + ((c - 0xd800) << 10) + (str.charCodeAt(++i) - 0xdc00);
        bytes.push(240 | (cp >> 18), 128 | ((cp >> 12) & 63), 128 | ((cp >> 6) & 63), 128 | (cp & 63));
      }
    }
    return Uint8Array.from(bytes);
  }

  function sha256(str) {
    var bytes = utf8(str), l = bytes.length;
    var withPad = ((l + 9 + 63) >> 6) << 6;
    var buf = new Uint8Array(withPad);
    buf.set(bytes);
    buf[l] = 0x80;
    var hi = Math.floor(l / 536870912), lo = (l << 3) >>> 0;
    buf[withPad - 8] = (hi >>> 24) & 255; buf[withPad - 7] = (hi >>> 16) & 255;
    buf[withPad - 6] = (hi >>> 8) & 255;  buf[withPad - 5] = hi & 255;
    buf[withPad - 4] = (lo >>> 24) & 255; buf[withPad - 3] = (lo >>> 16) & 255;
    buf[withPad - 2] = (lo >>> 8) & 255;  buf[withPad - 1] = lo & 255;
    var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var w = new Uint32Array(64), i, off, j;
    for (off = 0; off < withPad; off += 64) {
      for (i = 0; i < 16; i++) {
        j = off + i * 4;
        w[i] = ((buf[j] << 24) | (buf[j + 1] << 16) | (buf[j + 2] << 8) | buf[j + 3]) >>> 0;
      }
      for (i = 16; i < 64; i++) {
        var x = w[i - 15], y = w[i - 2];
        var s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        var s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    var out = "";
    for (i = 0; i < 8; i++) out += ("00000000" + H[i].toString(16)).slice(-8);
    return out;
  }

  

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  function ensureCss() {
    if (document.getElementById("sg3-css")) return;
    var st = document.createElement("style");
    st.id = "sg3-css"; st.textContent = CSS;
    document.head.appendChild(st);
  }

  var seen = { pts: [], keys: 0, taps: [], t0: Date.now(), visible: true, hold: 0 };

  function collect() {
    document.addEventListener("pointermove", function (e) { pt(e.clientX, e.clientY); }, { passive: true });
    document.addEventListener("pointerdown", function (e) { pt(e.clientX, e.clientY); seen.keys++; }, { passive: true });
    document.addEventListener("touchstart", function (e) {
      var t = e.touches && e.touches[0];
      if (t) { pt(t.clientX, t.clientY); seen.keys++; }
    }, { passive: true });
    document.addEventListener("keydown", function () { seen.keys++; }, { passive: true });
    document.addEventListener("visibilitychange", function () { seen.visible = document.visibilityState === "visible"; });
  }

  function pt(x, y) {
    if (seen.pts.length > 220) return;
    seen.pts.push([Math.round(x), Math.round(y), Date.now() - seen.t0]);
  }

  function signals(hold) {
    return {
      points: seen.pts, keys: seen.keys, taps: seen.taps.slice(-40),
      hold_ms: hold || seen.hold,
      duration_ms: Date.now() - seen.t0,
      time_on_page_ms: Math.round(performance.now()),
      visible: seen.visible,
      touch: ("ontouchstart" in window),
      webdriver: !!navigator.webdriver,
      languages: navigator.languages ? navigator.languages.length : 0
    };
  }

  function solve(seed, difficulty, done) {
    var target = new Array(difficulty + 1).join("0");
    var n = 0;
    (function batch() {
      var end = Date.now() + 24;
      while (Date.now() < end) {
        if (sha256(seed + ":" + n).indexOf(target) === 0) { done(String(n)); return; }
        n++;
      }
      setTimeout(batch, 0);
    })();
  }

  function post(path, body) {
    return fetch(API + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.detail || ("Request failed (" + r.status + ")"));
        return d;
      });
    });
  }

  function mount(host) {
    var key = host.getAttribute("data-sitekey") || host.getAttribute("data-site-key");
    if (!key || host.getAttribute("data-sg3") === "1") return;
    host.setAttribute("data-sg3", "1");
    ensureCss();

    host.innerHTML =
      '<div class="sg3"><div class="sg3-card" tabindex="0">' +
        '<div class="sg3-shine"></div>' +
        '<div class="sg3-head"><span class="sg3-dot"></span><span class="sg3-title">Stew Guard</span>' +
          '<span class="sg3-tag">3D gate</span></div>' +
        '<div class="sg3-stage">' +
          '<div class="sg3-ring" role="button" aria-label="Press and hold to verify" tabindex="0">' +
            '<i><b>Hold to verify</b><small>press and keep still</small></i></div>' +
        '</div>' +
        '<div class="sg3-msg"></div>' +
        '<div class="sg3-foot"><span>Protected by Stew Guard</span></div>' +
      '</div></div>';

    var card = host.querySelector(".sg3-card");
    var ring = host.querySelector(".sg3-ring");
    var msg = host.querySelector(".sg3-msg");
    var stage = host.querySelector(".sg3-stage");
    var state = { challenge: null, answer: "", busy: false };

    card.addEventListener("pointermove", function (e) {
      var b = card.getBoundingClientRect();
      var x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
      card.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
      card.style.setProperty("--my", (y * 100).toFixed(1) + "%");
      card.style.transform = "rotateX(" + ((0.5 - y) * 9).toFixed(2) + "deg) rotateY(" + ((x - 0.5) * 11).toFixed(2) + "deg)";
    });
    card.addEventListener("pointerleave", function () { card.style.transform = ""; });

    function say(text, kind) {
      msg.className = "sg3-msg" + (kind ? " " + kind : "");
      msg.textContent = text || "";
    }

    function holdToStart() {
      if (state.busy) return;
      var started = Date.now(), raf = 0, done = false;
      ring.setAttribute("data-holding", "1");
      function tick() {
        var p = Math.min(1, (Date.now() - started) / HOLD_MS);
        ring.style.setProperty("--p", (p * 360).toFixed(1) + "deg");
        if (p >= 1 && !done) { done = true; seen.hold = Date.now() - started; release(true); return; }
        raf = requestAnimationFrame(tick);
      }
      function release(ok) {
        cancelAnimationFrame(raf);
        ring.removeAttribute("data-holding");
        if (!ok) {
          ring.style.setProperty("--p", "0deg");
          card.classList.add("sg3-shake");
          setTimeout(function () { card.classList.remove("sg3-shake"); }, 340);
          say("Keep holding until the ring closes.", "bad");
          return;
        }
        ring.style.setProperty("--p", "360deg");
        start();
      }
      function up() {
        document.removeEventListener("pointerup", up);
        document.removeEventListener("pointercancel", up);
        if (!done) release(false);
      }
      document.addEventListener("pointerup", up);
      document.addEventListener("pointercancel", up);
      raf = requestAnimationFrame(tick);
    }

    function start() {
      state.busy = true;
      say("Preparing a puzzle…");
      post("/v1/guard/captcha/issue", { site_key: key, origin: location.origin })
        .then(function (ch) {
          state.challenge = ch;
          state.answer = "";
          showPuzzle(ch.prompt || ch.question || "?");
          say("");
        })
        .catch(function (e) { say(e.message, "bad"); })
        .finally(function () { state.busy = false; });
    }

    function showPuzzle(prompt) {
      stage.innerHTML =
        '<div style="width:100%">' +
          '<div class="sg3-q">' + esc(prompt) + '</div>' +
          '<div class="sg3-in"><span id="sg3-ans">_ _</span></div>' +
          '<div class="sg3-pad">' +
            [1,2,3,4,5,6,7,8,9].map(function (n) {
              return '<button class="sg3-key" data-d="' + n + '">' + n + '</button>';
            }).join("") +
            '<button class="sg3-key" data-d="0">0</button>' +
            '<button class="sg3-key" data-a="del">Del</button>' +
            '<button class="sg3-key go" data-a="go">OK</button>' +
          '</div>' +
        '</div>';
      stage.querySelectorAll(".sg3-key").forEach(function (b) {
        b.addEventListener("click", function () {
          var d = b.getAttribute("data-d"), act = b.getAttribute("data-a");
          if (act === "del") state.answer = state.answer.slice(0, -1);
          else if (act === "go") return submit();
          else if (state.answer.length < 4) state.answer += d;
          seen.taps.push({ t: Date.now() - seen.t0, v: d || act });
          var el = stage.querySelector("#sg3-ans");
          if (el) el.innerHTML = (state.answer || "_ _").split("").join(" ");
        });
      });
    }

    function submit() {
      if (!state.challenge || state.busy) return;
      if (!state.answer) { say("Type the answer first.", "bad"); return; }
      state.busy = true;
      say("Checking…");
      var ch = state.challenge;
      solve(ch.pow.seed, ch.pow.difficulty || 4, function (nonce) {
        post("/v1/guard/captcha/verify", {
          site_key: key, challenge_id: ch.challenge_id,
          answer: state.answer, pow_nonce: nonce, signals: signals(seen.hold)
        }).then(function (out) {
          if (out.ok) {
            finish(out.pass_token);
          } else {
            var why = (out.signals && out.signals.reasons && out.signals.reasons[0]) || out.reason || "Try again";
            say("Not verified: " + why, "bad");
            retry();
          }
        }).catch(function (e) { say(e.message, "bad"); retry(); })
          .finally(function () { state.busy = false; });
      });
    }

    function retry() {
      stage.innerHTML = '<div class="sg3-ring" role="button" tabindex="0"><i><b>Try again</b><small>press and hold</small></i></div>';
      var again = stage.querySelector(".sg3-ring");
      again.addEventListener("pointerdown", holdToStart);
      again.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") holdToStart(); });
    }

    function finish(passToken) {
      state.busy = false;
      stage.innerHTML =
        '<div style="text-align:center">' +
          '<div style="width:74px;height:74px;margin:0 auto 10px;border-radius:50%;display:grid;place-items:center;' +
          'background:radial-gradient(circle at 35% 30%,#d8f3e3,#a9e6c4 70%,#7fd6a6);box-shadow:0 14px 26px -16px #0a7a43;font-size:30px">✓</div>' +
          '<div style="font-weight:650">Verified</div>' +
          '<div style="font:11px ui-monospace,Menlo,monospace;color:var(--sg-mut);margin-top:6px;word-break:break-all">' +
            esc(String(passToken).slice(0, 34)) + '…</div>' +
        '</div>';
      say("Pass token issued. Your server must check it once with /v1/guard/captcha/consume.", "ok");
      host.setAttribute("data-pass-token", passToken);
      var hidden = host.querySelector('input[name="stew-guard-token"]');
      if (!hidden) {
        hidden = document.createElement("input");
        hidden.type = "hidden"; hidden.name = "stew-guard-token";
        host.appendChild(hidden);
      }
      hidden.value = passToken;
      try {
        host.dispatchEvent(new CustomEvent("stewguard:verified", { detail: { token: passToken }, bubbles: true }));
      } catch (e) {}
    }

    ring.addEventListener("pointerdown", holdToStart);
    ring.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") holdToStart(); });
    collect();
  }

  function boot() {
    var nodes = document.querySelectorAll(".stew-guard, [data-stew-guard]");
    for (var i = 0; i < nodes.length; i++) mount(nodes[i]);
  }

  window.StewGuard = { boot: boot, version: 3 };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
