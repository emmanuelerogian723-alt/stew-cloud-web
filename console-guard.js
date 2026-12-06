/* Stew Guard dashboard: scans, findings, blocked events and the CAPTCHA demo. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const token = () => localStorage.getItem("stew_token") || "";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  async function api(path, opts = {}) {
    const r = await fetch("/api" + path, { method: opts.method || "GET", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = { detail: t.slice(0, 160) }; }
    if (!r.ok) throw new Error(j.detail || ("HTTP " + r.status));
    return j;
  }
  const css = `<style>
  .gd-hero{display:grid;grid-template-columns:220px 1fr;gap:18px;align-items:center;border:1px solid var(--line);border-radius:16px;padding:20px;background:linear-gradient(120deg,#fffdf3,#fff)}
  .gd-ring{width:180px;height:180px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 34px/1 ui-sans-serif;letter-spacing:-.03em}
  .gd-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
  .gd-kpi{border:1px solid var(--line);border-radius:12px;padding:14px;background:#fff}
  .gd-kpi b{display:block;font-size:24px;letter-spacing:-.02em}
  .gd-kpi span{font-size:11.5px;color:var(--tx-3)}
  .gd-grid{display:grid;grid-template-columns:1.1fr .9fr;gap:14px;margin-top:14px}
  .sev{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;padding:2px 8px;border-radius:999px}
  .sev.critical{background:#fde8e6;color:#b42318}.sev.high{background:#fff1e0;color:#a15c00}
  .sev.medium{background:#fff8db;color:#8a6100}.sev.low{background:#eef2f5;color:#556}
  .gd-row{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;border-bottom:1px solid #f2efe6;padding:9px 0;font-size:12.5px}
  @media(max-width:900px){.gd-hero{grid-template-columns:1fr}.gd-grid{grid-template-columns:1fr}.gd-kpis{grid-template-columns:1fr}}
  </style>`;
  document.head.insertAdjacentHTML("beforeend", css);

  const html = `
  <div class="phead"><div><h1>Stew Guard</h1><p>The security engineer that reads your code, checks your packages and watches for attacks. Use it from the console, the API, or drop the CAPTCHA on any site.</p></div>
    <div class="acts"><button class="btn btn-sm" id="gd-refresh">Refresh</button></div></div>
  <div class="gd-hero">
    <div class="gd-ring" id="gd-ring">—</div>
    <div><div class="gd-kpis" id="gd-kpis"></div>
      <p class="sub" style="font-size:12px;color:var(--tx-3);margin:12px 0 0" id="gd-note">Score is the average safety of your recent scans. 100 means nothing found.</p></div>
  </div>
  <div class="gd-grid">
    <div class="card"><div class="card-h"><h2>Scan something</h2></div><div class="card-b">
      <div class="field"><label for="gd-kind">What to scan</label>
        <select id="gd-kind"><option value="code">Source code</option><option value="package">Package (PyPI, checked against OSV)</option><option value="url">URL / link</option></select></div>
      <div class="field"><label for="gd-in" id="gd-label">Paste code</label>
        <textarea id="gd-in" rows="6" class="input" placeholder="paste a file or snippet"></textarea></div>
      <button class="btn btn-primary" id="gd-scan">Run scan</button>
      <div id="gd-out" style="margin-top:12px"></div>
    </div></div>
    <div>
      <div class="card"><div class="card-h"><h2>CAPTCHA</h2><span class="dim">drop-in widget</span></div><div class="card-b">
        <div id="gd-captcha"></div>
        <p class="sub" style="font-size:11.5px;color:var(--tx-3);margin:12px 0 0">Site key</p>
        <code id="gd-sitekey" style="font-size:11.5px">loading…</code>
        <p class="sub" style="font-size:11.5px;color:var(--tx-3);margin:10px 0 0">Add to any page</p>
        <pre style="background:#faf8f1;border:1px solid var(--line);border-radius:10px;padding:10px;font-size:11px;white-space:pre-wrap">&lt;div class="stew-guard" data-site-key="YOUR_KEY"&gt;&lt;/div&gt;
&lt;script src="https://stew-cloud.vercel.app/guard.js"&gt;&lt;/script&gt;</pre>
      </div></div>
      <div class="card" style="margin-top:12px"><div class="card-h"><h2>Recent detections</h2></div><div class="card-b" id="gd-recent"></div></div>
    </div>
  </div>`;

  let ready = false;
  function section() {
    if (ready) return; ready = true;
    const s = document.createElement("section");
    s.className = "view"; s.id = "v-guard"; s.hidden = true; s.innerHTML = html;
    ($("main") || document.body).appendChild(s);
    const nav = $("#nav");
    if (nav && !nav.querySelector('[data-view="guard"]')) {
      nav.insertAdjacentHTML("beforeend", `<a class="nav-item" data-view="guard"><svg><use href="#i-net"/></svg> Guard</a>`);
    }
    wire();
  }

  function ring(score) {
    const col = score >= 85 ? "#0a7a43" : score >= 60 ? "#a15c00" : "#b42318";
    const el = $("#gd-ring");
    el.textContent = score;
    el.style.background = `conic-gradient(${col} ${score * 3.6}deg, #f1efe6 0)`;
    el.style.boxShadow = "inset 0 0 0 14px #fff";
  }

  async function wire() {
    const kindSel = $("#gd-kind"), inp = $("#gd-in"), lbl = $("#gd-label");
    kindSel.onchange = () => {
      const k = kindSel.value;
      lbl.textContent = k === "code" ? "Paste code" : k === "package" ? "Package name, optionally with @version" : "URL";
      inp.rows = k === "code" ? 6 : 1;
      inp.placeholder = k === "code" ? "paste a file or snippet" : k === "package" ? "requests@2.19.0" : "https://example.com/login";
    };
    $("#gd-scan").onclick = async () => {
      const out = $("#gd-out"); out.innerHTML = "Scanning…";
      try {
        let r;
        if (kindSel.value === "code") r = await api("/v1/guard/scan/code", { method: "POST", body: { code: inp.value, name: "console" } });
        else if (kindSel.value === "package") { const [p, v] = inp.value.split("@"); r = await api("/v1/guard/scan/package", { method: "POST", body: { package: p.trim(), version: (v || "").trim() } }); }
        else r = await api("/v1/guard/scan/url", { method: "POST", body: { url: inp.value.trim() } });
        out.innerHTML = `<div style="margin-bottom:8px"><b>Score ${r.score}</b> · ${r.count} finding(s)</div>` +
          (r.findings || []).map((f) => `<div class="gd-row"><div><span class="sev ${f.severity}">${f.severity}</span> <b>${esc(f.rule)}</b><div class="sub" style="color:var(--tx-3)">${esc(f.why)}${f.line ? " · line " + f.line : ""}</div></div><code style="font-size:11px">${esc(f.match || "")}</code></div>`).join("");
        load();
      } catch (e) { out.innerHTML = `<span style="color:#b42318">${esc(e.message)}</span>`; }
    };
    async function load() {
      try {
        const d = await api("/v1/guard/summary");
        ring(d.score || 100);
        $("#gd-kpis").innerHTML = `
          <div class="gd-kpi"><b>${d.counts.findings}</b><span>Findings</span></div>
          <div class="gd-kpi"><b>${d.blocked_24h}</b><span>Blocked, 24h</span></div>
          <div class="gd-kpi"><b>${(d.scans || []).length}</b><span>Scans</span></div>`;
        $("#gd-recent").innerHTML = (d.recent || []).length
          ? d.recent.map((e) => `<div class="gd-row"><div><span class="sev ${esc(e.severity)}">${esc(e.severity)}</span> <b>${esc(e.kind)}</b><div class="sub" style="color:var(--tx-3)">${esc(e.path || e.detail || "")} ${e.ip ? "· " + esc(e.ip) : ""}</div></div></div>`).join("")
          : `<p class="sub" style="font-size:12px;color:var(--tx-3)">Nothing detected yet. Scans and attack events appear here.</p>`;
      } catch (e) { /* console session required */ }
      try {
        const k = await api("/v1/guard/site-key");
        $("#gd-sitekey").textContent = k.site_key;
        const host = document.createElement("div");
        host.className = "stew-guard"; host.setAttribute("data-site-key", k.site_key);
        $("#gd-captcha").innerHTML = ""; $("#gd-captcha").appendChild(host);
        if (window.StewGuard) window.StewGuard.boot();
        else {
          const s = document.createElement("script"); s.src = "/guard.js"; s.onload = () => window.StewGuard && window.StewGuard.boot();
          document.body.appendChild(s);
        }
      } catch (e) {}
    }
    $("#gd-refresh").onclick = load;
    load();
  }

  function sync() {
    const v = (location.hash || "").replace("#", "");
    if (v !== "guard") return;
    section();
    setTimeout(() => {
      document.querySelectorAll(".view").forEach((s) => (s.hidden = s.id !== "v-guard"));
      document.querySelectorAll(".nav-item[data-view]").forEach((n) => n.classList.toggle("on", n.dataset.view === "guard"));
      const c = $("#crumb"); if (c) c.textContent = "Stew Guard";
      const sb = $("#sb"); if (sb) sb.classList.remove("open");
    }, 40);
  }
  window.addEventListener("hashchange", sync);
  window.addEventListener("load", () => setTimeout(sync, 1300));
  document.addEventListener("click", (e) => { if (e.target.closest(".nav-item[data-view]")) setTimeout(sync, 60); });
})();
