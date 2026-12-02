/* Stew console extras, part two: network toolkit, persistent workspace, live monitor. */
(function () {
  const TOKEN = () => localStorage.getItem("stew_token") || "";
  async function api(path, opts) {
    const o = opts || {};
    const r = await fetch("/api" + path, {
      method: o.method || "GET",
      headers: { Authorization: "Bearer " + TOKEN(), "content-type": "application/json" },
      body: o.body,
    });
    const t = await r.text();
    let d = null;
    try { d = t ? JSON.parse(t) : null; } catch (e) { d = { raw: t }; }
    if (!r.ok) throw new Error((d && (d.detail || d.message)) || "Request failed " + r.status);
    return d;
  }
  function toast(m, bad) {
    const el = document.createElement("div");
    el.textContent = m;
    el.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:26px;z-index:9999;background:" +
      (bad ? "#b42318" : "#101014") + ";color:#fff;padding:11px 16px;border-radius:10px;font:500 13px/1.3 Inter,system-ui;box-shadow:0 8px 30px rgba(0,0,0,.25)";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function mountNetworkPro() {
    const v = document.getElementById("v-network");
    if (!v || v.querySelector("#x-net2")) return;
    v.insertAdjacentHTML("beforeend", `
    <div class="x-card" id="x-net2">
      <div class="x-h"><h3>Network toolkit</h3><span class="x-pill">live</span></div>
      <div class="x-row">
        <input class="x-in" id="x-res-name" placeholder="name, e.g. openai.com">
        <select class="x-in" id="x-res-type" style="flex:0 0 110px"><option>A</option><option>AAAA</option><option>MX</option><option>TXT</option><option>CNAME</option><option>NS</option></select>
        <button class="x-btn" id="x-res-go" style="flex:0 0 auto">Resolve</button>
      </div>
      <div class="x-row">
        <input class="x-in" id="x-port-host" placeholder="host">
        <input class="x-in" id="x-port-num" type="number" value="443" style="flex:0 0 110px">
        <button class="x-btn" id="x-port-go" style="flex:0 0 auto">Test port</button>
        <button class="x-btn ghost" id="x-tls-go" style="flex:0 0 auto">TLS cert</button>
      </div>
      <div class="x-row">
        <input class="x-in" id="x-proxy-url" placeholder="https://api.example.com/data">
        <button class="x-btn ghost" id="x-proxy-go" style="flex:0 0 auto">Make proxy link</button>
      </div>
      <div class="x-out" id="x-net2-out" hidden></div>
    </div>`);
    const out = document.getElementById("x-net2-out");
    const show = (o) => { out.hidden = false; out.textContent = typeof o === "string" ? o : JSON.stringify(o, null, 2); };
    document.getElementById("x-res-go").onclick = async () => {
      const n = document.getElementById("x-res-name").value.trim();
      if (!n) return toast("Type a name", true);
      try { show(await api(`/v1/network/resolve?name=${encodeURIComponent(n)}&type=${document.getElementById("x-res-type").value}`)); }
      catch (e) { toast(e.message, true); }
    };
    document.getElementById("x-port-go").onclick = async () => {
      const h = document.getElementById("x-port-host").value.trim();
      if (!h) return toast("Type a host", true);
      try { show(await api(`/v1/network/port?host=${encodeURIComponent(h)}&port=${document.getElementById("x-port-num").value}`)); }
      catch (e) { toast(e.message, true); }
    };
    document.getElementById("x-tls-go").onclick = async () => {
      const h = document.getElementById("x-port-host").value.trim();
      if (!h) return toast("Type a host", true);
      try { show(await api(`/v1/network/tls?host=${encodeURIComponent(h)}`)); }
      catch (e) { toast(e.message, true); }
    };
    document.getElementById("x-proxy-go").onclick = async () => {
      const u = document.getElementById("x-proxy-url").value.trim();
      if (!u) return toast("Type a URL", true);
      try {
        const r = await api("/v1/network/proxy-token", { method: "POST", body: JSON.stringify({ url: u, expires: 3600 }) });
        const full = location.origin + "/api" + r.path;
        show(full);
        try { await navigator.clipboard.writeText(full); toast("Proxy link copied, valid one hour"); } catch (e) { toast("Link ready"); }
      } catch (e) { toast(e.message, true); }
    };
  }

  function mountWorkspace() {
    const v = document.getElementById("v-compute");
    if (!v || v.querySelector("#x-ws")) return;
    v.insertAdjacentHTML("beforeend", `
    <div class="x-card" id="x-ws">
      <div class="x-h"><h3>Persistent workspace</h3><span class="x-pill">files survive between runs</span></div>
      <div class="x-row">
        <select class="x-in" id="x-ws-lang" style="flex:0 0 150px"><option>python</option><option>javascript</option><option>bash</option></select>
        <button class="x-btn" id="x-ws-run" style="flex:0 0 auto">Run in workspace</button>
        <button class="x-btn ghost" id="x-ws-refresh" style="flex:0 0 auto">Refresh files</button>
      </div>
      <textarea class="x-code" id="x-ws-code" rows="7"></textarea>
      <div class="x-out" id="x-ws-out" hidden></div>
      <div id="x-ws-files" class="x-files"></div>
    </div>`);
    const code = document.getElementById("x-ws-code");
    code.value = 'from pathlib import Path\np = Path("notes.txt")\nold = p.read_text() if p.exists() else ""\nlines = len([l for l in old.splitlines() if l.strip()])\np.write_text(old + f"run {lines + 1}\\n")\nprint("notes.txt now has", lines + 1, "lines")';
    const out = document.getElementById("x-ws-out");
    const paint = (files) => {
      const box = document.getElementById("x-ws-files");
      box.innerHTML = files && files.length
        ? files.map((f) => `<div class="x-file"><span>${f.path}</span><span class="x-dim">${(f.size / 1024).toFixed(1)} KB</span><button class="x-btn ghost" data-wsdel="${f.path}">Delete</button></div>`).join("")
        : `<div class="x-dim">No files yet. Write one from code and it stays.</div>`;
    };
    const load = async () => {
      try { const r = await api("/v1/compute/workspace"); paint(r.files); } catch (e) { toast(e.message, true); }
    };
    document.getElementById("x-ws-refresh").onclick = load;
    document.getElementById("x-ws-run").onclick = async () => {
      const b = document.getElementById("x-ws-run");
      b.disabled = true; out.hidden = false; out.textContent = "running…";
      try {
        const r = await api("/v1/compute/workspace/run", {
          method: "POST",
          body: JSON.stringify({ language: document.getElementById("x-ws-lang").value, code: code.value, timeout: 10 }),
        });
        out.textContent = (r.stdout || "") + (r.stderr ? "\n[stderr]\n" + r.stderr : "") + `\n\nexit ${r.exit_code} · ${r.ms}ms · ${r.saved} file(s) saved`;
        paint(r.files);
      } catch (e) { out.textContent = e.message; toast(e.message, true); }
      finally { b.disabled = false; }
    };
    document.getElementById("x-ws-files").addEventListener("click", async (e) => {
      const d = e.target.closest("[data-wsdel]");
      if (!d) return;
      try { await api(`/v1/compute/workspace/${d.dataset.wsdel}`, { method: "DELETE" }); await load(); }
      catch (err) { toast(err.message, true); }
    });
    load();
  }

  function mountMonitor() {
    const v = document.getElementById("v-overview");
    if (!v || v.querySelector("#x-mon")) return;
    v.insertAdjacentHTML("beforeend", `<div class="x-card" id="x-mon"><div class="x-h"><h3>Live monitor</h3><span class="x-pill" id="x-mon-pill">checking</span></div><div class="x-grid3" id="x-mon-body"></div></div>`);
    api("/v1/console/monitor").then((m) => {
      document.getElementById("x-mon-pill").textContent = "up " + Math.floor(m.uptime_s / 60) + " min";
      const svc = Object.entries(m.services || {}).map(([k, n]) => `${k} ${n}`).join(" · ") || "no calls yet";
      const jobs = Object.entries(m.jobs || {}).map(([k, n]) => k + " " + n).join(" · ") || "none";
      document.getElementById("x-mon-body").innerHTML = `
        <div class="x-kpi"><span>Database latency</span><b>${m.db_latency_ms} ms</b></div>
        <div class="x-kpi"><span>Live keys</span><b>${m.keys}</b></div>
        <div class="x-kpi"><span>Storage</span><b>${m.storage.files} files</b></div>
        <div class="x-kpi"><span>Jobs</span><b>${jobs}</b></div>
        <div class="x-kpi wide"><span>Calls today by product</span><b>${svc}</b></div>`;
    }).catch(() => { document.getElementById("x-mon-pill").textContent = "unavailable"; });
  }

  const map = {
    network: () => { mountNetworkPro(); },
    compute: () => { mountWorkspace(); },
    overview: () => { mountMonitor(); },
  };
  function sync() {
    const v = (location.hash || "#overview").replace("#", "");
    const fn = map[v];
    if (fn) setTimeout(() => { try { fn(); } catch (e) {} }, 700);
  }
  window.addEventListener("hashchange", sync);
  window.addEventListener("load", () => setTimeout(sync, 1400));
  document.addEventListener("click", (e) => { if (e.target.closest(".nav-item[data-view]")) setTimeout(sync, 800); });
})();
