// The waves that close a match: timing, height and damage. Shared by the page and the server,
// so every player and every bot sees exactly the same water.
(root => {
  'use strict';
  const SEA = 556, IN = 26, HOLD = 8, OUT = 18, WARN = 15;
  // at: seconds into the match, reach: how close to the island centre the water comes,
  // height: metres of water, damage: health per second while touching it.
  const WAVES = [
    { at: 90, reach: 505, height: .55, damage: 1, name: 'THE BEACH' },
    { at: 150, reach: 330, height: 1.0, damage: 1, name: 'THE OUTER FOREST' },
    { at: 210, reach: 186, height: 1.5, damage: 2, name: 'THE VILLAGES' },
    { at: 270, reach: 112, height: 1.9, damage: 2, name: 'THE EDGE OF THE CITY' },
    { at: 330, reach: 0, height: 2.4, damage: 3, name: 'THE WHOLE CITY EXCEPT HIGH GROUND' }
  ];
  const HILLS = [
    { x: 6, z: -62, r: 48, top: 13, h: 16, name: 'LAST HILL' },
    { x: -395, z: -90, r: 46, top: 10, h: 11 }, { x: -120, z: 415, r: 48, top: 10, h: 12 }, { x: 90, z: -420, r: 46, top: 10, h: 11 }
  ];
  function hill(x, z) {
    for (const q of HILLS) {
      const dx = x - q.x, dz = z - q.z; if (Math.abs(dx) > q.r || Math.abs(dz) > q.r) continue;
      const d = Math.hypot(dx, dz); if (d >= q.r) continue;
      const f = d <= q.top ? 1 : 1 - (d - q.top) / (q.r - q.top); return q.h * f * f * (3 - 2 * f);
    }
    return 0;
  }
  const ease = k => k * k * (3 - 2 * k), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // The next wave and how long until it starts. It is announced WARN seconds ahead, even while the last one drains.
  function nextWave(t) {
    const index = WAVES.findIndex(w => w.at > t); if (index < 0) return null;
    const wave = WAVES[index]; return { index, wave, reach: wave.reach, until: wave.at - t, warn: wave.at - t <= WARN };
  }
  // The state of the water t seconds into the match.
  function waveAt(t) { return Object.assign(waterAt(t), { next: nextWave(t) }); }
  function waterAt(t) {
    const last = WAVES.length - 1;
    for (let i = last; i >= 0; i--) {
      const w = WAVES[i], s = t - w.at;
      if (s < 0) continue;
      const base = { index: i, wave: w, time: t, damage: w.damage, reach: w.reach, on: true, final: false, rise: 0 };
      if (s < IN) return { ...base, phase: 'in', front: SEA - (SEA - w.reach) * ease(s / IN), height: w.height * clamp(s / 5, 0, 1), crest: clamp(s / 5, 0, 1) };
      if (i === last) {
        // The last wave stays, and the sea keeps rising until one team is left.
        const r = s - IN;
        return { ...base, phase: 'rise', final: true, front: -40, height: w.height, rise: .12 * r + .0022 * r * r, damage: w.damage + r / 40, crest: Math.max(0, 1 - r / 6) };
      }
      if (s < IN + HOLD) return { ...base, phase: 'hold', front: w.reach, height: w.height, crest: Math.max(0, 1 - (s - IN) / 3) };
      const o = s - IN - HOLD;
      if (o < OUT) return { ...base, phase: 'out', front: w.reach + (SEA - w.reach) * ease(o / OUT), height: w.height * clamp((OUT - o) / 5, 0, 1), crest: 0 };
      break;
    }
    const index = WAVES.findIndex(w => w.at > t), wave = WAVES[index];
    return { index, wave, time: t, on: false, final: false, phase: wave.at - t <= WARN ? 'warn' : 'calm', until: wave.at - t, reach: wave.reach, front: SEA, height: 0, crest: 0, rise: 0, damage: 0 };
  }
  // The edge of the water is not a perfect circle. The same wobble is in the water shader.
  const wobble = (a, t) => Math.sin(a * 7 + t * .35) * 3 + Math.sin(a * 17 - t * .5) * 1.6;
  // Height of the water surface at a point, or -99 where it is dry.
  function surface(s, x, z) {
    if (!s || !s.on) return -99;
    const q = Math.hypot(x, z) - s.front - wobble(Math.atan2(z, x), s.time);
    if (q <= 0) return -99;
    const body = s.height * (.18 + .82 * ease(clamp(q / 16, 0, 1)));
    return -.04 + body + s.rise + s.crest * s.height * .75 * Math.exp(-Math.pow((q - 7) / 4.5, 2));
  }
  const api = { WAVES, SEA, HILLS, waveAt, surface, hill };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CWAVE = api;
})(typeof window !== 'undefined' ? window : globalThis);
