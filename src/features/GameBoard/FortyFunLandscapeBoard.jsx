import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  PHASES,
  SUIT_SYMBOL,
  TRUMP,
  effectiveSuit,
  isJoker,
  nextSeat,
  partnerSeat,
  pointsOfCards,
  teamOfSeat,
} from '../../core/engines/fortyScoresEngine';
import { isSeatPaused } from '../../core/gamePause';
import { useLanguage } from '../../i18n/LanguageContext';
import { FullscreenButton } from '../shared/FullscreenControl';

const DIRECTION_OFFSET = {
  north: { x: 0, y: -14 },
  south: { x: 0, y: 14 },
  west: { x: -16, y: 0 },
  east: { x: 16, y: 0 },
};

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

// Module-level animated wrapper so React never remounts card drop zones inside .map().
function AnimatedDropSlot({ quadrant, playKey, children, style }) {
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
          opacity: anim.interpolate({
            inputRange: [0, 1],
            outputRange: [0.8, 1],
          }),
          transform: [
            {
              scale: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [1.22, 1],
              }),
            },
            {
              translateX: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [offset.x, 0],
              }),
            },
            {
              translateY: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [offset.y, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

// Module-level animated hand card for smooth selection lift (-18px) and flick-up on play.
function AnimatedHandCard({
  isSelected,
  flickAnim,
  children,
  style,
}) {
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
    outputRange: [0, -18],
  });

  return (
    <Animated.View
      style={[
        style,
        {
          transform: [{ translateY: liftTranslateY }],
        },
      ]}
    >
      {isSelected ? (
        <Animated.View style={{ transform: [{ translateY: flickAnim }] }}>
          {children}
        </Animated.View>
      ) : children}
    </Animated.View>
  );
}

export default function FortyFunLandscapeBoard({
  currentRoom,
  userId,
  players,
  gs,
  phase,
  pause,
  mySeat,
  myTeam,
  bankerSeat,
  bankerTeam,
  attackerTeam,
  isHost,
  isBanker,
  isAttacker,
  isMySeatPaused,
  isMyTurn,
  nextToAct,
  myHand,
  played,
  heldTrick,
  faultPreview,
  selected,
  eligibleIds,
  flipEligible,
  flipSelected,
  flipPending,
  flipSecondsLeft,
  requiredLevel,
  selectionInfo,
  buriedCount,
  buriedCardsCount,
  canViewBuried,
  activeTrickPoints,
  pendingCaller,
  canCallRevolution,
  iAmPartnerOfCaller,
  scoringRevealed,
  loading,
  canSaveGame,
  canTakeOverHost,
  onTakeOverHost,
  saveBusy,
  saveNotice,
  errorText,
  isSoundMuted,
  setIsSoundMuted,
  onToggleCard,
  onFlipTrump,
  onPlaySelected,
  onBurySelected,
  onResolveNoFlip,
  onCallRevolution,
  onAnswerRevolution,
  onBeginBurying,
  onMarkReady,
  onStartNextHand,
  onSave,
  onPauseGame,
  onResumeGame,
  onLeaveTable,
  onOpenRules,
  onOpenHistory,
  onOpenBuried,
  onOpenExit,
  onToggleLayout,
  playerName,
  teamLabel,
}) {
  const { t, language } = useLanguage();
  const { width, height } = useWindowDimensions();
  const isPortraitViewport = height > width;
  const compactHeight = height < 440;

  const flickAnim = useRef(new Animated.Value(0)).current;
  const styles = useMemo(() => createStyles(compactHeight, width), [compactHeight, width]);

  const isTrumpCard = (card) => Boolean(gs.trumpSuit)
    && mySeat != null
    && effectiveSuit(card, gs, mySeat) === TRUMP;

  const trumpCount = myHand.filter((card) => isTrumpCard(card)).length;
  const firstSideIndex = trumpCount < myHand.length ? trumpCount : -1;

  // Wide horizontal card fan: generous spacing on landscape desktop/mobile, even with 16+ cards.
  const handCardWidth = myHand.length > 15 ? 46 : compactHeight ? 48 : 56;
  const handCardHeight = myHand.length > 15 ? 64 : compactHeight ? 68 : 78;
  const availableHandWidth = Math.max(260, Math.min(width - 48, 860));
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

  const seatCardsCount = (seat) => {
    if (seat == null) return 0;
    return gs.hands?.[seat]?.length ?? 0;
  };

  const trickSeatFor = (quadrant) => {
    const base = mySeat || 1;
    if (quadrant === 'south') return base;
    if (quadrant === 'north') return partnerSeat(base);
    if (quadrant === 'east') return nextSeat(base);
    return nextSeat(partnerSeat(base));
  };

  const renderCardFace = (card, { inHand = false, selectable = false, index = 0, fan = false } = {}) => {
    const isSelected = inHand && selected.includes(card.id);
    const joker = isJoker(card);
    const isBigJoker = card.rank === 'JOKER_BIG';
    const corner = joker ? (isBigJoker ? '★' : '☆') : card.rank;
    const suitSymbol = joker ? (isBigJoker ? '👑' : '🃏') : (SUIT_SYMBOL[card.suit] || '');
    const red = !joker && (card.suit === 'H' || card.suit === 'D');
    const trump = inHand && isTrumpCard(card);
    const eligible = inHand && eligibleIds.has(card.id);
    const gap = inHand && index === firstSideIndex && firstSideIndex > 0;
    const jokerCornerLabel = joker
      ? (language === 'zh-TW'
        ? (isBigJoker ? '大王' : '小王')
        : (isBigJoker ? 'BIG' : 'GREY'))
      : null;

    const cardNode = (
      <TouchableOpacity
        key={!inHand ? card.id : undefined}
        onPress={() => selectable && onToggleCard(card.id)}
        disabled={!selectable}
        activeOpacity={0.9}
        style={[
          styles.playingCard,
          inHand && { width: handCardWidth, height: handCardHeight },
          !inHand && styles.trickCard,
          trump && styles.playingCardTrump,
          eligible && styles.playingCardEligible,
          joker && (isBigJoker ? styles.cardJokerBig : styles.cardJokerSmall),
          isSelected && styles.playingCardSelected,
          !inHand && fan && index > 0 && { marginLeft: -18, zIndex: index + 1 },
        ]}
      >
        <View style={styles.cardCorner}>
          <Text
            style={[
              styles.cardCornerRank,
              compactHeight && inHand && styles.compactCornerRank,
              red && styles.cardRedText,
              joker && (isBigJoker ? styles.cardJokerBigText : styles.cardJokerSmallText),
            ]}
          >
            {corner}
          </Text>
          <Text
            style={[
              joker ? styles.cardJokerCornerLabel : styles.cardCornerSuit,
              red && styles.cardRedText,
              joker && (isBigJoker ? styles.cardJokerBigText : styles.cardJokerSmallText),
            ]}
          >
            {joker ? jokerCornerLabel : suitSymbol}
          </Text>
        </View>
        <Text
          style={[
            styles.cardCenterSymbol,
            compactHeight && inHand && styles.compactCenterSymbol,
            joker && styles.cardCenterJoker,
            red && styles.cardRedText,
          ]}
        >
          {suitSymbol}
        </Text>
        {trump && !joker ? <Text style={styles.trumpTag}>{t('board.trumpTag')}</Text> : null}
        {card.revealed ? <Text style={styles.revealedDot}>•</Text> : null}
      </TouchableOpacity>
    );

    if (!inHand) return cardNode;

    return (
      <AnimatedHandCard
        key={card.id}
        isSelected={isSelected}
        flickAnim={flickAnim}
        style={{
          marginLeft: index === 0 ? 0 : (gap ? 10 : overlap),
          zIndex: isSelected ? 99 : index + 1,
        }}
      >
        {cardNode}
      </AnimatedHandCard>
    );
  };

  const renderTrickDropZone = (quadrant) => {
    const seat = trickSeatFor(quadrant);
    const source = heldTrick && played.length === 0 ? (heldTrick.plays || []) : played;
    const play = source.find((entry) => entry.seat === seat);
    if (!play) return null;
    const cards = faultPreview && faultPreview.seat === seat
      ? faultPreview.attemptedCards
      : play.cards;
    const playKey = `${quadrant}:${gs.handNumber || 0}:${cards.map((c) => c.id).join(',')}`;

    return (
      <AnimatedDropSlot
        quadrant={quadrant}
        playKey={playKey}
        style={styles.dropSlotInner}
      >
        <View style={styles.dropCardsRow}>
          {cards.map((card, idx) => renderCardFace(card, { fan: true, index: idx }))}
        </View>
      </AnimatedDropSlot>
    );
  };

  const renderSeatPod = (seat, orientation = 'horizontal') => {
    if (seat == null) return null;
    const player = players.find((p) => p.seat_number === seat);
    const active = phase === PHASES.PLAYING && nextToAct === seat;
    const paused = isSeatPaused(gs, seat);
    const team = teamOfSeat(seat);
    const isRedTeam = team === 'A';

    return (
      <View
        style={[
          styles.seatPod,
          orientation === 'vertical' && styles.seatPodSide,
          active && styles.seatPodActive,
          paused && styles.seatPodPaused,
        ]}
      >
        <View style={[styles.avatarDot, isRedTeam ? styles.avatarRed : styles.avatarBlue]}>
          <Text style={styles.avatarInitial}>
            {(player?.nickname || 'P').slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={styles.seatMeta}>
          <View style={styles.seatNameRow}>
            <Text style={styles.seatName} numberOfLines={1}>
              {player?.nickname || t('app.player')}
            </Text>
            {bankerSeat === seat ? <Text style={styles.crownIcon}>👑</Text> : null}
          </View>
          <View style={styles.seatSubRow}>
            <Text style={[styles.teamTag, isRedTeam ? styles.teamTagRed : styles.teamTagBlue]}>
              {teamLabel(seat)}
            </Text>
            {paused ? <Text style={styles.pausedBadge}>⏸</Text> : null}
          </View>
        </View>
      </View>
    );
  };

  const renderPhaseOverlay = () => {
    if (mySeat == null) {
      return (
        <View style={styles.centerOverlayCard}>
          <Text style={styles.overlayTitle}>{t('board.notSeated')}</Text>
        </View>
      );
    }

    if (phase === PHASES.DEALING) {
      return (
        <View style={styles.centerOverlayCard}>
          <Text style={styles.overlayTitle}>{t('board.phase.dealing')}</Text>
          <Text style={styles.overlaySub}>
            {t('board.dealing.progress', { dealt: gs.dealtCount || 0 })}
          </Text>
          {gs.trumpSuit ? (
            <Text style={styles.overlayHighlight}>
              {t('board.trumpDeclared', {
                name: playerName(gs.flippedBySeat),
                suit: SUIT_SYMBOL[gs.trumpSuit] || gs.trumpSuit,
                level: gs.handLevel || '—',
              })}
            </Text>
          ) : (
            <Text style={styles.overlayHint}>{t('board.flipHint', { rank: requiredLevel || '—' })}</Text>
          )}
        </View>
      );
    }

    if (phase === PHASES.TRUMP_FLIP) {
      return (
        <View style={styles.centerOverlayCard}>
          <Text style={styles.overlayTitle}>{t('board.phase.flip')}</Text>
          {gs.trumpSuit ? (
            <Text style={styles.overlayHighlight}>
              {t('board.trumpDeclared', {
                name: playerName(gs.flippedBySeat),
                suit: SUIT_SYMBOL[gs.trumpSuit] || gs.trumpSuit,
                level: gs.handLevel || '—',
              })}
            </Text>
          ) : (
            <>
              {flipSecondsLeft != null ? (
                <Text style={styles.countdownText}>
                  {t('board.flipCountdown', { seconds: flipSecondsLeft })}
                </Text>
              ) : null}
              <Text style={styles.overlayHint}>{t('board.flipHint', { rank: requiredLevel || '—' })}</Text>
              <TouchableOpacity
                style={[styles.secondaryBtn, isMySeatPaused && styles.disabled]}
                disabled={isMySeatPaused}
                onPress={onResolveNoFlip}
              >
                <Text style={styles.secondaryBtnText}>{t('board.noFlip')}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      );
    }

    if (phase === PHASES.KITTY_REVEAL) {
      return (
        <View style={styles.centerOverlayCard}>
          <Text style={styles.overlayTitle}>{t('board.phase.kittyReveal')}</Text>
          <Text style={styles.overlayHint}>{t('board.kittyRevealHint')}</Text>
        </View>
      );
    }

    if (phase === PHASES.REVOLUTION) {
      const revealedSuit = gs.kittyReveal?.suit;
      return (
        <View style={styles.centerOverlayCard}>
          <Text style={styles.overlayTitle}>{t('board.phase.revolution')}</Text>
          {gs.isKittyInvertedBanker && revealedSuit ? (
            <Text style={styles.overlayHint}>{t('board.kittyRevealed', { suit: revealedSuit })}</Text>
          ) : null}
          {pendingCaller != null ? (
            <Text style={styles.overlayHint}>{t('board.revolutionPending', { seat: pendingCaller })}</Text>
          ) : null}
          <View style={styles.overlayBtnRow}>
            {iAmPartnerOfCaller ? (
              <>
                <TouchableOpacity
                  style={[styles.primaryBtn, isMySeatPaused && styles.disabled]}
                  disabled={isMySeatPaused}
                  onPress={() => onAnswerRevolution(true)}
                >
                  <Text style={styles.primaryBtnText}>{t('board.approve')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.secondaryBtn, isMySeatPaused && styles.disabled]}
                  disabled={isMySeatPaused}
                  onPress={() => onAnswerRevolution(false)}
                >
                  <Text style={styles.secondaryBtnText}>{t('board.decline')}</Text>
                </TouchableOpacity>
              </>
            ) : null}
            {canCallRevolution ? (
              <TouchableOpacity
                style={[styles.dangerBtn, isMySeatPaused && styles.disabled]}
                disabled={isMySeatPaused}
                onPress={onCallRevolution}
              >
                <Text style={styles.primaryBtnText}>{t('board.revolutionCall')}</Text>
              </TouchableOpacity>
            ) : null}
            {isHost ? (
              <TouchableOpacity style={styles.secondaryBtn} onPress={onBeginBurying}>
                <Text style={styles.secondaryBtnText}>{t('board.continue')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      );
    }

    if (phase === PHASES.SCORING || phase === PHASES.HAND_COMPLETE) {
      const result = gs.scoreResult;
      const requireAllReady = currentRoom?.config?.requireAllReady !== false;
      const readyList = Array.isArray(gs.readyNextRoundPlayers) ? gs.readyNextRoundPlayers : [];
      const isMeReady = Boolean(userId && readyList.includes(userId));
      const showingLastTrick = (phase === PHASES.HAND_COMPLETE || phase === PHASES.MATCH_OVER) && !scoringRevealed;

      if (showingLastTrick) {
        return null;
      }

      return (
        <View style={styles.centerOverlayCard}>
          <Text style={styles.overlayTitle}>{t('board.handSummary')}</Text>
          {result ? (
            <>
              <Text style={styles.overlaySub}>
                {t('board.summaryPoints', {
                  captured: result.capturedPoints ?? 0,
                  bonus: result.buriedBonus ?? 0,
                  total: result.totalPoints ?? 0,
                })}
              </Text>
              <Text style={styles.overlayHint}>
                {result.bankerStays
                  ? t('board.bankerStays', { delta: result.bankerDelta })
                  : t('board.attackersTake', { delta: result.attackerDelta })}
              </Text>
            </>
          ) : null}
          {requireAllReady ? (
            <View style={styles.readyBlock}>
              <View style={styles.readyPills}>
                {players.map((p) => {
                  const ready = Boolean(p.user_id && readyList.includes(p.user_id));
                  return (
                    <Text key={p.user_id || p.seat_number} style={styles.readyPill}>
                      {ready ? '✅' : '⏳'} {p.nickname || t('app.seat', { seat: p.seat_number })}
                    </Text>
                  );
                })}
              </View>
              <TouchableOpacity
                style={[styles.primaryBtn, (isMeReady || isMySeatPaused || loading) && styles.disabled]}
                disabled={isMeReady || isMySeatPaused || loading}
                onPress={onMarkReady}
              >
                <Text style={styles.primaryBtnText}>
                  {isMeReady ? t('board.readyWaitingOthers') : t('board.readyNextRound')}
                </Text>
              </TouchableOpacity>
            </View>
          ) : isHost ? (
            <TouchableOpacity
              style={[styles.primaryBtn, isMySeatPaused && styles.disabled]}
              disabled={isMySeatPaused}
              onPress={onStartNextHand}
            >
              <Text style={styles.primaryBtnText}>{t('board.nextHand')}</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.overlayHint}>{t('board.waitingHostNext')}</Text>
          )}
        </View>
      );
    }

    if (phase === PHASES.MATCH_OVER) {
      const winner = gs.matchWinner;
      return (
        <View style={styles.centerOverlayCard}>
          <Text style={styles.overlayTitle}>{t('board.phase.over')}</Text>
          <Text style={styles.overlayHighlight}>
            {t('board.matchWinner', {
              team: winner ? t(winner === 'A' ? 'board.teamA' : 'board.teamB') : '—',
            })}
          </Text>
          <Text style={styles.overlaySub}>
            {t('board.teamA')} {gs.teams?.A?.level || '—'} • {t('board.teamB')} {gs.teams?.B?.level || '—'}
          </Text>
          {isHost ? (
            <TouchableOpacity style={styles.secondaryBtn} onPress={onLeaveTable}>
              <Text style={styles.secondaryBtnText}>{t('board.backToLobby')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      );
    }

    return null;
  };

  const renderFloatingAction = () => {
    if (mySeat == null) return null;

    if ((phase === PHASES.DEALING || phase === PHASES.TRUMP_FLIP)
      && !gs.trumpSuit
      && flipEligible.length > 0) {
      return (
        <TouchableOpacity
          style={[styles.actionBtn, (!flipSelected || flipPending || isMySeatPaused) && styles.disabled]}
          disabled={!flipSelected || flipPending || isMySeatPaused}
          onPress={onFlipTrump}
          hitSlop={{ top: 10, bottom: 10, left: 14, right: 14 }}
        >
          <Text style={styles.actionBtnText}>{t('board.flipTrump')}</Text>
        </TouchableOpacity>
      );
    }

    if (phase === PHASES.BURYING && isBanker) {
      return (
        <TouchableOpacity
          style={[styles.actionBtn, (selected.length !== 6 || isMySeatPaused) && styles.disabled]}
          disabled={selected.length !== 6 || isMySeatPaused}
          onPress={() => triggerFlickThen(onBurySelected)}
        >
          <Text style={styles.actionBtnText}>
            {t('board.buryCount', { count: selected.length })}
          </Text>
        </TouchableOpacity>
      );
    }

    if (phase === PHASES.PLAYING && isMyTurn) {
      return (
        <TouchableOpacity
          style={[
            styles.actionBtn,
            (selected.length === 0 || !selectionInfo.valid || loading) && styles.disabled,
          ]}
          disabled={selected.length === 0 || !selectionInfo.valid || loading}
          onPress={() => triggerFlickThen(onPlaySelected)}
        >
          <Text style={styles.actionBtnText}>
            {selectionInfo.valid && selectionInfo.label
              ? `${t('board.playSelected')} · ${selectionInfo.label}`
              : t('board.playSelected')}
          </Text>
        </TouchableOpacity>
      );
    }

    return null;
  };

  const trumpIsRed = gs.trumpSuit === 'H' || gs.trumpSuit === 'D';
  const phaseOverlay = renderPhaseOverlay();
  const floatingAction = renderFloatingAction();
  const turnText = phase === PHASES.PLAYING
    ? (isMyTurn
      ? (played.length === 0 ? t('board.turn.yourLead') : t('board.turn.yourPlay'))
      : t('board.turn.waiting', { name: playerName(nextToAct) }))
    : phase === PHASES.BURYING
      ? `${t('board.phase.burying')} (${buriedCount}/6)`
      : '';

  return (
    <View style={styles.root}>
      {isPortraitViewport ? (
        <View style={styles.rotateBanner}>
          <Text style={styles.rotateBannerText}>📱 {t('board.layout.rotateHint')}</Text>
        </View>
      ) : null}

      {canTakeOverHost ? (
        <View style={styles.takeOverBanner}>
          <Text style={styles.takeOverText}>{t('host.offlineTitle')}</Text>
          <TouchableOpacity
            style={[styles.takeOverBtn, loading && styles.disabled]}
            disabled={loading}
            onPress={() => onTakeOverHost && onTakeOverHost()}
          >
            <Text style={styles.takeOverBtnText}>
              {loading ? t('host.takingOver') : t('host.takeOverBtn')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Wood + Felt 2D Flexbox Table */}
      <View style={styles.woodRail}>
        <View style={styles.felt}>
          {/* Top Compact HUD Bar */}
          <View style={styles.topHud}>
            <View style={styles.hudGroupLeft}>
              <TouchableOpacity style={styles.hudPill} onPress={onOpenExit}>
                <Text style={styles.hudPillText}>✕</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.hudPill} onPress={onOpenRules}>
                <Text style={styles.hudPillText}>{t('board.rules')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.hudPill} onPress={() => onOpenHistory('scoring')}>
                <Text style={styles.hudPillText}>{t('board.scorecard')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.hudPill, pause && styles.hudPillActive]}
                onPress={pause ? onResumeGame : onPauseGame}
              >
                <Text style={styles.hudPillText}>{pause ? '▶' : '⏸'}</Text>
              </TouchableOpacity>
              {isHost ? (
                <TouchableOpacity
                  style={[styles.hudPill, !canSaveGame && styles.disabled]}
                  disabled={!canSaveGame || saveBusy}
                  onPress={onSave}
                >
                  <Text style={styles.hudPillText}>
                    {saveBusy ? t('board.saving') : (saveNotice || t('board.save'))}
                  </Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.hudPillHighlight} onPress={onToggleLayout}>
                <Text style={styles.hudPillHighlightText}>📱 {t('board.layout.portrait')}</Text>
              </TouchableOpacity>
              <FullscreenButton compact />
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
                  {t('board.attackerPointsLabel', { points: gs.capturedPoints?.[attackerTeam] ?? 0 })}
                </Text>
              </View>
            </View>
          </View>

          {errorText ? (
            <View style={styles.errorToast}>
              <Text style={styles.errorToastText}>{errorText}</Text>
            </View>
          ) : null}

          {/* North Seat + Tall Portrait-style Trump Card */}
          <View style={styles.northRow}>
            <View style={styles.northSpacer} />
            <View style={styles.northCenter}>
              {renderSeatPod(partnerSeat(mySeat || 1))}
            </View>
            <View style={styles.northRight}>
              <View style={styles.trumpCard}>
                <Text style={styles.trumpCardLabel}>{t('board.trump')}</Text>
                <View style={styles.trumpSuitLevelRow}>
                  <Text
                    style={[
                      styles.trumpSuitText,
                      { color: trumpIsRed ? '#DC2626' : '#0F172A' },
                    ]}
                  >
                    {gs.trumpSuit ? (SUIT_SYMBOL[gs.trumpSuit] || gs.trumpSuit) : '—'}
                  </Text>
                  <Text style={styles.trumpLevelText}>
                    {t('board.handLevel')} {gs.handLevel || '2'}
                  </Text>
                </View>
                <Text style={styles.trumpCardBy} numberOfLines={1}>
                  {gs.flippedBySeat
                    ? t('board.flippedBy', { name: playerName(gs.flippedBySeat) })
                    : (gs.trumpSuit ? t('board.trumpFromKitty') : '')}
                </Text>
                {gs.isKittyInvertedBanker ? (
                  <Text style={styles.trumpCardInverted}>{t('board.inverted')}</Text>
                ) : null}
              </View>
            </View>
          </View>

          {/* Middle Table Arena: West Seat | Center Drop Zones | East Seat */}
          <View style={styles.arenaRow}>
            <View style={styles.sideCol}>
              {renderSeatPod(nextSeat(partnerSeat(mySeat || 1)), 'vertical')}
            </View>

            <View style={styles.centerArena}>
              <View style={styles.centerWatermarkWrap} pointerEvents="none">
                <Text style={styles.watermarkTitle}>
                  四十分 • {t('game.hud.desk', { id: currentRoom?.id || '?' })}
                </Text>
                {activeTrickPoints > 0 ? (
                  <Text style={styles.watermarkPoints}>
                    {t('board.trickPoints', { points: activeTrickPoints })}
                  </Text>
                ) : null}
                {turnText ? <Text style={styles.watermarkTurn}>{turnText}</Text> : null}
              </View>

              {phaseOverlay ? (
                <View style={styles.overlayWrap}>{phaseOverlay}</View>
              ) : (
                <View style={styles.dropCross}>
                  <View style={styles.dropNorth}>{renderTrickDropZone('north')}</View>
                  <View style={styles.dropMiddleRow}>
                    <View style={styles.dropWest}>{renderTrickDropZone('west')}</View>
                    <View style={styles.dropEast}>{renderTrickDropZone('east')}</View>
                  </View>
                  <View style={styles.dropSouth}>{renderTrickDropZone('south')}</View>
                </View>
              )}
            </View>

            <View style={styles.sideCol}>
              {renderSeatPod(nextSeat(mySeat || 1), 'vertical')}
            </View>
          </View>

          {/* South Area: Floating Action + Wide Horizontal Card Fan + Bottom Status Bar */}
          <View style={styles.southArea}>
            {floatingAction ? (
              <View style={styles.floatingActionRow}>{floatingAction}</View>
            ) : null}

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.handScrollContent}
              style={styles.handScroll}
            >
              <View style={styles.handRow}>
                {myHand.map((card, idx) =>
                  renderCardFace(card, {
                    inHand: true,
                    selectable: !isMySeatPaused,
                    index: idx,
                  }),
                )}
              </View>
            </ScrollView>

            <View style={styles.bottomBar}>
              <View style={styles.bottomBarLeft}>
                {renderSeatPod(mySeat || 1)}
              </View>
              <View style={styles.bottomBarRight}>
                {canViewBuried ? (
                  <TouchableOpacity style={styles.bottomPill} onPress={onOpenBuried}>
                    <Text style={styles.bottomPillText}>
                      {t('board.kittyCount', { count: buriedCardsCount })}
                    </Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={styles.bottomPill} onPress={() => onOpenHistory('tricks')}>
                  <Text style={styles.bottomPillText}>{t('board.historyButton')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.bottomPill}
                  onPress={() => setIsSoundMuted?.((prev) => !prev)}
                >
                  <Text style={styles.bottomPillText}>{isSoundMuted ? '🔇' : '🔊'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

const createStyles = (compactHeight, width) => StyleSheet.create({
  root: {
    width: '100%',
    maxWidth: 1180,
    alignSelf: 'center',
  },
  rotateBanner: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: 6,
    alignItems: 'center',
  },
  rotateBannerText: {
    color: '#92400E',
    fontSize: 12,
    fontWeight: '700',
  },
  takeOverBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 6,
    gap: 8,
  },
  takeOverText: {
    color: '#92400E',
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  takeOverBtn: {
    backgroundColor: '#D97706',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  takeOverBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  woodRail: {
    backgroundColor: '#4A2E1B',
    borderRadius: 24,
    padding: compactHeight ? 6 : 10,
    borderWidth: 2,
    borderColor: '#6D462B',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
  },
  felt: {
    backgroundColor: '#14532D',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#227543',
    paddingHorizontal: compactHeight ? 8 : 12,
    paddingVertical: compactHeight ? 6 : 10,
    minHeight: compactHeight ? 330 : 520,
    justifyContent: 'space-between',
  },
  topHud: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: compactHeight ? 2 : 6,
  },
  hudGroupLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  hudGroupRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  hudPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  hudPillActive: {
    backgroundColor: '#B45309',
    borderColor: '#FBBF24',
  },
  hudPillText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
  },
  hudPillHighlight: {
    backgroundColor: '#0EA5E9',
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  hudPillHighlightText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  scoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 5,
  },
  scoreRed: {
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '800',
  },
  scoreBlue: {
    color: '#93C5FD',
    fontSize: 12,
    fontWeight: '800',
  },
  scoreDivider: {
    color: 'rgba(255,255,255,0.35)',
    fontSize: 11,
  },
  pointsBadge: {
    backgroundColor: 'rgba(250, 204, 21, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.5)',
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  pointsBadgeText: {
    color: '#FDE047',
    fontSize: 11,
    fontWeight: '800',
  },
  trumpCard: {
    width: compactHeight ? 82 : 92,
    minHeight: compactHeight ? 78 : 88,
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
    shadowOpacity: 0.22,
    shadowRadius: 4,
    elevation: 3,
  },
  trumpCardLabel: {
    fontSize: 9,
    fontWeight: '900',
    color: '#475569',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  trumpSuitLevelRow: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    gap: 0,
  },
  trumpSuitText: {
    fontSize: compactHeight ? 26 : 30,
    lineHeight: compactHeight ? 28 : 32,
    fontWeight: '900',
  },
  trumpLevelText: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: -1,
  },
  trumpCardBy: {
    fontSize: 8,
    fontWeight: '700',
    color: '#475569',
    textAlign: 'center',
    marginTop: 2,
    maxWidth: 80,
  },
  trumpCardInverted: {
    fontSize: 8,
    fontWeight: '800',
    color: '#B45309',
    marginTop: 1,
  },
  errorToast: {
    alignSelf: 'center',
    backgroundColor: '#991B1B',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 4,
  },
  errorToastText: {
    color: '#FEF2F2',
    fontSize: 11,
    fontWeight: '700',
  },
  northRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: compactHeight ? 2 : 4,
  },
  northSpacer: {
    flex: 1,
  },
  northCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  northRight: {
    flex: 1,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  arenaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flex: 1,
    minHeight: compactHeight ? 136 : 220,
    gap: 6,
  },
  sideCol: {
    width: width < 720 ? 96 : 126,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerArena: {
    flex: 1,
    minHeight: compactHeight ? 132 : 210,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(0, 0, 0, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    position: 'relative',
  },
  centerWatermarkWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  watermarkTitle: {
    color: 'rgba(255, 255, 255, 0.22)',
    fontSize: compactHeight ? 13 : 16,
    fontWeight: '900',
    letterSpacing: 1,
  },
  watermarkPoints: {
    color: 'rgba(253, 224, 71, 0.78)',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  watermarkTurn: {
    color: 'rgba(226, 232, 240, 0.88)',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
    textAlign: 'center',
  },
  dropCross: {
    width: '100%',
    height: '100%',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dropNorth: {
    minHeight: compactHeight ? 42 : 56,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dropMiddleRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  dropWest: {
    minHeight: compactHeight ? 42 : 56,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  dropEast: {
    minHeight: compactHeight ? 42 : 56,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  dropSouth: {
    minHeight: compactHeight ? 42 : 56,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dropSlotInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropCardsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  seatPod: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 6,
    maxWidth: 190,
  },
  seatPodSide: {
    width: '100%',
  },
  seatPodActive: {
    borderColor: '#FACC15',
    backgroundColor: 'rgba(30, 41, 59, 0.88)',
  },
  seatPodPaused: {
    opacity: 0.72,
    borderColor: '#F59E0B',
  },
  avatarDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRed: {
    backgroundColor: '#DC2626',
  },
  avatarBlue: {
    backgroundColor: '#2563EB',
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  seatMeta: {
    flex: 1,
    minWidth: 0,
  },
  seatNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  seatName: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '800',
    flexShrink: 1,
  },
  crownIcon: {
    fontSize: 11,
  },
  seatSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  teamTag: {
    fontSize: 10,
    fontWeight: '800',
  },
  teamTagRed: {
    color: '#FCA5A5',
  },
  teamTagBlue: {
    color: '#93C5FD',
  },
  cardCountPill: {
    color: '#CBD5E1',
    fontSize: 10,
    fontWeight: '700',
  },
  pausedBadge: {
    fontSize: 10,
  },
  southArea: {
    marginTop: compactHeight ? 2 : 6,
  },
  floatingActionRow: {
    alignItems: 'center',
    marginBottom: 4,
  },
  actionBtn: {
    backgroundColor: '#F59E0B',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderWidth: 1.5,
    borderColor: '#FEF08A',
  },
  actionBtnText: {
    color: '#111827',
    fontSize: 13,
    fontWeight: '900',
  },
  handScroll: {
    maxHeight: compactHeight ? 100 : 114,
  },
  handScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingTop: 22,
    paddingBottom: 4,
    paddingHorizontal: 8,
  },
  handRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  playingCard: {
    width: 44,
    height: 62,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: '#CBD5E1',
    padding: 3,
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 3,
  },
  trickCard: {
    width: compactHeight ? 38 : 44,
    height: compactHeight ? 54 : 62,
  },
  playingCardTrump: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  playingCardEligible: {
    borderColor: '#10B981',
    borderWidth: 2,
  },
  playingCardSelected: {
    borderColor: '#0284C7',
    borderWidth: 2.2,
    backgroundColor: '#E0F2FE',
  },
  cardJokerBig: {
    backgroundColor: '#FEF2F2',
    borderColor: '#EF4444',
  },
  cardJokerSmall: {
    backgroundColor: '#F8FAFC',
    borderColor: '#64748B',
  },
  cardCorner: {
    alignItems: 'flex-start',
  },
  cardCornerRank: {
    fontSize: 13,
    fontWeight: '900',
    color: '#0F172A',
    lineHeight: 14,
  },
  compactCornerRank: {
    fontSize: 12,
    lineHeight: 13,
  },
  cardCornerSuit: {
    fontSize: 11,
    lineHeight: 12,
    color: '#0F172A',
  },
  cardJokerCornerLabel: {
    fontSize: 8,
    fontWeight: '800',
    lineHeight: 10,
  },
  cardRedText: {
    color: '#DC2626',
  },
  cardJokerBigText: {
    color: '#B91C1C',
  },
  cardJokerSmallText: {
    color: '#334155',
  },
  cardCenterSymbol: {
    fontSize: 16,
    textAlign: 'center',
    color: '#0F172A',
  },
  compactCenterSymbol: {
    fontSize: 14,
  },
  cardCenterJoker: {
    fontSize: 15,
  },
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
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: 8,
  },
  bottomBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bottomBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bottomPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  bottomPillText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
  },
  overlayWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  centerOverlayCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.22)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    maxWidth: 360,
    gap: 5,
  },
  overlayTitle: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
  },
  overlaySub: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  overlayHighlight: {
    color: '#FDE047',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  overlayHint: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  countdownText: {
    color: '#FBBF24',
    fontSize: 16,
    fontWeight: '900',
  },
  overlayBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  readyBlock: {
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  readyPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  readyPill: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  primaryBtn: {
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  secondaryBtnText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
  },
  dangerBtn: {
    backgroundColor: '#DC2626',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  disabled: {
    opacity: 0.45,
  },
});
