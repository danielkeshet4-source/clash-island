// CLASH ISLAND control room: the connection for the owner's private site and the in-game admin powers.
// The site opens with the ADMIN_PASSWORD environment variable. Nothing secret is kept in this file.
const crypto = require('crypto');

const SKINS = ['rabbit', 'chicken', 'king'];
// These skins can only come from the owner's site. The server remembers who received them.
const OWNER_SKINS = ['king'];
const DANCE_IDS = ['wave', 'floss', 'robot', 'disco', 'jacks', 'kicks', 'spin', 'chicken'];
const DEFAULTS = {
  closed: false, closedText: '', offModes: [], waitSec: 20, winRounds: 25,
  playerDamage: 1, botDamage: 1, storm: 1,
  gravity: 1, speed: 1, size: 1, kbucks: 1, xp: 1, ammo: false, flyAll: false, sky: 'day'
};
const LIMITS = { waitSec: [3, 60], winRounds: [1, 50], playerDamage: [0, 5], botDamage: [0, 5], storm: [0, 5], gravity: [0.15, 1.5], speed: [0.5, 2.5], size: [0.4, 2.5], kbucks: [1, 10], xp: [1, 10] };
const SKIES = ['day', 'night', 'disco', 'sunset'];
const MIN_PASSWORD = 10;
// Another way in, without an environment variable: the owner's site makes a random password of 24
// signs (120 bits) and only its fingerprint is written here. The password cannot be worked out from it.
// Shorter or self-made passwords are never accepted this way, because this file is public.
const OWNER_KEY = '051e24ed6219c6f833b3a16dfa478de01e69878db6c83041f79b5e4568c497e4';
const MADE = /^[A-HJ-NP-Z2-9]{24}$/;
const keyOf = v => crypto.createHash('sha256').update('clash-island-owner|' + v).digest('hex');
const TOKEN_MS = 12 * 3600 * 1000;
const MAX_USERS = 1000;

const num = (v, lo, hi, d) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : d);
const text = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, max);
const digest = v => crypto.createHash('sha256').update(String(v)).digest();

function cleanSettings(raw, base) {
  const v = raw && typeof raw === 'object' ? raw : {}, out = { ...base };
  for (const key of Object.keys(LIMITS)) if (key in v) out[key] = num(v[key], LIMITS[key][0], LIMITS[key][1], out[key]);
  out.waitSec = Math.round(out.waitSec); out.winRounds = Math.round(out.winRounds);
  for (const key of ['closed', 'ammo', 'flyAll']) if (key in v) out[key] = v[key] === true;
  if ('closedText' in v) out.closedText = text(v.closedText, 120);
  if (SKIES.includes(v.sky)) out.sky = v.sky;
  if (Array.isArray(v.offModes)) out.offModes = [...new Set(v.offModes.map(Number).filter(m => Number.isInteger(m) && m >= 0 && m <= 6))];
  return out;
}
function cleanGift(raw) {
  const v = raw && typeof raw === 'object' ? raw : {};
  const gift = {
    id: crypto.randomBytes(8).toString('hex'),
    kbucks: Math.round(num(v.kbucks, 0, 100000, 0)),
    xp: Math.round(num(v.xp, 0, 100000, 0)),
    skins: SKINS.filter(s => Array.isArray(v.skins) && v.skins.includes(s)),
    dances: DANCE_IDS.filter(d => Array.isArray(v.dances) && v.dances.includes(d)),
    note: text(v.note, 80)
  };
  return gift.kbucks || gift.xp || gift.skins.length || gift.dances.length ? gift : null;
}

// ctx gives access to the match server: io, rooms, queues, parties and its helpers.
module.exports = function createControl(ctx) {
  const { io, rooms, queues, MODE_CONFIG } = ctx;
  const startedAt = Date.now();
  let settings = { ...DEFAULTS, offModes: [] };
  let touched = false; // becomes true after the first owner change since the server started
  let nextId = 1;
  const users = new Map();   // number -> user
  const userKeys = new Map(); // device|name -> user
  const events = [];
  const kings = new Set(); // players who were given an owner-only skin: device|name, or @account
  const tokens = new Map();
  const failures = new Map();
  const password = String(process.env.ADMIN_PASSWORD || '');
  const byWord = password.length >= MIN_PASSWORD, ownerKey = String(ctx.ownerKey === undefined ? OWNER_KEY : ctx.ownerKey), byKey = /^[a-f0-9]{64}$/.test(ownerKey);
  const enabled = byWord || byKey;
  const right = typed => {
    if (byWord && crypto.timingSafeEqual(digest(typed), digest(password))) return true;
    const made = typed.toUpperCase().replace(/[\s-]/g, '');
    return byKey && MADE.test(made) && crypto.timingSafeEqual(Buffer.from(keyOf(made), 'hex'), Buffer.from(ownerKey, 'hex'));
  };
  const site = io.of('/admin');

  const log = message => { events.unshift({ at: Date.now(), message }); if (events.length > 60) events.pop(); };
  const isBanned = user => !!user && user.bannedUntil > Date.now();
  const socketsOf = user => [...user.sockets].map(id => io.sockets.sockets.get(id)).filter(Boolean);
  const tell = (user, event, data) => socketsOf(user).forEach(s => s.emit(event, data));
  const roomOf = socket => (socket.data.roomCode ? rooms.get(socket.data.roomCode) : null);
  function place(user) {
    for (const socket of socketsOf(user)) {
      const room = roomOf(socket), player = room && room.players.get(socket.id);
      if (player) return { socket, room, player };
    }
    return null;
  }
  const publicSettings = () => settings;
  const you = user => ({ admin: !!user.admin, banned: isBanned(user), bannedUntil: user.bannedUntil, banText: user.banText });

  function findUser(device, name) {
    const key = device + '|' + name.toLowerCase();
    let user = userKeys.get(key);
    if (!user) {
      if (users.size >= MAX_USERS) {
        const old = [...users.values()].filter(u => !u.sockets.size && !u.admin && !isBanned(u) && !u.gifts.length).sort((a, b) => a.seen - b.seen)[0];
        if (!old) return null;
        users.delete(old.id); userKeys.delete(old.key);
      }
      user = { id: nextId++, key, name, sockets: new Set(), seen: Date.now(), admin: false, bannedUntil: 0, banText: '', gifts: [], profile: {} };
      users.set(user.id, user); userKeys.set(key, user);
    }
    return user;
  }
  function detach(socket) {
    const user = users.get(socket.data.userId);
    socket.data.userId = null;
    if (user) { user.sockets.delete(socket.id); user.seen = Date.now(); }
  }

  function kick(user, message) {
    for (const socket of socketsOf(user)) {
      ctx.cancelQueue(socket); ctx.leaveParty(socket); ctx.leaveRoom(socket);
      socket.emit('ctl:kick', { message: message || '' });
    }
  }
  function lootItems() {
    const w = () => ({ k: 'w', a: 1 + Math.floor(Math.random() * 7), rt: 1 + Math.floor(Math.random() * 2), mag: 30, res: 120 });
    return [w(), w(), w(), { k: 'h', a: 0, rt: 0, amt: 1 }, { k: 'h', a: 0, rt: 0, amt: 1 }, { k: 'm', a: 0, rt: 0, amt: 200 }, { k: 'm', a: 1, rt: 0, amt: 200 }];
  }
  function lootRain(room) {
    let n = 0;
    for (const p of room.players.values()) if (p.alive !== false) {
      io.to(room.code).emit('lootDropped', { dropId: `${room.code}:rain:${p.id}:${Date.now()}`, source: 'admin', ownerId: '', x: p.x + 3, y: p.y, z: p.z + 3, items: lootItems() });
      n++;
    }
    return n;
  }

  // Actions on one player. They work the same from the site and from the in-game panel.
  function playerAction(user, action, value, actor) {
    if (action === 'kick') { kick(user, text(value, 120)); return ''; }
    if (action === 'message') { const m = text(value, 160); if (!m) return 'כתוב הודעה קודם.'; tell(user, 'ctl:say', { message: m }); return ''; }
    const at = place(user);
    if (!at || !at.room.started) return 'השחקן לא נמצא עכשיו במשחק.';
    const { room, player, socket } = at;
    if (action === 'heal') {
      if (player.alive === false) return 'השחקן כבר הודח מהסיבוב.';
      player.hp = 100; socket.emit('playerHealed', { id: player.id, hp: 100, amount: 100, accepted: true });
    } else if (action === 'kill') {
      if (player.alive === false) return 'השחקן כבר הודח מהסיבוב.';
      ctx.eliminate(room, player);
    } else if (action === 'freeze') { player.frozen = !player.frozen; }
    else if (action === 'god') { player.god = !player.god; }
    else if (action === 'hide') { player.hidden = !player.hidden; }
    else if (action === 'fly') { player.fly = typeof value === 'boolean' ? value : !player.fly; }
    else if (action === 'size') { player.size = num(value, 0.3, 4, 1); }
    else if (action === 'warp') { if (actor !== user) return 'פעולה לא מוכרת.'; player.syncUntil = Date.now() + 2500; return ''; }
    else if (action === 'launch') { player.syncUntil = Date.now() + 2500; socket.emit('ctl:launch', {}); return ''; }
    else if (action === 'dance') { socket.emit('ctl:dance', { id: ['groove', ...DANCE_IDS].includes(value) ? value : 'disco' }); return ''; }
    else if (action === 'gear') { socket.emit('ctl:gear', {}); return ''; }
    else if (action === 'goto' || action === 'bring') {
      const mine = actor && place(actor);
      if (!mine || mine.room !== room) return 'צריך להיות באותו משחק.';
      const mover = action === 'goto' ? mine : at, target = action === 'goto' ? at : mine;
      mover.player.syncUntil = Date.now() + 2500;
      mover.socket.emit('ctl:teleport', { x: target.player.x + 2, y: target.player.y + 1, z: target.player.z });
      return '';
    } else return 'פעולה לא מוכרת.';
    socket.emit('ctl:fx', fx(player));
    return '';
  }
  const fx = p => ({ frozen: !!p.frozen, god: !!p.god, hidden: !!p.hidden, fly: !!p.fly, size: p.size || 1 });

  function roomAction(room, action, value) {
    if (action === 'loot') return lootRain(room) ? '' : 'אין שחקנים חיים במשחק.';
    if (action === 'bots') { for (const bot of room.bots.slice()) if (bot.alive !== false) ctx.eliminateBot(room, bot); return ''; }
    if (action === 'fireworks') { io.to(room.code).emit('ctl:fireworks', {}); return ''; }
    if (action === 'dance') { io.to(room.code).emit('ctl:dance', { id: 'disco' }); return ''; }
    if (action === 'launch') { for (const p of room.players.values()) p.syncUntil = Date.now() + 2500; io.to(room.code).emit('ctl:launch', {}); return ''; }
    if (action === 'heal') { for (const p of room.players.values()) if (p.alive !== false) { p.hp = 100; io.to(p.id).emit('playerHealed', { id: p.id, hp: 100, amount: 100, accepted: true }); } return ''; }
    if (action === 'message') { const m = text(value, 160); if (!m) return 'כתוב הודעה קודם.'; io.to(room.code).emit('ctl:say', { message: m }); return ''; }
    if (action === 'end') {
      for (const id of [...room.players.keys()]) {
        const s = io.sockets.sockets.get(id);
        if (s) { ctx.leaveRoom(s); s.emit('ctl:kick', { message: 'המשחק הסתיים על ידי המנהל', soft: true }); }
      }
      return '';
    }
    return 'פעולה לא מוכרת.';
  }

  // ---- owner-only skins ----
  const named = key => kings.has('@' + key) || [...kings].some(k => k.endsWith('|' + key));
  function crown(user) { kings.add(user.key); for (const s of socketsOf(user)) if (s.data.socialKey) kings.add('@' + s.data.socialKey); }
  // A player has a new name: the admin panel, a block, waiting gifts and an owner-only skin go with it.
  function renamed(from, to, name) {
    const mine = [...users.values()].filter(u => u.key.endsWith('|' + from));
    log(`${mine[0] ? mine[0].name : from} שינה את השם ל-${name}`);
    for (const user of mine) user.name = name;
    if (from !== to) {
      for (const k of [...kings]) if (k === '@' + from || k.endsWith('|' + from)) { kings.delete(k); kings.add(k.slice(0, -from.length) + to); }
      for (const user of mine) {
        const key = user.key.slice(0, -from.length) + to, there = userKeys.get(key);
        userKeys.delete(user.key);
        if (!there) { user.key = key; userKeys.set(key, user); continue; }
        there.admin = there.admin || user.admin; there.gifts = [...there.gifts, ...user.gifts].slice(0, 20); there.name = name;
        if (user.bannedUntil > there.bannedUntil) { there.bannedUntil = user.bannedUntil; there.banText = user.banText; }
        for (const s of socketsOf(user)) { s.data.userId = there.id; there.sockets.add(s.id); }
        users.delete(user.id);
      }
    }
    save();
  }
  const mayWear = socket => {
    const user = users.get(socket.data.userId), account = socket.data.socialKey;
    return !!(user && kings.has(user.key)) || !!(account && (named(account) || (socket.data.ownedSkins || []).some(s => OWNER_SKINS.includes(s))));
  };

  function sendGifts(user) { if (user.gifts.length) tell(user, 'ctl:gift', user.gifts); }

  function rosterFor(room) {
    return {
      players: [...room.players.values()].map(p => {
        const s = io.sockets.sockets.get(p.id), u = s && users.get(s.data.userId);
        return { uid: u ? u.id : 0, name: p.name, team: p.team, hp: Math.round(p.hp), alive: p.alive !== false, x: Math.round(p.x), z: Math.round(p.z), yaw: +(p.yaw || 0).toFixed(2), ...fx(p) };
      }),
      bots: room.bots.map(b => ({ name: b.name, team: b.team, hp: Math.round(b.hp), alive: b.alive !== false, x: Math.round(Number.isFinite(b.liveX) ? b.liveX : b.x), z: Math.round(Number.isFinite(b.liveZ) ? b.liveZ : b.z) }))
    };
  }

  // ---- players ----
  io.on('connection', socket => {
    socket.data.userId = null;
    socket.emit('ctl:settings', publicSettings());
    socket.use((packet, next) => {
      const name = packet[0];
      if (['quickMatch', 'createRoom', 'joinRoom', 'startMatch', 'createParty', 'joinParty'].includes(name)) {
        const user = users.get(socket.data.userId);
        if (isBanned(user)) { socket.emit('roomError', { message: user.banText || 'YOU ARE BLOCKED FROM THIS GAME' }); return; }
        if (settings.closed && !(user && user.admin) && !name.endsWith('Party')) { socket.emit('roomError', { message: settings.closedText || 'THE GAME IS CLOSED FOR NOW. TRY AGAIN LATER' }); return; }
        const mode = Number(packet[1] && packet[1].mode);
        if ((name === 'quickMatch' || name === 'createRoom') && settings.offModes.includes(mode)) { socket.emit('roomError', { message: 'THIS MODE IS CLOSED FOR NOW. PICK ANOTHER ONE' }); return; }
      }
      next();
    });
    socket.on('hello', data => {
      const device = String(data && data.device || ''), name = ctx.safeName(data && data.name);
      if (!/^[a-f0-9]{32}$/.test(device)) return;
      const user = findUser(device, name);
      if (!user) return;
      const joined = !user.sockets.size;
      if (socket.data.userId !== user.id) detach(socket);
      socket.data.userId = user.id; user.sockets.add(socket.id); user.name = name; user.seen = Date.now();
      const p = data.profile && typeof data.profile === 'object' ? data.profile : {};
      user.profile = {
        kbucks: Math.round(num(p.kbucks, 0, 1e9, 0)), level: Math.round(num(p.level, 1, 999, 1)), wins: Math.round(num(p.wins, 0, 1e6, 0)), elims: Math.round(num(p.elims, 0, 1e7, 0)),
        skins: SKINS.filter(s => Array.isArray(p.skins) && p.skins.includes(s)), skin: SKINS.includes(p.skin) ? p.skin : 'default'
      };
      if (joined) log(`${name} התחבר`);
      socket.emit('ctl:you', you(user));
      if (isBanned(user)) kick(user, user.banText);
      else sendGifts(user);
    });
    socket.on('ctl:giftOk', id => {
      const user = users.get(socket.data.userId);
      if (user && user.gifts.some(g => g.id === id)) { user.gifts = user.gifts.filter(g => g.id !== id); save(); }
    });
    // In-game admin panel. The server checks the permission on every action.
    socket.on('ctl:act', (data, reply) => {
      const done = typeof reply === 'function' ? reply : () => {};
      const actor = users.get(socket.data.userId);
      if (!actor || !actor.admin || isBanned(actor)) return done({ error: 'אין לך הרשאת אדמין.' });
      const at = place(actor), d = data && typeof data === 'object' ? data : {};
      if (!at) return done({ error: 'הפאנל עובד בתוך משחק.' });
      // Gifts from inside a match: only a player with the admin panel, and never to themselves.
      if (d.action === 'gift') {
        // Owner-only skins are given from the owner's site and nowhere else.
        if (d.value && Array.isArray(d.value.skins)) d.value.skins = d.value.skins.filter(x => !OWNER_SKINS.includes(x));
        const mates = [...at.room.players.keys()].map(id => { const s = io.sockets.sockets.get(id); return s && users.get(s.data.userId); });
        const targets = (d.scope === 'room' ? mates : mates.filter(u => u && u.id === Number(d.uid))).filter(u => u && u !== actor);
        if (!targets.length) return done({ error: 'אין כאן שחקן אחר לתת לו.' });
        if (!cleanGift(d.value)) return done({ error: 'בחר מה לתת.' });
        const room = targets.filter(u => u.gifts.length < 20);
        if (!room.length) return done({ error: 'כבר מחכות לו 20 מתנות.' });
        for (const u of room) { u.gifts.push(cleanGift(d.value)); sendGifts(u); }
        save();
        log(`${actor.name} (אדמין במשחק): מתנה אל ${room.length === 1 ? room[0].name : room.length + ' שחקנים'}`);
        return done({ ok: true, sent: room.length });
      }
      if (d.action === 'roster') return done({ ok: true, me: actor.id, ...rosterFor(at.room) });
      if (d.scope === 'room') {
        const error = d.action === 'end' ? 'רק בעל המשחק יכול לסיים משחק.' : roomAction(at.room, String(d.action), d.value);
        if (!error) log(`${actor.name} (אדמין במשחק): ${ROOM_NAMES[d.action] || d.action}`);
        return done(error ? { error } : { ok: true });
      }
      const target = d.uid ? users.get(Number(d.uid)) : actor, spot = target && place(target);
      if (!spot || spot.room !== at.room) return done({ error: 'השחקן לא במשחק שלך.' });
      const error = playerAction(target, String(d.action), d.value, actor);
      if (!error && target !== actor) log(`${actor.name} (אדמין במשחק): ${ACTION_NAMES[d.action] || d.action}, ${target.name}`);
      done(error ? { error } : { ok: true, fx: fx(spot.player) });
    });
    socket.on('disconnect', () => detach(socket));
  });

  // ---- the owner's site ----
  const addressOf = socket => {
    const forwarded = String(socket.handshake.headers['x-forwarded-for'] || '').split(',').pop().trim();
    return forwarded || socket.handshake.address;
  };
  function tooMany(key, limit) {
    const recent = (failures.get(key) || []).filter(at => Date.now() - at < 600000);
    if (recent.length) failures.set(key, recent); else failures.delete(key);
    return recent.length >= limit;
  }
  const fail = key => failures.set(key, [...(failures.get(key) || []), Date.now()].slice(-200));

  site.use((socket, next) => {
    const auth = socket.handshake.auth || {};
    if (!enabled) return next(new Error('disabled'));
    const expiry = auth.token && tokens.get(String(auth.token));
    if (expiry && expiry > Date.now()) { socket.data.token = String(auth.token); return next(); }
    if (typeof auth.password !== 'string') return next(new Error('login'));
    const ip = addressOf(socket);
    if (tooMany(ip, 8) || tooMany('*', 100)) return next(new Error('wait'));
    if (!right(auth.password.slice(0, 200))) { fail(ip); fail('*'); return next(new Error('wrong')); }
    for (const [t, until] of tokens) if (until < Date.now()) tokens.delete(t);
    socket.data.token = crypto.randomBytes(32).toString('hex');
    tokens.set(socket.data.token, Date.now() + TOKEN_MS);
    log('כניסה לחדר הבקרה');
    next();
  });

  const userView = u => {
    const at = place(u), s = socketsOf(u)[0];
    return {
      id: u.id, name: u.name, online: !!s, seen: u.seen, admin: u.admin, bannedUntil: isBanned(u) ? u.bannedUntil : 0, gifts: u.gifts.length, profile: u.profile,
      room: at ? at.room.code : '', mode: at ? at.room.mode : null, hp: at ? Math.round(at.player.hp) : null, alive: at ? at.player.alive !== false : null,
      queue: s && s.data.queueTicketId ? s.data.queueMode : null, fx: at ? fx(at.player) : null
    };
  };
  const state = () => ({
    now: Date.now(), startedAt, touched, settings, events,
    users: [...users.values()].map(userView),
    rooms: [...rooms.values()].map(r => ({ code: r.code, mode: r.mode, duel: r.duel, started: r.started, startedAt: r.startedAt || 0, storm: r.storm == null ? 1 : r.storm, round: r.round, scores: r.scores, ...rosterFor(r) })),
    queues: [...queues.entries()].map(([mode, q]) => ({ mode, count: q.entries.reduce((n, t) => n + t.members.length, 0), names: q.entries.flatMap(t => t.members.map(m => m.name)), deadline: q.deadline })).filter(q => q.count),
    // Open groups in the lobby. The join code stays out: the owner only needs to see who is there.
    parties: [...(ctx.parties || new Map()).values()].map(p => [...p.members.values()]).filter(list => list.length && !list.some(m => { const s = io.sockets.sockets.get(m.id); return s && (s.data.roomCode || s.data.queueTicketId); })).map(list => ({ names: list.map(m => m.name) }))
  });
  // Everything the owner set, so their browser can put it back after the server restarts.
  const backup = () => ({ settings, kings: [...kings], users: [...users.values()].filter(u => u.admin || isBanned(u) || u.gifts.length).map(u => ({ key: u.key, name: u.name, admin: u.admin, bannedUntil: u.bannedUntil, banText: u.banText, gifts: u.gifts })) });
  function restore(data) {
    if (touched || !data || typeof data !== 'object') return false;
    apply(data);
    log('ההגדרות שוחזרו אחרי הפעלה מחדש של השרת');
    return true;
  }
  function apply(data) {
    settings = cleanSettings(data.settings, settings);
    for (const k of (Array.isArray(data.kings) ? data.kings : []).slice(0, 5000)) if (typeof k === 'string' && /^(@|[a-f0-9]{32}\|).{1,40}$/u.test(k)) kings.add(k);
    for (const row of (Array.isArray(data.users) ? data.users : []).slice(0, 500)) {
      const m = /^([a-f0-9]{32})\|/.exec(String(row && row.key || ''));
      if (!m) continue;
      const user = findUser(m[1], ctx.safeName(row.name));
      if (!user) break;
      user.admin = row.admin === true; user.bannedUntil = num(row.bannedUntil, 0, 1e14, 0); user.banText = text(row.banText, 120);
      user.gifts = (Array.isArray(row.gifts) ? row.gifts : []).slice(0, 20).map(g => { const c = cleanGift(g); if (c && /^[a-f0-9]{16}$/.test(g.id)) c.id = g.id; return c; }).filter(Boolean);
      if (user.gifts.some(g => g.skins.some(s => OWNER_SKINS.includes(s)))) kings.add(user.key);
      tell(user, 'ctl:you', you(user));
      if (isBanned(user)) kick(user, user.banText); else sendGifts(user);
    }
    io.emit('ctl:settings', publicSettings());
  }

  // ---- kept across restarts ----
  // Free hosting restarts the server after a quiet while and on every update, so admins, blocks,
  // waiting gifts and rules are written to the database and read back when it starts.
  let loaded = !ctx.loadState, writing = Promise.resolve();
  function save() {
    if (!ctx.saveState || !loaded) return; // never write over what has not been read yet
    const copy = JSON.parse(JSON.stringify(backup()));
    writing = writing.then(() => ctx.saveState(copy)).catch(e => console.error('Could not save the control room:', e.message));
  }
  async function load() {
    try {
      const data = await ctx.loadState();
      loaded = true;
      if (data && typeof data === 'object') { apply(data); touched = true; } // newer than any copy in a browser
      else if (touched) save();
    } catch (e) {
      console.error('Could not read the control room, trying again:', e.message);
      setTimeout(load, 10000).unref();
    }
  }
  const ready = ctx.loadState ? load() : Promise.resolve();

  const commands = {
    settings(d) { settings = cleanSettings(d.value, settings); io.emit('ctl:settings', publicSettings()); log('הגדרות המשחק עודכנו'); },
    defaults() { settings = { ...DEFAULTS, offModes: [] }; io.emit('ctl:settings', publicSettings()); log('ההגדרות חזרו לרגיל'); },
    announce(d) { const m = text(d.value, 160); if (!m) return 'כתוב הודעה קודם.'; io.emit('ctl:say', { message: m }); log(`הודעה לכולם: ${m}`); },
    gift(d) {
      const targets = d.uid === 'all' ? [...users.values()].filter(u => u.sockets.size && !isBanned(u)) : [users.get(Number(d.uid))].filter(Boolean);
      if (!targets.length) return d.uid === 'all' ? 'אין כרגע שחקנים מחוברים.' : 'השחקן לא נמצא.';
      if (!cleanGift(d.value)) return 'בחר לפחות דבר אחד לתת.';
      for (const user of targets) {
        if (user.gifts.length >= 20) { if (targets.length === 1) return 'כבר מחכות לשחקן 20 מתנות.'; continue; }
        const g = cleanGift(d.value); if (g.skins.some(s => OWNER_SKINS.includes(s))) crown(user);
        user.gifts.push(g); sendGifts(user);
      }
      log(d.uid === 'all' ? `מתנה נשלחה ל-${targets.length} שחקנים` : `מתנה נשלחה אל ${targets[0].name}`);
    },
    admin(d) {
      const user = users.get(Number(d.uid)); if (!user) return 'השחקן לא נמצא.';
      user.admin = d.value === true; tell(user, 'ctl:you', you(user));
      const at = !user.admin && place(user);
      if (at) { Object.assign(at.player, { god: false, hidden: false, fly: false, size: 1 }); at.socket.emit('ctl:fx', fx(at.player)); }
      log(user.admin ? `${user.name} קיבל פאנל אדמין` : `פאנל האדמין נלקח מ-${user.name}`);
    },
    ban(d) {
      const user = users.get(Number(d.uid)); if (!user) return 'השחקן לא נמצא.';
      const minutes = num(d.minutes, 1, 5256000, 60);
      user.bannedUntil = Date.now() + minutes * 60000; user.banText = text(d.value, 120); user.admin = false;
      tell(user, 'ctl:you', you(user)); kick(user, user.banText); log(`${user.name} נחסם`);
    },
    unban(d) { const user = users.get(Number(d.uid)); if (!user) return 'השחקן לא נמצא.'; user.bannedUntil = 0; tell(user, 'ctl:you', you(user)); log(`החסימה של ${user.name} בוטלה`); },
    player(d) {
      const user = users.get(Number(d.uid)); if (!user) return 'השחקן לא נמצא.';
      const error = playerAction(user, String(d.action), d.value, null);
      if (!error) log(`${ACTION_NAMES[d.action] || d.action}: ${user.name}`);
      return error;
    },
    room(d) {
      const targets = d.code === 'all' ? [...rooms.values()].filter(r => r.started) : [rooms.get(String(d.code))].filter(Boolean);
      if (!targets.length) return 'אין כרגע משחק פעיל.';
      let error = '';
      for (const room of targets) error = roomAction(room, String(d.action), d.value) || error;
      if (!error) log(`${ROOM_NAMES[d.action] || d.action}${d.code === 'all' ? ' בכל המשחקים' : ''}`);
      return error;
    },
    startQueue(d) { const mode = Number(d.mode); if (!MODE_CONFIG[mode] || !queues.get(mode) || !queues.get(mode).entries.length) return 'אין מי שמחכה במצב הזה.'; ctx.flushQueue(mode, true); log('משחק הופעל בלי לחכות'); }
  };

  site.on('connection', socket => {
    socket.emit('ready', { token: socket.data.token });
    socket.emit('state', state());
    socket.on('restore', async (data, reply) => { await ready; const ok = restore(data); if (ok) { touched = true; save(); } if (typeof reply === 'function') reply(ok); socket.emit('state', state()); });
    socket.on('do', async (data, reply) => {
      await ready;
      const done = typeof reply === 'function' ? reply : () => {};
      if (!tokens.has(socket.data.token) || tokens.get(socket.data.token) < Date.now()) { socket.disconnect(true); return; }
      const name = String(data && data.do);
      if (!Object.prototype.hasOwnProperty.call(commands, name)) return done({ error: 'פעולה לא מוכרת.' });
      const error = commands[name](data);
      if (!error) { touched = true; save(); }
      done(error ? { error } : { ok: true });
      site.emit('state', state());
      if (!error) site.emit('backup', backup());
    });
    // The accounts tab: every registered account, asked for only when the tab is open.
    socket.on('accounts', async (data, reply) => {
      if (typeof reply !== 'function') return;
      if (!tokens.has(socket.data.token) || tokens.get(socket.data.token) < Date.now()) { socket.disconnect(true); return; }
      if (!ctx.listAccounts) return reply({ error: 'רשימת החשבונות לא זמינה.' });
      try { reply(await ctx.listAccounts(text(data && data.find, 40))); }
      catch (e) { console.error('Could not list accounts:', e.message); reply({ error: 'אי אפשר לקרוא את החשבונות כרגע. נסה שוב בעוד רגע.' }); }
    });
    socket.on('logout', () => { tokens.delete(socket.data.token); socket.disconnect(true); });
  });
  const ticker = setInterval(() => { if (site.sockets.size) site.emit('state', state()); }, 1000);
  ticker.unref();

  return { get settings() { return settings; }, cleanSettings, enabled, ready, saved: () => writing, mayWear, mayOwn: named, renamed };
};

const ACTION_NAMES = { kick: 'הוצאה מהמשחק', message: 'הודעה אישית', heal: 'ריפוי', kill: 'הדחה', freeze: 'הקפאה', god: 'חסינות', hide: 'היעלמות', fly: 'תעופה', size: 'שינוי גודל', launch: 'שיגור לשמיים', dance: 'ריקוד', gear: 'ציוד מלא', goto: 'קפיצה אל שחקן', bring: 'הבאת שחקן' };
const ROOM_NAMES = { loot: 'מטר ציוד', bots: 'חיסול הבוטים', fireworks: 'זיקוקים', dance: 'כולם רוקדים', launch: 'שיגור כולם', heal: 'ריפוי כולם', message: 'הודעה למשחק', end: 'סיום משחק' };
module.exports.keyOf = keyOf;
module.exports.cleanSettings = cleanSettings;
module.exports.cleanGift = cleanGift;
module.exports.DEFAULTS = DEFAULTS;
