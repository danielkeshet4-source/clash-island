
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
  pingInterval: 25000,
  pingTimeout: 20000
});

app.use(express.static(__dirname));
app.get("/", (_req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/health", (_req, res) => res.json({ ok: true, service: "clash-island-online" }));

const rooms = new Map();
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const now = () => Date.now();

function makeCode() {
  let code;
  do {
    code = Array.from({length: 6}, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join("");
  } while (rooms.has(code));
  return code;
}

function safeName(value) {
  return String(value || "PLAYER").replace(/[^a-zA-Z0-9_ -]/g, "").trim().slice(0, 16) || "PLAYER";
}

function getRoom(socket) {
  return socket.data.roomCode ? rooms.get(socket.data.roomCode) : null;
}

function publicRoom(room) {
  return {
    code: room.code,
    mode: room.mode,
    hostId: room.hostId,
    capacity: room.capacity,
    started: room.started,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, team: p.team, slot: p.slot
    }))
  };
}

function updateRoom(room) {
  io.to(room.code).emit("roomUpdate", publicRoom(room));
}

function leave(socket) {
  const room = getRoom(socket);
  if (!room) return;
  room.players.delete(socket.id);
  socket.leave(room.code);
  socket.data.roomCode = null;
  io.to(room.code).emit("playerLeft", {id: socket.id});
  if (room.players.size === 0) {
    clearTimeout(room.resetTimer);
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === socket.id) room.hostId = room.players.keys().next().value;
  updateRoom(room);
}

function assignTeams(room) {
  [...room.players.values()].forEach((p, i) => {
    p.slot = i;
    p.team = room.mode === 5 ? i : Math.floor(i / 2);
    p.hp = 100;
    p.x = i % 2 === 0 ? -7 : 7;
    p.y = 0;
    p.z = p.team === 0 ? 24 : -24;
    p.yaw = p.team === 0 ? 0 : Math.PI;
    p.pitch = 0;
    p.lastState = 0;
    p.stateAt = now();
    p.lastShot = 0;
    p.lastHit = 0;
    p.recentShot = null;
  });
}

function startNextRound(room) {
  if (!rooms.has(room.code) || !room.started) return;
  room.round++;
  for (const p of room.players.values()) {
    p.hp = 100;
    p.x = p.slot % 2 === 0 ? -7 : 7;
    p.y = 0;
    p.z = p.team === 0 ? 24 : -24;
    p.yaw = p.team === 0 ? 0 : Math.PI;
    p.lastShot = 0;
    p.lastHit = 0;
    p.recentShot = null;
    p.lastState = 0;
    p.stateAt = now();
  }
  io.to(room.code).emit("roundStarted", {
    round: room.round,
    scores: room.scores
  });
}

function finishRound(room, winner) {
  if (room.resetTimer || !room.started) return;
  room.scores[winner]++;
  io.to(room.code).emit("roundEnded", {
    winnerTeam: winner,
    scores: room.scores,
    round: room.round
  });
  room.resetTimer = setTimeout(() => {
    room.resetTimer = null;
    startNextRound(room);
  }, 2800);
}

io.on("connection", socket => {
  socket.data.roomCode = null;

  socket.on("createRoom", data => {
    if (getRoom(socket)) leave(socket);
    const mode = Number(data && data.mode);
    if (mode !== 5 && mode !== 6) {
      socket.emit("roomError", {message: "Choose 1V1 or 2V2."});
      return;
    }
    const code = makeCode();
    const room = {
      code,
      mode,
      capacity: mode === 5 ? 2 : 4,
      hostId: socket.id,
      started: false,
      round: 1,
      scores: [0, 0],
      players: new Map(),
      resetTimer: null
    };
    room.players.set(socket.id, {
      id: socket.id,
      name: safeName(data.name),
      team: 0,
      slot: 0,
      hp: 100,
      x: 0, y: 0, z: 24,
      yaw: 0, pitch: 0,
      lastState: 0,
      stateAt: now(),
      lastShot: 0,
      lastHit: 0,
      recentShot: null
    });
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    socket.emit("roomCreated", publicRoom(room));
  });

  socket.on("joinRoom", data => {
    const code = String(data && data.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    const room = rooms.get(code);
    if (!room) return socket.emit("roomError", {message: "Room not found."});
    if (room.started) return socket.emit("roomError", {message: "Match already started."});
    if (room.players.size >= room.capacity) return socket.emit("roomError", {message: "Room is full."});
    if (getRoom(socket)) leave(socket);
    const slot = room.players.size;
    room.players.set(socket.id, {
      id: socket.id,
      name: safeName(data.name),
      team: 0,
      slot,
      hp: 100,
      x: 0, y: 0, z: 24,
      yaw: 0, pitch: 0,
      lastState: 0,
      stateAt: now(),
      lastShot: 0,
      lastHit: 0,
      recentShot: null
    });
    socket.join(code);
    socket.data.roomCode = code;
    socket.emit("roomJoined", publicRoom(room));
    updateRoom(room);
  });

  socket.on("startMatch", () => {
    const room = getRoom(socket);
    if (!room || room.hostId !== socket.id) return;
    if (room.players.size !== room.capacity) {
      socket.emit("roomError", {message: "Waiting for players."});
      return;
    }
    if (room.started) return;
    room.started = true;
    room.round = 1;
    room.scores = [0, 0];
    assignTeams(room);
    io.to(room.code).emit("matchStarted", {
      mode: room.mode,
      players: [...room.players.values()].map(p => ({
        id: p.id, name: p.name, team: p.team, slot: p.slot
      }))
    });
    updateRoom(room);
  });

  socket.on("playerState", data => {
    const room = getRoom(socket);
    const p = room && room.players.get(socket.id);
    if (!room || !room.started || !p || !data) return;
    const t = now();
    if (t - p.lastState < 50) return;
    const n = v => Number.isFinite(Number(v)) ? Number(v) : 0;
    const x = n(data.x), y = n(data.y), z = n(data.z);
    const yaw = n(data.yaw), pitch = n(data.pitch);
    if (![x,y,z,yaw,pitch].every(Number.isFinite)) return;
    if (x < -34 || x > 34 || z < -34 || z > 34 || y < -5 || y > 25) return;
    const elapsed = Math.max(0.05, Math.min(0.5, (t - (p.stateAt || t)) / 1000));
    if (Math.hypot(x-p.x, y-p.y, z-p.z) > 24 * elapsed + 3.5) return;
    Object.assign(p, {x,y,z,yaw,pitch,lastState:t,stateAt:t});
    socket.to(room.code).emit("playerState", {
      id:p.id, name:p.name, team:p.team,
      x,y,z,yaw,pitch,hp:p.hp
    });
  });

  socket.on("playerShot", data => {
    const room = getRoom(socket);
    const p = room && room.players.get(socket.id);
    if (!room || !room.started || !p || !data) return;
    const t = now();
    if (t-p.lastShot < 110 || p.hp <= 0) return;
    const n = v => Number.isFinite(Number(v)) ? Number(v) : 0;
    const dx=n(data.dx), dy=n(data.dy), dz=n(data.dz);
    const len=Math.hypot(dx,dy,dz);
    if (len < 0.8 || len > 1.2) return;
    p.lastShot=t;
    p.recentShot={
      at:t, x:p.x, y:p.y+1.25, z:p.z,
      dx:dx/len, dy:dy/len, dz:dz/len
    };
    socket.to(room.code).emit("playerShot", {
      id:p.id, team:p.team,
      x:p.recentShot.x, y:p.recentShot.y, z:p.recentShot.z,
      dx:p.recentShot.dx, dy:p.recentShot.dy, dz:p.recentShot.dz
    });
  });

  socket.on("playerHit", data => {
    const room = getRoom(socket);
    const attacker = room && room.players.get(socket.id);
    const target = room && room.players.get(String(data && data.targetId || ""));
    if (!room || !room.started || !attacker || !target) return;
    if (attacker.id === target.id || attacker.team === target.team) return;
    const t=now(), shot=attacker.recentShot;
    if (attacker.hp<=0 || target.hp<=0 || t-attacker.lastHit<120) return;
    if (!shot || t-shot.at>900) return;
    const vx=target.x-shot.x, vy=target.y+1-shot.y, vz=target.z-shot.z;
    const distance=Math.hypot(vx,vy,vz);
    if (distance>65 || distance<0.1) return;
    const dot=(vx*shot.dx+vy*shot.dy+vz*shot.dz)/distance;
    if (dot<0.72) return;
    attacker.lastHit=t;
    attacker.recentShot=null;
    const raw=Number(data.damage);
    const damage=Number.isFinite(raw)?Math.max(1,Math.min(70,raw)):1;
    target.hp=Math.max(0,target.hp-damage);
    io.to(target.id).emit("playerDamaged", {
      id:target.id, hp:target.hp, damage, from:attacker.name
    });
    if (target.hp<=0) finishRound(room,attacker.team);
  });

  socket.on("leaveRoom", () => leave(socket));
  socket.on("disconnect", () => leave(socket));
});

const port = Number(process.env.PORT || 3000);
server.listen(port, "0.0.0.0", () => {
  console.log("CLASH ISLAND online server listening on " + port);
});
