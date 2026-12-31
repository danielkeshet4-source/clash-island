// Friends and gifts: the lobby screen, invitations and the gifts that arrive.
(() => {
  'use strict';
  const he = () => quickLanguage === 'he';
  const T = (h, e) => (he() ? h : e);
  const STORE = 'ic_friends_v1';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const button = (box, label, fn, cls) => { const b = el('button', cls, label); b.type = 'button'; if (fn) b.onclick = fn; box.append(b); return b; };
  const me = () => (acct && users()[acct]) || null;
  const token = () => (window.icCloud ? icCloud.token() : null);

  const css = el('style'); css.textContent = `
#frBadge{display:inline-block;min-width:18px;margin-inline-start:6px;padding:0 5px;border-radius:9px;background:#ff4d6d;color:#fff;font:800 11px/18px Rubik,sans-serif}#frBadge:empty{display:none}
#frWrap{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;padding:12px;background:#050a1ccc;backdrop-filter:blur(6px)}#frWrap[hidden]{display:none}
#frCard{width:min(560px,100%);height:min(680px,100%);display:flex;flex-direction:column;overflow:hidden;border-radius:20px;border:1px solid #8f7bff55;background:linear-gradient(165deg,#17214a,#0b1128);color:#eef4ff;font:500 14px Rubik,sans-serif;box-shadow:0 30px 80px #000b;animation:frIn .2s ease-out}
@keyframes frIn{from{opacity:0;transform:translateY(24px) scale(.97)}}
#frCard header{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;background:linear-gradient(100deg,#6d35d9,#1f8f8a)}#frCard h2{margin:0;font:26px 'Lilita One',Rubik,sans-serif}#frCard header small{display:block;opacity:.9}
.fr button{font:700 13px Rubik,sans-serif;min-height:38px;padding:0 13px;border-radius:10px;border:1px solid #ffffff22;background:#ffffff14;color:#eef4ff;cursor:pointer;transition:background .12s,transform .06s}.fr button:hover{background:#ffffff2b}.fr button:active{transform:scale(.96)}.fr button:disabled{opacity:.4;cursor:default}
.fr button.go{background:#ffd23f;border-color:#ffd23f;color:#1a1438}.fr button.ok{background:#2fae6f;border-color:#2fae6f;color:#fff}.fr button.bad,.fr button.sure{background:#b8323a66;border-color:#ff6b7577}.fr button.sure{background:#d23b45}
#frCard nav{display:flex;gap:4px;padding:10px 12px 0}#frCard nav button{flex:1;border-radius:10px 10px 0 0;border:0;border-bottom:3px solid transparent}#frCard nav button.on{background:#ffffff22;border-bottom-color:#ffd23f}
#frBody{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:12px 14px 18px;border-top:1px solid #ffffff1f}
.frRow{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px;margin-bottom:8px;border-radius:14px;background:#ffffff0d}
.frFace{position:relative;flex:none;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font:22px 'Lilita One',Rubik,sans-serif;color:#fff}
.frFace i{position:absolute;bottom:0;right:0;width:12px;height:12px;border-radius:50%;border:2px solid #111a3c;background:#6b7390}.frFace i.online{background:#38d67a}.frFace i.party{background:#4aa8ff}.frFace i.match{background:#ffb020}
.frWho{flex:1;min-width:120px}.frWho b{display:block;font-size:16px;overflow-wrap:anywhere}.frWho small{color:#9fb4e8}
.frActs{display:flex;gap:6px;flex-wrap:wrap}
#frCard form{display:flex;gap:8px;margin-bottom:10px}#frCard input{flex:1;min-width:0;min-height:42px;padding:0 12px;border-radius:10px;border:1px solid #ffffff33;background:#0007;color:#fff;font:500 16px Rubik,sans-serif}
#frMsg{margin:0;padding:0 16px;color:#ffd23f;font-weight:700}#frMsg:not(:empty){padding:8px 16px;background:#ffffff10}
.frEmpty{text-align:center;color:#9fb4e8;margin:34px 10px;line-height:1.6}
#frCard h3{margin:14px 0 8px;font-size:12px;letter-spacing:1px;color:#9fb4e8}
.frGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.frGrid button{min-height:64px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}.frGrid small{font-weight:500;color:#ffd23f}.frGrid button.go small{color:#1a1438}
#frPops{position:fixed;top:74px;left:50%;transform:translateX(-50%);z-index:2147482500;display:flex;flex-direction:column;gap:8px;width:min(360px,calc(100vw - 20px));pointer-events:none}
.frPop{pointer-events:auto;padding:14px 16px;border-radius:16px;background:linear-gradient(150deg,#2a1d63,#122a52);border:2px solid #ffd23f;color:#fff;font:600 14px Rubik,sans-serif;box-shadow:0 14px 40px #000a;animation:frIn .25s ease-out;text-align:center}
.frPop b{display:block;font:22px 'Lilita One',Rubik,sans-serif;margin-bottom:8px}.frPop .frActs{justify-content:center;margin-top:8px}
#frMet{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:8px 0;max-width:min(520px,92vw)}
#frHand{position:fixed;z-index:26;right:14px;top:calc(45% + 60px);border:0;border-radius:50%;width:52px;height:52px;background:rgba(8,14,34,.8);color:#ffd23f;font:800 11px Rubik,sans-serif}#frHand[hidden]{display:none}@media (pointer:coarse) and (max-height:560px){#frHand{top:8px;right:auto;left:190px;width:auto;height:36px;border-radius:9px;padding:0 12px}}@media(prefers-reduced-motion:reduce){#frCard,.frPop{animation:none}}
@media(max-width:560px){#frCard{height:100%}.frActs{width:100%}.frActs button{flex:1}}`;
  document.head.append(css);

  // ---- the lobby button, the window and the pop-ups ----
  const open = el('button', 'tab', ''); open.type = 'button'; open.id = 'frOpen';
  const openLabel = el('span'), badge = el('span'); badge.id = 'frBadge'; open.append(openLabel, badge);
  $('homeSettings').before(open);
  const wrap = el('div', 'fr'); wrap.id = 'frWrap'; wrap.hidden = true;
  const card = el('div'); card.id = 'frCard'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); wrap.append(card); document.body.append(wrap);
  const pops = el('div', 'fr'); pops.id = 'frPops'; pops.setAttribute('aria-live', 'polite'); document.body.append(pops);
  for (const n of [wrap, pops]) for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'keydown', 'keyup', 'wheel']) n.addEventListener(type, e => e.stopPropagation());

  let data = null, tab = 'friends', giftFor = null, body = null, message = null, drawn = '';
  const ERRORS = {
    signed_out: ['צריך להתנתק ולהתחבר פעם אחת', 'Log out and log in once'], unknown: ['אין שחקן בשם הזה', 'No player has that name'], already: ['אתם כבר חברים', 'You are already friends'],
    full: ['רשימת החברים מלאה', 'The friend list is full'], busy: ['יש יותר מדי בקשות ממתינות', 'Too many requests are waiting'], invalid: ['השם לא תקין', 'That name is not valid'],
    pearls: ['אין לך מספיק פנינים', 'Not enough Pearls'], has_it: ['כבר יש לו את זה', 'They already have it'], inbox_full: ['תיבת המתנות שלו מלאה', 'Their gift box is full'],
    not_friends: ['אפשר רק לחברים, או למי שמשחק איתך עכשיו', 'Only for friends, or for someone playing with you now'], offline: ['החבר לא מחובר', 'That friend is offline'], slow_down: ['לאט יותר, נסה שוב בעוד רגע', 'Slow down and try again'],
    unavailable: ['אין חיבור לשרת', 'Cannot reach the server']
  };
  const why = code => T(...(ERRORS[code] || ERRORS.unavailable));
  const say = text => { if (message) message.textContent = text || ''; };

  async function api(path, payload) {
    const t = token(); if (!t) return { error: 'signed_out' };
    try {
      const r = await fetch('/api/social' + path, { method: payload ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: payload ? JSON.stringify(payload) : undefined });
      const out = await r.json();
      return r.ok ? out : { error: out.error || 'unavailable' };
    } catch (e) { return { error: 'unavailable' }; }
  }

  // ---- the friend list this browser remembers, in case the server loses it ----
  const memory = () => { try { return JSON.parse(ls.g(STORE) || '{}') || {}; } catch (e) { return {}; } };
  const remember = names => { const all = memory(); all[acct] = names; ls.s(STORE, JSON.stringify(all)); };
  let restored = '';

  let loading = false;
  async function refresh() {
    if (loading || !acct || !token()) { if (!acct) { data = null; badge.textContent = ''; } return; }
    loading = true;
    try {
      const k = acct, out = await api('');
      if (out.error || acct !== k) return;
      data = out;
      const names = out.friends.map(f => f.name), known = memory()[k] || [];
      const missing = known.filter(n => !names.some(m => m.toLowerCase() === n.toLowerCase()));
      remember([...names, ...missing].slice(0, 60));
      if (missing.length && restored !== k) { restored = k; await api('/restore', { friends: missing }); }
      const waiting = data.incoming.length + data.gifts.length;
      badge.textContent = waiting ? String(waiting) : '';
      offerGifts();
      if (!wrap.hidden) draw();
    } finally { loading = false; }
  }

  async function act(path, payload, done) {
    const out = await api(path, payload);
    if (out.error) say(why(out.error)); else if (done) done(out);
    drawn = ''; await refresh(); if (out.error) say(why(out.error));
    return out;
  }

  // ---- gifts ----
  const itemName = g => g.kind === 'pearls' ? g.amount + ' ' + T('פנינים', 'Pearls') : g.kind === 'skin' ? (SHOP_SKINS.find(s => s.id === g.item) || { name: g.item }).name : (CF.DANCES.find(d => d.id === g.item) || { name: g.item }).name;
  function popup(title, text, actions, seconds) {
    const p = el('div', 'frPop'); p.dir = he() ? 'rtl' : 'ltr'; p.append(el('b', '', title), el('div', '', text));
    const row = el('div', 'frActs'); p.append(row);
    for (const [label, fn, cls] of actions) button(row, label, () => { p.remove(); if (fn) fn(); }, cls);
    pops.append(p);
    if (seconds) setTimeout(() => p.remove(), seconds * 1000);
    return p;
  }
  function apply(gift) {
    const U = users(), u = U[acct]; if (!u) return;
    if (gift.kind === 'pearls') u.kbucks = (Number(u.kbucks) || 0) + gift.amount;
    else if (gift.kind === 'skin') { u.ownedSkins = [...new Set([...(u.ownedSkins || ['default']), gift.item])]; if (gift.item === 'chicken') u.ownedDances = [...new Set([...(u.ownedDances || ['groove']), 'chicken'])]; }
    else u.ownedDances = [...new Set([...(u.ownedDances || ['groove']), gift.item])];
    saveUsers(U); if (mode === 'lobby') applyAcct(); if (window.icCloud) icCloud.sync();
  }
  const offered = new Set();
  async function claim(gift) {
    if (window.icCloud) await icCloud.flush();
    const out = await api('/claim', { id: gift.id });
    if (out.error) return popup(T('לא הצליח', 'That did not work'), why(out.error), [[T('סגור', 'Close')]], 5);
    apply(out.gift);
    popup(T('קיבלת!', 'It is yours!'), itemName(out.gift), [[T('מגניב', 'Nice'), null, 'go']], 8);
    drawn = ''; refresh();
  }
  // In the middle of a match nobody has a free hand, so a gift opens by itself.
  let opening = false;
  async function openInMatch() {
    if (opening) return; opening = true;
    try {
      if (window.icCloud) await icCloud.flush();
      for (const g of [...data.gifts]) {
        if (offered.has(g.id)) continue; offered.add(g.id);
        const out = await api('/claim', { id: g.id }); if (out.error) { offered.delete(g.id); break; }
        apply(out.gift); if (window.icFeel && icFeel.gift) icFeel.gift();
        popup(T('קיבלת מתנה מ-', 'A gift from ') + g.from, itemName(out.gift), [], 6);
      }
    } finally { opening = false; } refresh();
  }
  function offerGifts() {
    if (!data) return; if (mode === 'play') { if (data.gifts.some(g => !offered.has(g.id))) openInMatch(); return; } if (mode !== 'lobby') return;
    for (const g of data.gifts) if (!offered.has(g.id)) {
      offered.add(g.id);
      popup(T('מתנה מ-', 'A gift from ') + g.from, itemName(g), [[T('פתח', 'Open'), () => claim(g), 'go'], [T('אחר כך', 'Later')]]);
    }
  }
  async function send(friend, gift) {
    // The server checks the balance it has, so bring it up to date first.
    if (window.icCloud) await icCloud.flush();
    await act('/gift', { to: friend.name, ...gift }, out => {
      const U = users(), u = U[acct];
      if (u) { u.kbucks = Math.max(0, (Number(u.kbucks) || 0) - out.spent); saveUsers(U); if (mode === 'lobby') applyAcct(); if (window.icCloud) icCloud.sync(); }
      giftFor = null; say(T('המתנה נשלחה אל ', 'Gift sent to ') + friend.name);
    });
  }

  // ---- invitations ----
  async function waitFor(test, ms) { const end = Date.now() + ms; while (Date.now() < end) { if (test()) return true; await new Promise(r => setTimeout(r, 120)); } return false; }
  const partyCode = () => { const t = $('partyCodeText').textContent.trim(); return !$('partyCodeBox').hidden && /^[A-Z0-9]{6}$/.test(t) ? t : ''; };
  async function invite(friend, b) {
    const sock = window.icConnect && icConnect(); if (!sock) return say(why('unavailable'));
    b.disabled = true;
    if (!partyCode()) { $('partyCreate').click(); if (!await waitFor(partyCode, 5000)) { b.disabled = false; return say(why('unavailable')); } }
    sock.emit('social:invite', { name: friend.name }, r => { b.disabled = false; say(r && r.ok ? T('ההזמנה נשלחה אל ', 'Invitation sent to ') + friend.name : why(r && r.error)); });
  }
  async function join(code) {
    if (mode !== 'lobby') return popup(T('אתה באמצע משחק', 'You are in a match'), T('צא מהמשחק ואז תצטרף', 'Leave it first, then join'), [[T('הצטרף עכשיו', 'Join now'), () => { $('quickExit').onclick(); setTimeout(() => join(code), 700); }, 'ok'], [T('לא', 'No')]], 20);
    show(false);
    if (partyCode() === code) return;
    if (partyCode()) { $('partyLeave').click(); await waitFor(() => !partyCode(), 3000); }
    $('partyJoinCode').value = code; $('partyJoin').disabled = false; $('partyJoin').click();
    $('partyPanel').classList.add('show');
  }

  // ---- drawing the window ----
  const colour = name => `hsl(${[...name].reduce((a, c) => (a * 31 + c.codePointAt(0)) % 360, 7)} 60% 45%)`;
  function row(box, name, note, status) {
    const r = el('div', 'frRow'), face = el('div', 'frFace', [...name][0].toUpperCase()), who = el('div', 'frWho'), acts = el('div', 'frActs');
    face.style.background = colour(name); if (status) face.append(el('i', status));
    who.append(BADGE.putName(el('b', '', name), name)); if (note) who.append(el('small', '', note)); r.append(face, who, acts); box.append(r);
    return acts;
  }
  const STATUS = { online: ['מחובר', 'Online'], party: ['בקבוצה', 'In a group'], match: ['באמצע משחק', 'In a match'], offline: ['לא מחובר', 'Offline'] };
  function careful(box, label, fn) {
    let timer = 0;
    const b = button(box, label, () => {
      if (timer) { clearTimeout(timer); return fn(); }
      b.textContent = T('בטוח?', 'Sure?'); b.classList.add('sure');
      timer = setTimeout(() => { timer = 0; b.textContent = label; b.classList.remove('sure'); }, 2500);
    }, 'bad');
  }
  // The people who are in this match with you right now: teammates, and your group in solo.
  function nearby() {
    if (mode !== 'play' || !window.icNetOthers || !window.icNetId) return [];
    const groups = window.icNetGroups, group = groups && groups.get(icNetId()), mine = Number(window.icNetTeam), list = [];
    for (const [id, p] of icNetOthers) if (p.team === mine || group && groups.get(id) === group) { const name = (window.icFeel && icFeel.nameOf(id)) || p.mesh.userData.nameText; if (name) list.push(name); }
    return list;
  }
  const personOf = name => data.friends.find(f => f.name.toLowerCase() === name.toLowerCase()) || (nearby().some(n => n.toLowerCase() === name.toLowerCase()) ? { name, ownedSkins: [], ownedDances: [] } : null);
  function nearbyList() {
    const list = nearby(); if (mode !== 'play') return;
    body.append(el('h3', '', T('משחקים איתך עכשיו', 'PLAYING WITH YOU NOW')));
    if (!list.length) body.append(el('p', 'frEmpty', T('אין איתך חברים במשחק הזה.', 'No friends are with you in this match.')));
    for (const name of list) {
      const acts = row(body, name, '', 'match'); button(acts, T('מתנה', 'Gift'), () => { giftFor = name; drawn = ''; say(''); draw(); }, 'go');
      if (!data.friends.some(f => f.name.toLowerCase() === name.toLowerCase())) button(acts, T('הוסף חבר', 'Add friend'), () => request(name), 'ok');
    }
    if (data.friends.length) body.append(el('h3', '', T('כל החברים', 'ALL FRIENDS')));
  }
  function friendsTab() {
    nearbyList(); if (mode === 'play' && !data.friends.length) return;
    if (!data.friends.length) return body.append(el('p', 'frEmpty', T('עוד אין לך חברים. לחץ על "הוסף" וכתוב את השם של חבר.', 'No friends yet. Press "Add" and type a friend’s name.')));
    const order = { online: 0, party: 1, match: 2, offline: 3 };
    for (const f of [...data.friends].sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name))) {
      const acts = row(body, f.name, T(...STATUS[f.status]) + ' · ' + f.wins + T(' ניצחונות', ' wins'), f.status);
      const inv = button(acts, T('הזמן', 'Invite'), () => invite(f, inv), 'ok'); inv.disabled = f.status === 'offline' || f.status === 'match';
      button(acts, T('מתנה', 'Gift'), () => { giftFor = f.name; drawn = ''; say(''); draw(); }, 'go');
      careful(acts, T('הסר', 'Remove'), () => { remember((memory()[acct] || []).filter(n => n !== f.name)); act('/remove', { name: f.name }); });
    }
  }
  function giftView(friend) {
    const top = el('div', 'frRow'); button(top, T('חזרה', 'Back'), () => { giftFor = null; drawn = ''; say(''); draw(); });
    const who = el('div', 'frWho'); who.append(el('b', '', T('מתנה אל ', 'Gift for ') + friend.name), el('small', '', T('יש לך ', 'You have ') + data.kbucks + T(' פנינים', ' Pearls'))); top.append(who); body.append(top);
    const section = (title, list) => {
      body.append(el('h3', '', title)); const g = el('div', 'frGrid'); body.append(g);
      for (const [name, price, gift, has] of list) {
        let timer = 0;
        const b = button(g, '', () => {
          if (timer) { clearTimeout(timer); timer = 0; b.disabled = true; return send(friend, gift); }
          b.classList.add('go'); label.textContent = T('לחץ שוב לשליחה', 'Press again to send');
          timer = setTimeout(() => { timer = 0; b.classList.remove('go'); label.textContent = name; }, 2500);
        });
        const label = el('span', '', name); b.append(label, el('small', '', has ? T('כבר יש לו', 'Already owned') : price + T(' פנינים', ' Pearls')));
        b.disabled = has || data.kbucks < price;
      }
    };
    section(T('פנינים', 'PEARLS'), [50, 100, 250, 500, 1000].map(n => [String(n), n, { kind: 'pearls', amount: n }, false]));
    section(T('סקינים', 'SKINS'), SHOP_SKINS.map(s => [s.name, s.price, { kind: 'skin', item: s.id }, friend.ownedSkins.includes(s.id)]));
    section(T('ריקודים', 'DANCES'), SHOP_DANCES.map(d => [d.name, d.price, { kind: 'dance', item: d.id }, friend.ownedDances.includes(d.id)]));
  }
  function requestsTab() {
    if (!data.incoming.length && !data.outgoing.length) return body.append(el('p', 'frEmpty', T('אין בקשות כרגע.', 'No requests right now.')));
    if (data.incoming.length) body.append(el('h3', '', T('רוצים להיות חברים שלך', 'WANT TO BE YOUR FRIEND')));
    for (const name of data.incoming) { const a = row(body, name); button(a, T('אשר', 'Accept'), () => act('/accept', { name }), 'ok'); button(a, T('דחה', 'Decline'), () => act('/remove', { name }), 'bad'); }
    if (data.outgoing.length) body.append(el('h3', '', T('בקשות ששלחת', 'REQUESTS YOU SENT')));
    for (const name of data.outgoing) { const a = row(body, name, T('מחכה לתשובה', 'Waiting')); button(a, T('בטל', 'Cancel'), () => act('/remove', { name }), 'bad'); }
  }
  function giftsTab() {
    if (!data.gifts.length) return body.append(el('p', 'frEmpty', T('אין מתנות שמחכות לך. לשליחת מתנה לחץ "מתנה" ליד חבר.', 'No gifts waiting. To send one, press "Gift" next to a friend.')));
    for (const g of data.gifts) button(row(body, g.from, itemName(g)), T('פתח', 'Open'), () => claim(g), 'go');
  }
  function addTab() {
    const form = el('form'), input = el('input'); input.maxLength = 16; input.placeholder = T('שם השחקן', 'Player name'); input.setAttribute('aria-label', input.placeholder); input.autocomplete = 'off';
    form.append(input); button(form, T('שלח בקשה', 'Send request'), null, 'go').type = 'submit';
    form.onsubmit = e => { e.preventDefault(); const name = input.value.trim(); if (name) request(name); };
    body.append(form, el('p', 'frEmpty', T('השם שלך הוא ' + (me() || {}).name + '. תן אותו לחברים כדי שיוסיפו אותך.', 'Your name is ' + (me() || {}).name + '. Give it to friends so they can add you.')));
    setTimeout(() => input.focus(), 30);
  }
  const request = name => act('/request', { name }, out => say(out.accepted ? T('אתם חברים עכשיו', 'You are friends now') : T('הבקשה נשלחה', 'Request sent')));

  function draw() {
    const key = JSON.stringify([tab, giftFor, quickLanguage, data, !!token(), nearby()]);
    if (key === drawn) return;
    drawn = key;
    const keep = message ? message.textContent : '', scroll = body ? body.scrollTop : 0;
    card.textContent = ''; card.dir = he() ? 'rtl' : 'ltr';
    const head = el('header'), title = el('div');
    title.append(el('h2', '', T('חברים', 'FRIENDS')), el('small', '', data ? T(`${data.friends.filter(f => f.status !== 'offline').length} מחוברים מתוך ${data.friends.length}`, `${data.friends.filter(f => f.status !== 'offline').length} of ${data.friends.length} online`) : ''));
    head.append(title); button(head, T('סגור', 'Close'), () => show(false));
    message = el('p'); message.id = 'frMsg'; message.setAttribute('role', 'status'); message.textContent = keep;
    body = el('div'); body.id = 'frBody';
    if (!token() || !data) {
      body.append(el('p', 'frEmpty', !acct || !token() ? T('כדי להוסיף חברים צריך להיות מחובר לחשבון אונליין. התנתק והתחבר פעם אחת.', 'To add friends you need an online account. Log out and log in once.') : T('טוען...', 'Loading...')));
      card.append(head, message, body); return;
    }
    const nav = el('nav');
    for (const [id, h, e, n] of [['friends', 'חברים', 'Friends', 0], ['requests', 'בקשות', 'Requests', data.incoming.length], ['gifts', 'מתנות', 'Gifts', data.gifts.length], ['add', 'הוסף', 'Add', 0]])
      button(nav, T(h, e) + (n ? ` (${n})` : ''), () => { tab = id; giftFor = null; drawn = ''; say(''); draw(); }, tab === id ? 'on' : '');
    card.append(head, nav, message, body);
    const friend = giftFor && personOf(giftFor);
    if (friend) giftView(friend); else ({ friends: friendsTab, requests: requestsTab, gifts: giftsTab, add: addTab })[tab]();
    body.scrollTop = scroll;
  }
  function show(on) {
    // During a match the mouse is needed for the window, and the character must stand still.
    if (mode === 'play' && on === wrap.hidden) {
      if (on) { window.icChatOpen = true; K = {}; jp = {}; down = false; if (document.pointerLockElement) document.exitPointerLock(); }
      else { setTimeout(() => { window.icChatOpen = false; }, 200); if (!TOUCH) requestGamePointerLock(); }
    } else if (!on && !wrap.hidden) window.icChatOpen = false;
    wrap.hidden = !on; if (on) { card.tabIndex = -1; card.focus(); }
    if (on) { drawn = ''; if (message) message.textContent = ''; draw(); refresh(); }
  }
  open.onclick = () => show(true);
  // The gift key opens the window straight at the person who is with you.
  function giftKey() {
    if (mode !== 'play' || ph === 'bus' && !window.icNetActive || window.icChatOpen || inventoryOpen) return;
    const list = nearby(); tab = 'friends'; giftFor = list.length === 1 ? list[0] : null; show(true);
  }
  addEventListener('keydown', e => { if (e.code === 'KeyJ' && !e.repeat && !(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) giftKey(); });
  const hand = el('button', '', T('מתנה', 'GIFT')); hand.id = 'frHand'; hand.type = 'button'; hand.hidden = true; document.body.append(hand);
  hand.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); giftKey(); });
  wrap.addEventListener('click', e => { if (e.target === wrap) show(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !wrap.hidden) { e.stopImmediatePropagation(); show(false); } }, true);

  // ---- add the people you just played with ----
  const met = new Set();
  function offerMet() {
    let box = $('frMet');
    if (!box) { box = el('div', 'fr'); box.id = 'frMet'; $('again').before(box); box.addEventListener('pointerdown', e => e.stopPropagation()); }
    box.textContent = ''; box.dir = he() ? 'rtl' : 'ltr';
    const mine = ((me() || {}).name || '').toLowerCase(), friends = new Set((data ? data.friends.map(f => f.name) : []).concat(data ? data.outgoing : []).map(n => n.toLowerCase()));
    for (const name of [...met].filter(n => n.toLowerCase() !== mine && !friends.has(n.toLowerCase())).slice(0, 4)) {
      const b = button(box, T('הוסף חבר: ', 'Add friend: ') + name, async () => { b.disabled = true; const out = await api('/request', { name }); b.textContent = out.error ? why(out.error) : T('נשלחה בקשה ל-', 'Request sent to ') + name; refresh(); });
    }
  }

  // ---- connection ----
  function attach(sock) {
    const hello = () => { const t = token(); if (t) sock.emit('social:hello', { token: t }); };
    sock.on('connect', hello);
    sock.on('social:changed', () => refresh());
    sock.on('social:request', d => { popup(T('בקשת חברות', 'Friend request'), d.from, [[T('אשר', 'Accept'), () => act('/accept', { name: d.from }), 'ok'], [T('אחר כך', 'Later')]], 15); refresh(); });
    sock.on('social:accepted', d => { popup(T('חבר חדש!', 'New friend!'), d.from, [[T('מעולה', 'Great'), null, 'go']], 6); refresh(); });
    sock.on('social:gift', () => refresh());
    sock.on('social:invited', d => popup(d.from + T(' מזמין אותך', ' invites you'), T('להצטרף לקבוצה?', 'Join their group?'), [[T('הצטרף', 'Join'), () => join(d.code), 'ok'], [T('לא עכשיו', 'Not now')]], 25));
    sock.on('playerState', d => { if (d && d.name && d.id !== sock.id) met.add(d.name); });
    sock.on('matchStarted', () => met.clear());
    let told = false; const hint = el('p'); hint.hidden = true; hint.style.cssText = 'position:fixed;left:50%;top:150px;transform:translateX(-50%);z-index:26;margin:0;padding:7px 14px;border-radius:9px;background:rgba(0,0,0,.8);color:#ffd23f;font:800 14px Rubik,sans-serif;pointer-events:none'; document.body.append(hint);
    let last = '', wasOver = false, ticks = 0;
    setInterval(() => {
      const who = (acct || '') + ':' + (token() || '');
      if (who !== last) { last = who; data = null; drawn = ''; offered.clear(); pops.textContent = ''; hello(); refresh(); }
      openLabel.textContent = T('חברים', 'FRIENDS');
      if (mode === 'over' && !wasOver) offerMet();
      wasOver = mode === 'over';
      // Pushed updates do most of the work; this catches anything missed.
      if (++ticks % (wrap.hidden ? 20 : 4) === 0 && (mode !== 'play' || !wrap.hidden)) refresh();
      offerGifts(); hand.hidden = !(TOUCH && mode === 'play' && nearby().length); if (mode !== 'play' && !hint.hidden) hint.hidden = true;
      // The key is shown at the start of a match with friends.
      if (mode === 'play' && !told && nearby().length) { told = true; if (!TOUCH) { hint.textContent = T('J: מתנה לחבר', 'J: GIFT TO A FRIEND'); hint.hidden = false; setTimeout(() => { hint.hidden = true; }, 9000); } } if (mode === 'lobby') told = false;
    }, 1000);
  }
  const sock = window.icConnect && icConnect();
  if (sock) attach(sock);
  window.icFriends = { show, refresh, request };
})();
