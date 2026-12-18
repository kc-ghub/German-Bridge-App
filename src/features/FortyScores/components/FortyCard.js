// src/features/FortyScores/components/FortyCard.js
// Unified card component used by both Portrait and Landscape layouts and modals.
// One place for suit sizes, trump tags, joker labels, and selection lift.
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SUIT_SYMBOL, isJoker } from '../../../core/engines/fortyScoresEngine.js';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const DIRECTION_OFFSET = {
  north: { x: 0, y: -14 },
  south: { x: 0, y: 14 },
  west: { x: -16, y: 0 },
  east: { x: 16, y: 0 },
};

// Module-level animated drop-zone wrapper (never created inside .map()).
export function AnimatedDropSlot({ quadrant, playKey, children, style }) {
  const anim = useRef(new Animated.Value(1)).current;
  const lastKeyRef = useRef(null);

  useEffect(() => {
    if (!playKey || lastKeyRef.current === playKey) return;
    lastKeyRef.current = playKey;
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [playKey, anim]);

  const offset = DIRECTION_OFFSET[quadrant] || { x: 0, y: 0 };

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }),
          transform: [
            { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [1.22, 1] }) },
            { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [offset.x, 0] }) },
            { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [offset.y, 0] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

// Module-level animated hand card wrapper for smooth proportional lift and upward flick.
export function AnimatedHandCard({ isSelected, flickAnim, scale = 1, children, style }) {
  const liftAnim = useRef(new Animated.Value(isSelected ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(liftAnim, {
      toValue: isSelected ? 1 : 0,
      duration: 130,
      easing: Easing.out(Easing.quad),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [isSelected, liftAnim]);

  const liftTranslateY = liftAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -Math.round(18 * scale)],
  });

  return (
    <Animated.View style={[style, { transform: [{ translateY: liftTranslateY }] }]}>
      {isSelected && flickAnim ? (
        <Animated.View style={{ transform: [{ translateY: flickAnim }] }}>
          {children}
        </Animated.View>
      ) : children}
    </Animated.View>
  );
}

export default function FortyCard({
  card,
  size = 'hand', // 'hand' | 'trick' | 'mini'
  scale = 1,
  cardWidth,
  cardHeight,
  compact = false,
  selectable = false,
  isSelected = false,
  staticLift = false, // Portrait uses CSS translateY; Landscape uses AnimatedHandCard
  isTrump = false,
  isEligible = false,
  fan = false,
  fanOverlap = -20,
  stacked = false,
  index = 0,
  gap = false,
  overlap = 0,
  language = 'en',
  trumpTagText = '主',
  onPress,
}) {
  const inHand = size === 'hand';
  const joker = isJoker(card);
  const isBigJoker = card.rank === 'JOKER_BIG';
  const corner = joker ? (isBigJoker ? '★' : '☆') : card.rank;
  const suitSymbol = joker ? (isBigJoker ? '👑' : '🃏') : (SUIT_SYMBOL[card.suit] || '');
  const red = !joker && (card.suit === 'H' || card.suit === 'D');
  const jokerCornerLabel = joker
    ? (language === 'zh-TW'
      ? (isBigJoker ? '大王' : '小王')
      : (isBigJoker ? 'BIG' : 'GREY'))
    : null;

  const baseW = size === 'mini' ? 38 : size === 'trick' ? 42 : 54;
  const baseH = size === 'mini' ? 54 : size === 'trick' ? 62 : 82;
  const finalW = cardWidth != null ? cardWidth : Math.round(baseW * scale);
  const finalH = cardHeight != null ? cardHeight : Math.round(baseH * scale);
  const pad = Math.max(2, Math.round((size === 'mini' ? 2 : size === 'trick' ? 3 : 4) * scale));
  const rankSize = Math.round((compact && inHand ? 11 : 13) * scale);
  const suitCornerSize = Math.round((compact && inHand ? 13 : 16) * scale);
  const centerBase = size === 'mini' ? 18 : size === 'trick' ? 22 : (compact && inHand ? 24 : 32);
  const centerSize = Math.round((joker ? Math.min(centerBase, 22) : centerBase) * scale);

  return (
    <TouchableOpacity
      onPress={() => selectable && onPress?.(card.id)}
      disabled={!selectable}
      activeOpacity={0.9}
      style={[
        styles.card,
        {
          width: finalW,
          height: finalH,
          padding: pad,
          borderRadius: Math.round(8 * scale),
        },
        isTrump && styles.cardTrump,
        isEligible && styles.cardEligible,
        joker && (isBigJoker ? styles.cardJokerBig : styles.cardJokerSmall),
        isSelected && styles.cardSelected,
        isSelected && staticLift && { transform: [{ translateY: -Math.round(14 * scale) }] },
        !inHand && fan && index > 0 && { marginLeft: Math.round(fanOverlap * scale), zIndex: index + 1 },
        !inHand && stacked && index > 0 && { marginTop: -Math.round(34 * scale), zIndex: index + 1 },
        inHand && staticLift && {
          marginLeft: index === 0 ? 0 : (gap ? Math.round(8 * scale) : overlap),
          zIndex: isSelected ? 99 : index + 1,
        },
      ]}
    >
      <View style={[styles.corner, { minWidth: Math.round((compact && inHand ? 14 : 16) * scale) }]}>
        <Text
          style={[
            styles.cornerRank,
            { fontSize: rankSize, lineHeight: rankSize + 1 },
            red && styles.redText,
            joker && (isBigJoker ? styles.jokerBigText : styles.jokerSmallText),
          ]}
        >
          {corner}
        </Text>
        <Text
          style={[
            joker ? styles.jokerCornerLabel : styles.cornerSuit,
            joker
              ? { fontSize: Math.round(8 * scale), lineHeight: Math.round(9 * scale) }
              : { fontSize: suitCornerSize, lineHeight: suitCornerSize + 1 },
            red && styles.redText,
            joker && (isBigJoker ? styles.jokerBigText : styles.jokerSmallText),
          ]}
        >
          {joker ? jokerCornerLabel : suitSymbol}
        </Text>
      </View>

      <Text
        style={[
          styles.centerSymbol,
          { fontSize: centerSize, marginBottom: Math.round((size === 'hand' ? 4 : 2) * scale) },
          red && styles.redText,
        ]}
      >
        {suitSymbol}
      </Text>

      {joker && inHand ? (
        <Text
          style={[
            styles.jokerLabel,
            { fontSize: Math.round(6 * scale) },
            isBigJoker ? styles.jokerLabelBig : styles.jokerLabelSmall,
          ]}
        >
          JOKER
        </Text>
      ) : null}
      {isTrump && !joker ? (
        <Text style={[styles.trumpTag, { fontSize: Math.round(9 * scale) }]}>{trumpTagText}</Text>
      ) : null}
      {card.revealed ? <Text style={styles.revealedDot}>•</Text> : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 54,
    height: 82,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1.2,
    borderColor: '#CBD5E1',
    padding: 4,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.24,
    shadowRadius: 3,
    elevation: 4,
  },
  trickCard: {
    width: 42,
    height: 62,
    padding: 3,
  },
  miniCard: {
    width: 38,
    height: 54,
    padding: 2,
  },
  cardTrump: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  cardEligible: {
    borderColor: '#10B981',
    borderWidth: 2,
  },
  cardSelected: {
    borderColor: '#0284C7',
    borderWidth: 2.2,
    backgroundColor: '#E0F2FE',
    shadowOpacity: 0.45,
  },
  cardSelectedStaticLift: {
    transform: [{ translateY: -14 }],
  },
  cardJokerBig: {
    backgroundColor: '#FEF2F2',
    borderColor: '#DC2626',
    borderWidth: 2,
  },
  cardJokerSmall: {
    backgroundColor: '#E2E8F0',
    borderColor: '#475569',
    borderWidth: 2,
  },
  corner: {
    alignItems: 'center',
    minWidth: 16,
  },
  compactCorner: {
    minWidth: 14,
  },
  cornerRank: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '900',
    lineHeight: 14,
  },
  compactCornerRank: {
    fontSize: 11,
    lineHeight: 12,
  },
  cornerSuit: {
    color: '#0F172A',
    fontSize: 16,
    lineHeight: 17,
  },
  compactCornerSuit: {
    fontSize: 13,
    lineHeight: 14,
  },
  jokerCornerLabel: {
    fontSize: 8,
    lineHeight: 9,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  centerSymbol: {
    color: '#0F172A',
    fontSize: 32,
    alignSelf: 'center',
    marginBottom: 4,
  },
  trickCenterSymbol: {
    fontSize: 22,
    marginBottom: 2,
  },
  miniCenterSymbol: {
    fontSize: 18,
    marginBottom: 1,
  },
  compactCenterSymbol: {
    fontSize: 24,
  },
  centerJoker: {
    fontSize: 20,
    marginBottom: 2,
  },
  redText: {
    color: '#DC2626',
  },
  jokerBigText: {
    color: '#B91C1C',
  },
  jokerSmallText: {
    color: '#334155',
  },
  jokerLabel: {
    position: 'absolute',
    bottom: 1,
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 6,
    fontWeight: '900',
    letterSpacing: 1,
  },
  jokerLabelBig: { color: '#B91C1C' },
  jokerLabelSmall: { color: '#334155' },
  trumpTag: {
    position: 'absolute',
    right: 3,
    bottom: 2,
    fontSize: 9,
    fontWeight: '900',
    color: '#D97706',
  },
  revealedDot: {
    position: 'absolute',
    right: 4,
    top: 2,
    fontSize: 10,
    color: '#0284C7',
  },
});
