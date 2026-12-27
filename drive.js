// Driving: getting in and out, moving cars, bumping, damage, bot drivers, passengers and sound.
(() => {
  'use strict';
  const T3 = THREE, C = CWCARS, PI = Math.PI, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const online = () => !!window.icNetActive, host = () => !online() || !!(window.icNetIsHost && window.icNetIsHost());
  const myId = () => online() ? window.icNetId() : 'ME', isBot = id => typeof id === 'string' && id.includes('BOT_'), send = (ev, d) => { if (window.icNetSend) window.icNetSend(ev, d); };
  const wreck = new T3.MeshLambertMaterial({ color: 0x1b1a19 });

  const cars = C.CARS.map((q, i) => {
    const c = C.fresh(q), view = ISLAND.cars[i]; c.view = view; c.seats = [null, null, null, null]; c.input = { gas: 0, steer: 0, hand: false }; c.mats = view.body.map(m => m.material);
    view.m.rotation.order = 'YXZ'; view.m.matrixAutoUpdate = true; for (const m of view.body) m.userData.ref.car = c;
    const at = CI.near.indexOf(view.show); if (at >= 0) CI.near.splice(at, 1);
    const top = view.shape.body[1][1], K = C.KINDS[c.kind];
    c.cols = C.circles(c).map(([x, z, r]) => { const o = { type: 'car', x, z, r, y1: top, car: c }; O.push(o); return o; });
    c.tops = C.circles(c).map(([x, z, r]) => { const o = { type: 'carTop', x, z, hx: r * .7, hz: r * .7, y0: 0, y1: top, nc: true, car: c }; O.push(o); return o; });
    c.top = top; c.K = K; c.snaps = []; return c;
  });

  // ---------- the world as the wheels see it ----------
  const env = {
    ground(x, z, y) { let g = riverBedHeight(x, z); if (BIG.stations.some(s => Math.abs(s.x - x) < 14 && Math.abs(s.z - z) < 14)) g += .1; for (const o of nearO(x, z)) { if (o.r || o.ng || o.car || o.duelSolid || o.duelBuild) continue; if (Math.abs(x - o.x) > o.hx || Math.abs(z - o.z) > o.hz) continue; const top = o.ramp ? o.y0 + (o.y1 - o.y0) * clamp(((x - o.x) * o.ramp[0] + (z - o.z) * o.ramp[1] + o.half) / (2 * o.half), 0, 1) : o.y1; if (top <= y + .75 && top > g) g = top; } return g; },
    road: (x, z) => CI.paved(x, z),
    depth(x, y, z) { const f = floodAt(x, z); if (f > -90 && f > y) return f - y; return 0; },
    fast: (x, z) => CI.fast(x, z)
  };
  // Push the car out of whatever it touches. Returns how hard it hit.
  function collide(c, own) {
    let hard = 0;
    for (let i = 0; i < 3; i++) {
      let [cx, cz, r] = C.circles(c)[i];
      for (const o of nearO(cx, cz).slice()) {
        if (o.car === c || o.nc || o.ng || o.duelSolid || o.duelBuild || o.type === 'treeCanopy' || o.type === 'houseDoor' && o.house && o.house.doorOpen) continue;
        let nx, nz, pen;
        if (o.r) {
          if (c.y + .35 > o.y1 || c.y + 1.7 < (o.y0 || 0)) continue;
          const dx = cx - o.x, dz = cz - o.z, d = Math.hypot(dx, dz) || 1e-4; pen = o.r + (o.thick || 0) + r - d; if (pen <= 0) continue; nx = dx / d; nz = dz / d;
        } else {
          if (o.y1 <= c.y + .5 || o.y0 >= c.y + 1.6) continue;
          const px = clamp(cx, o.x - o.hx, o.x + o.hx), pz = clamp(cz, o.z - o.hz, o.z + o.hz), dx = cx - px, dz = cz - pz, d = Math.hypot(dx, dz);
          if (d >= r) continue;
          if (d > 1e-4) { nx = dx / d; nz = dz / d; pen = r - d; }
          else { const ex = o.hx - Math.abs(cx - o.x), ez = o.hz - Math.abs(cz - o.z); if (ex < ez) { nx = Math.sign(cx - o.x) || 1; nz = 0; pen = ex + r; } else { nx = 0; nz = Math.sign(cz - o.z) || 1; pen = ez + r; } }
        }
        const into = -(c.vx * nx + c.vz * nz), tree = o.tree || (o.type === 'tree' ? o : null);
        // A fast car knocks a tree over and loses much of its speed.
        if (tree && into > 11) { fellTree(tree, { x: c.x, z: c.z }, own, false); if (!own && online()) send('treeDown', { i: tree.id }); c.vx *= .6; c.vz *= .6; hard = Math.max(hard, 13); continue; }
        c.x += nx * pen; c.z += nz * pen; cx += nx * pen; cz += nz * pen;
        if (into > 0) { c.vx += nx * into * 1.18; c.vz += nz * into * 1.18; hard = Math.max(hard, into); }
      }
    }
    const rr = Math.hypot(c.x, c.z); if (rr > CI.EDGE - 4) { const k = (CI.EDGE - 4) / rr; c.x *= k; c.z *= k; c.vx *= .5; c.vz *= .5; }
    return hard;
  }
  // Colliders and the picture follow the numbers.
  function settle(c, force) {
    if (!force && c.shown && Math.abs(c.x - c.shown[0]) + Math.abs(c.z - c.shown[1]) + Math.abs(c.a - c.shown[2]) + Math.abs(c.y - c.shown[3]) + Math.abs(c.pitch - c.shown[4]) < .002) return;
    c.shown = [c.x, c.z, c.a, c.y, c.pitch]; c.view.m.position.set(c.x, c.y + .09, c.z); c.view.m.rotation.set(c.pitch, c.a, c.roll);
    const list = C.circles(c); for (let i = 0; i < 3; i++) { const [x, z] = list[i]; moveO(c.cols[i], x, z); moveO(c.tops[i], x, z); c.cols[i].y0 = c.tops[i].y0 = c.y; c.cols[i].y1 = c.tops[i].y1 = c.y + c.top; }
  }

  // ---------- seats ----------
  const carOf = id => cars.find(c => c.seats.includes(id)) || null;
  const botById = id => bots.find(b => b.id === id);
  const seatHeight = (c, i) => c.kind === 'pickup' && i > 1 ? .62 : c.kind === 'family' ? -.08 : .1;
  // Lower legs would stick out under the floor, so they are hidden while seated.
  const shins = (mesh, on) => { if (on && mesh.userData.legsOff) { mesh.userData.legsOff = false; mesh.userData.lean = 0; mesh.userData.gun = null; mesh.traverse(n => { if (/^leg_[LR]$/.test(n.name)) n.visible = true; }); } if (mesh.userData.seated === !on && on) return; mesh.userData.seated = !on; mesh.traverse(n => { if (/^shin_[LR]$/.test(n.name)) n.visible = on; }); };
  function sit(mesh, c, i) {
    shins(mesh, false);
    const [x, z] = C.seat(c, i), y = seatHeight(c, i);
    mesh.position.set(x, c.y + y, z); mesh.rotation.order = 'YXZ'; mesh.scale.setScalar(.74); mesh.rotation.y = c.a + PI; lean(mesh, c, i);
  }
  // Would a person bump into something solid here? The car itself does not count.
  function solidAt(x, z, y, r, c) {
    for (const o of nearO(x, z)) {
      if (o.car === c || o.nc || o.ng || o.duelSolid || o.duelBuild || o.type === 'treeCanopy' || o.type === 'houseDoor' && o.house && o.house.doorOpen) continue;
      if (o.y1 <= y + .5 || (o.y0 || 0) >= y + 1.7) continue;
      if (o.r) { const d = Math.hypot(x - o.x, z - o.z); if (o.type === 'houseShell' ? Math.abs(d - o.r) < r + (o.thick || 0) : d < o.r + r) return true; }
      else if (Math.hypot(Math.max(0, Math.abs(x - o.x) - o.hx), Math.max(0, Math.abs(z - o.z) - o.hz)) < r) return true;
    }
    return false;
  }
  function spot(c) {
    const s = Math.sin(c.a), q = Math.cos(c.a), out = c.K.r + .85, long = c.K.half + .9; let best = null, cost = 1e9;
    for (const [l, f] of [[out, .2], [-out, .2], [out, -1.4], [-out, -1.4], [0, -long], [0, long]]) {
      const p = { x: c.x + q * l + s * f, z: c.z - s * l + q * f }; let clear = !solidAt(p.x, p.z, c.y, .5, c);
      // Nobody climbs out through a wall: the whole way from the middle of the car must be free.
      for (let k = .1; clear && k < 1; k += .1) if (solidAt(c.x + (p.x - c.x) * k, c.z + (p.z - c.z) * k, c.y, .12, c)) clear = false;
      if (!clear) continue; const w = riverBedHeight(p.x, p.z) < -1 ? 3 : 0; if (w < cost) { cost = w; best = p; }
    }
    // Boxed in on every side: climb out onto the roof.
    return best || { x: c.x, z: c.z, y: c.y + c.top };
  }
  function enter(c, id) {
    if (online()) { send('carEnter', isBot(id) ? { id: c.id, bot: id } : { id: c.id }); return; }
    const i = c.seats.indexOf(null), side = who => who === 'ME' ? 'ME' : (botById(who) || {}).team;
    // Only squad mates share a car.
    if (i < 0 || c.seats.some(s => s && side(s) !== side(id))) return; c.seats[i] = id; if (id === 'ME') boarded(c, i);
  }
  function boarded(c, i) {
    const was = api.mine; api.mine = c; api.driving = i === 0; api.seat = i; c.sim = i === 0 || c.sim && was === c; bm = false; ads = false; healT = 0; danceUntil = 0; look = 0; if (was !== c) yaw = c.a + PI;
    toast(i ? 'YOU ARE A PASSENGER · YOU CAN SHOOT' : TOUCH ? 'STEER WITH THE STICK · GAS AND BRAKE ON THE RIGHT' : 'W GAS · S BRAKE · A D STEER · SHIFT TURBO · SPACE HANDBRAKE · E OUT');
    if (!i) horn(.05, 90, .25);
  }
  function drop(id) { const c = carOf(id); if (!c) return null; const i = c.seats.indexOf(id); c.seats[i] = null; if (i === 0) c.input = { gas: 0, steer: 0, hand: false }; return c; }
  function out() {
    const c = api.mine; if (!c) return; api.mine = null; api.driving = false; left = performance.now();
    const p = spot(c), swim = env.depth(c.x, c.y, c.z) > 1; me.set(p.x, p.y !== undefined ? p.y : swim ? Math.max(c.y, waterTop(me) - 1.15) : Math.max(c.y, gy(p.x, p.z, c.y + .6)), p.z); vy = 0; moveVel.x = c.vx * .3; moveVel.z = c.vz * .3; meG.scale.setScalar(1); shins(meG, true); myTag(true); meG.rotation.set(0, yaw, 0);
  }
  // Your own name plate would float right in front of the road.
  const myTag = on => { if (meG.userData.nameTag) meG.userData.nameTag.visible = on; };
  let left = -9999, look = 0, lastYaw = 0, lastA = 0;
  function exit() {
    if (!api.mine || mode !== 'play') return false; if (inventoryOpen) return false;
    const id = myId(), c = api.mine; out(); if (online()) { drop(id); send('carExit', {}); } else drop(id);
    jp.e = 0; if (Math.abs(c.v) > 12) hurt(4); return true;
  }

  // ---------- damage ----------
  function damage(c, d) { if (c.dead || c.burn > 0) return; if (online()) { send('carDamage', { id: c.id, dmg: d }); return; } c.hp = Math.max(0, c.hp - d); if (c.hp <= 0) ignite(c); }
  function ignite(c) { c.hp = 0; c.burn = C.BURN; if (api.mine === c) toast(TOUCH ? 'THE CAR IS ON FIRE · TAP EXIT!' : 'THE CAR IS ON FIRE · PRESS E TO GET OUT!'); }
  function boom(c) {
    if (c.dead) return; c.dead = true; c.burn = 0; c.hp = 0; c.vx = c.vz = 0; for (const m of c.view.body) m.material = wreck;
    const p = new T3.Vector3(c.x, c.y + 1, c.z); burst(p, 0xffb13d, 40, 13, 1.1, 8); burst(p, 0x3a3533, 30, 7, 2.2, -2); debris.shatter(p, 0x4a4f54, 26, 6, .4); const d = Math.hypot(me.x - c.x, me.z - c.z); if (d < 60) { shake += 1.6 * (1 - d / 60); noise(.5 * (1 - d / 60), 1.1); }
    const inside = c.seats.slice(), mine = api.mine === c; if (mine) out();
    for (const id of inside) { if (!isBot(id)) continue; const b = botById(id); if (b) stepOut(b, c); }
    c.seats = [null, null, null, null];
    if (online()) return; // the server decides who is hurt
    if (mine) hurt(35); else if (d < 6 && ph === 'ground') hurt(15);
    for (const b of bots.slice()) if (!b.dead) { const near = inside.includes(b.id) ? 35 : Math.hypot(b.m.position.x - c.x, b.m.position.z - c.z) < 6 ? 15 : 0; if (near) { b.hp -= near; if (b.hp <= 0) botDie(b); } }
  }
  // Being hit by a car hurts a little and throws you aside.
  const struck = new Map();
  function runOver(c, driver) {
    const v = Math.abs(c.v), dmg = C.bump(c.v); if (!dmg) return; const s = Math.sin(c.a), q = Math.cos(c.a), now = ck();
    const hit = (id, p) => { const dx = p.x - c.x, dz = p.z - c.z, f = dx * s + dz * q, l = dx * q - dz * s; if (Math.abs(l) > c.K.r + .5 || Math.abs(f) > c.K.half + .55 || Math.abs((p.y || 0) - c.y) > 1.5 || now < (struck.get(id) || 0)) return 0; struck.set(id, now + 1.3); return Math.sign(l) || 1; };
    const team = id => id === myId() ? (online() ? Number(window.icNetTeam) : -1) : isBot(id) ? (botById(id) || {}).team : (netPlayersTeam(id)), mineTeam = team(driver);
    if (driver !== myId() && ph === 'ground' && !api.mine && !(online() && mineTeam === Number(window.icNetTeam))) { const side = hit('ME', me); if (side) { shove(side, c); if (online()) send('carHit', { car: c.id, target: myId(), v }); else hurt(dmg); } }
    for (const b of bots.slice()) { if (b.dead || b.id === driver || carOf(b.id) || online() && b.team === mineTeam) continue; const side = hit(b.id, b.m.position); if (!side) continue;
      b.vx = (q * side * 8 + c.vx * .5); b.vz = (-s * side * 8 + c.vz * .5); b.m.userData.hitT = ck(); if (driver === myId()) { hitMarker(); dn(dmg, '#fff'); }
      if (online()) send('carHit', { car: c.id, target: b.id, v }); else { b.hp -= dmg; if (b.hp <= 0) { if (driver === 'ME') { elims++; $('el').textContent = elims; toast('ELIMINATED A PLAYER'); } botDie(b); } } }
    if (online() && window.icNetOthers) for (const [id, p] of window.icNetOthers) { if (id === driver || carOf(id) || p.team === mineTeam) continue; if (hit(id, p.mesh.position)) { if (driver === myId()) { hitMarker(); dn(dmg, '#fff'); } send('carHit', { car: c.id, target: id, v }); } }
  }
  const netPlayersTeam = id => { const p = window.icNetOthers && window.icNetOthers.get(id); return p ? p.team : null; };
  function shove(side, c) { const s = Math.sin(c.a), q = Math.cos(c.a); moveVel.x = q * side * 10 + c.vx * .5; moveVel.z = -s * side * 10 + c.vz * .5; vy = 7; shake += .8; dmgT = .35; }

  // ---------- one car, one frame ----------
  function simulate(c, dt, driver) {
    const n = Math.max(1, Math.ceil(dt / .017)), own = driver === myId(); let hard = 0;
    for (let i = 0; i < n; i++) { C.step(c, c.input, dt / n, env); hard = Math.max(hard, collide(c, own)); }
    if (hard > 10 && ck() > (c.thudAt || 0)) { c.thudAt = ck() + .35; damage(c, Math.round((hard - 9) * 2)); debris.shatter(new T3.Vector3(c.x + Math.sin(c.a) * c.K.half, c.y + .7, c.z + Math.cos(c.a) * c.K.half), 0x9fa9b0, 8, 3, .16); if (api.mine === c) { shake += Math.min(1, hard * .03); noise(Math.min(.35, hard * .012), .22); } }
    c.sank = c.wet > 1.3 ? (c.sank || 0) + dt : 0;
    if (driver) runOver(c, driver);
    c.sendT = (c.sendT || 0) - dt; if (online() && c.sendT <= 0) { c.sendT = 1 / 18; send('carState', { id: c.id, x: +c.x.toFixed(2), y: +c.y.toFixed(2), z: +c.z.toFixed(2), a: +wrap(c.a).toFixed(3), v: +c.v.toFixed(2), p: +c.pitch.toFixed(3), r: +c.roll.toFixed(3), f: +c.fuel.toFixed(1) }); }
  }
  function follow(c) {
    const S = c.snaps; if (!S.length) return; const at = performance.now() - 110; while (S.length > 2 && S[1].time <= at) S.shift();
    const a = S[0], b = S[1] || a, span = b.time - a.time, k = span > 0 ? clamp((at - a.time) / span, 0, 1.6) : 1;
    c.x = a.x + (b.x - a.x) * k; c.y = a.y + (b.y - a.y) * Math.min(1, k); c.z = a.z + (b.z - a.z) * k; c.a = a.a + wrap(b.a - a.a) * k; c.pitch = b.p; c.roll = b.r; c.v = b.v; c.vx = Math.sin(c.a) * c.v; c.vz = Math.cos(c.a) * c.v; c.wet = env.depth(c.x, c.y, c.z);
    if (k >= 1.6 && performance.now() - b.time > 500) { c.v = c.vx = c.vz = 0; S.length = 0; c.x = b.x; c.z = b.z; c.a = b.a; c.y = b.y; }
  }
  function effects(c, dt) {
    if (c.dead) { if (ck() < c.smoulder && R() < dt * 6) burst(new T3.Vector3(c.x, c.y + 1.1, c.z), 0x3a3735, 1, .8, 2.4, -2.2); return; }
    const share = c.hp / c.K.hp, d = Math.hypot(me.x - c.x, me.z - c.z); if (d > 160) return;
    const nose = () => new T3.Vector3(c.x + Math.sin(c.a) * c.K.half * .75 + (R() - .5) * .7, c.y + 1, c.z + Math.cos(c.a) * c.K.half * .75 + (R() - .5) * .7);
    if (c.burn > 0) { if (R() < dt * 32) burst(nose(), R() < .5 ? 0xff8a2b : 0xffc83d, 2, 1.6, .6, -3); if (R() < dt * 16) burst(nose(), 0x2b2827, 1, 1, 1.8, -2.6); }
    else if (share < .4 && R() < dt * (share < .2 ? 14 : 6)) burst(nose(), share < .2 ? 0x4a4644 : 0xb9bcbd, 1, .8, 1.6, -2.4);
    const fast = Math.abs(c.v);
    if (fast > 6 && !CI.paved(c.x, c.z) && c.wet < .1 && R() < dt * fast * .7) burst(new T3.Vector3(c.x - Math.sin(c.a) * c.K.half, c.y + .2, c.z - Math.cos(c.a) * c.K.half), 0xb79f74, 1, 1.3, .9, -.4);
    if (c.wet > .15 && fast > 3 && R() < dt * 14) burst(new T3.Vector3(c.x, c.y + c.wet, c.z), 0xdff6ff, 3, 3.4, .5, 9);
    if (Math.abs(c.slip || 0) > 5 && R() < dt * 20) burst(new T3.Vector3(c.x - Math.sin(c.a) * 1.5, c.y + .15, c.z - Math.cos(c.a) * 1.5), 0xdadada, 1, .8, .8, -.6);
  }

  // ---------- bots behind the wheel ----------
  let graph = null;
  function roads() {
    if (graph) return graph; graph = [];
    for (const r of CI.ROADS) { let prev = null, first = null; const n = r.line.length; for (let i = 0; i < n; i += 2 <= n - 1 - i || i === n - 1 ? 2 : 1) { const p = r.line[i], q = { x: p.x, z: p.z, r, to: [], i: graph.length }; graph.push(q); if (prev) { prev.to.push(q); q.to.push(prev); } else first = q; prev = q; } if (r.closed && prev !== first) { prev.to.push(first); first.to.push(prev); } }
    for (const a of graph) for (const b of graph) if (a.i < b.i && a.r !== b.r && Math.hypot(a.x - b.x, a.z - b.z) < 9) { a.to.push(b); b.to.push(a); }
    return graph;
  }
  const nearest = (x, z) => roads().reduce((m, n) => { const d = Math.hypot(n.x - x, n.z - z); return d < m[0] ? [d, n] : m; }, [1e9, null]);
  function route(from, to) {
    const G = roads(), dist = new Array(G.length).fill(1e9), prev = [], open = new Set([from.i]); dist[from.i] = 0;
    while (open.size) { let i = -1, d = 1e9; for (const k of open) if (dist[k] < d) { d = dist[k]; i = k; } open.delete(i); if (i === to.i) break; for (const n of G[i].to) { const e = d + Math.hypot(n.x - G[i].x, n.z - G[i].z); if (e < dist[n.i]) { dist[n.i] = e; prev[n.i] = i; open.add(n.i); } } }
    if (dist[to.i] > 1e8) return null; const path = []; for (let i = to.i; i !== undefined; i = prev[i]) path.unshift(G[i]); return path;
  }
  const safeReach = () => wavesOn() && waves.next && waves.next.until < 60 ? waves.next.reach : wavesOn() && waves.on ? CWAVE.WAVES[waves.index].reach : 1e9;
  const lastWave = () => wavesOn() && (waves.next && waves.next.index === CWAVE.WAVES.length - 1 && waves.next.until < 40 || waves.on && waves.index === CWAVE.WAVES.length - 1);
  function plan(b, c) {
    const [d, from] = nearest(c.x, c.z); if (d > 60) return false; const top = CI.HILLS[0], reach = safeReach(); let list;
    if (lastWave()) list = [nearest(top.x, top.z)[1]];
    else { list = roads().filter(n => Math.hypot(n.x, n.z) < reach - 30 && Math.hypot(n.x - c.x, n.z - c.z) > 90 && Math.hypot(n.x - c.x, n.z - c.z) < 1100); if (!list.length) list = roads().filter(n => Math.hypot(n.x, n.z) < 130); }
    if (!list.length) return false; let goal = list[Math.floor(R() * list.length)];
    // Half of the trips lead to where the player is.
    if (!lastWave() && ph === 'ground' && R() < .75) { const [far, n] = nearest(me.x, me.z); if (far < 60 && n !== from && Math.hypot(n.x, n.z) < reach - 30) goal = n; }
    b.path = route(from, goal); b.step = 0; b.last4 = lastWave(); return !!b.path && b.path.length > 1;
  }
  function stepOut(b, c) { const p = spot(c); if (p.y !== undefined) { p.x += Math.cos(c.a) * 1.6; p.z -= Math.sin(c.a) * 1.6; } b.m.position.set(p.x, riverBedHeight(p.x, p.z) + .04, p.z); b.m.scale.setScalar(1); shins(b.m, true); b.m.rotation.set(0, b.m.rotation.y, 0); b.path = null; b.vx = b.vz = 0; b.carCd = 4 + R() * 6; b.carGoal = null; b.last = null; }
  function botOut(b, c) { stepOut(b, c); drop(b.id); if (online()) send('carExit', { bot: b.id }); }
  function botDrive(b, c, dt, d) {
    b.rideT = (b.rideT || 0) + dt;
    // Wait a moment for squad mates who are on their way in.
    if (b.rideT < 7 && !c.dead && !c.burn && c.seats.includes(null) && bots.some(o => o !== b && b.team != null && o.team === b.team && !o.dead && !o.air && !carOf(o.id) && Math.hypot(o.m.position.x - c.x, o.m.position.z - c.z) < 30)) { c.input = { gas: 0, steer: 0, hand: true }; return; }
    const flee = Math.hypot(c.x, c.z) > safeReach() - 20;
    if (c.dead || c.burn > 0 || c.hp < c.K.hp * .22 || c.sank > 1 || c.fuel <= 0) { botOut(b, c); return; }
    // Drivers come close, or drive past; they stop to fight when someone is right there or shoots at the car.
    if (b.rideHp === undefined) { b.rideHp = c.hp; b.stopAt = R() < .5 ? 16 : 9; }
    // Other bots nearby are no reason to stop, only real players are.
    let near = ph === 'ground' && !api.mine && !(online() && Number(b.team) === Number(window.icNetTeam)) ? Math.hypot(me.x - c.x, me.z - c.z) : 1e9; if (online() && window.icNetOthers) for (const p of window.icNetOthers.values()) if (p.team !== b.team) near = Math.min(near, Math.hypot(p.mesh.position.x - c.x, p.mesh.position.z - c.z));
    if ((near < b.stopAt || d < 45 && c.hp < b.rideHp - 30) && !flee && b.rideT > 3) { c.input = { gas: Math.abs(c.v) > 1 ? -Math.sign(c.v) : 0, steer: 0, hand: true }; if (Math.abs(c.v) < 4) botOut(b, c); return; }
    if (!b.path || b.last4 !== lastWave()) { if (!plan(b, c)) { botOut(b, c); return; } }
    const P = b.path; while (b.step < P.length && Math.hypot(P[b.step].x - c.x, P[b.step].z - c.z) < 8.5) b.step++;
    if (b.step >= P.length) { b.path = null; if (lastWave() || R() < .5) botOut(b, c); return; }
    const n = P[b.step], m = P[Math.min(P.length - 1, b.step + 1)], o = P[Math.max(0, b.step - 1)], L = Math.hypot(m.x - o.x, m.z - o.z) || 1, fx = (m.x - o.x) / L, fz = (m.z - o.z) / L;
    const err = wrap(Math.atan2(n.x - fz * n.r.w * .24 - c.x, n.z + fx * n.r.w * .24 - c.z) - c.a), bend = Math.abs(wrap(Math.atan2(m.x - n.x, m.z - n.z) - c.a)); const cruise = CI.fast(c.x, c.z) ? 32 : 24; let want = clamp(cruise - Math.abs(err) * 24 - (m === n ? 6 : bend * 10), 6, cruise);
    const s = Math.sin(c.a), q = Math.cos(c.a); for (const k of cars) { if (k === c) continue; const dx = k.x - c.x, dz = k.z - c.z, f = dx * s + dz * q, l = Math.abs(dx * q - dz * s); if (f > 0 && f < 5 + Math.abs(c.v) * .7 && l < 2.1) want = Math.min(want, Math.max(3, f - 5)); }
    if (b.rev > 0) { b.rev -= dt; c.input = { gas: -1, steer: clamp(-err * 2, -1, 1), hand: false }; return; }
    c.input = { gas: clamp((want - c.v) / 3, -1, 1), steer: clamp(err * 2.2, -1, 1), hand: false };
    b.jam = Math.abs(c.v) < 1.2 ? (b.jam || 0) + dt : 0; if (b.jam > 1.5) { b.jam = 0; b.rev = 1.1 + R() * .6; b.jams = (b.jams || 0) + 1; if (b.jams > 4) { b.jams = 0; botOut(b, c); } }
    // Leaving a jam by driving on clears the count.
    if (c.v > 12) b.jams = 0;
  }
  // A teammate bot runs to the car you are waiting in and rides with you.
  function rideAlong(b) {
    b.rideGoal = null; if (!online()) return false; const p = b.m.position; let best = 45;
    for (const c of cars) {
      const driver = c.seats[0]; if (!driver || isBot(driver) || c.dead || c.burn > 0 || Math.abs(c.v) > 3 || !c.seats.includes(null)) continue;
      if (Number(driver === myId() ? window.icNetTeam : netPlayersTeam(driver)) !== Number(b.team)) continue;
      const e = Math.hypot(c.x - p.x, c.z - p.z); if (e < best) { best = e; b.rideGoal = c; }
    }
    const c = b.rideGoal; if (!c) return false; b.carGoal = null;
    if (best < c.K.half + 2.2 && ck() > (b.askAt || 0)) { b.askAt = ck() + 1; enter(c, b.id); }
    return true;
  }
  // True while this bot sits in a car, so the walking code leaves it alone.
  function bot(b, dt, d, flee) {
    const c = carOf(b.id);
    if (c) { b.rideGoal = null; if (host()) { if (c.seats[0] === b.id) botDrive(b, c, dt, d); else if (!c.seats[0] || !isBot(c.seats[0]) && (c.dead || c.burn > 0 || c.sank > 1)) botOut(b, c); } if (!c.seats.includes(b.id)) return true; sit(b.m, c, c.seats.indexOf(b.id)); b.wet = false; anim(b.m, 0, 'sit'); b.seated = true; return true; }
    if (b.seated) { b.seated = false; b.m.scale.setScalar(1); shins(b.m, true); if (!host()) b.m.position.y = riverBedHeight(b.m.position.x, b.m.position.z) + .04; }
    if (!host() || duelModeActive || t < 6) return false;
    if (rideAlong(b)) return false;
    const p = b.m.position;
    // Squad members ride with their leader instead of looking for a car of their own.
    const lead = squadLead(b);
    if (lead !== b) {
      const ride = carOf(lead.id);
      if (!ride || ride.dead || ride.burn > 0 || !ride.seats.includes(null) || Math.hypot(ride.x - p.x, ride.z - p.z) > 60 || Math.abs(ride.v) > 4) { b.carGoal = null; return false; }
      b.carGoal = ride; if (Math.hypot(ride.x - p.x, ride.z - p.z) < ride.K.half + 1.8) { b.carGoal = null; b.rideT = 0; b.path = null; enter(ride, b.id); }
      return false;
    }
    if (b.carCd === undefined) b.carCd = R() * 5;
    b.carCd -= dt; if (b.carCd > 0 || d < 30) { if (d < 24) b.carGoal = null; return false; }
    let g = b.carGoal;
    if (!g || g.seats[0] || g.dead || g.burn > 0) {
      b.carGoal = g = null; b.carCd = 1 + R(); if (cars.filter(k => isBot(k.seats[0])).length + bots.filter(x => x.carGoal).length >= 14) return false;
      let best = 150; for (const k of cars) { if (k.seats.some(Boolean) || k.dead || k.burn > 0 || k.off || k.hp < k.K.hp * .5 || k.fuel < 40 || bots.some(x => x.carGoal === k)) continue; const e = Math.hypot(k.x - p.x, k.z - p.z); if (e < best) { best = e; g = k; } }
      if (!g) return false; b.carGoal = g; b.carWait = 45; b.carCd = 0;
    }
    if ((b.carWait -= dt) < 0) { b.carGoal = null; b.carCd = 8; return false; }
    const e = Math.hypot(g.x - p.x, g.z - p.z); if (!flee) { b.goal = [g.x, g.z]; b.goalT = 20; }
    if (e < g.K.half + 1.6) { b.carGoal = null; b.carCd = online() ? 2 : 0; b.rideT = 0; b.rideHp = undefined; b.path = null; b.jams = 0; enter(g, b.id); }
    return false;
  }

  // ---------- shooting from a car ----------
  // aim() records where the gun points and holds it; lean() then moves the body, the same way every frame.
  function aim(mesh, yawTo, pitchTo, weapon, kick, dt) {
    const u = mesh.userData; u.gun = { yaw: yawTo, kick, at: ck() }; poseWeaponHolder(mesh, weapon, pitchTo, true, kick, dt, 0);
  }
  // Each gunner stays at the window on their own side: out past the door from the chest up, legs out of sight
  // inside. A target on the other side is taken over the roof.
  function lean(mesh, c, i) {
    const u = mesh.userData, now = ck(), dt = Math.min(.1, now - (u.leanClock || now)), g = u.gun, on = !!g && now - g.at < .6; u.leanClock = now;
    u.lean = Math.max(0, Math.min(1, (u.lean || 0) + (on ? dt : -dt) * 3.5)); const legs = u.lean < .05;
    if (legs === !!u.legsOff) { u.legsOff = !legs; mesh.traverse(n => { if (/^leg_[LR]$/.test(n.name)) n.visible = legs; }); }
    if (!u.lean) { mesh.rotation.x = 0; u.gunYaw = undefined; u.over = 0; return; }
    const front = c.a + PI, want = g ? g.yaw : front; u.gunYaw = u.gunYaw === undefined ? want : u.gunYaw + wrap(want - u.gunYaw) * (1 - Math.exp(-dt * 10));
    const k = u.lean * u.lean * (3 - 2 * u.lean), s = Math.sin(c.a), q = Math.cos(c.a), sideOf = (mesh.position.x - c.x) * q - (mesh.position.z - c.z) * s, out = sideOf >= 0 ? 1 : -1;
    // The back of a van has no windows: its passengers come up through the roof.
    const hatch = c.kind === 'van' && i > 1, across = hatch || (-Math.sin(u.gunYaw) * q + Math.cos(u.gunYaw) * s) * out < -.25; u.over = (u.over || 0) + ((across ? 1 : 0) - (u.over || 0)) * (1 - Math.exp(-dt * 6));
    const off = (out * (c.K.r - .16) * (1 - u.over * .45) - sideOf) * k;
    mesh.position.x += q * off; mesh.position.z -= s * off; mesh.position.y += (.4 + u.over * (hatch ? .75 : .4) - (g ? g.kick : 0) * .04) * k;
    mesh.rotation.y = front + wrap(u.gunYaw - front) * k; mesh.rotation.x = (-.1 + (g ? g.kick : 0) * .14) * k;
  }

  // ---------- sound ----------
  let A = null, voices = [], noiseBuf = null;
  function audio() { if (A) return A; try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } for (let i = 0; i < 2; i++) { const o = A.createOscillator(), o2 = A.createOscillator(), f = A.createBiquadFilter(), g = A.createGain(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 380; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(A.destination); o.start(); o2.start(); voices.push({ o, o2, f, g }); } return A; }
  const quiet = () => localStorage.getItem('icMusic') === 'off';
  function engine(i, c, vol) { if (!A) return; if (quiet()) vol = 0; const n = A.currentTime, u = voices[i], v = c ? Math.abs(c.v) : 0, gear = v < 9 ? v / 9 : v < 19 ? .45 + (v - 9) / 18 : .5 + (v - 19) / 34, hz = 34 + gear * 62; u.o.frequency.setTargetAtTime(hz, n, .06); u.o2.frequency.setTargetAtTime(hz * .5, n, .06); u.f.frequency.setTargetAtTime(260 + gear * 620, n, .08); u.g.gain.cancelScheduledValues(n); u.g.gain.setTargetAtTime(vol, n, .07); u.g.gain.setTargetAtTime(0, n + .35, .1); }
  function noise(vol, time) { if (quiet() || !audio() || A.state !== 'running') return; if (!noiseBuf) { noiseBuf = A.createBuffer(1, A.sampleRate * 1.2, A.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = 700; g.gain.setValueAtTime(vol, A.currentTime); g.gain.exponentialRampToValueAtTime(.001, A.currentTime + time); s.connect(f); f.connect(g); g.connect(A.destination); s.start(); s.stop(A.currentTime + time); }
  function horn(vol, hz, time) { if (quiet() || !audio()) return; if (A.state === 'suspended') A.resume().catch(() => {}); const o = A.createOscillator(), g = A.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz * .5, A.currentTime); o.frequency.linearRampToValueAtTime(hz, A.currentTime + time); g.gain.setValueAtTime(vol, A.currentTime); g.gain.exponentialRampToValueAtTime(.001, A.currentTime + time * 2); o.connect(g); g.connect(A.destination); o.start(); o.stop(A.currentTime + time * 2); }

  // ---------- the dashboard ----------
  const hud = document.createElement('div'); hud.className = 'ui game-ui'; hud.id = 'carHud'; hud.innerHTML = '<b></b><small>KM/H</small><i><u></u></i><i class="f"><u></u></i><i class="t"><u></u></i>';
  const css = document.createElement('style'); css.textContent = '#carHud{display:none;left:50%;bottom:128px;transform:translateX(-50%);padding:7px 16px 10px;border-radius:14px;background:#0c1722b8;color:#fff;text-align:center;pointer-events:none;min-width:120px}#carHud b{font:800 30px Rubik,sans-serif;font-variant-numeric:tabular-nums}#carHud small{margin-left:6px;font:700 11px Rubik,sans-serif;opacity:.75}#carHud i{display:block;height:6px;border-radius:4px;background:#ffffff2e;overflow:hidden;margin-top:4px}#carHud u{display:block;height:100%;background:#63d471}#carHud .f u{background:#ff9a3c}#carHud .t u{background:#ffd23f}#carHud .f::before,#carHud .t::before{content:none}@media (pointer:coarse){#carHud{bottom:auto;top:92px;padding:4px 12px 7px}#carHud b{font-size:22px}}';
  document.head.append(css); document.body.append(hud);

  function tick(dt) {
    if (duelModeActive || mode !== 'play') { hud.style.display = 'none'; return; }
    const id = myId();
    if (api.mine && (!api.mine.seats.includes(id) || api.mine.dead)) out();
    if (api.mine && api.driving) {
      const g = padNow, c = api.mine, free = !inventoryOpen, gas = free ? (K.gas || !TOUCH && K.w ? 1 : 0) - (K.brake || !TOUCH && K.s ? 1 : 0) + (g ? -g.y : 0) : 0, turn = !free ? 0 : TOUCH && K.sx ? (Math.abs(K.sx) > .12 ? -K.sx : 0) : (K.a ? 1 : 0) - (K.d ? 1 : 0) - (g ? g.x : 0);
      c.input.gas = clamp(gas, -1, 1); c.input.steer += (clamp(turn, -1, 1) - (c.input.steer || 0)) * Math.min(1, dt * 7); c.input.hand = !!K[' ']; c.input.boost = !!(K.Shift || K.boost);
    }
    let loud = null, loudD = 70; const reach = CI.carReach();
    for (const c of cars) {
      const driver = c.seats[0], local = driver ? driver === id || isBot(driver) && host() : c.sim;
      if (driver && !driver.includes) c.seats[0] = null;
      if (!online()) c.seats.forEach((s, i) => { if (isBot(s) && !botById(s)) c.seats[i] = null; });
      if (local) { c.sim = true; c.snaps.length = 0; if (driver || Math.abs(c.vx) + Math.abs(c.vz) > .15 || env.depth(c.x, c.y, c.z) > .1 || c.falling) { const y = c.y; simulate(c, dt, driver); c.falling = Math.abs(c.y - y) > .002; } else if (!driver && online()) { c.vx = c.vz = c.v = 0; } }
      else { if (driver) c.sim = false; follow(c); }
      settle(c); if (c.burn > 0) { c.burn -= dt; if (c.burn <= 0) { if (online()) c.burn = .01; else { c.smoulder = ck() + 14; boom(c); } } }
      const used = !!(c.seats[0] || c.seats[1] || c.seats[2] || c.seats[3]); if (used !== c.used) { c.used = used; c.view.windows(used); }
      effects(c, dt); const d = Math.hypot(cam.position.x - c.x, cam.position.z - c.z); c.view.m.visible = c === api.mine || d < reach;
      if (c !== api.mine && driver && d < loudD) { loudD = d; loud = c; }
    }
    if (api.mine || loud) audio(); if (A) { engine(0, api.mine, api.mine && !api.mine.off && !api.mine.dead ? .06 : 0); engine(1, loud, loud ? .05 * (1 - loudD / 70) : 0); }
    const c = api.mine; hud.style.display = c ? 'block' : 'none'; if (!c) return;
    if (c.sank > 1.2 || c.wet > 1.7 && !api.driving) { toast('THE ENGINE DROWNED · SWIM!'); exit(); return; }
    const [x, z] = C.seat(c, api.seat); me.set(x, c.y + Math.max(.1, seatHeight(c, api.seat)), z); vy = 0; moveVel.x = moveVel.z = 0; me.stuck = true;
    // The camera swings back behind the car unless you are looking around.
    if (Math.abs(wrap(yaw - lastYaw)) > .0004) look = performance.now(); if (api.driving) { if (performance.now() - look > 900 && Math.abs(c.v) > 1.5) { yaw += wrap(c.a + PI - yaw) * (1 - Math.exp(-dt * 3.4)); pitch += (-.1 - pitch) * (1 - Math.exp(-dt * 2)); } } else yaw += wrap(c.a - lastA);
    lastYaw = yaw; lastA = c.a;
    // Fuel and turbo, and filling up beside a pump.
    const bars = hud.querySelectorAll('i u'); bars[1].style.width = Math.round(c.fuel / C.TANK * 100) + '%'; bars[1].style.background = c.fuel < C.TANK * .15 ? '#ff4d4d' : '#ff9a3c'; bars[2].style.width = Math.round((c.turbo || 0) * 100) + '%'; bars[2].style.opacity = c.tired ? .4 : 1;
    if (api.driving) { const st = BIG.stations.find(q => Math.hypot(q.x - c.x, q.z - c.z) < 15); api.pump = !!st && Math.abs(c.v) < 2 && c.fuel < C.TANK * .99 && !c.dead; if (api.pump && (K.r || K.fill)) { c.fuel = Math.min(C.TANK, c.fuel + C.TANK / 6 * dt); if (c.fuel >= C.TANK * .99) toast('TANK FULL'); } if (c.boosting) { shake = Math.max(shake, .12); if (R() < dt * 30) burst(new T3.Vector3(c.x - Math.sin(c.a) * c.K.half, c.y + .45, c.z - Math.cos(c.a) * c.K.half), R() < .5 ? 0xff9a2b : 0x7fd4ff, 1, 1.6, .5, -1); } if (c.fuel <= 0 && !c.told) { c.told = true; toast('OUT OF FUEL'); } else if (c.fuel > 5) c.told = false; } else api.pump = false;
    const kmh = String(Math.round(Math.abs(c.v) * 3.6)); if (hud.firstChild.textContent !== kmh) hud.firstChild.textContent = kmh; const u = hud.querySelector('u'), s = c.hp / c.K.hp; u.style.width = Math.round(s * 100) + '%'; u.style.background = s < .25 ? '#ff4d4d' : s < .5 ? '#ffd23f' : '#63d471';
  }
  let padNow = null;

  function reset() {
    api.mine = null; api.driving = false; struck.clear(); meG.scale.setScalar(1); shins(meG, true);
    cars.forEach((c, i) => { Object.assign(c, C.fresh(C.CARS[i])); c.y = env.ground(c.x, c.z, 1); c.seats = [null, null, null, null]; c.input = { gas: 0, steer: 0, hand: false }; c.snaps = []; c.sim = false; c.sank = 0; c.falling = false; c.view.body.forEach((m, n) => { m.material = c.mats[n]; }); settle(c, true); });
  }
  function net(ev, d) {
    if (ev === 'carSync') { for (const q of d.cars || []) { const c = cars[q.id]; if (!c) continue; if (q.x !== undefined) { c.x = q.x; c.y = q.y; c.z = q.z; c.a = q.a; } if (q.f !== undefined) c.fuel = q.f; c.hp = q.hp; c.burn = q.burn || 0; if (q.dead) { c.dead = true; for (const m of c.view.body) m.material = wreck; } seats(c, q.seats); settle(c, true); } return; }
    const c = cars[d.id]; if (!c) return;
    if (ev === 'carSeats') seats(c, d.seats);
    else if (ev === 'carState') { if (c.seats[0] === myId() || isBot(c.seats[0]) && host()) return; c.sim = false; if (d.f !== undefined) c.fuel = d.f; c.snaps.push({ time: performance.now(), x: d.x, y: d.y, z: d.z, a: d.a, v: d.v, p: d.p || 0, r: d.r || 0 }); if (c.snaps.length > 10) c.snaps.shift(); }
    else if (ev === 'carHp') { c.hp = d.hp; if (d.hp <= 0 && !c.burn && !c.dead) ignite(c); }
    else if (ev === 'carBoom') { c.smoulder = ck() + 14; boom(c); }
  }
  function seats(c, list) {
    if (!Array.isArray(list)) return; const id = myId(), old = c.seats[0]; c.seats = list.slice(0, 4); while (c.seats.length < 4) c.seats.push(null);
    const i = c.seats.indexOf(id); if (i >= 0) { if (performance.now() - left > 700 && (api.mine !== c || api.seat !== i)) { if (i === 0) { c.snaps.length = 0; c.sim = true; } boarded(c, i); } }
    else if (api.mine === c) out();
    if (old !== c.seats[0]) c.input = { gas: 0, steer: 0, hand: false };
  }
  // Which car is close enough to get into, and is there room.
  function hint(busy) {
    if (api.mine) { $('hint').textContent = TOUCH ? '' : (api.pump ? 'HOLD  R  TO FILL UP · ' : '') + 'E  -  GET OUT'; return; }
    if (busy || ph !== 'ground' || bm || duelModeActive || meSwam) return; let best = null, bestD = 2.3;
    for (const c of cars) { if (c.dead || c.burn > 0 || Math.abs(me.y - c.y) > 1.6) continue; const s = Math.sin(c.a), q = Math.cos(c.a), dx = me.x - c.x, dz = me.z - c.z, f = Math.max(0, Math.abs(dx * s + dz * q) - c.K.half), l = Math.max(0, Math.abs(dx * q - dz * s) - c.K.r), d = Math.hypot(f, l); if (d < bestD) { bestD = d; best = c; } }
    if (!best) return; const taken = best.seats.filter(Boolean), groups = window.icNetGroups, group = groups && groups.get(myId()), friend = id => online() && ((isBot(id) ? (botById(id) || {}).team : netPlayersTeam(id)) === Number(window.icNetTeam) || !!group && groups.get(id) === group);
    if (taken.length && !friend(taken[0]) || taken.length > 3) { $('hint').textContent = 'THIS CAR IS TAKEN'; return; }
    $('hint').textContent = best.off ? 'THE ENGINE IS UNDER WATER' : best.seats[0] ? 'E  -  RIDE ALONG' : 'E  -  DRIVE THE ' + best.K.name;
    if (jp.e && !eLock && !best.off) { eLock = true; K.e = 0; jp.e = 0; enter(best, myId()); }
  }
  // The match is over or left: stand up before the lobby shows the character again.
  function quit() { api.mine = null; api.driving = false; meG.scale.setScalar(1); shins(meG, true); myTag(true); hud.style.display = 'none'; }
  const api = window.DRIVE = {
    quit,
    cars, mine: null, driving: false, seat: 0, reset, tick, hint, exit, bot, net, roads,
    ride(dt, pad) { padNow = pad; },
    shot: (c, d) => damage(c, d * .6),
    aim,
    gunner: b => { const c = carOf(b.id); return !!c && c.seats.indexOf(b.id) > 0; },
    sitMe() {
      myTag(false); meG.rotation.set(0, yaw, 0); sit(meG, api.mine, api.seat); if (!api.driving && !meG.userData.lean) meG.rotation.y = yaw; anim(meG, 0, 'sit');
      const since = ck() - (meG.userData.fireAt || -9); if (!api.driving && wi > 0 && (ads || since < 1.2)) aim(meG, yaw, pitch, sid[wi], Math.max(0, 1 - since * 7), 1 / 60);
    },
    sitNet(p, q, dt) { const c = carOf(p.ref.playerId); if (!c) { shins(p.mesh, true); return false; } const i = c.seats.indexOf(p.ref.playerId); sit(p.mesh, c, i); if (i && !p.mesh.userData.lean) p.mesh.rotation.y = q.yaw; anim(p.mesh, 0, 'sit'); if (i) { const since = ck() - (p.mesh.userData.fireAt || -9); if (q.aiming || since < 1.2) aim(p.mesh, q.yaw, q.pitch, q.weaponId, Math.max(0, 1 - since * 7), dt); else poseWeaponHolder(p.mesh, q.weaponId, q.pitch, false, 0, dt, 0); } return true; }
  };
  reset();
})();
