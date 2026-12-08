// Shared fixed-seat positions for both tables.
// Local player is always South; opponents fill fixed perimeter slots.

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

// Absolute anchors inside a fixed-height table stage. The slot container is
// responsible for stacking its pod and played card.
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

// Relative seat order starting from the local player's left-hand opponent.
export function getRelativeSeatOrder(players, mySeat) {
  const sorted = [...(players || [])].sort(
    (a, b) => Number(a.seat_number || 0) - Number(b.seat_number || 0),
  );
  const myIndex = sorted.findIndex((p) => Number(p.seat_number) === Number(mySeat));
  if (myIndex === -1) return [];
  return [...sorted.slice(myIndex + 1), ...sorted.slice(0, myIndex)];
}
