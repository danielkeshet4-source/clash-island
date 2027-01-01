// CLASH ISLAND control room: the connection for the owner's private site and the in-game admin powers.
// The site opens with the ADMIN_PASSWORD environment variable. Nothing secret is kept in this file.
const crypto = require('crypto');

const SKINS = ['rabbit', 'chicken', 'king', 'neon', 'poodle'];
// These skins can only come from the owner's site. The server remembers who received them.
const OWNER_SKINS = ['king', 'neon', 'poodle'];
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
  const userKeys = new Map(); // name in small letters -> user
  const events = [];
  const kings = new Set(); // who was given an owner-only skin: device|name or @account, with 'skin:' in front for every skin but the king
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
  // Where the player is now. With two devices in a match, the one still alive comes first.
  function place(user) {
    let out = null;
    for (const socket of socketsOf(user)) {
      const room = roomOf(socket), player = room && room.players.get(socket.id);
      if (player && player.alive !== false) return { socket, room, player };
      if (player && !out) out = { socket, room, player };
    }
    return out;
  }
  // A super admin: other admins' powers do nothing to them, their shots go through god mode, and they see hidden players.
  const isSuper = socket => { const u = socket && users.get(socket.data.userId); return !!u && u.admin && u.super && !isBanned(u) && trusts(u, socket); };
  const publicSettings = () => settings;
  const you = (user, socket) => ({ admin: !!user.admin && trusts(user, socket), super: isSuper(socket), banned: isBanned(user), bannedUntil: user.bannedUntil, banText: user.banText });
  // Who has a check next to the name: 1 admin, 2 super admin. By connection, so somebody who only typed the name gets none.
  // The names are for the friends list, where every name is a real account.
  const badges = { now: { ids: {}, names: {} }, key: '' };
  function showBadges() {
    const now = { ids: {}, names: {} };
    for (const u of users.values()) if (u.admin && !isBanned(u)) { const v = u.super ? 2 : 1; now.names[u.key] = v; for (const s of socketsOf(u)) if (trusts(u, s)) now.ids[s.id] = v; }
    const key = JSON.stringify(now); if (key === badges.key) return; badges.key = key; badges.now = now; io.emit('ctl:badges', now);
  }
  const tellYou = user => socketsOf(user).forEach(s => s.emit('ctl:you', you(user, s)));

  // ---- one player, many devices ----
  // Everyone who uses the same name is one entry. Anybody can type a name though, so powers and gifts
  // only reach devices that proved they are this player: signed in to the account with that name, or
  // already known when the owner gave the power.
  const nameKey = name => String(name).normalize('NFC').trim().toLowerCase();
  const signedIn = (user, socket) => !!socket && !!socket.data.socialKey && socket.data.socialKey === user.key;
  const trusts = (user, socket) => !!user && !!socket && (signedIn(user, socket) || user.trusted.has(socket.data.device));
  function trustNow(user) {
    note(user);
    const proven = [...user.devices].filter(([, d]) => d.signed).map(([id]) => id);
    if (proven.length) proven.forEach(id => user.trusted.add(id));
    else if (!user.trusted.size && !user.account) for (const id of user.devices.keys()) user.trusted.add(id);
  }
  // Remembers which devices are signed in. The account is checked a moment after the page says hello.
  function note(user) {
    for (const s of socketsOf(user)) { const d = user.devices.get(s.data.device); if (d && !s.data.proved && signedIn(user, s)) { s.data.proved = d.signed = true; s.emit('ctl:you', you(user, s)); sendGifts(user); } }
  }
  const MAX_DEVICES = 12;
  function addDevice(user, id, kind) {
    let d = user.devices.get(id);
    if (!d) {
      if (user.devices.size >= MAX_DEVICES) { const live = new Set(socketsOf(user).map(s => s.data.device)), old = [...user.devices].filter(([k]) => !live.has(k) && !user.trusted.has(k)).sort((a, b) => a[1].seen - b[1].seen)[0]; if (old) user.devices.delete(old[0]); }
      user.devices.set(id, d = { kind: '', seen: 0, signed: false, profile: null });
    }
    if (kind) d.kind = kind;
    d.seen = Date.now(); return d;
  }
  function deviceKind(socket) {
    const a = String(socket.handshake && socket.handshake.headers && socket.handshake.headers['user-agent'] || '');
    return !a ? '' : /iPad|Tablet/i.test(a) || /Android/.test(a) && !/Mobile/.test(a) ? 'טאבלט' : /iPhone/.test(a) ? 'אייפון' : /Android/.test(a) ? 'טלפון אנדרואיד' : /Windows/.test(a) ? 'מחשב Windows' : /CrOS/.test(a) ? 'כרומבוק' : /Mac/.test(a) ? 'מק או אייפד' : 'מחשב';
  }
  // One set of numbers from all devices. The newest one says how many Pearls there are; what only grows takes the highest.
  function mergedProfile(user) {
    let list = [...user.devices.values()].filter(d => d.profile);
    if (list.some(d => d.signed)) list = list.filter(d => d.signed);
    if (!list.length) return user.account || {};
    list.sort((a, b) => b.at - a.at); const top = k => Math.max(...list.map(d => d.profile[k] || 0));
    return { ...list[0].profile, level: top('level'), wins: top('wins'), elims: top('elims'), skins: SKINS.filter(s => list.some(d => d.profile.skins.includes(s))) };
  }

  function findUser(name) {
    const key = nameKey(name);
    let user = userKeys.get(key);
    if (!user) {
      if (users.size >= MAX_USERS) {
        const old = [...users.values()].filter(u => !u.sockets.size && !u.admin && !isBanned(u) && !u.gifts.length).sort((a, b) => a.seen - b.seen)[0];
        if (!old) return null;
        users.delete(old.id); userKeys.delete(old.key);
      }
      user = { id: nextId++, key, name, sockets: new Set(), devices: new Map(), trusted: new Set(), seen: Date.now(), admin: false, super: false, bannedUntil: 0, banText: '', gifts: [] };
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

  const SUPER_SAFE = 'הוא סופר אדמין. הכוחות שלך לא משפיעים עליו.';
  // Actions on one player. They work the same from the site and from the in-game panel.
  function playerAction(user, action, value, actor) {
    // From another player's panel only: going to them and writing to them stay possible. The owner's site can always act.
    if (actor && actor !== user && action !== 'goto' && action !== 'message') { const p = place(user); if (p ? isSuper(p.socket) : user.admin && user.super) return SUPER_SAFE; }
    if ((action === 'kick' || action === 'message') && !user.sockets.size) return 'השחקן לא מחובר עכשיו.';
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
    else if (action === 'strength') { if (typeof value !== 'number' || !Number.isFinite(value)) return 'כתוב מספר בין 0.1 ל-20.'; player.power = num(value, 0.1, 20, 1); }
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
  const botFx = b => ({ frozen: !!b.frozen, god: !!b.god, hidden: !!b.hidden, size: b.size || 1 });
  const botAt = b => ({ x: Number.isFinite(b.liveX) ? b.liveX : b.x, y: Number.isFinite(b.liveY) ? b.liveY : b.y || 0, z: Number.isFinite(b.liveZ) ? b.liveZ : b.z });
  // The same powers, on a bot. Only for super admins.
  function botAction(at, bot, action, value) {
    const { room, player, socket } = at, all = (event, data) => io.to(room.code).emit(event, data), p = botAt(bot);
    if (action === 'kill') { ctx.eliminateBot(room, bot); return ''; }
    if (action === 'heal') { bot.hp = 100; all('botHealthUpdate', { id: bot.id, hp: 100, maxHp: 100, damage: 0, by: 'ADMIN', team: bot.team }); return ''; }
    if (action === 'goto') { player.syncUntil = Date.now() + 2500; socket.emit('ctl:teleport', { x: p.x + 2, y: p.y + 1, z: p.z }); return ''; }
    if (action === 'bring' || action === 'launch') {
      if (bot.driver && room.players.get(bot.driver)?.drive === bot.id) return 'מישהו שולט בבוט הזה עכשיו.';
      const to = action === 'bring' ? { x: player.x + 2, y: player.y, z: player.z } : { x: p.x, y: p.y + 70, z: p.z, fall: true };
      bot.liveX = to.x; bot.liveY = to.y; bot.liveZ = to.z; if (ctx.leaveCar) ctx.leaveCar(room, bot.id); all('ctl:botMove', { id: bot.id, ...to }); return '';
    }
    if (action === 'dance') { all('ctl:botDance', { id: bot.id, dance: ['groove', ...DANCE_IDS].includes(value) ? value : 'disco' }); return ''; }
    if (action === 'freeze') bot.frozen = !bot.frozen; else if (action === 'god') bot.god = !bot.god; else if (action === 'hide') bot.hidden = !bot.hidden;
    else if (action === 'size') bot.size = num(value, 0.3, 4, 1); else return 'את זה אי אפשר לעשות לבוט.';
    all('ctl:bot', { id: bot.id, ...botFx(bot) }); return '';
  }
  const fx = p => ({ frozen: !!p.frozen, god: !!p.god, hidden: !!p.hidden, fly: !!p.fly, size: p.size || 1, power: p.power || 1 });

  function roomAction(room, action, value, actor) {
    const safe = actor ? [...room.players.keys()].filter(id => { const s = io.sockets.sockets.get(id); return s && s.data.userId !== actor.id && isSuper(s); }) : [];
    const everyone = (event, data) => { if (!safe.length) io.to(room.code).emit(event, data); else for (const id of room.players.keys()) if (!safe.includes(id)) io.to(id).emit(event, data); };
    if (action === 'loot') return lootRain(room) ? '' : 'אין שחקנים חיים במשחק.';
    if (action === 'bots') { for (const bot of room.bots.slice()) if (bot.alive !== false) ctx.eliminateBot(room, bot); return ''; }
    if (action === 'fireworks') { io.to(room.code).emit('ctl:fireworks', {}); return ''; }
    if (action === 'dance') { everyone('ctl:dance', { id: 'disco' }); return ''; }
    if (action === 'launch') { for (const p of room.players.values()) if (!safe.includes(p.id)) p.syncUntil = Date.now() + 2500; everyone('ctl:launch', {}); return ''; }
    if (action === 'heal') { for (const p of room.players.values()) if (p.alive !== false && !safe.includes(p.id)) { p.hp = 100; io.to(p.id).emit('playerHealed', { id: p.id, hp: 100, amount: 100, accepted: true }); } return ''; }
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
  const mark = skin => (skin === 'king' ? '' : skin + ':');
  const skinOf = k => (OWNER_SKINS.find(s => s !== 'king' && k.startsWith(s + ':')) || 'king');
  const named = (key, skin = 'king') => kings.has(mark(skin) + '@' + key) || [...kings].some(k => skinOf(k) === skin && k.endsWith('|' + key));
  function crown(user, skins) {
    trustNow(user);
    for (const s of skins) if (OWNER_SKINS.includes(s)) {
      for (const id of user.trusted) kings.add(mark(s) + id + '|' + user.key);
      if (user.account || [...user.devices.values()].some(d => d.signed)) kings.add(mark(s) + '@' + user.key);
    }
  }
  // A player has a new name: the admin panel, a block, waiting gifts and an owner-only skin go with it.
  function renamed(from, to, name) {
    const user = userKeys.get(from);
    log(`${user ? user.name : from} שינה את השם ל-${name}`);
    if (user) user.name = name;
    if (from !== to) {
      for (const k of [...kings]) if (k === mark(skinOf(k)) + '@' + from || k.endsWith('|' + from)) { kings.delete(k); kings.add(k.slice(0, -from.length) + to); }
      if (user) {
        const there = userKeys.get(to); // seen before under that name, without anything of value (see reserved)
        if (there) { for (const s of socketsOf(there)) { s.data.userId = user.id; user.sockets.add(s.id); } users.delete(there.id); }
        userKeys.delete(from); user.key = to; userKeys.set(to, user);
      }
    }
    save();
  }
  // A name the owner gave something to, or blocked, cannot be taken over by changing to it.
  const reserved = key => { const u = userKeys.get(key); return OWNER_SKINS.some(s => named(key, s)) || !!u && (u.admin || isBanned(u) || u.gifts.length > 0); };
  const mayWear = (socket, skin = 'king') => {
    const user = users.get(socket.data.userId), account = socket.data.socialKey;
    return !!(user && kings.has(mark(skin) + socket.data.device + '|' + user.key)) || !!(account && (named(account, skin) || (socket.data.ownedSkins || []).includes(skin)));
  };

  // One device opens the gift, so two open devices never add it twice. A signed-in one comes first.
  function sendGifts(user) {
    if (!user.gifts.length) return;
    const to = socketsOf(user).filter(s => trusts(user, s)).sort((a, b) => signedIn(user, b) - signedIn(user, a))[0];
    if (to) to.emit('ctl:gift', user.gifts);
  }

  function rosterFor(room) {
    return {
      players: [...room.players.values()].map(p => {
        const s = io.sockets.sockets.get(p.id), u = s && users.get(s.data.userId);
        return { uid: u ? u.id : 0, name: p.name, team: p.team, hp: Math.round(p.hp), alive: p.alive !== false, super: isSuper(s), x: Math.round(p.x), z: Math.round(p.z), yaw: +(p.yaw || 0).toFixed(2), ...fx(p) };
      }),
      bots: room.bots.map(b => ({ id: b.id, ...botFx(b), name: b.name, team: b.team, hp: Math.round(b.hp), alive: b.alive !== false, x: Math.round(Number.isFinite(b.liveX) ? b.liveX : b.x), z: Math.round(Number.isFinite(b.liveZ) ? b.liveZ : b.z) }))
    };
  }

  // ---- players ----
  io.on('connection', socket => {
    socket.data.userId = null;
    socket.emit('ctl:settings', publicSettings()); socket.emit('ctl:badges', badges.now);
    socket.use((packet, next) => {
      const name = packet[0];
      if (['quickMatch', 'createRoom', 'joinRoom', 'startMatch', 'createParty', 'joinParty'].includes(name)) {
        const user = users.get(socket.data.userId);
        if (isBanned(user)) { socket.emit('roomError', { message: user.banText || 'YOU ARE BLOCKED FROM THIS GAME' }); return; }
        if (settings.closed && !(user && user.admin && trusts(user, socket)) && !name.endsWith('Party')) { socket.emit('roomError', { message: settings.closedText || 'THE GAME IS CLOSED FOR NOW. TRY AGAIN LATER' }); return; }
        const mode = Number(packet[1] && packet[1].mode);
        if ((name === 'quickMatch' || name === 'createRoom') && settings.offModes.includes(mode)) { socket.emit('roomError', { message: 'THIS MODE IS CLOSED FOR NOW. PICK ANOTHER ONE' }); return; }
      }
      next();
    });
    socket.on('hello', data => {
      const device = String(data && data.device || ''), name = ctx.safeName(data && data.name);
      if (!/^[a-f0-9]{32}$/.test(device)) return;
      const user = findUser(name);
      if (!user) return;
      const joined = !user.sockets.size;
      if (socket.data.userId !== user.id) detach(socket);
      socket.data.device = device; const mine = addDevice(user, device, deviceKind(socket)); socket.data.proved = signedIn(user, socket); if (socket.data.proved) mine.signed = true;
      socket.data.userId = user.id; user.sockets.add(socket.id); user.name = name; user.seen = Date.now();
      const p = data.profile && typeof data.profile === 'object' ? data.profile : {};
      mine.at = Date.now();
      mine.profile = {
        kbucks: Math.round(num(p.kbucks, 0, 1e9, 0)), level: Math.round(num(p.level, 1, 999, 1)), wins: Math.round(num(p.wins, 0, 1e6, 0)), elims: Math.round(num(p.elims, 0, 1e7, 0)),
        skins: SKINS.filter(s => Array.isArray(p.skins) && p.skins.includes(s)), skin: SKINS.includes(p.skin) ? p.skin : 'default'
      };
      if (joined) log(`${name} התחבר`);
      socket.emit('ctl:you', you(user, socket));
      if (isBanned(user)) kick(user, user.banText);
      else sendGifts(user);
    });
    socket.on('ctl:giftOk', id => {
      const user = users.get(socket.data.userId);
      if (user && trusts(user, socket) && user.gifts.some(g => g.id === id)) { user.gifts = user.gifts.filter(g => g.id !== id); save(); }
    });
    // In-game admin panel. The server checks the permission on every action.
    socket.on('ctl:act', (data, reply) => {
      const done = typeof reply === 'function' ? reply : () => {};
      const actor = users.get(socket.data.userId);
      if (!actor || !actor.admin || !trusts(actor, socket) || isBanned(actor)) return done({ error: 'אין לך הרשאת אדמין.' });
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
        for (const u of room) { trustNow(u); u.gifts.push(cleanGift(d.value)); sendGifts(u); }
        save();
        log(`${actor.name} (אדמין במשחק): מתנה אל ${room.length === 1 ? room[0].name : room.length + ' שחקנים'}`);
        return done({ ok: true, sent: room.length });
      }
      if (d.action === 'roster') return done({ ok: true, me: actor.id, super: isSuper(socket), ...rosterFor(at.room) });
      if (d.scope === 'room') {
        const error = d.action === 'end' ? 'רק בעל המשחק יכול לסיים משחק.' : roomAction(at.room, String(d.action), d.value, actor);
        if (!error) log(`${actor.name} (אדמין במשחק): ${ROOM_NAMES[d.action] || d.action}`);
        return done(error ? { error } : { ok: true });
      }
      if (d.action === 'release') { letGo(socket); if (socket.data.watch) stopWatch(socket); return done({ ok: true }); }
      if (d.bot || d.action === 'control') {
        if (!isSuper(socket)) return done({ error: 'רק סופר אדמין יכול לעשות את זה.' });
        const bot = d.bot && at.room.bots.find(b => b.id === String(d.bot) && b.alive !== false), user = !d.bot && users.get(Number(d.uid));
        if (d.bot ? !bot : !user) return done({ error: d.bot ? 'הבוט כבר לא במשחק.' : 'השחקן לא במשחק שלך.' });
        const error = d.action === 'control' ? (bot ? playAsBot(socket, actor, bot) : playAs(socket, actor, user, d.codecs)) : botAction(at, bot, String(d.action), d.value);
        if (!error && bot && d.action !== 'control') log(`${actor.name} (סופר אדמין): ${ACTION_NAMES[d.action] || d.action}, הבוט ${bot.name}`);
        return done(error ? { error } : { ok: true, ...(bot ? { bot: { ...botAt(bot), hp: bot.hp, weaponId: bot.weaponId, weaponTier: bot.weaponTier } } : {}) });
      }
      const target = d.uid ? users.get(Number(d.uid)) : actor, spot = target && place(target);
      if (!spot || spot.room !== at.room) return done({ error: 'השחקן לא במשחק שלך.' });
      const error = playerAction(target, String(d.action), d.value, actor);
      if (!error && target !== actor) log(`${actor.name} (אדמין במשחק): ${ACTION_NAMES[d.action] || d.action}, ${target.name}`);
      done(error ? { error } : { ok: true, fx: fx(spot.player) });
    });
    // The owner is watching: pictures of the game go to the owner's site, and nowhere else.
    socket.on('ctl:frame', (data, reply) => {
      const list = viewers(socket.id); if (!list.length || !data) return;
      const at = Date.now(), film = Buffer.isBuffer(data.video) && data.video.length > 0 && data.video.length < 600000 && VIDEO.includes(data.codec);
      if (at - (socket.data.frameAt || 0) < 50 && !film) return; socket.data.frameAt = at;
      const image = Buffer.isBuffer(data.image) && data.image.length < 200000 && data.image[0] === 0xff && data.image[1] === 0xd8 ? data.image : null;
      const v = data.view && typeof data.view === 'object' ? data.view : {}, n = (k, hi) => Math.round(num(v[k], 0, hi, 0));
      const view = { play: v.play === true, away: v.away === true, busy: v.busy === true, hp: n('hp', 100), elims: n('elims', 999), slot: n('slot', 4), ammo: n('ammo', 9999), spare: n('spare', 9999), guns: (Array.isArray(v.guns) ? v.guns : []).slice(0, 5).map(g => text(g, 24)) };
      // For an admin inside the match: the numbers on the player's screen, so theirs show the same.
      const h = v.hud && typeof v.hud === 'object' ? v.hud : null, five = k => (Array.isArray(h[k]) ? h[k] : []).slice(0, 5).map(x => num(x, -1, 20, 0));
      const hud = h && { text: Object.fromEntries(HUD_TEXT.map(k => [k, text(h.text && h.text[k], 90)])), rar: five('rar'), build: h.build === true, piece: Math.round(num(h.piece, 0, 3, 0)), mat: Math.round(num(h.mat, 0, 2, 0)), sprint: num(h.sprint, 0, 100, 0), open: num(h.open, 0, 100, 0), hurt: num(h.hurt, 0, 1, 0), wet: h.wet === true, scope: Math.round(num(h.scope, 0, 2, 0)), x: num(h.x, -9000, 9000, 0), z: num(h.z, -9000, 9000, 0), yaw: num(h.yaw, -1e6, 1e6, 0), cam: Array.isArray(h.cam) && h.cam.length === 9 && h.cam.every(Number.isFinite) ? h.cam.map(n => num(n, -9000, 9000, 0)) : null };
      const driver = film && list.find(s => s.data.watch.inGame && s.data.watch.control);
      if (driver) {
        // A film is a chain of pictures, so none may be skipped. The player's page sends the next ones only as these arrive.
        driver.emit('frame', { uid: driver.data.watch.uid, video: data.video, codec: data.codec, key: data.key === true, t: num(data.t, 0, 1e15, 0), view: { ...view, hud } }, () => { if (typeof reply === 'function') reply(); });
        return;
      }
      for (const s of list) (s.volatile || s).emit('frame', { uid: s.data.watch.uid, image, view: s.data.watch.inGame && hud ? { ...view, hud } : view });
      if (typeof reply === 'function') reply();
    });
    // A super admin playing as another player.
    socket.on('ctl:drive', data => { const w = socket.data.watch, p = w && w.inGame && inGameOk(socket) && io.sockets.sockets.get(w.sid); if (p) p.emit('ctl:input', { ...cleanInput(data), ...(data && data.fresh === true ? { fresh: true } : {}), ...(data && data.plain === true ? { plain: true } : {}) }); });
    // The player pressed "give me back control".
    socket.on('ctl:release', () => { socket.data.restUntil = Date.now() + 30000; for (const s of viewers(socket.id)) if (s.data.watch.control) { s.data.watch.control = false; s.data.watch.rest = Date.now() + 30000; s.emit('watch', { ...watchView(s), why: 'השחקן לקח את השליטה בחזרה.' }); if (s.data.watch.inGame) stopWatch(s); } });
    socket.on('disconnect', () => { if (socket.data.watch) stopWatch(socket); detach(socket); aim(); });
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

  // ---- watching a player and playing for them ----
  // Only a signed-in owner's site can do this. The player's page shows a notice the whole time.
  // A super admin may do the same from inside the match, for the time they play as somebody.
  const siteSockets = () => [...(site.sockets && site.sockets.values ? site.sockets.values() : []), ...[...io.sockets.sockets.values()].filter(s => s.data.watch)];
  const viewers = id => siteSockets().filter(s => s.data.watch && s.data.watch.sid === id);
  const watchView = s => { const w = s.data.watch; return w ? { uid: w.uid, control: w.control, online: !!w.sid } : null; };
  const tellPlayer = id => { const p = io.sockets.sockets.get(id), list = viewers(id); if (p) { const inGame = list.find(s => s.data.watch.inGame && s.data.watch.control), by = inGame && users.get(inGame.data.userId); p.emit('ctl:watch', { on: !!list.length, control: list.some(s => s.data.watch.control), ...(by ? { by: by.name, ...(list.length === 1 ? { codecs: inGame.data.watch.codecs } : {}) } : {}) }); } };
  // Follows the player: into a match, out of it, and to another of their devices.
  function aim() {
    for (const s of siteSockets()) {
      const w = s.data.watch; if (!w) continue;
      const user = users.get(w.uid), at = user && place(user), best = user && (at ? at.socket : socketsOf(user).find(x => x.id === w.sid) || socketsOf(user).sort((a, b) => signedIn(user, b) - signedIn(user, a))[0]), sid = best ? best.id : '', was = w.sid;
      if (w.control && (!at || sid !== was || !tokenOk(s))) { w.control = false; s.emit('watch', { ...watchView(s), online: !!sid, why: 'השליטה הסתיימה כי השחקן כבר לא במשחק.' }); if (sid === was) tellPlayer(sid); }
      if (w.inGame) { if (!w.control || sid !== was || !inGameOk(s)) { if (w.control || sid === was) s.emit('watch', { uid: w.uid, control: false, why: 'השליטה הסתיימה.' }); stopWatch(s); } continue; }
      if (!tokenOk(s)) { stopWatch(s); continue; }
      if (sid === was) continue;
      w.sid = sid; if (was) tellPlayer(was); if (sid) tellPlayer(sid); s.emit('watch', watchView(s));
    }
  }
  const tokenOk = s => s.data.watch && s.data.watch.inGame ? inGameOk(s) : tokens.has(s.data.token) && tokens.get(s.data.token) > Date.now();
  const inGameOk = s => { const mine = place(users.get(s.data.userId)), to = place(users.get(s.data.watch.uid)); return isSuper(s) && !!mine && mine.socket === s && mine.player.alive !== false && !!to && to.room === mine.room && to.player.alive !== false && !isSuper(to.socket); };
  function playAs(socket, actor, user, codecs) {
    const mine = place(actor), at = place(user);
    if (user === actor) return 'זה אתה.';
    if (!mine || mine.socket !== socket || mine.player.alive === false) return 'צריך להיות חי בתוך המשחק.';
    if (!at || at.room !== mine.room || at.player.alive === false) return 'אפשר לקחת שליטה רק על מי שחי במשחק שלך.';
    if (isSuper(at.socket)) return SUPER_SAFE;
    const left = (at.socket.data.restUntil || 0) - Date.now(); if (left > 0) return `השחקן לקח את השליטה בחזרה. אפשר לנסות שוב בעוד ${Math.ceil(left / 1000)} שניות.`;
    if (viewers(at.socket.id).some(s => s !== socket && s.data.watch.control)) return 'מישהו אחר כבר שולט בו.';
    letGo(socket); if (socket.data.watch) stopWatch(socket);
    socket.data.watch = { uid: user.id, sid: at.socket.id, control: true, rest: 0, inGame: true, codecs: VIDEO.filter(c => Array.isArray(codecs) && codecs.includes(c)) };
    tellPlayer(at.socket.id); log(`${actor.name} (סופר אדמין): שליטה בדמות של ${user.name}`); return '';
  }
  // Playing as a bot: the page of the super admin reports where the bot is (see playerState in server.js).
  function playAsBot(socket, actor, bot) {
    const at = place(actor); if (!at || at.socket !== socket || at.player.alive === false) return 'צריך להיות חי בתוך המשחק.';
    const other = bot.driver && at.room.players.get(bot.driver); if (other && other !== at.player && other.drive === bot.id && other.alive !== false) return 'מישהו אחר כבר שולט בבוט הזה.';
    if (socket.data.watch) stopWatch(socket); letGo(socket);
    if (ctx.leaveCar) ctx.leaveCar(at.room, bot.id);
    at.player.drive = bot.id; bot.driver = at.player.id; bot.frozen = false; at.player.walking = false; at.player.moveSpeed = 0;
    io.to(at.room.code).emit('ctl:bot', { id: bot.id, ...botFx(bot), driver: at.player.id }); log(`${actor.name} (סופר אדמין): שליטה בבוט ${bot.name}`); return '';
  }
  function letGo(socket) {
    const room = roomOf(socket), player = room && room.players.get(socket.id); if (!player || !player.drive) return;
    const bot = room.bots.find(b => b.id === player.drive); player.drive = ''; player.syncUntil = Date.now() + 2500;
    if (bot && bot.driver === player.id) { bot.driver = ''; io.to(room.code).emit('ctl:bot', { id: bot.id, ...botFx(bot), driver: '' }); }
  }
  function stopWatch(s) { const w = s.data.watch; s.data.watch = null; if (w && w.sid) tellPlayer(w.sid); }
  // Playing as another player right now. The admin's own body waits, and nothing hurts it meanwhile.
  const away = socket => !!(socket && socket.data.watch && socket.data.watch.inGame && socket.data.watch.control);
  const VIDEO = ['avc1.42E01F', 'vp8'], HUD_TEXT = ['al', 'el', 'wd', 'sd', 'mt', 'amt', 'tc', 'hint', 'sprintLabel'];
  const PLAY_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyR', 'KeyQ', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyG', 'KeyT', 'Space', 'ShiftLeft', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5']);
  // Only what is needed to play passes: movement, looking, shooting, weapons and building.
  function cleanInput(raw) {
    const v = raw && typeof raw === 'object' ? raw : {};
    return { keys: [...new Set((Array.isArray(v.keys) ? v.keys : []).slice(0, 20).filter(k => PLAY_KEYS.has(k)))], fire: v.fire === true, aim: v.aim === true, run: v.run === true, dx: num(v.dx, -900, 900, 0), dy: num(v.dy, -900, 900, 0) };
  }

  const userView = u => {
    note(u);
    const at = place(u), live = socketsOf(u), s = live.find(x => x.data.queueTicketId) || live[0];
    return {
      id: u.id, name: u.name, online: !!s, seen: u.seen, admin: u.admin, super: u.admin && u.super, bannedUntil: isBanned(u) ? u.bannedUntil : 0, gifts: u.gifts.length, profile: mergedProfile(u),
      devices: [...u.devices].map(([id, d]) => { const on = live.filter(x => x.data.device === id); return { kind: d.kind, seen: d.seen, online: !!on.length, playing: !!at && on.includes(at.socket), signed: d.signed, trusted: d.signed || u.trusted.has(id) }; }).sort((a, b) => b.online - a.online || b.seen - a.seen),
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
  const backup = () => ({ settings, kings: [...kings], users: [...users.values()].filter(u => u.admin || isBanned(u) || u.gifts.length).map(u => ({ key: u.key, name: u.name, devices: [...u.trusted].slice(0, MAX_DEVICES), account: !!u.account, admin: u.admin, super: u.super, bannedUntil: u.bannedUntil, banText: u.banText, gifts: u.gifts })) });
  function restore(data) {
    if (touched || !data || typeof data !== 'object') return false;
    apply(data);
    log('ההגדרות שוחזרו אחרי הפעלה מחדש של השרת');
    return true;
  }
  function apply(data) {
    const fresh = new Set();
    settings = cleanSettings(data.settings, settings);
    for (const k of (Array.isArray(data.kings) ? data.kings : []).slice(0, 5000)) if (typeof k === 'string' && /^([a-z]{1,12}:)?(@|[a-f0-9]{32}\|).{1,40}$/u.test(k)) kings.add(k);
    for (const row of (Array.isArray(data.users) ? data.users : []).slice(0, 500)) {
      if (!row || typeof row !== 'object' || !row.name) continue;
      // Rows from before devices were joined are one device each; they add up to one player here.
      const m = /^([a-f0-9]{32})\|/.exec(String(row.key || '')), devices = m ? [m[1]] : (Array.isArray(row.devices) ? row.devices : []).filter(d => /^[a-f0-9]{32}$/.test(d)).slice(0, MAX_DEVICES);
      if (!m && typeof row.key !== 'string') continue;
      const user = findUser(ctx.safeName(row.name));
      if (!user) break;
      for (const d of devices) user.trusted.add(d);
      if (row.account === true && !user.account) user.account = {};
      user.admin = user.admin || row.admin === true; user.super = user.super || row.admin === true && row.super === true;
      const until = num(row.bannedUntil, 0, 1e14, 0); if (until > user.bannedUntil) { user.bannedUntil = until; user.banText = text(row.banText, 120); }
      const had = new Set(user.gifts.map(g => g.id));
      for (const g of (Array.isArray(row.gifts) ? row.gifts : []).slice(0, 40)) { const c = cleanGift(g); if (!c) continue; if (/^[a-f0-9]{16}$/.test(g.id)) c.id = g.id; if (!had.has(c.id)) { had.add(c.id); user.gifts.push(c); } }
      for (const g of user.gifts) for (const s of g.skins) if (OWNER_SKINS.includes(s)) for (const d of user.trusted) kings.add(mark(s) + d + '|' + user.key);
      fresh.add(user);
    }
    for (const user of fresh) { tellYou(user); if (isBanned(user)) kick(user, user.banText); else sendGifts(user); }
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
        trustNow(user); const g = cleanGift(d.value); crown(user, g.skins);
        user.gifts.push(g); sendGifts(user);
      }
      log(d.uid === 'all' ? `מתנה נשלחה ל-${targets.length} שחקנים` : `מתנה נשלחה אל ${targets[0].name}`);
    },
    admin(d) {
      const user = users.get(Number(d.uid)); if (!user) return 'השחקן לא נמצא.';
      user.admin = d.value === true; if (user.admin) trustNow(user); else user.super = false; tellYou(user);
      const at = !user.admin && place(user);
      if (at) { Object.assign(at.player, { god: false, hidden: false, fly: false, size: 1, power: 1 }); at.socket.emit('ctl:fx', fx(at.player)); }
      log(user.admin ? `${user.name} קיבל פאנל אדמין` : `פאנל האדמין נלקח מ-${user.name}`);
    },
    super(d) {
      const user = users.get(Number(d.uid)); if (!user) return 'השחקן לא נמצא.';
      const on = d.value === true; if (on && !user.admin) return 'קודם צריך לתת לו פאנל אדמין.';
      user.super = on; if (on) trustNow(user); tellYou(user);
      const at = on && place(user);
      if (at && isSuper(at.socket)) { at.player.frozen = false; at.socket.emit('ctl:fx', fx(at.player)); }
      log(on ? `${user.name} קיבל סופר אדמין` : `הסופר אדמין נלקח מ-${user.name}`);
    },
    ban(d) {
      const user = users.get(Number(d.uid)); if (!user) return 'השחקן לא נמצא.';
      const minutes = num(d.minutes, 1, 5256000, 60);
      user.bannedUntil = Date.now() + minutes * 60000; user.banText = text(d.value, 120); user.admin = user.super = false;
      tellYou(user); kick(user, user.banText); log(`${user.name} נחסם`);
    },
    unban(d) { const user = users.get(Number(d.uid)); if (!user) return 'השחקן לא נמצא.'; user.bannedUntil = 0; tellYou(user); log(`החסימה של ${user.name} בוטלה`); },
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
    // Opens a registered account that is not connected, so the owner can give, block or make it an admin.
    socket.on('open', async (data, reply) => {
      if (typeof reply !== 'function') return;
      if (!tokenOk(socket)) { socket.disconnect(true); return; }
      try {
        await ready;
        const key = nameKey(text(data && data.name, 40)), found = ctx.listAccounts ? (await ctx.listAccounts(key)).list.find(a => nameKey(a.name) === key) : null;
        if (!found) return reply({ error: 'אין חשבון עם השם הזה.' });
        const known = userKeys.has(key), user = findUser(ctx.safeName(found.name));
        if (!user) return reply({ error: 'יש יותר מדי שחקנים ברשימה. נסה שוב מאוחר יותר.' });
        user.account = { kbucks: found.kbucks, wins: found.wins, elims: found.elims };
        if (!known) user.seen = found.seen || 0;
        socket.emit('state', state()); reply({ ok: true, uid: user.id });
      } catch (e) { console.error('Could not open an account:', e.message); reply({ error: 'אי אפשר לקרוא את החשבונות כרגע. נסה שוב בעוד רגע.' }); }
    });
    // Watching. Control is a second, separate step, and works only inside a match.
    socket.on('watch', (data, reply) => {
      const done = typeof reply === 'function' ? reply : () => {};
      if (!tokenOk(socket)) { socket.disconnect(true); return; }
      const d = data && typeof data === 'object' ? data : {}, user = users.get(Number(d.uid)), old = socket.data.watch;
      if (d.on === false) { stopWatch(socket); return done({ ok: true }); }
      if (!user) return done({ error: 'השחקן לא נמצא.' });
      if (!user.sockets.size) return done({ error: 'השחקן לא מחובר עכשיו.' });
      if (!old || old.uid !== user.id) { stopWatch(socket); socket.data.watch = { uid: user.id, sid: '', control: false, rest: 0 }; log(`צפייה במסך של ${user.name}`); aim(); }
      const w = socket.data.watch, want = d.control === true;
      if (want && !w.control) {
        const at = place(user);
        if (!at || at.socket.id !== w.sid || at.player.alive === false) return done({ error: at && at.player.alive === false ? 'הוא כבר הודח. אפשר לקחת שליטה כשיתחיל משחק חדש.' : 'הוא עדיין בלובי. אפשר לקחת שליטה ברגע שהוא נכנס למשחק.' });
        if (w.rest > Date.now()) return done({ error: `השחקן לקח את השליטה בחזרה. אפשר לנסות שוב בעוד ${Math.ceil((w.rest - Date.now()) / 1000)} שניות.` });
        for (const s of viewers(w.sid)) s.data.watch.control = false;
        log(`שליטה בדמות של ${user.name}`);
      }
      if (want !== w.control) { w.control = want; tellPlayer(w.sid); }
      done({ ok: true, ...watchView(socket) });
    });
    socket.on('input', data => {
      const w = socket.data.watch; if (!w || !w.control || !tokenOk(socket)) return;
      const p = io.sockets.sockets.get(w.sid); if (p) p.emit('ctl:input', cleanInput(data));
    });
    socket.on('disconnect', () => stopWatch(socket));
    socket.on('logout', () => { tokens.delete(socket.data.token); socket.disconnect(true); });
  });
  const ticker = setInterval(() => { for (const u of users.values()) if (u.sockets.size) note(u); showBadges(); aim(); if (site.sockets.size) site.emit('state', state()); }, 1000);
  ticker.unref();

  return { get settings() { return settings; }, cleanSettings, enabled, ready, saved: () => writing, mayWear, mayOwn: named, renamed, reserved, isSuper, away };
};

const ACTION_NAMES = { kick: 'הוצאה מהמשחק', message: 'הודעה אישית', heal: 'ריפוי', kill: 'הדחה', freeze: 'הקפאה', god: 'חסינות', hide: 'היעלמות', fly: 'תעופה', size: 'שינוי גודל', strength: 'שינוי כוח', launch: 'שיגור לשמיים', dance: 'ריקוד', gear: 'ציוד מלא', goto: 'קפיצה אל שחקן', bring: 'הבאת שחקן' };
const ROOM_NAMES = { loot: 'מטר ציוד', bots: 'חיסול הבוטים', fireworks: 'זיקוקים', dance: 'כולם רוקדים', launch: 'שיגור כולם', heal: 'ריפוי כולם', message: 'הודעה למשחק', end: 'סיום משחק' };
module.exports.keyOf = keyOf;
module.exports.cleanSettings = cleanSettings;
module.exports.cleanGift = cleanGift;
module.exports.DEFAULTS = DEFAULTS;
