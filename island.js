// The bigger island: hills, roads with bridges, the city on the river, the beach and the cars.
(() => {
  'use strict';
  const T3 = THREE, { merge, part, rng, lin } = CW, PI = Math.PI;
  const LAND = 520, EDGE = 533;
  const box = (w, h, d) => new T3.BoxGeometry(w, h, d), cyl = (a, b, h, s = 12) => new T3.CylinderGeometry(a, b, h, s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- layout: everything that trees, rocks and grass must stay away from ----------
  const { HILLS, hill } = CWAVE;
  // The city fills the ring road: two avenues over the river, cross streets, the hill park in the north.
  const TOWN = { x: 0, z: 0, r: 133, name: 'RIVERSIDE CITY' }, WEST = -66, EAST = 78, NORTH = -45, SOUTH = 62, RIVER = 10;
  const TURNS = [[486, 10]];
  const PLAZA = [6, 39], PLAY = [108, 40], FUEL = [-108, 42], SHOP = [6, 87];
  // x, z, side it faces (0 south, 1 east, 2 north, 3 west), floors, look, garage
  const HOMES = [
    [-81, -92, 1, 2, 0, 1], [-81, -70, 1, 1, 1, 0], [-81, -19, 1, 2, 2, 0], [-81, 36, 1, 1, 3, 0], [-81, 87, 1, 2, 4, -1],
    [-51, -92, 3, 1, 3, 0], [-51, -70, 3, 2, 4, 0], [-51, -19, 3, 1, 0, 0], [-51, 37, 3, 2, 1, 0], [-51, 87, 3, 1, 2, 1],
    [63, -92, 1, 1, 2, 0], [63, -70, 1, 2, 3, 0], [63, -19, 1, 2, 1, 0], [63, 37, 1, 1, 4, 0], [63, 87, 1, 2, 0, -1],
    [93, -90, 3, 2, 4, 0], [93, -70, 3, 1, 0, 0], [93, -19, 3, 1, 2, 0], [93, 36, 3, 2, 3, 0], [93, 85, 3, 2, 1, 0],
    [-104, -60, 0, 1, 2, 0], [-104, -30, 2, 2, 0, 0], [112, -60, 0, 2, 1, 0], [112, -30, 2, 1, 3, 0],
    [-25, 77, 2, 2, 3, 0], [36, 77, 2, 1, 2, 0], [-100, 77, 2, 1, 4, 0], [-27, 47, 0, 1, 1, 0]
  ];
  const ROADS = [
    { w: 8, closed: true, pts: [[150, 0], [138, 55], [100, 100], [50, 138], [0, 148], [-50, 136], [-100, 98], [-140, 50], [-152, 0], [-140, -55], [-105, -105], [-55, -138], [0, -150], [55, -138], [105, -105], [140, -55]] },
    { w: 8, pts: [[138, 55], [160, 64], [200, 66], [250, 62], [310, 45], [350, 20], [385, 10], [430, 10], [482, 10]] },
    { w: 7, pts: [[105, -105], [122, -122], [138, -138]] }, { w: 7, pts: [[-105, -105], [-120, -116], [-134, -140]] },
    { w: 7, pts: [[-100, 98], [-118, 119], [-134, 140]] }, { w: 7, pts: [[100, 100], [120, 103], [139, 124]] },
    { w: 8, town: true, x: WEST, pts: [[WEST, -132], [WEST, 0], [WEST, 129]] }, { w: 8, town: true, x: EAST, pts: [[EAST, -124], [EAST, 0], [EAST, 119]] },
    { w: 8, town: true, z: NORTH, pts: [[-143, NORTH], [-100, NORTH], [WEST, NORTH]] }, { w: 8, town: true, z: NORTH, pts: [[EAST, NORTH], [110, NORTH], [143, NORTH]] },
    { w: 8, town: true, z: SOUTH, pts: [[-132, SOUTH], [0, SOUTH], [134, SOUTH]] }
  ];
  const JOINTS = [[WEST, NORTH], [EAST, NORTH], [WEST, SOUTH], [EAST, SOUTH]];
  ROADS.forEach((r, i) => {
    const c = new T3.CatmullRomCurve3(r.pts.map(p => new T3.Vector3(p[0], 0, p[1])), !!r.closed, 'centripetal');
    r.line = c.getSpacedPoints(Math.ceil(c.getLength() / 2.5)); r.y = .03 + i * .004;
  });
  const roadGrid = new Map(), cell = 12, key = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell);
  for (const r of ROADS) for (const p of r.line) { const k = key(p.x, p.z); if (!roadGrid.has(k)) roadGrid.set(k, []); roadGrid.get(k).push([p.x, p.z, r.w / 2]); }
  // Distance from a point to the edge of the nearest road (large when none is near).
  function roadGap(x, z) {
    let best = 99; const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    for (let a = gx - 1; a <= gx + 1; a++) for (let b = gz - 1; b <= gz + 1; b++) for (const q of roadGrid.get(a + ',' + b) || []) best = Math.min(best, Math.hypot(x - q[0], z - q[1]) - q[2]);
    return best;
  }
  const inTown = (x, z, m = 0) => x * x + z * z < (TOWN.r + m) * (TOWN.r + m);
  const inBox = (x, z, b) => Math.abs(x - b[0]) < b[2] && Math.abs(z - b[1]) < b[3];
  const LOTS = [[SHOP[0], 73.5, 10, 7.6], [FUEL[0] + 1, FUEL[1] + 6, 9, 14.5], [6, -.2, 66, 2.3], [6, 20.4, 66, 2.3]];
  // Hard ground in the city: streets with pavements, the square, car parks and the river walk.
  const paved = (x, z) => roadGap(x, z) < 1 || inTown(x, z) && (roadGap(x, z) < 2.4 || Math.hypot(x - PLAZA[0], z - PLAZA[1]) < 13.3 || Math.hypot(x - PLAY[0], z - PLAY[1]) < 9.3 || LOTS.some(b => inBox(x, z, b))) || TURNS.some(q => Math.hypot(x - q[0], z - q[1]) < 8.8);
  // Garden trees, in the gaps that homes, streets, the river and the squares leave.
  const TOWN_TREES = (() => {
    const list = [], R = rng(77), homes = [...HOMES, [SHOP[0], SHOP[1], 2]];
    for (let x = -124; x <= 124; x += 11) for (let z = -124; z <= 124; z += 11) {
      const px = x + (R() - .5) * 6, pz = z + (R() - .5) * 6;
      if (!inTown(px, pz, -6) || roadGap(px, pz) < 3.4 || paved(px, pz) || Math.abs(pz - RIVER) < 13 || HILLS.some(q => Math.hypot(px - q.x, pz - q.z) < q.r + 2) || Math.hypot(px - PLAZA[0], pz - PLAZA[1]) < 17 || Math.hypot(px - PLAY[0], pz - PLAY[1]) < 12) continue;
      if (homes.some(([hx, hz, r]) => { const f = [[0, 1], [1, 0], [0, -1], [-1, 0]][r], ahead = (px - hx) * f[0] + (pz - hz) * f[1], side = Math.abs((px - hx) * f[1]) + Math.abs((pz - hz) * f[0]); return side < 11 && ahead > -8 && ahead < 12; })) continue;
      list.push([px, pz]);
    }
    for (const x of [-46, -32, -18, 28, 42, 56]) list.push([x, -4.6]);
    for (const x of [-32, -18, 30, 44]) list.push([x, 25.4]);
    return list;
  })();
  // True where nature may not grow. m is the size of the thing being placed.
  const taken = (x, z, m = 2) => x > 474 && Math.abs(z - 10) < 12 || inTown(x, z, m) || roadGap(x, z) < m || HILLS.some(q => Math.hypot(x - q.x, z - q.z) < q.r + m * .5);

  // ---------- textures and materials ----------
  function tex(w, h, draw, srgb = false) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h, rng(w * 31 + h));
    const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = 8; if (srgb) t.encoding = T3.sRGBEncoding; return t;
  }
  const noise = (x, w, h, R, n, lo, hi, a, s = 2) => { for (let i = 0; i < n; i++) { const v = lo + R() * (hi - lo) | 0; x.fillStyle = `rgba(${v},${v},${v},${a})`; x.fillRect(R() * w, R() * h, 1 + R() * s, 1 + R() * s); } };
  const roadTex = lines => tex(256, 256, (x, w, h, R) => {
    x.fillStyle = '#4c4e52'; x.fillRect(0, 0, w, h); noise(x, w, h, R, 5200, 40, 135, .3, 1.6);
    for (const u of [.27, .73]) { const g = x.createLinearGradient(w * (u - .1), 0, w * (u + .1), 0); g.addColorStop(0, 'rgba(20,20,22,0)'); g.addColorStop(.5, 'rgba(20,20,22,.22)'); g.addColorStop(1, 'rgba(20,20,22,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
    x.strokeStyle = 'rgba(22,22,24,.5)'; x.lineWidth = 1; for (let i = 0; i < 3; i++) { let px = R() * w, py = 0; x.beginPath(); x.moveTo(px, py); while (py < h * R()) { px += (R() - .5) * 16; py += 9; x.lineTo(px, py); } x.stroke(); }
    if (lines) { x.fillStyle = '#e4e3dc'; x.fillRect(w * .045, 0, 5, h); x.fillRect(w * .955 - 5, 0, 5, h); x.fillStyle = '#efc552'; x.fillRect(w / 2 - 3, h * .1, 6, h * .5); }
  }, true);
  const siding = tex(128, 128, (x, w, h, R) => {
    x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, w, h); noise(x, w, h, R, 700, 205, 255, .5, 3);
    for (let y = 0; y < h; y += 32) { const g = x.createLinearGradient(0, y, 0, y + 32); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(.12, 'rgba(0,0,0,.05)'); g.addColorStop(1, 'rgba(255,255,255,.1)'); x.fillStyle = g; x.fillRect(0, y, w, 32); }
  });
  const brick = tex(128, 128, (x, w, h, R) => {
    x.fillStyle = '#cfcac2'; x.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) for (let i = -1; i < 4; i++) { const v = 150 + R() * 85 | 0; x.fillStyle = `rgb(${v},${v - 8},${v - 12})`; x.fillRect(i * 32 + (r % 2) * 16 + 1.5, r * 16 + 1.5, 29, 13); }
    noise(x, w, h, R, 900, 90, 200, .18, 2);
  });
  const tiles = tex(128, 128, (x, w, h, R) => {
    x.fillStyle = '#777'; x.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) {
      const v = 178 + R() * 70 | 0, px = i * 16, py = r * 32, g = x.createLinearGradient(px, 0, px + 16, 0);
      g.addColorStop(0, `rgb(${v * .55 | 0},${v * .55 | 0},${v * .55 | 0})`); g.addColorStop(.45, `rgb(${v},${v},${v})`); g.addColorStop(1, `rgb(${v * .62 | 0},${v * .62 | 0},${v * .62 | 0})`);
      x.fillStyle = g; x.beginPath(); x.moveTo(px, py - 6); x.lineTo(px, py + 23); x.quadraticCurveTo(px + 8, py + 34, px + 16, py + 23); x.lineTo(px + 16, py - 6); x.fill();
      x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(px, py + 27, 16, 5);
    }
  });
  const paving = tex(128, 128, (x, w, h, R) => { x.fillStyle = '#8f8d88'; x.fillRect(0, 0, w, h); for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const v = 176 + R() * 40 | 0; x.fillStyle = `rgb(${v},${v - 3},${v - 9})`; x.fillRect(a * 32 + 1, b * 32 + 1, 30, 30); } noise(x, w, h, R, 1200, 100, 230, .2); }, true);
  // Glass, paint and chrome: physically based when the preset allows, classic highlights otherwise.
  const shiny = (params, specular, shininess, surface) => GFX.PBR ? GFX.mat(params, surface) : new T3.MeshPhongMaterial(Object.assign({ specular, shininess }, params));
  const vc = (map, extra, surface) => GFX.mat(Object.assign({ vertexColors: true, map: map || null }, extra), surface);
  const M = {
    trim: vc(), siding: vc(siding, null, { roughness: .78, relief: 2 }), brick: vc(brick, null, { roughness: .9, relief: 3 }), tiles: vc(tiles, null, { roughness: .55, relief: 2.6 }), inside: vc(null, { side: T3.DoubleSide }, { env: .15 }),
    glass: shiny({ color: 0x86b4c8, transparent: true, opacity: .42, depthWrite: false, side: T3.DoubleSide }, 0xffffff, 130, { roughness: .05, metalness: .5, env: 1 }),
    carGlass: shiny({ color: 0x141e27 }, 0xb9d9ee, 150, { roughness: .06, metalness: .6, env: 1 }),
    carClear: shiny({ color: 0x5d7684, transparent: true, opacity: .34, depthWrite: false }, 0xb9d9ee, 150, { roughness: .05, metalness: .5, env: 1 }),
    lamp: new T3.MeshBasicMaterial({ color: 0xfff0c4 }), chrome: shiny({ vertexColors: true }, 0x777777, 70, { roughness: .24, metalness: .8, env: .9 }),
    ground: (map, o = -2) => GFX.mat({ map, polygonOffset: true, polygonOffsetFactor: o, polygonOffsetUnits: o * 2 }, { roughness: .85 })
  };
  const uvScale = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g; };

  let G = null; // game hooks: scene, O (colliders), T (things bullets hit), houses, bed(x, z)
  const root = new T3.Group(); root.name = 'BiggerIsland';
  const near = []; // { m, x, z, far: 'detail' | 'inside' | 'car' } shown only close to the player
  const mesh = (geo, mat, parent = root, ref = null) => { const m = new T3.Mesh(geo, mat); m.userData.noPlatform = true; m.receiveShadow = true; parent.add(m); if (ref) { m.userData.ref = ref; ref.m = m; G.T.push(m); } return m; };
  const solid = o => { G.O.push(o); return o; };
  const wallBox = (x, z, hx, hz, y0, y1, extra) => solid(Object.assign({ type: 'townWall', x, z, hx, hz, y0, y1 }, extra));

  // ---------- roads, shoulders and bridges ----------
  function ribbon(line, w, y, closed, vScale) {
    const v = [], u = [], ix = []; let len = 0;
    const n = line.length;
    for (let i = 0; i < n; i++) {
      const a = line[closed ? (i - 1 + n - 1) % (n - 1) : Math.max(0, i - 1)], b = line[closed ? (i + 1) % (n - 1) : Math.min(n - 1, i + 1)], p = line[i], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
      if (i) len += Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z);
      for (const s of [-1, 1]) { v.push(p.x + nx * w / 2 * s, y, p.z + nz * w / 2 * s); u.push(s < 0 ? 0 : 1, len * vScale); }
      if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  function buildRoads() {
    const asphalt = M.ground(roadTex(true), -4), plain = M.ground(roadTex(false), -6), gravel = new T3.MeshLambertMaterial({ color: lin(0x9a8a6c), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const parts = [];
    for (const r of ROADS) {
      if (!r.town) mesh(ribbon(r.line, r.w + 2.6, .008, r.closed, .1), gravel);
      mesh(ribbon(r.line, r.w, r.y, r.closed, 1 / 8), asphalt);
      // A bridge wherever there is water below the road: a thick deck, a kerb, rails and piers.
      r.line.forEach((p, i) => {
        const q = r.line[Math.min(i + 1, r.line.length - 1)], o = r.line[Math.max(0, i - 1)], dx = q.x - o.x, dz = q.z - o.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, a = Math.atan2(dx, dz);
        let wet = false; for (const s of [-1, -.5, 0, .5, 1]) for (const f of [-2.5, 0, 2.5]) if (G.bed(p.x + nx * s * (r.w / 2 + 1) + dx / L * f, p.z + nz * s * (r.w / 2 + 1) + dz / L * f) < -.2) wet = true;
        if (!wet) return;
        parts.push(part(box(r.w + 1.5, .5, 2.75), 0x8d8f8e, [p.x, -.24, p.z], [0, a, 0]));
        for (const s of [-1, 1]) {
          const ex = p.x + nx * s * (r.w / 2 + .55), ez = p.z + nz * s * (r.w / 2 + .55);
          parts.push(part(box(.42, .22, 2.75), 0xc9cac6, [ex, .1, ez], [0, a, 0]), part(box(.12, 1, .12), 0x5c666d, [ex, .62, ez], [0, a, 0]));
          for (const y of [.55, .82, 1.09]) parts.push(part(box(.08, .07, 2.75), y > 1 ? 0xe9ecec : 0x77828a, [ex, y, ez], [0, a, 0]));
          solid({ type: 'bridgeRail', x: ex, z: ez, r: .16, y1: 1.1 });
          if (i % 3 === 0) parts.push(part(cyl(.42, .5, 3, 10), 0x7d807f, [p.x + nx * s * r.w * .32, -1.8, p.z + nz * s * r.w * .32]));
        }
        // Small squares follow the curve, so the deck carries you at any angle.
        for (let s = -(r.w / 2 + .6); s <= r.w / 2 + .6; s += 1.5) for (const f of [-.7, .7]) solid({ type: 'bridgeDeck', x: p.x + nx * s + dx / L * f, z: p.z + nz * s + dz / L * f, hx: 1.05, hz: 1.05, y0: -.5, y1: .04, nc: true });
      });
    }
    if (parts.length) mesh(merge(parts), M.trim);
    // Plain asphalt where roads meet, so lane lines do not run across each other.
    for (const [x, z, s] of [[138, 55, 6.2], [105, -105, 5.6], [-105, -105, 5.6], [-100, 98, 5.6], [100, 100, 5.6]]) { const g = new T3.CircleGeometry(s, 24); g.rotateX(-PI / 2); mesh(g, plain).position.set(x, .062, z); }
    for (const [x, z] of JOINTS) { const g = uvScale(new T3.PlaneGeometry(8.1, 8.1), 1, 1); g.rotateX(-PI / 2); mesh(g, plain).position.set(x, .076, z); }
    // Every street meets the ring road on a patch of plain asphalt.
    for (const r of ROADS) if (r.town) for (const p of [r.line[0], r.line[r.line.length - 1]]) if (!JOINTS.some(q => Math.hypot(p.x - q[0], p.z - q[1]) < 5)) { const g = new T3.CircleGeometry(5, 24); g.rotateX(-PI / 2); mesh(g, plain).position.set(p.x, .076, p.z); }
    // The beach road ends in a turning circle with a kerb.
    for (const [x, z] of TURNS) { const g = new T3.CircleGeometry(6.6, 36), k = new T3.RingGeometry(6.5, 6.85, 40), e = new T3.RingGeometry(6.85, 8.6, 40); for (const q of [g, k, e]) q.rotateX(-PI / 2); uvScale(g, 2, 2); uvScale(e, 8, 8); mesh(g, plain).position.set(x, .058, z); mesh(k, new T3.MeshLambertMaterial({ color: lin(0xc6c4bd), polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 })).position.set(x, .07, z); mesh(e, M.ground(paving, -3)).position.set(x, .04, z); }
    // Zebra crossings around the city junctions.
    const zebra = [], open = (x, z) => roadGap(x, z) < -.4;
    for (const [jx, jz] of JOINTS) for (let i = 0; i < 7; i++) for (const s of [-1, 1]) {
      if (open(jx, jz + s * 9)) zebra.push(part(box(.6, .012, 2.4), 0xeceae2, [jx - 3.3 + i * 1.1, .08, jz + s * 5.8]));
      if (open(jx + s * 9, jz)) zebra.push(part(box(2.4, .012, .6), 0xeceae2, [jx + s * 5.8, .08, jz - 3.3 + i * 1.1]));
    }
    mesh(merge(zebra), M.trim);
    // Signs and street lamps along the way.
    const signs = [], posts = [], heads = [], stops = [];
    const lamp = (x, z, tx, tz) => { const a = Math.atan2(tx - x, tz - z), dx = Math.sin(a), dz = Math.cos(a);
      posts.push(part(cyl(.07, .11, 5.4, 8), 0x3c474f, [x, 2.7, z]), part(cyl(.2, .24, .35, 10), 0x3c474f, [x, .17, z]), part(box(.09, .09, 1.7), 0x3c474f, [x + dx * .8, 5.36, z + dz * .8], [0, a, 0]), part(box(.34, .13, .7), 0x3c474f, [x + dx * 1.55, 5.32, z + dz * 1.55], [0, a, 0]));
      const h = box(.26, .04, .58); h.rotateY(a); h.translate(x + dx * 1.55, 5.24, z + dz * 1.55); heads.push(part(h, 0xffffff)); solid({ type: 'pole', x, z, r: .14, y1: 5.4 }); };
    for (const r of ROADS) if (r.town) for (let i = 5, n = 0; i < r.line.length - 4; i += 7, n++) {
      const p = r.line[i], s = n % 2 ? 1 : -1, x = r.x === undefined ? p.x : r.x + s * 4.75, z = r.x === undefined ? r.z + s * 4.75 : p.z;
      if (JOINTS.some(q => Math.hypot(p.x - q[0], p.z - q[1]) < 9) || Math.abs(z - RIVER) < 10 || roadGap(x, z) < .4) continue; lamp(x, z, p.x, p.z);
    }
    for (const x of [-40, -20, 20, 40, 58]) { lamp(x, -2.2, x, 4); lamp(x - 6, 22.4, x - 6, 16); }
    for (const r of ROADS.slice(0, 2)) for (let i = 14; i < r.line.length - 34; i += 30) { const p = r.line[i], q = r.line[i + 1], L = Math.hypot(q.x - p.x, q.z - p.z) || 1, s = i % 60 < 30 ? 1 : -1, x = p.x - (q.z - p.z) / L * 5 * s, z = p.z + (q.x - p.x) / L * 5 * s; if (G.bed(x, z) > -.1 && roadGap(x, z) > .3) lamp(x, z, p.x, p.z); }
    const sign = (x, z, a, kind) => { const f = (g, c, y, o) => signs.push(part(g, c, [x + Math.sin(a) * o, y, z + Math.cos(a) * o], [kind === 1 ? PI / 2 : 0, a, 0]));
      signs.push(part(cyl(.05, .05, 2.6, 8), 0x9aa3a8, [x, 1.3, z]));
      if (kind === 0) { const o = cyl(.46, .46, .05, 8); o.rotateY(PI / 8); o.rotateX(PI / 2); f(o, 0xf4f4f4, 2.4, .04); const q = cyl(.4, .4, .05, 8); q.rotateY(PI / 8); q.rotateX(PI / 2); f(q, 0xc62f33, 2.4, .06); stops.push([x + Math.sin(a) * .1, 2.4, z + Math.cos(a) * .1, a]); }
      else if (kind === 2) { f(box(2.5, .8, .06), 0xf4f4f4, 2.6, .04); f(box(2.38, .68, .06), 0x1f6f4a, 2.6, .06); }
      solid({ type: 'pole', x, z, r: .12, y1: 2.6 }); };
    for (const [x, z] of JOINTS) { if (open(x - 9, z)) sign(x - 5.6, z + 5.6, -PI / 2, 0); if (open(x + 9, z)) sign(x + 5.6, z - 5.6, PI / 2, 0); }
    mesh(merge(signs), M.trim); mesh(merge(posts), M.trim); mesh(merge(heads), M.lamp);
    { const t = tex(128, 64, (x, w, h) => { x.fillStyle = '#c62f33'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '800 46px Rubik, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('STOP', w / 2, h / 2 + 3, w - 8); }, true), m = new T3.MeshLambertMaterial({ map: t }); for (const [x, y, z, a] of stops) { const q = mesh(new T3.PlaneGeometry(.66, .3), m); q.position.set(x, y, z); q.rotation.y = a; } }
    board(TOWN.name, 158, 57.5, PI / 2, 0x1f6f4a, 2.3); board('THE BEACH', 468, 16.6, -PI / 2, 0x1f6f4a, 2.3); board('HILL PARK', -30, -12, 0, 0x2f6b4f, 2.1);
  }
  // A readable sign board on two posts.
  function board(text, x, z, a, color, y = 2.4, w = 3.6, h = .9, parent = root, posts = true) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const q = c.getContext('2d');
    q.fillStyle = '#' + color.toString(16).padStart(6, '0'); q.fillRect(0, 0, 512, 128); q.strokeStyle = '#fff'; q.lineWidth = 6; q.strokeRect(8, 8, 496, 112);
    q.fillStyle = '#fff'; q.font = '800 58px Rubik, Arial, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(text, 256, 68, 470);
    const t = new T3.CanvasTexture(c); t.encoding = T3.sRGBEncoding; t.anisotropy = 4;
    const g = new T3.Group(); g.position.set(x, 0, z); g.rotation.y = a; parent.add(g);
    mesh(box(w, h, .1), new T3.MeshLambertMaterial({ color: lin(0xe9e9e6) }), g).position.y = y; const f = mesh(new T3.PlaneGeometry(w - .08, h - .08), new T3.MeshLambertMaterial({ map: t }), g); f.position.set(0, y, .056);
    if (posts) for (const s of [-1, 1]) { mesh(cyl(.06, .06, y + h / 2, 8), M.lampPost || (M.lampPost = new T3.MeshLambertMaterial({ color: lin(0x6c767c) })), g).position.set(s * w * .4, (y + h / 2) / 2, -.09); solid({ type: 'pole', x: x + Math.cos(a) * s * w * .4, z: z - Math.sin(a) * s * w * .4, r: .12, y1: y }); }
    return g;
  }

  // ---------- houses ----------
  const FLOOR = .25, STOREY = 3.05, T = .22, DOOR_W = 1.7, DOOR_H = 2.4;
  const LOOKS = [
    { wall: 0xe9e2d0, map: 'siding', trim: 0xffffff, roof: 0xa9513a, door: 0x2f5d73, shut: 0x3d6b80 },
    { wall: 0x9fb8c4, map: 'siding', trim: 0xfafafa, roof: 0x5a646e, door: 0xa8392f, shut: 0x2f4756 },
    { wall: 0xb4654c, map: 'brick', trim: 0xf3ecdf, roof: 0x4c4a4c, door: 0x2c4a3a, shut: 0x2f3b3a },
    { wall: 0xe6cf93, map: 'siding', trim: 0xffffff, roof: 0x8a5038, door: 0x6b4a2f, shut: 0x5f7a4a },
    { wall: 0xc2cdb2, map: 'siding', trim: 0xfdfcf6, roof: 0x6b5a4c, door: 0x7a3d2c, shut: 0x5c6f56 }
  ];
  // One wall panel with real holes for windows and doors.
  function panel(L, H, holes, depth, y0 = 0) {
    const s = new T3.Shape(); s.moveTo(-L / 2, y0); s.lineTo(L / 2, y0); s.lineTo(L / 2, H); s.lineTo(-L / 2, H); s.lineTo(-L / 2, y0);
    for (const h of holes) { const p = new T3.Path(), a = h.x - h.w / 2, b = h.x + h.w / 2, c = h.y, d = h.y + h.h; p.moveTo(a, c); p.lineTo(a, d); p.lineTo(b, d); p.lineTo(b, c); p.lineTo(a, c); s.holes.push(p); }
    return new T3.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  }
  function house(o) {
    const { x, z, rot = 0, w = 10.5, d = 8.6, floors = 1, look = 0, shop = false, garage = 0, yard = 7 } = o, S = LOOKS[look], a = rot * PI / 2, ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a));
    const g = new T3.Group(); g.position.set(x, 0, z); g.rotation.y = a; root.add(g);
    const at = (lx, lz) => [x + lx * ca + lz * sa, z - lx * sa + lz * ca], dir = (lx, lz) => [lx * ca + lz * sa, -lx * sa + lz * ca];
    const block = (lx, lz, hx, hz, y0, y1, extra) => { const [px, pz] = at(lx, lz); return wallBox(px, pz, ca ? hx : hz, ca ? hz : hx, y0, y1, extra); };
    const H = FLOOR + STOREY * floors, W2 = w / 2, D2 = d / 2, R = rng(Math.round(x * 13 + z * 7) + 1);
    const walls = [], trim = [], glass = [], inner = [], roof = [], room = [];
    const doorX = shop ? 0 : -w * .14;
    // openings on the four sides: 0 front, 1 back, 2 left, 3 right
    const sides = [[], [], [], []], ww = shop ? 2.6 : 1.25, wh = shop ? 1.9 : 1.35, sill = shop ? .7 : FLOOR + .95;
    sides[0].push({ x: doorX, y: FLOOR, w: DOOR_W, h: DOOR_H, door: true });
    for (const fx of shop ? [-w * .33, w * .33] : [w * .25, -w * .39 + .35]) sides[0].push({ x: fx, y: sill, w: fx < 0 && !shop ? .8 : ww, h: wh });
    for (const fx of [-w * .27, w * .24]) sides[1].push({ x: fx, y: FLOOR + (fx > 0 && floors > 1 ? 1.5 : .95), w: fx > 0 && floors > 1 ? .8 : 1.25, h: fx > 0 && floors > 1 ? .8 : 1.35 });
    if (garage !== -1) sides[2].push({ x: 0, y: FLOOR + .95, w: 1.25, h: 1.35 }); if (garage !== 1) sides[3].push({ x: 0, y: FLOOR + .95, w: 1.25, h: 1.35 });
    if (floors > 1) { const y = FLOOR + STOREY + .85; for (const fx of [-w * .3, 0, w * .3]) sides[0].push({ x: fx, y, w: 1.15, h: 1.35 }); for (const fx of [-w * .28, w * .28]) sides[1].push({ x: fx, y, w: 1.15, h: 1.35 }); sides[2].push({ x: 0, y, w: 1.15, h: 1.35 }); sides[3].push({ x: 0, y, w: 1.15, h: 1.35 }); }
    const place = [{ L: w, p: [0, 0, D2 - T], r: 0 }, { L: w, p: [0, 0, -D2 + T], r: PI }, { L: d, p: [-W2 + T, 0, 0], r: -PI / 2 }, { L: d, p: [W2 - T, 0, 0], r: PI / 2 }];
    const rise = shop ? 0 : (D2 + .55) * .62, roofY = H - .02;
    sides.forEach((holes, k) => {
      const q = place[k], rotated = [0, q.r, 0];
      const out = panel(q.L, H, holes, T); uvScale(out, S.map === 'brick' ? .5 : .5, S.map === 'brick' ? .5 : .85); walls.push(part(out, S.wall, q.p, rotated));
      // plaster on the inside face
      inner.push(part(panel(q.L - T * 2, H - .02, holes, .015, FLOOR), k % 2 ? 0xe9e3d6 : 0xefe9dc, [q.p[0] - Math.sin(q.r) * .02, 0, q.p[2] - Math.cos(q.r) * .02], rotated));
      const on = (u, y, f) => [q.p[0] + Math.cos(q.r) * u + Math.sin(q.r) * (T + f), y, q.p[2] - Math.sin(q.r) * u + Math.cos(q.r) * (T + f)];
      const bit = (bw, bh, bd, c, u, y, f, tilt = 0) => trim.push(part(box(bw, bh, bd), c, on(u, y, f), [0, q.r, tilt]));
      for (const h of holes) {
        const cy = h.y + h.h / 2;
        for (const s of [-1, 1]) bit(.13, h.h + .26, .12, S.trim, h.x + s * (h.w / 2 + .055), cy, .03);
        bit(h.w + .38, .16, .15, S.trim, h.x, h.y + h.h + .08, .04);
        if (h.door) continue;
        bit(h.w + .4, .09, .24, S.trim, h.x, h.y - .05, .08); bit(.055, h.h, .06, S.trim, h.x, cy, -.09); bit(h.w, .055, .06, S.trim, h.x, cy, -.09);
        const pane = new T3.PlaneGeometry(h.w, h.h); glass.push(part(pane, 0xffffff, on(h.x, cy, -.11), rotated));
        if (!shop && h.w > 1 && k < 2) for (const s of [-1, 1]) { const u = h.x + s * (h.w / 2 + .34); bit(.42, h.h + .06, .06, S.shut, u, cy, .04); for (let i = 0; i < 6; i++) bit(.34, .05, .04, 0xffffff & (S.shut + 0x101010), u, h.y + .14 + i * (h.h - .2) / 5, .08); }
        if (!shop && k === 0 && h.y < 2 && h.w > 1) { bit(h.w + .1, .24, .3, 0x7a5236, h.x, h.y - .24, .2); for (let i = 0; i < 9; i++) trim.push(part(new T3.IcosahedronGeometry(.12, 0), [0xd9486a, 0xf0c23f, 0x4f9440, 0x5fa64a][i % 4], on(h.x - h.w / 2 + .08 + i * h.w / 8.6, h.y - .06 + (i % 2) * .05, .2), [R(), R(), R()])); }
      }
      // corner boards, foundation and the band between the storeys
      for (const s of [-1, 1]) bit(.16, H, .05, S.trim, s * (q.L / 2 - .08), H / 2, .025);
      for (const f of holes.filter(h => h.door).length ? [[-q.L / 2, holes[0].x - DOOR_W / 2], [holes[0].x + DOOR_W / 2, q.L / 2]] : [[-q.L / 2, q.L / 2]]) bit(f[1] - f[0], FLOOR + .08, .07, 0x8f8b84, (f[0] + f[1]) / 2, (FLOOR + .08) / 2, .035);
      if (floors > 1) bit(q.L, .18, .05, S.trim, 0, FLOOR + STOREY, .025);
      // solid colliders (windows cannot be walked through, only shot through)
      const flip = k === 0 ? 1 : -1;
      if (k < 2) { const lz = (D2 - T / 2) * (k ? -1 : 1);
        if (k) block(0, lz, W2, T / 2, 0, H); else { const l = doorX - DOOR_W / 2, r = doorX + DOOR_W / 2; block((-W2 + l) / 2, lz, (l + W2) / 2, T / 2, 0, H); block((W2 + r) / 2, lz, (W2 - r) / 2, T / 2, 0, H); block(doorX, lz, DOOR_W / 2, T / 2, FLOOR + DOOR_H, H); }
      } else block((W2 - T / 2) * (k === 2 ? -1 : 1), 0, T / 2, D2, 0, H);
    });
    // roof
    if (shop) {
      roof.push(part(uvScale(box(w, .16, d), 1, 1), 0x6f7376, [0, H + .06, 0]));
      for (const q of place) trim.push(part(box(q.L + .16, .75, .2), S.trim, [q.p[0] + Math.sin(q.r) * (T - .06), H + .3, q.p[2] + Math.cos(q.r) * (T - .06)], [0, q.r, 0]));
      block(0, 0, W2, D2, H - .1, H + .14);
      for (let i = 0; i < 12; i++) trim.push(part(box(w / 12, .06, 1.5), i % 2 ? 0xf5f1e6 : 0xc7463c, [-W2 + w / 24 + i * w / 12, 2.95, D2 + .7], [.32, 0, 0]));
      const sg = board(o.sign || 'ISLAND MARKET', 0, 0, 0, 0x234a63, 0, 5.6, .95, g, false); sg.position.set(0, H - .1 + .4, D2 + .12);
    } else {
      const run = D2 + .55, slope = Math.hypot(run, rise), tilt = Math.atan2(rise, run), over = w + 1.1;
      for (const s of [-1, 1]) {
        roof.push(part(uvScale(box(over, .15, slope + .06), over / 2.1, slope / 2.1), S.roof, [0, roofY + rise / 2 - .34 + .09, s * run / 2], [s * tilt, 0, 0]));
        trim.push(part(box(over, .2, .07), S.trim, [0, roofY - .36, s * run]), part(cyl(.08, .08, over, 8), 0xdfe2e2, [0, roofY - .3, s * (run + .09)], [0, 0, PI / 2]));
        for (const e of [-1, 1]) trim.push(part(box(.09, .24, slope + .04), S.trim, [e * over / 2, roofY + rise / 2 - .33, s * run / 2], [s * tilt, 0, 0]));
        // gable triangles
        const t = new T3.Shape(); t.moveTo(-D2, 0); t.lineTo(D2, 0); t.lineTo(0, rise * D2 / run); t.lineTo(-D2, 0);
        const tri = new T3.ExtrudeGeometry(t, { depth: T, bevelEnabled: false }); uvScale(tri, .5, S.map === 'brick' ? .5 : .85); walls.push(part(tri, S.wall, [s * (W2 - T), H - .06, 0], [0, s * PI / 2, 0]));
        trim.push(part(cyl(.32, .32, .08, 16), S.trim, [s * (W2 + .02), H + rise * .42, 0], [0, 0, PI / 2]), part(cyl(.23, .23, .1, 16), 0x44525c, [s * (W2 + .03), H + rise * .42, 0], [0, 0, PI / 2]));
        const [px, pz] = at(0, s * run / 2), [sx, sz] = dir(0, -s);
        solid({ type: 'townRoof', x: px, z: pz, hx: ca ? over / 2 : run / 2, hz: ca ? run / 2 : over / 2, y0: roofY - .18, y1: roofY + rise - .1, ramp: [sx, sz], half: run / 2, nc: true });
      }
      trim.push(part(cyl(.13, .13, over, 8), S.roof, [0, roofY + rise - .22, 0], [0, 0, PI / 2]));
      const cx = w * .27, cz = -D2 * .42, top = H + rise + .55; walls.push(part(uvScale(box(.95, top - H, .8), .5, 1), 0xa8584a, [cx, (top + H) / 2, cz])); trim.push(part(box(1.12, .14, .97), 0xb9b4aa, [cx, top, cz]));
      for (const s of [-.2, .2]) trim.push(part(cyl(.13, .15, .35, 8), 0xa35a3c, [cx + s, top + .22, cz]));
      // porch: deck, step, posts, a small roof and a lamp
      const pw = 3.7; trim.push(part(box(pw, FLOOR - .02, 1.9), 0x9b7a57, [doorX, (FLOOR - .02) / 2, D2 + .95]), part(box(2, .13, .55), 0xa9a69e, [doorX, .065, D2 + 2.15]));
      for (let i = 0; i < 9; i++) trim.push(part(box(pw, .015, .02), 0x6e543a, [doorX, FLOOR - .008, D2 + .15 + i * .2]));
      for (const s of [-1, 1]) { trim.push(part(box(.17, 2.6, .17), S.trim, [doorX + s * (pw / 2 - .14), FLOOR + 1.3, D2 + 1.76]), part(box(.06, .07, 1.6), S.trim, [doorX + s * (pw / 2 - .14), FLOOR + .92, D2 + .9])); for (let i = 0; i < 6; i++) trim.push(part(box(.045, .85, .045), S.trim, [doorX + s * (pw / 2 - .14), FLOOR + .46, D2 + .2 + i * .27])); const [px, pz] = at(doorX + s * (pw / 2 - .14), D2 + .95); wallBox(px, pz, ca ? .08 : .95, ca ? .95 : .08, 0, FLOOR + .95); }
      roof.push(part(uvScale(box(pw + .5, .12, 2.4), 2, 1), S.roof, [doorX, FLOOR + 2.86, D2 + 1.05], [.2, 0, 0])); trim.push(part(box(pw + .5, .17, .09), S.trim, [doorX, FLOOR + 2.58, D2 + 2.2]));
      block(doorX, D2 + .95, pw / 2, .95, 0, FLOOR, { nc: true });
    }
    block(0, 0, W2 - T, D2 - T, H - .08, H - .04, { nc: true, ng: true, lid: true });
    // ground floor, stairs and the upper floor with a stairwell
    block(0, 0, W2, D2, 0, FLOOR, { nc: true }); const plank = 0xb08357;
    for (let i = 0; i < Math.floor(d / .5); i++) inner.push(part(box(w - T * 2, .05, .485), i % 3 ? plank : 0xa67a50, [0, FLOOR - .02, -D2 + T + .25 + i * .5]));
    inner.push(part(box(w - T * 2, .04, d - T * 2), 0xf1ece2, [0, H - .04, 0]), part(box(w - T * 2, .03, d - T * 2), 0x5a4028, [0, FLOOR - .055, 0]));
    if (floors > 1) {
      const run = 2.2, sw = .7, scx = W2 - T - .75 - run, scz = -D2 + T + sw + .02, F2 = FLOOR + STOREY, hz0 = scz + sw + .05;
      const slab = (x0, x1, z0, z1) => { block((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, F2 - .2, F2, { nc: true, lid: true }); inner.push(part(box(x1 - x0, .2, z1 - z0), 0xa98058, [(x0 + x1) / 2, F2 - .1, (z0 + z1) / 2])); };
      slab(-W2 + T, W2 - T, hz0, D2 - T); slab(-W2 + T, scx - run, -D2 + T, hz0); slab(scx + run, W2 - T, -D2 + T, hz0);
      for (let i = 0; i < 13; i++) { const h = (i + 1) * STOREY / 13; inner.push(part(box(run * 2 / 13 + .02, .07, sw * 2), 0x8e6440, [scx + run - (i + .5) * run * 2 / 13, FLOOR + h - .035, scz]), part(box(.03, STOREY / 13, sw * 2), 0xe8e1d2, [scx + run - i * run * 2 / 13, FLOOR + h - STOREY / 26, scz])); }
      const [px, pz] = at(scx, scz), [sx, sz] = dir(-1, 0); solid({ type: 'townStairs', x: px, z: pz, hx: ca ? run : sw, hz: ca ? sw : run, y0: FLOOR, y1: F2, ramp: [sx, sz], half: run, nc: true });
      for (let i = 0; i < 12; i++) inner.push(part(box(.045, .9, .045), S.trim, [scx - run + .1 + i * .39, F2 + .45, hz0])); inner.push(part(box(run * 2, .07, .08), 0x8e6440, [scx, F2 + .92, hz0]));
      // bedroom
      furniture('bed', -W2 + 1.6, D2 - 1.6, F2); furniture('wardrobe', W2 - .6, D2 - 1.6, F2); room.push(part(cyl(1.25, 1.25, .02, 24), 0x6e8fa3, [0, F2 + .012, 1]));
      furniture('desk', -W2 + .75, -D2 + 2.6, F2); furniture('lamp', -W2 + 2.9, D2 - .7, F2); furniture('bookcase', -.4, D2 - .52, F2); furniture('pictures', 0, 0, F2);
    }
    function furniture(kind, lx, lz, y) {
      const p = (geo, c, px, py, pz, r = [0, 0, 0]) => room.push(part(geo, c, [lx + px, y + py, lz + pz], r));
      if (kind === 'sofa') { p(box(2.1, .42, .9), 0x55707f, 0, .3, 0); p(box(2.1, .6, .22), 0x4b6473, 0, .68, -.36); for (const s of [-1, 1]) { p(box(.22, .62, .9), 0x4b6473, s * 1.03, .4, 0); p(box(.85, .16, .62), 0x64818f, s * .45, .56, .08); } block(lx, lz, 1.1, .45, y, y + .6); }
      if (kind === 'table') { p(box(1.5, .07, .95), 0x9a6c42, 0, .76, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) p(box(.07, .74, .07), 0x7e5532, a * .66, .37, b * .4); for (const s of [-1, 1]) { p(box(.42, .06, .42), 0xb58a5e, 0, .47, s * .8); p(box(.42, .55, .05), 0xb58a5e, 0, .76, s * 1.0); for (const a of [-1, 1]) for (const b of [-1, 1]) p(box(.04, .46, .04), 0x7e5532, a * .17, .23, s * .8 + b * .17); } p(cyl(.13, .09, .1, 12), 0xf0efe9, .2, .85, 0); block(lx, lz, .75, .48, y, y + .8); }
      if (kind === 'kitchen') { p(box(2.8, .86, .62), 0xf2efe6, 0, .45, 0); p(box(2.86, .06, .68), 0x565b5e, 0, .91, .02); for (let i = 0; i < 4; i++) { p(box(.62, .62, .03), 0xdcd6c6, -1.03 + i * .69, .5, .32); p(box(.2, .03, .04), 0x8d9396, -1.03 + i * .69, .75, .35); } p(box(.62, .02, .44), 0x23282b, .7, .95, 0); p(box(.7, 1.85, .66), 0xe2e6e7, -1.85, .93, .02); p(box(.03, .8, .05), 0x8d9396, -1.58, 1.15, .37); p(box(2.6, .62, .34), 0xf2efe6, .1, 1.95, -.14); block(lx - .2, lz, 1.95, .34, y, y + .95); }
      if (kind === 'bed') { p(box(1.7, .32, 2.2), 0x8a6040, 0, .24, 0); p(box(1.6, .24, 2.1), 0xf4f1ea, 0, .5, 0); p(box(1.64, .1, 1.4), 0x7c93ad, 0, .62, .33); for (const s of [-1, 1]) p(box(.62, .14, .4), 0xffffff, s * .38, .67, -.78); p(box(1.75, 1, .09), 0x7b5437, 0, .6, -1.12); block(lx, lz, .85, 1.1, y, y + .62); }
      if (kind === 'wardrobe') { p(box(.62, 2.1, 1.5), 0x93694a, 0, 1.05, 0); for (const s of [-1, 1]) { p(box(.03, 1.9, .68), 0xa87b58, -.32, 1.08, s * .36); p(box(.04, .22, .03), 0xd2c3a0, -.35, 1.05, s * .07); } block(lx, lz, .31, .75, y, y + 2.1); }
      if (kind === 'shelf') { for (const h of [.1, .6, 1.1, 1.6]) { p(box(2.6, .05, .7), 0xd8dadb, 0, h, 0); if (h < 1.6) for (let i = 0; i < 11; i++) p(box(.17, .3, .24), [0xc8483c, 0xe0b040, 0x3f7f6c, 0x4b72a5, 0xe8e2d2][(i + h * 10 | 0) % 5], -1.18 + i * .235, h + .18, (i % 2 ? 1 : -1) * .17); } for (const s of [-1, 1]) p(box(.05, 1.75, .7), 0x9da3a6, s * 1.32, .87, 0); block(lx, lz, 1.32, .35, y, y + 1.7); }
      if (kind === 'counter') { p(box(2.4, 1, .7), 0xa47a52, 0, .5, 0); p(box(2.5, .06, .8), 0xe9e6de, 0, 1.03, 0); p(box(.45, .3, .35), 0x33393d, .5, 1.2, 0); block(lx, lz, 1.2, .35, y, y + 1.05); }
      if (kind === 'desk') { p(box(.7, .06, 1.5), 0x9a6c42, 0, .75, 0); for (const b of [-1, 1]) p(box(.62, .74, .05), 0x7e5532, 0, .37, b * .7); p(box(.06, .34, .54), 0x23282b, -.12, 1.02, .1); p(box(.16, .02, .42), 0x3b4043, .12, .79, .1); p(box(.44, .06, .44), 0x3f5a6b, .75, .48, 0); p(box(.05, .55, .44), 0x3f5a6b, .97, .78, 0); p(cyl(.035, .035, .45, 8), 0x3b4043, .75, .23, 0); block(lx, lz, .35, .75, y, y + .78); }
      if (kind === 'bookcase') { p(box(1.3, 1.0, .05), 0x7b5437, 0, .5, .15); for (const h of [.03, .36, .69, 1.0]) p(box(1.3, .04, .32), 0x93694a, 0, h, 0); for (const b of [-1, 1]) p(box(.04, 1.02, .32), 0x93694a, b * .64, .51, 0); for (let i = 0; i < 24; i++) p(box(.06, .2 + (i * 7 % 4) * .02, .2), [0xa8392f, 0x2f5d73, 0xd2a640, 0x4a7a55, 0x6d5a86, 0xe4dcc8][i * 5 % 6], -.52 + (i % 8) * .13, .17 + (i >> 3) * .33, .02); block(lx, lz, .65, .16, y, y + 1.05); }
      if (kind === 'pictures') for (const [px, pz, r, c] of [[-W2 + T + .04, .4, PI / 2, 0x4f86a8], [W2 - T - .04, -.9, -PI / 2, 0xc98a4b], [-w * .02, -D2 + T + .04, 0, 0x6c9a62]]) { const n = Math.sin(r) * .02, m = Math.cos(r) * .02; if (Math.abs(px) > 1 && Math.abs(pz) < .72) continue; p(box(1, .74, .04), 0x4a3524, px, 1.6, pz, [0, r, 0]); p(box(.86, .6, .045), 0xf3efe4, px + n, 1.6, pz + m, [0, r, 0]); p(box(.7, .22, .05), c, px + n * 1.4, 1.48, pz + m * 1.4, [0, r, 0]); p(box(.7, .2, .05), 0xbfd9e6, px + n * 1.4, 1.69, pz + m * 1.4, [0, r, 0]); }
      if (kind === 'lamp') { p(cyl(.16, .2, .05, 12), 0x3b4043, 0, .03, 0); p(cyl(.025, .025, 1.4, 6), 0x3b4043, 0, .72, 0); p(cyl(.17, .27, .32, 14), 0xffe6ad, 0, 1.5, 0); }
    }
    if (shop) { furniture('shelf', -2.6, -1.4, FLOOR); furniture('shelf', 1.6, -1.4, FLOOR); furniture('counter', w * .3, 1.4, FLOOR); }
    else { furniture('sofa', -W2 + 1.7, -D2 + (floors > 1 ? 1.2 : .9), FLOOR); furniture('table', W2 - 1.9, .9, FLOOR); if (floors < 2) { furniture('kitchen', W2 - 2.7, -D2 + .6, FLOOR); furniture('bed', -W2 + 1.25, D2 - 1.5, FLOOR); } furniture('lamp', -W2 + .55, -D2 + .6, FLOOR); room.push(part(box(2.6, .02, 1.7), 0x9c4a40, [-W2 + 2, FLOOR + .012, .2]), part(box(2.3, .025, 1.4), 0xd9c39a, [-W2 + 2, FLOOR + .012, .2])); }
    // garage with a drive
    if (garage) {
      const gx = garage * (W2 + 1.95), gz = .3, gw = 3.9, gd = d - 1.6, gh = 2.75; walls.push(part(uvScale(box(gw, gh, gd), 2, 2), S.wall, [gx, gh / 2, gz])); roof.push(part(uvScale(box(gw + .5, .14, gd + .5), 2, 3), S.roof, [gx, gh + .16, gz], [0, 0, -garage * .07]));
      trim.push(part(box(3.2, 2.2, .06), 0xf1efe8, [gx, 1.14, gz + gd / 2 + .02]), part(box(3.4, .14, .1), S.trim, [gx, 2.32, gz + gd / 2 + .03])); for (let i = 1; i < 4; i++) trim.push(part(box(3.2, .03, .075), 0xc9c6bb, [gx, i * .55, gz + gd / 2 + .025])); for (const s of [-1.17, -.39, .39, 1.17]) trim.push(part(box(.58, .3, .075), 0x7f98a4, [gx + s, 1.93, gz + gd / 2 + .025]));
      block(gx, gz, gw / 2, gd / 2, 0, gh + .2);
    }
    // front garden: path, fence, hedge, letter box and bins
    const yardParts = [], fz = D2 + yard, fw = W2 + (garage ? 1 : .8), slabC = 0xb9b4a8, wood = look % 2 ? 0xf2f0ea : 0xa27a52;
    if (!shop) {
      for (let i = 0; i < Math.floor((yard - 2.3) / .8) + 1; i++) yardParts.push(part(box(1.35, .05, .68), slabC, [doorX, .03, D2 + 2.75 + i * .8]));
      if (garage) yardParts.push(part(box(3.3, .04, fz - (d - 1.6) / 2 - .3), 0xaaa79f, [garage * (W2 + 1.95), .025, (fz + (d - 1.6) / 2 + .3) / 2]));
      const fence = (x0, x1, z0, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / .24), r = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i <= n; i++) { const k = i / n; yardParts.push(part(box(.1, .85, .035), wood, [x0 + (x1 - x0) * k, .47, z0 + (z1 - z0) * k], [0, r, 0])); } for (const y of [.28, .7]) yardParts.push(part(box(L, .07, .05), wood, [(x0 + x1) / 2, y, (z0 + z1) / 2], [0, r, 0])); block((x0 + x1) / 2, (z0 + z1) / 2, Math.max(.06, Math.abs(x1 - x0) / 2), Math.max(.06, Math.abs(z1 - z0) / 2), 0, .9); };
      const lx = garage < 0 ? -W2 + .1 : -fw, rx = garage > 0 ? W2 - .1 : fw; fence(lx, doorX - .95, fz, fz); fence(doorX + .95, rx, fz, fz); fence(lx, lx, D2 + .3, fz); fence(rx, rx, D2 + .3, fz);
      for (let i = 0; i < 7; i++) yardParts.push(part(CW.lump(.42, 1, .16, i + look * 9), i % 2 ? 0x4c8a3a : 0x5c9b42, [W2 * .2 + i * .52 - .2, .38, D2 + .5], [R(), R(), R()], [1, .95, .8], .3));
      for (let i = 0; i < 10; i++) yardParts.push(part(new T3.IcosahedronGeometry(.13, 0), [0xe2557a, 0xf0c23f, 0xffffff, 0x8f6bd0][i % 4], [doorX + (i % 2 ? 1 : -1) * .98, .22, D2 + 2.7 + (i >> 1) * .7], [R(), R(), 0]), part(new T3.ConeGeometry(.1, .22, 5), 0x4c8a3a, [doorX + (i % 2 ? 1 : -1) * .98, .1, D2 + 2.7 + (i >> 1) * .7]));
      yardParts.push(part(box(.07, 1.05, .07), 0x8a6040, [doorX + 1.35, .52, fz + .32]), part(box(.24, .24, .42), look % 2 ? 0x2f5d73 : 0xa8392f, [doorX + 1.35, 1.12, fz + .32]), part(cyl(.27, .22, .85, 10), 0x3f5a4a, [W2 * .82, .43, D2 + .5]), part(cyl(.3, .3, .07, 10), 0x34493d, [W2 * .82, .88, D2 + .5]));
    } else for (let i = 0; i < 2; i++) yardParts.push(part(box(1, .5, .6), 0x96693f, [(i ? 1 : -1) * w * .38, .25, D2 + .6]), ...[0, 1, 2, 3, 4, 5].map(k => part(new T3.IcosahedronGeometry(.14, 0), [0xd8453b, 0xe8a63a, 0x6fae44][(k + i) % 3], [(i ? 1 : -1) * w * .38 - .35 + (k % 3) * .32, .55, D2 + .45 + (k > 2 ? .28 : 0)])));
    // hinged front door (the game's own door system opens, blocks and breaks it)
    const door = new T3.Group(); door.position.set(doorX - DOOR_W / 2, FLOOR, D2 - T / 2); door.userData.dyn = 1; g.add(door);
    const ref = { type: 'door', hp: 120, house: null, m: door }; door.userData.ref = ref; G.T.push(door);
    { const q = [part(box(DOOR_W - .04, DOOR_H - .03, .09), S.door, [DOOR_W / 2, DOOR_H / 2, 0])]; for (const s of [-1, 1]) for (const [y, h] of [[.62, .8], [1.72, 1.0]]) q.push(part(box(.58, h, .115), S.door, [DOOR_W / 2 + s * .38, y, 0], [0, 0, 0], [1, 1, 1], .25)); q.push(part(new T3.SphereGeometry(.055, 10, 8), 0xd8b25a, [DOOR_W - .16, 1.1, .09]), part(new T3.SphereGeometry(.055, 10, 8), 0xd8b25a, [DOOR_W - .16, 1.1, -.09])); const m = new T3.Mesh(merge(q), M.trim); m.userData.noPlatform = true; door.add(m); }
    const [dx, dz] = at(doorX, D2 - T / 2), [chx, chz] = shop ? at(-w * .33, 2) : floors > 1 ? at(W2 - 1.7, 2.2) : at(.2, -1.2);
    const h = { x, z, g, index: G.houses.length, scale: 1, door, doorOpen: false, elev: 0, doorX: dx, doorZ: dz, town: true, floorY: FLOOR, chest: { x: chx, z: chz, y: floors > 1 ? FLOOR + STOREY : FLOOR }, w: ca ? w : d, d: ca ? d : w }; ref.house = h; G.houses.push(h);
    h.doorCollider = { type: 'houseDoor', x: dx, z: dz, hx: ca ? DOOR_W / 2 : .1, hz: ca ? .1 : DOOR_W / 2, y0: 0, y1: FLOOR + DOOR_H, house: h }; G.O.push(h.doorCollider);
    // Everything becomes a handful of meshes; the small stuff is hidden far away.
    const shot = { type: 'townWall' };
    mesh(merge(walls), M[S.map], g, { ...shot }); mesh(merge(roof), shop ? M.trim : M.tiles, g, { ...shot }); mesh(merge(trim), M.trim, g);
    const pane = mesh(merge(glass), M.glass, g); pane.renderOrder = 3; pane.raycast = () => {};
    const inn = mesh(merge([...inner, ...room]), M.inside, g); near.push({ m: inn, x, z, far: 'inside' }); near.push({ m: mesh(merge(yardParts), M.trim, g), x, z, far: 'detail' });
    return h;
  }

  // ---------- parked cars: our own designs, no real brand or model ----------
  const CARS = {
    family: { L: 4.5, W: 1.8, wheel: .33, axle: [-1.36, 1.38], body: [[-2.24, .5], [-2.2, .9], [-1.55, .99], [1.02, .95], [2.02, .8], [2.24, .6], [2.22, .32]], cabin: [[1.05, .93], [.3, 1.42], [-.92, 1.44], [-1.72, .97]], roof: [.34, -.96, 1.43] },
    offroad: { L: 4.6, W: 1.95, wheel: .42, axle: [-1.42, 1.44], body: [[-2.28, .6], [-2.26, 1.12], [-2.1, 1.2], [.95, 1.18], [2.1, 1.08], [2.28, .85], [2.26, .46]], cabin: [[1.0, 1.16], [.52, 1.8], [-2.02, 1.84], [-2.2, 1.18]], roof: [.56, -2.06, 1.83] },
    pickup: { L: 5.1, W: 1.95, wheel: .42, axle: [-1.62, 1.62], body: [[-2.54, .6], [-2.52, 1.14], [-.62, 1.14], [1.12, 1.12], [2.36, 1.02], [2.54, .8], [2.52, .46]], cabin: [[1.12, 1.1], [.6, 1.74], [-.5, 1.77], [-.72, 1.12]], roof: [.64, -.54, 1.76], bed: [-2.45, -.76] },
    van: { L: 4.9, W: 1.95, wheel: .36, axle: [-1.55, 1.62], body: [[-2.44, .5], [-2.44, 1.2], [1.2, 1.18], [2.2, 1.0], [2.44, .75], [2.42, .36]], cabin: [[1.62, 1.12], [.98, 1.92], [-2.3, 1.97], [-2.42, 1.18]], roof: [1.02, -2.32, 1.96], cargo: true }
  };
  const carCache = {};
  // Vertex normals that stay sharp at real edges and round everywhere else.
  function smoothNormals(g) {
    const P = g.attributes.position, faces = [], at = new Map(), a = new T3.Vector3(), b = new T3.Vector3(), c = new T3.Vector3(), key = i => (P.getX(i) * 500 | 0) + ',' + (P.getY(i) * 500 | 0) + ',' + (P.getZ(i) * 500 | 0);
    for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); const n = c.sub(b).cross(a.sub(b)).clone(), u = n.clone().normalize(); faces.push({ n, u }); for (let k = 0; k < 3; k++) { const id = key(i + k); if (!at.has(id)) at.set(id, []); at.get(id).push(faces.length - 1); } }
    const N = new Float32Array(P.count * 3), sum = new T3.Vector3();
    for (let i = 0; i < P.count; i++) { const own = faces[i / 3 | 0].u; sum.set(0, 0, 0); for (const f of at.get(key(i))) if (faces[f].u.dot(own) > .74) sum.add(faces[f].n); sum.normalize(); N[i * 3] = sum.x; N[i * 3 + 1] = sum.y; N[i * 3 + 2] = sum.z; }
    g.setAttribute('normal', new T3.BufferAttribute(N, 3)); return g;
  }
  function carGeometry(kind) {
    if (carCache[kind]) return carCache[kind];
    const C = CARS[kind], W = C.W, r = C.wheel, base = C.body[C.body.length - 1][1], paint = [], rest = [], metal = [], glass = [];
    const e = C.L / 2, [f, b, top] = C.roof, cb = C.cabin, belt = cb[0][1], V = (x, y) => new T3.Vector2(x, y), ease = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
    // Seen from above the nose and tail are narrower, and the cabin leans in toward the roof.
    const narrow = (y, z) => (1 - .15 * ease((Math.abs(z) / e - .55) / .45)) * (1 - .17 * Math.max(0, Math.min(1, (y - belt) / (top - belt)))) * (1 - .06 * ease((base + .22 - y) / .22));
    const shell = (g, p = [0, 0, 0], rot = [0, 0, 0]) => { const n = g.index ? g.toNonIndexed() : g.clone(); n.applyMatrix4(new T3.Matrix4().compose(new T3.Vector3(...p), new T3.Quaternion().setFromEuler(new T3.Euler(...rot)), new T3.Vector3(1, 1, 1))); const P = n.attributes.position; for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) * narrow(P.getY(i), P.getZ(i))); return smoothNormals(n); };
    const put = (list, g, color, p, rot) => list.push(part(shell(g, p, rot), color));
    const slab = (w, h, d) => new T3.BoxGeometry(w, h, d, 8, 1, Math.max(1, Math.ceil(d * 4)));
    // A closed outline with soft corners and points close enough together to bend.
    const outline = (pts, soft) => {
      const out = [], n = pts.length;
      for (let i = 0; i < n; i++) {
        const p = V(...pts[i]), a = V(...pts[(i + n - 1) % n]), c = V(...pts[(i + 1) % n]), ra = Math.min(soft, p.distanceTo(a) * .45), rc = Math.min(soft, p.distanceTo(c) * .45);
        const from = p.clone().lerp(a, ra / p.distanceTo(a)), to = p.clone().lerp(c, rc / p.distanceTo(c)), last = out[out.length - 1];
        if (last) { const steps = Math.ceil(last.distanceTo(from) / .22); const start = last.clone(); for (let k = 1; k < steps; k++) out.push(start.clone().lerp(from, k / steps)); }
        for (let k = 0; k <= 5; k++) { const t = k / 5; out.push(V((1 - t) * (1 - t) * from.x + 2 * t * (1 - t) * p.x + t * t * to.x, (1 - t) * (1 - t) * from.y + 2 * t * (1 - t) * p.y + t * t * to.y)); }
      }
      return out;
    };
    const side = (points, width, bevel) => { const g = new T3.ExtrudeGeometry(new T3.Shape(points), { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * .65, bevelOffset: -bevel * .45, bevelSegments: 5, curveSegments: 4 }); g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-PI / 2); return g; }; // length runs along z
    // body: the upper outline, then back along the bottom with the two wheel arches
    const low = [[C.body[0][0], base]];
    for (const a of C.axle) { const R = r + .08; low.push([a - R, base]); for (let k = 1; k < 10; k++) { const q = PI - k * PI / 10; low.push([a + Math.cos(q) * R, Math.max(base, r + Math.sin(q) * R)]); } low.push([a + R, base]); }
    const upper = outline([[C.body[0][0], base], ...C.body], .3).filter(p => p.y > base + .03);
    const lower = low.map(p => V(...p)).reverse(), body = upper.concat([V(C.body[C.body.length - 1][0], base)], lower);
    put(paint, side(body, W, .2), 0xffffff);
    put(glass, side(outline(cb, .16), W - .2, .1), 0xffffff);
    const bar = (list, z0, y0, z1, y1, x, w, c, t) => { const L = Math.hypot(z1 - z0, y1 - y0); put(list, slab(w, t, L), c, [x, (y0 + y1) / 2, (z0 + z1) / 2], [-Math.atan2(y1 - y0, z1 - z0), 0, 0]); };
    put(paint, side(outline([[f + .08, top - .05], [f - .06, top + .06], [(f + b) / 2, top + .1], [b + .1, top + .06], [b - .06, top - .05]], .12), W - .22, .08), 0xffffff);
    const hx = W / 2 - .1;
    for (const s of [-1, 1]) {
      bar(paint, cb[0][0], cb[0][1], cb[1][0], cb[1][1], s * hx, .08, 0xffffff, .08); bar(paint, cb[3][0], cb[3][1], cb[2][0], cb[2][1], s * hx, .08, 0xffffff, .14);
      const mz = (cb[1][0] + cb[2][0]) / 2; if (kind !== 'pickup') bar(rest, mz, belt, mz - .04, top, s * (hx + .006), .05, 0x101214, .1);
      if (C.cargo) put(paint, slab(.05, top - 1.12, 2.4), 0xffffff, [s * (hx + .012), (top + 1.14) / 2, -1.12]);
      if (kind === 'offroad') { put(metal, slab(.05, .05, 2.3), 0x9aa1a6, [s * (hx - .16), top + .17, (f + b) / 2]); for (const z of [f - .25, b + .25]) put(rest, slab(.05, .1, .06), 0x15181a, [s * (hx - .16), top + .11, z]); }
      // the chrome line under the windows, the crease along the flank and the sill
      put(metal, slab(.02, .025, cb[0][0] - cb[3][0]), 0xdfe4e7, [s * (hx + .02), belt + .02, (cb[0][0] + cb[3][0]) / 2]);
      put(rest, slab(.07, .12, C.axle[1] - C.axle[0] - r * 2.3), 0x14171a, [s * (W / 2 - .03), base + .07, (C.axle[0] + C.axle[1]) / 2]);
      const doors = kind === 'family' || kind === 'offroad' ? [.78, -.14, -1.02] : [.98, -.42]; for (const q of doors) put(rest, slab(.008, belt - base - .24, .012), 0x1b1f22, [s * (W / 2 + .001), (belt + base) / 2 + .02, q]); for (const q of doors.slice(1)) put(metal, slab(.035, .035, .16), 0xd3d9dc, [s * (W / 2 + .012), belt - .15, q + .17]);
      // mirrors
      put(rest, slab(.16, .05, .08), 0x15181a, [s * (W / 2 + .03), belt + .07, cb[0][0] - .2]); put(paint, side(outline([[-.1, -.06], [.1, -.06], [.07, .09], [-.08, .09]], .05), .14, .05), 0xffffff, [s * (W / 2 + .14), belt + .14, cb[0][0] - .2]); put(metal, slab(.1, .1, .01), 0xbfd6e4, [s * (W / 2 + .14), belt + .15, cb[0][0] - .3]);
      for (const a of C.axle) {
        const wx = s * (W / 2 - .13), tyre = new T3.LatheGeometry([V(r * .64, -.12), V(r * .84, -.14), V(r * .96, -.12), V(r, -.07), V(r, .07), V(r * .96, .12), V(r * .84, .14), V(r * .64, .12)], 28); tyre.rotateZ(PI / 2);
        rest.push(part(tyre, 0x111213, [wx, r, a])); for (const g of [-.045, .045]) rest.push(part(new T3.TorusGeometry(r * .995, .006, 4, 28), 0x050505, [wx + g, r, a], [0, PI / 2, 0]));
        rest.push(part(cyl(r * .64, r * .64, .2, 24), 0x23272a, [wx, r, a], [0, 0, PI / 2]));
        metal.push(part(new T3.TorusGeometry(r * .61, r * .05, 8, 28), 0xe4e8ea, [wx + s * .115, r, a], [0, PI / 2, 0]), part(cyl(r * .17, r * .19, .06, 14), 0xd7dcdf, [wx + s * .12, r, a], [0, 0, PI / 2]), part(cyl(r * .42, r * .42, .02, 20), 0x6b7378, [wx + s * .085, r, a], [0, 0, PI / 2]));
        for (let i = 0; i < 5; i++) for (const d of [-.11, .11]) { const q = i * PI * .4 + d; metal.push(part(box(.035, r * .46, r * .09), 0xdde2e4, [wx + s * .11, r + Math.cos(q) * r * .37, a + Math.sin(q) * r * .37], [q + d * .5, 0, 0])); }
        const lip = new T3.TorusGeometry(r + .085, .04, 6, 20, PI); lip.rotateY(PI / 2); put(rest, lip, 0x17191b, [s * (W / 2 - .015), r, a]);
      }
    }
    // lamps, grille, bumpers, plates and exhaust
    const hoodY = C.body[C.body.length - 2][1], tailY = C.body[1][1];
    for (const s of [-1, 1]) {
      put(rest, side(outline([[-.06, -.1], [.06, -.1], [.06, .1], [-.06, .1]], .05), .5, .04), 0x0d0f10, [s * (W / 2 - .42), hoodY - .02, e - .02]);
      for (const k of [-.11, .1]) { const lens = new T3.SphereGeometry(.075, 14, 10); lens.scale(1.15, .9, .55); put(metal, lens, 0xf4fbff, [s * (W / 2 - .4 + k), hoodY - .02, e + .045]); }
      put(metal, slab(.14, .07, .05), 0xffa62b, [s * (W / 2 - .15), hoodY - .02, e - .01]);
      put(rest, slab(.34, .2, .07), 0xb3101a, [s * (W / 2 - .3), tailY - .18, -e - .025]); put(metal, slab(.3, .04, .02), 0xff5a5a, [s * (W / 2 - .3), tailY - .14, -e - .065]); put(metal, slab(.1, .07, .02), 0xf3f3ef, [s * (W / 2 - .3), tailY - .23, -e - .065]);
      put(rest, cyl(.055, .055, .2, 10), 0x6f767b, [s * W * .28, base + .02, -e + .02], [PI / 2, 0, 0]);
    }
    for (const z of [e, -e]) { put(rest, side(outline([[-.1, -.13], [.1, -.13], [.1, .11], [-.1, .11]], .08), W - .06, .08), 0x1c2023, [0, base + .13, z - Math.sign(z) * .03]); put(metal, slab(W - .5, .025, .02), 0xc9cfd3, [0, base + .17, z + Math.sign(z) * .1]); put(metal, slab(.5, .13, .015), 0xf6f6ef, [0, base + .07, z + Math.sign(z) * .105]); }
    put(rest, slab(.72, .2, .06), 0x0c0e0f, [0, hoodY - .03, e + .02]); for (const y of [-.06, -.01, .04]) put(metal, slab(.66, .016, .02), 0xaeb5ba, [0, hoodY - .02 + y, e + .058]); put(metal, new T3.CylinderGeometry(.05, .05, .02, 16), 0xe9eef1, [0, hoodY - .02, e + .072], [PI / 2, 0, 0]);
    // wipers and aerial
    for (const s of [.1, -.45]) bar(rest, cb[0][0] - .06, belt + .07, cb[0][0] - .2, belt + .17, s, .5, 0x14171a, .02);
    put(rest, cyl(.006, .012, .42, 5), 0x17191b, [-W * .24, top + .26, b + .25], [-.4, 0, 0]);
    if (C.bed) { const [z0, z1] = C.bed; put(rest, slab(W - .34, .02, z1 - z0), 0x1a1d1f, [0, C.body[1][1] + .03, (z0 + z1) / 2]); for (const s of [-1, 1]) put(paint, slab(.13, .2, z1 - z0 + .1), 0xffffff, [s * (W / 2 - .12), C.body[1][1] + .1, (z0 + z1) / 2]); put(paint, slab(W - .16, .2, .1), 0xffffff, [0, C.body[1][1] + .1, z0]); }
    return carCache[kind] = { C, paint: merge(paint), rest: merge(rest), metal: merge(metal), glass: merge(glass) };
  }
  const paints = new Map(), PAINT = [0xb3282d, 0x2c5f9e, 0xe8e9e6, 0x2e3438, 0x7d8b94, 0x2f6b4f, 0xd59a2b, 0x8fa9b8];
  // Cars carry their own reflection of the sky, so the paint, glass and rims shine in every preset except Low.
  let carM = null, shade = null;
  function carMaterials() {
    if (carM) return carM;
    const env = typeof ren !== 'undefined' && localStorage.getItem('icQuality') !== 'low' ? GFX.reflections(ren) : null;
    const std = o => new T3.MeshStandardMaterial(Object.assign({ envMap: env }, o)), phong = o => new T3.MeshPhongMaterial(o);
    carM = env ? { paint: c => std({ color: c, metalness: .45, roughness: .22, envMapIntensity: 1 }), rest: std({ vertexColors: true, roughness: .72, metalness: 0, envMapIntensity: .35 }), metal: std({ vertexColors: true, roughness: .2, metalness: .75, envMapIntensity: 1.2 }), glass: std({ color: lin(0x3d566a), metalness: .85, roughness: .04, envMapIntensity: 1.5 }), clear: std({ color: lin(0x4c687c), transparent: true, opacity: .3, depthWrite: false, metalness: .8, roughness: .04, envMapIntensity: 1.4 }) }
      : { paint: c => phong({ color: c, specular: 0x9aa4aa, shininess: 95 }), rest: GFX.mat({ vertexColors: true }), metal: phong({ vertexColors: true, specular: 0x999999, shininess: 70 }), glass: M.carGlass, clear: M.carClear };
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const q = cv.getContext('2d'), g = q.createRadialGradient(32, 32, 8, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(.65, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = g; q.fillRect(0, 0, 64, 64);
    shade = { geo: new T3.PlaneGeometry(1, 1).rotateX(-PI / 2), mat: new T3.MeshBasicMaterial({ map: new T3.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16 }) };
    return carM;
  }
  const paintOf = color => { if (!paints.has(color)) paints.set(color, carMaterials().paint(lin(color))); return paints.get(color); };
  const underShadow = (g, C) => { const m = new T3.Mesh(shade.geo, shade.mat); m.scale.set(C.W * 1.45, 1, C.L * 1.18); m.position.y = -.01; m.raycast = () => {}; m.userData.noPlatform = true; g.add(m); };
  // One car as a movable group. Driving and collision live in drive.js.
  function car(kind, x, z, a, color) {
    const q = carGeometry(kind), K = carMaterials(), g = new T3.Group(); g.position.set(x, .05, z); g.rotation.y = a; root.add(g);
    const ref = { type: 'car' }, body = [mesh(q.paint, paintOf(color), g, ref), mesh(q.rest, K.rest, g, { type: 'car' }), mesh(q.metal, K.metal, g, { type: 'car' })]; const glass = mesh(q.glass, K.glass, g); underShadow(g, q.C);
    const show = { m: g, x, z, far: 'car' }; near.push(show);
    return { kind, m: g, body, shape: q.C, show, windows: used => { glass.material = used ? K.clear : K.glass; } };
  }

  // The same car without the island around it, for other maps.
  function model(kind, color) {
    const q = carGeometry(kind), K = carMaterials(), g = new T3.Group();
    g.add(new T3.Mesh(q.paint, paintOf(color)), new T3.Mesh(q.rest, K.rest), new T3.Mesh(q.metal, K.metal), new T3.Mesh(q.glass, K.glass)); underShadow(g, q.C); g.rotation.order = 'YXZ'; return g;
  }

  // ---------- the town ----------
  function buildTown() {
    const pave = M.ground(paving, -3), flat = (x, z, w, d, y, mat, s = 2) => { const g = uvScale(new T3.PlaneGeometry(w, d), w / s, d / s); g.rotateX(-PI / 2); return mesh(g, mat).position.set(x, y, z); };
    // Pavements with kerbs along every city street, open at the junctions and at the river.
    const kerb = [], strips = [], slab = (x, z, w, d) => { const g = uvScale(new T3.PlaneGeometry(w, d), w / 2, d / 2); g.rotateX(-PI / 2); strips.push(part(g, 0xffffff, [x, .075, z])); };
    for (const r of ROADS) if (r.town) for (const s of [-1, 1]) {
      const up = r.x !== undefined, a = r.pts[0][up ? 1 : 0], b = r.pts[r.pts.length - 1][up ? 1 : 0], cuts = [];
      let from = null; const step = .5, free = v => { const x = up ? r.x + s * 5.1 : v, z = up ? v : r.z + s * 5.1; return roadGap(x, z) > 1.05 && Math.abs(z - RIVER) > 8.6; };
      for (let v = a; v <= b + step; v += step) { const ok = v <= b && free(v); if (ok && from === null) from = v; if (!ok && from !== null) { if (v - from > 2) cuts.push([from, v - step]); from = null; } }
      for (const [v0, v1] of cuts) { const m = (v0 + v1) / 2, L = v1 - v0; if (up) { slab(r.x + s * 5.1, m, 2, L); kerb.push(part(box(.16, .1, L), 0xc6c4bd, [r.x + s * 4.08, .04, m])); } else { slab(m, r.z + s * 5.1, L, 2); kerb.push(part(box(L, .1, .16), 0xc6c4bd, [m, .04, r.z + s * 4.08])); } }
    }
    for (const [x, z] of JOINTS) for (const a of [-5.1, 5.1]) for (const b of [-5.1, 5.1]) slab(x + a, z + b, 2, 2);
    mesh(merge(kerb), M.trim); mesh(merge(strips), pave);
    HOMES.forEach(([x, z, rot, floors, look, garage], i) => house({ x, z, rot, floors, look, garage, w: 10 + (i % 3) * .5, d: 8.4, yard: rot % 2 ? 4.4 : 4.3 }));
    house({ x: SHOP[0], z: SHOP[1], rot: 2, w: 11, d: 8.5, look: 1, shop: true, sign: 'ISLAND MARKET' });
    flat(SHOP[0], 74.5, 18, 15.5, .026, pave);
    fuelStation(...FUEL); plaza(...PLAZA); playground(...PLAY); riverWalk(flat, pave); beach();
    G.cars = CWCARS.CARS.map((q, i) => car(q.kind, q.x, q.z, q.a, PAINT[(i * 3) % PAINT.length]));
  }
  const bench = (p, x, y, z, a) => { const t = (lx, h, lz) => [x + Math.cos(a) * lx + Math.sin(a) * lz, y + h, z - Math.sin(a) * lx + Math.cos(a) * lz]; for (const k of [-.18, 0, .18]) p.push(part(box(1.9, .05, .15), 0x9a6c42, t(0, .47, k), [0, a, 0])); for (const k of [.68, .88]) p.push(part(box(1.9, .13, .05), 0x9a6c42, t(0, k, -.3), [0, a, 0])); for (const s of [-1, 1]) p.push(part(box(.07, .9, .5), 0x3c474f, t(s * .75, .45, -.08), [0, a, 0])); solid({ type: 'townWall', x, z, r: .55, y0: y, y1: y + .5 }); };
  // The walk on both banks of the river: paving, a railing with openings, benches.
  function riverWalk(flat, pave) {
    const p = [];
    for (const [z, s] of [[-.2, 1], [20.4, -1]]) {
      flat(6, z, 130, 4, .035, pave); const e = z + s * 2.25;
      for (let x = -55; x < 66; x += 14) {
        for (let i = 0; i <= 5; i++) p.push(part(box(.09, 1, .09), 0x3c474f, [x + i * 2, .5, e]));
        for (const y of [.35, .68, 1]) p.push(part(box(10, y > .9 ? .1 : .05, y > .9 ? .12 : .05), 0x3c474f, [x + 5, y, e]));
        wallBox(x + 5, e, 5, .07, 0, 1); bench(p, x + 5, 0, z - s * 1.3, s > 0 ? 0 : PI);
      }
    }
    for (const [x, z, a] of [[1, -58, PI / 2], [11, -66, -PI / 2]]) bench(p, x, hill(x, z) - .04, z, a);
    mesh(merge(p), M.trim, root, { type: 'townWall' });
  }
  // Players may walk past the map edge only on the pier.
  const onPier = (x, z) => x > 496 && x < 556 && Math.abs(z - 10) < 2.5;
  // The end of the beach road: a wooden pier, sunshades and beach chairs.
  function beach() {
    const p = [], x0 = 497, x1 = 557, z = 10, L = x1 - x0;
    for (let i = 0; i < L / .5; i++) p.push(part(box(.46, .12, 5), [0x9a744c, 0x8d6843, 0xa57e54][i % 3], [x0 + .25 + i * .5, .52, z]));
    for (const s of [-1, 1]) {
      p.push(part(box(L, .2, .2), 0x6b4d32, [(x0 + x1) / 2, .36, z + s * 2.2])); p.push(part(box(L, .08, .12), 0x7a5a3b, [(x0 + x1) / 2, 1.5, z + s * 2.4]));
      for (let x = x0; x <= x1; x += 3.5) { p.push(part(cyl(.13, .15, 4, 8), 0x6b4d32, [x, -.46, z + s * 2.4])); }
      wallBox((x0 + x1) / 2, z + s * 2.45, L / 2, .1, 0, 1.55);
    }
    solid({ type: 'townRoof', x: (x0 + x1) / 2, z, hx: L / 2, hz: 2.4, y0: .4, y1: .58, nc: true });
    solid({ type: 'townStairs', x: x0 - 1, z, hx: 1, hz: 2.4, y0: 0, y1: .58, ramp: [1, 0], half: 1, nc: true }); p.push(part(box(2.1, .1, 4.8), 0x8d6843, [x0 - 1, .27, z], [0, 0, .28]));
    // Posts at the entrance: people walk between them, cars stop.
    for (const q of [8.3, 10, 11.7]) { p.push(part(cyl(.13, .15, .95, 10), 0x3c474f, [494.9, .47, q]), part(cyl(.14, .14, .12, 10), 0xe9ecec, [494.9, .82, q])); solid({ type: 'pole', x: 494.9, z: q, r: .15, y1: .95 }); }
    for (let i = 0; i < 10; i++) {
      const a = (i < 5 ? -.17 + i * .025 : .075 + (i - 5) * .025), r = 506 + (i % 2) * 5, x = Math.cos(a) * r, zz = Math.sin(a) * r, c = [0xd9534a, 0x2f7d8c, 0xe5b53c][i % 3];
      p.push(part(cyl(.05, .05, 2.4, 6), 0xe9e6dc, [x, 1.2, zz])); p.push(part(new T3.ConeGeometry(1.7, .6, 10), c, [x, 2.4, zz])); p.push(part(box(.7, .12, 1.8), 0xf1eee4, [x + 1.4, .32, zz], [.0, .3, 0])); p.push(part(box(.7, .7, .1), 0xf1eee4, [x + 1.15, .6, zz - .85], [-.5, .3, 0]));
      solid({ type: 'pole', x, z: zz, r: .1, y1: 2.2 });
    }
    mesh(merge(p), M.trim, root, { type: 'townWall' });
  }
  function fuelStation(x, z) {
    const p = [], q = M.ground(roadTex(false), -3), g = uvScale(new T3.PlaneGeometry(17, 24), 2, 3); g.rotateX(-PI / 2); mesh(g, q).position.set(x + 1, .024, z + 8.6);
    p.push(part(box(12, .5, 7.5), 0xf3f3ef, [x, 4.75, z]), part(box(12.1, .22, 7.6), 0x1f7a8c, [x, 4.62, z]));
    for (const a of [-1, 1]) { for (const b of [-1, 1]) { p.push(part(box(.32, 4.5, .32), 0xd9dcdc, [x + a * 4.6, 2.25, z + b * 2.6])); wallBox(x + a * 4.6, z + b * 2.6, .16, .16, 0, 4.5); }
      p.push(part(box(.8, .16, 3), 0xb9b7ae, [x + a * 2.6 * 0 + (a > 0 ? 0 : -5.1 + 5.1), .08, z])); }
    for (const s of [-1, 1]) { const px = x + .55, pz = z + s * .95; p.push(part(box(.62, 1.65, .5), 0xf0f0ec, [px - .2, .98, pz]), part(box(.64, .42, .52), 0x1f7a8c, [px - .2, 1.68, pz]), part(box(.04, .28, .3), 0x20282c, [px + .13, 1.32, pz]), part(box(.05, .3, .1), 0x2b2f31, [px + .14, .95, pz + .16]), part(new T3.TorusGeometry(.22, .025, 6, 14, PI), 0x23272a, [px + .14, .82, pz], [PI, PI / 2, 0])); wallBox(px - .2, pz, .31, .25, 0, 1.8); }
    solid({ type: 'townRoof', x, z, hx: 6, hz: 3.75, y0: 4.5, y1: 5, nc: true });
    p.push(part(box(3.6, 2.7, 2.8), 0xe7e3d8, [x - 3.4, 1.35, z - 6.2]), part(box(3.9, .2, 3.1), 0x1f7a8c, [x - 3.4, 2.8, z - 6.2]), part(box(.95, 2.05, .06), 0x2f4756, [x - 4.2, 1.03, z - 4.78]), part(box(1.4, 1, .06), 0x86a7b5, [x - 2.7, 1.5, z - 4.78])); wallBox(x - 3.4, z - 6.2, 1.8, 1.4, 0, 2.9);
    mesh(merge(p), M.trim, root, { type: 'townWall' }); board('FUEL', x + 8.6, z + 10.4, PI / 2 - PI, 0x1f7a8c, 4.2, 2.4, 1.1);
  }
  function plaza(x, z) {
    const g = new T3.CircleGeometry(13, 40); uvScale(g, 13, 13); g.rotateX(-PI / 2); mesh(g, M.ground(paving, -3)).position.set(x, .03, z);
    const p = [part(cyl(3.2, 3.4, .6, 32), 0xb8b2a4, [x, .3, z]), part(cyl(2.85, 2.85, .1, 32), 0x4fa3bd, [x, .56, z]), part(cyl(.35, .5, 1.7, 14), 0xc6c0b2, [x, 1.1, z]), part(cyl(1.25, .4, .35, 24), 0xc6c0b2, [x, 1.95, z]), part(cyl(1.1, 1.1, .06, 24), 0x6fbdd2, [x, 2.13, z]), part(cyl(.14, .2, .7, 10), 0xc6c0b2, [x, 2.4, z]), part(new T3.SphereGeometry(.24, 14, 10), 0xd7b765, [x, 2.85, z])];
    solid({ type: 'townWall', x, z, r: 3.3, y1: .6 });
    for (let i = 0; i < 6; i++) { const a = i * PI / 3 + .4, bx = x + Math.sin(a) * 7, bz = z + Math.cos(a) * 7; const t = (lx, y, lz) => [bx + Math.cos(a) * lx + Math.sin(a) * lz, y, bz - Math.sin(a) * lx + Math.cos(a) * lz]; for (const k of [-.18, 0, .18]) p.push(part(box(1.9, .05, .15), 0x9a6c42, t(0, .47, k), [0, a, 0])); for (const k of [.68, .88]) p.push(part(box(1.9, .13, .05), 0x9a6c42, t(0, k, .3), [0, a, 0])); for (const s of [-1, 1]) p.push(part(box(.07, .9, .5), 0x3c474f, t(s * .75, .45, .08), [0, a, 0])); solid({ type: 'townWall', x: bx, z: bz, r: .55, y1: .5 }); }
    for (let i = 0; i < 6; i++) { const a = i * PI / 3 + .92, bx = x + Math.sin(a) * 10, bz = z + Math.cos(a) * 10; p.push(part(cyl(1.2, 1.05, .6, 12), 0x8f6a48, [bx, .3, bz])); for (let k = 0; k < 7; k++) p.push(part(CW.lump(.36, 1, .15, k + i * 5), k % 3 ? 0x4f9440 : [0xe2557a, 0xf0c23f, 0x8f6bd0][i % 3], [bx + Math.sin(k * .9) * .62 * (k ? 1 : 0), .72, bz + Math.cos(k * .9) * .62 * (k ? 1 : 0)], [k, k, 0], [1, 1, 1], .25)); solid({ type: 'townWall', x: bx, z: bz, r: 1.15, y1: .75 }); }
    mesh(merge(p), M.trim, root, { type: 'townWall' });
  }
  function playground(x, z) {
    const p = [], sand = new T3.CircleGeometry(9, 32); sand.rotateX(-PI / 2); mesh(sand, new T3.MeshLambertMaterial({ color: lin(0xe2c98f), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })).position.set(x, .02, z);
    // tower with a slide
    for (const a of [-1, 1]) for (const b of [-1, 1]) { p.push(part(box(.14, 3.1, .14), 0x2f7d8c, [x - 4 + a * .8, 1.55, z - 2 + b * .8])); solid({ type: 'pole', x: x - 4 + a * .8, z: z - 2 + b * .8, r: .12, y1: 3.1 }); }
    p.push(part(box(1.8, .12, 1.8), 0xd9a441, [x - 4, 1.6, z - 2]), part(new T3.ConeGeometry(1.55, .9, 4), 0xc8483c, [x - 4, 3.5, z - 2], [0, PI / 4, 0])); solid({ type: 'townRoof', x: x - 4, z: z - 2, hx: .9, hz: .9, y0: 1.5, y1: 1.66, nc: true });
    p.push(part(box(.75, .06, 3.3), 0xf0c23f, [x - 4, .88, z + .35], [.5, 0, 0])); for (const s of [-1, 1]) p.push(part(box(.06, .22, 3.3), 0xe2a92e, [x - 4 + s * .38, .97, z + .35], [.5, 0, 0])); solid({ type: 'townStairs', x: x - 4, z: z + .35, hx: .38, hz: 1.5, y0: .1, y1: 1.66, ramp: [0, -1], half: 1.5, nc: true });
    for (let i = 0; i < 5; i++) p.push(part(box(.9, .06, .1), 0x2f7d8c, [x - 4, .3 + i * .3, z - 2.95]));
    // swings
    for (const s of [-1, 1]) for (const k of [-1, 1]) p.push(part(cyl(.06, .06, 2.9, 8), 0xc8483c, [x + 3 + s * 1.9, 1.38, z - 3 + k * .55], [-k * .38, 0, 0])); p.push(part(cyl(.06, .06, 3.9, 8), 0xc8483c, [x + 3, 2.72, z - 3], [0, 0, PI / 2]));
    for (const s of [-1, 1]) { p.push(part(box(.5, .05, .22), 0x333a3e, [x + 3 + s * .9, .62, z - 3])); for (const k of [-1, 1]) p.push(part(cyl(.014, .014, 2.1, 5), 0x8b9195, [x + 3 + s * .9 + k * .22, 1.68, z - 3])); solid({ type: 'pole', x: x + 3 + s * 1.9, z: z - 3, r: .2, y1: 2.6 }); }
    // seesaw and a climbing dome
    p.push(part(box(.32, .09, 3), 0x4b72a5, [x + 3.6, .55, z + 3.4], [.16, 0, 0]), part(new T3.ConeGeometry(.3, .55, 4), 0x333a3e, [x + 3.6, .28, z + 3.4]));
    for (let i = 0; i < 6; i++) p.push(part(new T3.TorusGeometry(1.5, .04, 6, 20, PI), i % 2 ? 0xf0c23f : 0x2f7d8c, [x - 2.6, .02, z + 5], [0, i * PI / 6, 0])); for (const h of [.6, 1.1]) p.push(part(new T3.TorusGeometry(Math.sqrt(2.25 - h * h), .035, 6, 24), 0xc8483c, [x - 2.6, h, z + 5], [PI / 2, 0, 0]));
    mesh(merge(p), M.trim); 
  }

  // ---------- the flood: one mesh whose inner edge follows the wave ----------
  function makeFlood() {
    const rings = [0, .5, 1.1, 1.8, 2.6, 3.4, 4.2, 5, 6.2, 7.8, 9.4, 11.5, 14, 17, 21, 27, 36, 50, 70, 100, 140, 190, 260, 360, 480, 700, 1700], N = 220, pos = [], ix = [];
    for (const q of rings) for (let i = 0; i <= N; i++) pos.push(i / N * PI * 2, q, 0);
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < N; i++) { const a = r * (N + 1) + i, b = a + N + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setIndex(ix);
    const u = { time: { value: 0 }, front: { value: CWAVE.SEA }, height: { value: 0 }, rise: { value: 0 }, crest: { value: 0 }, wall: { value: 0 } };
    const mat = new T3.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: true, side: T3.DoubleSide,
      vertexShader: `uniform float time,front,height,rise,crest,wall;varying vec3 vW;varying float vQ;varying float vTop;
        void main(){float a=position.x,q=position.y,edge=front+sin(a*7.+time*.35)*3.+sin(a*17.-time*.5)*1.6,r=max(0.,edge+q);q=r-edge;
         vec2 p=vec2(cos(a),sin(a))*r;float k=clamp(q/16.,0.,1.);k=k*k*(3.-2.*k);
         float y=-.04+height*(.18+.82*k)+rise+crest*height*.75*exp(-pow((q-7.)/4.5,2.));
         float jag=.82+.18*sin(a*41.+time*1.1)+.12*sin(a*97.-time*1.7);vTop=wall*jag*(q<4.2?smoothstep(-.2,4.2,q):exp(-pow((q-4.2)/6.5,2.)));y+=vTop*2.5;
         y+=(sin(p.x*.21+time*1.5)*.09+sin(p.y*.27-time*1.9)*.07)*clamp(q/12.,0.,1.)*clamp(height*2.,0.,1.);
         vec4 w=vec4(p.x,y,p.y,1.);vW=w.xyz;vQ=q;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform float time,crest,wall;varying vec3 vW;varying float vQ;varying float vTop;
        float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
        ${GFX.WATER}
        float h(vec2 p){return noise(p*.35+time*.4)*.6+noise(p*.9-time*.55)*.3+noise(p*2.3+time*.8)*.1;}
        void main(){vec2 p=vW.xz;float e=.2,c=h(p);vec3 n=normalize(vec3((c-h(p+vec2(e,0.)))*.9,.7,(c-h(p+vec2(0.,e)))*.9)),v=normalize(cameraPosition-vW);vec3 rip=waveNormal(p,time,smoothstep(300.,30.,length(cameraPosition-vW)));n=normalize(n+vec3(rip.x,0.,rip.z));
         vec3 col=mix(vec3(.16,.60,.66),vec3(.02,.24,.42),smoothstep(2.,60.,vQ));col=waterShade(col,n,v,clamp(vTop,0.,1.)+crest*.4);col+=(c-.45)*.1;
         float face=wall*smoothstep(8.,1.5,vQ);col=mix(col,mix(vec3(.012,.10,.17),vec3(.05,.36,.42),clamp(vTop*.8,0.,1.))+(noise(vec2(atan(p.y,p.x)*170.,vW.y*1.1-time*2.6))-.5)*.16,face*.94);
         float lip=wall*smoothstep(.70,.93,vTop+(noise(p*1.3-time*1.2)-.5)*.34);
         float f=smoothstep(mix(3.6,1.1,wall),.1,vQ+noise(p*1.1+time*.9)*mix(2.2,1.2,wall)-mix(1.,.35,wall))+crest*(1.-wall)*smoothstep(4.,1.,abs(vQ-7.)+noise(p*.8-time)*2.4)*.75+smoothstep(.74,.9,noise(p*.55+vec2(time*.25,-time*.2)))*.16*smoothstep(70.,8.,vQ);
         col=mix(col,vec3(.95,.985,1.),clamp(max(f,lip),0.,1.));float d=length(cameraPosition-vW);col=mix(col,vec3(.855,.957,1.),smoothstep(500.,1450.,d));
         gl_FragColor=vec4(col,max(mix(.86,.95,smoothstep(0.,40.,vQ)),wall*.985)*smoothstep(-.05,mix(.6,.12,wall),vQ));
        }` });
    const m = new T3.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 4; m.visible = false; m.userData.dyn = 1; m.userData.noPlatform = true; m.raycast = () => {};
    m.show = s => { m.visible = s.on; if (!s.on) return; u.time.value = s.time; u.front.value = s.front; u.height.value = s.height; u.rise.value = s.rise; u.crest.value = s.crest; u.wall.value = s.phase === 'in' ? s.crest * Math.min(1, .45 + s.height * .4) : s.phase === 'hold' || s.phase === 'rise' ? s.crest * .8 : 0; };
    return m;
  }

  // ---------- ready-made buildings that can be placed anywhere ----------
  // Build something once at the origin and remember its shapes and colliders.
  function capture(make) {
    const real = G, O = [], T = [], H = [], start = near.length, kids = root.children.length; G = Object.assign({}, real, { O, T, houses: H }); make(); G = real; const g = root.children[kids]; root.remove(g);
    const far = new Map(near.splice(start).map(n => [n.m, n.far])); return { O, h: H[0] || null, parts: g.children.filter(m => m.isMesh).map(m => ({ g: m.geometry, m: m.material, ref: !!m.userData.ref, far: far.get(m) || '', order: m.renderOrder, ray: m.raycast })), door: g.children.find(c => c.isGroup && c.userData.dyn) };
  }
  // Put a copy at x, y, z, turned by quarter turns. Returns everything that has to be removed again later.
  function placeCopy(t, x, y, z, rot, parent) {
    const a = rot * PI / 2, ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a)), g = new T3.Group(), turn = (u, w) => [u * ca + w * sa, -u * sa + w * ca], out = { g, O: [], T: [], far: [], h: null }; g.position.set(x, y, z); g.rotation.y = a;
    for (const p of t.parts) { const m = new T3.Mesh(p.g, p.m); m.renderOrder = p.order; m.receiveShadow = true; m.userData.noPlatform = true; if (Object.prototype.hasOwnProperty.call(p, 'ray')) m.raycast = p.ray; if (p.ref) { m.userData.ref = { type: 'townWall', m }; out.T.push(m); } if (p.far) out.far.push([m, p.far]); g.add(m); }
    let h = null; if (t.h) {
      const [dx, dz] = turn(t.h.doorX, t.h.doorZ), [cx, cz] = turn(t.h.chest.x, t.h.chest.z), door = new T3.Group(); door.position.copy(t.door.position); door.add(new T3.Mesh(t.door.children[0].geometry, t.door.children[0].material)); g.add(door);
      h = out.h = { x, z, g, scale: 1, door, doorOpen: false, elev: y, doorX: x + dx, doorZ: z + dz, town: true, floorY: y + t.h.floorY, chest: { x: x + cx, z: z + cz, y: y + t.h.chest.y }, w: sa ? t.h.d : t.h.w, d: sa ? t.h.w : t.h.d }; const ref = { type: 'door', hp: 120, house: h, m: door }; door.userData.ref = ref; out.T.push(door);
    }
    for (const o of t.O) { const [ox, oz] = turn(o.x, o.z), c = Object.assign({}, o, { x: x + ox, z: z + oz }); if (y) { c.y0 = (c.y0 || 0) + y; c.y1 += y; } if (sa && c.hx !== undefined) { c.hx = o.hz; c.hz = o.hx; } if (o.ramp) c.ramp = turn(o.ramp[0], o.ramp[1]); if (o.house) { c.house = h; h.doorCollider = c; } out.O.push(c); }
    parent.add(g); g.updateMatrixWorld(true); return out;
  }
  const copies = {};
  const homeCopy = (floors, look, garage) => copies[floors + '_' + look + '_' + garage] || (copies[floors + '_' + look + '_' + garage] = capture(() => house({ x: 0, z: 0, rot: 0, w: 10.5, d: 8.4, yard: 4.4, floors, look, garage })));
  // ---------- tall buildings: every floor is real ----------
  // Floor k starts at STORY(k). The lobby and the roof are single pieces; the floors between them are one storey
  // (walls, windows, slab, stairs, rooms) repeated up to the top, so a tower of 27 floors costs a few drawings.
  const FLAT = 3.1, STORY = k => .15 + FLAT * k, TH = .3;
  const windowsOf = (L, first, glassy) => { const n = Math.floor((L / 2 - 1.1) / 2.7), out = []; for (let u = -n; u <= n; u++) out.push(glassy ? { x: u * 2.7, y: .3, w: 2.46, h: 2.45 } : first ? { x: u * 2.7, y: .75, w: 2.1, h: 1.95 } : { x: u * 2.7, y: .93, w: 1.62, h: 1.55 }); return out; };
  // One outside wall with real holes; the stone and the frames around them (full, or flat ones to be seen from afar).
  function front(L, H, holes, p, r, walls, trim, glass, flat, glassy) {
    const at = (u, yy, out) => [p[0] + Math.cos(r) * u + Math.sin(r) * out, yy, p[2] - Math.sin(r) * u + Math.cos(r) * out]; walls.push(part(panel(L, H, holes, TH), 0xffffff, p, [0, r, 0]));
    for (const q of holes) {
      if (q.door) continue; glass.push(part(new T3.PlaneGeometry(q.w, q.h), 0xffffff, at(q.x, q.y + q.h / 2, TH * .5), [0, r, 0]));
      const on = (u, yy, out, bw, bh, bd, c) => { if (glassy) c = 0x1d272d; trim.push(part(box(bw, bh, bd), c, at(q.x + u, yy, out), [0, r, 0])); if (flat) flat.push(part(new T3.PlaneGeometry(bw, bh), c, at(q.x + u, yy, out + bd / 2), [0, r, 0])); };
      // a stone sill and lintel that stand out from the wall, a painted frame and a centre bar
      if (!glassy) { on(0, q.y - .05, TH + .03, q.w + .26, .11, .24, 0xd9d4c8); on(0, q.y + q.h + .09, TH + .01, q.w + .22, .18, .14, 0xcfc8ba); } for (const s of [-1, 1]) on(s * (q.w / 2 - .035), q.y + q.h / 2, TH * .72, .09, q.h, .12, 0xf1efe9); on(0, q.y + q.h - .04, TH * .72, q.w, .08, .12, 0xf1efe9); on(0, q.y + q.h / 2, TH * .55, .055, q.h, .05, 0xf1efe9); if (q.h < 1.9) on(0, q.y + q.h * .68, TH * .55, q.w, .045, .05, 0xf1efe9);
    }
  }
  // Where things are inside: stairs along the back wall (in turn on the left and on the right), the lift, the corridor wall.
  function planOf(w, d) { const W = w / 2, D = d / 2, run = 2.5, sw = .85, lx = W - 1.55, lz = -D + 4.2; return { W, D, run, sw, sz: -D + TH + sw + .05, at: odd => odd ? -(W - 4.5) : W - 6.2, lx, lz, ez: -D + TH + sw * 2 + .1, cz: Math.max(-1, lz + 1.9), q: W / 2 }; }
  const copyOf = (key, make) => copies[key] || (copies[key] = capture(make));
  // A slab with an opening over the stairs. Tops are at height 0.
  const slabs = (P, odd, thick, list, colour, edge) => { const c = P.at(odd), e = edge ? 0 : TH, put = (x0, x1, z0, z1) => { if (x1 - x0 < .05 || z1 - z0 < .05) return; wallBox((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, -thick, 0, { nc: true, lid: true }); list.push(part(box(x1 - x0, thick, z1 - z0), colour, [(x0 + x1) / 2, -thick / 2, (z0 + z1) / 2])); };
    put(-P.W + e, P.W - e, P.ez, P.D - e); put(-P.W + e, c - P.run, -P.D + e, P.ez); put(c + P.run, P.W - e, -P.D + e, P.ez); if (edge) put(c - P.run, c + P.run, -P.D, -P.D + TH); };
  // White ceiling of the floor below.
  const ceiling = (P, odd, down, list) => { const { W, D, ez, run } = P, c = P.at(odd); for (const [x0, x1, z0, z1] of [[-W + TH, W - TH, ez, D - TH], [-W + TH, c - run, -D + TH, ez], [c + run, W - TH, -D + TH, ez]]) { const f = new T3.PlaneGeometry(x1 - x0, z1 - z0); f.rotateX(PI / 2); list.push(part(f, 0xf4f1ea, [(x0 + x1) / 2, -down, (z0 + z1) / 2])); } };
  // The flight that comes up to this floor from the one below, rise metres high.
  const flight = (P, odd, rise, list) => { const dir = odd ? 1 : -1, c = P.at(odd), n = Math.round(rise / .238); for (let i = 0; i < n; i++) { const h = (i + 1) * rise / n - rise, px = c + dir * (-P.run + (i + .5) * P.run * 2 / n); list.push(part(box(P.run * 2 / n + .02, .08, P.sw * 2), 0x8f9598, [px, h - .04, P.sz]), part(box(.03, rise / n, P.sw * 2), 0xd9dcdc, [px - dir * P.run / n, h - rise / n / 2, P.sz])); }
    solid({ type: 'townStairs', x: c, z: P.sz, hx: P.run, hz: P.sw, y0: -rise, y1: 0, ramp: [dir, 0], half: P.run, nc: true });
    const rail = (x, z, along, len) => { list.push(part(box(along ? len : .06, .06, along ? .06 : len), 0x46535c, [x, .95, z])); const m = Math.max(2, Math.round(len / .5)); for (let i = 0; i <= m; i++) { const t = -len / 2 + i * len / m; list.push(part(box(.04, .95, .04), 0x46535c, [x + (along ? t : 0), .47, z + (along ? 0 : t)])); } wallBox(x, z, along ? len / 2 : .05, along ? .05 : len / 2, 0, .95); };
    rail(c, P.ez, true, P.run * 2); return { c, dir, rail }; };
  const liftDoor = (P, list, y) => list.push(part(box(.06, 2.2, 1.3), 0x7d8a92, [P.lx - 1.07, y + 1.1, P.lz]), part(box(.07, 2.2, .04), 0x2b3238, [P.lx - 1.09, y + 1.1, P.lz]), part(box(.08, .3, .5), 0x1d2a33, [P.lx - 1.08, y + 2.45, P.lz]), part(box(.06, .16, .1), 0xffc531, [P.lx - 1.08, y + 1.15, P.lz + .85]));

  const towerCopy = (w, d, office) => copyOf(w + 'x' + d + office, () => {
    const g = new T3.Group(); root.add(g); const P = planOf(w, d), { W, D, q } = P, walls = [], trim = [], inner = [], glass = [], Y = STORY(0), H = STORY(1);
    const wall = (L, p, r, door) => { const holes = windowsOf(L, true).filter(o => !door || Math.abs(o.x) >= door / 2 + 1); if (door) holes.push({ x: 0, y: .15, w: door, h: 2.6, door: true }); front(L, H, holes, p, r, walls, trim, glass); };
    wall(w, [0, 0, D - TH], 0, 3.2); wall(w, [0, 0, -D + TH], PI, 1.7); wall(d, [-W + TH, 0, 0], -PI / 2, 0); wall(d, [W - TH, 0, 0], PI / 2, 0);
    trim.push(part(box(4.6, .22, 1.7), 0x46535c, [0, 2.95, D + .8]), part(box(.12, 2.8, .12), 0x46535c, [-2.1, 1.4, D + 1.5]), part(box(.12, 2.8, .12), 0x46535c, [2.1, 1.4, D + 1.5]));
    wallBox(0, 0, W - .05, D - .05, -.05, Y, { nc: true }); inner.push(part(box(w - .1, .2, d - .1), 0x918d84, [0, Y - .1, 0])); inner.push(part(box(2.1, H, 2.1), 0xc6c9c8, [P.lx, H / 2, P.lz])); liftDoor(P, inner, Y);
    const put = (geo, c, x, yy, z, r = 0) => inner.push(part(geo, c, [x, yy, z], [0, r, 0])), stop = wallBox;
    put(box(3.4, 1.05, .8), 0x7c5a3e, -q - .6, Y + .52, 1.2); put(box(3.6, .07, 1), 0xe9e6de, -q - .6, Y + 1.08, 1.2); stop(-q - .6, 1.2, 1.7, .4, Y, Y + 1.1); for (const s of [-1, 1]) { put(box(2.2, .42, .9), 0x55707f, q, Y + .3, 1.6 + s * 1.4); put(box(2.2, .55, .22), 0x4b6473, q, Y + .72, 1.6 + s * 1.8); stop(q, 1.6 + s * 1.5, 1.1, .5, Y, Y + .6); } put(cyl(.6, .6, .06, 18), 0x9a6c42, q, Y + .45, 1.6); put(cyl(.06, .06, .45, 8), 0x3b4043, q, Y + .22, 1.6); for (const x of [-2.6, 2.6]) { put(cyl(.35, .28, .6, 10), 0x8a8478, x, Y + .3, D - 1.1); put(CW.lump(.55, 1, .2, 5), 0x4c8a3a, x, Y + .95, D - 1.1); }
    mesh(merge(walls), M.trim, g, { type: 'townWall' }); mesh(merge(trim), M.trim, g); const pane = mesh(merge(glass), M.glass, g); pane.renderOrder = 3; pane.raycast = () => {}; const inn = mesh(merge(inner), M.inside, g); near.push({ m: inn, x: 0, z: 0, far: 'inside' });
  });
  // The outside of one storey: walls, frames, flat frames, glass.
  const storyCopy = (w, d, glassy) => copyOf('s' + w + 'x' + d + glassy, () => {
    const g = new T3.Group(); root.add(g); const W = w / 2, D = d / 2, walls = [], trim = [], glass = [], flat = [];
    for (const [L, p, r] of [[w, [0, 0, D - TH], 0], [w, [0, 0, -D + TH], PI], [d, [-W + TH, 0, 0], -PI / 2], [d, [W - TH, 0, 0], PI / 2]]) front(L, FLAT, windowsOf(L, false, glassy), p, r, walls, trim, glass, flat, glassy);
    const ledge = part(box(w + .16, .16, d + .16), glassy ? 0x46535c : 0xdedbd2, [0, -.1, 0]); trim.push(ledge); flat.push(ledge); for (const l of [walls, trim, flat, glass]) mesh(merge(l), M.trim, g);
  });
  // What a storey is made of inside: slab, corridor wall, lift shaft (always there), then the stairs with their rail.
  const shellCopy = (w, d, office, odd) => copyOf('i' + w + 'x' + d + office + odd, () => {
    const g = new T3.Group(); root.add(g); const P = planOf(w, d), { W, D, q, cz } = P, shell = [], stairs = []; slabs(P, odd, .2, shell, office ? 0x858b8f : 0x9a734e, false);
    for (const [x0, x1] of [[-W + TH, -q - .8], [-q + .8, q - .8], [q + .8, W - TH]]) shell.push(part(box(x1 - x0, FLAT - .2, .14), 0xece6d8, [(x0 + x1) / 2, (FLAT - .2) / 2, cz])); shell.push(part(box(.14, FLAT - .2, D - TH - cz), 0xece6d8, [0, (FLAT - .2) / 2, (cz + D - TH) / 2]), part(box(2.1, FLAT, 2.1), 0xc6c9c8, [P.lx, FLAT / 2 - .1, P.lz]));
    for (const s of [-1, 1]) for (const [x, bw, y, bh] of [[s * q - .84, .1, 1.1, 2.2], [s * q + .84, .1, 1.1, 2.2], [s * q, 1.78, 2.25, .1], [s * q, 1.6, 2.6, .6]]) shell.push(part(box(bw, bh, bh === .6 ? .14 : .2), bh === .6 ? 0xece6d8 : 0x7e5532, [x, y, cz])); // door frames
    ceiling(P, odd, .205, shell);
    flight(P, odd, FLAT, stairs); liftDoor(P, stairs, 0); mesh(merge(shell), M.inside, g); mesh(merge(stairs), M.inside, g);
  });
  // Furniture. Every floor gets one of four plans; the way in and the middle of each room stay free.
  const roomCopy = (w, d, office, kind) => copyOf('f' + w + 'x' + d + office + kind, () => {
    const g = new T3.Group(); root.add(g); const P = planOf(w, d), { W, D, q, cz, ez } = P, list = [], put = (geo, c, x, y, z, r = 0) => list.push(part(geo, c, [x, y, z], [0, r, 0])), b = (c, x, y, z, bw, bh, bd) => put(box(bw, bh, bd), c, x, y, z), stop = (x, z, bw, bd, h) => wallBox(x, z, bw / 2, bd / 2, 0, h, { room: z > cz ? [Math.sign(x) * q, (cz + D) / 2] : [0, (ez + cz) / 2] });
    const wood = [0x9a6c42, 0x7e5532, 0xb58a5e, 0x5c4433][kind], cloth = [0x7c93ad, 0xb5705a, 0x5f8a6b, 0x8a6f9c][kind], back = cz + .07;
    const plant = (x, z) => { put(cyl(.26, .2, .45, 10), 0x8a8478, x, .23, z); put(CW.lump(.42, 1, .2, 5), 0x4c8a3a, x, .8, z); stop(x, z, .5, .5, 1); };
    const chair = (x, z, dx, dz, c = wood) => { b(c, x, .45, z, .46, .06, .46); for (const u of [-1, 1]) for (const v of [-1, 1]) b(0x3b4043, x + u * .19, .22, z + v * .19, .04, .44, .04); b(c, x + dx * .21, .75, z + dz * .21, dx ? .05 : .46, .55, dx ? .46 : .05); };
    const shelf = (x, z, along) => { const bw = along ? 1.8 : .4, bd = along ? .4 : 1.8; b(wood, x, 1, z, bw, 2, bd); stop(x, z, bw, bd, 2); const f = z > back + 1 ? 0 : .22; for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { const t = -.72 + i * .28; b([0xb23a35, 0x2f5f8f, 0xd9a441, 0x4a7c59, 0xe6dfcd][(r * 3 + i * 2 + kind) % 5], x + (along ? t : (x > 0 ? 1 : -1) * .2), .36 + r * .46, z + (along ? f : t), along ? .2 : .05, .3, along ? .05 : .2); } };
    const rug = (c, x, z, bw, bd) => b(c, x, .012, z, bw, .02, bd), pic = (s, z, c) => { b(0x4b3727, s * .1, 1.65, z, .06, .8, 1.1); b(c, s * .135, 1.65, z, .03, .64, .94); }, lampOn = (x, z) => { b(0x3b4043, x, .8, z, .05, 1.6, .05); put(cyl(.16, .28, .34, 12), 0xf6e3b0, x, 1.7, z); put(cyl(.18, .2, .04, 12), 0x3b4043, x, .02, z); };
    // the lamp on every ceiling
    for (const s of [-1, 1]) office ? [-1, 1].forEach(v => b(0xfbfaf2, s * q, FLAT - .24, (cz + D) / 2 + v * 2.4, 1.6, .06, .5)) : put(cyl(.34, .4, .09, 16), 0xfdf3d4, s * q, FLAT - .25, (cz + D) / 2); b(0xfbfaf2, 0, FLAT - .24, (ez + cz) / 2, 1.6, .06, .3);
    const mid = (cz + D) / 2, home = {
      bed(s) { const x = s * (W - 1.5), z = D - 1.6; b(wood, x, .2, z, 1.75, .3, 2.15); b(0xf4f1ea, x, .44, z, 1.66, .2, 2.05); b(cloth, x, .5, z - .35, 1.7, .14, 1.4); for (const u of [-1, 1]) b(0xffffff, x + u * .42, .6, z + .72, .62, .14, .4); b(wood, x, .65, D - .42, 1.8, 1, .1); stop(x, z, 1.75, 2.15, .62); const n = x - s * 1.25; b(wood, n, .27, D - .65, .5, .54, .5); put(cyl(.1, .15, .24, 10), 0xf6e3b0, n, .68, D - .65); stop(n, D - .65, .5, .5, .56); b(wood, s * .47, 1.05, mid, .7, 2.1, 1.7); b(0x2b3238, s * .83, 1.1, mid, .02, 1.9, .03); stop(s * .47, mid, .7, 1.7, 2.1); rug(cloth, s * (q + .4), mid, 1.9, 1.4); b(wood, s * 1.1, .74, D - .75, 1.5, .06, .7); for (const u of [-1, 1]) b(wood, s * 1.1 + u * .68, .36, D - .75, .06, .72, .6); b(0x23282b, s * 1.1, 1.02, D - .55, .7, .44, .04); chair(s * 1.1, D - 1.5, 0, -1); stop(s * 1.1, D - .75, 1.5, .7, .78); const m = s * (q + 2.1); b(wood, m, .45, back + .27, 1.6, .9, .5); for (const u of [-1, 1]) for (const h of [.25, .62]) b(0xe9e6de, m + u * .4, h, back + .53, .1, .03, .03); b(0x4b3727, m, 1.6, back + .03, .9, 1.1, .05); b(0xbfd6dd, m, 1.6, back + .06, .78, .98, .02); stop(m, back + .27, 1.6, .5, .92); shelf(s * 1.3, back + .24, true); if (W > 10) plant(s * (W - .8), cz + 1.4); },
      living(s) { const x = s * .75; b(cloth, x, .3, mid, .95, .42, 2.3); b(cloth, x - s * .38, .68, mid, .22, .56, 2.3); for (const u of [-1, 1]) b(cloth, x, .48, mid + u * 1.08, .95, .36, .2); stop(x, mid, .95, 2.4, .62); rug(kind % 2 ? 0x9c4a40 : 0x4f7c80, s * 2.2, mid, 2.2, 2.2); b(wood, s * 2.1, .38, mid, .7, .07, 1.2); for (const u of [-1, 1]) b(wood, s * 2.1, .18, mid + u * .5, .5, .36, .06); stop(s * 2.1, mid, .7, 1.2, .42); const t = s * (W - .62); b(wood, t, .25, mid, .5, .5, 1.9); b(0x15191c, t, .93, mid, .06, .82, 1.45); b(0x2f5f8f, t - s * .035, .93, mid, .01, .74, 1.36); stop(t, mid, .5, 1.9, .5); shelf(s * 1.25, back + .24, true); lampOn(s * .55, D - .7); plant(s * (W - .8), D - .8); pic(s, mid, 0xd9a441); const e = s * (W - 1.3), f = cz + 1.35; b(wood, e, .75, f, 1, .06, 1); b(wood, e, .37, f, .14, .74, .14); b(0xffffff, e, .8, f, .3, .03, .3); chair(e - s * .8, f, -s, 0); chair(e, f + .85, 0, 1); stop(e, f, 1, 1, .78); },
      kitchen(s) { const x0 = q + 1, x1 = W - TH - .05, l = x1 - x0, x = s * (x0 + x1) / 2, z = back + .33; b(0xf1efe9, x, .43, z, l, .86, .6); b(0x4b4f52, x, .89, z, l + .04, .06, .66); for (let i = 0; i < Math.round(l / .6); i++) b(0x9aa3a6, s * (x0 + .3 + i * l / Math.round(l / .6)), .7, z + .31, .3, .03, .03); b(0x15191c, s * (x0 + .6), .925, z, .6, .01, .5); b(0xc9ced0, s * (x1 - .7), .925, z, .55, .012, .4); b(0xc9ced0, s * (x1 - .7), 1.08, z - .2, .04, .3, .04); b(0xf1efe9, x, 1.95, back + .18, l, .6, .34); stop(x, z, l, .6, .92); const f = s * (W - .68); b(0xdfe3e4, f, .95, z + 1.05, .68, 1.9, .68); b(0x4b4f52, f - s * .35, 1.2, z + 1.25, .02, .5, .04); stop(f, z + 1.05, .68, .68, 1.9); const u = s * 1.9; put(cyl(.75, .75, .06, 20), wood, u, .75, mid); put(cyl(.07, .07, .74, 8), wood, u, .37, mid); put(cyl(.35, .4, .05, 12), wood, u, .03, mid); stop(u, mid, 1.1, 1.1, .78); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) chair(u + dx * .95, mid + dz * .95, dx, dz); put(cyl(.17, .1, .1, 12), 0xb23a35, u, .83, mid); pic(s, mid, 0x4a7c59); plant(s * (W - .8), D - .8); const e = s * (W - .6); b(wood, e, .42, D - 2.6, .55, .84, 1.7); stop(e, D - 2.6, .55, 1.7, .86); for (const v of [-.5, 0, .5]) put(cyl(.09, .07, .22, 10), [0xd9a441, 0x2f5f8f, 0xb23a35][v * 2 + 1], e, .95, D - 2.6 + v); shelf(s * 1.3, back + .24, true); b(cloth, s * .75, .28, D - .8, .85, .4, .85); b(cloth, s * .42, .65, D - .8, .2, .5, .85); stop(s * .75, D - .8, .85, .85, .55); },
      study(s) { shelf(s * .32, mid - .1, false); shelf(s * .32, mid + 1.8 > D - 1.3 ? mid - .1 : mid + 1.8, false); const x = s * (W - .75); b(wood, x, .74, mid, .8, .06, 1.7); for (const u of [-1, 1]) b(wood, x, .36, mid + u * .78, .7, .72, .06); b(0x23282b, x + s * .2, 1.04, mid, .04, .44, .72); chair(x - s * .85, mid, -s, 0, cloth); stop(x, mid, .8, 1.7, .78); rug(cloth, s * (q - .1), mid, 2.4, 1.8); const a = s * (W - 1); b(cloth, a, .3, D - 1, .95, .42, .95); b(cloth, a + s * .38, .68, D - 1, .2, .55, .95); stop(a, D - 1, .95, .95, .6); lampOn(s * (W - .7), D - 2); plant(s * .75, D - .75); shelf(s * (q + 1.95), back + .24, true); shelf(s * 1.3, back + .24, true); pic(s, D - 1.6 > mid + 2.8 ? D - 1.6 : mid - 1.6, 0xd9a441); } };
    const work = {
      desks(s) { for (let z = cz + 2.2; z < D - 1.4; z += 2.7) for (const x of [s * (q * .45), s * (W + q) / 2]) { b(wood, x, .74, z, 1.8, .06, .85); for (const u of [-1, 1]) b(0x4b4f52, x + u * .84, .36, z, .05, .72, .75); b(0x23282b, x, 1.06, z + .22, .74, .42, .04); b(0x23282b, x, .84, z + .22, .06, .14, .06); b(0xdfe3e4, x, .785, z - .1, .5, .02, .17); chair(x, z - .85, 0, -1, cloth); stop(x, z, 1.8, .85, .8); b(cloth, x, 1.05, z + .5, 2, 1.1, .05); } pic(s, mid, 0x2f5f8f); plant(s * (W - .8), cz + .8); },
      meeting(s) { const x = s * (q * .45), l = Math.min(5.4, D - cz - 3.4); b(wood, x, .74, mid, 1.5, .08, l); for (const u of [-1, 1]) b(0x4b4f52, x, .36, mid + u * (l / 2 - .7), .8, .72, .12); stop(x, mid, 1.5, l, .8); for (let i = 0; i < 4; i++) for (const u of [-1, 1]) chair(x + u * 1.1, mid - l / 2 + (i + .5) * l / 4, u, 0, cloth); b(0xf7f7f4, s * .11, 1.5, mid, .05, 1.2, 2.8); b(0xb23a35, s * .145, 1.6, mid - .5, .01, .05, 1.1); b(0x2f5f8f, s * .145, 1.4, mid + .2, .01, .05, 1.5); shelf(s * (W - .55), mid - 1.4, false); shelf(s * (W - .55), mid + 1.4, false); plant(s * (W - .8), D - .8); plant(s * .8, D - .8); },
      cafe(s) { const l = q - 2.2, x = s * (.5 + l / 2); b(0xe9e6de, x, .45, back + 1.5, l, .9, .6); b(wood, x, .93, back + 1.5, l + .1, .06, .74); b(0x23282b, x, 1.2, back + 1.5, .5, .48, .42); b(0xc9ced0, x, 1.02, back + 1.27, .3, .08, .1); stop(x, back + 1.5, l, .6, .96); shelf(s * 1.4, back + .24, true); for (const [tx, tz] of [[(W + q) / 2, cz + 2.4], [(W + q) / 2, mid + 1], [(W + q) / 2, D - 2.1], [q * .45, mid + 1.2], [q * .45, D - 2.1]]) { const a = s * tx; put(cyl(.6, .6, .05, 18), wood, a, .74, tz); put(cyl(.05, .05, .74, 8), 0x3b4043, a, .37, tz); put(cyl(.3, .32, .04, 12), 0x3b4043, a, .02, tz); stop(a, tz, .85, .85, .78); for (const u of [-1, 1]) chair(a, tz + u * .85, 0, u, cloth); } plant(s * (W - .8), D - .8); },
      store(s) { for (let z = cz + 2; z < D - 1.2; z += 2.4) for (const x of [s * (q * .45), s * (W + q) / 2]) { const l = 2.2; if (s > 0) { b(0x1d2226, x, 1, z, l, 2, .75); for (let r = 0; r < 7; r++) { b(0x2f363b, x, .3 + r * .25, z - .385, l - .2, .18, .02); b([0x39d98a, 0x4cc9f0, 0xffc531][(r + kind) % 3], x - .8 + (r % 4) * .16, .3 + r * .25, z - .4, .06, .04, .02); } } else { for (const h of [.1, .85, 1.6]) b(0x7b8489, x, h, z, l, .05, .75); for (const u of [-1, 1]) for (const v of [-1, 1]) b(0x46535c, x + u * l * .49, 1, z + v * .35, .06, 2, .06); for (let i = 0; i < 6; i++) b([0xb58a5e, 0xa67c50, 0xc49a6c][i % 3], x - .7 + (i % 3) * .7, (i < 3 ? .12 : .87) + .27, z, .56, .5, .58); } stop(x, z, l, .75, 2); } } };
    const plan = office ? [['desks', 'meeting'], ['cafe', 'desks'], ['desks', 'store'], ['meeting', 'cafe']] : [['bed', 'living'], ['kitchen', 'bed'], ['living', 'kitchen'], ['study', 'bed']], set = office ? work : home; set[plan[kind][0]](-1); set[plan[kind][1]](1);
    // offices have a wide hall in front of the lift: a waiting corner on the left
    if (cz - ez > 4) { const z = (ez + cz) / 2 + .3, x = -q; rug(cloth, x, z, 4, 3); for (const v of [-1, 1]) { b(0x4b6473, x, .3, z + v * 1.5, 2.2, .42, .85); b(0x3f5866, x, .68, z + v * 1.85, 2.2, .5, .2); stop(x, z + v * 1.55, 2.2, .95, .6); } b(wood, x, .4, z, 1.2, .06, .7); b(wood, x, .2, z, .8, .38, .4); stop(x, z, 1.2, .7, .44); plant(-W + .9, z); b(wood, .4, .52, z, 2.4, 1.04, .7); b(0xe9e6de, .4, 1.07, z, 2.6, .06, .85); stop(.4, z, 2.4, .7, 1.1); } else plant(-W + .8, cz - .6);
    mesh(merge(list), M.inside, g);
  });
  // The roof: a slab with the way up from the stairs, a low wall, the lift house, air units and the top of the ladder.
  const roofCopy = (w, d, odd) => copyOf('r' + w + 'x' + d + odd, () => {
    const g = new T3.Group(); root.add(g); const P = planOf(w, d), { W, D, lx, lz } = P, p = []; slabs(P, odd, .3, p, 0x8d8f8e, true); const way = flight(P, odd, FLAT + .3, p); ceiling(P, odd, .305, p); way.rail(way.c - way.dir * P.run, P.sz, false, P.sw * 2);
    const rail = (x, z, hx, hz) => { p.push(part(box(hx * 2, .95, hz * 2), 0xd3d0c7, [x, .47, z]), part(box(hx * 2 + .1, .08, hz * 2 + .1), 0xefece4, [x, .97, z])); wallBox(x, z, hx, hz, 0, .95); };
    rail(0, D - .15, W, .15); rail(0, -D + .15, W, .15); rail(W - .15, 0, .15, D); rail(-W + .15, (D + 1) / 2, .15, (D - 1) / 2); rail(-W + .15, -(D + 1) / 2, .15, (D - 1) / 2);
    p.push(part(box(2.6, 2.8, 2.6), 0xc9c5ba, [lx, 1.4, lz]), part(box(2.9, .16, 2.9), 0x6f7376, [lx, 2.86, lz]), part(box(.06, 2.2, 1.3), 0x7d8a92, [lx - 1.32, 1.12, lz]), part(box(.07, 2.2, .04), 0x2b3238, [lx - 1.34, 1.12, lz]), part(box(.06, .16, .1), 0xffc531, [lx - 1.33, 1.15, lz + .85])); wallBox(lx, lz, 1.3, 1.3, 0, 2.9);
    for (const [x, z] of [[-W * .45, -D * .5 + .6], [-W * .45, D * .45], [W * .1, D * .5]]) { p.push(part(box(2, 1.3, 1.5), 0xb4bab9, [x, .7, z]), part(cyl(.5, .5, .1, 16), 0x3b4246, [x, 1.38, z])); wallBox(x, z, 1, .75, 0, 1.35); }
    mesh(merge(p), M.trim, g, { type: 'townWall' });
  });
  // The floors of one tower between its lobby and its roof. show(y, near) sets what is drawn for a viewer at height y:
  // from afar only the simple front (drawn by bigworld.js), nearby the real floors, and furniture on the floors around him.
  const crowdMats = {};
  function floorsOf(w, d, office, floors, seed, front, glassy, x, z, parent) {
    const h = FLAT * floors + .45, P = planOf(w, d), { W, D, cz, q } = P, n = floors - 1, out = { g: new T3.Group(), O: [], T: [] }, at = new T3.Matrix4(), g = out.g; g.position.set(x, 0, z); parent.add(g);
    const own = (k, m, extra) => crowdMats[k] || (crowdMats[k] = Object.assign(m.clone(), extra || {})), crowd = (geo, m, count) => { const c = new T3.InstancedMesh(geo, m, count); c.frustumCulled = false; c.receiveShadow = true; c.userData.noPlatform = true; g.add(c); return c; }, put = (c, i, k) => c.setMatrixAt(i, at.makeTranslation(0, STORY(k), 0)), solidOne = m => { m.userData.ref = { type: 'townWall', m }; out.T.push(m); };
    const [wall, trim, flat, glass] = storyCopy(w, d, glassy).parts.map(p => p.g), outer = crowd(wall, front, n), full = crowd(trim, own('trim', M.trim), n), plain = crowd(flat, full.material, n), pane = crowd(glass, own('glass', M.glass), n); solidOne(outer); pane.renderOrder = 3; for (const c of [full, plain, pane]) c.raycast = () => {};
    const shells = [], TINT = [0xffffff, 0xf3e6d2, 0xdfe8ea, 0xe6ecdc, 0xf2dfd8], c = new T3.Color(), kindOf = k => (seed + k * 7 + (k >> 2)) % 4;
    for (const odd of [true, false]) { const copy = shellCopy(w, d, office, odd), mine = []; for (let k = 1; k <= n; k++) if (k % 2 === (odd ? 1 : 0)) mine.push(k); if (!mine.length) continue; const s = crowd(copy.parts[0].g, own('inside', M.inside), mine.length); mine.forEach((k, i) => { put(s, i, k); s.setColorAt(i, c.setHex(TINT[(seed + k * 3) % 5])); }); solidOne(s); shells.push(s); }
    const add = (list, y) => { for (const o of list) out.O.push(Object.assign({}, o, { x: x + o.x, z: z + o.z, y0: o.y0 + y, y1: o.y1 + y }, o.room ? { room: [x + o.room[0], z + o.room[1]] } : null)); };
    for (let k = 1; k <= n; k++) { put(outer, k - 1, k); put(pane, k - 1, k); add(shellCopy(w, d, office, k % 2 === 1).O, STORY(k)); add(roomCopy(w, d, office, kindOf(k)).O, STORY(k)); }
    // walls that stand in the same place on every floor are one solid from bottom to top
    const S = (bx, bz, hx, hz, y0, y1) => out.O.push({ type: 'townWall', x: x + bx, z: z + bz, hx, hz, y0, y1 }), low = STORY(1), side = (bz, half) => { S((-W - half) / 2, bz, (W - half) / 2, TH / 2, 0, h); S((W + half) / 2, bz, (W - half) / 2, TH / 2, 0, h); S(0, bz, half, TH / 2, 2.75, h); };
    side(D - TH / 2, 1.6); side(-D + TH / 2, .85); for (const s of [-1, 1]) S(s * (W - TH / 2), 0, TH / 2, D, 0, h); S(P.lx, P.lz, 1.05, 1.05, 0, h); S((-W + TH - q - .8) / 2, cz, (W - TH - q - .8) / 2, .07, low, h - .3); S(0, cz, q - .8, .07, low, h - .3); S((W - TH + q + .8) / 2, cz, (W - TH - q - .8) / 2, .07, low, h - .3); S(0, (cz + D - TH) / 2, .07, (D - TH - cz) / 2, low, h - .3);
    let last = ''; const live = new Map();
    out.show = (y, close, inside, reach) => {
      const cur = Math.max(0, Math.min(n, Math.floor((y - .1) / FLAT))), key = (close ? 1 : 0) + ':' + (inside ? 1 : 0) + ':' + cur + ':' + reach; if (key === last) return false; const was = last[0]; last = key; g.visible = close;
      if (close) { let a = 0, b = 0; for (let k = 1; k <= n; k++) Math.abs(k - cur) <= reach + 1 ? put(full, a++, k) : put(plain, b++, k); full.count = a; plain.count = b; full.instanceMatrix.needsUpdate = plain.instanceMatrix.needsUpdate = true; }
      const want = new Set(); if (close && inside) for (let k = Math.max(1, cur - reach); k <= Math.min(n, cur + reach); k++) want.add(k);
      for (const [k, m] of live) if (!want.has(k)) { for (const q of m) g.remove(q); live.delete(k); }
      for (const k of want) if (!live.has(k)) { const m = [shellCopy(w, d, office, k % 2 === 1).parts[1].g, roomCopy(w, d, office, kindOf(k)).parts[0].g].map(geo => { const q = new T3.Mesh(geo, M.inside); q.position.y = STORY(k); q.receiveShadow = true; q.userData.noPlatform = true; g.add(q); return q; }); live.set(k, m); }
      return was !== key[0];
    };
    out.drop = () => { for (const c of [outer, full, plain, pane, ...shells]) c.dispose(); }; g.updateMatrixWorld(true); return out;
  }
  // A ladder on the outside wall, h metres high.
  const ladder = (h, parent, x, y, z) => { const p = []; for (const s of [-1, 1]) p.push(part(box(.08, h + 1, .08), 0x3f474c, [0, (h + 1) / 2, s * .32])); for (let i = .3; i < h + .8; i += .4) p.push(part(box(.05, .05, .6), 0x7b8489, [0, i, 0])); const m = new T3.Mesh(merge(p), M.trim); m.position.set(x, y, z); parent.add(m); return m; };
  const init = hooks => { G = hooks; if (!root.parent) hooks.scene.add(root); };
  function build(hooks) { G = hooks; G.scene.add(root); buildRoads(); buildTown(); }
  const REACH = { low: { detail: 60, inside: 32, car: 150, small: 110, large: 230 }, balanced: { detail: 85, inside: 38, car: 210, small: 160, large: 300 }, high: { detail: 135, inside: 50, car: 280, small: 260, large: 460 } };
  // Village props, bushes, rocks and huts are drawn only within a distance that suits the quality setting.
  function watch(scene, skip, far) {
    const b = new T3.Box3(), size = new T3.Vector3(), mid = new T3.Vector3();
    for (const o of scene.children) {
      if (skip.has(o) || far.has(o) || o === root || o.isLight || o.isInstancedMesh || o.isPoints || !o.visible || o.renderOrder) continue;
      b.setFromObject(o); if (b.isEmpty()) continue; b.getSize(size); b.getCenter(mid);
      if (Math.max(size.x, size.z) > 40 || Math.hypot(mid.x, mid.z) > EDGE + 20) continue;
      near.push({ m: o, x: mid.x, z: mid.z, far: Math.max(size.x, size.y, size.z) > 5 ? 'large' : 'small' });
    }
  }
  let lastX = 1e9, lastZ = 0, lastQ = '';
  function update(p, quality) { if (Math.hypot(p.x - lastX, p.z - lastZ) < 3 && quality === lastQ) return; lastX = p.x; lastZ = p.z; lastQ = quality; const q = REACH[quality] || REACH.balanced; for (const n of near) n.m.visible = Math.hypot(p.x - n.x, p.z - n.z) < q[n.far]; }

  window.CI = { car, init, homeCopy, towerCopy, roofCopy, floorsOf, STORY, placeCopy, ladder, M, model, PAINT, LAND, EDGE, HILLS, TOWN, TOWN_TREES, HOMES, SHOP, FUEL, PLAZA, PLAY, JOINTS, ROADS, hill, taken, inTown, paved, onPier, roadGap, near, carReach: () => (REACH[lastQ] || REACH.balanced).car, build, update, watch, refresh: () => { lastX = 1e9; }, makeFlood, root };
})();
