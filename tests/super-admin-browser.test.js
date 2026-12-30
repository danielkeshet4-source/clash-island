const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

test('a super admin sees an invisible player and beats god mode; an ordinary admin does neither', async () => {
  const port = 3194, base = `http://localhost:${port}`, word = 'local-test-only-1', SHOTS = process.env.SHOTS;
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), DATABASE_URL: '', ADMIN_PASSWORD: word, DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'ic-sa-')) }, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 250)); }
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
    const errors = [];
    const open = async (url, width, height) => { const p = await (await browser.newContext({ viewport: { width, height } })).newPage(); p.setDefaultTimeout(60000);
      await p.addInitScript(() => { let v; Object.defineProperty(window, 'io', { configurable: true, get: () => v, set(f) { v = Object.assign((...a) => (window.testSock = f(...a)), f); } }); }); p.on('pageerror', e => errors.push(e.message)); await p.goto(base + url); return p; };
    const join = async name => {
      const p = await open('/', 900, 560);
      await p.locator('#aT0').click(); await p.locator('#an').fill(name); await p.locator('#ap').fill('test-pass'); await p.locator('#ap2').fill('test-pass'); await p.locator('#ago').click(); await p.locator('#auth').waitFor({ state: 'hidden' }); return p;
    };
    const boss = await join('BossMan'), ghost = await join('GhostMan');
    const owner = await open('/control', 1280, 1000); await owner.locator('#pass').fill(word); await owner.locator('#enterBtn').click();
    const pick = async name => { await owner.locator('#users .who', { hasText: name }).click({ position: { x: 300, y: 10 } }); await owner.locator('#one h2', { hasText: name }).waitFor(); };
    const back = () => owner.getByRole('button', { name: 'חזרה לרשימה' }).click();
    for (const name of ['BossMan', 'GhostMan']) {
      await pick(name); assert.equal(await owner.getByRole('button', { name: 'לתת סופר אדמין' }).isVisible(), false);
      await owner.getByRole('button', { name: 'לתת פאנל אדמין' }).click(); await owner.getByRole('button', { name: 'לתת סופר אדמין' }).waitFor(); if (name === 'BossMan') await back();
    }
    for (const p of [boss, ghost]) await p.evaluate(() => { document.querySelector('[data-mode="5"]').click(); $('play').click(); });
    for (const p of [boss, ghost]) await p.waitForFunction(() => mode === 'play');
    const act = (p, d) => p.evaluate(d => new Promise(ok => testSock.emit('ctl:act', d, ok)), d);
    assert.equal(await boss.evaluate(() => !!window.testSock), true);
    assert.ok((await act(ghost, { action: 'god' })).ok); assert.ok((await act(ghost, { action: 'hide' })).ok);
    const them = () => boss.evaluate(() => { const m = T.find(t => t.userData.ref && t.userData.ref.type === 'netplayer'); return m && { seen: m.visible, ring: !!(m.userData.ghostRing && m.userData.ghostRing.visible) }; });
    await boss.waitForFunction(() => { const m = T.find(t => t.userData.ref && t.userData.ref.type === 'netplayer'); return m && !m.visible; });
    // Straight at the other player, the way the game itself reports a shot and its hit.
    const shoot = () => boss.evaluate(async () => {
      const r = T.find(t => t.userData.ref && t.userData.ref.type === 'netplayer'); if (!r) return;
      const o = { x: me.x, y: me.y + 1.34, z: me.z }, v = new THREE.Vector3(r.position.x - o.x, r.position.y + 1.05 - o.y, r.position.z - o.z).normalize();
      testSock.emit('playerShot', { weaponId: 4, weaponTier: 0, ...o, dx: v.x, dy: v.y, dz: v.z, aimYaw: Math.atan2(-v.x, -v.z), aimPitch: Math.asin(v.y) }); testSock.emit('playerHit', { targetId: r.userData.ref.playerId, damage: 60 });
    });
    const log = p => p.evaluate(() => { window.hurt = []; testSock.on('playerDamaged', d => hurt.push(d.hp)); }); await log(ghost);
    await shoot(); await ghost.waitForTimeout(1500); assert.deepEqual(await ghost.evaluate(() => hurt), [], 'an ordinary admin hurt a player in god mode');

    await back(); await pick('BossMan'); await owner.getByRole('button', { name: 'לתת סופר אדמין' }).click(); await owner.getByRole('button', { name: 'לקחת סופר אדמין' }).waitFor();
    await boss.waitForFunction(() => window.icSeeHidden); await boss.waitForTimeout(700);
    assert.deepEqual(await them(), { seen: true, ring: true });
    if (SHOTS) { await owner.screenshot({ path: SHOTS + '/super-site.png' }); await boss.evaluate(() => { const m = T.find(t => t.userData.ref && t.userData.ref.type === 'netplayer'); yaw = Math.atan2(-(m.position.x - me.x), -(m.position.z - me.z)); pitch = 0; }); await boss.waitForTimeout(1200); await boss.screenshot({ path: SHOTS + '/super-sees.png' }); await boss.evaluate(() => document.querySelector('#ctlOpen button').click()); await boss.waitForTimeout(800); await boss.screenshot({ path: SHOTS + '/super-panel.png' }); await boss.evaluate(() => document.querySelector('#ctlPanel header button').click()); }
    // The other admin's powers do nothing.
    const uid = (await act(ghost, { action: 'roster' })).players.find(p => p.name === 'BossMan').uid;
    for (const action of ['freeze', 'kill', 'kick', 'launch']) assert.match((await act(ghost, { action, uid })).error, /סופר אדמין/);
    await shoot(); await ghost.waitForFunction(() => hurt.length === 1); assert.equal(await ghost.evaluate(() => hurt[0]), 40);
    await boss.waitForTimeout(1500); await shoot(); await ghost.waitForFunction(() => hurt.includes(0));
    assert.deepEqual(errors, []);
  } finally { if (browser) await browser.close(); server.kill('SIGTERM'); }
});
