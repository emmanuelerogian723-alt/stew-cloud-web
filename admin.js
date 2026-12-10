/* MUTYINT admin. Talks only to /admin on the engine, with its own token. */
(function () {
  const root = document.getElementById("root");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tok = () => sessionStorage.getItem("stew_admin") || "";
  const when = (t) => (t ? new Date(t * 1000).toLocaleString() : "—");

  async function api(path, opts = {}) {
    const r = await fetch("/api/admin" + path, {
      method: opts.method || "GET",
      headers: { Authorization: "Bearer " + tok(), ...(opts.body ? { "content-type": "application/json" } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.detail || "Request failed (" + r.status + ")");
    return d;
  }

  function login() {
    root.innerHTML = `<div style="max-width:380px;margin:12vh auto"><div class="card">
      <h1>MUTYINT Admin</h1><p class="dim" style="margin:2px 0 16px">Stew Cloud control plane</p>
      <div style="display:grid;gap:10px"><input id="em" placeholder="Admin email" autocomplete="username">
      <input id="pw" type="password" placeholder="Password" autocomplete="current-password">
      <button id="go">Sign in</button><div id="err"></div></div></div></div>`;
    document.getElementById("go").onclick = async () => {
      const err = document.getElementById("err"); err.textContent = "";
      try {
        const d = await api("/login", { method: "POST", body: { email: document.getElementById("em").value, password: document.getElementById("pw").value } });
        sessionStorage.setItem("stew_admin", d.token);
        dash();
      } catch (e) { err.textContent = e.message; }
    };
    document.getElementById("pw").onkeydown = (e) => { if (e.key === "Enter") document.getElementById("go").click(); };
  }

  function stat(label, v) { return `<div class="card" style="padding:14px"><div class="dim" style="font-size:12px">${esc(label)}</div><div class="stat">${esc(v)}</div></div>`; }

  async function dash(q = "", plan = "", status = "", page = 1) {
    const [s, u] = await Promise.all([
      api("/stats"),
      api(`/users?q=${encodeURIComponent(q)}&plan=${encodeURIComponent(plan)}&status=${encodeURIComponent(status)}&page=${page}`),
    ]);
    root.innerHTML = `
      <div class="row" style="justify-content:space-between;margin-bottom:16px">
        <div><h1>MUTYINT Admin</h1><div class="dim">Every user, every project, on one page</div></div>
        <div class="row"><button class="ghost" id="out">Sign out</button></div></div>
      <div class="grid" style="margin-bottom:16px">
        ${stat("Users", s.users)}${stat("New this week", s.new_7d)}${stat("Suspended", s.suspended)}
        ${stat("Projects", s.projects)}${stat("Paused projects", s.paused_projects)}
        ${stat("Live keys", s.keys)}${stat("Provider connections", s.connections)}${stat("Calls 24h", s.calls_today)}</div>
      <div class="card" style="margin-bottom:16px"><h2>Users</h2>
        <div class="row" style="margin-bottom:12px">
          <input id="q" placeholder="Search email or name" value="${esc(q)}" style="flex:1;min-width:180px">
          <select id="pl"><option value="">All plans</option>${["free","builder","startup","scale"].map((p)=>`<option ${p===plan?"selected":""}>${p}</option>`).join("")}</select>
          <select id="st"><option value="">Any status</option>${["active","suspended"].map((p)=>`<option ${p===status?"selected":""}>${p}</option>`).join("")}</select>
          <button id="find">Search</button></div>
        <table><thead><tr><th>Email</th><th>Plan</th><th>Status</th><th>Projects</th><th>Keys</th><th>Joined</th><th></th></tr></thead><tbody>
        ${(u.users||[]).map((x)=>`<tr><td>${esc(x.email)}</td><td><span class="pill">${esc(x.plan)}</span></td>
          <td><span class="pill">${esc(x.status)}</span></td><td>${x.projects}</td><td>${x.keys}</td><td class="dim">${when(x.created_at)}</td>
          <td><button class="ghost" data-u="${esc(x.id)}">Manage</button></td></tr>`).join("") || `<tr><td colspan="7" class="dim">No users match.</td></tr>`}
        </tbody></table>
        <div class="row" style="justify-content:space-between;margin-top:12px">
          <span class="dim">${u.total} total</span>
          <span class="row"><button class="ghost" id="prev" ${page<=1?"disabled":""}>Prev</button><button class="ghost" id="next" ${page*u.per>=u.total?"disabled":""}>Next</button></span></div></div>`;
    document.getElementById("out").onclick = async () => { try { await api("/logout", { method: "POST" }); } catch (e) {} sessionStorage.removeItem("stew_admin"); login(); };
    const go = () => dash(document.getElementById("q").value, document.getElementById("pl").value, document.getElementById("st").value, 1);
    document.getElementById("find").onclick = go;
    document.getElementById("prev").onclick = () => dash(q, plan, status, page - 1);
    document.getElementById("next").onclick = () => dash(q, plan, status, page + 1);
    root.querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => detail(b.dataset.u)));
  }

  async function detail(id) {
    const d = await api("/users/" + id);
    const a = d.account;
    root.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:16px">
        <div><h1>${esc(a.email)}</h1><div class="dim">${esc(a.name || "No name")} · ${esc(a.plan)} · ${esc(a.status)}</div></div>
        <button class="ghost" id="back">Back</button></div>
      <div class="grid" style="margin-bottom:16px">${stat("Calls 7d", d.calls_7d)}
        ${stat("Files", (d.files||{}).n || 0)}${stat("Storage", Math.round(((d.files||{}).b||0)/1024)+" KB")}
        ${stat("Projects", (d.projects||[]).length)}${stat("Keys", (d.keys||[]).length)}</div>
      <div class="card" style="margin-bottom:14px"><h2>Actions</h2><div class="row">
        <button class="ghost" data-a="suspend">Suspend</button><button class="ghost" data-a="activate">Reactivate</button>
        <button class="ghost" data-a="revoke_keys">Revoke all keys</button><button class="ghost" data-a="pause_projects">Pause projects</button>
        <select id="pl2">${["free","builder","startup","scale"].map((p)=>`<option ${p===a.plan?"selected":""}>${p}</option>`).join("")}</select>
        <button class="ghost" id="setpl">Set plan</button>
        <button class="ghost" data-a="delete" style="color:#ff7b7b">Delete user</button></div><div id="err"></div></div>
      <div class="card" style="margin-bottom:14px"><h2>Projects</h2><table><tbody>
        ${(d.projects||[]).map((p)=>`<tr><td>${esc(p.name)}</td><td class="mono dim">${esc(p.slug)}</td><td><span class="pill">${esc(p.status)}</span></td><td class="dim">${esc(p.region)}</td></tr>`).join("") || `<tr><td class="dim">None</td></tr>`}
      </tbody></table></div>
      <div class="card"><h2>Audit on this user</h2><table><tbody>
        ${(d.audit||[]).map((e)=>`<tr><td class="mono">${esc(e.action)}</td><td class="dim">${esc(e.detail||"")}</td><td class="dim">${when(e.at)}</td></tr>`).join("") || `<tr><td class="dim">Nothing yet</td></tr>`}
      </tbody></table></div>`;
    document.getElementById("back").onclick = () => dash();
    root.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
      if (b.dataset.a === "delete" && !confirm("Delete this user and their keys, projects and connections?")) return;
      try { await api(`/users/${id}/action`, { method: "POST", body: { action: b.dataset.a } }); detail(id); }
      catch (e) { document.getElementById("err").textContent = e.message; }
    }));
    document.getElementById("setpl").onclick = async () => {
      try { await api(`/users/${id}/action`, { method: "POST", body: { action: "set_plan", value: document.getElementById("pl2").value } }); detail(id); }
      catch (e) { document.getElementById("err").textContent = e.message; }
    };
  }

  if (tok()) dash().catch(() => login()); else login();
})();
