/* The check next to a name: blue for an admin, gold for a super admin.
   The server alone says who has one (control-server.js), by connection, so copying a name does not bring the check. */
window.BADGE = (() => {
  let ids = {}, names = {}; const bodies = new Map(), COLORS = ['', '#1d8bf1', '#f2b21b'];
  const css = document.createElement('style');
  css.textContent = `.icCheck{display:inline-block;width:1.05em;height:1.05em;margin-inline-start:.3em;vertical-align:-.17em;flex:none;pointer-events:none}#pname{white-space:nowrap}.icCheck svg{display:block;width:100%;height:100%}`;
  document.head.append(css);
  const he = () => localStorage.getItem('icLanguage') === 'he';
  const own = () => (window.icNetId ? icNetId() : '');
  const level = id => ids[id === 'me' ? own() : id] || 0;
  // A label remembers whose name it holds, so the check appears and goes away while the label is on the screen.
  function draw(n) {
    const v = n.dataset.bid !== undefined ? level(n.dataset.bid) : names[n.dataset.bname] || 0, old = n.querySelector(':scope > .icCheck');
    if (old && Number(old.dataset.v) === v) return; if (old) old.remove(); if (!v) return;
    const mark = document.createElement('span'); mark.className = 'icCheck'; mark.dataset.v = v; mark.setAttribute('role', 'img'); mark.setAttribute('aria-label', v === 2 ? (he() ? 'סופר אדמין' : 'Super admin') : he() ? 'אדמין' : 'Admin');
    mark.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="${COLORS[v]}"/><path d="M6.6 12.6l3.6 3.6 7.2-7.8" fill="none" stroke="${v === 2 ? '#3a2500' : '#fff'}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const after = [...n.childNodes].find(c => c.nodeType === 3); if (after) after.after(mark); else n.append(mark);
  }
  function refresh() {
    document.querySelectorAll('[data-bid],[data-bname]').forEach(draw);
    const all = new Map(bodies); if (typeof meG !== 'undefined') all.set(meG, 'me'); if (window.icNetOthers) for (const [id, p] of icNetOthers) all.set(p.mesh, id);
    for (const [g, id] of all) { if (!g.parent) { bodies.delete(g); continue; } const v = level(id); if ((g.userData.badge || 0) !== v) { g.userData.badge = v; if (g.userData.nameText) setAvatarNameTag(g, g.userData.nameText); } }
  }
  setInterval(refresh, 500);
  return {
    COLORS, level, refresh,
    set(d) { ids = (d && d.ids) || {}; names = (d && d.names) || {}; refresh(); },
    put(n, id) { n.dataset.bid = id || ''; draw(n); return n; },
    putName(n, name) { n.dataset.bname = String(name).normalize('NFC').trim().toLowerCase(); draw(n); return n; },
    body(g, id) { bodies.set(g, id); }
  };
})();
