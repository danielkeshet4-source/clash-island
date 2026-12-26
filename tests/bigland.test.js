const { test } = require('node:test');
const assert = require('node:assert/strict');
const B = require('../bigland');

test('land: homes stand on flat ground, clear of the roads and of each other', () => {
  for (const b of B.boxes) { assert.ok(Math.abs(B.ground(b.x, b.z) + .04) < .06, 'uneven at ' + b.x + ',' + b.z); assert.ok(B.roadGap(b.x, b.z) > 5); }
  for (const b of B.boxes) for (const c of B.boxes) if (c.id > b.id) assert.ok(Math.hypot(b.x - c.x, b.z - c.z) > 10);
});
test('land: eight big villages, a big city, fifteen fuel stations and 150 cars', () => {
  assert.equal(B.villages.length, 8); for (const v of B.villages) assert.ok(v.homes >= 80);
  assert.ok(B.boxes.filter(b => !b.village).length > 350); assert.ok(B.boxes.filter(b => b.floors > 7).length >= 25); assert.equal(B.stations.length, 15); assert.equal(B.parked.length, 150);
});
test('land: the beach slopes gently into the sea', () => {
  for (let a = 0; a < 6.28; a += .1) { const c = B.coast(a), at = r => B.ground(Math.cos(a) * r, Math.sin(a) * r); assert.ok(at(c - 100) > -.3); assert.ok(Math.abs(at(c) - B.SEA_Y) < .2); assert.ok(at(c + 100) < B.SEA_Y - 4); }
});
