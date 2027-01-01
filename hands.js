// First-person arms cut out of the character you wear, so the hands on the weapon are really yours.
// index.html lists every place a hand belongs in ICPAWS: {m: the plain stand-in pieces, to, p: hand, t: where the arm leaves the screen, c: holds from below, r: round a handle}.
(() => {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z), slots = window.ICPAWS || [];
  // Size on the screen, where along the hand the grip sits, and the colours of the plain hands shown until the look has arrived.
  const LOOK = {
    default: { k: .9, hand: 0xd69466, arm: 0xd6d2c5 }, rabbit: { k: .8, at: 1.22, hand: 0x26242a, arm: 0x1f1d22 }, chicken: { k: .46, at: .98, hand: 0xe9e2d4, arm: 0xddd6c8 },
    king: { k: .9, hand: 0xd69466, arm: 0xe9e1da }, neon: { k: .9, hand: 0xd69466, arm: 0xd9602f }, poodle: { k: .72, hand: 0xe08a44, arm: 0xd9772f }
  };
  const look = id => LOOK[id] || LOOK.default;
  let worn = '', made = {}, tints = [];

  // One arm as a mesh of its own. Its middle is the grip, the fingers point to -Z and the thumb is up.
  function cut(id, model, side) {
    const nodes = model.nodes, fore = nodes['fore_' + side], arm = nodes['arm_' + side], wing = nodes['wing_' + side], sign = side === 'L' ? 1 : -1;
    const H = wing ? WING : HAND[id] || HAND.default, grip = V(H[0] * sign, H[1], H[2]), dir = grip.clone().normalize();
    grip.multiplyScalar(look(id).at || 1);
    const up = V(0, 0, 1).addScaledVector(dir, -dir.z).normalize(), turn = new THREE.Matrix4().makeBasis(V().crossVectors(up, dir).multiplyScalar(-1), up, dir.clone().multiplyScalar(-1)).transpose();
    if (turn.determinant() < 0) return null;
    const place = turn.multiply(new THREE.Matrix4().makeTranslation(-grip.x, -grip.y, -grip.z)), out = new THREE.Group();
    const add = (geometry, material) => { const m = new THREE.Mesh(geometry, hand(material)); m.frustumCulled = false; out.add(m); };
    if (wing || fore && fore.o.children.some(c => c.isMesh)) {
      // A model made of stiff pieces: take the pieces of this arm.
      for (const [o, off] of wing ? [[wing.o, V(0, 0, 0)]] : [[fore.o, V(0, 0, 0)], [arm.o, fore.o.position.clone().multiplyScalar(-1)]])
        for (const c of o.children) if (c.isMesh) add(c.geometry.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(off.x, off.y, off.z)).applyMatrix4(place), c.material);
      return out;
    }
    // A model that bends in one piece: take the triangles that follow this arm.
    model.holder.traverse(s => {
      if (!s.isSkinnedMesh) return;
      const names = s.skeleton.bones.map(b => b.name), a = names.indexOf('arm_' + side), f = names.indexOf('fore_' + side), rest = V().setFromMatrixPosition(s.skeleton.boneInverses[f].clone().invert());
      const at = s.geometry.attributes, J = at.skinIndex, W = at.skinWeight, get = ['getX', 'getY', 'getZ', 'getW'], index = s.geometry.index.array, mine = new Uint8Array(J.count), list = [], to = new Map();
      for (let i = 0; i < J.count; i++) { let w = 0; for (const g of get) { const j = J[g](i); if (j === a || j === f) w += W[g](i); } mine[i] = w > .5 * get.reduce((n, g) => n + W[g](i), 0) ? 1 : 0; }
      for (let i = 0; i < index.length; i += 3) if (mine[index[i]] && mine[index[i + 1]] && mine[index[i + 2]]) for (let k = 0; k < 3; k++) { const v = index[i + k]; if (!to.has(v)) to.set(v, to.size); list.push(to.get(v)); }
      if (!list.length) return;
      const g = new THREE.BufferGeometry(), from = [...to.keys()];
      for (const name of ['position', 'normal', 'uv', 'color']) {
        const q = at[name]; if (!q) continue; const n = q.itemSize, arr = new q.array.constructor(from.length * n);
        from.forEach((v, i) => { for (let c = 0; c < n; c++) arr[i * n + c] = q.array[(q.isInterleavedBufferAttribute ? 0 : v * n) + c]; });
        g.setAttribute(name, new THREE.BufferAttribute(arr, n, q.normalized));
      }
      g.setIndex(list); g.applyMatrix4(new THREE.Matrix4().makeTranslation(-rest.x, -rest.y, -rest.z)).applyMatrix4(place); add(g, s.material);
    });
    return out;
  }
  function hand(material) {
    const m = material.clone(); m.envMap = AR_ENV; m.envMapIntensity = .25; if (material.userData.base) tints.push([m, material]); return m;
  }
  // The arm runs from the hand to t. Held from below, the palm looks up instead of sideways.
  const X = V(), Y = V(), Z = V(), M = new THREE.Matrix4();
  function aim(o, p, t, below, k, rod) {
    Z.copy(t).sub(p).normalize(); if (rod) Y.set(0, 0, -1); else Y.set(below ? -1 : 0, below ? .3 : 1, 0); Y.addScaledVector(Z, -Y.dot(Z)).normalize(); X.crossVectors(Y, Z);
    o.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); o.position.copy(p); o.scale.setScalar(k);
  }
  const plainKit = [rpaw, rsleeve, rbrace, rcuff, lpaw, lsl, lbr, lcuff], kitL = new THREE.Group(), kitR = new THREE.Group(); kit.add(kitL); medkitHand.add(kitR);
  for (const s of slots) { s.arm = new THREE.Group(); s.to.add(s.arm); s.P = V(...s.p); s.T = V(...s.t); }

  function wear(id) {
    worn = id; tints = []; for (const key in made) for (const g of Object.values(made[key])) g && g.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } });
    const model = meG.userData.glb && meG.userData.glb[id], c = look(id), set = made = {};
    set[id] = model ? { L: cut(id, model, 'L'), R: cut(id, model, 'R') } : {};
    const own = set[id].L && set[id].R;
    for (const s of slots) {
      const left = s.T.x < 0; s.arm.clear(); for (const m of s.m) { m.visible = !own; if (m.material.userData.part) m.material.color.setHex(m.material.userData.part === 'fur' ? c.hand : c.arm); }
      if (own) { s.arm.add((left ? set[id].L : set[id].R).clone()); aim(s.arm, s.P, s.T, s.c, c.k, s.r); }
    }
    mkFur.color.setHex(c.hand); mkGi.color.setHex(c.arm); mkLeath.color.setHex(c.arm);
    kitL.clear(); kitR.clear(); for (const m of plainKit) m.visible = !own;
    if (own) { kitL.add(set[id].L.clone()); kitR.add(set[id].R.clone()); aim(kitL, L0, SL, false, c.k * .9); }
    const fat = own && id === 'poodle' ? 1.35 : 1; for (const r of rings) r.scale.set(fat, 1, fat);
  }
  let ready = false;
  const before = mkAnim;
  mkAnim = function (dt, use, p, phase) { before(dt, use, p, phase); aim(kitR, rpaw.position, SR, false, look(worn).k * .9); };
  const draw = camera;
  camera = function (dt) {
    if (mode === 'play') {
      const has = !!(meG.userData.glb && meG.userData.glb[skin]); if (!has) ensureSkin(meG, skin);
      if (worn !== skin || has !== ready) { ready = has; try { wear(skin); } catch (e) { console.error('hands', e); } }
      for (const [m, from] of tints) m.color.copy(from.color);
    }
    return draw(dt);
  };
})();
