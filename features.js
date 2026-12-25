// CLASH ISLAND progression: dances and the Battle Pass.
(() => {
  'use strict';
  const S = Math.sin, C = Math.cos, A = Math.abs, PI = Math.PI;

  const DANCES = [
    { id: 'groove', name: 'GROOVE', icon: '🕺', price: 0 },
    { id: 'wave', name: 'SUPER WAVE', icon: '👋', price: 600 },
    { id: 'floss', name: 'FLOSS', icon: '🧵', price: 1200 },
    { id: 'robot', name: 'ROBOT', icon: '🤖', price: 1200 },
    { id: 'disco', name: 'DISCO STAR', icon: '🪩', price: 1600 },
    { id: 'jacks', name: 'POWER JUMPS', icon: '⭐', price: 1600 },
    { id: 'kicks', name: 'PARTY KICKS', icon: '🦵', price: 2000 },
    { id: 'spin', name: 'TORNADO', icon: '🌪️', price: 2500 },
    { id: 'chicken', name: 'CHICKEN DANCE', icon: '🐔', price: null } // part of the Chicken bundle
  ];

  // Pose at time t. Arms: [forward swing, outward raise]; legs: [swing, outward, knee].
  function dancePose(id, t) {
    const p = { armR: [0, 0], armL: [0, 0], foreR: 0, foreL: 0, legR: [0, 0, .06], legL: [0, 0, .06], torso: [0, 0, 0], head: [0, 0, 0], hop: 0, spin: 0 };
    const b = S(t * 8), h = A(S(t * 8));
    switch (id) {
      case 'wave':
        p.armR = [0, 2.5 + S(t * 9) * .35]; p.foreR = S(t * 9) * .6; p.armL = [.2, .2]; p.torso = [0, 0, S(t * 4.5) * .1]; p.head = [0, 0, S(t * 4.5) * .2]; p.hop = h * .04; break;
      case 'floss': {
        const s = S(t * 10), f = S(t * 5) > 0 ? .5 : -.5;
        p.armR = [f, .25 + s * .75]; p.armL = [-f, .25 - s * .75]; p.torso = [0, 0, -s * .16]; p.legR = [0, -s * .1, .2]; p.legL = [0, -s * .1, .2]; break;
      }
      case 'robot': {
        const k = Math.floor(t * 3) % 4;
        p.armR = [k < 2 ? 1.55 : 0, k === 1 ? 1.2 : .1]; p.foreR = k % 2 ? -1.4 : 0; p.armL = [k > 1 ? 1.55 : 0, k === 3 ? 1.2 : .1]; p.foreL = k % 2 ? 0 : -1.4;
        p.torso = [0, [.45, 0, -.45, 0][k], 0]; p.head = [0, [-.5, 0, .5, 0][k], 0]; p.legR = [k === 2 ? .4 : 0, 0, k === 2 ? .7 : .06]; break;
      }
      case 'disco': {
        const up = S(t * 6) > 0;
        p.armR = [up ? .25 : .9, up ? 2.45 : -.35]; p.armL = [.1, .55]; p.foreL = -1.3; p.torso = [0, up ? -.25 : .25, up ? -.1 : .12]; p.head = [up ? -.2 : .15, 0, 0]; p.legL = [0, .14, .2]; p.hop = A(S(t * 6)) * .07; break;
      }
      case 'jacks': {
        const o = (1 - C(t * 9)) / 2;
        p.armR = [0, .2 + o * 2.5]; p.armL = [0, .2 + o * 2.5]; p.legR = [0, o * .42, .1]; p.legL = [0, o * .42, .1]; p.hop = A(S(t * 9)) * .28; break;
      }
      case 'kicks': {
        const s = S(t * 7);
        p.legR = [Math.max(0, s) * 1.5, 0, .1]; p.legL = [Math.max(0, -s) * 1.5, 0, .1]; p.armR = [-s * .9, .9]; p.armL = [s * .9, .9]; p.torso = [-.18, s * .2, 0]; p.hop = A(C(t * 7)) * .16; break;
      }
      case 'spin':
        p.spin = t * 7.5; p.armR = [0, 1.55]; p.armL = [0, 1.55]; p.legR = [.5 + b * .2, 0, 1.1]; p.hop = .12 + h * .1; p.head = [-.2, 0, 0]; break;
      case 'chicken':
        p.armR = [0, .4 + h * 1.1]; p.armL = [0, .4 + h * 1.1]; p.foreR = -1.2; p.foreL = -1.2; p.legR = [b * .5, 0, .4 + h * .3]; p.legL = [-b * .5, 0, .4 + h * .3]; p.head = [S(t * 16) * .18, 0, S(t * 4) * .2]; p.torso = [.12, S(t * 4) * .3, 0]; p.hop = h * .1; break;
      default: // groove
        p.armR = [.7 + b * .6, .5]; p.armL = [.7 - b * .6, .5]; p.foreR = -1.1; p.foreL = -1.1; p.torso = [.05, b * .35, S(t * 4) * .12]; p.head = [h * .15, 0, S(t * 4) * .18]; p.legR = [0, .1, .15 + Math.max(0, b) * .5]; p.legL = [0, .1, .15 + Math.max(0, -b) * .5]; p.hop = h * .09;
    }
    return p;
  }

  // ---------- Battle Pass ----------
  const XP_PER_LEVEL = 300, MAX_LEVEL = 30;
  const DANCE_REWARDS = { 3: 'wave', 6: 'floss', 9: 'robot', 13: 'disco', 17: 'jacks', 22: 'kicks', 27: 'spin' };
  const TIERS = [];
  for (let level = 2; level <= MAX_LEVEL; level++) {
    const reward = { level, kbucks: level % 5 === 0 ? 1000 : 300 };
    if (DANCE_REWARDS[level]) reward.dance = DANCE_REWARDS[level];
    if (level === MAX_LEVEL) { reward.kbucks = 3000; reward.skin = 'chicken'; }
    TIERS.push(reward);
  }
  const levelFor = xp => Math.min(MAX_LEVEL, 1 + Math.floor((Number(xp) || 0) / XP_PER_LEVEL));

  // Adds XP to a profile and grants every reward that was newly reached.
  function award(profile, xp) {
    profile.xp = (Number(profile.xp) || 0) + xp;
    const level = levelFor(profile.xp), from = Number(profile.bpClaimed) || 1, got = [];
    if (!Array.isArray(profile.ownedDances)) profile.ownedDances = ['groove'];
    if (!Array.isArray(profile.ownedSkins)) profile.ownedSkins = ['default'];
    for (const tier of TIERS) {
      if (tier.level <= from || tier.level > level) continue;
      profile.kbucks = (Number(profile.kbucks) || 0) + tier.kbucks;
      if (tier.dance) {
        if (profile.ownedDances.includes(tier.dance)) profile.kbucks += 500; // already bought: refund instead
        else profile.ownedDances.push(tier.dance);
      }
      if (tier.skin && !profile.ownedSkins.includes(tier.skin)) { profile.ownedSkins.push(tier.skin); if (!profile.ownedDances.includes('chicken')) profile.ownedDances.push('chicken'); }
      got.push(tier);
    }
    profile.bpClaimed = Math.max(from, level);
    return got;
  }

  window.CF = { DANCES, dancePose, TIERS, XP_PER_LEVEL, MAX_LEVEL, levelFor, award };
})();
