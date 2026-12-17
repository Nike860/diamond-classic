import type {
  ApprovalEvent,
  BallparkState,
  FranchisePulse,
  MarketDemandLevel,
  NegotiationMood,
  Player,
  PlayerContractDemand,
  Position,
  PostseasonRound,
  ScheduledGame,
  SeasonState,
  Team,
  TeamFinances,
} from './baseballTypes';
import {
  DEFAULT_OWNER_MANDATE,
  ETHNIC_NAME_POOLS,
  FACILITY_STAGE_TITLES,
  FacilityKey,
  FacilitySpec,
  FranchiseBlueprint,
  MarketTier,
  MAX_FACILITY_LEVEL,
  MIN_PRO_HITTERS,
  MIN_PRO_PITCHERS,
  PlayerEthnicityKey,
  SEASON_YEAR,
  STADIUM_CAPACITY_TIERS,
  STADIUM_FACILITIES,
} from './constants';
import {
  computePositionPlayerOverall,
  generatePositionWeightedDefense,
  getSafePlayerDefense,
  syncTeamDefensiveAssignments,
} from './defenseEngine';
import {
  applyPlayerFanSentimentDelta,
  clampFanSentiment,
  computeTeamFanSentimentEconomics,
  isFanFavoritePlayer,
  isPublicEnemyPlayer,
} from './utils/fanSentiment';
import {createEmptyCareerPlayoffStats} from './utils/playerAccolades';
import {
  assignIncomingPitcherSlot,
  isPitcherPlayerSafe,
  normalizePitchingStaffSlotsPreserveRoles,
  validateManualProRosterChange,
} from './utils/rosterLegality';
import {
  advancePlayerContractOneSeason,
  appendPlayerContractExtension,
  clearPlayerContractForFreeAgency,
  getPlayerAverageRemainingSalaryM,
  getPlayerContractSchedule,
  getPlayerContractYearsRemaining,
  getPlayerCurrentSeasonSalaryM,
  getPlayerFutureExtensionSummary,
  getPlayerSalaryForOffset,
  getPlayerTotalRemainingValueM,
  getTeamPayrollForOffset,
  hydratePlayerContractSchedule,
  setPlayerFreshContract,
} from './utils/contractSchedule';
import {
  computePitcherOverall,
  generatePitcherMovement,
  LEAGUE_AVG_MOVEMENT,
} from './utils/pitcherRatings';
import {assignDistinctPortraitSeedsForGroup} from './utils/portraitEngine';

export {
  advancePlayerContractOneSeason,
  appendPlayerContractExtension,
  clearPlayerContractForFreeAgency,
  getPlayerAverageRemainingSalaryM,
  getPlayerContractSchedule,
  getPlayerContractYearsRemaining,
  getPlayerCurrentSeasonSalaryM,
  getPlayerFutureExtensionSummary,
  getPlayerSalaryForOffset,
  getPlayerTotalRemainingValueM,
  getTeamPayrollForOffset,
  hydratePlayerContractSchedule,
  setPlayerFreshContract,
};

// ============================================================================
// FRANCHISE CREDITS FORMATTING (STRICTLY CR / K CR / M CR)
// ============================================================================

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function clampNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function formatCreditsM(valM: number, showPlus = false): string {
  const safe = Number.isFinite(valM) ? valM : 0;
  const sign = safe < -0.005 ? '-' : showPlus && safe > 0.005 ? '+' : '';
  const abs = Math.abs(safe);
  if (abs > 0 && abs < 1) {
    const kVal = Math.round(abs * 1000);
    return `${sign}${kVal}K CR`;
  }
  return `${sign}${abs.toFixed(1)}M CR`;
}

export function formatSalaryM(valM: number): string {
  const safe = Number.isFinite(valM) ? Math.max(0.5, valM) : 0.8;
  return `${safe.toFixed(1)}M CR`;
}

export function formatTicketCr(priceCr: number): string {
  return `${Math.round(priceCr)} CR`;
}

export function formatAttendance(num: number): string {
  return Math.round(num).toLocaleString('en-US');
}

// ============================================================================
// TEAM PAYROLL, BALLPARK & FACILITY CALCULATIONS
// ============================================================================

export function getTeamPayroll(team: Team): number {
  const total = (team.roster ?? []).reduce(
    (sum, p) => sum + getPlayerCurrentSeasonSalaryM(p),
    0,
  );
  return round1(total);
}

export function getTeamStaffAnnualPayroll(team: Team): number {
  if (!team.staff) return 0;
  const members = [
    team.staff.manager,
    team.staff.hittingCoach,
    team.staff.pitchingCoach,
    team.staff.medicalTrainer,
    team.staff.headScout,
  ];
  const sum = members.reduce((acc, s) => acc + (s?.salary ?? 0), 0);
  return round1(sum);
}

export function getCapacityForSeatingLevel(level: number): number {
  const idx = clampNum(Math.round(level), 1, MAX_FACILITY_LEVEL) - 1;
  return STADIUM_CAPACITY_TIERS[idx] ?? 20000;
}

export function getFacilityStageTitle(
  key: FacilityKey,
  level: number,
): string {
  const idx = clampNum(Math.round(level), 1, MAX_FACILITY_LEVEL) - 1;
  return FACILITY_STAGE_TITLES[key]?.[idx] ?? `Level ${idx + 1}`;
}

export function getBallparkCapacity(bp: BallparkState): number {
  const seatingLvl = bp.facilities?.seating ?? 1;
  return getCapacityForSeatingLevel(seatingLvl);
}

export function getAnnualFacilityUpkeepM(bp: BallparkState): number {
  let total = 3.5; // baseline stadium operations in M CR
  for (const spec of STADIUM_FACILITIES) {
    const lvl = clampNum(
      Math.round(bp.facilities?.[spec.key] ?? 1),
      1,
      MAX_FACILITY_LEVEL,
    );
    total += lvl * spec.upkeepPerLevelM;
  }
  return round2(total);
}

export function getBallparkQualityRating(bp: BallparkState): number {
  const keys: FacilityKey[] = [
    'seating',
    'scoreboard',
    'training',
    'concessions',
    'medical',
  ];
  const avgLvl =
    keys.reduce(
      (s, k) => s + clampNum(bp.facilities?.[k] ?? 1, 1, MAX_FACILITY_LEVEL),
      0,
    ) / keys.length;
  // Maps lvl 1..6 -> 48..98 quality index
  return Math.round(38 + avgLvl * 10);
}

export function getFacilityUpgradeCostM(
  key: FacilityKey,
  currentLevel: number,
): number | null {
  if (currentLevel >= MAX_FACILITY_LEVEL) return null;
  const spec = STADIUM_FACILITIES.find((f) => f.key === key);
  if (!spec) return null;
  return spec.upgradeCostsM[currentLevel - 1] ?? null;
}

export function getDefaultTicketPrice(tier: MarketTier): number {
  switch (tier) {
    case 'Large':
      return 48;
    case 'Mid':
      return 38;
    case 'Small':
    default:
      return 30;
  }
}

export function createInitialBallparkState(
  bp: FranchiseBlueprint,
  isUserRebuild = false,
): BallparkState {
  if (isUserRebuild) {
    return {
      name: bp.ballpark,
      baseCapacity: STADIUM_CAPACITY_TIERS[0],
      ticketPrice: Math.max(22, getDefaultTicketPrice(bp.marketTier) - 8),
      facilities: {
        seating: 1,
        scoreboard: 1,
        training: 1,
        concessions: 1,
        medical: 1,
      },
      homeGamesPlayed: 0,
      totalAttendance: 0,
      recentHomeGames: [],
    };
  }
  const aiSeating =
    bp.marketTier === 'Large' ? 4 : bp.marketTier === 'Mid' ? 3 : 2;
  const aiOther = bp.marketTier === 'Large' ? 3 : 2;
  return {
    name: bp.ballpark,
    baseCapacity: STADIUM_CAPACITY_TIERS[0],
    ticketPrice: getDefaultTicketPrice(bp.marketTier),
    facilities: {
      seating: aiSeating,
      scoreboard: aiOther,
      training: aiOther,
      concessions: aiOther,
      medical: aiOther,
    },
    homeGamesPlayed: 0,
    totalAttendance: 0,
    recentHomeGames: [],
  };
}

export function createInitialTeamFinances(
  bp: FranchiseBlueprint,
): TeamFinances {
  return {
    marketTier: bp.marketTier,
    salaryBudget: bp.salaryBudget,
    cashReserve: bp.startingCash,
    gateRevenue: 0,
    concessionsRevenue: 0,
    payrollExpense: 0,
    facilityUpkeep: 0,
    upgradeSpend: 0,
    scoutingSpend: 0,
    netProfit: 0,
  };
}

export function createInitialFranchisePulse(
  clubDisplayName?: string,
): FranchisePulse {
  const clubLabel = clubDisplayName || 'the franchise';
  return {
    fanApproval: 25,
    teamMorale: 44,
    ownerApproval: 35,
    fanTrend: 0,
    moraleTrend: 0,
    ownerTrend: 0,
    ownerMandate: DEFAULT_OWNER_MANDATE,
    recentEvents: [
      {
        id: 'init_mandate_1',
        dayIndex: 0,
        dateStr: `${SEASON_YEAR}-04-01`,
        category: 'GM',
        summary: `Signed 5-Year GM Contract (750K CR/yr) with ${clubLabel}. Mandate: "${DEFAULT_OWNER_MANDATE}". Fan Confidence starts at 25%, Owner Patience at 35%, and your outdated park holds 20,000 seats.`,
        fanDelta: 0,
        moraleDelta: 0,
        ownerDelta: 0,
      },
      {
        id: 'init_roster_2',
        dayIndex: 0,
        dateStr: `${SEASON_YEAR}-04-01`,
        category: 'STAFF',
        summary: `Front Office Assessment: Inherited subpar D / C- tier coaches & staff alongside an aging veteran roster and raw prospects. Train or replace staff, develop youth, and expand the ballpark.`,
        fanDelta: 0,
        moraleDelta: 0,
        ownerDelta: 0,
      },
    ],
  };
}

// ============================================================================
// INITIAL 30-TEAM CONTRACTS & FREE AGENT POOL GENERATOR
// ============================================================================

function computeRawBaseSalaryM(player: Player): number {
  const isPitcher =
    player.role === 'SP' || player.role === 'RP' || player.role === 'CL';
  // Exponential curve above 62 OVR creates realistic star vs depth spread
  const ovrDelta = Math.max(0, player.overall - 54);
  let base = 0.8 + Math.pow(ovrDelta / 10.2, 2.28) * 1.15;

  if (player.role === 'SP') base *= 1.15;
  else if (player.role === 'CL') base *= 0.92;
  else if (player.role === 'RP') base *= 0.62;
  else if (player.role === 'BENCH') base *= 0.58;
  else if (!isPitcher) base *= 1.04;

  // Factor defensive value into position-player contract valuation (especially premium gloves)
  if (!isPitcher && player.position !== 'DH') {
    const def = getSafePlayerDefense(player);
    const isPremiumSpot =
      player.position === 'C' ||
      player.position === 'SS' ||
      player.position === 'CF' ||
      player.position === '2B';
    if (def >= 82) base *= isPremiumSpot ? 1.09 : 1.05;
    else if (def <= 46) base *= isPremiumSpot ? 0.9 : 0.95;
  }

  // Age curve: rookie-scale young players cost less initially, prime commands more
  if (player.age <= 23) base *= 0.62;
  else if (player.age <= 25) base *= 0.78;
  else if (player.age >= 26 && player.age <= 30) base *= 1.12;
  else if (player.age >= 34) base *= 0.82;

  return clampNum(base, 0.7, 34.0);
}

export function assignInitialTeamContracts(team: Team): void {
  const rawVals = team.roster.map((p) => computeRawBaseSalaryM(p));
  const rawSum = rawVals.reduce((a, b) => a + b, 0);
  // Target 84% - 94% of club Salary Budget so every club starts healthy & near cap
  const targetRatio = 0.85 + Math.random() * 0.085;
  const targetPayroll = team.finances.salaryBudget * targetRatio;
  const scale = rawSum > 0 ? targetPayroll / rawSum : 1;

  team.roster.forEach((p, idx) => {
    const scaled = clampNum(round1(rawVals[idx] * scale), 0.7, 36.0);
    let years = 2;
    if (p.age <= 24) {
      years = 2 + Math.floor(Math.random() * 4); // 2..5
    } else if (p.age <= 29) {
      years =
        p.overall >= 78
          ? 2 + Math.floor(Math.random() * 5) // 2..6
          : 1 + Math.floor(Math.random() * 3); // 1..3
    } else if (p.age <= 32) {
      years = 1 + Math.floor(Math.random() * 3); // 1..3
    } else {
      years = 1 + Math.floor(Math.random() * 2); // 1..2
    }
    setPlayerFreshContract(p, scaled, clampNum(years, 1, 6), SEASON_YEAR);
  });
}

function randBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

const FA_ETHNICITY_WEIGHTS: Array<{key: PlayerEthnicityKey; weight: number}> = [
  {key: 'white', weight: 0.34},
  {key: 'hispanic', weight: 0.27},
  {key: 'black', weight: 0.16},
  {key: 'east_asian', weight: 0.14},
  {key: 'south_asian', weight: 0.09},
];

function pickFaEthnicity(): PlayerEthnicityKey {
  const r = Math.random();
  let acc = 0;
  for (const item of FA_ETHNICITY_WEIGHTS) {
    acc += item.weight;
    if (r <= acc) return item.key;
  }
  return 'hispanic';
}

function pickUniqueEthnicName(
  ethnicity: PlayerEthnicityKey,
  usedNames: Set<string>,
): string {
  const pool = ETHNIC_NAME_POOLS[ethnicity];
  for (let i = 0; i < 25; i++) {
    const fn = pool.first[randBetween(0, pool.first.length - 1)];
    const ln = pool.last[randBetween(0, pool.last.length - 1)];
    const full = `${fn} ${ln}`;
    if (!usedNames.has(full)) {
      usedNames.add(full);
      return full;
    }
  }
  return `${pool.first[randBetween(0, pool.first.length - 1)]} ${pool.last[randBetween(0, pool.last.length - 1)]}`;
}

export function generateFreeAgentPool(
  usedNames: Set<string>,
  seasonYear: number,
): Player[] {
  const templates: Array<{
    pos: Position;
    role: Player['role'];
    tier: 'STAR' | 'SOLID' | 'DEPTH';
  }> = [
    // 13 Hitters across all positions
    {pos: 'SS', role: 'STARTER', tier: 'STAR'},
    {pos: 'RF', role: 'STARTER', tier: 'STAR'},
    {pos: '1B', role: 'STARTER', tier: 'SOLID'},
    {pos: 'CF', role: 'STARTER', tier: 'SOLID'},
    {pos: '3B', role: 'STARTER', tier: 'SOLID'},
    {pos: 'C', role: 'STARTER', tier: 'SOLID'},
    {pos: '2B', role: 'STARTER', tier: 'SOLID'},
    {pos: 'LF', role: 'STARTER', tier: 'SOLID'},
    {pos: 'DH', role: 'STARTER', tier: 'SOLID'},
    {pos: 'C', role: 'BENCH', tier: 'DEPTH'},
    {pos: 'SS', role: 'BENCH', tier: 'DEPTH'},
    {pos: 'LF', role: 'BENCH', tier: 'DEPTH'},
    {pos: '1B', role: 'BENCH', tier: 'DEPTH'},
    // 11 Pitchers (5 SP, 2 CL, 4 RP)
    {pos: 'SP', role: 'SP', tier: 'STAR'},
    {pos: 'SP', role: 'SP', tier: 'SOLID'},
    {pos: 'SP', role: 'SP', tier: 'SOLID'},
    {pos: 'SP', role: 'SP', tier: 'DEPTH'},
    {pos: 'SP', role: 'SP', tier: 'DEPTH'},
    {pos: 'CL', role: 'CL', tier: 'STAR'},
    {pos: 'CL', role: 'CL', tier: 'SOLID'},
    {pos: 'RP', role: 'RP', tier: 'SOLID'},
    {pos: 'RP', role: 'RP', tier: 'SOLID'},
    {pos: 'RP', role: 'RP', tier: 'DEPTH'},
    {pos: 'RP', role: 'RP', tier: 'DEPTH'},
  ];

  const pool = templates.map((tpl, idx) => {
    const isPitcher =
      tpl.role === 'SP' || tpl.role === 'RP' || tpl.role === 'CL';
    const age =
      tpl.tier === 'STAR'
        ? randBetween(25, 31)
        : tpl.tier === 'SOLID'
          ? randBetween(24, 34)
          : randBetween(23, 36);
    const batsRoll = Math.random();
    const bats: 'R' | 'L' | 'S' =
      batsRoll < 0.6 ? 'R' : batsRoll < 0.87 ? 'L' : 'S';
    const throws: 'R' | 'L' = Math.random() < 0.72 ? 'R' : 'L';

    const baseMin =
      tpl.tier === 'STAR' ? 78 : tpl.tier === 'SOLID' ? 67 : 56;
    const baseMax =
      tpl.tier === 'STAR' ? 91 : tpl.tier === 'SOLID' ? 79 : 68;

    let contact = 30;
    let power = 26;
    let speed = 38;
    let defense = 60;
    let velocity = 36;
    let control = 34;
    let movement: number | undefined;
    let stamina = 72;
    let overall = 70;

    const faTierBonus = tpl.tier === 'STAR' ? 10 : tpl.tier === 'SOLID' ? 3 : -4;

    if (!isPitcher) {
      contact = randBetween(baseMin, baseMax);
      power = randBetween(
        Math.max(40, baseMin - 4),
        Math.min(95, baseMax + 4),
      );
      speed = randBetween(
        tpl.pos === 'C' || tpl.pos === '1B' || tpl.pos === 'DH'
          ? 36
          : Math.max(48, baseMin - 6),
        tpl.pos === 'C' || tpl.pos === '1B' ? 64 : Math.min(94, baseMax + 3),
      );
      defense = generatePositionWeightedDefense(tpl.pos, faTierBonus, speed, 'FA');
      velocity = randBetween(24, 48);
      control = randBetween(24, 44);
      stamina = randBetween(65, 90);
      overall = computePositionPlayerOverall(
        tpl.pos,
        contact,
        power,
        speed,
        defense,
      );
    } else {
      velocity = randBetween(baseMin, baseMax);
      control = randBetween(
        Math.max(38, baseMin - 6),
        Math.min(96, baseMax + 4),
      );
      stamina =
        tpl.role === 'SP'
          ? randBetween(Math.max(66, baseMin - 2), Math.min(96, baseMax + 5))
          : 100;
      contact = randBetween(22, 42);
      power = randBetween(20, 38);
      speed = randBetween(26, 52);
      defense = generatePositionWeightedDefense(tpl.pos, faTierBonus, speed, 'FA');
      movement = generatePitcherMovement(velocity, control, {
        tierOffset: (baseMin + baseMax) / 2 - LEAGUE_AVG_MOVEMENT,
      });
      overall = computePitcherOverall(
        {role: tpl.role, velocity, control, movement, stamina},
        {min: 50, max: 95},
      );
    }

    const ethnicity = pickFaEthnicity();
    const potential = Math.min(
      99,
      Math.max(overall, overall + (age <= 26 ? randBetween(2, 8) : 0)),
    );
    const player: Player = {
      id: `fa_${seasonYear}_${idx + 1}`,
      teamId: 'FA',
      name: pickUniqueEthnicName(ethnicity, usedNames),
      position: tpl.pos,
      role: tpl.role,
      age,
      ethnicity,
      jerseyNumber: randBetween(1, 99),
      portraitSeed: randBetween(1, 9999),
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
      level: 'FA',
      lineupSlot: null,
      rotationSlot: null,
      restDays: 5,
      bullpenStamina: isPitcher ? 100 : undefined,
      consecutiveDaysPitched: isPitcher ? 0 : undefined,
      lastPitchedDay: isPitcher ? -99 : undefined,
      lastOutingPitches: isPitcher ? 0 : undefined,
      recentPitches3d: isPitcher ? 0 : undefined,
      recentPitchLog: isPitcher ? [] : undefined,
      isAllStar: false,
      contract: {
        salary: 1.0,
        yearsRemaining: 0,
        signedSeason: seasonYear,
        salarySchedule: [],
      },
      salarySchedule: [],
      batting: {
        g: 0,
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
        so: 0,
        sf: 0,
        sb: 0,
        cs: 0,
      },
      pitching: {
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
      },
      minorStats: {
        batting: {
          g: 0,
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
          so: 0,
          sf: 0,
          sb: 0,
          cs: 0,
        },
        pitching: {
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
        },
      },
      careerStats: {
        G: 0,
        PA: 0,
        AB: 0,
        R: 0,
        H: 0,
        '1B': 0,
        '2B': 0,
        '3B': 0,
        HR: 0,
        RBI: 0,
        BB: 0,
        SO: 0,
        SF: 0,
        SB: 0,
        CS: 0,
        pitcherG: 0,
        pitcherGS: 0,
        W: 0,
        L: 0,
        SV: 0,
        BS: 0,
        QS: 0,
        outsPitched: 0,
        ER: 0,
        pitcherH: 0,
        pitcherBB: 0,
        pitcherSO: 0,
        pitcherHR: 0,
        pitcherAB: 0,
      },
      careerPlayoffs: createEmptyCareerPlayoffStats(),
      seasonsPlayed: 0,
      teamGamesMap: {},
      debutYear: seasonYear,
      awards: {mvps: 0, cyYoungs: 0, allStars: 0, titles: 0, championships: 0},
    };
    player.contract.salary = round1(computeRawBaseSalaryM(player));
    return player;
  });
  assignDistinctPortraitSeedsForGroup(pool);
  return pool;
}

// ============================================================================
// BALLPARK ATTENDANCE, TICKET PRICING & GATE PROJECTION
// ============================================================================

export interface AttendanceProjection {
  capacity: number;
  fairPrice: number;
  projectedAttendance: number;
  fillPct: number;
  perGameGateM: number;
  perGameConcessionsM: number;
  perFanConcessionsCr: number;
  fanPressureLabel:
    | 'Fan Favorite (+Approval)'
    | 'Fair Value (Balanced)'
    | 'Steep Pricing (-Approval)'
    | 'Price Gouging (--Approval)';
  fanPressureTone: 'emerald' | 'neutral' | 'amber' | 'crimson';
  fanPressureDeltaPerHomeGame: number;
  fanFavoriteCount: number;
  fanFavoriteNames: string[];
  publicEnemyCount: number;
  sentimentAttendancePct: number;
  sentimentMerchCrPerFan: number;
  departurePenaltyActive: boolean;
}

export function projectBallparkAttendance(
  team: Team,
  fanApproval: number,
  ticketPriceOverride?: number,
  currentDayIndex?: number,
  departurePenaltyUntilDay?: number,
): AttendanceProjection {
  const bp = team.ballparkState;
  const capacity = getBallparkCapacity(bp);
  const ticketPrice = clampNum(
    ticketPriceOverride ?? bp.ticketPrice,
    15,
    95,
  );

  const games = team.wins + team.losses;
  const winPct = games > 0 ? team.wins / games : 0.5;
  const qualityScore = getBallparkQualityRating(bp); // 58..98

  const tierBaseFair =
    team.finances.marketTier === 'Large'
      ? 47
      : team.finances.marketTier === 'Mid'
        ? 38
        : 31;
  // Fair price scales with winning, ballpark quality, and fan buzz
  const fairPrice = Math.round(
    clampNum(
      tierBaseFair +
        (winPct - 0.5) * 28 +
        (qualityScore - 65) * 0.35 +
        (fanApproval - 65) * 0.18,
      20,
      78,
    ),
  );

  const scoreboardLvl = bp.facilities.scoreboard ?? 1;
  const seatingLvl = bp.facilities.seating ?? 1;
  const concessionsLvl = bp.facilities.concessions ?? 1;

  // Base fill from Fan Approval, Win%, Market Tier, and Scoreboard & Lighting
  const marketBaseDraw =
    team.finances.marketTier === 'Large'
      ? 0.70
      : team.finances.marketTier === 'Mid'
        ? 0.63
        : 0.56;
  const approvalFactor = (fanApproval - 50) * 0.0062;
  const winFactor = (winPct - 0.5) * 0.34;
  const scoreboardBonus = (scoreboardLvl - 1) * 0.05;

  // Individual Player Fan Sentiment economics (+4% attendance & +3 CR/fan merch per active Fan Favorite)
  const sentimentEcon = computeTeamFanSentimentEconomics(team);
  const departurePenaltyActive =
    typeof currentDayIndex === 'number' &&
    typeof departurePenaltyUntilDay === 'number' &&
    currentDayIndex <= departurePenaltyUntilDay;
  const sentimentAttendancePct = round1(
    sentimentEcon.attendanceDemandBonusPct - (departurePenaltyActive ? 8 : 0),
  );
  const sentimentFillDelta = sentimentAttendancePct / 100;

  // Price elasticity: fair or below boosts fill; above fair hurts sharply
  const priceDiff = ticketPrice - fairPrice;
  const priceElasticity =
    priceDiff <= 0
      ? Math.min(0.18, Math.abs(priceDiff) * 0.0085)
      : -Math.pow(priceDiff / 16, 1.32) * 0.18;

  const rawFill = clampNum(
    marketBaseDraw +
      approvalFactor +
      winFactor +
      scoreboardBonus +
      sentimentFillDelta +
      priceElasticity,
    0.02,
    1.0,
  );
  const projectedAttendance = Math.round(capacity * rawFill);
  const fillPct = Math.round(rawFill * 100);

  // Suite yield multiplier from Stadium Seating / Capacity tier (Lv 1..6 -> 1.00..1.20)
  const suiteMultiplier = 1 + (seatingLvl - 1) * 0.04;
  const perGameGateM = round2(
    (projectedAttendance * ticketPrice * suiteMultiplier) / 1_000_000,
  );

  // Concessions & Merchandise per fan (base 12.0 CR + 3.5 CR per Fan Plaza level + Fan Favorites merch boost)
  const perFanConcessionsCr = round1(
    Math.max(8.0, 12.0 + (concessionsLvl - 1) * 3.5 + sentimentEcon.merchPerFanCr),
  );
  const perGameConcessionsM = round2(
    (projectedAttendance * perFanConcessionsCr) / 1_000_000,
  );

  let fanPressureLabel: AttendanceProjection['fanPressureLabel'] =
    'Fair Value (Balanced)';
  let fanPressureTone: AttendanceProjection['fanPressureTone'] = 'neutral';
  let fanPressureDeltaPerHomeGame = 0;

  if (priceDiff <= -6) {
    fanPressureLabel = 'Fan Favorite (+Approval)';
    fanPressureTone = 'emerald';
    fanPressureDeltaPerHomeGame = 1;
  } else if (priceDiff <= 6) {
    fanPressureLabel = 'Fair Value (Balanced)';
    fanPressureTone = 'neutral';
    fanPressureDeltaPerHomeGame = 0;
  } else if (priceDiff <= 16) {
    fanPressureLabel = 'Steep Pricing (-Approval)';
    fanPressureTone = 'amber';
    fanPressureDeltaPerHomeGame = -1;
  } else {
    fanPressureLabel = 'Price Gouging (--Approval)';
    fanPressureTone = 'crimson';
    fanPressureDeltaPerHomeGame = -2;
  }

  return {
    capacity,
    fairPrice,
    projectedAttendance,
    fillPct,
    perGameGateM,
    perGameConcessionsM,
    perFanConcessionsCr,
    fanPressureLabel,
    fanPressureTone,
    fanPressureDeltaPerHomeGame,
    fanFavoriteCount: sentimentEcon.fanFavoriteCount,
    fanFavoriteNames: sentimentEcon.fanFavoriteNames,
    publicEnemyCount: sentimentEcon.publicEnemyCount,
    sentimentAttendancePct,
    sentimentMerchCrPerFan: sentimentEcon.merchPerFanCr,
    departurePenaltyActive,
  };
}

export interface ComputedGameAttendance {
  attendance: number;
  stadiumCapacity: number;
  attendancePct: number;
}

function hashAttendanceSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function inferDayOfWeek(
  state: SeasonState,
  dayIndex: number,
  dateStr: string,
): number {
  const calDay = state.calendarDays?.[dayIndex];
  if (calDay && typeof calDay.dayOfWeek === 'number') {
    return calDay.dayOfWeek;
  }
  const parts = dateStr.split('-').map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return new Date(parts[0], parts[1] - 1, parts[2]).getDay();
  }
  return 3;
}

function inferPostseasonRound(
  state: SeasonState,
  seriesLabel?: string,
): PostseasonRound {
  const label = (seriesLabel ?? '').toLowerCase();
  if (label.includes('championship series') && !label.includes('east') && !label.includes('west')) {
    return 'CS';
  }
  if (label.includes('championship') || label.includes('lcs')) {
    return 'LCS';
  }
  if (label.includes('division')) {
    return 'DS';
  }
  if (label.includes('wild card')) {
    return 'WC';
  }
  return state.postseason?.round ?? 'DS';
}

/**
 * Computes realistic, deterministically seeded per-game attendance, capacity,
 * and fill percentage (0-100) from the home club's live ballpark capacity,
 * Fan Confidence / team record / ticket prices / amenities, day-of-week &
 * rivalry factors, and postseason / All-Star stakes.
 */
export function computeGameAttendance(
  state: SeasonState,
  params: {
    gameId: string;
    dayIndex: number;
    dateStr: string;
    homeTeam: Team;
    awayTeam: Team;
    isPostseason?: boolean;
    isAllStar?: boolean;
    seriesLabel?: string;
    homeWinsOverride?: number;
    homeLossesOverride?: number;
    awayWinsOverride?: number;
    awayLossesOverride?: number;
  },
): ComputedGameAttendance {
  const seedHash = hashAttendanceSeed(
    `${params.gameId}|${params.dayIndex}|${params.homeTeam.id}|${params.awayTeam.id}`,
  );
  // Deterministic uniform unit in [-1, 1]
  const unitJitter = ((seedHash % 10001) / 5000) - 1;

  if (params.isAllStar) {
    const hostClub =
      (state.allStar?.hostTeamId
        ? state.teams[state.allStar.hostTeamId]
        : undefined) ?? state.teams[state.userTeamId];
    const stadiumCapacity = hostClub?.ballparkState
      ? getBallparkCapacity(hostClub.ballparkState)
      : 45000;
    const attendancePct = 98 + (seedHash % 3); // 98% - 100% sellout showcase
    const attendance = Math.min(
      stadiumCapacity,
      Math.round((stadiumCapacity * attendancePct) / 100),
    );
    return {attendance, stadiumCapacity, attendancePct};
  }

  const homeTeam = params.homeTeam;
  const awayTeam = params.awayTeam;
  const isUserHome = homeTeam.id === state.userTeamId;
  const homeWins = params.homeWinsOverride ?? homeTeam.wins;
  const homeLosses = params.homeLossesOverride ?? homeTeam.losses;
  const homeGames = homeWins + homeLosses;
  const homeWinPct = homeGames > 0 ? homeWins / homeGames : 0.5;

  const awayWins = params.awayWinsOverride ?? awayTeam.wins;
  const awayLosses = params.awayLossesOverride ?? awayTeam.losses;
  const awayGames = awayWins + awayLosses;
  const awayWinPct = awayGames > 0 ? awayWins / awayGames : 0.5;

  // Home fan approval: exact live Fan Confidence for user home games;
  // dynamic record + roster quality + streak model for rival home stadiums.
  let homeFanApproval: number;
  if (isUserHome) {
    homeFanApproval = state.pulse?.fanApproval ?? 50;
  } else {
    const streakAdj =
      homeTeam.streakType === 'W'
        ? Math.min(8, homeTeam.streakCount * 2)
        : homeTeam.streakType === 'L'
          ? -Math.min(10, homeTeam.streakCount * 2)
          : 0;
    const rosterBuzz = (homeTeam.teamOverall - 68) * 1.1;
    const recordWeight = Math.min(1, homeGames / 30);
    const recordBuzz = (homeWinPct - 0.5) * 110;
    homeFanApproval = clampNum(
      Math.round(
        52 +
          recordBuzz * recordWeight +
          rosterBuzz * (1 - recordWeight * 0.5) +
          streakAdj,
      ),
      10,
      96,
    );
  }

  const evalTeam: Team =
    homeWins !== homeTeam.wins || homeLosses !== homeTeam.losses
      ? {...homeTeam, wins: homeWins, losses: homeLosses}
      : homeTeam;

  const proj = projectBallparkAttendance(
    evalTeam,
    homeFanApproval,
    undefined,
    params.dayIndex,
    isUserHome ? state.pulse?.departureDemandPenaltyUntilDay : undefined,
  );

  let fillRatio = proj.projectedAttendance / Math.max(1, proj.capacity);

  // Day-of-week & matchup context (weekend boost, midweek dip, Opening Day, rivalry, contender visit)
  const dow = inferDayOfWeek(state, params.dayIndex, params.dateStr);
  const dowMod =
    dow === 6
      ? 0.08
      : dow === 0
        ? 0.05
        : dow === 5
          ? 0.04
          : dow === 2 || dow === 3
            ? -0.04
            : 0;
  const openingSeriesBoost =
    !params.isPostseason && params.dayIndex <= 2 ? 0.1 : 0;
  const divisionRivalBoost =
    homeTeam.league === awayTeam.league &&
    homeTeam.division === awayTeam.division
      ? 0.04
      : 0;
  const visitingContenderBoost =
    awayGames >= 15 && awayWinPct >= 0.56 ? 0.035 : 0;
  const pennantRaceBoost =
    !params.isPostseason &&
    homeGames >= 115 &&
    homeWinPct >= 0.54
      ? 0.06
      : 0;

  // Deterministic +/- 4% per-game attendance variance
  const gameVariance = unitJitter * 0.04;

  // Scale context boosts down softly if the club is severely price-gouging (<15% base draw)
  const boostScale = fillRatio < 0.15 ? 0.35 : 1.0;
  fillRatio +=
    (dowMod +
      openingSeriesBoost +
      divisionRivalBoost +
      visitingContenderBoost +
      pennantRaceBoost) *
      boostScale +
    gameVariance;

  if (params.isPostseason) {
    const round = inferPostseasonRound(state, params.seriesLabel);
    const psBoost =
      round === 'CS'
        ? 0.35
        : round === 'LCS'
          ? 0.3
          : round === 'DS'
            ? 0.26
            : 0.22;
    const psFloor =
      round === 'CS'
        ? 0.94
        : round === 'LCS'
          ? 0.88
          : round === 'DS'
            ? 0.82
            : 0.78;
    fillRatio = clampNum(Math.max(psFloor, fillRatio + psBoost), psFloor, 1.0);
  } else {
    fillRatio = clampNum(fillRatio, 0.02, 1.0);
  }

  const attendance = Math.min(
    proj.capacity,
    Math.max(0, Math.round(proj.capacity * fillRatio)),
  );
  const attendancePct = clampNum(
    Math.round((attendance / Math.max(1, proj.capacity)) * 100),
    0,
    100,
  );

  return {
    attendance,
    stadiumCapacity: proj.capacity,
    attendancePct,
  };
}

// ============================================================================
// FRANCHISE PULSE HELPERS (FAN APPROVAL, TEAM MORALE, OWNER APPROVAL)
// ============================================================================

export function applyPulseDelta(
  state: SeasonState,
  deltas: {
    fan?: number;
    morale?: number;
    owner?: number;
    category: ApprovalEvent['category'];
    summary?: string;
    dateStr?: string;
  },
): void {
  const p = state.pulse;
  const fanD = Math.round(deltas.fan ?? 0);
  const moraleD = Math.round(deltas.morale ?? 0);
  const ownerD = Math.round(deltas.owner ?? 0);

  const prevFan = p.fanApproval;
  const prevMorale = p.teamMorale;
  const prevOwner = p.ownerApproval;

  p.fanApproval = clampNum(prevFan + fanD, 0, 100);
  p.teamMorale = clampNum(prevMorale + moraleD, 0, 100);
  p.ownerApproval = clampNum(prevOwner + ownerD, 0, 100);

  if (fanD !== 0) p.fanTrend = fanD;
  if (moraleD !== 0) p.moraleTrend = moraleD;
  if (ownerD !== 0) p.ownerTrend = ownerD;

  if (
    deltas.summary &&
    (fanD !== 0 ||
      moraleD !== 0 ||
      ownerD !== 0 ||
      deltas.category === 'DRAFT' ||
      deltas.category === 'STAFF' ||
      deltas.category === 'INJURY' ||
      deltas.category === 'RECORD' ||
      deltas.category === 'HOF' ||
      deltas.category === 'HISTORY' ||
      deltas.category === 'TRADE' ||
      deltas.category === 'GM' ||
      deltas.category === 'DILEMMA')
  ) {
    const activeDate =
      deltas.dateStr ??
      state.calendarDays[state.currentDayIndex]?.dateStr ??
      `${state.year}-04-01`;
    const ev: ApprovalEvent = {
      id: `ev_${state.currentDayIndex}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dayIndex: state.currentDayIndex,
      dateStr: activeDate,
      category: deltas.category,
      summary: deltas.summary,
      fanDelta: p.fanApproval - prevFan,
      moraleDelta: p.teamMorale - prevMorale,
      ownerDelta: p.ownerApproval - prevOwner,
    };
    p.recentEvents = [ev, ...p.recentEvents].slice(0, 24);
  }
}

export function processRegularSeasonGameFinancials(
  state: SeasonState,
  game: ScheduledGame,
  maxUserPitcherPitches = 0,
): void {
  if (game.isPostseason || game.isAllStar || game.financialsProcessed) return;
  game.financialsProcessed = true;

  const homeTeam = state.teams[game.homeTeamId];
  const awayTeam = state.teams[game.awayTeamId];
  if (!homeTeam || !awayTeam) return;

  const homeWon = game.homeScore > game.awayScore;
  const isUserHome = homeTeam.id === state.userTeamId;
  const isUserAway = awayTeam.id === state.userTeamId;

  // 1. Home Gate & Concessions Revenue for the home club
  const homeFanApproval = isUserHome
    ? state.pulse.fanApproval
    : clampNum(
        62 +
          ((homeTeam.wins + homeTeam.losses > 0
            ? homeTeam.wins / (homeTeam.wins + homeTeam.losses)
            : 0.5) -
            0.5) *
            45,
        35,
        92,
      );

  const proj = projectBallparkAttendance(
    homeTeam,
    homeFanApproval,
    undefined,
    state.currentDayIndex,
    isUserHome ? state.pulse?.departureDemandPenaltyUntilDay : undefined,
  );
  // Honor live Game Day attendance if already recorded on this game; otherwise compute deterministically
  const computedAtt =
    typeof game.attendance === 'number' &&
    Number.isFinite(game.attendance) &&
    game.attendance >= 0
      ? {
          attendance: Math.min(proj.capacity, Math.round(game.attendance)),
          stadiumCapacity: proj.capacity,
          attendancePct: clampNum(
            Math.round(
              (Math.min(proj.capacity, Math.round(game.attendance)) /
                Math.max(1, proj.capacity)) *
                100,
            ),
            0,
            100,
          ),
        }
      : computeGameAttendance(state, {
          gameId: game.id,
          dayIndex: game.dayIndex,
          dateStr: game.dateStr,
          homeTeam,
          awayTeam,
          isPostseason: Boolean(game.isPostseason),
          isAllStar: Boolean(game.isAllStar),
          seriesLabel: game.seriesLabel,
        });
  const actualAttendance = computedAtt.attendance;
  game.attendance = actualAttendance;
  game.stadiumCapacity = computedAtt.stadiumCapacity;
  game.attendancePct = computedAtt.attendancePct;

  const suiteMult = 1 + ((homeTeam.ballparkState.facilities.seating ?? 1) - 1) * 0.04;
  const gateRev = round2(
    (actualAttendance * homeTeam.ballparkState.ticketPrice * suiteMult) /
      1_000_000,
  );
  const concessionsRev = round2(
    (actualAttendance * proj.perFanConcessionsCr) / 1_000_000,
  );

  homeTeam.finances.gateRevenue = round2(
    homeTeam.finances.gateRevenue + gateRev,
  );
  homeTeam.finances.concessionsRevenue = round2(
    homeTeam.finances.concessionsRevenue + concessionsRev,
  );
  homeTeam.finances.cashReserve = round2(
    homeTeam.finances.cashReserve + gateRev + concessionsRev,
  );
  homeTeam.finances.netProfit = round2(
    homeTeam.finances.gateRevenue +
      homeTeam.finances.concessionsRevenue -
      homeTeam.finances.payrollExpense -
      homeTeam.finances.facilityUpkeep -
      (homeTeam.finances.scoutingSpend ?? 0),
  );

  homeTeam.ballparkState.homeGamesPlayed += 1;
  homeTeam.ballparkState.totalAttendance += actualAttendance;
  homeTeam.ballparkState.recentHomeGames = [
    {
      dayIndex: game.dayIndex,
      dateStr: game.dateStr,
      opponentCode: awayTeam.code,
      attendance: actualAttendance,
      capacity: proj.capacity,
      ticketPrice: homeTeam.ballparkState.ticketPrice,
      gateRev,
      concessionsRev,
      won: homeWon,
    },
    ...homeTeam.ballparkState.recentHomeGames,
  ].slice(0, 12);

  // 2. User Franchise Pulse updates for their game
  if (isUserHome || isUserAway) {
    const userTeam = state.teams[state.userTeamId];
    const oppTeam = isUserHome ? awayTeam : homeTeam;
    const userWon = isUserHome ? homeWon : !homeWon;
    let fanDelta = userWon ? (isUserHome ? 2 : 1) : isUserHome ? -2 : -1;
    let moraleDelta = userWon ? 2 : -1;
    let ownerDelta = 0;

    // Streak momentum
    if (userTeam.streakType === 'W' && userTeam.streakCount >= 3) {
      fanDelta += 1;
      moraleDelta += 1;
      if (userTeam.streakCount % 3 === 0) ownerDelta += 1;
    } else if (userTeam.streakType === 'L' && userTeam.streakCount >= 3) {
      fanDelta -= 1;
      moraleDelta -= 2;
      if (userTeam.streakCount % 3 === 0) ownerDelta -= 1;
    }

    // Highlight excitement
    if (userWon && game.highlights.includes('WALK-OFF')) {
      fanDelta += 2;
      moraleDelta += 1;
    } else if (userWon && game.highlights.includes('SHUTOUT')) {
      fanDelta += 1;
    }

    // Ticket price fairness on home games
    if (isUserHome && proj.fanPressureDeltaPerHomeGame !== 0) {
      fanDelta += proj.fanPressureDeltaPerHomeGame;
    }

    // Jumbotron / Scoreboard accelerates Fan Confidence growth on wins & home energy
    const userScoreboardLvl = userTeam.ballparkState?.facilities?.scoreboard ?? 1;
    if (userWon && userScoreboardLvl >= 2 && fanDelta > 0) {
      const bonusChance = (userScoreboardLvl - 1) * 0.14;
      if ((isUserHome && userScoreboardLvl >= 5) || Math.random() < bonusChance) {
        fanDelta += 1;
      }
    }

    // Pitcher workload care
    if (maxUserPitcherPitches >= 118) {
      moraleDelta -= 1;
    }

    const shouldLog =
      game.highlights.includes('WALK-OFF') ||
      (userTeam.streakCount >= 3 && userTeam.streakCount % 3 === 0) ||
      (isUserHome && proj.fanPressureDeltaPerHomeGame <= -2) ||
      (userTeam.wins + userTeam.losses) % 5 === 0 ||
      userTeam.wins + userTeam.losses <= 3;

    let summary: string | undefined;
    if (shouldLog) {
      if (userWon && game.highlights.includes('WALK-OFF')) {
        summary = `Walk-off win vs ${oppTeam.code} electrified ${homeTeam.ballparkState.name}!`;
      } else if (userTeam.streakType === 'W' && userTeam.streakCount >= 3) {
        summary = `${userTeam.streakCount}-game win streak lifts clubhouse morale & fan buzz.`;
      } else if (userTeam.streakType === 'L' && userTeam.streakCount >= 3) {
        summary = `${userTeam.streakCount}-game skid dampens fan enthusiasm & clubhouse mood.`;
      } else if (isUserHome && proj.fanPressureDeltaPerHomeGame <= -2) {
        summary = `Fans voiced frustration over steep ${formatTicketCr(homeTeam.ballparkState.ticketPrice)} ticket prices (${formatAttendance(actualAttendance)} draw).`;
      } else {
        summary = `${userWon ? 'Win' : 'Loss'} ${isUserHome ? 'vs' : 'at'} ${oppTeam.code} (${isUserHome ? game.homeScore : game.awayScore}-${isUserHome ? game.awayScore : game.homeScore})${isUserHome ? ` · Crowd ${formatAttendance(actualAttendance)}` : ''}.`;
      }
    }

    applyPulseDelta(state, {
      fan: fanDelta,
      morale: moraleDelta,
      owner: ownerDelta,
      category: 'GAME',
      summary,
      dateStr: game.dateStr,
    });
  }
}

export function processDailyLeagueOperatingCosts(
  state: SeasonState,
  dateStr: string,
): void {
  if (state.phase !== 'REGULAR') return;
  const seasonDays = Math.max(170, state.calendarDays.length);

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;
    const annualPayroll = getTeamPayroll(team) + getTeamStaffAnnualPayroll(team);
    const annualUpkeep = getAnnualFacilityUpkeepM(team.ballparkState);
    const dailyPayroll = annualPayroll / seasonDays;
    const dailyUpkeep = annualUpkeep / seasonDays;

    team.finances.payrollExpense = round2(
      team.finances.payrollExpense + dailyPayroll,
    );
    team.finances.facilityUpkeep = round2(
      team.finances.facilityUpkeep + dailyUpkeep,
    );
    team.finances.cashReserve = round2(
      team.finances.cashReserve - dailyPayroll - dailyUpkeep,
    );
    team.finances.netProfit = round2(
      team.finances.gateRevenue +
        team.finances.concessionsRevenue -
        team.finances.payrollExpense -
        team.finances.facilityUpkeep -
        (team.finances.scoutingSpend ?? 0),
    );
  }

  // Periodic weekly Owner Approval check based on budget discipline, profit, cash & win pace
  if (state.currentDayIndex > 0 && state.currentDayIndex % 7 === 0) {
    const userTeam = state.teams[state.userTeamId];
    if (!userTeam) return;
    const payroll = getTeamPayroll(userTeam);
    const overBudget = payroll - userTeam.finances.salaryBudget;
    const gamesPlayed = userTeam.wins + userTeam.losses;
    const winPct = gamesPlayed > 0 ? userTeam.wins / gamesPlayed : 0.5;
    const targetWinPct =
      userTeam.finances.marketTier === 'Large'
        ? 0.54
        : userTeam.finances.marketTier === 'Mid'
          ? 0.5
          : 0.465;

    let ownerDelta = 0;
    let note = '';

    if (overBudget > 8) {
      ownerDelta -= 3;
      note = `Payroll exceeds budget by ${formatCreditsM(overBudget)}; ownership urges discipline.`;
    } else if (overBudget > 0.2) {
      ownerDelta -= 1;
      note = `Payroll is slightly over the ${formatCreditsM(userTeam.finances.salaryBudget)} budget.`;
    } else if (userTeam.finances.netProfit >= 2) {
      ownerDelta += 2;
      note = `Healthy operating surplus (${formatCreditsM(userTeam.finances.netProfit, true)}) pleases ownership.`;
    } else if (userTeam.finances.netProfit < -10 || userTeam.finances.cashReserve < 0) {
      ownerDelta -= 2;
      note = `Negative cash flow (${formatCreditsM(userTeam.finances.netProfit)}) draws ownership scrutiny.`;
    }

    if (gamesPlayed >= 14) {
      if (winPct >= targetWinPct + 0.05) {
        ownerDelta += 2;
        if (!note) note = `Strong ${userTeam.wins}-${userTeam.losses} pace beats market expectations.`;
      } else if (winPct <= targetWinPct - 0.07) {
        ownerDelta -= 2;
        if (!note) note = `Slow ${userTeam.wins}-${userTeam.losses} start trails ownership expectations.`;
      }
    }

    if (ownerDelta !== 0) {
      applyPulseDelta(state, {
        owner: ownerDelta,
        category: 'FINANCE',
        summary: note || `Weekly financial review completed.`,
        dateStr,
      });
    }
  }
}

// ============================================================================
// DYNAMIC CONTRACT DEMAND & MULTI-ROUND NEGOTIATION ENGINE
// ============================================================================

export function computePlayerContractDemand(
  player: Player,
  team: Team,
  pulse: FranchisePulse,
  isFreeAgent: boolean,
): PlayerContractDemand {
  const isPitcher =
    player.role === 'SP' || player.role === 'RP' || player.role === 'CL';

  // 1. Baseline valuation from OVR + Role
  let askSalary = computeRawBaseSalaryM(player) * 1.08;

  // 2. Age Factor (Length preference & AAV curve)
  let askedYears = 3;
  let ageFactorNote = '';
  if (player.age <= 25) {
    askedYears = player.overall >= 76 ? 5 : 4;
    askSalary *= 1.03;
    ageFactorNote = `Age ${player.age} youth upside — values ${askedYears}-yr long-term security`;
  } else if (player.age <= 30) {
    askedYears = player.overall >= 80 ? 5 : 4;
    askSalary *= 1.12;
    ageFactorNote = `Age ${player.age} prime years — commands peak annual salary`;
  } else if (player.age <= 32) {
    askedYears = 3;
    askSalary *= 0.96;
    ageFactorNote = `Age ${player.age} veteran — seeks 2–3 yr competitive deal`;
  } else {
    askedYears = player.age >= 35 ? 1 : 2;
    askSalary *= player.age >= 35 ? 0.72 : 0.84;
    ageFactorNote = `Age ${player.age} seasoned vet — prefers short ${askedYears}-yr pact at modest AAV`;
  }

  // 3. Live Current Season Performance Modifier
  let perfMult = 1.0;
  let perfFactorNote = 'Pre-season / early sample — valued on scouting profile';

  if (!isPitcher) {
    const b = player.batting;
    const pa = b.pa > 0 ? b.pa : b.ab + b.bb;
    if (pa >= 20 && b.ab > 0) {
      const avg = b.h / b.ab;
      const singles = Math.max(0, b.h - b.doubles - b.triples - b.hr);
      const slg = (singles + 2 * b.doubles + 3 * b.triples + 4 * b.hr) / b.ab;
      const obp = (b.h + b.bb) / Math.max(1, pa);
      const ops = obp + slg;
      const sampleWeight = Math.min(1, pa / 160);
      // Average PLB OPS ~.725; > .840 surges demand, < .630 lowers demand
      const opsDelta = (ops - 0.73) * 1.05;
      const hrPaceBoost = (b.hr / Math.max(1, b.g)) * 0.45;
      perfMult = clampNum(
        1 + (opsDelta + hrPaceBoost) * sampleWeight,
        0.74,
        1.38,
      );
      const avgStr = avg >= 1 ? '1.000' : avg.toFixed(3).replace(/^0/, '');
      const opsStr = ops >= 1 ? ops.toFixed(3) : ops.toFixed(3).replace(/^0/, '');
      if (perfMult >= 1.08) {
        perfFactorNote = `Hot season (${avgStr} AVG, ${b.hr} HR, ${opsStr} OPS) boosts asking price`;
      } else if (perfMult <= 0.92) {
        perfFactorNote = `Cold stretch (${avgStr} AVG, ${opsStr} OPS) softens asking price`;
      } else {
        perfFactorNote = `Steady production (${avgStr} AVG, ${b.hr} HR, ${b.rbi} RBI) holds steady value`;
      }
    }
  } else {
    const p = player.pitching;
    if (p.outs >= 15) {
      const era = (p.er * 27) / p.outs;
      const kPer9 = (p.so * 27) / p.outs;
      const sampleWeight = Math.min(1, p.outs / 150);
      const eraDelta = (3.95 - era) * 0.14;
      const kBoost = (kPer9 - 8.2) * 0.025;
      perfMult = clampNum(
        1 + (eraDelta + kBoost) * sampleWeight,
        0.72,
        1.38,
      );
      if (perfMult >= 1.08) {
        perfFactorNote = `Dominant season (${era.toFixed(2)} ERA, ${p.w}-${p.l}, ${p.so} SO) raises market value`;
      } else if (perfMult <= 0.92) {
        perfFactorNote = `Elevated ${era.toFixed(2)} ERA lowers leverage in talks`;
      } else {
        perfFactorNote = `Reliable ${era.toFixed(2)} ERA (${p.so} SO) supports market ask`;
      }
    }
  }
  askSalary *= perfMult;

  // 4. Market Scarcity, All-Star Status & Club Context
  const scarcePos =
    player.position === 'C' ||
    player.position === 'SS' ||
    player.position === 'CF' ||
    player.position === 'SP' ||
    player.position === 'CL';
  if (scarcePos) askSalary *= 1.06;
  if (player.isAllStar) askSalary *= 1.14;
  if (isFreeAgent) askSalary *= 1.05; // open market bidding premium

  const teamGames = team.wins + team.losses;
  const teamWinPct = teamGames > 0 ? team.wins / teamGames : 0.5;
  const clubAppeal =
    (pulse.teamMorale - 65) * 0.002 +
    (pulse.fanApproval - 65) * 0.0015 +
    (teamWinPct - 0.5) * 0.12;
  // High morale / winning club gets slight discount; unhappy clubhouse costs extra
  askSalary *= clampNum(1 - clubAppeal, 0.91, 1.12);

  askSalary = round1(clampNum(askSalary, 0.9, 38.0));

  let marketDemand: MarketDemandLevel = 'Moderate';
  if (
    player.overall >= 80 ||
    player.isAllStar ||
    perfMult >= 1.14 ||
    (scarcePos && player.overall >= 75)
  ) {
    marketDemand = 'High';
  } else if (player.overall < 67 && perfMult < 1.02) {
    marketDemand = 'Low';
  }

  const contextParts: string[] = [];
  if (player.isAllStar) contextParts.push('All-Star selection');
  if (scarcePos) contextParts.push(`${player.position} scarcity`);
  if (clubAppeal >= 0.03) {
    contextParts.push(`strong ${team.code} clubhouse & fan buzz (-discount)`);
  } else if (clubAppeal <= -0.03) {
    contextParts.push(`club morale/record adds premium`);
  } else {
    contextParts.push(`balanced ${team.code} club context`);
  }

  return {
    askedSalary: askSalary,
    askedYears: clampNum(askedYears, 1, 6),
    marketDemand,
    ageFactorNote,
    perfFactorNote,
    contextNote: contextParts.join(' · '),
  };
}

export interface OfferEvaluationResult {
  accepted: boolean;
  walkedAway: boolean;
  mood: NegotiationMood;
  likelihoodPct: number;
  patienceCost: number;
  counterSalary: number;
  counterYears: number;
  feedbackText: string;
}

export function previewOfferLikelihood(
  player: Player,
  demand: PlayerContractDemand,
  offeredSalary: number,
  offeredYears: number,
  pulse: FranchisePulse,
): {likelihoodPct: number; mood: NegotiationMood} {
  const aavRatio = offeredSalary / Math.max(0.5, demand.askedSalary);
  const yrDiff = offeredYears - demand.askedYears;

  // Age-sensitive term score: young players love extra years; vets penalize overly long deals less or prefer short
  let termAdj = 0;
  if (yrDiff === 0) {
    termAdj = 0.03;
  } else if (player.age <= 26) {
    termAdj = yrDiff > 0 ? Math.min(0.06, yrDiff * 0.025) : yrDiff * 0.055;
  } else if (player.age >= 33) {
    termAdj = yrDiff < 0 ? -Math.abs(yrDiff) * 0.03 : -yrDiff * 0.02;
  } else {
    termAdj = -Math.abs(yrDiff) * 0.038;
  }

  const moraleAdj = (pulse.teamMorale - 65) * 0.0012;
  const composite = aavRatio + termAdj + moraleAdj;

  const likelihoodPct = Math.round(
    clampNum((composite - 0.72) / 0.32, 0, 1) * 100,
  );
  let mood: NegotiationMood = 'Reluctant';
  if (composite >= 0.99) mood = 'Eager';
  else if (composite >= 0.88) mood = 'Considering';
  else mood = 'Reluctant';

  return {likelihoodPct, mood};
}

function buildPlayerStatSnippet(player: Player): string {
  const isPitcher =
    player.role === 'SP' || player.role === 'RP' || player.role === 'CL';
  if (!isPitcher) {
    const b = player.batting;
    if (b.ab >= 15) {
      const avg = (b.h / b.ab).toFixed(3).replace(/^0/, '');
      return `batting ${avg} with ${b.hr} HR and ${b.rbi} RBI`;
    }
    return `bringing ${player.overall} OVR (${player.contact} CON / ${player.power} PWR)`;
  }
  const p = player.pitching;
  if (p.outs >= 15) {
    const era = ((p.er * 27) / p.outs).toFixed(2);
    return `posting a ${era} ERA with ${p.so} SO`;
  }
  return `bringing ${player.overall} OVR (${player.velocity} VELO)`;
}

export function evaluateContractOffer(
  player: Player,
  demand: PlayerContractDemand,
  offeredSalary: number,
  offeredYears: number,
  patienceLeft: number,
  pulse: FranchisePulse,
): OfferEvaluationResult {
  const preview = previewOfferLikelihood(
    player,
    demand,
    offeredSalary,
    offeredYears,
    pulse,
  );
  const aavRatio = offeredSalary / Math.max(0.5, demand.askedSalary);
  const statSnippet = buildPlayerStatSnippet(player);

  // Acceptance check
  const acceptThreshold =
    demand.marketDemand === 'High'
      ? 92
      : demand.marketDemand === 'Low'
        ? 82
        : 87;

  if (
    preview.likelihoodPct >= acceptThreshold ||
    (preview.likelihoodPct >= acceptThreshold - 10 &&
      Math.random() * 100 < preview.likelihoodPct - 8)
  ) {
    return {
      accepted: true,
      walkedAway: false,
      mood: 'Accepted',
      likelihoodPct: 100,
      patienceCost: 0,
      counterSalary: offeredSalary,
      counterYears: offeredYears,
      feedbackText: `"Deal! ${formatSalaryM(offeredSalary)} over ${offeredYears} ${offeredYears === 1 ? 'yr' : 'yrs'} shows real commitment. Ready to help this club win."`,
    };
  }

  // Insulting lowball check
  const severeLowball = aavRatio < 0.72;
  const patienceCost = severeLowball ? 2 : 1;
  const remainingAfter = patienceLeft - patienceCost;

  // Player softens counter slightly if offer was respectful (>= 82% of ask)
  const counterSalary = round1(
    Math.max(
      offeredSalary + 0.3,
      aavRatio >= 0.85
        ? demand.askedSalary * 0.96
        : demand.askedSalary * 0.985,
    ),
  );
  const counterYears = demand.askedYears;

  if (remainingAfter <= 0) {
    return {
      accepted: false,
      walkedAway: true,
      mood: 'Walked Away',
      likelihoodPct: preview.likelihoodPct,
      patienceCost,
      counterSalary,
      counterYears,
      feedbackText: severeLowball
        ? `"That offer of ${formatSalaryM(offeredSalary)} isn't close to market value. At ${player.age} and ${statSnippet}, I'm pausing talks for now."`
        : `"We're still too far apart on ${formatSalaryM(counterSalary)} over ${counterYears} yrs. Let's revisit talks later in the season."`,
    };
  }

  let feedbackText = '';
  if (severeLowball) {
    feedbackText = `"Respectfully, ${formatSalaryM(offeredSalary)} is well below my market. At ${player.age} and ${statSnippet}, I need closer to ${formatSalaryM(counterSalary)} over ${counterYears} ${counterYears === 1 ? 'yr' : 'yrs'}."`;
  } else if (offeredYears !== demand.askedYears && aavRatio >= 0.9) {
    feedbackText = `"The annual rate of ${formatSalaryM(offeredSalary)} is competitive, but at age ${player.age} I'm really targeting ${counterYears} ${counterYears === 1 ? 'year' : 'years'} around ${formatSalaryM(counterSalary)}."`;
  } else {
    feedbackText = `"At ${player.age} and ${statSnippet}, ${demand.marketDemand.toLowerCase()} market demand puts my value closer to ${formatSalaryM(counterSalary)} over ${counterYears} ${counterYears === 1 ? 'yr' : 'yrs'}."`;
  }

  return {
    accepted: false,
    walkedAway: false,
    mood: preview.mood,
    likelihoodPct: preview.likelihoodPct,
    patienceCost,
    counterSalary,
    counterYears,
    feedbackText,
  };
}

// ============================================================================
// FRANCHISE ACTIONS (EXTEND, SIGN FA + RELEASE, UPGRADE FACILITY, TICKET PRICE)
// ============================================================================

export function applyContractExtension(
  state: SeasonState,
  playerId: string,
  salaryM: number,
  years: number,
  demand: PlayerContractDemand,
): {ok: boolean; message: string} {
  const team = state.teams[state.userTeamId];
  if (!team) return {ok: false, message: 'Club not found.'};
  const player =
    team.roster.find((p) => p.id === playerId) ??
    team.minorRoster?.find((p) => p.id === playerId);
  if (!player) return {ok: false, message: 'Player not found on roster.'};

  const ext = appendPlayerContractExtension(
    player,
    salaryM,
    years,
    state.year,
    state.currentDayIndex,
  );

  // Evaluate future payroll discipline in the season the extension kicks in (active season payroll stays unchanged!)
  const kickInYearPayroll = getTeamPayrollForOffset(team, ext.baseYears);
  const overBudgetAtKickIn = kickInYearPayroll - team.finances.salaryBudget;
  const generous = salaryM >= demand.askedSalary * 1.03;
  const isOverpayVeteran =
    player.age >= 32 && salaryM >= Math.max(10.0, demand.askedSalary * 1.12);

  player.morale = clampNum((player.morale ?? 65) + (generous ? 14 : 10), 10, 100);
  if (isOverpayVeteran) {
    player.badContractFlag = true;
    applyPlayerFanSentimentDelta(player, -8);
  } else if (isFanFavoritePlayer(player)) {
    applyPlayerFanSentimentDelta(player, 6);
  } else {
    applyPlayerFanSentimentDelta(player, 3);
  }

  const fanDelta = isOverpayVeteran
    ? -4
    : isFanFavoritePlayer(player)
      ? 6
      : player.overall >= 80 || player.isAllStar
        ? 4
        : player.overall >= 72
          ? 2
          : 1;
  const moraleDelta = generous ? 4 : 2;
  const ownerDelta =
    overBudgetAtKickIn > 6
      ? -4
      : overBudgetAtKickIn > 0.2
        ? -2
        : salaryM <= demand.askedSalary
          ? 2
          : 0;

  const summary =
    ext.baseYears > 0
      ? `Extended ${player.name} (+${ext.extYears}y @ ${formatCreditsM(ext.extSalaryM)}/yr starting ${ext.startsYear}; ${state.year} stays ${formatCreditsM(ext.baseCurrentSalaryM)}, ${ext.totalYearsRemaining}y total).`
      : `Signed ${player.name} (${formatCreditsM(ext.extSalaryM)} / ${ext.extYears}y).`;
  applyPulseDelta(state, {
    fan: fanDelta,
    morale: moraleDelta,
    owner: ownerDelta,
    category: 'CONTRACT',
    summary,
  });
  state.lastSimSummary = summary;
  return {ok: true, message: summary};
}

export function applyFreeAgentSigning(
  state: SeasonState,
  freeAgentId: string,
  salaryM: number,
  years: number,
  releasePlayerId?: string,
): {ok: boolean; message: string} {
  const team = state.teams[state.userTeamId];
  if (!team) return {ok: false, message: 'Club not found.'};
  const faIdx = state.freeAgents.findIndex((p) => p.id === freeAgentId);
  if (faIdx < 0) return {ok: false, message: 'Free agent no longer available.'};

  const signedCand = state.freeAgents[faIdx];
  let releasedPlayer: Player | null = null;
  let vacatedRotationSlot: number | null = null;

  if (releasePlayerId) {
    const relIdx = team.roster.findIndex((p) => p.id === releasePlayerId);
    if (relIdx < 0) {
      return {ok: false, message: 'Selected release player not found.'};
    }
    const relCand = team.roster[relIdx];
    const legalityCheck = validateManualProRosterChange(
      team,
      relCand,
      signedCand,
    );
    if (!legalityCheck.ok) {
      return {
        ok: false,
        message:
          legalityCheck.reason ??
          `Pro roster requires at least ${MIN_PRO_HITTERS} hitters and ${MIN_PRO_PITCHERS} pitchers.`,
      };
    }
    releasedPlayer = team.roster.splice(relIdx, 1)[0];
    vacatedRotationSlot = releasedPlayer.rotationSlot;
    releasedPlayer.teamId = 'FA';
    releasedPlayer.level = 'FA';
    releasedPlayer.lineupSlot = null;
    releasedPlayer.rotationSlot = null;
    releasedPlayer.bullpenSlot = null;
    clearPlayerContractForFreeAgency(releasedPlayer, state.year);
    state.freeAgents.push(releasedPlayer);
  }

  const signed = state.freeAgents.splice(faIdx, 1)[0];
  signed.teamId = team.id;
  signed.level = 'PLB';
  signed.restDays = 5;
  signed.morale = clampNum(74 + (salaryM >= 8 ? 8 : 4), 50, 95);
  signed.fanSentiment = clampFanSentiment(
    62 + Math.round(Math.max(0, signed.overall - 68) * 0.9),
  );

  // Ensure a unique jersey number across the uncapped organization (Pro + Minors)
  const usedJerseyNums = new Set<number>([
    ...team.roster.map((p) => p.jerseyNumber),
    ...(team.minorRoster ?? []).map((p) => p.jerseyNumber),
  ]);
  if (usedJerseyNums.has(signed.jerseyNumber)) {
    for (let n = 1; n <= 99; n++) {
      if (!usedJerseyNums.has(n)) {
        signed.jerseyNumber = n;
        break;
      }
    }
  }

  setPlayerFreshContract(
    signed,
    salaryM,
    clampNum(years, 1, 6),
    state.year,
    state.currentDayIndex,
  );

  // Place cleanly into uncapped Pro roster slot without ever converting SP -> RP or breaking 9-man lineup
  const isPitcher = isPitcherPlayerSafe(signed);
  if (!isPitcher) {
    signed.stamina = 100;
    signed.rotationSlot = null;
    signed.bullpenSlot = null;
    const activeStarters = team.roster.filter(
      (p) => !isPitcherPlayerSafe(p) && p.lineupSlot !== null,
    );
    if (activeStarters.length < 9) {
      const usedSlots = new Set(activeStarters.map((p) => p.lineupSlot));
      let freeSlot = 1;
      while (usedSlots.has(freeSlot) && freeSlot <= 9) freeSlot++;
      signed.role = 'STARTER';
      signed.lineupSlot = freeSlot;
    } else {
      signed.role = 'BENCH';
      signed.lineupSlot = null;
    }
    team.roster.push(signed);
    if (vacatedRotationSlot !== null) {
      const extraSp = team.roster
        .filter((p) => p.role === 'SP' && p.rotationSlot === null)
        .sort((a, b) => b.overall - a.overall)[0];
      if (extraSp) {
        extraSp.rotationSlot = vacatedRotationSlot;
        extraSp.bullpenSlot = null;
      }
      normalizePitchingStaffSlotsPreserveRoles(team);
    }
  } else {
    signed.bullpenStamina = 100;
    if (signed.role === 'RP' || signed.role === 'CL') signed.stamina = 100;
    signed.consecutiveDaysPitched = 0;
    signed.lastPitchedDay = -99;
    signed.lastOutingPitches = 0;
    signed.recentPitches3d = 0;
    signed.recentPitchLog = [];
    team.roster.push(signed);
    // Keep a single pinned Closer (CL) if signing a FA closer onto a staff that already has one
    const activeClosers = team.roster.filter((p) => p.role === 'CL');
    if (activeClosers.length > 1) {
      activeClosers.sort((a, b) => b.overall - a.overall);
      for (const extraCl of activeClosers.slice(1)) {
        extraCl.role = 'RP';
        extraCl.position = 'RP';
      }
    }
    assignIncomingPitcherSlot(
      team,
      signed,
      signed.role === 'SP' ? vacatedRotationSlot : null,
    );
    normalizePitchingStaffSlotsPreserveRoles(team);
  }

  syncTeamDefensiveAssignments(team);

  // Fan, Morale & Owner impact
  const newPayroll = getTeamPayroll(team);
  const overBudget = newPayroll - team.finances.salaryBudget;

  let fanDelta = signed.overall >= 80 ? 5 : signed.overall >= 72 ? 3 : 1;
  let moraleDelta = signed.overall >= 76 ? 3 : 1;
  let ownerDelta = overBudget > 6 ? -4 : overBudget > 0.2 ? -2 : 1;

  const releasedBeloved = Boolean(
    releasedPlayer && isFanFavoritePlayer(releasedPlayer),
  );
  const releasedPublicEnemy = Boolean(
    releasedPlayer && isPublicEnemyPlayer(releasedPlayer),
  );

  if (releasedPlayer) {
    if (releasedBeloved) {
      fanDelta -= 14;
      moraleDelta -= 4;
      if (state.pulse) {
        state.pulse.departureDemandPenaltyUntilDay = state.currentDayIndex + 14;
      }
    } else if (releasedPublicEnemy) {
      fanDelta += 5;
      moraleDelta -= 1;
    } else if (releasedPlayer.overall >= 78 || releasedPlayer.isAllStar) {
      fanDelta -= 5;
      moraleDelta -= 4;
    } else if (releasedPlayer.overall >= 70) {
      fanDelta -= 2;
      moraleDelta -= 2;
    } else {
      moraleDelta -= 1;
    }
  }

  const summary =
    releasedPlayer && releasedBeloved
      ? `Fans Outraged as Beloved ${releasedPlayer.name} Departs! Signed FA ${signed.name} (${formatSalaryM(salaryM)}/${years}y) and released ${releasedPlayer.name}.`
      : releasedPlayer
        ? `Signed FA ${signed.name} (${formatSalaryM(salaryM)}/${years}y) and released ${releasedPlayer.name}.`
        : `Signed FA ${signed.name} (${formatSalaryM(salaryM)}/${years}y).`;

  applyPulseDelta(state, {
    fan: fanDelta,
    morale: moraleDelta,
    owner: ownerDelta,
    category: 'CONTRACT',
    summary,
  });
  state.lastSimSummary = summary;
  return {ok: true, message: summary};
}

export function applyNegotiationWalkAway(
  state: SeasonState,
  playerId: string,
  isFreeAgent: boolean,
  wasLowball: boolean,
): void {
  const cooldownDays = wasLowball ? 21 : 12;
  const uTeam = state.teams[state.userTeamId];
  const list = isFreeAgent
    ? state.freeAgents
    : [...(uTeam?.roster ?? []), ...(uTeam?.minorRoster ?? [])];
  const p = list.find((x) => x.id === playerId);
  if (p) {
    p.contract.negotiationCooldownUntilDay =
      state.currentDayIndex + cooldownDays;
  }

  if (wasLowball && !isFreeAgent && p) {
    applyPulseDelta(state, {
      morale: -3,
      fan: p.overall >= 78 ? -2 : 0,
      category: 'CONTRACT',
      summary: `Contract talks with ${p.name} broke down after a low offer (clubhouse morale dipped).`,
    });
  } else if (p) {
    applyPulseDelta(state, {
      morale: isFreeAgent ? 0 : -1,
      category: 'CONTRACT',
      summary: `${p.name} paused contract talks for ${cooldownDays} days.`,
    });
  }
}

export function applyTicketPriceUpdate(
  state: SeasonState,
  newPriceCr: number,
): void {
  const team = state.teams[state.userTeamId];
  if (!team) return;
  const clamped = Math.round(clampNum(newPriceCr, 15, 95));
  const prev = team.ballparkState.ticketPrice;
  if (clamped === prev) return;
  team.ballparkState.ticketPrice = clamped;

  const proj = projectBallparkAttendance(
    team,
    state.pulse.fanApproval,
    clamped,
  );
  // Immediate modest sentiment signal if user slashes or spikes price sharply
  if (clamped - prev >= 12 && proj.fanPressureDeltaPerHomeGame < 0) {
    applyPulseDelta(state, {
      fan: -2,
      owner: 1,
      category: 'BALLPARK',
      summary: `Raised ${team.ballparkState.name} tickets to ${formatTicketCr(clamped)}.`,
    });
  } else if (prev - clamped >= 10 && proj.fanPressureDeltaPerHomeGame >= 0) {
    applyPulseDelta(state, {
      fan: 2,
      category: 'BALLPARK',
      summary: `Lowered ${team.ballparkState.name} tickets to ${formatTicketCr(clamped)} — fans cheer!`,
    });
  }
}

export function applyFacilityUpgrade(
  state: SeasonState,
  key: FacilityKey,
): {ok: boolean; message: string; spec?: FacilitySpec} {
  const team = state.teams[state.userTeamId];
  if (!team) return {ok: false, message: 'Club not found.'};
  const spec = STADIUM_FACILITIES.find((f) => f.key === key);
  if (!spec) return {ok: false, message: 'Facility not found.'};

  const currentLvl = team.ballparkState.facilities[key] ?? 1;
  if (currentLvl >= MAX_FACILITY_LEVEL) {
    return {
      ok: false,
      message: `${spec.name} is already at Max Level ${MAX_FACILITY_LEVEL}.`,
    };
  }
  const cost = getFacilityUpgradeCostM(key, currentLvl);
  if (cost === null) {
    return {ok: false, message: 'Already at max level.'};
  }
  if (team.finances.cashReserve < cost) {
    return {
      ok: false,
      message: `Insufficient Operating Cash Reserve (need ${formatCreditsM(cost)}, have ${formatCreditsM(team.finances.cashReserve)}).`,
    };
  }

  const nextLvl = currentLvl + 1;
  team.finances.cashReserve = round2(team.finances.cashReserve - cost);
  team.finances.upgradeSpend = round2(team.finances.upgradeSpend + cost);
  team.ballparkState.facilities[key] = nextLvl;

  const stageTitle = getFacilityStageTitle(key, nextLvl);
  const seatSuffix =
    key === 'seating'
      ? ` — ${formatAttendance(getCapacityForSeatingLevel(nextLvl))} seats`
      : '';
  const ownerDelta = team.finances.cashReserve >= 6 ? 2 : 0;
  const summary = `Upgraded ${spec.name} to Level ${nextLvl}/${MAX_FACILITY_LEVEL} (${stageTitle}${seatSuffix}) at ${team.ballparkState.name} for ${formatCreditsM(cost)}.`;

  applyPulseDelta(state, {
    fan: spec.fanBoostOnUpgrade,
    morale: spec.moraleBoostOnUpgrade,
    owner: ownerDelta,
    category: 'BALLPARK',
    summary,
  });
  state.lastSimSummary = summary;
  return {ok: true, message: summary, spec};
}

/**
 * Non-destructively migrates saved franchises from legacy 5-level / `surface`
 * facility schemas into the revamped 6-tier (20,000 -> 80,000) 5-category schema.
 */
export function hydrateBallparkState(state: SeasonState): SeasonState {
  for (const team of Object.values(state.teams ?? {})) {
    if (!team?.ballparkState) continue;
    const bp = team.ballparkState;
    const rawFac = (bp.facilities ?? {}) as Record<string, unknown>;
    const legacySurface =
      typeof rawFac.surface === 'number' ? rawFac.surface : undefined;
    const toLvl = (v: unknown, fallback = 1) =>
      typeof v === 'number' && Number.isFinite(v)
        ? clampNum(Math.round(v), 1, MAX_FACILITY_LEVEL)
        : fallback;

    bp.baseCapacity = STADIUM_CAPACITY_TIERS[0];
    bp.facilities = {
      seating: toLvl(rawFac.seating, 1),
      scoreboard: toLvl(rawFac.scoreboard, 1),
      training: toLvl(rawFac.training, 1),
      concessions: toLvl(rawFac.concessions, 1),
      medical: toLvl(rawFac.medical ?? legacySurface, 1),
    };
  }

  if (state.pulse && !state.pulse.ownerMandate) {
    state.pulse.ownerMandate = DEFAULT_OWNER_MANDATE;
  }

  // Existing saves loaded from localStorage should never be blocked by the new-game intro briefing
  if (typeof state.introBriefingSeen !== 'boolean') {
    state.introBriefingSeen = true;
  }

  return state;
}
