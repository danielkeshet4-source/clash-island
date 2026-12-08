const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

test('game boots and create-player/login controls work in Chromium', async () => {
  const port = 3187;
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let browser;
  let serverOutput = '';
  server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
  server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });

  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      if (server.exitCode !== null) throw new Error('Game server exited early: ' + serverOutput);
      try {
        const response = await fetch(`http://127.0.0.1:${port}/health`);
        if (response.ok) { ready = true; break; }
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    assert.equal(ready, true, 'game server did not become ready');

    browser = await chromium.launch({
      headless: true,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
    });
    const context = await browser.newContext();
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    let chickenAssetStatus = null;
    page.on('response', response => {
      if (response.url().includes('/models/chicken-warrior.obj')) chickenAssetStatus = response.status();
    });

    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => performance.getEntriesByType('resource').some(entry => entry.name.includes('/models/chicken-warrior.obj')), null, { timeout: 15000 });
    assert.equal(chickenAssetStatus, 200, 'uploaded chicken OBJ did not load from the game server');
    await page.waitForFunction(() => window.__clashChickenOBJInstances > 0, null, { timeout: 15000 });
    const uploadedChickenMeshStats = await page.evaluate(() => ({ instances: window.__clashChickenOBJInstances, vertices: window.__clashChickenOBJVertexCount, triangles: window.__clashChickenOBJTriangleCount }));
    assert.ok(uploadedChickenMeshStats.vertices >= 14000 && uploadedChickenMeshStats.triangles >= 29000, 'uploaded chicken mesh was not parsed completely: ' + JSON.stringify(uploadedChickenMeshStats));
    await page.waitForFunction(() => window.THREE && window.THREE.REVISION === '128', null, { timeout: 15000 });
    await page.locator('#auth').waitFor({ state: 'visible' });
    const startupHandlers = await page.locator('#aT1').evaluate(el => ({ onclickAttached: typeof el.onclick === 'function', disabled: el.disabled }));
    assert.deepEqual(pageErrors, [], 'browser runtime errors during startup: ' + JSON.stringify({ pageErrors, startupHandlers }));
    assert.equal(startupHandlers.onclickAttached, true, 'auth event handlers were not installed; the main game script stopped before account initialization');

    await page.evaluate(() => {
      window.__authEvents = [];
      for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click']) {
        document.addEventListener(type, event => {
          if (event.target.closest && event.target.closest('#aT1')) window.__authEvents.push({ type, target: event.target.id || event.target.tagName });
        }, true);
      }
    });
    const tabHitTest = await page.locator('#aT1').evaluate(el => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const style = getComputedStyle(el);
      return { rect: { x: r.x, y: r.y, width: r.width, height: r.height }, hit: hit && (hit.id || hit.tagName), pointerEvents: style.pointerEvents, display: style.display, visibility: style.visibility };
    });
    await page.locator('#aT1').click();
    const authEvents = await page.evaluate(() => window.__authEvents);
    assert.equal(await page.locator('#ago').textContent(), 'LOG IN', 'LOG IN tab click did not update form. hitTest=' + JSON.stringify(tabHitTest) + ' events=' + JSON.stringify(authEvents) + ' pageErrors=' + JSON.stringify(pageErrors));
    assert.equal(await page.locator('#apw2').isVisible(), false);

    await page.locator('#aT0').click();
    assert.equal(await page.locator('#ago').textContent(), 'CREATE PLAYER');
    await page.locator('#an').fill('BrowserTester42');
    await page.locator('#ap').fill('test-password-42');
    await page.locator('#ap2').fill('test-password-42');
    await page.locator('#ago').click();
    await page.locator('#auth').waitFor({ state: 'hidden', timeout: 10000 });
    assert.equal(await page.locator('#pname').textContent(), 'BrowserTester42');

    await page.locator('#lgo').click();
    await page.waitForFunction(() => document.querySelector('#auth')?.style.display !== 'none');
    assert.equal(await page.locator('#ago').textContent(), 'LOG IN');
    await page.locator('#an').fill('BrowserTester42');
    await page.locator('#ap').fill('test-password-42');
    await page.locator('#ago').click();
    await page.locator('#auth').waitFor({ state: 'hidden', timeout: 10000 });
    assert.equal(await page.locator('#pname').textContent(), 'BrowserTester42');

    await page.locator('.tab[data-t="locker"]').click();
    assert.equal(await page.locator('#lk-sk .skin-choice').count(), 1, 'locker should show only the starter skin when Chicken is not owned');
    await page.locator('#lk-close').click();
    await page.locator('.tab[data-t="shop"]').click();
    assert.equal(await page.locator('#shopSkins .shop-item').count(), 1, 'shop should contain only the Chicken Warrior bundle');
    assert.equal(await page.locator('#shopDances .shop-item').count(), 0, 'Chicken Dance should be included in the bundle, not sold separately');

    assert.deepEqual(pageErrors, [], 'browser runtime errors occurred: ' + pageErrors.join(' | '));
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
});
