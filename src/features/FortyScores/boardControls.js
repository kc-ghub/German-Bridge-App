// src/features/FortyScores/boardControls.js
// Single source of truth for every HUD / bar control on the 40 Fun board.
// Pure JS (no React Native imports) so scripts/check-board-parity.mjs can
// import and verify it in Node before every build.

export const BOARD_CONTROLS = [
  {
    id: 'exit',
    icon: '✕',
    labelKey: 'board.exit',
    visible: () => true,
    onPress: (actions) => actions.openExit(),
  },
  {
    id: 'rules',
    icon: '📖',
    labelKey: 'board.rules',
    visible: () => true,
    onPress: (actions) => actions.openRules(),
  },
  {
    id: 'history',
    icon: '🕘',
    labelKey: 'board.historyButton',
    visible: () => true,
    onPress: (actions) => actions.openHistory('tricks'),
  },
  {
    id: 'buried',
    icon: '🂠',
    labelKey: 'board.buriedButton',
    visible: (vm) => Boolean(vm.canViewBuried),
    onPress: (actions) => actions.openBuried(),
  },
  {
    id: 'pause',
    icon: (vm) => (vm.pause ? '▶' : '⏸'),
    labelKey: (vm) => (vm.pause ? 'pause.resume' : 'pause.button'),
    active: (vm) => Boolean(vm.pause),
    visible: () => true,
    onPress: (actions) => actions.togglePause(),
  },
  {
    id: 'save',
    icon: '💾',
    labelKey: (vm) => (vm.saveBusy ? 'board.saving' : 'board.save'),
    visible: (vm) => Boolean(vm.isHost),
    disabled: (vm) => !vm.canSaveGame || vm.saveBusy,
    onPress: (actions) => actions.save(),
  },
  {
    id: 'sound',
    icon: (vm) => (vm.isSoundMuted ? '🔇' : '🔊'),
    visible: () => true,
    onPress: (actions) => actions.toggleSound(),
  },
  {
    id: 'layout',
    icon: (vm) => (vm.layoutMode === 'landscape' ? '📱' : '🖥'),
    labelKey: (vm) => (vm.layoutMode === 'landscape'
      ? 'board.layout.portrait'
      : 'board.layout.landscape'),
    highlight: true,
    visible: () => true,
    onPress: (actions) => actions.toggleLayout(),
  },
  {
    id: 'language',
    component: 'LanguageSwitcher',
    visible: () => true,
  },
  {
    id: 'fullscreen',
    component: 'FullscreenButton',
    visible: () => true,
  },
];

export const BOARD_CONTROL_MAP = Object.fromEntries(
  BOARD_CONTROLS.map((control) => [control.id, control]),
);

// Each layout declares placement only — never its own ad-hoc buttons.
export const PORTRAIT_PLACEMENT = {
  topRight: ['language', 'fullscreen', 'sound'],
  row2: ['history', 'pause', 'buried', 'save', 'rules', 'layout'],
  bottom: ['exit'],
};

export const LANDSCAPE_PLACEMENT = {
  topLeft: ['exit', 'rules', 'history', 'pause', 'save', 'layout', 'language', 'fullscreen'],
  bottomRight: ['buried', 'sound'],
};
