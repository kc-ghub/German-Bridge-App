// src/core/rankSystem.js

export const RANK_TIERS = [
  { key: 'bronze', icon: '🥉', min: 0, max: 99, color: '#b45309', bg: '#fef3c7', border: '#f59e0b' },
  { key: 'silver', icon: '🥈', min: 100, max: 299, color: '#475569', bg: '#f1f5f9', border: '#94a3b8' },
  { key: 'gold', icon: '🥇', min: 300, max: 599, color: '#a16207', bg: '#fef08a', border: '#eab308' },
  { key: 'platinum', icon: '💠', min: 600, max: 999, color: '#0369a1', bg: '#e0f2fe', border: '#38bdf8' },
  { key: 'diamond', icon: '💎', min: 1000, max: 1499, color: '#6d28d9', bg: '#ede9fe', border: '#8b5cf6' },
  { key: 'master', icon: '👑', min: 1500, max: null, color: '#be123c', bg: '#ffe4e6', border: '#f43f5e' },
];

export const EMPTY_PROFILE_STATS = {
  score: 0,
  games_played: 0,
  wins: 0,
  gb_games: 0,
  gb_wins: 0,
  fs_games: 0,
  fs_wins: 0,
};

export function getRankForScore(rawScore = 0) {
  const score = Math.max(0, Number(rawScore) || 0);
  let idx = 0;
  for (let i = RANK_TIERS.length - 1; i >= 0; i -= 1) {
    if (score >= RANK_TIERS[i].min) {
      idx = i;
      break;
    }
  }
  const tier = RANK_TIERS[idx];
  const nextTier = RANK_TIERS[idx + 1] || null;
  const progressPct = nextTier
    ? Math.min(100, Math.max(0, Math.round(((score - tier.min) / (nextTier.min - tier.min)) * 100)))
    : 100;

  return {
    ...tier,
    score,
    nextTier,
    pointsToNext: nextTier ? Math.max(0, nextTier.min - score) : 0,
    progressPct,
  };
}

export function formatWinRate(gamesPlayed = 0, wins = 0) {
  const games = Math.max(0, Number(gamesPlayed) || 0);
  const w = Math.max(0, Number(wins) || 0);
  if (games === 0) return 0;
  return Math.round((w / games) * 100);
}

/**
 * Builds an idempotent match-result payload when a room reaches its terminal phase.
 * Returns null if the match is not over or has no registered (non-anonymous) members.
 */
export function buildMatchStatsPayload(room) {
  if (!room?.id || !room?.game_state) return null;
  const gs = room.game_state;
  const gameType = room.game_type === 'forty_scores' ? 'forty_scores' : 'german_bridge';
  const players = Array.isArray(gs.players) ? gs.players : [];
  const members = players.filter((p) => p?.user_id && p.is_anonymous === false);
  if (members.length === 0) return null;

  if (gameType === 'forty_scores') {
    if (gs.phase !== 'MATCH_OVER' || !gs.matchWinner) return null;
    const matchKey = `fs:${room.id}:${gs.handNumber || 1}:${gs.matchWinner}:${gs.bankerSeat || 1}`;
    const results = members.map((p) => {
      const team = p.seat_number % 2 === 1 ? 'A' : 'B';
      return { user_id: p.user_id, won: team === gs.matchWinner };
    });
    return { matchKey, roomId: room.id, gameType, results };
  }

  if (gs.phase !== 'game_over') return null;
  const scores = gs.cumulativeScores || {};
  const topScore = players.reduce(
    (best, p) => Math.max(best, Number(scores[p.user_id] ?? 0)),
    -Infinity,
  );
  const matchKey = `gb:${room.id}:${gs.totalRounds || 0}:${(gs.scoreHistory || []).length}:${topScore}`;
  const results = members.map((p) => ({
    user_id: p.user_id,
    won: Number(scores[p.user_id] ?? 0) === topScore,
  }));
  return { matchKey, roomId: room.id, gameType, results };
}
