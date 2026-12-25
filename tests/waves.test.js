const { test } = require('node:test');
const assert = require('node:assert/strict');
const { WAVES, SEA, waveAt, surface } = require('../waves');

test('waves: calm, warning, in, hold and out follow each other for every wave', () => {
  assert.equal(waveAt(0).phase, 'calm');
  WAVES.forEach((w, i) => {
    assert.equal(waveAt(w.at - 5).phase, 'warn');
    assert.equal(waveAt(w.at + 10).phase, 'in');
    if (i < WAVES.length - 1) { assert.equal(waveAt(w.at + 30).phase, 'hold'); assert.equal(waveAt(w.at + 45).phase, 'out'); assert.equal(waveAt(w.at + 53).on, false); }
  });
  assert.equal(waveAt(400).phase, 'rise');
});
test('waves: each one reaches further in, and dry land stays dry', () => {
  for (let i = 1; i < WAVES.length; i++) assert.ok(WAVES[i].reach < WAVES[i - 1].reach);
  assert.equal(surface(waveAt(WAVES[1].at + 30), 300, 0), -99);
  assert.ok(surface(waveAt(WAVES[1].at + 30), 432, 10) > .5);
  assert.equal(surface(waveAt(20), SEA + 50, 0), -99);
});
test('waves: the water covers the last hill and the tallest trees within eight minutes', () => {
  assert.ok(surface(waveAt(360), 0, 0) < 16);
  assert.ok(surface(waveAt(480), 0, 0) > 33);
  let last = 0; for (let t = 356; t < 500; t++) { const y = surface(waveAt(t), 0, 0); assert.ok(y > last); last = y; }
});
