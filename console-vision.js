/* Stew Vision panel: OCR and image understanding inside the AI page.
   Talks to /v1/vision. Every number shown comes from the API, including the
   engine that actually answered and whether the result was degraded. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const token = () => localStorage.getItem("stew_token") || "";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  async function api(path, opts = {}) {
    const r = await fetch("/api" + path, {
      method: opts.method || "GET",
      headers: opts.body instanceof FormData
        ? { authorization: "Bearer " + token() }
        : { "content-type": "application/json", authorization: "Bearer " + token() },
      body: opts.body instanceof FormData ? opts.body : opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const t = await r.text();
    let j = null;
    try { j = JSON.parse(t); } catch (e) { j = { detail: t.slice(0, 300) }; }
    if (!r.ok) throw new Error((j && (j.detail || j.error)) || "HTTP " + r.status);
    return j;
  }

  function toast(m, bad) {
    let el = $("#x-toast");
    if (!el) { el = document.createElement("div"); el.id = "x-toast"; document.body.appendChild(el); }
    el.textContent = m;
    el.className = "x-toast show" + (bad ? " bad" : "");
    clearTimeout(el._t);
    el._t = setTimeout(() => (el.className = "x-toast"), 3600);
  }

  const MODES = [
    { id: "read", label: "Read text", hint: "Words, boxes and confidence from a photo, scan or screenshot." },
    { id: "table", label: "Table", hint: "Rows and columns rebuilt as an HTML table." },
    { id: "codes", label: "QR & barcode", hint: "Decode QR codes and barcodes from one image." },
    { id: "describe", label: "Describe", hint: "Ask a vision model what is in the picture." },
    { id: "extract", label: "Extract JSON", hint: "OCR, then fill a JSON schema you define." },
    { id: "pdf", label: "PDF", hint: "Page-by-page OCR. Text pages are read directly." },
  ];

  const state = { mode: "read", file: null, out: null, status: null, question: "" };

  const html = `
  <div class="nb-vision">
    <div class="nb-card">
      <div class="nb-ch"><span class="ci">◎</span><div><h2>Vision &amp; OCR</h2>
        <small>Give your own models eyes. Real OCR with word boxes and confidence, not a model's guess.</small></div>
        <div class="right"><span class="nb-pill" id="vs-engine">checking…</span></div></div>
      <div class="nb-cb">
        <div class="vs-strip" id="vs-strip"></div>

        <div class="vs-modes" id="vs-modes">
          ${MODES.map((m, i) => `<button class="vs-mode${i === 0 ? " on" : ""}" data-vmode="${m.id}">${esc(m.label)}</button>`).join("")}
        </div>
        <p class="vs-hint" id="vs-hint">${esc(MODES[0].hint)}</p>

        <div class="vs-drop" id="vs-drop">
          <input type="file" id="vs-file" accept="image/*,application/pdf" hidden>
          <div class="vs-drop-in">
            <div class="vs-drop-ico">⇪</div>
            <b>Drop an image here, or click to choose</b>
            <span>PNG, JPG, WEBP or PDF. Up to 12 MB.</span>
          </div>
        </div>

        <div class="vs-opts">
          <label class="vs-opt">Language
            <select id="vs-lang">
              <option value="en">English</option>
              <option value="ch">Chinese</option>
              <option value="fr">French</option>
              <option value="de">German</option>
              <option value="es">Spanish</option>
              <option value="pt">Portuguese</option>
              <option value="ar">Arabic</option>
              <option value="hi">Hindi</option>
              <option value="ru">Russian</option>
              <option value="ja">Japanese</option>
              <option value="ko">Korean</option>
            </select>
          </label>
          <label class="vs-opt">Engine
            <select id="vs-engine-sel">
              <option value="auto">Auto (best available)</option>
              <option value="paddle">PaddleOCR</option>
              <option value="rapid">RapidOCR</option>
              <option value="tesseract">Tesseract</option>
            </select>
          </label>
          <label class="vs-opt vs-grow" id="vs-qwrap" hidden>Question
            <input id="vs-question" placeholder="e.g. What is the total on this receipt?">
          </label>
          <label class="vs-opt vs-grow" id="vs-swrap" hidden>JSON schema
            <input id="vs-schema" placeholder='{"total":"number","date":"string"}'>
          </label>
        </div>

        <div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" id="vs-run" disabled>Run</button>
          <button class="btn btn-sm" id="vs-clear">Clear</button>
          <span class="dim fine" id="vs-filelabel">No file chosen</span>
        </div>
      </div>
    </div>

    <div class="nb-card" id="vs-result-card" hidden>
      <div class="nb-ch"><span class="ci">▤</span><div><h2>Result</h2><small id="vs-verdict"></small></div>
        <div class="right">
          <button class="btn btn-sm" id="vs-copy">Copy</button>
          <button class="btn btn-sm" id="vs-dl">Download</button>
        </div></div>
      <div class="vs-tabs" id="vs-tabs"></div>
      <div class="nb-cb"><div id="vs-body"></div></div>
    </div>

    <div class="nb-card">
      <div class="nb-ch"><span class="ci">⌘</span><div><h2>Use it from your own code</h2>
        <small>One key, one call. Works from a backend, an agent or a job.</small></div></div>
      <div class="nb-cb"><pre class="code" id="vs-code"></pre></div>
    </div>
  </div>`;

  const css = `<style id="vs-css">
  .nb-vision{display:grid;gap:16px}
  .vs-strip{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
  .vs-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:5px 10px;font-size:11.5px;color:var(--tx-2);background:rgba(255,255,255,.03)}
  .vs-chip b{color:var(--tx-1);font-weight:600}
  .vs-chip.on{border-color:rgba(56,189,248,.45);background:rgba(56,189,248,.10);color:#bfe9ff}
  .vs-chip.off{opacity:.55}
  .vs-dot{width:6px;height:6px;border-radius:50%;background:#38bdf8;box-shadow:0 0 0 3px rgba(56,189,248,.16)}
  .vs-modes{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}
  .vs-mode{border:1px solid var(--line);background:transparent;color:var(--tx-2);border-radius:9px;padding:7px 11px;font:inherit;font-size:12.5px;cursor:pointer}
  .vs-mode:hover{color:var(--tx-1);border-color:rgba(255,255,255,.22)}
  .vs-mode.on{background:rgba(56,189,248,.14);border-color:rgba(56,189,248,.5);color:#dff4ff}
  .vs-hint{margin:0 0 12px;font-size:12px;color:var(--tx-3)}
  .vs-drop{border:1.5px dashed rgba(255,255,255,.16);border-radius:14px;padding:26px 16px;text-align:center;cursor:pointer;transition:border-color .15s,background .15s}
  .vs-drop:hover,.vs-drop.hot{border-color:rgba(56,189,248,.55);background:rgba(56,189,248,.05)}
  .vs-drop-in{display:grid;gap:4px;place-items:center;color:var(--tx-2);font-size:12.5px}
  .vs-drop-in b{color:var(--tx-1);font-size:13.5px}
  .vs-drop-in span{color:var(--tx-3);font-size:11.5px}
  .vs-drop-ico{font-size:22px;line-height:1;color:#7dd3fc}
  .vs-opts{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;align-items:end}
  .vs-opt{display:grid;gap:5px;font-size:11px;color:var(--tx-3);text-transform:uppercase;letter-spacing:.04em}
  .vs-opt select,.vs-opt input{background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:8px;color:var(--tx-1);padding:7px 9px;font:inherit;font-size:12.5px;min-width:150px}
  .vs-grow{flex:1;min-width:220px}
  .vs-grow input{width:100%}
  .vs-tabs{display:flex;gap:4px;padding:0 14px;border-bottom:1px solid var(--line);flex-wrap:wrap}
  .vs-tab{background:none;border:0;border-bottom:2px solid transparent;color:var(--tx-3);padding:10px 10px;font:inherit;font-size:12.5px;cursor:pointer}
  .vs-tab.on{color:#bfe9ff;border-bottom-color:#38bdf8}
  .vs-text{white-space:pre-wrap;font-family:ui-monospace,Menlo,monospace;font-size:12.5px;line-height:1.65;max-height:460px;overflow:auto;color:var(--tx-1)}
  .vs-empty{color:var(--tx-3);font-size:12.5px;padding:18px 0}
  .vs-line{display:grid;grid-template-columns:1fr 64px;gap:10px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.05);font-size:12.5px}
  .vs-conf{font-family:ui-monospace,Menlo,monospace;font-size:11.5px;text-align:right}
  .vs-conf.hi{color:#5eead4}.vs-conf.mid{color:#fbbf24}.vs-conf.lo{color:#f87171}
  .vs-table{width:100%;border-collapse:collapse;font-size:12.5px}
  .vs-table th,.vs-table td{border:1px solid var(--line);padding:7px 9px;text-align:left}
  .vs-table th{background:rgba(255,255,255,.05);color:var(--tx-1)}
  .vs-overlay{max-width:100%;border-radius:10px;border:1px solid var(--line)}
  .vs-json{white-space:pre-wrap;font-family:ui-monospace,Menlo,monospace;font-size:12px;max-height:420px;overflow:auto}
  </style>`;

  function mount() {
    const pane = $("#ai-vision");
    if (!pane || pane.dataset.built) return false;
    if (!$("#vs-css")) document.head.insertAdjacentHTML("beforeend", css);
    pane.innerHTML = html;
    pane.dataset.built = "1";
    wire(pane);
    return true;
  }

  function statusChips() {
    const s = state.status || {};
    const w = s.worker || {};
    const engines = (w.engines || []).map((e) => ({ paddle: "PaddleOCR", rapid: "RapidOCR", tesseract: "Tesseract" }[e] || e));
    const q = s.quota || {};
    const chips = [
      `<span class="vs-chip ${w.online ? "on" : "off"}"><span class="vs-dot" style="${w.online ? "" : "background:#f87171;box-shadow:0 0 0 3px rgba(248,113,113,.16)"}"></span>${w.online ? "Worker online" : "Worker offline"}</span>`,
      `<span class="vs-chip ${engines.length ? "on" : "off"}"><b>Engines</b> ${engines.length ? esc(engines.join(" · ")) : "none"}</span>`,
    ];
    if (q.pages_month) chips.push(`<span class="vs-chip"><b>${q.pages_left}</b> of ${q.pages_month} pages left this month</span>`);
    if (!w.online) chips.push(`<span class="vs-chip off">Fallback: vision model, results marked degraded</span>`);
    $("#vs-strip").innerHTML = chips.join("");
    $("#vs-engine").textContent = w.online ? "Live" : "Degraded";
    $("#vs-engine").className = "nb-pill " + (w.online ? "live" : "bad");
  }

  function codeSnippet() {
    const base = location.origin + "/api";
    return `curl -s ${base}/v1/vision/read \\
  -H "Authorization: Bearer YOUR_STEW_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"image_url":"https://example.com/receipt.jpg","lang":"en"}'

# or upload a file
curl -s ${base}/v1/vision/ocr \\
  -H "Authorization: Bearer YOUR_STEW_KEY" \\
  -F "file=@page.png" -F "lang=en"

# structured JSON out of a photo
curl -s ${base}/v1/vision/extract \\
  -H "Authorization: Bearer YOUR_STEW_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"image_url":"https://example.com/invoice.jpg","schema":{"total":"number","date":"string"}}'`;
  }

  function setMode(id) {
    state.mode = id;
    document.querySelectorAll("#vs-modes .vs-mode").forEach((b) => b.classList.toggle("on", b.dataset.vmode === id));
    const m = MODES.find((x) => x.id === id) || MODES[0];
    $("#vs-hint").textContent = m.hint;
    $("#vs-qwrap").hidden = !(id === "describe" || id === "extract");
    $("#vs-swrap").hidden = id !== "extract";
    $("#vs-file").setAttribute("accept", id === "pdf" ? "application/pdf" : "image/*,application/pdf");
  }

  function wire(root) {
    root.querySelectorAll("#vs-modes .vs-mode").forEach((b) => (b.onclick = () => setMode(b.dataset.vmode)));

    const drop = $("#vs-drop"), input = $("#vs-file");
    drop.onclick = () => input.click();
    ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("hot"); }));
    ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("hot"); }));
    drop.addEventListener("drop", (e) => {
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) pick(f);
    });
    input.onchange = () => { if (input.files[0]) pick(input.files[0]); };

    $("#vs-clear").onclick = () => {
      state.file = null; state.out = null;
      $("#vs-filelabel").textContent = "No file chosen";
      $("#vs-run").disabled = true;
      $("#vs-result-card").hidden = true;
      input.value = "";
    };
    $("#vs-run").onclick = run;
    $("#vs-copy").onclick = () => copy();
    $("#vs-dl").onclick = () => download();
    $("#vs-code").textContent = codeSnippet();

    api("/v1/vision/status").then((s) => { state.status = s; statusChips(); })
      .catch((e) => { $("#vs-strip").innerHTML = `<span class="vs-chip off">Status unavailable: ${esc(e.message)}</span>`; });
  }

  function pick(f) {
    if (f.size > 12 * 1024 * 1024) return toast("That file is over 12 MB", true);
    state.file = f;
    $("#vs-filelabel").textContent = f.name + " · " + (f.size / 1024).toFixed(0) + " KB";
    $("#vs-run").disabled = false;
    if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") setMode("pdf");
  }

  async function run() {
    if (!state.file) return toast("Choose a file first", true);
    const btn = $("#vs-run");
    btn.disabled = true; btn.textContent = "Reading…";
    try {
      const fd = new FormData();
      fd.append("file", state.file);
      let out;
      if (state.mode === "pdf") {
        fd.append("lang", $("#vs-lang").value);
        out = await api("/v1/vision/pdf", { method: "POST", body: fd });
        state.out = { kind: "pdf", data: out.result, quota: out.quota };
      } else if (state.mode === "codes") {
        out = await api("/v1/vision/codes", { method: "POST", body: fd });
        state.out = { kind: "codes", data: out.codes, quota: out.quota };
      } else if (state.mode === "describe") {
        const b64 = await toB64(state.file);
        out = await api("/v1/vision/describe", { method: "POST", body: { image_b64: b64, question: $("#vs-question").value.trim() } });
        state.out = { kind: "describe", data: out, quota: out.quota };
      } else if (state.mode === "extract") {
        const b64 = await toB64(state.file);
        let schema = {};
        const raw = $("#vs-schema").value.trim();
        if (raw) { try { schema = JSON.parse(raw); } catch (e) { throw new Error("That schema is not valid JSON"); } }
        out = await api("/v1/vision/extract", { method: "POST", body: { image_b64: b64, schema, instruction: $("#vs-question").value.trim() } });
        state.out = { kind: "extract", data: out, quota: out.quota };
      } else {
        fd.append("lang", $("#vs-lang").value);
        fd.append("engine", $("#vs-engine-sel").value);
        out = await api("/v1/vision/ocr", { method: "POST", body: fd });
        state.out = { kind: state.mode === "table" ? "table" : "read", data: out.result, summary: out.summary, quota: out.quota };
      }
      render();
      if (out.quota) { state.status = { ...(state.status || {}), quota: out.quota }; statusChips(); }
    } catch (e) {
      toast(e.message, true);
    }
    btn.disabled = false; btn.textContent = "Run";
  }

  function toB64(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(new Error("Could not read that file"));
      r.readAsDataURL(file);
    });
  }

  let tab = "text";
  function render() {
    const o = state.out;
    if (!o) return;
    const card = $("#vs-result-card");
    card.hidden = false;
    const tabs = [];
    let verdict = "";

    if (o.kind === "read" || o.kind === "table") {
      const s = o.summary || {};
      verdict = `${o.data.line_count || 0} lines · ${(o.data.mean_confidence * 100).toFixed(1)}% confidence · engine ${o.data.engine}` +
        (o.data.degraded ? " · degraded: a vision model answered, check it by hand" : "");
      tabs.push(["text", "Text"], ["lines", "Lines"], ["table", "Table"], ["json", "JSON"], ["overlay", "Overlay"]);
      if (o.kind === "table") tab = "table";
    } else if (o.kind === "codes") {
      verdict = `${o.data.count || 0} code${o.data.count === 1 ? "" : "s"} found`;
      tabs.push(["text", "Decoded"]);
    } else if (o.kind === "describe") {
      verdict = `answered by ${o.data.model || "vision model"}`;
      tabs.push(["text", "Answer"]);
    } else if (o.kind === "extract") {
      verdict = `schema filled by ${(o.data.extraction || {}).model || "the chat lane"}`;
      tabs.push(["text", "JSON"], ["json", "Everything"]);
    } else if (o.kind === "pdf") {
      verdict = `${o.data.page_count || 0} pages · ${(o.data.text || "").length} characters`;
      tabs.push(["text", "Text"], ["json", "Per page"]);
    }

    $("#vs-verdict").textContent = verdict;
    $("#vs-tabs").innerHTML = tabs.map(([id, label]) =>
      `<button class="vs-tab${id === tab ? " on" : ""}" data-vtab="${id}">${label}</button>`).join("");
    document.querySelectorAll("#vs-tabs .vs-tab").forEach((b) => (b.onclick = () => { tab = b.dataset.vtab; render(); }));
    paint(tabs.some(([id]) => id === tab) ? tab : (tabs[0] || ["text"])[0]);
  }

  function paint(which) {
    const o = state.out, body = $("#vs-body");
    const d = o.data || {};
    if (o.kind === "codes") {
      body.innerHTML = d.codes && d.codes.length
        ? d.codes.map((c) => `<div class="vs-line"><span>${esc(c.data)}</span><span class="vs-conf hi">${esc(c.type)}</span></div>`).join("")
        : `<div class="vs-empty">No QR code or barcode found. Try a sharper photo, or crop closer.</div>`;
      return;
    }
    if (o.kind === "describe") {
      body.innerHTML = `<div class="vs-text">${esc(d.text || "No answer")}</div>`;
      return;
    }
    if (o.kind === "extract") {
      const ex = d.extraction || {};
      if (which === "json") { body.innerHTML = `<pre class="vs-json">${esc(JSON.stringify(d, null, 2))}</pre>`; return; }
      body.innerHTML = ex.json
        ? `<pre class="vs-json">${esc(JSON.stringify(ex.json, null, 2))}</pre>`
        : `<div class="vs-empty">${esc(ex.note || ex.raw || "No JSON returned")}</div>`;
      return;
    }
    if (o.kind === "pdf") {
      if (which === "json") { body.innerHTML = `<pre class="vs-json">${esc(JSON.stringify(d.pages, null, 2))}</pre>`; return; }
      body.innerHTML = `<div class="vs-text">${esc(d.text || "(no text)")}</div>`;
      return;
    }
    // read / table
    if (which === "lines") {
      const lines = d.lines || [];
      body.innerHTML = lines.length
        ? lines.map((l) => {
            const c = l.confidence >= 0.8 ? "hi" : l.confidence >= 0.6 ? "mid" : "lo";
            return `<div class="vs-line"><span>${esc(l.text)}</span><span class="vs-conf ${c}">${(l.confidence * 100).toFixed(0)}%</span></div>`;
          }).join("")
        : `<div class="vs-empty">No words found.</div>`;
      return;
    }
    if (which === "table") {
      const t = d.table || {};
      body.innerHTML = t.is_table && t.html
        ? `<div style="overflow:auto"><table class="vs-table">${t.html.replace(/<\/?table>/g, "")}</table></div>`
        : `<div class="vs-empty">No table grid detected. ${esc((d.line_count || 0) + " lines were read; see Text.")}</div>`;
      return;
    }
    if (which === "json") {
      body.innerHTML = `<pre class="vs-json">${esc(JSON.stringify(d, null, 2))}</pre>`;
      return;
    }
    if (which === "overlay") {
      body.innerHTML = `<div class="vs-empty">Drawing boxes…</div>`;
      const fd = new FormData();
      fd.append("file", state.file);
      fetch("/api/v1/vision/annotate", { method: "POST", headers: { authorization: "Bearer " + token() }, body: fd })
        .then((r) => (r.ok ? r.blob() : r.text().then((t) => Promise.reject(new Error(t.slice(0, 120))))))
        .then((blob) => {
          const url = URL.createObjectURL(blob);
          body.innerHTML = `<img class="vs-overlay" src="${url}" alt="Detected words boxed on the image">`;
        })
        .catch((e) => (body.innerHTML = `<div class="vs-empty">${esc(e.message)}</div>`));
      return;
    }
    body.innerHTML = `<div class="vs-text">${esc(d.text || "(no text found)")}</div>`;
  }

  function currentText() {
    const o = state.out;
    if (!o) return "";
    const d = o.data || {};
    if (o.kind === "codes") return (d.codes || []).map((c) => c.data).join("\n");
    if (o.kind === "describe") return d.text || "";
    if (o.kind === "extract") return JSON.stringify((d.extraction || {}).json || d, null, 2);
    if (o.kind === "pdf") return d.text || "";
    return d.text || "";
  }

  function copy() {
    const t = currentText();
    if (!t) return toast("Nothing to copy", true);
    navigator.clipboard.writeText(t).then(() => toast("Copied")).catch(() => toast("Copy blocked by the browser", true));
  }

  function download() {
    const o = state.out;
    if (!o) return;
    const d = o.data || {};
    const isJson = o.kind === "extract" || o.kind === "codes" || o.kind === "pdf";
    const name = (state.file ? state.file.name.replace(/\.[^.]+$/, "") : "stew-vision") + (isJson ? ".json" : ".md");
    const body = isJson ? JSON.stringify(d, null, 2) : (d.markdown || d.text || currentText());
    const blob = new Blob([body], { type: isJson ? "application/json" : "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  window.__stewVision = function () {
    if (mount()) return;
    const pane = $("#ai-vision");
    if (pane && pane.dataset.built) {
      api("/v1/vision/status").then((s) => { state.status = s; statusChips(); }).catch(() => {});
    }
  };

  // the AI pane may already be in the DOM at load
  if (document.readyState !== "loading") setTimeout(() => { if ($("#ai-vision")) mount(); }, 400);
  else document.addEventListener("DOMContentLoaded", () => setTimeout(() => { if ($("#ai-vision")) mount(); }, 400));
})();
