/* Stew Guard widget, v2.
 *
 * Works on any domain: the API base is absolute and configurable, and the
 * server decides whether an origin is allowed for the site key.
 *
 *   <script src="https://stew-cloud.vercel.app/guard.js" data-sitekey="stg_..."></script>
 *   <div class="stew-guard" data-stew-guard></div>
 *
 * On success it fills <input name="stew_pass"> inside the nearest form and
 * fires a `stewguard:pass` event carrying { pass_token, expires }.
 * A backend verifies that token once at POST /v1/guard/captcha/consume.
 */
(function () {
  "use strict";
  var SELF = document.currentScript;
  var API = (SELF && SELF.getAttribute("data-api")) || "https://stew-cloud.vercel.app/api";
  var SITE = (SELF && SELF.getAttribute("data-sitekey")) || "";
  if (SELF && SELF.src && !SELF.getAttribute("data-api")) {
    try { API = new URL(SELF.src).origin + "/api"; } catch (e) {}
  }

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

  function solve(seed, difficulty) {
    var target = new Array(difficulty + 1).join("0"), n = 0;
    for (;;) {
      if (sha256(seed + ":" + n).indexOf(target) === 0) return String(n);
      n++;
    }
  }

  // behaviour capture: what a script finds hardest to fake
  function collector() {
    var started = Date.now(), points = [], keys = 0, visible = !document.hidden;
    function pt(x, y) {
      points.push([Math.round(x), Math.round(y), Date.now() - started]);
      if (points.length > 400) points.shift();
    }
    document.addEventListener("pointermove", function (e) { pt(e.clientX, e.clientY); }, { passive: true });
    document.addEventListener("pointerdown", function (e) { pt(e.clientX, e.clientY); }, { passive: true });
    document.addEventListener("mousedown", function (e) { pt(e.clientX, e.clientY); }, { passive: true });
    document.addEventListener("touchstart", function (e) {
      var t = e.touches && e.touches[0];
      if (t) pt(t.clientX, t.clientY);
    }, { passive: true });
    document.addEventListener("touchmove", function (e) {
      var t = e.touches && e.touches[0];
      if (t) pt(t.clientX, t.clientY);
    }, { passive: true });
    document.addEventListener("keydown", function () { keys++; }, { passive: true });
    document.addEventListener("visibilitychange", function () { if (document.hidden) visible = false; });
    return function snapshot() {
      return {
        points: points.slice(-120),
        keys: keys,
        visible: visible,
        duration_ms: Date.now() - started,
        time_on_page_ms: Math.round(performance.now()),
        webdriver: !!navigator.webdriver,
        ua: navigator.userAgent,
        lang: (navigator.languages || []).join(","),
        platform: navigator.platform || "",
        touch: ("ontouchstart" in window) ? 1 : 0,
        screen: screen.width + "x" + screen.height,
        tz: (Intl.DateTimeFormat().resolvedOptions().timeZone || "")
      };
    };
  }

  function ask(host, question) {
    return new Promise(function (resolve) {
      var row = document.createElement("div");
      row.className = "sg-ask";
      row.innerHTML = '<input type="text" inputmode="numeric" autocomplete="off" placeholder="answer">' +
                      '<button type="button">OK</button>';
      host.appendChild(row);
      var inp = row.querySelector("input");
      inp.setAttribute("aria-label", "Answer " + question);
      inp.focus();
      function done() { var v = inp.value.trim(); if (v) resolve(v); }
      row.querySelector("button").addEventListener("click", done);
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") done(); });
    });
  }


  function styles() {
    if (document.getElementById("stew-guard-css")) return;
    var st = document.createElement("style");
    st.id = "stew-guard-css";
    st.textContent =
      ".stew-guard-box{border:1px solid #d9d9d9;border-radius:8px;padding:12px 14px;background:#fff;" +
      "font:14px/1.4 Inter,system-ui,sans-serif;color:#0a0a0a;max-width:320px}" +
      ".stew-guard-box .sg-btn{display:flex;align-items:center;gap:10px;width:100%;background:none;border:0;" +
      "padding:0;cursor:pointer;font:inherit;text-align:left}" +
      ".stew-guard-box .sg-mark{width:18px;height:18px;border:1.5px solid #8f8f8f;border-radius:4px;flex:0 0 auto}" +
      ".stew-guard-box.sg-ok .sg-mark{background:#0a0a0a;border-color:#0a0a0a}" +
      ".stew-guard-box .sg-note{margin-top:8px;font-size:11px;color:#6b6b6b}" +
      ".stew-guard-box .sg-ask{display:flex;gap:6px;margin-top:10px}" +
      ".stew-guard-box .sg-ask input{flex:1;min-width:0;border:1px solid #d9d9d9;border-radius:6px;padding:6px 8px;font:inherit}" +
      ".stew-guard-box .sg-ask button{border:1px solid #0a0a0a;background:#0a0a0a;color:#fff;border-radius:6px;padding:6px 12px;font:inherit;cursor:pointer}" +
      ".stew-guard-box.sg-fail{border-color:#c0392b}" +
      "@media (prefers-color-scheme:dark){.stew-guard-box{background:#0a0a0a;color:#fafafa;border-color:#2a2a2a}" +
      ".stew-guard-box .sg-mark{border-color:#7a7a7a}.stew-guard-box.sg-ok .sg-mark{background:#fafafa;border-color:#fafafa}" +
      ".stew-guard-box .sg-ask input{background:#111;border-color:#2a2a2a;color:#fafafa}" +
      ".stew-guard-box .sg-ask button{background:#fafafa;color:#0a0a0a;border-color:#fafafa}}";
    document.head.appendChild(st);
  }

  function mount(host) {
    if (host.dataset.stewMounted) return;
    host.dataset.stewMounted = "1";
    styles();
    var key = host.getAttribute("data-sitekey") || host.getAttribute("data-site-key") || SITE;
    var snap = collector();
    host.className = (host.className + " stew-guard-box").trim();
    host.innerHTML = '<button type="button" class="sg-btn">' +
      '<span class="sg-mark"></span><span class="sg-label">I am human</span></button>' +
      '<div class="sg-note">Protected by Stew Guard</div>';
    var btn = host.querySelector(".sg-btn"), label = host.querySelector(".sg-label");
    var input = document.createElement("input");
    input.type = "hidden";
    input.name = "stew_pass";
    host.appendChild(input);

    btn.addEventListener("click", function () {
      if (!key) { label.textContent = "Missing data-sitekey"; return; }
      btn.disabled = true;
      label.textContent = "Checking your browser...";
      fetch(API + "/v1/guard/captcha/issue", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ site_key: key, origin: location.origin })
      }).then(function (r) {
        return r.json().then(function (body) {
          if (!r.ok) throw new Error(body.detail || "Could not start the check");
          return body;
        });
      }).then(function (ch) {
        label.textContent = ch.question + " = ?";
        return ask(host, ch.question).then(function (answer) {
          label.textContent = "Verifying...";
          var nonce = solve(ch.pow.seed, ch.pow.difficulty);
          return fetch(API + "/v1/guard/captcha/verify", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              site_key: key, challenge_id: ch.challenge_id,
              answer: String(answer), pow_nonce: nonce, signals: snap()
            })
          }).then(function (v) {
            return v.json().then(function (out) {
              if (!v.ok) throw new Error(out.detail || "Verification failed");
              if (!out.ok) throw new Error(out.reason || "Not verified");
              input.value = out.pass_token;
              host.classList.add("sg-ok");
              label.textContent = "Verified";
              host.dispatchEvent(new CustomEvent("stewguard:pass", {
                bubbles: true, detail: { pass_token: out.pass_token, expires: out.expires }
              }));
            });
          });
        });
      }).catch(function (err) {
        btn.disabled = false;
        label.textContent = "Try again";
        host.classList.add("sg-fail");
        host.dispatchEvent(new CustomEvent("stewguard:fail", {
          bubbles: true, detail: { error: String(err.message || err) }
        }));
      });
    });
  }

  function boot() {
    var hosts = document.querySelectorAll("[data-stew-guard], .stew-guard");
    for (var i = 0; i < hosts.length; i++) mount(hosts[i]);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.StewGuard = { api: API, mount: mount, boot: boot, version: "2.0.0" };
})();
