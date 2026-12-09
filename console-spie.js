/* Stew Provider Integration Engine: connect your own provider accounts and use them
   through one API. Nothing shows operational until the provider's own API agrees. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const token = () => localStorage.getItem("stew_token") || "";
  const api = async (path, opt = {}) => {
    const r = await fetch("/api" + path, { ...opt, headers: { authorization: "Bearer " + token(), "content-type": "application/json", ...(opt.headers || {}) } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.detail || r.statusText);
    return d;
  };
  const CATS = { database: "Databases", storage: "Storage", cache: "Cache and queues", ai: "AI models", compute: "Compute", email: "Email", search: "Search", monitoring: "Monitoring", analytics: "Analytics" };
  let STATE = { tab: "market", cat: "all", q: "", catalog: null, conns: [], logs: [], services: null };

  const chip = (t, on, k) => `<button class="pill" data-spie-cat="${esc(k)}" style="cursor:pointer;${on ? "border-color:var(--blue);color:var(--blue)" : ""}">${esc(t)}</button>`;

  function head() {
    const used = STATE.conns.filter((c) => !c.revoked).length;
    const limit = STATE.catalog ? STATE.catalog.limit : "?";
    return `<div class="phead"><div><h1>Your provider integrations</h1>
      <p>Connect your own third-party accounts and reach them through one Stew API. You keep paying them directly.</p></div>
      <div class="actions"><span class="pill">${used} of ${limit == null ? "unlimited" : limit} connected</span>
      <button class="btn btn-sm" id="spie-refresh">Refresh</button></div></div>`;
  }

  function tabs() {
    const t = (k, label) => `<button class="tab ${STATE.tab === k ? "on" : ""}" data-spie-tab="${k}">${label}</button>`;
    return `<div class="tabs" style="margin-bottom:14px">${t("market", "Marketplace")}${t("connected", "Connected")}${t("api", "Unified API")}${t("logs", "Logs")}</div>`;
  }


  /* Real vendor marks from Simple Icons. If a slug is missing the CDN 404s and we
     fall back to the provider's initial, so nothing ever renders as a broken image. */
  const SLUG = { neon: "neon", turso: "turso", supabase: "supabase", planetscale: "planetscale",
    r2: "cloudflare", s3: "amazonwebservices", b2: "backblaze", wasabi: "wasabi", gcs: "googlecloud",
    upstash: "upstash", redis_cloud: "redis", confluent: "apachekafka",
    groq: "groq", openrouter: "openrouter", together: "together", huggingface: "huggingface",
    digitalocean: "digitalocean", hetzner: "hetzner", vultr: "vultr", runpod: "runpod", modal: "modal", daytona: "daytona",
    resend: "resend", postmark: "postmark", algolia: "algolia", typesense: "typesense",
    sentry: "sentry", uptimerobot: "uptimerobot", plausible: "plausibleanalytics",
    mem0: "mem0", zep: "zep", letta: "letta", supermemory: "supermemory" };
  /* Verified against the CDN: these vendors have no Simple Icons entry, so a slug
     would render a broken image. They fall back to a lettered tile instead. */
  const DEAD_SLUGS = ["runpod", "mem0", "groq", "together", "postmark", "typesense", "uptimerobot", "aws"];
  DEAD_SLUGS.forEach((k) => { delete SLUG[k]; });

  function icon(p, size) {
    const slug = SLUG[p.id];
    const letter = `<span style="display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:8px;background:rgba(47,123,255,.16);color:#5b9bff;font-weight:700;font-size:${Math.round(size*0.45)}px">${esc((p.name || "?")[0])}</span>`;
    if (!slug) return letter;
    return `<img src="https://cdn.simpleicons.org/${slug}" alt="" width="${size}" height="${size}" loading="lazy"
      style="width:${size}px;height:${size}px;object-fit:contain" onerror="this.outerHTML='${letter.replace(/'/g, "&#39;")}'">`;
  }

  function card(p) {
    const cat = CATS[p.category] || p.category;
    const badge = p.connected ? `<span class="pill" style="color:#2be38b;border-color:rgba(43,227,139,.4)">connected</span>` : "";
    return `<div class="card" style="padding:14px">
      <div class="row" style="justify-content:space-between;align-items:flex-start">
        <div class="row" style="gap:10px;align-items:center">${icon(p, 26)}
        <div><div style="font-weight:650">${esc(p.name)}</div>
          <div class="dim" style="font-size:11.5px;text-transform:uppercase;letter-spacing:.04em">${esc(cat)} · ${esc(p.auth.replace("_", " "))}</div></div></div>${badge}</div>
      <div class="dim" style="font-size:12px;margin:9px 0 11px;min-height:32px">${p.caps.filter((c) => c !== "test").map((c) => `<code style="font-size:11px">${esc(c)}</code>`).join(" ") || "connection test only"}</div>
      <div class="row" style="gap:6px">
        <button class="btn btn-sm ${p.connected ? "" : "btn-primary"}" data-spie-connect="${esc(p.id)}">${p.connected ? "Reconnect" : "Connect"}</button>
        <a class="btn btn-sm" href="${esc(p.docs)}" target="_blank" rel="noopener">Docs</a></div>
    </div>`;
  }

  function marketplace() {
    const c = STATE.catalog;
    if (!c) return `<div class="card"><div class="card-b dim">Loading providers…</div></div>`;
    let list = c.providers.filter((p) => STATE.cat === "all" || p.category === STATE.cat);
    if (STATE.q) { const q = STATE.q.toLowerCase(); list = list.filter((p) => (p.name + " " + p.category).toLowerCase().includes(q)); }
    const cats = ["all", ...Object.keys(CATS).filter((k) => c.providers.some((p) => p.category === k))];
    return `<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:12px">
        <input id="spie-q" class="btn btn-sm" style="flex:1;min-width:180px;text-align:left" placeholder="Search providers…" value="${esc(STATE.q)}">
        ${cats.map((k) => chip(k === "all" ? "All" : CATS[k], STATE.cat === k, k)).join("")}</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px">${list.map(card).join("") || `<div class="empty"><h3>Nothing matches</h3></div>`}</div>
      <p class="dim" style="margin-top:12px;font-size:12px">${esc(c.note)}</p>`;
  }

  function connected() {
    const rows = STATE.conns;
    if (!rows.length) return `<div class="card"><div class="card-b"><div class="empty"><h3>No connections yet</h3><p>Connect a provider from the marketplace and it appears here.</p></div></div></div>`;
    return `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:12px">` + rows.map((c) => `
      <div class="card" style="padding:14px">
        <div class="row" style="justify-content:space-between;align-items:flex-start">
          <div><div style="font-weight:650">${esc(c.name)}</div><div class="dim" style="font-size:11.5px">${esc(c.label || "")}</div></div>
          <span class="pill" style="${c.revoked ? "opacity:.6" : c.status === "operational" ? "color:#2be38b;border-color:rgba(43,227,139,.4)" : "color:#ffb020;border-color:rgba(255,176,32,.4)"}">${esc(c.status)}</span></div>
        <div class="dim" style="font-size:12px;margin:9px 0">${esc(c.detail || "no detail")}</div>
        <div class="dim" style="font-size:11px;margin-bottom:10px">checked ${c.last_check ? new Date(c.last_check * 1000).toLocaleString() : "never"}</div>
        ${c.revoked ? `<button class="btn btn-sm" disabled>disconnected</button>` : `<div class="row" style="gap:6px">
          <button class="btn btn-sm" data-spie-test="${esc(c.id)}">Test</button>
          <button class="btn btn-sm" data-spie-rotate="${esc(c.id)}" data-prov="${esc(c.provider)}">Rotate</button>
          <button class="btn btn-sm" data-spie-drop="${esc(c.id)}">Disconnect</button></div>`}
      </div>`).join("") + `</div>`;
  }

  function apiTab() {
    const s = STATE.services;
    if (!s) return `<div class="card"><div class="card-b dim">Loading…</div></div>`;
    const svc = Object.keys(s.services);
    const rows = svc.map((k) => `<tr><td class="name">${esc(k)}</td><td class="dim">${esc(s.services[k].providers.join(", "))}</td>
      <td class="mono dim" style="font-size:11.5px">${esc(s.services[k].operations.join(" · "))}</td></tr>`).join("");
    return `<div class="card"><div class="card-h"><h2>What you can call</h2><span class="sub">Only what your connections really implement</span></div>
      <div class="card-b">${rows ? `<table class="tbl"><thead><tr><th>Service</th><th>Provider</th><th>Operations</th></tr></thead><tbody>${rows}</tbody></table>` : `<div class="empty"><h3>Nothing connected</h3></div>`}
      <div style="margin-top:14px"><div class="dim" style="font-size:12px;margin-bottom:6px">Every operation goes through one endpoint:</div>
      <pre class="code" style="padding:12px;overflow:auto;font-size:12px">POST /v1/x/{service}/{action}
Authorization: Bearer stew_live_...
{"params": {"bucket": "my-bucket", "prefix": "logs/"}}</pre></div>
      <div class="dim" style="font-size:12px;margin-top:10px">All operations: ${s.all_operations.map((o) => `<code style="font-size:11px">${esc(o)}</code>`).join(" ")}</div>
      </div></div>`;
  }

  function logsTab() {
    if (!STATE.logs.length) return `<div class="card"><div class="card-b"><div class="empty"><h3>No activity yet</h3></div></div></div>`;
    return `<div class="card"><div class="card-h"><h2>Integration log</h2></div><div class="card-b">
      <table class="tbl"><tbody>${STATE.logs.map((l) => `<tr><td class="name">${esc(l.action)}</td><td class="dim">${esc(l.provider)}</td>
        <td class="dim" style="font-size:12px">${esc(l.detail || "")}</td><td class="dim right">${new Date(l.ts * 1000).toLocaleString()}</td></tr>`).join("")}</tbody></table></div></div>`;
  }

  function modal(p) {
    const fields = p.fields.map((f) => `<div class="field"><label for="spie-f-${esc(f.key)}">${esc(f.label)}</label>
      <input id="spie-f-${esc(f.key)}" data-spie-field="${esc(f.key)}" type="${f.secret ? "password" : "text"}"
        placeholder="${esc(f.hint || "")}" autocomplete="off"></div>`).join("");
    const box = document.createElement("div");
    box.id = "spie-modal";
    box.style.cssText = "position:fixed;inset:0;background:rgba(3,8,18,.66);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;z-index:90;padding:18px";
    box.innerHTML = `<div class="card" style="max-width:460px;width:100%">
      <div class="card-h"><h2>Connect ${esc(p.name)}</h2><div class="right"><button class="btn btn-sm" id="spie-x">Close</button></div></div>
      <div class="card-b">
        <p class="dim" style="font-size:12.5px;margin:0 0 12px">Credentials are encrypted at rest, tested live before saving, and never returned to the browser.</p>
        ${fields}
        <div class="field"><label for="spie-label">Label</label><input id="spie-label" placeholder="${esc(p.name)} (production)"></div>
        <div class="row"><button class="btn btn-primary" id="spie-go">Test and connect</button></div>
        <div id="spie-msg" style="margin-top:10px;font-size:12.5px"></div>
      </div></div>`;
    document.body.appendChild(box);
    $("#spie-x", box).onclick = () => box.remove();
    $("#spie-go", box).onclick = async () => {
      const creds = {};
      box.querySelectorAll("[data-spie-field]").forEach((i) => { creds[i.dataset.spieField] = i.value; });
      const msg = $("#spie-msg", box), go = $("#spie-go", box);
      go.disabled = true; msg.textContent = "Testing against " + p.name + "…";
      try {
        await api("/v1/spie/connections", { method: "POST", body: JSON.stringify({ provider: p.id, label: $("#spie-label", box).value, credentials: creds }) });
        msg.style.color = "#2be38b"; msg.textContent = "Connected and verified.";
        box.remove(); load();
      } catch (e) { msg.style.color = "#ff6b8b"; msg.textContent = e.message; go.disabled = false; }
    };
  }

  function rotateModal(c) {
    const p = STATE.catalog.providers.find((x) => x.id === c.provider);
    if (!p) return;
    modal(p);
    const go = $("#spie-go");
    if (go) go.textContent = "Test and rotate";
  }

  async function load() {
    const root = $("#spie-root");
    if (!root) return;
    try {
      const [cat, con, lg, sv] = await Promise.all([api("/v1/spie/catalog"), api("/v1/spie/connections"), api("/v1/spie/logs?limit=30"), api("/v1/spie/services")]);
      STATE.catalog = cat; STATE.conns = con.connections; STATE.logs = lg.logs; STATE.services = sv;
    } catch (e) {
      root.innerHTML = `<div class="card"><div class="card-b dim">Could not load integrations: ${esc(e.message)}</div></div>`;
      return;
    }
    paint();
  }

  function paint() {
    const root = $("#spie-root");
    if (!root) return;
    const body = STATE.tab === "market" ? marketplace() : STATE.tab === "connected" ? connected() : STATE.tab === "api" ? apiTab() : logsTab();
    root.innerHTML = head() + tabs() + body;
  }

  function wire() {
    const root = $("#spie-root");
    if (!root || root.dataset.wired) return;
    root.dataset.wired = "1";
    root.addEventListener("click", async (e) => {
      const t = e.target.closest("[data-spie-tab]");
      if (t) { STATE.tab = t.dataset.spieTab; paint(); return; }
      const c = e.target.closest("[data-spie-cat]");
      if (c) { STATE.cat = c.dataset.spieCat; paint(); return; }
      if (e.target.id === "spie-refresh") { load(); return; }
      const cn = e.target.closest("[data-spie-connect]");
      if (cn) { const p = STATE.catalog.providers.find((x) => x.id === cn.dataset.spieConnect); if (p) modal(p); return; }
      const ts = e.target.closest("[data-spie-test]");
      if (ts) { ts.disabled = true; try { const r = await api("/v1/spie/connections/" + ts.dataset.spieTest + "/test", { method: "POST" }); alert(r.status + ": " + (r.detail || "")); await load(); } catch (err) { alert(err.message); ts.disabled = false; } return; }
      const rt = e.target.closest("[data-spie-rotate]");
      if (rt) { const conn = STATE.conns.find((x) => x.id === rt.dataset.spieRotate); if (conn) rotateModal(conn); return; }
      const dr = e.target.closest("[data-spie-drop]");
      if (dr) { if (!confirm("Disconnect this provider? Its stored credentials are destroyed.")) return; try { await api("/v1/spie/connections/" + dr.dataset.spieDrop, { method: "DELETE" }); await load(); } catch (err) { alert(err.message); } }
    });
    root.addEventListener("input", (e) => { if (e.target.id === "spie-q") { STATE.q = e.target.value; const p = e.target.selectionStart; paint(); const q = $("#spie-q"); if (q) { q.focus(); q.setSelectionRange(p, p); } } });
  }

  window.__spie = function () { wire(); load(); };
})();
