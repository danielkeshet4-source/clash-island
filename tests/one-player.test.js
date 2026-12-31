const { test } = require('node:test');
const assert = require('node:assert/strict');
const createControl = require('../control-server');

const PASSWORD = 'ABCDEFGHJKLMNPQRSTUVWXYZ', PC = 'a'.repeat(32), PHONE = 'b'.repeat(32), OTHER = 'c'.repeat(32);
function start(db, accounts = []) {
  const emitter = () => { const h = {}; return { h, on(n, f) { const was = h[n]; h[n] = was ? (...a) => { was(...a); f(...a); } : f; return this; } }; };
  let gate, connect; const sockets = new Map(), rooms = new Map(), sites = new Map();
  const site = { ...emitter(), use(f) { gate = f; }, emit() {}, sockets: sites };
  const io = { of: () => site, on: (n, f) => { connect = f; }, emit(n, d) { io[n] = d; }, to: to => ({ emit: (n, d) => { for (const s of sockets.values()) if (s.id === to || s.data.roomCode === to) s.emit(n, d); } }), sockets: { sockets } };
  const control = createControl({ io, rooms, queues: new Map(), MODE_CONFIG: {}, ownerKey: createControl.keyOf(PASSWORD), safeName: n => String(n), cancelQueue() {}, leaveParty() {}, leaveRoom() {}, listAccounts: async () => ({ list: accounts }), loadState: async () => db.value, saveState: async v => { db.value = v; } });
  const player = (id, device, name, account, profile = {}) => {
    const got = [], s = { ...emitter(), id, data: {}, use() {}, handshake: { headers: { 'user-agent': device === PHONE ? 'iPhone' : 'Windows' } }, emit: (n, d) => got.push([n, d]), got, all: n => got.filter(e => e[0] === n).map(e => e[1]), last: n => got.filter(e => e[0] === n).pop()?.[1] };
    sockets.set(id, s); connect(s); if (account) s.data.socialKey = account; s.h.hello({ device, name, profile }); return s;
  };
  const owner = async () => { const got = [], s = { ...emitter(), got, data: {}, handshake: { auth: { password: PASSWORD }, headers: {}, address: '1.1.1.1' }, emit(n, d) { got.push([n, d]); if (n === 'state') s.state = d; }, all: n => got.filter(e => e[0] === n).map(e => e[1]), disconnect() {} }; await new Promise((ok, no) => gate(s, e => e ? no(e) : ok())); sites.set(got, s); site.h.connection(s); s.ask = (n, d) => new Promise(ok => s.h[n](d, ok)); return s; };
  return { control, player, owner, rooms, sockets, io };
}
const into = (one, ...list) => { one.rooms.set('R', { code: 'R', mode: 0, started: true, bots: [], players: new Map(list.map(s => [s.id, { id: s.id, name: 'x', hp: 100 }])) }); for (const s of list) s.data.roomCode = 'R'; };

test('the same name on two devices is one player with one set of numbers', async () => {
  const one = start({ value: null }); await one.control.ready;
  const pc = one.player('s1', PC, 'Dana', 'dana', { kbucks: 900, wins: 7, level: 4, skins: ['rabbit'] }); await new Promise(r => setTimeout(r, 5));
  const phone = one.player('s2', PHONE, 'dana', 'dana', { kbucks: 300, wins: 5, level: 3, skins: ['chicken'] });
  const o = await one.owner(); assert.equal(o.state.users.length, 1);
  const u = o.state.users[0]; assert.equal(u.devices.length, 2); assert.deepEqual(u.devices.map(d => d.kind).sort(), ['אייפון', 'מחשב Windows'].sort());
  assert.equal(u.profile.kbucks, 300); assert.equal(u.profile.wins, 7); assert.equal(u.profile.level, 4); assert.deepEqual(u.profile.skins, ['rabbit', 'chicken']);
  // A gift is opened on one device only, so it is never counted twice.
  assert.deepEqual(await o.ask('do', { do: 'gift', uid: u.id, value: { kbucks: 50 } }), { ok: true });
  assert.equal(pc.all('ctl:gift').length + phone.all('ctl:gift').length, 1);
  await o.ask('do', { do: 'admin', uid: u.id, value: true });
  assert.equal(pc.last('ctl:you').admin, true); assert.equal(phone.last('ctl:you').admin, true);
  // Someone who only typed the same name gets none of it.
  const fake = one.player('s3', OTHER, 'Dana'); assert.equal(fake.last('ctl:you').admin, false); assert.equal(fake.all('ctl:gift').length, 0);
  into(one, fake, pc); let answer; fake.h['ctl:act']({ action: 'god' }, r => { answer = r; }); assert.ok(answer.error);
});

test('what was saved per device before is joined, and nothing is lost', async () => {
  const gift = n => ({ id: String(n).repeat(16), kbucks: n, xp: 0, skins: [], dances: [] });
  const db = { value: { kings: [PC + '|dana'], users: [{ key: PC + '|dana', name: 'Dana', admin: true, gifts: [gift(1)] }, { key: PHONE + '|dana', name: 'Dana', admin: false, gifts: [gift(2)] }, { key: OTHER + '|guy', name: 'Guy', bannedUntil: Date.now() + 1e6, banText: 'x', gifts: [] }] } };
  const one = start(db); await one.control.ready; const o = await one.owner(), find = n => o.state.users.find(u => u.name === n);
  assert.equal(o.state.users.length, 2); assert.equal(find('Dana').admin, true); assert.equal(find('Dana').gifts, 2); assert.ok(find('Guy').bannedUntil);
  assert.equal(one.control.mayWear(one.player('s1', PC, 'Dana')), true);
  await o.ask('do', { do: 'settings', value: { speed: 2 } }); await one.control.saved();
  const two = start(db); await two.control.ready; const p = two.player('s1', PHONE, 'Dana'); assert.equal(p.last('ctl:you').admin, true); assert.equal(p.last('ctl:gift').length, 2);
});

test('watching and playing for a player: only for the owner, only in a match, and the player can take it back', async () => {
  const one = start({ value: null }); await one.control.ready; const p = one.player('s1', PC, 'Dana', 'dana'), o = await one.owner(), uid = o.state.users[0].id, jpg = Buffer.from([0xff, 0xd8, 1, 2]);
  p.h['ctl:frame']({ image: jpg, view: {} }); assert.equal(o.all('frame').length, 0);
  assert.equal((await o.ask('watch', { uid })).ok, true); assert.deepEqual(p.last('ctl:watch'), { on: true, control: false });
  p.h['ctl:frame']({ image: jpg, view: { hp: 40, play: true } }); assert.equal(o.all('frame')[0].view.hp, 40); assert.ok(o.all('frame')[0].image);
  await new Promise(r => setTimeout(r, 60)); p.h['ctl:frame']({ image: Buffer.from('<svg>'), view: {} }); assert.equal(o.all('frame')[1].image, null);
  o.h.input({ keys: ['KeyW'] }); assert.equal(p.all('ctl:input').length, 0);
  assert.ok((await o.ask('watch', { uid, control: true })).error);
  into(one, p); assert.equal((await o.ask('watch', { uid, control: true })).control, true);
  o.h.input({ keys: ['KeyW', 'Escape', 'KeyL', 'Enter'], dx: 1e9, fire: 'yes' });
  assert.deepEqual(p.last('ctl:input'), { keys: ['KeyW'], fire: false, aim: false, run: false, dx: 900, dy: 0 });
  p.h['ctl:release'](); o.h.input({ keys: ['KeyW'] }); assert.equal(p.all('ctl:input').length, 1); assert.ok((await o.ask('watch', { uid, control: true })).error);
  await o.ask('watch', { uid, on: false }); assert.deepEqual(p.last('ctl:watch'), { on: false, control: false });
});

test('a registered player who is not connected can be opened, and what they were given waits for the real one', async () => {
  const db = { value: null }, one = start(db, [{ name: 'Noa', seen: 5000, made: 1, games: 3, wins: 2, elims: 9, kbucks: 700 }]); await one.control.ready; const o = await one.owner();
  assert.ok((await o.ask('open', { name: 'nobody' })).error);
  const { uid } = await o.ask('open', { name: 'noa' }), u = o.state.users.find(x => x.id === uid); assert.equal(u.online, false); assert.equal(u.seen, 5000); assert.equal(u.profile.kbucks, 700);
  await o.ask('do', { do: 'admin', uid, value: true }); await o.ask('do', { do: 'gift', uid, value: { kbucks: 5, skins: ['king'] } });
  assert.ok((await o.ask('do', { do: 'player', uid, action: 'message', value: 'hi' })).error);
  await one.control.saved(); const two = start(db); await two.control.ready;
  const fake = two.player('s1', OTHER, 'Noa'); assert.equal(fake.last('ctl:you').admin, false); assert.equal(fake.all('ctl:gift').length, 0); assert.equal(two.control.mayWear(fake), false);
  const o2 = await two.owner(); await o2.ask('do', { do: 'gift', uid: o2.state.users[0].id, value: { kbucks: 1 } }); assert.equal(fake.all('ctl:gift').length, 0);
  const real = two.player('s2', PC, 'Noa', 'noa'); assert.equal(real.last('ctl:you').admin, true); assert.equal(real.last('ctl:gift').length, 2); assert.equal(two.control.mayWear(real), true);
});

test('super admin: only an admin can be one, other panels do nothing to them, and it is saved', async () => {
  const db = { value: null }, one = start(db); await one.control.ready;
  const boss = one.player('s1', PC, 'Boss', 'boss'), guy = one.player('s2', PHONE, 'Guy', 'guy'), kid = one.player('s3', OTHER, 'Kid', 'kid'), o = await one.owner();
  const id = n => o.state.users.find(u => u.name === n).id, act = (s, d) => { let r; s.h['ctl:act'](d, a => { r = a; }); return r; };
  assert.ok((await o.ask('do', { do: 'super', uid: id('Boss'), value: true })).error);
  for (const n of ['Boss', 'Guy']) await o.ask('do', { do: 'admin', uid: id(n), value: true });
  assert.equal(boss.last('ctl:you').super, false); into(one, boss, guy, kid);
  const P = s => one.rooms.get('R').players.get(s.id);
  assert.ok(act(guy, { action: 'freeze', uid: id('Boss') }).ok); assert.equal(P(boss).frozen, true);
  assert.deepEqual(await o.ask('do', { do: 'super', uid: id('Boss'), value: true }), { ok: true });
  assert.equal(boss.last('ctl:you').super, true); assert.equal(P(boss).frozen, false); assert.equal(one.control.isSuper(boss), true); assert.equal(one.control.isSuper(guy), false);
  const before = boss.got.length;
  for (const action of ['freeze', 'kill', 'kick', 'size', 'launch', 'dance', 'bring', 'hide', 'god', 'fly', 'gear', 'heal']) assert.ok(act(guy, { action, uid: id('Boss'), value: 2 }).error, action);
  assert.equal(boss.got.length, before); assert.equal(P(boss).size, undefined);
  for (const action of ['dance', 'launch', 'heal']) assert.ok(act(guy, { action, scope: 'room' }).ok); assert.equal(boss.got.length, before); assert.ok(kid.last('ctl:launch'));
  assert.ok(act(guy, { action: 'roster' }).players.find(p => p.name && p.uid === id('Boss')).super);
  // Their own panel works on everyone, themselves included, and so does the owner's site.
  assert.ok(act(boss, { action: 'god' }).ok); assert.equal(P(boss).god, true); assert.ok(act(boss, { action: 'freeze', uid: id('Guy') }).ok); assert.equal(P(guy).frozen, true);
  assert.deepEqual(await o.ask('do', { do: 'player', uid: id('Boss'), action: 'size', value: 2 }), { ok: true }); assert.equal(P(boss).size, 2);
  await one.control.saved(); const two = start(db); await two.control.ready;
  assert.equal(two.player('s1', PC, 'Boss', 'boss').last('ctl:you').super, true);
  assert.equal(two.player('s9', OTHER, 'Boss').last('ctl:you').super, false); // only typed the name
  await o.ask('do', { do: 'admin', uid: id('Boss'), value: false }); assert.equal(boss.last('ctl:you').super, false);
  await o.ask('do', { do: 'admin', uid: id('Boss'), value: true }); assert.equal(boss.last('ctl:you').super, false);
});

test('the check by the name: blue for an admin, gold for a super admin, none for a copied name', async () => {
  const one = start({ value: null }); await one.control.ready; const p = one.player('s1', PC, 'Dana', 'dana'), fake = one.player('s2', OTHER, 'Dana'), o = await one.owner(), uid = o.state.users[0].id, now = async () => { await new Promise(r => setTimeout(r, 1100)); return one.io['ctl:badges']; };
  assert.equal(fake.data.userId, p.data.userId);
  await o.ask('do', { do: 'admin', uid, value: true }); assert.deepEqual(await now(), { ids: { s1: 1 }, names: { dana: 1 } });
  await o.ask('do', { do: 'super', uid, value: true }); assert.deepEqual(await now(), { ids: { s1: 2 }, names: { dana: 2 } });
  await o.ask('do', { do: 'admin', uid, value: false }); assert.deepEqual(await now(), { ids: {}, names: {} });
});
