// Keeps the signed-in player's account and progress on the game server.
(() => {
  'use strict';
  const KEY = 'ic_cloud_v1';
  const FIELDS = ['skin', 'color', 'hat', 'back', 'mode', 'games', 'wins', 'elims', 'kbucks', 'xp', 'bpClaimed', 'ownedSkins', 'ownedDances', 'dance', 'v', 'created', 'brain'];
  const links = () => { try { return JSON.parse(ls.g(KEY) || '{}') || {}; } catch (e) { return {}; } };
  const link = (k, value) => { const all = links(); if (value) all[k] = value; else delete all[k]; ls.s(KEY, JSON.stringify(all)); };
  const snapshot = u => { const out = {}; for (const f of FIELDS) if (u && u[f] !== undefined) out[f] = u[f]; return out; };

  async function api(method, path, body, token) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
    try {
      const r = await fetch('/api' + path, { method, signal: stop.signal, keepalive: method === 'PUT',
        headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
        body: body ? JSON.stringify(body) : undefined });
      let data = {}; try { data = await r.json(); } catch (e) { return { status: 0 }; }
      return { status: r.status, data };
    } catch (e) { return { status: 0 }; } finally { clearTimeout(timer); }
  }

  // Writes the server's copy of an account into this device's storage.
  async function store(k, name, password, profile) {
    const U = users(), old = U[k] || {}, rec = Object.assign({}, old, profile, { name });
    if (password !== null) { rec.salt = rnd(); rec.hash = await pwHash(rec.salt, password); }
    U[k] = rec; saveUsers(U);
  }
  const synced = k => JSON.stringify(snapshot(users()[k]));
  const remember = (k, token) => link(k, { token, last: synced(k) });

  const localAuth = submitAuth;
  let working = false;
  submitAuth = async function () {
    if (working || busy) return;
    const name = $('an').value.trim().normalize('NFC'), password = $('ap').value, k = nkey(name);
    const local = users()[k], localOk = !!local && !!password && await pwHash(local.salt, password) === local.hash;
    working = true; $('ago').disabled = true;
    // CREATE PLAYER with a name and password that already exist simply signs that player in.
    let existing = false;
    const taken = 'That name already has an account with a different password. Log in, or press the dice for a new name.';
    try {
      if (am === 0) {
        if (!NAME_RE.test(name) || password.length < 4 || password !== $('ap2').value) return await localAuth();
        if (local) {
          if (!localOk) return amsg(taken);
        } else {
          const r = await api('POST', '/register', { name, password, profile: { skin: 'default', ownedSkins: ['default'], ownedDances: ['groove'], v: 2, created: Date.now() } });
          if (r.status === 429) return amsg('Too many attempts. Wait a minute and try again.');
          if (r.status !== 409) {
            $('ago').disabled = false; await localAuth();
            if (r.status === 201 && acct === k) remember(k, r.data.token);
            return;
          }
        }
        existing = true; setAM(1);
      }
      if (!name || !password) return await localAuth();
      let r = await api('POST', '/login', { name, password });
      // An account that only exists on this device (or that the server lost) is uploaded now.
      if (r.status === 404 && localOk) {
        const me = Object.assign({}, local, { ownedSkins: local.ownedSkins || ['default'], ownedDances: local.ownedDances || ['groove'] });
        keepRabbit(me);
        r = await api('POST', '/register', { name: local.name, password, profile: snapshot(me) });
      }
      if (r.status === 429) return amsg('Too many attempts. Wait a minute and try again.');
      if (r.status === 200 || r.status === 201) {
        const known = links()[k], unsent = localOk && known && known.last !== synced(k);
        if (!unsent) await store(k, r.data.name, password, r.data.profile);
        $('ago').disabled = false; await localAuth();
        if (acct === k) link(k, { token: r.data.token, last: unsent ? '' : synced(k) });
        return;
      }
      if (existing && !localOk) { setAM(0); return amsg(r.status === 401 ? taken : 'Could not reach the server. Try again in a moment.'); }
      if (r.status === 401 && !localOk) return amsg('Wrong name or password.');
      $('ago').disabled = false; await localAuth();
      if (r.status === 401 && acct === k) toast('NAME TAKEN ONLINE - PROGRESS STAYS ON THIS DEVICE');
    } finally { working = false; $('ago').disabled = false; }
  };
  window.clashIslandSubmitAuth = submitAuth;

  let sending = false;
  async function sync() {
    if (sending || !acct) return;
    const k = acct, known = links()[k]; if (!known) return;
    const now = synced(k); if (now === known.last) return;
    sending = true;
    try {
      const r = await api('PUT', '/profile', { profile: JSON.parse(now) }, known.token);
      if (r.status === 200) link(k, { token: known.token, last: now });
      else if (r.status === 401) link(k, null);
    } finally { sending = false; }
  }
  setInterval(sync, 2500);
  addEventListener('pagehide', sync);

  // Someone who is already signed in on this device: fetch their latest progress.
  (async () => {
    if (!acct) return;
    const k = acct, known = links()[k];
    if (known) {
      const r = await api('GET', '/me', null, known.token);
      if (r.status === 401) link(k, null);
      else if (r.status === 200 && acct === k) {
        if (known.last !== synced(k)) return sync();
        await store(k, r.data.name, null, r.data.profile); remember(k, known.token); if (mode === 'lobby') applyAcct();
        return;
      } else return;
    }
    const health = await api('GET', '/storage');
    if (health.status !== 200 || mode !== 'lobby' || acct !== k) return;
    // Old device-only account: ask for the password once so it can be moved to the server.
    setAM(1); $('an').value = users()[k].name; $('ap').value = ''; $('auth').style.display = '';
    amsg('Log in once with your password to save your account online.');
  })();
})();
