// src/features/FortyScores/components/SelectionHint.js
// Shows selection validity (both valid combo name and invalid-play warning).
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PHASES } from '../../../core/engines/fortyScoresEngine.js';
import { useTheme } from '../../../theme/ThemeContext';

export default function SelectionHint({ vm, onDark = false }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme, onDark), [theme, onDark]);

  const show = vm.phase === PHASES.PLAYING && vm.selectedCards.length > 0 && vm.selectionInfo.label;

  return (
    <View style={styles.slot}>
      {show ? (
        <Text style={[styles.pill, !vm.selectionInfo.valid && styles.invalid]}>
          {vm.selectionInfo.label}
        </Text>
      ) : null}
    </View>
  );
}

const createStyles = (theme, onDark) => StyleSheet.create({
  slot: {
    height: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pill: {
    color: onDark ? '#7DD3FC' : theme.accent,
    backgroundColor: onDark ? 'rgba(15, 23, 42, 0.72)' : 'transparent',
    borderRadius: 999,
    paddingHorizontal: onDark ? 10 : 0,
    paddingVertical: onDark ? 2 : 0,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  invalid: {
    color: onDark ? '#FCA5A5' : theme.dangerText,
    backgroundColor: onDark ? 'rgba(127, 29, 29, 0.85)' : 'transparent',
  },
});
