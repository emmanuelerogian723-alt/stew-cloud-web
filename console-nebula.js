/* Stew Cloud "Nebula" VPN and Network pages.
   Replaces the earlier VPN view and the Network view with the glass dashboard design.
   Every figure comes from the live engine: /v1/vpn/regions, /v1/vpn/peers, /v1/network/*.
   Nothing here is invented. If a number is unknown it shows a dash, not a made-up value. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const token = () => localStorage.getItem("stew_token") || "";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  async function api(path, opts = {}) {
    const r = await fetch("/api" + path, {
      method: opts.method || "GET",
      headers: { "content-type": "application/json", authorization: "Bearer " + token() },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const t = await r.text();
    let j = null; try { j = JSON.parse(t); } catch (e) { j = t; }
    if (!r.ok) throw new Error((j && (j.detail || j.error)) || "HTTP " + r.status);
    return j;
  }
  function toast(m, bad) {
    let el = $("#x-toast");
    if (!el) { el = document.createElement("div"); el.id = "x-toast"; document.body.appendChild(el); }
    el.textContent = m; el.className = "x-toast show" + (bad ? " bad" : "");
    clearTimeout(el._t); el._t = setTimeout(() => (el.className = "x-toast"), 3400);
  }

  const ICON = {
    shield: '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z"/><rect x="9" y="10.5" width="6" height="5" rx="1"/><path d="M10 10.5V9a2 2 0 014 0v1.5"/></svg>',
    net: '<svg viewBox="0 0 24 24"><circle cx="12" cy="11" r="2"/><path d="M8.5 7.5a5 5 0 000 7M15.5 7.5a5 5 0 010 7M5.5 4.5a9 9 0 000 13M18.5 4.5a9 9 0 010 13M12 13v7M9 20h6"/></svg>',
    globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>',
    users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 5.2a3 3 0 010 5.6M18 14.8c2 .6 3.5 2.3 3.5 5.2"/></svg>',
    server: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/></svg>',
    bolt: '<svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    refresh: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 10-2.3 5.7M20 5v5h-5"/></svg>',
    rocket: '<svg viewBox="0 0 24 24"><path d="M5 19c0-3 2-4 2-4l2 2s-1 2-4 2zM14 4c4 0 6 2 6 6-2 3-5 6-8 7l-5-5c1-3 4-6 7-8z"/><circle cx="14.5" cy="9.5" r="1.4"/></svg>',
    doc: '<svg viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    pulse: '<svg viewBox="0 0 24 24"><path d="M3 12h4l2-6 4 12 2-6h6"/></svg>',
    route: '<svg viewBox="0 0 24 24"><circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M6 16V9a3 3 0 013-3h7M18 8v7a3 3 0 01-3 3H8"/></svg>',
    dns: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="7" rx="2"/><rect x="4" y="14" width="16" height="7" rx="2"/><path d="M8 6.5h.01M8 17.5h.01M12 10v4"/></svg>',
    mail: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
    help: '<svg viewBox="0 0 24 24"><path d="M4 14v-2a8 8 0 0116 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>',
  };
  const FLAG = { ng: "🇳🇬", za: "🇿🇦", ke: "🇰🇪", gh: "🇬🇭", eg: "🇪🇬", ma: "🇲🇦", se: "🇸🇪", de: "🇩🇪", gb: "🇬🇧", fr: "🇫🇷", nl: "🇳🇱", ie: "🇮🇪", ch: "🇨🇭", es: "🇪🇸", it: "🇮🇹", pl: "🇵🇱", fi: "🇫🇮", no: "🇳🇴", dk: "🇩🇰", us: "🇺🇸", ca: "🇨🇦", br: "🇧🇷", in: "🇮🇳", sg: "🇸🇬", jp: "🇯🇵", ae: "🇦🇪", kr: "🇰🇷", au: "🇦🇺", id: "🇮🇩", my: "🇲🇾", th: "🇹🇭", hk: "🇭🇰", nz: "🇳🇿" };

  /* Simplified continent silhouettes on a 720x340 equirectangular canvas. */
  const LAND = [
    "M70 70l40-22 60-6 50 10 20 24-12 26-34 16-20 34-26 14-18-12-4-32-30-14z",
    "M196 188l30-8 22 18 8 36-14 44-20 26-16-16-8-44z",
    "M330 66l36-14 46 4 18 16-8 18-30 8-28-6-20 6-14-16z",
    "M338 118l38-6 34 12 18 34-10 40-22 38-22 6-16-30-6-44-20-26z",
    "M418 62l70-14 110 6 60 30-8 30-50 16-32 26-30-10-24 20-30-20-14-34-30-14z",
    "M562 214l46-8 38 14 4 30-30 20-42-4-14-24z",
  ];
  const project = (lat, lon, w, h) => [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];

  function drawMap(regs, onPick) {
    const w = 720, h = 340;
    let grid = "";
    for (let x = 0; x <= w; x += w / 12) grid += `<line x1="${x}" y1="0" x2="${x}" y2="${h}"/>`;
    for (let y = 0; y <= h; y += h / 6) grid += `<line x1="0" y1="${y}" x2="${w}" y2="${y}"/>`;
    const land = LAND.map((d) => `<path class="land" d="${d}"/>`).join("");
    const pins = regs.map((r) => {
      const [x, y] = project(r.lat, r.lon, w, h);
      const cls = r.live ? "live" : (r.allowed ? "" : "off");
      const col = r.live ? "#2be38b" : (r.allowed ? "#2f7bff" : "#53668c");
      return `<g class="nb-pin ${cls}" data-c="${r.code}" transform="translate(${x},${y})">
        <circle class="halo" r="9"/><circle r="3.6" fill="${col}"/>${r.live ? `<text x="9" y="4">${esc(r.city)}</text>` : ""}</g>`;
    }).join("");
    const m = $("#nb-vpn-map");
    if (!m) return;
    m.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Stew VPN coverage map"><g class="grid">${grid}</g>${land}${pins}</svg>
      <div class="nb-legend"><i></i>${regs.filter((r) => r.live).length} live · ${regs.length} countries</div>`;
    $$(".nb-pin", m).forEach((g) => g.addEventListener("click", () => onPick(g.dataset.c)));
  }

  const fmtBytes = (n) => {
    if (!n) return "0 B";
    const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return n.toFixed(n >= 100 || i === 0 ? 0 : 1) + " " + u[i];
  };
  const fmtDate = (t) => (t ? new Date(t * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "-");

  /* ── VPN page ─────────────────────────────────────────────────────── */
  const vpnHtml = `
  <div class="nb-hero">
    <div class="nb-ico">${ICON.shield}</div>
    <div><h1>VPN</h1><p id="nb-vpn-lead">WireGuard peers across the countries below. One key per device, revoke any time. Keys work with our API too.</p></div>
    <div class="nb-act"><button class="btn" id="vp-refresh">${ICON.refresh.replace("<svg", '<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"')} Refresh</button></div>
  </div>
  <div class="nb-stats" id="nb-vpn-stats"></div>
  <div class="nb-grid nb-g-2">
    <div class="card nb-card">
      <div class="nb-ch"><span class="ci">${ICON.pin}</span><div><h2>VPN Coverage</h2><small>Click a pin to pick that country</small></div></div>
      <div class="nb-map" id="nb-vpn-map"></div>
    </div>
    <div class="card nb-card">
      <div class="nb-ch"><span class="ci">${ICON.plus}</span><div><h2>Create VPN Peer</h2><small>Add a new device, get your WireGuard config.</small></div></div>
      <div class="nb-cb">
        <div class="field"><label for="vp-dev">Your device name</label><input id="vp-dev" placeholder="e.g. My Laptop, Phone"></div>
        <div class="field"><label for="vp-country">Country</label><select id="vp-country"></select></div>
        <button class="btn btn-primary" id="vp-create" style="width:100%;padding:11px">${ICON.rocket.replace("<svg", '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"')} Create Peer</button>
        <p class="nb-sub" id="vp-plan-note" style="margin-top:10px;text-align:center"></p>
      </div>
    </div>
  </div>
  <div class="nb-grid nb-g-3">
    <div class="card nb-card">
      <div class="nb-ch"><span class="ci">${ICON.server}</span><div><h2>Available VPN Nodes</h2><small id="vp-nodes-sub"></small></div>
        <div class="right"><label class="nb-search">${ICON.search}<input id="vp-search" placeholder="Search country..."></label></div></div>
      <div id="vp-banner"></div>
      <div class="nb-rows" id="vp-countries"></div>
    </div>
    <div>
      <div class="card nb-card" style="margin-bottom:16px">
        <div class="nb-ch"><span class="ci">${ICON.bolt}</span><h2>VPN Features</h2></div>
        <div class="nb-cb"><ul class="nb-feat">
          <li>WireGuard protocol</li><li id="vp-feat-cov">Global coverage</li><li>Full-tunnel IPv4 routing</li>
          <li>Per-device keys with preshared secret</li><li>Instant revoke from the node</li><li>API access</li></ul></div>
      </div>
      <div class="card nb-card" style="margin-bottom:16px">
        <div class="nb-ch"><span class="ci">${ICON.bolt}</span><h2>Quick Actions</h2></div>
        <div class="nb-cb nb-qa">
          <button id="vp-qa-cfg">${ICON.doc.replace("<svg", '<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"')} View Configs</button>
          <button id="vp-qa-rev">${ICON.trash.replace("<svg", '<svg width="15" height="15" fill="none" stroke="#ff6b8b" stroke-width="2"')} Revoke Key</button>
          <button id="vp-qa-stat">${ICON.pulse.replace("<svg", '<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"')} Check Status</button>
        </div>
      </div>
      <div class="card nb-card"><div class="nb-help"><span class="ci">${ICON.help.replace("<svg", '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"')}</span>
        <div><b>Need Help?</b><div class="nb-sub">Read our VPN documentation or contact support.</div></div></div>
        <div class="nb-cb" style="padding-top:0"><a class="btn" style="width:100%" href="/docs#vpn">View Docs</a></div></div>
    </div>
  </div>
  <div class="card nb-card">
    <div class="nb-ch"><span class="ci">${ICON.users}</span><div><h2>Your devices</h2><small>Each device is a peer on a live node</small></div></div>
    <div class="nb-rows" id="vp-devices"></div>
  </div>`;

  let REGS = [], PEERS = [], PAGE = 1;
  const PER = 8;

  async function loadVpn() {
    try { REGS = (await api("/v1/vpn/regions")).regions || []; } catch (e) { toast(e.message, true); REGS = []; }
    try { PEERS = (await api("/v1/vpn/peers")).peers || []; } catch (e) { PEERS = []; }
    const live = REGS.filter((r) => r.live);
    const active = PEERS.filter((p) => !p.revoked);
    $("#nb-vpn-lead").textContent = `WireGuard peers in ${REGS.length} countries, ${live.length} live right now. One key per device, revoke any time. Keys work with our API too.`;
    $("#nb-vpn-stats").innerHTML = [
      ["b", ICON.globe, REGS.length, "Countries"],
      ["g", ICON.users, active.length, "Your devices"],
      ["v", ICON.server, live.length, "Live nodes"],
      ["o", ICON.bolt, live.length ? "Online" : "Offline", "Network status"],
    ].map(([c, i, v, l]) => `<div class="nb-stat"><span class="si ${c}">${i}</span><div><b>${esc(v)}</b><span>${l}</span></div></div>`).join("");
    $("#vp-feat-cov").textContent = `Global coverage (${REGS.length} countries)`;
    drawMap(REGS, (code) => { const s = $("#vp-country"); if (s) { s.value = code; s.focus(); } });
    $("#vp-country").innerHTML = REGS.map((r) => `<option value="${r.code}" ${r.allowed && r.live ? "" : "disabled"}>${FLAG[r.code] || ""} ${esc(r.name)}${!r.allowed ? " (upgrade)" : (r.live ? "" : " (no node yet)")}</option>`).join("");
    const firstLive = live.find((r) => r.allowed); if (firstLive) $("#vp-country").value = firstLive.code;
    $("#vp-plan-note").textContent = live.length ? "Only countries with a live node can be selected." : "No node is live yet.";
    renderNodes();
    renderDevices();
  }

  function renderNodes() {
    const q = ($("#vp-search").value || "").toLowerCase();
    const list = REGS.filter((r) => !q || r.name.toLowerCase().includes(q) || r.city.toLowerCase().includes(q) || r.code === q)
      .sort((a, b) => (b.live - a.live) || (b.allowed - a.allowed));
    const pages = Math.max(1, Math.ceil(list.length / PER));
    PAGE = Math.min(PAGE, pages);
    const slice = list.slice((PAGE - 1) * PER, PAGE * PER);
    $("#vp-nodes-sub").textContent = `${REGS.filter((r) => r.live).length} live of ${REGS.length}`;
    $("#vp-banner").innerHTML = REGS.some((r) => r.live)
      ? `<div class="nb-note ok"><b>Online.</b> A node is only listed live after its agent answers and reports the WireGuard interface up.</div>`
      : `<div class="nb-note warn"><b>No node is online yet, so no device can be created.</b> Run <code>stew-node.sh</code> on a server you control, then register it.</div>`;
    $("#vp-countries").innerHTML = slice.map((r) => `
      <div class="nb-row" data-c="${r.code}">
        <span class="nb-flag">${FLAG[r.code] || "🌐"}</span>
        <div class="grow"><div class="nb-nm">${esc(r.name)}<small>${esc(r.city)}</small></div>
          <div class="nb-sub">${r.live ? "WireGuard · " + esc(r.endpoint) : (r.allowed ? "No node in this country yet" : "Needs the " + esc(r.min_plan) + " plan")}</div></div>
        <span class="nb-pill ${r.live ? "live" : (r.allowed ? "" : "lock")}">${r.live ? "Live" : (r.allowed ? "Planned" : "Upgrade")}</span>
        <button class="btn btn-sm" data-pick="${r.code}" ${r.live && r.allowed ? "" : "disabled"}>Use</button>
      </div>`).join("") || `<div class="nb-note">No country matches.</div>`;
    $$("[data-pick]").forEach((b) => b.onclick = () => { $("#vp-country").value = b.dataset.pick; $("#vp-dev").focus(); });
    if (pages > 1) {
      $("#vp-countries").insertAdjacentHTML("beforeend", `<div class="nb-row" style="justify-content:center;gap:8px">
        <button class="btn btn-sm" data-pg="-1">‹ Prev</button><span class="nb-sub">Page ${PAGE} of ${pages}</span><button class="btn btn-sm" data-pg="1">Next ›</button></div>`);
      $$("[data-pg]").forEach((b) => b.onclick = () => { PAGE = Math.min(pages, Math.max(1, PAGE + Number(b.dataset.pg))); renderNodes(); });
    }
  }

  function renderDevices() {
    const act = PEERS.filter((p) => !p.revoked);
    $("#vp-devices").innerHTML = act.length ? act.map((d) => {
      const r = REGS.find((x) => x.code === d.country) || {};
      return `<div class="nb-row"><span class="nb-flag">${FLAG[d.country] || "🌐"}</span>
        <div class="grow"><div class="nb-nm">${esc(d.device)}<small>${esc(r.name || d.country.toUpperCase())}</small></div>
          <div class="nb-sub"><code>${esc(d.address)}</code> · expires ${fmtDate(d.expires_at)}</div></div>
        <button class="btn btn-sm" data-cfg="${d.id}">Config</button>
        <button class="btn btn-sm btn-danger" data-rev="${d.id}">Revoke</button></div>`;
    }).join("") : `<div class="nb-note">No devices yet. Create one above and scan its QR code in the WireGuard app.</div>`;
    $$("[data-cfg]").forEach((b) => b.onclick = () => showConfig(b.dataset.cfg));
    $$("[data-rev]").forEach((b) => b.onclick = () => revoke(b.dataset.rev));
  }

  async function revoke(id) {
    try { await api("/v1/vpn/peers/" + id, { method: "DELETE" }); toast("Peer revoked and removed from the node"); loadVpn(); }
    catch (e) { toast(e.message, true); }
  }

  async function showConfig(pid) {
    const h = { authorization: "Bearer " + token() };
    const r = await fetch("/api/v1/vpn/peers/" + pid + "/config", { headers: h });
    if (!r.ok) { toast("No config available", true); return; }
    const txt = await r.text();
    const q = await fetch("/api/v1/vpn/peers/" + pid + "/qr", { headers: h });
    const svg = q.ok ? await q.text() : "";
    let m = $("#nb-modal");
    if (!m) { m = document.createElement("div"); m.id = "nb-modal"; document.body.appendChild(m); }
    m.innerHTML = `<div class="nb-modal-bg"><div class="nb-modal-box card">
      <div class="nb-ch"><span class="ci">${ICON.shield}</span><div><h2>WireGuard config</h2><small>Scan with the WireGuard app, or download the file</small></div>
        <div class="right"><button class="btn btn-sm" id="nb-x">Close</button></div></div>
      <div class="nb-cb" style="display:grid;grid-template-columns:200px 1fr;gap:16px;align-items:start">
        <div style="background:#fff;border-radius:12px;padding:8px">${svg || "<p style='color:#333;font-size:12px'>QR unavailable</p>"}</div>
        <div><pre class="nb-out" style="margin:0;max-height:240px">${esc(txt)}</pre>
          <div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-primary btn-sm" id="nb-copy">Copy</button><button class="btn btn-sm" id="nb-dl">Download .conf</button></div></div>
      </div></div></div>`;
    $("#nb-x").onclick = () => (m.innerHTML = "");
    $("#nb-copy").onclick = () => navigator.clipboard.writeText(txt).then(() => toast("Config copied"));
    $("#nb-dl").onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain" })); a.download = "stew-vpn.conf"; a.click();
    };
  }

  function wireVpn() {
    $("#vp-refresh").onclick = loadVpn;
    $("#vp-search").oninput = () => { PAGE = 1; renderNodes(); };
    $("#vp-create").onclick = async () => {
      const country = $("#vp-country").value, device = ($("#vp-dev").value || "device").trim();
      const btn = $("#vp-create"); btn.disabled = true;
      try { const p = await api("/v1/vpn/peers", { method: "POST", body: { country, device } }); toast("Peer created"); $("#vp-dev").value = ""; await loadVpn(); showConfig(p.id); }
      catch (e) { toast(e.message, true); } finally { btn.disabled = false; }
    };
    $("#vp-qa-cfg").onclick = () => { const a = PEERS.filter((p) => !p.revoked); a.length ? showConfig(a[0].id) : toast("Create a device first", true); };
    $("#vp-qa-rev").onclick = () => { const a = PEERS.filter((p) => !p.revoked); a.length ? (confirm("Revoke " + a[0].device + "?") && revoke(a[0].id)) : toast("No active device", true); };
    $("#vp-qa-stat").onclick = async () => { await loadVpn(); const n = REGS.filter((r) => r.live).length; toast(n ? n + " country live, tunnel agents answering" : "No node is answering", !n); };
    loadVpn();
  }

  /* ── Network page ─────────────────────────────────────────────────── */
  const netHtml = `
  <div class="nb-hero">
    <div class="nb-ico">${ICON.net}</div>
    <div><h1>Network</h1><p>Safe outbound fetch, DNS lookups and webhook inboxes, with the VPN fleet status beside them.</p></div>
    <div class="nb-act"><button class="btn" id="nt-refresh">${ICON.refresh.replace("<svg", '<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"')} Refresh</button></div>
  </div>
  <div class="nb-stats" id="nt-stats"></div>
  <div class="nb-grid nb-g-3">
    <div class="card nb-card">
      <div class="nb-ch"><span class="ci">${ICON.plus}</span><div><h2>Network Tools</h2><small>Run real checks from the Stew engine</small></div></div>
      <div class="nb-cb">
        <div class="nb-tools" id="nt-tools">
          <button class="nb-tool on" data-t="fetch"><svg viewBox="0 0 24 24" stroke="#22c55e">${ICON.globe.slice(ICON.globe.indexOf(">") + 1, -6)}</svg>Fetch URL</button>
          <button class="nb-tool" data-t="dns"><svg viewBox="0 0 24 24" stroke="#8b5cf6">${ICON.dns.slice(ICON.dns.indexOf(">") + 1, -6)}</svg>DNS Lookup</button>
          <button class="nb-tool" data-t="ping"><svg viewBox="0 0 24 24" stroke="#22c55e">${ICON.pulse.slice(ICON.pulse.indexOf(">") + 1, -6)}</svg>Ping Check</button>
          <button class="nb-tool" data-t="inbox"><svg viewBox="0 0 24 24" stroke="#2f7bff">${ICON.mail.slice(ICON.mail.indexOf(">") + 1, -6)}</svg>Webhook Inbox</button>
          <button class="nb-tool" data-t="vpn"><svg viewBox="0 0 24 24" stroke="#ffb020">${ICON.shield.slice(ICON.shield.indexOf(">") + 1, -6)}</svg>VPN Nodes</button>
          <button class="nb-tool" data-t="route"><svg viewBox="0 0 24 24" stroke="#2f7bff">${ICON.route.slice(ICON.route.indexOf(">") + 1, -6)}</svg>Route Check</button>
        </div>
        <div id="nt-panel" style="margin-top:16px"></div>
      </div>
    </div>
    <div class="card nb-card">
      <div class="nb-ch"><span class="ci">${ICON.shield}</span><h2>Security &amp; Controls</h2></div>
      <div class="nb-cb">
        <div class="nb-set"><span class="si2">${ICON.shield.replace("<svg", '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"')}</span><div><b>SSRF protection</b><small>Blocks private and metadata addresses</small></div><span class="nb-pill live">Always on</span></div>
        <div class="nb-set"><span class="si2">${ICON.dns.replace("<svg", '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"')}</span><div><b>Resolved before fetch</b><small>Hostname is checked, then pinned</small></div><span class="nb-pill live">Always on</span></div>
        <div class="nb-set"><span class="si2">${ICON.bolt.replace("<svg", '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"')}</span><div><b>Auto-refresh status</b><small>Re-check VPN nodes every 30 s</small></div><button class="nb-sw" id="nt-auto" aria-label="Auto refresh"></button></div>
      </div>
    </div>
  </div>

  <div id="nt-legacy" hidden aria-hidden="true">
    <input id="net-url"><button id="net-go"></button><pre id="net-out"></pre>
    <input id="net-host"><button id="net-dns"></button><pre id="net-dns-out"></pre>
    <button id="inbox-new"></button><div id="inbox-body"></div>
  </div>
  <div class="card nb-card">
    <div class="nb-ch"><span class="ci">${ICON.server}</span><div><h2>VPN fleet</h2><small>Live nodes, from the same probe the VPN page uses</small></div></div>
    <div class="nb-rows" id="nt-fleet"></div>
  </div>`;

  let INBOX = null, AUTO = null, TOOL = "fetch";

  async function loadNet() {
    let regs = [], peers = [];
    try { regs = (await api("/v1/vpn/regions")).regions || []; } catch (e) {}
    try { peers = (await api("/v1/vpn/peers")).peers || []; } catch (e) {}
    const live = regs.filter((r) => r.live);
    $("#nt-stats").innerHTML = [
      ["b", ICON.globe, regs.length, "VPN countries"],
      ["g", ICON.server, live.length, "Live nodes"],
      ["v", ICON.users, peers.filter((p) => !p.revoked).length, "Your peers"],
      ["o", ICON.pulse, live.length ? "Online" : "Offline", "Fleet status"],
    ].map(([c, i, v, l]) => `<div class="nb-stat"><span class="si ${c}">${i}</span><div><b>${esc(v)}</b><span>${l}</span></div></div>`).join("");
    $("#nt-fleet").innerHTML = live.length ? live.map((r) => `<div class="nb-row"><span class="nb-flag">${FLAG[r.code] || "🌐"}</span>
      <div class="grow"><div class="nb-nm">${esc(r.name)}<small>${esc(r.city)}</small></div><div class="nb-sub">WireGuard · ${esc(r.endpoint)}</div></div>
      <span class="nb-pill live">Live</span></div>`).join("") : `<div class="nb-note warn">No VPN node is answering right now.</div>`;
  }

  function panel(t) {
    TOOL = t;
    $$("#nt-tools .nb-tool").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
    const P = $("#nt-panel");
    if (t === "fetch") P.innerHTML = `<div class="field"><label for="nt-url">URL</label><input id="nt-url" value="https://example.com"></div><button class="btn btn-primary" id="nt-go">Fetch</button><pre class="nb-out" id="nt-out" hidden></pre>`;
    if (t === "dns") P.innerHTML = `<div class="field"><label for="nt-host">Hostname</label><input id="nt-host" value="example.com"></div><button class="btn btn-primary" id="nt-go">Look up</button><pre class="nb-out" id="nt-out" hidden></pre>`;
    if (t === "ping") P.innerHTML = `<div class="field"><label for="nt-host">Host or URL</label><input id="nt-host" value="https://stew-cloud.vercel.app"></div><button class="btn btn-primary" id="nt-go">Check</button><pre class="nb-out" id="nt-out" hidden></pre>`;
    if (t === "route") P.innerHTML = `<div class="field"><label for="nt-host">Hostname</label><input id="nt-host" value="stew-cloud-engine.onrender.com"></div><button class="btn btn-primary" id="nt-go">Resolve and check</button><pre class="nb-out" id="nt-out" hidden></pre>`;
    if (t === "vpn") { P.innerHTML = `<pre class="nb-out" id="nt-out">Checking nodes…</pre>`; vpnProbe(); return; }
    if (t === "inbox") { renderInbox(); return; }
    $("#nt-go").onclick = runTool;
  }

  const show = (txt) => { const o = $("#nt-out"); o.hidden = false; o.textContent = txt; };

  async function runTool() {
    const btn = $("#nt-go"); btn.disabled = true;
    try {
      if (TOOL === "fetch") {
        const out = await api("/v1/network/fetch", { method: "POST", body: { url: $("#nt-url").value.trim() } });
        show(`HTTP ${out.status}\n\n${typeof out.body === "string" ? out.body : JSON.stringify(out.body, null, 2)}`.slice(0, 4000));
      } else if (TOOL === "dns") {
        show(JSON.stringify(await api("/v1/network/dns?name=" + encodeURIComponent($("#nt-host").value.trim())), null, 2));
      } else if (TOOL === "ping") {
        let u = $("#nt-host").value.trim(); if (!/^https?:\/\//.test(u)) u = "https://" + u;
        const t0 = performance.now();
        const out = await api("/v1/network/fetch", { method: "POST", body: { url: u } });
        const ms = Math.round(performance.now() - t0);
        show(`reachable from the Stew engine\nurl     ${u}\nstatus  HTTP ${out.status}\nround trip  ${ms} ms (browser to engine to target and back)`);
      } else if (TOOL === "route") {
        const host = $("#nt-host").value.trim();
        const d = await api("/v1/network/dns?name=" + encodeURIComponent(host));
        show("DNS\n" + JSON.stringify(d, null, 2));
      }
    } catch (e) { show("Error: " + e.message); } finally { btn.disabled = false; }
  }

  async function vpnProbe() {
    try {
      const regs = (await api("/v1/vpn/regions")).regions || [];
      const live = regs.filter((r) => r.live);
      show(live.length ? live.map((r) => `${r.name.padEnd(16)} live   ${r.endpoint}`).join("\n") : "No node is answering.");
    } catch (e) { show("Error: " + e.message); }
  }

  async function renderInbox() {
    const P = $("#nt-panel");
    P.innerHTML = `<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><button class="btn btn-primary btn-sm" id="nt-inbox-new">${INBOX ? "New inbox" : "Create inbox"}</button>
      ${INBOX ? `<button class="btn btn-sm" id="nt-inbox-poll">Check for requests</button>` : ""}</div><div id="nt-inbox-body"></div>`;
    const body = $("#nt-inbox-body");
    if (INBOX) {
      body.innerHTML = `<div class="nb-note ok" style="margin:0 0 10px">Send any request to:<br><code style="word-break:break-all">${esc(INBOX.url)}</code></div><pre class="nb-out" id="nt-inbox-out">Waiting for requests…</pre>`;
      $("#nt-inbox-poll").onclick = pollInbox;
    } else body.innerHTML = `<div class="nb-note">Create an inbox to test webhooks without running a server.</div>`;
    $("#nt-inbox-new").onclick = async () => {
      try { INBOX = await api("/v1/network/inbox", { method: "POST" }); toast("Inbox ready"); renderInbox(); } catch (e) { toast(e.message, true); }
    };
  }
  async function pollInbox() {
    try {
      const out = await api("/v1/network/inbox/" + INBOX.id);
      const msgs = out.messages || [];
      $("#nt-inbox-out").textContent = msgs.length
        ? msgs.slice(-8).reverse().map((m) => `${m.method}  ${typeof m.body === "string" ? m.body : JSON.stringify(m.body)}`.slice(0, 300)).join("\n")
        : "No requests received yet. Send one to the URL above, then check again.";
    }
    catch (e) { $("#nt-inbox-out").textContent = "Error: " + e.message; }
  }

  function wireNet() {
    window.__nebulaNet = loadNet;
    $("#nt-refresh").onclick = loadNet;
    $$("#nt-tools .nb-tool").forEach((b) => b.onclick = () => panel(b.dataset.t));
    $("#nt-auto").onclick = (e) => {
      const on = e.currentTarget.classList.toggle("on");
      clearInterval(AUTO); if (on) AUTO = setInterval(loadNet, 30000);
      toast(on ? "Checking every 30 seconds" : "Auto-refresh off");
    };
    panel("fetch"); loadNet();
  }

  /* ── mount ────────────────────────────────────────────────────────── */
  const modalCss = `<style>#nb-modal .nb-modal-bg{position:fixed;inset:0;background:rgba(2,6,16,.72);backdrop-filter:blur(6px);display:grid;place-items:center;z-index:80;padding:16px}
  #nb-modal .nb-modal-box{width:100%;max-width:640px}@media(max-width:560px){#nb-modal .nb-cb{grid-template-columns:1fr!important}}</style>`;

  function swap(id, html, wire) {
    const old = $("#v-" + id);
    const sec = document.createElement("section");
    sec.className = "view"; sec.id = "v-" + id; sec.hidden = old ? old.hidden : true; sec.innerHTML = html;
    // keep any card another script already attached (e.g. Network engineering)
    const keep = old ? $("#ne-card", old) : null;
    if (old) old.replaceWith(sec); else ($("main") || document.body).appendChild(sec);
    if (keep) { keep.style.marginTop = "16px"; sec.appendChild(keep); }
    wire();
  }

  let mounted = false;
  function mount() {
    if (mounted || !$("#app") || $("#app").hidden) return;
    mounted = true;
    document.body.classList.add("nebula");
    const oldCss = document.getElementById("vpn-css"); if (oldCss) oldCss.remove();
    document.head.insertAdjacentHTML("beforeend", modalCss);
    swap("vpn", vpnHtml, wireVpn);
    swap("network", netHtml, wireNet);
  }
  document.body.classList.add("nebula-auth");
  const t = setInterval(() => { if ($("#app") && !$("#app").hidden) { clearInterval(t); setTimeout(mount, 50); } }, 150);
  document.addEventListener("click", (e) => {
    const a = e.target.closest('[data-view="vpn"]');
    if (a && mounted) loadVpn();
  });
})();
