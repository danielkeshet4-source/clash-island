const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

test('a game controller can run the menus, a whole match and a car', { timeout: 300000 }, async t => {
  const port = 3191, server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  t.after(async () => { await browser.close(); server.kill(); });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 250)); }
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('icQuality', 'low');
    const pad = window.fakePad = { index: 0, connected: true, mapping: 'standard', id: 'test', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [pad]; window.frames2 = n => new Promise(r => { const f = () => n-- > 0 ? requestAnimationFrame(f) : r(); f(); });
    window.set = (i, v) => { pad.buttons[i] = { pressed: v > .5, value: v }; };
    window.tap = async i => { set(i, 1); await frames2(3); set(i, 0); await frames2(3); };
  });
  await page.goto(`http://127.0.0.1:${port}/`); const run = (f, a) => page.evaluate(f, a);
  await page.waitForFunction(() => window.PAD && window.DRIVE);
  await page.fill('#an', 'Pad' + Date.now() % 1e8); await page.fill('#ap', 'test-pass'); await page.fill('#ap2', 'test-pass'); await page.click('#ago'); await page.waitForFunction(() => mode === 'lobby' && !!acct);
  const shot = n => process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${n}.png`, timeout: 60000 }) : null;

  // Menus: START opens the settings, the frame moves, B closes; the controls panel opens and closes too.
  assert.equal(await run(async () => { await tap(12); await tap(9); return quickSettingsOpen; }), true); await shot('settings');
  assert.equal(await run(async () => { const a = padRing.style.top; await tap(13); return padRing.style.display === 'block' && padRing.style.top !== a; }), true, 'the frame moves');
  assert.equal(await run(async () => { const on = () => { const r = $('quickResume').getBoundingClientRect(), q = padRing.getBoundingClientRect(); return Math.abs(r.left - q.left) < 12 && Math.abs(r.top - q.top) < 12; }; for (let i = 0; i < 24 && !on(); i++) await tap(i % 3 === 2 ? 14 : 13); return on(); }), true, 'the close button can be reached');
  assert.equal(await run(async () => { await tap(1); return quickSettingsOpen; }), false);
  await run(async () => { openQuickSettings(); $('quickControls').click(); await frames2(3); }); await shot('controls');
  assert.deepEqual(await run(async () => { await tap(1); const a = [quickSettingsOpen, $('quickCard').classList.contains('keys')]; await tap(1); return [...a, quickSettingsOpen]; }), [true, false, false], 'B goes back to settings, then closes them');
  // PLAY is where the frame starts, and A presses it.
  assert.equal(await run(async () => { let n = 0; $('play').onclick = () => n++; await tap(12); await frames2(2); for (let i = 0; i < 6 && !n; i++) { await tap(0); if (!n) await tap(13); } return n; }) > 0, true, 'A presses PLAY');

  // On foot, in the training mode.
  await run(async () => { M = MD.find(m => m.training); start(); bots.length = 0; await frames2(5); });
  await shot('match');
  assert.ok(await run(async () => { const a = yaw; fakePad.axes[2] = 1; await frames2(5); fakePad.axes[2] = 0; return Math.abs(yaw - a) > .1; }), 'camera');
  assert.ok(await run(async () => { const x = me.x, z = me.z; fakePad.axes[1] = -1; await frames2(8); fakePad.axes[1] = 0; await frames2(2); return Math.hypot(me.x - x, me.z - z) > .5; }), 'walk');
  assert.ok(await run(async () => { await frames2(10); const y = me.y; set(0, 1); let top = y; for (let i = 0; i < 6; i++) { await frames2(1); top = Math.max(top, me.y); } set(0, 0); return top > y + .3; }), 'jump');
  assert.deepEqual(await run(async () => { set(5, 1); await frames2(2); const a = sprintActive; set(5, 0); await frames2(2); return [a, sprintActive]; }), [true, false], 'sprint');
  // A connected controller must not swallow the mouse.
  assert.equal(await run(async () => { down = true; await frames2(3); const a = down; down = false; return a; }), true, 'mouse still fires');
  // Weapons: switch, fire, reload, drop.
  assert.deepEqual(await run(async () => {
    const i = giveW(1, 0); wi = 0; mag[i] = 5; res[i] = 50; await frames2(8); const out = []; await tap(15); out.push(wi === i); set(7, 1); await frames2(10); set(7, 0); await frames2(3); out.push(mag[i] < 5, !down);
    set(6, 1); await frames2(2); out.push(ads); set(6, 0); await frames2(2); out.push(!ads); await tap(1); out.push(rlT > 0 || mag[i] > 5); await tap(13); out.push(!own[i]); return out;
  }), [true, true, true, true, true, true, true]);
  // Building: up, choose a piece, place it.
  assert.deepEqual(await run(async () => { mats = [100, 0, 0]; mi = 0; const n = mats[0]; await tap(12); const a = bm, p = bk; await tap(15); const changed = bk !== p; bk = 'wall'; set(7, 1); await frames2(6); set(7, 0); await frames2(2); const spent = mats[0] < n; await tap(12); return [a, changed, spent, bm]; }), [true, true, true, false]);
  // Bag and map.
  assert.deepEqual(await run(async () => { const out = []; await tap(3); out.push(inventoryOpen); await tap(3); out.push(inventoryOpen); await tap(8); out.push($('mapScreen').classList.contains('show')); await tap(1); out.push($('mapScreen').classList.contains('show')); await tap(9); out.push(quickSettingsOpen); await tap(1); out.push(quickSettingsOpen); return out; }), [true, false, true, false, true, false]);
  // A house near the start: X opens its door; holding X opens a chest.
  const house = await run(async () => {
    const b = [...BW.sitesNear(0, 0, 1900)].filter(b => b.house).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0], q = BW.doorOf(b); BW.jump(q[0], q[1]); me.set(q[0], .3, q[1]); vy = 0; await frames2(8);
    const h = houses.slice().sort((a, b) => Math.hypot(me.x - (a.doorX ?? a.x), me.z - (a.doorZ ?? a.z)) - Math.hypot(me.x - (b.doorX ?? b.x), me.z - (b.doorZ ?? b.z)))[0], was = !!h.doorOpen; await tap(2); return { was, now: !!h.doorOpen, chests: chests.length };
  });
  assert.notEqual(house.was, house.now, 'X uses the door');
  assert.equal(await run(async () => { const c = chests.filter(c => !c.open).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; me.set(c.x + 1, c.by, c.z); vy = 0; moveVel.x = moveVel.z = 0; await frames2(3); window.hintText = $('hint').textContent; set(2, 1); for (let i = 0; i < 90 && !c.open; i++) await frames2(1); set(2, 0); await frames2(2); return c.open; }), true, 'holding X opens a chest');
  assert.match(await run(() => window.hintText), /X/); 
  // A car: X gets in, RT drives, LT brakes, X gets out.
  const car = await run(async () => {
    const c = DRIVE.cars.find(c => !c.dead && !c.seats.some(Boolean)); BW.jump(c.x, c.z); me.set(c.x + 2, c.y + .1, c.z); vy = 0; await frames2(8); await tap(2); await frames2(3); const inside = DRIVE.mine === c;
    set(7, 1); await frames2(30); const v = Math.abs(c.v); set(7, 0); set(6, 1); await frames2(8); const slow = c.v < v; set(6, 0); c.v = c.vx = c.vz = 0; await frames2(3); await tap(2); await frames2(3); return { inside, v, slow, out: !DRIVE.mine };
  }).catch(e => ({ error: e.message }));
  assert.ok(car.inside && car.v > 1 && car.slow && car.out, JSON.stringify(car));
  // The end screen: A plays again or goes back, B goes to the lobby.
  assert.equal(await run(async () => { end(false); await frames2(4); await tap(1); return mode; }), 'lobby');
  assert.deepEqual(errors, []);
});
