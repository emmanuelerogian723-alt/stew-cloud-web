/* Stew Guard CAPTCHA widget: drop this on any page, no dependencies.
   <div class="stew-guard" data-site-key="stg_..."></div> then <script src="https://stew-cloud.vercel.app/guard.js"></script> */
(function () {
  var API = (window.STEW_GUARD_API || "https://stew-cloud.vercel.app/api");
  var css = document.createElement("style");
  css.textContent = `
  .stew-guard{--sg-ink:#111;--sg-line:#e6e2d6;font:500 14px/1.4 ui-sans-serif,system-ui;display:inline-block}
  .sg-box{position:relative;width:320px;padding:16px 16px 14px;border-radius:16px;background:#fff;border:1px solid var(--sg-line);
    box-shadow:0 1px 2px rgba(16,16,12,.06),0 18px 40px -24px rgba(16,16,12,.35);overflow:hidden;transition:.25s}
  .sg-box:before{content:"";position:absolute;inset:-40% -10% auto;height:120px;
    background:radial-gradient(60% 60% at 30% 0%,rgba(255,228,92,.55),transparent 70%);pointer-events:none}
  .sg-3d{width:44px;height:44px;border-radius:12px;position:relative;transform-style:preserve-3d;transform:rotateX(18deg) rotateY(-18deg);
    background:linear-gradient(145deg,#ffe45c,#f7c948);box-shadow:0 10px 18px -10px rgba(180,140,0,.8),inset 0 1px 0 rgba(255,255,255,.8);
    display:flex;align-items:center;justify-content:center;font-weight:800;color:#3a2f00;transition:transform .4s}
  .sg-box:hover .sg-3d{transform:rotateX(0) rotateY(0)}
  .sg-row{display:flex;gap:12px;align-items:center}
  .sg-title{font-weight:700;font-size:13.5px;letter-spacing:-.01em}
  .sg-sub{color:#6b6a63;font-size:11.5px}
  .sg-q{margin-top:12px;display:flex;gap:8px;align-items:center}
  .sg-q input{flex:1;border:1px solid var(--sg-line);border-radius:10px;padding:9px 11px;font:inherit;background:#faf8f1;outline:0}
  .sg-q input:focus{border-color:#111;background:#fff}
  .sg-q button{border:0;background:#111;color:#fff;border-radius:10px;padding:9px 14px;font:600 12.5px inherit;cursor:pointer}
  .sg-ok{display:none;color:#0a7a43;font-weight:600;font-size:12.5px;margin-top:10px}
  .sg-bad{display:none;color:#b42318;font-weight:600;font-size:12.5px;margin-top:10px}
  .sg-foot{display:flex;justify-content:space-between;margin-top:12px;color:#9b9a92;font-size:10.5px;letter-spacing:.03em;text-transform:uppercase}`;
  document.head.appendChild(css);

  function build(el) {
    var siteKey = el.getAttribute("data-site-key") || "";
    el.innerHTML = `<div class="sg-box">
      <div class="sg-row"><div class="sg-3d">S</div>
        <div><div class="sg-title">Stew Guard</div><div class="sg-sub">One quick check, then you are in</div></div></div>
      <div class="sg-q"><input placeholder="Loading…" disabled><button disabled>Verify</button></div>
      <div class="sg-ok">Verified. Carry on.</div>
      <div class="sg-bad"></div>
      <div class="sg-foot"><span>Protected by Stew Guard</span><span>v1</span></div></div>`;
    var input = el.querySelector("input"), btn = el.querySelector("button");
    var ok = el.querySelector(".sg-ok"), bad = el.querySelector(".sg-bad");
    var token = "";
    fetch(API + "/v1/guard/captcha/issue", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ site_key: siteKey, origin: location.origin }) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d.token) throw new Error(d.detail || "No challenge");
        token = d.token; input.placeholder = d.question + " = ?"; input.disabled = false; btn.disabled = false;
        input.focus();
      })
      .catch(function (e) { bad.style.display = "block"; bad.textContent = e.message; });
    btn.onclick = function () {
      fetch(API + "/v1/guard/captcha/verify", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ site_key: siteKey, token: token, answer: input.value }) })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d.ok) { ok.style.display = "block"; bad.style.display = "none"; el.setAttribute("data-pass-token", d.pass_token); }
          else { bad.style.display = "block"; bad.textContent = d.detail || "Wrong answer, try again"; }
        })
        .catch(function (e) { bad.style.display = "block"; bad.textContent = e.message; });
    };
  }
  function boot() { document.querySelectorAll(".stew-guard:not([data-ready])").forEach(function (el) { el.setAttribute("data-ready", "1"); build(el); }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.StewGuard = { boot: boot };
})();
