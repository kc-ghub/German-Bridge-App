import React, { useEffect, useRef, useState } from 'react';
import {
  Modal, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View,
  Animated, Easing,
} from 'react-native';
import {
  PHASES,
  TRUMP,
  teamOfSeat,
  partnerSeat,
  nextSeat,
  sortHand,
  pointsOfCards,
  isJoker,
  effectiveSuit,
  isBomb,
  flipTrump,
  resolveNoFlip,
  beginBurying,
  buryKitty,
  callRevolution,
  answerRevolution,
  playCards,
  scoreHand,
  startNextHand,
  dealNextCard,
  revealNextKittyCard,
} from '../../core/engines/fortyScoresEngine.js';
import { soundManager } from '../../services/soundManager';
import { getPause, isSeatPaused } from '../../core/gamePause.js';
import LanguageSwitcher from '../../i18n/LanguageSwitcher';
import { useLanguage } from '../../i18n/LanguageContext';

const SUIT_SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
const clone = (value) => JSON.parse(JSON.stringify(value));

export default function FortyScoresBoard({
  currentRoom,
  userId,
  players: playersProp,
  loading,
  canSaveGame,
  isSoundMuted,
  setIsSoundMuted,
  onSaveGame,
  onCommit,
  onPauseGame,
  onResumeGame,
  onLeaveTable,
  onExit,
}) {
  const { t, language } = useLanguage();
  const { width } = useWindowDimensions();

  const [selected, setSelected] = useState([]);
  const [errorText, setErrorText] = useState('');
  const [saveNotice, setSaveNotice] = useState('');
  const [saveBusy, setSaveBusy] = useState(false);
  const [userActionBusy, setUserActionBusy] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showExit, setShowExit] = useState(false);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [showBuried, setShowBuried] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyTab, setHistoryTab] = useState('scoring');
  const [scoringRevealed, setScoringRevealed] = useState(true);
  const [flipPending, setFlipPending] = useState(false);
  const [dealNonce, setDealNonce] = useState(0);
  const [heldTrick, setHeldTrick] = useState(null);
  const [faultPreview, setFaultPreview] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [stallNow, setStallNow] = useState(Date.now());

  const gs = currentRoom?.game_state || {};
  const pause = getPause(gs);
  const phase = gs.phase;
  const players = (gs.players && gs.players.length ? gs.players : (playersProp || []));
  const myPlayer = players.find((p) => p.user_id === userId);
  const mySeat = myPlayer?.seat_number ?? null;
  const isMySeatPaused = mySeat != null && isSeatPaused(gs, mySeat);
  const myTeam = mySeat ? teamOfSeat(mySeat) : null;
  const bankerSeat = gs.bankerSeat ?? null;
  const bankerTeam = gs.bankerTeam ?? null;
  const attackerTeam = bankerTeam ? (bankerTeam === 'A' ? 'B' : 'A') : null;
  const isHost = currentRoom?.host_id === userId;
  const isBanker = mySeat != null && mySeat === bankerSeat;
  const isAttacker = mySeat != null && myTeam !== bankerTeam;

  // Fallback driver: if the host stalls mid-deal or at the flip deadline,
  // the lowest-seated player keeps the match moving (CAS prevents duplicates).
  const dealSeats = players.map((p) => p.seat_number).sort((a, b) => a - b);
  const canDriveDeal = isHost || (
    mySeat != null
    && mySeat === dealSeats[0]
    && (
      (phase === PHASES.DEALING && stallNow - (gs.lastDealAt || 0) > 2500)
      || (phase === PHASES.TRUMP_FLIP && gs.flipDeadlineAt
        && stallNow - gs.flipDeadlineAt > 3000)
    )
  );
  const canDriveKittyReveal = isHost || (
    mySeat != null && mySeat === dealSeats[0]
  );
  const myHand = sortHand(gs.hands?.[mySeat] || [], gs.trumpSuit, gs.handLevel);
  const played = gs.playedCards || [];
  const nextToAct = phase === PHASES.PLAYING
    ? (gs.activeSeat ?? (played.length === 0
      ? gs.trickLeaderSeat
      : nextSeat(played[played.length - 1].seat)))
    : null;

  const gsRef = useRef(gs);
  gsRef.current = gs;

  const dealInFlight = useRef(false);
  const userInFlight = useRef(false);
  const flipPendingRef = useRef(false);
  const pendingCommitRef = useRef(null);
  const prevPhaseRef = useRef(phase);
  const prevDealt = useRef(0);
  const prevTurn = useRef(null);
  const prevLastTrickKey = useRef(null);
  const faultTimer = useRef(null);
  const autoNoFlipRef = useRef(false);
  const kittyFlash = useRef(new Animated.Value(1)).current;
  const kittyFlashLoop = useRef(null);

  const playerName = (seat) => players.find((p) => p.seat_number === seat)?.nickname
    || t('app.seat', { seat });

  const isTrumpCard = (card) => Boolean(gs.trumpSuit)
    && mySeat != null
    && effectiveSuit(card, gs, mySeat) === TRUMP;

  const trumpCount = myHand.filter((card) => isTrumpCard(card)).length;
  const firstSideIndex = trumpCount < myHand.length ? trumpCount : -1;

  const handCardWidth = myHand.length > 15 ? 46 : 54;
  const compactHand = handCardWidth < 50;
  const handArea = Math.max(220, Math.min(width - 72, 448));
  const exposed = Math.max(
    12,
    Math.min(30, Math.floor((handArea - handCardWidth) / Math.max(1, myHand.length - 1))),
  );
  const overlap = myHand.length > 1 ? -(handCardWidth - exposed) : 0;

  const selectedCards = selected
    .map((id) => myHand.find((card) => card.id === id))
    .filter(Boolean);

  const requiredLevel = gs.isOpenBanker ? gs.teams?.[myTeam]?.level : gs.handLevel;
  const flipEligible = !gs.trumpSuit
    ? myHand.filter((card) => card.rank === requiredLevel)
    : [];
  const flipSelected = selected.length === 1 && flipEligible.some((c) => c.id === selected[0]);
  const eligibleIds = !gs.trumpSuit && (phase === PHASES.DEALING || phase === PHASES.TRUMP_FLIP)
    ? new Set(flipEligible.map((card) => card.id))
    : new Set();

  const pendingCaller = gs.revolution?.pendingCallerSeat ?? null;
  const canCallRevolution = phase === PHASES.REVOLUTION
    && isAttacker
    && !pendingCaller
    && !gs.revolution?.usedSeats?.includes(mySeat)
    && pointsOfCards(myHand) === 0;
  const iAmPartnerOfCaller = pendingCaller != null && mySeat === partnerSeat(pendingCaller);
  const isMyTurn = phase === PHASES.PLAYING && mySeat != null && mySeat === nextToAct && !isMySeatPaused;
  const scoreControllerSeat = gs.lastTrick?.winnerSeat ?? gs.trickLeaderSeat ?? null;
  const canScoreHand = scoreControllerSeat == null || Number(mySeat) === Number(scoreControllerSeat);
  const buriedCount = phase === PHASES.BURYING && isBanker ? selected.length : 0;
  const buriedCards = gs.buriedCards || [];
  const buriedCardsCount = buriedCards.length;
  const canViewBuried = (isBanker && (
    phase === PHASES.PLAYING
    || phase === PHASES.SCORING
    || phase === PHASES.HAND_COMPLETE
    || phase === PHASES.MATCH_OVER
  )) || (buriedCardsCount > 0 && (
    phase === PHASES.SCORING
    || phase === PHASES.HAND_COMPLETE
    || phase === PHASES.MATCH_OVER
  ));

  const flipSecondsLeft = pause?.flipRemainingMs != null
    ? Math.max(0, Math.ceil(pause.flipRemainingMs / 1000))
    : gs.flipDeadlineAt
      ? Math.max(0, Math.ceil((gs.flipDeadlineAt - now) / 1000))
      : null;

  const activeTrickPoints = heldTrick && played.length === 0
    ? (heldTrick.points || 0)
    : pointsOfCards(played.flatMap((play) => play.cards));

  let selectionInfo = { valid: false, label: '' };
  if (selectedCards.length > 0) {
    if (played.length === 0) {
      if (selectedCards.length === 1) {
        selectionInfo = { valid: true, label: t('board.selection.single') };
      } else if (selectedCards.length === 4 && isBomb(selectedCards, gs)) {
        selectionInfo = { valid: true, label: t('board.selection.bomb') };
      } else {
        const suit = effectiveSuit(selectedCards[0], gs, mySeat);
        const sameSuit = selectedCards.every((card) => effectiveSuit(card, gs, mySeat) === suit);
        if (sameSuit && suit !== TRUMP) {
          selectionInfo = {
            valid: true,
            label: t('board.selection.throw', { count: selectedCards.length }),
          };
        } else {
          selectionInfo = { valid: false, label: t('board.selection.invalid') };
        }
      }
    } else {
      const lead = played[0];
      const ledSuit = effectiveSuit(lead.cards[0], gs, lead.seat);
      const hasSuit = myHand.some((card) => effectiveSuit(card, gs, mySeat) === ledSuit);
      const pickedSuit = effectiveSuit(selectedCards[0], gs, mySeat);
      const countOk = selectedCards.length === lead.cards.length;
      const suitOk = lead.type !== 'SINGLE' || !hasSuit || pickedSuit === ledSuit;
      selectionInfo = countOk && suitOk
        ? { valid: true, label: t('board.selection.cards', { count: selectedCards.length }) }
        : { valid: false, label: t('board.selection.invalid') };
    }
  }

  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = phase;
    const inFlipWindow = (value) => value === PHASES.DEALING || value === PHASES.TRUMP_FLIP;
    // Keep the selected flip card while dealing hands off to the flip window.
    if (inFlipWindow(prev) && inFlipWindow(phase)) return;
    setSelected([]);
  }, [phase]);

  useEffect(() => {
    setSelected([]);
  }, [gs.handNumber]);

  useEffect(() => {
    if (phase === PHASES.PLAYING) setSelected([]);
  }, [gs.activeSeat, played.length, phase]);

  // Trump is locked in: drop the flip selection and its gold highlights.
  useEffect(() => {
    if (gs.trumpSuit) setSelected([]);
  }, [gs.trumpSuit]);

  // Dealing must not reset the player's chosen flip card while it is still held.
  useEffect(() => {
    if ((phase !== PHASES.DEALING && phase !== PHASES.TRUMP_FLIP) || gs.trumpSuit) return;
    const handIds = new Set((gs.hands?.[mySeat] || []).map((card) => card.id));
    setSelected((prev) => {
      const next = prev.filter((id) => handIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [gs.dealtCount, gs.hands, gs.trumpSuit, mySeat, phase]);

  useEffect(() => {
    if (!gs.trumpSuit) return;
    flipPendingRef.current = false;
    setFlipPending(false);
  }, [gs.trumpSuit]);

  useEffect(() => {
    if (!saveNotice) return undefined;
    const id = setTimeout(() => setSaveNotice(''), 2600);
    return () => clearTimeout(id);
  }, [saveNotice]);

  useEffect(() => {
    setNow(Date.now());
  }, [phase, gs.dealtCount]);

  // Drives the host-stall fallback clock while dealing / in the flip window.
  useEffect(() => {
    if (phase !== PHASES.DEALING && phase !== PHASES.TRUMP_FLIP) return undefined;
    const id = setInterval(() => setStallNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== PHASES.TRUMP_FLIP || !gs.flipDeadlineAt) return undefined;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [phase, gs.flipDeadlineAt]);

  useEffect(() => {
    if (phase !== PHASES.TRUMP_FLIP) autoNoFlipRef.current = false;
  }, [phase]);

  const commit = async (mutator, options = {}) => {
    const { background = false } = options;

    if (background) {
      // Background deal ticks yield to any in-flight user action.
      if (dealInFlight.current || userInFlight.current) return;
      dealInFlight.current = true;
    } else {
      // User actions never wait for a deal tick and are never dropped.
      if (userInFlight.current) {
        pendingCommitRef.current = mutator;
        return;
      }
      userInFlight.current = true;
      setUserActionBusy(true);
    }

    setErrorText('');
    const base = clone(gsRef.current);
    const next = clone(base);
    try {
      mutator(next);
    } catch (err) {
      soundManager.playInvalidPlayReject?.();
      setErrorText(String(err.message || err).replace(/^[A-Z_]+:\s*/, ''));
      if (background) {
        dealInFlight.current = false;
      } else {
        userInFlight.current = false;
        setUserActionBusy(false);
      }
      return;
    }

    const runWithTimeout = (promise) => {
      let timer;
      return Promise.race([
        promise,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(t('app.err.stateChanged'))), 10000);
        }),
      ]).finally(() => clearTimeout(timer));
    };

    try {
      const res = await runWithTimeout(onCommit(next, mutator, base.version));
      if (res && res.ok === false) {
        if (!background) setErrorText(t('app.err.stateChanged'));
        return;
      }
      if (!background) setSelected([]);

      const beforeHand = (base.hands?.[mySeat] || []).length;
      const afterHand = (next.hands?.[mySeat] || []).length;
      if (mySeat != null && afterHand < beforeHand) soundManager.playCardThrow?.();
    } catch (err) {
      if (!background) setErrorText(err.message);
    } finally {
      if (background) {
        dealInFlight.current = false;
      } else {
        userInFlight.current = false;
        setUserActionBusy(false);
        const pending = pendingCommitRef.current;
        pendingCommitRef.current = null;
        if (pending) commit(pending);
      }
    }
  };

  const handleFlipTrump = async () => {
    if (isMySeatPaused || flipPendingRef.current || gs.trumpSuit || !flipSelected) return;
    flipPendingRef.current = true;
    setFlipPending(true);
    try {
      await commit((s) => flipTrump(s, mySeat, selected[0]));
    } finally {
      flipPendingRef.current = false;
      setFlipPending(false);
    }
  };

  const toggleCard = (id) => {
    soundManager.playCardSelect?.();
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSave = async () => {
    if (saveBusy) return;
    setSaveBusy(true);
    const res = await onSaveGame();
    setSaveBusy(false);
    setSaveNotice(res?.ok ? t('board.saved') : (res?.error || t('game.saveNotice.failed')));
  };

  // Sounds
  useEffect(() => {
    if ((gs.dealtCount || 0) > prevDealt.current) soundManager.playDealTick?.();
    prevDealt.current = gs.dealtCount || 0;
  }, [gs.dealtCount]);

  useEffect(() => {
    const key = gs.lastTrick ? JSON.stringify(gs.lastTrick) : null;
    if (!key) {
      prevLastTrickKey.current = null;
      setHeldTrick(null);
      return undefined;
    }
    if (key !== prevLastTrickKey.current) {
      setHeldTrick(gs.lastTrick);
      setFaultPreview(null);
      soundManager.playTrickWin?.();
      const cardsPerPlay = gs.lastTrick?.plays?.[0]?.cards?.length || 1;
      const holdMs = Math.min(5000, 2000 + Math.max(0, cardsPerPlay - 1) * 750);
      const timer = setTimeout(() => setHeldTrick(null), holdMs);
      prevLastTrickKey.current = key;
      return () => clearTimeout(timer);
    }
    prevLastTrickKey.current = key;
    return undefined;
  }, [gs.lastTrick]);

  // Host/fallback-driven, deterministic kitty reveal.
  useEffect(() => {
    if (phase !== PHASES.KITTY_REVEAL || !canDriveKittyReveal || pause) return undefined;
    const total = gs.kittyReveal?.cards?.length || 0;
    const onDecidingCard = total > 0 && gs.kittyRevealIndex >= total - 1;
    const delay = onDecidingCard ? 2000 : 700;
    const timer = setTimeout(() => {
      commit((s) => revealNextKittyCard(s), { background: true });
    }, delay);
    return () => clearTimeout(timer);
  }, [phase, gs.kittyRevealIndex, gs.kittyReveal?.cards?.length, canDriveKittyReveal, pause]);

  // Flash the deciding kitty card during the 2-second hold.
  useEffect(() => {
    const total = gs.kittyReveal?.cards?.length || 0;
    const onDecidingCard = phase === PHASES.KITTY_REVEAL
      && total > 0
      && gs.kittyRevealIndex >= total - 1
      && !gs.kittyRevealDone;

    if (!onDecidingCard) {
      if (kittyFlashLoop.current) {
        kittyFlashLoop.current.stop();
        kittyFlashLoop.current = null;
      }
      kittyFlash.setValue(1);
      return undefined;
    }

    kittyFlash.setValue(1);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(kittyFlash, {
          toValue: 0.55,
          duration: 450,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(kittyFlash, {
          toValue: 1,
          duration: 450,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    kittyFlashLoop.current = loop;
    loop.start();

    return () => {
      loop.stop();
      kittyFlashLoop.current = null;
      kittyFlash.setValue(1);
    };
  }, [phase, gs.kittyRevealIndex, gs.kittyReveal?.cards?.length, gs.kittyRevealDone, kittyFlash]);

  // Keep the final trick on the felt briefly before the scoring controls appear.
  useEffect(() => {
    if (phase !== PHASES.SCORING || !gs.lastTrick) {
      setScoringRevealed(true);
      return undefined;
    }
    setScoringRevealed(false);
    const cardsPerPlay = gs.lastTrick.plays?.[0]?.cards?.length || 1;
    const holdMs = Math.max(2000, 2000 + Math.max(0, cardsPerPlay - 1) * 750);
    const timer = setTimeout(() => setScoringRevealed(true), holdMs);
    return () => clearTimeout(timer);
  }, [phase, gs.lastTrick]);

  useEffect(() => {
    if (played.length > 0) setHeldTrick(null);
  }, [played.length]);

  useEffect(() => {
    const fault = gs.lastFault;
    if (!fault || fault.id == null) return undefined;
    setFaultPreview(fault);
    soundManager.playInvalidPlayReject?.();
    if (faultTimer.current) clearTimeout(faultTimer.current);
    faultTimer.current = setTimeout(() => setFaultPreview(null), 3000);
    return () => {
      if (faultTimer.current) clearTimeout(faultTimer.current);
    };
  }, [gs.lastFault?.id]);

  useEffect(() => {
    if (phase === PHASES.PLAYING && nextToAct === mySeat && prevTurn.current !== mySeat) {
      soundManager.playYourTurn?.();
    }
    prevTurn.current = phase === PHASES.PLAYING ? nextToAct : null;
  }, [nextToAct, phase, mySeat]);

  useEffect(() => {
    if (phase === PHASES.SCORING) soundManager.playRoundComplete?.();
    if (phase === PHASES.MATCH_OVER) soundManager.playVictory?.();
  }, [phase]);

  // Host-paced dealing: one card every 400 ms, synced through rooms.game_state.
  useEffect(() => {
    if (!canDriveDeal || phase !== PHASES.DEALING) return undefined;
    if (userActionBusy || flipPending) return undefined;
    if ((gs.dealtCount || 0) >= 48) return undefined;
    const nextDealSeat = gs.dealQueue?.[gs.dealtCount]?.seat;
    if (nextDealSeat != null && isSeatPaused(gs, nextDealSeat)) return undefined;
    const timer = setTimeout(async () => {
      await commit((s) => dealNextCard(s), { background: true });
      setDealNonce((n) => n + 1);
    }, 400);
    return () => clearTimeout(timer);
  }, [canDriveDeal, phase, gs.dealtCount, dealNonce, userActionBusy, flipPending, gs.pause?.bySeat, gs.pause?.active]);

  // Host auto-resolves the flip window when the countdown expires.
  useEffect(() => {
    if (!canDriveDeal || phase !== PHASES.TRUMP_FLIP || !gs.flipDeadlineAt) return;
    if (pause) return;
    if (flipSecondsLeft > 0) return;
    if (autoNoFlipRef.current) return;
    autoNoFlipRef.current = true;
    commit((s) => resolveNoFlip(s));
  }, [canDriveDeal, phase, gs.flipDeadlineAt, flipSecondsLeft, pause]);

  const teamLabel = (seat) => t(teamOfSeat(seat) === 'A' ? 'board.teamA' : 'board.teamB');

  const historyCardLabel = (card) => {
    if (isJoker(card)) return card.rank === 'JOKER_BIG' ? '🃏★' : '🃏☆';
    return `${card.rank}${SUIT_SYMBOL[card.suit] || ''}`;
  };

  const renderCard = (card, options = {}) => {
    const {
      selectable = false, inHand = false, index = 0, fan = false, stacked = false,
    } = options;
    const isSelected = selected.includes(card.id);
    const joker = isJoker(card);
    const isBigJoker = card.rank === 'JOKER_BIG';
    const corner = joker ? (isBigJoker ? '★' : '☆') : card.rank;
    const suitSymbol = joker ? (isBigJoker ? '👑' : '🃏') : (SUIT_SYMBOL[card.suit] || '');
    const red = !joker && (card.suit === 'H' || card.suit === 'D');
    const trump = inHand && isTrumpCard(card);
    const eligible = eligibleIds.has(card.id);
    const gap = inHand && index === firstSideIndex && firstSideIndex > 0;
    const jokerCornerLabel = joker
      ? (language === 'zh-TW'
        ? (isBigJoker ? '大王' : '小王')
        : (isBigJoker ? 'BIG' : 'GREY'))
      : null;

    return (
      <TouchableOpacity
        key={card.id}
        onPress={() => selectable && toggleCard(card.id)}
        disabled={!selectable}
        activeOpacity={0.9}
        style={[
          styles.playingCard,
          trump && styles.playingCardTrump,
          eligible && styles.playingCardEligible,
          joker && (isBigJoker ? styles.cardJokerBig : styles.cardJokerSmall),
          isSelected && styles.playingCardSelected,
          !inHand && styles.trickCard,
          !inHand && fan && index > 0 && { marginLeft: -20, zIndex: index + 1 },
          !inHand && stacked && index > 0 && { marginTop: -34, zIndex: index + 1 },
          inHand && {
            width: handCardWidth,
            marginLeft: index === 0 ? 0 : (gap ? 8 : overlap),
            zIndex: isSelected ? 99 : index + 1,
          },
        ]}
      >
        <View style={[styles.cardCorner, compactHand && inHand && styles.compactCardCorner]}>
          <Text
            style={[
              styles.cardCornerRank,
              compactHand && inHand && styles.compactCornerRank,
              red && styles.cardRedText,
              joker && (isBigJoker ? styles.cardJokerBigText : styles.cardJokerSmallText),
            ]}
          >
            {corner}
          </Text>
          <Text
            style={[
              joker ? styles.cardJokerCornerLabel : styles.cardCornerSuit,
              compactHand && inHand && styles.compactCornerSuit,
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
            compactHand && inHand && styles.compactCenterSymbol,
            joker && styles.cardCenterJoker,
            red && styles.cardRedText,
          ]}
        >
          {suitSymbol}
        </Text>
        {joker ? (
          <Text style={[styles.jokerLabel, isBigJoker ? styles.jokerLabelBig : styles.jokerLabelSmall]}>
            JOKER
          </Text>
        ) : null}
        {trump && !joker ? <Text style={styles.trumpTag}>{t('board.trumpTag')}</Text> : null}
        {card.revealed ? <Text style={styles.revealedDot}>•</Text> : null}
      </TouchableOpacity>
    );
  };

  const trickSeatFor = (quadrant) => {
    const base = mySeat || 1;
    if (quadrant === 'south') return base;
    if (quadrant === 'north') return partnerSeat(base);
    if (quadrant === 'east') return nextSeat(base);
    return nextSeat(partnerSeat(base));
  };

  const trickPlayView = (quadrant, sourceOverride = null) => {
    const seat = trickSeatFor(quadrant);
    const source = sourceOverride
      || (heldTrick && played.length === 0 ? (heldTrick.plays || []) : played);
    const play = source.find((entry) => entry.seat === seat);
    if (!play) return null;
    const cards = faultPreview && faultPreview.seat === seat
      ? faultPreview.attemptedCards
      : play.cards;
    const isSouth = quadrant === 'south';
    return (
      <View
        style={styles.trickPlay}
        accessibilityLabel={`${playerName(seat)} played ${cards.map((c) => `${c.rank}${SUIT_SYMBOL[c.suit] || ''}`).join(', ')}`}
      >
        <View style={isSouth ? styles.trickPlayRow : styles.trickPlayColumn}>
          {cards.map((card, idx) => (isSouth
            ? renderCard(card, { fan: true, index: idx })
            : renderCard(card, { stacked: true, index: idx })))}
        </View>
      </View>
    );
  };

  const pod = (seat) => {
    if (seat == null) return <View style={styles.pod} />;
    const player = players.find((p) => p.seat_number === seat);
    const active = phase === PHASES.PLAYING && nextToAct === seat;
    const paused = isSeatPaused(gs, seat);
    return (
      <View style={[styles.pod, active && styles.podActive, paused && styles.podPaused]}>
        <Text style={styles.podName} numberOfLines={1}>{player?.nickname || t('app.player')}</Text>
        <Text
          style={styles.podLevel}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          {teamLabel(seat)} · {t('board.levelShort', { level: gs.teams?.[teamOfSeat(seat)]?.level || '—' })}
        </Text>
        {paused ? <Text style={styles.podPausedText}>⏸ {t('pause.short')}</Text> : null}
        {bankerSeat === seat ? <Text style={styles.crown}>👑 {t('board.banker')}</Text> : null}
      </View>
    );
  };

  const turnBanner = isMyTurn
    ? (played.length === 0 ? t('board.turn.yourLead') : t('board.turn.yourPlay'))
    : t('board.turn.waiting', { name: playerName(nextToAct) });

  const topTurnText = (() => {
    const baseText = (() => {
      if (phase === PHASES.PLAYING) return turnBanner;
      if (phase === PHASES.DEALING) {
        return `${t('board.phase.dealing')}\n${t('board.dealing.progress', { dealt: gs.dealtCount || 0 })}`;
      }
      if (phase === PHASES.TRUMP_FLIP) {
        return `${t('board.phase.flip')}${flipSecondsLeft != null
          ? `\n${t('board.flipCountdown', { seconds: flipSecondsLeft })}`
          : ''}`;
      }
      if (phase === PHASES.BURYING) return `${t('board.phase.burying')}\n${buriedCount}/6`;
      if (phase === PHASES.KITTY_REVEAL) return t('board.phase.kittyReveal');
      if (phase === PHASES.REVOLUTION) return t('board.phase.revolution');
      if (phase === PHASES.SCORING) return t('board.phase.scoring');
      if (phase === PHASES.HAND_COMPLETE) return t('board.phase.complete');
      if (phase === PHASES.MATCH_OVER) return t('board.phase.over');
      return t('board.phase.dealing');
    })();
    return pause ? `${t('pause.notice', { name: pause.byName })}\n${baseText}` : baseText;
  })();

  const renderCenter = () => {
    if (mySeat == null) {
      return <Text style={styles.centerTitle}>{t('board.notSeated')}</Text>;
    }

    if (phase === PHASES.DEALING) {
      const dealt = gs.dealtCount || 0;
      return (
        <View>
          <Text style={styles.centerTitle}>{t('board.phase.dealing')}</Text>
          <Text style={styles.dealProgress}>{t('board.dealing.progress', { dealt })}</Text>
          {gs.trumpSuit ? (
            <Text style={styles.trumpDeclared}>
              {t('board.trumpDeclared', {
                name: playerName(gs.flippedBySeat),
                suit: SUIT_SYMBOL[gs.trumpSuit] || gs.trumpSuit,
                level: gs.handLevel || '—',
              })}
            </Text>
          ) : (
            <Text style={styles.centerHint}>{t('board.flipHint', { rank: requiredLevel || '—' })}</Text>
          )}
        </View>
      );
    }

    if (phase === PHASES.TRUMP_FLIP && gs.trumpSuit) {
      return (
        <View>
          <Text style={styles.centerTitle}>{t('board.phase.flip')}</Text>
          <Text style={styles.trumpDeclared}>
            {t('board.trumpDeclared', {
              name: playerName(gs.flippedBySeat),
              suit: SUIT_SYMBOL[gs.trumpSuit] || gs.trumpSuit,
              level: gs.handLevel || '—',
            })}
          </Text>
        </View>
      );
    }

    if (phase === PHASES.TRUMP_FLIP) {
      return (
        <View>
          <Text style={styles.centerTitle}>{t('board.phase.flip')}</Text>
          {flipSecondsLeft != null ? (
            <Text style={styles.countdown}>
              {t('board.flipCountdown', { seconds: flipSecondsLeft })}
            </Text>
          ) : null}
          <Text style={styles.centerHint}>{t('board.flipHint', { rank: requiredLevel || '—' })}</Text>
          <View style={styles.row}>
            <TouchableOpacity
              style={[styles.secondary, isMySeatPaused && styles.disabled]}
              disabled={isMySeatPaused}
              onPress={() => commit((s) => resolveNoFlip(s))}
            >
              <Text style={styles.secondaryText}>{t('board.noFlip')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (phase === PHASES.KITTY_REVEAL) {
      return (
        <View>
          <Text style={styles.centerTitle}>{t('board.phase.kittyReveal')}</Text>
          <Text style={styles.centerHint}>{t('board.kittyRevealHint')}</Text>
        </View>
      );
    }

    if (phase === PHASES.REVOLUTION) {
      const revealedSuit = gs.kittyReveal?.suit;
      return (
        <View>
          <Text style={styles.centerTitle}>{t('board.phase.revolution')}</Text>
          {gs.isKittyInvertedBanker && revealedSuit ? (
            <Text style={styles.centerHint}>{t('board.kittyRevealed', { suit: revealedSuit })}</Text>
          ) : null}
          {pendingCaller != null ? (
            <Text style={styles.centerHint}>{t('board.revolutionPending', { seat: pendingCaller })}</Text>
          ) : null}
          {iAmPartnerOfCaller ? (
            <View style={styles.row}>
              <TouchableOpacity style={[styles.primary, isMySeatPaused && styles.disabled]} disabled={isMySeatPaused} onPress={() => commit((s) => answerRevolution(s, mySeat, true))}>
                <Text style={styles.primaryText}>{t('board.approve')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.secondary, isMySeatPaused && styles.disabled]} disabled={isMySeatPaused} onPress={() => commit((s) => answerRevolution(s, mySeat, false))}>
                <Text style={styles.secondaryText}>{t('board.decline')}</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          {canCallRevolution ? (
            <TouchableOpacity style={[styles.danger, isMySeatPaused && styles.disabled]} disabled={isMySeatPaused} onPress={() => commit((s) => callRevolution(s, mySeat))}>
              <Text style={styles.dangerText}>{t('board.revolutionCall')}</Text>
            </TouchableOpacity>
          ) : null}
          {isHost ? (
            <TouchableOpacity style={styles.secondary} onPress={() => commit((s) => beginBurying(s))}>
              <Text style={styles.secondaryText}>{t('board.continue')}</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.centerHint}>{t('board.waiting', { name: t('board.banker') })}</Text>
          )}
        </View>
      );
    }

    if (phase === PHASES.BURYING) {
      return (
        <View>
          <Text style={styles.centerTitle}>{t('board.phase.burying')}</Text>
          {isBanker ? (
            <Text style={styles.centerHint}>{t('board.buryHint', { count: buriedCount })}</Text>
          ) : (
            <Text style={styles.centerHint}>{t('board.waiting', { name: t('board.banker') })}</Text>
          )}
        </View>
      );
    }

    if (phase === PHASES.PLAYING) {
      return (
        <View>
          <View style={styles.trickStage}>
            <View style={[styles.trickAnchor, styles.anchorNorth]}>
              {trickPlayView('north')}
            </View>
            <View style={[styles.trickAnchor, styles.anchorWest]}>
              {trickPlayView('west')}
            </View>
            <View style={[styles.trickAnchor, styles.anchorEast]}>
              {trickPlayView('east')}
            </View>
            <View style={[styles.trickAnchor, styles.anchorSouth]}>
              {trickPlayView('south')}
            </View>

            <View style={styles.tableNoticeSlot} pointerEvents="none">
              {pause ? (
                <Text style={styles.tableNoticePause}>
                  {isSeatPaused(gs, nextToAct)
                    ? t('pause.waiting', { name: pause.byName })
                    : t('pause.notice', { name: pause.byName })}
                </Text>
              ) : faultPreview ? (
                <Text style={styles.faultBanner}>
                  {t('board.fault', {
                    seat: faultPreview.seat,
                    card: faultPreview.playedCardId,
                    team: teamOfSeat(faultPreview.seat),
                    level: faultPreview.teamLevelAfter,
                  })}
                </Text>
              ) : heldTrick && played.length === 0 ? (
                <Text style={styles.trickWonBanner}>
                  {t('board.trickWon', { name: playerName(heldTrick.winnerSeat) })}
                </Text>
              ) : activeTrickPoints > 0 ? (
                <Text style={styles.trickPointsPill}>
                  {t('board.trickPoints', { points: activeTrickPoints })}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.selectionSlot}>
            {selectedCards.length > 0 ? (
              <Text style={[styles.selectionPill, !selectionInfo.valid && styles.selectionInvalid]}>
                {selectionInfo.label}
              </Text>
            ) : null}
          </View>
        </View>
      );
    }

    if (phase === PHASES.SCORING) {
      if (!scoringRevealed && gs.lastTrick) {
        return (
          <View>
            <Text style={styles.centerTitle}>{t('board.phase.complete')}</Text>
            <View style={styles.trickStage}>
              <View style={[styles.trickAnchor, styles.anchorNorth]}>
                {trickPlayView('north', gs.lastTrick.plays)}
              </View>
              <View style={[styles.trickAnchor, styles.anchorWest]}>
                {trickPlayView('west', gs.lastTrick.plays)}
              </View>
              <View style={[styles.trickAnchor, styles.anchorEast]}>
                {trickPlayView('east', gs.lastTrick.plays)}
              </View>
              <View style={[styles.trickAnchor, styles.anchorSouth]}>
                {trickPlayView('south', gs.lastTrick.plays)}
              </View>
              <View style={styles.tableNoticeSlot} pointerEvents="none">
                <Text style={styles.trickWonBanner}>
                  {t('board.trickWon', { name: playerName(gs.lastTrick.winnerSeat) })}
                </Text>
              </View>
            </View>
          </View>
        );
      }
      return (
        <View>
          <Text style={styles.centerTitle}>{t('board.phase.scoring')}</Text>
          <Text style={styles.centerHint}>
            {t('board.captured')}: {gs.capturedPoints?.[attackerTeam] ?? 0}
          </Text>
          {canScoreHand ? (
            <TouchableOpacity style={[styles.primary, isMySeatPaused && styles.disabled]} disabled={isMySeatPaused} onPress={() => commit((s) => scoreHand(s, mySeat))}>
              <Text style={styles.primaryText}>{t('board.scoreHand')}</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.centerHint}>
              {t('board.waitingScore', { name: playerName(scoreControllerSeat) })}
            </Text>
          )}
        </View>
      );
    }

    if (phase === PHASES.HAND_COMPLETE) {
      const result = gs.scoreResult;
      const stayed = Boolean(result) && result.newBankerSeat === gs.bankerSeat;
      return (
        <View>
          <Text style={styles.centerTitle}>{t('board.phase.complete')}</Text>
          {result ? (
            <>
              <Text style={styles.centerHint}>{t('board.captured')}: {result.capturedPoints}</Text>
              <Text style={styles.centerHint}>{t('board.bonus')}: {result.buriedBonus}</Text>
              <Text style={styles.centerHint}>
                {t('board.delta')}: {result.delta >= 0 ? `+${result.delta}` : result.delta}
              </Text>
              <Text style={styles.centerHint}>
                {t(
                  stayed
                    ? 'board.nextBankerStay'
                    : 'board.nextBankerPass',
                  {
                    name: playerName(result.newBankerSeat),
                  },
                )}
              </Text>
            </>
          ) : null}
          {(isHost || isBanker) ? (
            <TouchableOpacity style={[styles.primary, isMySeatPaused && styles.disabled]} disabled={isMySeatPaused} onPress={() => commit((s) => startNextHand(s))}>
              <Text style={styles.primaryText}>{t('board.nextHand')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      );
    }

    if (phase === PHASES.MATCH_OVER) {
      const winner = gs.matchWinner;
      return (
        <View>
          <Text style={styles.centerTitle}>{t('board.phase.over')}</Text>
          <Text style={styles.winnerText}>
            {t('board.matchWinner', {
              team: winner ? t(winner === 'A' ? 'board.teamA' : 'board.teamB') : '—',
            })}
          </Text>
          <Text style={styles.centerHint}>
            {t('board.teamA')} {gs.teams?.A?.level || '—'} • {t('board.teamB')} {gs.teams?.B?.level || '—'}
          </Text>
          {isHost ? (
            <TouchableOpacity style={styles.secondary} onPress={onLeaveTable}>
              <Text style={styles.secondaryText}>{t('board.backToLobby')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      );
    }

    return <Text style={styles.centerHint}>{t('board.waiting', { name: '…' })}</Text>;
  };

  const renderFloatingAction = () => {
    if (mySeat == null) return null;

    if ((phase === PHASES.DEALING || phase === PHASES.TRUMP_FLIP)
      && !gs.trumpSuit
      && flipEligible.length > 0) {
      return (
        <TouchableOpacity
          style={[styles.floatingAction, (!flipSelected || flipPending || isMySeatPaused) && styles.disabled]}
          disabled={!flipSelected || flipPending || isMySeatPaused}
          onPress={handleFlipTrump}
          hitSlop={{ top: 10, bottom: 10, left: 14, right: 14 }}
        >
          <Text style={styles.primaryText}>{t('board.flipTrump')}</Text>
        </TouchableOpacity>
      );
    }

    if (phase === PHASES.BURYING && isBanker) {
      return (
        <TouchableOpacity
          style={[styles.floatingAction, (selected.length !== 6 || isMySeatPaused) && styles.disabled]}
          disabled={selected.length !== 6 || isMySeatPaused}
          onPress={() => commit((s) => buryKitty(s, mySeat, selected))}
        >
          <Text style={styles.primaryText}>
            {t('board.buryCount', { count: selected.length })}
          </Text>
        </TouchableOpacity>
      );
    }

    if (phase === PHASES.PLAYING && isMyTurn) {
      return (
        <TouchableOpacity
          style={[
            styles.floatingAction,
            (selected.length === 0 || !selectionInfo.valid || loading) && styles.disabled,
          ]}
          disabled={selected.length === 0 || !selectionInfo.valid || loading}
          onPress={() => commit((s) => playCards(s, mySeat, selected))}
        >
          <Text style={styles.primaryText}>{t('board.playSelected')}</Text>
        </TouchableOpacity>
      );
    }

    return null;
  };

  const floatingAction = renderFloatingAction();

  const trumpIsRed = gs.trumpSuit === 'H' || gs.trumpSuit === 'D';
  const lastTrick = gs.lastTrick;

  return (
    <View style={styles.board}>
      <View style={styles.hud}>
        <View style={styles.hudRow}>
          <View style={styles.hudInfo}>
            <Text style={styles.hudTitle}>{t('game.hud.desk', { id: currentRoom?.id || '?' })}</Text>
            <Text style={styles.hudAttackerPoints}>
              {t('board.attackerPointsLabel', { points: gs.capturedPoints?.[attackerTeam] ?? 0 })}
            </Text>
          </View>
          <View style={styles.hudRowActions}>
            <LanguageSwitcher compact />
            <TouchableOpacity
              style={styles.hudButton}
              onPress={() => setIsSoundMuted?.((prev) => !prev)}
            >
              <Text style={styles.hudButtonText}>{isSoundMuted ? '🔇' : '🔊'}</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.hudRow2}>
          <TouchableOpacity style={styles.hudButton} onPress={() => setShowHistory(true)}>
            <Text style={styles.hudButtonText}>{t('board.historyButton')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.hudButton, pause && styles.pauseButtonActive]}
            onPress={pause ? onResumeGame : onPauseGame}
          >
            <Text style={styles.hudButtonText}>
              {pause ? t('pause.resume') : t('pause.button')}
            </Text>
          </TouchableOpacity>
          {canViewBuried ? (
            <TouchableOpacity style={styles.hudButton} onPress={() => setShowBuried(true)}>
              <Text style={styles.hudButtonText}>
                {t('board.buriedButton')}
              </Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.hudButton} onPress={() => setShowLastTrick(true)}>
            <Text style={styles.hudButtonText}>{t('board.lastTrickButton')}</Text>
          </TouchableOpacity>
          {isHost ? (
            <TouchableOpacity
              style={[styles.hudButton, !canSaveGame && styles.disabled]}
              disabled={!canSaveGame || saveBusy}
              onPress={handleSave}
            >
              <Text style={styles.hudButtonText}>{saveBusy ? t('board.saving') : t('board.save')}</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.hudButton} onPress={() => setShowRules(true)}>
            <Text style={styles.hudButtonText}>{t('board.rules')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {saveNotice ? <Text style={styles.notice}>{saveNotice}</Text> : null}
      {errorText ? <Text style={styles.error}>{errorText}</Text> : null}

      <View style={styles.table}>
        <View style={styles.topRow}>
          <View style={styles.turnCard}>
            <Text style={styles.turnCardText} numberOfLines={4}>{topTurnText}</Text>
          </View>
          <View style={styles.northSlot}>
            {pod(partnerSeat(mySeat || 1))}
          </View>
          <View style={styles.trumpCard}>
            <Text style={styles.trumpCardLabel}>{t('board.trump')}</Text>
            <Text style={[styles.trumpCardSuit, trumpIsRed && styles.cardRedText]}>
              {gs.trumpSuit ? (SUIT_SYMBOL[gs.trumpSuit] || gs.trumpSuit) : '—'}
            </Text>
            <Text style={styles.trumpCardLevel}>
              {t('board.handLevel')} {gs.handLevel || '—'}
            </Text>
            <Text style={styles.trumpCardBy}>
              {gs.flippedBySeat
                ? t('board.flippedBy', { name: playerName(gs.flippedBySeat) })
                : (gs.trumpSuit ? t('board.trumpFromKitty') : '')}
            </Text>
            {gs.isKittyInvertedBanker ? (
              <Text style={styles.trumpCardInverted}>{t('board.inverted')}</Text>
            ) : null}
          </View>
        </View>

        <View style={styles.middleRow}>
          <View style={styles.sidePod}>{pod(nextSeat(partnerSeat(mySeat || 1)))}</View>
          <View style={styles.center}>{renderCenter()}</View>
          <View style={styles.sidePod}>{pod(nextSeat(mySeat || 1))}</View>
        </View>
        <View style={styles.southRow}>{pod(mySeat || 1)}</View>
        {floatingAction ? (
          <View style={styles.floatingActionSlot}>{floatingAction}</View>
        ) : null}
      </View>

      <View style={styles.handSection}>
        <Text style={styles.handTitle}>
          {t('game.hand.title')} ({myHand.length})
          {gs.dealtCount != null && gs.dealtCount < 48 ? ` • ${gs.dealtCount}/48` : ''}
        </Text>
        <View style={styles.handRow}>
          {myHand.map((card, idx) => renderCard(card, { selectable: !isMySeatPaused, inHand: true, index: idx }))}
        </View>
      </View>

      <View style={styles.exitRow}>
        <TouchableOpacity style={styles.exitPill} onPress={() => setShowExit(true)}>
          <Text style={styles.exitPillText}>✕ {t('board.exit')}</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={showRules} transparent animationType="fade" onRequestClose={() => setShowRules(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('board.rules')}</Text>
            <ScrollView style={styles.rulesScroll}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <Text key={n} style={styles.ruleLine}>• {t(`board.rules.l${n}`)}</Text>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.secondary} onPress={() => setShowRules(false)}>
              <Text style={styles.secondaryText}>{t('app.cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showLastTrick} transparent animationType="fade" onRequestClose={() => setShowLastTrick(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('board.lastTrickTitle')}</Text>
            {lastTrick ? (
              <ScrollView style={styles.rulesScroll}>
                <Text style={styles.lastTrickWinner}>
                  {t('board.trickWon', { name: playerName(lastTrick.winnerSeat) })}
                </Text>
                <Text style={styles.trickPointsPill}>
                  {t('board.trickPoints', { points: lastTrick.points })}
                </Text>
                <View style={styles.lastTrickList}>
                  {(lastTrick.plays || []).map((play, index) => (
                    <View key={`last-${play.seat}-${index}`} style={styles.lastTrickRow}>
                      <Text style={styles.lastTrickSeat}>{playerName(play.seat)}</Text>
                      <View style={styles.trickCards}>
                        {play.cards.map((card) => renderCard(card))}
                      </View>
                    </View>
                  ))}
                </View>
              </ScrollView>
            ) : (
              <Text style={styles.centerHint}>{t('board.noLastTrick')}</Text>
            )}
            <TouchableOpacity style={styles.secondary} onPress={() => setShowLastTrick(false)}>
              <Text style={styles.secondaryText}>{t('board.close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showBuried} transparent animationType="fade" onRequestClose={() => setShowBuried(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('board.buriedReveal')}</Text>
            {buriedCards.length > 0 ? (
              <>
                <View style={styles.trickCards}>
                  {buriedCards.map((card, idx) => renderCard(card, { fan: true, index: idx }))}
                </View>
                <Text style={styles.buriedTotal}>
                  {t('board.buriedPointsTotal', { points: pointsOfCards(buriedCards) })}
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
            <TouchableOpacity style={styles.secondary} onPress={() => setShowBuried(false)}>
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
              {(gs.kittyReveal?.cards || []).slice(0, (gs.kittyRevealIndex || 0) + 1).map((card, idx) => {
                const isDeciding = card.id === gs.kittyReveal?.decidingCardId;
                return (
                  <Animated.View
                    key={card.id}
                    style={[
                      styles.kittyRevealCard,
                      isDeciding && styles.kittyRevealDeciding,
                      isDeciding && !gs.kittyRevealDone && {
                        opacity: kittyFlash,
                        transform: [{
                          scale: kittyFlash.interpolate({
                            inputRange: [0.5, 1],
                            outputRange: [1.08, 1],
                          }),
                        }],
                      },
                    ]}
                  >
                    {renderCard(card, { fan: true, index: idx })}
                  </Animated.View>
                );
              })}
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

      <Modal visible={showHistory} transparent animationType="fade" onRequestClose={() => setShowHistory(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('board.historyTitle')}</Text>

            <View style={styles.historyTabs}>
              <TouchableOpacity
                style={[styles.historyTab, historyTab === 'scoring' && styles.historyTabActive]}
                onPress={() => setHistoryTab('scoring')}
              >
                <Text style={[styles.historyTabText, historyTab === 'scoring' && styles.historyTabTextActive]}>
                  {t('board.historyScoringTab')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.historyTab, historyTab === 'tricks' && styles.historyTabActive]}
                onPress={() => setHistoryTab('tricks')}
              >
                <Text style={[styles.historyTabText, historyTab === 'tricks' && styles.historyTabTextActive]}>
                  {t('board.historyTricksTab')}
                </Text>
              </TouchableOpacity>
            </View>

            {historyTab === 'scoring' ? (
              (gs.handResults || []).length > 0 ? (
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
              )
            ) : (gs.trickHistory || []).length > 0 ? (
              <ScrollView style={styles.historyScroll}>
                {gs.trickHistory.map((trick) => (
                  <View key={trick.trickNumber} style={styles.historyRow}>
                    <View style={styles.historyHeader}>
                      <Text style={styles.historyTrick}>
                        {t('board.historyTrickRow', { trick: trick.trickNumber })}
                      </Text>
                      <Text style={styles.historyPoints}>
                        {t('board.pts', { points: trick.points })}
                      </Text>
                    </View>
                    <Text style={styles.historyWinner}>
                      {playerName(trick.winnerSeat)} · {t(trick.winnerTeam === 'A' ? 'board.teamA' : 'board.teamB')}
                    </Text>
                    <Text style={styles.historyRunning}>
                      {t('board.historyRunning', { points: trick.attackerTotalAfter })}
                    </Text>
                    {(trick.plays || []).map((play, idx) => (
                      <Text
                        key={`${trick.trickNumber}-${play.seat}-${idx}`}
                        style={styles.historyPlay}
                      >
                        {playerName(play.seat)}: {play.cards.map(historyCardLabel).join(', ')}
                      </Text>
                    ))}
                  </View>
                ))}
              </ScrollView>
            ) : (
              <Text style={styles.centerHint}>{t('board.historyEmpty')}</Text>
            )}

            <TouchableOpacity style={styles.secondary} onPress={() => setShowHistory(false)}>
              <Text style={styles.secondaryText}>{t('board.close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showExit} transparent animationType="fade" onRequestClose={() => setShowExit(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {isHost ? t('game.exit.titleHost') : t('game.exit.titleGuest')}
            </Text>
            <Text style={styles.modalBody}>
              {isHost ? t('game.exit.bodyHost') : t('game.exit.bodyGuest')}
            </Text>
            <View style={styles.row}>
              <TouchableOpacity style={styles.secondary} onPress={() => setShowExit(false)}>
                <Text style={styles.secondaryText}>{t('game.exit.stay')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.danger}
                onPress={() => { setShowExit(false); (onLeaveTable || onExit)?.(); }}
              >
                <Text style={styles.dangerText}>
                  {isHost ? t('game.exit.confirmHost') : t('game.exit.confirmGuest')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  board: {
    backgroundColor: '#ffffff', borderRadius: 22, padding: 12, width: '100%',
    maxWidth: 480, alignSelf: 'center', borderWidth: 2, borderColor: '#38bdf8',
  },
  hud: {
    flexDirection: 'column', backgroundColor: '#f0f9ff',
    borderRadius: 12, borderWidth: 1.5, borderColor: '#bae6fd',
    padding: 10, marginBottom: 8, gap: 6,
  },
  hudInfo: { flex: 1 },
  hudTitle: { color: '#0f172a', fontSize: 14, fontWeight: '800' },
  hudAttackerPoints: { color: '#c2410c', fontSize: 16, fontWeight: '900', marginTop: 4 },
  hudRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', gap: 6,
  },
  hudRowActions: {
    flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1,
  },
  hudRow2: {
    flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end',
  },
  hudButton: {
    backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#7dd3fc',
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5,
  },
  hudButtonText: { color: '#0369a1', fontSize: 11, fontWeight: '700' },
  notice: { color: '#15803d', fontSize: 12, fontWeight: '700', textAlign: 'center', marginBottom: 6 },
  error: { color: '#dc2626', fontSize: 12, fontWeight: '700', textAlign: 'center', marginBottom: 6 },
  table: {
    position: 'relative', overflow: 'hidden', backgroundColor: '#dcfce7', borderRadius: 18,
    borderWidth: 2, borderColor: '#22c55e', padding: 8,
  },
  topRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'stretch', gap: 6, marginBottom: 6,
  },
  turnCard: {
    width: 88, minHeight: 82, backgroundColor: '#fff7ed',
    borderWidth: 1.5, borderColor: '#fb923c', borderRadius: 10, padding: 6,
    justifyContent: 'center', alignItems: 'center',
  },
  turnCardText: {
    color: '#9a3412', fontSize: 11, fontWeight: '800',
    lineHeight: 15, textAlign: 'center',
  },
  northSlot: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  trumpCard: {
    width: 88, minHeight: 82, backgroundColor: '#ffffff',
    borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 6,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18, shadowRadius: 4, elevation: 3,
  },
  trumpCardLabel: { color: '#475569', fontSize: 8, fontWeight: '900', letterSpacing: 0.5 },
  trumpCardSuit: { color: '#0f172a', fontSize: 24, lineHeight: 26 },
  trumpCardLevel: { color: '#0f172a', fontSize: 9, fontWeight: '800' },
  trumpCardBy: {
    color: '#475569', fontSize: 7, fontWeight: '700',
    textAlign: 'center', marginTop: 1,
  },
  trumpCardInverted: { color: '#b45309', fontSize: 7, fontWeight: '800', marginTop: 1 },
  southRow: { alignItems: 'center', marginTop: 6 },
  floatingActionSlot: {
    position: 'absolute',
    bottom: 8,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 40,
    elevation: 10,
  },
  floatingAction: {
    backgroundColor: '#f97316',
    borderWidth: 1.5,
    borderColor: '#c2410c',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 22,
    minHeight: 44,
    minWidth: 180,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 8,
  },
  middleRow: { flexDirection: 'row', alignItems: 'stretch', gap: 6 },
  sidePod: { justifyContent: 'center' },
  center: {
    flex: 1, backgroundColor: 'rgba(255,255,255,0.88)', borderRadius: 12,
    borderWidth: 1, borderColor: '#bae6fd',
    padding: 8, justifyContent: 'center', height: 250, minHeight: 250,
  },
  pod: {
    width: 76, minHeight: 58, backgroundColor: '#ffffff', borderRadius: 10, borderWidth: 1.5,
    borderColor: '#bae6fd', padding: 5, alignItems: 'center',
  },
  podActive: { borderColor: '#f97316', backgroundColor: '#fff7ed' },
  podTeam: { color: '#0284c7', fontSize: 9, fontWeight: '800' },
  podName: { color: '#0f172a', fontSize: 11, fontWeight: '700', marginTop: 2 },
  podLevel: { color: '#475569', fontSize: 8.5, fontWeight: '700', marginTop: 1 },
  crown: { color: '#d97706', fontSize: 10, fontWeight: '800', marginTop: 2 },
  centerTitle: { color: '#0f172a', fontSize: 14, fontWeight: '800', textAlign: 'center', marginBottom: 4 },
  centerHint: { color: '#334155', fontSize: 11, textAlign: 'center', marginTop: 3 },
  dealProgress: { color: '#c2410c', fontSize: 18, fontWeight: '900', textAlign: 'center' },
  countdown: { color: '#c2410c', fontSize: 12, fontWeight: '800', textAlign: 'center', marginTop: 2 },
  trumpDeclared: {
    color: '#92400e', backgroundColor: '#fef3c7',
    borderWidth: 1, borderColor: '#f59e0b', borderRadius: 8,
    paddingVertical: 6, paddingHorizontal: 8, fontSize: 11,
    fontWeight: '800', textAlign: 'center', marginTop: 6,
  },
  row: { flexDirection: 'row', gap: 8, justifyContent: 'center', marginTop: 8, flexWrap: 'wrap' },
  primary: { backgroundColor: '#22c55e', borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14, alignItems: 'center' },
  primaryText: { color: '#ffffff', fontSize: 12, fontWeight: '800' },
  secondary: {
    backgroundColor: '#f0f9ff', borderWidth: 1.5, borderColor: '#0284c7', borderRadius: 10,
    paddingVertical: 9, paddingHorizontal: 12, alignItems: 'center', marginTop: 6,
  },
  secondaryText: { color: '#0369a1', fontSize: 12, fontWeight: '800' },
  danger: {
    backgroundColor: '#fef2f2', borderWidth: 1.5, borderColor: '#fca5a5', borderRadius: 10,
    paddingVertical: 9, paddingHorizontal: 12, alignItems: 'center', marginTop: 6,
  },
  dangerText: { color: '#dc2626', fontSize: 12, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  faultBanner: {
    backgroundColor: '#fef2f2', color: '#b91c1c', borderWidth: 1, borderColor: '#fca5a5', fontSize: 11, fontWeight: '700',
    padding: 6, borderRadius: 6, marginTop: 4, textAlign: 'center',
  },
  trickWonBanner: {
    color: '#15803d', fontSize: 12, fontWeight: '800', textAlign: 'center', marginBottom: 4,
  },
  trickPointsPill: {
    alignSelf: 'center', marginTop: 4, backgroundColor: '#fef3c7',
    borderWidth: 1, borderColor: '#f59e0b', borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 2, color: '#92400e',
    fontSize: 10, fontWeight: '800', textAlign: 'center',
  },
  selectionPill: {
    alignSelf: 'center', marginTop: 6, color: '#0284c7',
    fontSize: 11, fontWeight: '800', textAlign: 'center',
  },
  selectionSlot: {
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectionInvalid: { color: '#dc2626' },
  trickRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 6 },
  trickGroup: { alignItems: 'center' },
  trickSeat: { color: '#334155', fontSize: 9, fontWeight: '700', marginBottom: 2 },
  trickStage: { position: 'relative', width: '100%', height: 196 },
  trickAnchor: { position: 'absolute', zIndex: 10 },
  anchorNorth: { top: 0, left: 0, right: 0, alignItems: 'center' },
  anchorSouth: { bottom: 0, left: 0, right: 0, alignItems: 'center' },
  anchorWest: { left: 0, top: 0, bottom: 0, justifyContent: 'center', alignItems: 'flex-start' },
  anchorEast: { right: 0, top: 0, bottom: 0, justifyContent: 'center', alignItems: 'flex-end' },
  tableNoticeSlot: {
    position: 'absolute', top: '50%', left: 24, right: 24,
    transform: [{ translateY: -16 }], zIndex: 30, alignItems: 'center',
  },
  tableNoticePause: {
    color: '#fef3c7', backgroundColor: 'rgba(120, 53, 15, 0.92)',
    borderWidth: 1, borderColor: '#f59e0b', borderRadius: 8,
    paddingVertical: 5, paddingHorizontal: 10, fontSize: 11,
    fontWeight: '800', textAlign: 'center',
  },
  trickPlay: { alignItems: 'center' },
  trickPlayRow: { flexDirection: 'row' },
  trickPlayColumn: { alignItems: 'center' },
  podPaused: { borderColor: '#f59e0b', backgroundColor: '#fef3c7' },
  podPausedText: { color: '#b45309', fontSize: 9, fontWeight: '800', marginTop: 2 },
  pauseButtonActive: { borderColor: '#f59e0b' },
  kittyRevealRow: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    flexWrap: 'wrap', gap: 4, marginTop: 12, minHeight: 70,
  },
  kittyRevealCard: { borderRadius: 8, padding: 2, borderWidth: 2, borderColor: 'transparent' },
  kittyRevealDeciding: {
    borderColor: '#f59e0b',
    backgroundColor: '#fef3c7',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 8,
  },
  kittyRevealSuit: {
    color: '#92400e', fontSize: 13, fontWeight: '800',
    textAlign: 'center', marginTop: 10,
  },
  trickCards: { flexDirection: 'row', gap: 2 },
  trickQuadrant: { width: '100%', marginTop: 4, minHeight: 96 },
  quadrantNorth: { alignItems: 'center' },
  quadrantMiddle: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginVertical: 2,
  },
  quadrantSide: { flex: 1 },
  quadrantWest: { alignItems: 'flex-start' },
  quadrantEast: { alignItems: 'flex-end' },
  quadrantSouth: { alignItems: 'center' },
  quadrantPlay: { alignItems: 'center' },
  historyScroll: { maxHeight: 360 },
  historyTabs: {
    flexDirection: 'row', backgroundColor: '#e0f2fe', borderRadius: 10,
    padding: 3, marginBottom: 8, gap: 3,
  },
  historyTab: { flex: 1, paddingVertical: 7, alignItems: 'center', borderRadius: 8 },
  historyTabActive: { backgroundColor: '#0284c7' },
  historyTabText: { color: '#0369a1', fontSize: 11, fontWeight: '800' },
  historyTabTextActive: { color: '#ffffff' },
  historyRow: {
    borderTopWidth: 1, borderTopColor: '#e0f2fe', paddingVertical: 6,
  },
  historyHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  historyTrick: { color: '#0284c7', fontSize: 11, fontWeight: '800' },
  historyPoints: { color: '#c2410c', fontSize: 11, fontWeight: '800' },
  historyWinner: { color: '#0f172a', fontSize: 11, fontWeight: '700', marginTop: 2 },
  historyRunning: { color: '#475569', fontSize: 10, marginTop: 1 },
  historyPlay: { color: '#334155', fontSize: 10, marginTop: 1 },
  buriedTitle: { color: '#0f172a', fontSize: 10, fontWeight: '800', marginBottom: 4 },
  buriedTotal: { color: '#c2410c', fontSize: 10, fontWeight: '800', marginTop: 4 },
  bonusWon: { color: '#15803d', fontSize: 10, fontWeight: '800', marginTop: 2, textAlign: 'center' },
  bonusLost: { color: '#dc2626', fontSize: 10, fontWeight: '700', marginTop: 2, textAlign: 'center' },
  handSection: { marginTop: 10 },
  handTitle: { color: '#0f172a', fontSize: 12, fontWeight: '800', marginBottom: 6 },
  handRow: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end',
    paddingTop: 18, paddingHorizontal: 4, minHeight: 108,
  },
  playingCard: {
    width: 54, height: 84, backgroundColor: '#ffffff', borderRadius: 8, borderWidth: 1,
    borderColor: '#cbd5e1', padding: 5, justifyContent: 'space-between', alignItems: 'flex-start',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25, shadowRadius: 2, elevation: 4,
  },
  trickCard: { width: 40, height: 64, padding: 3 },
  playingCardTrump: { borderColor: '#b45309', backgroundColor: '#fffbeb' },
  playingCardEligible: {
    borderColor: '#fbbf24', borderWidth: 2, shadowColor: '#f59e0b', shadowOpacity: 0.6,
  },
  playingCardSelected: {
    borderColor: '#38bdf8', borderWidth: 2, transform: [{ translateY: -14 }],
    shadowOpacity: 0.45,
  },
  cardJokerBig: {
    backgroundColor: '#fffbeb', borderColor: '#dc2626', borderWidth: 2,
    shadowColor: '#dc2626', shadowOpacity: 0.35,
  },
  cardJokerSmall: {
    backgroundColor: '#e2e8f0', borderColor: '#475569', borderWidth: 2,
    shadowColor: '#334155', shadowOpacity: 0.3,
  },
  cardJokerBigText: { color: '#b91c1c' },
  cardJokerSmallText: { color: '#334155' },
  cardJokerCornerLabel: { fontSize: 8, lineHeight: 9, fontWeight: '900', letterSpacing: 0.2 },
  cardCorner: { alignItems: 'center', width: 18 },
  compactCardCorner: { width: 15 },
  cardCornerRank: { color: '#0f172a', fontSize: 13, fontWeight: '900', lineHeight: 14 },
  compactCornerRank: { fontSize: 11, lineHeight: 12 },
  cardCornerSuit: { color: '#0f172a', fontSize: 12, lineHeight: 13 },
  compactCornerSuit: { fontSize: 10, lineHeight: 11 },
  cardCenterSymbol: { color: '#0f172a', fontSize: 28, alignSelf: 'center', marginBottom: 6 },
  compactCenterSymbol: { fontSize: 22 },
  cardCenterJoker: { fontSize: 22, marginBottom: 2 },
  cardRedText: { color: '#dc2626' },
  jokerLabel: {
    position: 'absolute', bottom: 1, left: 0, right: 0, textAlign: 'center',
    fontSize: 6, fontWeight: '900', letterSpacing: 1,
  },
  jokerLabelBig: { color: '#b91c1c' },
  jokerLabelSmall: { color: '#475569' },
  trumpTag: {
    position: 'absolute', bottom: 2, right: 3, color: '#b45309',
    fontSize: 8, fontWeight: '900',
  },
  revealedDot: { position: 'absolute', top: 2, right: 4, color: '#f59e0b', fontSize: 12 },
  exitRow: { alignItems: 'flex-end', marginTop: 8 },
  exitPill: {
    paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999,
    borderWidth: 1, borderColor: '#fca5a5', backgroundColor: '#fef2f2',
  },
  exitPillText: { color: '#dc2626', fontSize: 10, fontWeight: '700' },
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center',
    alignItems: 'center', padding: 20,
  },
  modalCard: {
    backgroundColor: '#ffffff', borderRadius: 18, padding: 18, width: '100%',
    maxWidth: 420, borderWidth: 2, borderColor: '#38bdf8',
  },
  modalTitle: { color: '#0f172a', fontSize: 17, fontWeight: '800', marginBottom: 10, textAlign: 'center' },
  modalBody: { color: '#334155', fontSize: 13, textAlign: 'center', marginBottom: 12 },
  rulesScroll: { maxHeight: 340 },
  ruleLine: { color: '#334155', fontSize: 12, lineHeight: 20 },
  lastTrickWinner: { color: '#b45309', fontSize: 13, fontWeight: '800', textAlign: 'center', marginBottom: 4 },
  lastTrickList: { marginTop: 8 },
  lastTrickRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  lastTrickSeat: { color: '#334155', fontSize: 11, fontWeight: '700', flex: 1 },
  winnerText: { color: '#b45309', fontSize: 16, fontWeight: '900', textAlign: 'center', marginVertical: 6 },
});
