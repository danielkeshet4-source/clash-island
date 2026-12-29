// Friends, presence, party invites and gifts between player accounts.
// Everything is kept on the account record, next to the saved progress.
const crypto = require('crypto');
const { keyOf } = require('./accounts');

const MAX_FRIENDS = 60, MAX_PENDING = 30, MAX_INBOX = 20;
const PEARLS = [50, 100, 250, 500, 1000];
// What can be bought for a friend. Prices are the shop's.
const SKINS = { rabbit: 3000, chicken: 5000 };
const DANCES = { wave: 600, floss: 1200, robot: 1200, disco: 1600, jacks: 1600, kicks: 2000, spin: 2500 };

const socialOf = record => {
  const s = record.social || (record.social = {});
  for (const k of ['friends', 'incoming', 'outgoing', 'inbox', 'backup']) if (!Array.isArray(s[k])) s[k] = [];
  return s;
};
const drop = (list, value) => { const i = list.indexOf(value); if (i >= 0) list.splice(i, 1); };
const add = (list, value) => { if (!list.includes(value)) list.push(value); };

module.exports = function mountFriends({ app, express, io, store, verify, lock }) {
  const online = new Map(); // account key -> Set of sockets
  const router = express.Router();
  router.use(express.json({ limit: '4kb' }));

  const notify = (key, event, data) => { for (const s of online.get(key) || []) s.emit(event, data || {}); };
  const changed = (...keys) => keys.forEach(k => notify(k, 'social:changed'));
  function presence(key) {
    const sockets = [...(online.get(key) || [])];
    if (!sockets.length) return 'offline';
    if (sockets.some(s => s.data.roomCode)) return 'match';
    if (sockets.some(s => s.data.partyCode)) return 'party';
    return 'online';
  }

  // Two signed-in players who are in the same match or the same group right now.
  const together = (a, b) => [...(online.get(a) || [])].some(s => [...(online.get(b) || [])].some(o =>
    s.data.roomCode && s.data.roomCode === o.data.roomCode || s.data.partyCode && s.data.partyCode === o.data.partyCode));

  // Changes to two accounts are made with both locked, always in the same order.
  const both = (a, b, fn) => { const [x, y] = [a, b].sort(); return lock(x, () => lock(y, fn)); };
  async function pair(me, name, fn) {
    let other = keyOf(name);
    other = (await store.find(other))?.key || other; // someone who changed their name is still found by the old one
    if (!other || other === me || other.startsWith(':')) return { status: 400, error: 'invalid' };
    return both(me, other, async () => {
      const mine = await store.get(me), theirs = await store.get(other);
      if (!mine) return { status: 401, error: 'signed_out' };
      if (!theirs) return { status: 404, error: 'unknown' };
      const out = await fn({ me, other, mine, theirs, a: socialOf(mine), b: socialOf(theirs) });
      if (!out || !out.error) { await store.put(me, mine); await store.put(other, theirs); changed(me, other); }
      return out || {};
    });
  }
  const befriend = ({ me, other, a, b }) => {
    for (const [s, k] of [[a, other], [b, me]]) { add(s.friends, k); add(s.backup, k); drop(s.incoming, k); drop(s.outgoing, k); }
  };

  const actions = {
    request: (me, body) => pair(me, body.name, x => {
      const { a, b, other } = x;
      if (a.friends.includes(other)) return { status: 409, error: 'already' };
      if (a.incoming.includes(other)) { befriend(x); return { accepted: true }; }
      if (a.friends.length >= MAX_FRIENDS || b.friends.length >= MAX_FRIENDS) return { status: 409, error: 'full' };
      if (b.incoming.length >= MAX_PENDING || a.outgoing.length >= MAX_PENDING) return { status: 409, error: 'busy' };
      add(a.outgoing, other); add(b.incoming, x.me);
      notify(other, 'social:request', { from: x.mine.name });
    }),
    accept: (me, body) => pair(me, body.name, x => {
      if (!x.a.incoming.includes(x.other)) return { status: 404, error: 'no_request' };
      if (x.a.friends.length >= MAX_FRIENDS || x.b.friends.length >= MAX_FRIENDS) return { status: 409, error: 'full' };
      befriend(x); notify(x.other, 'social:accepted', { from: x.mine.name });
    }),
    // Declines a request, withdraws one, or ends a friendship.
    remove: (me, body) => pair(me, body.name, ({ me: m, other, a, b }) => {
      for (const [s, k] of [[a, other], [b, m]]) for (const list of [s.friends, s.incoming, s.outgoing, s.backup]) drop(list, k);
    }),
    gift: (me, body) => pair(me, body.to, ({ me: m, other, mine, theirs, a, b }) => {
      if (!a.friends.includes(other) && !together(m, other)) return { status: 403, error: 'not_friends' };
      if (b.inbox.length >= MAX_INBOX) return { status: 409, error: 'inbox_full' };
      const kind = String(body.kind), item = String(body.item || '');
      let price = 0, amount = 0;
      if (kind === 'pearls') { amount = Number(body.amount); if (!PEARLS.includes(amount)) return { status: 400, error: 'invalid' }; price = amount; }
      else if (kind === 'skin' && Object.hasOwn(SKINS, item)) price = SKINS[item];
      else if (kind === 'dance' && Object.hasOwn(DANCES, item)) price = DANCES[item];
      else return { status: 400, error: 'invalid' };
      if (kind !== 'pearls') {
        const owned = theirs.profile[kind === 'skin' ? 'ownedSkins' : 'ownedDances'] || [];
        if (owned.includes(item) || b.inbox.some(g => g.kind === kind && g.item === item)) return { status: 409, error: 'has_it' };
      }
      if ((mine.profile.kbucks || 0) < price) return { status: 402, error: 'pearls' };
      mine.profile.kbucks -= price;
      b.inbox.push({ id: crypto.randomBytes(8).toString('hex'), from: mine.name, kind, item, amount, at: Date.now() });
      notify(other, 'social:gift', { from: mine.name });
      return { spent: price, kbucks: mine.profile.kbucks };
    }),
    claim: (me, body) => lock(me, async () => {
      const mine = await store.get(me);
      if (!mine) return { status: 401, error: 'signed_out' };
      const s = socialOf(mine), gift = s.inbox.find(g => g.id === body.id);
      if (!gift) return { status: 404, error: 'no_gift' };
      s.inbox.splice(s.inbox.indexOf(gift), 1);
      const p = mine.profile;
      if (gift.kind === 'pearls') p.kbucks = Math.min(1e7, (p.kbucks || 0) + gift.amount);
      else if (gift.kind === 'skin') { p.ownedSkins = [...new Set([...(p.ownedSkins || []), gift.item])]; if (gift.item === 'chicken') p.ownedDances = [...new Set([...(p.ownedDances || []), 'chicken'])]; }
      else p.ownedDances = [...new Set([...(p.ownedDances || []), gift.item])];
      await store.put(me, mine);
      return { gift };
    }),
    // A browser remembers its friend list, so it can come back if the server loses its accounts.
    // A friendship only returns when both sides remember it.
    restore: async (me, body) => {
      const names = (Array.isArray(body.friends) ? body.friends : []).map(keyOf).filter(k => k && k !== me && !k.startsWith(':')).slice(0, MAX_FRIENDS);
      for (const typed of names) { const other = (await store.find(typed))?.key || typed; if (other === me) continue; await both(me, other, async () => {
        const mine = await store.get(me); if (!mine) return;
        const a = socialOf(mine); if (a.friends.includes(other)) return;
        add(a.backup, other); await store.put(me, mine);
        const theirs = await store.get(other); if (!theirs) return;
        const b = socialOf(theirs); if (!b.backup.includes(me)) return;
        befriend({ me, other, a, b }); await store.put(me, mine); await store.put(other, theirs); changed(me, other);
      }); }
      return {};
    }
  };

  async function overview(key) {
    const record = await store.get(key);
    if (!record) return null;
    const s = socialOf(record);
    const people = async keys => (await Promise.all(keys.map(async k => { const r = await store.get(k); return r ? { key: k, name: r.name, profile: r.profile } : null; }))).filter(Boolean);
    const friends = (await people(s.friends)).map(f => ({ name: f.name, status: presence(f.key), wins: f.profile.wins || 0, elims: f.profile.elims || 0, skin: f.profile.skin || 'default', ownedSkins: f.profile.ownedSkins || [], ownedDances: f.profile.ownedDances || [] }));
    return { friends, incoming: (await people(s.incoming)).map(p => p.name), outgoing: (await people(s.outgoing)).map(p => p.name), gifts: s.inbox, kbucks: record.profile.kbucks || 0, saved: store.kind !== 'file' };
  }

  // A limit per account, so nobody can flood others with requests.
  const used = new Map();
  const tooFast = key => {
    const now = Date.now(), list = (used.get(key) || []).filter(t => now - t < 60000);
    list.push(now); used.set(key, list);
    return list.length > 40;
  };
  const route = handler => async (req, res) => {
    try {
      const me = await verify(String(req.headers.authorization || '').replace(/^Bearer /, ''));
      if (!me) return res.status(401).json({ error: 'signed_out' });
      await handler(req, res, me.key);
    } catch (e) { console.error('Friends request failed:', e.message); res.status(503).json({ error: 'unavailable' }); }
  };
  router.get('/', route(async (req, res, key) => res.json(await overview(key))));
  router.post('/:action', route(async (req, res, key) => {
    const run = Object.hasOwn(actions, req.params.action) && actions[req.params.action];
    if (!run) return res.status(404).json({ error: 'unknown_action' });
    if (tooFast(key)) return res.status(429).json({ error: 'slow_down' });
    const out = await run(key, req.body || {});
    if (out.error) return res.status(out.status || 400).json({ error: out.error });
    res.json({ ok: true, ...out });
  }));
  app.use('/api/social', router);

  // Which browser tab belongs to which account.
  async function announce(key) {
    const record = await store.get(key);
    if (record) for (const friend of socialOf(record).friends) notify(friend, 'social:changed');
  }
  function leave(socket) {
    const key = socket.data.socialKey, set = key && online.get(key);
    socket.data.socialKey = null;
    if (!set) return;
    set.delete(socket);
    if (!set.size) { online.delete(key); announce(key).catch(() => {}); }
  }
  io.on('connection', socket => {
    socket.on('social:hello', async data => {
      try {
        const me = await verify(String(data && data.token || ''));
        if (!me) { leave(socket); return; }
        if (socket.data.socialKey === me.key) return;
        leave(socket);
        socket.data.socialKey = me.key;
        // Skins saved on the account were already checked when they were saved.
        socket.data.ownedSkins = (me.record.profile && me.record.profile.ownedSkins) || [];
        const first = !online.has(me.key);
        if (first) online.set(me.key, new Set());
        online.get(me.key).add(socket);
        if (first) await announce(me.key);
      } catch (e) { console.error('Friends sign-in failed:', e.message); }
    });
    // Asks a friend into your group.
    socket.on('social:invite', async (data, reply) => {
      const done = typeof reply === 'function' ? reply : () => {};
      try {
        const key = socket.data.socialKey, other = keyOf(data && data.name);
        if (!key) return done({ error: 'signed_out' });
        const mine = await store.get(key);
        if (!mine || !socialOf(mine).friends.includes(other)) return done({ error: 'not_friends' });
        if (!socket.data.partyCode) return done({ error: 'no_party' });
        if (!online.has(other)) return done({ error: 'offline' });
        const now = Date.now();
        if (now - (socket.data.invitedAt?.[other] || 0) < 5000) return done({ error: 'slow_down' });
        (socket.data.invitedAt || (socket.data.invitedAt = {}))[other] = now;
        notify(other, 'social:invited', { from: mine.name, code: socket.data.partyCode });
        done({ ok: true });
      } catch (e) { done({ error: 'unavailable' }); }
    });
    socket.on('disconnect', () => leave(socket));
  });

  // A player has a new name: their open pages and everyone's friend lists follow it.
  async function renamed(from, to) {
    if (from === to) { const r = await store.get(to); if (r) changed(to, ...socialOf(r).friends); return; }
    const sockets = online.get(from);
    if (sockets) { online.delete(from); online.set(to, new Set([...(online.get(to) || []), ...sockets])); for (const s of sockets) s.data.socialKey = to; }
    const record = await store.get(to); if (!record) return;
    const s = socialOf(record);
    for (const other of new Set([...s.friends, ...s.incoming, ...s.outgoing, ...s.backup])) await lock(other, async () => {
      const theirs = await store.get(other); if (!theirs) return;
      const b = socialOf(theirs); let hit = false;
      for (const list of [b.friends, b.incoming, b.outgoing, b.backup]) if (list.includes(from)) { drop(list, from); add(list, to); hit = true; }
      if (hit) { await store.put(other, theirs); changed(other); }
    });
    changed(to);
  }

  return { presence, overview, renamed };
};
module.exports.SKINS = SKINS;
module.exports.DANCES = DANCES;
module.exports.PEARLS = PEARLS;
