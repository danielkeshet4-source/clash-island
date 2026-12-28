// Bots on the big island: they ride the turtle, jump, glide, look for weapons, and are simulated
// in a simple way while nobody is near enough to see them. Also the lifts inside tall buildings.
window.BOTS = (() => {
  'use strict';
  const T3 = THREE, host = () => !window.icNetActive || !!(window.icNetIsHost && window.icNetIsHost()), ground = p => riverBedHeight(p.x, p.z) + .04;
  // Everyone who can see: this player, and online also the others.
  const watchers = () => { const list = ph === 'bus' ? [bus.position] : [me]; if (window.icNetActive && window.icNetOthers) for (const p of window.icNetOthers.values()) list.push(p.mesh.position); return list; };
  // A squad jumps together.
  function board(b, i) { b.jumpTo = null; b.air = { state: 'bus', at: b.team == null ? 2.5 + (i * 7.3 + R() * 6) % 37 : 2.5 + (b.team * 11.7) % 35 + (i % 4) * .5 }; b.armed = false; b.m.position.set(0, 600, 0); b.m.visible = false; setAvatarHeldWeapon(b.m, 0, 0); b.kite = b.m.userData.kite; if (!b.kite) { b.kite = b.m.userData.kite = new T3.Mesh(glider.geometry, glider.material); b.kite.position.y = 3; b.m.add(b.kite); } b.kite.visible = false; }
  const limit = () => waves.on || waves.next && waves.next.until < 50 ? Math.max(130, waves.next ? waves.next.reach - 60 : 140) : 1850;
  function leap(b) {
    b.air.state = 'fall'; b.air.vy = -5; b.m.position.copy(bus.position); b.m.position.y -= 4; b.m.visible = true; const p = b.m.position, mate = b.team != null && bots.find(o => o !== b && o.team === b.team && o.jumpTo); if (mate) { b.site = mate.site; b.air.to = b.jumpTo = [mate.jumpTo[0] + Math.cos(b.off) * 5, mate.jumpTo[1] + Math.sin(b.off) * 5]; return; } let best = null; for (let i = 0; i < 6 && !best; i++) { const s = BW.placeNear(p.x, p.z, 620, limit()); if (s && !BW.state(s).taken) best = s; } b.site = best; b.air.to = b.jumpTo = best ? BW.doorOf(best) : [p.x * .8, p.z * .8]; if (best) BW.state(best).taken = true;
  }
  function fly(b, dt) {
    const a = b.air, p = b.m.position; if (a.state === 'bus') { if (host() && (ph === 'bus' ? busT >= a.at : t > a.at)) { if (ph !== 'bus') { const k = -1960 + Math.min(39.5, a.at) * 98, q = busRoute; bus.position.set(q.c * k - q.s * q.o, 230, q.s * k + q.c * q.o); } leap(b); } return; }
    // A new host takes over a bot that is already in the air.
    if (!a.to) { a.to = [p.x * .97, p.z * .97]; a.vy = a.state === 'glide' ? -7 : -30; }
    const dx = a.to[0] - p.x, dz = a.to[1] - p.z, d = Math.hypot(dx, dz) || 1, g = ground(p), high = p.y - g; if (a.state === 'fall' && high < d * .36 + 14) { a.state = 'glide'; b.kite.visible = true; }
    const v = Math.min(d / dt, a.state === 'glide' ? 21 : 26); p.x += dx / d * v * dt; p.z += dz / d * v * dt; a.vy = a.state === 'glide' ? -7 : Math.max(-38, a.vy - 30 * dt); p.y += a.vy * dt; if (d > 2) b.m.rotation.y = Math.atan2(-dx, -dz); anim(b.m, 0, a.state); b.m.rotation.x = a.state === 'fall' ? -1.1 : -.12;
    if (p.y <= g) { p.y = g; b.air = null; b.kite.visible = false; b.m.rotation.x = 0; b.last = null; b.lootAt = 0; }
  }
  function arm(b, s) {
    b.armed = true; b.site = null; setAvatarHeldWeapon(b.m, b.weaponId, b.weaponTier); b.reactAt = t + 1.2 + R(); if (!s) return; const st = BW.state(s), live = BW.sites.get(s.id); st.open.add(0);
    if (live) { if (live.h) live.h.doorOpen = true; const c = live.chests.find(q => q.spot === 0 && !q.open); if (c) { c.open = true; c.prog = 1; c.openAnim = 0; scene.remove(c.beam); } }
  }
  // Walk toward a point. Close to someone who can see it, walls count; far away they do not.
  function walk(b, x, z, speed, dt, solid) { const p = b.m.position, d = Math.hypot(x, z) || 1; if (b.detour > 0) { b.detour -= dt; const c = Math.cos(b.side), s = Math.sin(b.side), o = x; x = o * c - z * s; z = o * s + z * c; } const v = Math.min(speed, d / Math.max(dt, .001)); p.x += x / d * v * dt; p.z += z / d * v * dt; if (solid) { const ox = p.x, oz = p.z; push(p, .5, p.y); if (Math.hypot(p.x - ox, p.z - oz) > v * dt * .6) { b.stuck = (b.stuck || 0) + dt; if (b.stuck > .5) { b.stuck = 0; b.detour = 1 + R(); b.side = R() < .5 ? -1.4 : 1.4; } } } p.y = ground(p); const f = floodAt(p.x, p.z); if (f > p.y + 1.5) p.y = f - 1.15; b.m.rotation.y = Math.atan2(-x, -z); }
  // Returns true when this bot is completely handled here.
  function step(b, dt) {
    if (M.training || duelModeActive) return false; if (b.armed === undefined) b.armed = true;
    if (b.air) { if (host()) fly(b, dt); else follow(b, dt); return true; }
    const p = b.m.position; let near = 1e9; for (const w of watchers()) near = Math.min(near, Math.hypot(w.x - p.x, w.z - p.z)); b.near = near; b.m.visible = near < ({ high: 420, low: 170 }[localStorage.getItem('icQuality')] || 250);
    if (!host()) { if (b.net && b.net.g && !b.armed) { b.armed = true; setAvatarHeldWeapon(b.m, b.weaponId, b.weaponTier); } if (b.armed && near < 230) return false; follow(b, dt); return true; }
    if (b.armed && near < 230) return false;
    // Waves hurt far bots too.
    b.slow = (b.slow || 0) + dt; const every = near < 420 ? 0 : .2; if (b.slow < every) return true; const T = b.slow; b.slow = 0;
    if (waves.on && touchesWave(p)) { if (!window.icNetActive) { b.hp -= waves.damage * T; if (b.hp <= 0) { botDie(b); return true; } } else if (ck() >= (b.waveAt || 0)) { b.waveAt = ck() + 1; window.icNetBotWave(b.id); } }
    const flee = botFlees(p); if (b.armed && window.DRIVE && DRIVE.bot(b, T, near, flee)) return true;
    if (!b.armed) {
      const lead = squadLead(b); if (lead !== b && lead.site) b.site = lead.site;
      if (!b.site || Math.hypot(b.site.x, b.site.z) > limit()) { b.site = BW.placeNear(p.x, p.z, 260, limit()); b.lootAt = 0; } if (!b.site) { walk(b, -p.x, -p.z, 8, T, false); return true; }
      const [x, z] = BW.doorOf(b.site), d = Math.hypot(x - p.x, z - p.z); if (d > 1.6 && !(b.lootAt > 0)) { walk(b, x - p.x, z - p.z, 8.4, T, near < 120); if (near < 260) anim(b.m, 1, 'ground'); } else { b.lootAt = (b.lootAt || 0) + T; if (near < 260) anim(b.m, 0, 'ground'); if (b.lootAt > 3.5) arm(b, BW.state(b.site).open.has(0) && R() < .4 ? null : b.site); } return true;
    }
    const foe = nearestEnemyBot(b);
    if (foe && !flee) { b.cd -= T; if (b.cd <= 0) { b.cd = 1.8 + R(); if (R() < .5) { if (window.icNetActive) window.icNetBotFight(b.id, foe.id); else { foe.hp -= 12; if (foe.hp <= 0) botDie(foe); } } } if (near < 260) { b.m.rotation.y = Math.atan2(p.x - foe.m.position.x, p.z - foe.m.position.z); anim(b.m, 0, 'ground'); } p.y = ground(p); return true; }
    let go = flee; if (!go) { if (b.carGoal) go = { x: b.carGoal.x - p.x, z: b.carGoal.z - p.z }; else go = botTravel(b, T); } const moving = !!(go.x || go.z); if (moving) walk(b, go.x, go.z, 8.4, T, false); if (near < 260) anim(b.m, moving ? 1 : 0, 'ground'); return true;
  }
  // On the other players' screens a bot follows what the host reports.
  function follow(b, dt) { const n = b.net; if (!n) return; if (n.s === 3) return; if (b.air) { b.m.visible = true; if (n.s) b.air.state = n.s === 2 ? 'glide' : 'fall'; if (!n.s && Math.abs(n.y - b.m.position.y) < 2) { b.air = null; b.kite.visible = false; b.m.rotation.x = 0; } } const k = 1 - Math.exp(-dt * 10), p = b.m.position; if (Math.hypot(n.x - p.x, n.z - p.z) > 60) p.set(n.x, n.y, n.z); p.x += (n.x - p.x) * k; p.z += (n.z - p.z) * k; p.y += (n.y - p.y) * k; b.m.rotation.y += Math.atan2(Math.sin(n.yaw - b.m.rotation.y), Math.cos(n.yaw - b.m.rotation.y)) * k; if (n.s) { b.m.visible = true; b.kite.visible = n.s === 2; anim(b.m, 0, n.s === 2 ? 'glide' : 'fall'); } else { if (b.air && b.air.state !== 'bus') b.kite.visible = false; anim(b.m, Math.hypot(n.x - p.x, n.z - p.z) > .3 ? 1 : 0, 'ground'); } }

  // ---------- lifts ----------
  let ride = 0;
  function lift(busy) {
    if (busy || ph !== 'ground' || duelModeActive || window.DRIVE && DRIVE.mine) return; for (const l of BW.lifts) {
      if (Math.abs(me.z - l.z) > 1.3 || me.x > l.x - .9 || me.x < l.x - 2.9) continue; const up = Math.abs(me.y - l.h) < 1.2, at = Math.round((me.y - .15) / 3.1), low = at >= 0 && at < l.floors && Math.abs(me.y - CI.STORY(at)) < .7; if (!up && !low) continue;
      $('hint').textContent = up ? 'E  -  LIFT DOWN TO THE LOBBY' : 'E  -  LIFT UP TO THE ROOF'; if (jp.e && !eLock && ck() > ride) { ride = ck() + 1.2; eLock = true; jp.e = 0; K.e = 0; me.set(l.x - 1.9, up ? .16 : l.h + .1, l.z); vy = 0; moveVel.x = moveVel.z = 0; yaw = Math.PI / 2; toast(up ? 'LOBBY' : 'ROOF'); dip = .6; } return;
    }
  }
  return { board, step, lift, fly };
})();
