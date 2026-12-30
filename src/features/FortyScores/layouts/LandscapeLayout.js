// src/features/FortyScores/layouts/LandscapeLayout.js
// Thin Landscape table layout for 40 Fun — pure 2D Flexbox, fixed table heights,
// theme-driven wood/felt tokens, and shared building blocks.
import React, { useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, Platform, ScrollView, StyleSheet, Text,
  TouchableOpacity, View, useWindowDimensions,
} from 'react-native';
import { PHASES } from '../../../core/engines/fortyScoresEngine.js';
import { useTheme } from '../../../theme/ThemeContext';
import { LANDSCAPE_PLACEMENT } from '../boardControls';
import BoardControls from '../components/BoardControls';
import BombCelebration from '../components/BombCelebration';
import FortyCard, { AnimatedDropSlot, AnimatedHandCard } from '../components/FortyCard';
import PhasePanel from '../components/PhasePanel';
import PrimaryAction from '../components/PrimaryAction';
import SeatPod from '../components/SeatPod';
import SelectionHint from '../components/SelectionHint';
import TableNotice from '../components/TableNotice';
import TrumpCard from '../components/TrumpCard';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export default function LandscapeLayout({ vm, actions }) {
  const { theme } = useTheme();
  const { width: rawWidth, height: rawHeight } = useWindowDimensions();
  const isRotated = Platform.OS === 'web' && rawHeight > rawWidth && rawWidth > 0;
  const width = isRotated ? rawHeight : rawWidth;
  const height = isRotated ? rawWidth : rawHeight;
  const compactHeight = height < 500;
  const rawScale = Math.min(height / 400, width / 850);
  const uiScale = Math.max(0.92, Math.min(1.85, rawScale));
  const hudScale = Math.max(0.95, Math.min(1.4, rawScale));
  const flickAnim = useRef(new Animated.Value(0)).current;
  const [handContainerWidth, setHandContainerWidth] = useState(0);
  const styles = useMemo(
    () => createStyles(theme, compactHeight, width, uiScale, hudScale),
    [theme, compactHeight, width, uiScale, hudScale],
  );

  const { gs, phase, t, myHand } = vm;

  // Enlarged hand cards + exact measured overlap so 12 and 16 cards fit with zero right-edge clipping.
  const baseCardW = myHand.length > 15 ? 48 : compactHeight ? 52 : 60;
  const baseCardH = myHand.length > 15 ? 70 : compactHeight ? 74 : 92;
  const handCardWidth = Math.round(baseCardW * uiScale);
  const handCardHeight = Math.round(baseCardH * uiScale);
  const hasTrumpGap = vm.firstSideIndex > 0 && vm.firstSideIndex < myHand.length;
  const trumpGapExtra = hasTrumpGap ? Math.round(10 * uiScale) : 0;
  const fallbackHandWidth = Math.max(220, width - Math.round((width < 720 ? 320 : 420) * uiScale));
  const usableHandWidth = Math.max(handCardWidth, (handContainerWidth > 0 ? handContainerWidth : fallbackHandWidth) - 12);
  const maxExposed = Math.round(44 * uiScale);
  const fitExposed = myHand.length > 1
    ? Math.floor((usableHandWidth - handCardWidth - trumpGapExtra) / (myHand.length - 1))
    : maxExposed;
  const exposed = Math.max(8, Math.min(maxExposed, fitExposed));
  const overlap = myHand.length > 1 ? -(handCardWidth - exposed) : 0;
  const infoCardScale = Math.min(uiScale, 1.55);
  const attackerPoints = gs.capturedPoints?.[vm.attackerTeam] ?? 0;

  const triggerFlickThen = (callback) => {
    flickAnim.setValue(0);
    Animated.sequence([
      Animated.timing(flickAnim, {
        toValue: -26,
        duration: 110,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(flickAnim, {
        toValue: 0,
        duration: 90,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
    callback?.();
  };

  const showTrickTable = phase === PHASES.PLAYING || vm.showingFinalTrick;
  const trickSource = vm.showingFinalTrick ? vm.lastTrick?.plays : null;

  const renderTrickDropZone = (quadrant) => {
    const entry = vm.playFor(quadrant, trickSource);
    if (!entry) return null;
    const playKey = `${quadrant}:${gs.handNumber || 0}:${entry.cards.map((c) => c.id).join(',')}`;
    return (
      <AnimatedDropSlot quadrant={quadrant} playKey={playKey} style={styles.dropSlotInner}>
        <View style={styles.dropCardsRow}>
          {entry.cards.map((card, idx) => (
            <FortyCard
              key={card.id}
              card={card}
              size={compactHeight ? 'mini' : 'trick'}
              scale={uiScale}
              fan
              fanOverlap={-18}
              index={idx}
              language={vm.language}
              trumpTagText={t('board.trumpTag')}
            />
          ))}
        </View>
      </AnimatedDropSlot>
    );
  };

  const turnLine = phase === PHASES.PLAYING
    ? vm.turnBanner
    : phase === PHASES.BURYING
      ? `${t('board.phase.burying')} (${vm.buriedCount}/6)`
      : '';

  const webFeltStyle = Platform.OS === 'web'
    ? {
        backgroundImage: 'radial-gradient(ellipse at 50% 45%, rgba(255,255,255,0.09) 0%, rgba(0,0,0,0.0) 56%, rgba(0,0,0,0.3) 100%)',
        paddingTop: isRotated ? 'max(6px, var(--sai-left, 0px))' : 'max(6px, var(--sai-top, 0px))',
        paddingRight: isRotated ? 'max(10px, var(--sai-top, 0px))' : 'max(10px, var(--sai-right, 0px))',
        paddingBottom: isRotated ? 'max(6px, var(--sai-right, 0px))' : 'max(8px, var(--sai-bottom, 0px))',
        paddingLeft: isRotated ? 'max(10px, var(--sai-bottom, 0px))' : 'max(10px, var(--sai-left, 0px))',
      }
    : null;

  return (
    <View style={styles.root}>
      {vm.canTakeOverHost ? (
        <View style={styles.takeOverBanner}>
          <Text style={styles.takeOverText}>{t('host.offlineTitle')}</Text>
          <TouchableOpacity
            style={[styles.takeOverBtn, vm.loading && styles.disabled]}
            disabled={vm.loading}
            onPress={actions.takeOverHost}
          >
            <Text style={styles.takeOverBtnText}>
              {vm.loading ? t('host.takingOver') : t('host.takeOverBtn')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.woodRail}>
        <View style={[styles.felt, webFeltStyle]}>
          {/* Top Compact Single-Row HUD */}
          <View style={styles.topHud}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.hudScroll}
              contentContainerStyle={styles.hudGroupLeft}
            >
              <BoardControls ids={LANDSCAPE_PLACEMENT.topLeft} vm={vm} actions={actions} tone="landscape" scale={hudScale} />
            </ScrollView>
            <View style={styles.hudGroupRight}>
              <View style={styles.scoreBadge}>
                <Text style={styles.scoreRed}>
                  {t('board.teamA')} {gs.teams?.A?.level || '2'}
                </Text>
                <Text style={styles.scoreDivider}>|</Text>
                <Text style={styles.scoreBlue}>
                  {t('board.teamB')} {gs.teams?.B?.level || '2'}
                </Text>
              </View>
            </View>
          </View>

          {vm.saveNotice ? (
            <View style={styles.saveToast} pointerEvents="none">
              <Text style={styles.saveToastText}>{vm.saveNotice}</Text>
            </View>
          ) : null}

          {vm.errorText ? (
            <View style={styles.errorToast} pointerEvents="none">
              <Text style={styles.errorToastText}>{vm.errorText}</Text>
            </View>
          ) : null}

          {/* North Seat + Tall Portrait-style Trump Card */}
          <View style={styles.northRow}>
            <View style={styles.northSpacer} />
            <View style={styles.northCenter}>
              <SeatPod seat={vm.seatFor('north')} vm={vm} variant="landscape" scale={uiScale} />
            </View>
            <View style={styles.northRight}>
              <View style={styles.northRightCards}>
                <View
                  style={[
                    styles.attackerCard,
                    {
                      width: Math.round((compactHeight ? 72 : 90) * infoCardScale),
                      minHeight: Math.round((compactHeight ? 58 : 84) * infoCardScale),
                      borderRadius: Math.round(11 * infoCardScale),
                      paddingHorizontal: Math.round((compactHeight ? 5 : 6) * infoCardScale),
                      paddingVertical: Math.round((compactHeight ? 3 : 5) * infoCardScale),
                    },
                  ]}
                >
                  <Text style={[styles.attackerCardLabel, { fontSize: Math.round(8 * infoCardScale) }]} numberOfLines={1}>
                    {t('board.attackerScoreTitle')}
                  </Text>
                  <Text
                    style={[
                      styles.attackerCardValue,
                      {
                        fontSize: Math.round((compactHeight ? 21 : 28) * infoCardScale),
                        lineHeight: Math.round((compactHeight ? 23 : 30) * infoCardScale),
                      },
                    ]}
                  >
                    {attackerPoints}
                  </Text>
                  <Text style={[styles.attackerCardTarget, { fontSize: Math.round(9 * infoCardScale) }]}>
                    {t('board.attackerScoreTarget')}
                  </Text>
                </View>
                <TrumpCard vm={vm} compact={compactHeight} scale={infoCardScale} />
              </View>
            </View>
          </View>

          {/* Middle Table Arena: West Seat | Center Drop Zones / PhasePanel | East Seat */}
          <View style={styles.arenaRow}>
            <View style={styles.sideCol}>
              <SeatPod seat={vm.seatFor('west')} vm={vm} variant="landscapeSide" scale={uiScale} />
            </View>

            <View style={styles.centerArena}>
              <View style={styles.centerWatermarkWrap} pointerEvents="none">
                <Text style={styles.watermarkTitle}>
                  {t('games.forty_scores')} • {t('game.hud.desk', { id: vm.currentRoom?.id || '?' })}
                </Text>
                {turnLine ? <Text style={styles.watermarkTurn}>{turnLine}</Text> : null}
              </View>

              {showTrickTable ? (
                <>
                  <View style={styles.dropCross}>
                    <View style={styles.dropNorth}>{renderTrickDropZone('north')}</View>
                    <View style={styles.dropMiddleRow}>
                      <View style={styles.dropWest}>{renderTrickDropZone('west')}</View>
                      <View style={styles.dropEast}>{renderTrickDropZone('east')}</View>
                    </View>
                    <View style={styles.dropSouth}>{renderTrickDropZone('south')}</View>
                  </View>
                  <View style={styles.noticeOverlay} pointerEvents="none">
                    <TableNotice vm={vm} onDark scale={uiScale} />
                  </View>
                  <BombCelebration vm={vm} scale={uiScale} />
                </>
              ) : (
                <View style={styles.overlayWrap}>
                  <PhasePanel vm={vm} actions={actions} tone="landscape" scale={uiScale} />
                </View>
              )}
            </View>

            <View style={styles.sideCol}>
              <SeatPod seat={vm.seatFor('east')} vm={vm} variant="landscapeSide" scale={uiScale} />
            </View>
          </View>

          {/* South Area: Fixed-height Action + Hand Row (Player Info | Cards | Sound & Buried) */}
          <View style={styles.southArea}>
            <View style={styles.actionRow}>
              <PrimaryAction
                vm={vm}
                actions={actions}
                tone="landscape"
                scale={Math.min(uiScale, 1.55)}
                onBeforeCommit={triggerFlickThen}
              />
              <SelectionHint vm={vm} onDark scale={uiScale} />
            </View>

            <View style={styles.handLine}>
              <View style={styles.handSideLeft}>
                <SeatPod seat={vm.seatFor('south')} vm={vm} variant="landscape" scale={uiScale} />
                <Text style={styles.handCountMeta}>
                  {t('game.hand.title')} ({myHand.length})
                  {gs.dealtCount != null && gs.dealtCount < 48 ? ` • ${gs.dealtCount}/48` : ''}
                </Text>
              </View>

              <View
                style={styles.handCenterWrap}
                onLayout={(e) => {
                  const nextW = Math.floor(e.nativeEvent.layout.width);
                  if (nextW > 0 && nextW !== handContainerWidth) setHandContainerWidth(nextW);
                }}
              >
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.handScrollContent}
                  style={[styles.handScroll, { maxHeight: handCardHeight + Math.round((compactHeight ? 24 : 32) * uiScale) }]}
                >
                  <View style={styles.handRow}>
                    {myHand.map((card, idx) => {
                      const isSelected = vm.selected.includes(card.id);
                      const gap = idx === vm.firstSideIndex && vm.firstSideIndex > 0;
                      return (
                        <AnimatedHandCard
                          key={card.id}
                          isSelected={isSelected}
                          flickAnim={flickAnim}
                          scale={uiScale}
                          style={{
                            marginLeft: idx === 0 ? 0 : (gap ? overlap + trumpGapExtra : overlap),
                            zIndex: isSelected ? 99 : idx + 1,
                          }}
                        >
                          <FortyCard
                            card={card}
                            size="hand"
                            scale={uiScale}
                            cardWidth={handCardWidth}
                            cardHeight={handCardHeight}
                            compact={compactHeight || myHand.length > 15}
                            selectable={!vm.isMySeatPaused}
                            isSelected={isSelected}
                            isTrump={vm.isTrumpCard(card)}
                            isEligible={vm.eligibleIds.has(card.id)}
                            language={vm.language}
                            trumpTagText={t('board.trumpTag')}
                            onPress={actions.toggleCard}
                          />
                        </AnimatedHandCard>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>

              <View style={styles.handSideRight}>
                <BoardControls ids={LANDSCAPE_PLACEMENT.bottomRight} vm={vm} actions={actions} tone="landscape" scale={hudScale} />
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme, compactHeight, width, uiScale = 1, hudScale = 1) => {
  const s = (n) => Math.round(n * uiScale);
  const h = (n) => Math.round(n * hudScale);
  return StyleSheet.create({
  root: { flex: 1, width: '100%', height: '100%', alignSelf: 'stretch' },
  rotateBanner: {
    backgroundColor: '#FEF3C7', borderColor: '#F59E0B', borderWidth: 1,
    borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 6, alignItems: 'center',
  },
  rotateBannerText: { color: '#92400E', fontSize: 12, fontWeight: '700' },
  takeOverBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#FEF3C7', borderColor: '#F59E0B', borderWidth: 1,
    borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 6, gap: 8,
  },
  takeOverText: { color: '#92400E', fontSize: 12, fontWeight: '700', flex: 1 },
  takeOverBtn: { backgroundColor: '#D97706', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  takeOverBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  disabled: { opacity: 0.45 },

  woodRail: {
    flex: 1,
    backgroundColor: theme.landscapeRailBg,
    borderRadius: 0,
    paddingTop: compactHeight ? 7 : 10,
    paddingHorizontal: compactHeight ? 7 : 10,
    paddingBottom: 0,
    borderWidth: 0,
  },
  felt: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: theme.landscapeFeltBg,
    borderTopLeftRadius: compactHeight ? 12 : 16,
    borderTopRightRadius: compactHeight ? 12 : 16,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(255, 215, 150, 0.22)',
    paddingHorizontal: compactHeight ? 8 : 12,
    paddingTop: compactHeight ? 4 : 8,
    paddingBottom: compactHeight ? 6 : 8,
    justifyContent: 'space-between',
    position: 'relative',
  },
  topHud: {
    flexShrink: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    flexWrap: 'nowrap', gap: 5, marginBottom: compactHeight ? 2 : 4,
  },
  hudScroll: { flexShrink: 1 },
  hudGroupLeft: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  hudGroupRight: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 4 },
  scoreBadge: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: theme.landscapeHudBg,
    borderRadius: h(8), paddingHorizontal: h(6), paddingVertical: h(4), gap: h(4),
  },
  scoreRed: { color: '#FCA5A5', fontSize: Math.round(10.5 * hudScale), fontWeight: '800' },
  scoreBlue: { color: '#93C5FD', fontSize: Math.round(10.5 * hudScale), fontWeight: '800' },
  scoreDivider: { color: 'rgba(255,255,255,0.35)', fontSize: h(10) },
  pointsBadge: {
    backgroundColor: 'rgba(250, 204, 21, 0.18)', borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.5)', borderRadius: h(8), paddingHorizontal: h(6), paddingVertical: h(4),
  },
  pointsBadgeText: { color: '#FDE047', fontSize: Math.round(10.5 * hudScale), fontWeight: '800' },
  saveToast: {
    position: 'absolute', top: compactHeight ? 34 : 42, alignSelf: 'center',
    backgroundColor: '#065F46', borderWidth: 1, borderColor: '#34D399',
    borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, zIndex: 30,
  },
  saveToastText: { color: '#D1FAE5', fontSize: 11, fontWeight: '800' },
  errorToast: {
    position: 'absolute', top: compactHeight ? 34 : 42, alignSelf: 'center',
    backgroundColor: '#991B1B', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, zIndex: 31,
  },
  errorToastText: { color: '#FEF2F2', fontSize: 11, fontWeight: '700' },

  northRow: {
    flexShrink: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: compactHeight ? 2 : 4,
  },
  northSpacer: { flex: 1 },
  northCenter: { alignItems: 'center', justifyContent: 'center' },
  northRight: { flex: 1, alignItems: 'flex-end', justifyContent: 'center' },
  northRightCards: { flexDirection: 'row', alignItems: 'stretch', gap: s(6) },
  attackerCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  attackerCardLabel: {
    color: '#475569',
    fontWeight: '900',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  attackerCardValue: {
    color: '#0F172A',
    fontWeight: '900',
    marginTop: 1,
  },
  attackerCardTarget: {
    color: '#475569',
    fontWeight: '800',
    marginTop: -1,
  },

  arenaRow: {
    flex: 1,
    minHeight: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 6,
  },
  sideCol: { width: s(width < 720 ? 114 : 156), alignItems: 'center', justifyContent: 'center' },
  centerArena: {
    flex: 1, height: '100%', minHeight: 0, borderRadius: s(16),
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(0, 0, 0, 0.14)', alignItems: 'center',
    justifyContent: 'center', padding: s(4), position: 'relative',
  },
  centerWatermarkWrap: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  watermarkTitle: {
    color: 'rgba(255, 255, 255, 0.22)', fontSize: s(compactHeight ? 13 : 16),
    fontWeight: '900', letterSpacing: 1,
  },
  watermarkTurn: {
    color: 'rgba(226, 232, 240, 0.88)', fontSize: s(11), fontWeight: '700',
    marginTop: 2, textAlign: 'center',
  },
  dropCross: { width: '100%', height: '100%', justifyContent: 'space-between', alignItems: 'center' },
  dropNorth: { flex: 1, minHeight: 0, justifyContent: 'center', alignItems: 'center' },
  dropMiddleRow: {
    width: '100%', flex: 1, minHeight: 0, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 6,
  },
  dropWest: { flex: 1, minHeight: 0, justifyContent: 'center', alignItems: 'flex-start' },
  dropEast: { flex: 1, minHeight: 0, justifyContent: 'center', alignItems: 'flex-end' },
  dropSouth: { flex: 1, minHeight: 0, justifyContent: 'center', alignItems: 'center' },
  dropSlotInner: { alignItems: 'center', justifyContent: 'center' },
  dropCardsRow: { flexDirection: 'row', alignItems: 'center' },
  noticeOverlay: {
    position: 'absolute', left: 16, right: 16, alignItems: 'center',
    justifyContent: 'center', zIndex: 20,
  },
  overlayWrap: { width: '100%', alignItems: 'center', justifyContent: 'center', zIndex: 10 },

  southArea: { flexShrink: 0, marginTop: compactHeight ? 2 : 4 },
  actionRow: {
    height: s(compactHeight ? 28 : 36), flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: s(10), marginBottom: 2,
  },
  handLine: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: s(8),
  },
  handSideLeft: {
    alignItems: 'flex-start',
    justifyContent: 'flex-end',
    gap: 2,
    paddingBottom: 2,
    maxWidth: s(width < 720 ? 140 : 210),
  },
  handSideRight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: h(6),
    paddingBottom: 4,
  },
  handCenterWrap: { flex: 1, minWidth: 0 },
  handScroll: { flex: 1 },
  handScrollContent: {
    flexGrow: 1, justifyContent: 'center', paddingTop: s(compactHeight ? 16 : 20), paddingBottom: 2, paddingHorizontal: 6,
  },
  handRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' },
  handCountMeta: { color: '#CBD5E1', fontSize: s(10), fontWeight: '700' },
  });
};
