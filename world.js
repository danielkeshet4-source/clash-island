// CLASH ISLAND world art: detailed procedural models, textures, forest LOD, arena world and debris physics.
(() => {
  'use strict';
  const T3 = THREE, TAU = Math.PI * 2;

  // Seeded random so every player builds exactly the same island.
  const rng = seed => () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const lin = hex => new T3.Color(hex).convertSRGBToLinear();
  const V = (x, y, z) => new T3.Vector3(x, y, z);

  // ---------- geometry helpers ----------
  const dummy = new T3.Object3D();
  // part(geometry, color, position, rotation, scale, shade) -> entry for merge()
  const part = (g, c, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], shade = 0) => ({ g, c, p, r, s, shade });
  function merge(parts) {
    const pos = [], nor = [], col = [], uv = [];
    const nm = new T3.Matrix3(), v = new T3.Vector3(), n = new T3.Vector3();
    for (const q of parts) {
      const g = q.g.index ? q.g.toNonIndexed() : q.g;
      dummy.position.set(...q.p); dummy.rotation.set(...q.r); dummy.scale.set(...q.s); dummy.updateMatrix();
      nm.getNormalMatrix(dummy.matrix);
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = lin(q.c);
      let lo = Infinity, hi = -Infinity;
      if (q.shade) for (let i = 0; i < P.count; i++) { const y = P.getY(i); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i);
        const k = q.shade ? 1 - q.shade + q.shade * 1.6 * (v.y - lo) / (hi - lo || 1) : 1;
        v.applyMatrix4(dummy.matrix); pos.push(v.x, v.y, v.z);
        n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(n.x, n.y, n.z);
        col.push(base.r * k, base.g * k, base.b * k);
        uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      }
    }
    const out = new T3.BufferGeometry();
    out.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new T3.Float32BufferAttribute(col, 3));
    out.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2));
    out.computeBoundingSphere();
    return out;
  }
  // Organic lumpy sphere (leaf clumps, rocks, bushes).
  function lump(radius, detail, rough, seed) {
    const g = new T3.IcosahedronGeometry(radius, detail);
    const P = g.attributes.position, v = new T3.Vector3();
    const R = rng(seed), a = R() * 9, b = R() * 9, c = R() * 9;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      const d = v.clone().normalize();
      const k = 1 + rough * (Math.sin(d.x * 4.3 + a) * Math.sin(d.y * 3.7 + b) + Math.sin(d.z * 5.1 + c) * .7 + Math.sin((d.x + d.z) * 9 + a) * .35);
      v.multiplyScalar(k); P.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }
  const box = (w, h, d) => new T3.BoxGeometry(w, h, d);
  const cyl = (a, b, h, s = 8, open = false) => new T3.CylinderGeometry(a, b, h, s, 1, open);
  const cone = (r, h, s = 8) => new T3.ConeGeometry(r, h, s);

  // ---------- canvas textures ----------
  function canvasTex(size, draw, rx = 1, ry = 1) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    draw(c.getContext('2d'), size, rng(size * 7 + rx));
    const t = new T3.CanvasTexture(c);
    t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
    return t;
  }
  // Textures are light greys so they multiply with each material's own colour.
  const speckle = (x, s, R, n, lo, hi, w, h) => {
    for (let i = 0; i < n; i++) { const v = lo + R() * (hi - lo) | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(R() * s, R() * s, w * (.5 + R()), h * (.5 + R())); }
  };
  const textures = {
    planks: () => canvasTex(128, (x, s, R) => {
      x.fillStyle = '#e6e6e6'; x.fillRect(0, 0, s, s); speckle(x, s, R, 500, 175, 255, 14, 1);
      x.fillStyle = '#6a6a6a'; for (let y = 0; y < s; y += 32) { x.fillRect(0, y, s, 2); x.fillRect(R() * s, y, 2, 32); }
    }),
    bark: () => canvasTex(128, (x, s, R) => {
      x.fillStyle = '#d0d0d0'; x.fillRect(0, 0, s, s);
      for (let i = 0; i < 260; i++) { const v = 90 + R() * 165 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(R() * s, R() * s, 2 + R() * 3, 8 + R() * 30); }
    }, 3, 4),
    thatch: () => canvasTex(256, (x, s, R) => {
      x.fillStyle = '#cfcfcf'; x.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 32) for (let i = 0; i < 200; i++) { const v = 130 + R() * 125 | 0; x.strokeStyle = `rgb(${v},${v},${v})`; x.beginPath(); const px = R() * s; x.moveTo(px, y); x.lineTo(px + (R() - .5) * 8, y + 22 + R() * 12); x.stroke(); }
      x.fillStyle = '#777'; for (let y = 0; y < s; y += 32) x.fillRect(0, y, s, 3);
    }, 8, 2),
    stone: () => canvasTex(128, (x, s, R) => { x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, s, s); speckle(x, s, R, 900, 150, 255, 4, 4); }, 2, 2),
    plaster: () => canvasTex(128, (x, s, R) => { x.fillStyle = '#ececec'; x.fillRect(0, 0, s, s); speckle(x, s, R, 1300, 200, 255, 3, 3); }, 8, 1),
    grass: () => canvasTex(256, (x, s, R) => {
      x.fillStyle = '#dcdcdc'; x.fillRect(0, 0, s, s);
      for (let i = 0; i < 3200; i++) { const v = 165 + R() * 90 | 0; x.strokeStyle = `rgb(${v},${v},${v})`; const px = R() * s, py = R() * s; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (R() - .5) * 4, py - 3 - R() * 6); x.stroke(); }
    })
  };

  // Wind for foliage, plus grass bending away from the player.
  const windUniforms = { uTime: { value: 0 }, uPlayer: { value: V(0, -100, 0) } };
  function windy(material, strength, bend = false) {
    material.onBeforeCompile = shader => {
      shader.uniforms.uTime = windUniforms.uTime; shader.uniforms.uPlayer = windUniforms.uPlayer;
      shader.vertexShader = 'uniform float uTime;\nuniform vec3 uPlayer;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz;
        #else
          vec3 root = modelMatrix[3].xyz;
        #endif
        float sway = sin(uTime*1.7 + root.x*.13 + root.z*.17 + position.y*.9);
        float flex = ${bend ? 'clamp(position.y,0.,1.5)' : '1.0'};
        transformed.x += sway*${strength.toFixed(3)}*flex;
        transformed.z += cos(uTime*1.3 + root.x*.11)*${(strength * .6).toFixed(3)}*flex;
        ${bend ? `vec2 away = root.xz - uPlayer.xz; float near = clamp(1.0 - length(away)/2.2, 0.0, 1.0)*step(abs(uPlayer.y-root.y),2.5);
        transformed.xz += normalize(away+vec2(.001))*near*flex*1.1; transformed.y -= near*flex*.45;` : ''}`);
    };
    material.customProgramCacheKey = () => 'wind' + strength + bend;
    return material;
  }

  // ---------- trees ----------
  const LEAVES = [[0x4f9e3a, 0x6dba41, 0x3f8a37], [0x2f7350, 0x3b8a58, 0x265e46], [0x86b83c, 0xa9cc4a, 0x6f9e34]];
  // Crown spans roughly -1.4..1.6 radius units so it matches the walkable canopy.
  function crownGeometry(type, hi) {
    const C = LEAVES[type], R = rng(40 + type), parts = [];
    if (type === 1) { // pine: ragged stacked skirts
      const tiers = hi ? 6 : 3;
      for (let i = 0; i < tiers; i++) {
        const t = i / (tiers - 1), r = 1.05 - t * .7, g = cone(r, hi ? .95 : 1.5, hi ? 14 : 7);
        const P = g.attributes.position;
        for (let k = 0; k < P.count; k++) if (P.getY(k) < 0) { const j = .82 + R() * .34; P.setXYZ(k, P.getX(k) * j, P.getY(k) - R() * .16, P.getZ(k) * j); }
        g.computeVertexNormals();
        parts.push(part(g, C[i % 3], [0, -.6 + t * 1.85, 0], [0, i * 1.3, 0], [1, 1, 1], .28));
      }
    } else { // broadleaf: clusters of leaf clumps
      const spots = hi ? [[0, .15, 0, 1.05], [.72, -.18, .2, .66], [-.68, -.1, .34, .7], [.1, -.22, -.76, .68], [-.3, .72, -.3, .72], [.45, .7, .28, .62], [0, 1.05, 0, .55], [.3, -.6, .55, .55], [-.5, -.62, -.42, .56]] : [[0, .15, 0, 1.12], [-.35, .75, .1, .75], [.35, -.55, .1, .8]];
      spots.forEach(([px, py, pz, r], i) => parts.push(part(lump(r, hi ? 1 : 0, .13, i + type * 20), C[i % 3], [px, py, pz], [R(), R() * 6, R()], [1, .86, 1], .3)));
      if (hi) for (let i = 0; i < 46; i++) { // loose leaf sprigs break up the outline
        const a = R() * TAU, y = R() * 2 - .9, q = Math.sqrt(Math.max(.1, 1 - (y - .1) * (y - .1) * .7));
        parts.push(part(new T3.TetrahedronGeometry(.17), C[i % 3], [Math.cos(a) * q * 1.18, y * .95, Math.sin(a) * q * 1.18], [R() * 6, R() * 6, R() * 6], [1.3, .45, 1], 0));
      }
    }
    return merge(parts);
  }
  // Unit trunk: height 1 (from 0 to 1), radius multiplier 1.
  function trunkGeometry(type, hi) {
    const col = type === 2 ? 0xd9d5c6 : type === 1 ? 0x6b4329 : 0x80522f, seg = hi ? 10 : 6, parts = [];
    parts.push(part(cyl(.34, .62, 1, seg, true), col, [0, .5, 0], [0, 0, 0], [1, 1, 1], .18));
    if (hi) {
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; parts.push(part(cone(.24, .09, 5), col, [Math.cos(a) * .55, .035, Math.sin(a) * .55], [Math.sin(a) * .5, 0, -Math.cos(a) * .5], [1.4, 1, 1.4])); }
      for (let i = 0; i < 4; i++) { const a = i * 1.9; parts.push(part(cyl(.05, .14, .22, 5), col, [Math.cos(a) * .55, .5 + i * .07, Math.sin(a) * .55], [Math.sin(a) * .9, 0, -Math.cos(a) * .9], [1, 1, 1])); }
      if (type === 2) for (let i = 0; i < 14; i++) { const a = i * 2.4, y = .06 + i * .045, r = .62 - .28 * y; parts.push(part(box(.22, .008, .05), 0x3a352e, [Math.sin(a) * r, y, Math.cos(a) * r], [0, a, 0])); }
    }
    return merge(parts);
  }

  // Trees are grouped in map cells; each cell swaps between a detailed and a light model.
  function forest(scene, trees, climbable) {
    const leafMat = windy(new T3.MeshLambertMaterial({ vertexColors: true }), .055);
    const barkMat = new T3.MeshLambertMaterial({ vertexColors: true });
    const cells = new Map(), CELL = 120, gone = new T3.Matrix4().makeScale(0, 0, 0);
    for (const t of trees) {
      const k = Math.floor(t.x / CELL) + ',' + Math.floor(t.z / CELL) + ',' + t.type;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(t);
    }
    const geo = [0, 1, 2].map(type => ({ hi: [trunkGeometry(type, true), crownGeometry(type, true)], lo: [trunkGeometry(type, false), crownGeometry(type, false)] }));
    const chunks = [];
    for (const list of cells.values()) {
      const type = list[0].type;
      const cx = list.reduce((a, t) => a + t.x, 0) / list.length, cz = list.reduce((a, t) => a + t.z, 0) / list.length;
      const radius = Math.max(...list.map(t => Math.hypot(t.x - cx, t.z - cz))) + 14;
      const chunk = { x: cx, z: cz, radius, hi: [], lo: [] };
      for (const level of ['hi', 'lo']) geo[type][level].forEach((base, isCrown) => {
        const g = base.clone(); g.boundingSphere = new T3.Sphere(V(cx, 16, cz), radius + 20);
        const m = new T3.InstancedMesh(g, isCrown ? leafMat : barkMat, list.length);
        list.forEach((t, i) => {
          if (isCrown) { dummy.position.set(t.x, t.h * .72, t.z); dummy.rotation.set(0, t.spin, 0); dummy.scale.set(t.rad, t.rad, t.rad); }
          else { dummy.position.set(t.x, 0, t.z); dummy.rotation.set(0, t.spin, 0); dummy.scale.set(t.tw, t.h * .82, t.tw); }
          dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); (t.parts = t.parts || []).push({ m, i, at: dummy.matrix.clone() });
        });
        m.instanceMatrix.needsUpdate = true; m.visible = level === 'lo';
        scene.add(m); chunk[level].push(m);
      });
      chunks.push(chunk);
    }
    return {
      meshes: chunks.flatMap(c => [...c.hi, ...c.lo]),
      // Take one tree out of the crowd (or put it back), and build a loose copy that can fall over.
      show(t, on) { for (const q of t.parts) { q.m.setMatrixAt(q.i, on ? q.at : gone); q.m.instanceMatrix.needsUpdate = true; } },
      loose(t) {
        const g = new T3.Group(), parts = geo[t.type].hi, trunk = new T3.Mesh(parts[0], barkMat), crown = new T3.Mesh(parts[1], leafMat);
        trunk.scale.set(t.tw, t.h * .82, t.tw); crown.position.y = t.h * .72; crown.scale.setScalar(t.rad); trunk.rotation.y = crown.rotation.y = t.spin;
        g.add(trunk, crown); g.position.set(t.x, 0, t.z); return g;
      },
      update(p, near) {
        for (const c of chunks) {
          const close = Math.hypot(p.x - c.x, p.z - c.z) < c.radius + near;
          for (const m of c.hi) m.visible = close;
          for (const m of c.lo) m.visible = !close;
        }
      },
    };
  }
  // The few climbable trees are separate meshes so they can be chopped down.
  function heroTree(type, height) {
    const g = new T3.Group();
    const trunk = new T3.Mesh(trunkGeometry(type, true), new T3.MeshLambertMaterial({ vertexColors: true })); trunk.scale.set(1.3, height, 1.3); g.add(trunk);
    const crown = new T3.Mesh(crownGeometry(type, true), windy(new T3.MeshLambertMaterial({ vertexColors: true }), .055)); crown.position.y = 14.6; crown.scale.setScalar(3.8); g.add(crown);
    return g;
  }
  function mountainGeometry(radius, height, seed) {
    const g = new T3.ConeGeometry(radius, height, 40, 14, true).toNonIndexed(), P = g.attributes.position, R = rng(seed), o = R() * 9;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), t = y / height + .5, a = Math.atan2(x, z);
      const k = 1 + (Math.sin(a * 5 + o) * .16 + Math.sin(a * 11 + t * 9 + o) * .09 + Math.sin(a * 23 - t * 17) * .045) * (1 - t * .7);
      P.setXYZ(i, x * k, y + Math.sin(a * 9 + o + t * 6) * height * .025 * (t < .98 && t > .05 ? 1 : 0), z * k);
    }
    g.computeVertexNormals();
    const col = [], snow = lin(0xf4f7fb), rock = lin(0x71879a), dark = lin(0x586a7c), green = lin(0x4f8146);
    for (let i = 0; i < P.count; i += 3) {
      const t = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3 / height + .5, n = R();
      const c = t > .68 + n * .1 ? snow : t < .2 + n * .12 ? green : n > .5 ? rock : dark;
      for (let j = 0; j < 3; j++) col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new T3.Float32BufferAttribute(col, 3));
    return g;
  }

  // ---------- small scenery ----------
  function rockGeometry(seed) {
    const g = lump(1, 2, .16, seed);
    const flat = g.index ? g.toNonIndexed() : g; flat.computeVertexNormals();
    const P = flat.attributes.position, N = flat.attributes.normal, col = [], R = rng(seed + 5);
    const stone = lin(0x98a09c), dark = lin(0x6e7673), moss = lin(0x6c9440);
    for (let i = 0; i < P.count; i += 3) {
      const up = (N.getY(i) + N.getY(i + 1) + N.getY(i + 2)) / 3, c = (up > .72 && R() > .2) ? moss : R() > .5 ? stone : dark;
      const k = .9 + R() * .2;
      for (let j = 0; j < 3; j++) col.push(c.r * k, c.g * k, c.b * k);
    }
    flat.setAttribute('color', new T3.Float32BufferAttribute(col, 3));
    return flat;
  }
  function bushGeometry(seed) {
    const R = rng(seed), parts = [part(lump(.82, 1, .16, seed), 0x549c3a, [0, 0, 0], [0, 0, 0], [1, 1, 1], .3)];
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + R(); parts.push(part(lump(.5, 1, .14, seed + i), i % 2 ? 0x6fb53f : 0x46883a, [Math.cos(a) * .62, -.12 + R() * .4, Math.sin(a) * .62], [R(), R(), R()], [1, 1, 1], .3)); }
    for (let i = 0; i < 26; i++) { const a = R() * TAU, y = R() * 1.6 - .6, q = Math.sqrt(Math.max(.1, 1 - y * y * .6)); parts.push(part(new T3.TetrahedronGeometry(.14), i % 3 ? 0x86c247 : 0x3f7f34, [Math.cos(a) * q * 1.04, y * .8, Math.sin(a) * q * 1.04], [R() * 6, R() * 6, R() * 6], [1.3, .5, 1])); }
    return merge(parts);
  }
  function bladeCluster(blades, height, spread, seed, colors) {
    const R = rng(seed), parts = [];
    for (let i = 0; i < blades; i++) {
      const h = height * (.55 + R() * .55), g = cone(.045, h, 3); g.translate(0, h / 2, 0);
      parts.push(part(g, colors[i % colors.length], [(R() - .5) * spread, 0, (R() - .5) * spread], [(R() - .5) * .7, R() * 3, (R() - .5) * .7], [1, 1, .35], .35));
    }
    return merge(parts);
  }
  function fernGeometry() {
    const parts = [], R = rng(91);
    for (let f = 0; f < 7; f++) {
      const a = f / 7 * TAU + R() * .3;
      for (let i = 1; i < 8; i++) {
        const t = i / 8, x = Math.cos(a) * t * 1.15, z = Math.sin(a) * t * 1.15, y = .1 + Math.sin(t * 2.5) * .62;
        for (const side of [-1, 1]) parts.push(part(cone(.075 * (1 - t * .55), .42 * (1 - t * .5), 3), f % 2 ? 0x5aa83c : 0x3f8c38,
          [x - Math.sin(a) * side * .13, y, z + Math.cos(a) * side * .13], [side * Math.cos(a) * 1.35, 0, side * Math.sin(a) * 1.35], [1, 1, .25]));
        parts.push(part(box(.035, .035, .18), 0x4d7a2c, [x, y, z], [0, Math.PI / 2 - a, 0]));
      }
    }
    return merge(parts);
  }
  // Grass tufts and flowers, shown only around the player.
  function meadow(scene, spots) {
    const mat = windy(new T3.MeshLambertMaterial({ vertexColors: true }), .09, true);
    const tuft = bladeCluster(11, .62, .55, 7, [0x86c94a, 0x6fb53e, 0xa4d657]);
    const flower = c => merge([
      part(cyl(.015, .02, .46, 4), 0x4e8f34, [0, .23, 0]),
      ...[0, 1, 2, 3, 4].map(i => part(new T3.SphereGeometry(.07, 5, 3), c, [Math.cos(i * 1.257) * .08, .47, Math.sin(i * 1.257) * .08], [0, 0, 0], [1, .45, 1])),
      part(new T3.SphereGeometry(.045, 5, 3), 0xffd23f, [0, .49, 0])
    ]);
    const kinds = [tuft, flower(0xff7bac), flower(0xfff2f2), flower(0xb58cff), fernGeometry()];
    const cells = new Map(), CELL = 32;
    for (const s of spots) {
      const k = Math.floor(s.x / CELL) + ',' + Math.floor(s.z / CELL) + ',' + s.kind;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(s);
    }
    const meshes = [];
    for (const [key, list] of cells) {
      const [ix, iz, kind] = key.split(',').map(Number), cx = (ix + .5) * CELL, cz = (iz + .5) * CELL;
      const g = kinds[kind].clone(); g.boundingSphere = new T3.Sphere(V(cx, 0, cz), CELL);
      const m = new T3.InstancedMesh(g, mat, list.length);
      list.forEach((s, i) => { dummy.position.set(s.x, s.y, s.z); dummy.rotation.set(0, s.spin, 0); dummy.scale.setScalar(s.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
      m.instanceMatrix.needsUpdate = true; m.visible = false; m.userData.cx = cx; m.userData.cz = cz;
      scene.add(m); meshes.push(m);
    }
    return { meshes, update(p, range) { for (const m of meshes) m.visible = range > 0 && Math.hypot(p.x - m.userData.cx, p.z - m.userData.cz) < range; } };
  }

  // ---------- houses ----------
  const HOUSE_STYLES = [
    { beam: 0x8a5a32, stone: 0x9b9a92, roof: [0xc4924a, 0xd9ad62], shutter: 0x3f7f8c, trim: 0xe8c48a },
    { beam: 0x5b3b24, stone: 0x857f76, roof: [0x7c5a38, 0x96704a], shutter: 0x9c3f36, trim: 0xc79a68 },
    { beam: 0x4f4a45, stone: 0x6f7476, roof: [0x4e4a47, 0x65605c], shutter: 0x3f6b4f, trim: 0xb8b2a8 },
    { beam: 0x84592f, stone: 0xa89f8a, roof: [0x86653c, 0xa9824f], shutter: 0x7a4c9e, trim: 0xf0d39a }
  ];
  const roofRadius = t => 4.25 * Math.cos(t * Math.PI / 2 * .96) + t * t * .22; // t: 0 eave, 1 peak
  const roofHeight = t => 3.05 + 4.46 * t;
  function roofGeometry(scale) {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new T3.Vector2((i === 12 ? .02 : roofRadius(t)) * scale, roofHeight(t) * scale)); }
    return new T3.LatheGeometry(pts, 40);
  }
  const houseCache = new Map();
  // All decorations for one cottage as a single mesh (front door faces +z).
  function houseGeometry(style) {
    if (houseCache.has(style)) return houseCache.get(style);
    const S = HOUSE_STYLES[style], R = rng(300 + style), parts = [];
    const wallR = y => 3.9 - .3 * (y / 3.2);
    const around = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
    const doorway = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < .5;
    // stone foundation blocks
    for (let row = 0; row < 3; row++) for (let i = 0; i < 40; i++) {
      const a = (i + (row % 2) * .5) / 40 * TAU; if (doorway(a)) continue;
      parts.push(part(box(.56 + R() * .06, .25, .22), R() > .5 ? S.stone : 0x7d7b74, around(a, wallR(row * .27) + .05, .13 + row * .26), [0, a, 0], [1, .9 + R() * .15, 1 + R() * .5]));
    }
    // timber frame: posts, top and middle rails, braces
    for (let i = 0; i < 14; i++) {
      const a = (i + .5) / 14 * TAU; if (doorway(a)) continue;
      parts.push(part(box(.2, 2.6, .16), S.beam, around(a, wallR(1.95) + .04, 1.95), [-.09, a, 0, ]));
      const mid = a + Math.PI / 14;
      if (!doorway(mid)) {
        parts.push(part(box(1.72, .17, .12), S.beam, around(mid, wallR(3.08) + .03, 3.06), [0, mid, 0]));
        parts.push(part(box(1.72, .1, .1), S.beam, around(mid, wallR(1.35) + .03, 1.33), [0, mid, 0]));
        if (i % 2) parts.push(part(box(.12, 1.9, .08), S.beam, around(mid, wallR(2.2) + .02, 2.2), [0, mid, .72]));
      }
    }
    // windows with frames, shutters, glowing panes and flower boxes
    for (const a of [-.78, .78, -1.85, 1.85, Math.PI]) {
      const r = wallR(2.05) + .08, at = (dx, y, out = 0) => [Math.sin(a) * (r + out) + Math.cos(a) * dx, y, Math.cos(a) * (r + out) - Math.sin(a) * dx];
      parts.push(part(box(.86, .96, .1), S.trim, at(0, 2.08), [0, a, 0]));
      parts.push(part(box(.68, .78, .06), 0xffd98a, at(0, 2.08, .05), [0, a, 0], [1, 1, 1], .35));
      parts.push(part(box(.06, .8, .05), S.beam, at(0, 2.08, .09), [0, a, 0]), part(box(.7, .06, .05), S.beam, at(0, 2.08, .09), [0, a, 0]));
      for (const side of [-1, 1]) {
        parts.push(part(box(.34, .96, .08), S.shutter, at(side * .65, 2.08, .02), [0, a, 0]));
        for (let k = 0; k < 4; k++) parts.push(part(box(.28, .05, .05), S.trim, at(side * .65, 1.75 + k * .22, .06), [0, a, 0]));
      }
      parts.push(part(box(1, .22, .3), S.beam, at(0, 1.47, .14), [0, a, 0]));
      for (let k = 0; k < 7; k++) parts.push(part(new T3.IcosahedronGeometry(.11, 0), k % 2 ? 0x5fae3e : [0xff6b8f, 0xffd23f, 0xb58cff][k % 3], at((k - 3) * .135, 1.64 + (k % 2) * .05, .17), [R(), R(), R()]));
    }
    // overlapping roof shingles
    for (let row = 0; row < 13; row++) {
      const t = row / 14, r = roofRadius(t), n = Math.max(10, Math.round(r * 13));
      const dr = roofRadius(t + .05) - r, tilt = Math.atan2(dr, 4.46 * .05);
      for (let i = 0; i < n; i++) {
        const a = (i + (row % 2) * .5) / n * TAU;
        dummy.position.set(0, 0, 0);
        const e = new T3.Euler(tilt, a, 0, 'YXZ'), q = new T3.Quaternion().setFromEuler(e), xyz = new T3.Euler().setFromQuaternion(q);
        parts.push(part(box(TAU * r / n * .93, .42 + R() * .1, .075), S.roof[(i + row) % 2], around(a, r + .06, roofHeight(t) + .16), [xyz.x, xyz.y, xyz.z]));
      }
    }
    parts.push(part(cone(.38, .7, 10), S.beam, [0, 7.72, 0]), part(new T3.SphereGeometry(.13, 8, 6), 0xe7bd55, [0, 8.12, 0]));
    // eave ring and rafters
    parts.push(part(new T3.TorusGeometry(4.2, .1, 6, 48), S.beam, [0, 3.07, 0], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; parts.push(part(box(.13, .13, .75), S.beam, around(a, 3.95, 3.02), [0, a, 0])); }
    // brick chimney
    for (let row = 0; row < 9; row++) for (let side = 0; side < 4; side++) {
      const a = side * Math.PI / 2 + (row % 2) * .001;
      parts.push(part(box(.6, .2, .14), row % 2 ? 0xa85a44 : 0x8e4a3a, [2.35 + Math.sin(a) * .25, 4.5 + row * .22, -1.3 + Math.cos(a) * .25], [0, a, 0]));
    }
    parts.push(part(box(.82, .16, .82), S.stone, [2.35, 6.52, -1.3]));
    // porch awning, posts, step and welcome mat
    parts.push(part(box(3.9, .14, 1.25), S.roof[0], [0, 3.28, 4.15], [.3, 0, 0]));
    for (let i = 0; i < 9; i++) parts.push(part(box(.4, .09, 1.3), S.roof[1], [-1.74 + i * .435, 3.37, 4.15], [.3, 0, 0]));
    for (const side of [-1, 1]) parts.push(part(box(.14, 3.1, .14), S.beam, [side * 1.82, 1.55, 4.62]), part(box(.3, .18, .3), S.stone, [side * 1.82, .09, 4.62]), part(box(.1, .72, .1), S.beam, [side * 1.62, 2.85, 4.36], [.75, 0, 0]));
    parts.push(part(box(3.3, .14, .9), S.stone, [0, .07, 4.25]), part(box(1.3, .04, .55), 0x9c3f36, [0, .16, 4.2]));
    // barrel, crate and stacked firewood by the walls
    const barrel = around(1.32, 4.25, .5);
    parts.push(part(cyl(.34, .34, 1, 12), 0x8a5a32, barrel), part(cyl(.375, .375, .07, 12), 0x3b3f42, [barrel[0], .75, barrel[2]]), part(cyl(.375, .375, .07, 12), 0x3b3f42, [barrel[0], .25, barrel[2]]));
    const crate = around(-1.34, 4.3, .34);
    parts.push(part(box(.68, .68, .68), 0xc08a4a, crate, [0, -1.34, 0]), part(box(.74, .09, .74), S.beam, [crate[0], .64, crate[2]], [0, -1.34, 0]));
    for (let row = 0; row < 3; row++) for (let i = 0; i < 5 - row; i++) { const p = around(2.45, 4.16, .13 + row * .22); parts.push(part(cyl(.12, .12, .7, 7), i % 2 ? 0x8a5a32 : 0x9c6a3e, [p[0] + Math.cos(2.45) * (i - (4 - row) / 2) * .25, p[1], p[2] - Math.sin(2.45) * (i - (4 - row) / 2) * .25], [Math.PI / 2, 0, -2.45])); }
    // interior furniture
    parts.push(part(cyl(.75, .75, .1, 16), 0xa8733f, [-1.2, .95, -1.2]), part(cyl(.09, .2, .8, 8), S.beam, [-1.2, .52, -1.2]), part(cyl(1.45, 1.45, .02, 28), 0x9c3f36, [0, .2, 0]), part(cyl(1.15, 1.15, .02, 28), S.trim, [0, .215, 0]));
    for (const [x, z] of [[-2.1, -.7], [-.5, -1.9]]) parts.push(part(cyl(.28, .28, .12, 10), 0x8a5a32, [x, .62, z]), part(cyl(.07, .12, .45, 6), S.beam, [x, .38, z]));
    parts.push(part(box(1.8, .1, .4), S.beam, [1.3, 1.9, -3.0], [0, -.42, 0]), part(box(1.8, .1, .4), S.beam, [1.3, 1.3, -3.0], [0, -.42, 0]));
    for (let i = 0; i < 6; i++) parts.push(part(cyl(.11, .13, .3, 8), [0x3f7f8c, 0xc4924a, 0x9c3f36][i % 3], [.65 + i * .26, 2.11, -3.24 + i * .116]));
    const g = merge(parts); houseCache.set(style, g); return g;
  }

  // ---------- the arena is its own world: a floating platform in deep space ----------
  function arenaWorld() {
    const world = new T3.Group(), R = rng(777), spin = [], bob = [];
    const add = (mesh, p, r) => { if (p) mesh.position.set(...p); if (r) mesh.rotation.set(...r); mesh.raycast = () => {}; world.add(mesh); return mesh; };
    const basic = (color, extra) => new T3.MeshBasicMaterial(Object.assign({ color, fog: false }, extra));
    const glow = (color, opacity) => basic(color, { transparent: true, opacity, blending: T3.AdditiveBlending, depthWrite: false, side: T3.DoubleSide });
    // gradient sky
    const sky = new T3.SphereGeometry(760, 32, 24), P = sky.attributes.position, col = [];
    const top = lin(0x05061a), mid = lin(0x3a1470), low = lin(0x0a2b66);
    for (let i = 0; i < P.count; i++) { const h = P.getY(i) / 760, c = h > .15 ? mid.clone().lerp(top, Math.min(1, (h - .15) * 1.8)) : mid.clone().lerp(low, Math.min(1, (.15 - h) * 2.2)); col.push(c.r, c.g, c.b); }
    sky.setAttribute('color', new T3.Float32BufferAttribute(col, 3));
    add(new T3.Mesh(sky, new T3.MeshBasicMaterial({ vertexColors: true, side: T3.BackSide, fog: false })));
    const stars = []; for (let i = 0; i < 1500; i++) { const y = R() * 2 - .7, a = R() * TAU, q = Math.sqrt(Math.max(0, 1 - y * y)); stars.push(Math.cos(a) * q * 720, Math.min(1, y) * 720, Math.sin(a) * q * 720); }
    const sg = new T3.BufferGeometry(); sg.setAttribute('position', new T3.Float32BufferAttribute(stars, 3));
    add(new T3.Points(sg, new T3.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, fog: false })));
    // ringed planet and moon
    add(new T3.Mesh(new T3.SphereGeometry(70, 40, 28), basic(0x6b3fd6)), [-190, 120, -360]);
    add(new T3.Mesh(new T3.SphereGeometry(80, 32, 24), glow(0x8a5cff, .22)), [-190, 120, -360]);
    for (const [r, tube, c, o] of [[108, 5, 0x39d9ff, .7], [124, 2, 0xffb85c, .8], [96, 1.4, 0xff6ad5, .6]]) add(new T3.Mesh(new T3.TorusGeometry(r, tube, 6, 100), glow(c, o)), [-190, 120, -360], [1.25, .25, 0]);
    add(new T3.Mesh(new T3.IcosahedronGeometry(26, 2), basic(0xffd9a0)), [230, 170, 300]);
    add(new T3.Mesh(new T3.SphereGeometry(36, 24, 16), glow(0xffa85c, .2)), [230, 170, 300]);
    // neon grid in the abyss
    const grid = new T3.GridHelper(1200, 80, 0xff3dbb, 0x2a3cff); grid.material.transparent = true; grid.material.opacity = .45; grid.material.fog = false; add(grid, [0, -90, 0]);
    // thick platform underside with thrusters
    const hull = new T3.MeshLambertMaterial({ color: 0x1a2340 }), trim = basic(0x29e7ff);
    add(new T3.Mesh(box(76, 3, 76), hull), [0, -2.1, 0]);
    add(new T3.Mesh(cyl(52, 22, 14, 4), hull), [0, -10.6, 0], [0, Math.PI / 4, 0]);
    for (const y of [-.9, -3.4]) for (const s of [-1, 1]) { add(new T3.Mesh(box(76.4, .18, .18), trim), [0, y, s * 38.1]); add(new T3.Mesh(box(.18, .18, 76.4), trim), [s * 38.1, y, 0]); }
    const flames = [];
    for (const x of [-24, 24]) for (const z of [-24, 24]) {
      add(new T3.Mesh(cyl(5, 6.5, 5, 14), hull), [x, -12, z]);
      add(new T3.Mesh(new T3.TorusGeometry(5.6, .35, 6, 28), trim), [x, -14.6, z], [Math.PI / 2, 0, 0]);
      flames.push(add(new T3.Mesh(cone(4.6, 24, 18), glow(0x3fc8ff, .35)), [x, -27, z], [Math.PI, 0, 0]));
    }
    // floating towers around the platform, merged into one mesh plus one window mesh
    const towers = [], lights = [];
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * TAU + R() * .1, d = 85 + R() * 120, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 7 + R() * 10, h = 20 + R() * 60, y = -55 + R() * 30;
      towers.push(part(box(w, h, w), i % 2 ? 0x1b2350 : 0x251a4a, [x, y + h / 2, z], [0, -a, 0]), part(cone(w * .7, w, 4), 0x141a38, [x, y - w / 2, z], [Math.PI, -a + Math.PI / 4, 0]));
      for (let k = 0; k < h / 4; k++) if (R() > .3) lights.push(part(box(w * 1.02, .55, w * (.2 + R() * .6)), [0x29e7ff, 0xff3dbb, 0xffc857][(i + k) % 3 === 0 ? (i % 3) : 0], [x, y + 2 + k * 4, z], [0, -a, 0]));
    }
    add(new T3.Mesh(merge(towers), new T3.MeshLambertMaterial({ vertexColors: true, fog: false })));
    add(new T3.Mesh(merge(lights), new T3.MeshBasicMaterial({ vertexColors: true, fog: false })));
    // drifting crystals and giant hologram rings
    for (let i = 0; i < 26; i++) {
      const a = R() * TAU, d = 52 + R() * 34, c = add(new T3.Mesh(new T3.OctahedronGeometry(1 + R() * 2.2), basic([0x29e7ff, 0xff3dbb, 0xffc857, 0x9b6bff][i % 4])), [Math.cos(a) * d, 2 + R() * 30, Math.sin(a) * d]);
      c.scale.y = 1.8; bob.push({ m: c, y: c.position.y, o: R() * 6 });
    }
    spin.push({ m: add(new T3.Mesh(new T3.TorusGeometry(56, .5, 6, 120), glow(0x29e7ff, .8)), [0, 26, 0], [Math.PI / 2, 0, 0]), s: .12 });
    spin.push({ m: add(new T3.Mesh(new T3.TorusGeometry(63, .25, 6, 6), glow(0xff3dbb, .9)), [0, 32, 0], [Math.PI / 2, 0, 0]), s: -.2 });
    const holo = add(new T3.Mesh(new T3.OctahedronGeometry(3.2), basic(0x29e7ff, { wireframe: true })), [0, 24, 0]); spin.push({ m: holo, s: .7, y: true });
    return {
      group: world,
      update(t, dt) {
        for (const s of spin) if (s.y) s.m.rotation.y += s.s * dt; else s.m.rotation.z += s.s * dt;
        for (const b of bob) { b.m.position.y = b.y + Math.sin(t * .8 + b.o) * 1.6; b.m.rotation.y += dt * .5; }
        for (let i = 0; i < flames.length; i++) flames[i].scale.set(1, .85 + Math.sin(t * 14 + i * 2) * .12, 1);
      }
    };
  }
  function arenaTextures() {
    const floor = canvasTex(256, (x, s, R) => {
      x.fillStyle = '#111a33'; x.fillRect(0, 0, s, s);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = R() * 14 | 0; x.fillStyle = `rgb(${22 + v},${34 + v},${66 + v})`; x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); x.fillStyle = '#4d5f94'; for (const [a, b] of [[7, 7], [55, 7], [7, 55], [55, 55]]) x.fillRect(i * 64 + a, j * 64 + b, 3, 3); }
      x.strokeStyle = '#2fd8f0'; x.lineWidth = 2; x.strokeRect(1, 1, s - 2, s - 2);
    }, 6, 6);
    const field = canvasTex(256, (x, s) => {
      x.clearRect(0, 0, s, s); x.strokeStyle = 'rgba(120,235,255,.9)'; x.lineWidth = 2;
      const r = 18, h = r * Math.sqrt(3);
      for (let cx = 0, i = 0; cx <= s + r; cx += r * 1.5, i++) for (let cy = i % 2 ? h / 2 : 0; cy <= s + h; cy += h) { x.beginPath(); for (let k = 0; k <= 6; k++) x[k ? 'lineTo' : 'moveTo'](cx + Math.cos(k * Math.PI / 3) * r, cy + Math.sin(k * Math.PI / 3) * r); x.stroke(); }
    }, 8, 1);
    floor.encoding = T3.sRGBEncoding;
    return { floor, field };
  }

  // ---------- debris physics: gravity, bouncing, spinning ----------
  function debris(scene, ground) {
    const MAX = 220, chunkMat = new T3.MeshLambertMaterial(), shellMat = new T3.MeshBasicMaterial({ color: 0xffc34d });
    const chunkGeo = box(1, 1, 1), shellGeo = cyl(.5, .5, 2, 6);
    const pool = [], live = [], falling = [];
    const R = Math.random;
    const spawn = (p, v, size, color, life, shell) => {
      if (live.length >= MAX) { const old = live.shift(); old.m.visible = false; pool.push(old); }
      const q = pool.pop() || { m: new T3.Mesh(chunkGeo, chunkMat.clone()), v: V(0, 0, 0), w: V(0, 0, 0) };
      if (!q.m.parent) { q.m.raycast = () => {}; scene.add(q.m); }
      q.m.geometry = shell ? shellGeo : chunkGeo; if (shell) q.m.material = shellMat; else { if (q.m.material === shellMat) q.m.material = chunkMat.clone(); q.m.material.color.set(color); }
      q.m.position.copy(p); q.m.scale.set(...size); q.m.visible = true;
      q.floor = ground(p.x, p.z, p.y + .5); q.v.copy(v); q.w.set((R() - .5) * 16, (R() - .5) * 16, (R() - .5) * 16); q.life = life; q.size = size; q.rest = false;
      live.push(q);
    };
    return {
      // wood/stone pieces flying out of something that broke
      shatter(p, color, count = 14, spread = 3, size = .28) {
        for (let i = 0; i < count; i++) spawn(
          V(p.x + (R() - .5) * spread * .5, p.y + R() * spread * .4, p.z + (R() - .5) * spread * .5),
          V((R() - .5) * spread * 2.4, 2 + R() * 6, (R() - .5) * spread * 2.4),
          [size * (.5 + R()), size * (.25 + R() * .5), size * (.7 + R() * 1.4)], color, 2.6 + R() * 1.5);
      },
      casing(p, right) {
        spawn(p, V(right.x * (2 + R()), 2.2 + R(), right.z * (2 + R())), [.035, .05, .035], 0, 1.4, true);
      },
      // a whole object tips over, hits the ground and bounces
      fell(object, fromX, fromZ) {
        const dir = V(object.position.x - fromX, 0, object.position.z - fromZ); if (dir.lengthSq() < .01) dir.set(1, 0, 0); dir.normalize();
        falling.push({ o: object, axis: V(dir.z, 0, -dir.x), base: object.quaternion.clone(), a: .05, w: .35, t: 0 });
      },
      update(dt) {
        for (let i = live.length - 1; i >= 0; i--) {
          const q = live[i]; q.life -= dt;
          if (q.life <= 0) { q.m.visible = false; live.splice(i, 1); pool.push(q); continue; }
          if (q.life < .5) { const k = q.life * 2; q.m.scale.set(q.size[0] * k, q.size[1] * k, q.size[2] * k); }
          if (q.rest) continue;
          q.v.y -= 22 * dt; q.m.position.addScaledVector(q.v, dt);
          q.m.rotation.x += q.w.x * dt; q.m.rotation.y += q.w.y * dt; q.m.rotation.z += q.w.z * dt;
          const g = q.floor + q.size[1] / 2;
          if (q.m.position.y < g) {
            q.m.position.y = g; q.v.y = -q.v.y * .42; q.v.x *= .68; q.v.z *= .68; q.w.multiplyScalar(.6);
            if (Math.abs(q.v.y) < .8) { q.rest = true; q.m.rotation.x = q.m.rotation.z = 0; }
          }
        }
        const turn = new T3.Quaternion();
        for (let i = falling.length - 1; i >= 0; i--) {
          const f = falling[i]; f.t += dt; f.w += Math.sin(Math.max(.1, f.a)) * 4.6 * dt; f.a += f.w * dt;
          if (f.a > 1.52) { f.a = 1.52; f.w = -f.w * .22; }
          f.o.quaternion.copy(turn.setFromAxisAngle(f.axis, f.a)).multiply(f.base);
          if (f.t > 3.2) f.o.position.y -= dt * 2;
          if (f.t > 4.6) { scene.remove(f.o); falling.splice(i, 1); }
        }
      },
      clear() {
        for (const q of live) { q.m.visible = false; pool.push(q); } live.length = 0;
        for (const f of falling) scene.remove(f.o); falling.length = 0;
      }
    };
  }

  window.CW = { trunkGeometry, crownGeometry, rng, lin, merge, part, lump, textures, forest, heroTree, mountainGeometry, windy, meadow, rockGeometry, bushGeometry, bladeCluster, fernGeometry, houseGeometry, roofGeometry, arenaWorld, arenaTextures, debris, windUniforms };
})();
