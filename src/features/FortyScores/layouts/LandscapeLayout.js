// src/features/FortyScores/layouts/LandscapeLayout.js
// Thin Landscape table layout for 40 Fun — pure 2D Flexbox, fixed table heights,
// theme-driven wood/felt tokens, and shared building blocks.
import React, { useMemo, useRef } from 'react';
import {
  Animated, Easing, Platform, ScrollView, StyleSheet, Text,
  TouchableOpacity, View, useWindowDimensions,
} from 'react-native';
import { PHASES } from '../../../core/engines/fortyScoresEngine.js';
import { useTheme } from '../../../theme/ThemeContext';
import { LANDSCAPE_PLACEMENT } from '../boardControls';
import BoardControls from '../components/BoardControls';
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
  const { width, height } = useWindowDimensions();
  const isPortraitViewport = height > width;
  const compactHeight = height < 440;
  const flickAnim = useRef(new Animated.Value(0)).current;
  const feltHeight = Math.max(
    compactHeight ? 336 : 520,
    Math.floor(height - (isPortraitViewport ? 72 : 28)),
  );
  const arenaHeight = Math.max(
    compactHeight ? 136 : 210,
    feltHeight - (compactHeight ? 192 : 268),
  );
  const styles = useMemo(
    () => createStyles(theme, compactHeight, width, feltHeight, arenaHeight),
    [theme, compactHeight, width, feltHeight, arenaHeight],
  );

  const { gs, phase, t, myHand } = vm;

  // Spacious horizontal fan even with 16+ cards during burying.
  const handCardWidth = myHand.length > 15 ? 46 : compactHeight ? 48 : 56;
  const handCardHeight = myHand.length > 15 ? 66 : compactHeight ? 70 : 82;
  const sideAllowance = width < 720 ? 220 : 340;
  const availableHandWidth = Math.max(220, Math.min(width - sideAllowance, 860));
  const exposed = Math.max(
    18,
    Math.min(44, Math.floor((availableHandWidth - handCardWidth) / Math.max(1, myHand.length - 1))),
  );
  const overlap = myHand.length > 1 ? -(handCardWidth - exposed) : 0;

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

  return (
    <View style={styles.root}>
      {isPortraitViewport ? (
        <View style={styles.rotateBanner}>
          <Text style={styles.rotateBannerText}>📱 {t('board.layout.rotateHint')}</Text>
        </View>
      ) : null}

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
        <View style={styles.felt}>
          {/* Top Compact HUD */}
          <View style={styles.topHud}>
            <View style={styles.hudGroupLeft}>
              <BoardControls ids={LANDSCAPE_PLACEMENT.topLeft} vm={vm} actions={actions} tone="landscape" />
            </View>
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
              <View style={styles.pointsBadge}>
                <Text style={styles.pointsBadgeText}>
                  {t('board.attackerPointsLabel', { points: gs.capturedPoints?.[vm.attackerTeam] ?? 0 })}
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
              <SeatPod seat={vm.seatFor('north')} vm={vm} variant="landscape" />
            </View>
            <View style={styles.northRight}>
              <TrumpCard vm={vm} compact={compactHeight} />
            </View>
          </View>

          {/* Middle Table Arena: West Seat | Center Drop Zones / PhasePanel | East Seat */}
          <View style={styles.arenaRow}>
            <View style={styles.sideCol}>
              <SeatPod seat={vm.seatFor('west')} vm={vm} variant="landscapeSide" />
            </View>

            <View style={styles.centerArena}>
              <View style={styles.centerWatermarkWrap} pointerEvents="none">
                <Text style={styles.watermarkTitle}>
                  四十分 • {t('game.hud.desk', { id: vm.currentRoom?.id || '?' })}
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
                    <TableNotice vm={vm} onDark />
                  </View>
                </>
              ) : (
                <View style={styles.overlayWrap}>
                  <PhasePanel vm={vm} actions={actions} tone="landscape" />
                </View>
              )}
            </View>

            <View style={styles.sideCol}>
              <SeatPod seat={vm.seatFor('east')} vm={vm} variant="landscapeSide" />
            </View>
          </View>

          {/* South Area: Fixed-height Action + Hand Row (Player Info | Cards | Sound & Buried) */}
          <View style={styles.southArea}>
            <View style={styles.actionRow}>
              <PrimaryAction
                vm={vm}
                actions={actions}
                tone="landscape"
                onBeforeCommit={triggerFlickThen}
              />
              <SelectionHint vm={vm} onDark />
            </View>

            <View style={styles.handLine}>
              <View style={styles.handSideLeft}>
                <SeatPod seat={vm.seatFor('south')} vm={vm} variant="landscape" />
                <Text style={styles.handCountMeta}>
                  {t('game.hand.title')} ({myHand.length})
                  {gs.dealtCount != null && gs.dealtCount < 48 ? ` • ${gs.dealtCount}/48` : ''}
                </Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.handScrollContent}
                style={styles.handScroll}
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
                        style={{
                          marginLeft: idx === 0 ? 0 : (gap ? 10 : overlap),
                          zIndex: isSelected ? 99 : idx + 1,
                        }}
                      >
                        <FortyCard
                          card={card}
                          size="hand"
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

              <View style={styles.handSideRight}>
                <BoardControls ids={LANDSCAPE_PLACEMENT.bottomRight} vm={vm} actions={actions} tone="landscape" />
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme, compactHeight, width, feltHeight, arenaHeight) => StyleSheet.create({
  root: { width: '100%', alignSelf: 'stretch' },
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
    backgroundColor: theme.landscapeRailBg,
    borderRadius: 24,
    padding: compactHeight ? 6 : 10,
    borderWidth: 2,
    borderColor: theme.landscapeRailBorder,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
  },
  felt: {
    backgroundColor: theme.landscapeFeltBg,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: theme.landscapeFeltBorder,
    paddingHorizontal: compactHeight ? 8 : 12,
    paddingVertical: compactHeight ? 6 : 10,
    height: feltHeight,
    justifyContent: 'space-between',
    position: 'relative',
  },
  topHud: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    flexWrap: 'wrap', gap: 6, marginBottom: compactHeight ? 2 : 4,
  },
  hudGroupLeft: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  hudGroupRight: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  scoreBadge: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: theme.landscapeHudBg,
    borderRadius: 9, paddingHorizontal: 8, paddingVertical: 4, gap: 5,
  },
  scoreRed: { color: '#FCA5A5', fontSize: 12, fontWeight: '800' },
  scoreBlue: { color: '#93C5FD', fontSize: 12, fontWeight: '800' },
  scoreDivider: { color: 'rgba(255,255,255,0.35)', fontSize: 11 },
  pointsBadge: {
    backgroundColor: 'rgba(250, 204, 21, 0.18)', borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.5)', borderRadius: 9, paddingHorizontal: 8, paddingVertical: 4,
  },
  pointsBadgeText: { color: '#FDE047', fontSize: 11, fontWeight: '800' },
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
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: compactHeight ? 2 : 4,
  },
  northSpacer: { flex: 1 },
  northCenter: { alignItems: 'center', justifyContent: 'center' },
  northRight: { flex: 1, alignItems: 'flex-end', justifyContent: 'center' },

  arenaRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    height: arenaHeight, gap: 6,
  },
  sideCol: { width: width < 720 ? 116 : 156, alignItems: 'center', justifyContent: 'center' },
  centerArena: {
    flex: 1, height: arenaHeight - 4, borderRadius: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(0, 0, 0, 0.14)', alignItems: 'center',
    justifyContent: 'center', padding: 6, position: 'relative',
  },
  centerWatermarkWrap: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  watermarkTitle: {
    color: 'rgba(255, 255, 255, 0.22)', fontSize: compactHeight ? 13 : 16,
    fontWeight: '900', letterSpacing: 1,
  },
  watermarkTurn: {
    color: 'rgba(226, 232, 240, 0.88)', fontSize: 11, fontWeight: '700',
    marginTop: 2, textAlign: 'center',
  },
  dropCross: { width: '100%', height: '100%', justifyContent: 'space-between', alignItems: 'center' },
  dropNorth: { height: compactHeight ? 42 : 60, justifyContent: 'center', alignItems: 'center' },
  dropMiddleRow: {
    width: '100%', height: compactHeight ? 44 : 62, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 6,
  },
  dropWest: { height: compactHeight ? 42 : 60, justifyContent: 'center', alignItems: 'flex-start' },
  dropEast: { height: compactHeight ? 42 : 60, justifyContent: 'center', alignItems: 'flex-end' },
  dropSouth: { height: compactHeight ? 42 : 60, justifyContent: 'center', alignItems: 'center' },
  dropSlotInner: { alignItems: 'center', justifyContent: 'center' },
  dropCardsRow: { flexDirection: 'row', alignItems: 'center' },
  noticeOverlay: {
    position: 'absolute', left: 16, right: 16, alignItems: 'center',
    justifyContent: 'center', zIndex: 20,
  },
  overlayWrap: { width: '100%', alignItems: 'center', justifyContent: 'center', zIndex: 10 },

  southArea: { marginTop: compactHeight ? 2 : 4 },
  actionRow: {
    height: compactHeight ? 34 : 38, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 10, marginBottom: 2,
  },
  handLine: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
  },
  handSideLeft: {
    alignItems: 'flex-start',
    justifyContent: 'flex-end',
    gap: 3,
    paddingBottom: 4,
    maxWidth: width < 720 ? 140 : 210,
  },
  handSideRight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    paddingBottom: 6,
  },
  handScroll: { flex: 1, maxHeight: compactHeight ? 100 : 114 },
  handScrollContent: {
    flexGrow: 1, justifyContent: 'center', paddingTop: 22, paddingBottom: 4, paddingHorizontal: 6,
  },
  handRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' },
  handCountMeta: { color: '#CBD5E1', fontSize: 10, fontWeight: '700' },
});
