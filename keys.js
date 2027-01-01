// Choose your own keys. The game keeps listening for its usual keys; this file sits in front of
// it and turns the key you picked into the one the game expects, so nothing else has to change.
(() => {
  'use strict';
  const ACTIONS = [
    ['move', 'MOVEMENT', 'תנועה'],
    ['forward', 'KeyW', 'Forward', 'קדימה'], ['back', 'KeyS', 'Back', 'אחורה'], ['left', 'KeyA', 'Left', 'שמאלה'], ['right', 'KeyD', 'Right', 'ימינה'],
    ['jump', 'Space', 'Jump / handbrake', 'קפיצה / בלם יד'], ['run', 'ShiftLeft', 'Run / car boost', 'ריצה / טורבו ברכב'],
    ['fight', 'COMBAT', 'קרב'],
    ['fire', 'Mouse0', 'Fire / build', 'ירי / בנייה'], ['aim', 'Mouse2', 'Aim', 'כיוון'], ['reload', 'KeyR', 'Reload / fill up', 'טעינה / תדלוק'], ['drop', 'KeyF', 'Drop weapon', 'זריקת נשק'],
    ['slot1', 'Digit1', 'Slot 1', 'משבצת 1'], ['slot2', 'Digit2', 'Slot 2', 'משבצת 2'], ['slot3', 'Digit3', 'Slot 3', 'משבצת 3'], ['slot4', 'Digit4', 'Slot 4', 'משבצת 4'], ['slot5', 'Digit5', 'Slot 5', 'משבצת 5'],
    ['world', 'ACTIONS', 'פעולות'],
    ['use', 'KeyE', 'Use: door, chest, car', 'שימוש: דלת, תיבה, רכב'], ['bag', 'Tab', 'Backpack', 'תיק'], ['map', 'KeyM', 'Map', 'מפה'], ['view', 'KeyT', '1st / 3rd person (also F5)', 'גוף ראשון / שלישי (גם F5)'],
    ['dance', 'KeyN', 'Dance', 'ריקוד'], ['gift', 'KeyJ', 'Gift to a friend', 'מתנה לחבר'], ['ping', 'KeyY', 'Mark for team', 'סימון לקבוצה'], ['chat', 'Enter', 'Group chat', 'צ׳אט קבוצה'],
    ['build', 'BUILDING', 'בנייה'],
    ['buildMode', 'KeyQ', 'Build mode', 'מצב בנייה'], ['wall', 'KeyZ', 'Wall', 'קיר'], ['floor', 'KeyX', 'Floor', 'רצפה'], ['stairs', 'KeyC', 'Stairs', 'מדרגות'], ['roof', 'KeyV', 'Roof', 'גג'], ['material', 'KeyG', 'Material', 'חומר']
  ];
  const binds = ACTIONS.filter(a => a.length === 4), usual = Object.fromEntries(binds.map(a => [a[0], a[1]]));
  let mine = {};
  try { const saved = JSON.parse(localStorage.getItem('icKeys')); for (const id in usual) if (saved && typeof saved[id] === 'string') mine[id] = saved[id]; } catch {}
  const codeOf = id => mine[id] || usual[id];
  const save = () => { try { localStorage.setItem('icKeys', JSON.stringify(mine)); } catch {} };
  const he = () => typeof quickLanguage !== 'undefined' && quickLanguage === 'he';

  const NAMES = { Space: ['SPACE', 'רווח'], ShiftLeft: ['SHIFT', 'SHIFT'], ShiftRight: ['RIGHT SHIFT', 'SHIFT ימני'], ControlLeft: ['CTRL', 'CTRL'], ControlRight: ['RIGHT CTRL', 'CTRL ימני'],
    AltLeft: ['ALT', 'ALT'], AltRight: ['RIGHT ALT', 'ALT ימני'], ArrowUp: ['↑', '↑'], ArrowDown: ['↓', '↓'], ArrowLeft: ['←', '←'], ArrowRight: ['→', '→'],
    Mouse0: ['LEFT CLICK', 'לחיצה שמאלית'], Mouse1: ['WHEEL CLICK', 'לחיצה על הגלגלת'], Mouse2: ['RIGHT CLICK', 'לחיצה ימנית'], Mouse3: ['MOUSE 4', 'עכבר 4'], Mouse4: ['MOUSE 5', 'עכבר 5'] };
  const name = code => NAMES[code] ? NAMES[code][he() ? 1 : 0] : code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'NUM ').toUpperCase();

  // ---- translating ----
  const KEY = { Space: ' ', ShiftLeft: 'Shift', ShiftRight: 'Shift', Tab: 'Tab', Enter: 'Enter' };
  const keyOf = code => KEY[code] !== undefined ? KEY[code] : code.startsWith('Key') ? code[3].toLowerCase() : code.startsWith('Digit') ? code[5] : code;
  // What the game should hear for a press: the same, something else, or nothing at all.
  function heard(code) {
    const bound = binds.find(a => codeOf(a[0]) === code);
    if (bound) return bound[1];
    return binds.some(a => a[1] === code) ? '' : code; // its job moved to another key
  }
  const held = new Map(), sent = new WeakSet();
  const typing = t => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  function emit(code, down, target, repeat) {
    const type = code.startsWith('Mouse') ? (down ? 'mousedown' : 'mouseup') : (down ? 'keydown' : 'keyup');
    const event = code.startsWith('Mouse')
      ? new MouseEvent(type, { button: Number(code[5]), bubbles: true, cancelable: true })
      : new KeyboardEvent(type, { code, key: keyOf(code), repeat: !!repeat, bubbles: true, cancelable: true });
    sent.add(event);
    (target && target.isConnected !== false ? target : document.body).dispatchEvent(event);
  }
  function press(e, code) {
    if (sent.has(e)) return;
    if (waiting) return capture(e, code);
    // F5 changes the view in a match, like in other games, instead of loading the page again and losing the match.
    if (code === 'F5' && mode === 'play' && !quickSettingsOpen && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat && !typing(e.target)) { emit('KeyT', true, document.body); emit('KeyT', false, document.body); }
      return;
    }
    if (typing(e.target) || quickSettingsOpen) return;
    // In the menus only the "use" key does something (it dances), so leave the others to the browser.
    if (!(mode === 'play' || (mode === 'lobby' && (code === codeOf('use') || code === usual.use)))) return;
    const to = heard(code);
    if (to === code) return;
    e.preventDefault(); e.stopImmediatePropagation();
    held.set(code, to);
    if (to) emit(to, true, e.target, e.repeat);
  }
  function release(e, code) {
    if (sent.has(e) || !held.has(code)) return;
    const to = held.get(code); held.delete(code);
    e.preventDefault(); e.stopImmediatePropagation();
    if (to) emit(to, false, e.target);
  }
  addEventListener('keydown', e => press(e, e.code), true);
  addEventListener('keyup', e => release(e, e.code), true);
  const inGame = e => mode === 'play' && (e.target === document.getElementById('gl') || !!document.pointerLockElement);
  addEventListener('mousedown', e => { if (waiting || inGame(e)) press(e, 'Mouse' + e.button); }, true);
  addEventListener('mouseup', e => release(e, 'Mouse' + e.button), true);
  // While a key is being chosen, a click beside the window is the choice, not "close settings".
  addEventListener('pointerdown', e => { if (waiting) e.stopImmediatePropagation(); }, true);
  addEventListener('blur', () => held.clear());

  // ---- the screen inside settings ----
  const card = document.getElementById('quickCard'), view = document.createElement('div'); view.id = 'keysView';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const note = el('p', 'kv-note'), list = el('div', 'kv-list'), pad = document.getElementById('ctPad'), tips = el('p', 'kv-tips'), foot = el('div', 'qs-actions');
  const backB = el('button', 'primary'), resetB = el('button'); backB.id = 'keysBack'; resetB.id = 'keysReset'; backB.type = resetB.type = 'button';
  foot.append(backB, resetB); view.append(note, list, tips); if (pad) view.append(pad); view.append(foot); card.append(view);
  let waiting = null, message = '';
  function draw() {
    const h = he() ? 1 : 0;
    note.textContent = waiting ? ['Press a key or a mouse button. ESC cancels.', 'לחץ על מקש או על כפתור בעכבר. ESC מבטל.'][h] : message || ['Click an action, then press the new key.', 'לחץ על פעולה ואז על המקש החדש.'][h];
    list.textContent = '';
    for (const a of ACTIONS) {
      if (a.length === 3) { list.append(el('h3', '', a[1 + h])); continue; }
      const row = el('div', 'kv-row'), b = el('button', 'kv-key' + (waiting === a[0] ? ' waiting' : '') + (mine[a[0]] ? ' changed' : ''), waiting === a[0] ? '...' : name(codeOf(a[0])));
      b.type = 'button'; b.dataset.action = a[0]; b.setAttribute('aria-label', a[2 + h] + ': ' + name(codeOf(a[0])));
      b.onclick = () => { waiting = a[0]; message = ''; draw(); };
      row.append(el('span', '', a[2 + h]), b); list.append(row);
    }
    tips.textContent = ['Look with the mouse, swap weapons with the wheel, ESC opens this menu. Tap forward twice to sprint.', 'מסתכלים עם העכבר, מחליפים נשק בגלגלת, ESC פותח את התפריט. שתי לחיצות על קדימה לספרינט.'][h];
    backB.textContent = ['BACK', 'חזרה'][h]; resetB.textContent = ['DEFAULT KEYS', 'מקשים רגילים'][h];
  }
  function set(id, code) {
    const other = binds.find(a => a[0] !== id && codeOf(a[0]) === code), old = codeOf(id);
    mine[id] = code; if (code === usual[id]) delete mine[id];
    message = '';
    if (other) { // two actions never share a key: they trade places
      mine[other[0]] = old; if (old === other[1]) delete mine[other[0]];
      message = he() ? `${name(code)} היה של "${other[3]}", אז הם התחלפו.` : `${name(code)} belonged to "${other[2]}", so the two swapped.`;
    }
    save(); relabel();
  }
  function capture(e, code) {
    e.preventDefault(); e.stopImmediatePropagation();
    // Keys the game or the browser keeps for itself.
    if (code === 'Escape' || code === 'Digit6' || /^(Meta|F\d)/.test(code) || !code) { if (code === 'Escape') { waiting = null; draw(); } return; }
    const id = waiting; waiting = null; set(id, code); draw();
    list.querySelector(`[data-action="${id}"]`)?.focus({ preventScroll: true });
    // The click that follows a mouse choice must not start listening again.
    if (code.startsWith('Mouse')) { const eat = c => { c.preventDefault(); c.stopImmediatePropagation(); }; for (const t of ['click', 'auxclick', 'contextmenu']) addEventListener(t, eat, true); setTimeout(() => { for (const t of ['click', 'auxclick', 'contextmenu']) removeEventListener(t, eat, true); }, 300); }
  }
  const openButton = document.getElementById('quickControls');
  function show(on) {
    waiting = null; message = ''; card.classList.toggle('keys', on); if (on) { draw(); card.scrollTop = 0; }
  }
  openButton.onclick = () => show(true);
  backB.onclick = () => show(false);
  resetB.onclick = () => { mine = {}; waiting = null; message = ''; save(); relabel(); draw(); };
  document.getElementById('quickReset').addEventListener('click', () => { mine = {}; save(); relabel(); });
  new MutationObserver(() => { if (!document.getElementById('quickSettings').classList.contains('show')) show(false); })
    .observe(document.getElementById('quickSettings'), { attributes: true, attributeFilter: ['class'] });

  // ---- on-screen hints name your keys ----
  const mapChip = [...document.querySelectorAll('.chip b')].find(b => b.textContent === 'M');
  const SHOWN = { E: 'use', R: 'reload', SPACE: 'jump', N: 'dance', W: 'forward' };
  const swap = word => (mine[SHOWN[word]] ? name(mine[SHOWN[word]]) : word);
  function rewrite(node) {
    if (!node || !Object.keys(mine).length) return;
    const text = node.textContent;
    const next = /^PRESS /.test(text) ? text.replace(/\b(SPACE|E|N|W)\b/g, swap)
      : text.replace(/^E(?=  -)/, () => swap('E')).replace(/(?<=HOLD  )R\b/, () => swap('R'));
    if (next !== text) node.textContent = next;
  }
  for (const id of ['hint', 'toast', 'msg']) {
    const node = document.getElementById(id);
    if (node) new MutationObserver(() => rewrite(node)).observe(node, { childList: true, characterData: true, subtree: true });
  }
  function relabel() { if (mapChip) mapChip.textContent = name(codeOf('map')); }
  relabel();

  window.icKeys = { codeOf, label: id => name(codeOf(id)) };
})();
