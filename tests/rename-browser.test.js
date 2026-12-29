const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

test('a player changes name and password in the lobby, and a second device follows', async () => {
  const port = 3191, base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), DATABASE_URL: '', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'ic-rb-')) }, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 250)); }
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
    const errors = [];
    const device = async () => { const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(60000); await page.goto(base); await page.locator('#auth').waitFor({ state: 'visible' }); return page; };
    const login = async (page, name, password) => { await page.locator('#aT1').click(); await page.locator('#an').fill(name); await page.locator('#ap').fill(password); await page.locator('#ago').click(); };
    const state = page => page.evaluate(() => ({ acct, name: users()[acct].name, pearls: users()[acct].kbucks || 0, keys: Object.keys(users()), session: JSON.parse(ls.g(SSK)).k, token: !!icCloud.token() }));

    const one = await device();
    await one.locator('#aT0').click(); await one.locator('#an').fill('FirstName'); await one.locator('#ap').fill('old-pass'); await one.locator('#ap2').fill('old-pass'); await one.locator('#ago').click();
    await one.locator('#auth').waitFor({ state: 'hidden' });
    await one.evaluate(async () => { const U = users(); U[acct].kbucks = 650; saveUsers(U); applyAcct(); await icCloud.flush(); });
    const two = await device(); await login(two, 'FirstName', 'old-pass'); await two.locator('#auth').waitFor({ state: 'hidden' });

    // Free the first time.
    await one.locator('#acOpen').click();
    await one.waitForFunction(() => !document.querySelector('#acNameGo').disabled);
    assert.equal(await one.locator('#acNameGo').textContent(), 'CHANGE FOR FREE');
    if (process.env.SHOTS) await one.screenshot({ path: process.env.SHOTS + '/en.png' });
    await one.locator('#acNew').fill('x'); await one.locator('#acNameGo').click();
    assert.match(await one.locator('#acNameMsg').textContent(), /3 to 16/);
    await one.locator('#acNew').fill('SecondName'); await one.locator('#acNameGo').click();
    await one.locator('#acNameMsg.ok', { hasText: 'SecondName' }).waitFor();
    assert.deepEqual(await state(one), { acct: 'u:secondname', name: 'SecondName', pearls: 650, keys: ['u:secondname'], session: 'u:secondname', token: true });
    assert.equal(await one.locator('#pname').textContent(), 'SecondName');

    // Then 500 Pearls, after a second press.
    assert.equal(await one.locator('#acNameGo').textContent(), 'CHANGE FOR 500 PEARLS');
    await one.locator('#acNew').fill('ThirdName'); await one.locator('#acNameGo').click();
    assert.match(await one.locator('#acNameGo').textContent(), /PRESS AGAIN/);
    await one.locator('#acNameGo').click(); await one.locator('#acNameMsg.ok', { hasText: 'ThirdName' }).waitFor();
    assert.equal((await state(one)).pearls, 150);
    await one.locator('#acNew').fill('FourthName'); await one.locator('#acNameGo').click();
    assert.match(await one.locator('#acNameMsg').textContent(), /Not enough Pearls/);

    // The device that was still using the first name picks up the new one.
    await two.reload(); await two.waitForFunction(() => acct === 'u:thirdname');
    assert.deepEqual([(await state(two)).keys, (await state(two)).pearls], [['u:thirdname'], 150]);

    // Password.
    const change = async (a, b, c) => { await one.locator('#acOld').fill(a); await one.locator('#acNext').fill(b); await one.locator('#acAgain').fill(c); await one.locator('#acPassGo').click(); };
    await change('old-pass', 'new-pass', 'new-pas'); assert.match(await one.locator('#acPassMsg').textContent(), /do not match/);
    await change('bad-pass', 'new-pass', 'new-pass'); await one.locator('#acPassMsg', { hasText: 'wrong' }).waitFor();
    await change('old-pass', 'new-pass', 'new-pass'); await one.locator('#acPassMsg.ok', { hasText: 'was changed' }).waitFor();
    await one.locator('#acClose').click();
    await one.evaluate(() => { $('quickLanguage').value = 'he'; quickLanguage = 'he'; $('quickLanguage').dispatchEvent(new Event('change')); });
    if (process.env.SHOTS) {
      await one.screenshot({ path: process.env.SHOTS + '/lobby.png' });
      await one.locator('#acOpen').click(); await one.waitForFunction(() => !document.querySelector('#acNameGo').disabled); await one.screenshot({ path: process.env.SHOTS + '/he.png' });
      await one.setViewportSize({ width: 390, height: 780 }); await one.screenshot({ path: process.env.SHOTS + '/phone.png' });
      await one.locator('#acClose').click(); await one.screenshot({ path: process.env.SHOTS + '/phone-lobby.png' });
      await one.setViewportSize({ width: 800, height: 380 }); await one.screenshot({ path: process.env.SHOTS + '/land.png' });
      await one.locator('#acOpen').click(); await one.screenshot({ path: process.env.SHOTS + '/land-open.png' });
      await one.locator('#acPassGo').click(); assert.notEqual(await one.locator('#acPassMsg').textContent(), ''); await one.locator('#acClose').click();
    }
    await one.reload(); await one.waitForFunction(() => acct === 'u:thirdname' && icCloud.token());

    // The second device must use the new password, and may still type an old name.
    await two.reload(); await two.waitForFunction(() => document.querySelector('#amsg').textContent !== '');
    await login(two, 'FirstName', 'old-pass'); await two.locator('#amsg', { hasText: 'Wrong name or password' }).waitFor();
    await login(two, 'ThirdName', 'old-pass'); await two.locator('#amsg', { hasText: 'changed on another device' }).waitFor();
    await login(two, 'FirstName', 'new-pass'); await two.locator('#auth').waitFor({ state: 'hidden' });
    assert.deepEqual([(await state(two)).name, (await state(two)).keys], ['ThirdName', ['u:thirdname']]);
    assert.deepEqual(errors, []);
  } finally { if (browser) await browser.close(); server.kill('SIGTERM'); }
});
