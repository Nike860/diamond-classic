import type {
  CareerStats,
  HallOfFameInductee,
  LeagueRecordBook,
  LeagueRecordCategory,
  LeagueRecordEntry,
  OffseasonArchiveReport,
  Player,
  PlayerAwards,
  Position,
  RetiredPlayerSummary,
  SeasonAwardWinner,
  SeasonHistoryEntry,
  SeasonState,
  SeasonStatTitle,
  Team,
} from './baseballTypes';
import {
  LeagueId,
  MIN_PRO_HITTERS,
  MIN_PRO_PITCHERS,
  SEASON_YEAR,
} from './constants';
import {
  computePositionPlayerOverall,
  generatePositionWeightedDefense,
  syncTeamDefensiveAssignments,
} from './defenseEngine';
import {
  assignJerseyNumber,
  computePlayerPotential,
  computeScoutingGrade,
  createEmptyBatting,
  createEmptyMinorStats,
  createEmptyPitching,
  generateEthnicName,
  pickRandomEthnicity,
} from './draftAndMinorsEngine';
import {applyPulseDelta, clampNum, round1} from './franchiseEngine';
import {finalizeSeasonMVPBallots} from './mvpVoterEngine';
import {
  createEmptyCareerPlayoffStats,
  hydratePlayerPlayoffsAndAwards,
  normalizeCareerPlayoffs,
  pushUniqueYear,
} from './utils/playerAccolades';
import {
  computePitcherOverall,
  generatePitcherMovement,
} from './utils/pitcherRatings';
import {assignDistinctPortraitSeedsForGroup} from './utils/portraitEngine';
import {normalizePitchingStaffSlotsPreserveRoles} from './utils/rosterLegality';

// ============================================================================
// CONSTANTS & CATEGORY METADATA
// ============================================================================

export interface RecordCategoryMeta {
  key: LeagueRecordCategory;
  label: string;
  shortLabel: string;
  group: 'BATTING' | 'PITCHING';
  ascending: boolean; // true only for ERA
  qualifierSingleSeason: string;
  qualifierCareer: string;
}

export const RECORD_CATEGORY_LIST: RecordCategoryMeta[] = [
  {
    key: 'HR',
    label: 'Home Runs',
    shortLabel: 'HR',
    group: 'BATTING',
    ascending: false,
    qualifierSingleSeason: 'All PLB batters',
    qualifierCareer: 'All PLB batters',
  },
  {
    key: 'RBI',
    label: 'Runs Batted In',
    shortLabel: 'RBI',
    group: 'BATTING',
    ascending: false,
    qualifierSingleSeason: 'All PLB batters',
    qualifierCareer: 'All PLB batters',
  },
  {
    key: 'HITS',
    label: 'Hits',
    shortLabel: 'Hits',
    group: 'BATTING',
    ascending: false,
    qualifierSingleSeason: 'All PLB batters',
    qualifierCareer: 'All PLB batters',
  },
  {
    key: 'AVG',
    label: 'Batting Average',
    shortLabel: 'AVG',
    group: 'BATTING',
    ascending: false,
    qualifierSingleSeason: 'Min. 300 AB',
    qualifierCareer: 'Min. 1,500 AB',
  },
  {
    key: 'WINS',
    label: 'Pitcher Wins',
    shortLabel: 'Wins',
    group: 'PITCHING',
    ascending: false,
    qualifierSingleSeason: 'All PLB pitchers',
    qualifierCareer: 'All PLB pitchers',
  },
  {
    key: 'SO',
    label: 'Strikeouts',
    shortLabel: 'K',
    group: 'PITCHING',
    ascending: false,
    qualifierSingleSeason: 'All PLB pitchers',
    qualifierCareer: 'All PLB pitchers',
  },
  {
    key: 'ERA',
    label: 'Earned Run Average',
    shortLabel: 'ERA',
    group: 'PITCHING',
    ascending: true,
    qualifierSingleSeason: 'Min. 120.0 IP',
    qualifierCareer: 'Min. 800.0 IP',
  },
  {
    key: 'SAVES',
    label: 'Saves',
    shortLabel: 'Saves',
    group: 'PITCHING',
    ascending: false,
    qualifierSingleSeason: 'All PLB pitchers',
    qualifierCareer: 'All PLB pitchers',
  },
];

export const RECORD_CATEGORY_META: Record<
  LeagueRecordCategory,
  RecordCategoryMeta
> = {
  HR: RECORD_CATEGORY_LIST[0],
  RBI: RECORD_CATEGORY_LIST[1],
  HITS: RECORD_CATEGORY_LIST[2],
  AVG: RECORD_CATEGORY_LIST[3],
  WINS: RECORD_CATEGORY_LIST[4],
  SO: RECORD_CATEGORY_LIST[5],
  ERA: RECORD_CATEGORY_LIST[6],
  SAVES: RECORD_CATEGORY_LIST[7],
};

// ============================================================================
// PURE STAT & FORMATTING HELPERS (ZERO CIRCULAR IMPORTS)
// ============================================================================

export function createEmptyCareerStats(): CareerStats {
  return {
    G: 0,
    PA: 0,
    AB: 0,
    R: 0,
    H: 0,
    '1B': 0,
    '2B': 0,
    '3B': 0,
    HR: 0,
    TB: 0,
    RBI: 0,
    BB: 0,
    SO: 0,
    SF: 0,
    SB: 0,
    CS: 0,
    E: 0,
    pitcherG: 0,
    pitcherGS: 0,
    W: 0,
    L: 0,
    SV: 0,
    BS: 0,
    QS: 0,
    CG: 0,
    SHO: 0,
    outsPitched: 0,
    pitcherR: 0,
    ER: 0,
    pitcherH: 0,
    pitcherBB: 0,
    pitcherSO: 0,
    pitcherHR: 0,
    pitcherAB: 0,
    pitcherE: 0,
  };
}

export function createEmptyPlayerAwards(): PlayerAwards {
  return {
    mvps: 0,
    cyYoungs: 0,
    allStars: 0,
    titles: 0,
    championships: 0,
    mvpYears: [],
    eastMvpYears: [],
    westMvpYears: [],
    panelHitterMvpYears: [],
    panelPitcherMvpYears: [],
    pitcherOfYearYears: [],
    eastPitcherYears: [],
    westPitcherYears: [],
    allStarYears: [],
    allStarMvpYears: [],
    championshipYears: [],
    postseasonMvpYears: [],
    statTitleRecords: [],
    periodicAwards: [],
  };
}

export function formatCareerAvg(h: number, ab: number): string {
  if (ab <= 0) return '.000';
  const val = h / ab;
  if (val >= 1) return '1.000';
  return val.toFixed(3).replace(/^0/, '');
}

export function formatCareerEra(er: number, outs: number): string {
  if (outs <= 0) return er > 0 ? '99.99' : '0.00';
  return ((er * 27) / outs).toFixed(2);
}

export function formatCareerIp(outs: number): string {
  return `${Math.floor(outs / 3)}.${outs % 3}`;
}

export function formatCareerWhip(
  bb: number,
  h: number,
  outs: number,
): string {
  if (outs <= 0) return '0.00';
  return (((bb + h) * 3) / outs).toFixed(2);
}

export function formatCareerOps(c: CareerStats): string {
  const sf = c.SF ?? 0;
  const denom = c.AB + c.BB + sf;
  const obp = denom > 0 ? (c.H + c.BB) / denom : 0;
  const singles = Math.max(0, c.H - c['2B'] - c['3B'] - c.HR);
  const slg =
    c.AB > 0 ? (singles + 2 * c['2B'] + 3 * c['3B'] + 4 * c.HR) / c.AB : 0;
  const ops = obp + slg;
  if (ops >= 1) return ops.toFixed(3);
  return ops.toFixed(3).replace(/^0/, '');
}

export function isPitcherRole(role: Player['role']): boolean {
  return role === 'SP' || role === 'RP' || role === 'CL';
}

/**
 * Normalizes legacy championship wording ("World Series" / championship "WS"
 * abbreviations) to "Diamond Classic" while preserving casing and legacy save
 * compatibility.
 */
export function normalizeDiamondClassicText(text: string): string {
  if (!text) return text;
  return text
    .replace(/world series/gi, (match) => {
      if (match === match.toUpperCase()) return 'DIAMOND CLASSIC';
      if (match === match.toLowerCase()) return 'diamond classic';
      return 'Diamond Classic';
    })
    .replace(
      /\bWS\s+(MVP|Titles?|Rings?|Champs?|Champions?)\b/g,
      (_m, suffix: string) => `Diamond Classic ${suffix}`,
    )
    .replace(/\b(\d+x)\s+WS\b/g, '$1 Diamond Classic');
}

/**
 * Returns live cumulative MLB career stats (prior archived seasons + current active season)
 * without mutating `player.careerStats`, guaranteeing zero double-counting.
 */
export function getCombinedCareerStats(player: Player): CareerStats {
  const base = player.careerStats ?? createEmptyCareerStats();
  const b = player.batting;
  const p = player.pitching;
  const H = base.H + (b?.h ?? 0);
  const d2 = base['2B'] + (b?.doubles ?? 0);
  const d3 = base['3B'] + (b?.triples ?? 0);
  const HR = base.HR + (b?.hr ?? 0);
  const s1 = Math.max(0, H - d2 - d3 - HR);
  const curPa = Math.max(
    b?.pa ?? 0,
    (b?.ab ?? 0) + (b?.bb ?? 0) + (b?.hbp ?? 0) + (b?.sf ?? 0) + (b?.sh ?? 0),
  );
  return {
    G: base.G + (b?.g ?? 0),
    PA: base.PA + curPa,
    AB: base.AB + (b?.ab ?? 0),
    R: base.R + (b?.r ?? 0),
    H,
    '1B': s1,
    '2B': d2,
    '3B': d3,
    HR,
    TB: s1 + 2 * d2 + 3 * d3 + 4 * HR,
    RBI: base.RBI + (b?.rbi ?? 0),
    BB: base.BB + (b?.bb ?? 0),
    SO: base.SO + (b?.so ?? 0),
    SF: (base.SF ?? 0) + (b?.sf ?? 0),
    SB: base.SB + (b?.sb ?? 0),
    CS: (base.CS ?? 0) + (b?.cs ?? 0),
    E: (base.E ?? 0) + (b?.errors ?? 0),
    pitcherG: base.pitcherG + (p?.g ?? 0),
    pitcherGS: base.pitcherGS + (p?.gs ?? 0),
    W: base.W + (p?.w ?? 0),
    L: base.L + (p?.l ?? 0),
    SV: base.SV + (p?.sv ?? 0),
    BS: (base.BS ?? 0) + (p?.bs ?? 0),
    QS: (base.QS ?? 0) + (p?.qualityStarts ?? 0),
    CG: (base.CG ?? 0) + (p?.cg ?? 0),
    SHO: (base.SHO ?? 0) + (p?.sho ?? 0),
    outsPitched: base.outsPitched + (p?.outs ?? 0),
    pitcherR:
      Math.max(base.ER, base.pitcherR ?? base.ER) +
      Math.max(p?.er ?? 0, p?.r ?? 0),
    ER: base.ER + (p?.er ?? 0),
    pitcherH: base.pitcherH + (p?.h ?? 0),
    pitcherBB: base.pitcherBB + (p?.bb ?? 0),
    pitcherSO: base.pitcherSO + (p?.so ?? 0),
    pitcherHR: base.pitcherHR + (p?.hr ?? 0),
    pitcherAB:
      (base.pitcherAB ??
        (base.outsPitched > 0 ? base.outsPitched + base.pitcherH : base.pitcherH)) +
      (p?.abAllowed ?? (p && p.outs > 0 ? p.outs + p.h : (p?.h ?? 0))),
    pitcherE: (base.pitcherE ?? 0) + (p?.errors ?? 0),
  };
}

// ============================================================================
// 1. ZEROED PLAYER CAREER STATS INITIALIZATION (100% ORGANIC FROM SEASON 1)
// ============================================================================

export function resetPlayerCareerHistory(
  player: Player,
  currentYear: number,
  teamIdOverride?: string,
): void {
  const effectiveTeamId =
    teamIdOverride && teamIdOverride !== 'FA' && teamIdOverride !== 'DRAFT'
      ? teamIdOverride
      : player.teamId && player.teamId !== 'FA' && player.teamId !== 'DRAFT'
        ? player.teamId
        : undefined;

  player.careerStats = createEmptyCareerStats();
  player.careerPlayoffs = createEmptyCareerPlayoffStats();
  player.awards = createEmptyPlayerAwards();
  player.seasonsPlayed = 0;
  player.debutYear = currentYear;
  player.teamGamesMap = {};
  player.potgAwards = 0;
  player.careerPotgAwards = 0;
  if (effectiveTeamId) {
    player.primaryTeamId = effectiveTeamId;
  }
}

export function initializePlayerCareerHistory(
  player: Player,
  currentYear: number,
  teamIdOverride?: string,
): void {
  const effectiveTeamId =
    teamIdOverride && teamIdOverride !== 'FA' && teamIdOverride !== 'DRAFT'
      ? teamIdOverride
      : player.teamId && player.teamId !== 'FA' && player.teamId !== 'DRAFT'
        ? player.teamId
        : undefined;

  if (!player.careerStats) {
    player.careerStats = createEmptyCareerStats();
  }
  hydratePlayerPlayoffsAndAwards(player);
  if (typeof player.seasonsPlayed !== 'number') {
    player.seasonsPlayed = 0;
  }
  if (typeof player.debutYear !== 'number') {
    player.debutYear = currentYear;
  }
  if (!player.teamGamesMap) {
    player.teamGamesMap = {};
  }
  if (!player.primaryTeamId && effectiveTeamId) {
    player.primaryTeamId = effectiveTeamId;
  }
}

// ============================================================================
// 2. BLANK INITIAL LEAGUE RECORD BOOK (EARNED ORGANICALLY FROM SEASON 1, DAY 1)
// ============================================================================

export function createInitialLeagueRecordBook(): LeagueRecordBook {
  return {
    singleSeason: {
      HR: [],
      RBI: [],
      HITS: [],
      AVG: [],
      WINS: [],
      SO: [],
      ERA: [],
      SAVES: [],
    },
    career: {
      HR: [],
      RBI: [],
      HITS: [],
      AVG: [],
      WINS: [],
      SO: [],
      ERA: [],
      SAVES: [],
    },
    announcedRecordKeys: [],
  };
}

// ============================================================================
// 3. BLANK INITIAL HALL OF FAME (EARNED VIA OFFSEASON RETIREMENT EVALUATION)
// ============================================================================

export function createInauguralHallOfFame(): HallOfFameInductee[] {
  return [];
}

// ============================================================================
// 4. DYNAMIC LEAGUE RECORDS EVALUATION (SINGLE-SEASON & ALL-TIME CAREER)
// ============================================================================

function formatRecordValue(cat: LeagueRecordCategory, val: number): string {
  if (cat === 'AVG') {
    if (val >= 1) return '1.000';
    return val.toFixed(3).replace(/^0/, '');
  }
  if (cat === 'ERA') {
    return val.toFixed(2);
  }
  return Math.round(val).toLocaleString('en-US');
}

function isBetterMark(
  cat: LeagueRecordCategory,
  candidateVal: number,
  existingVal: number,
): boolean {
  if (cat === 'ERA') {
    return candidateVal < existingVal - 0.0005;
  }
  return candidateVal > existingVal + 0.0005;
}

export function getRecordQualificationThresholds(
  state: SeasonState,
  isSeasonEnd: boolean,
): {
  minSingleSeasonAb: number;
  minSingleSeasonOuts: number;
  minCareerAb: number;
  minCareerOuts: number;
} {
  const maxTeamGames = Math.max(
    0,
    ...Object.values(state.teams ?? {}).map((t) => t.wins + t.losses),
  );
  const completedSeasons = state.seasonHistory?.length ?? 0;

  // Floor of 40 AB / 15.0 IP (45 outs) prevents Day 1 small-sample flukes while scaling
  // cleanly with season progress toward full-season 300 AB / 120.0 IP qualification.
  const progressiveAb = Math.min(
    300,
    Math.max(40, Math.round(maxTeamGames * 2.0)),
  );
  const progressiveOuts = Math.min(
    360,
    Math.max(45, Math.round(maxTeamGames * 2.25)),
  );

  // Once prior seasons have established full-season AVG/ERA marks, require full qualification
  // before challenging prior-year single-season rate records.
  const minSingleSeasonAb = isSeasonEnd
    ? 280
    : completedSeasons > 0
      ? 300
      : progressiveAb;
  const minSingleSeasonOuts = isSeasonEnd
    ? 330
    : completedSeasons > 0
      ? 360
      : progressiveOuts;

  // All-Time Career rate thresholds start at the Season 1 progressive mark so Year 1 populates
  // organically, then scale up by +300 AB / +120.0 IP per archived season up to 1,500 AB / 800.0 IP.
  const minCareerAb =
    completedSeasons === 0
      ? minSingleSeasonAb
      : Math.min(
          1500,
          completedSeasons * 300 + (isSeasonEnd ? 280 : progressiveAb),
        );
  const minCareerOuts =
    completedSeasons === 0
      ? minSingleSeasonOuts
      : Math.min(
          2400,
          completedSeasons * 360 + (isSeasonEnd ? 330 : progressiveOuts),
        );

  return {
    minSingleSeasonAb,
    minSingleSeasonOuts,
    minCareerAb,
    minCareerOuts,
  };
}

export function getRecordQualifierLabel(
  state: SeasonState,
  scope: 'SINGLE_SEASON' | 'CAREER',
  cat: LeagueRecordCategory,
): string {
  if (cat !== 'AVG' && cat !== 'ERA') {
    return scope === 'SINGLE_SEASON'
      ? RECORD_CATEGORY_META[cat].qualifierSingleSeason
      : RECORD_CATEGORY_META[cat].qualifierCareer;
  }
  const thresh = getRecordQualificationThresholds(
    state,
    state.phase === 'COMPLETED',
  );
  if (cat === 'AVG') {
    const ab =
      scope === 'SINGLE_SEASON' ? thresh.minSingleSeasonAb : thresh.minCareerAb;
    return `Min. ${ab.toLocaleString('en-US')} AB`;
  }
  const outs =
    scope === 'SINGLE_SEASON'
      ? thresh.minSingleSeasonOuts
      : thresh.minCareerOuts;
  return `Min. ${formatCareerIp(outs)} IP`;
}

export function evaluateAndUpdateLeagueRecords(
  state: SeasonState,
  isSeasonEnd: boolean,
): string[] {
  if (!state.leagueRecords) {
    state.leagueRecords = createInitialLeagueRecordBook();
  }
  const book = state.leagueRecords;
  if (!Array.isArray(book.announcedRecordKeys)) {
    book.announcedRecordKeys = [];
  }

  const newlyBrokenSummaries: string[] = [];
  const year = state.year;
  const hasPriorCompletedSeason = (state.seasonHistory?.length ?? 0) > 0;

  const {
    minSingleSeasonAb,
    minSingleSeasonOuts,
    minCareerAb,
    minCareerOuts,
  } = getRecordQualificationThresholds(state, isSeasonEnd);

  // Collect all currently active MLB player IDs so live entries stay exact (even if AVG drops or ERA rises)
  // while retired players & prior seasons remain permanently preserved in the Record Book.
  const activePlayerIds = new Set<string>();
  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;
    for (const p of team.roster) {
      activePlayerIds.add(p.id);
    }
  }

  const updateLeaderboard = (
    scope: 'SINGLE' | 'CAREER',
    cat: LeagueRecordCategory,
    candidates: LeagueRecordEntry[],
  ) => {
    const list = scope === 'SINGLE' ? book.singleSeason[cat] : book.career[cat];
    if (!Array.isArray(list)) return;

    const ascending = RECORD_CATEGORY_META[cat].ascending;
    const prevTop = list[0];

    // Retain all historical/retired entries and drop only the live entries we are about to recompute cleanly
    const staticEntries = list
      .filter((existing) => {
        if (scope === 'SINGLE') {
          return !(
            existing.yearNumber === year &&
            activePlayerIds.has(existing.playerId)
          );
        }
        return !activePlayerIds.has(existing.playerId);
      })
      .map((existing) =>
        scope === 'CAREER' && !activePlayerIds.has(existing.playerId)
          ? {...existing, isActivePlayer: false}
          : existing,
      );

    // Benchmark to beat for a genuine NEW #1 record (only when an established prior-season #1 exists)
    const historicalSorted = [...staticEntries].sort((a, b) =>
      ascending ? a.value - b.value : b.value - a.value,
    );
    const benchmarkTop =
      scope === 'SINGLE'
        ? historicalSorted[0]?.value
        : prevTop?.value;

    const map = new Map<string, LeagueRecordEntry>();
    for (const existing of staticEntries) {
      const key =
        scope === 'SINGLE'
          ? `${existing.playerId}_${existing.yearNumber}`
          : existing.playerId;
      map.set(key, existing);
    }

    for (const cand of candidates) {
      const key =
        scope === 'SINGLE'
          ? `${cand.playerId}_${cand.yearNumber}`
          : cand.playerId;
      map.set(key, {...cand, isNewRecord: false});
    }

    const sorted = Array.from(map.values())
      .sort((a, b) => {
        if (Math.abs(a.value - b.value) > 0.0001) {
          return ascending ? a.value - b.value : b.value - a.value;
        }
        return b.yearNumber - a.yearNumber;
      })
      .slice(0, 10);

    // Only flag/announce a NEW #1 RECORD when surpassing an already established prior-season #1 record
    // (never spam notifications in Season 1 as empty inaugural slots fill in).
    const newLeader = sorted[0];
    if (newLeader && newLeader.isActivePlayer && hasPriorCompletedSeason) {
      const announceKey = `${scope}_${cat}_${year}_${newLeader.playerId}`;
      const alreadyAnnouncedThisYear =
        book.announcedRecordKeys.includes(announceKey);
      const brokeSingleBenchmark =
        scope === 'SINGLE' &&
        benchmarkTop !== undefined &&
        isBetterMark(cat, newLeader.value, benchmarkTop);
      const brokeCareerBenchmark =
        scope === 'CAREER' &&
        prevTop !== undefined &&
        (alreadyAnnouncedThisYear ||
          (isBetterMark(cat, newLeader.value, prevTop.value) &&
            (prevTop.playerId !== newLeader.playerId ||
              prevTop.yearNumber < year)));

      if (brokeSingleBenchmark || brokeCareerBenchmark) {
        newLeader.isNewRecord = true;
        newLeader.yearNumber = year;

        if (!alreadyAnnouncedThisYear) {
          book.announcedRecordKeys.push(announceKey);
          const scopeLabel =
            scope === 'SINGLE' ? 'Single-Season' : 'All-Time Career';
          const catLabel = RECORD_CATEGORY_META[cat].label;
          const msg = `NEW ${scopeLabel.toUpperCase()} RECORD! ${newLeader.playerName} (${newLeader.teamAbbr}) sets the ${catLabel} mark at ${newLeader.displayValue} (${year})!`;
          newlyBrokenSummaries.push(msg);
          if (state.pulse) {
            applyPulseDelta(state, {
              fan: newLeader.teamId === state.userTeamId ? 3 : 0,
              morale: newLeader.teamId === state.userTeamId ? 2 : 0,
              category: 'RECORD',
              summary: msg,
            });
          }
        }
      }
    }

    if (scope === 'SINGLE') {
      book.singleSeason[cat] = sorted;
    } else {
      book.career[cat] = sorted;
    }
  };

  // Gather active MLB player candidate arrays for each category
  const singleCands: Record<LeagueRecordCategory, LeagueRecordEntry[]> = {
    HR: [],
    RBI: [],
    HITS: [],
    AVG: [],
    WINS: [],
    SO: [],
    ERA: [],
    SAVES: [],
  };
  const careerCands: Record<LeagueRecordCategory, LeagueRecordEntry[]> = {
    HR: [],
    RBI: [],
    HITS: [],
    AVG: [],
    WINS: [],
    SO: [],
    ERA: [],
    SAVES: [],
  };

  // Pre-compute static 10th-place thresholds (excluding live active entries so slumps update cleanly)
  const staticFloor = (scope: 'SINGLE' | 'CAREER', cat: LeagueRecordCategory) => {
    const arr = (scope === 'SINGLE' ? book.singleSeason[cat] : book.career[cat]).filter(
      (e) =>
        scope === 'SINGLE'
          ? !(e.yearNumber === year && activePlayerIds.has(e.playerId))
          : !activePlayerIds.has(e.playerId),
    );
    if (arr.length < 10) return RECORD_CATEGORY_META[cat].ascending ? 99 : -1;
    return arr[9].value;
  };

  const fSingle = {
    HR: staticFloor('SINGLE', 'HR'),
    RBI: staticFloor('SINGLE', 'RBI'),
    HITS: staticFloor('SINGLE', 'HITS'),
    AVG: staticFloor('SINGLE', 'AVG'),
    WINS: staticFloor('SINGLE', 'WINS'),
    SO: staticFloor('SINGLE', 'SO'),
    ERA: staticFloor('SINGLE', 'ERA'),
    SAVES: staticFloor('SINGLE', 'SAVES'),
  };
  const fCareer = {
    HR: staticFloor('CAREER', 'HR'),
    RBI: staticFloor('CAREER', 'RBI'),
    HITS: staticFloor('CAREER', 'HITS'),
    AVG: staticFloor('CAREER', 'AVG'),
    WINS: staticFloor('CAREER', 'WINS'),
    SO: staticFloor('CAREER', 'SO'),
    ERA: staticFloor('CAREER', 'ERA'),
    SAVES: staticFloor('CAREER', 'SAVES'),
  };

  const makeActiveEntry = (
    cat: LeagueRecordCategory,
    scope: 'SINGLE' | 'CAREER',
    player: Player,
    team: Team,
    value: number,
  ): LeagueRecordEntry => {
    const debut = player.debutYear ?? year;
    const span = debut < year ? `${debut}–${year}` : `${year}`;
    return {
      id: `act_${scope}_${cat}_${player.id}_${scope === 'SINGLE' ? year : 'car'}`,
      playerId: player.id,
      playerName: player.name,
      position: player.position,
      teamId: team.id,
      teamAbbr: team.code,
      teamColor: team.primaryColor,
      value,
      displayValue: formatRecordValue(cat, value),
      yearLabel: scope === 'SINGLE' ? `${year}` : span,
      yearNumber: year,
      isActivePlayer: true,
      isSeededLegend: false,
    };
  };

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;

    for (const p of team.roster) {
      const isPitch = isPitcherRole(p.role);
      const comb = getCombinedCareerStats(p);

      if (!isPitch) {
        const b = p.batting;
        if (b.hr > 0 && b.hr >= fSingle.HR) {
          singleCands.HR.push(makeActiveEntry('HR', 'SINGLE', p, team, b.hr));
        }
        if (b.rbi > 0 && b.rbi >= fSingle.RBI) {
          singleCands.RBI.push(makeActiveEntry('RBI', 'SINGLE', p, team, b.rbi));
        }
        if (b.h > 0 && b.h >= fSingle.HITS) {
          singleCands.HITS.push(makeActiveEntry('HITS', 'SINGLE', p, team, b.h));
        }
        if (b.ab >= minSingleSeasonAb) {
          const avg = b.h / b.ab;
          if (avg >= fSingle.AVG) {
            singleCands.AVG.push(makeActiveEntry('AVG', 'SINGLE', p, team, avg));
          }
        }

        // Career Batting
        if (comb.HR > 0 && comb.HR >= fCareer.HR) {
          careerCands.HR.push(makeActiveEntry('HR', 'CAREER', p, team, comb.HR));
        }
        if (comb.RBI > 0 && comb.RBI >= fCareer.RBI) {
          careerCands.RBI.push(makeActiveEntry('RBI', 'CAREER', p, team, comb.RBI));
        }
        if (comb.H > 0 && comb.H >= fCareer.HITS) {
          careerCands.HITS.push(makeActiveEntry('HITS', 'CAREER', p, team, comb.H));
        }
        if (comb.AB >= minCareerAb) {
          const cAvg = comb.H / comb.AB;
          if (cAvg >= fCareer.AVG) {
            careerCands.AVG.push(makeActiveEntry('AVG', 'CAREER', p, team, cAvg));
          }
        }
      } else {
        const st = p.pitching;
        if (st.w > 0 && st.w >= fSingle.WINS) {
          singleCands.WINS.push(makeActiveEntry('WINS', 'SINGLE', p, team, st.w));
        }
        if (st.so > 0 && st.so >= fSingle.SO) {
          singleCands.SO.push(makeActiveEntry('SO', 'SINGLE', p, team, st.so));
        }
        if (st.outs >= minSingleSeasonOuts) {
          const era = (st.er * 27) / st.outs;
          if (era <= fSingle.ERA) {
            singleCands.ERA.push(makeActiveEntry('ERA', 'SINGLE', p, team, era));
          }
        }
        if (st.sv > 0 && st.sv >= fSingle.SAVES) {
          singleCands.SAVES.push(makeActiveEntry('SAVES', 'SINGLE', p, team, st.sv));
        }

        // Career Pitching
        if (comb.W > 0 && comb.W >= fCareer.WINS) {
          careerCands.WINS.push(makeActiveEntry('WINS', 'CAREER', p, team, comb.W));
        }
        if (comb.pitcherSO > 0 && comb.pitcherSO >= fCareer.SO) {
          careerCands.SO.push(
            makeActiveEntry('SO', 'CAREER', p, team, comb.pitcherSO),
          );
        }
        if (comb.outsPitched >= minCareerOuts) {
          const cEra = (comb.ER * 27) / comb.outsPitched;
          if (cEra <= fCareer.ERA) {
            careerCands.ERA.push(makeActiveEntry('ERA', 'CAREER', p, team, cEra));
          }
        }
        if (comb.SV > 0 && comb.SV >= fCareer.SAVES) {
          careerCands.SAVES.push(
            makeActiveEntry('SAVES', 'CAREER', p, team, comb.SV),
          );
        }
      }
    }
  }

  for (const meta of RECORD_CATEGORY_LIST) {
    updateLeaderboard('SINGLE', meta.key, singleCands[meta.key]);
    updateLeaderboard('CAREER', meta.key, careerCands[meta.key]);
  }

  return newlyBrokenSummaries;
}

// ============================================================================
// 5. END-OF-SEASON AWARDS, STAT TITLES & SEASON HISTORY ARCHIVING
// ============================================================================

function computeHitterOpsVal(p: Player): number {
  const b = p.batting;
  const denom = b.pa > 0 ? b.pa : b.ab + b.bb;
  const obp = denom > 0 ? (b.h + b.bb) / denom : 0;
  const singles = Math.max(0, b.h - b.doubles - b.triples - b.hr);
  const slg =
    b.ab > 0 ? (singles + 2 * b.doubles + 3 * b.triples + 4 * b.hr) / b.ab : 0;
  return obp + slg;
}

function formatHitterAwardLine(p: Player): string {
  const b = p.batting;
  const avg = formatCareerAvg(b.h, b.ab);
  const ops = computeHitterOpsVal(p);
  const opsStr = ops >= 1 ? ops.toFixed(3) : ops.toFixed(3).replace(/^0/, '');
  return `${avg} AVG · ${b.hr} HR · ${b.rbi} RBI · ${b.sb} SB · ${opsStr} OPS`;
}

function formatPitcherAwardLine(p: Player): string {
  const st = p.pitching;
  const era = formatCareerEra(st.er, st.outs);
  const whip = formatCareerWhip(st.bb, st.h, st.outs);
  if (p.role === 'CL' && st.sv >= 15) {
    return `${era} ERA · ${st.sv} SV · ${st.so} K · ${whip} WHIP`;
  }
  return `${st.w}-${st.l} · ${era} ERA · ${st.so} K · ${formatCareerIp(st.outs)} IP`;
}

function toAwardWinner(
  player: Player,
  team: Team,
  isPitcher: boolean,
): SeasonAwardWinner {
  return {
    playerId: player.id,
    name: player.name,
    position: player.position,
    role: player.role,
    teamId: team.id,
    teamAbbr: team.code,
    primaryColor: team.primaryColor,
    secondaryColor: team.secondaryColor,
    age: player.age,
    ethnicity: player.ethnicity,
    jerseyNumber: player.jerseyNumber,
    portraitSeed: player.portraitSeed,
    statLine: isPitcher
      ? formatPitcherAwardLine(player)
      : formatHitterAwardLine(player),
  };
}

function selectLeagueMvp(
  state: SeasonState,
  league: LeagueId,
): {player: Player; team: Team} {
  const teams = Object.values(state.teams).filter((t) => t.league === league);
  let best: {player: Player; team: Team; score: number} | null = null;

  for (const team of teams) {
    const teamWinPct =
      team.wins + team.losses > 0 ? team.wins / (team.wins + team.losses) : 0.5;
    for (const p of team.roster) {
      if (isPitcherRole(p.role)) continue;
      const b = p.batting;
      const avg = b.ab > 0 ? b.h / b.ab : 0;
      const ops = computeHitterOpsVal(p);
      const qualBonus = b.ab >= 320 ? 35 : 0;
      const score =
        ops * 115 +
        avg * 65 +
        b.hr * 1.55 +
        b.rbi * 0.48 +
        b.r * 0.3 +
        b.sb * 0.4 +
        teamWinPct * 18 +
        qualBonus;
      if (!best || score > best.score) {
        best = {player: p, team, score};
      }
    }
  }

  if (best) return {player: best.player, team: best.team};
  const fallbackTeam = teams[0] ?? Object.values(state.teams)[0];
  return {player: fallbackTeam.roster[0], team: fallbackTeam};
}

function selectLeagueCyYoung(
  state: SeasonState,
  league: LeagueId,
): {player: Player; team: Team} {
  const teams = Object.values(state.teams).filter((t) => t.league === league);
  let best: {player: Player; team: Team; score: number} | null = null;

  for (const team of teams) {
    for (const p of team.roster) {
      if (!isPitcherRole(p.role)) continue;
      const st = p.pitching;
      if (st.outs <= 0) continue;
      const ip = st.outs / 3;
      const era = (st.er * 27) / st.outs;
      const whip = ((st.bb + st.h) * 3) / st.outs;
      const qualBonus =
        p.role === 'SP'
          ? ip >= 130
            ? 36
            : ip >= 90
              ? 14
              : 0
          : st.sv >= 28 && ip >= 48
            ? 24
            : 0;
      const score =
        (4.8 - Math.min(8, era)) * 22 +
        (1.4 - Math.min(2.2, whip)) * 25 +
        st.w * 3.4 +
        st.sv * 1.85 +
        st.so * 0.24 +
        ip * 0.16 +
        qualBonus;
      if (!best || score > best.score) {
        best = {player: p, team, score};
      }
    }
  }

  if (best) return {player: best.player, team: best.team};
  const fallbackTeam = teams[0] ?? Object.values(state.teams)[0];
  const fallbackPitcher =
    fallbackTeam.roster.find((p) => isPitcherRole(p.role)) ??
    fallbackTeam.roster[0];
  return {player: fallbackPitcher, team: fallbackTeam};
}

function computeEightStatTitles(
  state: SeasonState,
): Array<{title: SeasonStatTitle; player: Player}> {
  const hitters: Array<{player: Player; team: Team}> = [];
  const pitchers: Array<{player: Player; team: Team}> = [];

  for (const team of Object.values(state.teams)) {
    for (const p of team.roster) {
      if (isPitcherRole(p.role)) pitchers.push({player: p, team});
      else hitters.push({player: p, team});
    }
  }

  const pickBest = (
    list: Array<{player: Player; team: Team}>,
    valFn: (p: Player) => number,
    ascending = false,
    filterFn?: (p: Player) => boolean,
  ) => {
    let pool = filterFn ? list.filter((x) => filterFn(x.player)) : list;
    if (pool.length === 0) pool = list;
    const sorted = [...pool].sort((a, b) => {
      const va = valFn(a.player);
      const vb = valFn(b.player);
      return ascending ? va - vb : vb - va;
    });
    return sorted[0];
  };

  const avgWin = pickBest(
    hitters,
    (p) => (p.batting.ab > 0 ? p.batting.h / p.batting.ab : 0),
    false,
    (p) => p.batting.ab >= 320,
  );
  const hrWin = pickBest(hitters, (p) => p.batting.hr);
  const rbiWin = pickBest(hitters, (p) => p.batting.rbi);
  const sbWin = pickBest(hitters, (p) => p.batting.sb);
  const wWin = pickBest(pitchers, (p) => p.pitching.w);
  const eraWin = pickBest(
    pitchers,
    (p) => (p.pitching.outs > 0 ? (p.pitching.er * 27) / p.pitching.outs : 99),
    true,
    (p) => p.pitching.outs >= 360, // 120.0 IP
  );
  const soWin = pickBest(pitchers, (p) => p.pitching.so);
  const svWin = pickBest(pitchers, (p) => p.pitching.sv);

  const pack = (
    key: SeasonStatTitle['key'],
    label: string,
    group: 'BATTING' | 'PITCHING',
    winner: {player: Player; team: Team},
    valDisplay: string,
    numericValue: number,
  ) => ({
    player: winner.player,
    title: {
      key,
      label,
      group,
      playerId: winner.player.id,
      playerName: winner.player.name,
      teamId: winner.team.id,
      teamAbbr: winner.team.code,
      teamColor: winner.team.primaryColor,
      valueDisplay: valDisplay,
      numericValue,
    } as SeasonStatTitle,
  });

  return [
    pack(
      'AVG',
      'Hitting Title (AVG)',
      'BATTING',
      avgWin,
      formatCareerAvg(avgWin.player.batting.h, avgWin.player.batting.ab),
      avgWin.player.batting.ab > 0
        ? avgWin.player.batting.h / avgWin.player.batting.ab
        : 0,
    ),
    pack(
      'HR',
      'Home Run Title',
      'BATTING',
      hrWin,
      `${hrWin.player.batting.hr} HR`,
      hrWin.player.batting.hr,
    ),
    pack(
      'RBI',
      'RBI Title',
      'BATTING',
      rbiWin,
      `${rbiWin.player.batting.rbi} RBI`,
      rbiWin.player.batting.rbi,
    ),
    pack(
      'SB',
      'Stolen Base Title',
      'BATTING',
      sbWin,
      `${sbWin.player.batting.sb} SB`,
      sbWin.player.batting.sb,
    ),
    pack(
      'W',
      'Wins Title',
      'PITCHING',
      wWin,
      `${wWin.player.pitching.w} W`,
      wWin.player.pitching.w,
    ),
    pack(
      'ERA',
      'ERA Title',
      'PITCHING',
      eraWin,
      `${formatCareerEra(eraWin.player.pitching.er, eraWin.player.pitching.outs)} ERA`,
      eraWin.player.pitching.outs > 0
        ? (eraWin.player.pitching.er * 27) / eraWin.player.pitching.outs
        : 99,
    ),
    pack(
      'SO',
      'Strikeouts Title',
      'PITCHING',
      soWin,
      `${soWin.player.pitching.so} K`,
      soWin.player.pitching.so,
    ),
    pack(
      'SV',
      'Saves Title',
      'PITCHING',
      svWin,
      `${svWin.player.pitching.sv} SV`,
      svWin.player.pitching.sv,
    ),
  ];
}

function computeUserDivisionRankQuick(state: SeasonState, teamId: string): number {
  const team = state.teams[teamId];
  if (!team) return 1;
  const divTeams = Object.values(state.teams)
    .filter((t) => t.league === team.league && t.division === team.division)
    .sort((a, b) => {
      const pa = a.wins + a.losses > 0 ? a.wins / (a.wins + a.losses) : 0.5;
      const pb = b.wins + b.losses > 0 ? b.wins / (b.wins + b.losses) : 0.5;
      if (Math.abs(pb - pa) > 0.00001) return pb - pa;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.runsScored - b.runsAllowed - (a.runsScored - a.runsAllowed);
    });
  const idx = divTeams.findIndex((t) => t.id === teamId);
  return idx >= 0 ? idx + 1 : 1;
}

export function archiveCompletedSeason(
  state: SeasonState,
  userPlayoffFinishLabel: string,
): SeasonHistoryEntry | null {
  if (state.seasonArchivedYear === state.year) {
    return state.seasonHistory?.[0] ?? null;
  }
  state.seasonArchivedYear = state.year;

  if (!Array.isArray(state.seasonHistory)) state.seasonHistory = [];
  if (!state.leagueRecords) state.leagueRecords = createInitialLeagueRecordBook();
  if (!Array.isArray(state.hallOfFame)) state.hallOfFame = createInauguralHallOfFame();

  // Final pass on League Records at season conclusion
  const finalRecordsBroken = evaluateAndUpdateLeagueRecords(state, true);

  // Also collect all #1 records set during this season year
  const seasonYearRecords: string[] = [...finalRecordsBroken];
  for (const meta of RECORD_CATEGORY_LIST) {
    const ssTop = state.leagueRecords.singleSeason[meta.key]?.[0];
    if (ssTop?.isNewRecord && ssTop.yearNumber === state.year) {
      const tag = `Single-Season ${meta.shortLabel}: ${ssTop.playerName} (${ssTop.teamAbbr}) — ${ssTop.displayValue}`;
      if (!seasonYearRecords.some((s) => s.includes(ssTop.playerName) && s.includes(meta.shortLabel))) {
        seasonYearRecords.push(tag);
      }
    }
    const carTop = state.leagueRecords.career[meta.key]?.[0];
    if (carTop?.isNewRecord && carTop.yearNumber === state.year) {
      const tag = `All-Time ${meta.shortLabel}: ${carTop.playerName} (${carTop.teamAbbr}) — ${carTop.displayValue}`;
      if (!seasonYearRecords.some((s) => s.includes(carTop.playerName) && s.includes(meta.shortLabel))) {
        seasonYearRecords.push(tag);
      }
    }
  }

  // Extract Diamond Classic Champion & Runner-Up from completed Championship Series
  const csSeries = state.postseason?.series.find((s) => s.round === 'CS');
  const allTeamsSorted = Object.values(state.teams).sort(
    (a, b) => b.wins - a.wins,
  );
  const champTeamId =
    state.postseason?.championTeamId ??
    csSeries?.winnerId ??
    allTeamsSorted[0]?.id ??
    state.userTeamId;
  const runnerUpTeamId =
    csSeries && csSeries.winnerId
      ? csSeries.winnerId === csSeries.highSeedTeamId
        ? csSeries.lowSeedTeamId
        : csSeries.highSeedTeamId
      : allTeamsSorted.find((t) => t.id !== champTeamId)?.id ??
        state.userTeamId;

  const champTeam = state.teams[champTeamId] ?? allTeamsSorted[0];
  const runnerUpTeam = state.teams[runnerUpTeamId] ?? allTeamsSorted[1] ?? champTeam;
  const seriesWinGames = csSeries
    ? Math.max(csSeries.highWins, csSeries.lowWins)
    : 4;
  const seriesLoseGames = csSeries
    ? Math.min(csSeries.highWins, csSeries.lowWins)
    : 2;
  const seriesScore = `${seriesWinGames}–${seriesLoseGames}`;

  // Ensure 10-Member MVP Voter Panel final ballots are locked & sync winners cleanly
  const panelBallots = finalizeSeasonMVPBallots(state, true);
  const findPlayerAndTeam = (
    playerId: string,
    teamId: string,
  ): {player: Player; team: Team} | null => {
    const t = state.teams[teamId];
    const p = t?.roster.find((x) => x.id === playerId);
    if (t && p) return {player: p, team: t};
    for (const club of Object.values(state.teams)) {
      const found = club.roster.find((x) => x.id === playerId);
      if (found) return {player: found, team: club};
    }
    return null;
  };
  const panelHitterRef = findPlayerAndTeam(
    panelBallots.hitterMvp.winnerId,
    panelBallots.hitterMvp.winnerTeamId,
  );
  const panelPitcherRef = findPlayerAndTeam(
    panelBallots.pitcherMvp.winnerId,
    panelBallots.pitcherMvp.winnerTeamId,
  );

  // Select MVPs, Cy Youngs, and all 8 Stat Titles (syncing official 10-voter panel winners to their league!)
  let eastMvp = selectLeagueMvp(state, 'East');
  let westMvp = selectLeagueMvp(state, 'West');
  if (panelHitterRef) {
    if (panelHitterRef.team.league === 'East') eastMvp = panelHitterRef;
    else westMvp = panelHitterRef;
  }
  let eastCy = selectLeagueCyYoung(state, 'East');
  let westCy = selectLeagueCyYoung(state, 'West');
  if (panelPitcherRef) {
    if (panelPitcherRef.team.league === 'East') eastCy = panelPitcherRef;
    else westCy = panelPitcherRef;
  }
  const statTitlesPacked = computeEightStatTitles(state);

  // Increment award counters & exact year records on winning players so Accolades + HOF stay 100% accurate!
  const ensureAwards = (p: Player): PlayerAwards => {
    hydratePlayerPlayoffsAndAwards(p);
    return p.awards!;
  };
  const awardYear = state.year;

  const eastMvpAwards = ensureAwards(eastMvp.player);
  eastMvpAwards.mvps += 1;
  eastMvpAwards.mvpYears = pushUniqueYear(eastMvpAwards.mvpYears, awardYear);
  eastMvpAwards.eastMvpYears = pushUniqueYear(
    eastMvpAwards.eastMvpYears,
    awardYear,
  );

  const westMvpAwards = ensureAwards(westMvp.player);
  westMvpAwards.mvps += 1;
  westMvpAwards.mvpYears = pushUniqueYear(westMvpAwards.mvpYears, awardYear);
  westMvpAwards.westMvpYears = pushUniqueYear(
    westMvpAwards.westMvpYears,
    awardYear,
  );

  if (panelHitterRef) {
    const phAwards = ensureAwards(panelHitterRef.player);
    phAwards.panelHitterMvpYears = pushUniqueYear(
      phAwards.panelHitterMvpYears,
      awardYear,
    );
  }

  const eastCyAwards = ensureAwards(eastCy.player);
  eastCyAwards.cyYoungs += 1;
  eastCyAwards.pitcherOfYearYears = pushUniqueYear(
    eastCyAwards.pitcherOfYearYears,
    awardYear,
  );
  eastCyAwards.eastPitcherYears = pushUniqueYear(
    eastCyAwards.eastPitcherYears,
    awardYear,
  );

  const westCyAwards = ensureAwards(westCy.player);
  westCyAwards.cyYoungs += 1;
  westCyAwards.pitcherOfYearYears = pushUniqueYear(
    westCyAwards.pitcherOfYearYears,
    awardYear,
  );
  westCyAwards.westPitcherYears = pushUniqueYear(
    westCyAwards.westPitcherYears,
    awardYear,
  );

  if (panelPitcherRef) {
    const ppAwards = ensureAwards(panelPitcherRef.player);
    ppAwards.panelPitcherMvpYears = pushUniqueYear(
      ppAwards.panelPitcherMvpYears,
      awardYear,
    );
  }

  for (const item of statTitlesPacked) {
    const ta = ensureAwards(item.player);
    ta.titles += 1;
    const recs = ta.statTitleRecords ?? [];
    if (!recs.some((r) => r.year === awardYear && r.key === item.title.key)) {
      recs.push({
        year: awardYear,
        key: item.title.key,
        label: item.title.label,
      });
    }
    ta.statTitleRecords = recs;
  }

  // Record Postseason MVP honor on the Championship Series MVP
  const psMvpId = state.postseason?.postseasonMvpPlayerId;
  const psMvpRef = psMvpId
    ? findPlayerAndTeam(psMvpId, champTeam.id)
    : null;
  if (psMvpRef) {
    const psMvpAwards = ensureAwards(psMvpRef.player);
    psMvpAwards.postseasonMvpYears = pushUniqueYear(
      psMvpAwards.postseasonMvpYears,
      awardYear,
    );
  }

  for (const team of Object.values(state.teams)) {
    const isChampTeam = team.id === champTeam.id;
    for (const p of team.roster) {
      if (p.isAllStar) {
        const a = ensureAwards(p);
        const hadAllStarYear = (a.allStarYears ?? []).includes(awardYear);
        a.allStarYears = pushUniqueYear(a.allStarYears, awardYear);
        a.allStars = Math.max(
          hadAllStarYear ? a.allStars : a.allStars + 1,
          a.allStarYears.length,
        );
      }
      if (isChampTeam) {
        const a = ensureAwards(p);
        const hadChampYear = (a.championshipYears ?? []).includes(awardYear);
        a.championshipYears = pushUniqueYear(a.championshipYears, awardYear);
        a.championships = Math.max(
          hadChampYear ? a.championships : a.championships + 1,
          a.championshipYears.length,
        );
      }
    }
  }

  const userTeam = state.teams[state.userTeamId] ?? champTeam;
  const userG = userTeam.wins + userTeam.losses;
  const userPct =
    userG > 0
      ? (userTeam.wins / userG).toFixed(3).replace(/^0/, '')
      : '.000';
  const userDivRank = computeUserDivisionRankQuick(state, userTeam.id);

  // Refine user playoff finish label accurately if user reached Diamond Classic
  let resolvedFinishLabel = normalizeDiamondClassicText(userPlayoffFinishLabel);
  if (champTeam.id === userTeam.id) {
    resolvedFinishLabel = 'Diamond Classic Champion';
  } else if (runnerUpTeam.id === userTeam.id) {
    resolvedFinishLabel = 'Diamond Classic Runner-Up';
  }

  const entry: SeasonHistoryEntry = {
    year: state.year,
    champion: {
      teamId: champTeam.id,
      teamName: `${champTeam.city} ${champTeam.mascot}`,
      abbr: champTeam.code,
      primaryColor: champTeam.primaryColor,
      secondaryColor: champTeam.secondaryColor,
      wins: champTeam.wins,
      losses: champTeam.losses,
      seriesScore,
    },
    runnerUp: {
      teamId: runnerUpTeam.id,
      teamName: `${runnerUpTeam.city} ${runnerUpTeam.mascot}`,
      abbr: runnerUpTeam.code,
      primaryColor: runnerUpTeam.primaryColor,
      secondaryColor: runnerUpTeam.secondaryColor,
      wins: runnerUpTeam.wins,
      losses: runnerUpTeam.losses,
    },
    eastMvp: toAwardWinner(eastMvp.player, eastMvp.team, false),
    westMvp: toAwardWinner(westMvp.player, westMvp.team, false),
    eastCyYoung: toAwardWinner(eastCy.player, eastCy.team, true),
    westCyYoung: toAwardWinner(westCy.player, westCy.team, true),
    panelHitterMvp: panelHitterRef
      ? {
          ...toAwardWinner(panelHitterRef.player, panelHitterRef.team, false),
          points: panelBallots.hitterMvp.winnerPoints,
          isUnanimous: panelBallots.hitterMvp.isUnanimous,
        }
      : undefined,
    panelPitcherMvp: panelPitcherRef
      ? {
          ...toAwardWinner(panelPitcherRef.player, panelPitcherRef.team, true),
          points: panelBallots.pitcherMvp.winnerPoints,
          isUnanimous: panelBallots.pitcherMvp.isUnanimous,
        }
      : undefined,
    postseasonMvp: psMvpRef
      ? {
          ...toAwardWinner(
            psMvpRef.player,
            psMvpRef.team,
            isPitcherRole(psMvpRef.player.role),
          ),
          statLine:
            state.postseason?.postseasonMvpStatLine ??
            (isPitcherRole(psMvpRef.player.role)
              ? formatPitcherAwardLine(psMvpRef.player)
              : formatHitterAwardLine(psMvpRef.player)),
        }
      : undefined,
    statTitles: statTitlesPacked.map((x) => x.title),
    userFinish: {
      teamId: userTeam.id,
      teamName: `${userTeam.city} ${userTeam.mascot}`,
      abbr: userTeam.code,
      primaryColor: userTeam.primaryColor,
      secondaryColor: userTeam.secondaryColor,
      wins: userTeam.wins,
      losses: userTeam.losses,
      pct: userPct,
      divisionRank: userDivRank,
      league: userTeam.league,
      division: userTeam.division,
      playoffFinishLabel: resolvedFinishLabel,
    },
    notableRecordsBroken: seasonYearRecords.slice(0, 6),
  };

  // Replace existing entry for this year if any, otherwise prepend in reverse chronological order
  state.seasonHistory = [
    entry,
    ...state.seasonHistory.filter((h) => h.year !== state.year),
  ];

  if (state.pulse) {
    applyPulseDelta(state, {
      category: 'HISTORY',
      summary: `${state.year} Almanac Archived: ${champTeam.city} ${champTeam.mascot} win Diamond Classic (${seriesScore} over ${runnerUpTeam.code}). MVPs: ${eastMvp.player.name} (East), ${westMvp.player.name} (West).`,
    });
  }

  return entry;
}

// ============================================================================
// 6. OFFSEASON FOLDING, PLAYER RETIREMENT & HALL OF FAME EVALUATION PIPELINE
// ============================================================================

export function foldCompletedSeasonIntoPlayerCareer(
  player: Player,
  completedYear: number,
  teamId?: string,
): void {
  if (!player.careerStats) player.careerStats = createEmptyCareerStats();
  if (!player.awards) player.awards = createEmptyPlayerAwards();
  if (!player.teamGamesMap) player.teamGamesMap = {};

  const b = player.batting;
  const p = player.pitching;
  const playedMlb = (b?.g ?? 0) > 0 || (p?.g ?? 0) > 0;

  if (playedMlb) {
    const c = player.careerStats;
    c.G += b.g;
    c.PA += Math.max(
      b.pa ?? 0,
      b.ab + b.bb + (b.hbp ?? 0) + (b.sf ?? 0) + (b.sh ?? 0),
    );
    c.AB += b.ab;
    c.R += b.r;
    c.H += b.h;
    c['2B'] += b.doubles;
    c['3B'] += b.triples;
    c.HR += b.hr;
    c['1B'] = Math.max(0, c.H - c['2B'] - c['3B'] - c.HR);
    c.TB = c['1B'] + 2 * c['2B'] + 3 * c['3B'] + 4 * c.HR;
    c.RBI += b.rbi;
    c.BB += b.bb;
    c.SO += b.so;
    c.SF = (c.SF ?? 0) + (b.sf ?? 0);
    c.SB += b.sb;
    c.CS = (c.CS ?? 0) + (b.cs ?? 0);
    c.E = (c.E ?? 0) + (b.errors ?? 0);

    c.pitcherG += p.g;
    c.pitcherGS += p.gs;
    c.W += p.w;
    c.L += p.l;
    c.SV += p.sv;
    c.BS = (c.BS ?? 0) + (p.bs ?? 0);
    c.QS = (c.QS ?? 0) + (p.qualityStarts ?? 0);
    c.CG = (c.CG ?? 0) + (p.cg ?? 0);
    c.SHO = (c.SHO ?? 0) + (p.sho ?? 0);
    c.outsPitched += p.outs;
    c.pitcherR =
      Math.max(c.ER, c.pitcherR ?? c.ER) + Math.max(p.er, p.r ?? p.er);
    c.ER += p.er;
    c.pitcherH += p.h;
    c.pitcherBB += p.bb;
    c.pitcherSO += p.so;
    c.pitcherHR += p.hr;
    c.pitcherAB =
      (c.pitcherAB ?? 0) +
      (p.abAllowed ?? (p.outs > 0 ? p.outs + p.h : p.h));
    c.pitcherE = (c.pitcherE ?? 0) + (p.errors ?? 0);

    player.seasonsPlayed = (player.seasonsPlayed ?? 0) + 1;
    if (
      typeof player.debutYear !== 'number' ||
      player.debutYear > completedYear
    ) {
      player.debutYear = completedYear;
    }

    const clubKey =
      teamId && teamId !== 'FA' && teamId !== 'DRAFT'
        ? teamId
        : player.teamId && player.teamId !== 'FA' && player.teamId !== 'DRAFT'
          ? player.teamId
          : player.primaryTeamId;
    if (clubKey) {
      const gamesThisYear = Math.max(b.g, p.g);
      player.teamGamesMap[clubKey] =
        (player.teamGamesMap[clubKey] ?? 0) + gamesThisYear;

      // Update primaryTeamId to the team with the most MLB games played
      let bestTid = player.primaryTeamId ?? clubKey;
      let bestGames = -1;
      for (const [tid, gCount] of Object.entries(player.teamGamesMap)) {
        if (gCount > bestGames) {
          bestGames = gCount;
          bestTid = tid;
        }
      }
      player.primaryTeamId = bestTid;
    }
  }
}

export function computeHallOfFameScore(player: Player): {
  score: number;
  eligible: boolean;
  votePct: number;
} {
  const c = player.careerStats ?? createEmptyCareerStats();
  const a = player.awards ?? createEmptyPlayerAwards();
  const isPitcher = isPitcherRole(player.role);
  const seasons = player.seasonsPlayed ?? 0;

  let score = 0;

  if (!isPitcher) {
    if (c.H < 1000 && c.HR < 180) {
      return {score: 0, eligible: false, votePct: 0};
    }
    score += c.H / 44; // 2,500 H -> 56.8, 3,000 H -> 68.2
    score += c.HR / 10.5; // 400 HR -> 38.1, 500 HR -> 47.6
    score += c.RBI / 38; // 1,200 RBI -> 31.6
    score += Math.min(18, c.SB / 24);
    if (c.AB >= 1200) {
      const avg = c.H / c.AB;
      if (avg >= 0.315) score += 20;
      else if (avg >= 0.300) score += 13;
      else if (avg >= 0.285) score += 6;
    }
    score +=
      a.mvps * 18 +
      a.allStars * 3.5 +
      a.titles * 5 +
      a.championships * 4 +
      (seasons >= 12 ? 5 : 0);
  } else {
    const ip = c.outsPitched / 3;
    if (ip < 350 && c.SV < 150) {
      return {score: 0, eligible: false, votePct: 0};
    }
    score += c.W / 3.7; // 200 W -> 54.1
    score += c.pitcherSO / 54; // 2,500 K -> 46.3
    score += c.SV / 5.4; // 320 SV -> 59.3
    const minIpForEra = player.role === 'SP' ? 600 : 300;
    if (ip >= minIpForEra && c.outsPitched > 0) {
      const era = (c.ER * 27) / c.outsPitched;
      if (era <= 2.95) score += 18;
      else if (era <= 3.30) score += 11;
      else if (era <= 3.60) score += 5;
    }
    score +=
      a.cyYoungs * 20 +
      a.mvps * 18 +
      a.allStars * 3.5 +
      a.titles * 5 +
      a.championships * 4 +
      (seasons >= 12 ? 5 : 0);
  }

  const rounded = Math.round(score);
  const eligible = rounded >= 75;
  // Map 75..155 score smoothly onto realistic 75.2%..99.4% Hall of Fame ballot vote share
  const votePct = eligible
    ? round1(clampNum(75.2 + ((rounded - 75) / 80) * 24.2, 75.2, 99.4))
    : round1(clampNum((rounded / 75) * 68, 0, 69.9));

  return {score: rounded, eligible, votePct};
}

function buildHofPlaqueSummary(
  player: Player,
  primaryTeamName: string,
  careerSpan: string,
): string {
  const c = player.careerStats ?? createEmptyCareerStats();
  const a = player.awards ?? createEmptyPlayerAwards();
  const isPitcher = isPitcherRole(player.role);

  const accoladeBits: string[] = [];
  if (a.mvps > 0) accoladeBits.push(`${a.mvps}x MVP`);
  if (a.cyYoungs > 0) accoladeBits.push(`${a.cyYoungs}x Cy Young`);
  if (a.allStars > 0) accoladeBits.push(`${a.allStars}x All-Star`);
  if (a.championships > 0)
    accoladeBits.push(
      `${a.championships}x Diamond Classic Champion`,
    );
  const accClause =
    accoladeBits.length > 0 ? ` Earned ${accoladeBits.join(', ')} honors.` : '';

  if (!isPitcher) {
    return `Cornerstone ${player.position} for the ${primaryTeamName} (${careerSpan}), compiling ${c.H.toLocaleString('en-US')} career hits, ${c.HR} home runs, ${c.RBI.toLocaleString('en-US')} RBI, and a ${formatCareerAvg(c.H, c.AB)} lifetime average.${accClause}`;
  }
  if (player.role === 'CL' || c.SV >= 180) {
    return `Shutdown late-inning reliever remembered in ${primaryTeamName} colors (${careerSpan}), finishing with ${c.SV} career saves, a ${formatCareerEra(c.ER, c.outsPitched)} ERA, and ${c.pitcherSO.toLocaleString('en-US')} strikeouts.${accClause}`;
  }
  return `Dominant starting pitcher for the ${primaryTeamName} (${careerSpan}), posting ${c.W} career victories, ${c.pitcherSO.toLocaleString('en-US')} strikeouts, and a ${formatCareerEra(c.ER, c.outsPitched)} lifetime ERA across ${formatCareerIp(c.outsPitched)} innings.${accClause}`;
}

function shouldPlayerRetire(player: Player, isMinorOrFa: boolean): boolean {
  if (player.age >= 42) return true;
  if (player.age < 34) return false;

  const baseByAge: Record<number, number> = {
    34: isMinorOrFa && player.overall < 60 ? 0.25 : 0.0,
    35: 0.14,
    36: 0.24,
    37: 0.38,
    38: 0.56,
    39: 0.74,
    40: 0.88,
    41: 0.95,
  };
  let prob = baseByAge[player.age] ?? 0.5;

  // Low-OVR aging players retire sooner; still-elite veterans can hang on a year longer
  if (player.age >= 35 && player.overall < 64) {
    prob += 0.24;
  } else if (player.age >= 36 && player.overall < 70) {
    prob += 0.12;
  } else if (player.overall >= 82 && player.age <= 38) {
    prob *= 0.65;
  }
  if (isMinorOrFa && player.age >= 35) {
    prob += 0.18;
  }
  return Math.random() < clampNum(prob, 0, 1);
}

function createReplacementPlayer(
  id: string,
  teamId: string,
  position: Position,
  role: Player['role'],
  level: 'PLB' | 'MILB',
  usedNames: Set<string>,
  usedJerseys: Set<number>,
  seasonYear: number,
): Player {
  const isPitcher = isPitcherRole(role);
  const ethnicity = pickRandomEthnicity();
  const name = generateEthnicName(ethnicity, usedNames);
  const age = level === 'PLB' ? 23 + Math.floor(Math.random() * 4) : 19 + Math.floor(Math.random() * 4);
  const batsRoll = Math.random();
  const bats: 'R' | 'L' | 'S' = batsRoll < 0.62 ? 'R' : batsRoll < 0.88 ? 'L' : 'S';
  const throws: 'R' | 'L' = Math.random() < 0.72 ? 'R' : 'L';
  const base = level === 'PLB' ? 58 : 48;
  const span = level === 'PLB' ? 14 : 15;

  const r = (min: number, max: number) =>
    Math.floor(Math.random() * (max - min + 1)) + min;

  let contact = 30;
  let power = 26;
  let speed = 38;
  let defense = 58;
  let velocity = 36;
  let control = 34;
  let movement: number | undefined;
  let stamina = 72;
  let overall = 60;

  if (!isPitcher) {
    contact = clampNum(base + r(-5, span), 36, 82);
    power = clampNum(base + r(-6, span), 32, 84);
    speed = clampNum(base + r(-8, span), 30, 88);
    defense = generatePositionWeightedDefense(position, 0, speed, level);
    overall = Math.min(
      78,
      computePositionPlayerOverall(position, contact, power, speed, defense),
    );
  } else {
    velocity = clampNum(base + r(-2, span + 2), 44, 86);
    control = clampNum(base + r(-5, span), 38, 84);
    stamina = role === 'SP' ? r(66, 88) : r(36, 58);
    defense = generatePositionWeightedDefense(position, 0, speed, level);
    movement = generatePitcherMovement(velocity, control, {
      tierOffset: level === 'PLB' ? -4 : -13,
    });
    overall = computePitcherOverall(
      {role, velocity, control, movement, stamina},
      {min: 44, max: 78, relieverEndurance: stamina},
    );
  }

  const potential = computePlayerPotential(overall, age);
  const p: Player = {
    id,
    teamId,
    name,
    position,
    role,
    age,
    ethnicity,
    jerseyNumber: assignJerseyNumber(usedJerseys, isPitcher),
    portraitSeed: r(1, 9999),
    bats,
    throws,
    contact,
    power,
    speed,
    defense,
    velocity,
    control,
    ...(isPitcher && movement !== undefined ? {movement} : {}),
    stamina,
    overall,
    potential,
    level,
    lineupSlot: null,
    rotationSlot: null,
    restDays: 5,
    injury: null,
    isAllStar: false,
    scoutingGrade: computeScoutingGrade(potential, overall),
    ...(() => {
      const sal =
        level === 'PLB'
          ? round1(0.9 + Math.max(0, overall - 60) * 0.12)
          : 0.8;
      const sched = [sal, sal, sal];
      return {
        contract: {
          salary: sal,
          yearsRemaining: 3,
          signedSeason: seasonYear,
          salarySchedule: sched,
        },
        salarySchedule: [...sched],
      };
    })(),
    batting: createEmptyBatting(),
    pitching: createEmptyPitching(),
    minorStats: createEmptyMinorStats(),
    careerStats: createEmptyCareerStats(),
    careerPlayoffs: createEmptyCareerPlayoffStats(),
    seasonsPlayed: 0,
    primaryTeamId: teamId,
    teamGamesMap: {},
    debutYear: seasonYear,
    awards: createEmptyPlayerAwards(),
    potgAwards: 0,
    careerPotgAwards: 0,
  };
  return p;
}

function formatRetireeHeadline(player: Player): string {
  const c = player.careerStats ?? createEmptyCareerStats();
  if (!isPitcherRole(player.role)) {
    return `${c.H.toLocaleString('en-US')} H · ${c.HR} HR · ${c.RBI} RBI · ${formatCareerAvg(c.H, c.AB)} AVG`;
  }
  if (player.role === 'CL' || c.SV >= 100) {
    return `${c.SV} SV · ${formatCareerEra(c.ER, c.outsPitched)} ERA · ${c.pitcherSO} K`;
  }
  return `${c.W}-${c.L} · ${formatCareerEra(c.ER, c.outsPitched)} ERA · ${c.pitcherSO} K`;
}

/**
 * Executed at the start of `advanceToNextSeason` BEFORE resetting player season stats:
 * 1. Folds completed season MLB stats into `careerStats` & updates `primaryTeamId` / `seasonsPlayed`.
 * 2. Retires eligible aging players across all 30 MLB rosters, Minor Leagues, and Free Agents.
 * 3. Evaluates every retiree for automatic Hall of Fame induction & appends inductees.
 * 4. Replenishes any club that falls below Pro roster minimums (12H / 10P) + populated single-level Minor League.
 */
export function foldSeasonStatsAndProcessRetirements(
  state: SeasonState,
  completedYear: number,
  usedNames: Set<string>,
): OffseasonArchiveReport {
  if (!Array.isArray(state.hallOfFame)) {
    state.hallOfFame = createInauguralHallOfFame();
  }
  if (!Array.isArray(state.retiredPlayers)) {
    state.retiredPlayers = [];
  }

  const nextYear = completedYear + 1;
  const newHofInductees: HallOfFameInductee[] = [];
  const retiredThisOffseason: RetiredPlayerSummary[] = [];

  const handleRetiree = (player: Player, fallbackTeamId?: string) => {
    const pTeamId =
      player.primaryTeamId && state.teams[player.primaryTeamId]
        ? player.primaryTeamId
        : fallbackTeamId && state.teams[fallbackTeamId]
          ? fallbackTeamId
          : state.teamOrder[0];
    const primaryTeam = state.teams[pTeamId];
    const primaryTeamName = primaryTeam
      ? `${primaryTeam.city} ${primaryTeam.mascot}`
      : 'Diamond Ledger Club';
    const primaryTeamAbbr = primaryTeam?.code ?? 'PLB';
    const primaryColor = primaryTeam?.primaryColor ?? '#4F5760';
    const secondaryColor = primaryTeam?.secondaryColor ?? '#C8922A';

    const evalRes = computeHallOfFameScore(player);
    const debut = Math.min(completedYear, player.debutYear ?? completedYear);
    const careerSpan = debut < completedYear ? `${debut}–${completedYear}` : `${completedYear}`;

    const alreadyInHof = state.hallOfFame!.some(
      (h) => h.playerId === player.id,
    );
    let inducted = false;

    if (evalRes.eligible && !alreadyInHof) {
      inducted = true;
      const inductee: HallOfFameInductee = {
        playerId: player.id,
        name: player.name,
        position: player.position,
        role: player.role,
        ethnicity: player.ethnicity,
        retirementAge: player.age,
        jerseyNumber: player.jerseyNumber,
        portraitSeed: player.portraitSeed,
        primaryTeamId: pTeamId,
        primaryTeamName,
        primaryTeamAbbr,
        primaryColor,
        secondaryColor,
        inductionYear: nextYear,
        careerSpan,
        votePct: evalRes.votePct,
        hofScore: evalRes.score,
        seasonsPlayed: Math.max(1, player.seasonsPlayed ?? 1),
        plaqueSummary: buildHofPlaqueSummary(player, primaryTeamName, careerSpan),
        careerStats: {...(player.careerStats ?? createEmptyCareerStats())},
        careerPlayoffs: normalizeCareerPlayoffs(player.careerPlayoffs),
        awards: {...(player.awards ?? createEmptyPlayerAwards())},
      };
      state.hallOfFame!.unshift(inductee);
      newHofInductees.push(inductee);
    }

    const summary: RetiredPlayerSummary = {
      playerId: player.id,
      name: player.name,
      position: player.position,
      role: player.role,
      retirementAge: player.age,
      retiredYear: completedYear,
      primaryTeamAbbr,
      primaryColor,
      inductedHof: inducted,
      headlineStats: formatRetireeHeadline(player),
    };
    retiredThisOffseason.push(summary);
  };

  // 1. Fold completed season MLB stats & process retirements across all 30 clubs
  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;

    // Fold MLB stats for both active roster and any optioned minor leaguers who saw MLB action
    team.roster.forEach((p) =>
      foldCompletedSeasonIntoPlayerCareer(p, completedYear, team.id),
    );
    team.minorRoster?.forEach((p) =>
      foldCompletedSeasonIntoPlayerCareer(p, completedYear, team.id),
    );

    const remainingMlb: Player[] = [];
    const vacatedRoles: Array<{pos: Position; role: Player['role']}> = [];

    for (const p of team.roster) {
      if (shouldPlayerRetire(p, false)) {
        handleRetiree(p, team.id);
        vacatedRoles.push({pos: p.position, role: p.role});
      } else {
        remainingMlb.push(p);
      }
    }
    team.roster = remainingMlb;

    const remainingMinors: Player[] = [];
    for (const mp of team.minorRoster ?? []) {
      if (shouldPlayerRetire(mp, true)) {
        handleRetiree(mp, team.id);
      } else {
        remainingMinors.push(mp);
      }
    }
    team.minorRoster = remainingMinors;

    const usedJerseys = new Set<number>([
      ...team.roster.map((p) => p.jerseyNumber),
      ...team.minorRoster.map((p) => p.jerseyNumber),
    ]);

    // 2. Replenish retired Pro slots from Minor League promotions or young replacements
    // (uncapped Pro roster: always replenish when below 12H/10P minimums, or to maintain baseline depth)
    const isUserClub = team.id === state.userTeamId;
    let repSeq = 0;
    for (const slot of vacatedRoles) {
      const wantPitcher = isPitcherRole(slot.role);
      const hittersNow = team.roster.filter((p) => !isPitcherRole(p.role)).length;
      const pitchersNow = team.roster.filter((p) => isPitcherRole(p.role)).length;
      const needsThisSide = wantPitcher
        ? pitchersNow < MIN_PRO_PITCHERS
        : hittersNow < MIN_PRO_HITTERS;
      if (!needsThisSide && team.roster.length >= MIN_PRO_HITTERS + MIN_PRO_PITCHERS + 3) {
        continue;
      }
      const promoIdx = team.minorRoster
        .map((p, idx) => ({p, idx}))
        .filter(({p}) => isPitcherRole(p.role) === wantPitcher)
        .sort((a, b) => b.p.overall - a.p.overall)[0]?.idx;

      if (promoIdx !== undefined && promoIdx >= 0) {
        const [promoted] = team.minorRoster.splice(promoIdx, 1);
        promoted.level = 'PLB';
        promoted.teamId = team.id;
        promoted.role = wantPitcher
          ? slot.role
          : promoted.role === 'STARTER'
            ? 'STARTER'
            : 'BENCH';
        if (wantPitcher) promoted.position = slot.pos;
        promoted.lineupSlot = null;
        promoted.rotationSlot = null;
        team.roster.push(promoted);
      } else {
        repSeq++;
        team.roster.push(
          createReplacementPlayer(
            `${team.id}_rep_${nextYear}_${repSeq}`,
            team.id,
            slot.pos,
            slot.role,
            'PLB',
            usedNames,
            usedJerseys,
            nextYear,
          ),
        );
      }
    }

    // Safety floor: guarantee every club meets Min 12 Hitters / 10 Pitchers (no upper cap!)
    let floorGuard = 0;
    while (floorGuard < 30) {
      floorGuard++;
      const hittersNow = team.roster.filter((p) => !isPitcherRole(p.role)).length;
      const pitchersNow = team.roster.filter((p) => isPitcherRole(p.role)).length;
      const needHitter = hittersNow < MIN_PRO_HITTERS;
      const needPitcher = pitchersNow < MIN_PRO_PITCHERS;
      if (!needHitter && !needPitcher) break;
      repSeq++;
      team.roster.push(
        createReplacementPlayer(
          `${team.id}_fill_${nextYear}_${repSeq}`,
          team.id,
          needPitcher ? 'RP' : 'LF',
          needPitcher ? 'RP' : 'BENCH',
          'PLB',
          usedNames,
          usedJerseys,
          nextYear,
        ),
      );
    }

    // Repair 9-man lineup & pitching slots cleanly (NEVER convert 6th+ SP to RP!)
    const hitters = team.roster
      .filter((p) => !isPitcherRole(p.role))
      .sort((a, b) => b.overall - a.overall);
    hitters.forEach((h, idx) => {
      if (idx < 9) {
        h.role = 'STARTER';
        h.lineupSlot = idx + 1;
      } else {
        h.role = 'BENCH';
        h.lineupSlot = null;
      }
    });

    const pitchers = team.roster.filter((p) => isPitcherRole(p.role));
    const sps = pitchers
      .filter((p) => p.role === 'SP')
      .sort((a, b) => b.overall - a.overall);
    if (!isUserClub) {
      while (sps.length < 5) {
        const cand = pitchers
          .filter((p) => p.role !== 'SP')
          .sort((a, b) => b.stamina - a.stamina || b.overall - a.overall)[0];
        if (!cand) break;
        cand.role = 'SP';
        cand.position = 'SP';
        sps.push(cand);
      }
    }
    const rps = pitchers
      .filter((p) => p.role !== 'SP')
      .sort((a, b) => b.velocity - a.velocity);
    rps.forEach((rp, idx) => {
      rp.rotationSlot = null;
      rp.role = idx === 0 ? 'CL' : 'RP';
      rp.position = idx === 0 ? 'CL' : 'RP';
    });
    normalizePitchingStaffSlotsPreserveRoles(team);

    // Sync defensive assignments cleanly after retirements & promotions
    syncTeamDefensiveAssignments(team);

    // 3. Ensure single-level Minor League affiliate stays populated (>= 11 players)
    const minorPositions: Array<{pos: Position; role: Player['role']}> = [
      {pos: 'SS', role: 'BENCH'},
      {pos: 'CF', role: 'BENCH'},
      {pos: 'SP', role: 'SP'},
      {pos: 'RP', role: 'RP'},
      {pos: '3B', role: 'BENCH'},
      {pos: 'C', role: 'BENCH'},
    ];
    let minorFillIdx = 0;
    while (team.minorRoster.length < 11) {
      const tpl = minorPositions[minorFillIdx % minorPositions.length];
      minorFillIdx++;
      team.minorRoster.push(
        createReplacementPlayer(
          `${team.id}_milb_fill_${nextYear}_${minorFillIdx}`,
          team.id,
          tpl.pos,
          tpl.role,
          'MILB',
          usedNames,
          usedJerseys,
          nextYear,
        ),
      );
    }

    // Guarantee newly promoted / replacement players never visually collide with teammates
    assignDistinctPortraitSeedsForGroup(team.roster);
    assignDistinctPortraitSeedsForGroup(team.minorRoster);
  }

  // 4. Process retirements among Free Agents too
  for (const fa of state.freeAgents ?? []) {
    if (shouldPlayerRetire(fa, true)) {
      handleRetiree(fa);
    }
  }

  // Persist bounded retiredPlayers history
  state.retiredPlayers = [
    ...retiredThisOffseason,
    ...state.retiredPlayers,
  ].slice(0, 150);

  // Keep Hall of Fame sorted by newest induction year then votePct
  state.hallOfFame.sort(
    (a, b) => b.inductionYear - a.inductionYear || b.votePct - a.votePct,
  );

  const notableRetirees = [...retiredThisOffseason]
    .sort((a, b) => Number(b.inductedHof) - Number(a.inductedHof) || b.retirementAge - a.retirementAge)
    .slice(0, 8);

  const report: OffseasonArchiveReport = {
    completedYear,
    totalRetired: retiredThisOffseason.length,
    notableRetirees,
    newHofInductees,
    dismissed: false,
  };
  state.lastOffseasonReport = report;

  if (state.pulse && (newHofInductees.length > 0 || retiredThisOffseason.length > 0)) {
    const hofText =
      newHofInductees.length > 0
        ? `Hall of Fame Class of ${nextYear}: ${newHofInductees.map((h) => `${h.name} (${h.primaryTeamAbbr}, ${h.votePct}%)`).join(', ')} inducted!`
        : `${retiredThisOffseason.length} veterans retired across the league after ${completedYear}.`;
    applyPulseDelta(state, {
      category: 'HOF',
      dateStr: `${nextYear}-04-01`,
      summary: hofText,
    });
  }

  return report;
}

// ============================================================================
// 7. NON-DESTRUCTIVE SAVE HYDRATION & PRE-SEED MIGRATION
// ============================================================================

function hasAnyPlayedRegularGame(state: SeasonState): boolean {
  return Object.values(state.teams ?? {}).some(
    (t) => (t.wins ?? 0) + (t.losses ?? 0) > 0,
  );
}

function hasPreStartSyntheticCareer(player: Player): boolean {
  if (typeof player.debutYear === 'number' && player.debutYear < SEASON_YEAR) {
    return true;
  }
  if ((player.seasonsPlayed ?? 0) > 0) return true;
  const c = player.careerStats;
  if (
    c &&
    (c.G > 0 ||
      c.AB > 0 ||
      c.H > 0 ||
      c.HR > 0 ||
      c.pitcherG > 0 ||
      c.outsPitched > 0 ||
      c.W > 0 ||
      c.SV > 0)
  ) {
    return true;
  }
  const a = player.awards;
  const organicAllStarOnly =
    Boolean(player.isAllStar) ||
    (a?.allStarYears ?? []).some((y) => y >= SEASON_YEAR);
  if (
    a &&
    (a.mvps > 0 ||
      a.cyYoungs > 0 ||
      a.titles > 0 ||
      a.championships > 0 ||
      (a.allStars > 0 && !organicAllStarOnly))
  ) {
    return true;
  }
  return false;
}

export function hydrateSeasonHistoryAndRecords(
  state: SeasonState,
): SeasonState {
  const year = state.year || SEASON_YEAR;

  if (!Array.isArray(state.seasonHistory)) {
    state.seasonHistory = [];
  } else {
    state.seasonHistory = state.seasonHistory.map((entry) => ({
      ...entry,
      userFinish: entry.userFinish
        ? {
            ...entry.userFinish,
            playoffFinishLabel: normalizeDiamondClassicText(
              entry.userFinish.playoffFinishLabel,
            ),
          }
        : entry.userFinish,
      notableRecordsBroken: Array.isArray(entry.notableRecordsBroken)
        ? entry.notableRecordsBroken.map((note) =>
            normalizeDiamondClassicText(note),
          )
        : [],
    }));
  }

  const noArchivedSeasons = state.seasonHistory.length === 0;
  const anyGamesPlayed = hasAnyPlayedRegularGame(state);
  const isUnplayedSave =
    noArchivedSeasons && (state.currentDayIndex ?? 0) === 0 && !anyGamesPlayed;

  const isPostseasonOrDone =
    state.phase === 'POSTSEASON' || state.phase === 'COMPLETED';
  const syncPlayer = (p: Player, teamId?: string) => {
    if (
      isUnplayedSave ||
      (noArchivedSeasons && !isPostseasonOrDone && hasPreStartSyntheticCareer(p))
    ) {
      resetPlayerCareerHistory(p, year, teamId);
    } else {
      initializePlayerCareerHistory(p, year, teamId);
    }
  };

  Object.values(state.teams ?? {}).forEach((team) => {
    team.roster?.forEach((p) => syncPlayer(p, team.id));
    team.minorRoster?.forEach((p) => syncPlayer(p, team.id));
  });
  state.freeAgents?.forEach((p) => syncPlayer(p));
  state.draft?.prospects?.forEach((p) => syncPlayer(p));

  let strippedSeededRecords = false;
  if (
    isUnplayedSave ||
    !state.leagueRecords ||
    !state.leagueRecords.singleSeason ||
    !state.leagueRecords.career
  ) {
    state.leagueRecords = createInitialLeagueRecordBook();
  } else {
    for (const meta of RECORD_CATEGORY_LIST) {
      const ssRaw = state.leagueRecords.singleSeason[meta.key];
      if (!Array.isArray(ssRaw)) {
        state.leagueRecords.singleSeason[meta.key] = [];
      } else {
        const cleaned = ssRaw.filter(
          (e) => !e.isSeededLegend && e.yearNumber >= SEASON_YEAR,
        );
        if (cleaned.length !== ssRaw.length) strippedSeededRecords = true;
        state.leagueRecords.singleSeason[meta.key] = cleaned;
      }

      const carRaw = state.leagueRecords.career[meta.key];
      if (!Array.isArray(carRaw)) {
        state.leagueRecords.career[meta.key] = [];
      } else {
        const cleaned = carRaw.filter(
          (e) => !e.isSeededLegend && e.yearNumber >= SEASON_YEAR,
        );
        if (cleaned.length !== carRaw.length) strippedSeededRecords = true;
        state.leagueRecords.career[meta.key] = cleaned;
      }
    }
    if (!Array.isArray(state.leagueRecords.announcedRecordKeys)) {
      state.leagueRecords.announcedRecordKeys = [];
    }
  }

  if (isUnplayedSave || !Array.isArray(state.hallOfFame)) {
    state.hallOfFame = [];
  } else {
    state.hallOfFame = state.hallOfFame
      .filter(
        (h) =>
          !h.playerId.startsWith('hof_legend_') &&
          h.inductionYear >= SEASON_YEAR,
      )
      .map((h) => ({
        ...h,
        plaqueSummary: normalizeDiamondClassicText(h.plaqueSummary),
      }));
  }

  if (!Array.isArray(state.retiredPlayers)) {
    state.retiredPlayers = [];
  }

  // If a mid-Season-1 Turn 9 save had pre-seeded records stripped, immediately recompute live 2026 records
  if (strippedSeededRecords && anyGamesPlayed) {
    evaluateAndUpdateLeagueRecords(state, state.phase === 'COMPLETED');
  }

  return state;
}
