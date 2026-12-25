// What the bots learn. They watch how you move, jump, fight and aim, remember it for
// each player, and share an average of everyone's habits through the server.
(function () {
  const KEY = 'ic_brain_v2:';
  const BASE = { speed: 7, turnEvery: 1.6, jumps: 4, range: 24, accuracy: .25, steady: .5 };
  const LIMITS = { speed: [0, 25], turnEvery: [.3, 6], jumps: [0, 40], range: [3, 70], accuracy: [0, 1], steady: [0, 1] };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let who = '', own = fresh(), crowd = null, run = reset();

  function fresh() { return Object.assign({ matches: 0, wins: 0 }, BASE); }
  function reset() { return { t: 0, x: null, z: 0, vx: 0, vz: 0, px: 0, pz: 0, side: 0, sinceTurn: 0, jumps: 0, shots: 0, hits: 0, air: false, moving: 0 }; }
  // Nudges a habit toward a new observation.
  const learn = (key, value, weight) => { own[key] += (clamp(value, ...LIMITS[key]) - own[key]) * weight; };
  const save = () => { try { localStorage.setItem(KEY + who, JSON.stringify(own)); } catch (e) { /* storage blocked */ } };

  // What the bots believe about this player: mostly the crowd at first, mostly you once they know you.
  function model() {
    const trust = (own.matches + 1) / (own.matches + 4), other = crowd && crowd.samples ? crowd : BASE, m = {};
    for (const k of Object.keys(BASE)) m[k] = own[k] * trust + other[k] * (1 - trust);
    return m;
  }

  window.BB = {
    matchStart(player) {
      who = String(player || 'guest').toLowerCase();
      own = fresh();
      try { Object.assign(own, JSON.parse(localStorage.getItem(KEY + who) || '{}')); } catch (e) { /* keep fresh */ }
      run = reset();
      fetch('/api/brain').then(r => (r.ok ? r.json() : null)).then(d => { crowd = d; }).catch(() => {});
      return own.matches;
    },
    // Called every frame with where the player is.
    sample(dt, x, z, y, vy, yaw) {
      if (run.x === null || Math.hypot(x - run.x, z - run.z) > 12) { run.x = x; run.z = z; return; }
      run.t += dt; run.sinceTurn += dt;
      if (vy > 14 && !run.air) run.jumps++;
      run.air = vy > 14;
      if (run.t < .25) return;
      const vx = (x - run.x) / run.t, vz = (z - run.z) / run.t, speed = Math.hypot(vx, vz);
      run.x = x; run.z = z;
      if (speed > 1.5) {
        const prev = Math.hypot(run.px, run.pz);
        if (prev > 1.5) learn('steady', Math.max(0, (vx * run.px + vz * run.pz) / (speed * prev)), .03);
        learn('speed', speed, .02);
        // Which way you are sidestepping compared with where you look.
        const side = Math.sign(Math.round((vx * Math.cos(yaw) - vz * Math.sin(yaw)) / 4));
        if (side && run.side && side !== run.side) { learn('turnEvery', run.sinceTurn, .15); run.sinceTurn = 0; }
        if (side) run.side = side;
        run.moving += run.t;
      }
      run.vx = vx; run.vz = vz; run.px = vx; run.pz = vz; run.t = 0;
    },
    shot(hit, range) {
      run.shots++; if (hit) run.hits++;
      if (Number.isFinite(range) && range < 70) learn('range', range, .04);
    },
    matchEnd(won) {
      const minutes = Math.max(.5, run.moving / 60);
      if (run.moving > 5) learn('jumps', run.jumps / minutes, .35);
      if (run.shots >= 5) learn('accuracy', run.hits / run.shots, .35);
      own.matches++; if (won) own.wins++;
      save();
      if (run.moving > 5) fetch('/api/brain', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speed: own.speed, turnEvery: own.turnEvery, jumps: own.jumps, range: own.range, accuracy: own.accuracy, steady: own.steady }) }).catch(() => {});
      run = reset();
    },
    // Where a bot should aim: it leads you further the steadier you run and the better it knows you.
    predict(me) {
      const lead = model().steady * clamp(.25 + own.matches * .08, .25, .65);
      const fresh = run.x !== null && Math.hypot(me.x - run.x, me.z - run.z) < 8;
      return fresh ? { x: me.x + clamp(run.vx * lead, -6, 6), z: me.z + clamp(run.vz * lead, -6, 6) } : { x: me.x, z: me.z };
    },
    // How bots fight you: they copy your sidesteps and jumps, keep the range you like least,
    // and get sharper against players who aim well and win.
    style() {
      const m = model(), winRate = own.matches ? own.wins / own.matches : 0, known = clamp(own.matches / 5, 0, 1);
      const rush = m.range > 26;
      return {
        strafeRate: Math.PI / m.turnEvery,
        strafeAmp: .45 + .5 * known,
        jumpsPerSecond: m.jumps / 60,
        near: rush ? 7 : 16,
        far: rush ? 12 : 26,
        skill: clamp(.8 + m.accuracy * .9 + winRate * .5 + known * .1, .8, 1.6)
      };
    },
    // Height of a bot's hop, if it is in one.
    hop(bot, dt, moving, jumpsPerSecond) {
      if (bot.hopT === undefined) bot.hopT = -1;
      if (bot.hopT < 0 && moving && Math.random() < jumpsPerSecond * dt) bot.hopT = 0;
      if (bot.hopT < 0) return 0;
      bot.hopT += dt;
      if (bot.hopT >= .55) { bot.hopT = -1; return 0; }
      return Math.sin(bot.hopT / .55 * Math.PI) * 1.3;
    },
    profile: () => own
  };
})();
