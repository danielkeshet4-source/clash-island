const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const express = require('express');
const createControl = require('../control-server');
const { mountAccounts } = require('../accounts');

const PASSWORD = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
function start(db) {
  const emitter = () => { const h = {}; return { h, on(n, f) { h[n] = f; return this; } }; };
  let gate, connect; const sockets = new Map(), rooms = new Map();
  const site = { ...emitter(), use(f) { gate = f; }, emit() {}, sockets: new Map() };
  const io = { of: () => site, on: (n, f) => { connect = f; }, emit() {}, sockets: { sockets } };
  const control = createControl({
    io, rooms, queues: new Map(), MODE_CONFIG: {}, ownerKey: createControl.keyOf(PASSWORD), safeName: n => String(n), cancelQueue() {}, leaveParty() {}, leaveRoom() {},
    loadState: async () => db.value, saveState: async v => { db.value = v; }
  });
  const player = (id, device, name, account) => { const got = [], s = { ...emitter(), id, data: {}, use() {}, emit: (n, d) => got.push([n, d]), got }; sockets.set(id, s); connect(s); s.h.hello({ device, name }); if (account) s.data.socialKey = account; return s; };
  const owner = async () => { const s = { ...emitter(), data: {}, handshake: { auth: { password: PASSWORD }, headers: {}, address: '1.1.1.1' }, emit(n, d) { if (n === 'state') s.state = d; }, disconnect() {} }; await new Promise((ok, no) => gate(s, e => e ? no(e) : ok())); site.h.connection(s); return s; };
  return { control, player, owner, rooms };
}
const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32);

test('the king skin: only a player the owner gave it to may wear it, also after a restart and on another device', async () => {
  const db = { value: null }, one = start(db); await one.control.ready;
  const dana = one.player('s1', A, 'Dana', 'dana'), guy = one.player('s2', B, 'Guy', 'guy');
  assert.equal(one.control.mayWear(dana), false);
  const owner = await one.owner(), uid = owner.state.users.find(u => u.name === 'Dana').id;
  const answer = await new Promise(ok => owner.h.do({ do: 'gift', uid, value: { skins: ['king'] } }, ok));
  assert.deepEqual(answer, { ok: true });
  assert.deepEqual(dana.got.find(e => e[0] === 'ctl:gift')[1][0].skins, ['king']);
  assert.equal(one.control.mayWear(dana, 'neon'), false); // one owner-only skin does not bring the other
  assert.equal(one.control.mayWear(dana), true); assert.equal(one.control.mayWear(guy), false);
  // A player with the in-game admin panel can give gifts in a match, but not this skin.
  const noa = one.player('s5', C, 'Noa', 'noa'), now = await one.owner(), id = name => now.state.users.find(u => u.name === name).id;
  await new Promise(ok => owner.h.do({ do: 'admin', uid: id('Guy'), value: true }, ok));
  one.rooms.set('R', { code: 'R', mode: 0, started: true, bots: [], players: new Map([['s2', { id: 's2', name: 'Guy', hp: 100 }], ['s5', { id: 's5', name: 'Noa', hp: 100 }]]) });
  guy.data.roomCode = noa.data.roomCode = 'R';
  let sent; guy.h['ctl:act']({ action: 'gift', uid: id('Noa'), value: { kbucks: 5, skins: ['king', 'rabbit'] } }, r => { sent = r; });
  assert.equal(sent.ok, true); assert.deepEqual(noa.got.find(e => e[0] === 'ctl:gift')[1][0].skins, ['rabbit']);
  assert.equal(one.control.mayWear(noa), false); one.rooms.clear();
  await one.control.saved();
  const two = start(db); await two.control.ready;
  assert.equal(two.control.mayWear(two.player('s3', C, 'Dana', 'dana')), true);
  assert.equal(two.control.mayWear(two.player('s4', C, 'Dana')), false); // the name alone is not enough
  const eli = two.player('s6', C, 'Eli', 'eli'); assert.equal(two.control.mayWear(eli), false);
  eli.data.ownedSkins = ['default', 'king']; assert.equal(two.control.mayWear(eli), true); // saved on the account
  assert.equal(two.control.mayOwn('dana'), true); assert.equal(two.control.mayOwn('guy'), false);
});

test('the king skin: a saved profile cannot add it, and it stays once given', async () => {
  const data = {}, app = express(); let given = false;
  const store = mountAccounts(app, express, { kind: 'file', get: async k => data[k] ? structuredClone(data[k]) : null, create: async (k, r) => { if (data[k]) return false; data[k] = r; return true; }, put: async (k, r) => { data[k] = r; }, remove: async k => { delete data[k]; }, all: async () => Object.entries(data) });
  store.mayOwn = () => given;
  const server = app.listen(0), url = 'http://127.0.0.1:' + server.address().port + '/api';
  const call = (method, path, body, token) => fetch(url + path, { method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify(body) }).then(r => r.json());
  try {
    const profile = { skin: 'king', ownedSkins: ['default', 'rabbit', 'king'] };
    const me = await call('POST', '/register', { name: 'Dana', password: 'secret1', profile });
    assert.deepEqual(me.profile.ownedSkins, ['default', 'rabbit']); assert.equal(me.profile.skin, 'default');
    await call('PUT', '/profile', { profile }, me.token); assert.deepEqual(data.dana.profile.ownedSkins, ['default', 'rabbit']);
    given = true; await call('PUT', '/profile', { profile }, me.token); assert.ok(data.dana.profile.ownedSkins.includes('king'));
    given = false; await call('PUT', '/profile', { profile }, me.token); assert.equal(data.dana.profile.skin, 'king');
  } finally { server.close(); }
});

test('the neon skin is given on its own, stays after a restart, and is remembered for the account', async () => {
  const db = { value: null }, one = start(db); await one.control.ready;
  const dana = one.player('n1', A, 'Dana', 'dana'), owner = await one.owner();
  const uid = owner.state.users.find(u => u.name === 'Dana').id;
  assert.deepEqual(await new Promise(ok => owner.h.do({ do: 'gift', uid, value: { skins: ['neon'] } }, ok)), { ok: true });
  assert.equal(one.control.mayWear(dana, 'neon'), true); assert.equal(one.control.mayWear(dana, 'king'), false);
  one.control.renamed('dana', 'nova', 'Nova'); await one.control.saved();
  const two = start(db); await two.control.ready;
  assert.equal(two.control.mayOwn('nova', 'neon'), true); assert.equal(two.control.mayOwn('nova', 'king'), false); assert.equal(two.control.mayOwn('dana', 'neon'), false);
  assert.equal(two.control.mayWear(two.player('n2', A, 'Nova'), 'neon'), true);
  assert.equal(two.control.mayWear(two.player('n3', B, 'Guy'), 'neon'), false);
});

test('the poodle skin only comes from the owner, and every look has its own model file', async () => {
  const one = start({ value: null }); await one.control.ready;
  const dana = one.player('p1', A, 'Dana', 'dana'), owner = await one.owner(), uid = owner.state.users.find(u => u.name === 'Dana').id;
  assert.equal(one.control.mayWear(dana, 'poodle'), false);
  assert.deepEqual(await new Promise(ok => owner.h.do({ do: 'gift', uid, value: { skins: ['poodle'] } }, ok)), { ok: true });
  assert.equal(one.control.mayWear(dana, 'poodle'), true); assert.equal(one.control.mayWear(dana, 'neon'), false);
  const fs = require('node:fs'), root = require('node:path').join(__dirname, '..'), page = fs.readFileSync(root + '/index.html', 'utf8');
  for (const [, f] of page.match(/const SKIN_FILES=\{(.*?)\}/)[1].matchAll(/'(\/models\/[^']+)'/g)) assert.ok(fs.existsSync(root + '/public' + f), f);
  assert.match(page, /id:'poodle',gift:true/);
});
