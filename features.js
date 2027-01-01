// CLASH ISLAND progression: dances and the Island Pass.
(() => {
  'use strict';
  const S = Math.sin, A = Math.abs, PI = Math.PI;

  const DANCES = [
    { id: 'groove', name: 'STREET GROOVE', price: 0 },
    { id: 'wave', name: 'SUPER WAVE', price: 600 },
    { id: 'floss', name: 'TIDE ROLL', price: 1200 },
    { id: 'robot', name: 'ROBOT', price: 1200 },
    { id: 'disco', name: 'DISCO STAR', price: 1600 },
    { id: 'jacks', name: 'STAR JUMP', price: 1600 },
    { id: 'kicks', name: 'KAZACHOK', price: 2000 },
    { id: 'spin', name: 'BREAKDANCE SPIN', price: 2500 },
    { id: 'chicken', name: 'CHICKEN DANCE', price: null } // part of the Chicken bundle
  ];

  // Poses are written as limb directions: [outward, up, forward]; outward is mirrored for each side.
  // aL/fL = left upper arm / forearm, lL/sL = left thigh / shin (same for R).
  const REST = { aL: [.3, -1, 0], fL: [.12, -1, .15], aR: [.3, -1, 0], fR: [.12, -1, .15], lL: [.12, -1, 0], sL: [.08, -1, 0], lR: [.12, -1, 0], sR: [.08, -1, 0],
    hips: [0, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], hop: 0, spin: 0 };
  const P = o => Object.assign({}, REST, o);
  // Mirror a pose left <-> right.
  const M = p => P(Object.assign({}, p, { aL: p.aR, aR: p.aL, fL: p.fR, fR: p.fL, lL: p.lR, lR: p.lL, sL: p.sR, sR: p.sL,
    hips: [-p.hips[0], p.hips[1], p.hips[2]], torso: [p.torso[0], -p.torso[1], -p.torso[2]], head: [p.head[0], -p.head[1], -p.head[2]] }));
  const both = (a, f) => ({ aL: a, fL: f, aR: a, fR: f });
  const stance = (out, bend) => ({ lL: [out, -1, bend], sL: [out * .5, -1, -bend], lR: [out, -1, bend], sR: [out * .5, -1, -bend] });

  // groove: bounce, shoulder rolls, cross-step and a double pump
  const g1 = P({ aL: [.7, -.45, .5], fL: [-.4, .35, .9], aR: [.55, -.9, -.3], fR: [.1, -.3, 1], ...stance(.22, .28), hips: [.09, 0, 0], torso: [.1, .35, -.16], head: [.15, -.2, .14] });
  const g2 = P({ ...both([.6, -.7, .25], [-.2, .15, 1]), ...stance(.3, .5), torso: [.25, 0, 0], head: [.25, 0, 0] });
  const g3 = P({ aL: [.45, .1, .9], fL: [-.55, .8, .35], aR: [.45, .1, .9], fR: [-.55, .8, .35], lL: [.5, -1, .15], sL: [.2, -1, -.1], lR: [.02, -1, .35], sR: [0, -1, -.45], hips: [-.06, 0, 0], torso: [-.08, -.3, .12], head: [-.12, .25, -.1] });
  const pumpHi = P({ aL: [.35, 1, .25], fL: [-.15, 1, .1], aR: [.7, -.5, .2], fR: [-.5, -.1, .8], ...stance(.25, .15), hips: [.07, 0, 0], torso: [-.1, .2, -.12], head: [-.15, 0, .1], hop: .09 });

  // wave: the wave travels fingertips to fingertips
  const waveKey = k => {
    const lift = i => Math.max(0, 1 - Math.abs(k - i));
    const seg = (i, side) => [1, -.18 + lift(i) * .95 - lift(i + (side)) * .3, .08];
    return P({ aL: seg(1, -1), fL: seg(0, 1), aR: seg(3, 1), fR: seg(4, -1), torso: [0, 0, (k - 2) * .09], head: [lift(2) * -.25, 0, (k - 2) * .1], hips: [(k - 2) * -.035, 0, 0], ...stance(.22, .1 + lift(2) * .35) });
  };

  // tide roll: both hands scoop low, roll up over the shoulder like a wave and wash back.
  // (The id stays "floss" so dances that players already own keep working.)
  const tideLow = P({ aL: [.35, -.8, .55], fL: [.2, -.35, .95], aR: [-.15, -.8, .6], fR: [-.45, -.3, .9], ...stance(.36, .7), hips: [.12, 0, 0], torso: [.32, .25, -.12], head: [.2, .2, 0] });
  const tideMid = P({ aL: [.8, 0, .6], fL: [.4, .5, .75], aR: [-.35, -.1, .95], fR: [-.8, .35, .5], ...stance(.3, .3), hips: [.06, 0, 0], torso: [.05, .4, -.08], head: [0, .35, 0] });
  const tideHigh = P({ aL: [.55, .85, .2], fL: [-.45, .9, .1], aR: [-.2, .8, .55], fR: [-.8, .6, .1], ...stance(.24, .1), hips: [-.08, 0, 0], torso: [-.14, .1, .16], head: [-.25, .1, .1], hop: .05 });
  const tideWash = P({ ...both([.95, -.1, .3], [.85, -.35, .4]), ...stance(.34, .5), torso: [.15, 0, 0], head: [.1, 0, 0] });

  // robot: hard stops, right angles
  const r1 = P({ aL: [.1, 0, 1], fL: [0, 1, 0], aR: [1, 0, 0], fR: [0, -1, 0], head: [0, .7, 0], torso: [0, .4, 0] });
  const r2 = P({ aL: [1, 0, 0], fL: [0, 1, 0], aR: [1, 0, 0], fR: [0, 1, 0], head: [.35, 0, 0], torso: [.22, 0, 0], ...stance(.25, .3) });
  const r3 = P({ aL: [.15, -1, 0], fL: [0, 0, 1], aR: [.1, 0, 1], fR: [-1, 0, .1], head: [0, -.7, 0], torso: [0, -.4, 0] });
  const r4 = P({ ...both([.25, -1, .1], [.1, 0, 1]), head: [-.25, 0, .3], torso: [-.12, 0, .16], lL: [.15, -.25, 1], sL: [.05, -1, .05] });

  // disco: point to the sky and across the body, hand on hip
  const dUp = P({ aR: [.55, .85, .15], fR: [.55, .85, .15], aL: [.95, -.55, -.15], fL: [-.85, -.45, .15], hips: [.13, 0, 0], torso: [-.08, -.2, -.14], head: [-.3, -.35, .12], lL: [.34, -1, .1], sL: [.22, -1, -.2], lR: [.08, -1, 0] });
  const dDown = P({ aR: [-.55, -.65, .65], fR: [-.55, -.65, .65], aL: [.95, -.55, -.15], fL: [-.85, -.45, .15], hips: [-.11, 0, 0], torso: [.2, .4, .12], head: [.25, .35, -.1], lL: [.1, -1, 0], lR: [.3, -1, .25], sR: [.1, -1, -.35] });
  const roll = (a, l) => P({ aL: [.15, -.15 + a, 1], fL: [-1, .25 - a, .35], aR: [.15, -.15 - a, 1], fR: [-1, .25 + a, .35], ...stance(.3, .28), hips: [l * .1, 0, 0], torso: [.12, l * .25, l * -.1] });

  // star jump: crouch, explode up, land wide
  const crouch = P({ ...both([.45, -.6, -.7], [.3, -.8, .5]), ...stance(.38, .85), torso: [.5, 0, 0], head: [-.3, 0, 0] });
  const star = P({ ...both([.75, .72, 0], [.6, .82, .1]), lL: [.62, -.8, 0], sL: [.62, -.8, -.1], lR: [.62, -.8, 0], sR: [.62, -.8, -.1], torso: [-.18, 0, 0], head: [-.3, 0, 0], hop: .55 });
  const tuck = P({ ...both([.3, .9, .35], [-.2, 1, .1]), lL: [.25, -.25, 1], sL: [.1, -1, -.35], lR: [.25, -.25, 1], sR: [.1, -1, -.35], torso: [.1, 0, 0], hop: .62 });

  // kazachok: squat with crossed arms, alternating heel kicks
  const kz = P({ aL: [.55, -.35, .75], fL: [-1, .1, .35], aR: [.55, -.2, .75], fR: [-1, -.05, .45], lL: [.2, -.12, 1], sL: [.12, -.2, 1], lR: [.45, -.45, .75], sR: [.05, -.75, -.7], torso: [-.14, -.12, .08], head: [0, 0, .12] });
  const kzm = P(Object.assign({}, M(kz), both([.55, -.28, .75], [-1, 0, .4])));
  const kzUp = P({ aL: [1, .3, 0], fL: [.6, .9, 0], aR: [1, .3, 0], fR: [.6, .9, 0], ...stance(.55, .5), hop: .2, head: [-.2, 0, 0] });

  // breakdance: top rock into a flying spin
  const rockA = P({ aL: [.2, -.2, 1], fL: [-1, .1, .3], aR: [.9, -.1, -.45], fR: [.8, .3, -.2], lL: [-.18, -1, .5], sL: [-.2, -1, 0], lR: [.25, -1, -.15], torso: [.15, -.35, 0] });
  const rockB = M(rockA);
  const spinOpen = P({ ...both([1, .08, 0], [1, .18, .1]), lL: [.55, -.55, .7], sL: [.1, -1, -.4], lR: [.25, -1, -.2], sR: [.15, -.7, -.9], torso: [-.22, 0, .18], head: [-.25, 0, -.2], hop: .28 });
  const freeze = P({ aL: [.75, .65, .2], fL: [-.6, .55, .5], aR: [.55, -.75, .35], fR: [-.85, .1, .5], lL: [.65, -.75, .15], sL: [.55, -.83, 0], lR: [.05, -.55, .85], sR: [-.1, -1, -.25], hips: [.1, 0, 0], torso: [-.2, -.35, -.28], head: [-.2, .4, .25] });

  // chicken: beak hands, wing flaps, tail shake, clap
  const beak = P({ ...both([.45, -.55, .7], [-.15, .75, .65]), ...stance(.2, .12), head: [.15, 0, .2] });
  const beakOpen = P({ ...both([.75, -.35, .6], [.15, .85, .5]), ...stance(.2, .3), head: [-.2, 0, -.2] });
  const flapUp = P({ ...both([1, .25, -.1], [.1, -.55, .85]), ...stance(.3, .25), head: [-.1, 0, 0], hop: .08 });
  const flapDown = P({ ...both([.45, -.9, -.1], [-.3, -.35, .9]), ...stance(.3, .6), head: [.25, 0, 0] });
  const wag = l => P({ ...both([.7, -.65, -.45], [.55, -.6, -.55]), ...stance(.3, .75), hips: [l * .16, 0, 0], torso: [.42, -l * .2, l * .16], head: [-.35, 0, -l * .15] });
  const clap = P({ ...both([.25, -.2, 1], [-.75, .15, .65]), ...stance(.18, .1), head: [-.1, 0, 0], hop: .16 });

  const turn = (p, a) => P(Object.assign({}, p, { spin: a }));
  const low = p => P(Object.assign({}, p, stance(.36, .62)));
  const SEQ = {
    groove: { bpm: 112, keys: [g1, g2, M(g1), g2, g1, g2, M(g1), g2, g3, g2, M(g3), g2, pumpHi, g2, M(pumpHi), g2, turn(g1, PI * .66), turn(g2, PI * 1.33), turn(pumpHi, PI * 2), turn(g2, PI * 2), g3, M(g3), pumpHi, M(pumpHi)] },
    wave: { bpm: 330, snap: 1, keys: [0, 1, 2, 3, 4, 4, 3, 2, 1, 0].map(waveKey) },
    floss: { bpm: 150, keys: [tideLow, tideMid, tideHigh, tideWash, M(tideLow), M(tideMid), M(tideHigh), tideWash, tideLow, tideMid, turn(tideHigh, PI), turn(tideWash, PI), turn(M(tideLow), PI), turn(M(tideMid), PI * 1.5), turn(M(tideHigh), PI * 2), turn(tideWash, PI * 2)] },
    robot: { bpm: 135, snap: .28, keys: [r1, r1, r2, M(r1), r3, r2, M(r3), r4, r2, M(r4)] },
    disco: { bpm: 126, keys: [dUp, dDown, dUp, dDown, roll(.3, 1), roll(-.3, 1), roll(.3, -1), roll(-.3, -1), M(dUp), M(dDown), M(dUp), M(dDown), turn(dUp, 2), turn(dUp, 4), turn(dUp, PI * 2), turn(dDown, PI * 2)] },
    jacks: { bpm: 150, keys: [crouch, star, crouch, tuck, crouch, turn(star, PI), turn(crouch, PI), turn(tuck, PI * 2), pumpHi, g2, M(pumpHi), g2, crouch, turn(star, PI), turn(star, PI * 2), crouch] },
    kicks: { bpm: 140, keys: [kz, kzm, kz, kzm, kz, kzm, kzUp, crouch, turn(kz, PI * .5), turn(kzm, PI), turn(kz, PI * 1.5), turn(kzm, PI * 2), kz, kzm, kzUp, star] },
    spin: { bpm: 150, keys: [rockA, g2, rockB, g2, rockA, g2, rockB, crouch, turn(spinOpen, PI), turn(spinOpen, PI * 2), turn(spinOpen, PI * 3), turn(spinOpen, PI * 4), turn(spinOpen, PI * 5), turn(spinOpen, PI * 6), turn(freeze, PI * 6), turn(freeze, PI * 6)] },
    chicken: { bpm: 236, keys: [beak, beakOpen, beak, beakOpen, beak, beakOpen, beak, beakOpen, flapUp, flapDown, flapUp, flapDown, flapUp, flapDown, flapUp, flapDown, wag(1), wag(-1), wag(1), wag(-1), wag(1), wag(-1), wag(1), wag(-1), clap, P({ ...stance(.2, .3) }), clap, P({ ...stance(.2, .3) })] }
  };

  const mix = (a, b, k) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * k) : a + (b - a) * k;
  // how much each dance bounces in the knees and travels sideways
  const FLOW = { groove: [.2, .17], wave: [.07, 0], floss: [.12, .12], robot: [0, 0], disco: [.17, .14], jacks: [.05, 0], kicks: [.05, .1], spin: [.1, .08], chicken: [.14, .12] };
  const ease = f => f * f * (3 - 2 * f);
  function sample(d, t) {
    const n = d.keys.length, beat = Math.max(0, t) * d.bpm / 60, i = Math.floor(beat) % n;
    const prev = d.keys[(i + n - 1) % n], next = d.keys[i], after = d.keys[(i + 1) % n], hit = d.snap || .72, raw = beat % 1, f = Math.min(1, raw / hit);
    // whip into the pose with a little overshoot, then start drifting toward the next one so nothing freezes
    const k = d.snap === 1 ? f : 1 + 2.2 * Math.pow(f - 1, 3) + 1.2 * Math.pow(f - 1, 2), pose = {};
    const drift = !d.snap && raw > hit ? ease((raw - hit) / (1 - hit)) * .09 : 0;
    for (const key in REST) { const v = mix(prev[key], next[key], k); pose[key] = drift ? mix(v, after[key], drift) : v; }
    // spins never unwind when the loop restarts
    let from = prev.spin, to = next.spin; while (to - from > PI + .01) from += PI * 2; while (from - to > PI + .01) from -= PI * 2;
    pose.spin = from + (to - from) * ease(f);
    pose.hop = prev.hop + (next.hop - prev.hop) * ease(f) + A(S(beat * PI)) * .03;
    return pose;
  }
  // Pose at time t (seconds since the dance started). Hips lead, then arms, then hands and head follow.
  function dancePose(id, t) {
    const d = SEQ[id] || SEQ.groove, flow = FLOW[id] || FLOW.groove, pose = sample(d, t), beat = t * d.bpm / 60;
    if (d.snap !== .28) {
      const late = sample(d, t - .05), later = sample(d, t - .085), lead = sample(d, t + .025);
      pose.fL = late.fL; pose.fR = late.fR; pose.head = later.head; pose.hips = lead.hips;
    }
    const tempo = d.bpm > 180 ? beat / 2 : beat, bend = flow[0] * Math.pow(Math.cos(tempo * PI), 2);
    for (const side of ['L', 'R']) {
      const l = pose['l' + side], s_ = pose['s' + side];
      pose['l' + side] = [l[0], l[1], l[2] + bend]; pose['s' + side] = [s_[0], s_[1], s_[2] - bend];
    }
    pose.head = [pose.head[0] + bend * .5, pose.head[1], pose.head[2]];
    pose.slide = flow[1] * S(tempo * PI / 4);
    return pose;
  }

  // ---------- apply a pose to a jointed GLB skin ----------
  let tmp = null;
  const vectors = () => tmp || (tmp = { v: new THREE.Vector3(), r: new THREE.Vector3(), e: new THREE.Euler(), q: new THREE.Quaternion(), up: new THREE.Quaternion(), inv: new THREE.Quaternion() });
  const FORE_REST = { default: [.1, -1, .1], rabbit: [.56, -.83, 0], chicken: [.25, -1, 0], king: [.26, -1, .08], neon: [.26, -1, .08], poodle: [.1, -1, .3] };
  // blend eases from the walking pose into the dance. Returns where to put the whole body.
  function applyDance(nodes, skinId, pose, blend) {
    const T = vectors(), chicken = skinId === 'chicken';
    const dir = (a, side) => T.v.set(a[0] * side, a[1], a[2]).normalize();
    const rest = (a, side) => T.r.set(a[0] * side, a[1], a[2]).normalize();
    const set = (node, q) => node.o.quaternion.slerp(q, blend);
    const euler = (name, a) => { const node = nodes[name]; if (node) set(node, T.q.setFromEuler(T.e.set(a[0], a[1], a[2]))); };
    euler('torso', pose.torso); euler('head', pose.head);
    for (const key of ['torso', 'leg_L', 'leg_R']) if (nodes[key]) nodes[key].o.position.y = nodes[key].y;
    let drop = 0, restDrop = 0;
    for (const [L, side] of [['L', 1], ['R', -1]]) {
      const arm = nodes[(chicken ? 'wing_' : 'arm_') + L], fore = nodes['fore_' + L];
      if (arm) {
        const along = fore ? T.r.copy(fore.o.position).normalize() : rest(FORE_REST.chicken, side);
        T.up.setFromUnitVectors(along, dir(pose['a' + L], side)); set(arm, T.up);
        if (fore) { T.inv.copy(arm.o.quaternion).invert(); T.q.setFromUnitVectors(rest(FORE_REST[skinId] || FORE_REST.default, side), dir(pose['f' + L], side)); set(fore, T.inv.multiply(T.q)); }
      }
      const leg = nodes['leg_' + L], shin = nodes['shin_' + L];
      if (!leg || !shin) continue;
      // the legs lean against a hip shift so that the feet stay where they were
      const thigh = pose['l' + L].slice(); thigh[0] -= pose.hips[0] * side * .9;
      const knee = shin.o.position.length(), lower = leg.o.position.y + shin.o.position.y;
      T.up.setFromUnitVectors(T.r.copy(shin.o.position).normalize(), dir(thigh, side)); set(leg, T.up);
      T.inv.copy(leg.o.quaternion).invert(); T.q.setFromUnitVectors(T.r.set(0, -1, 0), dir(pose['s' + L], side)); set(shin, T.inv.multiply(T.q));
      const t = dir(thigh, side).y, s = dir(pose['s' + L], side).y;
      drop = Math.max(drop, -t * knee - s * lower);
      restDrop = Math.max(restDrop, -(shin.y / knee) * knee + lower);
    }
    return { x: (pose.hips[0] + (pose.slide || 0)) * blend, y: (Math.min(0, drop - restDrop) + pose.hop) * blend, spin: pose.spin };
  }

  // Little figure drawn from the dance itself, used instead of an icon.
  function icon(id) {
    const d = SEQ[id] || SEQ.groove, pick = { groove: 12, wave: 4, floss: 2, robot: 0, disco: 0, jacks: 1, kicks: 0, spin: 14, chicken: 8 }[id] || 0, p = d.keys[pick];
    const norm = a => { const x = a[0] + a[2] * .55, l = Math.hypot(x, a[1], a[2] * .4) || 1; return [x / l, a[1] / l]; };
    const line = (pts) => '<polyline points="' + pts.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ') + '"/>';
    const limb = (start, first, second, side, l1, l2) => { const a = norm(first), b = norm(second), m = [start[0] + a[0] * side * l1, start[1] - a[1] * l1]; return line([start, m, [m[0] + b[0] * side * l2, m[1] - b[1] * l2]]); };
    const hip = [32 + p.hips[0] * 30, 38], neck = [hip[0] - p.torso[2] * 14, 21];
    return '<svg class="dance-figure" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      line([hip, neck]) + '<circle cx="' + (neck[0] - p.head[2] * 6).toFixed(1) + '" cy="11" r="6" fill="currentColor" stroke="none"/>' +
      limb(neck, p.aL, p.fL, 1, 11, 11) + limb(neck, p.aR, p.fR, -1, 11, 11) + limb(hip, p.lL, p.sL, 1, 11, 11) + limb(hip, p.lR, p.sR, -1, 11, 11) + '</svg>';
  }

  // ---------- Island Pass ----------
  const XP_PER_LEVEL = 300, MAX_LEVEL = 30;
  const DANCE_REWARDS = { 3: 'wave', 6: 'floss', 9: 'robot', 13: 'disco', 17: 'jacks', 22: 'kicks', 27: 'spin' };
  const TIERS = [];
  for (let level = 2; level <= MAX_LEVEL; level++) {
    const reward = { level, kbucks: level % 5 === 0 ? 1000 : 300 };
    if (DANCE_REWARDS[level]) reward.dance = DANCE_REWARDS[level];
    if (level === MAX_LEVEL) { reward.kbucks = 3000; reward.skin = 'chicken'; }
    TIERS.push(reward);
  }
  const levelFor = xp => Math.min(MAX_LEVEL, 1 + Math.floor((Number(xp) || 0) / XP_PER_LEVEL));

  // Adds XP to a profile and grants every reward that was newly reached.
  function award(profile, xp) {
    profile.xp = (Number(profile.xp) || 0) + xp;
    const level = levelFor(profile.xp), from = Number(profile.bpClaimed) || 1, got = [];
    if (!Array.isArray(profile.ownedDances)) profile.ownedDances = ['groove'];
    if (!Array.isArray(profile.ownedSkins)) profile.ownedSkins = ['default'];
    for (const tier of TIERS) {
      if (tier.level <= from || tier.level > level) continue;
      profile.kbucks = (Number(profile.kbucks) || 0) + tier.kbucks;
      if (tier.dance) {
        if (profile.ownedDances.includes(tier.dance)) profile.kbucks += 500; // already bought: refund instead
        else profile.ownedDances.push(tier.dance);
      }
      if (tier.skin && !profile.ownedSkins.includes(tier.skin)) { profile.ownedSkins.push(tier.skin); if (!profile.ownedDances.includes('chicken')) profile.ownedDances.push('chicken'); }
      got.push(tier);
    }
    profile.bpClaimed = Math.max(from, level);
    return got;
  }

  // ---------- dance music, synthesised on the spot ----------
  const TUNES = { groove: [45, [0, 0, 7, 10]], wave: [41, [0, 3, 7, 3]], floss: [48, [0, 5, 7, 5]], robot: [38, [0, 0, 12, 0]], disco: [43, [0, 12, 7, 12]],
    jacks: [46, [0, 7, 3, 10]], kicks: [50, [0, 3, 5, 7]], spin: [40, [0, 0, 3, 5]], chicken: [52, [0, 4, 7, 4]] };
  let ac = null, out = null, noise = null, playing = '', nextStep = 0, step = 0;
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  function tone(type, freq, at, len, vol, slideTo) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(freq, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + len);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.001, at + len); o.connect(g); g.connect(out); o.start(at); o.stop(at + len);
  }
  function hiss(at, len, vol, from) {
    const b = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(); b.buffer = noise; f.type = 'highpass'; f.frequency.value = from;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.001, at + len); b.connect(f); f.connect(g); g.connect(out); b.start(at); b.stop(at + len);
  }
  // Call often with the dance that should be heard ('' for silence).
  function music(id) {
    if (!id) { if (playing) { playing = ''; out.gain.setTargetAtTime(0, ac.currentTime, .05); } return; }
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate / 4, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') ac.resume();
      let bpm = (SEQ[id] || SEQ.groove).bpm; while (bpm > 170) bpm /= 2;
      if (playing !== id) { playing = id; step = 0; nextStep = ac.currentTime + .05; out.gain.cancelScheduledValues(ac.currentTime); out.gain.setValueAtTime(.22, ac.currentTime); }
      const [root, line] = TUNES[id] || TUNES.groove, eighth = 30 / bpm;
      if (nextStep < ac.currentTime) nextStep = ac.currentTime + .02;
      for (; nextStep < ac.currentTime + .3; nextStep += eighth, step++) {
        const at = nextStep, s8 = step % 8;
        if (step % 2 === 0) tone('sine', 150, at, .16, .9, 45);
        if (s8 === 2 || s8 === 6) hiss(at, .12, .35, 1500);
        hiss(at, .035, step % 2 ? .22 : .1, 7000);
        tone('triangle', hz(root + line[(step >> 1) % 4]), at, eighth * .9, .42);
        if (s8 === 3 || s8 === 6 || (step % 16) === 14) tone('square', hz(root + 24 + line[(step >> 2) % 4]), at, eighth * .7, .07);
      }
    } catch (e) { /* no sound on this device */ }
  }

  // A glowing floor and a few sparks that follow a dancer.
  function danceFx() {
    const g = new THREE.Group(), mat = o => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(.95, 32), mat(.3)), ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.14, 40), mat(.7));
    disc.rotation.x = ring.rotation.x = -Math.PI / 2; disc.position.y = .05; ring.position.y = .06; g.add(disc, ring);
    const bit = new THREE.OctahedronGeometry(.05), sparks = [];
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(bit, mat(.9)); sparks.push(m); g.add(m); }
    g.userData.update = (id, t) => {
      let bpm = (SEQ[id] || SEQ.groove).bpm; while (bpm > 170) bpm /= 2;
      const beat = t * bpm / 60, pulse = Math.pow(1 - (beat % 1), 2), hue = (Math.floor(beat) * .17) % 1;
      disc.material.color.setHSL(hue, .9, .55); ring.material.color.setHSL((hue + .5) % 1, .95, .6);
      ring.scale.setScalar(1 + pulse * .22); disc.material.opacity = .22 + pulse * .22;
      sparks.forEach((m, i) => {
        const a = t * 1.3 + i * PI * 2 / 10, rise = (t * .55 + i * .37) % 1;
        m.position.set(Math.cos(a) * 1.05, .1 + rise * 2.1, Math.sin(a) * 1.05); m.scale.setScalar((1 - rise) * (1 + pulse)); m.rotation.y = a * 3;
        m.material.color.setHSL((hue + i * .1) % 1, .9, .65);
      });
    };
    return g;
  }

  window.CF = { music, danceFx, DANCES, dancePose, applyDance, icon, TIERS, XP_PER_LEVEL, MAX_LEVEL, levelFor, award };
})();
