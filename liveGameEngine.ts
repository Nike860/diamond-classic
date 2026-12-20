import {
  evaluateCpuBlowoutYouthSub,
  evaluateCpuDefensiveReplacement,
  evaluateCpuPinchHitDecision,
  evaluateCpuPinchRunDecision,
  getPlayerDefenseSafe,
  isPitcherPlayer,
} from './aiManagerEngine';
import {
  buildAllStarExhibitionTeams,
  clampVal,
  computeAllStarMvp,
  formatAvg,
  formatDateReadable,
  formatEra,
  formatOps,
  getTeamLineup,
  PaPitchBreakdown,
  PaPitchContext,
  peekNextStarter,
  randInt,
  rollPaPitchBreakdown,
  selectAllStarRosters,
  shortName,
  simulateActiveDay,
  SimStepResult,
} from './baseballEngine';
import type {
  BatContactQuality,
  BigMomentAlert,
  BigMomentKind,
  BoxScore,
  BoxScoreBatterLine,
  BoxScorePitcherLine,
  BullpenOption,
  DefensiveAssignments,
  FatigueStatus,
  FieldPosition,
  GameHighlightTag,
  HitZone,
  LiveBatterLine,
  LiveBenchPlayer,
  LiveGameState,
  LiveMilestoneWatch,
  LiveMilestoneWatchItem,
  LivePitcherLine,
  LiveRunner,
  LiveTeamDefenseSnapshot,
  PlayByPlayEntry,
  Player,
  PlayMilestoneEvent,
  PlayResultCode,
  ScheduledGame,
  SeasonState,
  Team,
} from './baseballTypes';
import {
  ALL_STAR_DAY,
  getConfig,
  getEffectiveParkFactors,
  getParkEffectsMultiplier,
  getTtoEffectMultiplier,
} from './constants';
import {
  ACTIVE_FIELD_POSITIONS,
  ActiveFielderPos,
  BASELINE_ERROR_RATE,
  buildLiveTeamDefenseSnapshot,
  computeErrorChanceForFielder,
  evaluateDefensiveFit,
  FIELD_POSITIONS,
  getDoublePlayComboLabel,
  resolveFielderFromLiveSnapshot,
  rollBattedBallOutType,
  syncTeamDefensiveAssignments,
} from './defenseEngine';
import {evaluateDailyDilemmaTrigger} from './dilemmaEngine';
import {
  computeGameAttendance,
  ComputedGameAttendance,
  processRegularSeasonGameFinancials,
} from './franchiseEngine';
import {evaluatePeriodicWLPerception} from './gmCareerEngine';
import {
  getScheduledStartingPitcher,
  getUserActiveLineupSlots,
} from './lineupInjuryGuard';
import {
  createEmptyPlayerAwards,
  evaluateAndUpdateLeagueRecords,
} from './historyAndRecordsEngine';
import {
  hydrateSeasonLeagueWire,
  publishLeagueAlertToWire,
} from './leagueWireEngine';
import {
  type ApproachingMilestoneEntry,
  CAREER_MILESTONE_DEFINITIONS,
  ENABLE_CAREER_MILESTONE_STORIES,
  getApproachingMilestones,
  getCareerTotal,
  recordGameStreaks,
} from './careerMilestoneEngine';
import {
  recordGameForTasks,
  recordSeasonMilestone,
} from './trainingPointsEngine';
import {announceMvpPanelUnlockIfReady} from './mvpVoterEngine';
import {recordPlayoffSeriesResult} from './rivalryEngine';
import {
  computeStaffModifiersFromGrades,
  isPlayerInjured,
  maybeRollRelieverOveruseInjury,
} from './staffEngine';
import {
  clampPointInsideOutfieldWall,
  GAME_DAY_FIELDER_COORDS,
  generateHomeRunTrajectory,
  projectInPlayBallPoint,
} from './utils/ballparkFieldGeometry';
import {
  applyRelieverOutingFatigue,
  applyStarterOutingFatigue,
  computeInGameRelieverEffectiveStamina,
  computeLeverageIndex,
  computeRelieverFatiguePenalties,
  computeRelieverPitchBudget,
  getPitcherStamina,
  getRelieverStamina,
  selectNextRelieverTopDown,
  shouldBringInCloserForSave,
  syncTeamBullpenOrder,
} from './utils/bullpenFatigue';
import {
  computeCalibratedPaProbs,
  evaluateAiPitchingHook,
} from './utils/paOutcomeModel';
import {getPitcherMovement} from './utils/pitcherRatings';
import {
  getSafeFanSentiment,
  getSafeStaffFanSentiment,
  processPeriodicStaffFanSentiment,
  updateFanSentimentAfterGame,
} from './utils/fanSentiment';
import {
  accumulatePlayoffBatting,
  accumulatePlayoffPitching,
  pushUniqueYear,
} from './utils/playerAccolades';
import {
  recordPotgAwardOnTeams,
  selectPlayerOfTheGameFromBoxScore,
  selectPlayerOfTheGameFromLiveGame,
} from './utils/potgEngine';
import {
  partitionPitchingStaff,
  rotateStartingRotationAfterStart,
} from './utils/rosterLegality';

// ============================================================================
// LIVE RATE FORMATTERS & ACCURATE LIVE AVG / ERA COMPUTATION
// ============================================================================

export function formatLiveAvg(h: number, ab: number): string {
  const safeAb = Number.isFinite(ab) ? Math.max(0, ab) : 0;
  const safeH = Number.isFinite(h) ? Math.max(0, h) : 0;
  if (safeAb <= 0) return '.000';
  const val = safeH / safeAb;
  if (!Number.isFinite(val)) return '.000';
  if (val >= 1) return '1.000';
  return val.toFixed(3).replace(/^0/, '');
}

export function formatLiveEra(er: number, outs: number): string {
  const safeOuts = Number.isFinite(outs) ? Math.max(0, outs) : 0;
  const safeEr = Number.isFinite(er) ? Math.max(0, er) : 0;
  if (safeOuts <= 0) return '-.--';
  const val = (safeEr * 27) / safeOuts;
  if (!Number.isFinite(val)) return '-.--';
  return Math.max(0, val).toFixed(2);
}

function findSeasonPlayerById(
  season: SeasonState | undefined,
  playerId: string,
  preferredTeamId?: string,
): Player | undefined {
  if (!season) return undefined;
  if (preferredTeamId) {
    const preferred = season.teams[preferredTeamId];
    const direct =
      preferred?.roster.find((p) => p.id === playerId) ??
      preferred?.minorRoster?.find((p) => p.id === playerId);
    if (direct) return direct;
  }
  for (const tid of season.teamOrder) {
    const team = season.teams[tid];
    if (!team) continue;
    const match =
      team.roster.find((p) => p.id === playerId) ??
      team.minorRoster?.find((p) => p.id === playerId);
    if (match) return match;
  }
  return undefined;
}

/**
 * Returns the batter's most current live season AVG including their in-progress
 * Game Day at-bats and hits with zero double-counting after game commit.
 */
export function computeLiveBatterAvg(
  batter: LiveBatterLine | null | undefined,
  live: LiveGameState,
  season?: SeasonState,
  preferredTeamId?: string,
): string {
  if (!batter) return '.000';
  if (
    typeof batter.seasonH === 'number' &&
    Number.isFinite(batter.seasonH) &&
    typeof batter.seasonAb === 'number' &&
    Number.isFinite(batter.seasonAb)
  ) {
    return formatLiveAvg(batter.seasonH + batter.h, batter.seasonAb + batter.ab);
  }
  const p = findSeasonPlayerById(season, batter.playerId, preferredTeamId);
  if (p) {
    const alreadyCommittedToRegularStats =
      Boolean(live.committed) && !live.isPostseason && !live.isAllStar;
    const totalH = alreadyCommittedToRegularStats
      ? p.batting.h
      : p.batting.h + batter.h;
    const totalAb = alreadyCommittedToRegularStats
      ? p.batting.ab
      : p.batting.ab + batter.ab;
    return formatLiveAvg(totalH, totalAb);
  }
  const cleaned = (batter.seasonAvg || '.000').trim();
  return cleaned.startsWith('0.') ? cleaned.slice(1) : cleaned;
}

/**
 * Returns the pitcher's most current live season ERA (two decimals, or '-.--'
 * when total IP outs === 0) including their in-progress Game Day outs and
 * earned runs with zero double-counting after game commit.
 */
export function computeLivePitcherEra(
  pitcher: LivePitcherLine | null | undefined,
  live: LiveGameState,
  season?: SeasonState,
  preferredTeamId?: string,
): string {
  if (!pitcher) return '-.--';
  if (
    typeof pitcher.seasonEr === 'number' &&
    Number.isFinite(pitcher.seasonEr) &&
    typeof pitcher.seasonOuts === 'number' &&
    Number.isFinite(pitcher.seasonOuts)
  ) {
    return formatLiveEra(
      pitcher.seasonEr + pitcher.er,
      pitcher.seasonOuts + pitcher.outs,
    );
  }
  const p = findSeasonPlayerById(season, pitcher.playerId, preferredTeamId);
  if (p) {
    const alreadyCommittedToRegularStats =
      Boolean(live.committed) && !live.isPostseason && !live.isAllStar;
    const totalEr = alreadyCommittedToRegularStats
      ? p.pitching.er
      : p.pitching.er + pitcher.er;
    const totalOuts = alreadyCommittedToRegularStats
      ? p.pitching.outs
      : p.pitching.outs + pitcher.outs;
    return formatLiveEra(totalEr, totalOuts);
  }
  return formatLiveEra(pitcher.er, pitcher.outs);
}

function syncLiveLineDisplayRates(
  batterLine: LiveBatterLine | undefined,
  pitcherLine: LivePitcherLine | undefined,
): void {
  if (
    batterLine &&
    typeof batterLine.seasonH === 'number' &&
    typeof batterLine.seasonAb === 'number'
  ) {
    batterLine.seasonAvg = formatLiveAvg(
      batterLine.seasonH + batterLine.h,
      batterLine.seasonAb + batterLine.ab,
    );
  }
  if (
    pitcherLine &&
    typeof pitcherLine.seasonEr === 'number' &&
    typeof pitcherLine.seasonOuts === 'number'
  ) {
    pitcherLine.seasonEra = formatLiveEra(
      pitcherLine.seasonEr + pitcherLine.er,
      pitcherLine.seasonOuts + pitcherLine.outs,
    );
  }
}

// ============================================================================
// FATIGUE & FIELD COORDINATE HELPERS
// ============================================================================

export function computePitchBudget(
  stamina: number,
  isStarter: boolean,
  isAllStar: boolean,
): number {
  if (isAllStar) {
    return isStarter ? 34 : 22;
  }
  return isStarter
    ? clampVal(Math.round(76 + (stamina - 40) * 0.52), 82, 105)
    : computeRelieverPitchBudget(stamina, false);
}

function relieverStaminaToLiveFatigue(effectiveStamina: number): {
  fatiguePct: number;
  fatigueStatus: FatigueStatus;
} {
  const clamped = Math.max(0, Math.min(100, effectiveStamina));
  const fatiguePct = Math.round(100 - clamped);
  let fatigueStatus: FatigueStatus = 'Fresh';
  if (clamped < 40) fatigueStatus = 'Exhausted';
  else if (clamped < 65) fatigueStatus = 'Tiring';
  else if (clamped < 85) fatigueStatus = 'Solid';
  return {fatiguePct, fatigueStatus};
}

/**
 * Resolves the live game's attendance, stadium capacity, and fill percentage (0-100).
 * Uses persisted values on `LiveGameState` when present, or computes a clean
 * deterministic fallback from the home club's live stats & ballpark for older saves.
 */
export function resolveLiveGameAttendance(
  live: LiveGameState,
  season: SeasonState,
): ComputedGameAttendance {
  if (
    typeof live.attendancePct === 'number' &&
    Number.isFinite(live.attendancePct) &&
    typeof live.stadiumCapacity === 'number' &&
    Number.isFinite(live.stadiumCapacity) &&
    live.stadiumCapacity > 0 &&
    typeof live.attendance === 'number' &&
    Number.isFinite(live.attendance)
  ) {
    return {
      attendance: Math.max(0, Math.min(live.stadiumCapacity, Math.round(live.attendance))),
      stadiumCapacity: Math.round(live.stadiumCapacity),
      attendancePct: Math.max(0, Math.min(100, Math.round(live.attendancePct))),
    };
  }

  const homeTeam = season.teams[live.homeTeam.id] ?? season.teams[season.userTeamId];
  const awayTeam = season.teams[live.awayTeam.id] ?? homeTeam;
  if (!homeTeam || !awayTeam) {
    return {attendance: 24000, stadiumCapacity: 40000, attendancePct: 60};
  }
  return computeGameAttendance(season, {
    gameId: live.gameId,
    dayIndex: live.dayIndex,
    dateStr: live.dateStr,
    homeTeam,
    awayTeam,
    isPostseason: live.isPostseason,
    isAllStar: live.isAllStar,
    seriesLabel: live.seriesLabel,
    homeWinsOverride: live.homeTeam.wins,
    homeLossesOverride: live.homeTeam.losses,
    awayWinsOverride: live.awayTeam.wins,
    awayLossesOverride: live.awayTeam.losses,
  });
}

export function isBatterHavingMonsterGame(
  b: Pick<LiveBatterLine, 'h' | 'rbi' | 'hr'> | null | undefined,
): boolean {
  if (!b) return false;
  return b.h >= 4 || b.rbi >= 5 || b.hr >= 2;
}

export function computeFatigueMetrics(
  pitchesThrown: number,
  pitchBudget: number,
): {fatiguePct: number; fatigueStatus: FatigueStatus} {
  const rawPct = Math.round((pitchesThrown / Math.max(15, pitchBudget)) * 100);
  const fatiguePct = Math.max(0, rawPct);
  let fatigueStatus: FatigueStatus = 'Fresh';
  if (fatiguePct >= 92) fatigueStatus = 'Exhausted';
  else if (fatiguePct >= 73) fatigueStatus = 'Tiring';
  else if (fatiguePct >= 45) fatigueStatus = 'Solid';
  return {fatiguePct, fatigueStatus};
}

function generateHitZone(
  code: PlayResultCode,
  descLabel: string,
): HitZone {
  // All fair batted balls use shared ballpark geometry (460 x 390, Home at 230, 342)
  const randDeg = (minDeg: number, maxDeg: number) =>
    minDeg + Math.random() * (maxDeg - minDeg);

  if (code === 'SO') {
    return {x: 230, y: 334, kind: 'strikeout', label: descLabel};
  }
  if (code === 'BB' || code === 'HBP') {
    return {x: 282, y: 292, kind: 'walk', label: descLabel};
  }
  if (code === 'SB' || code === 'CS') {
    return {x: 230, y: 184, kind: 'steal', label: descLabel};
  }
  if (code === 'HR') {
    const hr = generateHomeRunTrajectory(65);
    return {
      x: hr.x,
      y: hr.y,
      kind: 'homer',
      label: descLabel,
      sprayAngleDeg: hr.sprayAngleDeg,
      distanceFt: hr.hrDistanceFt,
      wallDistanceFt: hr.wallDistanceFt,
    };
  }
  if (code === '3B') {
    // Deep gap / warning track, strictly inside the outfield wall
    const deg = Math.random() < 0.5 ? randDeg(-38, -12) : randDeg(12, 38);
    const pt = projectInPlayBallPoint(deg, 0.85 + Math.random() * 0.1, 8);
    return {
      x: pt.x,
      y: pt.y,
      kind: 'liner',
      label: descLabel,
      sprayAngleDeg: pt.sprayAngleDeg,
    };
  }
  if (code === '2B') {
    // Outfield gap or down the lines, strictly inside the outfield wall
    const deg = Math.random() < 0.5 ? randDeg(-40, -12) : randDeg(12, 40);
    const pt = projectInPlayBallPoint(deg, 0.74 + Math.random() * 0.18, 9);
    return {
      x: pt.x,
      y: pt.y,
      kind: 'liner',
      label: descLabel,
      sprayAngleDeg: pt.sprayAngleDeg,
    };
  }
  if (code === '1B') {
    const deg = randDeg(-36, 36);
    const pt = projectInPlayBallPoint(deg, 0.48 + Math.random() * 0.21, 24);
    return {
      x: pt.x,
      y: pt.y,
      kind: 'liner',
      label: descLabel,
      sprayAngleDeg: pt.sprayAngleDeg,
    };
  }
  if (code === 'SF') {
    const deg = randDeg(-32, 32);
    const pt = projectInPlayBallPoint(deg, 0.68 + Math.random() * 0.19, 14);
    return {
      x: pt.x,
      y: pt.y,
      kind: 'fly',
      label: descLabel,
      sprayAngleDeg: pt.sprayAngleDeg,
    };
  }
  if (code === 'GIDP' || code === 'FC' || code === 'ERR') {
    const deg = randDeg(-32, 32);
    const pt = projectInPlayBallPoint(deg, 0.28 + Math.random() * 0.18, 40);
    return {
      x: pt.x,
      y: pt.y,
      kind: 'grounder',
      label: descLabel,
      sprayAngleDeg: pt.sprayAngleDeg,
    };
  }
  // Standard OUT (mix of groundout / flyout / lineout), strictly inside the wall
  const isFly = Math.random() < 0.52;
  const deg = randDeg(-38, 38);
  const pt = projectInPlayBallPoint(
    deg,
    isFly ? 0.62 + Math.random() * 0.27 : 0.26 + Math.random() * 0.21,
    isFly ? 11 : 38,
  );
  return {
    x: pt.x,
    y: pt.y,
    kind: isFly ? 'fly' : 'grounder',
    label: descLabel,
    sprayAngleDeg: pt.sprayAngleDeg,
  };
}

function fieldAreaText(x: number, _y: number): string {
  if (x < 185) return 'left field';
  if (x > 275) return 'right field';
  return 'center field';
}

const lastBroadcastVariantIndex = new Map<string, number>();

function pickBroadcastVariant<T>(variants: readonly T[], key?: string): T {
  if (variants.length <= 1) return variants[0];
  if (key !== undefined && lastBroadcastVariantIndex.has(key)) {
    const lastIdx = lastBroadcastVariantIndex.get(key)!;
    if (lastIdx >= 0 && lastIdx < variants.length) {
      let idx = Math.floor(Math.random() * (variants.length - 1));
      if (idx >= lastIdx) idx += 1;
      lastBroadcastVariantIndex.set(key, idx);
      return variants[idx];
    }
  }
  const idx = Math.floor(Math.random() * variants.length);
  if (key !== undefined) {
    lastBroadcastVariantIndex.set(key, idx);
  }
  return variants[idx];
}

function getFielderSvgPoint(pos: ActiveFielderPos | string): {x: number; y: number} {
  if (pos === 'C') return {x: 230, y: 332};
  const found = GAME_DAY_FIELDER_COORDS.find((f) => f.pos === pos);
  if (found) return {x: found.x, y: found.y};
  return {x: 230, y: 264};
}

function buildFielderHitZone(
  pos: ActiveFielderPos,
  kind: HitZone['kind'],
  label: string,
): HitZone {
  const base = getFielderSvgPoint(pos);
  const isOutfield = pos === 'LF' || pos === 'CF' || pos === 'RF';
  const spread = isOutfield ? 16 : pos === 'C' || pos === 'P' ? 6 : 10;
  const rawX = clampVal(base.x + randInt(-spread, spread), 48, 412);
  const rawY = clampVal(
    base.y + randInt(-spread, spread),
    isOutfield ? 68 : 164,
    isOutfield ? 174 : 336,
  );
  const safePt = clampPointInsideOutfieldWall(rawX, rawY, isOutfield ? 10 : 28);
  return {x: safePt.x, y: safePt.y, kind, label};
}

function cloneRunner(r: LiveRunner | null | undefined): LiveRunner | null {
  return r ? {...r} : null;
}

// ============================================================================
// LIVE CAREER MILESTONE WATCH & CELEBRATION HELPERS (NARRATIVE-ONLY)
// ============================================================================

const LIVE_GP_STREAK_MARKS: readonly number[] = [100, 250, 500, 750, 1000];
const MILESTONE_LABEL_BY_KEY = new Map<string, string>(
  CAREER_MILESTONE_DEFINITIONS.map((d) => [d.key, d.label]),
);

function buildApproachingMapForLiveGame(
  season: SeasonState,
  isRegularSeason: boolean,
): Map<string, ApproachingMilestoneEntry[]> {
  const byPlayer = new Map<string, ApproachingMilestoneEntry[]>();
  if (!ENABLE_CAREER_MILESTONE_STORIES || !isRegularSeason) return byPlayer;
  const announced = new Set<string>(
    Array.isArray(season.leagueWire?.announcedMilestoneKeys)
      ? season.leagueWire!.announcedMilestoneKeys
      : [],
  );
  const approaching = getApproachingMilestones(season);
  for (const entry of approaching) {
    if (announced.has(`${entry.playerId}_${entry.key}`)) continue;
    const list = byPlayer.get(entry.playerId);
    if (list) list.push(entry);
    else byPlayer.set(entry.playerId, [entry]);
  }
  return byPlayer;
}

function buildLiveMilestoneWatchForPlayer(
  player: Player,
  approachingByPlayerId: Map<string, ApproachingMilestoneEntry[]>,
  isRegularSeason: boolean,
): LiveMilestoneWatch | undefined {
  if (!ENABLE_CAREER_MILESTONE_STORIES || !isRegularSeason || !player) {
    return undefined;
  }
  const rawEntries = approachingByPlayerId.get(player.id) ?? [];
  const items: LiveMilestoneWatchItem[] = rawEntries.map((entry) => ({
    key: entry.key,
    label:
      MILESTONE_LABEL_BY_KEY.get(entry.key) ??
      `${entry.mark.toLocaleString('en-US')} Career ${entry.statLabel}`,
    stat: entry.stat,
    mark: entry.mark,
  }));

  const isPitcher = isPitcherPlayer(player);
  const hitStreak =
    !isPitcher &&
    typeof player.hitStreak === 'number' &&
    Number.isFinite(player.hitStreak)
      ? Math.floor(player.hitStreak)
      : 0;
  const qualifiesHitStreak = hitStreak >= 10;

  const gpStreak =
    typeof player.gamesPlayedStreak === 'number' &&
    Number.isFinite(player.gamesPlayedStreak)
      ? Math.floor(player.gamesPlayedStreak)
      : 0;
  const qualifiesGpStreak = LIVE_GP_STREAK_MARKS.some(
    (m) => m - gpStreak >= 1 && m - gpStreak <= 5,
  );

  if (items.length === 0 && !qualifiesHitStreak && !qualifiesGpStreak) {
    return undefined;
  }

  const baseline: LiveMilestoneWatch['baseline'] = {};
  for (const item of items) {
    if (baseline[item.stat] === undefined) {
      baseline[item.stat] = getCareerTotal(player, item.stat);
    }
  }
  if (qualifiesHitStreak) {
    baseline.hitStreak = hitStreak;
  }
  if (qualifiesGpStreak) {
    baseline.gamesPlayedStreak = gpStreak;
  }
  return {baseline, items};
}

function buildMilestonePlaySuffix(
  stat: LiveMilestoneWatchItem['stat'],
  mark: number,
): string {
  const markStr = mark.toLocaleString('en-US');
  const noun =
    stat === 'HR'
      ? 'home run'
      : stat === 'H'
        ? 'hit'
        : stat === 'RBI'
          ? 'RBI'
          : stat === 'SO'
            ? 'strikeout'
            : stat === 'W'
              ? 'win'
              : 'save';
  return pickBroadcastVariant(
    [
      `...and it's career ${noun} number ${markStr}!`,
      `...marking career ${noun} number ${markStr}!`,
      `...that's milestone career ${noun} #${markStr}!`,
      `...a standing ovation for career ${noun} number ${markStr}!`,
    ],
    'pbp_milestone_reached',
  );
}

// ============================================================================
// CREATE LIVE GAME SESSION
// ============================================================================

function toLiveBatter(
  p: Player,
  teamCode?: string,
  milestoneWatch?: LiveMilestoneWatch,
): LiveBatterLine {
  return {
    playerId: p.id,
    name: p.name,
    shortName: shortName(p.name),
    age: p.age,
    ethnicity: p.ethnicity,
    jerseyNumber: p.jerseyNumber,
    portraitSeed: p.portraitSeed,
    position: p.position,
    teamCode,
    bats: p.bats,
    contact: p.contact,
    power: p.power,
    speed: p.speed,
    pa: 0,
    ab: 0,
    r: 0,
    h: 0,
    singles: 0,
    doubles: 0,
    triples: 0,
    hr: 0,
    rbi: 0,
    bb: 0,
    hbp: 0,
    so: 0,
    sf: 0,
    sb: 0,
    cs: 0,
    tb: 0,
    e: 0,
    seasonAvg: formatAvg(p.batting.h, p.batting.ab),
    seasonOps: formatOps(p.batting),
    seasonHr: p.batting.hr,
    seasonH: p.batting.h,
    seasonAb: p.batting.ab,
    seasonAvgNum: p.batting.ab > 0 ? p.batting.h / p.batting.ab : 0.25,
    defense: getPlayerDefenseSafe(p),
    stamina: typeof p.stamina === 'number' ? p.stamina : 100,
    overall: p.overall,
    fanSentiment: getSafeFanSentiment(p),
    injuredDays: p.injury?.daysRemaining ?? 0,
    injuryType: p.injury?.type,
    ...(milestoneWatch ? {milestoneWatch} : {}),
  };
}

function toBenchList(
  team: Team,
  starterIds: Set<string>,
  playerTeamCodeMap?: Record<string, string>,
  approachingByPlayerId?: Map<string, ApproachingMilestoneEntry[]>,
  isRegularSeason = false,
): LiveBenchPlayer[] {
  return team.roster
    .filter(
      (p) =>
        !isPitcherPlayer(p) &&
        !isPlayerInjured(p) &&
        !starterIds.has(p.id),
    )
    .map((p) => {
      const watch = approachingByPlayerId
        ? buildLiveMilestoneWatchForPlayer(
            p,
            approachingByPlayerId,
            isRegularSeason,
          )
        : undefined;
      return {
        playerId: p.id,
        name: p.name,
        shortName: shortName(p.name),
        age: p.age,
        ethnicity: p.ethnicity,
        jerseyNumber: p.jerseyNumber,
        portraitSeed: p.portraitSeed,
        position: p.position,
        teamCode: playerTeamCodeMap?.[p.id],
        bats: p.bats,
        contact: p.contact,
        power: p.power,
        speed: p.speed,
        defense: getPlayerDefenseSafe(p),
        stamina: typeof p.stamina === 'number' ? p.stamina : 100,
        overall: p.overall,
        potential: p.potential,
        seasonAvg: formatAvg(p.batting.h, p.batting.ab),
        seasonOps: formatOps(p.batting),
        seasonHr: p.batting.hr,
        seasonH: p.batting.h,
        seasonAb: p.batting.ab,
        seasonAvgNum: p.batting.ab > 0 ? p.batting.h / p.batting.ab : 0.25,
        fanSentiment: getSafeFanSentiment(p),
        used: false,
        ...(watch ? {milestoneWatch: watch} : {}),
      };
    });
}

function benchToLiveBatter(b: LiveBenchPlayer): LiveBatterLine {
  return {
    playerId: b.playerId,
    name: b.name,
    shortName: b.shortName,
    age: b.age,
    ethnicity: b.ethnicity,
    jerseyNumber: b.jerseyNumber,
    portraitSeed: b.portraitSeed,
    position: b.position,
    teamCode: b.teamCode,
    bats: b.bats,
    contact: b.contact,
    power: b.power,
    speed: b.speed,
    pa: 0,
    ab: 0,
    r: 0,
    h: 0,
    singles: 0,
    doubles: 0,
    triples: 0,
    hr: 0,
    rbi: 0,
    bb: 0,
    hbp: 0,
    so: 0,
    sf: 0,
    sb: 0,
    cs: 0,
    tb: 0,
    e: 0,
    seasonAvg: b.seasonAvg,
    seasonOps: b.seasonOps,
    seasonHr: b.seasonHr,
    seasonH: b.seasonH,
    seasonAb: b.seasonAb,
    seasonAvgNum: b.seasonAvgNum,
    defense: b.defense,
    stamina: b.stamina,
    overall: b.overall,
    fanSentiment: b.fanSentiment,
    ...(b.milestoneWatch ? {milestoneWatch: b.milestoneWatch} : {}),
  };
}

function toLivePitcher(
  p: Player,
  isStarter: boolean,
  isAllStar: boolean,
  teamCode?: string,
  milestoneWatch?: LiveMilestoneWatch,
): LivePitcherLine {
  const startingBpStam = isAllStar ? 100 : getPitcherStamina(p);
  const fullBudget = computePitchBudget(
    isStarter ? p.stamina : startingBpStam,
    isStarter,
    isAllStar,
  );
  const pitchBudget =
    isStarter && !isAllStar && startingBpStam < 85
      ? Math.max(40, Math.round(fullBudget * (0.5 + 0.5 * (startingBpStam / 100))))
      : fullBudget;
  const initFatigue = !isAllStar
    ? isStarter && startingBpStam >= 85
      ? {fatiguePct: 0, fatigueStatus: 'Fresh' as FatigueStatus}
      : relieverStaminaToLiveFatigue(startingBpStam)
    : {fatiguePct: 0, fatigueStatus: 'Fresh' as FatigueStatus};
  return {
    playerId: p.id,
    name: p.name,
    shortName: shortName(p.name),
    age: p.age,
    ethnicity: p.ethnicity,
    jerseyNumber: p.jerseyNumber,
    portraitSeed: p.portraitSeed,
    role: p.role,
    teamCode,
    throws: p.throws,
    velocity: p.velocity,
    control: typeof p.control === 'number' ? p.control : p.velocity,
    movement: getPitcherMovement(p),
    stamina: p.stamina,
    defense: getPlayerDefenseSafe(p),
    overall: p.overall,
    isStarter,
    outs: 0,
    h: 0,
    r: 0,
    er: 0,
    bb: 0,
    so: 0,
    hr: 0,
    abAllowed: 0,
    battersFaced: 0,
    pitchesThrown: 0,
    strikes: 0,
    balls: 0,
    pitchBudget,
    fatiguePct: initFatigue.fatiguePct,
    fatigueStatus: initFatigue.fatigueStatus,
    decision: '',
    enteredInSaveSituation: false,
    blownSave: false,
    qualityStart: false,
    inheritedRunners: 0,
    inheritedRunnersScored: 0,
    e: 0,
    seasonEra: formatLiveEra(p.pitching.er, p.pitching.outs),
    seasonEr: p.pitching.er,
    seasonOuts: p.pitching.outs,
    fanSentiment: getSafeFanSentiment(p),
    restDays: p.restDays,
    startingBullpenStamina: startingBpStam,
    consecutiveDaysPitched: isAllStar ? 0 : (p.consecutiveDaysPitched ?? 0),
    inningRunsAllowed: 0,
    inningBaserunnersAllowed: 0,
    injuredDays: p.injury?.daysRemaining ?? 0,
    injuryType: p.injury?.type,
    ...(milestoneWatch ? {milestoneWatch} : {}),
  };
}

function toBullpenList(
  team: Team,
  starterId: string,
  playerTeamCodeMap?: Record<string, string>,
  isAllStar = false,
  approachingByPlayerId?: Map<string, ApproachingMilestoneEntry[]>,
  isRegularSeason = false,
): BullpenOption[] {
  // Partition excludes SP1–SP5 rotation starters, pins active CL at top, sorts active RPs
  // strictly descending by live freshness (stamina -> consecDays -> OVR -> id), and pushes IL to bottom.
  const {bullpen} = partitionPitchingStaff(team.roster);
  const list: Player[] = bullpen.filter((p) => p.id !== starterId);
  return list.map((p) => {
    const bpStam = isAllStar ? 100 : getRelieverStamina(p);
    const injured = !isAllStar && isPlayerInjured(p);
    const watch = approachingByPlayerId
      ? buildLiveMilestoneWatchForPlayer(
          p,
          approachingByPlayerId,
          isRegularSeason,
        )
      : undefined;
    return {
      playerId: p.id,
      name: p.name,
      age: p.age,
      ethnicity: p.ethnicity,
      jerseyNumber: p.jerseyNumber,
      portraitSeed: p.portraitSeed,
      role: p.role,
      teamCode: playerTeamCodeMap?.[p.id],
      throws: p.throws,
      velocity: p.velocity,
      control: typeof p.control === 'number' ? p.control : p.velocity,
      movement: getPitcherMovement(p),
      stamina: p.stamina,
      defense: getPlayerDefenseSafe(p),
      bullpenStamina: bpStam,
      consecutiveDaysPitched: isAllStar ? 0 : (p.consecutiveDaysPitched ?? 0),
      lastOutingPitches: isAllStar ? 0 : (p.lastOutingPitches ?? 0),
      recentPitches3d: isAllStar ? 0 : (p.recentPitches3d ?? 0),
      overall: p.overall,
      restDays: p.restDays,
      seasonEra: formatLiveEra(p.pitching.er, p.pitching.outs),
      seasonEr: p.pitching.er,
      seasonOuts: p.pitching.outs,
      used: false,
      injuredDays: injured ? (p.injury?.daysRemaining ?? 1) : 0,
      injuryType: injured ? p.injury?.type : undefined,
      ...(watch ? {milestoneWatch: watch} : {}),
    };
  });
}

export function createLiveGame(
  season: SeasonState,
  target: {type: 'SCHEDULED'; gameId: string} | {type: 'ALL_STAR'},
): LiveGameState | null {
  let awayTeam: Team;
  let homeTeam: Team;
  let gameId: string;
  let dayIndex: number;
  let dateStr: string;
  let ballpark: string;
  let isPostseason = false;
  let isAllStar = false;
  let seriesLabel: string | undefined;
  let gameNumberInSeries: number | undefined;
  let playerTeamCodeMap: Record<string, string> | undefined;
  let userControlsSide: LiveGameState['userControlsSide'] = 'NONE';

  if (target.type === 'ALL_STAR') {
    const asState = season.allStar?.rostersSelected
      ? season.allStar
      : selectAllStarRosters(season);
    const built = buildAllStarExhibitionTeams(season);
    awayTeam = built.westTeam;
    homeTeam = built.eastTeam;
    playerTeamCodeMap = built.playerTeamCodeMap;
    gameId = `allstar_${season.year}`;
    dayIndex = asState.dayIndex;
    dateStr = asState.dateStr;
    ballpark = asState.hostBallpark;
    isAllStar = true;
    seriesLabel = `${season.year} Mid-Summer All-Star Game`;
    userControlsSide = 'BOTH'; // Manager can control bullpen for either league in the All-Star showcase!
  } else {
    const game = season.games[target.gameId];
    if (!game || game.played) return null;
    const away = season.teams[game.awayTeamId];
    const home = season.teams[game.homeTeamId];
    if (!away || !home) return null;
    awayTeam = away;
    homeTeam = home;
    gameId = game.id;
    dayIndex = game.dayIndex;
    dateStr = game.dateStr;
    ballpark = home.ballpark;
    isPostseason = Boolean(game.isPostseason);
    seriesLabel = game.seriesLabel;
    gameNumberInSeries = game.gameNumberInSeries;
    if (away.id === season.userTeamId) userControlsSide = 'AWAY';
    else if (home.id === season.userTeamId) userControlsSide = 'HOME';
  }

  const awayStarter =
    !isAllStar && userControlsSide === 'AWAY'
      ? (getScheduledStartingPitcher(awayTeam) ?? peekNextStarter(awayTeam))
      : peekNextStarter(awayTeam);
  const homeStarter =
    !isAllStar && userControlsSide === 'HOME'
      ? (getScheduledStartingPitcher(homeTeam) ?? peekNextStarter(homeTeam))
      : peekNextStarter(homeTeam);

  const awayLineupPlayers =
    !isAllStar && userControlsSide === 'AWAY'
      ? getUserActiveLineupSlots(awayTeam)
      : getTeamLineup(awayTeam, homeStarter);
  const homeLineupPlayers =
    !isAllStar && userControlsSide === 'HOME'
      ? getUserActiveLineupSlots(homeTeam)
      : getTeamLineup(homeTeam, awayStarter);
  const isRegularSeasonLive = !isAllStar && !isPostseason;
  const approachingByPlayerId = buildApproachingMapForLiveGame(
    season,
    isRegularSeasonLive,
  );

  const awayStarterIds = new Set(awayLineupPlayers.map((p) => p.id));
  const homeStarterIds = new Set(homeLineupPlayers.map((p) => p.id));
  const awayBatLines = awayLineupPlayers.map((p) =>
    toLiveBatter(
      p,
      playerTeamCodeMap?.[p.id],
      buildLiveMilestoneWatchForPlayer(
        p,
        approachingByPlayerId,
        isRegularSeasonLive,
      ),
    ),
  );
  const homeBatLines = homeLineupPlayers.map((p) =>
    toLiveBatter(
      p,
      playerTeamCodeMap?.[p.id],
      buildLiveMilestoneWatchForPlayer(
        p,
        approachingByPlayerId,
        isRegularSeasonLive,
      ),
    ),
  );

  const homeMedicalLvl = !isAllStar
    ? (homeTeam.ballparkState?.facilities?.medical ?? 1)
    : 1;
  const homePitchBudgetScale = 1 + (homeMedicalLvl - 1) * 0.05;

  const awayPitchLines = [
    toLivePitcher(
      awayStarter,
      true,
      isAllStar,
      playerTeamCodeMap?.[awayStarter.id],
      buildLiveMilestoneWatchForPlayer(
        awayStarter,
        approachingByPlayerId,
        isRegularSeasonLive,
      ),
    ),
  ];
  const homeStarterLine = toLivePitcher(
    homeStarter,
    true,
    isAllStar,
    playerTeamCodeMap?.[homeStarter.id],
    buildLiveMilestoneWatchForPlayer(
      homeStarter,
      approachingByPlayerId,
      isRegularSeasonLive,
    ),
  );
  homeStarterLine.pitchBudget = Math.round(
    homeStarterLine.pitchBudget * homePitchBudgetScale,
  );
  const homePitchLines = [homeStarterLine];

  const attendanceInfo = computeGameAttendance(season, {
    gameId,
    dayIndex,
    dateStr,
    homeTeam,
    awayTeam,
    isPostseason,
    isAllStar,
    seriesLabel,
  });

  return {
    gameId,
    dayIndex,
    dateStr,
    ballpark,
    parkFactors: isAllStar
      ? {hr: 1.0, babip: 1.0}
      : typeof homeTeam.parkFactors?.hr === 'number' &&
          Number.isFinite(homeTeam.parkFactors.hr) &&
          typeof homeTeam.parkFactors?.babip === 'number' &&
          Number.isFinite(homeTeam.parkFactors.babip)
        ? {hr: homeTeam.parkFactors.hr, babip: homeTeam.parkFactors.babip}
        : {hr: 1.0, babip: 1.0},
    isPostseason,
    isAllStar,
    seriesLabel,
    gameNumberInSeries,
    attendance: attendanceInfo.attendance,
    stadiumCapacity: attendanceInfo.stadiumCapacity,
    attendancePct: attendanceInfo.attendancePct,
    awayTeam: {
      id: awayTeam.id,
      city: awayTeam.city,
      mascot: awayTeam.mascot,
      code: awayTeam.code,
      primaryColor: awayTeam.primaryColor,
      secondaryColor: awayTeam.secondaryColor,
      wins: awayTeam.wins,
      losses: awayTeam.losses,
    },
    homeTeam: {
      id: homeTeam.id,
      city: homeTeam.city,
      mascot: homeTeam.mascot,
      code: homeTeam.code,
      primaryColor: homeTeam.primaryColor,
      secondaryColor: homeTeam.secondaryColor,
      wins: homeTeam.wins,
      losses: homeTeam.losses,
    },
    userControlsSide,
    inning: 1,
    isTop: true,
    outs: 0,
    inningErrorOuts: 0,
    bases: [null, null, null],
    awayInnings: [0],
    homeInnings: [],
    awayRuns: 0,
    homeRuns: 0,
    awayHits: 0,
    homeHits: 0,
    awayErrors: 0,
    homeErrors: 0,
    awayBatIdx: 0,
    homeBatIdx: 0,
    awayBatLines,
    homeBatLines,
    awayPitchLines,
    homePitchLines,
    awayPitcherFacedCounts: {},
    homePitcherFacedCounts: {},
    awayBullpen: toBullpenList(
      awayTeam,
      awayStarter.id,
      playerTeamCodeMap,
      isAllStar,
      approachingByPlayerId,
      isRegularSeasonLive,
    ),
    homeBullpen: toBullpenList(
      homeTeam,
      homeStarter.id,
      playerTeamCodeMap,
      isAllStar,
      approachingByPlayerId,
      isRegularSeasonLive,
    ),
    awayBench: toBenchList(
      awayTeam,
      awayStarterIds,
      playerTeamCodeMap,
      approachingByPlayerId,
      isRegularSeasonLive,
    ),
    homeBench: toBenchList(
      homeTeam,
      homeStarterIds,
      playerTeamCodeMap,
      approachingByPlayerId,
      isRegularSeasonLive,
    ),
    awayExitedBatters: [],
    homeExitedBatters: [],
    awayDefSubInning: -1,
    homeDefSubInning: -1,
    awayBlowoutSubbed: false,
    homeBlowoutSubbed: false,
    awayPinchRan: false,
    homePinchRan: false,
    awayStaffGrades: isAllStar
      ? {manager: 50, hittingCoach: 50, pitchingCoach: 50}
      : {
          manager: awayTeam.staff?.manager?.grade ?? 50,
          hittingCoach: awayTeam.staff?.hittingCoach?.grade ?? 50,
          pitchingCoach: awayTeam.staff?.pitchingCoach?.grade ?? 50,
        },
    homeStaffGrades: isAllStar
      ? {manager: 50, hittingCoach: 50, pitchingCoach: 50}
      : {
          manager: homeTeam.staff?.manager?.grade ?? 50,
          hittingCoach: homeTeam.staff?.hittingCoach?.grade ?? 50,
          pitchingCoach: homeTeam.staff?.pitchingCoach?.grade ?? 50,
        },
    homeManagerInfo: isAllStar
      ? undefined
      : {
          name: homeTeam.staff?.manager?.name ?? 'the Manager',
          fanSentiment: getSafeStaffFanSentiment(homeTeam.staff?.manager),
        },
    awayDefense: buildLiveTeamDefenseSnapshot(awayTeam, awayStarter),
    homeDefense: buildLiveTeamDefenseSnapshot(homeTeam, homeStarter),
    leadTeam: 'TIE',
    winningPitcherIdx: null,
    losingPitcherIdx: null,
    isWalkOff: false,
    isComplete: false,
    committed: false,
    preGameLineupConfirmed: true,
    playCounter: 0,
    playLog: [],
    scoringPlays: [],
    lastHitZone: null,
    lastBannerText: `Play Ball! ${awayTeam.code} at ${homeTeam.code} · ${ballpark}`,
    lastBannerTone: 'neutral',
  };
}

// ============================================================================
// CLONE & BULLPEN CHANGE
// ============================================================================

function cloneLive(live: LiveGameState): LiveGameState {
  if (typeof structuredClone === 'function') {
    return structuredClone(live);
  }
  return JSON.parse(JSON.stringify(live)) as LiveGameState;
}

/**
 * Extracts a `DefensiveAssignments` map from a `LiveTeamDefenseSnapshot`
 * (or falls back to the club's current `syncTeamDefensiveAssignments`).
 */
export function extractDefensiveAssignmentsFromLive(
  live: LiveGameState,
  side: 'AWAY' | 'HOME',
  team: Team,
): DefensiveAssignments {
  const snap = side === 'HOME' ? live.homeDefense : live.awayDefense;
  if (snap?.fielders) {
    const map = {} as DefensiveAssignments;
    let valid = true;
    for (const pos of FIELD_POSITIONS) {
      const pid = snap.fielders[pos]?.playerId;
      if (!pid || !team.roster.some((p) => p.id === pid)) {
        valid = false;
        break;
      }
      map[pos] = pid;
    }
    if (valid) return map;
  }
  return {...syncTeamDefensiveAssignments(team)};
}

/**
 * Updates the user-controlled club's `#1–#9` batting order, available bench,
 * and overhead field defensive snapshot BEFORE the first pitch is thrown
 * (`playLog.length === 0`). Strictly honors the exact `orderedStarterIds` order
 * and preserves every starter's defensive position!
 */
export function updateLiveGamePreGameLineup(
  live: LiveGameState,
  season: SeasonState,
  orderedStarterIds: string[],
  defAssignments: DefensiveAssignments,
): LiveGameState {
  if (live.isComplete || live.playLog.length > 0 || live.isAllStar) {
    return live;
  }
  const side: 'AWAY' | 'HOME' | null =
    live.userControlsSide === 'AWAY'
      ? 'AWAY'
      : live.userControlsSide === 'HOME'
        ? 'HOME'
        : null;
  if (!side) return live;

  const teamId = side === 'HOME' ? live.homeTeam.id : live.awayTeam.id;
  const team = season.teams[teamId];
  if (!team) return live;

  const next = cloneLive(live);
  const rosterById = new Map(team.roster.map((p) => [p.id, p]));
  const orderedPlayers = orderedStarterIds
    .map((id) => rosterById.get(id))
    .filter((p): p is Player => Boolean(p))
    .slice(0, 9);
  if (orderedPlayers.length === 0) return live;

  const isReg = !live.isAllStar && !live.isPostseason;
  const approachingByPlayerId = buildApproachingMapForLiveGame(season, isReg);
  const starterIdSet = new Set(orderedPlayers.map((p) => p.id));
  const newBatLines = orderedPlayers.map((p) =>
    toLiveBatter(
      p,
      undefined,
      buildLiveMilestoneWatchForPlayer(p, approachingByPlayerId, isReg),
    ),
  );
  const newBench = toBenchList(
    team,
    starterIdSet,
    undefined,
    approachingByPlayerId,
    isReg,
  );

  // Build a non-mutating team view to compute exact overhead field snapshot
  const activeStarterPitcherId =
    side === 'HOME'
      ? next.homePitchLines[0]?.playerId
      : next.awayPitchLines[0]?.playerId;
  const activeStarterPitcher =
    team.roster.find((p) => p.id === activeStarterPitcherId) ??
    peekNextStarter(team);

  const virtualRoster = team.roster.map((p) => {
    const slotIdx = orderedStarterIds.indexOf(p.id);
    if (slotIdx >= 0 && slotIdx < 9) {
      return {...p, lineupSlot: slotIdx + 1, role: 'STARTER' as const};
    }
    if (!isPitcherPlayer(p)) {
      return {...p, lineupSlot: null, role: 'BENCH' as const};
    }
    return p;
  });
  const virtualTeam: Team = {
    ...team,
    roster: virtualRoster,
    defensiveAssignments: {...defAssignments},
  };
  const newDefenseSnap = buildLiveTeamDefenseSnapshot(
    virtualTeam,
    activeStarterPitcher,
  );

  if (side === 'HOME') {
    next.homeBatLines = newBatLines;
    next.homeBench = newBench;
    next.homeDefense = newDefenseSnap;
    next.homeBatIdx = 0;
  } else {
    next.awayBatLines = newBatLines;
    next.awayBench = newBench;
    next.awayDefense = newDefenseSnap;
    next.awayBatIdx = 0;
  }

  return next;
}

/**
 * Updates the user-controlled club's scheduled Starting Pitcher BEFORE the first
 * pitch is thrown (`playLog.length === 0`), refreshing the active pitcher line,
 * bullpen availability, and overhead defensive profile cleanly.
 */
export function updateLiveGamePreGamePitcher(
  live: LiveGameState,
  season: SeasonState,
  newPitcherId: string,
): LiveGameState {
  if (live.isComplete || live.playLog.length > 0 || live.isAllStar) {
    return live;
  }
  const side: 'AWAY' | 'HOME' | null =
    live.userControlsSide === 'AWAY'
      ? 'AWAY'
      : live.userControlsSide === 'HOME'
        ? 'HOME'
        : null;
  if (!side) return live;

  const teamId = side === 'HOME' ? live.homeTeam.id : live.awayTeam.id;
  const team = season.teams[teamId];
  if (!team) return live;

  const newPitcher = team.roster.find((p) => p.id === newPitcherId);
  if (!newPitcher || isPlayerInjured(newPitcher)) return live;

  const isReg = !live.isAllStar && !live.isPostseason;
  const approachingByPlayerId = buildApproachingMapForLiveGame(season, isReg);
  const next = cloneLive(live);
  const newPitchLine = toLivePitcher(
    newPitcher,
    true,
    false,
    undefined,
    buildLiveMilestoneWatchForPlayer(newPitcher, approachingByPlayerId, isReg),
  );
  if (side === 'HOME') {
    const homeMedicalLvl = team.ballparkState?.facilities?.medical ?? 1;
    const homePitchBudgetScale = 1 + (homeMedicalLvl - 1) * 0.05;
    newPitchLine.pitchBudget = Math.round(
      newPitchLine.pitchBudget * homePitchBudgetScale,
    );
    next.homePitchLines = [newPitchLine];
    next.homePitcherFacedCounts = {};
    next.homeBullpen = toBullpenList(
      team,
      newPitcher.id,
      undefined,
      false,
      approachingByPlayerId,
      isReg,
    );
    const defMap = extractDefensiveAssignmentsFromLive(next, 'HOME', team);
    next.homeDefense = buildLiveTeamDefenseSnapshot(
      {...team, defensiveAssignments: defMap},
      newPitcher,
    );
  } else {
    next.awayPitchLines = [newPitchLine];
    next.awayPitcherFacedCounts = {};
    next.awayBullpen = toBullpenList(
      team,
      newPitcher.id,
      undefined,
      false,
      approachingByPlayerId,
      isReg,
    );
    const defMap = extractDefensiveAssignmentsFromLive(next, 'AWAY', team);
    next.awayDefense = buildLiveTeamDefenseSnapshot(
      {...team, defensiveAssignments: defMap},
      newPitcher,
    );
  }

  return next;
}

export function confirmLiveGamePreGameLineup(
  live: LiveGameState,
): LiveGameState {
  if (live.preGameLineupConfirmed) return live;
  const next = cloneLive(live);
  next.preGameLineupConfirmed = true;
  next.lastBannerText = `Play Ball! ${next.awayTeam.code} at ${next.homeTeam.code} · ${next.ballpark}`;
  next.lastBannerTone = 'emerald';
  return next;
}

export function reopenLiveGamePreGameLineup(
  live: LiveGameState,
): LiveGameState {
  if (live.isComplete || live.playLog.length > 0 || live.isAllStar) {
    return live;
  }
  if (live.userControlsSide !== 'AWAY' && live.userControlsSide !== 'HOME') {
    return live;
  }
  const next = cloneLive(live);
  next.preGameLineupConfirmed = false;
  return next;
}

export function shouldBooHomeManagerPitchingChange(
  live: LiveGameState,
  side: 'AWAY' | 'HOME',
): boolean {
  return (
    !live.isAllStar &&
    side === 'HOME' &&
    live.userControlsSide === 'HOME' &&
    live.homeRuns < live.awayRuns &&
    (live.homeManagerInfo?.fanSentiment ?? 60) < 30
  );
}

/**
 * Counts runners currently on base inherited by an incoming reliever without
 * ever altering any existing runner's `responsiblePitcherId`. Pre-first-pitch
 * extra-inning ghost runners (`isGhostRunner && !responsiblePitcherId`) belong
 * to the pitcher who begins that half-inning and are not counted as inherited.
 */
function countInheritedRunnersOnSwitch(
  next: LiveGameState,
  fieldingSide: 'AWAY' | 'HOME',
  departingPitcherId: string | undefined,
  incomingPitcherId: string,
): number {
  const isCurrentlyFielding =
    (fieldingSide === 'HOME' && next.isTop) ||
    (fieldingSide === 'AWAY' && !next.isTop);
  if (!isCurrentlyFielding) return 0;

  let inherited = 0;
  for (const r of next.bases) {
    if (!r) continue;
    if (r.isGhostRunner && !r.responsiblePitcherId) {
      continue;
    }
    // Backward-compatible guard for mid-game saves predating responsiblePitcherId
    if (r.responsiblePitcherId === undefined && departingPitcherId) {
      r.responsiblePitcherId = departingPitcherId;
    }
    if (
      r.responsiblePitcherId &&
      r.responsiblePitcherId !== incomingPitcherId
    ) {
      inherited += 1;
    }
  }
  return inherited;
}

export function makePitchingChange(
  live: LiveGameState,
  side: 'AWAY' | 'HOME',
  relieverId: string,
): LiveGameState {
  if (live.isComplete) return live;
  const next = cloneLive(live);
  const pen = side === 'HOME' ? next.homeBullpen : next.awayBullpen;
  const existingLines =
    side === 'HOME' ? next.homePitchLines : next.awayPitchLines;
  if (existingLines.some((l) => l.playerId === relieverId)) return live;
  const opt = pen.find(
    (p) =>
      p.playerId === relieverId &&
      !p.used &&
      !(p.injuredDays && p.injuredDays > 0),
  );
  if (!opt) return live;

  opt.used = true;
  const startingBpStam = next.isAllStar ? 100 : (opt.bullpenStamina ?? 100);
  const pitchBudget = computePitchBudget(startingBpStam, false, next.isAllStar);
  const initFatigue = next.isAllStar
    ? {fatiguePct: 0, fatigueStatus: 'Fresh' as FatigueStatus}
    : relieverStaminaToLiveFatigue(startingBpStam);
  const fieldingLead =
    side === 'HOME'
      ? next.homeRuns - next.awayRuns
      : next.awayRuns - next.homeRuns;
  const lines = side === 'HOME' ? next.homePitchLines : next.awayPitchLines;
  const departing = lines[lines.length - 1];
  const inheritedCount = countInheritedRunnersOnSwitch(
    next,
    side,
    departing?.playerId,
    opt.playerId,
  );
  const enteredInSaveSituation =
    next.inning >= 7 && fieldingLead >= 1 && fieldingLead <= 3;
  const newPitcher: LivePitcherLine = {
    playerId: opt.playerId,
    name: opt.name,
    shortName: shortName(opt.name),
    age: opt.age,
    ethnicity: opt.ethnicity,
    jerseyNumber: opt.jerseyNumber,
    portraitSeed: opt.portraitSeed,
    role: opt.role,
    teamCode: opt.teamCode,
    throws: opt.throws,
    velocity: opt.velocity,
    control: typeof opt.control === 'number' ? opt.control : opt.velocity,
    movement: getPitcherMovement(opt),
    stamina: opt.stamina,
    defense: opt.defense,
    overall: opt.overall,
    isStarter: false,
    outs: 0,
    h: 0,
    r: 0,
    er: 0,
    bb: 0,
    so: 0,
    hr: 0,
    abAllowed: 0,
    battersFaced: 0,
    pitchesThrown: 0,
    strikes: 0,
    balls: 0,
    pitchBudget,
    fatiguePct: initFatigue.fatiguePct,
    fatigueStatus: initFatigue.fatigueStatus,
    decision: '',
    enteredInSaveSituation,
    blownSave: false,
    qualityStart: false,
    inheritedRunners: inheritedCount,
    inheritedRunnersScored: 0,
    e: 0,
    seasonEra: opt.seasonEra,
    seasonEr: opt.seasonEr,
    seasonOuts: opt.seasonOuts,
    startingBullpenStamina: startingBpStam,
    consecutiveDaysPitched: opt.consecutiveDaysPitched ?? 0,
    inningRunsAllowed: 0,
    inningBaserunnersAllowed: 0,
    ...(opt.milestoneWatch ? {milestoneWatch: opt.milestoneWatch} : {}),
  };

  lines.push(newPitcher);
  if (side === 'HOME') next.homePitcherFacedCounts = {};
  else next.awayPitcherFacedCounts = {};

  const teamCode = side === 'HOME' ? next.homeTeam.code : next.awayTeam.code;
  const departingName = departing?.shortName ?? 'pitcher';
  const departingPitches = departing?.pitchesThrown ?? 0;
  const desc = pickBroadcastVariant(
    [
      `Pitching Change (${teamCode}): ${newPitcher.name} (${newPitcher.role}, ${newPitcher.throws}HP) relieves ${departingName} (${departingPitches}P).`,
      `Call to the bullpen (${teamCode}): ${newPitcher.name} (${newPitcher.role}, ${newPitcher.throws}HP) takes the mound for ${departingName} (${departingPitches}P).`,
      `New arm for ${teamCode}: ${newPitcher.name} (${newPitcher.role}, ${newPitcher.throws}HP) jogs in to replace ${departingName} after ${departingPitches} pitches.`,
      `${teamCode} goes to the pen: ${newPitcher.name} (${newPitcher.role}, ${newPitcher.throws}HP) takes over for ${departingName} (${departingPitches}P).`,
      `Bullpen move (${teamCode}): ${departingName}'s day is done at ${departingPitches}P as ${newPitcher.name} (${newPitcher.role}, ${newPitcher.throws}HP) enters.`,
    ],
    'pbp_pitching_change_manual',
  );
  const booManager = shouldBooHomeManagerPitchingChange(next, side);
  const mgrName = next.homeManagerInfo?.name ?? 'the Manager';
  const crowdReactionTag = booManager
    ? `[Brief home-crowd boos greet Manager ${mgrName} during the pitching change]`
    : undefined;

  next.playCounter += 1;
  next.playLog.push({
    id: next.playCounter,
    inning: next.inning,
    isTop: next.isTop,
    outsAfter: next.outs,
    batterName: '—',
    pitcherName: newPitcher.shortName,
    resultCode: 'SUB',
    description: desc,
    pitchesInPa: 0,
    pitcherTotalPitches: 0,
    runsScored: 0,
    awayScoreAfter: next.awayRuns,
    homeScoreAfter: next.homeRuns,
    isScoringPlay: false,
    crowdReaction: booManager ? 'boo_light' : undefined,
    crowdReactionTag,
  });
  next.lastBannerText = crowdReactionTag
    ? `Bullpen Call: ${newPitcher.name} enters for ${teamCode} ${crowdReactionTag}`
    : `Bullpen Call: ${newPitcher.name} enters for ${teamCode}`;
  next.lastBannerTone = booManager ? 'crimson' : 'gold';
  return next;
}

// ============================================================================
// INTERNAL SINGLE-PLAY SIMULATION STEP
// ============================================================================

function finalizeLiveDecisions(next: LiveGameState): void {
  next.isComplete = true;
  if (next.awayRuns === next.homeRuns) {
    next.homeRuns += 1;
    if (next.homeInnings.length < next.awayInnings.length) {
      next.homeInnings.push(1);
    } else {
      next.homeInnings[next.homeInnings.length - 1] += 1;
    }
    const ap = next.awayPitchLines[next.awayPitchLines.length - 1];
    if (ap) {
      ap.r += 1;
      ap.er += 1;
      syncLiveLineDisplayRates(undefined, ap);
    }
    next.isWalkOff = true;
  }

  const homeWon = next.homeRuns > next.awayRuns;
  const winSide: 'AWAY' | 'HOME' = homeWon ? 'HOME' : 'AWAY';
  const loseSide: 'AWAY' | 'HOME' = homeWon ? 'AWAY' : 'HOME';
  const winLines = homeWon ? next.homePitchLines : next.awayPitchLines;
  const loseLines = homeWon ? next.awayPitchLines : next.homePitchLines;

  let winIdx =
    next.winningPitcherIdx && next.winningPitcherIdx.side === winSide
      ? next.winningPitcherIdx.idx
      : 0;
  if (
    !next.isAllStar &&
    winIdx === 0 &&
    winLines[0] &&
    winLines[0].outs < 15 &&
    winLines.length > 1
  ) {
    winIdx = 1;
  }
  const winPitcher = winLines[winIdx] ?? winLines[0];
  if (winPitcher) winPitcher.decision = 'W';

  const loseIdx =
    next.losingPitcherIdx && next.losingPitcherIdx.side === loseSide
      ? next.losingPitcherIdx.idx
      : loseLines.length - 1;
  const losePitcher = loseLines[loseIdx] ?? loseLines[loseLines.length - 1];
  if (losePitcher) losePitcher.decision = 'L';

  if (next.awayPitchLines[0]) {
    next.awayPitchLines[0].qualityStart =
      next.awayPitchLines[0].outs >= 18 && next.awayPitchLines[0].er <= 3;
  }
  if (next.homePitchLines[0]) {
    next.homePitchLines[0].qualityStart =
      next.homePitchLines[0].outs >= 18 && next.homePitchLines[0].er <= 3;
  }

  const lastWinPitcher = winLines[winLines.length - 1];
  const margin = Math.abs(next.homeRuns - next.awayRuns);
  let savePitcher: LivePitcherLine | undefined;
  if (
    lastWinPitcher &&
    lastWinPitcher !== winPitcher &&
    !lastWinPitcher.blownSave &&
    (margin <= 3 || lastWinPitcher.outs >= 9)
  ) {
    lastWinPitcher.decision = 'SV';
    savePitcher = lastWinPitcher;
  }

  // Check end-of-game pitching decision milestones (W and SV ONLY — regular season, feature-gated)
  let endGameMilestoneEvent: PlayMilestoneEvent | undefined;
  const endGameMilestoneNotes: string[] = [];
  if (
    ENABLE_CAREER_MILESTONE_STORIES &&
    !next.isAllStar &&
    !next.isPostseason
  ) {
    const checkDecisionMilestone = (
      pitcher: LivePitcherLine | undefined,
      stat: 'W' | 'SV',
    ) => {
      if (!pitcher?.milestoneWatch?.items?.length) return;
      const base = pitcher.milestoneWatch.baseline[stat];
      if (typeof base !== 'number' || !Number.isFinite(base)) return;
      for (const item of pitcher.milestoneWatch.items) {
        if (item.stat !== stat) continue;
        const mKey = `${pitcher.playerId}_${item.key}`;
        if (
          base < item.mark &&
          base + 1 >= item.mark &&
          !(next.celebratedMilestoneKeys ?? []).includes(mKey)
        ) {
          (next.celebratedMilestoneKeys ??= []).push(mKey);
          const suffix = buildMilestonePlaySuffix(stat, item.mark);
          const roleNoun = stat === 'W' ? 'win' : 'save';
          endGameMilestoneNotes.push(
            `${pitcher.name} secures the ${roleNoun} ${suffix}`,
          );
          if (!endGameMilestoneEvent) {
            endGameMilestoneEvent = {
              key: item.key,
              playerId: pitcher.playerId,
              playerName: pitcher.name,
              stat,
              mark: item.mark,
              label: item.label,
            };
          }
        }
      }
    };
    checkDecisionMilestone(winPitcher, 'W');
    checkDecisionMilestone(savePitcher, 'SV');

    if (endGameMilestoneNotes.length > 0 && next.playLog.length > 0) {
      const lastEntry = next.playLog[next.playLog.length - 1];
      lastEntry.description = `${lastEntry.description} ${endGameMilestoneNotes.join(' ')}`;
      if (endGameMilestoneEvent && !lastEntry.milestoneEvent) {
        lastEntry.milestoneEvent = endGameMilestoneEvent;
      }
    }
  }

  const winner = homeWon ? next.homeTeam : next.awayTeam;
  const loser = homeWon ? next.awayTeam : next.homeTeam;
  const wScore = homeWon ? next.homeRuns : next.awayRuns;
  const lScore = homeWon ? next.awayRuns : next.homeRuns;
  next.lastBannerText = `FINAL: ${winner.code} ${wScore}, ${loser.code} ${lScore}${next.isWalkOff ? ' (Walk-Off!)' : ''}${endGameMilestoneEvent ? ` · ${endGameMilestoneEvent.playerName}: ${endGameMilestoneEvent.label}!` : ''}`;
  next.lastBannerTone = endGameMilestoneEvent ? 'gold' : 'emerald';
  next.playerOfTheGame = selectPlayerOfTheGameFromLiveGame(next) ?? undefined;
}

function maybeAiPitchingChange(
  next: LiveGameState,
  fieldingSide: 'AWAY' | 'HOME',
  forceIfExhausted: boolean,
): void {
  const userManagesSide =
    next.userControlsSide === fieldingSide || next.userControlsSide === 'BOTH';

  const lines =
    fieldingSide === 'HOME' ? next.homePitchLines : next.awayPitchLines;
  const current = lines[lines.length - 1];
  if (!current) return;

  const isStarter = lines.length === 1;
  const fieldingLead =
    fieldingSide === 'HOME'
      ? next.homeRuns - next.awayRuns
      : next.awayRuns - next.homeRuns;

  // Keep manual bullpen control in the user's hands during live Game Day
  // (only auto-manage CPU clubs or when user clicks Finish, unless extreme 135P safety cap)
  if (userManagesSide && !forceIfExhausted) {
    if (current.pitchesThrown < 135) return;
  }

  const fieldStaff = computeStaffModifiersFromGrades(
    fieldingSide === 'HOME' ? next.homeStaffGrades : next.awayStaffGrades,
  );
  const mgrGrade =
    (fieldingSide === 'HOME'
      ? next.homeStaffGrades?.manager
      : next.awayStaffGrades?.manager) ?? 50;
  const hasRisp = Boolean(next.bases[1] || next.bases[2]);
  const runnersOnBase =
    (next.bases[0] ? 1 : 0) +
    (next.bases[1] ? 1 : 0) +
    (next.bases[2] ? 1 : 0);

  const hookDecision = evaluateAiPitchingHook({
    isStarter,
    isAllStar: next.isAllStar,
    inning: next.inning,
    leadMargin: fieldingLead,
    outsRecorded: current.outs,
    pitchesThrown: current.pitchesThrown,
    pitchBudget: current.pitchBudget,
    runsAllowed: current.r,
    earnedRunsAllowed: current.er,
    inningRunsAllowed: current.inningRunsAllowed ?? 0,
    inningBaserunnersAllowed: current.inningBaserunnersAllowed ?? 0,
    startingBullpenStamina: current.startingBullpenStamina ?? 100,
    hasRisp,
    runnersOnBase,
    battersFaced: current.battersFaced,
    managerGrade: mgrGrade,
    starterHookScale: fieldStaff.starterHookScale,
  });

  const pen = fieldingSide === 'HOME' ? next.homeBullpen : next.awayBullpen;
  const usedPitcherIds = new Set<string>();
  for (const l of lines) usedPitcherIds.add(l.playerId);
  for (const opt of pen) {
    if (opt.used) usedPitcherIds.add(opt.playerId);
  }

  const candidates = pen.map((opt) => ({
    id: opt.playerId,
    role: opt.role,
    overall: opt.overall,
    throws: opt.throws,
    bullpenStamina: next.isAllStar ? 100 : (opt.bullpenStamina ?? 100),
    consecutiveDaysPitched: next.isAllStar
      ? 0
      : (opt.consecutiveDaysPitched ?? 0),
    restDays: opt.restDays,
    used: Boolean(opt.used) || usedPitcherIds.has(opt.playerId),
    injured: Boolean(opt.injuredDays && opt.injuredDays > 0),
    optRef: opt,
  }));

  const closerHandoff =
    !next.isAllStar &&
    shouldBringInCloserForSave(candidates, {
      isStarter,
      currentPitcherRole: current.role,
      currentOutsRecorded: current.outs,
      inning: next.inning,
      leadMargin: fieldingLead,
      usedPitcherIds,
    });

  if (!hookDecision.shouldPull && !closerHandoff) return;

  // Inspect next 3 due-up batters (wrapping 0–8) for platoon matchup & lefty-specialist priority
  const battingLines =
    fieldingSide === 'HOME' ? next.awayBatLines : next.homeBatLines;
  const curBatIdx =
    fieldingSide === 'HOME' ? next.awayBatIdx : next.homeBatIdx;
  const upcomingBatters: Array<Pick<Player, 'bats'>> = [];
  if (battingLines.length > 0) {
    for (let k = 0; k < Math.min(3, battingLines.length); k++) {
      const dueLine = battingLines[(curBatIdx + k) % battingLines.length];
      if (dueLine) upcomingBatters.push({bats: dueLine.bats});
    }
  }
  const currentBatter =
    battingLines.length > 0
      ? battingLines[curBatIdx % battingLines.length]
      : undefined;
  const isMidInning =
    next.outs > 0 || Boolean(next.bases[0] || next.bases[1] || next.bases[2]);
  const leverage = computeLeverageIndex({
    inning: next.inning,
    leadMargin: fieldingLead,
    outs: next.outs,
    runnersOn: runnersOnBase,
  });

  // Unified top-down freshness + leverage IQ + platoon matchup selection: matches background simulation 100%
  const smartChosen = selectNextRelieverTopDown(candidates, {
    inning: next.inning,
    leadMargin: fieldingLead,
    outs: next.outs,
    runnersOn: runnersOnBase,
    leverage,
    managerIq: fieldStaff.highLeverageBullpenIq,
    batterBats: currentBatter?.bats,
    usedPitcherIds,
    upcomingBatters,
    isMidInning,
  });
  const pick = smartChosen?.optRef;
  if (!pick) return;

  pick.used = true;
  const startingBpStam = next.isAllStar ? 100 : (pick.bullpenStamina ?? 100);
  const pitchBudget = computePitchBudget(startingBpStam, false, next.isAllStar);
  const initFatigue = next.isAllStar
    ? {fatiguePct: 0, fatigueStatus: 'Fresh' as FatigueStatus}
    : relieverStaminaToLiveFatigue(startingBpStam);
  const inheritedCount = countInheritedRunnersOnSwitch(
    next,
    fieldingSide,
    current.playerId,
    pick.playerId,
  );
  const enteredInSaveSituation =
    next.inning >= 7 && fieldingLead >= 1 && fieldingLead <= 3;
  const newPitcher: LivePitcherLine = {
    playerId: pick.playerId,
    name: pick.name,
    shortName: shortName(pick.name),
    age: pick.age,
    ethnicity: pick.ethnicity,
    jerseyNumber: pick.jerseyNumber,
    portraitSeed: pick.portraitSeed,
    role: pick.role,
    teamCode: pick.teamCode,
    throws: pick.throws,
    velocity: pick.velocity,
    control: typeof pick.control === 'number' ? pick.control : pick.velocity,
    movement: getPitcherMovement(pick),
    stamina: pick.stamina,
    defense: pick.defense,
    overall: pick.overall,
    isStarter: false,
    outs: 0,
    h: 0,
    r: 0,
    er: 0,
    bb: 0,
    so: 0,
    hr: 0,
    abAllowed: 0,
    battersFaced: 0,
    pitchesThrown: 0,
    strikes: 0,
    balls: 0,
    pitchBudget,
    fatiguePct: initFatigue.fatiguePct,
    fatigueStatus: initFatigue.fatigueStatus,
    decision: '',
    enteredInSaveSituation,
    blownSave: false,
    qualityStart: false,
    inheritedRunners: inheritedCount,
    inheritedRunnersScored: 0,
    e: 0,
    seasonEra: pick.seasonEra,
    seasonEr: pick.seasonEr,
    seasonOuts: pick.seasonOuts,
    startingBullpenStamina: startingBpStam,
    consecutiveDaysPitched: pick.consecutiveDaysPitched ?? 0,
    inningRunsAllowed: 0,
    inningBaserunnersAllowed: 0,
    ...(pick.milestoneWatch ? {milestoneWatch: pick.milestoneWatch} : {}),
  };
  lines.push(newPitcher);
  if (fieldingSide === 'HOME') next.homePitcherFacedCounts = {};
  else next.awayPitcherFacedCounts = {};

  const teamCode =
    fieldingSide === 'HOME' ? next.homeTeam.code : next.awayTeam.code;
  const booManager = shouldBooHomeManagerPitchingChange(next, fieldingSide);
  const mgrName = next.homeManagerInfo?.name ?? 'the Manager';
  next.playCounter += 1;
  next.playLog.push({
    id: next.playCounter,
    inning: next.inning,
    isTop: next.isTop,
    outsAfter: next.outs,
    batterName: '—',
    pitcherName: newPitcher.shortName,
    resultCode: 'SUB',
    description: pickBroadcastVariant(
      [
        `Pitching Change (${teamCode}): ${newPitcher.name} (${newPitcher.role}, ${newPitcher.throws}HP) replaces ${current.shortName} (${current.pitchesThrown}P).`,
        `${teamCode} signals to the bullpen: ${newPitcher.name} (${newPitcher.role}, ${newPitcher.throws}HP) takes over for ${current.shortName} (${current.pitchesThrown}P).`,
        `Fresh arm on the hill (${teamCode}): ${newPitcher.name} (${newPitcher.role}, ${newPitcher.throws}HP) relieves ${current.shortName} after ${current.pitchesThrown} pitches.`,
        `Manager makes the walk (${teamCode}): ${current.shortName} exits at ${current.pitchesThrown}P and ${newPitcher.name} (${newPitcher.role}, ${newPitcher.throws}HP) comes in.`,
        `Bullpen call for ${teamCode}: ${newPitcher.name} (${newPitcher.role}, ${newPitcher.throws}HP) enters in place of ${current.shortName} (${current.pitchesThrown}P).`,
      ],
      'pbp_pitching_change_ai',
    ),
    pitchesInPa: 0,
    pitcherTotalPitches: 0,
    runsScored: 0,
    awayScoreAfter: next.awayRuns,
    homeScoreAfter: next.homeRuns,
    isScoringPlay: false,
    crowdReaction: booManager ? 'boo_light' : undefined,
    crowdReactionTag: booManager
      ? `[Brief home-crowd boos greet Manager ${mgrName} during the pitching change]`
      : undefined,
  });
}

function advanceHalfInning(next: LiveGameState): void {
  next.outs = 0;
  next.inningErrorOuts = 0;
  next.bases = [null, null, null];

  // Reset per-inning meltdown trackers on active pitchers at every half-inning transition
  const activeHomeP = next.homePitchLines[next.homePitchLines.length - 1];
  if (activeHomeP) {
    activeHomeP.inningRunsAllowed = 0;
    activeHomeP.inningBaserunnersAllowed = 0;
  }
  const activeAwayP = next.awayPitchLines[next.awayPitchLines.length - 1];
  if (activeAwayP) {
    activeAwayP.inningRunsAllowed = 0;
    activeAwayP.inningBaserunnersAllowed = 0;
  }

  if (next.isTop) {
    // Check if home team already leads entering Bottom of 9th+
    if (next.inning >= 9 && next.homeRuns > next.awayRuns) {
      next.homeInnings.push(-1); // 'X'
      finalizeLiveDecisions(next);
      return;
    }
    next.isTop = false;
    next.homeInnings.push(0);
  } else {
    // End of full inning: check if game is over (>= 9th and not tied)
    if (next.inning >= 9 && next.awayRuns !== next.homeRuns) {
      finalizeLiveDecisions(next);
      return;
    }
    if (next.inning >= 18) {
      finalizeLiveDecisions(next);
      return;
    }
    next.inning += 1;
    next.isTop = true;
    next.awayInnings.push(0);
  }

  // Extra innings (10+): automatic runner on 2nd base in Regular Season / All-Star
  if (next.inning >= 10 && !next.isPostseason) {
    const batLines = next.isTop ? next.awayBatLines : next.homeBatLines;
    const curIdx = next.isTop ? next.awayBatIdx : next.homeBatIdx;
    const prevIdx = (curIdx - 1 + batLines.length) % batLines.length;
    const rLine = batLines[prevIdx];
    if (rLine) {
      next.bases = [
        null,
        {
          playerId: rLine.playerId,
          name: rLine.name,
          shortName: rLine.shortName,
          speed: rLine.speed,
          lineIndex: prevIdx,
          responsiblePitcherId: null,
          reachedOnError: true,
          isGhostRunner: true,
        },
        null,
      ];
    }
  }
}

const LIVE_POS_DEF_WEIGHTS: Record<Exclude<FieldPosition, 'DH'>, number> = {
  C: 1.35,
  SS: 1.45,
  CF: 1.3,
  '2B': 1.15,
  '3B': 1.05,
  RF: 0.92,
  LF: 0.85,
  '1B': 0.78,
};

function updateLiveDefenseSnapshotForSub(
  snapshot: LiveTeamDefenseSnapshot | undefined,
  outgoingPlayerId: string,
  incoming: LiveBenchPlayer,
  explicitFieldPos?: Exclude<FieldPosition, 'DH'>,
): void {
  if (!snapshot?.fielders) return;
  let targetPos: FieldPosition | null = explicitFieldPos ?? null;
  if (!targetPos) {
    for (const pos of Object.keys(snapshot.fielders) as FieldPosition[]) {
      if (snapshot.fielders[pos]?.playerId === outgoingPlayerId) {
        targetPos = pos;
        break;
      }
    }
  }
  if (!targetPos) return;

  const pseudoPlayer = {
    id: incoming.playerId,
    position: incoming.position,
    role: 'BENCH',
    defense: incoming.defense,
  } as Player;
  const fit = evaluateDefensiveFit(pseudoPlayer, targetPos);
  const parts = incoming.name.trim().split(/\s+/);
  const lastName = parts.length > 1 ? parts[parts.length - 1] : incoming.name;

  snapshot.fielders[targetPos] = {
    position: targetPos,
    playerId: incoming.playerId,
    name: incoming.name,
    shortName: incoming.shortName,
    lastName,
    naturalPosition: incoming.position,
    baseDefense: fit.baseDefense,
    effectiveDefense: fit.effectiveDefense,
    penaltyPct: fit.penaltyPct,
    errorRatePenalty: fit.errorRatePenalty,
    status: fit.status,
  };

  // Recompute live effective team defense, BABIP modifier & error rate immediately
  let weightSum = 0;
  let defSum = 0;
  let errPen = 0;
  let penalizedCount = 0;
  for (const pos of ACTIVE_FIELD_POSITIONS) {
    const f = snapshot.fielders[pos];
    if (!f) continue;
    const w = LIVE_POS_DEF_WEIGHTS[pos];
    defSum += f.effectiveDefense * w;
    weightSum += w;
    errPen += f.errorRatePenalty;
    if (f.status !== 'natural') penalizedCount++;
  }
  const teamDef = Math.round(
    clampVal(weightSum > 0 ? defSum / weightSum : 68, 15, 99),
  );
  const defDelta = teamDef - 68;
  snapshot.teamEffectiveDefense = teamDef;
  snapshot.babipModifier = clampVal(
    defDelta >= 0 ? -defDelta * 0.00075 : -defDelta * 0.0009,
    -0.022,
    0.032,
  );
  const ratingErrAdj = -((teamDef - 65) / 35) * 0.007;
  snapshot.errorRateTotal = clampVal(
    BASELINE_ERROR_RATE + ratingErrAdj + errPen,
    0.007,
    0.22,
  );
  snapshot.penalizedCount = penalizedCount;
}

function maybeAiLateGameBenchSubs(
  next: LiveGameState,
  battingSide: 'AWAY' | 'HOME',
  fieldingSide: 'AWAY' | 'HOME',
): void {
  if (next.isAllStar) return;

  const isCpuSide = (side: 'AWAY' | 'HOME') =>
    next.userControlsSide !== side && next.userControlsSide !== 'BOTH';

  const applyLiveSub = (
    side: 'AWAY' | 'HOME',
    slotIndex: number,
    incoming: LiveBenchPlayer,
    explicitPos?: Exclude<FieldPosition, 'DH'>,
  ): LiveBatterLine | null => {
    const lines = side === 'HOME' ? next.homeBatLines : next.awayBatLines;
    const exited =
      side === 'HOME'
        ? (next.homeExitedBatters ??= [])
        : (next.awayExitedBatters ??= []);
    const outgoing = lines[slotIndex];
    if (!outgoing) return null;

    incoming.used = true;
    if (!exited.some((x) => x.playerId === outgoing.playerId)) {
      exited.push(outgoing);
    }
    lines[slotIndex] = benchToLiveBatter(incoming);

    const defSnap = side === 'HOME' ? next.homeDefense : next.awayDefense;
    updateLiveDefenseSnapshotForSub(
      defSnap,
      outgoing.playerId,
      incoming,
      explicitPos,
    );
    return outgoing;
  };

  // 1. Defensive Replacement (8th or 9th inning, start of half-inning, CPU protecting 1-3 run lead)
  if (
    next.outs === 0 &&
    next.inning >= 8 &&
    next.inning <= 9 &&
    isCpuSide(fieldingSide)
  ) {
    const lastDefSubInn =
      fieldingSide === 'HOME'
        ? (next.homeDefSubInning ?? -1)
        : (next.awayDefSubInning ?? -1);
    const fieldingLead =
      fieldingSide === 'HOME'
        ? next.homeRuns - next.awayRuns
        : next.awayRuns - next.homeRuns;
    const defSnap =
      fieldingSide === 'HOME' ? next.homeDefense : next.awayDefense;
    const bench =
      (fieldingSide === 'HOME' ? next.homeBench : next.awayBench) ?? [];
    const availBench = bench.filter((b) => !b.used);

    if (
      lastDefSubInn !== next.inning &&
      fieldingLead >= 1 &&
      fieldingLead <= 3 &&
      defSnap?.fielders &&
      availBench.length > 0
    ) {
      const fBatLines =
        fieldingSide === 'HOME' ? next.homeBatLines : next.awayBatLines;
      const activeIds = new Set(fBatLines.map((l) => l.playerId));
      const activeFielders = ACTIVE_FIELD_POSITIONS.map((pos) => {
        const f = defSnap.fielders[pos];
        if (!f || !activeIds.has(f.playerId)) return null;
        return {
          fieldPos: pos,
          playerId: f.playerId,
          name: f.name,
          effectiveDefense: f.effectiveDefense,
        };
      }).filter((x): x is NonNullable<typeof x> => x !== null);

      const defMove = evaluateCpuDefensiveReplacement({
        inning: next.inning,
        fieldingLead,
        activeFielders,
        availableBench: availBench.map((b) => ({
          playerId: b.playerId,
          name: b.name,
          position: b.position,
          defense: b.defense,
        })),
      });

      if (defMove) {
        const outIdx = fBatLines.findIndex(
          (l) => l.playerId === defMove.outgoingPlayerId,
        );
        const incoming = availBench.find(
          (b) => b.playerId === defMove.incomingPlayerId,
        );
        if (outIdx >= 0 && incoming) {
          applyLiveSub(fieldingSide, outIdx, incoming, defMove.fieldPos);
          if (fieldingSide === 'HOME') next.homeDefSubInning = next.inning;
          else next.awayDefSubInning = next.inning;

          const teamCode =
            fieldingSide === 'HOME' ? next.homeTeam.code : next.awayTeam.code;
          const desc = `Defensive Replacement (${teamCode}): ${defMove.incomingName} enters at ${defMove.fieldPos} (DEF ${defMove.incomingDef}) for ${defMove.outgoingName} (DEF ${defMove.outgoingDef}) to protect the late lead!`;
          next.playCounter += 1;
          next.playLog.push({
            id: next.playCounter,
            inning: next.inning,
            isTop: next.isTop,
            outsAfter: next.outs,
            batterName: '—',
            pitcherName: `Def. Sub · ${teamCode}`,
            resultCode: 'SUB',
            description: pickBroadcastVariant(
              [
                desc,
                `Glove upgrade for ${teamCode}: ${defMove.incomingName} (DEF ${defMove.incomingDef}) takes over at ${defMove.fieldPos} for ${defMove.outgoingName} (DEF ${defMove.outgoingDef}) with a late lead to protect.`,
                `Late-inning defense (${teamCode}): ${defMove.incomingName} checks in at ${defMove.fieldPos} (DEF ${defMove.incomingDef}), replacing ${defMove.outgoingName} (DEF ${defMove.outgoingDef}).`,
                `Shored up in the field (${teamCode}): ${defMove.incomingName} (DEF ${defMove.incomingDef}) subs in at ${defMove.fieldPos} for ${defMove.outgoingName} (DEF ${defMove.outgoingDef}).`,
                `Defensive sub (${teamCode}): ${defMove.outgoingName} (DEF ${defMove.outgoingDef}) heads to the dugout as ${defMove.incomingName} (DEF ${defMove.incomingDef}) locks down ${defMove.fieldPos}.`,
              ],
              'pbp_defensive_replacement',
            ),
            pitchesInPa: 0,
            pitcherTotalPitches: 0,
            runsScored: 0,
            awayScoreAfter: next.awayRuns,
            homeScoreAfter: next.homeRuns,
            isScoringPlay: false,
          });
          next.lastBannerText = desc;
          next.lastBannerTone = 'gold';
        }
      }
    }
  }

  // 2. Blowout Youth At-Bats (8th/9th inning, score diff >= 6, CPU batting club)
  if (
    next.outs === 0 &&
    next.inning >= 8 &&
    Math.abs(next.awayRuns - next.homeRuns) >= 6 &&
    isCpuSide(battingSide)
  ) {
    const alreadySubbed =
      battingSide === 'HOME'
        ? Boolean(next.homeBlowoutSubbed)
        : Boolean(next.awayBlowoutSubbed);
    const bench =
      (battingSide === 'HOME' ? next.homeBench : next.awayBench) ?? [];
    const availBench = bench.filter((b) => !b.used);
    if (!alreadySubbed && availBench.length > 0) {
      const bLines =
        battingSide === 'HOME' ? next.homeBatLines : next.awayBatLines;
      const youthMove = evaluateCpuBlowoutYouthSub({
        inning: next.inning,
        scoreDiffAbs: Math.abs(next.awayRuns - next.homeRuns),
        activeStarters: bLines.map((l, idx) => ({
          lineIndex: idx,
          playerId: l.playerId,
          name: l.name,
          position: l.position,
          age: l.age,
          stamina: l.stamina ?? 100,
        })),
        availableBench: availBench.map((b) => ({
          playerId: b.playerId,
          name: b.name,
          position: b.position,
          age: b.age,
          contact: b.contact,
          power: b.power,
          speed: b.speed,
          defense: b.defense,
          stamina: b.stamina,
          overall: b.overall,
          potential: b.potential,
          seasonAb: b.seasonAb,
          seasonAvg: b.seasonAvgNum,
        })),
      });
      if (youthMove) {
        const incoming = availBench.find(
          (b) => b.playerId === youthMove.incomingBench.playerId,
        );
        if (incoming) {
          applyLiveSub(battingSide, youthMove.lineIndex, incoming);
          if (battingSide === 'HOME') next.homeBlowoutSubbed = true;
          else next.awayBlowoutSubbed = true;

          const teamCode =
            battingSide === 'HOME' ? next.homeTeam.code : next.awayTeam.code;
          const desc = pickBroadcastVariant(
            [
              `Late-Inning Youth Sub (${teamCode}): ${incoming.name} (Age ${incoming.age}) replaces ${youthMove.outgoingName} for late-game development at-bats!`,
              `Getting the kid a look (${teamCode}): ${incoming.name} (Age ${incoming.age}) checks in for ${youthMove.outgoingName} in the late innings.`,
              `Youth movement (${teamCode}): ${youthMove.outgoingName} gets an early breather as ${incoming.name} (Age ${incoming.age}) enters for late reps.`,
              `Late-game substitution (${teamCode}): ${incoming.name} (Age ${incoming.age}) takes over for ${youthMove.outgoingName} to log big-league at-bats.`,
              `Fresh legs off the bench (${teamCode}): ${incoming.name} (Age ${incoming.age}) subs in for ${youthMove.outgoingName} down the stretch.`,
            ],
            'pbp_youth_sub',
          );
          next.playCounter += 1;
          next.playLog.push({
            id: next.playCounter,
            inning: next.inning,
            isTop: next.isTop,
            outsAfter: next.outs,
            batterName: incoming.shortName,
            pitcherName: `Youth Sub · ${teamCode}`,
            resultCode: 'SUB',
            description: desc,
            pitchesInPa: 0,
            pitcherTotalPitches: 0,
            runsScored: 0,
            awayScoreAfter: next.awayRuns,
            homeScoreAfter: next.homeRuns,
            isScoringPlay: false,
          });
        }
      }
    }
  }

  // 3. Late-Game CPU Offense: Pinch-Runner BEFORE Pinch-Hitter (CPU batting club ONLY!)
  if (next.inning >= 7 && isCpuSide(battingSide)) {
    const bench =
      (battingSide === 'HOME' ? next.homeBench : next.awayBench) ?? [];
    const batRuns = battingSide === 'HOME' ? next.homeRuns : next.awayRuns;
    const fldRuns = battingSide === 'HOME' ? next.awayRuns : next.homeRuns;
    const runnersOn =
      (next.bases[0] ? 1 : 0) +
      (next.bases[1] ? 1 : 0) +
      (next.bases[2] ? 1 : 0);

    let cachedBatManagerIq: number | undefined;
    let cachedLeverage: number | undefined;
    const getBatManagerIq = () => {
      if (cachedBatManagerIq === undefined) {
        cachedBatManagerIq = computeStaffModifiersFromGrades(
          battingSide === 'HOME' ? next.homeStaffGrades : next.awayStaffGrades,
        ).highLeverageBullpenIq;
      }
      return cachedBatManagerIq;
    };
    const getPaLeverage = () => {
      if (cachedLeverage === undefined) {
        cachedLeverage = computeLeverageIndex({
          inning: next.inning,
          leadMargin: fldRuns - batRuns,
          outs: next.outs,
          runnersOn,
        });
      }
      return cachedLeverage;
    };

    const batDefSnap =
      battingSide === 'HOME' ? next.homeDefense : next.awayDefense;
    const findLiveFieldPos = (playerId: string): FieldPosition | undefined => {
      if (!batDefSnap?.fielders) return undefined;
      for (const pos of Object.keys(batDefSnap.fielders) as FieldPosition[]) {
        if (batDefSnap.fielders[pos]?.playerId === playerId) return pos;
      }
      return undefined;
    };

    const toLiveBatterProfile = (bl: LiveBatterLine) => ({
      playerId: bl.playerId,
      name: bl.name,
      position: bl.position,
      defensivePosition: findLiveFieldPos(bl.playerId),
      bats: bl.bats,
      age: bl.age,
      contact: bl.contact,
      power: bl.power,
      speed: bl.speed,
      defense: bl.defense ?? 60,
      stamina: bl.stamina ?? 100,
      overall: bl.overall ?? 65,
      potential: bl.overall ?? 65,
      seasonAb: bl.seasonAb ?? 0,
      seasonAvg: bl.seasonAvgNum ?? 0.25,
    });

    const toLiveBenchProfile = (b: LiveBenchPlayer) => ({
      playerId: b.playerId,
      name: b.name,
      position: b.position,
      bats: b.bats,
      age: b.age,
      contact: b.contact,
      power: b.power,
      speed: b.speed,
      defense: b.defense,
      stamina: b.stamina,
      overall: b.overall,
      potential: b.potential,
      seasonAb: b.seasonAb,
      seasonAvg: b.seasonAvgNum,
    });

    const bLines =
      battingSide === 'HOME' ? next.homeBatLines : next.awayBatLines;

    // 3A. Late-Game CPU Pinch-Runner (8th+ inning, 0-1 outs, tied or down 1, max 1/game)
    const alreadyPinchRan =
      battingSide === 'HOME'
        ? Boolean(next.homePinchRan)
        : Boolean(next.awayPinchRan);
    const usedCountBeforePr = bench.filter((b) => b.used).length;
    if (
      next.inning >= 8 &&
      next.outs <= 1 &&
      (batRuns === fldRuns || fldRuns - batRuns === 1) &&
      usedCountBeforePr < 3 &&
      !alreadyPinchRan &&
      (next.bases[0] || next.bases[1])
    ) {
      const availBenchPr = bench.filter((b) => !b.used);
      if (availBenchPr.length > 0) {
        const r1Line = next.bases[0]
          ? bLines.find((l) => l.playerId === next.bases[0]!.playerId)
          : undefined;
        const r2Line = next.bases[1]
          ? bLines.find((l) => l.playerId === next.bases[1]!.playerId)
          : undefined;

        const prPick = evaluateCpuPinchRunDecision({
          inning: next.inning,
          battingRuns: batRuns,
          fieldingRuns: fldRuns,
          outs: next.outs,
          runnerOnFirst: r1Line ? toLiveBatterProfile(r1Line) : null,
          runnerOnSecond: r2Line ? toLiveBatterProfile(r2Line) : null,
          availableBench: availBenchPr.map(toLiveBenchProfile),
          alreadySubbedCount: usedCountBeforePr,
          alreadyPinchRan,
          managerIq: getBatManagerIq(),
          leverage: getPaLeverage(),
        });

        if (prPick) {
          const runnerObj = next.bases[prPick.baseIndex];
          const incoming = availBenchPr.find(
            (b) => b.playerId === prPick.runner.playerId,
          );
          if (runnerObj && incoming) {
            const runnerSlotIdx = bLines.findIndex(
              (l) => l.playerId === runnerObj.playerId,
            );
            if (runnerSlotIdx >= 0) {
              const outgoing = applyLiveSub(
                battingSide,
                runnerSlotIdx,
                incoming,
              );
              if (outgoing) {
                const newLine = bLines[runnerSlotIdx];
                // Preserve responsiblePitcherId, reachedOnError, and isGhostRunner unchanged
                next.bases[prPick.baseIndex] = {
                  ...runnerObj,
                  playerId: newLine.playerId,
                  name: newLine.name,
                  shortName: newLine.shortName,
                  speed: newLine.speed,
                  lineIndex: runnerSlotIdx,
                };
                if (battingSide === 'HOME') next.homePinchRan = true;
                else next.awayPinchRan = true;

                const teamCode =
                  battingSide === 'HOME'
                    ? next.homeTeam.code
                    : next.awayTeam.code;
                const baseLabel = prPick.baseIndex === 1 ? '2nd' : '1st';
                const desc = `${incoming.name} enters to pinch-run for ${outgoing.name} at ${baseLabel} base!`;
                next.playCounter += 1;
                next.playLog.push({
                  id: next.playCounter,
                  inning: next.inning,
                  isTop: next.isTop,
                  outsAfter: next.outs,
                  batterName: incoming.shortName,
                  pitcherName: `Pinch-Runner · ${teamCode}`,
                  resultCode: 'SUB',
                  description: pickBroadcastVariant(
                    [
                      desc,
                      `Speed on the basepaths! ${incoming.name} (SPD ${incoming.speed}) checks in to pinch-run for ${outgoing.name} at ${baseLabel} base.`,
                      `Manager goes for fresh legs — ${incoming.name} replaces ${outgoing.name} as the pinch-runner on ${baseLabel}!`,
                      `Pinch-runner alert (${teamCode}): ${outgoing.name} heads to the dugout as ${incoming.name} (SPD ${incoming.speed}) takes over at ${baseLabel} base.`,
                    ],
                    'pbp_pinch_runner',
                  ),
                  pitchesInPa: 0,
                  pitcherTotalPitches: 0,
                  runsScored: 0,
                  awayScoreAfter: next.awayRuns,
                  homeScoreAfter: next.homeRuns,
                  isScoringPlay: false,
                });
                next.lastBannerText = desc;
                next.lastBannerTone = 'gold';
              }
            }
          }
        }
      }
    }

    // 3B. Late-Game CPU Pinch-Hitter (7th+ inning, close game <= 2 runs)
    const usedCountForPh = bench.filter((b) => b.used).length;
    if (
      Math.abs(batRuns - fldRuns) <= 2 &&
      usedCountForPh < 3 &&
      (runnersOn > 0 || batRuns <= fldRuns)
    ) {
      const availBench = bench.filter((b) => !b.used);
      if (availBench.length > 0) {
        const bIdx = battingSide === 'HOME' ? next.homeBatIdx : next.awayBatIdx;
        const slotIdx = bIdx % bLines.length;
        const curBatter = bLines[slotIdx];
        const fieldingPitchLines =
          fieldingSide === 'HOME' ? next.homePitchLines : next.awayPitchLines;
        const activePitcher = fieldingPitchLines[fieldingPitchLines.length - 1];
        const activePitcherOverall = activePitcher
          ? (activePitcher.overall ??
            Math.round((activePitcher.velocity + activePitcher.control) / 2))
          : undefined;

        const phPick = evaluateCpuPinchHitDecision({
          inning: next.inning,
          battingRuns: batRuns,
          fieldingRuns: fldRuns,
          runnersOnBase: runnersOn > 0,
          currentBatter: toLiveBatterProfile(curBatter),
          availableBench: availBench.map(toLiveBenchProfile),
          alreadySubbedCount: usedCountForPh,
          activePitcher: activePitcher ? {throws: activePitcher.throws} : null,
          managerIq: getBatManagerIq(),
          leverage: getPaLeverage(),
          outs: next.outs,
          activePitcherOverall,
        });

        if (phPick) {
          const incoming = availBench.find(
            (b) => b.playerId === phPick.playerId,
          );
          if (incoming) {
            const outgoing = applyLiveSub(battingSide, slotIdx, incoming);
            if (outgoing) {
              const teamCode =
                battingSide === 'HOME'
                  ? next.homeTeam.code
                  : next.awayTeam.code;
              const desc = `${incoming.name} steps in to pinch-hit for ${outgoing.name}!`;
              next.playCounter += 1;
              next.playLog.push({
                id: next.playCounter,
                inning: next.inning,
                isTop: next.isTop,
                outsAfter: next.outs,
                batterName: incoming.shortName,
                pitcherName: `Pinch-Hitter · ${teamCode}`,
                resultCode: 'SUB',
                description: pickBroadcastVariant(
                  [
                    desc,
                    `Pinch-hitter announced: ${incoming.name} grabs a bat and comes to the plate for ${outgoing.name}!`,
                    `Off the bench! ${incoming.name} digs into the box to pinch-hit for ${outgoing.name}.`,
                    `Manager goes to the bench — ${incoming.name} pinch-hits for ${outgoing.name}!`,
                    `Big spot off the pine: ${incoming.name} replaces ${outgoing.name} at the plate.`,
                  ],
                  'pbp_pinch_hitter',
                ),
                pitchesInPa: 0,
                pitcherTotalPitches: 0,
                runsScored: 0,
                awayScoreAfter: next.awayRuns,
                homeScoreAfter: next.homeRuns,
                isScoringPlay: false,
              });
              next.lastBannerText = desc;
              next.lastBannerTone = 'gold';
            }
          }
        }
      }
    }
  }
}

function stepSinglePlayMut(
  next: LiveGameState,
  assistOn: boolean,
  autoManageUserPen: boolean,
): void {
  if (next.isComplete) return;

  const isTop = next.isTop;
  const battingSide: 'AWAY' | 'HOME' = isTop ? 'AWAY' : 'HOME';
  const fieldingSide: 'AWAY' | 'HOME' = isTop ? 'HOME' : 'AWAY';

  // Check if AI (or finishing mode) wants a pitching change or late-game CPU bench sub before the PA
  maybeAiPitchingChange(next, fieldingSide, autoManageUserPen);
  maybeAiLateGameBenchSubs(next, battingSide, fieldingSide);

  const batLines = isTop ? next.awayBatLines : next.homeBatLines;
  const exitedBatters =
    (isTop ? next.awayExitedBatters : next.homeExitedBatters) ?? [];
  const pitchLines = isTop ? next.homePitchLines : next.awayPitchLines;
  const oppPitchLines = isTop ? next.awayPitchLines : next.homePitchLines;
  const pitcherLine = pitchLines[pitchLines.length - 1];
  const batIdx = isTop ? next.awayBatIdx : next.homeBatIdx;
  const batterLine = batLines[batIdx % batLines.length];

  const labelPrefix = `${isTop ? 'T' : 'B'}${next.inning}`;

  // Assign any pre-first-pitch extra-inning ghost runner to the pitcher starting the half-inning
  for (const r of next.bases) {
    if (r && r.isGhostRunner && !r.responsiblePitcherId) {
      r.responsiblePitcherId = pitcherLine.playerId;
    }
  }

  const prevHomeScore = next.homeRuns;
  const prevAwayScore = next.awayRuns;
  const playInning = next.inning;
  const batterHadMonsterBefore = isBatterHavingMonsterGame(batterLine);
  const pitcherHadBlownSaveBefore = Boolean(pitcherLine.blownSave);

  const recordRun = (runner: LiveRunner, playEarned: boolean) => {
    const prevFieldingLead =
      fieldingSide === 'HOME'
        ? next.homeRuns - next.awayRuns
        : next.awayRuns - next.homeRuns;
    const scorerLine =
      batLines.find((b) => b.playerId === runner.playerId) ??
      exitedBatters.find((b) => b.playerId === runner.playerId) ??
      batLines[runner.lineIndex];
    if (scorerLine) scorerLine.r += 1;

    // Attribute R and ER strictly to the pitcher responsible for putting this runner on base
    const foundRespIdx = runner.responsiblePitcherId
      ? pitchLines.findIndex(
          (pl) => pl.playerId === runner.responsiblePitcherId,
        )
      : -1;
    const resolvedRespIdx =
      foundRespIdx >= 0 ? foundRespIdx : pitchLines.length - 1;
    const responsiblePitcher = pitchLines[resolvedRespIdx] ?? pitcherLine;
    const isInherited = responsiblePitcher.playerId !== pitcherLine.playerId;
    const inningErrOuts = next.inningErrorOuts ?? 0;
    const isEarned =
      playEarned &&
      !runner.reachedOnError &&
      !runner.isGhostRunner &&
      next.outs + inningErrOuts < 3;

    responsiblePitcher.r += 1;
    responsiblePitcher.inningRunsAllowed =
      (responsiblePitcher.inningRunsAllowed ?? 0) + 1;
    if (isEarned) {
      responsiblePitcher.er += 1;
    }
    if (isInherited) {
      pitcherLine.inheritedRunnersScored =
        (pitcherLine.inheritedRunnersScored ?? 0) + 1;
    }
    syncLiveLineDisplayRates(undefined, responsiblePitcher);

    if (isTop) {
      next.awayRuns += 1;
      next.awayInnings[next.awayInnings.length - 1] += 1;
    } else {
      next.homeRuns += 1;
      next.homeInnings[next.homeInnings.length - 1] += 1;
    }
    const nextFieldingLead =
      fieldingSide === 'HOME'
        ? next.homeRuns - next.awayRuns
        : next.awayRuns - next.homeRuns;
    if (
      pitcherLine.enteredInSaveSituation &&
      !pitcherLine.blownSave &&
      prevFieldingLead > 0 &&
      nextFieldingLead <= 0
    ) {
      pitcherLine.blownSave = true;
    }
    const newLead: 'AWAY' | 'HOME' | 'TIE' =
      next.awayRuns > next.homeRuns
        ? 'AWAY'
        : next.homeRuns > next.awayRuns
          ? 'HOME'
          : 'TIE';
    if (newLead === 'TIE') {
      next.winningPitcherIdx = null;
      next.losingPitcherIdx = null;
    } else if (newLead !== next.leadTeam) {
      // Official Baseball Rule 9.17(d): pitcher responsible for the go-ahead run takes the Loss
      next.losingPitcherIdx = {side: fieldingSide, idx: resolvedRespIdx};
      next.winningPitcherIdx = {
        side: battingSide,
        idx: Math.max(0, oppPitchLines.length - 1),
      };
    }
    next.leadTeam = newLead;
  };

  const toRunner = (
    b: LiveBatterLine,
    idx: number,
    reachedOnError = false,
  ): LiveRunner => ({
    playerId: b.playerId,
    name: b.name,
    shortName: b.shortName,
    speed: b.speed,
    lineIndex: idx,
    responsiblePitcherId: pitcherLine.playerId,
    reachedOnError,
  });

  // Official Baseball Rule 9.16(g): on a fielder's choice retiring a lead runner,
  // transfer the put-out runner's responsible pitcher & earned status to the batter-runner
  const transferResponsibilityOnFc = (
    batterRunner: LiveRunner,
    putOutRunner: LiveRunner,
  ): LiveRunner => ({
    ...batterRunner,
    responsiblePitcherId:
      putOutRunner.responsiblePitcherId ?? pitcherLine.playerId,
    reachedOnError: Boolean(putOutRunner.reachedOnError),
    isGhostRunner: Boolean(putOutRunner.isGhostRunner),
  });

  // Occasional Stolen Base event (separate crisp play in live mode!)
  if (next.bases[0] && !next.bases[1] && next.bases[0].speed >= 54) {
    const runner = next.bases[0];
    const sbAttemptProb =
      runner.speed >= 66
        ? (runner.speed - 55) / 225
        : (runner.speed - 48) / 520;
    if (Math.random() < sbAttemptProb) {
      const liveFieldDef =
        fieldingSide === 'HOME' ? next.homeDefense : next.awayDefense;
      const catcherDef = liveFieldDef?.fielders?.C?.effectiveDefense ?? 60;
      const catcherMod = ((catcherDef - 62) / 40) * 0.06;
      const successProb = clampVal(
        0.56 + (runner.speed - 50) * 0.0068 - catcherMod,
        0.45,
        0.9,
      );
      const pitchBump = 1;
      pitcherLine.pitchesThrown += pitchBump;
      pitcherLine.balls += 1;
      const fm =
        !pitcherLine.isStarter && !next.isAllStar
          ? relieverStaminaToLiveFatigue(
              computeInGameRelieverEffectiveStamina(
                pitcherLine.startingBullpenStamina ?? 100,
                pitcherLine.pitchesThrown,
              ),
            )
          : computeFatigueMetrics(
              pitcherLine.pitchesThrown,
              pitcherLine.pitchBudget,
            );
      pitcherLine.fatiguePct = fm.fatiguePct;
      pitcherLine.fatigueStatus = fm.fatigueStatus;

      next.playCounter += 1;
      if (Math.random() < successProb) {
        const rLine = batLines[runner.lineIndex];
        if (rLine) rLine.sb += 1;
        next.bases = [null, cloneRunner(runner), cloneRunner(next.bases[2])];
        const hz = generateHitZone('SB', `SB 2B · ${runner.shortName}`);
        next.lastHitZone = hz;
        next.lastBannerText = `${runner.name} steals 2nd base!`;
        next.lastBannerTone = 'emerald';
        next.playLog.push({
          id: next.playCounter,
          inning: next.inning,
          isTop,
          outsAfter: next.outs,
          batterName: batterLine.shortName,
          pitcherName: pitcherLine.shortName,
          resultCode: 'SB',
          description: pickBroadcastVariant(
            [
              `${runner.name} steals 2nd base cleanly (SPD ${runner.speed}).`,
              `There he goes! ${runner.name} gets a great jump and swipes 2nd base easily (SPD ${runner.speed}).`,
              `Safe at second! ${runner.name} beats the throw with a smooth slide for the stolen base (SPD ${runner.speed}).`,
              `${runner.name} flashes the wheels (SPD ${runner.speed}) and steals 2nd base without a play.`,
              `${runner.name} takes off on the pitch and cruises into 2nd with a stolen base (SPD ${runner.speed}).`,
            ],
            'pbp_stolen_base',
          ),
          pitchesInPa: pitchBump,
          pitcherTotalPitches: pitcherLine.pitchesThrown,
          runsScored: 0,
          awayScoreAfter: next.awayRuns,
          homeScoreAfter: next.homeRuns,
          isScoringPlay: false,
          hitZone: hz,
        });
        return;
      } else {
        const rLine = batLines[runner.lineIndex];
        if (rLine) rLine.cs += 1;
        next.bases = [
          null,
          cloneRunner(next.bases[1]),
          cloneRunner(next.bases[2]),
        ];
        next.outs += 1;
        pitcherLine.outs += 1;
        syncLiveLineDisplayRates(undefined, pitcherLine);
        const hz = generateHitZone('CS', `Caught Stealing`);
        next.lastHitZone = hz;
        next.lastBannerText = `${runner.name} caught stealing 2nd!`;
        next.lastBannerTone = 'crimson';
        next.playLog.push({
          id: next.playCounter,
          inning: next.inning,
          isTop,
          outsAfter: next.outs,
          batterName: batterLine.shortName,
          pitcherName: pitcherLine.shortName,
          resultCode: 'CS',
          description: pickBroadcastVariant(
            [
              `${runner.name} caught stealing at 2nd base — out #${next.outs}.`,
              `Gunned down! ${runner.name} is thrown out trying to steal 2nd base for out #${next.outs}.`,
              `What a throw! The catcher nails ${runner.name} attempting to swipe 2nd — out #${next.outs}.`,
              `${runner.name} takes off for 2nd and is tagged out on a strong throw — out #${next.outs}.`,
              `No dice on the basepaths! ${runner.name} is caught stealing at 2nd base for out #${next.outs}.`,
            ],
            'pbp_caught_stealing',
          ),
          pitchesInPa: pitchBump,
          pitcherTotalPitches: pitcherLine.pitchesThrown,
          runsScored: 0,
          awayScoreAfter: next.awayRuns,
          homeScoreAfter: next.homeRuns,
          isScoringPlay: false,
          hitZone: hz,
        });
        if (next.outs >= 3) advanceHalfInning(next);
        return;
      }
    }
  }

  // Capture exact pre-PA snapshot (after any stolen-base/sub state) for Big Moment detection
  const prePaOuts = next.outs;
  const prePaBases: [boolean, boolean, boolean] = [
    Boolean(next.bases[0]),
    Boolean(next.bases[1]),
    Boolean(next.bases[2]),
  ];
  const prePaAwayRuns = next.awayRuns;
  const prePaHomeRuns = next.homeRuns;
  const prePaPitcherSo = pitcherLine.so;
  const prePaBatterHr = batterLine.hr;
  const prePaBatterH = batterLine.h;
  const prePaBatterRbi = batterLine.rbi;

  // Advance batting order for this PA
  const currentLineIndex = batIdx % batLines.length;
  if (isTop) next.awayBatIdx = (next.awayBatIdx + 1) % batLines.length;
  else next.homeBatIdx = (next.homeBatIdx + 1) % batLines.length;

  pitcherLine.battersFaced += 1;
  batterLine.pa += 1;

  const offenseEnv = getConfig('offenseEnvironment');
  const homeAdv = getConfig('homeFieldAdvantage');
  const fatigueMult = getConfig('fatigueImpact');
  const ttoEffect = getTtoEffectMultiplier();
  const effectivePark = next.isAllStar
    ? {hr: 1.0, babip: 1.0}
    : getEffectiveParkFactors(next.parkFactors, getParkEffectsMultiplier());

  // Multi-day carryover fatigue penalties for Tired/Gassed relievers AND short-rest starters (<65%)!
  const starterStartStam = pitcherLine.startingBullpenStamina ?? 100;
  const effectiveRelStam =
    !next.isAllStar && !pitcherLine.isStarter
      ? computeInGameRelieverEffectiveStamina(
          starterStartStam,
          pitcherLine.pitchesThrown,
        )
      : !next.isAllStar && pitcherLine.isStarter && starterStartStam < 65
        ? clampVal(starterStartStam - pitcherLine.pitchesThrown * 0.45, 0, 100)
        : 100;
  const relPenalties =
    !next.isAllStar && (!pitcherLine.isStarter || starterStartStam < 65)
      ? computeRelieverFatiguePenalties(effectiveRelStam)
      : null;

  const batStaff = computeStaffModifiersFromGrades(
    battingSide === 'HOME' ? next.homeStaffGrades : next.awayStaffGrades,
  );
  const fieldStaff = computeStaffModifiersFromGrades(
    fieldingSide === 'HOME' ? next.homeStaffGrades : next.awayStaffGrades,
  );
  const isClutchMoment =
    !next.isAllStar &&
    (next.inning >= 10 ||
      (next.inning >= 7 && Math.abs(next.awayRuns - next.homeRuns) <= 2));

  const userBatBoost =
    (assistOn && !next.isAllStar && next.userControlsSide === battingSide
      ? 0.045
      : 0) + (isClutchMoment ? batStaff.clutchWinEdge * 0.5 : 0);
  const userPitchBoost =
    (assistOn && !next.isAllStar && next.userControlsSide === fieldingSide
      ? 0.04
      : 0) + (isClutchMoment ? fieldStaff.clutchWinEdge * 0.5 : 0);

  const rawCtrl =
    typeof pitcherLine.control === 'number'
      ? pitcherLine.control
      : pitcherLine.velocity;
  const fieldDefense =
    fieldingSide === 'HOME' ? next.homeDefense : next.awayDefense;
  const facedCounts =
    fieldingSide === 'HOME'
      ? (next.homePitcherFacedCounts ??= {})
      : (next.awayPitcherFacedCounts ??= {});
  const timesFacedPitcher = facedCounts[batterLine.playerId] ?? 0;

  const paProbs = computeCalibratedPaProbs({
    batterContact: batterLine.contact,
    batterPower: batterLine.power,
    batterSpeed: batterLine.speed,
    batterBats: batterLine.bats,
    pitcherVelocity: pitcherLine.velocity,
    pitcherControl: rawCtrl,
    pitcherMovement: getPitcherMovement(pitcherLine),
    pitcherThrows: pitcherLine.throws,
    fieldDefBabipModifier: fieldDefense?.babipModifier ?? 0,
    offenseEnv,
    homeAdv,
    isHomeBatting: !isTop,
    fatigueMult,
    pitchesThrown: pitcherLine.pitchesThrown,
    pitchBudget: pitcherLine.pitchBudget,
    relieverPenalties: relPenalties,
    batterSituationalMod: userBatBoost,
    pitcherSituationalMod: userPitchBoost,
    hittingCoachAvgMod: batStaff.battingAvgMod,
    pitchingCoachEdge: fieldStaff.pitchingSimEdge,
    isExhibition: next.isAllStar,
    parkHrFactor: effectivePark.hr,
    parkBabipFactor: effectivePark.babip,
    timesFacedPitcher,
    ttoEffect,
    pitcherStaminaRating: pitcherLine.stamina,
  });

  const pSO = paProbs.kProb;
  const pBB = paProbs.bbProb;
  const pHBP = paProbs.hbpProb;
  const pHR = paProbs.hrProb;
  const pHitInPlay = paProbs.hitInPlayProb;
  const paPitchCtx: PaPitchContext = {
    batterId: batterLine.playerId,
    batterContact: batterLine.contact,
    batterPower: batterLine.power,
    batterSpeed: batterLine.speed,
    pitcherControl: paProbs.effectiveControl,
    bipPoolProb: paProbs.bipPoolProb,
    relieverTier: relPenalties?.tier,
  };

  const roll = Math.random();
  let runsOnPlay = 0;
  let resultCode: PlayResultCode = 'OUT';
  let batContactQuality: BatContactQuality | undefined;
  let description = '';
  let pitchDelta: PaPitchBreakdown = {
    pitches: 3,
    strikes: 2,
    balls: 1,
    isFirstPitch: false,
  };
  let hitZone: HitZone;
  let bannerTone: LiveGameState['lastBannerTone'] = 'neutral';
  let hrDistanceFt: number | undefined;
  let struckOutLooking = false;
  const scoredNames: string[] = [];

  if (roll < pSO) {
    resultCode = 'SO';
    pitchDelta = rollPaPitchBreakdown('SO', paPitchCtx);
    batterLine.ab += 1;
    batterLine.so += 1;
    pitcherLine.abAllowed = (pitcherLine.abAllowed ?? 0) + 1;
    pitcherLine.so += 1;
    pitcherLine.outs += 1;
    next.outs += 1;
    hitZone = generateHitZone('SO', `Strikeout (${pitchDelta.pitches}P)`);
    struckOutLooking = Math.random() >= 0.72;
    description = struckOutLooking
      ? pickBroadcastVariant(
          [
            `${batterLine.name} strikes out looking on ${pitchDelta.pitches} pitches.`,
            `Called strike three! ${batterLine.name} is caught looking after ${pitchDelta.pitches} pitches.`,
            `${batterLine.name} freezes on the corner and goes down looking (${pitchDelta.pitches}P).`,
            `Rung up! ${batterLine.name} takes strike three on pitch #${pitchDelta.pitches}.`,
            `${batterLine.name} watches strike three paint the edge on ${pitchDelta.pitches} pitches.`,
          ],
          'pbp_strikeout_looking',
        )
      : pickBroadcastVariant(
          [
            `${batterLine.name} strikes out swinging on ${pitchDelta.pitches} pitches.`,
            `${batterLine.name} comes up empty and fans on ${pitchDelta.pitches} pitches.`,
            `Swing and a miss! ${batterLine.name} goes down swinging after ${pitchDelta.pitches} pitches.`,
            `${batterLine.name} chases out of the zone and strikes out swinging (${pitchDelta.pitches}P).`,
            `${batterLine.name} whiffs on pitch #${pitchDelta.pitches} for the strikeout.`,
          ],
          'pbp_strikeout_swinging',
        );
    bannerTone = 'crimson';
  } else if (roll < pSO + pBB) {
    resultCode = 'BB';
    pitchDelta = rollPaPitchBreakdown('BB', paPitchCtx);
    batterLine.bb += 1;
    pitcherLine.bb += 1;
    pitcherLine.inningBaserunnersAllowed =
      (pitcherLine.inningBaserunnersAllowed ?? 0) + 1;
    hitZone = generateHitZone('BB', `Walk (${pitchDelta.pitches}P)`);
    const batterRunner = toRunner(batterLine, currentLineIndex);
    if (next.bases[0] && next.bases[1] && next.bases[2]) {
      scoredNames.push(next.bases[2].shortName);
      recordRun(next.bases[2], true);
      batterLine.rbi += 1;
      runsOnPlay += 1;
      next.bases = [
        batterRunner,
        cloneRunner(next.bases[0]),
        cloneRunner(next.bases[1]),
      ];
      description = pickBroadcastVariant(
        [
          `${batterLine.name} draws a bases-loaded walk on ${pitchDelta.pitches} pitches! ${scoredNames[0]} scores.`,
          `${batterLine.name} stays patient and works a ${pitchDelta.pitches}-pitch bases-loaded walk — ${scoredNames[0]} trots home!`,
          `Ball four! ${batterLine.name} earns a bases-loaded free pass (${pitchDelta.pitches}P), forcing ${scoredNames[0]} across the plate.`,
          `${batterLine.name} lays off ball four with the bags full! ${scoredNames[0]} scores on the ${pitchDelta.pitches}-pitch walk.`,
          `Great eye by ${batterLine.name} — draws a ${pitchDelta.pitches}-pitch bases-loaded walk as ${scoredNames[0]} comes in to score!`,
          `${batterLine.name} refuses to chase and takes a bases-loaded walk (${pitchDelta.pitches}P); ${scoredNames[0]} scores easily.`,
          `${batterLine.name} battles through ${pitchDelta.pitches} pitches for a bases-loaded walk — ${scoredNames[0]} scores!`,
          `Four balls with the bases juiced! ${batterLine.name} takes first on pitch #${pitchDelta.pitches} and ${scoredNames[0]} scores.`,
        ],
        'pbp_walk_bases_loaded',
      );
      if (next.scoringPlays.length < 18) {
        next.scoringPlays.push(
          `${labelPrefix}: ${batterLine.shortName} bases-loaded walk (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
        );
      }
      bannerTone = 'emerald';
    } else if (next.bases[0] && next.bases[1]) {
      next.bases = [
        batterRunner,
        cloneRunner(next.bases[0]),
        cloneRunner(next.bases[1]),
      ];
      description = pickBroadcastVariant(
        [
          `${batterLine.name} walks on ${pitchDelta.pitches} pitches — bases loaded!`,
          `${batterLine.name} works a patient ${pitchDelta.pitches}-pitch walk to load the bases!`,
          `Ball four! ${batterLine.name} draws a ${pitchDelta.pitches}-pitch free pass and packs the sacks!`,
          `${batterLine.name} lays off a tough pitch for a ${pitchDelta.pitches}-pitch walk — the bases are juiced!`,
          `Disciplined at-bat by ${batterLine.name} — takes ball four (${pitchDelta.pitches}P) to load the bases!`,
          `${batterLine.name} earns a ${pitchDelta.pitches}-pitch walk, loading the bases with traffic everywhere!`,
          `${batterLine.name} spits on ball four after ${pitchDelta.pitches} pitches — bases are now loaded!`,
        ],
        'pbp_walk_loads_bases',
      );
    } else if (next.bases[0]) {
      next.bases = [
        batterRunner,
        cloneRunner(next.bases[0]),
        cloneRunner(next.bases[2]),
      ];
      const forcedRunner = next.bases[1]?.shortName;
      description = pickBroadcastVariant(
        [
          `${batterLine.name} works a ${pitchDelta.pitches}-pitch walk, advancing ${forcedRunner} to 2nd.`,
          `${batterLine.name} draws a ${pitchDelta.pitches}-pitch free pass, pushing ${forcedRunner} up to 2nd.`,
          `Ball four! ${batterLine.name} takes first on ${pitchDelta.pitches} pitches and moves ${forcedRunner} into scoring position at 2nd.`,
          `${batterLine.name} lays off ball four (${pitchDelta.pitches}P), nudging ${forcedRunner} over to 2nd base.`,
          `Patient eye by ${batterLine.name} — earns a ${pitchDelta.pitches}-pitch walk, forcing ${forcedRunner} to 2nd.`,
          `${batterLine.name} refuses to bite and walks on ${pitchDelta.pitches} pitches; ${forcedRunner} trots to 2nd.`,
          `${batterLine.name} battles to a ${pitchDelta.pitches}-pitch walk, sliding ${forcedRunner} up to 2nd base.`,
        ],
        'pbp_walk_advance',
      );
    } else {
      next.bases = [
        batterRunner,
        cloneRunner(next.bases[1]),
        cloneRunner(next.bases[2]),
      ];
      description = pickBroadcastVariant(
        [
          `${batterLine.name} works a ${pitchDelta.pitches}-pitch walk to 1st.`,
          `${batterLine.name} draws a ${pitchDelta.pitches}-pitch free pass and trots to 1st.`,
          `Ball four! ${batterLine.name} shows a sharp eye on ${pitchDelta.pitches} pitches to reach 1st.`,
          `${batterLine.name} lays off a borderline pitch for a ${pitchDelta.pitches}-pitch walk.`,
          `Patient plate appearance by ${batterLine.name} — earns a ${pitchDelta.pitches}-pitch walk to 1st.`,
          `${batterLine.name} refuses to chase and takes first base on ${pitchDelta.pitches} pitches.`,
          `${batterLine.name} battles through ${pitchDelta.pitches} pitches to draw a clean walk.`,
          `${batterLine.name} spits on ball four (${pitchDelta.pitches}P) and jogs down to 1st.`,
        ],
        'pbp_walk',
      );
    }
  } else if (roll < pSO + pBB + pHBP) {
    resultCode = 'HBP';
    pitchDelta = rollPaPitchBreakdown('HBP', paPitchCtx);
    const isFirstPitch = pitchDelta.pitches === 1;
    const hbpPitchPhrase = isFirstPitch
      ? 'the very first pitch'
      : `pitch #${pitchDelta.pitches}`;
    const hbpPitchCap = isFirstPitch
      ? 'The very first pitch'
      : `Pitch #${pitchDelta.pitches}`;
    batterLine.hbp = (batterLine.hbp ?? 0) + 1;
    pitcherLine.inningBaserunnersAllowed =
      (pitcherLine.inningBaserunnersAllowed ?? 0) + 1;
    hitZone = generateHitZone(
      'HBP',
      isFirstPitch ? 'HBP (1P)' : `HBP (${pitchDelta.pitches}P)`,
    );
    const batterRunner = toRunner(batterLine, currentLineIndex);
    if (next.bases[0] && next.bases[1] && next.bases[2]) {
      scoredNames.push(next.bases[2].shortName);
      recordRun(next.bases[2], true);
      batterLine.rbi += 1;
      runsOnPlay += 1;
      next.bases = [
        batterRunner,
        cloneRunner(next.bases[0]),
        cloneRunner(next.bases[1]),
      ];
      description = pickBroadcastVariant(
        [
          `${batterLine.name} is clipped by ${hbpPitchPhrase} with the bases loaded — ${scoredNames[0]} scores (HBP)!`,
          `Ouch! ${batterLine.name} wears ${hbpPitchPhrase} with the sacks packed — ${scoredNames[0]} trots home (HBP)!`,
          `${batterLine.name} is plunked on ${hbpPitchPhrase} with the bases full, forcing ${scoredNames[0]} across (HBP)!`,
          `Way inside! ${hbpPitchCap} catches ${batterLine.name} with the bases loaded — ${scoredNames[0]} scores (HBP)!`,
          `${batterLine.name} takes one for the team on ${hbpPitchPhrase} with the bases juiced; ${scoredNames[0]} scores (HBP)!`,
          `That one gets away! ${batterLine.name} is grazed by ${hbpPitchPhrase} with the bags full — ${scoredNames[0]} comes home (HBP)!`,
          `${batterLine.name} is hit by ${hbpPitchPhrase} with nowhere to put him — ${scoredNames[0]} scores the painful way (HBP)!`,
        ],
        'pbp_hbp_bases_loaded',
      );
      if (next.scoringPlays.length < 18) {
        next.scoringPlays.push(
          `${labelPrefix}: ${batterLine.shortName} bases-loaded HBP (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
        );
      }
      bannerTone = 'emerald';
    } else if (next.bases[0] && next.bases[1]) {
      next.bases = [
        batterRunner,
        cloneRunner(next.bases[0]),
        cloneRunner(next.bases[1]),
      ];
      description = pickBroadcastVariant(
        [
          `${batterLine.name} is clipped by ${hbpPitchPhrase} — bases loaded (HBP).`,
          `Ouch! ${batterLine.name} wears ${hbpPitchPhrase} and jogs to 1st to load the bases (HBP).`,
          `${batterLine.name} is plunked on ${hbpPitchPhrase} — the bases are now packed (HBP).`,
          `${hbpPitchCap} runs inside and hits ${batterLine.name}, loading the bases (HBP).`,
          `${batterLine.name} takes ${hbpPitchPhrase} off the pad — bases juiced (HBP).`,
          `Too far inside! ${batterLine.name} is grazed by ${hbpPitchPhrase} to fill the bases (HBP).`,
          `${batterLine.name} can't get out of the way of ${hbpPitchPhrase} — bases loaded (HBP).`,
        ],
        'pbp_hbp_loads_bases',
      );
    } else if (next.bases[0]) {
      next.bases = [
        batterRunner,
        cloneRunner(next.bases[0]),
        cloneRunner(next.bases[2]),
      ];
      const forcedRunner = next.bases[1]?.shortName;
      description = pickBroadcastVariant(
        [
          `${batterLine.name} is clipped by ${hbpPitchPhrase} — heads to first, advancing ${forcedRunner} to 2nd (HBP).`,
          `Ouch! ${batterLine.name} wears ${hbpPitchPhrase}, pushing ${forcedRunner} up to 2nd (HBP).`,
          `${batterLine.name} is plunked on ${hbpPitchPhrase} and takes 1st as ${forcedRunner} moves to 2nd (HBP).`,
          `${hbpPitchCap} tails inside and catches ${batterLine.name}; ${forcedRunner} advances to 2nd (HBP).`,
          `${batterLine.name} takes one off the elbow on ${hbpPitchPhrase}, nudging ${forcedRunner} to 2nd (HBP).`,
          `Up and in! ${batterLine.name} is grazed by ${hbpPitchPhrase}, forcing ${forcedRunner} over to 2nd (HBP).`,
          `${batterLine.name} gets tagged by ${hbpPitchPhrase} and jogs to 1st while ${forcedRunner} slides up to 2nd (HBP).`,
        ],
        'pbp_hbp_advance',
      );
    } else {
      next.bases = [
        batterRunner,
        cloneRunner(next.bases[1]),
        cloneRunner(next.bases[2]),
      ];
      description = pickBroadcastVariant(
        [
          `${batterLine.name} is clipped by ${hbpPitchPhrase} — heads to first (HBP).`,
          `Ouch! ${batterLine.name} wears ${hbpPitchPhrase} and trots down to 1st (HBP).`,
          `${batterLine.name} is plunked on ${hbpPitchPhrase} and takes a free base (HBP).`,
          `${hbpPitchCap} runs way inside and hits ${batterLine.name} — heads to 1st (HBP).`,
          `${batterLine.name} takes ${hbpPitchPhrase} off the hip and jogs to first base (HBP).`,
          `That one got away! ${batterLine.name} is grazed by ${hbpPitchPhrase} and reaches 1st (HBP).`,
          `${batterLine.name} can't evade ${hbpPitchPhrase} — shakes it off and heads to 1st (HBP).`,
        ],
        'pbp_hbp',
      );
    }
  } else if (roll < pSO + pBB + pHBP + pHR) {
    resultCode = 'HR';
    batContactQuality = 'home_run';
    pitchDelta = rollPaPitchBreakdown('HR', paPitchCtx);
    const isFirstPitch = pitchDelta.pitches === 1;
    batterLine.ab += 1;
    batterLine.h += 1;
    batterLine.hr += 1;
    batterLine.tb = (batterLine.tb ?? 0) + 4;
    pitcherLine.abAllowed = (pitcherLine.abAllowed ?? 0) + 1;
    pitcherLine.h += 1;
    pitcherLine.hr += 1;
    pitcherLine.inningBaserunnersAllowed =
      (pitcherLine.inningBaserunnersAllowed ?? 0) + 1;
    if (isTop) next.awayHits += 1;
    else next.homeHits += 1;

    for (let idx = 2; idx >= 0; idx--) {
      if (next.bases[idx]) {
        scoredNames.push(next.bases[idx]!.shortName);
        recordRun(next.bases[idx]!, true);
        runsOnPlay += 1;
      }
    }
    recordRun(toRunner(batterLine, currentLineIndex), true);
    runsOnPlay += 1;
    batterLine.rbi += runsOnPlay;
    next.bases = [null, null, null];

    const hrTraj = generateHomeRunTrajectory(batterLine.power);
    hrDistanceFt = hrTraj.hrDistanceFt;
    const hrLabel =
      runsOnPlay === 4
        ? 'GRAND SLAM'
        : runsOnPlay === 1
          ? 'Solo Home Run'
          : `${runsOnPlay}-Run Home Run`;
    hitZone = {
      x: hrTraj.x,
      y: hrTraj.y,
      kind: 'homer',
      label: `${hrLabel} · ${hrDistanceFt} ft${isFirstPitch ? ' · 1P' : ''}`,
      sprayAngleDeg: hrTraj.sprayAngleDeg,
      distanceFt: hrDistanceFt,
      wallDistanceFt: hrTraj.wallDistanceFt,
    };
    const hrDepthWord =
      hrTraj.clearanceFt >= 48 || hrDistanceFt >= 450
        ? 'deep '
        : hrTraj.clearanceFt <= 15
          ? ''
          : 'deep ';
    if (runsOnPlay === 4) {
      const slamPitch = isFirstPitch ? ' on the very first pitch' : '';
      description = pickBroadcastVariant(
        [
          `GRAND SLAM! ${batterLine.name} unloads${slamPitch} — a ${hrDistanceFt}-ft ${hrLabel} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `${batterLine.name} clears the bases${slamPitch} with a towering ${hrDistanceFt}-ft ${hrLabel} into ${hrDepthWord}${hrTraj.fieldArea}!`,
          `No doubt about it! ${batterLine.name} crushes a ${hrDistanceFt}-ft ${hrLabel}${slamPitch} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `${batterLine.name} brings the house down${slamPitch} — ${hrDistanceFt}-ft ${hrLabel} launched to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `Bases loaded, four runs on one swing! ${batterLine.name} hammers a ${hrDistanceFt}-ft ${hrLabel}${slamPitch} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `${batterLine.name} sends a moonshot${slamPitch} to ${hrDepthWord}${hrTraj.fieldArea} — a ${hrDistanceFt}-ft ${hrLabel}!`,
          `Gone into the seats! ${batterLine.name} detonates a ${hrDistanceFt}-ft ${hrLabel}${slamPitch} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `Touch 'em all! ${batterLine.name} blasts a ${hrDistanceFt}-ft ${hrLabel}${slamPitch} out to ${hrDepthWord}${hrTraj.fieldArea}!`,
        ],
        'pbp_hr_grand_slam',
      );
    } else if (isFirstPitch) {
      description = pickBroadcastVariant(
        [
          `${batterLine.name} crushes the very first pitch ${hrDepthWord}to ${hrTraj.fieldArea} — ${hrLabel} (${hrDistanceFt} ft)!`,
          `${batterLine.name} jumps on the 0-0 pitch and blasts a towering ${hrDistanceFt}-ft ${hrLabel} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `${batterLine.name} ambushes the first pitch and launches a ${hrDistanceFt}-ft ${hrLabel} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `First-pitch hacking! ${batterLine.name} belts a ${hrDistanceFt}-ft ${hrLabel} into ${hrDepthWord}${hrTraj.fieldArea}!`,
          `${batterLine.name} doesn't wait a second — demolishes the 0-0 offering for a ${hrDistanceFt}-ft ${hrLabel} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `Ambush swing! ${batterLine.name} sends the first pitch ${hrDistanceFt} ft to ${hrDepthWord}${hrTraj.fieldArea} — ${hrLabel}!`,
          `${batterLine.name} sits dead red on 0-0 and clubs a ${hrDistanceFt}-ft ${hrLabel} out to ${hrDepthWord}${hrTraj.fieldArea}!`,
        ],
        'pbp_hr_first_pitch',
      );
    } else if (runsOnPlay === 1) {
      description = pickBroadcastVariant(
        [
          `${batterLine.name} blasts a ${hrDistanceFt}-ft ${hrLabel} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `Way back and gone! ${batterLine.name} launches a ${hrDistanceFt}-ft ${hrLabel} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `${batterLine.name} crushes a no-doubter to ${hrDepthWord}${hrTraj.fieldArea} — ${hrLabel} (${hrDistanceFt} ft)!`,
          `High fly ball to ${hrDepthWord}${hrTraj.fieldArea}... outta here! ${batterLine.name} connects for a ${hrDistanceFt}-ft ${hrLabel}!`,
          `${batterLine.name} squares it up and sends a ${hrDistanceFt}-ft ${hrLabel} into the ${hrDepthWord}${hrTraj.fieldArea} seats!`,
          `Goodbye, baseball! ${batterLine.name} hammers a ${hrDistanceFt}-ft ${hrLabel} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `${batterLine.name} barrels one up and drives a ${hrDistanceFt}-ft ${hrLabel} over the ${hrDepthWord}${hrTraj.fieldArea} wall!`,
          `Moonshot! ${batterLine.name} towers a ${hrDistanceFt}-ft ${hrLabel} into ${hrDepthWord}${hrTraj.fieldArea}!`,
        ],
        'pbp_hr_solo',
      );
    } else {
      description = pickBroadcastVariant(
        [
          `${batterLine.name} blasts a ${hrDistanceFt}-ft ${hrLabel} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `Big fly! ${batterLine.name} unloads a ${hrDistanceFt}-ft ${hrLabel} into ${hrDepthWord}${hrTraj.fieldArea}!`,
          `${batterLine.name} clears the bases with a towering ${hrDistanceFt}-ft ${hrLabel} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `Crushed! ${batterLine.name} hammers a ${hrDistanceFt}-ft ${hrLabel} out to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `${batterLine.name} turns on it and launches a ${hrDistanceFt}-ft ${hrLabel} over the ${hrDepthWord}${hrTraj.fieldArea} fence!`,
          `Gone in a hurry! ${batterLine.name} belts a ${hrDistanceFt}-ft ${hrLabel} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `${batterLine.name} puts a charge into this one — a ${hrDistanceFt}-ft ${hrLabel} to ${hrDepthWord}${hrTraj.fieldArea}!`,
          `Souvenir time! ${batterLine.name} clubs a ${hrDistanceFt}-ft ${hrLabel} into the ${hrDepthWord}${hrTraj.fieldArea} stands!`,
        ],
        'pbp_hr_multi',
      );
    }
    if (next.scoringPlays.length < 18) {
      next.scoringPlays.push(
        `${labelPrefix}: ${batterLine.shortName} ${hrLabel} (${hrDistanceFt} ft) (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
      );
    }
    bannerTone = 'gold';
  } else if (roll < pSO + pBB + pHBP + pHR + pHitInPlay) {
    pitchDelta = rollPaPitchBreakdown('HIT', paPitchCtx);
    const isFirstPitch = pitchDelta.pitches === 1;
    batterLine.ab += 1;
    batterLine.h += 1;
    pitcherLine.abAllowed = (pitcherLine.abAllowed ?? 0) + 1;
    pitcherLine.h += 1;
    pitcherLine.inningBaserunnersAllowed =
      (pitcherLine.inningBaserunnersAllowed ?? 0) + 1;
    if (isTop) next.awayHits += 1;
    else next.homeHits += 1;

    const batterRunner = toRunner(batterLine, currentLineIndex);
    const subRoll = Math.random();
    const p3B = clampVal(
      0.02 + paProbs.batterSpeedDelta * 0.022,
      0.005,
      0.06,
    );
    const p2B = clampVal(
      0.205 +
        paProbs.batterPowerDelta * 0.065 +
        paProbs.batterSpeedDelta * 0.025,
      0.11,
      0.32,
    );

    if (subRoll < p3B) {
      resultCode = '3B';
      batContactQuality = 'extra_base';
      batterLine.triples += 1;
      batterLine.tb = (batterLine.tb ?? 0) + 3;
      for (let idx = 2; idx >= 0; idx--) {
        if (next.bases[idx]) {
          scoredNames.push(next.bases[idx]!.shortName);
          recordRun(next.bases[idx]!, true);
          runsOnPlay += 1;
        }
      }
      batterLine.rbi += runsOnPlay;
      next.bases = [null, null, batterRunner];
      hitZone = generateHitZone(
        '3B',
        `Triple${runsOnPlay ? ` (${runsOnPlay} RBI)` : ''}${isFirstPitch ? ' · 1P' : ''}`,
      );
      const area = fieldAreaText(hitZone.x, hitZone.y);
      const scoreSuffix = scoredNames.length
        ? ` ${scoredNames.join(' & ')} score.`
        : '';
      description = isFirstPitch
        ? pickBroadcastVariant(
            [
              `${batterLine.name} jumps on the 0-0 offering and rips a triple into the ${area} gap!${scoreSuffix}`,
              `${batterLine.name} ambushes the first pitch and legs out a triple to ${area}!${scoreSuffix}`,
              `${batterLine.name} wastes no time — hammers the first pitch deep to ${area} and slides into 3rd with a triple!${scoreSuffix}`,
              `First-pitch ambush! ${batterLine.name} splits the ${area} gap and motors all the way to 3rd for a triple!${scoreSuffix}`,
              `${batterLine.name} attacks the 0-0 pitch, caroms it deep in ${area}, and flies around the bags for a triple!${scoreSuffix}`,
              `${batterLine.name} swings first-pitch and laces a scorching triple into the ${area} alley!${scoreSuffix}`,
            ],
            'pbp_triple_first_pitch',
          )
        : pickBroadcastVariant(
            [
              `${batterLine.name} legs out a triple into the ${area} gap!${scoreSuffix}`,
              `${batterLine.name} splits the outfield in ${area} and races into 3rd with a stand-up triple!${scoreSuffix}`,
              `${batterLine.name} rifles one deep into the ${area} alley and slides headfirst into 3rd for a triple!${scoreSuffix}`,
              `Off the wall in ${area}! ${batterLine.name} turns on the jets and motors into 3rd with a triple!${scoreSuffix}`,
              `${batterLine.name} drives a scorcher to ${area} — all the way to the track as ${batterLine.shortName} legs out a triple!${scoreSuffix}`,
              `${batterLine.name} ropes a liner past the diving fielder in ${area} and glides into 3rd with a triple!${scoreSuffix}`,
              `Extra bases! ${batterLine.name} rockets a ball into the ${area} corner and cruises into 3rd for a triple!${scoreSuffix}`,
              `${batterLine.name} barrels one deep to ${area} and flashes the wheels for a three-bagger!${scoreSuffix}`,
            ],
            'pbp_triple',
          );
      if (runsOnPlay > 0 && next.scoringPlays.length < 18) {
        next.scoringPlays.push(
          `${labelPrefix}: ${batterLine.shortName} ${runsOnPlay}-RBI triple (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
        );
      }
      bannerTone = 'emerald';
    } else if (subRoll < p3B + p2B) {
      resultCode = '2B';
      batContactQuality = 'extra_base';
      batterLine.doubles += 1;
      batterLine.tb = (batterLine.tb ?? 0) + 2;
      if (next.bases[2]) {
        scoredNames.push(next.bases[2].shortName);
        recordRun(next.bases[2], true);
        runsOnPlay += 1;
      }
      if (next.bases[1]) {
        scoredNames.push(next.bases[1].shortName);
        recordRun(next.bases[1], true);
        runsOnPlay += 1;
      }
      let newThird: LiveRunner | null = null;
      if (next.bases[0]) {
        if (next.bases[0].speed >= 74 || Math.random() < 0.4) {
          scoredNames.push(next.bases[0].shortName);
          recordRun(next.bases[0], true);
          runsOnPlay += 1;
        } else {
          newThird = next.bases[0];
        }
      }
      batterLine.rbi += runsOnPlay;
      next.bases = [null, batterRunner, cloneRunner(newThird)];
      hitZone = generateHitZone(
        '2B',
        `Double${runsOnPlay ? ` (${runsOnPlay} RBI)` : ''}${isFirstPitch ? ' · 1P' : ''}`,
      );
      const area = fieldAreaText(hitZone.x, hitZone.y);
      const runSuffix = `${scoredNames.length ? ` ${scoredNames.join(' & ')} score!` : ''}${newThird ? ` ${newThird.shortName} advances to 3rd.` : ''}`;
      description = isFirstPitch
        ? pickBroadcastVariant(
            [
              `${batterLine.name} ambushes the first pitch for a sharp double to ${area}!${runSuffix}`,
              `${batterLine.name} jumps on the 0-0 offering and rips a double into ${area}!${runSuffix}`,
              `${batterLine.name} swings at the first pitch and drills a double to ${area}!${runSuffix}`,
              `First-pitch swinging! ${batterLine.name} splits the ${area} gap for a booming double!${runSuffix}`,
              `${batterLine.name} jumps all over the 0-0 pitch and laces a two-bagger into ${area}!${runSuffix}`,
              `${batterLine.name} attacks the opening pitch and bangs a double off the wall in ${area}!${runSuffix}`,
            ],
            'pbp_double_first_pitch',
          )
        : pickBroadcastVariant(
            [
              `${batterLine.name} rips a double to ${area}.${runSuffix}`,
              `${batterLine.name} laces a sharp two-bagger into the ${area} gap!${runSuffix}`,
              `${batterLine.name} smokes a line drive to ${area} and cruises into 2nd with a double!${runSuffix}`,
              `${batterLine.name} drives one off the wall in ${area} for a stand-up double!${runSuffix}`,
              `${batterLine.name} splits the outfield in ${area} and pulls into 2nd with a crisp double.${runSuffix}`,
              `Squared up! ${batterLine.name} hammers a double into the ${area} alley!${runSuffix}`,
              `${batterLine.name} shoots a ringing double into ${area}.${runSuffix}`,
              `${batterLine.name} barrels a gapper to ${area} and slides safely into 2nd for a double!${runSuffix}`,
            ],
            'pbp_double',
          );
      if (runsOnPlay > 0 && next.scoringPlays.length < 18) {
        next.scoringPlays.push(
          `${labelPrefix}: ${batterLine.shortName} ${runsOnPlay > 1 ? `${runsOnPlay}-RBI ` : 'RBI '}double (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
        );
      }
      bannerTone = 'emerald';
    } else {
      resultCode = '1B';
      batContactQuality = 'solid';
      batterLine.singles += 1;
      batterLine.tb = (batterLine.tb ?? 0) + 1;
      if (next.bases[2]) {
        scoredNames.push(next.bases[2].shortName);
        recordRun(next.bases[2], true);
        runsOnPlay += 1;
      }
      let newThird: LiveRunner | null = null;
      if (next.bases[1]) {
        if (next.bases[1].speed >= 72 || Math.random() < 0.54) {
          scoredNames.push(next.bases[1].shortName);
          recordRun(next.bases[1], true);
          runsOnPlay += 1;
        } else {
          newThird = next.bases[1];
        }
      }
      const newSecond = cloneRunner(next.bases[0]);
      batterLine.rbi += runsOnPlay;
      next.bases = [batterRunner, newSecond, cloneRunner(newThird)];
      hitZone = generateHitZone(
        '1B',
        `Single${runsOnPlay ? ` (${runsOnPlay} RBI)` : ''}${isFirstPitch ? ' · 1P' : ''}`,
      );
      const area = fieldAreaText(hitZone.x, hitZone.y);
      const scoreSuffix = scoredNames.length
        ? ` ${scoredNames.join(' & ')} score!`
        : '';
      description = isFirstPitch
        ? pickBroadcastVariant(
            [
              `${batterLine.name} swings at the first pitch and lines a single to ${area}!${scoreSuffix}`,
              `${batterLine.name} jumps on the 0-0 offering and pokes a single into ${area}!${scoreSuffix}`,
              `${batterLine.name} ambushes the first pitch for a crisp single to ${area}!${scoreSuffix}`,
              `First-pitch knock! ${batterLine.name} punches a sharp grounder into ${area} for a single!${scoreSuffix}`,
              `${batterLine.name} wastes no time on 0-0, flaring a base hit into ${area}!${scoreSuffix}`,
              `${batterLine.name} jumps on the opening pitch and rockets a single into ${area}!${scoreSuffix}`,
            ],
            'pbp_single_first_pitch',
          )
        : pickBroadcastVariant(
            [
              `${batterLine.name} lines a single into ${area}.${scoreSuffix}`,
              `${batterLine.name} punches a sharp base hit through the infield into ${area}.${scoreSuffix}`,
              `${batterLine.name} flares a bloop single cleanly into shallow ${area}.${scoreSuffix}`,
              `${batterLine.name} ropes a crisp liner into ${area} for a base knock.${scoreSuffix}`,
              `${batterLine.name} chops a seeing-eye single into ${area}.${scoreSuffix}`,
              `${batterLine.name} strokes a clean base hit into ${area}.${scoreSuffix}`,
              `${batterLine.name} barrels a hard grounder into ${area} for a single.${scoreSuffix}`,
              `${batterLine.name} fights it off and drops a soft single into ${area}.${scoreSuffix}`,
            ],
            'pbp_single',
          );
      if (runsOnPlay > 0 && next.scoringPlays.length < 18) {
        next.scoringPlays.push(
          `${labelPrefix}: ${batterLine.shortName} ${runsOnPlay > 1 ? `${runsOnPlay}-RBI ` : 'RBI '}single (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
        );
      }
      bannerTone = 'emerald';
    }
  } else {
    pitchDelta = rollPaPitchBreakdown('OUT', paPitchCtx);
    const isFirstPitch = pitchDelta.pitches === 1;
    const fpTag = isFirstPitch ? ' · 1P' : '';
    const r1Before = next.bases[0];
    const r2Before = next.bases[1];
    const r3Before = next.bases[2];
    const batterRunner = toRunner(batterLine, currentLineIndex);

    // 1. Determine batted-ball trajectory class FIRST, then pick the EXACT valid fielder from defenseEngine
    const battedType = rollBattedBallOutType(
      Boolean(r3Before),
      next.outs,
      paProbs.pitcherMoveDelta,
    );
    const assignedFielder = resolveFielderFromLiveSnapshot(
      battedType,
      fieldDefense,
      {
        playerId: pitcherLine.playerId,
        name: pitcherLine.name,
        shortName: pitcherLine.shortName,
        role: pitcherLine.role === 'SP' || pitcherLine.role === 'RP' || pitcherLine.role === 'CL'
          ? pitcherLine.role
          : 'SP',
        defense: pitcherLine.defense,
      },
    );
    const fielderLabel = `${assignedFielder.shortName} (${assignedFielder.position})`;

    // 2. Evaluate defensive error at the EXACT assigned fielder's position
    const errThreshold = computeErrorChanceForFielder(
      assignedFielder,
      battedType,
    );
    if (Math.random() < errThreshold) {
      resultCode = 'ERR';
      batContactQuality = battedType === 'lineout' ? 'solid' : 'weak';
      batterLine.ab += 1;
      pitcherLine.abAllowed = (pitcherLine.abAllowed ?? 0) + 1;
      if (isTop) next.homeErrors += 1;
      else next.awayErrors += 1;
      // Credit individual fielding error to the exact defender involved on the active alignment
      if (assignedFielder.position === 'P') {
        pitcherLine.e = (pitcherLine.e ?? 0) + 1;
      } else {
        const fieldingBatLines = isTop ? next.homeBatLines : next.awayBatLines;
        const fieldingExited =
          (isTop ? next.homeExitedBatters : next.awayExitedBatters) ?? [];
        const matchedFielder =
          fieldingBatLines.find(
            (bl) => bl.playerId === assignedFielder.playerId,
          ) ??
          fieldingExited.find((bl) => bl.playerId === assignedFielder.playerId);
        if (matchedFielder) {
          matchedFielder.e = (matchedFielder.e ?? 0) + 1;
        } else {
          const dhPlayerId = fieldDefense?.fielders?.DH?.playerId;
          const nonDh = fieldingBatLines.filter(
            (bl) => bl.playerId !== dhPlayerId,
          );
          const pool = nonDh.length > 0 ? nonDh : fieldingBatLines;
          if (pool.length > 0) {
            const weights = pool.map((bl) => {
              const posW =
                bl.position === 'SS' ||
                bl.position === '3B' ||
                bl.position === '2B'
                  ? 1.5
                  : bl.position === '1B' || bl.position === 'C'
                    ? 1.1
                    : 0.75;
              const defWeak = Math.max(0.4, (95 - (bl.defense ?? 62)) / 30);
              return posW * defWeak;
            });
            const totalW = weights.reduce((a, b) => a + b, 0);
            let wr = Math.random() * totalW;
            let chosen = pool[0];
            for (let wi = 0; wi < pool.length; wi++) {
              wr -= weights[wi];
              if (wr <= 0) {
                chosen = pool[wi];
                break;
              }
            }
            chosen.e = (chosen.e ?? 0) + 1;
          }
        }
      }
      if (r3Before) {
        scoredNames.push(r3Before.shortName);
        recordRun(r3Before, false);
        runsOnPlay += 1;
      }
      next.inningErrorOuts = (next.inningErrorOuts ?? 0) + 1;
      next.bases = [
        {...batterRunner, reachedOnError: true},
        cloneRunner(r1Before),
        cloneRunner(r2Before),
      ];
      const isOop = assignedFielder.status !== 'natural';
      const errHitKind: HitZone['kind'] =
        battedType === 'groundout'
          ? 'grounder'
          : battedType === 'lineout'
            ? 'lineout'
            : 'fly';
      hitZone = buildFielderHitZone(
        assignedFielder.position,
        errHitKind,
        `${assignedFielder.position} Error${isOop ? ' (OOP)' : ''}${fpTag}`,
      );
      const oopTag = isOop
        ? ` (out of position — natural ${assignedFielder.naturalPosition})`
        : '';
      const errPlayNoun =
        battedType === 'groundout'
          ? 'fielding error'
          : battedType === 'lineout'
            ? 'line-drive error'
            : battedType === 'popup'
              ? 'dropped popup error'
              : 'dropped fly-ball error';
      const unearnedSuffix = scoredNames.length
        ? ` ${scoredNames[0]} scores unearned!`
        : '';
      description = isFirstPitch
        ? pickBroadcastVariant(
            [
              `${batterLine.name} swings at the first pitch and reaches on a ${errPlayNoun} by ${fielderLabel}${oopTag}!${unearnedSuffix}`,
              `First-pitch miscue! ${batterLine.name} puts the 0-0 offering in play and reaches on a ${errPlayNoun} by ${fielderLabel}${oopTag}!${unearnedSuffix}`,
              `${batterLine.name} jumps on the opening pitch, and ${fielderLabel}${oopTag} commits a ${errPlayNoun} to let him reach!${unearnedSuffix}`,
              `Trouble on 0-0! ${fielderLabel}${oopTag} can't handle ${batterLine.name}'s first-pitch ball in play — ${errPlayNoun}!${unearnedSuffix}`,
              `${batterLine.name} attacks the first pitch and gets a gift on a ${errPlayNoun} by ${fielderLabel}${oopTag}!${unearnedSuffix}`,
            ],
            'pbp_error_first_pitch',
          )
        : pickBroadcastVariant(
            [
              `${batterLine.name} reaches on a ${errPlayNoun} by ${fielderLabel}${oopTag}!${unearnedSuffix}`,
              `Defensive miscue! ${fielderLabel}${oopTag} commits a ${errPlayNoun}, allowing ${batterLine.name} to reach safely!${unearnedSuffix}`,
              `${fielderLabel}${oopTag} bobbles it — ${batterLine.name} hustles aboard on the ${errPlayNoun}!${unearnedSuffix}`,
              `Costly mistake in the field! ${batterLine.name} reaches first on a ${errPlayNoun} by ${fielderLabel}${oopTag}!${unearnedSuffix}`,
              `E on the board! ${batterLine.name} stays alive thanks to a ${errPlayNoun} by ${fielderLabel}${oopTag}!${unearnedSuffix}`,
            ],
            'pbp_error',
          );
      if (runsOnPlay > 0 && next.scoringPlays.length < 18) {
        next.scoringPlays.push(
          `${labelPrefix}: Run scores on ${fielderLabel}${isOop ? ' (OOP)' : ''} error (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
        );
      }
      bannerTone = 'gold';
    } else if (battedType === 'sac_fly' && r3Before && next.outs < 2) {
      resultCode = 'SF';
      batContactQuality = 'weak';
      next.outs += 1;
      pitcherLine.outs += 1;
      scoredNames.push(r3Before.shortName);
      recordRun(r3Before, true);
      batterLine.sf += 1;
      batterLine.rbi += 1;
      runsOnPlay += 1;
      next.bases = [cloneRunner(r1Before), cloneRunner(r2Before), null];
      hitZone = buildFielderHitZone(
        assignedFielder.position,
        'fly',
        `Sac Fly (${assignedFielder.position})${fpTag}`,
      );
      description = isFirstPitch
        ? pickBroadcastVariant(
            [
              `${batterLine.name} swings first-pitch and drives a sacrifice fly to ${fielderLabel} — ${r3Before.shortName} tags and scores!`,
              `${batterLine.name} jumps on the 0-0 offering and lifts a deep sac fly to ${fielderLabel}; ${r3Before.shortName} tags up and scores!`,
              `First-pitch hacking! ${batterLine.name} sends a sacrifice fly to ${fielderLabel}, easily bringing ${r3Before.shortName} home!`,
              `${batterLine.name} wastes no time on 0-0, lofting a sac fly to ${fielderLabel} as ${r3Before.shortName} crosses the plate!`,
            ],
            'pbp_sac_fly_first_pitch',
          )
        : pickBroadcastVariant(
            [
              `${batterLine.name} lifts a sacrifice fly to ${fielderLabel}; ${r3Before.shortName} tags and scores!`,
              `${batterLine.name} drives a deep sac fly to ${fielderLabel}, and ${r3Before.shortName} jogs home from 3rd!`,
              `Productive out! ${batterLine.name} lofts a sacrifice fly to ${fielderLabel} — ${r3Before.shortName} tags up and scores!`,
              `${batterLine.name} gets enough under it for a sacrifice fly to ${fielderLabel}; ${r3Before.shortName} beats the throw home!`,
              `${batterLine.name} skies a sac fly to ${fielderLabel}, plating ${r3Before.shortName} from 3rd!`,
            ],
            'pbp_sac_fly',
          );
      if (next.scoringPlays.length < 18) {
        next.scoringPlays.push(
          `${labelPrefix}: ${batterLine.shortName} sac fly to ${assignedFielder.position} (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
        );
      }
      bannerTone = 'emerald';
    } else if (battedType === 'groundout') {
      // Strictly infielder ground-ball resolution (SS, 2B, 3B, 1B, P, C ONLY)
      batContactQuality = 'weak';
      batterLine.ab += 1;
      pitcherLine.abAllowed = (pitcherLine.abAllowed ?? 0) + 1;
      const fpNote = isFirstPitch ? ' on the first pitch' : '';
      const pickSimpleGroundout = () =>
        isFirstPitch
          ? pickBroadcastVariant(
              [
                `${batterLine.name} grounds out on the first pitch to ${fielderLabel}.`,
                `${batterLine.name} jumps on 0-0 and bounces out to ${fielderLabel}.`,
                `Quick out! ${batterLine.name} chops the first pitch to ${fielderLabel} and is thrown out at 1st.`,
                `${batterLine.name} rolls over the opening pitch right to ${fielderLabel} for the out.`,
              ],
              'pbp_groundout_first_pitch',
            )
          : pickBroadcastVariant(
              [
                `${batterLine.name} grounds out to ${fielderLabel}.`,
                `${batterLine.name} bounces a grounder to ${fielderLabel}, who handles it cleanly for the out.`,
                `${batterLine.name} rolls over one to ${fielderLabel} and is retired at 1st.`,
                `${batterLine.name} chops a routine ground ball to ${fielderLabel} for the out.`,
                `${batterLine.name} hits a sharp grounder right at ${fielderLabel} — easy play at 1st.`,
              ],
              'pbp_groundout',
            );

      if (r1Before && next.outs < 2) {
        // Runner on 1st with < 2 outs: MUST resolve into Double Play, Fielder's Choice, or Productive Groundout!
        const infieldDefBonus =
          ((assignedFielder.effectiveDefense - 68) / 100) * 0.06;
        const speedPenalty = ((batterLine.speed - 64) / 100) * 0.075;
        const dpProb = clampVal(
          0.165 +
            infieldDefBonus +
            paProbs.pitcherMoveDelta * 0.025 -
            speedPenalty,
          0.1,
          0.26,
        );
        const gbRoll = Math.random();

        if (gbRoll < dpProb) {
          // 1. GROUND-BALL DOUBLE PLAY (2 outs: r1 forced at 2nd + batter out at 1st)
          resultCode = 'GIDP';
          const outsBefore = next.outs;
          const dpFielder =
            assignedFielder.position === 'C' || assignedFielder.position === 'P'
              ? resolveFielderFromLiveSnapshot('double_play', fieldDefense, {
                  playerId: pitcherLine.playerId,
                  name: pitcherLine.name,
                  shortName: pitcherLine.shortName,
                  role: pitcherLine.role === 'SP' || pitcherLine.role === 'RP' || pitcherLine.role === 'CL'
                    ? pitcherLine.role
                    : 'SP',
                  defense: pitcherLine.defense,
                })
              : assignedFielder;
          const dpCombo = getDoublePlayComboLabel(dpFielder.position);
          const dpFielderLabel = `${dpFielder.shortName} (${dpFielder.position})`;

          next.outs += 2;
          pitcherLine.outs += 2;
          hitZone = buildFielderHitZone(
            dpFielder.position,
            'grounder',
            `Double Play (${dpCombo})${fpTag}`,
          );

          if (outsBefore + 2 >= 3) {
            // Inning-ending DP: no run scores and bases clear immediately
            next.bases = [null, null, null];
            description = isFirstPitch
              ? pickBroadcastVariant(
                  [
                    `${batterLine.name} swings at the first pitch and grounds into an inning-ending double play (${dpCombo}) to ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} out at 1st.`,
                    `First-pitch twin killing! ${batterLine.name} bounces into an inning-ending ${dpCombo} double play to ${dpFielderLabel} — ${r1Before.shortName} out at 2nd, ${batterLine.shortName} retired at 1st.`,
                    `${batterLine.name} jumps on 0-0 and hits into an inning-ending ${dpCombo} double play via ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} out at 1st.`,
                    `Quick inning-ender! ${batterLine.name} rolls over the first pitch into a ${dpCombo} double play to ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} out at 1st.`,
                  ],
                  'pbp_dp_inning_ending_first_pitch',
                )
              : pickBroadcastVariant(
                  [
                    `${batterLine.name} grounds into an inning-ending double play (${dpCombo}) to ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} out at 1st.`,
                    `Twin killing ends the frame! ${batterLine.name} bounces into a ${dpCombo} double play to ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} out at 1st.`,
                    `Two for the price of one! ${batterLine.name} hits a sharp ${dpCombo} grounder to ${dpFielderLabel} to end the inning — ${r1Before.shortName} out at 2nd, ${batterLine.shortName} retired at 1st.`,
                    `${batterLine.name} rolls over into an inning-ending ${dpCombo} double play started by ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} out at 1st.`,
                    `Rally killer! ${batterLine.name} grounds into an inning-ending ${dpCombo} double play to ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} out at 1st.`,
                  ],
                  'pbp_dp_inning_ending',
                );
          } else {
            // 0 outs -> 2 outs: r3 scores (no RBI on GIDP), r2 advances to 3rd, 1st & 2nd clear
            const extraNotes: string[] = [];
            if (r3Before) {
              scoredNames.push(r3Before.shortName);
              recordRun(r3Before, true);
              runsOnPlay += 1;
              extraNotes.push(`${r3Before.shortName} scores`);
              if (next.scoringPlays.length < 18) {
                next.scoringPlays.push(
                  `${labelPrefix}: ${r3Before.shortName} scores on ${dpCombo} DP (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
                );
              }
            }
            const newThird = cloneRunner(r2Before);
            if (newThird) {
              extraNotes.push(`${newThird.shortName} advances to 3rd`);
            }
            next.bases = [null, null, newThird];
            const extraSuffix = extraNotes.length
              ? `; ${extraNotes.join(', ')}`
              : '';
            description = isFirstPitch
              ? pickBroadcastVariant(
                  [
                    `${batterLine.name} swings at the first pitch and grounds into a double play (${dpCombo}) to ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} out at 1st${extraSuffix}.`,
                    `First-pitch double play! ${batterLine.name} bounces into a ${dpCombo} twin killing to ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} out at 1st${extraSuffix}.`,
                    `${batterLine.name} jumps on 0-0 and rolls into a ${dpCombo} double play started by ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} retired at 1st${extraSuffix}.`,
                    `${batterLine.name} hacks at the opening pitch and hits into a ${dpCombo} double play to ${dpFielderLabel} — ${r1Before.shortName} out at 2nd, ${batterLine.shortName} out at 1st${extraSuffix}.`,
                  ],
                  'pbp_dp_first_pitch',
                )
              : pickBroadcastVariant(
                  [
                    `${batterLine.name} grounds into a double play (${dpCombo}) to ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} out at 1st${extraSuffix}.`,
                    `Double play! ${batterLine.name} bounces a tailor-made ${dpCombo} grounder to ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} retired at 1st${extraSuffix}.`,
                    `Two outs on one swing! ${batterLine.name} hits into a ${dpCombo} double play via ${dpFielderLabel} — ${r1Before.shortName} out at 2nd, ${batterLine.shortName} out at 1st${extraSuffix}.`,
                    `${batterLine.name} rolls over into a crisp ${dpCombo} twin killing to ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} out at 1st${extraSuffix}.`,
                    `Turned cleanly! ${batterLine.name} grounds into a ${dpCombo} double play to ${dpFielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} out at 1st${extraSuffix}.`,
                  ],
                  'pbp_dp',
                );
          }
          bannerTone = 'crimson';
        } else if (gbRoll < dpProb + 0.34) {
          // 2. FIELDER'S CHOICE (force out on runner, batter safe at 1st — counts as AB, NOT a hit)
          resultCode = 'FC';
          next.outs += 1;
          pitcherLine.outs += 1;
          hitZone = buildFielderHitZone(
            assignedFielder.position,
            'grounder',
            `Fielder's Choice (${assignedFielder.position})${fpTag}`,
          );

          if (r2Before && r3Before) {
            // Bases loaded FC: either force r3 at home OR force r1 at 2nd (r3 scores)
            const throwHome =
              assignedFielder.position === 'P' ||
              assignedFielder.position === 'C' ||
              assignedFielder.position === '1B' ||
              Math.random() < 0.45;
            if (throwHome) {
              next.bases = [
                transferResponsibilityOnFc(batterRunner, r3Before),
                cloneRunner(r1Before),
                cloneRunner(r2Before),
              ];
              description = pickBroadcastVariant(
                [
                  `${batterLine.name} hits into a fielder's choice${fpNote} to ${fielderLabel} — ${r3Before.shortName} forced out at home, ${r2Before.shortName} to 3rd, ${r1Before.shortName} to 2nd, ${batterLine.shortName} safe at 1st.`,
                  `Cut down at the plate! ${batterLine.name} grounds into a fielder's choice${fpNote} to ${fielderLabel} — ${r3Before.shortName} out at home, ${r2Before.shortName} to 3rd, ${r1Before.shortName} to 2nd, ${batterLine.shortName} reaches 1st.`,
                  `Throw comes home! ${fielderLabel} takes the force on ${r3Before.shortName} off ${batterLine.name}'s grounder${fpNote} — ${r2Before.shortName} to 3rd, ${r1Before.shortName} to 2nd, ${batterLine.shortName} safe at 1st.`,
                  `${batterLine.name} bounces a grounder${fpNote} to ${fielderLabel}, who fires home to retire ${r3Before.shortName} — ${r2Before.shortName} to 3rd, ${r1Before.shortName} to 2nd, ${batterLine.shortName} safe at 1st.`,
                ],
                'pbp_fc_force_home',
              );
              bannerTone = 'neutral';
            } else {
              scoredNames.push(r3Before.shortName);
              recordRun(r3Before, true);
              batterLine.rbi += 1;
              runsOnPlay += 1;
              next.bases = [
                transferResponsibilityOnFc(batterRunner, r1Before),
                null,
                cloneRunner(r2Before),
              ];
              description = pickBroadcastVariant(
                [
                  `${batterLine.name} hits into a fielder's choice${fpNote} to ${fielderLabel} — ${r1Before.shortName} forced out at 2nd, ${r3Before.shortName} scores, ${r2Before.shortName} advances to 3rd, ${batterLine.shortName} safe at 1st.`,
                  `Run comes home on the fielder's choice! ${batterLine.name} grounds${fpNote} to ${fielderLabel} — ${r1Before.shortName} out at 2nd, ${r3Before.shortName} scores, ${r2Before.shortName} to 3rd, ${batterLine.shortName} beats the relay to 1st.`,
                  `${batterLine.name} hustles down the line on a fielder's choice${fpNote} to ${fielderLabel} — ${r1Before.shortName} forced at 2nd while ${r3Before.shortName} scores, ${r2Before.shortName} takes 3rd, ${batterLine.shortName} safe at 1st.`,
                  `${fielderLabel} gets the force on ${r1Before.shortName} at 2nd off ${batterLine.name}'s grounder${fpNote}, but ${r3Before.shortName} scores, ${r2Before.shortName} moves to 3rd, and ${batterLine.shortName} is safe at 1st.`,
                ],
                'pbp_fc_bases_loaded_rbi',
              );
              if (next.scoringPlays.length < 18) {
                next.scoringPlays.push(
                  `${labelPrefix}: ${batterLine.shortName} RBI fielder's choice (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
                );
              }
              bannerTone = 'emerald';
            }
          } else if (r2Before && !r3Before) {
            // 1st & 2nd FC: force r2 at 3rd (especially on 3B/P/C) or force r1 at 2nd
            const forceAtThird =
              (assignedFielder.position === '3B' ||
                assignedFielder.position === 'P' ||
                assignedFielder.position === 'C') &&
              Math.random() < 0.55;
            if (forceAtThird) {
              next.bases = [
                transferResponsibilityOnFc(batterRunner, r2Before),
                cloneRunner(r1Before),
                null,
              ];
              description = pickBroadcastVariant(
                [
                  `${batterLine.name} hits into a fielder's choice${fpNote} to ${fielderLabel} — ${r2Before.shortName} forced out at 3rd, ${r1Before.shortName} advances to 2nd, ${batterLine.shortName} safe at 1st.`,
                  `Lead runner erased! ${batterLine.name} grounds${fpNote} to ${fielderLabel} — ${r2Before.shortName} forced at 3rd, ${r1Before.shortName} moves to 2nd, ${batterLine.shortName} reaches 1st.`,
                  `${fielderLabel} goes to 3rd for the force on ${r2Before.shortName} off ${batterLine.name}'s grounder${fpNote} — ${r1Before.shortName} to 2nd, ${batterLine.shortName} safe at 1st.`,
                  `${batterLine.name} bounces into a fielder's choice${fpNote} to ${fielderLabel}; ${r2Before.shortName} is out at 3rd while ${r1Before.shortName} takes 2nd and ${batterLine.shortName} reaches 1st.`,
                ],
                'pbp_fc_force_third',
              );
            } else {
              next.bases = [
                transferResponsibilityOnFc(batterRunner, r1Before),
                null,
                cloneRunner(r2Before),
              ];
              description = pickBroadcastVariant(
                [
                  `${batterLine.name} hits into a fielder's choice${fpNote} to ${fielderLabel} — ${r1Before.shortName} forced out at 2nd, ${r2Before.shortName} advances to 3rd, ${batterLine.shortName} safe at 1st.`,
                  `${batterLine.name} beats the double-play relay on a grounder${fpNote} to ${fielderLabel} — ${r1Before.shortName} forced at 2nd, ${r2Before.shortName} moves to 3rd, ${batterLine.shortName} safe at 1st.`,
                  `One out only! ${fielderLabel} takes the force on ${r1Before.shortName} at 2nd off ${batterLine.name}'s grounder${fpNote}; ${r2Before.shortName} advances to 3rd and ${batterLine.shortName} reaches 1st.`,
                  `${batterLine.name} chops a fielder's choice${fpNote} to ${fielderLabel} — ${r1Before.shortName} out at 2nd, ${r2Before.shortName} takes 3rd, ${batterLine.shortName} safe at 1st.`,
                ],
                'pbp_fc_first_second',
              );
            }
            bannerTone = 'neutral';
          } else if (!r2Before && r3Before) {
            // 1st & 3rd FC: r1 forced out at 2nd, batter safe at 1st, r3 scores on deep infielder or holds
            const r3Scores =
              assignedFielder.position !== 'P' &&
              assignedFielder.position !== 'C' &&
              Math.random() < 0.62;
            if (r3Scores) {
              scoredNames.push(r3Before.shortName);
              recordRun(r3Before, true);
              batterLine.rbi += 1;
              runsOnPlay += 1;
              next.bases = [
                transferResponsibilityOnFc(batterRunner, r1Before),
                null,
                null,
              ];
              description = pickBroadcastVariant(
                [
                  `${batterLine.name} hits into a fielder's choice${fpNote} to ${fielderLabel} — ${r1Before.shortName} forced out at 2nd, ${r3Before.shortName} scores, ${batterLine.shortName} safe at 1st.`,
                  `${batterLine.name} beats out the relay on a grounder${fpNote} to ${fielderLabel} — ${r1Before.shortName} forced at 2nd as ${r3Before.shortName} crosses the plate and ${batterLine.shortName} reaches 1st.`,
                  `RBI fielder's choice! ${batterLine.name} bounces one${fpNote} to ${fielderLabel} — ${r1Before.shortName} out at 2nd, ${r3Before.shortName} scores, ${batterLine.shortName} safe at 1st.`,
                  `${fielderLabel} gets the force on ${r1Before.shortName} at 2nd off ${batterLine.name}'s grounder${fpNote}, but ${r3Before.shortName} scores and ${batterLine.shortName} hustles safe to 1st.`,
                ],
                'pbp_fc_first_third_rbi',
              );
              if (next.scoringPlays.length < 18) {
                next.scoringPlays.push(
                  `${labelPrefix}: ${batterLine.shortName} RBI fielder's choice (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
                );
              }
              bannerTone = 'emerald';
            } else {
              next.bases = [
                transferResponsibilityOnFc(batterRunner, r1Before),
                null,
                cloneRunner(r3Before),
              ];
              description = pickBroadcastVariant(
                [
                  `${batterLine.name} hits into a fielder's choice${fpNote} to ${fielderLabel} — ${r1Before.shortName} forced out at 2nd, ${r3Before.shortName} holds at 3rd, ${batterLine.shortName} safe at 1st.`,
                  `${batterLine.name} grounds into a fielder's choice${fpNote} to ${fielderLabel}; ${r1Before.shortName} is forced at 2nd while ${r3Before.shortName} freezes at 3rd and ${batterLine.shortName} reaches 1st.`,
                  `${fielderLabel} takes the out at 2nd on ${r1Before.shortName} off ${batterLine.name}'s grounder${fpNote} — ${r3Before.shortName} stays put at 3rd, ${batterLine.shortName} safe at 1st.`,
                  `Run held at 3rd! ${batterLine.name} bounces into a fielder's choice${fpNote} to ${fielderLabel} — ${r1Before.shortName} out at 2nd, ${r3Before.shortName} holds, ${batterLine.shortName} safe at 1st.`,
                ],
                'pbp_fc_first_third_hold',
              );
              bannerTone = 'neutral';
            }
          } else {
            // 1st only FC: r1 forced out at 2nd, batter replaces them at 1st
            next.bases = [
              transferResponsibilityOnFc(batterRunner, r1Before),
              null,
              null,
            ];
            description = pickBroadcastVariant(
              [
                `${batterLine.name} hits into a fielder's choice${fpNote} to ${fielderLabel} — ${r1Before.shortName} forced out at 2nd, ${batterLine.shortName} safe at 1st.`,
                `${batterLine.name} legs out the back end on a grounder${fpNote} to ${fielderLabel} — ${r1Before.shortName} forced at 2nd, ${batterLine.shortName} safe at 1st.`,
                `No double play! ${fielderLabel} takes the force on ${r1Before.shortName} at 2nd off ${batterLine.name}'s grounder${fpNote}, leaving ${batterLine.shortName} at 1st.`,
                `${batterLine.name} chops into a fielder's choice${fpNote} to ${fielderLabel} — ${r1Before.shortName} erased at 2nd, ${batterLine.shortName} reaches 1st.`,
              ],
              'pbp_fc_first_only',
            );
            bannerTone = 'neutral';
          }
        } else {
          // 3. PRODUCTIVE GROUNDOUT (batter thrown out at 1st, runner on 1st ALWAYS advances to 2nd, 1st becomes EMPTY!)
          resultCode = 'OUT';
          next.outs += 1;
          pitcherLine.outs += 1;
          hitZone = buildFielderHitZone(
            assignedFielder.position,
            'grounder',
            `Groundout (${assignedFielder.position})${fpTag}`,
          );

          if (r2Before && r3Before) {
            // Bases loaded: r3 scores (RBI), r2 -> 3rd, r1 -> 2nd, 1st empty
            scoredNames.push(r3Before.shortName);
            recordRun(r3Before, true);
            batterLine.rbi += 1;
            runsOnPlay += 1;
            next.bases = [null, cloneRunner(r1Before), cloneRunner(r2Before)];
            description = pickBroadcastVariant(
              [
                `${batterLine.name} grounds out${fpNote} to ${fielderLabel}; ${r3Before.shortName} scores, ${r2Before.shortName} to 3rd, ${r1Before.shortName} advances to 2nd.`,
                `Productive RBI groundout! ${batterLine.name} bounces out${fpNote} to ${fielderLabel} as ${r3Before.shortName} scores, ${r2Before.shortName} moves to 3rd, and ${r1Before.shortName} takes 2nd.`,
                `${batterLine.name} chops one${fpNote} to ${fielderLabel} for the out at 1st — ${r3Before.shortName} crosses home, ${r2Before.shortName} to 3rd, ${r1Before.shortName} up to 2nd.`,
                `Run plated! ${batterLine.name} grounds out${fpNote} to ${fielderLabel}, bringing home ${r3Before.shortName} while ${r2Before.shortName} advances to 3rd and ${r1Before.shortName} moves to 2nd.`,
              ],
              'pbp_groundout_rbi_bases_loaded',
            );
            if (next.scoringPlays.length < 18) {
              next.scoringPlays.push(
                `${labelPrefix}: ${batterLine.shortName} RBI groundout (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
              );
            }
            bannerTone = 'emerald';
          } else if (r2Before && !r3Before) {
            // 1st & 2nd: r2 -> 3rd, r1 -> 2nd, 1st empty
            next.bases = [null, cloneRunner(r1Before), cloneRunner(r2Before)];
            description = pickBroadcastVariant(
              [
                `${batterLine.name} grounds out${fpNote} to ${fielderLabel}; ${r2Before.shortName} advances to 3rd, ${r1Before.shortName} to 2nd.`,
                `Productive groundout! ${batterLine.name} rolls out${fpNote} to ${fielderLabel}, moving ${r2Before.shortName} to 3rd and ${r1Before.shortName} into scoring position at 2nd.`,
                `${batterLine.name} bounces out${fpNote} to ${fielderLabel} — both runners move up, ${r2Before.shortName} to 3rd and ${r1Before.shortName} to 2nd.`,
                `${batterLine.name} chops a groundout${fpNote} to ${fielderLabel}, advancing ${r2Before.shortName} to 3rd and ${r1Before.shortName} to 2nd.`,
              ],
              'pbp_groundout_advance_two',
            );
            bannerTone = 'neutral';
          } else if (!r2Before && r3Before) {
            // 1st & 3rd: r1 -> 2nd; r3 scores on deep infield groundout or holds at 3rd; 1st empty
            const r3Scores =
              assignedFielder.position !== 'P' &&
              assignedFielder.position !== 'C' &&
              Math.random() < 0.65;
            if (r3Scores) {
              scoredNames.push(r3Before.shortName);
              recordRun(r3Before, true);
              batterLine.rbi += 1;
              runsOnPlay += 1;
              next.bases = [null, cloneRunner(r1Before), null];
              description = pickBroadcastVariant(
                [
                  `${batterLine.name} grounds out${fpNote} to ${fielderLabel}; ${r3Before.shortName} scores, ${r1Before.shortName} advances to 2nd.`,
                  `Trading an out for a run! ${batterLine.name} bounces out${fpNote} to ${fielderLabel} as ${r3Before.shortName} scores and ${r1Before.shortName} moves to 2nd.`,
                  `${batterLine.name} rolls an RBI groundout${fpNote} to ${fielderLabel} — ${r3Before.shortName} trots home and ${r1Before.shortName} takes 2nd.`,
                  `Job done! ${batterLine.name} grounds out${fpNote} to ${fielderLabel}, plating ${r3Before.shortName} while ${r1Before.shortName} advances to 2nd.`,
                ],
                'pbp_groundout_rbi_first_third',
              );
              if (next.scoringPlays.length < 18) {
                next.scoringPlays.push(
                  `${labelPrefix}: ${batterLine.shortName} RBI groundout (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
                );
              }
              bannerTone = 'emerald';
            } else {
              next.bases = [null, cloneRunner(r1Before), cloneRunner(r3Before)];
              description = pickBroadcastVariant(
                [
                  `${batterLine.name} grounds out${fpNote} to ${fielderLabel}; ${r1Before.shortName} advances to 2nd, ${r3Before.shortName} holds at 3rd.`,
                  `${batterLine.name} bounces out${fpNote} to ${fielderLabel} — ${r1Before.shortName} moves into scoring position at 2nd while ${r3Before.shortName} holds at 3rd.`,
                  `${batterLine.name} chops a grounder${fpNote} to ${fielderLabel} for the out; ${r1Before.shortName} takes 2nd as ${r3Before.shortName} stays at 3rd.`,
                  `${batterLine.name} rolls out${fpNote} to ${fielderLabel}, sliding ${r1Before.shortName} up to 2nd with ${r3Before.shortName} holding at 3rd.`,
                ],
                'pbp_groundout_advance_r3_hold',
              );
              bannerTone = 'neutral';
            }
          } else {
            // 1st only: r1 -> 2nd, 1st empty
            next.bases = [null, cloneRunner(r1Before), null];
            description = pickBroadcastVariant(
              [
                `${batterLine.name} grounds out${fpNote} to ${fielderLabel}; ${r1Before.shortName} advances to 2nd.`,
                `Productive out! ${batterLine.name} bounces out${fpNote} to ${fielderLabel}, moving ${r1Before.shortName} into scoring position at 2nd.`,
                `${batterLine.name} rolls out${fpNote} to ${fielderLabel} for the out at 1st while ${r1Before.shortName} trots to 2nd.`,
                `${batterLine.name} chops a groundout${fpNote} to ${fielderLabel}, pushing ${r1Before.shortName} up to 2nd base.`,
              ],
              'pbp_groundout_advance_r1',
            );
            bannerTone = 'neutral';
          }
        }
      } else {
        // Standard groundout with 1st base empty OR 2 outs
        resultCode = 'OUT';
        next.outs += 1;
        pitcherLine.outs += 1;
        hitZone = buildFielderHitZone(
          assignedFielder.position,
          'grounder',
          `Groundout (${assignedFielder.position})${fpTag}`,
        );

        if (next.outs >= 3) {
          next.bases = [null, null, null];
          description = pickSimpleGroundout();
          bannerTone = 'neutral';
        } else if (r3Before) {
          // 1st empty, runner on 3rd (and possibly 2nd), < 2 outs
          const r3Scores =
            assignedFielder.position !== 'P' &&
            assignedFielder.position !== 'C' &&
            Math.random() < 0.58;
          if (r3Scores) {
            scoredNames.push(r3Before.shortName);
            recordRun(r3Before, true);
            batterLine.rbi += 1;
            runsOnPlay += 1;
            const advR2 =
              r2Before &&
              (assignedFielder.position === '1B' ||
                assignedFielder.position === '2B' ||
                Math.random() < 0.5);
            next.bases = [
              null,
              advR2 ? null : cloneRunner(r2Before),
              advR2 ? cloneRunner(r2Before) : null,
            ];
            const advR2Suffix =
              advR2 && r2Before ? `, ${r2Before.shortName} advances to 3rd` : '';
            description = pickBroadcastVariant(
              [
                `${batterLine.name} grounds out${fpNote} to ${fielderLabel}; ${r3Before.shortName} scores${advR2Suffix}.`,
                `RBI groundout! ${batterLine.name} bounces out${fpNote} to ${fielderLabel} as ${r3Before.shortName} crosses home${advR2Suffix}.`,
                `${batterLine.name} chops one${fpNote} to ${fielderLabel} for the out, driving in ${r3Before.shortName}${advR2Suffix}.`,
                `Productive at-bat! ${batterLine.name} rolls out${fpNote} to ${fielderLabel} — ${r3Before.shortName} scores${advR2Suffix}.`,
              ],
              'pbp_groundout_rbi_r3',
            );
            if (next.scoringPlays.length < 18) {
              next.scoringPlays.push(
                `${labelPrefix}: ${batterLine.shortName} RBI groundout (${next.awayTeam.code} ${next.awayRuns}, ${next.homeTeam.code} ${next.homeRuns})`,
              );
            }
            bannerTone = 'emerald';
          } else {
            next.bases = [null, cloneRunner(r2Before), cloneRunner(r3Before)];
            description = pickBroadcastVariant(
              [
                `${batterLine.name} grounds out${fpNote} to ${fielderLabel}; ${r3Before.shortName} holds at 3rd.`,
                `${batterLine.name} bounces out${fpNote} to ${fielderLabel} — ${r3Before.shortName} can't advance and stays at 3rd.`,
                `${batterLine.name} chops a grounder${fpNote} to ${fielderLabel} for the out; ${r3Before.shortName} is frozen at 3rd.`,
                `Runner held! ${batterLine.name} rolls out${fpNote} to ${fielderLabel}, keeping ${r3Before.shortName} at 3rd.`,
              ],
              'pbp_groundout_r3_hold',
            );
            bannerTone = 'neutral';
          }
        } else if (r2Before) {
          // Runner on 2nd only, < 2 outs: right-side groundout advances runner to 3rd
          const advR2 =
            assignedFielder.position === '1B' ||
            assignedFielder.position === '2B' ||
            Math.random() < 0.35;
          if (advR2) {
            next.bases = [null, null, cloneRunner(r2Before)];
            description = pickBroadcastVariant(
              [
                `${batterLine.name} grounds out${fpNote} to ${fielderLabel}; ${r2Before.shortName} advances to 3rd.`,
                `Productive groundout! ${batterLine.name} bounces out${fpNote} to ${fielderLabel}, moving ${r2Before.shortName} 90 feet away at 3rd.`,
                `${batterLine.name} rolls out${fpNote} to ${fielderLabel} for the out at 1st while ${r2Before.shortName} takes 3rd.`,
                `${batterLine.name} chops one${fpNote} to ${fielderLabel} and is retired at 1st; ${r2Before.shortName} advances to 3rd.`,
              ],
              'pbp_groundout_advance_r2',
            );
          } else {
            next.bases = [null, cloneRunner(r2Before), null];
            description = pickSimpleGroundout();
          }
          bannerTone = 'neutral';
        } else {
          next.bases = [null, null, null];
          description = pickSimpleGroundout();
          bannerTone = 'neutral';
        }
      }
    } else if (battedType === 'lineout') {
      resultCode = 'OUT';
      batContactQuality = 'solid';
      batterLine.ab += 1;
      pitcherLine.abAllowed = (pitcherLine.abAllowed ?? 0) + 1;
      next.outs += 1;
      pitcherLine.outs += 1;
      next.bases =
        next.outs >= 3
          ? [null, null, null]
          : [cloneRunner(r1Before), cloneRunner(r2Before), cloneRunner(r3Before)];
      hitZone = buildFielderHitZone(
        assignedFielder.position,
        'lineout',
        `Lineout (${assignedFielder.position})${fpTag}`,
      );
      description = isFirstPitch
        ? pickBroadcastVariant(
            [
              `${batterLine.name} lines out sharply on the first pitch to ${fielderLabel}.`,
              `${batterLine.name} jumps on the 0-0 offering and lines out hard to ${fielderLabel}.`,
              `Robbed on 0-0! ${batterLine.name} smokes the first pitch right into the glove of ${fielderLabel}.`,
              `${batterLine.name} ambushes the opening pitch with a screaming liner, snagged by ${fielderLabel}.`,
            ],
            'pbp_lineout_first_pitch',
          )
        : pickBroadcastVariant(
            [
              `${batterLine.name} lines out to ${fielderLabel}.`,
              `Hard-hit ball right at 'em! ${batterLine.name} ropes a liner straight to ${fielderLabel}.`,
              `${batterLine.name} barrels up a sharp line drive, snagged cleanly by ${fielderLabel}.`,
              `Tough luck for ${batterLine.name} — lasers a liner right into ${fielderLabel}'s glove.`,
              `${batterLine.name} smokes a crisp line drive, but ${fielderLabel} is right there for the out.`,
            ],
            'pbp_lineout',
          );
      bannerTone = 'neutral';
    } else if (battedType === 'popup') {
      resultCode = 'OUT';
      batContactQuality = 'weak';
      batterLine.ab += 1;
      pitcherLine.abAllowed = (pitcherLine.abAllowed ?? 0) + 1;
      next.outs += 1;
      pitcherLine.outs += 1;
      next.bases =
        next.outs >= 3
          ? [null, null, null]
          : [cloneRunner(r1Before), cloneRunner(r2Before), cloneRunner(r3Before)];
      hitZone = buildFielderHitZone(
        assignedFielder.position,
        'fly',
        `Popup (${assignedFielder.position})${fpTag}`,
      );
      description = isFirstPitch
        ? pickBroadcastVariant(
            [
              `${batterLine.name} swings at the first pitch and pops out to ${fielderLabel}.`,
              `${batterLine.name} gets under the 0-0 offering and pops out to ${fielderLabel}.`,
              `One pitch, one out! ${batterLine.name} skies a shallow popup to ${fielderLabel}.`,
              `${batterLine.name} hacks first-pitch and lifts an easy infield popup to ${fielderLabel}.`,
            ],
            'pbp_popout_first_pitch',
          )
        : pickBroadcastVariant(
            [
              `${batterLine.name} pops out to ${fielderLabel}.`,
              `${batterLine.name} gets jammed and skies a high popup to ${fielderLabel}.`,
              `${batterLine.name} pops it straight up — ${fielderLabel} settles underneath for the out.`,
              `Shallow popup by ${batterLine.name}, handled easily by ${fielderLabel}.`,
              `${batterLine.name} lifts a routine infield popup to ${fielderLabel} for the out.`,
            ],
            'pbp_popout',
          );
      bannerTone = 'neutral';
    } else {
      // Flyout (strictly outfielders: LF, CF, RF)
      resultCode = 'OUT';
      batContactQuality = 'weak';
      batterLine.ab += 1;
      pitcherLine.abAllowed = (pitcherLine.abAllowed ?? 0) + 1;
      next.outs += 1;
      pitcherLine.outs += 1;
      next.bases =
        next.outs >= 3
          ? [null, null, null]
          : [cloneRunner(r1Before), cloneRunner(r2Before), cloneRunner(r3Before)];
      hitZone = buildFielderHitZone(
        assignedFielder.position,
        'fly',
        `Flyout (${assignedFielder.position})${fpTag}`,
      );
      description = isFirstPitch
        ? pickBroadcastVariant(
            [
              `${batterLine.name} swings at the first pitch and lifts a fly ball to ${fielderLabel} for the out.`,
              `${batterLine.name} jumps on the 0-0 pitch and flies out to ${fielderLabel}.`,
              `First-pitch flyout! ${batterLine.name} sends a routine fly ball to ${fielderLabel}.`,
              `${batterLine.name} hacks at the opening offering and flies out cleanly to ${fielderLabel}.`,
            ],
            'pbp_flyout_first_pitch',
          )
        : pickBroadcastVariant(
            [
              `${batterLine.name} flies out to ${fielderLabel}.`,
              `${batterLine.name} lifts a routine fly ball, tracked down by ${fielderLabel}.`,
              `${batterLine.name} sends a high fly to ${fielderLabel}, who camps under it for the out.`,
              `${batterLine.name} gets under one and flies out smoothly to ${fielderLabel}.`,
              `${batterLine.name} drives a fly ball to the outfield, gloved cleanly by ${fielderLabel}.`,
            ],
            'pbp_flyout',
          );
      bannerTone = 'neutral';
    }
  }

  // Increment per-batter appearance count strictly AFTER the PA resolves
  facedCounts[batterLine.playerId] = timesFacedPitcher + 1;

  // Update pitcher pitch counts, strikes, balls, and live fatigue
  pitcherLine.pitchesThrown += pitchDelta.pitches;
  pitcherLine.strikes += pitchDelta.strikes;
  pitcherLine.balls += pitchDelta.balls;
  const fm =
    !pitcherLine.isStarter && !next.isAllStar
      ? relieverStaminaToLiveFatigue(
          computeInGameRelieverEffectiveStamina(
            pitcherLine.startingBullpenStamina ?? 100,
            pitcherLine.pitchesThrown,
          ),
        )
      : computeFatigueMetrics(
          pitcherLine.pitchesThrown,
          pitcherLine.pitchBudget,
        );
  pitcherLine.fatiguePct = fm.fatiguePct;
  pitcherLine.fatigueStatus = fm.fatigueStatus;
  syncLiveLineDisplayRates(batterLine, pitcherLine);

  // Walk-off check in bottom of 9th or later!
  const walkedOff = !isTop && next.inning >= 9 && next.homeRuns > next.awayRuns;
  if (walkedOff) {
    next.isWalkOff = true;
    description = pickBroadcastVariant(
      [
        `WALK-OFF! ${description}`,
        `BALLGAME OVER! ${description}`,
        `WALK-OFF WINNER! ${description}`,
        `SEND THEM HOME! ${description}`,
        `WALK-OFF MAGIC! ${description}`,
      ],
      'pbp_walk_off',
    );
    if (next.scoringPlays.length > 0) {
      next.scoringPlays[next.scoringPlays.length - 1] =
        `WALK-OFF! ${next.scoringPlays[next.scoringPlays.length - 1]}`;
    }
    bannerTone = 'gold';
  }

  // Evaluate situational home-crowd reactions (booing vs cheers)
  const isHomeCrowdWatchingOpponent =
    !next.isAllStar && next.userControlsSide !== 'AWAY' && isTop;
  const isHitPlay =
    resultCode === '1B' ||
    resultCode === '2B' ||
    resultCode === '3B' ||
    resultCode === 'HR';
  const batterHasMonsterAfter = isBatterHavingMonsterGame(batterLine);

  const blewLeadIn8thPlus =
    isHomeCrowdWatchingOpponent &&
    playInning >= 8 &&
    prevHomeScore > prevAwayScore &&
    next.awayRuns >= next.homeRuns;

  const blewSaveOnPlay =
    !pitcherHadBlownSaveBefore && Boolean(pitcherLine.blownSave);
  const homePitcherBlewSave = !next.isAllStar && isTop && blewSaveOnPlay;
  const opponentScoredAgainstHome = !next.isAllStar && isTop && runsOnPlay > 0;

  const monsterGameJeer =
    isHomeCrowdWatchingOpponent &&
    (batterHadMonsterBefore || (isHitPlay && batterHasMonsterAfter));

  // Home-game individual Fan Sentiment & situational crowd reactions
  const isHomeBatterAtHome = !next.isAllStar && !isTop;
  const homeBatterSentiment = batterLine.fanSentiment ?? 60;
  const homeFanFavoriteHit =
    isHomeBatterAtHome && homeBatterSentiment >= 80 && isHitPlay;
  const homePublicEnemyStrikeout =
    isHomeBatterAtHome && homeBatterSentiment < 30 && resultCode === 'SO';
  const homeBatterStruckOutLooking =
    isHomeBatterAtHome && resultCode === 'SO' && struckOutLooking;

  let crowdReaction:
    | 'boo_light'
    | 'boo_heavy'
    | 'cheer_rally'
    | 'cheer_homer'
    | 'cheer_fan_favorite'
    | undefined;
  let crowdReactionTag: string | undefined;

  if (blewLeadIn8thPlus) {
    crowdReaction = 'boo_heavy';
    crowdReactionTag = '[Loud boos rain down as the lead slips away!]';
    bannerTone = 'crimson';
  } else if (homePitcherBlewSave) {
    crowdReaction = 'boo_heavy';
    crowdReactionTag = '[Home crowd boos the blown save!]';
    bannerTone = 'crimson';
  } else if (monsterGameJeer) {
    crowdReaction =
      opponentScoredAgainstHome && (runsOnPlay >= 2 || resultCode === 'HR')
        ? 'boo_heavy'
        : 'boo_light';
    crowdReactionTag = '[Home crowd jeers monster game]';
  } else if (opponentScoredAgainstHome) {
    crowdReaction =
      runsOnPlay >= 2 || resultCode === 'HR' ? 'boo_heavy' : 'boo_light';
  } else if (homePublicEnemyStrikeout) {
    crowdReaction = 'boo_light';
    crowdReactionTag = '[Home fans boo after the strikeout]';
  } else if (homeBatterStruckOutLooking) {
    crowdReaction = 'boo_light';
  } else if (homeFanFavoriteHit) {
    crowdReaction = resultCode === 'HR' ? 'cheer_homer' : 'cheer_fan_favorite';
    crowdReactionTag = '[Home crowd cheers loudly for Fan Favorite!]';
  } else if (resultCode === 'HR') {
    crowdReaction = 'cheer_homer';
  } else if (runsOnPlay > 0 || resultCode === '2B' || resultCode === '3B') {
    crowdReaction = 'cheer_rally';
  }

  // In-game career milestone detection (HR, H, RBI for batter; SO for pitcher — regular season only)
  let milestoneEvent: PlayMilestoneEvent | undefined;
  if (
    ENABLE_CAREER_MILESTONE_STORIES &&
    !next.isAllStar &&
    !next.isPostseason
  ) {
    const milestoneSuffixes: string[] = [];

    if (batterLine.milestoneWatch?.items?.length) {
      const statOrder: ReadonlyArray<'HR' | 'H' | 'RBI'> = ['HR', 'H', 'RBI'];
      const sortedBatterItems = [...batterLine.milestoneWatch.items]
        .filter(
          (it) => it.stat === 'HR' || it.stat === 'H' || it.stat === 'RBI',
        )
        .sort(
          (a, b) =>
            statOrder.indexOf(a.stat as 'HR' | 'H' | 'RBI') -
            statOrder.indexOf(b.stat as 'HR' | 'H' | 'RBI'),
        );
      for (const item of sortedBatterItems) {
        const base = batterLine.milestoneWatch.baseline[item.stat];
        if (typeof base !== 'number' || !Number.isFinite(base)) continue;
        const prevVal =
          base +
          (item.stat === 'HR'
            ? prePaBatterHr
            : item.stat === 'H'
              ? prePaBatterH
              : prePaBatterRbi);
        const newVal =
          base +
          (item.stat === 'HR'
            ? batterLine.hr
            : item.stat === 'H'
              ? batterLine.h
              : batterLine.rbi);
        const mKey = `${batterLine.playerId}_${item.key}`;
        if (
          prevVal < item.mark &&
          newVal >= item.mark &&
          !(next.celebratedMilestoneKeys ?? []).includes(mKey)
        ) {
          (next.celebratedMilestoneKeys ??= []).push(mKey);
          milestoneSuffixes.push(buildMilestonePlaySuffix(item.stat, item.mark));
          if (!milestoneEvent) {
            milestoneEvent = {
              key: item.key,
              playerId: batterLine.playerId,
              playerName: batterLine.name,
              stat: item.stat,
              mark: item.mark,
              label: item.label,
            };
          }
        }
      }
    }

    if (pitcherLine.milestoneWatch?.items?.length) {
      const baseSo = pitcherLine.milestoneWatch.baseline.SO;
      if (typeof baseSo === 'number' && Number.isFinite(baseSo)) {
        for (const item of pitcherLine.milestoneWatch.items) {
          if (item.stat !== 'SO') continue;
          const prevVal = baseSo + prePaPitcherSo;
          const newVal = baseSo + pitcherLine.so;
          const mKey = `${pitcherLine.playerId}_${item.key}`;
          if (
            prevVal < item.mark &&
            newVal >= item.mark &&
            !(next.celebratedMilestoneKeys ?? []).includes(mKey)
          ) {
            (next.celebratedMilestoneKeys ??= []).push(mKey);
            milestoneSuffixes.push(buildMilestonePlaySuffix('SO', item.mark));
            if (!milestoneEvent) {
              milestoneEvent = {
                key: item.key,
                playerId: pitcherLine.playerId,
                playerName: pitcherLine.name,
                stat: 'SO',
                mark: item.mark,
                label: item.label,
              };
            }
          }
        }
      }
    }

    if (milestoneSuffixes.length > 0) {
      description = `${description} ${milestoneSuffixes.join(' ')}`;
      bannerTone = 'gold';
    }
  }

  next.playCounter += 1;
  next.lastHitZone = hitZone;
  next.lastBannerText = crowdReactionTag
    ? `${description} ${crowdReactionTag}`
    : description;
  next.lastBannerTone = bannerTone;

  next.playLog.push({
    id: next.playCounter,
    inning: playInning,
    isTop,
    outsAfter: Math.min(3, next.outs),
    batterName: batterLine.shortName,
    pitcherName: pitcherLine.shortName,
    resultCode,
    batContactQuality,
    description,
    pitchesInPa: pitchDelta.pitches,
    isFirstPitchPlay: pitchDelta.pitches === 1,
    pitcherTotalPitches: pitcherLine.pitchesThrown,
    runsScored: runsOnPlay,
    awayScoreAfter: next.awayRuns,
    homeScoreAfter: next.homeRuns,
    isScoringPlay: runsOnPlay > 0,
    isWalkOff: walkedOff,
    hitZone,
    crowdReaction,
    crowdReactionTag,
    ...(milestoneEvent ? {milestoneEvent} : {}),
    bigMomentContext: {
      preInning: playInning,
      preIsTop: isTop,
      preAwayRuns: prePaAwayRuns,
      preHomeRuns: prePaHomeRuns,
      preOuts: prePaOuts,
      preBases: prePaBases,
      batterId: batterLine.playerId,
      pitcherId: pitcherLine.playerId,
      prePitcherSo: prePaPitcherSo,
      postPitcherSo: pitcherLine.so,
      hrDistanceFt,
    },
  });

  if (walkedOff) {
    finalizeLiveDecisions(next);
    return;
  }

  if (next.outs >= 3) {
    advanceHalfInning(next);
  }
}

// ============================================================================
// BIG MOMENT POP-UP EXCLAMATIONS DETECTION & RANDOMIZATION
// ============================================================================

export const BIG_MOMENT_PHRASES: Record<BigMomentKind, readonly string[]> = {
  WALK_OFF: [
    'WALK-OFF WINNER! BALLGAME OVER!',
    'DAGGER! WALK-OFF MAGIC!',
    'SEND THEM HOME! WALK-OFF VICTORY!',
    'CLUTCH! WALK-OFF HEROICS!',
    'GAME OVER! WALK-OFF BEDLAM!',
  ],
  MILESTONE: [
    'MILESTONE! HISTORY MADE!',
    'CAREER MARK! STANDING OVATION!',
    'RECORD BOOK! ICONIC MOMENT!',
    'HISTORY! FRAME THAT BASEBALL!',
    'IMMORTALIZED! CAREER MILESTONE!',
  ],
  GRAND_SLAM: [
    'GRAND SLAM! BASES CLEARED!',
    'SALAMI! FOUR RUNS ON ONE SWING!',
    'BOOM! GRAND SLAM DELIVERS!',
    'UNBELIEVABLE! GRAND SLAM BOMB!',
    "BASES LOADED... AND IT'S GONE!",
  ],
  HOME_RUN: [
    'GONE! CRUSHED INTO ORBIT!',
    'GOODBYE, BASEBALL! NO DOUBTER!',
    'LAUNCHED! SOUVENIR TIME!',
    'DEEP DRIVE... OUTTA HERE!',
    "MOONSHOT! TOUCH 'EM ALL!",
  ],
  TEN_STRIKEOUTS: [
    'DOUBLE DIGITS! 10 STRIKEOUTS!',
    "10 K'S! ABSOLUTE DOMINANCE!",
    'LIGHTS OUT! 10TH PUNCHOUT TODAY!',
    'UNHITTABLE! 10 STRIKEOUT MILESTONE!',
    'K-COUNTER HITS 10! ELECTRIC STUFF!',
  ],
  HIGH_PRESSURE_K: [
    'STRUCK HIM OUT! MASSIVE PUNCHOUT!',
    'FROZEN! CLUTCH STRIKEOUT!',
    'GOT HIM! ESCAPES THE JAM!',
    'SIT DOWN! HUGE K UNDER PRESSURE!',
    'FILTHY! SLAMS THE DOOR WITH A K!',
  ],
};

const BIG_MOMENT_CATEGORY_LABELS: Record<BigMomentKind, string> = {
  WALK_OFF: '★ WALK-OFF',
  MILESTONE: '🏆 CAREER MILESTONE',
  GRAND_SLAM: '💥 GRAND SLAM',
  HOME_RUN: '⚾ HOME RUN',
  TEN_STRIKEOUTS: '🔥 10 STRIKEOUTS',
  HIGH_PRESSURE_K: '⚡ CLUTCH K',
};

const BIG_MOMENT_PRIORITY: Record<BigMomentKind, number> = {
  WALK_OFF: 6,
  MILESTONE: 5,
  GRAND_SLAM: 4,
  HOME_RUN: 3,
  TEN_STRIKEOUTS: 2,
  HIGH_PRESSURE_K: 1,
};

function ordinalInning(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function describePreRunners(preBases: [boolean, boolean, boolean]): string {
  const [b1, b2, b3] = preBases;
  if (b1 && b2 && b3) return 'Bases Loaded';
  if (b2 && b3) return '2nd & 3rd';
  if (b1 && b3) return '1st & 3rd';
  if (b1 && b2) return '1st & 2nd';
  if (b3) return 'Runner on 3rd';
  if (b2) return 'Runner on 2nd';
  if (b1) return 'Runner on 1st';
  return 'Bases Empty';
}

export function isHighPressureStrikeout(entry: PlayByPlayEntry): boolean {
  if (entry.resultCode !== 'SO' || !entry.bigMomentContext) return false;
  const ctx = entry.bigMomentContext;
  const [preFirst, preSecond, preThird] = ctx.preBases;

  // 1. Runners in Scoring Position (RISP: 2nd and/or 3rd base) or Bases Loaded REQUIRED.
  //    NEVER triggers with bases empty or only 1st base occupied.
  const hasRISP = Boolean(preSecond || preThird);
  const basesLoaded = Boolean(preFirst && preSecond && preThird);
  if (!hasRISP) return false;

  // 2. Late innings: 7th inning or later (including extra innings).
  if (ctx.preInning < 7) return false;

  // 3. Close score within 2 runs (tied, 1-run, or 2-run deficit) with the
  //    tying or go-ahead run on base or at the plate.
  const battingScore = ctx.preIsTop ? ctx.preAwayRuns : ctx.preHomeRuns;
  const fieldingScore = ctx.preIsTop ? ctx.preHomeRuns : ctx.preAwayRuns;
  const battingDeficit = fieldingScore - battingScore;
  const runnersOn = (preFirst ? 1 : 0) + (preSecond ? 1 : 0) + (preThird ? 1 : 0);
  if (
    battingDeficit < 0 ||
    battingDeficit > 2 ||
    runnersOn + 1 < battingDeficit
  ) {
    return false;
  }

  // 4. Inning-ending out (2 pre-play outs) OR bases loaded (any outs: 0, 1, or 2).
  return ctx.preOuts === 2 || basesLoaded;
}

function buildBigMomentSubtext(
  kind: BigMomentKind,
  entry: PlayByPlayEntry,
  live: LiveGameState,
): string {
  const ctx = entry.bigMomentContext;
  const innLabel = ordinalInning(entry.inning);
  const halfLabel = entry.isTop ? 'Top' : 'Bot';
  const distTag = ctx?.hrDistanceFt ? ` (${ctx.hrDistanceFt} ft)` : '';
  const scoreTag = `${live.awayTeam.code} ${entry.awayScoreAfter}–${live.homeTeam.code} ${entry.homeScoreAfter}`;

  if (kind === 'WALK_OFF') {
    let playNoun = 'Walk-Off Winner';
    if (entry.resultCode === 'HR') {
      playNoun =
        entry.runsScored === 4
          ? `Walk-Off Grand Slam${distTag}`
          : entry.runsScored === 1
            ? `Walk-Off Solo HR${distTag}`
            : `Walk-Off ${entry.runsScored}-Run HR${distTag}`;
    } else if (entry.resultCode === '1B') {
      playNoun = 'Walk-Off Single';
    } else if (entry.resultCode === '2B') {
      playNoun = 'Walk-Off Double';
    } else if (entry.resultCode === '3B') {
      playNoun = 'Walk-Off Triple';
    } else if (entry.resultCode === 'BB') {
      playNoun = 'Walk-Off Walk';
    } else if (entry.resultCode === 'HBP') {
      playNoun = 'Walk-Off HBP';
    } else if (entry.resultCode === 'SF') {
      playNoun = 'Walk-Off Sac Fly';
    }
    return `${entry.batterName} · ${playNoun} · ${scoreTag}`;
  }

  if (kind === 'MILESTONE') {
    const ev = entry.milestoneEvent;
    if (ev) {
      return `${ev.playerName} · ${ev.label} — ${halfLabel} ${innLabel}`;
    }
    return `${entry.batterName} · Career Milestone — ${halfLabel} ${innLabel}`;
  }

  if (kind === 'GRAND_SLAM') {
    return `${entry.batterName} · Grand Slam${distTag} — ${halfLabel} ${innLabel}`;
  }

  if (kind === 'HOME_RUN') {
    const hrType =
      entry.runsScored === 1 ? 'Solo HR' : `${entry.runsScored}-Run HR`;
    return `${entry.batterName} · ${hrType}${distTag} — ${halfLabel} ${innLabel}`;
  }

  if (kind === 'TEN_STRIKEOUTS') {
    return `${entry.pitcherName} · 10th K — ${innLabel} Inn.`;
  }

  // HIGH_PRESSURE_K
  const sitDesc = ctx ? describePreRunners(ctx.preBases) : 'Clutch Spot';
  const outsText =
    ctx && ctx.preOuts === 2 ? '2 Outs' : ctx ? `${ctx.preOuts} Out${ctx.preOuts === 1 ? '' : 's'}` : '';
  const sitChunk =
    sitDesc === 'Bases Loaded'
      ? `Bases Loaded, ${outsText}`
      : `${sitDesc}, ${outsText}`;
  return `${entry.pitcherName} · K vs ${entry.batterName} (${sitChunk} · ${halfLabel} ${innLabel})`;
}

/**
 * Evaluates newly appended Play-by-Play entries in strict specificity priority order
 * (Walk-Off > Grand Slam > Home Run > 10th Strikeout > High-Pressure Strikeout),
 * marks any 10-K pitcher milestone in `triggered10KPitcherIds`, and picks a
 * non-repeating random exclamation from the exact 5 strings for that moment.
 */
export function detectBigMomentFromEntries(
  entries: PlayByPlayEntry[],
  live: LiveGameState,
  triggered10KPitcherIds: Set<string>,
  lastPhraseIdxByKind: Partial<Record<BigMomentKind, number>>,
): BigMomentAlert | null {
  let bestKind: BigMomentKind | null = null;
  let bestEntry: PlayByPlayEntry | null = null;

  for (const entry of entries) {
    const ctx = entry.bigMomentContext;
    const hasMilestone = Boolean(
      ENABLE_CAREER_MILESTONE_STORIES && entry.milestoneEvent,
    );
    if (!ctx && !hasMilestone) continue;

    // Track 10-K milestone crossing once per pitcher per game regardless of whether a higher-priority play also occurs
    const crossed10K = Boolean(
      ctx &&
        entry.resultCode === 'SO' &&
        ctx.prePitcherSo < 10 &&
        ctx.postPitcherSo >= 10 &&
        !triggered10KPitcherIds.has(ctx.pitcherId),
    );

    let entryKind: BigMomentKind | null = null;

    // Strict specificity priority order
    if (
      entry.isWalkOff ||
      (ctx &&
        !ctx.preIsTop &&
        ctx.preInning >= 9 &&
        entry.homeScoreAfter > entry.awayScoreAfter &&
        ctx.preHomeRuns <= ctx.preAwayRuns)
    ) {
      entryKind = 'WALK_OFF';
    } else if (hasMilestone) {
      entryKind = 'MILESTONE';
    } else if (
      ctx &&
      entry.resultCode === 'HR' &&
      ctx.preBases[0] &&
      ctx.preBases[1] &&
      ctx.preBases[2]
    ) {
      entryKind = 'GRAND_SLAM';
    } else if (ctx && entry.resultCode === 'HR') {
      entryKind = 'HOME_RUN';
    } else if (crossed10K) {
      entryKind = 'TEN_STRIKEOUTS';
    } else if (ctx && isHighPressureStrikeout(entry)) {
      entryKind = 'HIGH_PRESSURE_K';
    }

    if (crossed10K && ctx) {
      triggered10KPitcherIds.add(ctx.pitcherId);
    }

    if (
      entryKind &&
      (!bestKind ||
        BIG_MOMENT_PRIORITY[entryKind] > BIG_MOMENT_PRIORITY[bestKind] ||
        (BIG_MOMENT_PRIORITY[entryKind] === BIG_MOMENT_PRIORITY[bestKind] &&
          bestEntry &&
          entry.id > bestEntry.id))
    ) {
      bestKind = entryKind;
      bestEntry = entry;
    }
  }

  if (!bestKind || !bestEntry) return null;

  const pool = BIG_MOMENT_PHRASES[bestKind];
  const prevIdx = lastPhraseIdxByKind[bestKind];
  const candidateIndices =
    prevIdx !== undefined && pool.length > 1
      ? pool.map((_, i) => i).filter((i) => i !== prevIdx)
      : pool.map((_, i) => i);
  const chosenIdx =
    candidateIndices[Math.floor(Math.random() * candidateIndices.length)] ?? 0;
  lastPhraseIdxByKind[bestKind] = chosenIdx;

  return {
    id: `${live.gameId}_${bestEntry.id}_${bestKind}`,
    kind: bestKind,
    categoryLabel: BIG_MOMENT_CATEGORY_LABELS[bestKind],
    exclamation: pool[chosenIdx],
    subtext: buildBigMomentSubtext(bestKind, bestEntry, live),
    playId: bestEntry.id,
  };
}

export function stepLiveGamePlay(
  live: LiveGameState,
  assistOn: boolean,
): LiveGameState {
  if (live.isComplete) return live;
  const next = cloneLive(live);
  stepSinglePlayMut(next, assistOn, false);
  return next;
}

export function stepLiveGameHalfInning(
  live: LiveGameState,
  assistOn: boolean,
): LiveGameState {
  if (live.isComplete) return live;
  const next = cloneLive(live);
  const startInning = next.inning;
  const startIsTop = next.isTop;
  let guard = 0;
  while (
    !next.isComplete &&
    next.inning === startInning &&
    next.isTop === startIsTop &&
    guard < 45
  ) {
    guard++;
    stepSinglePlayMut(next, assistOn, false);
  }
  return next;
}

export function finishLiveGame(
  live: LiveGameState,
  assistOn: boolean,
): LiveGameState {
  if (live.isComplete) return live;
  const next = cloneLive(live);
  let guard = 0;
  while (!next.isComplete && guard < 450) {
    guard++;
    stepSinglePlayMut(next, assistOn, true);
  }
  if (!next.isComplete) {
    finalizeLiveDecisions(next);
  }
  return next;
}

// ============================================================================
// BUILD BOX SCORE & COMMIT LIVE GAME TO SEASON (ZERO DOUBLE-COUNTING)
// ============================================================================

export function buildBoxScoreFromLiveGame(
  live: LiveGameState,
  seasonTeams?: Record<string, Team>,
): BoxScore {
  const awayTeamObj = seasonTeams?.[live.awayTeam.id];
  const homeTeamObj = seasonTeams?.[live.homeTeam.id];

  const lookupPlayer = (teamObj: Team | undefined, pid: string) =>
    teamObj?.roster.find((p) => p.id === pid);

  const toBatBox = (
    l: LiveBatterLine,
    teamObj: Team | undefined,
  ): BoxScoreBatterLine => {
    const p = lookupPlayer(teamObj, l.playerId);
    const tb = l.singles + 2 * l.doubles + 3 * l.triples + 4 * l.hr;
    const errs = typeof l.e === 'number' && Number.isFinite(l.e) ? l.e : 0;
    return {
      playerId: l.playerId,
      name: l.name,
      position: l.position,
      teamCode: l.teamCode,
      pa: l.pa,
      ab: l.ab,
      r: l.r,
      h: l.h,
      singles: l.singles,
      doubles: l.doubles,
      triples: l.triples,
      hr: l.hr,
      tb,
      rbi: l.rbi,
      bb: l.bb,
      hbp: l.hbp || undefined,
      so: l.so,
      sf: l.sf,
      sb: l.sb,
      cs: l.cs,
      e: errs,
      errors: errs,
      seasonAvg: p
        ? formatAvg(p.batting.h, p.batting.ab)
        : l.seasonAvg,
    };
  };

  const toPitchBox = (
    l: LivePitcherLine,
    teamObj: Team | undefined,
  ): BoxScorePitcherLine => {
    const p = lookupPlayer(teamObj, l.playerId);
    return {
      playerId: l.playerId,
      name: l.name,
      role: l.role,
      teamCode: l.teamCode,
      outs: l.outs,
      h: l.h,
      r: l.r,
      er: l.er,
      bb: l.bb,
      so: l.so,
      hr: l.hr,
      abAllowed: l.abAllowed ?? l.outs + l.h,
      pitchesThrown: l.pitchesThrown,
      strikes: Math.min(l.pitchesThrown, Math.max(0, l.strikes)),
      decision: l.decision,
      blownSave: l.blownSave || undefined,
      qualityStart:
        l.qualityStart || (l.isStarter && l.outs >= 18 && l.er <= 3) || undefined,
      inheritedRunners: l.inheritedRunners ?? 0,
      inheritedRunnersScored: l.inheritedRunnersScored ?? 0,
      e: l.e || undefined,
      seasonEra: p ? formatEra(p.pitching) : l.seasonEra,
    };
  };

  const highlights: GameHighlightTag[] = [];
  if (live.isAllStar) highlights.push('ALL-STAR');
  if (live.isPostseason) highlights.push('POSTSEASON');
  if (live.awayRuns === 0 || live.homeRuns === 0) highlights.push('SHUTOUT');
  if (live.isWalkOff) highlights.push('WALK-OFF');
  if (live.awayInnings.length > 9) highlights.push('EXTRAS');
  if (
    live.awayPitchLines.some((l) => l.so >= 10) ||
    live.homePitchLines.some((l) => l.so >= 10)
  ) {
    highlights.push('10+ K GEM');
  }
  if (live.awayRuns + live.homeRuns >= 16) highlights.push('SLUGFEST');

  const allPitchers = [...live.awayPitchLines, ...live.homePitchLines];
  const winP = allPitchers.find((p) => p.decision === 'W');
  const loseP = allPitchers.find((p) => p.decision === 'L');
  const saveP = allPitchers.find((p) => p.decision === 'SV');

  const combineLiveBatters = (
    active: LiveBatterLine[],
    exited?: LiveBatterLine[],
    bench?: LiveBenchPlayer[],
  ): LiveBatterLine[] => {
    const benchIdSet = new Set((bench ?? []).map((b) => b.playerId));
    const seen = new Set<string>();
    const all: LiveBatterLine[] = [];
    for (const l of [...active, ...(exited ?? [])]) {
      if (seen.has(l.playerId)) continue;
      seen.add(l.playerId);
      all.push(l);
    }
    return [
      ...all.filter((l) => !benchIdSet.has(l.playerId)),
      ...all.filter((l) => benchIdSet.has(l.playerId)),
    ];
  };
  const allAwayBat = combineLiveBatters(
    live.awayBatLines,
    live.awayExitedBatters,
    live.awayBench,
  );
  const allHomeBat = combineLiveBatters(
    live.homeBatLines,
    live.homeExitedBatters,
    live.homeBench,
  );

  const boxScore: BoxScore = {
    awayInnings: [...live.awayInnings],
    homeInnings: [...live.homeInnings],
    awayRuns: live.awayRuns,
    homeRuns: live.homeRuns,
    awayHits: live.awayHits,
    homeHits: live.homeHits,
    awayErrors: live.awayErrors,
    homeErrors: live.homeErrors,
    awayBatting: allAwayBat.map((l) => toBatBox(l, awayTeamObj)),
    homeBatting: allHomeBat.map((l) => toBatBox(l, homeTeamObj)),
    awayPitching: live.awayPitchLines.map((l) => toPitchBox(l, awayTeamObj)),
    homePitching: live.homePitchLines.map((l) => toPitchBox(l, homeTeamObj)),
    winningPitcher: winP?.shortName ?? '',
    losingPitcher: loseP?.shortName ?? '',
    savePitcher: saveP?.shortName,
    scoringPlays: [...live.scoringPlays],
    highlights,
    gidp: live.playLog.filter((e) => e.resultCode === 'GIDP').length,
  };
  const potg =
    live.playerOfTheGame ??
    selectPlayerOfTheGameFromBoxScore({
      boxScore,
      awayTeamId: live.awayTeam.id,
      homeTeamId: live.homeTeam.id,
      awayTeamCode: live.awayTeam.code,
      homeTeamCode: live.homeTeam.code,
      awayScore: live.awayRuns,
      homeScore: live.homeRuns,
      innings: live.awayInnings.length,
      playLog: live.playLog,
    });
  if (potg) {
    boxScore.playerOfTheGame = potg;
  }
  return boxScore;
}

/**
 * Commits a completed LiveGameState into SeasonState and resolves the remaining
 * unplayed games on that calendar date seamlessly with zero double-counting.
 */
export function commitLiveGameToSeason(
  season: SeasonState,
  live: LiveGameState,
  assistOn: boolean,
): SimStepResult {
  // 1. ALL-STAR EXHIBITION COMMIT (regular-season standings & player stats untouched!)
  if (live.isAllStar) {
    const asState = season.allStar?.rostersSelected
      ? season.allStar
      : selectAllStarRosters(season);
  const box = buildBoxScoreFromLiveGame(live);
  const asAtt = resolveLiveGameAttendance(live, season);
  const asGame: ScheduledGame = {
    id: live.gameId,
    dateStr: live.dateStr,
    dayIndex: live.dayIndex,
    awayTeamId: live.awayTeam.id,
    homeTeamId: live.homeTeam.id,
    played: true,
    awayScore: live.awayRuns,
    homeScore: live.homeRuns,
    innings: live.awayInnings.length,
    highlights: box.highlights,
    winningPitcher: box.winningPitcher,
    losingPitcher: box.losingPitcher,
    savePitcher: box.savePitcher,
    isAllStar: true,
    seriesLabel: live.seriesLabel,
    boxScore: box,
    playerOfTheGame: box.playerOfTheGame,
    attendance: asAtt.attendance,
    stadiumCapacity: asAtt.stadiumCapacity,
    attendancePct: asAtt.attendancePct,
  };

    const eastWon = live.homeRuns > live.awayRuns;
    const mvp = computeAllStarMvp(box, eastWon);
    asState.played = true;
    asState.game = asGame;
    asState.mvpPlayerId = mvp.mvpPlayerId;
    asState.mvpPlayerName = mvp.mvpPlayerName;
    asState.mvpTeamCode = mvp.mvpTeamCode;
    asState.mvpStatLine = mvp.mvpStatLine;
    if (mvp.mvpPlayerId) {
      for (const club of Object.values(season.teams)) {
        const found = club.roster.find((p) => p.id === mvp.mvpPlayerId);
        if (found) {
          if (!found.awards) found.awards = createEmptyPlayerAwards();
          found.awards.allStarMvpYears = pushUniqueYear(
            found.awards.allStarMvpYears,
            season.year,
          );
          break;
        }
      }
    }
    announceMvpPanelUnlockIfReady(season);

    const winnerLabel = eastWon ? 'East All-Stars' : 'West All-Stars';
    const loserLabel = eastWon ? 'West All-Stars' : 'East All-Stars';
    const winScore = eastWon ? live.homeRuns : live.awayRuns;
    const loseScore = eastWon ? live.awayRuns : live.homeRuns;
    publishLeagueAlertToWire(season, {
      idPrefix: 'allstar_final',
      dateStr: asState.dateStr,
      headline: `ALL-STAR GAME FINAL (DAY ${ALL_STAR_DAY}): ${winnerLabel} Top ${loserLabel} ${winScore}-${loseScore}`,
      subheadline: `All-Star MVP: ${mvp.mvpPlayerName} (${mvp.mvpTeamCode}) — ${mvp.mvpStatLine} · ${asState.hostBallpark}`,
      analystTake: `With the Day ${ALL_STAR_DAY} Mid-Season Classic complete, the 10-Member MVP Voter Panel & live Hitter/Pitcher MVP straw poll are now unlocked in League → MVP Race & Voter Panel.`,
    });
    season.lastSimSummary = `All-Star Game Final: ${winnerLabel} ${winScore}, ${loserLabel} ${loseScore} · MVP: ${mvp.mvpPlayerName} (${mvp.mvpTeamCode}, ${mvp.mvpStatLine}).`;

    // If active calendar day is the All-Star Day, advance past it cleanly
    if (season.currentDayIndex === live.dayIndex) {
      return simulateActiveDay(season, assistOn, true, true);
    }

    return {
      simulatedDayIndex: live.dayIndex,
      userGame: asGame,
      userWon: null,
      enteredPostseason: false,
      roundAdvanced: false,
      seriesWonByUser: false,
      userEliminated: false,
      userChampion: false,
      allStarSimulated: true,
    };
  }

  // 2. REGULAR SEASON / POSTSEASON GAME COMMIT
  const targetGame = season.games[live.gameId];
  if (!targetGame || targetGame.played) {
    return {
      simulatedDayIndex: live.dayIndex,
      userGame: targetGame ?? null,
      userWon: null,
      enteredPostseason: false,
      roundAdvanced: false,
      seriesWonByUser: false,
      userEliminated: false,
      userChampion: false,
    };
  }

  const awayTeam = season.teams[targetGame.awayTeamId];
  const homeTeam = season.teams[targetGame.homeTeamId];
  const homeWon = live.homeRuns > live.awayRuns;

  // Physically cycle both teams' starting rotations so today's starting pitcher shifts to SP5 (bottom)
  // and the next scheduled starter moves into SP1 (NEXT) with rotationIndex normalized to 0
  rotateStartingRotationAfterStart(
    awayTeam,
    live.awayPitchLines[0]?.playerId ?? null,
  );
  rotateStartingRotationAfterStart(
    homeTeam,
    live.homePitchLines[0]?.playerId ?? null,
  );

  const usedPitcherIds: string[] = [];

  if (!live.isPostseason) {
    const commitBat = (team: Team, lines: LiveBatterLine[]) => {
      for (const l of lines) {
        const p = team.roster.find((x) => x.id === l.playerId);
        if (!p) continue;
        p.batting.g += 1;
        p.batting.ab += l.ab;
        p.batting.r += l.r;
        p.batting.h += l.h;
        p.batting.singles = (p.batting.singles ?? 0) + l.singles;
        p.batting.doubles += l.doubles;
        p.batting.triples += l.triples;
        p.batting.hr += l.hr;
        const totalSingles = Math.max(
          0,
          p.batting.h - p.batting.doubles - p.batting.triples - p.batting.hr,
        );
        p.batting.tb =
          totalSingles +
          2 * p.batting.doubles +
          3 * p.batting.triples +
          4 * p.batting.hr;
        p.batting.rbi += l.rbi;
        p.batting.bb += l.bb;
        p.batting.hbp = (p.batting.hbp ?? 0) + (l.hbp ?? 0);
        p.batting.so += l.so;
        p.batting.sf = (p.batting.sf ?? 0) + l.sf;
        p.batting.pa = Math.max(
          (p.batting.pa ?? 0) + l.pa,
          p.batting.ab +
            p.batting.bb +
            (p.batting.hbp ?? 0) +
            (p.batting.sf ?? 0) +
            (p.batting.sh ?? 0),
        );
        p.batting.sb += l.sb;
        p.batting.cs = (p.batting.cs ?? 0) + l.cs;
        p.batting.errors = (p.batting.errors ?? 0) + (l.e ?? 0);
      }
    };
    const commitPitch = (team: Team, lines: LivePitcherLine[]) => {
      const isCompleteGame = lines.length === 1;
      lines.forEach((l, idx) => {
        const p = team.roster.find((x) => x.id === l.playerId);
        if (!p) return;
        p.pitching.g += 1;
        if (idx === 0) {
          p.pitching.gs += 1;
          if (l.outs >= 18 && l.er <= 3) {
            p.pitching.qualityStarts = (p.pitching.qualityStarts ?? 0) + 1;
          }
          if (isCompleteGame && l.isStarter) {
            p.pitching.cg = (p.pitching.cg ?? 0) + 1;
            if (l.r === 0) {
              p.pitching.sho = (p.pitching.sho ?? 0) + 1;
            }
          }
        }
        if (l.decision === 'W') p.pitching.w += 1;
        if (l.decision === 'L') p.pitching.l += 1;
        if (l.decision === 'SV') p.pitching.sv += 1;
        if (l.blownSave) p.pitching.bs = (p.pitching.bs ?? 0) + 1;
        p.pitching.outs += l.outs;
        p.pitching.h += l.h;
        p.pitching.r += l.r;
        p.pitching.er += l.er;
        p.pitching.bb += l.bb;
        p.pitching.so += l.so;
        p.pitching.hr += l.hr;
        p.pitching.abAllowed =
          (p.pitching.abAllowed ?? 0) + (l.abAllowed ?? l.outs + l.h);
        p.pitching.pitchesThrown += l.pitchesThrown;
        if ((l.e ?? 0) > 0) {
          p.pitching.errors = (p.pitching.errors ?? 0) + (l.e ?? 0);
          p.batting.errors = (p.batting.errors ?? 0) + (l.e ?? 0);
        }
        usedPitcherIds.push(p.id);
      });
    };

    const dedupeLive = (
      active: LiveBatterLine[],
      exited?: LiveBatterLine[],
    ): LiveBatterLine[] => {
      const seen = new Set<string>();
      const out: LiveBatterLine[] = [];
      for (const l of [...active, ...(exited ?? [])]) {
        if (seen.has(l.playerId)) continue;
        seen.add(l.playerId);
        out.push(l);
      }
      return out;
    };
    const allAwayLiveBat = dedupeLive(live.awayBatLines, live.awayExitedBatters);
    const allHomeLiveBat = dedupeLive(live.homeBatLines, live.homeExitedBatters);

    commitBat(awayTeam, allAwayLiveBat);
    commitBat(homeTeam, allHomeLiveBat);
    commitPitch(awayTeam, live.awayPitchLines);
    commitPitch(homeTeam, live.homePitchLines);

    const updateRec = (team: Team, won: boolean, rs: number, ra: number) => {
      if (won) team.wins += 1;
      else team.losses += 1;
      team.runsScored += rs;
      team.runsAllowed += ra;
      const out: 'W' | 'L' = won ? 'W' : 'L';
      team.recentResults = [...team.recentResults, out].slice(-10);
      if (team.streakType === out) team.streakCount += 1;
      else {
        team.streakType = out;
        team.streakCount = 1;
      }
    };
    updateRec(awayTeam, !homeWon, live.awayRuns, live.homeRuns);
    updateRec(homeTeam, homeWon, live.homeRuns, live.awayRuns);
  } else {
    const dedupePostLive = (
      active: LiveBatterLine[],
      exited?: LiveBatterLine[],
    ): LiveBatterLine[] => {
      const seen = new Set<string>();
      const out: LiveBatterLine[] = [];
      for (const l of [...active, ...(exited ?? [])]) {
        if (seen.has(l.playerId)) continue;
        seen.add(l.playerId);
        out.push(l);
      }
      return out;
    };
    const commitPostBat = (team: Team, lines: LiveBatterLine[]) => {
      for (const l of lines) {
        const p = team.roster.find((x) => x.id === l.playerId);
        if (!p) continue;
        accumulatePlayoffBatting(p, l);
      }
    };
    const commitPostPitch = (team: Team, lines: LivePitcherLine[]) => {
      lines.forEach((l, idx) => {
        const p = team.roster.find((x) => x.id === l.playerId);
        if (p) {
          accumulatePlayoffPitching(p, l, idx === 0);
        }
        usedPitcherIds.push(l.playerId);
      });
    };

    commitPostBat(
      awayTeam,
      dedupePostLive(live.awayBatLines, live.awayExitedBatters),
    );
    commitPostBat(
      homeTeam,
      dedupePostLive(live.homeBatLines, live.homeExitedBatters),
    );
    commitPostPitch(awayTeam, live.awayPitchLines);
    commitPostPitch(homeTeam, live.homePitchLines);
  }

  // Update individual Fan Sentiment dynamically after live regular-season or postseason games
  const allAwayForSentiment = (() => {
    const seen = new Set<string>();
    const out: LiveBatterLine[] = [];
    for (const l of [...live.awayBatLines, ...(live.awayExitedBatters ?? [])]) {
      if (seen.has(l.playerId)) continue;
      seen.add(l.playerId);
      out.push(l);
    }
    return out;
  })();
  const allHomeForSentiment = (() => {
    const seen = new Set<string>();
    const out: LiveBatterLine[] = [];
    for (const l of [...live.homeBatLines, ...(live.homeExitedBatters ?? [])]) {
      if (seen.has(l.playerId)) continue;
      seen.add(l.playerId);
      out.push(l);
    }
    return out;
  })();
  const isShutoutLive = live.awayRuns === 0 || live.homeRuns === 0;
  updateFanSentimentAfterGame({
    team: awayTeam,
    batLines: allAwayForSentiment,
    pitchLines: live.awayPitchLines,
    teamWon: !homeWon,
    isWalkOff: false,
    isShutout: isShutoutLive,
    isPostseason: live.isPostseason,
  });
  updateFanSentimentAfterGame({
    team: homeTeam,
    batLines: allHomeForSentiment,
    pitchLines: live.homePitchLines,
    teamWon: homeWon,
    isWalkOff: live.isWalkOff,
    isShutout: isShutoutLive,
    isPostseason: live.isPostseason,
  });

  const box = buildBoxScoreFromLiveGame(live, season.teams);
  if (
    !targetGame.isPostseason &&
    !targetGame.isAllStar &&
    !live.isPostseason &&
    !live.isAllStar
  ) {
    try {
      recordGameStreaks(homeTeam, awayTeam, box, {
        isRegularSeason: true,
        dayIndex: targetGame.dayIndex,
        seasonYear: season.year,
      });
    } catch {}
    // Live -> Wire dedup: record milestones celebrated live into announcedMilestoneKeys
    // BEFORE simulateActiveDay runs evaluateDailyCareerMilestonesToWire!
    if (
      ENABLE_CAREER_MILESTONE_STORIES &&
      Array.isArray(live.celebratedMilestoneKeys) &&
      live.celebratedMilestoneKeys.length > 0
    ) {
      try {
        hydrateSeasonLeagueWire(season);
        const announced = (season.leagueWire!.announcedMilestoneKeys ??= []);
        for (const mKey of live.celebratedMilestoneKeys) {
          if (!announced.includes(mKey)) {
            announced.push(mKey);
          }
        }
      } catch {}
    }
  }
  targetGame.played = true;
  targetGame.awayScore = live.awayRuns;
  targetGame.homeScore = live.homeRuns;
  targetGame.innings = live.awayInnings.length;
  targetGame.highlights = box.highlights;
  targetGame.winningPitcher = box.winningPitcher;
  targetGame.losingPitcher = box.losingPitcher;
  targetGame.savePitcher = box.savePitcher;
  targetGame.boxScore = box;
  targetGame.playerOfTheGame = box.playerOfTheGame;
  const finalAtt = resolveLiveGameAttendance(live, season);
  targetGame.attendance = finalAtt.attendance;
  targetGame.stadiumCapacity = finalAtt.stadiumCapacity;
  targetGame.attendancePct = finalAtt.attendancePct;
  if (box.playerOfTheGame) {
    recordPotgAwardOnTeams(season.teams, box.playerOfTheGame);
  }

  // Process home gate/concessions revenue and franchise pulse for this live regular-season game
  if (!targetGame.isPostseason && !targetGame.isAllStar) {
    const userPitchLines =
      targetGame.homeTeamId === season.userTeamId
        ? live.homePitchLines
        : targetGame.awayTeamId === season.userTeamId
          ? live.awayPitchLines
          : [];
    const maxPitches = userPitchLines.reduce(
      (m, pl) => Math.max(m, pl.pitchesThrown ?? 0),
      0,
    );
    processRegularSeasonGameFinancials(season, targetGame, maxPitches);
  }

  // Update postseason series record if applicable
  if (targetGame.isPostseason && season.postseason && targetGame.seriesId) {
    const series = season.postseason.series.find(
      (s) => s.id === targetGame.seriesId,
    );
    if (series && !series.winnerId) {
      const winnerId = homeWon ? targetGame.homeTeamId : targetGame.awayTeamId;
      if (winnerId === series.highSeedTeamId) series.highWins += 1;
      else series.lowWins += 1;
      const needed = Math.ceil(series.bestOf / 2);
      if (series.highWins >= needed) series.winnerId = series.highSeedTeamId;
      else if (series.lowWins >= needed) series.winnerId = series.lowSeedTeamId;
      if (series.winnerId) {
        try {
          recordPlayoffSeriesResult(season, series);
        } catch {}
        if (series.round === 'CS' && series.winnerId === season.userTeamId) {
          try {
            recordSeasonMilestone(season, 'CHAMPIONSHIP');
          } catch {}
        }
      }
    }
  }

  // Ledger score & summary for user's live game
  const isUserGame =
    targetGame.awayTeamId === season.userTeamId ||
    targetGame.homeTeamId === season.userTeamId;
  if (isUserGame && !targetGame.isAllStar && !live.isAllStar) {
    try {
      const userIsHome = targetGame.homeTeamId === season.userTeamId;
      const userBatLines = userIsHome ? box.homeBatting : box.awayBatting;
      const userPitchLines = userIsHome ? box.homePitching : box.awayPitching;
      const homeRuns = (userBatLines ?? []).reduce(
        (sum, l) => sum + (l.hr ?? 0),
        0,
      );
      const strikeouts = (userPitchLines ?? []).reduce(
        (sum, l) => sum + (l.so ?? 0),
        0,
      );
      const userWonForTasks = userIsHome ? homeWon : !homeWon;
      recordGameForTasks(season, {
        won: userWonForTasks,
        homeRuns,
        strikeouts,
        isRegularSeason: !targetGame.isPostseason && !live.isPostseason,
      });
    } catch {}
  }
  let userWon: boolean | null = null;
  if (isUserGame) {
    const userIsHome = targetGame.homeTeamId === season.userTeamId;
    userWon = userIsHome ? homeWon : !homeWon;
    if (userWon) {
      season.ledgerScore += getConfig('pointsPerWin');
      if (box.highlights.includes('SHUTOUT')) season.ledgerScore += 40;
      if (box.highlights.includes('WALK-OFF')) season.ledgerScore += 35;
    }
    const userClub = season.teams[season.userTeamId];
    const oppClub = userIsHome ? awayTeam : homeTeam;
    const uS = userIsHome ? live.homeRuns : live.awayRuns;
    const oS = userIsHome ? live.awayRuns : live.homeRuns;
    season.lastSimSummary = `Game Day Final (${formatDateReadable(targetGame.dateStr)}): ${userClub.code} ${userWon ? 'defeated' : 'fell to'} ${oppClub.code} ${uS}-${oS}${targetGame.innings > 9 ? ` (${targetGame.innings} inn)` : ''}.`;
  }

  // Apply multi-day carryover bullpen stamina drain & elevated overuse injury risk for every
  // live-game pitcher BEFORE simulateActiveDay runs post-day off-day recovery (zero overnight reset!)
  const applyLivePitcherFatigueAndOveruse = (
    club: Team,
    pLines: LivePitcherLine[],
  ) => {
    const medLvl = club.ballparkState?.facilities?.medical ?? 1;
    pLines.forEach((l, idx) => {
      const p = club.roster.find((x) => x.id === l.playerId);
      if (!p) return;
      if (idx === 0) {
        applyStarterOutingFatigue(
          p,
          Math.max(1, l.pitchesThrown),
          l.outs,
          targetGame.dayIndex,
          medLvl,
        );
      } else {
        const res = applyRelieverOutingFatigue(
          p,
          Math.max(1, l.pitchesThrown),
          targetGame.dayIndex,
          medLvl,
        );
        if (!targetGame.isPostseason && !targetGame.isAllStar) {
          maybeRollRelieverOveruseInjury(
            season,
            club,
            p,
            l.startingBullpenStamina ?? res.staminaBefore,
            res.consecutiveDays,
            targetGame.dateStr,
          );
        }
      }
    });
  };
  applyLivePitcherFatigueAndOveruse(awayTeam, live.awayPitchLines);
  applyLivePitcherFatigueAndOveruse(homeTeam, live.homePitchLines);

  // Immediately re-sort both clubs' bullpen orders by live post-game freshness
  // so drained relievers drop below 100% Fresh arms right away in Roster & Game Day views
  syncTeamBullpenOrder(awayTeam);
  syncTeamBullpenOrder(homeTeam);

  // Now simulate all remaining unplayed games on that active calendar date and advance the day!
  let simRes: SimStepResult;
  if (season.currentDayIndex === targetGame.dayIndex) {
    simRes = simulateActiveDay(season, assistOn, true, isUserGame);
  } else {
    if (!targetGame.isPostseason && !targetGame.isAllStar) {
      const brokenRecords = evaluateAndUpdateLeagueRecords(season, false);
      for (const recMsg of brokenRecords) {
        publishLeagueAlertToWire(season, {
          idPrefix: 'new_record',
          dateStr: targetGame.dateStr,
          headline: recMsg,
          subheadline: `${season.year} PLB Record Book Updated`,
          analystTake:
            'History made across the PLB — inspect the updated Single-Season and All-Time Career marks in History → Records.',
        });
      }
    }
    simRes = {
      simulatedDayIndex: targetGame.dayIndex,
      userGame: targetGame,
      userWon,
      enteredPostseason: false,
      roundAdvanced: false,
      seriesWonByUser: false,
      userEliminated: false,
      userChampion: false,
    };
  }

  // Ensure live-game pitchers end the day with restDays = 0
  const usedSet = new Set(usedPitcherIds);
  [awayTeam, homeTeam].forEach((t) => {
    t.roster.forEach((p) => {
      if (usedSet.has(p.id)) p.restDays = 0;
    });
  });

  if (isUserGame) {
    simRes.userGame = targetGame;
    simRes.userWon = userWon;
    if (
      !targetGame.isPostseason &&
      !targetGame.isAllStar &&
      season.phase === 'REGULAR'
    ) {
      evaluatePeriodicWLPerception(season);
      processPeriodicStaffFanSentiment(season, true);
    }
    if (
      !targetGame.isPostseason &&
      !targetGame.isAllStar &&
      season.phase === 'REGULAR' &&
      !simRes.triggeredDilemma &&
      !simRes.reachedDraft &&
      !simRes.reachedAllStar &&
      !simRes.reachedProspectRelease
    ) {
      const triggered = evaluateDailyDilemmaTrigger(season, true);
      if (triggered) {
        simRes.triggeredDilemma = triggered;
      }
    }
  }
  return simRes;
}
