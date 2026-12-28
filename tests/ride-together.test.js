const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { server, rooms } = require('../server');

// Two real pages in one party: they sit in one car, one drives, the other comes along and can take the wheel.
test('two friends ride in one car, in DUO and in SOLO, and a bot teammate comes along', { timeout: 420000 }, async t => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${server.address().port}/`;
  const browsers = []; t.after(async () => { for (const b of browsers) await b.close(); server.closeAllConnections(); server.close(); setTimeout(() => process.exit(process.exitCode || 0), 500).unref(); });
  const errors = [];
  const join = async name => {
    const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }); browsers.push(browser);
    const page = await (await browser.newContext({ viewport: { width: 480, height: 270 } })).newPage(); page.on('pageerror', e => errors.push(name + ': ' + e.message));
    await page.addInitScript(() => { localStorage.setItem('icQuality', 'low'); window.wait = ms => new Promise(r => setTimeout(r, ms)); window.until = async (f, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (f()) return true; await wait(100); } return !!f(); }; window.pressE = async () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' })); await wait(500); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' })); await wait(300); }; });
    await page.goto(url); await page.waitForFunction(() => window.DRIVE && window.PAD); await page.fill('#an', name); await page.fill('#ap', 'test-pass'); await page.fill('#ap2', 'test-pass'); await page.click('#ago'); await page.waitForFunction(() => !!acct); return page;
  };
  const id = String(Date.now() % 1e7), a = await join('Rida' + id), b = await join('Ridb' + id);
  const click = (p, sel) => p.evaluate(s => document.querySelector(s).click(), sel);
  await click(a, '#partyCreate'); await a.waitForFunction(() => /^[A-Z0-9]{6}$/.test($('partyCodeText').textContent));
  const code = await a.evaluate(() => $('partyCodeText').textContent); await b.evaluate(c => { $('partyJoinCode').value = c; }, code); await click(b, '#partyJoin');
  await b.waitForFunction(c => $('partyCodeText').textContent === c, code);

  const startMode = async mode => {
    await a.evaluate(m => { M = MD[m]; icQueueSelectedMode(); }, mode);
    await Promise.all([a, b].map(p => p.waitForFunction(() => window.icNetActive && window.mode !== 0 && ph === 'bus', null, { timeout: 60000 })));
    const room = [...rooms.values()].find(r => r.started && r.mode === mode && r.players.size === 2); room.storm = 0; for (const p of room.players.values()) p.syncUntil = Infinity; return room;
  };
  const put = (p, dx) => p.evaluate(dx => { const c = DRIVE.cars[window.pick]; BW.jump(c.x, c.z); ph = 'ground'; bus.visible = false; glider.visible = false; const s = Math.sin(c.a), q = Math.cos(c.a); me.set(c.x + q * dx, c.y + .1, c.z - s * dx); vy = 0; }, dx);
  const ride = async (mode, label) => {
    const room = await startMode(mode);
    for (const p of [a, b]) await p.evaluate(() => { window.pick = DRIVE.cars.findIndex(c => c.K.name && !c.off); });
    await put(a, 2.2); await put(b, -2.2); await a.waitForTimeout(1500);
    await a.evaluate(() => pressE()); assert.ok(await a.evaluate(() => until(() => DRIVE.driving)), label + ': the first one drives');
    await b.waitForFunction(() => DRIVE.cars[window.pick].seats[0]);
    // The prompt is redrawn on the next frame, which a slow machine can take a while to reach.
    await b.waitForFunction(() => /RIDE ALONG/.test($('hint').textContent), null, { timeout: 60000 }).catch(() => {});
    assert.match(await b.evaluate(() => $('hint').textContent), /RIDE ALONG/, label);
    await b.evaluate(() => pressE()); assert.ok(await b.evaluate(() => until(() => DRIVE.mine && !DRIVE.driving)), label + ': the second one is a passenger');
    const from = await b.evaluate(() => [me.x, me.z]); await a.evaluate(async () => { const x = me.x, z = me.z; K.w = 1; await until(() => Math.hypot(me.x - x, me.z - z) > 8, 60000); K.w = 0; K[' '] = 1; await wait(2500); K[' '] = 0; });
    const trip = await b.evaluate(async f => { await wait(500); const c = DRIVE.mine; return { moved: Math.hypot(me.x - f[0], me.z - f[1]), near: Math.hypot(me.x - c.x, me.z - c.z) }; }, from), driver = await a.evaluate(() => [me.x, me.z]), mate = await b.evaluate(() => [me.x, me.z]);
    assert.ok(trip.moved > 4 && trip.near < 3 && Math.hypot(driver[0] - mate[0], driver[1] - mate[1]) < 4, label + ': both travel together ' + JSON.stringify({ trip, driver, mate }));
    if (process.env.SHOTS) { await a.evaluate(() => { tp = true; }); await a.screenshot({ path: `${process.env.SHOTS}/ride-${label}.png`, timeout: 60000 }); }
    await a.evaluate(() => pressE()); assert.ok(await b.evaluate(() => until(() => DRIVE.driving)), label + ': the passenger takes the wheel');
    return room;
  };
  await ride(1, 'DUO');
  for (const p of [a, b]) await p.evaluate(() => $('quickExit').onclick()); await a.waitForTimeout(1000);
  await ride(0, 'SOLO');
  for (const p of [a, b]) await p.evaluate(() => $('quickExit').onclick()); await click(b, '#partyLeave'); await click(a, '#partyLeave'); await a.waitForTimeout(1000);

  // Alone in DUO: the bot on your team gets in, and gets out when you do.
  await a.evaluate(() => { M = MD[1]; icQueueSelectedMode(); }); await a.waitForFunction(() => window.icNetActive && ph === 'bus', null, { timeout: 60000 });
  const solo = [...rooms.values()].find(r => r.started && r.players.size === 1 && r.mode === 1); solo.storm = 0; for (const p of solo.players.values()) p.syncUntil = Infinity;
  await a.evaluate(() => { window.pick = DRIVE.cars.findIndex(c => c.K.name && !c.off); }); await put(a, 2.2);
  await a.evaluate(() => { t = 10; const m = window.mateBot = bots.find(b => Number(b.team) === Number(icNetTeam)), c = DRIVE.cars[pick]; m.air = null; m.armed = true; m.kite && (m.kite.visible = false); m.m.position.set(c.x + Math.cos(c.a) * -9, riverBedHeight(c.x, c.z) + .04, c.z + Math.sin(c.a) * 9); });
  await a.waitForTimeout(1000); await a.evaluate(() => pressE()); assert.ok(await a.evaluate(() => until(() => DRIVE.driving)));
  assert.ok(await a.evaluate(() => until(() => DRIVE.mine && DRIVE.mine.seats.indexOf(mateBot.id) > 0, 40000)), 'the bot teammate gets in');
  await a.evaluate(async () => { K.w = 1; await wait(3000); K.w = 0; }); assert.ok(await a.evaluate(() => DRIVE.mine.seats.indexOf(mateBot.id) > 0 && Math.hypot(mateBot.m.position.x - DRIVE.mine.x, mateBot.m.position.z - DRIVE.mine.z) < 3), 'and stays in while driving');
  await a.evaluate(() => { window.car1 = DRIVE.mine; return pressE(); }); assert.ok(await a.evaluate(() => until(() => !car1.seats.some(Boolean))), 'and gets out after you');
  assert.deepEqual(errors, []);
});
