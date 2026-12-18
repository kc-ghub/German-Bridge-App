// src/features/FortyScores/components/TrumpCard.js
// Unified tall trump card widget shared by Portrait and Landscape.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SUIT_SYMBOL } from '../../../core/engines/fortyScoresEngine.js';

export default function TrumpCard({ vm, compact = false, scale = 1 }) {
  const { gs, trumpIsRed, t, playerName } = vm;
  const s = (n) => Math.round(n * scale);
  const baseW = compact ? 72 : 90;
  const baseH = compact ? 58 : 84;
  const baseSuit = compact ? 21 : 28;

  return (
    <View
      style={[
        styles.card,
        {
          width: s(baseW),
          minHeight: s(baseH),
          borderRadius: s(11),
          paddingHorizontal: s(compact ? 5 : 6),
          paddingVertical: s(compact ? 3 : 5),
        },
      ]}
    >
      <Text style={[styles.label, { fontSize: s(8) }]}>{t('board.trump')}</Text>
      <View style={styles.suitLevelWrap}>
        <Text
          style={[
            styles.suit,
            {
              fontSize: s(baseSuit),
              lineHeight: s(baseSuit + 2),
              color: trumpIsRed ? '#DC2626' : '#0F172A',
            },
          ]}
        >
          {gs.trumpSuit ? (SUIT_SYMBOL[gs.trumpSuit] || gs.trumpSuit) : '—'}
        </Text>
        <Text style={[styles.level, { fontSize: s(10), lineHeight: s(12) }]}>
          {t('board.handLevel')} {gs.handLevel || '—'}
        </Text>
      </View>
      <Text style={[styles.by, { fontSize: s(8), maxWidth: s(baseW - 10) }]} numberOfLines={1}>
        {gs.flippedBySeat
          ? t('board.flippedBy', { name: playerName(gs.flippedBySeat) })
          : (gs.trumpSuit ? t('board.trumpFromKitty') : '')}
      </Text>
      {gs.isKittyInvertedBanker ? (
        <Text style={[styles.inverted, { fontSize: s(8) }]}>{t('board.inverted')}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 90,
    minHeight: 84,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: 11,
    paddingHorizontal: 6,
    paddingVertical: 5,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  cardCompact: {
    width: 72,
    minHeight: 58,
    paddingHorizontal: 5,
    paddingVertical: 3,
  },
  label: {
    color: '#475569',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  suitLevelWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  suit: {
    fontSize: 28,
    lineHeight: 30,
    fontWeight: '900',
  },
  suitCompact: {
    fontSize: 21,
    lineHeight: 22,
  },
  level: {
    color: '#0F172A',
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '900',
    marginTop: -1,
  },
  by: {
    color: '#475569',
    fontSize: 8,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 2,
    maxWidth: 78,
  },
  inverted: {
    color: '#B45309',
    fontSize: 8,
    fontWeight: '800',
    marginTop: 1,
  },
});
