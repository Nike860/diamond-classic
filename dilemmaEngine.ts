import type {
  DilemmaCategory,
  DilemmaDeltaPill,
  DilemmaEvent,
  DilemmaState,
  DilemmaStyleCounters,
  DilemmaStyleKey,
  GMReputationTitle,
  PendingFollowUp,
  Player,
  ResolvedDilemma,
  SeasonState,
  Team,
} from './baseballTypes';
import {
  ALL_STAR_DAY_INDEX,
  THEME,
  TRADE_DEADLINE_DAY_INDEX,
} from './constants';
import {isTradeWindowOpen} from './tradeEngine';
import {syncTeamDefensiveAssignments} from './defenseEngine';
import {applyGMPerceptionDelta} from './gmCareerEngine';
import {
  appendPlayerContractExtension,
  applyPulseDelta,
  clampNum,
  formatCreditsM,
  formatSalaryM,
  getPlayerContractYearsRemaining,
  getTeamPayroll,
  getTeamPayrollForOffset,
  round1,
  round2,
} from './franchiseEngine';
import {
  getStaffByRole,
  isPlayerInjured,
  recalcPlayerOverall,
  replaceStaffMemberMidSeason,
  STAFF_ROLE_META,
} from './staffEngine';
import type {StaffMember, StaffRole} from './baseballTypes';
import {
  applyPlayerFanSentimentDelta,
  applyStaffFanSentimentDelta,
  applyStaffMoraleDeltaValue,
  buildStaffFanPulse,
  computeTeamUnitMetrics,
  getFanSentimentTier,
  getSafeFanSentiment,
  getSafeStaffFanSentiment,
  getStaffFanSentimentTier,
  isFanFavoritePlayer,
} from './utils/fanSentiment';
import {getPitcherMovement} from './utils/pitcherRatings';

const MAX_DILEMMA_HISTORY = 15;

function randBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getActiveDateStr(state: SeasonState): string {
  return (
    state.calendarDays[state.currentDayIndex]?.dateStr ??
    state.calendarDays[state.calendarDays.length - 1]?.dateStr ??
    `${state.year}-04-01`
  );
}

function formatAvgShort(h: number, ab: number): string {
  if (ab <= 0) return '.000';
  const val = h / ab;
  if (val >= 1) return '1.000';
  return val.toFixed(3).replace(/^0/, '');
}

function formatEraShort(er: number, outs: number): string {
  if (outs <= 0) return '0.00';
  return ((er * 27) / outs).toFixed(2);
}

function recalcTeamRatingsLite(team: Team): void {
  syncTeamDefensiveAssignments(team);
  const starters = team.roster.filter((p) => p.lineupSlot !== null);
  const pitchers = team.roster.filter(
    (p) => p.role === 'SP' || p.role === 'RP' || p.role === 'CL',
  );
  const avg = (arr: number[]) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 50;
  team.teamContact = avg(starters.map((p) => p.contact));
  team.teamPower = avg(starters.map((p) => p.power));
  team.teamSpeed = avg(starters.map((p) => p.speed));
  team.teamPitching = avg(pitchers.map((p) => p.overall));
  team.teamOverall = Math.round(
    team.teamContact * 0.22 +
      team.teamPower * 0.22 +
      team.teamSpeed * 0.08 +
      (team.teamDefense ?? 65) * 0.12 +
      team.teamPitching * 0.36,
  );
}

// ============================================================================
// GM REPUTATION STYLE CALCULATION & BADGE METADATA
// ============================================================================

export function computeGMReputationTitle(
  counters: DilemmaStyleCounters,
): GMReputationTitle {
  const entries: Array<{key: DilemmaStyleKey; val: number; title: GMReputationTitle}> =
    [
      {key: 'playerFriendly', val: counters.playerFriendly, title: "Player's GM"},
      {key: 'ruthless', val: counters.ruthless, title: 'Ruthless Businessman'},
      {key: 'fanPleaser', val: counters.fanPleaser, title: 'Fan Favorite'},
      {key: 'ownerAligned', val: counters.ownerAligned, title: "Owner's Loyalist"},
    ];
  entries.sort((a, b) => b.val - a.val);
  const top = entries[0];
  const second = entries[1];
  if (!top || top.val < 2) return 'Balanced Architect';
  if (second && top.val === second.val) return 'Balanced Architect';
  return top.title;
}

export interface GMReputationBadgeSpec {
  title: GMReputationTitle;
  shortTag: string;
  color: string;
  bg: string;
  border: string;
  tagline: string;
}

export function getGMReputationBadgeSpec(
  title: GMReputationTitle | undefined,
): GMReputationBadgeSpec {
  switch (title) {
    case "Player's GM":
      return {
        title: "Player's GM",
        shortTag: "PLAYER'S GM",
        color: '#34D399',
        bg: THEME.emeraldSoft,
        border: THEME.emeraldBorder,
        tagline: 'Clubhouse loyalty and player-first leadership.',
      };
    case 'Ruthless Businessman':
      return {
        title: 'Ruthless Businessman',
        shortTag: 'RUTHLESS BUSINESSMAN',
        color: '#F87171',
        bg: THEME.crimsonSoft,
        border: THEME.crimsonBorder,
        tagline: 'Cold-eyed asset management and bottom-line leverage.',
      };
    case 'Fan Favorite':
      return {
        title: 'Fan Favorite',
        shortTag: 'FAN FAVORITE',
        color: '#38BDF8',
        bg: THEME.infoBg,
        border: THEME.infoBorder,
        tagline: 'Showtime moves that pack the ballpark and win the press.',
      };
    case "Owner's Loyalist":
      return {
        title: "Owner's Loyalist",
        shortTag: "OWNER'S LOYALIST",
        color: '#F59E0B',
        bg: THEME.goldSoft,
        border: THEME.goldBorder,
        tagline: 'Boardroom discipline and strict payroll stewardship.',
      };
    case 'Balanced Architect':
    default:
      return {
        title: 'Balanced Architect',
        shortTag: 'BALANCED ARCHITECT',
        color: '#CBD5E1',
        bg: 'rgba(148, 163, 184, 0.14)',
        border: 'rgba(148, 163, 184, 0.34)',
        tagline: 'Measured front-office pragmatism across all stakeholders.',
      };
  }
}

export function getDilemmaCategoryBadgeStyle(category: DilemmaCategory): {
  color: string;
  bg: string;
  border: string;
} {
  switch (category) {
    case 'CLUBHOUSE':
      return {
        color: '#34D399',
        bg: THEME.emeraldSoft,
        border: THEME.emeraldBorder,
      };
    case 'OWNER':
      return {
        color: '#F59E0B',
        bg: THEME.goldSoft,
        border: THEME.goldBorder,
      };
    case 'MEDIA':
      return {
        color: '#38BDF8',
        bg: THEME.infoBg,
        border: THEME.infoBorder,
      };
    case 'MEDICAL':
      return {
        color: '#F87171',
        bg: THEME.crimsonSoft,
        border: THEME.crimsonBorder,
      };
    case 'SCOUTING':
      return {
        color: '#C084FC',
        bg: 'rgba(192, 132, 252, 0.14)',
        border: 'rgba(192, 132, 252, 0.38)',
      };
    case 'FOLLOW_UP':
    default:
      return {
        color: '#FDE047',
        bg: 'rgba(250, 204, 21, 0.16)',
        border: 'rgba(250, 204, 21, 0.44)',
      };
  }
}

// ============================================================================
// INITIAL STATE & NON-DESTRUCTIVE HYDRATION / SEASON ROLLOVER
// ============================================================================

export function createInitialDilemmaState(): DilemmaState {
  return {
    gamesSinceLastDilemma: 0,
    nextDilemmaGap: randBetween(10, 15),
    lastDilemmaDayIndex: -10,
    lastTemplateKey: null,
    activeDilemma: null,
    lastResolution: null,
    pendingFollowUps: [],
    history: [],
    styleCounters: {
      playerFriendly: 0,
      ruthless: 0,
      fanPleaser: 0,
      ownerAligned: 0,
    },
    reputationTitle: 'Balanced Architect',
    triggeredMilestones: {},
  };
}

export function hydrateSeasonDilemmaState(state: SeasonState): SeasonState {
  if (!state.dilemmaState) {
    state.dilemmaState = createInitialDilemmaState();
    return state;
  }
  const ds = state.dilemmaState;
  if (typeof ds.gamesSinceLastDilemma !== 'number' || !Number.isFinite(ds.gamesSinceLastDilemma)) {
    ds.gamesSinceLastDilemma = 0;
  }
  if (typeof ds.nextDilemmaGap !== 'number' || ds.nextDilemmaGap < 10 || ds.nextDilemmaGap > 15) {
    ds.nextDilemmaGap = randBetween(10, 15);
  }
  if (typeof ds.lastDilemmaDayIndex !== 'number' || !Number.isFinite(ds.lastDilemmaDayIndex)) {
    ds.lastDilemmaDayIndex = -10;
  }
  if (ds.lastTemplateKey === undefined) ds.lastTemplateKey = null;
  if (ds.activeDilemma === undefined) ds.activeDilemma = null;
  if (ds.lastResolution === undefined) ds.lastResolution = null;
  if (!Array.isArray(ds.pendingFollowUps)) ds.pendingFollowUps = [];
  if (!Array.isArray(ds.history)) ds.history = [];
  if (ds.history.length > MAX_DILEMMA_HISTORY) {
    ds.history = ds.history.slice(0, MAX_DILEMMA_HISTORY);
  }
  if (!ds.styleCounters || typeof ds.styleCounters !== 'object') {
    ds.styleCounters = {
      playerFriendly: 0,
      ruthless: 0,
      fanPleaser: 0,
      ownerAligned: 0,
    };
  }
  ds.reputationTitle = computeGMReputationTitle(ds.styleCounters);
  if (!ds.triggeredMilestones || typeof ds.triggeredMilestones !== 'object') {
    ds.triggeredMilestones = {};
  }
  return state;
}

export function resetDilemmaStateForNewSeason(state: SeasonState): void {
  hydrateSeasonDilemmaState(state);
  const ds = state.dilemmaState!;
  ds.gamesSinceLastDilemma = 0;
  ds.nextDilemmaGap = randBetween(10, 15);
  ds.lastDilemmaDayIndex = -10;
  ds.activeDilemma = null;
  ds.lastResolution = null;
  ds.pendingFollowUps = [];
  ds.triggeredMilestones = {};
  // Keep ds.history, ds.styleCounters, and ds.reputationTitle intact across seasons!
}

// ============================================================================
// LIVE CONTEXT INSPECTION HELPERS
// ============================================================================

function getUserTeamGamesBehind(state: SeasonState): number {
  const userTeam = state.teams[state.userTeamId];
  if (!userTeam) return 0;
  const divTeams = Object.values(state.teams).filter(
    (t) => t.league === userTeam.league && t.division === userTeam.division,
  );
  const leader = [...divTeams].sort((a, b) => {
    const pctA = a.wins + a.losses > 0 ? a.wins / (a.wins + a.losses) : 0.5;
    const pctB = b.wins + b.losses > 0 ? b.wins / (b.wins + b.losses) : 0.5;
    return pctB - pctA || b.wins - a.wins;
  })[0];
  if (!leader || leader.id === userTeam.id) return 0;
  return Math.max(
    0,
    (leader.wins - userTeam.wins + (userTeam.losses - leader.losses)) / 2,
  );
}

function findRivalTeam(state: SeasonState): Team {
  const userTeam = state.teams[state.userTeamId];
  const divRivals = Object.values(state.teams).filter(
    (t) =>
      t.id !== state.userTeamId &&
      t.league === userTeam.league &&
      t.division === userTeam.division,
  );
  if (divRivals.length > 0) return pickRandom(divRivals);
  const others = Object.values(state.teams).filter(
    (t) => t.id !== state.userTeamId,
  );
  return others[0] ?? userTeam;
}

function findSlumpingStar(team: Team): Player | null {
  const candidates = team.roster
    .filter(
      (p) =>
        p.lineupSlot !== null &&
        !isPlayerInjured(p) &&
        p.batting.ab >= 35 &&
        p.batting.h / Math.max(1, p.batting.ab) < 0.225,
    )
    .sort((a, b) => b.overall - a.overall);
  return candidates[0] ?? null;
}

function findPlayingTimeRequester(team: Team): Player | null {
  // Prefer an underperforming / aging veteran or lower-sentiment player demanding starts over youth
  const agingOrUnpopular = team.roster
    .filter(
      (p) =>
        !isPlayerInjured(p) &&
        (p.role === 'BENCH' || p.role === 'RP' || p.age >= 30) &&
        (p.age >= 29 || getSafeFanSentiment(p) < 55),
    )
    .sort(
      (a, b) =>
        getSafeFanSentiment(a) - getSafeFanSentiment(b) ||
        b.age - a.age ||
        (b.contract?.salary ?? 0) - (a.contract?.salary ?? 0),
    );
  if (agingOrUnpopular.length > 0) return agingOrUnpopular[0];

  const healthyBench = team.roster
    .filter((p) => p.role === 'BENCH' && !isPlayerInjured(p))
    .sort((a, b) => getSafeFanSentiment(a) - getSafeFanSentiment(b) || b.age - a.age);
  if (healthyBench.length > 0) return healthyBench[0];

  const topMinor = (team.minorRoster ?? [])
    .filter((p) => !isPlayerInjured(p))
    .sort((a, b) => b.overall - a.overall || b.potential - a.potential);
  return topMinor[0] ?? null;
}

type PlayingTimeRoleBucket = 'SP' | 'RELIEVER' | 'HITTER';

type PlayingTimeCompetitorMatchKind =
  | 'YOUNG_SP'
  | 'OTHER_SP'
  | 'YOUNG_RP_ROTATION'
  | 'YOUNG_RELIEVER'
  | 'OTHER_RELIEVER'
  | 'SAME_POSITION'
  | 'SECONDARY_POSITION'
  | 'DH_LINEUP_BAT'
  | 'NONE';

interface PlayingTimeCompetitorMatch {
  competitor: Player | null;
  matchKind: PlayingTimeCompetitorMatchKind;
}

const HITTER_COMPATIBLE_POSITIONS: Partial<Record<Player['position'], Player['position'][]>> = {
  C: ['1B', 'DH'],
  '1B': ['DH', '3B', 'LF', 'RF', 'C'],
  '2B': ['SS', '3B', '1B'],
  '3B': ['SS', '2B', '1B', 'DH'],
  SS: ['2B', '3B'],
  LF: ['CF', 'RF', '1B', 'DH'],
  CF: ['LF', 'RF'],
  RF: ['CF', 'LF', '1B', 'DH'],
  DH: ['1B', 'LF', 'RF', '3B', 'C'],
};

function isPitcherRoleOrPos(p: Pick<Player, 'role' | 'position'>): boolean {
  return (
    p.role === 'SP' ||
    p.role === 'RP' ||
    p.role === 'CL' ||
    p.position === 'SP' ||
    p.position === 'RP' ||
    p.position === 'CL'
  );
}

function getPlayingTimeRoleBucket(
  p: Pick<Player, 'role' | 'position'>,
): PlayingTimeRoleBucket {
  if (p.role === 'SP' || p.position === 'SP') return 'SP';
  if (isPitcherRoleOrPos(p)) return 'RELIEVER';
  return 'HITTER';
}

function areCompatibleHitterPositions(
  posA: Player['position'],
  posB: Player['position'],
): boolean {
  if (posA === posB) return true;
  return Boolean(
    HITTER_COMPATIBLE_POSITIONS[posA]?.includes(posB) ||
      HITTER_COMPATIBLE_POSITIONS[posB]?.includes(posA),
  );
}

/**
 * Selects a strictly role-matched competing player from the organization's
 * PLB + Minor League rosters (excluding the demanding player).
 * NEVER pairs a pitcher against a position player or vice versa.
 */
function findPlayingTimeCompetitor(
  team: Team,
  demanding: Player,
): PlayingTimeCompetitorMatch {
  const bucket = getPlayingTimeRoleBucket(demanding);
  const orgPool = [...team.roster, ...(team.minorRoster ?? [])].filter(
    (p) => p.id !== demanding.id && !isPlayerInjured(p),
  );

  const sortYoungPriority = (a: Player, b: Player): number => {
    const aUnder26 = a.age <= 25 ? 1 : 0;
    const bUnder26 = b.age <= 25 ? 1 : 0;
    if (aUnder26 !== bUnder26) return bUnder26 - aUnder26;
    const aYounger = a.age < demanding.age ? 1 : 0;
    const bYounger = b.age < demanding.age ? 1 : 0;
    if (aYounger !== bYounger) return bYounger - aYounger;
    return (
      getSafeFanSentiment(b) - getSafeFanSentiment(a) ||
      b.potential - a.potential ||
      a.age - b.age
    );
  };

  if (bucket === 'SP') {
    const pitchers = orgPool.filter(isPitcherRoleOrPos);
    const sps = pitchers.filter(
      (p) => p.role === 'SP' || p.position === 'SP',
    );
    const youngerSps = sps
      .filter((p) => p.age <= 25 || p.age < demanding.age)
      .sort(sortYoungPriority);
    if (youngerSps[0]) {
      return {competitor: youngerSps[0], matchKind: 'YOUNG_SP'};
    }

    const otherSps = [...sps].sort(
      (a, b) =>
        a.age - b.age ||
        getSafeFanSentiment(b) - getSafeFanSentiment(a) ||
        b.potential - a.potential,
    );
    if (otherSps[0]) {
      return {competitor: otherSps[0], matchKind: 'OTHER_SP'};
    }

    const youngerLongRelievers = pitchers
      .filter(
        (p) =>
          (p.role === 'RP' ||
            p.position === 'RP' ||
            p.role === 'CL' ||
            p.position === 'CL') &&
          (p.age <= 26 || p.age < demanding.age),
      )
      .sort(
        (a, b) =>
          (b.stamina >= 55 ? 1 : 0) - (a.stamina >= 55 ? 1 : 0) ||
          sortYoungPriority(a, b),
      );
    if (youngerLongRelievers[0]) {
      return {
        competitor: youngerLongRelievers[0],
        matchKind: 'YOUNG_RP_ROTATION',
      };
    }

    return {competitor: null, matchKind: 'NONE'};
  }

  if (bucket === 'RELIEVER') {
    const relievers = orgPool.filter(
      (p) =>
        p.role === 'RP' ||
        p.role === 'CL' ||
        p.position === 'RP' ||
        p.position === 'CL',
    );
    const youngerRelievers = relievers
      .filter((p) => p.age <= 25 || p.age < demanding.age)
      .sort(sortYoungPriority);
    if (youngerRelievers[0]) {
      return {competitor: youngerRelievers[0], matchKind: 'YOUNG_RELIEVER'};
    }

    const otherRelievers = [...relievers].sort(
      (a, b) =>
        a.age - b.age ||
        getSafeFanSentiment(b) - getSafeFanSentiment(a) ||
        b.potential - a.potential,
    );
    if (otherRelievers[0]) {
      return {competitor: otherRelievers[0], matchKind: 'OTHER_RELIEVER'};
    }

    return {competitor: null, matchKind: 'NONE'};
  }

  // HITTER (position player): strictly hitters only — NEVER a pitcher!
  const hitters = orgPool.filter((p) => !isPitcherRoleOrPos(p));

  const youngerSamePos = hitters
    .filter(
      (p) =>
        p.position === demanding.position &&
        (p.age <= 25 || p.age < demanding.age),
    )
    .sort(sortYoungPriority);
  if (youngerSamePos[0]) {
    return {competitor: youngerSamePos[0], matchKind: 'SAME_POSITION'};
  }

  const youngerSecondary = hitters
    .filter(
      (p) =>
        p.position !== demanding.position &&
        areCompatibleHitterPositions(demanding.position, p.position) &&
        (p.age <= 25 || p.age < demanding.age),
    )
    .sort(sortYoungPriority);
  if (youngerSecondary[0]) {
    return {competitor: youngerSecondary[0], matchKind: 'SECONDARY_POSITION'};
  }

  const youngerBenchOrDh = hitters
    .filter(
      (p) =>
        (p.role === 'BENCH' || p.level === 'MILB' || p.position === 'DH') &&
        (p.age <= 25 || p.age < demanding.age),
    )
    .sort(sortYoungPriority);
  if (youngerBenchOrDh[0]) {
    return {competitor: youngerBenchOrDh[0], matchKind: 'DH_LINEUP_BAT'};
  }

  const anyYoungerHitter = hitters
    .filter((p) => p.age <= 25 || p.age < demanding.age)
    .sort(sortYoungPriority);
  if (anyYoungerHitter[0]) {
    return {competitor: anyYoungerHitter[0], matchKind: 'DH_LINEUP_BAT'};
  }

  const anySamePos = hitters
    .filter((p) => p.position === demanding.position)
    .sort((a, b) => a.age - b.age || b.potential - a.potential);
  if (anySamePos[0]) {
    return {competitor: anySamePos[0], matchKind: 'SAME_POSITION'};
  }

  const anySecondary = hitters
    .filter(
      (p) =>
        p.position !== demanding.position &&
        areCompatibleHitterPositions(demanding.position, p.position),
    )
    .sort((a, b) => a.age - b.age || b.potential - a.potential);
  if (anySecondary[0]) {
    return {competitor: anySecondary[0], matchKind: 'SECONDARY_POSITION'};
  }

  return {competitor: null, matchKind: 'NONE'};
}

function findKeyStarPlayer(team: Team): Player | null {
  const healthy = team.roster
    .filter((p) => !isPlayerInjured(p))
    .sort((a, b) => b.overall - a.overall);
  return healthy[0] ?? team.roster[0] ?? null;
}

function findContractUltimatumPlayer(team: Team): Player | null {
  const expiring = team.roster
    .filter(
      (p) =>
        !isPlayerInjured(p) &&
        (p.contract?.yearsRemaining ?? 2) <= 1 &&
        (p.lineupSlot !== null || p.role === 'SP' || p.role === 'CL'),
    )
    .sort((a, b) => b.overall - a.overall);
  if (expiring.length > 0) return expiring[0];
  return findKeyStarPlayer(team);
}

function findHealthyStarterForMedical(team: Team): Player | null {
  const starters = team.roster
    .filter(
      (p) =>
        !isPlayerInjured(p) &&
        (p.lineupSlot !== null || p.role === 'SP'),
    )
    .sort((a, b) => b.overall - a.overall);
  if (starters.length === 0) return null;
  const topPool = starters.slice(0, Math.min(5, starters.length));
  return pickRandom(topPool);
}

function findPlayerById(team: Team, id?: string): Player | null {
  if (!id) return null;
  return (
    team.roster.find((p) => p.id === id) ??
    (team.minorRoster ?? []).find((p) => p.id === id) ??
    null
  );
}

function getAverageAttendancePct(team: Team): number {
  const recent = team.ballparkState?.recentHomeGames ?? [];
  if (recent.length === 0) return 50;
  const avg =
    recent.reduce(
      (sum, g) => sum + (g.capacity > 0 ? (g.attendance / g.capacity) * 100 : 50),
      0,
    ) / recent.length;
  return Math.round(avg);
}

// ============================================================================
// CONTEXT-AWARE DILEMMA BUILDERS (5 CORE CATEGORIES)
// ============================================================================

function buildPlayingTimeDilemma(state: SeasonState): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  if (!team) return null;
  const req = findPlayingTimeRequester(team);
  if (!req) return null;

  const bucket = getPlayingTimeRoleBucket(req);
  const {competitor: youngPeer, matchKind} = findPlayingTimeCompetitor(
    team,
    req,
  );
  const dateStr = getActiveDateStr(state);
  const isMinor = req.level === 'MILB';
  const isPitcher = bucket !== 'HITTER';
  const reqSentiment = getSafeFanSentiment(req);
  const reqTier = getFanSentimentTier(reqSentiment);
  const peerMinorTag = youngPeer?.level === 'MILB' ? ', MiLB' : '';
  const peerRef = youngPeer
    ? `${youngPeer.position} ${youngPeer.name} (Age ${youngPeer.age}${peerMinorTag})`
    : null;

  let description = '';
  let choiceATitle = '';
  let choiceADesc = '';
  let choiceBTitle = '';
  let choiceBDesc = '';
  let fallbackGroupLabel = '';

  if (bucket === 'SP') {
    fallbackGroupLabel = 'younger rotation arms';
    const youngClause = peerRef
      ? matchKind === 'YOUNG_RP_ROTATION'
        ? ` — even if it blocks long reliever ${peerRef} pushing for a rotation spot`
        : ` — even if it blocks ${peerRef} pushing for rotation turns`
      : ' — blocking younger rotation arms pushing for starts';
    description = `${req.name} (${req.position}, Age ${req.age}, ${req.overall} OVR · Fan Sentiment ${reqSentiment}% ${reqTier.shortLabel}) stopped by your office demanding you guarantee his spot in the 5-man rotation over the next two weeks${youngClause}. Hometown fans are already grumbling about protecting starting rotation turns on reputation.`;
    choiceATitle = `Guarantee ${req.name}'s Spot in the 5-Man Rotation`;
    choiceADesc = `Lock ${req.name} into regular starting rotation turns to keep him happy — though fans will hate watching him block ${youngPeer ? youngPeer.name : 'younger rotation arms'}.`;
    choiceBTitle = 'Split Starts / Keep Rotation Merit-Based';
    choiceBDesc = `Give ${youngPeer ? `${youngPeer.position} ${youngPeer.name}` : 'younger rotation arms'} rotation turns on merit — hurts ${req.name}'s ego, but the fanbase cheers the tough call.`;
  } else if (bucket === 'RELIEVER') {
    fallbackGroupLabel = 'younger bullpen arms';
    const youngClause = peerRef
      ? ` — even if it blocks ${peerRef} pushing for late-inning bullpen leverage`
      : ' — blocking younger bullpen arms pushing for high-leverage innings';
    description = `${req.name} (${req.position}, Age ${req.age}, ${req.overall} OVR · Fan Sentiment ${reqSentiment}% ${reqTier.shortLabel}) stopped by your office demanding guaranteed late-inning high-leverage spots over the next two weeks${youngClause}. Hometown fans are already grumbling about handing out bullpen leverage on reputation.`;
    choiceATitle = `Guarantee ${req.name} Late-Inning High-Leverage Spots`;
    choiceADesc = `Promise ${req.name} priority high-leverage bullpen innings to keep him happy — though fans will hate watching him block ${youngPeer ? youngPeer.name : 'younger bullpen arms'}.`;
    choiceBTitle = 'Keep Bullpen Leverage Merit-Based';
    choiceBDesc = `Prioritize late-inning matchups and give ${youngPeer ? `${youngPeer.position} ${youngPeer.name}` : 'younger bullpen arms'} high-leverage innings — hurts ${req.name}'s ego, but fans cheer the call.`;
  } else {
    fallbackGroupLabel = 'younger bats pushing for lineup time';
    const posSpot = req.position === 'DH' ? 'DH' : req.position;
    const youngClause = peerRef
      ? matchKind === 'SAME_POSITION'
        ? ` — even if it blocks ${peerRef} competing at ${posSpot}`
        : matchKind === 'SECONDARY_POSITION'
          ? ` — even if it blocks ${peerRef} who can cover ${posSpot}`
          : ` — even if it blocks ${peerRef} pushing for DH / everyday lineup plate appearances`
      : ' — blocking younger bats pushing for lineup time';
    description = `${req.name} (${req.position}, Age ${req.age}, ${req.overall} OVR · Fan Sentiment ${reqSentiment}% ${reqTier.shortLabel}) stopped by your office demanding guaranteed everyday starts at ${posSpot} over the next two weeks${youngClause}. Hometown fans are already grumbling about giving starting lineup spots away on reputation.`;
    choiceATitle = `Cave In & Promise ${req.name} Everyday ${posSpot} Starts`;
    choiceADesc = `Slot ${req.name} into the starting lineup at ${posSpot} to make him happy — though fans will hate watching him block ${youngPeer ? youngPeer.name : 'younger bats pushing for lineup time'}.`;
    choiceBTitle = 'Bench Him / Tell Him to Earn Lineup Starts';
    choiceBDesc = `Keep the starting lineup merit-based and give ${youngPeer ? `${youngPeer.position} ${youngPeer.name}` : 'younger bats pushing for lineup time'} everyday at-bats — hurts his ego, but the fanbase cheers the tough call.`;
  }

  return {
    id: `dil_pt_${state.currentDayIndex}_${Date.now()}`,
    templateKey: 'CLUBHOUSE_PLAYING_TIME',
    category: 'CLUBHOUSE',
    categoryLabel: 'CLUBHOUSE & EGO',
    title: 'Playing Time Demands',
    description,
    dayIndex: state.currentDayIndex,
    dateStr,
    isUrgent: true,
    speakerRole: 'PLAYER',
    speakerName: req.name,
    speakerTitle: `${req.position} · ${req.overall} OVR · ${reqTier.shortLabel}`,
    subjectPlayerId: req.id,
    secondaryPlayerId: youngPeer?.id,
    meta: {
      baselineGames: isPitcher ? req.pitching.g : req.batting.g,
      wasMinor: isMinor,
      roleBucket: bucket,
      positionLabel: req.position,
      competitorLabel: youngPeer
        ? `${youngPeer.position} ${youngPeer.name}`
        : fallbackGroupLabel,
    },
    choices: [
      {
        key: 'A',
        title: choiceATitle,
        description: choiceADesc,
        tags: [
          {label: '+15% PLAYER MORALE', tone: 'emerald'},
          {label: '-12% FAN SENTIMENT', tone: 'crimson'},
          {label: '-12% FAN APPROVAL', tone: 'crimson'},
          {label: '14-DAY CHECK', tone: 'gold'},
        ],
      },
      {
        key: 'B',
        title: choiceBTitle,
        description: choiceBDesc,
        tags: [
          {label: '-15% PLAYER MORALE', tone: 'crimson'},
          {label: '+10% YOUTH SENTIMENT', tone: 'emerald'},
          {label: '+8% FAN APPROVAL', tone: 'emerald'},
        ],
      },
      {
        key: 'C',
        title: 'Put Him on the Trade Block',
        description:
          'Signal to rival front offices that he is available, stirring public trade drama while earning executive respect.',
        tags: [
          {label: '-18% PLAYER MORALE', tone: 'crimson'},
          {label: '-6% FAN SENTIMENT', tone: 'crimson'},
          {label: '+GM PERCEPTION', tone: 'info'},
        ],
      },
    ],
  };
}

function buildClubhouseFrictionDilemma(state: SeasonState): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  if (!team) return null;
  const healthy = team.roster.filter((p) => !isPlayerInjured(p));
  if (healthy.length < 2) return null;

  // Pick gritty fan-favorite role player (highest fanSentiment) and high-ego star (highest OVR/salary other than him)
  const grittyFav = [...healthy].sort(
    (a, b) =>
      getSafeFanSentiment(b) - getSafeFanSentiment(a) ||
      (a.contract?.salary ?? 1) - (b.contract?.salary ?? 1),
  )[0];
  const highEgoStar =
    [...healthy]
      .filter((p) => p.id !== grittyFav.id)
      .sort(
        (a, b) =>
          (b.contract?.salary ?? 0) * 2 +
          b.overall -
          ((a.contract?.salary ?? 0) * 2 + a.overall),
      )[0] ?? healthy[0];

  const dateStr = getActiveDateStr(state);
  const losingStreakClause =
    team.streakType === 'L' && team.streakCount >= 4
      ? `Following a brutal ${team.streakCount}-game losing skid, tensions boiled over in the ${team.code} locker room.`
      : `Frustration with the ${team.wins}–${team.losses} stretch spilled into a heated clubhouse clash after last night's final out.`;

  return {
    id: `dil_fric_${state.currentDayIndex}_${Date.now()}`,
    templateKey: 'CLUBHOUSE_FRICTION',
    category: 'CLUBHOUSE',
    categoryLabel: 'CLUBHOUSE & EGO',
    title: 'Clubhouse & Media Friction',
    description: `${losingStreakClause} High-ego star ${highEgoStar.name} (${highEgoStar.position}, ${formatSalaryM(highEgoStar.contract.salary)}) publicly snapped at gritty fan-favorite ${grittyFav.name} (${grittyFav.position}, Fan Sentiment ${getSafeFanSentiment(grittyFav)}%) in front of reporters. Manager ${team.staff.manager.name} wants your call before gates open.`,
    dayIndex: state.currentDayIndex,
    dateStr,
    isUrgent: true,
    speakerRole: 'PLAYER',
    speakerName: highEgoStar.name,
    speakerTitle: `${highEgoStar.position} · vs. ${grittyFav.name}`,
    subjectPlayerId: highEgoStar.id,
    secondaryPlayerId: grittyFav.id,
    choices: [
      {
        key: 'A',
        title: 'Fine Both Players for Conduct',
        description:
          'Enforce strict club discipline with formal fines — ownership respects order, though team morale drops.',
        tags: [
          {label: '+150K CR BUDGET', tone: 'emerald'},
          {label: '-8% TEAM MORALE', tone: 'crimson'},
          {label: '+6% OWNER CONFIDENCE', tone: 'gold'},
        ],
      },
      {
        key: 'B',
        title: 'Host a Team-Bonding Dinner',
        description:
          'Pick up the 150K CR tab to clear the air privately, lifting clubhouse unity and hometown fan goodwill.',
        tags: [
          {label: '-150K CR BUDGET', tone: 'crimson'},
          {label: '+10% TEAM MORALE', tone: 'emerald'},
          {label: '+6% FAN SENTIMENT (BOTH)', tone: 'info'},
        ],
      },
      {
        key: 'C',
        title: `Side With ${highEgoStar.name} Over ${grittyFav.name}`,
        description: `Placate your high-ego star's personal morale, even if the hometown crowd turns furious on ${highEgoStar.name} for disrespecting a fan favorite.`,
        tags: [
          {label: '+16% STAR MORALE', tone: 'emerald'},
          {label: '-22% STAR FAN SENTIMENT', tone: 'crimson'},
          {label: '-8% FAN APPROVAL', tone: 'crimson'},
        ],
      },
    ],
  };
}

function buildContractUltimatumDilemma(state: SeasonState): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  if (!team) return null;
  const star = findContractUltimatumPlayer(team);
  if (!star) return null;
  const dateStr = getActiveDateStr(state);
  const sentiment = getSafeFanSentiment(star);
  const isBeloved = isFanFavoritePlayer(star);
  const isOverpayRisk = !isBeloved && (star.age >= 30 || sentiment < 60);
  const proposedSal = round1(
    clampNum(
      Math.max(
        star.contract.salary * (isOverpayRisk ? 1.28 : 1.15),
        (isOverpayRisk ? 10.5 : 3.0) + Math.max(0, star.overall - 60) * 0.55,
      ),
      2.5,
      28.0,
    ),
  );
  const proposedYears = isOverpayRisk ? 4 : star.age >= 33 ? 2 : 3;
  const yrLeft = Math.max(0, getPlayerContractYearsRemaining(star));
  const extStartsYear = state.year + yrLeft;
  const tier = getFanSentimentTier(sentiment);

  return {
    id: `dil_ext_${state.currentDayIndex}_${Date.now()}`,
    templateKey: 'CLUBHOUSE_CONTRACT_ULTIMATUM',
    category: 'CLUBHOUSE',
    categoryLabel: 'CLUBHOUSE & EGO',
    title: 'Contract Extension Ultimatum',
    description: isBeloved
      ? `Beloved Fan Favorite ${star.name} (${star.position}, ${star.overall} OVR · ${sentiment}% ${tier.shortLabel}) has ${yrLeft} ${yrLeft === 1 ? 'year' : 'years'} left at ${formatCreditsM(star.contract.salary)}. His agent wants a +${proposedYears}-year, ${formatCreditsM(proposedSal)}/yr extension kicking in ${extStartsYear} — fans will riot if you let him walk!`
      : `${star.name}'s agent demanded a massive +${proposedYears}-year, ${formatCreditsM(proposedSal)}/yr overpay extension kicking in ${extStartsYear} (currently ${formatCreditsM(star.contract.salary)} in ${state.year}, Age ${star.age}, ${sentiment}% ${tier.shortLabel}). Paying up pleases ${star.name}, but fans fear a toxic "Bad Contract!" albatross.`,
    dayIndex: state.currentDayIndex,
    dateStr,
    isUrgent: true,
    speakerRole: 'PLAYER',
    speakerName: star.name,
    speakerTitle: `${star.position} · ${formatSalaryM(star.contract.salary)} · ${tier.shortLabel}`,
    subjectPlayerId: star.id,
    meta: {
      proposedSal,
      proposedYears,
      isBeloved,
      isOverpayRisk,
    },
    choices: [
      {
        key: 'A',
        title: `Grant ${proposedYears}-Yr Extension (${formatSalaryM(proposedSal)}/yr)`,
        description: isOverpayRisk
          ? `Boosts ${star.name}'s morale immediately, but risks a "Bad Contract!" fan backlash if his stats slump.`
          : `Lock up beloved ${star.name} long-term to thrill both the clubhouse and hometown crowd!`,
        tags: isOverpayRisk
          ? [
              {label: '+18% PLAYER MORALE', tone: 'emerald'},
              {label: '-10% FAN SENTIMENT', tone: 'crimson'},
              {label: 'BAD CONTRACT RISK (14D)', tone: 'gold'},
            ]
          : [
              {label: '+18% PLAYER MORALE', tone: 'emerald'},
              {label: '+10% FAN SENTIMENT', tone: 'emerald'},
              {label: '+12% FAN APPROVAL', tone: 'emerald'},
            ],
      },
      {
        key: 'B',
        title: 'Hold Firm / Wait Until Offseason',
        description:
          'Refuse mid-season leverage while keeping ownership happy — his camp will revisit in 14 days.',
        tags: [
          {label: '-12% PLAYER MORALE', tone: 'crimson'},
          {label: '+6% OWNER CONFIDENCE', tone: 'gold'},
          {label: 'FOLLOW-UP IN 14 DAYS', tone: 'neutral'},
        ],
      },
      {
        key: 'C',
        title: 'Shop Him / Let Him Walk',
        description: isBeloved
          ? `Refuse demands and signal you'll let Fan Favorite ${star.name} depart — triggers severe fan outrage & ticket dip!`
          : `Cut ties with an unpopular contract demand — hurts his morale, but fans will cheer moving on!`,
        tags: isBeloved
          ? [
              {label: '-20% PLAYER MORALE', tone: 'crimson'},
              {label: '-14% FAN APPROVAL', tone: 'crimson'},
              {label: 'TICKET DIP RISK', tone: 'crimson'},
            ]
          : sentiment < 55
            ? [
                {label: '-20% PLAYER MORALE', tone: 'crimson'},
                {label: '+10% FAN APPROVAL', tone: 'emerald'},
                {label: 'FANS CHEER MOVE', tone: 'info'},
              ]
            : [
                {label: '-20% PLAYER MORALE', tone: 'crimson'},
                {label: '+6% OWNER CONFIDENCE', tone: 'gold'},
                {label: 'RUTHLESS', tone: 'crimson'},
              ],
      },
    ],
  };
}

function buildOwnerBudgetOrSpendingDilemma(
  state: SeasonState,
): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  if (!team) return null;
  const dateStr = getActiveDateStr(state);
  const gamesPlayed = team.wins + team.losses;
  const winPct = gamesPlayed > 0 ? team.wins / gamesPlayed : 0.5;
  const gb = getUserDivisionRankGb(state);
  const fanApproval = state.pulse.fanApproval;
  const avgFill = getAverageAttendancePct(team);
  const inRace = (gamesPlayed >= 15 && (winPct >= 0.49 || gb <= 6.0)) && fanApproval >= 45;

  if (inRace) {
    return {
      id: `dil_own_push_${state.currentDayIndex}_${Date.now()}`,
      templateKey: 'OWNER_SPENDING_PUSH',
      category: 'OWNER',
      categoryLabel: 'OWNER & FRONT OFFICE',
      title: 'Owner Emergency Spending Push',
      description: `With the ${team.city} ${team.mascot} (${team.wins}–${team.losses}${gb > 0 ? `, ${gb.toFixed(1)} GB` : ', 1st place'}) firmly in the hunt, Franchise Ownership called an executive summit. They are offering an emergency +2.0M CR cash injection — on the condition that you acquire a 78+ OVR impact player within the next 14 days.`,
      dayIndex: state.currentDayIndex,
      dateStr,
      isUrgent: true,
      speakerRole: 'OWNER',
      speakerName: 'Managing Partner',
      speakerTitle: `${team.city} Franchise Owner`,
      choices: [
        {
          key: 'A',
          title: 'Accept +2.0M CR & Commit to a 78+ OVR Addition',
          description:
            'Bank the 2.0M CR immediately and pledge to acquire a 78+ OVR difference-maker via Trade or Free Agency.',
          tags: [
            {label: '+2.0M CR INJECTION', tone: 'emerald'},
            {label: 'HIGH RISK / HIGH REWARD', tone: 'gold'},
            {label: 'AUDIT IN 14 DAYS', tone: 'crimson'},
          ],
        },
        {
          key: 'B',
          title: 'Decline Cash & Trust Current Core',
          description:
            'Show confidence in the players already in your clubhouse without strings attached.',
          tags: [
            {label: 'PLAYER-FRIENDLY', tone: 'emerald'},
            {label: '+TEAM MORALE', tone: 'emerald'},
            {label: '+GM PERCEPTION', tone: 'info'},
          ],
        },
        {
          key: 'C',
          title: 'Request a Smaller +600K CR Bullpen Fund',
          description:
            'Take a no-strings 600K CR reserve boost to cover depth moves and facility upkeep.',
          tags: [
            {label: '+600K CR CASH', tone: 'emerald'},
            {label: 'SAFE PLAY', tone: 'neutral'},
            {label: 'OWNER FAVOR', tone: 'gold'},
          ],
        },
      ],
    };
  }

  return {
    id: `dil_own_cut_${state.currentDayIndex}_${Date.now()}`,
    templateKey: 'OWNER_BUDGET_CUTS',
    category: 'OWNER',
    categoryLabel: 'OWNER & FRONT OFFICE',
    title: 'Ownership Demands Payroll Discipline',
    description: `Fan Confidence sits at ${Math.round(fanApproval)}% with ${team.ballpark} drawing ${avgFill}% capacity. Ownership summoned you to the suite to address flat gate revenue (${formatCreditsM(team.finances.cashReserve)} Cash Reserve, ${getTeamPayroll(team).toFixed(1)}M CR payroll) and wants immediate fiscal action.`,
    dayIndex: state.currentDayIndex,
    dateStr,
    isUrgent: true,
    speakerRole: 'OWNER',
    speakerName: 'Managing Partner',
    speakerTitle: `${team.city} Franchise Owner`,
    choices: [
      {
        key: 'A',
        title: 'Trim Club Operating Costs',
        description:
          'Cut travel perks and ballpark extras to shore up the ledger immediately.',
        tags: [
          {label: '+500K CR BUDGET', tone: 'emerald'},
          {label: 'OWNER FAVOR', tone: 'gold'},
          {label: '-FAN APPROVAL', tone: 'crimson'},
        ],
      },
      {
        key: 'B',
        title: 'Pitch Your Long-Term Rebuild Vision',
        description:
          'Push back politely on short-term cuts and defend investing in player development.',
        tags: [
          {label: '+TEAM MORALE', tone: 'emerald'},
          {label: '+GM PERCEPTION', tone: 'info'},
          {label: '-OWNER PATIENCE', tone: 'crimson'},
        ],
      },
      {
        key: 'C',
        title: 'Launch Fan-Promo Ballpark Discounts',
        description:
          'Spend 200K CR on giveaway nights and concessions deals to pack the stands again.',
        tags: [
          {label: 'COST: 200K CR', tone: 'crimson'},
          {label: '+12% FAN APPROVAL', tone: 'emerald'},
          {label: 'FAN FAVORITE', tone: 'info'},
        ],
      },
    ],
  };
}

function getUserDivisionRankGb(state: SeasonState): number {
  return getUserTeamGamesBehind(state);
}

function buildRebuildOrWinNowDilemma(state: SeasonState): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  if (!team) return null;
  const dateStr = getActiveDateStr(state);
  const gb = getUserDivisionRankGb(state);

  return {
    id: `dil_mid_${state.currentDayIndex}_${Date.now()}`,
    templateKey: 'OWNER_REBUILD_OR_WIN_NOW',
    category: 'OWNER',
    categoryLabel: 'OWNER & FRONT OFFICE',
    title: 'Mid-Season Check-In: Rebuild or Win-Now?',
    description: `At ${team.wins}–${team.losses} (${gb === 0 ? 'leading the division' : `${gb.toFixed(1)} GB in ${team.league} ${team.division}`}), the Board of Directors wants a formal strategic declaration for the second half of ${state.year}. Your choice updates Ownership's official season expectation.`,
    dayIndex: state.currentDayIndex,
    dateStr,
    isUrgent: true,
    speakerRole: 'OWNER',
    speakerName: 'Managing Partner',
    speakerTitle: 'Boardroom Mid-Season Review',
    choices: [
      {
        key: 'A',
        title: 'Commit to a Win-Now Playoff Push',
        description:
          'Raise the banner for October! Ownership adds 500K CR for the stretch run, and fans rally behind you.',
        tags: [
          {label: '+500K CR CASH', tone: 'emerald'},
          {label: '+8% FAN APPROVAL', tone: 'emerald'},
          {label: 'HIGH EXPECTATION', tone: 'gold'},
        ],
      },
      {
        key: 'B',
        title: 'Pivot to Youth & Rebuild Transparency',
        description:
          'Reset owner expectations around prospect development. Fans grumble short-term, but ownership grants patience.',
        tags: [
          {label: '+10% OWNER PATIENCE', tone: 'emerald'},
          {label: '+GM PERCEPTION', tone: 'info'},
          {label: '-8% FAN APPROVAL', tone: 'crimson'},
        ],
      },
      {
        key: 'C',
        title: 'Stay the Course & Evaluate Quietly',
        description:
          'Keep expectations steady and let the roster play loose without headline pressure.',
        tags: [
          {label: 'SAFE PLAY', tone: 'neutral'},
          {label: '+TEAM MORALE', tone: 'emerald'},
          {label: 'BALANCED', tone: 'info'},
        ],
      },
    ],
  };
}

function buildSponsorStreakDilemma(state: SeasonState): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  if (!team) return null;
  const dateStr = getActiveDateStr(state);

  return {
    id: `dil_spon_${state.currentDayIndex}_${Date.now()}`,
    templateKey: 'OWNER_SPONSOR_STREAK',
    category: 'OWNER',
    categoryLabel: 'OWNER & FRONT OFFICE',
    title: 'Sponsor 5-Game Win Streak Bonus',
    description: `${team.city}'s flagship broadcast sponsor wants to launch a high-profile promotion at ${team.ballpark}. They are offering a massive +1.2M CR bonus payout if the ${team.mascot} reel off a 5-game winning streak at any point in the next 20 days.`,
    dayIndex: state.currentDayIndex,
    dateStr,
    isUrgent: true,
    speakerRole: 'SPONSOR',
    speakerName: 'Lead Corporate Sponsor',
    speakerTitle: `${team.city} Broadcast Partner`,
    choices: [
      {
        key: 'A',
        title: 'Accept the +1.2M CR 5-Game Streak Challenge',
        description:
          'Publicize the streak bounty to fire up fans and players — collect 1.2M CR if you hit W5 within 20 days.',
        tags: [
          {label: 'HIGH RISK / HIGH REWARD', tone: 'gold'},
          {label: 'UP TO +1.2M CR', tone: 'emerald'},
          {label: 'TRACKED 20 DAYS', tone: 'info'},
        ],
      },
      {
        key: 'B',
        title: 'Take Guaranteed +250K CR Banner Deal',
        description:
          'Pass on the gamble and lock in an immediate 250K CR outfield signage payment.',
        tags: [
          {label: '+250K CR GUARANTEED', tone: 'emerald'},
          {label: 'SAFE PLAY', tone: 'neutral'},
          {label: 'OWNER FAVOR', tone: 'gold'},
        ],
      },
      {
        key: 'C',
        title: 'Decline Distraction to Keep Focus',
        description:
          'Keep corporate gimmicks out of the clubhouse so your roster stays locked in.',
        tags: [
          {label: '+TEAM MORALE', tone: 'emerald'},
          {label: '+GM PERCEPTION', tone: 'info'},
          {label: 'PLAYER-FRIENDLY', tone: 'emerald'},
        ],
      },
    ],
  };
}

function buildBeatReporterDilemma(
  state: SeasonState,
  slumpingStar?: Player | null,
): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  if (!team) return null;
  const dateStr = getActiveDateStr(state);
  const manager = team.staff?.manager;
  const closer = team.roster.find((p) => p.role === 'CL');
  const star = slumpingStar ?? findSlumpingStar(team);

  let topicText = '';
  let speakerTargetName = manager?.name ?? 'your Manager';
  if (star) {
    const avg = formatAvgShort(star.batting.h, star.batting.ab);
    topicText = `A sharp ${team.city} beat reporter ambushed you outside the dugout asking why star ${star.position} ${star.name} is stuck batting ${avg} (${star.batting.hr} HR, ${star.batting.rbi} RBI) and whether Manager ${manager?.name ?? 'the staff'} is losing the room.`;
    speakerTargetName = star.name;
  } else if (team.streakType === 'L' && team.streakCount >= 4) {
    topicText = `After dropping ${team.streakCount} straight, a ${team.city} beat writer cornered you on live postgame radio demanding to know if Manager ${manager?.name ?? 'your skipper'} and closer ${closer?.name ?? 'the bullpen'} (${closer ? formatEraShort(closer.pitching.er, closer.pitching.outs) : '4.50'} ERA) are on the hot seat.`;
  } else {
    topicText = `Before first pitch, a prominent ${team.city} beat columnist pressed you on the ${team.code} bullpen's late-inning consistency (closer ${closer?.name ?? 'the relief unit'}, ${closer ? formatEraShort(closer.pitching.er, closer.pitching.outs) : '3.85'} ERA) and Manager ${manager?.name ?? 'the coaching staff'}'s tactical calls.`;
  }

  return {
    id: `dil_med_${state.currentDayIndex}_${Date.now()}`,
    templateKey: 'MEDIA_BEAT_REPORTER',
    category: 'MEDIA',
    categoryLabel: 'MEDIA & FANS',
    title: 'Beat Reporter Ambush',
    description: topicText,
    dayIndex: state.currentDayIndex,
    dateStr,
    isUrgent: true,
    speakerRole: 'REPORTER',
    speakerName: `${team.city} Beat Columnist`,
    speakerTitle: 'Press Box · Live Mic',
    subjectPlayerId: star?.id,
    meta: {
      targetName: speakerTargetName,
    },
    choices: [
      {
        key: 'A',
        title: 'Publicly Back Your Clubhouse & Staff',
        description:
          'Give an emphatic vote of confidence to your manager and roster on the record.',
        tags: [
          {label: '+10% TEAM MORALE', tone: 'emerald'},
          {label: 'PLAYER-FRIENDLY', tone: 'emerald'},
          {label: 'OWNER RISK IF COLD', tone: 'gold'},
        ],
      },
      {
        key: 'B',
        title: 'Put Them Publicly on Notice',
        description:
          'Demand sharper execution immediately — ownership likes accountability, but players resent public criticism.',
        tags: [
          {label: '+OWNER CONFIDENCE', tone: 'gold'},
          {label: '+GM PERCEPTION', tone: 'info'},
          {label: 'RUTHLESS', tone: 'crimson'},
          {label: '-8% TEAM MORALE', tone: 'crimson'},
        ],
      },
      {
        key: 'C',
        title: 'Deflect Smoothly to the Press',
        description:
          'Deliver a polished veteran front-office soundbite that cools the headline without throwing anyone under the bus.',
        tags: [
          {label: '+6% FAN APPROVAL', tone: 'emerald'},
          {label: '+GM PERCEPTION', tone: 'info'},
          {label: 'FAN FAVORITE', tone: 'info'},
        ],
      },
    ],
  };
}

function buildMedicalPainDilemma(state: SeasonState): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  if (!team) return null;
  const starter = findHealthyStarterForMedical(team);
  if (!starter) return null;
  const dateStr = getActiveDateStr(state);
  const trainer = team.staff?.medicalTrainer;
  const isPitcher = starter.role === 'SP';
  const sorenessLabel = isPitcher
    ? 'forearm tightness'
    : 'oblique & hamstring soreness';

  return {
    id: `dil_medrisk_${state.currentDayIndex}_${Date.now()}`,
    templateKey: 'MEDICAL_PLAY_THROUGH_PAIN',
    category: 'MEDICAL',
    categoryLabel: 'MEDICAL & RISK',
    title: 'Play Through the Pain?',
    description: `Medical Trainer ${trainer?.name ?? 'your training staff'} reports that key ${starter.position} ${starter.name} (${starter.overall} OVR) woke up with nagging ${sorenessLabel} ahead of the upcoming series. ${starter.name} insists he can gut it out at ~80% stamina, but pushing it carries serious aggravation risk.`,
    dayIndex: state.currentDayIndex,
    dateStr,
    isUrgent: true,
    speakerRole: 'PLAYER',
    speakerName: starter.name,
    speakerTitle: `${starter.position} · ${starter.overall} OVR · Medical Flag`,
    subjectPlayerId: starter.id,
    meta: {
      sorenessLabel,
    },
    choices: [
      {
        key: 'A',
        title: 'Place on 10-Day IL to Prevent a Serious Tear',
        description: `Shut ${starter.name} down for 10 days now so he returns 100% healthy for the long haul.`,
        tags: [
          {label: '10-DAY IL', tone: 'crimson'},
          {label: 'SAFE PLAY', tone: 'emerald'},
          {label: 'PLAYER-FRIENDLY', tone: 'emerald'},
        ],
      },
      {
        key: 'B',
        title: 'Let Him Play Through It at 80% Stamina',
        description: `Keep his ${isPitcher ? 'arm' : 'bat'} active right now — he could spark an Ironman surge or suffer a 21-day serious tear.`,
        tags: [
          {label: 'HIGH RISK / HIGH REWARD', tone: 'crimson'},
          {label: '80% STAMINA CAP', tone: 'gold'},
          {label: 'OUTCOME IN 14 DAYS', tone: 'gold'},
        ],
      },
      {
        key: 'C',
        title: 'Fund Experimental Recovery Therapy',
        description:
          'Spend 250K CR on specialist sports-science recovery to keep him active and fresh.',
        tags: [
          {label: 'COST: 250K CR', tone: 'crimson'},
          {label: 'KEEPS HEALTHY', tone: 'emerald'},
          {label: '+MORALE & REST', tone: 'emerald'},
        ],
      },
    ],
  };
}

// ============================================================================
// STAFF-FOCUSED FRONT OFFICE DECISION EVENTS (DECOUPLED OUTCOMES)
// ============================================================================

function buildFireCoachDemandsDilemma(state: SeasonState): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  if (!team?.staff) return null;
  const hitCoach = team.staff.hittingCoach;
  const pitCoach = team.staff.pitchingCoach;
  if ((!hitCoach || hitCoach.vacant) && (!pitCoach || pitCoach.vacant)) {
    return null;
  }

  const m = computeTeamUnitMetrics(team, state);
  const hitSent = hitCoach && !hitCoach.vacant ? getSafeStaffFanSentiment(hitCoach) : 99;
  const pitSent = pitCoach && !pitCoach.vacant ? getSafeStaffFanSentiment(pitCoach) : 99;

  // Choose pitching coach if staff ERA is struggling more or pitching coach sentiment is lower
  const pitStruggleScore =
    (m.totalOuts >= 27 ? (m.teamEra - 4.15) * 18 : 0) + (55 - pitSent) * 0.8;
  const hitStruggleScore =
    (m.totalAb >= 30 ? (0.72 - m.teamOps) * 260 : 0) + (55 - hitSent) * 0.8;

  const targetRole: StaffRole =
    pitCoach && !pitCoach.vacant && (pitStruggleScore >= hitStruggleScore || !hitCoach || hitCoach.vacant)
      ? 'PITCHING_COACH'
      : 'HITTING_COACH';
  const coach = targetRole === 'PITCHING_COACH' ? pitCoach : hitCoach;
  if (!coach || coach.vacant) return null;

  const dateStr = getActiveDateStr(state);
  const roleLabel =
    targetRole === 'PITCHING_COACH' ? 'Pitching Coach' : 'Hitting Coach';
  const liveStatText =
    targetRole === 'PITCHING_COACH'
      ? `${m.eraStr} team ERA (${m.whipStr} WHIP)`
      : `${m.opsStr} team OPS (${m.avgStr} AVG)`;
  const buyoutM = round1(clampNum(coach.salary * 0.35, 0.4, 0.8));
  const coachSent = getSafeStaffFanSentiment(coach);
  const tier = getStaffFanSentimentTier(coachSent);

  return {
    id: `dil_st_fire_${state.currentDayIndex}_${Date.now()}`,
    templateKey: 'STAFF_FIRE_COACH_DEMANDS',
    category: 'MEDIA',
    categoryLabel: 'STAFF & FAN PRESSURE',
    title: `\"Fire the ${roleLabel}!\" Demands`,
    description:
      targetRole === 'PITCHING_COACH'
        ? `Local talk radio and the ${team.ballpark} stands are calling for ${roleLabel} ${coach.name}'s job (Grade ${coach.grade} · Fan Sentiment ${coachSent}% ${tier.shortLabel}) as the pitching staff labors to a ${liveStatText}. Fans want immediate front-office accountability.`
        : `Frustrated ${team.city} fans are chanting to fire ${roleLabel} ${coach.name} (Grade ${coach.grade} · Fan Sentiment ${coachSent}% ${tier.shortLabel}) with the lineup mired in a ${liveStatText} slump. Reporters want to know if you're making a change.`,
    dayIndex: state.currentDayIndex,
    dateStr,
    isUrgent: true,
    speakerRole: 'STAFF',
    speakerName: coach.name,
    speakerTitle: `${roleLabel} · Grade ${coach.grade} · ${tier.shortLabel}`,
    subjectStaffRole: targetRole,
    meta: {
      targetRole,
      buyoutM,
      baselineStat:
        targetRole === 'PITCHING_COACH'
          ? Number(m.teamEra.toFixed(2))
          : Number(m.teamOps.toFixed(3)),
      liveStatText,
    },
    choices: [
      {
        key: 'A',
        title: `Publicly Back ${coach.name}`,
        description: `Give ${coach.name} a full vote of confidence — boosts coach loyalty and clubhouse stability, but enrages restless fans.`,
        tags: [
          {label: '+16% COACH MORALE', tone: 'emerald'},
          {label: '+4% TEAM MORALE', tone: 'emerald'},
          {label: '-16% COACH FAN SENTIMENT', tone: 'crimson'},
          {label: '-12% FAN APPROVAL', tone: 'crimson'},
        ],
      },
      {
        key: 'B',
        title: `Fire & Replace ${roleLabel} Mid-Season`,
        description: `Pay the ${formatCreditsM(buyoutM)} buyout and hire a fresh ${roleLabel} immediately — fans cheer decisive action, though loyal veterans are rattled.`,
        tags: [
          {label: '+10% FAN APPROVAL', tone: 'emerald'},
          {label: `-${formatCreditsM(buyoutM)} BUYOUT`, tone: 'crimson'},
          {label: 'NEW HIRE (62% FANS)', tone: 'info'},
          {label: '-8% VET / -6% TEAM MORALE', tone: 'crimson'},
        ],
      },
      {
        key: 'C',
        title: 'Put Coach on Notice & Demand Adjustments',
        description: `Issue a firm two-week performance mandate — cools ${coach.name}'s morale while buying modest patience from ownership and fans.`,
        tags: [
          {label: '-12% COACH MORALE', tone: 'crimson'},
          {label: '+4% OWNER CONFIDENCE', tone: 'gold'},
          {label: '+3% FAN APPROVAL', tone: 'emerald'},
          {label: '14-DAY CHECK', tone: 'gold'},
        ],
      },
    ],
  };
}

function buildManagerStrategyClashDilemma(
  state: SeasonState,
): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  const mgr = team?.staff?.manager;
  if (!team || !mgr || mgr.vacant) return null;

  const dateStr = getActiveDateStr(state);
  const m = computeTeamUnitMetrics(team, state);
  const mgrSent = getSafeStaffFanSentiment(mgr);
  const tier = getStaffFanSentimentTier(mgrSent);
  const bullpenFocus = m.bullpenEra >= 4.2 || Math.random() < 0.55;
  const issueClause = bullpenFocus
    ? `leaving tired relievers in too long during late-inning meltdowns (bullpen ${m.bullpenEra.toFixed(2)} ERA)`
    : `stubborn batting lineup shuffling during a ${m.wins}–${m.losses} stretch (L10: ${m.l10Wins}–${m.l10Losses})`;

  return {
    id: `dil_st_mgr_${state.currentDayIndex}_${Date.now()}`,
    templateKey: 'STAFF_MANAGER_STRATEGY_CLASH',
    category: 'CLUBHOUSE',
    categoryLabel: 'DUGOUT STRATEGY CLASH',
    title: bullpenFocus
      ? 'Bullpen Strategy Clash (Manager)'
      : 'Lineup Strategy Clash (Manager)',
    description: `${team.city} columnists ripped Manager ${mgr.name} (Grade ${mgr.grade} · Fan Sentiment ${mgrSent}% ${tier.shortLabel}) for ${issueClause}. Fans are demanding the front office step in before the next homestand.`,
    dayIndex: state.currentDayIndex,
    dateStr,
    isUrgent: true,
    speakerRole: 'STAFF',
    speakerName: mgr.name,
    speakerTitle: `Manager · Grade ${mgr.grade} · ${tier.shortLabel}`,
    subjectStaffRole: 'MANAGER',
    meta: {
      bullpenFocus,
    },
    choices: [
      {
        key: 'A',
        title: `Side With Manager ${mgr.name}`,
        description:
          'Back your skipper publicly to protect dugout authority and clubhouse chemistry — even if hometown fans fume.',
        tags: [
          {label: '+14% MANAGER MORALE', tone: 'emerald'},
          {label: '+6% TEAM MORALE', tone: 'emerald'},
          {label: '-12% MANAGER FAN SENTIMENT', tone: 'crimson'},
          {label: '-8% FAN APPROVAL', tone: 'crimson'},
        ],
      },
      {
        key: 'B',
        title: 'Override the Manager Publicly',
        description:
          'Announce front-office lineup & bullpen directives to appease fans — severely undercuts your manager and stirs locker-room tension.',
        tags: [
          {label: '+10% FAN APPROVAL', tone: 'emerald'},
          {label: '-6% MANAGER FAN SENTIMENT', tone: 'crimson'},
          {label: '-18% MANAGER MORALE', tone: 'crimson'},
          {label: '-4% TEAM MORALE', tone: 'crimson'},
        ],
      },
      {
        key: 'C',
        title: 'Hold Private Front Office Strategy Meeting',
        description:
          'Align quietly behind closed doors on matchup analytics — a composed compromise respected across the league.',
        tags: [
          {label: '+4% MANAGER MORALE', tone: 'emerald'},
          {label: '+5% MANAGER FAN SENTIMENT', tone: 'emerald'},
          {label: '+GM PERCEPTION', tone: 'info'},
        ],
      },
    ],
  };
}

function buildMedicalStaffScrutinyDilemma(
  state: SeasonState,
): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  const trainer = team?.staff?.medicalTrainer;
  if (!team || !trainer || trainer.vacant) return null;

  const dateStr = getActiveDateStr(state);
  const m = computeTeamUnitMetrics(team, state);
  const injuredPlayers = team.roster.filter((p) => isPlayerInjured(p));
  const trainerSent = getSafeStaffFanSentiment(trainer);
  const tier = getStaffFanSentimentTier(trainerSent);
  const buyoutM = round1(clampNum(trainer.salary * 0.35, 0.4, 0.7));

  const ilSummary =
    injuredPlayers.length > 0
      ? `with ${injuredPlayers.length} PLB ${injuredPlayers.length === 1 ? 'player' : 'players'} on the Injured List (${injuredPlayers.map((p) => p.name).slice(0, 2).join(', ')})`
      : `after recurring soft-tissue fatigue and durability concerns across the ${team.code} roster`;

  return {
    id: `dil_st_med_${state.currentDayIndex}_${Date.now()}`,
    templateKey: 'STAFF_MEDICAL_SCRUTINY',
    category: 'MEDICAL',
    categoryLabel: 'MEDICAL STAFF SCRUTINY',
    title: 'Medical Staff Scrutiny (Head Trainer)',
    description: `Fans and local writers are targeting Head Trainer ${trainer.name} (Grade ${trainer.grade} · Fan Sentiment ${trainerSent}% ${tier.shortLabel}) ${ilSummary}. Critics question whether the club's training room is up to PLB standards.`,
    dayIndex: state.currentDayIndex,
    dateStr,
    isUrgent: true,
    speakerRole: 'STAFF',
    speakerName: trainer.name,
    speakerTitle: `Head Trainer · Grade ${trainer.grade} · ${tier.shortLabel}`,
    subjectStaffRole: 'MEDICAL_TRAINER',
    meta: {
      buyoutM,
      ilCount: m.plbIlCount,
    },
    choices: [
      {
        key: 'A',
        title: `Defend Head Trainer ${trainer.name}`,
        description:
          'Stand behind your medical room and call the injuries bad luck — builds deep staff loyalty while angering worried fans.',
        tags: [
          {label: '+15% TRAINER MORALE', tone: 'emerald'},
          {label: '-14% TRAINER FAN SENTIMENT', tone: 'crimson'},
          {label: '-10% FAN APPROVAL', tone: 'crimson'},
        ],
      },
      {
        key: 'B',
        title: 'Fund External Sports-Science Audit & Rehab Upgrade',
        description:
          'Invest 350K CR in independent rehab protocols — boosts fan trust, upgrades Trainer Grade +3, and trims 2 days off all active IL stints!',
        tags: [
          {label: '-350K CR BUDGET', tone: 'crimson'},
          {label: '+10% FAN APPROVAL', tone: 'emerald'},
          {label: '+14% TRAINER FAN SENTIMENT', tone: 'emerald'},
          {label: '+3 TRAINER GRADE · -2D IL', tone: 'gold'},
        ],
      },
      {
        key: 'C',
        title: 'Dismiss & Replace Head Trainer Mid-Season',
        description: `Pay the ${formatCreditsM(buyoutM)} buyout and hire a new Head Trainer immediately (60% fresh Fan Sentiment), with a mild veteran morale dip.`,
        tags: [
          {label: `-${formatCreditsM(buyoutM)} BUYOUT`, tone: 'crimson'},
          {label: '+8% FAN APPROVAL', tone: 'emerald'},
          {label: 'NEW HIRE (60% FANS)', tone: 'info'},
          {label: '-5% VET MORALE', tone: 'crimson'},
        ],
      },
    ],
  };
}

function buildRivalLeakDilemma(state: SeasonState): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  if (!team) return null;
  const star = findKeyStarPlayer(team);
  if (!star) return null;
  const rival = findRivalTeam(state);
  const dateStr = getActiveDateStr(state);
  const scout = team.staff?.headScout;

  return {
    id: `dil_scout_${state.currentDayIndex}_${Date.now()}`,
    templateKey: 'SCOUTING_RIVAL_LEAK',
    category: 'SCOUTING',
    categoryLabel: 'SCOUTING & RIVAL LEAK',
    title: 'Rival GM Leaks Trade Rumor',
    description: `Head Scout ${scout?.name ?? 'your pro scouting desk'} just caught wind of a deliberate media leak from the ${rival.city} ${rival.mascot} (${rival.wins}–${rival.losses}) claiming they are closing in on a blockbuster deal for ${star.name} (${star.position}, ${star.overall} OVR). Rumors are already buzzing across the clubhouse.`,
    dayIndex: state.currentDayIndex,
    dateStr,
    isUrgent: true,
    speakerRole: 'SCOUT',
    speakerName: scout?.name ?? 'Head Scout',
    speakerTitle: `Pro Scouting Desk · re: ${star.name}`,
    subjectPlayerId: star.id,
    rivalTeamId: rival.id,
    meta: {
      rivalName: `${rival.city} ${rival.mascot}`,
    },
    choices: [
      {
        key: 'A',
        title: `Publicly Declare ${star.name} Untouchable`,
        description:
          `Shut down ${rival.code}'s rumor immediately to reassure ${star.name} and energize the fanbase.`,
        tags: [
          {label: '+10 PLAYER MORALE', tone: 'emerald'},
          {label: '+7% FAN APPROVAL', tone: 'emerald'},
          {label: 'PLAYER-FRIENDLY', tone: 'emerald'},
        ],
      },
      {
        key: 'B',
        title: 'Quietly Explore the Trade Market',
        description:
          'Stay silent publicly while discreetly gauging what rival GMs are willing to pay.',
        tags: [
          {label: '+GM PERCEPTION', tone: 'info'},
          {label: '+OWNER CONFIDENCE', tone: 'gold'},
          {label: '-5 PLAYER MORALE', tone: 'crimson'},
        ],
      },
      {
        key: 'C',
        title: 'Leak a Counter-Rumor to Inflate Price',
        description:
          'Plant reports of a 3-team bidding war to boost your league leverage, rattling the clubhouse.',
        tags: [
          {label: '+GM PERCEPTION', tone: 'info'},
          {label: 'RUTHLESS', tone: 'crimson'},
          {label: '-10 PLAYER MORALE', tone: 'crimson'},
        ],
      },
    ],
  };
}

// ============================================================================
// CHAIN-REACTION FOLLOW-UP DILEMMA BUILDERS (~14 DAYS LATER)
// ============================================================================

function buildFollowUpDilemma(
  state: SeasonState,
  fu: PendingFollowUp,
): DilemmaEvent | null {
  const team = state.teams[state.userTeamId];
  if (!team) return null;
  const dateStr = getActiveDateStr(state);

  if (fu.type === 'PLAYING_TIME_PROMISE') {
    const player = findPlayerById(team, fu.playerId);
    if (!player) return null;
    const bucket =
      (fu.meta?.roleBucket as PlayingTimeRoleBucket | undefined) ??
      getPlayingTimeRoleBucket(player);
    const isPitcher = bucket !== 'HITTER';
    const currentG = isPitcher ? player.pitching.g : player.batting.g;
    const gamesAdded = currentG - (fu.baselineValue ?? 0);
    const keptPromise =
      player.level === 'PLB' &&
      (bucket === 'SP'
        ? player.role === 'SP' || gamesAdded >= 2
        : bucket === 'RELIEVER'
          ? player.role === 'CL' ||
            (typeof player.bullpenSlot === 'number' &&
              player.bullpenSlot <= 2) ||
            gamesAdded >= 3
          : player.lineupSlot !== null || gamesAdded >= 6);

    if (keptPromise) {
      return {
        id: `dil_fu_pt_kept_${state.currentDayIndex}_${Date.now()}`,
        templateKey: 'FOLLOWUP_PLAYING_TIME_KEPT',
        category: 'FOLLOW_UP',
        categoryLabel: 'FOLLOW-UP CONSEQUENCE',
        title: 'Promise Kept: Breakout Confidence',
        description: `Two weeks after you honored your playing-time commitment to ${player.name} (${player.position}, ${player.overall} OVR), he has responded with electric energy in the ${team.code} clubhouse and sharpened his game in daily drills!`,
        dayIndex: state.currentDayIndex,
        dateStr,
        isUrgent: true,
        isFollowUp: true,
        speakerRole: 'PLAYER',
        speakerName: player.name,
        speakerTitle: `${player.position} · Promise Honored`,
        subjectPlayerId: player.id,
        choices: [
          {
            key: 'A',
            title: 'Cement His Spotlight Role',
            description: `Reward ${player.name}'s breakout (+2 core skill bump) and rally the fans around his surge.`,
            tags: [
              {label: '+2 SKILL BREAKOUT', tone: 'emerald'},
              {label: '+6% FAN & MORALE', tone: 'emerald'},
              {label: 'PLAYER-FRIENDLY', tone: 'emerald'},
            ],
          },
          {
            key: 'B',
            title: 'Keep Him Grounded & Steady',
            description:
              'Praise his work ethic privately (+1 skill bump) while maintaining balanced team chemistry.',
            tags: [
              {label: '+1 SKILL BUMP', tone: 'emerald'},
              {label: '+GM PERCEPTION', tone: 'info'},
              {label: 'SAFE PLAY', tone: 'neutral'},
            ],
          },
          {
            key: 'C',
            title: 'Shop Him While His Value Peaks',
            description:
              'Capitalize on the hot stretch by quietly floating his name to rival scouts.',
            tags: [
              {label: '+GM PERCEPTION', tone: 'info'},
              {label: 'RUTHLESS', tone: 'crimson'},
              {label: '-6 PLAYER MORALE', tone: 'crimson'},
            ],
          },
        ],
      };
    }

    const brokenRoleText =
      bucket === 'SP'
        ? 'You promised him guaranteed starts in the 5-man rotation two weeks ago, yet he remains out of the starting rotation.'
        : bucket === 'RELIEVER'
          ? 'You promised him high-leverage late-inning bullpen spots two weeks ago, yet he remains buried in low-leverage relief.'
          : `You promised him everyday starts at ${player.position === 'DH' ? 'DH' : player.position} two weeks ago, yet he remains buried off the starting lineup.`;
    const repairChoiceTitle =
      bucket === 'SP'
        ? 'Apologize & Slot Him Into the 5-Man Rotation Now'
        : bucket === 'RELIEVER'
          ? 'Apologize & Restore His High-Leverage Bullpen Role'
          : `Apologize & Insert Him Into the Starting Lineup Now`;
    const repairChoiceDesc =
      bucket === 'SP'
        ? 'Own the mistake immediately and guarantee his rotation turn to stop the clubhouse bleed.'
        : bucket === 'RELIEVER'
          ? 'Own the mistake immediately and restore his late-inning bullpen leverage to stop the clubhouse bleed.'
          : 'Own the mistake immediately and put him into the starting lineup to stop the clubhouse bleed.';
    const repairTag =
      bucket === 'SP'
        ? 'AUTO-PROMOTE ROTATION'
        : bucket === 'RELIEVER'
          ? 'HIGH-LEVERAGE ROLE'
          : 'AUTO-PROMOTE LINEUP';

    return {
      id: `dil_fu_pt_brk_${state.currentDayIndex}_${Date.now()}`,
      templateKey: 'FOLLOWUP_PLAYING_TIME_BROKEN',
      category: 'FOLLOW_UP',
      categoryLabel: 'FOLLOW-UP CONSEQUENCE',
      title: 'Broken Promise: Trade Request!',
      description: `${player.name} (${player.position}, ${player.overall} OVR) stormed into your office furious. ${brokenRoleText} Word is leaking to reporters that he wants a trade out of ${team.city}.`,
      dayIndex: state.currentDayIndex,
      dateStr,
      isUrgent: true,
      isFollowUp: true,
      speakerRole: 'PLAYER',
      speakerName: player.name,
      speakerTitle: `${player.position} · Trade Demand`,
      subjectPlayerId: player.id,
      meta: {roleBucket: bucket},
      choices: [
        {
          key: 'A',
          title: repairChoiceTitle,
          description: repairChoiceDesc,
          tags: [
            {label: repairTag, tone: 'info'},
            {label: 'DAMAGE CONTROL', tone: 'emerald'},
            {label: '-2 GM PERCEPTION', tone: 'crimson'},
          ],
        },
        {
          key: 'B',
          title: 'Fine Him for Going Public',
          description:
            'Levy a 100K CR disciplinary fine and remind the room that lineup cards belong to management.',
          tags: [
            {label: '+100K CR BUDGET', tone: 'emerald'},
            {label: 'RUTHLESS', tone: 'crimson'},
            {label: '-10% TEAM MORALE', tone: 'crimson'},
          ],
        },
        {
          key: 'C',
          title: 'Grant Permission to Seek a Trade',
          description:
            'Keep the locker room calm by agreeing to explore deals cleanly without public drama.',
          tags: [
            {label: '+GM PERCEPTION', tone: 'info'},
            {label: '+OWNER CONFIDENCE', tone: 'gold'},
            {label: '-5% FAN APPROVAL', tone: 'crimson'},
          ],
        },
      ],
    };
  }

  if (fu.type === 'PLAY_THROUGH_PAIN') {
    const player = findPlayerById(team, fu.playerId);
    if (!player) return null;
    // Restore temporary stamina cap before resolving
    if (typeof player.baseStaminaBeforeFatigue === 'number') {
      player.stamina = player.baseStaminaBeforeFatigue;
      delete player.baseStaminaBeforeFatigue;
      delete player.fatiguedUntilDay;
    }
    const trainerGrade = team.staff?.medicalTrainer?.grade ?? 45;
    // Better medical trainer lowers aggravation probability (from ~48% down to ~28%)
    const injuryRisk = clampNum(0.54 - trainerGrade * 0.0028, 0.25, 0.52);
    const aggravated = Math.random() < injuryRisk;

    if (aggravated) {
      return {
        id: `dil_fu_pain_inj_${state.currentDayIndex}_${Date.now()}`,
        templateKey: 'FOLLOWUP_PLAY_THROUGH_PAIN_INJURY',
        category: 'FOLLOW_UP',
        categoryLabel: 'FOLLOW-UP CONSEQUENCE',
        title: 'Medical Gamble Backfires: Aggravated Strain',
        description: `Playing ${player.name} (${player.position}, ${player.overall} OVR) through nagging soreness caught up to the ${team.code}. He pulled up grimacing in warmups — MRI results confirm a Grade-2 strain requiring a 21-day Injured List stint.`,
        dayIndex: state.currentDayIndex,
        dateStr,
        isUrgent: true,
        isFollowUp: true,
        speakerRole: 'PLAYER',
        speakerName: player.name,
        speakerTitle: `${player.position} · 21-Day IL Setback`,
        subjectPlayerId: player.id,
        choices: [
          {
            key: 'A',
            title: 'Take Accountability & Fund Specialist Rehab',
            description:
              'Spend 200K CR on accelerated rehab (cuts IL to 15 days) and take the heat off your medical staff.',
            tags: [
              {label: 'COST: 200K CR', tone: 'crimson'},
              {label: '15-DAY IL (SAVED 6D)', tone: 'gold'},
              {label: 'PLAYER-FRIENDLY', tone: 'emerald'},
            ],
          },
          {
            key: 'B',
            title: 'Place on 21-Day IL & Rally Next-Man-Up',
            description:
              'Accept the full 21-day recovery window cleanly without draining operating cash.',
            tags: [
              {label: '21-DAY IL', tone: 'crimson'},
              {label: '-6% TEAM MORALE', tone: 'crimson'},
              {label: 'SAFE PLAY', tone: 'neutral'},
            ],
          },
          {
            key: 'C',
            title: 'Blame Conditioning & Tighten Training Rules',
            description:
              'Deflect scrutiny toward clubhouse prep — protects your front-office image with ownership at a morale cost.',
            tags: [
              {label: '21-DAY IL', tone: 'crimson'},
              {label: 'RUTHLESS', tone: 'crimson'},
              {label: '-10% TEAM MORALE', tone: 'crimson'},
            ],
          },
        ],
      };
    }

    return {
      id: `dil_fu_pain_surge_${state.currentDayIndex}_${Date.now()}`,
      templateKey: 'FOLLOWUP_PLAY_THROUGH_PAIN_SURGE',
      category: 'FOLLOW_UP',
      categoryLabel: 'FOLLOW-UP CONSEQUENCE',
      title: 'Ironman Surge: Grit Pays Off!',
      description: `Your gutsy gamble paid off in dramatic fashion! ${player.name} (${player.position}, ${player.overall} OVR) shook off the soreness completely, stayed in the lineup every day, and became the rallying symbol of the ${team.city} ${team.mascot} clubhouse.`,
      dayIndex: state.currentDayIndex,
      dateStr,
      isUrgent: true,
      isFollowUp: true,
      speakerRole: 'PLAYER',
      speakerName: player.name,
      speakerTitle: `${player.position} · Ironman Grit`,
      subjectPlayerId: player.id,
      choices: [
        {
          key: 'A',
          title: 'Celebrate His Grit With the Fanbase',
          description: `Spotlight ${player.name}'s toughness across ${team.ballpark} (+2 skill surge & big fan pop!).`,
          tags: [
            {label: '+2 SKILL SURGE', tone: 'emerald'},
            {label: '+10% FAN APPROVAL', tone: 'emerald'},
            {label: 'FAN FAVORITE', tone: 'info'},
          ],
        },
        {
          key: 'B',
          title: 'Give Him a Scheduled Rest Day & Bonus Check',
          description:
            'Reward his toughness with a 100K CR clubhouse bonus and extra recovery.',
          tags: [
            {label: 'COST: 100K CR', tone: 'crimson'},
            {label: '+12% TEAM MORALE', tone: 'emerald'},
            {label: 'PLAYER-FRIENDLY', tone: 'emerald'},
          ],
        },
        {
          key: 'C',
          title: 'Keep Business Rolling',
          description:
            'Bank the momentum quietly and earn league-wide respect for reading your player right.',
          tags: [
            {label: '+GM PERCEPTION', tone: 'info'},
            {label: '+6% OWNER CONFIDENCE', tone: 'gold'},
          ],
        },
      ],
    };
  }

  if (fu.type === 'SPONSOR_WIN_STREAK') {
    const achieved = (fu.maxStreakAchieved ?? 0) >= (fu.targetValue ?? 5);
    if (achieved) {
      return {
        id: `dil_fu_spon_won_${state.currentDayIndex}_${Date.now()}`,
        templateKey: 'FOLLOWUP_SPONSOR_STREAK_WON',
        category: 'FOLLOW_UP',
        categoryLabel: 'FOLLOW-UP CONSEQUENCE',
        title: 'Sponsor Streak Payout: +1.2M CR Earned!',
        description: `Electric baseball in ${team.city}! Your ${team.mascot} ripped off a ${fu.maxStreakAchieved}-game winning streak during the 20-day sponsor window, unlocking the full +1.2M CR broadcast partner bonus!`,
        dayIndex: state.currentDayIndex,
        dateStr,
        isUrgent: true,
        isFollowUp: true,
        speakerRole: 'SPONSOR',
        speakerName: 'Lead Corporate Sponsor',
        speakerTitle: 'Streak Bonus Check Delivery',
        choices: [
          {
            key: 'A',
            title: 'Bank the Full +1.2M CR Into Cash Reserve',
            description:
              'Deposit every credit into franchise reserves to fuel ballpark upgrades and roster moves.',
            tags: [
              {label: '+1.2M CR CASH', tone: 'emerald'},
              {label: '+8% OWNER CONFIDENCE', tone: 'gold'},
              {label: 'OWNER FAVOR', tone: 'gold'},
            ],
          },
          {
            key: 'B',
            title: 'Share 200K CR Bonus With Clubhouse (+1.0M CR Net)',
            description:
              'Split 200K CR among players & coaches while banking +1.0M CR for the club.',
            tags: [
              {label: '+1.0M CR NET CASH', tone: 'emerald'},
              {label: '+10% TEAM MORALE', tone: 'emerald'},
              {label: 'PLAYER-FRIENDLY', tone: 'emerald'},
            ],
          },
          {
            key: 'C',
            title: 'Host Fan Appreciation Night (+900K CR Net)',
            description:
              'Reinvest 300K CR into fireworks & giveaways while banking +900K CR.',
            tags: [
              {label: '+900K CR NET CASH', tone: 'emerald'},
              {label: '+12% FAN APPROVAL', tone: 'emerald'},
              {label: 'FAN FAVORITE', tone: 'info'},
            ],
          },
        ],
      };
    }

    return {
      id: `dil_fu_spon_miss_${state.currentDayIndex}_${Date.now()}`,
      templateKey: 'FOLLOWUP_SPONSOR_STREAK_MISSED',
      category: 'FOLLOW_UP',
      categoryLabel: 'FOLLOW-UP CONSEQUENCE',
      title: 'Sponsor Streak Challenge Fell Short',
      description: `The 20-day sponsor streak window closed with ${team.city}'s longest surge topping out at ${fu.maxStreakAchieved ?? 0} straight wins (short of the 5-game target). The corporate partner still wants to close out the campaign cleanly.`,
      dayIndex: state.currentDayIndex,
      dateStr,
      isUrgent: true,
      isFollowUp: true,
      speakerRole: 'SPONSOR',
      speakerName: 'Lead Corporate Sponsor',
      speakerTitle: `${team.city} Broadcast Partner`,
      choices: [
        {
          key: 'A',
          title: 'Accept +150K CR Participation Stipend',
          description:
            'Take the modest consolation fee and move on cleanly.',
          tags: [
            {label: '+150K CR CASH', tone: 'emerald'},
            {label: 'SAFE PLAY', tone: 'neutral'},
          ],
        },
        {
          key: 'B',
          title: 'Offer Complimentary Ballpark Signage',
          description:
            'Keep the corporate relationship strong for future ownership goodwill.',
          tags: [
            {label: '+6% OWNER CONFIDENCE', tone: 'gold'},
            {label: 'OWNER FAVOR', tone: 'gold'},
          ],
        },
        {
          key: 'C',
          title: 'Pivot Messaging to Fan Gratitude',
          description:
            'Turn the close call into a rallying cry for the home crowd.',
          tags: [
            {label: '+5% FAN APPROVAL', tone: 'emerald'},
            {label: 'FAN FAVORITE', tone: 'info'},
          ],
        },
      ],
    };
  }

  if (fu.type === 'OWNER_DEADLINE_INJECTION') {
    const initialSet = new Set(fu.initialRosterIds ?? []);
    const acquired =
      fu.acquiredImpactPlayerName ||
      team.roster.find(
        (p) => !initialSet.has(p.id) && p.overall >= (fu.targetValue ?? 78),
      )?.name;

    if (acquired) {
      return {
        id: `dil_fu_own_met_${state.currentDayIndex}_${Date.now()}`,
        templateKey: 'FOLLOWUP_OWNER_INJECTION_MET',
        category: 'FOLLOW_UP',
        categoryLabel: 'FOLLOW-UP CONSEQUENCE',
        title: 'Ownership Audit Passed: Impact Addition Delivered!',
        description: `Ownership is thrilled! You used the +2.0M CR emergency push to bring ${acquired} to ${team.city}, proving you can deliver bold upgrades under pressure.`,
        dayIndex: state.currentDayIndex,
        dateStr,
        isUrgent: true,
        isFollowUp: true,
        speakerRole: 'OWNER',
        speakerName: 'Managing Partner',
        speakerTitle: 'Executive Audit · Passed',
        choices: [
          {
            key: 'A',
            title: 'Accept Executive Bonus (+500K CR Marketing Push)',
            description:
              'Promote the acquisition city-wide and bank an extra 500K CR from excited investors.',
            tags: [
              {label: '+500K CR BONUS', tone: 'emerald'},
              {label: '+10% OWNER CONFIDENCE', tone: 'gold'},
              {label: '+GM PERCEPTION', tone: 'info'},
            ],
          },
          {
            key: 'B',
            title: 'Credit Your Scouting & Coaching Staff',
            description:
              'Share the limelight with the clubhouse and boost morale across the roster.',
            tags: [
              {label: '+10% TEAM MORALE', tone: 'emerald'},
              {label: '+6% OWNER CONFIDENCE', tone: 'gold'},
              {label: 'PLAYER-FRIENDLY', tone: 'emerald'},
            ],
          },
          {
            key: 'C',
            title: 'Roll Out a Fan Welcome Campaign',
            description:
              'Maximize ticket demand and fan buzz at the ballpark.',
            tags: [
              {label: '+12% FAN APPROVAL', tone: 'emerald'},
              {label: '+GM PERCEPTION', tone: 'info'},
              {label: 'FAN FAVORITE', tone: 'info'},
            ],
          },
        ],
      };
    }

    return {
      id: `dil_fu_own_fail_${state.currentDayIndex}_${Date.now()}`,
      templateKey: 'FOLLOWUP_OWNER_INJECTION_FAILED',
      category: 'FOLLOW_UP',
      categoryLabel: 'FOLLOW-UP CONSEQUENCE',
      title: 'Ownership Audit: Emergency Funds Unused!',
      description: `Fourteen days have passed since Ownership advanced +2.0M CR for a 78+ OVR impact acquisition — and no qualifying star joined the ${team.code} active roster. Ownership is demanding answers.`,
      dayIndex: state.currentDayIndex,
      dateStr,
      isUrgent: true,
      isFollowUp: true,
      speakerRole: 'OWNER',
      speakerName: 'Managing Partner',
      speakerTitle: 'Executive Audit · Overdue',
      choices: [
        {
          key: 'A',
          title: 'Return 1.0M CR to Ownership Immediately',
          description:
            'Refund half the advance to restore boardroom credibility quickly.',
          tags: [
            {label: '-1.0M CR CASH', tone: 'crimson'},
            {label: 'OWNER FAVOR', tone: 'gold'},
            {label: 'MITIGATES PENALTY', tone: 'neutral'},
          ],
        },
        {
          key: 'B',
          title: 'Stand Firm & Defend Roster Discipline',
          description:
            'Keep the cash reserve for long-term moves, absorbing a sharp hit to Owner Patience.',
          tags: [
            {label: 'KEEPS CASH', tone: 'emerald'},
            {label: '-12% OWNER CONFIDENCE', tone: 'crimson'},
            {label: '+4% TEAM MORALE', tone: 'emerald'},
          ],
        },
        {
          key: 'C',
          title: 'Blame Inflated Rival Trade Demands',
          description:
            'Argue rival GMs tried to fleece you — preserves some Perception while cooling ownership.',
          tags: [
            {label: '-7% OWNER CONFIDENCE', tone: 'crimson'},
            {label: '-3% FAN APPROVAL', tone: 'crimson'},
            {label: 'RUTHLESS', tone: 'crimson'},
          ],
        },
      ],
    };
  }

  if (fu.type === 'BAD_CONTRACT_BACKLASH') {
    const player = findPlayerById(team, fu.playerId);
    if (!player) return null;
    const isPitcher =
      player.role === 'SP' || player.role === 'RP' || player.role === 'CL';
    const b = player.batting;
    const pa = b.pa > 0 ? b.pa : b.ab + b.bb;
    const ops =
      !isPitcher && b.ab > 0
        ? (b.h + b.bb) / Math.max(1, pa) +
          (Math.max(0, b.h - b.doubles - b.triples - b.hr) +
            2 * b.doubles +
            3 * b.triples +
            4 * b.hr) /
            b.ab
        : 0.65;
    const era =
      isPitcher && player.pitching.outs > 0
        ? (player.pitching.er * 27) / player.pitching.outs
        : 4.85;
    const performingWell = !isPitcher ? ops >= 0.78 : era <= 3.55;

    if (performingWell) {
      return {
        id: `dil_fu_bc_ok_${state.currentDayIndex}_${Date.now()}`,
        templateKey: 'FOLLOWUP_BAD_CONTRACT_VINDICATED',
        category: 'FOLLOW_UP',
        categoryLabel: 'FOLLOW-UP CONSEQUENCE',
        title: 'Extension Vindicated: Critics Silenced!',
        description: `${player.name} (${formatSalaryM(player.contract.salary)}/yr) answered the "Bad Contract!" doubters with hot production over the past two weeks. Hometown fans are warming right back up to the deal!`,
        dayIndex: state.currentDayIndex,
        dateStr,
        isUrgent: true,
        isFollowUp: true,
        speakerRole: 'PLAYER',
        speakerName: player.name,
        speakerTitle: `${player.position} · Critics Silenced`,
        subjectPlayerId: player.id,
        choices: [
          {
            key: 'A',
            title: 'Celebrate His Surge With the Fanbase',
            description:
              'Remove the Bad Contract stigma and spotlight his clutch play across the ballpark.',
            tags: [
              {label: '+14% FAN SENTIMENT', tone: 'emerald'},
              {label: '+8% FAN APPROVAL', tone: 'emerald'},
              {label: 'CLEARS BAD CONTRACT', tone: 'info'},
            ],
          },
          {
            key: 'B',
            title: 'Keep Focused on the Pennant Race',
            description:
              'Stay humble and bank steady front-office credibility with ownership.',
            tags: [
              {label: '+8% FAN SENTIMENT', tone: 'emerald'},
              {label: '+GM PERCEPTION', tone: 'info'},
            ],
          },
          {
            key: 'C',
            title: 'Quietly Test His Peak Trade Value',
            description:
              'Explore moving the heavy deal while his stock is temporarily hot.',
            tags: [
              {label: '+GM PERCEPTION', tone: 'info'},
              {label: '-8% PLAYER MORALE', tone: 'crimson'},
            ],
          },
        ],
      };
    }

    return {
      id: `dil_fu_bc_backlash_${state.currentDayIndex}_${Date.now()}`,
      templateKey: 'FOLLOWUP_BAD_CONTRACT_BACKLASH',
      category: 'FOLLOW_UP',
      categoryLabel: 'FOLLOW-UP CONSEQUENCE',
      title: '"Bad Contract!" Fan Backlash Erupts',
      description: `Two weeks after signing his hefty ${formatSalaryM(player.contract.salary)}/yr extension, ${player.name} (${player.position}, Age ${player.age}) is slumping badly. Local talk radio and home stands have erupted with "Bad Contract!" chants!`,
      dayIndex: state.currentDayIndex,
      dateStr,
      isUrgent: true,
      isFollowUp: true,
      speakerRole: 'REPORTER',
      speakerName: `${team.city} Sports Radio`,
      speakerTitle: `Bad Contract Backlash · ${player.name}`,
      subjectPlayerId: player.id,
      choices: [
        {
          key: 'A',
          title: 'Publicly Defend the Deal & Back Him',
          description: `Keep ${player.name}'s personal morale high while absorbing the full fury of the "Bad Contract!" backlash.`,
          tags: [
            {label: '+8% PLAYER MORALE', tone: 'emerald'},
            {label: '-18% FAN SENTIMENT', tone: 'crimson'},
            {label: '-10% FAN APPROVAL', tone: 'crimson'},
          ],
        },
        {
          key: 'B',
          title: isPitcher
            ? 'Drop Him on the Pitching Depth Chart'
            : 'Move Him Down the Order for Accountability',
          description:
            'Show fans you demand results regardless of salary — softens fan anger but stings his ego.',
          tags: [
            {label: '-12% PLAYER MORALE', tone: 'crimson'},
            {label: '-10% FAN SENTIMENT', tone: 'crimson'},
            {label: '-4% FAN APPROVAL', tone: 'gold'},
          ],
        },
        {
          key: 'C',
          title: 'Admit the Risk & Invest 150K CR in Hitting/Pitching Lab',
          description:
            'Fund extra mechanics work to get him back on track and calm both the stands and ownership.',
          tags: [
            {label: '-150K CR BUDGET', tone: 'crimson'},
            {label: '-8% FAN SENTIMENT', tone: 'gold'},
            {label: '+4% OWNER CONFIDENCE', tone: 'emerald'},
          ],
        },
      ],
    };
  }

  if (fu.type === 'COACH_ON_NOTICE') {
    const role = (fu.meta?.targetRole as StaffRole) ?? 'PITCHING_COACH';
    const coach = getStaffByRole(team.staff, role);
    if (!coach || coach.vacant) return null;
    const m = computeTeamUnitMetrics(team, state);
    const roleLabel =
      role === 'PITCHING_COACH' ? 'Pitching Coach' : 'Hitting Coach';
    const baseline = Number(fu.baselineValue ?? (role === 'PITCHING_COACH' ? 4.6 : 0.68));
    const improved =
      role === 'PITCHING_COACH'
        ? m.teamEra <= 4.05 || m.teamEra <= baseline - 0.25
        : m.teamOps >= 0.73 || m.teamOps >= baseline + 0.018;
    const liveStat =
      role === 'PITCHING_COACH' ? `${m.eraStr} team ERA` : `${m.opsStr} team OPS`;
    const buyoutM = round1(clampNum(coach.salary * 0.35, 0.4, 0.8));

    if (improved) {
      return {
        id: `dil_fu_coach_ok_${state.currentDayIndex}_${Date.now()}`,
        templateKey: 'FOLLOWUP_COACH_ON_NOTICE_IMPROVED',
        category: 'FOLLOW_UP',
        categoryLabel: 'STAFF FOLLOW-UP',
        title: `${roleLabel} Turnaround: Adjustments Worked!`,
        description: `Two weeks after you put ${roleLabel} ${coach.name} on notice, the unit responded sharply — moving to a ${liveStat}! Fans are warming back up to the coaching staff.`,
        dayIndex: state.currentDayIndex,
        dateStr,
        isUrgent: true,
        isFollowUp: true,
        speakerRole: 'STAFF',
        speakerName: coach.name,
        speakerTitle: `${roleLabel} · Unit Rebounded`,
        subjectStaffRole: role,
        meta: {targetRole: role},
        choices: [
          {
            key: 'A',
            title: `Praise ${coach.name}'s Adjustments Publicly`,
            description:
              'Credit the coaching staff on the record to repair coach morale and rally fans.',
            tags: [
              {label: '+14% COACH MORALE', tone: 'emerald'},
              {label: '+14% COACH FAN SENTIMENT', tone: 'emerald'},
              {label: '+6% FAN APPROVAL', tone: 'emerald'},
            ],
          },
          {
            key: 'B',
            title: 'Keep Accountability Standards High',
            description:
              'Acknowledge the progress quietly while signaling the work is not finished.',
            tags: [
              {label: '+8% COACH FAN SENTIMENT', tone: 'emerald'},
              {label: '+4% OWNER CONFIDENCE', tone: 'gold'},
              {label: '+GM PERCEPTION', tone: 'info'},
            ],
          },
          {
            key: 'C',
            title: 'Reward Staff With 150K CR Tech & Video Upgrade',
            description:
              'Invest in analytics tools to lock in the gains (+2 Coach Grade).',
            tags: [
              {label: '-150K CR BUDGET', tone: 'crimson'},
              {label: '+2 COACH GRADE', tone: 'gold'},
              {label: '+10% COACH MORALE', tone: 'emerald'},
            ],
          },
        ],
      };
    }

    return {
      id: `dil_fu_coach_fail_${state.currentDayIndex}_${Date.now()}`,
      templateKey: 'FOLLOWUP_COACH_ON_NOTICE_STRUGGLING',
      category: 'FOLLOW_UP',
      categoryLabel: 'STAFF FOLLOW-UP',
      title: `${roleLabel} Notice Expired: Still Struggling`,
      description: `Two weeks after putting ${roleLabel} ${coach.name} on notice, results remain sluggish (${liveStat}). Talk radio is relentless — decide whether to pull the trigger now.`,
      dayIndex: state.currentDayIndex,
      dateStr,
      isUrgent: true,
      isFollowUp: true,
      speakerRole: 'STAFF',
      speakerName: coach.name,
      speakerTitle: `${roleLabel} · Hot Seat Review`,
      subjectStaffRole: role,
      meta: {targetRole: role, buyoutM},
      choices: [
        {
          key: 'A',
          title: `Fire & Replace ${coach.name} Now`,
          description: `Pay the ${formatCreditsM(buyoutM)} buyout and install a fresh ${roleLabel} immediately (62% Fan Sentiment).`,
          tags: [
            {label: '+10% FAN APPROVAL', tone: 'emerald'},
            {label: `-${formatCreditsM(buyoutM)} BUYOUT`, tone: 'crimson'},
            {label: 'REPLACED MID-SEASON', tone: 'info'},
          ],
        },
        {
          key: 'B',
          title: 'Give Him Until the Offseason',
          description:
            'Avoid mid-season upheaval — restores some staff loyalty while fans groan.',
          tags: [
            {label: '+10% COACH MORALE', tone: 'emerald'},
            {label: '-12% COACH FAN SENTIMENT', tone: 'crimson'},
            {label: '-8% FAN APPROVAL', tone: 'crimson'},
          ],
        },
        {
          key: 'C',
          title: 'Bring In a 200K CR Consultant to Co-Run Drills',
          description:
            'Spend 200K CR on an external specialist to steady the unit (+2 Coach Grade, calmer fans).',
          tags: [
            {label: '-200K CR BUDGET', tone: 'crimson'},
            {label: '+2 COACH GRADE', tone: 'gold'},
            {label: '+6% COACH FAN SENTIMENT', tone: 'emerald'},
          ],
        },
      ],
    };
  }

  if (fu.type === 'OFFSEASON_EXT_CHECK') {
    const player = findPlayerById(team, fu.playerId);
    if (!player) return null;
    const proposedSal = round1(
      Number(fu.meta?.proposedSal ?? Math.max(3.0, player.contract.salary * 1.12)),
    );
    const proposedYears = Number(fu.meta?.proposedYears ?? 3);

    return {
      id: `dil_fu_ext_${state.currentDayIndex}_${Date.now()}`,
      templateKey: 'FOLLOWUP_OFFSEASON_EXT_CHECK',
      category: 'FOLLOW_UP',
      categoryLabel: 'FOLLOW-UP CONSEQUENCE',
      title: 'Extension Check-In: Camp Wants Answers',
      description: `Two weeks after you asked ${player.name} (${player.position}, ${player.overall} OVR) to wait until the offseason, his agent circled back with a firm counter: ${proposedYears} years at ${formatSalaryM(proposedSal)}/yr — or talks shut down completely until winter.`,
      dayIndex: state.currentDayIndex,
      dateStr,
      isUrgent: true,
      isFollowUp: true,
      speakerRole: 'PLAYER',
      speakerName: player.name,
      speakerTitle: `${player.position} · Contract Follow-Up`,
      subjectPlayerId: player.id,
      meta: {proposedSal, proposedYears},
      choices: [
        {
          key: 'A',
          title: `Sign the ${proposedYears}-Yr Deal (${formatSalaryM(proposedSal)}/yr)`,
          description: `End the distraction and lock ${player.name} in right now.`,
          tags: [
            {label: `${formatSalaryM(proposedSal)}/YR`, tone: 'gold'},
            {label: '+10% TEAM MORALE', tone: 'emerald'},
            {label: '+8% FAN APPROVAL', tone: 'emerald'},
          ],
        },
        {
          key: 'B',
          title: 'Stick to Offseason Timeline Calmly',
          description:
            'Keep payroll flexible for now with a modest dip in player morale.',
          tags: [
            {label: '+4% OWNER CONFIDENCE', tone: 'gold'},
            {label: '-4% TEAM MORALE', tone: 'crimson'},
            {label: 'SAFE PLAY', tone: 'neutral'},
          ],
        },
        {
          key: 'C',
          title: 'Cut Off Talks Completely',
          description:
            'Make clear you will not be pressured mid-season.',
          tags: [
            {label: '+GM PERCEPTION', tone: 'info'},
            {label: 'RUTHLESS', tone: 'crimson'},
            {label: '-8% TEAM MORALE', tone: 'crimson'},
          ],
        },
      ],
    };
  }

  return null;
}

// ============================================================================
// DAILY TRACKER & CONTEXT-AWARE TRIGGER EVALUATOR
// ============================================================================

export function evaluateDailyDilemmaTrigger(
  state: SeasonState,
  userPlayedGameToday: boolean,
): DilemmaEvent | null {
  hydrateSeasonDilemmaState(state);
  const ds = state.dilemmaState!;
  if (state.phase !== 'REGULAR') return null;
  if (ds.activeDilemma) return ds.activeDilemma;

  const userTeam = state.teams[state.userTeamId];
  if (!userTeam) return null;

  // 1. Maintain live trackers on players & pending follow-ups
  for (const p of userTeam.roster) {
    if (
      typeof p.fatiguedUntilDay === 'number' &&
      state.currentDayIndex >= p.fatiguedUntilDay &&
      typeof p.baseStaminaBeforeFatigue === 'number'
    ) {
      p.stamina = p.baseStaminaBeforeFatigue;
      delete p.baseStaminaBeforeFatigue;
      delete p.fatiguedUntilDay;
    }
  }

  for (const fu of ds.pendingFollowUps) {
    if (fu.type === 'SPONSOR_WIN_STREAK') {
      if (userTeam.streakType === 'W') {
        fu.maxStreakAchieved = Math.max(
          fu.maxStreakAchieved ?? 0,
          userTeam.streakCount,
        );
      }
    } else if (fu.type === 'OWNER_DEADLINE_INJECTION' && !fu.acquiredImpactPlayerName) {
      const initSet = new Set(fu.initialRosterIds ?? []);
      const hit = userTeam.roster.find(
        (p) => !initSet.has(p.id) && p.overall >= (fu.targetValue ?? 78),
      );
      if (hit) {
        fu.acquiredImpactPlayerName = hit.name;
      }
    }
  }

  if (userPlayedGameToday) {
    ds.gamesSinceLastDilemma += 1;
  }

  // Never collide with Draft Day, All-Star Day, or Day 40 Prospect Unlock on the exact same day
  const curDay = state.calendarDays[state.currentDayIndex];
  if (
    curDay?.isDraftDay ||
    curDay?.isAllStarDay ||
    curDay?.isProspectReleaseDay
  ) {
    return null;
  }

  const activateEvent = (ev: DilemmaEvent | null): DilemmaEvent | null => {
    if (!ev) return null;
    ds.activeDilemma = ev;
    ds.lastResolution = null;
    ds.gamesSinceLastDilemma = 0;
    ds.nextDilemmaGap = randBetween(10, 15);
    ds.lastDilemmaDayIndex = state.currentDayIndex;
    ds.lastTemplateKey = ev.templateKey;
    state.lastSimSummary = `URGENT FRONT OFFICE DECISION: ${ev.title}`;
    return ev;
  };

  // PRIORITY 1: Scheduled Follow-Up Chain Reaction Due!
  const dueIdx = ds.pendingFollowUps.findIndex(
    (fu) => state.currentDayIndex >= fu.triggerDayIndex,
  );
  if (dueIdx >= 0) {
    const dueFu = ds.pendingFollowUps.splice(dueIdx, 1)[0];
    const fuEvent = buildFollowUpDilemma(state, dueFu);
    if (fuEvent) {
      return activateEvent(fuEvent);
    }
  }

  // Brief cooldown (at least 4 games & 4 calendar days) so milestones never spam back-to-back
  const offMilestoneCooldown =
    ds.gamesSinceLastDilemma >= 4 &&
    state.currentDayIndex - ds.lastDilemmaDayIndex >= 4;

  const userGamesPlayed = userTeam.wins + userTeam.losses;

  // PRIORITY 2: Immediate Milestone Triggers
  if (offMilestoneCooldown && userPlayedGameToday) {
    // 2a. Mid-Season Evaluation (~Days 70-88, heading into Day 90 All-Star Game)
    if (
      state.currentDayIndex >= 69 &&
      state.currentDayIndex < ALL_STAR_DAY_INDEX &&
      !ds.triggeredMilestones.midSeasonCheckIn
    ) {
      ds.triggeredMilestones.midSeasonCheckIn = true;
      const ev = buildRebuildOrWinNowDilemma(state);
      if (ev) return activateEvent(ev);
    }

    // 2b. Approaching Day 100 Trade Deadline (strictly Days 90-100; NEVER after Day 100!)
    if (
      isTradeWindowOpen(state) &&
      state.currentDayIndex >= ALL_STAR_DAY_INDEX &&
      state.currentDayIndex <= TRADE_DEADLINE_DAY_INDEX &&
      !ds.triggeredMilestones.tradeDeadlinePressure
    ) {
      ds.triggeredMilestones.tradeDeadlinePressure = true;
      const ev =
        Math.random() < 0.5 &&
        state.currentDayIndex <= TRADE_DEADLINE_DAY_INDEX - 4
          ? buildOwnerBudgetOrSpendingDilemma(state)
          : buildRivalLeakDilemma(state);
      if (ev) return activateEvent(ev);
    }

    // 2c. 5-Game Losing Streak
    const streakBucket = `loseStreak_${Math.floor(state.currentDayIndex / 28)}`;
    if (
      userTeam.streakType === 'L' &&
      userTeam.streakCount >= 5 &&
      !ds.triggeredMilestones[streakBucket]
    ) {
      ds.triggeredMilestones[streakBucket] = true;
      const ev =
        ds.lastTemplateKey !== 'CLUBHOUSE_FRICTION' && Math.random() < 0.55
          ? buildClubhouseFrictionDilemma(state)
          : buildBeatReporterDilemma(state);
      if (ev) return activateEvent(ev);
    }

    // 2d. Unit Struggling -> Staff Pressure Milestone Triggers (Coach Hot Seat / Medical IL Crisis)
    const unitMetrics = computeTeamUnitMetrics(userTeam, state);
    const coachHotSeatBucket = `staffCoachHot_${Math.floor(state.currentDayIndex / 42)}`;
    if (
      userGamesPlayed >= 14 &&
      !ds.triggeredMilestones[coachHotSeatBucket] &&
      ((unitMetrics.totalOuts >= 90 && unitMetrics.teamEra >= 4.75) ||
        (unitMetrics.totalAb >= 120 && unitMetrics.teamOps <= 0.675) ||
        getSafeStaffFanSentiment(userTeam.staff?.pitchingCoach) < 35 ||
        getSafeStaffFanSentiment(userTeam.staff?.hittingCoach) < 35)
    ) {
      ds.triggeredMilestones[coachHotSeatBucket] = true;
      const ev = buildFireCoachDemandsDilemma(state);
      if (ev) return activateEvent(ev);
    }

    const medicalCrisisBucket = `staffMedCrisis_${Math.floor(state.currentDayIndex / 45)}`;
    if (
      userGamesPlayed >= 12 &&
      unitMetrics.plbIlCount >= 2 &&
      !ds.triggeredMilestones[medicalCrisisBucket]
    ) {
      ds.triggeredMilestones[medicalCrisisBucket] = true;
      const ev = buildMedicalStaffScrutinyDilemma(state);
      if (ev) return activateEvent(ev);
    }

    // 2e. Star Player Slump
    if (userGamesPlayed >= 18) {
      const slumping = findSlumpingStar(userTeam);
      if (slumping && !ds.triggeredMilestones[`starSlump_${slumping.id}`]) {
        ds.triggeredMilestones[`starSlump_${slumping.id}`] = true;
        const ev = buildBeatReporterDilemma(state, slumping);
        if (ev) return activateEvent(ev);
      }
    }
  }

  // PRIORITY 3: Regular Pacing (Every 10 to 15 simulated games of the user's club)
  if (userPlayedGameToday && ds.gamesSinceLastDilemma >= ds.nextDilemmaGap) {
    const builders: Array<{key: string; build: () => DilemmaEvent | null}> = [
      {
        key: 'STAFF_FIRE_COACH_DEMANDS',
        build: () => buildFireCoachDemandsDilemma(state),
      },
      {
        key: 'STAFF_MANAGER_STRATEGY_CLASH',
        build: () => buildManagerStrategyClashDilemma(state),
      },
      {
        key: 'STAFF_MEDICAL_SCRUTINY',
        build: () => buildMedicalStaffScrutinyDilemma(state),
      },
      {key: 'CLUBHOUSE_PLAYING_TIME', build: () => buildPlayingTimeDilemma(state)},
      {key: 'CLUBHOUSE_FRICTION', build: () => buildClubhouseFrictionDilemma(state)},
      {
        key: 'CLUBHOUSE_CONTRACT_ULTIMATUM',
        build: () => buildContractUltimatumDilemma(state),
      },
      {
        key: 'OWNER_BUDGET_OR_SPENDING',
        build: () => buildOwnerBudgetOrSpendingDilemma(state),
      },
      {
        key: 'OWNER_SPONSOR_STREAK',
        build: () => buildSponsorStreakDilemma(state),
      },
      {key: 'MEDIA_BEAT_REPORTER', build: () => buildBeatReporterDilemma(state)},
      {
        key: 'MEDICAL_PLAY_THROUGH_PAIN',
        build: () => buildMedicalPainDilemma(state),
      },
      {key: 'SCOUTING_RIVAL_LEAK', build: () => buildRivalLeakDilemma(state)},
    ];

    // Avoid repeating the exact same dilemma back-to-back & block trade-specific dilemmas after Day 100
    const tradeOpen = isTradeWindowOpen(state);
    const eligible = builders.filter((b) => {
      if (b.key === ds.lastTemplateKey) return false;
      if (!tradeOpen && b.key === 'SCOUTING_RIVAL_LEAK') {
        return false;
      }
      if (
        b.key === 'OWNER_BUDGET_OR_SPENDING' &&
        !tradeOpen &&
        state.currentDayIndex > TRADE_DEADLINE_DAY_INDEX
      ) {
        return false;
      }
      if (
        b.key === 'OWNER_BUDGET_OR_SPENDING' &&
        (ds.lastTemplateKey === 'OWNER_BUDGET_CUTS' ||
          ds.lastTemplateKey === 'OWNER_SPENDING_PUSH')
      ) {
        return false;
      }
      if (
        b.key === 'OWNER_SPONSOR_STREAK' &&
        ds.pendingFollowUps.some((f) => f.type === 'SPONSOR_WIN_STREAK')
      ) {
        return false;
      }
      return true;
    });

    const shuffled = [...eligible].sort(() => Math.random() - 0.5);
    for (const candidate of shuffled) {
      const ev = candidate.build();
      if (ev) return activateEvent(ev);
    }
  }

  return null;
}

// ============================================================================
// RESOLUTION ENGINE (EXACT MECHANICAL EFFECTS + VISIBLE DELTA PILLS)
// ============================================================================

function applyCashDelta(
  team: Team,
  deltaM: number,
  deltas: DilemmaDeltaPill[],
  labelSuffix = 'Budget',
): void {
  if (Math.abs(deltaM) < 0.001) return;
  team.finances.cashReserve = round2(team.finances.cashReserve + deltaM);
  deltas.push({
    label: `${formatCreditsM(deltaM, true)} ${labelSuffix}`,
    tone: deltaM > 0 ? 'positive' : 'negative',
  });
}

function applyPerceptionDelta(
  state: SeasonState,
  delta: number,
  reason: string,
  deltas: DilemmaDeltaPill[],
): void {
  if (delta === 0 || !state.gmProfile) return;
  const res = applyGMPerceptionDelta(state, {
    rawDelta: delta,
    category: 'DILEMMA',
    badgeLabel: 'DILEMMA',
    reason,
  });
  if (res.actualDelta !== 0) {
    deltas.push({
      label: `${res.actualDelta > 0 ? '+' : ''}${res.actualDelta} GM Perception`,
      tone: res.actualDelta > 0 ? 'positive' : 'negative',
    });
  } else if (res.stalled && delta > 0) {
    deltas.push({
      label: 'GM Perception Stalled (W-L)',
      tone: 'neutral',
    });
  }
}

function applyPlayerMoraleDelta(
  player: Player | null,
  delta: number,
  deltas: DilemmaDeltaPill[],
  labelPrefix?: string,
): void {
  if (!player || delta === 0) return;
  const base = typeof player.morale === 'number' ? player.morale : 65;
  player.morale = clampNum(base + delta, 10, 100);
  const shortLast = player.name.split(' ').slice(-1)[0] || player.name;
  deltas.push({
    label: `${delta > 0 ? '+' : ''}${delta}% ${labelPrefix ?? shortLast} Morale`,
    tone: delta > 0 ? 'positive' : 'negative',
  });
}

function applyPlayerFanSentimentPill(
  player: Player | null,
  delta: number,
  deltas: DilemmaDeltaPill[],
  labelPrefix?: string,
): void {
  if (!player || delta === 0) return;
  applyPlayerFanSentimentDelta(player, delta);
  const shortLast = player.name.split(' ').slice(-1)[0] || player.name;
  deltas.push({
    label: `${delta > 0 ? '+' : ''}${delta}% ${labelPrefix ?? shortLast} Fan Sentiment`,
    tone: delta > 0 ? 'positive' : 'negative',
  });
}

function applyStaffMoralePill(
  member: StaffMember | null | undefined,
  delta: number,
  deltas: DilemmaDeltaPill[],
  labelPrefix?: string,
): void {
  if (!member || member.vacant || delta === 0) return;
  applyStaffMoraleDeltaValue(member, delta);
  const shortLast = member.name.split(' ').slice(-1)[0] || member.name;
  deltas.push({
    label: `${delta > 0 ? '+' : ''}${delta}% ${labelPrefix ?? shortLast} Morale`,
    tone: delta > 0 ? 'positive' : 'negative',
  });
}

function applyStaffFanSentimentPill(
  member: StaffMember | null | undefined,
  delta: number,
  deltas: DilemmaDeltaPill[],
  team?: Team | null,
  state?: SeasonState,
  labelPrefix?: string,
): void {
  if (!member || member.vacant || delta === 0) return;
  applyStaffFanSentimentDelta(member, delta);
  if (team) {
    member.fanPulse = buildStaffFanPulse(member, team, state);
  }
  const shortLast = member.name.split(' ').slice(-1)[0] || member.name;
  deltas.push({
    label: `${delta > 0 ? '+' : ''}${delta}% ${labelPrefix ?? shortLast} Fan Sentiment`,
    tone: delta > 0 ? 'positive' : 'negative',
  });
}

function applyVeteranRosterMoraleDelta(
  team: Team,
  delta: number,
  deltas: DilemmaDeltaPill[],
): void {
  if (delta === 0) return;
  let affected = 0;
  for (const p of team.roster) {
    if (p.age >= 29) {
      const base = typeof p.morale === 'number' ? p.morale : 65;
      p.morale = clampNum(base + delta, 10, 100);
      affected++;
    }
  }
  if (affected === 0) {
    for (const p of team.roster.slice(0, 6)) {
      const base = typeof p.morale === 'number' ? p.morale : 65;
      p.morale = clampNum(base + delta, 10, 100);
    }
  }
  deltas.push({
    label: `${delta > 0 ? '+' : ''}${delta}% Veteran Player Morale`,
    tone: delta > 0 ? 'positive' : 'negative',
  });
}

function promotePlayerIntoStartingRole(
  team: Team,
  player: Player,
  forcedBucket?: PlayingTimeRoleBucket,
): boolean {
  const bucket = forcedBucket ?? getPlayingTimeRoleBucket(player);
  const isPitcher = bucket !== 'HITTER';

  // If player is in Minor League, promote cleanly to Pro roster WITHOUT auto-demoting any Pro player!
  if (player.level === 'MILB' && Array.isArray(team.minorRoster)) {
    const mIdx = team.minorRoster.findIndex((p) => p.id === player.id);
    if (mIdx >= 0) {
      team.minorRoster.splice(mIdx, 1);
      player.level = 'PLB';
      player.restDays = 5;
      team.roster.push(player);
    }
  }

  if (bucket === 'HITTER') {
    if (player.lineupSlot === null) {
      const starters = team.roster
        .filter((p) => p.lineupSlot !== null && p.id !== player.id)
        .sort((a, b) => a.overall - b.overall);
      const replaced =
        starters.find((s) => s.position === player.position) ??
        starters.find((s) =>
          areCompatibleHitterPositions(player.position, s.position),
        ) ??
        starters[0];
      if (replaced) {
        const slot = replaced.lineupSlot;
        replaced.lineupSlot = null;
        replaced.role = 'BENCH';
        player.lineupSlot = slot;
        player.role = 'STARTER';
      }
    }
  } else if (bucket === 'SP') {
    if (player.role !== 'SP' || player.rotationSlot === null) {
      const activeRotSps = team.roster
        .filter(
          (p) =>
            p.role === 'SP' &&
            p.id !== player.id &&
            typeof p.rotationSlot === 'number' &&
            p.rotationSlot >= 1 &&
            p.rotationSlot <= 5,
        )
        .sort((a, b) => a.overall - b.overall);
      const weakSp = activeRotSps[0];
      if (weakSp && activeRotSps.length >= 5) {
        const slot = weakSp.rotationSlot ?? 5;
        // Never convert an SP to RP — move weakSp cleanly into long-relief bullpen while preserving SP role!
        weakSp.rotationSlot = null;
        player.role = 'SP';
        player.position = 'SP';
        player.rotationSlot = slot;
        player.bullpenSlot = null;
      } else {
        const usedSlots = new Set(activeRotSps.map((p) => p.rotationSlot));
        let openSlot = 1;
        while (usedSlots.has(openSlot) && openSlot <= 5) openSlot++;
        player.role = 'SP';
        player.position = 'SP';
        player.rotationSlot = openSlot <= 5 ? openSlot : null;
        player.bullpenSlot = null;
      }
    }
  } else {
    // RELIEVER: keep reliever role (CL or RP) and prioritize top high-leverage bullpen slot
    const otherRelievers = team.roster
      .filter(
        (p) => (p.role === 'CL' || p.role === 'RP') && p.id !== player.id,
      )
      .sort((a, b) => (a.bullpenSlot ?? 99) - (b.bullpenSlot ?? 99));
    if (player.role !== 'CL') {
      player.role = 'RP';
      player.position = 'RP';
    }
    player.rotationSlot = null;
    player.bullpenSlot = 1;
    otherRelievers.forEach((rp, idx) => {
      rp.bullpenSlot = idx + 2;
    });
  }

  recalcTeamRatingsLite(team);
  return true;
}

function boostPlayerCoreSkill(player: Player, amount: number): void {
  const isPitcher =
    player.role === 'SP' || player.role === 'RP' || player.role === 'CL';
  if (!isPitcher) {
    player.contact = clampNum(player.contact + amount, 20, 99);
    player.power = clampNum(player.power + amount, 20, 99);
  } else {
    player.velocity = clampNum(player.velocity + amount, 20, 99);
    player.control = clampNum((player.control ?? player.velocity) + amount, 20, 99);
    player.movement = clampNum(
      Math.round(getPitcherMovement(player)) + amount,
      20,
      99,
    );
  }
  player.overall = recalcPlayerOverall(player);
}

export function resolveActiveDilemma(
  state: SeasonState,
  choiceKey: 'A' | 'B' | 'C',
): ResolvedDilemma | null {
  hydrateSeasonDilemmaState(state);
  const ds = state.dilemmaState!;
  const ev = ds.activeDilemma;
  if (!ev) return null;

  const team = state.teams[state.userTeamId];
  if (!team) return null;

  const chosenOption =
    ev.choices.find((c) => c.key === choiceKey) ?? ev.choices[0];
  const subjectPlayer = findPlayerById(team, ev.subjectPlayerId);
  const secondaryPlayer = findPlayerById(team, ev.secondaryPlayerId);

  const deltas: DilemmaDeltaPill[] = [];
  let fanD = 0;
  let moraleD = 0;
  let ownerD = 0;
  let outcomeText = '';
  const styleAdds: Partial<Record<DilemmaStyleKey, number>> = {};

  const pushPulsePills = () => {
    if (fanD !== 0) {
      deltas.push({
        label: `${fanD > 0 ? '+' : ''}${fanD}% Fan Approval`,
        tone: fanD > 0 ? 'positive' : 'negative',
      });
    }
    if (moraleD !== 0) {
      deltas.push({
        label: `${moraleD > 0 ? '+' : ''}${moraleD}% Team Morale`,
        tone: moraleD > 0 ? 'positive' : 'negative',
      });
    }
    if (ownerD !== 0) {
      deltas.push({
        label: `${ownerD > 0 ? '+' : ''}${ownerD}% Owner Confidence`,
        tone: ownerD > 0 ? 'positive' : 'negative',
      });
    }
  };

  switch (ev.templateKey) {
    case 'CLUBHOUSE_PLAYING_TIME': {
      const pName = subjectPlayer?.name ?? ev.speakerName;
      const bucket: PlayingTimeRoleBucket =
        (ev.meta?.roleBucket as PlayingTimeRoleBucket | undefined) ??
        (subjectPlayer ? getPlayingTimeRoleBucket(subjectPlayer) : 'HITTER');
      const competitorLabel = String(
        ev.meta?.competitorLabel ??
          (secondaryPlayer
            ? `${secondaryPlayer.position} ${secondaryPlayer.name}`
            : bucket === 'SP'
              ? 'younger rotation arms'
              : bucket === 'RELIEVER'
                ? 'younger bullpen arms'
                : 'younger bats pushing for lineup time'),
      );
      const posLabel = String(
        ev.meta?.positionLabel ?? subjectPlayer?.position ?? 'DH',
      );

      if (choiceKey === 'A') {
        if (subjectPlayer) {
          promotePlayerIntoStartingRole(team, subjectPlayer, bucket);
        }
        fanD = -12;
        applyPlayerMoraleDelta(subjectPlayer, 15, deltas);
        applyPlayerFanSentimentPill(subjectPlayer, -12, deltas);
        styleAdds.playerFriendly = 2;
        deltas.push({
          label:
            bucket === 'SP'
              ? 'Rotation Spot Guaranteed'
              : bucket === 'RELIEVER'
                ? 'High-Leverage Role Assigned'
                : 'Starting Lineup Assigned',
          tone: 'gold',
        });
        deltas.push({label: 'Promise Tracked (14d)', tone: 'neutral'});
        ds.pendingFollowUps.push({
          id: `fu_pt_${state.currentDayIndex}_${Date.now()}`,
          type: 'PLAYING_TIME_PROMISE',
          createdDayIndex: state.currentDayIndex,
          createdDateStr: ev.dateStr,
          triggerDayIndex: state.currentDayIndex + randBetween(12, 15),
          playerId: subjectPlayer?.id,
          playerName: pName,
          baselineValue: Number(ev.meta?.baselineGames ?? 0),
          meta: {roleBucket: bucket},
        });
        outcomeText =
          bucket === 'SP'
            ? `You caved in and guaranteed ${pName}'s spot in the 5-man rotation. He's thrilled personally (+15% Morale), but fans hate protecting starting rotation turns over ${competitorLabel} (-12% Fan Sentiment, -12% Fan Approval).`
            : bucket === 'RELIEVER'
              ? `You caved in and guaranteed ${pName} late-inning high-leverage bullpen spots. He's thrilled personally (+15% Morale), but fans hate seeing bullpen leverage handed out over ${competitorLabel} (-12% Fan Sentiment, -12% Fan Approval).`
              : `You caved in and guaranteed ${pName} everyday starts at ${posLabel}. He's thrilled personally (+15% Morale), but fans hate seeing lineup starts handed out over ${competitorLabel} (-12% Fan Sentiment, -12% Fan Approval).`;
      } else if (choiceKey === 'B') {
        fanD = 8;
        ownerD = 3;
        applyPlayerMoraleDelta(subjectPlayer, -15, deltas);
        applyPlayerFanSentimentPill(
          secondaryPlayer ?? subjectPlayer,
          10,
          deltas,
        );
        styleAdds.fanPleaser = 1;
        styleAdds.ownerAligned = 1;
        outcomeText =
          bucket === 'SP'
            ? `You held the line and kept starting rotation turns merit-based (-15% Morale). Hometown fans cheered giving ${competitorLabel} rotation turns (+10% Fan Sentiment, +8% Fan Approval)!`
            : bucket === 'RELIEVER'
              ? `You held the line and kept bullpen leverage strictly merit-based (-15% Morale). Hometown fans cheered giving ${competitorLabel} late-inning shots (+10% Fan Sentiment, +8% Fan Approval)!`
              : `You held the line and told ${pName} to earn everyday lineup starts on merit (-15% Morale). Hometown fans cheered prioritizing ${competitorLabel} (+10% Fan Sentiment, +8% Fan Approval)!`;
      } else {
        ownerD = 4;
        if (subjectPlayer) {
          subjectPlayer.onTradeBlock = true;
        }
        applyPlayerMoraleDelta(subjectPlayer, -18, deltas);
        applyPlayerFanSentimentPill(subjectPlayer, -6, deltas);
        applyPerceptionDelta(
          state,
          3,
          `Placed ${pName} on trade block proactively`,
          deltas,
        );
        styleAdds.ruthless = 2;
        outcomeText = `Putting ${pName} on the trade block sparked public drama (-18% Morale, -6% Fan Sentiment), though rival GMs and ownership respected your firm leverage (+3 GM Perception).`;
      }
      break;
    }

    case 'CLUBHOUSE_FRICTION': {
      const starName = subjectPlayer?.name ?? 'your star';
      const grittyName = secondaryPlayer?.name ?? 'your fan favorite';
      if (choiceKey === 'A') {
        applyCashDelta(team, 0.15, deltas, 'Budget');
        moraleD = -8;
        ownerD = 6;
        styleAdds.ruthless = 2;
        styleAdds.ownerAligned = 1;
        outcomeText = `Both ${starName} and ${grittyName} were fined 75K CR apiece (+150K CR Budget). Ownership praised your discipline (+6% Owner Confidence), though the clubhouse cooled (-8% Team Morale).`;
      } else if (choiceKey === 'B') {
        applyCashDelta(team, -0.15, deltas, 'Budget');
        moraleD = 10;
        applyPlayerFanSentimentPill(subjectPlayer, 6, deltas);
        applyPlayerFanSentimentPill(secondaryPlayer, 6, deltas);
        styleAdds.playerFriendly = 2;
        styleAdds.fanPleaser = 1;
        outcomeText = `You funded a 150K CR team-bonding dinner. ${starName} and ${grittyName} buried the hatchet (+10% Team Morale, +6% Fan Sentiment for both)!`;
      } else {
        fanD = -8;
        applyPlayerMoraleDelta(subjectPlayer, 16, deltas);
        applyPlayerFanSentimentPill(subjectPlayer, -22, deltas);
        applyPlayerMoraleDelta(secondaryPlayer, -14, deltas);
        applyPlayerFanSentimentPill(secondaryPlayer, 10, deltas);
        styleAdds.ruthless = 1;
        outcomeText = `Siding with high-ego ${starName} boosted his personal ego (+16% Morale), but hometown fans erupted against him (-22% Fan Sentiment, -8% Fan Approval) while rallying behind gritty ${grittyName} (+10% Fan Sentiment, -14% Morale)!`;
      }
      break;
    }

    case 'CLUBHOUSE_CONTRACT_ULTIMATUM': {
      const pName = subjectPlayer?.name ?? ev.speakerName;
      const sal = Number(ev.meta?.proposedSal ?? 8.0);
      const yrs = Number(ev.meta?.proposedYears ?? 3);
      const isBeloved =
        Boolean(ev.meta?.isBeloved) || isFanFavoritePlayer(subjectPlayer);
      const isOverpayRisk = Boolean(ev.meta?.isOverpayRisk) && !isBeloved;
      const curSentiment = getSafeFanSentiment(subjectPlayer);

      if (choiceKey === 'A') {
        const extRes = subjectPlayer
          ? appendPlayerContractExtension(
              subjectPlayer,
              sal,
              yrs,
              state.year,
              state.currentDayIndex,
            )
          : null;
        if (subjectPlayer && isOverpayRisk) {
          subjectPlayer.badContractFlag = true;
        }
        const kickInPayroll = extRes
          ? getTeamPayrollForOffset(team, extRes.baseYears)
          : getTeamPayroll(team);
        const overCap = kickInPayroll > team.finances.salaryBudget;
        const startsNote = extRes && extRes.baseYears > 0 ? ` (${extRes.startsYear})` : '';
        applyPlayerMoraleDelta(subjectPlayer, 18, deltas);
        deltas.push({
          label: `Extended +${yrs}y · ${formatCreditsM(sal)}/yr${startsNote}`,
          tone: 'gold',
        });

        if (isOverpayRisk) {
          fanD = -6;
          ownerD = overCap ? -6 : -2;
          applyPlayerFanSentimentPill(subjectPlayer, -10, deltas);
          deltas.push({label: 'Bad Contract! Risk (14d)', tone: 'negative'});
          ds.pendingFollowUps.push({
            id: `fu_bc_${state.currentDayIndex}_${Date.now()}`,
            type: 'BAD_CONTRACT_BACKLASH',
            createdDayIndex: state.currentDayIndex,
            createdDateStr: ev.dateStr,
            triggerDayIndex: state.currentDayIndex + randBetween(12, 15),
            playerId: subjectPlayer?.id,
            playerName: pName,
          });
          styleAdds.playerFriendly = 2;
          outcomeText = `${pName} happily signed the +${yrs}-yr, ${formatCreditsM(sal)}/yr extension${extRes && extRes.baseYears > 0 ? ` starting ${extRes.startsYear} (${state.year} stays ${formatCreditsM(extRes.baseCurrentSalaryM)})` : ''} (+18% Morale), but fans immediately questioned the overpay (-10% Fan Sentiment, -6% Fan Approval). If his stats slump, a "Bad Contract!" firestorm awaits!`;
        } else {
          fanD = 12;
          moraleD = 5;
          ownerD = overCap ? -4 : 2;
          applyPlayerFanSentimentPill(subjectPlayer, 10, deltas);
          styleAdds.playerFriendly = 2;
          styleAdds.fanPleaser = 2;
          outcomeText = `Beloved ${pName} inked a +${yrs}-year, ${formatCreditsM(sal)}/yr extension${extRes && extRes.baseYears > 0 ? ` kicking in ${extRes.startsYear} after his current deal` : ''}! Both the clubhouse (+18% Morale) and hometown fans (+10% Fan Sentiment, +12% Fan Approval) erupted in celebration!`;
        }
      } else if (choiceKey === 'B') {
        ownerD = 6;
        applyPlayerMoraleDelta(subjectPlayer, -12, deltas);
        deltas.push({label: 'Follow-Up in 14 Days', tone: 'neutral'});
        styleAdds.ownerAligned = 1;
        ds.pendingFollowUps.push({
          id: `fu_ext_${state.currentDayIndex}_${Date.now()}`,
          type: 'OFFSEASON_EXT_CHECK',
          createdDayIndex: state.currentDayIndex,
          createdDateStr: ev.dateStr,
          triggerDayIndex: state.currentDayIndex + randBetween(12, 15),
          playerId: subjectPlayer?.id,
          playerName: pName,
          meta: {proposedSal: sal, proposedYears: yrs},
        });
        outcomeText = `You held firm and deferred contract talks until the offseason (-12% Morale, +6% Owner Confidence). His agent will follow up in two weeks.`;
      } else {
        applyPlayerMoraleDelta(subjectPlayer, -20, deltas);
        styleAdds.ruthless = 2;
        if (isBeloved) {
          fanD = -14;
          ownerD = 4;
          if (state.pulse) {
            state.pulse.departureDemandPenaltyUntilDay =
              state.currentDayIndex + 14;
          }
          deltas.push({label: 'Ticket-Demand Dip (14d)', tone: 'negative'});
          outcomeText = `Fans Outraged as Beloved ${pName} Departs the long-term plans! Shopping a Fan Favorite infuriated both ${pName} (-20% Morale) and the fanbase (-14% Fan Approval & ticket-demand dip).`;
        } else if (curSentiment < 55) {
          fanD = 10;
          ownerD = 6;
          styleAdds.fanPleaser = 1;
          outcomeText = `Refusing ${pName}'s ultimatum upset him (-20% Morale), but hometown fans cheered moving on from a divisive/booed contract (+10% Fan Approval, +6% Owner Confidence)!`;
        } else {
          ownerD = 6;
          applyPerceptionDelta(
            state,
            3,
            `Held firm on ${pName} contract ultimatum`,
            deltas,
          );
          outcomeText = `You refused mid-season contract pressure (-20% Morale). Ownership admired your leverage discipline (+6% Owner Confidence).`;
        }
      }
      break;
    }

    case 'OWNER_SPENDING_PUSH': {
      if (choiceKey === 'A') {
        applyCashDelta(team, 2.0, deltas, 'Cash Injection');
        fanD = 6;
        ownerD = 5;
        deltas.push({label: '78+ OVR Audit (14d)', tone: 'gold'});
        styleAdds.ownerAligned = 1;
        styleAdds.fanPleaser = 1;
        ds.pendingFollowUps.push({
          id: `fu_own_inj_${state.currentDayIndex}_${Date.now()}`,
          type: 'OWNER_DEADLINE_INJECTION',
          createdDayIndex: state.currentDayIndex,
          createdDateStr: ev.dateStr,
          triggerDayIndex: state.currentDayIndex + 14,
          targetValue: 78,
          initialRosterIds: team.roster.map((p) => p.id),
        });
        outcomeText = `Ownership wired +2.0M CR straight into your Operating Cash Reserve! Acquire a 78+ OVR impact player via Trade Machine or Free Agents within 14 days to pass the boardroom audit.`;
      } else if (choiceKey === 'B') {
        moraleD = 9;
        ownerD = 3;
        applyPerceptionDelta(state, 4, 'Backed current clubhouse over emergency cash', deltas);
        styleAdds.playerFriendly = 2;
        outcomeText = `You turned down the strings-attached cash and voiced total belief in the players on your roster. The clubhouse loved hearing your vote of confidence.`;
      } else {
        applyCashDelta(team, 0.6, deltas, 'Bullpen Fund');
        ownerD = 3;
        moraleD = 2;
        styleAdds.ownerAligned = 1;
        outcomeText = `Ownership approved a clean +600K CR reserve boost with zero trade strings attached — smart cushion for the stretch run.`;
      }
      break;
    }

    case 'OWNER_BUDGET_CUTS': {
      if (choiceKey === 'A') {
        applyCashDelta(team, 0.5, deltas, 'Operating Savings');
        ownerD = 9;
        fanD = -7;
        moraleD = -4;
        styleAdds.ownerAligned = 2;
        styleAdds.ruthless = 1;
        outcomeText = `You trimmed operating perks and saved +500K CR immediately. Ownership praised your ledger discipline, though fans noticed the pared-back ballpark atmosphere.`;
      } else if (choiceKey === 'B') {
        ownerD = -6;
        moraleD = 7;
        applyPerceptionDelta(state, 3, 'Defended long-term rebuild plan to ownership', deltas);
        styleAdds.playerFriendly = 1;
        outcomeText = `You pushed back against short-term cuts and laid out the multi-year player-development plan. Ownership stayed skeptical, but baseball ops and players rallied behind you.`;
      } else {
        applyCashDelta(team, -0.2, deltas, 'Promo Budget');
        fanD = 12;
        moraleD = 3;
        ownerD = -3;
        styleAdds.fanPleaser = 2;
        outcomeText = `Your 200K CR ballpark promo campaign sparked an instant surge in Fan Confidence (+12%) and brought noisy crowds back through the turnstiles!`;
      }
      break;
    }

    case 'OWNER_REBUILD_OR_WIN_NOW': {
      if (choiceKey === 'A') {
        const mandate = 'Win-Now Playoff Push: Contend for October';
        state.pulse.ownerMandate = mandate;
        if (state.gmProfile?.contract) {
          state.gmProfile.contract.expectation = mandate;
        }
        applyCashDelta(team, 0.5, deltas, 'Push Fund');
        fanD = 8;
        moraleD = 5;
        deltas.push({label: 'Mandate: Win-Now', tone: 'gold'});
        styleAdds.fanPleaser = 2;
        outcomeText = `You declared a Win-Now Playoff Push! Ownership released +500K CR for the stretch run and ${team.city} fans are fired up for a pennant chase.`;
      } else if (choiceKey === 'B') {
        const mandate = 'Youth Rebuild: Develop prospects & protect payroll';
        state.pulse.ownerMandate = mandate;
        if (state.gmProfile?.contract) {
          state.gmProfile.contract.expectation = mandate;
        }
        ownerD = 10;
        fanD = -8;
        applyPerceptionDelta(state, 3, 'Honest mid-season rebuild reset', deltas);
        deltas.push({label: 'Mandate: Youth Rebuild', tone: 'neutral'});
        styleAdds.ownerAligned = 2;
        styleAdds.ruthless = 1;
        outcomeText = `You leveled with Ownership and pivoted to a disciplined youth rebuild. Fans grumbled at the realistic timeline, but Ownership rewarded your candor with +10% Patience.`;
      } else {
        moraleD = 5;
        ownerD = 3;
        fanD = 2;
        deltas.push({label: 'Expectations Steady', tone: 'neutral'});
        outcomeText = `You chose to stay the course without dramatic swings. Both the clubhouse and boardroom appreciated your steady hand.`;
      }
      break;
    }

    case 'OWNER_SPONSOR_STREAK': {
      if (choiceKey === 'A') {
        fanD = 5;
        moraleD = 4;
        deltas.push({label: 'W5 Bounty Tracked (20d)', tone: 'gold'});
        styleAdds.fanPleaser = 1;
        ds.pendingFollowUps.push({
          id: `fu_spon_${state.currentDayIndex}_${Date.now()}`,
          type: 'SPONSOR_WIN_STREAK',
          createdDayIndex: state.currentDayIndex,
          createdDateStr: ev.dateStr,
          triggerDayIndex: state.currentDayIndex + 20,
          targetValue: 5,
          maxStreakAchieved:
            team.streakType === 'W' ? team.streakCount : 0,
        });
        outcomeText = `The +1.2M CR 5-Game Win Streak Challenge is LIVE! String together 5 straight wins within the next 20 days to claim the massive sponsor payout.`;
      } else if (choiceKey === 'B') {
        applyCashDelta(team, 0.25, deltas, 'Sponsor Deal');
        ownerD = 4;
        styleAdds.ownerAligned = 1;
        outcomeText = `You locked in the guaranteed +250K CR outfield banner package — steady, risk-free revenue for the ledger.`;
      } else {
        moraleD = 6;
        applyPerceptionDelta(state, 2, 'Kept clubhouse focused over sponsor stunt', deltas);
        styleAdds.playerFriendly = 1;
        outcomeText = `You politely declined the streak gimmick so the players could focus strictly on winning ballgames one pitch at a time.`;
      }
      break;
    }

    case 'MEDIA_BEAT_REPORTER': {
      const below500 = team.wins < team.losses;
      if (choiceKey === 'A') {
        moraleD = 10;
        fanD = 4;
        ownerD = below500 ? -4 : 2;
        styleAdds.playerFriendly = 2;
        outcomeText = `Your fiery defense of the clubhouse dominated local sports radio. Players ran through walls for you at pregame stretch (+10% Team Morale).`;
      } else if (choiceKey === 'B') {
        ownerD = 7;
        moraleD = -8;
        fanD = -2;
        applyPerceptionDelta(state, 3, 'Set tough public accountability bar', deltas);
        styleAdds.ruthless = 2;
        styleAdds.ownerAligned = 1;
        outcomeText = `You put the clubhouse squarely on notice before the cameras. Ownership appreciated the urgency, though several veterans bristled at the public heat.`;
      } else {
        fanD = 6;
        moraleD = 2;
        applyPerceptionDelta(state, 3, 'Handled media ambush with executive poise', deltas);
        styleAdds.fanPleaser = 2;
        outcomeText = `You sidestepped the trap smoothly with poise and humor, winning over both the beat writers and the ${team.city} fanbase.`;
      }
      break;
    }

    case 'MEDICAL_PLAY_THROUGH_PAIN': {
      const pName = subjectPlayer?.name ?? ev.speakerName;
      if (choiceKey === 'A') {
        if (subjectPlayer) {
          subjectPlayer.injury = {
            type: 'Minor Soreness (Precautionary 10-Day IL)',
            daysRemaining: 10,
            totalDays: 10,
            injuredOnDate: ev.dateStr,
          };
        }
        moraleD = 4;
        fanD = -3;
        applyPlayerMoraleDelta(subjectPlayer, 8, deltas);
        applyPerceptionDelta(state, 3, `Protected ${pName} with precautionary 10-Day IL`, deltas);
        deltas.push({label: '10-Day IL', tone: 'negative'});
        styleAdds.playerFriendly = 2;
        outcomeText = `You placed ${pName} on the 10-Day IL as a precaution (lineup auto-adjusted cleanly). He thanked you for protecting his long-term health.`;
      } else if (choiceKey === 'B') {
        if (subjectPlayer) {
          if (typeof subjectPlayer.baseStaminaBeforeFatigue !== 'number') {
            subjectPlayer.baseStaminaBeforeFatigue = subjectPlayer.stamina;
          }
          subjectPlayer.stamina = Math.max(
            30,
            Math.round(subjectPlayer.baseStaminaBeforeFatigue * 0.8),
          );
          subjectPlayer.fatiguedUntilDay = state.currentDayIndex + 14;
        }
        fanD = 4;
        deltas.push({label: '80% Stamina Cap (14d)', tone: 'gold'});
        deltas.push({label: 'Medical Outcome in 14d', tone: 'neutral'});
        styleAdds.ruthless = 1;
        ds.pendingFollowUps.push({
          id: `fu_pain_${state.currentDayIndex}_${Date.now()}`,
          type: 'PLAY_THROUGH_PAIN',
          createdDayIndex: state.currentDayIndex,
          createdDateStr: ev.dateStr,
          triggerDayIndex: state.currentDayIndex + randBetween(11, 14),
          playerId: subjectPlayer?.id,
          playerName: pName,
        });
        outcomeText = `You cleared ${pName} to play through the discomfort at ~80% stamina. Trainers will monitor him closely over the next two weeks — hold your breath!`;
      } else {
        applyCashDelta(team, -0.25, deltas, 'Medical Therapy');
        if (subjectPlayer) {
          subjectPlayer.restDays = 5;
        }
        moraleD = 5;
        fanD = 2;
        applyPlayerMoraleDelta(subjectPlayer, 6, deltas);
        deltas.push({label: 'Cleared Healthy', tone: 'positive'});
        styleAdds.playerFriendly = 1;
        styleAdds.fanPleaser = 1;
        outcomeText = `The 250K CR specialist sports-science regimen worked wonders — ${pName} stayed active, rested, and pain-free without missing a game.`;
      }
      break;
    }

    // --- STAFF-FOCUSED FRONT OFFICE DECISION RESOLUTIONS ---
    case 'STAFF_FIRE_COACH_DEMANDS': {
      const targetRole =
        (ev.meta?.targetRole as StaffRole) ??
        ev.subjectStaffRole ??
        'PITCHING_COACH';
      const coach = getStaffByRole(team.staff, targetRole);
      const roleLabel =
        targetRole === 'PITCHING_COACH' ? 'Pitching Coach' : 'Hitting Coach';
      const coachName = coach?.name ?? ev.speakerName;
      const buyoutM = round1(Number(ev.meta?.buyoutM ?? 0.5));

      if (choiceKey === 'A') {
        moraleD = 4;
        fanD = -12;
        applyStaffMoralePill(coach, 16, deltas);
        applyStaffFanSentimentPill(coach, -16, deltas, team, state);
        styleAdds.playerFriendly = 2;
        outcomeText = `You publicly stood behind ${roleLabel} ${coachName} (+16% Coach Morale, +4% Team Morale), keeping clubhouse unity intact — though furious fans tanked both ${coachName}'s standing (-16% Fan Sentiment) and overall Fan Approval (-12%).`;
      } else if (choiceKey === 'B') {
        fanD = 10;
        moraleD = -6;
        applyCashDelta(team, -buyoutM, deltas, 'Buyout');
        applyVeteranRosterMoraleDelta(team, -8, deltas);
        const {hired} = replaceStaffMemberMidSeason(state, targetRole, 62);
        deltas.push({label: 'Replaced Mid-Season', tone: 'gold'});
        if (hired) {
          deltas.push({
            label: `Hired ${hired.name} (Grd ${hired.grade} · 62% Fans)`,
            tone: 'neutral',
          });
        }
        styleAdds.fanPleaser = 2;
        styleAdds.ruthless = 1;
        outcomeText = `GM takes action! You fired ${coachName} (${formatCreditsM(buyoutM)} buyout) and immediately hired ${roleLabel} ${hired?.name ?? 'a fresh replacement'} (Grade ${hired?.grade ?? 64}, fresh 62% Fan Sentiment). Fans cheered (+10% Fan Approval), while loyal veterans took a temporary morale dip (-8% Veteran Morale, -6% Team Morale).`;
      } else {
        ownerD = 4;
        fanD = 3;
        applyStaffMoralePill(coach, -12, deltas);
        deltas.push({label: '14-Day Unit Review', tone: 'gold'});
        styleAdds.ownerAligned = 1;
        styleAdds.ruthless = 1;
        ds.pendingFollowUps.push({
          id: `fu_coach_${state.currentDayIndex}_${Date.now()}`,
          type: 'COACH_ON_NOTICE',
          createdDayIndex: state.currentDayIndex,
          createdDateStr: ev.dateStr,
          triggerDayIndex: state.currentDayIndex + randBetween(12, 15),
          baselineValue: Number(ev.meta?.baselineStat ?? 0),
          meta: {targetRole},
        });
        outcomeText = `You put ${roleLabel} ${coachName} squarely on notice (-12% Coach Morale) and demanded immediate mechanical adjustments (+4% Owner Confidence, +3% Fan Approval). A formal front-office audit is set for 14 days from now.`;
      }
      break;
    }

    case 'STAFF_MANAGER_STRATEGY_CLASH': {
      const mgr = team.staff?.manager;
      const mgrName = mgr?.name ?? ev.speakerName;
      if (choiceKey === 'A') {
        moraleD = 6;
        fanD = -8;
        applyStaffMoralePill(mgr, 14, deltas, 'Manager');
        applyStaffFanSentimentPill(mgr, -12, deltas, team, state, 'Manager');
        styleAdds.playerFriendly = 2;
        outcomeText = `You backed Manager ${mgrName}'s dugout authority (+14% Manager Morale, +6% Team Morale), protecting locker-room stability even as local media and fans turned colder (-12% Manager Fan Sentiment, -8% Fan Approval).`;
      } else if (choiceKey === 'B') {
        fanD = 10;
        moraleD = -4;
        applyStaffMoralePill(mgr, -18, deltas, 'Manager');
        applyStaffFanSentimentPill(mgr, -6, deltas, team, state, 'Manager');
        styleAdds.fanPleaser = 2;
        styleAdds.ruthless = 1;
        outcomeText = `Publicly overriding Manager ${mgrName} fired up restless fans (+10% Fan Approval), but undercut your skipper badly (-18% Manager Morale, -6% Manager Fan Sentiment, -4% Team Morale).`;
      } else {
        applyStaffMoralePill(mgr, 4, deltas, 'Manager');
        applyStaffFanSentimentPill(mgr, 5, deltas, team, state, 'Manager');
        applyPerceptionDelta(
          state,
          2,
          `Aligned quietly with Manager ${mgrName} on strategy`,
          deltas,
        );
        outcomeText = `A private front-office strategy session smoothed out bullpen & lineup matchups with Manager ${mgrName} (+4% Manager Morale, +5% Manager Fan Sentiment, +2 GM Perception).`;
      }
      break;
    }

    case 'STAFF_MEDICAL_SCRUTINY': {
      const trainer = team.staff?.medicalTrainer;
      const trainerName = trainer?.name ?? ev.speakerName;
      const buyoutM = round1(Number(ev.meta?.buyoutM ?? 0.5));

      if (choiceKey === 'A') {
        fanD = -10;
        applyStaffMoralePill(trainer, 15, deltas, 'Trainer');
        applyStaffFanSentimentPill(trainer, -14, deltas, team, state, 'Trainer');
        styleAdds.playerFriendly = 1;
        outcomeText = `You defended Head Trainer ${trainerName} and the medical staff (+15% Trainer Morale), though frustrated fans grew louder about roster durability (-14% Trainer Fan Sentiment, -10% Fan Approval).`;
      } else if (choiceKey === 'B') {
        applyCashDelta(team, -0.35, deltas, 'Medical Audit');
        fanD = 10;
        if (trainer && !trainer.vacant) {
          trainer.grade = clampNum(trainer.grade + 3, 0, 100);
          deltas.push({
            label: `${trainerName} +3 Grade (Grd ${trainer.grade})`,
            tone: 'gold',
          });
        }
        applyStaffFanSentimentPill(trainer, 14, deltas, team, state, 'Trainer');
        let trimmedCount = 0;
        for (const p of [...team.roster, ...(team.minorRoster ?? [])]) {
          if (p.injury && p.injury.daysRemaining > 0) {
            p.injury.daysRemaining = Math.max(0, p.injury.daysRemaining - 2);
            if (p.injury.daysRemaining === 0) p.injury = null;
            trimmedCount++;
          }
        }
        if (trimmedCount > 0) {
          deltas.push({
            label: `-2 Days on ${trimmedCount} Active IL`,
            tone: 'positive',
          });
        }
        if (trainer && !trainer.vacant) {
          trainer.fanPulse = buildStaffFanPulse(trainer, team, state);
        }
        styleAdds.fanPleaser = 1;
        styleAdds.ownerAligned = 1;
        outcomeText = `Your 350K CR external sports-science audit & rehab upgrade energized the fanbase (+10% Fan Approval, +14% Trainer Fan Sentiment), upgraded ${trainerName}'s Grade by +3${trimmedCount > 0 ? `, and trimmed 2 days off ${trimmedCount} active IL ${trimmedCount === 1 ? 'stint' : 'stints'}` : ''}!`;
      } else {
        fanD = 8;
        applyCashDelta(team, -buyoutM, deltas, 'Buyout');
        applyVeteranRosterMoraleDelta(team, -5, deltas);
        const {hired} = replaceStaffMemberMidSeason(state, 'MEDICAL_TRAINER', 60);
        deltas.push({label: 'Replaced Mid-Season', tone: 'gold'});
        if (hired) {
          deltas.push({
            label: `Hired ${hired.name} (Grd ${hired.grade} · 60% Fans)`,
            tone: 'neutral',
          });
        }
        styleAdds.ruthless = 1;
        styleAdds.fanPleaser = 1;
        outcomeText = `You dismissed Head Trainer ${trainerName} (${formatCreditsM(buyoutM)} buyout) and hired ${hired?.name ?? 'a new Head Trainer'} (Grade ${hired?.grade ?? 64}, fresh 60% Fan Sentiment). Fans welcomed the reset (+8% Fan Approval), with a minor -5% veteran morale dip.`;
      }
      break;
    }

    case 'FOLLOWUP_COACH_ON_NOTICE_IMPROVED': {
      const role =
        (ev.meta?.targetRole as StaffRole) ??
        ev.subjectStaffRole ??
        'PITCHING_COACH';
      const coach = getStaffByRole(team.staff, role);
      const roleLabel = STAFF_ROLE_META[role]?.title ?? 'Coach';
      const coachName = coach?.name ?? ev.speakerName;
      if (choiceKey === 'A') {
        fanD = 6;
        applyStaffMoralePill(coach, 14, deltas);
        applyStaffFanSentimentPill(coach, 14, deltas, team, state);
        styleAdds.playerFriendly = 2;
        outcomeText = `Publicly crediting ${roleLabel} ${coachName}'s turnaround restored trust in the dugout (+14% Morale) and won back the stands (+14% Coach Fan Sentiment, +6% Fan Approval)!`;
      } else if (choiceKey === 'B') {
        ownerD = 4;
        applyStaffFanSentimentPill(coach, 8, deltas, team, state);
        applyPerceptionDelta(
          state,
          3,
          `Accountability mandate sparked ${roleLabel} turnaround`,
          deltas,
        );
        styleAdds.ownerAligned = 1;
        outcomeText = `Keeping standards high earned quiet boardroom and league respect (+3 GM Perception, +4% Owner Confidence, +8% Coach Fan Sentiment).`;
      } else {
        applyCashDelta(team, -0.15, deltas, 'Video Lab');
        if (coach && !coach.vacant) {
          coach.grade = clampNum(coach.grade + 2, 0, 100);
          deltas.push({
            label: `${coachName} +2 Grade (Grd ${coach.grade})`,
            tone: 'gold',
          });
        }
        applyStaffMoralePill(coach, 10, deltas);
        applyStaffFanSentimentPill(coach, 8, deltas, team, state);
        outcomeText = `Investing 150K CR in video & biomechanics tech cemented ${coachName}'s turnaround (+2 Coach Grade, +10% Coach Morale, +8% Coach Fan Sentiment)!`;
      }
      break;
    }

    case 'FOLLOWUP_COACH_ON_NOTICE_STRUGGLING': {
      const role =
        (ev.meta?.targetRole as StaffRole) ??
        ev.subjectStaffRole ??
        'PITCHING_COACH';
      const coach = getStaffByRole(team.staff, role);
      const roleLabel = STAFF_ROLE_META[role]?.title ?? 'Coach';
      const coachName = coach?.name ?? ev.speakerName;
      const buyoutM = round1(Number(ev.meta?.buyoutM ?? 0.5));
      if (choiceKey === 'A') {
        fanD = 10;
        moraleD = -4;
        applyCashDelta(team, -buyoutM, deltas, 'Buyout');
        const {hired} = replaceStaffMemberMidSeason(state, role, 62);
        deltas.push({label: 'Replaced Mid-Season', tone: 'gold'});
        if (hired) {
          deltas.push({
            label: `Hired ${hired.name} (Grd ${hired.grade} · 62% Fans)`,
            tone: 'neutral',
          });
        }
        styleAdds.fanPleaser = 2;
        styleAdds.ruthless = 1;
        outcomeText = `After the notice period expired without a turnaround, you fired ${coachName} (${formatCreditsM(buyoutM)} buyout) and hired ${roleLabel} ${hired?.name ?? 'a replacement'} (+10% Fan Approval).`;
      } else if (choiceKey === 'B') {
        fanD = -8;
        applyStaffMoralePill(coach, 10, deltas);
        applyStaffFanSentimentPill(coach, -12, deltas, team, state);
        styleAdds.playerFriendly = 1;
        outcomeText = `Giving ${coachName} until winter eased staff tension (+10% Coach Morale), but angry fans blasted the inaction (-12% Coach Fan Sentiment, -8% Fan Approval).`;
      } else {
        applyCashDelta(team, -0.2, deltas, 'Consultant');
        if (coach && !coach.vacant) {
          coach.grade = clampNum(coach.grade + 2, 0, 100);
          deltas.push({
            label: `${coachName} +2 Grade (Grd ${coach.grade})`,
            tone: 'gold',
          });
        }
        applyStaffFanSentimentPill(coach, 6, deltas, team, state);
        outcomeText = `Bringing in a 200K CR outside specialist steadied daily drills (+2 Coach Grade, +6% Coach Fan Sentiment) without a mid-season firing.`;
      }
      break;
    }

    case 'SCOUTING_RIVAL_LEAK': {
      const pName = subjectPlayer?.name ?? 'your star';
      const rivalName = String(ev.meta?.rivalName ?? 'a rival club');
      if (choiceKey === 'A') {
        fanD = 7;
        moraleD = 6;
        applyPlayerMoraleDelta(subjectPlayer, 10, deltas);
        styleAdds.playerFriendly = 2;
        styleAdds.fanPleaser = 1;
        outcomeText = `You flatly told reporters ${pName} is untouchable in ${team.city}, embarrassing ${rivalName}'s leak and lifting ${pName}'s spirits immediately.`;
      } else if (choiceKey === 'B') {
        ownerD = 5;
        applyPlayerMoraleDelta(subjectPlayer, -5, deltas);
        applyPerceptionDelta(state, 4, `Quietly evaluated trade market on ${pName}`, deltas);
        styleAdds.ownerAligned = 1;
        outcomeText = `You kept your cards close to the vest while quietly taking calls across the league. Rival executives respected your poker face.`;
      } else {
        ownerD = 3;
        moraleD = -4;
        applyPlayerMoraleDelta(subjectPlayer, -10, deltas);
        applyPerceptionDelta(state, 6, `Counter-leaked bidding war to outmaneuver ${rivalName}`, deltas);
        styleAdds.ruthless = 2;
        outcomeText = `Your counter-leak sparked a league-wide frenzy and drove asking prices sky-high (+6 GM Perception), though ${pName} didn't appreciate being used as trade bait.`;
      }
      break;
    }

    // --- FOLLOW-UP RESOLUTIONS ---
    case 'FOLLOWUP_PLAYING_TIME_KEPT': {
      const pName = subjectPlayer?.name ?? ev.speakerName;
      if (choiceKey === 'A') {
        if (subjectPlayer) {
          boostPlayerCoreSkill(subjectPlayer, 2);
          recalcTeamRatingsLite(team);
        }
        fanD = 6;
        moraleD = 6;
        deltas.push({label: `${pName} +2 Core Skill`, tone: 'positive'});
        styleAdds.playerFriendly = 2;
        outcomeText = `Keeping your word paid off massively — ${pName} surged (+2 core ratings) and became a fan favorite in ${team.city}!`;
      } else if (choiceKey === 'B') {
        if (subjectPlayer) {
          boostPlayerCoreSkill(subjectPlayer, 1);
          recalcTeamRatingsLite(team);
        }
        moraleD = 3;
        applyPerceptionDelta(state, 3, `Guided ${pName}'s steady breakout`, deltas);
        deltas.push({label: `${pName} +1 Core Skill`, tone: 'positive'});
        outcomeText = `${pName} kept his head down, gained +1 to his core tools, and reinforced your reputation as a steady developer of talent.`;
      } else {
        applyPerceptionDelta(state, 5, `Leveraged ${pName}'s breakout value`, deltas);
        applyPlayerMoraleDelta(subjectPlayer, -6, deltas);
        ownerD = 4;
        styleAdds.ruthless = 2;
        outcomeText = `You immediately floated ${pName}'s breakout tape to scouts across the league, boosting your trade leverage.`;
      }
      break;
    }

    case 'FOLLOWUP_PLAYING_TIME_BROKEN': {
      const pName = subjectPlayer?.name ?? ev.speakerName;
      const bucket: PlayingTimeRoleBucket =
        (ev.meta?.roleBucket as PlayingTimeRoleBucket | undefined) ??
        (subjectPlayer ? getPlayingTimeRoleBucket(subjectPlayer) : 'HITTER');
      if (choiceKey === 'A') {
        if (subjectPlayer) {
          promotePlayerIntoStartingRole(team, subjectPlayer, bucket);
        }
        moraleD = -2;
        applyPlayerMoraleDelta(subjectPlayer, 4, deltas);
        applyPerceptionDelta(state, -2, `Walked back broken promise to ${pName}`, deltas);
        deltas.push({
          label:
            bucket === 'SP'
              ? 'Slotted Into Rotation'
              : bucket === 'RELIEVER'
                ? 'High-Leverage Role Restored'
                : 'Inserted Into Lineup',
          tone: 'gold',
        });
        styleAdds.playerFriendly = 1;
        outcomeText =
          bucket === 'SP'
            ? `You owned the miscommunication and slotted ${pName} straight into the 5-man rotation, cooling the trade request before it fractured the room.`
            : bucket === 'RELIEVER'
              ? `You owned the miscommunication and restored ${pName} to high-leverage late-inning relief, cooling the trade request before it fractured the room.`
              : `You owned the miscommunication and put ${pName} straight into the starting lineup, cooling the trade request before it fractured the room.`;
      } else if (choiceKey === 'B') {
        applyCashDelta(team, 0.1, deltas, 'Fine');
        moraleD = -10;
        ownerD = 5;
        applyPlayerMoraleDelta(subjectPlayer, -15, deltas);
        styleAdds.ruthless = 2;
        outcomeText = `You fined ${pName} 100K CR for airing dirty laundry. The clubhouse went ice cold, though Ownership backed your authority.`;
      } else {
        fanD = -5;
        ownerD = 4;
        moraleD = -4;
        applyPerceptionDelta(state, 3, `Handled ${pName} trade demand professionally`, deltas);
        outcomeText = `You granted ${pName}'s camp permission to explore deals via the Trade Machine, minimizing locker-room fallout.`;
      }
      break;
    }

    case 'FOLLOWUP_PLAY_THROUGH_PAIN_INJURY': {
      const pName = subjectPlayer?.name ?? ev.speakerName;
      if (choiceKey === 'A') {
        applyCashDelta(team, -0.2, deltas, 'Rehab');
        if (subjectPlayer) {
          subjectPlayer.injury = {
            type: 'Aggravated Grade-2 Strain (Specialist Rehab)',
            daysRemaining: 15,
            totalDays: 15,
            injuredOnDate: ev.dateStr,
          };
        }
        moraleD = -2;
        deltas.push({label: '15-Day IL (6d Saved)', tone: 'gold'});
        styleAdds.playerFriendly = 2;
        outcomeText = `You stepped up to fund specialist rehab (-200K CR), trimming ${pName}'s recovery from 21 down to 15 days.`;
      } else if (choiceKey === 'B') {
        if (subjectPlayer) {
          subjectPlayer.injury = {
            type: 'Aggravated Grade-2 Strain',
            daysRemaining: 21,
            totalDays: 21,
            injuredOnDate: ev.dateStr,
          };
        }
        moraleD = -6;
        fanD = -4;
        deltas.push({label: '21-Day IL', tone: 'negative'});
        outcomeText = `${pName} heads to the 21-Day IL while your bench steps into the breach.`;
      } else {
        if (subjectPlayer) {
          subjectPlayer.injury = {
            type: 'Aggravated Grade-2 Strain',
            daysRemaining: 21,
            totalDays: 21,
            injuredOnDate: ev.dateStr,
          };
        }
        moraleD = -10;
        ownerD = 3;
        deltas.push({label: '21-Day IL', tone: 'negative'});
        styleAdds.ruthless = 2;
        outcomeText = `You placed ${pName} on the 21-Day IL and cracked down on conditioning routines — players resented taking the blame.`;
      }
      break;
    }

    case 'FOLLOWUP_PLAY_THROUGH_PAIN_SURGE': {
      const pName = subjectPlayer?.name ?? ev.speakerName;
      if (choiceKey === 'A') {
        if (subjectPlayer) {
          boostPlayerCoreSkill(subjectPlayer, 2);
          recalcTeamRatingsLite(team);
        }
        fanD = 10;
        moraleD = 8;
        deltas.push({label: `${pName} +2 Ironman Surge`, tone: 'positive'});
        styleAdds.fanPleaser = 2;
        outcomeText = `${pName}'s Ironman grit electrified ${team.ballpark}! He gained +2 to his core skills and Fan Approval jumped +10%.`;
      } else if (choiceKey === 'B') {
        applyCashDelta(team, -0.1, deltas, 'Bonus');
        if (subjectPlayer) {
          boostPlayerCoreSkill(subjectPlayer, 1);
          subjectPlayer.restDays = 5;
          recalcTeamRatingsLite(team);
        }
        moraleD = 12;
        deltas.push({label: `${pName} +1 Core Skill`, tone: 'positive'});
        styleAdds.playerFriendly = 2;
        outcomeText = `The 100K CR grit bonus and extra recovery day turned the clubhouse into a brotherhood (+12% Team Morale)!`;
      } else {
        ownerD = 6;
        moraleD = 4;
        applyPerceptionDelta(state, 4, `Correctly trusted ${pName} to play through soreness`, deltas);
        outcomeText = `Your cool-headed medical read drew quiet respect across rival front offices (+4 GM Perception).`;
      }
      break;
    }

    case 'FOLLOWUP_SPONSOR_STREAK_WON': {
      if (choiceKey === 'A') {
        applyCashDelta(team, 1.2, deltas, 'Sponsor Bonus');
        ownerD = 8;
        fanD = 4;
        styleAdds.ownerAligned = 2;
        outcomeText = `You deposited the entire +1.2M CR streak bonus straight into ${team.code} operating reserves. Ownership is beaming!`;
      } else if (choiceKey === 'B') {
        applyCashDelta(team, 1.0, deltas, 'Net Bonus');
        moraleD = 10;
        fanD = 4;
        styleAdds.playerFriendly = 2;
        outcomeText = `You banked +1.0M CR and distributed 200K CR in clubhouse bonuses — players erupted when the checks arrived!`;
      } else {
        applyCashDelta(team, 0.9, deltas, 'Net Bonus');
        fanD = 12;
        moraleD = 4;
        styleAdds.fanPleaser = 2;
        outcomeText = `You banked +900K CR and threw a sold-out Fan Appreciation fireworks night (+12% Fan Approval)!`;
      }
      break;
    }

    case 'FOLLOWUP_SPONSOR_STREAK_MISSED': {
      if (choiceKey === 'A') {
        applyCashDelta(team, 0.15, deltas, 'Stipend');
        outcomeText = `You accepted the +150K CR participation stipend and closed out the promotion smoothly.`;
      } else if (choiceKey === 'B') {
        ownerD = 6;
        styleAdds.ownerAligned = 1;
        outcomeText = `Comping outfield signage kept the sponsor eager to partner again next season (+6% Owner Confidence).`;
      } else {
        fanD = 5;
        styleAdds.fanPleaser = 1;
        outcomeText = `You turned the campaign finale into a fan-thank-you broadcast spot (+5% Fan Approval).`;
      }
      break;
    }

    case 'FOLLOWUP_OWNER_INJECTION_MET': {
      if (choiceKey === 'A') {
        applyCashDelta(team, 0.5, deltas, 'Exec Bonus');
        ownerD = 10;
        applyPerceptionDelta(state, 5, 'Delivered 78+ OVR impact addition on schedule', deltas);
        styleAdds.ownerAligned = 1;
        outcomeText = `Ownership rewarded your bold deadline execution with an extra +500K CR marketing boost and a huge jump in League Perception!`;
      } else if (choiceKey === 'B') {
        moraleD = 10;
        ownerD = 6;
        applyPerceptionDelta(state, 4, 'Shared credit after impact acquisition', deltas);
        styleAdds.playerFriendly = 2;
        outcomeText = `Crediting your scouts and roster lifted clubhouse energy sky-high while cementing ownership trust.`;
      } else {
        fanD = 12;
        ownerD = 5;
        applyPerceptionDelta(state, 4, 'Maximized fan buzz around deadline splash', deltas);
        styleAdds.fanPleaser = 2;
        outcomeText = `City-wide welcome billboards sent Fan Approval soaring (+12%) as ${team.ballpark} tickets flew off the shelves!`;
      }
      break;
    }

    case 'FOLLOWUP_OWNER_INJECTION_FAILED': {
      if (choiceKey === 'A') {
        applyCashDelta(team, -1.0, deltas, 'Refunded');
        ownerD = -2;
        styleAdds.ownerAligned = 1;
        outcomeText = `Returning 1.0M CR pacified the boardroom and prevented a steep collapse in Owner Patience.`;
      } else if (choiceKey === 'B') {
        ownerD = -12;
        moraleD = 4;
        styleAdds.playerFriendly = 1;
        outcomeText = `You kept the cash reserve intact for long-term plans, absorbing a sharp -12% drop in Owner Confidence.`;
      } else {
        ownerD = -7;
        fanD = -3;
        applyPerceptionDelta(state, -2, 'Failed to deliver pledged 78+ OVR addition', deltas);
        styleAdds.ruthless = 1;
        outcomeText = `Ownership cooled on the excuses, though you kept the operating funds in your ledger.`;
      }
      break;
    }

    case 'FOLLOWUP_BAD_CONTRACT_VINDICATED': {
      const pName = subjectPlayer?.name ?? ev.speakerName;
      if (choiceKey === 'A') {
        if (subjectPlayer) subjectPlayer.badContractFlag = false;
        fanD = 8;
        applyPlayerFanSentimentPill(subjectPlayer, 14, deltas);
        deltas.push({label: 'Bad Contract Cleared', tone: 'positive'});
        styleAdds.fanPleaser = 2;
        outcomeText = `${pName}'s torrid stretch silenced talk radio! The Bad Contract stigma vanished (+14% Fan Sentiment, +8% Fan Approval).`;
      } else if (choiceKey === 'B') {
        if (subjectPlayer) subjectPlayer.badContractFlag = false;
        applyPlayerFanSentimentPill(subjectPlayer, 8, deltas);
        applyPerceptionDelta(state, 4, `Vindicated extension for ${pName}`, deltas);
        outcomeText = `Staying steady while ${pName} produced earned quiet league-wide respect (+4 GM Perception, +8% Fan Sentiment).`;
      } else {
        applyPerceptionDelta(state, 5, `Tested trade market on hot ${pName}`, deltas);
        applyPlayerMoraleDelta(subjectPlayer, -8, deltas);
        styleAdds.ruthless = 2;
        outcomeText = `You floated ${pName}'s hot stretch to rival GMs to maximize leverage (+5 GM Perception, -8% Morale).`;
      }
      break;
    }

    case 'FOLLOWUP_BAD_CONTRACT_BACKLASH': {
      const pName = subjectPlayer?.name ?? ev.speakerName;
      if (choiceKey === 'A') {
        fanD = -10;
        applyPlayerMoraleDelta(subjectPlayer, 8, deltas);
        applyPlayerFanSentimentPill(subjectPlayer, -18, deltas);
        styleAdds.playerFriendly = 1;
        outcomeText = `Defending the deal kept ${pName} happy (+8% Morale), but "Bad Contract!" boos roared from the home stands (-18% Fan Sentiment, -10% Fan Approval)!`;
      } else if (choiceKey === 'B') {
        fanD = -4;
        ownerD = 3;
        applyPlayerMoraleDelta(subjectPlayer, -12, deltas);
        applyPlayerFanSentimentPill(subjectPlayer, -10, deltas);
        styleAdds.ruthless = 1;
        const isPitcherTarget = subjectPlayer
          ? isPitcherRoleOrPos(subjectPlayer)
          : false;
        outcomeText = isPitcherTarget
          ? `Dropping ${pName} on the pitching depth chart stung his pride (-12% Morale), though fans appreciated accountability (-10% Fan Sentiment, -4% Fan Approval).`
          : `Moving ${pName} down the lineup stung his pride (-12% Morale), though fans appreciated accountability (-10% Fan Sentiment, -4% Fan Approval).`;
      } else {
        applyCashDelta(team, -0.15, deltas, 'Lab Work');
        ownerD = 4;
        applyPlayerFanSentimentPill(subjectPlayer, -8, deltas);
        outcomeText = `You funded 150K CR in specialist mechanics work to salvage ${pName}'s extension, limiting the fallout (-8% Fan Sentiment, +4% Owner Confidence).`;
      }
      break;
    }

    case 'FOLLOWUP_OFFSEASON_EXT_CHECK': {
      const pName = subjectPlayer?.name ?? ev.speakerName;
      const sal = Number(ev.meta?.proposedSal ?? 8.0);
      const yrs = Number(ev.meta?.proposedYears ?? 3);
      if (choiceKey === 'A') {
        const extRes = subjectPlayer
          ? appendPlayerContractExtension(
              subjectPlayer,
              sal,
              yrs,
              state.year,
              state.currentDayIndex,
            )
          : null;
        moraleD = 10;
        fanD = 8;
        deltas.push({
          label: `Extended +${yrs}y · ${formatCreditsM(sal)}/yr${extRes && extRes.baseYears > 0 ? ` (${extRes.startsYear})` : ''}`,
          tone: 'gold',
        });
        styleAdds.playerFriendly = 2;
        outcomeText = `Deal done! ${pName} inked the +${yrs}-year, ${formatCreditsM(sal)}/yr extension${extRes && extRes.baseYears > 0 ? ` kicking in ${extRes.startsYear} after his current deal` : ''} to anchor ${team.city}.`;
      } else if (choiceKey === 'B') {
        ownerD = 4;
        moraleD = -4;
        outcomeText = `You stood by your offseason negotiation timeline — keeping cap flexibility intact for now.`;
      } else {
        moraleD = -8;
        ownerD = 5;
        applyPerceptionDelta(state, 3, `Shut down mid-season pressure from ${pName}'s agent`, deltas);
        styleAdds.ruthless = 2;
        outcomeText = `You ended mid-season talks decisively. The front office kept control of the clock, though ${pName} is frustrated.`;
      }
      break;
    }

    default: {
      outcomeText = `Decision logged by the ${team.city} Front Office.`;
      break;
    }
  }

  // Apply Franchise Pulse deltas & record into Clubhouse Wire
  pushPulsePills();
  const isBelovedWalkHeadline =
    ev.templateKey === 'CLUBHOUSE_CONTRACT_ULTIMATUM' &&
    choiceKey === 'C' &&
    (Boolean(ev.meta?.isBeloved) || isFanFavoritePlayer(subjectPlayer));
  applyPulseDelta(state, {
    fan: fanD,
    morale: moraleD,
    owner: ownerD,
    category: 'DILEMMA',
    summary: isBelovedWalkHeadline
      ? `Fans Outraged as Beloved ${subjectPlayer?.name ?? ev.speakerName} Departs! (${ev.title} → Option ${choiceKey})`
      : `Front Office Decision (${ev.title} → Option ${choiceKey}): ${chosenOption.title}.`,
    dateStr: ev.dateStr,
  });

  // Update GM Style Counters & Reputation Title
  const reputationBefore = ds.reputationTitle;
  for (const [k, v] of Object.entries(styleAdds) as Array<
    [DilemmaStyleKey, number]
  >) {
    ds.styleCounters[k] = (ds.styleCounters[k] ?? 0) + v;
  }
  const reputationAfter = computeGMReputationTitle(ds.styleCounters);
  ds.reputationTitle = reputationAfter;

  const resolved: ResolvedDilemma = {
    id: ev.id,
    templateKey: ev.templateKey,
    dayIndex: ev.dayIndex,
    dateStr: ev.dateStr,
    title: ev.title,
    category: ev.category,
    categoryLabel: ev.categoryLabel,
    chosenKey: choiceKey,
    chosenTitle: chosenOption.title,
    outcomeText,
    deltas,
    reputationBefore,
    reputationAfter,
    reputationShifted: reputationAfter !== reputationBefore,
  };

  ds.history = [resolved, ...ds.history].slice(0, MAX_DILEMMA_HISTORY);
  ds.activeDilemma = null;
  ds.lastResolution = resolved;
  state.lastSimSummary = `Front Office (${ev.title}): Chose "${chosenOption.title}".`;

  return resolved;
}

export function clearLastDilemmaResolution(state: SeasonState): void {
  if (state.dilemmaState) {
    state.dilemmaState.lastResolution = null;
  }
}
