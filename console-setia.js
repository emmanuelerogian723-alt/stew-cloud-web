/* Setia, the Stew engineer agent, plus the image and OCR panels. */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const token = () => localStorage.getItem("stew_token") || "";

  async function api(path, opts) {
    const o = Object.assign({ headers: {} }, opts || {});
    o.headers = Object.assign({ Authorization: "Bearer " + token() }, o.headers);
    if (o.body && typeof o.body !== "string") { o.headers["Content-Type"] = "application/json"; o.body = JSON.stringify(o.body); }
    const r = await fetch("/api" + path, o);
    const t = await r.text();
    let d; try { d = JSON.parse(t); } catch (e) { d = { detail: t.slice(0, 200) }; }
    if (!r.ok) throw new Error(d.detail || d.error || ("HTTP " + r.status));
    return d;
  }

  const css = document.createElement("style");
  css.textContent = `
  .setia-fab{position:fixed;right:22px;bottom:22px;z-index:60;display:flex;align-items:center;gap:8px;
    background:#111;color:#fff;border:0;border-radius:999px;padding:12px 18px;font:600 13px/1 Inter,system-ui;
    box-shadow:0 10px 30px rgba(0,0,0,.18);cursor:pointer}
  .setia-fab:hover{transform:translateY(-1px)}
  .setia-fab i{width:8px;height:8px;border-radius:50%;background:#ffe45c;display:inline-block}
  .setia-panel{position:fixed;right:22px;bottom:22px;width:min(400px,calc(100vw - 32px));max-height:min(620px,80vh);
    background:#fff;border:1px solid #e7e5da;border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.18);
    display:none;flex-direction:column;z-index:61;overflow:hidden}
  .setia-panel.on{display:flex}
  .setia-h{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid #f0eee5}
  .setia-h b{font:600 14px/1.2 Inter,system-ui}
  .setia-h span{font:400 12px/1.2 Inter;color:#7a7870}
  .setia-x{border:0;background:#f6f4ea;border-radius:8px;width:26px;height:26px;cursor:pointer;font-size:15px;line-height:1}
  .setia-log{flex:1;overflow:auto;padding:14px 16px;display:flex;flex-direction:column;gap:10px;background:#fcfbf6}
  .setia-m{max-width:88%;padding:10px 12px;border-radius:12px;font:400 13px/1.5 Inter,system-ui;white-space:pre-wrap}
  .setia-m.me{align-self:flex-end;background:#111;color:#fff}
  .setia-m.ai{align-self:flex-start;background:#fff;border:1px solid #eceae0}
  .setia-checks{border-top:1px solid #f0eee5;padding:10px 16px;max-height:180px;overflow:auto;display:none}
  .setia-checks.on{display:block}
  .setia-chk{display:flex;gap:8px;font:400 12px/1.5 Inter;padding:4px 0;color:#3d3b34}
  .setia-chk b{font-weight:600}
  .setia-f{display:flex;gap:8px;padding:12px 14px;border-top:1px solid #f0eee5;background:#fff}
  .setia-f input{flex:1;border:1px solid #e2dfd3;border-radius:10px;padding:10px 12px;font:400 13px Inter;outline:0}
  .setia-f input:focus{border-color:#111}
  .setia-f button{border:0;background:#ffe45c;color:#111;font:600 13px Inter;border-radius:10px;padding:0 14px;cursor:pointer}
  .setia-f .diag{background:#f4f2e8}
  .ai-media{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px}
  @media(max-width:900px){.ai-media{grid-template-columns:1fr}}
  .ai-media .card-b{display:flex;flex-direction:column;gap:10px}
  .ai-media textarea{width:100%;border:1px solid #e2dfd3;border-radius:10px;padding:10px;font:400 13px/1.5 Inter;resize:vertical}
  .ai-media .row{display:flex;gap:8px}
  .ai-media .row input{flex:1;border:1px solid #e2dfd3;border-radius:10px;padding:9px 11px;font:400 13px Inter}
  .ai-media button{border:0;background:#111;color:#fff;font:600 12px Inter;border-radius:9px;padding:9px 13px;cursor:pointer}
  .ai-media .ghost{background:#f4f2e8;color:#111}
  .ai-out{font:400 12px/1.5 ui-monospace,monospace;background:#fbfaf4;border:1px solid #efede2;border-radius:10px;padding:10px;white-space:pre-wrap;max-height:220px;overflow:auto;display:none}
  .ai-out.on{display:block}
  .ai-img{width:100%;border-radius:12px;border:1px solid #eceae0;display:none}
  .ai-img.on{display:block}
  `;
  document.head.appendChild(css);

  /* ── Setia ───────────────────────────────────────────── */
  function mountSetia() {
    if ($("#setia-fab")) return;
    const fab = document.createElement("button");
    fab.className = "setia-fab"; fab.id = "setia-fab";
    fab.innerHTML = "<i></i> Ask Setia";
    const panel = document.createElement("div");
    panel.className = "setia-panel"; panel.id = "setia-panel";
    panel.innerHTML = `
      <div class="setia-h"><div><b>Setia</b><br><span>Stew Cloud engineer agent</span></div><button class="setia-x" id="setia-x">×</button></div>
      <div class="setia-log" id="setia-log">
        <div class="setia-m ai">Hi. I can see your plan, usage, storage, keys and recent activity. Ask me anything, or run a health check.</div>
      </div>
      <div class="setia-checks" id="setia-checks"></div>
      <div class="setia-f">
        <input id="setia-in" placeholder="Why is my storage growing?">
        <button id="setia-send">Send</button>
        <button class="diag" id="setia-diag" title="Run a health check">Check</button>
      </div>`;
    document.body.appendChild(fab); document.body.appendChild(panel);

    const log = $("#setia-log");
    const push = (who, text) => {
      const d = document.createElement("div");
      d.className = "setia-m " + who; d.textContent = text; log.appendChild(d); log.scrollTop = log.scrollHeight;
      return d;
    };
    fab.onclick = () => { panel.classList.toggle("on"); if (panel.classList.contains("on")) $("#setia-in").focus(); };
    $("#setia-x").onclick = () => panel.classList.remove("on");

    async function ask() {
      const inp = $("#setia-in"); const q = inp.value.trim(); if (!q) return;
      inp.value = ""; push("me", q);
      const wait = push("ai", "…");
      try { const r = await api("/v1/setia/chat", { method: "POST", body: { message: q } }); wait.textContent = r.answer; }
      catch (e) { wait.textContent = e.message; }
      log.scrollTop = log.scrollHeight;
    }
    $("#setia-send").onclick = ask;
    $("#setia-in").addEventListener("keydown", (e) => { if (e.key === "Enter") ask(); });

    $("#setia-diag").onclick = async () => {
      const box = $("#setia-checks"); box.classList.add("on");
      box.innerHTML = `<div class="setia-chk">Running checks…</div>`;
      try {
        const d = await api("/v1/setia/diagnose");
        box.innerHTML = `<div class="setia-chk"><b>Health ${d.score}/100</b></div>` + d.checks.map((c) =>
          `<div class="setia-chk"><span>${c.level === "ok" ? "✅" : c.level === "warn" ? "⚠️" : "ℹ️"}</span><div><b>${esc(c.title)}</b> ${esc(c.detail)}<br><span style="color:#7a7870">${esc(c.fix)}</span></div></div>`).join("");
      } catch (e) { box.innerHTML = `<div class="setia-chk">${esc(e.message)}</div>`; }
    };
  }

  /* ── Image and OCR panels on the AI view ─────────────── */
  function mountMedia() {
    const v = $("#v-ai"); if (!v || v.querySelector("#ai-media")) return;
    const box = document.createElement("div");
    box.className = "ai-media"; box.id = "ai-media";
    box.innerHTML = `
      <div class="card"><div class="card-h"><h2>Image studio</h2><span class="dim">flux · 1024px</span></div><div class="card-b">
        <textarea id="img-prompt" rows="3" placeholder="A clean white studio desk with a lemon, product photo"></textarea>
        <div class="row">
          <select id="img-size" class="x-in" style="flex:0 0 130px"><option value="square">Square</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option><option value="wide">Wide</option></select>
          <button id="img-go">Generate</button>
        </div>
        <img class="ai-img" id="img-out" alt="generated image">
        <div class="ai-out" id="img-meta"></div>
      </div></div>
      <div class="card"><div class="card-h"><h2>Read text from an image</h2><span class="dim">OCR</span></div><div class="card-b">
        <div class="row"><input id="ocr-url" placeholder="https://… image URL"><button class="ghost" id="ocr-go">Extract</button></div>
        <div class="row"><input id="ocr-file" type="file" accept="image/*"></div>
        <div class="ai-out" id="ocr-out"></div>
      </div></div>`;
    v.appendChild(box);

    $("#img-go").onclick = async () => {
      const btn = $("#img-go"), meta = $("#img-meta"), img = $("#img-out");
      const prompt = $("#img-prompt").value.trim(); if (!prompt) return;
      btn.disabled = true; btn.textContent = "…"; meta.classList.add("on"); meta.textContent = "Generating";
      try {
        const r = await api("/v1/images/generations", { method: "POST", body: { prompt, size: $("#img-size").value } });
        const d = r.data[0];
        img.src = "/api" + d.url; img.classList.add("on");
        meta.textContent = `${r.width}×${r.height} · seed ${r.seed}`;
      } catch (e) { meta.textContent = e.message; }
      btn.disabled = false; btn.textContent = "Generate";
    };

    $("#ocr-go").onclick = async () => {
      const out = $("#ocr-out"); out.classList.add("on"); out.textContent = "Reading…";
      try { const r = await api("/v1/ocr", { method: "POST", body: { image_url: $("#ocr-url").value.trim() } }); out.textContent = r.text; }
      catch (e) { out.textContent = e.message; }
    };
    $("#ocr-file").onchange = (ev) => {
      const f = ev.target.files && ev.target.files[0]; if (!f) return;
      const fr = new FileReader();
      fr.onload = async () => {
        const out = $("#ocr-out"); out.classList.add("on"); out.textContent = "Reading…";
        try { const r = await api("/v1/ocr", { method: "POST", body: { image_b64: String(fr.result) } }); out.textContent = r.text; }
        catch (e) { out.textContent = e.message; }
      };
      fr.readAsDataURL(f);
    };
  }

  function sync() {
    const app = $("#app");
    if (!app || app.hidden) return;
    mountSetia();
    const v = (location.hash || "#overview").replace("#", "");
    if (v === "ai") setTimeout(() => { try { mountMedia(); } catch (e) {} }, 400);
  }
  window.addEventListener("hashchange", () => setTimeout(sync, 500));
  window.addEventListener("load", () => setTimeout(sync, 1200));
  setInterval(sync, 2500);
})();
