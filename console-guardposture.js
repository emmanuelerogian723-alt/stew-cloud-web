/* Guard posture on the dashboard: the same audit the API runs, shown where people look. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const token = () => localStorage.getItem("stew_token") || "";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const COLOUR = { critical: "#ff4d6d", high: "#ff8a4c", medium: "#ffb020", low: "#5b9bff", info: "#7f93b8" };

  async function api(path, opts = {}) {
    const r = await fetch("/api" + path, {
      method: opts.method || "GET",
      headers: { "content-type": "application/json", authorization: "Bearer " + token() },
    });
    const t = await r.text();
    let j; try { j = JSON.parse(t); } catch (e) { j = t; }
    if (!r.ok) throw new Error((j && (j.detail || j.error)) || "HTTP " + r.status);
    return j;
  }

  function paint(d) {
    const score = d.score != null ? d.score : "--";
    $("#gp-score").textContent = score;
    const grade = $("#gp-grade");
    grade.textContent = d.grade || "--";
    grade.className = "pill " + (d.score >= 90 ? "live" : d.score >= 60 ? "" : "bad");
    const c = d.counts || {};
    $("#gp-counts").textContent = d.total
      ? `${d.total} open: ${c.critical || 0} critical, ${c.high || 0} high, ${c.medium || 0} medium, ${c.low || 0} low`
      : "No open findings. Guard found nothing wrong.";

    const rows = d.findings || [];
    $("#gp-list").innerHTML = rows.length
      ? rows.slice(0, 6).map((f) => `
        <div style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line)">
          <span style="flex:0 0 auto;font:600 10px/1 ui-monospace;text-transform:uppercase;color:#fff;background:${COLOUR[f.severity] || "#666"};padding:4px 6px;border-radius:6px">${esc(f.severity)}</span>
          <div style="flex:1;min-width:0">
            <div style="font-size:13px">${esc(f.title)}</div>
            <div class="dim" style="font-size:11.5px">${esc(f.detail || "")}</div>
            ${f.remediation ? `<div class="dim" style="font-size:11.5px;margin-top:2px">Fix: ${esc(f.remediation)}</div>` : ""}
          </div>
          <button class="btn btn-sm" data-gp-resolve="${esc(f.id)}" style="flex:0 0 auto">Resolve</button>
        </div>`).join("")
      : `<div class="dim" style="font-size:12.5px">Clean. Keys, files, peers, Guard settings and database usage all passed.</div>`;
  }

  async function load() {
    if (!$("#gp-score")) return;
    try {
      const d = await api("/v1/guard/findings");
      const rows = d.findings || [];
      const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
      rows.forEach((r) => { counts[r.severity] = (counts[r.severity] || 0) + 1; });
      const total = rows.length;
      const score = Math.max(0, 100 - counts.critical * 30 - counts.high * 12 - counts.medium * 5 - counts.low * 2);
      paint({ score, total, counts, findings: rows,
              grade: score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : "D" });
    } catch (e) {
      $("#gp-counts").textContent = e.message;
    }
  }

  async function runAudit(btn) {
    btn.disabled = true; const old = btn.textContent; btn.textContent = "Scanning…";
    try { paint(await api("/v1/guard/audit", { method: "POST" })); }
    catch (e) { $("#gp-counts").textContent = e.message; }
    btn.disabled = false; btn.textContent = old;
  }

  document.addEventListener("click", async (e) => {
    const run = e.target.closest("#gp-run");
    if (run) { runAudit(run); return; }
    const res = e.target.closest("[data-gp-resolve]");
    if (res) {
      res.disabled = true;
      try { paint(await api(`/v1/guard/findings/${res.dataset.gpResolve}/resolve`, { method: "POST" })); }
      catch (err) { res.disabled = false; }
    }
  });

  window.__stewGuard = load;
  setInterval(() => { if ($("#gp-score") && !$("#gp-score").dataset.done) { load(); } }, 1500);
})();
