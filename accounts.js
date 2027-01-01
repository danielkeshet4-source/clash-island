// Player accounts kept on the server: register, log in, and save progress.
// With DATABASE_URL set, accounts live in Postgres and survive restarts and deploys.
// Without it they are written to a local file, which free hosting wipes on every deploy.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);
const NAME_RE = /^[\p{L}\p{N}_]{3,16}$/u;
const MAX_TOKENS = 5;
// The first new name is free, every one after it costs this many Pearls.
const RENAME_PRICE = 500;
// A name someone left stays theirs: nobody can take it, and logging in with it still works.
const KEEP_NAMES = 5;
const WAS = ':was:';
const keyOf = name => String(name || '').normalize('NFC').trim().toLowerCase();
const sha = v => crypto.createHash('sha256').update(v).digest('hex');

function fileStore(file) {
  let data = {};
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {
    if (e.code !== 'ENOENT') { console.error('Accounts file is unreadable, keeping a copy:', e.message); fs.copyFileSync(file, file + '.broken-' + Date.now()); }
  }
  let writing = Promise.resolve();
  const flush = () => (writing = writing.then(async () => {
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    await fs.promises.writeFile(file + '.tmp', JSON.stringify(data));
    await fs.promises.rename(file + '.tmp', file);
  }).catch(e => console.error('Could not save accounts:', e.message)));
  return {
    kind: 'file',
    // What the owner set (admins, blocks, waiting gifts, rules), kept beside the accounts.
    async loadState() { try { return JSON.parse(await fs.promises.readFile(path.join(path.dirname(file), 'control.json'), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } },
    async saveState(value) {
      const target = path.join(path.dirname(file), 'control.json');
      await fs.promises.mkdir(path.dirname(file), { recursive: true });
      await fs.promises.writeFile(target + '.tmp', JSON.stringify(value));
      await fs.promises.rename(target + '.tmp', target);
    },
    async get(key) { return Object.prototype.hasOwnProperty.call(data, key) ? structuredClone(data[key]) : null; },
    async create(key, record) { if (Object.prototype.hasOwnProperty.call(data, key)) return false; data[key] = record; await flush(); return true; },
    async put(key, record) { if (!Object.prototype.hasOwnProperty.call(data, key)) return; data[key] = record; await flush(); },
    async remove(key) { delete data[key]; await flush(); },
    // Gives an account another key, and leaves a note under the old one. False when the new key is in use.
    async move(from, to, record) {
      if (!Object.prototype.hasOwnProperty.call(data, from) || Object.prototype.hasOwnProperty.call(data, to)) return false;
      delete data[from]; delete data[WAS + to]; data[to] = record; data[WAS + from] = { to }; await flush(); return true;
    },
    async all() { return Object.entries(data).map(([key, record]) => [key, structuredClone(record)]); }
  };
}

function postgresStore(pool) {
  const ready = pool.query('CREATE TABLE IF NOT EXISTS accounts (name_key text PRIMARY KEY, record text NOT NULL)');
  ready.catch(e => console.error('Database is not reachable:', e.message));
  let table = ready;
  const init = () => table.catch(() => (table = pool.query('CREATE TABLE IF NOT EXISTS accounts (name_key text PRIMARY KEY, record text NOT NULL)')));
  let stateTable = null;
  const state = () => (stateTable || (stateTable = pool.query('CREATE TABLE IF NOT EXISTS server_state (key text PRIMARY KEY, value text NOT NULL)').catch(e => { stateTable = null; throw e; })));
  return {
    kind: 'postgres',
    async loadState() { await state(); const r = await pool.query("SELECT value FROM server_state WHERE key = 'control'"); return r.rows[0] ? JSON.parse(r.rows[0].value) : null; },
    async saveState(value) { await state(); await pool.query("INSERT INTO server_state (key, value) VALUES ('control', $1) ON CONFLICT (key) DO UPDATE SET value = $1", [JSON.stringify(value)]); },
    async get(key) { await init(); const r = await pool.query('SELECT record FROM accounts WHERE name_key = $1', [key]); return r.rows[0] ? JSON.parse(r.rows[0].record) : null; },
    async create(key, record) { await init(); const r = await pool.query('INSERT INTO accounts (name_key, record) VALUES ($1, $2) ON CONFLICT (name_key) DO NOTHING', [key, JSON.stringify(record)]); return r.rowCount === 1; },
    async put(key, record) { await init(); await pool.query('UPDATE accounts SET record = $2 WHERE name_key = $1', [key, JSON.stringify(record)]); },
    async remove(key) { await init(); await pool.query('DELETE FROM accounts WHERE name_key = $1', [key]); },
    // One statement, so an account can never be lost or doubled halfway through.
    async move(from, to, record) {
      await init();
      try {
        const r = await pool.query(`WITH freed AS (DELETE FROM accounts WHERE name_key = $1),
          moved AS (UPDATE accounts SET name_key = $2, record = $3 WHERE name_key = $4 RETURNING 1)
          INSERT INTO accounts (name_key, record) SELECT $5::text, $6::text FROM moved
          ON CONFLICT (name_key) DO UPDATE SET record = EXCLUDED.record`, [WAS + to, to, JSON.stringify(record), from, WAS + from, JSON.stringify({ to })]);
        return r.rowCount === 1;
      } catch (e) { if (e.code === '23505') return false; throw e; }
    },
    async all() { await init(); const r = await pool.query('SELECT name_key, record FROM accounts'); return r.rows.map(q => [q.name_key, JSON.parse(q.record)]); }
  };
}

function createStore() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = require('pg');
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url) || /sslmode=disable/.test(url);
    return postgresStore(new Pool({ connectionString: url, max: 5, ssl: local ? false : { rejectUnauthorized: false } }));
  }
  // The folder name starts with a dot so the static file server never serves it.
  return fileStore(path.join(process.env.DATA_DIR || path.join(__dirname, '.data'), 'accounts.json'));
}

// Only known progress fields are stored, each within sane limits.
function cleanProfile(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const num = (v, max) => Number.isFinite(Number(v)) ? Math.max(0, Math.min(max, Math.floor(Number(v)))) : 0;
  const word = v => typeof v === 'string' && /^[a-z0-9_]{1,24}$/i.test(v) ? v : null;
  const list = v => [...new Set((Array.isArray(v) ? v : []).map(word).filter(Boolean))].slice(0, 40);
  const out = {
    skin: word(p.skin) || 'default',
    color: typeof p.color === 'string' && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : (Number.isInteger(p.color) ? num(p.color, 0xffffff) : null),
    hat: num(p.hat, 20), back: num(p.back, 20), mode: num(p.mode, 20),
    games: num(p.games, 1e7), wins: num(p.wins, 1e7), elims: num(p.elims, 1e8),
    kbucks: num(p.kbucks, 1e7), xp: num(p.xp, 1e8), bpClaimed: num(p.bpClaimed, 1000),
    ownedSkins: list(p.ownedSkins), ownedDances: list(p.ownedDances),
    v: num(p.v, 100), created: num(p.created, 1e14)
  };
  if (word(p.dance)) out.dance = p.dance;
  if (p.brain && typeof p.brain === 'object') {
    // What the bots learned about this player.
    out.brain = {};
    for (const k of ['matches', 'wins', 'speed', 'turnEvery', 'jumps', 'range', 'accuracy', 'steady', 'swimSpeed', 'swimJumps']) {
      const v = Number(p.brain[k]);
      if (Number.isFinite(v)) out.brain[k] = Math.max(0, Math.min(1e6, v));
    }
  }
  return out;
}

// The accounts tab of the owner's private site: newest first. Only these fields leave this file,
// never a password hash, a sign-in token, friends or play habits.
const LIST_MAX = 200;
async function listAccounts(store, find) {
  const rows = [], q = keyOf(find).slice(0, 40);
  for (const [key, r] of await store.all()) {
    if (key.startsWith(':') || !r || typeof r.name !== 'string') continue; // ':' keys are the game's own notes
    const p = r.profile || {};
    rows.push({ key, name: r.name, made: r.made || p.created || 0, seen: r.seen || 0, games: p.games || 0, wins: p.wins || 0, elims: p.elims || 0, kbucks: p.kbucks || 0 });
  }
  const hits = rows.filter(r => r.key.includes(q)).sort((a, b) => (b.key === q) - (a.key === q) || b.made - a.made || a.name.localeCompare(b.name));
  return { total: rows.length, found: hits.length, kind: store.kind, list: hits.slice(0, LIST_MAX).map(({ key, ...row }) => row) };
}

// One change at a time per account, so two requests cannot overwrite each other.
function locker() {
  const tails = new Map();
  return (key, fn) => {
    const run = (tails.get(key) || Promise.resolve()).then(fn);
    const tail = run.catch(() => {}).then(() => { if (tails.get(key) === tail) tails.delete(key); });
    tails.set(key, tail);
    return run;
  };
}

function mountAccounts(app, express, store = createStore()) {
  const lock = locker();
  const router = express.Router();
  router.use(express.json({ limit: '16kb' }));

  // Slows down password guessing: a limited number of sign-in attempts per address.
  const attempts = new Map();
  const limited = req => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',').pop().trim();
    const now = Date.now(), a = attempts.get(ip);
    if (!a || now - a.since > 60000) { if (attempts.size > 5000) attempts.clear(); attempts.set(ip, { since: now, count: 1 }); return false; }
    return ++a.count > 30;
  };
  const route = handler => async (req, res) => {
    try { await handler(req, res); }
    catch (e) { console.error('Account request failed:', e.message); res.status(503).json({ error: 'unavailable' }); }
  };
  const issueToken = (key, record) => {
    const token = crypto.randomBytes(24).toString('hex');
    record.tokens = [...(record.tokens || []), sha(token)].slice(-MAX_TOKENS);
    return Buffer.from(key).toString('base64url') + '.' + token;
  };
  // Skins that only the owner gives: a save cannot add one the account was never given.
  const OWNER_SKINS = ['king', 'neon', 'poodle'];
  const honest = (key, profile, before) => {
    for (const s of OWNER_SKINS) if (!(before && before.ownedSkins || []).includes(s) && !(store.mayOwn && store.mayOwn(key, s))) {
      profile.ownedSkins = profile.ownedSkins.filter(x => x !== s); if (profile.skin === s) profile.skin = 'default';
    }
    return profile;
  };
  const reply = (record, token) => ({ name: record.name, token, profile: record.profile });
  const renamePrice = record => (record.renamed ? RENAME_PRICE : 0);
  // The account with this name, or the one that used to have it.
  async function find(key) {
    for (let i = 0; i < 4; i++) {
      if (!key || key.startsWith(':')) return null; // ':' keys are the game's own notes
      const record = await store.get(key);
      if (record) return { key, record };
      key = (await store.get(WAS + key))?.to;
    }
    return null;
  }
  const passwordFits = async (record, password) => crypto.timingSafeEqual(await scrypt(password, record.salt, 32), Buffer.from(record.hash, 'hex'));
  async function verify(text) {
    const [k, token] = String(text || '').split('.');
    if (!k || !token) return null;
    const found = await find(Buffer.from(k, 'base64url').toString());
    return found && found.record.tokens.includes(sha(token)) ? { ...found, token } : null;
  }
  const authed = req => verify(String(req.headers.authorization || '').replace(/^Bearer /, ''));

  router.post('/register', route(async (req, res) => {
    if (limited(req)) return res.status(429).json({ error: 'slow_down' });
    const name = String(req.body?.name || '').normalize('NFC').trim(), password = String(req.body?.password || '');
    if (!NAME_RE.test(name) || password.length < 4 || password.length > 200) return res.status(400).json({ error: 'invalid' });
    if (await store.get(WAS + keyOf(name))) return res.status(409).json({ error: 'taken' });
    const salt = crypto.randomBytes(16).toString('hex');
    const record = { name, salt, hash: (await scrypt(password, salt, 32)).toString('hex'), tokens: [], made: Date.now(), seen: Date.now(), profile: honest(keyOf(name), cleanProfile(req.body?.profile)) };
    const token = issueToken(keyOf(name), record);
    if (!await store.create(keyOf(name), record)) return res.status(409).json({ error: 'taken' });
    res.status(201).json(reply(record, token));
  }));

  router.post('/login', route(async (req, res) => {
    if (limited(req)) return res.status(429).json({ error: 'slow_down' });
    const found = await find(keyOf(req.body?.name)), password = String(req.body?.password || '').slice(0, 200);
    if (!found) return res.status(404).json({ error: 'unknown' });
    const { key, record } = found;
    if (!await passwordFits(record, password)) return res.status(401).json({ error: 'password' });
    // Read again while locked, so a gift or friend request that just arrived is kept.
    const [fresh, token] = await lock(key, async () => { const r = await store.get(key), t = issueToken(key, r); r.seen = Date.now(); await store.put(key, r); return [r, t]; });
    res.json(reply(fresh, token));
  }));

  router.get('/me', route(async (req, res) => {
    const me = await authed(req);
    if (!me) return res.status(401).json({ error: 'signed_out' });
    res.json({ name: me.record.name, profile: me.record.profile, renamePrice: renamePrice(me.record) });
  }));

  router.put('/profile', route(async (req, res) => {
    const me = await authed(req);
    if (!me) return res.status(401).json({ error: 'signed_out' });
    const profile = cleanProfile(req.body?.profile);
    await lock(me.key, async () => {
      const record = await store.get(me.key);
      if (!record) return;
      // A device that has not learned anything yet must not erase the bots' memory.
      if (!profile.brain && record.profile.brain) profile.brain = record.profile.brain;
      honest(me.key, profile, record.profile);
      record.profile = profile; record.seen = Date.now();
      await store.put(me.key, record);
    });
    res.json({ ok: true });
  }));

  // A new name for the same account. The page sends the price it showed, so nobody pays by surprise.
  router.post('/account/name', route(async (req, res) => {
    if (limited(req)) return res.status(429).json({ error: 'slow_down' });
    const me = await authed(req);
    if (!me) return res.status(401).json({ error: 'signed_out' });
    const name = String(req.body?.name || '').normalize('NFC').trim(), from = me.key, to = keyOf(name);
    if (!NAME_RE.test(name)) return res.status(400).json({ error: 'invalid' });
    const change = async () => {
      const record = await store.get(from);
      if (!record) return { status: 401, error: 'signed_out' };
      if (record.name === name) return { status: 400, error: 'same' };
      const was = Array.isArray(record.was) ? record.was : [];
      if (to !== from && (await store.get(to) || !was.includes(to) && (await store.get(WAS + to) || store.reserved && store.reserved(to)))) return { status: 409, error: 'taken' };
      const price = renamePrice(record);
      if (Number(req.body?.price) !== price) return { status: 409, error: 'price', price };
      if ((record.profile.kbucks || 0) < price) return { status: 402, error: 'pearls', price };
      record.profile.kbucks = (record.profile.kbucks || 0) - price;
      record.name = name; record.renamed = (record.renamed || 0) + 1; record.seen = Date.now();
      if (to === from) await store.put(from, record);
      else {
        const names = [...was.filter(k => k !== to), from];
        record.was = names.slice(-KEEP_NAMES);
        if (!await store.move(from, to, record)) return { status: 409, error: 'taken' };
        for (const k of names.slice(0, -KEEP_NAMES)) await store.remove(WAS + k);
        for (const k of record.was) if (k !== from) await store.put(WAS + k, { to });
      }
      return { name, spent: price, kbucks: record.profile.kbucks, renamePrice: renamePrice(record), token: Buffer.from(to).toString('base64url') + '.' + me.token };
    };
    // Always locked in the same order, so two players changing names cannot wait for each other forever.
    const [x, y] = [from, to].sort();
    const out = await lock(x, () => (x === y ? change() : lock(y, change)));
    if (out.error) return res.status(out.status).json({ error: out.error, price: out.price });
    // Friends, admins, blocks and waiting gifts follow the player to the new name.
    try { if (store.onRename) await store.onRename(from, to, name); } catch (e) { console.error('Could not finish a new name:', e.message); }
    res.json(out);
  }));

  // A new password. Every other device is signed out, this one stays in.
  router.post('/account/password', route(async (req, res) => {
    if (limited(req)) return res.status(429).json({ error: 'slow_down' });
    const me = await authed(req), next = String(req.body?.next || '');
    if (!me) return res.status(401).json({ error: 'signed_out' });
    if (next.length < 4 || next.length > 200) return res.status(400).json({ error: 'invalid' });
    if (!await passwordFits(me.record, String(req.body?.password || '').slice(0, 200))) return res.status(403).json({ error: 'password' });
    const salt = crypto.randomBytes(16).toString('hex'), hash = (await scrypt(next, salt, 32)).toString('hex');
    const done = await lock(me.key, async () => {
      const record = await store.get(me.key);
      if (!record || record.hash !== me.record.hash) return false; // changed by someone else in the meantime
      Object.assign(record, { salt, hash, tokens: [sha(me.token)] });
      await store.put(me.key, record);
      return true;
    });
    if (!done) return res.status(403).json({ error: 'password' });
    res.json({ ok: true });
  }));

  // Players can erase their own account and everything saved with it. The password is asked again.
  router.delete('/account', route(async (req, res) => {
    if (limited(req)) return res.status(429).json({ error: 'slow_down' });
    if (!NAME_RE.test(keyOf(req.body?.name))) return res.status(400).json({ error: 'invalid' });
    const found = await find(keyOf(req.body?.name)), password = String(req.body?.password || '').slice(0, 200);
    if (!found) return res.status(404).json({ error: 'unknown' });
    if (!await passwordFits(found.record, password)) return res.status(401).json({ error: 'password' });
    await store.remove(found.key);
    for (const k of found.record.was || []) await store.remove(WAS + k);
    res.json({ ok: true });
  }));

  // The bots' shared memory: a running average of how all players move and aim.
  const BRAIN = { speed: [0, 25], turnEvery: [.3, 6], jumps: [0, 40], range: [3, 70], accuracy: [0, 1], steady: [0, 1], swimSpeed: [0, 12], swimJumps: [0, 40] };
  router.get('/brain', route(async (req, res) => res.json((await store.get(':brain')) || { samples: 0 })));
  router.post('/brain', route(async (req, res) => {
    if (limited(req)) return res.status(429).json({ error: 'slow_down' });
    // Older pages do not send the swimming habits.
    const values = Object.keys(BRAIN).map(k => [k, Number(req.body?.[k] ?? (k === 'swimSpeed' ? 5 : k === 'swimJumps' ? 4 : NaN))]);
    if (values.some(([, v]) => !Number.isFinite(v))) return res.status(400).json({ error: 'invalid' });
    const old = await store.get(':brain'), samples = Math.min(1e7, (old?.samples || 0) + 1), next = { samples };
    for (const [k, v] of values) {
      const value = Math.max(BRAIN[k][0], Math.min(BRAIN[k][1], v));
      next[k] = old && Number.isFinite(old[k]) ? old[k] + (value - old[k]) / Math.min(samples, 50) : value;
    }
    if (old) await store.put(':brain', next); else await store.create(':brain', next);
    res.json({ ok: true, samples });
  }));

  app.use('/api', router);
  return Object.assign(store, { verify, lock, find });
}

module.exports = { keyOf, mountAccounts, listAccounts, createStore, fileStore, postgresStore, cleanProfile };
