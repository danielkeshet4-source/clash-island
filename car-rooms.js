// Cars and fallen trees in online rooms. The server decides who sits where, how much health
// a car has left and who gets hurt; the driver's page reports where the car is.
const { CARS, KINDS, BURN, TANK, fresh, bump } = require('./cars');
const now = () => Date.now(), num = v => Number.isFinite(Number(v)) ? Number(v) : 0;
const TREE_LIMIT = 124000, BOUND = 2250, { stations } = require('./bigland');

module.exports = ({ io, roomFor, hurtPlayer, hurtBot }) => {
  // Cars are created the first time a room needs them.
  function carsOf(room) {
    if (!room.cars) { room.cars = CARS.map(q => Object.assign(fresh(q), { seats: [null, null, null, null], at: 0, last: null, moved: false })); room.trees = new Set(); }
    return room.cars;
  }
  const tell = (room, car) => io.to(room.code).emit('carSeats', { id: car.id, seats: car.seats });
  const bot = (room, id) => room.bots.find(b => b.id === id);
  const teamOf = (room, id) => { const p = room.players.get(id) || bot(room, id); return p ? p.team : null; };
  // Who may share a car: teammates, and friends who came to the match in one party.
  const pals = (room, a, b) => { const p = room.players.get(a), q = room.players.get(b); return teamOf(room, a) === teamOf(room, b) || !!(p && q && p.group && p.group === q.group); };
  const seatOf = (room, id) => carsOf(room).find(c => c.seats.includes(id));

  function leave(room, id) {
    if (!room.cars) return;
    for (const car of room.cars) {
      const i = car.seats.indexOf(id); if (i < 0) continue;
      car.seats[i] = null; if (i === 0) { car.last = room.players.has(id) ? id : room.hostId; car.lastAt = now(); }
      // With the driver gone, the first passenger takes the wheel.
      if (i === 0 && !car.dead) { const next = car.seats.findIndex(s => s && room.players.has(s)); if (next > 0) { car.seats[0] = car.seats[next]; car.seats[next] = null; } }
      tell(room, car);
    }
  }
  function damage(room, car, amount) {
    if (car.dead || car.burn) return;
    car.hp = Math.max(0, car.hp - amount); io.to(room.code).emit('carHp', { id: car.id, hp: car.hp });
    if (car.hp > 0) return;
    // It burns first, so everyone inside has time to get out.
    car.burn = now() + BURN * 1000;
    setTimeout(() => {
      if (!room.started || car.dead || room.cars && !room.cars.includes(car)) return;
      car.dead = true; const inside = car.seats.filter(Boolean); car.seats = [null, null, null, null];
      io.to(room.code).emit('carBoom', { id: car.id });
      const near = o => Math.hypot(num(o.liveX === undefined ? o.x : o.liveX) - car.x, num(o.liveZ === undefined ? o.z : o.liveZ) - car.z) < 6;
      for (const p of [...room.players.values()]) { if (inside.includes(p.id)) hurtPlayer(room, p, 35, 'CAR'); else if (near(p) && Math.abs(p.y - car.y) < 4) hurtPlayer(room, p, 15, 'CAR'); }
      for (const b of room.bots.slice()) { if (inside.includes(b.id)) hurtBot(room, b, 35, 'CAR'); else if (near(b)) hurtBot(room, b, 15, 'CAR'); }
    }, BURN * 1000).unref();
  }
  const ready = socket => { const room = roomFor(socket), player = room && room.players.get(socket.id); return room && room.started && !room.duel && player && player.alive !== false && player.hp > 0 ? { room, player } : null; };

  function sync(room, socket) {
    if (room.duel || !room.cars) return;
    socket.emit('carSync', { cars: room.cars.filter(c => c.moved || c.dead || c.hp < KINDS[c.kind].hp || c.seats.some(Boolean)).map(c => ({ id: c.id, x: c.x, y: c.y, z: c.z, a: c.a, hp: c.hp, f: c.fuel, dead: c.dead, burn: c.burn && !c.dead ? Math.max(.1, (c.burn - now()) / 1000) : 0, seats: c.seats })) });
    if (room.trees.size) socket.emit('treesDown', { list: [...room.trees], quiet: true });
  }

  function attach(socket) {
    socket.on('carEnter', data => {
      const g = ready(socket), car = g && data && carsOf(g.room)[Number(data.id)]; if (!car || car.dead || car.burn) return;
      const { room, player } = g; let id = socket.id, at = player;
      // Only the page that runs the bots may seat them.
      if (data.bot !== undefined) { const b = room.hostId === socket.id && bot(room, String(data.bot)); if (!b || b.alive === false) return; id = b.id; at = { x: num(b.liveX === undefined ? b.x : b.liveX), z: num(b.liveZ === undefined ? b.z : b.liveZ), y: car.y }; }
      if (seatOf(room, id) || Math.hypot(at.x - car.x, at.z - car.z) > 8 || Math.abs(num(at.y) - car.y) > 4) return;
      const taken = car.seats.filter(Boolean); if (taken.length && !pals(room, taken[0], id)) return;
      // A bot only gets in as a passenger when a real player of its team is driving.
      if (data.bot !== undefined && taken.length && !room.players.has(car.seats[0])) return;
      const seat = car.seats.indexOf(null); if (seat < 0) return;
      car.seats[seat] = id; if (seat === 0) { car.at = 0; car.pace = []; } tell(room, car);
    });
    socket.on('carExit', data => {
      const g = ready(socket); if (!g) return; let id = socket.id;
      if (data && data.bot !== undefined) { const b = g.room.hostId === socket.id && bot(g.room, String(data.bot)); if (!b) return; id = b.id; }
      leave(g.room, id);
    });
    // Where a car is: from its driver, from the host for bots, or from whoever drove last while it rolls to a stop.
    socket.on('carState', data => {
      const room = roomFor(socket), car = room && room.started && !room.duel && data && carsOf(room)[Number(data.id)]; if (!car) return;
      const me = room.players.get(socket.id); if (!me || me.alive === false || me.hp <= 0) return;
      const driver = car.seats[0], rolling = !driver && car.last === socket.id && now() - car.lastAt < 4000 && Math.abs(num(data.v)) <= Math.abs(car.v) + 1;
      if (!(driver ? driver === socket.id || !room.players.has(driver) && room.hostId === socket.id : rolling)) return;
      const t = now(); if (t - car.at < 30) return;
      const x = num(data.x), y = num(data.y), z = num(data.z), v = Math.max(-70, Math.min(70, num(data.v)));
      if (Math.abs(x) > BOUND || Math.abs(z) > BOUND || y < -30 || y > 140) return;
      if (car.at && Math.hypot(x - car.x, z - car.z) > 74 * Math.min(10, (t - car.at) / 1000) + 5 || !car.at && Math.hypot(x - car.x, z - car.z) > 14) return;
      // The speed people are hurt by is measured from where the car really was.
      if (car.at) (car.pace = car.pace || []).push(Math.min(70, Math.hypot(x - car.x, z - car.z) / Math.max(.045, (t - car.at) / 1000))); if (car.pace && car.pace.length > 4) car.pace.shift();
      Object.assign(car, { x, y, z, v, a: num(data.a), at: t, moved: true });
      // Fuel only goes down, except beside a pump.
      const f = num(data.f); if (data.f !== undefined && f >= 0) car.fuel = Math.min(TANK, f > car.fuel && !stations.some(s => Math.hypot(s.x - x, s.z - z) < 22) ? car.fuel : f);
      socket.to(room.code).emit('carState', { id: car.id, x, y, z, a: car.a, v, f: Math.round(car.fuel), p: Math.max(-1, Math.min(1, num(data.p))), r: Math.max(-1, Math.min(1, num(data.r))) });
    });
    socket.on('carDamage', data => {
      const g = ready(socket), car = g && data && carsOf(g.room)[Number(data.id)]; if (!car) return;
      const t = now(), p = g.player; if (Math.hypot(p.x - car.x, p.z - car.z) > 430) return;
      // Shotguns report several pellets together, so there is a budget for each half second.
      if (t - (p.carShotAt || 0) > 500) { p.carShotAt = t; p.carShots = 0; }
      const d = Math.max(0, Math.min(70, num(data.dmg), 90 - p.carShots)); if (d <= 0) return; p.carShots += d; damage(g.room, car, d);
    });
    socket.on('carHit', data => {
      const room = roomFor(socket), car = room && room.started && !room.duel && data && carsOf(room)[Number(data.car)]; if (!car || car.dead) return;
      const driver = car.seats[0], byHost = driver && !room.players.has(driver) && room.hostId === socket.id; if (!driver || driver !== socket.id && !byHost) return;
      const target = String(data.target || ''), p = room.players.get(target), b = p ? null : bot(room, target), who = p || b; if (!who || who.id === driver || who.team === teamOf(room, driver) || seatOf(room, who.id) || (who.hp || 0) <= 0) return;
      const x = num(who.liveX === undefined ? who.x : who.liveX), z = num(who.liveZ === undefined ? who.z : who.liveZ); if (Math.hypot(x - car.x, z - car.z) > 9) return;
      const t = now(); if (t - (who.carHitAt || 0) < 1100) return; who.carHitAt = t;
      const dmg = bump(Math.min(Math.abs(num(data.v)), Math.max(0, ...(car.pace || [])) + 3)); if (!dmg) return;
      if (p) hurtPlayer(room, p, dmg, 'CAR', driver); else hurtBot(room, b, dmg, driver);
    });
    socket.on('treeDown', data => {
      const g = ready(socket), i = Number(data && data.i); if (!g || !Number.isInteger(i) || i < 0 || i >= TREE_LIMIT) return;
      carsOf(g.room); const t = now(), p = g.player; if (g.room.trees.has(i)) return;
      if (t - (p.treeAt || 0) > 1000) { p.treeAt = t; p.trees = 0; } if (++p.trees > 8) return;
      g.room.trees.add(i); socket.to(g.room.code).emit('treesDown', { list: [i], at: { x: p.x, z: p.z } });
    });
  }
  // Someone behind the wheel cannot shoot.
  const driving = (room, id) => !!room.cars && room.cars.some(c => c.seats[0] === id);
  return { attach, leave, sync, driving };
};
