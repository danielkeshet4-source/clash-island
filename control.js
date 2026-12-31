// CLASH ISLAND: receives what the owner does in the control room (gifts, live rules, messages)
// and shows the in-game admin panel to players who were given it.
(() => {
  'use strict';
  const he = () => quickLanguage === 'he', L = (h, e) => (he() ? h : e);
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const rules = window.icRules = { gravity: 1, speed: 1, size: 1, kbucks: 1, xp: 1, storm: 1, ammo: false, flyAll: false, sky: 'day' };
  const mine = { frozen: false, god: false, hidden: false, fly: false, size: 1, power: 1 };
  let sock = null, admin = false, superAdmin = false, freeFly = false, flyAt = null, frozenAt = null, inMatch = false;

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
#ctlPanel{position:fixed;top:10px;bottom:10px;right:10px;width:min(420px,calc(100vw - 20px));z-index:2147483008;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;color:#eef4ff;font:500 14px Rubik,sans-serif;background:linear-gradient(165deg,#141d3df5,#0b1128f5);border:1px solid #8f7bff55;border-radius:18px;box-shadow:0 24px 70px #000a;animation:ctlIn .18s ease-out}
#ctlPanel[hidden]{display:none}@keyframes ctlIn{from{opacity:0;transform:translateX(24px)}}
#ctlPanel header{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:14px 16px;background:linear-gradient(100deg,#6d35d9,#2866c9)}
#ctlPanel h2{font:24px 'Lilita One',Rubik,sans-serif;margin:0;letter-spacing:.5px}#ctlPanel header small{display:block;font-weight:500;opacity:.85}
#ctlPanel button{font:700 14px Rubik,sans-serif;background:#ffffff14;color:#eef4ff;border:1px solid #ffffff1f;border-radius:10px;padding:0 12px;min-height:40px;cursor:pointer;transition:background .12s,transform .06s}
#ctlPanel button:hover{background:#ffffff2b}#ctlPanel button:active{transform:scale(.97)}#ctlPanel button:focus-visible{outline:2px solid #ffd23f;outline-offset:1px}
#ctlPanel button.on{background:#ffd23f;border-color:#ffd23f;color:#132238}#ctlPanel button.bad{background:#b8323a55;border-color:#ff6b7566}#ctlPanel button.bad:hover,#ctlPanel button.sure{background:#d23b45;color:#fff}
#ctlPanel nav{display:flex;gap:4px;padding:10px 12px 0}#ctlPanel nav button{flex:1;border-radius:10px 10px 0 0;border-bottom:3px solid transparent}#ctlPanel nav button.on{background:#ffffff1f;color:#fff;border-color:transparent;border-bottom-color:#ffd23f}
#ctlPanel .body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:4px 14px 16px;border-top:1px solid #ffffff22}
#ctlPanel h3{font-size:12px;font-weight:800;letter-spacing:1px;color:#9fb4e8;margin:16px 0 8px}
#ctlPanel .g{display:grid;grid-template-columns:1fr 1fr;gap:8px}#ctlPanel .g.three{grid-template-columns:1fr 1fr 1fr}
#ctlPanel .sw{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;margin-bottom:6px;min-height:52px;text-align:start}
#ctlPanel .sw small{display:block;font-weight:500;color:#9fb4e8}#ctlPanel .sw i{flex:none;width:42px;height:24px;border-radius:12px;background:#0006;position:relative;direction:ltr}
#ctlPanel .sw i::after{content:'';position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#cfd8ee;transition:left .15s}
#ctlPanel .sw.on{background:#2f7d5a55;border-color:#4fe09a88;color:#fff}#ctlPanel .sw.on i{background:#34c77b}#ctlPanel .sw.on i::after{left:21px;background:#fff}
#ctlPanel .row{display:flex;justify-content:space-between;font-weight:800}#ctlPanel input[type=range]{width:100%;accent-color:#ffd23f;height:32px;margin:0 0 6px}
#ctlPanel form{display:flex;gap:6px}#ctlPanel input:not([type=range]){flex:1;width:100%;min-width:0;min-height:40px;box-sizing:border-box;font:500 16px Rubik,sans-serif;border:1px solid #ffffff2b;border-radius:10px;background:#0006;color:#fff;padding:0 12px}
#ctlPanel .p{background:#ffffff0d;border-radius:12px;padding:10px;margin-top:8px}#ctlPanel .p b{overflow-wrap:anywhere}
#ctlPanel .hp{height:6px;border-radius:3px;background:#0007;margin:6px 0 8px;overflow:hidden}#ctlPanel .hp span{display:block;height:100%;background:#34c77b}
#ctlPanel .none{color:#9fb4e8;text-align:center;margin:24px 0}#ctlErr{color:#ffb3b3;margin:0;padding:0 16px}#ctlErr:not(:empty){padding:8px 16px;background:#b8323a44}
@media(prefers-reduced-motion:reduce){#ctlPanel{animation:none}}
@media(max-width:900px){#ctlOpen{transform:none;left:calc(8px + env(safe-area-inset-left,0px));top:calc(54px + env(safe-area-inset-top,0px))}}
@media(max-width:600px){#ctlOpen{top:calc(138px + env(safe-area-inset-top,0px));flex-direction:column}}
@media(prefers-reduced-motion:reduce){#ctlSky.disco,.ctlBox{animation:none}}`;
  css.textContent += `
#ctlEye{position:fixed;left:50%;top:calc(58px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:2147483015;display:flex;align-items:center;gap:12px;box-sizing:border-box;width:max-content;max-width:92vw;background:#0b3447;color:#fff;font:700 15px Rubik,sans-serif;padding:9px 16px;border-radius:12px;border:2px solid #ffd23f}
@media(max-height:500px){#ctlEye{font-size:13px;padding:5px 12px}#ctlEye button{font-size:13px}}#ctlEye [hidden],#ctlEye[hidden]{display:none}#ctlEye::before{content:'';width:10px;height:10px;border-radius:50%;background:#ff6a55;flex:none}
#ctlEye button{font:800 15px Rubik,sans-serif;background:#ffd23f;color:#132238;border:0;border-radius:8px;min-height:40px;padding:0 14px;cursor:pointer}`;
  document.head.append(css);
  const sky = el('div'); sky.id = 'ctlSky'; $('gl').after(sky);

  // ---- the owner is watching, or playing for this player ----
  // Shown the whole time, and one press gives the player the controls back.
  const eye = el('div'), eyeText = el('span'), eyeBack = el('button', '', ''); eye.id = 'ctlEye'; eye.hidden = true; eye.setAttribute('role', 'status'); eyeBack.type = 'button'; eye.append(eyeText, eyeBack); document.body.append(eye);
  const seen = { on: false, control: false }; let held = new Set(), lastInput = 0, frameAt = 0, frameBusy = 0;
  const shot = document.createElement('canvas'), pen = shot.getContext('2d', { alpha: false });
  const press = (type, code) => document.body.dispatchEvent(new KeyboardEvent(type, { code, key: code === 'ShiftLeft' ? 'Shift' : code, bubbles: true, cancelable: true }));
  function letGo() {
    for (const code of held) press('keyup', code);
    held = new Set(); down = false; ads = false; sprintActive = false; K = {};
  }
  // A menu, the bag or the map that is open here would swallow everything the owner presses.
  function clearWay() {
    if (mode !== 'play') return;
    hadGamePointerLock = false; // letting go of the mouse is not the player pressing Esc
    closeQuickSettings(false); if (inventoryOpen) toggleInventory(false); $('mapScreen').classList.remove('show'); togglePanel(false);
    document.exitPointerLock?.();
  }
  function watched(d) {
    const was = seen.control; seen.on = !!(d && d.on); seen.control = seen.on && !!d.control; seen.by = d && d.by ? String(d.by).slice(0, 20) : ''; seen.codecs = seen.control && Array.isArray(d.codecs) ? d.codecs : []; endFilm(); frameBusy = 0; if (seen.on) lastInput = performance.now();
    if (seen.control !== was) { letGo(); if (seen.control) clearWay(); }
    eye.hidden = !seen.on; eye.dir = he() ? 'rtl' : 'ltr'; eyeBack.hidden = !seen.control; eyeBack.textContent = L('להחזיר לי את השליטה', 'Give me back control');
    eyeText.textContent = seen.control ? seen.by ? L('סופר אדמין משחק עכשיו במקומך: ', 'A super admin is playing for you: ') + seen.by : L('מנהל המשחק משחק עכשיו במקומך', 'The game owner is playing for you') : L('מנהל המשחק צופה במשחק שלך', 'The game owner is watching your game');
  }
  function giveBack() { seen.control = false; letGo(); watched({ on: seen.on }); if (sock) sock.emit('ctl:release'); }
  eyeBack.onclick = giveBack;
  // While the owner plays, this player's own keys, mouse and fingers do not move the character.
  for (const type of ['keydown', 'keyup', 'mousedown', 'mouseup', 'mousemove', 'wheel', 'pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'click']) {
    addEventListener(type, e => { if (seen.control && mode === 'play' && e.isTrusted && !eye.contains(e.target)) { e.stopImmediatePropagation(); if (e.cancelable && !e.type.startsWith('key')) e.preventDefault(); } }, { capture: true, passive: false });
  }
  addEventListener('load', () => { if (window.PAD) { const basePad = PAD.play; PAD.play = dt => (seen.control ? null : basePad(dt)); } }); // pad.js loads after this file
  for (const type of ['mousedown', 'pointerdown', 'touchstart', 'click']) eye.addEventListener(type, e => e.stopPropagation());
  function input(d) {
    if (!seen.control || !d) return; lastInput = performance.now();
    if (d.fresh) film.fresh = true; if (d.plain) { seen.codecs = []; endFilm(); }
    if (mode !== 'play' || quickSettingsOpen || inventoryOpen || !panel.hidden) { if (held.size) letGo(); return; }
    const next = new Set(Array.isArray(d.keys) ? d.keys : []);
    for (const code of held) if (!next.has(code)) press('keyup', code);
    for (const code of next) if (!held.has(code)) press('keydown', code);
    held = next; down = !!d.fire; ads = !!d.aim; sprintActive = !!d.run && next.has('KeyW');
    const s = .0025 * (ads && fpv() ? cam.fov / 75 : 1);
    yaw -= (Number(d.dx) || 0) * s; pitch = cl(pitch - (Number(d.dy) || 0) * s, -1.48, 1.38);
  }
  // The browser stops drawing a tab that is not in front, so the admin's messages move the game there.
  // One step at a time, with a rest as long as the step took: a slow computer must still answer the server.
  const quiet = (() => {
    const line = new MessageChannel(); let waiting = false, restUntil = 0;
    line.port1.onmessage = () => { waiting = false; if (!seen.control || !document.hidden || mode !== 'play') return; const at = performance.now(); try { gameFrame(at); } finally { const now = performance.now(); restUntil = now + (now - at); } };
    return { ask() { if (waiting || performance.now() < restUntil) return; waiting = true; line.port2.postMessage(0); } };
  })();
  // The owner's line dropped: nothing stays pressed.
  setInterval(() => { if (seen.control && performance.now() - lastInput > 1500 && (held.size || down || ads)) letGo(); if (seen.on && document.hidden && sock) sock.emit('ctl:frame', { view: { ...view(), away: true } }); }, 700);
  const view = () => ({ play: mode === 'play', busy: quickSettingsOpen || inventoryOpen || $('mapScreen').classList.contains('show'), hp: Math.max(0, hp), elims, slot: wi, ammo: mag[wi] || 0, spare: res[wi] || 0, guns: own.map((o, i) => (o ? (sid[i] === 8 ? 'MEDKIT' : (WP[sid[i]] || {}).n || '') : '')) });
  // The numbers around the picture, for an admin who plays from inside the match.
  const off = id => $(id).style.display === 'block';
  const hud = () => ({ text: Object.fromEntries(['al', 'el', 'wd', 'sd', 'mt', 'amt', 'tc', 'hint', 'sprintLabel'].map(k => [k, $(k).textContent])), rar: rar.slice(0, 5), build: bm, piece: ['wall', 'floor', 'stairs', 'roof'].indexOf(bk), mat: mi, sprint: sprintEnergy / 13 * 100, open: off('cbar') ? parseFloat($('cbar').firstChild.style.width) || 0 : 0, hurt: Math.min(1, dmgT * 1.6), wet: Number($('vig').style.opacity) > 0, scope: off('scope') ? 1 : off('scope2') ? 2 : 0, x: ph === 'bus' ? bus.position.x : me.x, z: ph === 'bus' ? bus.position.z : me.z, yaw, cam: [...cam.position.toArray(), ...cam.quaternion.toArray(), cam.fov, cam.aspect].map(n => +n.toFixed(4)) });
  // A real film instead of single pictures: sharp and smooth, and no heavier on the line. Browsers without it keep sending pictures.
  const film = { enc: null, codec: '', w: 0, h: 0, fresh: true, flying: 0, at: 0, keyAt: 0, busy: false, sentAt: 0 };
  function endFilm() { if (film.enc) try { film.enc.close(); } catch (e) { /* already closed */ } film.enc = null; film.flying = 0; film.fresh = true; film.busy = false; }
  async function startFilm(w, h) {
    film.busy = true; const wanted = seen.codecs;
    for (const codec of wanted) for (const hardwareAcceleration of codec === 'vp8' ? ['no-preference'] : ['prefer-hardware']) {
      const setup = { codec, width: w, height: h, bitrate: 3500000, framerate: 30, latencyMode: 'realtime', hardwareAcceleration, ...(codec === 'vp8' ? {} : { avc: { format: 'annexb' } }) };
      try { if (!(await VideoEncoder.isConfigSupported(setup)).supported) continue; } catch (e) { continue; }
      if (seen.codecs !== wanted || !seen.control) { film.busy = false; return; }
      const enc = new VideoEncoder({
        output(chunk) {
          const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); if (film.enc !== enc || !sock) return; film.flying++; film.sentAt = performance.now();
          sock.emit('ctl:frame', { video: data, codec, key: chunk.type === 'key', t: chunk.timestamp, view: { ...view(), hud: hud() } }, () => { if (film.enc === enc) film.flying = Math.max(0, film.flying - 1); });
        },
        error() { if (film.enc === enc) { seen.codecs = seen.codecs.filter(c => c !== codec); endFilm(); } }
      });
      enc.configure(setup); Object.assign(film, { enc, codec, w, h, fresh: true, flying: 0, busy: false }); return;
    }
    if (seen.codecs === wanted) seen.codecs = []; film.busy = false;
  }
  function shootFilm(gl) {
    const at = performance.now(); if (at - film.at < 31 || film.busy) return true;
    const k = Math.min(1, 1280 / gl.width, 960 / gl.height), w = Math.max(16, Math.round(gl.width * k / 2) * 2), h = Math.max(16, Math.round(gl.height * k / 2) * 2);
    if (film.enc && (film.w !== w || film.h !== h)) endFilm();
    if (!film.enc) { startFilm(w, h); return true; }
    if (film.flying > 0 && at - film.sentAt > 2500) { film.flying = 0; film.fresh = true; }
    if (film.flying > 8 || film.enc.encodeQueueSize > 2) return true; // a slow line gets fewer pictures, not late ones
    film.at = at; if (shot.width !== w || shot.height !== h) { shot.width = w; shot.height = h; }
    pen.fillStyle = '#7cc4e8'; pen.fillRect(0, 0, w, h); pen.drawImage(gl, 0, 0, w, h);
    const key = film.fresh || at - film.keyAt > 4000; if (key) { film.fresh = false; film.keyAt = at; }
    const one = new VideoFrame(shot, { timestamp: Math.round(at * 1000) }); try { film.enc.encode(one, { keyFrame: key }); } finally { one.close(); } return true;
  }
  // Only the picture of the game world is sent, never the menus, the chat or anything outside the game.
  function snap() {
    if (!seen.on || !sock || !sock.connected || mode !== 'play' && mode !== 'lobby') return;
    if (seen.control && mode === 'play' && seen.codecs.length && window.VideoEncoder && window.VideoFrame && $('gl').width) { try { shootFilm($('gl')); return; } catch (e) { seen.codecs = []; endFilm(); } }
    const at = performance.now(), gl = $('gl'); if (at - frameAt < (seen.control ? 70 : 120) || frameBusy && at - frameBusy < 2500 || !gl.width) return;
    frameAt = frameBusy = at; const w = 640, h = Math.max(2, Math.round(w * gl.height / gl.width)); if (shot.width !== w || shot.height !== h) { shot.width = w; shot.height = Math.min(h, 1300); }
    pen.fillStyle = '#7cc4e8'; pen.fillRect(0, 0, w, shot.height); pen.drawImage(gl, 0, 0, w, shot.height);
    shot.toBlob(async b => { if (!b || !seen.on) { frameBusy = 0; return; } sock.emit('ctl:frame', { image: await b.arrayBuffer(), view: { ...view(), ...(seen.by ? { hud: hud() } : {}) } }, () => { frameBusy = 0; }); }, 'image/jpeg', .5);
  }
  { const baseFrame = GFX.frame; GFX.frame = (...a) => { if (window.POSSESS && POSSESS.viewing && !seen.on) { POSSESS.aim(); return; } const out = baseFrame(...a); if (seen.on) try { snap(); } catch (e) { frameBusy = 0; } return out; }; }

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
      for (const s of g.skins || []) list.append(el('li', '', (SK.find(k => k.id === s) || { n: s }).n));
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
  // A super admin sees invisible players with a light ring round them, so it is clear that others do not.
  let ringShape = null, ringPaint = null;
  window.icGhost = (mesh, hidden) => {
    let ring = mesh.userData.ghostRing; const on = !!hidden && superAdmin;
    if (!ring) { if (!on) return; ringShape = ringShape || new THREE.TorusGeometry(.75, .05, 8, 36); ringPaint = ringPaint || new THREE.MeshBasicMaterial({ color: 0x5ff2ff, fog: false }); ring = mesh.userData.ghostRing = new THREE.Mesh(ringShape, ringPaint); ring.rotation.x = Math.PI / 2; ring.position.y = .12; ring.raycast = () => {}; mesh.add(ring); }
    ring.visible = on;
  };
  // Flying belongs to a body: as a bot it starts off, and the own body keeps its own.
  let botFly = false;
  const flying = () => mode === 'play' && !mine.frozen && (window.icDrive ? botFly : mine.fly || (freeFly && rules.flyAll));
  // Like creative mode: press jump twice to start or stop flying.
  let lastJump = 0;
  const canFly = () => admin || rules.flyAll;
  function setFly(on) {
    if (window.icDrive) { botFly = on; paint(); return; }
    if (admin) { mine.fly = on; if (!on) freeFly = false; act('fly', { value: on }); }
    else if (rules.flyAll) freeFly = on;
    paint();
  }
  // Counted on the press itself, not per frame, so a slow phone cannot miss the second press.
  function jumpTap(e) {
    if (mode !== 'play' || !canFly() || ph === 'bus' || (window.POSSESS && POSSESS.remote) || (window.DRIVE && DRIVE.mine)) return;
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
    if (playing && mine.god && hp > 0 && !window.icDrive) hp = 100;
    if (playing && ph === 'ground' && !flying()) {
      if (rules.gravity !== 1) vy += 62 * dt * (1 - rules.gravity);
      const sp = rules.speed * (admin ? boost.speed : 1);
      if (sp !== 1 && !mine.frozen && !(window.DRIVE && DRIVE.mine)) moveWithCollision(me, moveVel.x * dt * (sp - 1), moveVel.z * dt * (sp - 1), .5, me.y);
      if (admin && boost.jump && vy > 0 && !me.stuck) vy += 37 * dt;
    }
    if (playing && rules.ammo) for (let i = 1; i < 5; i++) if (own[i] && sid[i] >= 1 && sid[i] <= 7) mag[i] = WP[sid[i]].ms;
    if (window.POSSESS) POSSESS.step(baseUpdate, dt); else baseUpdate(dt);
    if (playing && mine.god && hp > 0 && !window.icDrive) hp = 100;
  };
  // Strength: the server multiplies hits on players and bots. Here the shown number follows, and walls and cars feel it too.
  const baseHit = hitObj, baseNumber = dn;
  hitObj = (r, p, dmg, pick) => {
    if (mine.power === 1) return baseHit(r, p, dmg, pick);
    if (r.type !== 'bot' && r.type !== 'netplayer') return baseHit(r, p, dmg * mine.power, pick);
    dn = (n, ...more) => baseNumber(Math.round(n * mine.power * 10) / 10, ...more);
    try { return baseHit(r, p, dmg, pick); } finally { dn = baseNumber; }
  };
  window.icSize = () => (mode === 'play' ? mine.size * rules.size : 1);
  const baseCamera = camera;
  camera = dt => {
    // While playing as another player the keys are theirs: they must not fly the own body away.
    if (mode === 'play' && !(window.POSSESS && POSSESS.remote)) {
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
  if (window.POSSESS) POSSESS.setup(() => ({ admin, super: superAdmin }), (action, extra) => new Promise(ok => { if (!sock || !sock.connected) return ok(null); const timer = setTimeout(() => ok(null), 6000); sock.emit('ctl:act', { action, ...extra }, a => { clearTimeout(timer); ok(a); }); }));
  const toggleFly = () => setFly(!flying());
  const togglePanel = on => { if (!admin || mode !== 'play') on = false; panel.hidden = !on; if (!on && panel.contains(document.activeElement)) document.activeElement.blur(); if (on) { document.exitPointerLock?.(); K = {}; down = false; build(); refresh(); } };
  openB.onclick = () => togglePanel(panel.hidden); flyB.onclick = toggleFly;
  document.addEventListener('keydown', e => {
    if (mode !== 'play' || e.repeat || (e.target && e.target.tagName === 'INPUT')) return;
    if (e.code === 'KeyL' && canFly()) toggleFly();
  });
  // 6 opens the panel, Esc closes it. Caught first, so Esc does not also open the settings.
  addEventListener('keydown', e => {
    if (mode !== 'play') return;
    if (e.code === 'Escape' && !panel.hidden) { e.stopImmediatePropagation(); e.preventDefault(); togglePanel(false); return; }
    if ((e.code !== 'Digit6' && e.code !== 'Numpad6') || !admin || (e.target && e.target.tagName === 'INPUT')) return;
    e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) togglePanel(panel.hidden);
  }, true);
  // Powers that only this browser needs to know about.
  const boost = { speed: 1, jump: false };
  let tab = 'me', painters = [], listBox = null, search = '', listKey = '';
  const open = new Set();
  const button = (box, label, fn, cls) => { const b = el('button', cls, label); b.type = 'button'; if (fn) b.onclick = fn; box.append(b); return b; };
  // A button that asks for a second press before doing something that cannot be undone.
  function careful(box, label, fn) {
    let timer = 0;
    const b = button(box, label, () => {
      if (!timer) { b.textContent = L('בטוח? לחץ שוב', 'Sure? Press again'); b.classList.add('sure'); timer = setTimeout(reset, 2500); }
      else { reset(); fn(); }
    }, 'bad');
    const reset = () => { clearTimeout(timer); timer = 0; b.textContent = label; b.classList.remove('sure'); };
    return b;
  }
  const grid = (box, cls = '') => { const g = el('div', 'g ' + cls); box.append(g); return g; };
  const title = (box, h, e) => box.append(el('h3', '', L(h, e)));
  function toggle(box, name, hint, isOn, press) {
    const b = button(box, '', press, 'sw'), words = el('span', '', name); words.append(el('small', '', hint)); b.append(words, el('i'));
    painters.push(() => { const on = !!isOn(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  function slider(box, name, min, max, step, read, write) {
    const row = el('div', 'row'), out = el('span'), input = el('input'); row.append(el('span', '', name), out);
    Object.assign(input, { type: 'range', min, max, step }); input.setAttribute('aria-label', name);
    const show = () => { out.textContent = 'x' + Number(input.value).toFixed(1); };
    input.oninput = show; input.onchange = () => write(Number(input.value)); box.append(row, input);
    painters.push(() => { if (document.activeElement !== input) { input.value = read(); show(); } });
  }
  // The server is told first, so it accepts the long jump.
  function warp(x, z) {
    if (mode !== 'play' || duelModeActive) return;
    if (window.DRIVE && DRIVE.mine) return toast(L('צא קודם מהרכב', 'Leave the car first'));
    sock.emit('ctl:act', { action: 'warp' }, r => {
      if (!r || !r.ok) { const err = $('ctlErr'); if (err) err.textContent = (r && r.error) || ''; return; }
      if (typeof BW !== 'undefined' && BW.jump) BW.jump(x, z);
      teleport({ x, z, y: gy(x, z, 380) + .5 });
    });
  }
  function meTab(box) {
    title(box, 'כוחות', 'POWERS');
    toggle(box, L('תעופה', 'Fly'), L('פעמיים רווח', 'Press Space twice'), () => flying(), () => setFly(!flying()));
    toggle(box, L('חסינות', 'God mode'), L('שום דבר לא פוגע בך', 'Nothing can hurt you'), () => mine.god, () => act('god'));
    toggle(box, L('בלתי נראה', 'Invisible'), L('אחרים לא רואים אותך', 'Others cannot see you'), () => mine.hidden, () => act('hide'));
    toggle(box, L('קפיצת על', 'Super jump'), L('קופצים גבוה פי שניים וחצי', 'Jump much higher'), () => boost.jump, () => { boost.jump = !boost.jump; paint(); });
    slider(box, L('כוח', 'Strength'), .5, 20, .5, () => mine.power, v => act('strength', { value: v }));
    title(box, 'גוף ותנועה', 'BODY AND MOVEMENT');
    slider(box, L('גובה', 'Height'), .4, 2.5, .1, () => mine.size, v => act('size', { value: v }));
    const sizes = grid(box, 'three');
    for (const [v, h, e] of [[.4, 'קטנטן', 'Tiny'], [1, 'רגיל', 'Normal'], [2.5, 'ענק', 'Giant']]) { const b = button(sizes, L(h, e), () => act('size', { value: v })); painters.push(() => b.classList.toggle('on', mine.size === v)); }
    slider(box, L('מהירות ריצה', 'Run speed'), 1, 3, .5, () => boost.speed, v => { boost.speed = v; });
    title(box, 'ציוד', 'SUPPLIES');
    const g = grid(box); button(g, L('ציוד מלא', 'Full gear'), () => act('gear')); button(g, L('רפא אותי', 'Heal me'), () => act('heal'));
    if (duelModeActive || !window.BIG) return;
    title(box, 'קפוץ למקום', 'TELEPORT');
    const places = grid(box);
    button(places, L('לסימון במפה', 'To my map marker'), () => marker ? warp(marker.x, marker.z) : toast(L('סמן קודם נקודה במפה (M)', 'Mark a spot on the map first (M)')));
    button(places, L('מרכז העיר', 'City centre'), () => warp(0, 200));
    button(places, L('פארק הגבעה', 'Hill park'), () => warp(BIG.PARK.x, BIG.PARK.z));
    button(places, L('חוף הים', 'Beach'), () => { const p = BIG.beaches[Math.floor(Math.random() * BIG.beaches.length)]; warp(p.x, p.z); });
    for (const v of BIG.villages) button(places, he() ? v.name : v.en, () => warp(v.x, v.z));
  }
  // Going into another body and back: flying and freezing go on from the new place, not from the old one.
  if (window.POSSESS) { POSSESS.warp = warp; POSSESS.moved = () => { botFly = false; frozenAt = null; flyAt = flying() ? me.clone() : null; paint(); }; }
  function matchTab(box) {
    const room = (id, value) => act(id, { scope: 'room', value });
    title(box, 'כיף לכולם', 'FUN FOR EVERYONE');
    const fun = grid(box);
    for (const [id, h, e] of [['loot', 'מטר ציוד', 'Loot rain'], ['fireworks', 'זיקוקים', 'Fireworks'], ['dance', 'כולם רוקדים', 'Everyone dance'], ['launch', 'שגר את כולם', 'Launch everyone']]) button(fun, L(h, e), () => room(id));
    title(box, 'מתנה לכל מי שבמשחק', 'GIFT EVERYONE IN THE MATCH'); giftRow(box, L('תן לכולם', 'Give to all'), { scope: 'room' });
    title(box, 'ניהול', 'MANAGE');
    const g = grid(box); button(g, L('רפא את כולם', 'Heal everyone'), () => room('heal')); careful(g, L('חסל את הבוטים', 'Remove bots'), () => room('bots'));
    title(box, 'הודעה לכולם', 'MESSAGE TO EVERYONE');
    const form = el('form'), input = el('input'); input.maxLength = 160; input.setAttribute('aria-label', L('הודעה לכולם', 'Message to everyone')); input.placeholder = L('כתוב כאן', 'Type here');
    form.append(input); button(form, L('שלח', 'Send')).type = 'submit'; form.onsubmit = e => { e.preventDefault(); if (input.value.trim()) room('message', input.value); input.value = ''; }; box.append(form);
  }
  function playersTab(box) {
    const input = el('input'); input.placeholder = L('חפש שחקן', 'Find a player'); input.setAttribute('aria-label', input.placeholder); input.value = search; input.style.marginTop = '14px';
    input.oninput = () => { search = input.value; listKey = ''; refresh(); };
    listBox = el('div'); box.append(input, listBox); listKey = '';
  }
  // Gifts from inside a match. The server only accepts them from an admin.
  const GIFTS = [['p500', '500 פנינים', '500 Pearls', { kbucks: 500 }], ['p2000', '2000 פנינים', '2000 Pearls', { kbucks: 2000 }], ['rabbit', 'ארנב נינג׳ה', 'Ninja Rabbit', { skins: ['rabbit'] }],
    ['chicken', 'תרנגול לוחם', 'Chicken Warrior', { skins: ['chicken'], dances: ['chicken'] }], ['all', 'כל הסקינים', 'All skins', { skins: ['rabbit', 'chicken'], dances: ['chicken'] }]];
  let giftPick = 'p500';
  function giftRow(box, label, extra) {
    const row = el('div', 'row gift'), pick = el('select'); pick.setAttribute('aria-label', L('מה לתת', 'What to give'));
    for (const [id, h, e] of GIFTS) { const o = el('option', '', L(h, e)); o.value = id; pick.append(o); }
    pick.value = giftPick; pick.onchange = () => { giftPick = pick.value; };
    const b = button(row, label, () => {
      b.disabled = true;
      sock.emit('ctl:act', { action: 'gift', ...extra, value: { ...GIFTS.find(g => g[0] === pick.value)[3], note: L('מאדמין במשחק', 'From an admin') } }, r => {
        b.disabled = false; const err = $('ctlErr'); if (err) err.textContent = (r && r.error) || '';
        if (r && r.ok) toast(L('המתנה נשלחה', 'GIFT SENT'));
      });
    });
    row.prepend(pick); box.append(row);
  }
  function playerCard(p) {
    const card = el('div', 'p'), top = el('div', 'row'), bar = el('div', 'hp'), fill = el('span');
    top.append(el('b', '', p.name + (p.bot ? L(' (בוט)', ' (bot)') : '') + (p.hidden && superAdmin ? L(' (בלתי נראה)', ' (invisible)') : '')), el('span', '', p.alive ? p.hp + ' HP' : L('הודח', 'out'))); fill.style.width = (p.alive ? cl(p.hp, 0, 100) : 0) + '%'; bar.append(fill); card.append(top, bar);
    const to = (a, value) => () => act(a, { ...(p.bot ? { bot: p.bot } : { uid: p.uid }), value });
    if (p.super) {
      const g = grid(card); button(g, L('קפוץ אליו', 'Go to'), to('goto')); card.append(el('p', '', L('סופר אדמין: כוחות לא משפיעים עליו', 'Super admin: powers do not work on them')));
      giftRow(card, L('תן מתנה', 'Give gift'), { uid: p.uid }); return card;
    }
    const quick = grid(card, 'three');
    button(quick, L('קפוץ אליו', 'Go to'), to('goto')); button(quick, L('הבא אליי', 'Bring'), to('bring'));
    button(quick, open.has(p.uid) ? L('פחות', 'Less') : L('עוד', 'More'), () => { open.has(p.uid) ? open.delete(p.uid) : open.add(p.uid); listKey = ''; refresh(); });
    if (superAdmin && window.POSSESS) { const take = grid(card); take.style.gridTemplateColumns = '1fr'; take.style.marginTop = '8px'; button(take, L('לשלוט בו', 'Play as them'), async () => { togglePanel(false); const bad = await POSSESS.control({ bot: p.bot, uid: p.uid, name: p.name }); if (bad) say(bad); else if (!TOUCH) requestGamePointerLock(); }); }
    if (!open.has(p.uid)) return card;
    if (p.bot) {
      const g = grid(card, 'three'); g.style.marginTop = '8px'; button(g, L('רפא', 'Heal'), to('heal')); button(g, p.frozen ? L('הפשר', 'Unfreeze') : L('הקפא', 'Freeze'), to('freeze'), p.frozen ? 'on' : ''); button(g, L('חסינות', 'God mode'), to('god'), p.god ? 'on' : '');
      button(g, L('בלתי נראה', 'Invisible'), to('hide'), p.hidden ? 'on' : ''); button(g, L('שגר', 'Launch'), to('launch')); button(g, L('הרקד', 'Dance'), to('dance', 'disco')); button(g, L('ענק', 'Giant'), to('size', 2.5)); button(g, L('קטנטן', 'Tiny'), to('size', .4)); button(g, L('גודל רגיל', 'Normal size'), to('size', 1)); careful(g, L('הדח', 'Eliminate'), to('kill')); return card;
    }
    giftRow(card, L('תן מתנה', 'Give gift'), { uid: p.uid });
    const more = grid(card, 'three'); more.style.marginTop = '8px';
    button(more, L('רפא', 'Heal'), to('heal')); button(more, p.frozen ? L('הפשר', 'Unfreeze') : L('הקפא', 'Freeze'), to('freeze'), p.frozen ? 'on' : ''); button(more, L('ציוד', 'Gear'), to('gear'));
    button(more, L('שגר', 'Launch'), to('launch')); button(more, L('הרקד', 'Dance'), to('dance', 'disco')); button(more, L('ענק', 'Giant'), to('size', 2.5));
    button(more, L('קטנטן', 'Tiny'), to('size', .4)); button(more, L('גודל רגיל', 'Normal size'), to('size', 1));
    careful(more, L('הדח', 'Eliminate'), to('kill')); careful(more, L('העף מהמשחק', 'Kick'), to('kick', L('הוצאת מהמשחק על ידי אדמין', 'An admin removed you')));
    return card;
  }
  function build() {
    panel.textContent = ''; panel.dir = he() ? 'rtl' : 'ltr'; painters = []; listBox = null;
    const head = el('header'), name = el('div'); name.append(el('h2', '', superAdmin ? L('פאנל סופר אדמין', 'SUPER ADMIN PANEL') : L('פאנל אדמין', 'ADMIN PANEL')), el('small', '', L('מקש 6 או Esc לסגירה', 'Press 6 or Esc to close')));
    head.append(name); button(head, L('סגור', 'Close'), () => togglePanel(false));
    const nav = el('nav'), body = el('div', 'body'), err = el('p'); err.id = 'ctlErr'; err.setAttribute('role', 'alert');
    for (const [id, h, e] of [['me', 'אני', 'Me'], ['match', 'כל המשחק', 'Match'], ['players', 'שחקנים', 'Players']])
      button(nav, L(h, e), () => { tab = id; build(); refresh(); }, tab === id ? 'on' : '');
    panel.append(head, nav, err, body);
    ({ me: meTab, match: matchTab, players: playersTab })[tab](body); paint();
  }
  function paint() {
    const playing = mode === 'play';
    bar.style.display = playing && (admin || rules.flyAll) ? 'flex' : 'none'; openB.style.display = admin ? '' : 'none'; const chatBox = $('partyChat'); if (chatBox) chatBox.classList.toggle('cmd', admin && playing);
    openB.textContent = TOUCH ? L('אדמין', 'ADMIN') : L('אדמין (6)', 'ADMIN (6)'); flyB.textContent = TOUCH ? L('עוף', 'FLY') : L('עוף (L)', 'FLY (L)'); flyB.classList.toggle('on', flying()); downB.style.display = TOUCH && flying() ? '' : 'none'; downB.textContent = L('רד', 'DOWN');
    if (!panel.hidden) for (const f of painters) f();
  }
  function refresh() {
    if (panel.hidden || !sock || tab !== 'players' || !listBox) return;
    sock.emit('ctl:act', { action: 'roster' }, r => {
      if (!r || !r.ok || panel.hidden || !listBox) return;
      const mineAt = r.players.find(p => p.uid === r.me) || { x: 0, z: 0 }, others = [...r.players.filter(p => p.uid && p.uid !== r.me), ...(r.super ? r.bots.filter(b => b.alive).map(b => ({ ...b, bot: b.id, uid: b.id, d: Math.hypot(b.x - mineAt.x, b.z - mineAt.z) })).sort((a, b) => a.d - b.d) : [])], found = others.filter(p => p.name.toLowerCase().includes(search.trim().toLowerCase()));
      const key = JSON.stringify([others.length, found.map(p => [p.uid, p.name, p.hp, p.alive, p.frozen, p.super, p.hidden, p.god, open.has(p.uid)])]);
      if (listKey === key) return; listKey = key; listBox.textContent = '';
      if (!found.length) listBox.append(el('p', 'none', others.length ? L('לא נמצא שחקן בשם הזה', 'No player by that name') : L('אין כאן עוד שחקנים אמיתיים, רק בוטים', 'Only bots here right now')));
      for (const p of found.slice(0, 40)) listBox.append(playerCard(p));
    });
  }

  // ---- connection ----
  const device = (() => { let d = ls.g('ic_device_v1'); if (!/^[a-f0-9]{32}$/.test(d || '')) { d = rnd(); ls.s('ic_device_v1', d); } return d; })();
  // The game was updated while this page was open: offer a refresh, but never during a match.
  let pageBuild = '', stale = false, offered = false;
  function offerRefresh() {
    if (!stale || offered || giftOpen || mode !== 'lobby' || $('matchWaitScreen').classList.contains('show')) return;
    offered = true;
    const { b } = cover(L('יש עדכון למשחק', 'THE GAME WAS UPDATED'), L('צריך לרענן כדי לראות את הסקינים והדברים החדשים', 'Refresh to see the new skins and features'), L('רענון', 'REFRESH'));
    b.onclick = () => location.reload();
  }
  let sent = '';
  function hello(force) {
    if (!sock || !sock.connected || !acct) return;
    const u = users()[acct]; if (!u) return;
    const data = { device, name: u.name, profile: { kbucks: u.kbucks, level: CF.levelFor(u.xp), wins: u.wins, elims: u.elims, skins: u.ownedSkins, skin: u.skin } }, key = JSON.stringify(data);
    if (!force && key === sent) return; sent = key; sock.emit('hello', data);
  }
  window.icControl = s => {
    if (sock) return; sock = s;
    s.on('connect', () => hello(true)); s.on('ctl:badges', BADGE.set);
    s.on('build', id => { if (!pageBuild) pageBuild = id; else if (id !== pageBuild) stale = true; });
    s.on('ctl:settings', d => { for (const k of Object.keys(rules)) if (d && typeof d[k] === typeof rules[k]) rules[k] = d[k]; sky.className = rules.sky; if (!rules.flyAll) freeFly = false; paint(); });
    s.on('ctl:you', d => { const was = admin, wasSuper = superAdmin; admin = !!(d && d.admin); superAdmin = admin && !!d.super; window.icSeeHidden = superAdmin;
      if (superAdmin && !wasSuper) say(L('קיבלת סופר אדמין! כוחות של אחרים לא משפיעים עליך, היריות שלך עוברות חסינות, ואתה רואה שחקנים בלתי נראים', 'You are a super admin now! Other powers do not affect you, your shots go through god mode, and you see invisible players'));
      else if (admin && !was) say(L('קיבלת פאנל אדמין! במשחק לחץ 6. לתעופה לחץ פעמיים על רווח', 'You are an admin now! Press 6 in a match. Press Space twice to fly')); if (!admin) panel.hidden = true; paint(); });
    s.on('ctl:fx', d => { for (const k of Object.keys(mine)) if (d && typeof d[k] === typeof mine[k]) mine[k] = d[k]; if (mine.frozen) toast(L('הוקפאת', 'FROZEN')); paint(); });
    s.on('ctl:say', d => say(String(d && d.message || '')));
    s.on('ctl:gift', list => { if (!acct || !users()[acct]) return; for (const g of Array.isArray(list) ? list : []) { if (applyGift(g)) waiting.push(g); s.emit('ctl:giftOk', g.id); } hello(); if (waiting.length && mode === 'play') say(L('קיבלת מתנה! היא מחכה לך בלובי', 'You got a gift! It is waiting in the lobby')); showGifts(); });
    s.on('ctl:kick', d => { $('matchWaitScreen').classList.remove('show'); if (mode !== 'lobby') $('quickExit').onclick(); togglePanel(false); cover(d && d.soft ? L('המשחק הסתיים', 'MATCH ENDED') : L('הוצאת מהמשחק', 'YOU WERE REMOVED'), String(d && d.message || ''), L('חזרה ללובי', 'BACK TO LOBBY')); });
    if (window.POSSESS) POSSESS.attach(s);
    s.on('ctl:watch', watched); s.on('ctl:input', d => { input(d); if (seen.control && document.hidden && mode === 'play') quiet.ask(); }); s.on('disconnect', () => watched(null));
    s.on('ctl:launch', launch); s.on('ctl:teleport', teleport); s.on('ctl:fireworks', fireworks); s.on('ctl:gear', gear);
    s.on('ctl:dance', d => { if (mode === 'play') { activeDance = d.id; danceUntil = ck() + 7; } });
    s.on('matchStarted', () => { Object.assign(mine, { frozen: false, god: false, hidden: false, fly: false, size: 1, power: 1 }); freeFly = false; flyAt = frozenAt = null; boost.speed = 1; boost.jump = false; for (const m of MD) m.fs = Math.max(.0001, rules.storm); paint(); });
  };
  if (window.icConnect) window.icConnect();
  setInterval(() => { hello(); const now = mode === 'play'; if (now !== inMatch) { inMatch = now; if (!now) { panel.hidden = true; } paint(); } showGifts(); offerRefresh(); refresh(); }, 1000);
})();
