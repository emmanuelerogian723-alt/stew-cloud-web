/* Projects: the screen a person lands on. One project is one app, and every product
   works inside it. The plan's storage is shared across all of them, never multiplied. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const token = () => localStorage.getItem("stew_token") || "";
  async function api(path, opts = {}) {
    const res = await fetch("/api" + path, {
      method: opts.method || "GET",
      headers: { Authorization: "Bearer " + token(), ...(opts.body ? { "content-type": "application/json" } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.detail || "Request failed (" + res.status + ")");
    return d;
  }

  function bar(used, limit, label) {
    const pct = Math.min(100, limit ? (used / limit) * 100 : 0);
    return `<div style="margin-top:12px">
      <div class="row" style="justify-content:space-between;font-size:12px"><span class="dim">${esc(label)}</span>
      <span>${Number(used).toFixed(1)} / ${limit} MB</span></div>
      <div style="height:6px;border-radius:4px;background:rgba(255,255,255,.08);margin-top:5px;overflow:hidden">
        <div style="height:100%;width:${pct}%;background:${pct > 85 ? "#ff5c5c" : "#2f7bff"}"></div></div></div>`;
  }

  function card(p) {
    const live = p.status === "active";
    return `<div class="card" style="padding:16px">
      <div class="row" style="justify-content:space-between;align-items:flex-start">
        <div><div style="font-weight:650;font-size:15px">${esc(p.name)}</div>
          <div class="dim" style="font-size:12px;margin-top:2px">${esc(p.slug)} · ${esc(p.region)}</div></div>
        <span class="pill ${live ? "live" : "off"}">${esc(p.status)}</span>${p.locked ? '<span class="pill">🔒 code</span>' : ""}</div>
      <div class="dim" style="font-size:12px;margin:10px 0 12px">${p.notes ? esc(p.notes) : "All products available inside this project."}</div>
      <div class="row" style="gap:6px">
        <button class="btn btn-sm btn-primary" data-open="${esc(p.id)}">Open</button>
        <button class="btn btn-sm" data-status="${esc(p.id)}" data-next="${live ? "paused" : "active"}">${live ? "Pause" : "Resume"}</button>
        <button class="btn btn-sm" data-del="${esc(p.id)}">Delete</button></div></div>`;
  }

  let STATE = { projects: [], summary: null };

  function paint(root) {
    const s = STATE.summary || { projects: 0, limit: 3, shared: {} };
    const at = s.projects >= s.limit;
    root.innerHTML = `<div style="max-width:1060px;margin:0 auto;padding:34px 22px 60px">
      <div class="row" style="justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:14px">
        <div><h1 style="margin:0;font-size:26px">Your projects</h1>
          <p class="dim" style="margin:6px 0 0;font-size:13.5px">One project is one app. Every Stew product works inside it.</p></div>
        <div class="dim" style="font-size:13px">${s.projects} of ${s.limit} used · ${esc(s.plan || "free")} plan</div></div>

      <div class="card" style="margin-top:18px;padding:16px">
        <div style="font-weight:600;font-size:13.5px">Shared across all projects</div>
        ${bar(s.shared.db_mb || 0, s.shared.db_limit_mb || 500, "Database")}
        ${bar(s.shared.storage_mb || 0, s.shared.storage_limit_mb || 100, "Storage")}
        <div class="dim" style="font-size:12px;margin-top:10px">Adding projects never adds storage. A project that sits idle for ${s.idle_days} days is paused automatically; resume it any time.</div>
      </div>

      <div class="grid g-3" style="margin-top:16px;gap:12px">${STATE.projects.map(card).join("") ||
        `<div class="card" style="padding:26px;text-align:center"><div style="font-weight:600">No projects yet</div>
          <div class="dim" style="font-size:13px;margin-top:6px">Create your first one below.</div></div>`}</div>

      <div class="card" style="margin-top:16px;padding:16px">
        <div style="font-weight:600;font-size:13.5px;margin-bottom:10px">New project</div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <input id="pj-name" placeholder="Shop app" style="flex:1;min-width:200px" ${at ? "disabled" : ""}>
          <select id="pj-region" style="min-width:160px" ${at ? "disabled" : ""}>
            <option value="eu-north-1">Stockholm (eu-north-1)</option>
            <option value="eu-west-1">Ireland (eu-west-1)</option>
            <option value="us-east-1">Virginia (us-east-1)</option></select>
          <button class="btn btn-primary" id="pj-create" ${at ? "disabled" : ""}>Create project</button></div>
        <div class="dim" style="font-size:12px;margin-top:9px" id="pj-msg">${at
          ? `The ${esc(s.plan || "free")} plan allows ${s.limit} projects. Upgrade for more.`
          : "Each project gets its own settings, keys and activity."}</div>
      </div>
      <div class="row" style="justify-content:center;margin-top:22px"><button class="btn" id="pj-skip">Continue to dashboard</button></div>
    </div>`;
  }

  async function load(root) {
    try {
      const [list, summary] = await Promise.all([api("/v1/projects"), api("/v1/projects/summary")]);
      STATE = { projects: list.projects || [], summary };
    } catch (e) {
      root.innerHTML = `<div style="padding:40px;text-align:center" class="dim">${esc(e.message)}</div>`;
      return;
    }
    paint(root);
    bind(root);
  }

  function bind(root) {
    $("#pj-create", root)?.addEventListener("click", async () => {
      const name = $("#pj-name", root).value.trim();
      if (!name) return;
      $("#pj-msg", root).textContent = "Creating…";
      try {
        await api("/v1/projects", { method: "POST", body: { name, region: $("#pj-region", root).value } });
        await load(root);
      } catch (e) { $("#pj-msg", root).textContent = e.message; }
    });
    root.querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => {
      const p = STATE.projects.find((x) => x.id === b.dataset.open);
      localStorage.setItem("stew_project", JSON.stringify({ id: p.id, name: p.name, status: p.status }));
      hide();
      location.hash = "overview";
    }));
    root.querySelectorAll("[data-status]").forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      try { await api("/v1/projects/" + b.dataset.status, { method: "PATCH", body: { status: b.dataset.next } }); await load(root); }
      catch (e) { b.disabled = false; alert(e.message); }
    }));
    root.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
      if (!confirm("Delete this project? This cannot be undone.")) return;
      try { await api("/v1/projects/" + b.dataset.del, { method: "DELETE" }); await load(root); }
      catch (e) { alert(e.message); }
    }));
    $("#pj-skip", root).onclick = hide;
  }

  function show() {
    let root = document.getElementById("projects-screen");
    if (!root) {
      root = document.createElement("div");
      root.id = "projects-screen";
      root.style.cssText = "position:fixed;inset:0;z-index:60;overflow:auto;background:#0b1220;color:#eaf1ff";
      document.body.appendChild(root);
    }
    root.hidden = false;
    load(root);
  }
  function hide() {
    const root = document.getElementById("projects-screen");
    if (root) root.hidden = true;
    const p = localStorage.getItem("stew_project");
    const name = document.getElementById("ws-name");
    if (p && name) {
      try { name.textContent = JSON.parse(p).name; name.style.cursor = "pointer"; name.onclick = show; } catch (e) {}
    }
  }

  window.__projectsScreen = show;
  window.addEventListener("load", () => {
    if (!token()) return;
    if (!location.hash) setTimeout(show, 600);
  });
})();
