/* Stew Guard CAPTCHA: a 3D gate that reads the human, not just the answer.
   <div class="stew-guard" data-site-key="stg_..."></div>
   <script src="https://stew-cloud.vercel.app/guard.js" defer></script> */
(function () {
  const API = "/api/v1/guard";
  const css = `
  .sg-wrap{perspective:900px;display:inline-block;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
  .sg-card{position:relative;width:340px;padding:18px 18px 14px;border-radius:20px;background:linear-gradient(160deg,#fffdf5 0%,#fff 46%,#fff8e1 100%);
    border:1px solid rgba(20,18,10,.10);box-shadow:0 22px 44px -22px rgba(24,20,8,.45),0 2px 6px rgba(24,20,8,.06),inset 0 1px 0 #fff;
    transform:rotateX(6deg) rotateY(-7deg) translateZ(0);transition:transform .45s cubic-bezier(.2,.8,.2,1),box-shadow .45s;will-change:transform}
  .sg-wrap:hover .sg-card{transform:rotateX(0) rotateY(0)}
  .sg-top{display:flex;align-items:center;gap:12px}
  .sg-cube{width:46px;height:46px;border-radius:12px;flex:0 0 auto;position:relative;
    background:conic-gradient(from 210deg,#ffe680,#ffd11a,#f5b800,#ffe680);
    box-shadow:0 10px 18px -8px rgba(214,158,0,.85),inset 0 2px 4px rgba(255,255,255,.9),inset 0 -6px 12px rgba(160,110,0,.35);
    display:grid;place-items:center;transform:rotate(-8deg)}
  .sg-cube span{font-weight:800;font-size:22px;color:#2a2205;text-shadow:0 1px 0 rgba(255,255,255,.6);transform:rotate(8deg)}
  .sg-title{font-size:14.5px;font-weight:700;color:#171512;letter-spacing:-.01em}
  .sg-sub{font-size:11.5px;color:#7a7568;margin-top:2px}
  .sg-body{margin-top:14px;display:none}
  .sg-row{display:flex;gap:8px;align-items:center}
  .sg-q{font-variant-numeric:tabular-nums;font-size:13px;color:#3a3529;background:#fffdf2;border:1px solid #eee3bd;border-radius:10px;padding:9px 11px;white-space:nowrap}
  .sg-in{flex:1;min-width:0;border:1px solid #e3ddc9;background:#fff;border-radius:10px;padding:9px 11px;font-size:13px;color:#171512;outline:none}
  .sg-in:focus{border-color:#e0b800;box-shadow:0 0 0 3px rgba(255,209,26,.28)}
  .sg-go{margin-top:10px;width:100%;border:0;border-radius:12px;padding:11px;font-size:13.5px;font-weight:700;color:#fff;cursor:pointer;
    background:linear-gradient(180deg,#26231c,#141210);box-shadow:0 8px 18px -10px rgba(0,0,0,.8)}
  .sg-go:active{transform:translateY(1px)}
  .sg-foot{display:flex;align-items:center;justify-content:space-between;margin-top:12px;font-size:10px;letter-spacing:.09em;text-transform:uppercase;color:#9c9686}
  .sg-bar{height:3px;border-radius:3px;background:#efe9d6;overflow:hidden;margin-top:12px}
  .sg-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ffd11a,#f5b800);transition:width .35s}
  .sg-ok .sg-cube{background:conic-gradient(from 210deg,#d8f5d0,#6ed17a,#2f9e4f,#d8f5d0)}
  .sg-ok .sg-title{color:#1f7a3f}
  .sg-msg{margin-top:8px;font-size:11.5px;color:#a33}
  `;
  function el(t, c, h) { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
  async function post(path, body) {
    const r = await fetch(API + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.detail || "request failed");
    return j;
  }
  function mount(host) {
    const key = host.dataset.siteKey || ""; if (!key) return;
    if (!document.getElementById("sg-css")) { const s = el("style"); s.id = "sg-css"; s.textContent = css; document.head.appendChild(s); }
    host.innerHTML = "";
    const wrap = el("div", "sg-wrap"); const card = el("div", "sg-card");
    card.innerHTML = `<div class="sg-top"><div class="sg-cube"><span>S</span></div>
      <div><div class="sg-title">Stew Guard</div><div class="sg-sub">One quick check, then you are in</div></div></div>
      <div class="sg-body"><div class="sg-row"><div class="sg-q">…</div><input class="sg-in" placeholder="answer" inputmode="numeric"></div>
      <button class="sg-go">Verify</button><div class="sg-msg"></div></div>
      <div class="sg-bar"><i></i></div>
      <div class="sg-foot"><span>Protected by Stew Guard</span><span>v1</span></div>`;
    wrap.appendChild(card); host.appendChild(wrap);
    const bar = card.querySelector(".sg-bar i"), body = card.querySelector(".sg-body"), q = card.querySelector(".sg-q"),
      inp = card.querySelector(".sg-in"), msg = card.querySelector(".sg-msg"), go = card.querySelector(".sg-go");
    const pts = []; let t0 = 0, token = null;
    const track = (e) => { if (!t0) t0 = performance.now(); const r = card.getBoundingClientRect();
      pts.push([Math.round(e.clientX - r.left), Math.round(e.clientY - r.top)]); if (pts.length > 80) pts.shift(); };
    card.addEventListener("pointermove", track, { passive: true });
    card.addEventListener("pointerdown", track, { passive: true });
    card.addEventListener("click", async (e) => {
      if (e.target.closest(".sg-go") || inp.value) return;
      if (token) return;
      bar.style.width = "45%";
      try {
        const c = await post("/captcha/issue", { site_key: key });
        token = c.token; q.textContent = c.question; body.style.display = "block"; inp.focus(); bar.style.width = "70%";
      } catch (err) { msg.textContent = err.message; bar.style.width = "0"; }
    });
    go.addEventListener("click", async () => {
      msg.textContent = "";
      if (!token) { card.click(); return; }
      go.disabled = true; go.textContent = "Checking…"; bar.style.width = "88%";
      try {
        const out = await post("/captcha/verify", { site_key: key, token, answer: inp.value.trim(),
          signals: { ua: navigator.userAgent, headers: { "accept-language": navigator.language || "", "sec-fetch-mode": "cors" },
            points: pts, duration_ms: Math.round(performance.now() - (t0 || performance.now())) } });
        if (!out.ok) { msg.textContent = out.reason || "try again"; go.disabled = false; go.textContent = "Verify"; bar.style.width = "60%"; token = null; return; }
        bar.style.width = "100%"; card.classList.add("sg-ok"); card.querySelector(".sg-title").textContent = "Verified";
        card.querySelector(".sg-sub").textContent = out.verdict === "suspicious" ? "Passed with a note" : "Human confirmed";
        body.style.display = "none";
        const f = el("input"); f.type = "hidden"; f.name = "stew-guard-token"; f.value = out.pass_token; host.appendChild(f);
        host.dataset.token = out.pass_token;
        host.dispatchEvent(new CustomEvent("stewguard:passed", { bubbles: true, detail: out }));
      } catch (err) { msg.textContent = err.message; go.disabled = false; go.textContent = "Verify"; bar.style.width = "60%"; }
    });
  }
  function boot() { document.querySelectorAll(".stew-guard").forEach((h) => { if (!h.dataset.done) { h.dataset.done = "1"; mount(h); } }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.StewGuard = { mount, refresh: boot };
})();
