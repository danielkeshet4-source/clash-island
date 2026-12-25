const { test } = require('node:test');
const assert = require('node:assert/strict');
const { CARS, KINDS, SEATS, fresh, step, bump } = require('../cars');
const world = road => ({ ground: () => 0, road: () => road, depth: () => 0 });
const run = (car, input, seconds, env) => { for (let i = 0; i < seconds * 60; i++) step(car, input, 1 / 60, env); return car; };

test('cars: every car has a known kind, its own number and four seats', () => {
  CARS.forEach((q, i) => { assert.equal(q.id, i); assert.ok(KINDS[q.kind]); assert.equal(SEATS[q.kind].length, 4); });
});
test('cars: faster on a road than on grass, and faster than running', () => {
  for (const kind of Object.keys(KINDS)) {
    const make = () => fresh({ id: 0, kind, x: 0, z: 0, a: 0 });
    const road = run(make(), { gas: 1 }, 15, world(true)).v, grass = run(make(), { gas: 1 }, 15, world(false)).v;
    assert.ok(road > 23 && road <= KINDS[kind].max + .5, kind + ' ' + road); assert.ok(grass < road - 1);
  }
});
test('cars: brakes stop it, reverse is slow, left is left', () => {
  const c = run(fresh({ id: 0, kind: 'family', x: 0, z: 0, a: 0 }), { gas: 1 }, 4, world(true)), a = c.a;
  run(c, { gas: 1, steer: 1 }, .5, world(true)); assert.ok(c.a > a);
  run(c, { gas: -1 }, 6, world(true)); assert.ok(c.v < 0 && c.v > -11);
});
test('cars: shallow water slows the car, deep water stops the engine', () => {
  const wet = depth => ({ ground: () => 0, road: () => true, depth: () => depth });
  assert.ok(run(fresh({ id: 0, kind: 'family', x: 0, z: 0, a: 0 }), { gas: 1 }, 10, wet(.4)).v < 20);
  const c = run(fresh({ id: 0, kind: 'family', x: 0, z: 0, a: 0 }), { gas: 1 }, 5, wet(1.5)); assert.equal(c.off, true); assert.ok(Math.abs(c.v) < .5);
});
test('cars: being hit hurts only a little', () => { assert.equal(bump(3), 0); for (let v = 7; v < 60; v++) assert.ok(bump(v) >= 5 && bump(v) <= 15); });
