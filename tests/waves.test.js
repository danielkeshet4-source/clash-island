const { test } = require('node:test');
const assert = require('node:assert/strict');
const { WAVES, SEA, HILLS, waveAt, surface, hill } = require('../waves');
const BIG = require('../bigland');

test('waves: calm, warning, in, hold and out follow each other for every wave', () => {
  assert.equal(waveAt(0).phase, 'calm'); assert.equal(waveAt(WAVES[0].at - 5).phase, 'warn');
  WAVES.forEach((w, i) => {
    assert.equal(waveAt(w.at + 10).phase, 'in');
    if (i < WAVES.length - 1) { assert.equal(waveAt(w.at + 34).phase, 'hold'); assert.equal(waveAt(w.at + 45).phase, 'out'); assert.equal(waveAt(w.at + 60).phase, 'calm'); assert.ok(waveAt(w.at + 60).next.warn); }
  });
  assert.equal(waveAt(WAVES[14].at + 40).phase, 'rise');
});
test('waves: fifteen of them, each higher and further in, never jumping', () => {
  assert.equal(WAVES.length, 15);
  for (let i = 1; i < 15; i++) { assert.ok(WAVES[i].reach < WAVES[i - 1].reach); assert.ok(WAVES[i].height > WAVES[i - 1].height); }
  let last = waveAt(0).front; for (let t = 1; t < WAVES[14].at + 28; t++) { const f = waveAt(t).front; assert.ok(Math.abs(f - last) < 16, t + ' ' + (f - last)); last = f; }
});
test('waves: land that was taken stays under water, the rest stays dry', () => {
  const t = WAVES[6].at + 60, s = waveAt(t);
  assert.ok(surface(s, 1300, 0) > .5); assert.equal(surface(s, 900, 0), -99); assert.equal(surface(waveAt(20), SEA + 50, 0), -99);
});
test('waves: the end covers the park hill and the tallest tower', () => {
  const h = HILLS[0], end = WAVES[14].at + 30; assert.ok(hill(h.x, h.z) > 14);
  assert.ok(surface(waveAt(end + 5), h.x, h.z) < 12); assert.ok(surface(waveAt(end + 230), 0, 0) > Math.max(...BIG.boxes.map(b => b.h)));
});
test('waves: when the last one has arrived only roofs and the park hill are dry', () => {
  const s = waveAt(WAVES[14].at + 30), P = BIG.PARK; let dry = 0, land = 0;
  for (let x = -1900; x < 1900; x += 23) for (let z = -1900; z < 1900; z += 23) { if (Math.hypot(x - P.x, z - P.z) < P.r) continue; land++; if (surface(s, x, z) < BIG.ground(x, z) + .3) dry++; }
  assert.equal(dry, 0, dry + ' of ' + land);
});
