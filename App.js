import React, { useEffect, useState, useRef, Component } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  TextInput, 
  TouchableOpacity, 
  ScrollView, 
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Modal,
  useWindowDimensions,
  Platform
} from 'react-native';

import { supabase } from './supabaseClient';
import { 
  getMaxCardsPerPlayer, 
  getRoundCardsCount, 
  getTotalRounds,
  dealRound, 
  sortHand,
  calculateForbiddenBid,
  calculateRoundScore,
  getNextSeat,
  isFinalBidder,
  isValidPlay,
  resolveTrickWinner,
  getSuitColor,
  getPlayerSeat
} from './src/core/gameEngine';
import { getGameConfig } from './src/core/gameRegistry';
import { LanguageProvider, useLanguage } from './src/i18n/LanguageContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { createMatch as createFortyMatch, startHand as startFortyHand } from './src/core/engines/fortyScoresEngine.js';
import { EMPTY_PROFILE_STATS, buildMatchStatsPayload } from './src/core/rankSystem';
import { pauseTable, resumeTable, isSeatPaused, isTablePaused } from './src/core/gamePause.js';
import FortyScoresBoard from './src/features/FortyScores/FortyScoresBoard';
import { soundManager } from './src/services/soundManager';
import ScorecardModal from './src/features/Scorecard/ScorecardModal';
import HowToPlayModal from './src/features/Rules/HowToPlayModal';
import GameGuideModal from './src/features/Rules/GameGuideModal';
import { GameBoard } from './src/features/GameBoard';
import LobbyScreen from './src/features/Lobby/LobbyScreen';
import { IOSInstallTipBanner } from './src/features/shared/FullscreenControl';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

const AUTH_BOOT_TIMEOUT_MS = 4000;

const withTimeout = (promise, ms, fallback = null) => Promise.race([
  promise,
  new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
]);

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  handleReset = () => {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.clear();
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.errorBoundaryContainer}>
          <Text style={styles.errorBoundaryTitle}>⚠️ Runtime Error</Text>
          <Text style={styles.errorBoundaryMessage}>{this.state.error?.message || 'An unexpected error occurred'}</Text>
          <TouchableOpacity style={styles.errorBoundaryButton} onPress={this.handleReset}>
            <Text style={styles.errorBoundaryButtonText}>Reset Session & Reload</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

const CLIENT_SESSION_KEY = 'client_session_id';
const generateClientSessionId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cs-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

// Session persistence helpers
const saveSession = (key, val) => {
  if (typeof window !== 'undefined' && window.localStorage) {
    if (val) window.localStorage.setItem(key, JSON.stringify(val));
    else window.localStorage.removeItem(key);
  }
};

const getSession = (key) => {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const item = window.localStorage.getItem(key);
        return item ? JSON.parse(item) : null;
      } catch {
        return null;
      }
    }
    return null;
  };

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AppContent />
      </LanguageProvider>
    </ThemeProvider>
  );
}

function AppContent() {
  const { theme } = useTheme();
  // Web PWA viewport & overscroll protection
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    
    // Set viewport meta tag to prevent zoom
    let viewportMeta = document.querySelector('meta[name="viewport"]');
    if (!viewportMeta) {
      viewportMeta = document.createElement('meta');
      viewportMeta.name = 'viewport';
      document.head.appendChild(viewportMeta);
    }
    viewportMeta.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
    
    // Add Apple PWA meta tags
    let appleCapable = document.querySelector('meta[name="apple-mobile-web-app-capable"]');
    if (!appleCapable) {
      appleCapable = document.createElement('meta');
      appleCapable.name = 'apple-mobile-web-app-capable';
      appleCapable.content = 'yes';
      document.head.appendChild(appleCapable);
    }
    
    let appleStatusBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (!appleStatusBar) {
      appleStatusBar = document.createElement('meta');
      appleStatusBar.name = 'apple-mobile-web-app-status-bar-style';
      appleStatusBar.content = 'black-translucent';
      document.head.appendChild(appleStatusBar);
    }
    
    // Prevent pull-to-refresh and double-tap zoom
    document.documentElement.style.overscrollBehaviorY = 'none';
    document.body.style.touchAction = 'manipulation';
  }, []);

  // Screen dimensions
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { t } = useLanguage();

  // Session & User State
  const [userId, setUserId] = useState(null);
  const [nickname, setNickname] = useState('');
  const [userRole, setUserRole] = useState(null); // 'host' | 'guest'
  const [isAnonymous, setIsAnonymous] = useState(true); // conservative until auth resolves
  const [authenticatedEmail, setAuthenticatedEmail] = useState('');
  const [memberStats, setMemberStats] = useState(EMPTY_PROFILE_STATS);
  const [memberStatsById, setMemberStatsById] = useState({});
  const [recordedMatchKeysRef, clientSessionIdRef, isEvictingRef] = [
    useRef(new Set()),
    useRef(null),
    useRef(false),
  ];
  const [sessionClaimed, setSessionClaimed] = useState(false);
  const [fortyLayoutMode, setFortyLayoutMode] = useState(() => {
    if (typeof window === 'undefined' || !window.localStorage) return 'landscape';
    try {
      const saved = window.localStorage.getItem('forty_fun_layout_mode');
      return saved === 'portrait' ? 'portrait' : 'landscape';
    } catch {
      return 'landscape';
    }
  });

  const toggleFortyLayoutMode = () => {
    const next = fortyLayoutMode === 'landscape' ? 'portrait' : 'landscape';
    setFortyLayoutMode(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage?.setItem('forty_fun_layout_mode', next);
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

  const clearClientSessionId = () => {
    clientSessionIdRef.current = null;
    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.removeItem(CLIENT_SESSION_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  };

  const getOrCreateClientSessionId = (forceNew = false) => {
    if (!forceNew && clientSessionIdRef.current) return clientSessionIdRef.current;
    if (!forceNew && typeof sessionStorage !== 'undefined') {
      try {
        const existing = sessionStorage.getItem(CLIENT_SESSION_KEY);
        if (existing) {
          clientSessionIdRef.current = existing;
          return existing;
        }
      } catch {
        // Ignore storage errors
      }
    }
    const nextId = generateClientSessionId();
    clientSessionIdRef.current = nextId;
    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.setItem(CLIENT_SESSION_KEY, nextId);
      } catch {
        // Ignore storage errors
      }
    }
    return nextId;
  };

  const claimActiveSession = async (targetUserId, forceNew = false) => {
    if (!targetUserId) return;
    const sessionId = getOrCreateClientSessionId(forceNew);
    try {
      await supabase
        .from('profiles')
        .update({ active_session_id: sessionId })
        .eq('id', targetUserId);
    } catch {
      // Migration may not be applied yet; fail gracefully.
    }
  };
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  
  // Quick Room Setup Controls (Host)
  const [roomPasscode, setRoomPasscode] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [roundMode, setRoundMode] = useState('mountain');
  const [selectedGameType, setSelectedGameType] = useState('forty_scores');
  const [teamMode, setTeamMode] = useState('assigned');
  const [requireAllReady, setRequireAllReady] = useState(true);

  // Invitee Join Form State (Guest)
  const [joinRoomCode, setJoinRoomCode] = useState('');
  const [joinPasscode, setJoinPasscode] = useState('');
  const [pendingInviteCode, setPendingInviteCode] = useState(null);

  // Active Game & Lobby State
  const [currentRoom, setCurrentRoom] = useState(null);
  const [players, setPlayers] = useState([]);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [hostOfflineReady, setHostOfflineReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusBanner, setStatusBanner] = useState(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const setErrorLog = (msg) => setStatusBanner(msg ? { type: 'error', message: msg } : null);
  const [roundCountdown, setRoundCountdown] = useState(null);

  // Saved games (Step 3B)
  const [savedGames, setSavedGames] = useState([]);
  const [savedGamesLoading, setSavedGamesLoading] = useState(false);
  const [resumedSavedGame, setResumedSavedGame] = useState(null);

  // Normalized game definition; legacy rooms without game_type resolve to German Bridge.
  const activeGameConfig = getGameConfig(currentRoom?.game_type);

  // Client-side eligibility only — the RPC re-verifies against auth.users.
  const liveGameState = currentRoom?.game_state;
  const isFortyScoresRoom = currentRoom?.game_type === 'forty_scores';
  const saveBlockedPhase = isFortyScoresRoom
    ? liveGameState?.phase === 'MATCH_OVER'
    : liveGameState?.phase === 'game_over';
  const canSaveGame = Boolean(
    currentRoom?.id &&
    currentRoom.host_id === userId &&
    !isAnonymous &&
    liveGameState?.phase &&
    !saveBlockedPhase &&
    (liveGameState.players?.length || 0) > 0 &&
    liveGameState.players.every(p => p.is_anonymous === false)
  );

  // Channel reference
  const channelRef = useRef(null);
  const isLeavingRef = useRef(false);
  const currentRoomRef = useRef(currentRoom);
  currentRoomRef.current = currentRoom;

  // Scorecard Modal State
  const [showScoreModal, setShowScoreModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  
  // Sound state
  const [isSoundMuted, setIsSoundMuted] = useState(false);

  // Card animation state
  const [animatingCardIdx, setAnimatingCardIdx] = useState(null);
  const flyAnimY = useRef(new Animated.Value(0)).current;
  const flyAnimScale = useRef(new Animated.Value(1)).current;
  
  // Card selection and trick hold state
  const [selectedCardIdx, setSelectedCardIdx] = useState(null);
  const [trickHold, setTrickHold] = useState(false);

  // Reset card animation state on round/hand change
  useEffect(() => {
    setSelectedCardIdx(null);
    // Fix for animation state not resetting when hand updates after playing a card
    if (animatingCardIdx !== null) {
      flyAnimY.setValue(0);
      flyAnimScale.setValue(1);
      setAnimatingCardIdx(null);
    }
  }, [currentRoom?.game_state?.roundNumber, currentRoom?.game_state?.hands?.[userId]?.length]);

  const runWithLoading = async (task) => {
    setLoading(true);
    setErrorLog('');
    try {
      await task();
    } catch (err) {
      setErrorLog(err.message);
    } finally {
      setLoading(false);
    }
  };

  const syncLatestRoom = async (roomId) => {
    if (!roomId) return;
    try {
      const { data: latestRoom, error } = await supabase
        .from('rooms')
        .select('*')
        .eq('id', roomId)
        .maybeSingle();

      if (error || !latestRoom) return;

      const hasStatusChanged = latestRoom.status !== currentRoomRef.current?.status;
      const hasGameStateChanged = JSON.stringify(latestRoom.game_state) !== JSON.stringify(currentRoomRef.current?.game_state);

      if (hasStatusChanged || hasGameStateChanged) {
        setCurrentRoom((prev) => {
          const prevVersion = prev?.game_state?.version;
          const nextVersion = latestRoom?.game_state?.version;
          if (typeof prevVersion === 'number' && typeof nextVersion === 'number' && nextVersion < prevVersion) {
            return prev;
          }
          return latestRoom;
        });
      }
    } catch {
      // Ignore transient network errors
    }
  };

  // Ensures every authenticated user (existing or newly registered) has a
  // public.profiles row, because room_players.user_id references profiles(id).
  const ensureProfile = async (authUser, preferredNickname = '') => {
    if (!authUser?.id) return '';

    let resolvedNickname = (preferredNickname || '').trim()
      || (authUser.user_metadata?.nickname || '').trim()
      || (authUser.email ? authUser.email.split('@')[0] : '')
      || 'Player';

    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('nickname')
        .eq('id', authUser.id)
        .maybeSingle();

      resolvedNickname = (profile?.nickname || '').trim() || resolvedNickname;

      const { error } = await supabase
        .from('profiles')
        .upsert(
          { id: authUser.id, nickname: resolvedNickname },
          { onConflict: 'id' },
        );

      if (error) {
        console.warn('Profile upsert failed:', error.message);
      }
    } catch (err) {
      console.warn('Profile upsert error:', err?.message || err);
    }

    return resolvedNickname;
  };

  const fetchMemberStats = async (targetUserId) => {
    if (!targetUserId) return;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('score, games_played, wins, gb_games, gb_wins, fs_games, fs_wins')
        .eq('id', targetUserId)
        .maybeSingle();
      if (!error && data) {
        setMemberStats({ ...EMPTY_PROFILE_STATS, ...data });
      }
    } catch {
      // Migration may not be applied yet; keep default empty stats.
    }
  };

  // Applies a signed-in, non-anonymous user to local state.
  // Never signs the user out or demotes them.
  const applyAuthenticatedUser = async (authUser, { claimSession = true, forceNewSession = false } = {}) => {
    if (!authUser) return;
    isEvictingRef.current = false;
    setAuthUser(authUser);
    setUserId(authUser.id);
    setIsAnonymous(false);
    setAuthenticatedEmail(authUser.email || '');

    const resolvedNickname = await ensureProfile(authUser);
    if (resolvedNickname) {
      setNickname(prev => (prev.trim() ? prev : resolvedNickname));
    }
    if (claimSession) {
      await claimActiveSession(authUser.id, forceNewSession);
      setSessionClaimed(true);
    }
    fetchMemberStats(authUser.id);
  };

  // Batch-load stats for members in the current waiting room
  useEffect(() => {
    if (!currentRoom?.id || currentRoom.status !== 'lobby') return;
    const memberIds = [...new Set(
      players.filter((p) => p?.user_id && p.is_anonymous === false).map((p) => p.user_id),
    )];
    if (memberIds.length === 0) return;
    let cancelled = false;
    supabase
      .from('profiles')
      .select('id, score, games_played, wins, gb_games, gb_wins, fs_games, fs_wins')
      .in('id', memberIds)
      .then(({ data, error }) => {
        if (cancelled || error || !Array.isArray(data)) return;
        const map = {};
        data.forEach((row) => {
          map[row.id] = { ...EMPTY_PROFILE_STATS, ...row };
        });
        setMemberStatsById(map);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [currentRoom?.id, currentRoom?.status, players]);

  // Record match stats once when a match reaches MATCH_OVER / game_over
  useEffect(() => {
    const payload = buildMatchStatsPayload(currentRoom);
    if (!payload) return;
    if (recordedMatchKeysRef.current.has(payload.matchKey)) return;
    // Let the host record (or any member if host is anonymous/unavailable)
    const isHostPlayer = currentRoom?.host_id === userId;
    if (!isHostPlayer && isAnonymous) return;

    recordedMatchKeysRef.current.add(payload.matchKey);
    supabase
      .rpc('record_match_result', {
        p_match_key: payload.matchKey,
        p_room_id: payload.roomId,
        p_game_type: payload.gameType,
        p_results: payload.results,
      })
      .then(({ error }) => {
        if (error) {
          console.warn('record_match_result skipped:', error.message);
          return;
        }
        if (!isAnonymous && userId) {
          fetchMemberStats(userId);
        }
      })
      .catch(() => {});
  }, [currentRoom?.id, currentRoom?.game_state?.phase, currentRoom?.game_state?.matchWinner, userId, isAnonymous]);

  // 1. Initialize Session & Prioritize Deep-Link URL Over Stale Sessions
  useEffect(() => {
    let cancelled = false;
    const watchdog = setTimeout(() => {
      if (!cancelled) setAuthReady(true);
    }, AUTH_BOOT_TIMEOUT_MS);

    async function initSession() {
      try {
        const cached = await withTimeout(supabase.auth.getSession(), 2500);
        const session = cached?.data?.session || null;
        let user = session?.user || null;

        if (!user) {
          const anon = await withTimeout(supabase.auth.signInAnonymously(), 4000);
          if (anon?.error) throw anon.error;
          user = anon?.data?.user || null;
        }

        if (user) {
          setAuthUser(user);
          setUserId(user.id);
          setIsAnonymous(user.is_anonymous ?? true);
          setAuthReady(true);

          if (!user.is_anonymous) {
            void applyAuthenticatedUser(user);
          }

          const searchParams = typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search)
            : null;
          const hashParams = typeof window !== 'undefined'
            ? new URLSearchParams((window.location.hash || '').replace(/^#/, ''))
            : null;
          const urlRoomId = searchParams?.get('room') || hashParams?.get('room') || null;
          const savedSession = getSession('active_game_session');

          if (urlRoomId) {
            const inviteCode = urlRoomId.trim().toUpperCase();
            const sameRoom = savedSession?.roomId === inviteCode;

            if (savedSession && !sameRoom) {
              saveSession('active_game_session', null);
            }

            if (!sameRoom) {
              setJoinRoomCode(inviteCode);
              setPendingInviteCode(inviteCode);
              setUserRole(null);
              setCurrentRoom(null);
              return;
            }
          }

          if (savedSession && savedSession.roomId) {
            const roomResult = await withTimeout(
              supabase
                .from('rooms')
                .select('*')
                .eq('id', savedSession.roomId)
                .maybeSingle(),
              3000,
            );
            const room = roomResult?.data;
            const roomErr = roomResult?.error;

            if (!roomErr && room && (room.status === 'lobby' || room.status === 'playing')) {
              setNickname(prev => savedSession.nickname || prev);
              if (room.status === 'playing' && Array.isArray(room.game_state?.players)) {
                setPlayers(room.game_state.players);
              }
              setUserRole(savedSession.role || 'guest');
              setCurrentRoom(room);
            } else {
              saveSession('active_game_session', null);
            }
          }
        }
      } catch (err) {
        setErrorLog(t('app.err.sessionInit', { message: err.message }));
      } finally {
        clearTimeout(watchdog);
        setAuthReady(true);
      }
    }

    initSession();
    return () => {
      cancelled = true;
      clearTimeout(watchdog);
    };
  }, []);

  // Auth State Change Listener for automatic email-link login / session refresh
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user || null;

      if (user) {
        setAuthUser(user);
        setUserId(user.id);
        setIsAnonymous(user.is_anonymous ?? true);
        if (user.is_anonymous) setAuthenticatedEmail('');

        if (
          !user.is_anonymous
          && ['SIGNED_IN', 'USER_UPDATED', 'TOKEN_REFRESHED'].includes(event)
        ) {
          // Pre-seat auth only: never swap identity while seated at a table.
          if (currentRoomRef.current) return;
          // Never await Supabase calls inside this callback: it runs under the auth lock.
          const shouldClaim = event === 'SIGNED_IN';
          setTimeout(() => { void applyAuthenticatedUser(user, { claimSession: shouldClaim }); }, 0);
        }
      } else if (event === 'SIGNED_OUT') {
        setSessionClaimed(false);
        clearClientSessionId();
        setAuthUser(null);
        setUserId(null);
        setIsAnonymous(true);
        setAuthenticatedEmail('');
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // A pending invite routes to the join form once a member signs in.
  useEffect(() => {
    if (!pendingInviteCode || !authReady || isAnonymous || !userId) return;
    setUserRole('guest');
  }, [pendingInviteCode, authReady, isAnonymous, userId]);

  // "Newest Login Wins" single-session enforcement for registered members
  useEffect(() => {
    if (isAnonymous || !userId || !sessionClaimed) return undefined;

    const handleEviction = async () => {
      if (isEvictingRef.current) return;
      isEvictingRef.current = true;
      setSessionClaimed(false);
      clearClientSessionId();

      saveSession('active_game_session', null);
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('active_game_session');
      }
      if (channelRef.current) {
        try {
          await channelRef.current.untrack();
          supabase.removeChannel(channelRef.current);
        } catch {
          // Ignore cleanup errors
        }
        channelRef.current = null;
      }

      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        // Ignore signOut errors
      }

      setCurrentRoom(null);
      setPlayers([]);
      setOnlineUserIds([]);
      setHostOfflineReady(false);
      setUserRole(null);
      setAuthenticatedEmail('');
      setAuthUser(null);
      setUserId(null);
      setIsAnonymous(true);
      setMemberStats(EMPTY_PROFILE_STATS);
      setStatusBanner({ type: 'info', message: t('app.notice.evicted') });
    };

    const verifySessionMatches = async () => {
      const localId = clientSessionIdRef.current;
      if (!localId || isEvictingRef.current) return;
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('active_session_id')
          .eq('id', userId)
          .maybeSingle();
        if (!error && data?.active_session_id && data.active_session_id !== localId) {
          void handleEviction();
        }
      } catch {
        // Ignore transient errors
      }
    };

    const profileChannel = supabase
      .channel(`profile_session_${userId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'profiles',
        filter: `id=eq.${userId}`,
      }, (payload) => {
        const nextId = payload.new?.active_session_id;
        const localId = clientSessionIdRef.current;
        if (nextId && localId && nextId !== localId) {
          void handleEviction();
        }
      })
      .subscribe();

    const onFocusOrVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void verifySessionMatches();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onFocusOrVisible);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onFocusOrVisible);
      }
    }

    const pollId = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void verifySessionMatches();
    }, 30000);

    return () => {
      clearInterval(pollId);
      supabase.removeChannel(profileChannel);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onFocusOrVisible);
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', onFocusOrVisible);
        }
      }
    };
  }, [isAnonymous, userId, sessionClaimed]);

  // Web-only: detect new Vercel deploys on focus/visibility without interrupting gameplay
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') {
      return undefined;
    }
    const currentScript = Array.from(document.querySelectorAll('script[src]'))
      .map((s) => s.getAttribute('src') || '')
      .find((src) => src.includes('AppEntry-'));
    if (!currentScript) return undefined;

    let lastCheckedAt = 0;
    const checkForUpdate = async () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastCheckedAt < 120000) return;
      lastCheckedAt = now;
      try {
        const res = await fetch(`/index.html?t=${now}`, { cache: 'no-store' });
        if (!res.ok) return;
        const html = await res.text();
        const match = html.match(/src="([^"]*AppEntry-[^"]+\.js)"/);
        if (match && match[1] && match[1] !== currentScript) {
          setUpdateAvailable(true);
        }
      } catch {
        // Ignore offline/network errors
      }
    };

    window.addEventListener('focus', checkForUpdate);
    document.addEventListener('visibilitychange', checkForUpdate);
    return () => {
      window.removeEventListener('focus', checkForUpdate);
      document.removeEventListener('visibilitychange', checkForUpdate);
    };
  }, []);

  // Host screen: load this member's saved matches.
  useEffect(() => {
    let cancelled = false;
    if (isAnonymous || userRole !== 'host' || currentRoom || !userId) {
      setSavedGames([]);
      return undefined;
    }
    (async () => {
      setSavedGamesLoading(true);
      try {
        const { data, error } = await supabase
          .from('saved_games')
          .select('id, title, game_type, player_ids, game_state, created_at, updated_at')
          .eq('host_id', userId)
          .order('updated_at', { ascending: false });
        if (error) throw error;
        if (!cancelled) setSavedGames(data || []);
      } catch (err) {
        if (!cancelled) setStatusBanner({ type: 'error', message: err.message });
      } finally {
        if (!cancelled) setSavedGamesLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isAnonymous, userRole, currentRoom?.id, userId]);

  // Resume lobby: hydrate the linked save (survives refresh for host and players).
  useEffect(() => {
    let cancelled = false;
    const savedId = currentRoom?.status === 'lobby' ? currentRoom?.saved_game_id : null;
    if (!savedId || !userId) {
      setResumedSavedGame(null);
      return undefined;
    }
    (async () => {
      const { data, error } = await supabase
        .from('saved_games')
        .select('id, title, game_type, host_id, player_ids, game_state, updated_at')
        .eq('id', savedId)
        .maybeSingle();
      if (!cancelled) setResumedSavedGame(error ? null : data);
    })();
    return () => { cancelled = true; };
  }, [currentRoom?.id, currentRoom?.status, currentRoom?.saved_game_id, userId]);

  // Warn host before closing the browser tab/window in lobby
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (currentRoom && currentRoom.host_id === userId && currentRoom.status === 'lobby') {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', handleBeforeUnload);
      return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }
  }, [currentRoom?.id, currentRoom?.status, userId]);

  // 2. Realtime Presence Channel for Lobby Seating & Table Sync
  useEffect(() => {
    if (!currentRoom?.id || !userId) return;

    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    const channel = supabase.channel(`presence_room_${currentRoom.id}`, {
      config: {
        presence: { key: userId },
      },
    });

    channelRef.current = channel;

    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState();
      const activeList = [];
      Object.entries(state).forEach(([_, presences]) => {
        if (presences && presences.length > 0) {
          activeList.push(presences[0]);
        }
      });

      setOnlineUserIds(activeList.map((p) => p.user_id).filter(Boolean));

      // Freeze seating roster once match is active to prevent mid-game seat shifting.
      if (currentRoomRef.current?.status !== 'lobby') return;

      activeList.sort((a, b) => {
        if (a.is_host && !b.is_host) return -1;
        if (!a.is_host && b.is_host) return 1;
        return (a.joined_at || 0) - (b.joined_at || 0);
      });

      const mappedSeats = activeList.map((p, idx) => ({
        user_id: p.user_id,
        nickname: p.nickname,
        seat_number: idx + 1,
        is_anonymous: p.is_anonymous ?? true,
        is_host: currentRoomRef.current?.host_id === p.user_id
      }));

      setPlayers(mappedSeats);
    });

    channel.on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'rooms',
      filter: `id=eq.${currentRoom.id}`
    }, (payload) => {
      if (isLeavingRef.current) return;
      if (payload.new) {
        setCurrentRoom((prev) => {
          const prevVersion = prev?.game_state?.version;
          const nextVersion = payload.new?.game_state?.version;
          if (typeof prevVersion === 'number' && typeof nextVersion === 'number') {
            if (nextVersion < prevVersion) return prev;
            if (
              nextVersion === prevVersion
              && JSON.stringify(payload.new.game_state) !== JSON.stringify(prev.game_state)
            ) {
              return prev;
            }
          }
          return payload.new;
        });
      }
    });

    channel.on('postgres_changes', {
      event: 'DELETE',
      schema: 'public',
      table: 'rooms',
      filter: `id=eq.${currentRoom.id}`
    }, () => {
      if (isLeavingRef.current) return;
      alert(t('app.alert.tableClosed'));
      saveSession('active_game_session', null);
      setCurrentRoom(null);
      setUserRole(null);
      setPlayers([]);
    });

    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({
          user_id: userId,
          nickname: nickname || 'Player',
          is_host: currentRoom.host_id === userId,
          is_anonymous: isAnonymous,
          joined_at: Date.now()
        });
        syncLatestRoom(currentRoom.id);
      }
    });

    return () => {
      channel.unsubscribe();
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [currentRoom?.id, userId]);

  // 2a. Foreground Recovery: Sync room state when tab becomes visible or window gains focus
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const handleForeground = () => {
      if (currentRoomRef.current?.id) {
        syncLatestRoom(currentRoomRef.current.id);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleForeground();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleForeground);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleForeground);
    };
  }, []);

  // 2b. Active-Match Safety Watchdog: Poll every 4s during active gameplay as fallback
  useEffect(() => {
    if (!currentRoom?.id || currentRoom.status !== 'playing') return;

    const watchdogInterval = setInterval(() => {
      syncLatestRoom(currentRoom.id);
    }, 4000);

    return () => clearInterval(watchdogInterval);
  }, [currentRoom?.id, currentRoom?.status]);

  // 3. Automated Round Transition Countdown (Configurable: 5-15s or Manual)
  useEffect(() => {
    if (currentRoom?.game_state?.phase !== 'scoring' || trickHold) {
      setRoundCountdown(null);
      return;
    }
    if (isTablePaused(currentRoom?.game_state)) {
      setRoundCountdown(null);
      return;
    }

    const config = currentRoom.game_state.config || { requireManualNextRound: false, nextRoundDelaySeconds: 5 };
    if (config.requireManualNextRound) {
      setRoundCountdown(null);
      return;
    }

    let seconds = Math.min(Math.max(config.nextRoundDelaySeconds || 5, 1), 15);
    setRoundCountdown(seconds);

    const timer = setInterval(() => {
      seconds -= 1;
      setRoundCountdown(seconds);
      if (seconds <= 0) {
        clearInterval(timer);
        if (currentRoom.host_id === userId) {
          if (currentRoom.game_state.roundNumber >= currentRoom.game_state.totalRounds) {
            handleEndGame();
          } else {
            handleNextRound();
          }
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [currentRoom?.game_state?.phase, currentRoom?.game_state?.roundNumber, currentRoom?.game_state?.pause?.active, currentRoom?.game_state?.pause?.bySeat]);

  // Trick hold timer for completed tricks
  useEffect(() => {
    if (currentRoom?.game_state?.lastTrickResult?.cards?.length) {
      setTrickHold(true);
      setSelectedCardIdx(null);
      const timer = setTimeout(() => {
        setTrickHold(false);
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [currentRoom?.game_state?.lastTrickResult?.cards]);

  // Reset selection whenever active turn or phase changes
  useEffect(() => {
    setSelectedCardIdx(null);
  }, [currentRoom?.game_state?.activeSeat, currentRoom?.game_state?.phase]);

  // Sync mute state with soundManager
  useEffect(() => {
    soundManager.setMuted(isSoundMuted);
  }, [isSoundMuted]);

  // Play "your turn" sound when it becomes the player's turn
  const prevActiveSeat = useRef(null);
  useEffect(() => {
    if (!currentRoom?.game_state || !userId) return;
    const gs = currentRoom.game_state;
    const mySeat = getPlayerSeat(gs, userId);
    if (gs.activeSeat === mySeat && prevActiveSeat.current !== mySeat && (gs.phase === 'bidding' || gs.phase === 'trick')) {
      soundManager.playYourTurn();
    }
    prevActiveSeat.current = gs.activeSeat;
  }, [currentRoom?.game_state?.activeSeat, currentRoom?.game_state?.phase, userId, players]);

  // ── Member auth ────────────────────────────────────────────────────────
  // Two tiers only: Guest = anonymous session, Member = any non-anonymous user.
  // There is no host invite gate; `!isAnonymous` is sufficient to host.

  const handleMemberSignIn = async (email, password) => {
    const cleanEmail = (email || '').trim();
    if (!cleanEmail || !password) {
      return { ok: false, error: t('app.err.emailPassword') };
    }
    setLoading(true);
    setStatusBanner(null);
    setSessionClaimed(false);
    getOrCreateClientSessionId(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) throw error;
      if (!data?.user) throw new Error(t('app.err.signinNoUser'));
      await applyAuthenticatedUser(data.user, { claimSession: true, forceNewSession: false });
      return { ok: true, email: data.user.email || cleanEmail };
    } catch (err) {
      return { ok: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const handleMemberSignUp = async (email, password, displayNickname) => {
    const cleanEmail = (email || '').trim();
    const cleanNickname = (displayNickname || '').trim();
    if (!cleanEmail || !password || !cleanNickname) {
      return { ok: false, error: t('app.err.signupFields') };
    }
    if (password.length < 6) {
      return { ok: false, error: t('app.err.passwordLength') };
    }
    setLoading(true);
    setStatusBanner(null);
    setSessionClaimed(false);
    getOrCreateClientSessionId(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
          data: { nickname: cleanNickname },
        },
      });
      if (error) throw error;

      if (data?.session && data?.user) {
        // Confirm email = OFF: the account is live immediately.
        await ensureProfile(data.user, cleanNickname);
        await applyAuthenticatedUser(data.user, { claimSession: true, forceNewSession: false });
        return { ok: true, email: data.user.email || cleanEmail };
      }

      // Confirm email = ON: no session until the link is clicked.
      setStatusBanner({ type: 'success', message: t('app.ok.verifySent') });
      return { ok: false, needsVerification: true, email: cleanEmail };
    } catch (err) {
      return { ok: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const handleMemberSignOut = async () => {
    if (currentRoom) {
      return { ok: false, error: 'Leave the table before signing out.' };
    }
    setLoading(true);
    try {
      setSessionClaimed(false);
      clearClientSessionId();
      await supabase.auth.signOut();
      setAuthenticatedEmail('');
      setIsAnonymous(true);
      setAuthUser(null);
      setStatusBanner(null);
      const { data: anon } = await supabase.auth.signInAnonymously();
      if (anon?.user) {
        setUserId(anon.user.id);
        setAuthUser(anon.user);
      }
      return { ok: true };
    } catch (err) {
      setStatusBanner({ type: 'error', message: err.message });
      return { ok: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateNickname = async (nextNickname) => {
    const clean = (nextNickname || '').trim();
    if (!clean) return { ok: false, error: t('account.error.nickname') };

    const uid = authUser?.id || userId;
    if (!uid) return { ok: false, error: t('app.err.signinNoUser') };

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.updateUser({
        data: { nickname: clean },
      });
      if (error) throw error;

      const { error: profileErr } = await supabase
        .from('profiles')
        .upsert({ id: uid, nickname: clean }, { onConflict: 'id' });
      if (profileErr) throw profileErr;

      setNickname(clean);
      setAuthUser((prev) => (
        data?.user
        || (prev ? { ...prev, user_metadata: { ...prev.user_metadata, nickname: clean } } : prev)
      ));
      return { ok: true, message: t('account.saved') };
    } catch (err) {
      return { ok: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (newPassword) => {
    if ((newPassword || '').length < 6) {
      return { ok: false, error: t('account.error.short') };
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      return { ok: true, message: t('account.passwordUpdated') };
    } catch (err) {
      return { ok: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const handleMemberResendVerification = async (email) => {
    const cleanEmail = (email || '').trim();
    if (!cleanEmail) return { ok: false, error: t('app.err.emailFirst') };
    setLoading(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: cleanEmail,
        options: { emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined },
      });
      if (error) throw error;
      return { ok: true, message: t('app.ok.verifyResent') };
    } catch (err) {
      return { ok: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const handleMemberForgotPassword = async (email) => {
    const cleanEmail = (email || '').trim();
    if (!cleanEmail) return { ok: false, error: t('app.err.emailFirst') };
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      });
      if (error) throw error;
      return { ok: true, message: t('app.ok.resetSent') };
    } catch (err) {
      return { ok: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };
    
    
    
    

      

      




  // 5. Host Creates Game Table
  const handleCreateRoom = async () => {
    isLeavingRef.current = false;
    if (isAnonymous || !authUser || authUser.is_anonymous) {
      setErrorLog(t('app.err.hostMemberOnly'));
      return;
    }
    if (roomPasscode.length !== 4 || isNaN(roomPasscode)) {
      setErrorLog(t('app.err.passcodeFormat'));
      return;
    }

    const hostDisplayName =
      nickname.trim()
      || (authUser?.user_metadata?.nickname || '').trim()
      || (authenticatedEmail ? authenticatedEmail.split('@')[0] : '')
      || 'Host';

    // Guarantee the profiles FK exists before create_quick_room inserts seats.
    await ensureProfile(
      {
        id: userId,
        email: authenticatedEmail,
        user_metadata: { nickname: hostDisplayName },
      },
      hostDisplayName,
    );

    setNickname(hostDisplayName);

    await runWithLoading(async () => {
      const effectiveMaxPlayers = selectedGameType === 'forty_scores' ? 4 : parseInt(maxPlayers, 10);
      const { data: room, error } = await supabase.rpc('create_quick_room', {
        p_host_id: userId,
        p_nickname: hostDisplayName,
        p_passcode: roomPasscode.trim(),
        p_max_players: effectiveMaxPlayers,
        p_round_mode: selectedGameType === 'forty_scores' ? 'mountain' : roundMode,
      });

      if (error) throw error;

      let lobbyGameState = null;
      if (selectedGameType === 'forty_scores') {
        lobbyGameState = {
          teamMode,
          seatAssignments: { [userId]: 1 },
          config: { requireAllReady },
        };
        const { error: typeErr } = await supabase
          .from('rooms')
          .update({ game_type: 'forty_scores', game_state: lobbyGameState })
          .eq('id', room.id);
        if (typeErr) throw typeErr;
      }

      saveSession('active_game_session', {
        roomId: room.id,
        nickname: hostDisplayName,
        role: 'host'
      });

      setCurrentRoom({
        ...room,
        game_type: selectedGameType,
        max_players: effectiveMaxPlayers,
        ...(lobbyGameState ? { game_state: lobbyGameState } : {}),
      });
    });
  };

  const handleUpdateSeatAssignments = async (nextAssignments) => {
    if (!currentRoom?.id || currentRoom.game_type !== 'forty_scores') return;
    if (currentRoom.status !== 'lobby') return;
    const nextGameState = {
      ...(currentRoom.game_state || {}),
      teamMode: currentRoom.game_state?.teamMode || teamMode,
      seatAssignments: nextAssignments,
    };
    setCurrentRoom((prev) => (prev ? { ...prev, game_state: nextGameState } : prev));
    const { error } = await supabase
      .from('rooms')
      .update({ game_state: nextGameState })
      .eq('id', currentRoom.id);
    if (error) setErrorLog(error.message);
  };

  const handleFortyScoresCommit = async (nextState, mutator = null, baseVersion = null) => {
    if (!currentRoom?.id || !nextState) return { ok: false, error: 'no room' };
    const roomId = currentRoom.id;
    let expectedVersion = baseVersion ?? (
      typeof nextState.version === 'number' ? nextState.version - 1 : null
    );
    let candidate = nextState;

    setCurrentRoom((prev) => (prev ? { ...prev, game_state: candidate } : prev));

    const casWrite = async (state, version) => {
      let query = supabase
        .from('rooms')
        .update({ game_state: state })
        .eq('id', roomId);
      if (version != null) query = query.eq('game_state->>version', String(version));
      return query.select('id, game_state');
    };

    // Initial attempt + up to 3 rebase retries. A 400 ms deal tick can win the
    // race, but the player's action is re-applied to the latest state.
    for (let attempt = 0; attempt <= 3; attempt += 1) {
      const { data, error } = await casWrite(candidate, expectedVersion);
      if (error) {
        setErrorLog(error.message);
        return { ok: false, error: error.message };
      }

      if (data && data.length > 0) return { ok: true };

      if (attempt === 3 || !mutator) {
        return { ok: false, error: 'state changed' };
      }

      const { data: latest, error: fetchErr } = await supabase
        .from('rooms')
        .select('id, game_state')
        .eq('id', roomId)
        .maybeSingle();
      if (fetchErr || !latest?.game_state) {
        return { ok: false, error: fetchErr?.message || 'state changed' };
      }

      setCurrentRoom((prev) => (prev ? { ...prev, game_state: latest.game_state } : prev));

      const rebased = JSON.parse(JSON.stringify(latest.game_state));
      try {
        candidate = mutator(rebased) || rebased;
      } catch {
        return { ok: false, error: 'state changed' };
      }

      expectedVersion = latest.game_state.version;
      setCurrentRoom((prev) => (prev ? { ...prev, game_state: candidate } : prev));
    }

    return { ok: false, error: 'state changed' };
  };

  const handlePauseTable = async () => {
    if (!currentRoom?.game_state) return { ok: false };
    const me = (players || []).find((p) => p.user_id === userId)
      || (currentRoom.game_state.players || []).find((p) => p.user_id === userId);
    if (!me) return { ok: false, error: 'no seat' };

    const seat = Number(me.seat_number);
    const message = t('pause.message');
    const next = JSON.parse(JSON.stringify(currentRoom.game_state));
    try {
      pauseTable(next, seat, me.nickname || nickname, message);
    } catch (err) {
      return { ok: false, error: err.message };
    }

    return handleFortyScoresCommit(
      next,
      (state) => pauseTable(state, seat, me.nickname || nickname, message),
    );
  };

  const handleResumeTable = async () => {
    if (!currentRoom?.game_state) return { ok: false };
    const next = JSON.parse(JSON.stringify(currentRoom.game_state));
    try {
      resumeTable(next);
    } catch (err) {
      return { ok: false, error: err.message };
    }
    return handleFortyScoresCommit(next, (state) => resumeTable(state));
  };

  // 6. Invitee Joins Game Table
  const handleJoinRoom = async () => {
    isLeavingRef.current = false;
    if (!nickname.trim()) {
      setErrorLog(t('app.err.guestNickname'));
      return;
    }
    const cleanCode = joinRoomCode.trim();
    if (!cleanCode || !joinPasscode.trim()) {
      setErrorLog(t('app.err.joinFields'));
      return;
    }
    if (!/^\d{4,10}$/.test(cleanCode)) {
      setErrorLog(t('app.err.joinCodeFormat'));
      return;
    }

    await runWithLoading(async () => {
      // Ensure a live authenticated JWT exists (RLS on rooms requires role `authenticated`).
      let effectiveUserId = userId;
      const { data: sessionData } = await supabase.auth.getSession();
      const liveSessionUser = sessionData?.session?.user || null;
      if (liveSessionUser?.id) {
        effectiveUserId = liveSessionUser.id;
        if (effectiveUserId !== userId) {
          setUserId(effectiveUserId);
          setAuthUser(liveSessionUser);
          setIsAnonymous(liveSessionUser.is_anonymous ?? true);
        }
      } else {
        const { data: anon, error: anonErr } = await supabase.auth.signInAnonymously();
        if (anonErr) throw anonErr;
        effectiveUserId = anon?.user?.id || null;
        if (effectiveUserId) {
          setUserId(effectiveUserId);
          setAuthUser(anon.user);
          setIsAnonymous(true);
          setAuthenticatedEmail('');
        }
      }
      if (!effectiveUserId) {
        throw new Error(t('app.err.sessionInit', { message: 'no user session' }));
      }

      const { data: room, error: roomError } = await supabase
        .from('rooms')
        .select('*')
        .eq('id', cleanCode)
        .maybeSingle();

      if (roomError) {
        console.warn('Room lookup error:', roomError.message);
        throw new Error(roomError.message);
      }
      if (!room) {
        throw new Error(t('app.err.roomMissing', { code: cleanCode }));
      }

      if (room.passcode !== joinPasscode.trim()) {
        throw new Error(t('app.err.passcodeIncorrect'));
      }

      await supabase
        .from('profiles')
        .upsert(
          { id: effectiveUserId, nickname: nickname.trim() || 'Player' },
          { onConflict: 'id' },
        );

      if (room.status === 'playing') {
        const gsPlayers = Array.isArray(room.game_state?.players) ? room.game_state.players : [];
        let matchedPlayer = gsPlayers.find((p) => p.user_id === effectiveUserId);

        if (!matchedPlayer) {
          const cleanNick = nickname.trim().toLowerCase();
          const nickMatches = gsPlayers.filter(
            (p) => (p.nickname || '').trim().toLowerCase() === cleanNick,
          );
          if (nickMatches.length === 1) {
            matchedPlayer = nickMatches[0];
          }
        }

        if (!matchedPlayer) {
          throw new Error(t('app.err.roomStarted'));
        }

        let updatedRoom = room;
        const oldUserId = matchedPlayer.user_id;

        if (oldUserId && oldUserId !== effectiveUserId) {
          const remapMap = (obj) => {
            if (!obj || typeof obj !== 'object' || !Object.prototype.hasOwnProperty.call(obj, oldUserId)) {
              return obj;
            }
            const next = { ...obj, [effectiveUserId]: obj[oldUserId] };
            delete next[oldUserId];
            return next;
          };

          const prevGs = room.game_state || {};
          const nextGs = {
            ...prevGs,
            players: gsPlayers.map((p) => (p.user_id === oldUserId ? { ...p, user_id: effectiveUserId } : p)),
            seatAssignments: remapMap(prevGs.seatAssignments),
            allowedPlayerIds: Array.isArray(prevGs.allowedPlayerIds)
              ? prevGs.allowedPlayerIds.map((id) => (id === oldUserId ? effectiveUserId : id))
              : prevGs.allowedPlayerIds,
            hands: remapMap(prevGs.hands),
            bids: remapMap(prevGs.bids),
            tricksWon: remapMap(prevGs.tricksWon),
            roundScores: remapMap(prevGs.roundScores),
            cumulativeScores: remapMap(prevGs.cumulativeScores),
            trick: Array.isArray(prevGs.trick)
              ? prevGs.trick.map((entry) => (entry.user_id === oldUserId ? { ...entry, user_id: effectiveUserId } : entry))
              : prevGs.trick,
            lastTrickResult: prevGs.lastTrickResult?.winnerId === oldUserId
              ? { ...prevGs.lastTrickResult, winnerId: effectiveUserId }
              : prevGs.lastTrickResult,
            scoreHistory: Array.isArray(prevGs.scoreHistory)
              ? prevGs.scoreHistory.map((rec) => ({
                  ...rec,
                  bids: remapMap(rec.bids),
                  tricksWon: remapMap(rec.tricksWon),
                  roundScores: remapMap(rec.roundScores),
                  cumulativeScores: remapMap(rec.cumulativeScores),
                }))
              : prevGs.scoreHistory,
          };
          if (typeof prevGs.version === 'number') {
            nextGs.version = prevGs.version + 1;
          }

          const roomPatch = { game_state: nextGs };
          if (room.host_id === oldUserId) {
            roomPatch.host_id = effectiveUserId;
          }

          const { error: roomUpdateErr } = await supabase
            .from('rooms')
            .update(roomPatch)
            .eq('id', room.id);
          if (roomUpdateErr) throw roomUpdateErr;

          await supabase
            .from('room_players')
            .delete()
            .eq('room_id', room.id)
            .eq('user_id', oldUserId);

          updatedRoom = { ...room, ...roomPatch };
        }

        if (Number.isInteger(matchedPlayer.seat_number)) {
          await supabase
            .from('room_players')
            .upsert(
              {
                room_id: updatedRoom.id,
                user_id: effectiveUserId,
                seat_number: matchedPlayer.seat_number,
                status: 'active',
              },
              { onConflict: 'room_id,user_id' },
            );
        }

        const restoredRole = updatedRoom.host_id === effectiveUserId ? 'host' : 'guest';
        const restoredNick = matchedPlayer.nickname || nickname.trim();
        saveSession('active_game_session', {
          roomId: updatedRoom.id,
          nickname: restoredNick,
          role: restoredRole,
        });

        setPlayers(updatedRoom.game_state?.players || []);
        setUserRole(restoredRole);
        setCurrentRoom(updatedRoom);
        setPendingInviteCode(null);
        return;
      }

      if (room.status !== 'lobby') {
        throw new Error(t('app.err.roomStarted'));
      }

      let allowedPlayerIds = room.game_state?.allowedPlayerIds;
      if (room.saved_game_id && (!Array.isArray(allowedPlayerIds) || allowedPlayerIds.length === 0)) {
        const { data: savedRow } = await supabase
          .from('saved_games')
          .select('player_ids, game_state')
          .eq('id', room.saved_game_id)
          .maybeSingle();
        allowedPlayerIds = savedRow?.player_ids
          || (savedRow?.game_state?.players || []).map((p) => p.user_id)
          || [];
        if (!room.game_state?.seatAssignments && (savedRow?.game_state?.players || []).length) {
          room.game_state = {
            ...(room.game_state || {}),
            seatAssignments: Object.fromEntries(
              savedRow.game_state.players
                .filter((p) => p.user_id && Number.isInteger(p.seat_number))
                .map((p) => [p.user_id, p.seat_number]),
            ),
          };
        }
      }

      const savedGameLocked = Boolean(room.saved_game_id)
        || (Array.isArray(allowedPlayerIds) && allowedPlayerIds.length > 0);
      if (savedGameLocked) {
        if (!Array.isArray(allowedPlayerIds) || !allowedPlayerIds.includes(effectiveUserId)) {
          throw new Error(t('lobby.err.savedPlayersOnly'));
        }

        const originalSeat = room.game_state?.seatAssignments?.[effectiveUserId];
        if (Number.isInteger(originalSeat)) {
          const { error: seatErr } = await supabase
            .from('room_players')
            .upsert(
              {
                room_id: room.id,
                user_id: effectiveUserId,
                seat_number: originalSeat,
                status: 'active',
              },
              { onConflict: 'room_id,user_id' },
            );
          if (seatErr) console.warn('Saved-game auto-seat failed:', seatErr.message);
        }
      }

      const lobbyRole = room.host_id === effectiveUserId ? 'host' : 'guest';
      saveSession('active_game_session', {
        roomId: room.id,
        nickname: nickname.trim(),
        role: lobbyRole,
      });

      setUserRole(lobbyRole);
      setCurrentRoom(room);
      setPendingInviteCode(null);
    });
  };

  // 7. Leave Table Handler
  const handleLeaveTable = async () => {
    isLeavingRef.current = true;
    const isHost = currentRoom && currentRoom.host_id === userId;
    const roomId = currentRoom?.id;
    const roomStatus = currentRoom?.status;
    
    saveSession('active_game_session', null);
    
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('active_game_session');
    }
    
    if (typeof window !== 'undefined' && window.history && window.location) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    
    if (channelRef.current) {
      await channelRef.current.untrack();
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    
    setCurrentRoom(null);
    setPlayers([]);
    setOnlineUserIds([]);
    setHostOfflineReady(false);
    setUserRole(null);
    setLoading(false);

    try {
      // Only delete the room if the Host leaves while still in the lobby.
      // Mid-game ('playing'), keep the room alive so the Host can rejoin or a teammate can take over.
      if (isHost && roomId && roomStatus === 'lobby') {
        await supabase.from('rooms').delete().eq('id', roomId);
      } else if (roomId && userId) {
        await supabase.from('room_players').delete().eq('room_id', roomId).eq('user_id', userId);
      }
    } catch (err) {
      console.error('Cleanup error during leave:', err);
    }
  };

  // Detect if Host is offline for >10s during an active match
  useEffect(() => {
    if (currentRoom?.status !== 'playing' || !currentRoom?.host_id || currentRoom.host_id === userId) {
      setHostOfflineReady(false);
      return undefined;
    }
    if (onlineUserIds.length === 0 || onlineUserIds.includes(currentRoom.host_id)) {
      setHostOfflineReady(false);
      return undefined;
    }
    const timer = setTimeout(() => setHostOfflineReady(true), 10000);
    return () => clearTimeout(timer);
  }, [currentRoom?.id, currentRoom?.status, currentRoom?.host_id, onlineUserIds, userId]);

  const canTakeOverHost = (() => {
    if (!hostOfflineReady || currentRoom?.status !== 'playing' || !userId || currentRoom.host_id === userId) {
      return false;
    }
    const roster = Array.isArray(currentRoom.game_state?.players) && currentRoom.game_state.players.length
      ? currentRoom.game_state.players
      : players;
    const onlineSet = new Set(onlineUserIds);
    const onlineCandidates = roster
      .filter((p) => p?.user_id && p.user_id !== currentRoom.host_id && onlineSet.has(p.user_id))
      .sort((a, b) => (a.seat_number || 99) - (b.seat_number || 99));

    if (onlineCandidates.length === 0) return false;

    if (currentRoom.game_type === 'forty_scores') {
      const hostPlayer = roster.find((p) => p.user_id === currentRoom.host_id);
      if (hostPlayer?.seat_number) {
        const partnerSeatNum = ((hostPlayer.seat_number - 1 + 2) % 4) + 1;
        const partner = onlineCandidates.find((p) => p.seat_number === partnerSeatNum);
        if (partner) return partner.user_id === userId;
      }
    }

    const memberCandidate = onlineCandidates.find((p) => p.is_anonymous === false);
    const chosen = memberCandidate || onlineCandidates[0];
    return chosen?.user_id === userId;
  })();

  const handleTakeOverHost = async () => {
    if (!currentRoom?.id || !userId) return;
    setLoading(true);
    setErrorLog('');
    try {
      const { data, error } = await supabase.rpc('transfer_room_host', {
        p_room_id: currentRoom.id,
        p_new_host_id: userId,
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (row && row.success === false) {
        throw new Error(t('host.takeOverFailed'));
      }

      setCurrentRoom((prev) => (prev ? { ...prev, host_id: userId } : prev));
      setUserRole('host');
      setHostOfflineReady(false);
      saveSession('active_game_session', {
        roomId: currentRoom.id,
        nickname: nickname.trim() || 'Host',
        role: 'host',
      });
      if (channelRef.current) {
        await channelRef.current.track({
          user_id: userId,
          nickname: nickname || 'Player',
          is_host: true,
          is_anonymous: isAnonymous,
          joined_at: Date.now(),
        });
      }
    } catch (err) {
      setErrorLog(err?.message || t('host.takeOverFailed'));
    } finally {
      setLoading(false);
    }
  };

  // 8. Share Link Generator
  const copyInviteLink = () => {
    const inviteUrl = `${window.location?.origin || 'http://localhost:8081'}/?room=${currentRoom.id}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(inviteUrl);
      alert(t('app.alert.inviteCopied', { url: inviteUrl }));
    } else {
      Alert.alert(t('app.alert.inviteTitle'), inviteUrl);
    }
  };

// 9. Host Action: Start Game Session (Randomize Round 1 Lead)
  const handleStartGame = async () => {
    if (currentRoom?.saved_game_id && !resumedSavedGame) {
      setErrorLog(t('app.err.savedStillLoading'));
      return;
    }

    if (currentRoom?.saved_game_id && resumedSavedGame) {
      const expectedIds = resumedSavedGame.player_ids || [];
      const everyoneSeated =
        expectedIds.length > 0 &&
        expectedIds.every(pid => players.some(p => p.user_id === pid));
      if (!everyoneSeated) {
        setErrorLog(t('app.err.notAllSeated'));
        return;
      }
      setLoading(true);
      setErrorLog('');
      try {
        // Restore the original seats — never re-assign from Presence order.
        const savedPlayers = resumedSavedGame.game_state?.players || [];
        const rows = savedPlayers.map(p => ({
          room_id: currentRoom.id,
          user_id: p.user_id,
          seat_number: p.seat_number,
          status: 'active',
        }));

        await supabase.from('room_players').delete().eq('room_id', currentRoom.id);
        const { error: insertErr } = await supabase.from('room_players').insert(rows);
        if (insertErr) throw insertErr;

        const { error: updateErr } = await supabase
          .from('rooms')
          .update({ status: 'playing', game_state: resumedSavedGame.game_state })
          .eq('id', currentRoom.id);
        if (updateErr) throw updateErr;
        setCurrentRoom(prev => (prev ? { ...prev, status: 'playing', game_state: resumedSavedGame.game_state } : prev));
      } catch (err) {
        setErrorLog(err.message);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (currentRoom.game_type === 'forty_scores') {
      if (players.length !== 4) {
        setErrorLog(t('app.err.fortyNeedsFour'));
        return;
      }
      setLoading(true);
      setErrorLog('');
      try {
        const activeTeamMode = currentRoom.game_state?.teamMode || teamMode || 'assigned';
        let seatedPlayers;

        if (activeTeamMode === 'random') {
          const shuffled = [...players];
          for (let i = shuffled.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
          }
          seatedPlayers = shuffled.map((p, idx) => ({ ...p, seat_number: idx + 1 }));
        } else {
          const assignments = currentRoom.game_state?.seatAssignments || {};
          const slots = [null, null, null, null];
          const used = new Set();
          players.forEach((p) => {
            const seat = assignments[p.user_id];
            if (Number.isInteger(seat) && seat >= 1 && seat <= 4 && !slots[seat - 1]) {
              slots[seat - 1] = p;
              used.add(p.user_id);
            }
          });
          players.forEach((p) => {
            if (used.has(p.user_id)) return;
            const open = slots.findIndex((slot) => slot === null);
            if (open !== -1) {
              slots[open] = p;
              used.add(p.user_id);
            }
          });
          seatedPlayers = slots
            .map((p, idx) => (p ? { ...p, seat_number: idx + 1 } : null))
            .filter(Boolean);
        }

        const dealerSeat = Math.floor(Math.random() * 4) + 1;
        const fortyState = startFortyHand(
          createFortyMatch({ dealerSeat }),
          { dealerSeat, isOpenBanker: true },
        );
        fortyState.config = {
          requireAllReady: currentRoom.game_state?.config?.requireAllReady ?? requireAllReady,
        };
        fortyState.players = seatedPlayers.map((p) => ({
          ...p,
          is_anonymous: p.is_anonymous ?? true,
        }));

        const playerRows = seatedPlayers.map((p) => ({
          room_id: currentRoom.id,
          user_id: p.user_id,
          seat_number: p.seat_number,
          status: 'active',
        }));

        await supabase.from('room_players').delete().eq('room_id', currentRoom.id);
        const { error: insertErr } = await supabase.from('room_players').insert(playerRows);
        if (insertErr) throw insertErr;

        const { error: updateErr } = await supabase
          .from('rooms')
          .update({ status: 'playing', game_state: fortyState })
          .eq('id', currentRoom.id);
        if (updateErr) throw updateErr;

        setCurrentRoom((prev) => (prev
          ? { ...prev, status: 'playing', game_state: fortyState }
          : prev));
      } catch (err) {
        setErrorLog(err.message);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (players.length < currentRoom.max_players) return;
    setLoading(true);
    setErrorLog('');
    try {
      const effectiveMode = (currentRoom.round_mode || 'mountain').toLowerCase();
      const maxCards = getMaxCardsPerPlayer(players);
      // const totalRounds = 2; // TEST OVERRIDE: Cap match at 2 rounds
      const totalRounds = getTotalRounds(effectiveMode, maxCards);
      const cardsDealt = getRoundCardsCount(effectiveMode, 1, maxCards);
      const dealResult = dealRound(players, cardsDealt);

      const handsByUserId = {};
      players.forEach((p, idx) => {
        handsByUserId[p.user_id] = dealResult.hands[idx];
      });

      // Randomized die roll for Round 1 opening lead
      const randomInitiativeSeat = Math.floor(Math.random() * players.length) + 1;

      const initialGameState = {
        roundNumber: 1,
        totalRounds,
        mode: effectiveMode,
        cardsDealt,
        maxCards,
        players: players.map(p => ({ ...p, is_anonymous: p.is_anonymous ?? true })),
        initiativeSeat: randomInitiativeSeat,
        activeSeat: randomInitiativeSeat,
        trumpCard: dealResult.trumpCard,
        isNoTrump: dealResult.isNoTrump,
        hands: handsByUserId,
        bids: {},
        trick: [],
        tricksWon: {},
        lastTrickResult: null,
        roundScores: {},
        cumulativeScores: {},
        scoreHistory: [],
        phase: 'bidding',
        config: {
          requireManualNextRound: false,
          nextRoundDelaySeconds: 5
        }
      };

      const playerRows = players.map(p => ({
        room_id: currentRoom.id,
        user_id: p.user_id,
        seat_number: p.seat_number,
        status: 'active'
      }));

      await supabase.from('room_players').delete().eq('room_id', currentRoom.id);
      const { error: insertErr } = await supabase.from('room_players').insert(playerRows);
      if (insertErr) throw insertErr;

      const { error: updateErr } = await supabase
        .from('rooms')
        .update({ status: 'playing', game_state: initialGameState })
        .eq('id', currentRoom.id);

      if (updateErr) throw updateErr;
      setCurrentRoom(prev => (prev ? { ...prev, status: 'playing', game_state: initialGameState } : prev));
    } catch (err) {
      setErrorLog(err.message);
    } finally {
      setLoading(false);
    }
  };
  
  // Persist the live match through the hardened RPC.
  const handleSaveGame = async () => {
    const gsNow = currentRoom?.game_state;
    if (!currentRoom?.id || !gsNow) return { ok: false, error: t('app.err.noMatchToSave') };
    if (!canSaveGame) {
      return { ok: false, error: t('app.err.saveMembersOnly') };
    }
    setLoading(true);
    try {
      const { data: savedGameId, error } = await supabase.rpc('save_game_snapshot', {
        p_room_id: currentRoom.id,
        p_title: isFortyScoresRoom
          ? `${t('games.forty_scores')} • Team A ${gsNow.teams.A.level} vs Team B ${gsNow.teams.B.level}`
          : `${activeGameConfig.label} • R${gsNow.roundNumber}/${gsNow.totalRounds}`,
        p_game_type: activeGameConfig.id,
        p_player_ids: gsNow.players.map(p => p.user_id),
        p_game_state: { ...gsNow, pause: null },
        p_saved_game_id: currentRoom.saved_game_id || null,
      });
      if (error) throw error;
      setCurrentRoom(prev => (prev ? { ...prev, saved_game_id: savedGameId } : prev));
      return { ok: true, savedGameId };
    } catch (err) {
      return { ok: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSavedGame = async (savedGame) => {
    if (!savedGame?.id) return { ok: false };
    setLoading(true);
    try {
      const { error } = await supabase.from('saved_games').delete().eq('id', savedGame.id);
      if (error) throw error;
      setSavedGames(prev => prev.filter(g => g.id !== savedGame.id));
      setStatusBanner({ type: 'success', message: t('app.ok.savedDeleted') });
      return { ok: true };
    } catch (err) {
      setStatusBanner({ type: 'error', message: err.message });
      return { ok: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const handleResumeSavedGame = async (savedGame, customPasscode = '') => {
    if (isAnonymous || !authUser || authUser.is_anonymous) {
      setStatusBanner({ type: 'error', message: t('app.err.hostMemberOnly') });
      return;
    }
    if (!savedGame?.id) return;
    setLoading(true);
    setStatusBanner(null);
    try {
      const hostDisplayName =
        nickname.trim()
        || (authUser?.user_metadata?.nickname || '').trim()
        || (authenticatedEmail ? authenticatedEmail.split('@')[0] : '')
        || 'Host';

      // Guarantee the profiles FK exists before create_quick_room inserts seats.
      await ensureProfile(
        {
          id: userId,
          email: authenticatedEmail,
          user_metadata: { nickname: hostDisplayName },
        },
        hostDisplayName,
      );
      setNickname(hostDisplayName);

      const gsSaved = savedGame.game_state || {};
      const playerCount = (savedGame.player_ids || gsSaved.players || []).length || 4;
      const mode = gsSaved.mode || 'mountain';
      const cleanedCustom = String(customPasscode || '').trim();
      const passcode = /^\d{4}$/.test(cleanedCustom)
        ? cleanedCustom
        : /^\d{4}$/.test(roomPasscode)
          ? roomPasscode
          : String(Math.floor(1000 + Math.random() * 9000));

      const { data: room, error } = await supabase.rpc('create_quick_room', {
        p_host_id: userId,
        p_nickname: hostDisplayName,
        p_passcode: passcode,
        p_max_players: playerCount,
        p_round_mode: mode,
      });
      if (error) throw error;
      if (!room?.id) throw new Error('Failed to create resumed room.');

      const savedPlayers = gsSaved.players || [];
      const allowedPlayerIds = Array.from(new Set([
        ...(savedGame.player_ids || []),
        ...savedPlayers.map((p) => p.user_id),
      ].filter(Boolean)));
      const seatAssignments = Object.fromEntries(
        savedPlayers
          .filter((p) => p.user_id && Number.isInteger(p.seat_number))
          .map((p) => [p.user_id, p.seat_number]),
      );
      const lobbyGameState = {
        ...(savedGame.game_type === 'forty_scores' ? { teamMode: 'assigned' } : {}),
        allowedPlayerIds,
        seatAssignments,
        resume: true,
      };

      const linkPatch = {
        saved_game_id: savedGame.id,
        game_type: savedGame.game_type,
        game_state: lobbyGameState,
      };
      const { data: persistedRoom, error: linkErr } = await supabase
        .from('rooms')
        .update(linkPatch)
        .eq('id', room.id)
        .select('*')
        .single();
      if (linkErr) throw linkErr;

      setUserRole('host');
      setCurrentRoom({
        ...(persistedRoom || room),
        saved_game_id: savedGame.id,
        game_type: savedGame.game_type,
        passcode,
        game_state: lobbyGameState,
      });
      saveSession('active_game_session', {
        roomId: (persistedRoom || room).id,
        nickname: hostDisplayName,
        role: 'host',
      });
    } catch (err) {
      setStatusBanner({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  // 10. Bidding Submission
  const handlePlaceBid = async (bidValue) => {
    if (!currentRoom?.game_state) return;
    const gs = currentRoom.game_state;
    if (isSeatPaused(gs, gs.activeSeat)) return;
    const mySeat = getPlayerSeat(gs, userId);
    if (gs.phase !== 'bidding' || gs.activeSeat !== mySeat) return;

    soundManager.playBidPlace();

    await runWithLoading(async () => {
      const committedBids = Object.values(gs.bids || {});
      const isFinal = isFinalBidder(gs.players.length, committedBids.length);
      const forbidden = isFinal ? calculateForbiddenBid(gs.cardsDealt, committedBids) : -1;

      if (isFinal && bidValue === forbidden) {
        throw new Error(`Forbidden Bid! Total bids cannot equal ${gs.cardsDealt} cards.`);
      }

      const updatedBids = { ...(gs.bids || {}), [userId]: bidValue };
      const allBidsSubmitted = Object.keys(updatedBids).length === gs.players.length;

      let nextPhase = 'bidding';
      let nextActiveSeat = getNextSeat(gs.activeSeat, gs.players.length);

      if (allBidsSubmitted) {
        nextPhase = 'trick';
        nextActiveSeat = gs.initiativeSeat;
      }

      const updatedGameState = {
        ...gs,
        bids: updatedBids,
        activeSeat: nextActiveSeat,
        phase: nextPhase
      };

      const { error: updateErr } = await supabase
        .from('rooms')
        .update({ game_state: updatedGameState })
        .eq('id', currentRoom.id);

      if (updateErr) throw updateErr;
    });
  };

  // 11. Play Card & Resolve Trick / Scoring
  const handlePlayCard = async (cardIndex, playedCard) => {
    if (isSeatPaused(currentRoom?.game_state, currentRoom?.game_state?.activeSeat)) return;
    if (!currentRoom?.game_state || loading) return;
    const gs = currentRoom.game_state;
    const mySeat = getPlayerSeat(gs, userId);
    if (gs.phase !== 'trick' || String(gs.activeSeat) !== String(mySeat)) return;

    try {
      await runWithLoading(async () => {
        const myHand = gs.hands?.[userId] || [];
        const actualIndex = myHand.findIndex(
          c => c.suit === playedCard.suit && c.rank === playedCard.rank
        );
        if (actualIndex === -1) {
          throw new Error('Card not found in hand. State may be out of sync.');
        }

        const currentTrick = gs.trick || [];
        const leadCard = currentTrick.length > 0 ? currentTrick[0].card : null;

        if (!isValidPlay(myHand, playedCard, leadCard)) {
          throw new Error(`Invalid Play: You must follow the lead suit (${leadCard.suit})!`);
        }

        const updatedHand = myHand.filter((_, idx) => idx !== actualIndex);
        const updatedHands = { ...gs.hands, [userId]: updatedHand };
        const updatedTrick = [...currentTrick, { user_id: userId, card: playedCard }];
        
        let nextPhase = 'trick';
        let nextActiveSeat = getNextSeat(gs.activeSeat, gs.players.length);
        let updatedTricksWon = { ...(gs.tricksWon || {}) };
        let lastTrickResult = gs.lastTrickResult || null;
        let roundScores = gs.roundScores || {};
        let cumulativeScores = { ...(gs.cumulativeScores || {}) };
        let updatedScoreHistory = gs.scoreHistory || [];

        if (currentTrick.length === 0) {
          lastTrickResult = null;
        }

        if (updatedTrick.length === gs.players.length) {
          const winnerId = resolveTrickWinner(updatedTrick, gs.isNoTrump ? null : gs.trumpCard);
          const winnerSeat = getPlayerSeat(gs, winnerId);
          
          updatedTricksWon[winnerId] = (updatedTricksWon[winnerId] || 0) + 1;
          nextActiveSeat = winnerSeat;
          lastTrickResult = { winnerId, winnerSeat, cards: updatedTrick };

          soundManager.playTrickWin();

          const isRoundOver = gs.players.every(p => !updatedHands[p.user_id] || updatedHands[p.user_id].length === 0);
          if (isRoundOver) {
            nextPhase = 'scoring';
            roundScores = {};
            gs.players.forEach(p => {
              const bid = gs.bids?.[p.user_id] ?? 0;
              const won = updatedTricksWon[p.user_id] ?? 0;
              const pts = calculateRoundScore(bid, won);
              roundScores[p.user_id] = pts;
              cumulativeScores[p.user_id] = (cumulativeScores[p.user_id] || 0) + pts;
            });

            soundManager.playRoundComplete();

            const roundRecord = {
              roundNumber: gs.roundNumber,
              cardsDealt: gs.cardsDealt,
              bids: gs.bids,
              tricksWon: updatedTricksWon,
              roundScores: roundScores,
              cumulativeScores: cumulativeScores,
            };
            updatedScoreHistory = [...(gs.scoreHistory || []), roundRecord];
          }
        }

        const updatedGameState = {
          ...gs,
          hands: updatedHands,
          trick: updatedTrick.length === gs.players.length ? [] : updatedTrick,
          lastTrickResult,
          activeSeat: nextActiveSeat,
          tricksWon: updatedTricksWon,
          roundScores,
          cumulativeScores,
          scoreHistory: updatedScoreHistory,
          phase: nextPhase,
        };

        const { error: updateErr } = await supabase
          .from('rooms')
          .update({ game_state: updatedGameState })
          .eq('id', currentRoom.id);

        if (updateErr) throw updateErr;
      });
    } catch (err) {
      flyAnimY.setValue(0);
      flyAnimScale.setValue(1);
      setAnimatingCardIdx(null);
    }
  };

  // Transition match to Final Standings
  const handleEndGame = async () => {
    if (!currentRoom?.game_state || currentRoom.host_id !== userId) return;
    setLoading(true);
    try {
      const updatedGameState = {
        ...currentRoom.game_state,
        phase: 'game_over'
      };
      setCurrentRoom(prev => ({ ...prev, game_state: updatedGameState }));
      await supabase
        .from('rooms')
        .update({ game_state: updatedGameState })
        .eq('id', currentRoom.id);
    } catch (err) {
      setErrorLog(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Host resets table back to lobby for another game
  const handleResetToLobby = async () => {
    if (!currentRoom || currentRoom.host_id !== userId) return;
    setLoading(true);
    try {
      const { error } = await supabase
        .from('rooms')
        .update({ status: 'lobby', game_state: null })
        .eq('id', currentRoom.id);
      if (error) throw error;
    } catch (err) {
      setErrorLog(err.message);
    } finally {
      setLoading(false);
    }
  };

  // 12. Next Round Progression (Auto/Manual Handler)
  const handleNextRound = async () => {
    if (isTablePaused(currentRoom?.game_state)) return;
    if (!currentRoom?.game_state || currentRoom.host_id !== userId) return;
    const gs = currentRoom.game_state;

    if (gs.roundNumber >= gs.totalRounds) {
      handleEndGame();
      return;
    }
    if (gs.phase !== 'scoring') return;

    setLoading(true);
    setErrorLog('');
    try {
      const nextRoundNum = gs.roundNumber + 1;
      const effectiveMode = (gs.mode || currentRoom.round_mode || 'mountain').toLowerCase();
      const effectiveMaxCards = gs.maxCards || getMaxCardsPerPlayer(gs.players.length);
      const nextCardsCount = getRoundCardsCount(effectiveMode, nextRoundNum, effectiveMaxCards);
      const nextInitiativeSeat = gs.lastTrickResult?.winnerSeat || gs.initiativeSeat || 1;

      const dealResult = dealRound(gs.players.length, nextCardsCount);

      const nextHands = {};
      gs.players.forEach((p, idx) => {
        nextHands[p.user_id] = dealResult.hands[idx];
      });

      const nextGameState = {
        ...gs,
        roundNumber: nextRoundNum,
        cardsDealt: nextCardsCount,
        maxCards: effectiveMaxCards,
        mode: effectiveMode,
        initiativeSeat: nextInitiativeSeat,
        activeSeat: nextInitiativeSeat,
        trumpCard: dealResult.trumpCard,
        isNoTrump: dealResult.isNoTrump,
        hands: nextHands,
        bids: {},
        trick: [],
        tricksWon: {},
        lastTrickResult: null,
        roundScores: {},
        phase: 'bidding',
        config: gs.config || { requireManualNextRound: false, nextRoundDelaySeconds: 5 }
      };

      setCurrentRoom(prev => ({ ...prev, game_state: nextGameState }));

      const { error: updateErr } = await supabase
        .from('rooms')
        .update({ game_state: nextGameState })
        .eq('id', currentRoom.id);

      if (updateErr) throw updateErr;
    } catch (err) {
      console.error('handleNextRound error:', err);
      setErrorLog(err.message);
      if (typeof window !== 'undefined') {
        window.alert(t('app.alert.nextRound', { message: err.message }));
      }
    } finally {
      setLoading(false);
    }
  };

  const isFortyLandscapeActive = Boolean(
    currentRoom
    && currentRoom.status === 'playing'
    && currentRoom.game_type === 'forty_scores'
    && fortyLayoutMode === 'landscape',
  );

  // Paint html/body behind iOS safe-area insets so zero white strips appear.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const bg = isFortyLandscapeActive ? theme.landscapeFeltBg : theme.backdrop;
    document.documentElement.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
  }, [isFortyLandscapeActive, theme.landscapeFeltBg, theme.backdrop]);

  const rotateLandscape = Platform.OS === 'web' && windowHeight > windowWidth && windowWidth > 0;

  if (isFortyLandscapeActive) {
    const stageStyle = rotateLandscape
      ? {
          position: 'absolute',
          left: (windowWidth - windowHeight) / 2,
          top: (windowHeight - windowWidth) / 2,
          width: windowHeight,
          height: windowWidth,
          transform: [{ rotate: '90deg' }],
        }
      : styles.landscapeStage;

    return (
      <ErrorBoundary>
        <View style={[styles.landscapeFullBleed, { backgroundColor: theme.landscapeFeltBg }]}>
          <View style={stageStyle}>
            <FortyScoresBoard
              currentRoom={currentRoom}
              userId={userId}
              players={players}
              loading={loading}
              canSaveGame={canSaveGame}
              canTakeOverHost={canTakeOverHost}
              onTakeOverHost={handleTakeOverHost}
              isSoundMuted={isSoundMuted}
              setIsSoundMuted={setIsSoundMuted}
              onSaveGame={handleSaveGame}
              onCommit={handleFortyScoresCommit}
              onPauseGame={handlePauseTable}
              onResumeGame={handleResumeTable}
              onLeaveTable={handleLeaveTable}
              onExit={handleLeaveTable}
              layoutMode={fortyLayoutMode}
              onToggleLayout={toggleFortyLayoutMode}
            />
          </View>
        </View>
      </ErrorBoundary>
    );
  }

  const isEdgeToEdgePortraitActive = Boolean(
    currentRoom
    && currentRoom.status === 'playing'
    && (currentRoom.game_type !== 'forty_scores' || fortyLayoutMode === 'portrait'),
  );

  return (
    <ErrorBoundary>
    <ScrollView
      contentContainerStyle={[
        styles.container,
        { backgroundColor: theme.backdrop },
        isEdgeToEdgePortraitActive && { paddingHorizontal: 0, paddingVertical: 8 },
        Platform.OS === 'web' && (isEdgeToEdgePortraitActive ? {
          paddingTop: 'max(8px, var(--sai-top, 0px))',
          paddingRight: 'var(--sai-right, 0px)',
          paddingBottom: 'max(12px, var(--sai-bottom, 0px))',
          paddingLeft: 'var(--sai-left, 0px)',
        } : {
          paddingTop: 'max(20px, var(--sai-top, 0px))',
          paddingRight: 'max(20px, var(--sai-right, 0px))',
          paddingBottom: 'max(20px, var(--sai-bottom, 0px))',
          paddingLeft: 'max(20px, var(--sai-left, 0px))',
        }),
      ]}
      keyboardShouldPersistTaps="handled"
    >
      {updateAvailable && currentRoom?.status !== 'playing' && Platform.OS === 'web' ? (
        <TouchableOpacity
          style={[styles.updateBanner, { backgroundColor: theme.infoBg, borderColor: theme.infoBorder }]}
          onPress={() => { if (typeof window !== 'undefined') window.location.reload(); }}
        >
          <Text style={[styles.updateBannerText, { color: theme.infoText }]}>{t('app.updateReady')}</Text>
        </TouchableOpacity>
      ) : null}
      <IOSInstallTipBanner />
      {statusBanner ? (
        <Text style={[
          styles.errorText,
          { color: theme.dangerText },
          statusBanner.type === 'success' && { color: theme.successText },
          statusBanner.type === 'info' && { color: theme.accent }
        ]}>
          {statusBanner.type === 'error' ? '⚠️ ' : statusBanner.type === 'success' ? '✅ ' : 'ℹ️ '}
          {statusBanner.message}
        </Text>
      ) : null}
      {loading && <ActivityIndicator size="small" color={theme.accent} style={{ marginBottom: 10 }} />}

      <LobbyScreen
        userRole={userRole}
        setUserRole={setUserRole}
        statusBanner={statusBanner}
        setStatusBanner={setStatusBanner}
        errorLog={statusBanner?.message || ''}
        isAnonymous={isAnonymous}
        authReady={authReady}
        authenticatedEmail={authenticatedEmail}
        memberStats={memberStats}
        memberStatsById={memberStatsById}
        nickname={nickname}
        setNickname={setNickname}
        roomPasscode={roomPasscode}
        setRoomPasscode={setRoomPasscode}
        maxPlayers={maxPlayers}
        setMaxPlayers={setMaxPlayers}
        roundMode={roundMode}
        setRoundMode={setRoundMode}
        joinRoomCode={joinRoomCode}
        setJoinRoomCode={setJoinRoomCode}
        joinPasscode={joinPasscode}
        setJoinPasscode={setJoinPasscode}
        pendingInviteCode={pendingInviteCode}
        onDismissInvite={() => {
          setPendingInviteCode(null);
          setJoinRoomCode('');
        }}
        currentRoom={currentRoom}
        players={players}
        userId={userId}
        loading={loading}
        onMemberSignIn={handleMemberSignIn}
        onMemberSignUp={handleMemberSignUp}
        onMemberSignOut={handleMemberSignOut}
        onUpdateNickname={handleUpdateNickname}
        onUpdatePassword={handleUpdatePassword}
        onResendVerification={handleMemberResendVerification}
        onForgotPassword={handleMemberForgotPassword}
        selectedGameType={selectedGameType}
        setSelectedGameType={setSelectedGameType}
        teamMode={teamMode}
        setTeamMode={setTeamMode}
        requireAllReady={requireAllReady}
        setRequireAllReady={setRequireAllReady}
        onUpdateSeatAssignments={handleUpdateSeatAssignments}
        onBackToHome={() => { setUserRole(null); setStatusBanner(null); }}
        savedGames={savedGames}
        savedGamesLoading={savedGamesLoading}
        resumedSavedGame={resumedSavedGame}
        onResumeSavedGame={handleResumeSavedGame}
        onDeleteSavedGame={handleDeleteSavedGame}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onStartGame={handleStartGame}
        onLeaveTable={handleLeaveTable}
        onExit={handleLeaveTable}
        copyInviteLink={copyInviteLink}
        onOpenGuide={() => setShowGuideModal(true)}
      />

      <ScorecardModal
        visible={showScoreModal}
        onClose={() => setShowScoreModal(false)}
        gameState={currentRoom?.game_state}
        players={players}
      />

      <HowToPlayModal
        visible={showRulesModal}
        onClose={() => setShowRulesModal(false)}
      />

      <GameGuideModal
        visible={showGuideModal}
        onClose={() => setShowGuideModal(false)}
      />

      {currentRoom && currentRoom.status === 'playing' && (
        currentRoom.game_type === 'forty_scores' ? (
          <FortyScoresBoard
            currentRoom={currentRoom}
            userId={userId}
            players={players}
            loading={loading}
            canSaveGame={canSaveGame}
            canTakeOverHost={canTakeOverHost}
            onTakeOverHost={handleTakeOverHost}
            isSoundMuted={isSoundMuted}
            setIsSoundMuted={setIsSoundMuted}
            onSaveGame={handleSaveGame}
            onCommit={handleFortyScoresCommit}
            onPauseGame={handlePauseTable}
            onResumeGame={handleResumeTable}
            onLeaveTable={handleLeaveTable}
            onExit={handleLeaveTable}
            layoutMode={fortyLayoutMode}
            onToggleLayout={toggleFortyLayoutMode}
          />
        ) : (
        <GameBoard
          currentRoom={currentRoom}
          gameType={activeGameConfig.id}
          userId={userId}
          players={players}
          nickname={nickname}
          loading={loading}
          errorLog={statusBanner?.message || ''}
          roundCountdown={roundCountdown}
          trickHold={trickHold}
          selectedCardIdx={selectedCardIdx}
          setSelectedCardIdx={setSelectedCardIdx}
          animatingCardIdx={animatingCardIdx}
          setAnimatingCardIdx={setAnimatingCardIdx}
          flyAnimY={flyAnimY}
          flyAnimScale={flyAnimScale}
          isSoundMuted={isSoundMuted}
          setIsSoundMuted={setIsSoundMuted}
          showScoreModal={showScoreModal}
          setShowScoreModal={setShowScoreModal}
          onPlaceBid={handlePlaceBid}
          onPlayCard={handlePlayCard}
          onPauseGame={handlePauseTable}
          onResumeGame={handleResumeTable}
          onNextRound={handleNextRound}
          onEndGame={handleEndGame}
          onResetToLobby={handleResetToLobby}
          onLeaveTable={handleLeaveTable}
          onExit={handleLeaveTable}
          soundManager={soundManager}
          canSaveGame={canSaveGame}
          canTakeOverHost={canTakeOverHost}
          onTakeOverHost={handleTakeOverHost}
          onSaveGame={handleSaveGame}
          onOpenRules={() => setShowRulesModal(true)}
        />
        )
      )}
    </ScrollView>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: '#0c4a6e', alignItems: 'center', justifyContent: 'center', padding: 20 },
  landscapeFullBleed: { flex: 1, width: '100%', height: '100%', padding: 0, overflow: 'hidden', position: 'relative' },
  landscapeStage: { flex: 1, width: '100%', height: '100%' },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowGap10: { flexDirection: 'row', gap: 10 },
  textCenter: { textAlign: 'center' },
  title: { fontSize: 32, fontWeight: 'bold', color: '#f0f9ff', textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#7dd3fc', marginBottom: 20, textAlign: 'center' },
  card: { backgroundColor: '#0f2942', padding: 24, borderRadius: 18, width: '100%', maxWidth: 400, borderWidth: 2, borderColor: '#38bdf8' },
  cardTitle: { fontSize: 20, fontWeight: '700', color: '#f0f9ff', marginBottom: 16, textAlign: 'center' },
  label: { color: '#bae6fd', fontSize: 12, fontWeight: '600', marginBottom: 6, marginTop: 4 },
  input: { backgroundColor: '#091e32', color: '#f0f9ff', padding: 12, borderRadius: 12, marginBottom: 12, borderWidth: 1.5, borderColor: '#0284c7', fontSize: 15 },
  button: { backgroundColor: '#f97316', padding: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#ea580c' },
  
  cancelButton: { backgroundColor: '#dc2626', padding: 12, borderRadius: 12, alignItems: 'center', marginTop: 12 },
  btnText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },
  errorText: { color: '#fca5a5', marginBottom: 15, fontWeight: '700', textAlign: 'center' },
  updateBanner: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 10,
    maxWidth: 400,
    width: '100%',
    alignItems: 'center',
  },
  updateBannerText: { fontSize: 12, fontWeight: '800', textAlign: 'center' },
  errorBoundaryContainer: { flex: 1, backgroundColor: '#0c4a6e', alignItems: 'center', justifyContent: 'center', padding: 40 },
  errorBoundaryTitle: { fontSize: 24, fontWeight: 'bold', color: '#fca5a5', marginBottom: 16, textAlign: 'center' },
  errorBoundaryMessage: { fontSize: 16, color: '#f0f9ff', marginBottom: 24, textAlign: 'center' },
  errorBoundaryButton: { backgroundColor: '#f97316', padding: 14, borderRadius: 12, alignItems: 'center', width: '100%', maxWidth: 300, borderWidth: 1.5, borderColor: '#ea580c' },
  errorBoundaryButtonText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },
});