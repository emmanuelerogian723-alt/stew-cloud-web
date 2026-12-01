// Stew Cloud landing page. Live data, no framework, no images.
(() => {
  const API = "/api";
  const $ = (s) => document.querySelector(s);
  const naira = (n) => "\u20a6" + Number(n).toLocaleString("en-NG");

  async function get(path) {
    const r = await fetch(API + path, { cache: "no-store" });
    if (!r.ok) throw new Error(path + " " + r.status);
    return r.json();
  }

  const ICONS = {
    storage: '<path d="M4 7h16v12H4zM4 7l3-3h10l3 3"/>',
    database: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/>',
    memory: '<path d="M6 4h12v16H6zM9 8h6M9 12h6M9 16h4"/>',
    vector: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M7.5 16.5L16.5 7.5"/>',
    jobs: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    ai: '<path d="M12 3l2.2 5.3L20 10l-4.4 3.6L17 20l-5-3-5 3 1.4-6.4L4 10l5.8-1.7z"/>',
    compute: '<path d="M4 4h16v12H4zM8 20h8M12 16v4"/>',
    network: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18"/>',
  };

  async function products() {
    const grid = $("#product-grid");
    try {
      const d = await get("/v1/products");
      const list = d.products || d;
      grid.innerHTML = list.map((p, i) => `
        <div class="cell">
          <div class="k">
            <svg class="ico" viewBox="0 0 24 24">${ICONS[p.id] || ICONS.storage}</svg>
            <h3>${p.name}</h3>
            <span class="num" style="margin-left:auto">0${i + 1}</span>
          </div>
          <p>${p.tagline || p.short || ""}</p>
          <p class="mono" style="color:var(--tx-3);margin-top:12px;font-size:11px">${(p.method || "POST")} ${p.endpoint || ""}</p>
        </div>`).join("");
    } catch (e) {
      grid.innerHTML = '<div class="cell"><h3>Products</h3><p>Could not load the catalogue. The engine may be waking up.</p></div>';
    }
  }

  async function pricing() {
    const grid = $("#price-grid");
    try {
      const d = await get("/v1/pricing");
      grid.innerHTML = d.plans.map((p) => `
        <div class="price ${p.popular ? "pop" : ""}">
          <div class="nm">${p.name}${p.popular ? ' <span class="mono" style="color:var(--lemon)">popular</span>' : ""}</div>
          <div class="am">${p.price_ngn === 0 ? "Free" : naira(p.price_ngn)}<span>${p.price_ngn ? " / month" : " forever"}</span></div>
          <div style="color:var(--tx-3);font-size:12px">${p.tagline || ""}</div>
          <ul>${(p.features || []).slice(0, 5).map((f) => `<li>${f}</li>`).join("")}</ul>
          <a class="btn ${p.popular ? "btn-primary" : ""}" href="/console#signup">${p.price_ngn ? "Start on " + p.name : "Start free"}</a>
        </div>`).join("");
    } catch (e) {
      grid.innerHTML = '<div class="price"><div class="nm">Pricing</div><p style="color:var(--tx-3)">Free, then naira plans. See the console.</p></div>';
    }
  }

  async function capacity() {
    try {
      const c = await get("/v1/capacity");
      $("#cap-accounts").textContent = c.accounts ?? "—";
      $("#cap-products").textContent = c.products ?? 8;
      $("#cap-files").textContent = c.files ?? "—";
      if (c.storage_capacity_gb) {
        $("#cap-status").textContent = "All systems operational";
      }
    } catch (e) { /* keep the static values */ }

    // measure warm latency: take the best of three, and say so honestly
    const times = [];
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      try { await fetch(API + "/v1/models", { cache: "no-store" }); times.push(performance.now() - t0); } catch (e) { }
    }
    if (times.length) {
      const best = Math.min(...times);
      $("#cap-latency").textContent = Math.round(best) + "ms";
      $("#cap-latency").title = "Best of three requests to /v1/models";
    }
  }

  // code tabs
  document.querySelectorAll(".code-tabs button").forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll(".code-tabs button").forEach((x) => x.classList.toggle("on", x === b));
      document.querySelectorAll("pre[data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== b.dataset.tab; });
    };
  });

  products(); pricing(); capacity();
})();
