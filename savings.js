// Savings: FDs, stocks and other holdings typed in by hand. Kept in this browser and, once allowed,
// in the app's private folder in your own Google Drive so your devices match. Never in the code.
const Savings = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
  const KEY = 'mt-savings:' + MONEY_CONFIG.gmail.toLowerCase();
  const TYPES = { fd: 'Fixed deposits', stock: 'Stocks', fund: 'Mutual funds', gold: 'Gold', other: 'Other savings' };
  const SAMPLE = [
    { id: 's1', type: 'fd', name: 'Sample bank FD', invested: 100000, value: 0, rate: 7.1, start: '2026-08-15', maturity: '2027-08-15' },
    { id: 's2', type: 'stock', name: 'Sample company shares', invested: 25000, value: 28400, qty: 10 },
    { id: 's3', type: 'fund', name: 'Sample index fund', invested: 40000, value: 43150 }
  ];
  const SECTION = 'mt-section', SYM = /^[A-Z0-9&-]{1,20}$/;
  let demo = false, editing = null, timer;
  const money = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(n);
  // Stored entries that cannot be read are left untouched, so saving never wipes them
  function load() { const t = localStorage.getItem(KEY); const l = t ? JSON.parse(t) : []; if (!Array.isArray(l)) throw Error('unreadable'); return l; }
  // An FD is never worth a tiny part of its deposit, so such a "value now" is the monthly interest payout
  const payout = h => h.type === 'fd' && !h.monthly && h.value > 0 && h.value < h.invested / 10 ? { ...h, monthly: h.value, value: 0 } : h;
  const items = () => { if (demo) return SAMPLE; try { return load().filter(h => !h.deleted && !h.month).map(payout); } catch { return []; } };
  // FDs that pay interest out (a monthly amount, or a maturity amount no bigger than the deposit)
  function payMonthly(h) {
    if (h.type !== 'fd') return 0;
    if (h.monthly) return h.monthly;
    return h.rate && h.mat && h.mat <= h.invested ? Math.round(h.invested * h.rate / 1200) : 0;
  }
  // An FD that pays interest out is counted as its deposit plus every monthly payment up to maturity
  function payoutTotal(h) {
    const m = payMonthly(h); if (!m || !h.start || !h.maturity) return 0;
    const a = new Date(h.start + 'T12:00'), b = new Date(h.maturity + 'T12:00');
    const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() - (b.getDate() < a.getDate() ? 1 : 0);
    return Math.round((h.invested + Math.max(0, months) * m) * 100) / 100;
  }
  // Other FDs show the value today: interest is added every quarter, as Indian banks do
  function estimate(h, on) {
    if (h.type !== 'fd' || payMonthly(h) || !h.rate || !h.start || (h.mat && h.mat <= h.invested)) return 0;
    const at = s => new Date(s + 'T12:00'), now = on ? new Date(on) : new Date(); now.setHours(12, 0, 0, 0);
    const end = h.maturity && at(h.maturity) < now ? at(h.maturity) : now;
    const days = Math.max(0, Math.round((end - at(h.start)) / 864e5));
    return Math.round(h.invested * (1 + h.rate / 400) ** (4 * days / 365) * 100) / 100;
  }
  // Stocks with a share symbol are valued at the latest closing price in prices.json, which lists the whole market
  const PRICES = 'mt-prices';
  let market = {}, past = {}, asked = 0;
  try { market = JSON.parse(localStorage.getItem(PRICES)) || {}; } catch {}
  const price = h => h.type === 'stock' && h.sym && h.qty && market.prices && Object.hasOwn(market.prices, h.sym) ? market.prices[h.sym] : 0;
  async function getPrices() {
    if (Date.now() - asked < 10 * 60000) return;
    asked = Date.now();
    try {
      const r = await fetch('prices.json', { cache: 'no-cache' });
      if (!r.ok) throw Error(r.status);
      const next = await r.json();
      if (!next.prices || !next.date) throw Error('unreadable');
      market = next;
      try { localStorage.setItem(PRICES, JSON.stringify(next)); } catch {}
      if (document.body.dataset.sec === 'savings') render();
      const old = await fetch('history.json', { cache: 'no-cache' });
      if (!old.ok) throw Error(old.status);
      past = await old.json();
      if (document.body.dataset.sec === 'savings') render();
    } catch { asked = 0; }
  }
  const worth = h => price(h) ? Math.round(h.qty * price(h) * 100) / 100 : payoutTotal(h) || estimate(h) || h.value || h.invested;
  const sum = (l, f) => l.reduce((n, h) => n + f(h), 0);
  const day = s => new Date(s + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const gain = (v, i) => v === i ? '' : `<span class="${v > i ? 'up' : 'down'}">${v > i ? 'Up' : 'Down'} ${esc(money(Math.abs(v - i)))}</span>`;
  function detail(h) {
    const d = [];
    if (h.type === 'fd') {
      if (h.rate) d.push(h.rate + '% a year');
      if (payMonthly(h)) d.push(`interest paid monthly${payoutTotal(h) ? ', value includes all of it to maturity' : ''}`);
      if (h.start) d.push('started ' + day(h.start));
      if (h.maturity) { const n = Math.ceil((new Date(h.maturity + 'T23:59') - Date.now()) / 864e5); d.push((n > 0 ? `matures ${day(h.maturity)}` : `matured ${day(h.maturity)}`) + (payoutTotal(h) || h.mat ? ` at ${money(payoutTotal(h) || h.mat)}` : '')); }
    }
    if (estimate(h)) d.push('value estimated');
    if (h.qty) d.push(h.qty + (h.type === 'gold' ? ' grams' : h.qty === 1 ? ' unit' : ' units'));
    if (price(h)) d.push(`closed at ${money(price(h))} on ${day(market.date)}`);
    else if (h.type === 'stock' && h.sym && market.prices) d.push(`no price found for ${h.sym}`);
    return d.join(', ');
  }
  // ---- Month by month ----
  // Each month's total is noted while the month runs, and travels with the entries to your other devices.
  // Months before that are worked out from FD start dates; shares have no purchase date, so they are left out.
  const monthKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const round = n => Math.round(n * 100) / 100;
  let picked = '';
  const of = (l, type) => round(sum(l.filter(h => h.type === type), worth));
  const split = l => ({ fd: of(l, 'fd'), rest: round(sum(l.filter(h => h.type !== 'fd'), worth)), stock: of(l, 'stock'), fund: of(l, 'fund') });
  function record(l) {
    if (demo || l.some(h => h.type === 'stock' && h.sym) && !market.prices) return;
    let all; try { all = load(); } catch { return; }
    const month = monthKey(new Date()), id = 'm-' + month, i = all.findIndex(x => x.id === id), was = all[i];
    const now = split(l);
    if (was ? Object.keys(now).every(k => was[k] === now[k]) : !l.length) return;
    const next = { id, month, invested: 0, ...now, updated: Math.max(Date.now(), (was?.updated || 0) + 1) };
    if (i < 0) all.push(next); else all[i] = next;
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { return; }
    sync();
  }
  function byMonth(l) {
    let noted = []; if (!demo) try { noted = load().filter(h => h.month); } catch {}
    const today = new Date(), months = [];
    for (let i = 5; i >= 0; i--) {
      const end = new Date(today.getFullYear(), today.getMonth() - i + 1, 0, 12), key = monthKey(end);
      const kept = noted.find(h => h.month === key);
      let m;
      if (!i) m = split(l);
      else if (kept) m = { fd: kept.fd, rest: kept.rest };
      else m = { fdOnly: true, rest: 0, fd: round(sum(l.filter(h => h.type === 'fd' && h.start && new Date(h.start + 'T12:00') <= end), h => payoutTotal(h) || estimate(h, end) || h.value || h.invested)) };
      const total = round(m.fd + m.rest);
      if (total || months.length) months.push({ ...m, key, total, date: end });
    }
    return months;
  }
  const short = n => '₹' + (n >= 1e7 ? +(n / 1e7).toFixed(2) + 'Cr' : n >= 1e5 ? +(n / 1e5).toFixed(1) + 'L' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : Math.round(n));
  function graph(l) {
    const ms = byMonth(l); $('sgraph').hidden = !ms.length; if (!ms.length) return;
    const max = Math.max(1, ...ms.map(m => m.total)), name = (m, o) => m.date.toLocaleDateString('en-GB', o);
    const i = Math.max(0, ms.findIndex(m => m.key === picked) < 0 ? ms.length - 1 : ms.findIndex(m => m.key === picked));
    const part = (v, c) => v ? `<b class="${c}" style="height:${Math.max(2, v / max * 100).toFixed(1)}%"></b>` : '';
    $('sbars').innerHTML = ms.map((m, n) => `<button data-month="${m.key}" aria-pressed="${n === i}" aria-label="${name(m, { month: 'long', year: 'numeric' })}, ${esc(money(m.total))}"><em>${short(m.total)}</em><i>${part(m.rest, 'rest')}${part(m.fd, 'fd')}</i><span>${name(m, { month: 'short' })}</span></button>`).join('');
    const m = ms[i], before = ms[i - 1], change = before ? round(m.total - before.total) : 0;
    $('sinfo').innerHTML = `<b>${name(m, { month: 'long', year: 'numeric' })}: ${esc(money(m.total))}</b><br>FDs ${esc(money(m.fd))}${m.fdOnly ? '' : `, stocks and other ${esc(money(m.rest))}`}`
      + (change ? `<br><span class="${change > 0 ? 'up' : 'down'}">${change > 0 ? 'Up' : 'Down'} ${esc(money(Math.abs(change)))}</span> from ${name(before, { month: 'long' })}` : '')
      + (ms.some(x => x.fdOnly) ? '<br><small>Earlier months count only FDs, from their start dates.</small>' : '');
  }
  // ---- Stocks and mutual funds ----
  // A month with no noted total shows what the shares held now were worth at that month's end.
  // Mutual funds have no price source, so they only have the months that were noted.
  let chosen = '';
  const SERIES = [['stock', 'Stocks'], ['fund', 'Mutual funds']];
  function points(l) {
    let noted = []; if (!demo) try { noted = load().filter(h => h.month); } catch {}
    const today = new Date(), stocks = l.filter(h => h.type === 'stock'), out = [];
    for (let i = 5; i >= 0; i--) {
      const end = new Date(today.getFullYear(), today.getMonth() - i + 1, 0, 12), key = monthKey(end), kept = noted.find(h => h.month === key);
      const p = { key, date: end, stock: 0, fund: 0 };
      if (!i) Object.assign(p, { stock: of(l, 'stock'), fund: of(l, 'fund') });
      else {
        p.fund = kept?.fund || 0;
        if (kept?.stock !== undefined) p.stock = kept.stock;
        else {
          // Only when every share had a price then, so a later listing does not look like a jump
          const then = !demo && past[key]?.prices;
          if (then && stocks.length && stocks.every(h => !h.sym || !h.qty || Object.hasOwn(then, h.sym))) {
            p.stock = round(sum(stocks, h => h.sym && h.qty ? h.qty * then[h.sym] : worth(h))); p.worked = true;
          }
        }
      }
      if (p.stock || p.fund || out.length) out.push(p);
    }
    return out;
  }
  function lines(l) {
    const ps = points(l), used = SERIES.filter(([k]) => ps.some(p => p[k])); $('sline').hidden = !used.length; if (!used.length) return;
    const all = ps.flatMap(p => used.map(([k]) => p[k]).filter(Boolean)), low = Math.min(...all), high = Math.max(...all), room = (high - low) * .15 || high * .1;
    const min = Math.max(0, low - room), max = high + room;
    const x = n => ps.length === 1 ? 193 : 62 + n * 262 / (ps.length - 1), y = v => (140 - (v - min) / (max - min) * 128).toFixed(1);
    const label = n => '₹' + (n >= 1e7 ? (n / 1e7).toFixed(2) + 'Cr' : n >= 1e5 ? (n / 1e5).toFixed(2) + 'L' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : Math.round(n));
    const name = (p, o) => p.date.toLocaleDateString('en-GB', o);
    let at = ps.findIndex(p => p.key === chosen); if (at < 0) at = ps.length - 1;
    let svg = [min, (min + max) / 2, max].map(v => `<line class="grid" x1="48" x2="338" y1="${y(v)}" y2="${y(v)}"/><text x="44" y="${+y(v) + 4}" text-anchor="end">${label(v)}</text>`).join('');
    svg += `<line class="cross" x1="${x(at)}" x2="${x(at)}" y1="8" y2="142"/>`;
    for (const [k] of used) {
      ps.forEach((p, n) => { const q = ps[n - 1]; if (q?.[k] && p[k]) svg += `<line class="ln ${k}${q.worked && k === 'stock' ? ' dash' : ''}" x1="${x(n - 1)}" y1="${y(q[k])}" x2="${x(n)}" y2="${y(p[k])}"/>`; });
      ps.forEach((p, n) => { if (p[k]) svg += `<circle class="pt ${k}${p.worked && k === 'stock' ? ' worked' : ''}" cx="${x(n)}" cy="${y(p[k])}" r="4.5"/>`; });
    }
    svg += ps.map((p, n) => `<text x="${x(n)}" y="160" text-anchor="middle"${n === at ? ' class="on"' : ''}>${name(p, { month: 'short' })}</text><rect data-month="${p.key}" x="${x(n) - 24}" y="0" width="48" height="166"/>`).join('');
    const p = ps[at], q = ps[at - 1];
    $('schart').innerHTML = `<svg viewBox="0 0 348 166" role="img" aria-label="${esc(ps.map(m => name(m, { month: 'long' }) + ': ' + used.filter(([k]) => m[k]).map(([k, t]) => t + ' ' + money(m[k])).join(', ')).join('. '))}">${svg}</svg>`;
    $('skey').innerHTML = used.map(([k, t]) => `<span><i class="${k}"></i>${t}</span>`).join('');
    $('sval').innerHTML = `<b>${name(p, { month: 'long', year: 'numeric' })}</b>` + used.filter(([k]) => p[k]).map(([k, t]) => {
      const change = q?.[k] ? round(p[k] - q[k]) : 0;
      return `<br>${t} ${esc(money(p[k]))}${change ? ` <span class="${change > 0 ? 'up' : 'down'}">${change > 0 ? 'up' : 'down'} ${esc(money(Math.abs(change)))}</span>` : ''}`;
    }).join('') + (ps.some(m => m.worked) ? '<br><small>Hollow points show what the shares you hold now were worth then.</small>' : '')
      + (used.some(([k]) => k === 'fund') ? '' : '<br><small>Add a mutual fund to see its line.</small>');
  }
  function render() {
    const l = items(), inv = sum(l, h => h.invested), now = sum(l, worth);
    $('stotal').textContent = money(now);
    record(l); graph(l); lines(l);
    $('ssub').innerHTML = l.length ? `Put in ${esc(money(inv))} ${gain(now, inv)}` : 'Nothing added yet';
    $('slist').innerHTML = Object.entries(TYPES).map(([k, name]) => {
      const g = l.filter(h => h.type === k); if (!g.length) return '';
      return `<h3><span>${name}</span><span>${esc(money(sum(g, worth)))}</span></h3>` + g.map(h => `<button class="hold" data-id="${esc(h.id)}"><span><b>${esc(h.name)}</b><small>${esc(detail(h))}</small></span><span><b>${esc(money(worth(h)))}</b><small>${gain(worth(h), h.invested)}</small></span></button>`).join('');
    }).join('') || '<p class="empty">Add your first FD, stock or other saving.</p>';
  }
  function toast(msg, undo) {
    clearTimeout(timer); const el = $('toast'); el.textContent = msg; el.hidden = false;
    if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => { try { undo(); render(); toast('Undone'); } catch { toast("Couldn't undo"); } }; el.append(b); }
    timer = setTimeout(() => el.hidden = true, 7000);
  }
  // Changes one entry in the latest stored list; returns a function that puts it back.
  // A deleted entry stays as a marker, so another device does not bring it back.
  function put(id, h) {
    const l = load(), i = l.findIndex(x => x.id === id), before = l[i];
    const next = { ...(h || { id, deleted: true }), updated: Math.max(Date.now(), (before?.updated || 0) + 1) };
    if (i < 0) l.push(next); else l[i] = next;
    localStorage.setItem(KEY, JSON.stringify(l));
    sync();
    return () => put(id, before && !before.deleted ? before : null);
  }

  // ---- Keeping devices the same ----
  const FILE = 'mt-savings.json';
  let running = null, again = false;
  // Entry by entry, the latest change wins
  function merge(...lists) {
    const by = new Map();
    for (const h of lists.flat()) if (h?.id && (!by.has(h.id) || (h.updated || 0) > (by.get(h.id).updated || 0))) by.set(h.id, h);
    return [...by.values()].sort((a, b) => a.id < b.id ? -1 : 1);
  }
  function note(text, button) {
    $('ssync').textContent = text; $('son').hidden = !button; if (button) $('son').textContent = button;
  }
  async function pull() {
    const files = await Gmail.readFiles(FILE);
    if (files.some(f => !Array.isArray(f.data))) throw Error('unreadable');
    const all = merge(load(), ...files.map(f => f.data)), json = JSON.stringify(all);
    localStorage.setItem(KEY, json);
    if (!files.length ? all.length : JSON.stringify(merge(files[0].data)) !== json) await Gmail.writeFile(files[0]?.id, FILE, all);
  }
  function sync() {
    if (demo) return note('');
    if (!Gmail.signedIn()) return note('Showing what is saved on this device.', 'Tap to sync');
    if (!Gmail.canDrive()) return note('Saved on this device only.', 'Sync with my Google account');
    if (running) { again = true; return running; }
    note('Syncing…');
    return running = (async () => {
      try {
        do { again = false; await pull(); } while (again);
        note('Synced with your Google account.');
      } catch (e) {
        if (e.code === 'api') note('Not synced. Turn on the Google Drive API in your Google project, then try again.', 'Try again');
        else if (e.code === 'scope' || e.code === 'signin') note('Not synced. Sign in again to sync.', 'Sync with my Google account');
        else note('Not synced. Your entries are safe on this device.', 'Try again');
      } finally { running = null; if (document.body.dataset.sec === 'savings') render(); }
    })();
  }
  function fields() {
    const t = $('sk').value;
    $('sfd').hidden = $('sfd2').hidden = $('sfd3').hidden = $('sfdn').hidden = t !== 'fd'; $('sqw').hidden = t === 'fd' || t === 'other';
    $('sxw').hidden = t !== 'stock';
    $('sql').textContent = t === 'gold' ? 'Grams (optional)' : 'Units or shares (optional)';
  }
  function open(h) {
    if (demo) return toast('Sign in to add your own savings');
    editing = h; $('sdt').textContent = h ? 'Edit saving' : 'Add saving';
    $('sk').value = h?.type || 'fd'; $('sn').value = h?.name || ''; $('si').value = h?.invested || ''; $('sv').value = h?.value || '';
    $('sr').value = h?.rate || ''; $('sm').value = h?.maturity || ''; $('sb').value = h?.start || ''; $('sa').value = h?.mat || ''; $('so').value = h?.monthly || ''; $('sq').value = h?.qty || ''; $('sx').value = h?.sym || '';
    $('sdel').hidden = !h; $('se').hidden = true; fields(); $('sdlg').showModal();
  }
  const fail = m => { $('se').textContent = m; $('se').hidden = false; };
  const num = id => { const v = $(id).value.replace(/[,\s₹]/g, ''); return v === '' ? 0 : /^\d+(\.\d+)?$/.test(v) ? +v : NaN; };
  function section(name) {
    document.body.dataset.sec = name;
    try { localStorage.setItem(SECTION, name); } catch {}
    document.querySelectorAll('.sec button').forEach(b => b.setAttribute('aria-pressed', b.dataset.sec === name));
    if (name === 'savings') { render(); sync(); getPrices(); }
  }

  $('son').onclick = async () => {
    try {
      if (!Gmail.canDrive()) await Gmail.signIn(MONEY_CONFIG.clientId, MONEY_CONFIG.gmail);
      // Another account picked in the Google window must not receive these entries
      if ((await Gmail.get('profile')).emailAddress.toLowerCase() !== MONEY_CONFIG.gmail.toLowerCase()) { Gmail.signOut(); return note(`Not synced. Choose ${MONEY_CONFIG.gmail} when you sign in.`, 'Sync with my Google account'); }
    }
    catch { return note('Not synced. Google sign-in did not finish.', 'Sync with my Google account'); }
    if (!Gmail.canDrive()) return note('Not synced. Sign in again and tick the Google Drive box.', 'Sync with my Google account');
    sync(); $('refresh').click();
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.dataset.sec === 'savings') { sync(); getPrices(); } });
  // ---- Adding from a private link ----
  // Entries travel after the # of a link, which is never sent to a server. Nothing is saved until you confirm.
  const PENDING = 'mt-add';
  let offered = [];
  function takeLink() {
    const m = location.hash.match(/^#add=([\w-]+)$/); if (!m) return;
    try { sessionStorage.setItem(PENDING, m[1]); } catch { return; }
    history.replaceState(null, '', location.pathname);
  }
  function clean(h) {
    const n = v => Number.isFinite(v) && v > 0 ? v : 0, d = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : '';
    if (!h || !Object.hasOwn(TYPES, h.type) || !/^[\w-]{1,40}$/.test(h.id) || !String(h.name || '').trim() || !n(h.invested)) return null;
    return { id: h.id, type: h.type, name: String(h.name).trim().slice(0, 48), invested: h.invested, value: n(h.value), rate: n(h.rate), qty: n(h.qty), maturity: d(h.maturity), start: d(h.start), mat: n(h.mat), monthly: n(h.monthly), sym: SYM.test(h.sym) ? h.sym : '' };
  }
  function offer() {
    let text; try { text = sessionStorage.getItem(PENDING); } catch {}
    if (!text || demo) return;
    section('savings');
    try { offered = JSON.parse(atob(text.replace(/-/g, '+').replace(/_/g, '/'))).map(clean).filter(Boolean); } catch { offered = []; }
    if (!offered.length) { done(); return toast('That link could not be read'); }
    const have = new Set(items().map(h => h.id));
    offered = offered.filter(h => !have.has(h.id));
    if (!offered.length) { done(); return toast('These are already in your savings'); }
    $('ilist').innerHTML = offered.map(h => `<li><b>${esc(h.name)}</b>, ${esc(money(worth(h)))}<br><small>Put in ${esc(money(h.invested))}. ${esc(detail(h))}</small></li>`).join('');
    if (!$('idlg').open) $('idlg').showModal();
  }
  function done() { try { sessionStorage.removeItem(PENDING); } catch {} if ($('idlg').open) $('idlg').close(); }
  $('iyes').onclick = () => {
    try { const undos = offered.map(h => put(h.id, h)); done(); render(); toast('Added', () => undos.forEach(u => u())); }
    catch { done(); toast("Couldn't save in this browser"); }
  };
  $('ino').onclick = done;
  window.addEventListener('hashchange', () => { takeLink(); if (document.body.dataset.view === 'app') offer(); });
  takeLink();

  $('sbars').onclick = e => { const b = e.target.closest('button'); if (b) { picked = b.dataset.month; graph(items()); $('sbars').querySelector('[aria-pressed=true]').focus(); } };
  $('schart').onclick = e => { const m = e.target.dataset?.month; if (m) { chosen = m; lines(items()); } };
  $('sk').onchange = fields;
  $('sadd').onclick = () => open(null);
  $('sq0').onclick = () => $('sdlg').close();
  $('slist').onclick = e => { const b = e.target.closest('button'); if (b) open(items().find(h => h.id === b.dataset.id)); };
  document.querySelector('.sec').onclick = e => { const b = e.target.closest('button'); if (b) section(b.dataset.sec); };
  $('sf').onsubmit = e => {
    e.preventDefault();
    const type = $('sk').value, invested = num('si'), value = num('sv'), rate = type === 'fd' ? num('sr') : 0, qty = type === 'fd' || type === 'other' ? 0 : num('sq'), mat = type === 'fd' ? num('sa') : 0, monthly = type === 'fd' ? num('so') : 0;
    if (!(invested > 0)) return fail('Enter the amount you put in.');
    if ([value, rate, qty, mat, monthly].some(Number.isNaN)) return fail('Use numbers only, for example 25000 or 7.1.');
    const h = { id: editing?.id || 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, name: $('sn').value.trim(), invested, value, rate, qty, maturity: type === 'fd' ? $('sm').value : '', start: type === 'fd' ? $('sb').value : '', mat, monthly, sym: type === 'stock' ? $('sx').value.trim().toUpperCase() : '' };
    if (h.sym && !SYM.test(h.sym)) return fail('Enter the share symbol as your broker shows it, for example INFY.');
    if (!h.name) return fail('Enter a name.');
    try { const undo = put(h.id, h); $('sdlg').close(); render(); toast('Saved', undo); } catch { fail("Couldn't save in this browser."); }
  };
  $('sdel').onclick = () => { try { const undo = put(editing.id, null); $('sdlg').close(); render(); toast('Deleted', undo); } catch { fail("Couldn't delete."); } };

  return { show(isDemo) {
    demo = isDemo; let last; try { last = localStorage.getItem(SECTION); } catch {}
    section(last === 'savings' ? 'savings' : 'money'); sync(); offer();
  } };
})();
