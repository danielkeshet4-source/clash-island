// Friends in your group: they stand next to you in the lobby, dance with you and chat.
(function () {
  const css = document.createElement('style');
  css.textContent = `
#partyCard{max-height:calc(100vh - 20px);overflow:auto}
@media (max-height:560px){#partyCard{padding:12px 18px}#partyCard h2{margin:0}#partyCard p{margin:4px 0}}
#partyChat{position:fixed;left:14px;bottom:14px;z-index:20;width:min(300px,60vw);display:none;flex-direction:column;gap:6px;pointer-events:none;font:600 13px Rubik,sans-serif;direction:ltr}
#partyChat.on,#partyChat.cmd{display:flex}
body:not(.play) #partyChat{bottom:104px}
@media (max-height:560px){body:not(.play) #partyChatLog{max-height:64px}body:not(.play) #partyChat{bottom:80px}}
#partyChatLog{display:flex;flex-direction:column;gap:3px;max-height:150px;overflow:hidden;justify-content:flex-end}
#partyChatLog p{margin:0;padding:5px 9px;border-radius:8px;background:rgba(8,14,34,.82);color:#fff;overflow-wrap:anywhere;unicode-bidi:plaintext}
#partyChatLog b{color:#ffd23f;margin-right:6px}
#partyChatRow{display:flex;gap:6px;pointer-events:auto}
#partyChatRow input{flex:1;min-width:0;padding:9px 10px;border-radius:8px;border:1px solid #ffffff55;background:rgba(8,14,34,.9);color:#fff;font:600 13px Rubik,sans-serif}
#partyChatRow button{padding:0 12px;border:0;border-radius:8px;background:#ffd23f;color:#21183c;font:800 12px Rubik,sans-serif;cursor:pointer}
#partyChatRow button.alt{background:#7c5cff;color:#fff}
body.play #partyChat{left:auto;right:12px;bottom:210px;width:min(260px,44vw)}
body.play #partyChatRow{display:none}
body.play #partyChat.typing #partyChatRow{display:flex}
body.play #partyChatLog p{opacity:0;transition:opacity .4s}
body.play #partyChatLog p.fresh,body.play #partyChat.typing #partyChatLog p{opacity:1}
body.play #partyChatDance{display:none}
#partyChatOpen{display:none;pointer-events:auto;align-self:flex-end;border:0;border-radius:8px;padding:7px 12px;background:rgba(8,14,34,.85);color:#fff;font:800 11px Rubik,sans-serif}
body.play #partyChatOpen{display:block}
@media (pointer:coarse){body.play #partyChat{left:12px;right:auto;top:64px;bottom:auto}body.play #partyChatOpen{order:-1;align-self:flex-start}#danceChip,#viewChip{display:none}}@media (pointer:coarse) and (orientation:portrait){body.play #partyChat{top:96px}}`;
  document.head.append(css);

  const box = document.createElement('div');
  box.id = 'partyChat';
  box.innerHTML = '<div id="partyChatLog" aria-live="polite"></div><button id="partyChatOpen" type="button">CHAT (ENTER)</button>' +
    '<div id="ctlHints"></div><form id="partyChatRow" autocomplete="off"><input id="partyChatText" maxlength="120" placeholder="Message your group"><button type="submit">SEND</button><button id="partyChatDance" class="alt" type="button">DANCE</button></form>';
  document.body.append(box);
  const log = box.querySelector('#partyChatLog'), form = box.querySelector('#partyChatRow'), input = box.querySelector('#partyChatText');

  const friends = new Map();
  let sock = null;

  function line(name, text, id) {
    const p = document.createElement('p'), b = document.createElement('b');
    b.textContent = name; if (id) BADGE.put(b, id); p.append(b, document.createTextNode(text)); p.className = 'fresh';
    log.append(p);
    while (log.children.length > 6) log.firstChild.remove();
    setTimeout(() => p.classList.remove('fresh'), 7000);
  }
  const hintBox = box.querySelector('#ctlHints');
  // "/" and a command, for admins. Anything else is an ordinary message to the group.
  function hints() {
    const list = window.POSSESS && window.icChatOpen ? POSSESS.hints(input.value) : [];
    hintBox.replaceChildren(...list.slice(0, 18).map(h => { const b = document.createElement('button'); b.type = 'button'; b.textContent = h.label; b.addEventListener('pointerdown', e => e.preventDefault()); b.addEventListener('click', () => { input.value = h.text; if (h.run) form.requestSubmit(); else { input.focus(); hints(); } }); return b; }));
    return list;
  }
  input.addEventListener('input', hints);
  setInterval(() => { if (window.icChatOpen && input.value.startsWith('/') && input.value.includes(' ')) hints(); }, 700);
  function openChat() {
    window.icChatOpen = true;
    box.classList.add('typing');
    if (document.pointerLockElement) document.exitPointerLock();
    K = {}; jp = {}; down = false;
    input.focus();
  }
  function closeChat() {
    if (!window.icChatOpen) return;
    box.classList.remove('typing'); hintBox.textContent = ''; input.blur();
    if (mode === 'play' && !TOUCH) requestGamePointerLock();
    setTimeout(() => { window.icChatOpen = false; }, 250);
  }
  if (TOUCH) box.querySelector('#partyChatOpen').textContent = 'CHAT';
  box.querySelector('#partyChatOpen').addEventListener('click', openChat);
  box.querySelector('#partyChatDance').addEventListener('click', () => playShopDance());
  form.addEventListener('submit', e => {
    e.preventDefault();
    const text = input.value.trim();
    if (text && window.POSSESS && POSSESS.isCommand(text)) POSSESS.run(text, line);
    else if (text && sock) sock.emit('partyChat', { text });
    input.value = '';
    if (mode === 'play') closeChat();
  });
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Tab') { e.preventDefault(); const first = hints()[0]; if (first) { input.value = first.text; hints(); } return; }
    if (e.key === 'Escape') { input.value = ''; closeChat(); }
    else if (e.key === 'Enter' && !input.value.trim()) { e.preventDefault(); closeChat(); }
  });
  addEventListener('keydown', e => {
    if ((e.code === 'Slash' || e.code === 'NumpadDivide') && mode === 'play' && box.classList.contains('cmd') && !window.icChatOpen && !quickSettingsOpen && !inventoryOpen && e.target.tagName !== 'INPUT') { e.preventDefault(); openChat(); input.value = '/'; hints(); if (window.POSSESS) POSSESS.crowd(false); return; }
    if (e.key === 'Enter' && mode === 'play' && (box.classList.contains('on') || box.classList.contains('cmd')) && !window.icChatOpen && e.target.tagName !== 'INPUT') { e.preventDefault(); openChat(); }
  });

  function remove(id) {
    const f = friends.get(id);
    if (!f) return;
    scene.remove(f.mesh); AVATARS.delete(f.mesh); friends.delete(id);
  }
  function update(data, myId) {
    const others = (data.members || []).filter(m => m.id !== myId);
    const before = new Set([...friends.values()].map(f => f.name)); // a friend who reconnects did not just join
    for (const id of [...friends.keys()]) if (!others.some(m => m.id === id)) remove(id);
    for (const m of others) {
      let f = friends.get(m.id);
      if (!f) {
        f = { mesh: bunnyPlayer(), dance: '', until: 0, name: m.name };
        f.mesh.userData.lobbyGuest = true;
        friends.set(m.id, f); scene.add(f.mesh); BADGE.body(f.mesh, m.id);
        if (!before.has(m.name)) line(m.name, 'joined the group', m.id);
      }
      f.name = m.name;
      const look = JSON.stringify([m.appearance, m.name]);
      if (f.look !== look) { f.look = look; applyRabbitAppearance(f.mesh, m.appearance, m.name); }
    }
    box.classList.toggle('on', !!data.code);
  }

  window.icParty = {
    attach(socket) {
      sock = socket;
      sock.on('partyChat', d => line(d.name, d.text, d.id));
      sock.on('partyEmote', d => {
        const f = friends.get(d.id);
        if (f) { f.dance = d.dance; f.until = performance.now() + 14000; f.mesh.userData.danceId = ''; }
      });
    },
    update,
    clear() { for (const id of [...friends.keys()]) remove(id); box.classList.remove('on'); log.textContent = ''; closeChat(); },
    emote(dance) { if (sock && sock.connected && friends.size) sock.emit('partyEmote', { dance }); },
    friends
  };

  // Friends stand on either side of you on the lobby stage.
  const SPOTS = [[-2.1, .5], [2.2, .9], [-4, 1.8]];
  (function tick() {
    requestAnimationFrame(tick);
    let i = 0;
    for (const f of friends.values()) {
      const spot = SPOTS[i++ % SPOTS.length];
      f.mesh.visible = mode === 'lobby';
      if (!f.mesh.visible) continue;
      f.mesh.position.set(LB.x + spot[0], 0, LB.z + spot[1]);
      f.mesh.rotation.y = 0;
      f.mesh.userData.dance = performance.now() < f.until ? f.dance : '';
      if (f.mesh.userData.nameTag) f.mesh.userData.nameTag.visible = false;
      anim(f.mesh, 0);
    }
  })();
})();
