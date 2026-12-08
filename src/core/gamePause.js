// Pause is a player availability notice, not a full-table freeze.
// Any player may pause or resume; only one pause may be active.

export function getPause(state) {
  return state?.pause?.active ? state.pause : null;
}

export function isTablePaused(state) {
  return Boolean(getPause(state));
}

export function isSeatPaused(state, seat) {
  const pause = getPause(state);
  if (!pause) return false;
  return Number(pause.bySeat) === Number(seat);
}

export function canPauseTable(state) {
  return Boolean(state) && state.phase !== 'MATCH_OVER' && !getPause(state);
}

export function pauseTable(state, seat, byName, message) {
  if (!state) throw new Error('BAD_STATE');
  if (state.phase === 'MATCH_OVER' || state.phase === 'game_over') throw new Error('MATCH_OVER');
  if (getPause(state)) throw new Error('PAUSE_ACTIVE');

  const pause = {
    active: true,
    bySeat: Number(seat),
    byName: byName || '',
    message: message || '',
    startedAt: Date.now(),
  };

  // Freeze the flip countdown at its current remaining time.
  if (
    state.phase === 'TRUMP_FLIP'
    && !state.trumpSuit
    && Number.isFinite(state.flipDeadlineAt)
  ) {
    pause.flipRemainingMs = Math.max(0, state.flipDeadlineAt - Date.now());
    state.flipDeadlineAt = null;
  }

  state.pause = pause;
  state.version = (state.version || 0) + 1;
  return state;
}

export function resumeTable(state) {
  if (!state) throw new Error('BAD_STATE');
  const pause = getPause(state);
  if (!pause) return state;

  // Restore the frozen flip countdown only if nobody flipped during the pause.
  if (
    state.phase === 'TRUMP_FLIP'
    && !state.trumpSuit
    && Number.isFinite(pause.flipRemainingMs)
  ) {
    state.flipDeadlineAt = Date.now() + pause.flipRemainingMs;
  }

  state.pause = null;
  state.version = (state.version || 0) + 1;
  return state;
}

export function ensureSeatNotPaused(state, seat) {
  if (isSeatPaused(state, seat)) {
    const error = new Error('PLAYER_PAUSED');
    error.code = 'PLAYER_PAUSED';
    throw error;
  }
}
