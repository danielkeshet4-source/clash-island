const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const SHOTS = process.env.SHOTS;

test('1v1: the gun is quiet after a kill, and F5 goes round the three views', async () => {
  const base = 'http://localhost:3197', errors = [];
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '3197', DATABASE_URL: '', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'ic-vw-')) }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 250)); }
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    const join = async (name, options) => {
      const p = await (await browser.newContext(options)).newPage(); p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(e.message));
      await p.addInitScript(() => { let v; Object.defineProperty(window, 'io', { configurable: true, get: () => v, set(f) { v = Object.assign((...a) => (window.testSock = f(...a)), f); } }); });
      await p.goto(base); await p.locator('#aT0').click(); await p.locator('#an').fill(name); await p.locator('#ap').fill('test-pass'); await p.locator('#ap2').fill('test-pass'); await p.locator('#ago').click(); await p.locator('#auth').waitFor({ state: 'hidden' });
      return p;
    };
    const a = await join('ViewA', { viewport: { width: 1000, height: 600 } }), b = await join('ViewB', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    for (const p of [a, b]) await p.evaluate(() => { document.querySelector('[data-mode="5"]').click(); $('play').click(); });
    for (const p of [a, b]) await p.waitForFunction(() => mode === 'play' && duelModeActive);
    await a.waitForTimeout(1500);

    // The views. The page itself must not reload.
    const view = p => p.evaluate(() => { const f = dirF(), d = cam.getWorldDirection(new THREE.Vector3()); return { ahead: (cam.position.x - me.x) * f.x + (cam.position.z - me.z) * f.z, looks: d.x * f.x + d.z * f.z, body: meG.visible, cross: getComputedStyle($('cross')).visibility }; });
    await a.evaluate(() => { window.samePage = true; yaw = 0; pitch = 0; });
    const eyes = await view(a); assert.equal(eyes.body, false);
    const shot = async n => { if (SHOTS) await a.screenshot({ path: `${SHOTS}/${n}.png` }); }; await shot('view1');
    await a.keyboard.press('F5'); await a.waitForTimeout(700); const back = await view(a); await shot('view2');
    assert.ok(back.ahead < -1 && back.looks > .8 && back.body, JSON.stringify(back));
    await a.keyboard.press('F5'); await a.waitForTimeout(700); const front = await view(a); await shot('view3');
    assert.ok(front.ahead > 1 && front.looks < -.8 && front.body && front.cross === 'hidden', JSON.stringify(front));
    // Shots still leave the way the player faces.
    const way = await a.evaluate(() => { const c = cast; let d; cast = (...x) => { d = d || x[1].clone(); return c(...x); }; wi = 2; rlT = 0; fire(); cast = c; return d.dot(dirF()); }); assert.ok(way > .95, 'shot went ' + way);
    await a.keyboard.press('F5'); await a.waitForTimeout(500); assert.equal((await view(a)).body, false);
    assert.equal(await a.evaluate(() => window.samePage), true);
    // T is what it was.
    await a.keyboard.press('t'); assert.deepEqual(await a.evaluate(() => [tp, camFront]), [true, false]); await a.keyboard.press('t'); assert.equal(await a.evaluate(() => tp), false);
    // The button on a phone, free of the other buttons.
    const btn = b.locator('[data-touch="view"]'); await btn.waitFor();
    if (SHOTS) await b.screenshot({ path: SHOTS + '/phone.png' });
    const box = await btn.boundingBox(); assert.equal(await b.evaluate(([x, y]) => document.elementFromPoint(x, y).dataset.touch, [box.x + box.width / 2, box.y + box.height / 2]), 'view');
    await btn.tap(); assert.deepEqual(await b.evaluate(() => [tp, camFront]), [true, false]); await btn.tap(); assert.deepEqual(await b.evaluate(() => [tp, camFront]), [true, true]); await btn.tap(); assert.equal(await b.evaluate(() => tp), false);

    // A round ends with a kill: from there to the next round neither gun fires.
    for (const p of [a, b]) await p.evaluate(() => { window.log = []; const old = fire; fire = () => { log.push('shot'); return old(); }; testSock.on('roundEnded', () => { log.length = 0; }); testSock.on('roundStarted', () => { window.quiet = log.slice(); }); });
    const ended = Promise.all([a, b].map(p => p.evaluate(() => new Promise(ok => testSock.once('roundEnded', () => setTimeout(() => ok(down), 50))))));
    // The real weapon does the killing, with the fire button held.
    await a.bringToFront(); await a.evaluate(() => { window.aimer = setInterval(() => { const t = foes(); if (t) { yaw = Math.atan2(-(t.x - me.x), -(t.z - me.z)); pitch = Math.atan2(t.y + 1 - (me.y + 1.6), Math.hypot(t.x - me.x, t.z - me.z)); mag[2] = 30; } }, 30);
      window.foes = () => { let r = null; for (const o of O) if (o.type === 'netplayer' && !o.dead) r = o.m ? o.m.position : o.mesh ? o.mesh.position : o; return r; }; me.x = 0; me.z = 0; down = true; });
    assert.deepEqual(await ended, [false, false]);
    for (const p of [a, b]) { await p.waitForFunction(() => window.quiet); assert.deepEqual(await p.evaluate(() => quiet), []); assert.equal(await p.evaluate(() => roundBreak), false); }
    // The next round shoots as usual.
    await a.evaluate(() => { clearInterval(aimer); wi = 2; log.length = 0; down = true; }); await a.waitForFunction(() => log.length > 0); await a.evaluate(() => { down = false; });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); server.kill('SIGTERM'); }
});
