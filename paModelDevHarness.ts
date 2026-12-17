import {advancePitcherRest, simulateGame} from '../baseballEngine';
import type {Player, ScheduledGame, Team} from '../baseballTypes';
import {
  calibrateLogitIntercepts,
  CalibratedPaInput,
  computeCalibratedPaProbs,
  computeCalibratedPaProbsLegacy,
  LEAGUE_AVG_BATTER_CONTACT,
  LEAGUE_AVG_BATTER_POWER,
  LEAGUE_AVG_BATTER_SPEED,
  LEAGUE_AVG_PITCHER_CTRL,
  LEAGUE_AVG_PITCHER_VELO,
  LogitIntercepts,
  setUseLegacyPaModelForDev,
} from './paOutcomeModel';
import {getPitcherMovement} from './pitcherRatings';

export type TeamsInput = readonly Team[] | Readonly<Record<string, Team>>;

export interface PaRateSummary {
  kPct: number;
  bbPct: number;
  hrPct: number;
  hbpPct: number;
  babip: number;
}

export interface ExtremeMatchupComparisonRow {
  matchup: string;
  legacyK: string;
  logOddsK: string;
  legacyBB: string;
  logOddsBB: string;
  legacyHR: string;
  logOddsHR: string;
  legacyBABIP: string;
  logOddsBABIP: string;
}

export interface RgComparisonSummary {
  gamesPerMode: number;
  legacyRunsPerTeamPerGame: number;
  logOddsRunsPerTeamPerGame: number;
  deltaRunsPerTeamPerGame: number;
  legacyTotalRuns: number;
  logOddsTotalRuns: number;
}

export interface PaModelDevHarnessResult {
  sampleCount: number;
  calibration: {
    intercepts: LogitIntercepts;
    achieved: {k: number; bb: number; hr: number; hbp: number; babip: number};
    passes: number;
  };
  baselineCalibration: {
    intercepts: LogitIntercepts;
    achieved: {k: number; bb: number; hr: number; hbp: number; babip: number};
    passes: number;
  };
  legacyMeans: PaRateSummary;
  logOddsMeans: PaRateSummary;
  extremeMatchups: ExtremeMatchupComparisonRow[];
  rgComparison: RgComparisonSummary;
}

declare global {
  interface Window {
    __runPaModelDevHarness?: () => Promise<PaModelDevHarnessResult | null>;
  }
}

const DEFAULT_MATCHUP_SAMPLE_COUNT = 20000;
const RG_SIM_GAMES_PER_MODE = 2000;
const RG_GAMES_PER_SLICE = 50;
const PRNG_DEFAULT_SEED = 0x20260401;

let hasRunPaModelDevHarness = false;
let isHarnessRunning = false;
let latestTeamsRef: TeamsInput | null = null;

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toSortedTeamArray(teams: TeamsInput): Team[] {
  const arr = Array.isArray(teams)
    ? [...teams]
    : Object.values(teams as Readonly<Record<string, Team>>);
  return arr
    .filter((t): t is Team => Boolean(t && Array.isArray(t.roster)))
    .sort((a, b) => a.id.localeCompare(b.id));
}

function isPitcherRole(role: Player['role']): boolean {
  return role === 'SP' || role === 'RP' || role === 'CL';
}

function getPlayerSeasonPa(p: Player): number {
  const b = p.batting;
  if (!b) return 0;
  return Math.max(
    b.pa ?? 0,
    (b.ab ?? 0) + (b.bb ?? 0) + (b.hbp ?? 0) + (b.sf ?? 0) + (b.sh ?? 0),
  );
}

interface WeightedPool<T> {
  items: T[];
  cumulativeWeights: number[];
  totalWeight: number;
}

function buildWeightedPool<T>(
  entries: Array<{item: T; weight: number}>,
): WeightedPool<T> {
  const items: T[] = [];
  const cumulativeWeights: number[] = [];
  let running = 0;
  for (const entry of entries) {
    if (entry.weight <= 0 || !Number.isFinite(entry.weight)) continue;
    running += entry.weight;
    items.push(entry.item);
    cumulativeWeights.push(running);
  }
  return {items, cumulativeWeights, totalWeight: running};
}

function pickFromWeightedPool<T>(
  pool: WeightedPool<T>,
  rng: () => number,
): T | null {
  if (pool.items.length === 0 || pool.totalWeight <= 0) return null;
  const target = rng() * pool.totalWeight;
  let lo = 0;
  let hi = pool.cumulativeWeights.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (pool.cumulativeWeights[mid] < target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return pool.items[lo] ?? pool.items[pool.items.length - 1] ?? null;
}

function deepCloneTeams(teams: Team[]): Team[] {
  try {
    if (typeof structuredClone === 'function') {
      return structuredClone(teams);
    }
  } catch {
    // Fallback to JSON clone
  }
  return JSON.parse(JSON.stringify(teams)) as Team[];
}

function resetDisposableTeamsForBenchmark(teams: Team[]): Record<string, Team> {
  const map: Record<string, Team> = {};
  for (const team of teams) {
    team.wins = 0;
    team.losses = 0;
    team.runsScored = 0;
    team.runsAllowed = 0;
    team.recentResults = [];
    team.streakType = null;
    team.streakCount = 0;
    team.rotationIndex = 0;
    for (const p of team.roster) {
      p.injury = null;
      p.restDays = 5;
      if (isPitcherRole(p.role)) {
        p.bullpenStamina = 100;
        if (p.role === 'RP' || p.role === 'CL') p.stamina = 100;
        p.consecutiveDaysPitched = 0;
        p.lastPitchedDay = -99;
        p.lastOutingPitches = 0;
        p.recentPitches3d = 0;
        p.recentPitchLog = [];
      } else {
        p.stamina = 100;
      }
    }
    map[team.id] = team;
  }
  return map;
}

/**
 * Realistic league TTO pass mix: 45% 1st pass (0), 33% 2nd pass (1),
 * 20% 3rd pass (2), 2% 4th+ pass (3).
 */
export function sampleRealisticTtoPass(rng: () => number): 0 | 1 | 2 | 3 {
  const r = rng();
  if (r < 0.45) return 0;
  if (r < 0.78) return 1;
  if (r < 0.98) return 2;
  return 3;
}

/**
 * Samples playing-time-weighted batter-vs-pitcher `CalibratedPaInput` pairs
 * across the league using a deterministic PRNG:
 * - Batters: weighted by season PA when PA > 0 across teams, else active lineup slots 1–9.
 * - Pitchers: weighted by season `outs` recorded when available, else ~60% rotation SPs / 40% bullpen RP/CL.
 * - 50% home / 50% away opposing-team matchups with neutral park (1.0/1.0) and neutral situational mods.
 * - Includes realistic TTO pass mix (45% 1st, 33% 2nd, 20% 3rd, 2% 4th+) when `includeTtoPassMix` is true.
 */
export function samplePlayingTimeMatchups(
  teamsInput: TeamsInput,
  count = DEFAULT_MATCHUP_SAMPLE_COUNT,
  seed = PRNG_DEFAULT_SEED,
  includeTtoPassMix = true,
): CalibratedPaInput[] {
  const teams = toSortedTeamArray(teamsInput);
  if (teams.length < 2 || count <= 0) return [];

  const rng = createMulberry32(seed);

  let leagueTotalPa = 0;
  let leagueTotalOuts = 0;
  for (const team of teams) {
    for (const p of team.roster) {
      if (isPitcherRole(p.role)) {
        leagueTotalOuts += Math.max(0, p.pitching?.outs ?? 0);
      } else {
        leagueTotalPa += getPlayerSeasonPa(p);
      }
    }
  }
  const useSeasonPaWeights = leagueTotalPa > 0;
  const useSeasonOutsWeights = leagueTotalOuts > 0;

  const batterPools = new Map<string, WeightedPool<Player>>();
  const pitcherPools = new Map<string, WeightedPool<Player>>();

  for (const team of teams) {
    const hitters = team.roster.filter((p) => !isPitcherRole(p.role));
    let batterEntries: Array<{item: Player; weight: number}> = [];

    if (useSeasonPaWeights) {
      batterEntries = hitters
        .map((p) => ({item: p, weight: getPlayerSeasonPa(p)}))
        .filter((e) => e.weight > 0);
    }
    if (batterEntries.length === 0) {
      const lineupStarters = hitters.filter(
        (p) =>
          typeof p.lineupSlot === 'number' &&
          p.lineupSlot >= 1 &&
          p.lineupSlot <= 9,
      );
      const activePool = lineupStarters.length > 0 ? lineupStarters : hitters;
      batterEntries = activePool.map((p) => ({item: p, weight: 1}));
    }
    batterPools.set(team.id, buildWeightedPool(batterEntries));

    const pitchers = team.roster.filter((p) => isPitcherRole(p.role));
    let pitcherEntries: Array<{item: Player; weight: number}> = [];

    if (useSeasonOutsWeights) {
      pitcherEntries = pitchers
        .map((p) => ({item: p, weight: Math.max(0, p.pitching?.outs ?? 0)}))
        .filter((e) => e.weight > 0);
    }
    if (pitcherEntries.length === 0) {
      const rotationSps = pitchers.filter(
        (p) => p.role === 'SP' && p.rotationSlot !== null,
      );
      const sps =
        rotationSps.length > 0
          ? rotationSps
          : pitchers.filter((p) => p.role === 'SP');
      const spIds = new Set(sps.map((p) => p.id));
      const relievers = pitchers.filter((p) => !spIds.has(p.id));

      if (sps.length > 0 && relievers.length > 0) {
        const spWeight = 0.6 / sps.length;
        const rpWeight = 0.4 / relievers.length;
        pitcherEntries = [
          ...sps.map((p) => ({item: p, weight: spWeight})),
          ...relievers.map((p) => ({item: p, weight: rpWeight})),
        ];
      } else {
        pitcherEntries = pitchers.map((p) => ({item: p, weight: 1}));
      }
    }
    pitcherPools.set(team.id, buildWeightedPool(pitcherEntries));
  }

  const matchups: CalibratedPaInput[] = [];
  const teamCount = teams.length;

  for (let i = 0; i < count; i++) {
    const awayIdx = Math.floor(rng() * teamCount);
    let homeIdx = Math.floor(rng() * (teamCount - 1));
    if (homeIdx >= awayIdx) homeIdx += 1;

    const awayTeam = teams[awayIdx];
    const homeTeam = teams[homeIdx];
    const isHomeBatting = rng() < 0.5;
    const battingTeam = isHomeBatting ? homeTeam : awayTeam;
    const pitchingTeam = isHomeBatting ? awayTeam : homeTeam;

    const batterPool = batterPools.get(battingTeam.id);
    const pitcherPool = pitcherPools.get(pitchingTeam.id);
    const batter = batterPool ? pickFromWeightedPool(batterPool, rng) : null;
    const pitcher = pitcherPool ? pickFromWeightedPool(pitcherPool, rng) : null;
    if (!batter || !pitcher) continue;

    const rawControl =
      typeof pitcher.control === 'number' && Number.isFinite(pitcher.control)
        ? pitcher.control
        : pitcher.velocity;

    matchups.push({
      batterContact: batter.contact,
      batterPower: batter.power,
      batterSpeed: batter.speed,
      batterBats: batter.bats,
      pitcherVelocity: pitcher.velocity,
      pitcherControl: rawControl,
      pitcherMovement: getPitcherMovement(pitcher),
      pitcherThrows: pitcher.throws,
      fieldDefBabipModifier: 0,
      offenseEnv: 1.0,
      homeAdv: 0.04,
      isHomeBatting,
      fatigueMult: 1.0,
      pitchesThrown: 0,
      pitchBudget: pitcher.role === 'SP' ? 95 : 30,
      medicalFatigueScale: 1.0,
      relieverPenalties: null,
      batterSituationalMod: 0,
      pitcherSituationalMod: 0,
      hittingCoachAvgMod: 0,
      pitchingCoachEdge: 0,
      isExhibition: true,
      parkHrFactor: 1.0,
      parkBabipFactor: 1.0,
      timesFacedPitcher: includeTtoPassMix ? sampleRealisticTtoPass(rng) : 0,
      ttoEffect: includeTtoPassMix ? 1.0 : 0,
      pitcherStaminaRating: pitcher.stamina,
    });
  }

  return matchups;
}

function summarizeModelAcrossMatchups(
  matchups: CalibratedPaInput[],
  evaluator: (input: CalibratedPaInput) => {
    kProb: number;
    bbProb: number;
    hrProb: number;
    hbpProb: number;
    babip: number;
  },
): PaRateSummary {
  const n = Math.max(1, matchups.length);
  let kSum = 0;
  let bbSum = 0;
  let hrSum = 0;
  let hbpSum = 0;
  let babipSum = 0;

  for (let i = 0; i < matchups.length; i++) {
    const res = evaluator(matchups[i]);
    kSum += res.kProb;
    bbSum += res.bbProb;
    hrSum += res.hrProb;
    hbpSum += res.hbpProb;
    babipSum += res.babip;
  }

  return {
    kPct: Number(((kSum / n) * 100).toFixed(3)),
    bbPct: Number(((bbSum / n) * 100).toFixed(3)),
    hrPct: Number(((hrSum / n) * 100).toFixed(3)),
    hbpPct: Number(((hbpSum / n) * 100).toFixed(3)),
    babip: Number((babipSum / n).toFixed(4)),
  };
}

function buildExtremeMatchupInput(overrides: {
  batterContact?: number;
  batterPower?: number;
  pitcherVelocity?: number;
  pitcherControl?: number;
  pitcherMovement?: number;
}): CalibratedPaInput {
  const pitcherVelocity = overrides.pitcherVelocity ?? LEAGUE_AVG_PITCHER_VELO;
  const pitcherControl = overrides.pitcherControl ?? LEAGUE_AVG_PITCHER_CTRL;
  return {
    batterContact: overrides.batterContact ?? LEAGUE_AVG_BATTER_CONTACT,
    batterPower: overrides.batterPower ?? LEAGUE_AVG_BATTER_POWER,
    batterSpeed: LEAGUE_AVG_BATTER_SPEED,
    batterBats: 'R',
    pitcherVelocity,
    pitcherControl,
    pitcherMovement:
      overrides.pitcherMovement ??
      getPitcherMovement({velocity: pitcherVelocity, control: pitcherControl}),
    pitcherThrows: 'R',
    fieldDefBabipModifier: 0,
    offenseEnv: 1.0,
    homeAdv: 0.04,
    isHomeBatting: true,
    fatigueMult: 1.0,
    pitchesThrown: 0,
    pitchBudget: 95,
    medicalFatigueScale: 1.0,
    relieverPenalties: null,
    batterSituationalMod: 0,
    pitcherSituationalMod: 0,
    hittingCoachAvgMod: 0,
    pitchingCoachEdge: 0,
    isExhibition: true,
    parkHrFactor: 1.0,
    parkBabipFactor: 1.0,
  };
}

function evaluateExtremeMatchupTable(): ExtremeMatchupComparisonRow[] {
  const cases: Array<{label: string; input: CalibratedPaInput}> = [
    {
      label: '95 Contact vs 40 Control',
      input: buildExtremeMatchupInput({
        batterContact: 95,
        pitcherControl: 40,
      }),
    },
    {
      label: '80 Contact vs 40 Control',
      input: buildExtremeMatchupInput({
        batterContact: 80,
        pitcherControl: 40,
      }),
    },
    {
      label: '95 Power vs 40 Velocity',
      input: buildExtremeMatchupInput({
        batterPower: 95,
        pitcherVelocity: 40,
      }),
    },
    {
      label: '80 Power vs 40 Velocity',
      input: buildExtremeMatchupInput({
        batterPower: 80,
        pitcherVelocity: 40,
      }),
    },
    {
      label: '95 CON / 95 PWR vs 40 VEL / 40 CTL',
      input: buildExtremeMatchupInput({
        batterContact: 95,
        batterPower: 95,
        pitcherVelocity: 40,
        pitcherControl: 40,
      }),
    },
    {
      label: '80 CON / 80 PWR vs 40 VEL / 40 CTL',
      input: buildExtremeMatchupInput({
        batterContact: 80,
        batterPower: 80,
        pitcherVelocity: 40,
        pitcherControl: 40,
      }),
    },
    {
      label: '40 CON / 40 PWR vs 95 VEL / 95 CTL',
      input: buildExtremeMatchupInput({
        batterContact: 40,
        batterPower: 40,
        pitcherVelocity: 95,
        pitcherControl: 95,
      }),
    },
    {
      label: '40 CON / 40 PWR vs 80 VEL / 80 CTL',
      input: buildExtremeMatchupInput({
        batterContact: 40,
        batterPower: 40,
        pitcherVelocity: 80,
        pitcherControl: 80,
      }),
    },
  ];

  const pct = (v: number) => `${(v * 100).toFixed(2)}%`;

  return cases.map(({label, input}) => {
    const leg = computeCalibratedPaProbsLegacy(input);
    const log = computeCalibratedPaProbs(input);
    return {
      matchup: label,
      legacyK: pct(leg.kProb),
      logOddsK: pct(log.kProb),
      legacyBB: pct(leg.bbProb),
      logOddsBB: pct(log.bbProb),
      legacyHR: pct(leg.hrProb),
      logOddsHR: pct(log.hrProb),
      legacyBABIP: leg.babip.toFixed(4),
      logOddsBABIP: log.babip.toFixed(4),
    };
  });
}

function nextMacroTick(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

async function runModeRgSimulation(
  sourceTeams: Team[],
  pairings: Array<{awayIdx: number; homeIdx: number; dayIdx: number}>,
  useLegacy: boolean,
): Promise<{totalRuns: number; runsPerTeamPerGame: number}> {
  const clonedTeams = deepCloneTeams(sourceTeams);
  const teamsMap = resetDisposableTeamsForBenchmark(clonedTeams);
  const gamesPerDay = Math.max(1, Math.floor(clonedTeams.length / 2));

  let totalRuns = 0;
  let lastRecoveredDay = -1;

  for (let start = 0; start < pairings.length; start += RG_GAMES_PER_SLICE) {
    const end = Math.min(pairings.length, start + RG_GAMES_PER_SLICE);

    setUseLegacyPaModelForDev(useLegacy);
    try {
      for (let i = start; i < end; i++) {
        const {awayIdx, homeIdx, dayIdx} = pairings[i];
        const awayTeam = clonedTeams[awayIdx];
        const homeTeam = clonedTeams[homeIdx];
        if (!awayTeam || !homeTeam) continue;

        const syntheticGame: ScheduledGame = {
          id: `dev_rg_${useLegacy ? 'leg' : 'log'}_${i}`,
          dateStr: '2026-06-01',
          dayIndex: dayIdx,
          awayTeamId: awayTeam.id,
          homeTeamId: homeTeam.id,
          played: false,
          awayScore: 0,
          homeScore: 0,
          innings: 9,
          highlights: [],
        };

        simulateGame(syntheticGame, awayTeam, homeTeam, {
          userTeamId: '__dev_harness_none__',
          assistOn: false,
          keepDetailedBoxScore: false,
          isPostseason: false,
          isExhibition: false,
        });

        totalRuns += syntheticGame.awayScore + syntheticGame.homeScore;

        if ((i + 1) % gamesPerDay === 0 && dayIdx !== lastRecoveredDay) {
          advancePitcherRest(teamsMap, dayIdx);
          lastRecoveredDay = dayIdx;
        }
      }
    } finally {
      setUseLegacyPaModelForDev(false);
    }

    if (end < pairings.length) {
      await nextMacroTick();
    }
  }

  const totalTeamGames = Math.max(1, pairings.length * 2);
  return {
    totalRuns,
    runsPerTeamPerGame: Number((totalRuns / totalTeamGames).toFixed(4)),
  };
}

function buildDeterministicGamePairings(
  teamCount: number,
  totalGames: number,
  seed = 0x20260719,
): Array<{awayIdx: number; homeIdx: number; dayIdx: number}> {
  const rng = createMulberry32(seed);
  const gamesPerDay = Math.max(1, Math.floor(teamCount / 2));
  const pairings: Array<{awayIdx: number; homeIdx: number; dayIdx: number}> = [];
  const indices = Array.from({length: teamCount}, (_, i) => i);

  let dayIdx = 0;
  while (pairings.length < totalGames) {
    // Fisher-Yates shuffle for a clean daily slate with zero duplicate teams on the same day
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }

    for (let p = 0; p < gamesPerDay && pairings.length < totalGames; p++) {
      const a = indices[p * 2];
      const b = indices[p * 2 + 1];
      if (a === undefined || b === undefined) break;
      const flip = rng() < 0.5;
      pairings.push({
        awayIdx: flip ? a : b,
        homeIdx: flip ? b : a,
        dayIdx,
      });
    }
    dayIdx += 1;
  }

  return pairings;
}

/**
 * Executes the full dev verification harness:
 * 1. Samples 20,000 playing-time-weighted batter-vs-pitcher matchups.
 * 2. Runs `calibrateLogitIntercepts(matchups)`.
 * 3. Compares Legacy vs. Log-Odds league means across all 20,000 matchups.
 * 4. Logs extreme-matchup separation table (95 vs 80 pairs).
 * 5. Runs a non-blocking, non-mutating 2,000-game R/G A/B simulation for both modes.
 */
export async function runPaModelDevHarness(
  teamsInput: TeamsInput,
  options?: {
    matchupCount?: number;
    gamesPerMode?: number;
    force?: boolean;
  },
): Promise<PaModelDevHarnessResult | null> {
  const teams = toSortedTeamArray(teamsInput);
  if (teams.length < 2) return null;
  if (isHarnessRunning) return null;
  if (hasRunPaModelDevHarness && !options?.force) return null;

  hasRunPaModelDevHarness = true;
  isHarnessRunning = true;

  try {
    const sampleCount = Math.max(
      1000,
      options?.matchupCount ?? DEFAULT_MATCHUP_SAMPLE_COUNT,
    );
    const gamesPerMode = Math.max(
      50,
      options?.gamesPerMode ?? RG_SIM_GAMES_PER_MODE,
    );

    const baselineMatchups = samplePlayingTimeMatchups(
      teams,
      sampleCount,
      PRNG_DEFAULT_SEED,
      false,
    );
    const baselineCalibration = calibrateLogitIntercepts(baselineMatchups);
    const matchups = samplePlayingTimeMatchups(
      teams,
      sampleCount,
      PRNG_DEFAULT_SEED,
      true,
    );
    const calibration = calibrateLogitIntercepts(matchups);

    console.debug('[PA LogOdds Calibration — Baseline vs Realistic TTO Pass Mix]', {
      passMix: '45% 1st / 33% 2nd / 20% 3rd / 2% 4th+',
      baselineIntercepts: baselineCalibration.intercepts,
      ttoPassMixIntercepts: calibration.intercepts,
      deltaIntercepts: {
        k: Number(
          (calibration.intercepts.k - baselineCalibration.intercepts.k).toFixed(
            6,
          ),
        ),
        bb: Number(
          (
            calibration.intercepts.bb - baselineCalibration.intercepts.bb
          ).toFixed(6),
        ),
        hr: Number(
          (
            calibration.intercepts.hr - baselineCalibration.intercepts.hr
          ).toFixed(6),
        ),
      },
      baselineAchieved: baselineCalibration.achieved,
      ttoPassMixAchieved: calibration.achieved,
    });

    const legacyMeans = summarizeModelAcrossMatchups(
      matchups,
      computeCalibratedPaProbsLegacy,
    );
    const logOddsMeans = summarizeModelAcrossMatchups(
      matchups,
      computeCalibratedPaProbs,
    );

    console.debug(
      `[PA Model ${matchups.length}-Matchup Comparison: Legacy vs Log-Odds]`,
      {
        sampleCount: matchups.length,
        legacy: legacyMeans,
        logOdds: logOddsMeans,
        deltaPctPts: {
          k: Number((logOddsMeans.kPct - legacyMeans.kPct).toFixed(3)),
          bb: Number((logOddsMeans.bbPct - legacyMeans.bbPct).toFixed(3)),
          hr: Number((logOddsMeans.hrPct - legacyMeans.hrPct).toFixed(3)),
          hbp: Number((logOddsMeans.hbpPct - legacyMeans.hbpPct).toFixed(3)),
          babip: Number((logOddsMeans.babip - legacyMeans.babip).toFixed(4)),
        },
      },
    );

    const extremeMatchups = evaluateExtremeMatchupTable();
    console.debug(
      '[PA Model Extreme Matchups: Legacy vs Log-Odds]',
      extremeMatchups,
    );

    await nextMacroTick();

    const pairings = buildDeterministicGamePairings(teams.length, gamesPerMode);
    const legacyRg = await runModeRgSimulation(teams, pairings, true);
    await nextMacroTick();
    const logOddsRg = await runModeRgSimulation(teams, pairings, false);

    const rgComparison: RgComparisonSummary = {
      gamesPerMode,
      legacyRunsPerTeamPerGame: legacyRg.runsPerTeamPerGame,
      logOddsRunsPerTeamPerGame: logOddsRg.runsPerTeamPerGame,
      deltaRunsPerTeamPerGame: Number(
        (logOddsRg.runsPerTeamPerGame - legacyRg.runsPerTeamPerGame).toFixed(4),
      ),
      legacyTotalRuns: legacyRg.totalRuns,
      logOddsTotalRuns: logOddsRg.totalRuns,
    };

    console.debug(
      `[PA Model R/G Comparison (${gamesPerMode} games each)]`,
      rgComparison,
    );

    return {
      sampleCount: matchups.length,
      calibration,
      baselineCalibration,
      legacyMeans,
      logOddsMeans,
      extremeMatchups,
      rgComparison,
    };
  } finally {
    setUseLegacyPaModelForDev(false);
    isHarnessRunning = false;
  }
}

/**
 * Lazily schedules the dev harness ONCE after initial render when at least 2
 * teams exist, and exposes `window.__runPaModelDevHarness` for manual re-runs.
 */
export function schedulePaModelDevHarnessOnce(
  teamsInput: TeamsInput | null | undefined,
  delayMs = 800,
): void {
  if (!teamsInput) return;
  const teams = toSortedTeamArray(teamsInput);
  if (teams.length < 2) return;

  latestTeamsRef = teamsInput;

  if (typeof window !== 'undefined') {
    window.__runPaModelDevHarness = () => {
      if (!latestTeamsRef) return Promise.resolve(null);
      return runPaModelDevHarness(latestTeamsRef, {force: true});
    };
  }

  if (hasRunPaModelDevHarness || isHarnessRunning) return;
  hasRunPaModelDevHarness = true;

  setTimeout(() => {
    if (!latestTeamsRef) return;
    void runPaModelDevHarness(latestTeamsRef, {force: true});
  }, Math.max(0, delayMs));
}
