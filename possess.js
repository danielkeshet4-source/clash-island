// CLASH ISLAND super admin: playing as a bot or as another player, powers on bots, and commands typed after "/".
// The server checks every one of these again; this file only shows them and reads the keys.
window.POSSESS = (() => {
  'use strict';
  const he = () => quickLanguage === 'he', L = (h, e) => (he() ? h : e);
  let sock = null, rights = () => ({ admin: false, super: false }), send = () => {};
  const el = (tag, id) => { const n = document.createElement(tag); if (id) n.id = id; return n; };
  const css = el('style'); css.textContent = `
/* The game's own canvas has z-index 1, so the film needs it too: it comes later in the page and lies over it, under the buttons. */
#ctlFilm{position:fixed;inset:0;z-index:1;width:100%;height:100%;object-fit:contain;background:#050a1c;pointer-events:none}#ctlFilm.ctlFilmWide{object-fit:cover}#ctlFilm[hidden]{display:none}
body.ctlFilm .feelName:not(.own),body.ctlFilm .feelMark,body.ctlBars .feelName{visibility:hidden}body.ctlFilm #slots *{transition:none!important}
#ctlBody{position:fixed;left:50%;top:calc(58px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:2147483014;display:flex;align-items:center;gap:12px;box-sizing:border-box;width:max-content;max-width:92vw;background:#0b3447;color:#fff;font:700 15px Rubik,sans-serif;padding:8px 14px;border-radius:12px;border:2px solid #5ff2ff}#ctlBody[hidden]{display:none}
#ctlBody button{font:800 14px Rubik,sans-serif;background:#ffd23f;color:#132238;border:0;border-radius:8px;min-height:40px;padding:0 14px;cursor:pointer}
@media(max-height:500px){#ctlBody{font-size:13px;padding:5px 10px}}
#ctlHints{display:flex;flex-wrap:wrap;gap:5px;pointer-events:auto;max-height:100px;overflow:auto;direction:ltr}#ctlHints:empty{display:none}
#ctlHints button{border:1px solid #ffffff44;border-radius:7px;background:rgba(8,14,34,.92);color:#fff;font:700 12px Rubik,sans-serif;padding:6px 9px;min-height:32px;cursor:pointer}#ctlHints button:first-child{border-color:#ffd23f}`;
  document.head.append(css);
  const film = el('canvas', 'ctlFilm'), pen = film.getContext('2d'); film.hidden = true; $('gl').after(film);
  const bar = el('div', 'ctlBody'), barText = el('span'), barBack = el('button'); bar.hidden = true; barBack.type = 'button'; bar.append(barText, barBack); document.body.append(bar);
  for (const type of ['pointerdown', 'mousedown', 'touchstart', 'click']) bar.addEventListener(type, e => e.stopPropagation());
  barBack.onclick = () => release();

  // ---------- being a bot ----------
  // The page's own player simply becomes the bot: same walking, shooting and picking up. The real body waits where it stood.
  let body = null; // { b, keep }
  const lists = ['own', 'sid', 'rar', 'mag', 'res', 'ammoStock', 'backpack', 'mats'];
  const read = () => ({ own, sid, rar, mag, res, ammoStock, backpack, mats });
  function write(v) { own = v.own; sid = v.sid; rar = v.rar; mag = v.mag; res = v.res; ammoStock = v.ammoStock; backpack = v.backpack; mats = v.mats; }
  const still = () => { K = {}; jp = {}; down = false; ads = false; sprintActive = false; bm = false; vy = 0; moveVel.x = moveVel.z = 0; healT = 0; rlT = 0; fireCd = .2; };
  function move(x, y, z) { if (typeof BW !== 'undefined' && BW.jump && !duelModeActive) BW.jump(x, z); me.set(x, y, z); meG.position.copy(me); if (ph !== 'ground') { ph = 'ground'; glider.visible = false; } }
  // Your own body stays in the world while you are a bot. For another player it stands there anyway: their page draws you.
  let stand = null;
  function leaveBody(at) {
    stand = bunnyPlayer(); setAvatarSkin(stand, skin); setAvatarNameTag(stand, (users()[acct] || {}).name || 'PLAYER'); stand.position.set(at.x, at.y, at.z); stand.rotation.y = at.yaw; stand.visible = true; BADGE.body(stand, 'me');
    stand.userData.weapon = Number(sid[wi]); scene.add(stand); T.push(stand);
  }
  function takeBody() { if (!stand) return; scene.remove(stand); AVATARS.delete(stand); const i = T.indexOf(stand); if (i >= 0) T.splice(i, 1); stand = null; }
  function enter(b, info) {
    const now = read(), keep = { x: me.x, y: me.y, z: me.z, yaw, pitch, hp, wi, lists: Object.fromEntries(lists.map(k => [k, now[k].slice()])) };
    still(); takeBody(); leaveBody(keep); body = { b, keep, hp: b.hp };
    const id = Number(info.weaponId) || 1, tier = Number(info.weaponTier) || 0;
    write({ own: [1, 1, 0, 0, 0], sid: [0, id, -1, -1, -1], rar: [0, tier, 0, 0, 0], mag: [0, WP[id].ms, 0, 0, 0], res: [0, WP[id].ms * 6, 0, 0, 0], ammoStock: Array(8).fill(0), backpack: Array(15).fill(null), mats: [0, 0, 0] });
    wi = 1; window.icDrive = b.id; yaw = b.m.rotation.y; pitch = 0; hp = cl(Number(b.hp) || 100, 1, 100);
    move(b.m.position.x, b.m.position.y, b.m.position.z); setAvatarSkin(meG, b.m.userData.skinId); if (POSSESS.moved) POSSESS.moved();
    show(b.name || 'BOT');
  }
  // tell: false when the server already knows (the bot is out, or the match ended).
  function exit(tell = true) {
    if (!body) return;
    if (window.DRIVE && DRIVE.mine) { DRIVE.exit(); DRIVE.quit(); } // otherwise the car would keep the own body in its seat
    const { b, keep } = body; body = null; window.icDrive = null; takeBody();
    if (tell) send('release', {});
    b.m.visible = true; b.last = null; b.drv = null; hide();
    if (mode !== 'play') return;
    still(); setAvatarSkin(meG, skin);
    if (!b.dead && !bots.includes(b)) return; // a new round began: everyone already has a new place and new weapons
    write(keep.lists); wi = keep.wi; hp = keep.hp; yaw = keep.yaw; pitch = keep.pitch; move(keep.x, keep.y, keep.z); if (POSSESS.moved) POSSESS.moved();
  }

  // ---------- being another player: their picture comes here, the keys go there ----------
  let far = null; // { uid, name, view }
  const PLAY = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyR', 'KeyQ', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyG', 'KeyT', 'F5', 'Space', 'ShiftLeft', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5']);
  const CODE = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', e: 'KeyE', r: 'KeyR', ' ': 'Space' }, held = new Set(), taps = new Map();
  // The film from the player's page.
  const known = window.VideoDecoder ? Promise.all(['avc1.42E01F', 'vp8'].map(codec => VideoDecoder.isConfigSupported({ codec, optimizeForLatency: true }).then(r => (r.supported ? codec : ''), () => ''))).then(l => l.filter(Boolean)) : Promise.resolve([]);
  let dec = null, waitKey = true, ask = '', fails = 0;
  function closeDec() { if (dec) try { dec.d.close(); } catch (e) { /* already closed */ } dec = null; waitKey = true; }
  function draw(p, w, h) { if (film.width !== w || film.height !== h) { film.width = w; film.height = h; } pen.drawImage(p, 0, 0, w, h); far.at = performance.now(); }
  function broken() { closeDec(); ask = ++fails > 4 ? 'plain' : 'fresh'; }
  function play(d) {
    if (waitKey && !d.key) { if (!ask) ask = 'fresh'; return; }
    if (!dec || dec.codec !== d.codec) {
      closeDec(); const one = { codec: d.codec };
      one.d = new VideoDecoder({ output(p) { if (far && dec === one) draw(p, p.displayWidth, p.displayHeight); p.close(); }, error() { if (dec === one) { dec = null; broken(); } } });
      one.d.configure({ codec: d.codec, optimizeForLatency: true }); dec = one;
    }
    waitKey = false; dec.d.decode(new EncodedVideoChunk({ type: d.key ? 'key' : 'delta', timestamp: d.t, data: d.video }));
  }
  let last = { yaw: 0, pitch: 0 }, turnX = 0, turnY = 0, sentAt = 0, busy = false;
  function look(uid, name) {
    still(); held.clear(); taps.clear(); closeDec(); ask = ''; fails = 0; far = { uid, name, view: null, at: 0, since: performance.now(), hp, bm, wi, spot: me.clone() }; last = { yaw, pitch }; turnX = turnY = 0;
    pen.clearRect(0, 0, film.width, film.height); film.hidden = false; document.body.classList.add('ctlFilm'); show(name);
  }
  function leave(tell = true) {
    if (!far) return; yaw = last.yaw; pitch = last.pitch; hp = far.hp; bm = far.bm; wi = far.wi; me.copy(far.spot); meG.position.copy(me); vy = 0; far = null; document.body.classList.remove('ctlBars'); closeDec(); mapRefresh = 0;
    $('el').textContent = elims; $('al').textContent = String((window.icNetAliveHumanCount || 1) + bots.length); $('dmg').style.opacity = 0; $('vig').style.opacity = 0;
    held.clear(); still(); film.hidden = true; document.body.classList.remove('ctlFilm'); hide(); if (tell) send('release', {}); if (POSSESS.moved) POSSESS.moved(); }
  addEventListener('keydown', e => {
    if (mode !== 'play' || !body && !far || window.icChatOpen || e.target && e.target.tagName === 'INPUT') return;
    if (e.code === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); release(); return; }
    if (far && PLAY.has(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { held.add(e.code); taps.set(e.code, performance.now() + 120); } }
  }, true);
  // The weapon keys on the screen, and the mouse wheel, choose among the other player's weapons.
  const tap = code => taps.set(code, performance.now() + 130);
  $('slots').addEventListener('pointerdown', e => { if (!far) return; e.preventDefault(); e.stopImmediatePropagation(); const i = [...$('slots').children].findIndex(d => d.contains(e.target)); if (i >= 0) tap('Digit' + (i + 1)); }, true);
  addEventListener('wheel', e => { if (!far || mode !== 'play' || !document.pointerLockElement) return; e.stopImmediatePropagation(); const g = far.view && far.view.guns || []; for (let i = 1, n = far.view ? far.view.slot : 0; i < 5; i++) { n = (n + (e.deltaY > 0 ? 1 : 4)) % 5; if (g[n]) { tap('Digit' + (n + 1)); break; } } }, { capture: true, passive: true });
  addEventListener('keyup', e => { held.delete(e.code); }, true);
  addEventListener('blur', () => held.clear());
  async function frame(d) {
    if (!far || !d || d.uid !== far.uid) return; far.view = d.view || far.view;
    if (d.video) { try { play(d); } catch (e) { broken(); } return; }
    if (d.image && !busy) { busy = true; try { const p = await createImageBitmap(new Blob([d.image], { type: 'image/jpeg' })); if (far) draw(p, p.width, p.height); p.close(); } catch (e) { /* a broken picture is skipped */ } busy = false; }
  }
  // Runs before the game's own step. Whatever was pressed is taken away from this page's character and sent on.
  function before() {
    if (mode !== 'play') { if (body) exit(false); if (far) leave(false); return; }
    if (body) { if (body.b.dead || !bots.includes(body.b)) { if (body.b.dead) toast(L('הבוט הודח', 'THE BOT IS OUT')); exit(); } else { const h = cl(Number(body.b.hp) || 0, 1, 100); if (h < body.hp) dmgT = .28; body.hp = hp = h; } }
    if (!far) return;
    turnX += (last.yaw - yaw) / .0025; turnY += (last.pitch - pitch) / .0025; yaw = last.yaw; pitch = last.pitch;
    const now = performance.now(), keys = new Set(held); for (const [k, until] of taps) if (until > now) keys.add(k); else taps.delete(k);
    for (const k in CODE) if (K[k]) keys.add(CODE[k]);
    if (bm !== far.bm) { bm = far.bm; tap('KeyQ'); }
    if (now - sentAt > 33 && sock) { sentAt = now; sock.emit('ctl:drive', { keys: [...keys], fire: down, aim: ads, run: sprintActive, dx: Math.round(turnX), dy: Math.round(turnY), ...(ask ? { [ask]: true } : {}) }); turnX = turnY = 0; ask = ''; }
    return { K, down, ads, sprintActive };
  }
  function after(was) { if (was && far) { K = was.K; down = was.down; ads = was.ads; sprintActive = was.sprintActive; } }
  // What is around the picture is the other player's too: health, weapons, ammunition, materials and the map.
  function mirror(map) {
    const v = far.view, h = v && v.hud; if (!h) return;
    for (const k in h.text) if ($(k).textContent !== h.text[k]) $(k).textContent = h.text[k];
    $('hpb').style.width = v.hp + '%'; $('hpb').style.background = v.hp < 30 ? '#ff4d4d' : v.hp < 60 ? '#ffd23f' : ''; $('hpt').textContent = v.hp;
    [...$('slots').children].forEach((d, i) => { const g = v.guns[i]; d.classList.toggle('on', !h.build && v.slot === i); d.style.opacity = g ? 1 : .3; d.childNodes[1].textContent = g || 'EMPTY'; d.style.setProperty('--rc', g && i && RC[h.rar[i]] !== undefined ? '#' + RC[h.rar[i]].toString(16).padStart(6, '0') : '#888'); });
    [...$('bp').children].forEach((d, i) => d.classList.toggle('on', h.build && h.piece === i)); [0, 1, 2].forEach(i => $('m' + i).classList.toggle('on', h.mat === i));
    $('sprintFill').style.width = h.sprint + '%'; $('cbar').style.display = h.open > 0 ? 'block' : 'none'; $('cbar').firstChild.style.width = h.open + '%';
    $('dmg').style.opacity = h.hurt; $('vig').style.opacity = h.wet ? 1 : 0; $('scope').style.display = h.scope === 1 ? 'block' : 'none'; $('scope2').style.display = h.scope === 2 ? 'block' : 'none'; $('cross').classList.toggle('off', h.scope > 0);
    if (map) { const x = me.x, z = me.z, turned = yaw, own = marker; me.x = h.x; me.z = h.z; yaw = h.yaw; marker = null; try { mini(); } finally { me.x = x; me.z = z; yaw = turned; marker = own; } }
  }
  // The own body waits exactly where it was left. Only a real move (a new round, a teleport) gives it a new place.
  function hold() { if (me.distanceTo(far.spot) > 12) far.spot.copy(me); else me.copy(far.spot); moveVel.x = moveVel.z = vy = 0; /* a body left in the air stays there */ meG.position.copy(me); }
  // This page's camera goes to the other player's eyes, so what is written over the picture sits in the right place.
  function aim() {
    const c = far && far.view && far.view.hud && far.view.hud.cam; if (!c) return;
    const own = innerWidth / innerHeight, off = own / c[8], full = off > .6 && off < 1.7;
    film.classList.toggle('ctlFilmWide', full); document.body.classList.toggle('ctlBars', !full);
    cam.position.set(c[0], c[1], c[2]); cam.quaternion.set(c[3], c[4], c[5], c[6]); cam.fov = full && off > 1 ? Math.atan(Math.tan(c[7] * Math.PI / 360) / off) * 360 / Math.PI : c[7]; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  function step(base, dt) {
    const was = before(), map = mapRefresh; if (was) { K = {}; jp = {}; down = false; ads = false; }
    base(dt); after(was); if (far) { hp = far.hp; hold(); mirror(mapRefresh > map); }
    if (stand) { anim(stand, 0, 'ground'); poseWeaponHolder(stand, stand.userData.weapon, 0, false, 0, dt, 0); }
    if (far) {
      const quiet = performance.now() - Math.max(far.at, far.since) > 3000;
      const says = quiet ? L('לא מגיעה תמונה מ', 'No picture from ') + far.name + L('. הוא צריך לרענן את המשחק', '. They need to refresh the game') : far.at ? L('אתה משחק בתור ', 'Playing as ') + far.name : L('מתחבר למסך של ', 'Connecting to ') + far.name;
      if (barText.textContent !== says) barText.textContent = says;
    }
    for (const b of bots) if (b.fx && b.fx.hidden && !(body && body.b === b)) { b.m.visible = !!window.icSeeHidden; if (window.icGhost) icGhost(b.m, true); }
  }
  function show(name) { barText.textContent = L('אתה משחק בתור ', 'Playing as ') + name; barBack.textContent = L('לחזור לגוף שלי', 'Back to my body') + (TOUCH ? '' : ' (Backspace)'); bar.dir = he() ? 'rtl' : 'ltr'; bar.hidden = false; }
  function hide() { bar.hidden = true; }
  function release() { if (body) exit(); else if (far) leave(); }

  // ---------- bots that are not thinking for themselves right now ----------
  window.icBotHeld = (b, dt) => {
    const p = b.m.position, near = Math.hypot(p.x - me.x, p.z - me.z) < 260;
    if (body && body.b === b) { b.air = null; p.copy(me); b.m.rotation.y = yaw; b.m.visible = false; b.goal = null; return true; }
    const d = b.drv;
    if (d && performance.now() - d.at < 4000) {
      const k = 1 - Math.exp(-dt * 14); if (Math.hypot(d.x - p.x, d.z - p.z) > 40) p.set(d.x, d.y, d.z);
      p.x += (d.x - p.x) * k; p.y += (d.y - p.y) * k; p.z += (d.z - p.z) * k; b.m.rotation.y += Math.atan2(Math.sin(d.yaw - b.m.rotation.y), Math.cos(d.yaw - b.m.rotation.y)) * k;
      if (b.air) { b.air = null; if (b.kite) b.kite.visible = false; b.m.rotation.x = 0; } b.m.visible = near || !!M.training || duelModeActive; b.last = null; b.goal = null;
      b.m.userData.dance = d.dance || ''; if (near) { anim(b.m, d.speed, d.phase); b.shootKick = Math.max(0, (b.shootKick || 0) - dt * 8.5); poseWeaponHolder(b.m, b.weaponId, d.pitch, d.aiming, b.shootKick, dt, d.speed); }
      return true;
    }
    const dancing = b.danceUntil > performance.now(), frozen = b.fx && b.fx.frozen;
    if (!dancing && b.m.userData.dance) b.m.userData.dance = '';
    if (!dancing && !frozen || b.air) return false;
    if (window.icNetActive && !window.icNetIsHost() && b.net) { const k = 1 - Math.exp(-dt * 10); p.x += (b.net.x - p.x) * k; p.y += (b.net.y - p.y) * k; p.z += (b.net.z - p.z) * k; }
    if (dancing) b.m.userData.dance = b.dancing; if (near) anim(b.m, 0, 'ground'); b.last = null; return true;
  };
  const bot = id => bots.find(b => b.id === id);
  function attach(s) {
    sock = s;
    s.on('ctl:bot', d => {
      const b = bot(d && d.id); if (!b) return; const was = b.fx || {}; b.fx = d; b.m.scale.setScalar(cl(Number(d.size) || 1, .3, 4));
      if (was.hidden && !d.hidden) { b.m.visible = true; if (window.icGhost) icGhost(b.m, false); }
      if (d.driver === '') { b.drv = null; b.last = null; if (body && body.b === b) exit(false); }
    });
    s.on('ctl:botState', d => { const b = bot(d && d.id); if (b && !(body && body.b === b)) b.drv = { ...d, at: performance.now() }; });
    s.on('ctl:botDance', d => { const b = bot(d && d.id); if (b) { b.dancing = d.dance; b.danceUntil = performance.now() + 7000; } });
    s.on('ctl:botMove', d => {
      const b = bot(d && d.id); if (!b) return; const g = duelModeActive ? 0 : gy(d.x, d.z, d.y + 1);
      if (!d.fall || M.training || duelModeActive || !b.kite) { b.m.position.set(d.x, Math.max(g, d.fall ? g : d.y), d.z); b.air = null; if (b.kite) b.kite.visible = false; b.m.rotation.x = 0; }
      else { b.m.position.set(d.x, d.y, d.z); b.air = { state: 'glide', to: null }; b.kite.visible = true; }
      b.last = null; b.goal = null; b.net = null;
    });
    s.on('frame', (d, got) => { if (typeof got === 'function') got(); frame(d); }); // "got it" lets the other page send the next pictures
    s.on('watch', d => { if (far && d && !d.control) { leave(false); if (d.why) toast(d.why); } });
    s.on('disconnect', () => { if (body) exit(false); if (far) leave(false); });
  }

  // ---------- take over ----------
  async function control(t) {
    if (t.bot) {
      const b = bot(t.bot); if (!b) return L('הבוט כבר לא במשחק.', 'That bot is out.');
      if (b.air) return L('הבוט עוד באוויר. אפשר לשלוט בו כשינחת.', 'That bot is still in the air. Wait until it lands.');
    }
    if (window.DRIVE && DRIVE.mine) return L('צא קודם מהרכב.', 'Leave the car first.');
    if (ph !== 'ground') return L('אפשר לקחת שליטה רק אחרי שנוחתים.', 'Land first.');
    if (body || far) { release(); await new Promise(r => setTimeout(r, 150)); }
    const r = await send('control', t.bot ? { bot: t.bot } : { uid: t.uid, codecs: await known }); if (!r || !r.ok) return (r && r.error) || L('אין תשובה מהשרת.', 'No answer from the server.');
    if (t.bot) { const b = bot(t.bot); if (!b || b.dead) { send('release', {}); return L('הבוט כבר לא במשחק.', 'That bot is out.'); } enter(b, r.bot || {}); } else look(t.uid, t.name);
    return '';
  }

  // ---------- commands ----------
  // name: [who, super only, Hebrew, English]. who: '' none, 'n' a name is needed, 'o' a name is optional.
  const CMD = {
    help: ['', 0, 'כל הפקודות', 'All commands'], tp: ['n', 0, 'להשתגר למישהו', 'Teleport to somebody'], bring: ['n', 0, 'להביא אליך', 'Bring to you'], control: ['n', 1, 'לשלוט במישהו', 'Play as somebody'], release: ['', 0, 'לחזור לגוף שלך', 'Back to your body'],
    kill: ['n', 0, 'להדיח', 'Eliminate'], heal: ['o', 0, 'לרפא', 'Heal'], freeze: ['n', 0, 'להקפיא או להפשיר', 'Freeze or unfreeze'], god: ['o', 0, 'חסינות', 'God mode'], hide: ['o', 0, 'בלתי נראה', 'Invisible'], fly: ['o', 0, 'תעופה', 'Fly'],
    launch: ['n', 0, 'לשגר לשמיים', 'Launch'], dance: ['n', 0, 'להרקיד', 'Make dance'], size: ['o', 0, 'גודל, למשל /size 2', 'Size, like /size 2'], strength: ['o', 0, 'כמה חזק פוגעים, למשל /strength 5', 'How hard you hit, like /strength 5'], gear: ['o', 0, 'ציוד מלא', 'Full gear'], kick: ['n', 0, 'להוציא מהמשחק', 'Kick'], say: ['', 0, 'הודעה לכל המשחק', 'Message to everyone']
  };
  const ALSO = { take: 'control', play: 'control', back: 'release', teleport: 'tp', goto: 'tp', invisible: 'hide', vanish: 'hide', power: 'strength', str: 'strength', damage: 'strength', 'כוח': 'strength', 'חוזק': 'strength' };
  // Typed with a Hebrew keyboard: the same keys, as English letters.
  const HEB = Object.fromEntries([...'שנבגקכעיןחלךצמםפ/רדאוה\'סטז'].map((c, i) => [c, 'abcdefghijklmnopqrstuvwxyz'[i]]));
  const plain = s => [...s].map(c => HEB[c] || c).join('').toLowerCase();
  let people = [], askedAt = 0;
  async function crowd(fresh) {
    if (!fresh && performance.now() - askedAt < 1500) return people; askedAt = performance.now();
    const r = await send('roster', {}); if (!r || !r.ok) return people;
    const mine = r.players.find(p => p.uid === r.me);
    people = r.players.filter(p => p.uid && p.uid !== r.me && p.alive).map(p => ({ name: p.name, uid: p.uid }));
    if (rights().super) people.push(...r.bots.filter(b => b.alive).map(b => ({ name: b.name, bot: b.id, d: mine ? Math.hypot(b.x - mine.x, b.z - mine.z) : 0 })).sort((a, b) => a.d - b.d));
    return people;
  }
  function find(text) { const tries = [text.toLowerCase(), plain(text)]; for (const q of tries) { const one = people.filter(p => p.name.toLowerCase() === q); if (one.length) return one; } for (const q of tries) { const some = people.filter(p => p.name.toLowerCase().startsWith(q)); if (some.length) return some; } return people.filter(p => tries.some(q => p.name.toLowerCase().includes(q))); }
  const nameOf = w => { const k = CMD[w.toLowerCase()] || ALSO[w.toLowerCase()] ? w.toLowerCase() : plain(w); return ALSO[k] || k; };
  const mayUse = k => CMD[k] && (rights().super || !CMD[k][1]);
  const isCommand = text => text.startsWith('/') && rights().admin && mode === 'play';
  async function run(text, line) {
    const out = m => m && line('/', m), words = text.slice(1).trim().split(/\s+/).filter(Boolean), k = nameOf(words.shift() || 'help');
    if (k === 'help') return out(Object.keys(CMD).filter(mayUse).map(c => '/' + c).join('  '));
    if (!CMD[k]) return out(L('אין פקודה כזאת. כתוב /help', 'No such command. Try /help'));
    if (!mayUse(k)) return out(L('הפקודה הזאת רק לסופר אדמין.', 'That command is for super admins.'));
    if (k === 'release') { if (body || far) release(); else out(L('אתה כבר בגוף שלך.', 'You are already in your own body.')); return; }
    const say = r => out(r && r.ok ? '✓ /' + k + (k === 'strength' && r.fx ? L(': הפגיעות חזקות פי ', ': hits are times ') + r.fx.power : '') : (r && r.error) || L('אין תשובה מהשרת.', 'No answer from the server.'));
    if (k === 'say') return words.length ? say(await send('message', { scope: 'room', value: words.join(' ') })) : out(L('כתוב מה להגיד.', 'Write what to say.'));
    if (k === 'tp' && words.length === 2 && words.every(w => Number.isFinite(Number(w)))) { const warp = POSSESS.warp; if (warp) warp(cl(Number(words[0]), -2000, 2000), cl(Number(words[1]), -2000, 2000)); return out('✓ /tp'); }
    let value; if (k === 'size' || k === 'strength') { const i = words.findIndex(w => Number.isFinite(Number(w))); if (i < 0) return out(k === 'size' ? L('כתוב גודל, למשל /size 2', 'Write a size, like /size 2') : L('כתוב כמה חזק, מ-0.1 עד 20. למשל /strength 5. רגיל זה 1.', 'Write how strong, 0.1 to 20, like /strength 5. Normal is 1.')); value = Number(words.splice(i, 1)[0]); }
    // "/tp Dana me" brings Dana here.
    let action = { tp: 'goto' }[k] || k; if (k === 'tp' && words.length > 1 && ['me', 'אני'].includes(words[words.length - 1].toLowerCase())) { words.pop(); action = 'bring'; }
    const who = words.join(' '), whole = plain(who);
    if (['all', 'everyone'].includes(whole) || who === 'כולם') { if (!['heal', 'launch', 'dance'].includes(k)) return out(L('את זה אפשר רק על שחקן אחד.', 'That works on one player only.')); return say(await send(k, { scope: 'room' })); }
    if (k === 'kill' && ['bots'].includes(whole)) return say(await send('bots', { scope: 'room' }));
    if (!who || whole === 'me' || who === 'אני') {
      if (CMD[k][0] === 'n') return out(L('כתוב שם, למשל ', 'Write a name, like ') + '/' + k + ' Dana');
      if ((k === 'heal' || k === 'size') && body) return say(await send(k, { bot: body.b.id, value }));
      return say(await send(k, { value }));
    }
    await crowd(true); const list = find(who);
    if (!list.length) return out(L('לא מצאתי במשחק את ', 'Nobody here is called ') + who);
    if (list.length > 1 && list[0].name.toLowerCase() !== who.toLowerCase()) return out(L('יש כמה כאלה: ', 'More than one: ') + list.slice(0, 5).map(p => p.name).join(', '));
    const t = list[0]; if (k === 'control') { const bad = await control(t); return out(bad || '✓ ' + t.name); }
    if (t.bot && k === 'strength') return out(L('את זה אפשר רק על שחקנים.', 'That works on players only.'));
    say(await send(action, { ...(t.bot ? { bot: t.bot } : { uid: t.uid }), value }));
  }
  // What can come next, to press or to finish with Tab.
  function hints(text) {
    if (!isCommand(text)) return []; const bits = text.slice(1).split(/\s+/);
    if (bits.length < 2) { const q = bits[0].toLowerCase(), p = plain(bits[0]); return Object.keys(CMD).filter(k => mayUse(k) && (k.startsWith(q) || k.startsWith(p))).map(k => ({ label: '/' + k + ' · ' + (he() ? CMD[k][2] : CMD[k][3]), text: '/' + k + (CMD[k][0] || k === 'say' ? ' ' : ''), run: !CMD[k][0] && k !== 'say' })); }
    const k = nameOf(bits[0]); if (!CMD[k] || !CMD[k][0]) return [];
    crowd(false); const q = bits[bits.length - 1], lead = '/' + [k, ...bits.slice(1, -1)].join(' '); if (k === 'size' && bits.length === 2) return [.4, 1, 2, 4].map(n => ({ label: String(n), text: '/size ' + n, run: false }));
    if (k === 'strength' && bits.length === 2) return [1, 2, 5, 10, 20].map(n => ({ label: '×' + n, text: '/strength ' + n, run: false }));
    return (q ? find(q) : people).slice(0, 12).map(p => ({ label: p.name + (p.bot ? L(' (בוט)', ' (bot)') : ''), text: lead + ' ' + p.name, run: true }));
  }
  return { attach, control, release, step, run, hints, isCommand, crowd, setup(r, s) { rights = r; send = s; }, aim, get bodyAt() { return stand ? stand.position : far && far.at ? far.spot : null; }, get from() { const h = far && far.view && far.view.hud; return h && h.cam ? { x: h.cam[0], y: h.cam[1] - 1.6, z: h.cam[2] } : null; }, get active() { return !!(body || far); }, get viewing() { return !!(far && far.at); }, warp: null, moved: null, get remote() { return !!far; } };
})();
