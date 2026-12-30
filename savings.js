// Savings: FDs, stocks and other holdings typed in by hand. Kept only in this browser, never in the code.
const Savings = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
  const KEY = 'mt-savings:' + MONEY_CONFIG.gmail.toLowerCase();
  const TYPES = { fd: 'Fixed deposits', stock: 'Stocks', fund: 'Mutual funds', gold: 'Gold', other: 'Other savings' };
  const SAMPLE = [
    { id: 's1', type: 'fd', name: 'Sample bank FD', invested: 100000, value: 0, rate: 7.1, maturity: '2027-08-15' },
    { id: 's2', type: 'stock', name: 'Sample company shares', invested: 25000, value: 28400, qty: 10 },
    { id: 's3', type: 'fund', name: 'Sample index fund', invested: 40000, value: 43150 }
  ];
  let demo = false, editing = null, timer;
  const money = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(n);
  // Stored entries that cannot be read are left untouched, so saving never wipes them
  function load() { const t = localStorage.getItem(KEY); const l = t ? JSON.parse(t) : []; if (!Array.isArray(l)) throw Error('unreadable'); return l; }
  const items = () => { if (demo) return SAMPLE; try { return load(); } catch { return []; } };
  const worth = h => h.value || h.invested;
  const sum = (l, f) => l.reduce((n, h) => n + f(h), 0);
  const day = s => new Date(s + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const gain = (v, i) => v === i ? '' : `<span class="${v > i ? 'up' : 'down'}">${v > i ? 'Up' : 'Down'} ${esc(money(Math.abs(v - i)))}</span>`;
  function detail(h) {
    const d = [];
    if (h.type === 'fd') {
      if (h.rate) d.push(h.rate + '% a year');
      if (h.maturity) { const n = Math.ceil((new Date(h.maturity + 'T23:59') - Date.now()) / 864e5); d.push(n > 0 ? `matures ${day(h.maturity)}` : `matured ${day(h.maturity)}`); }
    }
    if (h.qty) d.push(h.qty + (h.type === 'gold' ? ' grams' : h.qty === 1 ? ' unit' : ' units'));
    return d.join(', ');
  }
  function render() {
    const l = items(), inv = sum(l, h => h.invested), now = sum(l, worth);
    $('stotal').textContent = money(now);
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
  // Changes one entry in the latest stored list; returns a function that puts it back
  function put(id, h) {
    const l = load(), i = l.findIndex(x => x.id === id), before = l[i];
    if (!h) l.splice(i, 1); else if (i < 0) l.push(h); else l[i] = h;
    localStorage.setItem(KEY, JSON.stringify(l));
    return () => put(id, before);
  }
  function fields() {
    const t = $('sk').value;
    $('sfd').hidden = t !== 'fd'; $('sqw').hidden = t === 'fd' || t === 'other';
    $('sql').textContent = t === 'gold' ? 'Grams (optional)' : 'Units or shares (optional)';
  }
  function open(h) {
    if (demo) return toast('Sign in to add your own savings');
    editing = h; $('sdt').textContent = h ? 'Edit saving' : 'Add saving';
    $('sk').value = h?.type || 'fd'; $('sn').value = h?.name || ''; $('si').value = h?.invested || ''; $('sv').value = h?.value || '';
    $('sr').value = h?.rate || ''; $('sm').value = h?.maturity || ''; $('sq').value = h?.qty || '';
    $('sdel').hidden = !h; $('se').hidden = true; fields(); $('sdlg').showModal();
  }
  const fail = m => { $('se').textContent = m; $('se').hidden = false; };
  const num = id => { const v = $(id).value.replace(/[,\s₹]/g, ''); return v === '' ? 0 : /^\d+(\.\d+)?$/.test(v) ? +v : NaN; };
  function section(name) {
    document.body.dataset.sec = name;
    document.querySelectorAll('.sec button').forEach(b => b.setAttribute('aria-pressed', b.dataset.sec === name));
    if (name === 'savings') render();
  }

  $('sk').onchange = fields;
  $('sadd').onclick = () => open(null);
  $('sq0').onclick = () => $('sdlg').close();
  $('slist').onclick = e => { const b = e.target.closest('button'); if (b) open(items().find(h => h.id === b.dataset.id)); };
  document.querySelector('.sec').onclick = e => { const b = e.target.closest('button'); if (b) section(b.dataset.sec); };
  $('sf').onsubmit = e => {
    e.preventDefault();
    const type = $('sk').value, invested = num('si'), value = num('sv'), rate = type === 'fd' ? num('sr') : 0, qty = type === 'fd' || type === 'other' ? 0 : num('sq');
    if (!(invested > 0)) return fail('Enter the amount you put in.');
    if ([value, rate, qty].some(Number.isNaN)) return fail('Use numbers only, for example 25000 or 7.1.');
    const h = { id: editing?.id || 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, name: $('sn').value.trim(), invested, value, rate, qty, maturity: type === 'fd' ? $('sm').value : '' };
    if (!h.name) return fail('Enter a name.');
    try { const undo = put(h.id, h); $('sdlg').close(); render(); toast('Saved', undo); } catch { fail("Couldn't save in this browser."); }
  };
  $('sdel').onclick = () => { try { const undo = put(editing.id, null); $('sdlg').close(); render(); toast('Deleted', undo); } catch { fail("Couldn't delete."); } };

  return { show(isDemo) { demo = isDemo; section('money'); } };
})();
