/* Stew Cloud console. Plain JS, no build step, no framework.
   Structure follows Render's dashboard: workspace sidebar, sticky topbar,
   page header per view, card grid, dense tables with status pills. */
(() => {
  "use strict";
  const ENGINE = "https://stew-cloud-engine.onrender.com";
  let BASE = location.hostname.endsWith("vercel.app") || location.hostname.endsWith("stewcloud.com") ? "/api" : ENGINE;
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
      if (res.status === 404 && retry && BASE !== ENGINE) { BASE = ENGINE; return api(path, { ...opts, retry: false }); }
    } catch (e) {
      if (retry && BASE !== ENGINE) { BASE = ENGINE; return api(path, { ...opts, retry: false }); }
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
    $("#auth").hidden = true; $("#app").hidden = false;
    paintIdentity();
    paintDots();
    route(location.hash.replace("#", "") || "overview");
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

  const TITLES = { overview: "Dashboard", products: "Products", keys: "API keys", usage: "Usage", billing: "Billing", storage: "Storage", database: "Database", memory: "Memory", vector: "Vector", jobs: "Jobs", ai: "AI", compute: "Compute", network: "Network", providers: "Providers", vault: "Vault", profile: "Profile", settings: "Settings" };

  function route(v) {
    if (!TITLES[v]) v = "overview";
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
    if (go) { location.hash = go.dataset.go; }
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
  function paintAi() {
    $("#ai-log").innerHTML = aiLog.map((m) => `<div style="padding:9px 11px;border-radius:8px;font-size:12.5px;${m.role === "user" ? "background:rgba(255,228,92,.07);border:1px solid rgba(255,228,92,.18)" : "background:var(--panel-2);border:1px solid var(--line)"}">
      <div style="font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;color:var(--mu);margin-bottom:3px">${m.role}${m.model ? " · " + esc(m.model) : ""}</div>${esc(m.content).replace(/\n/g, "<br>")}</div>`).join("");
    $("#ai-log").scrollTop = 1e6;
  }
  $("#ai-send").onclick = async () => {
    const text = $("#ai-in").value.trim(); if (!text) return;
    aiLog.push({ role: "user", content: text }); $("#ai-in").value = ""; paintAi();
    const btn = $("#ai-send"); btn.disabled = true; btn.textContent = "…";
    try {
      const out = await api("/v1/chat/completions", { method: "POST", body: { model: $("#ai-model").value, messages: aiLog.filter((m) => m.role !== "system").map(({ role, content }) => ({ role, content })), max_tokens: 700 } });
      aiLog.push({ role: "assistant", content: (out.choices?.[0]?.message?.content || "").trim() || "(empty)", model: out.model });
    } catch (err) { aiLog.push({ role: "assistant", content: err.message }); }
    paintAi(); btn.disabled = false; btn.textContent = "Send";
  };

  /* ── compute ─────────────────────────────────────── */
  $("#co-run").onclick = async () => {
    const btn = $("#co-run"); btn.disabled = true; btn.textContent = "Running…";
    try {
      const out = await api("/v1/compute/run", { method: "POST", body: { language: $("#co-lang").value, code: $("#co-code").value, timeout: 10 } });
      $("#co-meta").textContent = `exit ${out.exit_code}${out.timed_out ? " · timed out" : ""}`;
      $("#co-meta").className = "pill " + (out.exit_code === 0 ? "live" : "bad");
      $("#co-out").textContent = (out.stdout || "") + (out.stderr ? "\n[stderr]\n" + out.stderr : "") || "(no output)";
    } catch (err) { $("#co-out").textContent = err.message; }
    btn.disabled = false; btn.textContent = "Run";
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

  const RENDER = {
    overview: renderOverview, products: renderProducts, keys: renderKeys, usage: renderUsage,
    billing: renderBilling, storage: renderStorage, database: renderDatabase, memory: async () => {},
    vector: async () => {}, jobs: renderJobs, ai: async () => paintAi(), compute: async () => {},
    network: renderInbox, providers: renderProviders, vault: renderVault, profile: renderProfile, settings: async () => {},
  };

  $("#btn-new").onclick = () => { location.hash = "keys"; setTimeout(() => $("#new-key").click(), 60); };

  if (TOKEN) boot().catch(() => { TOKEN = ""; localStorage.removeItem("stew_token"); });
})();
