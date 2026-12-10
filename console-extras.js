/* Stew Cloud console extras: Super Memory, Network tools, Compute machines,
   Database table browser and fine-grained key creation. Loaded after console.js. */
(function () {
  const API = "/api";
  const tok = () => localStorage.getItem("stew_token") || "";
  async function api(path, opts) {
    opts = opts || {};
    const r = await fetch(API + path, {
      method: opts.method || "GET",
      headers: Object.assign({ "Content-Type": "application/json", Authorization: "Bearer " + tok() }, opts.headers || {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const t = await r.text();
    let d; try { d = t ? JSON.parse(t) : {}; } catch { d = { raw: t }; }
    if (!r.ok) throw new Error(d.detail || d.message || ("HTTP " + r.status));
    return d;
  }
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function toast(msg, bad) {
    let el = document.getElementById("x-toast");
    if (!el) { el = document.createElement("div"); el.id = "x-toast"; document.body.appendChild(el); }
    el.textContent = msg; el.className = "x-toast on" + (bad ? " bad" : "");
    clearTimeout(el._t); el._t = setTimeout(() => (el.className = "x-toast"), 2600);
  }
  const css = `
  .x-card{border:1px solid #e8e5da;border-radius:14px;background:#fff;margin-top:16px;overflow:hidden}
  .x-h{padding:13px 16px;border-bottom:1px solid #eeeade;display:flex;align-items:center;justify-content:space-between;gap:10px}
  .x-h h2{margin:0;font-size:15px}
  .x-h .x-sub{font-size:12.5px;color:#6b6a63}
  .x-b{padding:16px;display:grid;gap:10px}
  .x-row{display:flex;gap:10px;flex-wrap:wrap}
  .x-row > *{flex:1;min-width:150px}
  .x-in,.x-ta,.x-sel{border:1px solid #e0dccd;border-radius:9px;padding:9px 11px;font:inherit;font-size:13.5px;background:#fff;width:100%}
  .x-ta{min-height:74px;resize:vertical;font-family:ui-monospace,monospace;font-size:12.5px}
  .x-btn{border:1px solid #12120f;background:#12120f;color:#fff;border-radius:9px;padding:9px 14px;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
  .x-btn.ghost{background:#fff;color:#12120f}
  .x-btn.lemon{background:#ffe45c;border-color:#f2d64b;color:#12120f}
  .x-out{background:#0f1216;color:#d8f5e4;border-radius:10px;padding:12px;font-family:ui-monospace,monospace;font-size:12px;white-space:pre-wrap;max-height:240px;overflow:auto}
  .x-tbl{width:100%;border-collapse:collapse;font-size:13px}
  .x-tbl th{text-align:left;font-weight:600;color:#6b6a63;font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;padding:8px 10px;border-bottom:1px solid #eeeade}
  .x-tbl td{padding:9px 10px;border-bottom:1px solid #f4f1e8;vertical-align:top}
  .x-pill{display:inline-block;font-size:11px;padding:2px 8px;border-radius:99px;background:#f3f1e6;color:#4c4b44}
  .x-pill.live{background:#e5f7ec;color:#14713d}
  .x-empty{padding:18px;text-align:center;color:#6b6a63;font-size:13px}
  .x-toast{position:fixed;left:50%;bottom:26px;transform:translate(-50%,20px);background:#12120f;color:#fff;padding:11px 16px;border-radius:10px;font-size:13px;opacity:0;pointer-events:none;transition:.25s;z-index:99}
  .x-toast.on{opacity:1;transform:translate(-50%,0)}.x-toast.bad{background:#8c1f1f}
  `;
  const style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);

  /* ---------------- Super Memory ---------------- */
  function mountSuperMemory() {
    const v = document.getElementById("v-memory");
    if (!v || v.querySelector("#x-super")) return;
    v.insertAdjacentHTML("beforeend", `
    <div class="x-card" id="x-super">
      <div class="x-h"><div><h2>Super Memory</h2><div class="x-sub">The long-term brain an agent keeps between runs. Namespaces, tags, importance and scored recall.</div></div>
        <span class="x-pill live" id="x-sm-count">0 memories</span></div>
      <div class="x-b">
        <div class="x-row">
          <input class="x-in" id="x-sm-ns" placeholder="namespace, e.g. agent:ada" value="agent:ada">
          <select class="x-sel" id="x-sm-imp"><option value="3">importance 3</option><option value="5">importance 5 (never forget)</option><option value="1">importance 1 (low)</option></select>
        </div>
        <textarea class="x-ta" id="x-sm-text" placeholder="What should the agent remember? A fact, a preference, a decision."></textarea>
        <input class="x-in" id="x-sm-tags" placeholder="tags, comma separated (billing, lagos)">
        <div class="x-row"><button class="x-btn lemon" id="x-sm-save">Remember this</button>
          <button class="x-btn ghost" id="x-sm-list">Refresh memories</button></div>
        <div id="x-sm-items"></div>
        <div class="x-h" style="border-top:1px solid #eeeade;border-bottom:0;padding-left:0;padding-right:0"><h2 style="font-size:14px">Recall</h2></div>
        <div class="x-row"><input class="x-in" id="x-sm-q" placeholder="Ask the brain: what do we know about pricing?">
          <button class="x-btn" id="x-sm-recall" style="flex:0 0 auto">Recall</button></div>
        <div class="x-out" id="x-sm-out" hidden></div>
      </div>
    </div>`);
    const ns = () => document.getElementById("x-sm-ns").value.trim() || "default";
    document.getElementById("x-sm-save").onclick = async () => {
      const text = document.getElementById("x-sm-text").value.trim();
      if (!text) return toast("Write what to remember", true);
      const tags = document.getElementById("x-sm-tags").value.split(",").map((s) => s.trim()).filter(Boolean);
      try {
        await api("/v1/supermemory/remember", { method: "POST", body: { namespace: ns(), content: text, tags, importance: Number(document.getElementById("x-sm-imp").value) } });
        document.getElementById("x-sm-text").value = ""; document.getElementById("x-sm-tags").value = "";
        toast("Remembered in " + ns()); loadSuper();
      } catch (e) { toast(e.message, true); }
    };
    document.getElementById("x-sm-recall").onclick = async () => {
      const q = document.getElementById("x-sm-q").value.trim();
      if (!q) return toast("Type a question", true);
      const out = document.getElementById("x-sm-out"); out.hidden = false; out.textContent = "recalling…";
      try {
        const r = await api("/v1/supermemory/recall", { method: "POST", body: { namespace: ns(), query: q, top_k: 5 } });
        out.textContent = (r.matches || []).length
          ? r.matches.map((m, i) => `${i + 1}. [${m.score}] ${m.content}${m.tags && m.tags.length ? "  #" + m.tags.join(" #") : ""}`).join("\n")
          : "Nothing stored for that yet.";
      } catch (e) { out.textContent = e.message; }
    };
    document.getElementById("x-sm-list").onclick = loadSuper;
    loadSuper();
    async function loadSuper() {
      try {
        const r = await api("/v1/supermemory/items?namespace=" + encodeURIComponent(ns()) + "&limit=50");
        const items = r.items || [];
        document.getElementById("x-sm-count").textContent = items.length + " memories";
        document.getElementById("x-sm-items").innerHTML = items.length
          ? `<table class="x-tbl"><thead><tr><th>Memory</th><th>Importance</th><th>Tags</th><th></th></tr></thead><tbody>` +
            items.map((m) => `<tr><td>${esc(m.content).slice(0, 160)}</td><td>${m.importance}</td><td>${(m.tags || []).map((t) => `<span class="x-pill">${esc(t)}</span>`).join(" ")}</td>
              <td style="text-align:right"><button class="x-btn ghost" data-forget="${m.id}" style="padding:5px 9px;font-size:12px">Forget</button></td></tr>`).join("") + `</tbody></table>`
          : `<div class="x-empty">No memories in ${esc(ns())} yet. Add the first one above.</div>`;
        document.querySelectorAll("[data-forget]").forEach((b) => (b.onclick = async () => {
          try { await api("/v1/supermemory/items/" + b.dataset.forget, { method: "DELETE" }); toast("Forgotten"); loadSuper(); } catch (e) { toast(e.message, true); }
        }));
      } catch (e) { document.getElementById("x-sm-items").innerHTML = `<div class="x-empty">${esc(e.message)}</div>`; }
    }
  }

  /* ---------------- Network ---------------- */
  function mountNetwork() {
    const v = document.getElementById("v-network");
    if (!v || v.querySelector("#x-net")) return;
    v.insertAdjacentHTML("beforeend", `
    <div class="x-card" id="x-net">
      <div class="x-h"><div><h2>Network tools</h2><div class="x-sub">DNS, IP intelligence, reachability and a server-side fetch, all from our edge.</div></div></div>
      <div class="x-b">
        <div class="x-row">
          <input class="x-in" id="x-net-host" placeholder="domain, e.g. stewcloud.com">
          <button class="x-btn" id="x-net-dns" style="flex:0 0 auto">Resolve DNS</button>
          <button class="x-btn ghost" id="x-net-myip" style="flex:0 0 auto">My IP</button>
        </div>
        <div class="x-row">
          <input class="x-in" id="x-net-url" placeholder="https://example.com">
          <button class="x-btn ghost" id="x-net-check" style="flex:0 0 auto">Check reachability</button>
          <button class="x-btn ghost" id="x-net-fetch" style="flex:0 0 auto">Fetch</button>
        </div>
        <div class="x-out" id="x-net-out" hidden></div>
      </div>
    </div>`);
    const out = document.getElementById("x-net-out");
    const show = (o) => { out.hidden = false; out.textContent = JSON.stringify(o, null, 2); };
    document.getElementById("x-net-dns").onclick = async () => {
      const h = document.getElementById("x-net-host").value.trim(); if (!h) return toast("Type a domain", true);
      try { show(await api("/v1/network/dns?name=" + encodeURIComponent(h))); } catch (e) { toast(e.message, true); }
    };
    document.getElementById("x-net-myip").onclick = async () => { try { show(await api("/v1/network/ip")); } catch (e) { toast(e.message, true); } };
    document.getElementById("x-net-check").onclick = async () => {
      const u = document.getElementById("x-net-url").value.trim(); if (!u) return toast("Type a URL", true);
      try { show(await api("/v1/network/check?url=" + encodeURIComponent(u))); } catch (e) { toast(e.message, true); }
    };
    document.getElementById("x-net-fetch").onclick = async () => {
      const u = document.getElementById("x-net-url").value.trim(); if (!u) return toast("Type a URL", true);
      try { const r = await api("/v1/network/fetch", { method: "POST", body: { url: u } }); show({ status: r.status, final_url: r.url, bytes: r.bytes, headers: r.headers, body: (r.body || "").slice(0, 1200) }); } catch (e) { toast(e.message, true); }
    };
  }

  /* ---------------- Compute machines ---------------- */
  function mountCompute() {
    const v = document.getElementById("v-compute");
    if (!v || v.querySelector("#x-mach")) return;
    v.insertAdjacentHTML("beforeend", `<div class="x-card" id="x-mach"><div class="x-h"><div><h2>Machines</h2><div class="x-sub">What runs your code today, and what is next on the roadmap.</div></div></div><div class="x-b" id="x-mach-body"><div class="x-empty">Loading…</div></div></div>`);
    api("/v1/compute/machines").then((r) => {
      document.getElementById("x-mach-body").innerHTML = `<table class="x-tbl"><thead><tr><th>Machine</th><th>CPU</th><th>Memory</th><th>Disk</th><th>Timeout</th><th>Status</th></tr></thead><tbody>` +
        (r.machines || []).map((m) => `<tr><td><b>${esc(m.name)}</b></td><td>${esc(m.cpu)}</td><td>${esc(m.mem)}</td><td>${esc(m.disk)}</td><td>${m.timeout ? m.timeout + "s" : "unlimited"}</td>
          <td><span class="x-pill ${m.status === "available" ? "live" : ""}">${esc(m.status)}</span></td></tr>`).join("") + `</tbody></table>`;
    }).catch((e) => { document.getElementById("x-mach-body").innerHTML = `<div class="x-empty">${esc(e.message)}</div>`; });
  }

  /* ---------------- Database tables ---------------- */
  function mountDatabase() {
    const v = document.getElementById("v-database");
    if (!v || v.querySelector("#x-db")) return;
    v.insertAdjacentHTML("beforeend", `
    <div class="x-card" id="x-db">
      <div class="x-h"><div><h2>Tables</h2><div class="x-sub">Open a table to see its schema, rows and a CSV export.</div></div>
        <button class="x-btn ghost" id="x-db-refresh" style="padding:6px 11px;font-size:12px">Refresh</button></div>
      <div class="x-b"><div id="x-db-list"><div class="x-empty">Loading…</div></div><div id="x-db-view"></div></div>
    </div>`);
    const list = document.getElementById("x-db-list"), view = document.getElementById("x-db-view");
    async function load() {
      try {
        const r = await api("/v1/database/tables");
        const t = r.tables || [];
        list.innerHTML = t.length ? t.map((n) => `<button class="x-btn ghost" data-tbl="${esc(n)}" style="margin:0 8px 8px 0;padding:6px 11px;font-size:12.5px">${esc(n)}</button>`).join("") : `<div class="x-empty">No tables yet. Run a CREATE TABLE in the SQL console above.</div>`;
        document.querySelectorAll("[data-tbl]").forEach((b) => (b.onclick = () => open(b.dataset.tbl)));
      } catch (e) { list.innerHTML = `<div class="x-empty">${esc(e.message)}</div>`; }
    }
    let state = { name: "", offset: 0, q: "" };
    async function open(name, offset, q) {
      state = { name, offset: offset || 0, q: q ?? state.q };
      view.innerHTML = `<div class="x-empty">Loading ${esc(name)}…</div>`;
      try {
        const qs = `?limit=50&offset=${state.offset}` + (state.q ? `&q=${encodeURIComponent(state.q)}` : "");
        const r = await api("/v1/database/tables/" + encodeURIComponent(name) + qs);
        const cols = (r.columns || []).length ? r.columns : (r.schema || []).map((c) => c.name);
        const schema = (r.schema || []).map((c) => `<span class="x-pill" title="${esc(c.type)}">${esc(c.name)} <span style="opacity:.6">${esc(c.type)}</span></span>`).join(" ");
        const idx = (r.indexes || []).length ? `<div class="x-sub" style="margin-top:6px">Indexes: ${r.indexes.map((i) => esc(i.name) + " (" + i.columns.map(esc).join(", ") + ")").join(", ")}</div>` : "";
        const from = r.total ? state.offset + 1 : 0;
        const to = Math.min(state.offset + 50, r.total || 0);
        view.innerHTML = `<div class="x-row" style="align-items:center;margin:8px 0;gap:8px">
            <div><b>${esc(name)}</b> <span class="x-pill">${r.total ?? 0} rows</span>
              <div class="x-sub">Showing ${from}–${to}</div></div>
            <input class="x-in" id="x-db-q" placeholder="Search all columns" value="${esc(state.q)}" style="max-width:220px">
            <button class="x-btn ghost" id="x-db-prev" style="padding:6px 11px;font-size:12px" ${state.offset ? "" : "disabled"}>Prev</button>
            <button class="x-btn ghost" id="x-db-next" style="padding:6px 11px;font-size:12px" ${to < (r.total || 0) ? "" : "disabled"}>Next</button>
            <button class="x-btn" id="x-db-export" style="padding:6px 11px;font-size:12px">Download CSV</button></div>
          <div style="margin:6px 0 10px">${schema}</div>${idx}
          ${(r.rows || []).length ? `<table class="x-tbl"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>` +
            r.rows.map((row) => `<tr>${cols.map((c) => `<td>${esc(row[c] ?? "")}</td>`).join("")}</tr>`).join("") + `</tbody></table>`
            : `<div class="x-empty">No rows${state.q ? " match that search" : " yet"}.</div>`}`;
        document.getElementById("x-db-prev").onclick = () => open(name, Math.max(0, state.offset - 50), state.q);
        document.getElementById("x-db-next").onclick = () => open(name, state.offset + 50, state.q);
        document.getElementById("x-db-q").onchange = (e) => open(name, 0, e.target.value);
        document.getElementById("x-db-export").onclick = async () => {
          try {
            const res = await fetch(API + "/v1/database/export", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok() }, body: JSON.stringify({ table: name }) });
            if (!res.ok) throw new Error("Export failed");
            const blob = await res.blob(); const a = document.createElement("a");
            a.href = URL.createObjectURL(blob); a.download = name + ".csv"; a.click(); URL.revokeObjectURL(a.href);
          } catch (e) { toast(e.message, true); }
        };
      } catch (e) { view.innerHTML = `<div class="x-empty">${esc(e.message)}</div>`; }
    }
    document.getElementById("x-db-refresh").onclick = load; load();
  }

  /* ---------------- Fine-grained keys ---------------- */
  function mountKeys() {
    const v = document.getElementById("v-keys");
    if (!v || v.querySelector("#x-key")) return;
    const scopes = ["storage", "database", "memory", "vector", "ai", "jobs", "compute", "network"];
    v.insertAdjacentHTML("beforeend", `
    <div class="x-card" id="x-key">
      <div class="x-h"><div><h2>Create a key with rules</h2><div class="x-sub">Name it, scope it to one product or all of them, and give it an expiry.</div></div></div>
      <div class="x-b">
        <div class="x-row"><input class="x-in" id="x-k-name" placeholder="name, e.g. laptop-cli">
          <select class="x-sel" id="x-k-exp"><option value="0">never expires</option><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option><option value="365">1 year</option></select></div>
        <div class="x-row" style="flex-wrap:wrap;gap:8px">${scopes.map((s) => `<label style="flex:0 0 auto;min-width:0;font-size:13px;display:flex;gap:6px;align-items:center"><input type="checkbox" class="x-scope" value="${s}"> ${s}</label>`).join("")}</div>
        <div class="x-row"><button class="x-btn lemon" id="x-k-make">Create key</button><span class="x-sub" id="x-k-hint">Leave all unticked for full access to every product.</span></div>
        <div class="x-out" id="x-k-out" hidden></div>
      </div>
    </div>`);
    document.getElementById("x-k-make").onclick = async () => {
      const name = document.getElementById("x-k-name").value.trim() || "key";
      const days = Number(document.getElementById("x-k-exp").value || 0);
      const picked = Array.from(document.querySelectorAll(".x-scope:checked")).map((c) => c.value);
      const out = document.getElementById("x-k-out"); out.hidden = false; out.textContent = "creating…";
      try {
        const r = await api("/v1/console/keys", { method: "POST", body: { label: name, scopes: picked.length ? picked : ["*"], expires_in_days: days } });
        out.textContent = "Key (copy now, shown once):\n" + r.api_key + "\n\nname: " + name + "\nscopes: " + r.scopes + (r.expires_at ? "\nexpires: " + new Date(r.expires_at * 1000).toLocaleString() : "\nexpires: never");
        toast("Key created");
      } catch (e) { out.textContent = e.message; toast(e.message, true); }
    };
  }

  const mounts = { memory: mountSuperMemory, network: mountNetwork, compute: mountCompute, database: mountDatabase, keys: mountKeys };
  function sync() {
    const v = (location.hash || "#overview").replace("#", "");
    if (mounts[v]) setTimeout(() => { try { mounts[v](); } catch (e) {} }, 350);
  }
  window.addEventListener("hashchange", sync);
  window.addEventListener("load", () => setTimeout(sync, 900));
  document.addEventListener("click", (e) => { if (e.target.closest(".nav-item[data-view]")) setTimeout(sync, 450); });

  /* #signup / #login land straight on the right tab */
  (function tab() {
    const h = (location.hash || "").replace("#", "");
    if (h !== "signup" && h !== "login") return;
    setTimeout(() => {
      const b = document.getElementById(h === "login" ? "tab-in" : "tab-up");
      if (b) b.click();
      history.replaceState({}, "", location.pathname);
    }, 400);
  })();
})();
