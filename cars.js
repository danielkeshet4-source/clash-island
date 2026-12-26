// The cars: where they stand at the start, what each kind can do, and how they move.
// Shared by the page and the server, so both agree on every car.
(root => {
  'use strict';
  const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // max: metres per second on a road, off: share of it on grass, acc: pull, hp: strength, mass: how little it is pushed.
  const KINDS = {
    family: { name: 'FAMILY CAR', max: 36, acc: 15, off: .62, hp: 220, mass: 1, half: 2.25, r: .9 },
    offroad: { name: 'OFF-ROADER', max: 31, acc: 14, off: .92, hp: 280, mass: 1.3, half: 2.3, r: .98 },
    pickup: { name: 'PICKUP', max: 30, acc: 14, off: .8, hp: 340, mass: 1.5, half: 2.55, r: .98 },
    van: { name: 'VAN', max: 25, acc: 9, off: .56, hp: 300, mass: 1.6, half: 2.45, r: .98 }
  };
  // Driver first. x is to the car's left, z is forward.
  const SEATS = {
    family: [[.4, .02], [-.4, .02], [.4, -.82], [-.4, -.82]], offroad: [[.42, .1], [-.42, .1], [.42, -.9], [-.42, -.9]],
    pickup: [[.42, .15], [-.42, .15], [.45, -1.5], [-.45, -1.5]], van: [[.42, .75], [-.42, .75], [.42, -.5], [-.42, -.5]]
  };
  const E = PI / 2;
  const CARS = [
    // city
    ['family', -69.1, -84, 0], ['offroad', -62.9, -64, PI], ['pickup', -69.1, -26, 0], ['family', -62.9, 42, PI], ['van', -69.1, 80, 0],
    ['family', 74.9, -80, 0], ['pickup', 81.1, -62, PI], ['family', 81.1, -26, PI], ['offroad', 74.9, 40, 0], ['family', 81.1, 78, PI],
    ['offroad', -86, -41.9, E], ['van', 100, -48.1, -E], ['family', -22, 65.1, E], ['pickup', 34, 58.9, -E],
    ['family', 2, 74.4, 0], ['offroad', 9.6, 74.4, PI], ['van', -109.8, 42, 0], ['family', -105.3, 38.6, PI],
    // ring road, villages and the beach
    ['offroad', -148.9, -4, 0], ['van', 8, 144.9, E], ['family', -8, -146.9, E],
    ['pickup', 129.8, -134.6, -PI / 4], ['offroad', -115.5, -119.6, PI * .8], ['pickup', -107.6, 111.3, -.72], ['offroad', 122.5, 102.4, 1.2],
    ['pickup', 452, 13.1, E], ['offroad', 466, 6.9, -E], ['family', 250, 65.1, E]
  ].map(([kind, x, z, a], id) => ({ id, kind, x, z, a }));

  // TANK is seconds of full gas. Turbo adds speed for a few seconds, burns fuel faster and then has to recover.
  const TANK = 300, TURBO = { speed: 1.45, pull: 1.9, lasts: 5, rests: 10, burns: 3 };
  const fuelUp = (c, share = 1) => { c.fuel = TANK * share; if (c.turbo === undefined) c.turbo = 1; return c; };
  const fresh = q => ({ id: q.id, kind: q.kind, x: q.x, y: 0, z: q.z, a: q.a, vx: 0, vz: 0, v: 0, slip: 0, hp: KINDS[q.kind].hp, dead: false, burn: 0, wet: 0, off: false, pitch: 0, roll: 0 });
  // One step of driving. input: { gas -1..1, steer -1..1 (left is +), hand }.
  // env: ground(x, z, y) height, road(x, z) true on hard ground, depth(x, y, z) metres of water over the wheels.
  function step(c, input, dt, env) {
    const K = KINDS[c.kind], sin = Math.sin(c.a), cos = Math.cos(c.a);
    let fwd = c.vx * sin + c.vz * cos, side = c.vx * cos - c.vz * sin;
    const road = env.road(c.x, c.z), deep = env.depth(c.x, c.y, c.z);
    c.wet = deep; if (deep > 1.05) c.off = true; else if (deep < .5) c.off = false;
    // Cars without a tank (fuel undefined) never run dry.
    const dry = c.fuel !== undefined && c.fuel <= 0, live = !c.dead && !c.off && c.hp > 0 && !dry, tired = c.tired && c.turbo < .3;
    const boost = live && !!input.boost && input.gas > 0 && c.turbo > 0 && !tired; c.boosting = boost;
    if (c.turbo !== undefined) { c.turbo = clamp(c.turbo + (boost ? -dt / TURBO.lasts : dt / TURBO.rests), 0, 1); c.tired = c.turbo <= 0 || tired; }
    const pull = K.acc * (boost ? TURBO.pull : 1), top = K.max * (boost ? TURBO.speed : 1) * (env.fast && env.fast(c.x, c.z) ? 1.2 : 1) * (road ? 1 : K.off) * (deep > .25 ? .45 : 1), gas = live ? clamp(input.gas || 0, -1, 1) : 0;
    if (gas > 0) fwd += fwd < 0 ? 30 * dt : pull * gas * dt * clamp(1.15 - fwd / top, -.6, 1);
    else if (gas < 0) fwd += fwd > .5 ? -30 * dt : fwd > -9 ? -K.acc * .8 * dt : 0;
    if (c.fuel !== undefined) c.fuel = Math.max(0, c.fuel - dt * (.08 + Math.abs(gas) * (boost ? TURBO.burns : 1)) * (live ? 1 : 0));
    const drag = (input.hand ? 20 : 0) + (gas ? 0 : 4) + (deep > .25 ? 8 : 0) + (deep > 1.05 ? 22 : 0) + (c.dead ? 14 : 0) + (fwd > top ? 13 : 0);
    fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), drag * dt);
    side *= Math.exp(-dt * (input.hand ? 2.1 : road ? 9 : 6));
    const s = clamp(input.steer || 0, -1, 1) * (live || Math.abs(fwd) > 1 ? 1 : 0);
    c.a += s * clamp(fwd / 7, -1, 1) * (2.15 - 1.15 * Math.min(1, Math.abs(fwd) / 36)) * (input.hand ? 1.45 : 1) * dt;
    // The body keeps its old direction for a moment, so hard turns slide a little.
    const ns = Math.sin(c.a), nc = Math.cos(c.a), vx = fwd * sin + side * cos, vz = fwd * cos - side * sin;
    fwd = vx * ns + vz * nc; side = vx * nc - vz * ns;
    c.vx = fwd * ns + side * nc; c.vz = fwd * nc - side * ns; c.v = fwd; c.slip = side;
    c.x += c.vx * dt; c.z += c.vz * dt;
    // Height, slope and lean come from the ground under the wheels.
    const h = K.half * .6, f = env.ground(c.x + ns * h, c.z + nc * h, c.y), b = env.ground(c.x - ns * h, c.z - nc * h, c.y), y = (f + b) / 2;
    c.y += clamp(y - c.y, -14 * dt, 1) * (y > c.y ? Math.min(1, dt * 18) : 1);
    const k = Math.min(1, dt * 9); c.pitch += (Math.atan2(b - f, h * 2) - c.pitch) * k; c.roll += (clamp(s * fwd * .0022 + side * .012, -.09, .09) - c.roll) * k;
    return c;
  }
  // Three circles along the body: used for bumping into things.
  function circles(c) { const K = KINDS[c.kind], d = K.half - K.r, s = Math.sin(c.a), q = Math.cos(c.a); return [-1, 0, 1].map(i => [c.x + s * d * i, c.z + q * d * i, K.r]); }
  function seat(c, i) { const [l, f] = SEATS[c.kind][i] || SEATS[c.kind][0], s = Math.sin(c.a), q = Math.cos(c.a); return [c.x + q * l + s * f, c.z - s * l + q * f]; }
  // How much a car hurts someone it hits: a little, never more than 15.
  const bump = v => { v = Math.abs(v); return v < 7 ? 0 : Math.round(clamp(3 + v * .34, 5, 15)); };

  const api = { KINDS, SEATS, CARS, BURN: 4, TANK, TURBO, fuelUp, fresh, step, circles, seat, bump };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CWCARS = api;
})(typeof window !== 'undefined' ? window : globalThis);
