import {
  advancePitcherRest,
  clampVal,
  SimDevPaResolvedEvent,
  SimDevStarterPulledEvent,
  simulateGame,
} from '../baseballEngine';
import type {Player, ScheduledGame, Team} from '../baseballTypes';
import {
  calibrateLogitIntercepts,
  CalibratedPaInput,
  CalibratedPaProbs,
  computeCalibratedPaProbs,
  LogitIntercepts,
  setTtoEnabledForDev,
  TTO_PASS_SHIFTS,
  TTO_STAMINA_DAMPEN_HIGH,
  TTO_STAMINA_DAMPEN_LOW,
} from './paOutcomeModel';
import {samplePlayingTimeMatchups, TeamsInput} from './paModelDevHarness';
import {getPitcherMovement} from './pitcherRatings';
import {isPitcherPlayerSafe} from './rosterLegality';

const WOBA_W_BB = 0.692;
const WOBA_W_HBP = 0.722;
const WOBA_W_1B = 0.885;
const WOBA_W_2B = 1.257;
const WOBA_W_3B = 1.592;
const WOBA_W_HR = 2.047;

const DEFAULT_AB_GAMES_PER_MODE = 5000;
const GAMES_PER_SLICE = 50;
const GRADIENT_SAMPLE_SIZE = 4000;
const CALIBRATION_SAMPLE_SIZE = 20000;

export interface StaminaDistSummary {
  count: number;
  min: number;
  mean: number;
  median: number;
  p75: number;
  p95: number;
  max: number;
  dampenLow: number;
  dampenHigh: number;
}

export interface PassWobaBucketSummary {
  pass: '1st' | '2nd' | '3rd' | '4th+';
  pa: number;
  woba: number;
  deltaVs1st: number;
}

export interface MatchedPitchGradientRow {
  label: string;
  pitchesByPass: [number, number, number, number];
  ttoOff: PassWobaBucketSummary[];
  ttoOn: PassWobaBucketSummary[];
}

export interface TtoModeSimStats {
  mode: 'TTO_OFF' | 'TTO_ON';
  games: number;
  totalPa: number;
  kPct: number;
  bbPct: number;
  hrPct: number;
  babip: number;
  runsPerTeamPerGame: number;
  starterStarts: number;
  starterAvgIp: number;
  starterCgCount: number;
  starterCgRatePct: number;
  startersPulledByPass: {
    '1st': number;
    '2nd': number;
    '3rd': number;
    '4th+': number;
    tto3rdPassHookCount: number;
  };
  starterRealizedByPass: PassWobaBucketSummary[];
}

export interface TtoDevCheckResult {
  staminaDistribution: StaminaDistSummary;
  ttoShiftConstants: typeof TTO_PASS_SHIFTS;
  matchedPitchGradients: MatchedPitchGradientRow[];
  passMixCalibration: {
    baselineIntercepts: LogitIntercepts;
    passMixIntercepts: LogitIntercepts;
    baselineAchieved: {k: number; bb: number; hr: number; hbp: number; babip: number};
    passMixAchieved: {k: number; bb: number; hr: number; hbp: number; babip: number};
  };
  simComparison: {
    ttoOff: TtoModeSimStats;
    ttoOn: TtoModeSimStats;
    deltaOnMinusOff: {
      kPctPts: number;
      bbPctPts: number;
      hrPctPts: number;
      babip: number;
      runsPerTeamPerGame: number;
      starterAvgIp: number;
      starterCgRatePctPts: number;
      pass2WobaDeltaVs1st: number;
      pass3WobaDeltaVs1st: number;
    };
  };
}

declare global {
  interface Window {
    __runTtoDevCheck?: (
      gamesPerMode?: number,
    ) => Promise<TtoDevCheckResult | null>;
  }
}

let hasScheduledTtoDevCheck = false;
let isTtoDevCheckRunning = false;
let latestTeamsRef: TeamsInput | null = null;

const PASS_LABELS: readonly ['1st', '2nd', '3rd', '4th+'] = [
  '1st',
  '2nd',
  '3rd',
  '4th+',
];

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

function nextMacroTick(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function computeStarterStaminaDistribution(teams: Team[]): StaminaDistSummary {
  const vals: number[] = [];
  for (const team of teams) {
    for (const p of team.roster) {
      if (p.role === 'SP' && typeof p.stamina === 'number' && Number.isFinite(p.stamina)) {
        vals.push(p.stamina);
      }
    }
  }
  vals.sort((a, b) => a - b);
  if (vals.length === 0) {
    return {
      count: 0,
      min: 0,
      mean: 0,
      median: 0,
      p75: 0,
      p95: 0,
      max: 0,
      dampenLow: TTO_STAMINA_DAMPEN_LOW,
      dampenHigh: TTO_STAMINA_DAMPEN_HIGH,
    };
  }
  const sum = vals.reduce((acc, v) => acc + v, 0);
  const pct = (q: number) => vals[Math.min(vals.length - 1, Math.floor(q * (vals.length - 1)))];
  return {
    count: vals.length,
    min: vals[0],
    mean: Number((sum / vals.length).toFixed(2)),
    median: pct(0.5),
    p75: pct(0.75),
    p95: pct(0.95),
    max: vals[vals.length - 1],
    dampenLow: TTO_STAMINA_DAMPEN_LOW,
    dampenHigh: TTO_STAMINA_DAMPEN_HIGH,
  };
}

function expectedWobaFromProbs(probs: CalibratedPaProbs): number {
  const p3B = clampVal(0.02 + probs.batterSpeedDelta * 0.022, 0.005, 0.06);
  const p2B = clampVal(
    0.205 + probs.batterPowerDelta * 0.065 + probs.batterSpeedDelta * 0.025,
    0.11,
    0.32,
  );
  const p1B = Math.max(0, 1 - p2B - p3B);
  const avgNonHrHitWeight = p1B * WOBA_W_1B + p2B * WOBA_W_2B + p3B * WOBA_W_3B;
  return (
    probs.bbProb * WOBA_W_BB +
    probs.hbpProb * WOBA_W_HBP +
    probs.hrProb * WOBA_W_HR +
    probs.hitInPlayProb * avgNonHrHitWeight
  );
}

function sampleStarterMatchups(
  teams: Team[],
  sampleCount: number,
  seed = 0x20261105,
): Array<{
  batter: Player;
  starter: Player;
  isHomeBatting: boolean;
  pitchBudget: number;
}> {
  const rng = createMulberry32(seed);
  const battersByTeam = teams.map((t) => {
    const starters = t.roster.filter(
      (p) => !isPitcherPlayerSafe(p) && p.lineupSlot !== null,
    );
    return starters.length > 0
      ? starters
      : t.roster.filter((p) => !isPitcherPlayerSafe(p));
  });
  const spsByTeam = teams.map((t) => {
    const rot = t.roster.filter((p) => p.role === 'SP' && p.rotationSlot !== null);
    return rot.length > 0 ? rot : t.roster.filter((p) => p.role === 'SP');
  });

  const pairs: Array<{
    batter: Player;
    starter: Player;
    isHomeBatting: boolean;
    pitchBudget: number;
  }> = [];

  const n = teams.length;
  for (let i = 0; i < sampleCount; i++) {
    const batTeamIdx = Math.floor(rng() * n);
    let pitchTeamIdx = Math.floor(rng() * (n - 1));
    if (pitchTeamIdx >= batTeamIdx) pitchTeamIdx += 1;

    const batters = battersByTeam[batTeamIdx];
    const sps = spsByTeam[pitchTeamIdx];
    if (!batters?.length || !sps?.length) continue;

    const batter = batters[Math.floor(rng() * batters.length)];
    const starter = sps[Math.floor(rng() * sps.length)];
    const pitchBudget = clampVal(
      Math.round(76 + (starter.stamina - 40) * 0.52),
      82,
      105,
    );
    pairs.push({
      batter,
      starter,
      isHomeBatting: rng() < 0.5,
      pitchBudget,
    });
  }
  return pairs;
}

function evaluateGradientSchedule(
  pairs: ReturnType<typeof sampleStarterMatchups>,
  pitchesByPass: [number, number, number, number],
  ttoEffect: number,
): PassWobaBucketSummary[] {
  const sums: [number, number, number, number] = [0, 0, 0, 0];
  const n = Math.max(1, pairs.length);

  for (let pass = 0; pass < 4; pass++) {
    const pitchesThrown = pitchesByPass[pass];
    let wobaSum = 0;
    for (let i = 0; i < pairs.length; i++) {
      const {batter, starter, isHomeBatting, pitchBudget} = pairs[i];
      const rawControl =
        typeof starter.control === 'number' && Number.isFinite(starter.control)
          ? starter.control
          : starter.velocity;
      const input: CalibratedPaInput = {
        batterContact: batter.contact,
        batterPower: batter.power,
        batterSpeed: batter.speed,
        batterBats: batter.bats,
        pitcherVelocity: starter.velocity,
        pitcherControl: rawControl,
        pitcherMovement: getPitcherMovement(starter),
        pitcherThrows: starter.throws,
        fieldDefBabipModifier: 0,
        offenseEnv: 1.0,
        homeAdv: 0.04,
        isHomeBatting,
        fatigueMult: 1.0,
        pitchesThrown,
        pitchBudget,
        medicalFatigueScale: 1.0,
        relieverPenalties: null,
        batterSituationalMod: 0,
        pitcherSituationalMod: 0,
        hittingCoachAvgMod: 0,
        pitchingCoachEdge: 0,
        isExhibition: true,
        parkHrFactor: 1.0,
        parkBabipFactor: 1.0,
        timesFacedPitcher: pass,
        ttoEffect,
        pitcherStaminaRating: starter.stamina,
      };
      wobaSum += expectedWobaFromProbs(computeCalibratedPaProbs(input));
    }
    sums[pass] = wobaSum / n;
  }

  const base = sums[0];
  return [0, 1, 2, 3].map((p) => ({
    pass: PASS_LABELS[p],
    pa: pairs.length,
    woba: Number(sums[p].toFixed(4)),
    deltaVs1st: Number((sums[p] - base).toFixed(4)),
  }));
}

function buildMatchedPitchGradients(teams: Team[]): MatchedPitchGradientRow[] {
  const pairs = sampleStarterMatchups(teams, GRADIENT_SAMPLE_SIZE);
  const schedules: Array<{
    label: string;
    pitchesByPass: [number, number, number, number];
  }> = [
    {label: 'Matched Pitch Count (45P)', pitchesByPass: [45, 45, 45, 45]},
    {label: 'Matched Pitch Count (65P)', pitchesByPass: [65, 65, 65, 65]},
    {label: 'Matched Pitch Count (85P)', pitchesByPass: [85, 85, 85, 85]},
    {
      label: 'Typical Pass Pitch Counts (18P / 52P / 82P / 100P)',
      pitchesByPass: [18, 52, 82, 100],
    },
  ];

  setTtoEnabledForDev(true);
  return schedules.map(({label, pitchesByPass}) => ({
    label,
    pitchesByPass,
    ttoOff: evaluateGradientSchedule(pairs, pitchesByPass, 0),
    ttoOn: evaluateGradientSchedule(pairs, pitchesByPass, 1.0),
  }));
}

function buildDeterministicGamePairings(
  teamCount: number,
  totalGames: number,
  seed = 0x20261201,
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

async function runModeTtoSimulation(
  sourceTeams: Team[],
  pairings: Array<{awayIdx: number; homeIdx: number; dayIdx: number}>,
  ttoEnabled: boolean,
): Promise<TtoModeSimStats> {
  const clonedTeams = deepCloneTeams(sourceTeams);
  const teamsMap = resetDisposableTeams(clonedTeams);
  const gamesPerDay = Math.max(1, Math.floor(clonedTeams.length / 2));

  let totalPa = 0;
  let totalAb = 0;
  let totalH = 0;
  let totalHr = 0;
  let totalBb = 0;
  let totalSo = 0;
  let totalSf = 0;
  let totalRuns = 0;

  let starterStarts = 0;
  let starterOuts = 0;
  let starterCgCount = 0;

  const pulledCounts: [number, number, number, number] = [0, 0, 0, 0];
  let tto3rdPassHookCount = 0;

  const starterPassPa: [number, number, number, number] = [0, 0, 0, 0];
  const starterPassWobaNum: [number, number, number, number] = [0, 0, 0, 0];

  const onDevPaResolved = (ev: SimDevPaResolvedEvent) => {
    if (!ev.isStarter) return;
    const idx = ev.passIdx;
    starterPassPa[idx] += 1;
    switch (ev.outcome) {
      case 'BB':
        starterPassWobaNum[idx] += WOBA_W_BB;
        break;
      case 'HBP':
        starterPassWobaNum[idx] += WOBA_W_HBP;
        break;
      case '1B':
        starterPassWobaNum[idx] += WOBA_W_1B;
        break;
      case '2B':
        starterPassWobaNum[idx] += WOBA_W_2B;
        break;
      case '3B':
        starterPassWobaNum[idx] += WOBA_W_3B;
        break;
      case 'HR':
        starterPassWobaNum[idx] += WOBA_W_HR;
        break;
      default:
        break;
    }
  };

  const onDevStarterPulled = (ev: SimDevStarterPulledEvent) => {
    pulledCounts[ev.passIdx] += 1;
    if (ev.reason === 'tto_3rd_pass') {
      tto3rdPassHookCount += 1;
    }
  };

  let lastRecoveredDay = -1;

  for (let start = 0; start < pairings.length; start += GAMES_PER_SLICE) {
    const end = Math.min(pairings.length, start + GAMES_PER_SLICE);

    setTtoEnabledForDev(ttoEnabled);
    try {
      for (let i = start; i < end; i++) {
        const {awayIdx, homeIdx, dayIdx} = pairings[i];
        const awayTeam = clonedTeams[awayIdx];
        const homeTeam = clonedTeams[homeIdx];
        if (!awayTeam || !homeTeam) continue;

        const syntheticGame: ScheduledGame = {
          id: `dev_tto_${ttoEnabled ? 'on' : 'off'}_${i}`,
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
          userTeamId: '__dev_tto_none__',
          assistOn: false,
          keepDetailedBoxScore: false,
          isPostseason: false,
          isExhibition: false,
          onDevPaResolved,
          onDevStarterPulled,
        });

        totalRuns += box.awayRuns + box.homeRuns;
        for (const b of box.awayBatting) {
          totalPa += b.pa;
          totalAb += b.ab;
          totalH += b.h;
          totalHr += b.hr;
          totalBb += b.bb;
          totalSo += b.so;
          totalSf += b.sf ?? 0;
        }
        for (const b of box.homeBatting) {
          totalPa += b.pa;
          totalAb += b.ab;
          totalH += b.h;
          totalHr += b.hr;
          totalBb += b.bb;
          totalSo += b.so;
          totalSf += b.sf ?? 0;
        }

        if (box.awayPitching.length > 0) {
          starterStarts += 1;
          starterOuts += box.awayPitching[0].outs;
          if (box.awayPitching.length === 1) starterCgCount += 1;
        }
        if (box.homePitching.length > 0) {
          starterStarts += 1;
          starterOuts += box.homePitching[0].outs;
          if (box.homePitching.length === 1) starterCgCount += 1;
        }

        if ((i + 1) % gamesPerDay === 0 && dayIdx !== lastRecoveredDay) {
          advancePitcherRest(teamsMap, dayIdx);
          lastRecoveredDay = dayIdx;
        }
      }
    } finally {
      setTtoEnabledForDev(true);
    }

    if (end < pairings.length) {
      await nextMacroTick();
    }
  }

  const safePa = Math.max(1, totalPa);
  const babipDenom = Math.max(1, totalAb - totalSo - totalHr + totalSf);
  const babipNum = Math.max(0, totalH - totalHr);
  const safeStarts = Math.max(1, starterStarts);

  const passWobas = [0, 1, 2, 3].map((idx) =>
    starterPassPa[idx] > 0 ? starterPassWobaNum[idx] / starterPassPa[idx] : 0,
  );
  const basePassWoba = passWobas[0];

  return {
    mode: ttoEnabled ? 'TTO_ON' : 'TTO_OFF',
    games: pairings.length,
    totalPa,
    kPct: Number(((totalSo / safePa) * 100).toFixed(3)),
    bbPct: Number(((totalBb / safePa) * 100).toFixed(3)),
    hrPct: Number(((totalHr / safePa) * 100).toFixed(3)),
    babip: Number((babipNum / babipDenom).toFixed(4)),
    runsPerTeamPerGame: Number(
      (totalRuns / Math.max(1, pairings.length * 2)).toFixed(4),
    ),
    starterStarts,
    starterAvgIp: Number((starterOuts / 3 / safeStarts).toFixed(3)),
    starterCgCount,
    starterCgRatePct: Number(((starterCgCount / safeStarts) * 100).toFixed(2)),
    startersPulledByPass: {
      '1st': pulledCounts[0],
      '2nd': pulledCounts[1],
      '3rd': pulledCounts[2],
      '4th+': pulledCounts[3],
      tto3rdPassHookCount,
    },
    starterRealizedByPass: [0, 1, 2, 3].map((idx) => ({
      pass: PASS_LABELS[idx],
      pa: starterPassPa[idx],
      woba: Number(passWobas[idx].toFixed(4)),
      deltaVs1st: Number((passWobas[idx] - basePassWoba).toFixed(4)),
    })),
  };
}

/**
 * Executes the non-blocking Times-Through-the-Order (TTO) calibration & 5,000-game
 * A/B verification suite (always restoring `setTtoEnabledForDev(true)` in `finally`).
 */
export async function runTtoDevCheck(
  teamsInput: TeamsInput,
  options?: {gamesPerMode?: number; force?: boolean},
): Promise<TtoDevCheckResult | null> {
  const teams = toSortedTeamArray(teamsInput);
  if (teams.length < 2) return null;
  if (isTtoDevCheckRunning) return null;
  if (hasScheduledTtoDevCheck && !options?.force) return null;

  hasScheduledTtoDevCheck = true;
  isTtoDevCheckRunning = true;

  try {
    const gamesPerMode = Math.max(
      50,
      Math.round(options?.gamesPerMode ?? DEFAULT_AB_GAMES_PER_MODE),
    );

    const staminaDistribution = computeStarterStaminaDistribution(teams);
    console.debug(
      '[TTO Verification] Starter Stamina Distribution & Dampening Anchors',
      staminaDistribution,
    );

    const matchedPitchGradients = buildMatchedPitchGradients(teams);
    console.debug(
      '[TTO Verification] Matched-Pitch-Count & Typical-Pitch Expected wOBA Gradients (TTO Off vs On)',
      matchedPitchGradients,
    );

    await nextMacroTick();

    // Realistic pass-mix calibration (45% 1st / 33% 2nd / 20% 3rd / 2% 4th+) vs baseline
    setTtoEnabledForDev(true);
    const baselineMatchups = samplePlayingTimeMatchups(
      teams,
      CALIBRATION_SAMPLE_SIZE,
      0x20261111,
      false,
    );
    const passMixMatchups = samplePlayingTimeMatchups(
      teams,
      CALIBRATION_SAMPLE_SIZE,
      0x20261111,
      true,
    );
    const baselineCal = calibrateLogitIntercepts(baselineMatchups);
    const passMixCal = calibrateLogitIntercepts(passMixMatchups);
    const passMixCalibration = {
      baselineIntercepts: baselineCal.intercepts,
      passMixIntercepts: passMixCal.intercepts,
      baselineAchieved: baselineCal.achieved,
      passMixAchieved: passMixCal.achieved,
    };
    console.debug(
      '[TTO Verification] Realistic Pass-Mix Intercept Calibration (45/33/20/2)',
      passMixCalibration,
    );

    await nextMacroTick();

    // 5,000-game A/B simulation (TTO Off vs TTO On) on disposable deep-cloned teams
    const pairings = buildDeterministicGamePairings(teams.length, gamesPerMode);
    const ttoOff = await runModeTtoSimulation(teams, pairings, false);
    await nextMacroTick();
    const ttoOn = await runModeTtoSimulation(teams, pairings, true);

    const simComparison = {
      ttoOff,
      ttoOn,
      deltaOnMinusOff: {
        kPctPts: Number((ttoOn.kPct - ttoOff.kPct).toFixed(3)),
        bbPctPts: Number((ttoOn.bbPct - ttoOff.bbPct).toFixed(3)),
        hrPctPts: Number((ttoOn.hrPct - ttoOff.hrPct).toFixed(3)),
        babip: Number((ttoOn.babip - ttoOff.babip).toFixed(4)),
        runsPerTeamPerGame: Number(
          (ttoOn.runsPerTeamPerGame - ttoOff.runsPerTeamPerGame).toFixed(4),
        ),
        starterAvgIp: Number(
          (ttoOn.starterAvgIp - ttoOff.starterAvgIp).toFixed(3),
        ),
        starterCgRatePctPts: Number(
          (ttoOn.starterCgRatePct - ttoOff.starterCgRatePct).toFixed(2),
        ),
        pass2WobaDeltaVs1st: ttoOn.starterRealizedByPass[1]?.deltaVs1st ?? 0,
        pass3WobaDeltaVs1st: ttoOn.starterRealizedByPass[2]?.deltaVs1st ?? 0,
      },
    };

    console.debug(
      `[TTO Verification] ${gamesPerMode}-Game A/B Simulation (TTO Off vs TTO On)`,
      simComparison,
    );

    const result: TtoDevCheckResult = {
      staminaDistribution,
      ttoShiftConstants: TTO_PASS_SHIFTS,
      matchedPitchGradients,
      passMixCalibration,
      simComparison,
    };
    console.debug('[TTO Verification] Complete Summary', result);
    return result;
  } finally {
    setTtoEnabledForDev(true);
    isTtoDevCheckRunning = false;
  }
}

/**
 * Lazily schedules the TTO verification check ONCE after initial render and
 * exposes `window.__runTtoDevCheck` for manual re-runs without blocking UI.
 */
export function scheduleTtoDevCheckOnce(
  teamsInput: TeamsInput | null | undefined,
  delayMs = 2400,
): void {
  if (!teamsInput) return;
  const teams = toSortedTeamArray(teamsInput);
  if (teams.length < 2) return;

  latestTeamsRef = teamsInput;

  if (typeof window !== 'undefined') {
    window.__runTtoDevCheck = (gamesPerMode?: number) => {
      if (!latestTeamsRef) return Promise.resolve(null);
      return runTtoDevCheck(latestTeamsRef, {gamesPerMode, force: true});
    };
  }

  if (hasScheduledTtoDevCheck || isTtoDevCheckRunning) return;
  hasScheduledTtoDevCheck = true;

  setTimeout(() => {
    if (!latestTeamsRef) return;
    void runTtoDevCheck(latestTeamsRef, {force: true});
  }, Math.max(0, delayMs));
}
