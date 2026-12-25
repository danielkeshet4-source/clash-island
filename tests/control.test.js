const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanSettings, cleanGift, DEFAULTS } = require('../control-server');

test('owner settings stay inside safe limits', () => {
  const s = cleanSettings({ gravity: -9, speed: 99, waitSec: 'x', offModes: [1, 1, 44], sky: 'nope', closed: 'yes', other: 1 }, DEFAULTS);
  assert.equal(s.gravity, 0.15); assert.equal(s.speed, 2.5); assert.equal(s.waitSec, 20);
  assert.deepEqual(s.offModes, [1]); assert.equal(s.sky, 'day'); assert.equal(s.closed, false); assert.equal('other' in s, false);
});
test('gifts keep only known items', () => {
  const g = cleanGift({ kbucks: 5e9, skins: ['rabbit', 'hack'], dances: ['floss', 'x'] });
  assert.equal(g.kbucks, 100000); assert.deepEqual(g.skins, ['rabbit']); assert.deepEqual(g.dances, ['floss']);
  assert.equal(cleanGift({ kbucks: 0 }), null);
});
