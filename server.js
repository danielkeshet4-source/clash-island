











const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { mountAccounts, listAccounts } = require('./accounts');
const { waveAt, surface, hill } = require('./waves');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.ALLOWED_ORIGIN ? process.env.ALLOWED_ORIGIN.split(',') : '*' },
  pingInterval: 12000,
  pingTimeout: 15000,
  // A short network cut: the same connection comes back with everything it missed. See "keepPlace".
  connectionStateRecovery: { maxDisconnectionDuration: Number(process.env.CUT_GRACE_MS) || 20000 }
});

// A phone that moves from WiFi to mobile data is back before the server noticed it was gone.
// The old line is closed first then, so that the new one can take over its place.
{
  const adapter = io.of('/').adapter, restore = adapter.restoreSession.bind(adapter);
  adapter.restoreSession = (pid, offset) => {
    for (const old of io.sockets.sockets.values()) if (pid && old.pid === pid) { const line = old.conn; old._onclose('forced close'); line.close(true); break; }
    return restore(pid, offset);
  };
}

// The game files (index.html, server.js, package.json) live in the repository root.
// The owner's control page. Nothing in the game links to it, and without the owner's password it shows and does nothing.
app.get(['/control', '/control.html'], (_req, res) => {
  res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-cache' });
  res.sendFile(path.join(__dirname, 'control.html'));
});
// Hidden folders (.data holds accounts when there is no database, .git the history) are never served.
app.use((req, res, next) => { let p; try { p = decodeURIComponent(req.path); } catch { return res.sendStatus(400); } return /(^|[\\/])\./.test(p) ? res.sendStatus(404) : next(); });
app.use(express.static(__dirname, { dotfiles: 'ignore' }));
// Serve uploaded 3D character assets from a stable root URL.
app.use('/models', express.static(path.join(__dirname, 'public', 'models'), { fallthrough: false }));
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
const accounts = mountAccounts(app, express);
const friends = require('./friends-server')({ app, express, io, store: accounts, verify: accounts.verify, lock: accounts.lock });
app.get('/api/storage', (_req, res) => res.json({ kind: accounts.kind }));
app.get('/health', (_req, res) => res.json({ ok: true, service: 'clash-island-online', accounts: accounts.kind }));

const PARTY_LIMIT = 4;
// A friend whose phone locked, who switched apps or whose line dropped keeps their place this long.
const PARTY_GRACE_MS = Number(process.env.PARTY_GRACE_MS) || 10 * 60 * 1000;
const partyKey = v => (typeof v === 'string' && /^[a-z0-9]{16,40}$/i.test(v) ? v : '');
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// Minimum milliseconds between shots per weapon (a bit under the client fire rate to allow jitter).
const SHOT_INTERVALS = { 1: 70, 2: 500, 3: 45, 4: 700, 5: 120, 6: 450, 7: 20 };
const WEAPON_RANGES = { 1: 200, 2: 55, 3: 140, 4: 360, 5: 150, 6: 260, 7: 180 };
const rooms = new Map();
const parties = new Map();
const queues = new Map();
const now = () => Date.now();
const createControl = require('./control-server');
let control = null; // owner's control room, created at the end of this file
const rules = () => (control ? control.settings : createControl.DEFAULTS);
const waitMs = () => rules().waitSec * 1000;

// Mode IDs match the game mode picker in index.html.
const MODE_CONFIG = {
  0: { name: 'SOLO', capacity: 40, teamSize: 1, duel: false },
  1: { name: 'DUO', capacity: 40, teamSize: 2, duel: false },
  2: { name: 'TRAINING', capacity: 9, teamSize: 1, duel: false },
  3: { name: 'TRIO', capacity: 39, teamSize: 3, duel: false },
  4: { name: 'SQUAD', capacity: 40, teamSize: 4, duel: false },
  5: { name: '1V1 ARENA', capacity: 2, teamSize: 1, duel: true },
  6: { name: '2V2 ARENA', capacity: 4, teamSize: 2, duel: true }
};

function makeCode() {
  let code;
  do {
    code = Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
  } while (rooms.has(code) || parties.has(code));
  return code;
}
function safeName(value) {
  const s = String(value || 'PLAYER').replace(/[^\p{L}\p{N}_ -]/gu, '').trim().slice(0, 18);
  return s || 'PLAYER';
}
// What a player asks to wear. An owner-only skin is taken off anyone who was not given it.
const OWNER_LOOKS = ['king', 'neon', 'poodle'];
function dress(socket, value) {
  const look = cleanAppearance(value);
  if (OWNER_LOOKS.includes(look.skin) && !(control && control.mayWear(socket, look.skin))) look.skin = 'default';
  return look;
}
function cleanAppearance(value) {
  const a = value && typeof value === 'object' ? value : {};
  const color = typeof a.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(a.color) ? a.color.toLowerCase() : null;
  return { color, hat: Math.max(0, Math.min(6, Number.isFinite(Number(a.hat)) ? Math.trunc(Number(a.hat)) : 0)), back: Math.max(0, Math.min(5, Number.isFinite(Number(a.back)) ? Math.trunc(Number(a.back)) : 0)), skin: ['chicken', 'rabbit', 'king', 'neon', 'poodle'].includes(a.skin) ? a.skin : 'default' };
}
function cleanInventorySnapshot(raw) {
  const value = raw && typeof raw === 'object' ? raw : {};
  const int = (v, min, max, fallback = 0) => Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.floor(Number(v)))) : fallback;
  const slots = (Array.isArray(value.slots) ? value.slots : []).slice(0, 5).map(item => {
    if (!item || typeof item !== 'object') return null;
    const id = int(item.id, 1, 8, 0);
    if (!id) return null;
    return { id, tier: int(item.tier, 0, 2), mag: int(item.mag, 0, 500), res: int(item.res, 0, 2000) };
  });
  const backpack = (Array.isArray(value.backpack) ? value.backpack : []).slice(0, 15).map(item => {
    if (!item || Number(item.id) !== 8) return null;
    return { id: 8, mag: int(item.mag, 1, 3, 1) };
  });
  const ammoStock = Array(8).fill(0);
  if (Array.isArray(value.ammoStock)) for (let i = 1; i <= 7; i++) ammoStock[i] = int(value.ammoStock[i], 0, 5000);
  const mats = [0, 1, 2].map(i => int(Array.isArray(value.mats) ? value.mats[i] : 0, 0, 9999));
  return { slots, backpack, ammoStock, mats };
}
function inventoryToLootItems(inventory) {
  const inv = cleanInventorySnapshot(inventory);
  const items = [];
  const addMedkits = count => { for (let i = 0; i < Math.min(6, Math.max(0, count)); i++) items.push({ k: 'h', a: 0, rt: 0, amt: 1 }); };
  for (const slot of inv.slots) {
    if (!slot) continue;
    if (slot.id >= 1 && slot.id <= 7) items.push({ k: 'w', a: slot.id, rt: slot.tier, mag: slot.mag, res: slot.res });
    else if (slot.id === 8) addMedkits(slot.mag || 1);
  }
  for (const item of inv.backpack) if (item && item.id === 8) addMedkits(item.mag || 1);
  for (let id = 1; id <= 7; id++) if (inv.ammoStock[id] > 0) items.push({ k: 'a', a: id, rt: 0, amt: inv.ammoStock[id] });
  for (let id = 0; id < 3; id++) if (inv.mats[id] > 0) items.push({ k: 'm', a: id, rt: 0, amt: inv.mats[id] });
  return items.slice(0, 32);
}
const BOT_CLIP = { 1: 30, 2: 8, 3: 30, 4: 1, 5: 24, 6: 5, 7: 100 };
const BOT_RESERVE = { 1: 75, 2: 24, 3: 90, 4: 12, 5: 48, 6: 15, 7: 180 };
function makeBotInventory(weaponId, weaponTier, index) {
  const ammoStock = Array(8).fill(0);
  const slots = [{ id: weaponId, tier: weaponTier, mag: BOT_CLIP[weaponId] || 20, res: BOT_RESERVE[weaponId] || 40 }];
  if (index % 2 === 0) slots.push({ id: 8, tier: 0, mag: 1, res: 0 });
  return cleanInventorySnapshot({ slots, backpack: [], ammoStock, mats: [0, 0, 0] });
}
function emitLootDrop(room, source, ownerId, position, inventory) {
  const items = inventoryToLootItems(inventory);
  if (!items.length) return;
  const x = Number(position && position.x) || 0;
  const y = Number(position && position.y) || 0;
  const z = Number(position && position.z) || 0;
  io.to(room.code).emit('lootDropped', {
    dropId: `${room.code}:${source}:${ownerId}:${now()}`,
    source, ownerId, x, y, z, items
  });
}
// A super admin hurts players who are in god mode too.
const breaksGod = id => !!(control && control.isSuper(io.sockets.sockets.get(id)));
// The bot a super admin is playing as right now. Their own character waits where it stood and cannot be hurt.
function drivenBot(room, player) {
  if (!player || !player.drive) return null;
  const bot = room.bots.find(b => b.id === player.drive);
  if (bot && bot.alive !== false && bot.driver === player.id) return bot;
  player.drive = ''; player.syncUntil = now() + 2500;
  return null;
}
// A super admin who is playing as another player: their own body cannot be hurt meanwhile.
const isAway = player => !!(control && control.away(io.sockets.sockets.get(player.id)));
const driverOf = (room, bot) => { const p = bot.driver && room.players.get(bot.driver); return p && p.alive !== false && p.drive === bot.id ? p : null; };
const standsAt = bot => ({ x: Number.isFinite(bot.liveX) ? bot.liveX : bot.x, y: Number.isFinite(bot.liveY) ? bot.liveY : bot.y || 0, z: Number.isFinite(bot.liveZ) ? bot.liveZ : bot.z });
// Damage to a bot that somebody plays as: same path as any other hit, round end included.
function hurtDriven(room, bot, damage, by) {
  if (bot.god || damage <= 0) return;
  hurtBot(room, bot, damage, by);
  if (bot.alive === false && room.duel && !teamHasLivingCombatants(room, bot.team)) finishDuelRound(room, bot.team === 0 ? 1 : 0);
}
function hurtBot(room, bot, damage, by) {
  if (bot.alive === false || bot.hp <= 0 || bot.god && !breaksGod(by)) return;
  bot.hp = Math.max(0, bot.hp - damage);
  io.to(room.code).emit('botHealthUpdate', { id: bot.id, hp: bot.hp, maxHp: 100, damage, by, team: bot.team });
  if (bot.hp > 0) return;
  bot.alive = false;
  if (Number.isFinite(bot.liveX)) { bot.x = bot.liveX; bot.z = bot.liveZ; }
  dropBotLoot(room, bot);
  io.to(room.code).emit('botEliminated', { id: bot.id, team: bot.team, by });
}
// Damage from cars, shared by crashes, explosions and being run over.
const carRooms = require('./car-rooms')({
  io, roomFor,
  hurtPlayer(room, player, amount, from, by) {
    const damage = amount * rules().playerDamage;
    if ((player.god || drivenBot(room, player) || isAway(player)) && !breaksGod(by) || player.alive === false || player.hp <= 0 || damage <= 0) return;
    player.hp = Math.max(0, player.hp - damage);
    io.to(player.id).emit('playerDamaged', { id: player.id, hp: player.hp, damage, from });
    if (player.hp > 0) return;
    player.alive = false;
    dropPlayerLoot(room, player);
    io.to(room.code).emit('playerEliminated', { id: player.id, by: by || from, team: player.team });
  },
  hurtBot
});
// One player's page moves the bots. When that player is out, or their page goes quiet, someone still playing takes over.
function passHost(room, from, to = null) {
  if (room.hostId !== from || !room.started) return;
  const next = to || [...room.players.values()].find(p => p.id !== from && p.alive !== false && p.hp > 0);
  if (!next) return;
  room.hostId = next.id; room.lastBotState = now();
  io.to(room.code).emit('hostChanged', { hostId: room.hostId });
}
function dropPlayerLoot(room, player) {
  if (!player || player.lootDropped) return;
  player.lootDropped = true;
  carRooms.leave(room, player.id);
  passHost(room, player.id);
  emitLootDrop(room, 'player', player.id, player, player.inventory);
}
function dropBotLoot(room, bot) {
  if (!bot || bot.lootDropped) return;
  bot.lootDropped = true;
  carRooms.leave(room, bot.id);
  emitLootDrop(room, 'bot', bot.id, bot, bot.inventory);
}
function modeConfig(mode) { return MODE_CONFIG[Number(mode)] || null; }
function seatOffsetForSlot(playerSlot) {
  const slot = Math.max(0, Number(playerSlot) || 0);
  const col = slot % 4;
  const row = Math.floor(slot / 4);
  return { x: (col - 1.5) * 4.0, z: (row - 1) * 4.0 };
}
function publicPlayers(room) {
  return [...room.players.values()].map(p => ({
    id: p.id, name: p.name, team: p.team, slot: p.slot, teamSlot: p.teamSlot || 0,
    x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch,
    walking: !!p.walking, moveSpeed: Number.isFinite(p.moveSpeed) ? p.moveSpeed : 0,
    phase: p.phase || 'ground', aiming: !!p.aiming,
    appearance: p.appearance || cleanAppearance(null), weaponId: Number.isInteger(p.weaponId) ? p.weaponId : 0, weaponTier: Number.isInteger(p.weaponTier) ? p.weaponTier : 0, alive: p.alive !== false,
    size: p.size || 1, hidden: !!p.hidden
  }));
}
function socketById(id) { return io.sockets.sockets.get(id); }
function roomFor(socket) { return socket.data.roomCode ? rooms.get(socket.data.roomCode) : null; }
function emitRoom(room) {
  io.to(room.code).emit('roomUpdate', {
    code: room.code, mode: room.mode, capacity: room.capacity,
    started: room.started, players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, team: p.team, slot: p.slot
    }))
  });
}
function removeRemoteRoomPlayer(socket) {
  const room = roomFor(socket);
  if (!room) return;
  const leaving = room.players.get(socket.id);
  room.players.delete(socket.id);
  carRooms.leave(room, socket.id);
  socket.leave(room.code);
  socket.data.roomCode = null;
  io.to(room.code).emit('playerLeft', { id: socket.id });
  io.to(room.code).emit('serverNotice', { message: 'A player left the match.' });
  if (room.players.size === 0) {
    clearTimeout(room.resetTimer);
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === socket.id) {
    room.hostId = room.players.keys().next().value;
    io.to(room.code).emit('hostChanged', { hostId: room.hostId });
  }
  if (!room.started) return emitRoom(room);
  // Arena matches end when a whole team is gone, so nobody is left waiting alone.
  if (room.duel && leaving) {
    const humansLeft = [...room.players.values()].some(p => p.team === leaving.team);
    const botsOnTeam = room.bots.some(b => b.team === leaving.team);
    if (!humansLeft && !botsOnTeam) endMatch(room, leaving.team === 0 ? 1 : 0, 'forfeit');
    else if (!room.resetTimer && !teamHasLivingCombatants(room, leaving.team)) finishDuelRound(room, leaving.team === 0 ? 1 : 0);
  }
}
// A player whose line dropped in the middle of a match stays in it for a short while. Leaving on purpose is at once.
const cutOff = new Map(); // socket id -> timer
const CUTS = new Set(['transport close', 'transport error', 'ping timeout', 'forced close']);
function keepPlace(socket, reason) {
  const room = roomFor(socket), player = room && room.players.get(socket.id);
  if (!CUTS.has(reason) || !room || !room.started || !player || player.alive === false) return false;
  player.walking = false; player.moveSpeed = 0;
  const timer = setTimeout(() => { cutOff.delete(socket.id); removeRemoteRoomPlayer(socket); }, (Number(process.env.CUT_GRACE_MS) || 20000) + 500);
  if (timer.unref) timer.unref();
  cutOff.set(socket.id, timer); return true;
}
function removeFromParty(socket, notify = true) {
  const code = socket.data.partyCode;
  if (!code) return;
  const party = parties.get(code);
  socket.data.partyCode = null;
  socket.leave('party:' + code);
  if (!party) return;
  clearTimeout((party.members.get(socket.id) || {}).timer);
  party.members.delete(socket.id);
  if (party.members.size === 0) {
    parties.delete(code);
    return;
  }
  if (party.hostId === socket.id) party.hostId = party.members.keys().next().value;
  if (notify) emitParty(party);
}
function partySnapshot(party) {
  return {
    code: party.code,
    hostId: party.hostId,
    members: [...party.members.values()].map(m => ({ id: m.id, name: m.name, appearance: m.appearance || cleanAppearance(null), away: !!m.away }))
  };
}
// The connection dropped: the place is kept for a while instead of throwing the friend out.
function holdPlace(socket) {
  const code = socket.data.partyCode, party = code && parties.get(code), member = party && party.members.get(socket.id);
  if (!member || !member.key) return removeFromParty(socket);
  member.away = true;
  member.timer = setTimeout(() => removeFromParty({ id: member.id, data: { partyCode: code }, leave() {} }), PARTY_GRACE_MS);
  if (member.timer.unref) member.timer.unref();
  const here = [...party.members.values()].find(m => !m.away);
  if (party.hostId === socket.id && here) party.hostId = here.id; // someone present can start matches meanwhile
  emitParty(party);
}
function emitParty(party) { io.to('party:' + party.code).emit('partyUpdate', partySnapshot(party)); }
function getQueue(mode) {
  if (!queues.has(mode)) queues.set(mode, { entries: [], timer: null, startedAt: 0, deadline: 0 });
  return queues.get(mode);
}
function clearQueueTimer(queue) {
  if (queue.timer) clearTimeout(queue.timer);
  queue.timer = null;
}
function queuedMemberCount(queue) {
  return queue.entries.reduce((sum, ticket) => sum + ticket.members.length, 0);
}
function emitQueueStatus(mode, queue) {
  const config = modeConfig(mode);
  if (!queue || !config) return;
  const payload = {
    mode,
    modeName: config.name,
    waitMs: waitMs(),
    deadline: queue.deadline || (now() + waitMs()),
    queueSize: queuedMemberCount(queue),
    capacity: config.capacity
  };
  for (const ticket of queue.entries) {
    for (const member of ticket.members) {
      const socket = socketById(member.id);
      if (socket && socket.connected && socket.data.queueTicketId === ticket.id) {
        socket.emit('queueStatus', payload);
      }
    }
  }
}
function armQueueTimer(mode, queue) {
  clearQueueTimer(queue);
  queue.startedAt = now();
  queue.deadline = queue.startedAt + waitMs();
  queue.timer = setTimeout(() => flushQueue(mode, true), waitMs());
  emitQueueStatus(mode, queue);
}
function removeTicket(ticket, reason) {
  const queue = queues.get(ticket.mode);
  if (queue) {
    queue.entries = queue.entries.filter(t => t.id !== ticket.id);
    if (!queue.entries.length) {
      clearQueueTimer(queue);
      queue.startedAt = 0;
      queue.deadline = 0;
    }
  }
  for (const member of ticket.members) {
    const s = socketById(member.id);
    if (s && s.data.queueTicketId === ticket.id) {
      s.data.queueTicketId = null;
      s.data.queueMode = null;
      if (reason) s.emit('queueCancelled', { message: reason });
    }
  }
  if (queue && queue.entries.length) emitQueueStatus(ticket.mode, queue);
}
function cancelQueueForSocket(socket, reason = 'Queue cancelled.') {
  const ticketId = socket.data.queueTicketId;
  if (!ticketId) return;
  for (const queue of queues.values()) {
    const ticket = queue.entries.find(t => t.id === ticketId);
    if (ticket) { removeTicket(ticket, reason); return; }
  }
  socket.data.queueTicketId = null;
  socket.data.queueMode = null;
}

// Give each real player a team. Players in one party stay together for team modes.
function assignHumanTeams(tickets, config) {
  const assignments = [];
  const teamCount = Math.max(1, Math.ceil(config.capacity / config.teamSize));
  const counts = Array(teamCount).fill(0);
  let soloCursor = 0, group = 0;
  for (const ticket of tickets) {
    const members = ticket.members;
    // Friends who came together can share a car, even in modes where everyone fights alone.
    if (members.length > 1) { group++; for (const member of members) member.group = group; }
    if (config.teamSize === 1) {
      for (const member of members) {
        const team = assignments.length;
        assignments.push({ member, team, slot: assignments.length, teamSlot: 0 });
        counts[team] = 1;
      }
      continue;
    }
    if (members.length > config.teamSize) {
      // A party larger than one team must be split into as few balanced teams
      // as possible. Fill the current team before moving to the next one;
      // rotating after every member incorrectly put every friend on a separate team.
      let groupTeamCursor = soloCursor;
      for (const member of members) {
        let chosen = -1;
        for (let tries = 0; tries < teamCount; tries++) {
          const candidate = (groupTeamCursor + tries) % teamCount;
          if ((counts[candidate] || 0) < config.teamSize) { chosen = candidate; break; }
        }
        if (chosen < 0) chosen = 0;
        const localIndex = counts[chosen] || 0;
        counts[chosen] = localIndex + 1;
        assignments.push({ member, team: chosen, slot: assignments.length, teamSlot: localIndex });
        groupTeamCursor = counts[chosen] >= config.teamSize ? (chosen + 1) % teamCount : chosen;
      }
      soloCursor = groupTeamCursor;
      continue;
    }
    let team;
    if (members.length > 1) {
      team = counts.findIndex(count => count === 0);
      if (team < 0) {
        team = counts.findIndex(count => count + members.length <= config.teamSize);
      }
      if (team < 0 || (counts[team] || 0) + members.length > config.teamSize) team = counts.findIndex(count => count < config.teamSize);
    } else {
      for (let tries = 0; tries < teamCount; tries++) {
        const candidate = (soloCursor + tries) % teamCount;
        if ((counts[candidate] || 0) < config.teamSize) { team = candidate; soloCursor = (candidate + 1) % teamCount; break; }
      }
    }
    if (team == null || team < 0) team = 0;
    for (const member of members) {
      const localIndex = counts[team] || 0;
      counts[team] = localIndex + 1;
      assignments.push({ member, team, slot: assignments.length, teamSlot: localIndex });
    }
  }
  return { assignments, counts };
}
const BOT_NAME_A = ['Swift','Brave','Lucky','Neon','Shadow','Turbo','Frost','Cosmic','Wild','Silent','Rapid','Mighty','Storm','Clever','Golden','Arctic'];
const BOT_NAME_B = ['Falcon','Panda','Ninja','Comet','Viper','Otter','Rocket','Wolf','Tiger','Pirate','Lynx','Shark','Raven','Fox','Cobra','Ranger'];
function randomBotName(index) {
  const a = BOT_NAME_A[Math.floor(Math.random() * BOT_NAME_A.length)];
  const b = BOT_NAME_B[Math.floor(Math.random() * BOT_NAME_B.length)];
  return a + b + (10 + ((index * 17 + Math.floor(Math.random() * 90)) % 90));
}
function createBotRoster(config, humanAssignments) {
  const { counts } = humanAssignments;
  const totalTeams = config.teamSize === 1 ? config.capacity : Math.ceil(config.capacity / config.teamSize);
  const teamCounts = counts.slice();
  const bots = [];
  for (let i = 0; i < config.capacity - humanAssignments.assignments.length; i++) {
    let team = 0;
    if (config.teamSize === 1) {
      // Solo bots come in squads of three: they share a team, so they never hurt each other.
      team = humanAssignments.assignments.length + Math.floor(i / 3);
    } else {
      let best = Infinity;
      for (let t = 0; t < totalTeams; t++) {
        const count = teamCounts[t] || 0;
        if (count < config.teamSize && count < best) { best = count; team = t; }
      }
      teamCounts[team] = (teamCounts[team] || 0) + 1;
    }
    const indexInTeam = config.teamSize === 1 ? 0 : (teamCounts[team] || 1) - 1;
    let x = 0, z = 0;
    if (config.duel) {
      z = team === 0 ? 24 : -24;
      x = indexInTeam % 2 === 0 ? -7 : 7;
    } else {
      const a = (i + 1) * 2.399963229728653;
      const radius = 70 + (i % 5) * 62;
      x = Math.cos(a) * radius;
      z = Math.sin(a) * radius;
    }
    const weaponId = 1 + (i % 7), tierRoll = Math.random(), weaponTier = tierRoll < 0.68 ? 0 : tierRoll < 0.95 ? 1 : 2;
    bots.push({ id: 'BOT_' + (i + 1), name: randomBotName(i), team, slot: humanAssignments.assignments.length + i, x, y: 0, z, hp: 100, alive: true, appearance: cleanAppearance(null), weaponId, weaponTier, inventory: makeBotInventory(weaponId, weaponTier, i), lootDropped: false });
  }
  return bots;
}
function buildMatch(mode, tickets) {
  const config = modeConfig(mode);
  const roomCode = makeCode();
  const { assignments, counts } = assignHumanTeams(tickets, config);
  const bots = createBotRoster(config, { assignments, counts });
  const players = new Map();
  const matchPlayers = [];
  for (const assignment of assignments) {
    const socket = socketById(assignment.member.id);
    if (!socket || !socket.connected) continue;
    const seat = seatOffsetForSlot(assignment.slot);
    const seatX = seat.x;
    const seatZ = seat.z;
    const duelX = config.teamSize === 1 ? 0 : ((assignment.teamSlot || 0) % 2 === 0 ? -9 : 9);
    const p = {
      id: socket.id,
      name: assignment.member.name,
      team: assignment.team, group: assignment.member.group || 0,
      slot: assignment.slot, teamSlot: assignment.teamSlot || 0,
      appearance: cleanAppearance(assignment.member.appearance), weaponId: 0, weaponTier: 0,
      hp: 100, alive: true, lastBotDamage: 0, walking: false, moveSpeed: 0, phase: 'ground', aiming: false,
      x: config.duel ? duelX : (mode === 2 ? seatX : -400 + seatX),
      y: config.duel || mode === 2 ? 0 : 117,
      z: config.duel ? (assignment.team === 0 ? 24 : -24) : (mode === 2 ? seatZ : -10 + seatZ),
      yaw: config.duel ? (assignment.team === 0 ? 0 : Math.PI) : 0,
      pitch: 0, lastState: 0, stateAt: now(), hasSyncedState: false, lastShot: 0, lastHit: 0, recentShot: null,
      inventory: cleanInventorySnapshot(null), lootDropped: false
    };
    players.set(socket.id, p);
    matchPlayers.push({ id: p.id, name: p.name, team: p.team, group: p.group, slot: p.slot, teamSlot: assignment.teamSlot || 0, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, appearance: p.appearance, weaponId: p.weaponId, weaponTier: p.weaponTier });
    socket.data.roomCode = roomCode;
    socket.data.queueTicketId = null;
    socket.data.queueMode = null;
    socket.join(roomCode);
  }
  const room = {
    code: roomCode, mode, capacity: config.capacity, teamSize: config.teamSize,
    duel: config.duel, startedAt: now(), storm: rules().storm, hostId: matchPlayers[0] && matchPlayers[0].id,
    started: true, round: 1, scores: [0, 0], players, bots, resetTimer: null, seed: 1 + Math.floor(Math.random() * 1e9)
  };
  rooms.set(roomCode, room);
  const payload = {
    mode, matchId: roomCode, roomCode, capacity: config.capacity, hostId: room.hostId, seed: room.seed,
    teamSize: config.teamSize, players: matchPlayers, bots,
    humanCount: matchPlayers.length, botCount: bots.length,
    filledWithBots: bots.length > 0
  };
  // Every real player was added to the Socket.IO room above. A room-wide event
  // guarantees that all clients receive the same authoritative player roster.
  io.to(roomCode).emit('matchStarted', payload);
  // Send a second roster after clients have initialized their game scenes.
  setTimeout(() => {
    const liveRoom = rooms.get(roomCode);
    if (liveRoom && liveRoom.started) io.to(roomCode).emit('playerRoster', { matchId: roomCode, players: publicPlayers(liveRoom) });
  }, 350);
  console.log(`[matchmaking] ${config.name}: ${matchPlayers.length} human(s), ${bots.length} bot(s), room ${roomCode}`);
}
function flushQueue(mode, forceBots = false) {
  const queue = queues.get(mode);
  const config = modeConfig(mode);
  if (!queue || !config) return;
  clearQueueTimer(queue);
  queue.startedAt = 0;
  queue.deadline = 0;

  // Keep only live tickets. A party is always kept together as one ticket.
  let pending = queue.entries.map(ticket => ({
    ...ticket,
    members: ticket.members.filter(member => {
      const socket = socketById(member.id);
      return socket && socket.connected && socket.data.queueTicketId === ticket.id;
    })
  })).filter(ticket => ticket.members.length > 0);

  // Launch as many full lobbies as possible. At the 20-second deadline,
  // the final partial lobby is also launched and its remaining seats become bots.
  while (pending.length) {
    const picked = [];
    const leftovers = [];
    let count = 0;
    for (const ticket of pending) {
      if (count + ticket.members.length <= config.capacity) {
        picked.push(ticket);
        count += ticket.members.length;
      } else {
        leftovers.push(ticket);
      }
    }

    if (!count) {
      pending = leftovers;
      break;
    }

    // Before the deadline, do not start a partially filled lobby.
    if (!forceBots && count < config.capacity) {
      pending = [...picked, ...leftovers];
      break;
    }

    buildMatch(mode, picked);
    pending = leftovers;

    // With no forced bot fill, launch any additional full lobbies immediately,
    // then leave only the final partial group waiting on a fresh 20-second timer.
    if (!forceBots && queuedMemberCount({ entries: pending }) < config.capacity) break;
  }

  queue.entries = pending;
  if (queue.entries.length) {
    armQueueTimer(mode, queue);
  } else {
    clearQueueTimer(queue);
    queue.startedAt = 0;
    queue.deadline = 0;
  }
}

function enqueueMatch(socket, data) {
  const mode = Number(data && data.mode);
  const config = modeConfig(mode);
  if (!config) return socket.emit('roomError', { message: 'Choose a valid game mode.' });
  if (socket.data.queueTicketId) return socket.emit('roomError', { message: 'You are already waiting for a match.' });
  if (roomFor(socket)) removeRemoteRoomPlayer(socket);

  let members = [];
  const requestedPartyCode = socket.data.partyCode || (data && data.partyCode) || null;
  if (requestedPartyCode) {
    const party = parties.get(String(requestedPartyCode).toUpperCase());
    if (!party || party.hostId !== socket.id) return socket.emit('roomError', { message: 'Only the party leader can start matchmaking.' });
    members = [...party.members.values()].filter(member => !member.away).map(member => ({ id: member.id, name: member.name, appearance: member.appearance || cleanAppearance(null) }));
    if (members.length > config.capacity) return socket.emit('roomError', { message: `This mode has room for ${config.capacity} players, but your party has ${members.length}.` });
    for (const member of members) {
      const memberSocket = socketById(member.id);
      if (!memberSocket || !memberSocket.connected || memberSocket.data.queueTicketId) {
        return socket.emit('roomError', { message: 'A party member is not ready or is already queued.' });
      }
    }
  } else {
    members = [{ id: socket.id, name: safeName(data && data.name), appearance: dress(socket, data && data.appearance) }];
  }

  const queue = getQueue(mode);
  const ticket = {
    id: `${now()}_${Math.random().toString(36).slice(2, 9)}`,
    mode,
    partyCode: requestedPartyCode,
    members
  };
  queue.entries.push(ticket);
  for (const member of members) {
    const memberSocket = socketById(member.id);
    if (!memberSocket) continue;
    memberSocket.data.queueTicketId = ticket.id;
    memberSocket.data.queueMode = mode;
  }
  // The first player starts one shared 20-second timer for this mode.
  if (!queue.timer) armQueueTimer(mode, queue);
  const joinedPayload = {
    mode,
    modeName: config.name,
    waitMs: waitMs(),
    deadline: queue.deadline,
    queueSize: queuedMemberCount(queue),
    capacity: config.capacity,
    partyCode: requestedPartyCode || null
  };
  for (const member of members) {
    const memberSocket = socketById(member.id);
    if (memberSocket) memberSocket.emit('queueJoined', joinedPayload);
  }
  emitQueueStatus(mode, queue);
  // Start immediately only if every seat has a real player; otherwise wait for 20 seconds.
  if (queuedMemberCount(queue) >= config.capacity) flushQueue(mode, false);
}


function finishDuelRound(room, winnerTeam) {
  if (!room || !room.duel || room.resetTimer) return;
  winnerTeam = Number(winnerTeam);
  if (winnerTeam !== 0 && winnerTeam !== 1) return;
  room.scores[winnerTeam] = (room.scores[winnerTeam] || 0) + 1;
  io.to(room.code).emit('roundEnded', {
    winnerTeam,
    scores: room.scores,
    round: room.round
  });
  if (room.scores[winnerTeam] >= rules().winRounds) {
    endMatch(room, winnerTeam, 'score');
    return;
  }
  room.resetTimer = setTimeout(() => {
    room.resetTimer = null;
    room.round++;
    for (const player of room.players.values()) {
      player.hp = 100;
      player.alive = true;
      player.hasSyncedState = false;
      player.x = room.teamSize === 1 ? 0 : ((player.teamSlot || 0) % 2 === 0 ? -9 : 9);
      player.y = 0;
      player.z = player.team === 0 ? 24 : -24;
      player.yaw = player.team === 0 ? 0 : Math.PI;
      player.lastState = 0;
      player.stateAt = now();
      player.lastShot = 0;
      player.lastHit = 0;
      player.lastBotDamage = 0;
      player.lastMedkitAt = 0;
      player.recentShot = null;
      player.lootDropped = false;
      player.inventory = cleanInventorySnapshot(null);
    }
    for (const bot of room.bots) {
      bot.hp = 100;
      bot.alive = true;
      bot.lootDropped = false;
    }
    io.to(room.code).emit('roundStarted', { round: room.round, scores: room.scores, players: publicPlayers(room) });
  }, 2800);
}
function endMatch(room, winnerTeam, reason) {
  clearTimeout(room.resetTimer);
  room.resetTimer = null;
  room.started = false;
  io.to(room.code).emit('matchEnded', { winnerTeam, reason, scores: room.scores });
}
function teamHasLivingCombatants(room, team) {
  const livingPlayers = [...room.players.values()].some(player => player.team === team && player.hp > 0);
  const livingBots = room.bots.some(bot => bot.team === team && bot.alive !== false && bot.hp > 0);
  return livingPlayers || livingBots;
}

io.on('connection', socket => {
  if (socket.recovered) { clearTimeout(cutOff.get(socket.id)); cutOff.delete(socket.id); }
  else socket.data.roomCode = socket.data.partyCode = null;
  socket.data.queueTicketId = null;
  socket.data.queueMode = null;

  socket.on('createParty', data => {
    if (socket.data.queueTicketId) return socket.emit('partyError', { message: 'Cancel matchmaking before changing party.' });
    if (socket.data.partyCode) removeFromParty(socket);
    const code = makeCode();
    const key = partyKey(data && data.key);
    const party = { code, hostId: socket.id, leaderKey: key, members: new Map() };
    party.members.set(socket.id, { id: socket.id, key, name: safeName(data && data.name), appearance: dress(socket, data && data.appearance) });
    parties.set(code, party);
    socket.data.partyCode = code;
    socket.join('party:' + code);
    socket.emit('partyCreated', partySnapshot(party));
    emitParty(party);
  });

  socket.on('joinParty', data => {
    if (socket.data.queueTicketId) return socket.emit('partyError', { message: 'Cancel matchmaking before joining a party.' });
    const code = String(data && data.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const party = parties.get(code);
    if (!party) return socket.emit('partyError', { message: 'Group code not found. Check the code.' });
    if (socket.data.partyCode === code && party.members.has(socket.id)) {
      return socket.emit('partyJoined', partySnapshot(party));
    }
    if (party.members.size >= PARTY_LIMIT) return socket.emit('partyError', { message: 'This group is full (4 players maximum).' });
    if (socket.data.partyCode) removeFromParty(socket);
    party.members.set(socket.id, { id: socket.id, key: partyKey(data && data.key), name: safeName(data && data.name), appearance: dress(socket, data && data.appearance) });
    socket.data.partyCode = code;
    socket.join('party:' + code);
    socket.emit('partyJoined', partySnapshot(party));
    emitParty(party);
  });

  // Back after a dropped connection: the same browser takes its old place again.
  socket.on('resumeParty', (data, reply) => {
    const done = typeof reply === 'function' ? reply : () => {};
    const code = String(data && data.code || ''), key = partyKey(data && data.key), party = parties.get(code);
    const old = party && key && [...party.members.values()].find(m => m.key === key);
    if (!old || (socket.data.partyCode && socket.data.partyCode !== code)) return done({ ok: false });
    clearTimeout(old.timer);
    if (old.id !== socket.id) {
      const stale = io.sockets.sockets.get(old.id);
      if (stale) { stale.data.partyCode = null; stale.leave('party:' + code); }
    }
    const was = old.id;
    party.members = new Map([...party.members].map(([id, m]) => id === was ? [socket.id, { ...m, id: socket.id, away: false, timer: null, name: safeName(data.name), appearance: dress(socket, data.appearance) }] : [id, m]));
    if (party.leaderKey === key || party.hostId === was) party.hostId = socket.id;
    socket.data.partyCode = code;
    socket.join('party:' + code);
    done({ ok: true });
    socket.emit('partyJoined', partySnapshot(party));
    emitParty(party);
  });

  socket.on('updatePartyAppearance', data => {
    const code = socket.data.partyCode;
    const party = code && parties.get(code);
    const member = party && party.members.get(socket.id);
    if (!member) return;
    if (data && data.name) member.name = safeName(data.name);
    member.appearance = dress(socket, data && data.appearance);
    emitParty(party);
  });

  // Push equipped skin changes immediately to the active match instead of waiting
  // for the next movement snapshot. Also keep the party's pre-match profile current.
  socket.on('updateAppearance', data => {
    const name = safeName(data && data.name);
    const appearance = dress(socket, data && data.appearance);
    const party = socket.data.partyCode && parties.get(socket.data.partyCode);
    const member = party && party.members.get(socket.id);
    if (member) { member.name = name; member.appearance = appearance; emitParty(party); }
    const room = roomFor(socket);
    const player = room && room.players.get(socket.id);
    if (!room || !room.started || !player) return;
    player.name = name;
    player.appearance = appearance;
    io.to(room.code).emit('playerAppearance', { id: player.id, name: player.name, appearance: player.appearance });
  });

  socket.on('leaveParty', () => removeFromParty(socket));

  // Group chat and shared dancing: only ever sent to the sender's own group, and rate limited.
  const partyMember = () => {
    const party = socket.data.partyCode && parties.get(socket.data.partyCode);
    return party && party.members.get(socket.id);
  };
  const tooFast = (bucket, limit) => {
    const now = Date.now(), recent = (socket.data[bucket] || []).filter(at => now - at < 5000);
    socket.data[bucket] = recent;
    if (recent.length >= limit) return true;
    recent.push(now);
    return false;
  };
  socket.on('partyChat', data => {
    const member = partyMember();
    const text = String((data && data.text) || '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 120);
    if (!member || !text || tooFast('chatTimes', 6)) return;
    io.to('party:' + socket.data.partyCode).emit('partyChat', { id: socket.id, name: member.name, text });
  });
  socket.on('partyEmote', data => {
    const dance = String((data && data.dance) || '');
    if (!partyMember() || !/^[a-z0-9_]{1,24}$/i.test(dance) || tooFast('emoteTimes', 8)) return;
    socket.to('party:' + socket.data.partyCode).emit('partyEmote', { id: socket.id, dance });
  });
  socket.on('netPing', reply => { if (typeof reply === 'function') reply(); });
  socket.on('quickMatch', data => enqueueMatch(socket, data || {}));
  socket.on('cancelQueue', () => cancelQueueForSocket(socket, 'Matchmaking cancelled.'));

  // Backwards-compatible private room events for older game builds.
  socket.on('createRoom', data => {
    const mode = Number(data && data.mode);
    const config = modeConfig(mode);
    if (!config || !config.duel) return socket.emit('roomError', { message: 'Use Quick Match or a Friends Group for this mode.' });
    if (roomFor(socket)) removeRemoteRoomPlayer(socket);
    const code = makeCode();
    const room = { code, mode, capacity: config.capacity, teamSize: config.teamSize, duel: true, hostId: socket.id, started: false, round: 1, scores: [0, 0], players: new Map(), bots: [], resetTimer: null };
    room.players.set(socket.id, { id: socket.id, name: safeName(data.name), team: 0, slot: 0, teamSlot: 0, appearance: dress(socket, data.appearance), weaponId: 0, weaponTier: 0, hp: 100, alive: true, lastBotDamage: 0, x: 0, y: 0, z: 24, yaw: 0, pitch: 0, lastState: 0, stateAt: now(), hasSyncedState: false, lastShot: 0, lastHit: 0, recentShot: null, inventory: cleanInventorySnapshot(null), lootDropped: false });
    rooms.set(code, room); socket.join(code); socket.data.roomCode = code;
    socket.emit('roomCreated', { code, mode, capacity: room.capacity, hostId: socket.id, started: false, players: [...room.players.values()] });
  });
  socket.on('joinRoom', data => {
    const code = String(data && data.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const room = rooms.get(code);
    if (!room || room.started) return socket.emit('roomError', { message: 'Room not found or already started.' });
    if (room.players.size >= room.capacity) return socket.emit('roomError', { message: 'That room is full.' });
    if (roomFor(socket)) removeRemoteRoomPlayer(socket);
    const slot = room.players.size;
    room.players.set(socket.id, { id: socket.id, name: safeName(data.name), team: 0, slot, teamSlot: slot % 2, appearance: dress(socket, data.appearance), weaponId: 0, weaponTier: 0, hp: 100, alive: true, lastBotDamage: 0, x: 0, y: 0, z: 24, yaw: 0, pitch: 0, lastState: 0, stateAt: now(), hasSyncedState: false, lastShot: 0, lastHit: 0, recentShot: null, inventory: cleanInventorySnapshot(null), lootDropped: false });
    socket.join(code); socket.data.roomCode = code;
    socket.emit('roomJoined', { code, mode: room.mode, capacity: room.capacity, hostId: room.hostId, started: false, players: [...room.players.values()] });
    io.to(code).emit('roomUpdate', { code, mode: room.mode, capacity: room.capacity, hostId: room.hostId, started: false, players: [...room.players.values()] });
  });
  socket.on('startMatch', () => {
    const room = roomFor(socket);
    if (!room || room.hostId !== socket.id) return;
    if (room.players.size !== room.capacity) return socket.emit('roomError', { message: 'Waiting for all players.' });
    room.started = true;
    const assignments = [...room.players.values()].map((p, i) => ({ ...p, slot: i, team: room.mode === 5 ? i : Math.floor(i / room.teamSize) }));
    assignments.forEach(p => Object.assign(room.players.get(p.id), p));
    io.to(room.code).emit('matchStarted', { mode: room.mode, hostId: room.hostId, players: assignments, bots: [], capacity: room.capacity, teamSize: room.teamSize });
  });

  socket.on('requestRoster', () => {
    const room = roomFor(socket);
    if (!room || !room.started) return;
    socket.emit('playerRoster', { matchId: room.code, players: publicPlayers(room) });
    carRooms.sync(room, socket);
  });
  carRooms.attach(socket);

  socket.on('playerState', data => {
    const room = roomFor(socket), player = room && room.players.get(socket.id);
    if (!room || !room.started || !player || !data || player.frozen) return;
    const t = now();
    if (t - player.lastState < 25) return;
    const n = v => Number.isFinite(Number(v)) ? Number(v) : 0;
    const nx = n(data.x), ny = n(data.y), nz = n(data.z), yaw = n(data.yaw), pitch = n(data.pitch);
    if (![nx, ny, nz, yaw, pitch].every(Number.isFinite)) return;
    const bound = room.duel ? 36 : 2250;
    const maxY = room.duel ? 25 : 420;
    if (nx < -bound || nx > bound || nz < -bound || nz > bound || ny < -40 || ny > maxY) return;
    if (room.hostId !== player.id && player.hp > 0 && room.bots.some(b => b.alive !== false) && t - (room.lastBotState || room.startedAt || t) > 4000) passHost(room, room.hostId, player);
    // Playing as a bot: this is where the bot is. The player's own place does not change.
    const bot = drivenBot(room, player);
    if (bot || data.drive) {
      if (!bot || data.drive !== bot.id) return;
      player.lastState = t; player.stateAt = t; bot.liveX = nx; bot.liveY = ny; bot.liveZ = nz;
      const weapon = Number(data.weaponId), speed = Number(data.moveSpeed);
      io.to(room.code).emit('ctl:botState', { id: bot.id, by: player.id, x: nx, y: ny, z: nz, yaw, pitch: Math.max(-1.5, Math.min(1.5, pitch)), speed: Number.isFinite(speed) ? Math.max(0, Math.min(1.5, speed)) : 0,
        phase: ['ground', 'swim', 'fall', 'glide', 'jump'].includes(data.phase) ? data.phase : 'ground', aiming: !!data.aiming, weaponId: Number.isInteger(weapon) && weapon >= -1 && weapon <= 8 ? weapon : 0, dance: /^[a-z]{1,16}$/.test(data.dance || '') ? data.dance : '' });
      socket.to(room.code).emit('playerState', { ...publicPlayers(room).find(p => p.id === player.id), dead: player.hp <= 0, hp: Math.max(0, Math.round(player.hp)) });
      return;
    }
    // The first position from a client is a synchronization point. Its local
    // spawn animation can already have advanced, so don't reject that first sync.
    // The control room can also move a player far on purpose (teleport, launch).
    if (player.hasSyncedState && t > (player.syncUntil || 0)) {
      const elapsed = Math.max(0.05, Math.min(10, (t - (player.stateAt || t)) / 1000));
      const maxMove = (room.duel ? 42 : 105) * elapsed + (room.duel ? 5 : 12);
      if (Math.hypot(nx - player.x, ny - player.y, nz - player.z) > maxMove) return;
    }
    player.hasSyncedState = true;
    player.lastState = t; player.stateAt = t;
    player.x = nx; player.y = ny; player.z = nz;
    player.yaw = Math.max(-Math.PI * 4, Math.min(Math.PI * 4, yaw));
    player.pitch = Math.max(-1.5, Math.min(1.5, pitch));
    if (data.name) player.name = safeName(data.name);
    if (data.appearance) player.appearance = dress(socket, data.appearance);
    const weaponId = Number(data.weaponId);
    if (Number.isInteger(weaponId) && weaponId >= -1 && weaponId <= 8) player.weaponId = weaponId;
    const weaponTier = Number(data.weaponTier);
    if (Number.isInteger(weaponTier) && weaponTier >= 0 && weaponTier <= 2) player.weaponTier = weaponTier;
    player.walking = !!data.walking;
    const moveSpeed = Number(data.moveSpeed);
    player.moveSpeed = Number.isFinite(moveSpeed) ? Math.max(0, Math.min(1.5, moveSpeed)) : (player.walking ? 1 : 0);
    const phases = new Set(['ground','swim','fall','glide','jump','sit']);
    player.phase = phases.has(data.phase) ? data.phase : 'ground';
    player.aiming = !!data.aiming;
    player.dance = /^[a-z]{1,16}$/.test(data.dance || '') ? data.dance : '';
    if (data.inventory && typeof data.inventory === 'object') player.inventory = cleanInventorySnapshot(data.inventory);
    // Volatile: the next one replaces it, so none are saved up for a player whose line dropped.
    io.to(room.code).volatile.emit('playerState', {
      id: player.id, name: player.name, team: player.team, slot: player.slot, teamSlot: player.teamSlot || 0,
      x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch,
      walking: player.walking, moveSpeed: player.moveSpeed, phase: player.phase, aiming: player.aiming, dance: player.dance,
      appearance: player.appearance, weaponId: player.weaponId, weaponTier: player.weaponTier, dead: player.hp <= 0,
      size: player.size || 1, hidden: !!player.hidden, hp: Math.max(0, Math.round(player.hp))
    });
  });

  // A spot one player points out to the rest of their team.
  socket.on('teamPing', data => {
    const room = roomFor(socket), player = room && room.players.get(socket.id);
    if (!room || !room.started || !player || player.hp <= 0 || !data) return;
    const at = [Number(data.x), Number(data.y), Number(data.z)];
    if (!at.every(v => Number.isFinite(v) && Math.abs(v) <= 2300) || now() - (player.pingAt || 0) < 900) return;
    player.pingAt = now();
    for (const mate of room.players.values()) if (mate.team === player.team) io.to(mate.id).emit('teamPing', { from: player.name, x: at[0], y: at[1], z: at[2] });
  });

  socket.on('playerShot', data => {
    const room = roomFor(socket), player = room && room.players.get(socket.id);
    if (!room || !room.started || !player || !data) return;
    const t = now();
    const requestedWeapon = Number(data.weaponId);
    const shotInterval = SHOT_INTERVALS[requestedWeapon] || 100;
    if (t - player.lastShot < shotInterval || player.hp <= 0 || carRooms.driving(room, player.id)) return;
    const n = v => Number.isFinite(Number(v)) ? Number(v) : 0;
    const suppliedDx = n(data.dx), suppliedDy = n(data.dy), suppliedDz = n(data.dz);
    const suppliedLen = Math.hypot(suppliedDx, suppliedDy, suppliedDz);
    if (suppliedLen < 0.8 || suppliedLen > 1.2) return;
    const hasAimAngles = Number.isFinite(Number(data.aimYaw)) && Number.isFinite(Number(data.aimPitch));
    const aimYaw = hasAimAngles ? Math.max(-Math.PI * 4, Math.min(Math.PI * 4, Number(data.aimYaw))) : player.yaw;
    const aimPitch = hasAimAngles ? Math.max(-1.48, Math.min(1.38, Number(data.aimPitch))) : player.pitch;
    const aimCos = Math.cos(aimPitch);
    const direction = hasAimAngles || Number.isFinite(aimYaw)
      ? { x: -Math.sin(aimYaw || 0) * aimCos, y: Math.sin(aimPitch || 0), z: -Math.cos(aimYaw || 0) * aimCos }
      : { x: suppliedDx / suppliedLen, y: suppliedDy / suppliedLen, z: suppliedDz / suppliedLen };
    const dirLen = Math.hypot(direction.x, direction.y, direction.z) || 1;
    direction.x /= dirLen; direction.y /= dirLen; direction.z /= dirLen;
    const weaponId = Number(data.weaponId);
    if (!Number.isInteger(weaponId) || weaponId < 1 || weaponId > 7) return;
    const weaponTier = Number(data.weaponTier);
    if (Number.isInteger(weaponTier) && weaponTier >= 0 && weaponTier <= 2) player.weaponTier = weaponTier;
    if (!drivenBot(room, player)) player.weaponId = weaponId;
    const range = WEAPON_RANGES[weaponId] || 80;
    const rightX = Math.cos(aimYaw || 0), rightZ = -Math.sin(aimYaw || 0);
    const bot = drivenBot(room, player), from = bot ? standsAt(bot) : player;
    const defaultOrigin = { x: from.x + rightX * .4 + direction.x * .48, y: from.y + 1.34 + direction.y * .48, z: from.z + rightZ * .4 + direction.z * .48 };
    const supplied = { x: n(data.x), y: n(data.y), z: n(data.z) };
    const originGap = Math.hypot(supplied.x - from.x, supplied.y - (from.y + 1.34), supplied.z - from.z);
    const origin = originGap <= 3.0 ? supplied : defaultOrigin;
    player.lastShot = t;
    player.recentShot = { at: t, x: origin.x, y: origin.y, z: origin.z, dx: direction.x, dy: direction.y, dz: direction.z, range, weaponId, botHitCounts: new Map() };
    const shotColors = {1:0xffd36b,2:0xffa34a,3:0x7be7ff,4:0xff6b6b,5:0xffe08a,6:0x9af0c8,7:0xff9a55};
    // Impact points so everyone sees the bullets land where the shooter aimed.
    const ends = (Array.isArray(data.ends) ? data.ends : []).slice(0, 12)
      .map(v => Array.isArray(v) ? v.slice(0, 3).map(Number) : [])
      .filter(v => v.length === 3 && v.every(Number.isFinite) && Math.hypot(v[0] - origin.x, v[1] - origin.y, v[2] - origin.z) <= range + 8);
    socket.to(room.code).emit('playerShot', { ends, id: bot ? bot.id : player.id, team: bot ? bot.team : player.team, x: origin.x, y: origin.y, z: origin.z, dx: direction.x, dy: direction.y, dz: direction.z, range, weaponId, weaponTier: player.weaponTier, color: shotColors[weaponId] || 0xffd36b });
  });

  socket.on('playerHit', data => {
    const room = roomFor(socket), attacker = room && room.players.get(socket.id);
    const target = room && room.players.get(String(data && data.targetId || ''));
    if (!room || !room.started || !attacker || !target || attacker.id === target.id || attacker.team === target.team) return;
    const t = now();
    if (attacker.hp <= 0 || target.hp <= 0) return;
    const shot = attacker.recentShot;
    if (!shot || t - shot.at > 1100) return;
    // A single global hit cooldown caused valid shots to be discarded when
    // automatic weapons fired faster than 120 ms. Track hits per shot/target.
    if (!shot.hitTargets) shot.hitTargets = new Set();
    if (shot.hitTargets.has(target.id)) return;
    const vx = target.x - shot.x, vy = target.y + 1.05 - shot.y, vz = target.z - shot.z;
    const distance = Math.hypot(vx, vy, vz);
    if (distance > (shot.range || 80) + 1.5 || distance < 0.1) return;
    const dot = (vx * shot.dx + vy * shot.dy + vz * shot.dz) / distance;
    if (dot < 0.58) return;
    shot.hitTargets.add(target.id);
    attacker.lastHit = t;
    const raw = Number(data.damage);
    const damage = (Number.isFinite(raw) ? Math.max(1, Math.min(100, raw)) : 1) * rules().playerDamage * (attacker.power || 1);
    if ((target.god || drivenBot(room, target) || isAway(target)) && !breaksGod(attacker.id) || damage <= 0) return;
    target.hp = Math.max(0, target.hp - damage);
    io.to(target.id).emit('playerDamaged', { id: target.id, hp: target.hp, damage, from: attacker.name });
    if (target.hp <= 0) {
      target.alive = false;
      dropPlayerLoot(room, target);
      io.to(room.code).emit('playerEliminated', { id: target.id, by: attacker.id, team: target.team });
      if (room.duel && !teamHasLivingCombatants(room, target.team)) {
        finishDuelRound(room, attacker.team);
      }
    }
  });

  // Medkits heal on the server so a client's local HP display cannot jump back
  // to an older server value on the next hit. The client waits for its 3.5s use animation.
  socket.on('useMedkit', () => {
    const room = roomFor(socket);
    const player = room && room.players.get(socket.id);
    if (!room || !room.started || !player || player.alive === false || player.hp <= 0) return;
    const t = now();
    if (t - (player.lastMedkitAt || 0) < 3000) {
      socket.emit('playerHealed', { id: player.id, hp: player.hp, amount: 0, accepted: false });
      return;
    }
    player.lastMedkitAt = t;
    const bot = drivenBot(room, player);
    if (bot) { bot.hp = 100; io.to(room.code).emit('botHealthUpdate', { id: bot.id, hp: 100, maxHp: 100, damage: 0, by: player.id, team: bot.team }); return; }
    const before = player.hp;
    player.hp = Math.min(100, Math.max(0, player.hp) + 100);
    socket.emit('playerHealed', { id: player.id, hp: player.hp, amount: player.hp - before, accepted: true });
  });

  // Client-side NPC hits are rate-limited and resolved by the server so every client sees the same health.
  socket.on('botDamage', data => {
    const room = roomFor(socket);
    const player = room && room.players.get(socket.id);
    if (!room || !room.started || !player || player.hp <= 0) return;
    const t = now();
    if (t - (player.lastBotDamage || 0) < 300) return;
    player.lastBotDamage = t;
    const raw = Number(data && data.damage);
    const damage = Number.isFinite(raw) ? Math.max(1, Math.min(7, Math.round(raw))) * rules().botDamage : rules().botDamage;
    const bot = drivenBot(room, player);
    if (bot) return hurtDriven(room, bot, damage, 'BOT');
    if (player.god || isAway(player) || damage <= 0) return;
    player.hp = Math.max(0, player.hp - damage);
    socket.emit('playerDamaged', { id: player.id, hp: player.hp, damage, from: 'BOT / ENVIRONMENT' });
    if (player.hp <= 0) {
      player.alive = false;
      dropPlayerLoot(room, player);
      io.to(room.code).emit('playerEliminated', { id: player.id, by: 'BOT', team: player.team });
      if (room.duel && !teamHasLivingCombatants(room, player.team)) {
        finishDuelRound(room, player.team === 0 ? 1 : 0);
      }
    }
  });

  // Authoritative NPC health: clients report confirmed local ray hits, while the
  // server owns bot HP and broadcasts damage/death to every player in the match.
  // Server-authoritative bot damage. A confirmed client ray hit is enough; packet
  // timing of playerShot is deliberately not part of the acceptance path.
  socket.on('botHit', data => {
    const room = roomFor(socket);
    const player = room && room.players.get(socket.id);
    const botId = String(data && data.id || '').slice(0, 80);
    const bot = room && room.bots.find(candidate => candidate.id === botId);
    if (!room || !room.started || !player || player.alive === false || player.hp <= 0 ||
        !bot || bot.alive === false || player.drive === bot.id || bot.god && !breaksGod(player.id)) return;

    const t = now();
    const melee = !!(data && data.melee);
    const weaponId = Number(data && data.weaponId);
    if (carRooms.driving(room, player.id)) return;
    const validWeapon = Number.isInteger(weaponId) && weaponId >= 1 && weaponId <= 7;
    if (!melee && !validWeapon) return;

    if (!player.botHitAtByTarget) player.botHitAtByTarget = new Map();
    const cooldown = melee ? 360 : 15;
    const lastHit = player.botHitAtByTarget.get(botId) || 0;
    if (t - lastHit < cooldown) return;
    player.botHitAtByTarget.set(botId, t);
    if (player.botHitAtByTarget.size > 64) {
      for (const [id, at] of player.botHitAtByTarget) if (t - at > 5000) player.botHitAtByTarget.delete(id);
    }

    const caps = { 1: 34, 2: 24, 3: 20, 4: 90, 5: 22, 6: 62, 7: 14 };
    const raw = Number(data && data.damage);
    const cap = melee ? 35 : caps[weaponId];
    const damage = (Number.isFinite(raw) ? Math.max(1, Math.min(cap, raw)) : (melee ? 25 : 1)) * (player.power || 1); // power: /strength
    // Bot movement is simulated on clients, so use the confirmed hit location for its loot drop.
    const mapBound = room.duel ? 36 : 2250;
    const hitX = Number(data && data.x), hitY = Number(data && data.y), hitZ = Number(data && data.z);
    if (Number.isFinite(hitX) && Number.isFinite(hitZ) && Math.abs(hitX) <= mapBound && Math.abs(hitZ) <= mapBound) {
      bot.x = hitX;
      bot.z = hitZ;
      if (Number.isFinite(hitY)) bot.y = Math.max(-10, Math.min(room.duel ? 25 : 420, hitY));
    }
    bot.maxHp = 100;
    bot.hp = Math.max(0, Math.min(100, Number.isFinite(Number(bot.hp)) ? Number(bot.hp) : 100) - damage);
    io.to(room.code).emit('botHealthUpdate', {
      id: bot.id, hp: bot.hp, maxHp: 100, damage, by: player.id, team: bot.team
    });

    if (bot.hp <= 0) {
      bot.alive = false;
      dropBotLoot(room, bot);
      io.to(room.code).emit('botEliminated', { id: bot.id, team: bot.team, by: player.id });
      if (room.duel && !teamHasLivingCombatants(room, bot.team)) finishDuelRound(room, player.team);
    }
  });

  // The waves: the server knows when they come and how much they hurt; players report what they touch.
  const waveOver = (room, x, z) => {
    if (room.duel || room.mode === 2) return null;
    const state = waveAt((now() - room.startedAt) / 1000 * (room.storm == null ? 1 : Math.max(.0001, room.storm)));
    if (!state.on) return null;
    // A little slack for network delay: water within a few metres counts.
    const r = Math.hypot(x, z) || 1, k = (r + 12) / r;
    const top = Math.max(surface(state, x, z), surface(state, x * k, z * k));
    return top > -90 ? { top, damage: state.damage } : null;
  };
  socket.on('waveHit', () => {
    const room = roomFor(socket), player = room && room.players.get(socket.id);
    if (!room || !room.started || !player || player.hp <= 0) return;
    const bot = drivenBot(room, player), at = bot ? standsAt(bot) : player;
    const t = now(), wave = waveOver(room, at.x, at.z);
    if (!wave || at.y > wave.top + 1.5 || t - (player.lastWave || 0) < 900) return;
    player.lastWave = t;
    if (bot) return hurtDriven(room, bot, wave.damage, 'WAVE');
    if (player.god || isAway(player)) return;
    player.hp = Math.max(0, player.hp - wave.damage);
    socket.emit('playerDamaged', { id: player.id, hp: player.hp, damage: wave.damage, from: 'WAVE' });
    if (player.hp <= 0) {
      player.alive = false;
      dropPlayerLoot(room, player);
      io.to(room.code).emit('playerEliminated', { id: player.id, by: 'WAVE', team: player.team });
    }
  });
  socket.on('botWave', data => {
    const room = roomFor(socket);
    const player = room && room.players.get(socket.id);
    const bot = room && room.bots.find(candidate => candidate.id === String(data && data.id || ''));
    if (!room || !room.started || room.duel || !player || player.alive === false || player.hp <= 0 ||
        !bot || bot.alive === false || bot.god || driverOf(room, bot)) return;
    const t = now(), live = Number.isFinite(bot.liveX);
    const wave = waveOver(room, live ? bot.liveX : bot.x, live ? bot.liveZ : bot.z);
    // Bots standing on a hill above the water are safe, whatever a page reports.
    if (!wave || wave.top <= hill(live ? bot.liveX : bot.x, live ? bot.liveZ : bot.z) - .04 || t - (bot.lastWave || 0) < 900) return;
    bot.lastWave = t;
    bot.hp = Math.max(0, bot.hp - wave.damage);
    io.to(room.code).emit('botHealthUpdate', { id: bot.id, hp: bot.hp, maxHp: 100, damage: wave.damage, by: 'WAVE', team: bot.team });
    if (bot.hp <= 0) {
      bot.alive = false;
      if (live) { bot.x = bot.liveX; bot.z = bot.liveZ; }
      dropBotLoot(room, bot);
      io.to(room.code).emit('botEliminated', { id: bot.id, team: bot.team, by: 'WAVE' });
    }
  });

  // Bots shooting each other: a player reports the hit, the server owns the health.
  // The per-shooter cooldown keeps the fire rate the same however many report it.
  socket.on('botFight', data => {
    const room = roomFor(socket);
    const player = room && room.players.get(socket.id);
    const find = id => room && room.bots.find(candidate => candidate.id === String(id || ''));
    const shooter = find(data && data.id), bot = find(data && data.target);
    if (!room || !room.started || room.duel || !player || player.alive === false || player.hp <= 0 ||
        !shooter || !bot || shooter === bot || shooter.team === bot.team ||
        shooter.alive === false || bot.alive === false || bot.god || shooter.frozen || driverOf(room, shooter)) return;
    const t = now();
    if (t - (shooter.lastShotAt || 0) < 1400) return;
    const at = b => Number.isFinite(b.liveX) ? [b.liveX, b.liveZ] : [b.x, b.z];
    const [ax, az] = at(shooter), [bx, bz] = at(bot);
    if (Math.hypot(ax - bx, az - bz) > 75) return;
    shooter.lastShotAt = t;
    bot.hp = Math.max(0, bot.hp - 12);
    io.to(room.code).emit('botHealthUpdate', { id: bot.id, hp: bot.hp, maxHp: 100, damage: 12, by: shooter.id, from: shooter.id, team: bot.team });
    if (bot.hp <= 0) {
      bot.alive = false;
      bot.x = bx; bot.z = bz;
      dropBotLoot(room, bot);
      io.to(room.code).emit('botEliminated', { id: bot.id, team: bot.team, by: shooter.id });
    }
  });

  // Bot positions come from the room host so every player sees the same movement.
  socket.on('botState', data => {
    const room = roomFor(socket);
    if (!room || !room.started || room.hostId !== socket.id || !data || !Array.isArray(data.bots)) return;
    const t = now();
    if (t - (room.lastBotState || 0) < 60) return;
    room.lastBotState = t;
    const n = v => Number.isFinite(Number(v)) ? Number(v) : 0;
    const list = data.bots.slice(0, 48).map(b => ({ id: String(b && b.id || '').slice(0, 80), x: n(b && b.x), z: n(b && b.z), yaw: n(b && b.yaw), y: Math.max(-40, Math.min(700, n(b && b.y))), s: [1, 2, 3].includes(n(b && b.s)) ? n(b.s) : 0, g: b && b.g ? 1 : 0 }));
    for (const item of list) { const bot = room.bots.find(b => b.id === item.id); if (bot && !driverOf(room, bot)) { bot.liveX = item.x; bot.liveY = item.y; bot.liveZ = item.z; } }
    socket.to(room.code).volatile.emit('botStates', { bots: list });
  });

  socket.on('leaveRoom', () => removeRemoteRoomPlayer(socket));
  socket.on('disconnect', reason => {
    cancelQueueForSocket(socket, 'A party member disconnected. Matchmaking cancelled.');
    holdPlace(socket);
    if (!keepPlace(socket, reason)) removeRemoteRoomPlayer(socket);
  });
});

// Admin eliminations follow the same path as a normal elimination.
function eliminate(room, player) {
  player.hp = 0;
  player.alive = false;
  io.to(player.id).emit('playerDamaged', { id: player.id, hp: 0, damage: 100, from: 'ADMIN' });
  dropPlayerLoot(room, player);
  io.to(room.code).emit('playerEliminated', { id: player.id, by: 'ADMIN', team: player.team });
  if (room.duel && !teamHasLivingCombatants(room, player.team)) finishDuelRound(room, player.team === 0 ? 1 : 0);
}
function eliminateBot(room, bot) {
  bot.hp = 0;
  bot.alive = false;
  if (Number.isFinite(bot.liveX)) { bot.x = bot.liveX; bot.z = bot.liveZ; }
  dropBotLoot(room, bot);
  io.to(room.code).emit('botEliminated', { id: bot.id, team: bot.team, by: 'ADMIN' });
  if (room.duel && !teamHasLivingCombatants(room, bot.team)) finishDuelRound(room, bot.team === 0 ? 1 : 0);
}
control = createControl({
  io, rooms, queues, parties, MODE_CONFIG, safeName, flushQueue, eliminate, eliminateBot, leaveCar: (room, id) => carRooms.leave(room, id),
  leaveRoom: removeRemoteRoomPlayer, leaveParty: removeFromParty,
  cancelQueue: socket => cancelQueueForSocket(socket),
  listAccounts: find => listAccounts(accounts, find),
  loadState: () => accounts.loadState(), saveState: value => accounts.saveState(value)
});
accounts.mayOwn = (key, skin) => control.mayOwn(key, skin);
accounts.reserved = key => control.reserved(key);
accounts.onRename = async (from, to, name) => { control.renamed(from, to, name); await friends.renamed(from, to); };

// A page that was opened before an update does not know new skins or rules. The server says which
// build it runs, so an open page can tell that it is old and offer a refresh.
const BUILD = (() => {
  const fs = require('fs'), hash = require('crypto').createHash('sha256');
  for (const f of fs.readdirSync(__dirname).filter(n => /\.(js|css)$/.test(n) || n === 'index.html').sort()) hash.update(f).update(fs.readFileSync(path.join(__dirname, f)));
  return hash.digest('hex').slice(0, 12);
})();
io.on('connection', socket => socket.emit('build', BUILD));

const port = Number(process.env.PORT || 3000);
if (require.main === module) {
  server.listen(port, '0.0.0.0', () => console.log('CLASH ISLAND matchmaking server listening on ' + port));
}

module.exports = { app, server, io, rooms, MODE_CONFIG, assignHumanTeams, createBotRoster };
