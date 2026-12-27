// CLASH ISLAND: receives what the owner does in the control room (gifts, live rules, messages)
// and shows the in-game admin panel to players who were given it.
(() => {
  'use strict';
  const he = () => quickLanguage === 'he', L = (h, e) => (he() ? h : e);
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const rules = window.icRules = { gravity: 1, speed: 1, size: 1, kbucks: 1, xp: 1, storm: 1, ammo: false, flyAll: false, sky: 'day' };
  const mine = { frozen: false, god: false, hidden: false, fly: false, size: 1 };
  let sock = null, admin = false, freeFly = false, flyAt = null, frozenAt = null, inMatch = false;

  const css = el('style'); css.textContent = `
#ctlSky{position:fixed;inset:0;pointer-events:none;display:none}
#ctlSky.night{display:block;background:#1c2a66;mix-blend-mode:multiply}
#ctlSky.sunset{display:block;background:linear-gradient(#ff7a4a,#ffd08a);mix-blend-mode:multiply}
#ctlSky.disco{display:block;background:#ff2fa0;mix-blend-mode:soft-light;animation:ctlHue 3s linear infinite}
@keyframes ctlHue{to{filter:hue-rotate(360deg)}}
#ctlSay{position:fixed;top:72px;left:50%;transform:translateX(-50%);max-width:min(640px,86vw);background:#ffd23f;color:#132238;font:800 20px Rubik,sans-serif;padding:12px 24px;border-radius:12px;z-index:2147483010;text-align:center;box-shadow:0 8px 30px #0008;overflow-wrap:anywhere;pointer-events:none}
.ctlCover{position:fixed;inset:0;z-index:2147483020;background:#071a30d9;display:grid;place-items:center;font-family:Rubik,sans-serif;color:#fff;text-align:center}
.ctlCover>div{width:min(420px,88vw);background:#17467a;border-radius:20px;padding:26px 24px}
.ctlCover h2{font:32px 'Lilita One',Rubik,sans-serif;margin:0 0 8px}.ctlCover p{margin:0 0 14px;font-weight:500;overflow-wrap:anywhere}
.ctlCover ul{list-style:none;margin:0 0 18px;padding:0;font-weight:800;font-size:20px;color:#ffe45b;line-height:1.7}
.ctlCover button,#ctlPanel button,#ctlOpen button{font:800 15px Rubik,sans-serif;border:0;border-radius:10px;cursor:pointer;min-height:40px}
.ctlCover button{background:#ffd23f;color:#132238;padding:0 28px;font-size:18px;min-height:48px}
.ctlBox{width:120px;height:100px;margin:38px auto 22px;position:relative;background:#e8447f;border-radius:8px;animation:ctlShake .5s ease-in-out infinite alternate}
.ctlBox::before{content:'';position:absolute;left:-8px;right:-8px;top:-18px;height:32px;background:#ff6b9d;border-radius:6px;transition:transform .5s;transform-origin:0 100%}
.ctlBox::after{content:'';position:absolute;left:50%;top:14px;bottom:0;width:20px;margin-left:-10px;background:#ffd23f}
.ctlOpen .ctlBox{animation:none}.ctlOpen .ctlBox::before{transform:translate(-16px,-14px) rotate(-20deg)}
@keyframes ctlShake{from{transform:rotate(-3deg)}to{transform:rotate(3deg)}}
#ctlOpen{position:fixed;top:calc(10px + env(safe-area-inset-top,0px));left:50%;transform:translateX(150px);display:none;gap:6px;z-index:2147483005}
#ctlOpen button{background:#7b3fe4;color:#fff;padding:0 14px}#ctlOpen button.on{background:#ffd23f;color:#132238}
#ctlPanel{position:fixed;top:0;bottom:0;right:0;width:min(400px,100vw);z-index:2147483008;background:#0f3357f2;color:#fff;font:500 15px Rubik,sans-serif;padding:16px;overflow:auto;box-sizing:border-box;overscroll-behavior:contain}
#ctlPanel[hidden]{display:none}#ctlPanel header{display:flex;justify-content:space-between;align-items:center}
#ctlPanel h2{font:26px 'Lilita One',Rubik,sans-serif;margin:0}#ctlPanel h3{font-size:16px;font-weight:800;margin:18px 0 8px}
#ctlPanel .g{display:flex;flex-wrap:wrap;gap:6px}#ctlPanel button{background:#2b6ca8;color:#fff;padding:0 12px}
#ctlPanel button.on{background:#ffd23f;color:#132238}#ctlPanel button.bad{background:#b8323a}
#ctlPanel .p{padding:10px 0;border-top:1px solid #ffffff2e}#ctlPanel .p b{display:block;margin-bottom:6px;overflow-wrap:anywhere}
#ctlPanel form{display:flex;gap:6px}#ctlPanel input{flex:1;min-width:0;font:500 16px Rubik,sans-serif;border:0;border-radius:10px;padding:0 12px}
#ctlErr{color:#ffd0d0;min-height:20px;margin:6px 0 0}
@media(max-width:900px){#ctlOpen{transform:none;left:calc(8px + env(safe-area-inset-left,0px));top:calc(54px + env(safe-area-inset-top,0px))}}
@media(max-width:600px){#ctlOpen{top:calc(138px + env(safe-area-inset-top,0px));flex-direction:column}}
@media(prefers-reduced-motion:reduce){#ctlSky.disco,.ctlBox{animation:none}}`;
  document.head.append(css);
  const sky = el('div'); sky.id = 'ctlSky'; $('gl').after(sky);

  // ---- messages ----
  let sayTimer = 0;
  function say(message) {
    const old = $('ctlSay'); if (old) old.remove();
    const n = el('div', '', message); n.id = 'ctlSay'; n.dir = 'auto'; n.setAttribute('role', 'status'); document.body.append(n);
    clearTimeout(sayTimer); sayTimer = setTimeout(() => n.remove(), 7000);
  }
  function cover(title, message, button) {
    const c = el('div', 'ctlCover'), box = el('div'), b = el('button', '', button); c.dir = he() ? 'rtl' : 'ltr';
    box.append(el('h2', '', title)); if (message) box.append(el('p', '', message)); box.append(b); c.append(box);
    b.onclick = () => c.remove();
    document.exitPointerLock?.(); document.body.append(c); return { c, box, b };
  }

  // ---- gifts ----
  const waiting = []; let giftOpen = false;
  function applyGift(g) {
    const U = users(), u = acct && U[acct]; if (!u) return false;
    if (!Array.isArray(u.gotGifts)) u.gotGifts = [];
    if (u.gotGifts.includes(g.id)) return false;
    u.gotGifts = [...u.gotGifts, g.id].slice(-60);
    if (!Array.isArray(u.ownedSkins)) u.ownedSkins = ['default'];
    if (!Array.isArray(u.ownedDances)) u.ownedDances = ['groove'];
    u.kbucks = (Number(u.kbucks) || 0) + (Number(g.kbucks) || 0);
    for (const s of g.skins || []) if (SKIN_FILES[s] && !u.ownedSkins.includes(s)) u.ownedSkins.push(s);
    for (const d of g.dances || []) if (CF.DANCES.some(x => x.id === d) && !u.ownedDances.includes(d)) u.ownedDances.push(d);
    if (g.xp) baseAward(u, Number(g.xp) || 0);
    saveUsers(U); showStats(u);
    try { renderOwnedLockerSkins(); renderOwnedLockerDances(); } catch (e) { /* the locker redraws when it opens */ }
    return true;
  }
  function showGifts() {
    if (giftOpen || mode === 'play' || !waiting.length) return;
    giftOpen = true;
    const g = waiting.shift(), { c, box, b } = cover(L('קיבלת מתנה!', 'YOU GOT A GIFT!'), g.note, L('פתח', 'OPEN'));
    const art = el('div', 'ctlBox'); b.before(art);
    b.onclick = () => {
      if (box.classList.contains('ctlOpen')) { c.remove(); giftOpen = false; showGifts(); return; }
      box.classList.add('ctlOpen');
      const list = el('ul');
      if (g.kbucks) list.append(el('li', '', '+' + g.kbucks + ' Pearls'));
      if (g.xp) list.append(el('li', '', '+' + g.xp + ' XP'));
      for (const s of g.skins || []) list.append(el('li', '', s === 'rabbit' ? 'NINJA RABBIT' : 'CHICKEN WARRIOR'));
      for (const d of g.dances || []) { const f = CF.DANCES.find(x => x.id === d); if (f) list.append(el('li', '', f.name)); }
      b.before(list); b.textContent = L('מעולה', 'NICE');
    };
  }

  // ---- rewards multiplied by the owner ----
  const baseAward = CF.award; CF.award = (profile, xp) => baseAward(profile, Math.round(xp * rules.xp));
  const baseStats = bumpStats;
  bumpStats = win => {
    baseStats(win);
    if (rules.kbucks > 1 && acct) { const U = users(), u = U[acct]; if (u) { u.kbucks = (Number(u.kbucks) || 0) + Math.round((elims * 25 + (win ? 100 : 0)) * (rules.kbucks - 1)); saveUsers(U); showStats(u); } }
  };

  // ---- movement powers ----
  const flying = () => mode === 'play' && !mine.frozen && (mine.fly || (freeFly && rules.flyAll));
  // Like creative mode: press jump twice to start or stop flying.
  let lastJump = 0;
  const canFly = () => admin || rules.flyAll;
  function setFly(on) {
    if (admin) { mine.fly = on; if (!on) freeFly = false; act('fly', { value: on }); }
    else if (rules.flyAll) freeFly = on;
    paint();
  }
  // Counted on the press itself, not per frame, so a slow phone cannot miss the second press.
  function jumpTap(e) {
    if (mode !== 'play' || !canFly() || ph === 'bus' || (window.DRIVE && DRIVE.mine)) return;
    const now = e.timeStamp;
    if (now - lastJump < 400) { lastJump = 0; setFly(!flying()); } else lastJump = now;
  }
  addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat && !(e.target && (e.target.tagName === 'INPUT' || panel.contains(e.target)))) jumpTap(e); }, true);
  document.querySelector('[data-touch="jump"]')?.addEventListener('pointerdown', jumpTap, true);
  const baseUpdate = update;
  update = dt => {
    const playing = mode === 'play';
    if (playing && flying()) { jp[' '] = 0; sprintEnergy = 13; }
    // Immortal also covers the damage this browser works out by itself (storm and waves).
    if (playing && mine.god && hp > 0) hp = 100;
    if (playing && ph === 'ground' && !flying()) {
      if (rules.gravity !== 1) vy += 62 * dt * (1 - rules.gravity);
      if (rules.speed !== 1 && !mine.frozen) moveWithCollision(me, moveVel.x * dt * (rules.speed - 1), moveVel.z * dt * (rules.speed - 1), .5, me.y);
    }
    if (playing && rules.ammo) for (let i = 1; i < 5; i++) if (own[i] && sid[i] >= 1 && sid[i] <= 7) mag[i] = WP[sid[i]].ms;
    baseUpdate(dt);
    if (playing && mine.god && hp > 0) hp = 100;
  };
  window.icSize = () => (mode === 'play' ? mine.size * rules.size : 1);
  const baseCamera = camera;
  camera = dt => {
    if (mode === 'play') {
      if (mine.frozen) { if (!frozenAt) frozenAt = me.clone(); me.copy(frozenAt); vy = 0; moveVel.x = moveVel.z = 0; } else frozenAt = null;
      if (flying()) {
        if (!flyAt) { flyAt = me.clone(); flyAt.y += .6; if (ph !== 'ground') { ph = 'ground'; glider.visible = false; bus.visible = false; } }
        const f = dirF(), fw = (K.w ? 1 : 0) - (K.s ? 1 : 0), sd = (K.d ? 1 : 0) - (K.a ? 1 : 0), up = (K[' '] ? 1 : 0) - (K.Shift || K.h ? 1 : 0);
        const v = new THREE.Vector3(f.x * fw + Math.cos(yaw) * sd, f.y * fw + up, f.z * fw - Math.sin(yaw) * sd);
        if (v.lengthSq() > 0) flyAt.addScaledVector(v.normalize(), (sprintActive ? 95 : 42) * (duelModeActive ? .5 : 1) * dt);
        const edge = duelModeActive ? 32 : 2200, r = Math.hypot(flyAt.x, flyAt.z);
        if (duelModeActive) { flyAt.x = cl(flyAt.x, -edge, edge); flyAt.z = cl(flyAt.z, -edge, edge); } else if (r > edge) { flyAt.x *= edge / r; flyAt.z *= edge / r; }
        flyAt.y = cl(flyAt.y, gy(flyAt.x, flyAt.z, flyAt.y), duelModeActive ? 22 : 400);
        me.copy(flyAt); vy = 0; moveVel.x = moveVel.z = 0;
        // Flying down into the ground lands, as in creative mode.
        if (up < 0 && flyAt.y <= gy(flyAt.x, flyAt.z, flyAt.y) + .05) { flyAt = null; setFly(false); }
      } else if (flyAt) { flyAt = null; vy = 0; if (me.y > 12 && !duelModeActive) { ph = 'glide'; glider.visible = true; } }
    }
    baseCamera(dt);
    const s = window.icSize(); meG.scale.x = meG.scale.z = s; meG.scale.y = mode === 'play' ? meG.scale.y * s : 1;
  };
  function teleport(p) { if (mode !== 'play') return; me.set(Number(p.x) || 0, Number(p.y) || 0, Number(p.z) || 0); flyAt = flyAt && me.clone(); frozenAt = null; vy = 0; if (ph !== 'ground') { ph = 'ground'; glider.visible = false; bus.visible = false; } }
  function launch() { if (mode !== 'play' || flying() || mine.frozen) return; if (duelModeActive) { vy = 34; me.y += .3; return; } ph = 'glide'; glider.visible = true; bus.visible = false; me.y = Math.min(170, me.y + 110); say(L('עפת לשמיים!', 'UP YOU GO!')); }
  function fireworks() {
    if (mode !== 'play') return; let n = 0;
    const timer = setInterval(() => { if (n++ > 14 || mode !== 'play') return clearInterval(timer); const a = Math.random() * 6.28, r = 12 + Math.random() * 14; burst(new THREE.Vector3(me.x + Math.cos(a) * r, me.y + 9 + Math.random() * 9, me.z + Math.sin(a) * r), [0xffd23f, 0xff5c8a, 0x4cc9f0, 0x06d6a0, 0xb388ff][n % 5], 26, 13, .5, 7); }, 260);
  }
  function gear() { if (mode !== 'play') return; for (const [i, id] of [1, 2, 4, 7].entries()) { own[i + 1] = 1; sid[i + 1] = id; rar[i + 1] = 2; mag[i + 1] = WP[id].ms; res[i + 1] = WP[id].ms * 8; } wi = 1; mats = [999, 999, 999]; toast(L('קיבלת ציוד מלא', 'FULL GEAR')); }

  // ---- in-game admin panel ----
  const bar = el('div'); bar.id = 'ctlOpen'; const openB = el('button'), flyB = el('button'); bar.append(openB, flyB);
  const downB = el('button', '', L('רד', 'DOWN')); bar.append(downB); downB.style.display = 'none';
  downB.addEventListener('pointerdown', e => { e.preventDefault(); downB.setPointerCapture?.(e.pointerId); K.Shift = 1; });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) downB.addEventListener(type, () => { K.Shift = 0; });
  const panel = el('aside'); panel.id = 'ctlPanel'; panel.hidden = true; document.body.append(bar, panel);
  for (const n of [bar, panel]) for (const type of ['pointerdown', 'mousedown', 'touchstart', 'click', 'wheel', 'keydown']) n.addEventListener(type, e => e.stopPropagation());
  const act = (action, extra) => sock && sock.emit('ctl:act', { action, ...extra }, r => { const err = $('ctlErr'); if (err) err.textContent = (r && r.error) || ''; refresh(); });
  const toggleFly = () => setFly(!flying());
  const togglePanel = on => { if (!admin || mode !== 'play') on = false; panel.hidden = !on; if (!on && panel.contains(document.activeElement)) document.activeElement.blur(); if (on) { document.exitPointerLock?.(); K = {}; down = false; build(); refresh(); } };
  openB.onclick = () => togglePanel(panel.hidden); flyB.onclick = toggleFly;
  document.addEventListener('keydown', e => {
    if (mode !== 'play' || e.repeat || (e.target && e.target.tagName === 'INPUT')) return;
    if (e.code === 'KeyL' && canFly()) toggleFly();
  });
  // 5 opens the panel. Caught first, so for an admin it does not also switch to weapon slot 5.
  addEventListener('keydown', e => {
    if ((e.code !== 'Digit5' && e.code !== 'Numpad5') || !admin || mode !== 'play' || (e.target && e.target.tagName === 'INPUT')) return;
    e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) togglePanel(panel.hidden);
  }, true);
  let selfBox, listBox;
  const button = (box, label, fn, cls) => { const b = el('button', cls, label); b.type = 'button'; b.onclick = fn; box.append(b); return b; };
  function build() {
    panel.textContent = ''; panel.dir = he() ? 'rtl' : 'ltr';
    const head = el('header'); head.append(el('h2', '', L('פאנל אדמין', 'ADMIN PANEL'))); button(head, L('סגור', 'Close'), () => togglePanel(false)); panel.append(head);
    const err = el('p'); err.id = 'ctlErr'; err.setAttribute('role', 'alert'); panel.append(err);
    panel.append(el('h3', '', L('הכוחות שלי', 'My powers'))); selfBox = el('div', 'g'); panel.append(selfBox);
    panel.append(el('h3', '', L('כל המשחק', 'Whole match'))); const all = el('div', 'g'); panel.append(all);
    for (const [id, h, e] of [['loot', 'מטר ציוד', 'Loot rain'], ['fireworks', 'זיקוקים', 'Fireworks'], ['dance', 'כולם רוקדים', 'Everyone dance'], ['launch', 'שגר את כולם', 'Launch everyone'], ['heal', 'רפא את כולם', 'Heal everyone'], ['bots', 'חסל את הבוטים', 'Remove bots']]) button(all, L(h, e), () => act(id, { scope: 'room' }));
    const form = el('form'), input = el('input'); form.style.marginTop = '8px'; input.maxLength = 160; input.setAttribute('aria-label', L('הודעה לכולם', 'Message to everyone')); input.placeholder = L('הודעה לכולם', 'Message to everyone');
    form.append(input); button(form, L('שלח', 'Send'), null).type = 'submit'; form.onsubmit = e => { e.preventDefault(); act('message', { scope: 'room', value: input.value }); input.value = ''; }; panel.append(form);
    panel.append(el('h3', '', L('שחקנים', 'Players'))); listBox = el('div'); panel.append(listBox); paint();
  }
  function paint() {
    const playing = mode === 'play';
    bar.style.display = playing && (admin || rules.flyAll) ? 'flex' : 'none'; openB.style.display = admin ? '' : 'none';
    openB.textContent = TOUCH ? L('אדמין', 'ADMIN') : L('אדמין (5)', 'ADMIN (5)'); flyB.textContent = TOUCH ? L('עוף', 'FLY') : L('עוף (L)', 'FLY (L)'); flyB.classList.toggle('on', flying()); downB.style.display = TOUCH && flying() ? '' : 'none'; downB.textContent = L('רד', 'DOWN');
    if (panel.hidden || !selfBox) return;
    selfBox.textContent = '';
    for (const [id, h, e] of [['fly', 'לעוף', 'Fly'], ['god', 'חסינות', 'God mode'], ['hide', 'רואה ואינו נראה', 'Invisible']]) { const on = mine[id === 'hide' ? 'hidden' : id]; button(selfBox, L(h, e), () => act(id), on ? 'on' : '').setAttribute('aria-pressed', on); }
    for (const [s, h, e] of [[.4, 'קטנטן', 'Tiny'], [1, 'רגיל', 'Normal'], [2.5, 'ענק', 'Giant']]) button(selfBox, L(h, e), () => act('size', { value: s }), mine.size === s ? 'on' : '');
    button(selfBox, L('ציוד מלא', 'Full gear'), () => act('gear')); button(selfBox, L('רפא אותי', 'Heal me'), () => act('heal'));
  }
  function refresh() {
    if (panel.hidden || !sock) return;
    sock.emit('ctl:act', { action: 'roster' }, r => {
      if (!r || !r.ok || panel.hidden) return;
      const others = r.players.filter(p => p.uid && p.uid !== r.me), key = JSON.stringify(others.map(p => [p.uid, p.name, p.hp, p.alive, p.frozen]));
      if (listBox.dataset.key === key) return; listBox.dataset.key = key; listBox.textContent = '';
      if (!others.length) listBox.append(el('p', '', L('אין כאן עוד שחקנים אמיתיים, רק בוטים.', 'Only bots here right now.')));
      for (const p of others) {
        const row = el('div', 'p'), g = el('div', 'g'); row.append(el('b', '', p.name + (p.alive ? ' ' + p.hp + ' HP' : L(' (הודח)', ' (out)'))), g);
        const to = (a, value) => () => act(a, { uid: p.uid, value });
        button(g, L('קפוץ אליו', 'Go to'), to('goto')); button(g, L('הבא אליי', 'Bring'), to('bring')); button(g, L('רפא', 'Heal'), to('heal')); button(g, p.frozen ? L('הפשר', 'Unfreeze') : L('הקפא', 'Freeze'), to('freeze'), p.frozen ? 'on' : '');
        button(g, L('שגר', 'Launch'), to('launch')); button(g, L('הרקד', 'Dance'), to('dance', 'disco')); button(g, L('ענק', 'Giant'), to('size', 2.5)); button(g, L('קטנטן', 'Tiny'), to('size', .4)); button(g, L('רגיל', 'Normal'), to('size', 1)); button(g, L('ציוד', 'Gear'), to('gear'));
        button(g, L('הדח', 'Eliminate'), to('kill'), 'bad'); button(g, L('העף מהמשחק', 'Kick'), to('kick', L('הוצאת מהמשחק על ידי אדמין', 'An admin removed you')), 'bad');
        listBox.append(row);
      }
    });
  }

  // ---- connection ----
  const device = (() => { let d = ls.g('ic_device_v1'); if (!/^[a-f0-9]{32}$/.test(d || '')) { d = rnd(); ls.s('ic_device_v1', d); } return d; })();
  let sent = '';
  function hello(force) {
    if (!sock || !sock.connected || !acct) return;
    const u = users()[acct]; if (!u) return;
    const data = { device, name: u.name, profile: { kbucks: u.kbucks, level: CF.levelFor(u.xp), wins: u.wins, elims: u.elims, skins: u.ownedSkins, skin: u.skin } }, key = JSON.stringify(data);
    if (!force && key === sent) return; sent = key; sock.emit('hello', data);
  }
  window.icControl = s => {
    if (sock) return; sock = s;
    s.on('connect', () => hello(true));
    s.on('ctl:settings', d => { for (const k of Object.keys(rules)) if (d && typeof d[k] === typeof rules[k]) rules[k] = d[k]; sky.className = rules.sky; if (!rules.flyAll) freeFly = false; paint(); });
    s.on('ctl:you', d => { const was = admin; admin = !!(d && d.admin); if (admin && !was) say(L('קיבלת פאנל אדמין! במשחק לחץ 5. לתעופה לחץ פעמיים על רווח', 'You are an admin now! Press 5 in a match. Press Space twice to fly')); if (!admin) panel.hidden = true; paint(); });
    s.on('ctl:fx', d => { for (const k of Object.keys(mine)) if (d && typeof d[k] === typeof mine[k]) mine[k] = d[k]; if (mine.frozen) toast(L('הוקפאת', 'FROZEN')); paint(); });
    s.on('ctl:say', d => say(String(d && d.message || '')));
    s.on('ctl:gift', list => { for (const g of Array.isArray(list) ? list : []) { if (applyGift(g)) waiting.push(g); s.emit('ctl:giftOk', g.id); } hello(); if (waiting.length && mode === 'play') say(L('קיבלת מתנה! היא מחכה לך בלובי', 'You got a gift! It is waiting in the lobby')); showGifts(); });
    s.on('ctl:kick', d => { $('matchWaitScreen').classList.remove('show'); if (mode !== 'lobby') $('quickExit').onclick(); togglePanel(false); cover(d && d.soft ? L('המשחק הסתיים', 'MATCH ENDED') : L('הוצאת מהמשחק', 'YOU WERE REMOVED'), String(d && d.message || ''), L('חזרה ללובי', 'BACK TO LOBBY')); });
    s.on('ctl:launch', launch); s.on('ctl:teleport', teleport); s.on('ctl:fireworks', fireworks); s.on('ctl:gear', gear);
    s.on('ctl:dance', d => { if (mode === 'play') { activeDance = d.id; danceUntil = ck() + 7; } });
    s.on('matchStarted', () => { Object.assign(mine, { frozen: false, god: false, hidden: false, fly: false, size: 1 }); freeFly = false; flyAt = frozenAt = null; for (const m of MD) m.fs = Math.max(.0001, rules.storm); paint(); });
  };
  if (window.icConnect) window.icConnect();
  setInterval(() => { hello(); const now = mode === 'play'; if (now !== inMatch) { inMatch = now; if (!now) { panel.hidden = true; } paint(); } showGifts(); refresh(); }, 1000);
})();
