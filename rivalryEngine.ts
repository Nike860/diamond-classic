import type {
  LeagueWireItem,
  Player,
  PlayoffSeries,
  PostseasonRound,
  RivalryLedger,
  RivalryPlayoffMeeting,
  RivalrySeasonSeriesRecord,
  RivalryStarDeparture,
  RivalryStarDepartureReason,
  ScheduledGame,
  SeasonState,
  Team,
} from './baseballTypes';

/**
 * Master switch for narrative-only rivalry tracking data.
 * When `false`, every exported function in this module performs zero mutations
 * and returns empty / zero results.
 */
export const ENABLE_RIVALRY_STORYLINES = true;

const STAR_DEPARTURE_MIN_OVR = 78;
const MAX_STAR_DEPARTURES = 30;
const MAX_PLAYOFF_MEETINGS = 12;

/**
 * A PLB regular season + offseason cadence spans ~180 calendar days per seasonYear.
 * 210 days approximates ~14 calendar months (1 full season plus ~1 month carryover).
 */
const SEASON_CALENDAR_DAYS = 180;
const STAR_DEPARTURE_MAX_AGE_DAYS = 210;
const RECENT_SWEEP_WINDOW_DAYS = 30;
const MIN_GAMES_FOR_DIVISION_RACE = 15;

/**
 * Canonical sorted pair key for any two club IDs.
 */
export function pairKey(teamAId: string, teamBId: string): string {
  return teamAId < teamBId ? `${teamAId}|${teamBId}` : `${teamBId}|${teamAId}`;
}

/**
 * Returns a fresh empty RivalryLedger object.
 */
export function createEmptyRivalryLedger(): RivalryLedger {
  return {
    starDepartures: [],
    playoffMeetings: [],
    seasonSeries: {},
  };
}

function getEffectiveDayIndex(state: SeasonState): number {
  const raw = state?.currentDayIndex;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
}

function isStarDepartureExpired(
  entry: RivalryStarDeparture,
  curSeasonYear: number,
  curDayIndex: number,
): boolean {
  const ageDays =
    (curSeasonYear - entry.seasonYear) * SEASON_CALENDAR_DAYS +
    (curDayIndex - entry.dayIndex);
  return ageDays > STAR_DEPARTURE_MAX_AGE_DAYS;
}

function getGameWinnerId(game: ScheduledGame): string | null {
  if (game.homeScore > game.awayScore) return game.homeTeamId;
  if (game.awayScore > game.homeScore) return game.awayTeamId;
  return null;
}

function findLastSeriesSweep(
  sortedGames: ScheduledGame[],
): {winnerId: string; dayIndex: number} | null {
  let lastSweep: {winnerId: string; dayIndex: number} | null = null;
  let streakWinner: string | null = null;
  let streakCount = 0;
  let prevDayIndex = -999;

  for (const g of sortedGames) {
    const wId = getGameWinnerId(g);
    if (!wId) {
      streakWinner = null;
      streakCount = 0;
      prevDayIndex = g.dayIndex;
      continue;
    }
    if (wId === streakWinner && g.dayIndex - prevDayIndex <= 2) {
      streakCount += 1;
    } else {
      streakWinner = wId;
      streakCount = 1;
    }
    prevDayIndex = g.dayIndex;
    if (streakCount >= 3) {
      lastSweep = {winnerId: wId, dayIndex: g.dayIndex};
    }
  }

  return lastSweep;
}

function computeDivisionGamesBack(
  teams: Record<string, Team>,
  target: Team,
): number {
  let leader: Team | null = null;
  let leaderPct = -1;
  let leaderDiff = -Infinity;

  for (const t of Object.values(teams)) {
    if (!t || t.league !== target.league || t.division !== target.division) {
      continue;
    }
    const g = t.wins + t.losses;
    const pct = g > 0 ? t.wins / g : 0.5;
    const diff = t.runsScored - t.runsAllowed;
    if (
      !leader ||
      pct > leaderPct + 0.00001 ||
      (Math.abs(pct - leaderPct) <= 0.00001 &&
        (t.wins > leader.wins ||
          (t.wins === leader.wins && diff > leaderDiff)))
    ) {
      leader = t;
      leaderPct = pct;
      leaderDiff = diff;
    }
  }

  if (!leader || leader.id === target.id) return 0;
  return Math.max(
    0,
    (leader.wins - target.wins + (target.losses - leader.losses)) / 2,
  );
}

function hasRecentH2HSweep(
  sortedLiveH2H: ScheduledGame[],
  curDayIndex: number,
  curSeasonYear: number,
  prevSeasonRecord?: RivalrySeasonSeriesRecord,
): boolean {
  if (sortedLiveH2H.length >= 3) {
    // 1. Check 3+ consecutive head-to-head wins ending within the last ~30 days
    const lastGame = sortedLiveH2H[sortedLiveH2H.length - 1];
    const lastWinner = getGameWinnerId(lastGame);
    if (
      lastWinner &&
      curDayIndex - lastGame.dayIndex <= RECENT_SWEEP_WINDOW_DAYS
    ) {
      let tailStreak = 0;
      for (let i = sortedLiveH2H.length - 1; i >= 0; i--) {
        if (getGameWinnerId(sortedLiveH2H[i]) === lastWinner) {
          tailStreak += 1;
        } else {
          break;
        }
      }
      if (tailStreak >= 3) return true;
    }

    // 2. Check the most recent contiguous 3+ game series in state.games
    const contiguousSeries: ScheduledGame[][] = [];
    let currentSeries: ScheduledGame[] = [];
    for (const g of sortedLiveH2H) {
      if (
        currentSeries.length === 0 ||
        g.dayIndex - currentSeries[currentSeries.length - 1].dayIndex <= 2
      ) {
        currentSeries.push(g);
      } else {
        contiguousSeries.push(currentSeries);
        currentSeries = [g];
      }
    }
    if (currentSeries.length > 0) {
      contiguousSeries.push(currentSeries);
    }

    for (let i = contiguousSeries.length - 1; i >= 0; i--) {
      const series = contiguousSeries[i];
      if (series.length >= 3) {
        const firstWinner = getGameWinnerId(series[0]);
        if (
          firstWinner &&
          series.every((g) => getGameWinnerId(g) === firstWinner)
        ) {
          return true;
        }
        break;
      }
    }
  } else if (
    prevSeasonRecord?.lastSweepWinnerId &&
    curDayIndex <= RECENT_SWEEP_WINDOW_DAYS &&
    curSeasonYear - prevSeasonRecord.seasonYear >= 0 &&
    curSeasonYear - prevSeasonRecord.seasonYear <= 1
  ) {
    // Early in the following season, carry forward a late prior-season sweep
    return true;
  }

  return false;
}

/**
 * Returns `state.leagueWire.rivalry`, lazily initializing it if `state.leagueWire`
 * exists and `rivalry` (or any subfield) is missing.
 * When `ENABLE_RIVALRY_STORYLINES` is `false`, returns a fresh empty ledger
 * without mutating `state`.
 */
export function getRivalryLedger(state: SeasonState): RivalryLedger {
  if (!ENABLE_RIVALRY_STORYLINES || !state || !state.leagueWire) {
    return createEmptyRivalryLedger();
  }

  const lw = state.leagueWire;
  if (
    !lw.rivalry ||
    typeof lw.rivalry !== 'object' ||
    Array.isArray(lw.rivalry)
  ) {
    lw.rivalry = createEmptyRivalryLedger();
    return lw.rivalry;
  }

  if (!Array.isArray(lw.rivalry.starDepartures)) {
    lw.rivalry.starDepartures = [];
  }
  if (!Array.isArray(lw.rivalry.playoffMeetings)) {
    lw.rivalry.playoffMeetings = [];
  }
  if (
    !lw.rivalry.seasonSeries ||
    typeof lw.rivalry.seasonSeries !== 'object' ||
    Array.isArray(lw.rivalry.seasonSeries)
  ) {
    lw.rivalry.seasonSeries = {};
  }

  return lw.rivalry;
}

/**
 * Records a notable star player (`overall >= 78`) changing clubs between two
 * distinct teams. Prunes entries older than ~14 months, deduplicates same-day
 * moves for the same player & club pair, and caps history at 30 entries.
 */
export function recordStarDeparture(
  state: SeasonState,
  player: Player,
  fromTeamId: string,
  toTeamId: string,
  reason: RivalryStarDepartureReason,
): void {
  if (!ENABLE_RIVALRY_STORYLINES) return;
  if (!state || !state.leagueWire || !player) return;
  if (!fromTeamId || !toTeamId || fromTeamId === toTeamId) return;
  if ((player.overall ?? 0) < STAR_DEPARTURE_MIN_OVR) return;

  const ledger = getRivalryLedger(state);
  const curSeasonYear = state.year;
  const curDayIndex = getEffectiveDayIndex(state);
  const key = pairKey(fromTeamId, toTeamId);

  const retained = ledger.starDepartures.filter(
    (entry) =>
      entry &&
      !isStarDepartureExpired(entry, curSeasonYear, curDayIndex) &&
      !(
        entry.playerId === player.id &&
        entry.fromTeamId === fromTeamId &&
        entry.toTeamId === toTeamId &&
        entry.seasonYear === curSeasonYear &&
        entry.dayIndex === curDayIndex
      ),
  );

  const nextEntry: RivalryStarDeparture = {
    playerId: player.id,
    playerName: player.name,
    position: player.position,
    overall: player.overall,
    fromTeamId,
    toTeamId,
    pairKey: key,
    reason,
    seasonYear: curSeasonYear,
    dayIndex: curDayIndex,
  };

  ledger.starDepartures = [nextEntry, ...retained].slice(
    0,
    MAX_STAR_DEPARTURES,
  );
}

/**
 * Records a completed postseason series result (only when `series.winnerId` is set).
 * Deduplicates by `(seasonYear, round, pairKey)` and keeps the last 12 meetings.
 */
export function recordPlayoffSeriesResult(
  state: SeasonState,
  series: PlayoffSeries,
): void {
  if (!ENABLE_RIVALRY_STORYLINES) return;
  if (!state || !state.leagueWire || !series || !series.winnerId) return;

  const highId = series.highSeedTeamId;
  const lowId = series.lowSeedTeamId;
  if (!highId || !lowId || highId === lowId) return;

  const winnerId = series.winnerId;
  if (winnerId !== highId && winnerId !== lowId) return;

  const loserId = winnerId === highId ? lowId : highId;
  const winnerWins = winnerId === highId ? series.highWins : series.lowWins;
  const loserWins = winnerId === highId ? series.lowWins : series.highWins;
  const seasonYear = state.year;
  const key = pairKey(winnerId, loserId);

  const ledger = getRivalryLedger(state);
  const retained = ledger.playoffMeetings.filter(
    (m) =>
      m &&
      !(
        m.seasonYear === seasonYear &&
        m.round === series.round &&
        m.pairKey === key
      ),
  );

  const meeting: RivalryPlayoffMeeting = {
    id: `pm_${seasonYear}_${series.round}_${series.id}_${key}`,
    seriesId: series.id,
    seasonYear,
    round: series.round,
    winnerId,
    loserId,
    winnerWins,
    loserWins,
    pairKey: key,
  };

  ledger.playoffMeetings = [meeting, ...retained].slice(
    0,
    MAX_PLAYOFF_MEETINGS,
  );
}

/**
 * Snapshots every same-division team pair's regular-season head-to-head record
 * (played, non-postseason, non-All-Star games only) from `state.games` and
 * replaces `ledger.seasonSeries`. Call strictly before `state.games` is replaced
 * for the next season.
 */
export function snapshotSeasonSeries(state: SeasonState): void {
  if (!ENABLE_RIVALRY_STORYLINES) return;
  if (!state || !state.leagueWire || !state.teams || !state.games) return;

  const gamesByPair = new Map<
    string,
    {teamAId: string; teamBId: string; games: ScheduledGame[]}
  >();

  for (const game of Object.values(state.games)) {
    if (!game || !game.played || game.isPostseason || game.isAllStar) continue;
    const away = state.teams[game.awayTeamId];
    const home = state.teams[game.homeTeamId];
    if (!away || !home || away.id === home.id) continue;
    if (away.league !== home.league || away.division !== home.division) {
      continue;
    }

    const key = pairKey(away.id, home.id);
    let bucket = gamesByPair.get(key);
    if (!bucket) {
      const teamAId = away.id < home.id ? away.id : home.id;
      const teamBId = away.id < home.id ? home.id : away.id;
      bucket = {teamAId, teamBId, games: []};
      gamesByPair.set(key, bucket);
    }
    bucket.games.push(game);
  }

  const nextSnapshot: Record<string, RivalrySeasonSeriesRecord> = {};
  const seasonYear = state.year;

  for (const [key, bucket] of gamesByPair.entries()) {
    const sorted = [...bucket.games].sort(
      (a, b) => a.dayIndex - b.dayIndex || a.id.localeCompare(b.id),
    );
    let teamAWins = 0;
    let teamBWins = 0;

    for (const g of sorted) {
      const wId = getGameWinnerId(g);
      if (wId === bucket.teamAId) teamAWins += 1;
      else if (wId === bucket.teamBId) teamBWins += 1;
    }

    const sweep = findLastSeriesSweep(sorted);
    nextSnapshot[key] = {
      seasonYear,
      teamAId: bucket.teamAId,
      teamBId: bucket.teamBId,
      teamAWins,
      teamBWins,
      gamesPlayed: teamAWins + teamBWins,
      ...(sweep
        ? {
            lastSweepWinnerId: sweep.winnerId,
            lastSweepDayIndex: sweep.dayIndex,
          }
        : {}),
    };
  }

  const ledger = getRivalryLedger(state);
  ledger.seasonSeries = nextSnapshot;
}

/**
 * Pure rivalry heat evaluator (`0..100`, NEVER mutates `state`).
 * Combines 6 narrative rivalry factors:
 *   1. Same division (+25)
 *   2. Playoff meeting in the last 2 seasons (+30)
 *   3. Close season series (+10)
 *   4. Both clubs within 5 games of a division lead (+15)
 *   5. Recent former-star relationship (>= 78 OVR within ~14 months) (+20)
 *   6. Recent sweep (3+ consecutive H2H wins / recent 3+ game series sweep) (+10)
 */
export function getRivalryHeat(
  state: SeasonState,
  teamAId: string,
  teamBId: string,
): number {
  if (!ENABLE_RIVALRY_STORYLINES) return 0;
  if (!state || !teamAId || !teamBId || teamAId === teamBId) return 0;

  const teamA = state.teams?.[teamAId];
  const teamB = state.teams?.[teamBId];
  if (!teamA || !teamB) return 0;

  const rivalry = state.leagueWire?.rivalry;
  const key = pairKey(teamAId, teamBId);
  const curSeasonYear = state.year;
  const curDayIndex = getEffectiveDayIndex(state);

  let heat = 0;

  // 1. Same division (+25)
  if (teamA.league === teamB.league && teamA.division === teamB.division) {
    heat += 25;
  }

  // 2. Playoff meeting in the last 2 seasons (+30)
  const playoffMeetings = Array.isArray(rivalry?.playoffMeetings)
    ? rivalry.playoffMeetings
    : [];
  if (
    playoffMeetings.some(
      (m) =>
        m &&
        m.pairKey === key &&
        curSeasonYear - m.seasonYear >= 0 &&
        curSeasonYear - m.seasonYear <= 2,
    )
  ) {
    heat += 30;
  }

  // Gather live regular-season played H2H games between teamAId and teamBId
  const liveH2H: ScheduledGame[] = [];
  if (state.games && typeof state.games === 'object') {
    for (const g of Object.values(state.games)) {
      if (!g || !g.played || g.isPostseason || g.isAllStar) continue;
      if (
        (g.awayTeamId === teamAId && g.homeTeamId === teamBId) ||
        (g.awayTeamId === teamBId && g.homeTeamId === teamAId)
      ) {
        liveH2H.push(g);
      }
    }
  }
  liveH2H.sort((a, b) => a.dayIndex - b.dayIndex || a.id.localeCompare(b.id));

  // 3. Close season series (+10)
  const prevSeries = rivalry?.seasonSeries?.[key];
  let seriesGames = 0;
  let winsSideA = 0;
  let winsSideB = 0;

  if (liveH2H.length >= 3) {
    for (const g of liveH2H) {
      const wId = getGameWinnerId(g);
      if (wId === teamAId) winsSideA += 1;
      else if (wId === teamBId) winsSideB += 1;
    }
    seriesGames = winsSideA + winsSideB;
  } else if (prevSeries && prevSeries.gamesPlayed >= 3) {
    winsSideA = prevSeries.teamAWins;
    winsSideB = prevSeries.teamBWins;
    seriesGames = prevSeries.gamesPlayed;
  }

  if (
    seriesGames >= 3 &&
    Math.abs(winsSideA - winsSideB) <=
      Math.max(2, Math.floor(seriesGames * 0.15))
  ) {
    heat += 10;
  }

  // 4. Both clubs within 5 games of a division lead (+15)
  const teamAGames = teamA.wins + teamA.losses;
  const teamBGames = teamB.wins + teamB.losses;
  if (
    teamAGames >= MIN_GAMES_FOR_DIVISION_RACE &&
    teamBGames >= MIN_GAMES_FOR_DIVISION_RACE
  ) {
    const gbA = computeDivisionGamesBack(state.teams, teamA);
    const gbB = computeDivisionGamesBack(state.teams, teamB);
    if (gbA <= 5 && gbB <= 5) {
      heat += 15;
    }
  }

  // 5. Recent former-star relationship (+20)
  const departures = Array.isArray(rivalry?.starDepartures)
    ? rivalry.starDepartures
    : [];
  if (
    departures.some(
      (d) =>
        d &&
        d.pairKey === key &&
        (d.overall ?? 0) >= STAR_DEPARTURE_MIN_OVR &&
        !isStarDepartureExpired(d, curSeasonYear, curDayIndex),
    )
  ) {
    heat += 20;
  }

  // 6. Recent sweep (+10)
  if (hasRecentH2HSweep(liveH2H, curDayIndex, curSeasonYear, prevSeries)) {
    heat += 10;
  }

  return Math.max(0, Math.min(100, heat));
}

// ============================================================================
// RIVALRY STORYLINE HEADLINE EVALUATOR (PURE — NARRATIVE ONLY, ZERO RNG)
// ============================================================================

export type RivalryStorylineCategory =
  | 'DIVISION_SHOWDOWN'
  | 'REVENGE_GAME'
  | 'SERIES_SWEEP'
  | 'PLAYOFF_REMATCH';

export const RIVALRY_STORYLINE_BADGE_LABELS: Readonly<
  Record<RivalryStorylineCategory, string>
> = {
  DIVISION_SHOWDOWN: 'DIVISION SHOWDOWN',
  REVENGE_GAME: 'REVENGE GAME',
  SERIES_SWEEP: 'SERIES SWEEP',
  PLAYOFF_REMATCH: 'PLAYOFF REMATCH',
};

export interface RivalryStorylineCandidate {
  category: RivalryStorylineCategory;
  badgeLabel: string;
  pairKey: string;
  teamAId: string;
  teamBId: string;
  primaryTeamId: string;
  secondaryTeamId: string;
  opponentCode: string;
  involvesUser: boolean;
  heat: number;
  headline: string;
  subheadline: string;
  analystTake: string;
  dayIndex: number;
  dateStr: string;
  seasonYear: number;
  gameId?: string;
  seriesId?: string;
  playerId?: string;
  playerName?: string;
}

const MAX_RIVALRY_ITEMS_PER_DAY = 2;
const MAX_RIVALRY_ITEMS_PER_SEASON = 40;
const PAIR_COOLDOWN_DAYS = 10;
const DIVISION_SHOWDOWN_MIN_DAY = 60;
const DIVISION_SHOWDOWN_MAX_GB = 6;
const SERIES_SWEEP_MIN_DAY = 100;
const SERIES_SWEEP_MAX_RACE_GB = 5;

const RIVALRY_CATEGORY_SET = new Set<string>([
  'DIVISION_SHOWDOWN',
  'REVENGE_GAME',
  'SERIES_SWEEP',
  'PLAYOFF_REMATCH',
]);

const RIVALRY_CATEGORY_PRIORITY: Record<RivalryStorylineCategory, number> = {
  PLAYOFF_REMATCH: 4,
  REVENGE_GAME: 3,
  SERIES_SWEEP: 2,
  DIVISION_SHOWDOWN: 1,
};

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Non-persisted anti-repeat tracker per rivalry category.
 * Uses deterministic cycling — NEVER touches gameplay RNG (`Math.random()`).
 */
const lastRivalryVariantIndex = new Map<RivalryStorylineCategory, number>();

function pickRivalryVariant<T>(
  category: RivalryStorylineCategory,
  variants: readonly T[],
  seedKey: string,
): T {
  if (variants.length <= 1) return variants[0];
  let hash = 0;
  for (let i = 0; i < seedKey.length; i++) {
    hash = (hash * 31 + seedKey.charCodeAt(i)) | 0;
  }
  const prev = lastRivalryVariantIndex.get(category);
  let idx: number;
  if (prev !== undefined && prev >= 0 && prev < variants.length) {
    const step = 1 + (Math.abs(hash) % (variants.length - 1));
    idx = (prev + step) % variants.length;
  } else {
    idx = Math.abs(hash) % variants.length;
  }
  lastRivalryVariantIndex.set(category, idx);
  return variants[idx];
}

function safeClubName(team: Team | undefined | null): string {
  if (!team) return 'PLB Club';
  const full = `${team.city || ''} ${team.mascot || ''}`.trim();
  return full || team.code || team.id || 'PLB Club';
}

function safeClubCity(team: Team | undefined | null): string {
  if (!team) return 'Club';
  return (team.city || team.code || team.id || 'Club').trim();
}

function safeClubCode(team: Team | undefined | null): string {
  if (!team) return 'PLB';
  return (team.code || team.id?.toUpperCase() || 'PLB').trim();
}

function safeClubRecord(team: Team | undefined | null): string {
  const w = typeof team?.wins === 'number' && Number.isFinite(team.wins) ? team.wins : 0;
  const l = typeof team?.losses === 'number' && Number.isFinite(team.losses) ? team.losses : 0;
  return `${w}-${l}`;
}

function safeBallpark(team: Team | undefined | null): string {
  const bp = (team?.ballpark || '').trim();
  return bp || `${safeClubCity(team)} Park`;
}

function formatGbLabel(gb: number): string {
  if (!Number.isFinite(gb) || gb <= 0.05) return '1st';
  const rounded = Math.round(gb * 2) / 2;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} GB`;
}

function formatShortIsoDate(dateStr?: string | null): string | null {
  if (typeof dateStr !== 'string') return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  const monthLabel = SHORT_MONTH_NAMES[(m - 1 + 12) % 12] ?? 'Apr';
  return `${monthLabel} ${d}, ${y}`;
}

function formatPlayoffRoundLabel(round: PostseasonRound | undefined): string {
  switch (round) {
    case 'WC':
      return 'Wild Card Series';
    case 'DS':
      return 'Division Series';
    case 'LCS':
      return 'League Championship Series';
    case 'CS':
      return 'Diamond Classic';
    default:
      return 'Postseason Series';
  }
}

function isPlayerHealthy(player: Player | undefined | null): boolean {
  if (!player) return false;
  if (player.injury && (player.injury.daysRemaining ?? 0) > 0) return false;
  return true;
}

function isRivalryWireItem(item: LeagueWireItem | undefined | null): boolean {
  if (!item || item.kind !== 'GAME_MOMENT') return false;
  const cat = item.momentMeta?.category;
  return typeof cat === 'string' && RIVALRY_CATEGORY_SET.has(cat);
}

function getWireItemSeasonYear(
  item: LeagueWireItem,
  fallbackYear: number,
): number {
  if (typeof item.seasonYear === 'number' && Number.isFinite(item.seasonYear)) {
    return item.seasonYear;
  }
  if (typeof item.dateStr === 'string' && item.dateStr.length >= 4) {
    const parsed = Number(item.dateStr.slice(0, 4));
    if (Number.isFinite(parsed) && parsed > 1900) return parsed;
  }
  return fallbackYear;
}

function getWireItemPairKey(item: LeagueWireItem): string | null {
  if (typeof item.rivalryPairKey === 'string' && item.rivalryPairKey.length > 0) {
    return item.rivalryPairKey;
  }
  if (item.momentMeta?.teamId && item.momentMeta?.secondaryTeamId) {
    return pairKey(item.momentMeta.teamId, item.momentMeta.secondaryTeamId);
  }
  if (Array.isArray(item.involvedTeamIds) && item.involvedTeamIds.length >= 2) {
    return pairKey(item.involvedTeamIds[0], item.involvedTeamIds[1]);
  }
  return null;
}

function findRegularGameForPairOnDay(
  state: SeasonState,
  targetDayIndex: number,
  key: string,
): ScheduledGame | null {
  if (targetDayIndex < 0 || targetDayIndex >= state.calendarDays.length) {
    return null;
  }
  const day = state.calendarDays[targetDayIndex];
  if (
    !day ||
    day.isPostseason ||
    day.isOffDay ||
    day.isAllStarDay ||
    day.isDraftDay ||
    !Array.isArray(day.gameIds)
  ) {
    return null;
  }
  for (const gId of day.gameIds) {
    const g = state.games[gId];
    if (!g || g.isPostseason || g.isAllStar) continue;
    if (pairKey(g.awayTeamId, g.homeTeamId) === key) {
      return g;
    }
  }
  return null;
}

function describeSeasonSeriesSoFar(
  state: SeasonState,
  teamA: Team,
  teamB: Team,
  upToDayIndex: number,
): {winsA: number; winsB: number; total: number; phrase: string} {
  let winsA = 0;
  let winsB = 0;
  if (state.games && typeof state.games === 'object') {
    for (const g of Object.values(state.games)) {
      if (!g || !g.played || g.isPostseason || g.isAllStar) continue;
      if (g.dayIndex > upToDayIndex) continue;
      const matches =
        (g.awayTeamId === teamA.id && g.homeTeamId === teamB.id) ||
        (g.awayTeamId === teamB.id && g.homeTeamId === teamA.id);
      if (!matches) continue;
      const wId = getGameWinnerId(g);
      if (wId === teamA.id) winsA += 1;
      else if (wId === teamB.id) winsB += 1;
    }
  }
  const total = winsA + winsB;
  const codeA = safeClubCode(teamA);
  const codeB = safeClubCode(teamB);
  let phrase: string;
  if (total === 0) {
    phrase = 'first meeting this year';
  } else if (winsA === winsB) {
    phrase = `season series tied ${winsA}-${winsB}`;
  } else if (winsA > winsB) {
    phrase = `${codeA} lead the season series ${winsA}-${winsB}`;
  } else {
    phrase = `${codeB} lead the season series ${winsB}-${winsA}`;
  }
  return {winsA, winsB, total, phrase};
}

interface PendingStorylineSpec {
  category: RivalryStorylineCategory;
  pairKey: string;
  teamAId: string;
  teamBId: string;
  primaryTeamId: string;
  secondaryTeamId: string;
  involvesUser: boolean;
  heat: number;
  dayIndex: number;
  dateStr: string;
  seasonYear: number;
  gameId?: string;
  seriesId?: string;
  playerId?: string;
  playerName?: string;
  materialize: () => {
    headline: string;
    subheadline: string;
    analystTake: string;
  };
}

/**
 * Pure rivalry storyline evaluator (NEVER mutates `state`, NEVER publishes to
 * `state.leagueWire.items`, NEVER touches gameplay RNG).
 *
 * Returns up to 2 prioritized `RivalryStorylineCandidate` items for `dayIndex`,
 * strictly enforcing:
 *   - `ENABLE_RIVALRY_STORYLINES` master switch (`false` -> `[]`)
 *   - <= 2 rivalry items per day league-wide
 *   - <= 1 rivalry item per club pair per 10 days
 *   - <= 40 rivalry items per season
 */
export function evaluateRivalryStorylines(
  state: SeasonState,
  dayIndex: number,
): RivalryStorylineCandidate[] {
  if (!ENABLE_RIVALRY_STORYLINES) return [];
  if (
    !state ||
    !state.teams ||
    !state.games ||
    !Array.isArray(state.calendarDays)
  ) {
    return [];
  }
  if (
    typeof dayIndex !== 'number' ||
    !Number.isFinite(dayIndex) ||
    dayIndex < 0 ||
    dayIndex >= state.calendarDays.length
  ) {
    return [];
  }

  const day = state.calendarDays[dayIndex];
  if (!day || day.isOffDay || day.isDraftDay || day.isAllStarDay) {
    return [];
  }

  const curSeasonYear = state.year;
  const existingItems = Array.isArray(state.leagueWire?.items)
    ? state.leagueWire!.items
    : [];

  let alreadyThisSeason = 0;
  let alreadyToday = 0;
  const cooledDownPairs = new Set<string>();
  const announcedPostseasonSeriesIds = new Set<string>();

  for (const item of existingItems) {
    if (!isRivalryWireItem(item)) continue;
    const itemYear = getWireItemSeasonYear(item, curSeasonYear);
    if (itemYear !== curSeasonYear) continue;
    alreadyThisSeason += 1;
    if (item.dayIndex === dayIndex) {
      alreadyToday += 1;
    }
    const pKey = getWireItemPairKey(item);
    if (pKey && Math.abs(dayIndex - item.dayIndex) < PAIR_COOLDOWN_DAYS) {
      cooledDownPairs.add(pKey);
    }
    if (
      item.momentMeta?.category === 'PLAYOFF_REMATCH' &&
      item.momentMeta?.seriesId
    ) {
      announcedPostseasonSeriesIds.add(item.momentMeta.seriesId);
    }
  }

  const seasonRemaining = Math.max(
    0,
    MAX_RIVALRY_ITEMS_PER_SEASON - alreadyThisSeason,
  );
  const dayRemaining = Math.max(0, MAX_RIVALRY_ITEMS_PER_DAY - alreadyToday);
  const maxToEmit = Math.min(seasonRemaining, dayRemaining);
  if (maxToEmit <= 0) return [];

  const rivalry = state.leagueWire?.rivalry;
  const playoffMeetings = Array.isArray(rivalry?.playoffMeetings)
    ? rivalry!.playoffMeetings
    : [];
  const starDepartures = Array.isArray(rivalry?.starDepartures)
    ? rivalry!.starDepartures
    : [];

  const userTeamId = state.userTeamId;
  const dateStr = day.dateStr || `${curSeasonYear}-04-01`;
  const pending: PendingStorylineSpec[] = [];

  // --------------------------------------------------------------------------
  // A. REGULAR-SEASON SERIES TRIGGERS (DIVISION_SHOWDOWN, SERIES_SWEEP,
  //    REVENGE_GAME, PLAYOFF_REMATCH)
  // --------------------------------------------------------------------------
  if (!day.isPostseason && Array.isArray(day.gameIds) && day.gameIds.length > 0) {
    const seenPairsOnDay = new Set<string>();

    for (const gId of day.gameIds) {
      const game = state.games[gId];
      if (!game || !game.played || game.isPostseason || game.isAllStar) {
        continue;
      }

      const away = state.teams[game.awayTeamId];
      const home = state.teams[game.homeTeamId];
      if (!away || !home || away.id === home.id) continue;

      const key = pairKey(away.id, home.id);
      if (seenPairsOnDay.has(key)) continue;
      seenPairsOnDay.add(key);

      if (cooledDownPairs.has(key)) continue;

      // Detect regular-season series START (no game on dayIndex - 1, 3-4 consecutive days)
      const prevDayGame = findRegularGameForPairOnDay(state, dayIndex - 1, key);
      let isSeriesStart = false;
      let seriesStartLen = 1;
      if (!prevDayGame) {
        for (let offset = 1; offset <= 4; offset++) {
          const nextG = findRegularGameForPairOnDay(state, dayIndex + offset, key);
          if (!nextG) break;
          seriesStartLen += 1;
        }
        isSeriesStart = seriesStartLen === 3 || seriesStartLen === 4;
      }

      // Detect regular-season series END (no game on dayIndex + 1, 3-4 consecutive played games)
      const nextDayGame = findRegularGameForPairOnDay(state, dayIndex + 1, key);
      const endingSeriesGames: ScheduledGame[] = [game];
      let isSeriesEnd = false;
      if (!nextDayGame) {
        for (let offset = 1; offset <= 4; offset++) {
          const prevG = findRegularGameForPairOnDay(state, dayIndex - offset, key);
          if (!prevG || !prevG.played) break;
          endingSeriesGames.unshift(prevG);
        }
        isSeriesEnd =
          endingSeriesGames.length === 3 || endingSeriesGames.length === 4;
      }

      if (!isSeriesStart && !isSeriesEnd) continue;

      const involvesUser = away.id === userTeamId || home.id === userTeamId;
      const heat = getRivalryHeat(state, away.id, home.id);
      const seriesSummary = describeSeasonSeriesSoFar(state, away, home, dayIndex);
      const awayName = safeClubName(away);
      const homeName = safeClubName(home);
      const awayCode = safeClubCode(away);
      const homeCode = safeClubCode(home);
      const awayRec = safeClubRecord(away);
      const homeRec = safeClubRecord(home);
      const parkName = safeBallpark(home);

      // 1. DIVISION_SHOWDOWN (Regular season, series start, same division, dayIndex >= 60, both <= 6 GB)
      if (
        isSeriesStart &&
        dayIndex >= DIVISION_SHOWDOWN_MIN_DAY &&
        away.league === home.league &&
        away.division === home.division
      ) {
        const gbAway = computeDivisionGamesBack(state.teams, away);
        const gbHome = computeDivisionGamesBack(state.teams, home);
        if (
          gbAway <= DIVISION_SHOWDOWN_MAX_GB &&
          gbHome <= DIVISION_SHOWDOWN_MAX_GB
        ) {
          const divName = `${away.league} ${away.division}`;
          const primaryTeam =
            home.id === userTeamId
              ? home
              : away.id === userTeamId
                ? away
                : home;
          const secondaryTeam = primaryTeam.id === home.id ? away : home;
          const gbAwayTxt = formatGbLabel(gbAway);
          const gbHomeTxt = formatGbLabel(gbHome);

          pending.push({
            category: 'DIVISION_SHOWDOWN',
            pairKey: key,
            teamAId: away.id,
            teamBId: home.id,
            primaryTeamId: primaryTeam.id,
            secondaryTeamId: secondaryTeam.id,
            involvesUser,
            heat,
            dayIndex,
            dateStr,
            seasonYear: curSeasonYear,
            gameId: game.id,
            materialize: () =>
              pickRivalryVariant(
                'DIVISION_SHOWDOWN',
                [
                  {
                    headline: `DIVISION SHOWDOWN: ${awayName} & ${homeName} Collide in Crucial ${divName} Set`,
                    subheadline: `${awayCode} (${awayRec}, ${gbAwayTxt}) at ${homeCode} (${homeRec}, ${gbHomeTxt}) · ${seriesStartLen}-game series at ${parkName}`,
                    analystTake: `Pennant tension builds in the ${divName} with both clubs squarely in the hunt (${seriesSummary.phrase}). Every inning of this ${seriesStartLen}-game clash carries October weight.`,
                  },
                  {
                    headline: `HIGH STAKES IN ${divName.toUpperCase()}: ${awayCode} Visits ${homeCode} With Division Crown in Sight`,
                    subheadline: `${awayName} (${awayRec}) vs. ${homeName} (${homeRec}) · ${seriesSummary.phrase}`,
                    analystTake: `With ${awayCode} (${gbAwayTxt}) and ${homeCode} (${gbHomeTxt}) locked within striking distance of the ${divName} lead, this ${seriesStartLen}-game series at ${parkName} could swing the standings.`,
                  },
                  {
                    headline: `PENNANT RACE SPOTLIGHT: ${homeName} Host Rival ${awayName} in Key ${divName} Series`,
                    subheadline: `${divName} contenders square off (${awayCode} ${awayRec} · ${homeCode} ${homeRec}) · ${seriesSummary.phrase}`,
                    analystTake: `There is no room to blink in the ${divName}: ${awayName} (${gbAwayTxt}) and ${homeName} (${gbHomeTxt}) open a pivotal ${seriesStartLen}-game set at ${parkName}.`,
                  },
                  {
                    headline: `RIVALRY SERIES OPENER: ${awayCode} (${awayRec}) & ${homeCode} (${homeRec}) Battle for ${divName} Edge`,
                    subheadline: `${seriesStartLen}-game ${divName} clash at ${parkName} · ${seriesSummary.phrase}`,
                    analystTake: `Separated by razor-thin margins in the ${divName} (${awayCode} ${gbAwayTxt}, ${homeCode} ${gbHomeTxt}), both dugouts treat this ${seriesStartLen}-game showdown like early October.`,
                  },
                ],
                `div_${curSeasonYear}_${dayIndex}_${key}`,
              ),
          });
        }
      }

      // 2. SERIES_SWEEP (Regular season, 3- or 4-game series ended on dayIndex with 3-0 or 4-0 sweep, dayIndex >= 100, winner or loser <= 5 GB)
      if (isSeriesEnd && dayIndex >= SERIES_SWEEP_MIN_DAY) {
        const sweepWinnerId = getGameWinnerId(endingSeriesGames[0]);
        const isCleanSweep =
          Boolean(sweepWinnerId) &&
          endingSeriesGames.every((g) => getGameWinnerId(g) === sweepWinnerId);

        if (isCleanSweep && sweepWinnerId) {
          const winnerTeam = sweepWinnerId === home.id ? home : away;
          const loserTeam = sweepWinnerId === home.id ? away : home;
          const gbWinner = computeDivisionGamesBack(state.teams, winnerTeam);
          const gbLoser = computeDivisionGamesBack(state.teams, loserTeam);

          if (
            gbWinner <= SERIES_SWEEP_MAX_RACE_GB ||
            gbLoser <= SERIES_SWEEP_MAX_RACE_GB
          ) {
            const sweepLen = endingSeriesGames.length;
            const sweepScore = `${sweepLen}-0`;
            let winnerRuns = 0;
            let loserRuns = 0;
            for (const sg of endingSeriesGames) {
              if (sg.homeTeamId === winnerTeam.id) {
                winnerRuns += sg.homeScore;
                loserRuns += sg.awayScore;
              } else {
                winnerRuns += sg.awayScore;
                loserRuns += sg.homeScore;
              }
            }

            const wName = safeClubName(winnerTeam);
            const lName = safeClubName(loserTeam);
            const wCode = safeClubCode(winnerTeam);
            const lCode = safeClubCode(loserTeam);
            const wRec = safeClubRecord(winnerTeam);
            const lRec = safeClubRecord(loserTeam);
            const wDiv = `${winnerTeam.league} ${winnerTeam.division}`;
            const lDiv = `${loserTeam.league} ${loserTeam.division}`;
            const wGbTxt = formatGbLabel(gbWinner);
            const lGbTxt = formatGbLabel(gbLoser);
            const sweepSeriesSummary = describeSeasonSeriesSoFar(
              state,
              winnerTeam,
              loserTeam,
              dayIndex,
            );
            const raceNote =
              gbWinner <= SERIES_SWEEP_MAX_RACE_GB &&
              gbLoser <= SERIES_SWEEP_MAX_RACE_GB
                ? `${wCode} (${wGbTxt} in ${wDiv}) gain huge ground while dealing ${lCode} (${lGbTxt} in ${lDiv}) a stinging blow`
                : gbWinner <= SERIES_SWEEP_MAX_RACE_GB
                  ? `${wCode} surge in the ${wDiv} race (${wGbTxt}) with a statement ${sweepScore} sweep`
                  : `${wCode} play ruthless spoiler, denting ${lCode}'s ${lDiv} pennant push (${lGbTxt})`;

            pending.push({
              category: 'SERIES_SWEEP',
              pairKey: key,
              teamAId: winnerTeam.id,
              teamBId: loserTeam.id,
              primaryTeamId: winnerTeam.id,
              secondaryTeamId: loserTeam.id,
              involvesUser,
              heat,
              dayIndex,
              dateStr,
              seasonYear: curSeasonYear,
              gameId: game.id,
              materialize: () =>
                pickRivalryVariant(
                  'SERIES_SWEEP',
                  [
                    {
                      headline: `BROOMS OUT: ${wName} Complete ${sweepScore} Sweep of ${lName}`,
                      subheadline: `${wCode} (${wRec}) outscore ${lCode} (${lRec}) ${winnerRuns}-${loserRuns} across ${sweepLen} games · ${sweepSeriesSummary.phrase}`,
                      analystTake: `${raceNote}. ${wName} controlled every phase of the ${sweepLen}-game set to walk away with a spotless ${sweepScore} finish.`,
                    },
                    {
                      headline: `STATEMENT SWEEP: ${wCode} Blanks ${lCode} ${sweepScore} in Late-Season Series`,
                      subheadline: `${wName} (${wRec}, ${wGbTxt}) take all ${sweepLen} vs. ${lName} (${lRec}, ${lGbTxt}) · Runs: ${winnerRuns}-${loserRuns}`,
                      analystTake: `${raceNote}, leaving ${sweepSeriesSummary.phrase} as the stretch-run pressure intensifies.`,
                    },
                    {
                      headline: `${wName.toUpperCase()} RUN THE TABLE: ${sweepScore} Sweep Over ${lCode} Reshapes the Race`,
                      subheadline: `Combined score ${wCode} ${winnerRuns}, ${lCode} ${loserRuns} · ${sweepSeriesSummary.phrase}`,
                      analystTake: `${raceNote}. Sweeping ${sweepLen} straight late in the year sends a loud message across the PLB.`,
                    },
                    {
                      headline: `CLEAN SWEEP (${sweepScore}): ${wName} Dominate ${lName} Over ${sweepLen}-Game Set`,
                      subheadline: `${wCode} (${wRec}) vs. ${lCode} (${lRec}) · Outscored ${winnerRuns}-${loserRuns} · ${sweepSeriesSummary.phrase}`,
                      analystTake: `${raceNote}. ${lName} will have to regroup quickly after dropping all ${sweepLen} contests.`,
                    },
                  ],
                  `sweep_${curSeasonYear}_${dayIndex}_${key}`,
                ),
            });
          }
        }
      }

      // 3. REVENGE_GAME (Regular season, series start, non-expired former star within last season on opposing current roster & healthy)
      if (isSeriesStart && starDepartures.length > 0) {
        const matchingDeps: Array<{
          dep: RivalryStarDeparture;
          player: Player;
          currentTeam: Team;
          formerTeam: Team;
        }> = [];

        for (const dep of starDepartures) {
          if (!dep || dep.pairKey !== key) continue;
          if (
            curSeasonYear - dep.seasonYear < 0 ||
            curSeasonYear - dep.seasonYear > 1
          ) {
            continue;
          }
          if (isStarDepartureExpired(dep, curSeasonYear, dayIndex)) continue;

          const currentTeam =
            dep.toTeamId === away.id
              ? away
              : dep.toTeamId === home.id
                ? home
                : null;
          const formerTeam =
            dep.fromTeamId === away.id
              ? away
              : dep.fromTeamId === home.id
                ? home
                : null;
          if (!currentTeam || !formerTeam || currentTeam.id === formerTeam.id) {
            continue;
          }

          const livePlayer = (currentTeam.roster ?? []).find(
            (p) => p && p.id === dep.playerId,
          );
          if (!livePlayer || !isPlayerHealthy(livePlayer)) continue;

          matchingDeps.push({dep, player: livePlayer, currentTeam, formerTeam});
        }

        if (matchingDeps.length > 0) {
          matchingDeps.sort(
            (a, b) =>
              (b.player.overall ?? b.dep.overall ?? 0) -
                (a.player.overall ?? a.dep.overall ?? 0) ||
              b.dep.seasonYear - a.dep.seasonYear ||
              b.dep.dayIndex - a.dep.dayIndex ||
              a.dep.playerId.localeCompare(b.dep.playerId),
          );
          const best = matchingDeps[0];
          const {dep, player, currentTeam, formerTeam} = best;
          const starName = (player.name || dep.playerName || 'Former Star').trim();
          const starPos = player.position || dep.position || 'UTIL';
          const starOvr = player.overall ?? dep.overall ?? 80;
          const curName = safeClubName(currentTeam);
          const curCode = safeClubCode(currentTeam);
          const oldName = safeClubName(formerTeam);
          const oldCode = safeClubCode(formerTeam);
          const curRec = safeClubRecord(currentTeam);
          const oldRec = safeClubRecord(formerTeam);
          const depDateFormatted =
            dep.seasonYear === curSeasonYear
              ? formatShortIsoDate(state.calendarDays[dep.dayIndex]?.dateStr) ??
                `Day ${dep.dayIndex + 1} (${dep.seasonYear})`
              : `${dep.seasonYear}`;
          const departureClause =
            dep.reason === 'TRADE'
              ? `traded from ${oldCode} (${depDateFormatted})`
              : `signed away from ${oldCode} in free agency (${depDateFormatted})`;
          const revSeries = describeSeasonSeriesSoFar(
            state,
            currentTeam,
            formerTeam,
            dayIndex,
          );

          pending.push({
            category: 'REVENGE_GAME',
            pairKey: key,
            teamAId: currentTeam.id,
            teamBId: formerTeam.id,
            primaryTeamId: currentTeam.id,
            secondaryTeamId: formerTeam.id,
            involvesUser,
            heat,
            dayIndex,
            dateStr,
            seasonYear: curSeasonYear,
            gameId: game.id,
            playerId: player.id,
            playerName: starName,
            materialize: () =>
              pickRivalryVariant(
                'REVENGE_GAME',
                [
                  {
                    headline: `REVENGE SERIES: ${curCode} Star ${starName} Faces Former Club ${oldName}`,
                    subheadline: `${starPos} ${starName} (${starOvr} OVR) · ${departureClause} · ${revSeries.phrase}`,
                    analystTake: `All eyes are on ${starName} as ${curName} (${curRec}) open a ${seriesStartLen}-game set against ${oldName} (${oldRec}) at ${parkName} — his first chance this series to make his former clubhouse feel his absence.`,
                  },
                  {
                    headline: `FAMILIAR FOE: ${starName} Takes On Old Club ${oldCode} as ${curName} Open Series`,
                    subheadline: `${curCode} (${curRec}) vs. ${oldCode} (${oldRec}) · ${starName} (${starPos}, ${starOvr} OVR) ${departureClause}`,
                    analystTake: `Since being ${departureClause}, ${starName} has become a centerpiece for ${curName}. Expect extra juice on every pitch against ${oldName} (${revSeries.phrase}).`,
                  },
                  {
                    headline: `HOMECOMING HEAT: Former ${oldCode} Standout ${starName} Headlines ${curCode}-${oldCode} Series`,
                    subheadline: `${seriesStartLen}-game set at ${parkName} · ${starPos} ${starName} (${starOvr} OVR) · ${revSeries.phrase}`,
                    analystTake: `There is no hiding the storyline after ${starName} was ${departureClause}: facing ${oldName} gives the ${starOvr}-OVR standout a premier stage to deliver a statement.`,
                  },
                  {
                    headline: `EX-STAR SHOWDOWN: ${starName} & ${curName} Square Off Against Former Team ${oldCode}`,
                    subheadline: `${starName} (${starPos}, ${starOvr} OVR) · ${departureClause} · ${curCode} (${curRec}) vs. ${oldCode} (${oldRec})`,
                    analystTake: `Facing old teammates always brings an edge. ${starName} enters healthy and locked in for ${curName} as this ${seriesStartLen}-game set begins (${revSeries.phrase}).`,
                  },
                ],
                `rev_${curSeasonYear}_${dayIndex}_${key}_${player.id}`,
              ),
          });
        }
      }

      // 4A. PLAYOFF_REMATCH — Regular Season (series start, playoffMeetings within last 2 seasons)
      if (isSeriesStart && playoffMeetings.length > 0) {
        const recentMeetings = playoffMeetings
          .filter(
            (m) =>
              m &&
              m.pairKey === key &&
              curSeasonYear - m.seasonYear >= 0 &&
              curSeasonYear - m.seasonYear <= 2,
          )
          .sort((a, b) => b.seasonYear - a.seasonYear);

        const meeting = recentMeetings[0];
        if (meeting) {
          const roundLabel = formatPlayoffRoundLabel(meeting.round);
          const prevWinner = state.teams[meeting.winnerId];
          const prevLoser = state.teams[meeting.loserId];
          const prevWinnerCode = safeClubCode(prevWinner ?? home);
          const prevLoserCode = safeClubCode(prevLoser ?? away);
          const whenPhrase =
            meeting.seasonYear === curSeasonYear - 1
              ? `last year's ${roundLabel}`
              : `the ${meeting.seasonYear} ${roundLabel}`;
          const scoreTxt = `${meeting.winnerWins}-${meeting.loserWins}`;
          const primaryTeam =
            home.id === userTeamId
              ? home
              : away.id === userTeamId
                ? away
                : home;
          const secondaryTeam = primaryTeam.id === home.id ? away : home;

          pending.push({
            category: 'PLAYOFF_REMATCH',
            pairKey: key,
            teamAId: away.id,
            teamBId: home.id,
            primaryTeamId: primaryTeam.id,
            secondaryTeamId: secondaryTeam.id,
            involvesUser,
            heat,
            dayIndex,
            dateStr,
            seasonYear: curSeasonYear,
            gameId: game.id,
            materialize: () =>
              pickRivalryVariant(
                'PLAYOFF_REMATCH',
                [
                  {
                    headline: `PLAYOFF REMATCH: ${awayName} & ${homeName} Renew October Rivalry`,
                    subheadline: `Rematch of ${whenPhrase} (${prevWinnerCode} won ${scoreTxt}) · ${seriesSummary.phrase}`,
                    analystTake: `Bad blood lingers from ${whenPhrase}, when ${prevWinnerCode} eliminated ${prevLoserCode} in ${meeting.winnerWins + meeting.loserWins} games. Both clubs open a ${seriesStartLen}-game series at ${parkName}.`,
                  },
                  {
                    headline: `OCTOBER ECHOES: ${awayCode} Visits ${homeCode} in Rematch of ${whenPhrase}`,
                    subheadline: `${awayName} (${awayRec}) at ${homeName} (${homeRec}) · ${seriesSummary.phrase}`,
                    analystTake: `Memories of ${whenPhrase} (${prevWinnerCode} ${scoreTxt} over ${prevLoserCode}) add immediate postseason intensity to this ${seriesStartLen}-game set at ${parkName}.`,
                  },
                  {
                    headline: `UNFINISHED BUSINESS: ${prevLoserCode} Gets Another Crack at ${prevWinnerCode}`,
                    subheadline: `Clubs met in ${whenPhrase} (${prevWinnerCode} ${scoreTxt}) · ${seriesSummary.phrase}`,
                    analystTake: `After falling to ${prevWinnerCode} in ${whenPhrase}, ${prevLoserCode} enters this ${seriesStartLen}-game series looking to flip the script (${awayCode} ${awayRec} vs. ${homeCode} ${homeRec}).`,
                  },
                  {
                    headline: `POSTSEASON GRUDGE MATCH: ${awayName} & ${homeName} Meet Again at ${parkName}`,
                    subheadline: `${meeting.seasonYear} ${roundLabel} foes (${prevWinnerCode} ${scoreTxt}) · ${seriesSummary.phrase}`,
                    analystTake: `Whenever two clubs collide after battling in ${whenPhrase}, every at-bat carries extra edge — ${awayCode} (${awayRec}) and ${homeCode} (${homeRec}) begin a ${seriesStartLen}-game test.`,
                  },
                ],
                `pr_reg_${curSeasonYear}_${dayIndex}_${key}`,
              ),
          });
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // B. POSTSEASON PLAYOFF_REMATCH (Active postseason series Game 1 repeating
  //    a pairing from LAST YEAR: meeting.seasonYear === curSeasonYear - 1)
  // --------------------------------------------------------------------------
  if (
    state.postseason &&
    Array.isArray(state.postseason.series) &&
    playoffMeetings.length > 0 &&
    Array.isArray(day.gameIds) &&
    day.gameIds.length > 0
  ) {
    for (const s of state.postseason.series) {
      if (!s || !s.id || announcedPostseasonSeriesIds.has(s.id)) continue;
      if (!s.highSeedTeamId || !s.lowSeedTeamId) continue;

      const game1Id = day.gameIds.find((gid) => {
        const g = state.games[gid];
        if (!g || !g.played || !g.isPostseason || g.seriesId !== s.id) {
          return false;
        }
        return g.gameNumberInSeries === 1 || s.gameIds?.[0] === g.id;
      });
      if (!game1Id) continue;

      const game1 = state.games[game1Id];
      const highTeam = state.teams[s.highSeedTeamId];
      const lowTeam = state.teams[s.lowSeedTeamId];
      if (!game1 || !highTeam || !lowTeam) continue;

      const key = pairKey(highTeam.id, lowTeam.id);
      if (cooledDownPairs.has(key)) continue;

      const lastYearMeeting = playoffMeetings.find(
        (m) =>
          m &&
          m.pairKey === key &&
          m.seasonYear === curSeasonYear - 1,
      );
      if (!lastYearMeeting) continue;

      const involvesUser =
        highTeam.id === userTeamId || lowTeam.id === userTeamId;
      const heat = getRivalryHeat(state, highTeam.id, lowTeam.id);
      const curRoundLabel = formatPlayoffRoundLabel(s.round);
      const prevRoundLabel = formatPlayoffRoundLabel(lastYearMeeting.round);
      const highName = safeClubName(highTeam);
      const lowName = safeClubName(lowTeam);
      const highCode = safeClubCode(highTeam);
      const lowCode = safeClubCode(lowTeam);
      const prevWinner = state.teams[lastYearMeeting.winnerId];
      const prevLoser = state.teams[lastYearMeeting.loserId];
      const prevWinnerCode = safeClubCode(prevWinner ?? highTeam);
      const prevLoserCode = safeClubCode(prevLoser ?? lowTeam);
      const prevScore = `${lastYearMeeting.winnerWins}-${lastYearMeeting.loserWins}`;
      const primaryTeam =
        highTeam.id === userTeamId
          ? highTeam
          : lowTeam.id === userTeamId
            ? lowTeam
            : highTeam;
      const secondaryTeam = primaryTeam.id === highTeam.id ? lowTeam : highTeam;

      pending.push({
        category: 'PLAYOFF_REMATCH',
        pairKey: key,
        teamAId: highTeam.id,
        teamBId: lowTeam.id,
        primaryTeamId: primaryTeam.id,
        secondaryTeamId: secondaryTeam.id,
        involvesUser,
        heat,
        dayIndex,
        dateStr,
        seasonYear: curSeasonYear,
        gameId: game1.id,
        seriesId: s.id,
        materialize: () =>
          pickRivalryVariant(
            'PLAYOFF_REMATCH',
            [
              {
                headline: `OCTOBER REMATCH: ${highName} & ${lowName} Collide Again in the ${curRoundLabel}`,
                subheadline: `Repeat of last year's ${prevRoundLabel} (${prevWinnerCode} won ${prevScore}) · Best-of-${s.bestOf}`,
                analystTake: `Postseason history repeats itself as ${highCode} and ${lowCode} square off in October for the second straight year after ${prevWinnerCode} took last year's ${prevRoundLabel} ${prevScore}.`,
              },
              {
                headline: `BACK FOR MORE: ${lowCode} & ${highCode} Meet in ${curRoundLabel} Playoff Rematch`,
                subheadline: `${curSeasonYear} ${curRoundLabel} (Bo${s.bestOf}) · Rematch of ${lastYearMeeting.seasonYear} ${prevRoundLabel} (${prevWinnerCode} ${prevScore})`,
                analystTake: `${prevLoserCode} gets an immediate shot at October payback against ${prevWinnerCode} as this best-of-${s.bestOf} ${curRoundLabel} gets underway.`,
              },
              {
                headline: `POSTSEASON SEQUEL: ${highName} vs. ${lowName} Highlights ${curSeasonYear} ${curRoundLabel}`,
                subheadline: `Met in last year's ${prevRoundLabel} (${prevWinnerCode} ${prevScore}) · Game 1 complete`,
                analystTake: `Few matchups carry more October juice than a back-to-back playoff rematch: ${highName} and ${lowName} renew hostilities with a trip deeper into the bracket on the line.`,
              },
              {
                headline: `RIVALRY RENEWED IN OCTOBER: ${highCode} & ${lowCode} Reignite ${prevRoundLabel} Feud`,
                subheadline: `${curRoundLabel} (Bo${s.bestOf}) · ${prevWinnerCode} eliminated ${prevLoserCode} ${prevScore} in ${lastYearMeeting.seasonYear}`,
                analystTake: `Last year's ${prevRoundLabel} left unfinished business between ${highName} and ${lowName} — now the rivals settle the score on the ${curSeasonYear} ${curRoundLabel} stage.`,
              },
            ],
            `pr_post_${curSeasonYear}_${s.id}_${key}`,
          ),
      });
    }
  }

  if (pending.length === 0) return [];

  // Priority sort:
  //   1. Involves user's club first (user's club is NEVER required!)
  //   2. Higher rivalry heat descending
  //   3. Deterministic tie-break (category priority desc, pairKey asc)
  pending.sort(
    (a, b) =>
      (b.involvesUser ? 1 : 0) - (a.involvesUser ? 1 : 0) ||
      b.heat - a.heat ||
      RIVALRY_CATEGORY_PRIORITY[b.category] -
        RIVALRY_CATEGORY_PRIORITY[a.category] ||
      a.pairKey.localeCompare(b.pairKey),
  );

  // Deduplicate per pair today and enforce strict daily & seasonal caps
  const emittedPairsToday = new Set<string>();
  const results: RivalryStorylineCandidate[] = [];

  for (const spec of pending) {
    if (results.length >= maxToEmit) break;
    if (cooledDownPairs.has(spec.pairKey) || emittedPairsToday.has(spec.pairKey)) {
      continue;
    }
    emittedPairsToday.add(spec.pairKey);

    const copy = spec.materialize();
    const secondaryTeam = state.teams[spec.secondaryTeamId];
    results.push({
      category: spec.category,
      badgeLabel: RIVALRY_STORYLINE_BADGE_LABELS[spec.category],
      pairKey: spec.pairKey,
      teamAId: spec.teamAId,
      teamBId: spec.teamBId,
      primaryTeamId: spec.primaryTeamId,
      secondaryTeamId: spec.secondaryTeamId,
      opponentCode: safeClubCode(secondaryTeam),
      involvesUser: spec.involvesUser,
      heat: spec.heat,
      headline: copy.headline,
      subheadline: copy.subheadline,
      analystTake: copy.analystTake,
      dayIndex: spec.dayIndex,
      dateStr: spec.dateStr,
      seasonYear: spec.seasonYear,
      gameId: spec.gameId,
      seriesId: spec.seriesId,
      playerId: spec.playerId,
      playerName: spec.playerName,
    });
  }

  return results;
}

/**
 * Console.debug-only inspector (NEVER run automatically anywhere).
 * Computes `getRivalryHeat` across all club pairs, logs the top 5 hottest pairs,
 * and prints today's `evaluateRivalryStorylines(state, state.currentDayIndex)` candidates.
 */
export function describeRivalryForDebug(state: SeasonState): void {
  if (!state || !state.teams) {
    console.debug('[RivalryDebug] No active season state.');
    return;
  }

  const teams = Object.values(state.teams).filter((t): t is Team => Boolean(t));
  const pairs: Array<{
    pairKey: string;
    matchup: string;
    codes: string;
    heat: number;
  }> = [];

  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      const a = teams[i];
      const b = teams[j];
      const heat = getRivalryHeat(state, a.id, b.id);
      pairs.push({
        pairKey: pairKey(a.id, b.id),
        matchup: `${safeClubName(a)} vs ${safeClubName(b)}`,
        codes: `${safeClubCode(a)}/${safeClubCode(b)}`,
        heat,
      });
    }
  }

  pairs.sort((a, b) => b.heat - a.heat || a.pairKey.localeCompare(b.pairKey));
  const top5 = pairs.slice(0, 5);
  const todayCandidates = evaluateRivalryStorylines(
    state,
    state.currentDayIndex,
  );

  console.debug('[RivalryDebug]', {
    enabled: ENABLE_RIVALRY_STORYLINES,
    seasonYear: state.year,
    dayIndex: state.currentDayIndex,
    topHottestPairs: top5,
    todayCandidates,
  });
}
