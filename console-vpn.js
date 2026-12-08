/* Stew VPN and Bus pages. Two extra console views, wired to /v1/vpn and /v1/bus. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const token = () => localStorage.getItem("stew_token") || "";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  async function api(path, opts = {}) {
    const r = await fetch("/api" + path, { method: opts.method || "GET", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const t = await r.text();
    let j = null; try { j = JSON.parse(t); } catch (e) { j = t; }
    if (!r.ok) throw new Error((j && (j.detail || j.error)) || ("HTTP " + r.status));
    return j;
  }
  function toast(m, bad) {
    let el = $("#x-toast");
    if (!el) { el = document.createElement("div"); el.id = "x-toast"; document.body.appendChild(el); }
    el.textContent = m; el.className = "x-toast show" + (bad ? " bad" : "");
    clearTimeout(el._t); el._t = setTimeout(() => (el.className = "x-toast"), 3200);
  }

  const css = `<style id="vpn-css">
  .vp-wrap{display:grid;grid-template-columns:1.25fr .75fr;gap:18px}
  .vp-map{background:#fafafa;border:1px solid var(--line);border-radius:14px;padding:10px;position:relative;overflow:hidden}
  .vp-map svg{width:100%;height:auto;display:block}
  .vp-pin{cursor:pointer}
  .vp-pin circle{transition:.15s}
  .vp-pin:hover circle.r{fill:#111}
  .vp-list{display:flex;flex-direction:column;gap:8px}
  .vp-row{display:flex;align-items:center;justify-content:space-between;gap:10px;border:1px solid var(--line);border-radius:11px;padding:10px 12px;background:#fff}
  .vp-row.on{border-color:#111;box-shadow:0 0 0 2px rgba(17,17,17,.06)}
  .vp-row .nm{font-weight:600;font-size:13.5px}
  .vp-row .sub{font-size:11.5px;color:var(--tx-3)}
  .vp-pill{font-size:10.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:3px 8px;border-radius:999px;background:#f1f1f1;color:#666}
  .vp-pill.live{background:#e7f7ee;color:#0a7a43}
  .vp-pill.lock{background:#fff6e0;color:#8a6100}
  .vp-dev{display:flex;flex-direction:column;gap:6px;font-size:12.5px}
  .vp-dev code{font-size:11px;background:#f6f6f6;padding:2px 6px;border-radius:6px}
  .x-toast{position:fixed;left:50%;bottom:26px;transform:translate(-50%,20px);background:#111;color:#fff;padding:10px 16px;border-radius:10px;font-size:13px;opacity:0;pointer-events:none;transition:.2s;z-index:99}
  .x-toast.show{opacity:1;transform:translate(-50%,0)}
  .x-toast.bad{background:#b42318}
  .bus-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
  .bus-card{border:1px solid var(--line);border-radius:12px;padding:14px;background:#fff}
  .bus-card b{display:block;font-size:22px;letter-spacing:-.02em}
  .bus-card span{font-size:11.5px;color:var(--tx-3)}
  .vp-note{border:1px solid var(--line);border-radius:12px;padding:12px 14px;font-size:12.5px;margin-bottom:12px;line-height:1.55}
  .vp-note.warn{background:#fffaf0;border-color:#e8dcc0}
  .vp-note.ok{background:#f2fbf5;border-color:#cfe3d5}
  .vp-code{background:#faf8f1;border:1px solid var(--line);border-radius:8px;padding:8px;font-size:11px;white-space:pre-wrap;margin:8px 0;overflow:auto}
  @media(max-width:900px){.vp-wrap{grid-template-columns:1fr}.bus-grid{grid-template-columns:1fr}}
  </style>`;
  // legacy light-theme VPN css removed: console-nebula.css styles the VPN page.
  // Bus still needs the shared .vp-row / .bus-* rules, so keep only those.
  document.head.insertAdjacentHTML("beforeend", css.replace(/\.vp-map[^}]*}|\.vp-pin[^}]*}|\.vp-list[^}]*}/g, ""));

  const vpnHtml = `
  <div class="phead"><div><h1>VPN</h1><p>WireGuard peers in eight countries. One key per device, revoke any time. Keys work with our API too.</p></div>
    <div class="acts"><button class="btn btn-sm" id="vp-refresh">Refresh</button></div></div>
  <div class="vp-wrap">
    <div>
      <div class="vp-map" id="vp-map"></div>
      <div class="vp-list" id="vp-countries" style="margin-top:14px"></div>
    </div>
    <div>
      <div class="card"><div class="card-h"><h2>Your devices</h2></div><div class="card-b" id="vp-devices"></div></div>
      <div class="card" style="margin-top:12px"><div class="card-h"><h2>Add a device</h2></div><div class="card-b">
        <div class="field"><label for="vp-dev">Name</label><input id="vp-dev" placeholder="phone"></div>
        <div class="field"><label for="vp-country">Country</label><select id="vp-country"></select></div>
        <button class="btn btn-primary" id="vp-create">Create peer</button>
        <p class="sub" style="font-size:11.5px;color:var(--tx-3);margin:8px 0 0">Free plan: 1 device, 3 countries.</p>
      </div></div>
    </div>
  </div>`;

  const busHtml = `
  <div class="phead"><div><h1>Bus</h1><p>The runtime an AI agent needs to stay alive: sessions, a durable queue with leases, retries, events and a tool registry.</p></div>
    <div class="acts"><button class="btn btn-sm" id="bus-refresh">Refresh</button></div></div>
  <div class="bus-grid" id="bus-stats"></div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><div class="card-h"><h2>Sessions</h2></div><div class="card-b" id="bus-sessions"></div></div>
    <div class="card"><div class="card-h"><h2>Queue and tools</h2></div><div class="card-b" id="bus-queue"></div></div>
  </div>`;

  function section(id, html) {
    const s = document.createElement("section");
    s.className = "view"; s.id = "v-" + id; s.hidden = true; s.innerHTML = html;
    $("main") ? $("main").appendChild(s) : document.body.appendChild(s);
    return s;
  }

  let inited = false;
  function init() {
    if (inited || !$("#app") || $("#app").hidden) return;
    inited = true;
    const nav = $("#nav");
    if (nav && !nav.querySelector('[data-view="vpn"]')) {
      nav.insertAdjacentHTML("beforeend", `<div class="grp">Agent</div>
        <a class="nav-item" data-view="vpn"><svg><use href="#i-net"/></svg> VPN</a>
        <a class="nav-item" data-view="bus"><svg><use href="#i-cpu"/></svg> Bus</a>`);
    }
    // The VPN page now lives in console-nebula.js. Only Bus is built here.
    section("bus", busHtml);
    wireBus();
  }

  const PINS = [];
  function project(lat, lon, w, h) { return [((lon + 180) / 360) * w, ((90 - lat) / 180) * h]; }
  function drawMap(regions, onPick) {
    const w = 720, h = 340;
    let grid = "";
    for (let x = 0; x <= w; x += w / 12) grid += `<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="#ececec"/>`;
    for (let y = 0; y <= h; y += h / 6) grid += `<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="#ececec"/>`;
    const pins = regions.map((r) => {
      const [x, y] = project(r.lat, r.lon, w, h);
      const col = r.status === "live" ? "#0a7a43" : (r.allowed ? "#111" : "#b9b9b9");
      return `<g class="vp-pin" data-c="${r.code}" transform="translate(${x},${y})">
        <circle class="r" r="7" fill="${col}" opacity=".18"></circle>
        <circle r="3.4" fill="${col}"></circle>
        <text x="9" y="4" font-size="10.5" fill="#555">${esc(r.city)}</text></g>`;
    }).join("");
    $("#vp-map").innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Stew VPN map">${grid}${pins}</svg>`;
    $("#vp-map").querySelectorAll(".vp-pin").forEach((g) => g.addEventListener("click", () => onPick(g.dataset.c)));
  }

  async function wireVpn() {
    const load = async () => {
      let regs = [];
      try { regs = (await api("/v1/vpn/regions")).regions || []; } catch (e) { toast(e.message, true); }
      drawMap(regs, (code) => { const s = $("#vp-country"); if (s) s.value = code; });
      const liveCount = regs.filter((r) => r.live).length;
      const banner = liveCount
        ? `<div class="vp-note ok"><b>${liveCount} node${liveCount > 1 ? "s" : ""} online.</b> A node is only listed as live after its agent answers and reports the WireGuard interface up.</div>`
        : `<div class="vp-note warn"><b>No node is online yet, so no device can be created.</b>
             A WireGuard tunnel needs a server with UDP. Run this once on any Ubuntu or Debian VPS you control, then register the key it prints:
             <pre class="vp-code">curl -fsSL https://raw.githubusercontent.com/emmanuelerogian723-alt/stew-cloud-engine/main/scripts/stew-node.sh | sudo bash -s -- --port 51820</pre>
             Open UDP 51820 and TCP 9100, then POST the printed public key to <code>/v1/vpn/nodes</code> with the country code. The node goes live the moment its agent answers.</div>`;
      $("#vp-countries").innerHTML = banner + regs.map((r) => `
        <div class="vp-row" data-c="${r.code}">
          <div><div class="nm">${esc(r.name)} <span class="sub">· ${esc(r.city)}</span></div>
          <div class="sub">${r.live ? "WireGuard · " + esc(r.endpoint) : "No node registered in this country"}</div></div>
          <div><span class="vp-pill ${r.live ? "live" : (r.allowed ? "" : "lock")}">${r.live ? "live" : (r.allowed ? "planned" : "upgrade")}</span></div>
        </div>`).join("");
      const sel = $("#vp-country");
      sel.innerHTML = regs.map((r) => `<option value="${r.code}" ${r.allowed ? "" : "disabled"}>${esc(r.name)}${r.allowed ? "" : " (upgrade)"}</option>`).join("");
      const devs = (await api("/v1/vpn/peers").catch(() => ({ peers: [] }))).peers || [];
      $("#vp-devices").innerHTML = devs.length ? devs.map((d) => `
        <div class="vp-row"><div class="vp-dev"><b>${esc(d.device)}</b>
          <span class="sub">${esc(d.country.toUpperCase())} · <code>${esc(d.address)}</code></span></div>
          <div class="acts">
            <button class="btn btn-sm" data-cfg="${d.id}">Config</button>
            <button class="btn btn-sm btn-danger" data-rev="${d.id}">Revoke</button></div></div>`).join("")
        : `<p class="sub" style="color:var(--tx-3);font-size:12.5px">No devices yet.</p>`;
      $("#vp-devices").querySelectorAll("[data-rev]").forEach((b) => b.onclick = async () => {
        try { await api("/v1/vpn/peers/" + b.dataset.rev, { method: "DELETE" }); toast("Peer revoked"); load(); } catch (e) { toast(e.message, true); }
      });
      $("#vp-devices").querySelectorAll("[data-cfg]").forEach((b) => b.onclick = () => showConfig(b.dataset.cfg));
    };
    const showConfig = async (pid) => {
      const r = await fetch("/api/v1/vpn/peers/" + pid + "/config", { headers: { authorization: "Bearer " + token() } });
      if (!r.ok) { toast((await r.json()).detail || "No config", true); return; }
      const txt = await r.text();
      const q = await fetch("/api/v1/vpn/peers/" + pid + "/qr", { headers: { authorization: "Bearer " + token() } });
      const svg = q.ok ? await q.text() : "";
      const w = window.open("", "_blank");
      if (!w) { toast("Allow pop-ups to see the config", true); return; }
      w.document.write(`<title>Stew VPN config</title><body style="font-family:ui-sans-serif,system-ui;padding:24px;max-width:640px">
        <h3 style="margin:0 0 4px">Scan with the WireGuard app</h3>
        <p style="color:#666;font-size:13px;margin:0 0 14px">Or paste the text below into a new tunnel.</p>
        <div style="width:220px">${svg}</div>
        <pre style="background:#f6f6f6;padding:14px;border-radius:10px;font-size:12px;white-space:pre-wrap">${esc(txt)}</pre></body>`);
      w.document.close();
    };
    $("#vp-create").onclick = async () => {
      const country = $("#vp-country").value, device = ($("#vp-dev").value || "device").trim();
      try { const p = await api("/v1/vpn/peers", { method: "POST", body: { country, device } }); toast("Peer created"); load(); showConfig(p.id); }
      catch (e) { toast(e.message, true); }
    };
    $("#vp-refresh").onclick = load;
    load();
  }

  async function wireBus() {
    const load = async () => {
      let st = { queue: [], active_sessions: 0, events: [] };
      try { st = await api("/v1/bus/stats"); } catch (e) { toast(e.message, true); }
      const qn = (st.queue || []).reduce((a, r) => a + (r.n || 0), 0);
      $("#bus-stats").innerHTML = `
        <div class="bus-card"><b>${st.active_sessions || 0}</b><span>Active sessions</span></div>
        <div class="bus-card"><b>${qn}</b><span>Messages in queue</span></div>
        <div class="bus-card"><b>${(st.events || []).length}</b><span>Recent events</span></div>`;
      const ss = (await api("/v1/bus/sessions").catch(() => ({ sessions: [] }))).sessions || [];
      $("#bus-sessions").innerHTML = ss.length ? ss.map((s) => `<div class="vp-row"><div><b>${esc(s.agent)}</b>
        <div class="sub"><code>${esc(s.id)}</code> · ${esc(s.status)}</div></div>
        <button class="btn btn-sm" data-beat="${s.id}">Heartbeat</button></div>`).join("")
        : `<p class="sub" style="color:var(--tx-3);font-size:12.5px">No sessions. Start one with POST /api/v1/bus/sessions.</p>`;
      $("#bus-sessions").querySelectorAll("[data-beat]").forEach((b) => b.onclick = async () => {
        try { await api("/v1/bus/sessions/" + b.dataset.beat + "/heartbeat", { method: "POST" }); toast("Heartbeat sent"); } catch (e) { toast(e.message, true); }
      });
      const tools = (await api("/v1/bus/tools").catch(() => ({ tools: [] }))).tools || [];
      $("#bus-queue").innerHTML = `<div class="sub" style="font-size:12px;color:var(--tx-3)">Topics</div>
        ${(st.queue || []).map((r) => `<div class="vp-row"><div><b>${esc(r.topic)}</b><div class="sub">${esc(r.status)}</div></div><div>${r.n}</div></div>`).join("") || `<p class="sub" style="font-size:12px;color:var(--tx-3)">Queue empty.</p>`}
        <div class="sub" style="font-size:12px;color:var(--tx-3);margin-top:12px">Tools</div>
        ${tools.map((t) => `<div class="vp-row"><div><b>${esc(t.name)}</b><div class="sub">${esc(t.url || "no endpoint")}</div></div></div>`).join("") || `<p class="sub" style="font-size:12px;color:var(--tx-3)">No tools registered.</p>`}`;
    };
    $("#bus-refresh").onclick = load;
    load();
  }

  function sync() {
    const v = (location.hash || "").replace("#", "");
    if (v !== "vpn" && v !== "bus") return;
    init();
    setTimeout(() => {
      const sec = $("#v-" + v); if (!sec) return;
      document.querySelectorAll(".view").forEach((s) => (s.hidden = s.id !== "v-" + v));
      document.querySelectorAll(".nav-item[data-view]").forEach((n) => n.classList.toggle("on", n.dataset.view === v));
      const crumb = $("#crumb"); if (crumb) crumb.textContent = v === "vpn" ? "VPN" : "Bus";
      const sb = $("#sb"); if (sb) sb.classList.remove("open");
    }, 40);
  }
  window.addEventListener("hashchange", sync);
  window.addEventListener("load", () => setTimeout(() => { init(); sync(); }, 1200));
  document.addEventListener("click", (e) => { if (e.target.closest(".nav-item[data-view]")) setTimeout(sync, 60); });
})();
