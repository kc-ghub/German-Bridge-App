// src/features/FortyScores/components/PhasePanel.js
// Single source of truth for all non-trick phase content across Portrait & Landscape.
// Returns null during PLAYING or while the final trick is still held on the table.
import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PHASES, SUIT_SYMBOL } from '../../../core/engines/fortyScoresEngine.js';
import { useTheme } from '../../../theme/ThemeContext';

export default function PhasePanel({ vm, actions, tone = 'portrait', scale = 1 }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme, tone, scale), [theme, tone, scale]);
  const { gs, phase, t, playerName } = vm;

  if (phase === PHASES.PLAYING || vm.showingFinalTrick) return null;

  const wrap = (content) => (
    tone === 'landscape' ? <View style={styles.overlayCard}>{content}</View> : <View>{content}</View>
  );

  if (vm.mySeat == null) {
    return wrap(<Text style={styles.title}>{t('board.notSeated')}</Text>);
  }

  if (phase === PHASES.DEALING) {
    return wrap(
      <>
        <Text style={styles.title}>{t('board.phase.dealing')}</Text>
        <Text style={styles.progress}>{t('board.dealing.progress', { dealt: gs.dealtCount || 0 })}</Text>
        {gs.trumpSuit ? (
          <Text style={styles.highlight}>
            {t('board.trumpDeclared', {
              name: playerName(gs.flippedBySeat),
              suit: SUIT_SYMBOL[gs.trumpSuit] || gs.trumpSuit,
              level: gs.handLevel || '—',
            })}
          </Text>
        ) : (
          <Text style={styles.hint}>{t('board.flipHint', { rank: vm.requiredLevel || '—' })}</Text>
        )}
      </>,
    );
  }

  if (phase === PHASES.TRUMP_FLIP) {
    return wrap(
      <>
        <Text style={styles.title}>{t('board.phase.flip')}</Text>
        {gs.trumpSuit ? (
          <Text style={styles.highlight}>
            {t('board.trumpDeclared', {
              name: playerName(gs.flippedBySeat),
              suit: SUIT_SYMBOL[gs.trumpSuit] || gs.trumpSuit,
              level: gs.handLevel || '—',
            })}
          </Text>
        ) : (
          <>
            {vm.flipSecondsLeft != null ? (
              <Text style={styles.countdown}>
                {t('board.flipCountdown', { seconds: vm.flipSecondsLeft })}
              </Text>
            ) : null}
            <Text style={styles.hint}>{t('board.flipHint', { rank: vm.requiredLevel || '—' })}</Text>
            <View style={styles.row}>
              <TouchableOpacity
                style={[styles.secondary, vm.isMySeatPaused && styles.disabled]}
                disabled={vm.isMySeatPaused}
                onPress={actions.resolveNoFlip}
              >
                <Text style={styles.secondaryText}>{t('board.noFlip')}</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </>,
    );
  }

  if (phase === PHASES.KITTY_REVEAL) {
    return wrap(
      <>
        <Text style={styles.title}>{t('board.phase.kittyReveal')}</Text>
        <Text style={styles.hint}>{t('board.kittyRevealHint')}</Text>
      </>,
    );
  }

  if (phase === PHASES.REVOLUTION) {
    const revealedSuit = gs.kittyReveal?.suit;
    return wrap(
      <>
        <Text style={styles.title}>{t('board.phase.revolution')}</Text>
        {gs.isKittyInvertedBanker && revealedSuit ? (
          <Text style={styles.hint}>{t('board.kittyRevealed', { suit: revealedSuit })}</Text>
        ) : null}
        {vm.pendingCaller != null ? (
          <Text style={styles.hint}>{t('board.revolutionPending', { seat: vm.pendingCaller })}</Text>
        ) : null}
        <View style={styles.row}>
          {vm.iAmPartnerOfCaller ? (
            <>
              <TouchableOpacity
                style={[styles.primary, vm.isMySeatPaused && styles.disabled]}
                disabled={vm.isMySeatPaused}
                onPress={() => actions.answerRevolution(true)}
              >
                <Text style={styles.primaryText}>{t('board.approve')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondary, vm.isMySeatPaused && styles.disabled]}
                disabled={vm.isMySeatPaused}
                onPress={() => actions.answerRevolution(false)}
              >
                <Text style={styles.secondaryText}>{t('board.decline')}</Text>
              </TouchableOpacity>
            </>
          ) : null}
          {vm.canCallRevolution ? (
            <TouchableOpacity
              style={[styles.danger, vm.isMySeatPaused && styles.disabled]}
              disabled={vm.isMySeatPaused}
              onPress={actions.callRevolution}
            >
              <Text style={styles.dangerText}>{t('board.revolutionCall')}</Text>
            </TouchableOpacity>
          ) : null}
          {vm.isHost ? (
            <TouchableOpacity style={styles.secondary} onPress={actions.beginBurying}>
              <Text style={styles.secondaryText}>{t('board.continue')}</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.hint}>{t('board.waiting', { name: t('board.banker') })}</Text>
          )}
        </View>
      </>,
    );
  }

  if (phase === PHASES.BURYING) {
    return wrap(
      <>
        <Text style={styles.title}>{t('board.phase.burying')}</Text>
        {vm.isBanker ? (
          <Text style={styles.hint}>{t('board.buryHint', { count: vm.buriedCount })}</Text>
        ) : (
          <Text style={styles.hint}>{t('board.waiting', { name: t('board.banker') })}</Text>
        )}
      </>,
    );
  }

  if (phase === PHASES.HAND_COMPLETE) {
    const result = gs.scoreResult;
    const stayed = Boolean(result) && result.newBankerSeat === gs.bankerSeat;
    const readyDisabled = vm.isMeReady || vm.isMySeatPaused || vm.busy || vm.loading;

    return wrap(
      <>
        <Text style={styles.title}>{t('board.phase.complete')}</Text>
        {result ? (
          <>
            <Text style={styles.highlight}>
              {t(stayed ? 'board.nextBankerStay' : 'board.nextBankerPass', {
                name: playerName(result.newBankerSeat),
              })}
            </Text>
            <Text style={styles.statsLine}>
              {t('board.captured')}: {result.capturedPoints ?? 0}  •  {t('board.bonus')}: {result.buriedBonus ?? 0}  •  {t('board.delta')}: {result.delta >= 0 ? `+${result.delta}` : result.delta}
            </Text>
            <Text style={styles.hint}>
              {t('board.teamA')} {gs.teams?.A?.level || '—'}  •  {t('board.teamB')} {gs.teams?.B?.level || '—'}
            </Text>
          </>
        ) : null}

        {vm.requireAllReady ? (
          <View style={styles.readyBox}>
            <View style={styles.readyRoster}>
              {vm.sortedRoster.map((p) => {
                const ready = Boolean(p.user_id && vm.readyPlayers.includes(p.user_id));
                return (
                  <Text
                    key={p.user_id || p.seat_number}
                    style={[styles.readyChip, ready && styles.readyChipOn]}
                  >
                    {ready ? '✅' : '⏳'} {p.nickname || t('app.player')}
                  </Text>
                );
              })}
            </View>
            <TouchableOpacity
              style={[styles.primary, readyDisabled && styles.disabled]}
              disabled={readyDisabled}
              onPress={actions.markReady}
            >
              <Text style={styles.primaryText}>
                {vm.isMeReady ? t('board.readyWaitingOthers') : t('board.readyNextRound')}
              </Text>
            </TouchableOpacity>
          </View>
        ) : vm.isHost ? (
          <TouchableOpacity
            style={[styles.primary, (vm.isMySeatPaused || vm.busy) && styles.disabled]}
            disabled={vm.isMySeatPaused || vm.busy}
            onPress={actions.startNextHand}
          >
            <Text style={styles.primaryText}>{t('board.nextHand')}</Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.hint}>{t('board.waitingHostNext')}</Text>
        )}
      </>,
    );
  }

  if (phase === PHASES.MATCH_OVER) {
    const winner = gs.matchWinner;
    return wrap(
      <>
        <Text style={styles.title}>{t('board.phase.over')}</Text>
        <Text style={styles.highlight}>
          {t('board.matchWinner', {
            team: winner ? t(winner === 'A' ? 'board.teamA' : 'board.teamB') : '—',
          })}
        </Text>
        <Text style={styles.hint}>
          {t('board.teamA')} {gs.teams?.A?.level || '—'} • {t('board.teamB')} {gs.teams?.B?.level || '—'}
        </Text>
        {vm.isHost ? (
          <TouchableOpacity style={styles.secondary} onPress={actions.leaveTable}>
            <Text style={styles.secondaryText}>{t('board.backToLobby')}</Text>
          </TouchableOpacity>
        ) : null}
      </>,
    );
  }

  return wrap(<Text style={styles.hint}>{t('board.waiting', { name: '…' })}</Text>);
}

const createStyles = (theme, tone, scale = 1) => {
  const isLandscape = tone === 'landscape';
  const s = (n) => Math.round(n * scale);
  return StyleSheet.create({
    overlayCard: {
      backgroundColor: 'rgba(15, 23, 42, 0.9)',
      borderWidth: 1.5,
      borderColor: 'rgba(255,255,255,0.22)',
      borderRadius: s(14),
      paddingHorizontal: s(14),
      paddingVertical: s(10),
      alignItems: 'center',
      maxWidth: s(380),
      gap: s(4),
    },
    title: {
      color: isLandscape ? '#F8FAFC' : theme.text,
      fontSize: s(14),
      fontWeight: '900',
      textAlign: 'center',
    },
    progress: {
      color: isLandscape ? '#7DD3FC' : theme.accent,
      fontSize: s(12),
      fontWeight: '800',
      textAlign: 'center',
      marginTop: 2,
    },
    highlight: {
      color: isLandscape ? '#FDE047' : theme.warnText,
      fontSize: s(13),
      fontWeight: '800',
      textAlign: 'center',
      marginTop: 2,
    },
    statsLine: {
      color: isLandscape ? '#E2E8F0' : theme.text,
      fontSize: s(11),
      fontWeight: '700',
      textAlign: 'center',
      marginTop: 2,
    },
    hint: {
      color: isLandscape ? '#CBD5E1' : theme.subtleText,
      fontSize: s(11),
      fontWeight: '600',
      textAlign: 'center',
      marginTop: 2,
    },
    countdown: {
      color: '#FBBF24',
      fontSize: s(16),
      fontWeight: '900',
      textAlign: 'center',
      marginTop: 2,
    },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      alignItems: 'center',
      gap: s(8),
      marginTop: s(6),
    },
    readyBox: {
      alignItems: 'center',
      gap: s(6),
      marginTop: s(6),
    },
    readyRoster: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: s(5),
    },
    readyChip: {
      color: isLandscape ? '#F8FAFC' : theme.text,
      backgroundColor: isLandscape ? 'rgba(255,255,255,0.1)' : theme.surface,
      borderWidth: 1,
      borderColor: isLandscape ? 'rgba(255,255,255,0.18)' : theme.surfaceBorder,
      borderRadius: s(8),
      paddingHorizontal: s(7),
      paddingVertical: s(3),
      fontSize: s(11),
      fontWeight: '700',
    },
    readyChipOn: {
      borderColor: '#10B981',
      backgroundColor: isLandscape ? 'rgba(16, 185, 129, 0.22)' : theme.successBg,
    },
    primary: {
      backgroundColor: isLandscape ? '#10B981' : theme.primaryBtn,
      borderWidth: 1.5,
      borderColor: isLandscape ? '#34D399' : theme.primaryBorder,
      borderRadius: s(10),
      paddingVertical: s(8),
      paddingHorizontal: s(14),
      alignItems: 'center',
      marginTop: s(4),
    },
    primaryText: { color: '#FFFFFF', fontSize: s(12), fontWeight: '800' },
    secondary: {
      backgroundColor: isLandscape ? 'rgba(255,255,255,0.16)' : theme.secondaryBtn,
      borderWidth: 1.5,
      borderColor: isLandscape ? 'rgba(255,255,255,0.28)' : theme.secondaryBorder,
      borderRadius: s(10),
      paddingVertical: s(7),
      paddingHorizontal: s(12),
      alignItems: 'center',
      marginTop: s(4),
    },
    secondaryText: {
      color: isLandscape ? '#F8FAFC' : theme.secondaryText,
      fontSize: s(12),
      fontWeight: '800',
    },
    danger: {
      backgroundColor: isLandscape ? '#DC2626' : theme.dangerBg,
      borderWidth: 1.5,
      borderColor: isLandscape ? '#F87171' : theme.dangerBorder,
      borderRadius: s(10),
      paddingVertical: s(7),
      paddingHorizontal: s(12),
      alignItems: 'center',
      marginTop: s(4),
    },
    dangerText: {
      color: isLandscape ? '#FFFFFF' : theme.dangerText,
      fontSize: s(12),
      fontWeight: '800',
    },
    disabled: { opacity: 0.45 },
  });
};
