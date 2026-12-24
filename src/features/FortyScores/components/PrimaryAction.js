// src/features/FortyScores/components/PrimaryAction.js
// Unified primary floating action button: Flip Trump, Bury 6 Cards, or Play Selected.
import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PHASES } from '../../../core/engines/fortyScoresEngine.js';
import { useTheme } from '../../../theme/ThemeContext';

export default function PrimaryAction({ vm, actions, tone = 'portrait', scale = 1, onBeforeCommit }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme, tone, scale), [theme, tone, scale]);

  if (vm.mySeat == null) return null;

  const fire = (fn) => {
    if (onBeforeCommit) onBeforeCommit(fn);
    else fn();
  };

  if (
    (vm.phase === PHASES.DEALING || vm.phase === PHASES.TRUMP_FLIP)
    && !vm.gs.trumpSuit
    && vm.flipEligible.length > 0
  ) {
    const disabled = !vm.flipSelected || vm.flipPending || vm.isMySeatPaused;
    return (
      <TouchableOpacity
        style={[styles.btn, disabled && styles.disabled]}
        disabled={disabled}
        onPress={actions.flipTrump}
        hitSlop={{ top: 10, bottom: 10, left: 14, right: 14 }}
      >
        <Text style={styles.text}>{vm.t('board.flipTrump')}</Text>
      </TouchableOpacity>
    );
  }

  if (vm.phase === PHASES.BURYING && vm.isBanker) {
    const disabled = vm.selected.length !== 6 || vm.isMySeatPaused || vm.busy;
    return (
      <TouchableOpacity
        style={[styles.btn, disabled && styles.disabled]}
        disabled={disabled}
        onPress={() => fire(actions.burySelected)}
      >
        <Text style={styles.text}>{vm.t('board.buryCount', { count: vm.selected.length })}</Text>
      </TouchableOpacity>
    );
  }

  if (vm.phase === PHASES.PLAYING && vm.isMyTurn) {
    const disabled = vm.selected.length === 0 || !vm.selectionInfo.valid || vm.loading || vm.busy;
    return (
      <View style={styles.actionGroup}>
        {vm.nextBomb ? (
          <TouchableOpacity
            style={[styles.bombBtn, (vm.isMySeatPaused || vm.loading || vm.busy) && styles.disabled]}
            disabled={vm.isMySeatPaused || vm.loading || vm.busy}
            onPress={actions.selectNextBomb}
          >
            <Text style={styles.bombText}>
              {vm.t('board.selectBomb', { rank: vm.nextBomb.rank })}
            </Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={[styles.btn, disabled && styles.disabled]}
          disabled={disabled}
          onPress={() => fire(actions.playSelected)}
        >
          <Text style={styles.text}>{vm.t('board.playSelected')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return null;
}

const createStyles = (theme, tone, scale = 1) => {
  const isLandscape = tone === 'landscape';
  const s = (n) => Math.round(n * scale);
  return StyleSheet.create({
    actionGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: s(8),
    },
    bombBtn: {
      backgroundColor: '#991B1B',
      borderWidth: 1.5,
      borderColor: '#FACC15',
      borderRadius: isLandscape ? 999 : s(12),
      paddingVertical: s(isLandscape ? 6 : 10),
      paddingHorizontal: s(isLandscape ? 14 : 14),
      minHeight: s(isLandscape ? 32 : 44),
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.3,
      shadowRadius: 5,
      elevation: 6,
    },
    bombText: {
      color: '#FEF08A',
      fontSize: s(12),
      fontWeight: '900',
    },
    btn: {
      backgroundColor: isLandscape ? '#F59E0B' : theme.primaryBtn,
      borderWidth: 1.5,
      borderColor: isLandscape ? '#FEF08A' : theme.primaryBorder,
      borderRadius: isLandscape ? 999 : s(12),
      paddingVertical: s(isLandscape ? 6 : 10),
      paddingHorizontal: s(isLandscape ? 20 : 22),
      minHeight: s(isLandscape ? 32 : 44),
      minWidth: s(isLandscape ? 120 : 140),
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.3,
      shadowRadius: 5,
      elevation: 6,
    },
    text: {
      color: isLandscape ? '#111827' : '#FFFFFF',
      fontSize: s(13),
      fontWeight: '900',
    },
    disabled: {
      opacity: 0.45,
    },
  });
};
