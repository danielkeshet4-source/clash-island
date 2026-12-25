const { test } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { mountAccounts, fileStore } = require('../accounts');

test('accounts: register, log in, save progress and survive a restart', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ci-acc-')), 'accounts.json');
  const start = async () => {
    const app = express(); mountAccounts(app, express, fileStore(file));
    const server = app.listen(0); await new Promise(r => server.once('listening', r));
    const call = async (method, url, body, token) => {
      const r = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) });
      return { status: r.status, data: await r.json() };
    };
    return { call, close: () => new Promise(r => server.close(r)) };
  };
  let api = await start();
  const made = await api.call('POST', '/register', { name: 'Dana_1', password: 'secret-pass', profile: { kbucks: 50, ownedSkins: ['default'], evil: 'x' } });
  assert.equal(made.status, 201);
  assert.equal(made.data.profile.evil, undefined);
  assert.equal((await api.call('POST', '/register', { name: 'dana_1', password: 'other-pass' })).status, 409);
  assert.equal((await api.call('POST', '/login', { name: 'Dana_1', password: 'wrong-pass' })).status, 401);
  assert.equal((await api.call('POST', '/login', { name: 'Nobody', password: 'secret-pass' })).status, 404);
  assert.equal((await api.call('PUT', '/profile', { profile: { kbucks: 900 } }, 'bad.token')).status, 401);
  assert.equal((await api.call('PUT', '/profile', { profile: { kbucks: 900 } }, made.data.token)).status, 200);
  await api.close();
  api = await start();
  const back = await api.call('POST', '/login', { name: 'DANA_1', password: 'secret-pass' });
  assert.equal(back.status, 200);
  assert.equal(back.data.profile.kbucks, 900);
  assert.equal((await api.call('GET', '/me', null, made.data.token)).data.profile.kbucks, 900);
  assert.ok(!fs.readFileSync(file, 'utf8').includes('secret-pass'));
  // The bots' memory of a player is saved with the account and survives a save without it.
  await api.call('PUT', '/profile', { profile: { brain: { matches: 3, swimSpeed: 6, junk: 1 } } }, made.data.token);
  await api.call('PUT', '/profile', { profile: { kbucks: 900 } }, made.data.token);
  assert.deepEqual((await api.call('GET', '/me', null, made.data.token)).data.profile.brain, { matches: 3, swimSpeed: 6 });
  // The bots' shared memory is averaged, bounded, and cannot collide with an account name.
  const habits = { speed: 999, turnEvery: 1, jumps: 10, range: 20, accuracy: .5, steady: .5 };
  assert.equal((await api.call('POST', '/brain', habits)).status, 200);
  assert.equal((await api.call('POST', '/brain', { speed: 'x' })).status, 400);
  const shared = (await api.call('GET', '/brain')).data;
  assert.equal(shared.samples, 1);
  assert.equal(shared.speed, 25);
  await api.close();
});

test('accounts: a player can delete their account, and a late save does not bring it back', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ci-del-')), 'accounts.json');
  const store = fileStore(file), app = express(); mountAccounts(app, express, store);
  const server = app.listen(0); await new Promise(r => server.once('listening', r));
  const call = async (method, url, body, token) => (await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) }));
  const made = await (await call('POST', '/register', { name: 'Gone_1', password: 'secret-pass' })).json();
  assert.equal((await call('DELETE', '/account', { name: 'Gone_1', password: 'wrong' })).status, 401);
  assert.equal((await call('GET', '/me', null, made.token)).status, 200);
  const late = await store.get('gone_1');
  assert.equal((await call('DELETE', '/account', { name: 'Gone_1', password: 'secret-pass' })).status, 200);
  await store.put('gone_1', late);
  assert.equal((await call('GET', '/me', null, made.token)).status, 401);
  assert.equal(fs.readFileSync(file, 'utf8').includes('Gone_1'), false);
  await new Promise(r => server.close(r));
});
