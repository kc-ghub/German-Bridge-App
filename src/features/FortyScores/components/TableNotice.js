// src/features/FortyScores/components/TableNotice.js
// Unified table banner: pause > throw fault > trick won > active trick points.
import React, { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTheme } from '../../../theme/ThemeContext';

export default function TableNotice({ vm, onDark = false, scale = 1 }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme, onDark, scale), [theme, onDark, scale]);
  const notice = vm.tableNotice;
  if (!notice) return null;

  if (notice.kind === 'pause') {
    return <Text style={styles.pause}>{notice.text}</Text>;
  }
  if (notice.kind === 'fault') {
    return <Text style={styles.fault}>{notice.text}</Text>;
  }
  if (notice.kind === 'trickWon') {
    return <Text style={styles.trickWon}>{notice.text}</Text>;
  }
  return <Text style={styles.points}>{notice.text}</Text>;
}

const createStyles = (theme, onDark, scale = 1) => {
  const s = (n) => Math.round(n * scale);
  return StyleSheet.create({
  pause: {
    color: '#FEF3C7',
    backgroundColor: 'rgba(120, 53, 15, 0.94)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: s(8),
    paddingVertical: s(5),
    paddingHorizontal: s(10),
    fontSize: s(11),
    fontWeight: '800',
    textAlign: 'center',
  },
  fault: {
    backgroundColor: onDark ? '#991B1B' : theme.dangerBg,
    color: onDark ? '#FEF2F2' : theme.dangerText,
    borderWidth: 1,
    borderColor: onDark ? '#EF4444' : theme.dangerBorder,
    fontSize: s(11),
    fontWeight: '700',
    paddingVertical: s(5),
    paddingHorizontal: s(10),
    borderRadius: s(8),
    textAlign: 'center',
  },
  trickWon: {
    color: onDark ? '#FDE047' : theme.warnPillText,
    backgroundColor: onDark ? 'rgba(15, 23, 42, 0.8)' : 'transparent',
    borderRadius: 999,
    paddingHorizontal: onDark ? s(10) : 0,
    paddingVertical: onDark ? s(3) : 0,
    fontSize: s(12),
    fontWeight: '800',
    textAlign: 'center',
  },
  points: {
    alignSelf: 'center',
    backgroundColor: onDark ? 'rgba(15, 23, 42, 0.72)' : theme.podPausedBg,
    borderWidth: 1,
    borderColor: onDark ? 'rgba(250, 204, 21, 0.55)' : theme.podPausedBorder,
    borderRadius: 999,
    paddingHorizontal: s(10),
    paddingVertical: s(2),
    color: onDark ? '#FDE047' : theme.warnPillText,
    fontSize: s(10),
    fontWeight: '800',
    textAlign: 'center',
  },
  });
};
