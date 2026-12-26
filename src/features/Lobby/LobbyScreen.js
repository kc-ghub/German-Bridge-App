import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, Alert, Modal, ScrollView } from 'react-native';
import MemberAuthCard from './MemberAuthCard';
import LanguageSwitcher from '../../i18n/LanguageSwitcher';
import { useLanguage } from '../../i18n/LanguageContext';
import { useTheme } from '../../theme/ThemeContext';
import ThemeSwitcher from '../../theme/ThemeSwitcher';
import { FullscreenButton } from '../shared/FullscreenControl';
import { EMPTY_PROFILE_STATS, getRankForScore, formatWinRate } from '../../core/rankSystem';

export default function LobbyScreen({
  userRole,
  setUserRole,
  statusBanner,
  setStatusBanner,
  isAnonymous,
  authReady = true,
  authenticatedEmail,
  memberStats = EMPTY_PROFILE_STATS,
  memberStatsById = {},
  nickname,
  setNickname,
  roomPasscode,
  setRoomPasscode,
  maxPlayers,
  setMaxPlayers,
  roundMode,
  setRoundMode,
  joinRoomCode,
  setJoinRoomCode,
  joinPasscode,
  setJoinPasscode,
  pendingInviteCode = null,
  onDismissInvite,
  currentRoom,
  players,
  userId,
  loading,
  onMemberSignIn,
  onMemberSignUp,
  onMemberSignOut,
  onUpdateNickname,
  onUpdatePassword,
  onResendVerification,
  onForgotPassword,
  selectedGameType,
  setSelectedGameType,
  teamMode,
  setTeamMode,
  requireAllReady = true,
  setRequireAllReady,
  onUpdateSeatAssignments,
  onBackToHome,
  savedGames = [],
  savedGamesLoading = false,
  resumedSavedGame = null,
  onResumeSavedGame,
  onDeleteSavedGame,
  onCreateRoom,
  onJoinRoom,
  onStartGame,
  onLeaveTable,
  copyInviteLink,
  onOpenGuide
}) {
  const { t, language } = useLanguage();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [showHomeAuth, setShowHomeAuth] = useState(false);
  const [homeAuthMode, setHomeAuthMode] = useState('signin');
  const isHome = !userRole && !currentRoom;
  const [showAccount, setShowAccount] = useState(false);
  const [accountNickname, setAccountNickname] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [accountPassword2, setAccountPassword2] = useState('');
  const [accountError, setAccountError] = useState('');
  const [accountNotice, setAccountNotice] = useState('');
  const [swapSourceSeat, setSwapSourceSeat] = useState(null);
  const [selectedSavedGame, setSelectedSavedGame] = useState(null);
  const [resumePasscode, setResumePasscode] = useState('');
  const [selectedPlayerStats, setSelectedPlayerStats] = useState(null);
  const memberCount = players.filter(p => p.is_anonymous === false).length;
  const allMembers = players.length > 0 && memberCount === players.length;

  const resumePlayerIds = resumedSavedGame?.player_ids?.length
    ? resumedSavedGame.player_ids
    : (resumedSavedGame?.game_state?.players || []).map((p) => p.user_id);
  const resumeMissingCount = resumePlayerIds.filter(
    pid => !players.some(p => p.user_id === pid)
  ).length;
  const resumeJoinedCount = resumePlayerIds.length - resumeMissingCount;
  const allResumeSeated = resumePlayerIds.length > 0 && resumeMissingCount === 0;
  const resumePending = Boolean(currentRoom?.saved_game_id) && !resumedSavedGame;
  const startDisabled = resumePending || (
    currentRoom?.saved_game_id
      ? !allResumeSeated
      : players.length < (currentRoom?.max_players || 0)
  );

  const selectedSavedState = selectedSavedGame?.game_state || {};
  const selectedSavedPlayers = selectedSavedState.players || [];
  const selectedSavedIsForty = selectedSavedGame?.game_type === 'forty_scores';

  const isFortyScores = currentRoom?.game_type === 'forty_scores'
    || (!currentRoom && selectedGameType === 'forty_scores');
  const activeTeamMode = currentRoom?.game_state?.teamMode || teamMode || 'assigned';
  const seatAssignments = currentRoom?.game_state?.seatAssignments || {};
  const resolvedSeats = (() => {
    const slots = [null, null, null, null];
    const used = new Set();
    players.forEach((p) => {
      const seat = seatAssignments[p.user_id];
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
    return slots;
  })();

  const handlePlaceSeat = (targetSeat) => {
    if (!swapSourceSeat || !onUpdateSeatAssignments) return;
    const next = {};
    resolvedSeats.forEach((p, idx) => {
      if (p) next[p.user_id] = idx + 1;
    });
    const sourcePlayer = resolvedSeats[swapSourceSeat - 1];
    const targetPlayer = resolvedSeats[targetSeat - 1];
    if (sourcePlayer) next[sourcePlayer.user_id] = targetSeat;
    if (targetPlayer) next[targetPlayer.user_id] = swapSourceSeat;
    setSwapSourceSeat(null);
    onUpdateSeatAssignments(next);
  };

  const formatSavedAt = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleString(language === 'zh-TW' ? 'zh-TW' : 'en-US');
  };

  const confirmDeleteSavedGame = (savedGame) => {
    const message = t('lobby.saved.deleteMessage', {
      title: savedGame.title || t('lobby.saved.untitled'),
    });
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (window.confirm(message)) onDeleteSavedGame(savedGame);
      return;
    }
    Alert.alert(t('lobby.saved.deleteTitle'), message, [
      { text: t('app.cancel'), style: 'cancel' },
      { text: t('app.delete'), style: 'destructive', onPress: () => onDeleteSavedGame(savedGame) },
    ]);
  };

  const renderStatsCard = (rawStats, compact = false) => {
    const s = rawStats || EMPTY_PROFILE_STATS;
    const rank = getRankForScore(s.score);
    const winRate = formatWinRate(s.games_played, s.wins);
    return (
      <View style={[styles.statsBox, compact && styles.statsBoxCompact]}>
        <View style={styles.statsHeaderRow}>
          <View style={[styles.rankPill, { backgroundColor: rank.bg, borderColor: rank.border }]}>
            <Text style={[styles.rankPillText, { color: rank.color }]}>
              {rank.icon} {t(`rank.${rank.key}`)}
            </Text>
          </View>
          <Text style={styles.statsScoreText}>{t('stats.pts', { score: rank.score })}</Text>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${rank.progressPct}%`, backgroundColor: rank.border }]} />
        </View>
        <Text style={styles.progressLabel}>
          {rank.nextTier
            ? t('stats.nextRank', { points: rank.pointsToNext, rank: t(`rank.${rank.nextTier.key}`) })
            : t('stats.maxRank')}
        </Text>

        <View style={styles.statsGrid}>
          <View style={styles.statsCell}>
            <Text style={styles.statsVal}>{s.games_played || 0}</Text>
            <Text style={styles.statsLbl}>{t('stats.games')}</Text>
          </View>
          <View style={styles.statsCell}>
            <Text style={styles.statsVal}>{s.wins || 0}</Text>
            <Text style={styles.statsLbl}>{t('stats.wins')}</Text>
          </View>
          <View style={styles.statsCell}>
            <Text style={styles.statsVal}>{winRate}%</Text>
            <Text style={styles.statsLbl}>{t('stats.winRate')}</Text>
          </View>
        </View>

        {!compact ? (
          <View style={styles.breakdownBox}>
            <Text style={styles.breakdownTitle}>{t('stats.breakdown')}</Text>
            <Text style={styles.breakdownRow}>
              • {t('games.german_bridge')}: {t('stats.summary', {
                games: s.gb_games || 0,
                wins: s.gb_wins || 0,
                rate: formatWinRate(s.gb_games, s.gb_wins),
              })}
            </Text>
            <Text style={styles.breakdownRow}>
              • {t('games.forty_scores')}: {t('stats.summary', {
                games: s.fs_games || 0,
                wins: s.fs_wins || 0,
                rate: formatWinRate(s.fs_games, s.fs_wins),
              })}
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  const renderStatusBanner = () => {
    if (!statusBanner?.message) return null;
    const bannerStyles = {
      error: { backgroundColor: theme.dangerBg, borderColor: theme.dangerBorder, textColor: theme.dangerText, icon: '⚠️ ' },
      success: { backgroundColor: theme.successBg, borderColor: theme.successBorder, textColor: theme.successText, icon: '✅ ' },
      info: { backgroundColor: theme.infoBg, borderColor: theme.infoBorder, textColor: theme.infoText, icon: 'ℹ️ ' }
    };
    const style = bannerStyles[statusBanner.type] || bannerStyles.info;
    return (
      <View style={[styles.statusBanner, { backgroundColor: style.backgroundColor, borderColor: style.borderColor }]}>
        <Text style={[styles.statusBannerText, { color: style.textColor }]}>
          {style.icon}{statusBanner.message}
        </Text>
      </View>
    );
  };

  return (
    <>
      {currentRoom?.status !== 'playing' ? (
        <View style={[styles.lobbyHeader, !currentRoom && styles.lobbyHeaderHome]}>
          <View style={styles.lobbyHeaderTheme}>
            <ThemeSwitcher compact />
          </View>
          <View style={styles.lobbyHeaderCenter}>
            <Text style={[styles.lobbyHeaderTitle, styles.lobbyHeaderTitleHome]}>{t('app.title')} 🃏</Text>
            <Text style={[styles.lobbyHeaderSubtitle, styles.lobbyHeaderSubtitleHome]}>{t('app.subtitle')}</Text>
          </View>
          <View style={styles.lobbyHeaderLanguage}>
            <FullscreenButton compact />
            <LanguageSwitcher />
          </View>
        </View>
      ) : null}

      {!userRole && !currentRoom && (
        <View style={[styles.card, styles.homeCard]}>
          <View style={styles.homeHeader}>
            <Text style={styles.homeTitle}>{t('home.entrance.title')}</Text>
            <TouchableOpacity onPress={onOpenGuide} style={styles.homeGuideButton}>
              <Text style={styles.homeGuideButtonText}>{t('app.gameGuide')}</Text>
            </TouchableOpacity>
          </View>

          {renderStatusBanner()}

          {pendingInviteCode && !showHomeAuth ? (
            <View style={styles.homeInviteCard}>
              <Text style={styles.homeInviteTitle}>
                {t('home.invite.title', { code: pendingInviteCode })}
              </Text>
              <Text style={styles.homeInviteBody}>{t('home.invite.body')}</Text>
              {isAnonymous ? (
                <>
                  <TouchableOpacity
                    style={[styles.button, styles.homePrimaryBtn]}
                    onPress={() => {
                      setHomeAuthMode('signin');
                      setShowHomeAuth(true);
                    }}
                  >
                    <Text style={styles.btnText}>{t('home.invite.signInJoin')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.homeSecondaryBtn}
                    onPress={() => setUserRole('guest')}
                  >
                    <Text style={styles.homeSecondaryBtnText}>{t('home.invite.joinGuest')}</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity
                  style={[styles.button, styles.homePrimaryBtn]}
                  onPress={() => setUserRole('guest')}
                >
                  <Text style={styles.btnText}>{t('home.invite.join')}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.inviteDismiss} onPress={onDismissInvite}>
                <Text style={styles.homeInviteDismissText}>{t('home.invite.dismiss')}</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {!authReady ? (
            <Text style={styles.homeCheckingLight}>{t('home.checking')}</Text>
          ) : !isAnonymous ? (
            <>
              <View style={[styles.authStatus, styles.authStatusMember]}>
                <View style={styles.authStatusText}>
                  <Text style={styles.homeMemberBadge}>{t('home.memberBadge')}</Text>
                  <Text style={styles.homeIdentity} numberOfLines={1}>
                    {nickname.trim() || authenticatedEmail || t('app.signedIn')}
                  </Text>
                  {authenticatedEmail ? (
                    <Text style={styles.homeEmail} numberOfLines={1}>{authenticatedEmail}</Text>
                  ) : null}
                </View>
                <View style={styles.homeAccountActions}>
                  <TouchableOpacity
                    style={styles.homeAccountLight}
                    onPress={() => {
                      setAccountNickname(nickname);
                      setAccountPassword('');
                      setAccountPassword2('');
                      setAccountError('');
                      setAccountNotice('');
                      setShowAccount(true);
                    }}
                  >
                    <Text style={styles.homeAccountLightText}>{t('account.button')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.homeSignOutLight} onPress={onMemberSignOut}>
                    <Text style={styles.homeSignOutLightText}>{t('home.signOut')}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {renderStatsCard(memberStats, true)}

              <TouchableOpacity
                style={[styles.button, styles.homeHostBtn]}
                disabled={loading}
                onPress={() => setUserRole('host')}
              >
                <Text style={styles.btnText}>{t('app.role.host')}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.button, styles.homePrimaryBtn]}
                onPress={() => setUserRole('guest')}
              >
                <Text style={styles.btnText}>{t('app.role.guest')}</Text>
              </TouchableOpacity>
            </>
          ) : showHomeAuth ? (
            <>
              <TouchableOpacity
                style={styles.backToHomeBtn}
                onPress={() => setShowHomeAuth(false)}
              >
                <Text style={styles.backToHomeText}>{t('home.entrance.backToHome')}</Text>
              </TouchableOpacity>
              <MemberAuthCard
                compact
                initialMode={homeAuthMode}
                loading={loading}
                onSignIn={onMemberSignIn}
                onSignUp={onMemberSignUp}
                onForgotPassword={onForgotPassword}
                onResendVerification={onResendVerification}
              />
            </>
          ) : (
            <>
              <View style={styles.heroBox}>
                <View style={styles.heroBadge}>
                  <Text style={styles.heroBadgeText}>★ {t('home.entrance.badge')}</Text>
                </View>
                <Text style={styles.heroTitle}>{t('home.entrance.pitchTitle')}</Text>
                <Text style={styles.heroSub}>{t('home.entrance.pitchSub')}</Text>
                <TouchableOpacity
                  style={[styles.button, styles.homePrimaryBtn]}
                  onPress={() => {
                    setHomeAuthMode('signin');
                    setShowHomeAuth(true);
                  }}
                >
                  <Text style={styles.btnText}>{t('home.entrance.signInPrimary')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.heroCreateLink}
                  onPress={() => {
                    setHomeAuthMode('signup');
                    setShowHomeAuth(true);
                  }}
                >
                  <Text style={styles.heroCreateLinkText}>{t('home.entrance.createAccount')}</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.orRow}>
                <View style={styles.orLine} />
                <Text style={styles.orText}>{t('home.entrance.or')}</Text>
                <View style={styles.orLine} />
              </View>

              <TouchableOpacity
                style={styles.homeSecondaryBtn}
                onPress={() => setUserRole('guest')}
              >
                <Text style={styles.homeSecondaryBtnText}>{t('home.entrance.joinGuest')}</Text>
              </TouchableOpacity>
              <Text style={styles.homeGuestNote}>{t('home.entrance.guestNote')}</Text>
            </>
          )}
        </View>
      )}

      {userRole === 'host' && !currentRoom && (
        <View style={styles.card}>
          {renderStatusBanner()}
          {isAnonymous ? (
            <Text style={styles.cardTitle}>{t('home.signInToHost')}</Text>
          ) : (
            <View>
              <Text style={[styles.cardTitle, { marginTop: 16 }]}>{t('lobby.settings.title')}</Text>

              <Text style={styles.infoText}>{t('lobby.host.codeInfo')}</Text>

              <Text style={styles.label}>{t('lobby.host.passcode')}</Text>
              <TextInput
                style={styles.input}
                placeholder={t('lobby.host.passcodePlaceholder')}
                placeholderTextColor="#64748b"
                keyboardType="numeric"
                maxLength={4}
                value={roomPasscode}
                onChangeText={setRoomPasscode}
              />

              <Text style={styles.label}>{t('lobby.host.gameType')}</Text>
              <View style={styles.rowSelector}>
                {['german_bridge', 'forty_scores'].map((game) => (
                  <TouchableOpacity
                    key={game}
                    style={[styles.chip, selectedGameType === game && styles.chipActive, { flex: 1 }]}
                    onPress={() => {
                      setSelectedGameType(game);
                      if (game === 'forty_scores') setMaxPlayers(4);
                    }}
                  >
                    <Text style={styles.chipText}>{t(`games.${game}`)}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {selectedGameType === 'forty_scores' ? (
                <>
                  <Text style={styles.label}>{t('lobby.host.players')}</Text>
                  <View style={styles.readOnlyPill}>
                    <Text style={styles.readOnlyPillText}>{t('lobby.host.fortyPlayers')}</Text>
                  </View>
                  <Text style={styles.label}>{t('lobby.host.teamMode')}</Text>
                  <View style={styles.rowSelector}>
                    {['random', 'assigned'].map((mode) => (
                      <TouchableOpacity
                        key={mode}
                        style={[styles.chip, teamMode === mode && styles.chipActive, { flex: 1 }]}
                        onPress={() => setTeamMode(mode)}
                      >
                        <Text style={styles.chipText}>
                          {t(mode === 'random' ? 'lobby.host.teamRandom' : 'lobby.host.teamAssigned')}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={styles.label}>{t('lobby.host.requireAllReady')}</Text>
                  <View style={styles.rowSelector}>
                    {[true, false].map((val) => (
                      <TouchableOpacity
                        key={String(val)}
                        style={[styles.chip, requireAllReady === val && styles.chipActive, { flex: 1 }]}
                        onPress={() => setRequireAllReady && setRequireAllReady(val)}
                      >
                        <Text style={styles.chipText}>
                          {t(val ? 'lobby.host.requireAllReadyOn' : 'lobby.host.requireAllReadyOff')}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.label}>{t('lobby.host.players')}</Text>
                  <View style={styles.rowSelector}>
                    {[3, 4, 5, 6, 7, 8].map(num => (
                      <TouchableOpacity
                        key={num}
                        style={[styles.chip, maxPlayers === num && styles.chipActive]}
                        onPress={() => setMaxPlayers(num)}
                      >
                        <Text style={styles.chipText}>{num}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={styles.label}>{t('lobby.host.mode')}</Text>
                  <View style={styles.rowSelector}>
                    {['valley', 'mountain', 'flatline'].map(mode => (
                      <TouchableOpacity
                        key={mode}
                        style={[styles.chip, roundMode === mode && styles.chipActive, { flex: 1 }]}
                        onPress={() => setRoundMode(mode)}
                      >
                        <Text style={styles.chipText}>{t(`modes.${mode}`)}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}

              <TouchableOpacity style={[styles.button, { backgroundColor: '#10b981', marginTop: 15 }]} onPress={onCreateRoom}>
                <Text style={styles.btnText}>{t('lobby.host.create')}</Text>
              </TouchableOpacity>

              {savedGamesLoading ? (
                <Text style={styles.savedGamesLoading}>{t('lobby.saved.loading')}</Text>
              ) : null}

              {savedGames.length > 0 ? (
                <View style={styles.savedGamesSection}>
                  <Text style={styles.savedGamesTitle}>{t('lobby.saved.title')}</Text>
                  {savedGames.map((game) => (
                    <View key={game.id} style={styles.savedGameRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.savedGameTitle} numberOfLines={1}>{game.title || t('lobby.saved.untitled')}</Text>
                        <Text style={styles.savedGameMeta}>
                          {t('lobby.saved.meta', {
                            players: game.player_ids?.length || 0,
                            time: formatSavedAt(game.updated_at),
                          })}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.savedGameResumeBtn, loading && { opacity: 0.5 }]}
                        disabled={loading}
                        onPress={() => {
                          setResumePasscode(
                            /^\d{4}$/.test(roomPasscode)
                              ? roomPasscode
                              : String(Math.floor(1000 + Math.random() * 9000)),
                          );
                          setSelectedSavedGame(game);
                        }}
                      >
                        <Text style={styles.savedGameResumeText}>{t('lobby.saved.details')}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.savedGameDeleteBtn, loading && { opacity: 0.5 }]}
                        disabled={loading}
                        onPress={() => confirmDeleteSavedGame(game)}
                      >
                        <Text style={styles.savedGameDeleteText}>{t('app.delete')}</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          )}
          <TouchableOpacity style={styles.backLink} onPress={onBackToHome}>
            <Text style={styles.backLinkText}>{t('lobby.back')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {userRole === 'guest' && !currentRoom && (
        <View style={styles.card}>
          {renderStatusBanner()}
          <Text style={styles.cardTitle}>{t('lobby.guest.title')}</Text>

          <Text style={styles.label}>{t('lobby.guest.nickname')}</Text>
          {isAnonymous ? (
            <TextInput
              style={styles.input}
              placeholder={t('lobby.guest.nicknamePlaceholder')}
              placeholderTextColor="#64748b"
              value={nickname}
              onChangeText={setNickname}
            />
          ) : (
            <>
              <View style={styles.readonlyField}>
                <Text style={styles.readonlyValue} numberOfLines={1}>
                  {nickname.trim() || authenticatedEmail || t('app.signedIn')}
                </Text>
              </View>
              <Text style={styles.accountHint}>{t('lobby.guest.nicknameManaged')}</Text>
            </>
          )}

          <Text style={styles.label}>{t('lobby.guest.code')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('lobby.guest.codePlaceholder')}
            placeholderTextColor="#64748b"
            keyboardType="number-pad"
            maxLength={10}
            value={joinRoomCode}
            onChangeText={(text) => setJoinRoomCode(text.replace(/\D/g, ''))}
          />

          <Text style={styles.label}>{t('lobby.guest.passcode')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('lobby.guest.passcodePlaceholder')}
            placeholderTextColor="#64748b"
            keyboardType="numeric"
            secureTextEntry
            maxLength={4}
            value={joinPasscode}
            onChangeText={setJoinPasscode}
          />

          <TouchableOpacity style={styles.button} onPress={onJoinRoom}>
            <Text style={styles.btnText}>{t('lobby.guest.join')}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={{ marginTop: 15, alignItems: 'center' }} onPress={() => setUserRole(null)}>
            <Text style={{ color: '#60a5fa' }}>{t('lobby.back')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {currentRoom && currentRoom.status === 'lobby' && (
        <View style={styles.cardWide}>
          {renderStatusBanner()}
          <View style={styles.waitingHeader}>
            <Text style={styles.waitingTitle} numberOfLines={1}>
              {t('lobby.deskPrefix')}
              <Text style={{ color: '#60a5fa' }}>{currentRoom.id}</Text>
            </Text>
            <TouchableOpacity style={styles.waitingGuide} onPress={onOpenGuide}>
              <Text style={styles.waitingGuideText}>{t('app.gameGuide')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.metaRow}>
            {currentRoom.host_id === userId ? (
              <Text style={styles.metaPill}>
                🔑 {t('lobby.meta.passcode', { passcode: currentRoom.passcode || '—' })}
              </Text>
            ) : null}
            <Text style={styles.metaPill}>
              {t(`games.${currentRoom.game_type || 'german_bridge'}`)}
            </Text>
            <Text style={styles.metaPill}>
              🪑 {t('lobby.meta.seats', { players: players.length, max: currentRoom.max_players })}
            </Text>
            <Text style={[styles.metaPill, allMembers ? styles.metaPillGood : styles.metaPillWarn]}>
              {allMembers
                ? t('lobby.saveBadgeReady')
                : t('lobby.saveBadgePending', { members: memberCount, players: players.length })}
            </Text>
          </View>

          <View style={styles.metaRow}>
            {!isFortyScores ? (
              <Text style={styles.metaPill}>
                ⛰️ {t('lobby.meta.mode', { mode: t(`modes.${currentRoom.round_mode || 'mountain'}`) })}
              </Text>
            ) : (
              <>
                <Text style={styles.metaPill}>
                  {t('lobby.teamModeLabel', {
                    mode: t(activeTeamMode === 'random' ? 'lobby.host.teamRandom' : 'lobby.host.teamAssigned'),
                  })}
                </Text>
                <Text style={styles.metaPill}>{t('lobby.meta.teams')}</Text>
              </>
            )}
          </View>

          {resumedSavedGame ? (
            <View style={styles.resumeBanner}>
              <Text style={styles.resumeBannerTitle}>
                {t('lobby.resuming', { title: resumedSavedGame.title || t('lobby.savedFallback') })}
              </Text>
              <Text style={styles.resumeProgress}>
                {t('lobby.saved.joined', {
                  joined: resumeJoinedCount,
                  total: resumePlayerIds.length,
                })}
              </Text>
              <View style={styles.resumeChecklist}>
                {(resumedSavedGame.game_state?.players || []).map((p) => {
                  const seated = players.some(x => x.user_id === p.user_id);
                  return (
                    <Text
                      key={p.user_id}
                      style={[styles.resumeCheckRow, seated ? styles.resumeSeated : styles.resumeWaiting]}
                    >
                      {t(seated ? 'lobby.seat.seated' : 'lobby.seat.waiting', {
                        seat: p.seat_number,
                        name: p.nickname || t('app.player'),
                      })}
                    </Text>
                  );
                })}
              </View>
            </View>
          ) : null}

          <TouchableOpacity style={[styles.button, { backgroundColor: '#8b5cf6', marginBottom: 20 }]} onPress={copyInviteLink}>
            <Text style={styles.btnText}>{t('lobby.copyInvite')}</Text>
          </TouchableOpacity>

          <View style={styles.seatContainer}>
            {Array.from({ length: currentRoom.max_players }).map((_, idx) => {
              const seatNum = idx + 1;
              const occupied = (isFortyScores || currentRoom?.saved_game_id)
                ? resolvedSeats[idx]
                : players.find((p) => p.seat_number === seatNum);
              const isHostSeat = occupied?.user_id === currentRoom.host_id;
              const canSwap = isFortyScores
                && activeTeamMode === 'assigned'
                && currentRoom.host_id === userId
                && !currentRoom.saved_game_id;

              const isMemberSeat = Boolean(occupied && occupied.is_anonymous === false);
              const seatStats = isMemberSeat ? (memberStatsById[occupied.user_id] || EMPTY_PROFILE_STATS) : null;
              const seatRank = seatStats ? getRankForScore(seatStats.score) : null;

              return (
                <View key={seatNum} style={[styles.seatBadge, occupied && { borderColor: '#10b981' }]}>
                  <TouchableOpacity
                    disabled={!isMemberSeat}
                    activeOpacity={0.7}
                    onPress={() => {
                      if (!isMemberSeat) return;
                      setSelectedPlayerStats({
                        nickname: occupied.nickname || t('app.player'),
                        stats: seatStats,
                      });
                    }}
                  >
                    <Text style={styles.seatText}>
                      {occupied
                        ? t('lobby.seat.occupied', {
                            seat: seatNum,
                            name: occupied.nickname || t('app.player'),
                            host: isHostSeat ? t('lobby.seat.host') : '',
                          })
                        : t('lobby.seat.vacant', { seat: seatNum })}
                      {isFortyScores ? (
                        <Text style={styles.teamTagText}>
                          {`  ${t('lobby.seat.teamTag', {
                            team: seatNum % 2 === 1 ? t('board.teamA') : t('board.teamB'),
                          })}`}
                        </Text>
                      ) : null}
                      {occupied ? (
                        <Text style={occupied.is_anonymous ? styles.badgeGuest : styles.badgeMember}>
                          {occupied.is_anonymous
                            ? `  ${t('lobby.badge.guest')}`
                            : `  ${t('lobby.badge.member')}`}
                        </Text>
                      ) : null}
                    </Text>
                    {seatRank ? (
                      <View style={styles.seatRankRow}>
                        <View style={[styles.seatRankPill, { backgroundColor: seatRank.bg, borderColor: seatRank.border }]}>
                          <Text style={[styles.seatRankText, { color: seatRank.color }]}>
                            {seatRank.icon} {t(`rank.${seatRank.key}`)} · {t('stats.pts', { score: seatRank.score })}
                          </Text>
                        </View>
                        <Text style={styles.seatTapHint}>{t('stats.tapToView')}</Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                  {canSwap ? (
                    <View style={styles.swapRow}>
                      {swapSourceSeat == null ? (
                        occupied ? (
                          <TouchableOpacity onPress={() => setSwapSourceSeat(seatNum)}>
                            <Text style={styles.swapText}>{t('lobby.seat.swap')}</Text>
                          </TouchableOpacity>
                        ) : null
                      ) : swapSourceSeat === seatNum ? (
                        <TouchableOpacity onPress={() => setSwapSourceSeat(null)}>
                          <Text style={styles.swapText}>{t('lobby.seat.swapCancel')}</Text>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity onPress={() => handlePlaceSeat(seatNum)}>
                          <Text style={styles.swapText}>{t('lobby.seat.swapTarget')}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>

          {currentRoom.host_id === userId ? (
            <TouchableOpacity 
              style={[
                styles.button, 
                { 
                  marginTop: 20, 
                  backgroundColor: startDisabled ? '#374151' : '#10b981',
                  borderColor: startDisabled ? '#4b5563' : '#34d399',
                  borderWidth: 1
                }
              ]} 
              disabled={startDisabled || loading}
              onPress={onStartGame}
            >
              <Text style={styles.btnText}>
                {resumePending
                  ? t('lobby.start.loading')
                  : currentRoom.saved_game_id
                    ? (allResumeSeated
                        ? t('lobby.start.resume')
                        : t('lobby.start.waitingOriginal', { count: resumeMissingCount }))
                    : (players.length >= currentRoom.max_players
                      ? t('lobby.start.start')
                      : t('lobby.start.waitingPlayers', {
                          current: players.length,
                          max: currentRoom.max_players,
                        }))}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.guestStatusBanner}>
              <Text style={styles.guestStatusText}>
                {resumePending
                  ? t('lobby.guestStatus.loading')
                  : currentRoom.saved_game_id
                    ? (allResumeSeated
                        ? t('lobby.guestStatus.allResumeSeated')
                        : t('lobby.guestStatus.waitingOriginal', { count: resumeMissingCount }))
                    : (players.length >= currentRoom.max_players
                      ? t('lobby.guestStatus.allSeated')
                      : t('lobby.guestStatus.waiting', {
                          current: players.length,
                          max: currentRoom.max_players,
                        }))}
              </Text>
            </View>
          )}

          <TouchableOpacity style={[styles.cancelButton, currentRoom.status === 'playing' && styles.buttonSmall]} onPress={onLeaveTable}>
            <Text style={styles.btnText}>{t('app.leaveTable')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {selectedSavedGame ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setSelectedSavedGame(null)}>
          <View style={styles.savedModalOverlay}>
            <View style={styles.savedModalCard}>
              <Text style={styles.savedModalTitle}>{t('lobby.saved.detailsTitle')}</Text>
              <Text style={styles.savedModalGame}>{t(`games.${selectedSavedGame.game_type || 'german_bridge'}`)}</Text>
              <Text style={styles.savedModalMeta}>
                {t('lobby.saved.savedAt', {
                  time: formatSavedAt(selectedSavedGame.created_at || selectedSavedGame.updated_at),
                })}
              </Text>

              <Text style={styles.savedModalLabel}>{t('lobby.saved.matchStatus')}</Text>
              <Text style={styles.savedModalStatus}>
                {selectedSavedIsForty
                  ? `${t('board.teamA')} ${t('board.levelShort', { level: selectedSavedState.teams?.A?.level || '—' })} · ${t('board.teamB')} ${t('board.levelShort', { level: selectedSavedState.teams?.B?.level || '—' })}`
                  : t('lobby.saved.round', {
                      round: selectedSavedState.roundNumber || 1,
                      total: selectedSavedState.totalRounds || 25,
                    })}
              </Text>

              <Text style={styles.savedModalLabel}>{t('lobby.saved.originalPlayers')}</Text>
              <ScrollView style={styles.savedModalPlayers}>
                {selectedSavedPlayers.map((p, idx) => {
                  const seat = p.seat_number ?? idx + 1;
                  return (
                    <Text key={p.user_id || idx} style={styles.savedModalPlayer}>
                      {selectedSavedIsForty
                        ? t('lobby.saved.playerLine', {
                            name: p.nickname || t('app.player'),
                            seat,
                            team: t(seat % 2 === 1 ? 'board.teamA' : 'board.teamB'),
                          })
                        : t('lobby.saved.playerLineNoTeam', {
                            name: p.nickname || t('app.player'),
                            seat,
                          })}
                    </Text>
                  );
                })}
              </ScrollView>

              <Text style={styles.savedModalLabel}>{t('lobby.saved.passcodeLabel')}</Text>
              <TextInput
                style={styles.input}
                placeholder={t('lobby.host.passcodePlaceholder')}
                placeholderTextColor={theme.placeholder}
                keyboardType="number-pad"
                maxLength={4}
                value={resumePasscode}
                onChangeText={(text) => setResumePasscode(text.replace(/\D/g, ''))}
              />
              <Text style={styles.savedModalMeta}>{t('lobby.saved.passcodeHint')}</Text>

              <View style={styles.savedModalActions}>
                <TouchableOpacity style={styles.savedModalCancel} onPress={() => setSelectedSavedGame(null)}>
                  <Text style={styles.savedModalCancelText}>{t('app.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.savedModalOpen, (loading || !/^\d{4}$/.test(resumePasscode)) && { opacity: 0.45 }]}
                  disabled={loading || !/^\d{4}$/.test(resumePasscode)}
                  onPress={() => {
                    const game = selectedSavedGame;
                    const code = resumePasscode;
                    setSelectedSavedGame(null);
                    onResumeSavedGame(game, code);
                  }}
                >
                  <Text style={styles.savedModalOpenText}>{t('lobby.saved.openOriginal')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}

      {selectedPlayerStats ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setSelectedPlayerStats(null)}>
          <View style={styles.savedModalOverlay}>
            <View style={styles.savedModalCard}>
              <Text style={styles.savedModalTitle}>{selectedPlayerStats.nickname}</Text>
              <Text style={styles.savedModalMeta}>{t('stats.playerTitle')}</Text>
              {renderStatsCard(selectedPlayerStats.stats, false)}
              <TouchableOpacity
                style={[styles.savedModalCancel, { flex: 0, marginTop: 12 }]}
                onPress={() => setSelectedPlayerStats(null)}
              >
                <Text style={styles.savedModalCancelText}>{t('stats.close')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      ) : null}

      {showAccount ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setShowAccount(false)}>
          <View style={styles.savedModalOverlay}>
            <ScrollView contentContainerStyle={styles.accountScroll} keyboardShouldPersistTaps="handled">
              <View style={styles.savedModalCard}>
                <Text style={styles.savedModalTitle}>{t('account.title')}</Text>
                <Text style={styles.savedModalMeta}>{authenticatedEmail}</Text>

                {renderStatsCard(memberStats, false)}

                <View style={styles.themeRow}>
                  <Text style={styles.label}>{t('theme.label')}</Text>
                  <ThemeSwitcher />
                </View>

                <Text style={styles.label}>{t('account.nickname')}</Text>
                <TextInput
                  style={styles.input}
                  value={accountNickname}
                  onChangeText={setAccountNickname}
                  placeholder={t('account.nicknamePlaceholder')}
                  placeholderTextColor="#64748b"
                  autoCapitalize="words"
                  editable={!loading}
                />
                <TouchableOpacity
                  style={styles.accountPrimary}
                  disabled={loading}
                  onPress={async () => {
                    setAccountError('');
                    setAccountNotice('');
                    const res = await onUpdateNickname(accountNickname);
                    if (res.ok) setAccountNotice(res.message || t('account.saved'));
                    else setAccountError(res.error || t('account.error.nickname'));
                  }}
                >
                  <Text style={styles.accountPrimaryText}>{t('account.saveNickname')}</Text>
                </TouchableOpacity>

                <Text style={[styles.label, { marginTop: 18 }]}>{t('account.passwordSection')}</Text>
                <TextInput
                  style={styles.input}
                  value={accountPassword}
                  onChangeText={setAccountPassword}
                  placeholder={t('account.newPassword')}
                  placeholderTextColor="#64748b"
                  secureTextEntry
                  autoComplete="new-password"
                  textContentType="newPassword"
                  editable={!loading}
                />
                <TextInput
                  style={[styles.input, { marginTop: 8 }]}
                  value={accountPassword2}
                  onChangeText={setAccountPassword2}
                  placeholder={t('account.confirmPassword')}
                  placeholderTextColor="#64748b"
                  secureTextEntry
                  autoComplete="new-password"
                  textContentType="newPassword"
                  editable={!loading}
                />
                <TouchableOpacity
                  style={styles.accountPrimary}
                  disabled={loading}
                  onPress={async () => {
                    setAccountError('');
                    setAccountNotice('');
                    if (accountPassword !== accountPassword2) {
                      setAccountError(t('account.error.mismatch'));
                      return;
                    }
                    const res = await onUpdatePassword(accountPassword);
                    if (res.ok) {
                      setAccountNotice(res.message || t('account.passwordUpdated'));
                      setAccountPassword('');
                      setAccountPassword2('');
                    } else {
                      setAccountError(res.error || t('account.error.short'));
                    }
                  }}
                >
                  <Text style={styles.accountPrimaryText}>{t('account.updatePassword')}</Text>
                </TouchableOpacity>

                {accountError ? <Text style={styles.accountError}>{accountError}</Text> : null}
                {accountNotice ? <Text style={styles.accountNotice}>{accountNotice}</Text> : null}

                <TouchableOpacity
                  style={styles.savedModalCancel}
                  onPress={() => setShowAccount(false)}
                >
                  <Text style={styles.savedModalCancelText}>{t('account.close')}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const createStyles = (theme) => StyleSheet.create({
  statusBanner: {
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderWidth: 1
  },
  statusBannerText: {
    fontWeight: '600',
    fontSize: 14,
    textAlign: 'center'
  },
  homeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  guideButton: {
    backgroundColor: theme.surface,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.surfaceBorder,
  },
  guideButtonText: { color: theme.subtleText, fontSize: 12, fontWeight: '700' },
  homeChecking: { color: theme.mutedText, fontSize: 12, textAlign: 'center', paddingVertical: 12 },
  authStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 0,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderLeftWidth: 3,
    borderRadius: 0,
    marginBottom: 10,
    gap: 8,
  },
  authStatusGuest: { borderLeftColor: '#64748b' },
  authStatusMember: { borderLeftColor: '#10b981' },
  authStatusText: { flex: 1, minWidth: 0 },
  authBadge: {
    color: theme.accent,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
    alignSelf: 'flex-start',
    backgroundColor: theme.surface,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  authIdentity: { color: theme.text, fontSize: 14, fontWeight: '700', marginTop: 2 },
  authEmail: { color: theme.mutedText, fontSize: 11, marginTop: 1 },
  homeAccountActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  homeAccount: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.surfaceBorder,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  homeAccountText: { color: theme.subtleText, fontSize: 11, fontWeight: '700' },
  homeSignOut: {
    backgroundColor: theme.dangerBg,
    borderWidth: 1,
    borderColor: theme.dangerBorder,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  homeSignOutText: { color: theme.dangerText, fontSize: 11, fontWeight: '700' },
  hostButton: { backgroundColor: theme.hostBtn, marginTop: 12 },
  joinButton: { marginTop: 12 },
  hostPrompt: { color: theme.warnText, fontSize: 11, fontWeight: '600', textAlign: 'center', marginTop: 6, marginBottom: 4 },
  inviteCard: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: '#8b5cf6',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  inviteTitle: { color: '#ddd6fe', fontSize: 13, fontWeight: '800', textAlign: 'center' },
  inviteBody: { color: '#c4b5fd', fontSize: 11, textAlign: 'center', marginTop: 4, marginBottom: 8, lineHeight: 16 },
  inviteJoin: { backgroundColor: '#7c3aed', borderColor: '#c4b5fd', marginTop: 0 },
  inviteSignIn: { alignItems: 'center', paddingVertical: 8, marginTop: 4 },
  inviteSignInText: { color: '#c4b5fd', fontSize: 12, fontWeight: '800' },
  inviteDismiss: { alignItems: 'center', paddingVertical: 4, marginTop: 2 },
  inviteDismissText: { color: theme.mutedText, fontSize: 10.5, fontWeight: '600' },
  hostStatusBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    backgroundColor: theme.surface,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: theme.surfaceBorder,
    marginBottom: 16
  },
  hostStatusText: {
    color: theme.hostBtn,
    fontWeight: '700',
    fontSize: 14
  },
  signOutButton: {
    backgroundColor: theme.dangerBg,
    borderWidth: 1,
    borderColor: theme.dangerBorder,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8
  },
  signOutButtonText: {
    color: theme.dangerText,
    fontWeight: '700',
    fontSize: 12
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    gap: 10
  },
  linkText: {
    color: theme.accent,
    fontSize: 14,
    fontWeight: '600'
  },
  bodyText: {
    color: theme.subtleText,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20
  },
  buttonDisabled: {
    opacity: 0.5
  },
  card: {
    backgroundColor: theme.card,
    padding: 24,
    borderRadius: 18,
    width: '100%',
    maxWidth: 400,
    borderWidth: 2,
    borderColor: theme.cardBorder
  },
  cardWide: {
    backgroundColor: theme.card,
    padding: 24,
    borderRadius: 18,
    width: '100%',
    maxWidth: 600,
    borderWidth: 2,
    borderColor: theme.cardBorder
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: theme.text,
    marginBottom: 16,
    textAlign: 'center'
  },
  label: {
    color: theme.subtleText,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 12
  },
  infoText: {
    color: theme.mutedText,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 12,
    marginTop: 4,
    fontStyle: 'italic'
  },
  input: {
    backgroundColor: theme.inputBg,
    color: theme.inputText,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: theme.inputBorder,
    fontSize: 16,
    marginBottom: 12
  },
  readonlyField: {
    backgroundColor: theme.inputBg,
    borderWidth: 1.5,
    borderColor: theme.inputBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 4,
    opacity: 0.9,
  },
  readonlyValue: { color: theme.subtleText, fontSize: 14, fontWeight: '700' },
  accountHint: { color: theme.mutedText, fontSize: 10.5, marginTop: 2, marginBottom: 10 },
  button: {
    backgroundColor: theme.primaryBtn,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: theme.primaryBorder
  },
  cancelButton: {
    backgroundColor: '#dc2626',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 16,
    borderWidth: 1.5,
    borderColor: '#b91c1c'
  },
  btnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 16
  },
  rowSelector: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12
  },
  chip: {
    backgroundColor: theme.chipBg,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: theme.chipBorder,
    alignItems: 'center'
  },
  chipActive: {
    backgroundColor: theme.chipActiveBg,
    borderColor: theme.chipActiveBorder
  },
  chipText: {
    color: theme.chipText,
    fontSize: 12,
    fontWeight: '700'
  },
  waitingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  waitingTitle: { color: theme.text, fontSize: 15, fontWeight: '800', flex: 1 },
  waitingGuide: {
    backgroundColor: theme.surface,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  waitingGuideText: { color: theme.mutedText, fontSize: 12, fontWeight: '700' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 6 },
  metaPill: {
    color: theme.subtleText,
    fontSize: 10,
    fontWeight: '700',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.surfaceBorder,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  metaPillGood: { color: theme.successText, backgroundColor: theme.successBg, borderColor: theme.successBorder },
  metaPillWarn: { color: theme.warnPillText, backgroundColor: theme.podPausedBg, borderColor: theme.podPausedBorder },
  lobbyTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: theme.text,
    textAlign: 'center'
  },
  subTitleText: {
    color: theme.mutedText,
    textAlign: 'center',
    marginBottom: 16,
    fontSize: 14
  },
  seatContainer: {
    gap: 10,
    marginVertical: 10
  },
  seatBadge: {
    backgroundColor: theme.surface,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: theme.surfaceBorder
  },
  seatText: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '600'
  },
  guestStatusBanner: {
    backgroundColor: theme.heroBg,
    padding: 14,
    borderRadius: 12,
    marginTop: 20,
    borderWidth: 1.5,
    borderColor: theme.heroBorder,
    alignItems: 'center'
  },
  guestStatusText: {
    color: theme.heroSub,
    fontWeight: '700',
    fontSize: 14
  },
  memberAuthToggleWrap: { marginTop: 16 },
  memberAuthToggle: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: theme.surfaceBorder,
    backgroundColor: theme.surface,
    alignItems: 'center'
  },
  memberAuthToggleText: { color: theme.accent, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  saveStatusLine: { fontSize: 11, fontWeight: '700', marginBottom: 10, textAlign: 'center' },
  saveStatusReady: { color: theme.hostBtn },
  saveStatusPending: { color: theme.warnText },
  badgeMember: { color: theme.hostBtn, fontSize: 11, fontWeight: '700' },
  badgeGuest: { color: theme.mutedText, fontSize: 11, fontWeight: '700' },
  passcodeText: { color: theme.subtleText, fontSize: 12, fontWeight: '700', marginBottom: 6, textAlign: 'center' },
  savedGamesSection: { marginTop: 20, borderTopWidth: 1.5, borderColor: theme.surfaceBorder, paddingTop: 12 },
  savedGamesTitle: { color: theme.text, fontSize: 13, fontWeight: '800', marginBottom: 8 },
  savedGamesLoading: { color: theme.mutedText, fontSize: 12, marginTop: 12, textAlign: 'center' },
  savedGameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.surface,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: theme.surfaceBorder
  },
  savedGameTitle: { color: theme.text, fontSize: 12, fontWeight: '700' },
  savedGameMeta: { color: theme.mutedText, fontSize: 10, marginTop: 2 },
  savedGameResumeBtn: { backgroundColor: theme.hostBtn, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 },
  savedGameResumeText: { color: '#ffffff', fontSize: 11, fontWeight: '800' },
  savedGameDeleteBtn: { backgroundColor: theme.dangerBg, borderWidth: 1, borderColor: theme.dangerBorder, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 },
  savedGameDeleteText: { color: theme.dangerText, fontSize: 11, fontWeight: '800' },
  resumeBanner: {
    backgroundColor: theme.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: theme.accent
  },
  resumeBannerTitle: { color: theme.accent, fontSize: 13, fontWeight: '800', marginBottom: 8, textAlign: 'center' },
  resumeProgress: { color: theme.subtleText, fontSize: 11, fontWeight: '700', textAlign: 'center', marginBottom: 6 },
  resumeChecklist: { gap: 4 },
  resumeCheckRow: { fontSize: 12, fontWeight: '600' },
  resumeSeated: { color: theme.hostBtn },
  resumeWaiting: { color: theme.warnText },
  backLink: { marginTop: 16, alignItems: 'center', paddingVertical: 10 },
  backLinkText: { color: theme.accent, fontSize: 13, fontWeight: '700' },
  readOnlyPill: {
    backgroundColor: theme.surface, borderRadius: 10, borderWidth: 1.5,
    borderColor: theme.surfaceBorder, paddingVertical: 10, alignItems: 'center', marginBottom: 12,
  },
  readOnlyPillText: { color: theme.text, fontSize: 13, fontWeight: '700' },
  gameNameText: { color: theme.accent, fontSize: 14, fontWeight: '800', textAlign: 'center', marginBottom: 4 },
  teamLineText: { color: theme.mutedText, fontSize: 11, fontWeight: '600', textAlign: 'center', marginBottom: 6 },
  teamModeText: { color: theme.mutedText, fontSize: 11, fontWeight: '600', textAlign: 'center', marginBottom: 6 },
  teamTagText: { color: theme.accent, fontSize: 10, fontWeight: '700' },
  swapRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 6 },
  swapText: { color: theme.accentStrong, fontSize: 11, fontWeight: '800' },
  lobbyHeader: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    marginBottom: 10,
    minHeight: 40,
  },
  lobbyHeaderHome: { maxWidth: 400 },
  lobbyHeaderCenter: { alignItems: 'center', paddingHorizontal: 86 },
  lobbyHeaderTheme: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  lobbyHeaderLanguage: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lobbyHeaderTitle: { color: theme.text, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  lobbyHeaderTitleHome: { color: theme.text },
  lobbyHeaderSubtitle: { color: theme.mutedText, fontSize: 10.5, marginTop: 1, textAlign: 'center' },
  lobbyHeaderSubtitleHome: { color: theme.mutedText, fontWeight: '600' },
  homeCard: {
    backgroundColor: theme.card,
    borderColor: theme.cardBorder,
    borderWidth: 2,
    borderRadius: 18,
    padding: 20,
  },
  homeTitle: { color: theme.text, fontSize: 18, fontWeight: '800' },
  homeGuideButton: {
    backgroundColor: theme.surface,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  homeGuideButtonText: { color: theme.mutedText, fontSize: 12, fontWeight: '700' },
  homeCheckingLight: { color: theme.subtleText, fontSize: 12, textAlign: 'center', paddingVertical: 14 },
  homeMemberBadge: {
    color: '#854d0e',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
    alignSelf: 'flex-start',
    backgroundColor: '#fef08a',
    borderWidth: 1,
    borderColor: '#facc15',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  homeIdentity: { color: theme.text, fontSize: 14, fontWeight: '700', marginTop: 3 },
  homeEmail: { color: theme.mutedText, fontSize: 11, marginTop: 1 },
  homeAccountLight: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  homeAccountLightText: { color: theme.mutedText, fontSize: 11, fontWeight: '700' },
  homeSignOutLight: {
    backgroundColor: theme.dangerBg,
    borderWidth: 1,
    borderColor: theme.dangerBorder,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  homeSignOutLightText: { color: theme.dangerText, fontSize: 11, fontWeight: '700' },
  homeHostBtn: {
    backgroundColor: theme.hostBtn,
    borderColor: theme.hostBorder,
    borderWidth: 1.5,
    borderRadius: 12,
    marginTop: 10,
  },
  homePrimaryBtn: {
    backgroundColor: theme.primaryBtn,
    borderColor: theme.primaryBorder,
    borderWidth: 1.5,
    borderRadius: 12,
    marginTop: 10,
  },
  homeSecondaryBtn: {
    backgroundColor: theme.secondaryBtn,
    borderColor: theme.secondaryBorder,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  homeSecondaryBtnText: { color: theme.secondaryText, fontSize: 14, fontWeight: '800' },
  homeGuestNote: { color: theme.subtleText, fontSize: 11, textAlign: 'center', marginTop: 6 },
  heroBox: {
    backgroundColor: theme.heroBg,
    borderColor: theme.heroBorder,
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 14,
  },
  heroBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#fef08a',
    borderColor: '#facc15',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 8,
  },
  heroBadgeText: { color: '#854d0e', fontSize: 11, fontWeight: '800' },
  heroTitle: { color: theme.heroTitle, fontSize: 15, fontWeight: '800' },
  heroSub: { color: theme.heroSub, fontSize: 12, marginTop: 4, lineHeight: 17 },
  heroCreateLink: { alignItems: 'center', paddingTop: 10, paddingBottom: 2 },
  heroCreateLinkText: { color: theme.heroLink, fontSize: 12, fontWeight: '800' },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 14 },
  orLine: { flex: 1, height: 1, backgroundColor: theme.surfaceBorder },
  orText: { color: theme.mutedText, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  backToHomeBtn: { alignSelf: 'flex-start', paddingVertical: 4, marginBottom: 6 },
  backToHomeText: { color: theme.accent, fontSize: 12, fontWeight: '800' },
  homeInviteCard: {
    backgroundColor: theme.heroBg,
    borderWidth: 1.5,
    borderColor: theme.heroBorder,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    gap: 8,
  },
  homeInviteTitle: { color: theme.heroTitle, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  homeInviteBody: { color: theme.heroSub, fontSize: 12, textAlign: 'center', lineHeight: 17 },
  homeInviteDismissText: { color: theme.subtleText, fontSize: 11, fontWeight: '700' },
  savedModalOverlay: {
    flex: 1,
    backgroundColor: theme.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  savedModalCard: {
    backgroundColor: theme.card,
    borderRadius: 18,
    padding: 18,
    width: '100%',
    maxWidth: 420,
    borderWidth: 2,
    borderColor: theme.cardBorder,
  },
  savedModalTitle: {
    color: theme.text,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 6,
  },
  savedModalGame: {
    color: theme.accent,
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 4,
  },
  savedModalMeta: {
    color: theme.mutedText,
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 12,
  },
  savedModalLabel: {
    color: theme.subtleText,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 8,
    marginBottom: 4,
  },
  savedModalStatus: {
    color: theme.subtleText,
    fontSize: 12,
    marginBottom: 4,
  },
  savedModalPlayers: {
    maxHeight: 160,
    marginBottom: 8,
  },
  savedModalPlayer: {
    color: theme.subtleText,
    fontSize: 11,
    lineHeight: 18,
  },
  savedModalActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  savedModalCancel: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: theme.surfaceBorder,
    backgroundColor: theme.surface,
    alignItems: 'center',
  },
  savedModalCancelText: {
    color: theme.mutedText,
    fontSize: 12,
    fontWeight: '700',
  },
  savedModalOpen: {
    flex: 1.4,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: theme.hostBtn,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedModalOpenText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  accountScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 20,
    width: '100%',
    alignItems: 'center',
  },
  accountPrimary: {
    backgroundColor: theme.primaryBtn,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  accountPrimaryText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  accountError: {
    color: theme.dangerText,
    backgroundColor: theme.dangerBg,
    borderRadius: 8,
    padding: 8,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 10,
  },
  accountNotice: {
    color: theme.successText,
    backgroundColor: theme.successBg,
    borderRadius: 8,
    padding: 8,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 10,
  },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 4,
  },
  statsBox: {
    backgroundColor: theme.surface,
    borderWidth: 1.5,
    borderColor: theme.surfaceBorder,
    borderRadius: 14,
    padding: 12,
    marginTop: 8,
    marginBottom: 8,
  },
  statsBoxCompact: { padding: 10, marginTop: 4, marginBottom: 4 },
  statsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  rankPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  rankPillText: { fontSize: 12, fontWeight: '800' },
  statsScoreText: { color: theme.text, fontSize: 14, fontWeight: '900' },
  progressTrack: {
    height: 7,
    backgroundColor: theme.divider,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 999 },
  progressLabel: { color: theme.subtleText, fontSize: 10.5, fontWeight: '600', marginTop: 4 },
  statsGrid: {
    flexDirection: 'row',
    marginTop: 10,
    borderTopWidth: 1,
    borderColor: theme.surfaceBorder,
    paddingTop: 8,
  },
  statsCell: { flex: 1, alignItems: 'center' },
  statsVal: { color: theme.text, fontSize: 14, fontWeight: '800' },
  statsLbl: { color: theme.mutedText, fontSize: 10, fontWeight: '700', marginTop: 1 },
  breakdownBox: {
    marginTop: 10,
    borderTopWidth: 1,
    borderColor: theme.surfaceBorder,
    paddingTop: 8,
    gap: 3,
  },
  breakdownTitle: { color: theme.accent, fontSize: 11, fontWeight: '800', marginBottom: 2 },
  breakdownRow: { color: theme.subtleText, fontSize: 11, fontWeight: '600' },
  seatRankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 5,
  },
  seatRankPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  seatRankText: { fontSize: 10.5, fontWeight: '800' },
  seatTapHint: { color: theme.accent, fontSize: 10, fontWeight: '700' },
});