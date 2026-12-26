/* Stew Cloud console. Plain JS, no build step, no framework.
   Structure follows Render's dashboard: workspace sidebar, sticky topbar,
   page header per view, card grid, dense tables with status pills. */
(() => {
  "use strict";
  let BASE = "/api";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n || 0).toLocaleString("en-NG");
  const bytes = (b) => { b = Number(b || 0); const u = ["B", "KB", "MB", "GB"]; let i = 0; while (b >= 1024 && i < 3) { b /= 1024; i++; } return `${b.toFixed(b < 10 && i > 0 ? 1 : 0)} ${u[i]}`; };
  const naira = (n) => "₦" + Number(n || 0).toLocaleString("en-NG");
  const ago = (ts) => { const s = Math.max(0, Date.now() / 1000 - Number(ts || 0)); if (s < 60) return "just now"; if (s < 3600) return Math.floor(s / 60) + "m ago"; if (s < 86400) return Math.floor(s / 3600) + "h ago"; return Math.floor(s / 86400) + "d ago"; };

  let TOKEN = localStorage.getItem("stew_token") || "";
  let OVERVIEW = null, SESSION = null, VIEW = "overview";

  /* ── transport ───────────────────────────────────── */
  async function api(path, opts = {}) {
    const { method = "GET", body, form, retry = true } = opts;
    const headers = {};
    if (TOKEN) headers.Authorization = "Bearer " + TOKEN;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { headers["content-type"] = "application/json"; payload = JSON.stringify(body); }
    let res;
    try {
      res = await fetch(BASE + path, { method, headers, body: payload, cache: "no-store" });
    } catch (e) {
      if (retry) { await new Promise((r) => setTimeout(r, 1200)); return api(path, { ...opts, retry: false }); }
      throw new Error("Cannot reach the Stew Cloud engine. Check your connection and retry.");
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
    if (!res.ok) {
      const msg = data.detail || data.error || data.message || `Request failed (${res.status})`;
      const err = new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
      err.status = res.status;
      // A product that is switched off should not look like a broken button:
      // turn it on for this workspace and retry the same request once.
      const off = /^Stew (\w+) is turned off/i.exec(err.message);
      if (off && opts.autoEnable !== false) {
        const pid = off[1].toLowerCase();
        try {
          await fetch(BASE + "/v1/console/products/" + pid, { method: "POST", headers: { Authorization: "Bearer " + TOKEN } });
          toast("Turned " + off[1] + " on for this workspace");
          if (OVERVIEW) renderOverview().catch(() => {});
          return api(path, { ...opts, autoEnable: false });
        } catch (_) { /* fall through to the original error */ }
      }
      throw err;
    }
    return data;
  }

  function toast(msg, bad) {
    const t = $("#toast"); t.textContent = msg;
    t.style.borderColor = bad ? "rgba(255,125,156,.5)" : "var(--line-2)";
    t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2600);
  }
  const notice = (html) => { $("#notice").innerHTML = html || ""; };

  window.addEventListener("error", (e) => toast(e.message || "Something failed", true));
  window.addEventListener("unhandledrejection", (e) => {
    const m = (e.reason && e.reason.message) || "Something failed";
    if (!/^Stew \w+ is turned off/i.test(m)) toast(m, true);
  });

  /* ── auth ────────────────────────────────────────── */
  let MODE = "in";
  $("#tab-in").onclick = () => setMode("in");
  $("#tab-up").onclick = () => setMode("up");
  function setMode(m) {
    MODE = m;
    $("#tab-in").classList.toggle("on", m === "in");
    $("#tab-up").classList.toggle("on", m === "up");
    $("#auth-title").textContent = m === "in" ? "Sign in to the console" : "Create your account";
    $("#name-field").hidden = m === "in";
    $("#auth-submit").textContent = m === "in" ? "Sign in" : "Create account";
    $("#auth-msg").innerHTML = "";
  }
  $("#auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("#auth-submit"); btn.disabled = true; const label = btn.textContent; btn.textContent = "Working…";
    $("#auth-msg").innerHTML = "";
    try {
      const email = $("#a-email").value.trim(), password = $("#a-pass").value;
      const path = MODE === "in" ? "/v1/auth/login" : "/v1/auth/signup";
      const body = MODE === "in" ? { email, password } : { email, password, name: $("#a-name").value.trim() };
      const out = await api(path, { method: "POST", body });
      TOKEN = out.token; localStorage.setItem("stew_token", TOKEN);
      await boot();
    } catch (err) {
      $("#auth-msg").innerHTML = `<div class="err">${esc(err.message)}</div>`;
    } finally { btn.disabled = false; btn.textContent = label; }
  };
  $("#key-form").onsubmit = async (e) => {
    e.preventDefault();
    const key = $("#a-key").value.trim();
    if (!key.startsWith("stew_")) return ($("#auth-msg").innerHTML = `<div class="err">That does not look like a Stew key.</div>`);
    TOKEN = key; localStorage.setItem("stew_token", TOKEN);
    try { await boot(); } catch (err) {
      TOKEN = ""; localStorage.removeItem("stew_token");
      $("#auth-msg").innerHTML = `<div class="err">${esc(err.message)}</div>`;
    }
  };
  async function signOut() {
    try { await api("/v1/auth/logout", { method: "POST" }); } catch {}
    TOKEN = ""; localStorage.removeItem("stew_token");
    $("#app").hidden = true; $("#auth").hidden = false; location.hash = "";
  }
  $("#btn-out").onclick = signOut;
  $("#sign-out").onclick = signOut;

  /* ── shell ───────────────────────────────────────── */
  async function boot() {
    SESSION = await api("/v1/auth/session");
    OVERVIEW = await api("/v1/console/overview");
    renderMap().catch(() => {}); renderStacks().catch(() => {});
    $("#auth").hidden = true; $("#app").hidden = false;
    paintIdentity();
    paintDots();
    route(location.hash.replace("#", "") || "overview");
    const av = $("#top-av"), ws = $("#ws");
    if (av) { av.style.cursor = "pointer"; av.onclick = () => (location.hash = "profile"); }
    if (ws) { ws.style.cursor = "pointer"; ws.onclick = () => (location.hash = "profile"); }
  }

  function paintIdentity() {
    const a = SESSION.account || {}, plan = (a.plan || "free");
    const initials = (a.name || a.email || "S").trim().slice(0, 1).toUpperCase();
    $("#ws-name").textContent = a.company || a.name || a.email || "Workspace";
    $("#ws-plan").textContent = plan + " plan";
    $("#ws-av").textContent = initials; $("#top-av").textContent = initials;
    $("#plan-pill").textContent = plan.charAt(0).toUpperCase() + plan.slice(1);
    $("#plan-pill").className = "pill " + (plan === "free" ? "lemon" : "live");
    const l = SESSION.limits || {};
    $("#s-calls-d").textContent = `of ${num(l.calls_day)} allowed`;
    $("#u-cap").textContent = `cap ${num(l.calls_day)}`;
    $("#u-tokens-cap").textContent = `cap ${num(l.ai_tokens_month)}`;
    $("#u-bytes-cap").textContent = `cap ${num(l.storage_mb)} MB`;
    $("#u-jobs-cap").textContent = `cap ${num(l.jobs_month)} / mo`;
  }

  function paintDots() {
    const prods = (OVERVIEW && OVERVIEW.products) || [];
    $$("[data-dot]").forEach((d) => {
      const p = prods.find((x) => x.id === d.dataset.dot);
      d.className = "nav-dot" + (p && p.enabled ? " live" : "");
    });
  }

  const TITLES = { overview: "Dashboard", products: "Products", keys: "API keys", usage: "Usage", billing: "Billing", storage: "Storage", database: "Database", memory: "Memory", vector: "Vector", jobs: "Jobs", ai: "AI", tony: "Tony", network: "Network", providers: "Providers", vault: "Vault", profile: "Profile", settings: "Settings" };

  function route(v) {
    if (!TITLES[v] && !document.getElementById("v-" + v)) v = "overview";
    if (!TITLES[v]) TITLES[v] = v === "vpn" ? "VPN" : v === "bus" ? "Bus" : v === "guard" ? "Guard" : v;
    VIEW = v;
    $$(".view").forEach((s) => (s.hidden = s.id !== "v-" + v));
    $$(".nav-item[data-view]").forEach((n) => n.classList.toggle("on", n.dataset.view === v));
    $("#crumb").textContent = TITLES[v];
    document.title = TITLES[v] + " — Stew Cloud";
    $("#sb").classList.remove("open");
    notice("");
    const fn = RENDER[v];
    if (fn) Promise.resolve(fn()).catch((e) => notice(`<div class="err">${esc(e.message)}</div>`));
  }
  window.addEventListener("hashchange", () => route(location.hash.replace("#", "") || "overview"));
  document.addEventListener("click", (e) => {
    const go = e.target.closest("[data-go]");
    if (go) { location.hash = go.dataset.go; return; }
    const nv = e.target.closest(".nav-item[data-view]");
    if (nv) { e.preventDefault(); location.hash = nv.dataset.view; return; }
    const any = e.target.closest("[data-view]");
    if (any && any.dataset.view) { e.preventDefault(); location.hash = any.dataset.view; }
  });
  $("#burger").onclick = () => $("#sb").classList.toggle("open");
  $("#nav-search").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const q = e.target.value.toLowerCase().trim(); if (!q) return;
    const hit = Object.keys(TITLES).find((k) => k.startsWith(q) || TITLES[k].toLowerCase().includes(q));
    if (hit) { location.hash = hit; e.target.value = ""; } else toast("No page matches that", true);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") { e.preventDefault(); $("#nav-search").focus(); }
  });

  /* ── overview ────────────────────────────────────── */
  async function renderOverview() {
    OVERVIEW = await api("/v1/console/overview");
    const u = OVERVIEW.usage || {}, st = OVERVIEW.storage || {};
    $("#s-calls").textContent = num(u.today_calls);
    $("#s-products").textContent = (OVERVIEW.products || []).filter((p) => p.enabled).length;
    $("#s-files").textContent = num(st.files);
    $("#s-files-d").textContent = bytes(st.bytes) + " used";
    const keys = OVERVIEW.keys || [];
    $("#s-keys").textContent = num(keys.length);
    $("#s-keys-d").textContent = keys.filter((k) => k.revoked).length + " revoked";

    const series = (u.series || []).slice(-14);
    const max = Math.max(1, ...series.map((s) => s.calls));
    $("#chart").innerHTML = series.length
      ? series.map((s) => `<div class="bar" style="height:${Math.max(4, (s.calls / max) * 92)}%" data-tip="${s.day}: ${num(s.calls)} calls"></div>`).join("")
      : `<div class="empty" style="width:100%"><h3>No calls yet</h3><p>Make one request and it appears here.</p></div>`;
    $("#chart-x").innerHTML = series.map((s) => `<span>${s.day.slice(5)}</span>`).join("");
    $("#chart-sub").textContent = series.length ? `${series.length} day${series.length > 1 ? "s" : ""} of data` : "";

    const feed = OVERVIEW.activity || [];
    $("#feed").innerHTML = feed.length
      ? `<table class="tbl">${feed.slice(0, 8).map((a) => `<tr><td class="name">${esc(a.kind)}</td><td class="dim">${esc(a.detail || "")}</td><td class="dim right">${ago(a.ts)}</td></tr>`).join("")}</table>`
      : `<div class="empty"><h3>Nothing yet</h3><p>Account events and product calls show up here.</p></div>`;

    $("#ov-products").innerHTML = productTable((OVERVIEW.products || []).slice(0, 8), false);
    paintDots();
  }

  /* ── products ────────────────────────────────────── */
  function productTable(prods, withToggle = true) {
    if (!prods.length) return `<div class="empty"><h3>No products</h3></div>`;
    return `<table class="tbl"><thead><tr><th>Product</th><th>Status</th><th>Endpoint</th><th class="right">Calls today</th>${withToggle ? '<th class="right">Action</th>' : ""}</tr></thead><tbody>` +
      prods.map((p) => `<tr>
        <td><div class="name">${esc(p.name)}</div><div class="dim" style="font-size:11.5px">${esc(p.tagline || p.short || "")}</div></td>
        <td><span class="pill ${p.enabled ? "live" : "off"}">${p.enabled ? "Enabled" : "Off"}</span></td>
        <td class="mono dim" style="font-size:11.5px">${esc((p.method || "POST") + " " + (p.endpoint || ""))}</td>
        <td class="right">${num(p.calls_today)}</td>
        ${withToggle ? `<td class="right"><button class="btn btn-sm ${p.enabled ? "" : "btn-primary"}" data-prod="${p.id}" data-on="${p.enabled ? 1 : 0}">${p.enabled ? "Turn off" : "Turn on"}</button></td>` : ""}
      </tr>`).join("") + `</tbody></table>`;
  }
  async function renderProducts() {
    OVERVIEW = await api("/v1/console/overview");
    $("#products-table").innerHTML = productTable(OVERVIEW.products || []);
    paintDots();
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-prod]"); if (!b) return;
    const pid = b.dataset.prod, on = b.dataset.on === "1";
    b.disabled = true;
    try {
      await api(`/v1/console/products/${pid}`, { method: on ? "DELETE" : "POST" });
      toast(`${pid} ${on ? "turned off" : "turned on"}`);
      await renderProducts();
    } catch (err) { toast(err.message, true); }
    finally { b.disabled = false; }
  });

  /* ── keys ────────────────────────────────────────── */
  async function renderKeys() {
    OVERVIEW = await api("/v1/console/overview");
    const keys = OVERVIEW.keys || [];
    $("#keys-table").innerHTML = keys.length
      ? `<table class="tbl"><thead><tr><th>Label</th><th>Key</th><th>Scopes</th><th>Created</th><th>Last used</th><th class="right">Action</th></tr></thead><tbody>` +
        keys.map((k) => `<tr><td class="name">${esc(k.label)}</td><td class="mono dim">${esc(k.prefix)}…</td>
          <td class="dim">${esc(k.scopes === "*" ? "all products" : k.scopes)}</td>
          <td class="dim">${ago(k.created_at)}</td><td class="dim">${k.last_used ? ago(k.last_used) : "never"}</td>
          <td class="right">${k.revoked ? '<span class="pill bad">Revoked</span>' : `<button class="btn btn-sm btn-danger" data-revoke="${k.id}">Revoke</button>`}</td></tr>`).join("") +
        `</tbody></table>`
      : `<div class="empty"><h3>No keys yet</h3><p>Create a key to call any product.</p><button class="btn btn-primary btn-sm" onclick="document.getElementById('new-key').click()">Create key</button></div>`;
  }
  $("#new-key").onclick = async () => {
    const label = prompt("Label for this key (e.g. production, laptop)", "default");
    if (label === null) return;
    try {
      const out = await api("/v1/console/keys", { method: "POST", body: { label: label || "key", scopes: ["*"] } });
      const key = out.api_key || out.key || "";
      $("#keys-table").innerHTML = `<div class="card-b"><div class="ok">Key created. Copy it now, it is shown once.</div>
        <div class="keybox"><span id="new-key-val">${esc(key)}</span><button class="btn btn-sm" id="copy-new">Copy</button></div></div>` + $("#keys-table").innerHTML;
      $("#copy-new").onclick = () => navigator.clipboard.writeText(key).then(() => toast("Copied"));
      await renderKeys().catch(() => {});
    } catch (err) { toast(err.message, true); }
  };
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-revoke]"); if (!b) return;
    if (!confirm("Revoke this key? Anything using it stops working immediately.")) return;
    try { await api(`/v1/console/keys/${b.dataset.revoke}`, { method: "DELETE" }); toast("Key revoked"); await renderKeys(); }
    catch (err) { toast(err.message, true); }
  });

  /* ── usage ───────────────────────────────────────── */
  async function renderUsage() {
    OVERVIEW = await api("/v1/console/overview");
    const u = OVERVIEW.usage || {}, l = SESSION.limits || {};
    const by = u.by_service || [];
    $("#u-calls").textContent = num(u.today_calls);
    const tokens = (by.find((s) => s.service === "ai_tokens") || {}).units || 0;
    $("#u-tokens").textContent = num(tokens);
    $("#u-bytes").textContent = bytes((OVERVIEW.storage || {}).bytes);
    const jobs = (OVERVIEW.products || []).find((p) => p.id === "jobs");
    $("#u-jobs").textContent = num((jobs && jobs.usage && jobs.usage.queued) || 0);
    $("#usage-table").innerHTML = by.length
      ? `<table class="tbl"><thead><tr><th>Product</th><th class="right">Calls</th><th class="right">Units</th><th class="right">Share</th></tr></thead><tbody>` +
        by.map((s) => `<tr><td class="name">${esc(s.service)}</td><td class="right">${num(s.calls)}</td><td class="right">${num(Math.round(s.units))}</td>
          <td class="right dim">${u.today_calls ? Math.round((s.calls / u.today_calls) * 100) : 0}%</td></tr>`).join("") + `</tbody></table>`
      : `<div class="empty"><h3>No usage today</h3><p>Call any product and the breakdown appears here.</p></div>`;
  }

  /* ── billing ─────────────────────────────────────── */
  async function renderBilling() {
    const [pricing, session] = await Promise.all([api("/v1/pricing"), api("/v1/auth/session")]);
    SESSION = session;
    const plans = pricing.plans || [];
    const current = plans.find((p) => p.id === (session.account.plan || "free")) || plans[0];
    $("#bill-plan").textContent = current.name;
    $("#bill-price").textContent = current.price_ngn ? naira(current.price_ngn) + "/mo" : "Free";
    $("#bill-tagline").textContent = current.tagline || "";
    $("#bill-limits").innerHTML = Object.entries(current.limits || {}).map(([k, v]) => `<dt>${esc(k.replace(/_/g, " "))}</dt><dd>${num(v)}</dd>`).join("");
    $("#plans").innerHTML = `<table class="tbl"><thead><tr><th>Plan</th><th class="right">Price</th><th class="right">Action</th></tr></thead><tbody>` +
      plans.map((p) => `<tr><td><div class="name">${esc(p.name)}</div><div class="dim" style="font-size:11.5px">${esc(p.tagline || "")}</div></td>
        <td class="right">${p.price_ngn ? naira(p.price_ngn) : "Free"}</td>
        <td class="right">${p.id === current.id ? '<span class="pill live">Current</span>' : `<button class="btn btn-sm" data-plan="${p.id}">Choose</button>`}</td></tr>`).join("") +
      `</tbody></table>`;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-plan]"); if (!b) return;
    b.disabled = true;
    try {
      const out = await api("/v1/console/upgrade", { method: "POST", body: { plan: b.dataset.plan, annual: false } });
      if (out.authorization_url) { toast("Opening Paystack checkout…"); location.href = out.authorization_url; }
      else toast("Checkout created");
    } catch (err) { toast(err.message, true); b.disabled = false; }
  });



  /* theme */
  (function () {
    const root = document.documentElement;
    const btn = document.getElementById("theme-toggle");
    if (!btn) return;
    btn.addEventListener("click", () => {
      const order = ["dark", "light", "mono"];
      const cur = root.getAttribute("data-theme") || "dark";
      const next = order[(order.indexOf(cur) + 1) % order.length];
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("stew-theme", next); } catch (e) {}
    });
  })();

  /* regional map + stack totals */
  const LAND = "M311.8,399.6L319.3,401.9L318.1,403.3L314.0,402.5L310.7,404.5L307.7,404.2L299.3,401.4L292.6,396.8L302.5,400.2L307.4,395.9L309.3,396.2L311.8,399.6ZM337.4,391.9L339.6,393.2L338.8,394.2L331.4,395.3L330.0,394.0L337.4,391.9ZM695.2,388.1L691.0,388.3L691.5,385.1L695.9,386.3L695.2,388.1ZM902.1,363.1L911.9,363.5L910.9,370.0L905.7,371.0L902.0,364.3L902.1,363.1ZM980.0,362.5L984.0,364.9L979.8,370.5L980.8,371.8L976.3,372.9L973.9,377.5L970.4,379.6L963.0,378.4L964.0,375.3L973.7,369.5L978.0,363.8L980.0,362.5ZM984.2,348.0L987.0,353.4L987.1,351.5L991.0,355.2L995.9,354.7L994.4,358.8L992.2,358.7L988.9,364.7L986.8,365.8L985.1,364.7L986.7,362.4L985.8,360.9L982.8,359.7L984.9,357.8L985.3,353.8L979.5,345.9L984.2,348.0ZM964.2,311.6L959.7,310.2L955.6,305.8L958.4,306.8L964.2,311.6ZM995.5,298.2L996.0,300.4L992.7,300.5L993.5,298.3L995.5,298.2ZM639.0,287.7L639.9,293.6L638.0,293.6L638.3,296.9L630.8,319.3L626.1,321.1L622.3,319.4L620.2,311.3L623.3,305.8L622.1,298.4L623.5,295.0L628.6,293.8L632.5,290.5L636.7,283.4L639.0,287.7ZM895.9,279.6L899.8,290.4L901.6,289.4L903.8,291.6L906.6,302.7L913.5,306.6L915.8,312.1L918.7,312.2L919.2,315.2L925.4,322.4L926.6,328.1L924.7,337.9L917.6,349.1L916.7,354.0L906.4,358.4L902.4,356.7L902.9,355.3L898.9,357.8L890.7,355.6L887.7,350.4L883.7,348.9L883.9,345.5L880.1,347.9L883.0,343.4L882.8,341.4L877.7,346.9L875.6,345.8L873.0,340.6L864.8,337.5L850.4,339.5L845.1,341.6L843.5,344.1L833.0,344.4L827.8,347.4L824.0,347.3L819.5,345.0L821.4,342.4L821.4,337.8L814.8,322.5L816.1,323.7L815.1,321.2L817.3,323.1L815.0,317.7L817.1,310.4L817.3,312.5L824.2,307.5L835.7,304.7L841.7,295.6L842.9,298.0L844.1,297.4L843.1,296.1L843.9,294.8L845.2,295.4L849.1,289.5L853.0,288.4L856.6,291.3L860.1,291.6L859.5,290.1L862.8,284.8L868.3,283.7L866.2,281.3L867.7,280.9L875.8,284.0L879.1,282.9L880.4,284.3L877.7,287.0L876.4,291.7L889.5,299.2L892.4,295.5L893.6,284.5L895.9,279.6ZM835.3,278.4L834.2,278.5L830.5,276.5L833.1,276.0L835.3,278.4ZM853.7,273.3L842.9,278.4L847.5,274.0L853.7,273.3ZM827.5,272.5L830.9,274.2L824.3,275.1L825.2,273.5L827.5,272.5ZM841.4,272.5L841.0,274.0L833.1,274.5L835.3,272.9L841.4,272.5ZM794.6,266.4L807.1,269.1L807.7,268.0L821.4,273.3L818.2,274.3L792.7,269.0L794.6,266.4ZM922.2,265.2L917.3,267.5L912.0,266.0L916.2,265.3L917.1,263.9L917.3,265.4L918.9,265.2L921.2,263.2L920.9,261.6L923.2,262.0L922.2,265.2ZM862.4,258.6L863.4,260.7L855.3,259.4L855.9,257.9L862.4,258.6ZM925.4,262.5L924.5,263.2L923.4,260.5L918.5,257.6L922.9,259.0L925.4,262.5ZM872.6,253.2L873.4,257.7L876.3,259.4L878.6,256.4L884.2,254.7L901.6,260.7L905.5,265.2L910.1,266.9L910.8,268.4L908.3,268.7L908.9,270.5L918.6,279.4L910.9,278.1L905.7,272.4L902.1,271.2L898.0,272.9L898.4,275.0L896.2,275.9L886.5,272.5L882.3,273.4L885.2,270.3L883.1,265.0L871.3,259.8L869.4,261.4L866.6,257.8L871.4,256.2L867.3,256.1L862.6,252.6L867.7,251.0L872.6,253.2ZM847.9,246.1L843.6,249.3L833.8,249.3L833.4,251.4L835.9,253.9L842.6,251.7L837.5,255.3L842.1,264.8L839.5,264.7L840.9,262.4L837.5,262.7L836.0,257.3L834.2,258.1L834.5,265.4L831.6,264.9L831.9,259.7L829.9,257.8L833.4,248.4L835.8,246.4L841.5,247.6L847.9,246.1ZM857.5,246.9L857.3,249.3L855.9,249.0L855.8,252.5L853.9,247.2L855.4,244.0L857.5,246.9ZM793.9,266.3L790.9,266.3L785.0,261.7L773.9,244.9L764.7,234.8L770.8,235.4L779.6,244.2L782.4,244.2L788.4,249.7L787.3,252.0L794.7,258.5L793.9,266.3ZM827.4,244.9L830.5,247.5L827.3,247.8L826.4,252.2L823.8,254.1L822.6,261.1L822.2,260.2L819.1,261.4L814.6,258.7L811.3,259.7L810.3,258.3L806.2,258.2L805.8,254.4L803.0,251.3L803.0,246.3L804.6,244.4L808.8,244.9L809.4,242.5L813.9,241.4L824.2,230.8L831.1,235.0L825.9,241.0L827.4,244.9ZM850.6,224.2L851.5,230.0L850.5,232.6L849.5,229.7L848.2,231.1L848.3,234.5L845.1,232.9L845.1,229.6L843.4,228.2L838.7,230.0L843.0,225.9L844.0,227.1L848.5,225.0L848.4,222.9L850.6,224.2ZM725.6,232.8L723.2,233.4L721.9,231.2L722.6,222.7L727.2,229.1L725.6,232.8ZM844.7,218.8L841.7,224.9L839.9,223.0L841.5,219.8L843.1,219.6L842.6,221.5L844.7,218.8ZM832.5,220.7L825.5,226.8L832.0,218.4L832.5,220.7ZM838.6,217.0L842.0,217.8L838.9,221.0L839.0,218.3L838.6,217.0ZM848.6,216.2L849.4,219.3L847.3,218.6L848.0,221.2L846.7,221.8L845.3,218.1L846.9,217.2L845.2,215.1L848.6,216.2ZM835.3,198.6L839.6,198.7L840.3,202.5L838.0,205.7L838.1,210.2L844.3,211.7L844.7,215.2L841.5,212.4L840.8,213.4L839.0,211.7L835.1,211.5L836.1,209.7L833.5,208.4L833.0,204.5L834.1,205.5L835.3,198.6ZM288.3,200.3L285.5,200.8L282.4,199.4L286.4,198.9L288.3,200.3ZM296.1,195.4L305.7,195.4L310.2,198.3L309.2,199.4L303.7,198.8L301.7,201.1L299.0,199.4L293.2,199.0L299.1,198.1L296.1,195.4ZM806.5,198.1L804.1,199.5L801.8,198.6L801.7,196.2L807.7,194.2L806.5,198.1ZM70.0,195.8L66.8,197.1L67.1,193.7L70.0,195.8ZM271.5,185.6L282.4,187.5L293.9,193.7L284.0,194.8L285.9,193.3L283.0,192.4L281.3,190.0L271.8,187.8L272.8,187.1L264.0,189.2L271.5,185.6ZM838.8,180.6L835.4,189.0L833.6,184.6L837.5,179.7L838.8,180.6ZM874.0,155.1L872.8,157.8L871.6,156.9L869.5,159.2L867.7,158.4L869.2,155.4L874.0,155.1ZM596.0,150.9L591.6,154.0L589.6,152.5L591.5,151.7L596.0,150.9ZM565.8,150.8L567.4,151.8L573.0,151.9L568.7,153.0L565.3,152.0L565.8,150.8ZM543.1,143.8L541.9,148.3L534.5,145.5L534.9,144.1L543.1,143.8ZM525.6,135.5L527.2,137.5L526.9,141.2L524.5,141.9L522.7,136.2L525.6,135.5ZM891.6,144.0L889.6,152.4L881.2,153.9L877.2,157.0L875.3,156.0L875.2,153.9L863.9,155.9L866.7,157.9L864.8,162.6L863.0,163.8L861.7,162.7L862.4,160.2L859.5,157.5L868.4,151.6L876.9,151.3L879.8,146.4L881.6,147.7L887.3,143.8L889.0,140.4L888.6,137.3L889.7,135.6L892.7,135.1L894.1,141.2L891.6,144.0ZM526.1,130.5L525.6,135.1L523.7,132.6L526.1,130.5ZM899.8,127.3L903.7,126.7L904.3,129.8L900.2,130.6L897.7,133.3L893.4,131.4L891.9,134.5L888.8,134.5L888.4,131.8L889.8,129.6L892.7,129.5L894.4,123.5L899.8,127.3ZM322.2,119.3L325.2,121.1L327.7,121.0L325.3,122.3L321.1,120.2L322.2,119.3ZM328.3,113.6L323.4,112.8L320.8,111.5L325.4,111.9L328.3,113.6ZM156.9,115.2L151.0,114.4L144.3,111.1L143.4,109.0L150.7,110.3L156.9,115.2ZM346.1,106.7L342.2,111.6L344.0,110.7L345.9,111.3L344.9,112.3L351.5,113.2L350.6,115.2L352.5,114.8L353.8,118.0L352.6,120.4L349.5,120.0L349.3,117.4L346.1,119.8L344.5,119.7L346.4,118.4L343.7,117.7L335.4,117.8L336.7,116.0L335.5,115.2L340.7,109.1L346.1,106.7ZM130.1,99.5L134.0,99.7L133.2,102.8L135.6,105.1L130.4,101.6L130.1,99.5ZM896.3,99.0L901.8,114.0L897.7,113.0L896.0,117.1L898.7,119.9L898.6,121.8L896.5,120.2L894.7,122.3L894.9,108.5L893.3,105.7L893.6,101.9L896.1,100.7L895.0,99.4L896.3,99.0ZM481.1,104.8L472.3,106.1L474.5,103.2L473.1,100.3L481.3,96.7L484.3,98.5L481.1,104.8ZM535.3,95.5L533.6,97.8L530.3,95.1L534.4,94.1L535.3,95.5ZM77.4,90.0L72.2,92.4L70.4,90.4L74.4,89.0L77.4,90.0ZM491.7,87.1L488.7,90.1L494.6,89.8L491.3,94.5L494.2,94.7L501.3,103.0L504.7,103.5L502.9,106.1L504.0,107.5L485.4,111.2L484.0,110.7L490.5,107.1L485.4,105.6L488.3,104.7L486.7,103.2L487.3,101.4L491.4,101.7L491.8,100.0L486.5,97.8L486.0,95.0L484.5,96.4L482.9,92.3L486.1,87.1L491.7,87.1ZM272.5,75.8L269.3,77.3L266.7,76.5L268.7,75.2L272.5,75.8ZM23.0,72.8L26.4,73.1L31.4,74.2L29.1,75.1L23.5,74.1L23.0,72.8ZM261.4,67.4L264.0,68.8L277.5,73.0L275.0,73.9L269.1,71.9L262.4,74.9L261.5,73.2L257.7,73.5L260.1,72.1L261.4,67.4ZM459.7,65.4L459.1,67.2L462.2,69.1L448.2,73.6L436.8,72.3L439.5,71.1L433.5,69.7L438.3,68.4L432.4,67.7L434.3,65.9L438.5,65.5L442.8,67.4L447.1,65.9L459.7,65.4ZM289.3,63.5L286.1,63.6L285.5,62.3L286.6,60.7L291.3,61.1L289.3,63.5ZM13.8,65.0L15.7,65.7L15.1,63.7L22.6,64.1L28.1,66.7L20.7,68.2L19.6,71.5L10.5,68.5L4.6,68.4L3.0,67.4L3.6,66.4L0.3,67.0L1.6,68.3L0.0,69.5L0.0,58.4L14.1,63.3L13.8,65.0ZM234.3,58.0L232.6,59.0L222.8,57.2L227.2,55.2L234.3,58.0ZM1000.0,53.2L997.0,53.4L996.5,52.5L1000.0,51.3L1000.0,53.2ZM6.7,52.0L0.0,53.2L0.0,51.3L6.7,52.0ZM248.5,57.0L248.5,59.8L252.2,57.6L255.5,59.4L254.7,61.5L257.4,63.3L262.3,58.9L262.4,55.9L270.5,56.5L274.2,57.9L272.3,60.7L274.3,62.2L273.9,63.6L268.5,65.5L261.8,65.1L257.4,70.1L250.2,72.1L248.0,73.3L247.9,75.1L241.2,77.7L238.2,80.8L237.0,86.3L241.1,86.7L243.6,91.4L247.5,90.9L263.9,96.4L271.5,96.8L271.9,102.0L278.0,107.8L281.7,104.0L278.3,98.1L282.7,96.8L287.4,93.0L285.3,88.7L281.9,86.7L285.2,83.7L283.0,76.9L294.9,76.5L301.7,80.2L306.7,80.4L307.5,86.2L312.1,88.3L316.1,86.8L320.6,82.4L329.5,91.8L328.3,93.5L340.7,98.3L341.8,100.6L345.1,102.0L345.3,105.1L333.2,110.4L315.6,110.5L302.5,119.9L309.3,115.8L319.3,113.2L321.7,114.6L319.1,116.5L320.9,121.6L329.1,122.5L331.9,119.4L333.9,122.4L318.4,129.0L316.3,128.8L316.2,126.5L321.0,124.2L313.5,124.6L314.0,125.5L303.6,130.5L303.3,132.4L305.7,134.3L295.2,136.3L300.2,136.3L294.6,136.8L291.9,141.8L290.2,140.3L291.5,143.3L289.1,146.6L289.7,144.6L287.9,141.2L288.0,144.2L286.2,143.8L288.1,144.7L289.6,151.2L274.1,162.7L274.1,166.6L277.6,175.3L276.7,180.0L274.5,180.0L273.0,178.1L269.8,172.5L269.6,169.2L266.4,166.4L263.6,167.7L260.0,165.6L252.3,165.8L251.1,166.2L252.2,168.6L249.6,169.1L239.3,167.5L231.7,171.4L229.5,173.9L230.2,178.1L228.1,187.7L232.5,196.3L237.7,199.6L244.3,198.0L247.9,196.4L249.2,191.7L258.2,190.2L258.8,192.1L256.0,199.3L254.7,198.6L254.6,204.1L253.0,205.9L263.9,205.6L268.3,207.6L267.2,219.2L271.6,225.0L273.8,225.6L279.0,223.3L286.6,226.0L289.8,223.8L291.9,219.2L296.1,218.8L300.7,215.5L302.4,216.4L300.1,218.3L300.8,224.8L302.7,222.6L301.7,219.5L305.1,218.4L305.7,216.2L310.6,220.7L316.0,220.4L319.7,222.0L321.3,220.4L328.1,220.2L325.7,221.1L326.7,222.4L331.0,223.9L331.5,226.2L335.8,227.8L341.3,233.4L350.1,234.0L357.5,238.3L359.7,244.7L361.2,245.2L359.2,249.4L360.0,250.2L364.9,250.7L365.0,253.4L367.2,251.6L375.3,254.3L376.2,257.5L379.4,256.6L388.9,258.0L396.6,263.4L401.1,264.3L403.5,270.4L402.4,275.0L392.6,286.3L390.9,299.6L386.3,310.9L383.4,313.8L376.0,314.9L367.6,319.1L365.3,321.9L364.2,329.7L350.5,345.5L343.8,346.8L337.7,344.2L337.5,345.6L341.0,348.0L342.3,352.5L339.6,356.1L335.5,357.6L326.8,357.9L327.4,363.0L325.7,364.0L319.1,364.1L319.5,366.8L322.9,366.8L323.7,368.2L318.9,370.8L317.9,375.1L313.1,376.5L312.3,378.6L317.7,381.2L316.7,383.7L307.9,390.9L310.7,395.4L303.2,396.9L302.8,399.5L291.8,395.2L290.0,385.2L294.1,380.4L289.9,379.6L292.5,377.1L293.5,372.5L296.6,373.5L298.0,367.7L296.1,367.0L295.3,370.5L293.5,370.1L296.6,359.1L295.6,353.2L296.8,353.1L301.6,340.1L301.4,330.2L303.0,326.8L305.1,304.9L304.5,301.0L301.5,298.2L288.9,290.7L278.4,270.0L274.3,267.0L275.2,265.8L273.9,263.2L278.4,257.4L275.1,256.2L275.2,252.9L277.5,247.9L281.0,246.2L282.1,242.7L285.8,239.3L282.8,226.9L279.0,225.2L276.4,227.5L277.8,229.0L275.3,229.9L274.8,228.3L268.0,226.5L264.0,222.0L263.6,223.5L262.1,222.4L261.9,219.2L256.5,214.1L257.0,213.1L246.6,211.3L237.0,205.0L231.8,206.5L212.5,199.2L207.0,194.6L207.6,190.5L205.5,186.7L188.3,169.6L185.7,163.4L181.2,161.7L181.5,166.2L196.0,185.6L194.4,186.6L188.4,181.3L188.1,177.7L180.4,173.0L182.9,170.6L179.1,167.9L174.2,158.2L170.8,155.5L164.9,153.9L154.4,138.0L154.1,131.2L155.8,123.5L153.6,116.2L158.0,116.6L159.5,119.2L158.8,113.9L146.0,108.8L144.9,104.6L141.3,103.5L140.8,101.2L133.4,95.8L127.6,88.5L120.5,88.3L111.5,84.6L91.3,80.9L88.3,81.5L88.8,83.4L78.6,85.7L79.4,81.3L82.4,80.5L81.6,79.8L72.2,85.1L74.2,86.5L71.6,88.5L59.9,94.5L42.3,98.9L61.9,90.1L63.8,86.3L58.2,87.7L54.6,85.9L50.1,87.0L50.3,84.4L44.9,83.9L38.6,79.2L42.9,74.6L53.4,72.9L51.3,71.1L53.4,70.0L41.8,71.0L33.0,67.6L43.1,65.1L45.4,65.1L45.0,66.5L50.9,66.3L36.8,60.1L38.3,58.7L46.8,57.3L50.3,54.6L65.1,51.8L71.3,53.6L101.1,55.1L120.8,58.6L139.5,55.0L141.4,56.2L144.1,54.2L150.7,57.0L154.4,55.1L154.8,57.2L162.6,56.1L183.6,60.0L179.7,61.4L194.6,61.2L197.6,62.8L200.6,61.4L197.7,60.2L199.5,59.3L205.1,58.9L218.2,62.1L226.5,61.7L226.2,60.0L228.7,59.5L233.0,60.4L233.0,63.1L234.8,60.9L237.0,60.9L238.2,58.1L232.0,55.3L232.2,52.2L235.5,50.2L242.0,51.9L245.8,55.0L243.3,56.4L248.5,57.0ZM182.9,46.9L181.5,48.2L187.7,47.3L191.5,48.7L194.7,47.3L199.5,51.0L200.9,49.8L198.9,47.0L204.1,47.0L207.2,48.1L209.8,52.8L219.5,55.5L219.2,56.7L214.6,56.9L216.4,58.0L215.5,59.0L205.7,57.8L185.2,59.6L174.1,55.7L187.7,54.5L172.5,54.1L171.0,53.0L177.5,51.9L168.3,51.2L172.6,48.0L182.9,46.9ZM209.7,46.1L207.3,47.9L202.9,45.9L207.6,45.4L209.7,46.1ZM287.9,46.9L279.2,47.9L275.3,46.3L276.8,45.1L283.2,45.4L287.9,46.9ZM259.5,46.8L261.7,48.5L264.3,46.3L271.3,45.1L276.1,48.0L275.7,49.8L283.8,47.9L293.8,50.6L294.2,51.9L299.3,51.2L308.9,54.1L314.0,57.8L308.9,59.1L328.2,64.3L322.4,69.4L314.7,65.6L311.1,65.9L310.7,67.5L318.6,71.2L320.4,73.9L319.4,75.9L308.9,72.9L316.2,78.0L302.7,75.2L292.1,70.3L284.1,71.6L281.8,70.6L283.6,68.6L294.6,68.2L293.6,67.2L298.2,63.1L297.4,61.9L286.5,58.6L288.3,57.9L280.7,55.1L264.0,55.6L253.7,54.4L251.4,53.4L254.3,52.2L250.3,52.2L249.4,49.3L251.6,46.9L261.6,45.0L259.5,46.8ZM221.2,44.9L229.5,45.1L230.2,45.9L227.6,47.2L231.8,48.4L231.3,50.9L224.1,51.8L215.3,48.6L221.0,48.0L217.9,46.2L221.2,44.9ZM898.9,46.6L894.7,46.7L888.5,46.2L894.6,44.8L898.9,46.6ZM248.6,44.8L238.1,49.9L235.0,49.8L233.3,46.0L237.5,44.1L248.6,44.8ZM165.4,51.7L158.1,53.1L150.2,50.4L155.7,45.3L153.0,43.6L173.5,43.9L179.1,45.9L168.8,48.6L165.4,51.7ZM918.7,41.4L915.5,42.5L905.9,41.2L906.6,40.3L918.7,41.4ZM240.0,41.7L238.5,42.8L231.1,41.9L236.5,39.9L240.0,41.7ZM903.0,40.1L900.8,42.2L886.0,42.7L880.5,40.9L882.0,39.0L885.6,38.5L903.0,40.1ZM226.4,36.9L228.5,38.2L227.3,41.7L215.3,40.1L215.1,38.0L226.4,36.9ZM195.6,36.7L205.9,39.0L206.4,40.3L204.7,41.7L188.3,43.3L183.7,42.4L189.5,41.2L173.0,41.0L179.4,37.6L197.0,40.4L193.1,37.7L195.6,36.7ZM659.8,53.6L649.1,53.4L643.3,51.5L642.9,50.0L651.2,45.5L648.6,45.1L655.3,42.7L654.5,41.4L669.9,38.2L689.3,36.3L691.3,37.4L662.4,43.6L653.9,49.0L654.5,51.3L659.8,53.6ZM231.3,35.7L245.5,36.7L247.9,37.6L247.3,38.7L252.3,40.0L274.6,39.7L278.2,41.9L272.4,43.2L250.7,43.0L243.3,42.1L242.0,39.2L239.2,38.0L230.2,36.8L231.3,35.7ZM177.2,34.3L176.8,36.5L174.7,37.4L158.7,38.6L169.2,34.7L177.2,34.3ZM797.1,36.2L797.9,37.6L808.5,36.9L817.0,39.3L816.3,40.8L803.9,43.9L813.9,44.5L815.4,46.3L821.0,45.1L842.2,47.3L842.4,45.2L852.7,45.7L857.2,47.1L858.5,48.9L856.8,50.1L864.7,53.4L867.4,50.5L871.8,51.7L888.5,51.4L886.5,48.8L890.2,47.6L915.3,49.4L924.9,53.2L941.7,53.1L944.0,54.3L943.6,56.3L947.1,57.1L966.2,56.7L971.0,59.2L974.5,58.3L972.2,56.5L973.5,55.3L988.1,55.9L1000.0,58.4L1000.0,69.5L992.8,70.5L998.3,75.0L997.9,76.9L992.7,76.3L982.4,78.7L973.1,83.7L969.2,81.7L961.9,83.9L960.7,82.9L954.3,83.7L950.0,88.2L953.3,90.0L952.9,94.0L950.4,94.1L949.2,96.4L950.3,97.6L945.5,99.0L944.5,102.2L940.4,102.9L939.5,105.7L935.5,108.3L931.8,96.2L933.1,92.3L935.6,89.4L939.9,88.7L954.6,80.2L956.9,76.2L953.5,76.5L951.8,78.8L944.8,81.8L942.5,78.4L935.3,79.3L928.4,84.0L930.7,85.7L920.2,86.7L920.4,84.7L916.1,84.3L912.6,85.7L895.0,86.0L875.4,98.0L879.7,98.3L883.8,100.7L888.6,99.5L892.6,102.5L892.7,104.9L890.5,107.7L889.1,115.4L883.9,121.4L874.6,129.4L870.9,131.1L867.4,129.8L861.0,133.5L860.3,136.4L854.3,139.6L853.8,141.1L859.6,147.8L858.6,152.5L851.3,154.5L850.3,148.0L852.4,147.5L850.5,145.1L846.4,144.1L848.1,140.1L845.2,139.1L836.3,142.0L839.4,137.7L837.9,136.3L830.6,141.0L827.9,141.1L826.5,142.4L830.3,146.0L832.5,146.8L835.6,144.8L839.9,146.0L840.3,147.4L836.4,148.2L831.0,153.0L834.0,154.6L838.6,162.0L838.6,164.0L836.8,164.8L839.1,167.1L838.0,171.6L836.5,171.8L829.6,181.8L821.9,186.7L807.7,190.6L806.8,193.5L805.2,193.7L805.2,190.6L801.5,189.7L794.1,195.1L793.5,197.1L802.4,207.6L803.7,212.7L803.3,217.6L792.1,226.1L791.9,222.4L787.5,220.5L785.0,216.1L780.1,214.9L780.5,212.7L778.0,212.8L775.6,224.3L777.4,224.4L779.1,229.4L786.0,234.7L789.5,246.4L787.6,246.6L781.6,242.3L778.0,232.0L773.6,226.7L773.2,228.3L774.3,218.2L769.9,203.0L764.9,206.3L761.6,205.4L762.0,199.4L753.9,186.8L751.4,186.7L750.8,189.3L741.6,190.3L740.3,194.0L736.3,195.9L728.3,204.0L723.1,205.8L721.8,221.2L715.4,227.9L712.8,225.3L704.3,205.6L701.8,190.7L695.8,192.0L692.1,188.6L693.5,187.6L692.6,186.5L687.3,183.5L684.4,179.4L670.8,180.3L659.4,178.5L656.9,174.6L652.0,176.4L643.1,172.6L639.2,166.3L633.3,166.7L635.6,173.1L639.3,175.9L641.1,181.2L641.7,177.8L643.3,178.3L643.9,183.3L650.0,183.0L656.6,176.7L657.9,182.7L663.1,184.5L666.1,188.0L660.6,193.8L660.3,197.4L653.5,202.1L645.5,204.5L644.9,206.7L635.2,211.1L620.8,214.9L618.3,207.7L618.5,203.4L608.7,190.9L606.9,184.2L604.1,182.5L597.6,172.0L596.2,172.1L597.0,168.1L594.2,173.2L590.1,167.1L599.1,183.5L598.7,185.8L602.4,188.9L604.1,198.3L606.7,200.0L609.1,205.8L620.3,215.6L618.7,217.4L623.9,221.0L642.0,216.6L641.8,220.4L632.6,238.3L611.8,257.1L608.9,263.0L607.8,268.0L609.6,269.0L608.9,273.6L612.4,279.9L613.3,290.8L609.6,296.4L603.9,298.9L596.6,305.0L598.9,315.9L590.5,321.5L591.4,322.8L589.5,329.9L578.4,341.0L571.6,344.3L562.7,344.1L554.5,346.7L551.0,344.8L549.8,340.6L550.6,337.9L542.3,325.3L539.6,311.4L532.8,300.2L532.7,293.9L537.9,283.4L538.0,279.8L533.1,264.0L524.4,253.1L527.2,241.5L526.1,239.6L523.6,236.7L516.4,238.2L512.0,232.6L505.2,232.9L494.5,236.9L487.1,235.6L479.1,237.9L475.0,236.6L465.5,229.8L458.8,219.8L453.9,216.2L453.6,212.2L451.0,209.1L454.3,205.2L455.1,199.7L452.9,189.2L459.9,177.1L473.4,166.9L472.7,163.4L474.2,159.5L480.8,155.2L483.5,150.7L494.0,152.3L504.1,148.3L526.4,146.2L528.4,146.6L528.3,148.0L530.8,147.5L529.4,148.9L530.4,150.8L528.7,156.2L542.3,160.4L543.6,162.8L553.0,165.9L555.7,163.9L555.9,160.4L559.8,158.8L580.3,164.2L586.0,162.3L588.8,164.1L593.8,164.0L596.0,162.4L600.0,153.8L600.4,148.2L596.4,147.8L590.3,149.7L588.1,148.2L582.5,149.6L576.8,148.2L573.1,143.9L574.5,141.7L572.7,140.4L575.8,137.7L580.1,137.6L581.2,135.5L586.5,135.9L593.1,133.3L597.7,133.2L606.5,136.3L612.1,136.1L615.8,133.4L615.1,131.5L601.9,124.3L606.2,121.6L604.6,120.5L608.7,118.7L597.1,121.5L597.3,123.2L601.5,123.7L600.9,124.7L594.1,126.8L592.6,126.2L593.2,124.9L590.2,124.1L593.3,122.6L592.5,122.0L585.4,120.6L582.3,124.9L580.1,125.2L576.9,131.7L580.0,136.0L576.7,136.1L573.2,138.5L572.4,136.6L569.2,136.3L565.9,137.0L567.8,138.5L566.4,139.0L562.9,138.2L566.8,145.4L564.2,144.7L565.0,146.1L563.3,146.4L564.3,148.8L562.5,148.9L560.2,147.7L558.7,143.6L553.9,138.2L554.3,134.1L544.5,129.1L541.4,124.8L538.8,125.5L538.7,123.4L536.5,123.0L534.2,123.9L535.0,127.5L542.1,133.5L544.2,133.4L544.1,134.6L551.3,138.4L550.8,139.4L546.9,137.7L545.7,139.5L547.7,140.5L547.4,141.9L544.7,144.5L543.6,144.7L544.7,141.8L542.8,138.8L533.6,134.2L529.2,130.7L528.3,128.0L524.7,126.8L518.1,130.2L508.6,130.3L508.4,133.6L502.3,136.1L499.2,140.8L500.3,142.4L494.0,148.1L487.9,148.1L485.1,150.1L481.9,147.4L475.3,147.6L475.4,143.7L473.5,142.4L475.6,136.8L473.9,130.5L477.8,128.5L494.7,129.4L496.2,127.7L496.7,122.2L491.8,117.9L487.5,116.8L487.2,114.8L495.5,114.9L494.6,111.7L497.3,112.9L503.7,110.8L504.6,108.5L510.6,106.6L513.1,102.5L522.6,101.3L524.4,99.9L522.6,95.8L523.7,91.4L529.4,89.6L528.5,92.0L530.3,93.2L526.8,95.9L527.6,98.3L530.4,100.0L534.8,98.7L539.2,100.7L549.0,97.6L554.6,98.8L559.1,96.7L558.6,92.3L559.9,90.5L562.6,89.6L564.8,91.6L567.0,91.6L567.9,87.8L565.1,87.2L564.8,85.6L577.7,84.8L580.9,83.3L578.0,81.9L563.5,83.8L559.2,81.3L559.8,78.6L558.5,76.1L559.8,74.5L570.6,69.1L566.4,66.6L561.6,67.4L558.9,69.4L559.4,71.1L549.6,75.7L547.6,79.6L552.2,83.1L549.6,86.2L546.7,86.9L544.1,94.2L540.7,93.9L539.2,96.1L536.0,96.2L528.8,84.8L523.3,88.0L519.6,88.7L515.7,87.3L513.9,77.9L529.2,70.9L541.0,61.6L553.3,56.1L564.0,55.0L568.2,52.7L578.2,52.3L586.9,54.3L583.3,55.0L586.4,56.8L589.3,55.8L601.4,58.2L614.1,62.6L614.2,64.5L606.6,66.7L592.2,64.9L596.7,66.9L597.1,71.1L602.8,72.6L601.4,70.1L603.3,69.0L610.0,70.8L612.3,70.1L610.5,68.1L616.9,65.3L622.1,66.5L623.7,64.6L621.4,62.9L622.7,61.2L620.7,59.5L628.5,60.4L630.1,62.0L626.5,62.3L626.6,63.9L628.7,64.8L649.2,58.7L651.3,58.9L648.6,60.6L663.3,58.7L666.5,60.3L669.7,58.5L666.8,56.9L668.2,56.0L690.3,60.9L692.2,59.4L685.9,57.1L686.8,55.8L685.3,52.7L690.4,50.2L692.2,47.7L701.6,47.8L702.2,49.4L699.6,51.6L702.2,54.5L701.6,58.3L704.6,60.0L698.0,65.8L701.2,66.2L708.5,61.8L706.9,60.2L708.2,58.4L705.1,58.1L704.4,56.6L706.7,53.8L703.1,51.5L708.0,49.7L707.4,47.7L710.2,49.2L709.1,51.8L712.1,52.4L710.8,50.3L715.5,49.3L726.4,50.7L723.9,48.4L723.6,45.4L741.2,44.6L738.9,43.2L742.1,41.3L779.9,37.7L783.3,35.3L789.9,34.2L794.6,35.1L790.8,35.8L797.1,36.2ZM239.3,34.7L232.9,34.6L232.1,33.8L237.7,33.8L239.3,34.7ZM194.8,33.3L188.7,35.0L184.6,34.1L194.8,33.3ZM568.7,33.7L562.5,34.9L557.6,34.2L559.5,33.5L557.8,32.6L563.6,32.1L568.7,33.7ZM195.4,31.7L192.0,32.2L187.4,32.2L190.3,31.0L195.4,31.7ZM234.6,32.2L227.4,33.1L226.0,30.9L234.6,32.2ZM207.0,29.7L223.1,33.6L207.8,32.3L210.5,31.5L207.0,29.7ZM791.9,32.5L776.2,33.6L783.6,29.6L792.7,31.4L791.9,32.5ZM547.2,27.6L559.8,30.7L552.9,31.8L547.6,36.6L544.2,36.7L538.2,35.1L540.7,34.1L531.2,30.9L529.0,28.7L547.2,27.6ZM548.2,26.9L576.1,27.6L564.0,29.4L548.2,26.9ZM643.1,25.8L632.2,27.7L629.2,27.1L630.8,26.2L624.6,26.1L643.1,25.8ZM777.6,30.9L763.8,30.4L753.3,26.8L766.5,24.3L778.3,28.4L777.6,30.9ZM256.1,26.9L261.6,29.6L247.8,32.7L242.0,32.4L239.0,31.2L241.3,29.5L236.2,29.5L231.4,27.3L238.1,25.1L236.8,24.4L243.3,24.3L256.1,26.9ZM279.7,19.1L328.2,20.5L312.1,23.6L318.1,23.6L302.3,28.3L286.4,29.7L290.2,30.0L288.3,30.5L290.6,31.9L278.4,35.5L283.6,36.7L276.2,38.4L251.4,37.6L251.1,36.2L256.2,35.6L254.8,33.6L264.0,34.6L255.7,32.3L263.6,29.6L258.5,27.1L272.6,26.5L256.7,26.3L245.6,22.5L262.5,20.4L268.9,21.3L271.1,19.8L279.7,19.1ZM424.7,18.0L442.1,20.2L411.4,21.7L438.7,23.0L435.6,24.6L456.2,22.5L466.1,24.2L444.3,27.3L450.7,27.4L445.3,31.2L445.4,34.3L448.7,36.2L439.8,37.1L444.9,38.6L445.6,41.0L442.6,41.2L446.2,43.6L440.0,43.8L443.2,45.0L442.3,45.9L434.5,46.4L438.1,49.5L431.1,49.1L438.5,51.5L439.6,53.7L434.6,54.2L429.0,51.6L430.0,53.5L426.8,54.9L437.9,55.2L422.9,59.8L411.7,60.8L405.0,64.8L389.4,68.2L385.6,73.7L381.1,75.9L382.2,78.1L379.5,83.1L365.9,80.9L356.6,73.3L354.8,69.0L350.9,66.4L351.9,64.3L350.1,63.4L352.8,60.1L357.0,59.1L358.7,55.8L351.5,57.5L348.1,56.6L349.0,53.3L357.2,54.0L344.9,51.0L348.0,48.4L337.3,40.2L329.8,38.6L309.7,38.7L301.7,36.1L314.5,35.1L296.4,33.2L296.8,32.1L317.5,29.5L318.5,28.4L311.0,27.5L327.1,24.1L326.0,22.9L341.1,21.7L352.7,22.5L360.0,21.0L376.3,23.2L369.7,21.7L370.1,20.5L392.7,17.9L424.7,18.0Z";
  const GB = 1000 ** 3;
  const fmtB = (n) => n >= GB ? (n / GB).toFixed(2) + " GB" : n >= 1e6 ? (n / 1e6).toFixed(2) + " MB" : n >= 1e3 ? (n / 1e3).toFixed(1) + " KB" : n + " B";
  const proj = (lon, lat) => [((lon + 180) / 360) * 1000, ((90 - lat) / 180) * 500];
  const CLS = { active: "act", reserved: "res", planned: "pln" };

  async function renderMap() {
    const svg = $("#worldmap"); if (!svg) return;
    const d = await api("/v1/infra/regions");
    let g = "";
    for (let lon = -180; lon <= 180; lon += 30) { const [x] = proj(lon, 0); g += `M${x},0V500`; }
    for (let lat = -60; lat <= 90; lat += 30) { const [, y] = proj(0, lat); g += `M0,${y}H1000`; }
    const pins = (d.regions || []).filter((r) => r.id !== "global-edge").map((r) => {
      const [x, y] = proj(r.lon, r.lat);
      return `<g class="pin ${CLS[r.state] || "pln"}" data-id="${r.id}" transform="translate(${x},${y})">
        <circle class="halo" r="7"/><circle class="core" r="5"/><text x="9" y="3.5">${esc(r.city)}</text></g>`;
    }).join("");
    svg.innerHTML = `<path class="grid" d="${g}"/><path class="land" d="${LAND}"/>${pins}`;
    const tip = $("#maptip"), wrap = svg.parentElement;
    svg.querySelectorAll(".pin").forEach((p) => {
      const r = d.regions.find((x) => x.id === p.dataset.id);
      p.addEventListener("mousemove", (e) => {
        const b = wrap.getBoundingClientRect();
        tip.hidden = false;
        tip.style.left = Math.min(e.clientX - b.left + 14, b.width - 240) + "px";
        tip.style.top = (e.clientY - b.top + 14) + "px";
        tip.innerHTML = `<b>${esc(r.city)}</b> · ${esc(r.state)}<br>${(r.runs || []).length ? esc(r.runs.join(", ")) : esc(r.note || "Nothing running here yet.")}`;
      });
      p.addEventListener("mouseleave", () => (tip.hidden = true));
    });
    const edge = (d.regions || []).find((r) => r.id === "global-edge");
    const rows = (d.regions || []).map((r) => `<div class="region-row"><b>${esc(r.city)}</b>
      <span class="pill ${r.state === "active" ? "ok" : r.state === "reserved" ? "warn" : "off"}">${r.state}</span>
      <span class="sub2">${(r.runs || []).length ? esc(r.runs.join(" · ")) : esc(r.note || "")}</span></div>`).join("");
    $("#region-list").innerHTML = rows;
  }

  async function renderStacks() {
    const el = $("#stack-rows"); if (!el) return;
    const d = await api("/v1/infra/stacks");
    const t = d.totals || {};
    $("#tot-used").textContent = fmtB(t.used_bytes || 0);
    $("#tot-of").textContent = "of " + (t.capacity_gb || 0) + " GB allowance across " + (d.stacks || []).length + " stacks";
    const pct = t.capacity_bytes ? Math.max(0.4, (t.used_bytes / t.capacity_bytes) * 100) : 0;
    $("#tot-bar").style.width = pct + "%";
    el.innerHTML = (d.stacks || []).map((s) => {
      const p = s.capacity_bytes ? Math.max(0.5, (s.used_bytes / s.capacity_bytes) * 100) : 0;
      return `<div class="srow"><div class="t"><span>${esc(s.name)}</span><span>${fmtB(s.used_bytes)} / ${fmtB(s.capacity_bytes || 0)}</span></div>
        <div class="m"><i style="width:${p}%"></i></div><div class="n">${esc(s.note)}</div></div>`;
    }).join("");
    const errs = Object.keys(d.errors || {});
    $("#stack-note").textContent = errs.length ? "Could not measure: " + errs.join(", ") + "." : "Read from each provider on request. Allowances are the published free-plan quotas.";
  }
  document.addEventListener("click", (e) => { if (e.target.closest("#map-refresh")) { Promise.all([renderMap(), renderStacks()]).then(() => toast("Map and totals refreshed")).catch((err) => toast(err.message, true)); } });

  /* providers */
  const PILL = { operational: "ok", degraded: "bad", unconfigured: "off" };
  async function renderProviders() {
    const d = await api("/v1/providers");
    const s = d.summary || {};
    $("#prov-summary").innerHTML = [
      ["Providers", s.total || 0, "in the federation"],
      ["Operational", s.operational || 0, "verified now"],
      ["Degraded", s.degraded || 0, "answered with an error"],
      ["Unconfigured", s.unconfigured || 0, "no credentials"]
    ].map(([k, v, sub]) => `<div class="card stat"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${sub}</div></div>`).join("");
    $("#prov-when").textContent = "checked " + new Date((s.checked_at || 0) * 1000).toLocaleTimeString();
    $("#prov-list").innerHTML = (d.providers || []).map((p) => `
      <div class="prov">
        <div class="prov-top">
          <div><div class="prov-name">${esc(p.name)}</div><div class="prov-cat">${esc(p.category)} · ${esc(p.region)}</div></div>
          <span class="pill ${PILL[p.status] || "off"}">${p.status}</span>
        </div>
        <div class="prov-note">${esc(p.detail)}</div>
        <div class="prov-note">${esc(p.note)}</div>
        <div class="prov-meta"><span>${p.latency_ms == null ? "no reading" : p.latency_ms + " ms"}</span>
          <span>${(p.powers || []).length ? "powers " + p.powers.join(", ") : "platform"}</span></div>
        <div class="prov-foot"><span class="dim" style="font-size:11px">${esc((p.env || []).join(" · "))}</span>
          <button class="btn btn-sm" data-prov="${p.id}">Check</button></div>
      </div>`).join("");
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-prov]");
    if (b) {
      b.disabled = true; const t0 = b.textContent; b.textContent = "…";
      try { await api(`/v1/providers/${b.dataset.prov}/check`, { method: "POST" }); await renderProviders(); toast("Checked " + b.dataset.prov); }
      catch (err) { toast(err.message, true); }
      finally { b.disabled = false; b.textContent = t0; }
    }
    if (e.target.closest("#prov-refresh")) {
      try { await renderProviders(); toast("All providers checked"); } catch (err) { toast(err.message, true); }
    }
  });

  /* ── storage ─────────────────────────────────────── */
  async function renderStorage() {
    const out = await api("/v1/storage/files");
    const files = out.files || [];
    $("#st-sub").textContent = `${files.length} file${files.length === 1 ? "" : "s"} · ${bytes(out.used_bytes)}`;
    $("#storage-table").innerHTML = files.length
      ? `<table class="tbl"><thead><tr><th>Name</th><th class="right">Size</th><th>Uploaded</th><th class="right">Actions</th></tr></thead><tbody>` +
        files.map((f) => `<tr><td class="name">${esc(f.name)}</td><td class="right dim">${bytes(f.size)}</td><td class="dim">${ago(f.created_at)}</td>
          <td class="right"><div class="acts">
            <button class="btn btn-sm" data-link="${f.id}">Link</button>
            <button class="btn btn-sm" data-share="${f.id}">Share</button>
            <button class="btn btn-sm btn-danger" data-del="${f.id}">Delete</button></div></td></tr>`).join("") + `</tbody></table>`
      : `<div class="empty"><h3>No files yet</h3><p>Upload anything up to 25 MB. Zero egress fees.</p><label class="btn btn-primary btn-sm" for="file-input">Upload file</label></div>`;
  }
  $("#file-input").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const form = new FormData(); form.append("file", f);
    try { toast("Uploading " + f.name + "…"); await api("/v1/storage/files", { method: "POST", form }); toast("Uploaded"); await renderStorage(); }
    catch (err) { toast(err.message, true); }
    finally { e.target.value = ""; }
  };
  document.addEventListener("click", async (e) => {
    const link = e.target.closest("[data-link]"), share = e.target.closest("[data-share]"), del = e.target.closest("[data-del]");
    try {
      if (link) {
        const out = await api(`/v1/storage/files/${link.dataset.link}/url`);
        const url = out.url || out.signed_url;
        await navigator.clipboard.writeText(url).catch(() => {});
        toast("Signed link copied (expires soon)");
      } else if (share) {
        const out = await api(`/v1/storage/files/${share.dataset.share}/share`, { method: "POST" });
        const url = out.url || out.share_url;
        await navigator.clipboard.writeText(url).catch(() => {});
        toast("Public share link copied");
      } else if (del) {
        if (!confirm("Delete this file?")) return;
        await api(`/v1/storage/files/${del.dataset.del}`, { method: "DELETE" });
        toast("Deleted"); await renderStorage();
      }
    } catch (err) { toast(err.message, true); }
  });

  /* ── database ────────────────────────────────────── */
  async function renderDatabase() {
    const out = await api("/v1/database/tables");
    const tables = out.tables || [];
    $("#db-tables-list").innerHTML = tables.length
      ? `<table class="tbl"><tbody>${tables.map((t) => `<tr><td class="name mono">${esc(t)}</td><td class="right"><button class="btn btn-sm" data-table="${esc(t)}">Browse</button></td></tr>`).join("")}</tbody></table>`
      : `<div class="empty"><h3>No tables yet</h3><p>Run a CREATE TABLE statement to begin.</p></div>`;
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-table]");
    if (b) { $("#db-sql").value = `select * from ${b.dataset.table} limit 50`; runSql(); }
  });
  async function runSql() {
    const sql = $("#db-sql").value.trim(); if (!sql) return;
    const t0 = performance.now();
    try {
      const out = await api("/v1/database/query", { method: "POST", body: { sql } });
      const ms = Math.round(performance.now() - t0);
      $("#db-ms").textContent = ms + " ms"; $("#db-ms").className = "pill live";
      const rows = out.rows || [];
      $("#db-result-sub").textContent = out.columns && out.columns.length ? `${rows.length} row${rows.length === 1 ? "" : "s"}` : `affected ${out.affected ?? 0}`;
      $("#db-result").innerHTML = rows.length
        ? `<div style="overflow:auto"><table class="tbl"><thead><tr>${(out.columns || Object.keys(rows[0])).map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>` +
          rows.map((r) => `<tr>${(out.columns || Object.keys(r)).map((c) => `<td class="${typeof r[c] === "number" ? "right mono" : ""}">${esc(r[c] ?? "")}</td>`).join("")}</tr>`).join("") + `</tbody></table></div>`
        : `<div class="empty"><h3>Statement ran</h3><p>${out.affected ?? 0} row(s) affected.</p></div>`;
      await renderDatabase().catch(() => {});
    } catch (err) {
      $("#db-ms").textContent = "error"; $("#db-ms").className = "pill bad";
      $("#db-result").innerHTML = `<div class="card-b"><div class="err">${esc(err.message)}</div></div>`;
    }
  }
  $("#db-run").onclick = runSql;
  $("#db-sample").onclick = () => { $("#db-sql").value = "CREATE TABLE IF NOT EXISTS invoices(id INTEGER PRIMARY KEY, client TEXT, total REAL)"; runSql(); };
  $("#db-tables").onclick = () => renderDatabase();

  /* ── memory ──────────────────────────────────────── */
  $("#mem-save").onclick = async () => {
    const key = $("#mem-key").value.trim(); if (!key) return toast("Key required", true);
    let value = $("#mem-val").value;
    try { value = JSON.parse(value); } catch {}
    try {
      await api(`/v1/memory/${encodeURIComponent(key)}`, { method: "PUT", body: { value, ttl: Number($("#mem-ttl").value) || 0 } });
      toast("Saved");
    } catch (err) { toast(err.message, true); }
  };
  $("#mem-read").onclick = async () => {
    const key = $("#mem-get").value.trim(); if (!key) return toast("Key required", true);
    try {
      const out = await api(`/v1/memory/${encodeURIComponent(key)}`);
      const el = $("#mem-out"); el.hidden = false; el.textContent = JSON.stringify(out.value ?? out, null, 2);
    } catch (err) { const el = $("#mem-out"); el.hidden = false; el.textContent = err.message; }
  };

  /* ── vector ──────────────────────────────────────── */
  $("#vec-up").onclick = async () => {
    const collection = $("#vec-col").value.trim() || "kb";
    const items = $("#vec-text").value.split("\n").map((s) => s.trim()).filter(Boolean).map((text) => ({ text }));
    if (!items.length) return toast("Add at least one line", true);
    try { const out = await api("/v1/vector/upsert", { method: "POST", body: { collection, items } }); toast(`Upserted ${out.upserted ?? items.length}`); }
    catch (err) { toast(err.message, true); }
  };
  $("#vec-search").onclick = async () => {
    const collection = $("#vec-col").value.trim() || "kb";
    try {
      const out = await api("/v1/vector/query", { method: "POST", body: { collection, query: $("#vec-q").value.trim(), top_k: Number($("#vec-k").value) || 3 } });
      const m = out.matches || [];
      $("#vec-res").innerHTML = m.length
        ? `<table class="tbl"><thead><tr><th>Text</th><th class="right">Score</th></tr></thead><tbody>${m.map((x) => `<tr><td>${esc(x.text)}</td><td class="right mono">${Number(x.score).toFixed(3)}</td></tr>`).join("")}</tbody></table>`
        : `<div class="empty"><h3>No matches</h3><p>Try different words or upsert more documents.</p></div>`;
    } catch (err) { toast(err.message, true); }
  };

  /* ── jobs ────────────────────────────────────────── */
  async function renderJobs() {
    const out = await api("/v1/jobs");
    const jobs = out.jobs || [];
    $("#jobs-table").innerHTML = jobs.length
      ? `<table class="tbl"><thead><tr><th>Job</th><th>Kind</th><th>Status</th><th class="right">Attempts</th><th>Queued</th></tr></thead><tbody>` +
        jobs.map((j) => `<tr><td class="mono dim">${esc(j.id)}</td><td>${esc(j.kind)}</td>
          <td><span class="pill ${j.status === "done" ? "live" : j.status === "failed" ? "bad" : "warn"}">${esc(j.status)}</span></td>
          <td class="right">${num(j.attempts)}</td><td class="dim">${ago(j.run_at)}</td></tr>`).join("") + `</tbody></table>`
      : `<div class="empty"><h3>No jobs yet</h3><p>Queue one above and it runs within seconds.</p></div>`;
  }
  $("#job-add").onclick = async () => {
    let payload = {};
    try { payload = JSON.parse($("#job-payload").value || "{}"); } catch { return toast("Payload must be valid JSON", true); }
    try {
      const delay = Number($("#job-delay").value) || 0;
      const body = { kind: $("#job-kind").value, payload };
      if (delay) body.delay = delay;
      await api("/v1/jobs", { method: "POST", body });
      toast("Job queued"); setTimeout(renderJobs, 1500); await renderJobs();
    } catch (err) { toast(err.message, true); }
  };
  $("#jobs-refresh").onclick = () => renderJobs().catch((e) => toast(e.message, true));

  /* ── ai ──────────────────────────────────────────── */
  const aiLog = [];

  /* ── AI models ─────────────────────────────────────────── */
  let AIMODELS = [], AIPLAN = "free", AIFILTER = "all";
  const TIER_LABEL = { free: "Free", builder: "Builder", startup: "Startup", scale: "Scale" };
  const ctxLabel = (n) => n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + "M" : Math.round(n / 1000) + "K";

  async function renderAi() {
    const d = await api("/v1/stew-models");
    AIMODELS = d.data || []; AIPLAN = d.plan || "free";
    const caps = ["all", ...new Set(AIMODELS.flatMap((m) => m.capabilities))];
    $("#ai-filters").innerHTML = caps.map((c) => `<button class="chipbtn ${c === AIFILTER ? "on" : ""}" data-aifilter="${c}">${c === "all" ? "All models" : c}</button>`).join("") +
      `<span class="dim" style="margin-left:auto;font-size:12px;align-self:center">Your plan: <b>${TIER_LABEL[AIPLAN] || AIPLAN}</b></span>`;
    paintModels();
    const opts = AIMODELS.map((m) => `<option value="${m.id}" ${m.unlocked && m.available ? "" : "disabled"}>${esc(m.name)}${m.unlocked ? "" : " (" + TIER_LABEL[m.tier] + ")"}</option>`).join("");
    const prev = $("#ai-model").value, prevC = $("#code-model").value;
    $("#ai-model").innerHTML = opts; $("#code-model").innerHTML = AIMODELS.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("");
    const firstOk = AIMODELS.find((m) => m.unlocked && m.available);
    $("#ai-model").value = prev && !$("#ai-model").selectedOptions[0]?.disabled && AIMODELS.some((m) => m.id === prev) ? prev : (firstOk ? firstOk.id : "");
    if (prevC) $("#code-model").value = prevC;
    paintCode();
    $("#ai-upgrade").hidden = AIPLAN === "scale";
  }

  function paintModels() {
    const list = AIMODELS.filter((m) => AIFILTER === "all" || m.capabilities.includes(AIFILTER));
    $("#model-grid").innerHTML = list.map((m) => {
      const price = m.price_ngn_per_million_tokens ? "₦" + num(m.price_ngn_per_million_tokens) + " / 1M tokens" : "Included";
      const pill = !m.unlocked ? `<span class="pill lemon">${TIER_LABEL[m.tier]}+</span>` : !m.available ? `<span class="pill off">Unavailable</span>` : `<span class="pill ok">Ready</span>`;
      const act = !m.unlocked
        ? `<button class="btn btn-sm btn-primary" data-go="billing">Upgrade to ${TIER_LABEL[m.tier]}</button>`
        : !m.available ? `<button class="btn btn-sm" disabled>${esc(m.unavailable_reason || "Unavailable")}</button>`
        : `<button class="btn btn-sm btn-primary" data-try="${m.id}">Try it</button><button class="btn btn-sm" data-usecode="${m.id}">Code</button>`;
      return `<div class="mcard ${m.unlocked ? "" : "locked"}">
        <div class="mtop"><div><div class="mname">${esc(m.name)}</div><div class="mmaker">${esc(m.maker)} · ${esc(m.id)}</div></div>${pill}</div>
        <div class="mdesc">${esc(m.description)}</div>
        <div class="mcaps">${m.capabilities.map((c) => `<span class="cap">${esc(c)}</span>`).join("")}</div>
        <div class="mmeta"><span>${ctxLabel(m.context)} context</span><span>${price}</span></div>
        <div class="mact">${act}</div></div>`;
    }).join("") || `<div class="empty"><h3>No models match</h3></div>`;
  }

  function showAiTab(t) {
    $$("#ai-tabs .tab").forEach((b) => b.classList.toggle("on", b.dataset.aitab === t));
    ["catalog", "play", "code", "usage", "vision"].forEach((x) => { const el = $("#ai-" + x); if (el) el.hidden = x !== t; });
    if (t === "usage") paintAiUsage().catch((e) => toast(e.message, true));
    if (t === "code") paintCode();
    if (t === "vision" && window.__stewVision) window.__stewVision();
  }

  function snippet(model, lang) {
    const base = location.origin + "/api/v1/stew/chat/completions";
    if (lang === "python") return `from openai import OpenAI\n\nclient = OpenAI(\n    base_url="${location.origin}/api/v1/stew",\n    api_key="YOUR_STEW_KEY",\n)\n\nres = client.chat.completions.create(\n    model="${model}",\n    messages=[{"role": "user", "content": "Hello"}],\n)\nprint(res.choices[0].message.content)`;
    if (lang === "js") return `const res = await fetch("${base}", {\n  method: "POST",\n  headers: {\n    "Authorization": "Bearer YOUR_STEW_KEY",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({\n    model: "${model}",\n    messages: [{ role: "user", content: "Hello" }],\n  }),\n});\nconsole.log((await res.json()).choices[0].message.content);`;
    return `curl ${base} \\\n  -H "Authorization: Bearer YOUR_STEW_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "${model}",\n    "messages": [{"role": "user", "content": "Hello"}]\n  }'`;
  }
  function paintCode() { const m = $("#code-model").value || (AIMODELS[0] && AIMODELS[0].id) || "stew/gpt-oss-20b"; $("#code-out").textContent = snippet(m, $("#code-lang").value); }

  async function paintAiUsage() {
    const [ov, lim] = [OVERVIEW || await api("/v1/console/overview"), null];
    const u = ov.usage || {}, l = ov.limits || {};
    const used = (u.by_service || {}).ai_tokens || (u.by_service || {}).ai || 0;
    const cap = l.ai_tokens_month || 0;
    const pct = cap ? Math.min(100, (used / cap) * 100) : 0;
    $("#ai-usage-stats").innerHTML = [["Plan", TIER_LABEL[AIPLAN] || AIPLAN, "sets which models you can use"], ["Models unlocked", AIMODELS.filter((m) => m.unlocked).length + " of " + AIMODELS.length, "upgrade to unlock more"],
      ["Ready now", AIMODELS.filter((m) => m.unlocked && m.available).length, "answering right now"], ["Monthly tokens", num(cap), "hard cap on your plan"]]
      .map(([k, v, d]) => `<div class="card stat"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join("");
    $("#ai-allow").innerHTML = `<div><b>${num(used)}</b> <span class="dim">of ${num(cap)} tokens used</span></div><div class="allowbar"><i style="width:${pct}%"></i></div><p class="dim fine">Limits are hard caps, so a runaway loop cannot run up a bill.</p>`;
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-aitab]"); if (t) return showAiTab(t.dataset.aitab);
    const f = e.target.closest("[data-aifilter]"); if (f) { AIFILTER = f.dataset.aifilter; renderAi().catch(() => {}); return; }
    const tr = e.target.closest("[data-try]"); if (tr) { showAiTab("play"); $("#ai-model").value = tr.dataset.try; $("#ai-in").focus(); return; }
    const uc = e.target.closest("[data-usecode]"); if (uc) { $("#code-model").value = uc.dataset.usecode; showAiTab("code"); return; }
    if (e.target.closest("#code-copy")) { navigator.clipboard.writeText($("#code-out").textContent).then(() => toast("Code copied")).catch(() => toast("Copy failed", true)); }
  });
  document.addEventListener("change", (e) => { if (e.target.id === "code-model" || e.target.id === "code-lang") paintCode(); });

  function paintAi() {
    $("#ai-log").innerHTML = aiLog.map((m) => `<div class="bub ${m.role === "user" ? "u" : "a"}">${esc(m.content)}</div>`).join("");
    $("#ai-log").scrollTop = 1e6;
  }
  $("#ai-send").onclick = async () => {
    const text = $("#ai-in").value.trim(); if (!text) return;
    const model = $("#ai-model").value; if (!model) return toast("No model is available on your plan right now", true);
    aiLog.push({ role: "user", content: text }); $("#ai-in").value = ""; paintAi();
    const btn = $("#ai-send"); btn.disabled = true; btn.textContent = "…";
    const t0 = performance.now();
    try {
      const out = await api("/v1/stew/chat/completions", { method: "POST", body: { model, messages: aiLog.map(({ role, content }) => ({ role, content })), max_tokens: 900 } });
      const msg = out.choices[0].message;
      aiLog.push({ role: "assistant", content: (msg.content || msg.reasoning || "").trim() || "(empty reply)" });
      const tk = (out.usage || {}).total_tokens;
      $("#ai-meta").textContent = `${((performance.now() - t0) / 1000).toFixed(1)}s${tk ? " · " + num(tk) + " tokens" : ""}`;
    } catch (err) { aiLog.pop(); toast(err.message, true); }
    paintAi(); btn.disabled = false; btn.textContent = "Send";
  };


  /* ── network ─────────────────────────────────────── */
  $("#net-go").onclick = async () => {
    try {
      const out = await api("/v1/network/fetch", { method: "POST", body: { url: $("#net-url").value.trim() } });
      const el = $("#net-out"); el.hidden = false;
      el.textContent = `HTTP ${out.status}\n\n${typeof out.body === "string" ? out.body : JSON.stringify(out.body, null, 2)}`.slice(0, 4000);
    } catch (err) { const el = $("#net-out"); el.hidden = false; el.textContent = err.message; }
  };
  $("#net-dns").onclick = async () => {
    try {
      const out = await api(`/v1/network/dns?name=${encodeURIComponent($("#net-host").value.trim())}`);
      const el = $("#net-dns-out"); el.hidden = false; el.textContent = JSON.stringify(out, null, 2);
    } catch (err) { const el = $("#net-dns-out"); el.hidden = false; el.textContent = err.message; }
  };
  let INBOX = null;
  async function renderInbox() {
    $("#inbox-body").innerHTML = INBOX
      ? `<div class="card-b"><div class="keybox"><span>${esc(INBOX.url)}</span><button class="btn btn-sm" id="copy-inbox">Copy</button></div>
          <p style="color:var(--mu);font-size:12px;margin-top:8px">Send anything to this URL and it appears here. Expires in ${INBOX.expires_in_days || 7} days.</p>
          <div id="inbox-msgs" style="margin-top:9px"></div></div>`
      : `<div class="empty"><h3>No inbox yet</h3><p>Create one to test webhooks without a server.</p><button class="btn btn-primary btn-sm" id="inbox-new2">New inbox</button></div>`;
    if (INBOX) {
      $("#copy-inbox").onclick = () => navigator.clipboard.writeText(INBOX.url).then(() => toast("Copied"));
      try {
        const out = await api(`/v1/network/inbox/${INBOX.id}`);
        const msgs = out.messages || [];
        $("#inbox-msgs").innerHTML = msgs.length
          ? `<table class="tbl"><thead><tr><th>Method</th><th>Body</th><th class="right">When</th></tr></thead><tbody>${msgs.slice(-6).reverse().map((m) => `<tr><td class="mono">${esc(m.method)}</td><td class="mono dim" style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(typeof m.body === "string" ? m.body : JSON.stringify(m.body))}</td><td class="right dim">${ago(m.t)}</td></tr>`).join("")}</tbody></table>`
          : `<p style="color:var(--mu);font-size:12px">No requests received yet.</p>`;
      } catch {}
    } else {
      const b = $("#inbox-new2"); if (b) b.onclick = createInbox;
    }
  }
  async function createInbox() {
    try { INBOX = await api("/v1/network/inbox", { method: "POST" }); toast("Inbox ready"); await renderInbox(); }
    catch (err) { toast(err.message, true); }
  }
  $("#inbox-new").onclick = createInbox;

  /* ── vault ───────────────────────────────────────── */
  async function renderVault() {
    const out = await api("/v1/vault?prefix=");
    const entries = out.entries || [];
    $("#vault-list").innerHTML = entries.length
      ? `<table class="tbl"><tbody>${entries.map((e) => `<tr><td class="mono name">${esc(e.path || e.name)}</td><td class="right dim">${bytes(e.size)}</td><td class="right"><button class="btn btn-sm" data-vault="${esc(e.path || e.name)}">Open</button></td></tr>`).join("")}</tbody></table>`
      : `<div class="empty"><h3>No documents</h3><p>Commit one on the left and it appears here.</p></div>`;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-vault]"); if (!b) return;
    $("#vault-path").value = b.dataset.vault;
    try {
      const out = await api(`/v1/vault/${b.dataset.vault}`);
      $("#vault-body").value = out.content || "";
    } catch (err) { toast(err.message, true); }
  });
  $("#vault-save").onclick = async () => {
    const path = $("#vault-path").value.trim(); if (!path) return toast("Path required", true);
    try {
      const out = await api(`/v1/vault/${path}`, { method: "PUT", body: { content: $("#vault-body").value } });
      $("#vault-msg").innerHTML = `<div class="ok">Committed ${esc((out.commit || "").slice(0, 8))}</div>`;
      await renderVault();
    } catch (err) { $("#vault-msg").innerHTML = `<div class="err">${esc(err.message)}</div>`; }
  };
  $("#vault-load").onclick = async () => {
    const path = $("#vault-path").value.trim(); if (!path) return;
    try { const out = await api(`/v1/vault/${path}`); $("#vault-body").value = out.content || ""; toast("Loaded"); }
    catch (err) { toast(err.message, true); }
  };
  $("#vault-refresh").onclick = () => renderVault().catch((e) => toast(e.message, true));

  /* ── profile ─────────────────────────────────────── */
  async function renderProfile() {
    SESSION = await api("/v1/auth/session");
    const a = SESSION.account || {};
    $("#p-name").value = a.name || ""; $("#p-company").value = a.company || "";
    $("#p-use").value = a.use_case || ""; $("#p-phone").value = a.phone || "";
    $("#acct-kv").innerHTML = `
      <dt>Account ID</dt><dd class="mono">${esc(a.id || "")}</dd>
      <dt>Email</dt><dd>${esc(a.email || "")}</dd>
      <dt>Plan</dt><dd>${esc((a.plan || "free").replace(/^./, (c) => c.toUpperCase()))}</dd>
      <dt>Member since</dt><dd>${a.created_at ? new Date(a.created_at * 1000).toLocaleDateString("en-NG") : "—"}</dd>
      <dt>Daily calls</dt><dd>${num((SESSION.limits || {}).calls_day)}</dd>
      <dt>Keys allowed</dt><dd>${num((SESSION.limits || {}).keys)}</dd>`;
  }
  $("#profile-form").onsubmit = async (e) => {
    e.preventDefault();
    const body = { name: $("#p-name").value.trim(), company: $("#p-company").value.trim(), use_case: $("#p-use").value.trim(), phone: $("#p-phone").value.trim() };
    try {
      await api("/v1/profile", { method: "PATCH", body });
      $("#p-msg").textContent = "Saved";
      setTimeout(() => ($("#p-msg").textContent = ""), 2500);
      SESSION = await api("/v1/auth/session"); paintIdentity();
    } catch (err) { $("#p-msg").style.color = "var(--rose)"; $("#p-msg").textContent = err.message; }
  };

  /* ── settings ────────────────────────────────────── */
  $("#pw-form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api("/v1/auth/password", { method: "POST", body: { password: $("#pw-new").value } });
      $("#pw-msg").textContent = "Updated"; $("#pw-new").value = "";
      setTimeout(() => ($("#pw-msg").textContent = ""), 2500);
    } catch (err) { $("#pw-msg").style.color = "var(--rose)"; $("#pw-msg").textContent = err.message; }
  };
  $("#pref-form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api("/v1/auth/preferences", { method: "POST", body: { marketing: $("#pref-marketing").checked } });
      $("#pref-msg").textContent = "Saved"; setTimeout(() => ($("#pref-msg").textContent = ""), 2500);
    } catch (err) { $("#pref-msg").style.color = "var(--rose)"; $("#pref-msg").textContent = err.message; }
  };


  const encKey = (k) => String(k).split("/").map(encodeURIComponent).join("/");

  async function renderMemory() {
    $("#mem-save").onclick = async () => {
      const key = $("#mem-key").value.trim();
      if (!key) return toast("A key is required", true);
      let val = $("#mem-val").value;
      try { val = JSON.parse(val); } catch { /* plain text is fine */ }
      const ttl = Number($("#mem-ttl").value || 0);
      const b = $("#mem-save"); b.disabled = true;
      try { await api(`/v1/memory/${encKey(key)}`, { method: "PUT", body: { value: val, ttl } }); toast("Saved " + key); }
      catch (e) { toast(e.message, true); } finally { b.disabled = false; }
    };
    $("#mem-read").onclick = async () => {
      const key = $("#mem-get").value.trim();
      if (!key) return toast("A key is required", true);
      const out = $("#mem-out"); out.hidden = false; out.textContent = "reading…";
      try { const r = await api(`/v1/memory/${encKey(key)}`); out.textContent = JSON.stringify(r.value, null, 2); }
      catch (e) { out.textContent = e.message; }
    };
  }

  async function renderVector() {
    $("#vec-up").onclick = async () => {
      const collection = $("#vec-col").value.trim() || "kb";
      const items = $("#vec-text").value.split("\n").map((t) => t.trim()).filter(Boolean).map((t) => ({ text: t }));
      if (!items.length) return toast("Add at least one line of text", true);
      const b = $("#vec-up"); b.disabled = true;
      try { const r = await api("/v1/vector/upsert", { method: "POST", body: { collection, items } }); toast(`Upserted ${r.upserted} document${r.upserted === 1 ? "" : "s"}`); }
      catch (e) { toast(e.message, true); } finally { b.disabled = false; }
    };
    $("#vec-search").onclick = async () => {
      const collection = $("#vec-col").value.trim() || "kb";
      const query = $("#vec-q").value.trim();
      if (!query) return toast("Type something to search for", true);
      const top_k = Number($("#vec-k").value || 3);
      const box = $("#vec-res"); box.innerHTML = `<div class="card-b dim">Searching…</div>`;
      try {
        const r = await api("/v1/vector/query", { method: "POST", body: { collection, query, top_k } });
        const m = r.matches || [];
        box.innerHTML = m.length
          ? `<table class="tbl"><thead><tr><th class="right">Score</th><th>Document</th></tr></thead><tbody>` +
            m.map((x) => `<tr><td class="right dim">${Number(x.score || 0).toFixed(3)}</td><td>${esc(x.text)}</td></tr>`).join("") +
            `</tbody></table>`
          : `<div class="empty"><h3>No matches</h3><p>Upsert some documents first, then search again.</p></div>`;
      } catch (e) { box.innerHTML = `<div class="card-b"><div class="err">${esc(e.message)}</div></div>`; }
    };
  }

  async function renderTony() {
    const st = $("#tony-status"), box = $("#tony-apps"), out = $("#tony-out");
    async function status() {
      st.textContent = "checking…"; st.className = "pill off";
      try {
        const r = await api("/v1/tony/status");
        if (r.ok) { st.textContent = "Tony gateway connected"; st.className = "pill live"; }
        else { st.textContent = "Tony gateway unreachable: " + (r.error || r.gateway); st.className = "pill bad"; }
      } catch (e) { st.textContent = e.message; st.className = "pill bad"; }
    }
    $("#tony-refresh").onclick = status;
    $("#tony-search").onclick = async () => {
      box.innerHTML = "searching…";
      try {
        const r = await api("/v1/tony/apps?q=" + encodeURIComponent($("#tony-q").value.trim()));
        const list = r.apps || r.items || r.results || r;
        box.innerHTML = (Array.isArray(list) ? list : []).slice(0, 30).map(a => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><b>${esc(a.name || a.slug || a.id)}</b><span class="sub" style="margin-left:8px">${esc(a.category || a.description || "")}</span></div>`).join("") || "No apps found";
      } catch (e) { box.textContent = e.message; }
    };
    $("#tony-run").onclick = async () => {
      out.hidden = false; out.textContent = "running…";
      try {
        let args = {}; try { args = JSON.parse($("#tony-args").value || "{}"); } catch (e) { out.textContent = "Arguments must be valid JSON"; return; }
        const r = await api("/v1/tony/run", { method: "POST", body: { action: $("#tony-action").value.trim(), args } });
        out.textContent = JSON.stringify(r, null, 2).slice(0, 6000);
      } catch (e) { out.textContent = e.message; }
    };
    status();
  }

  async function renderSettings() {
    if (SESSION?.account) $("#pref-marketing").checked = !!SESSION.account.marketing;
    $("#pw-form").onsubmit = async (e) => {
      e.preventDefault();
      const msg = $("#pw-msg"); msg.textContent = "saving…";
      try { await api("/v1/auth/password", { method: "POST", body: { password: $("#pw-new").value } }); msg.textContent = "Password updated"; $("#pw-new").value = ""; }
      catch (err) { msg.textContent = err.message; }
    };
    $("#pref-form").onsubmit = async (e) => {
      e.preventDefault();
      const msg = $("#pref-msg"); msg.textContent = "saving…";
      try { const r = await api("/v1/auth/preferences", { method: "POST", body: { marketing: $("#pref-marketing").checked } }); msg.textContent = r.marketing ? "Updates on" : "Updates off"; }
      catch (err) { msg.textContent = err.message; }
    };
    $("#sign-out").onclick = () => signOut();
  }

  const RENDER = {
    overview: renderOverview, products: renderProducts, keys: renderKeys, usage: renderUsage,
    billing: renderBilling, storage: renderStorage, database: renderDatabase, memory: renderMemory,
    vector: renderVector, jobs: renderJobs, ai: async () => { try { await renderAi(); } catch (e) {} if (window.__stewRuntime) window.__stewRuntime(); }, tony: renderTony,
    network: async () => { if (window.__nebulaNet) return window.__nebulaNet(); return renderInbox(); }, providers: async () => { await renderProviders(); if (window.__spie) window.__spie(); }, vault: renderVault, profile: renderProfile, settings: renderSettings,
  };

  $("#btn-new").onclick = () => { location.hash = "keys"; setTimeout(() => $("#new-key").click(), 60); };

  if (TOKEN) boot().catch(() => { TOKEN = ""; localStorage.removeItem("stew_token"); });
})();
