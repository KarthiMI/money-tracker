// Google sign-in and read-only Gmail access. Everything runs in this browser; there is no server.
const Gmail = (() => {
  const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly', API = 'https://gmail.googleapis.com/gmail/v1/users/me/', KEY = 'mt-token';
  let tok = null;
  try { tok = JSON.parse(sessionStorage.getItem(KEY)); } catch {}
  const err = (code, message) => Object.assign(Error(message || code), { code });
  const signedIn = () => !!tok && tok.exp > Date.now() + 60000;
  const signOut = () => { tok = null; try { sessionStorage.removeItem(KEY); } catch {} };
  function signIn(clientId, hint, pick) {
    return new Promise((ok, no) => {
      const g = window.google?.accounts?.oauth2;
      if (!g) return no(err('library'));
      g.initTokenClient({
        client_id: clientId, scope: SCOPE, login_hint: hint, prompt: pick ? 'select_account' : '',
        callback: r => {
          if (r.error) return no(err(r.error));
          if (!g.hasGrantedAllScopes(r, SCOPE)) return no(err('scope'));
          tok = { t: r.access_token, exp: Date.now() + r.expires_in * 1000 };
          try { sessionStorage.setItem(KEY, JSON.stringify(tok)); } catch {}
          ok();
        },
        error_callback: e => no(err(e?.type || 'popup'))
      }).requestAccessToken();
    });
  }
  async function get(path) {
    for (let i = 0; ; i++) {
      if (!signedIn()) throw err('signin');
      let r;
      try { r = await fetch(API + path, { cache: 'no-store', headers: { Authorization: 'Bearer ' + tok.t } }); }
      catch { if (i < 2) { await wait(i); continue; } throw err('offline'); }
      if (r.ok) return r.json();
      const why = JSON.stringify(await r.json().catch(() => '')) || '';
      if (r.status === 401) { signOut(); throw err('signin'); }
      if ((r.status === 429 || r.status >= 500 || /rateLimitExceeded|quotaExceeded/i.test(why)) && i < 5) { await wait(i); continue; }
      if (r.status === 403) throw err(/SERVICE_DISABLED|accessNotConfigured|has not been used/i.test(why) ? 'api' : 'scope');
      throw err(r.status === 404 ? 'gone' : 'gmail');
    }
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
    return { id: m.id, at: +m.internalDate, subject: p.headers?.find(h => h.name.toLowerCase() === 'subject')?.value || '', body: plain.trim().length > 40 ? plain : fromHtml(find(p, 'text/html')) || plain || m.snippet || '' };
  }
  return { signedIn, signIn, signOut, get, message };
})();
