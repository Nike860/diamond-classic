import type {
  CompletedTradeRecord,
  DraftPickAsset,
  FieldPosition,
  Player,
  Position,
  SeasonState,
  Team,
  TradeAssetRecord,
  TradeGradeLetter,
  TradeGradeReport,
} from './baseballTypes';
import {
  ALL_STAR_DAY,
  DRAFT_ROUNDS,
  getTradeAiRealism,
  MIN_PRO_HITTERS,
  MIN_PRO_PITCHERS,
  SEASON_YEAR,
  TRADE_DEADLINE_DAY,
  TRADE_DEADLINE_DAY_INDEX,
} from './constants';
import {
  autoOptimizeFullLineupAndDefense,
  computeTeamDefenseProfile,
  getSafePlayerDefense,
  syncTeamDefensiveAssignments,
} from './defenseEngine';
import {
  assignJerseyNumber,
  computeReverseStandingsDraftOrder,
} from './draftAndMinorsEngine';
import {
  applyPulseDelta,
  clampNum,
  formatCreditsM,
  formatSalaryM,
  getPlayerAverageRemainingSalaryM,
  getPlayerContractYearsRemaining,
  getPlayerCurrentSeasonSalaryM,
  getTeamPayroll,
  round1,
} from './franchiseEngine';
import {applyGMPerceptionDelta, getPerceptionTier} from './gmCareerEngine';
import {recordStarDeparture} from './rivalryEngine';
import {isPlayerInjured} from './staffEngine';
import {
  clampFanSentiment,
  isFanFavoritePlayer,
  isPublicEnemyPlayer,
} from './utils/fanSentiment';
import {
  evaluateProRosterLegality,
  normalizePitchingStaffSlotsPreserveRoles,
  ProRosterLegalityResult,
} from './utils/rosterLegality';

// ============================================================================
// 0. LEAGUE-WIDE DAY 100 TRADE DEADLINE GUARDS
// ============================================================================

export const TRADE_DEADLINE_PASSED_MESSAGE = `Trade Deadline passed after Day ${TRADE_DEADLINE_DAY} — trades are locked until next season.`;

export function getCurrentSeasonDayNumber(
  state: SeasonState | null | undefined,
): number {
  if (!state) return 1;
  return Math.max(1, (state.currentDayIndex ?? 0) + 1);
}

/**
 * Returns true ONLY during Regular Season Days 1..100 (inclusive; Day 100 is the
 * final day teams can execute trades). Starting on Day 101 through the end of the
 * regular season and postseason, trades are CLOSED / LOCKED for all 30 clubs.
 * Trades reopen cleanly on Day 1 of the next season.
 */
export function isTradeWindowOpen(
  state: SeasonState | null | undefined,
): boolean {
  if (!state) return false;
  if (state.phase === 'OFFSEASON') return true;
  if (state.phase !== 'REGULAR') return false;
  return getCurrentSeasonDayNumber(state) <= TRADE_DEADLINE_DAY;
}

export interface TradeDeadlineStatus {
  isOpen: boolean;
  isOffseason?: boolean;
  isFinalDay: boolean;
  isUrgentStretch: boolean; // Days 91..99
  currentDay: number;
  deadlineDay: number;
  daysRemaining: number;
  deadlineDateStr: string;
}

export function getTradeDeadlineStatus(
  state: SeasonState,
): TradeDeadlineStatus {
  if (state.phase === 'OFFSEASON') {
    return {
      isOpen: true,
      isOffseason: true,
      isFinalDay: false,
      isUrgentStretch: false,
      currentDay: Math.max(1, state.offseasonDay ?? 1),
      deadlineDay: TRADE_DEADLINE_DAY,
      daysRemaining: TRADE_DEADLINE_DAY,
      deadlineDateStr: `${state.year}-07-09`,
    };
  }
  const currentDay = getCurrentSeasonDayNumber(state);
  const isOpen = isTradeWindowOpen(state);
  const daysRemaining = isOpen
    ? Math.max(0, TRADE_DEADLINE_DAY - currentDay)
    : 0;
  const isFinalDay = isOpen && currentDay === TRADE_DEADLINE_DAY;
  const isUrgentStretch =
    isOpen && currentDay > ALL_STAR_DAY && currentDay < TRADE_DEADLINE_DAY;
  const deadlineDateStr =
    state.calendarDays?.[TRADE_DEADLINE_DAY_INDEX]?.dateStr ??
    `${state.year}-07-09`;
  return {
    isOpen,
    isOffseason: false,
    isFinalDay,
    isUrgentStretch,
    currentDay,
    deadlineDay: TRADE_DEADLINE_DAY,
    daysRemaining,
    deadlineDateStr,
  };
}

// ============================================================================
// 1. SAME-SEASON DRAFTED PLAYER TRADE LOCK (SHARED GUARD)
// ============================================================================

export function isPlayerTradeLocked(
  player: Player | null | undefined,
  currentSeasonYear: number,
): boolean {
  if (!player?.draftInfo) return false;
  return player.draftInfo.year >= currentSeasonYear;
}

export function getPlayerTradeLockLabel(
  player: Player,
  currentSeasonYear: number,
): string | null {
  if (!isPlayerTradeLocked(player, currentSeasonYear) || !player.draftInfo) {
    return null;
  }
  const yr = player.draftInfo.year;
  return `Trade Locked · Drafted ${yr} (Eligible ${yr + 1})`;
}

// ============================================================================
// 2. TRADABLE DRAFT PICK OWNERSHIP SYSTEM (3-YEAR ROLLING INVENTORY)
// ============================================================================

export const MAX_ASSETS_PER_SIDE = 5;

export function makeDraftPickId(
  year: number,
  round: 1 | 2 | 3 | 4,
  originalTeamId: string,
): string {
  return `pick_${year}_r${round}_${originalTeamId}`;
}

export function generateDraftPicksForYear(
  teamOrder: string[],
  year: number,
): DraftPickAsset[] {
  const picks: DraftPickAsset[] = [];
  const rounds: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
  for (const round of rounds) {
    for (const tid of teamOrder) {
      picks.push({
        id: makeDraftPickId(year, round, tid),
        year,
        round,
        originalTeamId: tid,
        ownerTeamId: tid,
      });
    }
  }
  return picks;
}

export function generateInitialDraftPicks(
  teamOrder: string[],
  seasonYear: number,
): DraftPickAsset[] {
  return [
    ...generateDraftPicksForYear(teamOrder, seasonYear),
    ...generateDraftPicksForYear(teamOrder, seasonYear + 1),
    ...generateDraftPicksForYear(teamOrder, seasonYear + 2),
  ];
}

/**
 * Non-destructively ensures `state.draftPicks` holds picks for the current year
 * (if not yet completed) plus `year + 1` and `year + 2`, preserving all existing
 * traded `ownerTeamId` assignments.
 */
export function hydrateSeasonTradesAndPicks(state: SeasonState): SeasonState {
  const year = state.year || SEASON_YEAR;
  const teamOrder =
    Array.isArray(state.teamOrder) && state.teamOrder.length > 0
      ? state.teamOrder
      : Object.keys(state.teams ?? {});

  if (!Array.isArray(state.completedTrades)) {
    state.completedTrades = [];
  }

  if (!Array.isArray(state.draftPicks)) {
    state.draftPicks = [];
  }

  // Remove invalid picks referencing non-existent clubs
  const validTeamSet = new Set(teamOrder);
  state.draftPicks = state.draftPicks.filter(
    (pk) =>
      pk &&
      typeof pk.id === 'string' &&
      validTeamSet.has(pk.originalTeamId) &&
      validTeamSet.has(pk.ownerTeamId) &&
      pk.round >= 1 &&
      pk.round <= DRAFT_ROUNDS,
  );

  const existingById = new Set(state.draftPicks.map((pk) => pk.id));
  const yearsNeeded: number[] =
    state.draft?.status === 'COMPLETED'
      ? [year + 1, year + 2]
      : [year, year + 1, year + 2];

  for (const yr of yearsNeeded) {
    for (const pk of generateDraftPicksForYear(teamOrder, yr)) {
      if (!existingById.has(pk.id)) {
        state.draftPicks.push(pk);
        existingById.add(pk.id);
      }
    }
  }

  return state;
}

/**
 * Called during `advanceToNextSeason`: strips consumed prior-year picks,
 * preserves all traded/remaining future picks, and adds fresh `nextYear + 2` picks.
 */
export function advanceDraftPicksForNextSeason(
  state: SeasonState,
  nextYear: number,
): void {
  const teamOrder =
    Array.isArray(state.teamOrder) && state.teamOrder.length > 0
      ? state.teamOrder
      : Object.keys(state.teams ?? {});
  const retained = (state.draftPicks ?? []).filter((pk) => pk.year >= nextYear);
  const existingIds = new Set(retained.map((pk) => pk.id));

  for (const yr of [nextYear, nextYear + 1, nextYear + 2]) {
    for (const pk of generateDraftPicksForYear(teamOrder, yr)) {
      if (!existingIds.has(pk.id)) {
        retained.push(pk);
        existingIds.add(pk.id);
      }
    }
  }

  state.draftPicks = retained;
}

export function isDraftPickConsumed(
  state: SeasonState,
  pick: DraftPickAsset,
): boolean {
  if (pick.year < state.year) return true;
  if (pick.year > state.year) return false;
  if (!state.draft) return false;
  if (state.draft.status === 'COMPLETED') return true;
  if (state.draft.status === 'UPCOMING') return false;

  // Draft is ACTIVE: check whether this (round, originalTeamId) slot was already picked
  const orderIdx = state.draft.draftOrder.indexOf(pick.originalTeamId);
  if (orderIdx < 0) return false;
  const clubs = state.draft.draftOrder.length || 30;
  const slotIndex = (pick.round - 1) * clubs + orderIdx;
  return slotIndex < state.draft.currentPickIndex;
}

export function getTradableDraftPicksForTeam(
  state: SeasonState,
  teamId: string,
): DraftPickAsset[] {
  const picks = (state.draftPicks ?? []).filter(
    (pk) => pk.ownerTeamId === teamId && !isDraftPickConsumed(state, pk),
  );
  const order =
    state.draft?.draftOrder?.length > 0
      ? state.draft.draftOrder
      : computeReverseStandingsDraftOrder(state.teams);
  const slotOf = (tid: string) => {
    const idx = order.indexOf(tid);
    return idx >= 0 ? idx + 1 : 15;
  };
  return [...picks].sort(
    (a, b) =>
      a.year - b.year ||
      a.round - b.round ||
      slotOf(a.originalTeamId) - slotOf(b.originalTeamId),
  );
}

// ============================================================================
// 3. CLUB DIRECTION & POSITIONAL NEEDS
// ============================================================================

export type ClubDirection = 'Contender' | 'Bubble' | 'Rebuilding';

export interface ClubTradeProfile {
  direction: ClubDirection;
  winPct: number;
  gamesPlayed: number;
  needs: Position[];
  payrollM: number;
  budgetM: number;
  capRoomM: number;
  /** Positional need weights in [-1, +1] (-1 = surplus, 0 = neutral, +1 = urgent hole). Transient in-memory only. */
  needWeights?: Partial<Record<Position, number>>;
  /** O(1) lookup of the club's primary starter / top arm ID at each position. Transient in-memory only. */
  starterIdByPosition?: Partial<Record<Position, string>>;
  /** O(1) lookup of healthy player count at each position. Transient in-memory only. */
  healthyCountByPosition?: Partial<Record<Position, number>>;
  /** Top healthy starting pitcher IDs (up to 3) for O(1) thin-rotation protection checks. Transient in-memory only. */
  topSpStarterIds?: string[];
}

const KEY_NEED_POSITIONS: Position[] = [
  'C',
  '1B',
  '2B',
  '3B',
  'SS',
  'LF',
  'CF',
  'RF',
  'SP',
  'RP',
];

const HITTER_POSITIONS: readonly FieldPosition[] = [
  'C',
  '1B',
  '2B',
  '3B',
  'SS',
  'LF',
  'CF',
  'RF',
  'DH',
];

const LEAGUE_POS_BASELINE_OVR = 74;
const LEAGUE_RP_BASELINE_OVR = 73;
const LEAGUE_CL_BASELINE_OVR = 75;
const LONG_TERM_INJURY_DAYS = 15;

interface SinglePassHitterPosAccum {
  allTopOvr: number;
  allTopId: string;
  allTopInjDays: number;
  healthyCount: number;
  healthyTopOvr: number;
  healthyTopId: string;
  healthySecondOvr: number;
  defStarterOvr: number;
  defStarterId: string;
  lineupStarterOvr: number;
  lineupStarterId: string;
  hasLongTermInjuredStarter: boolean;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function getPlayerNeedPositionKey(player: Player): Position {
  if (player.role === 'SP') return 'SP';
  if (player.role === 'CL') return 'CL';
  if (player.role === 'RP') return 'RP';
  return player.position;
}

export function computeClubTradeProfile(
  team: Team,
  state?: SeasonState,
): ClubTradeProfile {
  const gamesPlayed = team.wins + team.losses;
  const winPct = gamesPlayed > 0 ? team.wins / gamesPlayed : 0.5;

  // Blend win% with roster strength early in the season (< 18 games)
  const strengthWinPct = clampNum(0.5 + (team.teamOverall - 67) * 0.015, 0.34, 0.66);
  const weightGames = Math.min(1, gamesPlayed / 22);
  const effectivePct = winPct * weightGames + strengthWinPct * (1 - weightGames);

  let direction: ClubDirection = 'Bubble';
  if (effectivePct >= 0.542) direction = 'Contender';
  else if (effectivePct <= 0.455) direction = 'Rebuilding';

  // Single-pass accumulators over team.roster (zero per-position sorting or array allocations)
  const makeHitterAcc = (): SinglePassHitterPosAccum => ({
    allTopOvr: -1,
    allTopId: '',
    allTopInjDays: 0,
    healthyCount: 0,
    healthyTopOvr: -1,
    healthyTopId: '',
    healthySecondOvr: -1,
    defStarterOvr: -1,
    defStarterId: '',
    lineupStarterOvr: -1,
    lineupStarterId: '',
    hasLongTermInjuredStarter: false,
  });

  const hitterAcc: Record<FieldPosition, SinglePassHitterPosAccum> = {
    C: makeHitterAcc(),
    '1B': makeHitterAcc(),
    '2B': makeHitterAcc(),
    '3B': makeHitterAcc(),
    SS: makeHitterAcc(),
    LF: makeHitterAcc(),
    CF: makeHitterAcc(),
    RF: makeHitterAcc(),
    DH: makeHitterAcc(),
  };

  // SP accumulators (top-3 all for legacy needs & injury check; top-3 healthy for needWeights)
  let spTotalCount = 0;
  let spAll1 = -1;
  let spAll2 = -1;
  let spAll3 = -1;
  let spAll1Id = '';
  let spAll1Inj = 0;
  let spAll2Inj = 0;
  let spAll3Inj = 0;

  let spHealthyCount = 0;
  let spSolidHealthyCount = 0;
  let spH1 = -1;
  let spH2 = -1;
  let spH3 = -1;
  let spH1Id = '';
  let spH2Id = '';
  let spH3Id = '';

  // Combined relief (RP + CL) top-3 for exact legacy needs parity
  let relAllCount = 0;
  let relAll1 = -1;
  let relAll2 = -1;
  let relAll3 = -1;

  // Strict RP accumulators
  let rpAll1 = -1;
  let rpAll1Id = '';
  let rpAll1Inj = 0;
  let rpHealthyCount = 0;
  let rpSolidHealthyCount = 0;
  let rpH1 = -1;
  let rpH2 = -1;
  let rpH3 = -1;
  let rpH1Id = '';

  // Strict CL accumulators
  let clAll1 = -1;
  let clAll1Id = '';
  let clAll1Inj = 0;
  let clHealthyCount = 0;
  let clH1 = -1;
  let clH1Id = '';

  const defAssign = team.defensiveAssignments;
  const assignedDhId = defAssign?.DH;
  let assignedDhOvr = -1;
  let assignedDhInjDays = 0;

  const roster = team.roster ?? [];
  for (let i = 0; i < roster.length; i++) {
    const p = roster[i];
    const ovr = p.overall;
    const injDays =
      p.injury && p.injury.daysRemaining > 0 ? p.injury.daysRemaining : 0;
    const healthy = injDays <= 0;

    if (p.role === 'SP') {
      spTotalCount += 1;
      if (ovr > spAll1) {
        spAll3 = spAll2;
        spAll3Inj = spAll2Inj;
        spAll2 = spAll1;
        spAll2Inj = spAll1Inj;
        spAll1 = ovr;
        spAll1Id = p.id;
        spAll1Inj = injDays;
      } else if (ovr > spAll2) {
        spAll3 = spAll2;
        spAll3Inj = spAll2Inj;
        spAll2 = ovr;
        spAll2Inj = injDays;
      } else if (ovr > spAll3) {
        spAll3 = ovr;
        spAll3Inj = injDays;
      }

      if (healthy) {
        spHealthyCount += 1;
        if (ovr >= 66) spSolidHealthyCount += 1;
        if (ovr > spH1) {
          spH3 = spH2;
          spH3Id = spH2Id;
          spH2 = spH1;
          spH2Id = spH1Id;
          spH1 = ovr;
          spH1Id = p.id;
        } else if (ovr > spH2) {
          spH3 = spH2;
          spH3Id = spH2Id;
          spH2 = ovr;
          spH2Id = p.id;
        } else if (ovr > spH3) {
          spH3 = ovr;
          spH3Id = p.id;
        }
      }
    } else if (p.role === 'RP' || p.role === 'CL') {
      relAllCount += 1;
      if (ovr > relAll1) {
        relAll3 = relAll2;
        relAll2 = relAll1;
        relAll1 = ovr;
      } else if (ovr > relAll2) {
        relAll3 = relAll2;
        relAll2 = ovr;
      } else if (ovr > relAll3) {
        relAll3 = ovr;
      }

      if (p.role === 'CL') {
        if (ovr > clAll1) {
          clAll1 = ovr;
          clAll1Id = p.id;
          clAll1Inj = injDays;
        }
        if (healthy) {
          clHealthyCount += 1;
          if (ovr > clH1) {
            clH1 = ovr;
            clH1Id = p.id;
          }
        }
      } else {
        if (ovr > rpAll1) {
          rpAll1 = ovr;
          rpAll1Id = p.id;
          rpAll1Inj = injDays;
        }
        if (healthy) {
          rpHealthyCount += 1;
          if (ovr >= 66) rpSolidHealthyCount += 1;
          if (ovr > rpH1) {
            rpH3 = rpH2;
            rpH2 = rpH1;
            rpH1 = ovr;
            rpH1Id = p.id;
          } else if (ovr > rpH2) {
            rpH3 = rpH2;
            rpH2 = ovr;
          } else if (ovr > rpH3) {
            rpH3 = ovr;
          }
        }
      }
    }

    if (p.position in hitterAcc) {
      const fPos = p.position as FieldPosition;
      const acc = hitterAcc[fPos];
      if (ovr > acc.allTopOvr) {
        acc.allTopOvr = ovr;
        acc.allTopId = p.id;
        acc.allTopInjDays = injDays;
      }
      const isDefStarter = Boolean(defAssign && defAssign[fPos] === p.id);
      const isStarterHere = isDefStarter || p.lineupSlot !== null;
      if (isStarterHere && injDays >= LONG_TERM_INJURY_DAYS) {
        acc.hasLongTermInjuredStarter = true;
      }
      if (healthy) {
        acc.healthyCount += 1;
        if (ovr > acc.healthyTopOvr) {
          acc.healthySecondOvr = acc.healthyTopOvr;
          acc.healthyTopOvr = ovr;
          acc.healthyTopId = p.id;
        } else if (ovr > acc.healthySecondOvr) {
          acc.healthySecondOvr = ovr;
        }
        if (isDefStarter) {
          acc.defStarterOvr = ovr;
          acc.defStarterId = p.id;
        } else if (p.lineupSlot !== null && ovr > acc.lineupStarterOvr) {
          acc.lineupStarterOvr = ovr;
          acc.lineupStarterId = p.id;
        }
      }
    }

    if (assignedDhId && p.id === assignedDhId) {
      assignedDhOvr = ovr;
      assignedDhInjDays = injDays;
    }
  }

  // Legacy top-3 positional needs (exact parity with prior calculation)
  const posScores: Array<{pos: Position; score: number}> = [];
  for (const pos of KEY_NEED_POSITIONS) {
    if (pos === 'SP') {
      const spN = Math.min(3, spTotalCount);
      const spSum =
        (spN >= 1 ? spAll1 : 0) +
        (spN >= 2 ? spAll2 : 0) +
        (spN >= 3 ? spAll3 : 0);
      const top3Avg = spN > 0 ? spSum / spN : 50;
      posScores.push({pos: 'SP', score: top3Avg + (spTotalCount < 5 ? -8 : 0)});
    } else if (pos === 'RP') {
      const relN = Math.min(3, relAllCount);
      const relSum =
        (relN >= 1 ? relAll1 : 0) +
        (relN >= 2 ? relAll2 : 0) +
        (relN >= 3 ? relAll3 : 0);
      const top3Avg = relN > 0 ? relSum / relN : 50;
      posScores.push({pos: 'RP', score: top3Avg + 2});
    } else {
      const topOvr = hitterAcc[pos as FieldPosition]?.allTopOvr ?? -1;
      posScores.push({pos, score: topOvr >= 0 ? topOvr : 46});
    }
  }
  posScores.sort((a, b) => a.score - b.score);
  const needs = posScores.slice(0, 3).map((x) => x.pos);

  // Continuous positional need weights [-1 = surplus .. +1 = hole] & O(1) starter metadata
  const needWeights: Partial<Record<Position, number>> = {};
  const starterIdByPosition: Partial<Record<Position, string>> = {};
  const healthyCountByPosition: Partial<Record<Position, number>> = {};

  for (const pos of HITTER_POSITIONS) {
    const acc = hitterAcc[pos];
    const activeStarterId =
      acc.defStarterId || acc.lineupStarterId || acc.healthyTopId || acc.allTopId;
    const activeStarterOvr =
      acc.defStarterOvr >= 0
        ? acc.defStarterOvr
        : acc.lineupStarterOvr >= 0
          ? acc.lineupStarterOvr
          : acc.healthyTopOvr;
    const starterLongTermInj =
      acc.hasLongTermInjuredStarter ||
      acc.allTopInjDays >= LONG_TERM_INJURY_DAYS;

    let strengthTerm: number;
    let depthTerm: number;
    let injuryTerm = starterLongTermInj ? 0.4 : 0;

    if (pos === 'DH' && acc.healthyCount === 0 && assignedDhOvr >= 0) {
      // Clubs often slot a healthy slugger at DH without carrying a natural-DH label
      strengthTerm = clampNum(
        (LEAGUE_POS_BASELINE_OVR - assignedDhOvr) / 22,
        -0.38,
        0.55,
      );
      depthTerm = assignedDhInjDays > 0 ? 0.4 : 0.08;
      if (assignedDhInjDays >= LONG_TERM_INJURY_DAYS) {
        injuryTerm = Math.max(injuryTerm, 0.4);
      }
    } else {
      strengthTerm =
        acc.healthyCount > 0
          ? clampNum(
              (LEAGUE_POS_BASELINE_OVR - activeStarterOvr) / 22,
              -0.38,
              0.65,
            )
          : 0.55;

      if (acc.healthyCount === 0) {
        depthTerm = 0.55;
      } else if (acc.healthyCount === 1) {
        depthTerm = 0.18;
      } else if (acc.healthyCount === 2) {
        depthTerm = 0;
      } else {
        const extraDepth = Math.min(2, acc.healthyCount - 3);
        const backupQuality =
          acc.healthySecondOvr >= 70
            ? 1.0
            : acc.healthySecondOvr >= 64
              ? 0.78
              : 0.5;
        depthTerm = -(0.42 + extraDepth * 0.14) * backupQuality;
      }
    }

    needWeights[pos] = round3(
      clampNum(strengthTerm + depthTerm + injuryTerm, -1, 1),
    );
    healthyCountByPosition[pos] = acc.healthyCount;
    if (activeStarterId) {
      starterIdByPosition[pos] = activeStarterId;
    }
  }

  // SP needWeight: healthy count vs 5 + top-3 healthy SP avg OVR + long-term injury boost
  const spHCountTop3 = Math.min(3, spHealthyCount);
  const spHSum =
    (spHCountTop3 >= 1 ? spH1 : 0) +
    (spHCountTop3 >= 2 ? spH2 : 0) +
    (spHCountTop3 >= 3 ? spH3 : 0);
  const spHealthyTop3Avg = spHCountTop3 > 0 ? spHSum / spHCountTop3 : 52;
  const spStrengthTerm = clampNum(
    (LEAGUE_POS_BASELINE_OVR - spHealthyTop3Avg) / 20,
    -0.38,
    0.6,
  );
  let spDepthTerm = 0;
  if (spHealthyCount < 5) {
    spDepthTerm = Math.min(0.75, (5 - spHealthyCount) * 0.24);
  } else if (spHealthyCount >= 6) {
    const extraSps = Math.min(3, spHealthyCount - 6);
    const spQualityScale =
      spSolidHealthyCount >= 6 ? 1.0 : spSolidHealthyCount >= 5 ? 0.78 : 0.5;
    spDepthTerm = -Math.min(0.62, (0.38 + extraSps * 0.12) * spQualityScale);
  }
  const spTop3LongTermInj =
    spAll1Inj >= LONG_TERM_INJURY_DAYS ||
    spAll2Inj >= LONG_TERM_INJURY_DAYS ||
    spAll3Inj >= LONG_TERM_INJURY_DAYS;
  const spInjuryTerm = spTop3LongTermInj ? 0.38 : 0;
  needWeights.SP = round3(
    clampNum(spStrengthTerm + spDepthTerm + spInjuryTerm, -1, 1),
  );
  healthyCountByPosition.SP = spHealthyCount;
  if (spH1Id || spAll1Id) {
    starterIdByPosition.SP = spH1Id || spAll1Id;
  }
  const topSpStarterIds: string[] = [];
  if (spH1Id) topSpStarterIds.push(spH1Id);
  if (spH2Id) topSpStarterIds.push(spH2Id);
  if (spH3Id) topSpStarterIds.push(spH3Id);

  // RP needWeight: healthy count vs 6-7 + top-3 healthy RP avg OVR + top arm injury boost
  const rpHCountTop3 = Math.min(3, rpHealthyCount);
  const rpHSum =
    (rpHCountTop3 >= 1 ? rpH1 : 0) +
    (rpHCountTop3 >= 2 ? rpH2 : 0) +
    (rpHCountTop3 >= 3 ? rpH3 : 0);
  const rpHealthyTop3Avg = rpHCountTop3 > 0 ? rpHSum / rpHCountTop3 : 52;
  const rpStrengthTerm = clampNum(
    (LEAGUE_RP_BASELINE_OVR - rpHealthyTop3Avg) / 20,
    -0.38,
    0.55,
  );
  let rpDepthTerm = 0;
  if (rpHealthyCount <= 3) {
    rpDepthTerm = 0.55;
  } else if (rpHealthyCount === 4) {
    rpDepthTerm = 0.32;
  } else if (rpHealthyCount === 5) {
    rpDepthTerm = 0.14;
  } else if (rpHealthyCount >= 8) {
    const extraRps = Math.min(3, rpHealthyCount - 8);
    const rpQualityScale = rpSolidHealthyCount >= 6 ? 1.0 : 0.72;
    rpDepthTerm = -Math.min(0.6, (0.36 + extraRps * 0.12) * rpQualityScale);
  }
  const rpInjuryTerm = rpAll1Inj >= LONG_TERM_INJURY_DAYS ? 0.35 : 0;
  needWeights.RP = round3(
    clampNum(rpStrengthTerm + rpDepthTerm + rpInjuryTerm, -1, 1),
  );
  healthyCountByPosition.RP = rpHealthyCount;
  if (rpH1Id || rpAll1Id) {
    starterIdByPosition.RP = rpH1Id || rpAll1Id;
  }

  // CL needWeight: healthy closer count vs 1 + closer OVR vs baseline + closer injury boost
  const clStrengthTerm =
    clHealthyCount > 0
      ? clampNum((LEAGUE_CL_BASELINE_OVR - clH1) / 20, -0.38, 0.55)
      : 0.55;
  const clDepthTerm =
    clHealthyCount === 0
      ? 0.55
      : clHealthyCount === 1
        ? 0
        : -Math.min(0.62, 0.42 + (clHealthyCount - 2) * 0.14);
  const clInjuryTerm = clAll1Inj >= LONG_TERM_INJURY_DAYS ? 0.4 : 0;
  needWeights.CL = round3(
    clampNum(clStrengthTerm + clDepthTerm + clInjuryTerm, -1, 1),
  );
  healthyCountByPosition.CL = clHealthyCount;
  if (clH1Id || clAll1Id) {
    starterIdByPosition.CL = clH1Id || clAll1Id;
  }

  const payrollM = getTeamPayroll(team);
  const budgetM = team.finances?.salaryBudget ?? 145;
  const capRoomM = round1(budgetM - payrollM);
  void state;

  return {
    direction,
    winPct,
    gamesPlayed,
    needs,
    payrollM,
    budgetM,
    capRoomM,
    needWeights,
    starterIdByPosition,
    healthyCountByPosition,
    topSpStarterIds,
  };
}

// ============================================================================
// 4. AI GM TRADE VALUE ENGINE (PLAYERS & DRAFT PICKS)
// ============================================================================

function computePlayerSeasonPerfModifier(player: Player): number {
  const isPitcher =
    player.role === 'SP' || player.role === 'RP' || player.role === 'CL';
  if (!isPitcher) {
    const b = player.batting;
    const pa = b.pa > 0 ? b.pa : b.ab + b.bb;
    if (pa < 25 || b.ab <= 0) return 1.0;
    const singles = Math.max(0, b.h - b.doubles - b.triples - b.hr);
    const slg = (singles + 2 * b.doubles + 3 * b.triples + 4 * b.hr) / b.ab;
    const obp = (b.h + b.bb) / Math.max(1, pa);
    const ops = obp + slg;
    const weight = Math.min(1, pa / 180);
    return clampNum(1 + (ops - 0.725) * 0.42 * weight, 0.84, 1.22);
  }
  const p = player.pitching;
  if (p.outs < 18) return 1.0;
  const era = (p.er * 27) / p.outs;
  const weight = Math.min(1, p.outs / 150);
  return clampNum(1 + (3.95 - era) * 0.065 * weight, 0.82, 1.22);
}

function estimateFairMarketSalaryM(player: Player): number {
  const ovrDelta = Math.max(0, player.overall - 54);
  let fair = 0.8 + Math.pow(ovrDelta / 10.2, 2.28) * 1.15;
  if (player.role === 'SP') fair *= 1.15;
  else if (player.role === 'RP') fair *= 0.65;
  else if (player.role === 'BENCH') fair *= 0.6;
  return clampNum(fair, 0.8, 34.0);
}

export function evaluatePlayerTradeValue(
  player: Player,
  partnerProfile: ClubTradeProfile,
  side: 'PARTNER_RECEIVING' | 'PARTNER_GIVING',
  tradeAiRealism?: number,
): number {
  const isMinor = player.level === 'MILB';
  const ovr = player.overall;
  const pot = Math.max(ovr, player.potential);
  const age = player.age;

  // 1. Core Current Talent Value (exponential above 64 OVR so elite stars cost a haul)
  const ovrAboveFloor = Math.max(0, ovr - 48);
  let baseTalent = 4 + Math.pow(ovrAboveFloor / 10, 2.08) * 7.8;

  // 2. Potential Upside Value (strongest for young prospects age <= 24)
  const headroom = Math.max(0, pot - ovr);
  const ageUpsideScale =
    age <= 20
      ? 1.5
      : age <= 22
        ? 1.32
        : age <= 24
          ? 1.05
          : age <= 26
            ? 0.62
            : 0.18;
  const potAboveBase = Math.max(0, pot - 66);
  const upsideValue =
    (headroom * 0.88 + Math.pow(potAboveBase / 10, 1.85) * 4.2) *
    ageUpsideScale;

  // 3. Age Curve Multiplier on current production
  const ageMult =
    age <= 24
      ? 1.1
      : age <= 28
        ? 1.08
        : age <= 31
          ? 0.96
          : age <= 34
            ? 0.78
            : 0.56;

  // 4. Live Season Performance Multiplier (for MLB players)
  const perfMult = isMinor ? 1.0 : computePlayerSeasonPerfModifier(player);

  // 5. Premium Position & Defense Weight
  const posMult =
    player.position === 'SS' ||
    player.position === 'CF' ||
    player.position === 'C' ||
    player.position === 'SP'
      ? 1.08
      : player.position === 'RP'
        ? 0.84
        : player.position === 'DH'
          ? 0.92
          : 1.0;

  let rawValue = (baseTalent * ageMult * perfMult + upsideValue) * posMult;

  // 6. Contract Surplus / Albatross Adjustment (uses full per-season salarySchedule AAV & remaining term)
  const fairSal = estimateFairMarketSalaryM(player);
  const actualSal = getPlayerAverageRemainingSalaryM(player);
  const yrs = Math.max(1, getPlayerContractYearsRemaining(player));
  const annualSurplus = fairSal - actualSal; // positive = bargain, negative = overpaid
  const contractAdj =
    annualSurplus >= 0
      ? Math.min(18, annualSurplus * Math.min(3.5, yrs) * 0.62)
      : Math.max(-24, annualSurplus * Math.min(3.5, yrs) * 0.88);
  rawValue += contractAdj;

  // Rental discount for 1-year veterans
  if (!isMinor && yrs <= 1 && age >= 28) {
    rawValue *= 0.86;
  }

  // 7. Injury Discount
  if (isPlayerInjured(player)) {
    const days = player.injury?.daysRemaining ?? 7;
    rawValue *= days >= 12 ? 0.84 : 0.91;
  }

  const realism =
    typeof tradeAiRealism === 'number' && Number.isFinite(tradeAiRealism)
      ? clampNum(tradeAiRealism, 0, 1.5)
      : getTradeAiRealism();
  const usePositionalNeedModel =
    realism > 0 && Boolean(partnerProfile.needWeights);

  // 8. Partner GM Context (Contender vs Bubble vs Rebuilding)
  const dir = partnerProfile.direction;
  if (side === 'PARTNER_RECEIVING') {
    if (dir === 'Contender') {
      if (!isMinor && ovr >= 76) rawValue *= 1.16;
      else if (isMinor && ovr < 64) rawValue *= 0.9;
    } else if (dir === 'Rebuilding') {
      if (age <= 24 && pot >= 78) rawValue *= 1.24;
      else if (age >= 31 && !isMinor) rawValue *= 0.72;
    }
    if (!usePositionalNeedModel) {
      // Exact legacy behavior when tradeAiRealism <= 0 or needWeights absent
      if (partnerProfile.needs.includes(player.position)) {
        rawValue *= 1.1;
      }
    } else {
      const posKey = getPlayerNeedPositionKey(player);
      const weight = clampNum(partnerProfile.needWeights![posKey] ?? 0, -1, 1);
      const needMult = clampNum(1 + 0.14 * weight * realism, 0.79, 1.21);
      rawValue *= needMult;
    }
  } else {
    // PARTNER_GIVING (AI club resistance / willingness to move own pieces)
    if (dir === 'Contender') {
      if (!isMinor && ovr >= 78) rawValue *= 1.2; // Contenders guard core MLB starters!
      else if (!isMinor && ovr >= 73) rawValue *= 1.1;
    } else if (dir === 'Rebuilding') {
      if (age <= 24 && pot >= 82) rawValue *= 1.22; // Rebuilders guard top prospects!
      else if (!isMinor && age >= 30 && yrs <= 2) rawValue *= 0.88; // Willing to shop rentals
    } else {
      if (!isMinor && ovr >= 82) rawValue *= 1.12;
    }

    if (usePositionalNeedModel) {
      const posKey = getPlayerNeedPositionKey(player);
      const weight = clampNum(partnerProfile.needWeights![posKey] ?? 0, -1, 1);
      if (weight >= 0.4 && !isMinor) {
        const healthyCount = partnerProfile.healthyCountByPosition?.[posKey];
        const starterId = partnerProfile.starterIdByPosition?.[posKey];
        let isUnbackedStarter = false;
        if (posKey === 'SP') {
          const isTopSp =
            starterId === player.id ||
            Boolean(partnerProfile.topSpStarterIds?.includes(player.id)) ||
            (player.rotationSlot !== null &&
              player.rotationSlot >= 1 &&
              player.rotationSlot <= 5);
          isUnbackedStarter =
            isTopSp && typeof healthyCount === 'number' && healthyCount <= 5;
        } else if (posKey === 'RP') {
          isUnbackedStarter =
            starterId === player.id &&
            typeof healthyCount === 'number' &&
            healthyCount <= 4;
        } else {
          // Position players (C..DH) and CL
          isUnbackedStarter =
            starterId === player.id &&
            typeof healthyCount === 'number' &&
            healthyCount <= 1;
        }

        if (isUnbackedStarter) {
          const severity = Math.min(1, (weight - 0.4) / 0.6);
          const resistBonus = (0.06 + 0.06 * severity) * realism;
          rawValue *= 1 + Math.min(0.18, resistBonus);
        }
      } else if (weight <= -0.4) {
        rawValue *= Math.max(0.85, 1 - 0.06 * realism);
      }
    }
  }

  return Math.max(2, round1(rawValue));
}

export interface DraftPickValuation {
  value: number;
  estSlot: number;
  slotRangeLabel: string;
  originalTeamCode: string;
}

export function evaluateDraftPickTradeValue(
  pick: DraftPickAsset,
  state: SeasonState,
  partnerProfile: ClubTradeProfile,
  side: 'PARTNER_RECEIVING' | 'PARTNER_GIVING',
): DraftPickValuation {
  const order =
    state.draft?.draftOrder?.length > 0 && pick.year === state.year
      ? state.draft.draftOrder
      : computeReverseStandingsDraftOrder(state.teams);

  const idx = order.indexOf(pick.originalTeamId);
  const estSlot = idx >= 0 ? idx + 1 : 15;
  const origTeam = state.teams[pick.originalTeamId];
  const originalTeamCode = origTeam?.code ?? pick.originalTeamId.toUpperCase();

  // Compute readable slot range label (tighter for current year, wider for future years)
  const yearOffset = Math.max(0, pick.year - state.year);
  const spread = yearOffset === 0 ? 2 : yearOffset === 1 ? 5 : 7;
  const low = Math.max(1, estSlot - spread);
  const high = Math.min(30, estSlot + spread);
  const slotRangeLabel =
    yearOffset === 0 && state.draft?.status === 'ACTIVE'
      ? `Pick #${estSlot}`
      : low === high
        ? `Est. #${low}`
        : `Est. #${low}–#${high}`;

  // Normalize slot quality: 1.0 = #1 overall, 0.0 = #30 overall
  const slotQuality = clampNum((30 - estSlot) / 29, 0, 1);

  let baseValue = 4;
  if (pick.round === 1) {
    // Bottom-5 1st rounder carries elite franchise value (~58–78); mid ~38–48; late ~26–35
    const topFiveBonus = estSlot <= 5 ? (6 - estSlot) * 4.5 : 0;
    baseValue = 26 + Math.pow(slotQuality, 1.35) * 32 + topFiveBonus;
  } else if (pick.round === 2) {
    baseValue = 13 + slotQuality * 13;
  } else if (pick.round === 3) {
    baseValue = 6.5 + slotQuality * 6.5;
  } else {
    baseValue = 3 + slotQuality * 3.5;
  }

  // Near-term picks slightly higher than far-term picks
  const yearMult = yearOffset === 0 ? 1.06 : yearOffset === 1 ? 1.0 : 0.92;
  let val = baseValue * yearMult;

  // GM direction weighting
  if (partnerProfile.direction === 'Rebuilding') {
    val *= side === 'PARTNER_RECEIVING' ? 1.2 : 1.16;
  } else if (partnerProfile.direction === 'Contender') {
    val *= side === 'PARTNER_RECEIVING' ? 0.92 : 0.92;
  }

  return {
    value: Math.max(2, round1(val)),
    estSlot,
    slotRangeLabel,
    originalTeamCode,
  };
}

// ============================================================================
// 5. TRADE PROPOSAL EVALUATION & VERDICT ENGINE
// ============================================================================

export type TradeVerdict =
  | 'Not Close'
  | 'Needs Sweetener'
  | 'Close'
  | 'Likely Accept'
  | 'Strong Offer';

export interface TradeProposalInput {
  partnerTeamId: string;
  userPlayerIds: string[];
  userPickIds: string[];
  partnerPlayerIds: string[];
  partnerPickIds: string[];
}

export interface TradeEvaluationResult {
  valid: boolean;
  validationError?: string;
  accepted: boolean;
  verdict: TradeVerdict;
  interestScore: number; // 0..100
  userOfferValue: number; // value partner places on what user sends
  partnerOfferValue: number; // value partner places on what partner gives up
  valueGap: number; // userOfferValue - partnerOfferValue (positive favors partner)
  userOutSalaryM: number;
  userInSalaryM: number;
  userNetPayrollM: number;
  userPostPayrollM: number;
  userBudgetM: number;
  partnerOutSalaryM: number;
  partnerInSalaryM: number;
  partnerNetPayrollM: number;
  partnerPostPayrollM: number;
  partnerBudgetM: number;
  gmQuote: string;
  partnerProfile: ClubTradeProfile;
}

function findTeamPlayer(team: Team, playerId: string): Player | undefined {
  return (
    team.roster.find((p) => p.id === playerId) ??
    team.minorRoster?.find((p) => p.id === playerId)
  );
}

export function evaluateTradeProposal(
  state: SeasonState,
  proposal: TradeProposalInput,
  tradeAiRealism?: number,
): TradeEvaluationResult {
  const userTeam = state.teams[state.userTeamId];
  const partnerTeam = state.teams[proposal.partnerTeamId];

  const fallbackProfile: ClubTradeProfile = partnerTeam
    ? computeClubTradeProfile(partnerTeam, state)
    : {
        direction: 'Bubble',
        winPct: 0.5,
        gamesPlayed: 0,
        needs: ['SP', 'SS', 'CF'],
        payrollM: 120,
        budgetM: 145,
        capRoomM: 25,
      };

  const makeInvalid = (msg: string): TradeEvaluationResult => ({
    valid: false,
    validationError: msg,
    accepted: false,
    verdict: 'Not Close',
    interestScore: 0,
    userOfferValue: 0,
    partnerOfferValue: 0,
    valueGap: 0,
    userOutSalaryM: 0,
    userInSalaryM: 0,
    userNetPayrollM: 0,
    userPostPayrollM: userTeam ? getTeamPayroll(userTeam) : 0,
    userBudgetM: userTeam?.finances.salaryBudget ?? 145,
    partnerOutSalaryM: 0,
    partnerInSalaryM: 0,
    partnerNetPayrollM: 0,
    partnerPostPayrollM: fallbackProfile.payrollM,
    partnerBudgetM: fallbackProfile.budgetM,
    gmQuote: msg,
    partnerProfile: fallbackProfile,
  });

  if (!isTradeWindowOpen(state)) {
    return makeInvalid(TRADE_DEADLINE_PASSED_MESSAGE);
  }

  if (!userTeam || !partnerTeam || userTeam.id === partnerTeam.id) {
    return makeInvalid('Select a valid trade partner club.');
  }

  const userTotalAssets =
    proposal.userPlayerIds.length + proposal.userPickIds.length;
  const partnerTotalAssets =
    proposal.partnerPlayerIds.length + proposal.partnerPickIds.length;

  if (userTotalAssets === 0 && partnerTotalAssets === 0) {
    return makeInvalid(
      `Add players or Draft Picks on both sides to evaluate a deal with ${partnerTeam.city}.`,
    );
  }
  if (userTotalAssets > MAX_ASSETS_PER_SIDE || partnerTotalAssets > MAX_ASSETS_PER_SIDE) {
    return makeInvalid(
      `Each club may include up to ${MAX_ASSETS_PER_SIDE} assets per trade.`,
    );
  }

  const userPlayers: Player[] = [];
  for (const pid of proposal.userPlayerIds) {
    const p = findTeamPlayer(userTeam, pid);
    if (!p) return makeInvalid('One of your selected players is no longer on your club.');
    if (isPlayerTradeLocked(p, state.year)) {
      return makeInvalid(
        `${p.name} was drafted in ${p.draftInfo!.year} and is trade-locked until ${p.draftInfo!.year + 1}.`,
      );
    }
    userPlayers.push(p);
  }

  const partnerPlayers: Player[] = [];
  for (const pid of proposal.partnerPlayerIds) {
    const p = findTeamPlayer(partnerTeam, pid);
    if (!p) return makeInvalid('One of the partner players is no longer on their club.');
    if (isPlayerTradeLocked(p, state.year)) {
      return makeInvalid(
        `${p.name} was drafted in ${p.draftInfo!.year} and is trade-locked until ${p.draftInfo!.year + 1}.`,
      );
    }
    partnerPlayers.push(p);
  }

  const allPicks = state.draftPicks ?? [];
  const userPicks: DraftPickAsset[] = [];
  for (const pkId of proposal.userPickIds) {
    const pk = allPicks.find((x) => x.id === pkId);
    if (!pk || pk.ownerTeamId !== userTeam.id || isDraftPickConsumed(state, pk)) {
      return makeInvalid('One of your selected Draft Picks is no longer available.');
    }
    userPicks.push(pk);
  }

  const partnerPicks: DraftPickAsset[] = [];
  for (const pkId of proposal.partnerPickIds) {
    const pk = allPicks.find((x) => x.id === pkId);
    if (!pk || pk.ownerTeamId !== partnerTeam.id || isDraftPickConsumed(state, pk)) {
      return makeInvalid('One of the partner Draft Picks is no longer available.');
    }
    partnerPicks.push(pk);
  }

  // Ensure neither organization drops below minimum playable floor (22 total Pro + Minor players)
  const minOrgPlayers = MIN_PRO_HITTERS + MIN_PRO_PITCHERS;
  const userOrgAfter =
    userTeam.roster.length +
    (userTeam.minorRoster?.length ?? 0) -
    userPlayers.length +
    partnerPlayers.length;
  const partnerOrgAfter =
    partnerTeam.roster.length +
    (partnerTeam.minorRoster?.length ?? 0) -
    partnerPlayers.length +
    userPlayers.length;
  if (userOrgAfter < minOrgPlayers) {
    return makeInvalid(
      `Your organization must keep at least ${minOrgPlayers} total Pro + Minor League players.`,
    );
  }
  if (partnerOrgAfter < minOrgPlayers) {
    return makeInvalid(
      `${partnerTeam.code} must keep at least ${minOrgPlayers} total Pro + Minor League players.`,
    );
  }

  // Compute PLB Payroll impacts (strictly in M CR, using active current-season Year 0 salary)
  const plbSal = (p: Player) =>
    p.level === 'PLB' ? getPlayerCurrentSeasonSalaryM(p) : 0;
  const userOutSalaryM = round1(userPlayers.reduce((s, p) => s + plbSal(p), 0));
  const userInSalaryM = round1(partnerPlayers.reduce((s, p) => s + plbSal(p), 0));
  const userNetPayrollM = round1(userInSalaryM - userOutSalaryM);
  const userCurPayroll = getTeamPayroll(userTeam);
  const userPostPayrollM = round1(Math.max(0, userCurPayroll + userNetPayrollM));
  const userBudgetM = userTeam.finances.salaryBudget;

  const partnerOutSalaryM = userInSalaryM;
  const partnerInSalaryM = userOutSalaryM;
  const partnerNetPayrollM = round1(partnerInSalaryM - partnerOutSalaryM);
  const partnerCurPayroll = fallbackProfile.payrollM;
  const partnerPostPayrollM = round1(
    Math.max(0, partnerCurPayroll + partnerNetPayrollM),
  );
  const partnerBudgetM = fallbackProfile.budgetM;

  if (userTotalAssets === 0 || partnerTotalAssets === 0) {
    return {
      valid: false,
      validationError:
        userTotalAssets === 0
          ? `Add at least one player or Draft Pick to send to ${partnerTeam.code}.`
          : `Select at least one player or Draft Pick from ${partnerTeam.code}.`,
      accepted: false,
      verdict: 'Not Close',
      interestScore: 0,
      userOfferValue: 0,
      partnerOfferValue: 0,
      valueGap: 0,
      userOutSalaryM,
      userInSalaryM,
      userNetPayrollM,
      userPostPayrollM,
      userBudgetM,
      partnerOutSalaryM,
      partnerInSalaryM,
      partnerNetPayrollM,
      partnerPostPayrollM,
      partnerBudgetM,
      gmQuote:
        userTotalAssets === 0
          ? `"We're listening on our end — put together a return package from ${userTeam.code} and let's talk."`
          : `"Tell us who or which Draft Picks you're targeting from ${partnerTeam.city}."`,
      partnerProfile: fallbackProfile,
    };
  }

  const resolvedRealism =
    typeof tradeAiRealism === 'number' && Number.isFinite(tradeAiRealism)
      ? clampNum(tradeAiRealism, 0, 1.5)
      : getTradeAiRealism();

  // Score both packages from Partner GM's perspective
  const userAssetScores = [
    ...userPlayers.map((p) =>
      evaluatePlayerTradeValue(
        p,
        fallbackProfile,
        'PARTNER_RECEIVING',
        resolvedRealism,
      ),
    ),
    ...userPicks.map(
      (pk) =>
        evaluateDraftPickTradeValue(pk, state, fallbackProfile, 'PARTNER_RECEIVING')
          .value,
    ),
  ].sort((a, b) => b - a);

  const partnerAssetScores = [
    ...partnerPlayers.map((p) =>
      evaluatePlayerTradeValue(
        p,
        fallbackProfile,
        'PARTNER_GIVING',
        resolvedRealism,
      ),
    ),
    ...partnerPicks.map(
      (pk) =>
        evaluateDraftPickTradeValue(pk, state, fallbackProfile, 'PARTNER_GIVING')
          .value,
    ),
  ].sort((a, b) => b - a);

  // Anti-quantity-stuffing consolidation curve: 5 low-value bench pieces cannot buy an 88 OVR superstar
  const consolidate = (scores: number[]) =>
    scores.reduce((sum, val, idx) => {
      const weight = idx === 0 ? 1.0 : idx === 1 ? 0.94 : idx === 2 ? 0.86 : 0.78;
      return sum + val * weight;
    }, 0);

  let userOfferValue = round1(consolidate(userAssetScores));
  let partnerOfferValue = round1(consolidate(partnerAssetScores));

  // Star consolidation tax when user targets a marquee piece (value >= 55) without sending a strong centerpiece
  const topPartnerVal = partnerAssetScores[0] ?? 0;
  const topUserVal = userAssetScores[0] ?? 0;
  if (topPartnerVal >= 58 && topUserVal < topPartnerVal * 0.55) {
    partnerOfferValue = round1(partnerOfferValue * 1.12);
  }

  // Partner payroll budget pressure check
  const partnerOverAfter = partnerPostPayrollM - partnerBudgetM;
  if (partnerNetPayrollM > 3 && partnerOverAfter > 5) {
    // Partner GM dislikes taking on heavy salary past their budget
    const budgetPenalty = Math.min(18, (partnerOverAfter - 5) * 1.15);
    userOfferValue = round1(Math.max(1, userOfferValue - budgetPenalty));
  } else if (
    partnerNetPayrollM < -4 &&
    partnerCurPayroll > partnerBudgetM - 2
  ) {
    // Relief when shedding payroll near/over cap
    userOfferValue = round1(userOfferValue + Math.min(8, Math.abs(partnerNetPayrollM) * 0.45));
  }

  const ratio = userOfferValue / Math.max(4, partnerOfferValue);
  const valueGap = round1(userOfferValue - partnerOfferValue);

  // Map ratio to intuitive 0..100 GM Interest meter (ratio ~1.02 => 75 "Likely Accept")
  const interestScore = Math.round(
    clampNum((ratio - 0.32) / 0.88, 0, 1) * 100,
  );

  let verdict: TradeVerdict = 'Not Close';
  let accepted = false;
  if (interestScore >= 85) {
    verdict = 'Strong Offer';
    accepted = true;
  } else if (interestScore >= 72) {
    verdict = 'Likely Accept';
    accepted = true;
  } else if (interestScore >= 56) {
    verdict = 'Close';
  } else if (interestScore >= 38) {
    verdict = 'Needs Sweetener';
  } else {
    verdict = 'Not Close';
  }

  const gmQuote = buildGmResponseQuote({
    partnerTeam,
    partnerProfile: fallbackProfile,
    userPlayers,
    userPicks,
    partnerPlayers,
    partnerPicks,
    verdict,
    ratio,
    partnerOverAfter,
    partnerNetPayrollM,
    state,
  });

  return {
    valid: true,
    accepted,
    verdict,
    interestScore,
    userOfferValue,
    partnerOfferValue,
    valueGap,
    userOutSalaryM,
    userInSalaryM,
    userNetPayrollM,
    userPostPayrollM,
    userBudgetM,
    partnerOutSalaryM,
    partnerInSalaryM,
    partnerNetPayrollM,
    partnerPostPayrollM,
    partnerBudgetM,
    gmQuote,
    partnerProfile: fallbackProfile,
  };
}

function buildGmResponseQuote(args: {
  partnerTeam: Team;
  partnerProfile: ClubTradeProfile;
  userPlayers: Player[];
  userPicks: DraftPickAsset[];
  partnerPlayers: Player[];
  partnerPicks: DraftPickAsset[];
  verdict: TradeVerdict;
  ratio: number;
  partnerOverAfter: number;
  partnerNetPayrollM: number;
  state: SeasonState;
}): string {
  const {
    partnerTeam,
    partnerProfile,
    userPlayers,
    userPicks,
    partnerPlayers,
    partnerPicks,
    verdict,
    partnerOverAfter,
    partnerNetPayrollM,
  } = args;

  const headlineTarget =
    [...partnerPlayers].sort((a, b) => b.overall - a.overall)[0] ?? null;
  const headlineOffer =
    [...userPlayers].sort((a, b) => b.overall - a.overall)[0] ?? null;
  const hasUserPick = userPicks.length > 0;
  const hasPartnerPick = partnerPicks.length > 0;
  const dir = partnerProfile.direction;

  if (verdict === 'Strong Offer') {
    if (dir === 'Rebuilding' && (hasUserPick || userPlayers.some((p) => p.age <= 24))) {
      return `"We love the youth and draft capital in this package. ${partnerTeam.city} is building for the future — send the paperwork over and we'll sign right away."`;
    }
    if (dir === 'Contender' && headlineOffer && headlineOffer.level === 'PLB') {
      return `"Adding ${headlineOffer.name} gives our ${partnerTeam.code} pennant push a real jolt. You've got a deal."`;
    }
    return `"That's strong value for ${partnerTeam.city}. Our front office is ready to finalize this trade immediately."`;
  }

  if (verdict === 'Likely Accept') {
    if (headlineTarget && headlineOffer) {
      return `"Parting with ${headlineTarget.name} isn't easy, but bringing in ${headlineOffer.name}${hasUserPick ? ' plus draft capital' : ''} balances the scales. We're ready to shake hands."`;
    }
    return `"The value lines up cleanly for both clubs. Propose it and ${partnerTeam.city} will approve."`;
  }

  if (partnerNetPayrollM > 4 && partnerOverAfter > 6) {
    return `"Taking on ${formatCreditsM(partnerNetPayrollM, true)} pushes ${partnerTeam.code} ${formatCreditsM(partnerOverAfter)} past our ${partnerProfile.budgetM}M CR budget. Sweeten the return or balance the contracts."`;
  }

  if (verdict === 'Close') {
    if (dir === 'Rebuilding') {
      return `"We're close, but as a rebuilding club we need a bit more future upside — add a mid-round Draft Pick or a young Minor Leaguer to get this across the line."`;
    }
    if (dir === 'Contender') {
      return `"You're almost there. Add a Draft Pick or a depth piece at ${partnerProfile.needs[0] ?? 'pitching'} and ${partnerTeam.city} can make this work."`;
    }
    return `"We're in the ballpark on value. Toss in a late Draft Pick or modest prospect sweetener and we'll likely say yes."`;
  }

  if (verdict === 'Needs Sweetener') {
    if (headlineTarget && headlineTarget.overall >= 80) {
      return `"${headlineTarget.name} is a centerpiece for ${partnerTeam.city}. We'll need a stronger headliner, an early-round Draft Pick, or a top prospect to move him."`;
    }
    if (hasPartnerPick && partnerPicks.some((pk) => pk.round === 1)) {
      return `"First-round Draft Picks don't come cheap. You'll need to step up with higher-impact talent or additional draft capital."`;
    }
    return `"The framework makes sense, but the overall value still favors your club. Add a meaningful prospect or Draft Pick to narrow the gap."`;
  }

  if (dir === 'Contender' && headlineTarget && headlineTarget.overall >= 78) {
    return `"We're in the thick of a pennant race and aren't giving away ${headlineTarget.name} at a steep discount. This package isn't close."`;
  }
  return `"We're pretty far apart on valuation here. Try 'Suggest Counter' or attach higher-impact PLB talent, prospects, or early Draft Picks."`;
}

// ============================================================================
// 6. SMART COUNTER-OFFER GENERATOR
// ============================================================================

export interface CounterOfferSuggestion {
  ok: boolean;
  message: string;
  userPlayerIds: string[];
  userPickIds: string[];
  partnerPlayerIds: string[];
  partnerPickIds: string[];
}

export function suggestTradeCounter(
  state: SeasonState,
  proposal: TradeProposalInput,
): CounterOfferSuggestion {
  if (!isTradeWindowOpen(state)) {
    return {
      ok: false,
      message: TRADE_DEADLINE_PASSED_MESSAGE,
      userPlayerIds: proposal.userPlayerIds,
      userPickIds: proposal.userPickIds,
      partnerPlayerIds: proposal.partnerPlayerIds,
      partnerPickIds: proposal.partnerPickIds,
    };
  }
  const userTeam = state.teams[state.userTeamId];
  const partnerTeam = state.teams[proposal.partnerTeamId];
  if (!userTeam || !partnerTeam) {
    return {
      ok: false,
      message: 'Select a valid partner club first.',
      userPlayerIds: proposal.userPlayerIds,
      userPickIds: proposal.userPickIds,
      partnerPlayerIds: proposal.partnerPlayerIds,
      partnerPickIds: proposal.partnerPickIds,
    };
  }

  const baseEval = evaluateTradeProposal(state, proposal);
  const partnerCount =
    proposal.partnerPlayerIds.length + proposal.partnerPickIds.length;
  if (partnerCount === 0) {
    return {
      ok: false,
      message: `Select at least one player or Draft Pick from ${partnerTeam.code} first so their GM can counter.`,
      userPlayerIds: proposal.userPlayerIds,
      userPickIds: proposal.userPickIds,
      partnerPlayerIds: proposal.partnerPlayerIds,
      partnerPickIds: proposal.partnerPickIds,
    };
  }

  // Case A: Already accepted — check if user is overpaying heavily and offer a pick back, else confirm
  if (baseEval.valid && baseEval.accepted) {
    if (baseEval.interestScore >= 95 && partnerCount < MAX_ASSETS_PER_SIDE) {
      const surplus = baseEval.userOfferValue - baseEval.partnerOfferValue * 1.04;
      const partnerPicks = getTradableDraftPicksForTeam(state, partnerTeam.id).filter(
        (pk) => !proposal.partnerPickIds.includes(pk.id),
      );
      const bestBack = partnerPicks
        .map((pk) => ({
          pk,
          val: evaluateDraftPickTradeValue(
            pk,
            state,
            baseEval.partnerProfile,
            'PARTNER_GIVING',
          ).value,
        }))
        .filter((x) => x.val <= surplus * 1.1)
        .sort((a, b) => b.val - a.val)[0];

      if (bestBack) {
        return {
          ok: true,
          message: `You were overpaying slightly — ${partnerTeam.code} added their ${bestBack.pk.year} Rd ${bestBack.pk.round} pick to balance the deal!`,
          userPlayerIds: [...proposal.userPlayerIds],
          userPickIds: [...proposal.userPickIds],
          partnerPlayerIds: [...proposal.partnerPlayerIds],
          partnerPickIds: [...proposal.partnerPickIds, bestBack.pk.id],
        };
      }
    }
    return {
      ok: true,
      message: `${partnerTeam.code} already likes this deal (${baseEval.verdict})! Hit Propose Trade to finalize.`,
      userPlayerIds: [...proposal.userPlayerIds],
      userPickIds: [...proposal.userPickIds],
      partnerPlayerIds: [...proposal.partnerPlayerIds],
      partnerPickIds: [...proposal.partnerPickIds],
    };
  }

  // Case B: Partner wants more value — search eligible unlocked user assets (picks, prospects, MLB players)
  const nextUserPlayers = [...proposal.userPlayerIds];
  const nextUserPicks = [...proposal.userPickIds];
  const nextPartnerPlayers = [...proposal.partnerPlayerIds];
  const nextPartnerPicks = [...proposal.partnerPickIds];
  const addedLabels: string[] = [];

  type CandidateAsset = {
    kind: 'PLAYER' | 'PICK';
    id: string;
    label: string;
    value: number;
    priority: number; // prefer picks & minor leaguers before core MLB starters
  };

  const buildCandidates = (): CandidateAsset[] => {
    const out: CandidateAsset[] = [];
    const usedPlayerSet = new Set(nextUserPlayers);
    const usedPickSet = new Set(nextUserPicks);

    // 1. User's tradable Draft Picks
    for (const pk of getTradableDraftPicksForTeam(state, userTeam.id)) {
      if (usedPickSet.has(pk.id)) continue;
      const v = evaluateDraftPickTradeValue(
        pk,
        state,
        baseEval.partnerProfile,
        'PARTNER_RECEIVING',
      );
      out.push({
        kind: 'PICK',
        id: pk.id,
        label: `${pk.year} Rd ${pk.round}${pk.originalTeamId !== userTeam.id ? ` (via ${v.originalTeamCode})` : ''}`,
        value: v.value,
        priority: 1,
      });
    }

    // 2. User's unlocked Minor League prospects
    for (const p of userTeam.minorRoster ?? []) {
      if (usedPlayerSet.has(p.id)) continue;
      if (isPlayerTradeLocked(p, state.year)) continue;
      out.push({
        kind: 'PLAYER',
        id: p.id,
        label: `${p.name} (${p.position}, MiLB)`,
        value: evaluatePlayerTradeValue(
          p,
          baseEval.partnerProfile,
          'PARTNER_RECEIVING',
        ),
        priority: 2,
      });
    }

    // 3. User's unlocked MLB players (bench/non-ace first, stars if huge gap)
    for (const p of userTeam.roster) {
      if (usedPlayerSet.has(p.id)) continue;
      if (isPlayerTradeLocked(p, state.year)) continue;
      out.push({
        kind: 'PLAYER',
        id: p.id,
        label: `${p.name} (${p.position}, OVR ${p.overall})`,
        value: evaluatePlayerTradeValue(
          p,
          baseEval.partnerProfile,
          'PARTNER_RECEIVING',
        ),
        priority: p.overall >= 80 ? 4 : 3,
      });
    }

    return out;
  };

  // Up to 2 smart additions while staying within MAX_ASSETS_PER_SIDE
  for (let step = 0; step < 2; step++) {
    const curEval = evaluateTradeProposal(state, {
      partnerTeamId: proposal.partnerTeamId,
      userPlayerIds: nextUserPlayers,
      userPickIds: nextUserPicks,
      partnerPlayerIds: nextPartnerPlayers,
      partnerPickIds: nextPartnerPicks,
    });
    if (curEval.valid && curEval.accepted) break;
    if (nextUserPlayers.length + nextUserPicks.length >= MAX_ASSETS_PER_SIDE) {
      break;
    }

    const candidates = buildCandidates();
    if (candidates.length === 0) break;

    // Test every candidate against the true evaluator to find the cleanest minimal bridge
    let bestAccept: {cand: CandidateAsset; score: number} | null = null;
    let bestProgress: {cand: CandidateAsset; score: number} | null = null;

    for (const cand of candidates) {
      const testProposal: TradeProposalInput = {
        partnerTeamId: proposal.partnerTeamId,
        userPlayerIds:
          cand.kind === 'PLAYER'
            ? [...nextUserPlayers, cand.id]
            : nextUserPlayers,
        userPickIds:
          cand.kind === 'PICK' ? [...nextUserPicks, cand.id] : nextUserPicks,
        partnerPlayerIds: nextPartnerPlayers,
        partnerPickIds: nextPartnerPicks,
      };
      const testEval = evaluateTradeProposal(state, testProposal);
      if (!testEval.valid) continue;

      if (testEval.accepted) {
        // Prefer closest to fair acceptance (~74–82) without forcing user to overpay wildly
        const overpayPenalty = Math.max(0, testEval.interestScore - 78) * 1.4;
        const rankScore = overpayPenalty + cand.priority * 3.5;
        if (!bestAccept || rankScore < bestAccept.score) {
          bestAccept = {cand, score: rankScore};
        }
      } else {
        const progScore = testEval.interestScore - cand.priority * 2;
        if (!bestProgress || progScore > bestProgress.score) {
          bestProgress = {cand, score: progScore};
        }
      }
    }

    const chosen = bestAccept?.cand ?? bestProgress?.cand;
    if (!chosen) break;
    if (chosen.kind === 'PLAYER') nextUserPlayers.push(chosen.id);
    else nextUserPicks.push(chosen.id);
    addedLabels.push(chosen.label);
  }

  const finalEval = evaluateTradeProposal(state, {
    partnerTeamId: proposal.partnerTeamId,
    userPlayerIds: nextUserPlayers,
    userPickIds: nextUserPicks,
    partnerPlayerIds: nextPartnerPlayers,
    partnerPickIds: nextPartnerPicks,
  });

  if (addedLabels.length > 0 && finalEval.valid && finalEval.accepted) {
    return {
      ok: true,
      message: `${partnerTeam.code} Counter-Offer: Add ${addedLabels.join(' + ')} to bring the deal to ${finalEval.verdict}. Review & tap Propose Trade to finalize!`,
      userPlayerIds: nextUserPlayers,
      userPickIds: nextUserPicks,
      partnerPlayerIds: nextPartnerPlayers,
      partnerPickIds: nextPartnerPicks,
    };
  }

  // Fallback: if still short and partner side has >1 asset, trim the smallest secondary partner piece
  if (nextPartnerPlayers.length + nextPartnerPicks.length > 1) {
    const trimmedPicks = [...nextPartnerPicks];
    const trimmedPlayers = [...nextPartnerPlayers];
    let removedNote = '';
    if (trimmedPicks.length > 0) {
      const remId = trimmedPicks.pop()!;
      const pk = (state.draftPicks ?? []).find((x) => x.id === remId);
      removedNote = pk ? `${pk.year} Rd ${pk.round} pick` : 'a draft pick';
    } else if (trimmedPlayers.length > 1) {
      const remId = trimmedPlayers.pop()!;
      const pl = findTeamPlayer(partnerTeam, remId);
      removedNote = pl ? pl.name : 'a secondary player';
    }
    const trimEval = evaluateTradeProposal(state, {
      partnerTeamId: proposal.partnerTeamId,
      userPlayerIds: nextUserPlayers,
      userPickIds: nextUserPicks,
      partnerPlayerIds: trimmedPlayers,
      partnerPickIds: trimmedPicks,
    });
    if (trimEval.valid && trimEval.interestScore > baseEval.interestScore) {
      return {
        ok: true,
        message: `${partnerTeam.code} Counter-Offer: ${addedLabels.length > 0 ? `Add ${addedLabels.join(' + ')} and ` : ''}remove ${removedNote} (${trimEval.verdict}).`,
        userPlayerIds: nextUserPlayers,
        userPickIds: nextUserPicks,
        partnerPlayerIds: trimmedPlayers,
        partnerPickIds: trimmedPicks,
      };
    }
  }

  if (addedLabels.length > 0 && finalEval.interestScore > baseEval.interestScore) {
    return {
      ok: true,
      message: `${partnerTeam.code} suggested adding ${addedLabels.join(' + ')} (${finalEval.verdict}) — still needs a stronger headliner to close.`,
      userPlayerIds: nextUserPlayers,
      userPickIds: nextUserPicks,
      partnerPlayerIds: nextPartnerPlayers,
      partnerPickIds: nextPartnerPicks,
    };
  }

  return {
    ok: false,
    message: `${partnerTeam.code} couldn't find a clean counter from your available unlocked assets. Try targeting fewer or lower-cost pieces.`,
    userPlayerIds: proposal.userPlayerIds,
    userPickIds: proposal.userPickIds,
    partnerPlayerIds: proposal.partnerPlayerIds,
    partnerPickIds: proposal.partnerPickIds,
  };
}

// ============================================================================
// 7. POST-TRADE ROSTER, ROTATION, LINEUP & FIELD DEFENSE RECONCILIATION
// ============================================================================

function isPitcherPlayer(p: Player): boolean {
  return p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
}

function recalcTeamRatingsLocal(team: Team): void {
  syncTeamDefensiveAssignments(team);
  const starters = team.roster.filter((p) => p.lineupSlot !== null);
  const pitchers = team.roster.filter((p) => isPitcherPlayer(p));
  const avg = (arr: number[]) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 50;

  team.teamContact = avg(starters.map((p) => p.contact));
  team.teamPower = avg(starters.map((p) => p.power));
  team.teamSpeed = avg(starters.map((p) => p.speed));
  team.teamDefense = computeTeamDefenseProfile(team).teamEffectiveDefense;
  team.teamPitching = avg(pitchers.map((p) => p.overall));
  team.teamOverall = Math.round(
    team.teamContact * 0.22 +
      team.teamPower * 0.22 +
      team.teamSpeed * 0.08 +
      team.teamDefense * 0.12 +
      team.teamPitching * 0.36,
  );
}

/**
 * Reconciles a club's Pro roster, rotation, lineup & Field Defense after a trade:
 *
 * STRICT USER CLUB RULE (`isUserClub === true`):
 * - NEVER automatically demotes ANY existing Pro pitcher (SP/RP/CL) or Pro hitter to Minors!
 * - NEVER silently recalls Minor Leaguers behind the user's back!
 * - NEVER converts any SP to RP or RP to SP (unrestricted SP count)!
 * - Uncapped Pro roster size — keeps all existing + incoming Pro players cleanly; if the
 *   roster drops below Min 12 Hitters / 10 Pitchers, returns `rosterLegality` so the UI
 *   prompts the user to call up or sign to meet the minimum floor.
 *
 * AI CLUB RULE (`isUserClub === false`):
 * - Uncapped Pro roster size (ZERO auto-demotions above 25); recalls Minor Leaguers only
 *   if needed to satisfy the Min 12 Hitters / 10 Pitchers floor without converting SPs.
 */
export function reconcileClubRosterAfterTrade(
  team: Team,
  isUserClub: boolean,
): {
  optionedNames: string[];
  recalledNames: string[];
  rosterLegality: ProRosterLegalityResult;
} {
  if (!Array.isArray(team.minorRoster)) {
    team.minorRoster = [];
  }

  const optionedNames: string[] = [];
  const recalledNames: string[] = [];

  if (!isUserClub) {
    // 1. AI ONLY: Recall highest-OVR healthy minor leaguers if below Min 12 Hitters / 10 Pitchers floor
    while (team.minorRoster.length > 0) {
      const hittersCount = team.roster.filter((p) => !isPitcherPlayer(p)).length;
      const pitchersCount = team.roster.filter((p) => isPitcherPlayer(p)).length;
      const needHitter = hittersCount < MIN_PRO_HITTERS;
      const needPitcher = pitchersCount < MIN_PRO_PITCHERS;
      if (!needHitter && !needPitcher) break;

      const candidates = [...team.minorRoster]
        .filter(
          (p) =>
            (needPitcher && isPitcherPlayer(p)) ||
            (needHitter && !isPitcherPlayer(p)),
        )
        .sort((a, b) => {
          const aInj = isPlayerInjured(a) ? 1 : 0;
          const bInj = isPlayerInjured(b) ? 1 : 0;
          if (aInj !== bInj) return aInj - bInj;
          return b.overall - a.overall || b.potential - a.potential;
        });

      const promoted = candidates[0];
      if (!promoted) break;
      const idx = team.minorRoster.findIndex((p) => p.id === promoted.id);
      if (idx < 0) break;
      team.minorRoster.splice(idx, 1);

      promoted.level = 'PLB';
      promoted.lineupSlot = null;
      promoted.rotationSlot = null;
      promoted.bullpenSlot = null;
      if (!isPitcherPlayer(promoted)) {
        promoted.role = 'BENCH';
      }
      team.roster.push(promoted);
      recalledNames.push(promoted.name);
    }

    // 2. AI Pitching Staff: preserve all SPs (never force 6th+ SP to RP!), ensure closer exists
    const aiPitchers = team.roster.filter((p) => isPitcherPlayer(p));
    const aiSps = aiPitchers.filter((p) => p.role === 'SP');
    if (aiSps.length < 5) {
      const relievers = aiPitchers
        .filter((p) => p.role !== 'SP')
        .sort((a, b) => b.stamina - a.stamina || b.overall - a.overall);
      while (aiSps.length < 5 && relievers.length > 0) {
        const cand = relievers.shift()!;
        cand.role = 'SP';
        cand.position = 'SP';
        aiSps.push(cand);
      }
    }
    const aiNonSps = team.roster
      .filter((p) => p.role === 'RP' || p.role === 'CL')
      .sort((a, b) => b.velocity - a.velocity || b.overall - a.overall);
    aiNonSps.forEach((rp, i) => {
      rp.role = i === 0 ? 'CL' : 'RP';
      rp.position = i === 0 ? 'CL' : 'RP';
    });
    normalizePitchingStaffSlotsPreserveRoles(team);

    // 4. AI Lineup & Field Defense
    team.roster.forEach((p) => {
      if (isPitcherPlayer(p)) p.lineupSlot = null;
    });
    autoOptimizeFullLineupAndDefense(team);
  } else {
    // =========================================================================
    // USER CLUB: ZERO AUTO-DEMOTIONS, ZERO AUTO-RECALLS, ZERO SP->RP CAPS!
    // =========================================================================
    // Preserve every SP/RP/CL identity cleanly; slot top 5 SPs into SP1..SP5
    // while keeping any 6th+ SP as role 'SP' in bullpen / long relief!
    const existingClosers = team.roster.filter((p) => p.role === 'CL');
    if (existingClosers.length === 0) {
      const bestRp = team.roster
        .filter((p) => p.role === 'RP')
        .sort((a, b) => b.velocity - a.velocity || b.overall - a.overall)[0];
      if (bestRp) {
        bestRp.role = 'CL';
        bestRp.position = 'CL';
      }
    } else if (existingClosers.length > 1) {
      existingClosers.sort((a, b) => b.overall - a.overall);
      for (const extraCl of existingClosers.slice(1)) {
        extraCl.role = 'RP';
        extraCl.position = 'RP';
      }
    }
    normalizePitchingStaffSlotsPreserveRoles(team);

    // Clear any illegal lineup slots on pitchers
    team.roster.forEach((p) => {
      if (isPitcherPlayer(p)) p.lineupSlot = null;
    });

    // Preserve user's existing starter lineup where valid; only fill vacated slots from Pro bench
    const starters = team.roster
      .filter((p) => !isPitcherPlayer(p) && p.lineupSlot !== null)
      .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99));

    if (starters.length > 9) {
      const trimmed = [...starters]
        .sort((a, b) => a.overall - b.overall)
        .slice(0, starters.length - 9);
      for (const t of trimmed) {
        t.lineupSlot = null;
        t.role = 'BENCH';
      }
    }

    const activeStarters = team.roster
      .filter((p) => !isPitcherPlayer(p) && p.lineupSlot !== null)
      .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99));

    if (activeStarters.length < 9) {
      const bench = team.roster
        .filter((p) => !isPitcherPlayer(p) && p.lineupSlot === null)
        .sort(
          (a, b) =>
            (isPlayerInjured(a) ? 1 : 0) - (isPlayerInjured(b) ? 1 : 0) ||
            b.overall - a.overall ||
            getSafePlayerDefense(b) - getSafePlayerDefense(a),
        );
      while (activeStarters.length < 9 && bench.length > 0) {
        const nextStarter = bench.shift()!;
        nextStarter.role = 'STARTER';
        activeStarters.push(nextStarter);
      }
    }

    activeStarters.forEach((p, idx) => {
      p.role = 'STARTER';
      p.lineupSlot = idx + 1;
    });

    syncTeamDefensiveAssignments(team);
  }

  recalcTeamRatingsLocal(team);
  return {
    optionedNames,
    recalledNames,
    rosterLegality: evaluateProRosterLegality(team),
  };
}

// ============================================================================
// 8. EXECUTE TRADE TRANSACTION
// ============================================================================

export interface TradeExecutionResult {
  ok: boolean;
  message: string;
  evaluation: TradeEvaluationResult;
  record?: CompletedTradeRecord;
  gradeReport?: TradeGradeReport;
  userReconciliation?: {
    optionedNames: string[];
    recalledNames: string[];
    rosterLegality: ProRosterLegalityResult;
  };
}

// ============================================================================
// 7B. POST-TRADE GRADING ENGINE (A+ DOWN TO F + CONCISE RATIONALE + GM PERCEPTION)
// ============================================================================

export function getTradeGradeBadgeStyle(grade: TradeGradeLetter): {
  bg: string;
  border: string;
  color: string;
  tierLabel: string;
} {
  if (grade === 'A+' || grade === 'A' || grade === 'A-') {
    return {
      bg: 'rgba(16, 185, 129, 0.18)',
      border: 'rgba(16, 185, 129, 0.48)',
      color: '#34D399',
      tierLabel: grade === 'A+' ? 'FRONT OFFICE HEIST' : 'STRONG WIN',
    };
  }
  if (grade === 'B+' || grade === 'B') {
    return {
      bg: 'rgba(56, 189, 248, 0.16)',
      border: 'rgba(56, 189, 248, 0.44)',
      color: '#38BDF8',
      tierLabel: grade === 'B+' ? 'SHARP VALUE' : 'SOLID DEAL',
    };
  }
  if (grade === 'B-' || grade === 'C+' || grade === 'C') {
    return {
      bg: 'rgba(245, 158, 11, 0.15)',
      border: 'rgba(245, 158, 11, 0.42)',
      color: grade === 'B-' ? '#CBD5E1' : '#FBBF24',
      tierLabel: 'LATERAL MOVE',
    };
  }
  return {
    bg: 'rgba(248, 113, 113, 0.18)',
    border: 'rgba(248, 113, 113, 0.5)',
    color: '#F87171',
    tierLabel: grade === 'F' ? 'LOPSIDED FLEECE' : 'OVERPAY',
  };
}

function scorePlayerForUserGrade(
  player: Player,
  userProfile: ClubTradeProfile,
  side: 'USER_ACQUIRED' | 'USER_SENT',
): {
  value: number;
  annualSurplusM: number;
  fillsNeed: boolean;
  isTeamFriendly: boolean;
  isBloatedContract: boolean;
  isHighUpsideYouth: boolean;
  isAgingRental: boolean;
} {
  const isMinor = player.level === 'MILB';
  const ovr = player.overall;
  const pot = Math.max(ovr, player.potential);
  const age = player.age;

  const ovrAboveFloor = Math.max(0, ovr - 48);
  const baseTalent = 4 + Math.pow(ovrAboveFloor / 10, 2.08) * 7.8;

  const headroom = Math.max(0, pot - ovr);
  const ageUpsideScale =
    age <= 20
      ? 1.55
      : age <= 22
        ? 1.35
        : age <= 24
          ? 1.08
          : age <= 26
            ? 0.65
            : 0.16;
  const potAboveBase = Math.max(0, pot - 66);
  const upsideValue =
    (headroom * 0.9 + Math.pow(potAboveBase / 10, 1.85) * 4.3) * ageUpsideScale;

  const ageMult =
    age <= 24
      ? 1.12
      : age <= 28
        ? 1.08
        : age <= 31
          ? 0.96
          : age <= 34
            ? 0.76
            : 0.54;

  const perfMult = isMinor ? 1.0 : computePlayerSeasonPerfModifier(player);
  const posMult =
    player.position === 'SS' ||
    player.position === 'CF' ||
    player.position === 'C' ||
    player.position === 'SP'
      ? 1.08
      : player.position === 'RP'
        ? 0.84
        : player.position === 'DH'
          ? 0.92
          : 1.0;

  let val = (baseTalent * ageMult * perfMult + upsideValue) * posMult;

  // Contract efficiency in CR (uses full per-season salarySchedule AAV & remaining term)
  const fairSal = estimateFairMarketSalaryM(player);
  const actualSal = isMinor ? 0.8 : getPlayerAverageRemainingSalaryM(player);
  const yrs = Math.max(1, getPlayerContractYearsRemaining(player));
  const annualSurplusM = round1(fairSal - actualSal);
  const contractAdj =
    annualSurplusM >= 0
      ? Math.min(20, annualSurplusM * Math.min(3.6, yrs) * 0.68)
      : Math.max(-28, annualSurplusM * Math.min(3.6, yrs) * 0.95);
  val += contractAdj;

  const isAgingRental = !isMinor && age >= 31 && yrs <= 1;
  if (!isMinor && yrs <= 1 && age >= 28) {
    val *= 0.85;
  }

  if (isPlayerInjured(player)) {
    const days = player.injury?.daysRemaining ?? 7;
    val *= days >= 12 ? 0.85 : 0.92;
  }

  const fillsNeed = userProfile.needs.includes(player.position);
  const isHighUpsideYouth = age <= 24 && pot >= 78;
  const isTeamFriendly = !isMinor && annualSurplusM >= 2.5 && actualSal <= 7.5;
  const isBloatedContract = !isMinor && annualSurplusM <= -3.5 && actualSal >= 10.0;

  // Roster & organizational timeline fit
  if (side === 'USER_ACQUIRED') {
    if (fillsNeed && (!isMinor || pot >= 78)) {
      val *= 1.1;
    }
    if (userProfile.direction === 'Rebuilding') {
      if (isHighUpsideYouth) val *= 1.12;
      else if (age >= 32 && !isMinor && yrs <= 2) val *= 0.86;
    } else if (userProfile.direction === 'Contender') {
      if (!isMinor && ovr >= 76) val *= 1.12;
      else if (isMinor && ovr < 62) val *= 0.95;
    }
  } else {
    // USER_SENT: slightly penalize shipping young franchise cornerstones during a rebuild
    if (userProfile.direction === 'Rebuilding' && isHighUpsideYouth && pot >= 84) {
      val *= 1.08;
    }
  }

  return {
    value: Math.max(1.5, round1(val)),
    annualSurplusM,
    fillsNeed,
    isTeamFriendly,
    isBloatedContract,
    isHighUpsideYouth,
    isAgingRental,
  };
}

function scorePickForUserGrade(
  pick: DraftPickAsset,
  state: SeasonState,
  userProfile: ClubTradeProfile,
  side: 'USER_ACQUIRED' | 'USER_SENT',
): {value: number; label: string} {
  const neutralProfile: ClubTradeProfile = {
    ...userProfile,
    direction: 'Bubble',
  };
  const info = evaluateDraftPickTradeValue(
    pick,
    state,
    neutralProfile,
    'PARTNER_RECEIVING',
  );
  let val = info.value;
  if (userProfile.direction === 'Rebuilding') {
    val *= side === 'USER_ACQUIRED' ? 1.12 : 1.08;
  } else if (userProfile.direction === 'Contender') {
    val *= side === 'USER_ACQUIRED' ? 0.95 : 0.96;
  }
  const origCode =
    state.teams[pick.originalTeamId]?.code ?? pick.originalTeamId.toUpperCase();
  const label = `${pick.year} Rd ${pick.round} pick (${origCode})`;
  return {value: Math.max(2, round1(val)), label};
}

function mapEdgeToTradeGrade(
  edge: number,
  netDiff: number,
): {grade: TradeGradeLetter; rawDelta: number} {
  if (edge >= 0.4 || (netDiff >= 25 && edge >= 0.28)) {
    return {grade: 'A+', rawDelta: 5};
  }
  if (edge >= 0.26 || (netDiff >= 16 && edge >= 0.19)) {
    return {grade: 'A', rawDelta: 3};
  }
  if (edge >= 0.16) {
    return {grade: 'A-', rawDelta: 2};
  }
  if (edge >= 0.08) {
    return {grade: 'B+', rawDelta: 1};
  }
  if (edge >= 0.01) {
    return {grade: 'B', rawDelta: 0};
  }
  if (edge >= -0.06) {
    return {grade: 'B-', rawDelta: 0};
  }
  if (edge >= -0.13) {
    return {grade: 'C+', rawDelta: 0};
  }
  if (edge >= -0.2) {
    return {grade: 'C', rawDelta: 0};
  }
  if (edge >= -0.29) {
    return {grade: 'C-', rawDelta: -1};
  }
  if (edge >= -0.42) {
    return {grade: 'D', rawDelta: -3};
  }
  return {grade: 'F', rawDelta: -5};
}

export function evaluateTradeGrade(
  state: SeasonState,
  args: {
    userTeam: Team;
    partnerTeam: Team;
    acquiredPlayers: Player[];
    acquiredPicks: DraftPickAsset[];
    sentPlayers: Player[];
    sentPicks: DraftPickAsset[];
  },
): {
  grade: TradeGradeLetter;
  rationale: string;
  rawPerceptionDelta: number;
  valueGained: number;
  valueGiven: number;
  valueDelta: number;
  isMinorSwap: boolean;
} {
  const {
    userTeam,
    partnerTeam,
    acquiredPlayers,
    acquiredPicks,
    sentPlayers,
    sentPicks,
  } = args;

  const userProfile = computeClubTradeProfile(userTeam, state);

  const acqPlayerScored = acquiredPlayers
    .map((p) => ({
      player: p,
      ...scorePlayerForUserGrade(p, userProfile, 'USER_ACQUIRED'),
    }))
    .sort((a, b) => b.value - a.value);
  const acqPickScored = acquiredPicks
    .map((pk) => ({
      pick: pk,
      ...scorePickForUserGrade(pk, state, userProfile, 'USER_ACQUIRED'),
    }))
    .sort((a, b) => b.value - a.value);

  const sentPlayerScored = sentPlayers
    .map((p) => ({
      player: p,
      ...scorePlayerForUserGrade(p, userProfile, 'USER_SENT'),
    }))
    .sort((a, b) => b.value - a.value);
  const sentPickScored = sentPicks
    .map((pk) => ({
      pick: pk,
      ...scorePickForUserGrade(pk, state, userProfile, 'USER_SENT'),
    }))
    .sort((a, b) => b.value - a.value);

  const consolidate = (vals: number[]) =>
    vals
      .sort((a, b) => b - a)
      .reduce((sum, v, idx) => {
        const w =
          idx === 0 ? 1.0 : idx === 1 ? 0.94 : idx === 2 ? 0.86 : idx === 3 ? 0.78 : 0.72;
        return sum + v * w;
      }, 0);

  const valueGained = round1(
    consolidate([
      ...acqPlayerScored.map((x) => x.value),
      ...acqPickScored.map((x) => x.value),
    ]),
  );
  const valueGiven = round1(
    consolidate([
      ...sentPlayerScored.map((x) => x.value),
      ...sentPickScored.map((x) => x.value),
    ]),
  );

  const valueDelta = round1(valueGained - valueGiven);
  const dealScale = Math.max(valueGained, valueGiven);
  const denom = Math.max(18, (valueGained + valueGiven) / 2);
  const edge = valueDelta / denom;

  const mapped = mapEdgeToTradeGrade(edge, valueDelta);
  const isMinorSwap = dealScale < 18;
  const rawPerceptionDelta = isMinorSwap ? 0 : mapped.rawDelta;

  // Craft a crisp, specific 1-sentence analyst rationale
  const topInP = acqPlayerScored[0] ?? null;
  const topInPk = acqPickScored[0] ?? null;
  const topOutP = sentPlayerScored[0] ?? null;
  const topOutPk = sentPickScored[0] ?? null;

  const describePlayerShort = (p: Player, showContract = false): string => {
    const sal = p.level === 'PLB' ? ` (${formatSalaryM(p.contract.salary)})` : '';
    if (p.level === 'MILB') {
      return `${p.age}yo ${p.position} ${p.name} (${p.potential} POT)`;
    }
    return `${p.age}yo ${p.overall} OVR ${p.position} ${p.name}${showContract ? sal : ''}`;
  };

  const inHeadline =
    topInP && (!topInPk || topInP.value >= topInPk.value)
      ? describePlayerShort(topInP.player, topInP.isTeamFriendly || topInP.isBloatedContract)
      : topInPk
        ? topInPk.label
        : `assets from ${partnerTeam.code}`;

  const outHeadline =
    topOutP && (!topOutPk || topOutP.value >= topOutPk.value)
      ? describePlayerShort(topOutP.player, topOutP.isBloatedContract)
      : topOutPk
        ? topOutPk.label
        : `depth pieces`;

  const hasFirstRdIn = acquiredPicks.some((pk) => pk.round === 1);
  const hasFirstRdOut = sentPicks.some((pk) => pk.round === 1);
  const highCeilingOutCount = sentPlayerScored.filter(
    (x) => x.isHighUpsideYouth,
  ).length;
  const dumpedBadContract = sentPlayerScored.some((x) => x.isBloatedContract);

  let rationale = '';
  if (isMinorSwap) {
    rationale = `Minor depth swap exchanging ${outHeadline} for ${inHeadline} — too small in scope to shift League Perception.`;
  } else if (mapped.grade === 'A+' || mapped.grade === 'A') {
    if (topInP?.isTeamFriendly) {
      rationale = `Stole ${describePlayerShort(topInP.player)} on a team-friendly ${formatSalaryM(topInP.player.contract.salary)} deal while surrendering minimal long-term upside.`;
    } else if (dumpedBadContract && topOutP?.isBloatedContract) {
      rationale = `Masterful flip moving ${topOutP.player.name}'s heavy ${formatSalaryM(topOutP.player.contract.salary)} contract while landing ${inHeadline} from ${partnerTeam.code}.`;
    } else if (hasFirstRdIn && topInPk) {
      rationale = `Hauled in premium ${topInPk.label}${topInP ? ` plus ${describePlayerShort(topInP.player)}` : ''} while giving up far less value.`;
    } else if (topInP?.isHighUpsideYouth) {
      rationale = `Landed high-ceiling ${describePlayerShort(topInP.player)} at a bargain return from ${partnerTeam.code}${topInP.fillsNeed ? ' to fill a core need' : ''}.`;
    } else {
      rationale = `Clear front-office win acquiring ${inHeadline}${topInP?.fillsNeed ? ' at a position of need' : ''} for a modest return of ${outHeadline}.`;
    }
  } else if (mapped.grade === 'A-' || mapped.grade === 'B+') {
    if (topInP?.fillsNeed) {
      rationale = `Sharp value deal landing ${inHeadline} to address a key ${topInP.player.position} need without overpaying ${partnerTeam.code}.`;
    } else if (hasFirstRdIn && topInPk) {
      rationale = `Smart asset play adding ${topInPk.label} to strengthen your future pipeline while moving ${outHeadline}.`;
    } else {
      rationale = `Favorable return acquiring ${inHeadline} on solid CR efficiency while parting with ${outHeadline}.`;
    }
  } else if (
    mapped.grade === 'B' ||
    mapped.grade === 'B-' ||
    mapped.grade === 'C+' ||
    mapped.grade === 'C'
  ) {
    if (topInP?.fillsNeed && topOutP) {
      rationale = `Balanced lateral swap adding ${inHeadline} to plug a ${topInP.player.position} gap for comparable value in ${outHeadline}.`;
    } else {
      rationale = `Even-value exchange trading ${outHeadline} to ${partnerTeam.code} for ${inHeadline} — neutral impact on League Perception.`;
    }
  } else if (mapped.grade === 'C-') {
    if (topInP?.isBloatedContract) {
      rationale = `Slight overpay taking on ${topInP.player.name}'s heavy ${formatSalaryM(topInP.player.contract.salary)} CR deal while giving up ${outHeadline}.`;
    } else {
      rationale = `Came out slightly behind sending ${outHeadline} to ${partnerTeam.code} for ${inHeadline}.`;
    }
  } else {
    // D or F
    if (topInP?.isAgingRental && (hasFirstRdOut || highCeilingOutCount >= 1)) {
      rationale = `Overpaid ${highCeilingOutCount >= 2 ? `${highCeilingOutCount} high-ceiling prospects` : outHeadline}${hasFirstRdOut ? ' and a 1st-round pick' : ''} for aging rental ${describePlayerShort(topInP.player, true)}.`;
    } else if (topInP?.isBloatedContract) {
      rationale = `Costly overpay absorbing ${topInP.player.name}'s bloated ${formatSalaryM(topInP.player.contract.salary)} CR contract while surrendering ${outHeadline}.`;
    } else if (hasFirstRdOut && topOutPk) {
      rationale = `Lopsided deal giving away ${topOutPk.label}${topOutP ? ` and ${describePlayerShort(topOutP.player)}` : ''} for an underwhelming return from ${partnerTeam.code}.`;
    } else {
      rationale = `Lopsided overpay surrendering far more talent and contract control in ${outHeadline} than received in ${inHeadline}.`;
    }
  }

  return {
    grade: mapped.grade,
    rationale,
    rawPerceptionDelta,
    valueGained,
    valueGiven,
    valueDelta,
    isMinorSwap,
  };
}

function buildAssetRecordFromPlayer(p: Player): TradeAssetRecord {
  const isPlb = p.level === 'PLB';
  const curSal = getPlayerCurrentSeasonSalaryM(p);
  const yrsRem = getPlayerContractYearsRemaining(p);
  return {
    kind: 'PLAYER',
    id: p.id,
    label: `${p.name} (${p.position} · ${isPlb ? 'PLB' : 'MiLB'})`,
    sublabel: isPlb
      ? `OVR ${p.overall} · ${formatSalaryM(curSal)}/${yrsRem}y`
      : `OVR ${p.overall} / POT ${p.potential} · Age ${p.age}`,
    position: p.position,
    level: p.level,
    salaryM: isPlb ? curSal : 0,
  };
}

function buildAssetRecordFromPick(
  pk: DraftPickAsset,
  state: SeasonState,
  ownerTeamId: string,
): TradeAssetRecord {
  const origCode =
    state.teams[pk.originalTeamId]?.code ?? pk.originalTeamId.toUpperCase();
  const isOwn = pk.originalTeamId === ownerTeamId;
  return {
    kind: 'PICK',
    id: pk.id,
    label: `${pk.year} Rd ${pk.round} Pick${isOwn ? '' : ` (via ${origCode})`}`,
    sublabel: isOwn ? `${origCode} Own Pick` : `Originally ${origCode}`,
    year: pk.year,
    round: pk.round,
    originalTeamCode: origCode,
  };
}

function movePlayerBetweenClubs(
  player: Player,
  fromTeam: Team,
  toTeam: Team,
): void {
  const fromMlbIdx = fromTeam.roster.findIndex((p) => p.id === player.id);
  const wasMlb = fromMlbIdx >= 0;
  if (wasMlb) {
    fromTeam.roster.splice(fromMlbIdx, 1);
  } else {
    const fromMilbIdx = (fromTeam.minorRoster ?? []).findIndex(
      (p) => p.id === player.id,
    );
    if (fromMilbIdx >= 0) {
      fromTeam.minorRoster.splice(fromMilbIdx, 1);
    }
  }

  // Ensure unique jersey number in new organization
  const usedNums = new Set<number>([
    ...toTeam.roster.map((p) => p.jerseyNumber),
    ...(toTeam.minorRoster ?? []).map((p) => p.jerseyNumber),
  ]);
  if (usedNums.has(player.jerseyNumber)) {
    player.jerseyNumber = assignJerseyNumber(usedNums, isPitcherPlayer(player));
  }

  // Update ownership (automatically recolors <PlayerPortrait /> to new club's colors!)
  // Preserves batting, pitching, minorStats, careerStats, awards, contract & draftInfo intact!
  player.teamId = toTeam.id;
  player.lineupSlot = null;
  player.rotationSlot = null;
  player.bullpenSlot = null;

  if (wasMlb) {
    player.level = 'PLB';
    if (!isPitcherPlayer(player)) {
      player.role = 'BENCH';
    }
    toTeam.roster.push(player);
  } else {
    player.level = 'MILB';
    if (!isPitcherPlayer(player)) {
      player.role = 'BENCH';
    }
    if (!Array.isArray(toTeam.minorRoster)) {
      toTeam.minorRoster = [];
    }
    toTeam.minorRoster.unshift(player);
  }
}

export function executeTradeProposal(
  state: SeasonState,
  proposal: TradeProposalInput,
  options?: {forceAccept?: boolean; customGmQuote?: string},
): TradeExecutionResult {
  const evaluation = evaluateTradeProposal(state, proposal);
  if (!isTradeWindowOpen(state)) {
    return {
      ok: false,
      message: TRADE_DEADLINE_PASSED_MESSAGE,
      evaluation,
    };
  }
  if (!evaluation.valid) {
    return {
      ok: false,
      message: evaluation.validationError ?? 'Invalid trade proposal.',
      evaluation,
    };
  }
  if (!evaluation.accepted && !options?.forceAccept) {
    return {
      ok: false,
      message: `${state.teams[proposal.partnerTeamId]?.code ?? 'Partner'} GM declined (${evaluation.verdict}): ${evaluation.gmQuote}`,
      evaluation,
    };
  }

  const userTeam = state.teams[state.userTeamId];
  const partnerTeam = state.teams[proposal.partnerTeamId];
  if (!userTeam || !partnerTeam) {
    return {ok: false, message: 'Club not found.', evaluation};
  }

  // Re-verify trade lock explicitly before mutating state
  const userPlayersToSend: Player[] = [];
  for (const pid of proposal.userPlayerIds) {
    const p = findTeamPlayer(userTeam, pid);
    if (!p || isPlayerTradeLocked(p, state.year)) {
      return {
        ok: false,
        message: 'Trade blocked: includes a same-season drafted player.',
        evaluation,
      };
    }
    userPlayersToSend.push(p);
  }
  const partnerPlayersToSend: Player[] = [];
  for (const pid of proposal.partnerPlayerIds) {
    const p = findTeamPlayer(partnerTeam, pid);
    if (!p || isPlayerTradeLocked(p, state.year)) {
      return {
        ok: false,
        message: 'Trade blocked: includes a same-season drafted player.',
        evaluation,
      };
    }
    partnerPlayersToSend.push(p);
  }

  const allPicks = state.draftPicks ?? [];
  const userPicksToSend = proposal.userPickIds
    .map((id) => allPicks.find((pk) => pk.id === id))
    .filter((pk): pk is DraftPickAsset => Boolean(pk));
  const partnerPicksToSend = proposal.partnerPickIds
    .map((id) => allPicks.find((pk) => pk.id === id))
    .filter((pk): pk is DraftPickAsset => Boolean(pk));

  // Snapshot human-readable records BEFORE moving players/picks
  const userSentRecords: TradeAssetRecord[] = [
    ...userPlayersToSend.map(buildAssetRecordFromPlayer),
    ...userPicksToSend.map((pk) =>
      buildAssetRecordFromPick(pk, state, userTeam.id),
    ),
  ];
  const userReceivedRecords: TradeAssetRecord[] = [
    ...partnerPlayersToSend.map(buildAssetRecordFromPlayer),
    ...partnerPicksToSend.map((pk) =>
      buildAssetRecordFromPick(pk, state, partnerTeam.id),
    ),
  ];

  // Snapshot Fan Favorite / Public Enemy status of departing user players BEFORE moving clubs
  const departedBelovedPlayers = userPlayersToSend.filter((p) =>
    isFanFavoritePlayer(p),
  );
  const departedPublicEnemies = userPlayersToSend.filter((p) =>
    isPublicEnemyPlayer(p),
  );

  // Evaluate deterministic Post-Trade Grade BEFORE mutating rosters/picks so team needs & contexts are exact
  const gradeEval = evaluateTradeGrade(state, {
    userTeam,
    partnerTeam,
    acquiredPlayers: partnerPlayersToSend,
    acquiredPicks: partnerPicksToSend,
    sentPlayers: userPlayersToSend,
    sentPicks: userPicksToSend,
  });

  // 1. Move players between clubs
  for (const p of userPlayersToSend) {
    movePlayerBetweenClubs(p, userTeam, partnerTeam);
    // Fresh start with new fanbase
    p.fanSentiment = clampFanSentiment(55 + Math.round((p.overall - 66) * 0.7));
    try {
      recordStarDeparture(state, p, userTeam.id, partnerTeam.id, 'TRADE');
    } catch {}
  }
  for (const p of partnerPlayersToSend) {
    movePlayerBetweenClubs(p, partnerTeam, userTeam);
    // New arrivals start hopeful with home fans (stars start higher)
    p.fanSentiment = clampFanSentiment(
      62 + Math.round(Math.max(0, p.overall - 68) * 1.0) - (p.badContractFlag ? 10 : 0),
    );
    try {
      recordStarDeparture(state, p, partnerTeam.id, userTeam.id, 'TRADE');
    } catch {}
  }

  // 2. Transfer Draft Pick ownership
  for (const pk of userPicksToSend) {
    pk.ownerTeamId = partnerTeam.id;
  }
  for (const pk of partnerPicksToSend) {
    pk.ownerTeamId = userTeam.id;
  }

  // 3. Reconcile uncapped Pro rosters, lineups, rotations & Field Defense for BOTH clubs
  const userReconciliation = reconcileClubRosterAfterTrade(userTeam, true);
  reconcileClubRosterAfterTrade(partnerTeam, false);

  // 4. Compute Franchise Pulse shifts (Fan Approval, Team Morale, Owner Approval)
  const acquiredStar = partnerPlayersToSend.some(
    (p) => p.overall >= 80 || Boolean(p.isAllStar),
  );
  const acquiredSolid = partnerPlayersToSend.some((p) => p.overall >= 74);
  const acquiredTopPick = partnerPicksToSend.some((pk) => pk.round === 1);
  const sentStar = userPlayersToSend.some(
    (p) => p.overall >= 80 || Boolean(p.isAllStar),
  );

  let fanDelta = 0;
  let moraleDelta = 0;
  let ownerDelta = 0;

  if (acquiredStar) {
    fanDelta += 4;
    moraleDelta += 2;
  } else if (acquiredSolid) {
    fanDelta += 2;
    moraleDelta += 1;
  }
  if (acquiredTopPick) {
    fanDelta += 1;
    ownerDelta += 2;
  }
  if (sentStar && !acquiredStar) {
    fanDelta -= 4;
    moraleDelta -= 3;
  } else if (sentStar && acquiredStar) {
    moraleDelta -= 1;
  }

  // Beloved Fan Favorite Departure Penalty (-12% to -15% Fan Approval + temporary ticket-demand dip)
  if (departedBelovedPlayers.length > 0) {
    fanDelta -= Math.min(15, 13 + (departedBelovedPlayers.length - 1) * 2);
    moraleDelta -= 4;
    if (state.pulse) {
      state.pulse.departureDemandPenaltyUntilDay = state.currentDayIndex + 14;
    }
  } else if (departedPublicEnemies.length > 0) {
    // Fans cheer shipping out a Booed-at-Home contract!
    fanDelta += Math.min(8, 5 * departedPublicEnemies.length);
  }

  // Budget / salary discipline owner reaction
  const newUserPayroll = getTeamPayroll(userTeam);
  const overAfter = newUserPayroll - userTeam.finances.salaryBudget;
  if (evaluation.userNetPayrollM <= -4 && overAfter <= 0.5) {
    ownerDelta += 3;
  } else if (evaluation.userNetPayrollM < -1 && overAfter <= 0.5) {
    ownerDelta += 1;
  } else if (overAfter > 8) {
    ownerDelta -= 3;
  } else if (overAfter > 0.5 && evaluation.userNetPayrollM > 1) {
    ownerDelta -= 1;
  }

  const activeDate =
    state.calendarDays[state.currentDayIndex]?.dateStr ??
    `${state.year}-04-01`;

  const sentShort = userSentRecords
    .slice(0, 2)
    .map((a) => a.label.split(' (')[0])
    .join(', ');
  const recShort = userReceivedRecords
    .slice(0, 2)
    .map((a) => a.label.split(' (')[0])
    .join(', ');
  const moreSent =
    userSentRecords.length > 2 ? ` +${userSentRecords.length - 2}` : '';
  const moreRec =
    userReceivedRecords.length > 2 ? ` +${userReceivedRecords.length - 2}` : '';

  // 4b. Apply Post-Trade Grade directly into League Perception & Perception Activity Log
  const perceptionRes = applyGMPerceptionDelta(state, {
    rawDelta: gradeEval.rawPerceptionDelta,
    category: 'TRADE',
    badgeLabel: `TRADE GRADE: ${gradeEval.grade}`,
    tradeGrade: gradeEval.grade,
    reason: `Trade w/ ${partnerTeam.code}: ${gradeEval.rationale}`,
    dateStr: activeDate,
    logZero: true,
  });

  const gradeReport: TradeGradeReport = {
    grade: gradeEval.grade,
    rationale: gradeEval.rationale,
    perceptionDelta: perceptionRes.actualDelta,
    rawPerceptionDelta: gradeEval.rawPerceptionDelta,
    perceptionBefore: perceptionRes.scoreBefore,
    perceptionAfter: perceptionRes.scoreAfter,
    tierAfter: getPerceptionTier(perceptionRes.scoreAfter),
    valueGained: gradeEval.valueGained,
    valueGiven: gradeEval.valueGiven,
    valueDelta: gradeEval.valueDelta,
    isMinorSwap: gradeEval.isMinorSwap || undefined,
    stallNote: perceptionRes.stallNote,
  };

  const tradeSummary = `Trade w/ ${partnerTeam.code} [Grade ${gradeReport.grade}]: Acquired ${recShort}${moreRec} for ${sentShort}${moreSent} (Payroll ${formatCreditsM(evaluation.userNetPayrollM, true)}).`;

  applyPulseDelta(state, {
    fan: fanDelta,
    morale: moraleDelta,
    owner: ownerDelta,
    category: 'TRADE',
    summary:
      departedBelovedPlayers.length > 0
        ? `Fans Outraged as Beloved ${departedBelovedPlayers[0].name} Departs! ${tradeSummary}`
        : tradeSummary,
    dateStr: activeDate,
  });

  state.lastSimSummary =
    departedBelovedPlayers.length > 0
      ? `Fans Outraged as Beloved ${departedBelovedPlayers[0].name} Departs in trade to ${partnerTeam.code} (Grade ${gradeReport.grade})! (-${Math.abs(fanDelta)}% Fan Approval & ticket-demand dip)`
      : tradeSummary;

  // 5. Append to persistent Season Trade Log
  const record: CompletedTradeRecord = {
    id: `tr_${state.year}_${state.currentDayIndex}_${Date.now()}`,
    seasonYear: state.year,
    dayIndex: state.currentDayIndex,
    dateStr: activeDate,
    userTeamId: userTeam.id,
    userTeamCode: userTeam.code,
    userTeamColor: userTeam.primaryColor,
    partnerTeamId: partnerTeam.id,
    partnerTeamCode: partnerTeam.code,
    partnerTeamColor: partnerTeam.primaryColor,
    userSent: userSentRecords,
    userReceived: userReceivedRecords,
    userPayrollDeltaM: evaluation.userNetPayrollM,
    partnerPayrollDeltaM: evaluation.partnerNetPayrollM,
    gmQuote: options?.customGmQuote || evaluation.gmQuote,
    gradeReport,
  };

  if (!Array.isArray(state.completedTrades)) {
    state.completedTrades = [];
  }
  state.completedTrades.unshift(record);

  const reconParts: string[] = [];
  if (!userReconciliation.rosterLegality.isLegal) {
    reconParts.push(
      `Roster Action Needed: ${userReconciliation.rosterLegality.blockingMessage}`,
    );
  }

  return {
    ok: true,
    message: `${tradeSummary}${reconParts.length > 0 ? ` · ${reconParts.join(' · ')}.` : ''}`,
    evaluation,
    record,
    gradeReport,
    userReconciliation,
  };
}

/**
 * Executes a validated AI-to-AI trade between two rival clubs (never the user's club),
 * enforcing same-season draft trade locks, minimum org player floor, full Pro
 * roster/lineup/rotation/defense reconciliation on BOTH clubs, and logging permanently
 * into `state.completedTrades`.
 */
export function executeAiToAiTrade(
  state: SeasonState,
  args: {
    teamAId: string;
    teamBId: string;
    teamAPlayerIds: string[];
    teamAPickIds: string[];
    teamBPlayerIds: string[];
    teamBPickIds: string[];
    analystQuote: string;
  },
): {
  ok: boolean;
  record?: CompletedTradeRecord;
  teamAAcquiredLabels: string[];
  teamBAcquiredLabels: string[];
} {
  const {
    teamAId,
    teamBId,
    teamAPlayerIds,
    teamAPickIds,
    teamBPlayerIds,
    teamBPickIds,
    analystQuote,
  } = args;

  if (!isTradeWindowOpen(state)) {
    return {ok: false, teamAAcquiredLabels: [], teamBAcquiredLabels: []};
  }

  if (
    teamAId === teamBId ||
    teamAId === state.userTeamId ||
    teamBId === state.userTeamId
  ) {
    return {ok: false, teamAAcquiredLabels: [], teamBAcquiredLabels: []};
  }

  const teamA = state.teams[teamAId];
  const teamB = state.teams[teamBId];
  if (!teamA || !teamB) {
    return {ok: false, teamAAcquiredLabels: [], teamBAcquiredLabels: []};
  }

  const teamAPlayers: Player[] = [];
  for (const pid of teamAPlayerIds) {
    const p = findTeamPlayer(teamA, pid);
    if (!p || isPlayerTradeLocked(p, state.year)) {
      return {ok: false, teamAAcquiredLabels: [], teamBAcquiredLabels: []};
    }
    teamAPlayers.push(p);
  }

  const teamBPlayers: Player[] = [];
  for (const pid of teamBPlayerIds) {
    const p = findTeamPlayer(teamB, pid);
    if (!p || isPlayerTradeLocked(p, state.year)) {
      return {ok: false, teamAAcquiredLabels: [], teamBAcquiredLabels: []};
    }
    teamBPlayers.push(p);
  }

  const allPicks = state.draftPicks ?? [];
  const teamAPicks: DraftPickAsset[] = [];
  for (const pkId of teamAPickIds) {
    const pk = allPicks.find((x) => x.id === pkId);
    if (!pk || pk.ownerTeamId !== teamA.id || isDraftPickConsumed(state, pk)) {
      return {ok: false, teamAAcquiredLabels: [], teamBAcquiredLabels: []};
    }
    teamAPicks.push(pk);
  }

  const teamBPicks: DraftPickAsset[] = [];
  for (const pkId of teamBPickIds) {
    const pk = allPicks.find((x) => x.id === pkId);
    if (!pk || pk.ownerTeamId !== teamB.id || isDraftPickConsumed(state, pk)) {
      return {ok: false, teamAAcquiredLabels: [], teamBAcquiredLabels: []};
    }
    teamBPicks.push(pk);
  }

  if (
    teamAPlayers.length + teamAPicks.length === 0 ||
    teamBPlayers.length + teamBPicks.length === 0
  ) {
    return {ok: false, teamAAcquiredLabels: [], teamBAcquiredLabels: []};
  }

  const minOrgFloor = MIN_PRO_HITTERS + MIN_PRO_PITCHERS;
  const aOrgAfter =
    teamA.roster.length +
    (teamA.minorRoster?.length ?? 0) -
    teamAPlayers.length +
    teamBPlayers.length;
  const bOrgAfter =
    teamB.roster.length +
    (teamB.minorRoster?.length ?? 0) -
    teamBPlayers.length +
    teamAPlayers.length;
  if (aOrgAfter < minOrgFloor || bOrgAfter < minOrgFloor) {
    return {ok: false, teamAAcquiredLabels: [], teamBAcquiredLabels: []};
  }

  const plbSal = (p: Player) =>
    p.level === 'PLB' ? getPlayerCurrentSeasonSalaryM(p) : 0;
  const aOutSal = round1(teamAPlayers.reduce((s, p) => s + plbSal(p), 0));
  const bOutSal = round1(teamBPlayers.reduce((s, p) => s + plbSal(p), 0));
  const aNetPayrollM = round1(bOutSal - aOutSal);
  const bNetPayrollM = round1(aOutSal - bOutSal);

  const teamASentRecords: TradeAssetRecord[] = [
    ...teamAPlayers.map(buildAssetRecordFromPlayer),
    ...teamAPicks.map((pk) => buildAssetRecordFromPick(pk, state, teamA.id)),
  ];
  const teamAReceivedRecords: TradeAssetRecord[] = [
    ...teamBPlayers.map(buildAssetRecordFromPlayer),
    ...teamBPicks.map((pk) => buildAssetRecordFromPick(pk, state, teamB.id)),
  ];

  const formatPiece = (p: Player) =>
    p.level === 'PLB'
      ? `${p.name} (${p.position}, ${p.overall} OVR, ${formatSalaryM(p.contract?.salary ?? 1)})`
      : `${p.name} (${p.position}, MiLB, ${p.overall}/${p.potential} POT)`;
  const formatPick = (pk: DraftPickAsset) => {
    const origCode =
      state.teams[pk.originalTeamId]?.code ?? pk.originalTeamId.toUpperCase();
    return `${pk.year} Rd ${pk.round} Pick (${origCode})`;
  };

  const teamAAcquiredLabels = [
    ...teamBPlayers.map(formatPiece),
    ...teamBPicks.map(formatPick),
  ];
  const teamBAcquiredLabels = [
    ...teamAPlayers.map(formatPiece),
    ...teamAPicks.map(formatPick),
  ];

  // Move players & picks between AI clubs
  for (const p of teamAPlayers) {
    movePlayerBetweenClubs(p, teamA, teamB);
    p.fanSentiment = clampFanSentiment(58 + Math.round((p.overall - 66) * 0.7));
    try {
      recordStarDeparture(state, p, teamA.id, teamB.id, 'TRADE');
    } catch {}
  }
  for (const p of teamBPlayers) {
    movePlayerBetweenClubs(p, teamB, teamA);
    p.fanSentiment = clampFanSentiment(58 + Math.round((p.overall - 66) * 0.7));
    try {
      recordStarDeparture(state, p, teamB.id, teamA.id, 'TRADE');
    } catch {}
  }
  for (const pk of teamAPicks) pk.ownerTeamId = teamB.id;
  for (const pk of teamBPicks) pk.ownerTeamId = teamA.id;

  // Reconcile both AI clubs to valid uncapped Pro rosters, rotations, lineups & defense
  reconcileClubRosterAfterTrade(teamA, false);
  reconcileClubRosterAfterTrade(teamB, false);

  const activeDate =
    state.calendarDays[state.currentDayIndex]?.dateStr ??
    `${state.year}-04-01`;

  const record: CompletedTradeRecord = {
    id: `tr_ai_${state.year}_${state.currentDayIndex}_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    seasonYear: state.year,
    dayIndex: state.currentDayIndex,
    dateStr: activeDate,
    userTeamId: teamA.id,
    userTeamCode: teamA.code,
    userTeamColor: teamA.primaryColor,
    partnerTeamId: teamB.id,
    partnerTeamCode: teamB.code,
    partnerTeamColor: teamB.primaryColor,
    userSent: teamASentRecords,
    userReceived: teamAReceivedRecords,
    userPayrollDeltaM: aNetPayrollM,
    partnerPayrollDeltaM: bNetPayrollM,
    gmQuote: analystQuote,
  };

  if (!Array.isArray(state.completedTrades)) {
    state.completedTrades = [];
  }
  state.completedTrades.unshift(record);

  return {
    ok: true,
    record,
    teamAAcquiredLabels,
    teamBAcquiredLabels,
  };
}

// ============================================================================
// 9. DEV-ONLY POSITIONAL NEED & TRADE AI REALISM SELF-CHECK
// ============================================================================

export interface TradeAiRealismSelfCheckResult {
  configuredRealism: number;
  subjectShortstop: {
    id: string;
    name: string;
    position: Position;
    overall: number;
    potential: number;
    age: number;
  };
  holeState: {
    needWeightSS: number;
    healthyCountSS: number;
    receivingRealism1: number;
    receivingRealism0: number;
    receivingLegacy: number;
    givingStarterNeedWeightSS: number;
    givingStarterHealthyCountSS: number;
    givingRealism1: number;
    givingRealism0: number;
    givingLegacy: number;
  };
  surplusState: {
    needWeightSS: number;
    healthyCountSS: number;
    receivingRealism1: number;
    receivingRealism0: number;
    receivingLegacy: number;
    givingRealism1: number;
    givingRealism0: number;
    givingLegacy: number;
  };
  deltasAtRealism1: {
    receivingHoleMinusSurplus: number;
    givingHoleStarterMinusSurplus: number;
  };
  realism0MatchesLegacyExact: boolean;
}

declare global {
  interface Window {
    __runTradeAiRealismSelfCheck?: () => TradeAiRealismSelfCheckResult;
  }
}

let hasScheduledTradeAiRealismSelfCheck = false;

function makeDevCheckPlayer(overrides: {
  id: string;
  name: string;
  position: Position;
  role: Player['role'];
  overall: number;
  potential?: number;
  age?: number;
  lineupSlot?: number | null;
  rotationSlot?: number | null;
  salaryM?: number;
  yearsRemaining?: number;
  injuredDays?: number;
}): Player {
  const ovr = overrides.overall;
  const pot = overrides.potential ?? Math.max(ovr, ovr + 2);
  const emptyBat = {
    g: 0,
    pa: 0,
    ab: 0,
    r: 0,
    h: 0,
    doubles: 0,
    triples: 0,
    hr: 0,
    rbi: 0,
    bb: 0,
    so: 0,
    sb: 0,
  };
  const emptyPit = {
    g: 0,
    gs: 0,
    w: 0,
    l: 0,
    sv: 0,
    outs: 0,
    h: 0,
    r: 0,
    er: 0,
    bb: 0,
    so: 0,
    hr: 0,
    pitchesThrown: 0,
  };
  return {
    id: overrides.id,
    teamId: 'dev_club',
    name: overrides.name,
    position: overrides.position,
    role: overrides.role,
    age: overrides.age ?? 26,
    ethnicity: 'white',
    jerseyNumber: 7,
    portraitSeed: 101,
    bats: 'R',
    throws: 'R',
    contact: ovr,
    power: ovr,
    speed: ovr,
    defense: ovr,
    velocity: ovr,
    control: ovr,
    stamina: 80,
    overall: ovr,
    potential: pot,
    level: 'PLB',
    lineupSlot: overrides.lineupSlot ?? null,
    rotationSlot: overrides.rotationSlot ?? null,
    restDays: 4,
    injury:
      overrides.injuredDays && overrides.injuredDays > 0
        ? {
            type: 'Hamstring Strain',
            daysRemaining: overrides.injuredDays,
            totalDays: overrides.injuredDays,
            injuredOnDate: '2026-06-01',
          }
        : null,
    contract: {
      salary: overrides.salaryM ?? 6.5,
      yearsRemaining: overrides.yearsRemaining ?? 3,
      signedSeason: SEASON_YEAR,
    },
    batting: {...emptyBat},
    pitching: {...emptyPit},
    minorStats: {batting: {...emptyBat}, pitching: {...emptyPit}},
  };
}

function makeDevCheckBaseClub(roster: Player[]): Team {
  return {
    id: 'dev_club',
    city: 'Testville',
    mascot: 'Diamonds',
    code: 'TST',
    league: 'East',
    division: 'North',
    primaryColor: '#0F766E',
    secondaryColor: '#F59E0B',
    archetype: 'Balanced',
    ballpark: 'Test Park',
    ballparkState: {
      name: 'Test Park',
      baseCapacity: 40000,
      ticketPrice: 40,
      facilities: {
        seating: 3,
        scoreboard: 3,
        training: 3,
        concessions: 3,
        medical: 3,
      },
      homeGamesPlayed: 40,
      totalAttendance: 1200000,
      recentHomeGames: [],
    },
    finances: {
      marketTier: 'Mid',
      salaryBudget: 150,
      cashReserve: 25,
      gateRevenue: 40,
      concessionsRevenue: 15,
      payrollExpense: 55,
      facilityUpkeep: 5,
      upgradeSpend: 0,
      netProfit: 5,
    },
    staff: {} as Team['staff'],
    wins: 40,
    losses: 40,
    runsScored: 360,
    runsAllowed: 360,
    recentResults: [],
    streakType: null,
    streakCount: 0,
    rotationIndex: 0,
    roster,
    minorRoster: [],
    minorClubName: 'Testville Minors',
    minorWins: 0,
    minorLosses: 0,
    teamContact: 74,
    teamPower: 74,
    teamSpeed: 74,
    teamDefense: 74,
    teamPitching: 74,
    teamOverall: 74,
  };
}

function buildDevCheckBaseNonSsRoster(): Player[] {
  const nonSsPositions: Array<{pos: FieldPosition; slot: number}> = [
    {pos: 'C', slot: 1},
    {pos: '1B', slot: 3},
    {pos: '2B', slot: 4},
    {pos: '3B', slot: 5},
    {pos: 'LF', slot: 6},
    {pos: 'CF', slot: 7},
    {pos: 'RF', slot: 8},
    {pos: 'DH', slot: 9},
  ];
  const players: Player[] = nonSsPositions.map(({pos, slot}) =>
    makeDevCheckPlayer({
      id: `dev_base_${pos}`,
      name: `Base ${pos}`,
      position: pos,
      role: 'STARTER',
      overall: 76,
      lineupSlot: slot,
    }),
  );
  for (let i = 1; i <= 5; i++) {
    players.push(
      makeDevCheckPlayer({
        id: `dev_base_sp${i}`,
        name: `Base SP ${i}`,
        position: 'SP',
        role: 'SP',
        overall: 76,
        rotationSlot: i,
      }),
    );
  }
  for (let i = 1; i <= 6; i++) {
    players.push(
      makeDevCheckPlayer({
        id: `dev_base_rp${i}`,
        name: `Base RP ${i}`,
        position: 'RP',
        role: 'RP',
        overall: 75,
      }),
    );
  }
  players.push(
    makeDevCheckPlayer({
      id: 'dev_base_cl',
      name: 'Base CL',
      position: 'CL',
      role: 'CL',
      overall: 77,
    }),
  );
  return players;
}

/**
 * Lightweight dev-only self-check comparing valuation of ONE synthetic shortstop (`SS`)
 * on the same club under a Hole-at-SS roster vs. a Surplus-at-SS roster across both
 * `PARTNER_RECEIVING` and `PARTNER_GIVING` at `tradeAiRealism = 1.0`, while verifying
 * exact parity at `tradeAiRealism = 0`.
 */
export function runTradeAiRealismSelfCheck(): TradeAiRealismSelfCheckResult {
  const subjectSS = makeDevCheckPlayer({
    id: 'dev_subject_ss',
    name: 'Alex Mercer',
    position: 'SS',
    role: 'STARTER',
    overall: 75,
    potential: 78,
    age: 26,
    lineupSlot: 2,
    salaryM: 6.5,
    yearsRemaining: 3,
  });

  // 1a. Hole at SS (weak injured starter out 21d, 0 healthy backups -> high positive needWeights.SS)
  const holeTeam = makeDevCheckBaseClub([
    ...buildDevCheckBaseNonSsRoster(),
    makeDevCheckPlayer({
      id: 'dev_hole_ss_inj',
      name: 'Injured SS',
      position: 'SS',
      role: 'STARTER',
      overall: 63,
      lineupSlot: 2,
      injuredDays: 21,
    }),
  ]);
  const holeProfile = computeClubTradeProfile(holeTeam);
  const holeLegacyProfile: ClubTradeProfile = {
    direction: holeProfile.direction,
    winPct: holeProfile.winPct,
    gamesPlayed: holeProfile.gamesPlayed,
    needs: [...holeProfile.needs],
    payrollM: holeProfile.payrollM,
    budgetM: holeProfile.budgetM,
    capRoomM: holeProfile.capRoomM,
  };

  // 1b. Hole at SS (PARTNER_GIVING): subjectSS is the club's lone healthy SS starter
  // while their co-starter is out 21 days (0 healthy backups -> starter protection triggers)
  const holeGivingTeam = makeDevCheckBaseClub([
    ...buildDevCheckBaseNonSsRoster(),
    subjectSS,
    makeDevCheckPlayer({
      id: 'dev_hole_ss_il',
      name: 'Injured Co-Starter SS',
      position: 'SS',
      role: 'BENCH',
      overall: 78,
      injuredDays: 21,
    }),
  ]);
  const holeGivingProfile = computeClubTradeProfile(holeGivingTeam);
  const holeGivingLegacyProfile: ClubTradeProfile = {
    direction: holeGivingProfile.direction,
    winPct: holeGivingProfile.winPct,
    gamesPlayed: holeGivingProfile.gamesPlayed,
    needs: [...holeGivingProfile.needs],
    payrollM: holeGivingProfile.payrollM,
    budgetM: holeGivingProfile.budgetM,
    capRoomM: holeGivingProfile.capRoomM,
  };

  // 2. Surplus at SS (strong 85 OVR starter + 2 solid healthy SS backups -> negative needWeights.SS)
  const surplusTeam = makeDevCheckBaseClub([
    ...buildDevCheckBaseNonSsRoster(),
    makeDevCheckPlayer({
      id: 'dev_surplus_ss_star',
      name: 'All-Star SS',
      position: 'SS',
      role: 'STARTER',
      overall: 85,
      lineupSlot: 2,
    }),
    subjectSS,
    makeDevCheckPlayer({
      id: 'dev_surplus_ss_b2',
      name: 'Backup SS Two',
      position: 'SS',
      role: 'BENCH',
      overall: 72,
    }),
  ]);
  const surplusProfile = computeClubTradeProfile(surplusTeam);
  const surplusLegacyProfile: ClubTradeProfile = {
    direction: surplusProfile.direction,
    winPct: surplusProfile.winPct,
    gamesPlayed: surplusProfile.gamesPlayed,
    needs: [...surplusProfile.needs],
    payrollM: surplusProfile.payrollM,
    budgetM: surplusProfile.budgetM,
    capRoomM: surplusProfile.capRoomM,
  };

  const holeRec1 = evaluatePlayerTradeValue(
    subjectSS,
    holeProfile,
    'PARTNER_RECEIVING',
    1.0,
  );
  const holeRec0 = evaluatePlayerTradeValue(
    subjectSS,
    holeProfile,
    'PARTNER_RECEIVING',
    0,
  );
  const holeRecLegacy = evaluatePlayerTradeValue(
    subjectSS,
    holeLegacyProfile,
    'PARTNER_RECEIVING',
    1.0,
  );

  const holeGive1 = evaluatePlayerTradeValue(
    subjectSS,
    holeGivingProfile,
    'PARTNER_GIVING',
    1.0,
  );
  const holeGive0 = evaluatePlayerTradeValue(
    subjectSS,
    holeGivingProfile,
    'PARTNER_GIVING',
    0,
  );
  const holeGiveLegacy = evaluatePlayerTradeValue(
    subjectSS,
    holeGivingLegacyProfile,
    'PARTNER_GIVING',
    1.0,
  );

  const surplusRec1 = evaluatePlayerTradeValue(
    subjectSS,
    surplusProfile,
    'PARTNER_RECEIVING',
    1.0,
  );
  const surplusRec0 = evaluatePlayerTradeValue(
    subjectSS,
    surplusProfile,
    'PARTNER_RECEIVING',
    0,
  );
  const surplusRecLegacy = evaluatePlayerTradeValue(
    subjectSS,
    surplusLegacyProfile,
    'PARTNER_RECEIVING',
    1.0,
  );

  const surplusGive1 = evaluatePlayerTradeValue(
    subjectSS,
    surplusProfile,
    'PARTNER_GIVING',
    1.0,
  );
  const surplusGive0 = evaluatePlayerTradeValue(
    subjectSS,
    surplusProfile,
    'PARTNER_GIVING',
    0,
  );
  const surplusGiveLegacy = evaluatePlayerTradeValue(
    subjectSS,
    surplusLegacyProfile,
    'PARTNER_GIVING',
    1.0,
  );

  const realism0MatchesLegacyExact =
    holeRec0 === holeRecLegacy &&
    holeGive0 === holeGiveLegacy &&
    surplusRec0 === surplusRecLegacy &&
    surplusGive0 === surplusGiveLegacy;

  const result: TradeAiRealismSelfCheckResult = {
    configuredRealism: getTradeAiRealism(),
    subjectShortstop: {
      id: subjectSS.id,
      name: subjectSS.name,
      position: subjectSS.position,
      overall: subjectSS.overall,
      potential: subjectSS.potential,
      age: subjectSS.age,
    },
    holeState: {
      needWeightSS: holeProfile.needWeights?.SS ?? 0,
      healthyCountSS: holeProfile.healthyCountByPosition?.SS ?? 0,
      receivingRealism1: holeRec1,
      receivingRealism0: holeRec0,
      receivingLegacy: holeRecLegacy,
      givingStarterNeedWeightSS: holeGivingProfile.needWeights?.SS ?? 0,
      givingStarterHealthyCountSS:
        holeGivingProfile.healthyCountByPosition?.SS ?? 0,
      givingRealism1: holeGive1,
      givingRealism0: holeGive0,
      givingLegacy: holeGiveLegacy,
    },
    surplusState: {
      needWeightSS: surplusProfile.needWeights?.SS ?? 0,
      healthyCountSS: surplusProfile.healthyCountByPosition?.SS ?? 0,
      receivingRealism1: surplusRec1,
      receivingRealism0: surplusRec0,
      receivingLegacy: surplusRecLegacy,
      givingRealism1: surplusGive1,
      givingRealism0: surplusGive0,
      givingLegacy: surplusGiveLegacy,
    },
    deltasAtRealism1: {
      receivingHoleMinusSurplus: round1(holeRec1 - surplusRec1),
      givingHoleStarterMinusSurplus: round1(holeGive1 - surplusGive1),
    },
    realism0MatchesLegacyExact,
  };

  console.debug('[Trade AI Positional Need Self-Check]', result);
  return result;
}

/**
 * Lazily schedules `runTradeAiRealismSelfCheck()` ONCE via `setTimeout(..., 0)`
 * and exposes `window.__runTradeAiRealismSelfCheck` without blocking startup.
 */
export function scheduleTradeAiRealismSelfCheckOnce(): void {
  if (typeof window !== 'undefined') {
    window.__runTradeAiRealismSelfCheck = () => runTradeAiRealismSelfCheck();
  }
  if (hasScheduledTradeAiRealismSelfCheck) return;
  hasScheduledTradeAiRealismSelfCheck = true;
  setTimeout(() => {
    runTradeAiRealismSelfCheck();
  }, 0);
}

if (typeof window !== 'undefined') {
  window.__runTradeAiRealismSelfCheck = () => runTradeAiRealismSelfCheck();
}
