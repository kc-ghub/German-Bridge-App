// src/features/FortyScores/useFortyFunController.js
// Single source of truth for 40 Fun board state, derived values, timers,
// sounds and engine commits. Layouts (Portrait / Landscape) only render
// what this hook returns � they never decide game behaviour.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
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
  canOfferSkipRemainingTricks,
  voteSkipRemainingTricks,
  markReadyForNextRound,
  startNextHand,
  dealNextCard,
  revealNextKittyCard,
  SUIT_SYMBOL,
} from '../../core/engines/fortyScoresEngine.js';
import { soundManager } from '../../services/soundManager';
import { getPause, isSeatPaused } from '../../core/gamePause.js';
import { useLanguage } from '../../i18n/LanguageContext';

const LAYOUT_STORAGE_KEY = 'forty_fun_layout_mode';

const readInitialLayoutMode = () => {
  if (typeof window === 'undefined' || !window.localStorage) return 'landscape';
  try {
    const saved = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    return saved === 'portrait' ? 'portrait' : 'landscape';
  } catch {
    return 'landscape';
  }
};

const clone = (value) => JSON.parse(JSON.stringify(value));

export default function useFortyFunController({
  currentRoom,
  userId,
  players: playersProp,
  loading,
  canSaveGame,
  canTakeOverHost = false,
  onTakeOverHost,
  isSoundMuted,
  setIsSoundMuted,
  onSaveGame,
  onCommit,
  onPauseGame,
  onResumeGame,
  onLeaveTable,
  onExit,
  layoutMode: controlledLayoutMode,
  onToggleLayout,
}) {
  const { t, language } = useLanguage();

  const [selected, setSelected] = useState([]);
  const [errorText, setErrorText] = useState('');
  const [saveNotice, setSaveNotice] = useState('');
  const [saveBusy, setSaveBusy] = useState(false);
  const [userActionBusy, setUserActionBusy] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showExit, setShowExit] = useState(false);
  const [showBuried, setShowBuried] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyTab, setHistoryTab] = useState('tricks');
  const [scoringRevealed, setScoringRevealed] = useState(true);
  const [flipPending, setFlipPending] = useState(false);
  const [dealNonce, setDealNonce] = useState(0);
  const [heldTrick, setHeldTrick] = useState(null);
  const [faultPreview, setFaultPreview] = useState(null);
  const [bombEvent, setBombEvent] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [stallNow, setStallNow] = useState(Date.now());
  const [internalLayoutMode, setInternalLayoutMode] = useState(readInitialLayoutMode);
  const layoutMode = controlledLayoutMode || internalLayoutMode;

  const toggleLayoutMode = () => {
    if (onToggleLayout) {
      onToggleLayout();
      return;
    }
    const next = layoutMode === 'landscape' ? 'portrait' : 'landscape';
    setInternalLayoutMode(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage?.setItem(LAYOUT_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      if (next === 'landscape') {
        try {
          window.screen?.orientation?.lock?.('landscape')?.catch?.(() => {});
        } catch {
          // Ignore unsupported orientation lock
        }
      }
    }
  };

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
  const revealedHandRef = useRef(null);
  const faultTimer = useRef(null);
  const bombTimerRef = useRef(null);
  const seenBombKeysRef = useRef(new Set());
  const bombSeededRef = useRef(false);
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

  // Keep the final trick on the felt briefly once per hand before showing the summary.
  useEffect(() => {
    if ((phase !== PHASES.HAND_COMPLETE && phase !== PHASES.MATCH_OVER) || !gsRef.current?.lastTrick) {
      if (phase !== PHASES.HAND_COMPLETE && phase !== PHASES.MATCH_OVER) {
        revealedHandRef.current = null;
      }
      setScoringRevealed(true);
      return undefined;
    }
    const key = `${phase}:${gs.handNumber || 0}`;
    if (revealedHandRef.current === key) {
      return undefined;
    }
    revealedHandRef.current = key;
    setScoringRevealed(false);
    const cardsPerPlay = gsRef.current.lastTrick.plays?.[0]?.cards?.length || 1;
    const holdMs = Math.max(2000, 2000 + Math.max(0, cardsPerPlay - 1) * 750);
    const timer = setTimeout(() => setScoringRevealed(true), holdMs);
    return () => clearTimeout(timer);
  }, [phase, gs.handNumber]);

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

  // ── Shared derived values (computed once, used by every layout) ─────────
  const lastTrick = gs.lastTrick || null;

  // Detect any newly played 4-of-a-kind bomb (1st–4th seat) for all 4 clients.
  useEffect(() => {
    const candidates = [];
    (played || []).forEach((entry) => {
      if (entry?.cards?.length === 4 && isBomb(entry.cards, gs)) {
        candidates.push({
          key: `${gs.handNumber || 0}:live:${entry.seat}:${entry.cards.map((c) => c.id).sort().join(',')}`,
          seat: entry.seat,
          rank: entry.cards[0].rank,
        });
      }
    });
    (lastTrick?.plays || []).forEach((entry) => {
      if (entry?.cards?.length === 4 && isBomb(entry.cards, gs)) {
        candidates.push({
          key: `${gs.handNumber || 0}:last:${entry.seat}:${entry.cards.map((c) => c.id).sort().join(',')}`,
          seat: entry.seat,
          rank: entry.cards[0].rank,
        });
      }
    });

    if (!bombSeededRef.current) {
      bombSeededRef.current = true;
      candidates.forEach((c) => seenBombKeysRef.current.add(c.key));
      return undefined;
    }

    const fresh = candidates.find((c) => !seenBombKeysRef.current.has(c.key));
    if (!fresh) return undefined;

    candidates.forEach((c) => seenBombKeysRef.current.add(c.key));
    soundManager.playBombImpact?.();
    setBombEvent({ id: `${fresh.key}:${Date.now()}`, seat: fresh.seat, rank: fresh.rank });
    if (bombTimerRef.current) clearTimeout(bombTimerRef.current);
    bombTimerRef.current = setTimeout(() => setBombEvent(null), 1450);
    return undefined;
  }, [gs.handNumber, played, lastTrick]);

  useEffect(() => () => {
    if (bombTimerRef.current) clearTimeout(bombTimerRef.current);
  }, []);

  // Legal 4-of-a-kind bombs in the player's hand for the current turn (auto-select helper).
  const legalBombs = (() => {
    if (phase !== PHASES.PLAYING || !isMyTurn || mySeat == null) return [];
    const canPlayBombThisTurn = (() => {
      if (played.length === 0) return true;
      const lead = played[0];
      if (lead.type === 'BOMB') return true;
      if (lead.type === 'THROW' && lead.cards?.length === 4) {
        const ledSuit = effectiveSuit(lead.cards[0], gs, lead.seat);
        return !myHand.some((card) => effectiveSuit(card, gs, mySeat) === ledSuit);
      }
      return false;
    })();
    if (!canPlayBombThisTurn) return [];

    const byRank = new Map();
    for (const card of myHand) {
      if (isJoker(card)) continue;
      if (!byRank.has(card.rank)) byRank.set(card.rank, []);
      byRank.get(card.rank).push(card);
    }

    const found = [];
    for (const [rank, group] of byRank.entries()) {
      if (group.length === 4 && isBomb(group, gs)) {
        found.push({
          rank,
          value: group[0].value || 0,
          ids: group.map((c) => c.id),
        });
      }
    }
    return found.sort((a, b) => a.value - b.value);
  })();

  const selectedSetKey = selected.length === 4 ? [...selected].sort().join(',') : '';
  const currentBombIdx = selectedSetKey
    ? legalBombs.findIndex((b) => [...b.ids].sort().join(',') === selectedSetKey)
    : -1;
  const nextBomb = legalBombs.length > 0
    ? legalBombs[currentBombIdx >= 0 ? (currentBombIdx + 1) % legalBombs.length : 0]
    : null;

  const selectNextBomb = () => {
    if (!nextBomb || isMySeatPaused) return;
    soundManager.playCardSelect?.();
    setSelected(nextBomb.ids);
  };
  const trumpIsRed = gs.trumpSuit === 'H' || gs.trumpSuit === 'D';
  const requireAllReady = gs.config?.requireAllReady !== false;
  const readyPlayers = Array.isArray(gs.readyNextRoundPlayers) ? gs.readyNextRoundPlayers : [];
  const isMeReady = Boolean(userId && readyPlayers.includes(userId));
  const skipRoundVotes = gs.skipRoundVotes || {};
  const mySkipVote = userId ? (skipRoundVotes[userId] || null) : null;
  const showSkipPrompt = Boolean(canOfferSkipRemainingTricks(gs));
  const sortedRoster = [...players].sort((a, b) => (a.seat_number || 0) - (b.seat_number || 0));
  const showingFinalTrick = (phase === PHASES.HAND_COMPLETE || phase === PHASES.MATCH_OVER)
    && !scoringRevealed
    && Boolean(lastTrick);

  // Relative seating: south = me, north = partner, east = next, west = previous.
  const seatFor = (quadrant) => {
    const base = mySeat || 1;
    if (quadrant === 'south') return base;
    if (quadrant === 'north') return partnerSeat(base);
    if (quadrant === 'east') return nextSeat(base);
    return nextSeat(partnerSeat(base));
  };

  const seatInfo = (seat) => {
    if (seat == null) return null;
    const player = players.find((p) => p.seat_number === seat) || null;
    const team = teamOfSeat(seat);
    return {
      seat,
      player,
      nickname: player?.nickname || t('app.player'),
      team,
      teamLabel: teamLabel(seat),
      teamLevel: gs.teams?.[team]?.level || '—',
      isActive: phase === PHASES.PLAYING && nextToAct === seat,
      isPaused: isSeatPaused(gs, seat),
      isBanker: bankerSeat === seat,
      isTableHost: Boolean(player?.user_id && player.user_id === currentRoom?.host_id),
    };
  };

  // Cards shown in a quadrant's drop zone (live trick, held trick, or fault preview).
  const playFor = (quadrant, sourceOverride = null) => {
    const seat = seatFor(quadrant);
    const source = sourceOverride
      || (heldTrick && played.length === 0 ? (heldTrick.plays || []) : played);
    const play = source.find((entry) => entry.seat === seat);
    if (!play) return null;
    const cards = faultPreview && faultPreview.seat === seat
      ? faultPreview.attemptedCards
      : play.cards;
    return { seat, cards };
  };

  // Single table notice, priority-ordered (pause > fault > trick won > trick points).
  const tableNotice = (() => {
    if (pause) {
      return {
        kind: 'pause',
        text: isSeatPaused(gs, nextToAct)
          ? t('pause.waiting', { name: pause.byName })
          : t('pause.notice', { name: pause.byName }),
      };
    }
    if (faultPreview) {
      return {
        kind: 'fault',
        text: t('board.fault', {
          seat: faultPreview.seat,
          card: faultPreview.playedCardId,
          team: teamOfSeat(faultPreview.seat),
          level: faultPreview.teamLevelAfter,
        }),
      };
    }
    if (showingFinalTrick) {
      return { kind: 'trickWon', text: t('board.trickWon', { name: playerName(lastTrick.winnerSeat) }) };
    }
    if (heldTrick && played.length === 0) {
      return { kind: 'trickWon', text: t('board.trickWon', { name: playerName(heldTrick.winnerSeat) }) };
    }
    if (phase === PHASES.PLAYING && activeTrickPoints > 0) {
      return { kind: 'points', text: t('board.trickPoints', { points: activeTrickPoints }) };
    }
    return null;
  })();

  const vm = {
    // raw state
    gs,
    phase,
    pause,
    players,
    sortedRoster,
    currentRoom,
    userId,
    loading,
    layoutMode,
    // me
    mySeat,
    myTeam,
    myHand,
    isHost,
    isBanker,
    isAttacker,
    isMySeatPaused,
    isMyTurn,
    // table
    bankerSeat,
    bankerTeam,
    attackerTeam,
    nextToAct,
    played,
    heldTrick,
    faultPreview,
    lastTrick,
    showingFinalTrick,
    activeTrickPoints,
    tableNotice,
    topTurnText,
    turnBanner,
    // trump
    trumpIsRed,
    requiredLevel,
    flipEligible,
    flipSelected,
    flipPending,
    flipSecondsLeft,
    eligibleIds,
    // selection
    selected,
    selectedCards,
    selectionInfo,
    legalBombs,
    nextBomb,
    bombEvent,
    isTrumpCard,
    firstSideIndex,
    // burying / kitty
    buriedCount,
    buriedCards,
    buriedCardsCount,
    canViewBuried,
    kittyFlash,
    // revolution
    pendingCaller,
    canCallRevolution,
    iAmPartnerOfCaller,
    // round end
    scoringRevealed,
    requireAllReady,
    readyPlayers,
    isMeReady,
    showSkipPrompt,
    skipRoundVotes,
    mySkipVote,
    // host / save / misc
    canSaveGame,
    canTakeOverHost,
    saveBusy,
    saveNotice,
    errorText,
    busy: userActionBusy,
    isSoundMuted,
    language,
    // helpers
    t,
    playerName,
    teamLabel,
    historyCardLabel,
    seatFor,
    seatInfo,
    playFor,
  };

  const actions = {
    toggleCard,
    selectNextBomb,
    flipTrump: handleFlipTrump,
    playSelected: () => commit((s) => playCards(s, mySeat, selected)),
    burySelected: () => commit((s) => buryKitty(s, mySeat, selected)),
    resolveNoFlip: () => commit((s) => resolveNoFlip(s)),
    callRevolution: () => commit((s) => callRevolution(s, mySeat)),
    answerRevolution: (approve) => commit((s) => answerRevolution(s, mySeat, approve)),
    beginBurying: () => commit((s) => beginBurying(s)),
    voteSkipRound: (vote) => commit((s) => voteSkipRemainingTricks(s, userId, vote)),
    markReady: () => commit((s) => markReadyForNextRound(s, userId, { autoStart: true })),
    startNextHand: () => commit((s) => startNextHand(s)),
    save: handleSave,
    pause: () => onPauseGame?.(),
    resume: () => onResumeGame?.(),
    togglePause: () => (pause ? onResumeGame?.() : onPauseGame?.()),
    toggleSound: () => setIsSoundMuted?.((prev) => !prev),
    toggleLayout: toggleLayoutMode,
    takeOverHost: () => onTakeOverHost?.(),
    leaveTable: () => (onLeaveTable || onExit)?.(),
    openRules: () => setShowRules(true),
    openHistory: (tab = 'tricks') => {
      setHistoryTab(tab);
      setShowHistory(true);
    },
    openBuried: () => setShowBuried(true),
    openExit: () => setShowExit(true),
  };

  const ui = {
    showRules,
    showHistory,
    historyTab,
    showBuried,
    showExit,
    setHistoryTab,
    closeRules: () => setShowRules(false),
    closeHistory: () => setShowHistory(false),
    closeBuried: () => setShowBuried(false),
    closeExit: () => setShowExit(false),
  };

  return { vm, actions, ui };
}
