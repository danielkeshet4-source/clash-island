// The big island inside the game: land, sea, forest, city and villages, built around the player
// and taken away again behind them. The numbers come from bigland.js.
window.BW = (() => {
  'use strict';
  const T3 = THREE, B = BIG, { part, merge, lin, rng } = CW, PI = Math.PI, { clamp, mix, smooth } = B, CHUNK = 200, SIDE = 22, DOWN = -B.BASE - .04;
  const root = new T3.Group(); root.name = 'BigIsland'; const box = (w, h, d) => new T3.BoxGeometry(w, h, d), D = new T3.Object3D(), col = new T3.Color();
  let G = null, level = 'balanced';
  // How far things are drawn for each quality setting.
  const VIEW = { low: { chunks: 1, sites: 55, inside: 26, real: 26, reach: 1, far: 1300, car: 150 }, balanced: { chunks: 2, sites: 75, inside: 34, real: 42, reach: 1, far: 1800, car: 220 }, high: { chunks: 3, sites: 105, inside: 48, real: 70, reach: 2, far: 2500, car: 320 } };

  // ---------- which map squares are drawn in detail ----------
  const mask = new T3.DataTexture(new Uint8Array(SIDE * SIDE * 4), SIDE, SIDE, T3.RGBAFormat); mask.magFilter = mask.minFilter = T3.NearestFilter; mask.needsUpdate = true;
  // Where the sea has passed, natural hills are drawn as water: they rise a little and turn blue, with moving foam.
  const wet = { wFront: { value: 9999 }, wLift: { value: 0 }, wTime: { value: 0 } };
  const flooded = s => { Object.assign(s.uniforms, wet);
    s.vertexShader = 'uniform float wFront, wLift; varying float vSea; varying vec3 vAt;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vSea = smoothstep(0., 16., length(position.xz) - wFront) * smoothstep(-.02, .12, position.y) * step(${(B.PARK.r + 1).toFixed(1)}, distance(position.xz, vec2(${B.PARK.x.toFixed(1)}, ${B.PARK.z.toFixed(1)}))); transformed.y += vSea * wLift; vAt = position;`);
    s.fragmentShader = `uniform float wTime, wFront; varying float vSea; varying vec3 vAt;
      float wh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + 1.), f.x), f.y); }\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vSea > .01) { float n = wn(vAt.xz * .16 + wTime * .35) * .6 + wn(vAt.xz * .5 - wTime * .6) * .4, edge = length(vAt.xz) - wFront; vec3 c = mix(vec3(.006, .06, .105), vec3(.022, .15, .20), n); c = mix(c, vec3(.62, .70, .73), max(smoothstep(.66, .8, n) * .5, smoothstep(16., 1., edge + n * 8.))); diffuseColor.rgb = mix(diffuseColor.rgb, c, smoothstep(.05, .5, vSea)); }`); };
  const hideNear = (m, whole) => { m.onBeforeCompile = s => { if (!whole) flooded(s); s.uniforms.mask = { value: mask };
    if (whole) s.vertexShader = 'uniform sampler2D mask;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed *= 1. - step(.5, texture2D(mask, (instanceMatrix[3].xz + 2200.) / 4400.).r);');
    else { s.vertexShader = 'varying vec2 vXZ;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vXZ = position.xz;'); s.fragmentShader = 'uniform sampler2D mask; varying vec2 vXZ;\n' + s.fragmentShader.replace('void main() {', 'void main() {\n if (texture2D(mask, (vXZ + 2200.) / 4400.).r > .5) discard;'); } }; return m; };

  // ---------- land ----------
  const SAND = lin(0xe6d3a0), WET = lin(0xb39c6e), GRASS = lin(0x79b84c), LUSH = lin(0x558f3c), DRY = lin(0xa3b85c), ROCK = lin(0x8b8a82), TOWN = lin(0x8fb56a);
  const forestAt = (x, z) => B.noise(x / 170 + 40, z / 170 + 9) * .7 + B.noise(x / 60, z / 60 + 30) * .3;
  function paint(x, z, slope) {
    const d = B.inland(x, z), n = B.noise(x / 60, z / 60), f = forestAt(x, z); col.copy(GRASS).lerp(n > .5 ? LUSH : DRY, Math.abs(n - .5) * 1.1); if (f > .46 && d > 150) col.lerp(LUSH, smooth(.46, .62, f) * .7);
    if (x * x + z * z < 250000) col.lerp(TOWN, .6); col.lerp(ROCK, smooth(.34, .68, slope)); if (d > 130) col.lerp(DRY, smooth(.18, .34, slope) * .35); if (d < 105) { col.lerp(SAND, smooth(105, 72, d + n * 16)); col.lerp(WET, smooth(16, 2, d)); } col.multiplyScalar(.8); return col;
  }
  let landMat = null;
  function patch(x0, z0, size, n, material, skirt) {
    const v = [], c = [], u = [], ix = [], nor = [], s = size / n, W = n + 3, H = []; for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) H.push(B.ground(x0 + i * s, z0 + j * s));
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const k = (j + 1) * W + i + 1, x = x0 + i * s, z = z0 + j * s, gx = (H[k + 1] - H[k - 1]) / (2 * s), gz = (H[k + W] - H[k - W]) / (2 * s), l = Math.hypot(gx, 1, gz); nor.push(-gx / l, 1 / l, -gz / l); v.push(x, H[k], z); paint(x, z, Math.hypot(gx, gz)); c.push(col.r, col.g, col.b); u.push(x / 9, z / 9); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, d = a + n + 1; ix.push(a, d, b, b, d, d + 1); }
    if (skirt) { const rim = []; for (let i = 0; i < n; i++) rim.push(i); for (let j = 0; j < n; j++) rim.push(j * (n + 1) + n); for (let i = n; i > 0; i--) rim.push(n * (n + 1) + i); for (let j = n; j > 0; j--) rim.push(j * (n + 1)); const base = v.length / 3; for (const k of rim) { v.push(v[k * 3], v[k * 3 + 1] - 9, v[k * 3 + 2]); c.push(c[k * 3], c[k * 3 + 1], c[k * 3 + 2]); u.push(u[k * 2], u[k * 2 + 1]); nor.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]); } rim.forEach((k, i) => { const m = (i + 1) % rim.length; ix.push(k, rim[m], base + i, rim[m], base + m, base + i); }); }
    const g = new T3.BufferGeometry(); for (const [k, a, q] of [['position', v, 3], ['normal', nor, 3], ['color', c, 3], ['uv', u, 2]]) g.setAttribute(k, new T3.Float32BufferAttribute(a, q)); g.setIndex(ix); const m = new T3.Mesh(g, material); m.receiveShadow = true; return m;
  }

  // ---------- roads ----------
  const roadTex = (seed, lanes) => { const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'), R = rng(seed); q.fillStyle = '#54575b'; q.fillRect(0, 0, 128, 128); for (let i = 0; i < 1500; i++) { const v = 60 + R() * 60 | 0; q.fillStyle = `rgba(${v},${v},${v},.35)`; q.fillRect(R() * 128, R() * 128, 2, 2); } q.fillStyle = '#eceae2'; q.fillRect(4, 0, 3, 128); q.fillRect(121, 0, 3, 128); if (lanes) for (const [x, w, y, h] of [[62, 2, 0, 128], [66, 2, 0, 128], [33, 2, 14, 60], [94, 2, 14, 60]]) q.fillRect(x, y, w, h); else { q.fillStyle = '#efc552'; q.fillRect(62, 14, 4, 60); } const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = 8; t.encoding = T3.sRGBEncoding; return t; };
  const paveTex = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), R = rng(4); q.fillStyle = '#8b8984'; q.fillRect(0, 0, 64, 64); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const v = 172 + R() * 26 | 0; q.fillStyle = `rgb(${v},${v - 3},${v - 9})`; q.fillRect(i * 32 + 1, j * 32 + 1, 30, 30); } const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = 4; t.encoding = T3.sRGBEncoding; return t; };
  function buildRoads() {
    const mats = {}, pave = GFX.mat({ map: paveTex(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, { roughness: .82, relief: 2.4 }), dirt = GFX.mat({ color: lin(0xa3916c), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }, { roughness: 1 });
    // Under every street lies a wider strip: pavements in the city and the villages, gravel shoulders outside.
    for (const [r, i, under] of B.roads.flatMap((r, i) => [[r, i, true], [r, i, false]])) { const lanes = r.kind === 'highway', m = under ? (r.kind === 'street' ? pave : dirt) : mats[r.kind] || (mats[r.kind] = GFX.mat({ map: roadTex(r.w | 0, lanes), polygonOffset: true, polygonOffsetFactor: lanes ? -6 : -4, polygonOffsetUnits: lanes ? -12 : -8 }, { roughness: .68, relief: 1.2 })), L = r.line, n = L.length, w = under ? r.w + (r.kind === 'street' ? 5 : 2.4) : r.w;
      for (let k = 0; k < n - 1; k += 40) { const v = [], u = [], ix = [], e = Math.min(n - 1, k + 40); for (let q = k; q <= e; q++) { const a = L[r.closed ? (q + n - 2) % (n - 1) : Math.max(0, q - 1)], b = L[r.closed ? (q + 1) % (n - 1) : Math.min(n - 1, q + 1)], p = L[q], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, nz = (b[0] - a[0]) / d; for (const s of [1, -1]) { const x = p[0] + nx * s * w / 2, z = p[1] + nz * s * w / 2; v.push(x, B.ground(x, z) + (under ? .012 : .055) + (i % 7) * .004, z); u.push(s < 0 ? 0 : under ? w / 2 : 1, q * (under ? 4 : .8)); } if (q > k) { const o = (q - k) * 2; ix.push(o - 2, o, o - 1, o - 1, o, o + 1); } }
        const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); const q = new T3.Mesh(g, m); q.receiveShadow = true; root.add(q); } }
  }

  // ---------- all buildings from afar, in one drawing ----------
  let boxInst = null, roofInst = null, topInst = null; const roofIndex = new Map(), topIndex = new Map(), wallMats = new Map(), ZERO = new T3.Matrix4().makeScale(0, 0, 0);
  // Which front a building gets (see GFX.facade): tall towers are often glass, homes keep their boards.
  const styleOf = b => { if (b.house) return 6; const h = B.hash(b.id, 77); return b.h > 30 && h < .5 ? 4 : [0, 1, 2, 3, 4, 5][Math.floor(h * 977) % 6]; };
  // from: height at which the simple shape starts (0 for all of it, the first floor when only the lobby is real, the top when nothing of it is needed).
  function setBox(b, from) { if (from && (b.house || from >= b.h)) boxInst.setMatrixAt(b.id, ZERO); else { D.rotation.set(0, b.a, 0); D.position.set(b.x, (from + b.h) / 2, b.z); D.scale.set(b.w, b.h - from, b.d); D.updateMatrix(); boxInst.setMatrixAt(b.id, D.matrix); } boxInst.instanceMatrix.needsUpdate = true; }
  function setRoof(b, on) { const i = roofIndex.get(b); D.rotation.set(0, b.a, 0); D.position.set(b.x, b.h - .05, b.z); D.scale.set(b.w + 1, 2.7, b.d + 1.2); D.updateMatrix(); roofInst.setMatrixAt(i, on ? D.matrix : ZERO); roofInst.instanceMatrix.needsUpdate = true; }
  function buildBoxes() {
    const all = B.boxes, homes = all.filter(b => b.house), tall = all.filter(b => !b.house), geo = box(1, 1, 1), prism = new T3.BufferGeometry(), P = [[-.5, 0, -.5], [.5, 0, -.5], [.5, 0, .5], [-.5, 0, .5], [-.5, 1, 0], [.5, 1, 0]], tri = [[3, 2, 5], [3, 5, 4], [1, 0, 4], [1, 4, 5], [0, 3, 4], [2, 1, 5]].flat(); prism.setAttribute('position', new T3.Float32BufferAttribute(tri.flatMap(i => P[i]), 3)); prism.computeVertexNormals();
    geo.setAttribute('aStyle', new T3.InstancedBufferAttribute(Float32Array.from({ length: all.length }, () => 6), 1)); all.forEach(b => geo.attributes.aStyle.setX(b.id, styleOf(b)));
    boxInst = new T3.InstancedMesh(geo, GFX.facade(GFX.mat({}, { roughness: .85 }), true), all.length); roofInst = new T3.InstancedMesh(prism, GFX.mat({ side: T3.DoubleSide }, { roughness: .6 }), homes.length); homes.forEach((b, i) => { roofIndex.set(b, i); roofInst.setColorAt(i, lin([0xa9513a, 0x5a646e, 0x4c4a4c, 0x8a5038, 0x6b5a4c][b.look])); setRoof(b, true); });
    all.forEach(b => { boxInst.setColorAt(b.id, lin(b.house ? [0xe9e2d0, 0x9fb8c4, 0xb4654c, 0xe6cf93, 0xc2cdb2][b.look] : GFX.FRONTS[styleOf(b)])); setBox(b, 0); });
    topInst = new T3.InstancedMesh(geo, GFX.mat({ color: lin(0xc9c5ba) }, { roughness: .8 }), tall.length); tall.forEach((b, i) => { D.rotation.set(0, 0, 0); D.position.set(b.x + b.w / 2 - 1.55, b.h + 1.4, b.z - b.d / 2 + 4.2); D.scale.set(2.6, 2.8, 2.6); D.updateMatrix(); topInst.setMatrixAt(i, D.matrix); });
    for (const m of [boxInst, roofInst, topInst]) { m.frustumCulled = false; m.userData.noPlatform = true; root.add(m); }
    // The mast on the tallest tower can be seen from the whole island.
    const t = tall.reduce((a, b) => b.h > a.h ? b : a), mast = new T3.Mesh(merge([part(new T3.CylinderGeometry(.25, .7, 26, 8), 0xe9ecec, [0, 13, 0]), part(new T3.CylinderGeometry(.48, .56, 5, 8), 0xd8453b, [0, 9, 0]), part(new T3.CylinderGeometry(.36, .42, 5, 8), 0xd8453b, [0, 19, 0])]), new T3.MeshLambertMaterial({ vertexColors: true })); mast.position.set(t.x - 5, t.h, t.z + 5); root.add(mast);
  }

  // ---------- fuel stations ----------
  function buildStations() {
    const sign = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const q = c.getContext('2d'); q.fillStyle = '#d8453b'; q.fillRect(0, 0, 256, 128); q.fillStyle = '#fff'; q.font = '800 82px Rubik, Arial, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('FUEL', 128, 70); const t = new T3.CanvasTexture(c); t.encoding = T3.sRGBEncoding; return new T3.MeshLambertMaterial({ map: t }); })();
    const p = [part(box(26, .5, 19), 0x5d6064, [0, -.17, 0]), part(box(16, .55, 9), 0xf4f4f0, [0, 5.4, 1]), part(box(16.2, .3, 9.2), 0xd8453b, [0, 5.15, 1]), part(box(12, 3.4, 5), 0xe9e4d6, [0, 1.75, -6.5]), part(box(12.4, .3, 5.4), 0xd8453b, [0, 3.55, -6.5]), part(box(6, 1.7, .1), 0x46677a, [1.6, 1.75, -3.97]), part(box(1.2, 2.3, .1), 0x2d3f49, [-3.7, 1.2, -3.97]), part(box(.35, 7, .35), 0xc9cdcf, [11.6, 3.5, 8.2])];
    for (const x of [-6.5, 6.5]) p.push(part(box(.45, 5.2, .45), 0xdfe2e2, [x, 2.6, 1])); for (const x of [-3.4, 3.4]) p.push(part(box(3.6, .22, 1.3), 0xc6c4bb, [x, .15, 1]), part(box(.8, 1.8, .7), 0xf4f4f0, [x, 1.1, 1]), part(box(.82, .45, .72), 0xd8453b, [x, 1.85, 1]), part(box(.5, .35, .74), 0x1f2a30, [x, 1.4, 1]), part(box(.12, .5, .14), 0x1f2a30, [x + .5, 1.1, 1.2]));
    const g = merge(p), m = new T3.MeshLambertMaterial({ vertexColors: true }), sg = new T3.PlaneGeometry(3.6, 1.8);
    for (const s of B.stations) { const o = new T3.Mesh(g, m), q = new T3.Mesh(sg, sign), c = Math.cos(s.a), n = Math.sin(s.a), at = (x, z) => [s.x + x * c + z * n, s.z - x * n + z * c], ref = { type: 'townWall', m: o }; o.position.set(s.x, B.ground(s.x, s.z) + .1, s.z); o.rotation.y = s.a; o.receiveShadow = true; o.userData.ref = ref; G.T.push(o); q.position.set(11.6, 6.4, 8.45); const q2 = new T3.Mesh(sg, sign); q2.position.set(11.6, 6.4, 7.95); q2.rotation.y = PI; o.add(q, q2); root.add(o);
      const ring = (x, z, r, y1) => { const [px, pz] = at(x, z); G.O.push({ type: 'pole', x: px, z: pz, r, y1 }); }; for (const x of [-4.2, 0, 4.2]) ring(x, -6.6, 2.5, 3.6); for (const x of [-6.5, 6.5]) ring(x, 1, .3, 5); for (const x of [-3.4, 3.4]) ring(x, 1, .6, 2.1); ring(11.6, 8.2, .25, 7); s.pump = at(0, 5.5); }
  }

  // ---------- sea and beach ----------
  const sea = { time: { value: 0 }, amp: { value: .35 }, level: { value: 0 } }; let seaMat = null;
  const seaTop = (x, z) => B.seaTop(x, z, sea.time.value, sea.amp.value, sea.level.value);
  function buildSea() {
    const swell = 'float swell(float d,float a,float t,float A){float p=d*.075+t*.75+sin(a*9.)*1.4+sin(a*23.+t*.1)*.6;float s=.5+.5*sin(p);return A*(pow(s,2.6)*1.5-.35)*smoothstep(-40.,30.,d)+A*.22*sin(d*.21+t*1.3+a*60.);}';
    seaMat = new T3.ShaderMaterial({ side: T3.DoubleSide, transparent: true, depthWrite: false, uniforms: Object.assign({ haze: { value: new T3.Color(0xdaf4ff) }, near: { value: 0 }, far: { value: 1900 } }, sea), vertexShader: `uniform float time,amp,level;attribute vec3 info;varying vec3 vW;varying float vD,vA,vH;${swell}
      void main(){vD=info.x;vA=info.y;vH=info.z;vec3 p=position;p.y=${DOWN.toFixed(2)}+level+swell(vD,vA,time,amp);vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform float time,amp,level,near,far;uniform vec3 haze;varying vec3 vW;varying float vD,vA,vH;${swell}
      float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
      ${GFX.WATER}
      void main(){float s0=swell(vD,vA,time,amp),dp=${DOWN.toFixed(2)}+level+s0-vH;if(dp<-.02)discard;vec2 q=vW.xz;float dist=distance(cameraPosition,vW),fine=smoothstep(420.,40.,dist),e=1.5,dx=(swell(vD+e,vA,time,amp)-s0)/e;vec2 o=normalize(q);float r=ns(q*.35+time*.5)*.6+ns(q*.9-time*.7)*.4;
        vec3 rip=waveNormal(q,time,fine);vec3 n=normalize(vec3(-o.x*dx,1.,-o.y*dx)+vec3(rip.x,0.,rip.z)*(.35+.65*smoothstep(1500.,80.,dist))),v=normalize(cameraPosition-vW);
        float crest=smoothstep(.62,1.15,s0/max(amp,.05))*smoothstep(130.,10.,vD);
        vec3 c=mix(vec3(.20,.62,.56),vec3(.008,.12,.23),smoothstep(.2,9.,dp));c=waterShade(c,n,v,crest+smoothstep(.0,.7,s0)*.4);
        float foam=smoothstep(.55,.0,dp+(r-.5)*.5)+crest*smoothstep(.38,.62,r);foam+=smoothstep(.62,.8,r)*smoothstep(3.,.3,dp)*.5;foam=clamp(foam,0.,1.);
        c=mix(c,vec3(.93,.96,.97),foam*.92);float f=smoothstep(420.,far,dist);gl_FragColor=vec4(mix(c,haze,f),max(clamp(.42+dp*.22,0.,.97),max(foam*.9,f)));}` });
    const rows = [-130, -95, -70, -52, -40]; for (let d = -34; d < 60; d += 3) rows.push(d); for (let d = 60; d < 190; d += 9) rows.push(d); rows.push(230, 320, 480, 760, 1300, 2600); const SECT = 24, PER = 26, n = rows.length;
    for (let s = 0; s < SECT; s++) { const v = [], info = [], ix = []; for (let i = 0; i <= PER; i++) { const a = (s + i / PER) / SECT * PI * 2, c = B.coast(a); for (const d of rows) { const x = Math.cos(a) * (c + d), z = Math.sin(a) * (c + d); v.push(x, DOWN, z); info.push(d, a > PI ? a - PI * 2 : a, B.ground(x, z)); } } for (let i = 0; i < PER; i++) for (let k = 0; k < n - 1; k++) { const p = i * n + k; ix.push(p, p + n, p + 1, p + 1, p + n, p + n + 1); } const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); g.setAttribute('info', new T3.Float32BufferAttribute(info, 3)); g.setIndex(ix); const m = new T3.Mesh(g, seaMat); m.renderOrder = 3; m.raycast = () => {}; root.add(m); }
    // Sunshades and chairs near the four beach roads, and palms along the whole shore.
    const p = [], R = rng(9); for (const b of B.beaches) for (let i = 0; i < 14; i++) { const a = b.a + (i - 6.5) * .009 + .004, r = B.coast(a) - 30 - (i % 3) * 11, x = Math.cos(a) * r, z = Math.sin(a) * r, y = B.ground(x, z), c = [0xd9534a, 0x2f7d8c, 0xe5b53c, 0xf1eee4][i % 4]; p.push(part(new T3.CylinderGeometry(.05, .05, 2.5, 6), 0xe9e6dc, [x, y + 1.2, z]), part(new T3.ConeGeometry(1.8, .6, 10), c, [x, y + 2.5, z]), part(box(.75, .12, 1.9), 0xf1eee4, [x + 1.4, y + .34, z], [0, .3, 0]), part(box(.75, .75, .1), 0xf1eee4, [x + 1.15, y + .64, z - .9], [-.5, .3, 0])); G.O.push({ type: 'pole', x, z, r: .12, y0: y, y1: y + 2.3 }); }
    const palm = []; for (let i = 0; i < 7; i++) palm.push(part(new T3.CylinderGeometry(.2 - i * .012, .24 - i * .012, 1.05, 7), i % 2 ? 0x9a7a52 : 0x8a6b46, [Math.sin(i * .28) * i * .14, i + .5, 0], [0, 0, -.1 - i * .02])); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, x = .95; for (let k = 0; k < 3; k++) palm.push(part(box(1.15, .05, .55 - k * .13), k % 2 ? 0x4f9a3f : 0x5fae48, [x + Math.cos(a) * (.6 + k * .95), 7.15 + .12 - k * k * .24, Math.sin(a) * (.6 + k * .95)], [0, -a, -.12 - k * .3])); }
    const pg = merge(palm), spots = []; for (let i = 0; i < 420; i++) { const a = R() * PI * 2, r = B.coast(a) - 62 - R() * 30, x = Math.cos(a) * r, z = Math.sin(a) * r; if (B.roadGap(x, z) > 4) spots.push([x, z, .85 + R() * .5, R() * 6]); } const palms = new T3.InstancedMesh(pg, new T3.MeshLambertMaterial({ vertexColors: true }), spots.length); spots.forEach(([x, z, s, r], i) => { const y = B.ground(x, z); D.position.set(x, y - .1, z); D.rotation.set(0, r, 0); D.scale.setScalar(s); D.updateMatrix(); palms.setMatrixAt(i, D.matrix); G.O.push({ type: 'palm', x, z, r: .3, y0: y, y1: y + 6 }); }); palms.frustumCulled = false; root.add(palms, new T3.Mesh(merge(p), new T3.MeshLambertMaterial({ vertexColors: true })));
  }

  // ---------- trees and rocks of one map square ----------
  const treeId = (i, j, n) => (j * SIDE + i) * 256 + n; let treeGeo = null, barkMat = null, leafMat = null, rockGeo = null, rockMat = null;
  const wild = (x, z) => !(B.inland(x, z) < 96 || x * x + z * z < 270400 || B.roadGap(x, z) < 6 || B.villages.some(v => Math.abs(v.x - x) < 135 && Math.abs(v.z - z) < 195) || B.stations.some(s => Math.hypot(s.x - x, s.z - z) < 24));
  function treesOf(i0, j0) { const cx = i0 * CHUNK - 2200, cz = j0 * CHUNK - 2200, list = []; for (let i = 0; i < 15; i++) for (let j = 0; j < 15; j++) { const x = cx + (i + B.hash(cx + i * 7, cz + j * 13)) * 13.3, z = cz + (j + B.hash(cx + i * 17 + 3, cz + j * 5)) * 13.3, h = B.hash(x * 9, z * 9), id = treeId(i0, j0, i * 15 + j); if (!wild(x, z)) { continue; } if (forestAt(x, z) + h * .16 < .53) { if (h > .9) list.push({ rock: true, x, z, s: .8 + h * .9, spin: h * 90 }); continue; } list.push({ id, x, z, y: B.ground(x, z), h: 15 + h * 12, rad: 3.6 + h * 2.6, tw: .6 + h * .4, spin: h * 40, type: h < .28 ? 1 : h < .4 ? 2 : 0 }); }
    // Garden and street trees in the city and the villages.
    for (let n = 0; n < 30; n++) { const x = cx + B.hash(cx + n, cz + 77) * 200, z = cz + B.hash(cz + n, cx + 31) * 200, city = x * x + z * z < 240000, village = B.villages.some(v => Math.abs(v.x - x) < 130 && Math.abs(v.z - z) < 185); if (!city && !village || B.roadGap(x, z) < 3 || Math.hypot(x - B.PARK.x, z - B.PARK.z) < 34 || B.stations.some(s => Math.hypot(s.x - x, s.z - z) < 20) || sitesNear(x, z, 30).some(b => { const c = b.rot % 2, hx = (c ? b.d : b.w) / 2, hz = (c ? b.w : b.d) / 2, g = b.house ? 5.4 : 2.6; return Math.abs(x - b.x) < hx + g && Math.abs(z - b.z) < hz + g; })) continue; const h = B.hash(x * 5, z * 3); list.push({ id: treeId(i0, j0, 226 + n), x, z, y: B.ground(x, z), h: 10 + h * 4, rad: 2.5 + h, tw: .45 + h * .2, spin: h * 40, type: h < .3 ? 2 : 0 }); }
    return list; }
  const GONE = new T3.Matrix4().makeScale(0, 0, 0), trees = {
    show(t, on) { for (const q of t.parts || []) { q.m.setMatrixAt(q.i, on ? q.at : GONE); q.m.instanceMatrix.needsUpdate = true; } }, update() {},
    loose(t) { const g = new T3.Group(), trunk = new T3.Mesh(treeGeo[t.type][0], barkMat), crown = new T3.Mesh(treeGeo[t.type][1], leafMat); trunk.scale.set(t.tw, t.h * .82, t.tw); crown.position.y = t.h * .72; crown.scale.setScalar(t.rad); trunk.rotation.y = crown.rotation.y = t.spin; g.add(trunk, crown); g.position.set(t.x, t.y, t.z); return g; } };
  const live = new Map(); // trees that exist right now, by number

  // ---------- map squares ----------
  const chunks = new Map(), mark = (i, j, on) => { mask.image.data[(j * SIDE + i) * 4] = on ? 255 : 0; mask.needsUpdate = true; };
  function build(i, j) {
    const x = i * CHUNK - 2200, z = j * CHUNK - 2200, all = treesOf(i, j), list = all.filter(t => !t.rock), rocks = all.filter(t => t.rock), c = { i, j, mesh: patch(x, z, CHUNK, 25, landMat, true), parts: [], O: [], T: [], ids: [], climbs: [] }, mid = B.ground(x + 100, z + 100), ball = () => new T3.Sphere(new T3.Vector3(x + 100, mid + 12, z + 100), 170); root.add(c.mesh);
    for (const t of list) { const top = t.y + t.h * .72 + t.rad * 1.6, ref = { type: 'tree', id: t.id, x: t.x, z: t.z, y: t.y, r: t.tw * .62, hp: 3, y1: t.y + t.h + 1, crowd: t, climb: { x: t.x, z: t.z, topY: top } }; ref.trunk = { type: 'treeTrunk', x: t.x, z: t.z, r: t.tw * .62, y0: t.y, y1: t.y + t.h + 1, tree: ref }; ref.extra = [{ type: 'treeCanopy', x: t.x, z: t.z, hx: t.rad * 1.08, hz: t.rad * 1.04, y0: top - .55, y1: top }]; t.ref = ref; if (G.felled.has(t.id)) { t.gone = true; continue; } live.set(t.id, ref); c.ids.push(t.id); c.O.push(ref.trunk, ref.extra[0]); c.climbs.push(ref.climb); }
    for (const kind of [0, 1, 2]) { const L = list.filter(q => q.type === kind); if (!L.length) continue; for (const crown of [0, 1]) { const g = treeGeo[kind][crown].clone(); g.boundingSphere = ball(); const m = new T3.InstancedMesh(g, crown ? leafMat : barkMat, L.length); L.forEach((q, n) => { D.rotation.set(0, q.spin, 0); D.position.set(q.x, q.y + (crown ? q.h * .72 : -.3), q.z); if (crown) D.scale.setScalar(q.rad); else D.scale.set(q.tw, q.h * .84, q.tw); D.updateMatrix(); (q.parts = q.parts || []).push({ m, i: n, at: D.matrix.clone() }); m.setMatrixAt(n, q.gone ? GONE : D.matrix); }); root.add(m); c.parts.push(m); } }
    if (rocks.length) { const g = rockGeo.clone(); g.boundingSphere = ball(); const m = new T3.InstancedMesh(g, rockMat, rocks.length); rocks.forEach((q, n) => { const y = B.ground(q.x, q.z); D.rotation.set(0, q.spin, 0); D.position.set(q.x, y + .25 * q.s, q.z); D.scale.set(q.s, q.s * .7, q.s); D.updateMatrix(); m.setMatrixAt(n, D.matrix); c.O.push({ type: 'rockSolid', x: q.x, z: q.z, r: q.s * .8, y0: y, y1: y + q.s * .8, stone: true }); }); root.add(m); c.parts.push(m); }
    G.O.push(...c.O); G.climb.push(...c.climbs); chunks.set(i + ',' + j, c); mark(i, j, true);
  }
  function drop(k) { const c = chunks.get(k); root.remove(c.mesh); c.mesh.geometry.dispose(); for (const m of c.parts) { root.remove(m); m.geometry.dispose(); m.dispose(); } G.dropO(c.O); const out = new Set(c.climbs), keep = G.climb.filter(q => !out.has(q)); G.climb.length = 0; G.climb.push(...keep); for (const id of c.ids) live.delete(id); chunks.delete(k); mark(c.i, c.j, false); }
  function streamLand(x, z, many) {
    const V = VIEW[level].chunks, a = clamp(Math.floor((x + 2200) / CHUNK), 0, SIDE - 1), b = clamp(Math.floor((z + 2200) / CHUNK), 0, SIDE - 1), want = [];
    for (let i = Math.max(0, a - V); i <= Math.min(SIDE - 1, a + V); i++) for (let j = Math.max(0, b - V); j <= Math.min(SIDE - 1, b + V); j++) if (!chunks.has(i + ',' + j)) want.push([Math.hypot(i * CHUNK - 2100 - x, j * CHUNK - 2100 - z), i, j]);
    want.sort((p, q) => p[0] - q[0]).slice(0, many).forEach(q => build(q[1], q[2])); if (!want.length || many > 3) for (const [k, c] of [...chunks]) if (Math.abs(c.i - a) > V + 1 || Math.abs(c.j - b) > V + 1) { drop(k); if (many < 4) break; }
  }

  // ---------- homes and tall buildings you can walk into ----------
  const cells = new Map(), CELL = 60, ck2 = (a, b) => (a + 100) * 1000 + b, sites = new Map(), lifts = []; for (const b of B.boxes) { const k = ck2(Math.floor(b.x / CELL), Math.floor(b.z / CELL)); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(b); }
  function sitesNear(x, z, r) { const list = []; for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) for (const q of cells.get(ck2(a, b)) || []) if (Math.hypot(q.x - x, q.z - z) < r) list.push(q); return list; }
  const state = new Map(), stateOf = b => { if (!state.has(b.id)) state.set(b.id, { open: new Set(), loot: null }); return state.get(b.id); };
  // What of a tower is drawn for a player at x, y, z: its real floors from nearby, else the simple front above the lobby.
  let lastX = 0, lastY = 0, lastZ = 0;
  function see(s, x, y, z) {
    if (!s.up) return; const b = s.b, V = VIEW[level], off = Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2)), close = off < V.real + (s.close ? 6 : 0);
    s.close = close; if (s.up.show(y, close, off < V.inside * .6, V.reach)) setBox(b, close ? b.h : CI.STORY(1));
  }
  function openSite(b) {
    const s = { b, O: [], T: [], far: [], groups: [], h: null, chests: [], lift: null }, take = o => { s.O.push(...o.O); s.T.push(...o.T); s.far.push(...o.far); s.groups.push(o.g); if (o.h) s.h = o.h; }, st = stateOf(b), y = B.ground(b.x, b.z) + .04 > .06 ? B.ground(b.x, b.z) + .04 : 0, spots = [];
    if (b.house) { take(CI.placeCopy(CI.homeCopy(b.floors, b.look, b.garage), b.x, y, b.z, b.rot, root)); setRoof(b, false); setBox(b, 1); if (B.hash(b.id, 5) < (b.village ? .5 : .42)) spots.push([s.h.chest.x, s.h.chest.z, s.h.chest.y, !!b.village]); }
    else {
      const st = styleOf(b), office = b.floors > 7, front = k => { if (!wallMats.has(k)) wallMats.set(k, GFX.facade(GFX.mat({ color: lin(GFX.FRONTS[st]) }, { roughness: .8 }), false, st)); return wallMats.get(k); }, o = CI.placeCopy(CI.towerCopy(b.w, b.d, office), b.x, y, b.z, 0, root); o.T[0].material = front(st); take(o);
      take(CI.placeCopy(CI.roofCopy(b.w, b.d, b.floors % 2 === 1), b.x, b.h, b.z, 0, root)); s.up = CI.floorsOf(b.w, b.d, office, b.floors, b.id, front('up' + st), st === 4, b.x, b.z, root); s.O.push(...s.up.O); s.T.push(...s.up.T); s.groups.push(s.up.g); setBox(b, CI.STORY(1)); see(s, lastX, lastY, lastZ);
      s.groups.push(CI.ladder(b.h, root, b.x - b.w / 2 - .3, 0, b.z)); s.climb = { x: b.x - b.w / 2 - .45, z: b.z, topY: b.h + .15, reach: 1.25 }; G.climb.push(s.climb);
      s.lift = { x: b.x + b.w / 2 - 1.55, z: b.z - b.d / 2 + 4.2, h: b.h, floors: b.floors }; lifts.push(s.lift);
      const room = (k, side) => [b.x + side * b.w / 4, b.z + b.d / 2 - 2.2, CI.STORY(k), false]; spots.push(room(1, 1), room(2, -1)); if (B.hash(b.id, 8) < .6) spots.push([b.x, b.z - 1, b.h + .02, true]);
      for (let k = 3; k < b.floors && spots.length < 7; k++) if (B.hash(b.id, 60 + k) < .34) spots.push(room(k, k % 2 ? 1 : -1)); // a chest number has room for 7 in one building
    }
    if (s.h) G.houses.push(s.h); G.O.push(...s.O); G.T.push(...s.T);
    spots.forEach(([x, z, h, rich], i) => { if (st.open.has(i)) return; const c = G.chest(x, z, h, rich, b.id * 7 + i); c.site = st; c.spot = i; c.indoors = !b.house && h < b.h;  s.chests.push(c); });
    if (!st.loot) { st.loot = []; const f = b.house ? y + .25 : .15; for (let i = 0; i < 2; i++) if (B.hash(b.id, 20 + i) < .6) st.loot.push({ k: i ? 'a' : 'm', a: i ? 1 + Math.floor(B.hash(b.id, 30) * 7) : Math.floor(B.hash(b.id, 31) * 3), x: b.x + (B.hash(b.id, 40 + i) - .5) * 5, z: b.z + (B.hash(b.id, 50 + i) - .5) * 3 + (b.house ? 0 : 3), y: f }); }
    s.items = st.loot.map(q => { const o = G.loot(q.k, q.x, q.z, q.a, 0, q.y); o.spec = q; return o; }); st.loot = []; sites.set(b.id, s);
  }
  function closeSite(id) {
    const s = sites.get(id), b = s.b, st = stateOf(b); G.dropO(s.O); const T = new Set(s.T); for (let i = G.T.length - 1; i >= 0; i--) if (T.has(G.T[i])) G.T.splice(i, 1); for (const g of s.groups) root.remove(g); if (s.up) s.up.drop(); if (s.h) { const i = G.houses.indexOf(s.h); if (i >= 0) G.houses.splice(i, 1); } if (s.climb) { const i = G.climb.indexOf(s.climb); if (i >= 0) G.climb.splice(i, 1); } if (s.lift) lifts.splice(lifts.indexOf(s.lift), 1);
    for (const c of s.chests) { if (c.open) st.open.add(c.spot); G.dropChest(c); } st.loot = s.items.filter(o => G.dropLoot(o)).map(o => o.spec); setBox(b, 0); if (b.house) setRoof(b, true); sites.delete(id);
  }
  const unit = box(1, 1, 1), invisible = new T3.MeshBasicMaterial();
  let siteT = 0; function streamSites(x, z, y, many) {
    lastX = x; lastY = y; lastZ = z;
    const R = VIEW[level].sites, want = sitesNear(x, z, R).filter(b => !sites.has(b.id)).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z)); for (const b of want.slice(0, many)) openSite(b);
    let n = 0; for (const s of [...sites.values()]) { const d = Math.hypot(s.b.x - x, s.b.z - z); if (d > R + 25) { closeSite(s.b.id); if (++n >= many) break; } } const I = VIEW[level].inside; for (const s of sites.values()) { see(s, x, y, z); const d = Math.hypot(s.b.x - x, s.b.z - z); for (const [m, kind] of s.far) m.visible = kind === 'inside' ? d < I + s.b.w / 2 : d < I * 1.7; }
  }
  // Is there a tall building or a home between two points? Used where the real walls are not built.
  function blocked(o, d, far) { let best = far; for (let s = 0; s <= far + 40; s += 40) for (const b of sitesNear(o.x + d.x * Math.min(s, far), o.z + d.z * Math.min(s, far), 45)) { if (sites.has(b.id)) continue; const c = b.rot % 2, hx = (c ? b.d : b.w) / 2, hz = (c ? b.w : b.d) / 2; let a = 0, e = best; for (const [p, v, lo, hi] of [[o.x, d.x, b.x - hx, b.x + hx], [o.z, d.z, b.z - hz, b.z + hz], [o.y, d.y, 0, b.h]]) { if (Math.abs(v) < 1e-7) { if (p < lo || p > hi) { a = 1; e = 0; } continue; } const t0 = (lo - p) / v, t1 = (hi - p) / v; a = Math.max(a, Math.min(t0, t1)); e = Math.min(e, Math.max(t0, t1)); } if (a <= e && a < best) best = a; } return best < far ? best : Infinity; }

  // ---------- map picture ----------
  const picture = document.createElement('canvas'); picture.width = picture.height = 1100;
  function drawPicture() { const S = 1100, q = picture.getContext('2d'), s = S / 4400, small = document.createElement('canvas'); small.width = small.height = 440; const w = small.getContext('2d'), img = w.createImageData(440, 440); for (let i = 0; i < 440; i++) for (let j = 0; j < 440; j++) { const x = i * 10 - 2200, z = j * 10 - 2200, d = B.inland(x, z), k = (j * 440 + i) * 4, h = d > 130 ? (B.ground(x, z)) * .5 : 0, f = d > 100 && x * x + z * z > 270000 && forestAt(x, z) > .5, c = d < -60 ? [27, 104, 150] : d < 0 ? [58, 150, 186] : d < 80 ? [228, 208, 155] : f ? [84, 139, 62] : [134, 187, 88]; img.data.set([c[0] + h, c[1] + h, c[2] + h, 255], k); } w.putImageData(img, 0, 0); q.drawImage(small, 0, 0, S, S); q.translate(S / 2, S / 2); q.scale(s, s); for (const b of B.boxes) { q.fillStyle = b.house ? '#b5573f' : b.floors > 7 ? '#5f6c78' : '#8c8375'; const c = b.rot % 2; q.fillRect(b.x - (c ? b.d : b.w) / 2, b.z - (c ? b.w : b.d) / 2, c ? b.d : b.w, c ? b.w : b.d); } q.lineJoin = 'round'; for (const [k, color] of [[1.5, '#f4efdc'], [1, '#565b60']]) { q.strokeStyle = color; for (const r of B.roads) { q.lineWidth = r.w * k; q.beginPath(); r.line.forEach((p, i) => i ? q.lineTo(p[0], p[1]) : q.moveTo(p[0], p[1])); q.stroke(); } } q.fillStyle = '#d8453b'; q.strokeStyle = '#fff'; q.lineWidth = 5; for (const p of B.stations) { q.beginPath(); q.arc(p.x, p.z, 17, 0, 7); q.fill(); q.stroke(); } }

  function init(hooks) {
    G = hooks; G.scene.add(root); CI.init(hooks); landMat = GFX.mat({ vertexColors: true, map: CW.textures.grass() }, { roughness: .95, relief: 2.2, env: .3 }); landMat.onBeforeCompile = flooded; const far = patch(-2200, -2200, 4400, 88, hideNear(GFX.mat({ vertexColors: true, map: landMat.map }, { roughness: .95, relief: 0, env: .3 }))); far.frustumCulled = false; root.add(far);
    treeGeo = [0, 1, 2].map(t => [CW.trunkGeometry(t, false), CW.crownGeometry(t, false)]); barkMat = GFX.mat({ vertexColors: true }, { roughness: 1, env: .3 }); leafMat = CW.windy(GFX.mat({ vertexColors: true }, { roughness: .72, env: .35 }), .05); rockGeo = CW.rockGeometry(3); rockMat = GFX.mat({ vertexColors: true }, { roughness: .88 });
    buildRoads(); buildBoxes(); buildStations(); buildSea(); drawPicture();
    G.cars = CWCARS.CARS.map((q, i) => CI.car(q.kind, q.x, q.z, q.a, CI.PAINT[(i * 3) % CI.PAINT.length]));
    const list = []; for (let x = -2000; x < 2000; x += 34) for (let z = -2000; z < 2000; z += 34) { const px = x + B.hash(x, z) * 30, pz = z + B.hash(z, x) * 30; if (forestAt(px, pz) > .47 && wild(px, pz) && B.roadGap(px, pz) > 9) list.push([px, pz]); } const cone = new T3.InstancedMesh(new T3.ConeGeometry(1, 1, 5, 1, true), hideNear(new T3.MeshLambertMaterial(), true), list.length); list.forEach(([x, z], i) => { const h = B.hash(x * 3, z * 3); D.rotation.set(0, h * 9, 0); D.position.set(x, B.ground(x, z) + 9 + h * 4, z); D.scale.set(8 + h * 5, 19 + h * 8, 8 + h * 5); D.updateMatrix(); cone.setMatrixAt(i, D.matrix); cone.setColorAt(i, col.set(h < .4 ? 0x3f7a35 : 0x5a963c).convertSRGBToLinear()); }); cone.frustumCulled = false; root.add(cone);
    // Everything the rest of the game asks about the map.
    const lineOf = r => ({ w: r.w, closed: r.closed, line: r.line.map(p => ({ x: p[0], z: p[1] })) });
    Object.assign(CI, { LAND: 2000, EDGE: 2030, HILLS: [B.PARK], hill: B.ground, inTown: () => true, onPier: () => false, paved: (x, z) => B.roadGap(x, z) < .6 || B.stations.some(s => Math.hypot(s.x - x, s.z - z) < 14), fast: (x, z) => { const q = B.roadAt(x, z); return q.d < 0 && q.r.kind === 'highway'; }, roadGap: B.roadGap, ROADS: B.roads.map(lineOf), carReach: () => VIEW[level].car, refresh() {}, watch() {}, update() {} });
  }
  // Called every frame with the place to build around (the player, or the turtle at the start).
  function update(p, quality, dt, amp, rise, water) { wet.wFront.value = water && water.on ? water.front : 9999; wet.wLift.value = water && water.on ? water.height + water.rise : 0; wet.wTime.value = sea.time.value; level = VIEW[quality] ? quality : 'balanced'; seaMat.uniforms.far.value = VIEW[level].far; sea.time.value += dt; sea.amp.value += (amp - sea.amp.value) * Math.min(1, dt * .1); sea.level.value += (rise - sea.level.value) * Math.min(1, dt * .1); streamLand(p.x, p.z, 1); siteT -= dt; if (siteT <= 0) { siteT = .06; if (p.y < 160) streamSites(p.x, p.z, p.y, 1); else if (sites.size) closeSite(sites.keys().next().value); } }
  const reset = () => { for (const k of [...sites.keys()]) closeSite(k); state.clear(); for (const k of [...chunks.keys()]) drop(k); };
  const jump = (x, z) => { streamLand(x, z, 99); streamSites(x, z, 0, 99); };
  // Places worth going to, near a point.
  function placeNear(x, z, r, limit) { const list = []; for (let i = 0; i < 14; i++) { const b = B.boxes[Math.floor(Math.random() * B.boxes.length)], d = Math.hypot(b.x - x, b.z - z); if (d < r && Math.hypot(b.x, b.z) < limit) list.push(b); } if (list.length) return list[0]; const n = sitesNear(x, z, 260).filter(b => Math.hypot(b.x, b.z) < limit); return n.length ? n[Math.floor(Math.random() * n.length)] : null; }
  const doorOf = b => { const f = [[0, 1], [1, 0], [0, -1], [-1, 0]][b.rot], u = b.house ? -1.47 : 0, c = [1, 0, -1, 0][b.rot], s = [0, 1, 0, -1][b.rot]; return [b.x + u * c + f[0] * (b.d / 2 + 1.6), b.z - u * s + f[1] * (b.d / 2 + 1.6)]; };
  return { root, init, update, reset, jump, seaTop, sea, trees, tree: id => live.get(id), sites, state: stateOf, sitesNear, lifts, blocked, picture, placeNear, doorOf, VIEW, chunks, get level() { return level; } };
})();
