// Turns one bank or payment email into {dir, amount, cur, payee, ref, date}, or null when it is not a completed transaction.
var MoneyParse = (() => {
  const CUR = { 'rs': 'INR', 'rs.': 'INR', 'inr': 'INR', 'inr.': 'INR', '₹': 'INR', '€': 'EUR', 'eur': 'EUR', '$': 'USD', 'usd': 'USD', '£': 'GBP', 'gbp': 'GBP' };
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const OUT = /\b(debited|spent|withdrawn|deducted|paid|sent|charged|used (?:for|at)|debit(?! (?:card|cards))|purchase of|payment of|transaction of|transferred)\b/gi;
  const IN = /\b(credited|received|deposited|refunded|refund of|cashback of|credit(?! (?:card|cards|limit|score|line)))\b/gi;
  const NOT = /\b(one[- ]time password|otp (?:is|for)|is your otp|declined|unsuccessful|transaction (?:has )?failed|payment (?:has )?failed|could not be (?:processed|completed)|will be (?:auto-?)?(?:debited|deducted|credited|charged)|is due|due date|payment due|minimum amount due|has requested|requested money|collect request|pre-?approved|apply now|e-?statement|account statement)\b/i;

  // 1,23,456.78 and 1.234,56 both occur
  function num(s) {
    s = s.replace(/[.,]+$/, '').replace(/\s/g, '');
    const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
    if (c > d) s = /,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else s = c < 0 && /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s.replace(/,/g, '');
    return +s;
  }
  function amounts(t) {
    const out = [], re = /(₹|€|£|\$|\b(?:rs\.?|inr\.?|eur|usd|gbp))\s*(\.\d+|\d[\d.,]*)|([\d][\d.,]*)[ \t]*(€|\b(?:inr|eur|usd|gbp)\b)(?!\s*\d)/gi;
    for (let m; (m = re.exec(t));) {
      const value = num(m[2] || m[3]);
      if (!(value > 0)) continue;
      const before = t.slice(Math.max(0, m.index - 38), m.index);
      if (/(?:bal(?:ance)?|avl\.?|available|limit|lmt|outstanding|total due|up ?to|above|below|minimum|save|win|flat)[^.;\d]{0,26}$/i.test(before)) continue;
      out.push({ value, cur: CUR[(m[1] || m[4]).toLowerCase()], at: m.index, end: m.index + m[0].length });
    }
    // SBI writes "debited by 50.0" with no currency at all
    for (const m of t.matchAll(/\b(?:debited|credited) (?:by|for|with) (\d[\d,]*(?:\.\d{1,2})?)(?![\w/:]|[-.,]\d| ?(?:[€$£]|eur\b|usd\b|gbp\b|inr\b))/gi)) {
      const value = num(m[1]), at = m.index + m[0].length - m[1].length;
      if (value > 0) out.push({ value, cur: 'INR', at, end: m.index + m[0].length });
    }
    return out;
  }
  function day(t, sent) {
    const ok = (y, m, d) => {
      if (y < 100) y += 2000;
      const x = new Date(y, m - 1, d, 12), gap = (sent - x) / 864e5;
      return x.getMonth() === m - 1 && gap > -1.6 && gap < 1100 ? x : null;
    };
    let m, x;
    if ((m = t.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/)) && (x = ok(+m[1], +m[2], +m[3]))) return x;
    if ((m = t.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d\d|\d\d)\b/)) && (x = ok(+m[3], +m[2], +m[1]))) return x;
    if ((m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?[- ]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-, ]*(20\d\d|\d\d)\b/i)) && (x = ok(+m[3], MON.indexOf(m[2].toLowerCase()) + 1, +m[1]))) return x;
    if ((m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2}),? (20\d\d)\b/i)) && (x = ok(+m[3], MON.indexOf(m[1].toLowerCase()) + 1, +m[2]))) return x;
    return sent;
  }
  function tidy(s) {
    s = s.replace(/[*_]+/g, ' ').replace(/\s+/g, ' ').replace(/^(?:m\/s|mr|mrs|ms|the merchant|merchant)\.? /i, '').replace(/^[\s:.\-–]+|[\s:.,;\-–]+$/g, '');
    if (/^[\w.\-]+@\w+$/.test(s)) s = s.split('@')[0].replace(/[._-]+/g, ' ');
    if (s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s&/-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
    return s.slice(0, 48);
  }
  const bad = s => !s || s.length < 2 || !/[a-z]/i.test(s) || /^(?:your?\b|a\/?c\b|acct\b|account\b|bank\b|the\b|an?\b|us\b|upi\b|vpa\b|card\b|x+\d|rs\b|inr\b|date\b|\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b)/i.test(s);
  function payee(t, dir) {
    const stop = "(?=\\s+(?:on|at|via|using|with|ref|upi|refno|dated|for|of(?=\\s+(?:rs|inr))|has|is|was|from|to|towards|avl|available|if|not|info|credited|your)\\b|[.;,(\\n]|$)";
    const word = "([A-Za-z0-9][\\w&'’*@./ -]{1,46}?)";
    const tries = [
      /\bupi\/(?:p2[am]\/)?\d{6,}\/([^/\n]{2,40})/i,
      /\bvpa\s+\S+@\w+\s+\(?([A-Za-z][A-Za-z0-9&'. ]{1,44}?)\)?(?=\s+on\b|[.,;)\n]|$)/i,
      /\b(?:transaction info|merchant(?: name)?|info|paid to|payee|beneficiary|description|sender|received from)\s*[:\-]\s*([^\n.;]{2,46})/i,
      new RegExp(dir === 'in' ? `\\b(?:from|by)\\s+(?:vpa\\s+)?${word}${stop}` : `\\b(?:at|to|towards)\\s+(?:vpa\\s+)?${word}${stop}`, 'gi'),
      /;\s*([A-Za-z][\w&' ]{1,40}?)\s+credited/i,
      dir === 'in' ? /\b(salary|interest|cashback|refund|dividend)\b/i : /\b(atm|emi|nach|autopay)\b/i
    ];
    for (const r of tries) {
      if (r.global) { for (const m of t.matchAll(r)) if (!bad(m[1].trim())) return tidy(m[1]); }
      else { const m = t.match(r); if (m && !bad(m[1].trim())) return tidy(m[1]); }
    }
    return '';
  }
  function parse(subject, body, sent) {
    const t = ((subject || '') + '\n' + (body || ''))
      .replace(/^\s*(?:from|to|cc|date|sent|subject):.*$/gim, '')
      .replace(/[^.\n]*\b(?:never|do not|don't|please do not) (?:share|disclose)[^.\n]*/gi, ' ')
      .replace(/https?:\/\/\S+/g, ' ').replace(/[\u200b-\u200f\u00ad\u034f]/g, '').replace(/\u00a0/g, ' ')
      .replace(/[*|]+/g, ' ').replace(/[ \t]+/g, ' ').slice(0, 6000);
    let best = null;
    for (const a of amounts(t)) {
      for (const [dir, re] of [['out', OUT], ['in', IN]]) for (const m of t.matchAll(re)) {
        const gap = m.index >= a.end ? m.index - a.end : a.at - (m.index + m[0].length);
        if (gap < 0 || gap > 110) continue;
        if (!best || gap < best.gap) best = { gap, dir, a, at: m.index };
      }
    }
    if (!best) return null;
    // Only the wording around the transaction decides, so footers about OTPs or due dates do not hide it.
    const near = t.slice(Math.max(0, Math.min(best.at, best.a.at) - 90), Math.max(best.at, best.a.end) + 90);
    if (NOT.test(near) || NOT.test(subject || '')) return null;
    const around = t.slice(Math.max(0, Math.min(best.at, best.a.at) - 160), Math.max(best.at, best.a.end) + 420);
    const ref = around.match(/\b(?:ref(?:erence)?|rrn|utr|txn|transaction)\b[^\d\n]{0,34}(\d{9,})/i) || around.match(/\bupi\/(?:p2[am]\/)?(\d{9,})/i);
    return { dir: best.dir, amount: best.a.value, cur: best.a.cur, payee: payee(around, best.dir), ref: ref ? ref[1] : '', date: +day(around, new Date(sent)) };
  }

  const RULES = {
    out: [
      ['milk', /milk|dairy|aavin|amul|nandini|grocer|big ?basket|blinkit|zepto|instamart|dmart|supermarket|reliance fresh|more retail|kirana|albert heijn|jumbo|lidl|aldi/],
      ['food', /swiggy|zomato|restaurant|cafe|coffee|starbucks|domino|pizza|kfc|mcdonald|burger|bakery|hotel|biryani|foods?\b|tea\b|eats/],
      ['transport', /uber|ola\b|rapido|irctc|railway|metro|petrol|fuel|indian ?oil|hpcl|bpcl|shell|fastag|toll|redbus|parking|indigo|air india|\bns\b/],
      ['house', /\brent\b|house|landlord|maintenance|society|electric|tneb|tangedco|bescom|water board|gas\b|indane|furniture|ikea|home loan|emi\b/],
      ['bills', /airtel|jio\b|vodafone|\bvi\b|bsnl|recharge|broadband|act fibernet|dth|insurance|\blic\b|postpaid|bill ?desk|bharat bill/],
      ['health', /pharm|medic|hospital|clinic|apollo|doctor|diagnos|1mg|netmeds|dental/],
      ['leisure', /netflix|spotify|hotstar|prime video|bookmyshow|pvr|inox|cinema|steam|playstation|youtube|gym|cult/],
      ['shopping', /amazon|flipkart|myntra|ajio|meesho|nykaa|croma|decathlon|zara|h&m|store|mart\b|textile|silks|bol\.com/]
    ,
      ['cash', /^atm\b|cash withdraw/]
    ],
    in: [
      ['salary', /salary|payroll|wages|stipend/],
      ['refund', /refund|cash ?back|reversal|reversed/],
      ['interest', /interest|dividend/]
    ]
  };
  function category(dir, payee, text) {
    for (const [c, re] of RULES[dir]) if (re.test((payee || '').toLowerCase())) return c;
    if (dir === 'in') for (const [c, re] of RULES.in) if (re.test((text || '').toLowerCase().slice(0, 700))) return c;
    return dir === 'in' && payee ? 'received' : '';
  }
  return { parse, category };
})();
if (typeof module !== 'undefined') module.exports = MoneyParse;
