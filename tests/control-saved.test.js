const { test } = require('node:test');
const assert = require('node:assert/strict');
const createControl = require('../control-server');

// A small stand-in for the two socket.io spaces, enough to drive one player and the owner.
function start(db) {
  const emitter = () => { const h = {}; return { h, on(n, f) { h[n] = f; return this; } }; };
  const site = { ...emitter(), use() {}, emit() {}, sockets: new Map() };
  let connect; const sockets = new Map();
  const io = { of: () => site, on: (n, f) => { connect = f; }, emit() {}, sockets: { sockets } };
  const control = createControl({
    io, rooms: new Map(), queues: new Map(), MODE_CONFIG: {}, safeName: n => String(n), cancelQueue() {}, leaveParty() {}, leaveRoom() {},
    loadState: async () => db.value, saveState: async v => { db.value = v; }
  });
  const player = id => { const got = [], s = { ...emitter(), id, data: {}, use() {}, emit: (n, d) => got.push([n, d]), got }; sockets.set(id, s); connect(s); return s; };
  let state;
  const owner = () => { const s = { ...emitter(), data: { token: 't' }, emit: (n, d) => { if (n === 'state') state = d; }, disconnect() {} }; site.h.connection(s); return s; };
  return { control, player, owner, state: () => state };
}

test('admin, rules and waiting gifts are still there after a restart', async () => {
  const db = { value: null }, device = 'a'.repeat(32), hello = s => s.h.hello({ device, name: 'Dana' });
  const first = start(db); await first.control.ready;
  const p = first.player('s1'); hello(p);
  const owner = first.owner(), uid = first.state().users[0].id;
  // The owner's commands need a signed-in token, so go through the same restore door the site uses.
  await owner.h.restore({ settings: { speed: 2 }, users: [{ key: device + '|dana', name: 'Dana', admin: true, gifts: [{ kbucks: 50 }] }] }, () => {});
  await first.control.saved();
  assert.equal(db.value.users[0].admin, true); assert.ok(uid);

  const second = start(db); await second.control.ready;
  assert.equal(second.control.settings.speed, 2);
  const again = second.player('s2'); hello(again);
  assert.equal(again.got.find(e => e[0] === 'ctl:you')[1].admin, true);
  const gifts = again.got.find(e => e[0] === 'ctl:gift')[1]; assert.equal(gifts[0].kbucks, 50);
  again.h['ctl:giftOk'](gifts[0].id); await second.control.saved();
  assert.deepEqual(db.value.users[0].gifts, []);
  // An old copy in the owner's browser must not undo what the database holds.
  let took; await second.owner().h.restore({ users: [] }, ok => { took = ok; }); assert.equal(took, false);
});

test('a database that cannot be read is never written over', async () => {
  let writes = 0;
  const site = { use() {}, on() {}, emit() {}, sockets: new Map() }; let connect;
  const control = createControl({ io: { of: () => site, on: (n, f) => { connect = f; }, emit() {}, sockets: { sockets: new Map() } }, rooms: new Map(), queues: new Map(), MODE_CONFIG: {},
    loadState: async () => { throw new Error('down'); }, saveState: async () => { writes++; } });
  await control.ready; await control.saved(); assert.equal(writes, 0); assert.ok(connect);
});
