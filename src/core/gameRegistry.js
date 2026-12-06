// src/core/gameRegistry.js
// Central game registry. UI and App read config from here instead of hard-coding rules.

import * as germanBridgeEngine from './engines/germanBridgeEngine.js';
import * as fortyScoresEngine from './engines/fortyScoresEngine.js';

export const GAME_TYPES = {
  GERMAN_BRIDGE: 'german_bridge',
  FORTY_SCORES: 'forty_scores',
};

const GERMAN_BRIDGE_CONFIG = {
  id: GAME_TYPES.GERMAN_BRIDGE,
  label: 'German Bridge',
  enabled: true,
  minPlayers: 3,
  maxPlayers: 8,
  defaultPlayers: 4,
  uiConfig: {
    hasBidding: true,
    scoringMode: 'individual',
    hasTrumpCard: true,
  },
  engine: germanBridgeEngine,
};

// Step 4A: engine registered, UI wiring lands in Step 4B (kept disabled until then).
const FORTY_SCORES_CONFIG = {
  id: GAME_TYPES.FORTY_SCORES,
  label: 'Forty Scores',
  enabled: true,
  minPlayers: 4,
  maxPlayers: 4,
  defaultPlayers: 4,
  uiConfig: {
    hasBidding: false,
    scoringMode: 'team',
    hasTrumpCard: true,
  },
  engine: fortyScoresEngine,
};

const GAME_CONFIGS = {
  [GAME_TYPES.GERMAN_BRIDGE]: GERMAN_BRIDGE_CONFIG,
  [GAME_TYPES.FORTY_SCORES]: FORTY_SCORES_CONFIG,
};

export const getGameConfig = (gameType) => {
  const key = typeof gameType === 'string' ? gameType.trim().toLowerCase() : null;
  return GAME_CONFIGS[key] || GERMAN_BRIDGE_CONFIG;
};
