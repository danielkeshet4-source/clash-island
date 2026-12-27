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

test('the owner gets in with the made password, and with nothing else', () => {
  const createControl = require('../control-server'), was = process.env.ADMIN_PASSWORD; delete process.env.ADMIN_PASSWORD;
  const open = ownerKey => { let gate; const site = { use: f => { gate = f; }, on() {}, emit() {}, sockets: new Map() }; const c = createControl({ io: { of: () => site, on() {}, emit() {} }, rooms: new Map(), queues: new Map(), MODE_CONFIG: {}, ownerKey }); return [c, word => { let r; gate({ handshake: { auth: { password: word }, headers: {}, address: word + Math.random() }, data: {} }, e => { r = e ? e.message : 'in'; }); return r; }]; };
  const word = 'ABCDEFGH23456789JKLMNPQR', [c, enter] = open(createControl.keyOf(word));
  assert.equal(c.enabled, true); assert.equal(enter(word), 'in'); assert.equal(enter('abcd-efgh-2345-6789-jklm-npqr'), 'in'); assert.equal(enter(word.slice(1) + 'S'), 'wrong'); assert.equal(enter(createControl.keyOf(word)), 'wrong'); assert.equal(enter(''), 'wrong');
  const weak = open(createControl.keyOf('SHORT')); assert.equal(weak[1]('SHORT'), 'wrong'); assert.equal(open('')[0].enabled, false); assert.equal(open('')[1](word), 'disabled');
  if (was !== undefined) process.env.ADMIN_PASSWORD = was;
});
