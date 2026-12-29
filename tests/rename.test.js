const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ic-rename-'));
const { server } = require('../server');
const createControl = require('../control-server');

test('a new name: free once, then for Pearls; a new password signs the other devices out', async t => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); setTimeout(() => process.exit(process.exitCode || 0), 200).unref(); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  let ip = 0; // every call from its own address, so the guessing limit stays out of the way
  const call = async (method, url, token, body) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.' + (++ip % 200), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, ...(await r.json()) };
  };
  const join = async (name, kbucks = 0) => (await call('POST', '/register', null, { name, password: 'test-pass', profile: { kbucks } })).token;
  const a = await join('Alice', 700), b = await join('Bobby'), other = (await call('POST', '/login', null, { name: 'Alice', password: 'test-pass' })).token;
  await call('POST', '/social/request', a, { name: 'Bobby' }); await call('POST', '/social/accept', b, { name: 'Alice' });

  assert.equal((await call('GET', '/me', a)).renamePrice, 0);
  assert.equal((await call('POST', '/account/name', 'nonsense', { name: 'Nova', price: 0 })).status, 401);
  assert.equal((await call('POST', '/account/name', a, { name: 'a b', price: 0 })).error, 'invalid');
  assert.equal((await call('POST', '/account/name', a, { name: 'Alice', price: 0 })).error, 'same');
  assert.equal((await call('POST', '/account/name', a, { name: 'bobby', price: 0 })).error, 'taken');
  const one = await call('POST', '/account/name', a, { name: 'נועה_7', price: 0 });
  assert.deepEqual([one.status, one.spent, one.kbucks, one.renamePrice], [200, 0, 700, 500]);
  // The old name still opens the account, on this device and on others, and nobody can take it.
  for (const token of [one.token, a, other]) assert.equal((await call('GET', '/me', token)).name, 'נועה_7');
  assert.equal((await call('POST', '/login', null, { name: 'alice', password: 'test-pass' })).name, 'נועה_7');
  assert.equal((await call('POST', '/register', null, { name: 'Alice', password: 'thief-pass' })).status, 409);
  assert.equal((await call('POST', '/account/name', b, { name: 'ALICE', price: 0 })).error, 'taken');
  // Friends follow, in both directions.
  assert.deepEqual((await call('GET', '/social', b)).friends.map(f => f.name), ['נועה_7']);
  assert.deepEqual((await call('GET', '/social', one.token)).friends.map(f => f.name), ['Bobby']);
  await call('POST', '/social/restore', b, { friends: ['Alice'] });
  assert.equal((await call('GET', '/social', b)).friends.length, 1);

  // The second time costs, only at the price that was shown, and only once for two presses.
  assert.deepEqual((({ error, price }) => [error, price])(await call('POST', '/account/name', a, { name: 'Alice', price: 0 })), ['price', 500]);
  const twice = await Promise.all([1, 2].map(() => call('POST', '/account/name', a, { name: 'Alice', price: 500 })));
  assert.equal(twice.filter(r => r.status === 200).length, 1);
  const now = await call('GET', '/me', a);
  assert.deepEqual([now.name, now.profile.kbucks], ['Alice', 200]);
  assert.equal((await call('POST', '/account/name', a, { name: 'Zed', price: 500 })).error, 'pearls');
  assert.equal((await call('GET', '/me', one.token)).name, 'Alice');
  // Two players who want each other's names, or the same new one, at once.
  const c = await join('Carol'), d = await join('David');
  const race = await Promise.all([call('POST', '/account/name', c, { name: 'Prize', price: 0 }), call('POST', '/account/name', d, { name: 'prize', price: 0 }), join('PRIZE')]);
  assert.equal(race.filter(r => r && (typeof r === 'string' || r.status === 200)).length, 1);

  // Password.
  assert.equal((await call('POST', '/account/password', a, { password: 'wrong', next: 'fresh-pass' })).status, 403);
  assert.equal((await call('POST', '/account/password', a, { password: 'test-pass', next: 'abc' })).error, 'invalid');
  assert.equal((await call('POST', '/account/password', a, { password: 'test-pass', next: 'fresh-pass' })).status, 200);
  assert.equal((await call('GET', '/me', a)).status, 200);
  assert.equal((await call('GET', '/me', other)).status, 401);
  assert.equal((await call('POST', '/login', null, { name: 'Alice', password: 'test-pass' })).status, 401);
  assert.equal((await call('POST', '/login', null, { name: 'Alice', password: 'fresh-pass' })).status, 200);
  // The game's own notes are not accounts, and erasing an account frees its earlier names.
  for (const name of [':brain', ':was:נועה_7']) assert.equal((await call('POST', '/login', null, { name, password: 'x' })).status, 404);
  assert.equal((await call('DELETE', '/account', null, { name: 'Alice', password: 'fresh-pass' })).status, 200);
  assert.equal((await call('POST', '/register', null, { name: 'נועה_7', password: 'test-pass' })).status, 201);
});

test('the admin panel, a block and an owner-only skin follow the new name', async () => {
  const emitter = () => { const h = {}; return { h, on(n, f) { h[n] = f; return this; } }; };
  const site = { ...emitter(), use() {}, emit() {}, sockets: new Map() }, sockets = new Map(); let connect;
  const A = 'a'.repeat(32), B = 'b'.repeat(32);
  const db = { value: { kings: ['@dana', A + '|dana'], users: [{ key: 'dana', name: 'Dana', devices: [A], admin: true, gifts: [{ kbucks: 5 }] }, { key: 'rotem', name: 'Rotem', bannedUntil: 9e13, banText: 'out' }] } };
  const control = createControl({ io: { of: () => site, on: (n, f) => { connect = f; }, emit() {}, sockets: { sockets } }, rooms: new Map(), queues: new Map(), MODE_CONFIG: {}, safeName: String, cancelQueue() {}, leaveParty() {}, leaveRoom() {}, loadState: async () => db.value, saveState: async v => { db.value = v; } });
  await control.ready;
  assert.deepEqual(['dana', 'rotem', 'nova'].map(k => control.reserved(k)), [true, true, false]);
  const hello = (id, device, name) => { const got = {}, s = { ...emitter(), id, data: {}, use() {}, emit: (n, d) => { got[n] = d; } }; sockets.set(id, s); connect(s); s.h.hello({ device, name }); return got; };
  hello('0', B, 'Nova'); // someone was once seen under the new name
  control.renamed('dana', 'nova', 'Nova'); control.renamed('rotem', 'roni', 'Roni'); await control.saved();
  assert.equal(control.mayOwn('nova'), true); assert.equal(control.mayOwn('dana'), false);
  const mine = hello('1', A, 'Nova');
  assert.equal(mine['ctl:you'].admin, true); assert.equal(mine['ctl:gift'][0].kbucks, 5);
  assert.equal(hello('2', B, 'Nova')['ctl:you'].admin, false);
  assert.equal(hello('3', B, 'Roni')['ctl:you'].banned, true);
  assert.equal(hello('4', A, 'Dana')['ctl:you'].admin, false);
  assert.deepEqual(db.value.users.map(u => u.key).sort(), ['nova', 'roni']);
});
