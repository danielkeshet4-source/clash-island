const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ic-friends-'));
const { server } = require('../server');
const { DANCES } = require('../friends-server');

test('friend requests, gifts and the pearls they cost', async t => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); setTimeout(() => process.exit(process.exitCode || 0), 200).unref(); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, url, token, body) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, ...(await r.json()) };
  };
  const join = async (name, kbucks) => (await call('POST', '/register', null, { name, password: 'test-pass', profile: { kbucks, ownedSkins: ['default'], ownedDances: ['groove'] } })).token;
  const a = await join('Alice', 1000), b = await join('Bobby', 0), c = await join('Carol', 0);

  assert.equal((await call('GET', '/social', 'nonsense')).status, 401);
  assert.equal((await call('POST', '/social/request', a, { name: 'nobody_here' })).error, 'unknown');
  assert.equal((await call('POST', '/social/gift', a, { to: 'Bobby', kind: 'pearls', amount: 100 })).error, 'not_friends');
  assert.equal((await call('POST', '/social/request', a, { name: 'bobby' })).ok, true);
  assert.deepEqual((await call('GET', '/social', b)).incoming, ['Alice']);
  assert.equal((await call('POST', '/social/accept', c, { name: 'Alice' })).error, 'no_request');
  assert.equal((await call('POST', '/social/accept', b, { name: 'Alice' })).ok, true);
  assert.deepEqual((await call('GET', '/social', a)).friends.map(f => f.name), ['Bobby']);

  assert.equal((await call('POST', '/social/gift', a, { to: 'Bobby', kind: 'skin', item: 'chicken' })).error, 'pearls');
  assert.equal((await call('POST', '/social/gift', a, { to: 'Bobby', kind: 'pearls', amount: -500 })).error, 'invalid');
  assert.equal((await call('POST', '/social/gift', a, { to: 'Bobby', kind: 'skin', item: '__proto__' })).error, 'invalid');
  // Two gifts at the same moment cannot spend the same pearls twice.
  const twice = await Promise.all([1, 2].map(() => call('POST', '/social/gift', a, { to: 'Bobby', kind: 'dance', item: 'wave' })));
  assert.deepEqual(twice.map(r => r.status).sort(), [200, 409]);
  assert.equal((await call('GET', '/social', a)).kbucks, 400);
  const [gift] = (await call('GET', '/social', b)).gifts;
  assert.equal(gift.from, 'Alice');
  assert.equal((await call('POST', '/social/claim', a, { id: gift.id })).error, 'no_gift');
  assert.equal((await call('POST', '/social/claim', b, { id: gift.id })).ok, true);
  assert.equal((await call('POST', '/social/claim', b, { id: gift.id })).error, 'no_gift');
  assert.ok((await call('GET', '/me', b)).profile.ownedDances.includes('wave'));
  // Saving progress or logging in again keeps the friends.
  await call('PUT', '/profile', a, { profile: { kbucks: 400 } });
  await call('POST', '/login', null, { name: 'Alice', password: 'test-pass' });
  assert.equal((await call('GET', '/social', a)).friends.length, 1);

  // One side cannot bring a friendship back alone; both together can.
  await call('POST', '/social/remove', a, { name: 'Bobby' });
  await call('POST', '/social/restore', a, { friends: ['Bobby', 'Carol'] });
  assert.equal((await call('GET', '/social', a)).friends.length, 0);
  await call('POST', '/social/restore', c, { friends: ['Alice'] });
  assert.deepEqual((await call('GET', '/social', c)).friends.map(f => f.name), ['Alice']);

  // The server's prices are the shop's.
  const shop = fs.readFileSync(path.join(__dirname, '..', 'features.js'), 'utf8');
  for (const [id, price] of Object.entries(DANCES)) assert.match(shop, new RegExp(`id: '${id}', name: '[^']+', price: ${price} `));
});
