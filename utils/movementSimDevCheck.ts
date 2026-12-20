import {
  advancePitcherRest,
  createNewSeason,
  simulateGame,
} from '../baseballEngine';
import type {ScheduledGame, Team} from '../baseballTypes';
import {
  computeErrorChanceForFielder,
  computeGroundoutCutoff,
} from '../defenseEngine';
import {
  CalibratedPaInput,
  computeCalibratedPaProbs,
  setUseDerivedMovementForDev,
} from './paOutcomeModel';
import {LEAGUE_AVG_MOVEMENT} from './pitcherRatings';
import {isPitcherPlayerSafe} from './rosterLegality';

export type MovementTeamsInput =
  | readonly Team[]
  | Readonly<Record<string, Team>>;

export interface MovementArchetypeRow {
  archetype: string;
  velocity: number;
  control: number;
  movement: number;
  pitcherMoveDelta: number;
  hrPct: number;
  babip: number;
  groundoutSharePct: number;
  dpGivenGroundoutPct: number;
  dpRatePerInPlayOutPct: number;
  dpRatePerPaSituationPct: number;
}

export interface MovementLeagueModeStats {
  games: number;
  totalPa: number;
  totalHr: number;
  totalGidp: number;
  totalRuns: number;
  hrPct: number;
  gidpPerPaPct: number;
  gidpPerGame: number;
  runsPerTeamPerGame: number;
}

export interface MovementLeagueBeforeAfter {
  label: string;
  derived: MovementLeagueModeStats;
  real: MovementLeagueModeStats;
  delta: {
    hrPctPts: number;
    gidpPerPaPctPts: number;
    gidpPerGame: number;
    runsPerTeamPerGame: number;
  };
}

export interface MovementSimDevCheckResult {
  archetypeComparison: {
    sinkerballer: MovementArchetypeRow;
    flyballArm: MovementArchetypeRow;
    delta: {
      hrPctPts: number;
      babip: number;
      groundoutSharePctPts: number;
      dpRatePerInPlayOutPctPts: number;
      dpRatePerPaSituationPctPts: number;
    };
  };
  hydratedSave: MovementLeagueBeforeAfter | null;
  newlyGeneratedLeague: MovementLeagueBeforeAfter;
}

declare global {
  interface Window {
    __runMovementSimDevCheck?: (
      gamesPerMode?: number,
    ) => Promise<MovementSimDevCheckResult | null>;
  }
}

const DEFAULT_GAMES_PER_MODE = 360;
const GAMES_PER_SLICE = 30;
const PAIRING_SEED_HYDRATED = 0x20260911;
const PAIRING_SEED_FRESH = 0x20260929;

let hasScheduledMovementCheck = false;
let isMovementCheckRunning = false;
let latestHydratedTeamsRef: MovementTeamsInput | null = null;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toSortedTeamArray(teams: MovementTeamsInput): Team[] {
  const arr = Array.isArray(teams)
    ? [...teams]
    : Object.values(teams as Readonly<Record<string, Team>>);
  return arr
    .filter((t): t is Team => Boolean(t && Array.isArray(t.roster)))
    .sort((a, b) => a.id.localeCompare(b.id));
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

function resetDisposableTeams(teams: Team[]): Record<string, Team> {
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
      if (isPitcherPlayerSafe(p)) {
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

function buildDeterministicPairings(
  teamCount: number,
  totalGames: number,
  seed: number,
): Array<{awayIdx: number; homeIdx: number; dayIdx: number}> {
  const rng = createMulberry32(seed);
  const gamesPerDay = Math.max(1, Math.floor(teamCount / 2));
  const pairings: Array<{awayIdx: number; homeIdx: number; dayIdx: number}> = [];
  const indices = Array.from({length: teamCount}, (_, i) => i);

  let dayIdx = 0;
  while (pairings.length < totalGames) {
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

function nextMacroTick(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Evaluates a synthetic 65 VELO / 65 CTRL RHP facing a neutral 67.5 average
 * RHB under neutral park factors (1.0/1.0) and neutral situational modifiers
 * using the exact PA model (`computeCalibratedPaProbs`), groundout cutoff
 * (`computeGroundoutCutoff` from `defenseEngine.ts`), and double-play formula
 * shared by `baseballEngine.ts` and `liveGameEngine.ts`.
 */
function evaluateSyntheticPitcherArchetype(
  archetype: string,
  movement: number,
): MovementArchetypeRow {
  const neutralBatterRating = LEAGUE_AVG_MOVEMENT; // 67.5
  const input: CalibratedPaInput = {
    batterContact: neutralBatterRating,
    batterPower: neutralBatterRating,
    batterSpeed: neutralBatterRating,
    batterBats: 'R',
    pitcherVelocity: 65,
    pitcherControl: 65,
    pitcherMovement: movement,
    pitcherThrows: 'R',
    fieldDefBabipModifier: 0,
    offenseEnv: 1.0,
    homeAdv: 0,
    isHomeBatting: false,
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

  setUseDerivedMovementForDev(false);
  const probs = computeCalibratedPaProbs(input);

  // Exact groundout cutoff from defenseEngine.ts (runner on 1st only, < 2 outs -> no sac fly)
  const groundoutShare = computeGroundoutCutoff(probs.pitcherMoveDelta);

  // Neutral natural infielder (68 effectiveDefense, 0 OOP error penalty)
  const groundoutErrRate = computeErrorChanceForFielder(
    {
      position: 'SS',
      playerId: 'synthetic_ss',
      name: 'Neutral SS',
      shortName: 'N. SS',
      lastName: 'SS',
      naturalPosition: 'SS',
      effectiveDefense: 68,
      errorRatePenalty: 0,
      status: 'natural',
    },
    'groundout',
  );

  // Exact double-play formula from baseballEngine.ts & liveGameEngine.ts
  const infieldDefBonus = ((68 - 68) / 100) * 0.06;
  const speedPenalty = ((neutralBatterRating - 64) / 100) * 0.075;
  const dpGivenGroundout = clamp(
    0.165 + infieldDefBonus + probs.pitcherMoveDelta * 0.025 - speedPenalty,
    0.1,
    0.26,
  );

  const bipOutProb = Math.max(
    0,
    1 -
      probs.kProb -
      probs.bbProb -
      probs.hbpProb -
      probs.hrProb -
      probs.hitInPlayProb,
  );
  const dpRatePerInPlayOut =
    groundoutShare * (1 - groundoutErrRate) * dpGivenGroundout;
  const dpRatePerPaSituation = bipOutProb * dpRatePerInPlayOut;

  return {
    archetype,
    velocity: 65,
    control: 65,
    movement,
    pitcherMoveDelta: Number(probs.pitcherMoveDelta.toFixed(4)),
    hrPct: Number((probs.hrProb * 100).toFixed(3)),
    babip: Number(probs.babip.toFixed(4)),
    groundoutSharePct: Number((groundoutShare * 100).toFixed(2)),
    dpGivenGroundoutPct: Number((dpGivenGroundout * 100).toFixed(2)),
    dpRatePerInPlayOutPct: Number((dpRatePerInPlayOut * 100).toFixed(3)),
    dpRatePerPaSituationPct: Number((dpRatePerPaSituation * 100).toFixed(3)),
  };
}

async function runModeSimulation(
  sourceTeams: Team[],
  pairings: Array<{awayIdx: number; homeIdx: number; dayIdx: number}>,
  useDerivedMovement: boolean,
  tag: string,
): Promise<MovementLeagueModeStats> {
  const clonedTeams = deepCloneTeams(sourceTeams);
  const teamsMap = resetDisposableTeams(clonedTeams);
  const gamesPerDay = Math.max(1, Math.floor(clonedTeams.length / 2));

  let totalPa = 0;
  let totalHr = 0;
  let totalGidp = 0;
  let totalRuns = 0;
  let lastRecoveredDay = -1;

  for (let start = 0; start < pairings.length; start += GAMES_PER_SLICE) {
    const end = Math.min(pairings.length, start + GAMES_PER_SLICE);

    setUseDerivedMovementForDev(useDerivedMovement);
    try {
      for (let i = start; i < end; i++) {
        const {awayIdx, homeIdx, dayIdx} = pairings[i];
        const awayTeam = clonedTeams[awayIdx];
        const homeTeam = clonedTeams[homeIdx];
        if (!awayTeam || !homeTeam) continue;

        const syntheticGame: ScheduledGame = {
          id: `dev_mov_${tag}_${useDerivedMovement ? 'drv' : 'real'}_${i}`,
          dateStr: '2026-06-15',
          dayIndex: dayIdx,
          awayTeamId: awayTeam.id,
          homeTeamId: homeTeam.id,
          played: false,
          awayScore: 0,
          homeScore: 0,
          innings: 9,
          highlights: [],
        };

        const box = simulateGame(syntheticGame, awayTeam, homeTeam, {
          userTeamId: '__dev_movement_none__',
          assistOn: false,
          keepDetailedBoxScore: false,
          isPostseason: false,
          isExhibition: false,
        });

        totalRuns += box.awayRuns + box.homeRuns;
        totalGidp += box.gidp ?? 0;
        for (const b of box.awayBatting) {
          totalPa += b.pa;
          totalHr += b.hr;
        }
        for (const b of box.homeBatting) {
          totalPa += b.pa;
          totalHr += b.hr;
        }

        if ((i + 1) % gamesPerDay === 0 && dayIdx !== lastRecoveredDay) {
          advancePitcherRest(teamsMap, dayIdx);
          lastRecoveredDay = dayIdx;
        }
      }
    } finally {
      setUseDerivedMovementForDev(false);
    }

    if (end < pairings.length) {
      await nextMacroTick();
    }
  }

  const games = Math.max(1, pairings.length);
  const safePa = Math.max(1, totalPa);
  return {
    games,
    totalPa,
    totalHr,
    totalGidp,
    totalRuns,
    hrPct: Number(((totalHr / safePa) * 100).toFixed(3)),
    gidpPerPaPct: Number(((totalGidp / safePa) * 100).toFixed(3)),
    gidpPerGame: Number((totalGidp / games).toFixed(3)),
    runsPerTeamPerGame: Number((totalRuns / (games * 2)).toFixed(4)),
  };
}

async function runLeagueBeforeAfter(
  label: string,
  teams: Team[],
  gamesPerMode: number,
  seed: number,
  tag: string,
): Promise<MovementLeagueBeforeAfter> {
  const pairings = buildDeterministicPairings(teams.length, gamesPerMode, seed);
  const derived = await runModeSimulation(teams, pairings, true, `${tag}_drv`);
  await nextMacroTick();
  const real = await runModeSimulation(teams, pairings, false, `${tag}_real`);

  return {
    label,
    derived,
    real,
    delta: {
      hrPctPts: Number((real.hrPct - derived.hrPct).toFixed(3)),
      gidpPerPaPctPts: Number((real.gidpPerPaPct - derived.gidpPerPaPct).toFixed(3)),
      gidpPerGame: Number((real.gidpPerGame - derived.gidpPerGame).toFixed(3)),
      runsPerTeamPerGame: Number(
        (real.runsPerTeamPerGame - derived.runsPerTeamPerGame).toFixed(4),
      ),
    },
  };
}

/**
 * Runs the one-time Pitcher Movement simulation verification suite:
 * 1. Contrasting 65/65 pitcher archetype check (`movement = 85` Sinkerballer vs
 *    `movement = 35` Flyball Arm facing a neutral 67.5 batter).
 * 2. Before/after comparison using `@internal setUseDerivedMovementForDev`
 *    (`derived` vs `real`) across BOTH:
 *    - (a) Current hydrated save (`teams` from active state, disposable clone)
 *    - (b) Newly generated disposable 30-team league (`createNewSeason`)
 */
export async function runMovementSimDevCheck(
  hydratedTeamsInput?: MovementTeamsInput | null,
  options?: {gamesPerMode?: number; force?: boolean},
): Promise<MovementSimDevCheckResult | null> {
  if (isMovementCheckRunning) return null;
  if (hasScheduledMovementCheck && !options?.force) return null;

  hasScheduledMovementCheck = true;
  isMovementCheckRunning = true;

  try {
    const gamesPerMode = Math.max(
      30,
      Math.round(options?.gamesPerMode ?? DEFAULT_GAMES_PER_MODE),
    );

    // 1. Contrasting 65/65 Pitcher Archetype Check (movement = 85 vs movement = 35)
    const sinkerballer = evaluateSyntheticPitcherArchetype(
      '65/65 Sinkerballer (MOV 85)',
      85,
    );
    const flyballArm = evaluateSyntheticPitcherArchetype(
      '65/65 Flyball Arm (MOV 35)',
      35,
    );

    const archetypeComparison = {
      sinkerballer,
      flyballArm,
      delta: {
        hrPctPts: Number((sinkerballer.hrPct - flyballArm.hrPct).toFixed(3)),
        babip: Number((sinkerballer.babip - flyballArm.babip).toFixed(4)),
        groundoutSharePctPts: Number(
          (
            sinkerballer.groundoutSharePct - flyballArm.groundoutSharePct
          ).toFixed(2),
        ),
        dpRatePerInPlayOutPctPts: Number(
          (
            sinkerballer.dpRatePerInPlayOutPct -
            flyballArm.dpRatePerInPlayOutPct
          ).toFixed(3),
        ),
        dpRatePerPaSituationPctPts: Number(
          (
            sinkerballer.dpRatePerPaSituationPct -
            flyballArm.dpRatePerPaSituationPct
          ).toFixed(3),
        ),
      },
    };

    console.debug(
      '[Movement Sim Verification] Contrasting 65/65 Pitchers (MOV 85 vs MOV 35 vs Neutral 67.5 Batter)',
      archetypeComparison,
    );

    await nextMacroTick();

    // 2a. Before/After on current hydrated save (disposable deep clone)
    const hydratedTeams = hydratedTeamsInput
      ? toSortedTeamArray(hydratedTeamsInput)
      : [];
    const hydratedSave =
      hydratedTeams.length >= 2
        ? await runLeagueBeforeAfter(
            `Hydrated Active Save (${gamesPerMode} games/mode)`,
            hydratedTeams,
            gamesPerMode,
            PAIRING_SEED_HYDRATED,
            'hyd',
          )
        : null;

    if (hydratedSave) {
      console.debug(
        '[Movement Sim Verification] Hydrated Save (Derived vs Real Movement)',
        hydratedSave,
      );
    }

    await nextMacroTick();

    // 2b. Before/After on a newly generated disposable league
    const freshSeason = createNewSeason('hbr');
    const freshTeams = toSortedTeamArray(freshSeason.teams);
    const newlyGeneratedLeague = await runLeagueBeforeAfter(
      `Newly Generated League (${gamesPerMode} games/mode)`,
      freshTeams,
      gamesPerMode,
      PAIRING_SEED_FRESH,
      'new',
    );

    console.debug(
      '[Movement Sim Verification] Newly Generated League (Derived vs Real Movement)',
      newlyGeneratedLeague,
    );

    const summary: MovementSimDevCheckResult = {
      archetypeComparison,
      hydratedSave,
      newlyGeneratedLeague,
    };

    console.debug('[Movement Sim Verification] Complete Summary', summary);
    return summary;
  } finally {
    setUseDerivedMovementForDev(false);
    isMovementCheckRunning = false;
  }
}

/**
 * Lazily triggers the Pitcher Movement simulation verification ONCE via
 * `setTimeout` and exposes `window.__runMovementSimDevCheck` for manual re-runs.
 */
export function scheduleMovementSimDevCheckOnce(
  teamsInput: MovementTeamsInput | null | undefined,
  delayMs = 1600,
): void {
  if (!teamsInput) return;
  const teams = toSortedTeamArray(teamsInput);
  if (teams.length < 2) return;

  latestHydratedTeamsRef = teamsInput;

  if (typeof window !== 'undefined') {
    window.__runMovementSimDevCheck = (gamesPerMode?: number) =>
      runMovementSimDevCheck(latestHydratedTeamsRef, {
        gamesPerMode,
        force: true,
      });
  }

  if (hasScheduledMovementCheck || isMovementCheckRunning) return;
  hasScheduledMovementCheck = true;

  setTimeout(() => {
    void runMovementSimDevCheck(latestHydratedTeamsRef, {force: true});
  }, Math.max(0, delayMs));
}
