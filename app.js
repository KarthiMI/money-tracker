{
const TARGET = MONEY_CONFIG.gmail.toLowerCase();
const DAYS = 400, CACHE = 'mt-mail1:' + TARGET, EDITS = 'mt-edits:' + TARGET, MEMBER = 'mt-in:' + TARGET, SYNCED = 'mt-synced:' + TARGET;
const WORDS = '{debited credited spent withdrawn deposited refund received paid debit "transaction of" "transaction alert"}';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const CATS = {
  out: { milk: 'Milk & groceries', food: 'Food & drinks', house: 'House', transport: 'Transportation', shopping: 'Shopping', bills: 'Bills & recharge', health: 'Health', leisure: 'Leisure', cash: 'Cash withdrawal', other: 'Other expenses' },
  in: { salary: 'Salary', received: 'Money received', refund: 'Refunds & cashback', interest: 'Interest', other: 'Other income' }
};
const ICON = {
  milk: 'M8 3h8v3l2 4v11H6V10l2-4zM6 13h12', food: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 2-4 6-3 10h3', house: 'M3 11l9-7 9 7v10H3zM10 21v-6h4v6',
  transport: 'M6 5h10a4 4 0 0 1 0 7H8a4 4 0 0 0 0 7h10M4 5h.01M20 19h.01', shopping: 'M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2', bills: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  health: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z', leisure: 'M4 6h16v12H4zM10 9.5v5l4-2.5z', cash: 'M3 6h18v12H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5', other: 'M5 6c0-4 14-4 14 0s-14 4-14 0M5 6v12c0 4 14 4 14 0V6M5 12c0 4 14 4 14 0',
  salary: 'M3 8h18v12H3zM9 8V4h6v4M3 13h18', received: 'M12 3v13M6 11l6 6 6-6M4 21h16', refund: 'M4 9h11a5 5 0 0 1 0 10H8M8 5L4 9l4 4', interest: 'M5 19L19 5M7 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4M17 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4', '': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.5 9.5a2.5 2.5 0 1 1 3.500 2.300c-.7.4-1 .8-1 1.700M12 17h.01'
};
// Each category has its own colour; a payee without one gets a colour from the name, with its first letter
const COLOR = { milk: '#2f7d32', food: '#d9480f', house: '#6741d9', transport: '#1971c2', shopping: '#c2255c', bills: '#9a6700', health: '#c92a2a', leisure: '#9c36b5', cash: '#4c6b22', other: '#5f6b76', salary: '#087f5b', received: '#1864ab', refund: '#0b7285', interest: '#7048e8' };
function badge(dir, cat, payee) {
  if (CATS[dir][cat]) return `<span class="badge" style="background:${COLOR[cat]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[cat]}"/></svg></span>`;
  const name = norm(payee), all = Object.values(COLOR);
  const colour = name ? all[[...name].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 0) % all.length] : '#5f6b76';
  return `<span class="badge" style="background:${colour}" aria-hidden="true">${name ? esc([...name][0].toUpperCase()) : '?'}</span>`;
}
const PERSON = 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c0-4 4-6 8-6s8 2 8 6';
const S = { tab: 'out', month: '', q: '', cur: '', open: {}, mail: [], saved: {}, raw: {}, phase: 'login', demo: false, sample: false };
let busy = false, last = 0, editing = null, limit = {};

const mk = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const mdate = k => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1);
const iso = t => mk(t) + '-' + String(new Date(t).getDate()).padStart(2, '0');
const mname = (k, o) => mdate(k).toLocaleDateString('en-GB', o);
const norm = s => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60);
const fmt = (n, cur, whole) => amountsHidden() ? MASK : new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en-GB', { style: 'currency', currency: cur, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(n);
const rich = (n, cur) => { const s = fmt(n, cur), m = s.match(/^(.*)(\.\d\d)$/); return m ? esc(m[1]) + '<sup>' + m[2] + '</sup>' : esc(s); };
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

// Made-up entries, shown only until the real inbox is reachable
const SAMPLE = (() => {
  const out = [['House rent', 14000, 'house', 2], ['Aavin Milk', 1260, 'milk', 4], ['BigBasket', 2184.5, 'milk', 9], ['Swiggy', 646, 'food', 11], ['Zomato', 412.75, 'food', 17], ['Indian Oil', 1500, 'transport', 8], ['Uber', 284.4, 'transport', 14], ['TNEB', 1130, 'house', 12], ['Airtel', 799, 'bills', 6], ['Amazon', 1849, 'shopping', 19], ['Netflix', 199, 'leisure', 5], ['S Kumar', 600, '', 21]];
  const inn = [['Salary', 52000, 'salary', 1], ['Ravi', 2500, 'received', 10], ['Flipkart refund', 899, 'refund', 16]];
  const f = [1, 1.08, .94, 1.31, 1.02, .97], now = new Date(), rows = [];
  f.forEach((k, i) => [['out', out], ['in', inn]].forEach(([dir, list]) => list.forEach(([payee, a, cat, d], j) => {
    const date = +new Date(now.getFullYear(), now.getMonth() - i, d, 12);
    if (date <= +now) rows.push({ id: 's' + i + dir + j, dir, payee, cat, date, cur: 'INR', amount: Math.round(a * (j ? k : 1) * 100) / 100 });
  })));
  return rows;
})();

function real() {
  const rules = {}, rows = [], refs = new Set();
  for (const d of Object.values(S.saved)) if (d.kind === 'rule') rules[d.dir + ':' + d.name] = d.cat;
  for (const t of S.mail) {
    if (t.ref) { const k = t.ref + t.dir + t.amount; if (refs.has(k)) continue; refs.add(k); }
    const e = S.saved['e_' + t.id];
    if (e?.hidden) continue;
    const r = { ...t, ...(e ? { dir: e.dir, amount: e.amount, payee: e.payee, cat: e.cat, date: e.date } : {}) };
    if (!e) r.cat = rules[r.dir + ':' + norm(r.payee)] ?? r.cat;
    rows.push(r);
  }
  for (const [id, d] of Object.entries(S.saved)) if (d.kind === 'manual') rows.push({ ...d, id, manual: true });
  return rows;
}
function rows() {
  const r = real();
  S.sample = S.demo;
  return (S.sample ? SAMPLE : r).sort((a, b) => b.date - a.date);
}
const sum = l => l.reduce((n, t) => n + t.amount, 0);

function render() {
  const all = rows(), counts = {};
  for (const t of all) counts[t.cur] = (counts[t.cur] || 0) + 1;
  const curs = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  if (!curs.includes(S.cur)) S.cur = curs[0] || 'INR';
  $('cur').hidden = curs.length < 2;
  $('cur').innerHTML = curs.map(c => `<option ${c === S.cur ? 'selected' : ''}>${esc(c)}</option>`).join('');
  const list = all.filter(t => t.cur === S.cur), now = mk(Date.now());
  const first = list.length ? mk(list[list.length - 1].date) : now, months = [];
  for (let d = mdate(now), i = 0; i < 60; i++, d = new Date(d.getFullYear(), d.getMonth() - 1, 1)) { const k = mk(d); if (i > 5 && k < first) break; months.unshift(k); }
  if (!months.includes(S.month)) S.month = now;
  $('panels').dataset.tab = S.tab;
  const bars = document.querySelector('.bars'), scroll = bars?.offsetParent ? bars.scrollLeft : undefined;
  const act = document.activeElement?.dataset?.k;
  $('panels').innerHTML = ['out', 'in'].map(dir => panel(dir, list.filter(t => t.dir === dir), months)).join('');
  document.querySelectorAll('.bars').forEach(b => b.scrollLeft = scroll ?? 1e5);
  if (act) document.querySelector(`[data-k="${CSS.escape(act)}"]`)?.focus();
  for (const dir of ['out', 'in']) {
    const b = $('tab-' + dir); b.setAttribute('aria-selected', S.tab === dir);
    b.querySelector('small').textContent = fmt(sum(list.filter(t => t.dir === dir && mk(t.date) === S.month)), S.cur, true);
  }
  note(); home();
}
// ---- Home: the main figures on one screen ----
function home() {
  if (S.phase === 'login') return;
  const s = Savings.summary(), now = mk(Date.now()), cur = S.cur || 'INR', whole = n => esc(fmt(n, cur, true)), rs = n => esc(fmt(n, 'INR', true));
  const month = rows().filter(t => t.cur === cur && mk(t.date) === now), of = dir => whole(sum(month.filter(t => t.dir === dir))), name = mname(now, { month: 'long' });
  const gain = Math.round(s.total - s.invested), n = s.next;
  const kinds = s.kinds.map(k => `<span class="kind"><b><i class="${k.type}"></i>${k.name}</b><span><small>Put in</small>${rs(k.invested)}</span><span><small>${k.type === 'fd' ? 'Expected at maturity' : 'Worth now'}</small>${rs(k.value)}</span></span>`).join('');
  const when = n && (n.days > 1 ? `in ${n.days} days` : n.days === 1 ? 'tomorrow' : n.days === 0 ? 'today' : `${-n.days} days overdue`);
  $('home').innerHTML = `<div class="duo"><button class="tile spent" data-go="money" data-dir="out"><small>Spent in ${name}</small><span class="num">${of('out')}</span></button>`
    + `<button class="tile got" data-go="money" data-dir="in"><small>Received in ${name}</small><span class="num">${of('in')}</span></button></div>`
    + `<button class="tile" data-go="savings"><small>Total savings</small><span class="num">${s.count ? rs(s.total) : 'Add your savings'}</span>${gain ? `<small class="${gain > 0 ? 'up' : 'down'}">${gain > 0 ? 'Up' : 'Down'} ${rs(Math.abs(gain))}</small>` : ''}${kinds}</button>`
    + `<button class="tile" data-go="lic"><small>${esc(n ? n.label : 'Next payment')}</small><span class="num">${n ? rs(n.premium) : s.policies ? 'All paid' : 'Add LIC or a loan'}</span>${n ? `<small>Due ${n.at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, ${when}</small>` : ''}</button>`;
}
document.addEventListener('savings', home);
// The month strip can only be scrolled to this month once Money is on screen
document.querySelector('.sec').addEventListener('click', e => { if (e.target.closest('[data-sec=money]')) document.querySelectorAll('.bars').forEach(b => b.scrollLeft = 1e5); });
$('home').onclick = e => {
  const d = e.target.closest('button')?.dataset; if (!d) return;
  if (d.dir) { S.tab = d.dir; S.month = mk(Date.now()); render(); }
  document.querySelector(`.sec [data-sec=${d.go}]`).click();
};

const tx = (t, full) => `<div><button class="tx" data-k="t${esc(t.id)}" data-id="${esc(t.id)}">${badge(t.dir, t.cat, t.payee)}<span><b>${esc(t.payee || 'Unknown name')}</b><small>${new Date(t.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(full ? { year: 'numeric' } : {}) })}${t.manual ? ', added by you' : ''}</small></span><span>${rich(t.amount, t.cur)}</span></button>${t.manual || S.sample ? '' : message(t)}</div>`;
const masked = s => amountsHidden() ? s.replace(/(Rs\.?|INR|₹)\s*\d[\d,]*(\.\d+)?/gi, '$1 ••••') : s;
// The original email is fetched from Gmail only when asked for
function message(t) {
  const r = S.raw[t.id], id = esc(t.id);
  const b = `<button class="msg" data-raw="${id}" data-k="x${id}" aria-expanded="${!!r?.open}">${r?.open ? 'Hide message' : 'Show message'}</button>`;
  if (!r?.open) return b;
  if (!r.mail) return b + `<div class="raw" role="status">${esc(r.error || 'Loading the email…')}</div>`;
  const rows = [['Subject', r.mail.subject || 'No subject'], ['Received', new Date(r.mail.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })], ['Type', t.dir === 'out' ? 'Debited' : 'Credited'], ['Amount', fmt(t.amount, t.cur)], [t.dir === 'out' ? 'Paid to' : 'From', t.payee || 'Not in the email'], ['Category', CATS[t.dir][t.cat] || 'No category'], ['Reference', t.ref || 'Not in the email']];
  return b + `<div class="raw"><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl><pre tabindex="0">${esc(masked(r.mail.body).replace(/\r/g, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim())}</pre></div>`;
}
async function showRaw(id) {
  const r = S.raw[id] ??= {};
  r.open = !r.open; r.error = ''; render();
  if (!r.open || r.mail) return;
  try { r.mail = Gmail.message(await Gmail.get('messages/' + encodeURIComponent(id) + '?format=full')); }
  catch (e) { r.error = e.code === 'signin' ? 'Your Google sign-in has ended. Press Refresh, sign in, then try again.' : "Couldn't load the email. Hide it and try again."; if (e.code === 'signin') S.phase = 'signin'; }
  render();
}
const chunk = (l, key, full) => { const n = limit[key] || 100; return l.slice(0, n).map(t => tx(t, full)).join('') + (l.length > n ? `<button class="tx" data-more="${esc(key)}"><span>Show more</span></button>` : ''); };

// This month's spending beside the month before, category by category
function compare(list) {
  const [y, m] = S.month.split('-').map(Number), prior = mk(new Date(y, m - 2, 1, 12));
  const short = k => mname(k, { month: 'short' }), long = k => mname(k, { month: 'long' });
  const by = k => { const o = {}; for (const t of list) if (mk(t.date) === k) { const c = CATS.out[t.cat] ? t.cat : ''; o[c] = (o[c] || 0) + t.amount; } return o; };
  const now = by(S.month), was = by(prior), total = o => Object.values(o).reduce((a, b) => a + b, 0);
  const cats = [...new Set([...Object.keys(now), ...Object.keys(was)])].sort((a, b) => Math.max(now[b] || 0, was[b] || 0) - Math.max(now[a] || 0, was[a] || 0));
  const max = Math.max(1, ...cats.flatMap(c => [now[c] || 0, was[c] || 0]));
  const change = (a, b) => { const d = Math.round((a - b) * 100) / 100; return d ? `<span class="${d > 0 ? 'more' : 'less'}">${d > 0 ? '▲' : '▼'} ${esc(fmt(Math.abs(d), S.cur, true))} ${d > 0 ? 'more' : 'less'}</span>` : '<span>Same</span>'; };
  const line = (k, v, old) => `<div class="line${old ? ' was' : ''}"><span>${short(k)}</span><span><i style="width:${(v / max * 100).toFixed(1)}%"></i></span><span>${esc(fmt(v, S.cur, true))}</span></div>`;
  if (!cats.length) return `<p class="empty">Nothing spent in ${long(S.month)} or ${long(prior)}.</p>`;
  return `<div class="cmp"><div class="row"><p><span>All spending</span>${change(total(now), total(was))}</p></div>`
    + cats.map(c => `<div class="row"><p><span>${esc(CATS.out[c] || 'No category')}</span>${change(now[c] || 0, was[c] || 0)}</p>${line(S.month, now[c] || 0)}${line(prior, was[c] || 0, true)}</div>`).join('')
    + (S.month === mk(Date.now()) ? `<small>${long(S.month)} is still running, so it is compared with all of ${long(prior)}.</small>` : '') + '</div>';
}
function panel(dir, list, months) {
  const name = dir === 'out' ? 'Debited' : 'Credited';
  const totals = {}; for (const t of list) { const k = mk(t.date); totals[k] = (totals[k] || 0) + t.amount; }
  const cur = list.filter(t => mk(t.date) === S.month), total = sum(cur), max = Math.max(1, ...months.map(k => totals[k] || 0));
  let body = '';
  const [yy, mm] = S.month.split('-').map(Number), priorName = mname(mk(new Date(yy, mm - 2, 1, 12)), { month: 'long' });
  const toggle = dir === 'out' && !S.q ? `<button class="btn cmpbtn" data-compare="1" data-k="cmp" aria-expanded="${!!S.compare}">${S.compare ? 'Back to the list' : 'Compare with ' + priorName}</button>` : '';
  if (toggle && S.compare) body = compare(list);
  else if (S.q) {
    const q = S.q.toLowerCase(), hit = list.filter(t => (t.payee + ' ' + t.amount + ' ' + (CATS[dir][t.cat] || '')).toLowerCase().includes(q));
    body = `<p class="rev">${plural(hit.length, 'match').replace('matchs', 'matches')} in all months, ${esc(fmt(sum(hit), S.cur))}</p>` + chunk(hit, dir + 'q', true);
  } else if (!cur.length) body = `<p class="empty">Nothing ${name.toLowerCase()} in ${mname(S.month, { month: 'long' })}.</p>`;
  else {
    // Without a category, a payment is listed under the name of who was paid
    const by = {}; for (const t of cur) (by[CATS[dir][t.cat] ? t.cat : norm(t.payee) ? '=' + norm(t.payee) : ''] ??= []).push(t);
    if (by['']) body += `<div class="rev">${plural(by[''].length, 'transaction')} without a category yet<br><button data-open="${dir}:" data-k="r${dir}">Review transactions</button></div>`;
    body += Object.entries(by).sort((a, b) => sum(b[1]) - sum(a[1])).map(([c, l]) => {
      const p = sum(l) / total * 100, key = dir + ':' + c, o = S.open[key], who = c[0] === '=';
      return `<button class="cat" style="--w:${p.toFixed(1)}%" data-cat="${key}" data-k="c${key}" aria-expanded="${!!o}">${badge(dir, who ? '' : c, who ? l[0].payee : '')}<span><b>${esc(who ? l[0].payee : CATS[dir][c] || 'No category')}</b><small>${who ? (dir === 'out' ? 'Paid to, ' : 'Received from, ') : ''}${plural(l.length, 'transaction')}</small></span><span><b>${rich(sum(l), S.cur)}</b><small>${p.toFixed(1)}%</small></span></button>` + (o ? chunk(l, key) : '');
    }).join('');
  }
  return `<section class="p ${dir}"><div class="top"><h2>${name}</h2><div class="big">${rich(total, S.cur)}</div><p>${mname(S.month, { month: 'long', year: 'numeric' })}</p></div><div class="bars">${months.map(k => `<button data-month="${k}" data-k="m${dir}${k}" aria-pressed="${k === S.month}" aria-label="${mname(k, { month: 'long', year: 'numeric' })}, ${esc(fmt(totals[k] || 0, S.cur))}"><i><b style="height:${(totals[k] ? Math.max(2, totals[k] / max * 100) : 0).toFixed(1)}%"></b></i><span>${mname(k, { month: 'short' })}</span></button>`).join('')}</div>${toggle}${body}</section>`;
}

function note() {
  const N = {
    signin: '<p><b>Showing your saved numbers.</b> Google ends a sign-in after about an hour. <button class="link" data-signin>Tap to get new emails</button></p>',
    offline: '<p><b>No connection to Gmail.</b> Check your internet and press Refresh.</p>',
    error: '<p><b>Gmail didn\'t answer.</b> Press Refresh to try again.</p>'
  };
  let h = N[S.phase] || '';
  if (S.demo) h = '<p><b>These are sample numbers, not your money.</b> <button class="link" data-back>Back to sign in</button></p>';
  else if (S.phase === 'ready' && !S.mail.length) h = `<p><b>No bank emails in ${esc(TARGET)} yet.</b> In your bank's app, turn on email alerts to that address, or forward alerts there from your other Gmail. They will appear here by themselves.</p>`;
  $('note').innerHTML = h && `<div class="note ${S.demo ? 'warn' : ''}">${h}</div>`;
}
const status = s => $('status').textContent = s;

// ---- Gmail ----
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

// Raise this when the reader learns something new, so emails it passed over are looked at again, once
const READER = 5;
function read(m) {
  const t = MoneyParse.parse(m.subject, m.body, m.at), url = `https://mail.google.com/mail/?authuser=${encodeURIComponent(TARGET)}#all/${encodeURIComponent(m.id)}`;
  if (!t) return { id: m.id, skip: 1, p: READER, subject: m.subject.slice(0, 90), url };
  // Counted on the day the email arrived, not the date written inside it
  return { id: m.id, p: READER, ...t, date: m.at, cat: MoneyParse.category(t.dir, t.payee, m.subject + ' ' + m.body), url };
}
function take(mails) { const all = Object.values(mails); S.mail = all.filter(m => !m.skip); }

// Saved numbers show at once. Gmail is then asked only for recent emails; the whole list is compared twice a day
// and on Refresh, which is when older deleted emails drop out.
const updated = at => `Updated ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} from ${TARGET}.`;
async function sync(all) {
  if (busy || S.demo) return;
  const old = load(CACHE, {}), was = load(SYNCED, {}), saved = Object.keys(old).length > 0;
  const stale = Object.values(old).some(m => m.p !== READER); // saved by an older reader: read all again
  if (!all && !stale && saved && Gmail.signedIn() && Date.now() - was.at < 12e4) {
    last = was.at; S.phase = 'ready'; status(updated(was.at)); render(); return;
  }
  const full = all || stale || !saved || !(Date.now() - was.full < 432e5);
  const days = full ? DAYS : Math.min(DAYS, Math.ceil((Date.now() - was.at) / 864e5) + 3);
  busy = true; $('refresh').disabled = true;
  try {
    status(saved ? 'Showing saved numbers, checking for new emails…' : 'Checking Gmail…');
    const who = (await Gmail.get('profile')).emailAddress.toLowerCase();
    if (who !== TARGET) { Gmail.signOut(); return login(`You signed in as ${who}. This website is for ${TARGET}.`, true); }
    const ids = []; let token = '';
    do {
      const p = await Gmail.get('messages?maxResults=500&q=' + encodeURIComponent(`${WORDS} newer_than:${days}d -in:drafts`) + (token && '&pageToken=' + encodeURIComponent(token)));
      ids.push(...(p.messages || []).map(m => m.id)); token = p.nextPageToken;
    } while (token && ids.length < 5000);
    const mails = {}, todo = [];
    // A recent check keeps what it did not ask about, and drops recent entries Gmail no longer lists
    if (!full) {
      const listed = new Set(ids), since = Date.now() - (days - 1) * 864e5;
      for (const [id, m] of Object.entries(old)) if (listed.has(id) || !(m.date > since)) mails[id] = m;
    }
    // An out-of-date entry stays on screen until its email has been read again
    for (const id of ids) { if (old[id]) mails[id] = old[id]; if (old[id]?.p !== READER) todo.push(id); }
    S.phase = 'reading'; take(mails); render();
    let done = 0, failed = 0, fatal = null; const total = todo.length;
    const work = async () => {
      for (let id; !fatal && (id = todo.shift());) {
        try {
          const m = Gmail.message(await Gmail.get('messages/' + encodeURIComponent(id) + '?format=full'));
          // Mail sent from this address to someone else is not an alert; mail sent to itself is
          mails[id] = m.sentAway ? { id, skip: 1, p: READER } : read(m);
        }
        catch (e) { if (e.code === 'gone') {} else if (['signin', 'offline', 'scope', 'api'].includes(e.code)) fatal = e; else failed++; }
        status(`Reading emails: ${++done} of ${total}`);
        if (done % 25 === 0) { take(mails); store(CACHE, mails); render(); }
      }
    };
    await Promise.all(Array.from({ length: 6 }, work));
    take(mails); store(CACHE, mails);
    if (fatal) throw fatal;
    S.phase = 'ready'; last = Date.now();
    if (!failed) store(SYNCED, { at: last, full: full ? last : was.full });
    status(updated(last) + (failed ? ` ${plural(failed, 'email')} could not be read, press Refresh to retry.` : ''));
  } catch (e) {
    if (e.code === 'scope' || e.code === 'api') { Gmail.signOut(); return login(WHY[e.code]); }
    S.phase = ['signin', 'offline'].includes(e.code) ? e.code : 'error'; status('');
  } finally { busy = false; $('refresh').disabled = false; if (S.phase !== 'login') render(); }
}

// ---- Sign in ----
const WHY = {
  scope: 'Google did not give permission to read Gmail. Sign in again and tick the Gmail box.',
  api: 'The Gmail API is not turned on in your Google project yet. See step 1 in SETUP.md.',
  library: "Google's sign-in did not load. Check your internet or ad blocker, then reload the page.",
  popup_failed_to_open: 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
  popup_closed: 'The Google window was closed before sign-in finished.',
  access_denied: 'Google sign-in was cancelled, or this account is not allowed as a user of your Google project.'
};
let pick = false;
function login(msg, other) {
  if (!S.demo) { try { localStorage.removeItem(MEMBER); } catch {} }
  S.phase = 'login'; S.demo = false; S.mail = []; S.raw = {}; pick = !!other;
  document.body.dataset.view = 'login'; if (!MONEY_CONFIG.clientId) msg = 'Google sign-in is not set up yet. The site owner needs to add the client ID to config.js.';
  // Google's sign-in window cannot report back to an iPhone web app
  if (!msg && navigator.standalone) msg = 'Sign-in may not work from this icon. If it fails, delete the icon, add it again from Safari and turn off "Open as Web App".';
  $('lmsg').textContent = msg || ''; $('lmsg').hidden = !msg; $('go').disabled = !MONEY_CONFIG.clientId;
}
function enter(demo) {
  S.demo = demo; S.phase = demo ? 'demo' : 'reading'; S.cur = ''; S.month = '';
  document.body.dataset.view = 'app'; $('out').innerHTML = demo ? 'Sign in' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/></svg>';
  $('out').classList.toggle('ico', !demo); $('out').setAttribute('aria-label', demo ? 'Sign in' : 'Sign out'); status('');
  if (!demo) { S.saved = load(EDITS, {}); take(load(CACHE, {})); }
  Savings.show(demo); render(); if (!demo) sync();
}
async function signIn() {
  try {
    await Gmail.signIn(MONEY_CONFIG.clientId, TARGET, pick);
    // Check the account before showing or syncing anything
    const who = (await Gmail.get('profile')).emailAddress.toLowerCase();
    if (who !== TARGET) { Gmail.signOut(); return login(`You signed in as ${who}. This website is for ${TARGET}.`, true); }
    store(MEMBER, 1); enter(false);
  }
  catch (e) { const m = WHY[e.code] || 'Google sign-in did not finish (' + e.code + ').'; if (S.phase === 'login') login(m, pick); else toast(m); }
}
$('go').onclick = signIn;
$('demo').onclick = () => enter(true);
$('out').onclick = () => { if (!S.demo) { Gmail.signOut(); try { localStorage.removeItem(CACHE); localStorage.removeItem(SYNCED); } catch {} } login(); };
$('note').onclick = e => { if (e.target.closest('[data-signin]')) signIn(); else if (e.target.closest('[data-back]')) login(); };

// ---- Your changes, kept in this browser ----
async function put(id, d) {
  const before = S.saved[id], next = { ...S.saved };
  if (d) next[id] = d; else delete next[id];
  if (!store(EDITS, next)) throw Error('Saving is not available in this browser.');
  S.saved = next;
  return () => put(id, before || null);
}
let tt; function toast(msg, undo) {
  clearTimeout(tt); const el = $('toast'); el.textContent = msg; el.hidden = false;
  if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = async () => { try { for (const u of undo) await u(); render(); toast('Undone'); } catch { toast("Couldn't undo"); } }; el.append(b); }
  tt = setTimeout(() => el.hidden = true, 7000);
}

function catOptions(v) { $('fc').innerHTML = '<option value="">No category</option>' + Object.entries(CATS[$('fd').value]).map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join(''); }
function edit(t, draft) {
  editing = t; const v = draft || t || { dir: S.tab, amount: '', payee: '', cat: '', date: Date.now() };
  $('dt').textContent = t ? 'Edit transaction' : 'Add transaction';
  $('fd').value = v.dir; $('fa').value = v.amount; $('fp').value = v.payee; $('ft').value = v.day || iso(v.date); catOptions(v.cat);
  $('fal').hidden = !t || t.manual; $('fall').checked = !!v.all;
  $('fm').hidden = !t?.url; if (t?.url) $('fm').href = t.url;
  $('fx').hidden = !t; $('fx').textContent = t?.manual ? 'Delete' : "Don't count this"; $('fe').hidden = true;
  $('dlg').showModal();
}
const fail = e => { $('fe').textContent = /not available/.test(e?.message) ? e.message : "Couldn't save. Please try again."; $('fe').hidden = false; };
const fields = () => ({ dir: $('fd').value, amount: $('fa').value, payee: $('fp').value, cat: $('fc').value, day: $('ft').value, all: $('fall').checked });
$('fd').onchange = () => catOptions('');
$('fq').onclick = () => $('dlg').close();
$('f').onsubmit = async ev => {
  ev.preventDefault();
  const v = fields(), t = editing, [y, m, d] = v.day.split('-').map(Number);
  const raw = v.amount.trim().replace(/\s/g, ''), amount = +(/,\d{1,2}$/.test(raw) ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, ''));
  if (!(amount > 0)) { $('fe').textContent = 'Enter an amount above zero.'; $('fe').hidden = false; return; }
  const same = t && iso(t.date) === v.day, base = { dir: v.dir, amount, payee: v.payee.trim(), cat: v.cat, date: same ? t.date : +new Date(y, m - 1, d, 12) }, undo = [];
  try {
    if (!t || t.manual) undo.push(await put(t ? t.id : 'm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), { kind: 'manual', cur: t?.cur || S.cur, ...base }));
    else {
      undo.push(await put('e_' + t.id, { kind: 'edit', ...base }));
      if (v.all) { const n = norm(S.mail.find(m => m.id === t.id)?.payee) || norm(base.payee); undo.push(await put('r_' + v.dir + '_' + n, { kind: 'rule', dir: v.dir, name: n, cat: v.cat })); }
    }
    $('dlg').close(); S.month = mk(base.date); S.tab = v.dir; render(); toast('Saved', undo);
  } catch (e) { fail(e); }
};
$('fx').onclick = async () => {
  const t = editing;
  try { const u = t.manual ? await put(t.id, null) : await put('e_' + t.id, { kind: 'edit', hidden: true }); $('dlg').close(); render(); toast(t.manual ? 'Deleted' : 'Not counted', [u]); } catch (e) { fail(e); }
};
$('panels').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.month) S.month = d.month;
  else if (d.compare) S.compare = !S.compare;
  else if (d.cat) S.open[d.cat] = !S.open[d.cat];
  else if (d.open) S.open[d.open] = true;
  else if (d.more) limit[d.more] = (limit[d.more] || 100) + 200;
  else if (d.raw) return showRaw(d.raw);
  else if (d.id) { if (S.sample) return toast('This is a sample, so it can\'t be edited'); const t = real().find(x => x.id === d.id); if (t) edit(t); return; }
  render();
  if (d.open) document.querySelector(`[data-cat="${CSS.escape(d.open)}"]`)?.scrollIntoView({ block: 'center' });
};
document.querySelector('.tabs').onclick = e => { const b = e.target.closest('button'); if (b) { S.tab = b.dataset.tab; render(); } };
$('q').oninput = e => { S.q = e.target.value.trim(); render(); };
$('cur').onchange = e => { S.cur = e.target.value; render(); };
$('add').onclick = () => S.demo ? toast('Sign in to add your own entries') : edit(null);
// Google ends a sign-in after about an hour; Refresh then signs in again instead of doing nothing
$('refresh').onclick = () => { if (S.demo || Gmail.signedIn()) return sync(true); store(SYNCED, {}); /* so signing in checks everything */ signIn(); };
// Hide amounts, remembered on this device
const HIDE = 'mt-hide';
function hide(on) {
  document.body.classList.toggle('hide', on);
  $('eye').setAttribute('aria-pressed', on); $('eye').setAttribute('aria-label', on ? 'Show amounts' : 'Hide amounts');
}
try { hide(localStorage.getItem(HIDE) === '1'); } catch {}
$('eye').onclick = () => {
  hide(!amountsHidden()); try { localStorage.setItem(HIDE, amountsHidden() ? '1' : ''); } catch {}
  Savings.redraw(); render();
};
setInterval(() => { if (!document.hidden && last && Date.now() - last > 3e5 && S.phase !== 'login') sync(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && last && Date.now() - last > 3000 && S.phase !== 'login') sync(); });
$('who').textContent = TARGET;
// Once signed in on this device, open straight to the dashboard until Sign out
let member = false; try { member = !!(localStorage.getItem(MEMBER) || localStorage.getItem(CACHE)); } catch {}
if (member || Gmail.signedIn()) enter(false); else login();
}
