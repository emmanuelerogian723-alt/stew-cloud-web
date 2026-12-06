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
  let css = `<style>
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
  .gd-meter{height:6px;border-radius:99px;background:#f1efe6;overflow:hidden;margin:8px 0 10px}
  .gd-meter i{display:block;height:100%;border-radius:99px}
  .gd-chip{display:inline-block;font-size:10.5px;padding:2px 7px;border-radius:99px;border:1px solid var(--line);color:var(--tx-3);text-transform:uppercase;letter-spacing:.04em}
  .gd-chip.dc{border-color:#e6d7b8;color:#8a5a00;background:#fff9ea}
  .gd-chip.mobile{border-color:#cfe3d5;color:#0a7a43;background:#f2fbf5}
  .gd-chip.anon{border-color:#f0cfd2;color:#b42318;background:#fdf3f4}
  .gd-kv{display:grid;grid-template-columns:88px 1fr;gap:6px 10px;font-size:12.5px;margin-top:8px}
  .gd-kv span{color:var(--tx-3);font-size:11.5px}
  @media(max-width:900px){.gd-hero{grid-template-columns:1fr}.gd-grid{grid-template-columns:1fr}.gd-kpis{grid-template-columns:1fr}}
  </style>`;

  css += `
  .gd-rep{display:flex;gap:12px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:10px;background:#fffdf7}
  .gd-score{width:52px;height:52px;border-radius:50%;display:grid;place-items:center;font:700 18px/1 ui-sans-serif;border:1px solid var(--line);background:#fff}
  .gd-find{border:1px solid var(--line);border-radius:10px;padding:10px;margin-bottom:8px;background:#fff}
  .gd-sev{color:#fff;font:600 10px/1 ui-monospace,Menlo,monospace;padding:4px 6px;border-radius:6px;text-transform:uppercase;margin-right:6px}
  .gd-cwe{font:500 10.5px ui-monospace,Menlo,monospace;color:var(--tx-3);border:1px solid var(--line);border-radius:6px;padding:3px 5px;margin-left:6px}
  .gd-ev{background:#faf8f1;border:1px solid var(--line);border-radius:8px;padding:8px;font:11.5px ui-monospace,Menlo,monospace;white-space:pre-wrap;margin:8px 0;overflow:auto}
  .gd-fileh{font:600 12px ui-monospace,Menlo,monospace;color:var(--tx-3);margin:12px 0 6px}`;
  document.head.insertAdjacentHTML("beforeend", css);

  const html = `
  <div class="phead"><div><h1>Stew Guard</h1><p>The security engineer that reads your code, checks your packages and watches for attacks. Use it from the console, the API, or drop the CAPTCHA on any site.</p></div>
    <div class="acts"><button class="btn btn-sm" id="gd-refresh">Refresh</button></div></div>
  <div class="gd-hero">
    <div class="gd-ring" id="gd-ring">—</div>
    <div><div class="gd-kpis" id="gd-kpis"></div>
      <p class="sub" style="font-size:12px;color:var(--tx-3);margin:12px 0 0" id="gd-note">Score is the average safety of your recent scans. 100 means nothing found.</p></div>
  </div>
  <div class="gd-grid" style="grid-template-columns:1fr 1fr;margin-top:14px">
    <div class="card"><div class="card-h"><h2>IP &amp; ASN intelligence</h2><span class="dim">no key required</span></div>
      <div class="card-b">
        <div class="field"><label for="gd-ip">Inspect an address</label>
          <div class="row"><input id="gd-ip" class="input" placeholder="102.89.33.1" style="flex:1">
            <button class="btn btn-primary" id="gd-ip-go">Look up</button></div></div>
        <div id="gd-ip-out"><p class="sub" style="font-size:12px;color:var(--tx-3);margin:6px 0 0">ASN, network type, anonymiser status and whether the address is blocked. The same lookup runs on every CAPTCHA verification.</p></div>
      </div></div>
    <div class="card"><div class="card-h"><h2>Threats</h2><span class="dim" id="gd-th-window">7 days</span></div>
      <div class="card-b" id="gd-threats"><p class="sub" style="font-size:12px;color:var(--tx-3)">Loading…</p></div></div>
  </div>
  <div class="card" style="margin-top:14px"><div class="card-h"><h2>Blocklist</h2><span class="dim">refused before any puzzle is shown</span></div>
    <div class="card-b" id="gd-blocks"><p class="sub" style="font-size:12px;color:var(--tx-3)">Loading…</p></div></div>

  <div class="gd-grid">
    <div class="card"><div class="card-h"><h2>Scan something</h2></div><div class="card-b">
      <div class="field"><label for="gd-kind">What to scan</label>
        <select id="gd-kind"><option value="code">Source code</option><option value="ai">AI security review</option><option value="upload">Upload a file</option><option value="link">Link to code (GitHub, GitLab)</option><option value="package">Package (PyPI or npm, checked against OSV)</option><option value="url">URL / link safety</option></select></div>
      <div class="field"><label for="gd-in" id="gd-label">Paste code</label>
        <textarea id="gd-in" rows="6" class="input" placeholder="paste a file or snippet"></textarea></div>
      <input type="file" id="gd-file" style="display:none" accept=".py,.js,.ts,.tsx,.jsx,.go,.rb,.php,.java,.cs,.rs,.sh,.sql,.yml,.yaml,.json,.txt,.env">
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

    // the router only binds the links it created, so this panel shows itself
    const link = nav && nav.querySelector('[data-view="guard"]');
    function showSelf(e) {
      if (e) e.preventDefault();
      document.querySelectorAll(".view").forEach((v) => { v.hidden = v.id !== "v-guard"; });
      document.querySelectorAll(".nav-item").forEach((n) => n.classList.toggle("on", n.getAttribute("data-view") === "guard"));
      if (location.hash !== "#guard") history.replaceState(null, "", "#guard");
      window.scrollTo(0, 0);
    }
    if (link) link.addEventListener("click", showSelf);
    if (location.hash === "#guard") setTimeout(showSelf, 0);
  }

  function ring(score) {
    const col = score >= 85 ? "#0a7a43" : score >= 60 ? "#a15c00" : "#b42318";
    const el = $("#gd-ring");
    el.textContent = score;
    el.style.background = `conic-gradient(${col} ${score * 3.6}deg, #f1efe6 0)`;
    el.style.boxShadow = "inset 0 0 0 14px #fff";
  }


  const SEV = { critical: "#b42318", high: "#c2410c", medium: "#a15c00", low: "#3f3f46" };

  function renderStatic(d) {
    if (!d) return "";
    const fs = (d.findings || []).map((f) =>
      `<div class="gd-find"><b>${esc(f.id || f.kind || "finding")}</b> <span class="dim">line ${esc(f.line || "?")}</span>
        <div class="sub" style="font:11.5px ui-monospace,Menlo,monospace">${esc(f.match || f.text || "")}</div></div>`).join("");
    return `<div class="gd-rep"><div class="gd-score">${esc(d.score)}</div><div><b>Static scan</b>
      <div class="sub">${(d.findings || []).length} findings</div></div></div>${fs}`;
  }

  function renderAiBlock(a) {
    if (!a) return "";
    const fs = (a.findings || []).map((f) => {
      const col = SEV[f.severity] || SEV.medium;
      return `<div class="gd-find">
        <div><span class="gd-sev" style="background:${col}">${esc(f.severity)}</span>
          <b>${esc(f.title)}</b> <span class="dim">line ${esc(f.line || "?")}</span>
          ${f.cwe ? `<span class="gd-cwe">${esc(f.cwe)}</span>` : ""}</div>
        ${f.evidence ? `<pre class="gd-ev">${esc(f.evidence)}</pre>` : ""}
        <div class="sub"><b>Why</b> ${esc(f.why)}</div>
        <div class="sub"><b>Fix</b> ${esc(f.fix)}</div>
      </div>`;
    }).join("");
    const model = a.model ? `<span class="gd-cwe">${esc(a.model.split("/").pop())}</span>` : "";
    return `<div class="gd-rep"><div class="gd-score">${a.score == null ? "—" : esc(a.score)}</div>
      <div><b>AI review</b> ${model}<div class="sub">${esc(a.summary || "")}</div></div></div>${fs}`;
  }

  function renderAi(out, r) {
    if (r.files) {
      out.innerHTML = `<div class="sub" style="margin-bottom:8px">${esc(r.source)} · ${r.findings} findings across ${r.files.length} files</div>`
        + r.files.map((f) => `<div class="gd-fileh">${esc(f.name)}</div>` + renderAiBlock(f)).join("");
      return;
    }
    out.innerHTML = renderAiBlock(r);
  }

  async function wire() {
    const kindSel = $("#gd-kind"), inp = $("#gd-in"), lbl = $("#gd-label");
    kindSel.onchange = () => {
      const k = kindSel.value;
      const map = {
        code: ["Paste code", 6, "paste a file or snippet"],
        ai: ["Paste code for the AI reviewer", 8, "the model reads it and quotes what it finds"],
        upload: ["Choose a file", 1, "pick a source file with the button above"],
        link: ["Link to code", 1, "https://github.com/user/repo or a file URL"],
        package: ["Package name", 1, "lodash@4.17.15 or requests@2.19.0"],
        url: ["URL to check", 1, "https://example.com/login"]
      };
      const m = map[k] || map.code;
      lbl.textContent = m[0]; inp.rows = m[1]; inp.placeholder = m[2];
      inp.style.display = (k === "upload") ? "none" : "";
      if (k === "upload") { $("#gd-file").click(); }
    };
    $("#gd-scan").onclick = async () => {
      const out = $("#gd-out"); out.innerHTML = "Scanning…";
      try {
        let r;
        if (kindSel.value === "ai") {
          r = await api("/v1/guard/scan/ai", { method: "POST", body: { code: inp.value, name: "console" } });
          return renderAi(out, r);
        }
        if (kindSel.value === "link") {
          r = await api("/v1/guard/scan/ai", { method: "POST", body: { url: inp.value.trim() } });
          return renderAi(out, r);
        }
        if (kindSel.value === "upload") {
          const f = $("#gd-file").files && $("#gd-file").files[0];
          if (!f) { out.innerHTML = "Pick a file first."; return; }
          const fd = new FormData(); fd.append("file", f);
          const tk = localStorage.getItem("stew_token") || "";
          const res = await fetch("/api/v1/guard/scan/upload", { method: "POST", headers: { authorization: "Bearer " + tk }, body: fd });
          const j = await res.json();
          if (!res.ok) throw new Error(j.detail || "Upload failed");
          out.innerHTML = renderStatic(j.static) + renderAiBlock(j.ai);
          return;
        }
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
    // ── IP and ASN intelligence
    function repClass(c) {
      if (c === "anonymizer") return "anon";
      if (c === "datacenter") return "dc";
      if (c === "mobile" || c === "residential") return "mobile";
      return "";
    }
    function riskColour(r) { return r >= 70 ? "#b42318" : r >= 35 ? "#a15c00" : "#0a7a43"; }
    function renderRep(d) {
      const out = $("#gd-ip-out");
      if (!d || d.ok === false) { out.innerHTML = `<span style="color:#b42318;font-size:12.5px">${esc(d && d.error ? d.error : "lookup failed")}</span>`; return; }
      const r = d.risk || 0;
      const rows = [
        ["ASN", d.asn ? "AS" + d.asn : "unknown"],
        ["Network", d.org || d.isp || "unknown"],
        ["Location", [d.city, d.country].filter(Boolean).join(", ") || "unknown"],
        ["Blocked", d.blocked ? "yes" : "no"],
      ].map(([k, v]) => `<span>${k}</span><b>${esc(String(v))}</b>`).join("");
      out.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;margin-top:4px">
          <b style="font-size:20px;letter-spacing:-.02em">${r}</b><span class="sub" style="font-size:11.5px;color:var(--tx-3)">risk</span>
          <span class="gd-chip ${repClass(d.classification)}">${esc(d.classification || "unknown")}</span></div>
        <div class="gd-meter"><i style="width:${r}%;background:${riskColour(r)}"></i></div>
        <div class="gd-kv">${rows}</div>
        ${(d.reasons || []).length ? `<div style="margin-top:10px;font-size:12px;color:var(--tx-2)">${d.reasons.map((x) => "• " + esc(x)).join("<br>")}</div>` : ""}
        <div class="row" style="margin-top:12px">
          <button class="btn btn-sm" id="gd-ip-toggle">${d.blocked ? "Unblock" : "Block this address"}</button>
          <button class="btn btn-sm" id="gd-ip-refresh">Re-check</button></div>`;
      $("#gd-ip-refresh").onclick = () => ipLookup(d.ip, true);
      $("#gd-ip-toggle").onclick = async () => {
        try {
          if (d.blocked) await api("/v1/guard/ip/block/" + encodeURIComponent(d.ip), { method: "DELETE" });
          else await api("/v1/guard/ip/block", { method: "POST", body: { ip: d.ip, reason: "blocked from console" } });
          await ipLookup(d.ip, true); loadBlocks();
        } catch (e) { out.insertAdjacentHTML("beforeend", `<div style="color:#b42318;font-size:12px;margin-top:8px">${esc(e.message)}</div>`); }
      };
    }
    async function ipLookup(ip, refresh) {
      if (!ip) return;
      $("#gd-ip-out").innerHTML = `<p class="sub" style="font-size:12px;color:var(--tx-3)">Looking up ${esc(ip)}…</p>`;
      try { renderRep(await api(`/v1/guard/ip/${encodeURIComponent(ip)}${refresh ? "?refresh=true" : ""}`)); }
      catch (e) { $("#gd-ip-out").innerHTML = `<span style="color:#b42318;font-size:12.5px">${esc(e.message)}</span>`; }
    }
    $("#gd-ip-go").onclick = () => ipLookup($("#gd-ip").value.trim());
    $("#gd-ip").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#gd-ip-go").click(); });

    async function loadThreats() {
      try {
        const d = await api("/v1/guard/threats");
        $("#gd-th-window").textContent = d.window_days + " days";
        const ips = (d.top_ips || []).map((x) => `<div class="gd-row"><div><b>${esc(x.ip)}</b>
            <div class="sub" style="color:var(--tx-3)">${x.asn ? "AS" + esc(String(x.asn)) + " · " + esc(x.org || "") : "no ASN cached"}</div></div>
            <span class="gd-chip">${x.events}</span></div>`).join("");
        const kinds = (d.by_kind || []).map((k) => `<div class="gd-row"><div>${esc(k.kind)}</div><b>${k.count}</b></div>`).join("");
        $("#gd-threats").innerHTML = (ips || kinds)
          ? `<p class="sub" style="font-size:11.5px;color:var(--tx-3);margin:0 0 6px">Top addresses</p>${ips || '<p class="sub" style="font-size:12px;color:var(--tx-3)">No blocked addresses yet.</p>'}
             <p class="sub" style="font-size:11.5px;color:var(--tx-3);margin:12px 0 6px">By verdict</p>${kinds || '<p class="sub" style="font-size:12px;color:var(--tx-3)">No events in this window.</p>'}
             <p class="sub" style="font-size:11px;color:var(--tx-3);margin:10px 0 0">${d.tor_exits_known} Tor exit nodes known to the reputation list.</p>`
          : `<p class="sub" style="font-size:12px;color:var(--tx-3)">No detections in the last ${d.window_days} days.</p>`;
      } catch (e) { $("#gd-threats").innerHTML = `<span style="color:#b42318;font-size:12px">${esc(e.message)}</span>`; }
    }

    async function loadBlocks() {
      try {
        const d = await api("/v1/guard/ip/blocks");
        $("#gd-blocks").innerHTML = (d.blocks || []).length
          ? d.blocks.map((b) => `<div class="gd-row"><div><b>${esc(b.ip)}</b>
              <div class="sub" style="color:var(--tx-3)">${esc(b.reason || "no reason given")}${b.until ? " · expires " + new Date(b.until * 1000).toLocaleString() : " · permanent"}</div></div>
              <button class="btn btn-sm" data-unblock="${esc(b.ip)}">Remove</button></div>`).join("")
          : `<p class="sub" style="font-size:12px;color:var(--tx-3)">No addresses blocked. Look up an address above to block it.</p>`;
        $("#gd-blocks").querySelectorAll("[data-unblock]").forEach((btn) => {
          btn.onclick = async () => {
            try { await api("/v1/guard/ip/block/" + encodeURIComponent(btn.dataset.unblock), { method: "DELETE" }); loadBlocks(); }
            catch (e) { alert(e.message); }
          };
        });
      } catch (e) { $("#gd-blocks").innerHTML = `<span style="color:#b42318;font-size:12px">${esc(e.message)}</span>`; }
    }

    $("#gd-refresh").onclick = () => { load(); loadThreats(); loadBlocks(); };
    load(); loadThreats(); loadBlocks();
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
