// Shared fixed-seat positions for tables.
// Local player is always South; opponents fill evenly distributed perimeter slots.

export const OPPONENT_SLOTS_BY_COUNT = {
  2: ['W', 'E'],
  3: ['W', 'N', 'E'],
  4: ['W', 'NW', 'NE', 'E'],
  5: ['W', 'NW', 'N', 'NE', 'E'],
  6: ['SW', 'W', 'NW', 'NE', 'E', 'SE'],
  7: ['SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'],
};

export function getOpponentSlots(playerCount) {
  const opponents = Math.max(1, Math.min(7, Number(playerCount || 4) - 1));
  return OPPONENT_SLOTS_BY_COUNT[opponents] || OPPONENT_SLOTS_BY_COUNT[3];
}

// Legacy anchor map kept for backwards compatibility.
export const SEAT_SLOT_STYLES = {
  N: { top: 0, left: 0, right: 0, alignItems: 'center' },
  S: { bottom: 0, left: 0, right: 0, alignItems: 'center' },
  W: { left: 0, top: '34%', alignItems: 'flex-start' },
  E: { right: 0, top: '34%', alignItems: 'flex-end' },
  NW: { left: 0, top: 0, alignItems: 'flex-start' },
  NE: { right: 0, top: 0, alignItems: 'flex-end' },
  SW: { left: 0, bottom: 0, alignItems: 'flex-start' },
  SE: { right: 0, bottom: 0, alignItems: 'flex-end' },
};

// Percentage center coordinates (0..100) for German Bridge Portrait felt.
// Opponents sit evenly along the inner perimeter; played cards sit slightly
// inward so 3–8 player tricks never collide, and Self's played card is always
// anchored at bottom-center (50%, 84%).
export const SELF_CARD_POS = { x: 50, y: 84 };

const RING_COORDS_BY_OPPONENTS = {
  1: [
    { slot: 'N', pod: { x: 50, y: 11 }, card: { x: 50, y: 29 } },
  ],
  2: [
    { slot: 'W', pod: { x: 18, y: 34 }, card: { x: 24, y: 52 } },
    { slot: 'E', pod: { x: 82, y: 34 }, card: { x: 76, y: 52 } },
  ],
  3: [
    { slot: 'W', pod: { x: 16, y: 45 }, card: { x: 16, y: 64 } },
    { slot: 'N', pod: { x: 50, y: 10 }, card: { x: 50, y: 28 } },
    { slot: 'E', pod: { x: 84, y: 45 }, card: { x: 84, y: 64 } },
  ],
  4: [
    { slot: 'W',  pod: { x: 15, y: 54 }, card: { x: 29, y: 56 } },
    { slot: 'NW', pod: { x: 26, y: 12 }, card: { x: 36, y: 29 } },
    { slot: 'NE', pod: { x: 74, y: 12 }, card: { x: 64, y: 29 } },
    { slot: 'E',  pod: { x: 85, y: 54 }, card: { x: 71, y: 56 } },
  ],
  5: [
    { slot: 'W',  pod: { x: 14, y: 56 }, card: { x: 28, y: 58 } },
    { slot: 'NW', pod: { x: 18, y: 22 }, card: { x: 31, y: 35 } },
    { slot: 'N',  pod: { x: 50, y: 10 }, card: { x: 50, y: 26 } },
    { slot: 'NE', pod: { x: 82, y: 22 }, card: { x: 69, y: 35 } },
    { slot: 'E',  pod: { x: 86, y: 56 }, card: { x: 72, y: 58 } },
  ],
  6: [
    { slot: 'SW', pod: { x: 14, y: 72 }, card: { x: 29, y: 68 } },
    { slot: 'W',  pod: { x: 14, y: 40 }, card: { x: 29, y: 43 } },
    { slot: 'NW', pod: { x: 28, y: 10 }, card: { x: 39, y: 26 } },
    { slot: 'NE', pod: { x: 72, y: 10 }, card: { x: 61, y: 26 } },
    { slot: 'E',  pod: { x: 86, y: 40 }, card: { x: 71, y: 43 } },
    { slot: 'SE', pod: { x: 86, y: 72 }, card: { x: 71, y: 68 } },
  ],
  7: [
    { slot: 'SW', pod: { x: 14, y: 72 }, card: { x: 29, y: 68 } },
    { slot: 'W',  pod: { x: 13, y: 44 }, card: { x: 28, y: 46 } },
    { slot: 'NW', pod: { x: 20, y: 16 }, card: { x: 33, y: 30 } },
    { slot: 'N',  pod: { x: 50, y: 9  }, card: { x: 50, y: 25 } },
    { slot: 'NE', pod: { x: 80, y: 16 }, card: { x: 67, y: 30 } },
    { slot: 'E',  pod: { x: 87, y: 44 }, card: { x: 72, y: 46 } },
    { slot: 'SE', pod: { x: 86, y: 72 }, card: { x: 71, y: 68 } },
  ],
};

export function getRingPositions(playerCount) {
  const opponents = Math.max(1, Math.min(7, Number(playerCount || 4) - 1));
  return RING_COORDS_BY_OPPONENTS[opponents] || RING_COORDS_BY_OPPONENTS[3];
}

// Relative seat order starting from the local player's left-hand opponent.
export function getRelativeSeatOrder(players, mySeat) {
  const sorted = [...(players || [])].sort(
    (a, b) => Number(a.seat_number || 0) - Number(b.seat_number || 0),
  );
  const myIndex = sorted.findIndex((p) => Number(p.seat_number) === Number(mySeat));
  if (myIndex === -1) return [];
  return [...sorted.slice(myIndex + 1), ...sorted.slice(0, myIndex)];
}
