// src/core/testRankSystem.js
import assert from 'node:assert/strict';
import { getRankForScore, formatWinRate, buildMatchStatsPayload } from './rankSystem.js';

let passed = 0;
const test = (name, fn) => {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
};

console.log('\n=== Rank System Tests ===\n');

test('tier boundaries map to correct ranks', () => {
  assert.equal(getRankForScore(0).key, 'bronze');
  assert.equal(getRankForScore(99).key, 'bronze');
  assert.equal(getRankForScore(100).key, 'silver');
  assert.equal(getRankForScore(300).key, 'gold');
  assert.equal(getRankForScore(600).key, 'platinum');
  assert.equal(getRankForScore(1000).key, 'diamond');
  assert.equal(getRankForScore(1500).key, 'master');
  assert.equal(getRankForScore(2400).key, 'master');
});

test('progressPct and pointsToNext compute accurately', () => {
  const r = getRankForScore(50);
  assert.equal(r.progressPct, 50);
  assert.equal(r.pointsToNext, 50);
  assert.equal(r.nextTier.key, 'silver');

  const m = getRankForScore(1800);
  assert.equal(m.progressPct, 100);
  assert.equal(m.pointsToNext, 0);
  assert.equal(m.nextTier, null);
});

test('formatWinRate handles 0 games and rounding', () => {
  assert.equal(formatWinRate(0, 0), 0);
  assert.equal(formatWinRate(4, 1), 25);
  assert.equal(formatWinRate(3, 2), 67);
});

test('buildMatchStatsPayload extracts German Bridge winners for members only', () => {
  const payload = buildMatchStatsPayload({
    id: '1234',
    game_type: 'german_bridge',
    game_state: {
      phase: 'game_over',
      totalRounds: 5,
      scoreHistory: [{}, {}],
      players: [
        { user_id: 'm1', is_anonymous: false },
        { user_id: 'm2', is_anonymous: false },
        { user_id: 'g1', is_anonymous: true },
      ],
      cumulativeScores: { m1: 42, m2: 18, g1: 50 },
    },
  });
  assert.equal(payload.gameType, 'german_bridge');
  assert.equal(payload.results.length, 2);
  assert.deepEqual(payload.results, [
    { user_id: 'm1', won: false },
    { user_id: 'm2', won: false },
  ]);
});

test('buildMatchStatsPayload extracts Forty Scores team winners', () => {
  const payload = buildMatchStatsPayload({
    id: '5678',
    game_type: 'forty_scores',
    game_state: {
      phase: 'MATCH_OVER',
      matchWinner: 'A',
      handNumber: 6,
      bankerSeat: 1,
      players: [
        { user_id: 'm1', seat_number: 1, is_anonymous: false },
        { user_id: 'm2', seat_number: 2, is_anonymous: false },
        { user_id: 'm3', seat_number: 3, is_anonymous: false },
        { user_id: 'g4', seat_number: 4, is_anonymous: true },
      ],
    },
  });
  assert.equal(payload.gameType, 'forty_scores');
  assert.deepEqual(payload.results, [
    { user_id: 'm1', won: true },
    { user_id: 'm2', won: false },
    { user_id: 'm3', won: true },
  ]);
});

console.log(`\n${passed} passed, 0 failed`);
