const API = "/api";

/* ── nav shadow ───────────────────────────────────────────── */
const hdr = document.getElementById("hdr");
addEventListener("scroll", () => hdr.classList.toggle("s", scrollY > 18), { passive: true });

/* ── reveal on scroll ─────────────────────────────────────── */
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
}), { threshold: 0.14 });
const observe = () => document.querySelectorAll(".rv:not(.in)").forEach((el) => io.observe(el));

/* ── product catalogue ────────────────────────────────────── */
const ICON = {
  storage: '<path d="M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z"/><path d="M4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  memory: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  vector: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="9" cy="18" r="2.5"/><path d="M8 7l8 1M7 8l2 8M11 18h6"/>',
  jobs: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  ai: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  compute: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 9h6v6H9zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  network: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>',
};

const FALLBACK_PRODUCTS = [
  { id: "storage", name: "Stew Storage", tagline: "Files that never bill you for leaving.", features: ["Signed links", "Direct uploads", "Zero egress"], colour: "blue" },
  { id: "database", name: "Stew Database", tagline: "A real SQL database per account, live in one call.", features: ["SQL over HTTPS", "Isolated per account"], colour: "violet" },
  { id: "memory", name: "Stew Memory", tagline: "Session state and agent memory with a TTL.", features: ["TTL per key", "JSON values"], colour: "amber" },
  { id: "vector", name: "Stew Vector", tagline: "Semantic recall without a vector vendor.", features: ["Cosine search", "Metadata"], colour: "cyan" },
  { id: "jobs", name: "Stew Jobs", tagline: "Queues, delays and retries that survive restarts.", features: ["Delayed jobs", "Retries"], colour: "rose" },
  { id: "ai", name: "Stew AI", tagline: "One OpenAI-compatible endpoint, several minds.", features: ["Streaming", "Speech to text", "Embeddings"], colour: "emerald" },
  { id: "compute", name: "Stew Compute", tagline: "Run code in a box with hard walls.", features: ["Python, JS, Bash", "Kernel limits"], colour: "orange" },
  { id: "network", name: "Stew Network", tagline: "Fetch safely, test webhooks instantly.", features: ["SSRF-safe fetch", "DNS"], colour: "slate" },
];

function drawProducts(list) {
  document.getElementById("grid").innerHTML = list.map((p) => `
    <article class="card rv ${p.colour || ""}">
      <div class="ico"><svg viewBox="0 0 24 24">${ICON[p.id] || ICON.ai}</svg></div>
      <h3>${p.name}</h3>
      <p>${p.tagline || ""}</p>
      <ul>${(p.features || []).slice(0, 3).map((f) => `<li>${f}</li>`).join("")}</ul>
    </article>`).join("");
  document.querySelectorAll(".card").forEach((c) => {
    c.addEventListener("pointermove", (e) => {
      const r = c.getBoundingClientRect();
      c.style.setProperty("--mx", (e.clientX - r.left) + "px");
      c.style.setProperty("--my", (e.clientY - r.top) + "px");
    });
  });
  observe();
}
drawProducts(FALLBACK_PRODUCTS);
fetch(API + "/v1/products").then((r) => r.json())
  .then((d) => { if (d.products && d.products.length) drawProducts(d.products); })
  .catch(() => {});

/* ── live status pill ─────────────────────────────────────── */
(async () => {
  const dot = document.getElementById("statusDot"), txt = document.getElementById("statusText");
  try {
    const r = await fetch(API + "/v1/status", { cache: "no-store" });
    const d = await r.json();
    const ok = (d.services || []).filter((s) => s.ok).length;
    const total = (d.services || []).length || 1;
    txt.textContent = ok === total ? "All systems normal" : `${ok} of ${total} services healthy`;
    dot.classList.toggle("off", ok !== total);
  } catch {
    txt.textContent = "Status unavailable"; dot.classList.add("off");
  }
})();

/* ── pricing ──────────────────────────────────────────────── */
const FALLBACK_PRICING = {
  plans: [
    { id: "free", name: "Free", price_ngn: 0, price_usd: 0, tagline: "Build and learn. No card, no timer.", features: ["Every product", "250 MB storage", "100K AI tokens", "2 keys"] },
    { id: "builder", name: "Builder", price_ngn: 4900, price_usd: 3.5, popular: true, tagline: "For solo developers shipping real apps.", features: ["2 GB storage", "2M AI tokens", "Scoped keys", "Email support"] },
    { id: "startup", name: "Startup", price_ngn: 19900, price_usd: 14, tagline: "For teams with customers and uptime.", features: ["10 GB storage", "20M AI tokens", "Usage webhooks", "WhatsApp support"] },
    { id: "scale", name: "Scale", price_ngn: 79000, price_usd: 55, tagline: "High volume, dedicated attention.", features: ["50 GB storage", "200M AI tokens", "Custom limits", "SLA"] },
  ],
};
let PRICING = FALLBACK_PRICING, yearly = false;
const naira = (n) => "₦" + Number(n).toLocaleString("en-NG");

function drawPricing() {
  document.getElementById("plans").innerHTML = PRICING.plans.map((p) => {
    const amt = p.price_ngn === 0 ? 0 : yearly ? Math.round(p.price_ngn * 10 / 12) : p.price_ngn;
    return `<div class="plan rv ${p.popular ? "pop" : ""}">
      ${p.popular ? '<div class="tag">MOST POPULAR</div>' : ""}
      <h3>${p.name}</h3>
      <div class="tl2">${p.tagline}</div>
      <div class="amt">${naira(amt)}<small> /month</small></div>
      <div class="usd">${p.price_ngn === 0 ? "free forever" : "about $" + (yearly ? (p.price_usd * 10 / 12).toFixed(1) : p.price_usd) + " · billed " + (yearly ? "yearly" : "monthly")}</div>
      <ul>${p.features.map((f) => `<li>${f}</li>`).join("")}</ul>
      <a class="btn ${p.popular ? "p" : ""}" href="/console?mode=signup&plan=${p.id}">${p.price_ngn === 0 ? "Start free" : "Choose " + p.name}</a>
    </div>`;
  }).join("");
  observe();
}
document.getElementById("bill").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  document.querySelectorAll("#bill button").forEach((x) => x.classList.toggle("on", x === b));
  yearly = b.dataset.bill === "y"; drawPricing();
});
drawPricing();
fetch(API + "/v1/pricing").then((r) => r.json()).then((d) => { if (d.plans) { PRICING = d; drawPricing(); } }).catch(() => {});

/* ── code samples ─────────────────────────────────────────── */
const BASE = location.origin + "/api";
const SNIP = {
  chat: `<span class="c"># any OpenAI-compatible client, one Stew key</span>
curl ${BASE}/v1/chat/completions \\
  -H <span class="s">"Authorization: Bearer $STEW_KEY"</span> \\
  -H <span class="s">"Content-Type: application/json"</span> \\
  -d <span class="s">'{"model":"stew-auto","messages":[{"role":"user","content":"Summarise this contract"}]}'</span>`,
  file: `<span class="c"># upload, then get a signed link that expires</span>
curl -X POST ${BASE}/v1/storage/files \\
  -H <span class="s">"Authorization: Bearer $STEW_KEY"</span> \\
  -F <span class="s">"file=@invoice.pdf"</span>

curl ${BASE}/v1/storage/files/file_9f2/url?expires=900 \\
  -H <span class="s">"Authorization: Bearer $STEW_KEY"</span>`,
  db: `<span class="c"># your own SQL space, namespaced per account</span>
curl -X POST ${BASE}/v1/database/query \\
  -H <span class="s">"Authorization: Bearer $STEW_KEY"</span> \\
  -d <span class="s">'{"sql":"SELECT id,name FROM customers WHERE city=?","args":["Lagos"]}'</span>`,
  job: `<span class="c"># queue work now, deliver later, retry on failure</span>
curl -X POST ${BASE}/v1/jobs \\
  -H <span class="s">"Authorization: Bearer $STEW_KEY"</span> \\
  -d <span class="s">'{"kind":"webhook","payload":{"url":"https://acme.ng/hook","body":{"ok":true}},"delay":3600}'</span>`,
  mcp: `<span class="c"># every product as an agent tool</span>
claude mcp add --transport http stew-cloud ${BASE}/mcp \\
  --header <span class="s">"Authorization: Bearer $STEW_KEY"</span>

<span class="c"># then, inside the agent</span>
<span class="k">stew_db_query</span>(sql=<span class="s">"SELECT count(*) FROM orders"</span>)
<span class="k">stew_ai_chat</span>(prompt=<span class="s">"Draft the refund policy"</span>)`,
};
const codeEl = document.getElementById("code");
const showCode = (k) => { codeEl.innerHTML = SNIP[k]; };
showCode("chat");
document.getElementById("tabs").addEventListener("click", (e) => {
  const t = e.target.closest(".tab"); if (!t) return;
  document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("on", x === t));
  showCode(t.dataset.k);
});

observe();
