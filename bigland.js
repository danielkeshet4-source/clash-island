// The big island: 4 km across, drawn in pieces around the player.
// Everything is computed from numbers, so every device builds exactly the same land.
(root => {
  'use strict';
  const PI = Math.PI, TAU = PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const hash = (x, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const noise = (x, z) => { const a = Math.floor(x), b = Math.floor(z), u = x - a, v = z - b, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v); return mix(mix(hash(a, b), hash(a + 1, b), p), mix(hash(a, b + 1), hash(a + 1, b + 1), p), q); };
  const BASE = 4, HALF = 2200, CITY = 480;
  // Distance of the shore from the middle, by direction.
  const coast = a => 1950 + 62 * Math.sin(3 * a + 1) + 34 * Math.sin(7 * a + 2) + 16 * Math.sin(13 * a + .5);

  // ---------- roads ----------
  const polar = (r, a) => [Math.cos(a) * r, Math.sin(a) * r], roads = [];
  const add = (kind, w, pts, closed) => { const line = []; for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)); for (let k = 0; k < n; k++) line.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)]); } line.push(closed ? line[0] : pts[pts.length - 1]); roads.push({ kind, w, line, closed: !!closed }); };
  const highway = a => 1480 + 45 * Math.sin(3 * a + 1) + 25 * Math.sin(5 * a);
  const circle = (r, n) => Array.from({ length: n }, (_, i) => polar(typeof r === 'function' ? r(i / n * TAU) : r, i / n * TAU));
  add('highway', 15, circle(highway, 300), true); add('street', 10, circle(500, 120), true);
  for (let k = -4; k <= 4; k++) { const q = k * 104, e = Math.sqrt(500 * 500 - q * q); add('street', k ? 8 : 11, [[q, -e], [q, e]]); add('street', k ? 8 : 11, [[-e, q], [e, q]]); }
  // Eight villages, each on a main road from the city to the highway.
  const villages = ['כפר היער', 'כפר הגשר', 'כפר הסלעים', 'כפר הגנים', 'כפר הבאר', 'כפר האורן', 'כפר הטחנה', 'כפר השדות'].map((name, i) => { const a = (i + .5) / 8 * TAU; return { name, a, x: polar(1010, a)[0], z: polar(1010, a)[1] }; });
  for (const v of villages) {
    const c = Math.cos(v.a), s = Math.sin(v.a), at = (u, w) => [v.x + c * u - s * w, v.z + s * u + c * w]; v.at = at;
    const main = []; for (let r = 500; r < highway(v.a); r += 24) { const bend = Math.sin((r - 500) / 95) * 22 * smooth(500, 600, r) * (1 - smooth(780, 850, r)); main.push([c * r - s * bend, s * r + c * bend]); } main.push(polar(highway(v.a), v.a)); add('main', 9, main);
    for (const u of [-80, 0, 80]) add('street', 7, [at(u, -165), at(u, 165)]); for (const w of [-82, 82]) add('street', 7, [at(-80, w), at(80, w)]);
  }
  // Four roads down to the beach.
  const beaches = [0, 1, 2, 3].map(i => { const a = i * PI / 2, p = polar(coast(a) - 75, a); add('main', 9, [polar(highway(a), a), p]); return { a, x: p[0], z: p[1] }; });

  // Exact distance to the edge of the closest road, and a rough far-away one for shaping hills.
  const cell = 24, near = new Map(), key = (a, b) => (a + 500) * 1000 + b + 500;
  roads.forEach((r, i) => r.line.forEach((p, k) => { if (!k) return; const o = r.line[k - 1], seg = { ax: o[0], az: o[1], bx: p[0] - o[0], bz: p[1] - o[1], w: r.w / 2, r }; seg.l = seg.bx * seg.bx + seg.bz * seg.bz || 1; for (let a = Math.floor((Math.min(o[0], p[0]) - 24) / cell); a <= Math.floor((Math.max(o[0], p[0]) + 24) / cell); a++) for (let b = Math.floor((Math.min(o[1], p[1]) - 24) / cell); b <= Math.floor((Math.max(o[1], p[1]) + 24) / cell); b++) { const c = key(a, b); if (!near.has(c)) near.set(c, []); near.get(c).push(seg); } }));
  function roadAt(x, z) { let d = 24, r = null; for (const s of near.get(key(Math.floor(x / cell), Math.floor(z / cell))) || []) { const u = clamp(((x - s.ax) * s.bx + (z - s.az) * s.bz) / s.l, 0, 1), e = Math.hypot(x - s.ax - s.bx * u, z - s.az - s.bz * u) - s.w; if (e < d) { d = e; r = s.r; } } return { d, r }; }
  const roadGap = (x, z) => roadAt(x, z).d;
  const N = 221, F = new Float32Array(N * N).fill(1e4), G = HALF * 2 / (N - 1);
  for (const r of roads) for (const p of r.line) F[Math.round((p[1] + HALF) / G) * N + Math.round((p[0] + HALF) / G)] = 0;
  for (const pass of [1, -1]) for (let n = 0; n < N * N; n++) { const i = pass > 0 ? n : N * N - 1 - n, x = i % N, y = i / N | 0; for (const [dx, dy, d] of [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.414], [1, -1, 1.414]]) { const a = x + dx * pass, b = y + dy * pass; if (a >= 0 && b >= 0 && a < N && b < N) F[i] = Math.min(F[i], F[b * N + a] + d * G); } }
  function roadFar(x, z) { const u = clamp((x + HALF) / G, 0, N - 1.001), v = clamp((z + HALF) / G, 0, N - 1.001), a = u | 0, b = v | 0, i = b * N + a; return mix(mix(F[i], F[i + 1], u - a), mix(F[i + N], F[i + N + 1], u - a), v - b); }

  // ---------- height ----------
  const inland = (x, z) => coast(Math.atan2(z, x)) - Math.hypot(x, z);
  function height(x, z) {
    const d = inland(x, z), shore = d < 0 ? Math.max(-16, d * .055) : Math.min(BASE, d * .045); if (d < 130) return shore;
    const away = smooth(45, 260, roadFar(x, z)) * smooth(130, 420, d) * smooth(560, 760, Math.hypot(x, z)); if (away <= 0) return shore;
    const n = noise(x / 230 + 7, z / 230 + 3) * .62 + noise(x / 95, z / 95) * .28 + noise(x / 38, z / 38) * .1; return shore + away * Math.pow(n, 1.6) * 120;
  }

  // ---------- buildings, houses and fuel stations ----------
  const HOUSE = [0xe9e2d0, 0x9fb8c4, 0xc98a6e, 0xe6cf93, 0xc2cdb2, 0xdcd3c8], ROOF = [0xa9513a, 0x5a646e, 0x6b5a4c, 0x8a5038], TOWER = [0xd8d4c8, 0xb9c3c9, 0xc9b296, 0xa8b4a6, 0xc7a48c, 0xe0dccf];
  const boxes = [], stations = [];
  const fits = (x, z, r) => roadGap(x, z) > r && !stations.some(s => Math.hypot(s.x - x, s.z - z) < 26 + r);
  // A station stands beside its road, with room to drive in.
  const station = (x, z, a, name) => stations.push({ x, z, a, name });
  for (const i of [0, 3, 6]) { const v = villages[i], [x, z] = v.a !== undefined ? polar(537, v.a + .05) : [0, 0]; station(x, z, -v.a - .05 - PI / 2, 'תחנת העיר'); }
  for (const v of villages) { const [x, z] = v.at(-122, 27); station(x, z, -v.a + PI, v.name); }
  for (const b of beaches) { const a = b.a + .035, [x, z] = polar(highway(a) + 32, a); station(x, z, -a + PI / 2, 'הכביש המהיר'); }
  // City blocks: towers in the middle, apartment houses around them, family homes at the edge.
  for (let i = -5; i < 5; i++) for (let j = -5; j < 5; j++) {
    const cx = i * 104 + 52, cz = j * 104 + 52, r = Math.hypot(cx, cz); if (r > 470) continue;
    const kind = r < 170 ? 2 : r < 320 ? 1 : 0, n = kind === 2 ? 2 : 3, gap = 104 / n - (kind === 2 ? 8 : 5);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      if (kind < 2 && a === 1 && b === 1) continue; const h = hash(i * 31 + a * 7 + 5, j * 37 + b * 11), g = hash(i * 13 + a, j * 17 + b * 5 + 9), x = cx + (a - (n - 1) / 2) * gap, z = cz + (b - (n - 1) / 2) * gap; if (kind === 1 && h < .22) continue;
      const floors = kind === 2 ? 8 + Math.floor(h * 12) : kind === 1 ? 4 + Math.floor(h * 4) : h < .5 ? 1 : 2, w = kind === 2 ? 24 + g * 8 : kind === 1 ? 17 + g * 5 : 10 + g * 2.5, d = kind === 2 ? 23 + h * 8 : kind === 1 ? 15 + h * 4 : 8.8;
      if (!fits(x, z, Math.max(w, d) * .55) || kind === 0 && Math.hypot(x, z) > CITY) continue;
      boxes.push({ x, z, a: kind ? 0 : (b === 0 ? PI : b === 2 ? 0 : a === 0 ? -PI / 2 : PI / 2), w, d, h: floors * 3.1 + .4, house: !kind, wall: (kind ? TOWER : HOUSE)[Math.floor(g * 6)], roof: ROOF[Math.floor(h * 4)] });
    }
  }
  boxes.push({ x: 52, z: -52, a: 0, w: 30, d: 30, h: 84, house: false, wall: 0xb9c3c9, roof: ROOF[1], tower: true }); { const t = boxes[boxes.length - 1]; for (let i = boxes.length - 2; i >= 0; i--) if (Math.abs(boxes[i].x - t.x) < 34 && Math.abs(boxes[i].z - t.z) < 34) boxes.splice(i, 1); }
  // Village homes along both sides of every village street.
  for (const v of villages) {
    let n = 0; const put = (u, w, a) => { const [x, z] = v.at(u, w), h = hash(x * 3, z * 3), g = hash(z * 5, x * 7); if (fits(x, z, 7.5) && !boxes.some(b => Math.hypot(b.x - x, b.z - z) < 15)) { boxes.push({ x, z, a: -v.a + a, w: 10 + h * 2.5, d: 8.8, h: g < .55 ? 3.5 : 6.6, house: true, wall: HOUSE[Math.floor(g * 6)], roof: ROOF[Math.floor(h * 4)] }); n++; } };
    for (const u of [-80, 0, 80]) for (const s of [-1, 1]) for (let w = -158; w <= 158; w += 17.5) put(u + s * 15, w, s > 0 ? -PI / 2 : PI / 2); for (const w of [-82, 82]) for (const s of [-1, 1]) for (const u of [-52, -34, 34, 52]) put(u, w + s * 15, s > 0 ? PI : 0); v.homes = n;
  }
  const api = { BASE, HALF, CITY, coast, highway, polar, roads, villages, beaches, stations, boxes, roadAt, roadGap, roadFar, height, inland, noise, hash, smooth, clamp, mix };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BIG = api;
})(typeof window !== 'undefined' ? window : globalThis);
