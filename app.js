const API = "https://stew-cloud-engine.onrender.com";

/* ───────── nav shadow + reveal + count-up ───────── */
const nav = document.getElementById("nav");
addEventListener("scroll", () => nav.classList.toggle("s", scrollY > 24), { passive: true });

const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
}), { threshold: 0.12 });
const observe = () => document.querySelectorAll(".rv:not(.in)").forEach((el) => io.observe(el));

document.querySelectorAll("[data-n]").forEach((el) => {
  const to = +el.dataset.n; let n = 0;
  const t = setInterval(() => { n++; el.textContent = n; if (n >= to) clearInterval(t); }, 1400 / to);
});

/* ───────── services grid ───────── */
const ICONS = {
  storage: '<path d="M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z"/><path d="M4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  compute: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 9h6v6H9zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  memory: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  ai: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  vector: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="9" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M8 7l8 1M7 8l2 8M11 18h6M17 10l1 6"/>',
  jobs: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  network: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>',
};
const SERVICES = [
  ["storage", "Stew Storage", "S3-style object storage with signed links and zero egress fees.", "POST /v1/storage/files"],
  ["database", "Stew Database", "A private SQL database per account. Create tables and query instantly.", "POST /v1/database/query"],
  ["compute", "Stew Compute", "Run Python, JavaScript or Bash in a locked-down sandbox.", "POST /v1/compute/run"],
  ["memory", "Stew Memory", "Fast key-value with TTL for sessions, caches and agent state.", "PUT /v1/memory/{key}"],
  ["ai", "Stew AI", "OpenAI-compatible chat, speech to text and embeddings with smart fallback.", "POST /v1/chat/completions"],
  ["vector", "Stew Vector", "Store text and search by meaning. Built for RAG and agent recall.", "POST /v1/vector/query"],
  ["jobs", "Stew Jobs", "Durable background jobs with delays, retries, webhooks and email.", "POST /v1/jobs"],
  ["network", "Stew Network", "Safe URL fetch, DNS lookup and instant webhook test inboxes.", "POST /v1/network/fetch"],
];
document.getElementById("grid").innerHTML = SERVICES.map(([k, t, d, c]) => `
  <div class="card rv"><div class="ico"><svg viewBox="0 0 24 24">${ICONS[k]}</svg></div>
  <h3>${t}</h3><p>${d}</p><code>${c}</code></div>`).join("");
document.querySelectorAll(".card").forEach((c) => c.addEventListener("pointermove", (e) => {
  const r = c.getBoundingClientRect();
  c.style.setProperty("--mx", e.clientX - r.left + "px"); c.style.setProperty("--my", e.clientY - r.top + "px");
  c.style.transform = `translateY(-6px) rotateX(${((e.clientY - r.top) / r.height - .5) * -5}deg) rotateY(${((e.clientX - r.left) / r.width - .5) * 5}deg)`;
}));
document.querySelectorAll(".card").forEach((c) => c.addEventListener("pointerleave", () => (c.style.transform = "")));

/* ───────── pricing from the live engine, with a built-in fallback ───────── */
const FALLBACK = { plans: [
  { id: "free", name: "Free", price_ngn: 0, price_usd: 0, tagline: "Build and learn. No card, no timer.", features: ["All 8 services", "1,000 calls a day", "500 MB storage", "100K AI tokens a month"] },
  { id: "builder", name: "Builder", price_ngn: 4900, price_usd: 3.5, popular: true, tagline: "For solo developers shipping real apps.", features: ["25,000 calls a day", "10 GB storage, zero egress", "2M AI tokens a month", "Priority routing", "Email support"] },
  { id: "startup", name: "Startup", price_ngn: 19900, price_usd: 14, tagline: "For teams with customers and uptime to protect.", features: ["250,000 calls a day", "100 GB storage", "20M AI tokens a month", "Scoped keys per service", "WhatsApp support"] },
  { id: "scale", name: "Scale", price_ngn: 79000, price_usd: 55, tagline: "High volume, dedicated attention.", features: ["2.5M calls a day", "1 TB storage", "200M AI tokens a month", "Custom limits and SLA", "Dedicated support line"] },
], payg: { ai_1k_tokens: 0.45, storage_gb_month: 150, db_100k_rows: 90, vectors_10k: 60, jobs_1k: 25, calls_10k: 40 } };
let PRICING = FALLBACK, yearly = false;
const naira = (n) => "₦" + n.toLocaleString("en-NG");
function drawPricing() {
  document.getElementById("price").innerHTML = PRICING.plans.map((p) => {
    const amt = p.price_ngn === 0 ? 0 : yearly ? Math.round(p.price_ngn * 10 / 12) : p.price_ngn;
    return `<div class="plan rv ${p.popular ? "pop" : ""}">${p.popular ? '<div class="tag">MOST POPULAR</div>' : ""}
      <h3>${p.name}</h3><div class="t">${p.tagline}</div>
      <div class="amt">${naira(amt)}<small> / month</small></div>
      <div class="usd">${p.price_ngn === 0 ? "free forever" : "about $" + (yearly ? (p.price_usd * 10 / 12).toFixed(1) : p.price_usd) + " · billed " + (yearly ? "yearly" : "monthly")}</div>
      <ul>${p.features.map((f) => `<li>${f}</li>`).join("")}</ul>
      <a class="btn ${p.popular ? "p" : ""}" href="#" data-signup data-plan="${p.id}">${p.price_ngn === 0 ? "Start free" : "Choose " + p.name}</a></div>`;
  }).join("");
  const L = { ai_1k_tokens: "AI per 1K tokens", storage_gb_month: "Storage per GB/month", db_100k_rows: "Database per 100K rows", vectors_10k: "Vectors per 10K", jobs_1k: "Jobs per 1K", calls_10k: "Calls per 10K" };
  document.getElementById("payg").innerHTML = "<b style='color:#c4d0dc'>Pay as you go after your allowance:</b>" +
    Object.entries(PRICING.payg).map(([k, v]) => `<span>${L[k]} · ${naira(v)}</span>`).join("");
  wireSignup(); observe();
}
document.querySelectorAll(".toggle button").forEach((b) => b.onclick = () => {
  document.querySelectorAll(".toggle button").forEach((x) => x.classList.remove("on")); b.classList.add("on");
  yearly = b.dataset.bill === "y"; drawPricing();
});
drawPricing();
fetch(API + "/v1/pricing").then((r) => r.json()).then((d) => { if (d.plans) { PRICING = d; drawPricing(); } }).catch(() => {});

/* ───────── live latency badge ───────── */
async function ping() {
  const t = performance.now();
  try { await fetch(API + "/health", { cache: "no-store" }); document.getElementById("ping").textContent = Math.round(performance.now() - t) + "ms"; }
  catch { document.getElementById("ping").textContent = "—"; }
}
ping(); setTimeout(ping, 2500);

/* ───────── playground ───────── */
const SNIP = {
  status: { label: "Status", method: "GET", path: "/v1/status", auth: false, body: null, show: `<span class="c"># live health of every provider behind Stew</span>\ncurl <span class="s">${API}/v1/status</span>` },
  models: { label: "AI models", method: "GET", path: "/v1/models", auth: false, body: null, show: `<span class="c"># OpenAI-compatible model list</span>\ncurl <span class="s">${API}/v1/models</span>` },
  chat: { label: "AI chat", method: "POST", path: "/v1/chat/completions", auth: true, body: { model: "stew-fast", messages: [{ role: "user", content: "In one line, why use one API for the whole cloud?" }], max_tokens: 80 },
    show: `curl <span class="s">${API}/v1/chat/completions</span> \\\n  -H <span class="s">"Authorization: Bearer $STEW_KEY"</span> \\\n  -d <span class="s">'{"model":"stew-fast","messages":[{"role":"user","content":"..."}]}'</span>` },
  db: { label: "Database", method: "POST", path: "/v1/database/query", auth: true, body: { sql: "SELECT 'hello from your private database' AS msg, datetime('now') AS at" },
    show: `curl <span class="s">${API}/v1/database/query</span> \\\n  -H <span class="s">"Authorization: Bearer $STEW_KEY"</span> \\\n  -d <span class="s">'{"sql":"SELECT ..."}'</span>` },
  run: { label: "Compute", method: "POST", path: "/v1/compute/run", auth: true, body: { language: "python", code: "print(sum(i*i for i in range(1000)))" },
    show: `curl <span class="s">${API}/v1/compute/run</span> \\\n  -H <span class="s">"Authorization: Bearer $STEW_KEY"</span> \\\n  -d <span class="s">'{"language":"python","code":"print(2**64)"}'</span>` },
  dns: { label: "Network", method: "GET", path: "/v1/network/dns?name=paystack.com", auth: true, body: null,
    show: `curl <span class="s">"${API}/v1/network/dns?name=paystack.com"</span> \\\n  -H <span class="s">"Authorization: Bearer $STEW_KEY"</span>` },
};
let cur = "status";
const tabs = document.getElementById("tabs");
tabs.innerHTML = Object.entries(SNIP).map(([k, v]) => `<div class="tab ${k === cur ? "on" : ""}" data-k="${k}">${v.label}</div>`).join("");
const code = document.getElementById("code"), out = document.getElementById("out"), msEl = document.getElementById("ms");
const show = () => { code.innerHTML = SNIP[cur].show; };
show();
tabs.onclick = (e) => { const k = e.target.dataset.k; if (!k) return; cur = k;
  tabs.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.k === k)); show(); };
document.getElementById("runbtn").onclick = async () => {
  const s = SNIP[cur], key = document.getElementById("keyin").value.trim();
  if (s.auth && !key) { out.textContent = "This call needs a key. Click \"Get your API key\" (free, instant), paste it in the box below, then run again."; msEl.textContent = ""; return; }
  out.textContent = "…"; const t = performance.now();
  try {
    const r = await fetch(API + s.path, { method: s.method, headers: { "Content-Type": "application/json", ...(key ? { Authorization: "Bearer " + key } : {}) }, body: s.body ? JSON.stringify(s.body) : undefined });
    const j = await r.json().catch(() => ({}));
    out.textContent = JSON.stringify(j, null, 2).slice(0, 2400);
    msEl.textContent = `${r.status} · ${Math.round(performance.now() - t)} ms round trip` + (r.headers.get("x-stew-ms") ? ` · ${r.headers.get("x-stew-ms")} ms server` : "");
  } catch (e) { out.textContent = "Network error: " + e.message; }
};

/* ───────── signup modal ───────── */
const modal = document.getElementById("modal");
function wireSignup() {
  document.querySelectorAll("[data-signup]").forEach((a) => a.onclick = (e) => { e.preventDefault(); modal.classList.add("on"); document.getElementById("email").focus(); });
}
wireSignup();
document.getElementById("close").onclick = () => modal.classList.remove("on");
modal.onclick = (e) => { if (e.target === modal) modal.classList.remove("on"); };
document.getElementById("go").onclick = async () => {
  const email = document.getElementById("email").value.trim(), err = document.getElementById("err");
  err.textContent = ""; if (!/^\S+@\S+\.\S+$/.test(email)) { err.textContent = "Enter a valid email address."; return; }
  const b = document.getElementById("go"); b.textContent = "Creating…"; b.disabled = true;
  try {
    const r = await fetch(API + "/v1/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, name: document.getElementById("name").value.trim() }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.detail || j.error || "Could not create the account");
    document.getElementById("key").textContent = j.api_key;
    document.getElementById("form").style.display = "none"; document.getElementById("done").style.display = "block";
    document.getElementById("keyin").value = j.api_key;
  } catch (e) { err.textContent = e.message; b.textContent = "Create my key"; b.disabled = false; }
};
document.getElementById("copy").onclick = (e) => { navigator.clipboard.writeText(document.getElementById("key").textContent); e.target.textContent = "Copied ✓"; };

/* ───────── 3D hero (Three.js) ───────── */
(async () => {
  const canvas = document.getElementById("gl");
  const lowPower = matchMedia("(prefers-reduced-motion: reduce)").matches || (navigator.hardwareConcurrency || 4) <= 2;
  try {
    const THREE = await import("three");
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1 : 1.75));
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070b10, 0.045);
    const cam = new THREE.PerspectiveCamera(55, 1, 0.1, 100); cam.position.set(0, 0, 15);

    scene.add(new THREE.AmbientLight(0x88aaff, 0.35));
    const key = new THREE.PointLight(0x2be38b, 60, 40); key.position.set(6, 5, 8); scene.add(key);
    const warm = new THREE.PointLight(0xffb454, 40, 40); warm.position.set(-8, -4, 6); scene.add(warm);

    const group = new THREE.Group(); scene.add(group);
    const COUNT = lowPower ? 26 : 56, nodes = [];
    const geos = [new THREE.IcosahedronGeometry(0.42, 0), new THREE.BoxGeometry(.6, .6, .6), new THREE.OctahedronGeometry(.5)];
    for (let i = 0; i < COUNT; i++) {
      const m = new THREE.Mesh(geos[i % 3], new THREE.MeshPhysicalMaterial({
        color: i % 7 === 0 ? 0xffb454 : 0x2be38b, metalness: .1, roughness: .12, transmission: .85, thickness: .8,
        transparent: true, opacity: .92, emissive: i % 7 === 0 ? 0x6a3a00 : 0x064d2c, emissiveIntensity: .7, clearcoat: 1,
      }));
      const r = 5 + Math.random() * 6, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      m.position.set(r * Math.sin(ph) * Math.cos(th) * 1.5, r * Math.sin(ph) * Math.sin(th) * .8, r * Math.cos(ph) - 2);
      m.userData = { rx: (Math.random() - .5) * .01, ry: (Math.random() - .5) * .014, ph: Math.random() * 6.28, s: .6 + Math.random() * 1.1 };
      m.scale.setScalar(m.userData.s); group.add(m); nodes.push(m);
    }
    // lattice lines between near neighbours
    const pts = [];
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++)
      if (nodes[i].position.distanceTo(nodes[j].position) < 4.6) pts.push(nodes[i].position, nodes[j].position);
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x2be38b, transparent: true, opacity: .16 }));
    group.add(lines);
    // data packets travelling along edges
    const packets = [], pg = new THREE.SphereGeometry(.07, 8, 8), pm = new THREE.MeshBasicMaterial({ color: 0xbffbe0 });
    for (let i = 0; i < (lowPower ? 14 : 38); i++) {
      const k = Math.floor(Math.random() * (pts.length / 2)) * 2;
      if (!pts[k]) continue;
      const p = new THREE.Mesh(pg, pm); group.add(p);
      packets.push({ p, a: pts[k], b: pts[k + 1], t: Math.random(), v: .004 + Math.random() * .008 });
    }
    // starfield dust
    const sp = new Float32Array(900); for (let i = 0; i < sp.length; i++) sp[i] = (Math.random() - .5) * 60;
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: .05, color: 0x9ff7cf, transparent: true, opacity: .55 })));

    let mx = 0, my = 0, tx = 0, ty = 0, visible = true;
    addEventListener("pointermove", (e) => { mx = (e.clientX / innerWidth - .5); my = (e.clientY / innerHeight - .5); }, { passive: true });
    new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas.parentElement);
    const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.position.x = w < 700 ? 0 : 3.2; cam.updateProjectionMatrix(); };
    resize(); addEventListener("resize", resize);

    const clock = new THREE.Clock();
    (function loop() {
      requestAnimationFrame(loop);
      if (!visible || document.hidden) return;
      const t = clock.getElapsedTime();
      tx += (mx - tx) * .04; ty += (my - ty) * .04;
      group.rotation.y = t * .06 + tx * .7; group.rotation.x = ty * .35 + Math.sin(t * .2) * .05;
      nodes.forEach((n) => { n.rotation.x += n.userData.rx; n.rotation.y += n.userData.ry; n.position.y += Math.sin(t + n.userData.ph) * .0016; });
      packets.forEach((k) => { k.t += k.v; if (k.t > 1) k.t = 0; k.p.position.lerpVectors(k.a, k.b, k.t); });
      key.position.x = 6 + Math.sin(t * .5) * 3;
      renderer.render(scene, cam);
    })();
  } catch (err) {
    // No WebGL: fall back to the generated artwork so the hero is never empty
    canvas.style.cssText = "background:url(assets/hero.jpg) center/cover;opacity:.55";
  }
})();

observe();
