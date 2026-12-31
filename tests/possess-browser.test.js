const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const SHOTS = process.env.SHOTS, word = 'local-test-only-1';

// Walks with the real keys until the way is free and some metres are behind.
async function walk(p, far = 3.5) {
  const from = await p.evaluate(() => [me.x, me.z]);
  for (let i = 0; i < 8; i++) {
    await p.evaluate(i => { yaw = i * Math.PI / 4; }, i); await p.keyboard.down('KeyW');
    try { await p.waitForFunction(([x, z, far]) => Math.hypot(me.x - x, me.z - z) > far, [...from, far], { timeout: 5000 }); return; } catch {} finally { await p.keyboard.up('KeyW'); }
  }
  throw new Error('could not walk anywhere');
}
async function setup(port, names) {
  const base = `http://localhost:${port}`, errors = [];
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), DATABASE_URL: '', ADMIN_PASSWORD: word, DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'ic-ps-')) }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 250)); }
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const open = async (url, width, height) => {
    const p = await (await browser.newContext({ viewport: { width, height } })).newPage(); p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { let v; Object.defineProperty(window, 'io', { configurable: true, get: () => v, set(f) { v = Object.assign((...a) => (window.testSock = f(...a)), f); } }); }); await p.goto(base + url); return p;
  };
  const pages = {};
  for (const name of names) {
    const p = pages[name] = await open('/', 1000, 600);
    await p.locator('#aT0').click(); await p.locator('#an').fill(name); await p.locator('#ap').fill('test-pass'); await p.locator('#ap2').fill('test-pass'); await p.locator('#ago').click(); await p.locator('#auth').waitFor({ state: 'hidden' });
  }
  const owner = await open('/control', 1280, 1000); await owner.locator('#pass').fill(word); await owner.locator('#enterBtn').click();
  await owner.locator('#users .who', { hasText: 'BossMan' }).click({ position: { x: 300, y: 10 } }); await owner.getByRole('button', { name: 'לתת פאנל אדמין' }).click(); await owner.getByRole('button', { name: 'לתת סופר אדמין' }).click(); await owner.getByRole('button', { name: 'לקחת סופר אדמין' }).waitFor(); await owner.close();
  const act = (p, d) => p.evaluate(d => new Promise(ok => testSock.emit('ctl:act', d, ok)), d);
  const play = async (p, mode) => { await p.evaluate(m => { document.querySelector(`[data-mode="${m}"]`).click(); $('play').click(); }, mode); };
  const command = async (p, text) => { await p.keyboard.press('Slash'); await p.locator('#partyChatText').waitFor(); assert.equal(await p.locator('#partyChatText').inputValue(), '/'); await p.locator('#partyChatText').fill(text); await p.keyboard.press('Enter'); };
  return { server, browser, errors, pages, act, play, command, async end() { await browser.close(); server.kill('SIGTERM'); } };
}

test('a super admin becomes a bot with "/", walks and shoots as it, and has the other powers on bots', async () => {
  const s = await setup(3195, ['BossMan']);
  try {
    const p = s.pages.BossMan; await s.play(p, 2); await p.waitForFunction(() => mode === 'play' && window.icSeeHidden && bots.length > 2 && $('partyChat').classList.contains('cmd')); await p.waitForTimeout(1500);
    assert.ok((await s.act(p, { action: 'god' })).ok);
    const roster = () => s.act(p, { action: 'roster' }), names = await p.evaluate(() => bots.map(b => b.name)), [A, B, C] = names;
    const botOf = async n => (await roster()).bots.find(b => b.name === n), mine = async () => (await roster()).players[0];
    // Messages take a while on a slow test machine: ask again until it is so.
    const close = async (name, far) => { let d; for (let i = 0; i < 25; i++) { const b = await botOf(name), m = await mine(); d = Math.hypot(b.x - m.x, b.z - m.z); if (d < far) return; await p.waitForTimeout(400); } assert.fail(name + ' is still ' + d + ' away'); };
    const start = await mine();
    // The list of what can come next.
    await p.keyboard.press('Slash'); await p.locator('#partyChatText').fill('/con'); assert.match(await p.locator('#ctlHints button').first().textContent(), /control/); await p.locator('#partyChatText').press('Tab'); assert.equal(await p.locator('#partyChatText').inputValue(), '/control ');
    await p.waitForFunction(n => [...document.querySelectorAll('#ctlHints button')].some(b => b.textContent.includes(n)), A); if (SHOTS) await p.screenshot({ path: SHOTS + '/hints.png' });
    await p.locator('#partyChatText').fill('/control ' + A); await p.keyboard.press('Enter');
    await p.waitForFunction(() => !!window.icDrive); await p.waitForTimeout(500); const from = await botOf(A);
    await walk(p); await p.waitForTimeout(400);
    // The own body still stands where it was left, with a label over it.
    const left = await p.evaluate(() => { const b = POSSESS.bodyAt; return { x: b.x, z: b.z, label: !!document.querySelector('.feelName.own') }; }); assert.ok(Math.hypot(left.x - start.x, left.z - start.z) < 2); assert.ok(left.label);
    if (SHOTS) { await p.evaluate(() => { const b = POSSESS.bodyAt; yaw = Math.atan2(-(b.x - me.x), -(b.z - me.z)); pitch = 0; }); await p.waitForTimeout(1500); await p.screenshot({ path: SHOTS + '/asbot.png' }); }
    const to = await botOf(A), still = await mine(); assert.ok(Math.hypot(to.x - from.x, to.z - from.z) > 2, 'the bot did not walk ' + JSON.stringify([from, to])); assert.ok(Math.hypot(still.x - start.x, still.z - start.z) < 2, 'the real body moved');
    // Shooting another bot, as this bot.
    const before = (await botOf(B)).hp; await p.evaluate(n => { const t = bots.find(b => b.name === n); testSock.emit('botHit', { id: t.id, damage: 20, weaponId: 1, x: t.m.position.x, y: 0, z: t.m.position.z }); }, B); await p.waitForTimeout(500); assert.ok((await botOf(B)).hp < before);
    // Hits on the player land on the bot now.
    await p.evaluate(() => testSock.emit('botDamage', { damage: 7 })); await p.waitForTimeout(500); assert.ok((await botOf(A)).hp < 100); assert.equal((await mine()).hp, 100); await p.waitForFunction(() => hp < 100);
    await p.keyboard.press('Backspace'); await p.waitForFunction(() => !window.icDrive); const back = await p.evaluate(() => ({ x: me.x, z: me.z, hp, shown: !$('ctlBody').hidden })); assert.ok(Math.hypot(back.x - start.x, back.z - start.z) < 2); assert.equal(back.hp, 100); assert.equal(back.shown, false);
    await p.waitForTimeout(700); const free = await mine(); assert.ok(Math.hypot(free.x - start.x, free.z - start.z) < 2);
    // The other powers, by name. The last one is typed with a Hebrew keyboard: /אפ is /tp.
    await s.command(p, '/freeze ' + B); await p.waitForTimeout(800); assert.equal((await botOf(B)).frozen, true); const f1 = await p.evaluate(n => bots.find(b => b.name === n).m.position.toArray(), B); await p.waitForTimeout(1500); const f2 = await p.evaluate(n => bots.find(b => b.name === n).m.position.toArray(), B); assert.ok(Math.hypot(f1[0] - f2[0], f1[2] - f2[2]) < .1);
    await s.command(p, '/bring ' + B); await close(B, 5);
    await s.command(p, '/size 2 ' + B); await p.waitForFunction(n => bots.find(b => b.name === n).m.scale.x === 2, B);
    await s.command(p, '/אפ ' + C); await close(C, 10);
    await s.command(p, '/kill ' + C); await p.waitForFunction(n => !bots.some(b => b.name === n), C);
    // Panel.
    await p.keyboard.press('Digit6'); await p.locator('#ctlPanel nav button').nth(2).click(); await p.locator('#ctlPanel .p', { hasText: B }).waitFor(); if (SHOTS) await p.screenshot({ path: SHOTS + '/panelbots.png' });
    await p.locator('#ctlPanel .p', { hasText: B }).getByRole('button', { name: 'Play as them' }).click(); await p.waitForFunction(n => window.icDrive && bots.find(b => b.id === icDrive).name === n, B);
    // The bot is eliminated while played: back in the real body.
    await p.evaluate(() => new Promise(ok => testSock.emit('ctl:act', { action: 'kill', bot: icDrive }, ok))); await p.waitForFunction(() => !window.icDrive && mode === 'play');
    assert.deepEqual(s.errors, []);
  } finally { await s.end(); }
});

test('a super admin plays as another player, who sees it and can stop it; everyone sees a played bot move', async () => {
  const s = await setup(3198, ['BossMan', 'GuyMan']);
  try {
    const boss = s.pages.BossMan, guy = s.pages.GuyMan; for (const p of [boss, guy]) await s.play(p, 6); for (const p of [boss, guy]) await p.waitForFunction(() => mode === 'play'); await boss.waitForFunction(() => window.icSeeHidden && $('partyChat').classList.contains('cmd')); await boss.waitForTimeout(1000);
    for (const b of (await s.act(boss, { action: 'roster' })).bots) await s.act(boss, { action: 'freeze', bot: b.id }); await s.act(boss, { action: 'god' }); const uid = (await s.act(boss, { action: 'roster' })).players.find(p => p.name === 'GuyMan').uid; await s.act(boss, { action: 'god', uid });
    assert.ok((await s.act(guy, { action: 'control', uid: 1 })).error);
    await s.command(boss, '/control guy'); await guy.waitForFunction(() => $('ctlEye').innerText.includes('BossMan')); await boss.waitForFunction(() => $('ctlFilm').width === 1000 && !$('ctlFilm').hidden && POSSESS.viewing);
    const at = p => p.evaluate(() => ({ x: me.x, z: me.z })), g1 = await at(guy), b1 = await at(boss); await boss.keyboard.down('KeyS'); await boss.waitForTimeout(3500); if (SHOTS) await boss.screenshot({ path: SHOTS + '/asplayer.png' }); await boss.keyboard.up('KeyS');
    const g2 = await at(guy), b2 = await at(boss); assert.ok(Math.hypot(g1.x - g2.x, g1.z - g2.z) > 1, 'the other player did not walk'); assert.ok(Math.hypot(b1.x - b2.x, b1.z - b2.z) < .5, 'the super admin walked too');
    await guy.locator('#ctlEye button').click(); await boss.waitForFunction(() => $('ctlFilm').hidden && $('ctlBody').hidden); assert.match((await s.act(boss, { action: 'control', uid })).error, /בחזרה/);
    // A played bot, seen from the other page.
    const bot = (await s.act(boss, { action: 'roster' })).bots.find(b => b.alive); await s.command(boss, '/control ' + bot.name); await boss.waitForFunction(() => !!window.icDrive); await boss.waitForTimeout(600);
    const seen = () => guy.evaluate(id => { const b = bots.find(b => b.id === id); return { x: b.m.position.x, z: b.m.position.z }; }, bot.id), s1 = await seen(); await walk(boss); await boss.waitForTimeout(1500);
    const s2 = await seen(), me2 = await at(boss); assert.ok(Math.hypot(s1.x - s2.x, s1.z - s2.z) > 1, 'the other page did not see the bot move'); assert.ok(Math.hypot(s2.x - me2.x, s2.z - me2.z) < 2);
    await s.command(boss, '/release'); await boss.waitForFunction(() => !window.icDrive); assert.deepEqual(s.errors, []);
  } finally { await s.end(); }
});

test('playing as a player shows their own screen, works while their tab is in the background, and keeps the admin safe', async () => {
  const s = await setup(3199, ['BossMan', 'GuyMan']);
  try {
    const boss = s.pages.BossMan, guy = s.pages.GuyMan; for (const p of [boss, guy]) await s.play(p, 6); for (const p of [boss, guy]) await p.waitForFunction(() => mode === 'play'); await boss.waitForFunction(() => window.icSeeHidden && $('partyChat').classList.contains('cmd')); await boss.waitForTimeout(1000);
    const list = await s.act(boss, { action: 'roster' }), uid = list.players.find(p => p.name === 'GuyMan').uid; for (const b of list.bots) await s.act(boss, { action: 'freeze', bot: b.id }); await s.act(boss, { action: 'god', uid });
    await guy.evaluate(() => { mats = [7, 8, 9]; own = [1, 1, 0, 0, 0]; sid = [0, 6, -1, -1, -1]; rar = [0, 2, 0, 0, 0]; mag[1] = 5; res[1] = 21; wi = 0; });
    // Flying is on: the keys pressed for the other player must not fly the own body away, nor drop it.
    await boss.evaluate(() => [...document.querySelectorAll('button')].find(b => /^FLY/.test(b.textContent)).click()); await boss.waitForTimeout(600); await boss.keyboard.down('Space'); await boss.waitForFunction(() => me.y > 4); await boss.keyboard.up('Space'); await boss.waitForTimeout(600);
    const b1 = await boss.evaluate(() => ({ x: me.x, y: me.y, z: me.z }));
    // The other player's tab goes to the background: the browser stops drawing it.
    await guy.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true }); window.requestAnimationFrame = () => 0; });
    await s.command(boss, '/control guy'); await boss.waitForFunction(() => POSSESS.viewing);
    await boss.waitForFunction(() => $('wd').textContent === '7' && $('mt').textContent === '9' && $('slots').children[1].style.opacity === '1');
    const weapon = await guy.evaluate(() => WP[6].n); assert.ok((await boss.locator('#slots').textContent()).includes(weapon));
    await boss.keyboard.press('Digit2'); await guy.waitForFunction(() => wi === 1, null, { polling: 100 }); await boss.waitForFunction(() => $('slots').children[1].classList.contains('on'));
    const at = p => p.evaluate(() => ({ x: me.x, z: me.z })), g1 = await at(guy); let far = 0;
    // Forward or back, whichever is free. A slow test machine needs a while.
    for (const key of ['KeyS', 'KeyW', 'KeyA', 'KeyD']) { await boss.keyboard.down(key); for (let i = 0; i < 16 && far < 1; i++) { await boss.waitForTimeout(500); const g2 = await at(guy); far = Math.hypot(g1.x - g2.x, g1.z - g2.z); } if (SHOTS && far >= 1) await boss.screenshot({ path: SHOTS + '/screen.png' }); await boss.keyboard.up(key); if (far >= 1) break; }
    assert.ok(far >= 1, 'the player in the background did not walk');
    // The touch stick sets the keys directly, past the keyboard.
    await boss.evaluate(() => { K.w = 1; }); await boss.waitForTimeout(3000); await boss.evaluate(() => { K.w = 0; });
    // Nothing hurts the admin's own body meanwhile. Afterwards it can be hurt again.
    const hpOf = async () => (await s.act(boss, { action: 'roster' })).players.find(p => p.name === 'BossMan').hp;
    const whole = await hpOf(); await boss.evaluate(() => testSock.emit('botDamage', { damage: 9 })); await boss.waitForTimeout(500); assert.equal(await hpOf(), whole);
    // The own body is seen from the other player's eyes, and coming back is to the same place.
    if (SHOTS) { await guy.evaluate(() => { const b = [...icNetOthers.values()][0].mesh.position; yaw = Math.atan2(-(b.x - me.x), -(b.z - me.z)); pitch = 0; }); await boss.waitForTimeout(4000); await boss.screenshot({ path: SHOTS + '/me.png' }); }
    assert.deepEqual(await boss.evaluate(() => { const r = $('ctlFilm').getBoundingClientRect(), c = getComputedStyle($('ctlFilm')); return [r.width, r.height, c.display, c.visibility, c.opacity, c.zIndex]; }), [1000, 600, 'block', 'visible', '1', '1'], 'the film covers the game, under the buttons');
    assert.equal(await boss.evaluate(() => { $('ctlFilm').style.pointerEvents = 'auto'; const top = document.elementsFromPoint(500, 200).map(n => n.id); $('ctlFilm').style.pointerEvents = ''; return top.indexOf('ctlFilm') >= 0 && top.indexOf('ctlFilm') < top.indexOf('gl'); }), true, 'the film lies over the own game');
    await boss.waitForFunction(() => document.querySelector('.feelName.own')); const b2 = await at(boss); assert.ok(Math.hypot(b1.x - b2.x, b1.z - b2.z) < .1, 'the own body moved');
    await boss.keyboard.press('Backspace'); await boss.waitForFunction(() => $('ctlFilm').hidden && mats[0] !== 7 && $('wd').textContent === String(mats[0])); await guy.waitForFunction(() => $('ctlEye').hidden, null, { polling: 100 });
    await boss.waitForTimeout(1500); const home = await boss.evaluate(() => ({ x: me.x, y: me.y, z: me.z })); assert.ok(Math.hypot(home.x - b1.x, home.y - b1.y, home.z - b1.z) < .2, 'came back to another place ' + JSON.stringify([b1, home]));
    assert.deepEqual(s.errors, []);
  } finally { await s.end(); }
});

test('/strength changes how hard an admin hits, for themselves or for another player', async () => {
  const s = await setup(3201, ['BossMan', 'GuyMan']);
  try {
    const boss = s.pages.BossMan, guy = s.pages.GuyMan; for (const p of [boss, guy]) await s.play(p, 6); for (const p of [boss, guy]) await p.waitForFunction(() => mode === 'play'); await boss.waitForFunction(() => $('partyChat').classList.contains('cmd')); await boss.waitForTimeout(1500);
    await boss.evaluate(() => { window.took = []; testSock.on('botHealthUpdate', d => took.push(d)); window.shown = []; new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => n.classList && n.classList.contains('dn') && shown.push(n.textContent)))).observe(document.body, { childList: true, subtree: true }); });
    const list = await s.act(boss, { action: 'roster' }); for (const b of list.bots) await s.act(boss, { action: 'freeze', bot: b.id }); const uid = list.players.find(p => p.name === 'GuyMan').uid;
    // The game's own hit, on a bot of the other team: the server's number and the number on the screen are both stronger.
    const hit = async () => { await boss.waitForTimeout(500); return boss.evaluate(async () => { const b = bots.find(b => !b.dead && Number(b.team) !== Number(window.icNetTeam)); testSock.emit('ctl:act', { action: 'heal', bot: b.id }, () => {}); await new Promise(r => setTimeout(r, 400)); took.length = shown.length = 0; wi = 1; sid[1] = 1; own[1] = 1; hitObj(b, b.m.position.clone(), 10, false); await new Promise(r => setTimeout(r, 700)); const mine = took.find(d => d.by === testSock.id); return [mine && mine.damage, shown[0]]; }); };
    assert.deepEqual(await hit(), [10, '10']);
    await s.command(boss, '/strength 5'); await boss.waitForTimeout(700); assert.deepEqual(await hit(), [50, '50']);
    await s.command(boss, '/power 1'); await boss.waitForTimeout(700); assert.deepEqual(await hit(), [10, '10']);
    // Out of range is held to the limit, and nonsense is refused.
    assert.equal((await s.act(boss, { action: 'strength', value: 999 })).fx.power, 20); assert.ok((await s.act(boss, { action: 'strength', value: 'x' })).error); await s.act(boss, { action: 'strength', value: 1 });
    await s.command(boss, '/strength 3 guy'); await boss.waitForTimeout(700); assert.equal((await s.act(boss, { action: 'strength', uid, value: 3 })).fx.power, 3); assert.deepEqual(await hit(), [10, '10']);
    // A player without the admin panel cannot do it.
    assert.ok((await s.act(guy, { action: 'strength', value: 9 })).error);
    assert.deepEqual(s.errors, []);
  } finally { await s.end(); }
});

test('a gold check stands by the name of a super admin everywhere, and nowhere by an ordinary player', async () => {
  const s = await setup(3203, ['BossMan', 'GuyMan']);
  try {
    const boss = s.pages.BossMan, guy = s.pages.GuyMan;
    await boss.waitForFunction(() => document.querySelector('#pname .icCheck')?.dataset.v === '2'); assert.equal(await guy.locator('#pname .icCheck').count(), 0); await boss.waitForFunction(() => meG.userData.nameBadge === 2);
    if (SHOTS) await boss.screenshot({ path: SHOTS + '/badge-lobby.png' });
    for (const p of [boss, guy]) await s.play(p, 6); for (const p of [boss, guy]) await p.waitForFunction(() => mode === 'play' && icNetOthers.size);
    await guy.waitForFunction(() => [...icNetOthers.values()][0].mesh.userData.nameBadge === 2); assert.equal(await boss.evaluate(() => [...icNetOthers.values()][0].mesh.userData.nameBadge || 0), 0);
    if (SHOTS) { await guy.evaluate(() => { const q = [...icNetOthers.values()][0].mesh.position; me.set(q.x + 2.5, q.y, q.z + (q.z < 0 ? 3 : -3)); yaw = Math.atan2(-(q.x - me.x), -(q.z - me.z)); pitch = .1; }); await guy.waitForTimeout(1500); await guy.screenshot({ path: SHOTS + '/badge-tag.png' }); await guy.evaluate(() => { const id = [...icNetOthers.keys()][0]; BADGE.set({ ids: { [id]: 1 }, names: {} }); }); await guy.waitForTimeout(1200); await guy.screenshot({ path: SHOTS + '/badge-blue.png' }); }
    assert.deepEqual(s.errors, []);
  } finally { await s.end(); }
});
