// src/core/engines/fortyScoresEngine.js
// Pure rules engine for 四十分 (40 Scores) — 4 players, fixed 2v2, 54 cards.
// No React Native / Supabase dependencies. Node-testable ES module.

import { ensureSeatNotPaused, isSeatPaused } from '../gamePause.js';

export const SUITS = ['S', 'H', 'D', 'C'];
export const SUIT_SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const LEVEL_ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const JOKER_BIG = 'JOKER_BIG';
export const JOKER_SMALL = 'JOKER_SMALL';
export const TRUMP = 'TRUMP';

export const TEAM_A_SEATS = [1, 3];
export const TEAM_B_SEATS = [2, 4];

export const PHASES = {
  DEALING_READY: 'DEALING_READY',
  DEALING: 'DEALING',
  TRUMP_FLIP: 'TRUMP_FLIP',
  KITTY_REVEAL: 'KITTY_REVEAL',
  REVOLUTION: 'REVOLUTION',
  BURYING: 'BURYING',
  PLAYING: 'PLAYING',
  SCORING: 'SCORING',
  HAND_COMPLETE: 'HAND_COMPLETE',
  MATCH_OVER: 'MATCH_OVER',
};

const RANK_VALUES = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8,
  '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14,
};

const SUIT_SORT_ORDER = { S: 1, H: 2, D: 3, C: 4, JOKER: 5 };

// ─────────────────────────────────────────────────────────────────────────────
// Errors
// ─────────────────────────────────────────────────────────────────────────────

function fail(code, message) {
  const err = new Error(`${code}: ${message}`);
  err.code = code;
  return err;
}

function ensurePhase(state, phase) {
  if (!state || state.phase !== phase) {
    throw fail('WRONG_PHASE', `expected ${phase}, got ${state && state.phase}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Cards
// ─────────────────────────────────────────────────────────────────────────────

export function rankValue(rank) {
  if (rank === JOKER_BIG) return 16;
  if (rank === JOKER_SMALL) return 15;
  const value = RANK_VALUES[rank];
  if (!value) throw fail('BAD_RANK', String(rank));
  return value;
}

export function isJoker(card) {
  return card.suit === 'JOKER';
}

export function isPointCard(card) {
  return card.rank === '5' || card.rank === '10' || card.rank === 'K';
}

export function pointsOfCards(cards = []) {
  return cards.reduce((sum, card) => sum + (card.points || 0), 0);
}

export function makeCard(suit, rank) {
  if (suit === 'JOKER') {
    if (rank !== JOKER_BIG && rank !== JOKER_SMALL) {
      throw fail('BAD_CARD', `${suit}/${rank}`);
    }
    return {
      id: rank,
      suit: 'JOKER',
      rank,
      value: rank === JOKER_BIG ? 16 : 15,
      points: 0,
      revealed: false,
    };
  }
  if (!SUITS.includes(suit)) throw fail('BAD_SUIT', String(suit));
  const value = rankValue(rank);
  return {
    id: `${suit}-${rank}`,
    suit,
    rank,
    value,
    points: rank === '5' ? 5 : (rank === '10' || rank === 'K' ? 10 : 0),
    revealed: false,
  };
}

export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of LEVEL_ORDER) deck.push(makeCard(suit, rank));
  }
  deck.push(makeCard('JOKER', JOKER_BIG));
  deck.push(makeCard('JOKER', JOKER_SMALL));
  return deck;
}

export function shuffleDeck(deck, rng = Math.random) {
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function sortHand(hand = [], trumpSuit = null, handLevel = null) {
  if (!trumpSuit && !handLevel) {
    return [...hand].sort((a, b) => {
      const suitA = SUIT_SORT_ORDER[a.suit] ?? 9;
      const suitB = SUIT_SORT_ORDER[b.suit] ?? 9;
      if (suitA !== suitB) return suitA - suitB;
      return b.value - a.value;
    });
  }

  const suitRank = { S: 1, H: 2, D: 3, C: 4 };
  const score = (card) => {
    if (card.rank === JOKER_BIG) return 900000;
    if (card.rank === JOKER_SMALL) return 899999;
    if (handLevel && card.rank === handLevel) {
      if (trumpSuit && card.suit === trumpSuit) return 800000;
      return 700000 + (4 - (suitRank[card.suit] || 0));
    }
    if (trumpSuit && card.suit === trumpSuit) return 600000 + card.value;
    return 100000 * (5 - (suitRank[card.suit] || 0)) + card.value;
  };

  return [...hand].sort((a, b) => score(b) - score(a));
}

// ─────────────────────────────────────────────────────────────────────────────
// Seats, teams, levels
// ─────────────────────────────────────────────────────────────────────────────

// Anti-clockwise: 1 -> 4 -> 3 -> 2 -> 1
export function nextSeat(seat) {
  return ((seat - 2 + 4) % 4) + 1;
}

export function partnerSeat(seat) {
  return ((seat + 1) % 4) + 1;
}

export function teamOfSeat(seat) {
  return seat % 2 === 1 ? 'A' : 'B';
}

export function otherTeam(team) {
  return team === 'A' ? 'B' : 'A';
}

export function dealOrder(dealerSeat) {
  const order = [dealerSeat];
  for (let i = 0; i < 3; i += 1) order.push(nextSeat(order[order.length - 1]));
  return order;
}

export function levelIndex(level) {
  const idx = LEVEL_ORDER.indexOf(level);
  if (idx === -1) throw fail('BAD_LEVEL', String(level));
  return idx;
}

export function defaultTeams() {
  return {
    A: { level: '2', hasWonLevel2AsBanker: false },
    B: { level: '2', hasWonLevel2AsBanker: false },
  };
}

/**
 * Applies a level delta to one team.
 * Rules:
 *  - delta < 0 clamps at '2'.
 *  - A team that TAKES banker while at '2' without hasWonLevel2AsBanker stays at '2' (+0).
 *  - A team that DEFENDS as banker at '2' with delta >= 1 earns the flag and advances.
 *  - At 'A', delta >= 1 wins the match; otherwise delta advances and clamps at 'A'.
 */
export function applyLevelDelta(teamState, delta, isDefending = false) {
  const before = teamState.level;
  let level = before;
  let hasWonLevel2AsBanker = Boolean(teamState.hasWonLevel2AsBanker);
  let wonMatch = false;
  let appliedDelta = 0;

  if (delta < 0) {
    const targetIndex = Math.max(0, levelIndex(before) + delta);
    level = LEVEL_ORDER[targetIndex];
    appliedDelta = targetIndex - levelIndex(before);
  } else if (delta > 0) {
    if (before === 'A') {
      if (isDefending) {
        wonMatch = true;
        appliedDelta = delta;
      } else {
        // Attackers cannot win the match on Level A; they only capture Hostship at A.
        level = 'A';
        wonMatch = false;
        appliedDelta = 0;
      }
    } else if (before === '2' && !hasWonLevel2AsBanker && !isDefending) {
      // Must-play 2: attackers cannot leave 2 until it has been defended once.
      appliedDelta = 0;
    } else {
      if (before === '2' && isDefending) hasWonLevel2AsBanker = true;
      const startIndex = levelIndex(before);
      const targetIndex = Math.min(LEVEL_ORDER.length - 1, startIndex + delta);
      level = LEVEL_ORDER[targetIndex];
      appliedDelta = targetIndex - startIndex;
    }
  }

  return { level, hasWonLevel2AsBanker, wonMatch, appliedDelta };
}

export function dropTeamLevel(state, teamKey) {
  const team = state.teams[teamKey];
  const idx = Math.max(0, levelIndex(team.level) - 1);
  team.level = LEVEL_ORDER[idx];
  return team.level;
}

// ─────────────────────────────────────────────────────────────────────────────
// Trump / effective suit / power
// ─────────────────────────────────────────────────────────────────────────────

export function activeLevelRanks(state) {
  if (state.isKittyInvertedBanker) {
    return [state.bankerLevel, state.attackerLevel];
  }
  return [state.handLevel];
}

export function isActiveLevelRank(rank, state) {
  return activeLevelRanks(state).includes(rank);
}

export function effectiveSuit(card, state, seat) {
  if (isJoker(card)) return TRUMP;
  if (state.isKittyInvertedBanker) {
    if (card.rank === state.bankerLevel || card.rank === state.attackerLevel) return TRUMP;
  } else if (state.handLevel && card.rank === state.handLevel) {
    return TRUMP;
  }
  if (state.trumpSuit && card.suit === state.trumpSuit) return TRUMP;
  return card.suit;
}

/**
 * Power ordering.
 * Standard: BIG > SMALL > trump level > off-suit level > trump A..2 > led suit A..2.
 * Inverted (Open-Banker kitty fallback):
 *   BIG > SMALL > attacker level (top trump) > trump A..2 > banker level (bottom trump) > led suit.
 *   When bankerLevel === attackerLevel, the player's team decides top vs bottom.
 */
export function cardPower(card, state, ledSuit, seat) {
  if (card.rank === JOKER_BIG) return 1000;
  if (card.rank === JOKER_SMALL) return 990;

  if (state.trumpMethod === 'kitty' && state.handLevel && card.rank === state.handLevel) {
    if (card.suit === state.trumpSuit) return 980;
    return teamOfSeat(seat) === state.bankerTeam ? 890 : 970;
  }

  if (state.isKittyInvertedBanker) {
    const isAttacker = teamOfSeat(seat) !== state.bankerTeam;
    const sameLevel = state.bankerLevel === state.attackerLevel;

    if (sameLevel) {
      if (card.rank === state.bankerLevel) {
        if (isAttacker) return card.suit === state.trumpSuit ? 981 : 980;
        return card.suit === state.trumpSuit ? 891 : 890;
      }
    } else {
      if (card.rank === state.attackerLevel) {
        return card.suit === state.trumpSuit ? 981 : 980;
      }
      if (card.rank === state.bankerLevel) {
        return card.suit === state.trumpSuit ? 891 : 890;
      }
    }

    if (state.trumpSuit && card.suit === state.trumpSuit) return 900 + card.value;
    if (ledSuit !== TRUMP && card.suit === ledSuit) return 800 + card.value;
    return 0;
  }

  if (state.handLevel && card.rank === state.handLevel) {
    return card.suit === state.trumpSuit ? 980 : 970;
  }
  if (state.trumpSuit && card.suit === state.trumpSuit) return 900 + card.value;
  if (ledSuit !== TRUMP && card.suit === ledSuit) return 800 + card.value;
  return 0;
}

export function isBomb(cards, state) {
  if (!cards || cards.length !== 4) return false;
  const rank = cards[0].rank;
  if (!cards.every((card) => card.rank === rank)) return false;
  if (isJoker(cards[0])) return false;
  return !isActiveLevelRank(rank, state);
}

// ─────────────────────────────────────────────────────────────────────────────
// State construction
// ─────────────────────────────────────────────────────────────────────────────

function emptyHands() {
  return { 1: [], 2: [], 3: [], 4: [] };
}

export function createMatch(options = {}) {
  return {
    gameType: 'forty_scores',
    phase: PHASES.DEALING_READY,
    handNumber: 0,
    dealerSeat: options.dealerSeat || 1,
    isOpenBanker: true,
    bankerSeat: null,
    bankerTeam: null,
    handLevel: null,
    bankerLevel: null,
    attackerLevel: null,
    trumpSuit: null,
    flippedBySeat: null,
    lastDealAt: null,
    flipDeadlineAt: null,
    isKittyInvertedBanker: false,
    teams: options.teams || defaultTeams(),
    hands: emptyHands(),
    dealQueue: [],
    dealtCount: 0,
    activeSeat: null,
    kitty: [],
    buriedCards: [],
    playedCards: [],
    trickLeaderSeat: null,
    lastTrick: null,
    trickHistory: [],
    capturedPoints: { A: 0, B: 0 },
    revolution: { usedSeats: [], pendingCallerSeat: null },
    lastFault: null,
    scoreResult: null,
    handResults: [],
    kittyReveal: null,
    kittyRevealIndex: 0,
    kittyRevealDone: false,
    trumpMethod: null,
    pause: null,
    nextHand: null,
    matchWinner: null,
    skipRoundVotes: {},
    skipPromptDismissed: false,
    version: 0,
  };
}

/**
 * Test/restore helper: builds a hand state directly from explicit hands.
 */
export function createHandState(overrides = {}) {
  const state = {
    ...createMatch(),
    phase: PHASES.TRUMP_FLIP,
    handNumber: 1,
    ...overrides,
  };
  if (!state.bankerSeat && overrides.bankerSeat) state.bankerSeat = overrides.bankerSeat;
  if (state.bankerSeat && !state.bankerTeam) state.bankerTeam = teamOfSeat(state.bankerSeat);
  if (!state.handLevel && state.bankerTeam) state.handLevel = state.teams[state.bankerTeam].level;
  if (state.isKittyInvertedBanker) {
    state.bankerLevel = state.bankerLevel || state.handLevel;
    state.attackerLevel = state.attackerLevel
      || state.teams[otherTeam(state.bankerTeam)].level;
  }
  state.hands = { 1: [], 2: [], 3: [], 4: [], ...(overrides.hands || {}) };
  state.kitty = overrides.kitty || [];
  state.buriedCards = overrides.buriedCards || [];
  state.playedCards = overrides.playedCards || [];
  state.capturedPoints = overrides.capturedPoints || { A: 0, B: 0 };
  state.revolution = overrides.revolution || { usedSeats: [], pendingCallerSeat: null };
  state.readyNextRoundPlayers = overrides.readyNextRoundPlayers || [];
  state.skipRoundVotes = overrides.skipRoundVotes || {};
  state.skipPromptDismissed = Boolean(overrides.skipPromptDismissed);
  if (state.startingHostLevel == null && state.bankerTeam) {
    state.startingHostLevel = state.handLevel || state.teams[state.bankerTeam].level;
  }
  return state;
}

// ─────────────────────────────────────────────────────────────────────────────
// Dealing
// ─────────────────────────────────────────────────────────────────────────────

export function startHand(state, options = {}) {
  if (!state || !state.teams) throw fail('BAD_STATE', 'match state required');
  if (state.phase === PHASES.MATCH_OVER) throw fail('MATCH_OVER', 'match already decided');

  const deck = options.deck ? [...options.deck] : shuffleDeck(createDeck(), options.rng);
  if (deck.length !== 54) throw fail('BAD_DECK', 'deck must contain 54 cards');

  const dealerSeat = options.dealerSeat ?? state.dealerSeat ?? 1;
  const isOpenBanker = options.isOpenBanker ?? true;
  const bankerSeat = isOpenBanker
    ? null
    : (options.bankerSeat ?? state.bankerSeat);

  if (!isOpenBanker && !bankerSeat) throw fail('NO_BANKER', 'established banker required');

  const order = dealOrder(dealerSeat);
  const dealQueue = [];
  let cursor = 0;
  for (let round = 0; round < 12; round += 1) {
    for (const seat of order) {
      dealQueue.push({ seat, card: deck[cursor] });
      cursor += 1;
    }
  }
  const kitty = deck.slice(cursor);
  const hands = emptyHands();

  state.phase = PHASES.DEALING;
  state.handNumber = (state.handNumber || 0) + 1;
  state.dealerSeat = dealerSeat;
  state.isOpenBanker = isOpenBanker;
  state.bankerSeat = bankerSeat;
  state.bankerTeam = bankerSeat ? teamOfSeat(bankerSeat) : null;
  state.handLevel = state.bankerTeam ? state.teams[state.bankerTeam].level : null;
  state.startingHostLevel = state.handLevel;
  state.bankerLevel = state.handLevel;
  state.attackerLevel = state.bankerTeam
    ? state.teams[otherTeam(state.bankerTeam)].level
    : null;
  state.trumpSuit = null;
  state.flippedBySeat = null;
  state.flipDeadlineAt = null;
  state.isKittyInvertedBanker = false;
  state.hands = hands;
  state.dealQueue = dealQueue;
  state.dealtCount = 0;
  state.lastDealAt = Date.now();
  state.activeSeat = null;
  state.kitty = kitty;
  state.buriedCards = [];
  state.playedCards = [];
  state.trickLeaderSeat = null;
  state.lastTrick = null;
  state.trickHistory = [];
  state.capturedPoints = { A: 0, B: 0 };
  state.kittyReveal = null;
  state.kittyRevealIndex = 0;
  state.kittyRevealDone = false;
  state.trumpMethod = null;
  state.revolution = { usedSeats: [], pendingCallerSeat: null };
  state.lastFault = null;
  state.scoreResult = null;
  state.nextHand = null;
  state.readyNextRoundPlayers = [];
  state.skipRoundVotes = {};
  state.skipPromptDismissed = false;
  state.version += 1;
  return state;
}

export function startNextHand(state, options = {}) {
  const cfg = state.nextHand || {};
  return startHand(state, {
    dealerSeat: cfg.dealerSeat ?? state.dealerSeat,
    isOpenBanker: cfg.isOpenBanker ?? false,
    bankerSeat: cfg.bankerSeat ?? state.bankerSeat,
    ...options,
  });
}

export function dealNextCard(state) {
  ensurePhase(state, PHASES.DEALING);
  if (state.dealtCount >= 48) throw fail('DEAL_COMPLETE', 'all cards already dealt');

  const entry = state.dealQueue[state.dealtCount];
  if (isSeatPaused(state, entry.seat)) throw fail('DEAL_PAUSED', 'next seat is paused');
  state.hands[entry.seat].push(entry.card);
  state.hands[entry.seat] = sortHand(
    state.hands[entry.seat],
    state.trumpSuit,
    state.handLevel,
  );
  state.dealtCount += 1;
  state.lastDealAt = Date.now();

  if (state.dealtCount === 48) {
    // A flip during dealing already resolved banker/trump.
    state.phase = state.trumpSuit ? PHASES.REVOLUTION : PHASES.TRUMP_FLIP;
    if (state.phase === PHASES.TRUMP_FLIP) {
      state.flipDeadlineAt = Date.now() + 10000;
    } else {
      autoSkipRevolution(state);
    }
  }

  state.version += 1;
  return state;
}

// ─────────────────────────────────────────────────────────────────────────────
// Trump resolution
// ─────────────────────────────────────────────────────────────────────────────

export function flipTrump(state, seat, cardId) {
  ensureSeatNotPaused(state, seat);
  if (state.trumpSuit) throw fail('FLIP_CLOSED', 'trump already set');
  if (state.phase !== PHASES.TRUMP_FLIP && state.phase !== PHASES.DEALING) {
    throw fail('WRONG_PHASE', `expected DEALING/TRUMP_FLIP, got ${state.phase}`);
  }

  const hand = state.hands[seat];
  if (!hand) throw fail('BAD_SEAT', String(seat));
  const card = hand.find((c) => c.id === cardId);
  if (!card) throw fail('NOT_IN_HAND', cardId);
  if (isJoker(card)) throw fail('JOKER_NOT_LEVEL', cardId);

  const team = teamOfSeat(seat);
  const requiredRank = state.isOpenBanker
    ? state.teams[team].level
    : state.handLevel;

  if (card.rank !== requiredRank) {
    throw fail('WRONG_LEVEL', `${card.rank} != ${requiredRank}`);
  }

  card.revealed = true;
  state.trumpSuit = card.suit;
  state.trumpMethod = 'flip';
  state.flippedBySeat = seat;
  state.flipDeadlineAt = null;

  if (state.isOpenBanker) {
    state.bankerSeat = seat;
    state.bankerTeam = team;
    state.handLevel = requiredRank;
    state.startingHostLevel = requiredRank;
    state.bankerLevel = requiredRank;
    state.attackerLevel = state.teams[otherTeam(team)].level;
    state.isKittyInvertedBanker = false;
  }

  // Snap every partial hand into trump-first order immediately (mid-deal flips).
  for (const sortSeat of [1, 2, 3, 4]) {
    state.hands[sortSeat] = sortHand(
      state.hands[sortSeat] || [],
      state.trumpSuit,
      state.handLevel,
    );
  }

  if (state.phase === PHASES.TRUMP_FLIP) {
    state.phase = PHASES.REVOLUTION;
    autoSkipRevolution(state);
  }
  state.version += 1;
  return state;
}

function findKittyTrumpSuit(state, levelRank) {
  let decidingIndex = state.kitty.findIndex(
    (card) => !isJoker(card) && card.rank === levelRank,
  );
  const foundLevelCard = decidingIndex !== -1;

  if (!foundLevelCard) {
    let bestValue = -1;
    for (let index = 0; index < state.kitty.length; index += 1) {
      const card = state.kitty[index];
      if (isJoker(card)) continue;
      if (card.value > bestValue) {
        bestValue = card.value;
        decidingIndex = index;
      }
    }
  }

  if (decidingIndex === -1 && state.kitty.length > 0) {
    // No level card or non-joker fallback: at least reveal all kitty cards and pick first.
    decidingIndex = 0;
  }

  if (decidingIndex === -1) return { suit: null, decidingIndex: -1, cards: [] };

  // Stop early only when a playing-rank (level) card is hit; otherwise reveal every kitty card
  // so all players can confirm no later card is a level card or higher rank.
  const revealSlice = foundLevelCard
    ? state.kitty.slice(0, decidingIndex + 1)
    : state.kitty;
  const cards = revealSlice.map((card) => ({
    ...card,
    revealed: true,
  }));
  return {
    suit: state.kitty[decidingIndex].suit,
    decidingIndex,
    decidingCardId: state.kitty[decidingIndex].id,
    cards,
  };
}

export function attackerHasZeroPointHand(state) {
  if (!state.bankerTeam) return true;
  const attackers = [1, 2, 3, 4].filter((seat) => teamOfSeat(seat) !== state.bankerTeam);
  return attackers.some((seat) => pointsOfCards(state.hands[seat] || []) === 0);
}

// If no attacker can legally call a revolution, skip the dead phase.
function autoSkipRevolution(state) {
  if (state.phase !== PHASES.REVOLUTION) return state;
  if (attackerHasZeroPointHand(state)) return state;
  return beginBurying(state);
}

export function resolveNoFlip(state) {
  ensurePhase(state, PHASES.TRUMP_FLIP);
  if (state.trumpSuit) throw fail('FLIP_CLOSED', 'trump already set');

  if (state.isOpenBanker) {
    state.bankerSeat = state.dealerSeat;
    state.bankerTeam = teamOfSeat(state.dealerSeat);
    state.handLevel = state.teams[state.bankerTeam].level;
    state.startingHostLevel = state.handLevel;
    state.isKittyInvertedBanker = true;
  } else {
    state.isKittyInvertedBanker = false;
  }

  state.bankerLevel = state.handLevel;
  state.attackerLevel = state.teams[otherTeam(state.bankerTeam)].level;
  state.trumpMethod = 'kitty';
  const kittyTrump = findKittyTrumpSuit(state, state.handLevel);
  state.trumpSuit = kittyTrump.suit;
  state.kittyReveal = kittyTrump.decidingIndex >= 0
    ? {
        cards: kittyTrump.cards,
        decidingCardId: kittyTrump.decidingCardId,
        suit: kittyTrump.suit,
        startedAt: Date.now(),
      }
    : null;
  state.kittyRevealIndex = 0;
  state.kittyRevealDone = !state.kittyReveal;
  state.flipDeadlineAt = null;
  state.phase = state.kittyReveal ? PHASES.KITTY_REVEAL : PHASES.REVOLUTION;
  if (!state.kittyReveal) autoSkipRevolution(state);
  state.version += 1;
  return state;
}

export function revealNextKittyCard(state) {
  ensurePhase(state, PHASES.KITTY_REVEAL);
  if (state.pause?.active) return state;

  const reveal = state.kittyReveal;
  if (!reveal?.cards?.length) {
    state.kittyRevealDone = true;
    state.phase = PHASES.REVOLUTION;
    autoSkipRevolution(state);
    state.version += 1;
    return state;
  }

  if (state.kittyRevealIndex < reveal.cards.length - 1) {
    state.kittyRevealIndex += 1;
  } else {
    state.kittyRevealDone = true;
    state.phase = PHASES.REVOLUTION;
    autoSkipRevolution(state);
  }
  state.version += 1;
  return state;
}

export function beginBurying(state) {
  ensurePhase(state, PHASES.REVOLUTION);
  if (state.revolution.pendingCallerSeat) throw fail('REVOLUTION_PENDING', 'resolve revolution first');
  const hand = state.hands[state.bankerSeat];
  hand.push(...state.kitty);
  state.kitty = [];
  state.phase = PHASES.BURYING;
  state.version += 1;
  return state;
}

export function buryKitty(state, seat, cardIds) {
  ensurePhase(state, PHASES.BURYING);
  ensureSeatNotPaused(state, seat);
  if (seat !== state.bankerSeat) throw fail('NOT_BANKER', String(seat));
  if (!Array.isArray(cardIds) || cardIds.length !== 6) {
    throw fail('BURY_COUNT', 'must bury exactly 6 cards');
  }
  if (new Set(cardIds).size !== 6) throw fail('DUPLICATE_CARDS', 'bury ids must be unique');

  const hand = state.hands[seat];
  const buried = [];
  for (const id of cardIds) {
    const card = hand.find((c) => c.id === id);
    if (!card) throw fail('NOT_IN_HAND', id);
    buried.push(card);
  }
  if (hand.length !== 18) throw fail('BAD_HAND_SIZE', `expected 18, got ${hand.length}`);

  state.hands[seat] = hand.filter((card) => !cardIds.includes(card.id));
  state.buriedCards = buried;
  state.phase = PHASES.PLAYING;
  state.trickLeaderSeat = state.bankerSeat;
  state.activeSeat = state.bankerSeat;
  state.playedCards = [];
  state.version += 1;
  return state;
}

// ─────────────────────────────────────────────────────────────────────────────
// Revolution
// ─────────────────────────────────────────────────────────────────────────────

export function callRevolution(state, seat) {
  ensureSeatNotPaused(state, seat);
  ensurePhase(state, PHASES.REVOLUTION);
  if (state.revolution.pendingCallerSeat) throw fail('REVOLUTION_PENDING', 'call already pending');
  if (teamOfSeat(seat) === state.bankerTeam) throw fail('NOT_ATTACKER', String(seat));
  if (state.revolution.usedSeats.includes(seat)) throw fail('REVOLUTION_USED', String(seat));

  const points = pointsOfCards(state.hands[seat]);
  if (points > 0) throw fail('NOT_ZERO_POINTS', `${points} points in hand`);

  state.revolution.pendingCallerSeat = seat;
  state.version += 1;
  return state;
}

export function answerRevolution(state, seat, approve, options = {}) {
  ensureSeatNotPaused(state, seat);
  ensurePhase(state, PHASES.REVOLUTION);
  const caller = state.revolution.pendingCallerSeat;
  if (!caller) throw fail('NO_PENDING_REVOLUTION', 'nothing to answer');
  if (seat !== partnerSeat(caller)) throw fail('NOT_PARTNER', String(seat));

  state.revolution.pendingCallerSeat = null;
  state.revolution.usedSeats.push(caller);

  if (!approve) {
    state.version += 1;
    return state;
  }

  return startHand(state, {
    dealerSeat: caller,
    isOpenBanker: true,
    deck: options.deck,
    rng: options.rng,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Trick play
// ─────────────────────────────────────────────────────────────────────────────

function removeCardsFromHand(state, seat, cards) {
  const ids = new Set(cards.map((card) => card.id));
  state.hands[seat] = state.hands[seat].filter((card) => !ids.has(card.id));
}

function highestSuitValue(hand, state, seat, suit) {
  let best = null;
  for (const card of hand) {
    if (effectiveSuit(card, state, seat) !== suit) continue;
    if (best === null || card.value > best) best = card.value;
  }
  return best;
}

function leadTypeFor(cards, state, seat) {
  if (cards.length === 1) return { type: 'SINGLE' };
  if (cards.length === 4 && isBomb(cards, state)) {
    return { type: 'BOMB', bombRank: rankValue(cards[0].rank) };
  }
  if (cards.length >= 2) {
    const suit = effectiveSuit(cards[0], state, seat);
    const sameSuit = cards.every((card) => effectiveSuit(card, state, seat) === suit);
    if (sameSuit && suit !== TRUMP) return { type: 'THROW', ledSuit: suit };
  }
  throw fail('ILLEGAL_LEAD', 'unsupported lead combination');
}

function resolveTrick(state) {
  const lead = state.playedCards[0];
  const leadSuit = effectiveSuit(lead.cards[0], state, lead.seat);
  let winnerSeat = lead.seat;

  if (lead.type === 'SINGLE') {
    let bestPower = cardPower(lead.cards[0], state, leadSuit, lead.seat);
    for (let i = 1; i < state.playedCards.length; i += 1) {
      const play = state.playedCards[i];
      const power = cardPower(play.cards[0], state, leadSuit, play.seat);
      if (power > bestPower) {
        bestPower = power;
        winnerSeat = play.seat;
      }
    }
  } else if (lead.type === 'THROW') {
    let bestPower = Math.max(...lead.cards.map((card) => cardPower(card, state, leadSuit, lead.seat)));
    for (let i = 1; i < state.playedCards.length; i += 1) {
      const play = state.playedCards[i];
      if (!play.wasVoid) continue;
      const allTrump = play.cards.every((card) => effectiveSuit(card, state, play.seat) === TRUMP);
      if (!allTrump) continue;
      const power = Math.max(...play.cards.map((card) => cardPower(card, state, TRUMP, play.seat)));
      if (power > bestPower) {
        bestPower = power;
        winnerSeat = play.seat;
      }
    }
  } else {
    let bestBombRank = lead.bombRank;
    for (let i = 1; i < state.playedCards.length; i += 1) {
      const play = state.playedCards[i];
      if (!play.isBomb) continue;
      if (play.bombRank > bestBombRank) {
        bestBombRank = play.bombRank;
        winnerSeat = play.seat;
      }
    }
  }

  const allCards = state.playedCards.flatMap((play) => play.cards);
  const points = pointsOfCards(allCards);
  const winnerTeam = teamOfSeat(winnerSeat);
  const handsEmpty = [1, 2, 3, 4].every((seat) => state.hands[seat].length === 0);

  state.capturedPoints[winnerTeam] += points;
  state.lastTrick = {
    winnerSeat,
    winnerTeam,
    points,
    cards: allCards,
    plays: state.playedCards.map((play) => ({ seat: play.seat, cards: play.cards })),
    leadType: lead.type,
    faulted: Boolean(lead.faulted),
  };

  const attackerTeam = state.bankerTeam ? otherTeam(state.bankerTeam) : null;
  state.trickHistory.push({
    trickNumber: state.trickHistory.length + 1,
    winnerSeat,
    winnerTeam,
    points,
    attackerTotalAfter: attackerTeam ? (state.capturedPoints[attackerTeam] || 0) : 0,
    isFinalTrick: handsEmpty,
    plays: state.playedCards.map((play) => ({ seat: play.seat, cards: play.cards })),
  });

  state.playedCards = [];
  state.trickLeaderSeat = winnerSeat;
  state.activeSeat = winnerSeat;

  if (handsEmpty) {
    state.phase = PHASES.SCORING;
    scoreHand(state);
  }

  return winnerSeat;
}

export function playCards(state, seat, cardIds) {
  ensurePhase(state, PHASES.PLAYING);
  ensureSeatNotPaused(state, seat);
  if (!state.hands[seat]) throw fail('BAD_SEAT', String(seat));
  if (!Array.isArray(cardIds) || cardIds.length === 0) {
    throw fail('NO_CARDS', 'empty play');
  }
  if (new Set(cardIds).size !== cardIds.length) {
    throw fail('DUPLICATE_CARDS', 'duplicate card ids');
  }

  const hand = state.hands[seat];
  const cards = cardIds.map((id) => {
    const card = hand.find((c) => c.id === id);
    if (!card) throw fail('NOT_IN_HAND', id);
    return card;
  });

  const isLead = state.playedCards.length === 0;

  if (isLead) {
    if (seat !== state.trickLeaderSeat) throw fail('NOT_LEADER', String(seat));
    const lead = leadTypeFor(cards, state, seat);

    if (lead.type === 'THROW') {
      const ledSuit = lead.ledSuit;
      const minThrown = Math.min(...cards.map((card) => card.value));
      let fault = false;
      for (const other of [1, 2, 3, 4]) {
        if (other === seat) continue;
        const maxOpponent = highestSuitValue(state.hands[other], state, other, ledSuit);
        if (maxOpponent !== null && maxOpponent > minThrown) fault = true;
      }

      if (fault) {
        const lowest = cards.reduce((low, card) => (card.value < low.value ? card : low), cards[0]);
        removeCardsFromHand(state, seat, [lowest]);
        const team = teamOfSeat(seat);
        const levelAfter = dropTeamLevel(state, team);
        state.lastFault = {
          id: state.version + 1,
          seat,
          attemptedCards: cards.slice(),
          attemptedCardIds: cardIds.slice(),
          playedCardId: lowest.id,
          teamLevelAfter: levelAfter,
        };
        state.playedCards.push({
          seat,
          cards: [lowest],
          type: 'SINGLE',
          faulted: true,
        });
      } else {
        removeCardsFromHand(state, seat, cards);
        state.playedCards.push({ seat, cards, type: 'THROW', ledSuit });
      }
    } else {
      removeCardsFromHand(state, seat, cards);
      state.playedCards.push({ seat, cards, type: lead.type, bombRank: lead.bombRank });
    }
  } else {
    const lead = state.playedCards[0];
    const expectedSeat = nextSeat(state.playedCards[state.playedCards.length - 1].seat);
    if (seat !== expectedSeat) throw fail('OUT_OF_TURN', `${seat} != ${expectedSeat}`);
    const required = lead.cards.length;
    if (cards.length !== required) throw fail('WRONG_CARD_COUNT', `${cards.length} != ${required}`);

    if (lead.type === 'SINGLE') {
      const ledSuit = effectiveSuit(lead.cards[0], state, lead.seat);
      const hasSuit = hand.some((card) => effectiveSuit(card, state, seat) === ledSuit);
      if (hasSuit && effectiveSuit(cards[0], state, seat) !== ledSuit) {
        throw fail('MUST_FOLLOW_SUIT', ledSuit);
      }
      removeCardsFromHand(state, seat, cards);
      state.playedCards.push({ seat, cards, type: 'SINGLE' });
    } else if (lead.type === 'THROW') {
      const ledSuit = effectiveSuit(lead.cards[0], state, lead.seat);
      const suitCards = hand.filter((card) => effectiveSuit(card, state, seat) === ledSuit);
      const wasVoid = suitCards.length === 0;

      if (suitCards.length >= required) {
        if (cards.some((card) => effectiveSuit(card, state, seat) !== ledSuit)) {
          throw fail('MUST_FOLLOW_THROW', ledSuit);
        }
      } else {
        const playedIds = new Set(cards.map((card) => card.id));
        for (const suitCard of suitCards) {
          if (!playedIds.has(suitCard.id)) throw fail('MUST_PLAY_ALL_SUIT', ledSuit);
        }
      }

      removeCardsFromHand(state, seat, cards);
      state.playedCards.push({ seat, cards, type: 'THROW', wasVoid });
    } else {
      const isBombPlay = isBomb(cards, state);
      if (!isBombPlay) {
        const nonTrumpSuits = SUITS.filter((suit) => suit !== state.trumpSuit);
        const requirements = [...nonTrumpSuits, TRUMP];
        const playedSuits = cards.map((card) => effectiveSuit(card, state, seat));
        for (const requirement of requirements) {
          const hasRequirement = hand.some(
            (card) => effectiveSuit(card, state, seat) === requirement,
          );
          if (hasRequirement && !playedSuits.includes(requirement)) {
            throw fail('BOMB_FOLLOW_PATTERN', `missing ${requirement}`);
          }
        }
      }
      removeCardsFromHand(state, seat, cards);
      state.playedCards.push({
        seat,
        cards,
        type: 'BOMB',
        isBomb: isBombPlay,
        bombRank: isBombPlay ? rankValue(cards[0].rank) : null,
      });
    }
  }

  if (state.playedCards.length === 4) {
    resolveTrick(state);
  } else {
    state.activeSeat = nextSeat(seat);
  }
  state.version += 1;
  return state;
}

// ─────────────────────────────────────────────────────────────────────────────
// Scoring
// ─────────────────────────────────────────────────────────────────────────────

export function computeScoreBand(points, wonLastTrick) {
  if (points === 100) {
    return wonLastTrick
      ? { bankerStays: false, delta: 5 }
      : { bankerStays: false, delta: 4 };
  }
  if (points >= 90) {
    return wonLastTrick
      ? { bankerStays: false, delta: 4 }
      : { bankerStays: false, delta: 3 };
  }
  if (points >= 80) {
    return wonLastTrick
      ? { bankerStays: false, delta: 3 }
      : { bankerStays: false, delta: 2 };
  }
  if (points >= 60) {
    return wonLastTrick
      ? { bankerStays: false, delta: 2 }
      : { bankerStays: false, delta: 1 };
  }
  if (points >= 40) {
    return wonLastTrick
      ? { bankerStays: false, delta: 1 }
      : { bankerStays: false, delta: 0 };
  }
  if (points >= 5) {
    return wonLastTrick
      ? { bankerStays: false, delta: 0 }
      : { bankerStays: true, delta: 1 };
  }
  return wonLastTrick
    ? { bankerStays: false, delta: 0 }
    : { bankerStays: true, delta: 5 };
}

export function scoreHand(state, seat = null, options = {}) {
  ensurePhase(state, PHASES.SCORING);
  const skippedRemaining = Boolean(options?.skippedRemaining);
  if (!state.lastTrick && !skippedRemaining) {
    throw fail('NO_LAST_TRICK', 'cannot score without a completed trick');
  }

  if (seat != null && !skippedRemaining) {
    const controllerSeat = state.lastTrick?.winnerSeat ?? state.trickLeaderSeat ?? null;
    if (controllerSeat != null && Number(seat) !== Number(controllerSeat)) {
      throw fail('NOT_SCORE_CONTROLLER', String(seat));
    }
  }

  const bankerTeam = state.bankerTeam;
  const attackerTeam = otherTeam(bankerTeam);
  const wonLastTrick = skippedRemaining
    ? false
    : state.lastTrick.winnerTeam === attackerTeam;

  const capturedPoints = state.capturedPoints[attackerTeam] || 0;
  const buriedBonus = wonLastTrick ? pointsOfCards(state.buriedCards) : 0;
  const totalPoints = capturedPoints + buriedBonus;

  if (totalPoints % 5 !== 0 || totalPoints > 100) {
    throw fail('BAD_POINTS', `illegal attacker total ${totalPoints}`);
  }

  const band = computeScoreBand(totalPoints, wonLastTrick);
  const targetTeam = band.bankerStays ? bankerTeam : attackerTeam;
  const levelsBefore = { A: state.teams.A.level, B: state.teams.B.level };
  const startingHostLevel = state.startingHostLevel ?? state.handLevel ?? levelsBefore[bankerTeam];
  const levelResult = applyLevelDelta(
    state.teams[targetTeam],
    band.delta,
    band.bankerStays,
  );

  state.teams[targetTeam] = {
    level: levelResult.level,
    hasWonLevel2AsBanker: levelResult.hasWonLevel2AsBanker,
  };

  const hostShutoutWin = Boolean(
    band.bankerStays
    && totalPoints === 0
    && levelIndex(startingHostLevel) >= levelIndex('10'),
  );
  const wonMatch = Boolean(
    (band.bankerStays && startingHostLevel === 'A' && levelResult.wonMatch)
    || hostShutoutWin,
  );

  const newBankerSeat = band.bankerStays
    ? state.bankerSeat
    : nextSeat(state.bankerSeat);

  state.scoreResult = {
    attackerTeam,
    bankerTeam,
    capturedPoints,
    buriedBonus,
    totalPoints,
    wonLastTrick,
    bankerStays: band.bankerStays,
    delta: band.delta,
    appliedDelta: levelResult.appliedDelta,
    targetTeam,
    newBankerSeat,
    levels: { A: state.teams.A.level, B: state.teams.B.level },
    wonMatch,
    matchWinner: wonMatch ? targetTeam : null,
  };

  state.handResults = [
    ...(state.handResults || []),
    {
      ...state.scoreResult,
      handNumber: state.handNumber,
      bankerSeat: state.bankerSeat,
      levelsBefore,
      levelsAfter: state.scoreResult.levels,
    },
  ];

  state.readyNextRoundPlayers = [];

  if (wonMatch) {
    state.phase = PHASES.MATCH_OVER;
    state.matchWinner = targetTeam;
    state.nextHand = null;
  } else {
    state.phase = PHASES.HAND_COMPLETE;
    state.nextHand = {
      dealerSeat: newBankerSeat,
      isOpenBanker: false,
      bankerSeat: newBankerSeat,
    };
  }

  state.version += 1;
  return state.scoreResult;
}

export function canOfferSkipRemainingTricks(state) {
  if (!state || state.phase !== PHASES.PLAYING) return false;
  if (state.skipPromptDismissed) return false;
  if (!state.bankerTeam) return false;
  const attackerTeam = otherTeam(state.bankerTeam);
  if (state.teams?.[attackerTeam]?.level !== '2') return false;
  if ((state.capturedPoints?.[attackerTeam] || 0) < 40) return false;
  const hands = state.hands || {};
  return Object.values(hands).some((hand) => Array.isArray(hand) && hand.length > 0);
}

export function voteSkipRemainingTricks(state, userId, vote) {
  if (!userId) throw fail('BAD_USER', 'userId required');
  if (vote !== 'agree' && vote !== 'decline') {
    throw fail('BAD_VOTE', 'vote must be agree or decline');
  }
  // Idempotency guard: if already settled, dismissed, or ineligible, no-op safely.
  if (!canOfferSkipRemainingTricks(state)) {
    return state;
  }

  state.skipRoundVotes = {
    ...(state.skipRoundVotes || {}),
    [userId]: vote,
  };

  if (vote === 'decline') {
    state.skipPromptDismissed = true;
    state.version += 1;
    return state;
  }

  const seatedIds = (Array.isArray(state.players) ? state.players : [])
    .map((p) => p?.user_id)
    .filter(Boolean);
  const allAgreed = seatedIds.length >= 4
    ? seatedIds.every((pid) => state.skipRoundVotes[pid] === 'agree')
    : Object.values(state.skipRoundVotes).filter((v) => v === 'agree').length >= 4;

  if (allAgreed) {
    state.hands = emptyHands();
    state.playedCards = [];
    state.skipPromptDismissed = true;
    state.phase = PHASES.SCORING;
    scoreHand(state, null, { skippedRemaining: true });
    return state;
  }

  state.version += 1;
  return state;
}

export function markReadyForNextRound(state, userId, { autoStart = true } = {}) {
  ensurePhase(state, PHASES.HAND_COMPLETE);
  if (!userId) throw fail('BAD_USER', 'userId required');
  if (!Array.isArray(state.readyNextRoundPlayers)) {
    state.readyNextRoundPlayers = [];
  }
  if (!state.readyNextRoundPlayers.includes(userId)) {
    state.readyNextRoundPlayers = [...state.readyNextRoundPlayers, userId];
  }
  const totalPlayers = (Array.isArray(state.players) && state.players.length)
    ? state.players.length
    : 4;
  if (autoStart && state.readyNextRoundPlayers.length >= totalPlayers) {
    return startNextHand(state);
  }
  state.version += 1;
  return state;
}

// ─────────────────────────────────────────────────────────────────────────────
// Convenience selectors used by the future UI / tests
// ─────────────────────────────────────────────────────────────────────────────

export function getAttackerTeam(state) {
  return otherTeam(state.bankerTeam);
}

export function isAttackerSeat(state, seat) {
  return teamOfSeat(seat) !== state.bankerTeam;
}

export function handPoints(state, seat) {
  return pointsOfCards(state.hands[seat]);
}

export const fortyScoresEngine = {
  SUITS,
  LEVEL_ORDER,
  TRUMP,
  PHASES,
  TEAM_A_SEATS,
  TEAM_B_SEATS,
  createDeck,
  shuffleDeck,
  makeCard,
  sortHand,
  rankValue,
  isJoker,
  isPointCard,
  pointsOfCards,
  nextSeat,
  partnerSeat,
  teamOfSeat,
  otherTeam,
  levelIndex,
  defaultTeams,
  applyLevelDelta,
  effectiveSuit,
  cardPower,
  isBomb,
  activeLevelRanks,
  createMatch,
  createHandState,
  startHand,
  startNextHand,
  flipTrump,
  resolveNoFlip,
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
  getAttackerTeam,
  isAttackerSeat,
  handPoints,
};
