import {
  Activity,
  ArrowLeft,
  Clock,
  HelpCircle,
  Home,
  Menu,
  Play,
  Shield,
  Sparkles,
  Star,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  BattingLeaderKey,
  computeLeagueLeaders,
  computeLeagueStandings,
  computeTeamStats,
  countUserExpiringContracts,
  formatDateReadable,
  formatEra,
  formatGb,
  formatIp,
  formatMonthYear,
  formatPct,
  formatWhip,
  getRoundDisplayName,
  getUserDivisionRank,
  LeaderEntry,
  OFFSEASON_TOTAL_DAYS,
  OFFSEASON_TOTAL_WEEKS,
  peekNextStarter,
  PitchingLeaderKey,
  TeamStatsRow,
  velocityToMph,
} from '../baseballEngine';
import type {
  CalendarDay,
  GameHighlightTag,
  Player,
  PlayoffSeries,
  ScheduledGame,
  SeasonState,
  StandingRow,
} from '../baseballTypes';
import {
  ALL_STAR_DAY,
  DivisionName,
  getContrastText,
  LeagueId,
  MIN_PRO_HITTERS,
  MIN_PRO_PITCHERS,
  REGULAR_SEASON_GAMES,
  resolveTeamPalette,
  SEASON_YEAR,
  THEME,
  TRADE_DEADLINE_DAY,
  TRADE_DEADLINE_DAY_INDEX,
} from '../constants';
import {computeTeamDefenseProfile} from '../defenseEngine';
import {
  formatCreditsM,
  formatSalaryM,
  getTeamPayroll,
} from '../franchiseEngine';
import {
  getDilemmaCategoryBadgeStyle,
  getGMReputationBadgeSpec,
} from '../dilemmaEngine';
import {
  getScheduledStartingPitcher,
  getUserLineupInjuryLockout,
} from '../lineupInjuryGuard';
import {
  getScoutedPlayerView,
  isPlayerInjured,
  ScoutedPlayerView,
} from '../staffEngine';
import {getTradeDeadlineStatus} from '../tradeEngine';
import {
  getPitcherStamina,
  getRelieverFreshnessStatus,
  sortBullpenByFreshness,
} from '../utils/bullpenFatigue';
import {gameAudio} from '../utils/helper';
import {
  evaluateProRosterLegality,
  partitionPitchingStaff,
} from '../utils/rosterLegality';
import {
  ComputedHitterStats,
  computeHitterStats,
  computeLeagueHitterWoba,
  formatRate,
  formatRatePct,
  formatRC,
  formatSbPct,
  formatWAR,
} from '../utils/hitterStats';
import {getPlayerParkRunFactor} from '../utils/parkWar';
import {
  ComputedPitcherStats,
  computeLeaguePitcherEra,
  computePitcherStats,
  formatBAA,
  formatERA,
  formatFIP,
  formatIP,
  formatPitcherWAR,
  formatRate2,
} from '../utils/pitcherStats';
import {
  getDefaultTablePrefs,
  getVisibleColumnsForTable,
  isTableCustomized,
  loadRosterColumnsConfig,
  moveColumnInPrefs,
  RosterColumnMeta,
  RosterColumnsConfig,
  RosterTableKey,
  saveRosterColumnsConfig,
  swapColumnsInPrefs,
  toggleColumnVisibilityInPrefs,
} from '../utils/rosterColumns';
import type {LeagueWireFilter} from '../baseballTypes';
import type {SaveSlotId} from '../saveSlotsStorage';
import {
  BellSvg,
  HeroDiamondArtwork,
  HexClubCrest,
  SquareClubBadge,
} from './ClubBadges';
import type {MusicPlaylistController} from '../utils/musicPlaylistManager';
import {SafeAssetImage} from './DashboardModals';
import {deltaPillStyle} from './DilemmaModal';
import {FanSentimentIconBadge} from './FanSentimentBadge';
import {SeasonLeagueWireDigestCard} from './LeagueWireDigest';
import {MusicPlayerPanel} from './MusicPlayerWidget';
import {PlayerPortrait} from './PlayerPortrait';
import {ColumnsSlidersIcon, RosterColumnsModal} from './RosterColumnsModal';
import {SaveDiskSvg, TransferArrowsSvg} from './SaveBackupModal';
import {HeadScoutBanner} from './StaffPanel';

// ============================================================================
// ATTRIBUTE TIER PILL & HIGHLIGHT CHIP HELPERS (DARK SLATE)
// ============================================================================

function ratingPillStyle(val: number): React.CSSProperties {
  if (val >= 80) {
    return {
      backgroundColor: THEME.emeraldSoft,
      color: THEME.emerald,
      borderColor: THEME.emeraldBorder,
    };
  }
  if (val >= 65) {
    return {
      backgroundColor: THEME.surfaceRecessed,
      color: THEME.inkPrimary,
      borderColor: THEME.borderHairline,
    };
  }
  return {
    backgroundColor: '#0E1722',
    color: THEME.inkMuted,
    borderColor: '#1C2A3A',
  };
}

function highlightChipStyle(tag: GameHighlightTag): React.CSSProperties {
  switch (tag) {
    case 'ALL-STAR':
    case 'WALK-OFF':
      return {
        backgroundColor: THEME.goldSoft,
        color: THEME.gold,
        borderColor: THEME.goldBorder,
      };
    case 'SHUTOUT':
      return {
        backgroundColor: THEME.emeraldSoft,
        color: THEME.emerald,
        borderColor: THEME.emeraldBorder,
      };
    case '10+ K GEM':
      return {
        backgroundColor: THEME.infoBg,
        color: THEME.infoText,
        borderColor: THEME.infoBorder,
      };
    case 'POSTSEASON':
      return {
        backgroundColor: 'rgba(245, 158, 11, 0.22)',
        color: '#FDE68A',
        borderColor: THEME.goldBorder,
      };
    case 'SLUGFEST':
      return {
        backgroundColor: THEME.crimsonSoft,
        color: THEME.crimson,
        borderColor: THEME.crimsonBorder,
      };
    default:
      return {
        backgroundColor: THEME.surfaceRecessed,
        color: THEME.inkSecondary,
        borderColor: THEME.borderHairline,
      };
  }
}

// ============================================================================
// 1A. SEASON -> CLUBHOUSE HUB VIEW (CLEAN, FOCUSED, MINIMAL SCROLL)
// ============================================================================

function TasksChecklistSvg({
  size = 12,
  color = 'currentColor',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0">
      <path d="M9 6h11" />
      <path d="M9 12h11" />
      <path d="M9 18h11" />
      <path d="M3.5 6l1.5 1.5 2.5-2.5" />
      <path d="M3.5 12l1.5 1.5 2.5-2.5" />
      <path d="M3.5 18l1.5 1.5 2.5-2.5" />
    </svg>
  );
}

function DailyTasksGiftSvg({
  size = 12,
  color = 'currentColor',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0">
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13" />
      <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
      <path d="M7.5 8a2.5 2.5 0 0 1 0-5C9.5 3 11 5.5 12 8c1-2.5 2.5-5 4.5-5a2.5 2.5 0 0 1 0 5" />
    </svg>
  );
}

export interface SeasonUtilityControlsConfig {
  unreadCount: number;
  activeTasksCount: number;
  urgentTasksCount?: number;
  staffAlertTotal: number;
  pendingOffersCount: number;
  hasInboxPriority: boolean;
  isMenuOpen: boolean;
  audioController: MusicPlaylistController;
  assistOn: boolean;
  activeSaveName?: string;
  activeSlotId: SaveSlotId | null;
  lastSavedTimeLabel?: string;
  trainingPointsBalance?: number;
  onOpenDailyTasks?: () => void;
  onOpenInbox: () => void;
  onOpenTasks: () => void;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onSaveFranchise: () => void;
  onOpenSaveBackup: () => void;
  onToggleAssist: () => void;
  onOpenClubSwitcher: () => void;
  onOpenHowToPlay: () => void;
  onReturnToSeasonSelector: () => void;
}

export function ClubhouseView({
  season,
  onSimDay,
  onSimWeek,
  onAdvanceOffseasonDay,
  onAdvanceOffseasonWeek,
  onFinishOffseason,
  onOpenDraftRoom,
  onPlayGameDay,
  onWatchAllStarGameDay,
  onOpenFinale,
  onOpenSchedule,
  onOpenLineups,
  onOpenFreeAgents,
  onOpenTrade,
  onOpenLeagueWire,
  onOpenPlayerCard,
  seasonControls,
  isMobile,
}: {
  season: SeasonState;
  onSimDay: () => void;
  onSimWeek: () => void | Promise<void>;
  onAdvanceOffseasonDay?: () => void;
  onAdvanceOffseasonWeek?: () => void;
  onFinishOffseason?: () => void;
  onOpenDraftRoom: () => void;
  onPlayGameDay: (gameId: string) => void;
  onWatchAllStarGameDay: () => void;
  onOpenFinale: () => void;
  onOpenSchedule: () => void;
  onOpenLineups?: () => void;
  onOpenFreeAgents?: () => void;
  onOpenTrade?: () => void;
  onOpenLeagueWire?: (
    filter: LeagueWireFilter,
    openPowerRankings?: boolean,
  ) => void;
  onOpenPlayerCard?: (player: Player, teamId?: string) => void;
  seasonControls?: SeasonUtilityControlsConfig;
  isMobile: boolean;
}) {
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const [confirmFinishOffseason, setConfirmFinishOffseason] = useState(false);
  const isUtilityMenuOpen = Boolean(seasonControls?.isMenuOpen);
  const onCloseUtilityMenu = seasonControls?.onCloseMenu;

  useEffect(() => {
    setConfirmFinishOffseason(false);
  }, [season.phase, season.offseasonDay]);

  useEffect(() => {
    if (!isUtilityMenuOpen || !onCloseUtilityMenu) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        menuContainerRef.current &&
        target &&
        !menuContainerRef.current.contains(target)
      ) {
        onCloseUtilityMenu();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
    };
  }, [isUtilityMenuOpen, onCloseUtilityMenu]);

  const userTeam = season.teams[season.userTeamId];
  const pal = resolveTeamPalette(userTeam);
  const activeDay =
    season.calendarDays[season.currentDayIndex] ??
    season.calendarDays[season.calendarDays.length - 1];

  const activeUserGame = useMemo(() => {
    if (!activeDay) return null;
    for (const gId of activeDay.gameIds) {
      const g = season.games[gId];
      if (
        g &&
        (g.awayTeamId === season.userTeamId ||
          g.homeTeamId === season.userTeamId)
      ) {
        return g;
      }
    }
    return null;
  }, [activeDay, season.games, season.userTeamId]);

  const userStanding = useMemo(
    () => getUserDivisionRank(season.teams, season.userTeamId),
    [season.teams, season.userTeamId],
  );

  const gamesPlayedCount = (userTeam?.wins ?? 0) + (userTeam?.losses ?? 0);
  const currentSeasonDay = Math.max(1, (season.currentDayIndex ?? 0) + 1);
  const isActiveDraftDay =
    Boolean(activeDay?.isDraftDay) && season.draft?.status !== 'COMPLETED';
  const isActiveAllStarDay = Boolean(activeDay?.isAllStarDay);

  const isOffseason = season.phase === 'OFFSEASON';
  const offseasonDay = Math.max(
    1,
    Math.min(OFFSEASON_TOTAL_DAYS, season.offseasonDay ?? 1),
  );
  const offseasonWeek = Math.max(
    1,
    Math.min(
      OFFSEASON_TOTAL_WEEKS,
      season.offseasonWeek ?? Math.ceil(offseasonDay / 7),
    ),
  );
  const offseasonPct = Math.round((offseasonDay / OFFSEASON_TOTAL_DAYS) * 100);
  const isFinalOffseasonDay = offseasonDay >= OFFSEASON_TOTAL_DAYS;
  const expiringSummary = useMemo(
    () => countUserExpiringContracts(season),
    [season],
  );
  const recentOffseasonLog = season.offseasonLog ?? [];

  const seasonNumber = (season.seasonHistory?.length ?? 0) + 1;
  const seasonNumPadded = String(seasonNumber).padStart(2, '0');
  const phaseUpperLabel = isOffseason
    ? `OFF-SEASON · WK ${offseasonWeek}/${OFFSEASON_TOTAL_WEEKS}`
    : season.phase === 'COMPLETED'
      ? 'SEASON COMPLETE'
      : season.phase === 'POSTSEASON'
        ? `POSTSEASON · ${getRoundDisplayName(season.postseason?.round ?? 'WC').toUpperCase()}`
        : isActiveDraftDay
          ? 'DRAFT DAY'
          : isActiveAllStarDay || activeDay?.isAllStarBreak
            ? 'ALL-STAR BREAK'
            : 'REGULAR SEASON';

  const heroHeadline = isOffseason
    ? `BUILD YOUR ${season.year} ROSTER.`
    : season.phase === 'COMPLETED'
      ? season.postseason?.championTeamId === season.userTeamId
        ? 'DIAMOND CLASSIC CHAMPIONS.'
        : 'SEASON IN THE BOOKS.'
      : season.phase === 'POSTSEASON'
        ? 'OCTOBER BASEBALL.'
        : isActiveDraftDay
          ? 'DRAFT DAY IS LIVE.'
          : isActiveAllStarDay || activeDay?.isAllStarBreak
            ? 'MID-SEASON CLASSIC.'
            : gamesPlayedCount === 0
              ? 'GET READY FOR OPENING DAY.'
              : gamesPlayedCount >= 130
                ? 'CHASE THE PENNANT.'
                : userTeam && userTeam.wins >= userTeam.losses
                  ? 'KEEP THE MOMENTUM.'
                  : 'TURN THE TIDE.';

  const rankSuffix =
    userStanding.rank === 1
      ? '1ST'
      : userStanding.rank === 2
        ? '2ND'
        : userStanding.rank === 3
          ? '3RD'
          : `${userStanding.rank}TH`;

  const streakDisplay = userTeam?.streakType
    ? `${userTeam.streakType}${userTeam.streakCount}`
    : '—';

  const awayClub = activeUserGame
    ? season.teams[activeUserGame.awayTeamId]
    : null;
  const homeClub = activeUserGame
    ? season.teams[activeUserGame.homeTeamId]
    : null;
  const awayStarter = awayClub
    ? awayClub.id === season.userTeamId
      ? (getScheduledStartingPitcher(awayClub) ?? peekNextStarter(awayClub))
      : peekNextStarter(awayClub)
    : null;
  const homeStarter = homeClub
    ? homeClub.id === season.userTeamId
      ? (getScheduledStartingPitcher(homeClub) ?? peekNextStarter(homeClub))
      : peekNextStarter(homeClub)
    : null;

  const dilemmaState = season.dilemmaState;
  const dilemmaHistory = dilemmaState?.history ?? [];
  const pendingFollowUpsCount = dilemmaState?.pendingFollowUps?.length ?? 0;
  const repBadge = getGMReputationBadgeSpec(dilemmaState?.reputationTitle);

  return (
    <div
      data-testid="clubhouse-hub-view"
      className="relative grid grid-cols-1 lg:grid-cols-12 gap-3 lg:items-stretch">
      {/* Scrollable Top-Right Utility Controls (Main Season Screen ONLY — Scrolls Naturally With Page) */}
      {seasonControls && (
        <div
          ref={menuContainerRef}
          data-testid="season-hero-utility-controls"
          className="absolute top-0 right-0 z-40 flex flex-col items-end gap-1.5">
          {/* Top Row: Notification Bell (Inbox Only) + Hamburger Menu */}
          <div className="flex items-center gap-1.5">
            {/* Notification Bell Icon Pill (Inbox Alerts Only) */}
            <button
              type="button"
              data-testid="header-inbox-bell"
              onClick={() => {
                seasonControls.onCloseMenu();
                seasonControls.onOpenInbox();
              }}
              aria-label={`Open Inbox (${seasonControls.unreadCount} unread)`}
              title={`Inbox (${seasonControls.unreadCount} unread)`}
              className="relative min-h-[38px] w-[42px] rounded-xl bg-[#121C27]/90 backdrop-blur-md border border-[#334860] hover:border-white/35 hover:bg-[#1A2838] text-[#F3F7FB] flex items-center justify-center transition-colors shadow-lg shrink-0">
              <BellSvg size={16} />
              {seasonControls.unreadCount > 0 ? (
                <span
                  data-testid="header-inbox-unread-badge"
                  className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[9.5px] font-mono font-extrabold leading-none flex items-center justify-center ring-2 ring-[#0A1118]"
                  style={{
                    backgroundColor:
                      seasonControls.pendingOffersCount > 0
                        ? THEME.gold
                        : THEME.emerald,
                    color: '#0A1118',
                  }}>
                  {seasonControls.unreadCount > 99
                    ? '99+'
                    : seasonControls.unreadCount}
                </span>
              ) : (
                seasonControls.hasInboxPriority && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ring-[#0A1118]"
                    style={{backgroundColor: pal.accentColor}}
                  />
                )
              )}
            </button>

            {/* Hamburger Menu Button Pill */}
            <button
              type="button"
              data-testid="header-menu-button"
              aria-label={
                seasonControls.isMenuOpen ? 'Close Menu' : 'Open Menu'
              }
              aria-expanded={seasonControls.isMenuOpen}
              aria-haspopup="menu"
              title="Franchise Menu"
              onClick={() => {
                gameAudio.playCrispClick();
                seasonControls.onToggleMenu();
              }}
              className="min-h-[38px] w-[42px] rounded-xl bg-[#121C27]/90 backdrop-blur-md border border-[#334860] hover:border-white/35 hover:bg-[#1A2838] text-[#F3F7FB] flex items-center justify-center transition-colors shadow-lg shrink-0"
              style={
                seasonControls.isMenuOpen
                  ? {borderColor: pal.accentColor}
                  : undefined
              }>
              {seasonControls.isMenuOpen ? (
                <X size={17} />
              ) : (
                <Menu size={17} />
              )}
            </button>
          </div>

          {/* Compact INBOX Button Directly Below Notification Bell + Hamburger Pair */}
          <button
            type="button"
            data-testid="header-tasks-button"
            onClick={() => {
              seasonControls.onCloseMenu();
              seasonControls.onOpenTasks();
            }}
            aria-label="Open Inbox"
            title="Open Inbox"
            className="w-[90px] h-[30px] box-border leading-none px-2 rounded-xl bg-[#121C27]/90 backdrop-blur-md border hover:bg-[#1A2838] active:scale-[0.98] text-[#F3F7FB] inline-flex items-center justify-center gap-1 transition-colors shadow-lg shrink-0"
            style={{
              borderColor:
                (seasonControls.urgentTasksCount ?? 0) > 0
                  ? THEME.crimsonBorder
                  : seasonControls.activeTasksCount > 0
                    ? THEME.goldBorder
                    : '#334860',
            }}>
            <span className="inline-flex items-center gap-1 min-w-0">
              <TasksChecklistSvg
                size={11}
                color={
                  (seasonControls.urgentTasksCount ?? 0) > 0
                    ? THEME.crimson
                    : seasonControls.activeTasksCount > 0
                      ? THEME.gold
                      : THEME.emerald
                }
              />
              <span className="text-[9.5px] font-mono font-extrabold uppercase tracking-wide leading-none">
                INBOX
              </span>
            </span>
          </button>

          {/* Hamburger Dropdown Menu (positioned directly below top Bell + Hamburger row, never clipped) */}
          {seasonControls.isMenuOpen && (
            <div
              role="menu"
              aria-label="Franchise Menu"
              data-testid="season-hamburger-dropdown"
              className="absolute right-0 top-[44px] z-50 w-72 sm:w-80 max-w-[calc(100vw-24px)] max-h-[calc(100dvh-118px)] overflow-y-auto touch-auto rounded-2xl border p-2.5 shadow-2xl space-y-1.5 backdrop-blur-xl"
              style={{
                backgroundColor: 'rgba(13, 21, 30, 0.98)',
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              {seasonControls.activeSaveName && (
                <div
                  className="px-2.5 py-1.5 mb-1 border-b flex items-center justify-between gap-2"
                  style={{borderColor: THEME.borderHairline}}>
                  <span
                    className="text-[11px] font-bold truncate"
                    style={{color: THEME.inkPrimary}}>
                    {seasonControls.activeSaveName}
                  </span>
                  {seasonControls.activeSlotId !== null && (
                    <span
                      className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        color: pal.accentColor,
                      }}>
                      S{seasonControls.activeSlotId}
                    </span>
                  )}
                </div>
              )}

              {/* Save Franchise with Last-Saved Timestamp */}
              <button
                type="button"
                role="menuitem"
                data-testid="menu-save-franchise"
                onClick={() => {
                  seasonControls.onSaveFranchise();
                  seasonControls.onCloseMenu();
                }}
                className="w-full min-h-[44px] px-2.5 py-2 rounded-xl border text-left flex items-center gap-2.5 transition-colors hover:brightness-110"
                style={{
                  backgroundColor: THEME.emeraldSoft,
                  borderColor: THEME.emeraldBorder,
                  color: THEME.emerald,
                }}>
                <SaveDiskSvg size={15} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold leading-tight">
                    Save Franchise
                  </div>
                  <div
                    data-testid="menu-last-saved-timestamp"
                    className="text-[10px] font-mono font-semibold opacity-90 truncate mt-0.5"
                    style={{color: THEME.inkPrimary}}>
                    {seasonControls.lastSavedTimeLabel
                      ? `Last saved: ${seasonControls.lastSavedTimeLabel}`
                      : 'Auto-save active'}
                  </div>
                </div>
              </button>

              {/* Export / Import Save */}
              <button
                type="button"
                role="menuitem"
                data-testid="menu-export-import-save"
                onClick={() => {
                  seasonControls.onCloseMenu();
                  seasonControls.onOpenSaveBackup();
                }}
                className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border text-left flex items-center gap-2.5 text-xs font-bold transition-colors hover:brightness-110"
                style={{
                  backgroundColor: THEME.infoBg,
                  borderColor: THEME.infoBorder,
                  color: THEME.infoText,
                }}>
                <TransferArrowsSvg size={15} />
                <span>Export / Import Save</span>
              </button>

              {/* Audio Settings & In-Game Music Player / Playlist Panel */}
              <MusicPlayerPanel
                controller={seasonControls.audioController}
                accentColor={pal.accentColor}
                badgeBg={pal.badgeBg}
                compact
                testIdPrefix="menu-audio"
              />

              {/* Secondary Utilities (Assist, How to Play, Switch Club) */}
              <div
                className="pt-1 mt-1 border-t grid grid-cols-2 gap-1"
                style={{borderColor: THEME.borderHairline}}>
                <button
                  type="button"
                  role="menuitem"
                  onClick={seasonControls.onToggleAssist}
                  className="min-h-[36px] px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors hover:bg-[#1A2838]"
                  style={{
                    backgroundColor: seasonControls.assistOn
                      ? THEME.emeraldSoft
                      : THEME.surfaceRecessed,
                    borderColor: seasonControls.assistOn
                      ? THEME.emeraldBorder
                      : THEME.borderHairline,
                    color: seasonControls.assistOn
                      ? THEME.emerald
                      : THEME.inkSecondary,
                  }}>
                  <Sparkles size={12} />
                  <span>
                    Assist: {seasonControls.assistOn ? 'On' : 'Off'}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    seasonControls.onCloseMenu();
                    seasonControls.onOpenHowToPlay();
                  }}
                  className="min-h-[36px] px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors hover:bg-[#1A2838]"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkSecondary,
                  }}>
                  <HelpCircle size={12} />
                  <span>Guide</span>
                </button>
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  seasonControls.onCloseMenu();
                  seasonControls.onOpenClubSwitcher();
                }}
                className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl border text-left flex items-center gap-2.5 text-xs font-semibold transition-colors hover:bg-[#1A2838]"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                <Shield size={14} />
                <span>Switch Club</span>
              </button>

              {/* Return to Season Selector */}
              <div
                className="pt-1 mt-1 border-t"
                style={{borderColor: THEME.borderHairline}}>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-return-season-selector"
                  onClick={() => {
                    seasonControls.onCloseMenu();
                    seasonControls.onReturnToSeasonSelector();
                  }}
                  className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border text-left flex items-center gap-2.5 text-xs font-bold transition-colors hover:bg-[#2A2212]"
                  style={{
                    backgroundColor: THEME.goldSoft,
                    borderColor: THEME.goldBorder,
                    color: THEME.gold,
                  }}>
                  <Home size={15} />
                  <span>Return to Season Selector</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          1. CLUBHOUSE HERO BANNER (Portrait #1 · Landscape Left lg:col-span-6)
          ===================================================================== */}
      <section
        className="lg:col-span-6 flex flex-col gap-2 min-w-0"
        data-testid="clubhouse-hero-section">
        <div className="flex flex-wrap items-end content-end justify-between gap-1.5 min-h-[74px] pr-[98px] lg:pr-0 min-w-0">
            <div className="w-full sm:w-auto min-w-0 flex flex-col justify-center">
              <div
                className="text-[9.5px] sm:text-[10px] font-mono font-semibold uppercase tracking-wider sm:tracking-widest"
                style={{color: isOffseason ? THEME.gold : THEME.inkSecondary}}>
                {isOffseason
                  ? `${season.year} OFF-SEASON · WEEK ${offseasonWeek} OF ${OFFSEASON_TOTAL_WEEKS} · DAY ${offseasonDay}/${OFFSEASON_TOTAL_DAYS}`
                  : `DAY ${currentSeasonDay} · G ${gamesPlayedCount}/${REGULAR_SEASON_GAMES} · ${phaseUpperLabel}`}
              </div>
              <h1
                className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight leading-none mt-0.5"
                style={{
                  fontFamily: THEME.fontDisplay,
                  color: THEME.inkPrimary,
                }}>
                YOUR CLUBHOUSE
              </h1>
            </div>

            <div className="flex flex-nowrap items-center gap-1 min-w-0 max-w-full">
              {seasonControls &&
                (() => {
                  const tpBalance = seasonControls.trainingPointsBalance ?? 0;
                  return (
                    <button
                      type="button"
                      data-testid="header-daily-tasks-button"
                      onClick={() => {
                        seasonControls.onCloseMenu();
                        seasonControls.onOpenDailyTasks?.();
                      }}
                      aria-label="Daily Tasks"
                      title="Daily Tasks"
                      className="h-[30px] box-border leading-none px-1 min-[390px]:px-2 sm:px-2.5 rounded-lg border font-mono text-[9.5px] min-[390px]:text-[10px] sm:text-[11px] font-bold uppercase tracking-normal sm:tracking-wider tabular-nums inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:bg-[#1A2838] active:scale-[0.98]"
                      style={{
                        backgroundColor: THEME.cardBg,
                        borderColor: THEME.borderHairline,
                        color: THEME.inkPrimary,
                      }}>
                      <DailyTasksGiftSvg size={11} color={THEME.gold} />
                      <span className="whitespace-nowrap">DAILY TASKS</span>
                      <span
                        className="hidden sm:inline font-semibold whitespace-nowrap"
                        style={{color: THEME.gold}}>
                        {tpBalance.toLocaleString('en-US')} TP
                      </span>
                    </button>
                  );
                })()}

              <div
                className="h-[30px] box-border leading-none px-2.5 rounded-lg border font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: THEME.emeraldSoft,
                  borderColor: THEME.emeraldBorder,
                  color: THEME.emerald,
                }}>
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{backgroundColor: THEME.emerald}}
                />
                <span className="whitespace-nowrap">
                  SEASON {seasonNumPadded} · {season.year}
                </span>
              </div>
            </div>
          </div>

          {/* Team-Colored Gradient Hero Card */}
          <div
            data-testid="season-hero-banner"
            className="relative flex-1 flex flex-col justify-between rounded-2xl border p-4 sm:p-5 shadow-xl"
            style={{
              background: `linear-gradient(135deg, var(--team-hero-from, ${pal.heroFrom}) 0%, var(--team-hero-to, ${pal.heroTo}) 100%)`,
              borderColor: 'rgba(255,255,255,0.14)',
            }}>
            {/* Clipped Decorative Baseball Diamond Linework Layer */}
            <div className="pointer-events-none select-none absolute inset-0 overflow-hidden rounded-2xl">
              <div className="absolute -right-8 sm:-right-4 -top-4">
                <HeroDiamondArtwork accent={pal.accentColor} />
              </div>
            </div>

            <div className="relative z-10 space-y-1.5">
              <div className="flex items-start gap-2.5 min-w-0">
                {userTeam && (
                  <div className="shrink-0 mt-0.5">
                    <HexClubCrest team={userTeam} size={36} />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-widest max-w-full truncate"
                      style={{
                        backgroundColor: 'rgba(10, 17, 24, 0.45)',
                        color: pal.accentColor,
                        border: `1px solid ${pal.accentColor}44`,
                      }}>
                      {userTeam?.city} {userTeam?.mascot} · {userTeam?.ballpark}
                    </span>
                    {isOffseason ? (
                      <span
                        className="text-[11px] font-mono font-bold whitespace-nowrap"
                        style={{color: '#FDE68A'}}>
                        {season.year} OFF-SEASON · WK {offseasonWeek}/
                        {OFFSEASON_TOTAL_WEEKS}
                      </span>
                    ) : (
                      activeDay && (
                        <span className="text-[11px] font-mono font-semibold text-white/75 whitespace-nowrap">
                          {formatDateReadable(activeDay.dateStr)}, {season.year}
                        </span>
                      )
                    )}
                  </div>

                  <h2
                    className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight leading-[1.0] text-white pt-0.5"
                    style={{fontFamily: THEME.fontDisplay}}>
                    {heroHeadline}
                  </h2>
                </div>
              </div>
              <p className="text-xs sm:text-sm text-white/80 leading-snug line-clamp-2">
                {season.lastSimSummary}
              </p>
            </div>

            {/* Bottom 3-Column Stat Bar */}
            <div
              className="relative z-10 mt-4 pt-3 border-t grid grid-cols-3 gap-2.5 sm:gap-4"
              style={{borderColor: 'rgba(255,255,255,0.14)'}}>
              <div className="min-w-0">
                <div className="text-[9px] sm:text-[10px] font-mono font-semibold uppercase tracking-widest text-white/60">
                  RECORD
                </div>
                <div
                  className="text-xl sm:text-2xl font-extrabold tabular-nums text-white leading-tight mt-0.5"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {userTeam?.wins ?? 0}–{userTeam?.losses ?? 0}
                </div>
              </div>

              <div
                className="border-l pl-2.5 sm:pl-4 min-w-0"
                style={{borderColor: 'rgba(255,255,255,0.12)'}}>
                <div className="text-[9px] sm:text-[10px] font-mono font-semibold uppercase tracking-widest text-white/60">
                  DIVISION RANK
                </div>
                <div
                  className="text-xl sm:text-2xl font-extrabold tabular-nums text-white leading-tight mt-0.5 truncate"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {rankSuffix}{' '}
                  <span className="text-xs sm:text-sm font-bold text-white/75">
                    {userTeam?.league} {userTeam?.division}
                  </span>
                </div>
              </div>

              <div
                className="border-l pl-2.5 sm:pl-4 min-w-0"
                style={{borderColor: 'rgba(255,255,255,0.12)'}}>
                <div className="text-[9px] sm:text-[10px] font-mono font-semibold uppercase tracking-widest text-white/60">
                  STREAK
                </div>
                <div
                  className="text-xl sm:text-2xl font-extrabold tabular-nums leading-tight mt-0.5"
                  style={{
                    fontFamily: THEME.fontDisplay,
                    color:
                      userTeam?.streakType === 'W'
                        ? '#34D399'
                        : userTeam?.streakType === 'L'
                          ? '#FCA5A5'
                          : '#FFFFFF',
                  }}>
                  {streakDisplay}
                </div>
              </div>
            </div>
          </div>
      </section>

      {/* =====================================================================
          2. "UP NEXT" MATCHUP CARD OR 8-WEEK OFF-SEASON CONTROL CARD (lg:col-span-6)
          ===================================================================== */}
      {isOffseason ? (
        <section
          className="lg:col-span-6 flex flex-col gap-1.5 min-w-0"
          data-testid="offseason-control-card">
          <div className="flex items-center justify-between gap-2 lg:min-h-[74px] lg:items-end lg:pb-0.5 lg:pr-[98px]">
            <span
              className="text-[10px] sm:text-[11px] font-mono font-extrabold uppercase tracking-widest inline-flex items-center gap-1.5"
              style={{color: THEME.gold}}>
              <Clock size={12} className="shrink-0" />
              <span>
                {season.year} OFF-SEASON · WEEK {offseasonWeek} OF{' '}
                {OFFSEASON_TOTAL_WEEKS}
              </span>
            </span>
            <span
              className="text-[10px] sm:text-[11px] font-mono font-bold tabular-nums uppercase tracking-wider"
              style={{color: THEME.inkSecondary}}>
              DAY {offseasonDay} OF {OFFSEASON_TOTAL_DAYS}
            </span>
          </div>

          <div
            className="flex-1 flex flex-col justify-between rounded-2xl border p-3.5 sm:p-4 shadow-lg gap-3"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.goldBorder,
            }}>
            <div className="space-y-3">
              {/* Top Progress Header & Bar */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3
                      data-testid="offseason-week-heading"
                      className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-tight text-[#F3F7FB]"
                      style={{fontFamily: THEME.fontDisplay}}>
                      OFF-SEASON · WEEK {offseasonWeek} OF{' '}
                      {OFFSEASON_TOTAL_WEEKS}
                    </h3>
                    <p
                      className="text-[11px] font-mono tabular-nums"
                      style={{color: THEME.inkSecondary}}>
                      Day {offseasonDay} of {OFFSEASON_TOTAL_DAYS} → Opening Day
                      &amp; Free Agency Cutoff
                    </p>
                  </div>
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase tracking-wider border shrink-0"
                    style={
                      isFinalOffseasonDay
                        ? {
                            backgroundColor: THEME.emeraldSoft,
                            borderColor: THEME.emeraldBorder,
                            color: THEME.emerald,
                          }
                        : {
                            backgroundColor: THEME.goldSoft,
                            borderColor: THEME.goldBorder,
                            color: THEME.gold,
                          }
                    }>
                    {isFinalOffseasonDay
                      ? 'WEEK 8 COMPLETE'
                      : `${OFFSEASON_TOTAL_DAYS - offseasonDay}d TO OPENING DAY`}
                  </span>
                </div>

                <div
                  className="w-full h-2.5 rounded-full overflow-hidden border"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div
                    data-testid="offseason-progress-bar"
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${offseasonPct}%`,
                      background: isFinalOffseasonDay
                        ? THEME.emerald
                        : `linear-gradient(90deg, ${THEME.gold} 0%, ${THEME.emerald} 100%)`,
                    }}
                  />
                </div>
                <div
                  className="flex items-center justify-between text-[9.5px] font-mono tabular-nums"
                  style={{color: THEME.inkMuted}}>
                  <span>Wk 1</span>
                  <span>Wk 4</span>
                  <span>Wk 8 · Free Agency Cutoff</span>
                </div>
              </div>

              {/* Live Expiring Contracts Counter + Quick Links */}
              <div
                data-testid="offseason-expiring-counter"
                className="rounded-xl border p-3 space-y-2"
                style={{
                  backgroundColor:
                    expiringSummary.totalCount > 0
                      ? 'rgba(245, 158, 11, 0.11)'
                      : THEME.emeraldSoft,
                  borderColor:
                    expiringSummary.totalCount > 0
                      ? THEME.goldBorder
                      : THEME.emeraldBorder,
                }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div
                      className="text-xs font-mono font-extrabold uppercase tracking-wider"
                      style={{
                        color:
                          expiringSummary.totalCount > 0
                            ? THEME.gold
                            : THEME.emerald,
                      }}>
                      {expiringSummary.totalCount > 0
                        ? `${expiringSummary.totalCount} EXPIRING ${expiringSummary.totalCount === 1 ? 'CONTRACT' : 'CONTRACTS'} (${expiringSummary.proCount} PRO · ${expiringSummary.minorsCount} MIN)`
                        : '0 EXPIRING CONTRACTS REMAINING'}
                    </div>
                    <p
                      className="text-[11px] leading-snug mt-0.5"
                      style={{color: THEME.inkSecondary}}>
                      {expiringSummary.totalCount > 0
                        ? 'Extend 0-yr players before the end of Week 8 or they will automatically enter Free Agency on Opening Day.'
                        : 'Every player on your Pro & Minor rosters is under contract for the upcoming season.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {onOpenLineups && (
                    <button
                      type="button"
                      data-testid="offseason-manage-roster-btn"
                      onClick={onOpenLineups}
                      className="px-2.5 py-1.5 min-h-[34px] rounded-lg border text-[11px] font-bold transition-colors hover:brightness-110"
                      style={
                        expiringSummary.totalCount > 0
                          ? {
                              backgroundColor: THEME.gold,
                              borderColor: THEME.gold,
                              color: '#0A1118',
                            }
                          : {
                              backgroundColor: THEME.surfaceRecessed,
                              borderColor: THEME.borderStrong,
                              color: THEME.inkPrimary,
                            }
                      }>
                      Manage Roster &amp; Extensions →
                    </button>
                  )}
                  {onOpenFreeAgents && (
                    <button
                      type="button"
                      data-testid="offseason-free-agents-btn"
                      onClick={onOpenFreeAgents}
                      className="px-2.5 py-1.5 min-h-[34px] rounded-lg border text-[11px] font-bold hover:bg-[#1C2C3D] transition-colors"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      Free Agents ({season.freeAgents?.length ?? 0}) →
                    </button>
                  )}
                  {onOpenTrade && (
                    <button
                      type="button"
                      data-testid="offseason-trade-machine-btn"
                      onClick={onOpenTrade}
                      className="px-2.5 py-1.5 min-h-[34px] rounded-lg border text-[11px] font-bold hover:bg-[#1C2C3D] transition-colors"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      Trade Machine →
                    </button>
                  )}
                </div>
              </div>

              {/* Compact Hot Stove Wire Snippet */}
              {recentOffseasonLog.length > 0 && (
                <div
                  data-testid="offseason-hot-stove-feed"
                  className="rounded-xl border px-3 py-2 space-y-1"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div
                    className="text-[9.5px] font-mono font-extrabold uppercase tracking-widest"
                    style={{color: THEME.inkMuted}}>
                    HOT STOVE WIRE
                  </div>
                  <div className="space-y-1 max-h-20 overflow-y-auto touch-auto pr-0.5">
                    {recentOffseasonLog.slice(0, 3).map((entry) => (
                      <div
                        key={entry.id}
                        className="text-[11px] leading-snug flex items-baseline gap-1.5"
                        style={{color: THEME.inkSecondary}}>
                        <span
                          className="font-mono text-[9.5px] font-bold shrink-0 tabular-nums"
                          style={{color: THEME.gold}}>
                          W{entry.week}·D{entry.day}
                        </span>
                        <span className="truncate">{entry.headline}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Off-Season Advancement & Start Season Controls */}
            <div className="space-y-2">
              {confirmFinishOffseason && expiringSummary.totalCount > 0 && (
                <div
                  data-testid="offseason-finish-confirm-bar"
                  className="rounded-xl border p-2.5 space-y-2"
                  style={{
                    backgroundColor: THEME.crimsonSoft,
                    borderColor: THEME.crimsonBorder,
                  }}>
                  <div
                    className="text-xs font-bold leading-snug"
                    style={{color: THEME.crimson}}>
                    {expiringSummary.totalCount} unextended{' '}
                    {expiringSummary.totalCount === 1
                      ? 'player will'
                      : 'players will'}{' '}
                    enter Free Agency immediately when Opening Day begins.
                    Proceed?
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="offseason-confirm-finish-btn"
                      onClick={() => {
                        setConfirmFinishOffseason(false);
                        onFinishOffseason?.();
                      }}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg font-extrabold text-xs uppercase tracking-wide"
                      style={{
                        backgroundColor: THEME.emerald,
                        color: '#0A1118',
                      }}>
                      Confirm · Start {season.year} Season
                    </button>
                    <button
                      type="button"
                      data-testid="offseason-cancel-finish-btn"
                      onClick={() => setConfirmFinishOffseason(false)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border font-bold text-xs"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="offseason-advance-day-btn"
                  disabled={isFinalOffseasonDay}
                  onClick={() => onAdvanceOffseasonDay?.()}
                  className="px-2.5 py-2 min-h-[44px] rounded-xl border font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors hover:bg-[#1C2C3D] active:scale-[0.98] disabled:opacity-45"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  <Zap size={13} color={THEME.gold} className="shrink-0" />
                  <span>ADVANCE 1 DAY</span>
                </button>
                <button
                  type="button"
                  data-testid="offseason-advance-week-btn"
                  disabled={isFinalOffseasonDay}
                  onClick={() => onAdvanceOffseasonWeek?.()}
                  className="px-2.5 py-2 min-h-[44px] rounded-xl border font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors hover:bg-[#1C2C3D] active:scale-[0.98] disabled:opacity-45"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  <span>ADVANCE 1 WEEK</span>
                </button>
              </div>

              <button
                type="button"
                data-testid={
                  isFinalOffseasonDay
                    ? 'offseason-start-season-btn'
                    : 'offseason-finish-btn'
                }
                onClick={() => {
                  if (
                    expiringSummary.totalCount > 0 &&
                    !confirmFinishOffseason
                  ) {
                    setConfirmFinishOffseason(true);
                    return;
                  }
                  setConfirmFinishOffseason(false);
                  onFinishOffseason?.();
                }}
                className="w-full px-3 py-2.5 min-h-[46px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-opacity hover:opacity-95 active:scale-[0.99] shadow-md whitespace-nowrap"
                style={{
                  backgroundColor: isFinalOffseasonDay
                    ? THEME.emerald
                    : '#EDF4FC',
                  color: '#0A1118',
                }}>
                <Play size={14} fill="currentColor" className="shrink-0" />
                <span>
                  {isFinalOffseasonDay
                    ? `START ${season.year} SEASON (OPENING DAY)`
                    : 'FINISH OFF-SEASON → OPENING DAY'}
                </span>
              </button>
            </div>
          </div>
        </section>
      ) : (
      <section
        className="lg:col-span-6 flex flex-col gap-1.5 min-w-0"
        data-testid="up-next-card">
        <div className="flex items-center justify-between gap-2 lg:min-h-[74px] lg:items-end lg:pb-0.5 lg:pr-[98px]">
          <span
            className="text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-widest"
            style={{color: THEME.inkSecondary}}>
            UP NEXT
          </span>
          <button
            type="button"
            data-testid="clubhouse-full-schedule-link"
            onClick={onOpenSchedule}
            className="text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-wider transition-colors hover:underline"
            style={{color: pal.accentColor}}>
            FULL SCHEDULE ›
          </button>
        </div>

        <div
          className="flex-1 flex flex-col justify-between rounded-2xl border p-3.5 sm:p-4 shadow-lg gap-3"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: isActiveDraftDay
              ? THEME.emeraldBorder
              : isActiveAllStarDay
                ? THEME.goldBorder
                : THEME.borderHairline,
          }}>
          <div className="space-y-3">
            {/* Card Top Meta Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="text-[11px] font-mono font-bold uppercase tracking-wider tabular-nums"
                  style={{color: THEME.inkSecondary}}>
                  DAY {currentSeasonDay}
                  {activeDay
                    ? ` · ${formatDateReadable(activeDay.dateStr)}`
                    : ''}
                </span>
                {activeUserGame?.seriesLabel && (
                  <span
                    className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase"
                    style={{
                      backgroundColor: THEME.goldSoft,
                      color: THEME.gold,
                      border: `1px solid ${THEME.goldBorder}`,
                    }}>
                    {activeUserGame.seriesLabel} · G
                    {activeUserGame.gameNumberInSeries}
                  </span>
                )}
              </div>

              <span
                className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border"
                style={{
                  backgroundColor:
                    season.phase === 'COMPLETED'
                      ? THEME.goldSoft
                      : isActiveDraftDay
                        ? THEME.emeraldSoft
                        : isActiveAllStarDay
                          ? THEME.goldSoft
                          : THEME.emeraldSoft,
                  borderColor:
                    season.phase === 'COMPLETED' || isActiveAllStarDay
                      ? THEME.goldBorder
                      : THEME.emeraldBorder,
                  color:
                    season.phase === 'COMPLETED' || isActiveAllStarDay
                      ? THEME.gold
                      : THEME.emerald,
                }}>
                {season.phase === 'COMPLETED'
                  ? 'FINAL'
                  : isActiveDraftDay
                    ? 'DRAFT LIVE'
                    : isActiveAllStarDay
                      ? 'ALL-STAR'
                      : activeDay?.isOffDay
                        ? 'OFF DAY'
                        : 'TODAY'}
              </span>
            </div>

            {/* Matchup Headline Display */}
            {season.phase === 'COMPLETED' ? (
              <div className="py-2 text-center space-y-1">
                <div
                  className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {season.year} Season Concluded
                </div>
                <p className="text-xs" style={{color: THEME.inkSecondary}}>
                  Review your season summary or advance to {season.year + 1}.
                </p>
              </div>
            ) : isActiveDraftDay ? (
              <div className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-xl border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: THEME.emeraldSoft,
                      borderColor: THEME.emeraldBorder,
                    }}>
                    <Sparkles size={22} color={THEME.emerald} />
                  </div>
                  <div>
                    <div
                      className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight"
                      style={{fontFamily: THEME.fontDisplay}}>
                      {season.year} First-Year Player Draft
                    </div>
                    <p className="text-xs" style={{color: THEME.inkSecondary}}>
                      4 Rounds × 30 Franchises · 120 prospects join Minor League
                      rosters immediately.
                    </p>
                  </div>
                </div>
              </div>
            ) : isActiveAllStarDay ? (
              <div className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <SquareClubBadge team={{id: 'as_west'}} size="lg" />
                  <div>
                    <div
                      className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight"
                      style={{fontFamily: THEME.fontDisplay}}>
                      WEST ALL-STARS{' '}
                      <span className="text-[#64798F] mx-1">AT</span> EAST
                      ALL-STARS
                    </div>
                    <p className="text-xs" style={{color: THEME.inkSecondary}}>
                      Mid-Summer Showcase · {season.allStar?.hostBallpark}
                    </p>
                  </div>
                  <SquareClubBadge team={{id: 'as_east'}} size="lg" />
                </div>
              </div>
            ) : activeUserGame && awayClub && homeClub ? (
              <>
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-3">
                  {/* Away Club (Left Badge + Mascot Only) */}
                  <div className="flex items-center gap-1.5 min-[400px]:gap-2 sm:gap-3 min-w-0">
                    <SquareClubBadge
                      team={awayClub}
                      size="sm"
                      className="min-[400px]:w-9 min-[400px]:h-9 min-[400px]:rounded-xl min-[400px]:text-sm sm:w-12 sm:h-12 sm:text-xl"
                    />
                    <div className="min-w-0">
                      <div
                        data-testid="up-next-away-mascot"
                        className="text-base min-[400px]:text-lg sm:text-2xl font-extrabold uppercase tracking-tight leading-none truncate text-[#F3F7FB]"
                        style={{fontFamily: THEME.fontDisplay}}>
                        {awayClub.mascot}
                      </div>
                      <div
                        className="text-[9.5px] min-[400px]:text-[10.5px] sm:text-xs font-mono tabular-nums tracking-tight sm:tracking-normal mt-1 whitespace-nowrap truncate"
                        style={{color: THEME.inkSecondary}}>
                        {awayClub.wins}-{awayClub.losses} · AWAY
                      </div>
                    </div>
                  </div>

                  {/* Center VS + Home Ballpark Name */}
                  <div
                    data-testid="up-next-center-vs"
                    className="flex flex-col items-center justify-center text-center px-0.5 sm:px-2 shrink-0 max-w-[82px] min-[400px]:max-w-[104px] sm:max-w-[152px]">
                    <span
                      className="text-xs sm:text-sm font-mono font-extrabold uppercase tracking-widest leading-none"
                      style={{color: THEME.inkPrimary}}>
                      VS
                    </span>
                    <span
                      data-testid="up-next-ballpark-name"
                      className="mt-1 text-[8.5px] min-[400px]:text-[9.5px] sm:text-[10px] font-mono font-semibold uppercase tracking-wider leading-tight text-center line-clamp-2"
                      style={{color: THEME.inkSecondary}}>
                      {homeClub.ballparkState?.name ||
                        homeClub.ballpark ||
                        `${homeClub.city} Park`}
                    </span>
                  </div>

                  {/* Home Club (Mascot Only + Right Badge) */}
                  <div className="flex items-center justify-end gap-1.5 min-[400px]:gap-2 sm:gap-3 min-w-0 text-right">
                    <div className="min-w-0">
                      <div
                        data-testid="up-next-home-mascot"
                        className="text-base min-[400px]:text-lg sm:text-2xl font-extrabold uppercase tracking-tight leading-none truncate text-[#F3F7FB]"
                        style={{fontFamily: THEME.fontDisplay}}>
                        {homeClub.mascot}
                      </div>
                      <div
                        className="text-[9.5px] min-[400px]:text-[10.5px] sm:text-xs font-mono tabular-nums tracking-tight sm:tracking-normal mt-1 whitespace-nowrap truncate"
                        style={{color: THEME.inkSecondary}}>
                        {homeClub.wins}-{homeClub.losses} · HOME
                      </div>
                    </div>
                    <SquareClubBadge
                      team={homeClub}
                      size="sm"
                      className="min-[400px]:w-9 min-[400px]:h-9 min-[400px]:rounded-xl min-[400px]:text-sm sm:w-12 sm:h-12 sm:text-xl"
                    />
                  </div>
                </div>

                {/* Unboxed Starting Pitchers Row */}
                {(awayStarter || homeStarter) && (
                  <div
                    data-testid="up-next-starters-card"
                    className="border-t border-[#223142]/80 pt-2.5 mt-3 flex items-start justify-between gap-3">
                    {awayStarter ? (
                      <div className="flex-1 min-w-0 text-left">
                        <div className="text-[10px] font-semibold tracking-wider text-[#8BA0B5] uppercase leading-tight">
                          STARTER
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0 mt-0.5">
                          <button
                            type="button"
                            data-testid="up-next-away-starter-btn"
                            title={`View ${awayStarter.name} Player Card`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenPlayerCard?.(awayStarter, awayClub.id);
                            }}
                            className="text-sm font-bold text-[#F3F7FB] hover:text-[var(--team-accent)] hover:underline active:opacity-80 text-left truncate py-1 -my-1 min-w-0 max-w-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline">
                            {awayStarter.name}
                          </button>
                          {isPlayerInjured(awayStarter) &&
                            awayStarter.injury && (
                              <span
                                title={`${awayStarter.injury.type} (${awayStarter.injury.daysRemaining}d remaining)`}
                                className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-extrabold border leading-none"
                                style={{
                                  backgroundColor: THEME.crimsonSoft,
                                  borderColor: THEME.crimsonBorder,
                                  color: THEME.crimson,
                                }}>
                                IL ({awayStarter.injury.daysRemaining}d)
                              </span>
                            )}
                        </div>
                        <div
                          data-testid="up-next-away-starter-stats"
                          className="text-[10px] sm:text-[11px] font-mono tabular-nums tracking-tight sm:tracking-normal text-[#8BA0B5] mt-0.5 whitespace-nowrap truncate">
                          {awayStarter.pitching.g} GP ·{' '}
                          {awayStarter.pitching.w}-{awayStarter.pitching.l} ·{' '}
                          {formatEra(awayStarter.pitching)} ERA
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 min-w-0" />
                    )}

                    {homeStarter ? (
                      <div className="flex-1 min-w-0 text-right">
                        <div className="text-[10px] font-semibold tracking-wider text-[#8BA0B5] uppercase leading-tight">
                          STARTER
                        </div>
                        <div className="flex items-center justify-end gap-1.5 min-w-0 mt-0.5">
                          {isPlayerInjured(homeStarter) &&
                            homeStarter.injury && (
                              <span
                                title={`${homeStarter.injury.type} (${homeStarter.injury.daysRemaining}d remaining)`}
                                className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-extrabold border leading-none"
                                style={{
                                  backgroundColor: THEME.crimsonSoft,
                                  borderColor: THEME.crimsonBorder,
                                  color: THEME.crimson,
                                }}>
                                IL ({homeStarter.injury.daysRemaining}d)
                              </span>
                            )}
                          <button
                            type="button"
                            data-testid="up-next-home-starter-btn"
                            title={`View ${homeStarter.name} Player Card`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenPlayerCard?.(homeStarter, homeClub.id);
                            }}
                            className="text-sm font-bold text-[#F3F7FB] hover:text-[var(--team-accent)] hover:underline active:opacity-80 text-right truncate py-1 -my-1 min-w-0 max-w-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline">
                            {homeStarter.name}
                          </button>
                        </div>
                        <div
                          data-testid="up-next-home-starter-stats"
                          className="text-[10px] sm:text-[11px] font-mono tabular-nums tracking-tight sm:tracking-normal text-[#8BA0B5] mt-0.5 whitespace-nowrap truncate">
                          {homeStarter.pitching.g} GP ·{' '}
                          {homeStarter.pitching.w}-{homeStarter.pitching.l} ·{' '}
                          {formatEra(homeStarter.pitching)} ERA
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 min-w-0" />
                    )}
                  </div>
                )}
              </>
            ) : (
              <div
                className="rounded-xl border p-3.5 text-sm"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkSecondary,
                }}>
                {activeDay?.isAllStarBreak
                  ? 'All-Star Break — Official East & West All-Star rosters announced.'
                  : activeDay?.isOffDay
                    ? 'Scheduled League Travel & Rest Day — Pitchers recover stamina across all 30 clubs.'
                    : season.phase === 'POSTSEASON'
                      ? 'Other Postseason series are active today.'
                      : 'No club game scheduled on this date.'}
              </div>
            )}
          </div>

          <div className="space-y-2">
            {season.phase === 'COMPLETED' ? (
              <button
                type="button"
                onClick={onOpenFinale}
                className="w-full px-3 py-2.5 min-h-[46px] rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-opacity hover:opacity-95 shadow-md whitespace-nowrap"
                style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                <Trophy size={16} className="shrink-0" />
                <span>OPEN SEASON SUMMARY</span>
              </button>
            ) : (
              <>
                {/* 3-Column Utility & Sim Row Directly Above Primary Play Game CTA */}
                <div
                  data-testid="up-next-action-row"
                  className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    data-testid="up-next-lineups-button"
                    onClick={() => onOpenLineups?.()}
                    className="px-1.5 sm:px-2.5 py-2 min-h-[44px] rounded-xl border font-bold text-[11px] sm:text-xs uppercase tracking-tight sm:tracking-wider flex items-center justify-center gap-1 sm:gap-1.5 transition-colors hover:bg-[#1C2C3D] active:scale-[0.98] min-w-0 whitespace-nowrap"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderStrong,
                      color: THEME.inkPrimary,
                    }}>
                    <Shield size={13} className="shrink-0 max-[359px]:hidden" />
                    <span className="truncate">LINEUPS</span>
                  </button>

                  <button
                    type="button"
                    onClick={onSimDay}
                    data-testid="simulate-day-button"
                    className="px-1.5 sm:px-2.5 py-2 min-h-[44px] rounded-xl border font-bold text-[11px] sm:text-xs uppercase tracking-tight sm:tracking-wider flex items-center justify-center gap-1 sm:gap-1.5 transition-colors hover:bg-[#1C2C3D] active:scale-[0.98] min-w-0 whitespace-nowrap"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderStrong,
                      color: THEME.inkPrimary,
                    }}>
                    <Zap
                      size={13}
                      color={pal.accentColor}
                      className="shrink-0 max-[359px]:hidden"
                    />
                    <span className="truncate">
                      {isActiveDraftDay
                        ? 'SIM DRAFT'
                        : isActiveAllStarDay
                          ? 'SIM ASG'
                          : 'SIM DAY'}
                    </span>
                    {!isMobile && (
                      <span className="hidden xl:inline text-[9px] font-mono px-1 py-0.5 rounded bg-white/10 text-[#8BA0B5] shrink-0">
                        SPC
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onSimWeek}
                    data-testid="simulate-week-button"
                    className="px-1.5 sm:px-2.5 py-2 min-h-[44px] rounded-xl border font-bold text-[11px] sm:text-xs uppercase tracking-tight sm:tracking-wider flex items-center justify-center gap-1 sm:gap-1.5 transition-colors hover:bg-[#1C2C3D] active:scale-[0.98] min-w-0 whitespace-nowrap"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderStrong,
                      color: THEME.inkPrimary,
                    }}>
                    <span className="truncate">
                      {season.phase === 'POSTSEASON' ? 'SIM ROUND' : 'SIM WEEK'}
                    </span>
                  </button>
                </div>

                {/* Full-Width Primary CTA Button */}
                {isActiveDraftDay ? (
                  <button
                    type="button"
                    onClick={onOpenDraftRoom}
                    data-testid="enter-draft-room-button"
                    className="w-full px-3 py-2.5 min-h-[46px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-opacity hover:opacity-95 active:scale-[0.99] shadow-md whitespace-nowrap"
                    style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                    <Sparkles size={15} className="shrink-0" />
                    <span>DRAFT ROOM</span>
                  </button>
                ) : isActiveAllStarDay && !season.allStar?.played ? (
                  <button
                    type="button"
                    onClick={onWatchAllStarGameDay}
                    data-testid="play-gameday-button"
                    className="w-full px-3 py-2.5 min-h-[46px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-opacity hover:opacity-95 active:scale-[0.99] shadow-md whitespace-nowrap"
                    style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                    <Play size={14} fill="currentColor" className="shrink-0" />
                    <span>PLAY ALL-STAR</span>
                  </button>
                ) : activeUserGame && !activeUserGame.played ? (
                  <button
                    type="button"
                    onClick={() => onPlayGameDay(activeUserGame.id)}
                    data-testid="play-gameday-button"
                    className="w-full px-3 py-2.5 min-h-[46px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-opacity hover:opacity-95 active:scale-[0.99] shadow-md whitespace-nowrap"
                    style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                    <Play size={14} fill="currentColor" className="shrink-0" />
                    <span>PLAY GAME</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onSimDay}
                    data-testid="advance-day-button"
                    className="w-full px-3 py-2.5 min-h-[46px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-opacity hover:opacity-95 active:scale-[0.99] shadow-md whitespace-nowrap"
                    style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                    <Play size={14} fill="currentColor" className="shrink-0" />
                    <span>ADVANCE</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </section>
      )}

      {/* =====================================================================
          2B. LIVE "LEAGUE WIRE & WEEKLY DIGEST" CARD (lg:col-span-12)
          ===================================================================== */}
      {onOpenLeagueWire && (
        <SeasonLeagueWireDigestCard
          season={season}
          onOpenLeagueWire={onOpenLeagueWire}
        />
      )}

      {/* =====================================================================
          3. SCROLLABLE "FRONT OFFICE LOG" & LIVE GM REPUTATION STYLE (lg:col-span-12)
          ===================================================================== */}
      <section
        data-testid="front-office-log-card"
        className="lg:col-span-12 rounded-2xl border overflow-hidden shadow-lg min-w-0"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        {/* Card Header: Title + GM Style Badge + Resolved Count (X/15) */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Shield size={14} color={pal.accentColor} className="shrink-0" />
            <h2
              className="text-sm sm:text-base font-extrabold uppercase tracking-wider leading-none"
              style={{
                fontFamily: THEME.fontDisplay,
                color: THEME.inkPrimary,
              }}>
              FRONT OFFICE LOG
            </h2>
            {pendingFollowUpsCount > 0 && (
              <span
                className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-bold uppercase tracking-wider whitespace-nowrap"
                style={{
                  backgroundColor: THEME.goldSoft,
                  borderColor: THEME.goldBorder,
                  color: THEME.gold,
                }}>
                {pendingFollowUpsCount} Active{' '}
                {pendingFollowUpsCount === 1 ? 'Tracker' : 'Trackers'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <span
              data-testid="home-gm-reputation-badge"
              title={repBadge.tagline}
              className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider whitespace-nowrap"
              style={{
                backgroundColor: repBadge.bg,
                borderColor: repBadge.border,
                color: repBadge.color,
              }}>
              {repBadge.shortTag}
            </span>
            <span
              data-testid="front-office-log-count"
              className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold tabular-nums whitespace-nowrap"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              {dilemmaHistory.length}/15
            </span>
          </div>
        </div>

        {/* Scrollable Decision History List (Newest First, Max 15 Entries) */}
        <div className="p-2.5 sm:p-3">
          {dilemmaHistory.length === 0 ? (
            <p
              data-testid="front-office-log-empty"
              className="text-xs px-1 py-1.5"
              style={{color: THEME.inkSecondary}}>
              No Front Office decisions logged yet — dilemmas arrive as the
              season unfolds.
            </p>
          ) : (
            <div
              data-testid="front-office-log-list"
              className="max-h-56 overflow-y-auto pr-1 touch-auto space-y-2">
              {dilemmaHistory.slice(0, 15).map((item) => {
                const catStyle = getDilemmaCategoryBadgeStyle(item.category);
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border px-3 py-2.5 space-y-1.5 transition-colors hover:bg-[#182534]"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase tracking-wider shrink-0"
                          style={{
                            backgroundColor: catStyle.bg,
                            borderColor: catStyle.border,
                            color: catStyle.color,
                          }}>
                          {item.categoryLabel}
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-[#F3F7FB] truncate">
                          {item.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] tabular-nums">
                        <span
                          className="px-1.5 py-0.5 rounded border font-extrabold"
                          style={{
                            backgroundColor: THEME.cardBg,
                            borderColor: THEME.borderStrong,
                            color: pal.accentColor,
                          }}>
                          OPT {item.chosenKey}
                        </span>
                        <span style={{color: THEME.inkMuted}}>
                          D{item.dayIndex + 1} ·{' '}
                          {formatDateReadable(item.dateStr)}
                        </span>
                      </div>
                    </div>

                    <div
                      className="text-[11px] leading-snug"
                      style={{color: THEME.inkSecondary}}>
                      {item.chosenTitle}
                    </div>

                    {item.deltas.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {item.deltas.map((d, dIdx) => (
                          <span
                            key={`${item.id}_d_${dIdx}`}
                            className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-bold tabular-nums leading-none"
                            style={deltaPillStyle(d.tone)}>
                            {d.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 1B. SEASON -> SCHEDULE VIEW (MONTHLY CALENDAR GRID + DAILY SCOREBOARD)
// ============================================================================

export function ScheduleView({
  season,
  selectedDayIndex,
  onSelectDay,
  onSimToProspectRelease,
  onSimToDraft,
  onOpenDraftRoom,
  onSimToAllStar,
  onPlayGameDay,
  onWatchAllStarGameDay,
  onSimulateAllStar,
  onOpenAllStarModal,
  onOpenTrade,
  onOpenBoxScore,
  onReturnToOverview,
}: {
  season: SeasonState;
  selectedDayIndex: number;
  onSelectDay: (idx: number) => void;
  onSimToProspectRelease: () => void | Promise<void>;
  onSimToDraft: () => void | Promise<void>;
  onOpenDraftRoom: () => void;
  onSimToAllStar: () => void | Promise<void>;
  onPlayGameDay: (gameId: string) => void;
  onWatchAllStarGameDay: () => void;
  onSimulateAllStar: () => void;
  onOpenAllStarModal: () => void;
  onOpenTrade?: () => void;
  onOpenBoxScore: (game: ScheduledGame) => void;
  onReturnToOverview?: () => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  const pal = resolveTeamPalette(userTeam);
  const activeDay =
    season.calendarDays[season.currentDayIndex] ??
    season.calendarDays[season.calendarDays.length - 1];
  const inspectedDay = season.calendarDays[selectedDayIndex] ?? activeDay;

  const availableMonths = useMemo(() => {
    const set = new Set<number>();
    season.calendarDays.forEach((d) => set.add(d.month));
    return Array.from(set).sort((a, b) => a - b);
  }, [season.calendarDays]);

  const [viewedMonth, setViewedMonth] = useState<number>(
    inspectedDay?.month ?? activeDay?.month ?? 3,
  );

  const inspectedMonth = inspectedDay?.month ?? 3;
  useEffect(() => {
    setViewedMonth(inspectedMonth);
  }, [selectedDayIndex, inspectedMonth]);

  const effectiveMonth = availableMonths.includes(viewedMonth)
    ? viewedMonth
    : inspectedMonth;

  const monthDays = useMemo(
    () => season.calendarDays.filter((d) => d.month === effectiveMonth),
    [season.calendarDays, effectiveMonth],
  );

  const leadingEmptyCells = monthDays[0]?.dayOfWeek ?? 0;

  const inspectedGames = useMemo(() => {
    if (!inspectedDay) return [];
    const list = inspectedDay.gameIds
      .map((id) => season.games[id])
      .filter((g): g is ScheduledGame => Boolean(g));
    list.sort((a, b) => {
      const aUser =
        a.awayTeamId === season.userTeamId ||
        a.homeTeamId === season.userTeamId
          ? 0
          : 1;
      const bUser =
        b.awayTeamId === season.userTeamId ||
        b.homeTeamId === season.userTeamId
          ? 0
          : 1;
      return aUser - bUser;
    });
    return list;
  }, [inspectedDay, season.games, season.userTeamId]);

  const monthIdxPos = availableMonths.indexOf(effectiveMonth);

  const handleJumpMonth = (delta: number) => {
    const nextPos = monthIdxPos + delta;
    if (nextPos >= 0 && nextPos < availableMonths.length) {
      setViewedMonth(availableMonths[nextPos]);
    }
  };

  const syncAndSelectDay = (day: CalendarDay) => {
    setViewedMonth(day.month);
    onSelectDay(day.dayIndex);
  };

  const beforeDraft =
    season.phase === 'REGULAR' &&
    season.draft?.status === 'UPCOMING' &&
    season.currentDayIndex < season.draftDayIndex;
  const tradeDeadline = getTradeDeadlineStatus(season);
  const isInspectedTradeDeadline = Boolean(
    inspectedDay &&
      (inspectedDay.isTradeDeadlineDay ||
        inspectedDay.dayIndex === TRADE_DEADLINE_DAY_INDEX),
  );
  const showJumpToday = Boolean(
    inspectedDay && activeDay && inspectedDay.dayIndex !== activeDay.dayIndex,
  );

  return (
    <div data-testid="schedule-view" className="space-y-2.5">
      {/* Sleek Top Back-Navigation Row (No Global Header, No Sim Controls) */}
      {(onReturnToOverview || showJumpToday) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {onReturnToOverview ? (
            <button
              type="button"
              data-testid="schedule-back-to-overview"
              onClick={onReturnToOverview}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D] transition-colors shrink-0"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              <ArrowLeft size={14} className="shrink-0" />
              <span>Overview</span>
            </button>
          ) : (
            <span />
          )}

          {showJumpToday && activeDay && (
            <button
              type="button"
              data-testid="schedule-jump-today"
              onClick={() => syncAndSelectDay(activeDay)}
              className="min-h-[36px] px-2.5 py-1 rounded-xl border text-[11px] font-mono font-bold hover:bg-[#1C2C3D] transition-colors shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: pal.accentColor,
              }}>
              Today ({formatDateReadable(activeDay.dateStr)})
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* =====================================================================
            LEFT COLUMN (lg:col-span-7): MONTHLY CALENDAR GRID
            ===================================================================== */}
        <div id="monthly-calendar-section" className="lg:col-span-7 min-w-0">
          {/* Monthly Calendar Card */}
        <section
          className="rounded-2xl border overflow-hidden shadow-lg"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          {/* Month Header & Switcher */}
          <div
            className="px-3 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleJumpMonth(-1)}
                disabled={monthIdxPos <= 0}
                aria-label="Previous Month"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center font-bold disabled:opacity-35 hover:bg-[#1C2C3D]"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                ‹
              </button>
              <h2
                className="text-lg sm:text-xl font-extrabold uppercase tracking-tight min-w-[136px] text-center"
                style={{fontFamily: THEME.fontDisplay}}>
                {formatMonthYear(effectiveMonth, season.year)}
              </h2>
              <button
                type="button"
                onClick={() => handleJumpMonth(1)}
                disabled={monthIdxPos >= availableMonths.length - 1}
                aria-label="Next Month"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center font-bold disabled:opacity-35 hover:bg-[#1C2C3D]"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                ›
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {availableMonths.map((m) => {
                const label = new Date(SEASON_YEAR, m, 1).toLocaleDateString(
                  'en-US',
                  {month: 'short'},
                );
                const active = m === effectiveMonth;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setViewedMonth(m)}
                    className="px-2 py-1 rounded-md text-[11px] font-mono font-bold transition-colors"
                    style={{
                      backgroundColor: active ? pal.badgeBg : 'transparent',
                      color: active
                        ? getContrastText(pal.badgeBg)
                        : THEME.inkSecondary,
                    }}>
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact 2-Row Calendar Event Legend */}
          <div
            data-testid="schedule-milestone-legend"
            className="px-2.5 sm:px-4 py-1.5 border-b flex flex-col gap-1 overflow-x-hidden"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkSecondary,
            }}>
            {/* Row 1: Active Day · D40 Prospects Open · ★ D90 All-Star Game */}
            <div
              data-testid="schedule-legend-row-1"
              className="flex items-center flex-nowrap gap-x-2.5 sm:gap-x-3.5 text-[10px] sm:text-[11px] font-medium whitespace-nowrap min-w-0">
              <span className="inline-flex items-center gap-1 shrink-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: pal.accentColor,
                    boxShadow: `0 0 0 1.5px ${pal.accentColor}44`,
                  }}
                />
                <span>Active Day</span>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span
                  className="px-1 py-[1px] rounded border font-mono font-bold text-[9px] leading-tight shrink-0"
                  style={{
                    backgroundColor: THEME.infoBg,
                    borderColor: THEME.infoBorder,
                    color: THEME.infoText,
                  }}>
                  D40
                </span>
                <span>Prospects Open</span>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span
                  className="px-1 py-[1px] rounded border font-mono font-bold text-[9px] leading-tight shrink-0"
                  style={{
                    backgroundColor: THEME.goldSoft,
                    borderColor: THEME.goldBorder,
                    color: THEME.gold,
                  }}>
                  ★ D{ALL_STAR_DAY}
                </span>
                <span>All-Star Game</span>
              </span>
            </div>

            {/* Row 2: D100 Trade Deadline · D110 Draft Day */}
            <div
              data-testid="schedule-legend-row-2"
              className="flex items-center flex-nowrap gap-x-3 sm:gap-x-4 text-[10px] sm:text-[11px] font-medium whitespace-nowrap min-w-0">
              <span className="inline-flex items-center gap-1 shrink-0">
                <span
                  className="px-1 py-[1px] rounded border font-mono font-bold text-[9px] leading-tight shrink-0"
                  style={{
                    backgroundColor: THEME.crimsonSoft,
                    borderColor: THEME.crimsonBorder,
                    color: THEME.crimson,
                  }}>
                  D{TRADE_DEADLINE_DAY}
                </span>
                <span>Trade Deadline</span>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span
                  className="px-1 py-[1px] rounded font-mono font-bold text-[9px] leading-tight shrink-0"
                  style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                  D110
                </span>
                <span>Draft Day</span>
              </span>
            </div>
          </div>

          {/* Weekday Headers */}
          <div
            className="grid grid-cols-7 border-b text-[10px] sm:text-[11px] font-mono font-semibold uppercase tracking-wider text-center"
            style={{
              backgroundColor: '#0E1722',
              borderColor: THEME.borderHairline,
              color: THEME.inkMuted,
            }}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((wd) => (
              <div key={wd} className="py-1.5">
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar Cells */}
          <div
            className="grid grid-cols-7 gap-px"
            style={{backgroundColor: THEME.borderHairline}}>
            {Array.from({length: leadingEmptyCells}, (_, idx) => (
              <div
                key={`empty-${idx}`}
                className="min-h-[48px] sm:min-h-[56px] xl:min-h-[60px]"
                style={{backgroundColor: '#0B131C'}}
              />
            ))}

            {monthDays.map((day) => {
              const userGame = day.gameIds
                .map((id) => season.games[id])
                .find(
                  (g) =>
                    g &&
                    (g.awayTeamId === season.userTeamId ||
                      g.homeTeamId === season.userTeamId),
                );
              const isActiveSimDay =
                day.dayIndex === season.currentDayIndex &&
                season.phase !== 'COMPLETED';
              const isInspected = day.dayIndex === inspectedDay?.dayIndex;
              const isTradeDeadlineDay =
                Boolean(day.isTradeDeadlineDay) ||
                day.dayIndex === TRADE_DEADLINE_DAY_INDEX;

              let oppCode = '';
              let prefix = '';
              let outcome: 'W' | 'L' | null = null;
              let scoreText = '';

              if (userGame) {
                const isHome = userGame.homeTeamId === season.userTeamId;
                const opp =
                  season.teams[
                    isHome ? userGame.awayTeamId : userGame.homeTeamId
                  ];
                oppCode = opp?.code ?? '';
                prefix = isHome ? 'vs' : '@';
                if (userGame.played) {
                  const uS = isHome ? userGame.homeScore : userGame.awayScore;
                  const oS = isHome ? userGame.awayScore : userGame.homeScore;
                  outcome = uS > oS ? 'W' : 'L';
                  scoreText = `${uS}-${oS}`;
                }
              }

              return (
                <button
                  key={day.dateStr}
                  type="button"
                  onClick={() => onSelectDay(day.dayIndex)}
                  className="min-h-[48px] sm:min-h-[56px] xl:min-h-[60px] p-1 sm:p-1.5 text-left flex flex-col justify-between transition-colors relative focus:outline-none hover:bg-[#182636]"
                  style={{
                    backgroundColor: day.isDraftDay
                      ? '#102C28'
                      : day.isAllStarDay
                        ? '#2A2210'
                        : isInspected
                          ? pal.heroFrom
                          : isTradeDeadlineDay
                            ? '#2B1419'
                            : day.isProspectReleaseDay
                              ? '#112538'
                              : day.isOffDay
                                ? '#0E1721'
                                : THEME.cardBg,
                    boxShadow: isActiveSimDay
                      ? `inset 0 0 0 2px ${pal.accentColor}`
                      : isInspected
                        ? 'inset 0 0 0 2px #F3F7FB'
                        : day.isDraftDay
                          ? `inset 0 0 0 1.5px ${THEME.emerald}`
                          : day.isAllStarDay
                            ? `inset 0 0 0 1.5px ${THEME.gold}`
                            : isTradeDeadlineDay
                              ? `inset 0 0 0 1.5px ${THEME.crimson}`
                              : day.isProspectReleaseDay
                                ? `inset 0 0 0 1.5px ${THEME.infoText}`
                                : undefined,
                  }}>
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="text-[11px] sm:text-xs font-mono font-bold tabular-nums"
                      style={{
                        color: day.isDraftDay
                          ? THEME.emerald
                          : day.isAllStarDay
                            ? THEME.gold
                            : isTradeDeadlineDay
                              ? THEME.crimson
                              : day.isProspectReleaseDay
                                ? THEME.infoText
                                : isActiveSimDay
                                  ? pal.accentColor
                                  : THEME.inkSecondary,
                      }}>
                      {day.dayOfMonth}
                    </span>
                    {isActiveSimDay && (
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{backgroundColor: pal.accentColor}}
                      />
                    )}
                    {day.isProspectReleaseDay && !isActiveSimDay && (
                      <span
                        title="Day 40: Draft Prospects Unlock"
                        className="px-1 py-[1px] rounded text-[8px] font-mono font-bold leading-none"
                        style={{
                          backgroundColor: THEME.infoText,
                          color: '#0A1118',
                        }}>
                        PROSP
                      </span>
                    )}
                    {isTradeDeadlineDay && !isActiveSimDay && (
                      <span
                        title={`Day ${TRADE_DEADLINE_DAY}: League-Wide Trade Deadline (Final Day for Trades)`}
                        className="px-1 py-[1px] rounded text-[8px] font-mono font-extrabold leading-none"
                        style={{
                          backgroundColor: THEME.crimson,
                          color: '#0A1118',
                        }}>
                        D{TRADE_DEADLINE_DAY}
                      </span>
                    )}
                    {day.isDraftDay && !isActiveSimDay && (
                      <span
                        className="text-[9px] font-mono font-bold leading-none"
                        style={{color: THEME.emerald}}>
                        D110
                      </span>
                    )}
                    {day.isAllStarDay && !isActiveSimDay && (
                      <span
                        title={`Day ${ALL_STAR_DAY}: All-Star Game`}
                        className="text-[9px] font-mono font-bold leading-none"
                        style={{color: THEME.gold}}>
                        D{ALL_STAR_DAY}
                      </span>
                    )}
                    {day.isPostseason && !isActiveSimDay && (
                      <span
                        className="text-[9px] font-mono font-bold"
                        style={{color: THEME.gold}}>
                        PS
                      </span>
                    )}
                  </div>

                  {day.isDraftDay ? (
                    <div className="space-y-0.5">
                      <span
                        className="inline-block px-1 py-0.5 rounded text-[9px] font-mono font-bold leading-none"
                        style={{
                          backgroundColor: THEME.emerald,
                          color: '#0A1118',
                        }}>
                        DRAFT
                      </span>
                      <div
                        className="text-[9px] font-mono font-bold leading-none"
                        style={{color: THEME.emerald}}>
                        {season.draft?.status === 'COMPLETED'
                          ? 'DONE'
                          : '4 RDS'}
                      </div>
                    </div>
                  ) : day.isAllStarDay ? (
                    <div className="space-y-0.5">
                      <span
                        className="inline-block px-1 py-0.5 rounded text-[9px] font-mono font-bold leading-none"
                        style={{
                          backgroundColor: THEME.gold,
                          color: '#0A1118',
                        }}>
                        ★ ASG
                      </span>
                      {season.allStar?.played && season.allStar.game && (
                        <div
                          className="text-[9px] font-mono font-bold leading-none tabular-nums"
                          style={{color: THEME.gold}}>
                          WL {season.allStar.game.awayScore}-
                          {season.allStar.game.homeScore} EL
                        </div>
                      )}
                    </div>
                  ) : day.isOffDay ? (
                    <div
                      className="text-[10px] font-mono uppercase tracking-wider"
                      style={{
                        color: day.isAllStarBreak
                          ? THEME.gold
                          : THEME.inkMuted,
                      }}>
                      {day.isAllStarBreak ? 'ASG BRK' : 'OFF'}
                    </div>
                  ) : userGame ? (
                    <div className="space-y-0.5">
                      <div
                        className="text-[10px] sm:text-[11px] font-mono font-semibold truncate"
                        style={{color: THEME.inkPrimary}}>
                        {prefix} {oppCode}
                      </div>
                      {outcome && (
                        <div
                          className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[9px] sm:text-[10px] font-mono font-bold tabular-nums leading-none"
                          style={{
                            backgroundColor:
                              outcome === 'W'
                                ? THEME.emeraldSoft
                                : THEME.crimsonSoft,
                            color:
                              outcome === 'W' ? THEME.emerald : THEME.crimson,
                          }}>
                          <span>{outcome}</span>
                          <span>{scoreText}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      className="text-[10px] font-mono"
                      style={{color: THEME.inkMuted}}>
                      {day.gameIds.length}g
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* =====================================================================
          RIGHT COLUMN (lg:col-span-5): DAILY SCOREBOARD (BOUNDED INTERNAL SCROLL)
          ===================================================================== */}
      <section
        data-testid="daily-scoreboard-card"
        className="lg:col-span-5 rounded-2xl border overflow-hidden shadow-lg min-w-0"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-4 py-2.5 border-b flex items-center justify-between gap-2"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div>
            <h2
              className="text-lg font-extrabold uppercase tracking-tight leading-tight"
              style={{fontFamily: THEME.fontDisplay}}>
              {inspectedDay?.isDraftDay
                ? 'First-Year Player Draft'
                : inspectedDay?.isAllStarDay
                  ? 'All-Star Showcase'
                  : 'Daily Scoreboard'}
            </h2>
            <p
              className="text-xs font-mono tabular-nums"
              style={{color: THEME.inkSecondary}}>
              {inspectedDay
                ? inspectedDay.isDraftDay
                  ? `${formatDateReadable(inspectedDay.dateStr)} · 4 Rounds (120 Picks)`
                  : inspectedDay.isAllStarDay
                    ? `${formatDateReadable(inspectedDay.dateStr)} · Mid-Summer Classic`
                    : `${formatDateReadable(inspectedDay.dateStr)} · ${inspectedGames.length} ${inspectedGames.length === 1 ? 'Game' : 'Games'}`
                : 'Select a date'}
            </p>
          </div>
          {inspectedGames.some((g) => g.played) && (
            <span
              className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md border shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              Tap for Box Score
            </span>
          )}
        </div>

        <div
          className="divide-y divide-[#223142] max-h-[460px] lg:max-h-[calc(100dvh-165px)] overflow-y-auto touch-auto"
          style={{borderColor: THEME.borderHairline}}>
          {inspectedDay?.isProspectReleaseDay && season.draft && (
            <div
              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b"
              style={{
                backgroundColor: THEME.infoBg,
                borderColor: THEME.infoBorder,
              }}>
              <div className="min-w-0">
                <div
                  className="text-[10px] font-mono font-bold uppercase tracking-wider"
                  style={{color: THEME.infoText}}>
                  Day 40 Milestone · Draft Prospects Open
                </div>
                <div className="text-xs" style={{color: THEME.inkPrimary}}>
                  {season.draft.prospectsPopulated
                    ? 'Draft prospect class is unlocked for manual scouting & 1-on-1 interviews.'
                    : '148 amateur prospects unlock on this date for scouting ahead of Day 110.'}
                </div>
              </div>
              {season.draft.prospectsPopulated ? (
                <button
                  type="button"
                  onClick={onOpenDraftRoom}
                  className="px-3 py-1.5 min-h-[34px] rounded-lg text-[11px] font-bold shrink-0"
                  style={{
                    backgroundColor: THEME.infoText,
                    color: '#0A1118',
                  }}>
                  Open Draft Board →
                </button>
              ) : (
                season.phase === 'REGULAR' && (
                  <button
                    type="button"
                    onClick={onSimToProspectRelease}
                    className="px-3 py-1.5 min-h-[34px] rounded-lg text-[11px] font-bold shrink-0"
                    style={{
                      backgroundColor: THEME.infoText,
                      color: '#0A1118',
                    }}>
                    Sim to Day 40
                  </button>
                )
              )}
            </div>
          )}

          {isInspectedTradeDeadline && (
            <div
              data-testid="calendar-trade-deadline-banner"
              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b"
              style={{
                backgroundColor: THEME.crimsonSoft,
                borderColor: THEME.crimsonBorder,
              }}>
              <div className="min-w-0">
                <div
                  className="text-[10px] font-mono font-extrabold uppercase tracking-wider"
                  style={{color: THEME.crimson}}>
                  Day {TRADE_DEADLINE_DAY} Milestone · League-Wide Trade
                  Deadline
                </div>
                <div className="text-xs" style={{color: THEME.inkPrimary}}>
                  {!tradeDeadline.isOpen
                    ? `Trade Deadline has passed — all 30 PLB rosters are locked until ${season.year + 1}.`
                    : tradeDeadline.isFinalDay
                      ? `FINAL DAY FOR TRADES! Complete any deals today before rosters lock on Day ${TRADE_DEADLINE_DAY + 1}.`
                      : `Final day any PLB club can execute trades (${tradeDeadline.daysRemaining}d remaining).`}
                </div>
              </div>
              {onOpenTrade && (
                <button
                  type="button"
                  onClick={onOpenTrade}
                  className="px-3 py-1.5 min-h-[34px] rounded-lg text-[11px] font-bold shrink-0"
                  style={{
                    backgroundColor: tradeDeadline.isOpen
                      ? THEME.crimson
                      : THEME.surfaceRecessed,
                    color: tradeDeadline.isOpen ? '#0A1118' : THEME.inkPrimary,
                    border: tradeDeadline.isOpen
                      ? undefined
                      : `1px solid ${THEME.crimsonBorder}`,
                  }}>
                  {tradeDeadline.isOpen
                    ? 'Open Trade Machine →'
                    : 'View Trade Log →'}
                </button>
              )}
            </div>
          )}

          {inspectedDay?.isDraftDay && season.draft ? (
            <div className="p-4 space-y-3" style={{backgroundColor: '#102424'}}>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase flex items-center gap-1"
                  style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                  <Sparkles size={11} />
                  Day 110 Draft Event
                </span>
                <span
                  className="text-xs font-mono font-bold"
                  style={{color: THEME.emerald}}>
                  {season.draft.status === 'COMPLETED'
                    ? 'Completed'
                    : season.draft.status === 'ACTIVE'
                      ? 'LIVE NOW'
                      : 'Upcoming'}
                </span>
              </div>
              <div
                className="rounded-xl border p-3 space-y-1.5 text-xs"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.emeraldBorder,
                }}>
                <div className="font-bold text-sm">
                  {season.year} First-Year Player Draft
                </div>
                <p style={{color: THEME.inkSecondary}}>
                  4 rounds × 30 franchises ordered by reverse standings. Every
                  drafted prospect joins their club&apos;s Minor League roster
                  on a rookie contract and starts accumulating live MiLB stats
                  immediately.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onOpenDraftRoom}
                  className="flex-1 min-h-[40px] px-3 rounded-xl font-bold text-xs"
                  style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                  {season.draft.status === 'ACTIVE'
                    ? 'Enter Live Draft Room'
                    : season.draft.status === 'COMPLETED'
                      ? 'View Draft Recap'
                      : season.draft.prospectsPopulated
                        ? 'Open Scouting Board'
                        : 'View Draft Embargo'}
                </button>
                {beforeDraft && (
                  <button
                    type="button"
                    onClick={onSimToDraft}
                    className="flex-1 min-h-[40px] px-3 rounded-xl border font-bold text-xs hover:bg-[#1C2C3D]"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderStrong,
                      color: THEME.inkPrimary,
                    }}>
                    Sim to Draft Day
                  </button>
                )}
              </div>
            </div>
          ) : inspectedDay?.isAllStarDay && season.allStar ? (
            <div className="p-4 space-y-3" style={{backgroundColor: '#1E1B11'}}>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border flex items-center gap-1"
                  style={{
                    backgroundColor: THEME.goldSoft,
                    borderColor: THEME.goldBorder,
                    color: THEME.gold,
                  }}>
                  <Star size={11} fill="currentColor" />
                  All-Star Game (Day {ALL_STAR_DAY})
                </span>
                <span
                  className="text-xs font-mono"
                  style={{color: THEME.inkSecondary}}>
                  {season.allStar.hostBallpark}
                </span>
              </div>

              <div
                className="rounded-xl border p-3 space-y-2"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.goldBorder,
                }}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <SquareClubBadge team={{id: 'as_west'}} size="xs" />
                    <span className="font-bold text-sm">
                      West All-Stars
                    </span>
                  </div>
                  <span className="font-mono font-bold text-base tabular-nums">
                    {season.allStar.played && season.allStar.game
                      ? season.allStar.game.awayScore
                      : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <SquareClubBadge team={{id: 'as_east'}} size="xs" />
                    <span className="font-bold text-sm">
                      East All-Stars
                    </span>
                  </div>
                  <span className="font-mono font-bold text-base tabular-nums">
                    {season.allStar.played && season.allStar.game
                      ? season.allStar.game.homeScore
                      : '—'}
                  </span>
                </div>
                {season.allStar.played && season.allStar.mvpPlayerName && (
                  <div
                    className="pt-2 border-t text-xs font-medium flex items-center gap-1.5"
                    style={{
                      borderColor: THEME.borderHairline,
                      color: THEME.gold,
                    }}>
                    <Trophy size={13} color={THEME.gold} />
                    <span>
                      MVP: <strong>{season.allStar.mvpPlayerName}</strong> (
                      {season.allStar.mvpTeamCode}) —{' '}
                      {season.allStar.mvpStatLine}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onOpenAllStarModal}
                  className="flex-1 min-h-[40px] px-3 rounded-xl border font-bold text-xs hover:bg-[#1C2C3D]"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  View All-Star Rosters
                </button>
                {season.allStar.played && season.allStar.game ? (
                  <button
                    type="button"
                    onClick={() => onOpenBoxScore(season.allStar!.game!)}
                    className="flex-1 min-h-[40px] px-3 rounded-xl font-bold text-xs"
                    style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                    All-Star Box Score
                  </button>
                ) : season.currentDayIndex >= season.allStarDayIndex ? (
                  <>
                    <button
                      type="button"
                      onClick={onWatchAllStarGameDay}
                      className="flex-1 min-h-[40px] px-3 rounded-xl font-bold text-xs"
                      style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                      Watch Game Day
                    </button>
                    <button
                      type="button"
                      onClick={onSimulateAllStar}
                      className="min-h-[40px] px-3 rounded-xl border font-bold text-xs"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      Sim Now
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onSimToAllStar}
                    className="flex-1 min-h-[40px] px-3 rounded-xl font-bold text-xs"
                    style={{backgroundColor: THEME.gold, color: '#0A1118'}}>
                    Sim to All-Star Break
                  </button>
                )}
              </div>
            </div>
          ) : inspectedDay?.isOffDay ? (
            <div
              className="p-6 text-center text-sm space-y-2"
              style={{color: THEME.inkSecondary}}>
              <p>
                {inspectedDay.isAllStarBreak
                  ? 'Mid-Summer All-Star Break! Regular season games pause while league All-Stars gather.'
                  : 'League-wide off day. All 30 pitching staffs gain an extra day of rest.'}
              </p>
              {inspectedDay.isAllStarBreak && (
                <button
                  type="button"
                  onClick={onOpenAllStarModal}
                  className="px-3.5 py-2 rounded-xl border font-bold text-xs"
                  style={{
                    backgroundColor: THEME.goldSoft,
                    borderColor: THEME.goldBorder,
                    color: THEME.gold,
                  }}>
                  Inspect All-Star Rosters
                </button>
              )}
            </div>
          ) : inspectedGames.length === 0 ? (
            <div
              className="p-6 text-center text-sm"
              style={{color: THEME.inkSecondary}}>
              No games scheduled on this date.
            </div>
          ) : (
            inspectedGames.map((game) => {
              const away = season.teams[game.awayTeamId];
              const home = season.teams[game.homeTeamId];
              if (!away || !home) return null;
              const isUserGame =
                away.id === season.userTeamId ||
                home.id === season.userTeamId;
              const awayWon = game.played && game.awayScore > game.homeScore;
              const homeWon = game.played && game.homeScore > game.awayScore;
              const userWon =
                isUserGame &&
                game.played &&
                ((away.id === season.userTeamId && awayWon) ||
                  (home.id === season.userTeamId && homeWon));
              const canLaunchGameDay =
                !game.played && game.dayIndex === season.currentDayIndex;

              return (
                <div
                  key={game.id}
                  className="px-3.5 py-3 min-h-[56px] transition-colors hover:bg-[#16222F]"
                  style={{
                    backgroundColor: isUserGame ? pal.heroTo : THEME.cardBg,
                    borderColor: THEME.borderHairline,
                    boxShadow: isUserGame
                      ? `inset 3px 0 0 ${pal.accentColor}`
                      : undefined,
                  }}>
                  {game.seriesLabel && (
                    <div
                      className="text-[10px] font-mono font-bold uppercase tracking-wider mb-1"
                      style={{color: THEME.gold}}>
                      {game.seriesLabel} · Game {game.gameNumberInSeries}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    {/* Away / Home Rows */}
                    <button
                      type="button"
                      disabled={!game.played}
                      onClick={() => {
                        if (game.played) onOpenBoxScore(game);
                      }}
                      className={`flex-1 min-w-0 space-y-1.5 text-left ${game.played ? 'cursor-pointer' : 'cursor-default'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <SquareClubBadge team={away} size="xs" />
                          <span
                            className={`text-sm truncate ${awayWon || !game.played ? 'font-bold' : 'font-medium'}`}
                            style={{
                              color:
                                game.played && !awayWon
                                  ? THEME.inkSecondary
                                  : THEME.inkPrimary,
                            }}>
                            {away.city} {away.mascot}
                          </span>
                          <span
                            className="text-[11px] font-mono tabular-nums shrink-0"
                            style={{color: THEME.inkMuted}}>
                            ({away.wins}-{away.losses})
                          </span>
                        </div>
                        <span
                          className="text-sm font-mono font-bold tabular-nums w-6 text-right"
                          style={{
                            color: awayWon
                              ? THEME.emerald
                              : THEME.inkSecondary,
                          }}>
                          {game.played ? game.awayScore : '—'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <SquareClubBadge team={home} size="xs" />
                          <span
                            className={`text-sm truncate ${homeWon || !game.played ? 'font-bold' : 'font-medium'}`}
                            style={{
                              color:
                                game.played && !homeWon
                                  ? THEME.inkSecondary
                                  : THEME.inkPrimary,
                            }}>
                            {home.city} {home.mascot}
                          </span>
                          <span
                            className="text-[11px] font-mono tabular-nums shrink-0"
                            style={{color: THEME.inkMuted}}>
                            ({home.wins}-{home.losses})
                          </span>
                        </div>
                        <span
                          className="text-sm font-mono font-bold tabular-nums w-6 text-right"
                          style={{
                            color: homeWon
                              ? THEME.emerald
                              : THEME.inkSecondary,
                          }}>
                          {game.played ? game.homeScore : '—'}
                        </span>
                      </div>
                    </button>

                    {/* Right Status / Action Pill */}
                    <div
                      className="pl-2.5 border-l flex flex-col items-end justify-center min-w-[78px] shrink-0"
                      style={{borderColor: THEME.borderHairline}}>
                      {game.played ? (
                        <button
                          type="button"
                          onClick={() => onOpenBoxScore(game)}
                          className="flex flex-col items-end">
                          {isUserGame ? (
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-mono font-bold"
                              style={{
                                backgroundColor: userWon
                                  ? THEME.emeraldSoft
                                  : THEME.crimsonSoft,
                                color: userWon
                                  ? THEME.emerald
                                  : THEME.crimson,
                              }}>
                              {userWon ? 'WIN' : 'LOSS'}
                            </span>
                          ) : (
                            <span
                              className="text-[10px] font-mono font-semibold uppercase"
                              style={{color: THEME.inkMuted}}>
                              {game.innings > 9 ? `F/${game.innings}` : 'FINAL'}
                            </span>
                          )}
                          <span
                            className="text-[11px] font-semibold mt-1"
                            style={{color: pal.accentColor}}>
                            Box →
                          </span>
                        </button>
                      ) : canLaunchGameDay ? (
                        <button
                          type="button"
                          onClick={() => onPlayGameDay(game.id)}
                          className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1"
                          style={{
                            backgroundColor: isUserGame
                              ? '#EDF4FC'
                              : THEME.surfaceRecessed,
                            color: isUserGame ? '#0A1118' : THEME.inkPrimary,
                            border: isUserGame
                              ? 'none'
                              : `1px solid ${THEME.borderStrong}`,
                          }}>
                          <Activity size={11} />
                          <span>{isUserGame ? 'Play' : 'Watch'}</span>
                        </button>
                      ) : (
                        <span
                          className="text-[10px] font-mono uppercase"
                          style={{color: THEME.inkMuted}}>
                          Scheduled
                        </span>
                      )}
                    </div>
                  </div>

                  {game.played && (
                    <div
                      className="mt-2 pt-1.5 border-t flex flex-wrap items-center justify-between gap-1.5 text-[11px]"
                      style={{borderColor: THEME.borderHairline}}>
                      <span
                        className="font-mono truncate"
                        style={{color: THEME.inkSecondary}}>
                        W: {game.winningPitcher} · L: {game.losingPitcher}
                        {game.savePitcher ? ` · SV: ${game.savePitcher}` : ''}
                      </span>
                      {game.highlights.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {game.highlights.slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded border"
                              style={highlightChipStyle(tag)}>
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
      </div>
    </div>
  );
}

// ============================================================================
// 2. STANDINGS VIEW (DARK SLATE — UNIFIED 30-TEAM OVERALL OR DIVISION + WC)
// ============================================================================

export function StandingsView({
  season,
  onInspectRoster,
}: {
  season: SeasonState;
  onInspectRoster: (teamId: string) => void;
}) {
  const [leagueFilter, setLeagueFilter] = useState<'ALL' | LeagueId>('ALL');
  const userTeam = season.teams[season.userTeamId];
  const userPal = resolveTeamPalette(userTeam);

  const eastStandings = useMemo(
    () => computeLeagueStandings(season.teams, 'East'),
    [season.teams],
  );
  const westStandings = useMemo(
    () => computeLeagueStandings(season.teams, 'West'),
    [season.teams],
  );

  const combinedOverallRows = useMemo(() => {
    const allRows: StandingRow[] = [
      ...eastStandings.divisions.North,
      ...eastStandings.divisions.Central,
      ...eastStandings.divisions.South,
      ...westStandings.divisions.North,
      ...westStandings.divisions.Central,
      ...westStandings.divisions.South,
    ];
    allRows.sort((a, b) => {
      const pctA = a.wins + a.losses > 0 ? a.wins / (a.wins + a.losses) : 0.5;
      const pctB = b.wins + b.losses > 0 ? b.wins / (b.wins + b.losses) : 0.5;
      if (Math.abs(pctB - pctA) > 0.00001) return pctB - pctA;
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.diff !== a.diff) return b.diff - a.diff;
      if (b.rs !== a.rs) return b.rs - a.rs;
      return a.team.city.localeCompare(b.team.city);
    });
    const leader = allRows[0];
    return allRows.map((row, idx) => ({
      row,
      overallRank: idx + 1,
      overallGb:
        idx === 0 || !leader
          ? 0
          : Math.max(
              0,
              (leader.wins - row.wins + (row.losses - leader.losses)) / 2,
            ),
    }));
  }, [eastStandings, westStandings]);

  const anyGamesPlayed = useMemo(
    () =>
      combinedOverallRows.some(
        ({row}) => row.wins > 0 || row.losses > 0,
      ),
    [combinedOverallRows],
  );

  const singleLeagueToShow =
    leagueFilter === 'East'
      ? {id: 'East' as LeagueId, title: 'East League', data: eastStandings}
      : leagueFilter === 'West'
        ? {id: 'West' as LeagueId, title: 'West League', data: westStandings}
        : null;

  const divisions: DivisionName[] = ['North', 'Central', 'South'];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="min-w-0">
          <h2
            className="text-2xl font-extrabold uppercase tracking-tight"
            style={{fontFamily: THEME.fontDisplay}}>
            {leagueFilter === 'ALL'
              ? 'Overall League Standings'
              : 'League & Division Standings'}
          </h2>
          <p className="text-xs" style={{color: THEME.inkSecondary}}>
            {leagueFilter === 'ALL'
              ? 'All 30 franchises ranked by overall record. Tap any club to view its Pro roster.'
              : '3 division winners + 3 Wild Card clubs per league qualify for the Postseason. Tap any club to view its Pro roster.'}
          </p>
        </div>

        <div
          role="group"
          aria-label="Standings League Filter"
          className="w-full sm:w-auto flex flex-nowrap items-center gap-1 sm:gap-1.5 shrink-0">
          {(['ALL', 'East', 'West'] as const).map((lg) => (
            <button
              key={lg}
              type="button"
              data-testid={`standings-league-filter-${lg}`}
              onClick={() => {
                gameAudio.playCrispClick();
                setLeagueFilter(lg);
              }}
              className="flex-auto sm:flex-none px-1.5 min-[360px]:px-2 sm:px-3 py-1.5 min-h-[38px] sm:min-h-[40px] rounded-xl text-[10.5px] min-[360px]:text-[11px] sm:text-xs font-bold leading-none border transition-colors whitespace-nowrap text-center flex items-center justify-center"
              style={{
                backgroundColor:
                  leagueFilter === lg ? userPal.badgeBg : THEME.cardBg,
                color:
                  leagueFilter === lg
                    ? getContrastText(userPal.badgeBg)
                    : THEME.inkSecondary,
                borderColor:
                  leagueFilter === lg
                    ? userPal.accentColor
                    : THEME.borderHairline,
              }}>
              {lg === 'ALL'
                ? 'Both Leagues'
                : lg === 'East'
                  ? 'East League'
                  : 'West League'}
            </button>
          ))}
        </div>
      </div>

      {leagueFilter === 'ALL' ? (
        <div
          data-testid="combined-standings-table-card"
          className="rounded-2xl border overflow-hidden shadow-lg"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div
            className="px-3 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold uppercase tracking-wider">
                Combined Pro League Standings
              </span>
              <span
                className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkSecondary,
                }}>
                30 Clubs
              </span>
            </div>
            <span
              className="text-[10px] sm:text-[11px] font-mono"
              style={{color: THEME.inkMuted}}>
              GB vs #1 Overall · #1–3 Div Leader · WC Wild Card
            </span>
          </div>

          <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto">
            <table
              data-testid="combined-standings-table"
              className="w-full text-xs tabular-nums whitespace-nowrap">
              <thead>
                <tr
                  className="border-b"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkMuted,
                  }}>
                  <th className="py-1.5 px-2 text-center font-semibold w-9">
                    #
                  </th>
                  <th
                    className="sticky left-0 z-10 py-1.5 px-2.5 text-left font-semibold"
                    style={{backgroundColor: THEME.surfaceRecessed}}>
                    TEAM
                  </th>
                  <th className="py-1.5 px-2 text-right font-semibold">W</th>
                  <th className="py-1.5 px-2 text-right font-semibold">L</th>
                  <th className="py-1.5 px-2 text-right font-semibold">PCT</th>
                  <th className="py-1.5 px-2 text-right font-semibold">GB</th>
                  <th className="py-1.5 px-2 text-right font-semibold">RS</th>
                  <th className="py-1.5 px-2 text-right font-semibold">RA</th>
                  <th className="py-1.5 px-2 text-right font-semibold">DIFF</th>
                  <th className="py-1.5 px-2 text-right font-semibold">L10</th>
                  <th className="py-1.5 px-2.5 text-right font-semibold">
                    STRK
                  </th>
                </tr>
              </thead>
              <tbody style={{fontFamily: THEME.fontMono}}>
                {combinedOverallRows.map(({row, overallRank, overallGb}, idx) => {
                  const isUser = row.team.id === season.userTeamId;
                  const streakPos = row.streak.startsWith('W');
                  const streakNeg = row.streak.startsWith('L');
                  const divInitial = row.team.division.charAt(0).toUpperCase();
                  const rowBg = isUser
                    ? userPal.heroTo
                    : idx % 2 === 1
                      ? '#0F1822'
                      : THEME.cardBg;

                  return (
                    <tr
                      key={row.team.id}
                      data-testid={`combined-standings-row-${row.team.id}`}
                      onClick={() => onInspectRoster(row.team.id)}
                      className="border-b last:border-b-0 cursor-pointer hover:bg-[#182636] transition-colors"
                      style={{
                        borderColor: THEME.borderHairline,
                        backgroundColor: rowBg,
                        boxShadow: isUser
                          ? 'inset 3px 0 0 var(--team-accent)'
                          : undefined,
                      }}>
                      <td
                        className="py-2 px-2 text-center font-bold"
                        style={{
                          color:
                            overallRank === 1 && anyGamesPlayed
                              ? THEME.emerald
                              : isUser
                                ? 'var(--team-accent)'
                                : THEME.inkMuted,
                        }}>
                        {overallRank}
                      </td>
                      <td
                        className="sticky left-0 z-10 py-1.5 px-2.5 whitespace-nowrap"
                        style={{
                          fontFamily: THEME.fontSans,
                          backgroundColor: rowBg,
                          boxShadow: isUser
                            ? 'inset 3px 0 0 var(--team-accent)'
                            : undefined,
                        }}>
                        <div className="flex items-center gap-1.5 sm:gap-2">
                          <SquareClubBadge team={row.team} size="xs" />
                          <span
                            className="font-semibold"
                            style={{
                              color: isUser
                                ? THEME.inkPrimary
                                : THEME.inkPrimary,
                            }}>
                            {row.team.city}
                            <span className="hidden sm:inline">
                              {' '}
                              {row.team.mascot}
                            </span>
                          </span>
                          <span
                            className="text-[10px] font-mono"
                            style={{color: THEME.inkMuted}}>
                            {row.team.code}
                          </span>
                          <span
                            title={`${row.team.league} — ${row.team.division}`}
                            className="text-[9px] font-mono font-bold px-1 py-0.5 rounded border leading-none"
                            style={{
                              backgroundColor: THEME.surfaceRecessed,
                              borderColor: THEME.borderHairline,
                              color: THEME.inkSecondary,
                            }}>
                            {row.team.league === 'East' ? 'E' : 'W'}-{divInitial}
                          </span>
                          {row.isDivisionLeader &&
                            (row.wins > 0 || row.losses > 0) && (
                              <span
                                title={`${row.team.league} ${row.team.division} Leader · Seed #${row.playoffSeed}`}
                                className="text-[9px] font-mono font-bold px-1 py-0.5 rounded leading-none"
                                style={{
                                  backgroundColor: THEME.emeraldSoft,
                                  color: THEME.emerald,
                                }}>
                                #{row.playoffSeed}
                              </span>
                            )}
                          {row.isWildCard &&
                            (row.wins > 0 || row.losses > 0) && (
                              <span
                                title={`${row.team.league} Wild Card · Seed #${row.playoffSeed}`}
                                className="text-[9px] font-mono font-bold px-1 py-0.5 rounded leading-none"
                                style={{
                                  backgroundColor: THEME.infoBg,
                                  color: THEME.infoText,
                                }}>
                                WC
                              </span>
                            )}
                          {isUser && (
                            <span
                              className="text-[9px] font-mono font-bold px-1 py-0.5 rounded border leading-none"
                              style={{
                                borderColor: 'var(--team-accent)',
                                color: 'var(--team-accent)',
                                backgroundColor: 'rgba(10, 17, 24, 0.45)',
                              }}>
                              YOU
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right font-bold">
                        {row.wins}
                      </td>
                      <td className="py-2 px-2 text-right">{row.losses}</td>
                      <td className="py-2 px-2 text-right font-medium">
                        {formatPct(row.wins, row.losses)}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={{color: THEME.inkSecondary}}>
                        {formatGb(overallGb)}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={{color: THEME.inkSecondary}}>
                        {row.rs}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={{color: THEME.inkSecondary}}>
                        {row.ra}
                      </td>
                      <td
                        className="py-2 px-2 text-right font-semibold"
                        style={{
                          color:
                            row.diff > 0
                              ? THEME.emerald
                              : row.diff < 0
                                ? THEME.crimson
                                : THEME.inkMuted,
                        }}>
                        {row.diff > 0 ? `+${row.diff}` : row.diff}
                      </td>
                      <td
                        className="py-2 px-2 text-right"
                        style={{color: THEME.inkSecondary}}>
                        {row.l10}
                      </td>
                      <td
                        className="py-2 px-2.5 text-right font-semibold"
                        style={{
                          color: streakPos
                            ? THEME.emerald
                            : streakNeg
                              ? THEME.crimson
                              : THEME.inkMuted,
                        }}>
                        {row.streak}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        singleLeagueToShow && (
          <div className="space-y-3">
            <div
              className="flex items-center gap-2 border-b pb-1.5"
              style={{borderColor: THEME.borderHairline}}>
              <h3
                className="text-xl font-extrabold uppercase tracking-tight"
                style={{fontFamily: THEME.fontDisplay}}>
                {singleLeagueToShow.title}
              </h3>
              <span
                className="text-xs font-mono uppercase tracking-wider"
                style={{color: THEME.inkMuted}}>
                15 Clubs · 3 Divisions
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {divisions.map((div) => (
                <DivisionTableCard
                  key={`${singleLeagueToShow.id}-${div}`}
                  title={`${singleLeagueToShow.id} — ${div}`}
                  rows={singleLeagueToShow.data.divisions[div]}
                  userTeamId={season.userTeamId}
                  onInspectRoster={onInspectRoster}
                />
              ))}
            </div>

            <div
              data-testid={`wildcard-standings-card-${singleLeagueToShow.id}`}
              className="rounded-2xl border overflow-hidden shadow-lg"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
              }}>
              <div
                className="px-3.5 py-2 border-b flex items-center justify-between"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: THEME.borderHairline,
                }}>
                <span className="text-xs font-bold uppercase tracking-wider">
                  {singleLeagueToShow.id} Wild Card Race (Top 3 Advance)
                </span>
                <span
                  className="text-[11px] font-mono"
                  style={{color: THEME.inkMuted}}>
                  WCGB relative to #3 cutline
                </span>
              </div>
              <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto">
                <table className="w-full text-xs tabular-nums whitespace-nowrap">
                  <thead>
                    <tr
                      className="border-b"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderHairline,
                        color: THEME.inkMuted,
                      }}>
                      <th
                        className="sticky left-0 z-10 py-1.5 px-2.5 text-left font-semibold"
                        style={{backgroundColor: THEME.surfaceRecessed}}>
                        CLUB
                      </th>
                      <th className="py-1.5 px-2 text-right font-semibold">W</th>
                      <th className="py-1.5 px-2 text-right font-semibold">L</th>
                      <th className="py-1.5 px-2 text-right font-semibold">
                        PCT
                      </th>
                      <th className="py-1.5 px-2 text-right font-semibold">
                        WCGB
                      </th>
                      <th className="py-1.5 px-2 text-right font-semibold">
                        DIFF
                      </th>
                      <th className="py-1.5 px-2.5 text-right font-semibold">
                        L10
                      </th>
                    </tr>
                  </thead>
                  <tbody style={{fontFamily: THEME.fontMono}}>
                    {singleLeagueToShow.data.wildCard
                      .slice(0, 6)
                      .map((row, idx) => {
                        const isUser = row.team.id === season.userTeamId;
                        const isCutline = idx === 2;
                        const rowBg = isUser ? userPal.heroTo : THEME.cardBg;
                        return (
                          <tr
                            key={row.team.id}
                            onClick={() => onInspectRoster(row.team.id)}
                            className="cursor-pointer hover:bg-[#182636]"
                            style={{
                              backgroundColor: rowBg,
                              borderBottom: isCutline
                                ? `2px dashed ${THEME.emerald}`
                                : `1px solid ${THEME.borderHairline}`,
                            }}>
                            <td
                              className="sticky left-0 z-10 py-1.5 px-2.5 whitespace-nowrap"
                              style={{
                                fontFamily: THEME.fontSans,
                                backgroundColor: rowBg,
                              }}>
                              <div className="flex items-center gap-2">
                                <SquareClubBadge team={row.team} size="xs" />
                                <span className="font-semibold">
                                  {row.team.city} {row.team.mascot}
                                </span>
                                {idx < 3 && (
                                  <span
                                    className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded"
                                    style={{
                                      backgroundColor: THEME.emeraldSoft,
                                      color: THEME.emerald,
                                    }}>
                                    WC{idx + 1}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-2 text-right font-semibold">
                              {row.wins}
                            </td>
                            <td className="py-2 px-2 text-right">
                              {row.losses}
                            </td>
                            <td className="py-2 px-2 text-right">
                              {formatPct(row.wins, row.losses)}
                            </td>
                            <td
                              className="py-2 px-2 text-right font-semibold"
                              style={{
                                color:
                                  (row.wcGb ?? 0) <= 0
                                    ? THEME.emerald
                                    : THEME.inkSecondary,
                              }}>
                              {row.wcGb === null
                                ? '—'
                                : row.wcGb < 0
                                  ? `+${Math.abs(row.wcGb).toFixed(1)}`
                                  : formatGb(row.wcGb)}
                            </td>
                            <td
                              className="py-2 px-2 text-right"
                              style={{
                                color:
                                  row.diff > 0
                                    ? THEME.emerald
                                    : row.diff < 0
                                      ? THEME.crimson
                                      : THEME.inkSecondary,
                              }}>
                              {row.diff > 0 ? `+${row.diff}` : row.diff}
                            </td>
                            <td
                              className="py-2 px-3 text-right"
                              style={{color: THEME.inkSecondary}}>
                              {row.l10}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
}

function DivisionTableCard({
  title,
  rows,
  userTeamId,
  onInspectRoster,
}: {
  title: string;
  rows: StandingRow[];
  userTeamId: string;
  onInspectRoster: (teamId: string) => void;
}) {
  return (
    <div
      className="rounded-2xl border overflow-hidden shadow-lg"
      style={{
        backgroundColor: THEME.cardBg,
        borderColor: THEME.borderHairline,
      }}>
      <div
        className="px-3.5 py-2 border-b flex items-center justify-between"
        style={{
          backgroundColor: THEME.headerBg,
          borderColor: THEME.borderHairline,
        }}>
        <span className="text-xs font-bold uppercase tracking-wider">
          {title}
        </span>
        <span className="text-[10px] font-mono" style={{color: THEME.inkMuted}}>
          W · L · PCT · GB
        </span>
      </div>
      <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto">
        <table className="w-full text-xs tabular-nums whitespace-nowrap">
          <thead>
            <tr
              className="border-b"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkMuted,
              }}>
              <th
                className="sticky left-0 z-10 py-1.5 px-2.5 text-left font-semibold"
                style={{backgroundColor: THEME.surfaceRecessed}}>
                CLUB
              </th>
              <th className="py-1.5 px-1.5 text-right font-semibold">W</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">L</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">PCT</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">GB</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">DIFF</th>
              <th className="py-1.5 px-2 text-right font-semibold">STRK</th>
            </tr>
          </thead>
          <tbody style={{fontFamily: THEME.fontMono}}>
            {rows.map((row) => {
              const isUser = row.team.id === userTeamId;
              const pal = resolveTeamPalette(row.team);
              const streakPos = row.streak.startsWith('W');
              const streakNeg = row.streak.startsWith('L');
              const rowBg = isUser ? pal.heroTo : THEME.cardBg;
              return (
                <tr
                  key={row.team.id}
                  onClick={() => onInspectRoster(row.team.id)}
                  className="border-b last:border-b-0 cursor-pointer hover:bg-[#182636]"
                  style={{
                    borderColor: THEME.borderHairline,
                    backgroundColor: rowBg,
                    boxShadow: isUser
                      ? `inset 3px 0 0 ${pal.accentColor}`
                      : undefined,
                  }}>
                  <td
                    className="sticky left-0 z-10 py-1.5 px-2.5 whitespace-nowrap"
                    style={{
                      fontFamily: THEME.fontSans,
                      backgroundColor: rowBg,
                      boxShadow: isUser
                        ? `inset 3px 0 0 ${pal.accentColor}`
                        : undefined,
                    }}>
                    <div className="flex items-center gap-1.5">
                      <SquareClubBadge team={row.team} size="xs" />
                      <span className="font-semibold">{row.team.city}</span>
                      <span
                        className="text-[10px] font-mono"
                        style={{color: THEME.inkMuted}}>
                        {row.team.code}
                      </span>
                      {row.isDivisionLeader &&
                        (row.wins > 0 || row.losses > 0) && (
                          <span
                            className="text-[9px] font-mono font-bold px-1 rounded"
                            style={{
                              backgroundColor: THEME.emeraldSoft,
                              color: THEME.emerald,
                            }}>
                            #{row.playoffSeed}
                          </span>
                        )}
                      {row.isWildCard && (row.wins > 0 || row.losses > 0) && (
                        <span
                          className="text-[9px] font-mono font-bold px-1 rounded"
                          style={{
                            backgroundColor: THEME.infoBg,
                            color: THEME.infoText,
                          }}>
                          WC
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-1.5 text-right font-bold">
                    {row.wins}
                  </td>
                  <td className="py-2.5 px-1.5 text-right">{row.losses}</td>
                  <td className="py-2.5 px-1.5 text-right font-medium">
                    {formatPct(row.wins, row.losses)}
                  </td>
                  <td
                    className="py-2.5 px-1.5 text-right"
                    style={{color: THEME.inkSecondary}}>
                    {formatGb(row.gb)}
                  </td>
                  <td
                    className="py-2.5 px-1.5 text-right"
                    style={{
                      color:
                        row.diff > 0
                          ? THEME.emerald
                          : row.diff < 0
                            ? THEME.crimson
                            : THEME.inkMuted,
                    }}>
                    {row.diff > 0 ? `+${row.diff}` : row.diff}
                  </td>
                  <td
                    className="py-2.5 px-2.5 text-right font-semibold"
                    style={{
                      color: streakPos
                        ? THEME.emerald
                        : streakNeg
                          ? THEME.crimson
                          : THEME.inkMuted,
                    }}>
                    {row.streak}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// 3. ROSTER & LINEUP MANAGEMENT VIEW (DARK SLATE)
// ============================================================================

export function RosterView({
  season,
  inspectedTeamId,
  rosterSubTab,
  proRosterTab: controlledProRosterTab,
  onChangeProRosterTab,
  onChangeRosterSubTab,
  onSelectInspectedTeam,
  onSwapLineupPlayers,
  onSwapPitchingStaff,
  onSmartOrderLineup,
  onAutoOptimize,
  onAutoReplaceInjured,
  onOpenNegotiation,
  onRequestCallUp,
  onRequestSendDown,
  onOpenPlayerCard,
  onOpenFieldView,
  backLabel,
  onBack,
}: {
  season: SeasonState;
  inspectedTeamId: string;
  rosterSubTab: 'PLB' | 'MINORS';
  proRosterTab?: 'BATTERS' | 'PITCHERS';
  onChangeProRosterTab?: (tab: 'BATTERS' | 'PITCHERS') => void;
  onChangeRosterSubTab: (tab: 'PLB' | 'MINORS') => void;
  onSelectInspectedTeam: (teamId: string) => void;
  onSwapLineupPlayers?: (playerAId: string, playerBId: string) => void;
  onSwapPitchingStaff?: (pitcherAId: string, pitcherBId: string) => void;
  onSmartOrderLineup?: () => void;
  onSwapStarterBench?: (benchPlayerId: string) => void;
  onAutoOptimize: () => void;
  onAutoReplaceInjured?: () => void;
  onOpenNegotiation: (playerId: string, isFreeAgent: boolean) => void;
  onRequestCallUp: (minorPlayer: Player) => void;
  onRequestSendDown: (plbPlayer: Player) => void;
  onOpenPlayerCard: (player: Player, teamId?: string) => void;
  onOpenFieldView?: () => void;
  backLabel?: string;
  onBack?: () => void;
}) {
  const [minorSortBy, setMinorSortBy] = useState<'POT' | 'OVR' | 'AGE'>('POT');
  const [internalProRosterTab, setInternalProRosterTab] = useState<
    'BATTERS' | 'PITCHERS'
  >('BATTERS');
  const proRosterTab = controlledProRosterTab ?? internalProRosterTab;
  const setProRosterTab = (next: 'BATTERS' | 'PITCHERS') => {
    setInternalProRosterTab(next);
    onChangeProRosterTab?.(next);
  };
  const [isTeamSummaryOpen, setIsTeamSummaryOpen] = useState(false);
  const [isRosterMenuOpen, setIsRosterMenuOpen] = useState(false);
  const rosterMenuRef = useRef<HTMLDivElement>(null);
  const [selectedSwapId, setSelectedSwapId] = useState<string | null>(null);
  const [selectedPitcherSwapId, setSelectedPitcherSwapId] = useState<
    string | null
  >(null);
  const [batterSort, setBatterSort] = useState<{
    colId: string;
    dir: 'desc' | 'asc';
  } | null>(null);
  const [pitcherSort, setPitcherSort] = useState<{
    colId: string;
    dir: 'desc' | 'asc';
  } | null>(null);
  const [minorBatterSort, setMinorBatterSort] = useState<{
    colId: string;
    dir: 'desc' | 'asc';
  } | null>(null);
  const [minorPitcherSort, setMinorPitcherSort] = useState<{
    colId: string;
    dir: 'desc' | 'asc';
  } | null>(null);
  const [rosterColsConfig, setRosterColsConfig] =
    useState<RosterColumnsConfig>(() => loadRosterColumnsConfig());
  const [activeColumnsModal, setActiveColumnsModal] =
    useState<RosterTableKey | null>(null);

  const proHitterCols = useMemo(
    () =>
      getVisibleColumnsForTable('proHitters', rosterColsConfig.proHitters),
    [rosterColsConfig.proHitters],
  );
  const proPitcherCols = useMemo(
    () =>
      getVisibleColumnsForTable('proPitchers', rosterColsConfig.proPitchers),
    [rosterColsConfig.proPitchers],
  );
  const minorsHitterCols = useMemo(
    () =>
      getVisibleColumnsForTable(
        'minorsHitters',
        rosterColsConfig.minorsHitters,
      ),
    [rosterColsConfig.minorsHitters],
  );
  const minorsPitcherCols = useMemo(
    () =>
      getVisibleColumnsForTable(
        'minorsPitchers',
        rosterColsConfig.minorsPitchers,
      ),
    [rosterColsConfig.minorsPitchers],
  );

  const updateTablePrefs = (
    tableKey: RosterTableKey,
    updater: (
      prev: RosterColumnsConfig[RosterTableKey],
    ) => RosterColumnsConfig[RosterTableKey],
  ) => {
    setRosterColsConfig((prev) => {
      const next: RosterColumnsConfig = {
        ...prev,
        [tableKey]: updater(prev[tableKey]),
      };
      saveRosterColumnsConfig(next);
      return next;
    });
  };

  const team = season.teams[inspectedTeamId] ?? season.teams[season.userTeamId];
  const roster = team?.roster;
  const minorRoster = team?.minorRoster;

  const starters = useMemo(
    () =>
      roster
        ? roster
            .filter((p) => p.lineupSlot !== null)
            .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99))
        : [],
    [roster],
  );
  const bench = useMemo(
    () =>
      roster
        ? roster
            .filter(
              (p) =>
                p.role === 'BENCH' ||
                (p.role === 'STARTER' && p.lineupSlot === null),
            )
            .sort((a, b) => b.overall - a.overall)
        : [],
    [roster],
  );
  const {rotation, bullpen} = useMemo(
    () => (roster ? partitionPitchingStaff(roster) : {rotation: [], bullpen: []}),
    [roster],
  );
  const rosterLegality = useMemo(
    () => evaluateProRosterLegality(team),
    [team],
  );

  const sortedMinors = useMemo(() => {
    const list = minorRoster ?? [];
    return [...list].sort((a, b) => {
      if (minorSortBy === 'OVR') {
        return b.overall - a.overall || b.potential - a.potential;
      }
      if (minorSortBy === 'AGE') {
        return a.age - b.age || b.potential - a.potential;
      }
      return b.potential - a.potential || b.overall - a.overall;
    });
  }, [minorRoster, minorSortBy]);

  const minorHitters = useMemo(
    () =>
      sortedMinors.filter(
        (p) => p.role !== 'SP' && p.role !== 'RP' && p.role !== 'CL',
      ),
    [sortedMinors],
  );
  const minorPitchers = useMemo(() => {
    const all = sortedMinors.filter(
      (p) => p.role === 'SP' || p.role === 'RP' || p.role === 'CL',
    );
    const minorSps = all.filter((p) => p.role === 'SP');
    const minorSpHealthy = minorSps.filter((p) => !isPlayerInjured(p));
    const minorSpInjured = minorSps.filter((p) => isPlayerInjured(p));
    const minorBullpenSorted = sortBullpenByFreshness(
      all.filter((p) => p.role !== 'SP'),
      (a, b) => {
        if (minorSortBy === 'OVR') {
          return b.overall - a.overall || b.potential - a.potential;
        }
        if (minorSortBy === 'AGE') {
          return a.age - b.age || b.potential - a.potential;
        }
        return b.potential - a.potential || b.overall - a.overall;
      },
    );
    return [...minorSpHealthy, ...minorSpInjured, ...minorBullpenSorted];
  }, [sortedMinors, minorSortBy]);
  const lgWoba = useMemo(
    () => computeLeagueHitterWoba(season.teams),
    [season.teams],
  );
  const lgEra = useMemo(
    () => computeLeaguePitcherEra(season.teams),
    [season.teams],
  );

  const isUserTeam = Boolean(team && team.id === season.userTeamId);

  const displayedMinorsPitcherCols = useMemo(
    () =>
      isUserTeam
        ? minorsPitcherCols
        : minorsPitcherCols.filter((col) => col.id !== 'actions'),
    [isUserTeam, minorsPitcherCols],
  );

  const rosterInjuryLockout = useMemo(
    () => (isUserTeam ? getUserLineupInjuryLockout(season) : null),
    [isUserTeam, season],
  );

  const userHeadScout = season.teams[season.userTeamId]?.staff?.headScout;

  const sortedProBatters = useMemo(() => {
    if (!batterSort) return null;
    const allBatters = [...starters, ...bench];
    const scope = isUserTeam ? 'OWN_PLB' : 'EXTERNAL';
    const keyed = allBatters.map((p) => {
      const hs = computeHitterStats(p.batting, {
        defenseRating: p.defense,
        position: p.position,
        lgWoba,
        parkRunFactor: getPlayerParkRunFactor(p, season.teams),
      });
      const sc = getScoutedPlayerView(p, userHeadScout, scope);
      return {
        player: p,
        val: getHitterSortValue(batterSort.colId, p, hs, sc),
        pa: hs.pa,
        order: p.lineupSlot ?? 99,
      };
    });
    keyed.sort((a, b) => {
      const aNull = a.val === null || !Number.isFinite(a.val);
      const bNull = b.val === null || !Number.isFinite(b.val);
      if (aNull && bNull) {
        return b.player.overall - a.player.overall || a.order - b.order;
      }
      if (aNull) return 1;
      if (bNull) return -1;
      const diff =
        batterSort.dir === 'desc'
          ? (b.val as number) - (a.val as number)
          : (a.val as number) - (b.val as number);
      if (Math.abs(diff) > 0.000001) return diff;
      if (b.pa !== a.pa) return b.pa - a.pa;
      if (b.player.overall !== a.player.overall) {
        return b.player.overall - a.player.overall;
      }
      return a.order - b.order;
    });
    return keyed.map((k) => k.player);
  }, [
    batterSort,
    starters,
    bench,
    isUserTeam,
    lgWoba,
    season.teams,
    userHeadScout,
  ]);

  const sortedProPitchers = useMemo(() => {
    if (!pitcherSort) return null;
    const scope = isUserTeam ? 'OWN_PLB' : 'EXTERNAL';
    const entries = [
      ...rotation.map((p, idx) => ({
        player: p,
        roleLabel: `SP${idx + 1}`,
        isNextStarter: idx === 0 && !isPlayerInjured(p),
        staffIdx: idx,
      })),
      ...bullpen.map((p, idx) => ({
        player: p,
        roleLabel: p.role === 'SP' ? 'SP·LR' : p.role,
        isNextStarter: false,
        staffIdx: rotation.length + idx,
      })),
    ];
    const keyed = entries.map((entry) => {
      const ps = computePitcherStats(entry.player.pitching, {
        role: entry.player.role,
        lgEra,
        parkRunFactor: getPlayerParkRunFactor(entry.player, season.teams),
      });
      const sc = getScoutedPlayerView(entry.player, userHeadScout, scope);
      return {
        ...entry,
        val: getPitcherSortValue(pitcherSort.colId, entry.player, ps, sc),
        outs: ps.outs,
      };
    });
    keyed.sort((a, b) => {
      const aNull = a.val === null || !Number.isFinite(a.val);
      const bNull = b.val === null || !Number.isFinite(b.val);
      if (aNull && bNull) {
        return (
          b.player.overall - a.player.overall || a.staffIdx - b.staffIdx
        );
      }
      if (aNull) return 1;
      if (bNull) return -1;
      const diff =
        pitcherSort.dir === 'desc'
          ? (b.val as number) - (a.val as number)
          : (a.val as number) - (b.val as number);
      if (Math.abs(diff) > 0.000001) return diff;
      if (b.outs !== a.outs) return b.outs - a.outs;
      if (b.player.overall !== a.player.overall) {
        return b.player.overall - a.player.overall;
      }
      return a.staffIdx - b.staffIdx;
    });
    return keyed;
  }, [
    pitcherSort,
    rotation,
    bullpen,
    isUserTeam,
    lgEra,
    season.teams,
    userHeadScout,
  ]);

  const displayedMinorHitters = useMemo(() => {
    if (!minorBatterSort) return minorHitters;
    const scope = isUserTeam ? 'OWN_MILB' : 'EXTERNAL';
    const keyed = minorHitters.map((p, idx) => {
      const hs = computeHitterStats(p.minorStats?.batting, {
        defenseRating: p.defense,
        position: p.position,
        lgWoba,
      });
      const sc = getScoutedPlayerView(p, userHeadScout, scope);
      return {
        player: p,
        val: getHitterSortValue(minorBatterSort.colId, p, hs, sc),
        pa: hs.pa,
        idx,
      };
    });
    keyed.sort((a, b) => {
      const aNull = a.val === null || !Number.isFinite(a.val);
      const bNull = b.val === null || !Number.isFinite(b.val);
      if (aNull && bNull) {
        return b.player.overall - a.player.overall || a.idx - b.idx;
      }
      if (aNull) return 1;
      if (bNull) return -1;
      const diff =
        minorBatterSort.dir === 'desc'
          ? (b.val as number) - (a.val as number)
          : (a.val as number) - (b.val as number);
      if (Math.abs(diff) > 0.000001) return diff;
      if (b.pa !== a.pa) return b.pa - a.pa;
      if (b.player.overall !== a.player.overall) {
        return b.player.overall - a.player.overall;
      }
      return a.idx - b.idx;
    });
    return keyed.map((k) => k.player);
  }, [minorBatterSort, minorHitters, isUserTeam, lgWoba, userHeadScout]);

  const displayedMinorPitchers = useMemo(() => {
    if (!minorPitcherSort) return minorPitchers;
    const scope = isUserTeam ? 'OWN_MILB' : 'EXTERNAL';
    const keyed = minorPitchers.map((p, idx) => {
      const ps = computePitcherStats(p.minorStats?.pitching, {
        role: p.role,
        lgEra,
      });
      const sc = getScoutedPlayerView(p, userHeadScout, scope);
      return {
        player: p,
        val: getPitcherSortValue(minorPitcherSort.colId, p, ps, sc),
        outs: ps.outs,
        idx,
      };
    });
    keyed.sort((a, b) => {
      const aNull = a.val === null || !Number.isFinite(a.val);
      const bNull = b.val === null || !Number.isFinite(b.val);
      if (aNull && bNull) {
        return b.player.overall - a.player.overall || a.idx - b.idx;
      }
      if (aNull) return 1;
      if (bNull) return -1;
      const diff =
        minorPitcherSort.dir === 'desc'
          ? (b.val as number) - (a.val as number)
          : (a.val as number) - (b.val as number);
      if (Math.abs(diff) > 0.000001) return diff;
      if (b.outs !== a.outs) return b.outs - a.outs;
      if (b.player.overall !== a.player.overall) {
        return b.player.overall - a.player.overall;
      }
      return a.idx - b.idx;
    });
    return keyed.map((k) => k.player);
  }, [minorPitcherSort, minorPitchers, isUserTeam, lgEra, userHeadScout]);

  useEffect(() => {
    setSelectedSwapId(null);
    setSelectedPitcherSwapId(null);
    setBatterSort(null);
    setPitcherSort(null);
    setMinorBatterSort(null);
    setMinorPitcherSort(null);
    setIsRosterMenuOpen(false);
  }, [inspectedTeamId, rosterSubTab]);

  useEffect(() => {
    setIsTeamSummaryOpen(false);
  }, [rosterSubTab]);

  useEffect(() => {
    setSelectedSwapId(null);
    setSelectedPitcherSwapId(null);
    setBatterSort(null);
    setPitcherSort(null);
  }, [proRosterTab]);

  useEffect(() => {
    if (!isTeamSummaryOpen || isRosterMenuOpen || activeColumnsModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsTeamSummaryOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isTeamSummaryOpen, isRosterMenuOpen, activeColumnsModal]);

  useEffect(() => {
    if (!isRosterMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        rosterMenuRef.current &&
        target &&
        !rosterMenuRef.current.contains(target)
      ) {
        setIsRosterMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsRosterMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isRosterMenuOpen]);

  if (!team) return null;

  const pal = resolveTeamPalette(team);

  const selectedSwapInfo = (() => {
    if (!selectedSwapId || !isUserTeam) return null;
    const sIdx = starters.findIndex((p) => p.id === selectedSwapId);
    if (sIdx >= 0) {
      const p = starters[sIdx];
      const pos = getRosterPrimaryPosition(p);
      return {isBench: false, slotLabel: `#${sIdx + 1}`, name: p.name, pos};
    }
    const bP = bench.find((p) => p.id === selectedSwapId);
    if (bP) {
      return {
        isBench: true,
        slotLabel: 'BN',
        name: bP.name,
        pos: getRosterPrimaryPosition(bP),
      };
    }
    return null;
  })();

  const selectedPitcherSwapInfo = (() => {
    if (!selectedPitcherSwapId || !isUserTeam) return null;
    const spIdx = rotation.findIndex((p) => p.id === selectedPitcherSwapId);
    if (spIdx >= 0) {
      const p = rotation[spIdx];
      return {isStarter: true, roleLabel: `SP${spIdx + 1}`, name: p.name};
    }
    const rp = bullpen.find((p) => p.id === selectedPitcherSwapId);
    if (rp) {
      return {
        isStarter: false,
        roleLabel: rp.role === 'SP' ? 'SP·LR' : rp.role,
        name: rp.name,
      };
    }
    return null;
  })();

  const handleTapSwapPlayer = (targetPlayer: Player) => {
    if (!isUserTeam || !onSwapLineupPlayers) return;
    setSelectedPitcherSwapId(null);
    const targetIsBench = bench.some((b) => b.id === targetPlayer.id);
    if (targetIsBench && isPlayerInjured(targetPlayer)) {
      gameAudio.playErrorBuzz();
      return;
    }
    if (!selectedSwapId) {
      gameAudio.playCrispClick();
      setSelectedSwapId(targetPlayer.id);
      return;
    }
    if (selectedSwapId === targetPlayer.id) {
      gameAudio.playCrispClick();
      setSelectedSwapId(null);
      return;
    }
    const selIsBench = bench.some((b) => b.id === selectedSwapId);
    if (selIsBench && targetIsBench) {
      gameAudio.playCrispClick();
      setSelectedSwapId(targetPlayer.id);
      return;
    }
    onSwapLineupPlayers(selectedSwapId, targetPlayer.id);
    setSelectedSwapId(null);
  };

  const handleTapSwapPitcher = (targetPitcher: Player) => {
    if (!isUserTeam || !onSwapPitchingStaff) return;
    setSelectedSwapId(null);
    if (!selectedPitcherSwapId) {
      gameAudio.playCrispClick();
      setSelectedPitcherSwapId(targetPitcher.id);
      return;
    }
    if (selectedPitcherSwapId === targetPitcher.id) {
      gameAudio.playCrispClick();
      setSelectedPitcherSwapId(null);
      return;
    }
    onSwapPitchingStaff(selectedPitcherSwapId, targetPitcher.id);
    setSelectedPitcherSwapId(null);
  };
  const handleToggleBatterSort = (colId: string) => {
    gameAudio.playCrispClick();
    setBatterSort((prev) => {
      if (!prev || prev.colId !== colId) {
        return {colId, dir: 'desc'};
      }
      if (prev.dir === 'desc') {
        return {colId, dir: 'asc'};
      }
      return null;
    });
  };

  const handleTogglePitcherSort = (colId: string) => {
    gameAudio.playCrispClick();
    const isLowerBetter =
      colId === 'era' ||
      colId === 'whip' ||
      colId === 'baa' ||
      colId === 'bb9' ||
      colId === 'fip';
    const firstDir: 'asc' | 'desc' = isLowerBetter ? 'asc' : 'desc';
    const secondDir: 'asc' | 'desc' = isLowerBetter ? 'desc' : 'asc';
    setPitcherSort((prev) => {
      if (!prev || prev.colId !== colId) {
        return {colId, dir: firstDir};
      }
      if (prev.dir === firstDir) {
        return {colId, dir: secondDir};
      }
      return null;
    });
  };

  const handleToggleMinorBatterSort = (colId: string) => {
    gameAudio.playCrispClick();
    setMinorBatterSort((prev) => {
      if (!prev || prev.colId !== colId) {
        return {colId, dir: 'desc'};
      }
      if (prev.dir === 'desc') {
        return {colId, dir: 'asc'};
      }
      return null;
    });
  };

  const handleToggleMinorPitcherSort = (colId: string) => {
    gameAudio.playCrispClick();
    const isLowerBetter =
      colId === 'era' ||
      colId === 'whip' ||
      colId === 'baa' ||
      colId === 'bb9' ||
      colId === 'fip';
    const firstDir: 'asc' | 'desc' = isLowerBetter ? 'asc' : 'desc';
    const secondDir: 'asc' | 'desc' = isLowerBetter ? 'desc' : 'asc';
    setMinorPitcherSort((prev) => {
      if (!prev || prev.colId !== colId) {
        return {colId, dir: firstDir};
      }
      if (prev.dir === firstDir) {
        return {colId, dir: secondDir};
      }
      return null;
    });
  };

  const activeBatterSortCol = batterSort
    ? proHitterCols.find((c) => c.id === batterSort.colId) ?? null
    : null;

  const activePitcherSortCol = pitcherSort
    ? proPitcherCols.find((c) => c.id === pitcherSort.colId) ?? null
    : null;

  const activeMinorBatterSortCol = minorBatterSort
    ? minorsHitterCols.find((c) => c.id === minorBatterSort.colId) ?? null
    : null;

  const activeMinorPitcherSortCol = minorPitcherSort
    ? minorsPitcherCols.find((c) => c.id === minorPitcherSort.colId) ?? null
    : null;

  const teamPayroll = getTeamPayroll(team);
  const teamBudgetM = team.finances.salaryBudget;
  const capSpaceM = teamBudgetM - teamPayroll;
  const payrollPct =
    teamBudgetM > 0
      ? Math.min(100, Math.max(0, (teamPayroll / teamBudgetM) * 100))
      : 0;
  const injuredPlbCount = team.roster.filter((p) => isPlayerInjured(p)).length;
  const injuredMinorCount = sortedMinors.filter((p) =>
    isPlayerInjured(p),
  ).length;
  const outOfPosCount = computeTeamDefenseProfile(team).penalizedSlots.length;

  const renderColumnsButton = (tableKey: RosterTableKey) => {
    const customized = isTableCustomized(tableKey, rosterColsConfig[tableKey]);
    return (
      <button
        type="button"
        data-testid={`roster-columns-btn-${tableKey}`}
        onClick={() => {
          gameAudio.playCrispClick();
          setActiveColumnsModal(tableKey);
        }}
        title="Customize columns"
        aria-label="Customize columns"
        className="relative h-8 w-8 rounded-lg bg-[#16222F] border border-[#223142] hover:border-[var(--team-accent)] hover:bg-[#1C2C3D] text-[#D6E2EE] inline-flex items-center justify-center transition-colors shrink-0">
        <ColumnsSlidersIcon size={14} />
        {customized && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 right-1 w-1.5 h-1.5 rounded-full"
            style={{backgroundColor: pal.accentColor}}
          />
        )}
      </button>
    );
  };

  const renderStatHeaderCell = (
    tableKey: RosterTableKey,
    col: RosterColumnMeta,
    compact = false,
  ) => {
    if (col.id === 'actions') {
      return (
        <th
          key={col.id}
          data-testid={`roster-th-${tableKey}-${col.id}`}
          title={col.fullName}
          className="py-2 px-2.5 text-right font-semibold select-none">
          {col.label}
        </th>
      );
    }
    const padClass =
      col.id === 'war' || col.id === 'contract'
        ? 'px-2'
        : compact && col.id !== 'fan'
          ? 'px-1.5'
          : 'px-1.5 sm:px-2';
    const activeSort =
      tableKey === 'proHitters'
        ? batterSort
        : tableKey === 'proPitchers'
          ? pitcherSort
          : tableKey === 'minorsHitters'
            ? minorBatterSort
            : minorPitcherSort;
    const isActiveSort = activeSort?.colId === col.id;
    const justifyClass =
      col.align === 'center' ? 'justify-center' : 'justify-end';
    const handleSortClick = () => {
      if (tableKey === 'proHitters') handleToggleBatterSort(col.id);
      else if (tableKey === 'proPitchers') handleTogglePitcherSort(col.id);
      else if (tableKey === 'minorsHitters') handleToggleMinorBatterSort(col.id);
      else handleToggleMinorPitcherSort(col.id);
    };
    return (
      <th
        key={col.id}
        data-testid={`roster-th-${tableKey}-${col.id}`}
        title={`${col.fullName} — Tap to sort`}
        aria-sort={
          isActiveSort
            ? activeSort.dir === 'desc'
              ? 'descending'
              : 'ascending'
            : 'none'
        }
        className="p-0 font-semibold select-none">
        <button
          type="button"
          onClick={handleSortClick}
          className={`w-full py-2 ${padClass} inline-flex items-center ${justifyClass} gap-0.5 font-semibold transition-colors hover:text-[#F3F7FB] cursor-pointer focus-visible:outline-none focus-visible:underline`}
          style={{
            color: isActiveSort ? pal.accentColor : undefined,
          }}>
          <span>{col.label}</span>
          {isActiveSort && (
            <span
              aria-hidden="true"
              className="text-[9px] leading-none font-mono">
              {activeSort.dir === 'desc' ? '▼' : '▲'}
            </span>
          )}
        </button>
      </th>
    );
  };

  const renderRosterInjuryAlertBanner = () => {
    if (!isUserTeam || !rosterInjuryLockout?.hasInjuryLockout) return null;
    return (
      <div
        data-testid="roster-injury-alert-banner"
        role="alert"
        className="px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
        style={{
          backgroundColor: 'rgba(248, 113, 113, 0.14)',
          borderColor: THEME.crimson,
        }}>
        <div className="min-w-0 flex-1 space-y-0.5">
          <div
            className="text-[11px] font-mono font-extrabold uppercase tracking-wider"
            style={{color: THEME.crimson}}>
            INJURY ALERT — Replace Injured Starter(s) Before Playing or
            Simulating
          </div>
          <div
            className="text-xs font-semibold truncate"
            style={{color: THEME.inkPrimary}}>
            {rosterInjuryLockout.summaryNames}
          </div>
        </div>
        {onAutoReplaceInjured && (
          <button
            type="button"
            data-testid="roster-auto-replace-injured-button"
            onClick={() => {
              setSelectedSwapId(null);
              setSelectedPitcherSwapId(null);
              onAutoReplaceInjured();
            }}
            className="px-3 py-1.5 min-h-[34px] rounded-lg font-extrabold text-[11px] uppercase tracking-wide shrink-0 active:scale-95 transition-all"
            style={{
              backgroundColor: THEME.crimson,
              color: '#0A1118',
            }}>
            Auto-Replace Injured
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Streamlined Rosters Action Header: Back / View Indicator + Team Dropdown + Field View + Hamburger Menu (≡) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="order-1 flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          {isTeamSummaryOpen ? (
            <>
              <button
                type="button"
                data-testid="roster-team-summary-back-btn"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsTeamSummaryOpen(false);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D] transition-colors whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkPrimary,
                }}>
                <ArrowLeft size={14} className="shrink-0" />
                <span>Back to Roster</span>
              </button>
              <span
                data-testid="roster-team-summary-indicator"
                className="px-2 py-1 rounded-lg border text-[10px] font-mono font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: pal.heroTo,
                  borderColor: pal.accentColor,
                  color: pal.accentColor,
                }}>
                TEAM SUMMARY
              </span>
            </>
          ) : (
            <>
              {onBack && (
                <button
                  type="button"
                  data-testid="roster-back-button"
                  onClick={onBack}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D] transition-colors shrink-0"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  <ArrowLeft size={14} className="shrink-0" />
                  <span>{backLabel ?? 'Clubhouse'}</span>
                </button>
              )}

              {rosterSubTab === 'MINORS' && (
                <>
                  <span
                    data-testid="roster-minors-indicator"
                    className="px-2 py-1 rounded-lg border text-[10px] font-mono font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: THEME.emeraldSoft,
                      borderColor: THEME.emeraldBorder,
                      color: THEME.emerald,
                    }}>
                    MINORS ROSTER
                  </span>
                  <button
                    type="button"
                    data-testid="roster-minors-back-to-pros-btn"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setSelectedSwapId(null);
                      setSelectedPitcherSwapId(null);
                      onChangeRosterSubTab('PLB');
                    }}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1 hover:bg-[#1C2C3D] transition-colors whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderStrong,
                      color: THEME.inkPrimary,
                    }}>
                    <span>← Pro Roster</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>

        {/* Compact Top-Right Roster Hamburger Menu (≡) */}
        <div
          ref={rosterMenuRef}
          className="order-2 md:order-3 relative shrink-0 ml-auto md:ml-0">
          <button
            type="button"
            data-testid="roster-hamburger-button"
            aria-label={
              isRosterMenuOpen ? 'Close Roster Menu' : 'Open Roster Menu'
            }
            aria-expanded={isRosterMenuOpen}
            aria-haspopup="menu"
            title="Roster Menu"
            onClick={() => {
              gameAudio.playCrispClick();
              setIsRosterMenuOpen((prev) => !prev);
            }}
            className="min-h-[38px] w-[40px] rounded-lg border border-[#223142] bg-[#121C27] hover:border-[#334860] hover:bg-[#1A2838] text-[#F3F7FB] flex items-center justify-center transition-colors shadow-sm shrink-0"
            style={
              isRosterMenuOpen ? {borderColor: pal.accentColor} : undefined
            }>
            {isRosterMenuOpen ? <X size={16} /> : <Menu size={17} />}
          </button>

          {isRosterMenuOpen && (
            <div
              role="menu"
              aria-label="Roster Menu"
              data-testid="roster-hamburger-dropdown"
              className="absolute right-0 top-[44px] z-50 w-60 max-w-[calc(100vw-24px)] rounded-xl border p-1.5 shadow-2xl space-y-1 backdrop-blur-xl"
              style={{
                backgroundColor: 'rgba(13, 21, 30, 0.98)',
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              {(isTeamSummaryOpen || rosterSubTab === 'MINORS') && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="roster-menu-pros"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setSelectedSwapId(null);
                    setSelectedPitcherSwapId(null);
                    setIsRosterMenuOpen(false);
                    setIsTeamSummaryOpen(false);
                    onChangeRosterSubTab('PLB');
                  }}
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 text-xs font-bold transition-colors hover:brightness-110"
                  style={{
                    backgroundColor: pal.heroTo,
                    borderColor: pal.accentColor,
                    color: THEME.inkPrimary,
                  }}>
                  <span className="truncate">Pro Roster</span>
                  <span
                    className="px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold tabular-nums shrink-0"
                    style={{
                      backgroundColor: pal.badgeBg,
                      color: getContrastText(pal.badgeBg),
                    }}>
                    {team.roster.length}
                  </span>
                </button>
              )}

              {(isTeamSummaryOpen || rosterSubTab === 'PLB') && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="roster-menu-minors"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setSelectedSwapId(null);
                    setSelectedPitcherSwapId(null);
                    setIsRosterMenuOpen(false);
                    setIsTeamSummaryOpen(false);
                    onChangeRosterSubTab('MINORS');
                  }}
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 text-xs font-bold transition-colors hover:brightness-110"
                  style={{
                    backgroundColor: THEME.emeraldSoft,
                    borderColor: THEME.emeraldBorder,
                    color: THEME.emerald,
                  }}>
                  <span className="truncate">Minors</span>
                  <span
                    className="px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold tabular-nums shrink-0"
                    style={{
                      backgroundColor: 'rgba(10, 17, 24, 0.55)',
                      color: THEME.emerald,
                    }}>
                    {sortedMinors.length}
                  </span>
                </button>
              )}

              {!isTeamSummaryOpen && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="roster-menu-team-summary"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setSelectedSwapId(null);
                    setSelectedPitcherSwapId(null);
                    setIsRosterMenuOpen(false);
                    setIsTeamSummaryOpen(true);
                  }}
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 text-xs font-bold transition-colors hover:brightness-110"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Activity
                      size={13}
                      color={pal.accentColor}
                      className="shrink-0"
                    />
                    <span className="truncate">Team Summary</span>
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold tabular-nums shrink-0"
                    style={{
                      backgroundColor: THEME.cardBg,
                      color: pal.accentColor,
                    }}>
                    OVR {team.teamOverall}
                  </span>
                </button>
              )}

              {(onOpenFieldView ||
                (isUserTeam && rosterSubTab === 'PLB' && !isTeamSummaryOpen)) && (
                <div
                  className="pt-1 mt-1 border-t space-y-1"
                  style={{borderColor: THEME.borderHairline}}>
                  {onOpenFieldView && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="roster-menu-field-view"
                      onClick={() => {
                        setIsRosterMenuOpen(false);
                        onOpenFieldView();
                      }}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border text-left flex items-center justify-between gap-2 text-xs font-semibold hover:bg-[#1A2838] transition-colors"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor:
                          outOfPosCount > 0
                            ? THEME.goldBorder
                            : THEME.borderHairline,
                        color: THEME.inkPrimary,
                      }}>
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Shield
                          size={13}
                          color={
                            outOfPosCount > 0 ? THEME.gold : THEME.emerald
                          }
                          className="shrink-0"
                        />
                        <span className="truncate">Field &amp; Defense</span>
                      </span>
                    </button>
                  )}

                  {isUserTeam &&
                    rosterSubTab === 'PLB' &&
                    !isTeamSummaryOpen && (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="roster-menu-auto-optimize"
                        onClick={() => {
                          setIsRosterMenuOpen(false);
                          setSelectedSwapId(null);
                          setSelectedPitcherSwapId(null);
                          setBatterSort(null);
                          setPitcherSort(null);
                          onAutoOptimize();
                        }}
                        className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border text-left flex items-center gap-2 text-xs font-semibold hover:bg-[#1A2838] transition-colors"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderHairline,
                          color: THEME.inkPrimary,
                        }}>
                        <Sparkles
                          size={13}
                          color={pal.accentColor}
                          className="shrink-0"
                        />
                        <span className="truncate">Auto-Optimize Lineup</span>
                      </button>
                    )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Streamlined Team Selector + Clean Color-Coded Field View Action Controls */}
        <div className="order-3 md:order-2 w-full md:w-auto md:ml-auto flex items-center gap-2 min-w-0">
          <select
            aria-label="Inspect Club Roster"
            data-testid="roster-team-select"
            value={team.id}
            onChange={(e) => onSelectInspectedTeam(e.target.value)}
            className="min-h-[38px] flex-1 md:flex-none min-w-0 max-w-full px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold truncate"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            {season.teamOrder.map((tid) => {
              const t = season.teams[tid];
              return (
                <option key={tid} value={tid}>
                  {t.code} — {t.city} {t.mascot} ({t.wins}-{t.losses})
                  {tid === season.userTeamId ? ' ★' : ''}
                </option>
              );
            })}
          </select>

          {!isUserTeam && (
            <button
              type="button"
              onClick={() => onSelectInspectedTeam(season.userTeamId)}
              className="min-h-[38px] px-2.5 sm:px-3 rounded-xl border text-xs font-bold hover:bg-[#1C2C3D] whitespace-nowrap shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              My Club
            </button>
          )}

          {onOpenFieldView && (
            <button
              type="button"
              data-testid="roster-open-field-view-button"
              onClick={onOpenFieldView}
              title={
                outOfPosCount > 0
                  ? `Open Field & Defense (${outOfPosCount} out-of-position ${outOfPosCount === 1 ? 'penalty' : 'penalties'})`
                  : 'Open overhead Field & Defense alignment (all natural fits)'
              }
              className="min-h-[38px] px-3 rounded-xl border font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 hover:brightness-110 transition-all whitespace-nowrap shrink-0"
              style={{
                backgroundColor:
                  outOfPosCount > 0 ? THEME.goldSoft : THEME.emeraldSoft,
                borderColor:
                  outOfPosCount > 0 ? THEME.goldBorder : THEME.emeraldBorder,
                color: outOfPosCount > 0 ? THEME.gold : THEME.emerald,
              }}>
              <Shield
                size={14}
                color={outOfPosCount > 0 ? THEME.gold : THEME.emerald}
                className="shrink-0"
              />
              <span>Field View</span>
            </button>
          )}
        </div>
      </div>

      {!isUserTeam && (
        <HeadScoutBanner
          headScout={userHeadScout}
          contextLabel={`Scouting report on ${team.city} ${team.mascot} ratings`}
        />
      )}

      {!isTeamSummaryOpen && isUserTeam && rosterSubTab === 'MINORS' && (
        <HeadScoutBanner
          headScout={userHeadScout}
          halfSpread
          compact
          contextLabel="Minor League prospect projection precision"
        />
      )}

      {isTeamSummaryOpen ? (
        /* DEDICATED TEAM SUMMARY VIEW (Club Overview, Ratings, Payroll & Roster Breakdown) */
        <div data-testid="roster-team-summary-view" className="space-y-3">
          {/* Franchise Identity Hero Card */}
          <section
            className="rounded-2xl border overflow-hidden shadow-lg"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="p-4 sm:p-5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                background: `linear-gradient(135deg, ${pal.heroFrom} 0%, ${pal.heroTo} 100%)`,
                borderColor: 'rgba(255,255,255,0.12)',
              }}>
              <div className="flex items-center gap-3.5 min-w-0">
                <SquareClubBadge team={team} size="lg" />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight leading-none text-white truncate"
                      style={{fontFamily: THEME.fontDisplay}}>
                      {team.city} {team.mascot}
                    </h2>
                    {isUserTeam && (
                      <span
                        className="px-2 py-0.5 rounded text-[10px] font-mono font-bold border whitespace-nowrap"
                        style={{
                          backgroundColor: THEME.goldSoft,
                          borderColor: THEME.goldBorder,
                          color: THEME.gold,
                        }}>
                        YOUR FRANCHISE
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono tabular-nums text-white/80">
                    <span>
                      {team.league} {team.division}
                    </span>
                    <span className="opacity-45">·</span>
                    <span className="font-bold text-white">
                      {team.wins}-{team.losses} (
                      {formatPct(team.wins, team.losses)})
                    </span>
                    <span className="opacity-45">·</span>
                    <span>{team.ballpark}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <span
                  className="px-2.5 py-1 rounded-lg border text-xs font-mono font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: 'rgba(10, 17, 24, 0.5)',
                    borderColor: `${pal.accentColor}66`,
                    color: pal.accentColor,
                  }}>
                  {team.archetype}
                </span>
                {injuredPlbCount > 0 && (
                  <span
                    className="px-2.5 py-1 rounded-lg border text-xs font-mono font-bold"
                    style={{
                      backgroundColor: THEME.crimsonSoft,
                      borderColor: THEME.crimsonBorder,
                      color: THEME.crimson,
                    }}>
                    {injuredPlbCount} on IL
                  </span>
                )}
              </div>
            </div>

            {/* Team Ratings Breakdown: CON / PWR / SPD / DEF / PIT / OVR */}
            <div className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3
                  className="text-xs font-mono font-bold uppercase tracking-widest"
                  style={{color: THEME.inkSecondary}}>
                  Club Rating Profile
                </h3>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{color: THEME.inkMuted}}>
                  {team.archetype} · CON {team.teamContact} · PWR{' '}
                  {team.teamPower} · SPD {team.teamSpeed} · DEF{' '}
                  {team.teamDefense ?? 65} · PIT {team.teamPitching} · OVR{' '}
                  {team.teamOverall}
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {(
                  [
                    {label: 'CON', title: 'Contact', value: team.teamContact},
                    {label: 'PWR', title: 'Power', value: team.teamPower},
                    {label: 'SPD', title: 'Speed', value: team.teamSpeed},
                    {
                      label: 'DEF',
                      title: 'Defense',
                      value: team.teamDefense ?? 65,
                    },
                    {label: 'PIT', title: 'Pitching', value: team.teamPitching},
                    {
                      label: 'OVR',
                      title: 'Overall',
                      value: team.teamOverall,
                      highlight: true,
                    },
                  ] as Array<{
                    label: string;
                    title: string;
                    value: number;
                    highlight?: boolean;
                  }>
                ).map((stat) => {
                  const pill = ratingPillStyle(stat.value);
                  return (
                    <div
                      key={stat.label}
                      title={stat.title}
                      className="rounded-xl border p-2.5 flex flex-col items-center justify-center text-center"
                      style={{
                        backgroundColor: stat.highlight
                          ? pal.heroTo
                          : THEME.surfaceRecessed,
                        borderColor: stat.highlight
                          ? pal.accentColor
                          : THEME.borderHairline,
                      }}>
                      <span
                        className="text-[10px] font-mono font-bold uppercase tracking-widest"
                        style={{
                          color: stat.highlight
                            ? pal.accentColor
                            : THEME.inkMuted,
                        }}>
                        {stat.label}
                      </span>
                      <span
                        className="mt-1 px-2 py-0.5 rounded-md border text-base sm:text-lg font-mono font-extrabold tabular-nums leading-tight"
                        style={
                          stat.highlight
                            ? {
                                backgroundColor: pal.badgeBg,
                                borderColor: pal.accentColor,
                                color: getContrastText(pal.badgeBg),
                              }
                            : pill
                        }>
                        {stat.value}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Payroll & Roster Breakdown Two-Column Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Live Payroll vs. Budget (Franchise Credits CR ONLY) */}
            <section
              className="rounded-2xl border p-4 shadow-lg space-y-3"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
              }}>
              <div className="flex items-center justify-between gap-2">
                <h3
                  className="text-xs font-mono font-bold uppercase tracking-widest"
                  style={{color: THEME.inkSecondary}}>
                  Payroll &amp; Budget
                </h3>
                <span
                  className="text-xs font-mono font-bold tabular-nums"
                  style={{
                    color: capSpaceM < 0 ? THEME.crimson : pal.accentColor,
                  }}>
                  Payroll {teamPayroll.toFixed(1)}/{teamBudgetM}M CR
                </span>
              </div>

              <div className="space-y-1.5">
                <div
                  className="w-full h-2.5 rounded-full overflow-hidden border"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${payrollPct}%`,
                      backgroundColor:
                        capSpaceM < 0
                          ? THEME.crimson
                          : payrollPct >= 90
                            ? THEME.gold
                            : THEME.emerald,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                  <span style={{color: THEME.inkMuted}}>
                    {payrollPct.toFixed(0)}% of budget committed
                  </span>
                  <span
                    className="font-bold"
                    style={{
                      color: capSpaceM < 0 ? THEME.crimson : THEME.emerald,
                    }}>
                    {capSpaceM >= 0
                      ? `${capSpaceM.toFixed(1)}M CR Space`
                      : `${Math.abs(capSpaceM).toFixed(1)}M CR Over`}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div
                    className="text-[10px] font-mono uppercase tracking-wider"
                    style={{color: THEME.inkMuted}}>
                    Cash Reserve
                  </div>
                  <div
                    className="text-sm sm:text-base font-mono font-extrabold tabular-nums mt-0.5"
                    style={{color: THEME.emerald}}>
                    {formatCreditsM(team.finances.cashReserve)}
                  </div>
                </div>
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div
                    className="text-[10px] font-mono uppercase tracking-wider"
                    style={{color: THEME.inkMuted}}>
                    Annual Budget
                  </div>
                  <div
                    className="text-sm sm:text-base font-mono font-extrabold tabular-nums mt-0.5"
                    style={{color: THEME.inkPrimary}}>
                    {teamBudgetM}M CR
                  </div>
                </div>
              </div>
            </section>

            {/* Pro & Minors Roster Breakdown */}
            <section
              className="rounded-2xl border p-4 shadow-lg space-y-3"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
              }}>
              <div className="flex items-center justify-between gap-2">
                <h3
                  className="text-xs font-mono font-bold uppercase tracking-widest"
                  style={{color: THEME.inkSecondary}}>
                  Organization Depth
                </h3>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{color: THEME.inkMuted}}>
                  Min {MIN_PRO_HITTERS}H / {MIN_PRO_PITCHERS}P Pro
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="team-summary-open-pro-btn"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setIsTeamSummaryOpen(false);
                    onChangeRosterSubTab('PLB');
                  }}
                  className="rounded-xl border p-3 text-left hover:bg-[#1A2838] transition-colors space-y-1"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: rosterLegality.isLegal
                      ? THEME.borderHairline
                      : THEME.crimson,
                  }}>
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="text-[10px] font-mono font-bold uppercase tracking-wider"
                      style={{color: pal.accentColor}}>
                      Pro Roster
                    </span>
                    <span
                      className="text-xs font-mono font-extrabold tabular-nums"
                      style={{color: THEME.inkPrimary}}>
                      {rosterLegality.total}
                    </span>
                  </div>
                  <div
                    className="text-xs font-mono tabular-nums"
                    style={{color: THEME.inkSecondary}}>
                    {rosterLegality.hitters} Hitters · {rosterLegality.pitchers}{' '}
                    Pitchers
                  </div>
                  <div
                    className="text-[10px] font-mono tabular-nums"
                    style={{
                      color:
                        injuredPlbCount > 0 ? THEME.crimson : THEME.emerald,
                    }}>
                    {injuredPlbCount > 0
                      ? `${injuredPlbCount} on IL`
                      : 'Fully Healthy'}
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="team-summary-open-minors-btn"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setIsTeamSummaryOpen(false);
                    onChangeRosterSubTab('MINORS');
                  }}
                  className="rounded-xl border p-3 text-left hover:bg-[#1A2838] transition-colors space-y-1"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="text-[10px] font-mono font-bold uppercase tracking-wider"
                      style={{color: THEME.emerald}}>
                      Minors (MiLB)
                    </span>
                    <span
                      className="text-xs font-mono font-extrabold tabular-nums"
                      style={{color: THEME.inkPrimary}}>
                      {sortedMinors.length}
                    </span>
                  </div>
                  <div
                    className="text-xs font-mono tabular-nums"
                    style={{color: THEME.inkSecondary}}>
                    {minorHitters.length} Hitters · {minorPitchers.length}{' '}
                    Pitchers
                  </div>
                  <div
                    className="text-[10px] font-mono tabular-nums"
                    style={{color: THEME.inkMuted}}>
                    {team.minorWins ?? 0}-{team.minorLosses ?? 0}
                    {injuredMinorCount > 0 ? ` · ${injuredMinorCount} IL` : ''}
                  </div>
                </button>
              </div>

              <div
                className="rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs"
                style={{
                  backgroundColor:
                    outOfPosCount > 0 ? THEME.goldSoft : THEME.emeraldSoft,
                  borderColor:
                    outOfPosCount > 0 ? THEME.goldBorder : THEME.emeraldBorder,
                }}>
                <span
                  className="font-mono font-bold"
                  style={{
                    color: outOfPosCount > 0 ? THEME.gold : THEME.emerald,
                  }}>
                  Defense Alignment · DEF {team.teamDefense ?? 65}
                </span>
                <span
                  className="font-mono text-[11px] font-bold"
                  style={{
                    color: outOfPosCount > 0 ? THEME.gold : THEME.emerald,
                  }}>
                  {outOfPosCount > 0
                    ? `${outOfPosCount} Out of Position`
                    : 'All Natural Fits'}
                </span>
              </div>
            </section>
          </div>
        </div>
      ) : rosterSubTab === 'PLB' ? (
        <>
          {/* Only display Pro Roster Legality Alert when actually illegal (< 12 Hitters or < 10 Pitchers) */}
          {!rosterLegality.isLegal && (
            <div
              data-testid="roster-legality-bar"
              role="alert"
              className="rounded-xl border px-3 sm:px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums"
              style={{
                backgroundColor: 'rgba(248, 113, 113, 0.13)',
                borderColor: THEME.crimson,
              }}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                <span
                  data-testid="roster-legality-badge"
                  className="px-2 py-0.5 rounded border text-[10px] font-extrabold uppercase tracking-wider shrink-0"
                  style={{
                    backgroundColor: THEME.crimson,
                    borderColor: THEME.crimson,
                    color: '#0A1118',
                  }}>
                  ACTION REQUIRED
                </span>
                <span
                  style={{
                    color: rosterLegality.isUnderHitters
                      ? THEME.crimson
                      : THEME.inkSecondary,
                  }}>
                  Hitters:{' '}
                  <strong
                    style={{
                      color: rosterLegality.isUnderHitters
                        ? THEME.crimson
                        : THEME.inkPrimary,
                    }}>
                    {rosterLegality.hitters}
                  </strong>{' '}
                  (Min {MIN_PRO_HITTERS})
                </span>
                <span
                  style={{
                    color: rosterLegality.isUnderPitchers
                      ? THEME.crimson
                      : THEME.inkSecondary,
                  }}>
                  Pitchers:{' '}
                  <strong
                    style={{
                      color: rosterLegality.isUnderPitchers
                        ? THEME.crimson
                        : THEME.inkPrimary,
                    }}>
                    {rosterLegality.pitchers}
                  </strong>{' '}
                  (Min {MIN_PRO_PITCHERS})
                </span>
              </div>
              {isUserTeam && (
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span
                    className="text-[11px] font-sans font-semibold leading-snug"
                    style={{color: THEME.crimson}}>
                    {rosterLegality.blockingMessage}
                  </span>
                  {(rosterLegality.isUnderHitters ||
                    rosterLegality.isUnderPitchers) && (
                    <button
                      type="button"
                      data-testid="roster-legality-go-minors-btn"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setSelectedSwapId(null);
                        setSelectedPitcherSwapId(null);
                        onChangeRosterSubTab('MINORS');
                      }}
                      className="px-2.5 py-1 rounded-lg font-sans font-bold text-[11px] shrink-0"
                      style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                      Call Up from Minors →
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Unified Pro Roster Card with Interactive Batters / Pitchers Tabs */}
          <div
            className="rounded-2xl border overflow-hidden shadow-lg"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <div
              data-testid="roster-pro-toolbar-row"
              className="px-2.5 sm:px-4 py-2 border-b flex items-center justify-between gap-2 flex-nowrap"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
              }}>
              {/* Batters / Pitchers Interactive Segmented Tabs */}
              <div
                role="tablist"
                aria-label="Pro Roster Section"
                data-testid="roster-pro-section-tabs"
                className="inline-flex items-center p-0.5 rounded-lg border shrink-0"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={proRosterTab === 'BATTERS'}
                  data-testid="roster-tab-batters"
                  onClick={() => {
                    if (proRosterTab !== 'BATTERS') {
                      gameAudio.playCrispClick();
                      setSelectedSwapId(null);
                      setSelectedPitcherSwapId(null);
                      setProRosterTab('BATTERS');
                    }
                  }}
                  className="h-8 px-2.5 sm:px-3.5 rounded-md border text-[11px] sm:text-xs font-extrabold uppercase tracking-wide sm:tracking-wider transition-all whitespace-nowrap shrink-0 flex items-center justify-center"
                  style={
                    proRosterTab === 'BATTERS'
                      ? {
                          backgroundColor: pal.badgeBg,
                          color: getContrastText(pal.badgeBg),
                          borderColor: pal.accentColor,
                        }
                      : {
                          backgroundColor: 'transparent',
                          color: THEME.inkSecondary,
                          borderColor: 'transparent',
                        }
                  }>
                  Batters
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={proRosterTab === 'PITCHERS'}
                  data-testid="roster-tab-pitchers"
                  onClick={() => {
                    if (proRosterTab !== 'PITCHERS') {
                      gameAudio.playCrispClick();
                      setSelectedSwapId(null);
                      setSelectedPitcherSwapId(null);
                      setProRosterTab('PITCHERS');
                    }
                  }}
                  className="h-8 px-2.5 sm:px-3.5 rounded-md border text-[11px] sm:text-xs font-extrabold uppercase tracking-wide sm:tracking-wider transition-all whitespace-nowrap shrink-0 flex items-center justify-center"
                  style={
                    proRosterTab === 'PITCHERS'
                      ? {
                          backgroundColor: pal.badgeBg,
                          color: getContrastText(pal.badgeBg),
                          borderColor: pal.accentColor,
                        }
                      : {
                          backgroundColor: 'transparent',
                          color: THEME.inkSecondary,
                          borderColor: 'transparent',
                        }
                  }>
                  Pitchers
                </button>
              </div>

              {/* Single-Row Right-Aligned Actions: Auto + Icon-Only Columns */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
                {proRosterTab === 'BATTERS' && (
                  <span
                    className="text-[11px] font-mono hidden lg:inline whitespace-nowrap"
                    style={{color: THEME.inkMuted}}>
                    80+ Elite · 65–79 Solid · AS = All-Star
                  </span>
                )}
                {proRosterTab === 'BATTERS' &&
                  isUserTeam &&
                  onSmartOrderLineup && (
                    <button
                      type="button"
                      data-testid="roster-auto-order-button"
                      onClick={() => {
                        setSelectedSwapId(null);
                        setSelectedPitcherSwapId(null);
                        setBatterSort(null);
                        onSmartOrderLineup();
                      }}
                      title="Auto-order #1–#9 batting lineup"
                      className="h-8 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#1C2C3D] transition-colors whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      <Sparkles size={12} color={pal.accentColor} />
                      <span>Auto</span>
                    </button>
                  )}
                {renderColumnsButton(
                  proRosterTab === 'BATTERS' ? 'proHitters' : 'proPitchers',
                )}
              </div>
            </div>

            {renderRosterInjuryAlertBanner()}

            {proRosterTab === 'BATTERS' ? (
              <>
                {selectedSwapInfo && (
                  <div
                    data-testid="roster-swap-banner"
                    className="px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-bold"
                    style={{
                      backgroundColor: pal.heroTo,
                      borderColor: pal.accentColor,
                    }}>
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold shrink-0"
                        style={{
                          backgroundColor: pal.badgeBg,
                          color: getContrastText(pal.badgeBg),
                        }}>
                        {selectedSwapInfo.slotLabel}
                      </span>
                      <span
                        className="truncate"
                        style={{color: THEME.inkPrimary}}>
                        Swapping: {selectedSwapInfo.name} (
                        {selectedSwapInfo.pos}) —{' '}
                        <span style={{color: pal.accentColor}}>
                          {selectedSwapInfo.isBench
                            ? 'tap any #1–#9 starter to swap in'
                            : 'tap another batter to swap'}
                        </span>
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="roster-swap-cancel"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setSelectedSwapId(null);
                      }}
                      className="px-2.5 py-1 min-h-[30px] rounded-lg border text-[11px] font-bold hover:bg-[#1C2C3D] shrink-0"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      Cancel
                    </button>
                  </div>
                )}

                {batterSort && activeBatterSortCol && (
                  <div
                    data-testid="roster-batter-sort-banner"
                    className="px-3.5 py-1.5 border-b flex items-center justify-between gap-2 text-[11px] font-mono"
                    style={{
                      backgroundColor: '#0E1722',
                      borderColor: THEME.borderHairline,
                      color: THEME.inkSecondary,
                    }}>
                    <span className="truncate">
                      Sorted by{' '}
                      <strong style={{color: pal.accentColor}}>
                        {activeBatterSortCol.label}
                      </strong>{' '}
                      ({batterSort.dir === 'desc' ? 'High → Low' : 'Low → High'})
                    </span>
                    <button
                      type="button"
                      data-testid="roster-batter-sort-reset"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setBatterSort(null);
                      }}
                      className="px-2 py-0.5 rounded-md border text-[10px] font-bold hover:bg-[#1C2C3D] shrink-0"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      Lineup Order
                    </button>
                  </div>
                )}

                <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto">
                  <table
                    data-testid="roster-batting-table"
                    className="w-full text-xs tabular-nums whitespace-nowrap">
                    <thead>
                      <tr
                        className="border-b"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderHairline,
                          color: THEME.inkMuted,
                        }}>
                        <th className="p-0 text-center font-semibold">
                          <button
                            type="button"
                            data-testid="roster-th-proHitters-order"
                            title="Default Batting Order (#1–#9 & Bench)"
                            onClick={() => {
                              if (batterSort) {
                                gameAudio.playCrispClick();
                                setBatterSort(null);
                              }
                            }}
                            className={`w-full py-1.5 px-1.5 sm:px-2 text-center font-semibold transition-colors ${
                              batterSort
                                ? 'cursor-pointer hover:text-[#F3F7FB]'
                                : 'cursor-default'
                            }`}
                            style={{
                              color: !batterSort ? pal.accentColor : undefined,
                            }}>
                            {isUserTeam ? 'ORDER' : 'SLOT'}
                          </button>
                        </th>
                        <th
                          className="sticky left-0 z-10 py-1.5 px-2 text-left font-semibold border-r min-w-[144px] max-w-[176px] sm:min-w-[168px] sm:max-w-[216px]"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderRightColor: THEME.borderHairline,
                          }}>
                          PLAYER
                        </th>
                        {proHitterCols.map((col) =>
                          renderStatHeaderCell('proHitters', col),
                        )}
                        {isUserTeam && (
                          <th className="py-2 px-2.5 text-right font-semibold">
                            ACTIONS
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody style={{fontFamily: THEME.fontMono}}>
                      {sortedProBatters ? (
                        sortedProBatters.map((p) => {
                          const isStarterRow = p.lineupSlot !== null;
                          const slotNum =
                            p.lineupSlot !== null ? p.lineupSlot : undefined;
                          return (
                            <HitterRow
                              key={p.id}
                              player={p}
                              columns={proHitterCols}
                              lgWoba={lgWoba}
                              parkRunFactor={getPlayerParkRunFactor(
                                p,
                                season.teams,
                              )}
                              scouted={getScoutedPlayerView(
                                p,
                                userHeadScout,
                                isUserTeam ? 'OWN_PLB' : 'EXTERNAL',
                              )}
                              teamPrimary={team.primaryColor}
                              teamSecondary={team.secondaryColor}
                              teamAccent={pal.accentColor}
                              teamMonogram={pal.monogram}
                              teamBadgeBg={pal.badgeBg}
                              teamHeroTo={pal.heroTo}
                              slotLabel={isStarterRow ? `#${slotNum}` : 'BN'}
                              slotNumber={slotNum}
                              isStarter={isStarterRow}
                              isUserTeam={isUserTeam}
                              currentDayIndex={season.currentDayIndex}
                              isSwapSelected={selectedSwapId === p.id}
                              hasActiveSwapSelection={Boolean(selectedSwapId)}
                              selectedSwapIsStarter={Boolean(
                                !isStarterRow &&
                                  selectedSwapInfo &&
                                  !selectedSwapInfo.isBench,
                              )}
                              onTapSwap={() => handleTapSwapPlayer(p)}
                              onNegotiate={() => onOpenNegotiation(p.id, false)}
                              onSendDown={() => onRequestSendDown(p)}
                              onInspect={() => onOpenPlayerCard(p, team.id)}
                            />
                          );
                        })
                      ) : (
                        <>
                          {starters.map((p, idx) => (
                            <HitterRow
                              key={p.id}
                              player={p}
                              columns={proHitterCols}
                              lgWoba={lgWoba}
                              parkRunFactor={getPlayerParkRunFactor(
                                p,
                                season.teams,
                              )}
                              scouted={getScoutedPlayerView(
                                p,
                                userHeadScout,
                                isUserTeam ? 'OWN_PLB' : 'EXTERNAL',
                              )}
                              teamPrimary={team.primaryColor}
                              teamSecondary={team.secondaryColor}
                              teamAccent={pal.accentColor}
                              teamMonogram={pal.monogram}
                              teamBadgeBg={pal.badgeBg}
                              teamHeroTo={pal.heroTo}
                              slotLabel={`#${idx + 1}`}
                              slotNumber={idx + 1}
                              isStarter
                              isUserTeam={isUserTeam}
                              currentDayIndex={season.currentDayIndex}
                              isSwapSelected={selectedSwapId === p.id}
                              hasActiveSwapSelection={Boolean(selectedSwapId)}
                              onTapSwap={() => handleTapSwapPlayer(p)}
                              onNegotiate={() => onOpenNegotiation(p.id, false)}
                              onSendDown={() => onRequestSendDown(p)}
                              onInspect={() => onOpenPlayerCard(p, team.id)}
                            />
                          ))}
                          {bench.length > 0 && (
                            <tr
                              data-testid="roster-bench-divider"
                              aria-hidden="true"
                              className="border-t-2 border-b"
                              style={{
                                borderTopColor: '#33485E',
                                borderBottomColor: THEME.borderHairline,
                                backgroundColor: '#0C141D',
                              }}>
                              <td
                                colSpan={
                                  2 +
                                  proHitterCols.length +
                                  (isUserTeam ? 1 : 0)
                                }
                                className="py-1.5 px-2.5 text-left">
                                <div className="sticky left-2.5 inline-flex items-center gap-2">
                                  <span
                                    className="text-[10px] font-mono font-extrabold uppercase tracking-[0.16em]"
                                    style={{color: THEME.inkSecondary}}>
                                    BENCH ({bench.length})
                                  </span>
                                  <span
                                    className="inline-block h-px w-12"
                                    style={{backgroundColor: '#33485E'}}
                                  />
                                </div>
                              </td>
                            </tr>
                          )}
                          {bench.map((p) => (
                            <HitterRow
                              key={p.id}
                              player={p}
                              columns={proHitterCols}
                              lgWoba={lgWoba}
                              parkRunFactor={getPlayerParkRunFactor(
                                p,
                                season.teams,
                              )}
                              scouted={getScoutedPlayerView(
                                p,
                                userHeadScout,
                                isUserTeam ? 'OWN_PLB' : 'EXTERNAL',
                              )}
                              teamPrimary={team.primaryColor}
                              teamSecondary={team.secondaryColor}
                              teamAccent={pal.accentColor}
                              teamMonogram={pal.monogram}
                              teamBadgeBg={pal.badgeBg}
                              teamHeroTo={pal.heroTo}
                              slotLabel="BN"
                              isStarter={false}
                              isUserTeam={isUserTeam}
                              currentDayIndex={season.currentDayIndex}
                              isSwapSelected={selectedSwapId === p.id}
                              hasActiveSwapSelection={Boolean(selectedSwapId)}
                              selectedSwapIsStarter={Boolean(
                                selectedSwapInfo && !selectedSwapInfo.isBench,
                              )}
                              onTapSwap={() => handleTapSwapPlayer(p)}
                              onNegotiate={() => onOpenNegotiation(p.id, false)}
                              onSendDown={() => onRequestSendDown(p)}
                              onInspect={() => onOpenPlayerCard(p, team.id)}
                            />
                          ))}
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <>
                {selectedPitcherSwapInfo && (
                  <div
                    data-testid="roster-pitcher-swap-banner"
                    className="px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-bold"
                    style={{
                      backgroundColor: pal.heroTo,
                      borderColor: pal.accentColor,
                    }}>
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold shrink-0"
                        style={{
                          backgroundColor: pal.badgeBg,
                          color: getContrastText(pal.badgeBg),
                        }}>
                        {selectedPitcherSwapInfo.roleLabel}
                      </span>
                      <span
                        className="truncate"
                        style={{color: THEME.inkPrimary}}>
                        Swapping: {selectedPitcherSwapInfo.name} —{' '}
                        <span style={{color: pal.accentColor}}>
                          tap another pitcher to swap
                        </span>
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="roster-pitcher-swap-cancel"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setSelectedPitcherSwapId(null);
                      }}
                      className="px-2.5 py-1 min-h-[30px] rounded-lg border text-[11px] font-bold hover:bg-[#1C2C3D] shrink-0"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      Cancel
                    </button>
                  </div>
                )}

                {pitcherSort && activePitcherSortCol && (
                  <div
                    data-testid="roster-pitcher-sort-banner"
                    className="px-3.5 py-1.5 border-b flex items-center justify-between gap-2 text-[11px] font-mono"
                    style={{
                      backgroundColor: '#0E1722',
                      borderColor: THEME.borderHairline,
                      color: THEME.inkSecondary,
                    }}>
                    <span className="truncate">
                      Sorted by{' '}
                      <strong style={{color: pal.accentColor}}>
                        {activePitcherSortCol.label}
                      </strong>{' '}
                      ({pitcherSort.dir === 'desc' ? 'High → Low' : 'Low → High'})
                    </span>
                    <button
                      type="button"
                      data-testid="roster-pitcher-sort-reset"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setPitcherSort(null);
                      }}
                      className="px-2 py-0.5 rounded-md border text-[10px] font-bold hover:bg-[#1C2C3D] shrink-0"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      Staff Order
                    </button>
                  </div>
                )}

                <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto">
                  <table
                    data-testid="roster-pitching-table"
                    className="w-full text-xs tabular-nums whitespace-nowrap">
                    <thead>
                      <tr
                        className="border-b"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderHairline,
                          color: THEME.inkMuted,
                        }}>
                        <th className="p-0 text-center font-semibold">
                          <button
                            type="button"
                            data-testid="roster-th-proPitchers-role"
                            title="Default Pitching Staff Order (Rotation & Bullpen)"
                            onClick={() => {
                              if (pitcherSort) {
                                gameAudio.playCrispClick();
                                setPitcherSort(null);
                              }
                            }}
                            className={`w-full py-1.5 px-2 text-center font-semibold transition-colors ${
                              pitcherSort
                                ? 'cursor-pointer hover:text-[#F3F7FB]'
                                : 'cursor-default'
                            }`}
                            style={{
                              color: !pitcherSort ? pal.accentColor : undefined,
                            }}>
                            ROLE
                          </button>
                        </th>
                        <th
                          className="sticky left-0 z-10 py-1.5 px-2 text-left font-semibold border-r min-w-[144px] max-w-[176px] sm:min-w-[168px] sm:max-w-[216px]"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderRightColor: THEME.borderHairline,
                          }}>
                          PITCHER
                        </th>
                        {proPitcherCols.map((col) =>
                          renderStatHeaderCell('proPitchers', col, true),
                        )}
                        {isUserTeam && (
                          <th className="py-2 px-2.5 text-right font-semibold">
                            ACTIONS
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody style={{fontFamily: THEME.fontMono}}>
                      {sortedProPitchers ? (
                        sortedProPitchers.map(
                          ({player: p, roleLabel, isNextStarter}) => (
                            <PitcherRow
                              key={p.id}
                              player={p}
                              columns={proPitcherCols}
                              lgEra={lgEra}
                              parkRunFactor={getPlayerParkRunFactor(
                                p,
                                season.teams,
                              )}
                              scouted={getScoutedPlayerView(
                                p,
                                userHeadScout,
                                isUserTeam ? 'OWN_PLB' : 'EXTERNAL',
                              )}
                              teamPrimary={team.primaryColor}
                              teamSecondary={team.secondaryColor}
                              teamAccent={pal.accentColor}
                              teamMonogram={pal.monogram}
                              teamBadgeBg={pal.badgeBg}
                              teamHeroTo={pal.heroTo}
                              roleLabel={roleLabel}
                              isNextStarter={isNextStarter}
                              isUserTeam={isUserTeam}
                              currentDayIndex={season.currentDayIndex}
                              isSwapSelected={selectedPitcherSwapId === p.id}
                              hasActiveSwapSelection={Boolean(
                                selectedPitcherSwapId,
                              )}
                              onTapSwap={() => handleTapSwapPitcher(p)}
                              onNegotiate={() => onOpenNegotiation(p.id, false)}
                              onSendDown={() => onRequestSendDown(p)}
                              onInspect={() => onOpenPlayerCard(p, team.id)}
                            />
                          ),
                        )
                      ) : (
                        <>
                          {rotation.map((p, idx) => {
                            const isNext = idx === 0 && !isPlayerInjured(p);
                            return (
                              <PitcherRow
                                key={p.id}
                                player={p}
                                columns={proPitcherCols}
                                lgEra={lgEra}
                                parkRunFactor={getPlayerParkRunFactor(
                                  p,
                                  season.teams,
                                )}
                                scouted={getScoutedPlayerView(
                                  p,
                                  userHeadScout,
                                  isUserTeam ? 'OWN_PLB' : 'EXTERNAL',
                                )}
                                teamPrimary={team.primaryColor}
                                teamSecondary={team.secondaryColor}
                                teamAccent={pal.accentColor}
                                teamMonogram={pal.monogram}
                                teamBadgeBg={pal.badgeBg}
                                teamHeroTo={pal.heroTo}
                                roleLabel={`SP${idx + 1}`}
                                isNextStarter={isNext}
                                isUserTeam={isUserTeam}
                                currentDayIndex={season.currentDayIndex}
                                isSwapSelected={selectedPitcherSwapId === p.id}
                                hasActiveSwapSelection={Boolean(
                                  selectedPitcherSwapId,
                                )}
                                onTapSwap={() => handleTapSwapPitcher(p)}
                                onNegotiate={() =>
                                  onOpenNegotiation(p.id, false)
                                }
                                onSendDown={() => onRequestSendDown(p)}
                                onInspect={() => onOpenPlayerCard(p, team.id)}
                              />
                            );
                          })}
                          {bullpen.length > 0 && (
                            <tr
                              data-testid="roster-bullpen-divider"
                              aria-hidden="true"
                              className="border-t-2 border-b"
                              style={{
                                borderTopColor: '#33485E',
                                borderBottomColor: THEME.borderHairline,
                                backgroundColor: '#0C141D',
                              }}>
                              <td
                                colSpan={
                                  2 +
                                  proPitcherCols.length +
                                  (isUserTeam ? 1 : 0)
                                }
                                className="py-1.5 px-2.5 text-left">
                                <div className="sticky left-2.5 inline-flex items-center gap-2">
                                  <span
                                    className="text-[10px] font-mono font-extrabold uppercase tracking-[0.16em]"
                                    style={{color: THEME.inkSecondary}}>
                                    {bullpen.some((bp) => bp.role === 'SP')
                                      ? `BULLPEN / LONG RELIEF (${bullpen.length})`
                                      : `BULLPEN / RELIEF PITCHERS (${bullpen.length})`}
                                  </span>
                                  <span
                                    className="inline-block h-px w-12"
                                    style={{backgroundColor: '#33485E'}}
                                  />
                                </div>
                              </td>
                            </tr>
                          )}
                          {bullpen.map((p) => (
                            <PitcherRow
                              key={p.id}
                              player={p}
                              columns={proPitcherCols}
                              lgEra={lgEra}
                              parkRunFactor={getPlayerParkRunFactor(
                                p,
                                season.teams,
                              )}
                              scouted={getScoutedPlayerView(
                                p,
                                userHeadScout,
                                isUserTeam ? 'OWN_PLB' : 'EXTERNAL',
                              )}
                              teamPrimary={team.primaryColor}
                              teamSecondary={team.secondaryColor}
                              teamAccent={pal.accentColor}
                              teamMonogram={pal.monogram}
                              teamBadgeBg={pal.badgeBg}
                              teamHeroTo={pal.heroTo}
                              roleLabel={p.role === 'SP' ? 'SP·LR' : p.role}
                              isNextStarter={false}
                              isUserTeam={isUserTeam}
                              currentDayIndex={season.currentDayIndex}
                              isSwapSelected={selectedPitcherSwapId === p.id}
                              hasActiveSwapSelection={Boolean(
                                selectedPitcherSwapId,
                              )}
                              onTapSwap={() => handleTapSwapPitcher(p)}
                              onNegotiate={() => onOpenNegotiation(p.id, false)}
                              onSendDown={() => onRequestSendDown(p)}
                              onInspect={() => onOpenPlayerCard(p, team.id)}
                            />
                          ))}
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      ) : (
        /* UNIFIED MINOR LEAGUE ROSTER VIEW */
        <div className="space-y-4">
          <div
            className="rounded-2xl border p-3.5 shadow-lg space-y-3"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="px-2.5 py-1 rounded-lg font-mono text-xs font-bold shrink-0"
                  style={{
                    backgroundColor: THEME.emeraldSoft,
                    color: THEME.emerald,
                    border: `1px solid ${THEME.emeraldBorder}`,
                  }}>
                  MiLB
                </span>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-bold truncate">
                    {team.minorClubName || `${team.city} Minors`}
                  </div>
                  <div
                    className="text-xs font-mono"
                    style={{color: THEME.inkSecondary}}>
                    {minorHitters.length} Hitters · {minorPitchers.length}{' '}
                    Pitchers · {sortedMinors.length} Total Minor Leaguers
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums shrink-0">
                <div
                  data-testid="minors-pro-roster-count"
                  className="px-3 py-1.5 rounded-xl border text-right"
                  style={{
                    backgroundColor: rosterLegality.isLegal
                      ? THEME.surfaceRecessed
                      : 'rgba(248, 113, 113, 0.13)',
                    borderColor: rosterLegality.isLegal
                      ? THEME.borderHairline
                      : THEME.crimson,
                  }}>
                  <div
                    className="text-[10px] uppercase tracking-wider"
                    style={{
                      color: rosterLegality.isLegal
                        ? THEME.inkMuted
                        : THEME.crimson,
                    }}>
                    Pro Roster (Uncapped)
                  </div>
                  <div className="text-sm font-bold">
                    {rosterLegality.total} PRO{' '}
                    <span
                      className="text-xs font-normal"
                      style={{color: THEME.inkSecondary}}>
                      ({rosterLegality.hitters}H / {rosterLegality.pitchers}P)
                    </span>
                  </div>
                </div>
                <div
                  className="px-3 py-1.5 rounded-xl border text-right"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div
                    className="text-[10px] uppercase tracking-wider"
                    style={{color: THEME.inkMuted}}>
                    Minor League Record
                  </div>
                  <div className="text-sm font-bold">
                    {team.minorWins ?? 0}-{team.minorLosses ?? 0}{' '}
                    <span
                      className="text-xs font-normal"
                      style={{color: THEME.inkSecondary}}>
                      ({formatPct(team.minorWins ?? 0, team.minorLosses ?? 0)})
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Minors Sort Controls */}
            <div
              className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2"
              style={{borderColor: THEME.borderHairline}}>
              <span
                className="text-[11px] font-mono uppercase tracking-wider"
                style={{color: THEME.inkMuted}}>
                Sort Minor Leaguers
              </span>
              <div className="flex items-center gap-1">
                {(['POT', 'OVR', 'AGE'] as const).map((sk) => (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setMinorSortBy(sk);
                      setMinorBatterSort(null);
                      setMinorPitcherSort(null);
                    }}
                    className="px-2.5 py-1 min-h-[32px] rounded-lg text-xs font-mono font-bold border transition-colors"
                    style={{
                      backgroundColor:
                        minorSortBy === sk ? pal.badgeBg : THEME.surfaceRecessed,
                      color:
                        minorSortBy === sk
                          ? getContrastText(pal.badgeBg)
                          : THEME.inkSecondary,
                      borderColor:
                        minorSortBy === sk
                          ? pal.accentColor
                          : THEME.borderHairline,
                    }}>
                    {sk === 'AGE' ? 'Youngest' : sk}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Minor League Hitters Table */}
          <div
            className="rounded-2xl border overflow-hidden shadow-lg"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="px-3.5 sm:px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
              }}>
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h3
                  data-testid="roster-minors-hitters-heading"
                  className="text-sm font-bold uppercase tracking-wider">
                  Hitters
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {renderColumnsButton('minorsHitters')}
              </div>
            </div>
            {minorBatterSort && activeMinorBatterSortCol && (
              <div
                data-testid="roster-minor-batter-sort-banner"
                className="px-3.5 py-1.5 border-b flex items-center justify-between gap-2 text-[11px] font-mono"
                style={{
                  backgroundColor: '#0E1722',
                  borderColor: THEME.borderHairline,
                  color: THEME.inkSecondary,
                }}>
                <span className="truncate">
                  Sorted by{' '}
                  <strong style={{color: pal.accentColor}}>
                    {activeMinorBatterSortCol.label}
                  </strong>{' '}
                  ({minorBatterSort.dir === 'desc' ? 'High → Low' : 'Low → High'})
                </span>
                <button
                  type="button"
                  data-testid="roster-minor-batter-sort-reset"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setMinorBatterSort(null);
                  }}
                  className="px-2 py-0.5 rounded-md border text-[10px] font-bold hover:bg-[#1C2C3D] shrink-0"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  Default Order
                </button>
              </div>
            )}
            <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto">
              <table
                data-testid="roster-minors-hitters-table"
                className="w-full text-xs tabular-nums whitespace-nowrap">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkMuted,
                    }}>
                    <th
                      className="sticky left-0 z-10 p-0 text-left font-semibold border-r min-w-[144px] max-w-[176px] sm:min-w-[168px] sm:max-w-[216px]"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderRightColor: THEME.borderHairline,
                      }}>
                      <button
                        type="button"
                        data-testid="roster-th-minorsHitters-player"
                        title={
                          minorBatterSort
                            ? 'Reset to Default Order'
                            : 'Minor League Batter'
                        }
                        onClick={() => {
                          if (minorBatterSort) {
                            gameAudio.playCrispClick();
                            setMinorBatterSort(null);
                          }
                        }}
                        className={`w-full py-1.5 px-2 text-left font-semibold transition-colors ${
                          minorBatterSort
                            ? 'cursor-pointer hover:text-[#F3F7FB]'
                            : 'cursor-default'
                        }`}
                        style={{
                          color: !minorBatterSort ? pal.accentColor : undefined,
                        }}>
                        PLAYER
                      </button>
                    </th>
                    {minorsHitterCols.map((col) =>
                      renderStatHeaderCell('minorsHitters', col),
                    )}
                    {isUserTeam && (
                      <th className="py-2 px-2.5 text-right font-semibold">
                        CALL UP
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody style={{fontFamily: THEME.fontMono}}>
                  {displayedMinorHitters.length === 0 ? (
                    <tr>
                      <td
                        colSpan={
                          1 + minorsHitterCols.length + (isUserTeam ? 1 : 0)
                        }
                        className="p-4 text-center text-xs"
                        style={{color: THEME.inkMuted}}>
                        No hitters on the Minor League roster.
                      </td>
                    </tr>
                  ) : (
                    displayedMinorHitters.map((p) => {
                      const mHs = computeHitterStats(p.minorStats?.batting, {
                        defenseRating: p.defense,
                        position: p.position,
                        lgWoba,
                      });
                      const sc = getScoutedPlayerView(
                        p,
                        userHeadScout,
                        isUserTeam ? 'OWN_MILB' : 'EXTERNAL',
                      );
                      const injured = isPlayerInjured(p);
                      const isExpiring = (p.contract?.yearsRemaining ?? 1) <= 0;
                      const rowBg = injured
                        ? 'rgba(248, 113, 113, 0.08)'
                        : isExpiring
                          ? 'rgba(245, 158, 11, 0.11)'
                          : THEME.cardBg;
                      const stickyBg = injured
                        ? '#22151A'
                        : isExpiring
                          ? '#221A10'
                          : THEME.cardBg;
                      return (
                        <tr
                          key={p.id}
                          data-testid={`roster-minor-hitter-row-${p.id}`}
                          data-expiring={isExpiring ? 'true' : undefined}
                          className={`border-b last:border-b-0 transition-colors ${
                            isExpiring
                              ? 'hover:bg-amber-500/[0.17]'
                              : 'hover:bg-[#182636]'
                          }`}
                          style={{
                            borderColor: THEME.borderHairline,
                            backgroundColor: rowBg,
                          }}>
                          <td
                            className={`sticky left-0 z-10 py-1 px-2 font-semibold whitespace-nowrap border-r min-w-[144px] max-w-[176px] sm:min-w-[168px] sm:max-w-[216px] ${
                              isExpiring ? 'border-l-2 border-l-amber-400' : ''
                            }`}
                            style={{
                              fontFamily: THEME.fontSans,
                              backgroundColor: stickyBg,
                              borderRightColor: THEME.borderHairline,
                            }}>
                            <button
                              type="button"
                              onClick={() => onOpenPlayerCard(p, team.id)}
                              className="w-full max-w-full flex items-center gap-1.5 text-left hover:underline min-w-0">
                              <span className="shrink-0">
                                <PlayerPortrait
                                  id={p.id}
                                  name={p.name}
                                  ethnicity={p.ethnicity}
                                  age={p.age}
                                  position={p.position}
                                  jerseyNumber={p.jerseyNumber}
                                  portraitSeed={p.portraitSeed}
                                  primaryColor={team.primaryColor}
                                  secondaryColor={team.secondaryColor}
                                  accentColor={pal.accentColor}
                                  teamMonogram={pal.monogram}
                                  size="xs"
                                />
                              </span>
                              <div className="min-w-0 flex-1 flex flex-col">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="truncate leading-tight">
                                    {p.name}
                                  </span>
                                  {isExpiring && (
                                    <span
                                      data-testid={`roster-expiring-badge-${p.id}`}
                                      title="Contract expiring — extend before end of Week 8 or player enters Free Agency"
                                      className="shrink-0 bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase tracking-wider leading-none">
                                      EXPIRING
                                    </span>
                                  )}
                                  {p.draftInfo && (
                                    <span
                                      className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-bold border leading-none"
                                      style={{
                                        backgroundColor: THEME.goldSoft,
                                        borderColor: THEME.goldBorder,
                                        color: THEME.gold,
                                      }}>
                                      R{p.draftInfo.round}
                                    </span>
                                  )}
                                  {injured && p.injury && (
                                    <span
                                      title={`${p.injury.type} (${p.injury.daysRemaining}d remaining)`}
                                      className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-extrabold border leading-none"
                                      style={{
                                        backgroundColor: THEME.crimsonSoft,
                                        borderColor: THEME.crimsonBorder,
                                        color: THEME.crimson,
                                      }}>
                                      IL ({p.injury.daysRemaining}d)
                                    </span>
                                  )}
                                </div>
                                <span
                                  data-testid={`roster-minor-hitter-meta-${p.id}`}
                                  className="text-[10px] text-[#8BA0B5] leading-tight font-mono font-medium tabular-nums truncate mt-[1px]">
                                  {p.position} · {p.bats} · {p.age}
                                </span>
                              </div>
                            </button>
                          </td>
                          {minorsHitterCols.map((col) =>
                            renderHitterStatCell(col.id, {
                              player: p,
                              hs: mHs,
                              scouted: sc,
                              isMinors: true,
                            }),
                          )}
                          {isUserTeam && (
                            <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {isExpiring && (
                                  <button
                                    type="button"
                                    data-testid={`roster-minor-extend-${p.id}`}
                                    onClick={() => onOpenNegotiation(p.id, false)}
                                    className="px-2 py-1 rounded-lg border text-[10px] font-bold bg-amber-500/20 text-amber-300 border-amber-400/50 hover:bg-amber-500/30 transition-colors">
                                    Extend
                                  </button>
                                )}
                                <button
                                  type="button"
                                  data-testid={`roster-minor-callup-${p.id}`}
                                  title={`Promote ${p.name} directly to Pro Roster (${rosterLegality.total} → ${rosterLegality.total + 1} PRO)`}
                                  onClick={() => onRequestCallUp(p)}
                                  className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 hover:opacity-90 active:scale-95 transition-all"
                                  style={{
                                    backgroundColor: THEME.emerald,
                                    color: '#0A1118',
                                  }}>
                                  ↑ Call Up
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Minor League Pitchers Table */}
          <div
            className="rounded-2xl border overflow-hidden shadow-lg"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="px-3.5 sm:px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
              }}>
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h3
                  data-testid="roster-minors-pitchers-heading"
                  className="text-sm font-bold uppercase tracking-wider">
                  Pitchers
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {renderColumnsButton('minorsPitchers')}
              </div>
            </div>
            {minorPitcherSort && activeMinorPitcherSortCol && (
              <div
                data-testid="roster-minor-pitcher-sort-banner"
                className="px-3.5 py-1.5 border-b flex items-center justify-between gap-2 text-[11px] font-mono"
                style={{
                  backgroundColor: '#0E1722',
                  borderColor: THEME.borderHairline,
                  color: THEME.inkSecondary,
                }}>
                <span className="truncate">
                  Sorted by{' '}
                  <strong style={{color: pal.accentColor}}>
                    {activeMinorPitcherSortCol.label}
                  </strong>{' '}
                  ({minorPitcherSort.dir === 'desc' ? 'High → Low' : 'Low → High'})
                </span>
                <button
                  type="button"
                  data-testid="roster-minor-pitcher-sort-reset"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setMinorPitcherSort(null);
                  }}
                  className="px-2 py-0.5 rounded-md border text-[10px] font-bold hover:bg-[#1C2C3D] shrink-0"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  Default Order
                </button>
              </div>
            )}
            <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto">
              <table
                data-testid="roster-minors-pitchers-table"
                className="w-full text-xs tabular-nums whitespace-nowrap">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkMuted,
                    }}>
                    <th
                      className="sticky left-0 z-10 p-0 text-center font-semibold w-[48px] min-w-[48px] max-w-[48px]"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                      }}>
                      <button
                        type="button"
                        data-testid="roster-th-minorsPitchers-role"
                        title="Default Pitching Order (Starters & Relievers)"
                        onClick={() => {
                          if (minorPitcherSort) {
                            gameAudio.playCrispClick();
                            setMinorPitcherSort(null);
                          }
                        }}
                        className={`w-full py-1.5 px-1.5 text-center font-semibold transition-colors ${
                          minorPitcherSort
                            ? 'cursor-pointer hover:text-[#F3F7FB]'
                            : 'cursor-default'
                        }`}
                        style={{
                          color: !minorPitcherSort ? pal.accentColor : undefined,
                        }}>
                        ROLE
                      </button>
                    </th>
                    <th
                      className="sticky left-[48px] z-10 py-1.5 px-2 text-left font-semibold border-r min-w-[144px] max-w-[176px] sm:min-w-[168px] sm:max-w-[216px]"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderRightColor: THEME.borderHairline,
                      }}>
                      PITCHER
                    </th>
                    {displayedMinorsPitcherCols.map((col) =>
                      renderStatHeaderCell('minorsPitchers', col, true),
                    )}
                  </tr>
                </thead>
                <tbody style={{fontFamily: THEME.fontMono}}>
                  {displayedMinorPitchers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={2 + displayedMinorsPitcherCols.length}
                        className="p-4 text-center text-xs"
                        style={{color: THEME.inkMuted}}>
                        No pitchers on the Minor League roster.
                      </td>
                    </tr>
                  ) : (
                    displayedMinorPitchers.map((p) => {
                      const mPs = computePitcherStats(p.minorStats?.pitching, {
                        role: p.role,
                        lgEra,
                      });
                      const sc = getScoutedPlayerView(
                        p,
                        userHeadScout,
                        isUserTeam ? 'OWN_MILB' : 'EXTERNAL',
                      );
                      const injured = isPlayerInjured(p);
                      const isExpiring = (p.contract?.yearsRemaining ?? 1) <= 0;
                      const roleLabel = p.role === 'SP' ? 'SP' : p.role === 'CL' ? 'CL' : 'RP';
                      const isSp = roleLabel === 'SP';
                      const rowBg = injured
                        ? 'rgba(248, 113, 113, 0.08)'
                        : isExpiring
                          ? 'rgba(245, 158, 11, 0.11)'
                          : isSp
                            ? THEME.cardBg
                            : '#0F1822';
                      const stickyBg = injured
                        ? '#22151A'
                        : isExpiring
                          ? '#221A10'
                          : isSp
                            ? THEME.cardBg
                            : '#0F1822';
                      return (
                        <tr
                          key={p.id}
                          data-testid={`roster-minor-pitcher-row-${p.id}`}
                          data-expiring={isExpiring ? 'true' : undefined}
                          className={`border-b last:border-b-0 transition-colors ${
                            isExpiring
                              ? 'hover:bg-amber-500/[0.17]'
                              : 'hover:bg-[#182636]'
                          }`}
                          style={{
                            borderColor: THEME.borderHairline,
                            backgroundColor: rowBg,
                          }}>
                          <td
                            className={`sticky left-0 z-10 py-1.5 px-1.5 text-center font-bold whitespace-nowrap w-[48px] min-w-[48px] max-w-[48px] ${
                              isExpiring ? 'border-l-2 border-l-amber-400' : ''
                            }`}
                            style={{
                              backgroundColor: stickyBg,
                            }}>
                            <span
                              data-testid={`roster-minor-pitcher-role-${p.id}`}
                              className="inline-block min-w-[28px] px-1.5 py-0.5 rounded text-[10px] font-extrabold text-center"
                              style={{
                                backgroundColor: injured
                                  ? THEME.crimsonSoft
                                  : roleLabel === 'CL'
                                    ? THEME.crimsonSoft
                                    : isSp
                                      ? THEME.emeraldSoft
                                      : THEME.surfaceRecessed,
                                color: injured
                                  ? THEME.crimson
                                  : roleLabel === 'CL'
                                    ? THEME.crimson
                                    : isSp
                                      ? THEME.emerald
                                      : THEME.inkSecondary,
                              }}>
                              {injured ? 'IL' : roleLabel}
                            </span>
                          </td>
                          <td
                            className="sticky left-[48px] z-10 py-1 px-2 font-semibold whitespace-nowrap border-r min-w-[144px] max-w-[176px] sm:min-w-[168px] sm:max-w-[216px]"
                            style={{
                              fontFamily: THEME.fontSans,
                              backgroundColor: stickyBg,
                              borderRightColor: THEME.borderHairline,
                            }}>
                            <button
                              type="button"
                              onClick={() => onOpenPlayerCard(p, team.id)}
                              className="w-full max-w-full flex items-center gap-1.5 text-left hover:underline min-w-0">
                              <span className="shrink-0">
                                <PlayerPortrait
                                  id={p.id}
                                  name={p.name}
                                  ethnicity={p.ethnicity}
                                  age={p.age}
                                  position={p.position}
                                  jerseyNumber={p.jerseyNumber}
                                  portraitSeed={p.portraitSeed}
                                  primaryColor={team.primaryColor}
                                  secondaryColor={team.secondaryColor}
                                  accentColor={pal.accentColor}
                                  teamMonogram={pal.monogram}
                                  size="xs"
                                />
                              </span>
                              <div className="min-w-0 flex-1 flex flex-col">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="truncate leading-tight">
                                    {p.name}
                                  </span>
                                  {isExpiring && (
                                    <span
                                      data-testid={`roster-expiring-badge-${p.id}`}
                                      title="Contract expiring — extend before end of Week 8 or player enters Free Agency"
                                      className="shrink-0 bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase tracking-wider leading-none">
                                      EXPIRING
                                    </span>
                                  )}
                                  {p.draftInfo && (
                                    <span
                                      className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-bold border leading-none"
                                      style={{
                                        backgroundColor: THEME.goldSoft,
                                        borderColor: THEME.goldBorder,
                                        color: THEME.gold,
                                      }}>
                                      R{p.draftInfo.round}
                                    </span>
                                  )}
                                  {injured && p.injury && (
                                    <span
                                      title={`${p.injury.type} (${p.injury.daysRemaining}d remaining)`}
                                      className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-extrabold border leading-none"
                                      style={{
                                        backgroundColor: THEME.crimsonSoft,
                                        borderColor: THEME.crimsonBorder,
                                        color: THEME.crimson,
                                      }}>
                                      IL ({p.injury.daysRemaining}d)
                                    </span>
                                  )}
                                </div>
                                <span
                                  data-testid={`roster-minor-pitcher-meta-${p.id}`}
                                  className="text-[10px] text-[#8BA0B5] leading-tight font-mono font-medium tabular-nums truncate mt-[1px] flex items-center gap-1">
                                  <span>
                                    {getRosterPrimaryPosition(p)} · {p.throws} ·{' '}
                                    {p.age}
                                  </span>
                                  {!injured && (() => {
                                    const pStam = getPitcherStamina(p);
                                    const fresh = getRelieverFreshnessStatus(pStam);
                                    return (
                                      <span
                                        data-testid={`roster-minor-pitcher-freshness-${p.id}`}
                                        title={`${pStam}% Stamina (${fresh.label})`}
                                        className="inline-flex items-center gap-0.5 px-1 py-[0.5px] rounded border text-[9px] font-extrabold leading-none shrink-0"
                                        style={{
                                          backgroundColor: fresh.bg,
                                          borderColor: fresh.border,
                                          color: fresh.color,
                                        }}>
                                        <span>
                                          {pStam}% {fresh.label}
                                        </span>
                                      </span>
                                    );
                                  })()}
                                </span>
                              </div>
                            </button>
                          </td>
                          {displayedMinorsPitcherCols.map((col) =>
                            col.id === 'actions' ? (
                              <td
                                key={col.id}
                                className="py-1.5 px-2.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  {isExpiring && (
                                    <button
                                      type="button"
                                      data-testid={`roster-minor-extend-${p.id}`}
                                      onClick={() =>
                                        onOpenNegotiation(p.id, false)
                                      }
                                      className="px-2 py-1 rounded-lg border text-[10px] font-bold bg-amber-500/20 text-amber-300 border-amber-400/50 hover:bg-amber-500/30 transition-colors">
                                      Extend
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    data-testid={`roster-minor-callup-${p.id}`}
                                    title={`Promote ${p.name} directly to Pro Roster (${rosterLegality.total} → ${rosterLegality.total + 1} PRO)`}
                                    onClick={() => onRequestCallUp(p)}
                                    className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 hover:opacity-90 active:scale-95 transition-all"
                                    style={{
                                      backgroundColor: THEME.emerald,
                                      color: '#0A1118',
                                    }}>
                                    ↑ Call Up
                                  </button>
                                </div>
                              </td>
                            ) : (
                              renderPitcherStatCell(col.id, {
                                player: p,
                                ps: mPs,
                                scouted: sc,
                                isMinors: true,
                              })
                            ),
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeColumnsModal && (
        <RosterColumnsModal
          tableKey={activeColumnsModal}
          prefs={rosterColsConfig[activeColumnsModal]}
          onMoveColumn={(colId, direction) =>
            updateTablePrefs(activeColumnsModal, (prev) =>
              moveColumnInPrefs(prev, colId, direction),
            )
          }
          onSwapColumns={(colAId, colBId) =>
            updateTablePrefs(activeColumnsModal, (prev) =>
              swapColumnsInPrefs(prev, colAId, colBId),
            )
          }
          onToggleVisibility={(colId) =>
            updateTablePrefs(activeColumnsModal, (prev) =>
              toggleColumnVisibilityInPrefs(prev, colId),
            )
          }
          onResetDefault={() =>
            updateTablePrefs(activeColumnsModal, () =>
              getDefaultTablePrefs(activeColumnsModal),
            )
          }
          onClose={() => setActiveColumnsModal(null)}
        />
      )}
    </div>
  );
}

function getHitterSortValue(
  colId: string,
  player: Player,
  hs: ComputedHitterStats,
  scouted: ScoutedPlayerView,
): number | null {
  switch (colId) {
    case 'ovr':
      return scouted.overall.displayed;
    case 'pot':
      return scouted.potential.displayed;
    case 'con':
      return scouted.contact.displayed;
    case 'pwr':
      return scouted.power.displayed;
    case 'spd':
      return scouted.speed.displayed;
    case 'def':
      return scouted.defense.displayed;
    case 'fan':
      return typeof player.fanSentiment === 'number' &&
        Number.isFinite(player.fanSentiment)
        ? player.fanSentiment
        : 50;
    case 'g':
      return hs.g;
    case 'ab':
      return hs.ab;
    case 'h':
      return hs.h;
    case 'avg':
      return hs.ab > 0 ? hs.avg : null;
    case 'r':
      return hs.r;
    case 'rbi':
      return hs.rbi;
    case 'hr':
      return hs.hr;
    case 'bb':
      return hs.bb;
    case 'k':
      return hs.so;
    case 'woba':
      return hs.pa > 0 ? hs.woba : null;
    case 'obp':
      return hs.pa > 0 ? hs.obp : null;
    case 'slg':
      return hs.ab > 0 ? hs.slg : null;
    case 'ops':
      return hs.pa > 0 ? hs.ops : null;
    case 'rc':
      return hs.rc;
    case 'war':
      return hs.war;
    case '1b':
      return hs.singles;
    case '2b':
      return hs.doubles;
    case '3b':
      return hs.triples;
    case 'sf':
      return hs.sf;
    case 'sb':
      return hs.sb;
    case 'sba':
      return hs.sba;
    case 'sbPct':
      return hs.sbPct;
    case 'tb':
      return hs.tb;
    case 'pa':
      return hs.pa;
    case 'e':
      return hs.errors;
    case 'hrPct':
      return hs.hrPct;
    case 'kPct':
      return hs.kPct;
    case 'bbPct':
      return hs.bbPct;
    case 'contract':
      return player.contract?.salary ?? 0;
    default:
      return null;
  }
}

function renderHitterStatCell(
  colId: string,
  ctx: {
    player: Player;
    hs: ComputedHitterStats;
    scouted: ScoutedPlayerView;
    isMinors: boolean;
  },
): React.ReactNode {
  const {player, hs, scouted, isMinors} = ctx;
  switch (colId) {
    case 'con':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-center tabular-nums">
          <span
            className="inline-block min-w-[28px] px-1 py-0.5 rounded border font-bold text-[11px]"
            style={ratingPillStyle(scouted.contact.displayed)}>
            {scouted.contact.displayed}
          </span>
        </td>
      );
    case 'pwr':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-center tabular-nums">
          <span
            className="inline-block min-w-[28px] px-1 py-0.5 rounded border font-bold text-[11px]"
            style={ratingPillStyle(scouted.power.displayed)}>
            {scouted.power.displayed}
          </span>
        </td>
      );
    case 'spd':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-center tabular-nums">
          <span
            className="inline-block min-w-[28px] px-1 py-0.5 rounded border font-bold text-[11px]"
            style={ratingPillStyle(scouted.speed.displayed)}>
            {scouted.speed.displayed}
          </span>
        </td>
      );
    case 'def':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-center tabular-nums">
          <span
            className="inline-block min-w-[28px] px-1 py-0.5 rounded border font-bold text-[11px]"
            style={ratingPillStyle(scouted.defense.displayed)}>
            {scouted.defense.displayed}
          </span>
        </td>
      );
    case 'ovr':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-center font-bold whitespace-nowrap tabular-nums">
          {scouted.overall.displayed}
          {scouted.spread > 0 && (
            <span
              className="text-[9px] font-normal ml-0.5"
              style={{color: THEME.inkMuted}}>
              ±{scouted.spread}
            </span>
          )}
        </td>
      );
    case 'pot':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-center font-bold whitespace-nowrap tabular-nums"
          style={{
            color:
              scouted.potential.displayed >= 84
                ? THEME.emerald
                : THEME.inkPrimary,
          }}>
          {scouted.potential.displayed}
          {scouted.spread > 0 && (
            <span
              className="text-[9px] font-normal ml-0.5"
              style={{color: THEME.inkMuted}}>
              ±{scouted.spread}
            </span>
          )}
        </td>
      );
    case 'fan':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-hitter-fan-${player.id}`
              : `roster-batter-fan-${player.id}`
          }
          className="py-1.5 px-1.5 sm:px-2 text-center">
          <span className="inline-flex items-center justify-center">
            <FanSentimentIconBadge player={player} size="xs" />
          </span>
        </td>
      );
    case 'g':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums"
          style={{color: THEME.inkSecondary}}>
          {hs.g}
        </td>
      );
    case 'ab':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums"
          style={{color: THEME.inkSecondary}}>
          {hs.ab}
        </td>
      );
    case 'avg':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right font-semibold tabular-nums">
          {formatRate(hs.avg)}
        </td>
      );
    case 'obp':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {formatRate(hs.obp)}
        </td>
      );
    case 'slg':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {formatRate(hs.slg)}
        </td>
      );
    case 'ops':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right font-semibold tabular-nums">
          {formatRate(hs.ops)}
        </td>
      );
    case 'woba':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {formatRate(hs.woba)}
        </td>
      );
    case 'h':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {hs.h}
        </td>
      );
    case '1b':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {hs.singles}
        </td>
      );
    case '2b':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {hs.doubles}
        </td>
      );
    case '3b':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {hs.triples}
        </td>
      );
    case 'hr':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right font-semibold tabular-nums">
          {hs.hr}
        </td>
      );
    case 'r':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {hs.r}
        </td>
      );
    case 'rbi':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {hs.rbi}
        </td>
      );
    case 'bb':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {hs.bb}
        </td>
      );
    case 'k':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-hitter-k-${player.id}`
              : `roster-batter-k-${player.id}`
          }
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {hs.so}
        </td>
      );
    case 'sf':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {hs.sf}
        </td>
      );
    case 'sb':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {hs.sb}
        </td>
      );
    case 'sba':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {hs.sba}
        </td>
      );
    case 'sbPct':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {formatSbPct(hs.sbPct)}
        </td>
      );
    case 'tb':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-hitter-tb-${player.id}`
              : `roster-batter-tb-${player.id}`
          }
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {hs.tb}
        </td>
      );
    case 'pa':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-hitter-pa-${player.id}`
              : `roster-batter-pa-${player.id}`
          }
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums"
          style={{color: THEME.inkSecondary}}>
          {hs.pa}
        </td>
      );
    case 'e':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-hitter-e-${player.id}`
              : `roster-batter-e-${player.id}`
          }
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums"
          style={{
            color: hs.errors > 0 ? THEME.crimson : THEME.inkSecondary,
          }}>
          {hs.errors}
        </td>
      );
    case 'hrPct':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-hitter-hrPct-${player.id}`
              : `roster-batter-hrPct-${player.id}`
          }
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {formatRatePct(hs.hrPct)}
        </td>
      );
    case 'kPct':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-hitter-kPct-${player.id}`
              : `roster-batter-kPct-${player.id}`
          }
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {formatRatePct(hs.kPct)}
        </td>
      );
    case 'bbPct':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-hitter-bbPct-${player.id}`
              : `roster-batter-bbPct-${player.id}`
          }
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {formatRatePct(hs.bbPct)}
        </td>
      );
    case 'rc':
      return (
        <td
          key={colId}
          className="py-1.5 px-1.5 sm:px-2 text-right tabular-nums">
          {formatRC(hs.rc)}
        </td>
      );
    case 'war': {
      const eliteThreshold = isMinors ? 2.0 : 3.0;
      return (
        <td
          key={colId}
          className="py-1.5 px-2 text-right font-semibold tabular-nums"
          style={{
            color:
              hs.war >= eliteThreshold
                ? THEME.emerald
                : hs.war < 0
                  ? THEME.crimson
                  : undefined,
          }}>
          {formatWAR(hs.war)}
        </td>
      );
    }
    case 'contract': {
      const yrsLeft = player.contract?.yearsRemaining ?? 1;
      const isExp = yrsLeft <= 0;
      return (
        <td
          key={colId}
          className="py-2 px-2 text-right whitespace-nowrap tabular-nums">
          <span
            className={`font-semibold ${isExp ? 'text-amber-200' : ''}`}>
            {formatSalaryM(player.contract?.salary ?? 1)}
          </span>
          {isExp ? (
            <span
              data-testid={`roster-contract-expiring-${player.id}`}
              className="ml-1 text-[10px] font-bold text-amber-300">
              · 0 yr · EXPIRING
            </span>
          ) : (
            <span
              className="ml-1 text-[10px]"
              style={{
                color: yrsLeft <= 1 ? THEME.crimson : THEME.inkMuted,
              }}>
              · {yrsLeft}y
            </span>
          )}
        </td>
      );
    }
    default:
      return null;
  }
}

function getPitcherSortValue(
  colId: string,
  player: Player,
  ps: ComputedPitcherStats,
  scouted: ScoutedPlayerView,
): number | null {
  switch (colId) {
    case 'ovr':
      return scouted.overall.displayed;
    case 'pot':
      return scouted.potential.displayed;
    case 'g':
      return ps.g;
    case 'gs':
      return ps.gs;
    case 'cg':
      return ps.cg;
    case 'sho':
      return ps.sho;
    case 'r':
      return ps.r;
    case 'er':
      return ps.er;
    case 'e':
      return ps.errors;
    case 'w':
      return ps.w;
    case 'l':
      return ps.l;
    case 'ip':
      return ps.outs;
    case 'era':
      return ps.outs > 0 ? ps.era : null;
    case 'h':
      return ps.h;
    case 'so':
      return ps.so;
    case 'bb':
      return ps.bb;
    case 'whip':
      return ps.outs > 0 ? ps.whip : null;
    case 'baa':
      return ps.abAllowed > 0 ? ps.baa : null;
    case 'k9':
      return ps.outs > 0 ? ps.k9 : null;
    case 'bb9':
      return ps.outs > 0 ? ps.bb9 : null;
    case 'sv':
      return ps.sv;
    case 'bs':
      return ps.bs;
    case 'qs':
      return ps.qs;
    case 'war':
      return ps.war;
    case 'fip':
      return ps.fip;
    case 'fan':
      return typeof player.fanSentiment === 'number' &&
        Number.isFinite(player.fanSentiment)
        ? player.fanSentiment
        : 50;
    case 'velo':
      return scouted.velocity.displayed;
    case 'ctrl':
      return scouted.control.displayed;
    case 'mov':
      return scouted.movement.displayed;
    case 'mph':
      return Number.parseFloat(velocityToMph(scouted.velocity.displayed));
    case 'stam':
      return getPitcherStamina(player);
    case 'def':
      return scouted.defense.displayed;
    case 'contract':
      return player.contract?.salary ?? 0;
    default:
      return null;
  }
}

function renderPitcherStatCell(
  colId: string,
  ctx: {
    player: Player;
    ps: ComputedPitcherStats;
    scouted: ScoutedPlayerView;
    isMinors: boolean;
  },
): React.ReactNode {
  const {player, ps, scouted, isMinors} = ctx;
  const pad = isMinors ? 'py-1.5 px-1.5 sm:px-2' : 'py-2 px-1.5';

  switch (colId) {
    case 'velo':
      return (
        <td key={colId} className={`${pad} text-center tabular-nums`}>
          <span
            className="inline-block min-w-[28px] px-1 py-0.5 rounded border font-bold text-[11px]"
            style={ratingPillStyle(scouted.velocity.displayed)}>
            {scouted.velocity.displayed}
          </span>
        </td>
      );
    case 'ctrl':
      return (
        <td key={colId} className={`${pad} text-center tabular-nums`}>
          <span
            className="inline-block min-w-[28px] px-1 py-0.5 rounded border font-bold text-[11px]"
            style={ratingPillStyle(scouted.control.displayed)}>
            {scouted.control.displayed}
          </span>
        </td>
      );
    case 'mov':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-pitcher-mov-${player.id}`
              : `roster-pitcher-mov-${player.id}`
          }
          className={`${pad} text-center tabular-nums`}>
          <span
            className="inline-block min-w-[28px] px-1 py-0.5 rounded border font-bold text-[11px]"
            style={ratingPillStyle(scouted.movement.displayed)}>
            {scouted.movement.displayed}
          </span>
        </td>
      );
    case 'mph':
      return (
        <td key={colId} className={`${pad} text-center font-semibold tabular-nums`}>
          {velocityToMph(scouted.velocity.displayed)}
        </td>
      );
    case 'stam': {
      const pStam = getPitcherStamina(player);
      const fresh = getRelieverFreshnessStatus(pStam);
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-pitcher-stamina-${player.id}`
              : `roster-pitcher-stamina-${player.id}`
          }
          className={`${pad} text-center tabular-nums font-bold`}
          style={{color: fresh.color}}>
          {pStam}%
        </td>
      );
    }
    case 'def':
      return (
        <td key={colId} className={`${pad} text-center tabular-nums`}>
          <span
            className="inline-block min-w-[26px] px-1 py-0.5 rounded border font-bold text-[11px]"
            style={ratingPillStyle(scouted.defense.displayed)}>
            {scouted.defense.displayed}
          </span>
        </td>
      );
    case 'ovr':
      return (
        <td
          key={colId}
          className={`${pad} text-center font-bold whitespace-nowrap tabular-nums`}>
          {scouted.overall.displayed}
          {scouted.spread > 0 && (
            <span
              className="text-[9px] font-normal ml-0.5"
              style={{color: THEME.inkMuted}}>
              ±{scouted.spread}
            </span>
          )}
        </td>
      );
    case 'pot':
      return (
        <td
          key={colId}
          data-testid={
            isMinors ? `roster-minor-pitcher-pot-${player.id}` : undefined
          }
          className="py-1.5 px-1.5 sm:px-2 text-center font-bold whitespace-nowrap tabular-nums"
          style={{
            color:
              scouted.potential.displayed >= 84
                ? THEME.emerald
                : THEME.inkPrimary,
          }}>
          {scouted.potential.displayed}
          {scouted.spread > 0 && (
            <span
              className="text-[9px] font-normal ml-0.5"
              style={{color: THEME.inkMuted}}>
              ±{scouted.spread}
            </span>
          )}
        </td>
      );
    case 'fan':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-pitcher-fan-${player.id}`
              : `roster-pitcher-fan-${player.id}`
          }
          className="py-1.5 px-1.5 sm:px-2 text-center tabular-nums">
          <span className="inline-flex items-center justify-center">
            <FanSentimentIconBadge player={player} size="xs" />
          </span>
        </td>
      );
    case 'g':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-pitcher-g-${player.id}`
              : `roster-pitcher-g-${player.id}`
          }
          className={`${pad} text-right tabular-nums`}
          style={{color: THEME.inkSecondary}}>
          {ps.g}
        </td>
      );
    case 'gs':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-pitcher-gs-${player.id}`
              : `roster-pitcher-gs-${player.id}`
          }
          className={`${pad} text-right tabular-nums`}
          style={{color: THEME.inkSecondary}}>
          {ps.gs}
        </td>
      );
    case 'cg':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-pitcher-cg-${player.id}`
              : `roster-pitcher-cg-${player.id}`
          }
          className={`${pad} text-right tabular-nums`}
          style={{color: ps.cg > 0 ? THEME.emerald : undefined}}>
          {ps.cg}
        </td>
      );
    case 'sho':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-pitcher-sho-${player.id}`
              : `roster-pitcher-sho-${player.id}`
          }
          className={`${pad} text-right font-semibold tabular-nums`}
          style={{color: ps.sho > 0 ? THEME.gold : undefined}}>
          {ps.sho}
        </td>
      );
    case 'r':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-pitcher-r-${player.id}`
              : `roster-pitcher-r-${player.id}`
          }
          className={`${pad} text-right tabular-nums`}>
          {ps.r}
        </td>
      );
    case 'er':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-pitcher-er-${player.id}`
              : `roster-pitcher-er-${player.id}`
          }
          className={`${pad} text-right tabular-nums`}>
          {ps.er}
        </td>
      );
    case 'e':
      return (
        <td
          key={colId}
          data-testid={
            isMinors
              ? `roster-minor-pitcher-e-${player.id}`
              : `roster-pitcher-e-${player.id}`
          }
          className={`${pad} text-right tabular-nums`}
          style={{color: ps.errors > 0 ? THEME.crimson : THEME.inkSecondary}}>
          {ps.errors}
        </td>
      );
    case 'w':
      return (
        <td key={colId} className={`${pad} text-right font-semibold tabular-nums`}>
          {ps.w}
        </td>
      );
    case 'l':
      return (
        <td key={colId} className={`${pad} text-right tabular-nums`}>
          {ps.l}
        </td>
      );
    case 'era':
      return (
        <td key={colId} className={`${pad} text-right font-semibold tabular-nums`}>
          {formatERA(ps.era, ps.outs)}
        </td>
      );
    case 'fip':
      return (
        <td key={colId} className={`${pad} text-right tabular-nums`}>
          {formatFIP(ps.fip)}
        </td>
      );
    case 'whip':
      return (
        <td key={colId} className={`${pad} text-right tabular-nums`}>
          {formatRate2(ps.whip)}
        </td>
      );
    case 'baa':
      return (
        <td key={colId} className={`${pad} text-right tabular-nums`}>
          {formatBAA(ps.baa)}
        </td>
      );
    case 'ip':
      return (
        <td key={colId} className={`${pad} text-right tabular-nums`}>
          {formatIP(ps.outs)}
        </td>
      );
    case 'h':
      return (
        <td key={colId} className={`${pad} text-right tabular-nums`}>
          {ps.h}
        </td>
      );
    case 'bb':
      return (
        <td key={colId} className={`${pad} text-right tabular-nums`}>
          {ps.bb}
        </td>
      );
    case 'so':
      return (
        <td key={colId} className={`${pad} text-right font-semibold tabular-nums`}>
          {ps.so}
        </td>
      );
    case 'k9':
      return (
        <td key={colId} className={`${pad} text-right tabular-nums`}>
          {formatRate2(ps.k9)}
        </td>
      );
    case 'bb9':
      return (
        <td key={colId} className={`${pad} text-right tabular-nums`}>
          {formatRate2(ps.bb9)}
        </td>
      );
    case 'sv':
      return (
        <td key={colId} className={`${pad} text-right tabular-nums`}>
          {ps.sv}
        </td>
      );
    case 'bs':
      return (
        <td
          key={colId}
          className={`${pad} text-right tabular-nums`}
          style={{color: ps.bs > 0 ? THEME.crimson : undefined}}>
          {ps.bs}
        </td>
      );
    case 'qs':
      return (
        <td key={colId} className={`${pad} text-right tabular-nums`}>
          {ps.qs}
        </td>
      );
    case 'war': {
      const eliteThreshold = isMinors ? 2.0 : 3.0;
      return (
        <td
          key={colId}
          className={`${isMinors ? 'py-1.5' : 'py-2'} px-2 text-right font-semibold tabular-nums`}
          style={{
            color:
              ps.war >= eliteThreshold
                ? THEME.emerald
                : ps.war < 0
                  ? THEME.crimson
                  : undefined,
          }}>
          {formatPitcherWAR(ps.war)}
        </td>
      );
    }
    case 'contract': {
      const yrsLeft = player.contract?.yearsRemaining ?? 1;
      const isExp = yrsLeft <= 0;
      return (
        <td
          key={colId}
          data-testid={
            isMinors ? `roster-minor-pitcher-contract-${player.id}` : undefined
          }
          className={`${isMinors ? 'py-1.5' : 'py-2'} px-2 text-right whitespace-nowrap tabular-nums`}>
          <span
            className={`font-semibold ${isExp ? 'text-amber-200' : ''}`}>
            {formatSalaryM(player.contract?.salary ?? (isMinors ? 0.8 : 1))}
          </span>
          {isExp ? (
            <span
              data-testid={`roster-contract-expiring-${player.id}`}
              className="ml-1 text-[10px] font-bold text-amber-300">
              · 0 yr · EXPIRING
            </span>
          ) : (
            <span
              className="ml-1 text-[10px]"
              style={{
                color: yrsLeft <= 1 ? THEME.crimson : THEME.inkMuted,
              }}>
              · {yrsLeft}y
            </span>
          )}
        </td>
      );
    }
    default:
      return null;
  }
}

/**
 * Returns the player's primary position label for Roster tables.
 * Pitchers always display 'SP' or 'RP' (never bullpen role slots like 'CL'),
 * and position players always display their natural primary position.
 */
function getRosterPrimaryPosition(player: Player): string {
  if (player.position === 'CL') return 'RP';
  return player.position;
}

function HitterRow({
  player,
  columns,
  lgWoba,
  parkRunFactor,
  scouted,
  teamPrimary,
  teamSecondary,
  teamAccent,
  teamMonogram,
  teamBadgeBg,
  teamHeroTo,
  slotLabel,
  slotNumber,
  isStarter,
  isUserTeam,
  currentDayIndex,
  isSwapSelected,
  hasActiveSwapSelection,
  selectedSwapIsStarter,
  onTapSwap,
  onNegotiate,
  onSendDown,
  onInspect,
}: {
  player: Player;
  columns: RosterColumnMeta[];
  lgWoba: number;
  parkRunFactor?: number;
  scouted: ScoutedPlayerView;
  teamPrimary: string;
  teamSecondary: string;
  teamAccent: string;
  teamMonogram?: string;
  teamBadgeBg: string;
  teamHeroTo: string;
  slotLabel: string;
  slotNumber?: number;
  isStarter: boolean;
  isUserTeam: boolean;
  currentDayIndex: number;
  isSwapSelected?: boolean;
  hasActiveSwapSelection?: boolean;
  selectedSwapIsStarter?: boolean;
  onTapSwap?: () => void;
  onNegotiate?: () => void;
  onSendDown?: () => void;
  onInspect?: () => void;
}) {
  const displayPos = getRosterPrimaryPosition(player);
  const hs = computeHitterStats(player.batting, {
    defenseRating: player.defense,
    position: player.position,
    lgWoba,
    parkRunFactor,
  });
  const cooldownDays =
    (player.contract?.negotiationCooldownUntilDay ?? -1) - currentDayIndex;
  const onCooldown = cooldownDays > 0;
  const injured = isPlayerInjured(player);
  const isExpiring = (player.contract?.yearsRemaining ?? 1) <= 0;
  const rowBg = isSwapSelected
    ? teamHeroTo
    : injured
      ? 'rgba(248, 113, 113, 0.11)'
      : isExpiring
        ? 'rgba(245, 158, 11, 0.11)'
        : isStarter
          ? THEME.cardBg
          : '#0F1822';
  const stickyBg = isSwapSelected
    ? teamHeroTo
    : injured
      ? '#261419'
      : isExpiring
        ? '#221A10'
        : isStarter
          ? THEME.cardBg
          : '#0F1822';

  return (
    <tr
      data-testid={
        isStarter && slotNumber
          ? `roster-lineup-row-${slotNumber}`
          : `roster-bench-row-${player.id}`
      }
      data-expiring={isExpiring ? 'true' : undefined}
      className={`border-b last:border-b-0 transition-colors ${
        isExpiring ? 'hover:bg-amber-500/[0.17]' : 'hover:bg-[#182636]'
      }`}
      style={{
        borderColor: THEME.borderHairline,
        backgroundColor: rowBg,
        boxShadow: isSwapSelected
          ? `inset 0 0 0 2px ${teamAccent}`
          : injured && isStarter
            ? `inset 0 0 0 1.5px ${THEME.crimson}`
            : isExpiring
              ? 'inset 3px 0 0 #F59E0B'
              : undefined,
      }}>
      <td className="py-1.5 px-1.5 sm:px-2 text-center font-bold whitespace-nowrap">
        {isUserTeam && isStarter ? (
          <div className="inline-flex items-center gap-1">
            <span
              className="min-w-[24px] px-1 py-0.5 rounded text-[10px] font-extrabold text-center"
              style={{
                backgroundColor: injured
                  ? THEME.crimsonSoft
                  : isSwapSelected
                    ? teamBadgeBg
                    : THEME.emeraldSoft,
                color: injured
                  ? THEME.crimson
                  : isSwapSelected
                    ? getContrastText(teamBadgeBg)
                    : THEME.emerald,
              }}>
              {slotLabel}
            </span>
            {onTapSwap && (
              <button
                type="button"
                data-testid={
                  slotNumber ? `roster-swap-slot-${slotNumber}` : undefined
                }
                aria-pressed={Boolean(isSwapSelected)}
                title={
                  isSwapSelected
                    ? 'Cancel swap selection'
                    : injured
                      ? `Replace injured ${player.name} (${slotLabel}) with a healthy bench batter`
                      : hasActiveSwapSelection
                        ? `Swap into ${slotLabel}`
                        : `Select ${player.name} (${slotLabel}) to swap`
                }
                onClick={onTapSwap}
                className="px-1.5 min-w-[28px] h-7 sm:h-8 rounded-md border text-[10px] font-bold flex items-center justify-center transition-colors"
                style={{
                  backgroundColor: isSwapSelected
                    ? teamBadgeBg
                    : injured && !hasActiveSwapSelection
                      ? THEME.crimson
                      : hasActiveSwapSelection
                        ? THEME.emeraldSoft
                        : THEME.surfaceRecessed,
                  borderColor: isSwapSelected
                    ? teamAccent
                    : injured && !hasActiveSwapSelection
                      ? THEME.crimson
                      : hasActiveSwapSelection
                        ? THEME.emeraldBorder
                        : THEME.borderHairline,
                  color: isSwapSelected
                    ? getContrastText(teamBadgeBg)
                    : injured && !hasActiveSwapSelection
                      ? '#0A1118'
                      : hasActiveSwapSelection
                        ? THEME.emerald
                        : THEME.inkPrimary,
                }}>
                ⇄
              </button>
            )}
          </div>
        ) : isUserTeam && !isStarter ? (
          <div className="inline-flex items-center gap-1">
            <span
              className="px-1.5 py-0.5 rounded text-[10px]"
              style={{
                backgroundColor: injured
                  ? THEME.crimsonSoft
                  : isSwapSelected
                    ? teamBadgeBg
                    : THEME.surfaceRecessed,
                color: injured
                  ? THEME.crimson
                  : isSwapSelected
                    ? getContrastText(teamBadgeBg)
                    : THEME.inkMuted,
              }}>
              {injured ? 'IL' : slotLabel}
            </span>
            {onTapSwap && !injured && (
              <button
                type="button"
                data-testid={`roster-bench-swap-${player.id}`}
                aria-pressed={Boolean(isSwapSelected)}
                title={
                  selectedSwapIsStarter
                    ? `Swap ${player.name} into selected starting lineup slot`
                    : `Select ${player.name} to swap into starting lineup`
                }
                onClick={onTapSwap}
                className="px-1.5 h-7 sm:h-8 rounded-md border text-[10px] font-bold flex items-center justify-center transition-colors"
                style={{
                  backgroundColor: isSwapSelected
                    ? teamBadgeBg
                    : selectedSwapIsStarter
                      ? THEME.emerald
                      : THEME.surfaceRecessed,
                  borderColor: isSwapSelected
                    ? teamAccent
                    : selectedSwapIsStarter
                      ? THEME.emerald
                      : THEME.borderStrong,
                  color: isSwapSelected
                    ? getContrastText(teamBadgeBg)
                    : selectedSwapIsStarter
                      ? '#0A1118'
                      : THEME.inkPrimary,
                }}>
                {selectedSwapIsStarter ? 'Sub In' : '⇄'}
              </button>
            )}
          </div>
        ) : (
          <span
            className="px-1.5 py-0.5 rounded text-[10px]"
            style={{
              backgroundColor: injured
                ? THEME.crimsonSoft
                : isStarter
                  ? THEME.emeraldSoft
                  : THEME.surfaceRecessed,
              color: injured
                ? THEME.crimson
                : isStarter
                  ? THEME.emerald
                  : THEME.inkMuted,
            }}>
            {injured ? 'IL' : slotLabel}
          </span>
        )}
      </td>
      <td
        className={`sticky left-0 z-10 py-1 px-2 font-semibold whitespace-nowrap border-r min-w-[144px] max-w-[176px] sm:min-w-[168px] sm:max-w-[216px] ${
          isExpiring ? 'border-l-2 border-l-amber-400' : ''
        }`}
        style={{
          fontFamily: THEME.fontSans,
          backgroundColor: stickyBg,
          borderRightColor: THEME.borderHairline,
        }}>
        <button
          type="button"
          onClick={onInspect}
          className="w-full max-w-full flex items-center gap-1.5 text-left hover:underline min-w-0">
          <span className="shrink-0">
            <PlayerPortrait
              id={player.id}
              name={player.name}
              ethnicity={player.ethnicity}
              age={player.age}
              position={player.position}
              jerseyNumber={player.jerseyNumber}
              portraitSeed={player.portraitSeed}
              primaryColor={teamPrimary}
              secondaryColor={teamSecondary}
              accentColor={teamAccent}
              teamMonogram={teamMonogram}
              size="xs"
            />
          </span>
          <div className="min-w-0 flex-1 flex flex-col">
            <div className="flex items-center gap-1 min-w-0">
              <span className="truncate leading-tight">{player.name}</span>
              {isExpiring && (
                <span
                  data-testid={`roster-expiring-badge-${player.id}`}
                  title="Contract expiring — extend before end of Week 8 or player enters Free Agency"
                  className="shrink-0 bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase tracking-wider leading-none">
                  EXPIRING
                </span>
              )}
              {player.isAllStar && (
                <span
                  className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-bold border leading-none"
                  style={{
                    backgroundColor: THEME.goldSoft,
                    borderColor: THEME.goldBorder,
                    color: THEME.gold,
                  }}>
                  AS
                </span>
              )}
              {injured && player.injury && (
                <span
                  title={`${player.injury.type} (${player.injury.daysRemaining}d remaining)`}
                  className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-extrabold border leading-none"
                  style={{
                    backgroundColor: THEME.crimsonSoft,
                    borderColor: THEME.crimson,
                    color: THEME.crimson,
                  }}>
                  IL ({player.injury.daysRemaining}d)
                </span>
              )}
            </div>
            <span
              data-testid={`roster-batter-meta-${player.id}`}
              className="text-[10px] text-[#8BA0B5] leading-tight font-mono font-medium tabular-nums truncate mt-[1px]">
              {displayPos} · {player.bats} · {player.age}
            </span>
          </div>
        </button>
      </td>
      {columns.map((col) =>
        renderHitterStatCell(col.id, {
          player,
          hs,
          scouted,
          isMinors: false,
        }),
      )}
      {isUserTeam && (
        <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1">
            {onSendDown && (
              <button
                type="button"
                onClick={onSendDown}
                title="Send Down to Minor League"
                className="px-1.5 py-1 rounded border text-[10px] font-bold hover:bg-[#1C2C3D] inline-flex items-center gap-0.5"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkSecondary,
                }}>
                <span>↓ Option</span>
              </button>
            )}
            {onNegotiate && (
              <button
                type="button"
                disabled={onCooldown}
                onClick={onNegotiate}
                className="px-2 py-1 rounded border text-[10px] font-bold transition-colors disabled:opacity-40"
                style={{
                  borderColor: onCooldown
                    ? THEME.borderHairline
                    : isExpiring
                      ? THEME.goldBorder
                      : THEME.emeraldBorder,
                  backgroundColor: onCooldown
                    ? THEME.surfaceRecessed
                    : isExpiring
                      ? THEME.goldSoft
                      : THEME.emeraldSoft,
                  color: onCooldown
                    ? THEME.inkMuted
                    : isExpiring
                      ? THEME.gold
                      : THEME.emerald,
                }}>
                {onCooldown
                  ? `${cooldownDays}d`
                  : isExpiring
                    ? 'Extend'
                    : 'Negotiate'}
              </button>
            )}
          </div>
        </td>
      )}
    </tr>
  );
}

function PitcherRow({
  player,
  columns,
  lgEra,
  parkRunFactor,
  scouted,
  teamPrimary,
  teamSecondary,
  teamAccent,
  teamMonogram,
  teamBadgeBg,
  teamHeroTo,
  roleLabel,
  isNextStarter,
  isUserTeam,
  currentDayIndex,
  isSwapSelected,
  hasActiveSwapSelection,
  onTapSwap,
  onNegotiate,
  onSendDown,
  onInspect,
}: {
  player: Player;
  columns: RosterColumnMeta[];
  lgEra: number;
  parkRunFactor?: number;
  scouted: ScoutedPlayerView;
  teamPrimary: string;
  teamSecondary: string;
  teamAccent: string;
  teamMonogram?: string;
  teamBadgeBg: string;
  teamHeroTo: string;
  roleLabel: string;
  isNextStarter: boolean;
  isUserTeam: boolean;
  currentDayIndex: number;
  isSwapSelected?: boolean;
  hasActiveSwapSelection?: boolean;
  onTapSwap?: () => void;
  onNegotiate?: () => void;
  onSendDown?: () => void;
  onInspect?: () => void;
}) {
  const ps = computePitcherStats(player.pitching, {
    role: player.role,
    lgEra,
    parkRunFactor,
  });
  const cooldownDays =
    (player.contract?.negotiationCooldownUntilDay ?? -1) - currentDayIndex;
  const onCooldown = cooldownDays > 0;
  const injured = isPlayerInjured(player);
  const isExpiring = (player.contract?.yearsRemaining ?? 1) <= 0;
  const isExtraSp = roleLabel === 'SP·LR';
  const isStarter = roleLabel.startsWith('SP') && !isExtraSp;
  const rowBg = isSwapSelected
    ? teamHeroTo
    : injured
      ? 'rgba(248, 113, 113, 0.08)'
      : isExpiring
        ? 'rgba(245, 158, 11, 0.11)'
        : isNextStarter
          ? 'rgba(16, 185, 129, 0.08)'
          : isStarter
            ? THEME.cardBg
            : '#0F1822';
  const stickyBg = isSwapSelected
    ? teamHeroTo
    : injured
      ? '#22151A'
      : isExpiring
        ? '#221A10'
        : isNextStarter
          ? '#112422'
          : isStarter
            ? THEME.cardBg
            : '#0F1822';

  return (
    <tr
      data-testid={`roster-pitcher-row-${player.id}`}
      data-expiring={isExpiring ? 'true' : undefined}
      className={`border-b last:border-b-0 transition-colors ${
        isExpiring ? 'hover:bg-amber-500/[0.17]' : 'hover:bg-[#182636]'
      }`}
      style={{
        borderColor: THEME.borderHairline,
        backgroundColor: rowBg,
        boxShadow: isSwapSelected
          ? `inset 0 0 0 2px ${teamAccent}`
          : injured && isStarter
            ? `inset 0 0 0 1.5px ${THEME.crimson}`
            : isExpiring
              ? 'inset 3px 0 0 #F59E0B'
              : undefined,
      }}>
      <td className="py-1.5 px-1.5 sm:px-2 text-center font-bold whitespace-nowrap">
        {isUserTeam && onTapSwap ? (
          <div className="inline-flex items-center gap-1">
            <span
              className="min-w-[26px] px-1.5 py-0.5 rounded text-[10px] font-extrabold text-center"
              style={{
                backgroundColor: injured
                  ? THEME.crimsonSoft
                  : isSwapSelected
                    ? teamBadgeBg
                    : roleLabel === 'CL'
                      ? THEME.crimsonSoft
                      : isExtraSp
                        ? THEME.infoBg
                        : isStarter
                          ? THEME.emeraldSoft
                          : THEME.surfaceRecessed,
                color: injured
                  ? THEME.crimson
                  : isSwapSelected
                    ? getContrastText(teamBadgeBg)
                    : roleLabel === 'CL'
                      ? THEME.crimson
                      : isExtraSp
                        ? THEME.infoText
                        : isStarter
                          ? THEME.emerald
                          : THEME.inkSecondary,
              }}>
              {injured ? 'IL' : roleLabel}
            </span>
            <button
              type="button"
              data-testid={`roster-pitcher-swap-${player.id}`}
              aria-pressed={Boolean(isSwapSelected)}
              title={
                isSwapSelected
                  ? 'Cancel pitcher swap selection'
                  : hasActiveSwapSelection
                    ? `Swap with ${player.name} (${roleLabel})`
                    : `Select ${player.name} (${roleLabel}) to swap`
              }
              onClick={onTapSwap}
              className="px-1.5 min-w-[28px] h-7 sm:h-8 rounded-md border text-[10px] font-bold flex items-center justify-center transition-colors"
              style={{
                backgroundColor: isSwapSelected
                  ? teamBadgeBg
                  : injured && isStarter && !hasActiveSwapSelection
                    ? THEME.crimson
                    : hasActiveSwapSelection
                      ? THEME.emeraldSoft
                      : THEME.surfaceRecessed,
                borderColor: isSwapSelected
                  ? teamAccent
                  : injured && isStarter && !hasActiveSwapSelection
                    ? THEME.crimson
                    : hasActiveSwapSelection
                      ? THEME.emeraldBorder
                      : THEME.borderHairline,
                color: isSwapSelected
                  ? getContrastText(teamBadgeBg)
                  : injured && isStarter && !hasActiveSwapSelection
                    ? '#0A1118'
                    : hasActiveSwapSelection
                      ? THEME.emerald
                      : THEME.inkPrimary,
              }}>
              ⇄
            </button>
          </div>
        ) : (
          <span
            className="px-1.5 py-0.5 rounded text-[10px]"
            style={{
              backgroundColor: injured
                ? THEME.crimsonSoft
                : roleLabel === 'CL'
                  ? THEME.crimsonSoft
                  : isExtraSp
                    ? THEME.infoBg
                    : isStarter
                      ? THEME.emeraldSoft
                      : THEME.surfaceRecessed,
              color: injured
                ? THEME.crimson
                : roleLabel === 'CL'
                  ? THEME.crimson
                  : isExtraSp
                    ? THEME.infoText
                    : isStarter
                      ? THEME.emerald
                      : THEME.inkSecondary,
            }}>
            {injured ? 'IL' : roleLabel}
          </span>
        )}
      </td>
      <td
        className={`sticky left-0 z-10 py-1 px-2 font-semibold whitespace-nowrap border-r min-w-[144px] max-w-[176px] sm:min-w-[168px] sm:max-w-[216px] ${
          isExpiring ? 'border-l-2 border-l-amber-400' : ''
        }`}
        style={{
          fontFamily: THEME.fontSans,
          backgroundColor: stickyBg,
          borderRightColor: THEME.borderHairline,
        }}>
        <button
          type="button"
          onClick={onInspect}
          className="w-full max-w-full flex items-center gap-1.5 text-left hover:underline min-w-0">
          <span className="shrink-0">
            <PlayerPortrait
              id={player.id}
              name={player.name}
              ethnicity={player.ethnicity}
              age={player.age}
              position={player.position}
              jerseyNumber={player.jerseyNumber}
              portraitSeed={player.portraitSeed}
              primaryColor={teamPrimary}
              secondaryColor={teamSecondary}
              accentColor={teamAccent}
              teamMonogram={teamMonogram}
              size="xs"
            />
          </span>
          <div className="min-w-0 flex-1 flex flex-col">
            <div className="flex items-center gap-1 min-w-0">
              <span className="truncate leading-tight">{player.name}</span>
              {isExpiring && (
                <span
                  data-testid={`roster-expiring-badge-${player.id}`}
                  title="Contract expiring — extend before end of Week 8 or player enters Free Agency"
                  className="shrink-0 bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase tracking-wider leading-none">
                  EXPIRING
                </span>
              )}
              {player.isAllStar && (
                <span
                  className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-bold border leading-none"
                  style={{
                    backgroundColor: THEME.goldSoft,
                    borderColor: THEME.goldBorder,
                    color: THEME.gold,
                  }}>
                  AS
                </span>
              )}
              {injured && player.injury && (
                <span
                  title={`${player.injury.type} (${player.injury.daysRemaining}d remaining)`}
                  className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-extrabold border leading-none"
                  style={{
                    backgroundColor: THEME.crimsonSoft,
                    borderColor: THEME.crimsonBorder,
                    color: THEME.crimson,
                  }}>
                  IL ({player.injury.daysRemaining}d)
                </span>
              )}
              {isNextStarter && !injured && (
                <span
                  data-testid={`roster-pitcher-next-badge-${player.id}`}
                  className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-bold leading-none"
                  style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                  NEXT
                </span>
              )}
            </div>
            <span
              data-testid={`roster-pitcher-meta-${player.id}`}
              className="text-[10px] text-[#8BA0B5] leading-tight font-mono font-medium tabular-nums truncate mt-[1px] flex items-center gap-1">
              <span>
                {getRosterPrimaryPosition(player)} · {player.throws} · {player.age}
              </span>
              {!injured && (() => {
                const pStam = getPitcherStamina(player);
                const fresh = getRelieverFreshnessStatus(pStam);
                const consec = player.consecutiveDaysPitched ?? 0;
                return (
                  <span
                    data-testid={`roster-pitcher-inline-freshness-${player.id}`}
                    className="inline-flex items-center gap-0.5 px-1 py-[0.5px] rounded border text-[9px] font-extrabold leading-none shrink-0"
                    style={{
                      backgroundColor: fresh.bg,
                      borderColor: fresh.border,
                      color: fresh.color,
                    }}>
                    <span>
                      {pStam}% {fresh.label}
                    </span>
                    {consec >= 2 && <span>· {consec}d</span>}
                  </span>
                );
              })()}
            </span>
          </div>
        </button>
      </td>
      {columns.map((col) =>
        renderPitcherStatCell(col.id, {
          player,
          ps,
          scouted,
          isMinors: false,
        }),
      )}
      {isUserTeam && (
        <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1">
            {onSendDown && (
              <button
                type="button"
                onClick={onSendDown}
                title="Send Down to Minor League"
                className="px-1.5 py-1 rounded border text-[10px] font-bold hover:bg-[#1C2C3D] inline-flex items-center gap-0.5"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkSecondary,
                }}>
                <span>↓ Option</span>
              </button>
            )}
            {onNegotiate && (
              <button
                type="button"
                disabled={onCooldown}
                onClick={onNegotiate}
                className="px-2 py-1 rounded border text-[10px] font-bold transition-colors disabled:opacity-40"
                style={{
                  borderColor: onCooldown
                    ? THEME.borderHairline
                    : isExpiring
                      ? THEME.goldBorder
                      : THEME.emeraldBorder,
                  backgroundColor: onCooldown
                    ? THEME.surfaceRecessed
                    : isExpiring
                      ? THEME.goldSoft
                      : THEME.emeraldSoft,
                  color: onCooldown
                    ? THEME.inkMuted
                    : isExpiring
                      ? THEME.gold
                      : THEME.emerald,
                }}>
                {onCooldown
                  ? `${cooldownDays}d`
                  : isExpiring
                    ? 'Extend'
                    : 'Negotiate'}
              </button>
            )}
          </div>
        </td>
      )}
    </tr>
  );
}

// ============================================================================
// 4. LEAGUE LEADERS VIEW (PREVIEW RANKING CARDS + FULL LEADERBOARD SUB-VIEW)
// ============================================================================

interface BatterStatCategorySpec {
  key: BattingLeaderKey;
  previewLabel: string;
  title: string;
  short: string;
  isRateQualified?: boolean;
}

interface PitcherStatCategorySpec {
  key: PitchingLeaderKey;
  previewLabel: string;
  title: string;
  short: string;
  isIpQualified?: boolean;
  ascending?: boolean;
}

const BATTER_STAT_CATEGORIES: readonly BatterStatCategorySpec[] = [
  {
    key: 'AVG',
    previewLabel: 'BATTING AVERAGE',
    title: 'Batting Average',
    short: 'AVG',
    isRateQualified: true,
  },
  {key: 'R', previewLabel: 'RUNS', title: 'Runs Scored', short: 'R'},
  {key: 'RBI', previewLabel: 'RBI', title: 'Runs Batted In', short: 'RBI'},
  {key: 'HR', previewLabel: 'HOME RUNS', title: 'Home Runs', short: 'HR'},
  {key: 'SB', previewLabel: 'STEALS', title: 'Stolen Bases', short: 'SB'},
  {
    key: 'OPS',
    previewLabel: 'OPS',
    title: 'On-Base + Slugging',
    short: 'OPS',
    isRateQualified: true,
  },
  {key: 'H', previewLabel: 'HITS', title: 'Hits', short: 'H'},
  {
    key: 'OBP',
    previewLabel: 'ON-BASE PCT',
    title: 'On-Base Percentage',
    short: 'OBP',
    isRateQualified: true,
  },
  {
    key: 'SLG',
    previewLabel: 'SLUGGING PCT',
    title: 'Slugging Percentage',
    short: 'SLG',
    isRateQualified: true,
  },
  {key: '2B', previewLabel: 'DOUBLES', title: 'Doubles', short: '2B'},
  {key: '3B', previewLabel: 'TRIPLES', title: 'Triples', short: '3B'},
  {key: 'TB', previewLabel: 'TOTAL BASES', title: 'Total Bases', short: 'TB'},
  {key: 'BB', previewLabel: 'WALKS', title: 'Walks', short: 'BB'},
  {key: 'K', previewLabel: 'STRIKEOUTS', title: 'Strikeouts', short: 'K'},
  {
    key: 'wOBA',
    previewLabel: 'wOBA',
    title: 'Weighted On-Base Avg',
    short: 'wOBA',
    isRateQualified: true,
  },
  {
    key: 'WAR',
    previewLabel: 'WAR',
    title: 'Wins Above Replacement',
    short: 'WAR',
  },
  {key: 'RC', previewLabel: 'RUNS CREATED', title: 'Runs Created', short: 'RC'},
  {key: '1B', previewLabel: 'SINGLES', title: 'Singles', short: '1B'},
  {
    key: 'SBA',
    previewLabel: 'STEAL ATTEMPTS',
    title: 'Stolen Base Attempts',
    short: 'SBA',
  },
  {
    key: 'PA',
    previewLabel: 'PLATE APP.',
    title: 'Plate Appearances',
    short: 'PA',
  },
  {key: 'AB', previewLabel: 'AT-BATS', title: 'At-Bats', short: 'AB'},
  {key: 'E', previewLabel: 'ERRORS', title: 'Fielding Errors', short: 'E'},
];

const PITCHER_STAT_CATEGORIES: readonly PitcherStatCategorySpec[] = [
  {key: 'SO', previewLabel: 'STRIKEOUTS', title: 'Strikeouts', short: 'SO'},
  {
    key: 'ERA',
    previewLabel: 'ERA',
    title: 'Earned Run Average',
    short: 'ERA',
    isIpQualified: true,
    ascending: true,
  },
  {
    key: 'WHIP',
    previewLabel: 'WHIP',
    title: 'Walks & Hits per IP',
    short: 'WHIP',
    isIpQualified: true,
    ascending: true,
  },
  {key: 'W', previewLabel: 'WINS', title: 'Wins', short: 'W'},
  {key: 'L', previewLabel: 'LOSSES', title: 'Losses', short: 'L'},
  {key: 'SV', previewLabel: 'SAVES', title: 'Saves', short: 'SV'},
  {key: 'G', previewLabel: 'GAMES', title: 'Games Pitched', short: 'G'},
  {
    key: 'GS',
    previewLabel: 'GAMES STARTED',
    title: 'Games Started',
    short: 'GS',
  },
  {
    key: 'CG',
    previewLabel: 'COMPLETE GAMES',
    title: 'Complete Games',
    short: 'CG',
  },
  {key: 'SHO', previewLabel: 'SHUTOUTS', title: 'Shutouts', short: 'SHO'},
  {key: 'IP', previewLabel: 'INNINGS', title: 'Innings Pitched', short: 'IP'},
  {key: 'ER', previewLabel: 'EARNED RUNS', title: 'Earned Runs', short: 'ER'},
  {
    key: 'K/9',
    previewLabel: 'K/9',
    title: 'Strikeouts per 9 IP',
    short: 'K/9',
    isIpQualified: true,
  },
  {
    key: 'WAR',
    previewLabel: 'WAR',
    title: 'Wins Above Replacement',
    short: 'WAR',
  },
  {
    key: 'FIP',
    previewLabel: 'FIP',
    title: 'Fielding Independent Pitching',
    short: 'FIP',
    isIpQualified: true,
    ascending: true,
  },
  {key: 'QS', previewLabel: 'QUALITY STARTS', title: 'Quality Starts', short: 'QS'},
  {
    key: 'BAA',
    previewLabel: 'OPP AVG',
    title: 'Batting Average Against',
    short: 'BAA',
    isIpQualified: true,
    ascending: true,
  },
  {
    key: 'BB/9',
    previewLabel: 'BB/9',
    title: 'Walks per 9 IP',
    short: 'BB/9',
    isIpQualified: true,
    ascending: true,
  },
  {key: 'BS', previewLabel: 'BLOWN SAVES', title: 'Blown Saves', short: 'BS'},
  {key: 'H', previewLabel: 'HITS ALLOWED', title: 'Hits Allowed', short: 'H'},
  {key: 'BB', previewLabel: 'WALKS ALLOWED', title: 'Walks Allowed', short: 'BB'},
];

function getDefaultPitcherSortDir(key: PitchingLeaderKey): 'desc' | 'asc' {
  const spec = PITCHER_STAT_CATEGORIES.find((c) => c.key === key);
  return spec?.ascending ? 'asc' : 'desc';
}

function formatPitcherLeaderCellValue(
  key: PitchingLeaderKey,
  ps: ComputedPitcherStats,
): string {
  switch (key) {
    case 'ERA':
      return formatERA(ps.era, ps.outs);
    case 'FIP':
      return formatFIP(ps.fip);
    case 'WHIP':
      return formatRate2(ps.whip);
    case 'BAA':
      return formatBAA(ps.baa);
    case 'WAR':
      return formatPitcherWAR(ps.war);
    case 'W':
      return String(ps.w);
    case 'L':
      return String(ps.l);
    case 'G':
      return String(ps.g);
    case 'GS':
      return String(ps.gs);
    case 'CG':
      return String(ps.cg);
    case 'SHO':
      return String(ps.sho);
    case 'ER':
      return String(ps.er);
    case 'SO':
      return String(ps.so);
    case 'K/9':
      return formatRate2(ps.k9);
    case 'BB/9':
      return formatRate2(ps.bb9);
    case 'IP':
      return formatIP(ps.outs);
    case 'QS':
      return String(ps.qs);
    case 'SV':
      return String(ps.sv);
    case 'BS':
      return String(ps.bs);
    case 'H':
      return String(ps.h);
    case 'BB':
      return String(ps.bb);
  }
}

const BATTER_PREVIEW_KEYS: readonly BattingLeaderKey[] = [
  'AVG',
  'R',
  'RBI',
  'HR',
  'SB',
];

const PITCHER_PREVIEW_KEYS: readonly PitchingLeaderKey[] = [
  'SO',
  'ERA',
  'WHIP',
  'W',
  'SV',
];

type TeamRankingStatKey =
  | 'AVG'
  | 'R'
  | 'RBI'
  | 'HR'
  | 'SB'
  | 'OPS'
  | 'H'
  | 'ERA'
  | 'WHIP'
  | 'SO'
  | 'DEF';

interface TeamRankingCategorySpec {
  key: TeamRankingStatKey;
  group: 'BATTING' | 'PITCHING_DEFENSE';
  previewLabel: string;
  title: string;
  short: string;
  ascending?: boolean;
  isRateBatting?: boolean;
  isRatePitching?: boolean;
  getValue: (row: TeamStatsRow) => number;
  formatValue: (row: TeamStatsRow) => string;
  formatPreviewValue: (row: TeamStatsRow) => string;
}

const TEAM_RANKING_CATEGORIES: readonly TeamRankingCategorySpec[] = [
  {
    key: 'AVG',
    group: 'BATTING',
    previewLabel: 'BATTING AVERAGE',
    title: 'Team Batting Average',
    short: 'AVG',
    isRateBatting: true,
    getValue: (r) => r.avg,
    formatValue: (r) => formatRate(r.avg),
    formatPreviewValue: (r) => formatRate(r.avg),
  },
  {
    key: 'R',
    group: 'BATTING',
    previewLabel: 'RUNS',
    title: 'Team Runs Scored',
    short: 'R',
    getValue: (r) => r.runsScored,
    formatValue: (r) => String(r.runsScored),
    formatPreviewValue: (r) => `${r.runsScored} R`,
  },
  {
    key: 'RBI',
    group: 'BATTING',
    previewLabel: 'RBI',
    title: 'Team Runs Batted In',
    short: 'RBI',
    getValue: (r) => r.batting.rbi,
    formatValue: (r) => String(r.batting.rbi),
    formatPreviewValue: (r) => `${r.batting.rbi} RBI`,
  },
  {
    key: 'HR',
    group: 'BATTING',
    previewLabel: 'HOME RUNS',
    title: 'Team Home Runs',
    short: 'HR',
    getValue: (r) => r.batting.hr,
    formatValue: (r) => String(r.batting.hr),
    formatPreviewValue: (r) => `${r.batting.hr} HR`,
  },
  {
    key: 'SB',
    group: 'BATTING',
    previewLabel: 'STEALS',
    title: 'Team Stolen Bases',
    short: 'SB',
    getValue: (r) => r.batting.sb,
    formatValue: (r) => String(r.batting.sb),
    formatPreviewValue: (r) => `${r.batting.sb} SB`,
  },
  {
    key: 'OPS',
    group: 'BATTING',
    previewLabel: 'OPS',
    title: 'Team On-Base + Slugging',
    short: 'OPS',
    isRateBatting: true,
    getValue: (r) => r.ops,
    formatValue: (r) => formatRate(r.ops),
    formatPreviewValue: (r) => `${formatRate(r.ops)} OPS`,
  },
  {
    key: 'H',
    group: 'BATTING',
    previewLabel: 'HITS',
    title: 'Team Hits',
    short: 'H',
    getValue: (r) => r.batting.h,
    formatValue: (r) => String(r.batting.h),
    formatPreviewValue: (r) => `${r.batting.h} H`,
  },
  {
    key: 'ERA',
    group: 'PITCHING_DEFENSE',
    previewLabel: 'ERA',
    title: 'Team Earned Run Average',
    short: 'ERA',
    ascending: true,
    isRatePitching: true,
    getValue: (r) => r.era,
    formatValue: (r) => formatEra(r.pitching),
    formatPreviewValue: (r) => `${formatEra(r.pitching)} ERA`,
  },
  {
    key: 'WHIP',
    group: 'PITCHING_DEFENSE',
    previewLabel: 'WHIP',
    title: 'Team Walks & Hits per IP',
    short: 'WHIP',
    ascending: true,
    isRatePitching: true,
    getValue: (r) => r.whip,
    formatValue: (r) => formatWhip(r.pitching),
    formatPreviewValue: (r) => `${formatWhip(r.pitching)} WHIP`,
  },
  {
    key: 'SO',
    group: 'PITCHING_DEFENSE',
    previewLabel: 'STRIKEOUTS',
    title: 'Team Pitching Strikeouts',
    short: 'SO',
    getValue: (r) => r.pitching.so,
    formatValue: (r) => String(r.pitching.so),
    formatPreviewValue: (r) => `${r.pitching.so} SO`,
  },
  {
    key: 'DEF',
    group: 'PITCHING_DEFENSE',
    previewLabel: 'DEFENSE',
    title: 'Team Defensive Efficiency',
    short: 'DEF',
    getValue: (r) => r.defense,
    formatValue: (r) => String(r.defense),
    formatPreviewValue: (r) => `${r.defense} DEF`,
  },
];

const TEAM_PREVIEW_BATTING_KEYS: readonly TeamRankingStatKey[] = [
  'AVG',
  'R',
  'RBI',
  'HR',
  'SB',
  'OPS',
];

const TEAM_PREVIEW_PITCHING_DEF_KEYS: readonly TeamRankingStatKey[] = [
  'ERA',
  'WHIP',
  'SO',
  'DEF',
];

function rankTeamsByStat(
  rows: TeamStatsRow[],
  category: TeamRankingCategorySpec,
  hasGamesPlayed: boolean,
): TeamStatsRow[] {
  const anyAb = rows.some((r) => r.batting.ab > 0);
  const anyOuts = rows.some((r) => r.pitching.outs > 0);
  return [...rows].sort((a, b) => {
    if (category.isRateBatting && anyAb) {
      const aHas = a.batting.ab > 0;
      const bHas = b.batting.ab > 0;
      if (aHas !== bHas) return aHas ? -1 : 1;
    }
    if (category.isRatePitching && anyOuts) {
      const aHas = a.pitching.outs > 0;
      const bHas = b.pitching.outs > 0;
      if (aHas !== bHas) return aHas ? -1 : 1;
    }

    const va = category.getValue(a);
    const vb = category.getValue(b);
    if (Math.abs(va - vb) > 0.000001) {
      return category.ascending ? va - vb : vb - va;
    }

    if (!hasGamesPlayed) {
      return (
        b.team.teamOverall - a.team.teamOverall ||
        a.team.city.localeCompare(b.team.city)
      );
    }

    if (Math.abs(b.winPct - a.winPct) > 0.00001) return b.winPct - a.winPct;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.runDiff !== a.runDiff) return b.runDiff - a.runDiff;
    return a.team.city.localeCompare(b.team.city);
  });
}

function getTeamRankColor(rank: number): string {
  if (rank <= 10) return THEME.emerald;
  if (rank <= 20) return THEME.gold;
  return THEME.crimson;
}

function TeamCodeBadge({
  team,
  compact = false,
}: {
  team?: SeasonState['teams'][string] | null;
  compact?: boolean;
}) {
  if (!team) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center rounded-lg border font-mono font-extrabold uppercase tracking-tight shrink-0 select-none ${
          compact ? 'w-10 h-8 text-[10px]' : 'w-11 h-9 text-[11px]'
        }`}
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: THEME.borderHairline,
          color: THEME.inkMuted,
        }}>
        —
      </span>
    );
  }
  const pal = resolveTeamPalette(team);
  const fg = pal.badgeText || getContrastText(pal.badgeBg);
  return (
    <span
      title={`${team.city} ${team.mascot}`}
      className={`inline-flex items-center justify-center rounded-lg font-mono font-extrabold uppercase tracking-tight shrink-0 select-none shadow-sm ${
        compact ? 'w-10 h-8 text-[10.5px]' : 'w-11 h-9 text-[11px]'
      }`}
      style={{
        backgroundColor: pal.badgeBg,
        color: fg,
        border: '1px solid rgba(255,255,255,0.2)',
        boxShadow:
          'inset 0 1px 0 rgba(255,255,255,0.22), 0 3px 10px rgba(0,0,0,0.25)',
      }}>
      {team.code}
    </span>
  );
}

export function LeadersView({
  season,
  mode,
  onInspectRoster,
  onOpenPlayerCard,
}: {
  season: SeasonState;
  mode?: 'PLAYERS' | 'TEAMS';
  onInspectRoster: (teamId: string) => void;
  onOpenPlayerCard: (player: Player, teamId?: string) => void;
}) {
  const [internalMode, setInternalMode] = useState<'PLAYERS' | 'TEAMS'>(
    mode ?? 'PLAYERS',
  );
  const leadersMode = mode ?? internalMode;
  const [leagueFilter, setLeagueFilter] = useState<'ALL' | LeagueId>('ALL');
  const [fullRankingsGroup, setFullRankingsGroup] = useState<
    'BATTING' | 'PITCHING' | null
  >(null);
  const [battingStat, setBattingStat] = useState<BattingLeaderKey>('AVG');
  const [batterSortDir, setBatterSortDir] = useState<'desc' | 'asc'>('desc');
  const [pitchingStat, setPitchingStat] = useState<PitchingLeaderKey>('SO');
  const [pitcherSortDir, setPitcherSortDir] = useState<'desc' | 'asc'>('desc');
  const [teamRankingsStat, setTeamRankingsStat] =
    useState<TeamRankingStatKey | null>(null);
  const statTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const teamStatTabRefs = useRef<
    Partial<Record<TeamRankingStatKey, HTMLButtonElement | null>>
  >({});
  const userTeam = season.teams[season.userTeamId];
  const userPal = resolveTeamPalette(userTeam);

  const effectiveBattingSortDir: 'desc' | 'asc' =
    fullRankingsGroup === 'BATTING' ? batterSortDir : 'desc';

  const effectivePitchingSortOverride = useMemo(
    () =>
      fullRankingsGroup === 'PITCHING'
        ? {key: pitchingStat, dir: pitcherSortDir}
        : undefined,
    [fullRankingsGroup, pitchingStat, pitcherSortDir],
  );

  const leaders = useMemo(
    () =>
      computeLeagueLeaders(
        season.teams,
        leagueFilter,
        50,
        effectiveBattingSortDir,
        effectivePitchingSortOverride,
      ),
    [
      season.teams,
      leagueFilter,
      effectiveBattingSortDir,
      effectivePitchingSortOverride,
    ],
  );

  const leaguePitcherEra = useMemo(
    () => computeLeaguePitcherEra(season.teams),
    [season.teams],
  );

  const allTeamStatsSummary = useMemo(
    () => computeTeamStats(season.teams, 'ALL'),
    [season.teams],
  );

  const teamRankingsByStat = useMemo(() => {
    const map = {} as Record<TeamRankingStatKey, TeamStatsRow[]>;
    for (const cat of TEAM_RANKING_CATEGORIES) {
      map[cat.key] = rankTeamsByStat(
        allTeamStatsSummary.rows,
        cat,
        allTeamStatsSummary.hasGamesPlayed,
      );
    }
    return map;
  }, [allTeamStatsSummary]);

  // Reset full-rankings sub-views whenever switching between PLAYERS and TEAMS modes
  useEffect(() => {
    setFullRankingsGroup(null);
    setTeamRankingsStat(null);
  }, [leadersMode]);

  // Smooth Escape key return from Full Rankings views back to Preview cards
  // (never intercepts Esc when a Player Profile Card or other top-layer modal is open)
  useEffect(() => {
    const isPlayerFullOpen =
      leadersMode === 'PLAYERS' && fullRankingsGroup !== null;
    const isTeamFullOpen =
      leadersMode === 'TEAMS' && teamRankingsStat !== null;
    if (!isPlayerFullOpen && !isTeamFullOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (
        target?.isContentEditable ||
        target?.closest('input, textarea, select')
      ) {
        return;
      }
      if (document.querySelector('[data-playground-modal="true"]')) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      gameAudio.playCrispClick();
      if (isTeamFullOpen) {
        setTeamRankingsStat(null);
      } else {
        setFullRankingsGroup(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [leadersMode, fullRankingsGroup, teamRankingsStat]);

  // Auto-scroll the active stat filter tab smoothly into view when opening or changing stats
  const activeStatKey =
    fullRankingsGroup === 'PITCHING' ? pitchingStat : battingStat;
  useEffect(() => {
    if (!fullRankingsGroup) return;
    const key = `${fullRankingsGroup}:${activeStatKey}`;
    const el = statTabRefs.current[key];
    if (el && typeof el.scrollIntoView === 'function') {
      const id = window.requestAnimationFrame(() => {
        el.scrollIntoView({
          behavior: 'smooth',
          inline: 'center',
          block: 'nearest',
        });
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [fullRankingsGroup, activeStatKey]);

  // Auto-scroll active team stat tab into view when opening or switching categories in full-screen Team Rankings
  useEffect(() => {
    if (leadersMode !== 'TEAMS' || !teamRankingsStat) return;
    const el = teamStatTabRefs.current[teamRankingsStat];
    if (el && typeof el.scrollIntoView === 'function') {
      const id = window.requestAnimationFrame(() => {
        el.scrollIntoView({
          behavior: 'smooth',
          inline: 'center',
          block: 'nearest',
        });
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [leadersMode, teamRankingsStat]);

  const openFullRankings = (
    group: 'BATTING' | 'PITCHING',
    statKey?: BattingLeaderKey | PitchingLeaderKey,
  ) => {
    gameAudio.playCrispClick();
    if (group === 'BATTING') {
      setBattingStat((statKey as BattingLeaderKey) ?? 'AVG');
      setBatterSortDir('desc');
    } else {
      const nextPitchKey = (statKey as PitchingLeaderKey) ?? 'SO';
      setPitchingStat(nextPitchKey);
      setPitcherSortDir(getDefaultPitcherSortDir(nextPitchKey));
    }
    setFullRankingsGroup(group);
  };

  const handleSelectPitcherStat = (nextKey: PitchingLeaderKey) => {
    gameAudio.playCrispClick();
    if (pitchingStat === nextKey) {
      setPitcherSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setPitchingStat(nextKey);
      setPitcherSortDir(getDefaultPitcherSortDir(nextKey));
    }
  };

  const activeCategoryMeta =
    fullRankingsGroup === 'PITCHING'
      ? PITCHER_STAT_CATEGORIES.find((c) => c.key === pitchingStat) ??
        PITCHER_STAT_CATEGORIES[0]
      : BATTER_STAT_CATEGORIES.find((c) => c.key === battingStat) ??
        BATTER_STAT_CATEGORIES[0];

  const activeEntries: LeaderEntry[] = useMemo(() => {
    if (fullRankingsGroup === 'BATTING') {
      return leaders.batting[battingStat] ?? [];
    }
    if (fullRankingsGroup === 'PITCHING') {
      return leaders.pitching[pitchingStat] ?? [];
    }
    return [];
  }, [fullRankingsGroup, battingStat, pitchingStat, leaders]);

  const activeQualifierCaption = useMemo(() => {
    if (!fullRankingsGroup) return '';
    if (fullRankingsGroup === 'BATTING') {
      const meta = activeCategoryMeta as BatterStatCategorySpec;
      if (meta.isRateQualified) {
        return `Qualified · min ${leaders.qualifiers.minPa} PA`;
      }
      return 'All PLB Batters';
    }
    const meta = activeCategoryMeta as PitcherStatCategorySpec;
    if (meta.isIpQualified) {
      return `Qualified · min ${formatIp(leaders.qualifiers.minOuts)} IP`;
    }
    return 'All PLB Pitchers';
  }, [fullRankingsGroup, activeCategoryMeta, leaders.qualifiers]);

  // --------------------------------------------------------------------------
  // TEAM STATS MODE: TEAM RANKINGS PREVIEW CARD + FULL-SCREEN RANKINGS VIEW
  // --------------------------------------------------------------------------
  if (leadersMode === 'TEAMS') {
    const userTeamRow = allTeamStatsSummary.rows.find(
      (r) => r.team.id === season.userTeamId,
    );
    const hasQualifiedTeamRankings =
      allTeamStatsSummary.hasGamesPlayed && (userTeamRow?.games ?? 0) > 0;

    const openTeamRankings = (statKey: TeamRankingStatKey = 'AVG') => {
      gameAudio.playCrispClick();
      setTeamRankingsStat(statKey);
    };

    const renderTeamPreviewRow = (statKey: TeamRankingStatKey) => {
      const cat =
        TEAM_RANKING_CATEGORIES.find((c) => c.key === statKey) ??
        TEAM_RANKING_CATEGORIES[0];
      const ranked = teamRankingsByStat[statKey] ?? [];
      const leaderRow = ranked[0];
      const userIdx = ranked.findIndex((r) => r.team.id === season.userTeamId);
      const userRank = userIdx >= 0 ? userIdx + 1 : null;
      const rankColor =
        hasQualifiedTeamRankings && userRank !== null
          ? getTeamRankColor(userRank)
          : THEME.inkMuted;

      return (
        <button
          key={statKey}
          type="button"
          data-testid={`team-rankings-preview-row-${statKey}`}
          onClick={() => openTeamRankings(statKey)}
          className="w-full text-left px-3.5 sm:px-4 py-2.5 min-h-[60px] flex items-center justify-between gap-3 hover:bg-[#182636] active:bg-[#1C2C3D] transition-colors cursor-pointer"
          style={{backgroundColor: THEME.cardBg}}>
          {/* Left: Compact User Franchise Club Emblem */}
          <HexClubCrest team={userTeam} size={36} />

          {/* Middle: Uppercase Stat Category + Live Stat Value (when games played) */}
          <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
            <div
              className={
                hasQualifiedTeamRankings && userTeamRow
                  ? 'text-[10px] font-mono font-bold uppercase tracking-widest leading-none truncate'
                  : 'text-[11px] font-mono font-bold uppercase tracking-widest leading-none truncate'
              }
              style={{
                color:
                  hasQualifiedTeamRankings && userTeamRow
                    ? THEME.inkSecondary
                    : THEME.inkPrimary,
              }}>
              {cat.previewLabel}
            </div>
            {hasQualifiedTeamRankings && userTeamRow && (
              <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 min-w-0 text-xs sm:text-[13px] font-mono tabular-nums leading-tight">
                <span
                  className="font-extrabold"
                  style={{color: THEME.inkPrimary}}>
                  {cat.formatPreviewValue(userTeamRow)}
                </span>
                {leaderRow && (
                  <span
                    className="text-[11px] truncate"
                    style={{
                      color:
                        leaderRow.team.id === season.userTeamId
                          ? THEME.emerald
                          : THEME.inkSecondary,
                    }}>
                    {leaderRow.team.id === season.userTeamId
                      ? '· #1 PLB Leader'
                      : `· #1 ${leaderRow.team.code} ${cat.formatValue(leaderRow)}`}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right: User Team League Ranking (#1..#30 or —) + Chevron */}
          <div className="shrink-0 flex items-center gap-1.5 pl-1">
            <span
              data-testid={`team-rankings-preview-rank-${statKey}`}
              className="text-base sm:text-lg font-mono font-extrabold tabular-nums leading-none"
              style={{color: rankColor}}>
              {hasQualifiedTeamRankings && userRank !== null
                ? `#${userRank}`
                : '—'}
            </span>
            <span
              aria-hidden="true"
              className="text-sm font-bold leading-none"
              style={{color: THEME.inkMuted}}>
              ›
            </span>
          </div>
        </button>
      );
    };

    const activeTeamCat = teamRankingsStat
      ? (TEAM_RANKING_CATEGORIES.find((c) => c.key === teamRankingsStat) ??
        TEAM_RANKING_CATEGORIES[0])
      : null;
    const activeTeamRankedList = activeTeamCat
      ? (teamRankingsByStat[activeTeamCat.key] ?? [])
      : [];
    const activeUserTeamRankIdx = activeTeamCat
      ? activeTeamRankedList.findIndex((r) => r.team.id === season.userTeamId)
      : -1;

    return (
      <div data-testid="team-stats-preview-view" className="space-y-3.5">
        {/* Top Scope Header */}
        <div className="flex items-center gap-2 flex-wrap">
          <h2
            className="text-2xl font-extrabold uppercase tracking-tight leading-none"
            style={{fontFamily: THEME.fontDisplay}}>
            Team Stats
          </h2>
          {!mode && (
            <div
              className="inline-flex items-center p-0.5 rounded-lg border shrink-0"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
              }}
              role="tablist"
              aria-label="Leaders View Mode">
              <button
                type="button"
                role="tab"
                aria-selected={false}
                data-testid="leaders-mode-players"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setInternalMode('PLAYERS');
                }}
                className="px-2.5 py-1 min-h-[32px] rounded-md text-xs font-bold transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: 'transparent',
                  color: THEME.inkSecondary,
                }}>
                Players
              </button>
              <button
                type="button"
                role="tab"
                aria-selected
                data-testid="leaders-mode-teams"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setInternalMode('TEAMS');
                }}
                className="px-2.5 py-1 min-h-[32px] rounded-md text-xs font-bold transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: userPal.badgeBg,
                  color: getContrastText(userPal.badgeBg),
                }}>
                Teams
              </button>
            </div>
          )}
        </div>

        {/* TEAM RANKINGS PREVIEW CARD */}
        <section
          data-testid="team-rankings-preview-card"
          className="rounded-2xl border overflow-hidden shadow-lg flex flex-col"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          {/* Card Header */}
          <div
            className="px-3.5 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <h3
              className="min-w-0 text-base sm:text-lg font-extrabold uppercase tracking-wider leading-none truncate"
              style={{
                fontFamily: THEME.fontDisplay,
                color: THEME.inkPrimary,
              }}>
              TEAM RANKINGS
            </h3>
            <button
              type="button"
              data-testid="team-rankings-open-all-btn"
              onClick={() => openTeamRankings('AVG')}
              className="px-2.5 py-1 min-h-[34px] rounded-lg border text-[11px] font-mono font-extrabold uppercase tracking-wider inline-flex items-center gap-1 hover:bg-[#1C2C3D] active:scale-[0.98] transition-all shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderStrong,
                color: userPal.accentColor,
              }}>
              <span>RANKINGS</span>
              <span aria-hidden="true" className="text-sm leading-none">
                ›
              </span>
            </button>
          </div>

          {/* Subtle Batting Sub-Divider */}
          <div
            className="px-3.5 sm:px-4 py-1.5 border-b flex items-center justify-between text-[10px] font-mono font-extrabold uppercase tracking-widest"
            style={{
              backgroundColor: '#0E1721',
              borderColor: THEME.borderHairline,
              color: THEME.inkMuted,
            }}>
            <span>BATTING</span>
            <span>{userTeam ? `${userTeam.code} RANK` : 'RANK'}</span>
          </div>

          <div className="divide-y divide-[#223142]">
            {TEAM_PREVIEW_BATTING_KEYS.map((k) => renderTeamPreviewRow(k))}
          </div>

          {/* Subtle Pitching & Defense Sub-Divider */}
          <div
            className="px-3.5 sm:px-4 py-1.5 border-y flex items-center justify-between text-[10px] font-mono font-extrabold uppercase tracking-widest"
            style={{
              backgroundColor: '#0E1721',
              borderColor: THEME.borderHairline,
              color: THEME.inkMuted,
            }}>
            <span>PITCHING &amp; DEFENSE</span>
            <span>{userTeam ? `${userTeam.code} RANK` : 'RANK'}</span>
          </div>

          <div className="divide-y divide-[#223142]">
            {TEAM_PREVIEW_PITCHING_DEF_KEYS.map((k) => renderTeamPreviewRow(k))}
          </div>
        </section>

        {/* FULL-SCREEN DEDICATED TEAM RANKINGS OVERLAY (portaled above bottom dock, fixed inset-0, 100vw x 100dvh) */}
        {activeTeamCat &&
          (() => {
            const fullscreenOverlay = (
              <div
                data-testid="team-rankings-fullscreen-view"
                role="region"
                aria-label="Full-Screen Team Rankings"
                className="fixed inset-0 z-[70] flex flex-col h-[100dvh] w-screen overflow-hidden bg-[#0A1118]"
                style={{
                  paddingTop: 'env(safe-area-inset-top, 0px)',
                  fontFamily: THEME.fontSans,
                  color: THEME.inkPrimary,
                }}>
                {/* Top Header: ← Back + TEAM RANKINGS + User Club Rank Pill */}
                <div
                  className="shrink-0 w-full max-w-full overflow-x-hidden px-3 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: THEME.headerBg,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      data-testid="team-rankings-back-btn"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setTeamRankingsStat(null);
                      }}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D] active:scale-[0.98] transition-all shrink-0"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      <ArrowLeft size={14} className="shrink-0" />
                      <span>Back</span>
                    </button>

                    <h2
                      data-testid="team-rankings-fullscreen-title"
                      className="min-w-0 text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-none truncate"
                      style={{
                        fontFamily: THEME.fontDisplay,
                        color: THEME.inkPrimary,
                      }}>
                      TEAM RANKINGS
                    </h2>
                  </div>

                  {userTeam && activeUserTeamRankIdx >= 0 && (
                    <div
                      data-testid="team-rankings-user-rank-pill"
                      className="px-2.5 py-1 rounded-lg border text-[11px] font-mono font-extrabold tabular-nums shrink-0 whitespace-nowrap"
                      style={{
                        backgroundColor: userPal.heroTo,
                        borderColor: userPal.accentColor,
                        color: hasQualifiedTeamRankings
                          ? getTeamRankColor(activeUserTeamRankIdx + 1)
                          : THEME.inkSecondary,
                      }}>
                      {userTeam.code}{' '}
                      {hasQualifiedTeamRankings
                        ? `#${activeUserTeamRankIdx + 1}`
                        : '—'}
                    </div>
                  )}
                </div>

                {/* Pinned Horizontally Scrollable Top Stat Filter Bar */}
                <div
                  data-testid="team-rankings-stat-filter-bar"
                  className="shrink-0 border-b border-[#223142] bg-[#0E1721]">
                  <div
                    role="tablist"
                    aria-label="Team Stat Categories"
                    className="flex items-center gap-1 overflow-x-auto flex-nowrap overscroll-x-contain touch-auto px-3">
                    {TEAM_RANKING_CATEGORIES.map((cat) => {
                      const isSelected = activeTeamCat.key === cat.key;
                      return (
                        <button
                          key={cat.key}
                          ref={(node) => {
                            teamStatTabRefs.current[cat.key] = node;
                          }}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          data-testid={`team-rankings-stat-tab-${cat.key}`}
                          onClick={() => {
                            gameAudio.playCrispClick();
                            setTeamRankingsStat(cat.key);
                          }}
                          className="relative shrink-0 px-3 py-2.5 min-h-[42px] text-xs font-mono font-extrabold uppercase tracking-wider whitespace-nowrap transition-colors"
                          style={{
                            color: isSelected
                              ? THEME.inkPrimary
                              : THEME.inkSecondary,
                          }}>
                          <span>{cat.short}</span>
                          {isSelected && (
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0 left-1.5 right-1.5 h-[2.5px] rounded-t-full"
                              style={{backgroundColor: userPal.accentColor}}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Scrollable 1-30 Ranked Team List (generous bottom clearance so #30 is never clipped) */}
                <div
                  data-testid="team-rankings-list"
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-auto pb-24"
                  style={{
                    paddingBottom:
                      'calc(6rem + env(safe-area-inset-bottom, 0px))',
                  }}>
                  <div className="max-w-3xl mx-auto divide-y divide-[#223142] border-x border-b border-[#223142]/60">
                    {activeTeamRankedList.map((row, idx) => {
                      const rank = idx + 1;
                      const isUser = row.team.id === season.userTeamId;
                      const rowBg = isUser
                        ? userPal.heroTo
                        : idx % 2 === 1
                          ? '#0F1822'
                          : THEME.cardBg;
                      const isTopHighlight =
                        idx === 0 &&
                        (allTeamStatsSummary.hasGamesPlayed ||
                          activeTeamCat.key === 'DEF');

                      return (
                        <button
                          key={row.team.id}
                          type="button"
                          data-testid={`team-rankings-row-${rank}`}
                          onClick={() => {
                            gameAudio.playCrispClick();
                            setTeamRankingsStat(null);
                            onInspectRoster(row.team.id);
                          }}
                          className="w-full text-left px-3.5 sm:px-4 py-2.5 min-h-[54px] flex items-center justify-between gap-2.5 hover:bg-[#182636] active:bg-[#1C2C3D] transition-colors cursor-pointer"
                          style={{
                            backgroundColor: rowBg,
                            boxShadow: isUser
                              ? `inset 3px 0 0 ${userPal.accentColor}`
                              : undefined,
                          }}>
                          {/* Left: Team Hexagonal Club Crest */}
                          <HexClubCrest team={row.team} size={34} />

                          {/* Middle: Rank Number + Full Team Name + W-L Micro-Sublabel */}
                          <div className="flex-1 min-w-0 flex items-center gap-2">
                            <span
                              className="w-7 text-right font-mono text-xs sm:text-[13px] font-extrabold tabular-nums shrink-0"
                              style={{
                                color: isTopHighlight
                                  ? THEME.emerald
                                  : isUser
                                    ? userPal.accentColor
                                    : THEME.inkMuted,
                              }}>
                              {rank}.
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className="text-sm font-bold truncate leading-tight"
                                  style={{color: THEME.inkPrimary}}>
                                  {row.team.city} {row.team.mascot}
                                </span>
                                {isUser && (
                                  <span
                                    className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-extrabold leading-none"
                                    style={{
                                      backgroundColor: THEME.emeraldSoft,
                                      color: THEME.emerald,
                                    }}>
                                    YOU
                                  </span>
                                )}
                              </div>
                              <div
                                className="text-[10.5px] font-mono tabular-nums truncate leading-tight mt-0.5"
                                style={{color: THEME.inkSecondary}}>
                                {row.wins}-{row.losses} · {row.team.league}{' '}
                                {row.team.division}
                              </div>
                            </div>
                          </div>

                          {/* Right: Selected Team Stat Value */}
                          <div className="shrink-0 pl-2 text-right">
                            <span
                              data-testid={`team-rankings-value-${rank}`}
                              className="text-base sm:text-lg font-mono font-extrabold tabular-nums"
                              style={{
                                color: isTopHighlight
                                  ? THEME.emerald
                                  : isUser
                                    ? userPal.accentColor
                                    : THEME.inkPrimary,
                              }}>
                              {activeTeamCat.formatValue(row)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );

            return typeof document !== 'undefined'
              ? createPortal(fullscreenOverlay, document.body)
              : fullscreenOverlay;
          })()}
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // PLAYER LEADERS: FULL RANKINGS SUB-VIEW (STICKY HORIZONTAL STAT FILTER BAR)
  // --------------------------------------------------------------------------
  if (fullRankingsGroup !== null) {
    const isBatting = fullRankingsGroup === 'BATTING';
    const categories = isBatting
      ? BATTER_STAT_CATEGORIES
      : PITCHER_STAT_CATEGORIES;

    return (
      <div
        data-testid="player-leaders-full-rankings-view"
        className="rounded-2xl border shadow-xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        {/* Top Header: Back Button + Section Title + Compact League Scope Pills */}
        <div
          className="px-3 sm:px-4 py-2.5 border-b rounded-t-2xl flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              data-testid="leaders-rankings-back-btn"
              onClick={() => {
                gameAudio.playCrispClick();
                setFullRankingsGroup(null);
              }}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D] active:scale-[0.98] transition-all shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              <ArrowLeft size={14} className="shrink-0" />
              <span>Back</span>
            </button>

            <h2
              data-testid="leaders-full-rankings-title"
              className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-none truncate"
              style={{
                fontFamily: THEME.fontDisplay,
                color: THEME.inkPrimary,
              }}>
              {isBatting ? 'BATTER RANKINGS' : 'PITCHER RANKINGS'}
            </h2>
          </div>

          <div
            role="group"
            aria-label="Rankings League Filter"
            className="flex items-center gap-1 shrink-0">
            {(['ALL', 'East', 'West'] as const).map((lg) => {
              const active = leagueFilter === lg;
              return (
                <button
                  key={lg}
                  type="button"
                  data-testid={`leaders-full-league-filter-${lg}`}
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setLeagueFilter(lg);
                  }}
                  className="px-2.5 py-1 min-h-[34px] rounded-lg border text-[11px] font-mono font-bold uppercase tracking-wide transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active
                      ? userPal.badgeBg
                      : THEME.surfaceRecessed,
                    color: active
                      ? getContrastText(userPal.badgeBg)
                      : THEME.inkSecondary,
                    borderColor: active
                      ? userPal.accentColor
                      : THEME.borderHairline,
                  }}>
                  {lg === 'ALL' ? 'ALL' : lg.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pinned Horizontally Scrollable Top Stat Filter Bar */}
        <div
          data-testid="leaders-stat-filter-bar"
          className="sticky top-0 z-10 bg-[#0A1118]/95 backdrop-blur-sm border-b border-[#223142]">
          <div
            role="tablist"
            aria-label={
              isBatting
                ? 'Batter Stat Categories'
                : 'Pitcher Stat Categories'
            }
            className="flex items-center gap-1 overflow-x-auto flex-nowrap overscroll-x-contain touch-auto px-2 sm:px-3">
            {categories.map((cat) => {
              const isSelected = isBatting
                ? battingStat === cat.key
                : pitchingStat === cat.key;
              const refKey = `${fullRankingsGroup}:${cat.key}`;
              return (
                <button
                  key={cat.key}
                  ref={(node) => {
                    statTabRefs.current[refKey] = node;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`leaders-stat-tab-${cat.key}`}
                  onClick={() => {
                    if (isBatting) {
                      gameAudio.playCrispClick();
                      const nextKey = cat.key as BattingLeaderKey;
                      if (battingStat === nextKey) {
                        setBatterSortDir((prev) =>
                          prev === 'desc' ? 'asc' : 'desc',
                        );
                      } else {
                        setBattingStat(nextKey);
                        setBatterSortDir('desc');
                      }
                    } else {
                      handleSelectPitcherStat(cat.key as PitchingLeaderKey);
                    }
                  }}
                  className="relative shrink-0 px-3 py-2.5 min-h-[42px] text-xs font-mono font-extrabold uppercase tracking-wider whitespace-nowrap transition-colors inline-flex items-center gap-1"
                  style={{
                    color: isSelected
                      ? THEME.inkPrimary
                      : THEME.inkSecondary,
                  }}>
                  <span>{cat.short}</span>
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="text-[9px] leading-none"
                      style={{color: userPal.accentColor}}>
                      {(isBatting ? batterSortDir : pitcherSortDir) === 'desc'
                        ? '▼'
                        : '▲'}
                    </span>
                  )}
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-1.5 right-1.5 h-[2.5px] rounded-t-full"
                      style={{backgroundColor: userPal.accentColor}}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Crisp Context Strip: Active Stat Title + Qualification Threshold */}
        <div
          className="px-3.5 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="font-bold uppercase tracking-wider truncate"
              style={{color: THEME.inkPrimary}}>
              {activeCategoryMeta.title} ({activeCategoryMeta.short})
            </span>
            <span style={{color: THEME.inkMuted}}>·</span>
            <span
              className="truncate"
              style={{color: THEME.inkSecondary}}>
              {activeQualifierCaption}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isBatting ? (
              <button
                type="button"
                data-testid="leaders-batter-sort-dir-toggle"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setBatterSortDir((prev) =>
                    prev === 'desc' ? 'asc' : 'desc',
                  );
                }}
                className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase tracking-wider hover:bg-[#1C2C3D] transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderStrong,
                  color: userPal.accentColor,
                }}>
                {batterSortDir === 'desc' ? 'High → Low ▼' : 'Low → High ▲'}
              </button>
            ) : (
              <button
                type="button"
                data-testid="leaders-pitcher-sort-dir-toggle"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setPitcherSortDir((prev) =>
                    prev === 'desc' ? 'asc' : 'desc',
                  );
                }}
                className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase tracking-wider hover:bg-[#1C2C3D] transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderStrong,
                  color: userPal.accentColor,
                }}>
                {pitcherSortDir === 'desc' ? 'High → Low ▼' : 'Low → High ▲'}
              </button>
            )}
            <span
              className="tabular-nums shrink-0"
              style={{color: THEME.inkMuted}}>
              {activeEntries.length > 0
                ? (() => {
                    if (isBatting) {
                      return `${batterSortDir === 'asc' ? 'Lowest' : 'Top'} ${activeEntries.length}`;
                    }
                    const defaultDir = getDefaultPitcherSortDir(pitchingStat);
                    const isDefaultLeaderOrder = pitcherSortDir === defaultDir;
                    return `${
                      isDefaultLeaderOrder
                        ? 'Top'
                        : pitcherSortDir === 'asc'
                          ? 'Lowest'
                          : 'Highest'
                    } ${activeEntries.length}`;
                  })()
                : '0 Ranked'}
            </span>
          </div>
        </div>

        {/* Full Ranked Leaderboard (Batters List / Pitchers Multi-Column Sortable Table) */}
        <div
          data-testid="player-leaders-ranked-list"
          className="rounded-b-2xl overflow-hidden">
          {activeEntries.length === 0 ? (
            <div
              className="py-10 px-4 text-center text-xs sm:text-sm"
              style={{color: THEME.inkSecondary}}>
              Simulate Opening Day to populate qualified PLB leaders.
            </div>
          ) : isBatting ? (
            <div className="divide-y divide-[#223142]">
              {activeEntries.map((entry, idx) => {
                const isUser = entry.team.id === season.userTeamId;
                const entryPal = resolveTeamPalette(entry.team);
                const rowBg = isUser
                  ? userPal.heroTo
                  : idx % 2 === 1
                    ? '#0F1822'
                    : THEME.cardBg;
                const displayPos =
                  entry.player.position === 'CL' ? 'RP' : entry.player.position;
                return (
                  <button
                    key={entry.player.id}
                    type="button"
                    data-testid={`leaders-ranked-row-${idx + 1}`}
                    onClick={() =>
                      onOpenPlayerCard(entry.player, entry.team.id)
                    }
                    className="w-full text-left px-3 sm:px-4 py-2.5 min-h-[54px] flex items-center justify-between gap-2.5 hover:bg-[#182636] active:bg-[#1C2C3D] transition-colors cursor-pointer"
                    style={{
                      backgroundColor: rowBg,
                      boxShadow: isUser
                        ? `inset 3px 0 0 ${userPal.accentColor}`
                        : undefined,
                    }}>
                    {/* Left: Team Code Badge */}
                    <TeamCodeBadge team={entry.team} compact />

                    {/* Middle: Rank + Portrait + Player Name & Position */}
                    <div className="flex-1 min-w-0 flex items-center gap-2 sm:gap-2.5">
                      <span
                        className="w-7 text-right font-mono text-xs sm:text-[13px] font-extrabold tabular-nums shrink-0"
                        style={{
                          color:
                            idx === 0
                              ? THEME.emerald
                              : isUser
                                ? userPal.accentColor
                                : THEME.inkMuted,
                        }}>
                        {idx + 1}.
                      </span>

                      <PlayerPortrait
                        id={entry.player.id}
                        name={entry.player.name}
                        ethnicity={entry.player.ethnicity}
                        age={entry.player.age}
                        position={entry.player.position}
                        jerseyNumber={entry.player.jerseyNumber}
                        portraitSeed={entry.player.portraitSeed}
                        primaryColor={entry.team.primaryColor}
                        secondaryColor={entry.team.secondaryColor}
                        accentColor={entryPal.accentColor}
                        teamMonogram={entryPal.monogram}
                        size="xs"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="text-sm font-bold truncate leading-tight"
                            style={{color: THEME.inkPrimary}}>
                            {entry.player.name}
                          </span>
                          {entry.player.isAllStar && (
                            <span
                              className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-bold border leading-none"
                              style={{
                                backgroundColor: THEME.goldSoft,
                                borderColor: THEME.goldBorder,
                                color: THEME.gold,
                              }}>
                              AS
                            </span>
                          )}
                          {isUser && (
                            <span
                              className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-extrabold leading-none"
                              style={{
                                backgroundColor: THEME.emeraldSoft,
                                color: THEME.emerald,
                              }}>
                              YOU
                            </span>
                          )}
                        </div>
                        <div
                          className="text-[10.5px] font-mono truncate leading-tight mt-0.5"
                          style={{color: THEME.inkSecondary}}>
                          {displayPos} · {entry.team.city} {entry.team.mascot}
                        </div>
                      </div>
                    </div>

                    {/* Right: Stat Value */}
                    <div className="shrink-0 pl-2 text-right">
                      <span
                        className="text-base sm:text-lg font-mono font-extrabold tabular-nums"
                        style={{
                          color:
                            idx === 0
                              ? THEME.emerald
                              : isUser
                                ? userPal.accentColor
                                : THEME.inkPrimary,
                        }}>
                        {entry.displayValue}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="w-full max-w-full overflow-x-auto overscroll-x-contain touch-auto">
              <table
                data-testid="pitchers-leaders-table"
                className="w-full text-xs tabular-nums whitespace-nowrap border-collapse">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkMuted,
                    }}>
                    <th
                      className="sticky left-0 z-10 py-2 px-2.5 text-left font-mono text-[10.5px] font-bold uppercase tracking-wider border-r min-w-[172px] max-w-[208px] sm:min-w-[216px] sm:max-w-[260px]"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderRightColor: THEME.borderHairline,
                      }}>
                      # · PITCHER
                    </th>
                    {PITCHER_STAT_CATEGORIES.map((cat) => {
                      const isActiveCol = pitchingStat === cat.key;
                      return (
                        <th
                          key={cat.key}
                          data-testid={`pitchers-leaders-th-${cat.key}`}
                          title={`${cat.title} — Tap to sort`}
                          aria-sort={
                            isActiveCol
                              ? pitcherSortDir === 'desc'
                                ? 'descending'
                                : 'ascending'
                              : 'none'
                          }
                          className="p-0 font-mono text-[10.5px] font-bold uppercase tracking-wider select-none">
                          <button
                            type="button"
                            onClick={() => handleSelectPitcherStat(cat.key)}
                            className="w-full min-h-[36px] py-2 px-2 sm:px-2.5 inline-flex items-center justify-end gap-0.5 font-mono font-bold transition-colors hover:text-[#F3F7FB] cursor-pointer focus-visible:outline-none focus-visible:underline"
                            style={{
                              color: isActiveCol
                                ? userPal.accentColor
                                : undefined,
                              backgroundColor: isActiveCol
                                ? 'rgba(255,255,255,0.04)'
                                : undefined,
                            }}>
                            <span>{cat.short}</span>
                            {isActiveCol && (
                              <span
                                aria-hidden="true"
                                className="text-[9px] leading-none">
                                {pitcherSortDir === 'desc' ? '▼' : '▲'}
                              </span>
                            )}
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody style={{fontFamily: THEME.fontMono}}>
                  {activeEntries.map((entry, idx) => {
                    const isUser = entry.team.id === season.userTeamId;
                    const entryPal = resolveTeamPalette(entry.team);
                    const rowBg = isUser
                      ? userPal.heroTo
                      : idx % 2 === 1
                        ? '#0F1822'
                        : THEME.cardBg;
                    const displayPos =
                      entry.player.position === 'CL'
                        ? 'RP'
                        : entry.player.position;
                    const ps =
                      entry.ps ??
                      computePitcherStats(entry.player.pitching, {
                        role: entry.player.role,
                        lgEra: leaguePitcherEra,
                        parkRunFactor: getPlayerParkRunFactor(
                          entry.player,
                          season.teams,
                        ),
                      });
                    return (
                      <tr
                        key={entry.player.id}
                        data-testid={`leaders-ranked-row-${idx + 1}`}
                        onClick={() =>
                          onOpenPlayerCard(entry.player, entry.team.id)
                        }
                        className="border-b last:border-b-0 cursor-pointer hover:bg-[#182636] active:bg-[#1C2C3D] transition-colors"
                        style={{
                          borderColor: THEME.borderHairline,
                          backgroundColor: rowBg,
                          boxShadow: isUser
                            ? `inset 3px 0 0 ${userPal.accentColor}`
                            : undefined,
                        }}>
                        {/* Sticky Pinned Rank + Pitcher Identity Column */}
                        <td
                          className="sticky left-0 z-10 py-2 px-2.5 whitespace-nowrap border-r min-w-[172px] max-w-[208px] sm:min-w-[216px] sm:max-w-[260px]"
                          style={{
                            fontFamily: THEME.fontSans,
                            backgroundColor: rowBg,
                            borderRightColor: THEME.borderHairline,
                            boxShadow: isUser
                              ? `inset 3px 0 0 ${userPal.accentColor}`
                              : undefined,
                          }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenPlayerCard(entry.player, entry.team.id);
                            }}
                            className="w-full max-w-full flex items-center gap-1.5 sm:gap-2 text-left min-w-0 hover:underline focus-visible:outline-none focus-visible:underline">
                            <span
                              className="w-5 text-right font-mono text-[11px] font-extrabold tabular-nums shrink-0"
                              style={{
                                color:
                                  idx === 0
                                    ? THEME.emerald
                                    : isUser
                                      ? userPal.accentColor
                                      : THEME.inkMuted,
                              }}>
                              {idx + 1}.
                            </span>
                            <span className="shrink-0">
                              <PlayerPortrait
                                id={entry.player.id}
                                name={entry.player.name}
                                ethnicity={entry.player.ethnicity}
                                age={entry.player.age}
                                position={entry.player.position}
                                jerseyNumber={entry.player.jerseyNumber}
                                portraitSeed={entry.player.portraitSeed}
                                primaryColor={entry.team.primaryColor}
                                secondaryColor={entry.team.secondaryColor}
                                accentColor={entryPal.accentColor}
                                teamMonogram={entryPal.monogram}
                                size="xs"
                              />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1 min-w-0">
                                <span
                                  className="text-xs sm:text-[13px] font-bold truncate leading-tight"
                                  style={{color: THEME.inkPrimary}}>
                                  {entry.player.name}
                                </span>
                                {entry.player.isAllStar && (
                                  <span
                                    className="shrink-0 px-1 py-0.5 rounded text-[8.5px] font-mono font-bold border leading-none"
                                    style={{
                                      backgroundColor: THEME.goldSoft,
                                      borderColor: THEME.goldBorder,
                                      color: THEME.gold,
                                    }}>
                                    AS
                                  </span>
                                )}
                                {isUser && (
                                  <span
                                    className="shrink-0 px-1 py-0.5 rounded text-[8.5px] font-mono font-extrabold leading-none"
                                    style={{
                                      backgroundColor: THEME.emeraldSoft,
                                      color: THEME.emerald,
                                    }}>
                                    YOU
                                  </span>
                                )}
                              </div>
                              <div
                                className="flex items-center gap-1 text-[10px] font-mono truncate leading-tight mt-0.5"
                                style={{color: THEME.inkSecondary}}>
                                <span
                                  className="px-1 py-[0.5px] rounded text-[9px] font-extrabold leading-none shrink-0"
                                  style={{
                                    backgroundColor: entryPal.badgeBg,
                                    color:
                                      entryPal.badgeText ||
                                      getContrastText(entryPal.badgeBg),
                                  }}>
                                  {entry.team.code}
                                </span>
                                <span className="truncate">
                                  {displayPos} · {entry.team.mascot}
                                </span>
                              </div>
                            </div>
                          </button>
                        </td>

                        {/* All 21 Pitching Leaderboard Stat Cells (Including G, L, GS, CG, SHO, ER) */}
                        {PITCHER_STAT_CATEGORIES.map((cat) => {
                          const isActiveCol = pitchingStat === cat.key;
                          const valText = formatPitcherLeaderCellValue(
                            cat.key,
                            ps,
                          );
                          return (
                            <td
                              key={cat.key}
                              data-testid={`pitchers-leaders-cell-${idx + 1}-${cat.key}`}
                              className={`py-2 px-2 sm:px-2.5 text-right tabular-nums ${
                                isActiveCol
                                  ? 'font-extrabold text-[13px]'
                                  : 'font-medium text-xs'
                              }`}
                              style={{
                                backgroundColor: isActiveCol
                                  ? 'rgba(255,255,255,0.035)'
                                  : undefined,
                                color: isActiveCol
                                  ? idx === 0
                                    ? THEME.emerald
                                    : isUser
                                      ? userPal.accentColor
                                      : THEME.inkPrimary
                                  : cat.key === 'CG' && ps.cg > 0
                                    ? THEME.emerald
                                    : cat.key === 'SHO' && ps.sho > 0
                                      ? THEME.gold
                                      : cat.key === 'WAR' && ps.war >= 3.0
                                        ? THEME.emerald
                                        : cat.key === 'WAR' && ps.war < 0
                                          ? THEME.crimson
                                          : THEME.inkSecondary,
                              }}>
                              {valText}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // PLAYER LEADERS: PREVIEW VIEW (BATTER RANKINGS & PITCHER RANKINGS CARDS)
  // --------------------------------------------------------------------------
  const renderPreviewSectionCard = ({
    group,
    heading,
    testId,
    openBtnTestId,
    defaultStatKey,
    rows,
  }: {
    group: 'BATTING' | 'PITCHING';
    heading: string;
    testId: string;
    openBtnTestId: string;
    defaultStatKey: BattingLeaderKey | PitchingLeaderKey;
    rows: Array<{
      statKey: BattingLeaderKey | PitchingLeaderKey;
      label: string;
      leader: LeaderEntry | undefined;
    }>;
  }) => (
    <section
      data-testid={testId}
      className="rounded-2xl border overflow-hidden shadow-lg flex flex-col"
      style={{
        backgroundColor: THEME.cardBg,
        borderColor: THEME.borderHairline,
      }}>
      {/* Card Header */}
      <div
        className="px-3.5 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: THEME.headerBg,
          borderColor: THEME.borderHairline,
        }}>
        <h3
          className="text-base sm:text-lg font-extrabold uppercase tracking-wider leading-none"
          style={{
            fontFamily: THEME.fontDisplay,
            color: THEME.inkPrimary,
          }}>
          {heading}
        </h3>
        <button
          type="button"
          data-testid={openBtnTestId}
          onClick={() => openFullRankings(group, defaultStatKey)}
          className="px-2.5 py-1 min-h-[34px] rounded-lg border text-[11px] font-mono font-extrabold uppercase tracking-wider inline-flex items-center gap-1 hover:bg-[#1C2C3D] active:scale-[0.98] transition-all shrink-0"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderStrong,
            color: userPal.accentColor,
          }}>
          <span>RANKINGS</span>
          <span aria-hidden="true" className="text-sm leading-none">
            ›
          </span>
        </button>
      </div>

      {/* Preview Rows */}
      <div className="divide-y divide-[#223142]">
        {rows.map(({statKey, label, leader}) => {
          const isUser = Boolean(
            leader && leader.team.id === season.userTeamId,
          );
          const leaderPal = leader ? resolveTeamPalette(leader.team) : null;
          return (
            <button
              key={`${group}_${statKey}`}
              type="button"
              data-testid={`leaders-preview-row-${group.toLowerCase()}-${statKey}`}
              onClick={() => openFullRankings(group, statKey)}
              className="w-full text-left px-3.5 sm:px-4 py-2.5 min-h-[62px] flex items-center justify-between gap-3 hover:bg-[#182636] active:bg-[#1C2C3D] transition-colors cursor-pointer"
              style={{
                backgroundColor: isUser ? userPal.heroTo : THEME.cardBg,
                boxShadow: isUser
                  ? `inset 3px 0 0 ${userPal.accentColor}`
                  : undefined,
              }}>
              {/* Left: Abbreviated Team Code Badge */}
              <TeamCodeBadge team={leader?.team} />

              {/* Middle: Uppercase Stat Category + Leader Portrait & Name */}
              <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
                <div
                  className="text-[10px] font-mono font-bold uppercase tracking-widest leading-none truncate"
                  style={{color: THEME.inkSecondary}}>
                  {label}
                </div>
                {leader ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <PlayerPortrait
                      id={leader.player.id}
                      name={leader.player.name}
                      ethnicity={leader.player.ethnicity}
                      age={leader.player.age}
                      position={leader.player.position}
                      jerseyNumber={leader.player.jerseyNumber}
                      portraitSeed={leader.player.portraitSeed}
                      primaryColor={leader.team.primaryColor}
                      secondaryColor={leader.team.secondaryColor}
                      accentColor={leaderPal?.accentColor}
                      teamMonogram={leaderPal?.monogram}
                      size="xs"
                    />
                    <span
                      className="text-sm sm:text-[15px] font-bold truncate leading-tight"
                      style={{color: THEME.inkPrimary}}>
                      {leader.player.name}
                    </span>
                    {isUser && (
                      <span
                        className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-extrabold leading-none"
                        style={{
                          backgroundColor: THEME.emeraldSoft,
                          color: THEME.emerald,
                        }}>
                        YOU
                      </span>
                    )}
                  </div>
                ) : (
                  <div
                    className="text-xs font-mono"
                    style={{color: THEME.inkMuted}}>
                    No qualified leader yet
                  </div>
                )}
              </div>

              {/* Right: Leading Stat Value */}
              <div className="shrink-0 flex items-center gap-1.5 pl-1">
                <span
                  className="text-lg sm:text-xl font-mono font-extrabold tabular-nums leading-none"
                  style={{
                    color: leader
                      ? isUser
                        ? userPal.accentColor
                        : THEME.inkPrimary
                      : THEME.inkMuted,
                  }}>
                  {leader ? leader.displayValue : '—'}
                </span>
                <span
                  aria-hidden="true"
                  className="text-sm font-bold leading-none"
                  style={{color: THEME.inkMuted}}>
                  ›
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );

  const batterPreviewRows = BATTER_PREVIEW_KEYS.map((key) => {
    const meta = BATTER_STAT_CATEGORIES.find((c) => c.key === key)!;
    return {
      statKey: key,
      label: meta.previewLabel,
      leader: leaders.batting[key]?.[0],
    };
  });

  const pitcherPreviewRows = PITCHER_PREVIEW_KEYS.map((key) => {
    const meta = PITCHER_STAT_CATEGORIES.find((c) => c.key === key)!;
    return {
      statKey: key,
      label: meta.previewLabel,
      leader: leaders.pitching[key]?.[0],
    };
  });

  return (
    <div data-testid="player-leaders-preview-view" className="space-y-3.5">
      {/* Top Scope Header + ALL PLB / EAST / WEST Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2
              className="text-2xl font-extrabold uppercase tracking-tight leading-none"
              style={{fontFamily: THEME.fontDisplay}}>
              Player Leaders
            </h2>
            {!mode && (
              <div
                className="inline-flex items-center p-0.5 rounded-lg border shrink-0"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderHairline,
                }}
                role="tablist"
                aria-label="Leaders View Mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected
                  data-testid="leaders-mode-players"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setInternalMode('PLAYERS');
                  }}
                  className="px-2.5 py-1 min-h-[32px] rounded-md text-xs font-bold transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: userPal.badgeBg,
                    color: getContrastText(userPal.badgeBg),
                  }}>
                  Players
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={false}
                  data-testid="leaders-mode-teams"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setInternalMode('TEAMS');
                  }}
                  className="px-2.5 py-1 min-h-[32px] rounded-md text-xs font-bold transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: 'transparent',
                    color: THEME.inkSecondary,
                  }}>
                  Teams
                </button>
              </div>
            )}
          </div>
          <p className="text-xs mt-1" style={{color: THEME.inkSecondary}}>
            Tap any category or{' '}
            <span className="font-mono font-bold">RANKINGS</span> to inspect the
            full PLB leaderboard
          </p>
        </div>

        <div
          role="group"
          aria-label="League Filter"
          className="w-full sm:w-auto flex flex-nowrap items-center gap-1 sm:gap-1.5 shrink-0">
          {(['ALL', 'East', 'West'] as const).map((lg) => {
            const active = leagueFilter === lg;
            return (
              <button
                key={lg}
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setLeagueFilter(lg);
                }}
                data-testid={`leaders-league-filter-${lg}`}
                className="flex-auto sm:flex-none px-2 sm:px-3 py-1.5 min-h-[38px] rounded-xl text-[11px] sm:text-xs font-mono font-bold uppercase tracking-wider leading-none border transition-colors whitespace-nowrap text-center flex items-center justify-center"
                style={{
                  backgroundColor: active ? userPal.badgeBg : THEME.cardBg,
                  color: active
                    ? getContrastText(userPal.badgeBg)
                    : THEME.inkSecondary,
                  borderColor: active
                    ? userPal.accentColor
                    : THEME.borderHairline,
                }}>
                {lg === 'ALL' ? 'ALL PLB' : lg.toUpperCase()}
              </button>
            );
          })}
        </div>
      </div>

      {/* Two Editorial Preview Cards: BATTER RANKINGS & PITCHER RANKINGS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
        {renderPreviewSectionCard({
          group: 'BATTING',
          heading: 'BATTER RANKINGS',
          testId: 'leaders-batter-rankings-card',
          openBtnTestId: 'leaders-open-batter-rankings',
          defaultStatKey: 'AVG',
          rows: batterPreviewRows,
        })}

        {renderPreviewSectionCard({
          group: 'PITCHING',
          heading: 'PITCHER RANKINGS',
          testId: 'leaders-pitcher-rankings-card',
          openBtnTestId: 'leaders-open-pitcher-rankings',
          defaultStatKey: 'SO',
          rows: pitcherPreviewRows,
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 5. POSTSEASON BRACKET VIEW (DARK SLATE)
// ============================================================================

export function PostseasonView({
  season,
  onSimDay,
  onSimRound,
  onPlayGameDay,
  onOpenBoxScore,
  onContinueFranchise,
  onStartNewSeason,
  onReturnToOverview,
}: {
  season: SeasonState;
  onSimDay: () => void;
  onSimRound: () => void | Promise<void>;
  onPlayGameDay: (gameId: string) => void;
  onOpenBoxScore: (game: ScheduledGame) => void;
  onContinueFranchise?: () => void;
  onStartNewSeason: () => void;
  onReturnToOverview?: () => void;
}) {
  const ps = season.postseason;
  const userPal = resolveTeamPalette(season.teams[season.userTeamId]);
  if (!ps) {
    return (
      <div
        className="rounded-2xl border p-6 text-center space-y-2"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <h2
          className="text-xl font-extrabold uppercase tracking-tight"
          style={{fontFamily: THEME.fontDisplay}}>
          October Postseason Bracket
        </h2>
        <p className="text-sm" style={{color: THEME.inkSecondary}}>
          Complete the 162-game regular season to unlock the Postseason bracket.
        </p>
      </div>
    );
  }

  const activeDay = season.calendarDays[season.currentDayIndex];
  const activePsUserGame = activeDay?.gameIds
    .map((id) => season.games[id])
    .find(
      (g) =>
        g &&
        !g.played &&
        (g.awayTeamId === season.userTeamId ||
          g.homeTeamId === season.userTeamId),
    );

  const champTeam = ps.championTeamId ? season.teams[ps.championTeamId] : null;
  const rounds: Array<{
    key: PlayoffSeries['round'];
    title: string;
    subtitle: string;
  }> = [
    {key: 'WC', title: 'Wild Card Series', subtitle: 'Best of 3'},
    {key: 'DS', title: 'Division Series', subtitle: 'Best of 5'},
    {key: 'LCS', title: 'League Championships', subtitle: 'Best of 7'},
    {key: 'CS', title: 'Championship Series', subtitle: 'Best of 7'},
  ];

  return (
    <div className="space-y-4">
      <div
        className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg"
        style={{
          borderColor: champTeam ? THEME.goldBorder : THEME.borderHairline,
          backgroundColor: champTeam ? '#1E1B11' : THEME.cardBg,
        }}>
        <div className="flex items-center gap-3 min-w-0">
          <SafeAssetImage
            src="assets/images/championship_trophy.png"
            alt="Championship Trophy"
            className="h-12 w-auto object-contain shrink-0"
            fallback={<Trophy size={32} color={THEME.gold} />}
          />
          <div className="min-w-0">
            <h2
              className="text-2xl font-extrabold uppercase tracking-tight"
              style={{fontFamily: THEME.fontDisplay}}>
              {champTeam
                ? `${season.year} Champions: ${champTeam.city} ${champTeam.mascot}`
                : `${season.year} Postseason — ${getRoundDisplayName(ps.round)}`}
            </h2>
            <p className="text-xs" style={{color: THEME.inkSecondary}}>
              {season.lastSimSummary}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onReturnToOverview && (
            <button
              type="button"
              data-testid="postseason-back-to-overview"
              onClick={onReturnToOverview}
              className="px-3 py-2 min-h-[40px] rounded-xl border font-semibold text-xs flex items-center gap-1 hover:bg-[#1C2C3D]"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              <ArrowLeft size={13} />
              <span>Overview</span>
            </button>
          )}
          {season.phase === 'POSTSEASON' ? (
            <>
              {activePsUserGame && (
                <button
                  type="button"
                  onClick={() => onPlayGameDay(activePsUserGame.id)}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl font-bold text-sm flex items-center gap-1.5"
                  style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                  <Activity size={15} />
                  Play Game Day
                </button>
              )}
              <button
                type="button"
                onClick={onSimDay}
                className="px-4 py-2.5 min-h-[44px] rounded-xl font-bold text-sm flex items-center gap-1.5"
                style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                <Play size={15} fill="currentColor" />
                Sim Next Game
              </button>
              <button
                type="button"
                onClick={onSimRound}
                className="px-3.5 py-2.5 min-h-[44px] rounded-xl border font-semibold text-xs sm:text-sm hover:bg-[#1C2C3D]"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkPrimary,
                }}>
                Sim Round
              </button>
            </>
          ) : (
            <>
              {onContinueFranchise && (
                <button
                  type="button"
                  onClick={onContinueFranchise}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl font-bold text-sm flex items-center gap-1.5"
                  style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                  <Play size={14} fill="currentColor" />
                  Enter {season.year + 1} Off-Season
                </button>
              )}
              <button
                type="button"
                onClick={onStartNewSeason}
                className="px-4 py-2.5 min-h-[44px] rounded-xl border font-bold text-sm hover:bg-[#1C2C3D]"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkPrimary,
                }}>
                New Franchise
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {rounds.map((r) => {
          const seriesList = ps.series.filter((s) => s.round === r.key);
          return (
            <div key={r.key} className="space-y-2.5">
              <div
                className="border-b pb-1 flex items-baseline justify-between"
                style={{borderColor: THEME.borderHairline}}>
                <h3 className="text-xs font-bold uppercase tracking-wider">
                  {r.title}
                </h3>
                <span
                  className="text-[10px] font-mono"
                  style={{color: THEME.inkMuted}}>
                  {r.subtitle}
                </span>
              </div>

              {seriesList.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed p-4 text-center text-xs"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkMuted,
                  }}>
                  Awaiting prior round
                </div>
              ) : (
                seriesList.map((s) => {
                  const high = season.teams[s.highSeedTeamId];
                  const low = season.teams[s.lowSeedTeamId];
                  const involvesUser =
                    s.highSeedTeamId === season.userTeamId ||
                    s.lowSeedTeamId === season.userTeamId;
                  const playedGames = s.gameIds
                    .map((id) => season.games[id])
                    .filter((g): g is ScheduledGame => Boolean(g && g.played));

                  return (
                    <div
                      key={s.id}
                      className="rounded-2xl border overflow-hidden shadow-lg"
                      style={{
                        backgroundColor: THEME.cardBg,
                        borderColor: involvesUser
                          ? userPal.accentColor
                          : THEME.borderHairline,
                      }}>
                      <div
                        className="px-3 py-1.5 border-b text-[10px] font-mono font-bold uppercase tracking-wider flex items-center justify-between"
                        style={{
                          borderColor: THEME.borderHairline,
                          backgroundColor: involvesUser
                            ? userPal.heroTo
                            : THEME.headerBg,
                          color: involvesUser
                            ? userPal.accentColor
                            : THEME.inkSecondary,
                        }}>
                        <span>{s.label}</span>
                        <span>{s.winnerId ? 'FINAL' : `Bo${s.bestOf}`}</span>
                      </div>

                      <div
                        className="divide-y divide-[#223142] text-xs"
                        style={{borderColor: THEME.borderHairline}}>
                        {[
                          {
                            team: high,
                            seed: s.highSeed,
                            wins: s.highWins,
                            won: s.winnerId === s.highSeedTeamId,
                          },
                          {
                            team: low,
                            seed: s.lowSeed,
                            wins: s.lowWins,
                            won: s.winnerId === s.lowSeedTeamId,
                          },
                        ].map((side) => (
                          <div
                            key={side.team?.id ?? side.seed}
                            className="px-3 py-2 flex items-center justify-between gap-2"
                            style={{
                              backgroundColor:
                                side.team?.id === season.userTeamId
                                  ? userPal.heroTo
                                  : THEME.cardBg,
                              borderColor: THEME.borderHairline,
                            }}>
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="text-[10px] font-mono font-bold w-4"
                                style={{color: THEME.inkMuted}}>
                                #{side.seed}
                              </span>
                              {side.team && (
                                <SquareClubBadge team={side.team} size="xs" />
                              )}
                              <span
                                className={`truncate ${side.won ? 'font-bold' : 'font-medium'}`}>
                                {side.team?.city} {side.team?.mascot}
                              </span>
                            </div>
                            <span
                              className="font-mono font-bold text-sm tabular-nums"
                              style={{
                                color: side.won
                                  ? THEME.emerald
                                  : THEME.inkPrimary,
                              }}>
                              {side.wins}
                            </span>
                          </div>
                        ))}
                      </div>

                      {playedGames.length > 0 && (
                        <div
                          className="px-2.5 py-1.5 border-t flex flex-wrap gap-1"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderColor: THEME.borderHairline,
                          }}>
                          {playedGames.map((g) => (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => onOpenBoxScore(g)}
                              className="px-1.5 py-0.5 rounded border text-[10px] font-mono tabular-nums hover:bg-[#1C2C3D]"
                              style={{
                                backgroundColor: THEME.cardBg,
                                borderColor: THEME.borderHairline,
                                color: THEME.inkPrimary,
                              }}>
                              G{g.gameNumberInSeries}: {g.awayScore}-
                              {g.homeScore}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
