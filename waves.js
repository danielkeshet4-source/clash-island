// The sea that closes a match: fifteen waves, each a little higher and further in than the last.
// Shared by the page and the server, so every player and every bot sees exactly the same water.
(root => {
  'use strict';
  const BIG = typeof module !== 'undefined' && module.exports ? require('./bigland') : root.BIG;
  const SEA = 1960, IN = 30, HOLD = 9, OUT = 18, WARN = 15, BACK = 80;
  const NAMES = ['THE BEACH', 'THE BEACH ROAD', 'THE OUTER FOREST', 'THE HIGHWAY', 'THE HILLS', 'THE FAR SIDE OF THE VILLAGES', 'THE VILLAGES', 'THE MIDDLE OF THE VILLAGES', 'THE NEAR SIDE OF THE VILLAGES', 'THE INNER FOREST', 'THE FIELDS AROUND THE CITY', 'THE RING ROAD', 'THE EDGE OF THE CITY', 'THE CITY STREETS', 'EVERYTHING BUT ROOFS AND THE PARK HILL'];
  const REACH = [1880, 1790, 1680, 1550, 1400, 1230, 1090, 970, 850, 720, 600, 500, 370, 210, 0];
  // at: seconds into the match, reach: how close to the middle the water comes, height: metres, damage: health per second.
  const WAVES = REACH.map((reach, i) => ({ at: 120 + i * 72, reach, height: +(.5 + i * .14).toFixed(2), damage: 1 + Math.floor(i / 5), name: NAMES[i] }));
  const HILLS = [BIG.PARK], hill = (x, z) => { const g = BIG.ground(x, z) + .04; return g > 0 ? g : 0; };
  const ease = k => k * k * (3 - 2 * k), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Between waves the sea only pulls back a little: the land it took stays under water.
  const rest = i => i < 0 ? SEA : WAVES[i].reach + BACK;

  // The next wave and how long until it starts. It is announced WARN seconds ahead.
  function nextWave(t) {
    const index = WAVES.findIndex(w => w.at > t); if (index < 0) return null;
    const wave = WAVES[index]; return { index, wave, reach: wave.reach, until: wave.at - t, warn: wave.at - t <= WARN };
  }
  // The state of the water t seconds into the match.
  function waveAt(t) { return Object.assign(waterAt(t), { next: nextWave(t) }); }
  function waterAt(t) {
    const last = WAVES.length - 1;
    for (let i = last; i >= 0; i--) {
      const w = WAVES[i], s = t - w.at; if (s < 0) continue;
      const from = rest(i - 1), before = i ? WAVES[i - 1].height : 0, base = { index: i, wave: w, time: t, damage: w.damage, reach: w.reach, on: true, final: false, rise: 0 };
      if (s < IN) return { ...base, phase: 'in', front: from - (from - w.reach) * ease(s / IN), height: before + (w.height - before) * clamp(s / 6, 0, 1), crest: clamp(s / 5, 0, 1) };
      if (i === last) { // The last wave stays, and the sea keeps rising until one team is left.
        const r = s - IN; return { ...base, phase: 'rise', final: true, front: -40, height: w.height, rise: .10 * r + .0016 * r * r, damage: w.damage + r / 40, crest: Math.max(0, 1 - r / 6) };
      }
      if (s < IN + HOLD) return { ...base, phase: 'hold', front: w.reach, height: w.height, crest: Math.max(0, 1 - (s - IN) / 3) };
      const o = clamp((s - IN - HOLD) / OUT, 0, 1);
      return { ...base, phase: o < 1 ? 'out' : 'calm', front: w.reach + BACK * ease(o), height: w.height, crest: 0 };
    }
    const wave = WAVES[0];
    return { index: 0, wave, time: t, on: false, final: false, phase: wave.at - t <= WARN ? 'warn' : 'calm', until: wave.at - t, reach: wave.reach, front: SEA, height: 0, crest: 0, rise: 0, damage: 0 };
  }
  // The edge of the water is not a perfect circle. The same wobble is in the water shader.
  const wobble = (a, t) => Math.sin(a * 7 + t * .35) * 3 + Math.sin(a * 17 - t * .5) * 1.6;
  // Height of the water surface at a point, or -99 where it is dry.
  // Behind the front the sea runs over the natural hills too: only roofs and the park hill stay dry.
  function surface(s, x, z) {
    if (!s || !s.on) return -99;
    const q = Math.hypot(x, z) - s.front - wobble(Math.atan2(z, x), s.time); if (q <= 0) return -99;
    const body = s.height * (.18 + .82 * ease(clamp(q / 16, 0, 1)));
    const flat = -.04 + body + s.rise + s.crest * s.height * .75 * Math.exp(-Math.pow((q - 7) / 4.5, 2)), land = BIG.height(x, z) - BIG.BASE;
    return land > .05 ? Math.max(flat, land - .04 + body + s.rise) : flat;
  }
  const api = { WAVES, SEA, HILLS, waveAt, surface, hill };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CWAVE = api;
})(typeof window !== 'undefined' ? window : globalThis);
