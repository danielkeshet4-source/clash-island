















  socket.on('botHit', data => {
    const room = roomFor(socket);
    const player = room && room.players.get(socket.id);
    const botId = String(data && data.id || '');
    const bot = room && room.bots.find(candidate => candidate.id === botId);
    if (!room || !room.started || !player || player.alive === false || player.hp <= 0 || !bot || bot.alive === false || bot.team === player.team) return;

    const t = now();
    const melee = !!(data && data.melee);
    let damage = 0;
    if (melee) {
      if (t - (player.lastBotMeleeAt || 0) < 420) return;
      player.lastBotMeleeAt = t;
      const raw = Number(data && data.damage);
      damage = Number.isFinite(raw) ? Math.max(1, Math.min(22, raw)) : 12;
    } else {
      // A client only sends this event after its local raycast actually intersects a bot.
      // Do not require a perfectly synchronized playerShot timestamp: high fire-rate
      // weapons and network jitter could otherwise make legitimate hits disappear.
      const incomingWeapon = Number(data && data.weaponId);
      const knownWeapon = Number.isInteger(player.weaponId) && player.weaponId >= 1 && player.weaponId <= 7
        ? player.weaponId : incomingWeapon;
      const weaponId = knownWeapon;
      if (!Number.isInteger(weaponId) || weaponId < 1 || weaponId > 7) return;
      const hitCooldown = ({ 1: 85, 2: 70, 3: 65, 4: 420, 5: 110, 6: 360, 7: 45 })[weaponId] || 100;
      const shot = player.recentShot;
      const freshShot = !!(shot && Number(shot.weaponId) === weaponId && t - shot.at <= 1400);
      let acceptedByShot = false;
      if (freshShot) {
        const maxHitsByWeapon = { 1: 1, 2: 6, 3: 1, 4: 1, 5: 2, 6: 1, 7: 1 };
        if (!(shot.botHitCounts instanceof Map)) shot.botHitCounts = new Map();
        const used = shot.botHitCounts.get(botId) || 0;
        if (used < (maxHitsByWeapon[weaponId] || 1)) {
          shot.botHitCounts.set(botId, used + 1);
          acceptedByShot = true;
        }
      }
      // Fallback for a shot event lost to packet timing/rate limiting; the local raycast
      // still confirmed a collision, and this per-target cooldown prevents event spam.
      if (!acceptedByShot) {
        if (!(player.botHitAtByTarget instanceof Map)) player.botHitAtByTarget = new Map();
        const lastHitAt = player.botHitAtByTarget.get(botId) || 0;
        if (t - lastHitAt < hitCooldown) return;
        player.botHitAtByTarget.set(botId, t);
      }
      const maxDamage = ({ 1: 26, 2: 15, 3: 15, 4: 82, 5: 16, 6: 50, 7: 10 })[weaponId] || 18;
      const raw = Number(data && data.damage);
      damage = Number.isFinite(raw) ? Math.max(1, Math.min(maxDamage, raw)) : 1;
    }

    bot.hp = Math.max(0, Number.isFinite(Number(bot.hp)) ? Number(bot.hp) : 100);
    bot.hp = Math.max(0, bot.hp - damage);
    io.to(room.code).emit('botHealthUpdate', {
      id: bot.id, hp: bot.hp, maxHp: 100, damage, by: player.id, team: bot.team
    });

    if (bot.hp <= 0 && bot.alive !== false) {
      bot.alive = false;
      dropBotLoot(room, bot);
      io.to(room.code).emit('botEliminated', { id: bot.id, team: bot.team, by: player.id });
      if (room.duel && !teamHasLivingCombatants(room, bot.team)) {
        finishDuelRound(room, player.team);
      }
    }
  });





























































