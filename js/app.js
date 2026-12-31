/* BB Cash — personal cashflow, month by month.
   Data is one JSON document stored by api.php, with an offline copy in localStorage. */
'use strict';

/* ======================================================================
   Helpers
   ====================================================================== */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const pad = n => String(n).padStart(2, '0');
const sum = (arr, fn = x => x) => round2(arr.reduce((s, x) => s + fn(x), 0));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const ymNow = () => todayISO().slice(0, 7);
const ymOf = iso => iso.slice(0, 7);
const ymAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const daysIn = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const ymLabel = ym => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
const ymShort = ym => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1].slice(0, 3)} ${String(y).slice(2)}`; };
const isoToDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const dayDiff = (a, b) => Math.round((isoToDate(a) - isoToDate(b)) / 86400000);
const dateShort = iso => isoToDate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

function dayHeading(iso) {
  const diff = dayDiff(todayISO(), iso);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return isoToDate(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
}

function fmtNumber(n) {
  const d = S.data?.settings.decimals ?? 2;
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(Math.abs(n));
}

/** "1,250.00 MT". sign: show + for positive values too. */
function money(n, sign = false) {
  const v = round2(n);
  const pre = v < 0 ? '−' : (sign && v > 0 ? '+' : '');
  return `${pre}${fmtNumber(v)} ${S.data?.settings.currency || 'MT'}`;
}

function moneyBig(n) {
  const v = round2(n);
  const [int, dec] = fmtNumber(v).split('.');
  return `${v < 0 ? '−' : ''}${int}${dec ? `<span class="dec">.${dec}</span>` : ''}<span class="cur">${esc(S.data.settings.currency)}</span>`;
}

/** "2,000" — decimals only when there are any, for tags and toasts. */
const fmtShort = n => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n);

const compact = n => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

/** Accepts "1500", "1 500,50", "1,500.50", "1.500,50". */
function parseAmount(raw) {
  let s = String(raw).replace(/[\s ]/g, '').replace(/[^\d.,-]/g, '');
  if (s.includes(',') && s.includes('.')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    s = /,\d{1,2}$/.test(s) ? s.replace(/,(?=.*,)/g, '').replace(',', '.') : s.replace(/,/g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? round2(Math.abs(n)) : NaN;
}

const P = {
  calendar: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  chart: '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  skip: '<path d="m5 4 10 8-10 8V4zM19 5v14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  next: '<path d="M4 12h13M13 6l6 6-6 6"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  calc: '<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h4"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
  note: '<path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/>',
  plusminus: '<path d="M12 3v10M7 8h10M7 19h10"/>',
};

const ic = (name, size = 20) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`;

/* ======================================================================
   State & data model
   ====================================================================== */

const S = {
  data: null,
  rev: 0,
  view: 'month',
  month: ymNow(),
  filter: 'all',
  search: '',
  dirty: false,
  saving: false,
  syncing: false,
  offline: false,
  push: 'unknown', // reminders on this device: unknown | on | off | denied | unsupported
  seq: 0,
  undo: null,
  charts: [],
  sel: null,     // Set of entry ids picked on the Month screen to add up; null = not selecting
  selKey: '',
  ahead: false,  // "Pay ahead" list open on the Month screen
  calc: '',      // calculator expression, kept between openings
  calcPrev: '',  // the expression just solved with "="
};

const CACHE_KEY = 'bbcash.cache';

function defaultData() {
  const c = (id, name, icon, color, type) => ({ id, name, icon, color, type, budget: 0 });
  return {
    version: 1,
    projects: [],
    settings: { currency: 'MT', decimals: 2, startBalance: 0, theme: 'auto', iconStyle: 'initials', remindHour: 8, remindDayBefore: false },
    categories: [
      c('salary', 'Salary', '💼', '#10b981', 'income'),
      c('business', 'Business', '🏪', '#0ea5e9', 'income'),
      c('freelance', 'Freelance', '🧑‍💻', '#8b5cf6', 'income'),
      c('other-in', 'Other income', '💰', '#22c55e', 'income'),
      c('housing', 'Housing & Rent', '🏠', '#f97316', 'expense'),
      c('food', 'Food & Groceries', '🛒', '#ef4444', 'expense'),
      c('transport', 'Transport & Fuel', '🚗', '#3b82f6', 'expense'),
      c('utilities', 'Electricity & Water', '💡', '#eab308', 'expense'),
      c('phone', 'Phone & Internet', '📱', '#06b6d4', 'expense'),
      c('health', 'Health', '🩺', '#ec4899', 'expense'),
      c('education', 'Education', '🎓', '#6366f1', 'expense'),
      c('family', 'Family & Support', '👨‍👩‍👧', '#a855f7', 'expense'),
      c('leisure', 'Eating out & Fun', '🍽️', '#f43f5e', 'expense'),
      c('shopping', 'Shopping', '🛍️', '#d946ef', 'expense'),
      c('savings', 'Savings & Goals', '🏦', '#14b8a6', 'expense'),
      c('debt', 'Debt payments', '💳', '#78716c', 'expense'),
      c('other-out', 'Other', '📦', '#64748b', 'expense'),
    ],
    recurring: [],
    transactions: [],
    goals: [],
    debts: [],
    notes: [],
  };
}

/** Fill in anything missing so older/imported files always work. */
function normalize(d) {
  const base = defaultData();
  d = d && typeof d === 'object' ? d : {};
  return {
    version: 1,
    settings: { ...base.settings, ...(d.settings || {}) },
    categories: Array.isArray(d.categories) ? d.categories : base.categories,
    recurring: (Array.isArray(d.recurring) ? d.recurring : []).map(r => ({ skips: [], end: null, overrides: {}, days: {}, ...r })),
    transactions: Array.isArray(d.transactions) ? d.transactions : [],
    goals: Array.isArray(d.goals) ? d.goals : [],
    debts: Array.isArray(d.debts) ? d.debts : [],
    projects: Array.isArray(d.projects) ? d.projects : [],
    notes: (Array.isArray(d.notes) ? d.notes : []).map(n => ({ text: '', amount: 0, log: [], remind: null, done: false, ...n })),
  };
}

// Settings → Category icons: 'initials' (default), 'emoji', or 'none' (plain text, just a colour stripe).
const useEmoji = () => S.data?.settings.iconStyle === 'emoji';
const plainCats = () => S.data?.settings.iconStyle === 'none';
/** Up to two initials from the name's words: "Rancho & Groceries" → "RG". */
const initials = name => (String(name).match(/[\p{L}\p{N}]+/gu) || ['?']).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const glyph = c => (useEmoji() && c.icon ? esc(c.icon) : `<b class="ini">${esc(initials(c.name))}</b>`);
/** Decorative emoji (empty states, toasts) — only when emojis are on. */
const deco = (e, after = '') => (useEmoji() ? e + after : '');

const UNCATEGORIZED = { id: '', name: 'Uncategorized', icon: '❔', color: '#94a3b8', type: 'expense', budget: 0 };
const cat = id => S.data.categories.find(c => c.id === id) || UNCATEGORIZED;
const catsOf = type => S.data.categories.filter(c => c.type === type);
/** The catch-all "Other" category of a type: new entries default to it so a category is never required. */
const otherCat = type => {
  const list = catsOf(type);
  return (list.find(c => c.id === (type === 'income' ? 'other-in' : 'other-out')) || list.find(c => /^other/i.test(c.name)))?.id || '';
};
/** Category tile; pass a type to add a small ↓ income / ↑ expense badge in the corner. */
const catIcon = (c, cls = '', type = '') => (plainCats()
  ? `<span class="cat-ic plain" style="--c:${esc(c.color)}"></span>`
  : `<span class="cat-ic ${cls}" style="--c:${esc(c.color)}"${type ? ` data-t="${type}"` : ''}>${glyph(c)}</span>`);
const signed = t => (t.type === 'income' ? t.amount : -t.amount);

/** Paid totals per month: Map<'YYYY-MM', {inc, exp}> */
function totalsByMonth() {
  const map = new Map();
  for (const t of S.data.transactions) {
    if (!t.paid) continue;
    const k = ymOf(t.date);
    const e = map.get(k) || { inc: 0, exp: 0 };
    if (t.type === 'income') e.inc += t.amount; else e.exp += t.amount;
    map.set(k, e);
  }
  return map;
}

/**
 * Money counts in the month it really moved (t.date). A payment made in another month than the one it is for
 * also has t.forYm, so the bill shows as paid there without counting twice.
 */
const billYm = t => t.forYm || ymOf(t.date);
const monthName = ym => MONTHS[Number(ym.slice(5)) - 1];

const recurringActive = (r, ym) => r.start <= ym && (!r.end || r.end >= ym) && !(r.skips || []).includes(ym);
// A fixed payment has a default amount and planned day; single months can change either
// (r.overrides['YYYY-MM'] = amount, r.days['YYYY-MM'] = day).
const hasOverride = (r, ym) => r.overrides?.[ym] != null;
const hasDayChange = (r, ym) => r.days?.[ym] != null;
const monthChanged = (r, ym) => hasOverride(r, ym) || hasDayChange(r, ym);
const amountFor = (r, ym) => (hasOverride(r, ym) ? r.overrides[ym] : r.amount);
const dayFor = (r, ym) => (hasDayChange(r, ym) ? r.days[ym] : r.day);
const plannedDate = (r, ym) => `${ym}-${pad(Math.min(dayFor(r, ym), daysIn(ym)))}`;

/** Fixed payments not yet paid this month (virtual) + unpaid one-off transactions. */
function pendingFor(ym) {
  const linked = new Set(S.data.transactions.filter(t => t.recurringId && billYm(t) === ym).map(t => t.recurringId));
  const items = [];
  for (const r of S.data.recurring) {
    if (recurringActive(r, ym) && !linked.has(r.id)) {
      items.push({ virtual: true, id: 'v-' + r.id, rid: r.id, ym, type: r.type, amount: amountFor(r, ym), custom: monthChanged(r, ym), category: r.category, note: r.name, date: plannedDate(r, ym) });
    }
  }
  for (const t of S.data.transactions) if (!t.paid && ymOf(t.date) === ym) items.push(t);
  return items.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
}

/** Progress = amount already there when created + every linked transaction that is paid. */
const linkedTotal = (key, id) => sum(S.data.transactions.filter(t => t[key] === id && t.paid), t => t.amount);
const debtPaid = d => round2((Number(d.initial) || 0) + linkedTotal('debtId', d.id));
const debtLeft = d => Math.max(0, round2(d.total - debtPaid(d)));
/** A note can hold money (e.g. kept for someone): starting amount + every "got more" − every "gave back". */
const noteLeft = n => round2((Number(n.amount) || 0) + sum(n.log || [], l => l.amount));
const noteHasMoney = n => Number(n.amount) > 0 || (n.log || []).length > 0;
const notesDue = () => S.data.notes.filter(n => !n.done && n.remind && n.remind <= todayISO()).length;

/**
 * Paying in parts: each payment is its own paid entry, and the original entry stays planned with what is left.
 * They share t.partOf (the original entry's id), so every total keeps working without knowing about parts.
 */
function payPart(d, t, amount) {
  t.partOf = t.partOf || t.id;
  const ahead = ymOf(t.date) > ymNow() ? { forYm: ymOf(t.date) } : {};
  d.transactions.push({ ...t, id: uid(), created: Date.now(), amount, date: todayISO(), paid: true, ...ahead });
  t.amount = round2(t.amount - amount);
}
/** The still-unpaid entry a payment was split from, if there is one. */
const partRest = (d, t) => (t.partOf && t.paid ? d.transactions.find(x => x.partOf === t.partOf && !x.paid) : null);
/** {total, paid} over every part, or null for an ordinary entry. */
function partInfo(t) {
  const list = t.partOf ? S.data.transactions.filter(x => x.partOf === t.partOf) : [];
  return list.length > 1 ? { total: sum(list, x => x.amount), paid: sum(list.filter(x => x.paid), x => x.amount) } : null;
}
/** Small icon on entries with notes (t.details; t.note is the description). */
const detailsMark = t => (t.details ? ` <span class="has-notes" role="img" aria-label="Has notes">${ic('note', 13)}</span>` : '');
/** On an entry paid in a different month than the one it is for. */
const forTag = t => (t.forYm && t.forYm !== ymOf(t.date) ? ` <span class="tag">For ${ymShort(t.forYm)}</span>` : '');
function partTag(t) {
  const p = partInfo(t);
  if (!p) return '';
  return ` <span class="tag">${t.paid ? `Part of ${fmtShort(p.total)}` : `${fmtShort(p.paid)} ${t.type === 'income' ? 'received' : 'paid'}`}</span>`;
}

/** A project is a label on chosen expenses (t.projectId), across any number of months. */
const projectOf = id => S.data.projects.find(p => p.id === id);
const openProjects = () => S.data.projects.filter(p => !p.archived);
const projectTag = t => { const p = t.projectId && projectOf(t.projectId); return p ? ` <span class="tag">${esc(p.name)}</span>` : ''; };

function projectTotals(id) {
  const list = S.data.transactions.filter(t => t.projectId === id && t.type === 'expense');
  return { list, spent: sum(list.filter(t => t.paid), t => t.amount), planned: sum(list.filter(t => !t.paid), t => t.amount) };
}

/**
 * One month on its own; what earlier months left over is added separately, see carryIn():
 * income = received + still expected; left = income − spent − still to pay.
 */
function summary(ym) {
  let received = 0, spent = 0;
  for (const t of S.data.transactions) {
    if (!t.paid || ymOf(t.date) !== ym) continue;
    if (t.type === 'income') received += t.amount; else spent += t.amount;
  }
  const pending = pendingFor(ym);
  const pIn = sum(pending.filter(p => p.type === 'income'), p => p.amount);
  const pOut = sum(pending.filter(p => p.type === 'expense'), p => p.amount);
  const income = round2(received + pIn);
  return {
    received: round2(received), spent: round2(spent), pIn: round2(pIn), pOut: round2(pOut), income,
    left: round2(income - spent - pOut), toPayCount: pending.filter(p => p.type === 'expense').length, pending,
  };
}

/* ---------- money carried from month to month ---------- */
// settings.carry = { ym, start }: carrying begins in month ym, which opened with `start`. Earlier months are untouched.

const paidNet = keep => sum(S.data.transactions.filter(t => t.paid && keep(ymOf(t.date))), signed);

/** Money you should have right now, or null when carrying over is off. */
function inHand() {
  const c = S.data.settings.carry;
  return c ? round2(c.start + paidNet(ym => ym >= c.ym)) : null;
}

/** What a month opens with. Future months also count what is still planned from this month on. */
function carryIn(ym) {
  const c = S.data.settings.carry;
  if (!c || ym < c.ym) return null;
  let total = c.start + paidNet(k => k >= c.ym && k < ym);
  for (let m = c.ym > ymNow() ? c.ym : ymNow(); m < ym; m = ymAdd(m, 1)) total += sum(pendingFor(m), signed);
  return round2(total);
}

/** What stays after the payments planned before the next income: { left, name, date }, or null. */
function untilIncome(ym) {
  const now = ymNow();
  if (ym < now) return null;
  let left = ym === now ? inHand() : carryIn(ym);
  if (left == null) return null;
  for (const m of [ym, ymAdd(ym, 1)]) {
    const pending = pendingFor(m);
    const next = pending.find(p => p.type === 'income' && p.date >= todayISO());
    left -= sum(pending.filter(p => p.type === 'expense' && (!next || p.date < next.date)), p => p.amount);
    if (next) return { left: round2(left), name: next.note || cat(next.category).name, date: next.date };
  }
  return null;
}

/* ======================================================================
   Storage & sync
   ====================================================================== */

async function api(action, body) {
  const opts = { method: body ? 'POST' : 'GET', headers: { 'X-BBCash': '1' }, credentials: 'same-origin', cache: 'no-store' };
  if (body) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`api.php?action=${action}`, opts);
  let json = {};
  try { json = await res.json(); } catch (e) { /* non-JSON error page */ }
  if (!res.ok) {
    const err = new Error(json.error || `Server error (${res.status})`);
    err.status = res.status;
    err.body = json;
    throw err;
  }
  return json;
}

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY)); } catch (e) { return null; }
}

function writeCache() {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ rev: S.rev, dirty: S.dirty, data: S.data })); } catch (e) { /* storage full or blocked */ }
}

let saveTimer = null;

function persist() {
  S.dirty = true;
  S.seq++;
  writeCache();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 400);
  updateSync();
}

async function flush() {
  if (!S.dirty || S.saving) return;
  S.saving = true;
  const seq = S.seq;
  updateSync();
  try {
    const res = await api('save', { rev: S.rev, data: S.data });
    S.rev = res.rev;
    S.offline = false;
    if (S.seq === seq) S.dirty = false;
    writeCache();
  } catch (e) {
    if (e.status === 409) {
      S.data = normalize(e.body.data);
      S.rev = e.body.rev;
      S.dirty = false;
      writeCache();
      render();
      toast('Updated on another device — loaded the latest version.');
    } else if (e.status === 401) {
      showAuth('login');
    } else {
      S.offline = true;
    }
  } finally {
    S.saving = false;
    updateSync();
    if (S.dirty && !S.offline) flush();
  }
}

/** Pull changes made on another device (e.g. phone → PC). */
async function refresh() {
  if (!S.data || S.dirty || S.saving || !$('#sheet').hidden) return;
  try {
    const res = await api('load');
    S.offline = false;
    if (res.rev !== S.rev && res.data) {
      S.data = normalize(res.data);
      S.rev = res.rev;
      writeCache();
      render();
    }
  } catch (e) {
    if (e.status === 401) showAuth('login'); else S.offline = true;
  }
  updateSync();
}

/* ---------- payment reminders (Web Push, sent by cron-reminders.php) ---------- */

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;

/** Work out whether this device is subscribed; re-render Settings when it changes. */
async function checkPush() {
  let state = 'unsupported';
  if (pushSupported()) {
    if (Notification.permission === 'denied') state = 'denied';
    else {
      const reg = await navigator.serviceWorker.getRegistration();
      state = reg && await reg.pushManager.getSubscription() ? 'on' : 'off';
    }
  }
  if (state !== S.push) {
    S.push = state;
    if (S.view === 'settings' && $('#sheet').hidden) render();
  }
}

const b64urlBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function pushOn() {
  try {
    // Must be asked straight from the tap (iOS requires it).
    if (await Notification.requestPermission() !== 'granted') {
      S.push = 'denied';
      render();
      return toast('Notifications are blocked for this app');
    }
    const reg = await navigator.serviceWorker.ready;
    const { key } = await api('push-key');
    const serverKey = b64urlBytes(key);
    let sub = await reg.pushManager.getSubscription();
    const sameKey = sub?.options.applicationServerKey &&
      new Uint8Array(sub.options.applicationServerKey).every((b, i) => b === serverKey[i]);
    if (sub && !sameKey) { await sub.unsubscribe(); sub = null; }
    sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey });
    await api('push-subscribe', { subscription: sub.toJSON(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    S.push = 'on';
    render();
    toast('Reminders are on for this device');
  } catch (e) {
    toast(e.status === 401 ? 'Please log in again' : `Could not turn on reminders${e.message ? ` — ${e.message}` : ''}`);
  }
}

async function pushOff() {
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await api('push-unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe();
    }
    S.push = 'off';
    render();
    toast('Reminders are off for this device');
  } catch (e) {
    toast('Could not turn off reminders');
  }
}

async function pushTest() {
  try {
    const { sent } = await api('push-test', {});
    toast(sent ? `Test sent to ${sent} device${sent > 1 ? 's' : ''}` : 'No device received it — turn reminders on again');
  } catch (e) {
    toast(e.message || 'Could not send a test');
  }
}

function remindersCard() {
  const st = S.data.settings;
  const hours = Array.from({ length: 17 }, (_, i) => i + 5)
    .map(h => `<option value="${h}" ${Number(st.remindHour ?? 8) === h ? 'selected' : ''}>${pad(h)}:00</option>`).join('');
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const status = {
    unknown: '<span class="hint">Checking…</span>',
    on: `<span class="tag green">On for this device</span>`,
    off: '<span class="tag">Off on this device</span>',
    denied: '<span class="tag red">Blocked</span>',
    unsupported: '<span class="tag">Not available here</span>',
  }[S.push];
  let action = '';
  if (S.push === 'off') action = `<button class="btn btn-primary" data-action="push-on">${ic('bell', 18)} Turn on reminders</button>`;
  if (S.push === 'on') action = `<button class="btn" data-action="push-test">${ic('bell', 18)} Send a test</button><button class="btn btn-ghost" data-action="push-off">Turn off</button>`;
  let note = 'A notification on the days you planned to pay something, with what and how much.';
  if (S.push === 'denied') note = 'Notifications are blocked for this app. Allow them in your phone or browser settings, then come back here.';
  if (S.push === 'unsupported') note = isIOS
    ? 'On iPhone, first add BB Cash to your Home Screen (Share → Add to Home Screen) and open it from there. Needs iOS 16.4 or newer.'
    : 'This browser can’t receive notifications. Open BB Cash over https in Chrome, Edge, Firefox or Safari.';
  return `
      <section class="card">
        <header class="card-head"><h2>Payment reminders</h2>${status}</header>
        <p class="hint" style="margin-bottom:12px">${note}</p>
        ${action ? `<div class="btn-row" style="margin-bottom:8px">${action}</div>` : ''}
        <div class="set-row"><span class="lbl">Remind me at<small>Same time for all your devices</small></span><select data-setting="remindHour">${hours}</select></div>
        <div class="set-row"><span class="lbl">Also the day before<small>A heads-up for tomorrow’s payments</small></span>
          <select data-setting="remindDayBefore"><option value="" ${st.remindDayBefore ? '' : 'selected'}>No</option><option value="1" ${st.remindDayBefore ? 'selected' : ''}>Yes</option></select></div>
      </section>`;
}

/** Force a full sync: push pending edits, then always reload the server copy. */
async function syncNow() {
  if (!S.data || S.syncing) return;
  S.syncing = true;
  S.offline = false;
  clearTimeout(saveTimer);
  updateSync();
  try {
    while (S.saving) await new Promise(r => setTimeout(r, 100));
    await flush();
    if (S.dirty) {
      toast(S.offline ? 'Offline — changes will sync when you reconnect' : 'Could not sync, try again');
      return;
    }
    const res = await api('load');
    S.offline = false;
    // Skip if an edit was made while loading; it will save on its own.
    if (res.data && !S.dirty) {
      const changed = res.rev !== S.rev;
      S.data = normalize(res.data);
      S.rev = res.rev;
      writeCache();
      if ($('#sheet').hidden) render();
      toast(changed ? 'Synced — loaded the latest changes' : 'Up to date');
    }
  } catch (e) {
    if (e.status === 401) showAuth('login');
    else { S.offline = true; toast('Offline — showing your saved copy'); }
  } finally {
    S.syncing = false;
    updateSync();
  }
}

/** Get the newest app files, bypassing every cache, then reload. Data is kept. */
async function forceUpdate() {
  if (S.syncing) return;
  toast('Updating…');
  if (S.data && S.dirty) await syncNow();
  if (S.offline) return toast('You are offline — connect to update the app');
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
    if ('caches' in window) await Promise.all((await caches.keys()).map(k => caches.delete(k)));
    await Promise.all(['./', 'index.html', 'css/style.css', 'js/app.js', 'sw.js'].map(u => fetch(u, { cache: 'reload' }).catch(() => {})));
  } catch (e) { /* reload anyway */ }
  location.reload();
}

function updateSync() {
  const text = S.syncing ? 'Syncing…' : S.saving ? 'Saving…' : S.offline ? (S.dirty ? 'Offline · will sync' : 'Offline') : S.dirty ? 'Saving…' : 'All saved';
  const cls = S.syncing || S.saving || (S.dirty && !S.offline) ? 'saving' : S.offline ? 'offline' : '';
  $$('.sync').forEach(el => { el.className = `sync ${cls}`; el.textContent = text; });
}

/** Run a change, save it, re-render, and offer Undo. */
function mutate(fn, message) {
  const before = JSON.stringify(S.data);
  fn(S.data);
  persist();
  render();
  if (message) {
    toast(message, () => {
      S.data = JSON.parse(before);
      persist();
      render();
    });
  }
}

/* ======================================================================
   Shell & rendering
   ====================================================================== */

const VIEWS = {
  month: { label: 'Month', title: 'Cashflow', icon: 'calendar' },
  fixed: { label: 'Fixed', title: 'Fixed payments', icon: 'repeat' },
  goals: { label: 'Debts & goals', title: 'Debts & goals', icon: 'target' },
  notes: { label: 'Notes', title: 'Notes', icon: 'note' },
  stats: { label: 'Insights', title: 'Insights', icon: 'chart' },
  settings: { label: 'Settings', title: 'Settings', icon: 'settings' },
};

function renderShell() {
  const nav = Object.entries(VIEWS).map(([k, v]) =>
    `<button class="nav-item" data-action="go" data-view="${k}">${ic(v.icon)}<span>${v.label}</span></button>`).join('');
  const tab = k => `<button class="tab" data-action="go" data-view="${k}">${ic(VIEWS[k].icon, 22)}<span>${VIEWS[k].label}</span></button>`;

  $('#app').innerHTML = `
    <div class="ptr" id="ptr" aria-hidden="true">${ic('refresh')}</div>
    <aside class="sidebar">
      <div class="brand"><img src="icon.svg" alt=""><div><b>BB Cash</b><small>Personal cashflow</small></div></div>
      <button class="btn btn-primary btn-lg btn-block" data-action="add">${ic('plus')} New entry</button>
      <nav class="nav">${nav}</nav>
      <div class="sidebar-foot">
        <button class="btn btn-sm" id="install-side" data-action="install" ${canInstall() ? '' : 'hidden'}>${ic('download', 16)} Install app</button>
        <span class="sync"></span>
        <span class="kbd-hint"><kbd>N</kbd> new entry · <kbd>C</kbd> calculator · <kbd>←</kbd><kbd>→</kbd> months</span>
      </div>
    </aside>
    <div class="content">
      <header class="topbar">
        <div class="brand-mini"><img src="icon.svg" alt=""><h1 id="title"></h1></div>
        <h1 id="title-desk" class="desk-title"></h1>
        <div class="month-switch" id="month-switch">
          <button class="icon-btn" data-action="prev-month" aria-label="Previous month">${ic('left')}</button>
          <button class="label" data-action="this-month" id="month-label"></button>
          <button class="icon-btn" data-action="next-month" aria-label="Next month">${ic('right')}</button>
        </div>
        <div class="top-actions">
          <button class="icon-btn" data-action="calc" aria-label="Calculator" title="Calculator (C)">${ic('calc', 22)}</button>
          <button class="icon-btn mobile-only" data-action="go" data-view="notes" aria-label="Notes">${ic('note', 22)}</button>
          <button class="icon-btn mobile-only" data-action="go" data-view="settings" aria-label="Settings">${ic('settings', 22)}</button>
        </div>
      </header>
      <main id="main"></main>
    </div>
    <div class="selbar" id="selbar" role="status" aria-live="polite" hidden></div>
    <nav class="tabbar">
      ${tab('month')}${tab('fixed')}
      <div class="fab-wrap"><button class="fab" data-action="add" aria-label="New entry">${ic('plus', 26)}</button></div>
      ${tab('goals')}${tab('stats')}
    </nav>`;
  // Desktop shows the title next to the month switch; mobile shows it beside the logo.
  const mq = window.matchMedia('(min-width: 960px)');
  const syncTitle = () => { $('#title-desk').hidden = !mq.matches; };
  mq.addEventListener('change', syncTitle);
  syncTitle();
}

function render() {
  if (!S.data) return;
  applyTheme();
  destroyCharts();
  const v = VIEWS[S.view];
  $('#title').textContent = v.title;
  $('#title-desk').textContent = v.title;
  const showMonth = S.view === 'month' || S.view === 'stats';
  $('#month-switch').hidden = !showMonth;
  $('#title').hidden = showMonth; // mobile: logo + month switch only, to fit narrow screens
  const isNow = S.month === ymNow();
  $('#month-label').innerHTML = `${ymLabel(S.month)}${isNow ? '' : '<small>Back to today</small>'}`;
  $$('[data-action="go"]').forEach(b => b.classList.toggle('active', b.dataset.view === S.view));
  const due = notesDue();
  $$('[data-view="notes"]').forEach(b => b.classList.toggle('has-dot', due > 0));

  // A selection belongs to one month on the Month screen: leaving it clears it.
  if (S.selKey !== S.view + S.month) { S.sel = null; S.selKey = S.view + S.month; }
  if (S.sel) { const pool = selPool(); for (const id of S.sel) if (!pool.has(id)) S.sel.delete(id); }

  $('#main').innerHTML = { month: viewMonth, fixed: viewFixed, goals: viewGoals, notes: viewNotes, stats: viewStats, settings: viewSettings }[S.view]();
  if (S.view === 'stats') drawCharts();
  updateSync();
  updateSelBar();
  syncBack();
}

/* ---------- Month view ---------- */

function viewMonth() {
  const s = summary(S.month);
  const txs = S.data.transactions.filter(t => t.paid && ymOf(t.date) === S.month);
  const banner = installBanner() + overdueBanner();
  return `
    ${banner}
    <div class="grid-month" ${banner ? 'style="margin-top:12px"' : ''}>
      <div class="col">
        ${heroCard(s)}
        ${pendingCard(s)}
        ${paidElsewhereCard()}
        ${payAheadCard()}
      </div>
      <div class="col">
        ${txCard(txs)}
      </div>
    </div>`;
}

function overdueBanner() {
  const now = ymNow();
  if (S.month !== now) return '';
  let count = 0, first = null;
  for (let i = 6; i >= 1; i--) {
    const ym = ymAdd(now, -i);
    const n = pendingFor(ym).length;
    if (n) { count += n; first = first || ym; }
  }
  if (!count) return '';
  return `<button class="banner" data-action="goto-month" data-ym="${first}">${ic('alert')}<span>${count} unpaid item${count > 1 ? 's' : ''} from earlier months</span>${ic('right', 18)}</button>`;
}

function heroCard(s) {
  const n = s.toPayCount;
  // Bar = the month's income split into spent / still to pay / left (or the total cost if that's bigger).
  const opening = carryIn(S.month);
  const carried = opening != null;
  const left = round2(s.left + (opening || 0));
  const scale = Math.max(s.income + (opening || 0), s.spent + s.pOut) || 1;
  const w = v => `${Math.max(0, (v / scale) * 100)}%`;
  const short = left < 0;
  const isNow = S.month === ymNow();
  const until = untilIncome(S.month);
  const from = carried && (S.data.settings.carry.ym === S.month ? `Start of ${monthName(S.month)}`
    : `${S.month > ymNow() ? 'Expected' : 'Brought'} from ${monthName(ymAdd(S.month, -1))}`);
  const carryLines = `
      ${carried && isNow ? `<button class="hero-line" data-action="carry"><span>In hand now ${ic('edit', 13)}</span><b>${money(inHand())}</b></button>` : ''}
      ${until ? `<div class="hero-line ${until.left < 0 ? 'short' : ''}"><span>${until.left < 0 ? 'Short before' : 'Left until'} ${esc(until.name)} · ${dateShort(until.date)}</span><b>${money(Math.abs(until.left))}</b></div>` : ''}
      ${!S.data.settings.carry && isNow ? `<button class="hero-line" data-action="carry"><span>Carry what’s left into ${monthName(ymAdd(S.month, 1))}</span>${ic('right', 16)}</button>` : ''}`;
  return `
    <section class="card hero o1">
      <div class="hero-top">
        <span class="hero-label">Still to pay</span>
        <span class="hero-open">${n ? `${n} payment${n > 1 ? 's' : ''} · ${ymLabel(S.month)}` : ymLabel(S.month)}</span>
      </div>
      <div class="hero-amount">${moneyBig(s.pOut)}</div>
      <div class="hero-proj">${n ? `${short ? (carried ? 'Your money doesn’t cover it all' : 'Income doesn’t cover it all') : `After paying everything you keep <b>${money(left)}</b>`}` : 'Everything planned is paid ✓'}</div>
      <div class="hero-bar split" role="img" aria-label="Spent ${money(s.spent)}, still to pay ${money(s.pOut)}, ${short ? 'short' : 'left'} ${money(Math.abs(left))}">
        <span class="spent" style="width:${w(s.spent)}"></span><span class="topay" style="width:${w(s.pOut)}"></span>
      </div>
      <div class="hero-legend">
        <div><small><i class="spent"></i>Spent</small><b>${money(s.spent)}</b></div>
        <div><small><i class="topay"></i>To pay</small><b>${money(s.pOut)}</b></div>
        <div class="${short ? 'short' : ''}"><small><i class="left"></i>${short ? 'Short' : 'Left'}</small><b>${money(Math.abs(left))}</b></div>
      </div>
      <div class="hero-foot">
        ${carried ? `<div class="hero-line"><span>${from}</span><b>${money(opening)}</b></div>` : ''}
        <div class="hero-line"><span>Income this month${s.pIn ? ` · ${money(s.pIn)} still to come` : ''}</span><b>${money(s.income)}</b></div>${carryLines}
      </div>
    </section>`;
}

const isFixed = p => !!(p.virtual || p.recurringId);

function pendingRow(p, ahead = false) {
  const ym = p.ym || ymOf(p.date);
  const today = todayISO();
  const c = cat(p.category);
  const when = p.date === today ? '<span class="tag green">Planned today</span>' : `Planned ${dateShort(p.date)}`;
  const move = ahead || isFixed(p) ? '' :
    `<button class="icon-btn move" data-action="move-next" data-id="${p.id}" title="Move to ${ymLabel(ymAdd(ymOf(p.date), 1))}" aria-label="Move ${esc(p.note || c.name)} to next month">${ic('next', 17)}</button>`;
  return `
    <li class="row pend${ahead ? '' : `${selClass(p.id)}" data-sel="${esc(p.id)}`}">
      <button class="check ${p.type}" data-action="quickpay" data-id="${p.id}" data-ym="${ym}" aria-label="Mark ${esc(p.note || c.name)} as ${p.type === 'income' ? 'received' : 'paid'}">${ic('check', 15)}</button>
      <button class="row-btn" data-action="open-pending" data-id="${p.id}" data-ym="${ym}">
        ${catIcon(c, '', p.type)}
        <span class="row-text">
          <span class="row-title">${esc(p.note || c.name)}</span>
          <span class="row-sub">${when}${p.custom ? ' <span class="tag">Changed</span>' : ''}${partTag(p)}${projectTag(p)}${detailsMark(p)}</span>
        </span>
        <span class="amt ${p.type}">${money(signed(p), true)}</span>
      </button>
      ${move}
    </li>`;
}

function pendingCard(s) {
  if (!s.pending.length) return '';
  const today = todayISO();
  const groups = [
    { key: 'income', title: 'To receive', icon: 'down', items: s.pending.filter(p => p.type === 'income') },
    { key: 'fixed', title: 'Fixed expenses', icon: 'repeat', items: s.pending.filter(p => p.type === 'expense' && isFixed(p)) },
    { key: 'other', title: 'Other expenses', icon: 'up', items: s.pending.filter(p => p.type === 'expense' && !isFixed(p)) },
  ].filter(g => g.items.length);

  const body = groups.map(g => {
    const total = sum(g.items, p => p.amount);
    const bulk = g.key === 'other' && g.items.length > 1
      ? `<button class="link sm" data-action="move-all-next">Move all to ${ymShort(ymAdd(S.month, 1))} →</button>` : '';
    return `
      <div class="pgroup ${g.key}">
        <div class="pgroup-head">
          <span class="pgroup-ic">${ic(g.icon, 14)}</span>
          <span class="pgroup-title">${g.title} <span class="pgroup-count">${g.items.length}</span></span>
          <span class="pgroup-total num">${g.key === 'income' ? '+' : '−'}${fmtNumber(total)}</span>
        </div>
        <ul class="list">${g.items.map(p => pendingRow(p)).join('')}</ul>
        ${bulk ? `<div class="pgroup-foot">${bulk}</div>` : ''}
      </div>`;
  }).join('');

  const net = round2(s.pIn - s.pOut);
  const content = `${body}<div class="pend-total"><span>If everything happens</span><span class="num ${net >= 0 ? 'pos' : 'neg'}">${money(net, true)}</span></div>`;

  return `
    <section class="card o2">
      <header class="card-head"><h2>Upcoming &amp; unpaid</h2><span class="head-end">${selBtn()}<span class="pill ${s.pending.some(p => p.date < today) ? 'warn' : ''}">${s.pending.length}</span></span></header>
      ${content}
    </section>`;
}

/** Next month's expenses, to pay early while the money is there. Only on the current month. */
function payAheadCard() {
  if (S.month !== ymNow()) return '';
  const next = ymAdd(S.month, 1);
  const items = pendingFor(next).filter(p => p.type === 'expense');
  if (!items.length) return '';
  return `
    <section class="card o3">
      <details class="archived" ${S.ahead ? 'open' : ''}>
        <summary data-action="ahead-toggle"><h2>Pay ahead for ${monthName(next)}</h2><span class="pill">${items.length}</span></summary>
        <p class="hint">Tick what you pay now. The money leaves ${monthName(S.month)}, and ${monthName(next)} shows it as paid.</p>
        <ul class="list">${items.map(p => pendingRow(p, true)).join('')}</ul>
      </details>
    </section>`;
}

/** Bills of this month whose money moved in another month: shown as done, not counted here. */
function paidElsewhereCard() {
  const items = S.data.transactions.filter(t => t.paid && t.forYm === S.month && ymOf(t.date) !== S.month);
  if (!items.length) return '';
  return `
    <section class="card o3">
      <header class="card-head"><div><h2>Settled in another month</h2><span class="sub">Not counted again in ${monthName(S.month)}</span></div><span class="pill">${items.length}</span></header>
      <ul class="list">${items.map(t => {
        const c = cat(t.category);
        return `<li><button class="row-btn" data-action="edit-tx" data-id="${esc(t.id)}">
          ${catIcon(c, '', t.type)}
          <span class="row-text"><span class="row-title">${esc(t.note || c.name)}</span><span class="row-sub"><span class="tag green">${t.type === 'income' ? 'Received' : 'Paid'} ${dateShort(t.date)}</span></span></span>
          <span class="amt zero">${money(t.amount)}</span>
        </button></li>`;
      }).join('')}</ul>
    </section>`;
}

function budgetsCard(txs, pending) {
  const cats = catsOf('expense').filter(c => Number(c.budget) > 0);
  if (!cats.length) {
    return `<section class="card o3"><header class="card-head"><h2>Budgets</h2></header>
      <div class="empty small">Set a monthly limit per category to see how much is left.<br><button class="link" data-action="go" data-view="settings">Set budgets</button></div></section>`;
  }
  const rows = cats.map(c => {
    const spent = sum(txs.filter(t => t.type === 'expense' && t.category === c.id), t => t.amount);
    const planned = sum(pending.filter(p => p.type === 'expense' && p.category === c.id), p => p.amount);
    const pct = spent / c.budget;
    const state = pct > 1 ? 'over' : pct >= 0.8 ? 'warn' : '';
    const left = round2(c.budget - spent);
    const wSpent = Math.min(100, pct * 100);
    const wPlanned = Math.max(0, Math.min(100 - wSpent, (planned / c.budget) * 100));
    return `
      <div class="budget ${state}" style="--c:${esc(c.color)}">
        <div class="budget-top">
          ${catIcon(c, 'sm')}
          <span class="row-text"><span class="row-title">${esc(c.name)}</span><span class="row-sub num">${fmtNumber(spent)} of ${fmtNumber(c.budget)}</span></span>
          <span class="amt">${left >= 0 ? money(left) : money(-left)}<small>${left >= 0 ? 'left' : 'over budget'}</small></span>
        </div>
        <div class="bar"><span class="spent" style="width:${wSpent}%"></span><span class="planned" style="width:${wPlanned}%"></span></div>
      </div>`;
  }).join('');
  const totalBudget = sum(cats, c => Number(c.budget));
  const totalSpent = sum(txs.filter(t => t.type === 'expense' && cats.some(c => c.id === t.category)), t => t.amount);
  return `
    <section class="card o3">
      <header class="card-head"><h2>Budgets</h2><span class="sub num">${fmtNumber(totalSpent)} / ${fmtNumber(totalBudget)}</span></header>
      ${rows}
    </section>`;
}

function txCard(txs) {
  const chip = (k, label) => `<button class="chip ${k} ${S.filter === k ? 'active' : ''}" data-action="filter" data-filter="${k}">${label}</button>`;
  const inc = txs.filter(t => t.type === 'income');
  const exp = txs.filter(t => t.type === 'expense');
  return `
    <section class="card o4">
      <header class="card-head"><h2>Transactions</h2><span class="head-end"><span class="sub">${txs.length} this month</span>${txs.length ? selBtn() : ''}</span></header>
      <div class="inout">
        <div class="inout-box income"><span class="inout-ic">${ic('down', 14)}</span><span><small>Money in · ${inc.length}</small><b class="num">${inc.length ? '+' : ''}${fmtNumber(sum(inc, t => t.amount))}</b></span></div>
        <div class="inout-box expense"><span class="inout-ic">${ic('up', 14)}</span><span><small>Money out · ${exp.length}</small><b class="num">${exp.length ? '−' : ''}${fmtNumber(sum(exp, t => t.amount))}</b></span></div>
      </div>
      <div class="tx-tools">
        <div class="chips">${chip('all', 'All')}${chip('income', 'Income')}${chip('expense', 'Expenses')}</div>
        <label class="search">${ic('search', 16)}<input id="tx-search" type="search" placeholder="Search" value="${esc(S.search)}" aria-label="Search transactions"></label>
      </div>
      <div id="tx-list">${txListInner(txs)}</div>
    </section>`;
}

function txListInner(txs) {
  const q = S.search.trim().toLowerCase();
  let list = txs.filter(t => S.filter === 'all' || t.type === S.filter);
  if (q) list = list.filter(t => `${t.note || ''} ${t.details || ''} ${cat(t.category).name} ${t.amount} ${projectOf(t.projectId)?.name || ''}`.toLowerCase().includes(q));
  if (!list.length) {
    return txs.length
      ? '<div class="empty small">No matches.</div>'
      : `<div class="empty">${deco('<div class="big">🧾</div>')}No transactions yet for ${ymLabel(S.month)}.<br><button class="link" data-action="add">+ Add the first one</button></div>`;
  }
  const groups = new Map();
  for (const t of [...list].sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0))) {
    if (!groups.has(t.date)) groups.set(t.date, []);
    groups.get(t.date).push(t);
  }
  let html = '';
  for (const [date, items] of groups) {
    const net = sum(items, signed);
    html += `<div class="day-head"><span>${dayHeading(date)}</span><span class="num">${money(net, true)}</span></div><ul class="list">`;
    for (const t of items) {
      const c = cat(t.category);
      html += `
        <li class="tx ${t.type}${selClass(t.id)}" data-sel="${esc(t.id)}"><button class="row-btn" data-action="edit-tx" data-id="${t.id}">
          ${catIcon(c, '', t.type)}
          <span class="row-text">
            <span class="row-title">${esc(t.note || c.name)}</span>
            <span class="row-sub">${esc(c.name)}${t.recurringId ? ' <span class="tag">Fixed</span>' : ''}${t.goalId ? ' <span class="tag">Goal</span>' : ''}${t.debtId ? ' <span class="tag">Debt</span>' : ''}${forTag(t)}${partTag(t)}${projectTag(t)}${detailsMark(t)}</span>
          </span>
          <span class="amt ${t.type}">${money(signed(t), true)}</span>
        </button></li>`;
    }
    html += '</ul>';
  }
  return html;
}

/* ---------- select entries to add them up ---------- */
// Long-press a row (or right-click / Ctrl+click on a computer), or tap "Select", then tap rows.

/** Everything selectable this month: id → signed amount (income +, expense −). */
const selPool = () => new Map([...pendingFor(S.month), ...S.data.transactions.filter(t => t.paid && ymOf(t.date) === S.month)].map(t => [t.id, signed(t)]));
const selClass = id => (S.sel?.has(id) ? ' sel' : '');
const selBtn = () => `<button class="link sm" data-action="sel-start">${S.sel ? 'Done' : 'Select'}</button>`;

function selToggle(id) {
  S.sel = S.sel || new Set();
  if (S.sel.has(id)) S.sel.delete(id); else S.sel.add(id);
  updateSelBar();
}

function selEnd() {
  S.sel = null;
  updateSelBar();
}

/** Selected amounts; when they're all expenses (or all income) they add up as positive numbers. */
function selValues() {
  const pool = selPool();
  const vals = [...(S.sel || [])].map(id => pool.get(id)).filter(v => v != null);
  const mixed = vals.some(v => v > 0) && vals.some(v => v < 0);
  return { vals: mixed ? vals : vals.map(Math.abs), mixed };
}

function updateSelBar() {
  const bar = $('#selbar');
  if (!bar) return;
  $$('[data-sel]').forEach(el => el.classList.toggle('sel', !!S.sel?.has(el.dataset.sel)));
  $$('[data-action="sel-start"]').forEach(b => { b.textContent = S.sel ? 'Done' : 'Select'; });
  document.body.classList.toggle('selecting', !!S.sel);
  bar.hidden = !S.sel;
  if (!S.sel) return;
  const { vals, mixed } = selValues();
  const close = `<button class="icon-btn" data-action="sel-end" aria-label="Stop selecting">${ic('x', 18)}</button>`;
  if (!vals.length) {
    bar.innerHTML = `<span class="selbar-text"><small>Select</small><b>Tap entries to add them up</b></span>${close}`;
    return;
  }
  const inc = sum(vals.filter(v => v > 0));
  const out = sum(vals.filter(v => v < 0), v => -v);
  bar.innerHTML = `
    <span class="selbar-text">
      <small>${vals.length} selected${mixed ? ` · in ${fmtNumber(inc)} · out ${fmtNumber(out)}` : ''}</small>
      <b class="num">${money(sum(vals), mixed)}</b>
    </span>
    ${openProjects().length && selTaggable().length ? '<button class="btn btn-sm" data-action="sel-project">Project</button>' : ''}
    <button class="btn btn-sm" data-action="sel-calc">${ic('calc', 16)} Calc</button>
    ${close}`;
}

/** Selected entries that can take a project: real expenses (a fixed payment not paid yet isn't an entry). */
const selTaggable = () => S.data.transactions.filter(t => S.sel?.has(t.id) && t.type === 'expense');

function selProjectSheet() {
  const n = selTaggable().length;
  const skipped = S.sel.size - n;
  const row = (id, name, color) => `
        <li><button class="row-btn" data-action="sel-project-set" data-id="${esc(id)}">
          ${id ? catIcon({ icon: PROJECT_ICON, color, name }) : ''}
          <span class="row-text"><span class="row-title">${esc(name)}</span></span>
        </button></li>`;
  openSheet('Add to project', `
    <p class="hint" style="margin-bottom:8px">${n} expense${n === 1 ? '' : 's'}${skipped ? ` · ${skipped} skipped (income or unpaid fixed payments can’t have a project)` : ''}</p>
    <ul class="list">${openProjects().map(p => row(p.id, p.name, p.color)).join('')}${row('', 'No project')}</ul>`);
}

/* ---------- Fixed payments view ---------- */

function viewFixed() {
  const now = ymNow();
  const live = S.data.recurring.filter(r => !r.end || r.end >= now);
  const inc = sum(live.filter(r => r.type === 'income' && r.start <= now), r => r.amount);
  const exp = sum(live.filter(r => r.type === 'expense' && r.start <= now), r => r.amount);
  const paidIds = new Set(S.data.transactions.filter(t => t.recurringId && billYm(t) === now).map(t => t.recurringId));

  const section = (type, title) => {
    const list = S.data.recurring.filter(r => r.type === type).sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));
    if (!list.length) return '';
    const rows = list.map(r => {
      const c = cat(r.category);
      const ended = r.end && r.end < now;
      let status = '';
      if (ended) status = `<span class="tag">Ended ${ymShort(r.end)}</span>`;
      else if (r.start > now) status = `<span class="tag">Starts ${ymShort(r.start)}</span>`;
      else if (paidIds.has(r.id)) status = `<span class="tag green">${type === 'income' ? 'Received' : 'Paid'} this month</span>`;
      else if ((r.skips || []).includes(now)) status = '<span class="tag">Skipped this month</span>';
      else status = '<span class="tag">Pending</span>';
      if (!ended && !paidIds.has(r.id) && monthChanged(r, now)) {
        status += ` <span class="tag">This month ${[hasOverride(r, now) && fmtNumber(r.overrides[now]), hasDayChange(r, now) && `day ${r.days[now]}`].filter(Boolean).join(' · ')}</span>`;
      }
      return `
        <li class="${ended ? 'ended' : ''}"><button class="row-btn" data-action="edit-recurring" data-id="${r.id}">
          ${catIcon(c)}
          <span class="row-text">
            <span class="row-title">${esc(r.name)}</span>
            <span class="row-sub">Day ${r.day} · ${esc(c.name)} ${status}</span>
          </span>
          <span class="amt ${type}">${money(type === 'income' ? r.amount : -r.amount, true)}</span>
        </button></li>`;
    }).join('');
    return `<section class="card"><header class="card-head"><h2>${title}</h2><span class="pill">${list.length}</span></header><ul class="list">${rows}</ul></section>`;
  };

  const sections = section('expense', 'Fixed expenses') + section('income', 'Fixed income');
  return `
    <div class="stack">
      <div class="sum-grid">
        <div class="sum in"><small>Fixed income / month</small><b>${money(inc)}</b></div>
        <div class="sum out"><small>Fixed expenses / month</small><b>${money(exp)}</b></div>
        <div class="sum accent"><small>Free after fixed</small><b>${money(inc - exp)}</b></div>
      </div>
      <button class="btn btn-primary btn-lg" data-action="new-recurring">${ic('plus')} New fixed payment</button>
      ${sections
        ? `<div class="grid-2">${sections}</div>`
        : `<section class="card"><div class="empty">${deco('<div class="big">🔁</div>')}
            Add things that repeat every month — rent, salary, school fees, internet, EDM/FIPAG bills.<br>
            They appear automatically each month, ready to tick off.</div></section>`}
    </div>`;
}

/* ---------- Goals & debts view ---------- */

function progressRow({ id, icon, color, name, done, total, left, sub, editAction, addAction, addLabel, doneLabel }) {
  const pct = total > 0 ? Math.min(100, (done / total) * 100) : 0;
  const finished = left <= 0;
  return `
    <div class="goal ${finished ? 'finished' : ''}" style="--c:${esc(color)}">
      <div class="goal-top">
        <button class="row-btn" data-action="${editAction}" data-id="${esc(id)}">
          ${catIcon({ icon, color, name })}
          <span class="row-text"><span class="row-title">${esc(name)}</span><span class="row-sub num">${fmtNumber(done)} of ${fmtNumber(total)} · ${Math.round(pct)}%</span></span>
          <span class="amt">${finished ? doneLabel : `${money(left)}<small>left</small>`}</span>
        </button>
        ${finished ? '' : `<button class="btn btn-sm" data-action="${addAction}" data-id="${esc(id)}">${addLabel}</button>`}
      </div>
      <div class="bar"><span class="spent" style="width:${pct}%"></span></div>
      ${sub ? `<div class="goal-sub">${sub}</div>` : ''}
    </div>`;
}

/** A goal is a one-off thing to buy, often without a price yet. "To Oct" turns it into a planned expense this month. */
function goalRow(g) {
  const hasPrice = Number(g.target) > 0;
  const subs = [];
  if (!hasPrice) subs.push('<span class="tag">No price yet</span>');
  if (g.deadline) subs.push(g.deadline < ymNow() ? `<span class="tag red">Was for ${ymLabel(g.deadline)}</span>` : `For ${ymLabel(g.deadline)}`);
  return `
    <div class="goal" style="--c:${esc(g.color)}">
      <div class="goal-top">
        <button class="row-btn" data-action="edit-goal" data-id="${esc(g.id)}">
          ${catIcon({ icon: g.icon, color: g.color, name: g.name })}
          <span class="row-text"><span class="row-title">${esc(g.name)}</span>${subs.length ? `<span class="row-sub">${subs.join(' ')}</span>` : ''}</span>
          <span class="amt ${hasPrice ? '' : 'zero'}">${hasPrice ? money(g.target) : '—'}</span>
        </button>
        <button class="btn btn-sm" data-action="goal-move" data-id="${esc(g.id)}" title="Add to ${ymLabel(ymNow())} as a planned expense">${ic('next', 16)} ${MONTHS[Number(ymNow().slice(5)) - 1].slice(0, 3)}</button>
      </div>
    </div>`;
}

/* ---------- Projects (a section of the Debts & goals tab) ---------- */

const PROJECT_ICON = '🏗️';

/** Spent + still planned against the budget. Only shown when the project has a budget. */
function projectBar(p, { spent, planned }) {
  const budget = Number(p.budget) || 0;
  if (!budget) return '';
  const scale = Math.max(budget, spent + planned);
  return `<div class="bar"><span class="spent" style="width:${(spent / scale) * 100}%"></span><span class="planned" style="width:${(planned / scale) * 100}%"></span></div>`;
}

function projectRow(p) {
  const totals = projectTotals(p.id);
  const budget = Number(p.budget) || 0;
  const subs = [];
  if (budget) subs.push(`of ${fmtNumber(budget)}`);
  if (totals.planned) subs.push(`${fmtNumber(totals.planned)} still planned`);
  if (!totals.list.length) subs.push('No expenses yet');
  return `
    <div class="goal" style="--c:${esc(p.color)}">
      <div class="goal-top">
        <button class="row-btn" data-action="open-project" data-id="${esc(p.id)}">
          ${catIcon({ icon: PROJECT_ICON, color: p.color, name: p.name })}
          <span class="row-text"><span class="row-title">${esc(p.name)}</span><span class="row-sub num">${subs.join(' · ')}</span></span>
          <span class="amt">${money(totals.spent)}<small>spent</small></span>
        </button>
      </div>
      ${projectBar(p, totals)}
    </div>`;
}

function projectsCard() {
  const open = openProjects();
  return `
    <section class="card">
      <header class="card-head"><h2>Projects</h2><button class="btn btn-sm" data-action="new-project">${ic('plus', 16)} New project</button></header>
      ${open.length ? open.map(projectRow).join('') : `<div class="empty small">${deco('<div class="big">🏗️</div>')}Building a tank, fixing the roof? Create a project, choose it on the expenses that belong to it, and see what it cost in total.</div>`}
    </section>`;
}

function archivedProjectsCard() {
  const list = S.data.projects.filter(p => p.archived);
  if (!list.length) return '';
  return `
    <section class="card">
      <details class="archived">
        <summary><h2>Archived projects</h2><span class="pill">${list.length}</span></summary>
        ${list.map(projectRow).join('')}
      </details>
    </section>`;
}

/** One project across every month: what it cost, by category, and each expense. */
function projectSheet(p) {
  const totals = projectTotals(p.id);
  const { list, spent, planned } = totals;
  const budget = Number(p.budget) || 0;
  const left = round2(budget - spent - planned);

  const byCat = new Map();
  for (const t of list) byCat.set(t.category, round2((byCat.get(t.category) || 0) + t.amount));
  const catRows = byCat.size > 1
    ? `<div class="field"><span class="label">By category · spent + planned</span><ul class="project-cats">${[...byCat].sort((a, b) => b[1] - a[1]).map(([id, v]) =>
      `<li><span>${esc(cat(id).name)}</span><b class="num">${money(v)}</b></li>`).join('')}</ul></div>` : '';

  const months = new Map();
  for (const t of [...list].sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0))) {
    const k = ymOf(t.date);
    if (!months.has(k)) months.set(k, []);
    months.get(k).push(t);
  }
  const entries = [...months].map(([ym, items]) => `
      <div class="day-head"><span>${ymLabel(ym)}</span><span class="num">${money(sum(items, t => t.amount))}</span></div>
      <ul class="list">${items.map(t => {
        const c = cat(t.category);
        return `<li><button class="row-btn" data-action="edit-tx" data-id="${esc(t.id)}">
          ${catIcon(c)}
          <span class="row-text"><span class="row-title">${esc(t.note || c.name)}</span><span class="row-sub">${dateShort(t.date)} · ${esc(c.name)}${t.paid ? '' : ' <span class="tag">Planned</span>'}</span></span>
          <span class="amt">${money(t.amount)}</span>
        </button></li>`;
      }).join('')}</ul>`).join('');

  openSheet(p.name, `
    <div class="form" style="--c:${esc(p.color)}">
      <div class="sum-grid">
        <div class="sum"><small>Spent</small><b>${money(spent)}</b></div>
        <div class="sum"><small>Still planned</small><b>${money(planned)}</b></div>
        ${budget
          ? `<div class="sum accent"><small>${left < 0 ? 'Over budget' : 'Left of budget'}</small><b>${money(Math.abs(left))}</b></div>`
          : `<div class="sum accent"><small>Total</small><b>${money(spent + planned)}</b></div>`}
      </div>
      ${projectBar(p, totals)}
      ${catRows}
      <div>${entries || '<div class="empty small">No expenses in this project yet.</div>'}</div>
      <div class="sheet-actions">
        ${p.archived
          ? `<button type="button" class="btn" data-action="project-archive" data-id="${esc(p.id)}">Reopen</button>`
          : `<button type="button" class="btn" data-action="project-archive" data-id="${esc(p.id)}">Archive</button>`}
        <button type="button" class="btn" data-action="edit-project" data-id="${esc(p.id)}">${ic('edit', 18)} Edit</button>
        ${p.archived ? '' : `<button type="button" class="btn btn-primary btn-lg" data-action="project-add" data-id="${esc(p.id)}">${ic('plus', 18)} Expense</button>`}
      </div>
    </div>`);
}

function projectForm(p) {
  const isNew = !p;
  p = p || { name: '', budget: '', color: COLORS[Math.floor(Math.random() * COLORS.length)] };
  openSheet(isNew ? 'New project' : 'Edit project', `
    <form class="form" data-form="project">
      <input type="hidden" name="id" value="${esc(p.id || '')}">
      <label class="field"><span class="label">Name</span><input name="name" value="${esc(p.name)}" placeholder="e.g. Water tank, Roof repair" required maxlength="40" autocomplete="off" autofocus></label>
      <label class="field"><span class="label">Budget (${esc(S.data.settings.currency)})</span><input name="budget" inputmode="decimal" value="${p.budget || ''}" placeholder="Optional" autocomplete="off"></label>
      <div class="field"><span class="label">Color</span><input type="hidden" name="color" value="${esc(p.color)}">
        <div class="swatches">${COLORS.map(x => `<button type="button" class="${x === p.color ? 'sel' : ''}" style="--c:${x}" data-action="pick-color" data-color="${x}" aria-label="${x}"></button>`).join('')}</div></div>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger" data-action="delete-project" data-id="${esc(p.id)}">${ic('trash', 18)} Delete</button>`}
        <button class="btn btn-primary btn-lg">${isNew ? 'Create project' : 'Save'}</button>
      </div>
    </form>`);
}

const PLAN_KEY = 'bbcash.plan';
const PLANS = ['owe', 'lent', 'goals', 'projects'];

/** Which list the Debts & goals tab shows. Remembered on this device. */
function planSection() {
  if (!S.plan) {
    try { S.plan = localStorage.getItem(PLAN_KEY); } catch (e) { /* blocked */ }
    if (!PLANS.includes(S.plan)) S.plan = 'owe';
  }
  return S.plan;
}

function setPlanSection(k) {
  S.plan = k;
  try { localStorage.setItem(PLAN_KEY, k); } catch (e) { /* ignore */ }
}

function debtRow(d) {
  const lent = d.type === 'lent';
  let sub = d.note ? esc(d.note) : '';
  if (d.due && debtLeft(d) > 0) sub += `${sub ? ' · ' : ''}${d.due < ymNow() ? '<span class="tag red">Overdue</span> ' : ''}Due ${ymLabel(d.due)}`;
  return progressRow({
    id: d.id, icon: lent ? '🤝' : '💳', color: lent ? '#10b981' : '#f97316', name: d.name,
    done: debtPaid(d), total: d.total, left: debtLeft(d), sub,
    editAction: 'edit-debt', addAction: 'debt-pay', addLabel: lent ? 'Received' : 'Pay', doneLabel: '✓ Settled',
  });
}

/** One direction of debt: open ones first, settled ones folded away. */
function debtsCard(type) {
  const lent = type === 'lent';
  const all = S.data.debts.filter(d => (d.type === 'lent') === lent);
  const open = all.filter(d => debtLeft(d) > 0)
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || debtLeft(b) - debtLeft(a));
  const settled = all.filter(d => debtLeft(d) <= 0);
  const text = settled.length ? 'All settled.'
    : lent ? 'Nobody owes you. Add money you lent and record it as it comes back.'
    : 'No debts. Add money you owe to people and pay it off bit by bit.';
  return `
    <section class="card">
      <header class="card-head"><h2>${lent ? 'Owed to me' : 'I owe'}</h2><button class="btn btn-sm" data-action="new-debt" data-type="${type}">${ic('plus', 16)} Add</button></header>
      ${open.length ? open.map(debtRow).join('') : `<div class="empty small">${deco(`<div class="big">${lent ? '🤝' : '💳'}</div>`)}${text}</div>`}
    </section>
    ${settled.length ? `<section class="card">
      <details class="archived">
        <summary><h2>Settled</h2><span class="pill">${settled.length}</span></summary>
        ${settled.map(debtRow).join('')}
      </details>
    </section>` : ''}
    <p class="hint">${lent ? 'Recording money received' : 'Recording a payment'} also adds an entry to that month's cashflow. Delete that entry to undo it.</p>`;
}

function goalsCard() {
  const rows = [...S.data.goals]
    .sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999') || (a.created || 0) - (b.created || 0))
    .map(goalRow).join('');
  return `
    <section class="card">
      <header class="card-head"><h2>Goals</h2><button class="btn btn-sm" data-action="new-goal">${ic('plus', 16)} Add</button></header>
      ${rows || `<div class="empty small">${deco('<div class="big">🎯</div>')}Things you want or need to buy — a MacBook, new tyres, a sofa. Add them even without a price, then move them to the month you buy them.</div>`}
    </section>
    <p class="hint">Moving a goal to this month adds it as a planned expense, ready to tick off when you buy it.</p>`;
}

/** Four tiles double as totals and as the switch between lists, so only one list shows at a time. */
function viewGoals() {
  const { goals, debts } = S.data;
  const section = planSection();
  const count = (n, word) => `${n} ${word}`;
  const debtTile = type => {
    const open = debts.filter(d => (d.type === 'lent') === (type === 'lent') && debtLeft(d) > 0);
    const late = open.filter(d => d.due && d.due < ymNow()).length;
    return [sum(open, debtLeft), late ? `<em>${count(late, 'overdue')}</em>` : count(open.length, 'open')];
  };
  const noPrice = goals.filter(g => !(Number(g.target) > 0)).length;
  const projects = openProjects();
  const tile = (k, label, [total, sub]) => `
    <button class="sum plan-tile ${k}" data-action="plan" data-plan="${k}" aria-pressed="${k === section}">
      <small>${label}</small><b>${money(total)}</b><span>${sub}</span>
    </button>`;

  return `
    <div class="stack">
      <div class="plan-tiles" role="group" aria-label="Choose a list">
        ${tile('owe', 'I owe', debtTile('owe'))}
        ${tile('lent', 'Owed to me', debtTile('lent'))}
        ${tile('goals', 'Goals', [sum(goals, g => Number(g.target) || 0), count(goals.length, 'to buy') + (noPrice ? ` · ${noPrice} no price` : '')])}
        ${tile('projects', 'Projects', [sum(projects, p => projectTotals(p.id).spent), `spent · ${count(projects.length, 'open')}`])}
      </div>
      ${section === 'goals' ? goalsCard() : section === 'projects' ? projectsCard() + archivedProjectsCard() : debtsCard(section)}
    </div>`;
}

/* ---------- Insights view ---------- */

/** Per-category cards for the selected month: done so far + still expected, against budget/target. */
/* ---------- Notes view ---------- */

function remindTag(iso) {
  const diff = dayDiff(iso, todayISO());
  if (diff < 0) return `<span class="tag red">${ic('bell', 12)} Overdue · ${dateShort(iso)}</span>`;
  if (diff === 0) return `<span class="tag red">${ic('bell', 12)} Today</span>`;
  return `<span class="tag">${ic('bell', 12)} ${diff === 1 ? 'Tomorrow' : dateShort(iso)}</span>`;
}

function noteRow(n) {
  const hasMoney = noteHasMoney(n);
  const subs = [];
  if (n.remind && !n.done) subs.push(remindTag(n.remind));
  if (n.log.length) subs.push(`${n.log.length} movement${n.log.length > 1 ? 's' : ''}`);
  return `
    <div class="goal note ${n.done ? 'finished' : ''}">
      <div class="goal-top">
        <button class="row-btn" data-action="edit-note" data-id="${esc(n.id)}">
          <span class="row-text"><span class="row-title">${esc(n.title)}</span>${subs.length ? `<span class="row-sub">${subs.join(' · ')}</span>` : ''}</span>
          ${hasMoney ? `<span class="amt">${money(noteLeft(n))}<small>${n.log.length ? `of ${fmtNumber(n.amount)}` : 'left'}</small></span>` : ''}
        </button>
        ${hasMoney && !n.done ? `<button class="btn btn-sm" data-action="note-move" data-id="${esc(n.id)}" aria-label="Money in or out of ${esc(n.title)}">${ic('plusminus', 16)}</button>` : ''}
      </div>
      ${n.text ? `<p class="note-text">${esc(n.text)}</p>` : ''}
    </div>`;
}

function viewNotes() {
  const { notes } = S.data;
  // Reminders first (soonest on top), then the newest.
  const order = (a, b) => (a.remind || '9999').localeCompare(b.remind || '9999') || (b.created || 0) - (a.created || 0);
  const open = notes.filter(n => !n.done).sort(order);
  const done = notes.filter(n => n.done).sort((a, b) => (b.created || 0) - (a.created || 0));
  const held = sum(open.filter(noteHasMoney), noteLeft);
  return `
    <div class="stack">
      <div class="btn-row">
        <button class="btn btn-primary" data-action="new-note">${ic('plus', 18)} New note</button>
      </div>
      <div class="grid-2">
        <section class="card">
          <header class="card-head"><div><h2>Notes</h2>${held ? `<span class="sub">${money(held)} kept in notes</span>` : ''}</div><span class="pill">${open.length}</span></header>
          ${open.length ? open.map(noteRow).join('') : `<div class="empty small">${deco('<div class="big">📝</div>')}Money things you don't want to forget — cash someone gave you to keep, what you still have to give back, a bill to check.<br><button class="link" data-action="new-note">+ Write a note</button></div>`}
        </section>
        ${done.length ? `<section class="card"><header class="card-head"><h2>Done</h2><span class="pill">${done.length}</span></header>${done.map(noteRow).join('')}</section>` : ''}
      </div>
      <p class="hint">Notes don't change your cashflow. Give a note an amount to track money you hold — tap ${ic('plusminus', 13)} each time you give some back or get more. Set a date and the daily reminder will include it.</p>
    </div>`;
}

function categoryMonthCards() {
  const done = new Map();
  for (const t of S.data.transactions) if (t.paid && ymOf(t.date) === S.month) done.set(t.category, (done.get(t.category) || 0) + t.amount);
  const planned = new Map();
  for (const p of pendingFor(S.month)) planned.set(p.category, (planned.get(p.category) || 0) + p.amount);

  const catRows = type => catsOf(type).map(c => {
    const d = round2(done.get(c.id) || 0);
    const p = round2(planned.get(c.id) || 0);
    let detail = type === 'income' ? 'received' : 'spent';
    if (p) detail = `${fmtNumber(d)} ${detail} · ${fmtNumber(p)} expected`;
    if (c.budget > 0) detail += ` · ${type === 'income' ? 'target' : 'budget'} ${fmtNumber(c.budget)}`;
    return `
    <li><button class="row-btn" data-action="edit-cat" data-id="${esc(c.id)}">
      ${catIcon(c, 'sm')}
      <span class="row-text"><span class="row-title">${esc(c.name)}</span></span>
      <span class="amt ${d + p ? type : 'zero'}">${money(d + p)}<small>${detail}</small></span>
    </button></li>`;
  }).join('');
  const typeTotal = type => money(sum(catsOf(type), c => (done.get(c.id) || 0) + (planned.get(c.id) || 0)));
  const card = (type, title) => `
        <section class="card">
          <header class="card-head"><div><h2>${title}</h2><span class="sub">${ymLabel(S.month)} · ${typeTotal(type)}</span></div></header>
          <ul class="list">${catRows(type)}</ul>
        </section>`;
  return card('expense', 'Expenses by category') + card('income', 'Income by category');
}

function viewStats() {
  const totals = totalsByMonth();
  const months = Array.from({ length: 12 }, (_, i) => ymAdd(S.month, i - 11));
  const withData = months.filter(m => totals.has(m));
  const cur = totals.get(S.month) || { inc: 0, exp: 0 };
  const prev = totals.get(ymAdd(S.month, -1)) || { inc: 0, exp: 0 };
  const avgInc = withData.length ? sum(withData, m => totals.get(m).inc) / withData.length : 0;
  const avgExp = withData.length ? sum(withData, m => totals.get(m).exp) / withData.length : 0;
  const rate = cur.inc > 0 ? Math.round(((cur.inc - cur.exp) / cur.inc) * 100) : null;
  const expDelta = prev.exp > 0 ? Math.round(((cur.exp - prev.exp) / prev.exp) * 100) : null;

  const byCat = categoryBreakdown(S.month);
  const top = byCat[0];
  const legend = byCat.map(r => `
    <li style="--c:${esc(r.c.color)}"><span class="sw"></span><span class="name">${deco(esc(r.c.icon), ' ')}${esc(r.c.name)}</span>
    <span class="pct">${Math.round(r.pct * 100)}%</span><span class="amt">${money(r.amount)}</span></li>`).join('');

  const noChart = typeof Chart === 'undefined';
  const box = (id, cls = '') => noChart ? '<div class="empty small">Charts need an internet connection to load.</div>' : `<div class="chart-box ${cls}"><canvas id="${id}"></canvas></div>`;

  return `
    <div class="stack">
      <div class="kpis">
        <div class="sum"><small>Saved this month</small><b>${rate === null ? '—' : rate + '%'}</b><div class="delta ${rate >= 0 ? 'up' : 'down'}">${money(cur.inc - cur.exp, true)}</div></div>
        <div class="sum"><small>Spending vs last month</small><b>${expDelta === null ? '—' : (expDelta > 0 ? '+' : '') + expDelta + '%'}</b><div class="delta ${expDelta > 0 ? 'down' : 'up'}">${money(cur.exp)}</div></div>
        <div class="sum"><small>Avg. income (12m)</small><b>${money(avgInc)}</b><div class="delta">&nbsp;</div></div>
        <div class="sum"><small>Avg. expenses (12m)</small><b>${money(avgExp)}</b><div class="delta">${top ? `Top: ${deco(esc(top.c.icon), ' ')}${esc(top.c.name)}` : '&nbsp;'}</div></div>
      </div>
      <div class="grid-2">
        <section class="card span-2">
          <header class="card-head"><h2>Last 12 months</h2>
            <div class="chart-legend"><span><i style="background:var(--income)"></i>Income</span><span><i style="background:var(--spend)"></i>Expenses</span><span><i class="line" style="background:var(--accent)"></i>Net</span></div>
          </header>
          ${box('ch-months', 'tall')}
        </section>
        <section class="card">
          <header class="card-head"><h2>Where the money went</h2><span class="sub">${ymLabel(S.month)}</span></header>
          ${byCat.length
            ? `<div class="donut-wrap">${noChart ? '' : `<div class="donut"><canvas id="ch-donut"></canvas><div class="donut-center"><small>Spent</small><b>${fmtNumber(cur.exp)}</b></div></div>`}<ul class="legend">${legend}</ul></div>`
            : '<div class="empty small">No expenses recorded this month.</div>'}
        </section>
        <section class="card">
          <header class="card-head"><h2>Spending pace</h2>
            <div class="chart-legend"><span><i class="line" style="background:var(--spend)"></i>${ymShort(S.month)}</span><span><i class="line" style="background:var(--muted)"></i>${ymShort(ymAdd(S.month, -1))}</span></div>
          </header>
          ${box('ch-pace')}
        </section>
        ${budgetsCard(S.data.transactions.filter(t => t.paid && ymOf(t.date) === S.month), pendingFor(S.month))}
        ${categoryMonthCards()}
      </div>
    </div>`;
}

function categoryBreakdown(ym) {
  const map = new Map();
  for (const t of S.data.transactions) {
    if (t.paid && t.type === 'expense' && ymOf(t.date) === ym) map.set(t.category, (map.get(t.category) || 0) + t.amount);
  }
  const total = [...map.values()].reduce((a, b) => a + b, 0);
  return [...map.entries()]
    .map(([id, amount]) => ({ c: cat(id), amount: round2(amount), pct: total ? amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

function destroyCharts() {
  S.charts.forEach(c => c.destroy());
  S.charts = [];
}

function drawCharts() {
  if (typeof Chart === 'undefined') return;
  const css = getComputedStyle(document.documentElement);
  const v = name => css.getPropertyValue(name).trim();
  Chart.defaults.font.family = v('--font');
  Chart.defaults.font.weight = 600;
  Chart.defaults.color = v('--muted');
  const grid = v('--border');
  const tooltip = {
    backgroundColor: '#0f172a', padding: 10, cornerRadius: 10, boxPadding: 4,
    callbacks: { label: ctx => ` ${ctx.dataset.label}: ${money(ctx.parsed.y ?? ctx.parsed)}` },
  };

  // 12 months: income/expense bars + monthly net line
  const totals = totalsByMonth();
  const months = Array.from({ length: 12 }, (_, i) => ymAdd(S.month, i - 11));
  const el1 = $('#ch-months');
  if (el1) {
    S.charts.push(new Chart(el1, {
      data: {
        labels: months.map(ymShort),
        datasets: [
          { type: 'line', label: 'Net', data: months.map(m => round2((totals.get(m)?.inc || 0) - (totals.get(m)?.exp || 0))), borderColor: v('--accent'), backgroundColor: v('--accent'), borderWidth: 2.5, cubicInterpolationMode: 'monotone', pointRadius: 0, pointHoverRadius: 5, yAxisID: 'y1', order: 0 },
          { type: 'bar', label: 'Income', data: months.map(m => round2(totals.get(m)?.inc || 0)), backgroundColor: v('--income'), borderRadius: 6, maxBarThickness: 18, order: 1 },
          { type: 'bar', label: 'Expenses', data: months.map(m => round2(totals.get(m)?.exp || 0)), backgroundColor: v('--spend'), borderRadius: 6, maxBarThickness: 18, order: 1 },
        ],
      },
      options: {
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false }, tooltip },
        scales: {
          x: { grid: { display: false }, border: { display: false } },
          y: { grid: { color: grid }, border: { display: false }, ticks: { callback: compact, maxTicksLimit: 6 } },
          y1: { position: 'right', grid: { display: false }, border: { display: false }, ticks: { callback: compact, maxTicksLimit: 6 } },
        },
      },
    }));
  }

  // Donut by category
  const el2 = $('#ch-donut');
  if (el2) {
    const rows = categoryBreakdown(S.month);
    S.charts.push(new Chart(el2, {
      type: 'doughnut',
      data: { labels: rows.map(r => r.c.name), datasets: [{ label: 'Spent', data: rows.map(r => r.amount), backgroundColor: rows.map(r => r.c.color), borderColor: v('--surface'), borderWidth: 3, hoverOffset: 6 }] },
      options: {
        maintainAspectRatio: false, cutout: '72%',
        plugins: { legend: { display: false }, tooltip: { ...tooltip, callbacks: { label: ctx => ` ${money(ctx.parsed)}` } } },
      },
    }));
  }

  // Cumulative daily spending: this month vs previous
  const el3 = $('#ch-pace');
  if (el3) {
    const cumulative = ym => {
      const days = daysIn(ym);
      const perDay = new Array(days).fill(0);
      for (const t of S.data.transactions) {
        if (t.paid && t.type === 'expense' && ymOf(t.date) === ym) perDay[Number(t.date.slice(8)) - 1] += t.amount;
      }
      let run = 0;
      return perDay.map(x => round2(run += x));
    };
    const cur = cumulative(S.month);
    const prev = cumulative(ymAdd(S.month, -1));
    const isNow = S.month === ymNow();
    const today = Number(todayISO().slice(8));
    const len = Math.max(cur.length, prev.length);
    S.charts.push(new Chart(el3, {
      type: 'line',
      data: {
        labels: Array.from({ length: len }, (_, i) => i + 1),
        datasets: [
          { label: ymShort(S.month), data: isNow ? cur.slice(0, today) : cur, borderColor: v('--spend'), backgroundColor: v('--spend') + '22', fill: true, borderWidth: 2.5, cubicInterpolationMode: 'monotone', pointRadius: 0 },
          { label: ymShort(ymAdd(S.month, -1)), data: prev, borderColor: v('--muted'), borderDash: [5, 4], borderWidth: 2, cubicInterpolationMode: 'monotone', pointRadius: 0 },
        ],
      },
      options: {
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false }, tooltip: { ...tooltip, callbacks: { title: items => `Day ${items[0].label}`, label: tooltip.callbacks.label } } },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { maxTicksLimit: 8 } },
          y: { grid: { color: grid }, border: { display: false }, ticks: { callback: compact, maxTicksLimit: 5 } },
        },
      },
    }));
  }
}

/* ---------- Settings view ---------- */

function viewSettings() {
  const st = S.data.settings;
  const catRows = type => catsOf(type).map(c => `
    <li><button class="row-btn" data-action="edit-cat" data-id="${esc(c.id)}">
      ${catIcon(c, 'sm')}
      <span class="row-text"><span class="row-title">${esc(c.name)}</span></span>
      <span class="amt ${c.budget > 0 ? '' : 'zero'}">${c.budget > 0 ? money(c.budget) : '—'}<small>${type === 'income' ? 'monthly target' : 'monthly budget'}</small></span>
    </button></li>`).join('');

  return `
    <div class="grid-2">
      <section class="card">
        <header class="card-head"><h2>General</h2></header>
        <div class="set-row"><span class="lbl">Currency symbol<small>Shown after every amount</small></span><input data-setting="currency" value="${esc(st.currency)}" maxlength="6"></div>
        <div class="set-row"><span class="lbl">Decimals<small>Show centavos or not</small></span>
          <select data-setting="decimals"><option value="2" ${st.decimals == 2 ? 'selected' : ''}>1,250.00</option><option value="0" ${st.decimals == 0 ? 'selected' : ''}>1,250</option></select></div>
        <div class="set-row"><span class="lbl">Appearance</span>
          <select data-setting="theme">${['auto', 'light', 'dark'].map(t => `<option value="${t}" ${st.theme === t ? 'selected' : ''}>${t === 'auto' ? 'Match device' : t[0].toUpperCase() + t.slice(1)}</option>`).join('')}</select></div>
        <div class="set-row"><span class="lbl">Category icons<small>Letters or emojis on categories</small></span>
          <select data-setting="iconStyle"><option value="initials" ${!['emoji', 'none'].includes(st.iconStyle) ? 'selected' : ''}>Initials (RG)</option><option value="emoji" ${st.iconStyle === 'emoji' ? 'selected' : ''}>Emojis</option><option value="none" ${st.iconStyle === 'none' ? 'selected' : ''}>Plain text</option></select></div>
      </section>

      <section class="card">
        <header class="card-head"><h2>Backup &amp; data</h2></header>
        <p class="hint" style="margin-bottom:12px">Your data is saved on your server in <b>data/cashflow.json</b>, with automatic hourly backups. You can also keep your own copy.</p>
        <div class="btn-row">
          <button class="btn" data-action="export-json">${ic('download', 18)} Backup (JSON)</button>
          <button class="btn" data-action="export-csv">${ic('download', 18)} Export CSV</button>
          <label class="btn">${ic('upload', 18)} Restore<input type="file" id="import-file" accept=".json,application/json" hidden></label>
        </div>
        <div class="set-row" style="margin-top:12px"><span class="lbl">Sync status<small>On your phone, pull down on any page to sync</small></span><span class="sync"></span></div>
        <div class="btn-row" style="margin-top:12px">
          <button class="btn" data-action="sync-now">${ic('refresh', 18)} Sync now</button>
          <button class="btn" data-action="force-update">${ic('download', 18)} Update app</button>
        </div>
      </section>

      <section class="card">
        <header class="card-head"><div><h2>Expense categories &amp; budgets</h2><span class="sub">Tap one to edit</span></div><button class="btn btn-sm" data-action="new-cat" data-type="expense">${ic('plus', 16)} Add</button></header>
        <ul class="list">${catRows('expense')}</ul>
      </section>

      <section class="card">
        <header class="card-head"><div><h2>Income categories &amp; targets</h2><span class="sub">Tap one to edit</span></div><button class="btn btn-sm" data-action="new-cat" data-type="income">${ic('plus', 16)} Add</button></header>
        <ul class="list">${catRows('income')}</ul>
      </section>

      ${remindersCard()}

      ${installCard()}

      <section class="card">
        <header class="card-head"><h2>Security</h2></header>
        <div class="btn-row">
          <button class="btn" data-action="change-password">${ic('lock', 18)} Change password</button>
          <button class="btn btn-danger" data-action="logout">${ic('logout', 18)} Log out</button>
        </div>
      </section>
    </div>`;
}

/* ======================================================================
   Sheets (forms)
   ====================================================================== */

let sheetTimer = null;
let sheetOpen = false;

function openSheet(title, body) {
  clearTimeout(sheetTimer);
  const sheet = $('#sheet');
  $('.sheet-panel', sheet).innerHTML = `
    <header class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-action="close-sheet" aria-label="Close">${ic('x')}</button></header>
    ${body}`;
  sheet.hidden = false;
  sheetOpen = true;
  document.body.classList.add('noscroll');
  syncBack();
  requestAnimationFrame(() => requestAnimationFrame(() => sheet.classList.add('open')));
  // Focus right away, still inside the tap: iOS only opens the keyboard for focus it sees as user-initiated.
  const focus = $('[autofocus]', sheet);
  if (focus) {
    focus.focus({ preventScroll: true });
    setTimeout(() => { if (document.activeElement !== focus) focus.focus({ preventScroll: true }); }, 60);
  }
}

function closeSheet() {
  const sheet = $('#sheet');
  if (sheet.hidden) return;
  sheetOpen = false;
  if (sheet.contains(document.activeElement)) document.activeElement.blur(); // drop the keyboard with the sheet
  sheet.classList.remove('open');
  document.body.classList.remove('noscroll');
  syncBack();
  sheetTimer = setTimeout(() => { sheet.hidden = true; $('.sheet-panel', sheet).innerHTML = ''; }, 260);
}

const typeSeg = (type, name = 'type') => `
  <div class="seg">
    <label class="t-expense"><input type="radio" name="${name}" value="expense" ${type === 'expense' ? 'checked' : ''}><span>${ic('up', 16)} Expense</span></label>
    <label class="t-income"><input type="radio" name="${name}" value="income" ${type === 'income' ? 'checked' : ''}><span>${ic('down', 16)} Income</span></label>
  </div>`;

/** Categories only ever used by fixed payments: those are marked done from the Month list, not added by hand. */
function fixedOnlyCats() {
  const now = ymNow();
  const fixed = new Set(S.data.recurring.filter(r => !r.end || r.end >= now).map(r => r.category));
  for (const t of S.data.transactions) if (!t.recurringId) fixed.delete(t.category);
  return fixed;
}

/** Category picker. hideFixed (new-entry form) tucks fixed-only categories behind a "More" chip. */
function catGrid(type, selected, hideFixed = false) {
  const all = catsOf(type);
  const fixed = hideFixed ? fixedOnlyCats() : new Set();
  let list = all.filter(c => !fixed.has(c.id) || c.id === selected);
  if (!list.length) list = all;
  const more = list.length < all.length
    ? `<button type="button" class="cat-chip cat-new" data-action="cat-all" data-type="${type}"><span><i>…</i>Fixed</span></button>` : '';
  const sel = [selected, otherCat(type)].find(id => id && list.some(c => c.id === id)) || list[0]?.id;
  return list.map(c => `
    <label class="cat-chip" style="--c:${esc(c.color)}">
      <input type="radio" name="category" value="${esc(c.id)}" ${c.id === sel ? 'checked' : ''} required>
      <span>${plainCats() ? '' : `<i>${glyph(c)}</i>`}${esc(c.name)}</span>
    </label>`).join('') +
    more + `<button type="button" class="cat-chip cat-new" data-action="inline-cat" data-type="${type}"><span><i>＋</i>New</span></button>`;
}

/** The new-entry form's grid hides fixed-only categories; every other picker shows them all. */
const gridHidesFixed = grid => grid?.dataset.hideFixed === '1';

/** Collapsed category picker (entry form): show the chosen category; optionally close the grid. */
function syncCatPick(close = false) {
  const pick = $('#cat-pick');
  if (!pick) return;
  const c = cat($('input[name="category"]:checked', pick)?.value || '');
  $('#cat-current', pick).innerHTML = `<i style="--c:${esc(c.color)}"></i>${esc(c.name)}`;
  if (close) pick.open = false;
}

/** Small inline editor that replaces the "+ New" chip, so a category can be created mid-entry. */
function inlineCatEditor(type) {
  return `
    <div class="inline-cat" data-type="${type}">
      ${useEmoji() ? '<input class="ic-emoji" value="📦" maxlength="8" aria-label="Icon">' : ''}
      <input class="ic-name" placeholder="New ${type} category" maxlength="40" aria-label="Category name">
      <button type="button" class="btn btn-primary btn-sm" data-action="inline-cat-save">Add</button>
      <button type="button" class="icon-btn" data-action="inline-cat-cancel" aria-label="Cancel">${ic('x', 18)}</button>
    </div>`;
}

/** Pick the preferred category if it still exists, otherwise the first of that type. */
const pickCat = (type, preferred) => (catsOf(type).some(c => c.id === preferred) ? preferred : catsOf(type)[0]?.id || '');

/** Grow the big amount input with its content so the currency sits right beside the number. */
const amountWidth = text => `${Math.max(1, text.length) + 0.4}ch`;

const amountField = (type, value, focus = true) => `
  <label class="amount-field ${type}">
    <input name="amount" inputmode="decimal" autocomplete="off" placeholder="0" value="${value ? round2(value) : ''}" style="width:${amountWidth(value ? String(round2(value)) : '')}" required ${focus ? 'autofocus' : ''} aria-label="Amount">
    <span class="cur">${esc(S.data.settings.currency)}</span>
  </label>`;

/** Default date for a new entry: today if viewing this month, else the 1st of the viewed month. */
const defaultDate = () => (S.month === ymNow() ? todayISO() : `${S.month}-01`);

const dateField = t => `
        <label class="field"><span class="label" id="tx-date-label">${t.paid ? 'Date' : 'Planned date'}</span><input type="date" name="date" value="${esc(t.date)}" required></label>`;
const paidToggle = t => `
        <label class="field paid-toggle"><span class="label" id="tx-paid-label">${t.type === 'income' ? 'Received' : 'Paid'}</span>
          <span class="switch"><input type="checkbox" name="paid" ${t.paid ? 'checked' : ''}><span class="track"></span></span></label>`;
const datePaidFields = t => `
      <div class="with-side">${dateField(t)}${paidToggle(t)}
      </div>`;

/** Optional part payment: a quiet button that turns into an amount box. Not for fixed payments, which are linked to their month. */
const partField = t => (t.recurringId ? '' : `
        <div class="part" id="tx-part" ${t.paid ? 'hidden' : ''}>
          <button type="button" class="btn" data-action="part-open">Pay in parts</button>
          <label class="field" hidden><span class="label" id="tx-part-label">${t.type === 'income' ? 'Received now' : 'Paying now'}</span><input name="part" inputmode="decimal" placeholder="0" autocomplete="off"></label>
        </div>`);

function updatePartHint() {
  const hint = $('#tx-part-hint');
  if (!hint) return;
  const form = hint.closest('form');
  const total = parseAmount(form.elements.amount.value) || 0;
  const part = parseAmount(form.elements.part.value) || 0;
  hint.hidden = !(part > 0 && total > 0);
  hint.textContent = part > total ? 'That is more than the full amount'
    : part === total ? 'That is the full amount' : `${money(total - part)} stays planned`;
}

function partSummary(t) {
  const p = partInfo(t);
  if (!p) return '';
  const done = t.type === 'income' ? 'received' : 'paid';
  return `<p class="hint part-sum">${t.paid ? `Part of ${money(p.total)}` : 'Amount still left'} · ${money(p.paid)} of ${money(p.total)} ${done}</p>`;
}

const catPickField = (label, type, selected, hideFixed) => `
      <div class="field"><span class="label">${label}</span>
        <details class="cat-pick" id="cat-pick">
          <summary><span id="cat-current"></span>${ic('chevron', 18)}</summary>
          <div class="cat-grid" id="cat-grid" ${hideFixed ? 'data-hide-fixed="1"' : ''}>${catGrid(type, selected, hideFixed)}</div>
        </details>
      </div>`;

/** Project picker: only there when a project can be chosen, and only for expenses. An archived project stays listed on its own entries. */
function projectField(type, selected, label = 'Project') {
  const list = S.data.projects.filter(p => !p.archived || p.id === selected);
  if (!list.length) return '';
  return `
      <label class="field project-field" ${type === 'income' ? 'hidden' : ''}><span class="label">${label}</span>
        <select name="project"><option value="">None</option>${list.map(p => `<option value="${esc(p.id)}" ${p.id === selected ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`;
}

function initCatPick() {
  syncCatPick();
  // Opening the picker: bring the whole grid into view above the Add button.
  $('#cat-pick')?.addEventListener('toggle', e => {
    if (e.target.open) e.target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

function txForm(t, projectId = '') {
  const isNew = !t;
  // New entries default to planned: most are expected expenses, marked paid later.
  t = t || { type: 'expense', amount: '', category: '', date: defaultDate(), note: '', paid: false, projectId };
  openSheet(isNew ? 'New entry' : 'Edit entry', `
    <form class="form" data-form="tx">
      <input type="hidden" name="id" value="${esc(t.id || '')}">
      ${typeSeg(t.type)}
      ${amountField(t.type, t.amount, isNew)}
      ${partSummary(t)}
      <div class="with-side">
        <label class="field"><span class="label">Description</span><input name="note" value="${esc(t.note || '')}" placeholder="What is it for? (optional)" maxlength="80" autocomplete="off" enterkeyhint="done"></label>${paidToggle(t)}
      </div>
      <div class="with-side">${dateField(t)}${partField(t)}
      </div>
      ${t.recurringId ? '' : '<p class="hint part-hint" id="tx-part-hint" aria-live="polite" hidden></p>'}
      ${catPickField('Category', t.type, t.category, isNew)}
      ${projectField(t.type, t.projectId)}
      <label class="field"><span class="label">Notes</span><textarea class="short" name="details" rows="2" maxlength="1000" placeholder="Anything to remember (optional)">${esc(t.details || '')}</textarea></label>
      ${!isNew && !t.paid && !t.recurringId
        ? `<button type="button" class="btn btn-block" data-action="move-next" data-id="${esc(t.id)}">${ic('next', 18)} Move to ${ymLabel(ymAdd(ymOf(t.date), 1))}</button>` : ''}
      <div class="sheet-actions">
        ${isNew
          ? `<button type="button" class="btn" data-action="list-paste">${ic('copy', 18)} Paste list</button>`
          : `<button type="button" class="btn btn-danger" data-action="delete-tx" data-id="${esc(t.id)}">${ic('trash', 18)} Delete</button>`}
        <button class="btn btn-primary btn-lg">${isNew ? 'Add' : 'Save'}</button>
      </div>
    </form>`);
  initCatPick();
}

/* ---------- paste a list: one entry per line, all in one category ---------- */

const NOTE_MAX = 80;

/** Lines of a pasted list, without blanks or list markers ("- x", "• x", "1. x"). A leading "1 pá" is a quantity and stays. */
const listLines = text => String(text).split(/[\r\n]+/)
  .map(l => l.replace(/^\s*(?:[-–—•*·]\s+|\d+[.)]\s+)/, '').trim().slice(0, NOTE_MAX))
  .filter(Boolean);

function listPasteForm() {
  const project = $('#sheet [name="project"]')?.value || ''; // carried over from the sheet being replaced
  openSheet('Paste a list', `
    <form class="form" data-form="list-paste">
      <input type="hidden" name="project" value="${esc(project)}">
      <label class="field"><span class="label">One item per line</span>
        <textarea name="text" rows="8" autofocus autocomplete="off" placeholder="200 blocos de 15&#10;8 sacos de cimento&#10;20 varões 8mm"></textarea></label>
      <div class="sheet-actions"><button class="btn btn-primary btn-lg">Set prices</button></div>
    </form>`);
}

const listRow = (note = '') => `
        <li class="list-row">
          <input name="note" value="${esc(note)}" maxlength="${NOTE_MAX}" placeholder="Item" autocomplete="off" enterkeyhint="next" aria-label="Item">
          <input name="price" inputmode="decimal" placeholder="0" autocomplete="off" enterkeyhint="next" aria-label="Price of ${esc(note || 'item')}">
          <button type="button" class="icon-btn" data-action="list-remove" aria-label="Remove ${esc(note || 'item')}">${ic('x', 16)}</button>
          <button type="button" class="list-unit" data-action="list-unit" aria-pressed="false" hidden></button>
        </li>`;

/** Quantity a line starts with: "200 blocos" → 200, "1,5 kg" → 1.5, "1.000 blocos" → 1000. No number → 1. */
function lineQty(note) {
  const m = /^\d+(?:[.,]\d+)*/.exec(String(note).trim());
  if (!m) return 1;
  const n = Number(/^\d{1,3}(?:[.,]\d{3})+$/.test(m[0]) ? m[0].replace(/[.,]/g, '') : m[0].replace(',', '.'));
  return n > 0 ? n : 1;
}

/** What a row will be saved as: the price typed, times the quantity when "Per unit" is on. */
function listRowAmount(row) {
  const price = parseAmount($('[name="price"]', row).value) || 0;
  return round2(price * (row.classList.contains('unit') ? lineQty($('[name="note"]', row).value) : 1));
}

function listPriceForm(lines, projectId = '') {
  const t = { type: 'expense', category: '', date: defaultDate(), paid: false };
  openSheet('Set prices', `
    <form class="form" data-form="list">
      ${typeSeg(t.type)}
      ${catPickField('Category for all lines', t.type, t.category, true)}
      ${projectField(t.type, projectId, 'Project for all lines')}
      ${datePaidFields(t)}
      <div class="field"><span class="label">Price of each line (${esc(S.data.settings.currency)})</span>
        <ul class="list-rows">${lines.map(listRow).join('')}</ul>
        <button type="button" class="link sm list-more" data-action="list-add-row">+ Add line</button>
      </div>
      <div class="sheet-actions"><button class="btn btn-primary btn-lg" id="list-add"></button></div>
    </form>`);
  initCatPick();
  updateListTotal();
}

function updateListTotal() {
  const rows = $$('#sheet .list-row');
  for (const row of rows) {
    const qty = lineQty($('[name="note"]', row).value);
    const on = row.classList.contains('unit');
    const btn = $('.list-unit', row);
    btn.hidden = qty === 1; // nothing to multiply
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? `Per unit × ${qty} = ${fmtNumber(listRowAmount(row))}` : `Per unit? × ${qty}`;
  }
  const n = rows.length;
  $('#list-add').textContent = `Add ${n} ${n === 1 ? 'entry' : 'entries'} · ${money(sum(rows, listRowAmount))}`;
}

/** Enter walks down the prices, so a whole list can be typed without tapping each box. */
function listEnter(input) {
  const row = input.closest('.list-row');
  const price = $('[name="price"]', row);
  const next = input === price ? row.nextElementSibling && $('[name="price"]', row.nextElementSibling) : price;
  if (!next) return input.blur();
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: 'nearest' });
}

function payForm(p) {
  const r = S.data.recurring.find(x => x.id === p.rid);
  const verb = p.type === 'income' ? 'received' : 'paid';
  const ahead = p.ym > ymNow();
  openSheet(p.note, `
    <form class="form" data-form="pay">
      <input type="hidden" name="rid" value="${esc(p.rid)}">
      <input type="hidden" name="ym" value="${esc(p.ym)}">
      <p class="hint" style="text-align:center">${ic('repeat', 12).replace('class="ic"', 'class="ic" style="display:inline;vertical-align:-1px"')} Fixed ${p.type} · ${esc(cat(p.category).name)}</p>
      ${amountField(p.type, p.amount)}
      <p class="hint" style="text-align:center;margin-top:-10px">${p.custom
        ? `Changed for ${ymLabel(p.ym)} · default ${money(r.amount)} on day ${r.day} · <button type="button" class="link" data-action="month-amount-reset" data-rid="${esc(p.rid)}" data-ym="${esc(p.ym)}">Reset</button>`
        : `Default: ${money(r.amount)} on day ${r.day} of every month`}</p>
      <label class="field"><span class="label">Date ${verb}</span><input type="date" name="date" value="${ahead ? todayISO() : p.date}" required><span class="hint">For ${ymLabel(p.ym)}, even if you ${p.type === 'income' ? 'receive' : 'pay'} it in another month.</span></label>
      <button class="btn btn-primary btn-lg btn-block">${ic('check')} Mark as ${verb}</button>
      <button type="button" class="btn btn-block" data-action="month-amount" data-rid="${esc(p.rid)}" data-ym="${esc(p.ym)}">Not ${verb} yet — save amount${ahead ? '' : ' &amp; date'} for ${ymLabel(p.ym)}</button>
      <div class="btn-row" style="justify-content:center">
        <button type="button" class="btn btn-ghost btn-sm" data-action="skip" data-rid="${esc(p.rid)}" data-ym="${esc(p.ym)}">${ic('skip', 16)} Skip ${monthName(p.ym)}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="edit-recurring" data-id="${esc(r.id)}">${ic('edit', 16)} Edit fixed payment</button>
      </div>
    </form>`);
}

function recurringForm(r) {
  const isNew = !r;
  r = r || { type: 'expense', name: '', amount: '', category: '', day: 1, start: S.month < ymNow() ? ymNow() : S.month, end: null };
  openSheet(isNew ? 'New fixed payment' : 'Edit fixed payment', `
    <form class="form" data-form="recurring">
      <input type="hidden" name="id" value="${esc(r.id || '')}">
      ${typeSeg(r.type)}
      ${amountField(r.type, r.amount)}
      <p class="hint" style="text-align:center;margin-top:-10px">Default amount for every month</p>
      <label class="field"><span class="label">Name</span><input name="name" value="${esc(r.name)}" placeholder="e.g. Rent, Salary, Internet" required maxlength="60"></label>
      <div class="field"><span class="label">Category</span><div class="cat-grid" id="cat-grid">${catGrid(r.type, r.category)}</div></div>
      <div class="field-row">
        <label class="field"><span class="label">Planned day of month</span><input type="number" name="day" min="1" max="31" value="${r.day}" inputmode="numeric" required></label>
        <label class="field"><span class="label">Starts</span><input type="month" name="start" value="${esc(r.start)}" placeholder="YYYY-MM" pattern="\\d{4}-\\d{2}" required></label>
      </div>
      <label class="field"><span class="label">Ends (optional)</span><input type="month" name="end" value="${esc(r.end || '')}" placeholder="YYYY-MM" pattern="\\d{4}-\\d{2}"><span class="hint">Leave empty if it never ends. Changing the default doesn't touch months already paid.</span></label>
      ${isNew ? '' : `
      <div class="field"><span class="label">Changes for specific months</span>
        <ul class="ov-list" id="ov-list">${overrideList(r)}</ul>
        <div class="ov-add">
          <input type="month" class="ov-month" value="${ymAdd(ymNow(), 1)}" placeholder="YYYY-MM" aria-label="Month">
          <input class="ov-amount" inputmode="decimal" placeholder="Amount" aria-label="Amount for that month">
          <input class="ov-day" type="number" min="1" max="31" inputmode="numeric" placeholder="Day" aria-label="Planned day for that month">
          <button type="button" class="btn btn-sm" data-action="ov-add" data-rid="${esc(r.id)}">Set</button>
        </div>
        <span class="hint">Change the amount, the day, or both. Every other month uses the default. You can also tap the payment on the Month screen.</span>
      </div>`}
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger" data-action="delete-recurring" data-id="${esc(r.id)}">${ic('trash', 18)} Delete</button>`}
        <button class="btn btn-primary btn-lg">${isNew ? 'Create' : 'Save'}</button>
      </div>
    </form>`);
}

/** "Money I have now": the point carrying over starts from. */
function carryForm() {
  const have = inHand();
  openSheet('Money I have now', `
    <form class="form" data-form="carry">
      <p class="hint">Add up what you have today: bank, mobile money and cash. From ${ymLabel(ymNow())} on, what’s left moves into the next month. Earlier months stay as they are.</p>
      <label class="field"><span class="label">Total (${esc(S.data.settings.currency)})</span><input name="amount" inputmode="decimal" value="${have != null && have >= 0 ? have : ''}" required autocomplete="off" autofocus></label>
      <div class="sheet-actions">
        ${have != null ? '<button type="button" class="btn" data-action="carry-off">Stop carrying over</button>' : ''}
        <button class="btn btn-primary btn-lg">Save</button>
      </div>
    </form>`);
}

function overrideList(r) {
  const months = [...new Set([...Object.keys(r.overrides || {}), ...Object.keys(r.days || {})])].sort();
  if (!months.length) return '<li class="hint">None — the default is used every month.</li>';
  return months.map(ym => `
    <li><span>${ymLabel(ym)}</span><b class="num">${[hasOverride(r, ym) && money(r.overrides[ym]), hasDayChange(r, ym) && `day ${r.days[ym]}`].filter(Boolean).join(' · ')}</b>
    <button type="button" class="icon-btn" data-action="ov-remove" data-rid="${esc(r.id)}" data-ym="${ym}" aria-label="Use default for ${ymLabel(ym)}">${ic('x', 16)}</button></li>`).join('');
}

/**
 * Change a single month of a fixed payment. Pass amount and/or day: null resets it to the default,
 * undefined leaves it as is.
 */
function setOverride(rid, ym, amount, day) {
  mutate(d => {
    const r = d.recurring.find(x => x.id === rid);
    r.overrides = { ...(r.overrides || {}) };
    r.days = { ...(r.days || {}) };
    if (amount !== undefined) {
      if (amount == null || amount === r.amount) delete r.overrides[ym];
      else r.overrides[ym] = amount;
    }
    if (day !== undefined) {
      if (day == null || day === r.day) delete r.days[ym];
      else r.days[ym] = day;
    }
  });
  const list = $('#ov-list');
  if (list) list.innerHTML = overrideList(S.data.recurring.find(x => x.id === rid));
}

const EMOJIS = ['🏠', '🛒', '🚗', '⛽', '💡', '💧', '📱', '🌐', '🩺', '💊', '🎓', '📚', '👨‍👩‍👧', '👶', '🍽️', '☕', '🎉', '🛍️', '👕', '✈️', '🏦', '💳', '🧾', '🎁', '⛪', '🐶', '🔧', '💼', '💰', '📈', '🏪', '🧑‍💻'];
const GOAL_EMOJIS = ['🎯', '🚗', '💻', '🏠', '✈️', '🎧', '🏋️', '📷', '🪑', '💍', '🎓', '🏖️', '📱', '🛋️', '🐶', '🏦'];
const COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#10b981', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#f43f5e', '#64748b'];

const budgetLabel = type => `${type === 'income' ? 'Monthly target' : 'Monthly budget'} (${esc(S.data.settings.currency)})`;
const budgetHint = type => type === 'income'
  ? 'How much you expect to receive each month. Shown next to what you actually received.'
  : 'A monthly spending limit. Leave empty for no limit.';

function catForm(c, type) {
  const isNew = !c;
  c = c || { name: '', icon: '📦', color: COLORS[Math.floor(Math.random() * COLORS.length)], type, budget: 0 };
  openSheet(isNew ? 'New category' : 'Edit category', `
    <form class="form" data-form="category">
      <input type="hidden" name="id" value="${esc(c.id || '')}">
      ${typeSeg(c.type, 'ctype')}
      <div class="field-row" style="grid-template-columns:${useEmoji() ? '80px 1fr' : '1fr'}">
        ${useEmoji()
          ? `<label class="field"><span class="label">Icon</span><input name="icon" value="${esc(c.icon)}" maxlength="8" style="text-align:center;font-size:22px;padding:8px" required></label>`
          : `<input type="hidden" name="icon" value="${esc(c.icon)}">`}
        <label class="field"><span class="label">Name</span><input name="name" value="${esc(c.name)}" required maxlength="40" autofocus></label>
      </div>
      ${useEmoji() ? `<div class="emoji-pick">${EMOJIS.map(e => `<button type="button" data-action="pick-emoji" data-emoji="${e}">${e}</button>`).join('')}</div>` : ''}
      <div class="field"><span class="label">Color</span>
        <div class="field-row" style="grid-template-columns:70px 1fr;align-items:center"><input type="color" name="color" value="${esc(c.color)}">
        <div class="swatches">${COLORS.map(x => `<button type="button" style="--c:${x}" data-action="pick-color" data-color="${x}" aria-label="${x}"></button>`).join('')}</div></div>
      </div>
      <label class="field"><span class="label" id="cat-budget-label">${budgetLabel(c.type)}</span><input name="budget" inputmode="decimal" value="${c.budget || ''}" placeholder="None"><span class="hint" id="cat-budget-hint">${budgetHint(c.type)}</span></label>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger" data-action="delete-cat" data-id="${esc(c.id)}">${ic('trash', 18)} Delete</button>`}
        <button class="btn btn-primary btn-lg">${isNew ? 'Create' : 'Save'}</button>
      </div>
    </form>`);
}

function passwordForm() {
  openSheet('Change password', `
    <form class="form" data-form="password">
      <label class="field"><span class="label">Current password</span><input type="password" name="current" autocomplete="current-password" required autofocus></label>
      <label class="field"><span class="label">New password</span><input type="password" name="next" autocomplete="new-password" minlength="6" required></label>
      <label class="field"><span class="label">Repeat new password</span><input type="password" name="confirm" autocomplete="new-password" minlength="6" required></label>
      <p class="form-error" id="pw-error"></p>
      <button class="btn btn-primary btn-lg">Update password</button>
      <p class="hint">Other devices will be logged out.</p>
    </form>`);
}

const monthInput = (name, value) =>
  `<input type="month" name="${name}" value="${esc(value || '')}" placeholder="YYYY-MM" pattern="\\d{4}-\\d{2}">`;

function goalForm(g) {
  const isNew = !g;
  g = g || { name: '', icon: '🎯', color: COLORS[Math.floor(Math.random() * COLORS.length)], target: '', deadline: '' };
  openSheet(isNew ? 'New goal' : 'Edit goal', `
    <form class="form" data-form="goal">
      <input type="hidden" name="id" value="${esc(g.id || '')}">
      <div class="field-row" style="grid-template-columns:${useEmoji() ? '80px 1fr' : '1fr'}">
        ${useEmoji()
          ? `<label class="field"><span class="label">Icon</span><input name="icon" value="${esc(g.icon)}" maxlength="8" style="text-align:center;font-size:22px;padding:8px" required></label>`
          : `<input type="hidden" name="icon" value="${esc(g.icon)}">`}
        <label class="field"><span class="label">What do you want or need?</span><input name="name" value="${esc(g.name)}" placeholder="e.g. MacBook, New tyres, Sofa" required maxlength="50" autofocus></label>
      </div>
      ${useEmoji() ? `<div class="emoji-pick">${GOAL_EMOJIS.map(e => `<button type="button" data-action="pick-emoji" data-emoji="${e}">${e}</button>`).join('')}</div>` : ''}
      <div class="field-row">
        <label class="field"><span class="label">Price (${esc(S.data.settings.currency)})</span><input name="target" inputmode="decimal" value="${g.target || ''}" placeholder="Not known yet"></label>
        <label class="field"><span class="label">When (optional)</span>${monthInput('deadline', g.deadline)}</label>
      </div>
      <div class="field"><span class="label">Color</span><input type="hidden" name="color" value="${esc(g.color)}">
        <div class="swatches">${COLORS.map(x => `<button type="button" class="${x === g.color ? 'sel' : ''}" style="--c:${x}" data-action="pick-color" data-color="${x}" aria-label="${x}"></button>`).join('')}</div></div>
      ${isNew ? '' : `<button type="button" class="btn btn-block" data-action="goal-move" data-id="${esc(g.id)}">${ic('next', 18)} Move to ${ymLabel(ymNow())}</button>`}
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger" data-action="delete-goal" data-id="${esc(g.id)}">${ic('trash', 18)} Delete</button>`}
        <button class="btn btn-primary btn-lg">${isNew ? 'Create goal' : 'Save'}</button>
      </div>
    </form>`);
}

function debtForm(d, type = 'owe') {
  const isNew = !d;
  d = d || { type, name: '', total: '', initial: 0, due: '', note: '' };
  openSheet(isNew ? 'New debt' : 'Edit debt', `
    <form class="form" data-form="debt">
      <input type="hidden" name="id" value="${esc(d.id || '')}">
      <div class="seg">
        <label class="t-expense"><input type="radio" name="dtype" value="owe" ${d.type !== 'lent' ? 'checked' : ''}><span>I owe</span></label>
        <label class="t-income"><input type="radio" name="dtype" value="lent" ${d.type === 'lent' ? 'checked' : ''}><span>Owed to me</span></label>
      </div>
      <label class="field"><span class="label">Person or reason</span><input name="name" value="${esc(d.name)}" placeholder="e.g. Kota, Samora, AC repair" required maxlength="50" autofocus></label>
      <div class="field-row">
        <label class="field"><span class="label">Total amount</span><input name="total" inputmode="decimal" value="${d.total || ''}" required></label>
        <label class="field"><span class="label">Already paid</span><input name="initial" inputmode="decimal" value="${d.initial || ''}" placeholder="0"></label>
      </div>
      <label class="field"><span class="label">Due (optional)</span>${monthInput('due', d.due)}</label>
      <label class="field"><span class="label">Description</span><input name="note" value="${esc(d.note || '')}" placeholder="Optional" maxlength="80"></label>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger" data-action="delete-debt" data-id="${esc(d.id)}">${ic('trash', 18)} Delete</button>`}
        <button class="btn btn-primary btn-lg">${isNew ? 'Add debt' : 'Save'}</button>
      </div>
    </form>`);
}

/** "Pay / receive a debt": creates a linked transaction. */
function debtPayForm(item) {
  const left = debtLeft(item);
  const income = item.type === 'lent';
  openSheet(income ? `Received from ${item.name}` : `Pay ${item.name}`, `
    <form class="form" data-form="debt-pay">
      <input type="hidden" name="id" value="${esc(item.id)}">
      <p class="hint" style="text-align:center">${money(left)} remaining</p>
      ${amountField(income ? 'income' : 'expense', left)}
      <div class="field"><span class="label">Category in cashflow</span>
        <div class="cat-grid" id="cat-grid">${catGrid(income ? 'income' : 'expense', pickCat(income ? 'income' : 'expense', income ? 'other-in' : 'debt'))}</div></div>
      <label class="field"><span class="label">Date</span><input type="date" name="date" value="${todayISO()}" required></label>
      <button class="btn btn-primary btn-lg btn-block">${ic('check')} ${income ? 'Record payment received' : 'Record payment'}</button>
    </form>`);
}

function noteForm(n) {
  const isNew = !n;
  n = n || { title: '', text: '', amount: '', remind: '', log: [], done: false };
  const log = [...n.log].sort((a, b) => b.date.localeCompare(a.date)).map(l => `
    <li><span class="row-text"><span class="row-title">${esc(l.text || (l.amount < 0 ? 'Gave back' : 'Got more'))}</span><span class="row-sub">${dateShort(l.date)}</span></span>
      <span class="amt ${l.amount < 0 ? 'expense' : 'income'}">${money(l.amount, true)}</span>
      <button type="button" class="icon-btn" data-action="note-log-remove" data-id="${esc(n.id)}" data-lid="${esc(l.id)}" aria-label="Remove">${ic('x', 16)}</button></li>`).join('');
  openSheet(isNew ? 'New note' : 'Note', `
    <form class="form" data-form="note">
      <input type="hidden" name="id" value="${esc(n.id || '')}">
      <label class="field"><span class="label">Title</span><input name="title" value="${esc(n.title)}" placeholder="e.g. Money my wife gave me to keep" required maxlength="60" ${isNew ? 'autofocus' : ''}></label>
      <label class="field"><span class="label">Note</span><textarea name="text" rows="4" maxlength="2000" placeholder="Anything to remember — who, why, what you agreed">${esc(n.text)}</textarea></label>
      <div class="field-row">
        <label class="field"><span class="label">Amount (${esc(S.data.settings.currency)})</span><input name="amount" inputmode="decimal" value="${n.amount || ''}" placeholder="Optional"></label>
        <label class="field"><span class="label">Remind me on</span><input type="date" name="remind" value="${esc(n.remind || '')}"></label>
      </div>
      ${log ? `<div class="field"><span class="label">Money in &amp; out · ${money(noteLeft(n))} left</span><ul class="list note-log">${log}</ul></div>` : ''}
      ${!isNew && noteHasMoney(n) && !n.done ? `<button type="button" class="btn btn-block" data-action="note-move" data-id="${esc(n.id)}">${ic('plusminus', 18)} Gave some back / got more</button>` : ''}
      ${isNew ? '' : `<button type="button" class="btn btn-block" data-action="note-done" data-id="${esc(n.id)}">${n.done ? `${ic('refresh', 18)} Open again` : `${ic('check', 18)} Mark as done`}</button>`}
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger" data-action="delete-note" data-id="${esc(n.id)}">${ic('trash', 18)} Delete</button>`}
        <button class="btn btn-primary btn-lg">${isNew ? 'Save note' : 'Save'}</button>
      </div>
    </form>`);
}

/** Record money given back (or more handed over) on a note. Never touches the cashflow. */
function noteMoveForm(n) {
  openSheet(n.title, `
    <form class="form" data-form="note-move">
      <input type="hidden" name="id" value="${esc(n.id)}">
      <div class="seg">
        <label class="t-expense"><input type="radio" name="dir" value="out" checked><span>${ic('up', 16)} Gave back / used</span></label>
        <label class="t-income"><input type="radio" name="dir" value="in"><span>${ic('down', 16)} Got more</span></label>
      </div>
      <p class="hint" style="text-align:center">${money(noteLeft(n))} left now</p>
      ${amountField('expense', 0)}
      <div class="field-row">
        <label class="field"><span class="label">Date</span><input type="date" name="date" value="${todayISO()}" required></label>
        <label class="field"><span class="label">What for</span><input name="text" placeholder="Optional" maxlength="60"></label>
      </div>
      <button class="btn btn-primary btn-lg btn-block">${ic('check')} Save</button>
    </form>`);
}

/** Moving a goal that has no price yet: ask for it first. */
function goalMoveForm(g) {
  const ym = ymNow();
  openSheet(`Move to ${ymLabel(ym)}`, `
    <form class="form" data-form="goal-move">
      <input type="hidden" name="id" value="${esc(g.id)}">
      <p class="hint" style="text-align:center">How much is <b>${esc(g.name)}</b>? It's added to ${ymLabel(ym)} as a planned expense.</p>
      ${amountField('expense', '')}
      <button class="btn btn-primary btn-lg btn-block">${ic('next')} Add to ${ymLabel(ym)}</button>
    </form>`);
}

/* ---------- calculator ---------- */

/**
 * Work out "12.5+3*(4-1)" without eval. "a+b%" adds b percent of a (1000+15% = 1150), like a phone calculator.
 * Returns NaN when the expression is incomplete or invalid.
 */
function calcEval(src) {
  const toks = String(src).match(/\d+\.?\d*|\.\d+|[-+*/()%]/g) || [];
  if (toks.join('') !== String(src).replace(/\s+/g, '')) return NaN;
  let i = 0;
  const factor = () => {
    const t = toks[i++];
    if (t === '-' || t === '+') { const f = factor(); return { v: t === '-' ? -f.v : f.v, pct: f.pct }; }
    let v;
    if (t === '(') { v = expr(); if (toks[i++] !== ')') return { v: NaN }; } else v = Number(t);
    if (toks[i] === '%') { i++; return { v: v / 100, pct: true }; }
    return { v, pct: false };
  };
  const term = () => {
    let f = factor();
    while (toks[i] === '*' || toks[i] === '/') {
      const op = toks[i++];
      const r = factor().v;
      f = { v: op === '*' ? f.v * r : f.v / r, pct: false };
    }
    return f;
  };
  function expr() {
    let v = term().v;
    while (toks[i] === '+' || toks[i] === '-') {
      const op = toks[i++];
      const t = term();
      const r = t.pct ? v * t.v : t.v;
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  const v = expr();
  return i === toks.length && Number.isFinite(v) ? Math.round(v * 1e8) / 1e8 : NaN;
}

/** Live result while typing: ignore a trailing operator and close any open brackets. */
function calcValue(expr = S.calc) {
  const open = (expr.match(/\(/g) || []).length - (expr.match(/\)/g) || []).length;
  return calcEval(expr.replace(/[-+*/(]+$/, '') + ')'.repeat(Math.max(0, open)));
}

const calcFmt = v => new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(v);
const calcPretty = expr => esc(expr)
  .replace(/(\d+)(\.\d*)?/g, (m, int, dec = '') => Number(int).toLocaleString('en-US') + dec)
  .replace(/[-+*/]/g, op => ` ${{ '-': '−', '+': '+', '*': '×', '/': '÷' }[op]} `);

const CALC_KEYS = [
  ['clear', 'C', 'fn'], ['back', '⌫', 'fn'], ['%', '%', 'fn'], ['/', '÷', 'op'],
  ['7', '7'], ['8', '8'], ['9', '9'], ['*', '×', 'op'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['-', '−', 'op'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['+', '+', 'op'],
  ['0', '0', 'wide'], ['.', '.'], ['=', '=', 'eq'],
];

function calcSheet() {
  openSheet('Calculator', `
    <div class="calc" id="calc">
      <div class="calc-screen">
        <div class="calc-expr" id="calc-expr"></div>
        <div class="calc-res num" id="calc-res"></div>
      </div>
      <div class="calc-keys">${CALC_KEYS.map(([k, label, cls = '']) =>
        `<button type="button" class="calc-key ${cls}" data-action="calc-key" data-k="${k}" aria-label="${k === 'back' ? 'Delete' : k === 'clear' ? 'Clear' : label}">${label}</button>`).join('')}</div>
      <div class="btn-row calc-actions">
        <button type="button" class="btn" data-action="calc-copy">${ic('copy', 18)} Copy</button>
        <button type="button" class="btn btn-primary" data-action="calc-use">${ic('plus', 18)} New entry</button>
      </div>
    </div>`);
  updateCalc();
}

function updateCalc() {
  const exprEl = $('#calc-expr');
  if (!exprEl) return;
  const v = calcValue();
  exprEl.innerHTML = S.calcPrev ? `${calcPretty(S.calcPrev)} =` : calcPretty(S.calc) || '&nbsp;';
  $('#calc-res').textContent = Number.isNaN(v) ? (S.calc ? '…' : '0') : calcFmt(v);
}

function calcPress(k) {
  let e = S.calc;
  const last = e.slice(-1);
  const isOp = c => '+-*/'.includes(c) && c !== '';
  // After "=", a number starts over; an operator carries on from the result.
  if (S.calcPrev && (/[\d.(]/.test(k))) e = '';
  S.calcPrev = '';
  if (/\d/.test(k)) {
    if (last === ')' || last === '%') e += '*';
    e += k;
  } else if (k === '.') {
    const num = e.match(/[\d.]*$/)[0];
    if (!num.includes('.')) e += num ? '.' : (last === ')' || last === '%' ? '*0.' : '0.');
  } else if (isOp(k)) {
    if (!e) e = k === '-' ? '-' : '';
    else if (isOp(last)) e = (k === '-' && '*/'.includes(last)) ? e + k : e.replace(/[-+*/]+$/, '') + k;
    else if (last === '(') e += k === '-' ? '-' : '';
    else e += k;
  } else if (k === '%') {
    if (/[\d)]/.test(last)) e += '%';
  } else if (k === '(') {
    if (/[\d)%]/.test(last)) e += '*';
    e += '(';
  } else if (k === ')') {
    const open = (e.match(/\(/g) || []).length - (e.match(/\)/g) || []).length;
    if (open > 0 && /[\d)%]/.test(last)) e += ')';
  } else if (k === 'back') {
    e = e.slice(0, -1);
  } else if (k === 'clear') {
    e = '';
  } else if (k === '=') {
    const v = calcValue(e);
    if (!Number.isNaN(v) && e && String(v) !== e) { S.calcPrev = e; e = String(v); }
  }
  S.calc = e;
  updateCalc();
}

/** Keyboard → calculator key, or null. */
function calcKeyOf(key) {
  if (/^[\d.+\-*/%()]$/.test(key)) return key;
  return { ',': '.', x: '*', X: '*', '×': '*', '÷': '/', Enter: '=', '=': '=', Backspace: 'back', Delete: 'clear', c: 'clear', C: 'clear' }[key] || null;
}

/* ======================================================================
   Actions & form handlers
   ====================================================================== */

function findPending(id, ym = S.month) {
  return pendingFor(ym).find(p => p.id === id);
}

function payPending(p, amount, date) {
  if (!p.virtual) {
    mutate(d => {
      const t = d.transactions.find(x => x.id === p.id);
      t.paid = true;
      if (ymOf(t.date) > ymNow()) { t.forYm = ymOf(t.date); t.date = todayISO(); } // paid early: the money moves today
    }, `Marked as ${p.type === 'income' ? 'received' : 'paid'}`);
    return;
  }
  mutate(d => d.transactions.push({
    id: uid(), created: Date.now(), type: p.type, amount, category: p.category, note: p.note, date, paid: true, recurringId: p.rid,
    ...(ymOf(date) !== p.ym ? { forYm: p.ym } : {}),
  }), `${p.note} ${p.type === 'income' ? 'received' : 'paid'}`);
}

/** A goal becomes a planned expense this month (ticked off later from the Month list) and leaves the goals list. */
function moveGoal(g, amount) {
  const ym = ymNow();
  mutate(d => {
    d.goals = d.goals.filter(x => x.id !== g.id);
    d.transactions.push({
      id: uid(), created: Date.now(), type: 'expense', amount, category: otherCat('expense'),
      note: g.name, date: todayISO(), paid: false, recurringId: null, goalId: g.id,
    });
  }, `${g.name} added to ${ymLabel(ym)}`);
}

/** Push unpaid one-off entries one month later, keeping the day (clamped to the month's length). */
function moveToNextMonth(ids) {
  const target = ymAdd(ymOf(S.data.transactions.find(t => t.id === ids[0]).date), 1);
  mutate(d => {
    for (const t of d.transactions) {
      if (!ids.includes(t.id)) continue;
      const ym = ymAdd(ymOf(t.date), 1);
      t.date = `${ym}-${pad(Math.min(Number(t.date.slice(8)), daysIn(ym)))}`;
    }
  }, `${ids.length === 1 ? 'Moved' : `${ids.length} entries moved`} to ${ymLabel(target)}`);
}

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const ACTIONS = {
  go: el => { S.view = el.dataset.view; closeSheet(); render(); window.scrollTo(0, 0); },
  add: () => txForm(),
  'list-paste': listPasteForm,
  'new-project': () => projectForm(),
  'open-project': el => projectSheet(projectOf(el.dataset.id)),
  'edit-project': el => projectForm(projectOf(el.dataset.id)),
  'project-add': el => txForm(null, el.dataset.id),
  'project-archive': el => {
    const p = projectOf(el.dataset.id);
    closeSheet();
    mutate(d => { d.projects.find(x => x.id === p.id).archived = !p.archived; }, p.archived ? `${p.name} reopened` : `${p.name} archived`);
  },
  'delete-project': el => {
    const p = projectOf(el.dataset.id);
    const n = projectTotals(p.id).list.length;
    if (!confirm(`Delete the project "${p.name}"?${n ? ` Its ${n} expense${n === 1 ? '' : 's'} stay in your months, without the project.` : ''}\n\nTip: Archive keeps it and hides it from the lists.`)) return;
    closeSheet();
    mutate(d => {
      d.projects = d.projects.filter(x => x.id !== p.id);
      for (const t of d.transactions) if (t.projectId === p.id) t.projectId = null;
    }, 'Project deleted');
  },
  'sel-project': selProjectSheet,
  'sel-project-set': el => {
    const ids = new Set(selTaggable().map(t => t.id));
    const id = el.dataset.id || null;
    closeSheet();
    mutate(d => { for (const t of d.transactions) if (ids.has(t.id)) t.projectId = id; },
      id ? `${ids.size} added to ${projectOf(id).name}` : `Project removed from ${ids.size}`);
    selEnd();
  },
  'list-add-row': () => {
    $('#sheet .list-rows').insertAdjacentHTML('beforeend', listRow());
    $('#sheet .list-row:last-child input').focus();
    updateListTotal();
  },
  'list-unit': el => {
    el.closest('.list-row').classList.toggle('unit');
    updateListTotal();
  },
  'list-remove': el => {
    el.closest('.list-row').remove();
    if ($('#sheet .list-row')) updateListTotal(); else listPasteForm();
  },
  'prev-month': () => { S.month = ymAdd(S.month, -1); render(); },
  'next-month': () => { S.month = ymAdd(S.month, 1); render(); },
  'this-month': () => { S.month = ymNow(); render(); },
  'goto-month': el => { S.month = el.dataset.ym; render(); },
  'close-sheet': closeSheet,
  filter: el => { S.filter = el.dataset.filter; render(); },
  'edit-tx': el => txForm(S.data.transactions.find(t => t.id === el.dataset.id)),
  'delete-tx': el => {
    closeSheet();
    const isPart = !!partRest(S.data, S.data.transactions.find(t => t.id === el.dataset.id));
    mutate(d => {
      // Deleting one part payment puts its amount back on what is still to pay.
      const gone = d.transactions.find(t => t.id === el.dataset.id);
      const rest = partRest(d, gone);
      if (rest) rest.amount = round2(rest.amount + gone.amount);
      d.transactions = d.transactions.filter(t => t !== gone);
    }, isPart ? 'Deleted · amount is planned again' : 'Entry deleted');
  },
  'part-open': el => {
    const box = el.nextElementSibling;
    el.hidden = true;
    box.hidden = false;
    $('input', box).focus({ preventScroll: true });
    box.scrollIntoView({ block: 'nearest' });
  },
  quickpay: el => {
    const p = findPending(el.dataset.id, el.dataset.ym);
    // Paying this month's or a later month's bill records today's date; catching up on an old month keeps the planned date.
    if (p) payPending(p, p.amount, p.ym >= ymNow() ? todayISO() : p.date);
  },
  'ahead-toggle': () => {
    S.ahead = !S.ahead;
    render();
    $('[data-action="ahead-toggle"]').focus({ preventScroll: true });
  },
  carry: carryForm,
  'carry-off': () => {
    closeSheet();
    mutate(d => { d.settings.carry = null; }, 'Months are separate again');
  },
  'open-pending': el => {
    const p = findPending(el.dataset.id, el.dataset.ym);
    if (!p) return;
    if (p.virtual) payForm(p); else txForm(p);
  },
  skip: el => {
    closeSheet();
    mutate(d => { const r = d.recurring.find(x => x.id === el.dataset.rid); r.skips = [...(r.skips || []), el.dataset.ym]; }, `Skipped for ${ymLabel(el.dataset.ym)}`);
  },
  'new-recurring': () => recurringForm(),
  'edit-recurring': el => recurringForm(S.data.recurring.find(r => r.id === el.dataset.id)),
  'delete-recurring': el => {
    const r = S.data.recurring.find(x => x.id === el.dataset.id);
    if (!confirm(`Delete "${r.name}"? Past payments stay in your history.\n\nTip: to stop it from a certain month, set an end month instead.`)) return;
    closeSheet();
    mutate(d => { d.recurring = d.recurring.filter(x => x.id !== r.id); }, 'Fixed payment deleted');
  },
  'new-cat': el => catForm(null, el.dataset.type),
  'edit-cat': el => catForm(S.data.categories.find(c => c.id === el.dataset.id)),
  'delete-cat': el => {
    const id = el.dataset.id;
    const used = S.data.transactions.filter(t => t.category === id).length + S.data.recurring.filter(r => r.category === id).length;
    if (used && !confirm(`This category is used by ${used} entr${used === 1 ? 'y' : 'ies'}. They will show as "Uncategorized". Delete anyway?`)) return;
    closeSheet();
    mutate(d => { d.categories = d.categories.filter(c => c.id !== id); }, 'Category deleted');
  },
  'move-next': el => {
    closeSheet();
    moveToNextMonth([el.dataset.id]);
  },
  'move-all-next': () => {
    const ids = pendingFor(S.month).filter(p => p.type === 'expense' && !isFixed(p)).map(p => p.id);
    if (ids.length && confirm(`Move ${ids.length} unpaid expenses to ${ymLabel(ymAdd(S.month, 1))}?`)) moveToNextMonth(ids);
  },
  install: async () => {
    if (!installPrompt) return installHelp();
    const prompt = installPrompt;
    installPrompt = null;
    prompt.prompt();
    await prompt.userChoice;
    updateInstallUI();
  },
  'install-dismiss': () => {
    try { localStorage.setItem('bbcash.installDismissed', '1'); } catch (e) { /* ignore */ }
    render();
  },
  'install-help': installHelp,
  'sync-now': syncNow,
  'push-on': pushOn,
  'push-off': pushOff,
  'push-test': pushTest,
  'force-update': forceUpdate,
  'month-amount': el => {
    const form = el.closest('form');
    const amount = parseAmount(form.amount.value);
    if (!(amount > 0)) return invalid(form, 'amount');
    const date = form.date.value;
    // A date outside the month is when it would be paid, not a new planned day.
    const day = ymOf(date) === el.dataset.ym ? Number(date.slice(8)) : undefined;
    closeSheet();
    setOverride(el.dataset.rid, el.dataset.ym, amount, day);
    toast(`Saved for ${ymLabel(el.dataset.ym)}`);
  },
  'month-amount-reset': el => {
    closeSheet();
    setOverride(el.dataset.rid, el.dataset.ym, null, null);
    toast('Back to the default amount and day');
  },
  'ov-add': el => {
    const box = el.closest('.ov-add');
    const ym = $('.ov-month', box).value;
    const rawAmount = $('.ov-amount', box).value.trim();
    const rawDay = $('.ov-day', box).value.trim();
    const amount = rawAmount ? parseAmount(rawAmount) : undefined;
    const day = rawDay ? Math.min(31, Math.max(0, Math.round(Number(rawDay)) || 0)) : undefined;
    if (!/^\d{4}-\d{2}$/.test(ym)) return $('.ov-month', box).focus();
    if (amount === undefined && day === undefined) return $('.ov-amount', box).focus();
    if (amount !== undefined && !(amount > 0)) return $('.ov-amount', box).focus(); // use "Skip this month" for zero
    if (day !== undefined && !day) return $('.ov-day', box).focus();
    setOverride(el.dataset.rid, ym, amount, day);
    $('.ov-amount', box).value = '';
    $('.ov-day', box).value = '';
    toast(`${ymLabel(ym)} updated`);
  },
  'ov-remove': el => setOverride(el.dataset.rid, el.dataset.ym, null, null),
  'inline-cat': el => {
    el.outerHTML = inlineCatEditor(el.dataset.type);
    $('#sheet .inline-cat .ic-name').focus();
  },
  'inline-cat-cancel': el => {
    const box = el.closest('.inline-cat');
    const grid = box.closest('.cat-grid');
    grid.innerHTML = catGrid(box.dataset.type, $('input[name="category"]:checked', grid)?.value, gridHidesFixed(grid));
  },
  'inline-cat-save': el => {
    const box = el.closest('.inline-cat');
    const name = $('.ic-name', box).value.trim();
    if (!name) { $('.ic-name', box).focus(); return; }
    const c = { id: uid(), name, icon: $('.ic-emoji', box)?.value.trim() || '📦', color: COLORS[Math.floor(Math.random() * COLORS.length)], type: box.dataset.type, budget: 0 };
    mutate(d => d.categories.push(c));
    toast(`Category "${name}" added`);
    const grid = box.closest('.cat-grid');
    grid.innerHTML = catGrid(c.type, c.id, gridHidesFixed(grid));
    syncCatPick(true);
  },
  'cat-all': el => {
    const grid = el.closest('.cat-grid');
    delete grid.dataset.hideFixed;
    grid.innerHTML = catGrid(el.dataset.type, $('input[name="category"]:checked', grid)?.value);
  },
  'pick-emoji': el => { $('#sheet [name="icon"]').value = el.dataset.emoji; },
  'pick-color': el => {
    $('#sheet [name="color"]').value = el.dataset.color;
    $$('#sheet .swatches button').forEach(b => b.classList.toggle('sel', b === el));
  },
  'new-goal': () => goalForm(),
  'edit-goal': el => goalForm(S.data.goals.find(g => g.id === el.dataset.id)),
  'goal-move': el => {
    const g = S.data.goals.find(x => x.id === el.dataset.id);
    // From the edit sheet, use the price as typed there, even if not saved yet.
    const form = el.closest('form[data-form="goal"]');
    const price = form ? parseAmount(form.target.value) : Number(g.target);
    if (price > 0) { closeSheet(); moveGoal(g, price); } else goalMoveForm(g);
  },
  'delete-goal': el => {
    const g = S.data.goals.find(x => x.id === el.dataset.id);
    if (!confirm(`Delete the goal "${g.name}"? Money already added stays in your cashflow history.`)) return;
    closeSheet();
    mutate(d => { d.goals = d.goals.filter(x => x.id !== g.id); }, 'Goal deleted');
  },
  'new-debt': el => debtForm(null, el.dataset.type),
  plan: el => {
    setPlanSection(el.dataset.plan);
    render();
    $(`[data-plan="${S.plan}"]`).focus({ preventScroll: true });
  },
  'edit-debt': el => debtForm(S.data.debts.find(x => x.id === el.dataset.id)),
  'debt-pay': el => debtPayForm(S.data.debts.find(x => x.id === el.dataset.id)),
  'delete-debt': el => {
    const debt = S.data.debts.find(x => x.id === el.dataset.id);
    if (!confirm(`Delete "${debt.name}"? Payments already made stay in your cashflow history.`)) return;
    closeSheet();
    mutate(d => { d.debts = d.debts.filter(x => x.id !== debt.id); }, 'Debt deleted');
  },
  'new-note': () => noteForm(),
  'edit-note': el => noteForm(S.data.notes.find(n => n.id === el.dataset.id)),
  'note-move': el => noteMoveForm(S.data.notes.find(n => n.id === el.dataset.id)),
  'note-done': el => {
    const id = el.dataset.id;
    const done = !S.data.notes.find(x => x.id === id).done;
    closeSheet();
    mutate(d => { d.notes.find(x => x.id === id).done = done; }, done ? 'Note marked as done' : 'Note opened again');
  },
  'note-log-remove': el => {
    const id = el.dataset.id;
    mutate(d => { const n = d.notes.find(x => x.id === id); n.log = n.log.filter(l => l.id !== el.dataset.lid); }, 'Removed');
    noteForm(S.data.notes.find(x => x.id === id));
  },
  'delete-note': el => {
    const n = S.data.notes.find(x => x.id === el.dataset.id);
    if (!confirm(`Delete the note "${n.title}"?`)) return;
    closeSheet();
    mutate(d => { d.notes = d.notes.filter(x => x.id !== n.id); }, 'Note deleted');
  },
  calc: calcSheet,
  'calc-key': el => calcPress(el.dataset.k),
  'calc-copy': () => {
    const v = calcValue();
    if (Number.isNaN(v)) return;
    navigator.clipboard?.writeText(String(v)).then(() => toast(`Copied ${calcFmt(v)}`), () => toast('Could not copy'));
  },
  'calc-use': () => {
    const v = round2(Math.abs(calcValue()));
    txForm();
    const input = $('#sheet [name="amount"]');
    if (input && v > 0) { input.value = String(v); input.style.width = amountWidth(input.value); }
  },
  'sel-start': () => {
    if (S.sel) return selEnd();
    S.sel = new Set();
    updateSelBar();
  },
  'sel-end': selEnd,
  'sel-calc': () => {
    const { vals } = selValues();
    S.calc = vals.map((v, i) => (v < 0 ? '-' : i ? '+' : '') + Math.abs(v)).join('');
    S.calcPrev = '';
    calcSheet();
  },
  undo: () => { const fn = S.undo; hideToast(); if (fn) fn(); },
  'export-json': () => download(`bbcash-backup-${todayISO()}.json`, JSON.stringify(S.data, null, 2), 'application/json'),
  'export-csv': () => {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Date', 'Type', 'Category', 'Description', 'Amount', 'Status', 'Fixed', 'Project', 'Notes']];
    [...S.data.transactions].sort((a, b) => a.date.localeCompare(b.date)).forEach(t =>
      rows.push([t.date, t.type, cat(t.category).name, t.note || '', t.type === 'income' ? t.amount : -t.amount, t.paid ? 'paid' : 'planned', t.recurringId ? 'yes' : '', projectOf(t.projectId)?.name || '', t.details || '']));
    download(`bbcash-${todayISO()}.csv`, '﻿' + rows.map(r => r.map(q).join(',')).join('\r\n'), 'text/csv');
  },
  'change-password': passwordForm,
  logout: async () => {
    if (S.dirty && !confirm('Some changes have not synced yet and will be lost. Log out anyway?')) return;
    try { await api('logout', {}); } catch (e) { /* ignore */ }
    localStorage.removeItem(CACHE_KEY);
    S.data = null;
    showAuth('login');
  },
};

const FORMS = {
  tx(form, fd) {
    const amount = parseAmount(fd.get('amount'));
    if (!(amount > 0)) return invalid(form, 'amount');
    const id = fd.get('id');
    const entry = {
      type: fd.get('type'), amount, category: fd.get('category'),
      date: fd.get('date'), note: fd.get('note').trim(), details: fd.get('details').trim(), paid: fd.get('paid') === 'on',
      projectId: fd.get('type') === 'expense' ? fd.get('project') || null : null,
    };
    let part = entry.paid ? 0 : parseAmount(fd.get('part') || '');
    if (Number.isNaN(part) || part > amount) return invalid(form, 'part');
    const plannedYm = ymOf(entry.date);
    if (part === amount) { part = 0; entry.paid = true; entry.date = todayISO(); } // all of it: simply paid
    // Paid now but dated in a later month: the money moves today, for that month.
    if (entry.paid && plannedYm > ymNow()) { entry.date = todayISO(); entry.forYm = plannedYm; }
    closeSheet();
    const done = entry.type === 'income' ? 'received' : 'paid';
    const message = part ? `${fmtShort(part)} ${done} · ${fmtShort(round2(amount - part))} left`
      : id ? 'Entry updated' : `${entry.type === 'income' ? 'Income' : 'Expense'} added`;
    mutate(d => {
      let t = d.transactions.find(x => x.id === id);
      if (t) {
        // Correcting a part payment changes what is left, not the full amount.
        const rest = partRest(d, t);
        if (rest) {
          rest.amount = round2(rest.amount + t.amount - amount);
          if (rest.amount <= 0) d.transactions = d.transactions.filter(x => x !== rest);
        }
        const before = t.date;
        Object.assign(t, entry);
        if (t.paid && t.recurringId && !t.forYm && ymOf(before) !== ymOf(t.date)) t.forYm = ymOf(before); // still the same month's bill
        if (!t.paid && t.forYm && t.date === before) t.date = `${t.forYm}-01`; // unpaid again: back to its own month
        if (!t.paid || t.forYm === ymOf(t.date)) delete t.forYm;
      } else {
        t = { id: uid(), created: Date.now(), recurringId: null, ...entry };
        d.transactions.push(t);
      }
      if (part) payPart(d, t, part);
    }, message);
    const saved = S.data.transactions.find(x => x.id === id) || entry;
    if (ymOf(saved.date) !== S.month && saved.forYm !== S.month) { S.month = ymOf(saved.date); render(); }
  },

  carry(form, fd) {
    const amount = parseAmount(fd.get('amount'));
    if (!fd.get('amount').trim() || Number.isNaN(amount)) return invalid(form, 'amount');
    const ym = ymNow();
    closeSheet();
    mutate(d => { d.settings.carry = { ym, start: round2(amount - paidNet(k => k >= ym)) }; }, 'Saved. What’s left now carries over');
  },

  'list-paste'(form, fd) {
    const lines = listLines(fd.get('text'));
    if (!lines.length) return invalid(form, 'text');
    listPriceForm(lines, fd.get('project'));
  },

  project(form, fd) {
    const id = fd.get('id');
    const p = { name: fd.get('name').trim(), budget: parseAmount(fd.get('budget')) || 0, color: fd.get('color') };
    if (!p.name) return invalid(form, 'name');
    closeSheet();
    if (id) mutate(d => Object.assign(d.projects.find(x => x.id === id), p), 'Project saved');
    else mutate(d => d.projects.push({ id: uid(), created: Date.now(), archived: false, ...p }), 'Project created');
  },

  list(form, fd) {
    const rows = $$('.list-row', form)
      .map(el => ({ price: $('[name="price"]', el), note: $('[name="note"]', el).value.trim(), amount: listRowAmount(el) }))
      .filter(r => r.note || r.price.value.trim());
    const missing = rows.find(r => !(r.amount > 0));
    if (missing) {
      toast('Every line needs a price, or remove the line');
      missing.price.scrollIntoView({ block: 'nearest' });
      return shake(missing.price);
    }
    if (!rows.length) return;
    const base = {
      type: fd.get('type'), category: fd.get('category'), date: fd.get('date'), paid: fd.get('paid') === 'on',
      projectId: fd.get('type') === 'expense' ? fd.get('project') || null : null,
    };
    const entries = rows.map(r => ({ note: r.note, amount: r.amount }));
    const now = Date.now();
    closeSheet();
    // Newest shows first in the list, so count down to keep the pasted order.
    mutate(d => entries.forEach((e, i) => d.transactions.push({ id: uid(), created: now - i, recurringId: null, ...base, ...e })),
      `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} added`);
    if (ymOf(base.date) !== S.month) { S.month = ymOf(base.date); render(); }
  },

  pay(form, fd) {
    const amount = parseAmount(fd.get('amount'));
    if (!(amount > 0)) return invalid(form, 'amount');
    const p = pendingFor(fd.get('ym')).find(x => x.rid === fd.get('rid'));
    closeSheet();
    if (p) payPending(p, amount, fd.get('date'));
  },

  recurring(form, fd) {
    const amount = parseAmount(fd.get('amount'));
    if (!(amount > 0)) return invalid(form, 'amount');
    const day = Math.min(31, Math.max(1, Number(fd.get('day')) || 1));
    const start = fd.get('start');
    const end = fd.get('end') || null;
    if (end && end < start) return invalid(form, 'end');
    const id = fd.get('id');
    const r = { type: fd.get('type'), name: fd.get('name').trim(), amount, category: fd.get('category'), day, start, end };
    closeSheet();
    if (id) mutate(d => Object.assign(d.recurring.find(x => x.id === id), r), 'Fixed payment updated');
    else mutate(d => d.recurring.push({ id: uid(), skips: [], ...r }), 'Fixed payment created — it now shows every month');
  },

  category(form, fd) {
    const id = fd.get('id');
    const c = {
      name: fd.get('name').trim(), icon: fd.get('icon').trim() || '📦', color: fd.get('color'), type: fd.get('ctype'),
      budget: parseAmount(fd.get('budget')) || 0,
    };
    closeSheet();
    if (id) mutate(d => Object.assign(d.categories.find(x => x.id === id), c), 'Category saved');
    else mutate(d => d.categories.push({ id: uid(), ...c }), 'Category added');
  },

  goal(form, fd) {
    const id = fd.get('id');
    // Price is optional: many goals are tracked before you know what they cost.
    const g = {
      name: fd.get('name').trim(), icon: fd.get('icon').trim() || '🎯', color: fd.get('color'),
      target: parseAmount(fd.get('target')) || 0, deadline: fd.get('deadline') || null,
    };
    closeSheet();
    if (id) mutate(d => Object.assign(d.goals.find(x => x.id === id), g), 'Goal saved');
    else mutate(d => d.goals.push({ id: uid(), created: Date.now(), ...g }), 'Goal created');
  },

  debt(form, fd) {
    const total = parseAmount(fd.get('total'));
    if (!(total > 0)) return invalid(form, 'total');
    const id = fd.get('id');
    const debt = {
      type: fd.get('dtype'), name: fd.get('name').trim(), total,
      initial: parseAmount(fd.get('initial')) || 0, due: fd.get('due') || null, note: fd.get('note').trim(),
    };
    setPlanSection(debt.type); // show the list it landed in
    closeSheet();
    if (id) mutate(d => Object.assign(d.debts.find(x => x.id === id), debt), 'Debt saved');
    else mutate(d => d.debts.push({ id: uid(), created: Date.now(), ...debt }), 'Debt added');
  },

  'debt-pay'(form, fd) {
    const amount = parseAmount(fd.get('amount'));
    if (!(amount > 0)) return invalid(form, 'amount');
    const id = fd.get('id');
    const debt = S.data.debts.find(x => x.id === id);
    const lent = debt.type === 'lent';
    closeSheet();
    mutate(d => d.transactions.push({
      id: uid(), created: Date.now(), amount, date: fd.get('date'), paid: true, recurringId: null,
      type: lent ? 'income' : 'expense', category: fd.get('category'),
      note: lent ? `${debt.name} (repaid)` : `${debt.name} (debt)`, debtId: id,
    }), lent ? 'Payment received' : 'Payment recorded');
  },

  note(form, fd) {
    const raw = fd.get('amount').trim();
    const amount = raw ? parseAmount(raw) : 0;
    if (Number.isNaN(amount)) return invalid(form, 'amount');
    const id = fd.get('id');
    const n = { title: fd.get('title').trim(), text: fd.get('text').trim(), amount, remind: fd.get('remind') || null };
    closeSheet();
    if (id) mutate(d => Object.assign(d.notes.find(x => x.id === id), n), 'Note saved');
    else mutate(d => d.notes.push({ id: uid(), created: Date.now(), log: [], done: false, ...n }), 'Note saved');
  },

  'note-move'(form, fd) {
    const amount = parseAmount(fd.get('amount'));
    if (!(amount > 0)) return invalid(form, 'amount');
    const id = fd.get('id');
    const out = fd.get('dir') === 'out';
    closeSheet();
    mutate(d => d.notes.find(x => x.id === id).log.push({
      id: uid(), date: fd.get('date'), amount: out ? -amount : amount, text: fd.get('text').trim(),
    }), out ? 'Saved — given back' : 'Saved — added');
  },

  'goal-move'(form, fd) {
    const amount = parseAmount(fd.get('amount'));
    if (!(amount > 0)) return invalid(form, 'amount');
    const g = S.data.goals.find(x => x.id === fd.get('id'));
    closeSheet();
    if (g) moveGoal(g, amount);
  },

  async password(form, fd) {
    const err = $('#pw-error');
    if (fd.get('next') !== fd.get('confirm')) { err.textContent = 'New passwords do not match.'; return; }
    try {
      await api('password', { current: fd.get('current'), next: fd.get('next') });
      closeSheet();
      toast('Password updated');
    } catch (e) {
      err.textContent = e.message;
    }
  },

  async setup(form, fd) {
    const err = $('#auth-error');
    if (fd.get('password') !== fd.get('confirm')) { err.textContent = 'Passwords do not match.'; return; }
    await authSubmit(form, () => api('setup', { password: fd.get('password') }));
  },

  async login(form, fd) {
    await authSubmit(form, () => api('login', { password: fd.get('password') }));
  },
};

function invalid(form, name) {
  shake(form.querySelector(`[name="${name}"]`));
}

function shake(el) {
  el.focus();
  el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 220 });
}

/* ======================================================================
   Toast
   ====================================================================== */

let toastTimer = null;

function toast(message, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(message)}</span>${undo ? '<button data-action="undo">Undo</button>' : ''}`;
  S.undo = undo || null;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, undo ? 5000 : 2800);
}

function hideToast() {
  $('#toast').classList.remove('show');
  S.undo = null;
}

/* ======================================================================
   Theme
   ====================================================================== */

function applyTheme() {
  const t = S.data?.settings.theme || 'auto';
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  try { localStorage.setItem('bbcash.theme', t); } catch (e) { /* ignore */ }
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  $('meta[name="theme-color"]').setAttribute('content', bg);
}

/* ======================================================================
   Install as an app (PWA)
   ====================================================================== */

let installPrompt = null; // Chrome / Edge / Android hand us this event; Safari never does.

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const canInstall = () => !isStandalone() && (!!installPrompt || isIOS());

function installBannerDismissed() {
  try { return localStorage.getItem('bbcash.installDismissed') === '1'; } catch (e) { return false; }
}

function installBanner() {
  if (!canInstall() || installBannerDismissed()) return '';
  return `
    <div class="install-banner">
      <img src="icon.svg" alt="">
      <span><b>Install BB Cash</b><small>Open it from your home screen like a normal app — works offline too.</small></span>
      <button class="btn btn-primary btn-sm" data-action="install">Install</button>
      <button class="icon-btn" data-action="install-dismiss" aria-label="Not now">${ic('x', 18)}</button>
    </div>`;
}

function installCard() {
  let body;
  if (isStandalone()) {
    body = `<p class="hint">✓ You're using the installed app on this device.</p>`;
  } else if (canInstall()) {
    body = `<p class="hint" style="margin-bottom:12px">Install BB Cash on this ${isIOS() || /android/i.test(navigator.userAgent) ? 'phone' : 'computer'} to open it from the home screen, desktop or Start menu, in its own window.</p>
      <button class="btn btn-primary" data-action="install">${ic('download', 18)} Install app</button>`;
  } else {
    body = `<p class="hint" style="margin-bottom:12px">Use your browser's menu to install: <b>Install BB Cash</b> or <b>Add to Home screen</b>.</p>
      <button class="btn" data-action="install-help">How to install</button>`;
  }
  return `<section class="card"><header class="card-head"><h2>App</h2></header>${body}</section>`;
}

function updateInstallUI() {
  const btn = $('#install-side');
  if (btn) btn.hidden = !canInstall();
  if (S.data && (S.view === 'month' || S.view === 'settings') && $('#sheet').hidden) render();
}

function installHelp() {
  const ios = isIOS();
  openSheet('Install BB Cash', ios ? `
    <ol class="steps">
      <li>Open this page in <b>Safari</b>.</li>
      <li>Tap the <b>Share</b> button <span class="kbd">⬆︎</span> at the bottom of the screen.</li>
      <li>Scroll down and tap <b>Add to Home Screen</b>.</li>
      <li>Tap <b>Add</b>. BB Cash now opens like an app from your home screen.</li>
    </ol>` : `
    <ol class="steps">
      <li><b>Chrome or Edge on a computer:</b> click the install icon <span class="kbd">⊕</span> at the right of the address bar, or open the menu <span class="kbd">⋮</span> → <b>Install BB Cash</b> (Edge: <b>Apps → Install this site as an app</b>).</li>
      <li><b>Android (Chrome):</b> menu <span class="kbd">⋮</span> → <b>Install app</b> or <b>Add to Home screen</b>.</li>
      <li><b>Samsung Internet:</b> menu → <b>Add page to</b> → <b>Home screen</b>.</li>
    </ol>
    <p class="hint">The page must be opened over <b>https://</b> for installing to work.</p>`);
}

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installPrompt = e;
  updateInstallUI();
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  updateInstallUI();
  toast('BB Cash installed' + deco(' 🎉'));
});

/* ======================================================================
   Auth & boot
   ====================================================================== */

function showAuth(mode, message = '') {
  $('#boot').hidden = true;
  $('#app').hidden = true;
  closeSheet();
  const auth = $('#auth');
  auth.hidden = false;
  const setup = mode === 'setup';
  auth.innerHTML = `
    <div class="auth-card">
      <img class="logo" src="icon.svg" alt="">
      <h1>${setup ? 'Welcome to BB Cash' : 'Welcome back'}</h1>
      <p>${setup ? 'Create a password to protect your cashflow. You\'ll use it on your phone and computer.' : 'Enter your password to open your cashflow.'}</p>
      <form data-form="${mode}">
        <input type="password" name="password" placeholder="${setup ? 'New password (min. 6 characters)' : 'Password'}" autocomplete="${setup ? 'new-password' : 'current-password'}" minlength="${setup ? 6 : 1}" required autofocus>
        ${setup ? '<input type="password" name="confirm" placeholder="Repeat password" autocomplete="new-password" minlength="6" required>' : ''}
        <p class="form-error" id="auth-error">${esc(message)}</p>
        <button class="btn btn-primary btn-lg btn-block">${setup ? 'Create & start' : 'Unlock'}</button>
      </form>
    </div>`;
  $('input', auth).focus();
}

async function authSubmit(form, call) {
  const btn = $('button', form);
  btn.disabled = true;
  try {
    await call();
    await loadData();
    startApp();
  } catch (e) {
    $('#auth-error').textContent = e.message;
    btn.disabled = false;
  }
}

async function loadData() {
  const res = await api('load');
  const cache = readCache();
  if (cache && cache.dirty && cache.rev === res.rev && cache.data) {
    // Offline edits made on this device that never reached the server.
    S.data = normalize(cache.data);
    S.rev = cache.rev;
    persist();
  } else if (res.data) {
    S.data = normalize(res.data);
    S.rev = res.rev;
    S.dirty = false;
    writeCache();
  } else {
    S.data = defaultData();
    S.rev = res.rev;
    persist();
  }
}

function startApp() {
  $('#boot').hidden = true;
  $('#auth').hidden = true;
  $('#app').hidden = false;
  if (!$('#app').children.length) renderShell();
  render();
  checkPush();
  // Home-screen shortcut "New entry" opens ./?add=1
  const params = new URLSearchParams(location.search);
  if (params.has('add')) {
    history.replaceState(null, '', location.pathname);
    txForm();
  }
}

async function boot() {
  // Service workers need https (localhost is allowed for testing). Required for installing.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  let status;
  try {
    status = await api('status');
  } catch (e) {
    const cache = readCache();
    if (cache?.data) {
      S.data = normalize(cache.data);
      S.rev = cache.rev;
      S.dirty = !!cache.dirty;
      S.offline = true;
      startApp();
      toast('Offline — showing your saved copy');
    } else {
      showAuth('login', 'Cannot reach the server. Check your connection.');
    }
    return;
  }
  if (!status.setup) return showAuth('setup');
  if (!status.authed) return showAuth('login');
  try {
    await loadData();
    startApp();
  } catch (e) {
    showAuth('login', e.message);
  }
}

/* ---------- global listeners ---------- */

document.addEventListener('click', e => {
  // While selecting (or with Ctrl/Cmd held), tapping a Month row picks it instead of opening it.
  const row = e.target.closest('[data-sel]');
  if (row && (S.sel || e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    if (Date.now() - lastPress > 600) selToggle(row.dataset.sel); // skip the click that ends a long-press
    return;
  }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.action];
  if (fn) { e.preventDefault(); fn(el); }
});

document.addEventListener('submit', e => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  FORMS[form.dataset.form](form, new FormData(form));
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.name === 'category' && el.closest('#cat-pick')) syncCatPick(true);
  if (el.name === 'paid' && $('#tx-date-label')) $('#tx-date-label').textContent = el.checked ? 'Date' : 'Planned date';
  if (el.name === 'paid' && $('#tx-part')) {
    $('#tx-part').hidden = el.checked;
    if (el.checked) { el.form.elements.part.value = ''; updatePartHint(); }
  }
  // Switching expense/income inside a form swaps the category list and labels.
  if (el.name === 'type' && el.type === 'radio') {
    const form = el.form;
    const grid = $('#cat-grid', form);
    if (grid) grid.innerHTML = catGrid(el.value, $('input[name="category"]:checked', form)?.value, gridHidesFixed(grid));
    syncCatPick();
    const projectBox = $('.project-field', form);
    if (projectBox) {
      projectBox.hidden = el.value === 'income';
      if (projectBox.hidden) $('select', projectBox).value = '';
    }
    $('.amount-field', form)?.classList.remove('expense', 'income');
    $('.amount-field', form)?.classList.add(el.value);
    const paidLabel = $('#tx-paid-label', form);
    if (paidLabel) paidLabel.textContent = el.value === 'income' ? 'Received' : 'Paid';
    const partLabel = $('#tx-part-label', form);
    if (partLabel) partLabel.textContent = el.value === 'income' ? 'Received now' : 'Paying now';
  }
  if (el.name === 'dir' && el.type === 'radio') {
    $('.amount-field', el.form)?.classList.remove('expense', 'income');
    $('.amount-field', el.form)?.classList.add(el.value === 'out' ? 'expense' : 'income');
  }
  if (el.name === 'ctype' && el.type === 'radio') {
    $('#cat-budget-label').textContent = budgetLabel(el.value);
    $('#cat-budget-hint').textContent = budgetHint(el.value);
  }
  if (el.dataset.setting) {
    const key = el.dataset.setting;
    let val = el.value;
    if (key === 'startBalance') val = el.value.trim().startsWith('-') ? -parseAmount(el.value) || 0 : parseAmount(el.value) || 0;
    if (key === 'decimals' || key === 'remindHour') val = Number(val);
    if (key === 'remindDayBefore') val = val === '1';
    if (key === 'currency') val = val.trim() || 'MT';
    mutate(d => { d.settings[key] = val; });
    toast('Saved');
  }
  if (el.id === 'import-file' && el.files[0]) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!Array.isArray(data.transactions) || !Array.isArray(data.categories)) throw new Error();
        if (!confirm(`Replace ALL current data with this backup (${data.transactions.length} transactions)?`)) return;
        mutate(d => Object.assign(d, normalize(data)), 'Backup restored');
      } catch (err) {
        toast('That file is not a valid BB Cash backup.');
      }
    };
    reader.readAsText(el.files[0]);
    el.value = '';
  }
});

document.addEventListener('input', e => {
  if (e.target.name === 'amount' && e.target.closest('.amount-field')) {
    e.target.style.width = amountWidth(e.target.value);
  }
  if (e.target.name === 'amount' || e.target.name === 'part') updatePartHint();
  if (e.target.closest('.list-row')) updateListTotal();
  if (e.target.id === 'tx-search') {
    S.search = e.target.value;
    $('#tx-list').innerHTML = txListInner(S.data.transactions.filter(t => t.paid && ymOf(t.date) === S.month));
  }
});

document.addEventListener('keydown', e => {
  // Enter in the inline category editor adds the category instead of submitting the whole entry.
  if (e.key === 'Enter' && e.target.closest('.inline-cat')) {
    e.preventDefault();
    $('[data-action="inline-cat-save"]', e.target.closest('.inline-cat')).click();
    return;
  }
  if (e.key === 'Enter' && e.target.closest('.list-row')) {
    e.preventDefault();
    listEnter(e.target);
    return;
  }
  if (e.key === 'Enter' && e.target.closest('.ov-add')) {
    e.preventDefault();
    $('[data-action="ov-add"]', e.target.closest('.ov-add')).click();
    return;
  }
  if (e.key === 'Escape') {
    if ($('#sheet').hidden && S.sel) selEnd(); else closeSheet();
    return;
  }
  if ($('#calc') && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const k = calcKeyOf(e.key);
    if (k) { e.preventDefault(); calcPress(k); }
    return;
  }
  if (!S.data || !$('#sheet').hidden || $('#app').hidden) return;
  if (e.target.matches('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); txForm(); }
  if (e.key === 'c' || e.key === 'C') { e.preventDefault(); calcSheet(); }
  if (S.view === 'month' || S.view === 'stats') {
    if (e.key === 'ArrowLeft') ACTIONS['prev-month']();
    if (e.key === 'ArrowRight') ACTIONS['next-month']();
  }
});

/* ---------- long-press a Month row to start selecting ---------- */

let press = null;
let lastPress = 0;

document.addEventListener('touchstart', e => {
  const row = e.target.closest?.('[data-sel]');
  if (!row || e.touches.length !== 1) return;
  const { clientX: x, clientY: y } = e.touches[0];
  const p = press = {
    x, y, fired: false,
    timer: setTimeout(() => {
      p.fired = true;
      lastPress = Date.now();
      navigator.vibrate?.(12);
      selToggle(row.dataset.sel);
    }, 450),
  };
}, { passive: true });

document.addEventListener('touchmove', e => {
  if (press && !press.fired && Math.hypot(e.touches[0].clientX - press.x, e.touches[0].clientY - press.y) > 10) {
    clearTimeout(press.timer);
    press = null;
  }
}, { passive: true });

function endPress(e) {
  if (!press) return;
  clearTimeout(press.timer);
  // The finger lifting after a long-press must not also open (or un-select) the row.
  if (press.fired) {
    lastPress = Date.now();
    if (e.cancelable) e.preventDefault();
  }
  press = null;
}

document.addEventListener('touchend', endPress);
document.addEventListener('touchcancel', endPress);

// Right-click on a computer selects; on Android the long-press above already did, so just block the menu.
document.addEventListener('contextmenu', e => {
  const row = e.target.closest('[data-sel]');
  if (!row) return;
  e.preventDefault();
  if (!press?.fired && Date.now() - lastPress > 1000) selToggle(row.dataset.sel);
});

/* ---------- pull to refresh (touch) ---------- */

const PTR_MAX = 110;
const PTR_TRIGGER = 70;
let ptr = null;

function setPull(px, spinning) {
  const el = $('#ptr');
  if (!el) return;
  el.classList.toggle('show', px > 0);
  el.classList.toggle('drag', !!ptr && !spinning);
  el.classList.toggle('ready', px >= PTR_TRIGGER);
  el.classList.toggle('spin', !!spinning);
  el.style.transform = `translate(-50%, ${px}px)`;
  el.firstElementChild.style.transform = `rotate(${px * 3}deg)`;
}

document.addEventListener('touchstart', e => {
  if (e.touches.length !== 1 || window.scrollY > 0 || !S.data || S.syncing || $('#app').hidden || !$('#sheet').hidden) return;
  ptr = { x0: e.touches[0].clientX, y0: e.touches[0].clientY, px: 0 };
}, { passive: true });

document.addEventListener('touchmove', e => {
  if (!ptr) return;
  const dx = e.touches[0].clientX - ptr.x0;
  const dy = e.touches[0].clientY - ptr.y0;
  // Scrolling up or swiping sideways: let the page handle it.
  if (dy < 0 || (ptr.px === 0 && Math.abs(dx) > dy) || window.scrollY > 0) {
    ptr = null;
    setPull(0);
    return;
  }
  if (e.cancelable) e.preventDefault();
  ptr.px = Math.min(dy * 0.5, PTR_MAX);
  setPull(ptr.px);
}, { passive: false });

function endPull() {
  if (!ptr) return;
  const go = ptr.px >= PTR_TRIGGER;
  ptr = null;
  if (!go) return setPull(0);
  setPull(64, true);
  syncNow().finally(() => setPull(0));
}

document.addEventListener('touchend', endPull);
document.addEventListener('touchcancel', () => { ptr = null; setPull(0); });

/* ---------- Back button / gesture: close the sheet, then go back to Month (like a native app) ---------- */

// One extra history entry ("guard") exists while there is something to go back from.
let backGuard = false;
let backIgnore = false; // the next popstate is our own history.back(), not the user's

const needsBack = () => sheetOpen || (!!S.data && !$('#app').hidden && S.view !== 'month');

function syncBack() {
  if (needsBack()) {
    if (!backGuard) { history.pushState({ bbGuard: 1 }, ''); backGuard = true; }
  } else if (backGuard && !backIgnore) {
    backIgnore = true;
    history.back();
  }
}

window.addEventListener('popstate', () => {
  backGuard = false;
  if (backIgnore) { backIgnore = false; syncBack(); return; }
  if (sheetOpen) closeSheet();
  else if (needsBack()) { S.view = 'month'; render(); window.scrollTo(0, 0); }
  syncBack();
});

/* ---------- keep sheets above the on-screen keyboard ---------- */

// iOS (and Android in some modes) draws the keyboard over the page without shrinking it, so a sheet
// pinned to the bottom of the screen ends up behind the keyboard. Pin it to the visible area instead.
const vv = window.visualViewport;
let vvMax = 0;

function fitViewport() {
  if (!vv) return;
  const root = document.documentElement;
  vvMax = Math.max(vvMax, vv.height);
  root.style.setProperty('--vvh', `${vv.height}px`);
  root.style.setProperty('--vvt', `${vv.offsetTop}px`);
  const kb = vvMax - vv.height > 120;
  root.classList.toggle('kb-open', kb);
  const el = document.activeElement;
  if (kb && el?.closest?.('#sheet')) requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' }));
}

if (vv) {
  vv.addEventListener('resize', fitViewport);
  vv.addEventListener('scroll', fitViewport);
  window.addEventListener('orientationchange', () => { vvMax = 0; setTimeout(fitViewport, 300); });
  fitViewport();
}

/* ---------- drag the sheet down to close it (mobile) ---------- */

let sheetDrag = null;

function setSheetDrag(dy) {
  const panel = $('#sheet .sheet-panel');
  const backdrop = $('#sheet .sheet-backdrop');
  panel.style.transition = dy ? 'none' : '';
  panel.style.transform = dy ? `translateY(${dy}px)` : '';
  backdrop.style.transition = dy ? 'none' : '';
  backdrop.style.opacity = dy ? String(Math.max(0, 1 - dy / panel.offsetHeight)) : '';
}

document.addEventListener('touchstart', e => {
  const panel = e.target.closest?.('#sheet .sheet-panel');
  if (!panel || e.touches.length !== 1 || window.matchMedia('(min-width: 640px)').matches) return;
  // A long pasted list scrolls inside its box: that must not pull the sheet closed.
  if (e.target.matches('textarea') && e.target.scrollHeight > e.target.clientHeight) return;
  // From the handle/title it always drags; elsewhere only once the form is scrolled to the top.
  const fromHead = !!e.target.closest('.sheet-head') || e.touches[0].clientY - panel.getBoundingClientRect().top < 40;
  if (!fromHead && panel.scrollTop > 0) return;
  sheetDrag = { y0: e.touches[0].clientY, t0: Date.now(), dy: 0, panel, fromHead };
}, { passive: true });

document.addEventListener('touchmove', e => {
  if (!sheetDrag) return;
  const dy = e.touches[0].clientY - sheetDrag.y0;
  if (sheetDrag.dy === 0) {
    if (dy < 0 || (!sheetDrag.fromHead && sheetDrag.panel.scrollTop > 0)) {
      sheetDrag = null; // scrolling the form up: not a drag
      return;
    }
    // Wait for a clear downward move, or a still finger would block the form from scrolling.
    if (dy < 4) return;
  }
  if (e.cancelable) e.preventDefault();
  sheetDrag.dy = Math.max(0, dy);
  setSheetDrag(sheetDrag.dy);
}, { passive: false });

function endSheetDrag() {
  if (!sheetDrag) return;
  const { dy, t0, panel } = sheetDrag;
  sheetDrag = null;
  const fast = dy > 30 && dy / Math.max(1, Date.now() - t0) > 0.6;
  setSheetDrag(0);
  if (dy > Math.min(140, panel.offsetHeight * 0.3) || fast) closeSheet();
}

document.addEventListener('touchend', endSheetDrag);
document.addEventListener('touchcancel', endSheetDrag);

window.addEventListener('online', () => { S.offline = false; flush(); refresh(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { S.dirty ? flush() : refresh(); } });
setInterval(() => { if (S.dirty && !S.saving) { S.offline = false; flush(); } }, 30000);
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.data && S.view === 'stats') render(); });

boot();
