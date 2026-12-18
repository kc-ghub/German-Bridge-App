// src/features/FortyScores/components/SeatPod.js
// Unified player info box: shows name, team + level, Banker crown, Host badge,
// Paused status, and active turn highlight consistently in Portrait & Landscape.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../../theme/ThemeContext';

export default function SeatPod({
  seat,
  vm,
  variant = 'portrait', // 'portrait' | 'landscape' | 'landscapeSide'
  scale = 1,
}) {
  const { theme } = useTheme();
  const isLandscape = variant !== 'portrait';
  const styles = useMemo(() => createStyles(theme, scale), [theme, scale]);

  const info = vm.seatInfo(seat);
  if (!info) return <View style={styles.empty} />;

  const isRedTeam = info.team === 'A';
  const levelText = `${info.teamLabel} · ${vm.t('board.levelShort', { level: info.teamLevel })}`;

  const wrapBankerFrame = (node) => (
    info.isBanker ? (
      <View style={[styles.bankerFrame, variant === 'landscapeSide' && styles.landscapeSide]}>
        {node}
      </View>
    ) : node
  );

  if (!isLandscape) {
    return wrapBankerFrame(
      <View
        style={[
          styles.portraitPod,
          info.isActive && styles.portraitActive,
          info.isPaused && styles.portraitPaused,
        ]}
      >
        <Text style={styles.portraitName} numberOfLines={1}>{info.nickname}</Text>
        <Text
          style={styles.portraitLevel}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          {levelText}
        </Text>
        <View style={styles.badgeRow}>
          {info.isBanker ? <Text style={styles.crown}>👑 {vm.t('board.banker')}</Text> : null}
          {info.isTableHost ? <Text style={styles.hostBadge}>🏠 {vm.t('board.host')}</Text> : null}
          {info.isPaused ? <Text style={styles.pausedText}>⏸ {vm.t('pause.short')}</Text> : null}
        </View>
      </View>,
    );
  }

  return wrapBankerFrame(
    <View
      style={[
        styles.landscapePod,
        variant === 'landscapeSide' && styles.landscapeSide,
        info.isActive && styles.landscapeActive,
        info.isPaused && styles.landscapePaused,
      ]}
    >
      <View style={[styles.avatarDot, isRedTeam ? styles.avatarRed : styles.avatarBlue]}>
        <Text style={styles.avatarInitial}>
          {(info.nickname || 'P').slice(0, 1).toUpperCase()}
        </Text>
      </View>
      <View style={styles.seatMeta}>
        <View style={styles.nameRow}>
          <Text style={styles.landscapeName} numberOfLines={1}>{info.nickname}</Text>
          {info.isBanker ? (
            <Text style={styles.crownLandscape}>👑 {vm.t('board.banker')}</Text>
          ) : null}
        </View>
        <View style={styles.subRow}>
          <Text
            style={[styles.teamTag, isRedTeam ? styles.teamTagRed : styles.teamTagBlue]}
            numberOfLines={1}
          >
            {levelText}
          </Text>
          {info.isTableHost ? (
            <Text style={styles.hostBadgeLandscape}>🏠 {vm.t('board.host')}</Text>
          ) : null}
          {info.isPaused ? (
            <Text style={styles.pausedTextLandscape}>⏸ {vm.t('pause.short')}</Text>
          ) : null}
        </View>
      </View>
    </View>,
  );
}

const createStyles = (theme, scale = 1) => {
  const s = (n) => Math.round(n * scale);
  return StyleSheet.create({
  empty: { width: s(88), minHeight: s(44) },
  bankerFrame: {
    borderWidth: 2,
    borderColor: '#FACC15',
    backgroundColor: 'rgba(250, 204, 21, 0.18)',
    borderRadius: s(15),
    padding: Math.max(2, s(3)),
    shadowColor: '#FACC15',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 6,
    elevation: 5,
  },
  portraitPod: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.surfaceBorder,
    borderRadius: s(10),
    paddingVertical: s(6),
    paddingHorizontal: s(8),
    minWidth: s(92),
    maxWidth: s(136),
    alignItems: 'center',
  },
  portraitActive: {
    backgroundColor: theme.podActiveBg,
    borderColor: theme.podActiveBorder,
    borderWidth: 2,
  },
  portraitPaused: {
    borderColor: '#F59E0B',
    backgroundColor: theme.podPausedBg,
  },
  portraitName: { color: theme.text, fontSize: s(11), fontWeight: '800' },
  portraitLevel: { color: theme.mutedText, fontSize: s(9), fontWeight: '700', marginTop: 1 },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: s(3),
    marginTop: 2,
  },
  crown: { color: theme.warnText, fontSize: s(9), fontWeight: '800' },
  hostBadge: {
    color: theme.warnPillText,
    backgroundColor: theme.podPausedBg,
    borderRadius: 4,
    paddingHorizontal: s(4),
    paddingVertical: 1,
    fontSize: s(8),
    fontWeight: '800',
  },
  pausedText: { color: '#FBBF24', fontSize: s(9), fontWeight: '800' },

  landscapePod: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.landscapePodBg,
    borderRadius: s(12),
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: s(8),
    paddingVertical: s(5),
    gap: s(6),
    maxWidth: s(230),
  },
  landscapeSide: { width: '100%' },
  landscapeActive: {
    borderColor: '#FACC15',
    backgroundColor: 'rgba(30, 41, 59, 0.92)',
  },
  landscapePaused: {
    opacity: 0.8,
    borderColor: '#F59E0B',
  },
  avatarDot: {
    width: s(24),
    height: s(24),
    borderRadius: s(12),
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRed: { backgroundColor: '#DC2626' },
  avatarBlue: { backgroundColor: '#2563EB' },
  avatarInitial: { color: '#FFFFFF', fontSize: s(11), fontWeight: '900' },
  seatMeta: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: s(4) },
  landscapeName: { color: '#F8FAFC', fontSize: s(11), fontWeight: '800', flexShrink: 1 },
  crownLandscape: { color: '#FDE047', fontSize: s(9), fontWeight: '800' },
  subRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: s(4), marginTop: 1 },
  teamTag: { fontSize: s(10), fontWeight: '800' },
  teamTagRed: { color: '#FCA5A5' },
  teamTagBlue: { color: '#93C5FD' },
  hostBadgeLandscape: {
    color: '#FDE047',
    backgroundColor: 'rgba(234, 179, 8, 0.22)',
    borderRadius: 5,
    paddingHorizontal: s(4),
    paddingVertical: 1,
    fontSize: s(9),
    fontWeight: '800',
  },
  pausedTextLandscape: { color: '#FBBF24', fontSize: s(9), fontWeight: '800' },
  });
};
