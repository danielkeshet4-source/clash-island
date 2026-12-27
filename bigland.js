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
    const c = Math.cos(v.a), s = Math.sin(v.a), at = (u, w) => [v.x + u, v.z + w]; v.at = at;
    const main = []; for (let r = 500; r < highway(v.a); r += 24) { if (r > 830 && r < 1190) continue; const bend = Math.sin((r - 500) / 95) * 22 * smooth(500, 600, r) * (1 - smooth(780, 850, r)); main.push([c * r - s * bend, s * r + c * bend]); } main.push(polar(highway(v.a), v.a)); add('main', 9, main);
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
  // Value noise together with its slope, so that the next layers know how steep the ground already is.
  const noiseD = (x, z) => { const a = Math.floor(x), b = Math.floor(z), u = x - a, v = z - b, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v), h00 = hash(a, b), h10 = hash(a + 1, b), h01 = hash(a, b + 1), h11 = hash(a + 1, b + 1), k = h00 - h10 - h01 + h11;
    return [h00 + (h10 - h00) * p + (h01 - h00) * q + k * p * q, 6 * u * (1 - u) * (h10 - h00 + k * q), 6 * v * (1 - v) * (h01 - h00 + k * p)]; };
  // Erosion noise: detail is washed off steep slopes and settles in the flats, and water cuts
  // branching gullies down the hillsides. Returns 0..1.
  function eroded(x, z) {
    let px = x / 230 + 7, pz = z / 230 + 3, amp = .62, sum = 0, gx = 0, gz = 0;
    for (let i = 0; i < 4; i++) { const [n, dx, dz] = noiseD(px, pz); gx += dx; gz += dz; sum += amp * n / (1 + .55 * (gx * gx + gz * gz)); amp *= .52; const nx = 1.7 * px - 1.1 * pz, nz = 1.1 * px + 1.7 * pz; px = nx; pz = nz; }
    const base = clamp((sum - .08) * 1.35, 0, 1), wx = x + (noise(x / 90, z / 90) - .5) * 70, wz = z + (noise(x / 90 + 31, z / 90 + 17) - .5) * 70;
    const gully = 1 - Math.abs(noise(wx / 74, wz / 74) * 2 - 1), fine = 1 - Math.abs(noise(wx / 34 + 5, wz / 34 + 9) * 2 - 1);
    const cut = (gully * gully * gully * .22 + fine * fine * fine * .07) * smooth(.12, .5, base);
    return Math.max(0, Math.pow(base, 1.45) * 1.12 - cut * .75);
  }
  function height(x, z) {
    const d = inland(x, z), shore = d < 0 ? Math.max(-16, d * .055) : Math.min(BASE, d * .045); if (d < 130) return shore;
    const away = smooth(45, 260, roadFar(x, z)) * smooth(130, 420, d) * smooth(560, 760, Math.hypot(x, z)); if (away <= 0) return shore;
    return shore + away * eroded(x, z) * 56;
  }

  // ---------- buildings, houses and fuel stations ----------
  const HOUSE = [0xe9e2d0, 0x9fb8c4, 0xc98a6e, 0xe6cf93, 0xc2cdb2, 0xdcd3c8], ROOF = [0xa9513a, 0x5a646e, 0x6b5a4c, 0x8a5038], TOWER = [0xd8d4c8, 0xb9c3c9, 0xc9b296, 0xa8b4a6, 0xc7a48c, 0xe0dccf];
  const boxes = [], stations = [];
  const fits = (x, z, r) => roadGap(x, z) > r && !stations.some(s => Math.hypot(s.x - x, s.z - z) < 26 + r);
  // A station stands beside its road, with room to drive in.
  const station = (x, z, a, name) => stations.push({ x, z, a, name });
  for (const i of [0, 3, 6]) { const v = villages[i], [x, z] = v.a !== undefined ? polar(537, v.a + .05) : [0, 0]; station(x, z, -v.a - .05 - PI / 2, 'תחנת העיר'); }
  for (const v of villages) { const [x, z] = v.at(-104, 0); station(x, z, -PI / 2, v.name); }
  for (const b of beaches) { const a = b.a + .035, [x, z] = polar(highway(a) + 32, a); station(x, z, -a + PI / 2, 'הכביש המהיר'); }
  // The hill park: one city block without houses, the last dry ground.
  const PARK = { x: -156, z: 156, r: 44, top: 11, h: 15, name: 'HILL PARK' };
  // City blocks: towers in the middle, apartment houses around them, family homes at the edge.
  for (let i = -5; i < 5; i++) for (let j = -5; j < 5; j++) {
    const cx = i * 104 + 52, cz = j * 104 + 52, r = Math.hypot(cx, cz); if (r > 470 || cx === PARK.x && cz === PARK.z) continue;
    const kind = r < 170 ? 2 : r < 320 ? 1 : 0, n = kind === 2 ? 2 : 3, gap = 104 / n - (kind === 2 ? 8 : 5);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      if (kind < 2 && a === 1 && b === 1) continue; const h = hash(i * 31 + a * 7 + 5, j * 37 + b * 11), g = hash(i * 13 + a, j * 17 + b * 5 + 9), x = cx + (a - (n - 1) / 2) * gap, z = cz + (b - (n - 1) / 2) * gap; if (kind === 1 && h < .22) continue;
      const floors = kind === 2 ? 8 + Math.floor(h * 12) : kind === 1 ? 4 + Math.floor(h * 4) : h < .5 ? 1 : 2, size = kind === 2 ? [[26, 24], [30, 26], [24, 28]] : [[18, 16], [22, 16], [18, 20]], [w, d] = kind ? size[Math.floor(g * 3)] : [10.5, 8.4];
      if (!fits(x, z, Math.max(w, d) * .55) || kind === 0 && Math.hypot(x, z) > CITY) continue;
      boxes.push({ x, z, a: kind ? 0 : (b === 0 ? PI : b === 2 ? 0 : a === 0 ? -PI / 2 : PI / 2), w, d, h: kind ? floors * 3.1 + .45 : floors > 1 ? 6.35 : 3.3, floors, house: !kind, look: Math.floor(g * 5), garage: Math.floor(h * 30) % 3 - 1, wall: (kind ? TOWER : HOUSE)[Math.floor(g * 6)], roof: ROOF[Math.floor(h * 4)] });
    }
  }
  boxes.push({ x: 52, z: -52, a: 0, w: 30, d: 26, h: 27 * 3.1 + .45, floors: 27, house: false, wall: 0xb9c3c9, roof: ROOF[1], tower: true }); { const t = boxes[boxes.length - 1]; for (let i = boxes.length - 2; i >= 0; i--) if (Math.abs(boxes[i].x - t.x) < 34 && Math.abs(boxes[i].z - t.z) < 34) boxes.splice(i, 1); }
  // Village homes along both sides of every village street.
  for (const v of villages) {
    let n = 0; const put = (u, w, a) => { const [x, z] = v.at(u, w), h = hash(x * 3, z * 3), g = hash(z * 5, x * 7); if (fits(x, z, 7.5) && !boxes.some(b => Math.hypot(b.x - x, b.z - z) < 15)) { const floors = g < .55 ? 1 : 2; boxes.push({ x, z, a, w: 10.5, d: 8.4, h: floors > 1 ? 6.35 : 3.3, floors, house: true, village: v, look: Math.floor(g * 5), garage: Math.floor(h * 30) % 3 - 1, wall: HOUSE[Math.floor(g * 6)], roof: ROOF[Math.floor(h * 4)] }); n++; } };
    for (const u of [-80, 0, 80]) for (const s of [-1, 1]) for (let w = -158; w <= 158; w += 17.5) put(u + s * 15, w, s > 0 ? -PI / 2 : PI / 2); for (const w of [-82, 82]) for (const s of [-1, 1]) for (const u of [-52, -34, 34, 52]) put(u, w + s * 15, s > 0 ? PI : 0); v.homes = n;
  }
  const EN = ['PINE VILLAGE', 'BRIDGE VILLAGE', 'ROCK VILLAGE', 'GARDEN VILLAGE', 'WELL VILLAGE', 'OAK VILLAGE', 'MILL VILLAGE', 'FIELD VILLAGE']; villages.forEach((v, i) => { v.en = EN[i]; });
  boxes.forEach((b, i) => { b.id = i; b.rot = ((Math.round(b.a / (PI / 2)) % 4) + 4) % 4; });
  // Parked cars by the kerb, facing the way traffic goes on their side.
  const parked = [], KIND = ['family', 'offroad', 'pickup', 'family', 'van'];
  function park(r, i, side) {
    const a = r.line[i], b = r.line[Math.min(r.line.length - 1, i + 1)], dx = (b[0] - a[0]) * side, dz = (b[1] - a[1]) * side, l = Math.hypot(dx, dz); if (!l) return false; const o = r.w / 2 - 1.15, x = a[0] - dz / l * o, z = a[1] + dx / l * o;
    if (parked.some(q => Math.hypot(q.x - x, q.z - z) < 24)) return false; for (const s of near.get(key(Math.floor(x / cell), Math.floor(z / cell))) || []) { if (s.r === r) continue; const u = clamp(((x - s.ax) * s.bx + (z - s.az) * s.bz) / s.l, 0, 1); if (Math.hypot(x - s.ax - s.bx * u, z - s.az - s.bz * u) < s.w + 7) return false; }
    parked.push({ id: parked.length, kind: KIND[parked.length % 5], x, z, a: Math.atan2(dx, dz) }); return true;
  }
  for (const s of stations) parked.push({ id: parked.length, kind: KIND[parked.length % 5], x: s.x - Math.cos(s.a) * 10 + Math.sin(s.a) * 3, z: s.z + Math.sin(s.a) * 10 + Math.cos(s.a) * 3, a: s.a });
  { const streets = roads.filter(r => r.kind === 'street'), rest = roads.filter(r => r.kind !== 'street'); for (let n = 0; n < 4000 && parked.length < 150; n++) { const pool = n % 4 ? streets : rest, r = pool[Math.floor(hash(n, 3) * pool.length)]; park(r, 2 + Math.floor(hash(n, 7) * (r.line.length - 4)), hash(n, 11) < .5 ? 1 : -1); } }
  // Height in the game's own numbers: city streets are at zero, the calm sea is four metres lower.
  const SEA_Y = -BASE - .04, park2 = PARK.r * PARK.r;
  function ground(x, z) { let y = height(x, z) - BASE - .04; const dx = x - PARK.x, dz = z - PARK.z, q = dx * dx + dz * dz; if (q < park2) { const d = Math.sqrt(q), f = d <= PARK.top ? 1 : 1 - (d - PARK.top) / (PARK.r - PARK.top); y += PARK.h * f * f * (3 - 2 * f); } return y; }
  // The calm sea, growing with amp. d is the distance from the shore, a the direction.
  const swell = (d, a, t, A) => { const p = d * .075 + t * .75 + Math.sin(a * 9) * 1.4 + Math.sin(a * 23 + t * .1) * .6, s = .5 + .5 * Math.sin(p); return A * (Math.pow(s, 2.6) * 1.5 - .35) * smooth(-40, 30, d) + A * .22 * Math.sin(d * .21 + t * 1.3 + a * 60); };
  const seaTop = (x, z, t, A, level) => { const d = -inland(x, z); return d < -130 ? -99 : SEA_Y + level + swell(d, Math.atan2(z, x), t, A); };
  const api = { PARK, SEA_Y, ground, swell, seaTop, parked, BASE, HALF, CITY, coast, highway, polar, roads, villages, beaches, stations, boxes, roadAt, roadGap, roadFar, height, inland, noise, hash, smooth, clamp, mix };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BIG = api;
})(typeof window !== 'undefined' ? window : globalThis);
