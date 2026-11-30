/* Stew Cloud console. Plain JS, no build step. */
const API = "/api";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const state = { token: localStorage.getItem("stew_token") || "", account: null, limits: {}, products: [], view: "overview" };

/* ── helpers ─────────────────────────────────────────────── */
function toast(msg, bad = false) {
  const t = document.createElement("div");
  t.textContent = msg; if (bad) t.classList.add("bad");
  $("#toast").appendChild(t);
  setTimeout(() => t.remove(), 4200);
}
const nf = (n) => Number(n || 0).toLocaleString("en-NG");
function bytes(b) {
  b = Number(b || 0);
  if (b < 1024) return b + " B";
  if (b < 1048576) return (b / 1024).toFixed(1) + " KB";
  if (b < 1073741824) return (b / 1048576).toFixed(1) + " MB";
  return (b / 1073741824).toFixed(2) + " GB";
}
const when = (ts) => ts ? new Date(ts * 1000).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (state.token) headers.Authorization = "Bearer " + state.token;
  if (opts.body && !(opts.body instanceof FormData)) headers["Content-Type"] = "application/json";
  const r = await fetch(API + path, { ...opts, headers });
  let data = null;
  const text = await r.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (r.status === 401) { signOut(false); throw new Error("Session expired, sign in again"); }
  if (!r.ok) throw new Error((data && (data.detail || data.error)) || `Request failed (${r.status})`);
  return data;
}

/* ── auth ────────────────────────────────────────────────── */
function setMode(m) {
  $$("#authtabs button").forEach((b) => b.classList.toggle("on", b.dataset.m === m));
  $("#signupForm").classList.toggle("hidden", m !== "signup");
  $("#loginForm").classList.toggle("hidden", m !== "login");
}
$$("#authtabs button").forEach((b) => (b.onclick = () => setMode(b.dataset.m)));

function enterApp() {
  $("#auth").classList.add("hidden");
  $("#app").classList.remove("hidden");
  loadOverview();
}

async function boot() {
  const p = new URLSearchParams(location.search);
  /* magic link: /console?token=... signs you in without a password */
  const urlToken = p.get("token");
  if (urlToken && urlToken.startsWith("stew_sess_")) {
    state.token = urlToken; localStorage.setItem("stew_token", urlToken);
    p.delete("token");
    history.replaceState({}, "", location.pathname + (p.toString() ? "?" + p.toString() : ""));
  }
  if (p.get("mode") === "login") setMode("login");
  if (p.get("mode") === "signup") setMode("signup");
  if (!state.token) return;
  try {
    const s = await api("/v1/auth/session");
    state.account = s.account; state.limits = s.limits || {};
    enterApp();
  } catch { /* stay on auth */ }
}

$("#signupForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("#su-btn"); btn.disabled = true; btn.textContent = "Creating…"; $("#su-err").textContent = "";
  try {
    const body = {
      email: $("#su-email").value.trim(),
      password: $("#su-pass").value,
      name: $("#su-name").value.trim(),
      marketing: $("#su-marketing").checked,
    };
    const d = await api("/v1/auth/signup", { method: "POST", body: JSON.stringify(body) });
    state.token = d.token; localStorage.setItem("stew_token", d.token);
    if (d.api_key) { state.firstKey = d.api_key; localStorage.setItem("stew_key", d.api_key); }
    toast("Account created. Welcome aboard.");
    enterApp();
  } catch (err) { $("#su-err").textContent = err.message; }
  finally { btn.disabled = false; btn.textContent = "Create my account"; }
});

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("#li-btn"); btn.disabled = true; btn.textContent = "Signing in…"; $("#li-err").textContent = "";
  try {
    const d = await api("/v1/auth/login", { method: "POST", body: JSON.stringify({ email: $("#li-email").value.trim(), password: $("#li-pass").value }) });
    state.token = d.token; localStorage.setItem("stew_token", d.token);
    toast("Signed in.");
    enterApp();
  } catch (err) { $("#li-err").textContent = err.message; }
  finally { btn.disabled = false; btn.textContent = "Sign in"; }
});

function signOut(call = true) {
  if (call) api("/v1/auth/logout", { method: "POST" }).catch(() => {});
  state.token = ""; localStorage.removeItem("stew_token");
  $("#app").classList.add("hidden"); $("#auth").classList.remove("hidden");
}
$("#logoutBtn").onclick = () => signOut();

/* ── views ───────────────────────────────────────────────── */
const TITLES = { overview: "Overview", storage: "Storage", database: "Database", memory: "Memory", vector: "Vector", ai: "AI", jobs: "Jobs", compute: "Compute", network: "Network", keys: "API keys", settings: "Settings" };
function go(view) {
  state.view = view;
  $$(".nav-item").forEach((n) => n.classList.toggle("on", n.dataset.view === view));
  $$(".view").forEach((v) => v.classList.toggle("on", v.id === "view-" + view));
  $("#pageTitle").textContent = TITLES[view] || view;
  const load = LOADERS[view]; if (load) load();
}
$$(".nav-item").forEach((n) => (n.onclick = () => go(n.dataset.view)));
$$("[data-go]").forEach((b) => (b.onclick = () => go(b.dataset.go)));

/* ── overview ────────────────────────────────────────────── */
const PCOL = { storage: "#4f8cff", database: "#a78bfa", memory: "#ffb454", vector: "#5ee7f5", ai: "#2be38b", jobs: "#ff7d9c", compute: "#ff9f5a", network: "#9fb3c8" };

async function loadOverview() {
  let d;
  try { d = await api("/v1/console/overview"); }
  catch (e) { toast(e.message, true); return; }
  state.account = d.account; state.limits = d.limits; state.products = d.products;

  $("#avatar").textContent = (d.account.name || d.account.email || "S").slice(0, 1);
  $("#planName").textContent = d.plan.name;
  $("#planBadge").textContent = d.plan.name;
  const st = d.limits.storage_mb >= 1000 ? (d.limits.storage_mb / 1000) + " GB" : d.limits.storage_mb + " MB";
  $("#planLine").textContent = `${st} storage · ${nf(d.limits.calls_day)} calls a day`;
  $("#planHint").textContent = `You are on ${d.plan.name}. ${nf(d.limits.calls_day)} calls a day, ${st} storage, ${nf(d.limits.ai_tokens_month)} AI tokens a month.`;
  $("#accLine").textContent = `${d.account.email} · joined ${new Date((d.account.created_at || 0) * 1000).toLocaleDateString()}`;
  $("#optMarketing").checked = !!d.account.marketing;

  const callsPct = Math.min(100, Math.round((d.usage.today_calls / Math.max(1, d.limits.calls_day)) * 100));
  $("#ovCalls").textContent = `${nf(d.usage.today_calls)} / ${nf(d.limits.calls_day)}`;
  $("#callsBadge").textContent = `${nf(d.usage.today_calls)} calls today`;
  $("#ovCallsBar").firstElementChild.style.width = callsPct + "%";
  $("#ovCallsBar").classList.toggle("warn", callsPct > 80);

  const onCount = d.products.filter((p) => p.enabled).length;
  $("#ovProducts").textContent = `${onCount} / ${d.products.length}`;
  $("#ovProductsHint").textContent = onCount ? d.products.filter((p) => p.enabled).map((p) => p.short).join(", ") : "Turn on what you need";

  const usedMb = d.storage.bytes / 1048576;
  $("#ovStorage").textContent = bytes(d.storage.bytes);
  $("#ovStorageBar").firstElementChild.style.width = Math.min(100, (usedMb / Math.max(1, d.limits.storage_mb)) * 100) + "%";
  $("#storageUsed").textContent = `${bytes(d.storage.bytes)} of ${st}`;

  const jobs = d.jobs || {};
  $("#ovJobs").textContent = nf(Object.values(jobs).reduce((a, b) => a + b, 0));
  $("#ovJobsHint").textContent = `${nf(jobs.queued || 0)} queued · ${nf(jobs.done || 0)} done`;

  $("#prodGrid").innerHTML = d.products.map((p) => `
    <div class="prod ${p.enabled ? "on" : ""}">
      <div class="prod-top">
        <div class="pico" style="color:${PCOL[p.id] || "#fff"}">●</div>
        <h4>${p.name}</h4>
        <button class="switch ${p.enabled ? "on" : ""}" data-toggle="${p.id}" aria-label="Toggle ${p.name}"></button>
      </div>
      <p>${p.tagline}</p>
      <div class="meter">${p.enabled ? meterLine(p) : "Not enabled"}</div>
    </div>`).join("");
  $$("[data-toggle]").forEach((b) => (b.onclick = () => toggleProduct(b.dataset.toggle)));
  $$("[data-dot]").forEach((dot) => {
    const p = d.products.find((x) => x.id === dot.dataset.dot);
    dot.className = p && p.enabled ? "dotOn" : "dotOff";
  });

  $("#activityBody").innerHTML = (d.activity || []).length
    ? d.activity.map((a) => `<tr><td>${labelFor(a.kind)}</td><td class="tiny">${a.detail || ""}</td><td class="tiny">${when(a.ts)}</td></tr>`).join("")
    : `<tr><td class="empty">Nothing yet</td></tr>`;

  const key = state.firstKey || localStorage.getItem("stew_key") || (d.keys.find((k) => !k.revoked) || {}).prefix || "";
  $("#quickKey").textContent = state.firstKey || (key ? key + "…" : "Create a key in API keys");
  $("#aiTokens").textContent = `${nf((d.products.find((p) => p.id === "ai") || {}).usage?.tokens_month || 0)} tokens this month`;
  $("#cmpQuota").textContent = `${nf((d.products.find((p) => p.id === "compute") || {}).usage?.seconds_today || 0)}s today`;
  if (state.view === "keys") loadKeys();
}

function meterLine(p) {
  const u = p.usage || {};
  if (p.id === "storage") return `${u.files || 0} files · ${bytes(u.bytes)} of ${u.limit_mb} MB`;
  if (p.id === "ai") return `${nf(u.tokens_month)} / ${nf(u.limit_tokens)} tokens`;
  if (p.id === "jobs") return `${nf(u.queued)} queued · ${nf(u.done)} done`;
  if (p.id === "compute") return `${nf(u.seconds_today)}s of ${nf(u.limit_seconds)}s today`;
  if (p.id === "vector") return `${nf(p.units_today)} stored`;
  if (p.id === "database") return `${nf(p.calls_today)} queries today`;
  return `${nf(p.calls_today)} calls today`;
}

function labelFor(k) {
  return ({ signup: "Account created", login: "Signed in", product_on: "Product enabled", product_off: "Product disabled", key_created: "Key created", key_revoked: "Key revoked", password: "Password changed", checkout: "Checkout started" })[k] || k;
}

async function toggleProduct(id) {
  const p = state.products.find((x) => x.id === id);
  try {
    if (p.enabled) { await api(`/v1/console/products/${id}`, { method: "DELETE" }); toast(`${p.name} turned off`); }
    else { await api(`/v1/console/products/${id}`, { method: "POST" }); toast(`${p.name} is live`); }
    loadOverview();
  } catch (e) { toast(e.message, true); }
}
$("#refreshBtn").onclick = () => { loadOverview(); toast("Refreshed"); };
$("#copyQuick").onclick = async () => {
  const v = $("#quickKey").textContent;
  try { await navigator.clipboard.writeText(v); toast("Key copied"); } catch { toast("Copy failed, select it manually", true); }
};
$("#upgradeBtn").onclick = () => go("settings");

/* ── storage ─────────────────────────────────────────────── */
async function loadStorage() {
  try {
    const d = await api("/v1/storage/files");
    $("#storageUsed").textContent = `${bytes(d.used_bytes)} used`;
    $("#fileBody").innerHTML = (d.files || []).length ? d.files.map((f) => `
      <tr><td>${f.name}</td><td>${bytes(f.size)}</td><td class="tiny">${when(f.created_at)}</td>
      <td class="row-inline">
        <button class="btn sm" data-link="${f.id}">Link</button>
        <button class="btn sm danger" data-del="${f.id}">Delete</button>
      </td></tr>`).join("") : `<tr><td class="empty" colspan="4">No files yet. Upload one above.</td></tr>`;
    $$("[data-link]").forEach((b) => (b.onclick = async () => {
      try {
        const r = await api(`/v1/storage/files/${b.dataset.link}/share`, { method: "POST", body: JSON.stringify({ expires: 900 }) });
        const url = location.origin + "/api" + r.path;
        await navigator.clipboard.writeText(url);
        toast("Share link copied, valid 15 minutes");
      } catch (e) { toast(e.message, true); }
    }));
    $$("[data-del]").forEach((b) => (b.onclick = async () => {
      try { await api(`/v1/storage/files/${b.dataset.del}`, { method: "DELETE" }); toast("File deleted"); loadStorage(); }
      catch (e) { toast(e.message, true); }
    }));
  } catch (e) { toast(e.message, true); }
}
$("#uploadBtn").onclick = async () => {
  const f = $("#fileInput").files[0];
  if (!f) return toast("Pick a file first", true);
  const fd = new FormData(); fd.append("file", f);
  const btn = $("#uploadBtn"); btn.disabled = true; btn.textContent = "Uploading…";
  try { await api("/v1/storage/files", { method: "POST", body: fd }); toast(`${f.name} uploaded`); $("#fileInput").value = ""; loadStorage(); loadOverview(); }
  catch (e) { toast(e.message, true); }
  finally { btn.disabled = false; btn.textContent = "Upload"; }
};

/* ── database ────────────────────────────────────────────── */
$("#runSql").onclick = async () => {
  const sql = $("#sqlInput").value.trim(); if (!sql) return;
  $("#sqlOut").textContent = "Running…";
  try {
    const d = await api("/v1/database/query", { method: "POST", body: JSON.stringify({ sql }) });
    $("#sqlOut").textContent = (d.rows && d.rows.length)
      ? d.rows.slice(0, 50).map((r) => JSON.stringify(r)).join("\n")
      : `OK · ${d.affected ?? 0} rows affected`;
    loadTables();
  } catch (e) { $("#sqlOut").textContent = "Error: " + e.message; }
};
async function loadTables() {
  try {
    const d = await api("/v1/database/tables");
    $("#tableBody").innerHTML = (d.tables || []).length
      ? d.tables.map((t) => `<tr><td class="mono">${t}</td><td class="row-inline"><button class="btn sm" data-tbl="${t}">Query</button></td></tr>`).join("")
      : `<tr><td class="empty">No tables yet</td></tr>`;
    $$("[data-tbl]").forEach((b) => (b.onclick = () => { $("#sqlInput").value = `SELECT * FROM ${b.dataset.tbl} LIMIT 20`; $("#runSql").click(); }));
  } catch (e) { /* silent */ }
}
$("#loadTables").onclick = loadTables;

/* ── memory ──────────────────────────────────────────────── */
async function loadMemory() {
  try {
    const d = await api("/v1/memory");
    $("#memBody").innerHTML = (d.keys || []).length
      ? d.keys.map((k) => `<tr><td class="mono">${k}</td><td class="row-inline"><button class="btn sm" data-mk="${k}">Load</button></td></tr>`).join("")
      : `<tr><td class="empty">No keys yet</td></tr>`;
    $$("[data-mk]").forEach((b) => (b.onclick = () => { $("#memKey").value = b.dataset.mk; $("#memGet").click(); }));
  } catch (e) { /* silent */ }
}
$("#memSave").onclick = async () => {
  const key = $("#memKey").value.trim(); if (!key) return toast("Key required", true);
  let value; try { value = JSON.parse($("#memVal").value); } catch { value = $("#memVal").value; }
  const ttl = $("#memTtl").value.trim();
  try {
    await api("/v1/memory/" + encodeURIComponent(key), { method: "PUT", body: JSON.stringify({ value, ttl: ttl ? Number(ttl) : null }) });
    $("#memOut").textContent = "Saved " + key; toast("Saved"); loadMemory();
  } catch (e) { $("#memOut").textContent = "Error: " + e.message; }
};
$("#memGet").onclick = async () => {
  const key = $("#memKey").value.trim(); if (!key) return;
  try { const d = await api("/v1/memory/" + encodeURIComponent(key)); $("#memOut").textContent = JSON.stringify(d.value, null, 2); $("#memVal").value = typeof d.value === "string" ? d.value : JSON.stringify(d.value, null, 2); }
  catch (e) { $("#memOut").textContent = "Error: " + e.message; }
};
$("#memDel").onclick = async () => {
  const key = $("#memKey").value.trim(); if (!key) return;
  try { await api("/v1/memory/" + encodeURIComponent(key), { method: "DELETE" }); $("#memOut").textContent = "Deleted " + key; loadMemory(); }
  catch (e) { $("#memOut").textContent = "Error: " + e.message; }
};

/* ── vector ──────────────────────────────────────────────── */
$("#vecUp").onclick = async () => {
  const collection = $("#vecCol").value.trim() || "default";
  const items = $("#vecItems").value.split("\n").map((t) => t.trim()).filter(Boolean).map((text) => ({ text }));
  if (!items.length) return toast("Add at least one line", true);
  try { const d = await api("/v1/vector/upsert", { method: "POST", body: JSON.stringify({ collection, items }) }); $("#vecOut").textContent = `Upserted ${d.upserted} items into ${collection}`; toast("Added"); }
  catch (e) { $("#vecOut").textContent = "Error: " + e.message; }
};
$("#vecSearch").onclick = async () => {
  const collection = $("#vecCol").value.trim() || "default";
  try {
    const d = await api("/v1/vector/query", { method: "POST", body: JSON.stringify({ collection, query: $("#vecQ").value, top_k: 5 }) });
    $("#vecOut").textContent = (d.matches || []).map((m) => `${m.score.toFixed(3)}  ${m.text}`).join("\n") || "No matches";
  } catch (e) { $("#vecOut").textContent = "Error: " + e.message; }
};

/* ── AI ──────────────────────────────────────────────────── */
const chat = [];
function drawChat() {
  $("#chatLog").innerHTML = chat.map((m) => `<div class="msg ${m.role === "user" ? "me" : "ai"}">${escapeHtml(m.content)}</div>`).join("") || `<div class="msg ai">Ask a question to try the routing layer.</div>`;
  $("#chatLog").scrollTop = $("#chatLog").scrollHeight;
}
const escapeHtml = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
$("#aiSend").onclick = async () => {
  const text = $("#aiInput").value.trim(); if (!text) return;
  chat.push({ role: "user", content: text }); $("#aiInput").value = ""; drawChat();
  const btn = $("#aiSend"); btn.disabled = true; btn.textContent = "…";
  try {
    const d = await api("/v1/chat/completions", { method: "POST", body: JSON.stringify({ model: $("#aiModel").value, messages: chat.slice(-8) }) });
    chat.push({ role: "assistant", content: d.choices?.[0]?.message?.content || "(empty)" });
    drawChat(); loadOverview();
  } catch (e) { chat.push({ role: "assistant", content: "Error: " + e.message }); drawChat(); }
  finally { btn.disabled = false; btn.textContent = "Send"; }
};
$("#aiInput").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#aiSend").click(); });

/* ── jobs ────────────────────────────────────────────────── */
async function loadJobs() {
  try {
    const d = await api("/v1/jobs");
    $("#jobBody").innerHTML = (d.jobs || []).length ? d.jobs.map((j) => `<tr><td class="mono">${j.kind}</td><td><span class="badge ${j.status === "done" ? "mint" : ""}">${j.status}</span></td><td class="tiny">${when(j.run_at)}</td></tr>`).join("")
      : `<tr><td class="empty" colspan="3">No jobs yet</td></tr>`;
  } catch (e) { /* silent */ }
}
$("#jobCreate").onclick = async () => {
  let payload; try { payload = JSON.parse($("#jobPayload").value || "{}"); } catch { return toast("Payload must be valid JSON", true); }
  try {
    const d = await api("/v1/jobs", { method: "POST", body: JSON.stringify({ kind: $("#jobKind").value, payload, delay: Number($("#jobDelay").value || 0) }) });
    $("#jobOut").textContent = `Queued ${d.id}`; toast("Job queued"); loadJobs();
  } catch (e) { $("#jobOut").textContent = "Error: " + e.message; }
};

/* ── compute ─────────────────────────────────────────────── */
$("#cmpRun").onclick = async () => {
  const btn = $("#cmpRun"); btn.disabled = true; btn.textContent = "Running…"; $("#cmpOut").textContent = "…";
  try {
    const d = await api("/v1/compute/run", { method: "POST", body: JSON.stringify({ language: $("#cmpLang").value, code: $("#cmpCode").value }) });
    $("#cmpOut").textContent = `exit ${d.exit_code}${d.timed_out ? " (timed out)" : ""}\n${d.stdout || ""}${d.stderr ? "\n[stderr]\n" + d.stderr : ""}`;
  } catch (e) { $("#cmpOut").textContent = "Error: " + e.message; }
  finally { btn.disabled = false; btn.textContent = "Run"; }
};

/* ── network ─────────────────────────────────────────────── */
$("#netFetch").onclick = async () => {
  $("#netOut").textContent = "…";
  try { const d = await api("/v1/network/fetch", { method: "POST", body: JSON.stringify({ url: $("#netUrl").value }) }); $("#netOut").textContent = `status ${d.status} · ${d.ms || 0}ms\n\n${(d.body || "").slice(0, 1800)}`; }
  catch (e) { $("#netOut").textContent = "Error: " + e.message; }
};
$("#inboxNew").onclick = async () => {
  try { const d = await api("/v1/network/inbox", { method: "POST" }); $("#inboxOut").textContent = `Send anything to:\n${d.url}\n\nRead it back at GET /v1/network/inbox/${d.id}`; }
  catch (e) { $("#inboxOut").textContent = "Error: " + e.message; }
};

/* ── keys ────────────────────────────────────────────────── */
async function loadKeys() {
  try {
    const d = await api("/v1/console/overview");
    $("#keyBody").innerHTML = (d.keys || []).length ? d.keys.map((k) => `
      <tr><td>${k.label}${k.revoked ? ' <span class="badge">revoked</span>' : ""}</td>
      <td class="mono">${k.prefix}…</td><td class="tiny">${k.scopes}</td><td class="tiny">${k.last_used ? when(k.last_used) : "never"}</td>
      <td>${k.revoked ? "" : `<button class="btn sm danger" data-rk="${k.id}">Revoke</button>`}</td></tr>`).join("")
      : `<tr><td class="empty" colspan="5">No keys yet</td></tr>`;
    $$("[data-rk]").forEach((b) => (b.onclick = async () => {
      try { await api("/v1/console/keys/" + b.dataset.rk, { method: "DELETE" }); toast("Key revoked"); loadKeys(); }
      catch (e) { toast(e.message, true); }
    }));
  } catch (e) { toast(e.message, true); }
}
$("#keyCreate").onclick = async () => {
  const scopes = ($("#keyScopes").value || "*").split(",").map((s) => s.trim()).filter(Boolean);
  try {
    const d = await api("/v1/console/keys", { method: "POST", body: JSON.stringify({ label: $("#keyLabel").value || "key", scopes }) });
    const box = $("#newKeyBox"); box.classList.remove("hidden");
    box.innerHTML = `<span style="flex:1">${d.api_key}</span><button class="btn sm" id="copyNew">Copy</button>`;
    $("#copyNew").onclick = async () => { await navigator.clipboard.writeText(d.api_key); toast("Key copied"); };
    toast("Key created, copy it now");
    loadKeys();
  } catch (e) { toast(e.message, true); }
};

/* ── settings ────────────────────────────────────────────── */
$("#savePass").onclick = async () => {
  try { await api("/v1/auth/password", { method: "POST", body: JSON.stringify({ password: $("#newPass").value }) }); $("#newPass").value = ""; toast("Password updated"); }
  catch (e) { toast(e.message, true); }
};
$("#savePrefs").onclick = async () => {
  try { await api("/v1/auth/preferences", { method: "POST", body: JSON.stringify({ marketing: $("#optMarketing").checked }) }); toast("Preferences saved"); }
  catch (e) { toast(e.message, true); }
};
async function loadUpgrades() {
  try {
    const d = await api("/v1/pricing");
    $("#upgradeList").innerHTML = d.plans.filter((p) => p.price_ngn > 0).map((p) =>
      `<button class="btn sm" data-plan="${p.id}">${p.name} · ₦${p.price_ngn.toLocaleString("en-NG")}/mo</button>`).join("");
    $$("[data-plan]").forEach((b) => (b.onclick = async () => {
      try { const r = await api("/v1/console/upgrade", { method: "POST", body: JSON.stringify({ plan: b.dataset.plan }) }); location.href = r.checkout_url; }
      catch (e) { toast(e.message, true); }
    }));
  } catch (e) { /* silent */ }
}

/* ── router ──────────────────────────────────────────────── */
const LOADERS = { overview: loadOverview, storage: loadStorage, database: loadTables, memory: loadMemory, jobs: loadJobs, keys: loadKeys, settings: loadUpgrades };

/* keep the plan in sync after a Paystack redirect */
if (new URLSearchParams(location.search).get("paid")) { setTimeout(() => { loadOverview(); toast("Payment received. Plan updated."); }, 1200); }

drawChat();
boot();
