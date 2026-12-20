// tslint:disable
/* eslint-disable */
import {
  Activity,
  ArrowLeft,
  Shield,
  Sparkles,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  advanceOffseasonDays,
  advanceToNextSeason,
  completeOffseasonAndStartRegularSeason,
  createNewSeason,
  formatDateReadable,
  getSeasonLevel,
  OFFSEASON_TOTAL_DAYS,
  OFFSEASON_TOTAL_WEEKS,
  optimizeTeamRoster,
  recalcTeamRatings,
  selectAllStarRosters,
  simulateActiveDay,
  simulateAllStarGameNow,
} from './baseballEngine';
import type {
  AnyTaskId,
  BigMomentAlert,
  BigMomentKind,
  FieldPosition,
  IncomingTradeOffer,
  LeagueWireFilter,
  LiveGameState,
  Player,
  ScheduledGame,
  SeasonState,
  StaffMember,
  StaffRole,
  TaskScope,
} from './baseballTypes';
import {ClubhouseHubView} from './components/ClubhouseHubView';
import {DailyTasksView} from './components/DailyTasksView';
import {
  AllStarModal,
  BoxScoreModal,
  ClubSwitcherModal,
  FrontOfficeBriefingModal,
  HowToPlayModal,
  RosterSwapModal,
  SeasonFinaleModal,
} from './components/DashboardModals';
import {
  ClubhouseView,
  LeadersView,
  PostseasonView,
  RosterView,
  ScheduleView,
  StandingsView,
} from './components/DashboardViews';
import {DilemmaModal} from './components/DilemmaModal';
import {FieldView} from './components/FieldView';
import {FranchisePulseStrip} from './components/FranchisePulseStrip';
import type {FrontOfficeSection} from './components/FranchiseViews';
import {GameDayView} from './components/GameDayView';
import {GMContractOffersModal} from './components/GMContractOffersPanel';
import {GMProfileView} from './components/GMProfileView';
import type {HistorySubTab} from './components/HistoryView';
import {InsiderInterviewModal} from './components/InsiderInterviewModal';
import {
  ErrorBoundary,
  LazyModalFallback,
  LazyViewFallback,
} from './components/LazyViewBoundary';
import {UrgentTradeOfferModal} from './components/TradeOfferCards';
import {TradeOfferComparisonModal} from './components/TradeOfferComparisonModal';
import {MvpPanelView} from './components/MvpPanelView';
import {
  PlayerComparisonView,
  resolveInitialComparePair,
} from './components/PlayerComparisonView';
import {PlayerAlmanacModal} from './components/PlayerPortrait';
import {ProspectScoutingReadyModal} from './components/ProspectScoutingReadyModal';
import {SaveBackupModal} from './components/SaveBackupModal';
import {SeasonSelectorView} from './components/SeasonSelectorView';
import {StaffAlmanacModal} from './components/StaffModals';
import type {StaffUpgradeFeedback} from './components/StaffPanel';
import {
  CompletedTradeGradePresentation,
  TradeGradeModal,
} from './components/TradeGradeModal';
import {
  TradeMachineView,
  TradePrefillTarget,
} from './components/TradeMachineView';
import {
  DRAFT_PROSPECTS_RELEASE_DAY_INDEX,
  FacilityKey,
  GameDayAutoSpeed,
  getContrastText,
  getGameDaySpeedSpec,
  resolveTeamPalette,
  THEME,
  TOTAL_LEVELS,
  TRADE_DEADLINE_DAY,
} from './constants';
import {
  applyOrderedStarterLineup,
  assignPlayerToFieldPosition,
  autoOptimizeTeamDefense,
  computeSmartBattingOrderIds,
  computeTeamDefenseProfile,
  evaluateDefensiveFit,
  reconcileDefensiveMapForBenchSwap,
  swapFieldPositions,
  syncTeamDefensiveAssignments,
} from './defenseEngine';
import {
  clearLastDilemmaResolution,
  resolveActiveDilemma,
} from './dilemmaEngine';
import {
  acknowledgeScoutingAlertKey,
  activateDraftIfReady,
  autoSimRemainingDraft,
  cancelScoutingProspect,
  clearScoutingQueue,
  conductProspectInterview,
  draftProspectForTeam,
  executeDirectCallUp,
  executeDirectReleaseProPlayer,
  executeDirectSendDown,
  executeRosterSwapMove,
  getCurrentDraftSlot,
  getPendingScoutingReadyAlert,
  moveScoutingQueueItem,
  pickBestProspectForAiTeam,
  populateDraftProspectsIfReady,
  recalculateQueuedScoutingDurations,
  simDraftToUserPick,
  startScoutingProspects,
} from './draftAndMinorsEngine';
import {
  applyContractExtension,
  applyFacilityUpgrade,
  applyFreeAgentSigning,
  applyNegotiationWalkAway,
  applyTicketPriceUpdate,
  computePlayerContractDemand,
} from './franchiseEngine';
import {
  acceptGMContractOffer,
  honorCurrentGMContract,
  LOYALTY_COMPLETION_BONUS,
} from './gmCareerEngine';
import {
  autoReplaceInjuredLineupAndPitcher,
  getScheduledStartingPitcher,
  getUserLineupInjuryLockout,
  hasUserScheduledGameOnDay,
} from './lineupInjuryGuard';
import {
  commitLiveGameToSeason,
  createLiveGame,
  detectBigMomentFromEntries,
  finishLiveGame,
  isBatterHavingMonsterGame,
  makePitchingChange,
  stepLiveGameHalfInning,
  stepLiveGamePlay,
} from './liveGameEngine';
import {
  CorruptedSlotMap,
  defaultSaveNameForClub,
  deleteSaveSlotAsync,
  findMostRecentSavedSlot,
  formatClockTime,
  inspectSaveSlotHealth,
  loadSaveSlotIndexWithHealth,
  loadSeasonSlotSafeAsync,
  migrateLocalStorageSlotsToIndexedDBAsync,
  renameSaveSlot,
  requestPersistentBrowserStorage,
  sanitizeSaveName,
  SaveSlotId,
  SaveSlotIndex,
  saveSeasonToSlotAsync,
  saveSlotToIndexedDB,
  USE_INDEXEDDB_PRIMARY,
  verifyIndexedDBSlotsHealthAsync,
} from './saveSlotsStorage';
import {RECORD_CATEGORY_LIST} from './historyAndRecordsEngine';
import {isMvpPanelUnlocked} from './mvpVoterEngine';
import {
  getStaffByRole,
  getVacantUserStaff,
  hireStaffReplacement,
  investInStaffUpgrade,
  isPlayerInjured,
  refreshStaffMarket,
} from './staffEngine';
import {
  claimAll,
  claimTask,
  ensureSeasonTasks,
  ensureWeeklyTasks,
  markLoginBonusAvailable,
  TP_CONFIG,
} from './trainingPointsEngine';
import {
  dismissStaffInsight,
  markStaffInsightRead,
} from './staffInsightsEngine';
import {
  dismissWeeklyDevReport,
  refreshWeeklyDevSnapshots,
  toggleWeeklyDevReportRead,
} from './utils/weeklyDevReportEngine';
import {
  acceptIncomingTradeOffer,
  acknowledgeInsiderInterview,
  declineIncomingTradeOffer,
  dismissActiveInterview,
  dismissActiveUrgentOffer,
  dismissExpiringContractsNotification,
  dismissInjuryReturnNotification,
  expireStaleIncomingTradeOffers,
  getLeagueWireUnreadCounts,
  isHighSignalNewsWireItem,
  markAllInboxRead,
  markAllLeagueWireRead,
  markInboxItemRead,
  markIncomingOfferCountered,
  publishDraftRecapToWireIfNeeded,
  publishFreeAgentSigningToWire,
} from './leagueWireEngine';
import {
  executeTradeProposal,
  isTradeWindowOpen,
  scheduleTradeAiRealismSelfCheckOnce,
  TRADE_DEADLINE_PASSED_MESSAGE,
  TradeExecutionResult,
  TradeProposalInput,
} from './tradeEngine';
import {computeFranchiseTasks} from './utils/franchiseTasks';
import {gameAudio, GameState, useIsMobile} from './utils/helper';
import {
  loadPersistedGameDaySpeed,
  savePersistedGameDaySpeed,
  useMusicPlaylistController,
} from './utils/musicPlaylistManager';
import {scheduleBullpenLeverageSelfCheckOnce} from './utils/bullpenFatigue';
import {scheduleMovementSimDevCheckOnce} from './utils/movementSimDevCheck';
import {schedulePaModelDevHarnessOnce} from './utils/paModelDevHarness';
import {runParkWarDevCheckOnce} from './utils/parkWar';
import {scheduleTtoDevCheckOnce} from './utils/ttoDevCheck';
import {assertPitcherOverallMovementIdentityOnce} from './utils/pitcherRatings';
import {
  evaluateProRosterLegality,
  isPitcherPlayerSafe,
  normalizePitchingStaffSlotsPreserveRoles,
  partitionPitchingStaff,
} from './utils/rosterLegality';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';
import {
  BallparkViewLazy,
  DraftViewLazy,
  FrontOfficeViewLazy,
  getBallparkViewLazy,
  getDraftViewLazy,
  getFrontOfficeViewLazy,
  getHistoryViewLazy,
  getLeagueWireModalLazy,
  getNegotiationModalLazy,
  HistoryViewLazy,
  LeagueWireModalLazy,
  NegotiationModalLazy,
  preloadLazyViews,
} from './lazyViews';

const DEFAULT_CLUB_ID = 'hbr';

type MainTab = 'SEASON' | 'CLUBHOUSE' | 'LEAGUE' | 'HISTORY';
type SeasonSubTab = 'CLUBHOUSE' | 'SCHEDULE' | 'GAMEDAY' | 'POSTSEASON';
type LeagueSubTab =
  | 'STANDINGS'
  | 'PLAYER_LEADERS'
  | 'TEAM_STATS'
  | 'MVP_PANEL'
  | 'COMPARE';
type FrontOfficeSubTab = FrontOfficeSection | 'TRADE' | 'DRAFT' | 'BALLPARK';
type ClubhouseSubView =
  | 'HUB'
  | 'ROSTER'
  | 'FIELD'
  | 'GM_PROFILE'
  | 'DAILY_TASKS'
  | FrontOfficeSubTab;

interface CustomWindow extends Window {
  canHandleBackKey?: boolean;
}

function cloneSeason(state: SeasonState): SeasonState {
  try {
    if (typeof structuredClone === 'function') {
      return structuredClone(state);
    }
  } catch {
    // Fall back to JSON clone
  }
  try {
    return JSON.parse(JSON.stringify(state)) as SeasonState;
  } catch {
    return {...state};
  }
}

const yieldToUI = (): Promise<void> =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

export default function App() {
  const isMobile = useIsMobile();

  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');
  const assetsReady = true;

  // --- 5-SLOT SEASON SELECTOR & ACTIVE SEASON STATE ---
  const [initialSlotHealth] = useState(() => loadSaveSlotIndexWithHealth());
  const [slotIndex, setSlotIndex] = useState<SaveSlotIndex>(
    () => initialSlotHealth.index,
  );
  const slotIndexRef = useRef(slotIndex);
  slotIndexRef.current = slotIndex;

  const [corruptedSlots, setCorruptedSlots] = useState<CorruptedSlotMap>(
    () => initialSlotHealth.corruptedSlots,
  );

  const [viewMode, setViewMode] = useState<'SELECTOR' | 'DASHBOARD'>(
    'SELECTOR',
  );
  const [activeSlotId, setActiveSlotId] = useState<SaveSlotId | null>(null);
  const activeSlotIdRef = useRef<SaveSlotId | null>(activeSlotId);
  activeSlotIdRef.current = activeSlotId;

  const [activeSaveName, setActiveSaveName] = useState<string>('');
  const activeSaveNameRef = useRef<string>(activeSaveName);
  activeSaveNameRef.current = activeSaveName;

  const [lastSavedAtMs, setLastSavedAtMs] = useState<number | null>(null);
  const lastSavedSeasonRef = useRef<SeasonState | null>(null);

  const [loadErrorSlot, setLoadErrorSlot] = useState<SaveSlotId | null>(null);
  const isLoadingSlotRef = useRef(false);

  const [season, setSeason] = useState<SeasonState | null>(null);
  const seasonRef = useRef<SeasonState | null>(season);
  seasonRef.current = season;

  // --- TIME-SLICED MULTI-DAY SIMULATION CONCURRENCY & PROGRESS STATE ---
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [simBusy, setSimBusy] = useState(false);
  const simBusyRef = useRef(false);
  const simCancelRef = useRef(false);
  const simRunIdRef = useRef(0);
  const [simProgress, setSimProgress] = useState<{
    text: string;
    cancelling?: boolean;
  } | null>(null);

  const handleCancelSim = useCallback(() => {
    if (!simBusyRef.current || simCancelRef.current) return;
    simCancelRef.current = true;
    setSimProgress((prev) => ({
      text: prev?.text ?? 'Simulating...',
      cancelling: true,
    }));
  }, []);

  useEffect(() => {
    if (viewMode === 'DASHBOARD' && season?.teams) {
      runParkWarDevCheckOnce(season.teams);
      assertPitcherOverallMovementIdentityOnce(Object.values(season.teams));
      scheduleBullpenLeverageSelfCheckOnce();
      scheduleTradeAiRealismSelfCheckOnce();
      if (Object.keys(season.teams).length >= 2) {
        schedulePaModelDevHarnessOnce(season.teams);
        scheduleMovementSimDevCheckOnce(season.teams);
        scheduleTtoDevCheckOnce(season.teams);
      }
    }
  }, [viewMode, season]);

  // Save Backup (Export / Import) Modal State
  const [backupModalState, setBackupModalState] = useState<{
    initialTab: 'EXPORT' | 'IMPORT' | 'SLOTS';
    exportSeason: SeasonState | null;
    exportSaveName: string;
    exportSlotId: SaveSlotId | null;
    defaultImportSlotId?: SaveSlotId;
  } | null>(null);

  const [mainTab, setMainTab] = useState<MainTab>('SEASON');
  const [seasonSubTab, setSeasonSubTab] = useState<SeasonSubTab>('CLUBHOUSE');
  const [clubhouseSubView, setClubhouseSubView] =
    useState<ClubhouseSubView>('HUB');
  const [leagueSubTab, setLeagueSubTab] = useState<LeagueSubTab>('STANDINGS');
  const [historySubTab, setHistorySubTab] =
    useState<HistorySubTab>('SEASON_HISTORY');
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(0);
  const [inspectedTeamId, setInspectedTeamId] = useState<string>(
    DEFAULT_CLUB_ID,
  );
  const [rosterSubTab, setRosterSubTab] = useState<'PLB' | 'MINORS'>('PLB');
  const [rosterProTab, setRosterProTab] = useState<'BATTERS' | 'PITCHERS'>(
    'BATTERS',
  );
  const [rosterBackTarget, setRosterBackTarget] = useState<
    'SEASON' | 'CLUBHOUSE'
  >('CLUBHOUSE');
  const [dailyTasksBackTarget, setDailyTasksBackTarget] = useState<
    'SEASON' | 'CLUBHOUSE'
  >('SEASON');
  const [tradePrefill, setTradePrefill] = useState<TradePrefillTarget | null>(
    null,
  );
  const [compareSlotAId, setCompareSlotAId] = useState<string | null>(null);
  const [compareSlotBId, setCompareSlotBId] = useState<string | null>(null);

  // Lazy view retry counters (fresh lazy(loader) instance per retry in lazyViews.tsx)
  const [draftLoadAttempt, setDraftLoadAttempt] = useState(0);
  const [historyLoadAttempt, setHistoryLoadAttempt] = useState(0);
  const [leagueWireLoadAttempt, setLeagueWireLoadAttempt] = useState(0);
  const [frontOfficeLoadAttempt, setFrontOfficeLoadAttempt] = useState(0);
  const [ballparkLoadAttempt, setBallparkLoadAttempt] = useState(0);
  const [negotiationLoadAttempt, setNegotiationLoadAttempt] = useState(0);
  const ActiveDraftView =
    draftLoadAttempt === 0
      ? DraftViewLazy
      : getDraftViewLazy(draftLoadAttempt);
  const ActiveHistoryView =
    historyLoadAttempt === 0
      ? HistoryViewLazy
      : getHistoryViewLazy(historyLoadAttempt);
  const ActiveLeagueWireModal =
    leagueWireLoadAttempt === 0
      ? LeagueWireModalLazy
      : getLeagueWireModalLazy(leagueWireLoadAttempt);
  const ActiveFrontOfficeView =
    frontOfficeLoadAttempt === 0
      ? FrontOfficeViewLazy
      : getFrontOfficeViewLazy(frontOfficeLoadAttempt);
  const ActiveBallparkView =
    ballparkLoadAttempt === 0
      ? BallparkViewLazy
      : getBallparkViewLazy(ballparkLoadAttempt);
  const ActiveNegotiationModal =
    negotiationLoadAttempt === 0
      ? NegotiationModalLazy
      : getNegotiationModalLazy(negotiationLoadAttempt);

  // Delayed idle preloading of lazily loaded view and modal chunks
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as CustomWindow;
    let idleHandle: number | null = null;
    let fallbackTimer: number | null = null;

    const delayTimer = window.setTimeout(() => {
      if (typeof win.requestIdleCallback === 'function') {
        idleHandle = win.requestIdleCallback(
          () => {
            preloadLazyViews();
          },
          {timeout: 2000},
        );
      } else {
        fallbackTimer = window.setTimeout(() => {
          preloadLazyViews();
        }, 200);
      }
    }, 3000);

    return () => {
      window.clearTimeout(delayTimer);
      if (idleHandle !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleHandle);
      }
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, []);

  // Live Game Day State
  const [liveGame, setLiveGame] = useState<LiveGameState | null>(null);
  const liveGameRef = useRef(liveGame);
  liveGameRef.current = liveGame;
  const [autoPlay, setAutoPlay] = useState(false);
  const autoPlayRef = useRef(autoPlay);
  autoPlayRef.current = autoPlay;
  const [autoSpeed, setAutoSpeed] = useState<GameDayAutoSpeed>(() =>
    loadPersistedGameDaySpeed(),
  );
  const handleSelectAutoSpeed = useCallback((speed: GameDayAutoSpeed) => {
    gameAudio.playCrispClick();
    setAutoSpeed(speed);
    savePersistedGameDaySpeed(speed);
  }, []);
  const [activeBigMoment, setActiveBigMoment] =
    useState<BigMomentAlert | null>(null);
  const activeBigMomentRef = useRef<BigMomentAlert | null>(activeBigMoment);
  activeBigMomentRef.current = activeBigMoment;
  const resumeAutoAfterMomentRef = useRef(false);
  const triggered10KPitcherIdsRef = useRef<Set<string>>(new Set());
  const lastBigMomentPhraseIdxRef = useRef<
    Partial<Record<BigMomentKind, number>>
  >({});

  const clearBigMomentState = useCallback((resetPitcherMilestones = false) => {
    activeBigMomentRef.current = null;
    setActiveBigMoment(null);
    resumeAutoAfterMomentRef.current = false;
    if (resetPitcherMilestones) {
      triggered10KPitcherIdsRef.current.clear();
    }
  }, []);

  // Unified Non-Blocking Status Feedback Toast (Saved / Loaded / Storage Errors / Lineup)
  const [statusToast, setStatusToast] = useState<{
    id: number;
    message: string;
    tone: 'success' | 'info' | 'error';
  } | null>(null);
  const statusToastTimerRef = useRef<number | null>(null);
  const [simInjuryLockoutPulse, setSimInjuryLockoutPulse] = useState(false);

  const dismissStatusToast = useCallback(() => {
    setStatusToast(null);
    if (statusToastTimerRef.current !== null) {
      window.clearTimeout(statusToastTimerRef.current);
      statusToastTimerRef.current = null;
    }
  }, []);

  const showStatusToast = useCallback(
    (message: string, tone: 'success' | 'info' | 'error' = 'success') => {
      setStatusToast({id: Date.now(), message, tone});
      if (statusToastTimerRef.current !== null) {
        window.clearTimeout(statusToastTimerRef.current);
      }
      const durationMs = tone === 'error' ? 5600 : tone === 'info' ? 3200 : 2800;
      statusToastTimerRef.current = window.setTimeout(() => {
        setStatusToast(null);
        statusToastTimerRef.current = null;
      }, durationMs);
    },
    [],
  );

  const showLineupToast = useCallback(
    (message: string) => {
      const isAlert =
        message.includes('INJURY LOCKOUT') ||
        message.startsWith('Replace injured');
      showStatusToast(message, isAlert ? 'error' : 'success');
    },
    [showStatusToast],
  );

  useEffect(() => {
    return () => {
      if (statusToastTimerRef.current !== null) {
        window.clearTimeout(statusToastTimerRef.current);
      }
    };
  }, []);

  // Modals
  const [openBoxScoreGame, setOpenBoxScoreGame] =
    useState<ScheduledGame | null>(null);
  const [negotiationTarget, setNegotiationTarget] = useState<{
    playerId: string;
    isFreeAgent: boolean;
  } | null>(null);
  const [rosterSwapTarget, setRosterSwapTarget] = useState<{
    mode: 'CALL_UP' | 'SEND_DOWN';
    player: Player;
  } | null>(null);
  const [inspectedPlayer, setInspectedPlayer] = useState<{
    player: Player;
    teamId?: string;
  } | null>(null);
  const [tradeCompareOffer, setTradeCompareOffer] =
    useState<IncomingTradeOffer | null>(null);
  const [completedTradeGrade, setCompletedTradeGrade] =
    useState<CompletedTradeGradePresentation | null>(null);
  const [inspectedInterviewId, setInspectedInterviewId] = useState<
    string | null
  >(null);
  const [inspectedStaff, setInspectedStaff] = useState<{
    member: StaffMember;
    teamId?: string;
    isMarketCandidate?: boolean;
  } | null>(null);
  const [lastStaffUpgradeFeedback, setLastStaffUpgradeFeedback] =
    useState<StaffUpgradeFeedback | null>(null);
  const [isAllStarModalOpen, setIsAllStarModalOpen] = useState(false);
  const [isClubSwitcherOpen, setIsClubSwitcherOpen] = useState(false);
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [isFinaleOpen, setIsFinaleOpen] = useState(false);
  const [isGMOffersModalOpen, setIsGMOffersModalOpen] = useState(false);
  const [isEventsInboxOpen, setIsEventsInboxOpen] = useState(false);
  const [isDraftEmbargoOpen, setIsDraftEmbargoOpen] = useState(false);
  const [leagueWireInitialFilter, setLeagueWireInitialFilter] =
    useState<LeagueWireFilter>('INBOX');
  const [leagueWireOpenPR, setLeagueWireOpenPR] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);

  // Audio Playlist & SFX Controller (persisted in localStorage; Assist OFF per platform rules)
  const {controller: audioController, audioElement} =
    useMusicPlaylistController();
  const sfxMuted = audioController.sfxMuted || audioController.sfxVolume <= 0;
  const [assistOn, setAssistOn] = useState(false);
  const lastMonsterBooKeyRef = useRef<string>('');
  const lastHomeBatterReactionKeyRef = useRef<string>('');

  const clearCompletedLiveGame = useCallback(() => {
    if (liveGameRef.current?.isComplete) {
      setLiveGame(null);
    }
  }, []);

  const goToSeason = useCallback(
    (sub: SeasonSubTab) => {
      if (sub !== 'GAMEDAY') clearCompletedLiveGame();
      setMainTab('SEASON');
      setSeasonSubTab(sub);
    },
    [clearCompletedLiveGame],
  );

  const goToClubhouse = useCallback(
    (
      sub: ClubhouseSubView,
      teamId?: string,
      rosterTab?: 'PLB' | 'MINORS',
      backTarget?: 'SEASON' | 'CLUBHOUSE',
      proSection?: 'BATTERS' | 'PITCHERS',
    ) => {
      clearCompletedLiveGame();
      if (teamId) setInspectedTeamId(teamId);
      if (rosterTab) setRosterSubTab(rosterTab);
      if (proSection) setRosterProTab(proSection);
      if (sub === 'ROSTER') {
        setRosterBackTarget(backTarget ?? 'CLUBHOUSE');
      }
      if (sub === 'DAILY_TASKS') {
        setDailyTasksBackTarget(backTarget ?? 'SEASON');
      }
      setMainTab('CLUBHOUSE');
      setClubhouseSubView(sub);
    },
    [clearCompletedLiveGame],
  );

  const goToLeague = useCallback(
    (sub: LeagueSubTab) => {
      clearCompletedLiveGame();
      setMainTab('LEAGUE');
      setLeagueSubTab(sub);
    },
    [clearCompletedLiveGame],
  );

  const goToFrontOffice = useCallback(
    (sub: FrontOfficeSubTab) => {
      clearCompletedLiveGame();
      setMainTab('CLUBHOUSE');
      setClubhouseSubView(sub);
    },
    [clearCompletedLiveGame],
  );

  const goToHistory = useCallback(
    (sub: HistorySubTab) => {
      clearCompletedLiveGame();
      setMainTab('HISTORY');
      setHistorySubTab(sub);
    },
    [clearCompletedLiveGame],
  );

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      assetsReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = Math.min(initialLevel, TOTAL_LEVELS);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  // Load Google Athletic Display, UI & Monospace Fonts + Dark Theme Base Styles non-blockingly
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const fontId = 'diamond-ledger-fonts-v2';
    if (!document.getElementById(fontId)) {
      const link = document.createElement('link');
      link.id = fontId;
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap';
      document.head.appendChild(link);
    }
    const styleId = 'diamond-ledger-dark-chrome';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        html, body, #root {
          background-color: #0A1118;
          color: #F3F7FB;
          color-scheme: dark;
          overflow-x: hidden;
          max-width: 100%;
          min-height: 100dvh;
        }
        select option { background-color: #121C27; color: #F3F7FB; }
      `;
      document.head.appendChild(style);
    }
  }, []);

  // Ambient Ballpark Crowd Murmur lifecycle (runs throughout Game Day so walk-off & final-out cheers settle seamlessly into stadium murmur; fades out on exit/mute)
  const isLiveGameDayActive =
    viewMode === 'DASHBOARD' &&
    mainTab === 'SEASON' &&
    seasonSubTab === 'GAMEDAY' &&
    Boolean(liveGame);

  useEffect(() => {
    if (isLiveGameDayActive && !sfxMuted) {
      gameAudio.startBallparkAmbience();
    } else {
      gameAudio.stopBallparkAmbience();
    }
    return () => {
      gameAudio.stopBallparkAmbience();
    };
  }, [isLiveGameDayActive, sfxMuted]);

  // Startup best-effort persistent storage request + idempotent localStorage -> IndexedDB migration
  // + asynchronous IndexedDB slot health verification (non-blocking).
  useEffect(() => {
    let cancelled = false;
    void requestPersistentBrowserStorage();
    if (!USE_INDEXEDDB_PRIMARY) return;

    void (async () => {
      try {
        const migration = await migrateLocalStorageSlotsToIndexedDBAsync();
        if (cancelled) return;
        setSlotIndex(migration.updatedIndex);
        const health = await verifyIndexedDBSlotsHealthAsync(
          migration.updatedIndex,
        );
        if (cancelled) return;
        setCorruptedSlots(health.corruptedSlots);
      } catch {
        // Non-blocking startup check never interrupts UI
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Centralized Safe Async Save Helper with Explicit Feedback & Storage-Error Alerting
  const persistSeasonToActiveSlot = useCallback(
    async (
      targetSeason: SeasonState,
      options: {
        toastMode: 'auto' | 'manual' | 'silent';
        reason?: string;
        slotIdOverride?: SaveSlotId;
        saveNameOverride?: string;
      },
    ) => {
      const slotId = options.slotIdOverride ?? activeSlotIdRef.current;
      if (slotId === null) return null;
      const saveName = options.saveNameOverride ?? activeSaveNameRef.current;
      // Mark as queued immediately so the reactive autosave effect does not duplicate this write
      lastSavedSeasonRef.current = targetSeason;
      const res = await saveSeasonToSlotAsync(slotId, targetSeason, saveName);
      setSlotIndex(res.index);
      if (res.ok) {
        setCorruptedSlots((prev) =>
          prev[slotId] ? {...prev, [slotId]: false} : prev,
        );
        if (res.savedAt && activeSlotIdRef.current === slotId) {
          setLastSavedAtMs(res.savedAt);
        }
        if (res.usedLocalFallback && res.noticeMessage) {
          showStatusToast(res.noticeMessage, 'info');
          if (options.toastMode === 'manual') {
            gameAudio.playConfirmSelect();
          }
        } else if (options.toastMode === 'manual') {
          showStatusToast(
            `Franchise Saved • ${formatClockTime(res.savedAt)}`,
            'success',
          );
          gameAudio.playConfirmSelect();
        } else if (options.toastMode === 'auto') {
          showStatusToast(
            options.reason ? `Auto-saved • ${options.reason}` : 'Auto-saved',
            'success',
          );
        }
      } else {
        showStatusToast(
          res.errorMessage ??
            'Browser storage is full! Export a JSON backup or delete an unused save slot.',
          'error',
        );
        gameAudio.playErrorBuzz();
      }
      return res;
    },
    [showStatusToast],
  );

  // Reactive Auto-Save Safety Net for all roster, contract, draft, dilemma & lineup updates
  useEffect(() => {
    if (viewMode !== 'DASHBOARD' || !season || activeSlotId === null) return;
    if (lastSavedSeasonRef.current === season) return;
    lastSavedSeasonRef.current = season;
    const targetSlot = activeSlotId;
    void saveSeasonToSlotAsync(targetSlot, season, activeSaveName).then(
      (res) => {
        setSlotIndex(res.index);
        if (res.ok) {
          setCorruptedSlots((prev) =>
            prev[targetSlot] ? {...prev, [targetSlot]: false} : prev,
          );
          if (res.savedAt && activeSlotIdRef.current === targetSlot) {
            setLastSavedAtMs(res.savedAt);
          }
          if (res.usedLocalFallback && res.noticeMessage) {
            showStatusToast(res.noticeMessage, 'info');
          }
        } else {
          showStatusToast(
            res.errorMessage ??
              'Browser storage is full! Export a JSON backup or delete an unused save slot.',
            'error',
          );
        }
      },
    );
  }, [viewMode, season, activeSlotId, activeSaveName, showStatusToast]);

  const showIntroBriefing = Boolean(
    viewMode === 'DASHBOARD' && season && season.introBriefingSeen === false,
  );
  const activeDilemma =
    viewMode === 'DASHBOARD' && !showIntroBriefing
      ? (season?.dilemmaState?.activeDilemma ?? null)
      : null;
  const lastDilemmaResolution =
    viewMode === 'DASHBOARD' && !showIntroBriefing
      ? (season?.dilemmaState?.lastResolution ?? null)
      : null;
  const hasDilemmaModalOpen = Boolean(activeDilemma || lastDilemmaResolution);

  // Strict single-modal priority: Briefing -> Dilemma -> Insider Interview -> Urgent Trade Offer
  const activeInterview = useMemo(() => {
    if (viewMode !== 'DASHBOARD' || showIntroBriefing || hasDilemmaModalOpen) {
      return null;
    }
    const id = season?.leagueWire?.activeInterviewId;
    if (!id) return null;
    return season?.leagueWire?.interviews.find((i) => i.id === id) ?? null;
  }, [viewMode, showIntroBriefing, hasDilemmaModalOpen, season]);

  const activeUrgentOffer = useMemo(() => {
    if (
      viewMode !== 'DASHBOARD' ||
      showIntroBriefing ||
      hasDilemmaModalOpen ||
      activeInterview
    ) {
      return null;
    }
    const id = season?.leagueWire?.activeUrgentOfferId;
    if (!id) return null;
    const found =
      season?.leagueWire?.incomingOffers.find((o) => o.id === id) ?? null;
    return found && found.status !== 'EXPIRED' ? found : null;
  }, [
    viewMode,
    showIntroBriefing,
    hasDilemmaModalOpen,
    activeInterview,
    season,
  ]);

  const inspectedInterview = useMemo(() => {
    if (viewMode !== 'DASHBOARD' || !inspectedInterviewId) return null;
    return (
      season?.leagueWire?.interviews.find(
        (i) => i.id === inspectedInterviewId,
      ) ?? null
    );
  }, [viewMode, inspectedInterviewId, season]);

  const modalInterview = inspectedInterview ?? activeInterview;

  const hasUrgentWireModalOpen = Boolean(
    modalInterview || activeUrgentOffer,
  );

  const pendingScoutingAlert = useMemo(
    () => (viewMode === 'DASHBOARD' ? getPendingScoutingReadyAlert(season) : null),
    [viewMode, season],
  );

  const isMainSeasonViewNow = Boolean(
    viewMode === 'DASHBOARD' &&
      mainTab === 'SEASON' &&
      (seasonSubTab === 'CLUBHOUSE' ||
        (seasonSubTab === 'POSTSEASON' && !season?.postseason)),
  );

  const showScoutingReadyModal = Boolean(
    isMainSeasonViewNow &&
      pendingScoutingAlert &&
      !showIntroBriefing &&
      !hasDilemmaModalOpen &&
      !hasUrgentWireModalOpen &&
      !isEventsInboxOpen &&
      !isFinaleOpen &&
      !isGMOffersModalOpen &&
      !isAllStarModalOpen &&
      !isClubSwitcherOpen &&
      !isHowToPlayOpen &&
      !isDraftEmbargoOpen &&
      !openBoxScoreGame &&
      !negotiationTarget &&
      !rosterSwapTarget &&
      !inspectedPlayer &&
      !completedTradeGrade &&
      !tradeCompareOffer &&
      !inspectedStaff &&
      !backupModalState,
  );

  const handleAcknowledgeScoutingAlert = useCallback(
    (openDraftRoom: boolean) => {
      const current = seasonRef.current;
      const alert = getPendingScoutingReadyAlert(current);
      if (current && alert) {
        const draft = cloneSeason(current);
        acknowledgeScoutingAlertKey(draft, alert.key);
        setSeason(draft);
        persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
      }
      if (openDraftRoom) {
        gameAudio.playConfirmSelect();
        goToFrontOffice('DRAFT');
      } else {
        gameAudio.playCrispClick();
      }
    },
    [goToFrontOffice, persistSeasonToActiveSlot],
  );

  const handleMarkStaffInsightRead = useCallback((insightId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    if (markStaffInsightRead(draft, insightId)) {
      setSeason(draft);
      gameAudio.playCrispClick();
    }
  }, []);

  const handleDismissStaffInsight = useCallback((insightId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    if (dismissStaffInsight(draft, insightId)) {
      setSeason(draft);
      gameAudio.playCrispClick();
    }
  }, []);

  const handleDismissInjuryReturn = useCallback((noticeId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    if (dismissInjuryReturnNotification(draft, noticeId)) {
      setSeason(draft);
      gameAudio.playCrispClick();
    }
  }, []);

  const handleDismissExpiringContracts = useCallback((noticeId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    if (dismissExpiringContractsNotification(draft, noticeId)) {
      setSeason(draft);
      gameAudio.playCrispClick();
    }
  }, []);

  const handleToggleWeeklyDevReportRead = useCallback((reportId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    if (toggleWeeklyDevReportRead(draft, reportId)) {
      setSeason(draft);
      gameAudio.playCrispClick();
    }
  }, []);

  const handleDismissWeeklyDevReport = useCallback((reportId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    if (dismissWeeklyDevReport(draft, reportId)) {
      setSeason(draft);
      gameAudio.playCrispClick();
    }
  }, []);

  const handleOpenLeagueWire = useCallback(
    (filter: LeagueWireFilter = 'INBOX', openPowerRankings = false) => {
      gameAudio.playCrispClick();
      setLeagueWireInitialFilter(filter);
      setLeagueWireOpenPR(openPowerRankings);
      setIsEventsInboxOpen(true);
    },
    [],
  );

  const handleDismissIntroBriefing = useCallback(() => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    draft.introBriefingSeen = true;
    setSeason(draft);
    gameAudio.playConfirmSelect();
  }, []);

  const handleSelectDilemmaChoice = useCallback((choiceKey: 'A' | 'B' | 'C') => {
    const current = seasonRef.current;
    if (!current || !current.dilemmaState?.activeDilemma) return;
    const draft = cloneSeason(current);
    const resolved = resolveActiveDilemma(draft, choiceKey);
    if (resolved) {
      setSeason(draft);
      if (resolved.reputationShifted) {
        gameAudio.playLevelUpStinger();
      } else {
        gameAudio.playConfirmSelect();
      }
    }
  }, []);

  const handleContinueAfterDilemma = useCallback(() => {
    const current = seasonRef.current;
    if (!current || !current.dilemmaState?.lastResolution) return;
    const draft = cloneSeason(current);
    clearLastDilemmaResolution(draft);
    setSeason(draft);
    gameAudio.playCrispClick();
  }, []);

  // Android TV / host Back key handshake
  useEffect(() => {
    const anyModal =
      showIntroBriefing ||
      hasDilemmaModalOpen ||
      hasUrgentWireModalOpen ||
      showScoutingReadyModal ||
      Boolean(openBoxScoreGame) ||
      Boolean(negotiationTarget) ||
      Boolean(rosterSwapTarget) ||
      Boolean(inspectedPlayer) ||
      Boolean(completedTradeGrade) ||
      Boolean(tradeCompareOffer) ||
      Boolean(inspectedInterviewId) ||
      Boolean(inspectedStaff) ||
      isAllStarModalOpen ||
      isClubSwitcherOpen ||
      isGameMenuOpen ||
      isHowToPlayOpen ||
      isFinaleOpen ||
      isGMOffersModalOpen ||
      isEventsInboxOpen ||
      isDraftEmbargoOpen ||
      Boolean(backupModalState);
    const isOnDefaultHome =
      mainTab === 'SEASON' && seasonSubTab === 'CLUBHOUSE';
    const canHandleBackKey =
      viewMode === 'DASHBOARD' || anyModal || !isOnDefaultHome;
    (window as CustomWindow).canHandleBackKey = canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [
    viewMode,
    showIntroBriefing,
    hasDilemmaModalOpen,
    hasUrgentWireModalOpen,
    showScoutingReadyModal,
    openBoxScoreGame,
    negotiationTarget,
    rosterSwapTarget,
    inspectedPlayer,
    completedTradeGrade,
    tradeCompareOffer,
    inspectedInterviewId,
    inspectedStaff,
    isAllStarModalOpen,
    isClubSwitcherOpen,
    isGameMenuOpen,
    isHowToPlayOpen,
    isFinaleOpen,
    isGMOffersModalOpen,
    isEventsInboxOpen,
    isDraftEmbargoOpen,
    backupModalState,
    mainTab,
    seasonSubTab,
  ]);

  // Auto-close Draft Class Embargo full-screen overlay whenever navigating away from Draft
  useEffect(() => {
    if (
      !(mainTab === 'CLUBHOUSE' && clubhouseSubView === 'DRAFT') &&
      isDraftEmbargoOpen
    ) {
      setIsDraftEmbargoOpen(false);
    }
  }, [mainTab, clubhouseSubView, isDraftEmbargoOpen]);

  // --- RUN CONTROL, 5-SLOT SAVE/LOAD & PLAYGROUND LIFECYCLE ---
  const clearAllModals = useCallback(() => {
    setOpenBoxScoreGame(null);
    setNegotiationTarget(null);
    setRosterSwapTarget(null);
    setInspectedPlayer(null);
    setCompletedTradeGrade(null);
    setTradeCompareOffer(null);
    setInspectedInterviewId(null);
    setInspectedStaff(null);
    setLastStaffUpgradeFeedback(null);
    setIsAllStarModalOpen(false);
    setIsClubSwitcherOpen(false);
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setIsFinaleOpen(false);
    setIsGMOffersModalOpen(false);
    setIsEventsInboxOpen(false);
    setIsDraftEmbargoOpen(false);
    setBackupModalState(null);
  }, []);

  const startRun = useCallback(
    (
      level: number,
      score: number,
      clubId?: string,
      targetSlotId?: SaveSlotId,
      targetSaveName?: string,
    ) => {
      levelStartScoreRef.current = score;
      prevLevelRef.current = level;
      runWonRef.current = false;

      const slotId: SaveSlotId = targetSlotId ?? activeSlotIdRef.current ?? 1;
      const chosenClubId =
        clubId ?? seasonRef.current?.userTeamId ?? DEFAULT_CLUB_ID;
      const fresh = createNewSeason(chosenClubId);
      markLoginBonusAvailable(fresh);
      ensureWeeklyTasks(fresh);
      ensureSeasonTasks(fresh);
      const club = fresh.teams[fresh.userTeamId];
      const fallbackName = club
        ? defaultSaveNameForClub(club.city, club.mascot)
        : `Franchise Slot ${slotId}`;
      const finalSaveName = sanitizeSaveName(
        targetSaveName ?? activeSaveNameRef.current,
        fallbackName,
      );

      lastSavedSeasonRef.current = fresh;
      setActiveSlotId(slotId);
      setActiveSaveName(finalSaveName);
      void saveSeasonToSlotAsync(slotId, fresh, finalSaveName).then((saved) => {
        setSlotIndex(saved.index);
        if (saved.ok) {
          setCorruptedSlots((prev) =>
            prev[slotId] ? {...prev, [slotId]: false} : prev,
          );
          if (activeSlotIdRef.current === slotId) {
            if (saved.savedAt) setLastSavedAtMs(saved.savedAt);
            if (saved.meta?.saveName) setActiveSaveName(saved.meta.saveName);
          }
          if (saved.usedLocalFallback && saved.noticeMessage) {
            showStatusToast(saved.noticeMessage, 'info');
          }
        } else {
          showStatusToast(
            saved.errorMessage ??
              'Browser storage is full! Export a JSON backup or delete an unused save slot.',
            'error',
          );
        }
      });
      setLoadErrorSlot(null);
      setSeason(fresh);
      setSelectedDayIndex(0);
      setInspectedTeamId(fresh.userTeamId);
      setLiveGame(null);
      setAutoPlay(false);
      setMainTab('SEASON');
      setSeasonSubTab('CLUBHOUSE');
      setClubhouseSubView('HUB');
      setLeagueSubTab('STANDINGS');
      setRosterSubTab('PLB');
      setRosterBackTarget('CLUBHOUSE');
      setCompareSlotAId(null);
      setCompareSlotBId(null);
      clearAllModals();
      setViewMode('DASHBOARD');
      setGameState({
        status: 'PLAYING',
        level: 1,
        score: 0,
      });

      if (sdk) {
        sdk.startGame();
      }
      gameAudio.playConfirmSelect();
    },
    [sdk, clearAllModals, showStatusToast],
  );

  const openLoadedFranchiseInDashboard = useCallback(
    (
      slotId: SaveSlotId,
      loaded: SeasonState,
      resolvedName: string,
      opts: {
        migrated: boolean;
        source: 'load' | 'import';
        savedAtMs?: number | null;
        fallbackNotice?: string;
      },
    ) => {
      const nextLevel = Math.min(getSeasonLevel(loaded), TOTAL_LEVELS);
      levelStartScoreRef.current = loaded.ledgerScore;
      prevLevelRef.current = nextLevel;
      const isWon =
        loaded.phase === 'COMPLETED' &&
        loaded.postseason?.championTeamId === loaded.userTeamId;
      runWonRef.current = isWon;

      const prevDayKey = loaded.trainingPoints?.daily?.dayKey ?? null;
      const prevWeekKey = loaded.trainingPoints?.weekly?.key ?? null;
      const prevSeasonKey = loaded.trainingPoints?.season?.key ?? null;
      const prevBalance = loaded.trainingPoints?.balance ?? null;
      const prevTaskCount = loaded.trainingPoints?.daily?.tasks?.length ?? 0;
      const prevWeeklyCount = loaded.trainingPoints?.weekly?.tasks?.length ?? 0;
      const prevSeasonCount = loaded.trainingPoints?.season?.tasks?.length ?? 0;
      const loginMarked = markLoginBonusAvailable(loaded);
      ensureWeeklyTasks(loaded);
      ensureSeasonTasks(loaded);
      const tpChanged =
        loginMarked ||
        loaded.trainingPoints?.daily?.dayKey !== prevDayKey ||
        loaded.trainingPoints?.weekly?.key !== prevWeekKey ||
        loaded.trainingPoints?.season?.key !== prevSeasonKey ||
        loaded.trainingPoints?.balance !== prevBalance ||
        (loaded.trainingPoints?.daily?.tasks?.length ?? 0) !== prevTaskCount ||
        (loaded.trainingPoints?.weekly?.tasks?.length ?? 0) !== prevWeeklyCount ||
        (loaded.trainingPoints?.season?.tasks?.length ?? 0) !== prevSeasonCount;

      lastSavedSeasonRef.current = loaded;
      setLoadErrorSlot(null);
      setActiveSlotId(slotId);
      setActiveSaveName(resolvedName);
      let resolvedSavedAtMs = opts.savedAtMs ?? null;
      if (resolvedSavedAtMs) {
        setLastSavedAtMs(resolvedSavedAtMs);
      }
      if (tpChanged) {
        void saveSeasonToSlotAsync(slotId, loaded, resolvedName).then(
          (saved) => {
            setSlotIndex(saved.index);
            if (saved.ok && saved.savedAt && activeSlotIdRef.current === slotId) {
              setLastSavedAtMs(saved.savedAt);
            }
          },
        );
      }
      setSeason(loaded);
      setSelectedDayIndex(loaded.currentDayIndex);
      setInspectedTeamId(loaded.userTeamId);
      setLiveGame(null);
      setAutoPlay(false);
      setMainTab('SEASON');
      setSeasonSubTab('CLUBHOUSE');
      setClubhouseSubView('HUB');
      if (!isMvpPanelUnlocked(loaded)) {
        setLeagueSubTab('STANDINGS');
      }
      setRosterSubTab('PLB');
      setRosterBackTarget('CLUBHOUSE');
      setCompareSlotAId(null);
      setCompareSlotBId(null);
      clearAllModals();

      if (loaded.phase === 'COMPLETED') {
        setIsFinaleOpen(true);
      }

      setViewMode('DASHBOARD');
      setGameState({
        status:
          loaded.phase === 'COMPLETED'
            ? isWon
              ? 'VICTORY'
              : 'GAME_OVER'
            : 'PLAYING',
        level: nextLevel,
        score: loaded.ledgerScore,
      });

      if (sdk) {
        sdk.startGame();
      }
      gameAudio.playConfirmSelect();

      if (opts.fallbackNotice) {
        showStatusToast(opts.fallbackNotice, 'info');
      } else if (opts.source === 'import') {
        showStatusToast(
          opts.migrated
            ? `Imported ${resolvedName} (updated older save format)`
            : `Imported & loaded ${resolvedName}`,
          'success',
        );
      } else {
        showStatusToast(
          opts.migrated
            ? `Loaded ${resolvedName} (updated older save format)`
            : `Loaded ${resolvedName}`,
          'info',
        );
      }
    },
    [sdk, clearAllModals, showStatusToast],
  );

  const handleContinueSlot = useCallback(
    async (slotId: SaveSlotId) => {
      if (isLoadingSlotRef.current) return;
      isLoadingSlotRef.current = true;
      try {
        const result = await loadSeasonSlotSafeAsync(slotId);
        if (!result.ok || !result.season) {
          setLoadErrorSlot(slotId);
          if (result.corrupted) {
            setCorruptedSlots((prev) => ({...prev, [slotId]: true}));
          }
          showStatusToast(
            result.errorMessage ??
              `Slot #${slotId} could not be loaded from browser storage.`,
            'error',
          );
          gameAudio.playErrorBuzz();
          return;
        }

        const loaded = result.season;
        const meta = slotIndexRef.current[slotId];
        const club = loaded.teams[loaded.userTeamId];
        const resolvedName = sanitizeSaveName(
          meta?.saveName ?? '',
          club
            ? defaultSaveNameForClub(club.city, club.mascot)
            : `Franchise Slot ${slotId}`,
        );

        let savedAtMs: number | null = meta?.lastSavedAt
          ? Date.parse(meta.lastSavedAt)
          : null;
        if (savedAtMs !== null && Number.isNaN(savedAtMs)) savedAtMs = null;

        let fallbackNotice = result.restoredFromLocalFallback
          ? result.noticeMessage ??
            'Restored backup copy from local storage — primary IndexedDB copy was unavailable.'
          : undefined;

        if (result.migrated) {
          markLoginBonusAvailable(loaded);
          const upgradeSave = await saveSeasonToSlotAsync(
            slotId,
            loaded,
            resolvedName,
          );
          setSlotIndex(upgradeSave.index);
          if (upgradeSave.ok && upgradeSave.savedAt) {
            savedAtMs = upgradeSave.savedAt;
          }
          if (!fallbackNotice && upgradeSave.usedLocalFallback && upgradeSave.noticeMessage) {
            fallbackNotice = upgradeSave.noticeMessage;
          }
        }

        openLoadedFranchiseInDashboard(slotId, loaded, resolvedName, {
          migrated: result.migrated,
          source: 'load',
          savedAtMs,
          fallbackNotice,
        });
      } finally {
        isLoadingSlotRef.current = false;
      }
    },
    [openLoadedFranchiseInDashboard, showStatusToast],
  );

  const handleLaunchNewSeasonInSlot = useCallback(
    (slotId: SaveSlotId, clubId: string, saveName: string) => {
      startRun(1, 0, clubId, slotId, saveName);
    },
    [startRun],
  );

  const handleRenameSlotOnSelector = useCallback(
    (slotId: SaveSlotId, newName: string) => {
      const updatedIndex = renameSaveSlot(slotId, newName);
      setSlotIndex(updatedIndex);
      if (activeSlotIdRef.current === slotId && updatedIndex[slotId]) {
        setActiveSaveName(updatedIndex[slotId]!.saveName);
      }
      gameAudio.playConfirmSelect();
    },
    [],
  );

  const handleDeleteSlotOnSelector = useCallback(
    async (slotId: SaveSlotId) => {
      const updatedIndex = await deleteSaveSlotAsync(slotId);
      setSlotIndex(updatedIndex);
      setCorruptedSlots((prev) => ({...prev, [slotId]: false}));
      if (activeSlotIdRef.current === slotId) {
        setActiveSlotId(null);
        setActiveSaveName('');
        setSeason(null);
        setLastSavedAtMs(null);
      }
      setLoadErrorSlot((prev) => (prev === slotId ? null : prev));
      showStatusToast(`Cleared Save Slot #${slotId}`, 'info');
      gameAudio.playFootstepWood();
    },
    [showStatusToast],
  );

  const handleManualSaveFranchise = useCallback(() => {
    const currentSeason = seasonRef.current;
    if (!currentSeason || activeSlotIdRef.current === null) {
      showStatusToast('No active franchise to save.', 'error');
      gameAudio.playErrorBuzz();
      return;
    }
    persistSeasonToActiveSlot(currentSeason, {toastMode: 'manual'});
  }, [persistSeasonToActiveSlot, showStatusToast]);

  const handleOpenSaveBackupFromDashboard = useCallback(
    (initialTab: 'EXPORT' | 'IMPORT' = 'EXPORT') => {
      gameAudio.playCrispClick();
      setIsGameMenuOpen(false);
      setBackupModalState({
        initialTab,
        exportSeason: seasonRef.current,
        exportSaveName: activeSaveNameRef.current,
        exportSlotId: activeSlotIdRef.current,
        defaultImportSlotId: activeSlotIdRef.current ?? undefined,
      });
    },
    [],
  );

  const handleOpenImportFromSelector = useCallback(
    (preferredSlotId?: SaveSlotId) => {
      setBackupModalState({
        initialTab: 'IMPORT',
        exportSeason: null,
        exportSaveName: '',
        exportSlotId: null,
        defaultImportSlotId: preferredSlotId,
      });
    },
    [],
  );

  const handleExportSlotFromSelector = useCallback(
    async (slotId: SaveSlotId) => {
      const loaded = await loadSeasonSlotSafeAsync(slotId);
      if (!loaded.ok || !loaded.season) {
        if (loaded.corrupted) {
          setCorruptedSlots((prev) => ({...prev, [slotId]: true}));
        }
        showStatusToast(
          loaded.errorMessage ?? `Slot #${slotId} could not be read for export.`,
          'error',
        );
        gameAudio.playErrorBuzz();
        return;
      }
      if (loaded.restoredFromLocalFallback && loaded.noticeMessage) {
        showStatusToast(loaded.noticeMessage, 'info');
      }
      const meta = slotIndexRef.current[slotId];
      const club = loaded.season.teams[loaded.season.userTeamId];
      const name = sanitizeSaveName(
        meta?.saveName ?? '',
        club
          ? defaultSaveNameForClub(club.city, club.mascot)
          : `Franchise Slot ${slotId}`,
      );
      setBackupModalState({
        initialTab: 'EXPORT',
        exportSeason: loaded.season,
        exportSaveName: name,
        exportSlotId: slotId,
        defaultImportSlotId: slotId,
      });
    },
    [showStatusToast],
  );

  const handleImportBackupComplete = useCallback(
    async (payload: {
      slotId: SaveSlotId;
      season: SeasonState;
      saveName: string;
      migrated: boolean;
    }): Promise<{ok: boolean; errorMessage?: string}> => {
      const saved = await saveSeasonToSlotAsync(
        payload.slotId,
        payload.season,
        payload.saveName,
      );
      if (!saved.ok) {
        const errMsg =
          saved.errorMessage ??
          'Browser storage is full! Export a JSON backup or delete an unused save slot.';
        showStatusToast(errMsg, 'error');
        return {ok: false, errorMessage: errMsg};
      }

      setSlotIndex(saved.index);
      setCorruptedSlots((prev) => ({...prev, [payload.slotId]: false}));
      const resolvedSaveName = saved.meta?.saveName ?? payload.saveName;
      // Preserve legacy quick-slot mirror ONLY when USE_INDEXEDDB_PRIMARY is disabled
      if (!USE_INDEXEDDB_PRIMARY) {
        void saveSlotToIndexedDB(
          payload.slotId,
          payload.season,
          resolvedSaveName,
        );
      }
      openLoadedFranchiseInDashboard(
        payload.slotId,
        payload.season,
        resolvedSaveName,
        {
          migrated: payload.migrated,
          source: 'import',
          savedAtMs: saved.savedAt ?? Date.now(),
          fallbackNotice:
            saved.usedLocalFallback && saved.noticeMessage
              ? saved.noticeMessage
              : undefined,
        },
      );
      return {ok: true};
    },
    [openLoadedFranchiseInDashboard, showStatusToast],
  );

  const handleLoadFromBrowserSlot = useCallback(
    (payload: {
      slotId: SaveSlotId;
      season: SeasonState;
      saveName: string;
      migrated: boolean;
      backend: 'indexeddb' | 'localstorage';
      updatedAt?: string;
    }) => {
      const parsedMs = payload.updatedAt ? Date.parse(payload.updatedAt) : NaN;
      openLoadedFranchiseInDashboard(
        payload.slotId,
        payload.season,
        payload.saveName,
        {
          migrated: payload.migrated,
          source: 'load',
          savedAtMs: Number.isFinite(parsedMs) ? parsedMs : Date.now(),
        },
      );
    },
    [openLoadedFranchiseInDashboard],
  );

  const handleSavedToBrowserSlot = useCallback(
    (payload: {
      slotId: SaveSlotId;
      saveName: string;
      backend: 'indexeddb' | 'localstorage';
      localIndex?: SaveSlotIndex;
      updatedAt: string;
    }) => {
      if (payload.localIndex) {
        setSlotIndex(payload.localIndex);
        setCorruptedSlots((prev) =>
          prev[payload.slotId] ? {...prev, [payload.slotId]: false} : prev,
        );
      }
      const parsedMs = Date.parse(payload.updatedAt);
      if (Number.isFinite(parsedMs)) {
        setLastSavedAtMs(parsedMs);
      }
      if (activeSlotIdRef.current === payload.slotId) {
        setActiveSaveName(payload.saveName);
        if (seasonRef.current) {
          lastSavedSeasonRef.current = seasonRef.current;
        }
      }
    },
    [],
  );

  const handleReturnToSeasonSelector = useCallback(async () => {
    const currentSeason = seasonRef.current;
    const currentSlot = activeSlotIdRef.current;
    let indexForHealth: SaveSlotIndex;
    if (currentSeason && currentSlot !== null) {
      lastSavedSeasonRef.current = currentSeason;
      const saved = await saveSeasonToSlotAsync(
        currentSlot,
        currentSeason,
        activeSaveNameRef.current,
      );
      indexForHealth = saved.index;
      setSlotIndex(saved.index);
      if (saved.ok && saved.savedAt) {
        setLastSavedAtMs(saved.savedAt);
        if (saved.usedLocalFallback && saved.noticeMessage) {
          showStatusToast(saved.noticeMessage, 'info');
        }
      } else if (!saved.ok) {
        showStatusToast(
          saved.errorMessage ??
            'Browser storage is full! Export a JSON backup or delete an unused save slot.',
          'error',
        );
      }
      setCorruptedSlots(inspectSaveSlotHealth(saved.index));
    } else {
      const refreshed = loadSaveSlotIndexWithHealth();
      indexForHealth = refreshed.index;
      setSlotIndex(refreshed.index);
      setCorruptedSlots(refreshed.corruptedSlots);
    }
    setAutoPlay(false);
    setLiveGame(null);
    clearAllModals();
    setViewMode('SELECTOR');
    setGameState((prev) => ({
      ...prev,
      status: 'START',
    }));
    gameAudio.playCrispClick();

    if (USE_INDEXEDDB_PRIMARY) {
      void verifyIndexedDBSlotsHealthAsync(indexForHealth).then((health) => {
        setCorruptedSlots(health.corruptedSlots);
      });
    }
  }, [clearAllModals, showStatusToast]);

  const initGame = useCallback(() => {
    const latest = findMostRecentSavedSlot(slotIndexRef.current);
    if (latest) {
      void handleContinueSlot(latest.slotId);
      return;
    }
    if (persistenceEnabled && !runWonRef.current) {
      startRun(
        gameStateRef.current.level,
        levelStartScoreRef.current,
        DEFAULT_CLUB_ID,
        1,
      );
    } else {
      startRun(1, 0, DEFAULT_CLUB_ID, 1);
    }
  }, [startRun, handleContinueSlot, persistenceEnabled]);

  const resetGame = useCallback(() => {
    startRun(1, 0);
  }, [startRun]);

  usePlaygroundGameLifecycle(gameState, sdk);

  // --- SIMULATION & LIVE GAME COMMIT HELPERS ---
  const syncGameStateFromSeason = useCallback(
    (
      next: SeasonState,
      meta: {
        userWon?: boolean | null;
        enteredPostseason?: boolean;
        roundAdvanced?: boolean;
        seriesWonByUser?: boolean;
        userEliminated?: boolean;
        userChampion?: boolean;
        reachedProspectRelease?: boolean;
        scoutingReadyAlert?: boolean;
        reachedDraft?: boolean;
        draftAutoCompleted?: boolean;
        reachedAllStar?: boolean;
        allStarSimulated?: boolean;
        triggeredDilemma?: unknown;
        triggeredIncomingOfferId?: string | null;
        triggeredInterviewId?: string | null;
      },
    ) => {
      const nextLevel = Math.min(getSeasonLevel(next), TOTAL_LEVELS);
      if (next.phase === 'COMPLETED') {
        const wonTitle =
          next.postseason?.championTeamId === next.userTeamId ||
          Boolean(meta.userChampion);
        setGameState({
          status: wonTitle ? 'VICTORY' : 'GAME_OVER',
          level: nextLevel,
          score: next.ledgerScore,
        });
        setIsFinaleOpen(true);
        if (wonTitle) {
          gameAudio.playVictoryFanfare();
        } else {
          gameAudio.playDefeatMotif();
        }
      } else {
        setGameState((prev) => ({
          ...prev,
          status: 'PLAYING',
          level: nextLevel,
          score: next.ledgerScore,
        }));
        if (
          meta.enteredPostseason ||
          meta.roundAdvanced ||
          meta.seriesWonByUser ||
          meta.allStarSimulated ||
          meta.draftAutoCompleted
        ) {
          gameAudio.playLevelUpStinger();
        } else if (
          meta.triggeredDilemma ||
          next.dilemmaState?.activeDilemma ||
          meta.triggeredIncomingOfferId ||
          meta.triggeredInterviewId ||
          next.leagueWire?.activeUrgentOfferId ||
          next.leagueWire?.activeInterviewId ||
          meta.reachedAllStar ||
          meta.reachedDraft ||
          meta.reachedProspectRelease ||
          meta.scoutingReadyAlert
        ) {
          gameAudio.playPowerupChime();
        } else if (meta.userWon === true) {
          gameAudio.playCoinPickup();
        } else if (meta.userWon === false) {
          gameAudio.playFootstepWood();
        } else {
          gameAudio.playCrispClick();
        }
      }
    },
    [],
  );

  const applyLiveGameProgress = useCallback(
    (
      nextLive: LiveGameState,
      playAudioCues = true,
      evaluateBigMoments = true,
    ) => {
      const prevLive = liveGameRef.current;
      const prevPlayCount = prevLive?.playLog.length ?? 0;
      const halfInningChanged = Boolean(
        prevLive &&
          (nextLive.inning !== prevLive.inning ||
            nextLive.isTop !== prevLive.isTop),
      );
      const last = nextLive.playLog[nextLive.playLog.length - 1];

      let triggeredMoment: BigMomentAlert | null = null;
      if (evaluateBigMoments && nextLive.playLog.length > prevPlayCount) {
        const newlyAddedEntries = nextLive.playLog.slice(prevPlayCount);
        triggeredMoment = detectBigMomentFromEntries(
          newlyAddedEntries,
          nextLive,
          triggered10KPitcherIdsRef.current,
          lastBigMomentPhraseIdxRef.current,
        );
      }

      if (triggeredMoment) {
        if (autoPlayRef.current && !nextLive.isComplete) {
          resumeAutoAfterMomentRef.current = true;
          setAutoPlay(false);
        } else {
          resumeAutoAfterMomentRef.current = false;
        }
        activeBigMomentRef.current = triggeredMoment;
        setActiveBigMoment(triggeredMoment);
      }

      const triggerPlaySound = () => {
        if (!playAudioCues || !last) return;
        const code = last.resultCode;
        const reaction = last.crowdReaction;

        // 1. Primary tactile baseball impact / pitch cue (3-layer wooden bat crack scaled by hit quality)
        if (code === 'HR') {
          gameAudio.playBatCrack('home_run');
        } else if (code === '2B' || code === '3B') {
          gameAudio.playBatCrack('extra_base');
        } else if (code === '1B') {
          gameAudio.playBatCrack('solid');
        } else if (
          code === 'OUT' ||
          code === 'FC' ||
          code === 'GIDP' ||
          code === 'SF' ||
          code === 'ERR'
        ) {
          const contactQuality =
            last.batContactQuality ??
            (last.hitZone?.kind === 'lineout' ? 'solid' : 'weak');
          gameAudio.playBatCrack(contactQuality);
          if (code !== 'ERR') {
            gameAudio.playMittPop(0.16);
          }
        } else if (
          code === 'SO' ||
          code === 'BB' ||
          code === 'HBP' ||
          code === 'SB' ||
          code === 'CS'
        ) {
          gameAudio.playMittPop();
        } else if (code === 'SUB') {
          gameAudio.playConfirmSelect();
        } else {
          gameAudio.playMittPop();
        }

        // 1b. Check if an AI/auto home pitching change right before this play drew Manager boos
        const prevCount = prevLive?.playLog.length ?? 0;
        const newlyAddedSubBoo =
          nextLive.playLog
            .slice(prevCount)
            .some(
              (entry) =>
                entry.resultCode === 'SUB' &&
                entry.crowdReaction === 'boo_light',
            );

        // 2. Situational crowd reactions (rebuilt multi-layered cheers & boos, single cue per play)
        let crowdCueFiredThisPlay = false;
        const isMassiveMoment =
          triggeredMoment?.kind === 'WALK_OFF' ||
          triggeredMoment?.kind === 'MILESTONE' ||
          triggeredMoment?.kind === 'GRAND_SLAM' ||
          Boolean(last.isWalkOff);
        const isBigStrikeoutMoment =
          triggeredMoment?.kind === 'TEN_STRIKEOUTS' ||
          triggeredMoment?.kind === 'HIGH_PRESSURE_K';

        if (reaction === 'boo_heavy') {
          gameAudio.playCrowdBoo('heavy', 0.16);
          crowdCueFiredThisPlay = true;
        } else if (reaction === 'boo_light') {
          gameAudio.playCrowdBoo('light', 0.16);
          crowdCueFiredThisPlay = true;
        } else if (newlyAddedSubBoo) {
          gameAudio.playCrowdBoo('light', 0.08);
          crowdCueFiredThisPlay = true;
        } else if (isMassiveMoment) {
          if (code === 'HR') {
            gameAudio.playHomeRunHorn(0.14);
          }
          gameAudio.playCrowdCheer('massive', 0.14);
          crowdCueFiredThisPlay = true;
        } else if (code === 'HR') {
          gameAudio.playHomeRunHorn(0.14);
          gameAudio.playCrowdCheer(
            last.crowdReactionTag ? 'massive' : 'big',
            0.15,
          );
          crowdCueFiredThisPlay = true;
        } else if (reaction === 'cheer_fan_favorite') {
          gameAudio.playCrowdCheer('big', 0.14);
          crowdCueFiredThisPlay = true;
        } else if (isBigStrikeoutMoment) {
          gameAudio.playCrowdCheer('big', 0.14);
          crowdCueFiredThisPlay = true;
        } else if (last.isScoringPlay || code === '2B' || code === '3B') {
          gameAudio.playCrowdCheer('medium', 0.15);
          crowdCueFiredThisPlay = true;
        } else if (code === '1B' && (!last.isTop || nextLive.isAllStar)) {
          gameAudio.playCrowdCheer('light', 0.14);
          crowdCueFiredThisPlay = true;
        } else if (code === 'SO' && (last.isTop || nextLive.isAllStar)) {
          gameAudio.playCrowdCheer('light', 0.14);
          crowdCueFiredThisPlay = true;
        }

        // 3. Inning-break stadium organ riff when a half-inning turns over
        if (halfInningChanged && !nextLive.isComplete) {
          gameAudio.playOrganInningBreak(
            reaction === 'boo_heavy' ? 1.1 : 0.36,
          );
        }

        // 4. Next-batter arrival cue (throttled so two multi-second crowd clips never stack on the same pitch)
        if (!nextLive.isComplete) {
          const nextBatLines = nextLive.isTop
            ? nextLive.awayBatLines
            : nextLive.homeBatLines;
          const nextBatIdx = nextLive.isTop
            ? nextLive.awayBatIdx
            : nextLive.homeBatIdx;
          const nextBatter =
            nextBatLines[nextBatIdx % Math.max(1, nextBatLines.length)];
          const isOppMonsterAtPlate =
            !nextLive.isAllStar &&
            nextLive.userControlsSide !== 'AWAY' &&
            nextLive.isTop &&
            isBatterHavingMonsterGame(nextBatter);
          const isHomeBatterUp = !nextLive.isAllStar && !nextLive.isTop;
          const nextHomeSentiment = nextBatter?.fanSentiment ?? 60;
          const arrivalKey = `${nextLive.gameId}_${nextLive.inning}_${nextLive.isTop ? 'T' : 'B'}_${nextBatIdx}_${nextBatter?.playerId ?? ''}`;

          if (
            !crowdCueFiredThisPlay &&
            isOppMonsterAtPlate &&
            lastMonsterBooKeyRef.current !== arrivalKey
          ) {
            lastMonsterBooKeyRef.current = arrivalKey;
            gameAudio.playCrowdBoo(
              'light',
              halfInningChanged ? 1.75 : 0.62,
            );
          } else if (
            !crowdCueFiredThisPlay &&
            isHomeBatterUp &&
            nextHomeSentiment >= 80 &&
            lastHomeBatterReactionKeyRef.current !== arrivalKey
          ) {
            lastHomeBatterReactionKeyRef.current = arrivalKey;
            gameAudio.playCrowdCheer(
              'medium',
              halfInningChanged ? 1.7 : 0.52,
            );
          } else if (
            !crowdCueFiredThisPlay &&
            isHomeBatterUp &&
            nextHomeSentiment < 30 &&
            lastHomeBatterReactionKeyRef.current !== arrivalKey
          ) {
            lastHomeBatterReactionKeyRef.current = arrivalKey;
            gameAudio.playCrowdBoo(
              'light',
              halfInningChanged ? 1.7 : 0.52,
            );
          } else if (
            !halfInningChanged &&
            reaction !== 'boo_heavy' &&
            reaction !== 'boo_light' &&
            reaction !== 'cheer_fan_favorite' &&
            code !== 'HR' &&
            nextLive.outs === 0
          ) {
            gameAudio.playOrganWalkUp(0.42);
          }
        }
      };

      if (nextLive.isComplete && !nextLive.committed) {
        const current = seasonRef.current;
        if (!current) return;
        setAutoPlay(false);
        triggerPlaySound();
        const draft = cloneSeason(current);
        const res = commitLiveGameToSeason(draft, nextLive, assistOn);
        const committedLive: LiveGameState = {...nextLive, committed: true};
        setLiveGame(committedLive);
        setSeason(draft);
        setSelectedDayIndex(nextLive.dayIndex);
        syncGameStateFromSeason(draft, res);
        persistSeasonToActiveSlot(draft, {
          toastMode: 'auto',
          reason: 'Game Complete',
        });
      } else {
        setLiveGame(nextLive);
        triggerPlaySound();
      }
    },
    [assistOn, syncGameStateFromSeason, persistSeasonToActiveSlot],
  );

  const handleStartScheduledGameDay = useCallback(
    (gameId: string) => {
      if (simBusyRef.current) return;
      const current = seasonRef.current;
      if (!current) return;
      const existingLive = liveGameRef.current;
      if (
        existingLive &&
        !existingLive.isComplete &&
        !existingLive.isAllStar &&
        existingLive.gameId === gameId &&
        existingLive.playLog.length > 0
      ) {
        setIsAllStarModalOpen(false);
        setMainTab('SEASON');
        setSeasonSubTab('GAMEDAY');
        gameAudio.playConfirmSelect();
        return;
      }

      const targetGame = current.games[gameId];
      const involvesUser = Boolean(
        targetGame &&
          (targetGame.awayTeamId === current.userTeamId ||
            targetGame.homeTeamId === current.userTeamId),
      );
      if (involvesUser) {
        const rosterCheck = evaluateProRosterLegality(
          current.teams[current.userTeamId],
        );
        if (!rosterCheck.isLegal) {
          gameAudio.playErrorBuzz();
          showStatusToast(
            `PRO ROSTER LOCK: ${rosterCheck.blockingMessage}`,
            'error',
          );
          return;
        }
        const lock = getUserLineupInjuryLockout(current);
        if (lock.hasInjuryLockout) {
          setSimInjuryLockoutPulse(true);
          gameAudio.playErrorBuzz();
          showLineupToast(
            `INJURY LOCKOUT: Replace ${lock.summaryNames} before Play Game`,
          );
          return;
        }
      }

      const live = createLiveGame(current, {type: 'SCHEDULED', gameId});
      if (!live) return;
      clearBigMomentState(true);
      lastMonsterBooKeyRef.current = '';
      lastHomeBatterReactionKeyRef.current = '';
      setSimInjuryLockoutPulse(false);
      setAutoPlay(false);
      setLiveGame(live);
      setIsAllStarModalOpen(false);
      setMainTab('SEASON');
      setSeasonSubTab('GAMEDAY');
      gameAudio.resume();
      gameAudio.playOrganWalkUp(0.06, true);
    },
    [showLineupToast, clearBigMomentState],
  );

  const handleStartAllStarGameDay = useCallback(() => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current) return;
    const existingLive = liveGameRef.current;
    if (existingLive && !existingLive.isComplete && existingLive.isAllStar) {
      setIsAllStarModalOpen(false);
      setMainTab('SEASON');
      setSeasonSubTab('GAMEDAY');
      gameAudio.playConfirmSelect();
      return;
    }
    const draft = cloneSeason(current);
    if (!draft.allStar?.rostersSelected) {
      selectAllStarRosters(draft);
      setSeason(draft);
    }
    const live = createLiveGame(draft, {type: 'ALL_STAR'});
    if (!live) return;
    clearBigMomentState(true);
    lastMonsterBooKeyRef.current = '';
    lastHomeBatterReactionKeyRef.current = '';
    setAutoPlay(false);
    setLiveGame(live);
    setIsAllStarModalOpen(false);
    setMainTab('SEASON');
    setSeasonSubTab('GAMEDAY');
    gameAudio.resume();
    gameAudio.playOrganInningBreak(0.05);
  }, [clearBigMomentState]);

  const handleDismissBigMoment = useCallback(() => {
    if (!activeBigMomentRef.current) return;
    activeBigMomentRef.current = null;
    setActiveBigMoment(null);
    const shouldResume = resumeAutoAfterMomentRef.current;
    resumeAutoAfterMomentRef.current = false;
    gameAudio.playCrispClick();
    if (
      shouldResume &&
      liveGameRef.current &&
      !liveGameRef.current.isComplete
    ) {
      setAutoPlay(true);
    }
  }, []);

  const handleStepPlay = useCallback(() => {
    if (activeBigMomentRef.current) return;
    const cur = liveGameRef.current;
    if (!cur || cur.isComplete) return;
    const next = stepLiveGamePlay(cur, assistOn);
    applyLiveGameProgress(next, true, true);
  }, [assistOn, applyLiveGameProgress]);

  const handleStepHalfInning = useCallback(() => {
    if (activeBigMomentRef.current) return;
    const cur = liveGameRef.current;
    if (!cur || cur.isComplete) return;
    setAutoPlay(false);
    const next = stepLiveGameHalfInning(cur, assistOn);
    applyLiveGameProgress(next, true, true);
  }, [assistOn, applyLiveGameProgress]);

  const handleFinishLiveGame = useCallback(() => {
    const cur = liveGameRef.current;
    if (!cur || cur.isComplete) return;
    clearBigMomentState(false);
    setAutoPlay(false);
    const next = finishLiveGame(cur, assistOn);
    applyLiveGameProgress(next, false, false);
  }, [assistOn, applyLiveGameProgress, clearBigMomentState]);

  const handlePitchingChange = useCallback(
    (side: 'AWAY' | 'HOME', relieverId: string) => {
      const cur = liveGameRef.current;
      if (!cur || cur.isComplete) return;
      const next = makePitchingChange(cur, side, relieverId);
      setLiveGame(next);
      gameAudio.playConfirmSelect();
      const latestSub = next.playLog[next.playLog.length - 1];
      if (
        latestSub?.resultCode === 'SUB' &&
        latestSub.crowdReaction === 'boo_light'
      ) {
        gameAudio.playCrowdBoo('light', 0.14);
      }
    },
    [],
  );

  // Reset per-game Big Moment state & 10-K pitcher milestones whenever game changes or user leaves Game Day
  const currentLiveGameId = liveGame?.gameId ?? null;
  useEffect(() => {
    clearBigMomentState(true);
  }, [currentLiveGameId, clearBigMomentState]);

  useEffect(() => {
    if (!(mainTab === 'SEASON' && seasonSubTab === 'GAMEDAY')) {
      clearBigMomentState(false);
    }
  }, [mainTab, seasonSubTab, clearBigMomentState]);

  // Auto-play timer for Game Day (reacts immediately to speed changes; paused on Big Moment pop-ups)
  useEffect(() => {
    if (
      !autoPlay ||
      Boolean(activeBigMoment) ||
      !(mainTab === 'SEASON' && seasonSubTab === 'GAMEDAY') ||
      !liveGame ||
      liveGame.isComplete ||
      isGameMenuOpen
    ) {
      return;
    }
    const delayMs = getGameDaySpeedSpec(autoSpeed).delayMs;
    const timer = window.setTimeout(() => {
      handleStepPlay();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [
    autoPlay,
    activeBigMoment,
    autoSpeed,
    mainTab,
    seasonSubTab,
    liveGame,
    isGameMenuOpen,
    handleStepPlay,
  ]);

  // --- CALENDAR / BULK SIMULATION ACTIONS (WITH STRICT INJURY LOCKOUT GUARD) ---
  const triggerSimInjuryLockoutBlock = useCallback(
    (state: SeasonState): boolean => {
      const rosterCheck = evaluateProRosterLegality(
        state.teams[state.userTeamId],
      );
      if (!rosterCheck.isLegal) {
        gameAudio.playErrorBuzz();
        showStatusToast(
          `PRO ROSTER LOCK: ${rosterCheck.blockingMessage}`,
          'error',
        );
        return true;
      }
      if (!hasUserScheduledGameOnDay(state, state.currentDayIndex)) {
        return false;
      }
      const lock = getUserLineupInjuryLockout(state);
      if (!lock.hasInjuryLockout) return false;
      setSimInjuryLockoutPulse(true);
      gameAudio.playErrorBuzz();
      showLineupToast(
        `INJURY LOCKOUT: Replace ${lock.summaryNames} before simulating`,
      );
      return true;
    },
    [showLineupToast, showStatusToast],
  );

  const checkMidSimInjuryPause = useCallback((draft: SeasonState): boolean => {
    if (!hasUserScheduledGameOnDay(draft, draft.currentDayIndex)) {
      return false;
    }
    const lock = getUserLineupInjuryLockout(draft);
    if (!lock.hasInjuryLockout) return false;
    draft.lastSimSummary = `Simulation paused — INJURY LOCKOUT: ${lock.summaryNames}. Replace injured starter(s) before your next game.`;
    return true;
  }, []);

  const isSimRunActive = useCallback(
    (runId: number): boolean =>
      mountedRef.current && simBusyRef.current && simRunIdRef.current === runId,
    [],
  );

  const commitTimeSlicedSim = useCallback(
    async (
      runId: number,
      draft: SeasonState,
      options: {
        selectedDayIndex: number;
        syncMeta?: Parameters<typeof syncGameStateFromSeason>[1];
        persist: {
          toastMode: 'auto' | 'manual' | 'silent';
          reason?: string;
        };
        onAfterSetState?: () => void;
      },
    ): Promise<boolean> => {
      if (!isSimRunActive(runId)) return false;
      setSeason(draft);
      setSelectedDayIndex(options.selectedDayIndex);
      if (options.syncMeta) {
        syncGameStateFromSeason(draft, options.syncMeta);
      }
      options.onAfterSetState?.();
      await persistSeasonToActiveSlot(draft, options.persist);
      return true;
    },
    [isSimRunActive, syncGameStateFromSeason, persistSeasonToActiveSlot],
  );

  const handleSimulateDay = useCallback(() => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current) return;
    if (
      current.dilemmaState?.activeDilemma ||
      current.leagueWire?.activeUrgentOfferId ||
      current.leagueWire?.activeInterviewId
    ) {
      gameAudio.playErrorBuzz();
      return;
    }
    if (current.phase === 'COMPLETED') {
      setIsFinaleOpen(true);
      return;
    }
    if (triggerSimInjuryLockoutBlock(current)) return;

    setSimInjuryLockoutPulse(false);
    setLiveGame(null);
    setAutoPlay(false);
    const draft = cloneSeason(current);
    clearLastDilemmaResolution(draft);
    const simulatedIdx = draft.currentDayIndex;
    const res = simulateActiveDay(draft, assistOn, true);

    const nextDayInjuryLock = checkMidSimInjuryPause(draft);
    if (nextDayInjuryLock) {
      setSimInjuryLockoutPulse(true);
    }

    setSeason(draft);
    setSelectedDayIndex(
      nextDayInjuryLock ||
        res.triggeredDilemma ||
        res.triggeredIncomingOfferId ||
        res.triggeredInterviewId ||
        res.reachedProspectRelease ||
        res.scoutingReadyAlert
        ? draft.currentDayIndex
        : simulatedIdx,
    );
    syncGameStateFromSeason(draft, res);
    persistSeasonToActiveSlot(draft, {
      toastMode: nextDayInjuryLock ? 'silent' : 'auto',
      reason: 'Game Complete',
    });
    if (nextDayInjuryLock) {
      gameAudio.playErrorBuzz();
    }
    if (res.enteredPostseason) {
      goToSeason('POSTSEASON');
    }
  }, [
    assistOn,
    syncGameStateFromSeason,
    persistSeasonToActiveSlot,
    goToSeason,
    triggerSimInjuryLockoutBlock,
    checkMidSimInjuryPause,
  ]);

  const handleSimulateWeekOrRound = useCallback(async () => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current) return;
    if (
      current.dilemmaState?.activeDilemma ||
      current.leagueWire?.activeUrgentOfferId ||
      current.leagueWire?.activeInterviewId
    ) {
      gameAudio.playErrorBuzz();
      return;
    }
    if (current.phase === 'COMPLETED') {
      setIsFinaleOpen(true);
      return;
    }
    if (triggerSimInjuryLockoutBlock(current)) return;

    simBusyRef.current = true;
    setSimBusy(true);
    const runId = ++simRunIdRef.current;
    simCancelRef.current = false;
    setSimProgress({
      text:
        current.phase === 'POSTSEASON'
          ? `Simulating... Day ${current.currentDayIndex + 1}`
          : 'Simulating... Day 0 of 7',
    });
    setSimInjuryLockoutPulse(false);
    setLiveGame(null);
    setAutoPlay(false);

    try {
      await yieldToUI();
      if (!isSimRunActive(runId) || simCancelRef.current) return;

      const base = seasonRef.current;
      if (!base) return;
      const draft = cloneSeason(base);
      clearLastDilemmaResolution(draft);
      let lastYield = performance.now();
      let lastSimIdx = draft.currentDayIndex;
      let pausedForInjury = false;
      let cancelled = false;
      let lastRes = {
        userWon: null as boolean | null,
        enteredPostseason: false,
        roundAdvanced: false,
        seriesWonByUser: false,
        userEliminated: false,
        userChampion: false,
        reachedProspectRelease: false,
        scoutingReadyAlert: false,
        reachedAllStar: false,
        allStarSimulated: false,
        triggeredDilemma: null as unknown,
        triggeredIncomingOfferId: null as string | null,
        triggeredInterviewId: null as string | null,
      };

      if (draft.phase === 'POSTSEASON') {
        const startRound = draft.postseason?.round;
        let guard = 0;
        while (
          draft.phase === 'POSTSEASON' &&
          draft.postseason?.round === startRound &&
          guard < 12
        ) {
          if (!isSimRunActive(runId)) return;
          if (simCancelRef.current) {
            cancelled = true;
            break;
          }
          if (guard > 0 && checkMidSimInjuryPause(draft)) {
            pausedForInjury = true;
            lastSimIdx = draft.currentDayIndex;
            break;
          }
          guard++;
          lastSimIdx = draft.currentDayIndex;
          const r = simulateActiveDay(draft, assistOn, true);
          lastRes = {...lastRes, ...r};
          if (r.roundAdvanced || r.userEliminated || r.userChampion) break;
          if (performance.now() - lastYield > 12) {
            if (!isSimRunActive(runId)) return;
            const cal = draft.calendarDays[draft.currentDayIndex];
            const datePart = cal ? ` (${formatDateReadable(cal.dateStr)})` : '';
            setSimProgress((prev) => ({
              text: `Simulating... Day ${draft.currentDayIndex + 1}${datePart}`,
              cancelling: prev?.cancelling || simCancelRef.current,
            }));
            await yieldToUI();
            lastYield = performance.now();
            if (!isSimRunActive(runId)) return;
          }
        }
      } else {
        for (let i = 0; i < 7; i++) {
          if (!isSimRunActive(runId)) return;
          if (simCancelRef.current) {
            cancelled = true;
            break;
          }
          if (draft.phase !== 'REGULAR') break;
          if (i > 0 && checkMidSimInjuryPause(draft)) {
            pausedForInjury = true;
            lastSimIdx = draft.currentDayIndex;
            break;
          }
          // Pause right on Draft Day or All-Star Game date so the user can participate!
          if (
            draft.calendarDays[draft.currentDayIndex]?.isDraftDay &&
            draft.draft?.status !== 'COMPLETED' &&
            i > 0
          ) {
            activateDraftIfReady(draft);
            lastSimIdx = draft.currentDayIndex;
            break;
          }
          if (
            draft.calendarDays[draft.currentDayIndex]?.isAllStarDay &&
            !draft.allStar?.played &&
            i > 0
          ) {
            lastSimIdx = draft.currentDayIndex;
            break;
          }
          lastSimIdx = draft.currentDayIndex;
          const r = simulateActiveDay(draft, assistOn, i === 6);
          lastRes = {...lastRes, ...r};
          const pausedScouting =
            Boolean(r.reachedProspectRelease) ||
            Boolean(r.scoutingReadyAlert) ||
            Boolean(getPendingScoutingReadyAlert(draft));
          const pausedUrgent =
            Boolean(r.triggeredDilemma) ||
            Boolean(draft.dilemmaState?.activeDilemma) ||
            Boolean(r.triggeredIncomingOfferId) ||
            Boolean(r.triggeredInterviewId) ||
            Boolean(draft.leagueWire?.activeUrgentOfferId) ||
            Boolean(draft.leagueWire?.activeInterviewId);
          if (
            r.enteredPostseason ||
            r.userEliminated ||
            r.reachedDraft ||
            pausedScouting ||
            pausedUrgent
          ) {
            if (r.reachedDraft || pausedScouting || pausedUrgent) {
              lastSimIdx = draft.currentDayIndex;
            }
            break;
          }
          if (checkMidSimInjuryPause(draft)) {
            pausedForInjury = true;
            lastSimIdx = draft.currentDayIndex;
            break;
          }
          if (performance.now() - lastYield > 12) {
            if (!isSimRunActive(runId)) return;
            setSimProgress((prev) => ({
              text: `Simulating... Day ${i + 1} of 7`,
              cancelling: prev?.cancelling || simCancelRef.current,
            }));
            await yieldToUI();
            lastYield = performance.now();
            if (!isSimRunActive(runId)) return;
          }
        }
      }

      await commitTimeSlicedSim(runId, draft, {
        selectedDayIndex: lastSimIdx,
        syncMeta: lastRes,
        persist: {
          toastMode: pausedForInjury || cancelled ? 'silent' : 'auto',
          reason: 'Game Complete',
        },
        onAfterSetState: () => {
          if (pausedForInjury) {
            setSimInjuryLockoutPulse(true);
            gameAudio.playErrorBuzz();
            const lock = getUserLineupInjuryLockout(draft);
            showLineupToast(
              `Sim paused — INJURY LOCKOUT: Replace ${lock.summaryNames}`,
            );
          }
          if (lastRes.enteredPostseason) {
            goToSeason('POSTSEASON');
          }
        },
      });
    } catch (err) {
      console.error('[SimLoopError]', err);
      if (mountedRef.current) {
        showStatusToast(
          'Simulation stopped; no changes were applied',
          'error',
        );
        gameAudio.playErrorBuzz();
      }
    } finally {
      if (simRunIdRef.current === runId) {
        simCancelRef.current = false;
        simBusyRef.current = false;
        if (mountedRef.current) {
          setSimBusy(false);
          setSimProgress(null);
        }
      }
    }
  }, [
    assistOn,
    isSimRunActive,
    commitTimeSlicedSim,
    goToSeason,
    triggerSimInjuryLockoutBlock,
    checkMidSimInjuryPause,
    showLineupToast,
    showStatusToast,
  ]);

  const handleSimulateToProspectRelease = useCallback(async () => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current) return;
    if (
      current.dilemmaState?.activeDilemma ||
      current.leagueWire?.activeUrgentOfferId ||
      current.leagueWire?.activeInterviewId
    ) {
      gameAudio.playErrorBuzz();
      return;
    }
    const releaseIdx =
      current.draft?.prospectsReleaseDayIndex ??
      DRAFT_PROSPECTS_RELEASE_DAY_INDEX;
    if (
      current.phase !== 'REGULAR' ||
      current.currentDayIndex >= releaseIdx
    ) {
      if (current.draft && !current.draft.prospectsPopulated) {
        const draft = cloneSeason(current);
        populateDraftProspectsIfReady(draft, true);
        acknowledgeScoutingAlertKey(draft, `Y${draft.year}-open`);
        draft.lastSimSummary =
          'Draft prospect class is now open (Day 40)! Select SCOUT on prospects in Clubhouse → Draft ahead of Day 110.';
        setSeason(draft);
      }
      setSelectedDayIndex(Math.min(releaseIdx, current.calendarDays.length - 1));
      goToFrontOffice('DRAFT');
      return;
    }
    if (triggerSimInjuryLockoutBlock(current)) return;

    const initialTotalDays = Math.max(1, releaseIdx - current.currentDayIndex);
    simBusyRef.current = true;
    setSimBusy(true);
    const runId = ++simRunIdRef.current;
    simCancelRef.current = false;
    setSimProgress({text: `Simulating... Day 0 of ${initialTotalDays}`});
    setSimInjuryLockoutPulse(false);
    setLiveGame(null);
    setAutoPlay(false);

    try {
      await yieldToUI();
      if (!isSimRunActive(runId) || simCancelRef.current) return;

      const base = seasonRef.current;
      if (!base) return;
      const draft = cloneSeason(base);
      clearLastDilemmaResolution(draft);
      const targetReleaseIdx =
        draft.draft?.prospectsReleaseDayIndex ??
        DRAFT_PROSPECTS_RELEASE_DAY_INDEX;
      const totalDays = Math.max(1, targetReleaseIdx - draft.currentDayIndex);
      let lastYield = performance.now();
      let pausedUrgent = false;
      let pausedForInjury = false;
      let cancelled = false;
      let lastRes: Partial<Parameters<typeof syncGameStateFromSeason>[1]> = {};
      let guard = 0;
      while (
        draft.phase === 'REGULAR' &&
        draft.currentDayIndex < targetReleaseIdx &&
        guard < 80
      ) {
        if (!isSimRunActive(runId)) return;
        if (simCancelRef.current) {
          cancelled = true;
          break;
        }
        if (guard > 0 && checkMidSimInjuryPause(draft)) {
          pausedForInjury = true;
          break;
        }
        guard++;
        const r = simulateActiveDay(draft, assistOn, false);
        lastRes = {...lastRes, ...r};
        if (
          r.triggeredDilemma ||
          draft.dilemmaState?.activeDilemma ||
          r.triggeredIncomingOfferId ||
          r.triggeredInterviewId ||
          draft.leagueWire?.activeUrgentOfferId ||
          draft.leagueWire?.activeInterviewId
        ) {
          pausedUrgent = true;
          break;
        }
        if (checkMidSimInjuryPause(draft)) {
          pausedForInjury = true;
          break;
        }
        if (performance.now() - lastYield > 12) {
          if (!isSimRunActive(runId)) return;
          setSimProgress((prev) => ({
            text: `Simulating... Day ${guard} of ${totalDays}`,
            cancelling: prev?.cancelling || simCancelRef.current,
          }));
          await yieldToUI();
          lastYield = performance.now();
          if (!isSimRunActive(runId)) return;
        }
      }
      if (pausedForInjury) {
        await commitTimeSlicedSim(runId, draft, {
          selectedDayIndex: draft.currentDayIndex,
          persist: {toastMode: 'silent'},
          onAfterSetState: () => {
            setSimInjuryLockoutPulse(true);
            gameAudio.playErrorBuzz();
            const lock = getUserLineupInjuryLockout(draft);
            showLineupToast(
              `Sim paused — INJURY LOCKOUT: Replace ${lock.summaryNames}`,
            );
          },
        });
        return;
      }
      if (pausedUrgent) {
        await commitTimeSlicedSim(runId, draft, {
          selectedDayIndex: draft.currentDayIndex,
          syncMeta: {
            triggeredDilemma: draft.dilemmaState?.activeDilemma,
            triggeredIncomingOfferId: draft.leagueWire?.activeUrgentOfferId,
            triggeredInterviewId: draft.leagueWire?.activeInterviewId,
          },
          persist: {toastMode: 'silent'},
        });
        return;
      }
      if (cancelled && draft.currentDayIndex < targetReleaseIdx) {
        await commitTimeSlicedSim(runId, draft, {
          selectedDayIndex: draft.currentDayIndex,
          syncMeta: lastRes,
          persist: {toastMode: 'silent'},
        });
        return;
      }
      populateDraftProspectsIfReady(draft, true);
      acknowledgeScoutingAlertKey(draft, `Y${draft.year}-open`);
      draft.lastSimSummary =
        'Draft prospect class is now open (Day 40)! Select SCOUT on prospects in Clubhouse → Draft ahead of Day 110.';
      await commitTimeSlicedSim(runId, draft, {
        selectedDayIndex: draft.currentDayIndex,
        syncMeta: {reachedProspectRelease: true},
        persist: {toastMode: 'auto', reason: 'Game Complete'},
        onAfterSetState: () => {
          goToFrontOffice('DRAFT');
        },
      });
    } catch (err) {
      console.error('[SimLoopError]', err);
      if (mountedRef.current) {
        showStatusToast(
          'Simulation stopped; no changes were applied',
          'error',
        );
        gameAudio.playErrorBuzz();
      }
    } finally {
      if (simRunIdRef.current === runId) {
        simCancelRef.current = false;
        simBusyRef.current = false;
        if (mountedRef.current) {
          setSimBusy(false);
          setSimProgress(null);
        }
      }
    }
  }, [
    assistOn,
    isSimRunActive,
    commitTimeSlicedSim,
    goToFrontOffice,
    triggerSimInjuryLockoutBlock,
    checkMidSimInjuryPause,
    showLineupToast,
    showStatusToast,
  ]);

  const handleScoutProspects = useCallback((prospectIds: string[]) => {
    const current = seasonRef.current;
    if (!current || prospectIds.length === 0) return;
    const draft = cloneSeason(current);
    const res = startScoutingProspects(draft, prospectIds);
    if (res.startedCount > 0) {
      setSeason(draft);
      gameAudio.playConfirmSelect();
    }
  }, []);

  const handleCancelScouting = useCallback((prospectId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    if (cancelScoutingProspect(draft, prospectId)) {
      setSeason(draft);
      gameAudio.playCrispClick();
    }
  }, []);

  const handleMoveScoutingQueueItem = useCallback(
    (prospectId: string, mode: 'UP' | 'TOP') => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      if (moveScoutingQueueItem(draft, prospectId, mode)) {
        setSeason(draft);
        gameAudio.playCrispClick();
      }
    },
    [],
  );

  const handleClearScoutingQueue = useCallback(() => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    if (clearScoutingQueue(draft) > 0) {
      setSeason(draft);
      gameAudio.playFootstepWood();
    }
  }, []);

  const handleInterviewProspect = useCallback((prospectId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    const res = conductProspectInterview(draft, prospectId);
    if (res.ok) {
      setSeason(draft);
      gameAudio.playLevelUpStinger();
    } else {
      gameAudio.playErrorBuzz();
    }
  }, []);

  const handleSimulateToDraft = useCallback(async () => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current) return;
    if (
      current.dilemmaState?.activeDilemma ||
      current.leagueWire?.activeUrgentOfferId ||
      current.leagueWire?.activeInterviewId
    ) {
      gameAudio.playErrorBuzz();
      return;
    }
    if (
      current.phase !== 'REGULAR' ||
      current.draft?.status !== 'UPCOMING' ||
      current.currentDayIndex >= current.draftDayIndex
    ) {
      if (
        current.phase === 'REGULAR' &&
        current.draft?.status === 'UPCOMING' &&
        current.currentDayIndex >= current.draftDayIndex
      ) {
        const draft = cloneSeason(current);
        activateDraftIfReady(draft);
        draft.lastSimSummary = `Draft Day (${formatDateReadable(draft.draft.dateStr)}) is LIVE! Make your 4-round First-Year Player Draft selections.`;
        setSeason(draft);
      }
      setSelectedDayIndex(current.draftDayIndex);
      goToFrontOffice('DRAFT');
      return;
    }
    if (triggerSimInjuryLockoutBlock(current)) return;

    const initialTotalDays = Math.max(
      1,
      current.draftDayIndex - current.currentDayIndex,
    );
    simBusyRef.current = true;
    setSimBusy(true);
    const runId = ++simRunIdRef.current;
    simCancelRef.current = false;
    setSimProgress({text: `Simulating... Day 0 of ${initialTotalDays}`});
    setSimInjuryLockoutPulse(false);
    setLiveGame(null);
    setAutoPlay(false);

    try {
      await yieldToUI();
      if (!isSimRunActive(runId) || simCancelRef.current) return;

      const base = seasonRef.current;
      if (!base) return;
      const draft = cloneSeason(base);
      clearLastDilemmaResolution(draft);
      const targetDraftIdx = draft.draftDayIndex;
      const totalDays = Math.max(1, targetDraftIdx - draft.currentDayIndex);
      let lastYield = performance.now();
      let pausedUrgent = false;
      let pausedForInjury = false;
      let cancelled = false;
      let lastRes: Partial<Parameters<typeof syncGameStateFromSeason>[1]> = {};
      let guard = 0;
      while (
        draft.phase === 'REGULAR' &&
        draft.currentDayIndex < targetDraftIdx &&
        guard < 220
      ) {
        if (!isSimRunActive(runId)) return;
        if (simCancelRef.current) {
          cancelled = true;
          break;
        }
        if (guard > 0 && checkMidSimInjuryPause(draft)) {
          pausedForInjury = true;
          break;
        }
        guard++;
        const r = simulateActiveDay(draft, assistOn, false);
        lastRes = {...lastRes, ...r};
        if (
          r.reachedProspectRelease ||
          r.scoutingReadyAlert ||
          Boolean(getPendingScoutingReadyAlert(draft))
        ) {
          await commitTimeSlicedSim(runId, draft, {
            selectedDayIndex: draft.currentDayIndex,
            syncMeta: {scoutingReadyAlert: true},
            persist: {toastMode: 'silent'},
            onAfterSetState: () => {
              goToSeason('CLUBHOUSE');
            },
          });
          return;
        }
        if (
          r.triggeredDilemma ||
          draft.dilemmaState?.activeDilemma ||
          r.triggeredIncomingOfferId ||
          r.triggeredInterviewId ||
          draft.leagueWire?.activeUrgentOfferId ||
          draft.leagueWire?.activeInterviewId
        ) {
          pausedUrgent = true;
          break;
        }
        if (checkMidSimInjuryPause(draft)) {
          pausedForInjury = true;
          break;
        }
        if (performance.now() - lastYield > 12) {
          if (!isSimRunActive(runId)) return;
          setSimProgress((prev) => ({
            text: `Simulating... Day ${guard} of ${totalDays}`,
            cancelling: prev?.cancelling || simCancelRef.current,
          }));
          await yieldToUI();
          lastYield = performance.now();
          if (!isSimRunActive(runId)) return;
        }
      }
      if (pausedForInjury) {
        await commitTimeSlicedSim(runId, draft, {
          selectedDayIndex: draft.currentDayIndex,
          persist: {toastMode: 'silent'},
          onAfterSetState: () => {
            setSimInjuryLockoutPulse(true);
            gameAudio.playErrorBuzz();
            const lock = getUserLineupInjuryLockout(draft);
            showLineupToast(
              `Sim paused — INJURY LOCKOUT: Replace ${lock.summaryNames}`,
            );
          },
        });
        return;
      }
      if (pausedUrgent) {
        await commitTimeSlicedSim(runId, draft, {
          selectedDayIndex: draft.currentDayIndex,
          syncMeta: {
            triggeredDilemma: draft.dilemmaState?.activeDilemma,
            triggeredIncomingOfferId: draft.leagueWire?.activeUrgentOfferId,
            triggeredInterviewId: draft.leagueWire?.activeInterviewId,
          },
          persist: {toastMode: 'silent'},
        });
        return;
      }
      if (cancelled && draft.currentDayIndex < targetDraftIdx) {
        await commitTimeSlicedSim(runId, draft, {
          selectedDayIndex: draft.currentDayIndex,
          syncMeta: lastRes,
          persist: {toastMode: 'silent'},
        });
        return;
      }
      activateDraftIfReady(draft);
      draft.lastSimSummary = `Draft Day (${formatDateReadable(draft.draft.dateStr)}) is LIVE! Make your 4-round First-Year Player Draft selections.`;
      await commitTimeSlicedSim(runId, draft, {
        selectedDayIndex: draft.draftDayIndex,
        syncMeta: {reachedDraft: true},
        persist: {toastMode: 'auto', reason: 'Game Complete'},
        onAfterSetState: () => {
          goToFrontOffice('DRAFT');
        },
      });
    } catch (err) {
      console.error('[SimLoopError]', err);
      if (mountedRef.current) {
        showStatusToast(
          'Simulation stopped; no changes were applied',
          'error',
        );
        gameAudio.playErrorBuzz();
      }
    } finally {
      if (simRunIdRef.current === runId) {
        simCancelRef.current = false;
        simBusyRef.current = false;
        if (mountedRef.current) {
          setSimBusy(false);
          setSimProgress(null);
        }
      }
    }
  }, [
    assistOn,
    isSimRunActive,
    commitTimeSlicedSim,
    goToFrontOffice,
    goToSeason,
    triggerSimInjuryLockoutBlock,
    checkMidSimInjuryPause,
    showLineupToast,
    showStatusToast,
  ]);

  const handleDraftProspect = useCallback((prospectId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    const slot = getCurrentDraftSlot(draft.draft, draft.draftPicks);
    if (!slot || slot.teamId !== draft.userTeamId) return;
    const rec = draftProspectForTeam(draft, prospectId);
    if (rec) {
      publishDraftRecapToWireIfNeeded(draft);
      setSeason(draft);
      setSelectedDayIndex(draft.currentDayIndex);
      gameAudio.playLevelUpStinger();
    }
  }, []);

  const handleAutoPickUser = useCallback(() => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    const slot = getCurrentDraftSlot(draft.draft, draft.draftPicks);
    if (!slot || slot.teamId !== draft.userTeamId) return;
    const best = pickBestProspectForAiTeam(draft, draft.userTeamId);
    if (!best) return;
    const rec = draftProspectForTeam(draft, best.id);
    if (rec) {
      publishDraftRecapToWireIfNeeded(draft);
      setSeason(draft);
      setSelectedDayIndex(draft.currentDayIndex);
      gameAudio.playLevelUpStinger();
    }
  }, []);

  const handleSimDraftToUserPick = useCallback(() => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    if (draft.draft?.status !== 'ACTIVE') return;
    simDraftToUserPick(draft);
    publishDraftRecapToWireIfNeeded(draft);
    setSeason(draft);
    setSelectedDayIndex(draft.currentDayIndex);
    gameAudio.playConfirmSelect();
  }, []);

  const handleAutoSimRestOfDraft = useCallback(() => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    autoSimRemainingDraft(draft);
    publishDraftRecapToWireIfNeeded(draft);
    setSeason(draft);
    setSelectedDayIndex(draft.currentDayIndex);
    gameAudio.playLevelUpStinger();
  }, []);

  const handleConfirmRosterSwap = useCallback(
    (callUpMinorId: string, sendDownPlbId: string) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const res = executeRosterSwapMove(draft, callUpMinorId, sendDownPlbId);
      if (res.ok) {
        const team = draft.teams[draft.userTeamId];
        if (team) recalcTeamRatings(team);
        setSeason(draft);
        persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
        showStatusToast(res.message, 'success');
        gameAudio.playConfirmSelect();
      } else {
        showStatusToast(res.message, 'error');
        gameAudio.playErrorBuzz();
      }
    },
    [showStatusToast, persistSeasonToActiveSlot],
  );

  const handleDirectSendDown = useCallback(
    (sendDownPlbId: string) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const res = executeDirectSendDown(draft, sendDownPlbId);
      if (res.ok) {
        const team = draft.teams[draft.userTeamId];
        if (team) recalcTeamRatings(team);
        setSeason(draft);
        persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
        showStatusToast(res.message, 'success');
        gameAudio.playConfirmSelect();
      } else {
        showStatusToast(res.message, 'error');
        gameAudio.playErrorBuzz();
      }
    },
    [showStatusToast, persistSeasonToActiveSlot],
  );

  const handleDirectCallUp = useCallback(
    (callUpMinorId: string) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const res = executeDirectCallUp(draft, callUpMinorId);
      if (res.ok) {
        const team = draft.teams[draft.userTeamId];
        if (team) recalcTeamRatings(team);
        setSeason(draft);
        persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
        showStatusToast(res.message, 'success');
        gameAudio.playConfirmSelect();
      } else {
        showStatusToast(res.message, 'error');
        gameAudio.playErrorBuzz();
      }
    },
    [showStatusToast, persistSeasonToActiveSlot],
  );

  const handleDirectReleaseProPlayer = useCallback(
    (releasePlbId: string) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const res = executeDirectReleaseProPlayer(draft, releasePlbId);
      if (res.ok) {
        const team = draft.teams[draft.userTeamId];
        if (team) recalcTeamRatings(team);
        setSeason(draft);
        showStatusToast(res.message, 'info');
        gameAudio.playConfirmSelect();
      } else {
        showStatusToast(res.message, 'error');
        gameAudio.playErrorBuzz();
      }
    },
    [showStatusToast],
  );

  const handleOpenPlayerCard = useCallback((player: Player, teamId?: string) => {
    gameAudio.playCrispClick();
    setInspectedPlayer({player, teamId});
  }, []);

  const handleTogglePlayerTradeBlock = useCallback((player: Player) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    const uTeam = draft.teams[draft.userTeamId];
    if (!uTeam) return;
    const target =
      uTeam.roster.find((p) => p.id === player.id) ??
      uTeam.minorRoster?.find((p) => p.id === player.id);
    if (!target) return;
    target.onTradeBlock = !target.onTradeBlock;
    draft.lastSimSummary = target.onTradeBlock
      ? `Placed ${target.name} (${target.position}) on the Trade Block — rival GMs will prioritize offers.`
      : `Removed ${target.name} (${target.position}) from the Trade Block.`;
    setSeason(draft);
    gameAudio.playConfirmSelect();
  }, []);

  // --- LEAGUE WIRE, INCOMING TRADE OFFERS & INSIDER INTERVIEW HANDLERS ---
  const handleAcceptIncomingOffer = useCallback(
    (offerId: string) => {
      const current = seasonRef.current;
      if (!current) return;
      if (!isTradeWindowOpen(current)) {
        const draft = cloneSeason(current);
        expireStaleIncomingTradeOffers(draft);
        setSeason(draft);
        showStatusToast(
          `Trade Deadline passed after Day ${TRADE_DEADLINE_DAY}`,
          'error',
        );
        gameAudio.playErrorBuzz();
        return;
      }
      const draft = cloneSeason(current);
      const res = acceptIncomingTradeOffer(draft, offerId);
      setSeason(draft);
      setTradeCompareOffer((prev) => (prev?.id === offerId ? null : prev));
      if (res.ok) {
        if (draft.leagueWire?.activeUrgentOfferId === offerId) {
          draft.leagueWire.activeUrgentOfferId = null;
        }
        setSeason(draft);
        gameAudio.playLevelUpStinger();
        const legality = res.userReconciliation?.rosterLegality;
        if (res.record && res.gradeReport) {
          setCompletedTradeGrade({
            record: res.record,
            gradeReport: res.gradeReport,
            rosterLegalityMessage:
              legality && !legality.isLegal ? legality.blockingMessage : null,
          });
        }
        persistSeasonToActiveSlot(draft, {
          toastMode: legality && !legality.isLegal ? 'silent' : 'auto',
          reason: res.gradeReport
            ? `Trade Grade ${res.gradeReport.grade}`
            : 'Trade Completed',
        });
        if (legality && !legality.isLegal) {
          showStatusToast(
            `Trade Complete — ${legality.blockingMessage}`,
            'info',
          );
        }
      } else {
        showStatusToast(res.message, 'error');
        gameAudio.playErrorBuzz();
      }
    },
    [persistSeasonToActiveSlot, showStatusToast],
  );

  const handleDeclineIncomingOffer = useCallback((offerId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    const declined = declineIncomingTradeOffer(draft, offerId);
    if (declined) {
      setSeason(draft);
      setTradeCompareOffer((prev) => (prev?.id === offerId ? null : prev));
      gameAudio.playFootstepWood();
    }
  }, []);

  const handleCounterIncomingOffer = useCallback(
    (offerId: string) => {
      const current = seasonRef.current;
      if (!current) return;
      if (!isTradeWindowOpen(current)) {
        const draft = cloneSeason(current);
        expireStaleIncomingTradeOffers(draft);
        setSeason(draft);
        showStatusToast(
          `Trade Deadline passed after Day ${TRADE_DEADLINE_DAY}`,
          'error',
        );
        gameAudio.playErrorBuzz();
        return;
      }
      const draft = cloneSeason(current);
      const offer = markIncomingOfferCountered(draft, offerId);
      if (!offer) return;
      setSeason(draft);
      setTradeCompareOffer(null);
      setIsEventsInboxOpen(false);
      setTradePrefill({
        partnerTeamId: offer.rivalTeamId,
        partnerPlayerIds: [...offer.rivalOfferedPlayerIds],
        partnerPickIds: [...offer.rivalOfferedPickIds],
        userPlayerIds: [...offer.userRequestedPlayerIds],
        userPickIds: [...offer.userRequestedPickIds],
        bannerText: `Countering ${offer.rivalTeamCode}'s incoming offer — adjust players or Draft Picks below and propose your counter!`,
        nonce: Date.now(),
      });
      goToFrontOffice('TRADE');
      gameAudio.playConfirmSelect();
    },
    [goToFrontOffice, showStatusToast],
  );

  const handleDismissActiveUrgentOffer = useCallback(() => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    dismissActiveUrgentOffer(draft);
    setSeason(draft);
    gameAudio.playCrispClick();
  }, []);

  const handleAcknowledgeInterview = useCallback((interviewId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    const resolved = acknowledgeInsiderInterview(draft, interviewId);
    if (resolved) {
      setSeason(draft);
      setInspectedInterviewId((prev) => (prev === interviewId ? null : prev));
      gameAudio.playConfirmSelect();
    }
  }, []);

  const handleDismissActiveInterview = useCallback(() => {
    if (inspectedInterviewId) {
      setInspectedInterviewId(null);
      const current = seasonRef.current;
      if (
        current &&
        current.leagueWire?.activeInterviewId === inspectedInterviewId
      ) {
        const draft = cloneSeason(current);
        dismissActiveInterview(draft);
        setSeason(draft);
      }
      gameAudio.playCrispClick();
      return;
    }
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    dismissActiveInterview(draft);
    setSeason(draft);
    gameAudio.playCrispClick();
  }, [inspectedInterviewId]);

  const handleMarkInboxItemRead = useCallback((unifiedItemId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    if (markInboxItemRead(draft, unifiedItemId)) {
      setSeason(draft);
    }
  }, []);

  const handleMarkAllLeagueWireRead = useCallback(
    (scope: 'INBOX' | 'NEWS' | 'ALL' = 'ALL') => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      if (scope === 'INBOX') {
        markAllInboxRead(draft);
      } else if (scope === 'NEWS') {
        const lw = draft.leagueWire;
        if (lw) {
          lw.items.forEach((it) => {
            if (
              it.kind === 'INTERVIEW' ||
              isHighSignalNewsWireItem(it, draft.userTeamId)
            ) {
              it.read = true;
            }
          });
          lw.interviews.forEach((i) => {
            i.read = true;
          });
        }
      } else {
        markAllLeagueWireRead(draft);
      }
      setSeason(draft);
      gameAudio.playCrispClick();
    },
    [],
  );

  const handleExecuteTrade = useCallback(
    (proposal: TradeProposalInput): TradeExecutionResult => {
      const current = seasonRef.current;
      if (!current) {
        return {
          ok: false,
          message: 'No active season loaded.',
          evaluation: {
            valid: false,
            accepted: false,
            verdict: 'Not Close',
            interestScore: 0,
            userOfferValue: 0,
            partnerOfferValue: 0,
            valueGap: 0,
            userOutSalaryM: 0,
            userInSalaryM: 0,
            userNetPayrollM: 0,
            userPostPayrollM: 0,
            userBudgetM: 145,
            partnerOutSalaryM: 0,
            partnerInSalaryM: 0,
            partnerNetPayrollM: 0,
            partnerPostPayrollM: 0,
            partnerBudgetM: 145,
            gmQuote: 'No active season loaded.',
            partnerProfile: {
              direction: 'Bubble',
              winPct: 0.5,
              gamesPlayed: 0,
              needs: ['SP', 'SS', 'CF'],
              payrollM: 0,
              budgetM: 145,
              capRoomM: 145,
            },
          },
        };
      }
      if (!isTradeWindowOpen(current)) {
        showStatusToast(
          `Trade Deadline passed after Day ${TRADE_DEADLINE_DAY}`,
          'error',
        );
        gameAudio.playErrorBuzz();
        return {
          ok: false,
          message: TRADE_DEADLINE_PASSED_MESSAGE,
          evaluation: {
            valid: false,
            validationError: TRADE_DEADLINE_PASSED_MESSAGE,
            accepted: false,
            verdict: 'Not Close',
            interestScore: 0,
            userOfferValue: 0,
            partnerOfferValue: 0,
            valueGap: 0,
            userOutSalaryM: 0,
            userInSalaryM: 0,
            userNetPayrollM: 0,
            userPostPayrollM: 0,
            userBudgetM: 145,
            partnerOutSalaryM: 0,
            partnerInSalaryM: 0,
            partnerNetPayrollM: 0,
            partnerPostPayrollM: 0,
            partnerBudgetM: 145,
            gmQuote: TRADE_DEADLINE_PASSED_MESSAGE,
            partnerProfile: {
              direction: 'Bubble',
              winPct: 0.5,
              gamesPlayed: 0,
              needs: ['SP', 'SS', 'CF'],
              payrollM: 0,
              budgetM: 145,
              capRoomM: 145,
            },
          },
        };
      }
      const draft = cloneSeason(current);
      const res = executeTradeProposal(draft, proposal);
      if (res.ok) {
        setSeason(draft);
        gameAudio.playLevelUpStinger();
        const legality = res.userReconciliation?.rosterLegality;
        if (res.record && res.gradeReport) {
          setCompletedTradeGrade({
            record: res.record,
            gradeReport: res.gradeReport,
            rosterLegalityMessage:
              legality && !legality.isLegal ? legality.blockingMessage : null,
          });
        }
        persistSeasonToActiveSlot(draft, {
          toastMode: legality && !legality.isLegal ? 'silent' : 'auto',
          reason: res.gradeReport
            ? `Trade Grade ${res.gradeReport.grade}`
            : 'Trade Completed',
        });
        if (legality && !legality.isLegal) {
          showStatusToast(
            `Trade Complete — ${legality.blockingMessage}`,
            'info',
          );
        }
      } else {
        gameAudio.playErrorBuzz();
      }
      return res;
    },
    [persistSeasonToActiveSlot, showStatusToast],
  );

  const handleTradeForPlayer = useCallback(
    (
      player: Player,
      partnerTeamId: string,
      outgoingUserPlayerId?: string,
    ) => {
      if (!isTradeWindowOpen(seasonRef.current)) {
        showStatusToast(
          `Trade Deadline passed after Day ${TRADE_DEADLINE_DAY}`,
          'error',
        );
        gameAudio.playErrorBuzz();
        return;
      }
      gameAudio.playConfirmSelect();
      setTradeCompareOffer(null);
      setIsEventsInboxOpen(false);
      setTradePrefill({
        partnerTeamId,
        partnerPlayerId: player.id,
        userPlayerId: outgoingUserPlayerId,
        nonce: Date.now(),
      });
      goToFrontOffice('TRADE');
    },
    [goToFrontOffice, showStatusToast],
  );

  const handleOpenComparePlayers = useCallback(
    (seedPlayer?: Player, secondPlayer?: Player) => {
      const current = seasonRef.current;
      if (!current) return;
      gameAudio.playCrispClick();
      const pair = resolveInitialComparePair(
        current,
        seedPlayer,
        secondPlayer,
      );
      setCompareSlotAId(pair.playerAId);
      setCompareSlotBId(pair.playerBId);
      setInspectedPlayer(null);
      setTradeCompareOffer(null);
      setIsEventsInboxOpen(false);
      goToLeague('COMPARE');
    },
    [goToLeague],
  );

  const handleMakeFreeAgentOfferFromCompare = useCallback(
    (player: Player) => {
      gameAudio.playConfirmSelect();
      goToFrontOffice('CONTRACTS');
      setNegotiationTarget({playerId: player.id, isFreeAgent: true});
    },
    [goToFrontOffice],
  );

  const handleSwapInLineupFromCompare = useCallback(
    (playerAId: string, playerBId: string): {ok: boolean; message: string} => {
      const current = seasonRef.current;
      if (!current) return {ok: false, message: 'No active franchise.'};
      const draft = cloneSeason(current);
      const team = draft.teams[draft.userTeamId];
      if (!team) return {ok: false, message: 'Club not found.'};

      const findInOrg = (id: string) => {
        const plb = team.roster.find((p) => p.id === id);
        if (plb) return {player: plb, isMinor: false};
        const milb = (team.minorRoster ?? []).find((p) => p.id === id);
        if (milb) return {player: milb, isMinor: true};
        return null;
      };

      const refA = findInOrg(playerAId);
      const refB = findInOrg(playerBId);
      if (!refA || !refB) {
        gameAudio.playErrorBuzz();
        return {
          ok: false,
          message: 'Both players must be on your club roster to swap.',
        };
      }

      // Case 1: One PLB + One MiLB -> execute official Pro roster Call-Up / Send-Down swap
      if (refA.isMinor !== refB.isMinor) {
        const minorP = refA.isMinor ? refA.player : refB.player;
        const plbP = refA.isMinor ? refB.player : refA.player;
        const res = executeRosterSwapMove(draft, minorP.id, plbP.id);
        if (!res.ok) {
          gameAudio.playErrorBuzz();
          return res;
        }
        recalcTeamRatings(team);
        setSeason(draft);
        persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
        gameAudio.playConfirmSelect();
        return {
          ok: true,
          message: res.message,
        };
      }

      if (refA.isMinor && refB.isMinor) {
        gameAudio.playErrorBuzz();
        return {
          ok: false,
          message: 'Both players are in the Minor Leagues.',
        };
      }

      const pA = refA.player;
      const pB = refB.player;
      const aIsPitcher =
        pA.role === 'SP' || pA.role === 'RP' || pA.role === 'CL';
      const bIsPitcher =
        pB.role === 'SP' || pB.role === 'RP' || pB.role === 'CL';

      if (aIsPitcher !== bIsPitcher) {
        gameAudio.playErrorBuzz();
        return {
          ok: false,
          message: 'Cannot swap a hitter directly with a pitcher on the active Pro roster.',
        };
      }

      // Case 2: Both PLB Hitters
      if (!aIsPitcher) {
        if (pA.lineupSlot !== null && pB.lineupSlot !== null) {
          const tmp = pA.lineupSlot;
          pA.lineupSlot = pB.lineupSlot;
          pB.lineupSlot = tmp;
          recalcTeamRatings(team);
          const msg = `Swapped batting order spots: ${pA.name} (#${pA.lineupSlot}) ⇄ ${pB.name} (#${pB.lineupSlot}).`;
          draft.lastSimSummary = msg;
          setSeason(draft);
          gameAudio.playConfirmSelect();
          return {ok: true, message: msg};
        }

        if (pA.lineupSlot !== null || pB.lineupSlot !== null) {
          const starter = pA.lineupSlot !== null ? pA : pB;
          const bench = pA.lineupSlot !== null ? pB : pA;
          const slot = starter.lineupSlot;
          starter.lineupSlot = null;
          starter.role = 'BENCH';
          bench.lineupSlot = slot;
          bench.role = 'STARTER';
          if (team.defensiveAssignments) {
            for (const pos of Object.keys(
              team.defensiveAssignments,
            ) as FieldPosition[]) {
              if (team.defensiveAssignments[pos] === starter.id) {
                team.defensiveAssignments[pos] = bench.id;
                break;
              }
            }
          }
          syncTeamDefensiveAssignments(team);
          recalcTeamRatings(team);
          const msg = `Lineup Swap: Promoted ${bench.name} into lineup slot #${slot} and moved ${starter.name} to Bench.`;
          draft.lastSimSummary = msg;
          setSeason(draft);
          gameAudio.playConfirmSelect();
          return {ok: true, message: msg};
        }

        gameAudio.playErrorBuzz();
        return {
          ok: false,
          message: 'Both hitters are currently on the bench.',
        };
      }

      // Case 3: Both PLB Pitchers (supports 6+ SPs cleanly without forcing SP->RP!)
      if (pA.role === 'SP' && pB.role === 'SP') {
        const tmpRot = pA.rotationSlot;
        const tmpBp = pA.bullpenSlot ?? null;
        pA.rotationSlot = pB.rotationSlot;
        pA.bullpenSlot = pB.bullpenSlot ?? null;
        pB.rotationSlot = tmpRot;
        pB.bullpenSlot = tmpBp;
        normalizePitchingStaffSlotsPreserveRoles(team);
        recalcTeamRatings(team);
        const labelA = pA.rotationSlot ? `SP${pA.rotationSlot}` : 'SP·LR';
        const labelB = pB.rotationSlot ? `SP${pB.rotationSlot}` : 'SP·LR';
        const msg = `Swapped pitching slots: ${pA.name} (${labelA}) ⇄ ${pB.name} (${labelB}).`;
        draft.lastSimSummary = msg;
        setSeason(draft);
        gameAudio.playConfirmSelect();
        return {ok: true, message: msg};
      }

      if (pA.role === 'SP' || pB.role === 'SP') {
        const sp = pA.role === 'SP' ? pA : pB;
        const rel = pA.role === 'SP' ? pB : pA;
        if (sp.rotationSlot !== null) {
          const rotSlot = sp.rotationSlot;
          const prevRelRole = rel.role;
          const prevRelPos = rel.position;
          rel.role = 'SP';
          rel.position = 'SP';
          rel.rotationSlot = rotSlot;
          rel.bullpenSlot = null;
          sp.role = prevRelRole === 'CL' ? 'CL' : 'RP';
          sp.position = prevRelPos === 'CL' ? 'CL' : 'RP';
          sp.rotationSlot = null;
          normalizePitchingStaffSlotsPreserveRoles(team);
          recalcTeamRatings(team);
          const msg = `Pitching Staff Swap: Moved ${rel.name} into SP${rotSlot} and shifted ${sp.name} to ${sp.role}.`;
          draft.lastSimSummary = msg;
          setSeason(draft);
          gameAudio.playConfirmSelect();
          return {ok: true, message: msg};
        }
        // Extra SP in bullpen <-> RP/CL: swap bullpen slots cleanly while preserving SP identity
        const tmpBp = sp.bullpenSlot ?? 1;
        sp.bullpenSlot = rel.bullpenSlot ?? 2;
        rel.bullpenSlot = tmpBp;
        normalizePitchingStaffSlotsPreserveRoles(team);
        recalcTeamRatings(team);
        const msg = `Swapped Bullpen Order: ${sp.name} (SP·LR) ⇄ ${rel.name} (${rel.role}).`;
        draft.lastSimSummary = msg;
        setSeason(draft);
        gameAudio.playConfirmSelect();
        return {ok: true, message: msg};
      }

      if (pA.role === 'CL' || pB.role === 'CL') {
        const cl = pA.role === 'CL' ? pA : pB;
        const rp = pA.role === 'CL' ? pB : pA;
        cl.role = 'RP';
        cl.position = 'RP';
        rp.role = 'CL';
        rp.position = 'CL';
        recalcTeamRatings(team);
        const msg = `Bullpen Swap: Named ${rp.name} as Closer (CL) and moved ${cl.name} to Setup/Relief (RP).`;
        draft.lastSimSummary = msg;
        setSeason(draft);
        gameAudio.playConfirmSelect();
        return {ok: true, message: msg};
      }

      gameAudio.playErrorBuzz();
      return {ok: false, message: 'No pitching role change needed.'};
    },
    [persistSeasonToActiveSlot],
  );

  const handleSimulateToAllStar = useCallback(async () => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current) return;
    if (
      current.dilemmaState?.activeDilemma ||
      current.leagueWire?.activeUrgentOfferId ||
      current.leagueWire?.activeInterviewId
    ) {
      gameAudio.playErrorBuzz();
      return;
    }
    if (
      current.phase !== 'REGULAR' ||
      current.currentDayIndex >= current.allStarDayIndex
    ) {
      setSelectedDayIndex(current.allStarDayIndex);
      setIsAllStarModalOpen(true);
      return;
    }
    if (triggerSimInjuryLockoutBlock(current)) return;

    const initialTotalDays = Math.max(
      1,
      current.allStarDayIndex - current.currentDayIndex,
    );
    simBusyRef.current = true;
    setSimBusy(true);
    const runId = ++simRunIdRef.current;
    simCancelRef.current = false;
    setSimProgress({text: `Simulating... Day 0 of ${initialTotalDays}`});
    setSimInjuryLockoutPulse(false);
    setLiveGame(null);
    setAutoPlay(false);

    try {
      await yieldToUI();
      if (!isSimRunActive(runId) || simCancelRef.current) return;

      const base = seasonRef.current;
      if (!base) return;
      const draft = cloneSeason(base);
      clearLastDilemmaResolution(draft);
      const targetAllStarIdx = draft.allStarDayIndex;
      const totalDays = Math.max(1, targetAllStarIdx - draft.currentDayIndex);
      let lastYield = performance.now();
      let pausedUrgent = false;
      let pausedForInjury = false;
      let cancelled = false;
      let lastRes: Partial<Parameters<typeof syncGameStateFromSeason>[1]> = {};
      let guard = 0;
      while (
        draft.phase === 'REGULAR' &&
        draft.currentDayIndex < targetAllStarIdx &&
        guard < 160
      ) {
        if (!isSimRunActive(runId)) return;
        if (simCancelRef.current) {
          cancelled = true;
          break;
        }
        if (guard > 0 && checkMidSimInjuryPause(draft)) {
          pausedForInjury = true;
          break;
        }
        guard++;
        const r = simulateActiveDay(draft, assistOn, false);
        lastRes = {...lastRes, ...r};
        if (
          r.reachedProspectRelease ||
          r.scoutingReadyAlert ||
          Boolean(getPendingScoutingReadyAlert(draft))
        ) {
          await commitTimeSlicedSim(runId, draft, {
            selectedDayIndex: draft.currentDayIndex,
            syncMeta: {scoutingReadyAlert: true},
            persist: {toastMode: 'silent'},
            onAfterSetState: () => {
              goToSeason('CLUBHOUSE');
            },
          });
          return;
        }
        if (
          r.triggeredDilemma ||
          draft.dilemmaState?.activeDilemma ||
          r.triggeredIncomingOfferId ||
          r.triggeredInterviewId ||
          draft.leagueWire?.activeUrgentOfferId ||
          draft.leagueWire?.activeInterviewId
        ) {
          pausedUrgent = true;
          break;
        }
        if (checkMidSimInjuryPause(draft)) {
          pausedForInjury = true;
          break;
        }
        if (performance.now() - lastYield > 12) {
          if (!isSimRunActive(runId)) return;
          setSimProgress((prev) => ({
            text: `Simulating... Day ${guard} of ${totalDays}`,
            cancelling: prev?.cancelling || simCancelRef.current,
          }));
          await yieldToUI();
          lastYield = performance.now();
          if (!isSimRunActive(runId)) return;
        }
      }
      if (pausedForInjury) {
        await commitTimeSlicedSim(runId, draft, {
          selectedDayIndex: draft.currentDayIndex,
          persist: {toastMode: 'silent'},
          onAfterSetState: () => {
            setSimInjuryLockoutPulse(true);
            gameAudio.playErrorBuzz();
            const lock = getUserLineupInjuryLockout(draft);
            showLineupToast(
              `Sim paused — INJURY LOCKOUT: Replace ${lock.summaryNames}`,
            );
          },
        });
        return;
      }
      if (pausedUrgent) {
        await commitTimeSlicedSim(runId, draft, {
          selectedDayIndex: draft.currentDayIndex,
          syncMeta: {
            triggeredDilemma: draft.dilemmaState?.activeDilemma,
            triggeredIncomingOfferId: draft.leagueWire?.activeUrgentOfferId,
            triggeredInterviewId: draft.leagueWire?.activeInterviewId,
          },
          persist: {toastMode: 'silent'},
        });
        return;
      }
      if (cancelled && draft.currentDayIndex < targetAllStarIdx) {
        await commitTimeSlicedSim(runId, draft, {
          selectedDayIndex: draft.currentDayIndex,
          syncMeta: lastRes,
          persist: {toastMode: 'silent'},
        });
        return;
      }
      if (!draft.allStar?.rostersSelected) {
        selectAllStarRosters(draft);
      }
      draft.lastSimSummary = `Mid-Summer All-Star Game has arrived! Inspect East & West All-Star rosters, watch Game Day, or simulate the game.`;
      await commitTimeSlicedSim(runId, draft, {
        selectedDayIndex: draft.allStarDayIndex,
        syncMeta: {reachedAllStar: true},
        persist: {toastMode: 'auto', reason: 'Game Complete'},
        onAfterSetState: () => {
          setIsAllStarModalOpen(true);
        },
      });
    } catch (err) {
      console.error('[SimLoopError]', err);
      if (mountedRef.current) {
        showStatusToast(
          'Simulation stopped; no changes were applied',
          'error',
        );
        gameAudio.playErrorBuzz();
      }
    } finally {
      if (simRunIdRef.current === runId) {
        simCancelRef.current = false;
        simBusyRef.current = false;
        if (mountedRef.current) {
          setSimBusy(false);
          setSimProgress(null);
        }
      }
    }
  }, [
    assistOn,
    isSimRunActive,
    commitTimeSlicedSim,
    goToSeason,
    triggerSimInjuryLockoutBlock,
    checkMidSimInjuryPause,
    showLineupToast,
    showStatusToast,
  ]);

  const handleSimulateAllStarNow = useCallback(() => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current) return;
    setLiveGame(null);
    setAutoPlay(false);
    const draft = cloneSeason(current);
    if (draft.allStar?.played) return;
    simulateAllStarGameNow(draft, assistOn);
    if (draft.currentDayIndex === draft.allStarDayIndex) {
      simulateActiveDay(draft, assistOn, true, true);
    }
    setSeason(draft);
    setSelectedDayIndex(draft.allStarDayIndex);
    syncGameStateFromSeason(draft, {allStarSimulated: true});
    persistSeasonToActiveSlot(draft, {
      toastMode: 'auto',
      reason: 'Game Complete',
    });
  }, [assistOn, syncGameStateFromSeason, persistSeasonToActiveSlot]);

  // --- ROSTER MANAGEMENT & BATTING ORDER HANDLERS (DEFENSIVE-POSITION SAFE) ---
  const handleSwapLineupPlayers = useCallback(
    (playerAId: string, playerBId: string) => {
      const current = seasonRef.current;
      if (!current || playerAId === playerBId) return;
      const draft = cloneSeason(current);
      const team = draft.teams[draft.userTeamId];
      if (!team) return;

      const pA = team.roster.find((p) => p.id === playerAId);
      const pB = team.roster.find((p) => p.id === playerBId);
      if (!pA || !pB) return;

      // Case 1: Starter <-> Starter exact batting slot swap (preserves defensive positions!)
      if (pA.lineupSlot !== null && pB.lineupSlot !== null) {
        const tmp = pA.lineupSlot;
        pA.lineupSlot = pB.lineupSlot;
        pB.lineupSlot = tmp;
        recalcTeamRatings(team);
        setSeason(draft);
        persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
        showLineupToast(
          `Swapped #${pA.lineupSlot} ${pA.name} ⇄ #${pB.lineupSlot} ${pB.name}`,
        );
        gameAudio.playConfirmSelect();
        return;
      }

      // Case 2: Starter <-> Healthy Bench swap (cleanly transfers defensive slot!)
      if (pA.lineupSlot !== null || pB.lineupSlot !== null) {
        const starter = pA.lineupSlot !== null ? pA : pB;
        const benchP = pA.lineupSlot !== null ? pB : pA;
        if (isPlayerInjured(benchP)) {
          gameAudio.playErrorBuzz();
          return;
        }
        const targetSlot = starter.lineupSlot!;
        const currentDef = syncTeamDefensiveAssignments(team);

        starter.lineupSlot = null;
        starter.role = 'BENCH';
        benchP.lineupSlot = targetSlot;
        benchP.role = 'STARTER';

        const activeStarterIds = team.roster
          .filter((p) => p.lineupSlot !== null)
          .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99))
          .map((p) => p.id);

        const reconciled = reconcileDefensiveMapForBenchSwap(
          currentDef,
          starter.id,
          benchP.id,
          activeStarterIds,
          team.roster,
        );
        team.defensiveAssignments = reconciled.assignments;
        syncTeamDefensiveAssignments(team);
        recalcTeamRatings(team);
        setSeason(draft);
        persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
        const posLabel = reconciled.transferredPos
          ? ` (${reconciled.transferredPos})`
          : '';
        showLineupToast(
          `Swapped ${benchP.name} into #${targetSlot}${posLabel}`,
        );
        gameAudio.playConfirmSelect();
      }
    },
    [showLineupToast, persistSeasonToActiveSlot],
  );

  const handleSwapPitchingStaffPlayers = useCallback(
    (pitcherAId: string, pitcherBId: string) => {
      const current = seasonRef.current;
      if (!current || pitcherAId === pitcherBId) return;
      const draft = cloneSeason(current);
      const team = draft.teams[draft.userTeamId];
      if (!team) return;

      const idxA = team.roster.findIndex((p) => p.id === pitcherAId);
      const idxB = team.roster.findIndex((p) => p.id === pitcherBId);
      if (idxA < 0 || idxB < 0) return;

      const pA = team.roster[idxA];
      const pB = team.roster[idxB];
      if (!isPitcherPlayerSafe(pA) || !isPitcherPlayerSafe(pB)) return;

      // Normalize active rotation (up to 5 SPs) and bullpen (CL/RP + extra 6th+ SPs)
      normalizePitchingStaffSlotsPreserveRoles(team);
      const {rotation: curRot} = partitionPitchingStaff(team.roster);
      const rotSet = new Set(curRot.map((p) => p.id));
      const aInRot = rotSet.has(pA.id);
      const bInRot = rotSet.has(pB.id);

      let toastMsg = '';

      if (aInRot && bInRot) {
        // Active Rotation SP <-> Active Rotation SP (swapping into SP1 immediately updates NEXT!)
        const tmpSlot = pA.rotationSlot;
        pA.rotationSlot = pB.rotationSlot;
        pB.rotationSlot = tmpSlot;
        team.rotationIndex = 0;
        [team.roster[idxA], team.roster[idxB]] = [
          team.roster[idxB],
          team.roster[idxA],
        ];
        toastMsg = `Swapped SP${pA.rotationSlot} ${pA.name} ⇄ SP${pB.rotationSlot} ${pB.name}`;
      } else if (aInRot || bInRot) {
        // Active Rotation SP <-> Bullpen arm (either an extra SP·LR or an RP/CL)
        const rotSp = aInRot ? pA : pB;
        const bpArm = aInRot ? pB : pA;
        const targetRotSlot = rotSp.rotationSlot ?? 5;
        const targetBpSlot = bpArm.bullpenSlot ?? 1;

        if (bpArm.role === 'SP') {
          // SP in Rotation <-> Extra SP in Bullpen: BOTH keep SP role & position!
          bpArm.rotationSlot = targetRotSlot;
          bpArm.bullpenSlot = null;
          rotSp.rotationSlot = null;
          rotSp.bullpenSlot = targetBpSlot;
          toastMsg = `Swapped ${bpArm.name} into SP${targetRotSlot} ⇄ ${rotSp.name} to SP·LR`;
        } else {
          // SP in Rotation <-> RP/CL in Bullpen
          const relRole: 'CL' | 'RP' = bpArm.role === 'CL' ? 'CL' : 'RP';
          bpArm.role = 'SP';
          bpArm.position = 'SP';
          bpArm.rotationSlot = targetRotSlot;
          bpArm.bullpenSlot = null;

          rotSp.role = relRole;
          rotSp.position = relRole;
          rotSp.rotationSlot = null;
          rotSp.bullpenSlot = targetBpSlot;
          toastMsg = `Swapped ${bpArm.name} into SP${targetRotSlot} ⇄ ${rotSp.name} to ${relRole}`;
        }

        team.rotationIndex = 0;
        [team.roster[idxA], team.roster[idxB]] = [
          team.roster[idxB],
          team.roster[idxA],
        ];
      } else {
        // Bullpen <-> Bullpen: CL <-> RP cleanly swaps Closer designation; RP <-> RP stays freshness-sorted
        if (
          (pA.role === 'CL' || pB.role === 'CL') &&
          pA.role !== 'SP' &&
          pB.role !== 'SP'
        ) {
          const prevRoleA = pA.role;
          const prevPosA = pA.position;
          pA.role = pB.role;
          pA.position = pB.position;
          pB.role = prevRoleA;
          pB.position = prevPosA;
          const newCloser = pA.role === 'CL' ? pA : pB;
          const formerCloser = pA.role === 'CL' ? pB : pA;
          toastMsg = `Bullpen Swap: ${newCloser.name} named CL ⇄ ${formerCloser.name} to RP`;
        } else {
          showStatusToast(
            'Bullpen arms auto-sort by freshness (Stamina %) — swap with CL or an SP1–SP5 slot to change roles.',
            'info',
          );
          gameAudio.playCrispClick();
          return;
        }
      }

      normalizePitchingStaffSlotsPreserveRoles(team);
      recalcTeamRatings(team);
      draft.lastSimSummary = toastMsg;
      setSeason(draft);
      persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
      showLineupToast(toastMsg);
      gameAudio.playConfirmSelect();
    },
    [showLineupToast, showStatusToast, persistSeasonToActiveSlot],
  );

  const handleSmartOrderLineup = useCallback(() => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    const team = draft.teams[draft.userTeamId];
    if (!team) return;
    const starters = team.roster
      .filter((p) => p.lineupSlot !== null)
      .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99));
    if (starters.length === 0) return;

    const smartIds = computeSmartBattingOrderIds(starters);
    const currentDef = {...syncTeamDefensiveAssignments(team)};
    applyOrderedStarterLineup(team, smartIds, currentDef);
    recalcTeamRatings(team);
    setSeason(draft);
    showLineupToast('Auto-ordered #1–#9 batting lineup (defense preserved)');
    gameAudio.playPowerupChime();
  }, [showLineupToast]);

  const handleSwapStarterBench = useCallback(
    (benchPlayerId: string) => {
      const current = seasonRef.current;
      if (!current) return;
      const team = current.teams[current.userTeamId];
      if (!team) return;
      const benchP = team.roster.find((p) => p.id === benchPlayerId);
      if (!benchP || isPlayerInjured(benchP)) {
        gameAudio.playErrorBuzz();
        return;
      }
      const starters = team.roster
        .filter((p) => p.lineupSlot !== null)
        .sort((a, b) => a.overall - b.overall);
      const lowestStarter =
        starters.find((s) => s.position === benchP.position) ?? starters[0];
      if (!lowestStarter) return;
      handleSwapLineupPlayers(lowestStarter.id, benchP.id);
    },
    [handleSwapLineupPlayers],
  );

  const handleAutoReplaceInjuredUserClub = useCallback(() => {
    const curSeason = seasonRef.current;
    if (!curSeason) return;
    const draft = cloneSeason(curSeason);
    const uTeam = draft.teams[draft.userTeamId];
    if (!uTeam) return;

    let opposingStarter: Player | null = null;
    const todayCal = draft.calendarDays[draft.currentDayIndex];
    if (
      todayCal &&
      !todayCal.isOffDay &&
      !todayCal.isDraftDay &&
      !todayCal.isAllStarDay
    ) {
      const todayUserGameId = todayCal.gameIds.find((gId) => {
        const g = draft.games[gId];
        return (
          g &&
          !g.played &&
          (g.awayTeamId === draft.userTeamId ||
            g.homeTeamId === draft.userTeamId)
        );
      });
      if (todayUserGameId) {
        const g = draft.games[todayUserGameId];
        const oppTeamId =
          g.awayTeamId === draft.userTeamId ? g.homeTeamId : g.awayTeamId;
        opposingStarter = getScheduledStartingPitcher(draft.teams[oppTeamId]);
      }
    }

    const res = autoReplaceInjuredLineupAndPitcher(uTeam, opposingStarter);
    recalcTeamRatings(uTeam);
    const notes = [
      ...res.replacedBatters,
      ...(res.replacedPitcher ? [`SP: ${res.replacedPitcher}`] : []),
    ];
    if (notes.length > 0) {
      draft.lastSimSummary = `Injury Replacement Applied: ${notes.join(' · ')}.`;
    }
    setSeason(draft);
    setSimInjuryLockoutPulse(false);

    if (notes.length > 0) {
      showLineupToast(`Replaced injured: ${notes.join(' · ')}`);
      gameAudio.playConfirmSelect();
    } else {
      showLineupToast('All starters and scheduled SP are healthy');
      gameAudio.playCrispClick();
    }
  }, [showLineupToast]);

  const handleAutoOptimize = useCallback(() => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    const team = draft.teams[draft.userTeamId];
    if (!team) return;
    optimizeTeamRoster(team);
    setSeason(draft);
    gameAudio.playPowerupChime();
  }, []);

  // --- OVERHEAD FIELD DEFENSE HANDLERS ---
  const handleAssignFieldPosition = useCallback(
    (pos: FieldPosition, playerId: string) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const team = draft.teams[draft.userTeamId];
      if (!team) return;
      const res = assignPlayerToFieldPosition(team, pos, playerId);
      if (!res.ok) return;
      recalcTeamRatings(team);
      const assignedPlayer = team.roster.find((p) => p.id === playerId);
      if (assignedPlayer) {
        const fit = evaluateDefensiveFit(assignedPlayer, pos);
        draft.lastSimSummary =
          fit.status === 'natural'
            ? `Field Defense: Assigned ${assignedPlayer.name} to ${pos} (Natural · DEF ${fit.effectiveDefense}).`
            : `Field Defense: Assigned ${assignedPlayer.name} (Nat ${assignedPlayer.position}) to ${pos} — ${fit.label}, Eff DEF ${fit.effectiveDefense}.`;
      }
      setSeason(draft);
      gameAudio.playConfirmSelect();
    },
    [],
  );

  const handleSwapFieldPositions = useCallback(
    (posA: FieldPosition, posB: FieldPosition) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const team = draft.teams[draft.userTeamId];
      if (!team) return;
      const ok = swapFieldPositions(team, posA, posB);
      if (!ok) return;
      recalcTeamRatings(team);
      draft.lastSimSummary = `Field Defense: Swapped ${posA} and ${posB} defensive assignments (Team DEF ${team.teamDefense ?? 65}).`;
      setSeason(draft);
      gameAudio.playConfirmSelect();
    },
    [],
  );

  const handleAutoOptimizeDefense = useCallback(() => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    const team = draft.teams[draft.userTeamId];
    if (!team) return;
    autoOptimizeTeamDefense(team);
    recalcTeamRatings(team);
    const effDef = team.teamDefense ?? 65;
    draft.lastSimSummary = `Optimized defensive positions for active starting 9 (${team.code} Effective DEF ${effDef}).`;
    setSeason(draft);
    persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
    showStatusToast(
      `Optimized defensive positions for active starting 9 (DEF ${effDef})`,
      'success',
    );
    gameAudio.playPowerupChime();
  }, [persistSeasonToActiveSlot, showStatusToast]);

  const handleSetNextStarter = useCallback((playerId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    const team = draft.teams[draft.userTeamId];
    if (!team) return;
    normalizePitchingStaffSlotsPreserveRoles(team);
    const {rotation} = partitionPitchingStaff(team.roster);
    const idx = rotation.findIndex((p) => p.id === playerId);
    if (idx >= 0) {
      if (idx > 0 && rotation[0]) {
        const prevSp1 = rotation[0];
        const chosenSp = rotation[idx];
        const chosenOldSlot = chosenSp.rotationSlot ?? idx + 1;
        chosenSp.rotationSlot = 1;
        prevSp1.rotationSlot = chosenOldSlot;
      }
      team.rotationIndex = 0;
      normalizePitchingStaffSlotsPreserveRoles(team);
      recalcTeamRatings(team);
      draft.lastSimSummary = `Starting Rotation: ${rotation[idx].name} moved to SP1 (NEXT) on the mound.`;
      setSeason(draft);
      gameAudio.playConfirmSelect();
      return;
    }

    const chosen = team.roster.find(
      (p) => p.id === playerId && isPitcherPlayerSafe(p),
    );
    if (!chosen || isPlayerInjured(chosen)) {
      gameAudio.playErrorBuzz();
      return;
    }
    const curSp = rotation[0];
    if (curSp) {
      const prevBpSlot = chosen.bullpenSlot ?? null;
      if (chosen.role === 'SP') {
        // Extra SP from bullpen swaps into SP1 (NEXT) — both stay SP!
        chosen.rotationSlot = 1;
        chosen.bullpenSlot = null;
        curSp.rotationSlot = null;
        curSp.bullpenSlot = prevBpSlot;
      } else {
        const prevRole = chosen.role;
        const prevPos = chosen.position;
        chosen.role = 'SP';
        chosen.position = 'SP';
        chosen.rotationSlot = 1;
        chosen.bullpenSlot = null;
        curSp.role = prevRole;
        curSp.position = prevPos;
        curSp.rotationSlot = null;
        curSp.bullpenSlot = prevBpSlot;
      }
      team.rotationIndex = 0;
      normalizePitchingStaffSlotsPreserveRoles(team);
      recalcTeamRatings(team);
      draft.lastSimSummary = `Pitching Staff: Moved ${chosen.name} into SP1 (NEXT) and shifted ${curSp.name} to bullpen.`;
      setSeason(draft);
      gameAudio.playConfirmSelect();
    }
  }, []);

  const handleSwitchClubInSeason = useCallback((teamId: string) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    if (!draft.teams[teamId]) return;
    draft.userTeamId = teamId;
    if (draft.gmProfile?.contract) {
      draft.gmProfile.contract.teamId = teamId;
    }
    refreshWeeklyDevSnapshots(draft);
    recalculateQueuedScoutingDurations(draft);
    const club = draft.teams[teamId];
    draft.lastSimSummary = `Now managing ${club.city} ${club.mascot} (${club.wins}-${club.losses}).`;
    setSeason(draft);
    setInspectedTeamId(teamId);
    setNegotiationTarget(null);
    setInspectedStaff(null);
    setLastStaffUpgradeFeedback(null);
    setLiveGame(null);
    setAutoPlay(false);
    setCompareSlotAId(null);
    setCompareSlotBId(null);
    setIsClubSwitcherOpen(false);
    setIsGameMenuOpen(false);
    gameAudio.playConfirmSelect();
  }, []);

  // --- FRONT OFFICE, CONTRACT & BALLPARK HANDLERS ---
  const handleOpenNegotiation = useCallback(
    (playerId: string, isFreeAgent: boolean) => {
      gameAudio.playCrispClick();
      setNegotiationTarget({playerId, isFreeAgent});
    },
    [],
  );

  const handleAcceptExtension = useCallback(
    (playerId: string, salaryM: number, years: number) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const team = draft.teams[draft.userTeamId];
      const player =
        team?.roster.find((p) => p.id === playerId) ??
        team?.minorRoster?.find((p) => p.id === playerId);
      if (!team || !player) return;
      const demand = computePlayerContractDemand(
        player,
        team,
        draft.pulse,
        false,
      );
      const res = applyContractExtension(draft, playerId, salaryM, years, demand);
      if (res.ok) {
        setSeason(draft);
        persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
        showStatusToast(res.message, 'success');
        gameAudio.playPowerupChime();
      }
    },
    [persistSeasonToActiveSlot, showStatusToast],
  );

  const handleAcceptFreeAgent = useCallback(
    (
      freeAgentId: string,
      salaryM: number,
      years: number,
      releasePlayerId?: string,
    ) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const res = applyFreeAgentSigning(
        draft,
        freeAgentId,
        salaryM,
        years,
        releasePlayerId,
      );
      if (res.ok) {
        const team = draft.teams[draft.userTeamId];
        if (team) {
          recalcTeamRatings(team);
          const signedPlayer = team.roster.find((p) => p.id === freeAgentId);
          if (signedPlayer) {
            publishFreeAgentSigningToWire(
              draft,
              team,
              signedPlayer,
              salaryM,
              years,
            );
          }
        }
        setSeason(draft);
        showStatusToast(res.message, 'success');
        gameAudio.playPowerupChime();
      } else {
        showStatusToast(res.message, 'error');
        gameAudio.playErrorBuzz();
      }
    },
    [showStatusToast],
  );

  const handleNegotiationWalkAway = useCallback(
    (playerId: string, isFreeAgent: boolean, wasLowball: boolean) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      applyNegotiationWalkAway(draft, playerId, isFreeAgent, wasLowball);
      setSeason(draft);
      gameAudio.playErrorBuzz();
    },
    [],
  );

  const handleUpdateTicketPrice = useCallback((priceCr: number) => {
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    applyTicketPriceUpdate(draft, priceCr);
    setSeason(draft);
    gameAudio.playCrispClick();
  }, []);

  const handleUpgradeFacility = useCallback(
    (key: FacilityKey) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const res = applyFacilityUpgrade(draft, key);
      if (res.ok) {
        setSeason(draft);
        gameAudio.playLevelUpStinger();
        persistSeasonToActiveSlot(draft, {
          toastMode: 'auto',
          reason: 'Facility Upgraded',
        });
      } else {
        gameAudio.playErrorBuzz();
      }
    },
    [persistSeasonToActiveSlot],
  );

  const handleHireStaff = useCallback(
    (role: StaffRole, candidateId: string) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const res = hireStaffReplacement(draft, role, candidateId);
      if (res.ok) {
        if (role === 'HEAD_SCOUT') {
          recalculateQueuedScoutingDurations(draft);
        }
        setSeason(draft);
        showStatusToast(res.message, 'success');
        gameAudio.playLevelUpStinger();
      } else {
        showStatusToast(res.message, 'error');
        gameAudio.playErrorBuzz();
      }
    },
    [showStatusToast],
  );

  const handleUpgradeStaff = useCallback(
    (role: StaffRole) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const res = investInStaffUpgrade(draft, role);
      if (res.ok) {
        if (role === 'HEAD_SCOUT') {
          recalculateQueuedScoutingDurations(draft);
        }
        const upgradedMember = getStaffByRole(
          draft.teams[draft.userTeamId]?.staff,
          role,
        );
        const feedbackText =
          typeof res.gradeGain === 'number' && typeof res.newLevel === 'number'
            ? `+${res.gradeGain} grade, now Lv ${res.newLevel}${res.specialtyUnlocked ? ' · Premier specialty unlocked!' : ''}`
            : res.message;
        setLastStaffUpgradeFeedback({
          role,
          memberId: upgradedMember?.id,
          text: feedbackText,
          timestamp: Date.now(),
        });
        setSeason(draft);
        showStatusToast(feedbackText, 'success');
        gameAudio.playLevelUpStinger();
      } else {
        showStatusToast(res.message, 'error');
        gameAudio.playErrorBuzz();
      }
    },
    [showStatusToast],
  );

  const handleRefreshStaffMarket = useCallback(
    (role: StaffRole) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const res = refreshStaffMarket(draft, role);
      if (res.ok) {
        setSeason(draft);
        showStatusToast(res.message, 'success');
        gameAudio.playConfirmSelect();
      } else {
        showStatusToast(res.message, 'error');
        gameAudio.playErrorBuzz();
      }
    },
    [showStatusToast],
  );

  // --- DAILY / WEEKLY / SEASON TASKS MANUAL CLAIM & VISIBILITY ROLLOVER ---
  const handleClaimTask = useCallback(
    (scope: TaskScope, taskId: AnyTaskId) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const res = claimTask(draft, scope, taskId);
      if (!res.ok) return;
      setSeason(draft);
      void persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
      showStatusToast(`+${res.amount} TP claimed`, 'success');
      gameAudio.playCoinPickup();
    },
    [persistSeasonToActiveSlot, showStatusToast],
  );

  const handleClaimAllScope = useCallback(
    (scope: TaskScope) => {
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const total = claimAll(draft, scope);
      if (total <= 0) return;
      setSeason(draft);
      void persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
      showStatusToast(`+${total} TP claimed`, 'success');
      gameAudio.playPowerupChime();
    },
    [persistSeasonToActiveSlot, showStatusToast],
  );

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const prevDayKey = current.trainingPoints?.daily?.dayKey ?? null;
      const prevWeekKey = current.trainingPoints?.weekly?.key ?? null;
      const prevSeasonKey = current.trainingPoints?.season?.key ?? null;
      const prevBalance = current.trainingPoints?.balance ?? null;
      const prevTaskCount = current.trainingPoints?.daily?.tasks?.length ?? 0;
      const prevWeeklyCount = current.trainingPoints?.weekly?.tasks?.length ?? 0;
      const prevSeasonCount = current.trainingPoints?.season?.tasks?.length ?? 0;
      const marked = markLoginBonusAvailable(draft);
      ensureWeeklyTasks(draft);
      ensureSeasonTasks(draft);
      const changed =
        marked ||
        draft.trainingPoints?.daily?.dayKey !== prevDayKey ||
        draft.trainingPoints?.weekly?.key !== prevWeekKey ||
        draft.trainingPoints?.season?.key !== prevSeasonKey ||
        draft.trainingPoints?.balance !== prevBalance ||
        (draft.trainingPoints?.daily?.tasks?.length ?? 0) !== prevTaskCount ||
        (draft.trainingPoints?.weekly?.tasks?.length ?? 0) !== prevWeeklyCount ||
        (draft.trainingPoints?.season?.tasks?.length ?? 0) !== prevSeasonCount;
      if (!changed) return;
      setSeason(draft);
      void persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [persistSeasonToActiveSlot]);

  const handleOpenStaffProfile = useCallback(
    (member: StaffMember, teamId?: string, isMarketCandidate?: boolean) => {
      gameAudio.playCrispClick();
      setInspectedStaff({member, teamId, isMarketCandidate});
    },
    [],
  );

  const handleAdvanceOffseasonDay = useCallback(() => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current || current.phase !== 'OFFSEASON') return;
    const prevWeek = current.offseasonWeek ?? 1;
    const draft = cloneSeason(current);
    const res = advanceOffseasonDays(draft, 1);
    setSeason(draft);
    persistSeasonToActiveSlot(draft, {toastMode: 'silent'});
    if (res.reachedEndOfOffseason) {
      showStatusToast(
        `${draft.year} Off-Season Week 8 complete — ready for Opening Day!`,
        'info',
      );
      gameAudio.playLevelUpStinger();
    } else if (res.currentWeek > prevWeek) {
      showStatusToast(
        `Off-Season · Week ${res.currentWeek} of ${OFFSEASON_TOTAL_WEEKS}`,
        'info',
      );
      gameAudio.playConfirmSelect();
    } else {
      gameAudio.playCrispClick();
    }
  }, [persistSeasonToActiveSlot, showStatusToast]);

  const handleAdvanceOffseasonWeek = useCallback(() => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current || current.phase !== 'OFFSEASON') return;
    const draft = cloneSeason(current);
    const res = advanceOffseasonDays(draft, 7);
    setSeason(draft);
    persistSeasonToActiveSlot(draft, {
      toastMode: 'auto',
      reason: `Off-Season Wk ${res.currentWeek}/${OFFSEASON_TOTAL_WEEKS}`,
    });
    if (res.reachedEndOfOffseason) {
      gameAudio.playLevelUpStinger();
    } else {
      gameAudio.playConfirmSelect();
    }
  }, [persistSeasonToActiveSlot]);

  const handleFinishOffseason = useCallback(() => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current || current.phase !== 'OFFSEASON') return;
    const draft = cloneSeason(current);
    const res = completeOffseasonAndStartRegularSeason(draft);
    levelStartScoreRef.current = draft.ledgerScore;
    prevLevelRef.current = 1;
    runWonRef.current = false;

    setSeason(draft);
    setSelectedDayIndex(0);
    setLiveGame(null);
    setAutoPlay(false);
    setMainTab('SEASON');
    setSeasonSubTab('CLUBHOUSE');
    setClubhouseSubView('HUB');
    setLeagueSubTab('STANDINGS');
    clearAllModals();
    setGameState({
      status: 'PLAYING',
      level: 1,
      score: draft.ledgerScore,
    });
    persistSeasonToActiveSlot(draft, {
      toastMode: res.departedUserNames.length > 0 ? 'silent' : 'auto',
      reason: `${draft.year} Opening Day`,
    });
    if (res.departedUserNames.length > 0) {
      showStatusToast(
        `${draft.year} Opening Day! ${res.departedUserNames.length} unextended ${res.departedUserNames.length === 1 ? 'player' : 'players'} entered Free Agency.`,
        'info',
      );
    }
    if (sdk) {
      sdk.startGame();
    }
    gameAudio.playLevelUpStinger();
  }, [sdk, clearAllModals, persistSeasonToActiveSlot, showStatusToast]);

  const handleContinueNextSeason = useCallback(() => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    advanceToNextSeason(draft);
    levelStartScoreRef.current = draft.ledgerScore;
    prevLevelRef.current = 1;
    runWonRef.current = false;

    setSeason(draft);
    setSelectedDayIndex(0);
    setLiveGame(null);
    setAutoPlay(false);
    setMainTab('SEASON');
    setSeasonSubTab('CLUBHOUSE');
    setClubhouseSubView('HUB');
    setLeagueSubTab('STANDINGS');
    setOpenBoxScoreGame(null);
    setNegotiationTarget(null);
    setRosterSwapTarget(null);
    setInspectedPlayer(null);
    setCompletedTradeGrade(null);
    setTradeCompareOffer(null);
    setInspectedInterviewId(null);
    setInspectedStaff(null);
    setIsFinaleOpen(false);
    setIsGMOffersModalOpen(false);
    setGameState({
      status: 'PLAYING',
      level: 1,
      score: draft.ledgerScore,
    });
    persistSeasonToActiveSlot(draft, {
      toastMode: 'auto',
      reason:
        draft.phase === 'OFFSEASON'
          ? `${draft.year} Off-Season`
          : `${draft.year} Season`,
    });
    if (sdk) {
      sdk.startGame();
    }
    gameAudio.playLevelUpStinger();
  }, [sdk, persistSeasonToActiveSlot]);

  const handleHonorContractAndAdvance = useCallback(() => {
    if (simBusyRef.current) return;
    const current = seasonRef.current;
    if (!current) return;
    const draft = cloneSeason(current);
    honorCurrentGMContract(draft);
    advanceToNextSeason(draft);
    levelStartScoreRef.current = draft.ledgerScore;
    prevLevelRef.current = 1;
    runWonRef.current = false;

    setSeason(draft);
    setSelectedDayIndex(0);
    setInspectedTeamId(draft.userTeamId);
    setLiveGame(null);
    setAutoPlay(false);
    setMainTab('SEASON');
    setSeasonSubTab('CLUBHOUSE');
    setClubhouseSubView('HUB');
    setLeagueSubTab('STANDINGS');
    clearAllModals();
    setGameState({
      status: 'PLAYING',
      level: 1,
      score: draft.ledgerScore,
    });
    persistSeasonToActiveSlot(draft, {
      toastMode: 'auto',
      reason:
        draft.phase === 'OFFSEASON'
          ? `${draft.year} Off-Season`
          : `${draft.year} Season`,
    });
    if (sdk) {
      sdk.startGame();
    }
    gameAudio.playLevelUpStinger();
  }, [sdk, clearAllModals, persistSeasonToActiveSlot]);

  const handleAcceptGMOfferAndAdvance = useCallback(
    (offerId: string) => {
      if (simBusyRef.current) return;
      const current = seasonRef.current;
      if (!current) return;
      const draft = cloneSeason(current);
      const res = acceptGMContractOffer(draft, offerId);
      if (!res.ok) {
        gameAudio.playErrorBuzz();
        return;
      }
      advanceToNextSeason(draft);
      if (res.switchedClub) {
        recalculateQueuedScoutingDurations(draft);
        draft.lastSimSummary = res.message;
      }
      levelStartScoreRef.current = draft.ledgerScore;
      prevLevelRef.current = 1;
      runWonRef.current = false;

      setSeason(draft);
      setSelectedDayIndex(0);
      setInspectedTeamId(draft.userTeamId);
      setLiveGame(null);
      setAutoPlay(false);
      setMainTab('SEASON');
      setSeasonSubTab('CLUBHOUSE');
      setClubhouseSubView('HUB');
      setLeagueSubTab('STANDINGS');
      clearAllModals();
      setGameState({
        status: 'PLAYING',
        level: 1,
        score: draft.ledgerScore,
      });
      persistSeasonToActiveSlot(draft, {
        toastMode: 'auto',
        reason:
          draft.phase === 'OFFSEASON'
            ? `${draft.year} Off-Season`
            : `${draft.year} Season`,
      });
      if (sdk) {
        sdk.startGame();
      }
      if (res.brokeContract) {
        gameAudio.playFootstepWood();
      } else {
        gameAudio.playLevelUpStinger();
      }
    },
    [sdk, clearAllModals, persistSeasonToActiveSlot],
  );

  // --- KEYBOARD SHORTCUTS (ALWAYS ACTIVE ON EVERY DEVICE) ---
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (simBusyRef.current) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.isContentEditable ||
        target?.closest('input, textarea, select')
      ) {
        return;
      }

      if (viewMode !== 'DASHBOARD') {
        if (e.key === 'Escape') {
          if (backupModalState) {
            e.preventDefault();
            setBackupModalState(null);
            return;
          }
          if (isHowToPlayOpen) {
            e.preventDefault();
            setIsHowToPlayOpen(false);
          }
        }
        return;
      }

      if (e.key === 'Escape') {
        if (backupModalState) {
          e.preventDefault();
          setBackupModalState(null);
          return;
        }
        // Topmost layered overlays first: Player Card (z-80) -> Trade Compare (z-65) -> Trade Offer / Inbox (z-50)
        if (inspectedPlayer) {
          e.preventDefault();
          setInspectedPlayer(null);
          return;
        }
        if (completedTradeGrade) {
          e.preventDefault();
          setCompletedTradeGrade(null);
          return;
        }
        if (tradeCompareOffer) {
          e.preventDefault();
          setTradeCompareOffer(null);
          return;
        }
        if (inspectedInterview) {
          e.preventDefault();
          handleDismissActiveInterview();
          return;
        }
        if (showIntroBriefing) {
          e.preventDefault();
          handleDismissIntroBriefing();
          return;
        }
        if (activeDilemma) {
          e.preventDefault();
          return;
        }
        if (lastDilemmaResolution) {
          e.preventDefault();
          handleContinueAfterDilemma();
          return;
        }
        if (activeInterview) {
          e.preventDefault();
          handleDismissActiveInterview();
          return;
        }
        if (activeUrgentOffer) {
          e.preventDefault();
          handleDismissActiveUrgentOffer();
          return;
        }
        if (showScoutingReadyModal) {
          e.preventDefault();
          handleAcknowledgeScoutingAlert(false);
          return;
        }
        if (inspectedStaff) {
          e.preventDefault();
          setInspectedStaff(null);
          return;
        }
        if (openBoxScoreGame) {
          e.preventDefault();
          setOpenBoxScoreGame(null);
          return;
        }
        if (rosterSwapTarget) {
          e.preventDefault();
          setRosterSwapTarget(null);
          return;
        }
        if (negotiationTarget) {
          e.preventDefault();
          setNegotiationTarget(null);
          return;
        }
        if (isAllStarModalOpen) {
          e.preventDefault();
          setIsAllStarModalOpen(false);
          return;
        }
        if (isHowToPlayOpen) {
          e.preventDefault();
          setIsHowToPlayOpen(false);
          return;
        }
        if (isClubSwitcherOpen) {
          e.preventDefault();
          setIsClubSwitcherOpen(false);
          return;
        }
        if (isDraftEmbargoOpen) {
          e.preventDefault();
          gameAudio.playCrispClick();
          setIsDraftEmbargoOpen(false);
          return;
        }
        if (isEventsInboxOpen) {
          e.preventDefault();
          setIsEventsInboxOpen(false);
          return;
        }
        if (isGMOffersModalOpen) {
          e.preventDefault();
          setIsGMOffersModalOpen(false);
          return;
        }
        if (isFinaleOpen) {
          e.preventDefault();
          setIsFinaleOpen(false);
          return;
        }
        if (isGameMenuOpen) {
          e.preventDefault();
          setIsGameMenuOpen(false);
          return;
        }
        if (mainTab === 'CLUBHOUSE' && clubhouseSubView !== 'HUB') {
          e.preventDefault();
          if (clubhouseSubView === 'ROSTER' && rosterBackTarget === 'SEASON') {
            goToSeason('CLUBHOUSE');
          } else if (
            clubhouseSubView === 'DAILY_TASKS' &&
            dailyTasksBackTarget === 'SEASON'
          ) {
            goToSeason('CLUBHOUSE');
          } else {
            goToClubhouse('HUB');
          }
          return;
        }
        if (!(mainTab === 'SEASON' && seasonSubTab === 'CLUBHOUSE')) {
          e.preventDefault();
          goToSeason('CLUBHOUSE');
          return;
        }
        e.preventDefault();
        setIsGameMenuOpen(true);
        return;
      }

      const anyModalOpen =
        showIntroBriefing ||
        hasDilemmaModalOpen ||
        hasUrgentWireModalOpen ||
        showScoutingReadyModal ||
        Boolean(openBoxScoreGame) ||
        Boolean(negotiationTarget) ||
        Boolean(rosterSwapTarget) ||
        Boolean(inspectedPlayer) ||
        Boolean(completedTradeGrade) ||
        Boolean(tradeCompareOffer) ||
        Boolean(inspectedInterview) ||
        Boolean(inspectedStaff) ||
        isAllStarModalOpen ||
        isClubSwitcherOpen ||
        isGameMenuOpen ||
        isHowToPlayOpen ||
        isFinaleOpen ||
        isGMOffersModalOpen ||
        isEventsInboxOpen ||
        isDraftEmbargoOpen ||
        Boolean(backupModalState);
      if (anyModalOpen) return;

      if (e.code === 'Space' || e.key === ' ') {
        if (target?.tagName === 'BUTTON') return;
        e.preventDefault();
        if (
          mainTab === 'SEASON' &&
          seasonSubTab === 'GAMEDAY' &&
          liveGameRef.current &&
          !liveGameRef.current.isComplete
        ) {
          if (activeBigMomentRef.current) return;
          handleStepPlay();
        } else if (
          mainTab === 'SEASON' &&
          (seasonSubTab === 'CLUBHOUSE' || seasonSubTab === 'SCHEDULE')
        ) {
          if (seasonRef.current?.phase === 'OFFSEASON') {
            if ((seasonRef.current.offseasonDay ?? 1) < OFFSEASON_TOTAL_DAYS) {
              handleAdvanceOffseasonDay();
            }
          } else {
            handleSimulateDay();
          }
        }
      } else if (e.key === '1') {
        goToSeason('CLUBHOUSE');
      } else if (e.key === '2') {
        goToClubhouse('HUB');
      } else if (e.key === '3') {
        clearCompletedLiveGame();
        setMainTab('LEAGUE');
      } else if (e.key === '4') {
        clearCompletedLiveGame();
        setMainTab('HISTORY');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    viewMode,
    showIntroBriefing,
    activeDilemma,
    lastDilemmaResolution,
    hasDilemmaModalOpen,
    activeInterview,
    inspectedInterview,
    activeUrgentOffer,
    hasUrgentWireModalOpen,
    handleDismissIntroBriefing,
    handleContinueAfterDilemma,
    handleDismissActiveInterview,
    handleDismissActiveUrgentOffer,
    showScoutingReadyModal,
    handleAcknowledgeScoutingAlert,
    openBoxScoreGame,
    negotiationTarget,
    rosterSwapTarget,
    inspectedPlayer,
    completedTradeGrade,
    tradeCompareOffer,
    inspectedStaff,
    isAllStarModalOpen,
    isClubSwitcherOpen,
    isGameMenuOpen,
    isHowToPlayOpen,
    isFinaleOpen,
    isGMOffersModalOpen,
    isEventsInboxOpen,
    isDraftEmbargoOpen,
    backupModalState,
    mainTab,
    seasonSubTab,
    clubhouseSubView,
    rosterBackTarget,
    dailyTasksBackTarget,
    goToSeason,
    goToClubhouse,
    clearCompletedLiveGame,
    handleAdvanceOffseasonDay,
    handleSimulateDay,
    handleStepPlay,
    exitChat,
  ]);

  // --- DERIVED HEADER DISPLAY DATA ---
  const isMvpUnlocked = isMvpPanelUnlocked(season);

  useEffect(() => {
    if (leagueSubTab === 'MVP_PANEL' && !isMvpUnlocked) {
      setLeagueSubTab('STANDINGS');
    }
  }, [leagueSubTab, isMvpUnlocked]);

  const userTeam = season ? season.teams[season.userTeamId] : undefined;

  const mainNavTabs: Array<{id: MainTab; label: string; shortcut: string}> = [
    {id: 'SEASON', label: 'Season', shortcut: '1'},
    {id: 'CLUBHOUSE', label: 'Clubhouse', shortcut: '2'},
    {id: 'LEAGUE', label: 'League', shortcut: '3'},
    {id: 'HISTORY', label: 'History', shortcut: '4'},
  ];

  const userOutOfPosCount = useMemo(
    () =>
      userTeam ? computeTeamDefenseProfile(userTeam).penalizedSlots.length : 0,
    [userTeam],
  );

  const userRosterLegality = useMemo(
    () => evaluateProRosterLegality(userTeam),
    [userTeam],
  );
  const userInjuryLockout = useMemo(
    () => getUserLineupInjuryLockout(season),
    [season],
  );
  const userHasGameToday = useMemo(
    () => hasUserScheduledGameOnDay(season),
    [season],
  );

  const userInjuredCount = useMemo(() => {
    if (!userTeam) return 0;
    const plbIl = userTeam.roster.filter((p) => isPlayerInjured(p)).length;
    const minorIl = (userTeam.minorRoster ?? []).filter((p) =>
      isPlayerInjured(p),
    ).length;
    return plbIl + minorIl;
  }, [userTeam]);

  const hasLiveInProgress = Boolean(liveGame && !liveGame.isComplete);
  const isDraftActive = season?.draft?.status === 'ACTIVE';
  const isProspectsJustUnlocked = useMemo(() => {
    if (!season?.draft) return false;
    const d = season.draft;
    if (d.status !== 'UPCOMING' || !d.prospectsPopulated) return false;
    const releaseIdx =
      d.prospectsReleaseDayIndex ?? DRAFT_PROSPECTS_RELEASE_DAY_INDEX;
    const anyScoutActivity = d.prospects.some(
      (p) => (p.scoutingStatus ?? 'unscouted') !== 'unscouted',
    );
    return season.currentDayIndex <= releaseIdx + 2 || !anyScoutActivity;
  }, [season]);

  const currentDraftSlot = useMemo(
    () =>
      season?.draft
        ? getCurrentDraftSlot(season.draft, season.draftPicks)
        : null,
    [season],
  );
  const isUserOnDraftClock = Boolean(
    season && isDraftActive && currentDraftSlot?.teamId === season.userTeamId,
  );
  const vacantUserStaff = useMemo(
    () => (season ? getVacantUserStaff(season) : []),
    [season],
  );
  const staffAlertTotal = vacantUserStaff.length;
  const hasPendingGmResolution = Boolean(
    season?.phase === 'COMPLETED' &&
      ((season.gmProfile?.pendingOffseasonOffers?.length ?? 0) > 0 ||
        Boolean(season.gmProfile?.pendingCurrentClubExtension) ||
        Boolean(season.gmProfile?.pendingInterimOffer) ||
        Boolean(season.gmProfile?.lowPerceptionNoOffers) ||
        Boolean(season.gmProfile?.firedOrNotRenewed) ||
        Boolean(season.gmProfile?.isYearOneGraceRetention)),
  );
  const pendingGmOffersCount =
    season?.phase === 'COMPLETED'
      ? (season.gmProfile?.pendingOffseasonOffers?.length ?? 0) +
        (season.gmProfile?.pendingCurrentClubExtension ? 1 : 0) +
        (season.gmProfile?.pendingInterimOffer ? 1 : 0)
      : 0;
  const newRecordCount = useMemo(() => {
    const book = season?.leagueRecords;
    if (!book) return 0;
    let count = 0;
    for (const meta of RECORD_CATEGORY_LIST) {
      if (book.singleSeason[meta.key]?.[0]?.isNewRecord) count++;
      if (book.career[meta.key]?.[0]?.isNewRecord) count++;
    }
    return count;
  }, [season?.leagueRecords]);
  const seasonHistoryCount = season?.seasonHistory?.length ?? 0;
  const hofCount = season?.hallOfFame?.length ?? 0;
  const frontOfficeHasAlert =
    staffAlertTotal > 0 || isDraftActive || isProspectsJustUnlocked;
  const isClubhouseFrontOfficeView =
    mainTab === 'CLUBHOUSE' &&
    (clubhouseSubView === 'STAFF' ||
      clubhouseSubView === 'CONTRACTS' ||
      clubhouseSubView === 'TRADE' ||
      clubhouseSubView === 'DRAFT' ||
      clubhouseSubView === 'BALLPARK' ||
      clubhouseSubView === 'FINANCES');
  const trainingPointsBalance = useMemo(() => {
    const raw = season?.trainingPoints?.balance;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return Math.max(0, Math.round(raw));
    }
    return TP_CONFIG.startBalance;
  }, [season?.trainingPoints?.balance]);
  const clubhouseUrgentAlert =
    !userRosterLegality.isLegal ||
    staffAlertTotal > 0 ||
    userOutOfPosCount > 0 ||
    userInjuredCount > 0;
  const clubhouseHasAlert = clubhouseUrgentAlert || frontOfficeHasAlert;
  const clubhouseAlertDotColor = clubhouseUrgentAlert
    ? THEME.crimson
    : '#34D399';

  const teamPalette = useMemo(
    () => resolveTeamPalette(userTeam),
    [userTeam],
  );
  const teamBadgeContrast = getContrastText(teamPalette.badgeBg);
  const wireUnreadCounts = useMemo(
    () => getLeagueWireUnreadCounts(season),
    [season],
  );
  const franchiseTaskSummary = useMemo(
    () => computeFranchiseTasks(season),
    [season],
  );
  const inboxUnreadCount = wireUnreadCounts.inboxUnreadCount;
  const hasInboxPriority =
    inboxUnreadCount > 0 || wireUnreadCounts.pendingOffersCount > 0;
  const lastSavedTimeLabel = useMemo(() => {
    if (lastSavedAtMs !== null) {
      return formatClockTime(lastSavedAtMs);
    }
    if (activeSlotId !== null && slotIndex[activeSlotId]?.lastSavedAt) {
      return formatClockTime(slotIndex[activeSlotId]!.lastSavedAt);
    }
    return undefined;
  }, [lastSavedAtMs, activeSlotId, slotIndex]);

  const isMainSeasonScreen = Boolean(
    viewMode === 'DASHBOARD' &&
      mainTab === 'SEASON' &&
      (seasonSubTab === 'CLUBHOUSE' ||
        (seasonSubTab === 'POSTSEASON' && !season?.postseason)),
  );
  const isGameDayScreen = mainTab === 'SEASON' && seasonSubTab === 'GAMEDAY';
  const isScheduleScreen = mainTab === 'SEASON' && seasonSubTab === 'SCHEDULE';
  const isViewportFittedGameDay = Boolean(isGameDayScreen && liveGame);

  // Measure actual rendered height of mobile-bottom-nav (includes border + env(safe-area-inset-bottom))
  const [bottomNavEl, setBottomNavEl] = useState<HTMLElement | null>(null);
  const [bottomNavHeight, setBottomNavHeight] = useState<number | null>(null);

  useEffect(() => {
    if (!bottomNavEl) {
      setBottomNavHeight(null);
      return;
    }
    const measure = () => {
      const nextHeight = Math.round(bottomNavEl.offsetHeight);
      setBottomNavHeight((prev) => (prev === nextHeight ? prev : nextHeight));
    };
    measure();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(bottomNavEl);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [bottomNavEl]);

  // Auto-close the Main Season Hamburger Menu dropdown whenever navigating away from Season overview
  useEffect(() => {
    if (!isMainSeasonScreen && isGameMenuOpen) {
      setIsGameMenuOpen(false);
    }
  }, [isMainSeasonScreen, isGameMenuOpen]);

  const rootThemeVars: React.CSSProperties = {
    backgroundColor: THEME.paperBg,
    color: THEME.inkPrimary,
    fontFamily: THEME.fontSans,
    ['--team-primary' as string]: teamPalette.primaryColor,
    ['--team-secondary' as string]: teamPalette.secondaryColor,
    ['--team-accent' as string]: teamPalette.accentColor,
    ['--team-hero-from' as string]: teamPalette.heroFrom,
    ['--team-hero-to' as string]: teamPalette.heroTo,
    ['--team-badge-bg' as string]: teamPalette.badgeBg,
    ['--team-badge-text' as string]: teamPalette.badgeText,
  };

  return (
    <div
      className="fixed inset-0 min-h-[100dvh] overflow-hidden touch-none flex flex-col"
      style={rootThemeVars}>
      {/* Seamless Web Audio Multi-Track Music Playlist Controller (3 Ballpark Tracks) */}
      {audioElement}

      {/* Ultra-Subtle Dark Architectural Texture (Non-Blocking) */}
      {!backdropFailed && (
        <img
          src="assets/images/dashboard_backdrop.png"
          alt=""
          aria-hidden="true"
          onError={() => setBackdropFailed(true)}
          className="pointer-events-none select-none fixed inset-0 w-full h-full object-cover opacity-[0.035] invert"
        />
      )}

      {viewMode === 'SELECTOR' || !season ? (
        <>
          {!autoStartPending && (
            <SeasonSelectorView
              slotIndex={slotIndex}
              corruptedSlots={corruptedSlots}
              loadErrorSlot={loadErrorSlot}
              onClearLoadError={() => setLoadErrorSlot(null)}
              onContinueSlot={handleContinueSlot}
              onLaunchNewSeason={handleLaunchNewSeasonInSlot}
              onRenameSlot={handleRenameSlotOnSelector}
              onDeleteSlot={handleDeleteSlotOnSelector}
              onExportSlot={handleExportSlotFromSelector}
              onOpenImportModal={handleOpenImportFromSelector}
              onOpenHowToPlay={() => setIsHowToPlayOpen(true)}
            />
          )}
          {isHowToPlayOpen && (
            <HowToPlayModal onClose={() => setIsHowToPlayOpen(false)} />
          )}
        </>
      ) : (
        <>
          {/* =====================================================================
              MAIN SCROLLABLE DARK CLUBHOUSE WORKSPACE (GLOBAL TOP HEADER REMOVED APP-WIDE)
              ===================================================================== */}
          <main
            className={`relative z-10 flex-1 min-h-0 w-full overflow-x-hidden ${
              isViewportFittedGameDay
                ? 'overflow-hidden flex flex-col'
                : 'overflow-y-auto touch-auto'
            }`}>
            <div
              className={
                isViewportFittedGameDay
                  ? 'w-full max-w-[1680px] mx-auto flex-1 min-h-0 flex flex-col px-2 sm:px-3 pt-1.5'
                  : isGameDayScreen
                    ? 'w-full max-w-[1680px] mx-auto px-2 sm:px-3 pt-2 pb-[68px]'
                    : 'w-full max-w-[1680px] mx-auto px-2.5 sm:px-4 lg:px-5 pt-3 pb-[68px]'
              }
              style={
                isViewportFittedGameDay
                  ? {
                      paddingBottom:
                        bottomNavHeight !== null && bottomNavHeight > 0
                          ? `${bottomNavHeight + 4}px`
                          : 'calc(64px + env(safe-area-inset-bottom, 0px))',
                    }
                  : !isGameDayScreen
                    ? {
                        paddingTop:
                          'calc(env(safe-area-inset-top, 0px) + 0.75rem)',
                      }
                    : undefined
              }>
          {/* Crisp Compact Contextual Sub-Tab Strip (Omitted on Game Day, Schedule, Clubhouse, and on Season when Postseason is not active) */}
          {!isGameDayScreen && !isScheduleScreen && mainTab !== 'CLUBHOUSE' && (mainTab !== 'SEASON' || Boolean(season.postseason)) && (
          <div
            data-testid="workspace-subtab-bar"
            role="tablist"
            aria-label={`${mainNavTabs.find((t) => t.id === mainTab)?.label ?? mainTab} Sections`}
            className="mb-2.5 rounded-xl border px-2 sm:px-2.5 py-1.5 flex flex-wrap items-center gap-1.5"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <span
              className="hidden md:inline-block text-[10px] font-mono font-bold uppercase tracking-widest pr-2.5 mr-0.5 border-r shrink-0"
              style={{
                color: THEME.inkMuted,
                borderColor: THEME.borderHairline,
              }}>
              {mainNavTabs.find((t) => t.id === mainTab)?.label}
            </span>

            {mainTab === 'SEASON' && season.postseason && (
              (() => {
                const active = seasonSubTab === 'POSTSEASON';
                return (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid="subtab-season-postseason"
                    title={
                      active
                        ? 'Click again to return to Season Overview'
                        : undefined
                    }
                    onClick={() => {
                      gameAudio.playCrispClick();
                      if (active) {
                        goToSeason('CLUBHOUSE');
                      } else {
                        goToSeason('POSTSEASON');
                      }
                    }}
                    className="px-3 py-1.5 min-h-[40px] sm:min-h-[36px] rounded-lg border text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap"
                    style={{
                      backgroundColor: active ? THEME.gold : THEME.goldSoft,
                      color: active ? '#0A1118' : THEME.gold,
                      borderColor: active ? THEME.gold : THEME.goldBorder,
                    }}>
                    <Trophy size={13} />
                    <span>Postseason</span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                      style={{
                        backgroundColor: active
                          ? 'rgba(0,0,0,0.2)'
                          : THEME.cardBg,
                        color: active ? '#0A1118' : THEME.gold,
                      }}>
                      {season.phase === 'POSTSEASON' ? 'ACTIVE' : 'FINAL'}
                    </span>
                  </button>
                );
              })()
            )}

            {mainTab === 'LEAGUE' && (
              <div className="w-full md:w-auto flex items-center gap-1.5 overflow-x-auto overscroll-x-contain touch-auto">
                {(
                  [
                    {id: 'STANDINGS', label: 'Standings'},
                    {id: 'PLAYER_LEADERS', label: 'Player Leaders'},
                    {id: 'TEAM_STATS', label: 'Team Stats'},
                    ...(isMvpUnlocked
                      ? [
                          {
                            id: 'MVP_PANEL' as LeagueSubTab,
                            label: 'MVP Race & Voter Panel',
                          },
                        ]
                      : []),
                  ] as Array<{id: LeagueSubTab; label: string}>
                ).map((sub) => {
                  const active = leagueSubTab === sub.id;
                  const isMvpSub = sub.id === 'MVP_PANEL';
                  const hasFinalMvp = Boolean(
                    season.mvpVoterPanel?.finalBallotsByYear?.[season.year],
                  );
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`subtab-league-${sub.id.toLowerCase()}`}
                      onClick={() => {
                        gameAudio.playCrispClick();
                        goToLeague(sub.id);
                      }}
                      className="px-2.5 sm:px-3 py-1.5 min-h-[40px] sm:min-h-[36px] rounded-lg border text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: active
                          ? isMvpSub && hasFinalMvp
                            ? THEME.gold
                            : teamPalette.badgeBg
                          : isMvpSub
                            ? hasFinalMvp
                              ? THEME.goldSoft
                              : THEME.emeraldSoft
                            : THEME.surfaceRecessed,
                        color: active
                          ? isMvpSub && hasFinalMvp
                            ? '#0A1118'
                            : teamBadgeContrast
                          : isMvpSub
                            ? hasFinalMvp
                              ? THEME.gold
                              : THEME.emerald
                            : THEME.inkSecondary,
                        borderColor: active
                          ? isMvpSub && hasFinalMvp
                            ? THEME.gold
                            : teamPalette.accentColor
                          : isMvpSub
                            ? hasFinalMvp
                              ? THEME.goldBorder
                              : THEME.emeraldBorder
                            : THEME.borderHairline,
                      }}>
                      {isMvpSub && <Trophy size={12} className="shrink-0" />}
                      <span>{sub.label}</span>
                      {isMvpSub && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[9px] font-mono font-extrabold"
                          style={{
                            backgroundColor: active
                              ? 'rgba(0,0,0,0.22)'
                              : THEME.cardBg,
                            color: active
                              ? isMvpSub && hasFinalMvp
                                ? '#0A1118'
                                : teamBadgeContrast
                              : hasFinalMvp
                                ? THEME.gold
                                : THEME.emerald,
                          }}>
                          {hasFinalMvp ? 'FINAL' : 'LIVE'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {mainTab === 'HISTORY' && (
              <div className="w-full md:w-auto flex items-center flex-nowrap gap-1.5 sm:gap-2 min-w-0">
                {(
                  [
                    {
                      id: 'SEASON_HISTORY',
                      label: 'History',
                      badge:
                        seasonHistoryCount > 0
                          ? String(seasonHistoryCount)
                          : undefined,
                    },
                    {
                      id: 'LEAGUE_RECORDS',
                      label: 'Records',
                      badge:
                        newRecordCount > 0
                          ? `${newRecordCount} NEW`
                          : undefined,
                    },
                    {
                      id: 'HALL_OF_FAME',
                      label: 'HoF',
                      badge: String(hofCount),
                    },
                  ] as Array<{
                    id: HistorySubTab;
                    label: string;
                    badge?: string;
                  }>
                ).map((sub) => {
                  const active = historySubTab === sub.id;
                  const isHof = sub.id === 'HALL_OF_FAME';
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`history-subtab-${sub.id.toLowerCase()}`}
                      onClick={() => {
                        gameAudio.playCrispClick();
                        goToHistory(sub.id);
                      }}
                      className="flex-auto md:flex-none justify-center px-2 sm:px-3 py-1.5 min-h-[40px] sm:min-h-[36px] rounded-lg border text-xs font-bold transition-colors flex items-center gap-1 sm:gap-1.5 whitespace-nowrap min-w-0"
                      style={{
                        backgroundColor: active
                          ? isHof
                            ? '#B47E2B'
                            : teamPalette.badgeBg
                          : THEME.surfaceRecessed,
                        color: active
                          ? isHof
                            ? '#0A1118'
                            : teamBadgeContrast
                          : THEME.inkSecondary,
                        borderColor: active
                          ? isHof
                            ? '#D4A553'
                            : teamPalette.accentColor
                          : THEME.borderHairline,
                      }}>
                      {sub.id === 'SEASON_HISTORY' && (
                        <Trophy size={13} className="shrink-0" />
                      )}
                      {sub.id === 'LEAGUE_RECORDS' && (
                        <Sparkles size={13} className="shrink-0" />
                      )}
                      {isHof && <Star size={13} className="shrink-0" />}
                      <span>{sub.label}</span>
                      {sub.badge && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold shrink-0"
                          style={{
                            backgroundColor: active
                              ? 'rgba(0,0,0,0.2)'
                              : sub.id === 'LEAGUE_RECORDS' &&
                                  newRecordCount > 0
                                ? THEME.emeraldSoft
                                : THEME.cardBg,
                            color: active
                              ? isHof
                                ? '#0A1118'
                                : teamBadgeContrast
                              : sub.id === 'LEAGUE_RECORDS' &&
                                  newRecordCount > 0
                                ? THEME.emerald
                                : THEME.inkSecondary,
                          }}>
                          {sub.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          )}

          {/* Crisp Return to Clubhouse Button on All Front Office Views (Matching Roster & Field & Defense) */}
          {isClubhouseFrontOfficeView && (
            <div
              className={`${
                clubhouseSubView === 'STAFF' ? 'mb-2' : 'mb-2.5'
              } flex items-center justify-between gap-2 ${
                clubhouseSubView === 'DRAFT' ? 'pr-0.5' : ''
              }`}>
              <button
                type="button"
                data-testid="front-office-back-to-clubhouse-button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  goToClubhouse('HUB');
                }}
                className={`${
                  clubhouseSubView === 'STAFF'
                    ? 'min-h-[34px] px-2.5 py-1'
                    : 'min-h-[38px] px-3 py-1.5'
                } rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D] transition-colors shrink-0`}
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkPrimary,
                }}>
                <ArrowLeft size={14} className="shrink-0" />
                <span>Clubhouse</span>
              </button>

              {clubhouseSubView === 'DRAFT' && (
                <button
                  type="button"
                  data-testid="draft-help-button"
                  aria-label="Draft rules and embargo timeline"
                  title="Draft Class Embargo"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setIsDraftEmbargoOpen(true);
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center border border-[#2A3B4F] bg-[#16222F] text-[#F3F7FB] hover:border-sky-400/60 hover:bg-[#1C2C3D] transition-colors shrink-0">
                  <span
                    aria-hidden="true"
                    className="text-sm font-mono font-extrabold leading-none">
                    ?
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Compact Persistent Franchise Pulse & Financial Strip (Omitted on Clubhouse hub, Roster, Field & Defense, Staff, League, History, Season Overview/Schedule/Game Day, and Trade/Contracts & FA/Draft/Finances) */}
          {((mainTab === 'SEASON' && seasonSubTab === 'POSTSEASON') ||
            (mainTab === 'CLUBHOUSE' && clubhouseSubView === 'BALLPARK')) && (
            <FranchisePulseStrip
              season={season}
              onOpenFrontOffice={() => {
                gameAudio.playCrispClick();
                goToFrontOffice('FINANCES');
              }}
              onOpenBallpark={() => {
                gameAudio.playCrispClick();
                goToFrontOffice('BALLPARK');
              }}
            />
          )}

          {/* Prominent Pro Roster Legality Alert Banner (Under 12H / 10P Floor) */}
          {!isViewportFittedGameDay &&
            !userRosterLegality.isLegal &&
            season.phase !== 'COMPLETED' &&
            season.phase !== 'OFFSEASON' && (
              <div
                data-testid="pro-roster-legality-alert-banner"
                role="alert"
                className="mb-3 rounded-xl border-2 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-lg"
                style={{
                  backgroundColor: 'rgba(248, 113, 113, 0.16)',
                  borderColor: THEME.crimson,
                }}>
                <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full animate-pulse shrink-0 mt-1 sm:mt-0"
                    style={{backgroundColor: THEME.crimson}}
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div
                      className="text-xs font-mono font-extrabold uppercase tracking-wider"
                      style={{color: THEME.crimson}}>
                      PRO ROSTER ADJUSTMENT REQUIRED — PLAY &amp; SIM PAUSED
                    </div>
                    <div
                      className="text-xs sm:text-sm font-semibold leading-snug"
                      style={{color: THEME.inkPrimary}}>
                      {userRosterLegality.blockingMessage}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="pro-roster-legality-open-roster-btn"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    goToClubhouse(
                      'ROSTER',
                      season.userTeamId,
                      userRosterLegality.recommendedRosterTab,
                      mainTab === 'SEASON' ? 'SEASON' : 'CLUBHOUSE',
                    );
                  }}
                  className="px-3.5 py-1.5 min-h-[36px] rounded-lg font-extrabold text-xs uppercase tracking-wide shadow active:scale-95 transition-all whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: THEME.crimson,
                    color: '#0A1118',
                  }}>
                  Open Roster →
                </button>
              </div>
            )}

          {/* Prominent Injury Lockout Alert Banner (Active Starter #1-#9 or Scheduled SP Injured) */}
          {!isViewportFittedGameDay &&
            userInjuryLockout.hasInjuryLockout &&
            season.phase !== 'COMPLETED' &&
            season.phase !== 'OFFSEASON' && (
              <div
                data-testid="injury-lockout-alert-banner"
                role="alert"
                className="mb-3 rounded-xl border-2 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-lg"
                style={{
                  backgroundColor: simInjuryLockoutPulse
                    ? 'rgba(248, 113, 113, 0.22)'
                    : 'rgba(248, 113, 113, 0.14)',
                  borderColor: THEME.crimson,
                }}>
                <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full animate-pulse shrink-0 mt-1 sm:mt-0"
                    style={{backgroundColor: THEME.crimson}}
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div
                      className="text-xs font-mono font-extrabold uppercase tracking-wider"
                      style={{color: THEME.crimson}}>
                      INJURY LOCKOUT ALERT
                      {userHasGameToday
                        ? ' — SIMULATION & PLAY BALL LOCKED'
                        : ' — ACTIVE STARTER ON IL'}
                    </div>
                    <div
                      className="text-xs sm:text-sm font-semibold leading-snug"
                      style={{color: THEME.inkPrimary}}>
                      {userInjuryLockout.summaryNames}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    data-testid="injury-lockout-open-roster-btn"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      goToClubhouse(
                        'ROSTER',
                        season.userTeamId,
                        'PLB',
                        mainTab === 'SEASON' ? 'SEASON' : 'CLUBHOUSE',
                      );
                    }}
                    className="px-3 py-1.5 min-h-[36px] rounded-lg border font-bold text-xs hover:bg-[#1C2C3D] transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.crimsonBorder,
                      color: THEME.inkPrimary,
                    }}>
                    Open Roster (LINEUPS)
                  </button>
                  <button
                    type="button"
                    data-testid="injury-lockout-auto-sub-btn"
                    onClick={handleAutoReplaceInjuredUserClub}
                    className="px-3.5 py-1.5 min-h-[36px] rounded-lg font-extrabold text-xs uppercase tracking-wide shadow active:scale-95 transition-all whitespace-nowrap"
                    style={{
                      backgroundColor: THEME.crimson,
                      color: '#0A1118',
                    }}>
                    Auto-Sub Healthy Replacement
                  </button>
                </div>
              </div>
            )}

          {/* Off-Season GM Contract Offers Deferred Banner */}
          {!isViewportFittedGameDay &&
            hasPendingGmResolution &&
            !isFinaleOpen &&
            !isGMOffersModalOpen && (
            <div
              data-testid="gm-offseason-offers-banner"
              className="mb-3 rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm"
              style={{
                backgroundColor: season.gmProfile?.isYearOneGraceRetention
                  ? THEME.emeraldSoft
                  : season.gmProfile?.lowPerceptionNoOffers
                    ? THEME.crimsonSoft
                    : THEME.goldSoft,
                borderColor: season.gmProfile?.isYearOneGraceRetention
                  ? THEME.emeraldBorder
                  : season.gmProfile?.lowPerceptionNoOffers
                    ? THEME.crimsonBorder
                    : THEME.goldBorder,
              }}>
              <div className="flex items-start sm:items-center gap-2 min-w-0">
                <Shield
                  size={18}
                  color={
                    season.gmProfile?.isYearOneGraceRetention
                      ? THEME.emerald
                      : season.gmProfile?.lowPerceptionNoOffers
                        ? THEME.crimson
                        : THEME.gold
                  }
                  className="shrink-0 mt-0.5 sm:mt-0"
                />
                <div
                  className="min-w-0 text-xs sm:text-sm font-bold leading-snug"
                  style={{
                    color: season.gmProfile?.isYearOneGraceRetention
                      ? THEME.emerald
                      : season.gmProfile?.lowPerceptionNoOffers
                        ? THEME.crimson
                        : THEME.gold,
                  }}>
                  {season.gmProfile?.isYearOneGraceRetention
                    ? season.gmProfile?.lowPerceptionNoOffers
                      ? `Retained for Year 2 — Ownership committed to the build (0 Rival Offers · GM Perception ${season.gmProfile.perception}/100).`
                      : `Retained for Year 2 — Ownership committed to the build (${season.gmProfile?.pendingOffseasonOffers.length ?? 0} rival ${(season.gmProfile?.pendingOffseasonOffers.length ?? 0) === 1 ? 'offer' : 'offers'} available).`
                    : season.gmProfile?.lowPerceptionNoOffers
                      ? season.gmProfile?.firedOrNotRenewed
                        ? `0 Rival Offers (GM Perception ${season.gmProfile.perception}/100) — Review your Interim Last-Chance offer or step down.`
                        : `0 Rival Offers — League owners passed due to low GM Perception (${season.gmProfile.perception}/100). Confirm your club status to enter the Off-Season.`
                      : (season.gmProfile?.contract.yearsRemaining ?? 1) === 0
                        ? `Free-Agent GM! Your contract is fulfilled (+${LOYALTY_COMPLETION_BONUS} Loyalty Bonus) — ${pendingGmOffersCount} clubs have submitted GM offers.`
                        : `Off-Season GM Carousel: ${season.gmProfile?.pendingOffseasonOffers.length ?? 0} rival ${(season.gmProfile?.pendingOffseasonOffers.length ?? 0) === 1 ? 'club has' : 'clubs have'} made GM contract offers (${season.gmProfile?.contract.yearsRemaining}y left on current deal).`}
                </div>
              </div>
              <button
                type="button"
                data-testid="open-gm-offers-banner-btn"
                onClick={() => {
                  gameAudio.playConfirmSelect();
                  setIsGMOffersModalOpen(true);
                }}
                className="px-3.5 py-1.5 min-h-[36px] rounded-lg font-extrabold text-xs shrink-0"
                style={{
                  backgroundColor: season.gmProfile?.isYearOneGraceRetention
                    ? THEME.emerald
                    : season.gmProfile?.lowPerceptionNoOffers
                      ? THEME.crimson
                      : THEME.gold,
                  color: '#0A1118',
                }}>
                {season.gmProfile?.isYearOneGraceRetention
                  ? 'Continue to Year 2 →'
                  : season.gmProfile?.lowPerceptionNoOffers
                    ? 'Resolve GM Status →'
                    : 'Review GM Offers →'}
              </button>
            </div>
          )}

          {/* Vacant Staff Role Notification Banner */}
          {!isViewportFittedGameDay && staffAlertTotal > 0 && (
            <div
              data-testid="staff-vacancy-alert-banner"
              className="mb-3 rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm"
              style={{
                backgroundColor: THEME.goldSoft,
                borderColor: THEME.goldBorder,
              }}>
              <div className="min-w-0">
                <div
                  className="text-xs sm:text-sm font-bold leading-snug"
                  style={{color: THEME.gold}}>
                  {vacantUserStaff.length} Vacant Staff{' '}
                  {vacantUserStaff.length === 1 ? 'Role' : 'Roles'} — Hire a
                  replacement in Front Office using Training Points (TP)
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playConfirmSelect();
                  goToFrontOffice('STAFF');
                }}
                data-testid="open-staff-for-vacancy-button"
                className="px-3.5 py-1.5 min-h-[36px] rounded-lg font-bold text-xs shrink-0"
                style={{
                  backgroundColor: THEME.gold,
                  color: '#0A1118',
                }}>
                Open Staff →
              </button>
            </div>
          )}

          {/* Offseason Retirement, Hall of Fame & MVP Voter Panel Turnover Notification Banner */}
          {!isViewportFittedGameDay &&
            season.lastOffseasonReport &&
            !season.lastOffseasonReport.dismissed &&
            (season.lastOffseasonReport.newHofInductees.length > 0 ||
              season.lastOffseasonReport.totalRetired > 0 ||
              (season.lastOffseasonReport.voterTurnoverNotes?.length ?? 0) > 0) &&
            !(mainTab === 'HISTORY' && historySubTab === 'HALL_OF_FAME') && (
              <div
                data-testid="offseason-hof-banner"
                className="mb-3 rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm"
                style={{
                  backgroundColor: 'rgba(180, 126, 43, 0.14)',
                  borderColor: 'rgba(212, 165, 83, 0.42)',
                }}>
                <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
                  <Star
                    size={17}
                    color="#E5B869"
                    fill="#E5B869"
                    className="shrink-0 mt-0.5 sm:mt-0"
                  />
                  <div className="min-w-0 space-y-1">
                    {(season.lastOffseasonReport.newHofInductees.length > 0 ||
                      season.lastOffseasonReport.totalRetired > 0) && (
                      <div
                        className="text-xs sm:text-sm font-bold"
                        style={{color: '#F3D79E'}}>
                        {season.lastOffseasonReport.newHofInductees.length > 0
                          ? `Hall of Fame Class of ${season.year}: ${season.lastOffseasonReport.newHofInductees.map((h) => `${h.name} (${h.primaryTeamAbbr}, ${h.votePct}%)`).join(', ')} inducted! (${season.lastOffseasonReport.totalRetired} league retirements)`
                          : `${season.lastOffseasonReport.completedYear} Offseason Retirements: ${season.lastOffseasonReport.totalRetired} veterans hung up their cleats across the league.`}
                      </div>
                    )}
                    {(season.lastOffseasonReport.voterTurnoverNotes?.length ?? 0) >
                      0 && (
                      <div
                        data-testid="offseason-voter-turnover-note"
                        className="text-[11px] sm:text-xs font-mono leading-snug"
                        style={{color: THEME.emerald}}>
                        MVP Voter Panel ({season.year}):{' '}
                        {season.lastOffseasonReport.voterTurnoverNotes!
                          .map((t) => t.headline)
                          .join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playConfirmSelect();
                      goToHistory('HALL_OF_FAME');
                    }}
                    className="px-3 py-1.5 min-h-[36px] rounded-lg font-bold text-xs"
                    style={{backgroundColor: '#D4A553', color: '#0A1118'}}>
                    Hall of Fame →
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const current = seasonRef.current;
                      if (!current) return;
                      const draft = cloneSeason(current);
                      if (draft.lastOffseasonReport) {
                        draft.lastOffseasonReport.dismissed = true;
                      }
                      setSeason(draft);
                    }}
                    className="px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-bold hover:bg-[#1A2838]"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: 'rgba(212, 165, 83, 0.42)',
                      color: '#F3D79E',
                    }}>
                    Dismiss
                  </button>
                </div>
              </div>
            )}

          {/* Prominent Live Draft Day Banner whenever the Draft is Active & user is on another section */}
          {!isViewportFittedGameDay &&
            isDraftActive &&
            !(mainTab === 'CLUBHOUSE' && clubhouseSubView === 'DRAFT') && (
              <div
                className="mb-3 rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm"
                style={{
                  backgroundColor: THEME.emeraldSoft,
                  borderColor: THEME.emeraldBorder,
                }}>
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles size={18} color={THEME.emerald} className="shrink-0" />
                  <span
                    className="text-xs sm:text-sm font-bold"
                    style={{color: THEME.emerald}}>
                    {isUserOnDraftClock
                      ? `YOUR CLUB IS ON THE CLOCK! Round ${currentDraftSlot?.round}, Pick #${currentDraftSlot?.overallPick}${currentDraftSlot?.isTraded && currentDraftSlot.originalTeamId ? ` (via ${season.teams[currentDraftSlot.originalTeamId]?.code ?? currentDraftSlot.originalTeamId.toUpperCase()})` : ''}`
                      : `${season.year} First-Year Player Draft is LIVE — Round ${currentDraftSlot?.round ?? 1}, Pick #${currentDraftSlot?.overallPick ?? 1}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playConfirmSelect();
                    goToFrontOffice('DRAFT');
                  }}
                  className="px-3.5 py-1.5 min-h-[36px] rounded-lg font-bold text-xs shrink-0"
                  style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                  Enter Draft Room →
                </button>
              </div>
            )}

          {/* 1. SEASON: Clubhouse | Schedule | Game Day | Postseason */}
          {mainTab === 'SEASON' &&
            (seasonSubTab === 'CLUBHOUSE' ||
              (seasonSubTab === 'POSTSEASON' && !season.postseason)) && (
              <ClubhouseView
                season={season}
                onSimDay={handleSimulateDay}
                onSimWeek={handleSimulateWeekOrRound}
                onAdvanceOffseasonDay={handleAdvanceOffseasonDay}
                onAdvanceOffseasonWeek={handleAdvanceOffseasonWeek}
                onFinishOffseason={handleFinishOffseason}
                onOpenDraftRoom={() => {
                  gameAudio.playCrispClick();
                  goToFrontOffice('DRAFT');
                }}
                onPlayGameDay={handleStartScheduledGameDay}
                onWatchAllStarGameDay={handleStartAllStarGameDay}
                onOpenFinale={() => setIsFinaleOpen(true)}
                onOpenSchedule={() => {
                  gameAudio.playCrispClick();
                  setSelectedDayIndex(season.currentDayIndex);
                  goToSeason('SCHEDULE');
                }}
                onOpenLineups={() => {
                  gameAudio.playCrispClick();
                  goToClubhouse('ROSTER', season.userTeamId, 'PLB', 'SEASON');
                }}
                onOpenFreeAgents={() => {
                  gameAudio.playCrispClick();
                  goToFrontOffice('CONTRACTS');
                }}
                onOpenTrade={() => {
                  gameAudio.playCrispClick();
                  goToFrontOffice('TRADE');
                }}
                onOpenLeagueWire={handleOpenLeagueWire}
                onOpenPlayerCard={handleOpenPlayerCard}
                seasonControls={{
                  unreadCount: inboxUnreadCount,
                  activeTasksCount: franchiseTaskSummary.activeCount,
                  urgentTasksCount: franchiseTaskSummary.urgentCount,
                  staffAlertTotal,
                  pendingOffersCount: wireUnreadCounts.pendingOffersCount,
                  hasInboxPriority,
                  isMenuOpen: isGameMenuOpen,
                  audioController,
                  assistOn,
                  activeSaveName,
                  activeSlotId,
                  lastSavedTimeLabel,
                  trainingPointsBalance,
                  onOpenDailyTasks: () => {
                    gameAudio.playCrispClick();
                    goToClubhouse(
                      'DAILY_TASKS',
                      season.userTeamId,
                      undefined,
                      'SEASON',
                    );
                  },
                  onOpenInbox: () => handleOpenLeagueWire('INBOX', false),
                  onOpenTasks: () => handleOpenLeagueWire('TASKS', false),
                  onToggleMenu: () => setIsGameMenuOpen((prev) => !prev),
                  onCloseMenu: () => setIsGameMenuOpen(false),
                  onSaveFranchise: handleManualSaveFranchise,
                  onOpenSaveBackup: () =>
                    handleOpenSaveBackupFromDashboard('EXPORT'),
                  onToggleAssist: () => setAssistOn((prev) => !prev),
                  onOpenClubSwitcher: () => setIsClubSwitcherOpen(true),
                  onOpenHowToPlay: () => setIsHowToPlayOpen(true),
                  onReturnToSeasonSelector: handleReturnToSeasonSelector,
                }}
                isMobile={isMobile}
              />
            )}

          {mainTab === 'SEASON' && seasonSubTab === 'SCHEDULE' && (
            <ScheduleView
              season={season}
              selectedDayIndex={selectedDayIndex}
              onSelectDay={setSelectedDayIndex}
              onSimToProspectRelease={handleSimulateToProspectRelease}
              onSimToDraft={handleSimulateToDraft}
              onOpenDraftRoom={() => {
                gameAudio.playCrispClick();
                goToFrontOffice('DRAFT');
              }}
              onSimToAllStar={handleSimulateToAllStar}
              onPlayGameDay={handleStartScheduledGameDay}
              onWatchAllStarGameDay={handleStartAllStarGameDay}
              onSimulateAllStar={handleSimulateAllStarNow}
              onOpenAllStarModal={() => {
                gameAudio.playCrispClick();
                setIsAllStarModalOpen(true);
              }}
              onOpenTrade={() => {
                gameAudio.playCrispClick();
                goToFrontOffice('TRADE');
              }}
              onOpenBoxScore={(g) => {
                gameAudio.playCrispClick();
                setOpenBoxScoreGame(g);
              }}
              onReturnToOverview={() => {
                gameAudio.playCrispClick();
                goToSeason('CLUBHOUSE');
              }}
            />
          )}

          {mainTab === 'SEASON' && seasonSubTab === 'GAMEDAY' && (
            <GameDayView
              season={season}
              liveGame={liveGame}
              autoPlay={autoPlay}
              autoSpeed={autoSpeed}
              audioController={audioController}
              activeBigMoment={activeBigMoment}
              onDismissBigMoment={handleDismissBigMoment}
              onStartScheduledGame={handleStartScheduledGameDay}
              onStartAllStarGame={handleStartAllStarGameDay}
              onAdvanceOffDay={handleSimulateDay}
              onStepPlay={handleStepPlay}
              onStepHalfInning={handleStepHalfInning}
              onToggleAutoPlay={() => {
                if (activeBigMomentRef.current) return;
                setAutoPlay((prev) => !prev);
              }}
              onSelectSpeed={handleSelectAutoSpeed}
              onPitchingChange={handlePitchingChange}
              onFinishGame={handleFinishLiveGame}
              onOpenBoxScore={(g) => {
                gameAudio.playCrispClick();
                setOpenBoxScoreGame(g);
              }}
              onOpenPlayerCard={handleOpenPlayerCard}
              onReturnToCalendar={() => {
                clearBigMomentState(false);
                setAutoPlay(false);
                if (liveGame?.isComplete) setLiveGame(null);
                goToSeason('CLUBHOUSE');
              }}
              isMobile={isMobile}
            />
          )}

          {mainTab === 'SEASON' &&
            seasonSubTab === 'POSTSEASON' &&
            season.postseason && (
              <PostseasonView
                season={season}
                onSimDay={handleSimulateDay}
                onSimRound={handleSimulateWeekOrRound}
                onPlayGameDay={handleStartScheduledGameDay}
                onOpenBoxScore={(g) => {
                  gameAudio.playCrispClick();
                  setOpenBoxScoreGame(g);
                }}
                onContinueFranchise={handleContinueNextSeason}
                onStartNewSeason={resetGame}
                onReturnToOverview={() => {
                  gameAudio.playCrispClick();
                  goToSeason('CLUBHOUSE');
                }}
              />
            )}

          {/* 2. CLUBHOUSE: Categorized Hub | Roster & Minors | Field & Defense */}
          {mainTab === 'CLUBHOUSE' && clubhouseSubView === 'HUB' && (
            <ClubhouseHubView
              season={season}
              staffAlertCount={staffAlertTotal}
              outOfPosCount={userOutOfPosCount}
              onOpenRoster={() => {
                gameAudio.playCrispClick();
                goToClubhouse('ROSTER', season.userTeamId, 'PLB', 'CLUBHOUSE');
              }}
              onOpenFrontOfficeStaff={() => {
                gameAudio.playCrispClick();
                goToFrontOffice('STAFF');
              }}
              onOpenMinorTeam={() => {
                gameAudio.playCrispClick();
                goToClubhouse(
                  'ROSTER',
                  season.userTeamId,
                  'MINORS',
                  'CLUBHOUSE',
                );
              }}
              onOpenFieldDefense={() => {
                gameAudio.playCrispClick();
                goToClubhouse('FIELD', season.userTeamId);
              }}
              onOpenTrade={() => {
                gameAudio.playCrispClick();
                goToFrontOffice('TRADE');
              }}
              onOpenFreeAgents={() => {
                gameAudio.playCrispClick();
                goToFrontOffice('CONTRACTS');
              }}
              onOpenDraft={() => {
                gameAudio.playCrispClick();
                goToFrontOffice('DRAFT');
              }}
              onOpenFinances={() => {
                gameAudio.playCrispClick();
                goToFrontOffice('FINANCES');
              }}
              onOpenBallpark={() => {
                gameAudio.playCrispClick();
                goToFrontOffice('BALLPARK');
              }}
              onOpenGMProfile={() => {
                gameAudio.playCrispClick();
                goToClubhouse('GM_PROFILE');
              }}
            />
          )}

          {mainTab === 'CLUBHOUSE' && clubhouseSubView === 'DAILY_TASKS' && (
            <DailyTasksView
              season={season}
              onBack={() => {
                gameAudio.playCrispClick();
                if (dailyTasksBackTarget === 'SEASON') {
                  goToSeason('CLUBHOUSE');
                } else {
                  goToClubhouse('HUB');
                }
              }}
              onClaimTask={handleClaimTask}
              onClaimAllScope={handleClaimAllScope}
              onOpenStaff={() => {
                gameAudio.playCrispClick();
                goToFrontOffice('STAFF');
              }}
            />
          )}

          {mainTab === 'CLUBHOUSE' && clubhouseSubView === 'ROSTER' && (
            <RosterView
              season={season}
              inspectedTeamId={inspectedTeamId}
              rosterSubTab={rosterSubTab}
              proRosterTab={rosterProTab}
              onChangeProRosterTab={setRosterProTab}
              onChangeRosterSubTab={setRosterSubTab}
              onSelectInspectedTeam={setInspectedTeamId}
              onSwapLineupPlayers={handleSwapLineupPlayers}
              onSwapPitchingStaff={handleSwapPitchingStaffPlayers}
              onSmartOrderLineup={handleSmartOrderLineup}
              onSwapStarterBench={handleSwapStarterBench}
              onAutoOptimize={handleAutoOptimize}
              onAutoReplaceInjured={handleAutoReplaceInjuredUserClub}
              onOpenNegotiation={handleOpenNegotiation}
              onRequestCallUp={(minorPlayer) => {
                handleDirectCallUp(minorPlayer.id);
              }}
              onRequestSendDown={(plbPlayer) => {
                gameAudio.playCrispClick();
                setRosterSwapTarget({mode: 'SEND_DOWN', player: plbPlayer});
              }}
              onOpenPlayerCard={handleOpenPlayerCard}
              onOpenFieldView={() => {
                gameAudio.playCrispClick();
                goToClubhouse('FIELD');
              }}
              backLabel={rosterBackTarget === 'SEASON' ? 'Season' : 'Clubhouse'}
              onBack={() => {
                gameAudio.playCrispClick();
                if (rosterBackTarget === 'SEASON') {
                  goToSeason('CLUBHOUSE');
                } else {
                  goToClubhouse('HUB');
                }
              }}
            />
          )}

          {mainTab === 'CLUBHOUSE' && clubhouseSubView === 'GM_PROFILE' && (
            <GMProfileView
              season={season}
              onBackToClubhouse={() => {
                gameAudio.playCrispClick();
                goToClubhouse('HUB');
              }}
              onOpenOffseasonOffers={() => {
                gameAudio.playConfirmSelect();
                setIsGMOffersModalOpen(true);
              }}
            />
          )}

          {mainTab === 'CLUBHOUSE' && clubhouseSubView === 'FIELD' && (
            <FieldView
              season={season}
              inspectedTeamId={inspectedTeamId}
              onSelectInspectedTeam={setInspectedTeamId}
              onAssignFieldPosition={handleAssignFieldPosition}
              onSwapFieldPositions={handleSwapFieldPositions}
              onAutoOptimizeDefense={handleAutoOptimizeDefense}
              onSetNextStarter={handleSetNextStarter}
              onOpenPlayerCard={handleOpenPlayerCard}
              onBackToClubhouse={() => {
                gameAudio.playCrispClick();
                goToClubhouse('HUB');
              }}
              onBackToRoster={() => {
                gameAudio.playCrispClick();
                goToClubhouse('ROSTER');
              }}
            />
          )}

          {/* 3. LEAGUE: Standings | Player Leaders | Team Stats */}
          {mainTab === 'LEAGUE' && leagueSubTab === 'STANDINGS' && (
            <StandingsView
              season={season}
              onInspectRoster={(tid) => {
                gameAudio.playCrispClick();
                goToClubhouse('ROSTER', tid, 'PLB');
              }}
            />
          )}

          {mainTab === 'LEAGUE' && leagueSubTab === 'PLAYER_LEADERS' && (
            <LeadersView
              season={season}
              mode="PLAYERS"
              onInspectRoster={(tid) => {
                gameAudio.playCrispClick();
                goToClubhouse('ROSTER', tid, 'PLB');
              }}
              onOpenPlayerCard={handleOpenPlayerCard}
            />
          )}

          {mainTab === 'LEAGUE' && leagueSubTab === 'TEAM_STATS' && (
            <LeadersView
              season={season}
              mode="TEAMS"
              onInspectRoster={(tid) => {
                gameAudio.playCrispClick();
                goToClubhouse('ROSTER', tid, 'PLB');
              }}
              onOpenPlayerCard={handleOpenPlayerCard}
            />
          )}

          {mainTab === 'LEAGUE' &&
            leagueSubTab === 'MVP_PANEL' &&
            isMvpUnlocked && (
              <MvpPanelView
                season={season}
                onOpenPlayerCard={handleOpenPlayerCard}
              />
            )}

          {mainTab === 'LEAGUE' && leagueSubTab === 'COMPARE' && (
            <PlayerComparisonView
              season={season}
              playerAId={compareSlotAId}
              playerBId={compareSlotBId}
              onChangeSlot={(slot, playerId, otherResolvedId) => {
                if (slot === 'A') {
                  setCompareSlotAId(playerId);
                  setCompareSlotBId(otherResolvedId);
                } else {
                  setCompareSlotAId(otherResolvedId);
                  setCompareSlotBId(playerId);
                }
              }}
              onSwapSlots={(currentAId, currentBId) => {
                setCompareSlotAId(currentBId);
                setCompareSlotBId(currentAId);
              }}
              onOpenPlayerCard={handleOpenPlayerCard}
              onProposeTrade={handleTradeForPlayer}
              onMakeFreeAgentOffer={handleMakeFreeAgentOfferFromCompare}
              onOpenDraftRoom={() => {
                gameAudio.playCrispClick();
                goToFrontOffice('DRAFT');
              }}
              onSwapInLineup={handleSwapInLineupFromCompare}
            />
          )}

          {/* 2B. CLUBHOUSE -> FRONT OFFICE VIEWS: Staff | Contracts & FA | Trade Machine | Draft & Scouting | Ballpark | Finances */}
          {mainTab === 'CLUBHOUSE' &&
            (clubhouseSubView === 'STAFF' ||
              clubhouseSubView === 'CONTRACTS' ||
              clubhouseSubView === 'FINANCES') && (
              <ErrorBoundary
                viewName={
                  clubhouseSubView === 'STAFF'
                    ? 'Front Office Staff'
                    : clubhouseSubView === 'CONTRACTS'
                      ? 'Free Agents'
                      : 'Finances'
                }
                onRetry={() => setFrontOfficeLoadAttempt((prev) => prev + 1)}>
                <Suspense
                  fallback={
                    <LazyViewFallback
                      label={
                        clubhouseSubView === 'STAFF'
                          ? 'Loading Front Office Staff...'
                          : clubhouseSubView === 'CONTRACTS'
                            ? 'Loading Free Agents...'
                            : 'Loading Finances...'
                      }
                    />
                  }>
                  <ActiveFrontOfficeView
                    key={`front-office-view-${frontOfficeLoadAttempt}`}
                    season={season}
                    section={clubhouseSubView}
                    onOpenNegotiation={handleOpenNegotiation}
                    onHireStaff={handleHireStaff}
                    onUpgradeStaff={handleUpgradeStaff}
                    onRefreshStaffMarket={handleRefreshStaffMarket}
                    onOpenStaffProfile={handleOpenStaffProfile}
                    onInspectRoster={(tid) => {
                      gameAudio.playCrispClick();
                      goToClubhouse('ROSTER', tid, 'PLB');
                    }}
                    onOpenPlayerCard={handleOpenPlayerCard}
                    lastUpgradeFeedback={lastStaffUpgradeFeedback}
                  />
                </Suspense>
              </ErrorBoundary>
            )}

          {mainTab === 'CLUBHOUSE' && clubhouseSubView === 'TRADE' && (
            <TradeMachineView
              season={season}
              prefillTarget={tradePrefill}
              onConsumePrefill={() => setTradePrefill(null)}
              onExecuteTrade={handleExecuteTrade}
              onOpenPlayerCard={handleOpenPlayerCard}
            />
          )}

          {mainTab === 'CLUBHOUSE' && clubhouseSubView === 'DRAFT' && (
            <ErrorBoundary
              viewName="Draft Room"
              onRetry={() => setDraftLoadAttempt((prev) => prev + 1)}>
              <Suspense
                fallback={
                  <LazyViewFallback label="Loading Draft Room..." />
                }>
                <ActiveDraftView
                  key={`draft-view-${draftLoadAttempt}`}
                  season={season}
                  showEmbargoGuide={isDraftEmbargoOpen}
                  onCloseEmbargoGuide={() => setIsDraftEmbargoOpen(false)}
                  onSimToProspectRelease={handleSimulateToProspectRelease}
                  onSimToDraft={handleSimulateToDraft}
                  onScoutProspects={handleScoutProspects}
                  onCancelScouting={handleCancelScouting}
                  onMoveQueueItem={handleMoveScoutingQueueItem}
                  onClearScoutingQueue={handleClearScoutingQueue}
                  onInterviewProspect={handleInterviewProspect}
                  onDraftProspect={handleDraftProspect}
                  onAutoPickUser={handleAutoPickUser}
                  onSimToMyPick={handleSimDraftToUserPick}
                  onAutoSimRestOfDraft={handleAutoSimRestOfDraft}
                  onOpenPlayerCard={handleOpenPlayerCard}
                  onInspectMyMinors={() => {
                    gameAudio.playCrispClick();
                    goToClubhouse('ROSTER', season.userTeamId, 'MINORS');
                  }}
                  onManageHeadScout={() => {
                    gameAudio.playCrispClick();
                    goToFrontOffice('STAFF');
                  }}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {mainTab === 'CLUBHOUSE' && clubhouseSubView === 'BALLPARK' && (
            <ErrorBoundary
              viewName="Ballpark"
              onRetry={() => setBallparkLoadAttempt((prev) => prev + 1)}>
              <Suspense
                fallback={<LazyViewFallback label="Loading Ballpark..." />}>
                <ActiveBallparkView
                  key={`ballpark-view-${ballparkLoadAttempt}`}
                  season={season}
                  onUpdateTicketPrice={handleUpdateTicketPrice}
                  onUpgradeFacility={handleUpgradeFacility}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {/* 4. HISTORY: Season History | League Records | Hall of Fame */}
          {mainTab === 'HISTORY' && (
            <ErrorBoundary
              viewName="League History"
              onRetry={() => setHistoryLoadAttempt((prev) => prev + 1)}>
              <Suspense
                fallback={
                  <LazyViewFallback label="Loading League History..." />
                }>
                <ActiveHistoryView
                  key={`history-view-${historyLoadAttempt}`}
                  season={season}
                  activeSubTab={historySubTab}
                  onChangeSubTab={setHistorySubTab}
                  hideSubTabBar
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {/* Safe-Area Bottom Clearance Spacer (handled via paddingBottom on viewport-fitted Game Day) */}
          {!isViewportFittedGameDay && (
            <div
              aria-hidden="true"
              className="shrink-0"
              style={{height: 'env(safe-area-inset-bottom, 0px)'}}
            />
          )}
        </div>
      </main>

      {/* =====================================================================
          UNIVERSAL FIXED BOTTOM 4-TAB NAVIGATION DOCK (MOBILE & DESKTOP)
          ===================================================================== */}
      <nav
        ref={setBottomNavEl}
        aria-label="Primary Dashboard Navigation"
        data-testid="mobile-bottom-nav"
        className="fixed bottom-0 inset-x-0 z-40 border-t backdrop-blur-md"
        style={{
          backgroundColor: 'rgba(13, 21, 30, 0.97)',
          borderColor: THEME.borderHairline,
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}>
        <div className="grid grid-cols-4 w-full max-w-4xl mx-auto">
          {mainNavTabs.map((tab) => {
            const active = mainTab === tab.id;
            const showSeasonLiveDot =
              tab.id === 'SEASON' &&
              (hasLiveInProgress ||
                season.phase === 'POSTSEASON' ||
                season.phase === 'OFFSEASON');
            const showClubhouseDot =
              tab.id === 'CLUBHOUSE' && clubhouseHasAlert;
            const showHistoryDot =
              tab.id === 'HISTORY' && (newRecordCount > 0 || hofCount > 0);

            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`main-tab-${tab.id.toLowerCase()}`}
                title={`${tab.label} (${tab.shortcut})`}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  gameAudio.playCrispClick();
                  if (tab.id === 'SEASON') {
                    goToSeason('CLUBHOUSE');
                  } else if (tab.id === 'CLUBHOUSE') {
                    goToClubhouse('HUB');
                  } else {
                    clearCompletedLiveGame();
                    setMainTab(tab.id);
                  }
                }}
                className="relative min-h-[54px] px-1 sm:px-3 py-1.5 flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-2 transition-colors hover:bg-white/[0.04] min-w-0"
                style={{
                  color: active
                    ? teamPalette.accentColor
                    : THEME.inkSecondary,
                  backgroundColor: active
                    ? 'rgba(255, 255, 255, 0.04)'
                    : 'transparent',
                }}>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-4 md:inset-x-8 h-[2.5px] rounded-b-full"
                    style={{backgroundColor: teamPalette.accentColor}}
                  />
                )}
                <span className="relative flex items-center justify-center shrink-0">
                  {tab.id === 'SEASON' && <Activity size={17} />}
                  {tab.id === 'CLUBHOUSE' && <Shield size={17} />}
                  {tab.id === 'LEAGUE' && <Trophy size={17} />}
                  {tab.id === 'HISTORY' && <Star size={17} />}
                  {showSeasonLiveDot && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full ring-2 ring-[#0D151E]"
                      style={{
                        backgroundColor: hasLiveInProgress
                          ? '#34D399'
                          : THEME.gold,
                      }}
                    />
                  )}
                  {showClubhouseDot && (
                    <span
                      aria-hidden="true"
                      data-testid="clubhouse-tab-alert-dot"
                      className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full ring-2 ring-[#0D151E]"
                      style={{backgroundColor: clubhouseAlertDotColor}}
                    />
                  )}
                  {showHistoryDot && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full ring-2 ring-[#0D151E]"
                      style={{backgroundColor: THEME.gold}}
                    />
                  )}
                </span>
                <span className="text-[10px] md:text-xs font-bold leading-none tracking-tight md:tracking-wide truncate max-w-full">
                  {tab.label}
                </span>
                <span
                  className="hidden lg:inline text-[9px] font-mono opacity-45"
                  aria-hidden="true">
                  {tab.shortcut}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* =====================================================================
          MODALS & DRAWERS (DECOUPLED SCROLL, SHORT-LANDSCAPE SAFE)
          ===================================================================== */}
      {openBoxScoreGame && (
        <BoxScoreModal
          game={openBoxScoreGame}
          teams={season.teams}
          userTeamId={season.userTeamId}
          allStarHostBallpark={season.allStar?.hostBallpark}
          onOpenPlayerCard={handleOpenPlayerCard}
          onClose={() => setOpenBoxScoreGame(null)}
        />
      )}

      {negotiationTarget && (
        <ErrorBoundary
          asModal
          viewName="Contract Negotiation"
          onRetry={() => setNegotiationLoadAttempt((prev) => prev + 1)}
          onClose={() => setNegotiationTarget(null)}>
          <Suspense
            fallback={
              <LazyModalFallback
                label="Loading Negotiation..."
                onClose={() => setNegotiationTarget(null)}
              />
            }>
            <ActiveNegotiationModal
              key={`negotiation-modal-${negotiationLoadAttempt}`}
              season={season}
              playerId={negotiationTarget.playerId}
              isFreeAgent={negotiationTarget.isFreeAgent}
              onAcceptExtension={handleAcceptExtension}
              onAcceptFreeAgent={handleAcceptFreeAgent}
              onWalkAway={handleNegotiationWalkAway}
              onClose={() => setNegotiationTarget(null)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {rosterSwapTarget && (
        <RosterSwapModal
          season={season}
          mode={rosterSwapTarget.mode}
          subjectPlayer={rosterSwapTarget.player}
          onConfirmSwap={handleConfirmRosterSwap}
          onDirectSendDown={handleDirectSendDown}
          onDirectCallUp={handleDirectCallUp}
          onDirectRelease={handleDirectReleaseProPlayer}
          onClose={() => setRosterSwapTarget(null)}
        />
      )}

      {inspectedPlayer &&
        (() => {
          const pid = inspectedPlayer.player.id;
          let liveTeamId = inspectedPlayer.teamId;
          let livePlayer: Player | undefined =
            season.draft?.prospects?.find((p) => p.id === pid) ??
            (liveTeamId
              ? season.teams[liveTeamId]?.roster.find((p) => p.id === pid) ??
                season.teams[liveTeamId]?.minorRoster?.find((p) => p.id === pid)
              : undefined);
          if (!livePlayer) {
            for (const tid of season.teamOrder) {
              const club = season.teams[tid];
              if (!club) continue;
              const match =
                club.roster.find((p) => p.id === pid) ??
                club.minorRoster?.find((p) => p.id === pid);
              if (match) {
                livePlayer = match;
                liveTeamId = club.id;
                break;
              }
            }
          }
          if (!livePlayer) {
            livePlayer =
              season.freeAgents?.find((p) => p.id === pid) ??
              inspectedPlayer.player;
          }
          return (
            <PlayerAlmanacModal
              season={season}
              player={livePlayer}
              team={
                liveTeamId
                  ? season.teams[liveTeamId] ?? null
                  : livePlayer.teamId &&
                      livePlayer.teamId !== 'FA' &&
                      livePlayer.teamId !== 'DRAFT'
                    ? season.teams[livePlayer.teamId] ?? null
                    : null
              }
              canDraftNow={isUserOnDraftClock}
              onDraftProspect={handleDraftProspect}
              onScoutProspect={(id) => handleScoutProspects([id])}
              onCancelScouting={handleCancelScouting}
              onInterviewProspect={handleInterviewProspect}
              onCallUp={
                hasDilemmaModalOpen
                  ? undefined
                  : (p) => handleDirectCallUp(p.id)
              }
              onSendDown={
                hasDilemmaModalOpen
                  ? undefined
                  : (p) => setRosterSwapTarget({mode: 'SEND_DOWN', player: p})
              }
              onNegotiate={
                hasDilemmaModalOpen ? undefined : handleOpenNegotiation
              }
              onTradeFor={
                hasDilemmaModalOpen ? undefined : handleTradeForPlayer
              }
              onComparePlayer={
                hasDilemmaModalOpen
                  ? undefined
                  : (player) => handleOpenComparePlayers(player)
              }
              onToggleTradeBlock={handleTogglePlayerTradeBlock}
              onClose={() => setInspectedPlayer(null)}
            />
          );
        })()}

      {isAllStarModalOpen && (
        <AllStarModal
          season={season}
          onSimToAllStar={handleSimulateToAllStar}
          onWatchGameDay={handleStartAllStarGameDay}
          onSimulateAllStar={handleSimulateAllStarNow}
          onOpenBoxScore={(g) => {
            setIsAllStarModalOpen(false);
            setOpenBoxScoreGame(g);
          }}
          onClose={() => setIsAllStarModalOpen(false)}
        />
      )}

      {isClubSwitcherOpen && (
        <ClubSwitcherModal
          season={season}
          onSelectSwitchClub={handleSwitchClubInSeason}
          onStartNewSeasonWithClub={(tid) => startRun(1, 0, tid)}
          onClose={() => setIsClubSwitcherOpen(false)}
        />
      )}

      {isEventsInboxOpen && (
        <ErrorBoundary
          asModal
          viewName={
            leagueWireInitialFilter === 'TASKS'
              ? 'Tasks'
              : leagueWireInitialFilter === 'NEWS'
                ? 'League News'
                : 'Inbox'
          }
          onRetry={() => setLeagueWireLoadAttempt((prev) => prev + 1)}
          onClose={() => setIsEventsInboxOpen(false)}>
          <Suspense
            fallback={
              <LazyModalFallback
                label={
                  leagueWireInitialFilter === 'TASKS'
                    ? 'Loading Tasks...'
                    : leagueWireInitialFilter === 'NEWS'
                      ? 'Loading League News...'
                      : 'Loading Inbox...'
                }
                onClose={() => setIsEventsInboxOpen(false)}
              />
            }>
            <ActiveLeagueWireModal
              key={`league-wire-modal-${leagueWireLoadAttempt}`}
              season={season}
              mode={
                leagueWireInitialFilter === 'TASKS'
                  ? 'tasks'
                  : leagueWireInitialFilter === 'NEWS'
                    ? 'news'
                    : 'inbox'
              }
              initialFilter={leagueWireInitialFilter}
              initialShowPowerRankings={leagueWireOpenPR}
              onAcceptOffer={handleAcceptIncomingOffer}
              onCounterOffer={handleCounterIncomingOffer}
              onDeclineOffer={handleDeclineIncomingOffer}
              onOpenPlayerCard={handleOpenPlayerCard}
              onCompareOffer={(offer) => {
                gameAudio.playCrispClick();
                setTradeCompareOffer(offer);
              }}
              onOpenInterview={(interviewId) => {
                gameAudio.playCrispClick();
                setInspectedInterviewId(interviewId);
              }}
              onAcknowledgeInterview={handleAcknowledgeInterview}
              onMarkInboxItemRead={handleMarkInboxItemRead}
              onMarkAllRead={handleMarkAllLeagueWireRead}
              hasHigherModalOpen={Boolean(
                inspectedPlayer ||
                  negotiationTarget ||
                  completedTradeGrade ||
                  tradeCompareOffer ||
                  inspectedInterview ||
                  backupModalState,
              )}
              onMarkStaffInsightRead={handleMarkStaffInsightRead}
              onDismissStaffInsight={handleDismissStaffInsight}
              onDismissInjuryReturn={handleDismissInjuryReturn}
              onDismissExpiringContracts={handleDismissExpiringContracts}
              onNegotiatePlayer={handleOpenNegotiation}
              onToggleWeeklyDevReportRead={handleToggleWeeklyDevReportRead}
              onDismissWeeklyDevReport={handleDismissWeeklyDevReport}
              onOpenRoster={(proSection) =>
                goToClubhouse(
                  'ROSTER',
                  season.userTeamId,
                  'PLB',
                  mainTab === 'SEASON' ? 'SEASON' : 'CLUBHOUSE',
                  proSection,
                )
              }
              onOpenMinors={() =>
                goToClubhouse(
                  'ROSTER',
                  season.userTeamId,
                  'MINORS',
                  mainTab === 'SEASON' ? 'SEASON' : 'CLUBHOUSE',
                )
              }
              onOpenField={() => goToClubhouse('FIELD', season.userTeamId)}
              onOpenStaff={() => goToFrontOffice('STAFF')}
              onOpenTrade={() => goToFrontOffice('TRADE')}
              onOpenContracts={() => goToFrontOffice('CONTRACTS')}
              onOpenDraftRoom={() => goToFrontOffice('DRAFT')}
              onOpenBallpark={() => goToFrontOffice('BALLPARK')}
              onOpenFinances={() => goToFrontOffice('FINANCES')}
              onOpenGMProfile={() => goToClubhouse('GM_PROFILE')}
              onOpenGMOffers={() => setIsGMOffersModalOpen(true)}
              onOpenPostseason={() => goToSeason('POSTSEASON')}
              onOpenMvpPanel={() => goToLeague('MVP_PANEL')}
              onInspectRoster={(tid) => goToClubhouse('ROSTER', tid, 'PLB')}
              onClose={() => setIsEventsInboxOpen(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {isHowToPlayOpen && (
        <HowToPlayModal onClose={() => setIsHowToPlayOpen(false)} />
      )}

      {inspectedStaff && (
        <StaffAlmanacModal
          season={season}
          staffRef={inspectedStaff}
          onUpgradeStaff={handleUpgradeStaff}
          onHireStaff={handleHireStaff}
          onRefreshStaffMarket={handleRefreshStaffMarket}
          lastUpgradeFeedback={lastStaffUpgradeFeedback}
          onClose={() => setInspectedStaff(null)}
        />
      )}

      {isFinaleOpen && season.phase === 'COMPLETED' && (
        <SeasonFinaleModal
          season={season}
          onReviewDashboard={() => setIsFinaleOpen(false)}
          onContinueFranchise={handleContinueNextSeason}
          onHonorContractAndAdvance={handleHonorContractAndAdvance}
          onAcceptGMOfferAndAdvance={handleAcceptGMOfferAndAdvance}
          onOpenHistory={() => {
            setIsFinaleOpen(false);
            goToHistory('SEASON_HISTORY');
          }}
          onOpenMvpPanel={() => {
            setIsFinaleOpen(false);
            goToLeague('MVP_PANEL');
          }}
          onOpenGMProfile={() => {
            setIsFinaleOpen(false);
            goToClubhouse('GM_PROFILE');
          }}
          onStartNewSeason={resetGame}
          onOpenClubSwitcher={() => {
            setIsFinaleOpen(false);
            setIsClubSwitcherOpen(true);
          }}
          onReturnToSeasonSelector={handleReturnToSeasonSelector}
        />
      )}

      {isGMOffersModalOpen && season.phase === 'COMPLETED' && (
        <GMContractOffersModal
          season={season}
          onHonorContractAndAdvance={handleHonorContractAndAdvance}
          onAcceptOfferAndAdvance={handleAcceptGMOfferAndAdvance}
          onReturnToSeasonSelector={handleReturnToSeasonSelector}
          onOpenGMProfile={() => goToClubhouse('GM_PROFILE')}
          onClose={() => setIsGMOffersModalOpen(false)}
        />
      )}

      {hasDilemmaModalOpen && (
        <DilemmaModal
          season={season}
          activeDilemma={activeDilemma}
          lastResolution={lastDilemmaResolution}
          onSelectChoice={handleSelectDilemmaChoice}
          onContinueAfterResolution={handleContinueAfterDilemma}
          onOpenPlayerCard={handleOpenPlayerCard}
        />
      )}

      {modalInterview && (
        <InsiderInterviewModal
          season={season}
          interview={modalInterview}
          onAcknowledgeInterview={handleAcknowledgeInterview}
          onClose={handleDismissActiveInterview}
          zIndexClass={inspectedInterview ? 'z-[60]' : 'z-50'}
        />
      )}

      {activeUrgentOffer && (
        <UrgentTradeOfferModal
          season={season}
          offer={activeUrgentOffer}
          onAccept={handleAcceptIncomingOffer}
          onCounter={handleCounterIncomingOffer}
          onDecline={handleDeclineIncomingOffer}
          onOpenPlayerCard={handleOpenPlayerCard}
          onCompareOffer={(offer) => {
            gameAudio.playCrispClick();
            setTradeCompareOffer(offer);
          }}
          onReviewInInbox={() => {
            handleDismissActiveUrgentOffer();
            handleOpenLeagueWire('INBOX', false);
          }}
          onClose={handleDismissActiveUrgentOffer}
        />
      )}

      {tradeCompareOffer && (
        <TradeOfferComparisonModal
          season={season}
          offer={
            season.leagueWire?.incomingOffers.find(
              (o) => o.id === tradeCompareOffer.id,
            ) ?? tradeCompareOffer
          }
          onOpenPlayerCard={handleOpenPlayerCard}
          onClose={() => {
            gameAudio.playCrispClick();
            setTradeCompareOffer(null);
          }}
        />
      )}

      {completedTradeGrade && (
        <TradeGradeModal
          presentation={completedTradeGrade}
          onOpenRoster={() => {
            setIsEventsInboxOpen(false);
            goToClubhouse(
              'ROSTER',
              season.userTeamId,
              userRosterLegality.recommendedRosterTab,
              'CLUBHOUSE',
            );
          }}
          onOpenGMProfile={() => {
            setIsEventsInboxOpen(false);
            goToClubhouse('GM_PROFILE');
          }}
          onClose={() => {
            gameAudio.playCrispClick();
            setCompletedTradeGrade(null);
          }}
        />
      )}

      {showScoutingReadyModal && pendingScoutingAlert && (
        <ProspectScoutingReadyModal
          season={season}
          alert={pendingScoutingAlert}
          onOpenDraftAndScouting={() => handleAcknowledgeScoutingAlert(true)}
          onLater={() => handleAcknowledgeScoutingAlert(false)}
        />
      )}

      {showIntroBriefing && (
        <FrontOfficeBriefingModal
          season={season}
          onDismiss={handleDismissIntroBriefing}
        />
      )}

        </>
      )}

      {/* Export / Import Franchise Save Backup Modal (Accessible from Header Menu & Season Selector) */}
      {backupModalState && (
        <SaveBackupModal
          initialTab={backupModalState.initialTab}
          slotIndex={slotIndex}
          corruptedSlots={corruptedSlots}
          exportSeason={backupModalState.exportSeason}
          exportSaveName={backupModalState.exportSaveName}
          exportSlotId={backupModalState.exportSlotId}
          defaultImportSlotId={backupModalState.defaultImportSlotId}
          onImportComplete={handleImportBackupComplete}
          onLoadFromBrowserSlot={handleLoadFromBrowserSlot}
          onSavedToBrowserSlot={handleSavedToBrowserSlot}
          onNotify={showStatusToast}
          onClose={() => setBackupModalState(null)}
        />
      )}

      {/* Full-Screen Time-Sliced Simulation Progress Overlay (Intercepts All Pointer/Click Events) */}
      {simBusy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-busy="true"
          aria-label="Simulation in progress"
          data-playground-modal="true"
          data-testid="sim-progress-overlay"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-[#0A1118]/85 backdrop-blur-[3px] touch-none select-none">
          <div
            className="w-full max-w-sm max-h-[calc(100dvh-16px)] overflow-y-auto rounded-2xl border p-5 [@media(max-height:450px)]:p-3.5 shadow-2xl flex flex-col items-center text-center gap-3.5 [@media(max-height:450px)]:gap-2.5"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            <div className="relative flex items-center justify-center w-11 h-11">
              <span
                aria-hidden="true"
                className="w-11 h-11 rounded-full border-[3px] border-[#223142] animate-spin"
                style={{borderTopColor: teamPalette.accentColor}}
              />
              <span
                aria-hidden="true"
                className="absolute w-2.5 h-2.5 rounded-full animate-pulse"
                style={{backgroundColor: teamPalette.accentColor}}
              />
            </div>

            <div className="space-y-1 min-w-0 w-full">
              <div
                className="text-[10px] font-mono font-extrabold uppercase tracking-[0.2em]"
                style={{color: THEME.inkSecondary}}>
                DIAMOND LEDGER · LEAGUE SIM
              </div>
              <div
                data-testid="sim-progress-text"
                aria-live="polite"
                className="text-base sm:text-lg font-bold font-mono tabular-nums tracking-tight"
                style={{color: THEME.inkPrimary}}>
                {simProgress?.text ?? 'Simulating...'}
              </div>
            </div>

            <button
              type="button"
              data-testid="sim-cancel-button"
              disabled={Boolean(simProgress?.cancelling)}
              onClick={handleCancelSim}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl border font-bold text-xs sm:text-sm uppercase tracking-wider transition-colors hover:bg-[#1C2C3D] disabled:opacity-60 disabled:cursor-not-allowed"
              style={{
                backgroundColor: simProgress?.cancelling
                  ? THEME.surfaceRecessed
                  : THEME.crimsonSoft,
                borderColor: simProgress?.cancelling
                  ? THEME.borderHairline
                  : THEME.crimsonBorder,
                color: simProgress?.cancelling
                  ? THEME.inkSecondary
                  : THEME.crimson,
              }}>
              {simProgress?.cancelling
                ? 'Stopping after current day...'
                : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      {/* Unified Non-Blocking Status Feedback Toast (Saved / Auto-Saved / Loaded / Storage Errors) */}
      {statusToast && (
        <div
          role={statusToast.tone === 'error' ? 'alert' : 'status'}
          aria-live={statusToast.tone === 'error' ? 'assertive' : 'polite'}
          data-testid="status-feedback-toast"
          className={`${
            statusToast.tone === 'error'
              ? 'pointer-events-auto'
              : 'pointer-events-none'
          } fixed top-2.5 sm:top-3 left-1/2 -translate-x-1/2 z-[90] px-3.5 py-2 rounded-xl border shadow-2xl text-xs sm:text-sm font-bold flex items-center gap-2 max-w-[calc(100vw-24px)]`}
          style={{
            backgroundColor:
              statusToast.tone === 'error'
                ? 'rgba(38, 15, 20, 0.97)'
                : 'rgba(13, 21, 30, 0.97)',
            borderColor:
              statusToast.tone === 'error'
                ? THEME.crimson
                : statusToast.tone === 'info'
                  ? THEME.infoBorder
                  : THEME.emeraldBorder,
            color:
              statusToast.tone === 'error'
                ? THEME.crimson
                : statusToast.tone === 'info'
                  ? THEME.infoText
                  : THEME.emerald,
          }}>
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full shrink-0"
            style={{
              backgroundColor:
                statusToast.tone === 'error'
                  ? THEME.crimson
                  : statusToast.tone === 'info'
                    ? THEME.infoText
                    : THEME.emerald,
            }}
          />
          <span className="leading-snug">{statusToast.message}</span>
          {statusToast.tone === 'error' && (
            <button
              type="button"
              data-testid="dismiss-error-toast-btn"
              onClick={dismissStatusToast}
              aria-label="Dismiss error notification"
              className="ml-1 w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 hover:bg-white/10"
              style={{
                borderColor: THEME.crimsonBorder,
                color: THEME.crimson,
              }}>
              <X size={13} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
