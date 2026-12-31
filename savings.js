// Savings: FDs, stocks and other holdings typed in by hand. Kept in this browser and, once allowed,
// in the app's private folder in your own Google Drive so your devices match. Never in the code.
// Hide amounts: every amount on screen is formatted through this check
const amountsHidden = () => document.body.classList.contains('hide');
const MASK = '₹••••';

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
  const plain = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(n);
  const money = n => amountsHidden() ? MASK : plain(n);
  // Stored entries that cannot be read are left untouched, so saving never wipes them
  function load() { const t = localStorage.getItem(KEY); const l = t ? JSON.parse(t) : []; if (!Array.isArray(l)) throw Error('unreadable'); return l; }
  // LIC is a yearly payment to keep up, so it has its own tab and is not part of the savings total
  const SAMPLE_LIC = [{ id: 'l1', type: 'lic', name: 'Sample LIC policy', invested: 60000, premium: 20000, years: 20, paid: 3, start: '2024-03-15', maturity: '2044-03-15', mat: 700000, cover: 500000 }];
  const policies = () => { if (demo) return SAMPLE_LIC; try { return load().filter(h => !h.deleted && h.type === 'lic'); } catch { return []; } };
  // An FD is never worth a tiny part of its deposit, so such a "value now" is the monthly interest payout
  const payout = h => h.type === 'fd' && !h.monthly && h.value > 0 && h.value < h.invested / 10 ? { ...h, monthly: h.value, value: 0 } : h;
  const items = () => { if (demo) return SAMPLE; try { return load().filter(h => !h.deleted && !h.month && h.type !== 'lic' && h.type !== 'emi').map(payout); } catch { return []; } };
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
      if (document.body.dataset.sec !== 'money') render();
      const old = await fetch('history.json', { cache: 'no-cache' });
      if (!old.ok) throw Error(old.status);
      past = await old.json();
      if (document.body.dataset.sec !== 'money') render();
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
  // FDs in earlier months are worked out from their start dates.
  const monthKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const round = n => Math.round(n * 100) / 100;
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
  // ---- The graph ----
  // A month with no noted total shows what the shares held now were worth at that month's end.
  // Mutual funds have no price source, so they only have the months that were noted.
  let chosen = '';
  const SERIES = [['fd', 'Fixed deposits'], ['stock', 'Stocks'], ['fund', 'Mutual funds']];
  function points(l) {
    let noted = []; if (!demo) try { noted = load().filter(h => h.month); } catch {}
    const today = new Date(), stocks = l.filter(h => h.type === 'stock'), out = [];
    for (let i = 5; i >= 0; i--) {
      const end = new Date(today.getFullYear(), today.getMonth() - i + 1, 0, 12), key = monthKey(end), kept = noted.find(h => h.month === key);
      const p = { key, date: end, fd: 0, stock: 0, fund: 0 };
      if (!i) Object.assign(p, { fd: of(l, 'fd'), stock: of(l, 'stock'), fund: of(l, 'fund') });
      else {
        p.fund = kept?.fund || 0;
        p.fd = kept?.fd ?? round(sum(l.filter(h => h.type === 'fd' && h.start && new Date(h.start + 'T12:00') <= end), h => payoutTotal(h) || estimate(h, end) || h.value || h.invested));
        if (kept?.stock !== undefined) p.stock = kept.stock;
        else {
          // Only when every share had a price then, so a later listing does not look like a jump
          const then = !demo && past[key]?.prices;
          if (then && stocks.length && stocks.every(h => !h.sym || !h.qty || Object.hasOwn(then, h.sym))) {
            p.stock = round(sum(stocks, h => h.sym && h.qty ? h.qty * then[h.sym] : worth(h))); p.worked = true;
          }
        }
      }
      if (p.fd || p.stock || p.fund || out.length) out.push(p);
    }
    return out;
  }
  const rupees = n => money(Math.round(n));
  const shortly = n => amountsHidden() ? MASK : '₹' + (n >= 1e7 ? (n / 1e7).toFixed(2) + 'Cr' : n >= 1e5 ? (n / 1e5).toFixed(2) + 'L' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : Math.round(n));
  // Today's total as a ring, one slice for each kind of saving
  function split_(l) {
    const parts = Object.entries(TYPES).map(([k, name]) => [k, name, sum(l.filter(h => h.type === k), worth)]).filter(p => p[2] > 0);
    const total = sum(parts, p => p[2]), gap = parts.length > 1 ? .8 : 0;
    let from = 0;
    const slices = parts.map(([k, , v]) => { const size = v / total * 100, s = `<circle class="${k}" r="46" cx="60" cy="60" pathLength="100" stroke-dasharray="${Math.max(.6, size - gap).toFixed(2)} 100" stroke-dashoffset="${(-from).toFixed(2)}"/>`; from += size; return s; }).join('');
    const pct = v => { const p = v / total * 100; return p < 1 ? '<1%' : Math.round(p) + '%'; };
    $('ssplit').innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true"><g transform="rotate(-90 60 60)">${slices}</g></svg><ul>`
      + parts.map(([k, name, v]) => `<li><i class="${k}"></i><span>${name}<small>${esc(rupees(v))}</small></span><b>${pct(v)}</b></li>`).join('') + '</ul>';
  }
  // One small chart for each kind, each on its own scale so its ups and downs can be seen
  function chart(ps, k, title) {
    const have = ps.filter(p => p[k]), values = have.map(p => p[k]), low = Math.min(...values), high = Math.max(...values);
    const x = n => ps.length === 1 ? 180 : 22 + n * 304 / (ps.length - 1), y = v => +(high === low ? 52 : 86 - (v - low) / (high - low) * 68).toFixed(1);
    const at = have.find(p => p.key === chosen) || have[have.length - 1], latest = at === have[have.length - 1];
    const name = (p, o) => p.date.toLocaleDateString('en-GB', o), short = p => name(p, { month: 'short' });
    const since = latest ? have[0] : have[have.indexOf(at) - 1], change = since && since !== at ? Math.round(at[k] - since[k]) : 0;
    const dots = have.map(p => [x(ps.indexOf(p)), y(p[k]), p]);
    const path = dots.map(([a, b], n) => (n ? 'L' : 'M') + a + ' ' + b).join('');
    const svg = `<defs><linearGradient id="g-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="${k}" stop-opacity=".35"/><stop offset="1" class="${k}" stop-opacity="0"/></linearGradient></defs>`
      + (dots.length > 1 ? `<path fill="url(#g-${k})" d="${path}L${dots[dots.length - 1][0]} 100L${dots[0][0]} 100Z"/><path class="ln ${k}" d="${path}"/>` : '')
      + dots.map(([a, b, p]) => `<circle class="pt ${k}${k === 'stock' && p.worked ? ' worked' : ''}" cx="${a}" cy="${b}" r="${p === at ? 6 : 3.5}"/>`).join('')
      + ps.map((p, n) => `<text x="${x(n)}" y="118" text-anchor="middle"${p === at ? ' class="on"' : ''}>${short(p)}</text><rect data-month="${p.key}" x="${x(n) - 25}" y="0" width="50" height="124"/>`).join('');
    const label = `${title}. ` + have.map(p => `${name(p, { month: 'long' })} ${rupees(p[k])}`).join(', ');
    return `<div class="trend"><div class="th"><span><i class="${k}"></i>${title}</span><b>${esc(rupees(at[k]))}</b></div>`
      + `<p><small>${have.length > 1 ? `Low ${esc(shortly(low))}, high ${esc(shortly(high))}` : 'The line starts next month'}</small><span>${latest ? '' : name(at, { month: 'short' }) + ': '}${change ? `<span class="${change > 0 ? 'up' : 'down'}">${change > 0 ? '▲' : '▼'} ${esc(rupees(Math.abs(change)))}</span> ${latest ? 'since' : 'from'} ${short(since)}` : ''}</span></p>`
      + `<svg viewBox="0 0 348 124" role="img" aria-label="${esc(label)}">${svg}</svg></div>`;
  }
  let graphs = false;
  function nextFd(l) {
    const h = l.filter(h => h.type === 'fd' && h.maturity && daysTo(new Date(h.maturity + 'T12:00')) >= 0).sort((a, b) => a.maturity < b.maturity ? -1 : 1)[0];
    $('snext').hidden = !h; if (!h) return;
    $('snext').innerHTML = `<small>Next FD maturing</small><span class="pairline"><b>${esc(h.name)}</b><b>${esc(money(expected(h)))}</b></span><small>${day(h.maturity)}, ${inDays(daysTo(new Date(h.maturity + 'T12:00')))}</small>` + (fdReminder(h) ? link(fdReminder(h), 'Remind me a week before') : '');
  }
  // Each share's gain since buying, and its change on the latest trading day
  function stockSide(h) {
    const w = worth(h), pct = h.invested ? ` (${Math.abs((w - h.invested) / h.invested * 100).toFixed(1)}%)` : '', before = price(h) && market.prev?.[h.sym];
    const move = before ? (price(h) - before) / before * 100 : null;
    return (w === h.invested ? '' : `<small><span class="${w > h.invested ? 'up' : 'down'}">${w > h.invested ? 'Up' : 'Down'} ${esc(money(Math.abs(w - h.invested)))}${pct}</span></small>`)
      + (move === null ? '' : `<small class="${move < 0 ? 'down' : 'up'}">${move < 0 ? '▼' : '▲'} ${Math.abs(move).toFixed(2)}% on ${new Date(market.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</small>`);
  }
  function lines(l) {
    const ps = points(l), used = SERIES.filter(([k]) => ps.some(p => p[k])); $('sgraphs').hidden = !l.length; $('sline').hidden = !l.length || !graphs;
    $('sgraphs').textContent = graphs ? 'Hide graphs' : 'Show graphs'; $('sgraphs').setAttribute('aria-expanded', graphs); if (!l.length) return;
    split_(l);
    $('schart').innerHTML = used.map(([k, title]) => chart(ps, k, title)).join('');
    $('sval').textContent = used.some(([k]) => k === 'stock') && ps.some(p => p.worked) ? "Hollow points: today's shares at that month's prices." : '';
  }
  function render() {
    const l = items(), inv = sum(l, h => h.invested), now = sum(l, worth);
    $('stotal').textContent = money(now);
    record(l); nextFd(l); lines(l); changed();
    $('ssub').innerHTML = l.length ? `Put in ${esc(money(inv))} ${gain(now, inv)}` : 'Nothing added yet';
    $('slist').innerHTML = Object.entries(TYPES).map(([k, name]) => {
      const g = l.filter(h => h.type === k); if (!g.length) return '';
      return `<h3><span>${name}</span><span>${esc(money(sum(g, worth)))}</span></h3>` + g.map(h => `<button class="hold" data-id="${esc(h.id)}"><span><b>${esc(h.name)}</b><small>${esc(detail(h))}</small></span><span><b>${esc(money(worth(h)))}</b>${h.type === 'stock' ? stockSide(h) : `<small>${gain(worth(h), h.invested)}</small>`}</span></button>`).join('');
    }).join('') || '<p class="empty">Add your first FD, stock or other saving.</p>';
  }
  // The premium after the ones marked paid falls due that many years after the first one
  const due = h => { const [y, m, d] = h.start.split('-').map(Number); return new Date(y + (h.paid || 0), m - 1, d, 12); };
  const longDay = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  // ---- Reminders ----
  // Each link opens Google Calendar with the alert filled in, a few days before the money is due.
  // Nothing is added until you save it there, and your phone's calendar does the alerting.
  function calendar(text, at, recur) {
    const stamp = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const q = new URLSearchParams({ action: 'TEMPLATE', text, dates: `${stamp(at)}T090000/${stamp(at)}T093000`, ctz: 'Asia/Kolkata' });
    if (recur) q.set('recur', 'RRULE:' + recur);
    return 'https://calendar.google.com/calendar/render?' + q;
  }
  const before = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n, 12);
  const link = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener">${label}</a>`;
  const reminder = h => calendar(`Pay LIC premium ${plain(h.premium)} by ${longDay(due(h))}`, before(due(h), 3), 'FREQ=YEARLY;COUNT=' + (h.years - (h.paid || 0)));
  // A monthly repeat: a due date on the 1st to 3rd is counted back from the end of the month before
  function emiReminder(h) {
    let k = emiPaid(h); while (k < h.years && before(emiDate(h, k), 3) < noon()) k++;
    if (k >= h.years) return '';
    const d = +h.start.slice(8), each = d <= 3 ? d - 4 : d - 3;
    return calendar(`${h.name} EMI ${plain(h.premium)} due on the ${d}${d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'}`, before(emiDate(h, k), 3), `FREQ=MONTHLY;BYMONTHDAY=${each};COUNT=${h.years - k}`);
  }
  function fdReminder(h) {
    if (h?.type !== 'fd' || !h.maturity) return '';
    const end = new Date(h.maturity + 'T12:00'); if (end <= noon()) return '';
    const early = before(end, 7), tomorrow = before(noon(), -1);
    return calendar(`FD matures on ${longDay(end)}: ${h.name}, ${plain(expected(h))}`, early > tomorrow ? early : tomorrow);
  }
  function policy(h) {
    const left = Math.max(0, h.years - (h.paid || 0)), at = left && h.start && due(h);
    const now = new Date(); now.setHours(12, 0, 0, 0);
    const days = at ? Math.round((at - now) / 864e5) : 0;
    const when = days > 1 ? `in ${days} days` : days === 1 ? 'tomorrow' : days === 0 ? 'today' : `${-days} days overdue`;
    const top = !left ? `<div class="card due"><h2>${esc(h.name)}</h2><p>All ${h.years} premiums are paid.</p></div>`
      : `<div class="card due${days < 0 ? ' late' : ''}"><p>${esc(h.name)}: next premium</p><div class="big">${esc(money(h.premium))}</div>`
        + (at ? `<p>due ${longDay(at)}, ${when}</p>` : '<p>Add the first premium date to see when it is due.</p>')
        + (at && days <= 45 ? `<button class="btn main" data-paid="${esc(h.id)}">I paid this premium</button>` : '')
        + (at && days > 3 ? link(reminder(h), 'Add a yearly reminder to your calendar') : '') + '</div>';
    const boxes = Array.from({ length: Math.min(h.years, 100) }, (_, i) => `<i${i < h.paid ? ' class="done"' : i === (h.paid || 0) ? ' class="next"' : ''}></i>`).join('');
    const pair = (a, x, b, y) => `<p class="pair"><span>${a}<b>${x}</b></span><span>${b}<b>${y}</b></span></p>`;
    // What to keep aside each month so the premium is ready on its date
    let aside = '';
    if (at && days > 0) {
      const months = Math.max(1, Math.floor(days / 30.4)), yearly = Math.ceil(h.premium / 12);
      aside = months < 12 ? `<div class="card"><p>Set aside for this premium</p><h2>${esc(money(Math.ceil(h.premium / months)))} a month</h2><p>for ${months === 1 ? 'the next month' : `the next ${months} months`}, then ${esc(money(yearly))} a month for the years after.</p></div>`
        : `<div class="card"><p>Set aside for the next premium</p><h2>${esc(money(yearly))} a month</h2></div>`;
    }
    return top + aside + `<div class="card"><p>${h.paid || 0} of ${h.years} years paid</p><div class="years" aria-hidden="true">${boxes}</div>`
      + pair('Paid so far', esc(money(h.invested)), 'Still to pay', esc(money(left * h.premium))) + '</div>'
      + (h.mat || h.cover ? `<div class="card">${pair(h.mat ? 'Expected at maturity' + (h.maturity ? ', ' + new Date(h.maturity + 'T12:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '') : '', h.mat ? esc(money(h.mat)) : '', h.cover ? 'Life cover' : '', h.cover ? esc(money(h.cover)) : '')}</div>` : '')
      + `<button class="link edit" data-edit="${esc(h.id)}">Edit policy</button>`;
  }
  // An FD is expected to be worth its maturity amount; anything else is shown at its value now
  const expected = h => h.type !== 'fd' ? worth(h) : payoutTotal(h) || h.mat || (h.maturity && estimate(h, h.maturity + 'T12:00')) || worth(h);
  const noon = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; };
  const daysTo = d => Math.round((d - noon()) / 864e5);
  const inDays = n => n > 1 ? `in ${n} days` : n === 1 ? 'tomorrow' : n === 0 ? 'today' : `${-n} days overdue`;
  // ---- Loan EMIs ----
  // Monthly loan payments are taken by the bank, so each one counts as paid once its date has passed
  const loans = () => { if (demo) return []; try { return load().filter(h => !h.deleted && h.type === 'emi'); } catch { return []; } };
  function emiDate(h, k) {
    const [y, m, d] = h.start.split('-').map(Number), last = new Date(y, m + k, 0).getDate();
    return new Date(y, m - 1 + k, Math.min(d, last), 12);
  }
  const emiPaid = h => { let k = 0; while (k < h.years && emiDate(h, k) <= noon()) k++; return k; };
  function loan(h) {
    const paid = emiPaid(h), left = h.years - paid, at = left && emiDate(h, paid);
    const pair = (a, x, b, y) => `<p class="pair"><span>${a}<b>${x}</b></span><span>${b}<b>${y}</b></span></p>`;
    return `<div class="card"><p>${esc(h.name)}: loan EMI</p><h2>${esc(money(h.premium))} a month</h2>`
      + `<p>${left ? `next on ${longDay(at)}, ${inDays(daysTo(at))}` : 'All EMIs are paid.'}</p>`
      + `<div class="bar"><i style="width:${(paid / h.years * 100).toFixed(1)}%"></i></div>`
      + pair('Months paid', `${paid} of ${h.years}`, 'Months left', left)
      + pair('Paid so far', esc(money(paid * h.premium)), 'EMIs still to pay', esc(money(left * h.premium)))
      + (left && emiReminder(h) ? `<p>${link(emiReminder(h), 'Add a monthly reminder to your calendar')}</p>` : '')
      + `<button class="link" data-edit="${esc(h.id)}">Edit loan</button></div>`;
  }
  const changed = () => document.dispatchEvent(new Event('savings'));
  function renderLic() { $('liclist').innerHTML = [...policies().map(policy), ...loans().filter(h => h.start).map(loan)].join('') || '<div class="card"><p>Add your LIC policy or a loan to see what is due next.</p></div>'; changed(); }
  // What the Home screen shows: the savings total and the premium that falls due first
  function summary() {
    const l = items();
    const next = [...policies().filter(h => h.start && h.premium && (h.paid || 0) < h.years).map(h => ({ label: 'Next LIC premium', premium: h.premium, at: due(h) })),
      ...loans().filter(h => h.start && emiPaid(h) < h.years).map(h => ({ label: 'Next EMI: ' + h.name, premium: h.premium, at: emiDate(h, emiPaid(h)) }))]
      .map(n => ({ ...n, days: daysTo(n.at) })).sort((a, b) => a.at - b.at)[0];
    const kinds = Object.entries(TYPES).map(([type, name]) => { const g = l.filter(h => h.type === type); return g.length && { type, name, invested: sum(g, h => h.invested), value: sum(g, expected) }; }).filter(Boolean);
    return { count: l.length, total: sum(l, worth), invested: sum(l, h => h.invested), kinds, next, policies: policies().length + loans().length };
  }
  function toast(msg, undo) {
    clearTimeout(timer); const el = $('toast'); el.textContent = msg; el.hidden = false;
    if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => { try { undo(); render(); renderLic(); toast('Undone'); } catch { toast("Couldn't undo"); } }; el.append(b); }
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
      } finally { running = null; if (document.body.dataset.sec !== 'money') { render(); renderLic(); } }
    })();
  }
  function fields() {
    const t = $('sk').value;
    $('sfd').hidden = $('sfd2').hidden = $('sfd3').hidden = $('sfdn').hidden = t !== 'fd'; $('sqw').hidden = t === 'fd' || t === 'other' || t === 'lic' || t === 'emi';
    const lic = t === 'lic';
    $('skw').hidden = $('srw').hidden = $('svw').hidden = lic; $('slic').hidden = $('slic2').hidden = !lic; if (lic) $('sfd').hidden = $('sfd2').hidden = false;
    $('snl').textContent = lic ? 'Policy name' : 'Name (bank or company)'; $('sil').textContent = lic ? 'Paid so far' : 'Amount put in';
    $('sbl').textContent = lic ? 'First premium date' : 'Start date'; $('sal').textContent = lic ? 'Expected at maturity' : 'Maturity amount';
    // A loan needs only its name, monthly amount, first date and number of months
    const emi = t === 'emi';
    $('sia').hidden = emi; $('si').required = !emi; $('slp').parentNode.firstChild.textContent = emi ? 'Monthly EMI' : 'Yearly premium'; $('sly').parentNode.firstChild.textContent = emi ? 'Number of months' : 'Years you pay';
    if (emi) { $('skw').hidden = $('srw').hidden = $('svw').hidden = $('slic2').hidden = true; $('slic').hidden = $('sfd2').hidden = false; $('sfd').hidden = true; $('snl').textContent = 'Loan name'; $('sbl').textContent = 'First EMI date'; }
    $('sal').parentNode.hidden = emi;
    $('sxw').hidden = t !== 'stock';
    $('sql').textContent = t === 'gold' ? 'Grams (optional)' : 'Units or shares (optional)';
  }
  function open(h, kind) {
    if (demo) return toast('Sign in to add your own savings');
    editing = h; const type = h?.type || kind || 'fd'; $('sdt').textContent = (h ? 'Edit ' : 'Add ') + (type === 'lic' ? 'policy' : type === 'emi' ? 'loan' : 'saving');
    $('sk').value = type; $('slp').value = h?.premium || ''; $('sly').value = h?.years || ''; $('sld').value = h?.paid || ''; $('slc').value = h?.cover || ''; $('sn').value = h?.name || ''; $('si').value = h?.invested || ''; $('sv').value = h?.value || '';
    $('sr').value = h?.rate || ''; $('sm').value = h?.maturity || ''; $('sb').value = h?.start || ''; $('sa').value = h?.mat || ''; $('so').value = h?.monthly || ''; $('sq').value = h?.qty || ''; $('sx').value = h?.sym || '';
    $('sdel').hidden = !h; $('se').hidden = true;
    const alert = fdReminder(h); $('srem').hidden = !alert; if (alert) $('srem').href = alert; else $('srem').removeAttribute('href'); fields(); $('sdlg').showModal();
  }
  const fail = m => { $('se').textContent = m; $('se').hidden = false; };
  const num = id => { const v = $(id).value.replace(/[,\s₹]/g, ''); return v === '' ? 0 : /^\d+(\.\d+)?$/.test(v) ? +v : NaN; };
  function section(name) {
    document.body.dataset.sec = name;
    try { sessionStorage.setItem(SECTION, name); } catch {}
    document.querySelectorAll('.sec button').forEach(b => b.setAttribute('aria-pressed', b.dataset.sec === name));
    if (name === 'savings' || name === 'home') { render(); renderLic(); sync(); getPrices(); }
    if (name === 'lic') { renderLic(); sync(); }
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
  document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.dataset.sec !== 'money') { sync(); if (document.body.dataset.sec !== 'lic') getPrices(); renderLic(); } });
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
    if (!h || !(Object.hasOwn(TYPES, h.type) || h.type === 'lic' && h.premium > 0 && h.years > 0 && h.years <= 100 || h.type === 'emi' && h.premium > 0 && h.years > 0 && h.years <= 480) || !/^[\w-]{1,40}$/.test(h.id) || !String(h.name || '').trim() || !n(h.invested)) return null;
    return { id: h.id, type: h.type, name: String(h.name).trim().slice(0, 48), invested: h.invested, value: n(h.value), rate: n(h.rate), qty: n(h.qty), maturity: d(h.maturity), start: d(h.start), mat: n(h.mat), monthly: n(h.monthly), premium: n(h.premium), years: n(h.years), paid: n(h.paid), cover: n(h.cover), sym: SYM.test(h.sym) ? h.sym : '' };
  }
  function offer() {
    let text; try { text = sessionStorage.getItem(PENDING); } catch {}
    if (!text || demo) return;
    section('savings');
    try { offered = JSON.parse(atob(text.replace(/-/g, '+').replace(/_/g, '/'))).map(clean).filter(Boolean); } catch { offered = []; }
    if (!offered.length) { done(); return toast('That link could not be read'); }
    const have = new Set([...items(), ...policies(), ...loans()].map(h => h.id));
    if (offered.every(h => h.type === 'lic' || h.type === 'emi')) section('lic');
    offered = offered.filter(h => !have.has(h.id));
    if (!offered.length) { done(); return toast('These are already added'); }
    $('ilist').innerHTML = offered.map(h => h.type === 'emi' ? `<li><b>${esc(h.name)}</b>, ${esc(money(h.premium))} a month for ${h.years} months</li>` : h.type === 'lic' ? `<li><b>${esc(h.name)}</b>, ${esc(money(h.premium))} a year<br><small>${h.paid} of ${h.years} years paid, ${esc(money(h.invested))} so far.</small></li>` : `<li><b>${esc(h.name)}</b>, ${esc(money(worth(h)))}<br><small>Put in ${esc(money(h.invested))}. ${esc(detail(h))}</small></li>`).join('');
    if (!$('idlg').open) $('idlg').showModal();
  }
  function done() { try { sessionStorage.removeItem(PENDING); } catch {} if ($('idlg').open) $('idlg').close(); }
  $('iyes').onclick = () => {
    try { const undos = offered.map(h => put(h.id, h)); done(); render(); renderLic(); toast('Added', () => undos.forEach(u => u())); }
    catch { done(); toast("Couldn't save in this browser"); }
  };
  $('ino').onclick = done;
  window.addEventListener('hashchange', () => { takeLink(); if (document.body.dataset.view === 'app') offer(); });
  takeLink();

  $('schart').onclick = e => { const m = e.target.dataset?.month; if (m) { chosen = m; lines(items()); } };
  $('licadd').onclick = () => open(null, 'lic');
  $('emiadd').onclick = () => open(null, 'emi');
  $('sgraphs').onclick = () => { graphs = !graphs; lines(items()); };
  $('liclist').onclick = e => {
    const d = e.target.closest('button')?.dataset; if (!d) return;
    const h = [...policies(), ...loans()].find(x => x.id === (d.paid || d.edit)); if (!h) return;
    if (d.edit) return open(h);
    if (demo) return toast('Sign in to add your own policy');
    try { const undo = put(h.id, { ...h, paid: (h.paid || 0) + 1, invested: Math.round((h.invested + h.premium) * 100) / 100 }); renderLic(); toast('Marked as paid', undo); } catch { toast("Couldn't save in this browser"); }
  };
  $('sk').onchange = fields;
  $('sadd').onclick = () => open(null);
  $('sq0').onclick = () => $('sdlg').close();
  $('slist').onclick = e => { const b = e.target.closest('button'); if (b) open(items().find(h => h.id === b.dataset.id)); };
  document.querySelector('.sec').onclick = e => { const b = e.target.closest('button'); if (b) section(b.dataset.sec); };
  $('sf').onsubmit = e => {
    e.preventDefault();
    const type = $('sk').value, lic = type === 'lic', emi = type === 'emi', dated = type === 'fd' || lic, invested = emi ? num('slp') : num('si'), value = lic || emi ? 0 : num('sv'), rate = type === 'fd' ? num('sr') : 0, qty = dated || emi || type === 'other' ? 0 : num('sq'), mat = dated ? num('sa') : 0, premium = lic || emi ? num('slp') : 0, years = lic || emi ? num('sly') : 0, paid = lic ? num('sld') : 0, cover = lic ? num('slc') : 0, monthly = type === 'fd' ? num('so') : 0;
    if (emi && !(premium > 0 && Number.isInteger(years) && years > 0 && years <= 480 && $('sb').value)) return fail('Enter the monthly EMI, the number of months and the first EMI date.');
    if (!(invested > 0)) return fail(lic ? 'Enter what you have paid so far.' : 'Enter the amount you put in.');
    if (lic && !(premium > 0 && years > 0 && years <= 100 && $('sb').value)) return fail('Enter the yearly premium, the years you pay and the first premium date.');
    if ([value, rate, qty, mat, monthly, premium, years, paid, cover].some(Number.isNaN)) return fail('Use numbers only, for example 25000 or 7.1.');
    const h = { id: editing?.id || 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, name: $('sn').value.trim(), invested, value, rate, qty, maturity: dated ? $('sm').value : '', start: dated || emi ? $('sb').value : '', mat, monthly, premium, years, paid, cover, sym: type === 'stock' ? $('sx').value.trim().toUpperCase() : '' };
    if (h.sym && !SYM.test(h.sym)) return fail('Enter the share symbol as your broker shows it, for example INFY.');
    if (!h.name) return fail('Enter a name.');
    try { const undo = put(h.id, h); $('sdlg').close(); render(); renderLic(); toast('Saved', undo); } catch { fail("Couldn't save in this browser."); }
  };
  $('sdel').onclick = () => { try { const undo = put(editing.id, null); $('sdlg').close(); render(); renderLic(); toast('Deleted', undo); } catch { fail("Couldn't delete."); } };

  return { summary, redraw() { render(); renderLic(); }, show(isDemo) {
    // A reload stays where you were; opening the app afresh starts at Home
    demo = isDemo; let last; try { last = sessionStorage.getItem(SECTION); } catch {}
    section(['money', 'savings', 'lic'].includes(last) ? last : 'home'); sync(); offer();
  } };
})();
