/* Network engineering card: the checks ISPs and platform teams run daily. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const token = () => localStorage.getItem("stew_token") || "";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  async function api(path, opts = {}) {
    const r = await fetch("/api" + path, { method: opts.method || "GET", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = { detail: t.slice(0, 160) }; }
    if (!r.ok) throw new Error(j.detail || ("HTTP " + r.status));
    return j;
  }
  const html = `
  <div class="card" id="ne-card" style="margin-top:14px">
    <div class="card-h"><h2>Network engineering</h2><span class="dim">runs from our edge</span></div>
    <div class="card-b">
      <div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        <button class="btn btn-sm ne-tab" data-t="mail">Email auth</button>
        <button class="btn btn-sm ne-tab" data-t="rdap">Whois / RDAP</button>
        <button class="btn btn-sm ne-tab" data-t="subnet">Subnet</button>
        <button class="btn btn-sm ne-tab" data-t="ttfb">Timing</button>
        <button class="btn btn-sm ne-tab" data-t="smtp">SMTP</button>
        <button class="btn btn-sm ne-tab" data-t="bulk">Bulk DNS</button>
      </div>
      <div class="row" style="display:flex;gap:8px"><input id="ne-in" class="input" placeholder="domain or value"><button class="btn btn-sm btn-primary" id="ne-go">Run</button></div>
      <div id="ne-out" style="margin-top:12px;font:400 12.5px/1.6 ui-monospace,monospace;white-space:pre-wrap;background:#fafafa;border:1px solid var(--line);border-radius:10px;padding:12px;max-height:280px;overflow:auto;display:none"></div>
    </div>
  </div>`;
  let mode = "mail";
  const hints = { mail: "domain, e.g. mtn.com", rdap: "domain or IP", subnet: "CIDR, e.g. 102.89.32.0/20", ttfb: "https://example.com", smtp: "mail host", bulk: "comma separated domains" };
  function mount() {
    const v = $("#v-network");
    if (!v || $("#ne-card")) return;
    v.insertAdjacentHTML("beforeend", html);
    v.querySelectorAll(".ne-tab").forEach((b) => b.onclick = () => {
      mode = b.dataset.t; $("#ne-in").placeholder = hints[mode];
      v.querySelectorAll(".ne-tab").forEach((x) => x.classList.toggle("btn-primary", x === b));
    });
    $("#ne-in").placeholder = hints[mode];
    $("#ne-go").onclick = async () => {
      const val = $("#ne-in").value.trim(); const out = $("#ne-out");
      out.style.display = "block"; out.textContent = "running…";
      try {
        let r;
        if (mode === "mail") r = await api("/v1/network/email-auth?domain=" + encodeURIComponent(val));
        else if (mode === "rdap") r = await api("/v1/network/rdap?query=" + encodeURIComponent(val));
        else if (mode === "subnet") r = await api("/v1/network/subnet?cidr=" + encodeURIComponent(val));
        else if (mode === "ttfb") r = await api("/v1/network/ttfb?url=" + encodeURIComponent(val));
        else if (mode === "smtp") r = await api("/v1/network/smtp?host=" + encodeURIComponent(val));
        else r = await api("/v1/network/bulk-dns", { method: "POST", body: { names: val.split(",").map((s) => s.trim()).filter(Boolean) } });
        out.textContent = JSON.stringify(r, null, 2);
      } catch (e) { out.textContent = e.message; }
    };
  }
  function sync() { if ((location.hash || "").replace("#", "") === "network") setTimeout(mount, 700); }
  window.addEventListener("hashchange", sync);
  window.addEventListener("load", () => setTimeout(sync, 1500));
  document.addEventListener("click", (e) => { if (e.target.closest('.nav-item[data-view="network"]')) setTimeout(sync, 700); });
})();
