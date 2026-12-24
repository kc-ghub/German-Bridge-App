// src/features/FortyScores/layouts/PortraitLayout.js
// Thin Portrait layout shell for 40 Fun — arranges shared components only.
import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { PHASES, SUIT_SYMBOL } from '../../../core/engines/fortyScoresEngine.js';
import { useTheme } from '../../../theme/ThemeContext';
import { PORTRAIT_PLACEMENT } from '../boardControls';
import BoardControls from '../components/BoardControls';
import BombCelebration from '../components/BombCelebration';
import FortyCard from '../components/FortyCard';
import PhasePanel from '../components/PhasePanel';
import PrimaryAction from '../components/PrimaryAction';
import SeatPod from '../components/SeatPod';
import SelectionHint from '../components/SelectionHint';
import TableNotice from '../components/TableNotice';
import TrumpCard from '../components/TrumpCard';

export default function PortraitLayout({ vm, actions }) {
  const { theme } = useTheme();
  const { width, height } = useWindowDimensions();
  const portraitScale = Math.max(1, Math.min(1.45, Math.min(width / 480, height / 820)));
  const hudScale = Math.min(portraitScale, 1.3);
  const styles = useMemo(() => createStyles(theme, portraitScale), [theme, portraitScale]);
  const { gs, phase, t, myHand } = vm;

  const baseCardW = myHand.length > 15 ? 46 : 54;
  const handCardWidth = Math.round(baseCardW * portraitScale);
  const compactHand = baseCardW < 50;
  const handArea = Math.max(220, width - Math.round(28 * portraitScale));
  const exposed = Math.max(
    Math.round(12 * portraitScale),
    Math.min(
      Math.round(30 * portraitScale),
      Math.floor((handArea - handCardWidth) / Math.max(1, myHand.length - 1)),
    ),
  );
  const overlap = myHand.length > 1 ? -(handCardWidth - exposed) : 0;

  const renderTrickSlot = (quadrant, sourceOverride = null) => {
    const entry = vm.playFor(quadrant, sourceOverride);
    if (!entry) return null;
    const isHorizontal = quadrant === 'south' || quadrant === 'north';
    return (
      <View
        style={styles.trickPlay}
        accessibilityLabel={`${vm.playerName(entry.seat)} played ${entry.cards.map((c) => `${c.rank}${SUIT_SYMBOL[c.suit] || ''}`).join(', ')}`}
      >
        <View style={isHorizontal ? styles.trickPlayRow : styles.trickPlayColumn}>
          {entry.cards.map((card, idx) => (
            <FortyCard
              key={card.id}
              card={card}
              size="trick"
              scale={portraitScale}
              fan={isHorizontal}
              stacked={!isHorizontal}
              index={idx}
              language={vm.language}
              trumpTagText={t('board.trumpTag')}
            />
          ))}
        </View>
      </View>
    );
  };

  const showTrickTable = phase === PHASES.PLAYING || vm.showingFinalTrick;
  const trickSource = vm.showingFinalTrick ? vm.lastTrick?.plays : null;

  return (
    <View style={styles.board}>
      <View style={styles.hud}>
        <View style={styles.hudRow}>
          <View style={styles.hudInfo}>
            <Text style={styles.hudTitle}>{t('game.hud.desk', { id: vm.currentRoom?.id || '?' })}</Text>
            <Text style={styles.hudAttackerPoints}>
              {t('board.attackerPointsLabel', { points: gs.capturedPoints?.[vm.attackerTeam] ?? 0 })}
            </Text>
          </View>
          <View style={styles.hudRowActions}>
            <BoardControls ids={PORTRAIT_PLACEMENT.topRight} vm={vm} actions={actions} tone="portrait" scale={hudScale} />
          </View>
        </View>
        <View style={styles.hudRow2}>
          <BoardControls ids={PORTRAIT_PLACEMENT.row2} vm={vm} actions={actions} tone="portrait" scale={hudScale} />
        </View>
      </View>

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

      {vm.saveNotice ? <Text style={styles.notice}>{vm.saveNotice}</Text> : null}
      {vm.errorText ? <Text style={styles.error}>{vm.errorText}</Text> : null}

      <View style={styles.table}>
        <View style={styles.topRow}>
          <View style={styles.turnCard}>
            <Text style={styles.turnCardText} numberOfLines={4}>{vm.topTurnText}</Text>
          </View>
          <View style={styles.northSlot}>
            <SeatPod seat={vm.seatFor('north')} vm={vm} variant="portrait" scale={portraitScale} />
          </View>
          <TrumpCard vm={vm} scale={portraitScale} />
        </View>

        <View style={styles.middleRow}>
          <View style={styles.sidePod}>
            <SeatPod seat={vm.seatFor('west')} vm={vm} variant="portrait" scale={portraitScale} />
          </View>
          <View style={styles.center}>
            {showTrickTable ? (
              <View>
                {vm.showingFinalTrick ? (
                  <Text style={styles.centerTitle}>{t('board.phase.complete')}</Text>
                ) : null}
                <View style={styles.trickStage}>
                  <View style={[styles.trickAnchor, styles.anchorNorth]}>
                    {renderTrickSlot('north', trickSource)}
                  </View>
                  <View style={[styles.trickAnchor, styles.anchorWest]}>
                    {renderTrickSlot('west', trickSource)}
                  </View>
                  <View style={[styles.trickAnchor, styles.anchorEast]}>
                    {renderTrickSlot('east', trickSource)}
                  </View>
                  <View style={[styles.trickAnchor, styles.anchorSouth]}>
                    {renderTrickSlot('south', trickSource)}
                  </View>
                  <View style={styles.tableNoticeSlot} pointerEvents="none">
                    <TableNotice vm={vm} scale={portraitScale} />
                  </View>
                  <BombCelebration vm={vm} scale={portraitScale} />
                </View>
                <SelectionHint vm={vm} scale={portraitScale} />
              </View>
            ) : (
              <PhasePanel vm={vm} actions={actions} tone="portrait" scale={portraitScale} />
            )}
          </View>
          <View style={styles.sidePod}>
            <SeatPod seat={vm.seatFor('east')} vm={vm} variant="portrait" scale={portraitScale} />
          </View>
        </View>

        <View style={styles.southRow}>
          <SeatPod seat={vm.seatFor('south')} vm={vm} variant="portrait" scale={portraitScale} />
        </View>

        <View style={styles.floatingActionSlot} pointerEvents="box-none">
          <PrimaryAction vm={vm} actions={actions} tone="portrait" scale={portraitScale} />
        </View>
      </View>

      <View style={styles.handSection}>
        <Text style={styles.handTitle}>
          {t('game.hand.title')} ({myHand.length})
          {gs.dealtCount != null && gs.dealtCount < 48 ? ` • ${gs.dealtCount}/48` : ''}
        </Text>
        <View style={styles.handRow}>
          {myHand.map((card, idx) => (
            <FortyCard
              key={card.id}
              card={card}
              size="hand"
              scale={portraitScale}
              cardWidth={handCardWidth}
              compact={compactHand}
              selectable={!vm.isMySeatPaused}
              isSelected={vm.selected.includes(card.id)}
              staticLift
              isTrump={vm.isTrumpCard(card)}
              isEligible={vm.eligibleIds.has(card.id)}
              index={idx}
              gap={idx === vm.firstSideIndex && vm.firstSideIndex > 0}
              overlap={overlap}
              language={vm.language}
              trumpTagText={t('board.trumpTag')}
              onPress={actions.toggleCard}
            />
          ))}
        </View>
      </View>

      <View style={styles.exitRow}>
        <BoardControls ids={PORTRAIT_PLACEMENT.bottom} vm={vm} actions={actions} tone="portrait" scale={hudScale} />
      </View>
    </View>
  );
}

const createStyles = (theme, scale = 1) => {
  const s = (n) => Math.round(n * scale);
  return StyleSheet.create({
  board: {
    backgroundColor: theme.card, borderRadius: 0, paddingHorizontal: s(10), paddingVertical: s(10),
    width: '100%', alignSelf: 'stretch', borderWidth: 0,
  },
  hud: {
    backgroundColor: theme.surface, borderRadius: s(14), padding: s(10),
    borderWidth: 1, borderColor: theme.surfaceBorder, marginBottom: s(8),
  },
  hudRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: s(8) },
  hudInfo: { flex: 1 },
  hudTitle: { color: theme.text, fontSize: s(15), fontWeight: '900' },
  hudAttackerPoints: { color: theme.warnText, fontSize: s(12), fontWeight: '800', marginTop: 2 },
  hudRowActions: { flexDirection: 'row', alignItems: 'center', gap: s(6) },
  hudRow2: { flexDirection: 'row', flexWrap: 'wrap', gap: s(6), marginTop: s(8) },
  takeOverBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#FEF3C7', borderColor: '#F59E0B', borderWidth: 1,
    borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 6, gap: 8,
  },
  takeOverText: { color: '#92400E', fontSize: 12, fontWeight: '700', flex: 1 },
  takeOverBtn: { backgroundColor: '#D97706', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  takeOverBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  notice: {
    backgroundColor: theme.successBg, color: theme.successText, borderWidth: 1,
    borderColor: theme.successBorder, borderRadius: 8, padding: 6, fontSize: 11,
    fontWeight: '700', textAlign: 'center', marginBottom: 6,
  },
  error: {
    backgroundColor: theme.dangerBg, color: theme.dangerText, borderWidth: 1,
    borderColor: theme.dangerBorder, borderRadius: 8, padding: 6, fontSize: 11,
    fontWeight: '700', textAlign: 'center', marginBottom: 6,
  },
  table: {
    backgroundColor: theme.feltBg, borderWidth: 3, borderColor: theme.railBorder,
    borderRadius: 18, padding: 10, position: 'relative',
  },
  topRow: { flexDirection: 'row', alignItems: 'stretch', justifyContent: 'space-between', gap: 6, marginBottom: 8 },
  turnCard: {
    width: s(88), minHeight: s(82), backgroundColor: theme.heroBg, borderWidth: 1,
    borderColor: theme.heroBorder, borderRadius: s(10), padding: s(6),
    justifyContent: 'center', alignItems: 'center',
  },
  turnCardText: { color: theme.heroSub, fontSize: s(11), fontWeight: '800', lineHeight: s(15), textAlign: 'center' },
  northSlot: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  middleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: s(4) },
  sidePod: { width: s(92), alignItems: 'center' },
  center: {
    flex: 1, minHeight: s(224), backgroundColor: theme.centerBg, borderRadius: s(14),
    padding: s(8), justifyContent: 'center',
  },
  centerTitle: { color: theme.text, fontSize: s(13), fontWeight: '900', textAlign: 'center', marginBottom: 4 },
  trickStage: { position: 'relative', width: '100%', height: s(196) },
  trickAnchor: { position: 'absolute', zIndex: 10 },
  anchorNorth: { top: 0, left: 0, right: 0, alignItems: 'center' },
  anchorSouth: { bottom: 0, left: 0, right: 0, alignItems: 'center' },
  anchorWest: { left: 0, top: 0, bottom: 0, justifyContent: 'center', alignItems: 'flex-start' },
  anchorEast: { right: 0, top: 0, bottom: 0, justifyContent: 'center', alignItems: 'flex-end' },
  tableNoticeSlot: {
    position: 'absolute', top: '50%', left: 16, right: 16,
    transform: [{ translateY: -16 }], zIndex: 30, alignItems: 'center',
  },
  trickPlay: { alignItems: 'center' },
  trickPlayRow: { flexDirection: 'row' },
  trickPlayColumn: { alignItems: 'center' },
  southRow: { alignItems: 'center', marginTop: 8 },
  floatingActionSlot: {
    position: 'absolute', bottom: 8, left: 16, right: 16,
    alignItems: 'center', zIndex: 40, elevation: 10,
  },
  handSection: { marginTop: s(10) },
  handTitle: { color: theme.text, fontSize: s(12), fontWeight: '800', marginBottom: s(6) },
  handRow: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end',
    paddingTop: s(18), paddingHorizontal: 4, minHeight: s(108),
  },
  exitRow: { alignItems: 'center', marginTop: s(12) },
  });
};
