'use strict';
// Game controller support (standard layout: Xbox / PlayStation). In a match PAD.play(dt) is called by readController();
// while a menu, the bag or the map is open, the loop at the bottom moves a yellow frame between the buttons instead.
window.PAD = (() => {
  const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, SELECT = 8, START = 9, L3 = 10, R3 = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
  const PIECES = ['wall', 'floor', 'stairs', 'roof'];
  let index = -1, prev = [], held = {}, active = false, running = false;

  const isDown = b => !!b && (b.pressed || b.value > .55);
  function pad() {
    if (localStorage.getItem('icControllerEnabled') === 'false' || !navigator.getGamepads) return null;
    const list = [...navigator.getGamepads()].filter(p => p && p.connected); if (!list.length) return null;
    const used = list.find(p => p.buttons.some(isDown)); // the controller that was touched last wins
    if (used && used.index !== index && !(list.find(p => p.index === index)?.buttons.some(isDown))) { index = used.index; prev = []; }
    return list.find(p => p.index === index) || list[0];
  }
  function read(p) {
    const now = p.buttons.map(isDown), old = prev, axis = i => { const v = Number(p.axes[i]) || 0, m = Math.abs(v); return m < .16 ? 0 : Math.sign(v) * Math.min(1, (m - .16) / .8); };
    prev = now; if (now.some(Boolean) || [0, 1, 2, 3].some(i => axis(i))) active = true;
    return { on: i => !!now[i], hit: i => !!now[i] && !old[i], axis };
  }
  // Reports a change only once, so a connected controller never blocks the mouse and keyboard.
  function hold(name, on, set) { if (!!held[name] === on) return; held[name] = on; set(on); }
  const setters = {
    fire: on => { down = on; }, aim: on => { ads = on; }, use: on => { if (on) use(); else { K.e = 0; eLock = false; } },
    sprint: on => { sprintActive = on; }, boost: on => { K.boost = on ? 1 : 0; }, fill: on => { K.fill = on ? 1 : 0; }, drift: on => { K[' '] = on ? 1 : 0; }
  };
  const put = (name, on) => hold(name, on, setters[name]);
  function release() { for (const k in setters) put(k, false); running = false; }
  function use() {
    if (window.DRIVE && DRIVE.exit()) { eLock = true; return; }
    if (!duelModeActive && !bm && toggleNearestHouseDoor()) { eLock = true; return; }
    K.e = 1; jp.e = 1;
  }
  const mapOpen = () => $('mapScreen').classList.contains('show');
  const menuOpen = () => mode !== 'play' || quickSettingsOpen || inventoryOpen || mapOpen();
  function openMap() { if (duelModeActive) return; $('mapScreen').classList.add('show'); mini(); if (document.pointerLockElement) document.exitPointerLock(); }

  function play(dt) {
    const p = pad(); if (!p) { release(); prev = []; return null; }
    if (menuOpen()) { release(); return null; }
    const g = read(p), car = !!(window.DRIVE && DRIVE.mine), driving = car && DRIVE.driving, move = { x: g.axis(0), y: g.axis(1) };
    const turn = dt * 60 * mouseSensitivity * (ads && fpv() ? cam.fov / 75 : 1);
    yaw -= g.axis(2) * .045 * turn; pitch = cl(pitch - g.axis(3) * .035 * turn, -1.48, 1.38);
    put('fire', g.on(RT) && !driving); put('aim', g.on(LT) && !driving);
    put('boost', driving && (g.on(LB) || g.on(RB))); put('fill', driving && g.on(B)); put('drift', driving && g.on(A));
    put('sprint', !car && (g.on(LB) || g.on(RB)));
    if (driving) { const gas = (p.buttons[RT]?.value || 0) - (p.buttons[LT]?.value || 0); if (Math.abs(gas) > .08) move.y = -gas; }
    else {
      if (g.hit(A)) jp[' '] = 1;
      if (g.hit(L3) && !car) running = sprintActive = true;
      if (running && move.y > -.22) { running = false; if (!held.sprint) sprintActive = false; }
      if (g.hit(UP) && !car) { if (M.nb) toast('BUILDING DISABLED'); else bm = !bm; }
      const step = g.hit(RIGHT) ? 1 : g.hit(LEFT) ? -1 : 0;
      if (step && bm) { bk = PIECES[(PIECES.indexOf(bk) + step + 4) % 4]; toast(bk.toUpperCase()); }
      else if (step) { let n = wi; for (let i = 0; i < 5; i++) { n = (n + step + 5) % 5; if (own[n]) break; } wi = n; }
      if (g.hit(B)) { if (bm) { mi = (mi + 1) % 3; toast(['WOOD', 'STONE', 'METAL'][mi] + ' SELECTED'); } else reload(); }
      if (g.hit(DOWN)) { if (wi > 0 && own[wi]) dropSlot(wi); else toast('NOTHING TO DROP'); }
      if (g.hit(R3)) tp = !tp;
    }
    put('use', g.on(X));
    if (g.hit(Y)) { release(); toggleInventory(true); }
    else if (g.hit(SELECT)) { release(); openMap(); }
    else if (g.hit(START)) { release(); openQuickSettings(); }
    return move;
  }

  // ---- menus ----
  const ring = document.createElement('div'); ring.id = 'padRing';
  ring.style.cssText = 'position:fixed;display:none;z-index:2147483000;pointer-events:none;border:3px solid #ffd23f;border-radius:10px;box-shadow:0 0 16px #ffd23faa'; document.body.append(ring);
  let focus = null, nextMove = 0, wasMenu = false;
  // Only what is really on top at its middle counts, so a panel automatically hides the buttons behind it.
  function choices() {
    return [...document.querySelectorAll('button,select,input,.invslot.filled,.mode')].filter(el => {
      if (el.disabled || el.closest('#touchControls')) return false; const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false;
      const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
      const top = document.elementFromPoint(x, y); return !!top && (top === el || el.contains(top));
    });
  }
  const first = list => ['quickResume', 'invClose', 'mapClose', 'matchCancel', 'again', 'play'].map($).find(el => list.includes(el)) || list[0] || null;
  function scroller(el) { for (let n = el && el.parentElement; n; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n; return null; }
  function step(dx, dy) {
    if (focus && dx && focus.type === 'range') { focus.value = Number(focus.value) + dx * (Number(focus.step) || 1); fire(focus); return; }
    const list = choices(); if (!focus || !list.includes(focus)) { focus = first(list); return; }
    const a = focus.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, cost = 1e9;
    for (const el of list) {
      if (el === focus) continue; const r = el.getBoundingClientRect(), x = r.left + r.width / 2 - ax, y = r.top + r.height / 2 - ay, along = x * dx + y * dy, side = Math.abs(x * dy) + Math.abs(y * dx);
      if (along > 5 && along + side * 2.2 < cost) { cost = along + side * 2.2; best = el; }
    }
    const box = dy ? scroller(focus) : null;
    if (box && (!best || !box.contains(best))) { const at = box.scrollTop; box.scrollTop += dy * box.clientHeight * .4; if (box.scrollTop !== at) return; }
    if (best) focus = best;
  }
  function fire(el) { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  function press(el) {
    if (el.tagName === 'SELECT') { el.selectedIndex = (el.selectedIndex + 1) % el.options.length; fire(el); }
    else if (el.tagName === 'INPUT' && !['checkbox', 'range', 'button'].includes(el.type)) el.focus();
    else el.click();
  }
  function back() {
    if (quickSettingsOpen) return closeQuickSettings(true);
    if (inventoryOpen) return toggleInventory(false);
    if (mapOpen()) return closeMap();
    const list = choices(), out = ['matchCancel', 'partyClose', 'lk-close', 'pass-close', 'shop-close', 'go2'].map($).find(el => el && list.includes(el)) || (!$('ct').hidden && document.querySelector('.tab[data-t="play"]'));
    if (out) out.click();
  }
  function menuTick(now) {
    requestAnimationFrame(menuTick);
    const p = pad(), open = menuOpen(); if (!p || !open) { ring.style.display = 'none'; focus = null; wasMenu = false; if (!p) { release(); prev = []; } return; }
    if (!wasMenu) { wasMenu = true; release(); }
    const g = read(p); if (!active) { ring.style.display = 'none'; return; }
    const sx = g.axis(0), sy = g.axis(1), dx = g.on(RIGHT) || sx > .55 ? 1 : g.on(LEFT) || sx < -.55 ? -1 : 0, dy = dx ? 0 : g.on(DOWN) || sy > .55 ? 1 : g.on(UP) || sy < -.55 ? -1 : 0;
    if (!dx && !dy) nextMove = 0; else if (now >= nextMove) { step(dx, dy); nextMove = now + (nextMove ? 150 : 380); }
    if (!$('ct').hidden && $('ct').children[1] !== $('ctPad')) $('ct').children[0].after($('ctPad')); // controller buttons first
    const box = g.axis(3) && ($('ct').hidden ? scroller(focus) : $('ct')); if (box) box.scrollTop += g.axis(3) * 14;
    if (g.hit(B)) back();
    else if (g.hit(START) && mode === 'play') { if (quickSettingsOpen) closeQuickSettings(true); else back(); }
    else if (g.hit(START)) { if (quickSettingsOpen) closeQuickSettings(true); else if (mode === 'lobby') openQuickSettings(); }
    else if (g.hit(Y) && inventoryOpen) toggleInventory(false);
    else if (g.hit(SELECT) && mapOpen()) closeMap();
    else if (g.hit(A) && focus && focus.isConnected && choices().includes(focus)) {
      const slot = focus.classList.contains('invslot') ? [...focus.parentElement.children].indexOf(focus) : -1, parent = focus.parentElement; press(focus);
      if (slot >= 0) focus = parent.children[slot] || null; // the bag is redrawn after every choice
    }
    if (!menuOpen()) { ring.style.display = 'none'; return; }
    if (!focus || !focus.isConnected || !focus.getBoundingClientRect().width || !choices().includes(focus)) focus = first(choices());
    if (!focus) { ring.style.display = 'none'; return; }
    const r = focus.getBoundingClientRect(); ring.style.display = 'block'; ring.style.left = r.left - 6 + 'px'; ring.style.top = r.top - 6 + 'px'; ring.style.width = r.width + 6 + 'px'; ring.style.height = r.height + 6 + 'px';
  }
  requestAnimationFrame(menuTick);

  // The hints name the button that is really in your hands.
  for (const ev of ['keydown', 'mousedown', 'touchstart']) addEventListener(ev, e => { if (e.isTrusted) active = false; }, { capture: true, passive: true });
  new MutationObserver(() => { if (!active) return; const h = $('hint'), t = h.textContent, n = t.replace(/\bE  -  /, 'X  -  ').replace('HOLD  E', 'HOLD  X').replace(/HOLD +R\b/, 'HOLD  B'); if (n !== t) h.textContent = n; }).observe($('hint'), { childList: true, characterData: true, subtree: true });
  addEventListener('gamepadconnected', () => { if (localStorage.getItem('icControllerEnabled') !== 'false') toast('CONTROLLER CONNECTED'); });
  addEventListener('blur', () => { held = {}; running = false; });
  return { play };
})();
