const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

test('the owner sees every registered player and can play for one who is in the middle of a match', async () => {
  const port = 3193, base = `http://localhost:${port}`, word = 'local-test-only-1';
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), DATABASE_URL: '', ADMIN_PASSWORD: word, DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'ic-cb-')) }, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 250)); }
    await fetch(base + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'NotHere', password: 'test-pass' }) });
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
    const open = async (url, width, height) => { const p = await (await browser.newContext({ viewport: { width, height } })).newPage(); p.setDefaultTimeout(90000); await p.goto(base + url); return p; };
    const player = await open('/', 1100, 640);
    await player.locator('#aT0').click(); await player.locator('#an').fill('Playing'); await player.locator('#ap').fill('test-pass'); await player.locator('#ap2').fill('test-pass'); await player.locator('#ago').click(); await player.locator('#auth').waitFor({ state: 'hidden' });
    const owner = await open('/control', 1280, 800);
    await owner.locator('#pass').fill(word); await owner.locator('#enterBtn').click();
    await owner.locator('#users', { hasText: 'NotHere' }).waitFor(); await owner.locator('#users', { hasText: 'Playing' }).waitFor();

    // In the lobby there is nothing to play yet: the site says so instead of a dead button.
    await owner.locator('#users .see:visible').first().click(); await owner.locator('#wTake').click();
    await owner.locator('#toast', { hasText: 'עדיין בלובי' }).waitFor();

    await player.evaluate(() => { document.querySelector('[data-mode="2"]').click(); $('play').click(); });
    await player.waitForFunction(() => mode === 'play');
    // Like a real player at a computer: the mouse is held by the game.
    await player.waitForTimeout(1500); await player.mouse.click(550, 300); await player.waitForFunction(() => !!document.pointerLockElement);
    await player.evaluate(() => openQuickSettings()); // a menu that is open on their side must not block the owner
    await owner.waitForTimeout(2000); await owner.locator('#wTake').click(); await owner.locator('#watch.mine').waitFor();
    await owner.waitForTimeout(1500);
    const at = () => player.evaluate(() => ({ x: me.x, z: me.z, menu: quickSettingsOpen, shown: !$('ctlEye').hidden }));
    const from = await at(); assert.equal(from.menu, false, 'a menu is open and blocks every key'); assert.equal(from.shown, true);
    await owner.keyboard.down('KeyW'); await owner.waitForTimeout(8000); await owner.keyboard.up('KeyW');
    const to = await at(); assert.ok(Math.hypot(to.x - from.x, to.z - from.z) > 1.5, 'the character did not walk: ' + JSON.stringify([from, to]));
    // The player takes it back.
    await player.locator('#ctlEye button').click(); await owner.locator('#watch:not(.mine)').waitFor();
    assert.equal((await at()).menu, false);
  } finally { if (browser) await browser.close(); server.kill('SIGTERM'); }
});
