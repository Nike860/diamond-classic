import type {
  GMContract,
  GMPerceptionLogCategory,
  GMPerceptionLogEntry,
  GMPerceptionTier,
  GMProfile,
  GMRivalOffer,
  GMSeasonRecord,
  PostseasonRound,
  SeasonState,
  Team,
  TradeGradeLetter,
} from './baseballTypes';
import {DEFAULT_OWNER_MANDATE, SEASON_YEAR, THEME} from './constants';
import {
  applyPulseDelta,
  clampNum,
  getBallparkCapacity,
  getTeamPayroll,
  round1,
} from './franchiseEngine';
import {syncTeamDefensiveAssignments} from './defenseEngine';

// ============================================================================
// PERCEPTION TIER LADDER (EXACT 5 TIERS: 0-15, 16-35, 36-60, 61-85, 86-100)
// ============================================================================

export interface GMPerceptionTierSpec {
  tier: GMPerceptionTier;
  min: number;
  max: number;
  rangeLabel: string;
  color: string;
  bg: string;
  border: string;
  description: string;
}

export const GM_PERCEPTION_TIERS: readonly GMPerceptionTierSpec[] = [
  {
    tier: 'Unknown',
    min: 0,
    max: 15,
    rangeLabel: '0–15',
    color: '#94A3B8',
    bg: 'rgba(148, 163, 184, 0.14)',
    border: 'rgba(148, 163, 184, 0.36)',
    description: 'First-time executive proving their footing in the league.',
  },
  {
    tier: 'Unproven',
    min: 16,
    max: 35,
    rangeLabel: '16–35',
    color: '#38BDF8',
    bg: THEME.infoBg,
    border: THEME.infoBorder,
    description: 'Drawing quiet league notice for early roster discipline.',
  },
  {
    tier: 'Respected',
    min: 36,
    max: 60,
    rangeLabel: '36–60',
    color: '#10B981',
    bg: THEME.emeraldSoft,
    border: THEME.emeraldBorder,
    description: 'Trusted front-office leader sought after by rival owners.',
  },
  {
    tier: 'Mastermind',
    min: 61,
    max: 85,
    rangeLabel: '61–85',
    color: '#F59E0B',
    bg: THEME.goldSoft,
    border: THEME.goldBorder,
    description: 'Premier franchise architect commanding top-tier offers.',
  },
  {
    tier: 'Legend',
    min: 86,
    max: 100,
    rangeLabel: '86–100',
    color: '#FDE047',
    bg: 'rgba(250, 204, 21, 0.18)',
    border: 'rgba(250, 204, 21, 0.48)',
    description: 'Hall-of-Fame caliber executive defining an era of baseball.',
  },
] as const;

export function getPerceptionTierSpec(score: number): GMPerceptionTierSpec {
  const s = clampNum(Math.round(score), 0, 100);
  for (const spec of GM_PERCEPTION_TIERS) {
    if (s >= spec.min && s <= spec.max) return spec;
  }
  return GM_PERCEPTION_TIERS[0];
}

export function getPerceptionTier(score: number): GMPerceptionTier {
  return getPerceptionTierSpec(score).tier;
}

// ============================================================================
// FRANCHISE CREDIT (CR) FORMATTING FOR GM CONTRACTS & EARNINGS (ZERO '$')
// ============================================================================

export function formatGmSalaryCr(salaryCr: number, perYear = false): string {
  const safe = Number.isFinite(salaryCr) ? Math.max(0, salaryCr) : 750_000;
  const suffix = perYear ? ' / yr' : '';
  if (safe < 1_000_000) {
    const k = Math.round(safe / 1_000);
    return `${k}K CR${suffix}`;
  }
  const m = safe / 1_000_000;
  const formatted = Number.isInteger(m * 10) ? m.toFixed(1) : m.toFixed(2);
  return `${formatted}M CR${suffix}`;
}

export function formatGmEarningsM(totalCr: number): string {
  const safe = Number.isFinite(totalCr) ? Math.max(0, totalCr) : 0;
  if (safe === 0) return '0.0M CR';
  if (safe < 1_000_000) {
    return `${(safe / 1_000_000).toFixed(2)}M CR`;
  }
  const m = safe / 1_000_000;
  return `${m >= 10 ? m.toFixed(1) : m.toFixed(2)}M CR`;
}

// ============================================================================
// INITIAL GM PROFILE CREATION & NON-DESTRUCTIVE SAVE HYDRATION
// ============================================================================

export const INITIAL_GM_SALARY_CR = 750_000;
export const INTERIM_GM_SALARY_CR = 500_000;
export const INITIAL_GM_YEARS = 5;
export const INITIAL_GM_PERCEPTION = 42;
export const YEAR_ONE_PERCEPTION_FLOOR = 15;
export const YEAR_ONE_HEALED_POOR_PERCEPTION = 18;
export const CAREER_PERCEPTION_FLOOR = 5;
export const LOW_PERCEPTION_NO_OFFERS_THRESHOLD = 25;
export const CONTRACT_BREAKER_PERCEPTION_PENALTY = 25;
export const LOYALTY_COMPLETION_BONUS = 8;
export const WL_CHECKPOINT_INTERVAL_GAMES = 25;
const MAX_PERCEPTION_LOG_ENTRIES = 60;

/**
 * Returns consecutive seasons the GM has spent with their current club
 * (including the active/just-completed season). Returns 1 for a debut season
 * or a newly hired GM's first season with a new club, and >= 2 from Year 2 onward.
 */
export function getGMClubTenureYears(state: SeasonState): number {
  const gm = state.gmProfile;
  const userTeamId = state.userTeamId;
  if (!gm) return 1;

  const archived = Array.isArray(gm.careerSeasons) ? gm.careerSeasons : [];
  const sortedDesc = [...archived].sort((a, b) => b.year - a.year);
  let consecutiveWithClub = 0;
  for (const rec of sortedDesc) {
    if (rec.teamId === userTeamId) {
      consecutiveWithClub += 1;
    } else {
      break;
    }
  }

  const currentYearArchived = sortedDesc.some(
    (rec) => rec.year === state.year && rec.teamId === userTeamId,
  );
  if (!currentYearArchived) {
    consecutiveWithClub += 1;
  }

  return Math.max(1, consecutiveWithClub);
}

/**
 * Returns true while the GM is still in their career debut Year 1
 * (0 completed seasons, or finishing Season 1).
 */
export function isGMYearOneCareer(state: SeasonState): boolean {
  const gm = state.gmProfile;
  if (!gm) return true;
  const archived = Array.isArray(gm.careerSeasons) ? gm.careerSeasons : [];
  if (archived.length === 0) return true;
  if (archived.length === 1 && archived[0]?.year === state.year) return true;
  return false;
}

/**
 * Computes the non-zero League Perception floor:
 * - Year 1 debut season (or first season with a club during gameplay): strict 15/100 floor
 *   so a brutal debut season NEVER drops to 0/100 ("Unknown · 0/100").
 * - Year 2+ seasons: realistic 5/100 floor unless fired multiple times (2+).
 */
export function getGMPerceptionFloor(
  state: SeasonState,
  isContractBreakerPenalty = false,
): number {
  const gm = state.gmProfile;
  const timesFired = gm?.timesFired ?? 0;
  if (isContractBreakerPenalty) {
    return timesFired >= 2 ? 0 : CAREER_PERCEPTION_FLOOR;
  }
  if (isGMYearOneCareer(state) || getGMClubTenureYears(state) <= 1) {
    return YEAR_ONE_PERCEPTION_FLOOR;
  }
  return timesFired >= 2 ? 0 : CAREER_PERCEPTION_FLOOR;
}

export function createInitialGMProfile(
  teamId: string,
  startYear = SEASON_YEAR,
): GMProfile {
  return {
    contract: {
      teamId,
      salary: INITIAL_GM_SALARY_CR,
      yearsTotal: INITIAL_GM_YEARS,
      yearsRemaining: INITIAL_GM_YEARS,
      startYear,
      expectation: DEFAULT_OWNER_MANDATE,
    },
    perception: INITIAL_GM_PERCEPTION,
    isContractBreaker: false,
    contractBreakerCount: 0,
    contractsCompleted: 0,
    careerEarningsCr: 0,
    careerSeasons: [],
    perceptionLog: [
      {
        id: `gm_init_${startYear}`,
        year: startYear,
        dayIndex: 0,
        dateStr: `${startYear}-04-01`,
        category: 'INIT',
        badgeLabel: 'INIT',
        delta: 0,
        scoreAfter: INITIAL_GM_PERCEPTION,
        reason: 'Hired as Rookie GM on a 5-year rebuild contract',
      },
    ],
    pendingOffseasonOffers: [],
    pendingCurrentClubExtension: null,
    pendingInterimOffer: null,
    lowPerceptionNoOffers: false,
    lowPerceptionReason: null,
    firedOrNotRenewed: false,
    retainedByCurrentClub: true,
    isYearOneGraceRetention: false,
    timesFired: 0,
    offseasonEvaluatedYear: null,
    offseasonDecisionMadeForYear: null,
    loyaltyBonusAwardedYear: null,
    lastWLCheckGames: 0,
    lastWLCheckWins: 0,
    lastWLCheckLosses: 0,
    lastWLCheckYear: startYear,
    lastStreakMilestoneKey: null,
    seasonPerceptionDelta: 0,
  };
}

/**
 * Hydration safeguard for existing Year-1 saves:
 * - Normalizes any Year-1 `0/100` perception bug to `18` (if Season 1 ended poorly)
 *   or `42` (if Season 1 hasn't finished yet), and enforces the Year-1 15/100 floor.
 * - Heals any already-generated Season 1 offseason review that wrongly fired/did not
 *   retain the GM on `tenureYears <= 1`, restoring their contract years and setting
 *   `retainedByCurrentClub = true` & `isYearOneGraceRetention = true`.
 * Returns `true` if any fields were healed/normalized.
 */
export function healYearOneGMState(state: SeasonState): boolean {
  const gm = state.gmProfile;
  if (!gm) return false;

  let healed = false;
  const userTeam = state.teams?.[state.userTeamId];
  const archived = Array.isArray(gm.careerSeasons) ? gm.careerSeasons : [];
  const tenureYears = getGMClubTenureYears(state);
  const inYearOneCareer = isGMYearOneCareer(state);
  const gamesPlayed = (userTeam?.wins ?? 0) + (userTeam?.losses ?? 0);
  const seasonOneFinished =
    state.phase === 'COMPLETED' ||
    archived.length >= 1 ||
    gm.offseasonEvaluatedYear === state.year;

  // 1. Heal 0/100 perception bug & enforce Year-1 floor on existing saves
  if (inYearOneCareer && !gm.isContractBreaker) {
    if (gm.perception === 0) {
      gm.perception = seasonOneFinished
        ? YEAR_ONE_HEALED_POOR_PERCEPTION
        : INITIAL_GM_PERCEPTION;
      healed = true;
    } else if (gm.perception < YEAR_ONE_PERCEPTION_FLOOR) {
      gm.perception =
        !seasonOneFinished && gamesPlayed === 0
          ? INITIAL_GM_PERCEPTION
          : YEAR_ONE_PERCEPTION_FLOOR;
      healed = true;
    }
  } else if (
    gm.perception === 0 &&
    (gm.timesFired ?? 0) < 2 &&
    !gm.isContractBreaker
  ) {
    gm.perception = CAREER_PERCEPTION_FLOOR;
    healed = true;
  }

  // 2. Heal any already-generated Season 1 (or Year 1 with current club) non-retention / firing
  const pendingReviewForCurrentYear =
    state.phase === 'COMPLETED' &&
    gm.offseasonEvaluatedYear === state.year &&
    gm.offseasonDecisionMadeForYear !== state.year;

  if (pendingReviewForCurrentYear && tenureYears <= 1) {
    if (gm.firedOrNotRenewed || gm.retainedByCurrentClub === false) {
      gm.firedOrNotRenewed = false;
      gm.retainedByCurrentClub = true;
      gm.isYearOneGraceRetention = true;
      gm.pendingInterimOffer = null;

      // Restore contract years if firing had prematurely zeroed out a multi-year deal
      const expectedRemaining = Math.max(
        0,
        (gm.contract.yearsTotal || INITIAL_GM_YEARS) - Math.max(1, tenureYears),
      );
      if (gm.contract.yearsRemaining === 0 && expectedRemaining > 0) {
        gm.contract.yearsRemaining = expectedRemaining;
      }

      // If genuinely finishing a 1-year deal in Year 1 with club, provide extension offer
      if (
        gm.contract.yearsRemaining === 0 &&
        !gm.pendingCurrentClubExtension &&
        userTeam
      ) {
        gm.pendingCurrentClubExtension = buildOfferFromTeam(
          userTeam,
          gm.perception,
          gm.isContractBreaker,
          state.year,
          true,
        );
      }
      healed = true;
    } else {
      if (gm.retainedByCurrentClub !== true) {
        gm.retainedByCurrentClub = true;
      }
      if (gm.isYearOneGraceRetention !== true) {
        gm.isYearOneGraceRetention = true;
        healed = true;
      }
    }

    // Re-sync low-perception messaging with normalized score
    const lowPerc = gm.perception < LOW_PERCEPTION_NO_OFFERS_THRESHOLD;
    if (lowPerc) {
      const expectedReason = `League owners unanimously passed on extending competing offers due to your very low GM Perception rating (${gm.perception}/100, below ${LOW_PERCEPTION_NO_OFFERS_THRESHOLD}/100).`;
      if (
        !gm.lowPerceptionNoOffers ||
        gm.lowPerceptionReason !== expectedReason
      ) {
        gm.lowPerceptionNoOffers = true;
        gm.lowPerceptionReason = expectedReason;
        healed = true;
      }
    } else if (gm.lowPerceptionNoOffers) {
      gm.lowPerceptionNoOffers = false;
      gm.lowPerceptionReason = null;
      if ((gm.pendingOffseasonOffers?.length ?? 0) === 0 && userTeam) {
        gm.pendingOffseasonOffers = generateOffseasonGMOffers(
          state,
          gm,
          userTeam.wins,
          Boolean(state.postseason?.userQualified),
        );
      }
      healed = true;
    }
  }

  return healed;
}

export function hydrateSeasonGMProfile(
  state: SeasonState,
  outMeta?: {healed?: boolean},
): SeasonState {
  const year = state.year || SEASON_YEAR;
  const userTeamId = state.userTeamId;
  const userTeam = state.teams[userTeamId];

  if (!state.gmProfile) {
    const profile = createInitialGMProfile(userTeamId, year);
    // Backfill completed seasons cleanly if this is an older multi-season save
    const archived = Array.isArray(state.seasonHistory)
      ? [...state.seasonHistory].sort((a, b) => a.year - b.year)
      : [];
    if (archived.length > 0) {
      const startYr = archived[0].year;
      profile.contract.startYear = startYr;
      const completedCount = archived.length;
      profile.contract.yearsRemaining = Math.max(
        1,
        INITIAL_GM_YEARS - (completedCount % INITIAL_GM_YEARS),
      );
      profile.careerEarningsCr = completedCount * INITIAL_GM_SALARY_CR;
      profile.careerSeasons = [...archived]
        .reverse()
        .map((h, idx, arr) => {
          const yrIndex = arr.length - idx;
          const finish = h.userFinish;
          const wonChamp = h.champion.teamId === finish.teamId;
          const madePlayoffs =
            wonChamp ||
            !finish.playoffFinishLabel.toLowerCase().includes('missed');
          return {
            year: h.year,
            teamId: finish.teamId,
            teamName: finish.teamName,
            teamAbbr: finish.abbr,
            primaryColor: finish.primaryColor,
            wins: finish.wins,
            losses: finish.losses,
            pct: finish.pct,
            playoffFinish: finish.playoffFinishLabel,
            madePlayoffs,
            wonDivision: finish.divisionRank === 1,
            wonChampionship: wonChamp,
            contractYearLabel: `Yr ${((yrIndex - 1) % INITIAL_GM_YEARS) + 1}/${INITIAL_GM_YEARS}`,
            salaryEarned: INITIAL_GM_SALARY_CR,
            perceptionDelta: 0,
          };
        });
      profile.perceptionLog = [
        {
          id: `gm_init_${startYr}`,
          year: startYr,
          delta: 0,
          scoreAfter: INITIAL_GM_PERCEPTION,
          reason: 'Hired as first-time GM on a 5-year rebuild contract',
        },
      ];
    }
    if (state.pulse?.ownerMandate) {
      profile.contract.expectation = state.pulse.ownerMandate;
    }
    state.gmProfile = profile;
  } else {
    const gm = state.gmProfile;
    if (!gm.contract) {
      gm.contract = {
        teamId: userTeamId,
        salary: INITIAL_GM_SALARY_CR,
        yearsTotal: INITIAL_GM_YEARS,
        yearsRemaining: INITIAL_GM_YEARS,
        startYear: year,
        expectation: state.pulse?.ownerMandate || DEFAULT_OWNER_MANDATE,
      };
    }
    if (!gm.contract.teamId && userTeam) {
      gm.contract.teamId = userTeam.id;
    }
    gm.perception = clampNum(
      typeof gm.perception === 'number' && Number.isFinite(gm.perception)
        ? Math.round(gm.perception)
        : INITIAL_GM_PERCEPTION,
      0,
      100,
    );
    if (typeof gm.isContractBreaker !== 'boolean') {
      gm.isContractBreaker = false;
    }
    if (typeof gm.contractBreakerCount !== 'number') {
      gm.contractBreakerCount = gm.isContractBreaker ? 1 : 0;
    }
    if (typeof gm.contractsCompleted !== 'number') {
      gm.contractsCompleted = 0;
    }
    if (typeof gm.careerEarningsCr !== 'number') {
      gm.careerEarningsCr = (gm.careerSeasons ?? []).reduce(
        (sum, s) => sum + (s.salaryEarned || INITIAL_GM_SALARY_CR),
        0,
      );
    }
    if (!Array.isArray(gm.careerSeasons)) gm.careerSeasons = [];
    if (!Array.isArray(gm.perceptionLog)) {
      gm.perceptionLog = [
        {
          id: `gm_init_${gm.contract.startYear || year}`,
          year: gm.contract.startYear || year,
          delta: 0,
          scoreAfter: gm.perception,
          reason: 'Hired as first-time GM on a 5-year rebuild contract',
        },
      ];
    }
    if (!Array.isArray(gm.pendingOffseasonOffers)) {
      gm.pendingOffseasonOffers = [];
    }
    if (gm.pendingCurrentClubExtension === undefined) {
      gm.pendingCurrentClubExtension = null;
    }
    if (gm.pendingInterimOffer === undefined) {
      gm.pendingInterimOffer = null;
    }
    if (typeof gm.lowPerceptionNoOffers !== 'boolean') {
      gm.lowPerceptionNoOffers = false;
    }
    if (gm.lowPerceptionReason === undefined) {
      gm.lowPerceptionReason = null;
    }
    if (typeof gm.firedOrNotRenewed !== 'boolean') {
      gm.firedOrNotRenewed = false;
    }
    if (typeof gm.retainedByCurrentClub !== 'boolean') {
      gm.retainedByCurrentClub = !gm.firedOrNotRenewed;
    }
    if (typeof gm.isYearOneGraceRetention !== 'boolean') {
      gm.isYearOneGraceRetention = false;
    }
    if (typeof gm.timesFired !== 'number' || !Number.isFinite(gm.timesFired)) {
      gm.timesFired = gm.firedOrNotRenewed ? 1 : 0;
    }
    if (gm.offseasonEvaluatedYear === undefined) {
      gm.offseasonEvaluatedYear = null;
    }
    if (gm.offseasonDecisionMadeForYear === undefined) {
      gm.offseasonDecisionMadeForYear = null;
    }
    const curGames = (userTeam?.wins ?? 0) + (userTeam?.losses ?? 0);
    if (
      typeof gm.lastWLCheckYear !== 'number' ||
      !Number.isFinite(gm.lastWLCheckYear) ||
      gm.lastWLCheckYear !== year
    ) {
      gm.lastWLCheckYear = year;
      gm.lastWLCheckGames =
        Math.floor(curGames / WL_CHECKPOINT_INTERVAL_GAMES) *
        WL_CHECKPOINT_INTERVAL_GAMES;
      gm.lastWLCheckWins = userTeam?.wins ?? 0;
      gm.lastWLCheckLosses = userTeam?.losses ?? 0;
    } else {
      if (
        typeof gm.lastWLCheckGames !== 'number' ||
        !Number.isFinite(gm.lastWLCheckGames)
      ) {
        gm.lastWLCheckGames =
          Math.floor(curGames / WL_CHECKPOINT_INTERVAL_GAMES) *
          WL_CHECKPOINT_INTERVAL_GAMES;
      }
      if (
        typeof gm.lastWLCheckWins !== 'number' ||
        !Number.isFinite(gm.lastWLCheckWins)
      ) {
        gm.lastWLCheckWins = userTeam?.wins ?? 0;
      }
      if (
        typeof gm.lastWLCheckLosses !== 'number' ||
        !Number.isFinite(gm.lastWLCheckLosses)
      ) {
        gm.lastWLCheckLosses = userTeam?.losses ?? 0;
      }
    }
    if (gm.lastStreakMilestoneKey === undefined) {
      gm.lastStreakMilestoneKey = null;
    }
    if (
      typeof gm.seasonPerceptionDelta !== 'number' ||
      !Number.isFinite(gm.seasonPerceptionDelta)
    ) {
      gm.seasonPerceptionDelta = 0;
    }
  }

  // Heal legacy Year-1 0/100 perception or Year-1 non-retention saves cleanly on hydration
  if (healYearOneGMState(state) && outMeta) {
    outMeta.healed = true;
  }

  // If a loaded save is currently sitting in COMPLETED offseason without evaluated GM offers, evaluate now
  if (
    state.phase === 'COMPLETED' &&
    state.gmProfile.offseasonEvaluatedYear !== state.year
  ) {
    processEndOfSeasonGMCareer(state);
  }

  return state;
}

export function resetGMSeasonTrackersForNewSeason(state: SeasonState): void {
  if (!state.gmProfile) hydrateSeasonGMProfile(state);
  const gm = state.gmProfile!;
  gm.lastWLCheckGames = 0;
  gm.lastWLCheckWins = 0;
  gm.lastWLCheckLosses = 0;
  gm.lastWLCheckYear = state.year;
  gm.lastStreakMilestoneKey = null;
  gm.seasonPerceptionDelta = 0;
}

// ============================================================================
// AUTHORITATIVE LEAGUE PERCEPTION DELTA ENGINE (ANTI-INFLATION & W-L GATING)
// ============================================================================

export interface GMPerceptionDeltaRequest {
  rawDelta: number;
  category: GMPerceptionLogCategory;
  badgeLabel?: string;
  tradeGrade?: TradeGradeLetter;
  reason: string;
  dateStr?: string;
  logZero?: boolean;
  bypassAntiInflation?: boolean;
}

export interface GMPerceptionDeltaResult {
  requestedDelta: number;
  effectiveDelta: number;
  actualDelta: number;
  scoreBefore: number;
  scoreAfter: number;
  tierAfter: GMPerceptionTier;
  stalled: boolean;
  stallNote?: string;
  logged: boolean;
}

function getActiveDateStrSafe(state: SeasonState): string {
  return (
    state.calendarDays?.[state.currentDayIndex]?.dateStr ??
    state.calendarDays?.[Math.max(0, (state.calendarDays?.length ?? 1) - 1)]
      ?.dateStr ??
    `${state.year || SEASON_YEAR}-04-01`
  );
}

function formatWinPct3(w: number, l: number): string {
  const g = w + l;
  if (g <= 0) return '.000';
  const pct = w / g;
  if (pct >= 1) return '1.000';
  return pct.toFixed(3).replace(/^0/, '');
}

/**
 * Single authoritative choke point for all League Perception (0–100) changes.
 * Enforces:
 * - Strict anti-inflation resistance on losing clubs (< .480 win%) so routine
 *   dilemmas, interviews, and minor transactions NEVER float a losing club into
 *   Respected (36–60),
 * - Diminishing returns at Respected (36–60), Mastermind (61–85), and Legend
 *   (86–100) so upper tiers genuinely require sustained winning baseball,
 *   playoff runs, Championships, and truly elite front-office deals.
 */
export function applyGMPerceptionDelta(
  state: SeasonState,
  req: GMPerceptionDeltaRequest,
): GMPerceptionDeltaResult {
  if (!state.gmProfile) hydrateSeasonGMProfile(state);
  const gm = state.gmProfile!;
  const userTeam = state.teams[state.userTeamId];
  const scoreBefore = clampNum(Math.round(gm.perception), 0, 100);
  const games = (userTeam?.wins ?? 0) + (userTeam?.losses ?? 0);
  const winPct = games > 0 ? (userTeam?.wins ?? 0) / games : 0.5;
  const isLosingClub = games >= 10 && winPct < 0.48;
  const isDeepLosingClub = games >= 10 && winPct < 0.45;

  const requestedDelta = Math.round(req.rawDelta);
  let effectiveDelta = requestedDelta;
  let stalled = false;
  let stallNote: string | undefined;

  if (!req.bypassAntiInflation && requestedDelta > 0) {
    if (req.category === 'DILEMMA' || req.category === 'MEDIA') {
      // Routine front-office optics & press spots: strictly bounded & anti-inflation gated
      const maxRoutine = req.category === 'MEDIA' ? 1 : 2;
      effectiveDelta = Math.min(maxRoutine, Math.max(1, Math.round(requestedDelta * 0.45)));

      if (isLosingClub && scoreBefore >= 28) {
        effectiveDelta = 0;
        stalled = true;
        stallNote = `Stalled by sub-.480 record (${userTeam?.wins ?? 0}–${userTeam?.losses ?? 0}) — winning baseball required to reach Respected`;
      } else if (isDeepLosingClub && scoreBefore >= 20) {
        effectiveDelta = 0;
        stalled = true;
        stallNote = `Stalled by losing record (${userTeam?.wins ?? 0}–${userTeam?.losses ?? 0})`;
      } else if (isLosingClub) {
        // Below 20 on a losing club: heavily dampen upward drift (at most +1 for major dilemma calls, 0 for media)
        effectiveDelta = req.category === 'MEDIA' ? 0 : Math.min(1, effectiveDelta);
        if (effectiveDelta === 0) {
          stalled = true;
          stallNote = `Dampened by losing record (${userTeam?.wins ?? 0}–${userTeam?.losses ?? 0})`;
        }
      } else if (scoreBefore >= 61) {
        // Mastermind / Legend cannot be farmed via routine dilemmas/interviews
        effectiveDelta = 0;
        stalled = true;
        stallNote = 'Elite tiers require winning records, playoff runs, or blockbuster trades';
      } else if (scoreBefore >= 52 && winPct < 0.54) {
        effectiveDelta = 0;
        stalled = true;
        stallNote = 'Requires .540+ winning pace to climb toward Mastermind';
      } else if (scoreBefore >= 36) {
        effectiveDelta = Math.min(1, effectiveDelta);
      }
    } else if (req.category === 'TRADE') {
      // Elite trade grades scale cleanly at upper tiers & resist inflation on tanking clubs
      if (scoreBefore >= 86) {
        effectiveDelta =
          requestedDelta >= 5
            ? 3
            : requestedDelta >= 3
              ? 1
              : requestedDelta >= 2
                ? 1
                : 0;
        if (effectiveDelta === 0 && requestedDelta > 0) {
          stalled = true;
          stallNote = 'Legend tier requires A-level steals or Championships to rise further';
        }
      } else if (scoreBefore >= 61) {
        effectiveDelta =
          requestedDelta >= 5
            ? 4
            : requestedDelta >= 3
              ? 2
              : requestedDelta >= 2
                ? 1
                : 0;
        if (effectiveDelta === 0 && requestedDelta > 0) {
          stalled = true;
          stallNote = 'Mastermind tier requires A-grade deals or playoff runs';
        }
      } else if (isDeepLosingClub && scoreBefore >= 32) {
        // Prevent tanking clubs from floating into Respected off B+ trades; true A-/A/A+ heists still count!
        effectiveDelta =
          requestedDelta >= 5
            ? 3
            : requestedDelta >= 3
              ? 2
              : requestedDelta >= 2
                ? 1
                : 0;
        if (effectiveDelta === 0 && requestedDelta > 0) {
          stalled = true;
          stallNote = `Stalled by ${userTeam?.wins ?? 0}–${userTeam?.losses ?? 0} record — only elite A-grade trades or winning baseball move the needle`;
        }
      }
    } else if (req.category === 'WL_RECORD' || req.category === 'STREAK') {
      // High-tier diminishing returns for regular-season winning stretches
      if (scoreBefore >= 86) {
        effectiveDelta = requestedDelta >= 4 ? 1 : requestedDelta >= 3 ? 1 : 0;
        if (effectiveDelta === 0) {
          stalled = true;
          stallNote = 'Legend tier requires .600+ dominance or October wins to climb';
        }
      } else if (scoreBefore >= 61) {
        effectiveDelta =
          requestedDelta >= 4
            ? 2
            : requestedDelta >= 3
              ? 1
              : 0;
        if (effectiveDelta === 0) {
          stalled = true;
          stallNote = 'Mastermind tier requires .540+ winning stretches or playoff runs';
        }
      } else if (scoreBefore >= 36) {
        effectiveDelta = Math.max(1, Math.round(requestedDelta * 0.75));
      }
    } else if (req.category === 'SEASON_FINISH' || req.category === 'POSTSEASON') {
      if (scoreBefore >= 86) {
        effectiveDelta = Math.max(
          requestedDelta >= 4 ? 1 : 0,
          Math.round(requestedDelta * 0.65),
        );
      } else if (scoreBefore >= 61) {
        effectiveDelta = Math.max(
          requestedDelta >= 3 ? 1 : 0,
          Math.round(requestedDelta * 0.8),
        );
      }
    } else if (req.category === 'CONTRACT') {
      // Loyalty completion bonus tapers slightly at upper tiers
      if (scoreBefore >= 86) {
        effectiveDelta = Math.min(3, effectiveDelta);
      } else if (scoreBefore >= 61) {
        effectiveDelta = Math.min(5, effectiveDelta);
      }
    }
  }

  // Year 1 soft negative taper below 24/100: prevents a brutal debut season from
  // plummeting straight to the floor while still landing realistically in 18–24/100
  if (
    effectiveDelta < 0 &&
    req.category !== 'CONTRACT' &&
    (isGMYearOneCareer(state) || getGMClubTenureYears(state) <= 1)
  ) {
    if (scoreBefore <= 20) {
      effectiveDelta = Math.max(-1, effectiveDelta);
    } else if (scoreBefore <= 24) {
      effectiveDelta = Math.max(-2, Math.round(effectiveDelta * 0.5));
    }
  }

  const minFloor = getGMPerceptionFloor(
    state,
    req.category === 'CONTRACT' && requestedDelta < 0,
  );
  const scoreAfter = clampNum(scoreBefore + effectiveDelta, minFloor, 100);
  const actualDelta = scoreAfter - scoreBefore;
  gm.perception = scoreAfter;
  gm.seasonPerceptionDelta = (gm.seasonPerceptionDelta ?? 0) + actualDelta;

  const shouldLog =
    actualDelta !== 0 ||
    effectiveDelta !== 0 ||
    Boolean(req.logZero) ||
    stalled;

  if (shouldLog) {
    const finalReason =
      stalled && stallNote && !req.reason.includes(stallNote)
        ? `${req.reason} (${stallNote})`
        : req.reason;
    const entry: GMPerceptionLogEntry = {
      id: `gm_${req.category.toLowerCase()}_${state.year}_${state.currentDayIndex}_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      year: state.year,
      dayIndex: state.currentDayIndex,
      dateStr: req.dateStr ?? getActiveDateStrSafe(state),
      category: req.category,
      badgeLabel: req.badgeLabel,
      tradeGrade: req.tradeGrade,
      delta: actualDelta,
      rawDelta: requestedDelta,
      scoreAfter,
      reason: finalReason,
      stalled: stalled || (actualDelta === 0 && requestedDelta === 0 && req.category === 'WL_RECORD'),
    };
    gm.perceptionLog = [entry, ...gm.perceptionLog].slice(
      0,
      MAX_PERCEPTION_LOG_ENTRIES,
    );
  }

  return {
    requestedDelta,
    effectiveDelta,
    actualDelta,
    scoreBefore,
    scoreAfter,
    tierAfter: getPerceptionTier(scoreAfter),
    stalled,
    stallNote,
    logged: shouldLog,
  };
}

// ============================================================================
// PERIODIC W-L CHECKPOINTS (GAMES 25, 50, 75, 100, 125, 150) & STREAKS
// ============================================================================

export function evaluatePeriodicWLPerception(state: SeasonState): void {
  if (state.phase !== 'REGULAR') return;
  if (!state.gmProfile) hydrateSeasonGMProfile(state);
  const gm = state.gmProfile!;
  const userTeam = state.teams[state.userTeamId];
  if (!userTeam) return;

  if (gm.lastWLCheckYear !== state.year) {
    gm.lastWLCheckYear = state.year;
    gm.lastWLCheckGames = 0;
    gm.lastWLCheckWins = 0;
    gm.lastWLCheckLosses = 0;
    gm.lastStreakMilestoneKey = null;
    gm.seasonPerceptionDelta = 0;
  }

  const games = userTeam.wins + userTeam.losses;
  const dateStr = getActiveDateStrSafe(state);

  // 1. Structured 25-Game W-L Stretch Checkpoints (Games 25, 50, 75, 100, 125, 150)
  const lastCheckGames = gm.lastWLCheckGames ?? 0;
  const nextCheckpoint = lastCheckGames + WL_CHECKPOINT_INTERVAL_GAMES;
  if (games >= nextCheckpoint && nextCheckpoint <= 150) {
    const prevW = gm.lastWLCheckWins ?? 0;
    const prevL = gm.lastWLCheckLosses ?? 0;
    const stretchW = Math.max(0, userTeam.wins - prevW);
    const stretchL = Math.max(0, userTeam.losses - prevL);
    const stretchG = Math.max(1, stretchW + stretchL);
    const stretchPct = stretchW / stretchG;
    const overallPct = games > 0 ? userTeam.wins / games : 0.5;
    const blendedPct = stretchPct * 0.6 + overallPct * 0.4;

    const recordLabel = `${userTeam.wins}–${userTeam.losses} (${formatWinPct3(userTeam.wins, userTeam.losses)})`;
    const stretchLabel = `${stretchW}–${stretchL} stretch`;
    const curScore = gm.perception;

    let rawDelta = 0;
    let verdictDesc = '';
    let isStalled = false;

    if (blendedPct >= 0.6 || (stretchPct >= 0.64 && overallPct >= 0.54)) {
      rawDelta = 4;
      verdictDesc = 'dominant winning baseball';
    } else if (blendedPct >= 0.54) {
      rawDelta = 3;
      verdictDesc = 'strong above-.500 baseball';
    } else if (blendedPct >= 0.5) {
      rawDelta = 2;
      verdictDesc = 'winning .500+ pace';
    } else if (blendedPct >= 0.45) {
      if (curScore >= 61) {
        rawDelta = -2;
        verdictDesc = 'sub-.500 stretch erodes elite standing';
      } else if (curScore >= 36) {
        rawDelta = -1;
        verdictDesc = 'sub-.500 record chips away at Respected tier';
      } else {
        rawDelta = 0;
        isStalled = true;
        verdictDesc = 'sub-.500 record stalls reputation growth';
      }
    } else if (blendedPct >= 0.36) {
      rawDelta = curScore >= 36 ? -3 : -2;
      verdictDesc = 'poor W-L stretch hurts league perception';
    } else {
      rawDelta = curScore >= 36 ? -5 : -4;
      verdictDesc = 'dismal losing stretch damages front-office standing';
    }

    const res = applyGMPerceptionDelta(state, {
      rawDelta,
      category: 'WL_RECORD',
      badgeLabel: 'W-L RECORD',
      reason: `Game ${games} Check (${recordLabel} · ${stretchLabel}): ${verdictDesc}`,
      dateStr,
      logZero: true,
    });
    if (isStalled && gm.perceptionLog[0]) {
      gm.perceptionLog[0].stalled = true;
    }

    gm.lastWLCheckGames =
      Math.floor(games / WL_CHECKPOINT_INTERVAL_GAMES) *
      WL_CHECKPOINT_INTERVAL_GAMES;
    gm.lastWLCheckWins = userTeam.wins;
    gm.lastWLCheckLosses = userTeam.losses;
    void res;
  }

  // 2. Significant Winning / Losing Streak Milestones (6-game & 10-game streaks)
  const stType = userTeam.streakType;
  const stCount = userTeam.streakCount;
  if (!stType || stCount < 6) {
    gm.lastStreakMilestoneKey = null;
    return;
  }

  if (stCount === 6 || stCount === 10) {
    const milestoneKey = `${state.year}_${stType}${stCount}_${Math.floor(games / 4)}`;
    if (gm.lastStreakMilestoneKey !== milestoneKey) {
      gm.lastStreakMilestoneKey = milestoneKey;
      const rec = `${userTeam.wins}–${userTeam.losses}`;
      if (stType === 'W') {
        const rawDelta = stCount >= 10 ? 3 : 2;
        applyGMPerceptionDelta(state, {
          rawDelta,
          category: 'STREAK',
          badgeLabel: 'WIN STREAK',
          reason: `${stCount}-game winning streak (${userTeam.code} ${rec}) draws league-wide notice`,
          dateStr,
        });
      } else {
        const curScore = gm.perception;
        const rawDelta =
          stCount >= 10
            ? curScore >= 36
              ? -4
              : -3
            : curScore >= 36
              ? -3
              : -2;
        applyGMPerceptionDelta(state, {
          rawDelta,
          category: 'STREAK',
          badgeLabel: 'LOSING SKID',
          reason: `${stCount}-game losing skid (${userTeam.code} ${rec}) drags down league perception`,
          dateStr,
          bypassAntiInflation: true,
        });
      }
    }
  }
}

export function recordPostseasonSeriesPerception(
  state: SeasonState,
  round: PostseasonRound,
  userWon: boolean,
  opponentCode: string,
): void {
  // Championship Series win is credited in processEndOfSeasonGMCareer to prevent double-counting
  if (round === 'CS' && userWon) return;
  if (!state.gmProfile) hydrateSeasonGMProfile(state);
  const gm = state.gmProfile!;
  const dateStr = getActiveDateStrSafe(state);

  const roundLabel =
    round === 'WC'
      ? 'Wild Card Series'
      : round === 'DS'
        ? 'Division Series'
        : round === 'LCS'
          ? 'League Championship Series'
          : 'PLB Championship Series';

  if (userWon) {
    const rawDelta = round === 'LCS' ? 5 : round === 'DS' ? 4 : 3;
    applyGMPerceptionDelta(state, {
      rawDelta,
      category: 'POSTSEASON',
      badgeLabel: 'POSTSEASON',
      reason: `Won ${roundLabel} vs ${opponentCode} — October victory boosts executive stock`,
      dateStr,
    });
  } else {
    let rawDelta = 0;
    let reason = `Fell in ${roundLabel} vs ${opponentCode}`;
    if (round === 'WC') {
      rawDelta = gm.perception >= 36 ? -1 : 0;
      reason =
        rawDelta < 0
          ? `Early Wild Card exit vs ${opponentCode} slightly cools momentum`
          : `Wild Card exit vs ${opponentCode} — playoff experience logged`;
    } else if (round === 'DS') {
      rawDelta = 0;
      reason = `Eliminated in Division Series vs ${opponentCode} — steady October showing`;
    } else if (round === 'LCS') {
      rawDelta = 1;
      reason = `Reached League Championship Series before falling to ${opponentCode}`;
    } else {
      rawDelta = 2;
      reason = `PLB Championship Series Runner-Up vs ${opponentCode} — deep October run`;
    }
    applyGMPerceptionDelta(state, {
      rawDelta,
      category: 'POSTSEASON',
      badgeLabel: 'POSTSEASON',
      reason,
      dateStr,
      logZero: true,
    });
  }
}

// ============================================================================
// EXPECTATION & SALARY SCALING HELPERS FOR RIVAL & EXTENSION OFFERS
// ============================================================================

function pickOfferExpectation(team: Team, isExtension = false): string {
  const wins = team.wins;
  const ovr = team.teamOverall;
  if (isExtension) {
    if (wins >= 92 || ovr >= 76) {
      return 'Defend contender status & chase a Championship';
    }
    if (wins >= 80 || ovr >= 70) {
      return 'Reach the Postseason & sustain winning baseball';
    }
    return 'Continue rebuild momentum & push toward .500+';
  }
  if (wins >= 90 || (team.finances.marketTier === 'Large' && ovr >= 73)) {
    return 'Win 90+ games & contend for the Pennant';
  }
  if (wins >= 80 || ovr >= 70) {
    return 'Reach the Postseason within 2 seasons';
  }
  if (wins >= 70 || team.finances.marketTier === 'Mid') {
    return 'Stabilize the roster & push past .500';
  }
  return 'Rebuild payroll, develop youth & restore attendance';
}

function roundSalaryCrTo50K(val: number): number {
  return Math.max(700_000, Math.round(val / 50_000) * 50_000);
}

function computeOfferSalaryCr(
  team: Team,
  perception: number,
  isContractBreaker: boolean,
  isExtension: boolean,
): number {
  const tierFactor =
    team.finances.marketTier === 'Large'
      ? 1.28
      : team.finances.marketTier === 'Mid'
        ? 1.05
        : 0.88;
  // Base scales smoothly from 850K CR (perception 8) up to ~3.6M CR (perception 95)
  const baseCr = 800_000 + Math.pow(clampNum(perception, 0, 100) / 100, 1.15) * 2_850_000;
  const breakerDiscount = isContractBreaker && !isExtension ? 0.92 : 1.0;
  const extBonus = isExtension ? 1.06 : 1.0;
  const jitter = 0.94 + Math.random() * 0.14;
  const raw = baseCr * tierFactor * breakerDiscount * extBonus * jitter;
  return roundSalaryCrTo50K(clampNum(raw, 800_000, 4_500_000));
}

function buildOfferFromTeam(
  team: Team,
  perception: number,
  isContractBreaker: boolean,
  seasonYear: number,
  isExtension: boolean,
): GMRivalOffer {
  const years =
    perception >= 65
      ? 4 + Math.floor(Math.random() * 2) // 4..5
      : 3 + Math.floor(Math.random() * 3); // 3..5
  const offeredSalary = computeOfferSalaryCr(
    team,
    perception,
    isContractBreaker,
    isExtension,
  );
  return {
    id: `gm_offer_${seasonYear}_${team.id}${isExtension ? '_ext' : ''}`,
    teamId: team.id,
    teamName: `${team.city} ${team.mascot}`,
    teamAbbr: team.code,
    league: team.league,
    division: team.division,
    primaryColor: team.primaryColor,
    lastWins: team.wins,
    lastLosses: team.losses,
    teamOverall: team.teamOverall,
    salaryBudgetM: team.finances.salaryBudget,
    payrollM: getTeamPayroll(team),
    stadiumCapacity: getBallparkCapacity(team.ballparkState),
    offeredSalary,
    years,
    expectation: pickOfferExpectation(team, isExtension),
    isCurrentClubExtension: isExtension,
  };
}

// ============================================================================
// END-OF-SEASON GM PERCEPTION PROGRESSION & RIVAL CONTRACT OFFERS
// ============================================================================

export function processEndOfSeasonGMCareer(state: SeasonState): void {
  if (!state.gmProfile) {
    hydrateSeasonGMProfile(state);
  }
  const gm = state.gmProfile!;
  if (gm.offseasonEvaluatedYear === state.year) return;
  gm.offseasonEvaluatedYear = state.year;
  gm.offseasonDecisionMadeForYear = null;

  const userTeam = state.teams[state.userTeamId];
  if (!userTeam) return;

  const archivedEntry = state.seasonHistory?.find((h) => h.year === state.year);
  const wins = userTeam.wins;
  const losses = userTeam.losses;
  const games = wins + losses;
  const pct =
    games > 0 ? (wins / games).toFixed(3).replace(/^0/, '') : '.000';

  const champId =
    archivedEntry?.champion.teamId ?? state.postseason?.championTeamId ?? null;
  const wonChampionship = champId === userTeam.id;
  const madePlayoffs = Boolean(
    wonChampionship || state.postseason?.userQualified,
  );
  const wonDivision = (archivedEntry?.userFinish.divisionRank ?? 9) === 1;
  const wonPennant = Boolean(
    wonChampionship ||
      archivedEntry?.runnerUp.teamId === userTeam.id ||
      state.postseason?.series.some(
        (s) => s.round === 'LCS' && s.winnerId === userTeam.id,
      ),
  );
  const playoffFinish =
    archivedEntry?.userFinish.playoffFinishLabel ??
    (wonChampionship
      ? 'PLB Champion'
      : madePlayoffs
        ? 'Postseason Appearance'
        : 'Missed Playoffs');

  // Previous season with the same club for genuine winning-turnaround tracking
  const prevSeason = gm.careerSeasons[0];
  const prevSameClubWins =
    prevSeason && prevSeason.teamId === userTeam.id ? prevSeason.wins : null;
  const endDateStr = getActiveDateStrSafe(state);

  // 1. Heavy End-of-Season W-L Finish Evaluation (ZERO free upward drift on losing/tanking finishes!)
  const curScore = gm.perception;
  if (wins >= 100) {
    applyGMPerceptionDelta(state, {
      rawDelta: 8,
      category: 'SEASON_FINISH',
      badgeLabel: 'W-L RECORD',
      reason: `${userTeam.code} ${wins}–${losses} (${pct}) — 100-win juggernaut regular season`,
      dateStr: endDateStr,
    });
  } else if (wins >= 92) {
    applyGMPerceptionDelta(state, {
      rawDelta: 6,
      category: 'SEASON_FINISH',
      badgeLabel: 'W-L RECORD',
      reason: `${userTeam.code} ${wins}–${losses} (${pct}) — 92+ win powerhouse campaign`,
      dateStr: endDateStr,
    });
  } else if (wins >= 85) {
    applyGMPerceptionDelta(state, {
      rawDelta: 4,
      category: 'SEASON_FINISH',
      badgeLabel: 'W-L RECORD',
      reason: `${userTeam.code} ${wins}–${losses} (${pct}) — Strong 85+ win season`,
      dateStr: endDateStr,
    });
  } else if (wins >= 81) {
    applyGMPerceptionDelta(state, {
      rawDelta: 2,
      category: 'SEASON_FINISH',
      badgeLabel: 'W-L RECORD',
      reason: `${userTeam.code} ${wins}–${losses} (${pct}) — Winning .500+ season finish`,
      dateStr: endDateStr,
      logZero: true,
    });
  } else if (wins >= 73) {
    const subPenalty = curScore >= 61 ? -3 : curScore >= 36 ? -2 : 0;
    const res = applyGMPerceptionDelta(state, {
      rawDelta: subPenalty,
      category: 'SEASON_FINISH',
      badgeLabel: 'W-L RECORD',
      reason:
        subPenalty < 0
          ? `${userTeam.code} ${wins}–${losses} (${pct}) — Sub-.500 finish drags down upper-tier reputation`
          : `${userTeam.code} ${wins}–${losses} (${pct}) — Sub-.500 finish stalls reputation growth`,
      dateStr: endDateStr,
      logZero: true,
      bypassAntiInflation: true,
    });
    if (subPenalty === 0 && gm.perceptionLog[0]) {
      gm.perceptionLog[0].stalled = true;
    }
    void res;
  } else if (wins >= 63) {
    const lossPenalty = curScore >= 36 ? -4 : -3;
    applyGMPerceptionDelta(state, {
      rawDelta: lossPenalty,
      category: 'SEASON_FINISH',
      badgeLabel: 'W-L RECORD',
      reason: `${userTeam.code} ${wins}–${losses} (${pct}) — 90+ loss finish hurts league perception`,
      dateStr: endDateStr,
      logZero: true,
      bypassAntiInflation: true,
    });
  } else {
    const tankPenalty = curScore >= 36 ? -6 : -5;
    applyGMPerceptionDelta(state, {
      rawDelta: tankPenalty,
      category: 'SEASON_FINISH',
      badgeLabel: 'W-L RECORD',
      reason: `${userTeam.code} ${wins}–${losses} (${pct}) — 100+ loss cellar finish severely hurts reputation`,
      dateStr: endDateStr,
      logZero: true,
      bypassAntiInflation: true,
    });
  }

  // Genuine turnaround bonus ONLY when winning 78+ games with a +12 win leap
  if (prevSameClubWins !== null && wins - prevSameClubWins >= 12 && wins >= 78) {
    applyGMPerceptionDelta(state, {
      rawDelta: 2,
      category: 'SEASON_FINISH',
      badgeLabel: 'W-L RECORD',
      reason: `+${wins - prevSameClubWins} win turnaround (${prevSameClubWins} → ${wins} W)`,
      dateStr: endDateStr,
    });
  }

  // 2. Postseason & Championship accolades
  if (wonDivision) {
    applyGMPerceptionDelta(state, {
      rawDelta: 5,
      category: 'POSTSEASON',
      badgeLabel: 'POSTSEASON',
      reason: `Clinched ${userTeam.league} ${userTeam.division} Division Title & Playoff Berth`,
      dateStr: endDateStr,
    });
  } else if (madePlayoffs) {
    applyGMPerceptionDelta(state, {
      rawDelta: 3,
      category: 'POSTSEASON',
      badgeLabel: 'POSTSEASON',
      reason: `Led ${userTeam.code} to a ${state.year} Wild Card Playoff Berth`,
      dateStr: endDateStr,
    });
  }
  if (wonChampionship) {
    applyGMPerceptionDelta(state, {
      rawDelta: 8,
      category: 'POSTSEASON',
      badgeLabel: 'POSTSEASON',
      reason: `Won the ${state.year} PLB Championship Series!`,
      dateStr: endDateStr,
    });
  } else if (wonPennant && !madePlayoffs) {
    // Safety fallback if pennant flag ever set independently
    applyGMPerceptionDelta(state, {
      rawDelta: 4,
      category: 'POSTSEASON',
      badgeLabel: 'POSTSEASON',
      reason: `Won ${userTeam.league} League Pennant`,
      dateStr: endDateStr,
    });
  }

  // 3. Contract progress & Loyalty Bonus when fulfilling full contract
  const yearInContract =
    gm.contract.yearsTotal - Math.max(1, gm.contract.yearsRemaining) + 1;
  const contractYearLabel = `Yr ${clampNum(yearInContract, 1, gm.contract.yearsTotal)} / ${gm.contract.yearsTotal}`;
  const salaryEarned = gm.contract.salary;
  gm.careerEarningsCr += salaryEarned;

  gm.contract.yearsRemaining = Math.max(0, gm.contract.yearsRemaining - 1);
  if (gm.contract.yearsRemaining === 0) {
    gm.contractsCompleted += 1;
    gm.loyaltyBonusAwardedYear = state.year;
    applyGMPerceptionDelta(state, {
      rawDelta: LOYALTY_COMPLETION_BONUS,
      category: 'CONTRACT',
      badgeLabel: 'LOYALTY',
      reason: `Completed full ${gm.contract.yearsTotal}-year ${userTeam.code} contract — Loyalty Bonus`,
      dateStr: endDateStr,
    });
  }

  const totalSeasonDelta = gm.seasonPerceptionDelta ?? 0;

  // 5. Archive completed season into GM Career Seasons table
  const seasonRec: GMSeasonRecord = {
    year: state.year,
    teamId: userTeam.id,
    teamName: `${userTeam.city} ${userTeam.mascot}`,
    teamAbbr: userTeam.code,
    primaryColor: userTeam.primaryColor,
    wins,
    losses,
    pct,
    playoffFinish,
    madePlayoffs,
    wonDivision,
    wonChampionship,
    contractYearLabel,
    salaryEarned,
    perceptionDelta: totalSeasonDelta,
  };
  gm.careerSeasons = [
    seasonRec,
    ...gm.careerSeasons.filter((r) => r.year !== state.year),
  ];

  // 6. Evaluate Low-Perception Zero-Offer Threshold (< 25/100) & Club Retention
  // STRICT RULE: Finishing Year 1 with current club (tenureYears <= 1) ALWAYS guarantees
  // Year 2 retention (no Year 1 firing, no unemployment / forced interim deal).
  const tenureYears = getGMClubTenureYears(state);
  const isYearOneWithClub = tenureYears <= 1;

  // Enforce Year 1 non-zero floor one final time before offer evaluation
  if (
    isYearOneWithClub &&
    !gm.isContractBreaker &&
    gm.perception < YEAR_ONE_PERCEPTION_FLOOR
  ) {
    gm.perception = YEAR_ONE_PERCEPTION_FLOOR;
  }

  const lowPerception = gm.perception < LOW_PERCEPTION_NO_OFFERS_THRESHOLD;
  gm.lowPerceptionNoOffers = lowPerception;
  gm.lowPerceptionReason = lowPerception
    ? `League owners unanimously passed on extending competing offers due to your very low GM Perception rating (${gm.perception}/100, below ${LOW_PERCEPTION_NO_OFFERS_THRESHOLD}/100).`
    : null;

  const ownerPatience = state.pulse?.ownerApproval ?? 50;
  // Ownership non-retention / firing is strictly restricted to Year 2+ (tenureYears >= 2)
  const firedMidContract =
    !isYearOneWithClub &&
    gm.contract.yearsRemaining > 0 &&
    lowPerception &&
    ownerPatience <= 15 &&
    wins < 58;
  const declinedRenewal =
    !isYearOneWithClub &&
    gm.contract.yearsRemaining === 0 &&
    lowPerception &&
    ownerPatience < 25 &&
    wins < 65;

  gm.firedOrNotRenewed = firedMidContract || declinedRenewal;
  gm.retainedByCurrentClub = !gm.firedOrNotRenewed;
  gm.isYearOneGraceRetention = isYearOneWithClub && !gm.firedOrNotRenewed;

  if (gm.firedOrNotRenewed) {
    gm.timesFired = (gm.timesFired ?? 0) + 1;
  }
  if (firedMidContract) {
    gm.contract.yearsRemaining = 0;
  }

  // Generate Current Club Extension (when contract expires and club retains GM)
  gm.pendingCurrentClubExtension =
    gm.contract.yearsRemaining === 0 && !gm.firedOrNotRenewed
      ? buildOfferFromTeam(
          userTeam,
          gm.perception,
          gm.isContractBreaker,
          state.year,
          true,
        )
      : null;

  gm.pendingOffseasonOffers = generateOffseasonGMOffers(
    state,
    gm,
    wins,
    madePlayoffs,
  );

  // Unemployment / Limited Options safety valve (zero soft-locks, Year 2+ ONLY):
  // If fired or not renewed AND 0 rival offers exist, generate a 1-year 500K CR/yr
  // "Last-Chance / Interim" prove-it offer at the lowest-ranked rebuilding club.
  gm.pendingInterimOffer =
    gm.firedOrNotRenewed && gm.pendingOffseasonOffers.length === 0
      ? buildInterimLastChanceOffer(state, state.year)
      : null;

  // Post a crisp Inbox headline about offseason GM offers & perception update
  if (state.pulse) {
    const tierName = getPerceptionTier(gm.perception);
    const offerCount = gm.pendingOffseasonOffers.length;
    const loyaltyClause =
      gm.contract.yearsRemaining === 0 && !gm.firedOrNotRenewed
        ? ` Contract fulfilled (+${LOYALTY_COMPLETION_BONUS} Loyalty Bonus)!`
        : '';
    const offersClause = lowPerception
      ? gm.firedOrNotRenewed
        ? ` ${userTeam.code} declined to retain you and 0 rival clubs extended offers due to low GM Perception (${gm.perception}/100 < ${LOW_PERCEPTION_NO_OFFERS_THRESHOLD}/100).`
        : gm.isYearOneGraceRetention
          ? ` Retained for Year 2 by ${userTeam.code} ownership; 0 rival offers received due to low GM Perception (${gm.perception}/100 < ${LOW_PERCEPTION_NO_OFFERS_THRESHOLD}/100).`
          : ` 0 rival offers received due to very low GM Perception (${gm.perception}/100 < ${LOW_PERCEPTION_NO_OFFERS_THRESHOLD}/100) — remain with ${userTeam.code} to rebuild your standing.`
      : gm.isYearOneGraceRetention
        ? ` Retained for Year 2 by ${userTeam.code} ownership; ${offerCount} rival ${offerCount === 1 ? 'club has' : 'clubs have'} submitted GM contract offers.`
        : ` ${offerCount} rival ${offerCount === 1 ? 'club has' : 'clubs have'} submitted GM contract offers.`;
    applyPulseDelta(state, {
      category: 'GM',
      summary: `GM Career Update: League Perception ${gm.perception}/100 (${tierName}, ${totalSeasonDelta >= 0 ? '+' : ''}${totalSeasonDelta} this season).${loyaltyClause}${offersClause}`,
    });
  }
}

export function buildInterimLastChanceOffer(
  state: SeasonState,
  seasonYear: number,
): GMRivalOffer | null {
  const rivalClubs = Object.values(state.teams).filter(
    (t) => t.id !== state.userTeamId,
  );
  const pool =
    rivalClubs.length > 0 ? rivalClubs : Object.values(state.teams);
  if (pool.length === 0) return null;

  const lowestRanked = [...pool].sort(
    (a, b) =>
      a.wins - b.wins ||
      a.teamOverall - b.teamOverall ||
      a.finances.salaryBudget - b.finances.salaryBudget,
  )[0];

  return {
    id: `gm_offer_${seasonYear}_${lowestRanked.id}_interim`,
    teamId: lowestRanked.id,
    teamName: `${lowestRanked.city} ${lowestRanked.mascot}`,
    teamAbbr: lowestRanked.code,
    league: lowestRanked.league,
    division: lowestRanked.division,
    primaryColor: lowestRanked.primaryColor,
    lastWins: lowestRanked.wins,
    lastLosses: lowestRanked.losses,
    teamOverall: lowestRanked.teamOverall,
    salaryBudgetM: lowestRanked.finances.salaryBudget,
    payrollM: getTeamPayroll(lowestRanked),
    stadiumCapacity: getBallparkCapacity(lowestRanked.ballparkState),
    offeredSalary: INTERIM_GM_SALARY_CR,
    years: 1,
    expectation:
      '1-Year Interim Prove-It Deal: Stabilize the rebuild and earn back league respect',
    isCurrentClubExtension: false,
    isInterimLastChance: true,
  };
}

export function generateOffseasonGMOffers(
  state: SeasonState,
  gm: GMProfile,
  userWins: number,
  madePlayoffs: boolean,
): GMRivalOffer[] {
  // Very low GM Perception (< 25/100): rival owners unanimously pass -> 0 competing offers
  if (gm.perception < LOW_PERCEPTION_NO_OFFERS_THRESHOLD) {
    return [];
  }

  const candidates = Object.values(state.teams).filter(
    (t) => t.id !== state.userTeamId,
  );
  if (candidates.length === 0) return [];

  // Determine offer count (1..3) scaled by perception & season performance
  let targetCount = 1;
  if (
    gm.perception >= 45 ||
    madePlayoffs ||
    userWins >= 84 ||
    gm.contract.yearsRemaining === 0
  ) {
    targetCount = 3;
  } else if (gm.perception >= 18 || userWins >= 70 || Math.random() < 0.65) {
    targetCount = 2;
  } else {
    targetCount = Math.random() < 0.55 ? 2 : 1;
  }

  // Score candidate clubs so higher perception attracts contenders & larger budgets,
  // while early rebuilds receive realistic rebuilding & mid-tier opportunities
  const scored = candidates.map((t) => {
    const budgetNorm = (t.finances.salaryBudget - 95) / 115; // 0..1
    const winsNorm = clampNum((t.wins - 55) / 50, 0, 1); // 0..1
    let affinity = 0;

    if (gm.perception >= 61) {
      // Mastermind/Legend: big-budget & playoff contenders aggressively recruit you
      affinity = budgetNorm * 0.5 + winsNorm * 0.35 + Math.random() * 0.45;
    } else if (gm.perception >= 36) {
      // Respected: strong mix of mid-to-large market teams & hungry contenders
      affinity = budgetNorm * 0.3 + (1 - Math.abs(winsNorm - 0.55)) * 0.4 + Math.random() * 0.5;
    } else {
      // Unknown/Unproven: primarily rebuilding or mid-tier clubs looking for fresh leadership
      const needsGmBoost = t.wins <= 78 ? 0.45 : 0.12;
      const smallMidBoost = t.finances.marketTier !== 'Large' ? 0.3 : 0.1;
      affinity = needsGmBoost + smallMidBoost + Math.random() * 0.45;
    }

    // Contract Breakers see contenders slightly more hesitant unless perception is elite
    if (gm.isContractBreaker && t.wins >= 88 && gm.perception < 75) {
      affinity -= 0.25;
    }

    return {team: t, score: affinity};
  });

  scored.sort((a, b) => b.score - a.score);

  // Pick diverse clubs (avoid picking all from identical tier when possible)
  const chosen: Team[] = [];
  for (const item of scored) {
    if (chosen.length >= targetCount) break;
    chosen.push(item.team);
  }

  return chosen.map((t) =>
    buildOfferFromTeam(t, gm.perception, gm.isContractBreaker, state.year, false),
  );
}

// ============================================================================
// OFF-SEASON CONTRACT DECISION ACTIONS (HONOR, RE-SIGN, OR ACCEPT RIVAL OFFER)
// ============================================================================

export function honorCurrentGMContract(state: SeasonState): {
  ok: boolean;
  message: string;
} {
  if (!state.gmProfile) hydrateSeasonGMProfile(state);
  const gm = state.gmProfile!;
  const team = state.teams[state.userTeamId];
  gm.pendingOffseasonOffers = [];
  gm.pendingInterimOffer = null;
  gm.lowPerceptionNoOffers = false;
  gm.lowPerceptionReason = null;
  gm.firedOrNotRenewed = false;
  gm.retainedByCurrentClub = true;
  gm.isYearOneGraceRetention = false;
  gm.offseasonDecisionMadeForYear = state.year;

  const msg = team
    ? `Honored GM contract with ${team.city} ${team.mascot} (${gm.contract.yearsRemaining} ${gm.contract.yearsRemaining === 1 ? 'yr' : 'yrs'} remaining).`
    : 'Honored current GM contract.';

  if (state.pulse) {
    applyPulseDelta(state, {
      owner: 2,
      category: 'GM',
      summary: msg,
    });
  }
  state.lastSimSummary = msg;
  return {ok: true, message: msg};
}

export function acceptGMContractOffer(
  state: SeasonState,
  offerId: string,
): {
  ok: boolean;
  brokeContract: boolean;
  switchedClub: boolean;
  newTeamId: string;
  message: string;
} {
  if (!state.gmProfile) hydrateSeasonGMProfile(state);
  const gm = state.gmProfile!;

  const allOffers: GMRivalOffer[] = [
    ...(gm.pendingCurrentClubExtension ? [gm.pendingCurrentClubExtension] : []),
    ...(gm.pendingOffseasonOffers ?? []),
    ...(gm.pendingInterimOffer ? [gm.pendingInterimOffer] : []),
  ];
  const offer = allOffers.find((o) => o.id === offerId);
  if (!offer) {
    return {
      ok: false,
      brokeContract: false,
      switchedClub: false,
      newTeamId: state.userTeamId,
      message: 'Contract offer is no longer available.',
    };
  }

  const targetTeam = state.teams[offer.teamId];
  if (!targetTeam) {
    return {
      ok: false,
      brokeContract: false,
      switchedClub: false,
      newTeamId: state.userTeamId,
      message: 'Target club could not be found.',
    };
  }

  const prevTeam = state.teams[state.userTeamId];
  const isSameClub = offer.teamId === state.userTeamId || Boolean(offer.isCurrentClubExtension);
  const isInterim = Boolean(offer.isInterimLastChance);
  const brokeContract =
    !isSameClub && !isInterim && !gm.firedOrNotRenewed && gm.contract.yearsRemaining > 0;

  if (brokeContract) {
    gm.isContractBreaker = true;
    gm.contractBreakerCount += 1;
    applyGMPerceptionDelta(state, {
      rawDelta: -CONTRACT_BREAKER_PERCEPTION_PENALTY,
      category: 'CONTRACT',
      badgeLabel: 'BREAKER',
      reason: `Broke ${prevTeam?.code ?? 'club'} contract early to sign with ${targetTeam.city} ${targetTeam.mascot} — Contract Breaker penalty`,
      logZero: true,
      bypassAntiInflation: true,
    });
  }

  // Update GM Contract cleanly for next season
  const nextStartYear = state.year + 1;
  const newContract: GMContract = {
    teamId: targetTeam.id,
    salary: offer.offeredSalary,
    yearsTotal: offer.years,
    yearsRemaining: offer.years,
    startYear: nextStartYear,
    expectation: offer.expectation,
  };
  gm.contract = newContract;
  gm.pendingOffseasonOffers = [];
  gm.pendingCurrentClubExtension = null;
  gm.pendingInterimOffer = null;
  gm.lowPerceptionNoOffers = false;
  gm.lowPerceptionReason = null;
  gm.firedOrNotRenewed = false;
  gm.retainedByCurrentClub = true;
  gm.isYearOneGraceRetention = false;
  gm.offseasonDecisionMadeForYear = state.year;

  let summary: string;

  if (!isSameClub) {
    // Seamlessly transfer franchise control to the rival club
    state.userTeamId = targetTeam.id;
    syncTeamDefensiveAssignments(targetTeam);

    // Ensure new club's pulse & owner mandate reflect the takeover cleanly
    if (state.pulse) {
      state.pulse.ownerMandate = offer.expectation;
      state.pulse.fanApproval = brokeContract ? 54 : 66;
      state.pulse.teamMorale = brokeContract ? 58 : 68;
      state.pulse.ownerApproval = brokeContract ? 55 : 72;
      state.pulse.fanTrend = 0;
      state.pulse.moraleTrend = 0;
      state.pulse.ownerTrend = 0;
    }

    summary = brokeContract
      ? `BREAKING NEWS: GM breaks ${prevTeam ? `${prevTeam.city} ${prevTeam.mascot}` : 'prior'} contract early to join ${targetTeam.city} ${targetTeam.mascot} (${offer.years} yrs, ${formatGmSalaryCr(offer.offeredSalary, true)})! -${CONTRACT_BREAKER_PERCEPTION_PENALTY} League Perception ("Contract Breaker").`
      : isInterim
        ? `INTERIM PROVE-IT DEAL: ${targetTeam.city} ${targetTeam.mascot} hire GM on a 1-year last-chance deal (${formatGmSalaryCr(offer.offeredSalary, true)}) to rebuild both club and executive reputation.`
        : `FREE-AGENT HIRE: ${targetTeam.city} ${targetTeam.mascot} sign GM to a ${offer.years}-year deal (${formatGmSalaryCr(offer.offeredSalary, true)}) with zero loyalty penalty!`;
  } else {
    if (state.pulse) {
      state.pulse.ownerMandate = offer.expectation;
    }
    summary = `RE-SIGNED: Agreed to a ${offer.years}-year extension with ${targetTeam.city} ${targetTeam.mascot} at ${formatGmSalaryCr(offer.offeredSalary, true)}!`;
  }

  if (state.pulse) {
    applyPulseDelta(state, {
      category: 'GM',
      summary,
    });
  }
  state.lastSimSummary = summary;

  return {
    ok: true,
    brokeContract,
    switchedClub: !isSameClub,
    newTeamId: targetTeam.id,
    message: summary,
  };
}

// ============================================================================
// CAREER SUMMARY STATS HELPER (LIVE CURRENT SEASON + COMPLETED SEASONS)
// ============================================================================

export interface GMCareerTotals {
  wins: number;
  losses: number;
  pct: string;
  seasonsManaged: number;
  playoffAppearances: number;
  championships: number;
  careerEarningsCr: number;
  currentSeasonIncluded: boolean;
}

export function computeGMCareerTotals(state: SeasonState): GMCareerTotals {
  const gm = state.gmProfile;
  const userTeam = state.teams[state.userTeamId];
  const archived = gm?.careerSeasons ?? [];
  const currentAlreadyArchived = archived.some((s) => s.year === state.year);

  let wins = archived.reduce((acc, s) => acc + s.wins, 0);
  let losses = archived.reduce((acc, s) => acc + s.losses, 0);
  const playoffAppearances = archived.filter((s) => s.madePlayoffs).length;
  const championships = archived.filter((s) => s.wonChampionship).length;

  let seasonsManaged = archived.length;
  let currentSeasonIncluded = false;
  if (!currentAlreadyArchived && userTeam) {
    wins += userTeam.wins;
    losses += userTeam.losses;
    seasonsManaged += 1;
    currentSeasonIncluded = true;
  }

  const totalGames = wins + losses;
  const pct =
    totalGames > 0 ? (wins / totalGames).toFixed(3).replace(/^0/, '') : '.000';

  const earningsCr =
    (gm?.careerEarningsCr ?? 0) +
    (!currentAlreadyArchived && gm?.contract ? 0 : 0);

  return {
    wins,
    losses,
    pct,
    seasonsManaged,
    playoffAppearances,
    championships,
    careerEarningsCr: round1(earningsCr),
    currentSeasonIncluded,
  };
}
