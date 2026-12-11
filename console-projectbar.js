/* Project switcher in the sidebar, plus the secret code gate on a locked project. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const tok = () => localStorage.getItem("stew_token") || "";
  const ACTIVE = "stew_project";
  let projects = [];

  async function api(path, opts = {}) {
    const r = await fetch("/api" + path, {
      method: opts.method || "GET",
      headers: { Authorization: "Bearer " + tok(), ...(opts.body ? { "content-type": "application/json" } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.detail || "Request failed (" + r.status + ")");
    return d;
  }

  function askPin(name) {
    return new Promise((resolve) => {
      const p = prompt("Enter the secret code for " + name);
      resolve(p === null ? null : p.trim());
    });
  }

  async function activate(p) {
    if (p.locked) {
      const pin = await askPin(p.name);
      if (pin === null) return;
      try { await api("/v1/projects/" + p.id + "/unlock", { method: "POST", body: { pin } }); }
      catch (e) { alert(e.message); return; }
    }
    localStorage.setItem(ACTIVE, p.id);
    const nm = document.getElementById("ws-name");
    if (nm) nm.textContent = p.name;
    const av = document.getElementById("ws-av");
    if (av) av.textContent = (p.name || "P").trim().charAt(0).toUpperCase();
    location.hash = "overview";
    render();
  }

  function render() {
    const host = document.getElementById("project-switch");
    if (!host) return;
    const active = localStorage.getItem(ACTIVE) || (projects[0] && projects[0].id) || "";
    host.innerHTML = `<select id="project-select" title="Switch project"
        style="width:100%;margin-top:8px;background:var(--panel-2);color:var(--tx);border:1px solid var(--line);border-radius:8px;padding:7px 9px;font-size:12.5px">
        ${projects.map((p) => `<option value="${p.id}" ${p.id === active ? "selected" : ""}>${p.locked ? "🔒 " : ""}${p.name}</option>`).join("")}
      </select>`;
    const sel = document.getElementById("project-select");
    if (sel) sel.onchange = () => {
      const p = projects.find((x) => x.id === sel.value);
      if (p) activate(p);
    };
  }

  async function boot() {
    const ws = document.getElementById("ws");
    if (ws && !document.getElementById("project-switch")) {
      const d = document.createElement("div");
      d.id = "project-switch";
      d.style.padding = "0 12px 10px";
      ws.parentNode.insertBefore(d, ws.nextSibling);
    }
    try {
      const out = await api("/v1/projects");
      projects = out.projects || [];
      render();
      const active = projects.find((p) => p.id === localStorage.getItem(ACTIVE)) || projects[0];
      if (active) {
        const nm = document.getElementById("ws-name");
        if (nm) nm.textContent = active.name;
      }
    } catch (e) {}
  }

  window.__stewProjectBar = boot;
  setInterval(() => {
    if (!document.getElementById("app") || document.getElementById("app").hidden) return;
    if (!document.getElementById("project-switch")) boot();
  }, 2500);
  document.addEventListener("DOMContentLoaded", () => setTimeout(boot, 800));
})();
