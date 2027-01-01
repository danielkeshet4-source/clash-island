const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

test('F5 changes the view without leaving the match, and the hands belong to the character', async () => {
  const port = 3209, base = `http://localhost:${port}`;
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), DATABASE_URL: '', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'ic-vw-')) }, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 250)); }
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
    const p = await (await browser.newContext({ viewport: { width: 800, height: 450 } })).newPage(), errors = []; p.setDefaultTimeout(90000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && /hands/.test(m.text()) && errors.push(m.text()));
    await p.goto(base); await p.locator('#aT0').click(); await p.locator('#an').fill('Viewer'); await p.locator('#ap').fill('test-pass'); await p.locator('#ap2').fill('test-pass'); await p.locator('#ago').click(); await p.locator('#auth').waitFor({ state: 'hidden' });
    await p.evaluate(() => { window.samePage = true; document.querySelector('[data-mode="2"]').click(); $('play').click(); }); await p.waitForFunction(() => mode === 'play' && fpv());
    await p.keyboard.press('F5'); await p.waitForFunction(() => tp && meG.visible); await p.keyboard.press('F5'); await p.waitForFunction(() => !tp && fpv());
    assert.deepEqual(await p.evaluate(() => [window.samePage, mode]), [true, 'play']);
    const hands = async id => { await p.evaluate(id => setSkin(id), id); await p.waitForFunction(id => skin === id && ICPAWS[0].arm.children.length && !ICPAWS[0].m[0].visible && meG.userData.glb[id], id); await p.waitForTimeout(300); return p.evaluate(() => { let n = 0; ICPAWS[0].arm.traverse(m => { if (m.isMesh) n += m.geometry.attributes.position.count; }); return n; }); };
    const all = []; for (const id of ['default', 'rabbit', 'chicken', 'king', 'neon', 'poodle']) all.push(await hands(id));
    assert.ok(all.every(n => n > 100), String(all)); assert.equal(new Set(all).size, all.length, String(all)); assert.deepEqual(errors, []);
  } finally { if (browser) await browser.close(); server.kill('SIGTERM'); }
});
