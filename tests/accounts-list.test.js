const { test } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os'), fs = require('node:fs'), path = require('node:path');
const { fileStore, listAccounts } = require('../accounts');

const fakeControl = listAccountsFn => {
  const createControl = require('../control-server'), word = 'ABCDEFGH23456789JKLMNPQR'; let gate, connect;
  const site = { use: f => { gate = f; }, on: (n, f) => { connect = f; }, emit() {}, sockets: new Map() };
  createControl({ io: { of: () => site, on() {}, emit() {}, sockets: { sockets: new Map() } }, rooms: new Map(), queues: new Map(), MODE_CONFIG: {}, ownerKey: createControl.keyOf(word), listAccounts: listAccountsFn });
  const open = password => { const on = {}, socket = { data: {}, handshake: { auth: { password }, headers: {}, address: 'x' }, emit() {}, on: (n, f) => { on[n] = f; }, disconnect() { socket.gone = true; } }; let error; gate(socket, e => { error = e; }); if (!error) connect(socket); return { error, on, socket }; };
  return { open, word };
};

test('the owner gets every account, without any secret', async () => {
  const store = fileStore(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ci-list-')), 'accounts.json'));
  await store.create('dana', { name: 'Dana', salt: 'SALTY', hash: 'HASHY', tokens: ['TOKEN'], seen: 5, made: 3, profile: { wins: 2, kbucks: 70, ownedSkins: ['default', 'rabbit'] } });
  await store.create('old_one', { name: 'Old_One', salt: 'SALTY', hash: 'HASHY', tokens: [], profile: { created: 1 } });
  await store.create(':brain', { samples: 9 });
  const { open, word } = fakeControl(find => listAccounts(store, find));
  assert.equal(open('wrong-password').error.message, 'wrong');
  const owner = open(word), answer = await new Promise(r => owner.on.accounts({}, r));
  assert.deepEqual(answer.list.map(a => a.name), ['Dana', 'Old_One']); assert.equal(answer.kind, 'file'); assert.equal(answer.total, 2);
  assert.equal(answer.list[0].wins, 2); assert.equal(answer.list[0].kbucks, 70); assert.equal(answer.list[1].made, 1);
  const found = await new Promise(r => owner.on.accounts({ find: 'DAN' }, r)); assert.deepEqual([found.total, found.found, found.list[0].name], [2, 1, 'Dana']);
  assert.doesNotMatch(JSON.stringify(answer), /SALTY|HASHY|TOKEN|salt|hash|token/);
  owner.on.logout(); let leaked = false; owner.on.accounts({}, () => { leaked = true; }); await new Promise(r => setTimeout(r, 20)); assert.equal(leaked, false);
});
