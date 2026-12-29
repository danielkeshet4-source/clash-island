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
    rec.cloud = true; // this account is known to live on the server
    if (password !== null) { rec.salt = rnd(); rec.hash = await pwHash(rec.salt, password); }
    U[k] = rec; saveUsers(U);
  }
  const synced = k => JSON.stringify(snapshot(users()[k]));
  const remember = (k, token) => link(k, { token, last: synced(k) });

  // The account has a new name: everything this device keeps for it moves along.
  function moveLocal(from, to, name) {
    const U = users(), rec = U[from]; if (!rec) return;
    if (from !== to) {
      delete U[from];
      const known = links()[from]; link(from, null); if (known) link(to, known);
      const brain = ls.g('ic_brain_v2:' + from); if (brain !== null) { ls.s('ic_brain_v2:' + to, brain); ls.d('ic_brain_v2:' + from); }
      try { const all = JSON.parse(ls.g('ic_friends_v1') || '{}') || {}; if (all[from]) { all[to] = all[from]; delete all[from]; ls.s('ic_friends_v1', JSON.stringify(all)); } } catch (e) { /* nothing remembered */ }
      try { const ss = JSON.parse(ls.g(SSK) || 'null'); if (ss && ss.k === from) ls.s(SSK, JSON.stringify({ ...ss, k: to })); } catch (e) { /* not remembered */ }
      if (acct === from) acct = to;
    }
    U[to] = Object.assign(rec, { name }); saveUsers(U);
  }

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
        // Logged in with a name from before it was changed: carry on with the new one.
        const key = nkey(r.data.name), mine = localOk || (local && local.cloud);
        if (key !== k) { if (mine) moveLocal(k, key, r.data.name); $('an').value = r.data.name; }
        const known = links()[key], unsent = localOk && known && known.last !== synced(key);
        if (!unsent) await store(key, r.data.name, password, r.data.profile);
        $('ago').disabled = false; await localAuth();
        if (acct === key) link(key, { token: r.data.token, last: unsent ? '' : synced(key) });
        return;
      }
      if (existing && !localOk) { setAM(0); return amsg(r.status === 401 ? taken : 'Could not reach the server. Try again in a moment.'); }
      if (r.status === 401 && !localOk) return amsg('Wrong name or password.');
      if (r.status === 401 && local.cloud) return amsg('Wrong password. If it was changed on another device, use the new one.');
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
  // Used by friends and gifts: the sign-in for this account, and a way to save right now.
  const flush = async () => { for (let i = 0; i < 100 && sending; i++) await new Promise(r => setTimeout(r, 100)); await sync(); };
  const token = () => (acct && links()[acct] && links()[acct].token) || null;
  const errorOf = r => (r.data && r.data.error) || 'unavailable';
  // How much the next new name costs: 0 the first time.
  async function renamePrice() {
    if (!token()) return { error: 'signed_out' };
    const r = await api('GET', '/me', null, token());
    return r.status === 200 ? { price: Number(r.data.renamePrice) || 0 } : { error: errorOf(r) };
  }
  async function rename(name, price) {
    const k = acct, to = nkey(name);
    if (!token()) return { error: 'signed_out' };
    if (to !== k && users()[to]) return { error: 'taken' };
    await flush(); // the server checks the Pearls it knows about
    if (sending || acct !== k || !links()[k] || links()[k].last !== synced(k)) return { error: 'unavailable' };
    sending = true; // nothing may be saved while the account changes its name
    try {
      const r = await api('POST', '/account/name', { name, price }, links()[k].token);
      let done = r.status === 200 ? r.data : null;
      if (!done && (r.status === 0 || errorOf(r) === 'same') && users()[k].name !== name) {
        // The answer got lost on the way: ask what the name is now.
        const now = await api('GET', '/me', null, links()[k].token);
        if (now.status === 200 && now.data.name === name) done = { name, spent: price, token: links()[k].token };
      }
      if (!done) return { error: errorOf(r), price: r.data && r.data.price };
      moveLocal(k, to, done.name);
      const U = users(), u = U[to]; u.kbucks = Math.max(0, (Number(u.kbucks) || 0) - done.spent); saveUsers(U);
      link(to, { token: done.token, last: '' });
      if (mode === 'lobby') applyAcct();
      if (window.icSyncPartyAppearance) icSyncPartyAppearance();
      return { ok: true, spent: done.spent };
    } finally { sending = false; sync(); }
  }
  async function changePassword(password, next) {
    const k = acct;
    if (!token()) return { error: 'signed_out' };
    const r = await api('POST', '/account/password', { password, next }, token());
    if (r.status !== 200) return { error: errorOf(r) };
    const U = users(), u = U[k];
    if (u) { u.salt = rnd(); u.hash = await pwHash(u.salt, next); const now = users(); if (now[k]) { now[k].salt = u.salt; now[k].hash = u.hash; saveUsers(now); } }
    return { ok: true };
  }
  window.icCloud = { token, sync, flush, renamePrice, rename, changePassword };
  // The name was changed in another tab of this browser: this tab's copy is gone, so start again from the new one.
  addEventListener('storage', e => { if (e.key === AK && acct && !users()[acct] && mode === 'lobby') location.reload(); });
  setInterval(sync, 2500);
  addEventListener('pagehide', sync);

  // Settings: a link to the privacy page and a button that erases the account.
  (() => {
    const T = {
      en: { privacy: 'Privacy', open: 'Delete my account', note: 'This erases your name, progress, skins and stats. It cannot be undone.', pass: 'Your password', go: 'DELETE FOREVER',
        out: 'Log in first.', lobby: 'Leave the match first.', wrong: 'Wrong password.', fail: 'Could not reach the server. Nothing was deleted.', slow: 'Too many attempts. Wait a minute.' },
      he: { privacy: 'פרטיות', open: 'מחיקת החשבון שלי', note: 'השם, ההתקדמות, הסקינים והנתונים יימחקו. אי אפשר לבטל.', pass: 'הסיסמה שלך', go: 'מחיקה לתמיד',
        out: 'צריך להתחבר קודם.', lobby: 'צריך לצאת מהמשחק קודם.', wrong: 'סיסמה שגויה.', fail: 'אין חיבור לשרת. שום דבר לא נמחק.', slow: 'יותר מדי ניסיונות. חכו דקה.' }
    };
    const box = $('accountPrivacy'), t = () => T[quickLanguage] || T.en;
    box.innerHTML = '<div class="qs-row"><a href="/privacy.html" target="_blank" rel="noopener" style="color:#ffd23f"></a><button type="button" id="delOpen" style="background:none;border:0;color:#ffb3b3;font:inherit;text-decoration:underline;cursor:pointer;padding:8px"></button></div>' +
      '<form id="delForm" hidden style="padding:12px 4px"><p id="delNote" style="margin:0 0 10px;font-size:14px"></p><div style="display:flex;gap:10px;flex-wrap:wrap"><input type="password" id="delPass" autocomplete="current-password" maxlength="64" style="flex:1;min-width:150px;padding:11px;border-radius:8px;border:1px solid #ffffff55;background:#0b1328;color:#fff;font:inherit"><button id="delGo" style="padding:11px 16px;border:0;border-radius:8px;background:#c9303e;color:#fff;font:800 14px Rubik,sans-serif;cursor:pointer"></button></div><p id="delMsg" role="status" style="margin:10px 0 0;color:#ffd23f;font-size:14px"></p></form>';
    const label = () => { const x = t(); box.querySelector('a').textContent = x.privacy; $('delOpen').textContent = x.open; $('delNote').textContent = x.note; $('delPass').placeholder = x.pass; $('delPass').setAttribute('aria-label', x.pass); $('delGo').textContent = x.go; };
    label(); $('quickLanguage').addEventListener('change', label);
    $('delPass').addEventListener('keydown', e => e.stopPropagation());
    $('delOpen').onclick = () => { $('delForm').hidden = !$('delForm').hidden; $('delMsg').textContent = ''; $('delPass').value = ''; if (!$('delForm').hidden) $('delPass').focus(); };
    $('delForm').onsubmit = async e => {
      e.preventDefault();
      const x = t(), say = m => { $('delMsg').textContent = m; };
      if (!acct) return say(x.out);
      if (mode !== 'lobby') return say(x.lobby);
      const k = acct, me = users()[k], password = $('delPass').value;
      $('delGo').disabled = true;
      try {
        if (!me || !password) return say(x.wrong);
        const r = await api('DELETE', '/account', { name: me.name, password });
        if (r.status === 429) return say(x.slow);
        // A name that belongs to someone else online (401) is only removed from this device, and only with its own password.
        const localOk = !!me.salt && await pwHash(me.salt, password) === me.hash;
        if (r.status === 401 && (links()[k] || !localOk)) return say(x.wrong);
        if (r.status === 404 && !localOk) return say(x.wrong);
        if (![200, 401, 404].includes(r.status)) return say(x.fail);
        link(k, null); acct = null;
        const U = users(); delete U[k]; saveUsers(U); ls.d(SSK); ls.d('ic_brain_v2:' + k);
        location.reload();
      } finally { $('delGo').disabled = false; }
    };
  })();

  // Someone who is already signed in on this device: fetch their latest progress.
  (async () => {
    if (!acct) return;
    const k = acct, known = links()[k];
    if (known) {
      const r = await api('GET', '/me', null, known.token);
      if (r.status === 401) link(k, null);
      else if (r.status === 200 && acct === k) {
        const now = nkey(r.data.name); // it may have been changed on another device
        if (now !== k) moveLocal(k, now, r.data.name);
        if (known.last !== synced(now)) { if (now !== k && mode === 'lobby') applyAcct(); return sync(); }
        await store(now, r.data.name, null, r.data.profile); remember(now, known.token); if (mode === 'lobby') applyAcct();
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
