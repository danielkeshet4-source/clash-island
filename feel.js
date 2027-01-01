// What a match feels like: sound effects, who eliminated whom, your team on screen,
// pointing a spot out to teammates, and the connection to the server.
(() => {
  'use strict';
  const he = () => quickLanguage === 'he';
  const T = (h, e) => (he() ? h : e);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };

  // ---- sound, made here so there is nothing to download ----
  let audio = null, master = null, noise = null, engine = null;
  let soundOn = ls.g('ic_sfx') !== 'off';
  function wake() {
    if (!soundOn) return;
    if (!audio) {
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
      audio = new Ctx(); master = audio.createGain(); master.gain.value = .5;
      const limit = audio.createDynamicsCompressor(); master.connect(limit); limit.connect(audio.destination);
      noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (audio.state === 'suspended') audio.resume();
  }
  addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
  const ready = () => soundOn && audio && audio.state === 'running';
  function fade(node, volume, length, at) {
    const g = audio.createGain(); g.gain.setValueAtTime(Math.max(.0002, volume), at); g.gain.exponentialRampToValueAtTime(.0001, at + length);
    node.connect(g); g.connect(master);
  }
  function hiss(volume, length, from, to, type = 'lowpass', delay = 0) {
    if (!ready() || volume < .004) return;
    const at = audio.currentTime + delay, s = audio.createBufferSource(), f = audio.createBiquadFilter();
    s.buffer = noise; f.type = type; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + length);
    s.connect(f); fade(f, volume, length, at); s.start(at, Math.random() * .5, length + .05);
  }
  function tone(volume, length, from, to, type = 'sine', delay = 0) {
    if (!ready() || volume < .004) return;
    const at = audio.currentTime + delay, o = audio.createOscillator();
    o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + length);
    fade(o, volume, length, at); o.start(at); o.stop(at + length + .05);
  }
  const SOUND = {
    shot(name, v = 1) {
      if (/SNIPER/.test(name)) { hiss(.9 * v, .5, 5200, 180); tone(.6 * v, .3, 190, 40, 'triangle'); }
      else if (/SHOTGUN/.test(name)) { hiss(.95 * v, .32, 2600, 140); tone(.7 * v, .2, 120, 35, 'triangle'); }
      else if (/BOW/.test(name)) { tone(.35 * v, .16, 520, 130, 'triangle'); hiss(.2 * v, .12, 3000, 900, 'bandpass'); }
      else if (/SMG|PISTOL|MINIGUN/.test(name)) { hiss(.4 * v, .08, 4200, 700); tone(.22 * v, .07, 240, 80, 'square'); }
      else { hiss(.55 * v, .14, 3600, 300); tone(.4 * v, .1, 170, 55, 'triangle'); }
    },
    swing: () => hiss(.3, .16, 600, 2600, 'bandpass'),
    hit: () => tone(.3, .06, 1500, 900, 'square'),
    hurt: () => { tone(.45, .18, 160, 70, 'sawtooth'); hiss(.25, .1, 900, 200); },
    heal: () => [523, 659, 784].forEach((f, i) => tone(.18, .18, f, f, 'sine', i * .07)),
    step: water => water ? hiss(.16, .16, 1800, 500, 'bandpass') : hiss(.11 + Math.random() * .04, .07, 520 + Math.random() * 200, 110),
    jump: () => tone(.14, .14, 220, 420, 'triangle'),
    land: () => hiss(.3, .14, 420, 80),
    reload: () => { hiss(.22, .04, 3000, 1800, 'highpass'); hiss(.25, .05, 2200, 900, 'bandpass', .28); },
    chest: () => [660, 880, 990, 1320].forEach((f, i) => tone(.2, .35, f, f, 'triangle', i * .06)),
    pickup: () => tone(.2, .09, 700, 1250, 'triangle'),
    out: () => { tone(.35, .12, 880, 880, 'square'); tone(.35, .25, 1320, 1320, 'square', .1); },
    win: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(.3, .28, f, f, 'triangle', i * .14)),
    lose: () => [392, 330, 262].forEach((f, i) => tone(.28, .34, f, f * .97, 'triangle', i * .2)),
    ping: () => { tone(.25, .14, 1180, 1180); tone(.2, .2, 1560, 1560, 'sine', .09); },
    click: () => tone(.08, .04, 900, 620, 'triangle')
  };
  window.icSound = SOUND;
  addEventListener('click', e => { if (mode !== 'play' && e.target.closest && e.target.closest('button')) SOUND.click(); }, true);

  // A car's engine, rising with its speed.
  function drive(speed) {
    if (speed === null || !ready()) { if (engine) { engine.o.stop(); engine = null; } return; }
    if (!engine) {
      const o = audio.createOscillator(), f = audio.createBiquadFilter(), g = audio.createGain();
      o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 320; g.gain.value = .09; o.connect(f); f.connect(g); g.connect(master); o.start(); engine = { o };
    }
    engine.o.frequency.setTargetAtTime(42 + Math.min(40, speed) * 3.2, audio.currentTime, .08);
  }

  // ---- on screen ----
  const css = el('style'); css.textContent = `
#feelFeed{position:fixed;top:118px;left:12px;z-index:30;display:flex;flex-direction:column;gap:4px;pointer-events:none;font:700 12px Rubik,sans-serif;direction:ltr;max-width:min(320px,60vw)}
#feelFeed p{margin:0;width:max-content;max-width:100%;padding:5px 10px;border-radius:8px;background:rgba(8,14,34,.78);color:#fff;animation:feelIn .25s ease-out}#feelFeed p.me{background:linear-gradient(90deg,#8a5a00,#3a2a08)}#feelFeed b{color:#ffd23f}#feelFeed u{text-decoration:none;color:#ff8d98}
@keyframes feelIn{from{opacity:0;transform:translateX(-20px)}}
#feelTeam{position:fixed;top:250px;left:12px;z-index:25;display:flex;flex-direction:column;gap:5px;pointer-events:none;font:700 12px Rubik,sans-serif;direction:ltr}
#feelTeam div{width:150px;padding:5px 9px 7px;border-radius:9px;background:rgba(8,14,34,.72);color:#fff}#feelTeam span{float:right;color:#9fe8c4}#feelTeam i{display:block;height:5px;margin-top:4px;border-radius:3px;background:#0008;overflow:hidden}#feelTeam i::after{content:'';display:block;height:100%;width:var(--hp);background:#38d67a}
.feelMark{position:fixed;z-index:24;transform:translate(-50%,-100%);pointer-events:none;font:800 11px Rubik,sans-serif;color:#fff;text-align:center;text-shadow:0 1px 4px #000;white-space:nowrap}
.feelMark::after{content:'';display:block;margin:2px auto 0;width:10px;height:10px;background:#38d67a;border:2px solid #fff;transform:rotate(45deg)}.feelName{position:fixed;z-index:24;transform:translate(-50%,-100%);pointer-events:none;display:flex;flex-direction:column;align-items:center;font:800 15px Rubik,sans-serif;color:#fff;white-space:nowrap;direction:ltr}
.feelName span{padding:3px 10px 5px;border-radius:7px;background:rgba(0,0,0,.82);border-bottom:3px solid #38d67a;unicode-bidi:plaintext}.feelName small{margin-inline-start:7px;font:700 12px Rubik,sans-serif;color:#ffd23f}.feelName i{font:900 15px/16px Arial;color:#38d67a;text-shadow:0 1px 3px #000}
.feelName.foe span{border-color:#4aa8ff}.feelName.foe i{color:#4aa8ff}@media (max-width:900px){.feelName{font-size:13px}.feelName small{font-size:11px}}.feelName.way span{border-color:#ffd23f}.feelName.way i{color:#ffd23f}.feelName.own span{border-color:#5ff2ff}.feelName.own i{color:#5ff2ff}.feelMark.spot{color:#ffd23f}.feelMark.spot::after{background:#ffd23f;border-radius:50% 50% 50% 0;transform:rotate(-45deg);width:14px;height:14px}
#feelBig{position:fixed;left:50%;top:26%;z-index:31;transform:translateX(-50%);pointer-events:none;text-align:center;font:30px 'Lilita One',Rubik,sans-serif;color:#ffd23f;text-shadow:0 3px 0 #0008,0 0 24px #ff7a0099;opacity:0;white-space:nowrap}#feelBig.on{animation:feelBig 1.6s ease-out}
@keyframes feelBig{0%{opacity:0;transform:translateX(-50%) scale(1.7)}12%{opacity:1;transform:translateX(-50%) scale(1)}75%{opacity:1}100%{opacity:0;transform:translateX(-50%) translateY(-22px)}}
#feelNet{position:fixed;top:6px;left:12px;z-index:30;pointer-events:none;font:700 11px Rubik,sans-serif;color:#9fe8c4;text-shadow:0 1px 3px #000;direction:ltr}@media (pointer:coarse){#feelNet{top:auto;bottom:4px}}#feelNet.slow{color:#ffd23f}#feelNet.bad{color:#ff8d98}
#feelPing{display:none;position:fixed;z-index:26;right:14px;top:45%;border:0;border-radius:50%;width:52px;height:52px;background:rgba(8,14,34,.8);color:#ffd23f;font:800 11px Rubik,sans-serif}
@media (pointer:coarse) and (max-height:560px){#feelPing{top:8px;right:auto;left:248px;width:auto;height:36px;border-radius:9px;padding:0 12px}}@media (max-width:900px){#feelTeam{top:200px}#feelTeam div{width:118px}#feelFeed{top:96px;font-size:11px}#feelBig{font-size:22px}}`;
  document.head.append(css);
  const feed = el('div'); feed.id = 'feelFeed'; feed.setAttribute('aria-live', 'polite');
  const team = el('div'); team.id = 'feelTeam';
  const big = el('div'); big.id = 'feelBig';
  const net = el('div'); net.id = 'feelNet';
  const marks = el('div');
  const pingButton = el('button', '', 'PING'); pingButton.id = 'feelPing'; pingButton.type = 'button';
  document.body.append(feed, team, big, net, marks, pingButton);

  const names = new Map(); // player or bot id -> name, team, health
  const nameOf = id => {
    if (window.icNetId && id === icNetId()) return T('אתה', 'You');
    const known = names.get(id) || bots.find(b => b.id === id);
    return (known && known.name) || (id === 'WAVE' ? T('הגל', 'The wave') : id === 'ADMIN' ? T('אדמין', 'Admin') : T('בוט', 'Bot'));
  };
  function report(by, victim, mine, byId, id) {
    const p = el('p', mine ? 'me' : ''); p.dir = he() ? 'rtl' : 'ltr';
    if (by) p.append(BADGE.put(el('b', '', by), byId), document.createTextNode(T(' הדיח את ', ' eliminated '))); else p.append(document.createTextNode(T('הודח: ', 'Out: ')));
    p.append(BADGE.put(el('u', '', victim), id)); feed.append(p);
    while (feed.children.length > 5) feed.firstChild.remove();
    setTimeout(() => p.remove(), 6000);
  }
  function announce(text) { big.textContent = text; big.classList.remove('on'); void big.offsetWidth; big.classList.add('on'); }
  function eliminated(d) {
    const self = window.icNetId ? icNetId() : '', victim = nameOf(d.id);
    report(nameOf(d.by), victim, d.by === self || d.id === self, d.by, d.id);
    if (d.by === self && d.id !== self) { SOUND.out(); announce(T('הדחת את ', 'ELIMINATED ') + victim); }
    const gone = names.get(d.id); if (gone) gone.hp = 0;
  }

  // ---- pointing a spot out to the team ----
  let spot = null;
  function ping() {
    if (mode !== 'play' || ph === 'bus') return;
    // The spot in the middle of the screen, or on the ground ahead when looking at the sky.
    const from = cam.position, dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    let at = null;
    for (let d = 4; d < 320; d += 3) { const x = from.x + dir.x * d, y = from.y + dir.y * d, z = from.z + dir.z * d; if (y <= gy(x, z, y + 1) + .2) { at = { x, y, z }; break; } }
    if (!at) at = { x: me.x + dir.x * 60, y: gy(me.x + dir.x * 60, me.z + dir.z * 60, 200), z: me.z + dir.z * 60 };
    if (window.icNetActive && window.icNetSend) icNetSend('teamPing', at); else show({ ...at, from: T('אתה', 'You') });
  }
  function show(d) { spot = { x: d.x, y: d.y, z: d.z, from: d.from, until: performance.now() + 9000 }; SOUND.ping(); }
  addEventListener('keydown', e => { if (e.code === 'KeyY' && !e.repeat && !(e.target && e.target.tagName === 'INPUT')) ping(); });
  addEventListener('mousedown', e => { if (e.button === 1 && mode === 'play') { e.preventDefault(); ping(); } });
  pingButton.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); ping(); });

  const point = new THREE.Vector3();
  const pool = [];
  let used = 0;
  function mark(x, y, z, text, cls) {
    point.set(x, y, z).project(cam);
    if (point.z > 1) return;
    let n = pool[used]; if (!n) { n = el('div'); pool.push(n); marks.append(n); }
    used++; n.className = cls; if (n.textContent !== text) n.textContent = text; n.style.display = '';
    n.style.left = cl((point.x + 1) / 2 * innerWidth, 40, innerWidth - 40) + 'px';
    n.style.top = cl((1 - point.y) / 2 * innerHeight, 70, innerHeight - 90) + 'px';
  }

  // A friend's name stays on the screen all the time: over the friend, or at the edge with an
  // arrow that shows where to turn when the friend is out of view.
  const plates = new Map(), eye = new THREE.Vector3();
  function plate(id, name, at, foe, from = me) {
    let n = plates.get(id);
    if (!n) { n = el('div', 'feelName'); n.words = el('span'); n.far = el('small'); n.arrow = el('i'); n.append(n.words, n.arrow); plates.set(id, n); marks.append(n); }
    const far = Math.round(Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z)) + 'm', text = name + '|' + far + (foe || '');
    if (n.text !== text) { n.text = text; n.words.textContent = name; n.far.textContent = far; BADGE.put(n.words, id === 'ME' ? 'me' : id); n.words.append(n.far); n.className = 'feelName' + (foe ? ' ' + foe : ''); }
    point.set(at.x, at.y + 3.4, at.z); eye.copy(point).applyMatrix4(cam.matrixWorldInverse); const behind = eye.z > -.1;
    point.project(cam); let x = behind ? -point.x : point.x, y = behind ? -point.y : point.y;
    const wide = Math.min(.9, (n.offsetWidth / 2 + 10) / (innerWidth / 2)), top = 1 - 170 / innerHeight, low = -1 + 230 / innerHeight, out = behind || Math.abs(x) > 1 - wide || y > top || y < low;
    if (out) { if (behind && Math.abs(x) < .02) x = .02 * (x < 0 ? -1 : 1); const k = Math.min((1 - wide) / Math.max(1e-6, Math.abs(x)), (y > 0 ? top : -low) / Math.max(1e-6, Math.abs(y))); if (behind || k < 1) { x *= k; y *= k; if (Math.abs(x) > .98 - wide) y = cl(y, -.2, .2); } }
    n.arrow.textContent = '▼'; n.arrow.style.transform = out ? `rotate(${Math.round(Math.atan2(-x * innerWidth, -y * innerHeight) * 180 / Math.PI)}deg)` : '';
    n.style.left = (x + 1) / 2 * innerWidth + 'px'; n.style.top = (1 - y) / 2 * innerHeight + 'px'; n.seen = true;
  }

  // ---- watching the match, a few lines per frame ----
  let was = null, walked = 0, lastX = 0, lastZ = 0, airborne = 0, teamKey = '', clock = 0;
  const chestsOpen = () => chests.reduce((n, c) => n + (c.open ? 1 : 0), 0);
  const snapshot = () => ({ wi, mag: mag[wi] || 0, hp, elims, rl: rlT > 0, chests: chestsOpen(), owned: own.reduce((n, v) => n + (v ? 1 : 0), 0), vy, down });
  function tick(dt) {
    used = 0;
    if (mode === 'play') {
      const now = snapshot(), weapon = now.wi > 0 && WP[sid[now.wi]] ? WP[sid[now.wi]].n : '';
      if (was) {
        if (now.wi === was.wi && now.mag < was.mag && !now.rl) SOUND.shot(weapon);
        if (now.wi === 0 && now.down && !was.down) SOUND.swing();
        if (now.hp < was.hp - .9) SOUND.hurt(); else if (now.hp > was.hp + 4) SOUND.heal();
        if (now.rl && !was.rl) SOUND.reload();
        if (now.chests > was.chests) SOUND.chest(); else if (now.owned > was.owned) SOUND.pickup();
        if (now.elims > was.elims && !window.icNetActive) { SOUND.out(); announce(T('הדחה', 'ELIMINATED')); }
        if (now.vy > 12 && was.vy <= 0 && ph === 'ground') SOUND.jump();
      }
      was = now;
      // Footsteps follow the distance walked, so faster legs step faster.
      const riding = window.DRIVE && DRIVE.mine, floor = ph === 'ground' && !riding ? gy(me.x, me.z, me.y + .5) : 0;
      const step = Math.hypot(me.x - lastX, me.z - lastZ); lastX = me.x; lastZ = me.z;
      const inAir = ph !== 'ground' || (!riding && me.y - floor > .6);
      if (inAir) airborne += dt; else { if (airborne > .35 && !riding) SOUND.land(); airborne = 0; if (!riding && step < 3) walked += step; }
      if (walked > 2.3) { walked = 0; SOUND.step(meG.userData.moveState === 'swim'); }
      drive(riding ? Math.abs(riding.v || 0) : null);
      // Teammates: a marker over each one, and their health at the side.
      const mine = Number(window.icNetTeam), list = [];
      if (window.icNetOthers) for (const [id, p] of icNetOthers) if (p.team === mine) list.push({ id, name: (names.get(id) || {}).name || T('חבר', 'Friend'), hp: (names.get(id) || {}).hp ?? 100, at: p.mesh.position });
      for (const b of bots) if (!b.dead && b.team === mine && b.m) list.push({ id: b.id, name: (names.get(b.id) || {}).name || T('בוט', 'Bot'), hp: b.hp, at: b.m.position });
      // People: teammates, and everyone who came in the same group even where each one fights alone.
      const groups = window.icNetGroups, group = groups && window.icNetId ? groups.get(icNetId()) : 0;
      if (window.icNetOthers) for (const [id, p] of icNetOthers) {
        const ally = p.team === mine, known = names.get(id) || {}, shown = (ally || !!group && groups.get(id) === group) && p.mesh.visible && known.hp !== 0;
        if (p.mesh.userData.nameTag) p.mesh.userData.nameTag.visible = !shown;
        if (shown) plate(id, known.name || p.mesh.userData.nameText || T('חבר', 'Friend'), p.mesh.position, ally ? '' : 'foe');
      }
      for (const m of list.slice(0, 3)) if (!(window.icNetOthers && icNetOthers.has(m.id))) mark(m.at.x, m.at.y + 3.3, m.at.z, m.name + ' ' + Math.round(Math.hypot(m.at.x - me.x, m.at.z - me.z)) + 'm', 'feelMark');
      if ((clock += dt) > .25) {
        clock = 0;
        const key = JSON.stringify(list.slice(0, 3).map(m => [m.name, Math.round(m.hp)]));
        if (key !== teamKey) {
          teamKey = key; team.textContent = '';
          for (const m of list.slice(0, 3)) { const row = el('div', '', m.name), bar = el('i'); row.append(el('span', '', String(Math.round(m.hp)))); bar.style.setProperty('--hp', cl(m.hp, 0, 100) + '%'); row.append(bar); team.append(row); }
        }
      }
      if (spot && performance.now() < spot.until) mark(spot.x, spot.y + 1.5, spot.z, spot.from + ' ' + Math.round(Math.hypot(spot.x - me.x, spot.z - me.z)) + 'm', 'feelMark spot');
      // The spot marked on the map: how far it is, and an arrow when it is out of view. Reaching it clears it.
      // Playing as somebody else: your own body still stands where you left it, and this shows where.
      const mineAt = window.POSSESS && POSSESS.bodyAt; if (mineAt && !$('mapScreen').classList.contains('show')) plate('ME', T('הגוף שלך', 'Your body'), mineAt, 'own', POSSESS.from || me);
      if (marker && !duelModeActive && !(window.POSSESS && POSSESS.from)) {
        turnBeam(); const here = ph === 'bus' ? bus.position : me;
        if (ph === 'ground' && Math.hypot(me.x - marker.x, me.z - marker.z) < 5) { setMarker(null); toast(T('הגעת לסימון', 'YOU REACHED YOUR MARKER')); }
        else if (!$('mapScreen').classList.contains('show')) plate('MARKER', T('הסימון שלך', 'Marker'), beam.position, 'way', here);
      }
      pingButton.style.display = matchMedia('(pointer:coarse)').matches ? 'block' : 'none';
    } else {
      if (was) {
        if (mode === 'over') (/WIN|VICTORY|ניצח/i.test($('et').textContent) ? SOUND.win : SOUND.lose)();
        was = null; drive(null); team.textContent = ''; teamKey = ''; feed.textContent = ''; spot = null; pingButton.style.display = 'none';
      }
    }
    for (let i = used; i < pool.length; i++) pool[i].style.display = 'none';
    for (const [id, n] of plates) if (n.seen) n.seen = false; else { n.remove(); plates.delete(id); }
  }
  let before = performance.now();
  (function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min(.1, (t - before) / 1000 || 0); before = t;
    tick(dt);
  })(before);

  // ---- the server: events, and how quickly it answers ----
  const sock = window.icConnect && icConnect();
  if (sock) {
    sock.on('matchStarted', d => { names.clear(); feed.textContent = ''; for (const p of [...((d && d.players) || []), ...((d && d.bots) || [])]) names.set(p.id, { name: p.name, hp: 100 }); });
    sock.on('playerState', d => { if (d && d.id) names.set(d.id, { name: d.name, hp: d.hp ?? 100 }); });
    sock.on('playerEliminated', eliminated);
    sock.on('botEliminated', eliminated);
    sock.on('teamPing', show);
    sock.on('playerShot', d => {
      const p = d && window.icNetOthers && icNetOthers.get(d.id); if (!p) return;
      const far = p.mesh.position.distanceTo(me); if (far < 220) SOUND.shot(WP[d.weaponId] ? WP[d.weaponId].n : '', Math.min(.8, 14 / (14 + far)));
    });
    setInterval(() => {
      if (!sock.connected) { net.className = 'bad'; net.textContent = T('אין חיבור, מתחבר מחדש...', 'Reconnecting...'); return; }
      const sent = performance.now();
      sock.emit('netPing', () => { const ms = Math.round(performance.now() - sent); net.className = ms > 250 ? 'bad' : ms > 120 ? 'slow' : ''; net.textContent = mode === 'play' ? ms + ' ms' : ''; });
    }, 2000);
  }

  // ---- a switch for the sound, in the settings ----
  const row = el('div', 'qs-row'), box = el('button'); box.type = 'button';
  box.style.cssText = 'width:100%;padding:11px;border-radius:8px;border:1px solid #ffffff44;background:#ffffff12;color:#fff;font:800 14px Rubik,sans-serif;cursor:pointer';
  const label = () => { box.textContent = T('צלילים: ', 'Sound effects: ') + (soundOn ? T('פועלים', 'On') : T('כבויים', 'Off')); box.setAttribute('aria-pressed', soundOn); };
  box.onclick = () => { soundOn = !soundOn; ls.s('ic_sfx', soundOn ? 'on' : 'off'); if (!soundOn) drive(null); else wake(); label(); };
  $('quickLanguage').addEventListener('change', label); label(); row.append(box); $('accountPrivacy').before(row);
  window.icFeel = { nameOf: id => (names.get(id) || {}).name || '', gift: () => SOUND.chest() };
})();
