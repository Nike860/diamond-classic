import {
  ALL_STAR_DAY,
  ALL_STAR_DAY_INDEX,
  BALLPARK_PARK_FACTORS,
  ClubArchetype,
  DEFAULT_OWNER_MANDATE,
  DivisionName,
  DRAFT_DAY_INDEX,
  DRAFT_PROSPECTS_RELEASE_DAY_INDEX,
  FRANCHISE_BLUEPRINTS,
  getConfig,
  getEffectiveParkFactors,
  getParkEffectsMultiplier,
  getTtoEffectMultiplier,
  LeagueId,
  lookupBallparkFactors,
  MIN_PRO_HITTERS,
  MIN_PRO_PITCHERS,
  REGULAR_SEASON_GAMES,
  SEASON_YEAR,
  TRADE_DEADLINE_DAY_INDEX,
} from './constants';
import {
  applyDailyHitterStaminaUpdate,
  buildActiveFielderDefCandidates,
  createInitialAiManagerState,
  evaluateCpuBlowoutYouthSub,
  evaluateCpuDefensiveReplacement,
  evaluateCpuPinchHitDecision,
  evaluateCpuPinchRunDecision,
  getPlayerDefenseSafe,
  hydrateSeasonAiManager,
  isPitcherPlayer,
  resetAiManagerForNewSeason,
  runPostDayCpuManagers,
  runPreGameCpuManagers,
} from './aiManagerEngine';
import {
  autoOptimizeFullLineupAndDefense,
  buildOptimalDefensiveAssignments,
  computeErrorChanceForFielder,
  computePositionPlayerOverall,
  computeTeamDefenseProfile,
  generatePositionWeightedDefense,
  getSafePlayerDefense,
  hydrateSeasonDefense,
  resolveFielderFromDefenseProfile,
  rollBattedBallOutType,
  syncTeamDefensiveAssignments,
} from './defenseEngine';
import {
  activateDraftIfReady,
  advanceDailyProspectScouting,
  assignJerseyNumber,
  autoSimRemainingDraft,
  computePlayerPotential,
  computeScoutingGrade,
  createEmptyMinorStats,
  createEmptyUpcomingDraft,
  createMinorClubName,
  generateEthnicName,
  generateInitialMinorRosterForTeam,
  getPendingScoutingReadyAlert,
  pickRandomEthnicity,
  populateDraftProspectsIfReady,
  simulateDailyMinorLeagueGames,
} from './draftAndMinorsEngine';
import {
  processDailyStaffInsights,
  resetStaffInsightsForNewSeason,
} from './staffInsightsEngine';
import {
  advancePlayerContractOneSeason,
  applyPulseDelta,
  assignInitialTeamContracts,
  clearPlayerContractForFreeAgency,
  createInitialBallparkState,
  createInitialFranchisePulse,
  createInitialTeamFinances,
  formatCreditsM,
  generateFreeAgentPool,
  getTeamPayroll,
  processDailyLeagueOperatingCosts,
  processRegularSeasonGameFinancials,
  round1,
  setPlayerFreshContract,
} from './franchiseEngine';
import {
  archiveCompletedSeason,
  createEmptyCareerStats,
  createEmptyPlayerAwards,
  createInitialLeagueRecordBook,
  evaluateAndUpdateLeagueRecords,
  foldSeasonStatsAndProcessRetirements,
  hydrateSeasonHistoryAndRecords,
} from './historyAndRecordsEngine';
import {
  computeStaffModifiers,
  createNeutralStaff,
  generateStaffMarket,
  generateTeamStaff,
  getTeamStaffList,
  isPlayerInjured,
  maybeRollRelieverOveruseInjury,
  processDailyInjuriesAndRecovery,
  processDailyMlbDevelopmentTicks,
  processEndOfSeasonStaffChanges,
  recalcPlayerOverall,
} from './staffEngine';
import {
  applyRelieverOutingFatigue,
  applyStarterOutingFatigue,
  computeInGameRelieverEffectiveStamina,
  computeLeverageIndex,
  computeRelieverFatiguePenalties,
  computeRelieverPitchBudget,
  getPitcherStamina,
  getRelieverStamina,
  hydrateSeasonBullpenFatigue,
  recoverRelieversAfterDay,
  resetAllBullpenStamina,
  selectNextRelieverTopDown,
  shouldBringInCloserForSave,
  syncTeamBullpenOrder,
} from './utils/bullpenFatigue';
import {
  CalibratedPaInput,
  CalibratedPaProbs,
  computeCalibratedHbpProb,
  computeCalibratedPaProbs,
  evaluateAiPitchingHook,
  getPlatoonSplitMod as computePlatoonSplitMod,
  MAX_PA_ON_BASE_PROB,
} from './utils/paOutcomeModel';
import {
  createInitialDilemmaState,
  evaluateDailyDilemmaTrigger,
  hydrateSeasonDilemmaState,
  resetDilemmaStateForNewSeason,
} from './dilemmaEngine';
import {
  acceptGMContractOffer,
  createInitialGMProfile,
  evaluatePeriodicWLPerception,
  hydrateSeasonGMProfile,
  processEndOfSeasonGMCareer,
  recordPostseasonSeriesPerception,
  resetGMSeasonTrackersForNewSeason,
} from './gmCareerEngine';
import {
  advanceMVPVoterPanelForNextSeason,
  announceMvpPanelUnlockIfReady,
  createInitialMVPVoterPanel,
  finalizeSeasonMVPBallots,
  hydrateSeasonMVPVoterPanel,
} from './mvpVoterEngine';
import {
  CompletedDayGameSnapshot,
  createInitialLeagueWireState,
  evaluateDailyCareerMilestonesToWire,
  evaluateDailyStandoutGameMoment,
  hydrateSeasonLeagueWire,
  processDailyLeagueWireEvents,
  publishDraftRecapToWireIfNeeded,
  publishExpiringContractsInboxNotification,
  publishLeagueAlertToWire,
  resetLeagueWireForNewSeason,
} from './leagueWireEngine';
import {
  recordGameStreaks,
  resetPlayerSeasonStreaks,
} from './careerMilestoneEngine';
import {
  ensureSeasonTasks,
  ensureTrainingPoints,
  recordGameForTasks,
  recordSeasonMilestone,
} from './trainingPointsEngine';
import {
  recordPlayoffSeriesResult,
  snapshotSeasonSeries,
} from './rivalryEngine';
import {
  advanceDraftPicksForNextSeason,
  generateInitialDraftPicks,
} from './tradeEngine';
import {
  applyAllStarFanSentimentBoost,
  applyOffseasonFanSentimentAdjustment,
  applyOffseasonStaffFanSentimentAdjustment,
  hydrateSeasonFanSentiment,
  initializeFreeAgentsFanSentiment,
  initializeStaffMarketFanSentiment,
  initializeTeamFanSentiment,
  initializeTeamStaffFanSentiment,
  processPeriodicStaffFanSentiment,
  processWeeklyPlayerFanSentiment,
  updateFanSentimentAfterGame,
} from './utils/fanSentiment';
import {
  computeHitterStats,
  computeLeagueHitterWoba,
  formatRate,
  formatRC,
  formatWAR,
  hydrateSeasonHitterStats,
} from './utils/hitterStats';
import {getPlayerParkRunFactor} from './utils/parkWar';
import {
  computePitcherOverall,
  generatePitcherMovement,
  getPitcherMovement,
} from './utils/pitcherRatings';
import {
  ComputedPitcherStats,
  computeLeaguePitcherEra,
  computePitcherStats,
  formatBAA,
  formatERA,
  formatFIP,
  formatIP,
  formatPitcherWAR,
  formatRate2,
  hydrateSeasonPitcherStats,
} from './utils/pitcherStats';
import {
  accumulatePlayoffBatting,
  accumulatePlayoffPitching,
  createEmptyCareerPlayoffStats,
  pushUniqueYear,
} from './utils/playerAccolades';
import {
  MAX_ACTIVE_ROTATION_SLOTS,
  normalizePitchingStaffSlotsPreserveRoles,
  partitionPitchingStaff,
  rotateStartingRotationAfterStart,
} from './utils/rosterLegality';
import {assignDistinctPortraitSeedsForGroup} from './utils/portraitEngine';
import {
  recordPotgAwardOnTeams,
  selectPlayerOfTheGameFromBoxScore,
} from './utils/potgEngine';
import {
  evaluateLeagueAwards,
  resetLeagueAwardsForNewSeason,
} from './utils/leagueAwardsEngine';
import {
  captureTeamWeeklyDevSnapshots,
  evaluateWeeklyPlayerDevelopment,
  resetWeeklyDevReportsForNewSeason,
} from './utils/weeklyDevReportEngine';
import type {
  AllStarRosterEntry,
  AllStarState,
  BattingStats,
  BoxScore,
  BoxScoreBatterLine,
  BoxScorePitcherLine,
  CalendarDay,
  DilemmaEvent,
  FieldPosition,
  GameHighlightTag,
  ParkFactors,
  PitchingStats,
  Player,
  PlayoffSeries,
  Position,
  PostseasonRound,
  ScheduledGame,
  SeasonState,
  StandingRow,
  Team,
} from './baseballTypes';

export {
  BALLPARK_PARK_FACTORS,
  computeCalibratedPaProbs,
  getEffectiveParkFactors,
  getParkEffectsMultiplier,
  getTtoEffectMultiplier,
  lookupBallparkFactors,
  MAX_PA_ON_BASE_PROB,
};
export type {CalibratedPaInput, CalibratedPaProbs, ParkFactors};

// ============================================================================
// UTILITY & FORMATTING HELPERS
// ============================================================================

export function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Computes the handedness platoon split modifier for a batter vs. pitcher matchup.
 * Safely defaults missing `batter?.bats` and `pitcher?.throws` to `'R'`.
 * - `+0.03` when the batter has the platoon advantage (`L` vs `R`, `R` vs `L`, or switch `'S'` vs either)
 * - `-0.02` when it is a same-hand matchup (`L` vs `L`, `R` vs `R`)
 */
export function getPlatoonSplitMod(
  batter?: Pick<Player, 'bats'> | null,
  pitcher?: Pick<Player, 'throws'> | null,
): number {
  return computePlatoonSplitMod(batter, pitcher);
}

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randNormal(mean: number, std: number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return mean + z * std;
}

export function velocityToMph(velocityRating: number): string {
  const mph = 86 + ((clampVal(velocityRating, 20, 99) - 20) / 79) * 15;
  return mph.toFixed(1);
}

export function formatAvg(h: number, ab: number): string {
  if (ab <= 0) return '.000';
  const val = h / ab;
  if (val >= 1) return '1.000';
  return val.toFixed(3).replace(/^0/, '');
}

export function computeObp(b: BattingStats): number {
  const sf = typeof b.sf === 'number' && Number.isFinite(b.sf) ? b.sf : 0;
  const hbp = typeof b.hbp === 'number' && Number.isFinite(b.hbp) ? b.hbp : 0;
  const denom = b.ab + b.bb + hbp + sf;
  if (denom <= 0) return 0;
  return (b.h + b.bb + hbp) / denom;
}

export function formatObp(b: BattingStats): string {
  const val = computeObp(b);
  if (val >= 1) return '1.000';
  return val.toFixed(3).replace(/^0/, '');
}

export function computeSlg(b: BattingStats): number {
  if (b.ab <= 0) return 0;
  const singles = Math.max(0, b.h - b.doubles - b.triples - b.hr);
  const tb = singles + 2 * b.doubles + 3 * b.triples + 4 * b.hr;
  return tb / b.ab;
}

export function formatSlg(b: BattingStats): string {
  const val = computeSlg(b);
  if (val >= 1) return val.toFixed(3);
  return val.toFixed(3).replace(/^0/, '');
}

export function computeOps(b: BattingStats): number {
  return computeObp(b) + computeSlg(b);
}

export function formatOps(b: BattingStats): string {
  const ops = computeOps(b);
  if (ops >= 1) return ops.toFixed(3);
  return ops.toFixed(3).replace(/^0/, '');
}

export function formatIp(outs: number): string {
  const whole = Math.floor(outs / 3);
  const rem = outs % 3;
  return `${whole}.${rem}`;
}

export function computeEra(p: PitchingStats): number {
  if (p.outs <= 0) return p.er > 0 ? 99.99 : 0;
  return (p.er * 27) / p.outs;
}

export function formatEra(p: PitchingStats): string {
  if (p.outs <= 0) return p.er > 0 ? '99.99' : '0.00';
  return computeEra(p).toFixed(2);
}

export function computeWhip(p: PitchingStats): number {
  if (p.outs <= 0) return 0;
  return ((p.bb + p.h) * 3) / p.outs;
}

export function formatWhip(p: PitchingStats): string {
  if (p.outs <= 0) return '0.00';
  return computeWhip(p).toFixed(2);
}

export function formatPct(w: number, l: number): string {
  const g = w + l;
  if (g === 0) return '.000';
  const pct = w / g;
  if (pct >= 1) return '1.000';
  return pct.toFixed(3).replace(/^0/, '');
}

export function formatGb(gb: number): string {
  if (gb <= 0) return '—';
  return Number.isInteger(gb) ? `${gb}.0` : gb.toFixed(1);
}

export function formatDateReadable(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatMonthYear(monthIndex: number, year: number): string {
  const dt = new Date(year, monthIndex, 1);
  return dt.toLocaleDateString('en-US', {month: 'long', year: 'numeric'});
}

export function shortName(fullName: string): string {
  const parts = fullName.split(' ');
  if (parts.length < 2) return fullName;
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}

export interface PaPitchContext {
  batterId?: string;
  batterContact?: number;
  batterPower?: number;
  batterSpeed?: number;
  pitcherControl?: number;
  /** Probability mass of balls in play for this PA (1 - pSO - pBB - pHBP) */
  bipPoolProb?: number;
  /** Relief pitcher freshness tier (elevates wild/0-0 HBP likelihood when Tired/Gassed) */
  relieverTier?: 'FRESH' | 'READY' | 'TIRED' | 'GASSED';
}

export interface PaPitchBreakdown {
  pitches: number;
  strikes: number;
  balls: number;
  isFirstPitch: boolean;
}

export interface FirstPitchSwingProfile {
  aggressiveness: number; // 0.05..0.96 (high = aggressive free-swinger, low = patient)
  firstPitchStrikeProb: number;
  swingOnStrike00: number;
  swingOnBall00: number;
  fairInPlayOnSwing: number;
  unconditionalOnePitchBipProb: number; // ~0.05..0.14 (league avg ~0.106)
  conditionalOnePitchGivenBip: number; // ~0.07..0.24 (league avg ~0.155)
}

function hashBatterPlatePatience(batterId?: string): number {
  if (!batterId) return 0;
  let h = 2166136261;
  for (let i = 0; i < batterId.length; i++) {
    h ^= batterId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Symmetric triangular distribution in [-1, +1] centered at 0
  const u1 = ((h >>> 0) % 1000) / 1000;
  const u2 = ((((h >>> 10) ^ (h >>> 20)) >>> 0) % 1000) / 1000;
  return u1 + u2 - 1;
}

/**
 * Computes rare Hit-By-Pitch (HBP) probability per PA (~0.75% baseline across all counts,
 * clamped strictly to [0.002, 0.018]), weighted higher when pitcher control is low or a
 * reliever is Tired/Gassed.
 */
export function computeHbpProbability(
  effectiveControl: number,
  relieverTier?: 'FRESH' | 'READY' | 'TIRED' | 'GASSED',
): number {
  return computeCalibratedHbpProb(effectiveControl, relieverTier);
}

/**
 * Computes each batter's 0-0 first-pitch swing & fair-ball-in-play profile from
 * live batter attributes (contact, power, speed) + deterministic plate discipline
 * and pitcher command, calibrated so ~10%–12% of all PAs resolve in 1 pitch (1P)
 * (~10%–14% for aggressive contact hitters, ~5%–8% for patient hitters).
 */
export function computeFirstPitchSwingProfile(
  ctx?: PaPitchContext,
): FirstPitchSwingProfile {
  const contact = ctx?.batterContact ?? 70;
  const power = ctx?.batterPower ?? 70;
  const speed = ctx?.batterSpeed ?? 64;
  const pitcherControl = ctx?.pitcherControl ?? 67;

  const contactNorm = clampVal((contact - 70) / 35, -1, 1);
  const powerNorm = clampVal((power - 70) / 35, -1, 1);
  const speedNorm = clampVal((speed - 64) / 35, -1, 1);
  const patienceBias = hashBatterPlatePatience(ctx?.batterId);

  const aggressiveness = clampVal(
    0.52 +
      contactNorm * 0.2 +
      powerNorm * 0.13 +
      speedNorm * 0.06 -
      patienceBias * 0.34,
    0.05,
    0.96,
  );

  const firstPitchStrikeProb = clampVal(
    0.64 + ((pitcherControl - 67) / 35) * 0.08,
    0.5,
    0.76,
  );
  const swingOnStrike00 = clampVal(0.18 + aggressiveness * 0.27, 0.16, 0.42);
  const swingOnBall00 = clampVal(0.04 + aggressiveness * 0.095, 0.03, 0.13);
  const fairInPlayOnSwing = clampVal(
    0.4 + contactNorm * 0.03 + aggressiveness * 0.055,
    0.36,
    0.45,
  );

  const firstPitchSwingProb =
    firstPitchStrikeProb * swingOnStrike00 +
    (1 - firstPitchStrikeProb) * swingOnBall00;
  const unconditionalOnePitchBipProb = clampVal(
    firstPitchSwingProb * fairInPlayOnSwing,
    0.048,
    0.142,
  );
  const bipPool = clampVal(ctx?.bipPoolProb ?? 0.688, 0.45, 0.86);
  const conditionalOnePitchGivenBip = clampVal(
    unconditionalOnePitchBipProb / bipPool,
    0.065,
    0.26,
  );

  return {
    aggressiveness,
    firstPitchStrikeProb,
    swingOnStrike00,
    swingOnBall00,
    fairInPlayOnSwing,
    unconditionalOnePitchBipProb,
    conditionalOnePitchGivenBip,
  };
}

export function rollPaPitchBreakdown(
  outcome: 'SO' | 'BB' | 'HBP' | 'HR' | 'HIT' | 'OUT',
  ctx?: PaPitchContext,
): PaPitchBreakdown {
  if (outcome === 'SO') {
    // Strikeouts strictly >= 3 pitches, >= 3 strikes
    const bRoll = Math.random();
    const balls = bRoll < 0.24 ? 0 : bRoll < 0.54 ? 1 : bRoll < 0.82 ? 2 : 3;
    const fRoll = Math.random();
    const fouls = fRoll < 0.6 ? 0 : fRoll < 0.86 ? 1 : 2;
    const strikes = 3 + fouls;
    return {
      pitches: strikes + balls,
      strikes,
      balls,
      isFirstPitch: false,
    };
  }
  if (outcome === 'BB') {
    // Walks strictly >= 4 pitches, exactly 4 balls
    const sRoll = Math.random();
    const strikes = sRoll < 0.3 ? 0 : sRoll < 0.65 ? 1 : 2;
    const fouls = strikes === 2 && Math.random() < 0.35 ? randInt(1, 2) : 0;
    const totalStrikes = strikes + fouls;
    return {
      pitches: 4 + totalStrikes,
      strikes: totalStrikes,
      balls: 4,
      isFirstPitch: false,
    };
  }
  if (outcome === 'HBP') {
    // Rare 0-0 HBP resolves in exactly 1 pitch, 0 strikes!
    const firstPitchHbpProb =
      ctx?.relieverTier === 'GASSED'
        ? 0.5
        : ctx?.relieverTier === 'TIRED'
          ? 0.46
          : (ctx?.pitcherControl ?? 62) < 52
            ? 0.46
            : 0.42;
    if (Math.random() < firstPitchHbpProb) {
      return {pitches: 1, strikes: 0, balls: 1, isFirstPitch: true};
    }
    let ballsBefore = randInt(0, 2);
    let strikesBefore = randInt(0, 2);
    if (ballsBefore === 0 && strikesBefore === 0) {
      if (Math.random() < 0.55) strikesBefore = 1;
      else ballsBefore = 1;
    }
    const balls = ballsBefore + 1; // HBP pitch is never a strike
    return {
      pitches: strikesBefore + balls,
      strikes: strikesBefore,
      balls,
      isFirstPitch: false,
    };
  }

  // Ball in play (HR, HIT, OUT): authentic 0-0 first-pitch resolution (~10%–12% of all PAs)
  const profile = computeFirstPitchSwingProfile(ctx);
  if (Math.random() < profile.conditionalOnePitchGivenBip) {
    return {pitches: 1, strikes: 1, balls: 0, isFirstPitch: true};
  }

  // Multi-pitch ball in play (>= 2 pitches; realistic ~62.5% strike rate & ~3.82-3.90 overall P/PA)
  const bRoll = Math.random();
  let balls = bRoll < 0.25 ? 0 : bRoll < 0.59 ? 1 : bRoll < 0.85 ? 2 : 3;
  const sRoll = Math.random();
  let strikesBefore = sRoll < 0.22 ? 0 : sRoll < 0.62 ? 1 : 2;
  if (balls === 0 && strikesBefore === 0) {
    if (Math.random() < 0.62) strikesBefore = 1;
    else balls = 1;
  }
  const fouls =
    strikesBefore === 2 && Math.random() < 0.4
      ? Math.random() < 0.72
        ? 1
        : 2
      : 0;
  const strikes = strikesBefore + fouls + 1; // final pitch put in play counts as a strike
  return {
    pitches: strikes + balls,
    strikes,
    balls,
    isFirstPitch: false,
  };
}

function emptyBatting(): BattingStats {
  return {
    g: 0,
    pa: 0,
    ab: 0,
    r: 0,
    h: 0,
    singles: 0,
    doubles: 0,
    triples: 0,
    hr: 0,
    tb: 0,
    rbi: 0,
    bb: 0,
    hbp: 0,
    so: 0,
    sf: 0,
    sh: 0,
    sb: 0,
    cs: 0,
    errors: 0,
  };
}

function emptyPitching(): PitchingStats {
  return {
    g: 0,
    gs: 0,
    w: 0,
    l: 0,
    sv: 0,
    bs: 0,
    outs: 0,
    h: 0,
    r: 0,
    er: 0,
    bb: 0,
    so: 0,
    hr: 0,
    abAllowed: 0,
    pitchesThrown: 0,
    qualityStarts: 0,
    cg: 0,
    sho: 0,
    errors: 0,
  };
}

// ============================================================================
// ROSTER GENERATOR (30 CLUBS x 25 PLAYERS)
// ============================================================================

export const STARTING_POSITIONS: Position[] = [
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

const BENCH_POSITIONS: Position[] = ['C', '2B', 'LF', '1B'];

function archetypeBias(archetype: ClubArchetype): {
  contact: number;
  power: number;
  speed: number;
  velocity: number;
} {
  switch (archetype) {
    case 'Slugging':
      return {contact: 1, power: 9, speed: -3, velocity: 0};
    case 'Pitching':
      return {contact: -1, power: -2, speed: 1, velocity: 8};
    case 'Small-Ball':
      return {contact: 7, power: -5, speed: 10, velocity: 1};
    case 'Balanced':
    default:
      return {contact: 3, power: 2, speed: 2, velocity: 3};
  }
}

function makePlayer(
  id: string,
  teamId: string,
  usedNames: Set<string>,
  usedJerseys: Set<number>,
  position: Position,
  role: Player['role'],
  tierBonus: number,
  bias: ReturnType<typeof archetypeBias>,
  lineupSlot: number | null,
  rotationSlot: number | null,
  movementTierOffset = 0,
): Player {
  const isPitcher = role === 'SP' || role === 'RP' || role === 'CL';
  const ethnicity = pickRandomEthnicity();
  const name = generateEthnicName(ethnicity, usedNames);
  const jerseyNumber = assignJerseyNumber(usedJerseys, isPitcher);
  const batsRoll = Math.random();
  const bats: 'R' | 'L' | 'S' =
    batsRoll < 0.62 ? 'R' : batsRoll < 0.88 ? 'L' : 'S';
  const throws: 'R' | 'L' = Math.random() < 0.72 ? 'R' : 'L';
  const age = randInt(21, 36);

  let contact: number;
  let power: number;
  let speed: number;
  let defense: number;
  let velocity: number;
  let control: number;
  let movement: number | undefined;
  let stamina: number;
  let overall: number;

  if (!isPitcher) {
    const isCorner =
      position === '1B' ||
      position === 'DH' ||
      position === '3B' ||
      position === 'LF' ||
      position === 'RF';
    const isUpMiddle =
      position === 'CF' || position === 'SS' || position === '2B';
    const roleBase = role === 'STARTER' ? 63 : 54;

    contact = Math.round(
      clampVal(
        randNormal(
          roleBase + tierBonus + bias.contact + (isUpMiddle ? 3 : 0),
          11,
        ),
        28,
        98,
      ),
    );
    power = Math.round(
      clampVal(
        randNormal(
          roleBase + tierBonus + bias.power + (isCorner ? 7 : -3),
          12,
        ),
        24,
        99,
      ),
    );
    speed = Math.round(
      clampVal(
        randNormal(
          roleBase -
            2 +
            bias.speed +
            (isUpMiddle ? 9 : position === 'C' ? -12 : -3),
          13,
        ),
        22,
        99,
      ),
    );
    defense = generatePositionWeightedDefense(
      position,
      tierBonus + (role === 'BENCH' ? -4 : 0),
      speed,
      'PLB',
    );
    velocity = Math.round(clampVal(randNormal(35, 7), 20, 58));
    control = Math.round(clampVal(randNormal(32, 7), 20, 52));
    stamina = 100;
    overall = computePositionPlayerOverall(
      position,
      contact,
      power,
      speed,
      defense,
    );
  } else {
    const pitchBase = role === 'CL' ? 69 : role === 'SP' ? 64 : 63;
    velocity = Math.round(
      clampVal(randNormal(pitchBase + tierBonus + bias.velocity, 11), 38, 99),
    );
    control = Math.round(
      clampVal(
        randNormal(pitchBase + tierBonus + bias.velocity * 0.45, 11),
        34,
        99,
      ),
    );
    stamina =
      role === 'SP'
        ? Math.round(clampVal(randNormal(78 + tierBonus * 0.4, 9), 56, 98))
        : 100;
    contact = Math.round(clampVal(randNormal(30, 6), 20, 48));
    power = Math.round(clampVal(randNormal(26, 6), 20, 44));
    speed = Math.round(clampVal(randNormal(38, 8), 20, 62));
    defense = generatePositionWeightedDefense(position, tierBonus, speed, 'PLB');
    movement = generatePitcherMovement(velocity, control, {
      tierOffset: movementTierOffset,
    });
    overall = computePitcherOverall(
      {role, velocity, control, movement, stamina},
      {min: 42, max: 99},
    );
  }

  const potential = computePlayerPotential(overall, age);
  return {
    id,
    teamId,
    name,
    position,
    role,
    age,
    ethnicity,
    jerseyNumber,
    portraitSeed: randInt(1, 9999),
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
    level: 'PLB',
    lineupSlot,
    rotationSlot,
    restDays: 5,
    bullpenStamina: isPitcher ? 100 : undefined,
    consecutiveDaysPitched: isPitcher ? 0 : undefined,
    lastPitchedDay: isPitcher ? -99 : undefined,
    lastOutingPitches: isPitcher ? 0 : undefined,
    recentPitches3d: isPitcher ? 0 : undefined,
    recentPitchLog: isPitcher ? [] : undefined,
    injury: null,
    isAllStar: false,
    scoutingGrade: computeScoutingGrade(potential, overall),
    contract: {
      salary: 1.0,
      yearsRemaining: 2,
      signedSeason: SEASON_YEAR,
      salarySchedule: [1.0, 1.0],
    },
    salarySchedule: [1.0, 1.0],
    batting: emptyBatting(),
    pitching: emptyPitching(),
    minorStats: createEmptyMinorStats(),
    careerStats: createEmptyCareerStats(),
    careerPlayoffs: createEmptyCareerPlayoffStats(),
    seasonsPlayed: 0,
    primaryTeamId: teamId,
    teamGamesMap: {},
    debutYear: SEASON_YEAR,
    awards: createEmptyPlayerAwards(),
    potgAwards: 0,
    careerPotgAwards: 0,
  };
}

export function recalcTeamRatings(team: Team): void {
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
 * Sabermetric auto-optimizer: selects the best 9 position players with natural
 * defensive coverage, builds an authentic 1-9 batting order, assigns optimal
 * defensive positions, and sorts the 5-man rotation by ace overall.
 */
export function optimizeTeamRoster(team: Team): void {
  autoOptimizeFullLineupAndDefense(team);

  // Top 5 SPs occupy the active 5-man rotation (SP1..SP5); any 6th+ SP stays role 'SP'
  // and sits cleanly in bullpen / long-relief slots ready to Tap-to-Swap anytime!
  const sps = team.roster
    .filter((p) => p.role === 'SP')
    .sort((a, b) => b.overall - a.overall);
  const activeRotation = sps.slice(0, MAX_ACTIVE_ROTATION_SLOTS);
  const extraSps = sps.slice(MAX_ACTIVE_ROTATION_SLOTS);

  activeRotation.forEach((p, idx) => {
    p.rotationSlot = idx + 1;
    p.bullpenSlot = null;
  });

  const relievers = team.roster
    .filter((p) => p.role === 'RP' || p.role === 'CL')
    .sort((a, b) => b.velocity - a.velocity);
  relievers.forEach((p, idx) => {
    p.role = idx === 0 ? 'CL' : 'RP';
    p.position = idx === 0 ? 'CL' : 'RP';
    p.rotationSlot = null;
    p.bullpenSlot = idx + 1;
  });

  extraSps.forEach((p, idx) => {
    p.role = 'SP';
    p.position = 'SP';
    p.rotationSlot = null;
    p.bullpenSlot = relievers.length + idx + 1;
  });

  team.rotationIndex = 0;

  syncTeamBullpenOrder(team);
  recalcTeamRatings(team);
}

function makeRebuildPlayer(
  id: string,
  teamId: string,
  usedNames: Set<string>,
  usedJerseys: Set<number>,
  position: Position,
  role: Player['role'],
  profile: 'AGING_VET' | 'UNPROVEN_PROSPECT',
  lineupSlot: number | null,
  rotationSlot: number | null,
): Player {
  const isPitcher = role === 'SP' || role === 'RP' || role === 'CL';
  const ethnicity = pickRandomEthnicity();
  const name = generateEthnicName(ethnicity, usedNames);
  const jerseyNumber = assignJerseyNumber(usedJerseys, isPitcher);
  const batsRoll = Math.random();
  const bats: 'R' | 'L' | 'S' =
    batsRoll < 0.62 ? 'R' : batsRoll < 0.88 ? 'L' : 'S';
  const throws: 'R' | 'L' = Math.random() < 0.72 ? 'R' : 'L';

  const isVet = profile === 'AGING_VET';
  const age = isVet ? randInt(32, 37) : randInt(20, 24);
  const baseMean = isVet
    ? role === 'BENCH'
      ? 59
      : 63
    : role === 'BENCH'
      ? 56
      : 59;
  const maxOvr = isVet ? 68 : 64;
  const minOvr = isVet ? 58 : 54;

  let contact: number;
  let power: number;
  let speed: number;
  let defense: number;
  let velocity: number;
  let control: number;
  let movement: number | undefined;
  let stamina: number;
  let overall: number;

  if (!isPitcher) {
    const isCorner =
      position === '1B' ||
      position === 'DH' ||
      position === '3B' ||
      position === 'LF' ||
      position === 'RF';
    const isUpMiddle =
      position === 'CF' || position === 'SS' || position === '2B';

    contact = Math.round(
      clampVal(randNormal(baseMean + (isVet ? 1 : -1), 5.5), 44, 72),
    );
    power = Math.round(
      clampVal(
        randNormal(baseMean + (isCorner ? 4 : -3) + (isVet ? 1 : -2), 6),
        40,
        74,
      ),
    );
    speed = Math.round(
      clampVal(
        randNormal(
          (isVet ? 46 : 63) + (isUpMiddle ? 8 : position === 'C' ? -10 : 0),
          7,
        ),
        28,
        82,
      ),
    );
    defense = Math.round(
      clampVal(
        generatePositionWeightedDefense(
          position,
          isVet ? -6 : -3,
          speed,
          'PLB',
        ),
        42,
        72,
      ),
    );
    velocity = Math.round(clampVal(randNormal(34, 6), 20, 52));
    control = Math.round(clampVal(randNormal(32, 6), 20, 48));
    stamina = 100;
    overall = clampVal(
      computePositionPlayerOverall(position, contact, power, speed, defense),
      minOvr,
      maxOvr,
    );
  } else {
    velocity = Math.round(
      clampVal(randNormal(isVet ? 61 : 62, 5.5), 48, 73),
    );
    control = Math.round(
      clampVal(randNormal(isVet ? 64 : 55, 5.5), 42, 72),
    );
    stamina =
      role === 'SP'
        ? Math.round(clampVal(randNormal(isVet ? 68 : 72, 6), 54, 84))
        : 100;
    contact = Math.round(clampVal(randNormal(29, 5), 20, 44));
    power = Math.round(clampVal(randNormal(25, 5), 20, 40));
    speed = Math.round(clampVal(randNormal(36, 6), 20, 54));
    defense = Math.round(
      clampVal(
        generatePositionWeightedDefense(position, -4, speed, 'PLB'),
        40,
        68,
      ),
    );
    movement = generatePitcherMovement(velocity, control, {
      tierOffset: isVet ? -6 : -8,
    });
    overall = computePitcherOverall(
      {role, velocity, control, movement, stamina},
      {min: minOvr, max: maxOvr},
    );
  }

  const potential = isVet
    ? overall
    : Math.round(
        clampVal(
          overall +
            (Math.random() < 0.35 ? randInt(18, 28) : randInt(10, 19)),
          Math.max(70, overall + 8),
          91,
        ),
      );

  return {
    id,
    teamId,
    name,
    position,
    role,
    age,
    ethnicity,
    jerseyNumber,
    portraitSeed: randInt(1, 9999),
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
    level: 'PLB',
    lineupSlot,
    rotationSlot,
    restDays: 5,
    bullpenStamina: isPitcher ? 100 : undefined,
    consecutiveDaysPitched: isPitcher ? 0 : undefined,
    lastPitchedDay: isPitcher ? -99 : undefined,
    lastOutingPitches: isPitcher ? 0 : undefined,
    recentPitches3d: isPitcher ? 0 : undefined,
    recentPitchLog: isPitcher ? [] : undefined,
    injury: null,
    isAllStar: false,
    scoutingGrade: computeScoutingGrade(potential, overall),
    ...(() => {
      const initSal = isVet
        ? Math.round((5.2 + Math.random() * 9.5) * 10) / 10
        : Math.round((0.8 + Math.random() * 1.1) * 10) / 10;
      const initYrs = isVet ? randInt(1, 3) : randInt(3, 5);
      const initSched = Array.from({length: initYrs}, () => initSal);
      return {
        contract: {
          salary: initSal,
          yearsRemaining: initYrs,
          signedSeason: SEASON_YEAR,
          salarySchedule: initSched,
        },
        salarySchedule: [...initSched],
      };
    })(),
    batting: emptyBatting(),
    pitching: emptyPitching(),
    minorStats: createEmptyMinorStats(),
    careerStats: createEmptyCareerStats(),
    careerPlayoffs: createEmptyCareerPlayoffStats(),
    seasonsPlayed: isVet ? randInt(8, 14) : randInt(0, 2),
    primaryTeamId: teamId,
    teamGamesMap: {},
    debutYear: isVet ? SEASON_YEAR - randInt(7, 13) : SEASON_YEAR - randInt(0, 2),
    awards: createEmptyPlayerAwards(),
    potgAwards: 0,
    careerPotgAwards: 0,
  };
}

function assignRebuildTeamContracts(team: Team): void {
  // Aging veterans carry awkward mid-to-high veteran salaries while young prospects are cheap
  const rawVals = team.roster.map((p) => {
    if (p.age >= 32) {
      const roleMult =
        p.role === 'SP'
          ? 1.25
          : p.role === 'STARTER'
            ? 1.15
            : p.role === 'CL'
              ? 0.95
              : 0.65;
      return (6.0 + Math.max(0, p.overall - 58) * 0.72) * roleMult;
    }
    return 0.8 + Math.max(0, p.overall - 54) * 0.08;
  });
  const sum = rawVals.reduce((a, b) => a + b, 0);
  // Keep payroll comfortably inside ~74%-84% of club budget so the GM can actively rebuild
  const targetPayroll = team.finances.salaryBudget * 0.78;
  const scale = sum > targetPayroll ? targetPayroll / sum : 1;

  team.roster.forEach((p, idx) => {
    const sal = Math.max(
      0.8,
      Math.min(18.5, Math.round(rawVals[idx] * scale * 10) / 10),
    );
    setPlayerFreshContract(
      p,
      sal,
      p.age >= 32 ? randInt(1, 3) : randInt(3, 5),
      SEASON_YEAR,
    );
  });
}

export function generateAllTeams(userRebuildTeamId?: string): {
  teams: Record<string, Team>;
  teamOrder: string[];
  freeAgents: Player[];
} {
  const usedNames = new Set<string>();
  const teams: Record<string, Team> = {};
  const teamOrder: string[] = [];

  FRANCHISE_BLUEPRINTS.forEach((bp, bpIdx) => {
    const isUserRebuild = Boolean(userRebuildTeamId && bp.id === userRebuildTeamId);
    const clubTier = randNormal(1, 3.8);
    const bias = archetypeBias(bp.archetype);
    const roster: Player[] = [];
    const usedJerseys = new Set<number>();
    let pIdx = 0;

    if (isUserRebuild) {
      // Bottom-tier rebuild mix: aging veterans (32-37, OVR 58-68) + unproven young prospects (20-24, OVR 54-64)
      STARTING_POSITIONS.forEach((pos, idx) => {
        const profile: 'AGING_VET' | 'UNPROVEN_PROSPECT' =
          idx % 2 === 0 ? 'AGING_VET' : 'UNPROVEN_PROSPECT';
        roster.push(
          makeRebuildPlayer(
            `${bp.id}_p${++pIdx}`,
            bp.id,
            usedNames,
            usedJerseys,
            pos,
            'STARTER',
            profile,
            idx + 1,
            null,
          ),
        );
      });

      BENCH_POSITIONS.forEach((pos, idx) => {
        roster.push(
          makeRebuildPlayer(
            `${bp.id}_p${++pIdx}`,
            bp.id,
            usedNames,
            usedJerseys,
            pos,
            'BENCH',
            idx < 2 ? 'AGING_VET' : 'UNPROVEN_PROSPECT',
            null,
            null,
          ),
        );
      });

      for (let s = 1; s <= 5; s++) {
        roster.push(
          makeRebuildPlayer(
            `${bp.id}_p${++pIdx}`,
            bp.id,
            usedNames,
            usedJerseys,
            'SP',
            'SP',
            s <= 3 ? 'AGING_VET' : 'UNPROVEN_PROSPECT',
            null,
            s,
          ),
        );
      }

      roster.push(
        makeRebuildPlayer(
          `${bp.id}_p${++pIdx}`,
          bp.id,
          usedNames,
          usedJerseys,
          'CL',
          'CL',
          'AGING_VET',
          null,
          null,
        ),
      );
      for (let r = 0; r < 6; r++) {
        roster.push(
          makeRebuildPlayer(
            `${bp.id}_p${++pIdx}`,
            bp.id,
            usedNames,
            usedJerseys,
            'RP',
            'RP',
            r < 2 ? 'AGING_VET' : 'UNPROVEN_PROSPECT',
            null,
            null,
          ),
        );
      }
    } else {
      STARTING_POSITIONS.forEach((pos, idx) => {
        const starBoost = idx < 2 ? randInt(4, 10) : randInt(-2, 4);
        roster.push(
          makePlayer(
            `${bp.id}_p${++pIdx}`,
            bp.id,
            usedNames,
            usedJerseys,
            pos,
            'STARTER',
            clubTier + starBoost,
            bias,
            idx + 1,
            null,
          ),
        );
      });

      BENCH_POSITIONS.forEach((pos) => {
        roster.push(
          makePlayer(
            `${bp.id}_p${++pIdx}`,
            bp.id,
            usedNames,
            usedJerseys,
            pos,
            'BENCH',
            clubTier - 3,
            bias,
            null,
            null,
          ),
        );
      });

      for (let s = 1; s <= 5; s++) {
        const aceBoost = s === 1 ? 9 : s === 2 ? 4 : s === 3 ? 0 : -3;
        roster.push(
          makePlayer(
            `${bp.id}_p${++pIdx}`,
            bp.id,
            usedNames,
            usedJerseys,
            'SP',
            'SP',
            clubTier + aceBoost,
            bias,
            null,
            s,
          ),
        );
      }

      roster.push(
        makePlayer(
          `${bp.id}_p${++pIdx}`,
          bp.id,
          usedNames,
          usedJerseys,
          'CL',
          'CL',
          clubTier + 6,
          bias,
          null,
          null,
        ),
      );
      for (let r = 0; r < 6; r++) {
        roster.push(
          makePlayer(
            `${bp.id}_p${++pIdx}`,
            bp.id,
            usedNames,
            usedJerseys,
            'RP',
            'RP',
            clubTier + (r < 2 ? 2 : -2),
            bias,
            null,
            null,
          ),
        );
      }
    }

    const minorRoster = generateInitialMinorRosterForTeam(
      bp.id,
      usedNames,
      SEASON_YEAR,
    );
    assignDistinctPortraitSeedsForGroup(roster);
    assignDistinctPortraitSeedsForGroup(minorRoster);

    if (isUserRebuild) {
      // Keep farm prospects unproven (OVR <= 63) with genuine long-term upside to develop
      minorRoster.forEach((mp) => {
        mp.age = clampVal(mp.age, 19, 23);
        if (mp.overall > 63) {
          mp.overall = randInt(52, 62);
        }
        mp.potential = clampVal(
          Math.max(mp.potential, mp.overall + randInt(12, 24)),
          70,
          93,
        );
        mp.scoutingGrade = computeScoutingGrade(mp.potential, mp.overall);
      });
    }

    const team: Team = {
      id: bp.id,
      city: bp.city,
      mascot: bp.mascot,
      code: bp.code,
      league: bp.league,
      division: bp.division,
      primaryColor: bp.primaryColor,
      secondaryColor: bp.secondaryColor,
      accentColor: bp.accentColor,
      heroFrom: bp.heroFrom,
      heroTo: bp.heroTo,
      badgeBg: bp.badgeBg,
      badgeText: bp.badgeText,
      monogram: bp.monogram,
      archetype: bp.archetype,
      ballpark: bp.ballpark,
      parkFactors: lookupBallparkFactors(bp.ballpark),
      ballparkState: createInitialBallparkState(bp, isUserRebuild),
      finances: createInitialTeamFinances(bp),
      staff: generateTeamStaff(
        bp.id,
        bp.marketTier,
        usedNames,
        SEASON_YEAR,
        undefined,
        isUserRebuild,
      ),
      wins: 0,
      losses: 0,
      runsScored: 0,
      runsAllowed: 0,
      recentResults: [],
      streakType: null,
      streakCount: 0,
      rotationIndex: 0,
      roster,
      minorRoster,
      minorClubName: createMinorClubName(bp.city, bpIdx),
      minorWins: 0,
      minorLosses: 0,
      teamContact: 65,
      teamPower: 65,
      teamSpeed: 65,
      teamDefense: 65,
      teamPitching: 65,
      teamOverall: 65,
    };
    optimizeTeamRoster(team);
    if (isUserRebuild) {
      assignRebuildTeamContracts(team);
    } else {
      assignInitialTeamContracts(team);
    }
    initializeTeamFanSentiment(team, isUserRebuild);
    initializeTeamStaffFanSentiment(team, isUserRebuild);
    teams[bp.id] = team;
    teamOrder.push(bp.id);
  });

  const freeAgents = generateFreeAgentPool(usedNames, SEASON_YEAR);
  initializeFreeAgentsFanSentiment(freeAgents);
  return {teams, teamOrder, freeAgents};
}

// ============================================================================
// VERIFIED 162-GAME REGULAR SEASON SCHEDULE + MID-JULY ALL-STAR BREAK
// ============================================================================

function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildCircleRounds(n: number): Array<Array<[number, number]>> {
  const arr = Array.from({length: n}, (_, i) => i);
  const rounds: Array<Array<[number, number]>> = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < n / 2; i++) {
      pairs.push([arr[i], arr[n - 1 - i]]);
    }
    rounds.push(pairs);
    const last = arr.pop()!;
    arr.splice(1, 0, last);
  }
  return rounds;
}

export interface ScheduleAudit {
  valid: boolean;
  totalRegularGames: number;
  minTeamGames: number;
  maxTeamGames: number;
  minHomeGames: number;
  maxHomeGames: number;
}

export function verifyRegularSeasonSchedule(
  teams: Record<string, Team>,
  games: Record<string, ScheduledGame>,
): ScheduleAudit {
  const counts: Record<string, {total: number; home: number; away: number}> = {};
  Object.keys(teams).forEach((id) => {
    counts[id] = {total: 0, home: 0, away: 0};
  });

  let totalRegularGames = 0;
  Object.values(games).forEach((g) => {
    if (g.isPostseason || g.isAllStar) return;
    totalRegularGames++;
    if (counts[g.homeTeamId]) {
      counts[g.homeTeamId].total++;
      counts[g.homeTeamId].home++;
    }
    if (counts[g.awayTeamId]) {
      counts[g.awayTeamId].total++;
      counts[g.awayTeamId].away++;
    }
  });

  const totals = Object.values(counts).map((c) => c.total);
  const homes = Object.values(counts).map((c) => c.home);
  const minTeamGames = Math.min(...totals);
  const maxTeamGames = Math.max(...totals);
  const minHomeGames = Math.min(...homes);
  const maxHomeGames = Math.max(...homes);
  const valid =
    totalRegularGames === (Object.keys(teams).length * REGULAR_SEASON_GAMES) / 2 &&
    minTeamGames === REGULAR_SEASON_GAMES &&
    maxTeamGames === REGULAR_SEASON_GAMES;

  return {
    valid,
    totalRegularGames,
    minTeamGames,
    maxTeamGames,
    minHomeGames,
    maxHomeGames,
  };
}

/**
 * Generates an exact 162-game schedule for every one of the 30 teams
 * (54 three-game series = 162 games per club = 2,430 regular season games),
 * balanced home/away (~81/81), plus a 3-day mid-July All-Star Break window
 * with zero regular-season games colliding with the All-Star Game date.
 */
export function generateRegularSeasonSchedule(
  teams: Record<string, Team>,
  year: number,
): {
  calendarDays: CalendarDay[];
  games: Record<string, ScheduledGame>;
  prospectsReleaseDayIndex: number;
  prospectsReleaseDateStr: string;
  draftDayIndex: number;
  draftDateStr: string;
  allStarDayIndex: number;
  allStarDateStr: string;
} {
  const eastIds = Object.values(teams)
    .filter((t) => t.league === 'East')
    .map((t) => t.id);
  const westIds = Object.values(teams)
    .filter((t) => t.league === 'West')
    .map((t) => t.id);

  const divOrder: Array<{league: LeagueId; div: DivisionName}> = [
    {league: 'East', div: 'North'},
    {league: 'East', div: 'Central'},
    {league: 'East', div: 'South'},
    {league: 'West', div: 'North'},
    {league: 'West', div: 'Central'},
    {league: 'West', div: 'South'},
  ];
  const divisions = divOrder.map(({league, div}) =>
    Object.values(teams)
      .filter((t) => t.league === league && t.division === div)
      .map((t) => t.id),
  );

  // 15-round full league cycle (16-slot circle: 7 East pairs, 7 West pairs, 1 interleague pair = 15 disjoint games)
  const leagueCircle = buildCircleRounds(16);
  const buildLeagueRound = (rIdx: number): Array<[string, string]> => {
    const pairs = leagueCircle[rIdx % 15];
    const matchups: Array<[string, string]> = [];
    let byeIdx = -1;

    for (const [a, b] of pairs) {
      if (a === 15) {
        byeIdx = b;
      } else if (b === 15) {
        byeIdx = a;
      } else {
        matchups.push([eastIds[a], eastIds[b]]);
        matchups.push([westIds[a], westIds[b]]);
      }
    }
    if (byeIdx >= 0) {
      matchups.push([eastIds[byeIdx], westIds[byeIdx]]);
    }
    return matchups;
  };

  // 5-round division rivalry cycle (6-slot circle per 5-team division + 3 interleague bye matchups = 15 disjoint games)
  const divCircle = buildCircleRounds(6);
  const buildDivisionRound = (
    dIdx: number,
    interleagueOffset: number,
  ): Array<[string, string]> => {
    const pairs = divCircle[dIdx % 5];
    const matchups: Array<[string, string]> = [];
    const byes: string[] = [];

    for (let d = 0; d < 6; d++) {
      const divTeams = divisions[d];
      let byeTeam = divTeams[0];
      for (const [a, b] of pairs) {
        if (a === 5) {
          byeTeam = divTeams[b];
        } else if (b === 5) {
          byeTeam = divTeams[a];
        } else {
          matchups.push([divTeams[a], divTeams[b]]);
        }
      }
      byes.push(byeTeam);
    }
    // Rotate interleague division pairings (East North/Central/South vs West North/Central/South)
    for (let k = 0; k < 3; k++) {
      matchups.push([byes[k], byes[3 + ((k + interleagueOffset) % 3)]]);
    }
    return matchups;
  };

  // Compose EXACTLY 54 three-game series rounds (54 * 3 = 162 games per club!)
  // Division-heavy structure: 4 April division series + 15 league series + 4 June division series + 15 league series + 11 Aug/Sep league+division series
  const seriesRounds: Array<Array<[string, string]>> = [];
  // Opening 4 division series (12 games)
  for (let i = 0; i < 4; i++) seriesRounds.push(buildDivisionRound(i, 0));
  // Cycle 1: 15 league rounds (45 games -> 57 total)
  for (let r = 0; r < 15; r++) seriesRounds.push(buildLeagueRound(r));
  // Mid-season 5 division rivalry rounds (15 games -> 72 total)
  for (let i = 0; i < 5; i++) seriesRounds.push(buildDivisionRound(i, 1));
  // Cycle 2: 15 league rounds (45 games -> 117 total; All-Star Break falls right after round 30 = 93 games!)
  for (let r = 0; r < 15; r++) seriesRounds.push(buildLeagueRound(r));
  // Cycle 3: 10 league rounds (30 games -> 147 total)
  for (let r = 0; r < 10; r++) seriesRounds.push(buildLeagueRound(r));
  // Closing 5 September division pennant-race rounds (15 games -> 162 exact!)
  for (let i = 0; i < 5; i++) seriesRounds.push(buildDivisionRound(i, 2));

  // Orient every series to balance 27 home / 27 away series (81/81 games)
  const homeSeriesCount: Record<string, number> = {};
  Object.keys(teams).forEach((id) => {
    homeSeriesCount[id] = 0;
  });

  const orientedSeries: Array<Array<{away: string; home: string}>> =
    seriesRounds.map((rawPairs, sIdx) =>
      rawPairs.map(([tA, tB], idx) => {
        const countA = homeSeriesCount[tA] ?? 0;
        const countB = homeSeriesCount[tB] ?? 0;
        let home = tA;
        let away = tB;
        if (countA > countB || (countA === countB && (sIdx + idx) % 2 === 1)) {
          home = tB;
          away = tA;
        }
        homeSeriesCount[home] = (homeSeriesCount[home] ?? 0) + 1;
        return {away, home};
      }),
    );

  // Polishing pass: flip any series where home team has >27 home series and away team has <27
  for (let pass = 0; pass < 3; pass++) {
    for (const round of orientedSeries) {
      for (const pair of round) {
        if (
          homeSeriesCount[pair.home] > 27 &&
          homeSeriesCount[pair.away] < 27
        ) {
          homeSeriesCount[pair.home] -= 1;
          homeSeriesCount[pair.away] += 1;
          const prevHome = pair.home;
          pair.home = pair.away;
          pair.away = prevHome;
        }
      }
    }
  }

  const calendarDays: CalendarDay[] = [];
  const games: Record<string, ScheduledGame> = {};
  const cursorDate = new Date(year, 3, 1); // April 1, 2026
  let dayIndex = 0;
  let gameCounter = 0;
  let draftDayIndex = DRAFT_DAY_INDEX;
  let draftDateStr = `${year}-07-19`;
  let draftDayInserted = false;
  let allStarDayIndex = ALL_STAR_DAY_INDEX;
  let allStarDateStr = `${year}-06-29`;

  // Helper to insert the First-Year Player Draft Day on Day 110 (0-based dayIndex === 109)
  const maybeInsertDraftDay = () => {
    if (!draftDayInserted && dayIndex === DRAFT_DAY_INDEX) {
      draftDayInserted = true;
      draftDayIndex = dayIndex;
      draftDateStr = formatIsoDate(cursorDate);
      calendarDays.push({
        dayIndex,
        dateStr: draftDateStr,
        month: cursorDate.getMonth(),
        dayOfMonth: cursorDate.getDate(),
        dayOfWeek: cursorDate.getDay(),
        isOffDay: false,
        isPostseason: false,
        isDraftDay: true,
        gameIds: [],
      });
      dayIndex++;
      cursorDate.setDate(cursorDate.getDate() + 1);
    }
  };

  // Insert the All-Star Break right after Series #27 (sIdx === 26 -> exact 81-game midpoint!)
  // Series 0..26 (81 games) + 8 travel off-days = 89 calendar days (dayIndex 0..88),
  // placing the All-Star Game squarely on Day 90 (dayIndex === 89, zero regular-season games)!
  const ALL_STAR_AFTER_SERIES_IDX = 26;

  for (let sIdx = 0; sIdx < orientedSeries.length; sIdx++) {
    const orientedPairs = orientedSeries[sIdx];

    for (let g = 0; g < 3; g++) {
      maybeInsertDraftDay();
      const dateStr = formatIsoDate(cursorDate);
      const dayGameIds: string[] = [];

      for (const {away, home} of orientedPairs) {
        const gId = `g_${++gameCounter}`;
        games[gId] = {
          id: gId,
          dateStr,
          dayIndex,
          awayTeamId: away,
          homeTeamId: home,
          played: false,
          awayScore: 0,
          homeScore: 0,
          innings: 9,
          highlights: [],
        };
        dayGameIds.push(gId);
      }

      calendarDays.push({
        dayIndex,
        dateStr,
        month: cursorDate.getMonth(),
        dayOfMonth: cursorDate.getDate(),
        dayOfWeek: cursorDate.getDay(),
        isOffDay: false,
        isPostseason: false,
        gameIds: dayGameIds,
      });
      dayIndex++;
      cursorDate.setDate(cursorDate.getDate() + 1);
    }

    // All-Star Break Window: Day 90 (dayIndex 89) = ALL-STAR GAME, Day 91 (dayIndex 90) = Break Travel Day
    if (sIdx === ALL_STAR_AFTER_SERIES_IDX) {
      // Day 90 (dayIndex 89): MID-SEASON ALL-STAR GAME (Zero regular-season games)
      allStarDayIndex = dayIndex;
      allStarDateStr = formatIsoDate(cursorDate);
      calendarDays.push({
        dayIndex,
        dateStr: allStarDateStr,
        month: cursorDate.getMonth(),
        dayOfMonth: cursorDate.getDate(),
        dayOfWeek: cursorDate.getDay(),
        isOffDay: false,
        isPostseason: false,
        isAllStarBreak: true,
        isAllStarDay: true,
        gameIds: [],
      });
      dayIndex++;
      cursorDate.setDate(cursorDate.getDate() + 1);

      // Day 91 (dayIndex 90): All-Star Break Travel & Recovery Day (Off Day)
      calendarDays.push({
        dayIndex,
        dateStr: formatIsoDate(cursorDate),
        month: cursorDate.getMonth(),
        dayOfMonth: cursorDate.getDate(),
        dayOfWeek: cursorDate.getDay(),
        isOffDay: true,
        isPostseason: false,
        isAllStarBreak: true,
        isAllStarDay: false,
        gameIds: [],
      });
      dayIndex++;
      cursorDate.setDate(cursorDate.getDate() + 1);
    } else if (
      (sIdx + 1) % 3 === 0 &&
      sIdx < orientedSeries.length - 1
    ) {
      // Regular travel off-day every 3 series
      maybeInsertDraftDay();
      const dateStr = formatIsoDate(cursorDate);
      calendarDays.push({
        dayIndex,
        dateStr,
        month: cursorDate.getMonth(),
        dayOfMonth: cursorDate.getDate(),
        dayOfWeek: cursorDate.getDay(),
        isOffDay: true,
        isPostseason: false,
        gameIds: [],
      });
      dayIndex++;
      cursorDate.setDate(cursorDate.getDate() + 1);
    }
  }

  const prospectsReleaseDayIndex = Math.min(
    DRAFT_PROSPECTS_RELEASE_DAY_INDEX,
    Math.max(0, calendarDays.length - 1),
  );
  if (calendarDays[prospectsReleaseDayIndex]) {
    calendarDays[prospectsReleaseDayIndex].isProspectReleaseDay = true;
  }
  const prospectsReleaseDateStr =
    calendarDays[prospectsReleaseDayIndex]?.dateStr ?? `${year}-05-10`;

  const tradeDeadlineIdx = Math.min(
    TRADE_DEADLINE_DAY_INDEX,
    Math.max(0, calendarDays.length - 1),
  );
  if (calendarDays[tradeDeadlineIdx]) {
    calendarDays[tradeDeadlineIdx].isTradeDeadlineDay = true;
  }

  return {
    calendarDays,
    games,
    prospectsReleaseDayIndex,
    prospectsReleaseDateStr,
    draftDayIndex,
    draftDateStr,
    allStarDayIndex,
    allStarDateStr,
  };
}

// ============================================================================
// ATTRIBUTE-DRIVEN PLAY-BY-PLAY & BOX SCORE SIMULATION ENGINE
// ============================================================================

interface ActiveBatterLine {
  player: Player;
  teamCode?: string;
  pa: number;
  ab: number;
  r: number;
  h: number;
  singles: number;
  doubles: number;
  triples: number;
  hr: number;
  rbi: number;
  bb: number;
  hbp: number;
  so: number;
  sf: number;
  sb: number;
  cs: number;
  e: number;
}

interface ActivePitcherLine {
  player: Player;
  teamCode?: string;
  startingBullpenStamina: number;
  outs: number;
  h: number;
  r: number;
  er: number;
  inningRunsAllowed: number;
  inningBaserunnersAllowed: number;
  bb: number;
  so: number;
  hr: number;
  abAllowed: number;
  battersFaced: number;
  pitchesThrown: number;
  strikes: number;
  decision: 'W' | 'L' | 'SV' | '';
  enteredInSaveSituation: boolean;
  blownSave: boolean;
  qualityStart: boolean;
  inheritedRunners: number;
  inheritedRunnersScored: number;
  e: number;
}

interface SimBaseRunner {
  batter: ActiveBatterLine;
  responsiblePitcher: ActivePitcherLine | null;
  reachedOnError: boolean;
  isGhostRunner?: boolean;
}

export function getTeamLineup(
  team: Team,
  opposingStarter?: Pick<Player, 'throws'> | null,
): Player[] {
  // Automatically skip injured starters and promote healthy bench depth cleanly
  const healthyStarters = team.roster
    .filter((p) => p.lineupSlot !== null && !isPlayerInjured(p))
    .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99));
  if (healthyStarters.length >= 9) return healthyStarters.slice(0, 9);
  const healthyBench = team.roster
    .filter(
      (p) =>
        p.lineupSlot === null &&
        (p.role === 'BENCH' || p.role === 'STARTER') &&
        !isPlayerInjured(p),
    )
    .sort((a, b) => {
      const aPlatoon = opposingStarter
        ? getPlatoonSplitMod(a, opposingStarter) * 100
        : 0;
      const bPlatoon = opposingStarter
        ? getPlatoonSplitMod(b, opposingStarter) * 100
        : 0;
      const aScore = a.overall + (a.stamina ?? 100) * 0.08 + aPlatoon;
      const bScore = b.overall + (b.stamina ?? 100) * 0.08 + bPlatoon;
      return bScore - aScore;
    });
  const combined = [...healthyStarters, ...healthyBench];
  if (combined.length >= 9) return combined.slice(0, 9);
  const fallback = team.roster.filter((p) => !combined.includes(p));
  return [...combined, ...fallback].slice(0, 9);
}

export function peekNextStarter(team: Team): Player {
  const {rotation, bullpen} = partitionPitchingStaff(team.roster);
  if (rotation.length > 0) {
    const baseIdx =
      ((team.rotationIndex % rotation.length) + rotation.length) %
      rotation.length;
    for (let offset = 0; offset < rotation.length; offset++) {
      const cand = rotation[(baseIdx + offset) % rotation.length];
      if (!isPlayerInjured(cand)) return cand;
    }
    return rotation[baseIdx] ?? rotation[0];
  }
  const healthyBullpen = bullpen.find((p) => !isPlayerInjured(p));
  return healthyBullpen ?? rotation[0] ?? team.roster[team.roster.length - 1];
}

export function getBullpen(team: Team): {
  relievers: Player[];
  closer: Player | null;
} {
  const {bullpen} = partitionPitchingStaff(team.roster);
  const closerCandidate =
    bullpen.find((p) => p.role === 'CL' && !isPlayerInjured(p)) ?? null;
  // Strictly exclude all IL (injured) pitchers and active SP1–SP5 rotation starters!
  // Already freshness-sorted (stamina desc -> consecutiveDays asc -> OVR desc -> id asc) via partitionPitchingStaff.
  const relievers = bullpen.filter(
    (p) => p.id !== closerCandidate?.id && !isPlayerInjured(p),
  );
  return {relievers, closer: closerCandidate};
}

export interface SimDevPaResolvedEvent {
  isStarter: boolean;
  passIdx: 0 | 1 | 2 | 3;
  outcome: 'SO' | 'BB' | 'HBP' | '1B' | '2B' | '3B' | 'HR' | 'OUT' | 'SF' | 'ERR';
}

export interface SimDevStarterPulledEvent {
  passIdx: 0 | 1 | 2 | 3;
  reason: string;
  battersFaced: number;
  outs: number;
}

export function simulateGame(
  game: ScheduledGame,
  awayTeam: Team,
  homeTeam: Team,
  options: {
    userTeamId: string;
    assistOn: boolean;
    keepDetailedBoxScore: boolean;
    isPostseason?: boolean;
    isExhibition?: boolean;
    isAllStar?: boolean;
    playerTeamCodeMap?: Record<string, string>;
    userTeamMorale?: number;
    /** @internal Optional dev-only instrumentation hook for TTO verification */
    onDevPaResolved?: (ev: SimDevPaResolvedEvent) => void;
    /** @internal Optional dev-only instrumentation hook for starter pull verification */
    onDevStarterPulled?: (ev: SimDevStarterPulledEvent) => void;
  },
): BoxScore {
  const offenseEnv = getConfig('offenseEnvironment');
  const homeAdv = getConfig('homeFieldAdvantage');
  const fatigueMult = getConfig('fatigueImpact');
  const ttoEffect = getTtoEffectMultiplier();
  const isNeutralParkSite = Boolean(
    options.isExhibition || options.isAllStar || game.isAllStar,
  );
  const effectivePark = isNeutralParkSite
    ? {hr: 1.0, babip: 1.0}
    : getEffectiveParkFactors(
        homeTeam.parkFactors,
        getParkEffectsMultiplier(),
      );

  const awayStarter = peekNextStarter(awayTeam);
  const homeStarter = peekNextStarter(homeTeam);
  const awayPen = getBullpen(awayTeam);
  const homePen = getBullpen(homeTeam);

  const awayLineup = getTeamLineup(awayTeam, homeStarter);
  const homeLineup = getTeamLineup(homeTeam, awayStarter);

  const awayBatLines: ActiveBatterLine[] = awayLineup.map((player) => ({
    player,
    teamCode: options.playerTeamCodeMap?.[player.id],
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
    e: 0,
  }));
  const homeBatLines: ActiveBatterLine[] = homeLineup.map((player) => ({
    player,
    teamCode: options.playerTeamCodeMap?.[player.id],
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
    e: 0,
  }));

  const makePitchLine = (
    player: Player,
    enteredInSaveSituation = false,
  ): ActivePitcherLine => ({
    player,
    teamCode: options.playerTeamCodeMap?.[player.id],
    startingBullpenStamina: options.isExhibition
      ? 100
      : getPitcherStamina(player),
    outs: 0,
    h: 0,
    r: 0,
    er: 0,
    inningRunsAllowed: 0,
    inningBaserunnersAllowed: 0,
    bb: 0,
    so: 0,
    hr: 0,
    abAllowed: 0,
    battersFaced: 0,
    pitchesThrown: 0,
    strikes: 0,
    decision: '',
    enteredInSaveSituation,
    blownSave: false,
    qualityStart: false,
    inheritedRunners: 0,
    inheritedRunnersScored: 0,
    e: 0,
  });

  const awayPitchLines: ActivePitcherLine[] = [makePitchLine(awayStarter)];
  const homePitchLines: ActivePitcherLine[] = [makePitchLine(homeStarter)];
  const awayPitcherFacedMap = new Map<string, number>();
  const homePitcherFacedMap = new Map<string, number>();
  const awayUsedPenIds = new Set<string>([awayStarter.id]);
  const homeUsedPenIds = new Set<string>([homeStarter.id]);
  let awayCloserUsed = false;
  let homeCloserUsed = false;

  const awayStaffMods = options.isExhibition
    ? computeStaffModifiers(undefined)
    : computeStaffModifiers(awayTeam.staff);
  const homeStaffMods = options.isExhibition
    ? computeStaffModifiers(undefined)
    : computeStaffModifiers(homeTeam.staff);

  // Live Effective Team Defense & Out-of-Position Penalty profiles (mutable on late-game subs)
  let awayDefAssignments = {...syncTeamDefensiveAssignments(awayTeam)};
  let homeDefAssignments = {...syncTeamDefensiveAssignments(homeTeam)};
  let awayDefProfile = computeTeamDefenseProfile(
    {...awayTeam, defensiveAssignments: awayDefAssignments},
    awayStarter,
  );
  let homeDefProfile = computeTeamDefenseProfile(
    {...homeTeam, defensiveAssignments: homeDefAssignments},
    homeStarter,
  );

  // Late-game CPU bench pools & exited batter tracking (ZERO mutation to user's club!)
  const awayStarterIdSet = new Set(awayLineup.map((p) => p.id));
  const homeStarterIdSet = new Set(homeLineup.map((p) => p.id));
  const awayUsedBenchIds = new Set<string>();
  const homeUsedBenchIds = new Set<string>();
  const awayExitedBatLines: ActiveBatterLine[] = [];
  const homeExitedBatLines: ActiveBatterLine[] = [];
  let awayPinchHitCount = 0;
  let homePinchHitCount = 0;
  let awayPinchRan = false;
  let homePinchRan = false;
  let awayDefSubInning = -1;
  let homeDefSubInning = -1;
  let awayBlowoutSubbed = false;
  let homeBlowoutSubbed = false;

  const makeActiveBatLine = (player: Player): ActiveBatterLine => ({
    player,
    teamCode: options.playerTeamCodeMap?.[player.id],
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
    e: 0,
  });

  const creditSimDefensiveError = (
    fieldingIsHome: boolean,
    assignedFielder: {playerId: string; position: string},
    activePitcher: ActivePitcherLine,
  ) => {
    if (assignedFielder.position === 'P') {
      activePitcher.e += 1;
      return;
    }
    const fieldingLines = fieldingIsHome ? homeBatLines : awayBatLines;
    const fieldingExited = fieldingIsHome
      ? homeExitedBatLines
      : awayExitedBatLines;
    const exact =
      fieldingLines.find((l) => l.player.id === assignedFielder.playerId) ??
      fieldingExited.find((l) => l.player.id === assignedFielder.playerId);
    if (exact) {
      exact.e += 1;
      return;
    }
    // Fallback: pick from active 8-man defense weighted toward infield & lower DEF rating
    const defMap = fieldingIsHome ? homeDefAssignments : awayDefAssignments;
    const dhId = defMap.DH;
    const nonDh = fieldingLines.filter((l) => l.player.id !== dhId);
    const pool = nonDh.length > 0 ? nonDh : fieldingLines;
    if (pool.length === 0) return;
    const weights = pool.map((l) => {
      const pos = l.player.position;
      const posW =
        pos === 'SS' || pos === '3B' || pos === '2B'
          ? 1.5
          : pos === '1B' || pos === 'C'
            ? 1.1
            : 0.75;
      const defWeak = Math.max(0.4, (95 - getSafePlayerDefense(l.player)) / 30);
      return posW * defWeak;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        pool[i].e += 1;
        return;
      }
    }
    pool[0].e += 1;
  };

  const getAvailableBenchForSim = (isAwaySide: boolean): Player[] => {
    const team = isAwaySide ? awayTeam : homeTeam;
    const startedSet = isAwaySide ? awayStarterIdSet : homeStarterIdSet;
    const usedSet = isAwaySide ? awayUsedBenchIds : homeUsedBenchIds;
    return team.roster.filter(
      (p) =>
        !isPitcherPlayer(p) &&
        !isPlayerInjured(p) &&
        !startedSet.has(p.id) &&
        !usedSet.has(p.id),
    );
  };

  const findAssignedSimFieldPos = (
    defMap: typeof awayDefAssignments,
    playerId: string,
  ): FieldPosition | undefined => {
    for (const pos of Object.keys(defMap) as FieldPosition[]) {
      if (defMap[pos] === playerId) return pos;
    }
    return undefined;
  };

  const toLateBatterProfile = (
    p: Player,
    defMap?: typeof awayDefAssignments,
  ) => ({
    playerId: p.id,
    name: p.name,
    position: p.position,
    defensivePosition: defMap ? findAssignedSimFieldPos(defMap, p.id) : undefined,
    bats: p.bats,
    age: p.age,
    contact: p.contact,
    power: p.power,
    speed: p.speed,
    defense: getPlayerDefenseSafe(p),
    stamina: typeof p.stamina === 'number' ? p.stamina : 100,
    overall: p.overall,
    potential: p.potential,
    seasonAb: p.batting.ab,
    seasonAvg: p.batting.ab > 0 ? p.batting.h / p.batting.ab : 0.25,
  });

  const applySimBatterSub = (
    isAwaySide: boolean,
    slotIndex: number,
    incomingPlayer: Player,
    fieldPosOverride?: Exclude<keyof typeof awayDefAssignments, 'DH'>,
  ) => {
    const lines = isAwaySide ? awayBatLines : homeBatLines;
    const exited = isAwaySide ? awayExitedBatLines : homeExitedBatLines;
    const usedSet = isAwaySide ? awayUsedBenchIds : homeUsedBenchIds;
    const defMap = isAwaySide ? awayDefAssignments : homeDefAssignments;
    const team = isAwaySide ? awayTeam : homeTeam;
    const activeP = isAwaySide
      ? awayPitchLines[awayPitchLines.length - 1]?.player ?? awayStarter
      : homePitchLines[homePitchLines.length - 1]?.player ?? homeStarter;

    const outgoing = lines[slotIndex];
    if (!outgoing) return;
    if (!exited.some((x) => x.player.id === outgoing.player.id)) {
      exited.push(outgoing);
    }
    usedSet.add(incomingPlayer.id);
    lines[slotIndex] = makeActiveBatLine(incomingPlayer);

    // Update game-local defensive alignment without mutating permanent team.defensiveAssignments
    if (fieldPosOverride) {
      defMap[fieldPosOverride] = incomingPlayer.id;
    } else {
      for (const pos of Object.keys(defMap) as Array<keyof typeof defMap>) {
        if (defMap[pos] === outgoing.player.id) {
          defMap[pos] = incomingPlayer.id;
          break;
        }
      }
    }
    const updatedProfile = computeTeamDefenseProfile(
      {...team, defensiveAssignments: defMap},
      activeP,
    );
    if (isAwaySide) awayDefProfile = updatedProfile;
    else homeDefProfile = updatedProfile;
  };

  const awayInnings: number[] = [];
  const homeInnings: number[] = [];
  let awayRuns = 0;
  let homeRuns = 0;
  let awayHits = 0;
  let homeHits = 0;
  let awayErrors = 0;
  let homeErrors = 0;
  let totalGidp = 0;
  let awayBatIdx = 0;
  let homeBatIdx = 0;
  const scoringPlays: string[] = [];
  let isWalkOff = false;

  let leadTeam: 'AWAY' | 'HOME' | 'TIE' = 'TIE';
  let winningPitcherCandidate: ActivePitcherLine | null = null;
  let losingPitcherCandidate: ActivePitcherLine | null = null;

  const chooseNextPitcher = (
    isHomeFielding: boolean,
    inning: number,
    leadMargin: number,
    bases: [SimBaseRunner | null, SimBaseRunner | null, SimBaseRunner | null],
    upcomingBatters: ReadonlyArray<Pick<Player, 'bats'>>,
    outs: number,
  ): ActivePitcherLine => {
    const hasRisp = Boolean(bases[1] || bases[2]);
    const runnersOnBase =
      (bases[0] ? 1 : 0) + (bases[1] ? 1 : 0) + (bases[2] ? 1 : 0);
    const lines = isHomeFielding ? homePitchLines : awayPitchLines;
    const current = lines[lines.length - 1];
    const isStarter = lines.length === 1;
    const mgrMods = isHomeFielding ? homeStaffMods : awayStaffMods;

    const fullStarterBudget = clampVal(
      Math.round(76 + (current.player.stamina - 40) * 0.52),
      82,
      105,
    );
    const starterFatigueBudget =
      current.startingBullpenStamina >= 85
        ? fullStarterBudget
        : Math.max(
            40,
            Math.round(
              fullStarterBudget *
                (0.5 + 0.5 * (current.startingBullpenStamina / 100)),
            ),
          );
    const baseBudget = options.isAllStar
      ? isStarter
        ? 34
        : 22
      : isStarter
        ? starterFatigueBudget
        : computeRelieverPitchBudget(current.startingBullpenStamina, false);

    const hookDecision = evaluateAiPitchingHook({
      isStarter,
      isAllStar: Boolean(options.isAllStar),
      inning,
      leadMargin,
      outsRecorded: current.outs,
      pitchesThrown: current.pitchesThrown,
      pitchBudget: baseBudget,
      runsAllowed: current.r,
      earnedRunsAllowed: current.er,
      inningRunsAllowed: current.inningRunsAllowed,
      inningBaserunnersAllowed: current.inningBaserunnersAllowed,
      startingBullpenStamina: current.startingBullpenStamina,
      hasRisp,
      runnersOnBase,
      battersFaced: current.battersFaced,
      managerGrade: mgrMods.managerGrade,
      starterHookScale: mgrMods.starterHookScale,
    });

    const pen = isHomeFielding ? homePen : awayPen;
    const usedIds = isHomeFielding ? homeUsedPenIds : awayUsedPenIds;
    const closerUsed = isHomeFielding ? homeCloserUsed : awayCloserUsed;
    const usedPitcherIds = new Set<string>(usedIds);
    for (const l of lines) usedPitcherIds.add(l.player.id);
    if (closerUsed && pen.closer) usedPitcherIds.add(pen.closer.id);

    // Build active bullpen candidate list matching Roster Bullpen order (excluding IL & SP1–SP5)
    const allBullpenPlayers: Player[] = [
      ...(pen.closer ? [pen.closer] : []),
      ...pen.relievers,
    ];
    const candidates = allBullpenPlayers.map((rp) => ({
      id: rp.id,
      role: rp.role,
      overall: rp.overall,
      throws: rp.throws,
      bullpenStamina: options.isExhibition ? 100 : getRelieverStamina(rp),
      consecutiveDaysPitched: options.isExhibition
        ? 0
        : (rp.consecutiveDaysPitched ?? 0),
      restDays: rp.restDays,
      rotationSlot: rp.rotationSlot,
      bullpenSlot: rp.bullpenSlot,
      used: usedPitcherIds.has(rp.id),
      injured: isPlayerInjured(rp),
      playerRef: rp,
    }));

    const closerHandoff =
      !options.isAllStar &&
      shouldBringInCloserForSave(candidates, {
        isStarter,
        currentPitcherRole: current.player.role,
        currentOutsRecorded: current.outs,
        inning,
        leadMargin,
        usedPitcherIds,
      });

    if (!hookDecision.shouldPull && !closerHandoff) return current;

    const isMidInning =
      outs > 0 || Boolean(bases[0] || bases[1] || bases[2]);
    const leverage = computeLeverageIndex({
      inning,
      leadMargin,
      outs,
      runnersOn: runnersOnBase,
    });
    const dueUpBatter = upcomingBatters[0];
    const chosen = selectNextRelieverTopDown(candidates, {
      inning,
      leadMargin,
      outs,
      runnersOn: runnersOnBase,
      leverage,
      managerIq: mgrMods.highLeverageBullpenIq,
      batterBats: dueUpBatter?.bats,
      usedPitcherIds,
      upcomingBatters,
      isMidInning,
    });
    if (!chosen) return current;

    const isSaveOpportunity = inning >= 7 && leadMargin >= 1 && leadMargin <= 3;
    if (chosen.playerRef.role === 'CL') {
      if (isHomeFielding) homeCloserUsed = true;
      else awayCloserUsed = true;
    }
    usedIds.add(chosen.playerRef.id);
    const next = makePitchLine(chosen.playerRef, isSaveOpportunity);
    let inheritedCount = 0;
    for (const r of bases) {
      if (r && r.responsiblePitcher && r.responsiblePitcher !== next) {
        inheritedCount += 1;
      }
    }
    next.inheritedRunners += inheritedCount;
    lines.push(next);
    if (isStarter && options.onDevStarterPulled) {
      const pullPassIdx = Math.min(
        3,
        Math.floor(Math.max(0, current.battersFaced) / 9),
      ) as 0 | 1 | 2 | 3;
      options.onDevStarterPulled({
        passIdx: pullPassIdx,
        reason: hookDecision.shouldPull ? hookDecision.reason : 'CLOSER_HANDOFF',
        battersFaced: current.battersFaced,
        outs: current.outs,
      });
    }
    if (isHomeFielding) homePitcherFacedMap.clear();
    else awayPitcherFacedMap.clear();
    return next;
  };

  const simulateHalfInning = (inning: number, isTop: boolean): number => {
    const battingTeam = isTop ? awayTeam : homeTeam;
    const fieldingTeam = isTop ? homeTeam : awayTeam;
    const batLines = isTop ? awayBatLines : homeBatLines;
    const isHomeFielding = isTop;

    let halfRuns = 0;
    let outs = 0;
    let inningErrorOuts = 0;
    let bases: [
      SimBaseRunner | null,
      SimBaseRunner | null,
      SimBaseRunner | null,
    ] = [null, null, null];

    // Reset per-half-inning meltdown trackers on the current fielding pitcher
    const startFieldingPitcher = isHomeFielding
      ? homePitchLines[homePitchLines.length - 1]
      : awayPitchLines[awayPitchLines.length - 1];
    if (startFieldingPitcher) {
      startFieldingPitcher.inningRunsAllowed = 0;
      startFieldingPitcher.inningBaserunnersAllowed = 0;
    }

    if (inning >= 10 && !options.isPostseason) {
      const prevIdx =
        ((isTop ? awayBatIdx : homeBatIdx) - 1 + batLines.length) %
        batLines.length;
      bases[1] = {
        batter: batLines[prevIdx],
        responsiblePitcher: null,
        reachedOnError: true,
        isGhostRunner: true,
      };
    }

    const makeRunner = (
      batter: ActiveBatterLine,
      activePitcher: ActivePitcherLine,
      reachedOnError = false,
    ): SimBaseRunner => ({
      batter,
      responsiblePitcher: activePitcher,
      reachedOnError,
    });

    // Official Baseball Rule 9.16(g): on a fielder's choice retiring a lead runner,
    // transfer the put-out runner's responsible pitcher & earned status to the batter-runner
    const makeFcRunner = (
      batter: ActiveBatterLine,
      putOutRunner: SimBaseRunner,
      activePitcher: ActivePitcherLine,
    ): SimBaseRunner => ({
      batter,
      responsiblePitcher: putOutRunner.responsiblePitcher ?? activePitcher,
      reachedOnError: putOutRunner.reachedOnError,
      isGhostRunner: putOutRunner.isGhostRunner,
    });

    const recordRun = (
      runner: SimBaseRunner,
      activePitcher: ActivePitcherLine,
      playEarned: boolean,
    ) => {
      const prevFieldingLead = isHomeFielding
        ? homeRuns - awayRuns
        : awayRuns - homeRuns;
      const responsiblePitcher = runner.responsiblePitcher ?? activePitcher;
      const isInherited = responsiblePitcher !== activePitcher;
      const isEarned =
        playEarned &&
        !runner.reachedOnError &&
        !runner.isGhostRunner &&
        outs + inningErrorOuts < 3;

      runner.batter.r += 1;
      halfRuns += 1;
      responsiblePitcher.r += 1;
      responsiblePitcher.inningRunsAllowed += 1;
      if (isEarned) {
        responsiblePitcher.er += 1;
      }
      if (isInherited) {
        activePitcher.inheritedRunnersScored += 1;
      }
      if (isTop) awayRuns += 1;
      else homeRuns += 1;

      const nextFieldingLead = isHomeFielding
        ? homeRuns - awayRuns
        : awayRuns - homeRuns;
      if (
        activePitcher.enteredInSaveSituation &&
        !activePitcher.blownSave &&
        prevFieldingLead > 0 &&
        nextFieldingLead <= 0
      ) {
        activePitcher.blownSave = true;
      }

      const newLead: 'AWAY' | 'HOME' | 'TIE' =
        awayRuns > homeRuns ? 'AWAY' : homeRuns > awayRuns ? 'HOME' : 'TIE';
      if (newLead === 'TIE') {
        losingPitcherCandidate = null;
        winningPitcherCandidate = null;
      } else if (newLead !== leadTeam) {
        // Official Baseball Rule 9.17(d): pitcher responsible for the go-ahead run takes the Loss
        losingPitcherCandidate = responsiblePitcher;
        const oppLines = isTop ? awayPitchLines : homePitchLines;
        winningPitcherCandidate = oppLines[oppLines.length - 1];
      }
      leadTeam = newLead;
    };

    const labelPrefix = `${isTop ? 'T' : 'B'}${inning}`;
    let safetyPa = 0;

    // Late-game CPU Defensive Replacement (8th/9th, protecting 1-3 run lead)
    // & Blowout Youth Sub (8th/9th, score diff >= 6) — STRICTLY CPU teams only!
    if (!options.isExhibition && inning >= 8) {
      const fieldingIsAway = !isHomeFielding;
      const fieldingIsCpu = fieldingTeam.id !== options.userTeamId;
      const startFieldingLead = isHomeFielding
        ? homeRuns - awayRuns
        : awayRuns - homeRuns;

      if (fieldingIsCpu) {
        const alreadyDefSubbedThisInning = fieldingIsAway
          ? awayDefSubInning === inning
          : homeDefSubInning === inning;
        if (
          !alreadyDefSubbedThisInning &&
          startFieldingLead >= 1 &&
          startFieldingLead <= 3
        ) {
          const defLines = fieldingIsAway ? awayBatLines : homeBatLines;
          const activeIds = new Set(defLines.map((l) => l.player.id));
          const defProf = fieldingIsAway ? awayDefProfile : homeDefProfile;
          const availBench = getAvailableBenchForSim(fieldingIsAway);
          const defMove = evaluateCpuDefensiveReplacement({
            inning,
            fieldingLead: startFieldingLead,
            activeFielders: buildActiveFielderDefCandidates(defProf, activeIds),
            availableBench: availBench.map((b) => ({
              playerId: b.id,
              name: b.name,
              position: b.position,
              defense: getPlayerDefenseSafe(b),
              playerRef: b,
            })),
          });
          if (defMove) {
            const outIdx = defLines.findIndex(
              (l) => l.player.id === defMove.outgoingPlayerId,
            );
            const inPlayer = availBench.find(
              (b) => b.id === defMove.incomingPlayerId,
            );
            if (outIdx >= 0 && inPlayer) {
              applySimBatterSub(fieldingIsAway, outIdx, inPlayer, defMove.fieldPos);
              if (fieldingIsAway) awayDefSubInning = inning;
              else homeDefSubInning = inning;
            }
          }
        }
      }

      // Blowout Youth At-Bats (8th/9th inning, score diff >= 6) for CPU batting club
      const battingIsAway = isTop;
      const battingIsCpu = battingTeam.id !== options.userTeamId;
      const alreadyBlowoutSubbed = battingIsAway
        ? awayBlowoutSubbed
        : homeBlowoutSubbed;
      if (
        battingIsCpu &&
        !alreadyBlowoutSubbed &&
        Math.abs(awayRuns - homeRuns) >= 6
      ) {
        const availBench = getAvailableBenchForSim(battingIsAway);
        const youthMove = evaluateCpuBlowoutYouthSub({
          inning,
          scoreDiffAbs: Math.abs(awayRuns - homeRuns),
          activeStarters: batLines.map((l, idx) => ({
            lineIndex: idx,
            playerId: l.player.id,
            name: l.player.name,
            position: l.player.position,
            age: l.player.age,
            stamina: typeof l.player.stamina === 'number' ? l.player.stamina : 100,
          })),
          availableBench: availBench.map((b) => toLateBatterProfile(b)),
        });
        if (youthMove) {
          const inPlayer = availBench.find(
            (b) => b.id === youthMove.incomingBench.playerId,
          );
          if (inPlayer) {
            applySimBatterSub(battingIsAway, youthMove.lineIndex, inPlayer);
            if (battingIsAway) awayBlowoutSubbed = true;
            else homeBlowoutSubbed = true;
          }
        }
      }
    }

    while (outs < 3 && safetyPa < 40) {
      safetyPa++;
      const fieldingLead = isHomeFielding
        ? homeRuns - awayRuns
        : awayRuns - homeRuns;
      const curBatIdxForPen = isTop ? awayBatIdx : homeBatIdx;
      const upcomingBatters: Array<Pick<Player, 'bats'>> = [];
      if (batLines.length > 0) {
        for (let k = 0; k < Math.min(3, batLines.length); k++) {
          const dueLine = batLines[(curBatIdxForPen + k) % batLines.length];
          if (dueLine) upcomingBatters.push(dueLine.player);
        }
      }
      const pitcherLine = chooseNextPitcher(
        isHomeFielding,
        inning,
        fieldingLead,
        bases,
        upcomingBatters,
        outs,
      );

      // Stamp any pre-first-pitch extra-inning ghost runner to the pitcher starting the half-inning
      for (const r of bases) {
        if (r && r.isGhostRunner && !r.responsiblePitcher) {
          r.responsiblePitcher = pitcherLine;
        }
      }

      // Occasional Stolen Base attempt if runner on 1st and 2nd open (BEFORE advancing batter index!)
      if (bases[0] && !bases[1] && bases[0].batter.player.speed >= 54) {
        const runner = bases[0];
        const sbAttemptProb =
          runner.batter.player.speed >= 66
            ? (runner.batter.player.speed - 55) / 225
            : (runner.batter.player.speed - 48) / 520;
        if (Math.random() < sbAttemptProb) {
          const catcherDef = isTop
            ? (homeDefProfile.slots.C?.fit?.effectiveDefense ?? 60)
            : (awayDefProfile.slots.C?.fit?.effectiveDefense ?? 60);
          const catcherMod = ((catcherDef - 62) / 40) * 0.06;
          const successProb = clampVal(
            0.56 + (runner.batter.player.speed - 50) * 0.0068 - catcherMod,
            0.45,
            0.9,
          );
          pitcherLine.pitchesThrown += 1;
          if (Math.random() < successProb) {
            runner.batter.sb += 1;
            bases[1] = runner;
            bases[0] = null;
          } else {
            runner.batter.cs += 1;
            bases[0] = null;
            outs += 1;
            pitcherLine.outs += 1;
            if (outs >= 3) {
              bases = [null, null, null];
              break;
            }
          }
        }
      }

      const curBatIdx = isTop ? awayBatIdx : homeBatIdx;
      const slotIdx = curBatIdx % batLines.length;

      // Late-Game CPU Offense Decisions (Pinch-Runner BEFORE Pinch-Hitter — CPU clubs ONLY!)
      if (
        !options.isExhibition &&
        inning >= 7 &&
        battingTeam.id !== options.userTeamId
      ) {
        const battingIsAway = isTop;
        const batRuns = battingIsAway ? awayRuns : homeRuns;
        const fldRuns = battingIsAway ? homeRuns : awayRuns;
        const runnersOn =
          (bases[0] ? 1 : 0) + (bases[1] ? 1 : 0) + (bases[2] ? 1 : 0);
        let cachedBatManagerIq: number | undefined;
        let cachedLeverage: number | undefined;
        const getBatManagerIq = () => {
          if (cachedBatManagerIq === undefined) {
            cachedBatManagerIq = battingIsAway
              ? awayStaffMods.highLeverageBullpenIq
              : homeStaffMods.highLeverageBullpenIq;
          }
          return cachedBatManagerIq;
        };
        const getPaLeverage = () => {
          if (cachedLeverage === undefined) {
            cachedLeverage = computeLeverageIndex({
              inning,
              leadMargin: fldRuns - batRuns,
              outs,
              runnersOn,
            });
          }
          return cachedLeverage;
        };

        // 1. Late-Game CPU Pinch-Runner Check (8th+ inning, 0-1 outs, tied or down 1, max 1/game)
        const pinchRanUsed = battingIsAway ? awayPinchRan : homePinchRan;
        const subsUsedBeforePr = battingIsAway
          ? awayPinchHitCount
          : homePinchHitCount;
        if (
          inning >= 8 &&
          outs <= 1 &&
          (batRuns === fldRuns || fldRuns - batRuns === 1) &&
          subsUsedBeforePr < 3 &&
          !pinchRanUsed &&
          (bases[0] || bases[1])
        ) {
          const availBenchPr = getAvailableBenchForSim(battingIsAway);
          if (availBenchPr.length > 0) {
            const batDefMap = battingIsAway
              ? awayDefAssignments
              : homeDefAssignments;
            const prPick = evaluateCpuPinchRunDecision({
              inning,
              battingRuns: batRuns,
              fieldingRuns: fldRuns,
              outs,
              runnerOnFirst: bases[0]
                ? toLateBatterProfile(bases[0].batter.player, batDefMap)
                : null,
              runnerOnSecond: bases[1]
                ? toLateBatterProfile(bases[1].batter.player, batDefMap)
                : null,
              availableBench: availBenchPr.map((b) => toLateBatterProfile(b)),
              alreadySubbedCount: subsUsedBeforePr,
              alreadyPinchRan: pinchRanUsed,
              managerIq: getBatManagerIq(),
              leverage: getPaLeverage(),
            });
            if (prPick) {
              const runnerObj = bases[prPick.baseIndex];
              const inPlayer = availBenchPr.find(
                (b) => b.id === prPick.runner.playerId,
              );
              if (runnerObj && inPlayer) {
                const runnerSlotIdx = batLines.findIndex(
                  (l) => l.player.id === runnerObj.batter.player.id,
                );
                if (runnerSlotIdx >= 0) {
                  applySimBatterSub(battingIsAway, runnerSlotIdx, inPlayer);
                  // Re-point occupied base runner at pinch-runner's line while preserving
                  // responsiblePitcher, reachedOnError, and isGhostRunner completely unchanged
                  runnerObj.batter = batLines[runnerSlotIdx];
                  if (battingIsAway) {
                    awayPinchHitCount += 1;
                    awayPinchRan = true;
                  } else {
                    homePinchHitCount += 1;
                    homePinchRan = true;
                  }
                }
              }
            }
          }
        }

        // 2. Late-Game CPU Pinch-Hitter Check (7th+ inning, close game <= 2 runs)
        const subsUsedForPh = battingIsAway
          ? awayPinchHitCount
          : homePinchHitCount;
        if (
          Math.abs(batRuns - fldRuns) <= 2 &&
          subsUsedForPh < 3 &&
          (runnersOn > 0 || batRuns <= fldRuns)
        ) {
          const availBench = getAvailableBenchForSim(battingIsAway);
          if (availBench.length > 0) {
            const batDefMap = battingIsAway
              ? awayDefAssignments
              : homeDefAssignments;
            const phPick = evaluateCpuPinchHitDecision({
              inning,
              battingRuns: batRuns,
              fieldingRuns: fldRuns,
              runnersOnBase: runnersOn > 0,
              currentBatter: toLateBatterProfile(
                batLines[slotIdx].player,
                batDefMap,
              ),
              availableBench: availBench.map((b) => toLateBatterProfile(b)),
              alreadySubbedCount: subsUsedForPh,
              activePitcher: pitcherLine.player,
              managerIq: getBatManagerIq(),
              leverage: getPaLeverage(),
              outs,
              activePitcherOverall: pitcherLine.player.overall,
            });
            if (phPick) {
              const inPlayer = availBench.find((b) => b.id === phPick.playerId);
              if (inPlayer) {
                applySimBatterSub(battingIsAway, slotIdx, inPlayer);
                if (battingIsAway) awayPinchHitCount += 1;
                else homePinchHitCount += 1;
              }
            }
          }
        }
      }

      const batterLine = batLines[slotIdx];
      if (isTop) awayBatIdx = (awayBatIdx + 1) % batLines.length;
      else homeBatIdx = (homeBatIdx + 1) % batLines.length;

      pitcherLine.battersFaced += 1;
      batterLine.pa += 1;

      const b = batterLine.player;
      const p = pitcherLine.player;
      const isStarter =
        (isHomeFielding ? homePitchLines : awayPitchLines)[0] === pitcherLine;
      const fieldingMedicalLvl = !options.isExhibition
        ? (fieldingTeam.ballparkState?.facilities?.medical ?? 1)
        : 1;
      const fullSpBudget = clampVal(
        Math.round(76 + (p.stamina - 40) * 0.52),
        82,
        105,
      );
      const pitchBudget = isStarter
        ? pitcherLine.startingBullpenStamina >= 85 || options.isExhibition
          ? fullSpBudget
          : Math.max(
              40,
              Math.round(
                fullSpBudget *
                  (0.5 + 0.5 * (pitcherLine.startingBullpenStamina / 100)),
              ),
            )
        : computeRelieverPitchBudget(
            pitcherLine.startingBullpenStamina,
            Boolean(options.isAllStar),
          );
      // Medical / Rehab Center slows home-game pitcher fatigue buildup
      const homeMedicalLvl = homeTeam.ballparkState?.facilities?.medical ?? 1;
      const medicalFatigueScale =
        !options.isExhibition && isHomeFielding
          ? Math.max(0.72, 1 - (homeMedicalLvl - 1) * 0.05)
          : 1;

      // Multi-day carryover fatigue penalties for Tired/Gassed relievers AND short-rest starters (<65%)!
      const effectiveRelStam =
        !options.isExhibition && !isStarter
          ? computeInGameRelieverEffectiveStamina(
              pitcherLine.startingBullpenStamina,
              pitcherLine.pitchesThrown,
              fieldingMedicalLvl,
            )
          : !options.isExhibition &&
              isStarter &&
              pitcherLine.startingBullpenStamina < 65
            ? clampVal(
                pitcherLine.startingBullpenStamina -
                  pitcherLine.pitchesThrown * 0.45,
                0,
                100,
              )
            : 100;
      const relPenalties =
        !options.isExhibition &&
        (!isStarter || pitcherLine.startingBullpenStamina < 65)
          ? computeRelieverFatiguePenalties(effectiveRelStam)
          : null;

      // Training Lab & Team Morale subtle performance modifiers (bounded inside PA model)
      const batTrainingBonus = !options.isExhibition
        ? ((battingTeam.ballparkState?.facilities?.training ?? 1) - 1) * 0.006
        : 0;
      const pitchTrainingBonus = !options.isExhibition
        ? ((fieldingTeam.ballparkState?.facilities?.training ?? 1) - 1) * 0.006
        : 0;
      const moraleVal = options.userTeamMorale ?? 65;
      const moraleDeltaMod = clampVal(((moraleVal - 65) / 100) * 0.03, -0.025, 0.025);
      const batMoraleBonus =
        !options.isExhibition && battingTeam.id === options.userTeamId
          ? moraleDeltaMod
          : 0;
      const pitchMoraleBonus =
        !options.isExhibition && fieldingTeam.id === options.userTeamId
          ? moraleDeltaMod
          : 0;

      // Staff Simulation Modifiers (Manager clutch, Hitting Coach AVG, Pitching Coach ERA + Pitcher Control)
      const batStaffMods = isTop ? awayStaffMods : homeStaffMods;
      const fieldStaffMods = isTop ? homeStaffMods : awayStaffMods;
      const isClutchMoment =
        !options.isExhibition &&
        (inning >= 10 || (inning >= 7 && Math.abs(awayRuns - homeRuns) <= 2));
      const batClutchBonus = isClutchMoment ? batStaffMods.clutchWinEdge * 0.5 : 0;
      const fieldClutchBonus = isClutchMoment
        ? fieldStaffMods.clutchWinEdge * 0.5
        : 0;

      const userBatBoost =
        (options.assistOn &&
        !options.isExhibition &&
        battingTeam.id === options.userTeamId
          ? 0.045
          : 0) +
        batTrainingBonus +
        batMoraleBonus +
        batClutchBonus;
      const userPitchBoost =
        (options.assistOn &&
        !options.isExhibition &&
        fieldingTeam.id === options.userTeamId
          ? 0.04
          : 0) +
        pitchTrainingBonus +
        pitchMoraleBonus +
        fieldClutchBonus;

      const rawControl =
        typeof p.control === 'number' && Number.isFinite(p.control)
          ? p.control
          : p.velocity;
      const fieldDef = isTop ? homeDefProfile : awayDefProfile;
      const activeFaceMap = isHomeFielding
        ? homePitcherFacedMap
        : awayPitcherFacedMap;
      const timesFacedPitcher = activeFaceMap.get(b.id) ?? 0;

      const paProbs = computeCalibratedPaProbs({
        batterContact: b.contact,
        batterPower: b.power,
        batterSpeed: b.speed,
        batterBats: b.bats,
        pitcherVelocity: p.velocity,
        pitcherControl: rawControl,
        pitcherMovement: getPitcherMovement(p),
        pitcherThrows: p.throws,
        fieldDefBabipModifier: fieldDef.babipModifier,
        offenseEnv,
        homeAdv,
        isHomeBatting: !isTop,
        fatigueMult,
        pitchesThrown: pitcherLine.pitchesThrown,
        pitchBudget,
        medicalFatigueScale,
        relieverPenalties: relPenalties,
        batterSituationalMod: userBatBoost,
        pitcherSituationalMod: userPitchBoost,
        hittingCoachAvgMod: batStaffMods.battingAvgMod,
        pitchingCoachEdge: fieldStaffMods.pitchingSimEdge,
        isExhibition: Boolean(options.isExhibition),
        parkHrFactor: effectivePark.hr,
        parkBabipFactor: effectivePark.babip,
        timesFacedPitcher,
        ttoEffect,
        pitcherStaminaRating: p.stamina,
      });

      const pSO = paProbs.kProb;
      const pBB = paProbs.bbProb;
      const pHBP = paProbs.hbpProb;
      const pHR = paProbs.hrProb;
      const pHitInPlay = paProbs.hitInPlayProb;
      const paPitchCtx: PaPitchContext = {
        batterId: b.id,
        batterContact: b.contact,
        batterPower: b.power,
        batterSpeed: b.speed,
        pitcherControl: paProbs.effectiveControl,
        bipPoolProb: paProbs.bipPoolProb,
        relieverTier: relPenalties?.tier,
      };

      const roll = Math.random();
      let runsOnPlay = 0;
      let paOutcomeForDev: SimDevPaResolvedEvent['outcome'] = 'OUT';

      if (roll < pSO) {
        paOutcomeForDev = 'SO';
        const pd = rollPaPitchBreakdown('SO', paPitchCtx);
        pitcherLine.pitchesThrown += pd.pitches;
        pitcherLine.strikes += pd.strikes;
        batterLine.ab += 1;
        batterLine.so += 1;
        pitcherLine.abAllowed += 1;
        pitcherLine.so += 1;
        pitcherLine.outs += 1;
        outs += 1;
        if (outs >= 3) bases = [null, null, null];
      } else if (roll < pSO + pBB) {
        paOutcomeForDev = 'BB';
        const pd = rollPaPitchBreakdown('BB', paPitchCtx);
        pitcherLine.pitchesThrown += pd.pitches;
        pitcherLine.strikes += pd.strikes;
        batterLine.bb += 1;
        pitcherLine.bb += 1;
        pitcherLine.inningBaserunnersAllowed += 1;
        const batterRunner = makeRunner(batterLine, pitcherLine);
        if (bases[0] && bases[1] && bases[2]) {
          recordRun(bases[2], pitcherLine, true);
          batterLine.rbi += 1;
          runsOnPlay += 1;
          bases = [batterRunner, bases[0], bases[1]];
          if (scoringPlays.length < 16) {
            scoringPlays.push(
              `${labelPrefix}: ${shortName(b.name)} bases-loaded walk (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
            );
          }
        } else if (bases[0] && bases[1]) {
          bases = [batterRunner, bases[0], bases[1]];
        } else if (bases[0]) {
          bases = [batterRunner, bases[0], bases[2]];
        } else {
          bases = [batterRunner, bases[1], bases[2]];
        }
      } else if (roll < pSO + pBB + pHBP) {
        paOutcomeForDev = 'HBP';
        const pd = rollPaPitchBreakdown('HBP', paPitchCtx);
        pitcherLine.pitchesThrown += pd.pitches;
        pitcherLine.strikes += pd.strikes;
        batterLine.hbp += 1;
        pitcherLine.inningBaserunnersAllowed += 1;
        const batterRunner = makeRunner(batterLine, pitcherLine);
        if (bases[0] && bases[1] && bases[2]) {
          recordRun(bases[2], pitcherLine, true);
          batterLine.rbi += 1;
          runsOnPlay += 1;
          bases = [batterRunner, bases[0], bases[1]];
          if (scoringPlays.length < 16) {
            scoringPlays.push(
              `${labelPrefix}: ${shortName(b.name)} bases-loaded HBP (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
            );
          }
        } else if (bases[0] && bases[1]) {
          bases = [batterRunner, bases[0], bases[1]];
        } else if (bases[0]) {
          bases = [batterRunner, bases[0], bases[2]];
        } else {
          bases = [batterRunner, bases[1], bases[2]];
        }
      } else if (roll < pSO + pBB + pHBP + pHR) {
        paOutcomeForDev = 'HR';
        const pd = rollPaPitchBreakdown('HR', paPitchCtx);
        pitcherLine.pitchesThrown += pd.pitches;
        pitcherLine.strikes += pd.strikes;
        batterLine.ab += 1;
        batterLine.h += 1;
        batterLine.hr += 1;
        pitcherLine.abAllowed += 1;
        pitcherLine.h += 1;
        pitcherLine.hr += 1;
        pitcherLine.inningBaserunnersAllowed += 1;
        if (isTop) awayHits += 1;
        else homeHits += 1;

        for (let idx = 2; idx >= 0; idx--) {
          if (bases[idx]) {
            recordRun(bases[idx]!, pitcherLine, true);
            runsOnPlay += 1;
          }
        }
        recordRun(makeRunner(batterLine, pitcherLine), pitcherLine, true);
        runsOnPlay += 1;
        batterLine.rbi += runsOnPlay;
        bases = [null, null, null];

        const hrType =
          runsOnPlay === 4
            ? 'Grand Slam'
            : runsOnPlay === 1
              ? 'solo HR'
              : `${runsOnPlay}-run HR`;
        if (scoringPlays.length < 16) {
          scoringPlays.push(
            `${labelPrefix}: ${shortName(b.name)} ${hrType} (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
          );
        }
      } else if (roll < pSO + pBB + pHBP + pHR + pHitInPlay) {
        const pd = rollPaPitchBreakdown('HIT', paPitchCtx);
        pitcherLine.pitchesThrown += pd.pitches;
        pitcherLine.strikes += pd.strikes;
        batterLine.ab += 1;
        batterLine.h += 1;
        pitcherLine.abAllowed += 1;
        pitcherLine.h += 1;
        pitcherLine.inningBaserunnersAllowed += 1;
        if (isTop) awayHits += 1;
        else homeHits += 1;

        const batterRunner = makeRunner(batterLine, pitcherLine);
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
          paOutcomeForDev = '3B';
          batterLine.triples += 1;
          for (let idx = 2; idx >= 0; idx--) {
            if (bases[idx]) {
              recordRun(bases[idx]!, pitcherLine, true);
              runsOnPlay += 1;
            }
          }
          batterLine.rbi += runsOnPlay;
          bases = [null, null, batterRunner];
          if (runsOnPlay > 0 && scoringPlays.length < 16) {
            scoringPlays.push(
              `${labelPrefix}: ${shortName(b.name)} ${runsOnPlay}-RBI triple (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
            );
          }
        } else if (subRoll < p3B + p2B) {
          paOutcomeForDev = '2B';
          batterLine.doubles += 1;
          if (bases[2]) {
            recordRun(bases[2], pitcherLine, true);
            runsOnPlay += 1;
          }
          if (bases[1]) {
            recordRun(bases[1], pitcherLine, true);
            runsOnPlay += 1;
          }
          let newThird: SimBaseRunner | null = null;
          if (bases[0]) {
            if (bases[0].batter.player.speed >= 74 || Math.random() < 0.4) {
              recordRun(bases[0], pitcherLine, true);
              runsOnPlay += 1;
            } else {
              newThird = bases[0];
            }
          }
          batterLine.rbi += runsOnPlay;
          bases = [null, batterRunner, newThird];
          if (runsOnPlay > 0 && scoringPlays.length < 16) {
            scoringPlays.push(
              `${labelPrefix}: ${shortName(b.name)} ${runsOnPlay > 1 ? `${runsOnPlay}-RBI ` : 'RBI '}double (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
            );
          }
        } else {
          paOutcomeForDev = '1B';
          batterLine.singles += 1;
          if (bases[2]) {
            recordRun(bases[2], pitcherLine, true);
            runsOnPlay += 1;
          }
          let newThird: SimBaseRunner | null = null;
          if (bases[1]) {
            if (bases[1].batter.player.speed >= 72 || Math.random() < 0.54) {
              recordRun(bases[1], pitcherLine, true);
              runsOnPlay += 1;
            } else {
              newThird = bases[1];
            }
          }
          const newSecond = bases[0];
          batterLine.rbi += runsOnPlay;
          bases = [batterRunner, newSecond, newThird];
          if (runsOnPlay > 0 && scoringPlays.length < 16) {
            scoringPlays.push(
              `${labelPrefix}: ${shortName(b.name)} ${runsOnPlay > 1 ? `${runsOnPlay}-RBI ` : 'RBI '}single (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
            );
          }
        }
      } else {
        const pd = rollPaPitchBreakdown('OUT', paPitchCtx);
        pitcherLine.pitchesThrown += pd.pitches;
        pitcherLine.strikes += pd.strikes;
        const r1Before = bases[0];
        const r2Before = bases[1];
        const r3Before = bases[2];

        const battedType = rollBattedBallOutType(
          Boolean(r3Before),
          outs,
          paProbs.pitcherMoveDelta,
        );
        const assignedFielder = resolveFielderFromDefenseProfile(
          battedType,
          fieldDef,
        );
        const errThreshold = computeErrorChanceForFielder(
          assignedFielder,
          battedType,
        );

        if (Math.random() < errThreshold) {
          paOutcomeForDev = 'ERR';
          batterLine.ab += 1;
          pitcherLine.abAllowed += 1;
          if (isTop) homeErrors += 1;
          else awayErrors += 1;
          creditSimDefensiveError(isTop, assignedFielder, pitcherLine);
          if (r3Before) {
            recordRun(r3Before, pitcherLine, false);
            runsOnPlay += 1;
          }
          inningErrorOuts += 1;
          bases = [makeRunner(batterLine, pitcherLine, true), r1Before, r2Before];
          if (runsOnPlay > 0 && scoringPlays.length < 16) {
            scoringPlays.push(
              `${labelPrefix}: Run scores on ${assignedFielder.shortName} (${assignedFielder.position}) error (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
            );
          }
        } else if (battedType === 'sac_fly' && r3Before && outs < 2) {
          paOutcomeForDev = 'SF';
          outs += 1;
          pitcherLine.outs += 1;
          recordRun(r3Before, pitcherLine, true);
          batterLine.sf += 1;
          batterLine.rbi += 1;
          bases = [r1Before, r2Before, null];
          if (scoringPlays.length < 16) {
            scoringPlays.push(
              `${labelPrefix}: ${shortName(b.name)} sac fly (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
            );
          }
        } else if (battedType === 'groundout') {
          batterLine.ab += 1;
          pitcherLine.abAllowed += 1;

          if (r1Before && outs < 2) {
            const infieldDefBonus =
              ((assignedFielder.effectiveDefense - 68) / 100) * 0.06;
            const speedPenalty = ((b.speed - 64) / 100) * 0.075;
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
              totalGidp += 1;
              const outsBefore = outs;
              outs += 2;
              pitcherLine.outs += 2;
              if (outsBefore + 2 >= 3) {
                bases = [null, null, null];
              } else {
                if (r3Before) {
                  recordRun(r3Before, pitcherLine, true);
                  runsOnPlay += 1;
                  if (scoringPlays.length < 16) {
                    scoringPlays.push(
                      `${labelPrefix}: ${shortName(r3Before.batter.player.name)} scores on DP (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
                    );
                  }
                }
                bases = [null, null, r2Before];
              }
            } else if (gbRoll < dpProb + 0.34) {
              // Fielder's Choice (counts as AB, not a hit; batter safe at 1st)
              outs += 1;
              pitcherLine.outs += 1;
              if (r2Before && r3Before) {
                const throwHome =
                  assignedFielder.position === 'P' ||
                  assignedFielder.position === 'C' ||
                  assignedFielder.position === '1B' ||
                  Math.random() < 0.45;
                if (throwHome) {
                  bases = [
                    makeFcRunner(batterLine, r3Before, pitcherLine),
                    r1Before,
                    r2Before,
                  ];
                } else {
                  recordRun(r3Before, pitcherLine, true);
                  batterLine.rbi += 1;
                  runsOnPlay += 1;
                  bases = [
                    makeFcRunner(batterLine, r1Before, pitcherLine),
                    null,
                    r2Before,
                  ];
                  if (scoringPlays.length < 16) {
                    scoringPlays.push(
                      `${labelPrefix}: ${shortName(b.name)} RBI fielder's choice (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
                    );
                  }
                }
              } else if (r2Before && !r3Before) {
                const forceAtThird =
                  (assignedFielder.position === '3B' ||
                    assignedFielder.position === 'P' ||
                    assignedFielder.position === 'C') &&
                  Math.random() < 0.55;
                bases = forceAtThird
                  ? [
                      makeFcRunner(batterLine, r2Before, pitcherLine),
                      r1Before,
                      null,
                    ]
                  : [
                      makeFcRunner(batterLine, r1Before, pitcherLine),
                      null,
                      r2Before,
                    ];
              } else if (!r2Before && r3Before) {
                const r3Scores =
                  assignedFielder.position !== 'P' &&
                  assignedFielder.position !== 'C' &&
                  Math.random() < 0.62;
                if (r3Scores) {
                  recordRun(r3Before, pitcherLine, true);
                  batterLine.rbi += 1;
                  runsOnPlay += 1;
                  bases = [
                    makeFcRunner(batterLine, r1Before, pitcherLine),
                    null,
                    null,
                  ];
                  if (scoringPlays.length < 16) {
                    scoringPlays.push(
                      `${labelPrefix}: ${shortName(b.name)} RBI fielder's choice (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
                    );
                  }
                } else {
                  bases = [
                    makeFcRunner(batterLine, r1Before, pitcherLine),
                    null,
                    r3Before,
                  ];
                }
              } else {
                bases = [
                  makeFcRunner(batterLine, r1Before, pitcherLine),
                  null,
                  null,
                ];
              }
            } else {
              // Productive groundout (batter out at 1st, runner on 1st advances to 2nd, 1st empty)
              outs += 1;
              pitcherLine.outs += 1;
              if (r2Before && r3Before) {
                recordRun(r3Before, pitcherLine, true);
                batterLine.rbi += 1;
                runsOnPlay += 1;
                bases = [null, r1Before, r2Before];
                if (scoringPlays.length < 16) {
                  scoringPlays.push(
                    `${labelPrefix}: ${shortName(b.name)} RBI groundout (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
                  );
                }
              } else if (r2Before && !r3Before) {
                bases = [null, r1Before, r2Before];
              } else if (!r2Before && r3Before) {
                const r3Scores =
                  assignedFielder.position !== 'P' &&
                  assignedFielder.position !== 'C' &&
                  Math.random() < 0.65;
                if (r3Scores) {
                  recordRun(r3Before, pitcherLine, true);
                  batterLine.rbi += 1;
                  runsOnPlay += 1;
                  bases = [null, r1Before, null];
                  if (scoringPlays.length < 16) {
                    scoringPlays.push(
                      `${labelPrefix}: ${shortName(b.name)} RBI groundout (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
                    );
                  }
                } else {
                  bases = [null, r1Before, r3Before];
                }
              } else {
                bases = [null, r1Before, null];
              }
            }
          } else {
            outs += 1;
            pitcherLine.outs += 1;
            if (outs >= 3) {
              bases = [null, null, null];
            } else if (r3Before) {
              const r3Scores =
                assignedFielder.position !== 'P' &&
                assignedFielder.position !== 'C' &&
                Math.random() < 0.58;
              if (r3Scores) {
                recordRun(r3Before, pitcherLine, true);
                batterLine.rbi += 1;
                runsOnPlay += 1;
                const advR2 =
                  r2Before &&
                  (assignedFielder.position === '1B' ||
                    assignedFielder.position === '2B' ||
                    Math.random() < 0.5);
                bases = [
                  null,
                  advR2 ? null : r2Before,
                  advR2 ? r2Before : null,
                ];
                if (scoringPlays.length < 16) {
                  scoringPlays.push(
                    `${labelPrefix}: ${shortName(b.name)} RBI groundout (${awayTeam.code} ${awayRuns}, ${homeTeam.code} ${homeRuns})`,
                  );
                }
              }
            } else if (r2Before) {
              const advR2 =
                assignedFielder.position === '1B' ||
                assignedFielder.position === '2B' ||
                Math.random() < 0.35;
              if (advR2) {
                bases = [null, null, r2Before];
              }
            }
          }
        } else {
          // Flyout, lineout, or popup
          batterLine.ab += 1;
          pitcherLine.abAllowed += 1;
          outs += 1;
          pitcherLine.outs += 1;
          if (outs >= 3) {
            bases = [null, null, null];
          }
        }
      }

      // Increment per-batter appearance count strictly AFTER the PA resolves
      activeFaceMap.set(b.id, timesFacedPitcher + 1);
      if (options.onDevPaResolved) {
        options.onDevPaResolved({
          isStarter,
          passIdx: Math.min(3, timesFacedPitcher) as 0 | 1 | 2 | 3,
          outcome: paOutcomeForDev,
        });
      }

      if (!isTop && inning >= 9 && homeRuns > awayRuns) {
        isWalkOff = true;
        if (scoringPlays.length > 0) {
          scoringPlays[scoringPlays.length - 1] =
            `WALK-OFF! ${scoringPlays[scoringPlays.length - 1]}`;
        }
        break;
      }
    }

    return halfRuns;
  };

  let inning = 1;
  while (inning <= 18) {
    const topRuns = simulateHalfInning(inning, true);
    awayInnings.push(topRuns);

    if (inning >= 9 && homeRuns > awayRuns) {
      homeInnings.push(-1);
      break;
    }

    const botRuns = simulateHalfInning(inning, false);
    homeInnings.push(botRuns);

    if (inning >= 9 && awayRuns !== homeRuns) {
      break;
    }
    inning++;
  }

  if (awayRuns === homeRuns) {
    homeRuns += 1;
    homeInnings[homeInnings.length - 1] += 1;
    awayPitchLines[awayPitchLines.length - 1].r += 1;
    awayPitchLines[awayPitchLines.length - 1].er += 1;
    isWalkOff = true;
  }

  const homeWon = homeRuns > awayRuns;
  const winPitchLines = homeWon ? homePitchLines : awayPitchLines;
  const losePitchLines = homeWon ? awayPitchLines : homePitchLines;

  let winPitcher =
    winningPitcherCandidate && winPitchLines.includes(winningPitcherCandidate)
      ? winningPitcherCandidate
      : winPitchLines[0];
  if (
    !options.isAllStar &&
    winPitcher === winPitchLines[0] &&
    winPitcher.outs < 15 &&
    winPitchLines.length > 1
  ) {
    winPitcher = winPitchLines[1];
  }
  winPitcher.decision = 'W';

  const losePitcher =
    losingPitcherCandidate && losePitchLines.includes(losingPitcherCandidate)
      ? losingPitcherCandidate
      : losePitchLines[losePitchLines.length - 1];
  losePitcher.decision = 'L';

  if (awayPitchLines[0]) {
    awayPitchLines[0].qualityStart =
      awayPitchLines[0].outs >= 18 && awayPitchLines[0].er <= 3;
  }
  if (homePitchLines[0]) {
    homePitchLines[0].qualityStart =
      homePitchLines[0].outs >= 18 && homePitchLines[0].er <= 3;
  }

  let savePitcher: ActivePitcherLine | undefined;
  const lastWinPitcher = winPitchLines[winPitchLines.length - 1];
  const margin = Math.abs(homeRuns - awayRuns);
  if (
    lastWinPitcher !== winPitcher &&
    !lastWinPitcher.blownSave &&
    (margin <= 3 || lastWinPitcher.outs >= 9)
  ) {
    lastWinPitcher.decision = 'SV';
    savePitcher = lastWinPitcher;
  }

  // Commit stats to season totals ONLY during Regular Season (NEVER Exhibition / All-Star / Postseason)
  if (!options.isPostseason && !options.isExhibition) {
    const commitBat = (lines: ActiveBatterLine[]) => {
      for (const l of lines) {
        const st = l.player.batting;
        st.g += 1;
        st.ab += l.ab;
        st.r += l.r;
        st.h += l.h;
        st.singles = (st.singles ?? 0) + l.singles;
        st.doubles += l.doubles;
        st.triples += l.triples;
        st.hr += l.hr;
        const totalSingles = Math.max(
          0,
          st.h - st.doubles - st.triples - st.hr,
        );
        st.tb =
          totalSingles + 2 * st.doubles + 3 * st.triples + 4 * st.hr;
        st.rbi += l.rbi;
        st.bb += l.bb;
        st.hbp = (st.hbp ?? 0) + l.hbp;
        st.so += l.so;
        st.sf = (st.sf ?? 0) + l.sf;
        st.pa = Math.max(
          (st.pa ?? 0) + l.pa,
          st.ab + st.bb + (st.hbp ?? 0) + (st.sf ?? 0) + (st.sh ?? 0),
        );
        st.sb += l.sb;
        st.cs = (st.cs ?? 0) + l.cs;
        st.errors = (st.errors ?? 0) + l.e;
      }
    };
    const commitPitch = (team: Team, lines: ActivePitcherLine[]) => {
      const medLvl = team.ballparkState?.facilities?.medical ?? 1;
      const isCompleteGame = lines.length === 1;
      lines.forEach((l, idx) => {
        const st = l.player.pitching;
        st.g += 1;
        if (idx === 0) {
          st.gs += 1;
          if (l.outs >= 18 && l.er <= 3) {
            st.qualityStarts = (st.qualityStarts ?? 0) + 1;
          }
          if (isCompleteGame) {
            st.cg = (st.cg ?? 0) + 1;
            if (l.r === 0) {
              st.sho = (st.sho ?? 0) + 1;
            }
          }
          // Starting Pitcher appearance: apply realistic persistent 0–100% stamina depletion!
          applyStarterOutingFatigue(
            l.player,
            Math.max(1, l.pitchesThrown),
            l.outs,
            game.dayIndex,
            medLvl,
          );
        } else {
          // Relief appearance (RP, CL, or extra SP·LR): apply multi-day carryover bullpen stamina drain!
          applyRelieverOutingFatigue(
            l.player,
            Math.max(1, l.pitchesThrown),
            game.dayIndex,
            medLvl,
          );
        }
        if (l.decision === 'W') st.w += 1;
        if (l.decision === 'L') st.l += 1;
        if (l.decision === 'SV') st.sv += 1;
        if (l.blownSave) st.bs = (st.bs ?? 0) + 1;
        st.outs += l.outs;
        st.h += l.h;
        st.r += l.r;
        st.er += l.er;
        st.bb += l.bb;
        st.so += l.so;
        st.hr += l.hr;
        st.abAllowed = (st.abAllowed ?? 0) + l.abAllowed;
        st.pitchesThrown += l.pitchesThrown;
        if (l.e > 0) {
          st.errors = (st.errors ?? 0) + l.e;
          l.player.batting.errors = (l.player.batting.errors ?? 0) + l.e;
        }
      });
    };
    const dedupeBatLines = (
      active: ActiveBatterLine[],
      exited: ActiveBatterLine[],
    ): ActiveBatterLine[] => {
      const seen = new Set<string>();
      const combined: ActiveBatterLine[] = [];
      for (const l of [...active, ...exited]) {
        if (seen.has(l.player.id)) continue;
        seen.add(l.player.id);
        combined.push(l);
      }
      return combined;
    };
    const allAwayBatLines = dedupeBatLines(awayBatLines, awayExitedBatLines);
    const allHomeBatLines = dedupeBatLines(homeBatLines, homeExitedBatLines);

    commitBat(allAwayBatLines);
    commitBat(allHomeBatLines);
    commitPitch(awayTeam, awayPitchLines);
    commitPitch(homeTeam, homePitchLines);

    const updateTeamRecord = (
      team: Team,
      won: boolean,
      rs: number,
      ra: number,
    ) => {
      if (won) team.wins += 1;
      else team.losses += 1;
      team.runsScored += rs;
      team.runsAllowed += ra;
      const outcome: 'W' | 'L' = won ? 'W' : 'L';
      team.recentResults = [...team.recentResults, outcome].slice(-10);
      if (team.streakType === outcome) {
        team.streakCount += 1;
      } else {
        team.streakType = outcome;
        team.streakCount = 1;
      }
    };
    updateTeamRecord(awayTeam, !homeWon, awayRuns, homeRuns);
    updateTeamRecord(homeTeam, homeWon, homeRuns, awayRuns);

    const isShutoutGame = awayRuns === 0 || homeRuns === 0;
    updateFanSentimentAfterGame({
      team: awayTeam,
      batLines: allAwayBatLines.map((l) => ({
        playerId: l.player.id,
        ab: l.ab,
        h: l.h,
        hr: l.hr,
        rbi: l.rbi,
        so: l.so,
      })),
      pitchLines: awayPitchLines.map((l) => ({
        playerId: l.player.id,
        outs: l.outs,
        er: l.er,
        so: l.so,
        decision: l.decision,
      })),
      teamWon: !homeWon,
      isWalkOff: false,
      isShutout: isShutoutGame,
      isPostseason: false,
    });
    updateFanSentimentAfterGame({
      team: homeTeam,
      batLines: allHomeBatLines.map((l) => ({
        playerId: l.player.id,
        ab: l.ab,
        h: l.h,
        hr: l.hr,
        rbi: l.rbi,
        so: l.so,
      })),
      pitchLines: homePitchLines.map((l) => ({
        playerId: l.player.id,
        outs: l.outs,
        er: l.er,
        so: l.so,
        decision: l.decision,
      })),
      teamWon: homeWon,
      isWalkOff,
      isShutout: isShutoutGame,
      isPostseason: false,
    });
  } else if (options.isPostseason) {
    const dedupePostBat = (
      active: ActiveBatterLine[],
      exited: ActiveBatterLine[],
    ): ActiveBatterLine[] => {
      const seen = new Set<string>();
      const combined: ActiveBatterLine[] = [];
      for (const l of [...active, ...exited]) {
        if (seen.has(l.player.id)) continue;
        seen.add(l.player.id);
        combined.push(l);
      }
      return combined;
    };
    const allAwayPostBat = dedupePostBat(awayBatLines, awayExitedBatLines);
    const allHomePostBat = dedupePostBat(homeBatLines, homeExitedBatLines);

    // Accumulate into Career Playoffs stats cleanly without touching regular-season stats
    for (const l of allAwayPostBat) {
      accumulatePlayoffBatting(l.player, l);
    }
    for (const l of allHomePostBat) {
      accumulatePlayoffBatting(l.player, l);
    }
    const awayMed = awayTeam.ballparkState?.facilities?.medical ?? 1;
    const homeMed = homeTeam.ballparkState?.facilities?.medical ?? 1;
    awayPitchLines.forEach((l, idx) => {
      accumulatePlayoffPitching(l.player, l, idx === 0);
      if (idx === 0) {
        applyStarterOutingFatigue(
          l.player,
          Math.max(1, l.pitchesThrown),
          l.outs,
          game.dayIndex,
          awayMed,
        );
      } else {
        applyRelieverOutingFatigue(
          l.player,
          Math.max(1, l.pitchesThrown),
          game.dayIndex,
          awayMed,
        );
      }
    });
    homePitchLines.forEach((l, idx) => {
      accumulatePlayoffPitching(l.player, l, idx === 0);
      if (idx === 0) {
        applyStarterOutingFatigue(
          l.player,
          Math.max(1, l.pitchesThrown),
          l.outs,
          game.dayIndex,
          homeMed,
        );
      } else {
        applyRelieverOutingFatigue(
          l.player,
          Math.max(1, l.pitchesThrown),
          game.dayIndex,
          homeMed,
        );
      }
    });

    const isShutoutGame = awayRuns === 0 || homeRuns === 0;
    updateFanSentimentAfterGame({
      team: awayTeam,
      batLines: allAwayPostBat.map((l) => ({
        playerId: l.player.id,
        ab: l.ab,
        h: l.h,
        hr: l.hr,
        rbi: l.rbi,
        so: l.so,
      })),
      pitchLines: awayPitchLines.map((l) => ({
        playerId: l.player.id,
        outs: l.outs,
        er: l.er,
        so: l.so,
        decision: l.decision,
      })),
      teamWon: !homeWon,
      isWalkOff: false,
      isShutout: isShutoutGame,
      isPostseason: true,
    });
    updateFanSentimentAfterGame({
      team: homeTeam,
      batLines: allHomePostBat.map((l) => ({
        playerId: l.player.id,
        ab: l.ab,
        h: l.h,
        hr: l.hr,
        rbi: l.rbi,
        so: l.so,
      })),
      pitchLines: homePitchLines.map((l) => ({
        playerId: l.player.id,
        outs: l.outs,
        er: l.er,
        so: l.so,
        decision: l.decision,
      })),
      teamWon: homeWon,
      isWalkOff,
      isShutout: isShutoutGame,
      isPostseason: true,
    });
  }

  const highlights: GameHighlightTag[] = [];
  if (options.isAllStar) highlights.push('ALL-STAR');
  if (options.isPostseason) highlights.push('POSTSEASON');
  if (awayRuns === 0 || homeRuns === 0) highlights.push('SHUTOUT');
  if (isWalkOff) highlights.push('WALK-OFF');
  if (awayInnings.length > 9) highlights.push('EXTRAS');
  if (
    awayPitchLines.some((l) => l.so >= 10) ||
    homePitchLines.some((l) => l.so >= 10)
  ) {
    highlights.push('10+ K GEM');
  }
  if (awayRuns + homeRuns >= 16) highlights.push('SLUGFEST');

  const toBatterLine = (l: ActiveBatterLine): BoxScoreBatterLine => {
    const tb = l.singles + 2 * l.doubles + 3 * l.triples + 4 * l.hr;
    return {
      playerId: l.player.id,
      name: l.player.name,
      position: l.player.position,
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
      e: l.e,
      errors: l.e,
      seasonAvg: formatAvg(l.player.batting.h, l.player.batting.ab),
    };
  };

  const toPitcherLine = (l: ActivePitcherLine): BoxScorePitcherLine => ({
    playerId: l.player.id,
    name: l.player.name,
    role: l.player.role,
    teamCode: l.teamCode,
    outs: l.outs,
    h: l.h,
    r: l.r,
    er: l.er,
    bb: l.bb,
    so: l.so,
    hr: l.hr,
    abAllowed: l.abAllowed,
    pitchesThrown: l.pitchesThrown,
    strikes: Math.min(l.pitchesThrown, Math.max(0, l.strikes)),
    decision: l.decision,
    blownSave: l.blownSave || undefined,
    qualityStart: l.qualityStart || undefined,
    inheritedRunners: l.inheritedRunners,
    inheritedRunnersScored: l.inheritedRunnersScored,
    e: l.e || undefined,
    seasonEra: formatEra(l.player.pitching),
  });

  const boxAwayBat = (() => {
    const seen = new Set<string>();
    const all: ActiveBatterLine[] = [];
    for (const l of [...awayBatLines, ...awayExitedBatLines]) {
      if (seen.has(l.player.id)) continue;
      seen.add(l.player.id);
      all.push(l);
    }
    return [
      ...all.filter((l) => awayStarterIdSet.has(l.player.id)),
      ...all.filter((l) => !awayStarterIdSet.has(l.player.id)),
    ];
  })();
  const boxHomeBat = (() => {
    const seen = new Set<string>();
    const all: ActiveBatterLine[] = [];
    for (const l of [...homeBatLines, ...homeExitedBatLines]) {
      if (seen.has(l.player.id)) continue;
      seen.add(l.player.id);
      all.push(l);
    }
    return [
      ...all.filter((l) => homeStarterIdSet.has(l.player.id)),
      ...all.filter((l) => !homeStarterIdSet.has(l.player.id)),
    ];
  })();

  const boxScore: BoxScore = {
    awayInnings,
    homeInnings,
    awayRuns,
    homeRuns,
    awayHits,
    homeHits,
    awayErrors,
    homeErrors,
    awayBatting: boxAwayBat.map(toBatterLine),
    homeBatting: boxHomeBat.map(toBatterLine),
    awayPitching: awayPitchLines.map(toPitcherLine),
    homePitching: homePitchLines.map(toPitcherLine),
    winningPitcher: shortName(winPitcher.player.name),
    losingPitcher: shortName(losePitcher.player.name),
    savePitcher: savePitcher ? shortName(savePitcher.player.name) : undefined,
    scoringPlays,
    highlights,
    gidp: totalGidp,
  };

  const potg = selectPlayerOfTheGameFromBoxScore({
    boxScore,
    awayTeamId: awayTeam.id,
    homeTeamId: homeTeam.id,
    awayTeamCode: awayTeam.code,
    homeTeamCode: homeTeam.code,
    awayScore: awayRuns,
    homeScore: homeRuns,
    innings: awayInnings.length,
  });
  if (potg) {
    boxScore.playerOfTheGame = potg;
    game.playerOfTheGame = potg;
    if (!options.isExhibition) {
      recordPotgAwardOnTeams(
        {[awayTeam.id]: awayTeam, [homeTeam.id]: homeTeam},
        potg,
      );
    }
  }

  // Automatically shift both clubs' starting rotations AND immediately re-sort bullpen order by live freshness
  // after every completed regular-season or postseason game!
  if (!options.isExhibition) {
    rotateStartingRotationAfterStart(awayTeam, awayStarter.id);
    rotateStartingRotationAfterStart(homeTeam, homeStarter.id);
    syncTeamBullpenOrder(awayTeam);
    syncTeamBullpenOrder(homeTeam);
  }

  game.played = true;
  game.awayScore = awayRuns;
  game.homeScore = homeRuns;
  game.innings = awayInnings.length;
  game.highlights = highlights;
  game.winningPitcher = boxScore.winningPitcher;
  game.losingPitcher = boxScore.losingPitcher;
  game.savePitcher = boxScore.savePitcher;
  if (options.keepDetailedBoxScore) {
    game.boxScore = boxScore;
  }

  return boxScore;
}

// ============================================================================
// DYNAMIC MID-SEASON ALL-STAR SELECTION & EXHIBITION ENGINE
// ============================================================================

function hitterAllStarScore(p: Player): number {
  const b = p.batting;
  const pa = b.pa > 0 ? b.pa : b.ab + b.bb;
  if (pa <= 0) return p.overall * 0.25;
  const avg = b.ab > 0 ? b.h / b.ab : 0;
  const ops = computeOps(b);
  return ops * 105 + avg * 85 + b.hr * 1.45 + b.rbi * 0.42 + b.sb * 0.35 + b.r * 0.2;
}

function pitcherAllStarScore(p: Player): number {
  const st = p.pitching;
  if (st.outs <= 0) return p.overall * 0.25;
  const era = computeEra(st);
  const whip = computeWhip(st);
  return (
    (4.6 - Math.min(8, era)) * 20 +
    (1.38 - Math.min(2.2, whip)) * 26 +
    st.w * 3.8 +
    st.sv * 3.2 +
    st.so * 0.26 +
    (st.outs / 3) * 0.14
  );
}

function formatHitterSelectionLine(p: Player): string {
  const b = p.batting;
  return `${formatAvg(b.h, b.ab)} AVG · ${b.hr} HR · ${b.rbi} RBI · ${formatOps(b)} OPS`;
}

function formatPitcherSelectionLine(p: Player): string {
  const st = p.pitching;
  if (p.role === 'CL' || st.sv >= 5) {
    return `${formatEra(st)} ERA · ${st.sv} SV · ${st.so} SO · ${formatWhip(st)} WHIP`;
  }
  return `${st.w}-${st.l} · ${formatEra(st)} ERA · ${st.so} SO · ${formatWhip(st)} WHIP`;
}

function selectLeagueAllStars(
  teams: Record<string, Team>,
  league: LeagueId,
): AllStarRosterEntry[] {
  const leagueTeams = Object.values(teams).filter((t) => t.league === league);
  const maxGames = Math.max(
    1,
    ...leagueTeams.map((t) => t.wins + t.losses),
  );
  const minHitPa = Math.max(1, Math.floor(maxGames * 1.6));
  const minSpOuts = Math.max(3, Math.floor(maxGames * 1.35));
  const minRpOuts = Math.max(3, Math.floor(maxGames * 0.4));

  const allHitters: Array<{player: Player; team: Team; score: number}> = [];
  const allSps: Array<{player: Player; team: Team; score: number}> = [];
  const allRps: Array<{player: Player; team: Team; score: number}> = [];

  for (const team of leagueTeams) {
    for (const player of team.roster) {
      if (player.role === 'STARTER' || player.role === 'BENCH') {
        const pa = player.batting.pa || player.batting.ab + player.batting.bb;
        allHitters.push({
          player,
          team,
          score: hitterAllStarScore(player) + (pa >= minHitPa ? 40 : 0),
        });
      } else if (player.role === 'SP') {
        allSps.push({
          player,
          team,
          score:
            pitcherAllStarScore(player) +
            (player.pitching.outs >= minSpOuts ? 40 : 0),
        });
      } else {
        allRps.push({
          player,
          team,
          score:
            pitcherAllStarScore(player) +
            (player.pitching.outs >= minRpOuts ? 30 : 0),
        });
      }
    }
  }

  allHitters.sort((a, b) => b.score - a.score);
  allSps.sort((a, b) => b.score - a.score);
  allRps.sort((a, b) => b.score - a.score);

  const chosenIds = new Set<string>();
  const starters: Array<{player: Player; team: Team; pos: Position}> = [];

  // 1. Pick top qualified starter at each of the 9 batting positions
  for (const pos of STARTING_POSITIONS) {
    const candidate =
      allHitters.find(
        (h) => h.player.position === pos && !chosenIds.has(h.player.id),
      ) ?? allHitters.find((h) => !chosenIds.has(h.player.id));
    if (candidate) {
      chosenIds.add(candidate.player.id);
      starters.push({player: candidate.player, team: candidate.team, pos});
    }
  }

  // 2. Pick 3 reserve hitters
  const reserves: Array<{player: Player; team: Team}> = [];
  for (const h of allHitters) {
    if (reserves.length >= 3) break;
    if (!chosenIds.has(h.player.id)) {
      chosenIds.add(h.player.id);
      reserves.push({player: h.player, team: h.team});
    }
  }

  // 3. Pick 5 Starting Pitchers + 3 Relievers/Closers
  const spPicks: Array<{player: Player; team: Team}> = [];
  for (const sp of allSps) {
    if (spPicks.length >= 5) break;
    if (!chosenIds.has(sp.player.id)) {
      chosenIds.add(sp.player.id);
      spPicks.push({player: sp.player, team: sp.team});
    }
  }

  const rpPicks: Array<{player: Player; team: Team}> = [];
  for (const rp of allRps) {
    if (rpPicks.length >= 3) break;
    if (!chosenIds.has(rp.player.id)) {
      chosenIds.add(rp.player.id);
      rpPicks.push({player: rp.player, team: rp.team});
    }
  }

  // 4. Balanced club representation: ensure all 15 clubs in the league have >= 1 All-Star!
  const countTeamReps = () => {
    const counts = new Map<string, number>();
    const all = [...starters, ...reserves, ...spPicks, ...rpPicks];
    for (const item of all) {
      counts.set(item.team.id, (counts.get(item.team.id) ?? 0) + 1);
    }
    return counts;
  };

  for (const club of leagueTeams) {
    const repCounts = countTeamReps();
    if ((repCounts.get(club.id) ?? 0) > 0) continue;

    // Pick this club's single best season performer (hitter or pitcher)
    const bestHitter = allHitters.find(
      (h) => h.team.id === club.id && !chosenIds.has(h.player.id),
    );
    const bestPitcher = [...allSps, ...allRps]
      .filter((p) => p.team.id === club.id && !chosenIds.has(p.player.id))
      .sort((a, b) => b.score - a.score)[0];

    const pickPitcher =
      bestPitcher && (!bestHitter || bestPitcher.score > bestHitter.score);

    if (pickPitcher && bestPitcher) {
      // Replace the lowest-priority RP (or SP) from a club with >= 2 reps
      const replaceRpIdx = [...rpPicks]
        .reverse()
        .findIndex((x) => (repCounts.get(x.team.id) ?? 0) > 1);
      if (replaceRpIdx >= 0) {
        const realIdx = rpPicks.length - 1 - replaceRpIdx;
        chosenIds.delete(rpPicks[realIdx].player.id);
        rpPicks[realIdx] = {player: bestPitcher.player, team: club};
        chosenIds.add(bestPitcher.player.id);
      } else {
        const replaceSpIdx = [...spPicks]
          .reverse()
          .findIndex((x) => (repCounts.get(x.team.id) ?? 0) > 1);
        if (replaceSpIdx >= 0) {
          const realIdx = spPicks.length - 1 - replaceSpIdx;
          chosenIds.delete(spPicks[realIdx].player.id);
          spPicks[realIdx] = {player: bestPitcher.player, team: club};
          chosenIds.add(bestPitcher.player.id);
        }
      }
    } else if (bestHitter) {
      const replaceResIdx = [...reserves]
        .reverse()
        .findIndex((x) => (repCounts.get(x.team.id) ?? 0) > 1);
      if (replaceResIdx >= 0) {
        const realIdx = reserves.length - 1 - replaceResIdx;
        chosenIds.delete(reserves[realIdx].player.id);
        reserves[realIdx] = {player: bestHitter.player, team: club};
        chosenIds.add(bestHitter.player.id);
      } else {
        // Fallback: replace a multi-rep reliever with a reserve hitter if needed
        const replaceRpIdx = [...rpPicks]
          .reverse()
          .findIndex((x) => (repCounts.get(x.team.id) ?? 0) > 1);
        if (replaceRpIdx >= 0) {
          const realIdx = rpPicks.length - 1 - replaceRpIdx;
          chosenIds.delete(rpPicks[realIdx].player.id);
          rpPicks.splice(realIdx, 1);
          reserves.push({player: bestHitter.player, team: club});
          chosenIds.add(bestHitter.player.id);
        }
      }
    }
  }

  const toEntry = (
    p: Player,
    t: Team,
    isStarter: boolean,
    isPitcher: boolean,
  ): AllStarRosterEntry => ({
    playerId: p.id,
    teamId: t.id,
    teamCode: t.code,
    teamColor: t.primaryColor,
    teamSecondaryColor: t.secondaryColor,
    name: p.name,
    age: p.age,
    ethnicity: p.ethnicity,
    jerseyNumber: p.jerseyNumber,
    portraitSeed: p.portraitSeed,
    position: p.position,
    role: p.role,
    isStarter,
    overall: p.overall,
    selectionStatLine: isPitcher
      ? formatPitcherSelectionLine(p)
      : formatHitterSelectionLine(p),
  });

  return [
    ...starters.map((s) => toEntry(s.player, s.team, true, false)),
    ...reserves.map((r) => toEntry(r.player, r.team, false, false)),
    ...spPicks.map((sp, i) => toEntry(sp.player, sp.team, i === 0, true)),
    ...rpPicks.map((rp) => toEntry(rp.player, rp.team, false, true)),
  ];
}

export function selectAllStarRosters(state: SeasonState): AllStarState {
  const eastSelections = selectLeagueAllStars(state.teams, 'East');
  const westSelections = selectLeagueAllStars(state.teams, 'West');

  // Stamp AS badge on selected players
  const selectedIds = new Set([
    ...eastSelections.map((e) => e.playerId),
    ...westSelections.map((e) => e.playerId),
  ]);
  Object.values(state.teams).forEach((team) => {
    team.roster.forEach((p) => {
      const selected = selectedIds.has(p.id);
      p.isAllStar = selected;
      if (selected) {
        if (!p.awards) p.awards = createEmptyPlayerAwards();
        p.awards.allStarYears = pushUniqueYear(p.awards.allStarYears, state.year);
      }
    });
  });

  const asDay = state.calendarDays[state.allStarDayIndex];
  const hostTeam =
    state.teams[state.userTeamId] ?? Object.values(state.teams)[0];

  const allStar: AllStarState = {
    dayIndex: state.allStarDayIndex,
    dateStr: asDay?.dateStr ?? `${state.year}-06-29`,
    hostTeamId: hostTeam.id,
    hostBallpark: hostTeam.ballpark,
    rostersSelected: true,
    played: state.allStar?.played ?? false,
    eastSelections,
    westSelections,
    game: state.allStar?.game ?? null,
    mvpPlayerId: state.allStar?.mvpPlayerId,
    mvpPlayerName: state.allStar?.mvpPlayerName,
    mvpTeamCode: state.allStar?.mvpTeamCode,
    mvpStatLine: state.allStar?.mvpStatLine,
  };
  const hadSelectedBefore = Boolean(state.allStar?.rostersSelected);
  state.allStar = allStar;

  if (!hadSelectedBefore) {
    applyAllStarFanSentimentBoost(state, selectedIds);
  }

  if (!hadSelectedBefore) {
    const userClub = state.teams[state.userTeamId];
    const userSelections = [...eastSelections, ...westSelections].filter(
      (e) => e.teamId === state.userTeamId,
    );
    const userCount = userSelections.length;
    if (state.pulse && userCount > 0) {
      const fanGain = Math.min(8, userCount * 3);
      const moraleGain = Math.min(6, userCount * 2);
      applyPulseDelta(state, {
        fan: fanGain,
        morale: moraleGain,
        owner: 1,
        category: 'ALLSTAR',
        summary: `${userCount} ${userClub?.code ?? 'Club'} ${userCount === 1 ? 'player' : 'players'} selected to the Day ${ALL_STAR_DAY} All-Star Game!`,
        dateStr: allStar.dateStr,
      });
    }
    const eastCaptain = eastSelections[0];
    const westCaptain = westSelections[0];
    const userNames =
      userCount > 0
        ? ` ${userClub?.code ?? 'Your club'} sends ${userSelections
            .slice(0, 3)
            .map((e) => e.name)
            .join(', ')}${userCount > 3 ? ` +${userCount - 3} more` : ''}.`
        : '';
    publishLeagueAlertToWire(state, {
      idPrefix: `allstar_rosters_${state.year}`,
      dateStr: allStar.dateStr,
      headline: `ALL-STAR SELECTIONS (${state.year}): East & West Rosters Unveiled for Day ${ALL_STAR_DAY}`,
      subheadline: `Hosted at ${allStar.hostBallpark} · Headlined by ${eastCaptain?.name ?? 'East stars'} (${eastCaptain?.teamCode ?? 'EAST'}) & ${westCaptain?.name ?? 'West stars'} (${westCaptain?.teamCode ?? 'WEST'})`,
      analystTake: `All 30 PLB clubs are represented on the official ${state.year} Mid-Season All-Star rosters.${userNames}`,
    });
  }

  return allStar;
}

export function buildAllStarExhibitionTeams(state: SeasonState): {
  eastTeam: Team;
  westTeam: Team;
  playerTeamCodeMap: Record<string, string>;
} {
  const asState = state.allStar?.rostersSelected
    ? state.allStar
    : selectAllStarRosters(state);

  const playerLookup = new Map<string, Player>();
  const playerTeamCodeMap: Record<string, string> = {};
  Object.values(state.teams).forEach((t) => {
    t.roster.forEach((p) => {
      playerLookup.set(p.id, p);
      playerTeamCodeMap[p.id] = t.code;
    });
  });

  const buildSide = (
    league: LeagueId,
    entries: AllStarRosterEntry[],
  ): Team => {
    const starterHitters: Player[] = [];
    const benchHitters: Player[] = [];
    const pitchers: Player[] = [];

    for (const entry of entries) {
      const orig = playerLookup.get(entry.playerId);
      if (!orig) continue;
      // Clone player so exhibition never touches regular-season stats
      const clone: Player = {
        ...orig,
        batting: {...orig.batting},
        pitching: {...orig.pitching},
        restDays: 5,
      };
      if (clone.role === 'SP' || clone.role === 'RP' || clone.role === 'CL') {
        pitchers.push(clone);
      } else if (entry.isStarter) {
        starterHitters.push(clone);
      } else {
        benchHitters.push(clone);
      }
    }

    // Order the 9 All-Star starters cleanly by speed/contact/power
    const pool = [...starterHitters];
    const ordered: Player[] = [];
    const takeBest = (fn: (p: Player) => number) => {
      if (pool.length === 0) return;
      let best = 0;
      let bestScore = -Infinity;
      for (let i = 0; i < pool.length; i++) {
        const s = fn(pool[i]);
        if (s > bestScore) {
          bestScore = s;
          best = i;
        }
      }
      ordered.push(pool.splice(best, 1)[0]);
    };
    takeBest((p) => p.contact * 0.55 + p.speed * 0.45);
    takeBest((p) => p.contact * 0.6 + p.power * 0.4);
    takeBest((p) => p.overall);
    takeBest((p) => p.power * 0.72 + p.contact * 0.28);
    while (pool.length > 0) takeBest((p) => p.overall);

    ordered.forEach((p, idx) => {
      p.role = 'STARTER';
      p.lineupSlot = idx + 1;
    });
    benchHitters.forEach((p) => {
      p.role = 'BENCH';
      p.lineupSlot = null;
    });

    // Assign SP1 as starting pitcher and remaining pitchers as bullpen/closer
    const sps = pitchers.filter((p) => p.role === 'SP');
    const rps = pitchers.filter((p) => p.role !== 'SP');
    const orderedPitchers = [...sps, ...rps];
    if (orderedPitchers[0]) {
      orderedPitchers[0].role = 'SP';
      orderedPitchers[0].rotationSlot = 1;
    }
    orderedPitchers.slice(1).forEach((p, idx, arr) => {
      p.rotationSlot = null;
      p.role = idx === arr.length - 1 ? 'CL' : 'RP';
    });

    const isEast = league === 'East';
    const team: Team = {
      id: isEast ? 'as_east' : 'as_west',
      city: isEast ? 'East' : 'West',
      mascot: 'All-Stars',
      code: isEast ? 'EAST' : 'WEST',
      league,
      division: 'North',
      primaryColor: isEast ? '#1E3A5F' : '#9E2A2B',
      secondaryColor: '#C8922A',
      monogram: isEast ? 'EL' : 'WL',
      archetype: 'Balanced',
      ballpark: asState.hostBallpark,
      parkFactors: {hr: 1.0, babip: 1.0},
      ballparkState: {
        name: asState.hostBallpark,
        baseCapacity: 20000,
        ticketPrice: 55,
        facilities: {
          seating: 4,
          scoreboard: 4,
          training: 4,
          concessions: 4,
          medical: 4,
        },
        homeGamesPlayed: 0,
        totalAttendance: 0,
        recentHomeGames: [],
      },
      finances: {
        marketTier: 'Large',
        salaryBudget: 200,
        cashReserve: 40,
        gateRevenue: 0,
        concessionsRevenue: 0,
        payrollExpense: 0,
        facilityUpkeep: 0,
        upgradeSpend: 0,
        netProfit: 0,
      },
      staff: createNeutralStaff(isEast ? 'as_east' : 'as_west'),
      wins: 0,
      losses: 0,
      runsScored: 0,
      runsAllowed: 0,
      recentResults: [],
      streakType: null,
      streakCount: 0,
      rotationIndex: 0,
      roster: [...ordered, ...benchHitters, ...orderedPitchers],
      minorRoster: [],
      minorClubName: `${league} Minors`,
      minorWins: 0,
      minorLosses: 0,
      teamContact: 82,
      teamPower: 82,
      teamSpeed: 76,
      teamDefense: 80,
      teamPitching: 84,
      teamOverall: 83,
    };
    team.defensiveAssignments = buildOptimalDefensiveAssignments(team, ordered);
    recalcTeamRatings(team);
    return team;
  };

  return {
    eastTeam: buildSide('East', asState.eastSelections),
    westTeam: buildSide('West', asState.westSelections),
    playerTeamCodeMap,
  };
}

export function computeAllStarMvp(
  box: BoxScore,
  eastWon: boolean,
): {
  mvpPlayerId?: string;
  mvpPlayerName: string;
  mvpTeamCode: string;
  mvpStatLine: string;
} {
  const winBat = eastWon ? box.homeBatting : box.awayBatting;
  const winPitch = eastWon ? box.homePitching : box.awayPitching;

  let bestId: string | undefined = winBat[0]?.playerId;
  let bestName = winBat[0]?.name ?? 'All-Star MVP';
  let bestCode = winBat[0]?.teamCode ?? (eastWon ? 'EAST' : 'WEST');
  let bestLine = '';
  let bestScore = -Infinity;

  for (const b of winBat) {
    const sc =
      b.hr * 6 +
      b.triples * 4 +
      b.doubles * 2.5 +
      b.h * 1.8 +
      b.rbi * 2.4 +
      b.r * 1.4 +
      b.bb * 0.8 +
      b.sb * 1.2;
    if (sc > bestScore) {
      bestScore = sc;
      bestId = b.playerId;
      bestName = b.name;
      bestCode = b.teamCode ?? (eastWon ? 'EAST' : 'WEST');
      const extras: string[] = [];
      if (b.hr > 0) extras.push(b.hr > 1 ? `${b.hr} HR` : 'HR');
      if (b.doubles > 0) extras.push(`${b.doubles} 2B`);
      if (b.triples > 0) extras.push(`${b.triples} 3B`);
      if (b.rbi > 0) extras.push(`${b.rbi} RBI`);
      if (b.r > 0) extras.push(`${b.r} R`);
      bestLine = `${b.h}-for-${b.ab}${extras.length ? `, ${extras.join(', ')}` : ''}`;
    }
  }

  for (const p of winPitch) {
    const sc =
      p.outs * 0.9 +
      p.so * 1.6 -
      p.er * 3.5 +
      (p.decision === 'W' ? 2 : p.decision === 'SV' ? 2.5 : 0);
    if (sc > bestScore) {
      bestScore = sc;
      bestId = p.playerId;
      bestName = p.name;
      bestCode = p.teamCode ?? (eastWon ? 'EAST' : 'WEST');
      bestLine = `${formatIp(p.outs)} IP, ${p.h} H, ${p.er} ER, ${p.so} SO${p.decision ? ` (${p.decision})` : ''}`;
    }
  }

  return {
    mvpPlayerId: bestId,
    mvpPlayerName: bestName,
    mvpTeamCode: bestCode,
    mvpStatLine: bestLine,
  };
}

export function simulateAllStarGameNow(
  state: SeasonState,
  assistOn: boolean,
): ScheduledGame {
  const asState = state.allStar?.rostersSelected
    ? state.allStar
    : selectAllStarRosters(state);

  if (asState.played && asState.game) {
    return asState.game;
  }

  const {eastTeam, westTeam, playerTeamCodeMap} =
    buildAllStarExhibitionTeams(state);
  const asGame: ScheduledGame = {
    id: `allstar_${state.year}`,
    dateStr: asState.dateStr,
    dayIndex: asState.dayIndex,
    awayTeamId: westTeam.id,
    homeTeamId: eastTeam.id,
    played: false,
    awayScore: 0,
    homeScore: 0,
    innings: 9,
    highlights: ['ALL-STAR'],
    isAllStar: true,
    seriesLabel: `${state.year} Mid-Summer All-Star Game`,
  };

  const box = simulateGame(asGame, westTeam, eastTeam, {
    userTeamId: state.userTeamId,
    assistOn: false,
    keepDetailedBoxScore: true,
    isExhibition: true,
    isAllStar: true,
    playerTeamCodeMap,
  });
  void assistOn;

  const eastWon = asGame.homeScore > asGame.awayScore;
  const mvp = computeAllStarMvp(box, eastWon);

  asState.played = true;
  asState.game = asGame;
  asState.mvpPlayerId = mvp.mvpPlayerId;
  asState.mvpPlayerName = mvp.mvpPlayerName;
  asState.mvpTeamCode = mvp.mvpTeamCode;
  asState.mvpStatLine = mvp.mvpStatLine;
  if (mvp.mvpPlayerId) {
    for (const club of Object.values(state.teams)) {
      const found = club.roster.find((p) => p.id === mvp.mvpPlayerId);
      if (found) {
        if (!found.awards) found.awards = createEmptyPlayerAwards();
        found.awards.allStarMvpYears = pushUniqueYear(
          found.awards.allStarMvpYears,
          state.year,
        );
        break;
      }
    }
  }
  announceMvpPanelUnlockIfReady(state);

  const winnerLabel = eastWon ? 'East All-Stars' : 'West All-Stars';
  const loserLabel = eastWon ? 'West All-Stars' : 'East All-Stars';
  const winScore = eastWon ? asGame.homeScore : asGame.awayScore;
  const loseScore = eastWon ? asGame.awayScore : asGame.homeScore;
  publishLeagueAlertToWire(state, {
    idPrefix: 'allstar_final',
    dateStr: asState.dateStr,
    headline: `ALL-STAR GAME FINAL (DAY ${ALL_STAR_DAY}): ${winnerLabel} Top ${loserLabel} ${winScore}-${loseScore}`,
    subheadline: `All-Star MVP: ${mvp.mvpPlayerName} (${mvp.mvpTeamCode}) — ${mvp.mvpStatLine} · ${asState.hostBallpark}`,
    analystTake: `With the Day ${ALL_STAR_DAY} Mid-Season Classic complete, the 10-Member MVP Voter Panel & live Hitter/Pitcher MVP straw poll are now unlocked in League → MVP Race & Voter Panel.`,
  });
  state.lastSimSummary = `All-Star Game Final: ${winnerLabel} defeat ${loserLabel} ${winScore}-${loseScore} · MVP: ${mvp.mvpPlayerName} (${mvp.mvpTeamCode}, ${mvp.mvpStatLine}).`;

  return asGame;
}

// ============================================================================
// STANDINGS & POSTSEASON SEEDING
// ============================================================================

export function computeLeagueStandings(
  teams: Record<string, Team>,
  league: LeagueId,
): {
  divisions: Record<DivisionName, StandingRow[]>;
  wildCard: StandingRow[];
  seeds: string[];
} {
  const leagueTeams = Object.values(teams).filter((t) => t.league === league);
  const sortTeams = (list: Team[]) =>
    [...list].sort((a, b) => {
      const pctA = a.wins + a.losses > 0 ? a.wins / (a.wins + a.losses) : 0.5;
      const pctB = b.wins + b.losses > 0 ? b.wins / (b.wins + b.losses) : 0.5;
      if (Math.abs(pctB - pctA) > 0.00001) return pctB - pctA;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.runsScored - b.runsAllowed - (a.runsScored - a.runsAllowed);
    });

  const divisions: Record<DivisionName, StandingRow[]> = {
    North: [],
    Central: [],
    South: [],
  };

  const divisionLeaders: Team[] = [];
  const nonLeaders: Team[] = [];

  (['North', 'Central', 'South'] as DivisionName[]).forEach((div) => {
    const sorted = sortTeams(leagueTeams.filter((t) => t.division === div));
    if (sorted[0]) divisionLeaders.push(sorted[0]);
    nonLeaders.push(...sorted.slice(1));

    const leader = sorted[0];
    divisions[div] = sorted.map((team, idx) => {
      const g = team.wins + team.losses;
      const pct = g > 0 ? team.wins / g : 0;
      const gb = leader
        ? (leader.wins - team.wins + (team.losses - leader.losses)) / 2
        : 0;
      const l10W = team.recentResults.filter((r) => r === 'W').length;
      const l10L = team.recentResults.filter((r) => r === 'L').length;
      return {
        team,
        wins: team.wins,
        losses: team.losses,
        pct,
        gb: idx === 0 ? 0 : Math.max(0, gb),
        wcGb: null,
        rs: team.runsScored,
        ra: team.runsAllowed,
        diff: team.runsScored - team.runsAllowed,
        l10: `${l10W}-${l10L}`,
        streak: team.streakType ? `${team.streakType}${team.streakCount}` : '—',
        divisionRank: idx + 1,
        playoffSeed: null,
        isDivisionLeader: idx === 0,
        isWildCard: false,
      };
    });
  });

  const sortedLeaders = sortTeams(divisionLeaders);
  const sortedWc = sortTeams(nonLeaders);
  const seeds = [
    ...sortedLeaders.slice(0, 3).map((t) => t.id),
    ...sortedWc.slice(0, 3).map((t) => t.id),
  ];

  const wcCutoff = sortedWc[2];
  const seedMap = new Map<string, number>();
  seeds.forEach((id, i) => seedMap.set(id, i + 1));

  (['North', 'Central', 'South'] as DivisionName[]).forEach((div) => {
    divisions[div].forEach((row) => {
      const s = seedMap.get(row.team.id) ?? null;
      row.playoffSeed = s;
      row.isWildCard = s !== null && s >= 4;
      if (!row.isDivisionLeader && wcCutoff) {
        const diff =
          (wcCutoff.wins - row.wins + (row.losses - wcCutoff.losses)) / 2;
        row.wcGb = diff;
      }
    });
  });

  const wildCard: StandingRow[] = sortedWc.map((team, idx) => {
    const divRow = divisions[team.division].find((r) => r.team.id === team.id)!;
    return {
      ...divRow,
      wcGb: wcCutoff
        ? (wcCutoff.wins - team.wins + (team.losses - wcCutoff.losses)) / 2
        : 0,
      isWildCard: idx < 3,
    };
  });

  return {divisions, wildCard, seeds};
}

export function getUserDivisionRank(
  teams: Record<string, Team>,
  userTeamId: string,
): {rank: number; gb: number; playoffSeed: number | null} {
  const team = teams[userTeamId];
  if (!team) return {rank: 1, gb: 0, playoffSeed: null};
  const st = computeLeagueStandings(teams, team.league);
  const row = st.divisions[team.division].find((r) => r.team.id === userTeamId);
  return {
    rank: row?.divisionRank ?? 1,
    gb: row?.gb ?? 0,
    playoffSeed: row?.playoffSeed ?? null,
  };
}

// ============================================================================
// SEASON CREATION & DAILY / POSTSEASON ADVANCEMENT
// ============================================================================

export function createNewSeason(
  userTeamId: string,
  preGeneratedTeams?: {
    teams: Record<string, Team>;
    teamOrder: string[];
    freeAgents?: Player[];
  },
): SeasonState {
  const generated = preGeneratedTeams ?? generateAllTeams(userTeamId);
  const {teams, teamOrder} = generated;
  const usedNames = new Set<string>();
  Object.values(teams).forEach((t) => {
    if (
      typeof t.parkFactors?.hr !== 'number' ||
      !Number.isFinite(t.parkFactors.hr) ||
      typeof t.parkFactors?.babip !== 'number' ||
      !Number.isFinite(t.parkFactors.babip)
    ) {
      t.parkFactors = lookupBallparkFactors(t.ballpark);
    }
    t.roster.forEach((p) => usedNames.add(p.name));
    t.minorRoster?.forEach((p) => usedNames.add(p.name));
    if (t.staff) {
      usedNames.add(t.staff.manager.name);
      usedNames.add(t.staff.hittingCoach.name);
      usedNames.add(t.staff.pitchingCoach.name);
      usedNames.add(t.staff.medicalTrainer.name);
      usedNames.add(t.staff.headScout.name);
    }
  });
  const freeAgents =
    generated.freeAgents ?? generateFreeAgentPool(usedNames, SEASON_YEAR);
  freeAgents.forEach((p) => usedNames.add(p.name));
  const staffMarket = generateStaffMarket(usedNames, SEASON_YEAR);

  const {
    calendarDays,
    games,
    prospectsReleaseDayIndex,
    prospectsReleaseDateStr,
    draftDayIndex,
    draftDateStr,
    allStarDayIndex,
    allStarDateStr,
  } = generateRegularSeasonSchedule(teams, SEASON_YEAR);

  const draft = createEmptyUpcomingDraft(
    SEASON_YEAR,
    draftDayIndex,
    draftDateStr,
    prospectsReleaseDayIndex,
    prospectsReleaseDateStr,
  );
  const hostTeam = teams[userTeamId] ?? Object.values(teams)[0];

  return hydrateSeasonBullpenFatigue(
    hydrateSeasonAiManager(
    hydrateSeasonLeagueWire(
    hydrateSeasonPitcherStats(
    hydrateSeasonHitterStats(
      hydrateSeasonFanSentiment(
    hydrateSeasonMVPVoterPanel(
    hydrateSeasonDilemmaState(
    hydrateSeasonGMProfile(
    hydrateSeasonDefense(
    hydrateSeasonHistoryAndRecords({
    seasonId: `s_${Date.now()}`,
    year: SEASON_YEAR,
    userTeamId,
    currentDayIndex: 0,
    phase: 'REGULAR',
    teams,
    teamOrder,
    freeAgents,
    staffMarket,
    pulse: createInitialFranchisePulse(
      hostTeam ? `${hostTeam.city} ${hostTeam.mascot}` : undefined,
    ),
    calendarDays,
    games,
    draftDayIndex,
    draft,
    draftPicks: generateInitialDraftPicks(teamOrder, SEASON_YEAR),
    completedTrades: [],
    allStarDayIndex,
    allStar: {
      dayIndex: allStarDayIndex,
      dateStr: allStarDateStr,
      hostTeamId: hostTeam.id,
      hostBallpark: hostTeam.ballpark,
      rostersSelected: false,
      played: false,
      eastSelections: [],
      westSelections: [],
      game: null,
    },
    postseason: null,
    lastSimSummary: `Franchise Takeover: Lead the rebuilding ${hostTeam.city} ${hostTeam.mascot} from a 20,000-seat ballpark. Mandate: "${DEFAULT_OWNER_MANDATE}".`,
    ledgerScore: 0,
    divisionTitlesAwarded: false,
    offseasonStaffEvaluated: false,
    seasonHistory: [],
    leagueRecords: createInitialLeagueRecordBook(),
    hallOfFame: [],
    retiredPlayers: [],
    lastOffseasonReport: null,
    seasonArchivedYear: null,
    introBriefingSeen: false,
    gmProfile: createInitialGMProfile(userTeamId, SEASON_YEAR),
    dilemmaState: createInitialDilemmaState(),
    mvpVoterPanel: createInitialMVPVoterPanel(SEASON_YEAR),
    leagueWire: createInitialLeagueWireState(),
    aiManagerState: createInitialAiManagerState(teamOrder),
    gamesSinceStaffSentimentUpdate: 0,
    nextStaffSentimentGap: randInt(10, 15),
    acknowledgedScoutingAlertKeys: [],
    staffInsights: [],
    staffInsightLastDayByRole: {},
    weeklyDevSnapshots: captureTeamWeeklyDevSnapshots(hostTeam),
    weeklyDevReports: [],
    lastWeeklyDevReportDay: 0,
    lastWeeklyDevReportYear: SEASON_YEAR,
    weeklyAwardSnapshots: {},
    monthlyAwardSnapshots: {},
    lastWeeklyAwardDay: 0,
    awardedMonthsThisSeason: [],
  }),
  ),
  ),
  ),
  ),
  ),
  ),
  ),
  ),
  ),
  );
}

export const OFFSEASON_TOTAL_DAYS = 56;
export const OFFSEASON_TOTAL_WEEKS = 8;

export function countUserExpiringContracts(state: SeasonState | null | undefined): {
  proCount: number;
  minorsCount: number;
  totalCount: number;
} {
  if (!state) return {proCount: 0, minorsCount: 0, totalCount: 0};
  const team = state.teams?.[state.userTeamId];
  if (!team) return {proCount: 0, minorsCount: 0, totalCount: 0};
  const proCount = (team.roster ?? []).filter(
    (p) => (p.contract?.yearsRemaining ?? 1) <= 0,
  ).length;
  const minorsCount = (team.minorRoster ?? []).filter(
    (p) => (p.contract?.yearsRemaining ?? 1) <= 0,
  ).length;
  return {proCount, minorsCount, totalCount: proCount + minorsCount};
}

function pushOffseasonLog(
  state: SeasonState,
  entry: {
    week: number;
    day: number;
    headline: string;
    category: 'EXTENSION' | 'SIGNING' | 'DEPARTURE' | 'NEWS' | 'SYSTEM';
  },
): void {
  if (!Array.isArray(state.offseasonLog)) state.offseasonLog = [];
  state.offseasonLog = [
    {
      id: `off_${state.year}_d${entry.day}_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
      ...entry,
    },
    ...state.offseasonLog,
  ].slice(0, 40);
}

function runCpuOffseasonWeekActivity(
  state: SeasonState,
  week: number,
  day: number,
): void {
  const dateStr = `${state.year}-02-${String(Math.min(28, Math.max(1, day))).padStart(2, '0')}`;
  const cpuTeams = state.teamOrder
    .filter((tid) => tid !== state.userTeamId)
    .map((tid) => state.teams[tid])
    .filter((t): t is Team => Boolean(t));

  let headlineCount = 0;

  // 1. CPU clubs realistically extend a portion of their key expiring players each week
  for (const club of cpuTeams) {
    const curPayroll = getTeamPayroll(club);
    const budget = club.finances.salaryBudget;
    const expiring = [
      ...club.roster.filter((p) => (p.contract?.yearsRemaining ?? 1) <= 0),
      ...(club.minorRoster ?? []).filter(
        (p) => (p.contract?.yearsRemaining ?? 1) <= 0,
      ),
    ].sort((a, b) => b.overall - a.overall);

    for (const p of expiring) {
      const isMinor = p.level === 'MILB';
      const extendProb = isMinor
        ? p.potential >= 76
          ? 0.24
          : 0.14
        : p.overall >= 80
          ? 0.28
          : p.overall >= 72
            ? 0.18
            : p.overall >= 66
              ? 0.08
              : 0.03;

      if (Math.random() >= extendProb) continue;

      const askSal = isMinor
        ? 0.8
        : round1(
            clampVal(
              (p.contract?.salary ?? 2.0) * (0.92 + Math.random() * 0.24),
              0.9,
              32.0,
            ),
          );
      if (!isMinor && curPayroll + askSal > budget + 8) continue;

      const yrs =
        p.age <= 27
          ? randInt(3, 5)
          : p.age <= 31
            ? randInt(2, 4)
            : randInt(1, 2);
      setPlayerFreshContract(p, askSal, yrs, state.year);

      if (!isMinor && p.overall >= 77 && headlineCount < 2) {
        headlineCount++;
        const hl = `${club.code} Extend ${p.position} ${p.name} (${p.overall} OVR) — ${yrs} yrs / ${formatCreditsM(askSal)}/yr`;
        pushOffseasonLog(state, {
          week,
          day,
          headline: hl,
          category: 'EXTENSION',
        });
        publishLeagueAlertToWire(state, {
          idPrefix: `off_ext_${club.id}_${p.id}`,
          dateStr,
          headline: `OFF-SEASON EXTENSION: ${hl}`,
          subheadline: `${club.city} ${club.mascot} lock up ${p.position} ${p.name} ahead of Week 8 Free Agency cutoff`,
          analystTake: `${club.city} keeps a key piece off the open market with a ${yrs}-year, ${formatCreditsM(round1(askSal * yrs))} commitment.`,
        });
      }
      break; // At most 1 extension per CPU club per week
    }
  }

  // 2. CPU clubs sign 1-2 available Free Agents per week across the league
  const signingsTarget = week <= 6 ? 2 : 1;
  const shuffledCpu = [...cpuTeams].sort(() => Math.random() - 0.5);
  let signedThisWeek = 0;

  for (const club of shuffledCpu) {
    if (signedThisWeek >= signingsTarget) break;
    if (!state.freeAgents || state.freeAgents.length === 0) break;

    const capRoom = club.finances.salaryBudget - getTeamPayroll(club);
    if (capRoom < 2.5) continue;

    const affordable = state.freeAgents
      .filter((fa) => (fa.contract?.salary ?? 1.5) <= capRoom * 0.85)
      .sort((a, b) => b.overall - a.overall);
    const target = affordable[0];
    if (!target) continue;

    const faIdx = state.freeAgents.findIndex((x) => x.id === target.id);
    if (faIdx < 0) continue;
    const [signed] = state.freeAgents.splice(faIdx, 1);

    const dealSal = round1(
      clampVal(
        (signed.contract?.salary ?? 2.0) * (0.95 + Math.random() * 0.16),
        0.9,
        Math.min(30, capRoom),
      ),
    );
    const dealYrs =
      signed.age <= 28
        ? randInt(3, 5)
        : signed.age <= 32
          ? randInt(2, 3)
          : randInt(1, 2);

    signed.teamId = club.id;
    signed.level = 'PLB';
    signed.restDays = 5;
    signed.lineupSlot = null;
    signed.rotationSlot = null;
    signed.bullpenSlot = null;
    if (!isPitcherPlayer(signed)) {
      signed.role = 'BENCH';
      signed.stamina = 100;
    } else {
      signed.bullpenStamina = 100;
      if (signed.role === 'RP' || signed.role === 'CL') signed.stamina = 100;
    }
    setPlayerFreshContract(signed, dealSal, dealYrs, state.year);
    club.roster.push(signed);
    normalizePitchingStaffSlotsPreserveRoles(club);
    recalcTeamRatings(club);
    signedThisWeek++;

    const hl = `${club.code} Sign FA ${signed.position} ${signed.name} (${signed.overall} OVR) — ${dealYrs}y / ${formatCreditsM(dealSal)}/yr`;
    pushOffseasonLog(state, {
      week,
      day,
      headline: hl,
      category: 'SIGNING',
    });
    if (signed.overall >= 74) {
      publishLeagueAlertToWire(state, {
        idPrefix: `off_fa_${club.id}_${signed.id}`,
        dateStr,
        headline: `HOT STOVE SIGNING: ${hl}`,
        subheadline: `Week ${week} Off-Season · ${club.city} ${club.mascot} add veteran impact from Free Agency`,
        analystTake: `${club.city} shores up its ${state.year} roster by landing ${signed.position} ${signed.name} (Age ${signed.age}, ${signed.overall} OVR).`,
      });
    }
  }

  if (headlineCount === 0 && signedThisWeek === 0) {
    pushOffseasonLog(state, {
      week,
      day,
      headline: `Week ${week} Hot Stove Check-In: Front offices active in extension talks & trade discussions across the PLB.`,
      category: 'NEWS',
    });
  }
}

/**
 * Transitions a completed season (`phase === 'COMPLETED'`) into the dedicated
 * 8-Week (56-Day) Off-Season phase (`phase === 'OFFSEASON'`, Week 1 / Day 1).
 *
 * Guarantees:
 * - Archives the completed season ONCE (guarded by `seasonArchivedYear` & `offseasonStartedForYear`)
 * - Decrements contract years by 1 ONCE across all clubs, keeping `yearsRemaining === 0`
 *   players on their clubs' rosters during the 8-Week Off-Season as pending free agents
 * - Increments `state.year` ONCE to the upcoming year (e.g. 2026 -> 2027)
 * - Reopens the Trade Machine, Contract Negotiations, and Free Agents market
 * - Pushes the high-priority Expiring Contracts alert into the user's Inbox
 */
export function enterOffseasonPhase(state: SeasonState): void {
  if (
    state.phase === 'OFFSEASON' &&
    state.offseasonStartedForYear === state.year
  ) {
    return;
  }

  const completedYear = state.year;
  const nextYear = completedYear + 1;
  if (state.offseasonStartedForYear === nextYear) {
    return;
  }

  // Safety net: ensure completed season is archived ONCE before folding stats
  if (state.seasonArchivedYear !== completedYear) {
    finishAiPostseasonBracket(state);
    archiveCompletedSeason(
      state,
      state.postseason?.championTeamId === state.userTeamId
        ? 'Diamond Classic Champion'
        : state.postseason?.userQualified
          ? 'Eliminated in Postseason'
          : 'Missed Playoffs',
    );
  }

  // Ensure GM Career progression & contract state are resolved before entering Off-Season
  hydrateSeasonGMProfile(state);
  processEndOfSeasonGMCareer(state);
  if (state.gmProfile) {
    if (state.gmProfile.contract.yearsRemaining <= 0) {
      if (state.gmProfile.pendingCurrentClubExtension) {
        acceptGMContractOffer(
          state,
          state.gmProfile.pendingCurrentClubExtension.id,
        );
      } else if (state.gmProfile.pendingInterimOffer) {
        acceptGMContractOffer(state, state.gmProfile.pendingInterimOffer.id);
      } else {
        state.gmProfile.contract = {
          ...state.gmProfile.contract,
          teamId: state.userTeamId,
          yearsTotal: 3,
          yearsRemaining: 3,
          startYear: nextYear,
        };
      }
    }
    state.gmProfile.pendingOffseasonOffers = [];
    state.gmProfile.pendingCurrentClubExtension = null;
    state.gmProfile.pendingInterimOffer = null;
    state.gmProfile.lowPerceptionNoOffers = false;
    state.gmProfile.lowPerceptionReason = null;
    state.gmProfile.firedOrNotRenewed = false;
    state.gmProfile.retainedByCurrentClub = true;
    state.gmProfile.isYearOneGraceRetention = false;
    state.gmProfile.offseasonDecisionMadeForYear = completedYear;
  }

  const usedNames = new Set<string>();
  Object.values(state.teams).forEach((t) => {
    t.roster.forEach((p) => usedNames.add(p.name));
    t.minorRoster?.forEach((p) => usedNames.add(p.name));
    if (t.staff) {
      getTeamStaffList(t.staff).forEach((s) => usedNames.add(s.name));
    }
  });
  state.freeAgents?.forEach((p) => usedNames.add(p.name));
  state.hallOfFame?.forEach((h) => usedNames.add(h.name));

  // Snapshot completed regular-season division series before advancing year / replacing games
  try {
    snapshotSeasonSeries(state);
  } catch {}

  // Fold completed season PLB stats into careerStats, retire aging veterans,
  // evaluate Hall of Fame inductions, and replenish retired slots ONCE
  const offseasonReport = foldSeasonStatsAndProcessRetirements(
    state,
    completedYear,
    usedNames,
  );

  state.year = nextYear;
  state.offseasonStartedForYear = nextYear;
  state.phase = 'OFFSEASON';
  state.offseasonDay = 1;
  state.offseasonWeek = 1;
  state.offseasonLog = [];
  state.currentDayIndex = 0;
  state.seasonId = `s_${nextYear}_offseason_${Date.now()}`;
  state.postseason = null;
  state.divisionTitlesAwarded = false;
  state.offseasonStaffEvaluated = false;
  state.seasonArchivedYear = null;
  state.introBriefingSeen = true;
  ensureTrainingPoints(state).refreshesThisSeason = 0;
  resetGMSeasonTrackersForNewSeason(state);

  const ageAndDecrementPlayer = (p: Player, isPro: boolean) => {
    p.age = Math.min(44, p.age + 1);
    p.isAllStar = false;
    p.restDays = 5;
    if (!isPitcherPlayer(p)) {
      p.stamina = 100;
    } else {
      p.bullpenStamina = 100;
      if (p.role === 'RP' || p.role === 'CL') p.stamina = 100;
      p.consecutiveDaysPitched = 0;
      p.lastPitchedDay = -99;
      p.lastOutingPitches = 0;
      p.recentPitches3d = 0;
      p.recentPitchLog = [];
    }
    p.batting = emptyBatting();
    p.pitching = emptyPitching();
    p.minorStats = createEmptyMinorStats();
    p.potgAwards = 0;
    p.careerPotgAwards = p.careerPotgAwards ?? 0;
    resetPlayerSeasonStreaks(p);

    // Decrement remaining contract years by 1 ONCE.
    // Players reaching 0 years remain on their club's roster during the 8-Week Off-Season
    // as pending free agents / expiring contracts until Week 8 ends!
    if (p.contract && p.contract.signedSeason < nextYear) {
      advancePlayerContractOneSeason(p, state.year);
      p.contract.negotiationCooldownUntilDay = undefined;
    }

    // Light realistic offseason progression / aging curve
    const isPitcher = p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
    if (p.age <= 25 && p.overall < p.potential) {
      const bump = isPro ? 1 : 2;
      if (!isPitcher) {
        p.contact = Math.min(99, p.contact + bump);
        p.power = Math.min(99, p.power + (Math.random() < 0.7 ? bump : 0));
        p.defense = Math.min(
          99,
          getSafePlayerDefense(p) + (Math.random() < 0.55 ? 1 : 0),
        );
      } else {
        p.velocity = Math.min(99, p.velocity + bump);
        p.control = Math.min(99, (p.control ?? p.velocity) + bump);
        p.movement = Math.min(99, Math.round(getPitcherMovement(p)) + bump);
      }
      p.overall = Math.min(p.potential, recalcPlayerOverall(p));
    } else if (p.age >= 35) {
      const drop = p.age >= 38 ? 2 : 1;
      if (!isPitcher) {
        p.contact = Math.max(32, p.contact - drop);
        p.power = Math.max(28, p.power - drop);
        p.speed = Math.max(22, p.speed - drop);
        p.defense = Math.max(22, getSafePlayerDefense(p) - drop);
      } else {
        p.velocity = Math.max(40, p.velocity - drop);
        // Movement ages slightly more gracefully than pure velocity
        const movDrop = p.age >= 37 ? drop : Math.random() < 0.65 ? 1 : 0;
        p.movement = Math.max(20, Math.round(getPitcherMovement(p)) - movDrop);
        if (p.role === 'SP') {
          p.stamina = Math.max(32, p.stamina - drop);
        }
      }
      p.overall = recalcPlayerOverall(p);
    }

    applyOffseasonFanSentimentAdjustment(p);
    usedNames.add(p.name);
  };

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;

    team.wins = 0;
    team.losses = 0;
    team.runsScored = 0;
    team.runsAllowed = 0;
    team.recentResults = [];
    team.streakType = null;
    team.streakCount = 0;
    team.rotationIndex = 0;
    team.minorWins = 0;
    team.minorLosses = 0;

    // Reset season-to-date financial tallies while PRESERVING cashReserve & salaryBudget
    team.finances.gateRevenue = 0;
    team.finances.concessionsRevenue = 0;
    team.finances.payrollExpense = 0;
    team.finances.facilityUpkeep = 0;
    team.finances.upgradeSpend = 0;
    team.finances.scoutingSpend = 0;
    team.finances.netProfit = 0;

    // Preserve Ballpark facility upgrades & ticket price; reset per-season attendance logs
    if (team.ballparkState) {
      team.ballparkState.homeGamesPlayed = 0;
      team.ballparkState.totalAttendance = 0;
      team.ballparkState.recentHomeGames = [];
    }

    team.roster.forEach((p) => ageAndDecrementPlayer(p, true));
    team.minorRoster?.forEach((p) => ageAndDecrementPlayer(p, false));

    // Preserve coaching staff (aging & AI retirement/drift handled by processEndOfSeasonStaffChanges)
    if (team.staff) {
      getTeamStaffList(team.staff).forEach((s) => {
        s.vacant = false;
        applyOffseasonStaffFanSentimentAdjustment(s, team, state);
        usedNames.add(s.name);
      });
    }

    recalcTeamRatings(team);
  }

  state.gamesSinceStaffSentimentUpdate = 0;
  state.nextStaffSentimentGap = randInt(10, 15);

  // Refresh Free Agent pool & Staff Market for the Off-Season Hot Stove
  state.freeAgents = generateFreeAgentPool(usedNames, nextYear);
  initializeFreeAgentsFanSentiment(state.freeAgents);
  state.freeAgents.forEach((p) => usedNames.add(p.name));
  state.staffMarket = generateStaffMarket(usedNames, nextYear);
  initializeStaffMarketFanSentiment(state.staffMarket);
  advanceDraftPicksForNextSeason(state, nextYear);

  // Gently refresh pulse toward Off-Season optimism while preserving continuity
  if (state.pulse) {
    state.pulse.fanApproval = Math.round(
      clampVal(state.pulse.fanApproval * 0.8 + 60 * 0.2, 20, 95),
    );
    state.pulse.teamMorale = Math.round(
      clampVal(state.pulse.teamMorale * 0.75 + 64 * 0.25, 30, 95),
    );
    state.pulse.ownerApproval = Math.round(
      clampVal(state.pulse.ownerApproval * 0.8 + 60 * 0.2, 20, 95),
    );
    state.pulse.fanTrend = 0;
    state.pulse.moraleTrend = 0;
    state.pulse.ownerTrend = 0;
    if (!state.pulse.ownerMandate) {
      state.pulse.ownerMandate = DEFAULT_OWNER_MANDATE;
    }
  }

  hydrateSeasonHistoryAndRecords(state);
  resetDilemmaStateForNewSeason(state);
  resetLeagueWireForNewSeason(state);
  resetAiManagerForNewSeason(state);
  resetAllBullpenStamina(state.teams);
  resetStaffInsightsForNewSeason(state);
  resetWeeklyDevReportsForNewSeason(state);
  resetLeagueAwardsForNewSeason(state);
  try {
    ensureSeasonTasks(state);
  } catch {}
  const voterTurnover = advanceMVPVoterPanelForNextSeason(state, nextYear);
  if (state.lastOffseasonReport) {
    state.lastOffseasonReport.voterTurnoverNotes = voterTurnover;
  }

  // Push high-priority Inbox alert listing every expiring player on Pros & Minors!
  const expiringNotice = publishExpiringContractsInboxNotification(
    state,
    `${nextYear}-01-15`,
  );
  const expiringCounts = countUserExpiringContracts(state);

  const hofNote =
    offseasonReport.newHofInductees.length > 0
      ? ` Hall of Fame Class of ${nextYear}: ${offseasonReport.newHofInductees.map((h) => h.name).join(', ')}!`
      : offseasonReport.totalRetired > 0
        ? ` ${offseasonReport.totalRetired} veterans retired across the league.`
        : '';
  const voterNote =
    voterTurnover.length > 0
      ? ` MVP Panel Turnover: ${voterTurnover.length} ${voterTurnover.length === 1 ? 'writer replaced' : 'writers replaced'}.`
      : '';

  const kickoffHeadline = `${nextYear} Off-Season Opens (Week 1 of 8) — Trade Machine, Extensions & Free Agency Active!`;
  pushOffseasonLog(state, {
    week: 1,
    day: 1,
    headline:
      expiringCounts.totalCount > 0
        ? `${kickoffHeadline} ${expiringCounts.totalCount} expiring ${expiringCounts.totalCount === 1 ? 'contract' : 'contracts'} on your roster.`
        : kickoffHeadline,
    category: 'SYSTEM',
  });

  publishLeagueAlertToWire(state, {
    idPrefix: `offseason_open_${nextYear}`,
    dateStr: `${nextYear}-01-15`,
    headline: `${nextYear} OFF-SEASON OPEN: 8-Week Hot Stove & Extension Window Begins`,
    subheadline: `Trade Machine, Contract Extensions & Free Agency are open across all 30 PLB clubs until end of Week 8`,
    analystTake:
      expiringCounts.totalCount > 0
        ? `Your club has ${expiringCounts.totalCount} expiring ${expiringCounts.totalCount === 1 ? 'contract' : 'contracts'} (${expiringCounts.proCount} Pro, ${expiringCounts.minorsCount} Minors) set for Free Agency after Week 8 if not extended.${hofNote}`
        : `All players on your roster are currently under contract for ${nextYear}.${hofNote}`,
  });

  if (state.pulse) {
    applyPulseDelta(state, {
      category: 'CONTRACT',
      dateStr: `${nextYear}-01-15`,
      summary: `${nextYear} Off-Season (Week 1/8) opened! ${expiringCounts.totalCount} expiring ${expiringCounts.totalCount === 1 ? 'player' : 'players'} awaiting extension before Week 8 cutoff.`,
    });
  }

  state.lastSimSummary = `${nextYear} Off-Season · Week 1 of 8 (Day 1/${OFFSEASON_TOTAL_DAYS}): ${
    expiringNotice
      ? `${expiringCounts.totalCount} expiring ${expiringCounts.totalCount === 1 ? 'contract' : 'contracts'} awaiting extension before Week 8 Free Agency.`
      : 'All players under contract — sign Free Agents or swing trades before Opening Day.'
  }${hofNote}${voterNote}`;
}

/**
 * Advances the 8-Week Off-Season by `daysToAdvance` (1 day or 7 days / 1 week).
 * Recovers pitcher stamina to 100%, ticks down active injuries & negotiation
 * cooldowns, and runs weekly CPU extension & Free Agent signing activity.
 */
export function advanceOffseasonDays(
  state: SeasonState,
  daysToAdvance: number,
): {
  advancedDays: number;
  currentDay: number;
  currentWeek: number;
  reachedEndOfOffseason: boolean;
} {
  if (state.phase !== 'OFFSEASON') {
    return {
      advancedDays: 0,
      currentDay: 0,
      currentWeek: 0,
      reachedEndOfOffseason: false,
    };
  }

  const startDay = clampVal(
    Math.round(state.offseasonDay ?? 1),
    1,
    OFFSEASON_TOTAL_DAYS,
  );
  const steps = Math.max(
    0,
    Math.min(Math.round(daysToAdvance), OFFSEASON_TOTAL_DAYS - startDay),
  );

  let curDay = startDay;
  for (let i = 0; i < steps; i++) {
    curDay += 1;
    const curWeek = Math.min(OFFSEASON_TOTAL_WEEKS, Math.ceil(curDay / 7));

    // Recover stamina & tick down injuries / negotiation cooldowns across all 30 clubs & FAs
    for (const tid of state.teamOrder) {
      const team = state.teams[tid];
      if (!team) continue;
      for (const p of [...team.roster, ...(team.minorRoster ?? [])]) {
        if (isPitcherPlayer(p)) {
          p.bullpenStamina = 100;
          if (p.role === 'RP' || p.role === 'CL') p.stamina = 100;
          p.restDays = 5;
        } else {
          p.stamina = 100;
        }
        if (p.injury) {
          p.injury.daysRemaining -= 1;
          if (p.injury.daysRemaining <= 0) {
            p.injury = null;
          }
        }
        if (
          p.contract &&
          typeof p.contract.negotiationCooldownUntilDay === 'number'
        ) {
          p.contract.negotiationCooldownUntilDay -= 1;
          if (p.contract.negotiationCooldownUntilDay <= state.currentDayIndex) {
            p.contract.negotiationCooldownUntilDay = undefined;
          }
        }
      }
    }
    for (const fa of state.freeAgents ?? []) {
      if (
        fa.contract &&
        typeof fa.contract.negotiationCooldownUntilDay === 'number'
      ) {
        fa.contract.negotiationCooldownUntilDay -= 1;
        if (fa.contract.negotiationCooldownUntilDay <= state.currentDayIndex) {
          fa.contract.negotiationCooldownUntilDay = undefined;
        }
      }
    }

    // Run weekly CPU extensions, FA signings & Hot Stove wire headlines
    if (curDay % 7 === 0) {
      runCpuOffseasonWeekActivity(state, curWeek, curDay);
    }
  }

  state.offseasonDay = curDay;
  state.offseasonWeek = Math.min(OFFSEASON_TOTAL_WEEKS, Math.ceil(curDay / 7));
  const reachedEnd = curDay >= OFFSEASON_TOTAL_DAYS;
  const exp = countUserExpiringContracts(state);

  state.lastSimSummary = reachedEnd
    ? `${state.year} Off-Season Complete (Week 8/8 · Day 56/56)! ${
        exp.totalCount > 0
          ? `${exp.totalCount} unextended ${exp.totalCount === 1 ? 'player' : 'players'} will hit Free Agency when Opening Day begins.`
          : 'All roster deals finalized — click Start New Season for Opening Day!'
      }`
    : `${state.year} Off-Season · Week ${state.offseasonWeek} of ${OFFSEASON_TOTAL_WEEKS} (Day ${curDay}/${OFFSEASON_TOTAL_DAYS}) — ${
        exp.totalCount > 0
          ? `${exp.totalCount} expiring ${exp.totalCount === 1 ? 'contract' : 'contracts'} remaining before Week 8 cutoff.`
          : 'All club contracts locked in.'
      }`;

  return {
    advancedDays: steps,
    currentDay: curDay,
    currentWeek: state.offseasonWeek,
    reachedEndOfOffseason: reachedEnd,
  };
}

/**
 * Completes Week 8 of the Off-Season and launches Opening Day of `state.year`:
 * 1. Moves every remaining player with `contract.yearsRemaining <= 0` across the
 *    user's organization AND all 29 CPU clubs onto the open Free Agent market.
 * 2. Logs departing user players in the Front Office Log & News Wire.
 * 3. Guarantees every club satisfies the 12H / 10P Pro roster minimum (auto-promoting
 *    healthy Minor Leaguers or signing affordable depth replacements).
 * 4. Generates the fresh 162-game schedule for `state.year` (ZERO double year increments,
 *    ZERO double contract decrements, ZERO double season archiving!) and enters REGULAR Day 1.
 */
export function completeOffseasonAndStartRegularSeason(
  state: SeasonState,
): {
  departedUserNames: string[];
  totalLeagueDepartures: number;
} {
  if (state.phase !== 'OFFSEASON') {
    return {departedUserNames: [], totalLeagueDepartures: 0};
  }

  // If finishing early before Day 56, run any remaining off-season weekly CPU ticks lightly
  const currentDay = clampVal(
    Math.round(state.offseasonDay ?? 1),
    1,
    OFFSEASON_TOTAL_DAYS,
  );
  if (currentDay < OFFSEASON_TOTAL_DAYS) {
    advanceOffseasonDays(state, OFFSEASON_TOTAL_DAYS - currentDay);
  }

  const seasonYear = state.year;
  const usedNames = new Set<string>();
  Object.values(state.teams).forEach((t) => {
    t.roster.forEach((p) => usedNames.add(p.name));
    t.minorRoster?.forEach((p) => usedNames.add(p.name));
  });
  (state.freeAgents ?? []).forEach((p) => usedNames.add(p.name));

  const departedUserNames: string[] = [];
  let totalLeagueDepartures = 0;

  // 1. Move EVERY remaining player with yearsRemaining <= 0 across ALL 30 clubs to Free Agency
  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;
    const isUserClub = team.id === state.userTeamId;

    const keepPro: Player[] = [];
    for (const p of team.roster) {
      if ((p.contract?.yearsRemaining ?? 0) <= 0) {
        p.teamId = 'FA';
        p.level = 'FA';
        p.lineupSlot = null;
        p.rotationSlot = null;
        p.bullpenSlot = null;
        p.onTradeBlock = false;
        clearPlayerContractForFreeAgency(p, seasonYear);
        state.freeAgents.push(p);
        totalLeagueDepartures++;
        if (isUserClub) departedUserNames.push(`${p.name} (${p.position})`);
      } else {
        keepPro.push(p);
      }
    }
    team.roster = keepPro;

    const keepMinors: Player[] = [];
    for (const mp of team.minorRoster ?? []) {
      if ((mp.contract?.yearsRemaining ?? 0) <= 0) {
        mp.teamId = 'FA';
        mp.level = 'FA';
        mp.lineupSlot = null;
        mp.rotationSlot = null;
        mp.bullpenSlot = null;
        mp.onTradeBlock = false;
        clearPlayerContractForFreeAgency(mp, seasonYear);
        state.freeAgents.push(mp);
        totalLeagueDepartures++;
        if (isUserClub) departedUserNames.push(`${mp.name} (${mp.position}, MIN)`);
      } else {
        keepMinors.push(mp);
      }
    }
    team.minorRoster = keepMinors;
  }

  // Deduplicate Free Agents by ID
  const seenFaIds = new Set<string>();
  state.freeAgents = state.freeAgents.filter((fa) => {
    if (seenFaIds.has(fa.id)) return false;
    seenFaIds.add(fa.id);
    return true;
  });

  // 2. Ensure all 30 clubs satisfy the 12H / 10P Pro roster minimum + valid lineups/rotations
  const buildDepthReplacement = (
    club: Team,
    wantPitcher: boolean,
    level: 'PLB' | 'MILB',
    seq: number,
    usedJerseys: Set<number>,
  ): Player => {
    const pos: Position = wantPitcher
      ? seq % 2 === 0
        ? 'SP'
        : 'RP'
      : (['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as Position[])[
          seq % 8
        ];
    const role: Player['role'] = wantPitcher
      ? pos === 'SP'
        ? 'SP'
        : 'RP'
      : 'BENCH';
    const p = makePlayer(
      `${club.id}_osfill_${seasonYear}_${seq}_${Math.floor(Math.random() * 999)}`,
      club.id,
      usedNames,
      usedJerseys,
      pos,
      role,
      level === 'PLB' ? -6 : -12,
      archetypeBias(club.archetype),
      null,
      null,
      level === 'PLB' ? -6 : -12,
    );
    p.level = level;
    p.age = level === 'PLB' ? randInt(23, 28) : randInt(19, 23);
    p.overall = clampVal(p.overall, level === 'PLB' ? 56 : 48, level === 'PLB' ? 68 : 62);
    p.potential = computePlayerPotential(p.overall, p.age);
    p.scoutingGrade = computeScoutingGrade(p.potential, p.overall);
    p.debutYear = seasonYear;
    setPlayerFreshContract(p, level === 'PLB' ? 0.9 : 0.8, 1, seasonYear);
    return p;
  };

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;
    const isUserClub = team.id === state.userTeamId;

    const usedJerseys = new Set<number>([
      ...team.roster.map((p) => p.jerseyNumber),
      ...(team.minorRoster ?? []).map((p) => p.jerseyNumber),
    ]);

    let fillSeq = 0;
    let safetyGuard = 0;
    while (safetyGuard < 40) {
      safetyGuard++;
      const hittersCount = team.roster.filter((p) => !isPitcherPlayer(p)).length;
      const pitchersCount = team.roster.filter((p) => isPitcherPlayer(p)).length;
      const needHitter = hittersCount < MIN_PRO_HITTERS;
      const needPitcher = pitchersCount < MIN_PRO_PITCHERS;
      if (!needHitter && !needPitcher) break;

      const wantPitcher = needPitcher;
      // Priority 1: Auto-promote healthy Minor Leaguer with an active contract
      const promoIdx = (team.minorRoster ?? [])
        .map((p, idx) => ({p, idx}))
        .filter(
          ({p}) =>
            isPitcherPlayer(p) === wantPitcher &&
            !isPlayerInjured(p) &&
            (p.contract?.yearsRemaining ?? 0) >= 1,
        )
        .sort((a, b) => b.p.overall - a.p.overall)[0]?.idx;

      if (promoIdx !== undefined && promoIdx >= 0) {
        const [promoted] = team.minorRoster.splice(promoIdx, 1);
        promoted.level = 'PLB';
        promoted.teamId = team.id;
        promoted.lineupSlot = null;
        promoted.rotationSlot = null;
        promoted.bullpenSlot = null;
        if (!wantPitcher) {
          promoted.role = 'BENCH';
          promoted.stamina = 100;
        } else {
          promoted.bullpenStamina = 100;
          if (promoted.role === 'RP' || promoted.role === 'CL') {
            promoted.stamina = 100;
          }
        }
        team.roster.push(promoted);
        continue;
      }

      // Priority 2: Sign an affordable depth Free Agent on a 1-year deal
      const faCandIdx = state.freeAgents
        .map((p, idx) => ({p, idx}))
        .filter(
          ({p}) =>
            isPitcherPlayer(p) === wantPitcher &&
            (p.contract?.salary ?? 1.5) <= 4.5,
        )
        .sort((a, b) => b.p.overall - a.p.overall)[0]?.idx;

      if (faCandIdx !== undefined && faCandIdx >= 0) {
        const [signedFa] = state.freeAgents.splice(faCandIdx, 1);
        signedFa.teamId = team.id;
        signedFa.level = 'PLB';
        signedFa.lineupSlot = null;
        signedFa.rotationSlot = null;
        signedFa.bullpenSlot = null;
        if (!wantPitcher) {
          signedFa.role = 'BENCH';
          signedFa.stamina = 100;
        } else {
          signedFa.bullpenStamina = 100;
          if (signedFa.role === 'RP' || signedFa.role === 'CL') {
            signedFa.stamina = 100;
          }
        }
        if (usedJerseys.has(signedFa.jerseyNumber)) {
          signedFa.jerseyNumber = assignJerseyNumber(usedJerseys, wantPitcher);
        } else {
          usedJerseys.add(signedFa.jerseyNumber);
        }
        setPlayerFreshContract(
          signedFa,
          round1(clampVal(signedFa.contract?.salary ?? 1.0, 0.8, 3.5)),
          1,
          seasonYear,
        );
        team.roster.push(signedFa);
        continue;
      }

      // Priority 3: Sign a depth replacement player
      fillSeq++;
      team.roster.push(
        buildDepthReplacement(team, wantPitcher, 'PLB', fillSeq, usedJerseys),
      );
    }

    // Keep Minor League roster populated (>= 10 players)
    while ((team.minorRoster?.length ?? 0) < 10) {
      fillSeq++;
      team.minorRoster.push(
        buildDepthReplacement(
          team,
          fillSeq % 2 === 0,
          'MILB',
          fillSeq,
          usedJerseys,
        ),
      );
    }

    // Clear any leftover injuries and reset pitcher stamina for Opening Day
    for (const p of [...team.roster, ...(team.minorRoster ?? [])]) {
      p.injury = null;
      p.restDays = 5;
      if (isPitcherPlayer(p)) {
        p.bullpenStamina = 100;
        if (p.role === 'RP' || p.role === 'CL') p.stamina = 100;
      } else {
        p.stamina = 100;
      }
      if (p.contract) {
        p.contract.negotiationCooldownUntilDay = undefined;
      }
    }

    // Repair 9-man starting lineup & pitching staff slots (preserving user's SPs)
    const activeStarters = team.roster
      .filter((p) => !isPitcherPlayer(p) && p.lineupSlot !== null)
      .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99));
    if (activeStarters.length < 9) {
      const benchPool = team.roster
        .filter((p) => !isPitcherPlayer(p) && p.lineupSlot === null)
        .sort((a, b) => b.overall - a.overall);
      while (activeStarters.length < 9 && benchPool.length > 0) {
        const promoted = benchPool.shift()!;
        promoted.role = 'STARTER';
        activeStarters.push(promoted);
      }
    }
    activeStarters.slice(0, 9).forEach((p, idx) => {
      p.role = 'STARTER';
      p.lineupSlot = idx + 1;
    });
    activeStarters.slice(9).forEach((p) => {
      p.role = 'BENCH';
      p.lineupSlot = null;
    });

    if (!isUserClub) {
      const sps = team.roster.filter((p) => p.role === 'SP');
      while (sps.length < 5) {
        const cand = team.roster
          .filter((p) => p.role === 'RP' || p.role === 'CL')
          .sort((a, b) => b.stamina - a.stamina || b.overall - a.overall)[0];
        if (!cand) break;
        cand.role = 'SP';
        cand.position = 'SP';
        sps.push(cand);
      }
    }
    const existingClosers = team.roster.filter((p) => p.role === 'CL');
    if (existingClosers.length === 0) {
      const bestRp = team.roster
        .filter((p) => p.role === 'RP')
        .sort((a, b) => b.velocity - a.velocity || b.overall - a.overall)[0];
      if (bestRp) {
        bestRp.role = 'CL';
        bestRp.position = 'CL';
      }
    }
    normalizePitchingStaffSlotsPreserveRoles(team);
    syncTeamDefensiveAssignments(team);
    recalcTeamRatings(team);
    assignDistinctPortraitSeedsForGroup(team.roster);
    assignDistinctPortraitSeedsForGroup(team.minorRoster);
  }

  // Keep Free Agent pool rich & lean (preserve top FAs + recently departed players, max 72)
  if (state.freeAgents.length > 72) {
    state.freeAgents.sort((a, b) => b.overall - a.overall || a.age - b.age);
    state.freeAgents = state.freeAgents.slice(0, 72);
  }

  // 3. Generate fresh 162-game schedule & seasonal structures for `seasonYear` (NO year increment!)
  const {
    calendarDays,
    games,
    prospectsReleaseDayIndex,
    prospectsReleaseDateStr,
    draftDayIndex,
    draftDateStr,
    allStarDayIndex,
    allStarDateStr,
  } = generateRegularSeasonSchedule(state.teams, seasonYear);

  state.calendarDays = calendarDays;
  state.games = games;
  state.draftDayIndex = draftDayIndex;
  state.draft = createEmptyUpcomingDraft(
    seasonYear,
    draftDayIndex,
    draftDateStr,
    prospectsReleaseDayIndex,
    prospectsReleaseDateStr,
  );
  state.allStarDayIndex = allStarDayIndex;
  const hostTeam =
    state.teams[state.userTeamId] ?? Object.values(state.teams)[0];
  state.allStar = {
    dayIndex: allStarDayIndex,
    dateStr: allStarDateStr,
    hostTeamId: hostTeam.id,
    hostBallpark: hostTeam.ballpark,
    rostersSelected: false,
    played: false,
    eastSelections: [],
    westSelections: [],
    game: null,
  };

  state.phase = 'REGULAR';
  state.currentDayIndex = 0;
  state.offseasonDay = undefined;
  state.offseasonWeek = undefined;
  state.seasonId = `s_${seasonYear}_${Date.now()}`;
  state.weeklyDevSnapshots = captureTeamWeeklyDevSnapshots(hostTeam);
  resetAllBullpenStamina(state.teams);

  // Archive/mark expiring contracts off-season inbox alerts read now that Week 8 cutoff passed
  if (state.leagueWire?.expiringContractsNotifications) {
    for (const n of state.leagueWire.expiringContractsNotifications) {
      n.read = true;
      n.dismissed = true;
    }
  }

  const depSummary =
    departedUserNames.length > 0
      ? ` Departed to Free Agency (${departedUserNames.length}): ${departedUserNames.slice(0, 4).join(', ')}${departedUserNames.length > 4 ? ` +${departedUserNames.length - 4} more` : ''}.`
      : '';

  if (state.pulse) {
    applyPulseDelta(state, {
      category: 'CONTRACT',
      dateStr: `${seasonYear}-04-01`,
      summary: `${seasonYear} Opening Day! 8-Week Off-Season concluded (${totalLeagueDepartures} unextended players entered Free Agency league-wide).${depSummary}`,
    });
  }

  if (departedUserNames.length > 0) {
    publishLeagueAlertToWire(state, {
      idPrefix: `fa_departures_${seasonYear}`,
      dateStr: `${seasonYear}-04-01`,
      headline: `FREE AGENCY CUTOFF (${seasonYear}): ${departedUserNames.length} Unextended ${departedUserNames.length === 1 ? 'Player Leaves' : 'Players Leave'} ${hostTeam.code}`,
      subheadline: `${totalLeagueDepartures} unsigned players across the PLB moved to the open Free Agent market before Opening Day`,
      analystTake: `Departing ${hostTeam.city} players now available in Free Agency: ${departedUserNames.join(', ')}.`,
    });
  }

  state.lastSimSummary = `Welcome to ${seasonYear} Opening Day! 162-game schedule set.${depSummary}`;

  return {departedUserNames, totalLeagueDepartures};
}

/**
 * Advances an active completed franchise into the 8-Week Off-Season (or from Off-Season
 * into Opening Day if already in OFFSEASON). Preserves all 30 rosters, Minor Leagues,
 * ballpark upgrades, Operating Cash Reserve, and staff.
 */
export function advanceToNextSeason(state: SeasonState): void {
  if (state.phase === 'OFFSEASON') {
    completeOffseasonAndStartRegularSeason(state);
    return;
  }
  enterOffseasonPhase(state);
}

export function advancePitcherRest(
  teams: Record<string, Team>,
  dayIndex = -1,
): void {
  recoverRelieversAfterDay(teams, dayIndex);
}

function initPostseason(state: SeasonState): {
  enteredPostseason: boolean;
  userQualified: boolean;
  wonDivision: boolean;
} {
  // Snapshot regular-season same-division head-to-head series upon regular-season completion
  try {
    snapshotSeasonSeries(state);
  } catch {}

  // Lock in official 10-voter Regular Season Hitter MVP & Pitcher MVP ballots immediately after Game 162
  const mvpBallots = finalizeSeasonMVPBallots(state, false);
  const lastRegDate =
    state.calendarDays[state.calendarDays.length - 1]?.dateStr ??
    `${state.year}-09-30`;
  if (mvpBallots) {
    publishLeagueAlertToWire(state, {
      idPrefix: `mvp_awards_${state.year}`,
      dateStr: lastRegDate,
      headline: `PLB AWARDS (${state.year}): ${mvpBallots.hitterMvp.winnerName} (${mvpBallots.hitterMvp.winnerTeamCode}) & ${mvpBallots.pitcherMvp.winnerName} (${mvpBallots.pitcherMvp.winnerTeamCode}) Win MVP Honors`,
      subheadline: `Hitter MVP: ${mvpBallots.hitterMvp.winnerPoints} pts${mvpBallots.hitterMvp.isUnanimous ? ' (Unanimous)' : ''} · Pitcher MVP: ${mvpBallots.pitcherMvp.winnerPoints} pts${mvpBallots.pitcherMvp.isUnanimous ? ' (Unanimous)' : ''}`,
      analystTake: `The 10-Member PLB Voter Panel finalized official ${state.year} regular-season MVP ballots following Game 162.`,
    });
  }

  const eastSt = computeLeagueStandings(state.teams, 'East');
  const westSt = computeLeagueStandings(state.teams, 'West');
  const eastSeeds = eastSt.seeds;
  const westSeeds = westSt.seeds;

  const userTeam = state.teams[state.userTeamId];
  const userQualified =
    eastSeeds.includes(state.userTeamId) ||
    westSeeds.includes(state.userTeamId);

  const userDivLeader = (userTeam.league === 'East' ? eastSeeds : westSeeds)
    .slice(0, 3)
    .includes(state.userTeamId);

  if (userDivLeader && !state.divisionTitlesAwarded) {
    state.ledgerScore += 500;
    state.divisionTitlesAwarded = true;
  }

  if (userQualified) {
    try {
      recordSeasonMilestone(state, 'PLAYOFFS');
    } catch {}
  }
  if (userDivLeader) {
    try {
      recordSeasonMilestone(state, 'DIVISION');
    } catch {}
  }

  const wcSeries: PlayoffSeries[] = [
    {
      id: 'east_wc_1',
      round: 'WC',
      league: 'East',
      label: 'East Wild Card A',
      bestOf: 3,
      highSeedTeamId: eastSeeds[2],
      lowSeedTeamId: eastSeeds[5],
      highSeed: 3,
      lowSeed: 6,
      highWins: 0,
      lowWins: 0,
      winnerId: null,
      gameIds: [],
    },
    {
      id: 'east_wc_2',
      round: 'WC',
      league: 'East',
      label: 'East Wild Card B',
      bestOf: 3,
      highSeedTeamId: eastSeeds[3],
      lowSeedTeamId: eastSeeds[4],
      highSeed: 4,
      lowSeed: 5,
      highWins: 0,
      lowWins: 0,
      winnerId: null,
      gameIds: [],
    },
    {
      id: 'west_wc_1',
      round: 'WC',
      league: 'West',
      label: 'West Wild Card A',
      bestOf: 3,
      highSeedTeamId: westSeeds[2],
      lowSeedTeamId: westSeeds[5],
      highSeed: 3,
      lowSeed: 6,
      highWins: 0,
      lowWins: 0,
      winnerId: null,
      gameIds: [],
    },
    {
      id: 'west_wc_2',
      round: 'WC',
      league: 'West',
      label: 'West Wild Card B',
      bestOf: 3,
      highSeedTeamId: westSeeds[3],
      lowSeedTeamId: westSeeds[4],
      highSeed: 4,
      lowSeed: 5,
      highWins: 0,
      lowWins: 0,
      winnerId: null,
      gameIds: [],
    },
  ];

  [...eastSeeds, ...westSeeds].forEach((tid) => {
    const t = state.teams[tid];
    if (t) {
      t.rotationIndex = 0;
      t.roster.forEach((p) => {
        p.restDays = 5;
        if (p.role === 'SP' || p.role === 'RP' || p.role === 'CL') {
          p.bullpenStamina = 100;
          if (p.role === 'RP' || p.role === 'CL') p.stamina = 100;
          p.consecutiveDaysPitched = 0;
          p.lastPitchedDay = -99;
          p.lastOutingPitches = 0;
          p.recentPitches3d = 0;
          p.recentPitchLog = [];
        }
      });
      syncTeamBullpenOrder(t);
    }
  });

  state.postseason = {
    active: userQualified,
    round: 'WC',
    eastSeeds,
    westSeeds,
    series: wcSeries,
    championTeamId: null,
    userEliminated: !userQualified,
    userQualified,
  };

  if (!userQualified) {
    // Always finish the AI postseason bracket cleanly to crown a World Series Champion & Runner-Up before archiving!
    finishAiPostseasonBracket(state);
    state.phase = 'COMPLETED';
    archiveCompletedSeason(state, 'Missed Playoffs');
    processEndOfSeasonGMCareer(state);
    processEndOfSeasonStaffChanges(state);
    const champTeam = state.postseason?.championTeamId
      ? state.teams[state.postseason.championTeamId]
      : null;
    if (champTeam) {
      publishLeagueAlertToWire(state, {
        idPrefix: `champ_${state.year}`,
        dateStr: lastRegDate,
        headline: `PLB CHAMPIONS (${state.year}): ${champTeam.city} ${champTeam.mascot} Capture the Championship Series!`,
        subheadline: `${champTeam.code} (${champTeam.wins}-${champTeam.losses})${state.postseason?.postseasonMvpName ? ` · Series MVP: ${state.postseason.postseasonMvpName}` : ''}`,
        analystTake: `${champTeam.city} ${champTeam.mascot} emerged atop the 12-team October bracket to hoist the ${state.year} PLB Championship Trophy.`,
      });
    }
    state.lastSimSummary = `Regular season complete. ${userTeam.city} ${userTeam.mascot} (${userTeam.wins}-${userTeam.losses}) missed the postseason.${champTeam ? ` ${champTeam.city} ${champTeam.mascot} won the ${state.year} PLB Championship Series.` : ''}`;
    return {
      enteredPostseason: false,
      userQualified: false,
      wonDivision: false,
    };
  }

  state.phase = 'POSTSEASON';
  scheduleNextPostseasonDay(state);
  const eastTop = state.teams[eastSeeds[0]];
  const westTop = state.teams[westSeeds[0]];
  publishLeagueAlertToWire(state, {
    idPrefix: `playoffs_set_${state.year}`,
    dateStr: lastRegDate,
    headline: userDivLeader
      ? `POSTSEASON CLINCHED: ${userTeam.city} ${userTeam.mascot} Win ${userTeam.league} ${userTeam.division} & Enter October!`
      : `POSTSEASON BOUND: ${userTeam.city} ${userTeam.mascot} Punch Ticket to ${state.year} PLB Playoffs!`,
    subheadline: `Top Seeds: ${eastTop?.code ?? 'East #1'} (${eastTop?.wins ?? 0}-${eastTop?.losses ?? 0}) & ${westTop?.code ?? 'West #1'} (${westTop?.wins ?? 0}-${westTop?.losses ?? 0}) · 12-Club Bracket Set`,
    analystTake: `Regular-season play is complete across the PLB — ${userTeam.city} (${userTeam.wins}-${userTeam.losses}) opens October baseball in the Wild Card round.`,
  });
  state.lastSimSummary = userDivLeader
    ? `Division Champions! ${userTeam.city} ${userTeam.mascot} clinch a Postseason berth!`
    : `Playoff Bound! ${userTeam.city} ${userTeam.mascot} punch their October ticket!`;

  return {
    enteredPostseason: true,
    userQualified: true,
    wonDivision: userDivLeader,
  };
}

function scheduleNextPostseasonDay(state: SeasonState): void {
  const ps = state.postseason;
  if (!ps) return;
  const activeSeries = ps.series.filter(
    (s) => s.round === ps.round && !s.winnerId,
  );
  if (activeSeries.length === 0) return;

  const lastDay = state.calendarDays[state.calendarDays.length - 1];
  const [y, m, d] = lastDay.dateStr.split('-').map(Number);
  const nextDate = new Date(y, m - 1, d + 1);
  if (nextDate.getMonth() < 9) {
    nextDate.setMonth(9, 1);
  }
  const dateStr = formatIsoDate(nextDate);
  const newDayIndex = state.calendarDays.length;
  const gameIds: string[] = [];

  activeSeries.forEach((s) => {
    const gameNum = s.highWins + s.lowWins + 1;
    const highIsHome =
      s.bestOf === 3
        ? true
        : s.bestOf === 5
          ? gameNum === 1 || gameNum === 2 || gameNum === 5
          : gameNum === 1 || gameNum === 2 || gameNum === 6 || gameNum === 7;
    const homeTeamId = highIsHome ? s.highSeedTeamId : s.lowSeedTeamId;
    const awayTeamId = highIsHome ? s.lowSeedTeamId : s.highSeedTeamId;
    const gId = `ps_${s.id}_g${gameNum}`;
    state.games[gId] = {
      id: gId,
      dateStr,
      dayIndex: newDayIndex,
      awayTeamId,
      homeTeamId,
      played: false,
      awayScore: 0,
      homeScore: 0,
      innings: 9,
      highlights: ['POSTSEASON'],
      isPostseason: true,
      seriesId: s.id,
      seriesLabel: s.label,
      gameNumberInSeries: gameNum,
    };
    s.gameIds.push(gId);
    gameIds.push(gId);
  });

  state.calendarDays.push({
    dayIndex: newDayIndex,
    dateStr,
    month: nextDate.getMonth(),
    dayOfMonth: nextDate.getDate(),
    dayOfWeek: nextDate.getDay(),
    isOffDay: false,
    isPostseason: true,
    gameIds,
  });
  state.currentDayIndex = newDayIndex;
}

/**
 * Silently simulates all remaining unplayed postseason series/rounds to completion
 * so a World Series Champion and Runner-Up are ALWAYS crowned and archived even
 * when the user's club misses the playoffs or is eliminated early.
 */
function createNextPostseasonRoundSeries(state: SeasonState): boolean {
  const ps = state.postseason;
  if (!ps) return false;
  const currentSeries = ps.series.filter((s) => s.round === ps.round);
  if (!currentSeries.every((s) => s.winnerId !== null)) return false;

  if (ps.round === 'WC') {
    const eastWc1 = currentSeries.find(
      (s) => s.id === 'east_wc_1' || s.id === 'nl_wc_1',
    )!;
    const eastWc2 = currentSeries.find(
      (s) => s.id === 'east_wc_2' || s.id === 'nl_wc_2',
    )!;
    const westWc1 = currentSeries.find(
      (s) => s.id === 'west_wc_1' || s.id === 'al_wc_1',
    )!;
    const westWc2 = currentSeries.find(
      (s) => s.id === 'west_wc_2' || s.id === 'al_wc_2',
    )!;

    ps.round = 'DS';
    ps.series.push(
      {
        id: 'east_ds_1',
        round: 'DS',
        league: 'East',
        label: 'East Division Series A',
        bestOf: 5,
        highSeedTeamId: ps.eastSeeds[0],
        lowSeedTeamId: eastWc2.winnerId!,
        highSeed: 1,
        lowSeed:
          eastWc2.winnerId === eastWc2.highSeedTeamId
            ? eastWc2.highSeed
            : eastWc2.lowSeed,
        highWins: 0,
        lowWins: 0,
        winnerId: null,
        gameIds: [],
      },
      {
        id: 'east_ds_2',
        round: 'DS',
        league: 'East',
        label: 'East Division Series B',
        bestOf: 5,
        highSeedTeamId: ps.eastSeeds[1],
        lowSeedTeamId: eastWc1.winnerId!,
        highSeed: 2,
        lowSeed:
          eastWc1.winnerId === eastWc1.highSeedTeamId
            ? eastWc1.highSeed
            : eastWc1.lowSeed,
        highWins: 0,
        lowWins: 0,
        winnerId: null,
        gameIds: [],
      },
      {
        id: 'west_ds_1',
        round: 'DS',
        league: 'West',
        label: 'West Division Series A',
        bestOf: 5,
        highSeedTeamId: ps.westSeeds[0],
        lowSeedTeamId: westWc2.winnerId!,
        highSeed: 1,
        lowSeed:
          westWc2.winnerId === westWc2.highSeedTeamId
            ? westWc2.highSeed
            : westWc2.lowSeed,
        highWins: 0,
        lowWins: 0,
        winnerId: null,
        gameIds: [],
      },
      {
        id: 'west_ds_2',
        round: 'DS',
        league: 'West',
        label: 'West Division Series B',
        bestOf: 5,
        highSeedTeamId: ps.westSeeds[1],
        lowSeedTeamId: westWc1.winnerId!,
        highSeed: 2,
        lowSeed:
          westWc1.winnerId === westWc1.highSeedTeamId
            ? westWc1.highSeed
            : westWc1.lowSeed,
        highWins: 0,
        lowWins: 0,
        winnerId: null,
        gameIds: [],
      },
    );
    return true;
  }

  if (ps.round === 'DS') {
    const east1 = currentSeries.find(
      (s) => s.id === 'east_ds_1' || s.id === 'nl_ds_1',
    )!;
    const east2 = currentSeries.find(
      (s) => s.id === 'east_ds_2' || s.id === 'nl_ds_2',
    )!;
    const west1 = currentSeries.find(
      (s) => s.id === 'west_ds_1' || s.id === 'al_ds_1',
    )!;
    const west2 = currentSeries.find(
      (s) => s.id === 'west_ds_2' || s.id === 'al_ds_2',
    )!;

    ps.round = 'LCS';
    ps.series.push(
      {
        id: 'east_cs',
        round: 'LCS',
        league: 'East',
        label: 'East Championship Series',
        bestOf: 7,
        highSeedTeamId: east1.winnerId!,
        lowSeedTeamId: east2.winnerId!,
        highSeed:
          east1.winnerId === east1.highSeedTeamId
            ? east1.highSeed
            : east1.lowSeed,
        lowSeed:
          east2.winnerId === east2.highSeedTeamId
            ? east2.highSeed
            : east2.lowSeed,
        highWins: 0,
        lowWins: 0,
        winnerId: null,
        gameIds: [],
      },
      {
        id: 'west_cs',
        round: 'LCS',
        league: 'West',
        label: 'West Championship Series',
        bestOf: 7,
        highSeedTeamId: west1.winnerId!,
        lowSeedTeamId: west2.winnerId!,
        highSeed:
          west1.winnerId === west1.highSeedTeamId
            ? west1.highSeed
            : west1.lowSeed,
        lowSeed:
          west2.winnerId === west2.highSeedTeamId
            ? west2.highSeed
            : west2.lowSeed,
        highWins: 0,
        lowWins: 0,
        winnerId: null,
        gameIds: [],
      },
    );
    return true;
  }

  if (ps.round === 'LCS') {
    const eastcs = currentSeries.find(
      (s) => s.id === 'east_cs' || s.id === 'nl_cs',
    )!;
    const westcs = currentSeries.find(
      (s) => s.id === 'west_cs' || s.id === 'al_cs',
    )!;
    ps.round = 'CS';
    ps.series.push({
      id: 'champ_series',
      round: 'CS',
      league: 'PLB',
      label: 'Championship Series',
      bestOf: 7,
      highSeedTeamId: eastcs.winnerId!,
      lowSeedTeamId: westcs.winnerId!,
      highSeed: 1,
      lowSeed: 1,
      highWins: 0,
      lowWins: 0,
      winnerId: null,
      gameIds: [],
    });
    return true;
  }

  return false;
}

function computeChampionshipSeriesMvp(
  champTeamId: string,
  gamesWithBoxes: Array<{
    awayTeamId: string;
    homeTeamId: string;
    boxScore: BoxScore;
  }>,
): {playerId: string; name: string; statLine: string} | null {
  const batTotals = new Map<
    string,
    {
      name: string;
      ab: number;
      h: number;
      doubles: number;
      triples: number;
      hr: number;
      rbi: number;
      r: number;
      bb: number;
    }
  >();
  const pitchTotals = new Map<
    string,
    {
      name: string;
      outs: number;
      er: number;
      so: number;
      w: number;
      sv: number;
    }
  >();

  for (const item of gamesWithBoxes) {
    const isHome = item.homeTeamId === champTeamId;
    const isAway = item.awayTeamId === champTeamId;
    if (!isHome && !isAway) continue;
    const batLines = isHome
      ? item.boxScore.homeBatting
      : item.boxScore.awayBatting;
    const pitLines = isHome
      ? item.boxScore.homePitching
      : item.boxScore.awayPitching;

    for (const b of batLines) {
      const cur = batTotals.get(b.playerId) ?? {
        name: b.name,
        ab: 0,
        h: 0,
        doubles: 0,
        triples: 0,
        hr: 0,
        rbi: 0,
        r: 0,
        bb: 0,
      };
      cur.ab += b.ab;
      cur.h += b.h;
      cur.doubles += b.doubles;
      cur.triples += b.triples;
      cur.hr += b.hr;
      cur.rbi += b.rbi;
      cur.r += b.r;
      cur.bb += b.bb;
      batTotals.set(b.playerId, cur);
    }

    for (const p of pitLines) {
      const cur = pitchTotals.get(p.playerId) ?? {
        name: p.name,
        outs: 0,
        er: 0,
        so: 0,
        w: 0,
        sv: 0,
      };
      cur.outs += p.outs;
      cur.er += p.er;
      cur.so += p.so;
      if (p.decision === 'W') cur.w += 1;
      if (p.decision === 'SV') cur.sv += 1;
      pitchTotals.set(p.playerId, cur);
    }
  }

  let best: {playerId: string; name: string; statLine: string; score: number} | null =
    null;

  for (const [playerId, b] of batTotals.entries()) {
    const score =
      b.hr * 6.5 +
      b.triples * 3.5 +
      b.doubles * 2.2 +
      b.h * 1.9 +
      b.rbi * 2.4 +
      b.r * 1.3 +
      b.bb * 0.9;
    if (!best || score > best.score) {
      best = {
        playerId,
        name: b.name,
        score,
        statLine: `${formatAvg(b.h, b.ab)} AVG · ${b.hr} HR · ${b.rbi} RBI`,
      };
    }
  }

  for (const [playerId, p] of pitchTotals.entries()) {
    if (p.outs <= 0) continue;
    const score = p.outs * 0.85 + p.so * 1.2 - p.er * 3.2 + p.w * 6 + p.sv * 5;
    if (!best || score > best.score) {
      const eraStr = ((p.er * 27) / p.outs).toFixed(2);
      best = {
        playerId,
        name: p.name,
        score,
        statLine: `${formatIp(p.outs)} IP · ${eraStr} ERA · ${p.so} SO${p.w > 0 ? ` · ${p.w} W` : p.sv > 0 ? ` · ${p.sv} SV` : ''}`,
      };
    }
  }

  return best
    ? {playerId: best.playerId, name: best.name, statLine: best.statLine}
    : null;
}

function assignPostseasonMvpFromState(
  state: SeasonState,
  champTeamId: string | null,
  extraCsBoxes: Array<{
    awayTeamId: string;
    homeTeamId: string;
    boxScore: BoxScore;
  }> = [],
): void {
  const ps = state.postseason;
  if (!ps || !champTeamId) return;
  const csSeries = ps.series.find((s) => s.round === 'CS');
  const collected: Array<{
    awayTeamId: string;
    homeTeamId: string;
    boxScore: BoxScore;
  }> = [];
  if (csSeries) {
    for (const gId of csSeries.gameIds) {
      const g = state.games[gId];
      if (g?.boxScore) {
        collected.push({
          awayTeamId: g.awayTeamId,
          homeTeamId: g.homeTeamId,
          boxScore: g.boxScore,
        });
      }
    }
  }
  collected.push(...extraCsBoxes);
  const mvp = computeChampionshipSeriesMvp(champTeamId, collected);
  if (mvp) {
    ps.postseasonMvpPlayerId = mvp.playerId;
    ps.postseasonMvpName = mvp.name;
    ps.postseasonMvpStatLine = mvp.statLine;
  }
}

export function finishAiPostseasonBracket(state: SeasonState): void {
  const ps = state.postseason;
  if (!ps) return;

  let roundGuard = 0;
  while (!ps.championTeamId && roundGuard < 10) {
    roundGuard++;
    const currentSeries = ps.series.filter((s) => s.round === ps.round);
    const csBoxes: Array<{
      awayTeamId: string;
      homeTeamId: string;
      boxScore: BoxScore;
    }> = [];

    for (const s of currentSeries) {
      const needed = Math.ceil(s.bestOf / 2);
      let gameGuard = 0;
      while (!s.winnerId && gameGuard < s.bestOf + 2) {
        gameGuard++;
        const gameNum = s.highWins + s.lowWins + 1;
        const highIsHome =
          s.bestOf === 3
            ? true
            : s.bestOf === 5
              ? gameNum === 1 || gameNum === 2 || gameNum === 5
              : gameNum === 1 || gameNum === 2 || gameNum === 6 || gameNum === 7;
        const homeTeamId = highIsHome ? s.highSeedTeamId : s.lowSeedTeamId;
        const awayTeamId = highIsHome ? s.lowSeedTeamId : s.highSeedTeamId;
        const home = state.teams[homeTeamId];
        const away = state.teams[awayTeamId];
        if (!home || !away) break;

        advancePitcherRest(state.teams);
        const tempGame: ScheduledGame = {
          id: `ps_ai_${s.id}_g${gameNum}`,
          dateStr: `${state.year}-10-15`,
          dayIndex: state.calendarDays.length,
          awayTeamId,
          homeTeamId,
          played: false,
          awayScore: 0,
          homeScore: 0,
          innings: 9,
          highlights: ['POSTSEASON'],
          isPostseason: true,
          seriesId: s.id,
          seriesLabel: s.label,
          gameNumberInSeries: gameNum,
        };
        const box = simulateGame(tempGame, away, home, {
          userTeamId: state.userTeamId,
          assistOn: false,
          keepDetailedBoxScore: false,
          isPostseason: true,
        });
        if (ps.round === 'CS') {
          csBoxes.push({awayTeamId, homeTeamId, boxScore: box});
        }
        const winnerId =
          tempGame.homeScore > tempGame.awayScore ? homeTeamId : awayTeamId;
        if (winnerId === s.highSeedTeamId) s.highWins += 1;
        else s.lowWins += 1;
        if (s.highWins >= needed) s.winnerId = s.highSeedTeamId;
        else if (s.lowWins >= needed) s.winnerId = s.lowSeedTeamId;
        if (s.winnerId) {
          try {
            recordPlayoffSeriesResult(state, s);
          } catch {}
        }
      }
    }

    if (ps.round === 'CS') {
      const cs = currentSeries[0];
      ps.championTeamId = cs?.winnerId ?? null;
      if (ps.championTeamId && ps.championTeamId === state.userTeamId) {
        try {
          recordSeasonMilestone(state, 'CHAMPIONSHIP');
        } catch {}
      }
      assignPostseasonMvpFromState(state, ps.championTeamId, csBoxes);
      ps.active = false;
      break;
    }

    const advanced = createNextPostseasonRoundSeries(state);
    if (!advanced) break;
  }
}

function getEliminationFinishLabel(round: PostseasonRound): string {
  switch (round) {
    case 'WC':
      return 'Lost in Wild Card';
    case 'DS':
      return 'Lost in Division Series';
    case 'LCS':
      return 'Lost in League Championship Series';
    case 'CS':
      return 'World Series Runner-Up';
  }
}

function advancePostseasonRoundIfReady(state: SeasonState): {
  roundAdvanced: boolean;
  userEliminated: boolean;
  userChampion: boolean;
  seriesWonByUser: boolean;
} {
  const ps = state.postseason;
  if (!ps) {
    return {
      roundAdvanced: false,
      userEliminated: false,
      userChampion: false,
      seriesWonByUser: false,
    };
  }

  const currentSeries = ps.series.filter((s) => s.round === ps.round);
  const allDone = currentSeries.every((s) => s.winnerId !== null);
  if (!allDone) {
    scheduleNextPostseasonDay(state);
    return {
      roundAdvanced: false,
      userEliminated: false,
      userChampion: false,
      seriesWonByUser: false,
    };
  }

  const userSeries = currentSeries.find(
    (s) =>
      s.highSeedTeamId === state.userTeamId ||
      s.lowSeedTeamId === state.userTeamId,
  );
  let seriesWonByUser = false;
  if (userSeries) {
    const oppTeamId =
      userSeries.highSeedTeamId === state.userTeamId
        ? userSeries.lowSeedTeamId
        : userSeries.highSeedTeamId;
    const oppCode = state.teams[oppTeamId]?.code ?? 'Rival';

    if (userSeries.winnerId !== state.userTeamId) {
      const elimRound = ps.round;
      const finishLabel = getEliminationFinishLabel(elimRound);
      recordPostseasonSeriesPerception(state, elimRound, false, oppCode);
      ps.userEliminated = true;
      if (elimRound === 'CS') {
        ps.championTeamId = userSeries.winnerId;
        assignPostseasonMvpFromState(state, ps.championTeamId);
      } else {
        // Complete remaining AI rounds to crown Champion & Runner-Up cleanly
        finishAiPostseasonBracket(state);
      }
      ps.active = false;
      state.phase = 'COMPLETED';
      archiveCompletedSeason(state, finishLabel);
      processEndOfSeasonGMCareer(state);
      processEndOfSeasonStaffChanges(state);
      const winner = state.teams[userSeries.winnerId!];
      state.lastSimSummary = `Season ended in the ${userSeries.label} against ${winner.city} ${winner.mascot}.`;
      return {
        roundAdvanced: false,
        userEliminated: true,
        userChampion: false,
        seriesWonByUser: false,
      };
    } else {
      seriesWonByUser = true;
      recordPostseasonSeriesPerception(state, ps.round, true, oppCode);
      state.ledgerScore += getConfig('playoffSeriesBonus');
    }
  }

  if (ps.round === 'WC' || ps.round === 'DS' || ps.round === 'LCS') {
    const completedRoundName = getRoundDisplayName(ps.round);
    const advanced = createNextPostseasonRoundSeries(state);
    if (advanced) {
      scheduleNextPostseasonDay(state);
      const nextRoundName = getRoundDisplayName(ps.round);
      const uClub = state.teams[state.userTeamId];
      publishLeagueAlertToWire(state, {
        idPrefix: `ps_adv_${ps.round}_${state.year}`,
        dateStr:
          state.calendarDays[state.currentDayIndex]?.dateStr ??
          `${state.year}-10-10`,
        headline: seriesWonByUser && uClub
          ? `POSTSEASON ADVANCE: ${uClub.city} ${uClub.mascot} Move On to the ${nextRoundName}!`
          : `POSTSEASON UPDATE: ${completedRoundName} Complete — ${nextRoundName} Set`,
        subheadline: `${state.year} PLB Postseason · ${nextRoundName} begins next`,
        analystTake: seriesWonByUser && uClub
          ? `${uClub.city} kept its October dream alive by advancing out of the ${completedRoundName}.`
          : `All ${completedRoundName} matchups are in the books as October action intensifies.`,
      });
      return {
        roundAdvanced: true,
        userEliminated: false,
        userChampion: false,
        seriesWonByUser,
      };
    }
  }

  const cs = currentSeries[0];
  ps.championTeamId = cs.winnerId;
  assignPostseasonMvpFromState(state, ps.championTeamId);
  ps.active = false;
  state.phase = 'COMPLETED';
  const userWonTitle = cs.winnerId === state.userTeamId;
  archiveCompletedSeason(
    state,
    userWonTitle ? 'World Series Champion' : 'World Series Runner-Up',
  );
  processEndOfSeasonGMCareer(state);
  processEndOfSeasonStaffChanges(state);
  const champClub = ps.championTeamId ? state.teams[ps.championTeamId] : null;
  if (champClub) {
    publishLeagueAlertToWire(state, {
      idPrefix: `champ_${state.year}`,
      dateStr:
        state.calendarDays[state.currentDayIndex]?.dateStr ??
        `${state.year}-10-25`,
      headline: `PLB CHAMPIONS (${state.year}): ${champClub.city} ${champClub.mascot} Win the Championship Series!`,
      subheadline: `${champClub.code} (${champClub.wins}-${champClub.losses})${ps.postseasonMvpName ? ` · Series MVP: ${ps.postseasonMvpName}` : ''}`,
      analystTake: `${champClub.city} ${champClub.mascot} capped an unforgettable October run by capturing the ${state.year} PLB Championship.`,
    });
  }
  if (userWonTitle) {
    try {
      recordSeasonMilestone(state, 'CHAMPIONSHIP');
    } catch {}
    state.ledgerScore += getConfig('championshipBonus');
    const champ = state.teams[state.userTeamId];
    state.lastSimSummary = `PLB CHAMPIONS! ${champ.city} ${champ.mascot} win the ${state.year} Championship Series!`;
  }
  return {
    roundAdvanced: false,
    userEliminated: !userWonTitle,
    userChampion: userWonTitle,
    seriesWonByUser: userWonTitle,
  };
}

export interface SimStepResult {
  simulatedDayIndex: number;
  userGame: ScheduledGame | null;
  userWon: boolean | null;
  enteredPostseason: boolean;
  roundAdvanced: boolean;
  seriesWonByUser: boolean;
  userEliminated: boolean;
  userChampion: boolean;
  reachedProspectRelease?: boolean;
  scoutingReadyAlert?: boolean;
  reachedDraft?: boolean;
  draftAutoCompleted?: boolean;
  reachedAllStar?: boolean;
  allStarSimulated?: boolean;
  triggeredDilemma?: DilemmaEvent | null;
  triggeredIncomingOfferId?: string | null;
  triggeredInterviewId?: string | null;
}

export function simulateActiveDay(
  state: SeasonState,
  assistOn: boolean,
  keepAllBoxScores = true,
  preserveSummary = false,
): SimStepResult {
  const result: SimStepResult = {
    simulatedDayIndex: state.currentDayIndex,
    userGame: null,
    userWon: null,
    enteredPostseason: false,
    roundAdvanced: false,
    seriesWonByUser: false,
    userEliminated: false,
    userChampion: false,
  };

  if (state.phase === 'COMPLETED' || state.phase === 'OFFSEASON') return result;
  const day = state.calendarDays[state.currentDayIndex];
  if (!day) return result;

  const ptsPerWin = getConfig('pointsPerWin');
  const startedBatterIds = new Set<string>();
  const subBatterIds = new Set<string>();
  const playedTeamIds = new Set<string>();
  const completedDayGames: CompletedDayGameSnapshot[] = [];

  if (
    state.phase === 'REGULAR' &&
    !day.isOffDay &&
    !day.isDraftDay &&
    !day.isAllStarDay
  ) {
    const unplayedTeamIds = new Set<string>();
    const opposingStarterByTeamId: Record<string, Pick<Player, 'throws'> | null> =
      {};
    for (const gId of day.gameIds) {
      const g = state.games[gId];
      if (!g) continue;
      playedTeamIds.add(g.awayTeamId);
      playedTeamIds.add(g.homeTeamId);
      if (!g.played) {
        unplayedTeamIds.add(g.awayTeamId);
        unplayedTeamIds.add(g.homeTeamId);
        const awayTeamObj = state.teams[g.awayTeamId];
        const homeTeamObj = state.teams[g.homeTeamId];
        if (awayTeamObj && homeTeamObj) {
          opposingStarterByTeamId[g.awayTeamId] = peekNextStarter(homeTeamObj);
          opposingStarterByTeamId[g.homeTeamId] = peekNextStarter(awayTeamObj);
        }
      } else if (g.boxScore) {
        // Account for any live Game Day matchup already completed on this date
        completedDayGames.push({game: g, boxScore: g.boxScore});
        g.boxScore.awayBatting.slice(0, 9).forEach((b) => startedBatterIds.add(b.playerId));
        g.boxScore.awayBatting.slice(9).forEach((b) => subBatterIds.add(b.playerId));
        g.boxScore.homeBatting.slice(0, 9).forEach((b) => startedBatterIds.add(b.playerId));
        g.boxScore.homeBatting.slice(9).forEach((b) => subBatterIds.add(b.playerId));
      }
    }
    // Pre-game CPU bench rotation & <70% starter fatigue management (CPU clubs ONLY!)
    runPreGameCpuManagers(state, unplayedTeamIds, opposingStarterByTeamId);
  }

  if (day.isDraftDay) {
    if (state.draft?.status === 'UPCOMING') {
      activateDraftIfReady(state);
    }
    if (state.draft?.status === 'ACTIVE') {
      autoSimRemainingDraft(state);
      publishDraftRecapToWireIfNeeded(state);
      result.draftAutoCompleted = true;
    }
  } else if (day.isAllStarDay) {
    if (!state.allStar?.rostersSelected) {
      selectAllStarRosters(state);
    }
    if (!state.allStar?.played) {
      simulateAllStarGameNow(state, assistOn);
      result.allStarSimulated = true;
    }
  } else if (day.isOffDay) {
    if (day.isAllStarBreak && !state.allStar?.rostersSelected) {
      selectAllStarRosters(state);
      result.reachedAllStar = true;
      if (!preserveSummary) {
        state.lastSimSummary = `${formatDateReadable(day.dateStr)} — All-Star Break! Official East & West All-Star rosters announced.`;
      }
    } else if (!preserveSummary) {
      state.lastSimSummary = day.isAllStarBreak
        ? `${formatDateReadable(day.dateStr)} — All-Star Break travel & recovery day.`
        : `${formatDateReadable(day.dateStr)} — League travel & rest day.`;
    }
  } else {
    for (const gId of day.gameIds) {
      const game = state.games[gId];
      if (!game || game.played) continue;
      const away = state.teams[game.awayTeamId];
      const home = state.teams[game.homeTeamId];
      const isUserGame =
        game.awayTeamId === state.userTeamId ||
        game.homeTeamId === state.userTeamId;

      const preAwayStarterIds = new Set(
        getTeamLineup(away, peekNextStarter(home)).map((p) => p.id),
      );
      const preHomeStarterIds = new Set(
        getTeamLineup(home, peekNextStarter(away)).map((p) => p.id),
      );
      preAwayStarterIds.forEach((id) => startedBatterIds.add(id));
      preHomeStarterIds.forEach((id) => startedBatterIds.add(id));

      const box = simulateGame(game, away, home, {
        userTeamId: state.userTeamId,
        assistOn,
        keepDetailedBoxScore:
          keepAllBoxScores || isUserGame || Boolean(game.isPostseason),
        isPostseason: Boolean(game.isPostseason),
        userTeamMorale: state.pulse?.teamMorale ?? 65,
      });

      if (!game.isPostseason && !game.isAllStar && state.phase === 'REGULAR') {
        completedDayGames.push({game, boxScore: box});
        try {
          recordGameStreaks(home, away, box, {
            isRegularSeason: true,
            dayIndex: game.dayIndex,
            seasonYear: state.year,
          });
        } catch {}
      }

      // Elevated per-outing overuse injury check for relievers who pitched while Tired/Gassed
      if (!game.isPostseason && !game.isAllStar && state.phase === 'REGULAR') {
        const checkRelieverOveruse = (club: Team, pLines: BoxScorePitcherLine[]) => {
          pLines.slice(1).forEach((pl) => {
            const pObj = club.roster.find((x) => x.id === pl.playerId);
            if (!pObj) return;
            const postStam = getRelieverStamina(pObj);
            const consec = pObj.consecutiveDaysPitched ?? 1;
            if (postStam < 45 || consec >= 2) {
              maybeRollRelieverOveruseInjury(
                state,
                club,
                pObj,
                Math.min(64, postStam + 18),
                consec,
                day.dateStr,
              );
            }
          });
        };
        checkRelieverOveruse(away, box.awayPitching);
        checkRelieverOveruse(home, box.homePitching);
      }

      for (const b of box.awayBatting) {
        if (!preAwayStarterIds.has(b.playerId)) subBatterIds.add(b.playerId);
      }
      for (const b of box.homeBatting) {
        if (!preHomeStarterIds.has(b.playerId)) subBatterIds.add(b.playerId);
      }

      if (!game.isPostseason && !game.isAllStar) {
        const userPitchLines =
          game.homeTeamId === state.userTeamId
            ? box.homePitching
            : game.awayTeamId === state.userTeamId
              ? box.awayPitching
              : [];
        const maxPitches = userPitchLines.reduce(
          (m, pl) => Math.max(m, pl.pitchesThrown ?? 0),
          0,
        );
        processRegularSeasonGameFinancials(state, game, maxPitches);
      }

      if (isUserGame && !game.isAllStar) {
        try {
          const userIsHome = game.homeTeamId === state.userTeamId;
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
          const userWonForTasks = userIsHome
            ? game.homeScore > game.awayScore
            : game.awayScore > game.homeScore;
          recordGameForTasks(state, {
            won: userWonForTasks,
            homeRuns,
            strikeouts,
            isRegularSeason: !game.isPostseason,
          });
        } catch {}
      }

      if (isUserGame) {
        result.userGame = game;
        const userIsHome = game.homeTeamId === state.userTeamId;
        const userWon = userIsHome
          ? game.homeScore > game.awayScore
          : game.awayScore > game.homeScore;
        result.userWon = userWon;

        if (userWon) {
          state.ledgerScore += ptsPerWin;
          if (game.highlights.includes('SHUTOUT')) state.ledgerScore += 40;
          if (game.highlights.includes('WALK-OFF')) state.ledgerScore += 35;
        }
        if (!preserveSummary) {
          const userClub = state.teams[state.userTeamId];
          const oppClub = userIsHome ? away : home;
          const uScore = userIsHome ? game.homeScore : game.awayScore;
          const oScore = userIsHome ? game.awayScore : game.homeScore;
          state.lastSimSummary = `${formatDateReadable(day.dateStr)}: ${userClub.code} ${userWon ? 'defeated' : 'fell to'} ${oppClub.code} ${uScore}-${oScore}${game.innings > 9 ? ` (${game.innings} inn)` : ''}.`;
        }
      }

      if (game.isPostseason && state.postseason && game.seriesId) {
        const series = state.postseason.series.find(
          (s) => s.id === game.seriesId,
        );
        if (series && !series.winnerId) {
          const winnerId =
            game.homeScore > game.awayScore
              ? game.homeTeamId
              : game.awayTeamId;
          if (winnerId === series.highSeedTeamId) series.highWins += 1;
          else series.lowWins += 1;

          const needed = Math.ceil(series.bestOf / 2);
          if (series.highWins >= needed)
            series.winnerId = series.highSeedTeamId;
          else if (series.lowWins >= needed)
            series.winnerId = series.lowSeedTeamId;
          if (series.winnerId) {
            try {
              recordPlayoffSeriesResult(state, series);
            } catch {}
            if (series.round === 'CS' && series.winnerId === state.userTeamId) {
              try {
                recordSeasonMilestone(state, 'CHAMPIONSHIP');
              } catch {}
            }
          }
        }
      }
    }
  }

  // Post-day pitcher off-day recovery: ONLY pitchers who did NOT pitch on day.dayIndex recover!
  // Pitchers who pitched today retain their full drained stamina into tomorrow (zero overnight reset).
  if (day.isAllStarDay || (day.isAllStarBreak && day.isOffDay)) {
    // Day 90 All-Star Break resets all pitchers (both SP and RP/CL) cleanly back to 100% Fresh!
    resetAllBullpenStamina(state.teams);
  } else {
    recoverRelieversAfterDay(state.teams, day.dayIndex);
  }

  // Deduct daily prorated payroll & facility upkeep, run Medical Trainer injury/recovery ticks,
  // Hitting/Pitching Coach MLB dev ticks, draft prospect scouting ticks, and Minor League games
  if (state.phase === 'REGULAR') {
    applyDailyHitterStaminaUpdate(
      state,
      startedBatterIds,
      subBatterIds,
      Boolean(day.isOffDay || day.isDraftDay || day.isAllStarDay),
    );
    processDailyLeagueOperatingCosts(state, day.dateStr);
    if (playedTeamIds.has(state.userTeamId)) {
      evaluatePeriodicWLPerception(state);
    }
    processWeeklyPlayerFanSentiment(state);
    processPeriodicStaffFanSentiment(state, Boolean(result.userGame));
    processDailyInjuriesAndRecovery(state, day.dateStr);
    const scoutingTick = advanceDailyProspectScouting(state, day.dateStr);
    if (scoutingTick.completedCount > 0 && scoutingTick.queueNowEmpty) {
      result.scoutingReadyAlert = true;
    }
    if (!day.isAllStarBreak) {
      processDailyMlbDevelopmentTicks(state);
      simulateDailyMinorLeagueGames(state);
    }
    // Evaluate 7-day Weekly Player Development Summary Report (Pros & Minors; respects coach vacancies & suppresses empty weeks)
    const weeklyDevRes = evaluateWeeklyPlayerDevelopment(state, day);
    if (weeklyDevRes.changedTeamIds.length > 0) {
      for (const changedTid of weeklyDevRes.changedTeamIds) {
        const changedTeam = state.teams[changedTid];
        if (changedTeam) recalcTeamRatings(changedTeam);
      }
    }
    // Evaluate Weekly (every 7 days) & Monthly (end of Apr–Sep) PLB East & West League Awards
    evaluateLeagueAwards(state, day);
    // Evaluate filled coaching staff insights & suggestions (Manager, Hitting, Pitching, Medical; silent if Vacant)
    processDailyStaffInsights(state, day.dateStr);
    // Run CPU Manager post-day engine: immediate injury call-ups, healthy-return option demotions,
    // top-prospect call-ups, and 10-14 game merit lineup audits (STRICTLY 29 CPU clubs only!)
    runPostDayCpuManagers(state, day.dateStr, playedTeamIds);
    if (!day.isOffDay && !day.isDraftDay && !day.isAllStarDay) {
      const brokenRecords = evaluateAndUpdateLeagueRecords(state, false);
      for (const recMsg of brokenRecords) {
        publishLeagueAlertToWire(state, {
          idPrefix: 'new_record',
          dateStr: day.dateStr,
          headline: recMsg,
          subheadline: `${state.year} PLB Record Book Updated`,
          analystTake:
            'History made across the PLB — inspect the updated Single-Season and All-Time Career marks in History → Records.',
        });
      }
      // Rare curated high-impact standout PLB game moment (strictly throttled 5-8d) & career milestones
      evaluateDailyStandoutGameMoment(state, completedDayGames, day.dateStr);
      evaluateDailyCareerMilestonesToWire(state, day.dateStr);
    }
  }

  // Prune old non-user box scores beyond 14 days to keep memory & localStorage lean
  const pruneBefore = state.currentDayIndex - 14;
  if (pruneBefore >= 0 && state.phase === 'REGULAR') {
    const oldDay = state.calendarDays[pruneBefore];
    if (oldDay) {
      for (const gId of oldDay.gameIds) {
        const g = state.games[gId];
        if (
          g &&
          g.boxScore &&
          g.awayTeamId !== state.userTeamId &&
          g.homeTeamId !== state.userTeamId &&
          !g.isPostseason
        ) {
          delete g.boxScore;
        }
      }
    }
  }

  if (state.phase === 'REGULAR') {
    // Note: autoSimRemainingDraft may have already stepped past isDraftDay
    if (
      !result.draftAutoCompleted &&
      state.currentDayIndex + 1 < state.calendarDays.length
    ) {
      state.currentDayIndex += 1;
      const nextDay = state.calendarDays[state.currentDayIndex];
      const releaseIdx =
        state.draft?.prospectsReleaseDayIndex ??
        DRAFT_PROSPECTS_RELEASE_DAY_INDEX;
      if (
        state.draft &&
        !state.draft.prospectsPopulated &&
        state.currentDayIndex >= releaseIdx
      ) {
        const released = populateDraftProspectsIfReady(state, true);
        if (released) {
          result.reachedProspectRelease = true;
          result.scoutingReadyAlert = true;
          if (!preserveSummary) {
            state.lastSimSummary =
              'Draft prospect class is now open (Day 40)! Select SCOUT on prospects in the Draft tab ahead of Day 110.';
          }
        }
      }
      if (result.scoutingReadyAlert && !getPendingScoutingReadyAlert(state)) {
        result.scoutingReadyAlert = false;
      }
      if (nextDay?.isDraftDay && state.draft?.status === 'UPCOMING') {
        activateDraftIfReady(state);
        result.reachedDraft = true;
        result.scoutingReadyAlert = false;
        state.lastSimSummary = `Draft Day has arrived! 4-Round First-Year Player Draft is LIVE — open the Draft Room to make your selections.`;
      }
      if (nextDay?.isAllStarBreak && !state.allStar?.rostersSelected) {
        selectAllStarRosters(state);
        result.reachedAllStar = true;
      }
      if (
        !result.reachedDraft &&
        !result.reachedAllStar &&
        !result.reachedProspectRelease &&
        !result.scoutingReadyAlert &&
        !result.allStarSimulated
      ) {
        const triggered = evaluateDailyDilemmaTrigger(
          state,
          Boolean(result.userGame),
        );
        if (triggered) {
          result.triggeredDilemma = triggered;
        }
      }
      const canTriggerWireUrgent =
        !result.reachedDraft &&
        !result.reachedAllStar &&
        !result.reachedProspectRelease &&
        !result.scoutingReadyAlert &&
        !result.allStarSimulated &&
        !result.triggeredDilemma &&
        !state.dilemmaState?.activeDilemma;
      const wireRes = processDailyLeagueWireEvents(state, {
        userPlayedGameToday: Boolean(result.userGame),
        canTriggerUrgentModal: canTriggerWireUrgent,
        dayIndex: result.simulatedDayIndex,
      });
      if (wireRes.urgentOfferId) {
        result.triggeredIncomingOfferId = wireRes.urgentOfferId;
      }
      if (wireRes.urgentInterviewId) {
        result.triggeredInterviewId = wireRes.urgentInterviewId;
      }
    } else if (
      !result.draftAutoCompleted &&
      state.currentDayIndex + 1 >= state.calendarDays.length
    ) {
      processDailyLeagueWireEvents(state, {
        userPlayedGameToday: false,
        canTriggerUrgentModal: false,
        dayIndex: result.simulatedDayIndex,
      });
      const psInit = initPostseason(state);
      result.enteredPostseason = psInit.enteredPostseason;
      result.userEliminated = !psInit.userQualified;
    }
  } else if (state.phase === 'POSTSEASON') {
    processDailyLeagueWireEvents(state, {
      userPlayedGameToday: Boolean(result.userGame),
      canTriggerUrgentModal: false,
      dayIndex: result.simulatedDayIndex,
    });
    const psAdv = advancePostseasonRoundIfReady(state);
    result.roundAdvanced = psAdv.roundAdvanced;
    result.userEliminated = psAdv.userEliminated;
    result.userChampion = psAdv.userChampion;
    result.seriesWonByUser = psAdv.seriesWonByUser;
  }

  return result;
}

export function getSeasonLevel(state: SeasonState): number {
  if (state.phase === 'REGULAR' || state.phase === 'OFFSEASON' || !state.postseason) return 1;
  switch (state.postseason.round) {
    case 'WC':
      return 2;
    case 'DS':
      return 3;
    case 'LCS':
      return 4;
    case 'CS':
      return 5;
    default:
      return 1;
  }
}

export function getRoundDisplayName(round: PostseasonRound): string {
  switch (round) {
    case 'WC':
      return 'Wild Card Series';
    case 'DS':
      return 'Division Series';
    case 'LCS':
      return 'League Championship';
    case 'CS':
      return 'Championship Series';
  }
}

// ============================================================================
// LEAGUE LEADERS AGGREGATOR (TOP 15 WITH DYNAMIC QUALIFIERS)
// ============================================================================

export interface LeaderEntry {
  player: Player;
  team: Team;
  displayValue: string;
  numericValue: number;
  ps?: ComputedPitcherStats;
}

export type BattingLeaderKey =
  | 'AVG'
  | 'OBP'
  | 'SLG'
  | 'OPS'
  | 'wOBA'
  | 'WAR'
  | 'RC'
  | 'HR'
  | 'RBI'
  | 'R'
  | 'H'
  | '1B'
  | '2B'
  | '3B'
  | 'TB'
  | 'BB'
  | 'K'
  | 'SB'
  | 'SBA'
  | 'PA'
  | 'AB'
  | 'E';
export type PitchingLeaderKey =
  | 'ERA'
  | 'FIP'
  | 'WHIP'
  | 'BAA'
  | 'WAR'
  | 'W'
  | 'L'
  | 'G'
  | 'GS'
  | 'CG'
  | 'SHO'
  | 'ER'
  | 'SO'
  | 'K/9'
  | 'BB/9'
  | 'IP'
  | 'QS'
  | 'SV'
  | 'BS'
  | 'H'
  | 'BB';

export function computeLeagueLeaders(
  teams: Record<string, Team>,
  leagueFilter: 'ALL' | LeagueId,
  limit = 15,
  battingSortDir: 'desc' | 'asc' = 'desc',
  pitchingSortOverride?: {key: PitchingLeaderKey; dir: 'desc' | 'asc'},
): {
  batting: Record<BattingLeaderKey, LeaderEntry[]>;
  pitching: Record<PitchingLeaderKey, LeaderEntry[]>;
  qualifiers: {
    minPa: number;
    minOuts: number;
    minSba: number;
    maxGames: number;
  };
} {
  const filteredTeams = Object.values(teams).filter(
    (t) => leagueFilter === 'ALL' || t.league === leagueFilter,
  );
  const maxGames = Math.max(
    0,
    ...filteredTeams.map((t) => t.wins + t.losses),
  );
  // Scales smoothly from Day 1 (min 1 PA / 3 outs) up to proper PLB-style qualifiers (~2.8 PA/G, ~0.85 IP/G)
  const minPa =
    maxGames === 0
      ? 1
      : maxGames <= 5
        ? Math.max(1, maxGames * 2)
        : Math.floor(maxGames * 2.8);
  const minOuts =
    maxGames === 0
      ? 3
      : maxGames <= 5
        ? Math.max(3, maxGames * 2)
        : Math.floor(maxGames * 2.5);
  const minSba =
    maxGames === 0
      ? 1
      : maxGames <= 15
        ? 2
        : Math.min(12, Math.max(3, Math.floor(maxGames * 0.08)));

  const lgWoba = computeLeagueHitterWoba(teams);
  const lgEra = computeLeaguePitcherEra(teams);
  const hitters: Array<{
    player: Player;
    team: Team;
    hs: ReturnType<typeof computeHitterStats>;
  }> = [];
  const pitchers: Array<{
    player: Player;
    team: Team;
    ps: ReturnType<typeof computePitcherStats>;
  }> = [];

  for (const team of filteredTeams) {
    for (const player of team.roster) {
      const parkRunFactor = getPlayerParkRunFactor(player, teams);
      if (player.role === 'STARTER' || player.role === 'BENCH') {
        hitters.push({
          player,
          team,
          hs: computeHitterStats(player.batting, {
            defenseRating: player.defense,
            position: player.position,
            lgWoba,
            parkRunFactor,
          }),
        });
      } else {
        pitchers.push({
          player,
          team,
          ps: computePitcherStats(player.pitching, {
            role: player.role,
            lgEra,
            parkRunFactor,
          }),
        });
      }
    }
  }

  const topNHit = (
    scoreFn: (x: (typeof hitters)[number]) => number,
    formatFn: (x: (typeof hitters)[number]) => string,
    filterFn?: (x: (typeof hitters)[number]) => boolean,
    fallbackFilterFn?: (x: (typeof hitters)[number]) => boolean,
    tieBreakFn?: (x: (typeof hitters)[number]) => number,
  ): LeaderEntry[] => {
    let eligible = filterFn ? hitters.filter(filterFn) : hitters;
    if (eligible.length < 5 && fallbackFilterFn) {
      eligible = hitters.filter(fallbackFilterFn);
    }
    return eligible
      .map((item) => ({
        player: item.player,
        team: item.team,
        numericValue: scoreFn(item),
        displayValue: formatFn(item),
        tieVal: tieBreakFn ? tieBreakFn(item) : item.hs.pa,
      }))
      .sort((a, b) => {
        if (Math.abs(b.numericValue - a.numericValue) > 0.00001) {
          return battingSortDir === 'asc'
            ? a.numericValue - b.numericValue
            : b.numericValue - a.numericValue;
        }
        return b.tieVal - a.tieVal;
      })
      .slice(0, limit)
      .map(({player, team, numericValue, displayValue}) => ({
        player,
        team,
        numericValue,
        displayValue,
      }));
  };

  const topNPitch = (
    statKey: PitchingLeaderKey,
    scoreFn: (x: (typeof pitchers)[number]) => number,
    formatFn: (x: (typeof pitchers)[number]) => string,
    defaultAscending = false,
    filterFn?: (x: (typeof pitchers)[number]) => boolean,
    fallbackFilterFn?: (x: (typeof pitchers)[number]) => boolean,
    tieBreakFn?: (x: (typeof pitchers)[number]) => number,
  ): LeaderEntry[] => {
    const ascending =
      pitchingSortOverride && pitchingSortOverride.key === statKey
        ? pitchingSortOverride.dir === 'asc'
        : defaultAscending;
    let eligible = filterFn ? pitchers.filter(filterFn) : pitchers;
    if (eligible.length < 5 && fallbackFilterFn) {
      eligible = pitchers.filter(fallbackFilterFn);
    }
    return eligible
      .map((item) => ({
        player: item.player,
        team: item.team,
        ps: item.ps,
        numericValue: scoreFn(item),
        displayValue: formatFn(item),
        tieVal: tieBreakFn ? tieBreakFn(item) : item.ps.outs,
      }))
      .sort((a, b) => {
        if (Math.abs(a.numericValue - b.numericValue) > 0.00001) {
          return ascending
            ? a.numericValue - b.numericValue
            : b.numericValue - a.numericValue;
        }
        return b.tieVal - a.tieVal;
      })
      .slice(0, limit)
      .map(({player, team, ps, numericValue, displayValue}) => ({
        player,
        team,
        ps,
        numericValue,
        displayValue,
      }));
  };

  const hasRateQual = (x: (typeof hitters)[number]) =>
    x.hs.pa >= minPa && x.hs.ab > 0;
  const hasAnyAb = (x: (typeof hitters)[number]) => x.hs.ab > 0;
  const hasAnyPaOrG = (x: (typeof hitters)[number]) =>
    x.hs.pa > 0 || x.hs.g > 0;

  return {
    qualifiers: {minPa, minOuts, minSba, maxGames},
    batting: {
      AVG: topNHit(
        (x) => x.hs.avg,
        (x) => formatRate(x.hs.avg),
        hasRateQual,
        hasAnyAb,
      ),
      OBP: topNHit(
        (x) => x.hs.obp,
        (x) => formatRate(x.hs.obp),
        hasRateQual,
        hasAnyAb,
      ),
      SLG: topNHit(
        (x) => x.hs.slg,
        (x) => formatRate(x.hs.slg),
        hasRateQual,
        hasAnyAb,
      ),
      OPS: topNHit(
        (x) => x.hs.ops,
        (x) => formatRate(x.hs.ops),
        hasRateQual,
        hasAnyAb,
      ),
      wOBA: topNHit(
        (x) => x.hs.woba,
        (x) => formatRate(x.hs.woba),
        hasRateQual,
        hasAnyAb,
      ),
      WAR: topNHit(
        (x) => x.hs.war,
        (x) => formatWAR(x.hs.war),
        hasAnyPaOrG,
      ),
      RC: topNHit(
        (x) => x.hs.rc,
        (x) => formatRC(x.hs.rc),
        hasAnyPaOrG,
      ),
      HR: topNHit(
        (x) => x.hs.hr,
        (x) => String(x.hs.hr),
        hasAnyPaOrG,
      ),
      RBI: topNHit(
        (x) => x.hs.rbi,
        (x) => String(x.hs.rbi),
        hasAnyPaOrG,
      ),
      R: topNHit(
        (x) => x.hs.r,
        (x) => String(x.hs.r),
        hasAnyPaOrG,
      ),
      H: topNHit(
        (x) => x.hs.h,
        (x) => String(x.hs.h),
        hasAnyPaOrG,
      ),
      '1B': topNHit(
        (x) => x.hs.singles,
        (x) => String(x.hs.singles),
        hasAnyPaOrG,
      ),
      '2B': topNHit(
        (x) => x.hs.doubles,
        (x) => String(x.hs.doubles),
        hasAnyPaOrG,
      ),
      '3B': topNHit(
        (x) => x.hs.triples,
        (x) => String(x.hs.triples),
        hasAnyPaOrG,
      ),
      TB: topNHit(
        (x) => x.hs.tb,
        (x) => String(x.hs.tb),
        hasAnyPaOrG,
      ),
      BB: topNHit(
        (x) => x.hs.bb,
        (x) => String(x.hs.bb),
        hasAnyPaOrG,
      ),
      K: topNHit(
        (x) => x.hs.so,
        (x) => String(x.hs.so),
        hasAnyPaOrG,
      ),
      SB: topNHit(
        (x) => x.hs.sb,
        (x) => String(x.hs.sb),
        hasAnyPaOrG,
      ),
      SBA: topNHit(
        (x) => x.hs.sba,
        (x) => String(x.hs.sba),
        hasAnyPaOrG,
      ),
      PA: topNHit(
        (x) => x.hs.pa,
        (x) => String(x.hs.pa),
        hasAnyPaOrG,
      ),
      AB: topNHit(
        (x) => x.hs.ab,
        (x) => String(x.hs.ab),
        hasAnyPaOrG,
      ),
      E: topNHit(
        (x) => x.hs.errors,
        (x) => String(x.hs.errors),
        (x) => x.hs.errors > 0 || x.hs.pa > 0 || x.hs.g > 0,
      ),
    },
    pitching: {
      ERA: topNPitch(
        'ERA',
        (x) => x.ps.era,
        (x) => formatERA(x.ps.era, x.ps.outs),
        true,
        (x) => x.ps.outs >= minOuts,
        (x) => x.ps.outs > 0,
      ),
      FIP: topNPitch(
        'FIP',
        (x) => x.ps.fip ?? 99.99,
        (x) => formatFIP(x.ps.fip),
        true,
        (x) => x.ps.outs >= minOuts && x.ps.fip !== null,
        (x) => x.ps.outs > 0 && x.ps.fip !== null,
      ),
      WHIP: topNPitch(
        'WHIP',
        (x) => x.ps.whip,
        (x) => formatRate2(x.ps.whip),
        true,
        (x) => x.ps.outs >= minOuts,
        (x) => x.ps.outs > 0,
      ),
      BAA: topNPitch(
        'BAA',
        (x) => x.ps.baa,
        (x) => formatBAA(x.ps.baa),
        true,
        (x) => x.ps.outs >= minOuts && x.ps.abAllowed > 0,
        (x) => x.ps.outs > 0 && x.ps.abAllowed > 0,
      ),
      WAR: topNPitch(
        'WAR',
        (x) => x.ps.war,
        (x) => formatPitcherWAR(x.ps.war),
        false,
        (x) => x.ps.outs > 0 || x.ps.g > 0,
      ),
      W: topNPitch(
        'W',
        (x) => x.ps.w,
        (x) => String(x.ps.w),
        false,
        (x) => x.ps.g > 0 || x.ps.w > 0,
      ),
      L: topNPitch(
        'L',
        (x) => x.ps.l,
        (x) => String(x.ps.l),
        false,
        (x) => x.ps.g > 0 || x.ps.l > 0,
      ),
      G: topNPitch(
        'G',
        (x) => x.ps.g,
        (x) => String(x.ps.g),
        false,
        (x) => x.ps.g > 0 || x.ps.outs > 0,
      ),
      GS: topNPitch(
        'GS',
        (x) => x.ps.gs,
        (x) => String(x.ps.gs),
        false,
        (x) => x.ps.g > 0 || x.ps.gs > 0,
      ),
      CG: topNPitch(
        'CG',
        (x) => x.ps.cg,
        (x) => String(x.ps.cg),
        false,
        (x) => x.ps.g > 0 || x.ps.cg > 0,
      ),
      SHO: topNPitch(
        'SHO',
        (x) => x.ps.sho,
        (x) => String(x.ps.sho),
        false,
        (x) => x.ps.g > 0 || x.ps.sho > 0,
      ),
      ER: topNPitch(
        'ER',
        (x) => x.ps.er,
        (x) => String(x.ps.er),
        false,
        (x) => x.ps.g > 0 || x.ps.outs > 0 || x.ps.er > 0,
      ),
      SO: topNPitch(
        'SO',
        (x) => x.ps.so,
        (x) => String(x.ps.so),
        false,
        (x) => x.ps.g > 0,
      ),
      'K/9': topNPitch(
        'K/9',
        (x) => x.ps.k9,
        (x) => formatRate2(x.ps.k9),
        false,
        (x) => x.ps.outs >= minOuts,
        (x) => x.ps.outs > 0,
      ),
      'BB/9': topNPitch(
        'BB/9',
        (x) => x.ps.bb9,
        (x) => formatRate2(x.ps.bb9),
        true,
        (x) => x.ps.outs >= minOuts,
        (x) => x.ps.outs > 0,
      ),
      IP: topNPitch(
        'IP',
        (x) => x.ps.outs,
        (x) => formatIP(x.ps.outs),
        false,
        (x) => x.ps.outs > 0 || x.ps.g > 0,
      ),
      QS: topNPitch(
        'QS',
        (x) => x.ps.qs,
        (x) => String(x.ps.qs),
        false,
        (x) => x.ps.g > 0,
      ),
      SV: topNPitch(
        'SV',
        (x) => x.ps.sv,
        (x) => String(x.ps.sv),
        false,
        (x) => x.ps.g > 0,
      ),
      BS: topNPitch(
        'BS',
        (x) => x.ps.bs,
        (x) => String(x.ps.bs),
        false,
        (x) => x.ps.g > 0,
      ),
      H: topNPitch(
        'H',
        (x) => x.ps.h,
        (x) => String(x.ps.h),
        false,
        (x) => x.ps.g > 0,
      ),
      BB: topNPitch(
        'BB',
        (x) => x.ps.bb,
        (x) => String(x.ps.bb),
        false,
        (x) => x.ps.g > 0,
      ),
    },
  };
}

// ============================================================================
// TEAM STATS AGGREGATOR (30-CLUB BATTING, PITCHING & DEFENSE ALMANAC)
// ============================================================================

export interface TeamStatsRow {
  team: Team;
  wins: number;
  losses: number;
  games: number;
  winPct: number;
  runsScored: number;
  runsAllowed: number;
  runDiff: number;
  runsPerGame: number;
  batting: BattingStats;
  singles: number;
  sf: number;
  cs: number;
  sba: number;
  sbPct: number | null;
  avg: number;
  obp: number;
  slg: number;
  ops: number;
  woba: number;
  rc: number;
  battingWar: number;
  pitching: PitchingStats;
  era: number;
  fip: number | null;
  whip: number;
  baa: number;
  k9: number;
  bb9: number;
  bs: number;
  qs: number;
  pitchingWar: number;
  defense: number;
  penalizedDefCount: number;
}

export interface TeamStatsLeagueAverage {
  clubCount: number;
  avgWins: number;
  avgLosses: number;
  avgGames: number;
  avgAb: number;
  avgRunsScored: number;
  avgRunsAllowed: number;
  avgRunDiff: number;
  runsPerGame: number;
  avgHits: number;
  avgSingles: number;
  avgDoubles: number;
  avgTriples: number;
  avgHr: number;
  avgRbi: number;
  avgSb: number;
  avgSba: number;
  sbPct: number | null;
  avgBatBb: number;
  avgBatSf: number;
  avgBatSo: number;
  avg: number;
  obp: number;
  slg: number;
  ops: number;
  woba: number;
  avgRc: number;
  avgBattingWar: number;
  era: number;
  fip: number | null;
  whip: number;
  baa: number;
  k9: number;
  bb9: number;
  avgOuts: number;
  avgPitchH: number;
  avgPitchSo: number;
  avgPitchBb: number;
  avgSaves: number;
  avgBs: number;
  avgQs: number;
  avgPitchingWar: number;
  avgDefense: number;
  pooledBatting: BattingStats;
  pooledPitching: PitchingStats;
}

export interface TeamStatsSummary {
  rows: TeamStatsRow[];
  leagueAverage: TeamStatsLeagueAverage;
  hasGamesPlayed: boolean;
  maxGames: number;
}

export function computeTeamStats(
  teams: Record<string, Team>,
  leagueFilter: 'ALL' | LeagueId,
): TeamStatsSummary {
  const filteredTeams = Object.values(teams).filter(
    (t) => leagueFilter === 'ALL' || t.league === leagueFilter,
  );
  const lgWoba = computeLeagueHitterWoba(teams);
  const lgEra = computeLeaguePitcherEra(teams);

  const pooledBatting = emptyBatting();
  const pooledPitching = emptyPitching();
  let totalWins = 0;
  let totalLosses = 0;
  let totalGames = 0;
  let totalRunsScored = 0;
  let totalRunsAllowed = 0;
  let totalDefense = 0;
  let totalRc = 0;
  let totalBattingWar = 0;
  let totalPitchingWar = 0;
  let maxGames = 0;

  const rows: TeamStatsRow[] = filteredTeams.map((team) => {
    const bat = emptyBatting();
    const pit = emptyPitching();
    const allClubPlayers = [...team.roster, ...(team.minorRoster ?? [])];
    let clubHitterWar = 0;
    let clubPitcherWar = 0;

    for (const p of allClubPlayers) {
      const parkRunFactor = getPlayerParkRunFactor(p, teams);
      const b = p.batting;
      if (b) {
        const hs = computeHitterStats(b, {
          defenseRating: p.defense,
          position: p.position,
          lgWoba,
          parkRunFactor,
        });
        bat.pa += hs.pa;
        bat.ab += hs.ab;
        bat.h += hs.h;
        bat.singles = (bat.singles ?? 0) + hs.singles;
        bat.doubles += hs.doubles;
        bat.triples += hs.triples;
        bat.hr += hs.hr;
        bat.tb = (bat.tb ?? 0) + hs.tb;
        bat.rbi += hs.rbi;
        bat.bb += hs.bb;
        bat.so += hs.so;
        bat.sf = (bat.sf ?? 0) + hs.sf;
        bat.sb += hs.sb;
        bat.cs = (bat.cs ?? 0) + hs.cs;
        bat.errors = (bat.errors ?? 0) + hs.errors;
        if (p.role !== 'SP' && p.role !== 'RP' && p.role !== 'CL') {
          clubHitterWar += hs.war;
        }
      }
      const pt = p.pitching;
      if (pt) {
        const ps = computePitcherStats(pt, {
          role: p.role,
          lgEra,
          parkRunFactor,
        });
        pit.gs += ps.gs;
        pit.sv += ps.sv;
        pit.bs = (pit.bs ?? 0) + ps.bs;
        pit.qualityStarts = (pit.qualityStarts ?? 0) + ps.qs;
        pit.cg = (pit.cg ?? 0) + ps.cg;
        pit.sho = (pit.sho ?? 0) + ps.sho;
        pit.outs += ps.outs;
        pit.h += ps.h;
        pit.er += ps.er;
        pit.bb += ps.bb;
        pit.so += ps.so;
        pit.hr += ps.hr;
        pit.abAllowed = (pit.abAllowed ?? 0) + ps.abAllowed;
        pit.pitchesThrown += ps.pitchesThrown;
        pit.errors = (pit.errors ?? 0) + ps.errors;
        if (p.role === 'SP' || p.role === 'RP' || p.role === 'CL') {
          clubPitcherWar += ps.war;
        }
      }
    }

    const wins = team.wins;
    const losses = team.losses;
    const games = wins + losses;
    if (games > maxGames) maxGames = games;

    const runsScored = team.runsScored;
    const runsAllowed = team.runsAllowed;
    const runDiff = runsScored - runsAllowed;
    const runsPerGame = games > 0 ? runsScored / games : 0;

    bat.g = games;
    bat.r = runsScored;
    pit.g = games;
    pit.w = wins;
    pit.l = losses;
    pit.r = runsAllowed;

    const clubBatComputed = computeHitterStats(bat, {lgWoba});
    const clubPitComputed = computePitcherStats(pit, {lgEra});
    const battingWar = Math.round(clubHitterWar * 10) / 10;
    const pitchingWar = Math.round(clubPitcherWar * 10) / 10;

    const defProfile = computeTeamDefenseProfile(team);
    const defense = defProfile.teamEffectiveDefense;

    // Accumulate league pooled totals
    totalWins += wins;
    totalLosses += losses;
    totalGames += games;
    totalRunsScored += runsScored;
    totalRunsAllowed += runsAllowed;
    totalDefense += defense;
    totalRc += clubBatComputed.rc;
    totalBattingWar += battingWar;
    totalPitchingWar += pitchingWar;

    pooledBatting.g += games;
    pooledBatting.pa += bat.pa;
    pooledBatting.ab += bat.ab;
    pooledBatting.r += runsScored;
    pooledBatting.h += bat.h;
    pooledBatting.singles =
      (pooledBatting.singles ?? 0) + clubBatComputed.singles;
    pooledBatting.doubles += bat.doubles;
    pooledBatting.triples += bat.triples;
    pooledBatting.hr += bat.hr;
    pooledBatting.rbi += bat.rbi;
    pooledBatting.bb += bat.bb;
    pooledBatting.so += bat.so;
    pooledBatting.sf = (pooledBatting.sf ?? 0) + clubBatComputed.sf;
    pooledBatting.sb += bat.sb;
    pooledBatting.cs = (pooledBatting.cs ?? 0) + clubBatComputed.cs;

    pooledPitching.g += games;
    pooledPitching.gs += pit.gs;
    pooledPitching.w += wins;
    pooledPitching.l += losses;
    pooledPitching.sv += pit.sv;
    pooledPitching.bs = (pooledPitching.bs ?? 0) + (pit.bs ?? 0);
    pooledPitching.qualityStarts =
      (pooledPitching.qualityStarts ?? 0) + (pit.qualityStarts ?? 0);
    pooledPitching.cg = (pooledPitching.cg ?? 0) + (pit.cg ?? 0);
    pooledPitching.sho = (pooledPitching.sho ?? 0) + (pit.sho ?? 0);
    pooledPitching.outs += pit.outs;
    pooledPitching.h += pit.h;
    pooledPitching.r += runsAllowed;
    pooledPitching.er += pit.er;
    pooledPitching.bb += pit.bb;
    pooledPitching.so += pit.so;
    pooledPitching.hr += pit.hr;
    pooledPitching.abAllowed =
      (pooledPitching.abAllowed ?? 0) + (pit.abAllowed ?? 0);
    pooledPitching.pitchesThrown += pit.pitchesThrown;
    pooledPitching.errors =
      (pooledPitching.errors ?? 0) + (pit.errors ?? 0);

    return {
      team,
      wins,
      losses,
      games,
      winPct: games > 0 ? wins / games : 0,
      runsScored,
      runsAllowed,
      runDiff,
      runsPerGame,
      batting: bat,
      singles: clubBatComputed.singles,
      sf: clubBatComputed.sf,
      cs: clubBatComputed.cs,
      sba: clubBatComputed.sba,
      sbPct: clubBatComputed.sbPct,
      avg: clubBatComputed.avg,
      obp: clubBatComputed.obp,
      slg: clubBatComputed.slg,
      ops: clubBatComputed.ops,
      woba: clubBatComputed.woba,
      rc: clubBatComputed.rc,
      battingWar,
      pitching: pit,
      era: clubPitComputed.era,
      fip: clubPitComputed.fip,
      whip: clubPitComputed.whip,
      baa: clubPitComputed.baa,
      k9: clubPitComputed.k9,
      bb9: clubPitComputed.bb9,
      bs: clubPitComputed.bs,
      qs: clubPitComputed.qs,
      pitchingWar,
      defense,
      penalizedDefCount: defProfile.penalizedSlots.length,
    };
  });

  const n = Math.max(1, rows.length);
  const pooledComputed = computeHitterStats(pooledBatting, {lgWoba});
  const pooledPitComputed = computePitcherStats(pooledPitching, {lgEra});
  const leagueAverage: TeamStatsLeagueAverage = {
    clubCount: rows.length,
    avgWins: totalWins / n,
    avgLosses: totalLosses / n,
    avgGames: totalGames / n,
    avgAb: pooledBatting.ab / n,
    avgRunsScored: totalRunsScored / n,
    avgRunsAllowed: totalRunsAllowed / n,
    avgRunDiff: (totalRunsScored - totalRunsAllowed) / n,
    runsPerGame: totalGames > 0 ? totalRunsScored / totalGames : 0,
    avgHits: pooledBatting.h / n,
    avgSingles: pooledComputed.singles / n,
    avgDoubles: pooledBatting.doubles / n,
    avgTriples: pooledBatting.triples / n,
    avgHr: pooledBatting.hr / n,
    avgRbi: pooledBatting.rbi / n,
    avgSb: pooledBatting.sb / n,
    avgSba: pooledComputed.sba / n,
    sbPct: pooledComputed.sbPct,
    avgBatBb: pooledBatting.bb / n,
    avgBatSf: pooledComputed.sf / n,
    avgBatSo: pooledBatting.so / n,
    avg: pooledComputed.avg,
    obp: pooledComputed.obp,
    slg: pooledComputed.slg,
    ops: pooledComputed.ops,
    woba: pooledComputed.woba,
    avgRc: totalRc / n,
    avgBattingWar: totalBattingWar / n,
    era: pooledPitComputed.era,
    fip: pooledPitComputed.fip,
    whip: pooledPitComputed.whip,
    baa: pooledPitComputed.baa,
    k9: pooledPitComputed.k9,
    bb9: pooledPitComputed.bb9,
    avgOuts: Math.round(pooledPitching.outs / n),
    avgPitchH: pooledPitching.h / n,
    avgPitchSo: pooledPitching.so / n,
    avgPitchBb: pooledPitching.bb / n,
    avgSaves: pooledPitching.sv / n,
    avgBs: (pooledPitching.bs ?? 0) / n,
    avgQs: (pooledPitching.qualityStarts ?? 0) / n,
    avgPitchingWar: totalPitchingWar / n,
    avgDefense: Math.round(totalDefense / n),
    pooledBatting,
    pooledPitching,
  };

  return {
    rows,
    leagueAverage,
    hasGamesPlayed: maxGames > 0,
    maxGames,
  };
}
