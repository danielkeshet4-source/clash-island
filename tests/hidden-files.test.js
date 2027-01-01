const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

test('accounts and other hidden files cannot be downloaded, the control page opens', async t => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-hidden-'));
  const { server } = require('../server'), probe = path.join(__dirname, '..', '.data', 'probe.json');
  fs.mkdirSync(path.dirname(probe), { recursive: true }); fs.writeFileSync(probe, '{}');
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { fs.unlinkSync(probe); server.closeAllConnections(); server.close(); setTimeout(() => process.exit(process.exitCode || 0), 300).unref(); });
  for (const p of ['/.data/probe.json', '/%2edata/probe.json', '/.git/config', '/tests/..%2f.data/probe.json']) assert.notEqual((await fetch(url + p)).status, 200, p);
  for (const p of ['/', '/index.html', '/control', '/drive.js', '/health', '/about.html', '/robots.txt', '/sitemap.xml', '/art/share.jpg']) assert.equal((await fetch(url + p)).status, 200, p);
  assert.equal((await fetch(url + '/control')).headers.get('x-frame-options'), 'DENY');
  // What search engines read: valid game details, and no word about the control page.
  const home = await (await fetch(url + '/')).text(); assert.match(home, /<meta name="description"/);
  JSON.parse(home.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  for (const p of ['/robots.txt', '/sitemap.xml', '/about.html']) assert.doesNotMatch(await (await fetch(url + p)).text(), /\/control/i, p);
});
