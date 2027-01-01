// Google sign-in, read-only Gmail access, and this app's own private folder in Drive. Everything runs in this browser; there is no server.
const Gmail = (() => {
  const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly', API = 'https://gmail.googleapis.com/gmail/v1/users/me/', KEY = 'mt-token';
  const DRIVE = 'https://www.googleapis.com/auth/drive.appdata';
  let tok = null;
  // Kept after the app is closed, until Google's hour is up
  try { tok = JSON.parse(localStorage.getItem(KEY)); } catch {}
  const err = (code, message) => Object.assign(Error(message || code), { code });
  const signedIn = () => !!tok && tok.exp > Date.now() + 60000;
  const signOut = () => { tok = null; try { localStorage.removeItem(KEY); } catch {} };
  function signIn(clientId, hint, pick) {
    return new Promise((ok, no) => {
      const g = window.google?.accounts?.oauth2;
      if (!g) return no(err('library'));
      g.initTokenClient({
        client_id: clientId, scope: SCOPE + ' ' + DRIVE, login_hint: hint, prompt: pick ? 'select_account' : '',
        callback: r => {
          if (r.error) return no(err(r.error));
          if (!g.hasGrantedAllScopes(r, SCOPE)) return no(err('scope'));
          // Without the Drive box ticked, everything else still works and savings stay on this device
          tok = { t: r.access_token, exp: Date.now() + r.expires_in * 1000, drive: g.hasGrantedAllScopes(r, DRIVE) };
          try { localStorage.setItem(KEY, JSON.stringify(tok)); } catch {}
          ok();
        },
        error_callback: e => no(err(e?.type || 'popup'))
      }).requestAccessToken();
    });
  }
  const get = path => request(API + path);
  async function request(url, opts = {}) {
    for (let i = 0; ; i++) {
      if (!signedIn()) throw err('signin');
      let r;
      try { r = await fetch(url, { ...opts, cache: 'no-store', headers: { ...opts.headers, Authorization: 'Bearer ' + tok.t } }); }
      catch { if (i < 2) { await wait(i); continue; } throw err('offline'); }
      if (r.ok) return r.json();
      const why = JSON.stringify(await r.json().catch(() => '')) || '';
      if (r.status === 401) { signOut(); throw err('signin'); }
      if ((r.status === 429 || r.status >= 500 || /rateLimitExceeded|quotaExceeded/i.test(why)) && i < 5) { await wait(i); continue; }
      if (r.status === 403) throw err(/SERVICE_DISABLED|accessNotConfigured|has not been used/i.test(why) ? 'api' : 'scope');
      throw err(r.status === 404 ? 'gone' : 'gmail');
    }
  }
  const canDrive = () => signedIn() && !!tok.drive;
  // Reads and writes one JSON file in the hidden folder that only this app can see
  const FILES = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  async function readFiles(name) {
    const l = await request(FILES + '?spaces=appDataFolder&orderBy=createdTime&fields=files(id)&q=' + encodeURIComponent(`name='${name}'`));
    return Promise.all((l.files || []).map(async f => ({ id: f.id, data: await request(FILES + '/' + encodeURIComponent(f.id) + '?alt=media') })));
  }
  function writeFile(id, name, data) {
    const json = JSON.stringify(data);
    if (id) return request(UP + '/' + encodeURIComponent(id) + '?uploadType=media', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: json });
    const b = 'mt' + Math.random().toString(36).slice(2), part = x => `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${x}\r\n`;
    return request(UP + '?uploadType=multipart', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: part(JSON.stringify({ name, parents: ['appDataFolder'] })) + part(json) + `--${b}--` });
  }
  const wait = i => new Promise(r => setTimeout(r, 700 * 2 ** i + Math.random() * 400));
  const decode = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt()));
  function find(p, type) {
    if (p.mimeType === type && p.body?.data && !p.filename) return decode(p.body.data);
    for (const x of p.parts || []) { const r = find(x, type); if (r) return r; }
    return '';
  }
  function fromHtml(h) {
    const d = new DOMParser().parseFromString(h.replace(/<\/(td|th)>/gi, ' $&').replace(/<br\b|<\/(p|div|tr|li|h\d|table)>/gi, '\n$&'), 'text/html');
    d.querySelectorAll('style,script,title').forEach(e => e.remove());
    return d.body.textContent;
  }
  function message(m) {
    const p = m.payload || {}, plain = find(p, 'text/plain');
    const header = n => p.headers?.find(h => h.name.toLowerCase() === n)?.value || '';
    const me = MONEY_CONFIG.gmail.toLowerCase().replace(/\./g, ''), to = ['to', 'cc', 'bcc', 'delivered-to'].map(header).join(' ').toLowerCase().replace(/\./g, '');
    const sentAway = !!m.labelIds?.includes('SENT') && !m.labelIds.includes('INBOX') && !to.includes(me);
    return { sentAway, id: m.id, at: +m.internalDate, subject: p.headers?.find(h => h.name.toLowerCase() === 'subject')?.value || '', body: plain.trim().length > 40 ? plain : fromHtml(find(p, 'text/html')) || plain || m.snippet || '' };
  }
  return { signedIn, signIn, signOut, get, message, canDrive, readFiles, writeFile };
})();
