// Draws the big island around the player and lets one car drive on it.
{
  const $ = id => document.getElementById(id), T3 = THREE, B = BIG, C = CWCARS, { part, merge, lin, rng } = CW, PI = Math.PI, { clamp, mix, smooth } = B;
  const TOUCH = matchMedia('(pointer:coarse)').matches, CHUNK = 200;
  const LEVELS = { low: { name: 'חיסכון', view: 1, far: 1300, px: .8 }, mid: { name: 'רגיל', view: 2, far: 1900, px: 1.15 }, high: { name: 'יפה', view: 3, far: 2700, px: 1.6 } };
  let level = 'mid'; try { level = localStorage.getItem('bigQ') || (TOUCH ? 'mid' : 'high'); } catch (e) {} if (!LEVELS[level]) level = 'mid';
  const ren = new T3.WebGLRenderer({ canvas: $('view'), antialias: !TOUCH, powerPreference: 'high-performance' }); ren.outputEncoding = T3.sRGBEncoding;
  const scene = new T3.Scene(), cam = new T3.PerspectiveCamera(68, 1, .4, 6000), HAZE = lin(0xbfe0ee); scene.fog = new T3.Fog(HAZE, 300, 1900); scene.background = HAZE;
  scene.add(new T3.HemisphereLight(0xdff1ff, 0x8a9a68, .72)); const sun = new T3.DirectionalLight(0xfff1d6, .85); sun.position.set(-.5, .8, .35); scene.add(sun);
  const say = (t, s = 2.5) => { $('say').textContent = t; sayT = s; }; let sayT = 0;

  // ---------- which pieces of land are drawn in detail ----------
  const SIDE = 22, mask = new T3.DataTexture(new Uint8Array(SIDE * SIDE * 4), SIDE, SIDE, T3.RGBAFormat); mask.magFilter = mask.minFilter = T3.NearestFilter; mask.needsUpdate = true;
  const hideNear = (m, whole) => { m.onBeforeCompile = s => {
    s.uniforms.mask = { value: mask };
    if (whole) s.vertexShader = 'uniform sampler2D mask;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed *= 1. - step(.5, texture2D(mask, (instanceMatrix[3].xz + 2200.) / 4400.).r);');
    else { s.vertexShader = 'varying vec2 vXZ;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vXZ = position.xz;'); s.fragmentShader = 'uniform sampler2D mask; varying vec2 vXZ;\n' + s.fragmentShader.replace('void main() {', 'void main() {\n if (texture2D(mask, (vXZ + 2200.) / 4400.).r > .5) discard;'); }
  }; return m; };

  // ---------- land ----------
  const SAND = lin(0xe6d3a0), WET = lin(0xb39c6e), GRASS = lin(0x79b84c), LUSH = lin(0x558f3c), DRY = lin(0xa3b85c), ROCK = lin(0x8b8a82), TOWN = lin(0x8fb56a), col = new T3.Color();
  const forestAt = (x, z) => B.noise(x / 170 + 40, z / 170 + 9) * .7 + B.noise(x / 60, z / 60 + 30) * .3;
  function paint(x, z, h, slope) {
    const d = B.inland(x, z), n = B.noise(x / 60, z / 60); col.copy(GRASS).lerp(n > .5 ? LUSH : DRY, Math.abs(n - .5) * 1.1); const f = forestAt(x, z); if (f > .46 && d > 150) col.lerp(LUSH, smooth(.46, .62, f) * .7);
    if (x * x + z * z < 500 * 500) col.lerp(TOWN, .7); col.lerp(ROCK, smooth(.42, .75, slope)); if (d < 105) { col.lerp(SAND, smooth(105, 72, d + n * 16)); col.lerp(WET, smooth(16, 2, d)); } return col;
  }
  const landMat = new T3.MeshLambertMaterial({ vertexColors: true, map: CW.textures.grass() });
  function patch(x0, z0, size, n, material, skirt) {
    const v = [], c = [], u = [], ix = [], nor = [], s = size / n, W = n + 3, H = [];
    // One extra row all around, so the light meets smoothly where two squares touch.
    for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) H.push(B.height(x0 + i * s, z0 + j * s));
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const k = (j + 1) * W + i + 1, x = x0 + i * s, z = z0 + j * s, gx = (H[k + 1] - H[k - 1]) / (2 * s), gz = (H[k + W] - H[k - W]) / (2 * s), l = Math.hypot(gx, 1, gz), slope = Math.hypot(gx, gz); nor.push(-gx / l, 1 / l, -gz / l); v.push(x, H[k], z); paint(x, z, H[k], slope); c.push(col.r, col.g, col.b); u.push(x / 9, z / 9); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, d = a + n + 1; ix.push(a, d, b, b, d, d + 1); }
    if (skirt) { const rim = []; for (let i = 0; i < n; i++) rim.push(i); for (let j = 0; j < n; j++) rim.push(j * (n + 1) + n); for (let i = n; i > 0; i--) rim.push(n * (n + 1) + i); for (let j = n; j > 0; j--) rim.push(j * (n + 1)); const base = v.length / 3; rim.forEach(k => { v.push(v[k * 3], v[k * 3 + 1] - 9, v[k * 3 + 2]); c.push(c[k * 3], c[k * 3 + 1], c[k * 3 + 2]); u.push(u[k * 2], u[k * 2 + 1]); nor.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]); }); rim.forEach((k, i) => { const m = (i + 1) % rim.length; ix.push(k, rim[m], base + i, rim[m], base + m, base + i); }); }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(u, 2)); g.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3)); g.setIndex(ix); return new T3.Mesh(g, material);
  }
  const farLand = patch(-2200, -2200, 4400, 88, hideNear(new T3.MeshLambertMaterial({ vertexColors: true, map: landMat.map }))); farLand.frustumCulled = false; scene.add(farLand);

  // ---------- roads: one strip per kind of road and map square ----------
  const roadTex = (w, lanes) => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const q = c.getContext('2d'), R = rng(w); q.fillStyle = '#54575b'; q.fillRect(0, 0, 128, 128); for (let i = 0; i < 1500; i++) { const v = 60 + R() * 60 | 0; q.fillStyle = `rgba(${v},${v},${v},.35)`; q.fillRect(R() * 128, R() * 128, 2, 2); } q.fillStyle = '#eceae2'; q.fillRect(4, 0, 3, 128); q.fillRect(121, 0, 3, 128); q.fillStyle = lanes ? '#eceae2' : '#efc552'; if (lanes) { q.fillRect(62, 0, 2, 128); q.fillRect(66, 0, 2, 128); q.fillRect(33, 14, 2, 60); q.fillRect(94, 14, 2, 60); } else q.fillRect(62, 14, 4, 60); const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = 8; t.encoding = T3.sRGBEncoding; return t; };
  const roadMats = {}; B.roads.forEach((r, i) => { const lanes = r.kind === 'highway', m = roadMats[r.kind] || (roadMats[r.kind] = new T3.MeshLambertMaterial({ map: roadTex(r.w | 0, lanes), polygonOffset: true, polygonOffsetFactor: lanes ? -6 : -4, polygonOffsetUnits: lanes ? -12 : -8 })), L = r.line, STEP = 40;
    for (let k = 0; k < L.length - 1; k += STEP) { const v = [], u = [], ix = [], e = Math.min(L.length - 1, k + STEP); for (let q = k; q <= e; q++) { const a = L[r.closed ? (q - 1 + L.length - 1) % (L.length - 1) : Math.max(0, q - 1)], b = L[r.closed ? (q + 1) % (L.length - 1) : Math.min(L.length - 1, q + 1)], p = L[q], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, nz = (b[0] - a[0]) / d; for (const s of [-1, 1]) { const x = p[0] + nx * s * r.w / 2, z = p[1] + nz * s * r.w / 2; v.push(x, B.height(x, z) + .07 + (i % 7) * .012, z); u.push(s < 0 ? 0 : 1, q * .8); } if (q > k) { const n = (q - k) * 2; ix.push(n - 2, n - 1, n, n - 1, n + 1, n); } }
      const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { g.setIndex(ix.map((_, n) => ix[n - n % 3 + [0, 2, 1][n % 3]])); g.computeVertexNormals(); } scene.add(new T3.Mesh(g, m)); } });

  // ---------- buildings: one drawing for all, windows painted by the shader ----------
  const colliders = new Map(), ck = (x, z) => Math.floor(x / 50) + ',' + Math.floor(z / 50), addTo = (o, r) => { for (let a = Math.floor((o.x - r) / 50); a <= Math.floor((o.x + r) / 50); a++) for (let b = Math.floor((o.z - r) / 50); b <= Math.floor((o.z + r) / 50); b++) { const k = a + ',' + b; if (!colliders.has(k)) colliders.set(k, []); colliders.get(k).push(o); } };
  {
    const D = new T3.Object3D(), M = new T3.MeshLambertMaterial(); M.onBeforeCompile = s => {
      s.vertexShader = 'varying vec3 vP; varying vec3 vN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vP = vec3(position.x * length(instanceMatrix[0].xyz), (position.y + .5) * length(instanceMatrix[1].xyz), position.z * length(instanceMatrix[2].xyz)); vN = normal;');
      s.fragmentShader = 'varying vec3 vP; varying vec3 vN;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (abs(vN.y) < .5) { float u = abs(vN.x) > .5 ? vP.z : vP.x, fl = 3.1; vec2 g = vec2(fract(u / 2.7 + .5), fract((vP.y - .15) / fl)), id = floor(vec2(u / 2.7 + .5, vP.y / fl));
          vec2 w = fwidth(vec2(u / 2.7, vP.y / fl)) + .001; float blur = clamp(1.6 - max(w.x, w.y) * 2.4, 0., 1.);
          float win = smoothstep(.2 - w.x, .2 + w.x, g.x) * smoothstep(.8 + w.x, .8 - w.x, g.x) * smoothstep(.3 - w.y, .3 + w.y, g.y) * smoothstep(.8 + w.y, .8 - w.y, g.y);
          float lit = fract(sin(dot(id, vec2(12.9, 78.2))) * 437.5); vec3 glass = mix(vec3(.10, .18, .25), vec3(.32, .47, .56), lit);
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, mix(.26, win, blur)); diffuseColor.rgb *= 1. - .16 * smoothstep(.06, .0, g.y) * blur; }
        else diffuseColor.rgb *= .72;`); };
    M.extensions = { derivatives: true };
    const all = B.boxes, geo = new T3.BoxGeometry(1, 1, 1), inst = new T3.InstancedMesh(geo, M, all.length), roofs = all.filter(b => b.house), prism = new T3.BufferGeometry(), P = [[-.5, 0, -.5], [.5, 0, -.5], [.5, 0, .5], [-.5, 0, .5], [-.5, 1, 0], [.5, 1, 0]], tri = [[3, 2, 5], [3, 5, 4], [1, 0, 4], [1, 4, 5], [0, 3, 4], [2, 1, 5]].flat();
    prism.setAttribute('position', new T3.Float32BufferAttribute(tri.flatMap(i => P[i]), 3)); prism.computeVertexNormals(); const roof = new T3.InstancedMesh(prism, new T3.MeshLambertMaterial({ side: T3.DoubleSide }), roofs.length); let n = 0;
    all.forEach((b, i) => { const y = B.height(b.x, b.z); b.y = y; D.rotation.set(0, b.a, 0); D.position.set(b.x, y + b.h / 2 - .5, b.z); D.scale.set(b.w, b.h + 1, b.d); D.updateMatrix(); inst.setMatrixAt(i, D.matrix); inst.setColorAt(i, lin(b.wall)); if (b.house) { D.position.y = y + b.h - .05; D.scale.set(b.w + 1, 2.7, b.d + 1.2); D.updateMatrix(); roof.setMatrixAt(n, D.matrix); roof.setColorAt(n++, lin(b.roof)); } addTo({ x: b.x, z: b.z, hx: b.w / 2, hz: b.d / 2, s: Math.sin(b.a), c: Math.cos(b.a) }, 24); });
    inst.frustumCulled = roof.frustumCulled = false; scene.add(inst, roof);
    // Rooftop plant and the red lamp of the tall tower.
    const tops = all.filter(b => !b.house), top = new T3.InstancedMesh(geo, new T3.MeshLambertMaterial({ color: lin(0x9a9d9c) }), tops.length * 2); tops.forEach((b, i) => { D.rotation.set(0, 0, 0); D.position.set(b.x - b.w * .18, b.y + b.h + 1.3, b.z + b.d * .1); D.scale.set(b.w * .34, 3, b.d * .3); D.updateMatrix(); top.setMatrixAt(i * 2, D.matrix); D.position.set(b.x, b.y + b.h + .55, b.z); D.scale.set(b.tower ? 2 : b.w * .001, b.tower ? 26 : .1, b.tower ? 2 : .1); D.updateMatrix(); top.setMatrixAt(i * 2 + 1, D.matrix); }); top.frustumCulled = false; scene.add(top);
  }

  // ---------- fuel stations ----------
  const box = (w, h, d) => new T3.BoxGeometry(w, h, d), signTex = (text, bg) => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const q = c.getContext('2d'); q.fillStyle = bg; q.fillRect(0, 0, 256, 128); q.fillStyle = '#fff'; q.font = '800 74px Rubik, Arial, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(text, 128, 70); const t = new T3.CanvasTexture(c); t.encoding = T3.sRGBEncoding; return t; };
  {
    const p = [part(box(26, .5, 19), 0x5d6064, [0, -.17, 0]), part(box(16, .55, 9), 0xf4f4f0, [0, 5.4, 1]), part(box(16.2, .3, 9.2), 0xd8453b, [0, 5.15, 1]), part(box(12, 3.4, 5), 0xe9e4d6, [0, 1.75, -6.5]), part(box(12.4, .3, 5.4), 0xd8453b, [0, 3.55, -6.5]), part(box(6, 1.7, .1), 0x46677a, [1.6, 1.75, -3.97]), part(box(1.2, 2.3, .1), 0x2d3f49, [-3.7, 1.2, -3.97]), part(box(.35, 7, .35), 0xc9cdcf, [11.6, 3.5, 8.2])];
    for (const x of [-6.5, 6.5]) p.push(part(box(.45, 5.2, .45), 0xdfe2e2, [x, 2.6, 1])); for (const x of [-3.4, 3.4]) p.push(part(box(3.6, .22, 1.3), 0xc6c4bb, [x, .15, 1]), part(box(.8, 1.8, .7), 0xf4f4f0, [x, 1.1, 1]), part(box(.82, .45, .72), 0xd8453b, [x, 1.85, 1]), part(box(.5, .35, .74), 0x1f2a30, [x, 1.4, 1]), part(box(.12, .5, .14), 0x1f2a30, [x + .5, 1.1, 1.2]));
    const g = merge(p), m = new T3.MeshLambertMaterial({ vertexColors: true }), sg = new T3.PlaneGeometry(3.6, 1.8), sm = new T3.MeshLambertMaterial({ map: signTex('דלק', '#d8453b'), side: T3.DoubleSide });
    for (const s of B.stations) { s.y = B.height(s.x, s.z); const o = new T3.Mesh(g, m), q = new T3.Mesh(sg, sm); o.position.set(s.x, s.y + .1, s.z); o.rotation.y = s.a; q.position.set(11.6, 6.4, 8.45); o.add(q); scene.add(o); const c = Math.cos(s.a), n = Math.sin(s.a), at = (x, z) => ({ x: s.x + x * c + z * n, z: s.z - x * n + z * c }), solid = (x, z, hx, hz) => addTo(Object.assign(at(x, z), { hx, hz, s: n, c }), 8); solid(0, -6.5, 6, 2.5); for (const x of [-6.5, 6.5]) solid(x, 1, .23, .23); for (const x of [-3.4, 3.4]) solid(x, 1, .6, .5); }
  }

  // ---------- trees: real ones close by, simple shapes far away ----------
  const treesOf = (cx, cz) => { const list = []; for (let i = 0; i < 15; i++) for (let j = 0; j < 15; j++) { const x = cx + (i + B.hash(cx + i * 7, cz + j * 13)) * 13.3, z = cz + (j + B.hash(cx + i * 17 + 3, cz + j * 5)) * 13.3, r = Math.hypot(x, z), h = B.hash(x * 9, z * 9); if (B.inland(x, z) < 96 || forestAt(x, z) + h * .16 < .53 || r < 520 || B.roadGap(x, z) < 6 || B.villages.some(v => Math.hypot(v.x - x, v.z - z) < 190) || B.stations.some(s => Math.hypot(s.x - x, s.z - z) < 24)) continue; list.push({ x, z, y: B.height(x, z), h: 15 + h * 12, r: 3.6 + h * 2.6, w: .6 + h * .4, spin: h * 40, type: h < .28 ? 1 : h < .4 ? 2 : 0 }); } return list; };
  const treeGeo = [0, 1, 2].map(t => [CW.trunkGeometry(t, false), CW.crownGeometry(t, false)]), barkMat = new T3.MeshLambertMaterial({ vertexColors: true }), leafMat = CW.windy(new T3.MeshLambertMaterial({ vertexColors: true }), .05), D = new T3.Object3D();
  const farTrees = (() => { const list = []; for (let x = -2000; x < 2000; x += 34) for (let z = -2000; z < 2000; z += 34) { const px = x + B.hash(x, z) * 30, pz = z + B.hash(z, x) * 30; if (B.inland(px, pz) < 100 || forestAt(px, pz) < .47 || Math.hypot(px, pz) < 530 || B.roadGap(px, pz) < 9 || B.villages.some(v => Math.hypot(v.x - px, v.z - pz) < 200)) continue; list.push([px, pz]); } const g = new T3.ConeGeometry(1, 1, 5, 1, true), m = new T3.InstancedMesh(g, hideNear(new T3.MeshLambertMaterial(), true), list.length); list.forEach(([x, z], i) => { const h = B.hash(x * 3, z * 3); D.rotation.set(0, h * 9, 0); D.position.set(x, B.height(x, z) + 9 + h * 4, z); D.scale.set(8 + h * 5, 19 + h * 8, 8 + h * 5); D.updateMatrix(); m.setMatrixAt(i, D.matrix); m.setColorAt(i, col.set(h < .4 ? 0x3f7a35 : 0x5a963c).convertSRGBToLinear()); }); m.frustumCulled = false; scene.add(m); return list.length; })();

  // ---------- loading and dropping map squares ----------
  const chunks = new Map(), mark = (i, j, on) => { mask.image.data[(j * SIDE + i) * 4] = on ? 255 : 0; mask.needsUpdate = true; };
  function build(i, j) {
    const x = i * CHUNK - 2200, z = j * CHUNK - 2200, c = { i, j, mesh: patch(x, z, CHUNK, 25, landMat, true), trees: treesOf(x, z), parts: [], hit: new Map() }; scene.add(c.mesh);
    for (const t of [0, 1, 2]) { const L = c.trees.filter(q => q.type === t); if (!L.length) continue; [0, 1].forEach(crown => { const g = treeGeo[t][crown].clone(); g.boundingSphere = new T3.Sphere(new T3.Vector3(x + 100, B.height(x + 100, z + 100) + 12, z + 100), 165); const m = new T3.InstancedMesh(g, crown ? leafMat : barkMat, L.length); L.forEach((q, n) => { D.rotation.set(0, q.spin, 0); D.position.set(q.x, q.y + (crown ? q.h * .72 : -.3), q.z); if (crown) D.scale.setScalar(q.r); else D.scale.set(q.w, q.h * .84, q.w); D.updateMatrix(); m.setMatrixAt(n, D.matrix); }); scene.add(m); c.parts.push(m); }); }
    chunks.set(i + ',' + j, c); mark(i, j, true);
  }
  function drop(k) { const c = chunks.get(k); scene.remove(c.mesh); c.mesh.geometry.dispose(); for (const m of c.parts) { scene.remove(m); m.geometry.dispose(); m.dispose(); } chunks.delete(k); mark(c.i, c.j, false); }
  function stream(x, z, many = 1) {
    const V = LEVELS[level].view, a = Math.floor((x + 2200) / CHUNK), b = Math.floor((z + 2200) / CHUNK), want = [];
    for (let i = Math.max(0, a - V); i <= Math.min(SIDE - 1, a + V); i++) for (let j = Math.max(0, b - V); j <= Math.min(SIDE - 1, b + V); j++) if (!chunks.has(i + ',' + j)) want.push([Math.hypot(i * CHUNK - 2100 - x, j * CHUNK - 2100 - z), i, j]);
    want.sort((p, q) => p[0] - q[0]).slice(0, many).forEach(q => build(q[1], q[2]));
    if (!want.length || many > 1) for (const [k, c] of chunks) if (Math.abs(c.i - a) > V + 1 || Math.abs(c.j - b) > V + 1 || many > 1 && (Math.abs(c.i - a) > V || Math.abs(c.j - b) > V)) drop(k);
    return want.length;
  }

  // ---------- the sea: slow swell that grows with time ----------
  const sea = { time: { value: 0 }, amp: { value: .35 }, level: { value: 0 } }, G0 = 'float swell(float d,float a,float t,float A){float p=d*.075+t*.75+sin(a*9.)*1.4+sin(a*23.+t*.1)*.6;float s=.5+.5*sin(p);return A*(pow(s,2.6)*1.5-.35)*smoothstep(-40.,30.,d)+A*.22*sin(d*.21+t*1.3+a*60.);}';
  const swell = (d, a, t, A) => { const p = d * .075 + t * .75 + Math.sin(a * 9) * 1.4 + Math.sin(a * 23 + t * .1) * .6, s = .5 + .5 * Math.sin(p); return A * (Math.pow(s, 2.6) * 1.5 - .35) * smooth(-40, 30, d) + A * .22 * Math.sin(d * .21 + t * 1.3 + a * 60); };
  const seaAt = (x, z) => { const a = Math.atan2(z, x), d = -B.inland(x, z); return d < -130 ? -99 : sea.level.value + swell(d, a, sea.time.value, sea.amp.value); };
  {
    const mat = new T3.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: Object.assign({ haze: { value: HAZE }, near: { value: 0 }, far: { value: 1900 } }, sea), vertexShader: `uniform float time,amp,level;attribute vec3 info;varying vec3 vW;varying float vD,vA,vH;${G0}
      void main(){vD=info.x;vA=info.y;vH=info.z;vec3 p=position;p.y=level+swell(vD,vA,time,amp);vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform float time,amp,level,near,far;uniform vec3 haze;varying vec3 vW;varying float vD,vA,vH;${G0}
      float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
      void main(){float y=level+swell(vD,vA,time,amp),dp=y-vH;if(dp<-.02)discard;vec2 q=vW.xz;float dist=distance(cameraPosition,vW),fine=smoothstep(420.,40.,dist);
        float e=1.5,s0=swell(vD,vA,time,amp),dx=(swell(vD+e,vA,time,amp)-s0)/e;vec2 out2=normalize(q);float r=ns(q*.35+time*.5)*.6+ns(q*.9-time*.7)*.4;
        vec3 n=normalize(vec3(-out2.x*dx,1.,-out2.y*dx)+vec3(ns(q*.7+time*.6)-.5,0.,ns(q*.7-time*.5+9.)-.5)*(.12+.3*fine)),v=normalize(cameraPosition-vW),s=normalize(vec3(-.5,.8,.35));
        vec3 shallow=vec3(.26,.66,.62),deep=vec3(.015,.16,.29),c=mix(shallow,deep,smoothstep(.2,9.,dp));float fr=pow(1.-max(dot(n,v),0.),4.);c=mix(c,haze*1.02,fr*.7);c+=vec3(1.,.95,.82)*pow(max(dot(reflect(-s,n),v),0.),120.)*.9;
        float crest=smoothstep(.62,1.15,s0/max(amp,.05))*smoothstep(130.,10.,vD),foam=smoothstep(.55,.0,dp+(r-.5)*.5)+crest*smoothstep(.38,.62,r);foam+=smoothstep(.62,.8,r)*smoothstep(3.,.3,dp)*.5;foam=clamp(foam,0.,1.);
        c=mix(c,vec3(.93,.96,.97),foam*.92);float f=smoothstep(300.,far,dist);gl_FragColor=vec4(mix(c,haze,f),max(clamp(.42+dp*.22,0.,.97),max(foam*.9,f)));
        #include <encodings_fragment>
      }` });
    const rows = [-130, -95, -70, -52, -40]; for (let d = -34; d < 60; d += 3) rows.push(d); for (let d = 60; d < 190; d += 9) rows.push(d); rows.push(230, 320, 480, 760, 1300, 2400, 4200);
    const SECT = 24, PER = 26; for (let s = 0; s < SECT; s++) { const v = [], info = [], ix = []; for (let i = 0; i <= PER; i++) { const a = (s + i / PER) / SECT * PI * 2, c = B.coast(a); for (const d of rows) { const x = Math.cos(a) * (c + d), z = Math.sin(a) * (c + d); v.push(x, 0, z); info.push(d, a > PI ? a - PI * 2 : a, B.height(x, z)); } } const n = rows.length; for (let i = 0; i < PER; i++) for (let k = 0; k < n - 1; k++) { const p = i * n + k; ix.push(p, p + n, p + 1, p + 1, p + n, p + n + 1); } const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); g.setAttribute('info', new T3.Float32BufferAttribute(info, 3)); g.setIndex(ix); mat.side = T3.DoubleSide; const m = new T3.Mesh(g, mat); m.renderOrder = 3; scene.add(m); }
    sea.mat = mat;
  }
  // Sky with a soft sun.
  const sky = new T3.Mesh(new T3.SphereGeometry(5200, 24, 12), new T3.ShaderMaterial({ side: T3.BackSide, depthWrite: false, uniforms: { haze: { value: HAZE } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 haze;varying vec3 p;void main(){vec3 d=normalize(p);float s=max(dot(d,normalize(vec3(-.5,.55,.35))),0.);vec3 c=mix(haze,vec3(.10,.30,.62),smoothstep(.02,.62,d.y));c+=vec3(1.,.86,.6)*(pow(s,900.)*1.4+pow(s,14.)*.16);gl_FragColor=vec4(c,1.);\n#include <encodings_fragment>\n}' })); sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);

  // ---------- cars ----------
  const me = C.fuelUp(C.fresh({ id: 0, kind: 'family', x: 0, z: 0, a: 0 }), .6), carView = CI.model('family', 0xc23a34), shade = new T3.Mesh(new T3.PlaneGeometry(2.3, 5), new T3.MeshBasicMaterial({ color: 0, transparent: true, opacity: .3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -20 })); shade.rotation.x = -PI / 2; shade.position.y = .1; carView.add(shade); scene.add(carView);
  const kinds = Object.keys(C.KINDS), traffic = []; { const highway = B.roads[0], ringRoad = B.roads[1]; for (let i = 0; i < 39; i++) { const r = i < 16 ? highway : i < 26 ? ringRoad : B.roads[2 + (i * 5) % (B.roads.length - 2)], v = CI.model(kinds[i % 4], CI.PAINT[(i * 3) % CI.PAINT.length]); scene.add(v); traffic.push({ r, v, s: B.hash(i, 5) * r.line.length, d: i % 2 ? 1 : -1, speed: (r === highway ? 26 : 13) + B.hash(i, 9) * 6 }); } }
  function drive(q, dt) { const L = q.r.line, n = L.length - 1; q.s += q.d * q.speed * dt / 8; if (q.r.closed) q.s = (q.s % n + n) % n; else if (q.s < 0 || q.s > n) { q.d *= -1; q.s = clamp(q.s, 0, n); } const i = Math.min(n - 1, Math.floor(q.s)), f = q.s - i, a = L[i], b = L[i + 1], dx = (b[0] - a[0]) * q.d, dz = (b[1] - a[1]) * q.d, l = Math.hypot(dx, dz) || 1, lane = q.r.w * .27; q.x = mix(a[0], b[0], f) - dz / l * lane; q.z = mix(a[1], b[1], f) + dx / l * lane; q.v.visible = Math.hypot(q.x - me.x, q.z - me.z) < 700; if (q.v.visible) { const h = Math.atan2(dx, dz), e = Math.atan2(Math.sin(h - q.v.rotation.y), Math.cos(h - q.v.rotation.y)); q.v.rotation.y += e * Math.min(1, dt * 7); q.v.position.set(q.x, B.height(q.x, q.z) + .1, q.z); } }
  const env = { ground: (x, z) => B.height(x, z) + (B.stations.some(s => Math.hypot(s.x - x, s.z - z) < 13) ? .1 : 0), road: (x, z) => B.roadGap(x, z) < .5 || B.stations.some(s => Math.hypot(s.x - x, s.z - z) < 15), fast: (x, z) => { const q = B.roadAt(x, z); return q.d < 0 && q.r.kind === 'highway'; }, depth: (x, y, z) => Math.max(0, seaAt(x, z) - y) };
  const bounce = (nx, nz, pen) => { me.x += nx * pen; me.z += nz * pen; const v = -(me.vx * nx + me.vz * nz); if (v > 0) { me.vx += nx * v * 1.15; me.vz += nz * v * 1.15; if (v > 9) say('בום!', 1); } };
  function collide() {
    for (const [cx, cz, r] of C.circles(me)) {
      for (const o of colliders.get(ck(cx, cz)) || []) { const dx = cx - o.x, dz = cz - o.z, u = dx * o.c - dz * o.s, w = dx * o.s + dz * o.c, pu = clamp(u, -o.hx, o.hx), pw = clamp(w, -o.hz, o.hz); let ex = u - pu, ez = w - pw, d = Math.hypot(ex, ez), pen; if (d >= r) continue; if (d > 1e-4) { ex /= d; ez /= d; pen = r - d; } else if (o.hx - Math.abs(u) < o.hz - Math.abs(w)) { ex = Math.sign(u) || 1; ez = 0; pen = o.hx - Math.abs(u) + r; } else { ex = 0; ez = Math.sign(w) || 1; pen = o.hz - Math.abs(w) + r; } bounce(ex * o.c + ez * o.s, -ex * o.s + ez * o.c, pen); }
      const c = chunks.get(Math.floor((cx + 2200) / CHUNK) + ',' + Math.floor((cz + 2200) / CHUNK)); if (c) for (const t of c.trees) { const dx = cx - t.x, dz = cz - t.z, d = Math.hypot(dx, dz), R = r + t.w * .55; if (d < R) bounce(dx / (d || 1), dz / (d || 1), R - d); }
    }
    for (const q of traffic) { if (!q.v.visible) continue; const dx = me.x - q.x, dz = me.z - q.z, d = Math.hypot(dx, dz); if (d < 2.4) bounce(dx / (d || 1), dz / (d || 1), 2.4 - d); }
  }

  // ---------- places and controls ----------
  const on = r => { const L = r.line, i = L.length * .3 | 0, a = L[i], b = L[i + 1]; return [a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1])]; }, V0 = B.villages[7], S0 = B.stations[3];
  const PLACES = [['העיר', [-3, 330, PI]], ['כפר', (() => { const [x, z] = V0.at(-150, 2); return [x, z, PI / 2 - V0.a]; })()], ['הרים ויער', (() => { let best = [0, 0, 0], h = 0; for (let a = 0; a < 6.28; a += .05) for (let r = 700; r < 1400; r += 40) { const [x, z] = B.polar(r, a), y = B.height(x, z); if (y > h) { h = y; best = [x, z, a]; } } return [best[0], best[1], 0]; })()], ['חוף', [B.coast(.05) - 26, 95, .42]], ['תחנת דלק', [S0.x + Math.sin(S0.a) * 5, S0.z + Math.cos(S0.a) * 5, S0.a + PI / 2]], ['הכביש המהיר', on(B.roads[0])]];
  function jump([x, z, a]) { Object.assign(me, { x, z, a, vx: 0, vz: 0, v: 0, y: B.height(x, z), off: false }); stream(x, z, 99); snapCam = true; } let snapCam = true;
  const nav = $('places'), chip = (t, f, c) => { const b = document.createElement('button'); b.textContent = t; if (c) b.className = c; b.onclick = f; nav.append(b); return b; };
  chip('בדיקת מהירות', () => startTest(), 'main'); PLACES.forEach(([n, p]) => chip(n, () => { if (!test) jump(p); }));
  const waveBtn = chip('ים: רגוע', () => { size = (size + 1) % 4; waveBtn.textContent = 'ים: ' + ['רגוע', 'גדל', 'גבוה', 'סוער'][size]; if (size) say('הגלים גדלים לאט', 2); }); let size = 0; const AMP = [.35, 1.1, 2.2, 3.6], LEVEL = [0, .5, 1.4, 2.8];
  const quality = chip('', () => { const k = Object.keys(LEVELS); setLevel(k[(k.indexOf(level) + 1) % 3]); }); const carBtn = chip('רכב: מהיר', () => { const k = kinds[(kinds.indexOf(me.kind) + 1) % 4]; me.kind = k; const v = CI.model(k, 0xc23a34); while (carView.children.length) carView.remove(carView.children[0]); carView.add(...v.children, shade); carBtn.textContent = 'רכב: ' + { family: 'מהיר', offroad: 'שטח', pickup: 'טנדר', van: 'ואן' }[k]; });
  function setLevel(k) { level = k; quality.textContent = 'גרפיקה: ' + LEVELS[k].name; try { localStorage.setItem('bigQ', k); } catch (e) {} resize(); scene.fog.far = sea.mat.uniforms.far.value = LEVELS[k].far; if (ready) stream(me.x, me.z, 99); }
  function resize() { ren.setPixelRatio(Math.min(devicePixelRatio || 1, LEVELS[level].px)); ren.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 82 : 66; cam.updateProjectionMatrix(); } addEventListener('resize', resize); let ready = false;
  const K = {}; for (const id of ['left', 'right', 'gas', 'brake', 'boost', 'fill']) { const b = $(id), set = v => e => { e.preventDefault(); K[id] = v; b.classList.toggle('on', !!v); if (v) try { b.setPointerCapture(e.pointerId); } catch (x) {} }; b.addEventListener('pointerdown', set(1)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, set(0)); b.addEventListener('contextmenu', e => e.preventDefault()); }
  const KEY = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'boost', ShiftRight: 'boost', KeyE: 'fill', Space: 'hand' }; const kd = v => e => { const k = KEY[e.code]; if (k) { K[k] = v; e.preventDefault(); } }; addEventListener('keydown', kd(1)); addEventListener('keyup', kd(0)); addEventListener('blur', () => { for (const k in K) K[k] = 0; });

  // ---------- map ----------
  const base = document.createElement('canvas'); base.width = base.height = 280; { const q = base.getContext('2d'), s = 280 / 4400, img = q.createImageData(280, 280); for (let i = 0; i < 280; i++) for (let j = 0; j < 280; j++) { const x = i / s - 2200, z = j / s - 2200, d = B.inland(x, z), k = (j * 280 + i) * 4, f = d > 100 && forestAt(x, z) > .5 && Math.hypot(x, z) > 520, c = d < 0 ? [45, 130, 170] : d < 80 ? [228, 208, 155] : f ? [84, 139, 62] : [134, 187, 88], h = d > 130 ? B.height(x, z) * .5 : 0; img.data.set([c[0] + h, c[1] + h, c[2] + h, 255], k); } q.putImageData(img, 0, 0); q.translate(140, 140); q.scale(s, s); q.fillStyle = '#7a4a3c'; for (const b of B.boxes) q.fillRect(b.x - 9, b.z - 9, 18, 18); q.strokeStyle = '#fff'; for (const r of B.roads) { q.lineWidth = r.kind === 'highway' ? 34 : r.kind === 'main' ? 22 : 12; q.beginPath(); r.line.forEach((p, i) => i ? q.lineTo(p[0], p[1]) : q.moveTo(p[0], p[1])); q.stroke(); } q.fillStyle = '#d8453b'; for (const p of B.stations) { q.beginPath(); q.arc(p.x, p.z, 42, 0, 7); q.fill(); } }
  const mq = $('map').getContext('2d'); function drawMap() { mq.drawImage(base, 0, 0); mq.save(); mq.translate(140 + me.x * 280 / 4400, 140 + me.z * 280 / 4400); mq.rotate(-me.a + PI); mq.fillStyle = '#ffc531'; mq.strokeStyle = '#1b2126'; mq.lineWidth = 2; mq.beginPath(); mq.moveTo(0, -11); mq.lineTo(8, 9); mq.lineTo(-8, 9); mq.closePath(); mq.fill(); mq.stroke(); mq.restore(); }

  // ---------- the speed test: six places, a steady drive in each ----------
  let test = null; const SPOTS = [['העיר', 0], ['כפר', 1], ['הרים ויער', 2], ['חוף', 3], ['הכביש המהיר', 5]];
  function startTest() { if (test) return; test = { i: -1, t: 0, all: [], by: [] }; nextSpot(); }
  function nextSpot() { test.i++; if (test.i >= SPOTS.length) return finish(); const [n, k] = SPOTS[test.i]; jump(PLACES[k][1]); test.t = -1; test.now = []; say(n, 2.5); test.home = me.a; }
  const rate = list => { const s = list.reduce((a, b) => a + b, 0); return s ? list.length / s : 0; }, low = list => { const q = list.slice().sort((a, b) => b - a), n = Math.max(1, q.length / 100 | 0); return n / q.slice(0, n).reduce((a, b) => a + b, 0); };
  function finish() { const r = test; test = null; const avg = rate(r.all), worst = low(r.all); $('verdict').textContent = avg >= 45 ? 'רץ חלק' : avg >= 28 ? 'רץ סביר' : 'כבד מדי לטלפון הזה'; $('advice').textContent = 'כדאי לצלם את המסך הזה ולשלוח.'; const dl = $('numbers'); dl.textContent = ''; const row = (a, b) => { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; dl.append(x, y); }; row('ממוצע, תמונות בשנייה', avg.toFixed(0)); row('הרגעים האיטיים', worst.toFixed(0)); r.by.forEach(([n, v]) => row(n, v.toFixed(0))); row('גרפיקה', LEVELS[level].name); row('מסך', innerWidth + '×' + innerHeight); $('result').style.display = 'block'; window.lastTest = { avg, worst, by: r.by }; }
  $('close').onclick = () => { $('result').style.display = 'none'; };

  // ---------- each frame ----------
  const eye = new T3.Vector3(), aim = new T3.Vector3(); let frames = 0, clock = 0, mapT = 0, last = 0, steer = 0, warned = false;
  function tick(dt, real) {
    const s = me.v, input = { gas: (K.gas ? 1 : 0) - (K.brake ? 1 : 0), steer: 0, hand: !!K.hand, boost: !!K.boost }; let turn = (K.left ? 1 : 0) - (K.right ? 1 : 0);
    if (test) { test.t += dt; if (test.t > 0) { test.now.push(real); test.all.push(real); } const q = B.roadAt(me.x, me.z); input.gas = s < 24 ? .8 : 0; input.boost = false; turn = 0; if (test.i === 4 && q.r) { let best = 1e9, n = 0; q.r.line.forEach((p, i) => { const d = Math.hypot(p[0] - me.x, p[1] - me.z); if (d < best) { best = d; n = i; } }); const p = q.r.line[(n + 3) % q.r.line.length], e = Math.atan2(p[0] - me.x, p[1] - me.z) - me.a; turn = clamp(Math.atan2(Math.sin(e), Math.cos(e)) * 2, -1, 1); } if (test.t > 5) { test.by.push([SPOTS[test.i][0], rate(test.now)]); nextSpot(); if (!test) return; } }
    steer += (turn - steer) * Math.min(1, dt * 7); input.steer = steer; if (me.boosting && Math.random() < .5) shake = .04;
    const n = Math.max(1, Math.ceil(dt / .02)); for (let i = 0; i < n; i++) { C.step(me, input, dt / n, env); collide(); } const R = Math.hypot(me.x, me.z); if (R > 2050) { me.x *= 2050 / R; me.z *= 2050 / R; }
    // Fuel
    const st = B.stations.find(q => Math.hypot(q.x - me.x, q.z - me.z) < 15), can = st && Math.abs(me.v) < 2 && me.fuel < C.TANK * .995; $('fill').style.display = can ? 'block' : 'none'; if (can && K.fill) { me.fuel = Math.min(C.TANK, me.fuel + C.TANK / 6 * dt); if (me.fuel >= C.TANK * .995) say('המכל מלא', 1.6); } else if (can && sayT <= 0) say(TOUCH ? 'להחזיק את "תדלוק"' : 'להחזיק E כדי לתדלק', .4); else if (st && Math.abs(me.v) >= 2 && me.fuel < C.TANK * .9 && sayT <= 0) say('לעצור ליד המשאבה', .4);
    if (me.fuel <= 0 && sayT <= 0) say('נגמר הדלק. אפשר לקפוץ לתחנה מהתפריט', .5); if (me.fuel < C.TANK * .15 && !warned) { warned = true; say('הדלק עומד להיגמר', 2.5); } if (me.fuel > C.TANK * .3) warned = false; if (me.off && sayT <= 0) say('המנוע במים. לקפוץ למקום אחר מהתפריט', .5);
    if (test) me.fuel = Math.max(me.fuel, 60);
    for (const q of traffic) drive(q, dt); stream(me.x, me.z);
    sea.time.value += dt; sea.amp.value += (AMP[size] - sea.amp.value) * Math.min(1, dt * .12); sea.level.value += (LEVEL[size] - sea.level.value) * Math.min(1, dt * .12); CW.windUniforms.uTime.value += dt;
    carView.position.set(me.x, me.y + .1, me.z); carView.rotation.set(me.pitch, me.a, me.roll);
    // Camera behind the car, a little further back at speed.
    const v = Math.abs(me.v), back = 7.6 + v * .055, fx = Math.sin(me.a), fz = Math.cos(me.a); eye.set(me.x - fx * back, me.y + 3.1 + v * .012, me.z - fz * back); eye.y = Math.max(eye.y, B.height(eye.x, eye.z) + 1.1, seaAt(eye.x, eye.z) + 1); const k = snapCam ? 1 : 1 - Math.exp(-dt * 6.5); snapCam = false; cam.position.lerp(eye, k); aim.set(me.x + fx * 7, me.y + .35, me.z + fz * 7); cam.lookAt(aim); const f = (cam.aspect < 1 ? 82 : 66) + (me.boosting ? 9 : 0) + v * .12; if (Math.abs(cam.fov - f) > .1) { cam.fov += (f - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); } if (shake > 0) { cam.position.y += (Math.random() - .5) * shake; shake = 0; } sky.position.copy(cam.position);
    if (sayT > 0) { sayT -= dt; if (sayT <= 0) $('say').textContent = ''; }
    mapT -= dt; if (mapT <= 0) { mapT = .1; drawMap(); $('speed').textContent = Math.round(Math.abs(me.v) * 3.6); const u = $('fuel'), q = me.fuel / C.TANK; u.style.width = q * 100 + '%'; u.style.background = q < .15 ? '#ff5b52' : q < .35 ? '#ffc531' : '#6fd98f'; $('turbo').style.width = me.turbo * 100 + '%'; $('turbo').style.opacity = me.tired ? .45 : 1; }
  } let shake = 0;
  function loop(t) { requestAnimationFrame(loop); const real = (t - last) / 1000 || .016; last = t; if (real > 1) return; tick(Math.min(.05, real), real); ren.render(scene, cam); frames++; clock += real; if (clock > .5) { $('fps').textContent = Math.round(frames / clock); frames = clock = 0; } }
  setLevel(level); ready = true; jump(PLACES[0][1]); say(TOUCH ? 'גז מימין, היגוי משמאל, טורבו למעלה' : 'W גז, S בלם, A D היגוי, Shift טורבו, E תדלוק', 5); $('turbo').style.width = '100%';
  window.TEST = { me, K, tick, jump, PLACES, ren, scene, cam, chunks, farTrees, stream, sea, setLevel, startTest, traffic, env };
  requestAnimationFrame(loop);
}
