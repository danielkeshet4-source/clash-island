// Small additions to the lobby and the locker: the profile picture and level bar,
// a lit stage under your character, locker categories and a way to the shop.
(() => {
  'use strict';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };

  // ---- profile card ----
  const card = document.querySelector('.lobby .me'), face = el('span', 'lb-face'), bar = el('span', 'lb-xp'), fill = el('i');
  bar.append(fill); card.prepend(face); $('pstat').after(bar);
  function profile() {
    const u = acct && users()[acct], name = (u && u.name) || 'P';
    face.textContent = [...name][0].toUpperCase();
    const step = CF.XP_PER_LEVEL || 300;
    fill.style.width = CF.levelFor((u && u.xp) || 0) >= CF.MAX_LEVEL ? '100%' : (((u && u.xp) || 0) % step) / step * 100 + '%';
    bar.title = (((u && u.xp) || 0) % step) + ' / ' + step + ' XP';
  }
  profile(); setInterval(profile, 1000);

  // ---- locker: one kind of item at a time, and a card that leads to the shop ----
  const sections = [...document.querySelectorAll('#lk .locker-section')], tabs = el('div', 'lb-tabs');
  const show = i => { sections.forEach((s, j) => s.classList.toggle('lb-off', i !== j)); [...tabs.children].forEach((b, j) => { b.classList.toggle('on', i === j); b.setAttribute('aria-pressed', i === j); }); };
  [['OUTFITS', '--lb-locker'], ['DANCES', '--lb-note'], ['COLOR', '--lb-pass']].forEach(([label, icon], i) => {
    const b = el('button', '', label); b.type = 'button'; b.style.setProperty('--i', `var(${icon})`); b.onclick = () => show(i); tabs.append(b);
  });
  // Ring the colour you are wearing (the swatches only did that after a click).
  tabs.children[2].addEventListener('click', () => {
    const probe = el('i'); probe.style.background = curCol || '';
    for (const b of $('lk-sw').children) b.classList.toggle('selected', !!curCol && b.style.background === probe.style.background);
  });
  sections[0].before(tabs); show(0);
  for (const id of ['lk-sk', 'lk-dances']) {
    const root = $(id);
    const add = () => {
      if (!root.children.length || root.querySelector('.lb-more')) return;
      const b = el('button', 'lb-more', id === 'lk-sk' ? 'MORE OUTFITS IN THE SHOP' : 'MORE DANCES IN THE SHOP'); b.type = 'button';
      b.onclick = () => document.querySelector('.tab[data-t="shop"]').click(); root.append(b);
    };
    new MutationObserver(add).observe(root, { childList: true }); add();
  }

  // ---- a lit stage for your character in the lobby ----
  const stage = new THREE.Group(); stage.position.copy(LB); stage.userData.lobbyGuest = true; scene.add(stage); // or the lobby hides it with the rest of the world
  // A smaller one for every friend standing beside you.
  const mates = new Map();
  let small = null;
  function friendStages() {
    const here = window.icParty ? window.icParty.friends : new Map();
    for (const [id, s] of mates) if (!here.has(id)) { scene.remove(s); mates.delete(id); }
    for (const [id, f] of here) {
      let s = mates.get(id);
      if (!s) { s = small.clone(); s.userData.lobbyGuest = true; mates.set(id, s); scene.add(s); }
      s.visible = mode === 'lobby' && f.mesh.visible;
      s.position.set(f.mesh.position.x, 0, f.mesh.position.z);
    }
  }
  const flat = (geometry, color, opacity, y) => {
    const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: THREE.DoubleSide, fog: false }));
    m.position.y = y; stage.add(m); return m;
  };
  flat(new THREE.CylinderGeometry(1.35, 1.55, .28, 48), 0x1b2355, 1, -.16);
  flat(new THREE.CylinderGeometry(1.2, 1.2, .03, 48), 0x34408a, 1, -.015);
  const rim = flat(new THREE.TorusGeometry(1.36, .035, 8, 64), 0xffd36b, 1, -.02); rim.rotation.x = Math.PI / 2;
  const halo = flat(new THREE.RingGeometry(1.6, 1.95, 48), 0x8f6bff, .35, -.28); halo.rotation.x = -Math.PI / 2;
  const dashes = new THREE.Group(); stage.add(dashes);
  for (let i = 0; i < 12; i++) {
    const d = new THREE.Mesh(new THREE.RingGeometry(1.72, 1.82, 6, 1, i * Math.PI / 6, .24), new THREE.MeshBasicMaterial({ color: 0x4dd8ff, side: THREE.DoubleSide, fog: false }));
    d.rotation.x = -Math.PI / 2; d.position.y = -.27; dashes.add(d);
  }
  small = stage.clone(); small.remove(small.children[small.children.length - 1]); small.scale.set(.56, 1, .56); // without the spinning dashes
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  (function turn(t) {
    requestAnimationFrame(turn);
    stage.visible = mode === 'lobby';
    friendStages();
    if (!stage.visible || calm.matches) return;
    dashes.rotation.y = t / 4000; halo.material.opacity = .25 + Math.sin(t / 600) * .12;
  })(0);
})();
