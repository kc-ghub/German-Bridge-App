// src/features/FortyScores/components/FortyModals.js
// All 5 modals for 40 Fun (Rules, Buried Cards, Kitty Reveal, History, Exit).
// Rendered at the root of FortyScoresBoard outside any ScrollView.
import React, { useMemo } from 'react';
import {
  Animated, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { PHASES, SUIT_SYMBOL, pointsOfCards } from '../../../core/engines/fortyScoresEngine.js';
import { useTheme } from '../../../theme/ThemeContext';
import FortyCard from './FortyCard';

export default function FortyModals({ vm, actions, ui }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { gs, phase, t, playerName, language } = vm;

  const renderModalCard = (card, index, fan = false) => (
    <FortyCard
      key={card.id}
      card={card}
      size="trick"
      fan={fan}
      index={index}
      language={language}
      trumpTagText={t('board.trumpTag')}
    />
  );

  return (
    <>
      <Modal visible={ui.showRules} transparent animationType="fade" onRequestClose={ui.closeRules}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('board.rules')}</Text>
            <ScrollView style={styles.rulesScroll}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <View key={n} style={styles.guideCard}>
                  <Text style={styles.guideTitle}>{t(`board.guide.s${n}Title`)}</Text>
                  <Text style={styles.guideBody}>{t(`board.guide.s${n}Body`)}</Text>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.secondary} onPress={ui.closeRules}>
              <Text style={styles.secondaryText}>{t('app.cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={ui.showBuried} transparent animationType="fade" onRequestClose={ui.closeBuried}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('board.buriedReveal')}</Text>
            {vm.buriedCards.length > 0 ? (
              <>
                <View style={styles.trickCards}>
                  {vm.buriedCards.map((card, idx) => renderModalCard(card, idx, true))}
                </View>
                <Text style={styles.buriedTotal}>
                  {t('board.buriedPointsTotal', { points: pointsOfCards(vm.buriedCards) })}
                </Text>
              </>
            ) : (
              <Text style={styles.centerHint}>{t('board.noBuriedCards')}</Text>
            )}
            {(phase === PHASES.HAND_COMPLETE || phase === PHASES.MATCH_OVER) ? (
              <Text style={gs.scoreResult?.buriedBonus > 0 ? styles.bonusWon : styles.bonusLost}>
                {gs.scoreResult?.buriedBonus > 0
                  ? t('board.buriedBonusWon', { points: gs.scoreResult.buriedBonus })
                  : t('board.buriedBonusLost')}
              </Text>
            ) : null}
            <TouchableOpacity style={styles.secondary} onPress={ui.closeBuried}>
              <Text style={styles.secondaryText}>{t('board.close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={phase === PHASES.KITTY_REVEAL && !gs.kittyRevealDone}
        transparent
        animationType="fade"
        onRequestClose={() => {}}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('board.kittyRevealTitle')}</Text>
            <Text style={styles.centerHint}>{t('board.kittyRevealHint')}</Text>
            <View style={styles.kittyRevealRow}>
              {(() => {
                const total = gs.kittyReveal?.cards?.length || 0;
                const decidingVisible = total > 0 && (gs.kittyRevealIndex ?? 0) >= total - 1;
                return (gs.kittyReveal?.cards || []).slice(0, (gs.kittyRevealIndex || 0) + 1).map((card, idx) => {
                  const isDeciding = decidingVisible && card.id === gs.kittyReveal?.decidingCardId;
                  return (
                    <Animated.View
                      key={card.id}
                      style={[
                        styles.kittyRevealCard,
                        isDeciding && styles.kittyRevealDeciding,
                        isDeciding && !gs.kittyRevealDone && {
                          opacity: vm.kittyFlash,
                          transform: [{
                            scale: vm.kittyFlash.interpolate({
                              inputRange: [0.5, 1],
                              outputRange: [1.08, 1],
                            }),
                          }],
                        },
                      ]}
                    >
                      {renderModalCard(card, idx, false)}
                    </Animated.View>
                  );
                });
              })()}
            </View>
            {(() => {
              const total = gs.kittyReveal?.cards?.length || 0;
              const decidingVisible = total > 0 && (gs.kittyRevealIndex ?? 0) >= total - 1;
              return decidingVisible && gs.kittyReveal?.suit ? (
                <Text style={styles.kittyRevealSuit}>
                  {t('board.trump')}: {SUIT_SYMBOL[gs.kittyReveal.suit] || gs.kittyReveal.suit}
                </Text>
              ) : null;
            })()}
          </View>
        </View>
      </Modal>

      <Modal visible={ui.showHistory} transparent animationType="fade" onRequestClose={ui.closeHistory}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('board.historyTitle')}</Text>

            <View style={styles.historyTabs}>
              <TouchableOpacity
                style={[styles.historyTab, ui.historyTab === 'tricks' && styles.historyTabActive]}
                onPress={() => ui.setHistoryTab('tricks')}
              >
                <Text style={[styles.historyTabText, ui.historyTab === 'tricks' && styles.historyTabTextActive]}>
                  {t('board.lastTrickTitle')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.historyTab, ui.historyTab === 'scoring' && styles.historyTabActive]}
                onPress={() => ui.setHistoryTab('scoring')}
              >
                <Text style={[styles.historyTabText, ui.historyTab === 'scoring' && styles.historyTabTextActive]}>
                  {t('board.historyScoringTab')}
                </Text>
              </TouchableOpacity>
            </View>

            {ui.historyTab === 'tricks' ? (
              (() => {
                const latestTrick = vm.lastTrick || (gs.trickHistory || [])[(gs.trickHistory || []).length - 1] || null;
                return latestTrick ? (
                  <ScrollView style={styles.historyScroll}>
                    <Text style={styles.lastTrickWinner}>
                      {t('board.trickWon', { name: playerName(latestTrick.winnerSeat) })}
                    </Text>
                    <Text style={styles.trickPointsPill}>
                      {t('board.trickPoints', { points: latestTrick.points })}
                    </Text>
                    <View style={styles.lastTrickList}>
                      {(latestTrick.plays || []).map((play, index) => (
                        <View key={`last-${play.seat}-${index}`} style={styles.lastTrickRow}>
                          <Text style={styles.lastTrickSeat}>{playerName(play.seat)}</Text>
                          <View style={styles.trickCards}>
                            {play.cards.map((card, idx) => renderModalCard(card, idx, false))}
                          </View>
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                ) : (
                  <Text style={styles.centerHint}>{t('board.noLastTrick')}</Text>
                );
              })()
            ) : (gs.handResults || []).length > 0 ? (
              <ScrollView style={styles.historyScroll}>
                {[...(gs.handResults || [])].reverse().map((hand) => (
                  <View key={`hand-${hand.handNumber}`} style={styles.historyRow}>
                    <View style={styles.historyHeader}>
                      <Text style={styles.historyTrick}>
                        {t('board.historyHandRow', { hand: hand.handNumber })}
                      </Text>
                      <Text style={styles.historyPoints}>
                        {t('board.pts', { points: hand.totalPoints })}
                      </Text>
                    </View>
                    <Text style={styles.historyWinner}>
                      {t('board.historyHandSummary', {
                        captured: hand.capturedPoints,
                        bonus: hand.buriedBonus,
                      })}
                    </Text>
                    <Text style={styles.historyRunning}>
                      {t('board.historyLevels', {
                        aBefore: hand.levelsBefore?.A || '—',
                        aAfter: hand.levelsAfter?.A || '—',
                        bBefore: hand.levelsBefore?.B || '—',
                        bAfter: hand.levelsAfter?.B || '—',
                      })}
                    </Text>
                    <Text style={styles.historyPlay}>
                      {t(hand.bankerStays ? 'board.historyBankerStays' : 'board.historyAttackersTake', {
                        seat: hand.bankerSeat,
                      })}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            ) : (
              <Text style={styles.centerHint}>{t('board.historyScoringEmpty')}</Text>
            )}

            <TouchableOpacity style={styles.secondary} onPress={ui.closeHistory}>
              <Text style={styles.secondaryText}>{t('board.close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(vm.showSkipPrompt)}
        transparent
        animationType="fade"
        onRequestClose={() => {}}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('board.skipVote.title')}</Text>
            <Text style={styles.modalBody}>{t('board.skipVote.body')}</Text>
            <View style={styles.skipChecklist}>
              {(vm.sortedRoster || []).map((p) => {
                const agreed = vm.skipRoundVotes?.[p.user_id] === 'agree';
                return (
                  <View
                    key={`skip-${p.user_id || p.seat_number}`}
                    style={[styles.skipPill, agreed && styles.skipPillAgreed]}
                  >
                    <Text style={[styles.skipPillText, agreed && styles.skipPillTextAgreed]}>
                      {agreed ? '✅' : '⏳'} {p.nickname || playerName(p.seat_number)}
                    </Text>
                  </View>
                );
              })}
            </View>
            <View style={styles.row}>
              <TouchableOpacity
                style={[
                  styles.skipAgreeBtn,
                  (vm.mySkipVote === 'agree' || vm.busy) && styles.skipBtnDisabled,
                ]}
                disabled={vm.mySkipVote === 'agree' || vm.busy}
                onPress={() => actions.voteSkipRound('agree')}
              >
                <Text style={styles.skipAgreeText}>
                  {vm.mySkipVote === 'agree' ? t('board.skipVote.agreed') : t('board.skipVote.agree')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondary, vm.busy && styles.skipBtnDisabled]}
                disabled={vm.busy}
                onPress={() => actions.voteSkipRound('decline')}
              >
                <Text style={styles.secondaryText}>{t('board.skipVote.decline')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={ui.showExit} transparent animationType="fade" onRequestClose={ui.closeExit}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {vm.isHost ? t('game.exit.titleHost') : t('game.exit.titleGuest')}
            </Text>
            <Text style={styles.modalBody}>
              {vm.isHost ? t('game.exit.bodyHost') : t('game.exit.bodyGuest')}
            </Text>
            <View style={styles.row}>
              <TouchableOpacity style={styles.secondary} onPress={ui.closeExit}>
                <Text style={styles.secondaryText}>{t('game.exit.stay')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.danger}
                onPress={() => { ui.closeExit(); actions.leaveTable(); }}
              >
                <Text style={styles.dangerText}>
                  {vm.isHost ? t('game.exit.confirmHost') : t('game.exit.confirmGuest')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const createStyles = (theme) => StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: theme.card,
    borderWidth: 2,
    borderColor: theme.cardBorder,
    borderRadius: 18,
    padding: 16,
    width: '100%',
    maxWidth: 420,
    maxHeight: '86%',
  },
  modalTitle: {
    color: theme.text,
    fontSize: 16,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 8,
  },
  modalBody: {
    color: theme.subtleText,
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 12,
  },
  rulesScroll: { maxHeight: 380, marginBottom: 8 },
  guideCard: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.surfaceBorder,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  guideTitle: { color: theme.accent, fontSize: 13, fontWeight: '900', marginBottom: 4 },
  guideBody: { color: theme.text, fontSize: 12, lineHeight: 18 },
  centerHint: { color: theme.subtleText, fontSize: 12, textAlign: 'center', marginVertical: 8 },
  trickCards: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 2, marginVertical: 4 },
  buriedTotal: { color: theme.warnText, fontSize: 12, fontWeight: '800', textAlign: 'center', marginTop: 6 },
  bonusWon: { color: theme.hostBtn, fontSize: 11, fontWeight: '800', marginTop: 4, textAlign: 'center' },
  bonusLost: { color: theme.dangerText, fontSize: 11, fontWeight: '700', marginTop: 4, textAlign: 'center' },
  kittyRevealRow: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    flexWrap: 'wrap', gap: 4, marginTop: 12, minHeight: 70,
  },
  kittyRevealCard: { borderRadius: 8, padding: 2, borderWidth: 2, borderColor: 'transparent' },
  kittyRevealDeciding: {
    borderColor: '#FBBF24',
    backgroundColor: 'rgba(251,191,36,0.2)',
    shadowColor: '#FBBF24',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 8,
    elevation: 8,
  },
  kittyRevealSuit: {
    color: theme.warnPillText, fontSize: 13, fontWeight: '800',
    textAlign: 'center', marginTop: 10,
  },
  historyTabs: {
    flexDirection: 'row', backgroundColor: theme.tabTrack, borderRadius: 10,
    padding: 3, marginBottom: 8, gap: 3, borderWidth: 1, borderColor: theme.tabTrackBorder,
  },
  historyTab: { flex: 1, paddingVertical: 7, alignItems: 'center', borderRadius: 8 },
  historyTabActive: { backgroundColor: theme.tabActive },
  historyTabText: { color: theme.tabInactiveText, fontSize: 11, fontWeight: '800' },
  historyTabTextActive: { color: '#FFFFFF' },
  historyScroll: { maxHeight: 340 },
  lastTrickWinner: { color: theme.warnText, fontSize: 12, fontWeight: '800', textAlign: 'center', marginBottom: 4 },
  trickPointsPill: {
    alignSelf: 'center', marginBottom: 8, backgroundColor: theme.podPausedBg,
    borderWidth: 1, borderColor: theme.podPausedBorder, borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 2, color: theme.warnPillText,
    fontSize: 10, fontWeight: '800', textAlign: 'center',
  },
  lastTrickList: { gap: 8 },
  lastTrickRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: theme.surface, borderRadius: 10, padding: 8,
    borderWidth: 1, borderColor: theme.surfaceBorder,
  },
  lastTrickSeat: { color: theme.text, fontSize: 12, fontWeight: '800', flex: 1 },
  historyRow: { borderTopWidth: 1, borderTopColor: theme.divider, paddingVertical: 6 },
  historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  historyTrick: { color: theme.accent, fontSize: 11, fontWeight: '800' },
  historyPoints: { color: theme.warnText, fontSize: 11, fontWeight: '800' },
  historyWinner: { color: theme.text, fontSize: 11, fontWeight: '700', marginTop: 2 },
  historyRunning: { color: theme.mutedText, fontSize: 10, marginTop: 1 },
  historyPlay: { color: theme.subtleText, fontSize: 10, marginTop: 1 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 4 },
  secondary: {
    backgroundColor: theme.secondaryBtn, borderWidth: 1.5, borderColor: theme.secondaryBorder,
    borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14, alignItems: 'center', marginTop: 8,
  },
  secondaryText: { color: theme.secondaryText, fontSize: 12, fontWeight: '800' },
  danger: {
    backgroundColor: theme.dangerBg, borderWidth: 1.5, borderColor: theme.dangerBorder,
    borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14, alignItems: 'center', marginTop: 8,
  },
  dangerText: { color: theme.dangerText, fontSize: 12, fontWeight: '800' },
  skipChecklist: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginBottom: 10,
  },
  skipPill: {
    backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.surfaceBorder,
    borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
  },
  skipPillAgreed: {
    borderColor: theme.hostBtn, backgroundColor: theme.podPausedBg,
  },
  skipPillText: { color: theme.subtleText, fontSize: 11, fontWeight: '700' },
  skipPillTextAgreed: { color: theme.text, fontWeight: '800' },
  skipAgreeBtn: {
    backgroundColor: theme.hostBtn, borderRadius: 10,
    paddingVertical: 9, paddingHorizontal: 14, alignItems: 'center', marginTop: 8,
  },
  skipAgreeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  skipBtnDisabled: { opacity: 0.55 },
});
