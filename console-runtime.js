/* Stew Runtime: the Ollama-shaped surface for Stew AI, in the console. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const BASE = "/api/api";   // the proxy strips /api, and the runtime lives under /api on the engine
  const token = () => localStorage.getItem("stew_token") || "";
  async function api(path, opts = {}) {
    const res = await fetch(BASE + path, {
      method: opts.method || "GET",
      headers: Object.assign({ Authorization: "Bearer " + token() }, opts.body ? { "content-type": "application/json" } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined, cache: "no-store" });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = { detail: text.slice(0, 200) }; }
    if (!res.ok) throw new Error(data.detail || ("HTTP " + res.status));
    return data;
  }

  async function load() {
    const root = $("#runtime-root"); if (!root) return;
    let tags = { models: [] }, ps = { models: [] };
    try { tags = await api("/tags"); } catch (e) { root.innerHTML = `<div class="card"><div class="card-b dim">Runtime: ${esc(e.message)}</div></div>`; return; }
    try { ps = await api("/ps"); } catch (e) {}
    const warm = new Set((ps.models || []).map((m) => m.name));
    root.dataset.done = "1";
    root.innerHTML = `
      <div class="card">
        <div class="card-h"><h2>Stew Runtime</h2><span class="sub">Ollama-compatible · drop-in for Ollama clients</span>
          <div class="right"><button class="btn btn-sm" id="rt-refresh">Refresh</button></div></div>
        <div class="card-b">
          <div class="dim" style="font-size:12.5px;margin-bottom:10px">Point any Ollama client at <code>https://stew-cloud-engine.onrender.com/api</code> with your Stew key as a Bearer token. Models are named model:tag exactly as Ollama names them.</div>
          <table class="tbl"><thead><tr><th>Model</th><th>Family</th><th>Size</th><th>State</th><th class="right"></th></tr></thead><tbody>
          ${(tags.models || []).map((m) => `<tr>
            <td class="name mono">${esc(m.name)}</td>
            <td class="dim">${esc((m.details || {}).family || "")}</td>
            <td class="dim">${esc((m.details || {}).parameter_size || "")}</td>
            <td>${warm.has(m.name) ? '<span class="pill live">warm</span>' : '<span class="pill off">idle</span>'}</td>
            <td class="right">${(m.name || "").startsWith("stew-") && !["stew-auto", "stew-fast", "stew-smart"].includes(m.name.split(":")[0])
              ? `<button class="btn btn-sm" data-rt-del="${esc(m.name.split(":")[0])}">Delete</button>` : ""}</td></tr>`).join("")}
          </tbody></table>
          <div style="margin-top:16px;border-top:1px solid rgba(255,255,255,.08);padding-top:14px">
            <div style="font-weight:650;margin-bottom:8px">Create a model</div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <input id="rt-name" placeholder="my-assistant" style="flex:1;min-width:140px">
              <select id="rt-from" style="min-width:150px">${(tags.models || []).filter((m) => !m.name.startsWith("stew-")).map((m) => `<option>${esc(m.name.split(":")[0])}</option>`).join("")}</select>
            </div>
            <div class="field" style="margin-top:8px"><label for="rt-sys">System prompt</label><textarea class="code" id="rt-sys" rows="3" placeholder="You are a concise assistant."></textarea></div>
            <div class="row" style="gap:8px;align-items:center"><input id="rt-temp" type="number" step="0.1" min="0" max="2" value="0.7" style="width:90px"><button class="btn btn-primary" id="rt-create">Create model</button></div>
            <div class="dim" id="rt-msg" style="font-size:12px;margin-top:8px"></div>
          </div>
        </div>
      </div>`;

    $("#rt-refresh").onclick = () => load();
    $("#rt-create").onclick = async () => {
      const name = ($("#rt-name").value || "").trim();
      const msg = $("#rt-msg");
      if (!name) { msg.textContent = "Give the model a name."; return; }
      msg.textContent = "Creating…";
      try {
        await api("/create", { method: "POST", body: { model: name, from: $("#rt-from").value, system: $("#rt-sys").value, parameters: { temperature: Number($("#rt-temp").value) } } });
        msg.textContent = "Created " + name + ":latest. It is in the list above.";
        load();
      } catch (e) { msg.textContent = e.message; }
    };
    root.querySelectorAll("[data-rt-del]").forEach((b) => {
      b.onclick = async () => {
        try { await api("/delete", { method: "DELETE", body: { model: b.dataset.rtDel } }); load(); }
        catch (e) { $("#rt-msg").textContent = e.message; }
      };
    });
  }

  /* If the AI page itself failed to render (a cold engine, a slow request), the hook
     never fires. Retry on its own while the AI view is open, and stop once it lands. */
  setInterval(() => {
    const v = document.getElementById("v-ai");
    const root = document.getElementById("runtime-root");
    if (v && !v.hidden && root && !root.dataset.done) load();
  }, 1500);

  window.__stewRuntime = load;
})();
