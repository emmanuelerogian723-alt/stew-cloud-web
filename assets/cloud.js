/* Stew Cloud — shared client: auth, API calls, formatting, UI helpers.
   One key, every product. All state lives in localStorage under "stew_cloud". */
const API = (location.hostname === 'localhost' || location.protocol === 'file:')
  ? 'https://stew-cloud-engine.onrender.com'
  : 'https://stew-cloud-engine.onrender.com';

const store = {
  get token() { return localStorage.getItem('stew_token') || ''; },
  set token(v) { v ? localStorage.setItem('stew_token', v) : localStorage.removeItem('stew_token'); },
  get account() { try { return JSON.parse(localStorage.getItem('stew_account') || 'null'); } catch { return null; } },
  set account(v) { v ? localStorage.setItem('stew_account', JSON.stringify(v)) : localStorage.removeItem('stew_account'); },
  clear() { this.token = ''; this.account = null; }
};

async function api(path, { method = 'GET', body, form, key, raw = false } = {}) {
  const headers = {};
  const auth = key || store.token;
  if (auth) headers['Authorization'] = `Bearer ${auth}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(API + path, { method, headers, body: payload });
  if (raw) return r;
  let data = null;
  const text = await r.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = { detail: text }; }
  if (!r.ok) {
    const msg = (data && (data.detail || data.message)) || `Request failed (${r.status})`;
    const err = new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    err.status = r.status; err.data = data; throw err;
  }
  return data;
}

/* ── formatting ─────────────────────────────────────────────────────────── */
const fmt = {
  bytes(b) {
    b = Number(b || 0);
    if (b < 1000) return `${b} B`;
    if (b < 1e6) return `${(b / 1e3).toFixed(1)} KB`;
    if (b < 1e9) return `${(b / 1e6).toFixed(1)} MB`;
    return `${(b / 1e9).toFixed(2)} GB`;
  },
  mb(m) { m = Number(m || 0); return m >= 1000 ? `${(m / 1000).toFixed(m % 1000 ? 1 : 0)} GB` : `${m} MB`; },
  n(v) { return Number(v || 0).toLocaleString('en-NG'); },
  money(ngn) { return `₦${Number(ngn || 0).toLocaleString('en-NG')}`; },
  when(ts) {
    if (!ts) return '—';
    const d = new Date(Number(ts) * 1000);
    return d.toLocaleString('en-NG', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  },
  ago(ts) {
    if (!ts) return '—';
    const s = Math.max(1, Math.floor(Date.now() / 1000 - Number(ts)));
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
  }
};

/* ── ui helpers ─────────────────────────────────────────────────────────── */
function toast(msg, kind = '') {
  let box = document.querySelector('.toast');
  if (!box) { box = document.createElement('div'); box.className = 'toast'; document.body.appendChild(box); }
  const el = document.createElement('div');
  el.className = kind; el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; setTimeout(() => el.remove(), 250); }, 3800);
}

function meter(used, limit, unit = '') {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const cls = pct >= 90 ? 'crit' : pct >= 70 ? 'warn' : '';
  return `<div class="meter ${cls}"><i style="width:${pct.toFixed(1)}%"></i></div>
    <div class="meter-row"><span>${fmt.n(used)}${unit ? ' ' + unit : ''} used</span><span>${fmt.n(limit)}${unit ? ' ' + unit : ''} limit · ${pct.toFixed(0)}%</span></div>`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ── auth ───────────────────────────────────────────────────────────────── */
async function signup({ email, password, name, marketing = true }) {
  const out = await api('/v1/auth/signup', { method: 'POST', body: { email, password, name, marketing } });
  store.token = out.token;
  store.account = { id: out.account_id, email: out.email, name, plan: out.plan || 'free' };
  if (out.api_key) sessionStorage.setItem('stew_new_key', out.api_key);
  return out;
}
async function login({ email, password }) {
  const out = await api('/v1/auth/login', { method: 'POST', body: { email, password } });
  store.token = out.token; store.account = out.account;
  return out;
}
async function logout() {
  try { await api('/v1/auth/logout', { method: 'POST' }); } catch {}
  store.clear(); location.href = '/login';
}
async function session() {
  if (!store.token) return null;
  try {
    const s = await api('/v1/auth/session');
    store.account = s.account || store.account;
    return s;
  } catch (e) {
    if (e.status === 401 || e.status === 403) { store.clear(); return null; }
    throw e;
  }
}
function requireAuth() {
  if (!store.token) { location.href = '/login?next=' + encodeURIComponent(location.pathname + location.hash); return false; }
  return true;
}

/* ── small page polish ──────────────────────────────────────────────────── */
function revealOnScroll() {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
}
document.addEventListener('DOMContentLoaded', revealOnScroll);

window.StewCloud = { API, api, store, fmt, toast, meter, esc, signup, login, logout, session, requireAuth };
