import type {
  BoxScore,
  BoxScoreBatterLine,
  LeagueWireItem,
  Player,
  Position,
  SeasonState,
  Team,
} from './baseballTypes';

/**
 * Master switch for narrative-only career milestone watch & streak storylines.
 * When `false`, every exported function in this module performs zero mutations,
 * records zero streaks, and returns empty results (`[]` / `void`).
 */
export const ENABLE_CAREER_MILESTONE_STORIES = true;

export const MILESTONE_WATCH_BADGE_LABEL = 'MILESTONE WATCH';

export type CareerMilestoneStat = 'HR' | 'H' | 'RBI' | 'W' | 'SO' | 'SV';

export interface CareerMilestoneDefinition {
  readonly key: string;
  readonly stat: CareerMilestoneStat;
  readonly statLabel: string;
  readonly isPitcher: boolean;
  readonly mark: number;
  readonly label: string;
}

/**
 * Authoritative career milestone table.
 * Reuses the EXACT existing keys from `evaluateDailyCareerMilestonesToWire`
 * (`HR_300`, `HR_400`, `HR_500`, `H_2000`, `H_3000`, `RBI_1000`, `W_200`,
 * `SO_2000`, `SV_300`) and adds expanded approaching-milestone marks sorted
 * ascending per stat.
 */
export const CAREER_MILESTONE_DEFINITIONS: readonly CareerMilestoneDefinition[] =
  [
    // Hitter — Home Runs (HR)
    {
      key: 'HR_100',
      stat: 'HR',
      statLabel: 'HR',
      isPitcher: false,
      mark: 100,
      label: '100 Career Home Runs',
    },
    {
      key: 'HR_200',
      stat: 'HR',
      statLabel: 'HR',
      isPitcher: false,
      mark: 200,
      label: '200 Career Home Runs',
    },
    {
      key: 'HR_250',
      stat: 'HR',
      statLabel: 'HR',
      isPitcher: false,
      mark: 250,
      label: '250 Career Home Runs',
    },
    {
      key: 'HR_300',
      stat: 'HR',
      statLabel: 'HR',
      isPitcher: false,
      mark: 300,
      label: '300 Career Home Runs',
    },
    {
      key: 'HR_350',
      stat: 'HR',
      statLabel: 'HR',
      isPitcher: false,
      mark: 350,
      label: '350 Career Home Runs',
    },
    {
      key: 'HR_400',
      stat: 'HR',
      statLabel: 'HR',
      isPitcher: false,
      mark: 400,
      label: '400 Career Home Runs',
    },
    {
      key: 'HR_500',
      stat: 'HR',
      statLabel: 'HR',
      isPitcher: false,
      mark: 500,
      label: '500 Career Home Runs',
    },

    // Hitter — Hits (H)
    {
      key: 'H_1000',
      stat: 'H',
      statLabel: 'H',
      isPitcher: false,
      mark: 1000,
      label: '1,000 Career Hits',
    },
    {
      key: 'H_1500',
      stat: 'H',
      statLabel: 'H',
      isPitcher: false,
      mark: 1500,
      label: '1,500 Career Hits',
    },
    {
      key: 'H_2000',
      stat: 'H',
      statLabel: 'H',
      isPitcher: false,
      mark: 2000,
      label: '2,000 Career Hits',
    },
    {
      key: 'H_2500',
      stat: 'H',
      statLabel: 'H',
      isPitcher: false,
      mark: 2500,
      label: '2,500 Career Hits',
    },
    {
      key: 'H_3000',
      stat: 'H',
      statLabel: 'H',
      isPitcher: false,
      mark: 3000,
      label: '3,000 Career Hits',
    },

    // Hitter — RBI
    {
      key: 'RBI_500',
      stat: 'RBI',
      statLabel: 'RBI',
      isPitcher: false,
      mark: 500,
      label: '500 Career RBI',
    },
    {
      key: 'RBI_1000',
      stat: 'RBI',
      statLabel: 'RBI',
      isPitcher: false,
      mark: 1000,
      label: '1,000 Career RBI',
    },

    // Pitcher — Wins (W)
    {
      key: 'W_100',
      stat: 'W',
      statLabel: 'W',
      isPitcher: true,
      mark: 100,
      label: '100 Career Wins',
    },
    {
      key: 'W_150',
      stat: 'W',
      statLabel: 'W',
      isPitcher: true,
      mark: 150,
      label: '150 Career Wins',
    },
    {
      key: 'W_200',
      stat: 'W',
      statLabel: 'W',
      isPitcher: true,
      mark: 200,
      label: '200 Career Wins',
    },
    {
      key: 'W_250',
      stat: 'W',
      statLabel: 'W',
      isPitcher: true,
      mark: 250,
      label: '250 Career Wins',
    },

    // Pitcher — Strikeouts (SO)
    {
      key: 'SO_1000',
      stat: 'SO',
      statLabel: 'SO',
      isPitcher: true,
      mark: 1000,
      label: '1,000 Career Strikeouts',
    },
    {
      key: 'SO_1500',
      stat: 'SO',
      statLabel: 'SO',
      isPitcher: true,
      mark: 1500,
      label: '1,500 Career Strikeouts',
    },
    {
      key: 'SO_2000',
      stat: 'SO',
      statLabel: 'SO',
      isPitcher: true,
      mark: 2000,
      label: '2,000 Career Strikeouts',
    },
    {
      key: 'SO_2500',
      stat: 'SO',
      statLabel: 'SO',
      isPitcher: true,
      mark: 2500,
      label: '2,500 Career Strikeouts',
    },
    {
      key: 'SO_3000',
      stat: 'SO',
      statLabel: 'SO',
      isPitcher: true,
      mark: 3000,
      label: '3,000 Career Strikeouts',
    },

    // Pitcher — Saves (SV)
    {
      key: 'SV_100',
      stat: 'SV',
      statLabel: 'SV',
      isPitcher: true,
      mark: 100,
      label: '100 Career Saves',
    },
    {
      key: 'SV_200',
      stat: 'SV',
      statLabel: 'SV',
      isPitcher: true,
      mark: 200,
      label: '200 Career Saves',
    },
    {
      key: 'SV_300',
      stat: 'SV',
      statLabel: 'SV',
      isPitcher: true,
      mark: 300,
      label: '300 Career Saves',
    },
  ];

const HITTER_STATS: readonly CareerMilestoneStat[] = ['HR', 'H', 'RBI'];
const PITCHER_STATS: readonly CareerMilestoneStat[] = ['W', 'SO', 'SV'];

const MILESTONE_DEFS_BY_STAT: Readonly<
  Record<CareerMilestoneStat, readonly CareerMilestoneDefinition[]>
> = {
  HR: CAREER_MILESTONE_DEFINITIONS.filter((d) => d.stat === 'HR').sort(
    (a, b) => a.mark - b.mark,
  ),
  H: CAREER_MILESTONE_DEFINITIONS.filter((d) => d.stat === 'H').sort(
    (a, b) => a.mark - b.mark,
  ),
  RBI: CAREER_MILESTONE_DEFINITIONS.filter((d) => d.stat === 'RBI').sort(
    (a, b) => a.mark - b.mark,
  ),
  W: CAREER_MILESTONE_DEFINITIONS.filter((d) => d.stat === 'W').sort(
    (a, b) => a.mark - b.mark,
  ),
  SO: CAREER_MILESTONE_DEFINITIONS.filter((d) => d.stat === 'SO').sort(
    (a, b) => a.mark - b.mark,
  ),
  SV: CAREER_MILESTONE_DEFINITIONS.filter((d) => d.stat === 'SV').sort(
    (a, b) => a.mark - b.mark,
  ),
};

const GAMES_PLAYED_STREAK_MARKS: readonly number[] = [100, 250, 500, 750, 1000];
const HIT_STREAK_SNAP_MIN = 20;
const MAX_MILESTONE_WATCH_PER_DAY = 2;
const MAX_SNAPPED_STREAK_BUFFER = 64;

export interface ApproachingMilestoneEntry {
  playerId: string;
  playerName: string;
  overall: number;
  teamId: string;
  teamCode: string;
  teamName: string;
  stat: CareerMilestoneStat;
  statLabel: string;
  key: string;
  mark: number;
  currentTotal: number;
  remaining: number;
  tier: 1 | 2 | 3;
}

export type MilestoneWatchKind =
  | 'APPROACHING_MILESTONE'
  | 'HIT_STREAK'
  | 'GP_STREAK'
  | 'HIT_STREAK_SNAPPED';

export interface MilestoneWatchCandidate {
  kind: MilestoneWatchKind;
  dedupKey: string;
  playerId: string;
  playerName: string;
  overall: number;
  teamId: string;
  teamCode: string;
  teamName: string;
  involvesUser: boolean;
  /** True when the storyline itself is major (Tier 3, 20+ hit streak, 20+ snap, 250+ GP streak). */
  isIntrinsicHighSignal: boolean;
  /** True when `involvesUser || isIntrinsicHighSignal`. */
  isHighSignal: boolean;
  dayIndex: number;
  dateStr: string;
  seasonYear: number;
  headline: string;
  subheadline: string;
  analystTake: string;
}

interface SnappedHitStreakNotice {
  playerId: string;
  playerName: string;
  position: Position;
  overall: number;
  teamId: string;
  teamCode: string;
  teamName: string;
  previousStreak: number;
  dayIndex: number;
  seasonYear: number;
}

/**
 * Non-persisted module-level capped buffer tracking 20+ game hitting streaks
 * that snapped on a given regular-season day (never persisted on save schema).
 */
let snappedStreakBuffer: SnappedHitStreakNotice[] = [];

/**
 * Non-persisted anti-repeat template index tracker per watch kind.
 * Uses deterministic hashing/cycling — ZERO gameplay RNG (`Math.random()`).
 */
const lastMilestoneVariantIndex = new Map<string, number>();

function safeNonNegInt(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) && val > 0
    ? Math.floor(val)
    : 0;
}

function isPitcherRole(player: Player | undefined | null): boolean {
  if (!player) return false;
  return player.role === 'SP' || player.role === 'RP' || player.role === 'CL';
}

function safePlayerName(player: Player | undefined | null): string {
  const name = (player?.name || '').trim();
  return name || 'PLB Player';
}

function safePlayerPos(player: Player | undefined | null): string {
  const pos = (player?.position || player?.role || '').trim();
  return pos || 'UTIL';
}

function safeClubName(team: Team | undefined | null): string {
  if (!team) return 'PLB Club';
  const full = `${team.city || ''} ${team.mascot || ''}`.trim();
  return full || team.code || team.id || 'PLB Club';
}

function safeClubCode(team: Team | undefined | null): string {
  if (!team) return 'PLB';
  return (team.code || team.id?.toUpperCase() || 'PLB').trim();
}

function safeClubRecord(team: Team | undefined | null): string {
  const w = safeNonNegInt(team?.wins);
  const l = safeNonNegInt(team?.losses);
  return `${w}-${l}`;
}

function formatMarkNumber(n: number): string {
  return Math.max(0, Math.floor(n)).toLocaleString('en-US');
}

function pickMilestoneVariant<T>(
  kindKey: string,
  variants: readonly T[],
  seedKey: string,
): T {
  if (variants.length <= 1) return variants[0];
  let hash = 0;
  for (let i = 0; i < seedKey.length; i++) {
    hash = (hash * 31 + seedKey.charCodeAt(i)) | 0;
  }
  const prev = lastMilestoneVariantIndex.get(kindKey);
  let idx: number;
  if (prev !== undefined && prev >= 0 && prev < variants.length) {
    const step = 1 + (Math.abs(hash) % (variants.length - 1));
    idx = (prev + step) % variants.length;
  } else {
    idx = Math.abs(hash) % variants.length;
  }
  lastMilestoneVariantIndex.set(kindKey, idx);
  return variants[idx];
}

function getWireItemSeasonYear(
  item: LeagueWireItem,
  fallbackYear: number,
): number {
  if (
    typeof item.seasonYear === 'number' &&
    Number.isFinite(item.seasonYear)
  ) {
    return item.seasonYear;
  }
  if (typeof item.dateStr === 'string' && item.dateStr.length >= 4) {
    const parsed = Number(item.dateStr.slice(0, 4));
    if (Number.isFinite(parsed) && parsed > 1900) return parsed;
  }
  return fallbackYear;
}

/**
 * Computes live career total (`careerStats` from completed archived seasons PLUS
 * current-season `batting`/`pitching` totals), matching `evaluateDailyCareerMilestonesToWire`
 * identically with zero double-counting.
 */
export function getCareerTotal(
  player: Player,
  stat: CareerMilestoneStat,
): number {
  if (!player) return 0;
  const c = player.careerStats;
  const b = player.batting;
  const p = player.pitching;
  switch (stat) {
    case 'HR':
      return safeNonNegInt(c?.HR) + safeNonNegInt(b?.hr);
    case 'H':
      return safeNonNegInt(c?.H) + safeNonNegInt(b?.h);
    case 'RBI':
      return safeNonNegInt(c?.RBI) + safeNonNegInt(b?.rbi);
    case 'W':
      return safeNonNegInt(c?.W) + safeNonNegInt(p?.w);
    case 'SO':
      return safeNonNegInt(c?.pitcherSO) + safeNonNegInt(p?.so);
    case 'SV':
      return safeNonNegInt(c?.SV) + safeNonNegInt(p?.sv);
    default:
      return 0;
  }
}

/**
 * Scans active PLB rostered players only (`state.teams` -> `roster`, never
 * free agents, minor leaguers, or retired players) for unreached career
 * milestones within 3% of the next mark.
 *
 * Pure function — NEVER mutates `state`.
 */
export function getApproachingMilestones(
  state: SeasonState,
): ApproachingMilestoneEntry[] {
  if (!ENABLE_CAREER_MILESTONE_STORIES) return [];
  if (!state || !state.teams) return [];

  const entries: ApproachingMilestoneEntry[] = [];
  const teamIds =
    Array.isArray(state.teamOrder) && state.teamOrder.length > 0
      ? state.teamOrder
      : Object.keys(state.teams);

  for (const tid of teamIds) {
    const team = state.teams[tid];
    if (!team || !Array.isArray(team.roster)) continue;
    const teamCode = safeClubCode(team);
    const teamName = safeClubName(team);

    for (const player of team.roster) {
      if (!player || !player.id) continue;
      const statsToCheck = isPitcherRole(player) ? PITCHER_STATS : HITTER_STATS;

      for (const stat of statsToCheck) {
        const defs = MILESTONE_DEFS_BY_STAT[stat];
        if (!defs || defs.length === 0) continue;

        const minMarkForStat = defs[0].mark;
        const total = getCareerTotal(player, stat);

        // Cheap pre-filter: skip players below 40% of the smallest mark for this stat
        if (total < Math.floor(minMarkForStat * 0.4)) continue;

        // Inspect nearest unreached mark (definitions are sorted ascending)
        for (const def of defs) {
          if (total >= def.mark) continue;

          // Secondary pre-filter relative to the nearest unreached mark
          if (total < Math.floor(def.mark * 0.4)) break;

          const remaining = def.mark - total;
          const tier1Max = Math.ceil(def.mark * 0.03);
          if (remaining <= tier1Max) {
            const tier3Max = Math.max(1, Math.ceil(def.mark * 0.005));
            const tier2Max = Math.ceil(def.mark * 0.015);
            const tier: 1 | 2 | 3 =
              remaining <= tier3Max ? 3 : remaining <= tier2Max ? 2 : 1;

            entries.push({
              playerId: player.id,
              playerName: safePlayerName(player),
              overall: safeNonNegInt(player.overall),
              teamId: team.id,
              teamCode,
              teamName,
              stat: def.stat,
              statLabel: def.statLabel,
              key: def.key,
              mark: def.mark,
              currentTotal: total,
              remaining,
              tier,
            });
          }
          break;
        }
      }
    }
  }

  return entries;
}

/**
 * Updates `hitStreak`, `hitStreakBest`, and `gamesPlayedStreak` on active
 * rostered players for a finished regular-season game.
 *
 * - Strictly skipped when `ENABLE_CAREER_MILESTONE_STORIES` is `false` or
 *   when `options?.isRegularSeason` is `false`.
 * - Hitting streak:
 *     - `ab >= 1 && h >= 1`: increments `hitStreak` & updates `hitStreakBest`
 *     - `ab >= 1 && h === 0`: logs a non-persisted snapped-streak notice if
 *       `previousStreak >= 20`, then resets `hitStreak = 0`
 *     - `ab === 0` (walks/HBP/sacrifices only or did not bat): unchanged
 * - Games-played streak:
 *     - Appeared in team's box score (batting or pitching): increments by 1
 *     - Did NOT appear while team played this regular-season game: resets to 0
 */
export function recordGameStreaks(
  homeTeam: Team | undefined | null,
  awayTeam: Team | undefined | null,
  boxScore: BoxScore | undefined | null,
  options?: {
    isRegularSeason?: boolean;
    dayIndex?: number;
    seasonYear?: number;
  },
): void {
  if (!ENABLE_CAREER_MILESTONE_STORIES) return;
  if (options?.isRegularSeason === false) return;
  if (!boxScore) return;

  const dayIndex =
    typeof options?.dayIndex === 'number' && Number.isFinite(options.dayIndex)
      ? options.dayIndex
      : -1;
  const seasonYear =
    typeof options?.seasonYear === 'number' &&
    Number.isFinite(options.seasonYear)
      ? options.seasonYear
      : -1;

  const processClub = (
    team: Team | undefined | null,
    batLines: BoxScore['awayBatting'] | undefined,
    pitchLines: BoxScore['awayPitching'] | undefined,
  ) => {
    if (!team || !Array.isArray(team.roster)) return;

    const battingLineByPlayerId = new Map<string, BoxScoreBatterLine>();
    const appearedPlayerIds = new Set<string>();

    for (const line of batLines ?? []) {
      if (!line || !line.playerId) continue;
      battingLineByPlayerId.set(line.playerId, line);
      appearedPlayerIds.add(line.playerId);
    }
    for (const pLine of pitchLines ?? []) {
      if (!pLine || !pLine.playerId) continue;
      appearedPlayerIds.add(pLine.playerId);
    }

    const teamCode = safeClubCode(team);
    const teamName = safeClubName(team);

    for (const player of team.roster) {
      if (!player || !player.id) continue;

      // 1. Hitting streak rules
      const batLine = battingLineByPlayerId.get(player.id);
      if (batLine) {
        const ab = safeNonNegInt(batLine.ab);
        const h = safeNonNegInt(batLine.h);
        if (ab >= 1 && h >= 1) {
          const prev = safeNonNegInt(player.hitStreak);
          const next = prev + 1;
          player.hitStreak = next;
          player.hitStreakBest = Math.max(
            safeNonNegInt(player.hitStreakBest),
            next,
          );
        } else if (ab >= 1 && h === 0) {
          const prev = safeNonNegInt(player.hitStreak);
          if (prev >= HIT_STREAK_SNAP_MIN) {
            const duplicate = snappedStreakBuffer.some(
              (rec) =>
                rec.playerId === player.id &&
                rec.dayIndex === dayIndex &&
                rec.seasonYear === seasonYear,
            );
            if (!duplicate) {
              snappedStreakBuffer.unshift({
                playerId: player.id,
                playerName: safePlayerName(player),
                position: player.position,
                overall: safeNonNegInt(player.overall),
                teamId: team.id,
                teamCode,
                teamName,
                previousStreak: prev,
                dayIndex,
                seasonYear,
              });
              if (snappedStreakBuffer.length > MAX_SNAPPED_STREAK_BUFFER) {
                snappedStreakBuffer = snappedStreakBuffer.slice(
                  0,
                  MAX_SNAPPED_STREAK_BUFFER,
                );
              }
            }
          }
          player.hitStreak = 0;
        }
        // ab === 0: neither extends nor ends hitStreak
      }

      // 2. Games-played streak rules
      if (appearedPlayerIds.has(player.id)) {
        player.gamesPlayedStreak = safeNonNegInt(player.gamesPlayedStreak) + 1;
      } else {
        player.gamesPlayedStreak = 0;
      }
    }
  };

  processClub(awayTeam, boxScore.awayBatting, boxScore.awayPitching);
  processClub(homeTeam, boxScore.homeBatting, boxScore.homePitching);
}

/**
 * Resets per-season hitting streak fields at season rollover while preserving
 * consecutive games-played streak (`gamesPlayedStreak`) across seasons.
 */
export function resetPlayerSeasonStreaks(player: Player): void {
  if (!ENABLE_CAREER_MILESTONE_STORIES || !player) return;
  player.hitStreak = 0;
  player.hitStreakBest = 0;
  // Intentionally keep player.gamesPlayedStreak intact across seasons.
}

interface PendingMilestoneWatchSpec {
  kind: MilestoneWatchKind;
  dedupKey: string;
  playerId: string;
  playerName: string;
  overall: number;
  teamId: string;
  teamCode: string;
  teamName: string;
  involvesUser: boolean;
  isIntrinsicHighSignal: boolean;
  urgency: number;
  dayIndex: number;
  dateStr: string;
  seasonYear: number;
  materialize: () => {
    headline: string;
    subheadline: string;
    analystTake: string;
  };
}

/**
 * Pure daily evaluator for approaching career milestones, hitting streaks,
 * consecutive games-played streaks, and snapped 20+ game hitting streaks.
 *
 * - NEVER mutates `state`.
 * - Regular season only.
 * - Enforces at most 2 `MILESTONE_WATCH` items per day league-wide.
 * - Prioritizes user's club first, then higher `overall`, then higher urgency.
 */
export function evaluateDailyMilestoneWatchCandidates(
  state: SeasonState,
  dayIndex: number,
): MilestoneWatchCandidate[] {
  if (!ENABLE_CAREER_MILESTONE_STORIES) return [];
  if (
    !state ||
    state.phase !== 'REGULAR' ||
    !state.teams ||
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
  if (
    !day ||
    day.isPostseason ||
    day.isOffDay ||
    day.isDraftDay ||
    day.isAllStarDay
  ) {
    return [];
  }

  const seasonYear = state.year;
  const dateStr = day.dateStr || `${seasonYear}-04-01`;
  const userTeamId = state.userTeamId;
  const existingItems = Array.isArray(state.leagueWire?.items)
    ? state.leagueWire!.items
    : [];

  let alreadyToday = 0;
  for (const item of existingItems) {
    if (
      item &&
      item.kind === 'GAME_MOMENT' &&
      item.momentMeta?.category === 'MILESTONE_WATCH' &&
      item.dayIndex === dayIndex &&
      getWireItemSeasonYear(item, seasonYear) === seasonYear
    ) {
      alreadyToday += 1;
    }
  }

  const maxToEmit = Math.max(0, MAX_MILESTONE_WATCH_PER_DAY - alreadyToday);
  if (maxToEmit <= 0) return [];

  const announced = new Set<string>(
    Array.isArray(state.leagueWire?.announcedMilestoneKeys)
      ? state.leagueWire!.announcedMilestoneKeys
      : [],
  );

  const pending: PendingMilestoneWatchSpec[] = [];

  // --------------------------------------------------------------------------
  // 1. APPROACHING CAREER MILESTONES (Tiers 1, 2, 3)
  // --------------------------------------------------------------------------
  const approaching = getApproachingMilestones(state);
  for (const entry of approaching) {
    const reachedKey = `${entry.playerId}_${entry.key}`;
    if (announced.has(reachedKey)) continue;

    const dedupKey = `${entry.playerId}_${entry.key}_watch${entry.tier}`;
    if (announced.has(dedupKey)) continue;

    const team = state.teams[entry.teamId];
    if (!team) continue;

    const player = team.roster?.find((p) => p.id === entry.playerId);
    const pos = safePlayerPos(player);
    const clubRec = safeClubRecord(team);
    const markStr = formatMarkNumber(entry.mark);
    const curStr = formatMarkNumber(entry.currentTotal);
    const remPhrase = `${entry.remaining} ${entry.statLabel} from ${markStr}`;
    const involvesUser = entry.teamId === userTeamId;
    const isIntrinsicHighSignal = entry.tier === 3;
    const urgency = entry.tier === 3 ? 90 : entry.tier === 2 ? 55 : 30;
    const variantKey = `APPROACHING_MILESTONE_T${entry.tier}`;
    const seedKey = `mw_app_${seasonYear}_${dayIndex}_${dedupKey}`;

    pending.push({
      kind: 'APPROACHING_MILESTONE',
      dedupKey,
      playerId: entry.playerId,
      playerName: entry.playerName,
      overall: entry.overall,
      teamId: entry.teamId,
      teamCode: entry.teamCode,
      teamName: entry.teamName,
      involvesUser,
      isIntrinsicHighSignal,
      urgency,
      dayIndex,
      dateStr,
      seasonYear,
      materialize: () => {
        if (entry.tier === 3) {
          return pickMilestoneVariant(
            variantKey,
            [
              {
                headline: `ON THE DOORSTEP: ${entry.teamCode}'s ${entry.playerName} Just ${remPhrase}`,
                subheadline: `${entry.teamName} (${clubRec}) · ${pos} sits at ${curStr} career ${entry.statLabel} with ${markStr} in immediate reach`,
                analystTake: `Every appearance is must-watch baseball for ${entry.teamName} (${clubRec}) now — ${entry.playerName} needs only ${remPhrase} to cement a career landmark.`,
              },
              {
                headline: `HISTORY IMMINENT: ${entry.playerName} Sits ${remPhrase} for ${entry.teamName}`,
                subheadline: `${entry.teamCode} (${clubRec}) · Career total at ${curStr} ${entry.statLabel} · Milestone countdown at ${entry.remaining}`,
                analystTake: `Fans in ${team.city || entry.teamCode} are standing on every pitch as ${entry.playerName} closes within ${remPhrase} of the ${markStr} club.`,
              },
              {
                headline: `FINAL COUNTDOWN: ${entry.playerName} (${entry.teamCode}) Now ${remPhrase}`,
                subheadline: `${pos} ${entry.playerName} (${curStr} career ${entry.statLabel}) · ${entry.teamName} (${clubRec})`,
                analystTake: `One big night could do it — ${entry.playerName} stands ${remPhrase}, putting ${entry.teamCode}'s clubhouse on full milestone alert.`,
              },
              {
                headline: `MILESTONE ALERT: ${entry.teamName}'s ${entry.playerName} Within ${remPhrase}`,
                subheadline: `${entry.teamCode} (${clubRec}) · ${curStr} career ${entry.statLabel} · ${entry.remaining} shy of ${markStr}`,
                analystTake: `After years of grinding in the PLB, ${entry.playerName} is down to the final stretch — just ${remPhrase} as ${entry.teamName} (${clubRec}) roll on.`,
              },
            ],
            seedKey,
          );
        }
        if (entry.tier === 2) {
          return pickMilestoneVariant(
            variantKey,
            [
              {
                headline: `CLOSING IN: ${entry.teamCode}'s ${entry.playerName} Now ${remPhrase}`,
                subheadline: `${entry.teamName} (${clubRec}) · ${pos} sits at ${curStr} career ${entry.statLabel}`,
                analystTake: `The countdown is heating up for ${entry.teamName} (${clubRec}): ${entry.playerName} has trimmed the gap to ${remPhrase} and could cross ${markStr} in the coming days.`,
              },
              {
                headline: `MILESTONE WATCH: ${entry.playerName} Pulls Within ${remPhrase}`,
                subheadline: `${entry.teamCode} (${clubRec}) · Career total reaches ${curStr} ${entry.statLabel}`,
                analystTake: `${entry.playerName} is steadily zeroing in on ${markStr} career ${entry.statLabel}, sitting just ${remPhrase} for ${entry.teamName} (${clubRec}).`,
              },
              {
                headline: `IN STRIKING DISTANCE: ${entry.playerName} (${entry.teamCode}) Just ${remPhrase}`,
                subheadline: `${entry.teamName} (${clubRec}) · ${pos} · ${curStr} of ${markStr} career ${entry.statLabel}`,
                analystTake: `With ${entry.playerName} now ${remPhrase}, ${entry.teamCode} fans are circling the upcoming series on the calendar.`,
              },
              {
                headline: `COUNTDOWN ACCELERATES: ${entry.teamName}'s ${entry.playerName} Sits ${remPhrase}`,
                subheadline: `${entry.teamCode} (${clubRec}) · ${curStr} career ${entry.statLabel} and climbing`,
                analystTake: `${entry.playerName} has been chipping away all month and now stands ${remPhrase} for ${entry.teamName} (${clubRec}).`,
              },
            ],
            seedKey,
          );
        }
        return pickMilestoneVariant(
          variantKey,
          [
            {
              headline: `MILESTONE TRACKER: ${entry.teamCode}'s ${entry.playerName} Moves ${remPhrase}`,
              subheadline: `${entry.teamName} (${clubRec}) · ${pos} reaches ${curStr} career ${entry.statLabel}`,
              analystTake: `Keep an eye on ${entry.playerName}'s ledger over the next few weeks — the ${entry.teamCode} standout now sits ${remPhrase} for ${entry.teamName} (${clubRec}).`,
            },
            {
              headline: `ON THE HORIZON: ${entry.playerName} Enters Watch Range, ${remPhrase}`,
              subheadline: `${entry.teamName} (${clubRec}) · Career ${entry.statLabel}: ${curStr}`,
              analystTake: `A notable PLB milestone is coming into view for ${entry.teamCode} (${clubRec}) as ${entry.playerName} works within ${remPhrase}.`,
            },
            {
              headline: `CAREER WATCH: ${entry.teamName}'s ${entry.playerName} Stands ${remPhrase}`,
              subheadline: `${entry.teamCode} (${clubRec}) · ${pos} · ${curStr} career ${entry.statLabel}`,
              analystTake: `${entry.playerName} has quietly climbed within ${remPhrase}, giving ${entry.teamName} (${clubRec}) a compelling career chase to follow.`,
            },
            {
              headline: `EYES ON ${markStr}: ${entry.playerName} (${entry.teamCode}) Now ${remPhrase}`,
              subheadline: `${entry.teamName} (${clubRec}) · ${curStr} career ${entry.statLabel} to date`,
              analystTake: `With steady production in ${seasonYear}, ${entry.playerName} is officially on the radar at ${remPhrase} for ${entry.teamName} (${clubRec}).`,
            },
          ],
          seedKey,
        );
      },
    });
  }

  // --------------------------------------------------------------------------
  // 2. HITTING STREAKS (15, 20, 25, 30, 35, 40, and every 5 games thereafter)
  // 3. GAMES-PLAYED STREAKS (100, 250, 500, 750, 1000)
  // --------------------------------------------------------------------------
  const teamIds =
    Array.isArray(state.teamOrder) && state.teamOrder.length > 0
      ? state.teamOrder
      : Object.keys(state.teams);

  for (const tid of teamIds) {
    const team = state.teams[tid];
    if (!team || !Array.isArray(team.roster)) continue;
    const teamCode = safeClubCode(team);
    const teamName = safeClubName(team);
    const clubRec = safeClubRecord(team);
    const involvesUser = team.id === userTeamId;

    for (const player of team.roster) {
      if (!player || !player.id) continue;
      const playerName = safePlayerName(player);
      const pos = safePlayerPos(player);
      const overall = safeNonNegInt(player.overall);

      // 2. Active hitting streak
      const hitStreak = safeNonNegInt(player.hitStreak);
      if (hitStreak >= 15) {
        const mark = Math.floor(hitStreak / 5) * 5;
        const dedupKey = `${player.id}_HIT_STREAK_S${seasonYear}_${mark}`;
        if (!announced.has(dedupKey)) {
          const isIntrinsicHighSignal = mark >= 20;
          const urgency = mark >= 30 ? 95 : mark >= 20 ? 80 : 45;
          const seedKey = `mw_hs_${seasonYear}_${dayIndex}_${dedupKey}`;

          pending.push({
            kind: 'HIT_STREAK',
            dedupKey,
            playerId: player.id,
            playerName,
            overall,
            teamId: team.id,
            teamCode,
            teamName,
            involvesUser,
            isIntrinsicHighSignal,
            urgency,
            dayIndex,
            dateStr,
            seasonYear,
            materialize: () =>
              pickMilestoneVariant(
                'HIT_STREAK',
                [
                  {
                    headline: `STREAK WATCH: ${teamCode}'s ${playerName} Extends Hitting Streak to ${hitStreak} Games`,
                    subheadline: `${teamName} (${clubRec}) · ${pos} hits safely in ${hitStreak} straight contests`,
                    analystTake: `Opposing pitchers cannot find an answer for ${playerName}, whose ${hitStreak}-game tear has energized ${teamName} (${clubRec}).`,
                  },
                  {
                    headline: `RED-HOT BAT: ${playerName} Pushes Hit Streak to ${hitStreak} Straight for ${teamName}`,
                    subheadline: `${teamCode} (${clubRec}) · ${pos} locked in across ${hitStreak} consecutive games`,
                    analystTake: `Locked in from the first pitch to the ninth, ${playerName} keeps the ${teamCode} offense humming with a ${hitStreak}-game hitting streak.`,
                  },
                  {
                    headline: `${hitStreak} IN A ROW: ${teamName}'s ${playerName} Stays Locked In at the Plate`,
                    subheadline: `${teamCode} (${clubRec}) · ${pos} ${playerName} reaches the ${mark}-game hitting streak milestone`,
                    analystTake: `Every at-bat has turned into appointment viewing for ${teamName} (${clubRec}) as ${playerName} stretches his hit streak to ${hitStreak} games.`,
                  },
                  {
                    headline: `UNSTOPPABLE: ${playerName} (${teamCode}) Reaches ${hitStreak}-Game Hitting Streak`,
                    subheadline: `${teamName} (${clubRec}) · ${hitStreak} consecutive games with a base hit`,
                    analystTake: `Whether spraying singles or driving gaps, ${playerName} has reached base safely via hit in ${hitStreak} straight games for ${teamName} (${clubRec}).`,
                  },
                ],
                seedKey,
              ),
          });
        }
      }

      // 3. Consecutive games-played streak (persists across seasons)
      const gpStreak = safeNonNegInt(player.gamesPlayedStreak);
      if (gpStreak >= GAMES_PLAYED_STREAK_MARKS[0]) {
        let highestReached = 0;
        for (const m of GAMES_PLAYED_STREAK_MARKS) {
          if (gpStreak >= m) highestReached = m;
        }
        if (highestReached > 0) {
          const dedupKey = `${player.id}_GP_STREAK_${highestReached}`;
          if (!announced.has(dedupKey)) {
            const isIntrinsicHighSignal = highestReached >= 250;
            const urgency =
              highestReached >= 500 ? 88 : highestReached >= 250 ? 75 : 40;
            const markStr = formatMarkNumber(highestReached);
            const gpStr = formatMarkNumber(gpStreak);
            const seedKey = `mw_gp_${seasonYear}_${dayIndex}_${dedupKey}`;

            pending.push({
              kind: 'GP_STREAK',
              dedupKey,
              playerId: player.id,
              playerName,
              overall,
              teamId: team.id,
              teamCode,
              teamName,
              involvesUser,
              isIntrinsicHighSignal,
              urgency,
              dayIndex,
              dateStr,
              seasonYear,
              materialize: () =>
                pickMilestoneVariant(
                  'GP_STREAK',
                  [
                    {
                      headline: `IRON MAN: ${teamCode}'s ${playerName} Reaches ${markStr} Consecutive Games Played`,
                      subheadline: `${teamName} (${clubRec}) · ${pos} has appeared in ${gpStr} straight team contests`,
                      analystTake: `Durability like this is rare in modern PLB baseball — ${playerName} posts every single day for ${teamName} (${clubRec}), crossing ${markStr} consecutive games.`,
                    },
                    {
                      headline: `EVERYDAY FIXTURE: ${playerName} Hits ${markStr}-Game Iron Man Streak for ${teamName}`,
                      subheadline: `${teamCode} (${clubRec}) · ${pos} · ${gpStr} straight games on the card`,
                      analystTake: `Rain, road trips, or pennant-race grind, ${playerName} stays on the lineup card — hitting ${markStr} consecutive appearances for ${teamName} (${clubRec}).`,
                    },
                    {
                      headline: `DURABILITY MILESTONE: ${teamName}'s ${playerName} Logs ${markStr} Straight Games`,
                      subheadline: `${teamCode} (${clubRec}) · Active iron-man streak now stands at ${gpStr} games`,
                      analystTake: `Managers dream of writing a name in ink every afternoon, and ${playerName} has rewarded ${teamName} (${clubRec}) with ${markStr} straight games played.`,
                    },
                    {
                      headline: `NEVER OFF THE CARD: ${playerName} (${teamCode}) Crosses ${markStr} Consecutive Games`,
                      subheadline: `${teamName} (${clubRec}) · ${pos} · Streak at ${gpStr} consecutive games`,
                      analystTake: `An old-school badge of honor in the ${teamCode} clubhouse: ${playerName} has answered the bell for ${markStr} consecutive games.`,
                    },
                  ],
                  seedKey,
                ),
            });
          }
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 4. SNAPPED 20+ GAME HITTING STREAKS (from non-persisted buffer)
  // --------------------------------------------------------------------------
  for (const snap of snappedStreakBuffer) {
    if (
      snap.dayIndex !== dayIndex ||
      snap.seasonYear !== seasonYear ||
      snap.previousStreak < HIT_STREAK_SNAP_MIN
    ) {
      continue;
    }

    const team = state.teams[snap.teamId];
    if (!team || !Array.isArray(team.roster)) continue;
    const livePlayer = team.roster.find((p) => p.id === snap.playerId);
    // Verify player belongs to this save's roster and streak actually reset to 0
    if (!livePlayer || safeNonNegInt(livePlayer.hitStreak) !== 0) continue;

    const dedupKey = `${snap.playerId}_HIT_STREAK_SNAP_S${seasonYear}_D${dayIndex}_${snap.previousStreak}`;
    if (announced.has(dedupKey)) continue;

    const playerName = safePlayerName(livePlayer);
    const pos = safePlayerPos(livePlayer);
    const teamCode = safeClubCode(team);
    const teamName = safeClubName(team);
    const clubRec = safeClubRecord(team);
    const involvesUser = team.id === userTeamId;
    const prevLen = snap.previousStreak;
    const urgency = 92 + Math.min(8, Math.floor((prevLen - 20) / 5));
    const seedKey = `mw_snap_${seasonYear}_${dayIndex}_${dedupKey}`;

    pending.push({
      kind: 'HIT_STREAK_SNAPPED',
      dedupKey,
      playerId: livePlayer.id,
      playerName,
      overall: safeNonNegInt(livePlayer.overall),
      teamId: team.id,
      teamCode,
      teamName,
      involvesUser,
      isIntrinsicHighSignal: true,
      urgency,
      dayIndex,
      dateStr,
      seasonYear,
      materialize: () =>
        pickMilestoneVariant(
          'HIT_STREAK_SNAPPED',
          [
            {
              headline: `STREAK SNAPPED: ${teamCode}'s ${playerName} Sees ${prevLen}-Game Hitting Streak End`,
              subheadline: `${teamName} (${clubRec}) · ${pos} held hitless as ${prevLen}-game run closes`,
              analystTake: `All great runs end eventually, and ${playerName}'s electric ${prevLen}-game hitting streak finally came to a halt for ${teamName} (${clubRec}) after weeks of torrid hitting.`,
            },
            {
              headline: `END OF A RUN: ${playerName}'s ${prevLen}-Game Hit Streak Halted for ${teamName}`,
              subheadline: `${teamCode} (${clubRec}) · ${pos} finishes memorable ${prevLen}-game stretch`,
              analystTake: `Opposing pitching finally solved ${playerName}, snapping his ${prevLen}-game tear — still one of the defining offensive streaks of ${teamName}'s (${clubRec}) ${seasonYear} campaign.`,
            },
            {
              headline: `HEATER OVER: ${teamName}'s ${playerName} Held Hitless, Ending ${prevLen}-Game Streak`,
              subheadline: `${teamCode} (${clubRec}) · ${prevLen}-game hitting streak comes to a close`,
              analystTake: `A tip of the cap from the ${teamCode} dugout as ${playerName}'s ${prevLen}-game hitting streak concludes with ${teamName} sitting at ${clubRec}.`,
            },
            {
              headline: `STREAK ENDS AT ${prevLen}: ${playerName} (${teamCode}) Finally Kept Off the Hit Column`,
              subheadline: `${teamName} (${clubRec}) · ${pos} wraps up ${prevLen}-game hit streak`,
              analystTake: `After ${prevLen} straight games with a knock, ${playerName} came up empty today — leaving behind a headline-making run for ${teamName} (${clubRec}).`,
            },
          ],
          seedKey,
        ),
    });
  }

  if (pending.length === 0) return [];

  // Priority sort:
  //   1. User's club first (`involvesUser`)
  //   2. Higher `overall` desc
  //   3. Higher urgency (tier 3 / 20+ streak snap / bigger streak) desc
  //   4. Deterministic tie-break (`dedupKey` asc)
  pending.sort(
    (a, b) =>
      (b.involvesUser ? 1 : 0) - (a.involvesUser ? 1 : 0) ||
      b.overall - a.overall ||
      b.urgency - a.urgency ||
      a.dedupKey.localeCompare(b.dedupKey),
  );

  const seenDedupKeys = new Set<string>();
  const results: MilestoneWatchCandidate[] = [];

  for (const spec of pending) {
    if (results.length >= maxToEmit) break;
    if (seenDedupKeys.has(spec.dedupKey)) continue;
    seenDedupKeys.add(spec.dedupKey);

    const copy = spec.materialize();
    results.push({
      kind: spec.kind,
      dedupKey: spec.dedupKey,
      playerId: spec.playerId,
      playerName: spec.playerName,
      overall: spec.overall,
      teamId: spec.teamId,
      teamCode: spec.teamCode,
      teamName: spec.teamName,
      involvesUser: spec.involvesUser,
      isIntrinsicHighSignal: spec.isIntrinsicHighSignal,
      isHighSignal: spec.involvesUser || spec.isIntrinsicHighSignal,
      dayIndex: spec.dayIndex,
      dateStr: spec.dateStr,
      seasonYear: spec.seasonYear,
      headline: copy.headline,
      subheadline: copy.subheadline,
      analystTake: copy.analystTake,
    });
  }

  return results;
}
