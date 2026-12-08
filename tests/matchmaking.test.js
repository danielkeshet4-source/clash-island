const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MODE_CONFIG, assignHumanTeams, createBotRoster } = require('../server');

function party(size) {
  return [{ id: 'party-host', members: Array.from({ length: size }, (_, i) => ({
    id: 'friend-' + i, name: 'Friend' + i, appearance: { skin: 'default' }
  })) }];
}

test('four friends in 2v2 are split into two teams of two', () => {
  const result = assignHumanTeams(party(4), MODE_CONFIG[6]);
  assert.deepEqual(result.assignments.map(p => p.team), [0, 0, 1, 1]);
  assert.deepEqual(result.assignments.map(p => p.teamSlot), [0, 1, 0, 1]);
  assert.deepEqual(result.counts, [2, 2]);
});

test('four friends in duo are split into two pairs, not four solo teams', () => {
  const result = assignHumanTeams(party(4), MODE_CONFIG[1]);
  assert.deepEqual(result.assignments.map(p => p.team), [0, 0, 1, 1]);
  assert.deepEqual(result.counts.slice(0, 2), [2, 2]);
});

test('four friends in trio are split as a three-player team and one player', () => {
  const result = assignHumanTeams(party(4), MODE_CONFIG[3]);
  assert.deepEqual(result.assignments.map(p => p.team), [0, 0, 0, 1]);
  assert.deepEqual(result.counts.slice(0, 2), [3, 1]);
});

test('a full squad of four stays together', () => {
  const result = assignHumanTeams(party(4), MODE_CONFIG[4]);
  assert.deepEqual(result.assignments.map(p => p.team), [0, 0, 0, 0]);
  assert.deepEqual(result.counts[0], 4);
});

test('bot fill completes team slots after a party is assigned', () => {
  const humans = assignHumanTeams(party(4), MODE_CONFIG[6]);
  const bots = createBotRoster(MODE_CONFIG[6], humans);
  assert.equal(bots.length, 0);
  assert.deepEqual(humans.counts, [2, 2]);
});

test('solo and training remain free-for-all team assignments', () => {
  for (const mode of [0, 2]) {
    const result = assignHumanTeams(party(3), MODE_CONFIG[mode]);
    assert.deepEqual(result.assignments.map(p => p.team), [0, 1, 2]);
  }
});
