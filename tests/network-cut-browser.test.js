// A short network cut in a match must not cost the match, and a long one must free the place.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
let chromium; try { ({ chromium } = require('playwright')); } catch { /* not installed */ }

test('a player whose line drops for a moment stays in the match', { skip: !chromium }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cut-')), port = 3207;
  const server = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(port), DATA_DIR: dir, CUT_GRACE_MS: '9000' }, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 2000));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  const open = async name => {
    const p = await (await browser.newContext({ viewport: { width: 700, height: 420 } })).newPage(); p.setDefaultTimeout(60000); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
    await p.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' }); await p.locator('#auth').waitFor(); await p.waitForTimeout(2500);
    await p.fill('#an', name); await p.fill('#ap', 'secret-1'); await p.fill('#ap2', 'secret-1'); await p.evaluate(() => document.getElementById('ago').click()); await p.locator('#auth').waitFor({ state: 'hidden' }); await p.waitForTimeout(1500); return p;
  };
  try {
    const a = await open('Cut_One'), b = await open('Cut_Two');
    await b.waitForTimeout(500); for (const p of [a, b]) await p.evaluate(() => { M = MD[5]; icQueueSelectedMode(); });
    for (const p of [a, b]) await p.waitForFunction(() => mode === 'play' && icNetOthers.size === 1);
    const id = await b.evaluate(() => icConnect().id);
    await b.context().setOffline(true); await b.evaluate(() => icConnect().io.engine.close());
    await b.waitForFunction(() => !document.getElementById('cutNote').hidden); await a.waitForTimeout(1500);
    assert.equal(await a.evaluate(i => icNetOthers.has(i), id), true, 'the other player vanished during a short cut'); assert.equal(await b.evaluate(() => mode), 'play');
    await b.context().setOffline(false); await b.waitForFunction(() => icConnect().connected && !window.icCut); assert.equal(await b.evaluate(() => mode), 'play'); assert.equal(await b.evaluate(() => icConnect().id), id);
    // Both still see each other move.
    await b.evaluate(() => { me.x += 2; }); await a.waitForFunction(i => icNetOthers.has(i), id);
    const x = await a.evaluate(i => icNetOthers.get(i).mesh.position.x, id); await b.evaluate(() => { me.x -= 4; }); await a.waitForFunction(([i, v]) => Math.abs(icNetOthers.get(i).mesh.position.x - v) > .5, [id, x]);
    // The line changes and the server never hears that the old one closed.
    await b.evaluate(() => { const e = icConnect().io.engine; e.transport.ws.close = () => {}; e.close(); }); await b.waitForFunction(() => window.icCut); await b.waitForFunction(() => icConnect().connected && !window.icCut);
    assert.equal(await b.evaluate(() => mode), 'play'); assert.equal(await b.evaluate(() => icConnect().id), id); assert.equal(await a.evaluate(i => icNetOthers.has(i), id), true);
    // Gone for too long: the place is freed.
    await b.context().setOffline(true); await b.evaluate(() => icConnect().io.engine.close()); await a.waitForFunction(i => !icNetOthers.has(i) || mode !== 'play', id, { timeout: 80000 });
    assert.deepEqual([a.errors, b.errors], [[], []]);
  } finally { await browser.close(); server.kill('SIGTERM'); fs.rmSync(dir, { recursive: true, force: true }); }
});
