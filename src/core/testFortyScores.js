// src/core/testFortyScores.js
// Node test-suite for the 四十分 (40 Scores) engine.
// Run: node src/core/testFortyScores.js

import {
  LEVEL_ORDER,
  PHASES,
  TRUMP,
  createDeck,
  makeCard,
  pointsOfCards,
  sortHand,
  nextSeat,
  partnerSeat,
  teamOfSeat,
  otherTeam,
  applyLevelDelta,
  effectiveSuit,
  cardPower,
  isBomb,
  createMatch,
  createHandState,
  startHand,
  dealNextCard,
  flipTrump,
  resolveNoFlip,
  revealNextKittyCard,
  beginBurying,
  buryKitty,
  callRevolution,
  answerRevolution,
  playCards,
  computeScoreBand,
  scoreHand,
  canOfferSkipRemainingTricks,
  voteSkipRemainingTricks,
  markReadyForNextRound,
} from './engines/fortyScoresEngine.js';

// ── tiny harness ─────────────────────────────────────────────────────────────
let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (err) {
    failures.push({ name, message: err.message });
    console.log(` FAIL ${name}\n       ${err.message}`);
  }
}

function assert(condition, message = 'assertion failed') {
  if (!condition) throw new Error(message);
}

function eq(actual, expected, label = '') {
  if (actual !== expected) {
    throw new Error(`${label} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function deepEq(actual, expected, label = '') {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${label} expected ${b}, got ${a}`);
}

function throws(fn, code) {
  try {
    fn();
  } catch (err) {
    if (!String(err.message).includes(code)) {
      throw new Error(`expected ${code}, got "${err.message}"`);
    }
    return;
  }
  throw new Error(`expected ${code}, but nothing was thrown`);
}

const c = (suit, rank) => makeCard(suit, rank);

const finishKittyReveal = (state) => {
  let guard = 0;
  while (state.phase === PHASES.KITTY_REVEAL && guard < 20) {
    revealNextKittyCard(state);
    guard += 1;
  }
};

// Drives the timed DEALING phase to completion (48 cards, anti-clockwise).
function dealAll(state) {
  while (state.phase === PHASES.DEALING) {
    dealNextCard(state);
  }
  return state;
}

function playingState({
  hands,
  bankerSeat = 1,
  levelA = '5',
  levelB = '5',
  trumpSuit = 'S',
  extra = {},
}) {
  return createHandState({
    phase: PHASES.PLAYING,
    isOpenBanker: false,
    bankerSeat,
    teams: {
      A: { level: levelA, hasWonLevel2AsBanker: true },
      B: { level: levelB, hasWonLevel2AsBanker: true },
    },
    trumpSuit,
    trickLeaderSeat: bankerSeat,
    hands,
    ...extra,
  });
}

// 12 cards with no 5 / 10 / K, for revolution tests.
function zeroPointHand() {
  return [
    c('S', '2'), c('S', '3'), c('S', '4'), c('S', '6'),
    c('H', '2'), c('H', '3'), c('H', '4'), c('H', '6'),
    c('D', '2'), c('D', '3'), c('C', '2'), c('C', '3'),
  ];
}

console.log('\n=== 四十分 (40 Scores) engine tests ===\n');

// ── 1. Deck ──────────────────────────────────────────────────────────────────
test('deck has 54 unique cards and 100 points', () => {
  const deck = createDeck();
  eq(deck.length, 54, 'deck length');
  eq(new Set(deck.map((card) => card.id)).size, 54, 'unique ids');
  eq(pointsOfCards(deck), 100, 'point total');
  eq(deck.filter((card) => card.rank === 'JOKER_BIG').length, 1, 'big joker');
  eq(deck.filter((card) => card.rank === 'JOKER_SMALL').length, 1, 'small joker');
});

test('point values: 5=5, 10=10, K=10', () => {
  eq(c('S', '5').points, 5);
  eq(c('S', '10').points, 10);
  eq(c('S', 'K').points, 10);
  eq(c('S', 'A').points, 0);
  eq(c('S', '2').points, 0);
});

test('sortHand groups by suit and rank descending', () => {
  const hand = sortHand([c('H', '3'), c('S', '2'), c('S', 'A')]);
  eq(hand[0].id, 'S-A');
  eq(hand[1].id, 'S-2');
  eq(hand[2].id, 'H-3');
});

test('sortHand puts effective trumps first when trump/level provided', () => {
  const hand = sortHand(
    [
      c('H', 'A'), c('S', '2'), c('C', '5'), c('S', '5'),
      c('JOKER', 'JOKER_SMALL'), c('JOKER', 'JOKER_BIG'), c('H', '5'), c('D', '4'),
    ],
    'S',
    '5',
  );
  deepEq(
    hand.map((card) => card.id),
    ['JOKER_BIG', 'JOKER_SMALL', 'S-5', 'H-5', 'C-5', 'S-2', 'H-A', 'D-4'],
  );
});

// ── 2. Seats / teams ─────────────────────────────────────────────────────────
test('anti-clockwise seat rotation is 1->4->3->2->1', () => {
  eq(nextSeat(1), 4);
  eq(nextSeat(4), 3);
  eq(nextSeat(3), 2);
  eq(nextSeat(2), 1);
});

test('partners and teams', () => {
  eq(partnerSeat(1), 3);
  eq(partnerSeat(2), 4);
  eq(teamOfSeat(1), 'A');
  eq(teamOfSeat(3), 'A');
  eq(teamOfSeat(2), 'B');
  eq(teamOfSeat(4), 'B');
  eq(otherTeam('A'), 'B');
});

// ── 3. Levels ────────────────────────────────────────────────────────────────
test('must-play 2: attacker cannot leave 2 until it is defended', () => {
  const team = { level: '2', hasWonLevel2AsBanker: false };
  const res = applyLevelDelta(team, 5, false);
  eq(res.level, '2', 'level after +5 as attacker');
  eq(res.appliedDelta, 0, 'applied delta');
  eq(res.hasWonLevel2AsBanker, false, 'flag');

  const defend = applyLevelDelta(team, 1, true);
  eq(defend.level, '3', 'level after defending at 2');
  eq(defend.hasWonLevel2AsBanker, true, 'flag after defend');

  const defend5 = applyLevelDelta(team, 5, true);
  eq(defend5.level, '7', 'level after defending +5');
});

test('level A: +1 wins, +0 does not, jumps clamp at A', () => {
  const k = applyLevelDelta({ level: 'K', hasWonLevel2AsBanker: true }, 5, true);
  eq(k.level, 'A', 'K +5');
  eq(k.wonMatch, false, 'K +5 must not win');

  const a1 = applyLevelDelta({ level: 'A', hasWonLevel2AsBanker: true }, 1, true);
  eq(a1.wonMatch, true, 'A +1 wins');
  eq(a1.level, 'A', 'A stays A');

  const a0 = applyLevelDelta({ level: 'A', hasWonLevel2AsBanker: true }, 0, false);
  eq(a0.wonMatch, false, 'A +0 does not win');

  const attackerA = applyLevelDelta({ level: 'A', hasWonLevel2AsBanker: true }, 3, false);
  eq(attackerA.wonMatch, false, 'attackers on A must never win match');
  eq(attackerA.level, 'A', 'attacker level stays A');
});

test('level drops clamp at 2', () => {
  const res = applyLevelDelta({ level: '2', hasWonLevel2AsBanker: true }, -1, false);
  eq(res.level, '2');

  const mid = applyLevelDelta({ level: '5', hasWonLevel2AsBanker: true }, -1, false);
  eq(mid.level, '4');
});

// ── 4. Open Banker (Case A) flip ─────────────────────────────────────────────
test('open banker: first flip becomes banker and sets trump', () => {
  const state = createHandState({
    isOpenBanker: true,
    dealerSeat: 1,
    teams: {
      A: { level: '2', hasWonLevel2AsBanker: false },
      B: { level: '2', hasWonLevel2AsBanker: false },
    },
    hands: {
      1: [c('S', '2'), c('H', '4')],
      2: [c('H', '2')],
      3: [c('D', '2')],
      4: [c('C', '2')],
    },
    kitty: [c('S', 'A'), c('H', '7'), c('D', '9'), c('C', '8'), c('S', '3'), c('H', '6')],
  });

  flipTrump(state, 1, 'S-2');
  eq(state.bankerSeat, 1);
  eq(state.bankerTeam, 'A');
  eq(state.handLevel, '2');
  eq(state.trumpSuit, 'S');
  eq(state.flippedBySeat, 1, 'flipper recorded');
  eq(state.isKittyInvertedBanker, false);
  eq(state.phase, PHASES.REVOLUTION);
  eq(state.hands[1][0].revealed, true, 'flipped card revealed');
  eq(state.hands[1].length, 2, 'flipped card stays in hand');
});

test('flip during DEALING re-sorts all four hands trump-first', () => {
  const state = createHandState({
    phase: PHASES.DEALING,
    isOpenBanker: true,
    dealerSeat: 1,
    teams: {
      A: { level: '2', hasWonLevel2AsBanker: false },
      B: { level: '2', hasWonLevel2AsBanker: false },
    },
    hands: {
      1: [c('H', '4'), c('S', '2')],
      2: [c('H', 'K'), c('C', '2')],
      3: [c('D', '2'), c('S', 'A')],
      4: [c('C', '10'), c('S', '3')],
    },
  });

  flipTrump(state, 1, 'S-2');
  eq(state.phase, PHASES.DEALING, 'dealing continues after the flip');
  eq(state.hands[1][0].id, 'S-2', 'trump level leads hand 1');
  eq(state.hands[1][0].revealed, true, 'flipped card stays revealed');
  eq(state.hands[2][0].id, 'C-2', 'off-suit level leads hand 2');
  eq(state.hands[3][0].id, 'D-2', 'off-suit level leads hand 3');
  eq(state.hands[4][0].id, 'S-3', 'trump leads hand 4');
  eq(state.flippedBySeat, 1);
});

test('open banker: wrong level rejected and second flip rejected', () => {
  const state = createHandState({
    isOpenBanker: true,
    dealerSeat: 1,
    teams: {
      A: { level: '2', hasWonLevel2AsBanker: false },
      B: { level: '3', hasWonLevel2AsBanker: false },
    },
    hands: {
      1: [c('S', '3')],
      2: [c('H', '2')],
      3: [c('D', '2')],
      4: [c('C', '3')],
    },
  });

  // Seat 2 (Team B level 3) flips a 2 -> wrong level.
  throws(() => flipTrump(state, 2, 'H-2'), 'WRONG_LEVEL');
  flipTrump(state, 4, 'C-3');
  eq(state.bankerSeat, 4);
  throws(() => flipTrump(state, 1, 'S-3'), 'FLIP_CLOSED');
});

// ── 5. Established Banker (Case B) flip ──────────────────────────────────────
test('established banker: flip sets trump only and keeps the banker', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 2,
    teams: {
      A: { level: '2', hasWonLevel2AsBanker: false },
      B: { level: '5', hasWonLevel2AsBanker: true },
    },
    hands: { 1: [c('S', '5')], 2: [c('H', '5')], 3: [], 4: [] },
  });

  eq(state.handLevel, '5');
  flipTrump(state, 1, 'S-5');
  eq(state.trumpSuit, 'S');
  eq(state.bankerSeat, 2, 'banker unchanged');
  eq(state.bankerTeam, 'B');
  eq(state.isKittyInvertedBanker, false);
  eq(state.phase, PHASES.REVOLUTION);
});

test('auto-skips REVOLUTION when no attacker has a zero-point hand', () => {
  const state = createHandState({
    isOpenBanker: true,
    dealerSeat: 1,
    teams: {
      A: { level: '2', hasWonLevel2AsBanker: false },
      B: { level: '2', hasWonLevel2AsBanker: false },
    },
    hands: {
      1: [c('S', '2')],
      2: [c('H', 'K')],
      3: [c('D', '4')],
      4: [c('C', '10')],
    },
    kitty: [c('S', 'A'), c('H', '7'), c('D', '9'), c('C', '8'), c('S', '3'), c('H', '6')],
  });

  flipTrump(state, 1, 'S-2');
  eq(state.flippedBySeat, 1);
  eq(state.phase, PHASES.BURYING, 'skips the dead revolution screen');
  eq(state.hands[1].length, 7, 'banker picked up the kitty');
  eq(state.kitty.length, 0);
});

// ── 6. Kitty fallback ────────────────────────────────────────────────────────
test('open banker kitty fallback: dealer becomes banker, inverted trump', () => {
  const state = createHandState({
    isOpenBanker: true,
    dealerSeat: 3,
    teams: {
      A: { level: '2', hasWonLevel2AsBanker: false },
      B: { level: '2', hasWonLevel2AsBanker: false },
    },
    hands: {},
    kitty: [c('S', 'A'), c('D', '2'), c('H', '7'), c('C', '9'), c('S', '4'), c('H', '6')],
  });

  resolveNoFlip(state);
  eq(state.bankerSeat, 3, 'dealer becomes banker');
  eq(state.bankerTeam, 'A');
  eq(state.handLevel, '2');
  eq(state.trumpSuit, 'D', 'first kitty level card wins');
  eq(state.isKittyInvertedBanker, true);
  eq(state.phase, PHASES.KITTY_REVEAL);
  finishKittyReveal(state);
  eq(state.phase, PHASES.REVOLUTION);
});

test('kitty fallback: highest non-joker suit, first wins ties', () => {
  const highest = createHandState({
    isOpenBanker: true,
    dealerSeat: 1,
    kitty: [c('C', '9'), c('S', 'A'), c('H', '7'), c('D', '4'), c('C', '3'), c('H', '6')],
  });
  resolveNoFlip(highest);
  eq(highest.trumpSuit, 'S', 'A of spades');

  const tie = createHandState({
    isOpenBanker: true,
    dealerSeat: 1,
    kitty: [c('H', 'A'), c('S', 'A'), c('D', '4'), c('C', '3'), c('H', '7'), c('S', '9')],
  });
  resolveNoFlip(tie);
  eq(tie.trumpSuit, 'H', 'first ace in kitty order');
});

test('established banker kitty fallback keeps banker and is not inverted', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 2,
    teams: {
      A: { level: '2', hasWonLevel2AsBanker: false },
      B: { level: '7', hasWonLevel2AsBanker: true },
    },
    kitty: [c('S', 'A'), c('C', '7'), c('H', '4'), c('D', '9'), c('S', '3'), c('H', '6')],
  });

  resolveNoFlip(state);
  eq(state.bankerSeat, 2, 'banker unchanged');
  eq(state.trumpSuit, 'C');
  eq(state.isKittyInvertedBanker, false);
});

// ── 7. Effective suit & power ────────────────────────────────────────────────
test('effective suit: level cards and trump are TRUMP', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 1,
    teams: {
      A: { level: '3', hasWonLevel2AsBanker: true },
      B: { level: '5', hasWonLevel2AsBanker: true },
    },
    trumpSuit: 'S',
  });

  eq(effectiveSuit(c('H', '3'), state, 1), TRUMP, 'off-suit level card');
  eq(effectiveSuit(c('S', '4'), state, 1), TRUMP, 'trump suit');
  eq(effectiveSuit(c('H', '4'), state, 1), 'H', 'plain heart');
  eq(effectiveSuit(c('JOKER', 'JOKER_SMALL'), state, 1), TRUMP, 'joker');
});

test('standard power: jokers > level > trump A > led suit', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 1,
    teams: {
      A: { level: '3', hasWonLevel2AsBanker: true },
      B: { level: '5', hasWonLevel2AsBanker: true },
    },
    trumpSuit: 'S',
  });

  const big = cardPower(c('JOKER', 'JOKER_BIG'), state, 'H', 1);
  const small = cardPower(c('JOKER', 'JOKER_SMALL'), state, 'H', 1);
  const levelTrump = cardPower(c('S', '3'), state, 'H', 1);
  const levelOff = cardPower(c('H', '3'), state, 'H', 1);
  const trumpAce = cardPower(c('S', 'A'), state, 'H', 1);
  const heartAce = cardPower(c('H', 'A'), state, 'H', 1);

  assert(big > small, 'big > small');
  assert(small > levelTrump, 'small > level');
  assert(levelTrump > levelOff, 'trump level > off-suit level');
  assert(levelOff > trumpAce, 'level > trump ace');
  assert(trumpAce > heartAce, 'trump > led suit');
});

test('inverted power: attacker level is top trump, banker level is bottom trump', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 1,
    isKittyInvertedBanker: true,
    teams: {
      A: { level: '3', hasWonLevel2AsBanker: true },
      B: { level: '5', hasWonLevel2AsBanker: true },
    },
    trumpSuit: 'S',
  });

  eq(state.bankerLevel, '3');
  eq(state.attackerLevel, '5');

  const attackerLevelOff = cardPower(c('H', '5'), state, TRUMP, 2);
  const attackerLevelTrump = cardPower(c('S', '5'), state, TRUMP, 2);
  const trumpAce = cardPower(c('S', 'A'), state, TRUMP, 1);
  const jokerSmall = cardPower(c('JOKER', 'JOKER_SMALL'), state, TRUMP, 1);
  const bankerLevelTrump = cardPower(c('S', '3'), state, TRUMP, 1);
  const bankerLevelOff = cardPower(c('H', '3'), state, TRUMP, 2);
  const trumpTwo = cardPower(c('S', '2'), state, TRUMP, 1);

  assert(attackerLevelTrump > attackerLevelOff, 'trump-suit attacker level sorts above off-suit');
  assert(attackerLevelOff > trumpAce, 'attacker level > trump ace');
  assert(jokerSmall > attackerLevelTrump, 'small joker > attacker level');
  assert(trumpTwo > bankerLevelTrump, 'trump 2 > banker level');
  assert(bankerLevelTrump > bankerLevelOff, 'trump-suit banker level > off-suit banker level');
});

test('inverted same-level hand 1: ownership decides top vs bottom', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 1,
    isKittyInvertedBanker: true,
    teams: {
      A: { level: '2', hasWonLevel2AsBanker: false },
      B: { level: '2', hasWonLevel2AsBanker: false },
    },
    trumpSuit: 'S',
  });

  eq(state.bankerLevel, '2');
  eq(state.attackerLevel, '2');

  const attackerTrump = cardPower(c('S', '2'), state, TRUMP, 2);
  const attackerOff = cardPower(c('H', '2'), state, TRUMP, 2);
  const bankerTrump = cardPower(c('S', '2'), state, TRUMP, 1);
  const bankerOff = cardPower(c('H', '2'), state, TRUMP, 1);

  assert(attackerTrump > 900, 'attacker level is top trump');
  assert(bankerTrump < 900, 'banker level is bottom trump');
  assert(attackerOff > 900, 'off-suit attacker level is top trump');
  assert(bankerOff < 900, 'off-suit banker level is bottom trump');
  assert(attackerOff > bankerTrump, 'attacker level beats banker level');
});

// ── 8. Revolution ────────────────────────────────────────────────────────────
function revolutionState() {
  const state = createHandState({
    phase: PHASES.REVOLUTION,
    isOpenBanker: false,
    bankerSeat: 1,
    teams: {
      A: { level: '5', hasWonLevel2AsBanker: true },
      B: { level: '5', hasWonLevel2AsBanker: true },
    },
    hands: {
      1: zeroPointHand(),
      2: zeroPointHand(),
      3: zeroPointHand(),
      4: zeroPointHand(),
    },
  });
  state.handNumber = 1;
  return state;
}

test('revolution: attacker with zero points + partner approval redeals from caller', () => {
  const state = revolutionState();
  callRevolution(state, 2);
  eq(state.revolution.pendingCallerSeat, 2);

  answerRevolution(state, 4, true);
  eq(state.phase, PHASES.DEALING, 'redeal restarts the timed deal');
  dealAll(state);
  eq(state.phase, PHASES.TRUMP_FLIP);
  eq(state.isOpenBanker, true);
  eq(state.dealerSeat, 2, 'redeal starts from caller');
  eq(state.handNumber, 2);
  eq(state.hands[1].length, 12);
  eq(state.hands[2].length, 12);
  eq(state.kitty.length, 6);
});

test('revolution: bankers cannot call, point-holding attackers cannot call', () => {
  const state = revolutionState();
  throws(() => callRevolution(state, 1), 'NOT_ATTACKER');

  const withPoints = revolutionState();
  withPoints.hands[2] = [...zeroPointHand().slice(0, 11), c('S', 'K')];
  throws(() => callRevolution(withPoints, 2), 'NOT_ZERO_POINTS');
});

test('revolution: decline keeps the hand and burns the attacker call', () => {
  const state = revolutionState();
  callRevolution(state, 2);
  answerRevolution(state, 4, false);
  eq(state.phase, PHASES.REVOLUTION);
  eq(state.revolution.pendingCallerSeat, null);
  eq(state.revolution.usedSeats.includes(2), true);
  throws(() => callRevolution(state, 2), 'REVOLUTION_USED');
});

// ── 9. Burying ───────────────────────────────────────────────────────────────
test('banker picks up 6 kitty cards and buries 6', () => {
  const deck = createDeck();
  const state = createHandState({
    phase: PHASES.REVOLUTION,
    isOpenBanker: false,
    bankerSeat: 1,
    teams: {
      A: { level: '5', hasWonLevel2AsBanker: true },
      B: { level: '5', hasWonLevel2AsBanker: true },
    },
    hands: { 1: deck.slice(0, 12), 2: deck.slice(18, 30), 3: deck.slice(30, 42), 4: deck.slice(42, 54) },
    kitty: deck.slice(12, 18),
  });

  beginBurying(state);
  eq(state.hands[1].length, 18, 'banker holds 18');
  eq(state.phase, PHASES.BURYING);

  const buryIds = state.hands[1].slice(0, 6).map((card) => card.id);
  buryKitty(state, 1, buryIds);
  eq(state.hands[1].length, 12, 'banker back to 12');
  eq(state.buriedCards.length, 6);
  eq(state.kitty.length, 0);
  eq(state.phase, PHASES.PLAYING);
  eq(state.trickLeaderSeat, 1);
});

test('bury rejects wrong count and non-banker', () => {
  const deck = createDeck();
  const state = createHandState({
    phase: PHASES.BURYING,
    isOpenBanker: false,
    bankerSeat: 1,
    teams: {
      A: { level: '5', hasWonLevel2AsBanker: true },
      B: { level: '5', hasWonLevel2AsBanker: true },
    },
    hands: { 1: deck.slice(0, 18), 2: [], 3: [], 4: [] },
  });

  throws(() => buryKitty(state, 1, deck.slice(0, 5).map((card) => card.id)), 'BURY_COUNT');
  throws(() => buryKitty(state, 2, deck.slice(0, 6).map((card) => card.id)), 'NOT_BANKER');
});

// ── 10. Single-card trick ────────────────────────────────────────────────────
test('single trick: trump beats led suit and points go to the winner', () => {
  const state = playingState({
    hands: {
      1: [c('H', 'A')],
      2: [c('S', '2')],
      3: [c('H', 'K')],
      4: [c('H', '4')],
    },
  });

  playCards(state, 1, ['H-A']);
  playCards(state, 4, ['H-4']);
  playCards(state, 3, ['H-K']);
  playCards(state, 2, ['S-2']);

  eq(state.lastTrick.winnerSeat, 2, 'trump wins');
  eq(state.lastTrick.winnerTeam, 'B');
  eq(state.lastTrick.points, 10, 'king points');
  eq(state.capturedPoints.B, 10);
  eq(state.phase, PHASES.HAND_COMPLETE, 'hand auto-scored');
});

test('single trick: follow suit is enforced', () => {
  const state = playingState({
    hands: {
      1: [c('H', 'A')],
      2: [c('H', '2')],
      3: [c('H', '3')],
      4: [c('H', '4'), c('S', '2')],
    },
  });

  playCards(state, 1, ['H-A']);
  throws(() => playCards(state, 4, ['S-2']), 'MUST_FOLLOW_SUIT');
});

// ── 11. Multi-card throw ─────────────────────────────────────────────────────
test('throw: valid lead wins when no follower is void with trumps', () => {
  const state = playingState({
    hands: {
      1: [c('H', '10'), c('H', '6')],
      2: [c('C', '7'), c('C', '8')],
      3: [c('D', '2'), c('D', '3')],
      4: [c('C', '2'), c('C', '3')],
    },
  });

  playCards(state, 1, ['H-10', 'H-6']);
  playCards(state, 4, ['C-2', 'C-3']);
  playCards(state, 3, ['D-2', 'D-3']);
  playCards(state, 2, ['C-7', 'C-8']);

  eq(state.lastTrick.winnerSeat, 1, 'leader wins');
  eq(state.lastTrick.points, 10, '10 of hearts');
});

test('throw fault: lowest card only, other cards returned, team drops a level', () => {
  const state = playingState({
    hands: {
      1: [c('H', 'Q'), c('H', '10')],
      2: [c('C', '5')],
      3: [c('D', '2')],
      4: [c('H', 'K'), c('C', '2')],
    },
  });

  playCards(state, 1, ['H-Q', 'H-10']);

  eq(state.playedCards.length, 1);
  eq(state.playedCards[0].faulted, true);
  deepEq(state.playedCards[0].cards.map((card) => card.id), ['H-10']);
  eq(state.hands[1].some((card) => card.id === 'H-Q'), true, 'high card returned');
  eq(state.hands[1].some((card) => card.id === 'H-10'), false, 'low card played');
  eq(state.teams.A.level, '4', 'leader team dropped');
  eq(state.lastFault.seat, 1);
  eq(state.lastFault.teamLevelAfter, '4');
  eq(state.lastFault.attemptedCards.length, 2, 'attempted throw preserved');
  eq(state.lastFault.attemptedCards[0].id, 'H-Q');
  eq(state.lastFault.id, state.version, 'fault id matches the new version');
  eq(state.handLevel, '5', 'hand level frozen');
});

test('throw: void follower playing N trumps wins the throw', () => {
  const state = playingState({
    hands: {
      1: [c('H', '10'), c('H', '9')],
      2: [c('D', '2'), c('D', '3')],
      3: [c('C', '2'), c('C', '3')],
      4: [c('S', '3'), c('S', '4')],
    },
  });

  playCards(state, 1, ['H-10', 'H-9']);
  playCards(state, 4, ['S-3', 'S-4']);
  playCards(state, 3, ['C-2', 'C-3']);
  playCards(state, 2, ['D-2', 'D-3']);

  eq(state.lastTrick.winnerSeat, 4, 'trump ruff wins');
  eq(state.lastTrick.winnerTeam, 'B');
  eq(state.lastTrick.points, 10);
  eq(state.lastTrick.plays.length, 4, 'seat-grouped trick plays stored');
  eq(state.lastTrick.plays[0].cards.length, 2, 'throw lead keeps both cards');
  eq(state.trickHistory.length, 1, 'trick history recorded');
  eq(state.trickHistory[0].trickNumber, 1);
  eq(state.trickHistory[0].winnerSeat, 4);
  eq(state.trickHistory[0].points, 10);
  eq(state.trickHistory[0].attackerTotalAfter, 10);
  eq(state.trickHistory[0].plays.length, 4);
});

// ── 12. Bombs ────────────────────────────────────────────────────────────────
test('bomb: 4-J beats 4-7', () => {
  const state = playingState({
    hands: {
      1: [c('S', '7'), c('H', '7'), c('D', '7'), c('C', '7')],
      2: [c('S', '8'), c('H', '9'), c('D', '10'), c('C', 'J')],
      3: [c('S', '2'), c('H', '3'), c('D', '4'), c('C', '6')],
      4: [c('S', 'J'), c('H', 'J'), c('D', 'J'), c('C', 'J')],
    },
  });

  playCards(state, 1, ['S-7', 'H-7', 'D-7', 'C-7']);
  playCards(state, 4, ['S-J', 'H-J', 'D-J', 'C-J']);
  playCards(state, 3, ['S-2', 'H-3', 'D-4', 'C-6']);
  playCards(state, 2, ['S-8', 'H-9', 'D-10', 'C-J']);

  eq(state.lastTrick.winnerSeat, 4, 'higher bomb wins');
  eq(state.lastTrick.winnerTeam, 'B');
});

test('bomb follow: void suit may be substituted', () => {
  const state = playingState({
    hands: {
      1: [c('S', '7'), c('H', '7'), c('D', '7'), c('C', '7')],
      2: [c('S', '8'), c('H', '9'), c('D', '10'), c('C', 'J')],
      3: [c('D', '2'), c('C', '2'), c('S', '2'), c('S', '4')],
      4: [c('S', '9'), c('H', '4'), c('D', '5'), c('C', '6')],
    },
  });

  playCards(state, 1, ['S-7', 'H-7', 'D-7', 'C-7']);
  playCards(state, 4, ['S-9', 'H-4', 'D-5', 'C-6']);
  playCards(state, 3, ['D-2', 'C-2', 'S-2', 'S-4']);

  eq(state.playedCards[2].seat, 3, 'substitution accepted');
  eq(state.playedCards[2].cards.length, 4);
});

test('bomb follow: missing a required suit is rejected', () => {
  const state = playingState({
    hands: {
      1: [c('S', '7'), c('H', '7'), c('D', '7'), c('C', '7')],
      2: [c('S', '8'), c('H', '9'), c('D', '10'), c('C', 'J')],
      3: [c('H', '2'), c('D', '2'), c('C', '2'), c('S', '2'), c('S', '4')],
      4: [c('S', '9'), c('H', '4'), c('D', '5'), c('C', '6')],
    },
  });

  playCards(state, 1, ['S-7', 'H-7', 'D-7', 'C-7']);
  playCards(state, 4, ['S-9', 'H-4', 'D-5', 'C-6']);
  throws(() => playCards(state, 3, ['D-2', 'C-2', 'S-2', 'S-4']), 'BOMB_FOLLOW_PATTERN');
});

test('bomb: active level rank cannot form a bomb', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 1,
    teams: {
      A: { level: '5', hasWonLevel2AsBanker: true },
      B: { level: '7', hasWonLevel2AsBanker: true },
    },
    trumpSuit: 'S',
  });

  eq(isBomb([c('S', '5'), c('H', '5'), c('D', '5'), c('C', '5')], state), false);
  eq(isBomb([c('S', '7'), c('H', '7'), c('D', '7'), c('C', '7')], state), true);
});

test('bomb: inverted mode excludes both active level ranks', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 1,
    isKittyInvertedBanker: true,
    teams: {
      A: { level: '3', hasWonLevel2AsBanker: true },
      B: { level: '5', hasWonLevel2AsBanker: true },
    },
    trumpSuit: 'S',
  });

  eq(isBomb([c('S', '3'), c('H', '3'), c('D', '3'), c('C', '3')], state), false);
  eq(isBomb([c('S', '5'), c('H', '5'), c('D', '5'), c('C', '5')], state), false);
  eq(isBomb([c('S', '6'), c('H', '6'), c('D', '6'), c('C', '6')], state), true);
});

// ── 13. Scoring matrix (14 cells) ────────────────────────────────────────────
test('score matrix covers all 14 cells', () => {
  const cases = [
    [0, true, false, 0],
    [0, false, true, 5],
    [5, true, false, 0],
    [5, false, true, 1],
    [35, true, false, 0],
    [35, false, true, 1],
    [40, true, false, 1],
    [40, false, false, 0],
    [55, true, false, 1],
    [55, false, false, 0],
    [60, true, false, 2],
    [60, false, false, 1],
    [75, true, false, 2],
    [75, false, false, 1],
    [80, true, false, 3],
    [85, false, false, 2],
    [90, true, false, 4],
    [95, false, false, 3],
    [100, true, false, 5],
    [100, false, false, 4],
  ];

  for (const [points, wonLastTrick, bankerStays, delta] of cases) {
    const band = computeScoreBand(points, wonLastTrick);
    eq(band.bankerStays, bankerStays, `points ${points} won=${wonLastTrick} bankerStays`);
    eq(band.delta, delta, `points ${points} won=${wonLastTrick} delta`);
  }
});

// ── 14. scoreHand: bonus, rotation, must-play 2 ─────────────────────────────
function scoringState({ capturedB = 0, capturedA = 0, winnerTeam = 'B', bankerSeat = 1, levelA = '5', levelB = '5', flagA = true, flagB = true }) {
  return createHandState({
    phase: PHASES.SCORING,
    isOpenBanker: false,
    bankerSeat,
    teams: {
      A: { level: levelA, hasWonLevel2AsBanker: flagA },
      B: { level: levelB, hasWonLevel2AsBanker: flagB },
    },
    capturedPoints: { A: capturedA, B: capturedB },
    buriedCards: [c('H', '5')],
    lastTrick: { winnerSeat: winnerTeam === 'B' ? 3 : 1, winnerTeam, points: 0, cards: [] },
  });
}

test('摳底: buried points are added before the band lookup', () => {
  const state = scoringState({ capturedB: 35, winnerTeam: 'B' });
  const result = scoreHand(state);

  eq(result.capturedPoints, 35);
  eq(result.buriedBonus, 5);
  eq(result.totalPoints, 40);
  eq(result.bankerStays, false);
  eq(result.delta, 1);
  eq(result.newBankerSeat, 4, 'anti-clockwise from banker 1');
  eq(state.teams.B.level, '6');
});

test('摳底: buried points are ignored when attackers lose the last trick', () => {
  const state = scoringState({ capturedB: 35, winnerTeam: 'A' });
  const result = scoreHand(state);

  eq(result.buriedBonus, 0);
  eq(result.totalPoints, 35);
  eq(result.bankerStays, true);
  eq(result.delta, 1);
  eq(result.newBankerSeat, 1);
  eq(state.teams.A.level, '6');
});

test('banker stays on 0 attacker points', () => {
  const state = scoringState({ capturedB: 0, winnerTeam: 'A' });
  const result = scoreHand(state);
  eq(result.bankerStays, true);
  eq(result.delta, 5);
  eq(state.teams.A.level, '10', '5 -> 10 (+5)');
  eq(result.newBankerSeat, 1);
});

test('must-play 2: taking banker at 2 cannot advance', () => {
  const state = scoringState({
    capturedB: 60,
    winnerTeam: 'B',
    levelA: '2',
    levelB: '2',
    flagA: false,
    flagB: false,
  });
  const result = scoreHand(state);

  eq(result.bankerStays, false);
  eq(result.delta, 2);
  eq(result.appliedDelta, 0, 'clamped at 2');
  eq(state.teams.B.level, '2');
  eq(result.newBankerSeat, 4);
});

test('must-play 2: defending at 2 earns the flag and advances', () => {
  const state = scoringState({
    capturedB: 0,
    winnerTeam: 'A',
    levelA: '2',
    levelB: '2',
    flagA: false,
    flagB: false,
  });
  const result = scoreHand(state);

  eq(result.bankerStays, true);
  eq(result.delta, 5);
  eq(state.teams.A.level, '7');
  eq(state.teams.A.hasWonLevel2AsBanker, true);
});

test('match win at level A requires defending as Host starting at A', () => {
  // 1. Attackers (Team B) at Level A scoring >= 40 only seize Hostship, do NOT win match
  const attackerWin = scoringState({ capturedB: 40, winnerTeam: 'B', levelB: 'A', flagB: true });
  const r1 = scoreHand(attackerWin);
  eq(r1.wonMatch, false, 'attackers cannot win on Level A');
  eq(attackerWin.phase, PHASES.HAND_COMPLETE);
  eq(attackerWin.teams.B.level, 'A');
  eq(r1.newBankerSeat, 4, 'Team B takes Hostship');

  // 2. Defending Host starting at K with non-zero attacker pts (+1 to A) does NOT win yet
  const fromK = scoringState({ capturedB: 20, winnerTeam: 'A', levelA: 'K', flagA: true });
  const r2 = scoreHand(fromK);
  eq(r2.wonMatch, false, 'non-shutout defense from K to A does not win match yet');
  eq(fromK.phase, PHASES.HAND_COMPLETE);
  eq(fromK.teams.A.level, 'A');

  // 3. Defending Host starting at A and defending (< 40 pts) wins the match
  const hostWin = scoringState({ capturedB: 35, winnerTeam: 'A', levelA: 'A', flagA: true });
  const r3 = scoreHand(hostWin);
  eq(r3.wonMatch, true);
  eq(r3.matchWinner, 'A');
  eq(hostWin.phase, PHASES.MATCH_OVER);
  eq(hostWin.matchWinner, 'A');
  eq(hostWin.nextHand, null);
});

// ── 15. Hand lifecycle ───────────────────────────────────────────────────────
test('startHand queues the timed deal and dealAll reaches 12/12/12/12 + 6 kitty', () => {
  const deck = createDeck();
  const state = createMatch();
  startHand(state, { deck, dealerSeat: 1 });

  eq(state.phase, PHASES.DEALING, 'starts in DEALING');
  eq(state.isOpenBanker, true);
  eq(state.dealtCount, 0);
  eq(state.trickHistory.length, 0);
  eq(state.hands[1].length, 0);
  eq(state.kitty.length, 6);

  dealAll(state);
  eq(state.phase, PHASES.TRUMP_FLIP);
  eq(state.dealtCount, 48);
  eq(typeof state.flipDeadlineAt, 'number', 'flip deadline armed after dealing');
  eq(state.flipDeadlineAt > state.lastDealAt, true, 'deadline is in the future of the last deal');
  eq(state.hands[1].length, 12);
  eq(state.hands[2].length, 12);
  eq(state.hands[3].length, 12);
  eq(state.hands[4].length, 12);
  eq(state.kitty.length, 6);
  eq(state.hands[1].some((card) => card.id === deck[0].id), true, 'dealer got first card');
  deepEq(state.kitty.map((card) => card.id), deck.slice(48).map((card) => card.id), 'kitty order');
});

test('a single-card hand ends in SCORING after the fourth play', () => {
  const state = playingState({
    hands: {
      1: [c('H', '2')],
      2: [c('H', '3')],
      3: [c('H', '4')],
      4: [c('H', '6')],
    },
  });

  playCards(state, 1, ['H-2']);
  playCards(state, 4, ['H-6']);
  playCards(state, 3, ['H-4']);
  playCards(state, 2, ['H-3']);

  eq(state.phase, PHASES.HAND_COMPLETE);
  eq(state.lastTrick.winnerSeat, 4, 'highest led-suit card wins');
  eq(Boolean(state.scoreResult), true, 'scoreResult computed automatically');
});

// ── 15. Deterministic kitty reveal, flip window, kitty trumps, score controller ──
test('kitty reveal advances deterministically and completes', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 1,
    teams: {
      A: { level: '7', hasWonLevel2AsBanker: true },
      B: { level: '5', hasWonLevel2AsBanker: true },
    },
    kitty: [c('D', '4'), c('H', '7'), c('S', 'A'), c('C', '9'), c('S', '3'), c('H', '6')],
  });

  resolveNoFlip(state);
  eq(state.phase, PHASES.KITTY_REVEAL);
  eq(state.kittyRevealIndex, 0);
  eq(state.kittyRevealDone, false);
  eq(state.kittyReveal.cards.length, 2, 'prefix through H7');

  revealNextKittyCard(state);
  eq(state.phase, PHASES.KITTY_REVEAL);
  eq(state.kittyRevealIndex, 1);
  eq(state.kittyRevealDone, false);

  revealNextKittyCard(state);
  eq(state.phase !== PHASES.KITTY_REVEAL, true);
  eq(state.kittyRevealDone, true);
});

test('kitty reveal keeps the full prefix through a deciding card at index 2', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 1,
    teams: { A: { level: '7' }, B: { level: '5' } },
    kitty: [c('D', '4'), c('S', '9'), c('H', '7'), c('S', 'A'), c('C', '3'), c('D', '6')],
  });

  resolveNoFlip(state);
  eq(state.phase, PHASES.KITTY_REVEAL);
  eq(state.kittyReveal.cards.length, 3, 'all cards 0..2 are in the prefix');
  eq(state.kittyReveal.decidingCardId, 'H-7');
  eq(state.kittyRevealIndex, 0);

  revealNextKittyCard(state);
  eq(state.kittyRevealIndex, 1);
  revealNextKittyCard(state);
  eq(state.kittyRevealIndex, 2);
  eq(state.phase, PHASES.KITTY_REVEAL, 'still holding deciding card');
  revealNextKittyCard(state);
  eq(state.phase !== PHASES.KITTY_REVEAL, true);
});

test('kitty reveal falls back to the first card when no non-joker is present', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 1,
    teams: { A: { level: '7' }, B: { level: '5' } },
    kitty: [
      makeCard('JOKER', 'JOKER_BIG'),
      makeCard('JOKER', 'JOKER_SMALL'),
    ],
  });

  resolveNoFlip(state);
  eq(state.phase, PHASES.KITTY_REVEAL);
  eq(state.kittyReveal.cards.length, 2, 'reveals all kitty cards when no level card exists');
  eq(state.kittyReveal.decidingCardId, state.kittyReveal.cards[0].id);
});

test('kitty reveal shows all 6 cards when no level card is present', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 1,
    teams: { A: { level: '7' }, B: { level: '5' } },
    kitty: [c('D', '4'), c('S', '9'), c('H', '10'), c('S', 'A'), c('C', '3'), c('D', '6')],
  });

  resolveNoFlip(state);
  eq(state.phase, PHASES.KITTY_REVEAL);
  eq(state.kittyReveal.cards.length, 6, 'all 6 cards must be shown when no 7 is in kitty');
  eq(state.kittyReveal.decidingCardId, 'S-A', 'highest card S-A still decides trump');
  eq(state.trumpSuit, 'S');
});

test('kitty reveal is held while paused', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 1,
    teams: { A: { level: '7' }, B: { level: '5' } },
    kitty: [c('H', '7'), c('S', 'A'), c('C', '9')],
    pause: { active: true, bySeat: 1, byName: 'A', message: '' },
  });
  resolveNoFlip(state);
  eq(state.phase, PHASES.KITTY_REVEAL);
  const before = state.kittyRevealIndex;
  revealNextKittyCard(state);
  eq(state.kittyRevealIndex, before);
});

test('dealing the final card enters TRUMP_FLIP with a 10s window', () => {
  const state = startHand(createMatch(), { dealerSeat: 1, isOpenBanker: true });
  while (state.dealtCount < 48) dealNextCard(state);
  eq(state.phase, PHASES.TRUMP_FLIP);
  assert(state.flipDeadlineAt > Date.now(), 'flip deadline is in the future');
});

test('kitty trump ranking: exact level-suit high, banker level low, attacker level normal', () => {
  const state = createHandState({
    isOpenBanker: false,
    bankerSeat: 1,
    trumpSuit: 'S',
    handLevel: '7',
    trumpMethod: 'kitty',
    teams: { A: { level: '7' }, B: { level: '7' } },
  });

  const exactBanker = cardPower(c('S', '7'), state, TRUMP, 1);
  const exactAttacker = cardPower(c('S', '7'), state, TRUMP, 2);
  const bankerOff = cardPower(c('H', '7'), state, TRUMP, 1);
  const attackerOff = cardPower(c('H', '7'), state, TRUMP, 2);
  const trumpAce = cardPower(c('S', 'A'), state, TRUMP, 1);
  const trumpTwo = cardPower(c('S', '2'), state, TRUMP, 1);
  const smallJoker = cardPower(c('JOKER', 'JOKER_SMALL'), state, TRUMP, 1);

  eq(exactBanker, 980);
  eq(exactAttacker, 980);
  eq(bankerOff, 890);
  eq(attackerOff, 970);
  assert(trumpAce > bankerOff, 'banker off-suit level is below trump 2');
  assert(trumpTwo > bankerOff, 'banker off-suit level is below trump 2');
  assert(attackerOff > trumpAce, 'attacker off-suit level stays above trump A');
  assert(exactBanker > attackerOff, 'exact level suit beats off-suit attacker level');
  assert(smallJoker > exactBanker, 'jokers stay above level cards');
  eq(cardPower(c('S', '7'), { ...state, isKittyInvertedBanker: true }, TRUMP, 1), 980);
  eq(cardPower(c('H', '7'), { ...state, isKittyInvertedBanker: true }, TRUMP, 1), 890);
});

test('kitty trump ties keep the first played exact level card', () => {
  const state = createHandState({
    phase: PHASES.PLAYING,
    activeSeat: 1,
    trickLeaderSeat: 1,
    isOpenBanker: false,
    bankerSeat: 1,
    trumpSuit: 'S',
    handLevel: '7',
    trumpMethod: 'kitty',
    teams: { A: { level: '7' }, B: { level: '7' } },
    hands: {
      1: [{ ...c('S', '7'), id: 's7-1' }],
      2: [{ ...c('S', '7'), id: 's7-2' }],
      3: [{ ...c('S', '7'), id: 's7-3' }],
      4: [{ ...c('S', '7'), id: 's7-4' }],
    },
  });

  playCards(state, 1, ['s7-1']);
  playCards(state, nextSeat(1), ['s7-' + nextSeat(1)]);
  const third = nextSeat(nextSeat(1));
  playCards(state, third, ['s7-' + third]);
  const fourth = nextSeat(third);
  playCards(state, fourth, ['s7-' + fourth]);

  eq(state.phase, PHASES.HAND_COMPLETE);
  eq(state.lastTrick.winnerSeat, 1, 'first exact level card wins the tie');
});

test('scoreHand rejects non-final-trick winners when seat is supplied', () => {
  const state = scoringState({ capturedB: 35, winnerTeam: 'B' });
  throws(() => scoreHand(state, 2), 'NOT_SCORE_CONTROLLER');

  const allowed = scoringState({ capturedB: 35, winnerTeam: 'B' });
  const result = scoreHand(allowed, 3);
  eq(result.totalPoints, 40);
});

test('markReadyForNextRound collects ready players and auto-starts when all ready', () => {
  const state = scoringState({ capturedB: 35, winnerTeam: 'A' });
  state.players = [
    { user_id: 'u1', seat_number: 1 },
    { user_id: 'u2', seat_number: 2 },
    { user_id: 'u3', seat_number: 3 },
    { user_id: 'u4', seat_number: 4 },
  ];
  scoreHand(state);
  eq(state.phase, PHASES.HAND_COMPLETE);
  deepEq(state.readyNextRoundPlayers, []);

  markReadyForNextRound(state, 'u1');
  markReadyForNextRound(state, 'u1'); // idempotent
  markReadyForNextRound(state, 'u2');
  markReadyForNextRound(state, 'u3');
  eq(state.readyNextRoundPlayers.length, 3);
  eq(state.phase, PHASES.HAND_COMPLETE);

  markReadyForNextRound(state, 'u4');
  eq(state.phase, PHASES.DEALING, '4th ready auto-starts next hand');
  deepEq(state.readyNextRoundPlayers, []);
});

// ── 16. Host Rank 10+ shutout win & Rank 2 skip-tricks vote ──────────────────
test('defending host at rank 10+ wins match immediately on 0 attacker points', () => {
  for (const rank of ['10', 'J', 'Q', 'K', 'A']) {
    const state = scoringState({
      levelA: rank,
      levelB: '5',
      capturedB: 0,
      winnerTeam: 'A',
    });
    const res = scoreHand(state);
    eq(res.wonMatch, true, `host at ${rank} with 0 attacker pts wins match`);
    eq(state.phase, PHASES.MATCH_OVER, `phase is MATCH_OVER for host rank ${rank}`);
    eq(state.matchWinner, 'A', `team A wins match at host rank ${rank}`);
  }
});

test('defending host at rank 9 with 0 attacker points advances to A without winning match', () => {
  const state = scoringState({
    levelA: '9',
    levelB: '5',
    capturedB: 0,
    winnerTeam: 'A',
  });
  const res = scoreHand(state);
  eq(res.wonMatch, false, 'host at 9 does not win match immediately');
  eq(state.phase, PHASES.HAND_COMPLETE, 'continues to next hand');
  eq(state.teams.A.level, 'A', 'advances +5 from 9 to A');
  eq(state.matchWinner, null);
});

test('attackers at rank 10+ scoring high advance up to A without winning match', () => {
  const state = scoringState({
    levelA: '5',
    levelB: '10',
    capturedB: 95,
    buried: [c('H', '5')],
    winnerTeam: 'B',
  });
  const res = scoreHand(state);
  eq(res.totalPoints, 100);
  eq(res.bankerStays, false, 'attackers take hostship');
  eq(res.wonMatch, false, 'attackers never win match directly');
  eq(state.phase, PHASES.HAND_COMPLETE);
  eq(state.teams.B.level, 'A', 'attackers cap at A');
});

test('rank 2 skip-tricks vote: unanimous agree settles cleanly and is idempotent', () => {
  const state = createHandState({
    phase: PHASES.PLAYING,
    bankerSeat: 1,
    bankerTeam: 'A',
    trumpSuit: 'S',
    handLevel: '5',
    teams: {
      A: { level: '5', hasWonLevel2AsBanker: true },
      B: { level: '2', hasWonLevel2AsBanker: false },
    },
    capturedPoints: { A: 0, B: 35 },
    buriedCards: [c('H', 'K'), c('D', '10')], // 20 pts buried must NOT be added on skip
    hands: {
      1: [c('H', 'A')],
      2: [c('S', '2')],
      3: [c('C', '3')],
      4: [c('D', '4')],
    },
    players: [
      { user_id: 'u1', seat_number: 1 },
      { user_id: 'u2', seat_number: 2 },
      { user_id: 'u3', seat_number: 3 },
      { user_id: 'u4', seat_number: 4 },
    ],
  });

  eq(canOfferSkipRemainingTricks(state), false, 'not offered below 40 pts');
  state.capturedPoints.B = 45;
  eq(canOfferSkipRemainingTricks(state), true, 'offered when rank 2 attackers reach 40+ pts');

  voteSkipRemainingTricks(state, 'u1', 'agree');
  voteSkipRemainingTricks(state, 'u2', 'agree');
  voteSkipRemainingTricks(state, 'u3', 'agree');
  eq(state.phase, PHASES.PLAYING, '3/4 votes stays in PLAYING');

  voteSkipRemainingTricks(state, 'u4', 'agree');
  eq(state.phase, PHASES.HAND_COMPLETE, '4/4 unanimous agree settles immediately');
  eq(state.scoreResult.totalPoints, 45, 'uses current attacker points');
  eq(state.scoreResult.buriedBonus, 0, 'no buried bonus when skipping remaining tricks');
  eq(state.scoreResult.bankerStays, false, 'hostship transfers to attackers');
  eq(state.teams.B.level, '2', 'rank 2 attackers stay at 2');
  eq(state.handResults.length, 1);

  // Idempotency: duplicate tap after settlement does not double-settle
  const versionAfter = state.version;
  voteSkipRemainingTricks(state, 'u4', 'agree');
  eq(state.handResults.length, 1, 'no duplicate handResult');
  eq(state.version, versionAfter, 'version unchanged on duplicate call');
});

test('rank 2 skip-tricks vote: single decline dismisses prompt for rest of round', () => {
  const state = createHandState({
    phase: PHASES.PLAYING,
    bankerSeat: 1,
    bankerTeam: 'A',
    trumpSuit: 'S',
    handLevel: '5',
    teams: {
      A: { level: '5', hasWonLevel2AsBanker: true },
      B: { level: '2', hasWonLevel2AsBanker: false },
    },
    capturedPoints: { A: 0, B: 40 },
    hands: { 1: [c('H', 'A')], 2: [c('S', '2')], 3: [c('C', '3')], 4: [c('D', '4')] },
    players: [
      { user_id: 'u1', seat_number: 1 },
      { user_id: 'u2', seat_number: 2 },
      { user_id: 'u3', seat_number: 3 },
      { user_id: 'u4', seat_number: 4 },
    ],
  });

  eq(canOfferSkipRemainingTricks(state), true);
  voteSkipRemainingTricks(state, 'u1', 'agree');
  voteSkipRemainingTricks(state, 'u2', 'decline');

  eq(state.phase, PHASES.PLAYING, 'remains in PLAYING');
  eq(state.skipPromptDismissed, true, 'prompt dismissed for rest of round');
  eq(canOfferSkipRemainingTricks(state), false, 'no longer offered this round');
});

// ── summary ──────────────────────────────────────────────────────────────────
console.log(`\n${passed} passed, ${failures.length} failed\n`);
if (failures.length > 0) {
  for (const failure of failures) {
    console.log(`FAILED: ${failure.name}\n  ${failure.message}\n`);
  }
  process.exitCode = 1;
}
