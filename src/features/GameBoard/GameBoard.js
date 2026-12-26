import React, { useMemo, useState, useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform, useWindowDimensions, Modal, TextInput } from 'react-native';
import LanguageSwitcher from '../../i18n/LanguageSwitcher';
import { useLanguage } from '../../i18n/LanguageContext';
import { useTheme } from '../../theme/ThemeContext';
import { supabase } from '../../../supabaseClient';
import BidWheel from './BidWheel';
import HandView from './HandView';
import { sortHand, calculateForbiddenBid, isFinalBidder, getPlayerSeat } from '../../core/gameEngine';
import { getRelativeSeatOrder, getRingPositions, SELF_CARD_POS } from '../shared/seatLayout';
import { getPause, isSeatPaused } from '../../core/gamePause.js';
import { FullscreenButton } from '../shared/FullscreenControl';

const GameBoard = ({
  currentRoom,
  userId,
  players,
  nickname,
  loading,
  errorLog,
  roundCountdown,
  trickHold,
  selectedCardIdx,
  setSelectedCardIdx,
  animatingCardIdx,
  setAnimatingCardIdx,
  flyAnimY,
  flyAnimScale,
  isSoundMuted,
  setIsSoundMuted,
  showScoreModal,
  setShowScoreModal,
  onPlaceBid,
  onPlayCard,
  onPauseGame,
  onResumeGame,
  onNextRound,
  onEndGame,
  onResetToLobby,
  onLeaveTable,
  onExit,
  soundManager,
  canSaveGame,
  canTakeOverHost = false,
  onTakeOverHost,
  onSaveGame,
  onOpenRules
}) => {
  const { width } = useWindowDimensions();
  const { t } = useLanguage();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [handAreaWidth, setHandAreaWidth] = useState(0);
  const [feltSize, setFeltSize] = useState({ width: 360, height: 390 });
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showBugModal, setShowBugModal] = useState(false);
  const [bugNote, setBugNote] = useState('');
  const [bugSubmitting, setBugSubmitting] = useState(false);
  const [bugStatus, setBugStatus] = useState('');
  const isHost = currentRoom?.host_id === userId;

  const [saveUi, setSaveUi] = useState('idle'); // idle | saving | saved
  const [saveNotice, setSaveNotice] = useState('');
  const saveTimerRef = useRef(null);

  useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
  }, []);

  const resetSaveUiLater = (ms) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      setSaveUi('idle');
      setSaveNotice('');
    }, ms);
  };

  const handleSavePress = async () => {
    if (saveUi === 'saving') return;
    if (!canSaveGame) {
      setSaveNotice(t('game.saveNotice.blocked'));
      resetSaveUiLater(4500);
      return;
    }
    setSaveUi('saving');
    setSaveNotice('');
    const res = await onSaveGame();
    if (res?.ok) {
      setSaveUi('saved');
      setSaveNotice(t('game.saveNotice.saved'));
      resetSaveUiLater(2500);
    } else {
      setSaveUi('idle');
      setSaveNotice(res?.error || t('game.saveNotice.failed'));
      resetSaveUiLater(5000);
    }
  };
  const handleSubmitBugReport = async () => {
    if (!bugNote.trim()) return;
    setBugSubmitting(true);
    setBugStatus('');
    const gs = currentRoom?.game_state || {};
    const playersList = gs.players || [];
    const myPlayer = playersList.find(p => p.user_id === userId);
    const myNickname = myPlayer?.nickname || nickname || 'Unknown';
    const snapshot = {
      mode: gs.mode,
      cardsDealt: gs.cardsDealt,
      activeSeat: gs.activeSeat,
      initiativeSeat: gs.initiativeSeat,
      bids: gs.bids,
      tricksWon: gs.tricksWon,
      trick: gs.trick,
      myHandCount: gs.hands?.[userId]?.length ?? 0,
      trumpCard: gs.trumpCard ?? null,
      isNoTrump: gs.isNoTrump ?? null,
      lastTrickResult: gs.lastTrickResult ?? null,
      players: playersList.map(p => ({
        user_id: p.user_id,
        seat_number: p.seat_number,
        nickname: p.nickname,
      })),
    };
    const deviceInfo = typeof navigator !== 'undefined' ? navigator.userAgent : Platform.OS;
    try {
      const { error } = await supabase.from('beta_feedback').insert({
        room_id: currentRoom?.id || null,
        user_id: userId || null,
        nickname: myNickname,
        round_number: gs.roundNumber || null,
        phase: gs.phase || null,
        note: bugNote.trim(),
        device_info: deviceInfo,
        game_snapshot: snapshot
      });
      if (error) throw error;
      setBugNote('');
      setBugStatus(t('game.bug.sent'));
      setTimeout(() => {
        setShowBugModal(false);
        setBugStatus('');
      }, 1000);
    } catch (err) {
      setBugStatus(t('game.bug.failed'));
    } finally {
      setBugSubmitting(false);
    }
  };
  const getPlayerName = (identifier) => {
    const playersList = currentRoom?.game_state?.players || [];
    const player = typeof identifier === 'number' 
      ? playersList.find(p => p.seat_number === identifier)
      : playersList.find(p => p.user_id === identifier);
    return player?.nickname || (typeof identifier === 'number' ? t('app.seat', { seat: identifier }) : t('app.player'));
  };

  const getSuitSymbol = (suit) => {
    if (suit === 'Spades') return '♠';
    if (suit === 'Hearts') return '♥';
    if (suit === 'Diamonds') return '♦';
    return '♣';
  };

  const getSuitColor = (suit) => {
    return suit === 'Hearts' || suit === 'Diamonds' ? '#dc2626' : '#0f172a';
  };

  const gs = currentRoom?.game_state || {};
  const pause = getPause(gs);
  const boardPlayers = gs.players || players || [];
  const mySeat = boardPlayers.find((p) => p.user_id === userId)?.seat_number;
  const compactRing = boardPlayers.length > 4;
  const ringPositions = getRingPositions(boardPlayers.length);
  const relativeOpponents = getRelativeSeatOrder(boardPlayers, mySeat);
  const isBiddingPhase = gs.phase === 'bidding';
  const podWidth = compactRing ? 76 : 92;
  const podHeight = compactRing ? 40 : 46;
  const cardWidth = compactRing ? 38 : 48;
  const cardHeight = compactRing ? 52 : 68;

  const findPlayForSeat = (seatNumber) => {
    const activeTrick = gs.trick || [];
    const lastTrick = gs.lastTrickResult;
    const showingLast = activeTrick.length === 0 && lastTrick?.cards?.length > 0 && trickHold;
    const cards = showingLast ? lastTrick.cards : activeTrick;
    return (cards || []).find((entry) => {
      const player = boardPlayers.find((p) => p.user_id === entry.user_id);
      return Number(player?.seat_number) === Number(seatNumber);
    });
  };

  const renderRingPodAt = (player, pos) => {
    if (!player || !pos) return null;
    const activeTurn = String(gs.activeSeat) === String(player.seat_number);
    const paused = isSeatPaused(gs, player.seat_number);
    const bid = gs.bids?.[player.user_id];
    const won = gs.tricksWon?.[player.user_id] ?? 0;
    const hasBid = bid !== undefined && bid !== null;
    const metBid = hasBid && won === bid;
    const left = Math.max(4, Math.min(feltSize.width - podWidth - 4, (pos.x / 100) * feltSize.width - podWidth / 2));
    const top = Math.max(4, Math.min(feltSize.height - podHeight - 4, (pos.y / 100) * feltSize.height - podHeight / 2));

    return (
      <View
        key={`pod-${player.user_id}`}
        style={[
          styles.ringPod,
          compactRing && styles.ringPodCompact,
          { width: podWidth, minHeight: podHeight, left, top },
          activeTurn && styles.ringPodActive,
          paused && styles.ringPodPaused,
        ]}
      >
        <Text style={[styles.ringPodName, compactRing && styles.ringPodNameCompact]} numberOfLines={1}>
          {player.nickname || t('app.player')}
        </Text>
        {isBiddingPhase ? (
          <Text
            style={[
              styles.ringPodStats,
              compactRing && styles.ringPodStatsCompact,
              activeTurn ? styles.ringPodBiddingNow : styles.ringPodBidText,
            ]}
            numberOfLines={1}
          >
            {hasBid
              ? t('game.pod.bid', { bid })
              : (activeTurn ? t('game.pod.biddingNow') : t('game.pod.waitingBid'))}
          </Text>
        ) : (
          <Text style={[styles.ringPodStats, compactRing && styles.ringPodStatsCompact]} numberOfLines={1}>
            <Text style={styles.ringPodBidText}>{t('game.pod.bid', { bid: hasBid ? bid : '—' })}</Text>
            {' · '}
            <Text style={metBid ? styles.ringPodWonMet : styles.ringPodWonText}>
              {t('game.pod.won', { won })}
            </Text>
          </Text>
        )}
        {paused ? <Text style={styles.ringPodPause}>⏸</Text> : null}
      </View>
    );
  };

  const renderPlayedCardAt = (seatNumber, pos, keyPrefix) => {
    const play = findPlayForSeat(seatNumber);
    if (!play?.card || !pos) return null;
    const suitColor = getSuitColor(play.card.suit);
    const left = Math.max(4, Math.min(feltSize.width - cardWidth - 4, (pos.x / 100) * feltSize.width - cardWidth / 2));
    const top = Math.max(4, Math.min(feltSize.height - cardHeight - 4, (pos.y / 100) * feltSize.height - cardHeight / 2));
    return (
      <View
        key={`${keyPrefix}-${seatNumber}`}
        style={[
          styles.ringCard,
          compactRing && styles.ringCardCompact,
          { width: cardWidth, height: cardHeight, left, top },
        ]}
        accessibilityLabel={`${getPlayerName(play.user_id)} played ${play.card.rank}${getSuitSymbol(play.card.suit)}`}
      >
        <Text style={[styles.ringCardRank, compactRing && styles.ringCardRankCompact, { color: suitColor }]}>
          {play.card.rank}
        </Text>
        <Text style={[styles.ringCardSuit, compactRing && styles.ringCardSuitCompact, { color: suitColor }]}>
          {getSuitSymbol(play.card.suit)}
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.cardWide}>
      <View style={styles.topHUD}>
        <View style={styles.hudLeft}>
          <Text style={styles.hudText}>
            {t('game.hud.desk', { id: currentRoom?.id || '?' })}
          </Text>
          <Text style={styles.hudSubText}>
            {t('game.hud.roundInfo', {
              round: currentRoom?.game_state?.roundNumber || 1,
              total: currentRoom?.game_state?.totalRounds || 25,
              cards: currentRoom?.game_state?.cardsDealt || 0,
              mode: t(`modes.${currentRoom?.game_state?.mode || currentRoom?.round_mode || 'mountain'}`),
            })}
          </Text>
        </View>
        <View style={styles.hudRight}>
          <LanguageSwitcher compact />
          {isHost && (
            <TouchableOpacity
              onPress={handleSavePress}
              disabled={saveUi === 'saving'}
              style={[styles.hudButton, styles.saveHudButton, !canSaveGame && styles.saveHudButtonDim]}
            >
              <Text style={styles.hudButtonText}>
                {saveUi === 'saving' ? t('game.saving') : saveUi === 'saved' ? t('game.saved') : t('game.save')}
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={pause ? onResumeGame : onPauseGame}
            style={[styles.hudButton, pause && styles.pauseHudButton]}
          >
            <Text style={styles.hudButtonText}>{pause ? t('pause.resume') : t('pause.button')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setShowScoreModal(true)}
            style={styles.hudButton}
          >
            <Text style={styles.hudButtonText}>{t('game.scorecard')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onOpenRules}
            style={styles.hudButton}
          >
            <Text style={styles.hudButtonText}>{t('game.rules')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              setBugStatus('');
              setShowBugModal(true);
            }}
            style={styles.bugButton}
          >
            <Text style={styles.bugButtonText}>🐛</Text>
          </TouchableOpacity>
          <FullscreenButton />
        </View>
      </View>

      {canTakeOverHost ? (
        <View style={styles.takeOverBanner}>
          <Text style={styles.takeOverText}>{t('host.offlineTitle')}</Text>
          <TouchableOpacity
            style={styles.takeOverBtn}
            disabled={loading}
            onPress={() => onTakeOverHost && onTakeOverHost()}
          >
            <Text style={styles.takeOverBtnText}>
              {loading ? t('host.takingOver') : t('host.takeOverBtn')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {saveNotice ? (
        <Text style={[styles.saveNoticeText, saveUi === 'saved' && styles.saveNoticeSuccess]}>
          {saveNotice}
        </Text>
      ) : null}

      {/* Match Strip OUTSIDE the table: Total Bids / Phase on left, Trump Card on right */}
      {(() => {
        const totalBids = Object.values(gs.bids || {}).reduce((sum, val) => sum + Number(val || 0), 0);
        const cardsDealt = gs.cardsDealt || 1;
        const bidDiff = totalBids - cardsDealt;
        const isFight = bidDiff > 0;
        const diffCount = Math.abs(bidDiff);
        const tensionLabel = bidDiff === 0
          ? t('game.bid.even')
          : isFight
            ? t('game.bid.fight', { n: diffCount })
            : t('game.bid.yield', { n: diffCount });

        return (
          <View style={styles.matchStrip}>
            {isBiddingPhase ? (
              <View style={[styles.bidTensionBar, styles.bidTensionBidding]}>
                <Text style={styles.bidTensionText}>
                  {t('game.bid.phaseStrip', { cards: cardsDealt })}
                </Text>
              </View>
            ) : (
              <View style={[styles.bidTensionBar, isFight ? styles.bidTensionFight : styles.bidTensionYield]}>
                <Text style={styles.bidTensionText}>
                  {t('game.bid.total', { total: totalBids, cards: cardsDealt, label: tensionLabel })}
                </Text>
              </View>
            )}

            <View style={styles.matchTrumpBox}>
              <Text style={styles.matchTrumpLabel}>{t('game.trump')}</Text>
              {gs.isNoTrump ? (
                <View style={styles.noTrumpBadge}>
                  <Text style={styles.noTrumpText}>{t('game.noTrump')}</Text>
                </View>
              ) : gs.trumpCard ? (
                <View style={styles.matchTrumpCard}>
                  <Text style={[styles.matchTrumpRank, { color: getSuitColor(gs.trumpCard.suit) }]}>
                    {gs.trumpCard.rank}
                  </Text>
                  <Text style={[styles.matchTrumpSuit, { color: getSuitColor(gs.trumpCard.suit) }]}>
                    {getSuitSymbol(gs.trumpCard.suit)}
                  </Text>
                </View>
              ) : (
                <Text style={styles.trumpCardPlaceholderText}>—</Text>
              )}
            </View>
          </View>
        );
      })()}

      <View style={styles.tableRail}>
        <View style={styles.feltSurfaceContainer}>
          {Platform.OS === 'web' && (
            <View style={styles.feltPerspectiveOverlay} />
          )}
          <View
            style={styles.feltSurface}
            onLayout={(e) => {
              const { width: fw, height: fh } = e.nativeEvent.layout;
              if (fw > 0 && fh > 0 && (Math.abs(fw - feltSize.width) > 2 || Math.abs(fh - feltSize.height) > 2)) {
                setFeltSize({ width: fw, height: fh });
              }
            }}
          >
            {/* Opponent Info Pods + Played Cards distributed evenly around inner perimeter */}
            <View style={styles.seatRing} pointerEvents="box-none">
              {ringPositions.map((pos, idx) => {
                const opp = relativeOpponents[idx];
                if (!opp) return null;
                return (
                  <React.Fragment key={opp.user_id || pos.slot}>
                    {renderRingPodAt(opp, pos.pod)}
                    {renderPlayedCardAt(opp.seat_number, pos.card, 'opp-card')}
                  </React.Fragment>
                );
              })}
              {/* Local player's own played card ONLY (no self info box), always bottom-center */}
              {mySeat != null ? renderPlayedCardAt(mySeat, SELF_CARD_POS, 'self-card') : null}
            </View>

            {pause ? (
              <View style={styles.feltPauseNotice} pointerEvents="none">
                <Text style={styles.feltPauseText}>
                  {isSeatPaused(gs, gs.activeSeat)
                    ? t('pause.waiting', { name: pause.byName })
                    : t('pause.notice', { name: pause.byName })}
                </Text>
              </View>
            ) : null}

            {currentRoom?.game_state?.phase === 'bidding' ? (
              <View style={styles.feltCenterConsole}>
                <Text style={styles.centerConsoleTitle}>
                  {currentRoom?.game_state?.activeSeat === getPlayerSeat(currentRoom?.game_state, userId)
                    ? t('game.turn.yourBid')
                    : t('game.turn.waitingBid', { name: getPlayerName(currentRoom?.game_state?.activeSeat) })}
                </Text>

                {currentRoom?.game_state?.activeSeat === getPlayerSeat(currentRoom?.game_state, userId)
                  && !isSeatPaused(gs, getPlayerSeat(currentRoom?.game_state, userId)) && (() => {
                  const cardsDealt = currentRoom?.game_state?.cardsDealt || 1;
                  const committedBids = Object.values(currentRoom?.game_state?.bids || {});
                  const isFinal = isFinalBidder(currentRoom?.game_state?.players?.length || 0, committedBids.length);
                  const forbiddenBid = isFinal ? calculateForbiddenBid(cardsDealt, committedBids) : -1;
                  const initialBid = forbiddenBid === 0 ? 1 : 0;

                  return (
                    <BidWheel
                      cardsDealt={cardsDealt}
                      isFinal={isFinal}
                      forbiddenBid={forbiddenBid}
                      initialBid={initialBid}
                      onSubmitBid={onPlaceBid}
                      loading={loading}
                      confirmLabel={t('game.bidWheel.confirm')}
                      hookLabel={t('game.bidWheel.hook')}
                      ofTricksLabel={t('game.bidWheel.ofTricks')}
                    />
                  );
                })()}
              </View>
            ) : (currentRoom?.game_state?.phase === 'trick' || trickHold) ? (
              (() => {
                const mySeatNum = getPlayerSeat(currentRoom?.game_state, userId);
                const isMyTurn = String(currentRoom?.game_state?.activeSeat) === String(mySeatNum)
                  && !isSeatPaused(gs, mySeatNum);
                const activeTrick = currentRoom?.game_state?.trick || [];
                const lastTrick = currentRoom?.game_state?.lastTrickResult;

                const isFinalTrick = currentRoom?.game_state?.phase === 'scoring' || currentRoom?.game_state?.phase === 'game_over';
                let statusTitle = t('game.turn.waitingPlay', {
                  name: getPlayerName(currentRoom?.game_state?.activeSeat),
                });
                if (trickHold) {
                  statusTitle = isFinalTrick
                    ? t('game.trick.finalWon', { name: getPlayerName(lastTrick?.winnerId) })
                    : t('game.trick.won', { name: getPlayerName(lastTrick?.winnerId) });
                } else if (isMyTurn) {
                  statusTitle = activeTrick.length === 0
                    ? t('game.turn.yourLead')
                    : t('game.turn.yourPlay');
                } else {
                  statusTitle = activeTrick.length === 0
                    ? t('game.turn.waitingLead', { name: getPlayerName(currentRoom?.game_state?.activeSeat) })
                    : t('game.turn.waitingPlay', { name: getPlayerName(currentRoom?.game_state?.activeSeat) });
                }

                return (
                  <View style={styles.centerStatusOverlay} pointerEvents="none">
                    <Text style={styles.centerStatusPill}>{statusTitle}</Text>
                  </View>
                );
              })()
            ) : currentRoom?.game_state?.phase === 'scoring' ? (
              <View style={styles.feltCenterConsole}>
                <Text style={styles.centerConsoleTitle}>{t('game.scoring.roundComplete', { round: currentRoom?.game_state?.roundNumber || 1 })}</Text>
                {currentRoom?.game_state?.lastTrickResult && (
                  <Text style={styles.scoringSubtitle}>
                    {t('game.scoring.finalTrick', { name: getPlayerName(currentRoom?.game_state?.lastTrickResult?.winnerId) })}
                  </Text>
                )}

                <View style={styles.scoreTable}>
                  <View style={styles.scoreTableHeader}>
                    <Text style={[styles.scoreTableHeaderText, { flex: 1.2 }]}>{t('game.table.player')}</Text>
                    <Text style={[styles.scoreTableHeaderText, { flex: 1, textAlign: 'center' }]}>{t('game.table.bid')}</Text>
                    <Text style={[styles.scoreTableHeaderText, { flex: 1, textAlign: 'center' }]}>{t('game.table.won')}</Text>
                    <Text style={[styles.scoreTableHeaderText, { flex: 1.2, textAlign: 'right' }]}>{t('game.table.round')}</Text>
                    <Text style={[styles.scoreTableHeaderText, { flex: 1.2, textAlign: 'right' }]}>{t('game.table.total')}</Text>
                  </View>
                  {currentRoom?.game_state?.players?.map(p => {
                    const bid = currentRoom?.game_state?.bids?.[p.user_id] ?? 0;
                    const won = currentRoom?.game_state?.tricksWon?.[p.user_id] ?? 0;
                    const pts = currentRoom?.game_state?.roundScores?.[p.user_id] ?? 0;
                    const total = currentRoom?.game_state?.cumulativeScores?.[p.user_id] ?? 0;
                    const isSuccess = bid === won;

                    return (
                      <View key={p.user_id} style={styles.scoreTableRow}>
                        <Text style={[styles.scoreTableCell, { flex: 1.2 }]} numberOfLines={1}>{p.nickname || t('app.player')}</Text>
                        <Text style={[styles.scoreTableCell, { flex: 1, textAlign: 'center' }]}>{bid}</Text>
                        <Text style={[styles.scoreTableCell, { flex: 1, textAlign: 'center' }]}>{won}</Text>
                        <Text style={[styles.scoreTableCell, { flex: 1.2, textAlign: 'right', color: isSuccess ? '#10b981' : '#ef4444' }]}>
                          {pts >= 0 ? `+${pts}` : pts}
                        </Text>
                        <Text style={[styles.scoreTableCell, { flex: 1.2, textAlign: 'right', color: '#60a5fa', fontWeight: '800' }]}>
                          {total}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {currentRoom?.game_state?.roundNumber >= currentRoom?.game_state?.totalRounds ? (
                  <View style={styles.scoringActionRow}>
                    <Text style={styles.finalScoreTitle}>{t('game.scoring.allRounds', { total: currentRoom?.game_state?.totalRounds })}</Text>
                    {currentRoom?.host_id === userId && (
                      <TouchableOpacity
                        style={styles.primaryButton}
                        onPress={onEndGame}
                      >
                        <Text style={styles.primaryButtonText}>{t('game.scoring.viewPodium')}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : (
                  currentRoom?.game_state?.config?.requireManualNextRound ? (
                    currentRoom?.host_id === userId ? (
                      <TouchableOpacity
                        style={styles.primaryButton}
                        onPress={onNextRound}
                      >
                        <Text style={styles.primaryButtonText}>{t('game.scoring.startRound', { round: currentRoom?.game_state?.roundNumber + 1 })}</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={styles.waitingText}>
                        {t('game.scoring.waitingHost', { round: currentRoom?.game_state?.roundNumber + 1 })}
                      </Text>
                    )
                  ) : (
                    <View style={styles.scoringActionRow}>
                      <Text style={styles.countdownText}>
                        {t('game.scoring.countdown', {
                          round: currentRoom?.game_state?.roundNumber + 1,
                          seconds: roundCountdown !== null ? roundCountdown : 5,
                        })}
                      </Text>
                      {currentRoom?.host_id === userId && (
                        <TouchableOpacity
                          style={styles.secondaryButton}
                          onPress={onNextRound}
                        >
                          <Text style={styles.secondaryButtonText}>{t('game.scoring.dealNow')}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )
                )}
              </View>
            ) : currentRoom?.game_state?.phase === 'game_over' ? (
              <View style={styles.feltCenterConsole}>
                <Text style={styles.finalGameTitle}>{t('game.over.title')}</Text>
                <Text style={styles.finalGameSubtitle}>
                  {t('game.over.subtitle', { total: currentRoom?.game_state?.totalRounds })}
                </Text>

                <View style={styles.leaderboardTable}>
                  {(() => {
                    const gs = currentRoom?.game_state;
                    if (!gs) return null;

                    const sortedPlayers = [...(gs.players || [])]
                      .sort((a, b) => (gs.cumulativeScores?.[b.user_id] || 0) - (gs.cumulativeScores?.[a.user_id] || 0));

                    if (sortedPlayers.length === 0) return null;

                    const rankedPlayers = [];
                    let rank = 1;
                    for (let i = 0; i < sortedPlayers.length; i++) {
                      if (i > 0 && (gs.cumulativeScores?.[sortedPlayers[i].user_id] || 0) < (gs.cumulativeScores?.[sortedPlayers[i-1].user_id] || 0)) {
                        rank = i + 1;
                      }
                      rankedPlayers.push({
                        player: sortedPlayers[i],
                        score: gs.cumulativeScores?.[sortedPlayers[i].user_id] || 0,
                        rank: rank
                      });
                    }

                    const highestScore = rankedPlayers.length > 0 ? rankedPlayers[0].score : 0;

                    return rankedPlayers.map(({ player, score, rank }, idx) => {
                      const isWinner = score === highestScore && highestScore > 0;
                      
                      let medal;
                      if (rank === 1) medal = '🥇';
                      else if (rank === 2) medal = '🥈';
                      else if (rank === 3) medal = '🥉';
                      else medal = `#${rank}`;

                      return (
                        <View 
                          key={player.user_id} 
                          style={[styles.leaderboardRow, idx === rankedPlayers.length - 1 && { borderBottomWidth: 0 }]}
                        >
                          <View style={styles.leaderboardLeft}>
                            <Text style={[styles.leaderboardMedal, isWinner && { color: '#eab308' }]}>
                              {medal}
                            </Text>
                            <Text style={[styles.leaderboardName, isWinner && { color: '#ffffff', fontWeight: '800' }]}>
                              {player.nickname || player.profiles?.nickname || t('app.player')}
                              {isWinner ? t('game.over.winner') : ''}
                            </Text>
                          </View>
                          <Text style={[styles.leaderboardScore, isWinner && { color: '#10b981' }]}>
                            {t('game.over.pts', { score })}
                          </Text>
                        </View>
                      );
                    });
                  })()}
                </View>

                <View style={styles.finalGameActions}>
                  <TouchableOpacity 
                    style={styles.secondaryButton}
                    onPress={() => setShowScoreModal(true)}
                  >
                    <Text style={styles.secondaryButtonText}>{t('game.over.viewScorecard')}</Text>
                  </TouchableOpacity>

                  {currentRoom.host_id === userId && (
                    <TouchableOpacity 
                      style={styles.primaryButton}
                      onPress={onResetToLobby}
                    >
                      <Text style={styles.primaryButtonText}>{t('game.over.returnLobby')}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      <View style={styles.handSection}>
        {(() => {
          const mySeat = getPlayerSeat(currentRoom?.game_state, userId);
          const isLead = mySeat === currentRoom?.game_state?.initiativeSeat;
          const myBid = currentRoom?.game_state?.bids?.[userId];
          const myWon = currentRoom?.game_state?.tricksWon?.[userId] ?? 0;
          return (
            <View style={styles.handHeader}>
              <Text style={styles.handHeaderTitle}>
                {t('game.hand.title')}{isLead ? t('game.hand.lead') : ''}
              </Text>
              <View style={styles.handStatsBadge}>
                <Text style={styles.handStatsText}>
                  {t('game.hand.stats', { bid: myBid !== undefined ? myBid : '—', won: myWon })}
                </Text>
              </View>
            </View>
          );
        })()}
        
        <View 
          style={styles.handContainer}
          onLayout={(e) => setHandAreaWidth(e.nativeEvent.layout.width)}
        >
          {(() => {
            const rawHand = currentRoom?.game_state?.hands?.[userId] || [];
            const myHand = sortHand(rawHand);
            const mySeat = getPlayerSeat(currentRoom?.game_state, userId);
            const isTrickPhase = currentRoom?.game_state?.phase === 'trick';
            const isMyTurn = isTrickPhase &&
                             String(currentRoom?.game_state?.activeSeat) === String(mySeat) &&
                             !isSeatPaused(currentRoom?.game_state, mySeat) &&
                             !trickHold;
            const activeTrick = currentRoom?.game_state?.trick || [];
            const leadCard = activeTrick.length > 0 ? activeTrick[0].card : null;

            return (
              <HandView
                hand={myHand}
                selectedIndex={selectedCardIdx}
                onSelect={(idx) => setSelectedCardIdx(idx)}
                onPlay={(idx, card) => {
                  const rawIndex = (currentRoom?.game_state?.hands?.[userId] || []).findIndex(
                    c => c.suit === card.suit && c.rank === card.rank
                  );
                  onPlayCard(rawIndex !== -1 ? rawIndex : idx, card);
                  setSelectedCardIdx(null);
                  setAnimatingCardIdx(null);
                }}
                isMyTurn={isMyTurn}
                leadCard={leadCard}
                animatingCardIdx={animatingCardIdx}
                setAnimatingCardIdx={setAnimatingCardIdx}
                flyAnimY={flyAnimY}
                flyAnimScale={flyAnimScale}
                loading={loading}
                handAreaWidth={handAreaWidth}
                width={width}
              />
            );
          })()}
        </View>

        <View style={styles.exitRow}>
          <TouchableOpacity
            style={styles.exitPill}
            onPress={() => setShowExitConfirm(true)}
            activeOpacity={0.8}
          >
            <Text style={styles.exitPillText}>✕ {t('game.exit.button')}</Text>
          </TouchableOpacity>
        </View>

        <Modal
          visible={showExitConfirm}
          transparent
          animationType="fade"
          onRequestClose={() => setShowExitConfirm(false)}
        >
          <View style={styles.exitModalOverlay}>
            <View style={styles.exitModalContent}>
              <Text style={styles.exitModalTitle}>
                {isHost ? t('game.exit.titleHost') : t('game.exit.titleGuest')}
              </Text>
              <Text style={styles.exitModalBody}>
                {isHost ? t('game.exit.bodyHost') : t('game.exit.bodyGuest')}
              </Text>
              <View style={styles.exitModalButtons}>
                <TouchableOpacity
                  style={styles.exitModalCancelBtn}
                  onPress={() => setShowExitConfirm(false)}
                >
                  <Text style={styles.exitModalCancelText}>{t('game.exit.stay')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.exitModalConfirmBtn}
                  onPress={() => {
                    setShowExitConfirm(false);
                    (onLeaveTable || onExit)?.();
                  }}
                >
                  <Text style={styles.exitModalConfirmText}>
                    {isHost ? t('game.exit.confirmHost') : t('game.exit.confirmGuest')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <Modal
          visible={showBugModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowBugModal(false)}
        >
          <View style={styles.exitModalOverlay}>
            <View style={styles.bugModalContent}>
              <Text style={styles.exitModalTitle}>{t('game.bug.title')}</Text>
              <Text style={styles.bugModalCaption}>
                {t('game.bug.caption', {
                  id: currentRoom?.id,
                  round: currentRoom?.game_state?.roundNumber || 1,
                  phase: currentRoom?.game_state?.phase || 'unknown',
                })}
              </Text>
              <TextInput
                style={styles.bugTextInput}
                placeholder={t('game.bug.placeholder')}
                placeholderTextColor="#64748b"
                maxLength={500}
                multiline
                numberOfLines={4}
                value={bugNote}
                onChangeText={setBugNote}
              />
              {bugStatus ? (
                <Text style={styles.bugStatusText}>{bugStatus}</Text>
              ) : null}
              <View style={styles.exitModalButtons}>
                <TouchableOpacity
                  style={styles.exitModalCancelBtn}
                  onPress={() => setShowBugModal(false)}
                >
                  <Text style={styles.exitModalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.exitModalConfirmBtn,
                    (bugSubmitting || !bugNote.trim()) && { opacity: 0.5 }
                  ]}
                  disabled={bugSubmitting || !bugNote.trim()}
                  onPress={handleSubmitBugReport}
                >
                  <Text style={styles.exitModalConfirmText}>{t('game.bug.send')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </View>
  );
};

const createStyles = (theme) => StyleSheet.create({
  cardWide: {
    backgroundColor: theme.card,
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: 0,
    width: '100%',
    minHeight: 740,
    alignSelf: 'stretch',
    justifyContent: 'space-between',
    overflow: 'hidden',
    borderWidth: 0,
  },
  matchStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.surfaceBorder,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 8,
    gap: 8,
  },
  bidTensionBidding: {
    backgroundColor: theme.infoBg,
    borderColor: theme.infoBorder,
  },
  matchTrumpBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  matchTrumpLabel: {
    color: theme.warnText,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  matchTrumpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 3,
    gap: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 3,
  },
  matchTrumpRank: { fontSize: 16, fontWeight: '900', lineHeight: 18 },
  matchTrumpSuit: { fontSize: 17, fontWeight: '900', lineHeight: 18 },
  topHUD: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: theme.surfaceBorder,
    marginBottom: 8,
  },
  hudLeft: {
    flex: 1,
    minWidth: 0,
  },
  hudText: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.text,
  },
  hudSubText: {
    fontSize: 11,
    color: theme.mutedText,
    marginTop: 2,
  },
  hudRight: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    flexShrink: 1,
    maxWidth: '65%',
  },
  hudButton: {
    backgroundColor: theme.hudButton,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.hudButtonBorder,
  },
  hudButtonText: {
    color: theme.hudButtonText,
    fontSize: 11,
    fontWeight: '700',
  },
  bugButton: {
    backgroundColor: theme.hudButton,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.hudButtonBorder,
  },
  bugButtonText: {
    fontSize: 14,
  },
  opponentsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  opponentPod: {
    width: '30%',
    backgroundColor: theme.surface,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderWidth: 2,
    borderColor: theme.surfaceBorder,
    alignItems: 'center',
  },
  opponentPodActive: {
    borderColor: theme.podActiveBorder,
    backgroundColor: theme.podActiveBg,
  },
  opponentPodName: {
    color: theme.text,
    fontWeight: '700',
    fontSize: 11,
    marginBottom: 2,
  },
  opponentPodCards: {
    color: theme.mutedText,
    fontSize: 10,
    marginBottom: 2,
  },
  opponentPodStats: {
    color: theme.accent,
    fontWeight: '700',
    fontSize: 9.5,
  },
  tableRail: {
    backgroundColor: theme.railBg,
    borderColor: theme.railBorder,
    borderWidth: 5,
    borderRadius: 28,
    padding: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  feltSurfaceContainer: {
    position: 'relative',
    minHeight: 240,
  },
  feltPerspectiveOverlay: {
    ...StyleSheet.absoluteFillObject,
    transform: [{ perspective: 900 }, { rotateX: '10deg' }],
    backgroundColor: 'transparent',
  },
  feltSurface: {
    backgroundColor: theme.feltBg,
    borderColor: theme.feltBorder,
    borderWidth: 1.5,
    borderRadius: 20,
    padding: 12,
    minHeight: 400,
    position: 'relative',
    justifyContent: 'center',
  },
  seatRing: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
  },
  ringPod: {
    position: 'absolute',
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 7,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  ringPodCompact: { paddingHorizontal: 5, paddingVertical: 3, borderRadius: 8 },
  ringPodActive: { borderColor: '#FACC15', backgroundColor: 'rgba(30, 41, 59, 0.96)', borderWidth: 2 },
  ringPodPaused: { borderColor: theme.podPausedBorder, backgroundColor: theme.podPausedBg },
  ringPodName: { color: '#F8FAFC', fontSize: 11.5, fontWeight: '900', maxWidth: 84 },
  ringPodNameCompact: { fontSize: 10, maxWidth: 68 },
  ringPodStats: { fontSize: 12, fontWeight: '900', marginTop: 1 },
  ringPodStatsCompact: { fontSize: 10.5 },
  ringPodBidText: { color: '#7DD3FC', fontWeight: '900' },
  ringPodWonText: { color: '#FDE047', fontWeight: '900' },
  ringPodWonMet: { color: '#4ADE80', fontWeight: '900' },
  ringPodBiddingNow: { color: '#FBBF24', fontWeight: '900' },
  ringPodPause: { position: 'absolute', top: -6, right: -5, fontSize: 11 },
  ringCard: {
    position: 'absolute',
    backgroundColor: '#FFFFFF',
    borderRadius: 7,
    borderWidth: 1.2,
    borderColor: '#CBD5E1',
    padding: 3,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 11,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 5,
  },
  ringCardCompact: { padding: 2, borderRadius: 6 },
  ringCardRank: { fontSize: 15, lineHeight: 16, fontWeight: '900' },
  ringCardRankCompact: { fontSize: 12, lineHeight: 13 },
  ringCardSuit: { fontSize: 22, lineHeight: 24 },
  ringCardSuitCompact: { fontSize: 16, lineHeight: 18 },
  centerStatusOverlay: {
    position: 'absolute',
    top: '48%',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 18,
  },
  centerStatusPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.55)',
    color: '#FDE047',
    fontSize: 13,
    fontWeight: '900',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    textAlign: 'center',
  },
  feltPauseNotice: {
    position: 'absolute',
    top: '44%',
    left: 16,
    right: 16,
    zIndex: 30,
    alignItems: 'center',
  },
  feltPauseText: {
    color: '#fef3c7',
    backgroundColor: 'rgba(120,53,15,0.94)',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
  },
  pauseHudButton: { borderColor: '#f59e0b' },
  trumpCardContainer: {
    position: 'absolute',
    top: 8,
    right: 8,
    alignItems: 'center',
    zIndex: 10,
  },
  trumpLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#10b981',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  noTrumpBadge: {
    backgroundColor: '#78350f',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  noTrumpText: {
    color: '#fbbf24',
    fontWeight: '800',
    fontSize: 10,
  },
  trumpCard: {
    width: 42,
    height: 58,
    borderRadius: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    padding: 4,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  trumpCardRank: {
    fontWeight: '800',
    fontSize: 12,
    lineHeight: 13,
  },
  trumpCardSuit: {
    fontSize: 22,
    lineHeight: 24,
  },
  trumpCardPlaceholder: {
    width: 42,
    height: 58,
    borderRadius: 6,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.surfaceBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  trumpCardPlaceholderText: {
    color: theme.mutedText,
    fontSize: 11,
  },
  feltCenterConsole: {
    width: '68%',
    alignSelf: 'center',
    alignItems: 'center',
    paddingTop: 8,
    zIndex: 20,
  },
  centerConsoleTitle: {
    color: theme.text,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  bidderGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginVertical: 8,
  },
  bidderPod: {
    alignItems: 'center',
    minWidth: 52,
    paddingVertical: 5,
    paddingHorizontal: 8,
    backgroundColor: theme.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.surfaceBorder,
  },
  bidderName: {
    color: theme.subtleText,
    fontSize: 10,
    fontWeight: '600',
  },
  bidderBid: {
    color: theme.mutedText,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  bidderBidPlaced: {
    color: theme.hostBtn,
  },
  bidTensionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 16,
    marginBottom: 8,
  },
  bidTensionFight: {
    backgroundColor: theme.dangerBg,
    borderColor: theme.dangerBorder,
  },
  bidTensionYield: {
    backgroundColor: theme.successBg,
    borderColor: theme.successBorder,
  },
  bidTensionText: {
    color: theme.text,
    fontSize: 11,
    fontWeight: '700',
  },
  trickCardsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
    minHeight: 74,
    alignItems: 'center',
  },
  emptyTrickState: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  emptyTrickText: {
    color: theme.subtleText,
    fontStyle: 'italic',
    fontSize: 12,
  },
  trickCardWrapper: {
    alignItems: 'center',
  },
  trickCard: {
    width: 48,
    height: 68,
    backgroundColor: '#ffffff',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    padding: 4,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  trickCardRank: {
    fontWeight: '800',
    fontSize: 14,
    lineHeight: 15,
  },
  trickCardSuit: {
    fontSize: 22,
    lineHeight: 24,
  },
  trickCardPlayer: {
    color: theme.text,
    fontSize: 10,
    marginTop: 3,
    fontWeight: '700',
  },
  scoreTable: {
    width: '95%',
    backgroundColor: theme.surface,
    borderRadius: 10,
    padding: 8,
    borderWidth: 1.5,
    borderColor: theme.surfaceBorder,
    marginVertical: 6,
  },
  scoreTableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: theme.divider,
    paddingBottom: 4,
    marginBottom: 4,
  },
  scoreTableHeaderText: {
    color: theme.mutedText,
    fontSize: 10,
    fontWeight: '700',
  },
  scoreTableRow: {
    flexDirection: 'row',
    paddingVertical: 3,
  },
  scoreTableCell: {
    color: theme.text,
    fontSize: 11,
  },
  scoringSubtitle: {
    color: theme.accent,
    fontWeight: '700',
    fontSize: 12,
    marginBottom: 8,
    textAlign: 'center',
  },
  scoringActionRow: {
    alignItems: 'center',
    marginTop: 10,
  },
  finalScoreTitle: {
    color: theme.warnText,
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  waitingText: {
    color: theme.subtleText,
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 10,
  },
  countdownText: {
    color: theme.accent,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  finalGameTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: theme.warnText,
    marginBottom: 4,
    textAlign: 'center',
  },
  finalGameSubtitle: {
    color: theme.subtleText,
    fontSize: 12,
    marginBottom: 12,
    textAlign: 'center',
  },
  leaderboardTable: {
    width: '95%',
    backgroundColor: theme.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1.5,
    borderColor: theme.surfaceBorder,
  },
  leaderboardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: theme.divider,
  },
  leaderboardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  leaderboardMedal: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.subtleText,
    width: 28,
    textAlign: 'center',
  },
  leaderboardName: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '700',
  },
  leaderboardScore: {
    color: theme.accent,
    fontSize: 16,
    fontWeight: '800',
  },
  finalGameActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  handSection: {
    marginTop: 12,
  },
  handHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  handHeaderTitle: {
    color: theme.text,
    fontWeight: '800',
    fontSize: 15,
  },
  handStatsBadge: {
    backgroundColor: theme.surface,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: theme.accentStrong,
  },
  handStatsText: {
    color: theme.accentStrong,
    fontSize: 13,
    fontWeight: '800',
  },
  handContainer: {
    overflow: 'visible',
    marginTop: 8,
  },
  exitRow: { alignItems: 'flex-end', marginTop: 8 },
  exitPill: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.dangerBorder,
    backgroundColor: theme.dangerBg,
  },
  exitPillText: {
    color: theme.dangerText,
    fontWeight: '700',
    fontSize: 10,
  },
  exitModalOverlay: {
    flex: 1,
    backgroundColor: theme.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  exitModalContent: {
    backgroundColor: theme.card,
    borderRadius: 18,
    padding: 24,
    width: '100%',
    maxWidth: 340,
    borderWidth: 2,
    borderColor: theme.cardBorder,
  },
  exitModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.text,
    marginBottom: 12,
    textAlign: 'center',
  },
  exitModalBody: {
    fontSize: 14,
    color: theme.subtleText,
    marginBottom: 24,
    lineHeight: 20,
    textAlign: 'center',
  },
  exitModalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  exitModalCancelBtn: {
    flex: 1,
    backgroundColor: theme.surface,
    borderWidth: 1.5,
    borderColor: theme.surfaceBorder,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  exitModalCancelText: {
    color: theme.mutedText,
    fontWeight: '700',
    fontSize: 14,
  },
  exitModalConfirmBtn: {
    flex: 1,
    backgroundColor: '#dc2626',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  exitModalConfirmText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  bugModalContent: {
    backgroundColor: theme.card,
    borderRadius: 18,
    padding: 24,
    width: '100%',
    maxWidth: 360,
    borderWidth: 2,
    borderColor: theme.cardBorder,
  },
  bugModalCaption: {
    fontSize: 12,
    color: theme.mutedText,
    marginBottom: 16,
    textAlign: 'center',
  },
  bugTextInput: {
    backgroundColor: theme.inputBg,
    borderRadius: 12,
    padding: 12,
    color: theme.inputText,
    borderWidth: 1.5,
    borderColor: theme.inputBorder,
    marginBottom: 12,
    textAlignVertical: 'top',
    minHeight: 100,
  },
  bugStatusText: {
    fontSize: 14,
    color: theme.hostBtn,
    marginBottom: 12,
    textAlign: 'center',
  },
  primaryButton: {
    backgroundColor: theme.hostBtn,
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  secondaryButton: {
    backgroundColor: theme.secondaryBtn,
    borderWidth: 1.5,
    borderColor: theme.secondaryBorder,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: theme.secondaryText,
    fontWeight: '700',
    fontSize: 13,
  },
  saveHudButton: { borderColor: theme.hostBtn },
  saveHudButtonDim: { opacity: 0.55 },
  saveNoticeText: {
    color: theme.dangerText,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 6,
  },
  saveNoticeSuccess: { color: theme.hostBtn },
  takeOverBanner: {
    backgroundColor: theme.heroBg,
    borderWidth: 1.5,
    borderColor: theme.heroBorder,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    gap: 8,
    alignItems: 'center',
  },
  takeOverText: {
    color: theme.heroSub,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  takeOverBtn: {
    backgroundColor: theme.primaryBtn,
    borderWidth: 1,
    borderColor: theme.primaryBorder,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  takeOverBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
});

export default GameBoard;