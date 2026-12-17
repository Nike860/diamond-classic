import type {
  BattingStats,
  DraftPickAsset,
  DraftPickRecord,
  DraftState,
  MinorLevel,
  MinorStats,
  PitchingStats,
  Player,
  PlayerEthnicity,
  Position,
  ProspectScoutingReadyAlert,
  ProspectScoutingStatus,
  ScoutingGrade,
  SeasonState,
  StaffMember,
  Team,
} from './baseballTypes';
import {
  DRAFT_INTERVIEW_COST_M,
  DRAFT_ORIGIN_SCHOOLS,
  DRAFT_PROSPECTS_RELEASE_DAY_INDEX,
  DRAFT_ROUNDS,
  ETHNIC_NAME_POOLS,
  MIN_PRO_HITTERS,
  MIN_PRO_PITCHERS,
  SEASON_YEAR,
} from './constants';
import {
  computePositionPlayerOverall,
  generatePositionWeightedDefense,
  getSafePlayerDefense,
  syncTeamDefensiveAssignments,
} from './defenseEngine';
import {
  applyPulseDelta,
  clampNum,
  clearPlayerContractForFreeAgency,
  formatCreditsM,
  round1,
  round2,
  setPlayerFreshContract,
} from './franchiseEngine';
import {
  computeStaffModifiers,
  getHeadScoutSpeedProfile,
  getTeamStaffList,
  hashString32,
  HeadScoutSpeedProfile,
  isPlayerInjured,
  recalcPlayerOverall,
} from './staffEngine';
import {createEmptyCareerPlayoffStats} from './utils/playerAccolades';
import {
  isFanFavoritePlayer,
  isPublicEnemyPlayer,
} from './utils/fanSentiment';
import {
  getPitcherStamina,
  hydrateBullpenStaminaOnPlayer,
} from './utils/bullpenFatigue';
import {
  assignIncomingPitcherSlot,
  isPitcherPlayerSafe,
  normalizePitchingStaffSlotsPreserveRoles,
  validateManualProRosterChange,
} from './utils/rosterLegality';
import {
  computePitcherOverall,
  generatePitcherMovement,
  getPitcherMovement,
  LEAGUE_AVG_MOVEMENT,
} from './utils/pitcherRatings';
import {assignDistinctPortraitSeedsForGroup} from './utils/portraitEngine';

// ============================================================================
// SHARED ETHNICITY, NAME, POTENTIAL & EMPTY STAT HELPERS
// ============================================================================

const ETHNICITY_WEIGHTS: Array<{key: PlayerEthnicity; weight: number}> = [
  {key: 'white', weight: 0.34},
  {key: 'hispanic', weight: 0.27},
  {key: 'black', weight: 0.16},
  {key: 'east_asian', weight: 0.14},
  {key: 'south_asian', weight: 0.09},
];

export function pickRandomEthnicity(): PlayerEthnicity {
  const r = Math.random();
  let acc = 0;
  for (const item of ETHNICITY_WEIGHTS) {
    acc += item.weight;
    if (r <= acc) return item.key;
  }
  return 'hispanic';
}

export function randBetweenInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function generateEthnicName(
  ethnicity: PlayerEthnicity,
  usedNames: Set<string>,
): string {
  const pool = ETHNIC_NAME_POOLS[ethnicity];
  for (let i = 0; i < 30; i++) {
    const fn = pool.first[randBetweenInt(0, pool.first.length - 1)];
    const ln = pool.last[randBetweenInt(0, pool.last.length - 1)];
    const full = `${fn} ${ln}`;
    if (!usedNames.has(full)) {
      usedNames.add(full);
      return full;
    }
  }
  const fn = pool.first[randBetweenInt(0, pool.first.length - 1)];
  const ln = pool.last[randBetweenInt(0, pool.last.length - 1)];
  const suffix = randBetweenInt(2, 9);
  const fallback = `${fn} ${ln} ${suffix === 2 ? 'Jr.' : 'II'}`;
  usedNames.add(fallback);
  return fallback;
}

export function createEmptyBatting(): BattingStats {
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

export function createEmptyPitching(): PitchingStats {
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

export function createEmptyMinorStats(): MinorStats {
  return {
    batting: createEmptyBatting(),
    pitching: createEmptyPitching(),
  };
}

export function computePlayerPotential(overall: number, age: number): number {
  const growthHeadroom =
    age <= 20
      ? randBetweenInt(12, 26)
      : age <= 22
        ? randBetweenInt(8, 20)
        : age <= 25
          ? randBetweenInt(3, 12)
          : age <= 28
            ? randBetweenInt(0, 5)
            : 0;
  return Math.round(clampNum(overall + growthHeadroom, Math.max(55, overall), 99));
}

export function computeScoutingGrade(
  potential: number,
  overall: number,
): ScoutingGrade {
  const composite = potential * 0.72 + overall * 0.28;
  if (composite >= 89) return 'A+';
  if (composite >= 84) return 'A';
  if (composite >= 79) return 'A-';
  if (composite >= 74) return 'B+';
  if (composite >= 69) return 'B';
  if (composite >= 64) return 'B-';
  if (composite >= 59) return 'C+';
  return 'C';
}

export function assignJerseyNumber(used: Set<number>, isPitcher: boolean): number {
  const ranges: Array<[number, number]> = isPitcher
    ? [
        [20, 68],
        [11, 99],
      ]
    : [
        [1, 49],
        [50, 99],
      ];
  for (const [min, max] of ranges) {
    for (let attempt = 0; attempt < 25; attempt++) {
      const n = randBetweenInt(min, max);
      if (!used.has(n)) {
        used.add(n);
        return n;
      }
    }
  }
  return randBetweenInt(1, 99);
}

// ============================================================================
// 1. UNIFIED MINOR LEAGUE FARM SYSTEM GENERATOR (ALL 30 ORGANIZATIONS)
// ============================================================================

const MINOR_CLUB_SUFFIXES = [
  'Clippers',
  'Ironbirds',
  'Barons',
  'Rivercats',
  'Redbirds',
  'Tides',
  'Admirals',
  'Hooks',
  'Voyagers',
  'Drillers',
  'Shorebirds',
  'Kernels',
];

export function createMinorClubName(teamCity: string, teamIdx: number): string {
  const suffix = MINOR_CLUB_SUFFIXES[teamIdx % MINOR_CLUB_SUFFIXES.length];
  return `${teamCity} ${suffix}`;
}

type ProspectMaturityBand = 'READY' | 'RISING' | 'YOUNG';

function buildMinorLeaguePlayer(
  id: string,
  teamId: string,
  band: ProspectMaturityBand,
  position: Position,
  role: Player['role'],
  usedNames: Set<string>,
  usedJerseys: Set<number>,
  seasonYear: number,
): Player {
  const isPitcher = role === 'SP' || role === 'RP' || role === 'CL';
  const ethnicity = pickRandomEthnicity();
  const name = generateEthnicName(ethnicity, usedNames);
  const age =
    band === 'READY'
      ? randBetweenInt(22, 26)
      : band === 'RISING'
        ? randBetweenInt(20, 24)
        : randBetweenInt(19, 22);
  const batsRoll = Math.random();
  const bats: 'R' | 'L' | 'S' =
    batsRoll < 0.62 ? 'R' : batsRoll < 0.88 ? 'L' : 'S';
  const throws: 'R' | 'L' = Math.random() < 0.72 ? 'R' : 'L';

  const baseMin = band === 'READY' ? 56 : band === 'RISING' ? 49 : 43;
  const baseMax = band === 'READY' ? 69 : band === 'RISING' ? 62 : 56;

  let contact = 30;
  let power = 26;
  let speed = 38;
  let defense = 55;
  let velocity = 36;
  let control = 32;
  let movement: number | undefined;
  let stamina = 70;
  let overall = 56;

  const bandTierBonus = band === 'READY' ? 4 : band === 'RISING' ? 0 : -4;

  if (!isPitcher) {
    const isCorner =
      position === '1B' ||
      position === '3B' ||
      position === 'LF' ||
      position === 'RF' ||
      position === 'DH';
    const isUpMiddle =
      position === 'CF' || position === 'SS' || position === '2B';
    contact = Math.round(
      clampNum(
        randBetweenInt(baseMin, baseMax) + (isUpMiddle ? 3 : 0),
        34,
        82,
      ),
    );
    power = Math.round(
      clampNum(
        randBetweenInt(baseMin - 2, baseMax + 2) + (isCorner ? 5 : -2),
        30,
        84,
      ),
    );
    speed = Math.round(
      clampNum(
        randBetweenInt(baseMin - 4, baseMax + 4) +
          (isUpMiddle ? 8 : position === 'C' ? -10 : -2),
        28,
        92,
      ),
    );
    defense = generatePositionWeightedDefense(
      position,
      bandTierBonus,
      speed,
      'MILB',
    );
    velocity = randBetweenInt(24, 46);
    control = randBetweenInt(24, 42);
    stamina = randBetweenInt(64, 88);
    overall = Math.min(
      74,
      computePositionPlayerOverall(position, contact, power, speed, defense),
    );
  } else {
    velocity = Math.round(
      clampNum(randBetweenInt(baseMin + 1, baseMax + 4), 40, 86),
    );
    control = Math.round(
      clampNum(randBetweenInt(baseMin - 3, baseMax + 3), 34, 84),
    );
    stamina = role === 'SP' ? randBetweenInt(64, 88) : 100;
    contact = randBetweenInt(22, 38);
    power = randBetweenInt(20, 36);
    speed = randBetweenInt(26, 48);
    defense = generatePositionWeightedDefense(
      position,
      bandTierBonus,
      speed,
      'MILB',
    );
    const movTierOffset = band === 'READY' ? -5 : band === 'RISING' ? -12 : -18;
    movement = generatePitcherMovement(velocity, control, {
      tierOffset: movTierOffset,
    });
    overall = computePitcherOverall(
      {role, velocity, control, movement, stamina},
      {min: 40, max: 74},
    );
  }

  // Give each farm system a couple of genuinely exciting high-ceiling prospects!
  const upsideBoost =
    Math.random() < 0.24
      ? randBetweenInt(18, 30)
      : Math.random() < 0.55
        ? randBetweenInt(10, 19)
        : randBetweenInt(5, 12);
  const potential = Math.round(
    clampNum(overall + upsideBoost, Math.max(60, overall + 3), 96),
  );
  const scoutingGrade = computeScoutingGrade(potential, overall);

  return {
    id,
    teamId,
    name,
    position,
    role,
    age,
    ethnicity,
    jerseyNumber: assignJerseyNumber(usedJerseys, isPitcher),
    portraitSeed: randBetweenInt(1, 9999),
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
    level: 'MILB',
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
    scoutingGrade,
    origin:
      DRAFT_ORIGIN_SCHOOLS[randBetweenInt(0, DRAFT_ORIGIN_SCHOOLS.length - 1)],
    scoutBlurb: buildScoutBlurb(
      position,
      isPitcher,
      contact,
      power,
      speed,
      velocity,
      potential,
    ),
    ...(() => {
      const yrs = randBetweenInt(3, 5);
      const sched = Array.from({length: yrs}, () => 0.8);
      return {
        contract: {
          salary: 0.8,
          yearsRemaining: yrs,
          signedSeason: seasonYear,
          salarySchedule: sched,
        },
        salarySchedule: [...sched],
      };
    })(),
    batting: createEmptyBatting(),
    pitching: createEmptyPitching(),
    minorStats: createEmptyMinorStats(),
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
    },
    careerPlayoffs: createEmptyCareerPlayoffStats(),
    seasonsPlayed: 0,
    primaryTeamId: teamId,
    teamGamesMap: {},
    debutYear: seasonYear,
    awards: {mvps: 0, cyYoungs: 0, allStars: 0, titles: 0, championships: 0},
  };
}

export function generateInitialMinorRosterForTeam(
  teamId: string,
  usedNames: Set<string>,
  seasonYear: number,
): Player[] {
  const usedJerseys = new Set<number>();
  // 13 minor leaguers on the club's unified Minor League roster (8 hitters + 5 pitchers)
  const blueprint: Array<{
    band: ProspectMaturityBand;
    pos: Position;
    role: Player['role'];
  }> = [
    // PLB-ready call-up candidates
    {band: 'READY', pos: 'SS', role: 'BENCH'},
    {band: 'READY', pos: 'CF', role: 'BENCH'},
    {band: 'READY', pos: '1B', role: 'BENCH'},
    {band: 'READY', pos: 'SP', role: 'SP'},
    {band: 'READY', pos: 'RP', role: 'RP'},
    // Rising prospects
    {band: 'RISING', pos: 'C', role: 'BENCH'},
    {band: 'RISING', pos: '3B', role: 'BENCH'},
    {band: 'RISING', pos: 'RF', role: 'BENCH'},
    {band: 'RISING', pos: 'SP', role: 'SP'},
    // Young high-upside farm talent
    {band: 'YOUNG', pos: '2B', role: 'BENCH'},
    {band: 'YOUNG', pos: 'LF', role: 'BENCH'},
    {band: 'YOUNG', pos: 'SP', role: 'SP'},
    {band: 'YOUNG', pos: 'RP', role: 'RP'},
  ];

  return blueprint.map((b, idx) =>
    buildMinorLeaguePlayer(
      `${teamId}_milb_${idx + 1}`,
      teamId,
      b.band,
      b.pos,
      b.role,
      usedNames,
      usedJerseys,
      seasonYear,
    ),
  );
}

// ============================================================================
// 2. FIRST-YEAR PLAYER DRAFT PROSPECT POOL GENERATOR (148 PROSPECTS)
// ============================================================================

function buildScoutBlurb(
  pos: Position,
  isPitcher: boolean,
  contact: number,
  power: number,
  speed: number,
  velocity: number,
  potential: number,
): string {
  if (isPitcher) {
    if (velocity >= 72 && potential >= 86) {
      return `Electric upper-90s fastball with sharp late break; projects as a front-of-rotation ${pos}.`;
    }
    if (velocity >= 65) {
      return `Live arm with repeatable delivery and crisp command across all quadrants.`;
    }
    if (potential >= 82) {
      return `Projectable frame with smooth mechanics and high-spin secondary pitch upside.`;
    }
    return `Polished strike-thrower who attacks the zone and induces weak ground contact.`;
  }
  if (power >= 68 && contact >= 62) {
    return `Middle-of-the-order bat with loud gap-to-gap power and disciplined plate approach.`;
  }
  if (speed >= 72) {
    return `Dynamic table-setter with plus-plus range at ${pos} and disruptive basepath speed.`;
  }
  if (contact >= 66) {
    return `Advanced bat-to-ball feel with quick hands and line-drive spray to all fields.`;
  }
  if (power >= 65) {
    return `Raw pull-side loft and big exit velocity; high home-run ceiling as approach matures.`;
  }
  return `Well-rounded ${pos} prospect with steady fundamentals and strong everyday upside.`;
}

export function createEmptyUpcomingDraft(
  year: number,
  dayIndex: number,
  dateStr: string,
  prospectsReleaseDayIndex = DRAFT_PROSPECTS_RELEASE_DAY_INDEX,
  prospectsReleaseDateStr = `${year}-05-10`,
): DraftState {
  return {
    year,
    dayIndex,
    dateStr,
    totalRounds: DRAFT_ROUNDS,
    status: 'UPCOMING',
    prospectsPopulated: false,
    prospectsReleaseDayIndex,
    prospectsReleaseDateStr,
    draftOrder: [],
    currentPickIndex: 0,
    prospects: [],
    scoutingQueue: [],
    picks: [],
  };
}

export function generateDraftProspectsPool(
  usedNames: Set<string>,
  year: number,
): Player[] {
  // 148 prospects balanced across C, 1B, 2B, 3B, SS, LF, CF, RF, SP, RP
  const posPool: Array<{pos: Position; role: Player['role']; count: number}> = [
    {pos: 'SP', role: 'SP', count: 32},
    {pos: 'RP', role: 'RP', count: 16},
    {pos: 'SS', role: 'BENCH', count: 15},
    {pos: 'CF', role: 'BENCH', count: 14},
    {pos: 'C', role: 'BENCH', count: 12},
    {pos: '3B', role: 'BENCH', count: 12},
    {pos: 'RF', role: 'BENCH', count: 12},
    {pos: 'LF', role: 'BENCH', count: 12},
    {pos: '2B', role: 'BENCH', count: 12},
    {pos: '1B', role: 'BENCH', count: 11},
  ];

  // Tier mix ensures exciting top-10 blue-chips, strong Round 1-2 starters, and sleeper gems in Rounds 3-4
  const prospects: Player[] = [];
  let seq = 0;

  for (const bucket of posPool) {
    for (let i = 0; i < bucket.count; i++) {
      seq++;
      const isPitcher = bucket.role === 'SP' || bucket.role === 'RP';
      const ethnicity = pickRandomEthnicity();
      const name = generateEthnicName(ethnicity, usedNames);
      const age = randBetweenInt(18, 22);
      const isPrep = age <= 19;
      const batsRoll = Math.random();
      const bats: 'R' | 'L' | 'S' =
        batsRoll < 0.58 ? 'R' : batsRoll < 0.86 ? 'L' : 'S';
      const throws: 'R' | 'L' = Math.random() < 0.7 ? 'R' : 'L';

      // Prospect talent tier
      const tierRoll = Math.random();
      const tier =
        tierRoll < 0.1
          ? 'BLUECHIP'
          : tierRoll < 0.34
            ? 'FIRST_ROUND'
            : tierRoll < 0.68
              ? 'MID_ROUND'
              : 'SLEEPER';

      const baseOvr =
        tier === 'BLUECHIP'
          ? isPrep
            ? randBetweenInt(55, 65)
            : randBetweenInt(62, 71)
          : tier === 'FIRST_ROUND'
            ? isPrep
              ? randBetweenInt(50, 60)
              : randBetweenInt(56, 66)
            : tier === 'MID_ROUND'
              ? randBetweenInt(47, 58)
              : randBetweenInt(43, 54);

      const potential =
        tier === 'BLUECHIP'
          ? randBetweenInt(89, 99)
          : tier === 'FIRST_ROUND'
            ? randBetweenInt(80, 91)
            : tier === 'MID_ROUND'
              ? randBetweenInt(69, 82)
              : randBetweenInt(57, 74);

      let contact = 30;
      let power = 26;
      let speed = 38;
      let defense = 54;
      let velocity = 36;
      let control = 32;
      let movement: number | undefined;
      let stamina = 72;
      let overall = baseOvr;

      const draftTierBonus =
        tier === 'BLUECHIP'
          ? 7
          : tier === 'FIRST_ROUND'
            ? 3
            : tier === 'MID_ROUND'
              ? -1
              : -5;

      if (!isPitcher) {
        const isCorner =
          bucket.pos === '1B' ||
          bucket.pos === '3B' ||
          bucket.pos === 'LF' ||
          bucket.pos === 'RF';
        const isUpMiddle =
          bucket.pos === 'CF' || bucket.pos === 'SS' || bucket.pos === '2B';
        contact = Math.round(
          clampNum(baseOvr + randBetweenInt(-7, 9) + (isUpMiddle ? 3 : 0), 34, 82),
        );
        power = Math.round(
          clampNum(
            baseOvr + randBetweenInt(-9, 11) + (isCorner ? 6 : -3),
            30,
            84,
          ),
        );
        speed = Math.round(
          clampNum(
            baseOvr +
              randBetweenInt(-10, 12) +
              (isUpMiddle ? 9 : bucket.pos === 'C' ? -12 : -2),
            26,
            95,
          ),
        );
        defense = generatePositionWeightedDefense(
          bucket.pos,
          draftTierBonus,
          speed,
          'DRAFT',
        );
        velocity = randBetweenInt(25, 48);
        control = randBetweenInt(24, 42);
        stamina = randBetweenInt(66, 90);
        overall = Math.min(
          74,
          computePositionPlayerOverall(bucket.pos, contact, power, speed, defense),
        );
      } else {
        velocity = Math.round(
          clampNum(baseOvr + randBetweenInt(-4, 11), 42, 88),
        );
        control = Math.round(
          clampNum(baseOvr + randBetweenInt(-7, 9), 34, 86),
        );
        stamina = bucket.role === 'SP' ? randBetweenInt(64, 90) : 100;
        contact = randBetweenInt(22, 36);
        power = randBetweenInt(20, 34);
        speed = randBetweenInt(26, 48);
        defense = generatePositionWeightedDefense(
          bucket.pos,
          draftTierBonus,
          speed,
          'DRAFT',
        );
        movement = generatePitcherMovement(velocity, control, {
          tierOffset: baseOvr - LEAGUE_AVG_MOVEMENT,
        });
        overall = computePitcherOverall(
          {role: bucket.role, velocity, control, movement, stamina},
          {min: 42, max: 73},
        );
      }

      const finalPotential = Math.round(
        clampNum(Math.max(potential, overall + 6), 56, 99),
      );
      const originPool = isPrep
        ? DRAFT_ORIGIN_SCHOOLS.filter(
            (s) => s.includes('Prep') || s.includes('Academy'),
          )
        : DRAFT_ORIGIN_SCHOOLS.filter(
            (s) => !s.includes('Prep') && !s.includes('Academy'),
          );
      const origin =
        originPool[randBetweenInt(0, Math.max(0, originPool.length - 1))] ??
        DRAFT_ORIGIN_SCHOOLS[0];

      prospects.push({
        id: `draft_${year}_${seq}`,
        teamId: 'DRAFT',
        name,
        position: bucket.pos,
        role: bucket.role,
        age,
        ethnicity,
        jerseyNumber: randBetweenInt(1, 99),
        portraitSeed: randBetweenInt(1, 9999),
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
        potential: finalPotential,
        level: 'DRAFT',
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
        origin,
        scoutingGrade: computeScoutingGrade(finalPotential, overall),
        scoutingStatus: 'unscouted',
        scoutingDaysTotal: 0,
        scoutingDaysRemaining: 0,
        scoutBlurb: buildScoutBlurb(
          bucket.pos,
          isPitcher,
          contact,
          power,
          speed,
          velocity,
          finalPotential,
        ),
        contract: {
          salary: 0.8,
          yearsRemaining: 4,
          signedSeason: year,
          salarySchedule: [0.8, 0.8, 0.8, 0.8],
        },
        salarySchedule: [0.8, 0.8, 0.8, 0.8],
        batting: createEmptyBatting(),
        pitching: createEmptyPitching(),
        minorStats: createEmptyMinorStats(),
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
        },
        careerPlayoffs: createEmptyCareerPlayoffStats(),
        seasonsPlayed: 0,
        teamGamesMap: {},
        debutYear: year,
        awards: {mvps: 0, cyYoungs: 0, allStars: 0, titles: 0, championships: 0},
      });
    }
  }

  // Sort initial prospect array strictly by rough public unscouted estimate
  // so raw ordering never leaks hidden true ratings before scouting!
  prospects.sort((a, b) => {
    const va = getProspectScoutingView(a, undefined);
    const vb = getProspectScoutingView(b, undefined);
    return (
      vb.potMid * 0.68 +
      vb.ovrMid * 0.32 -
      (va.potMid * 0.68 + va.ovrMid * 0.32)
    );
  });

  assignDistinctPortraitSeedsForGroup(prospects);
  return prospects;
}

export function generateDraftClass(
  usedNames: Set<string>,
  year: number,
  dayIndex: number,
  dateStr: string,
  prospectsReleaseDayIndex = DRAFT_PROSPECTS_RELEASE_DAY_INDEX,
  prospectsReleaseDateStr = `${year}-05-10`,
): DraftState {
  const prospects = generateDraftProspectsPool(usedNames, year);
  return {
    year,
    dayIndex,
    dateStr,
    totalRounds: DRAFT_ROUNDS,
    status: 'UPCOMING',
    prospectsPopulated: true,
    prospectsReleaseDayIndex,
    prospectsReleaseDateStr,
    draftOrder: [],
    currentPickIndex: 0,
    prospects,
    scoutingQueue: [],
    picks: [],
  };
}

// ============================================================================
// 2B. DAY 40 PROSPECT RELEASE, SEQUENTIAL SCOUTING QUEUE & 1-ON-1 INTERVIEWS
// ============================================================================

export function getScoutingDurationRange(
  headScoutGrade: number,
): HeadScoutSpeedProfile {
  return getHeadScoutSpeedProfile(headScoutGrade);
}

/**
 * Deterministic per-prospect sequential scouting duration (strictly integer >= 1 day),
 * scaled directly by Head Scout grade (0–100):
 *  - 90–100: 1–2d (65% 1d / 35% 2d, avg ~1.35d)
 *  - 75–89:  2–3d (70% 2d / 30% 3d, avg ~2.30d)
 *  - 55–74:  3–4d (60% 3d / 40% 4d, avg ~3.40d)
 *  - 35–54:  4–5d (50% 4d / 50% 5d, avg ~4.50d)
 *  - 0–34:   5–6d (50% 5d / 50% 6d, avg ~5.50d)
 */
export function computeProspectScoutingDays(
  prospect: Player | string,
  headScoutGrade: number,
): number {
  const prospectId = typeof prospect === 'string' ? prospect : prospect.id;
  const profile = getHeadScoutSpeedProfile(headScoutGrade);
  const roll = hashString32(`${prospectId}|scout_dur_seq_v2`) % 100;
  const days = roll < profile.fastChancePct ? profile.minDays : profile.maxDays;
  return Math.max(1, Math.round(days));
}

export function estimateScoutingWindowCapacity(
  daysRemainingBeforeDraft: number,
  headScoutGrade: number,
): number {
  if (daysRemainingBeforeDraft <= 0) return 0;
  const profile = getHeadScoutSpeedProfile(headScoutGrade);
  return Math.max(0, Math.floor(daysRemainingBeforeDraft / profile.avgDays));
}

export interface ScoutingQueueItemMetrics {
  prospectId: string;
  position: number; // 1-based queue order (1 = Active)
  isActive: boolean;
  daysTotal: number;
  daysRemaining: number;
  cumulativeEtaDays: number;
  finishesBeforeDraft: boolean;
}

export interface ScoutingQueueSummary {
  orderedProspects: Player[];
  itemMap: Map<string, ScoutingQueueItemMetrics>;
  totalQueuedCount: number;
  totalQueuedDays: number;
  completesBeforeDraftCount: number;
  afterDraftCount: number;
}

/**
 * Pure read-only view of the ordered sequential scouting queue and cumulative ETAs.
 */
export function getScoutingQueueSummary(
  draft: DraftState | undefined,
  daysUntilDraft: number,
): ScoutingQueueSummary {
  const itemMap = new Map<string, ScoutingQueueItemMetrics>();
  if (!draft || !Array.isArray(draft.prospects)) {
    return {
      orderedProspects: [],
      itemMap,
      totalQueuedCount: 0,
      totalQueuedDays: 0,
      completesBeforeDraftCount: 0,
      afterDraftCount: 0,
    };
  }

  const byId = new Map<string, Player>();
  for (const p of draft.prospects) {
    byId.set(p.id, p);
  }

  const orderedProspects: Player[] = [];
  const seen = new Set<string>();

  for (const id of draft.scoutingQueue ?? []) {
    if (seen.has(id)) continue;
    const p = byId.get(id);
    if (p && p.scoutingStatus === 'scouting') {
      seen.add(id);
      orderedProspects.push(p);
    }
  }

  // Fallback for any 'scouting' prospect not yet listed in draft.scoutingQueue
  const extras = draft.prospects
    .filter((p) => p.scoutingStatus === 'scouting' && !seen.has(p.id))
    .sort(
      (a, b) =>
        (a.scoutingQueueOrder ?? 999999) - (b.scoutingQueueOrder ?? 999999) ||
        (a.scoutingDaysRemaining ?? 99) - (b.scoutingDaysRemaining ?? 99),
    );
  for (const p of extras) {
    seen.add(p.id);
    orderedProspects.push(p);
  }

  let runningDays = 0;
  let completesBeforeDraftCount = 0;
  let afterDraftCount = 0;
  const canStillComplete =
    draft.status === 'UPCOMING' && daysUntilDraft > 0;

  orderedProspects.forEach((p, idx) => {
    const daysTotal = Math.max(1, Math.round(p.scoutingDaysTotal ?? 1));
    const daysRemaining = clampNum(
      Math.round(p.scoutingDaysRemaining ?? daysTotal),
      1,
      daysTotal,
    );
    runningDays += daysRemaining;
    const finishesBeforeDraft =
      canStillComplete && runningDays <= daysUntilDraft;
    if (finishesBeforeDraft) completesBeforeDraftCount++;
    else afterDraftCount++;

    itemMap.set(p.id, {
      prospectId: p.id,
      position: idx + 1,
      isActive: idx === 0,
      daysTotal,
      daysRemaining,
      cumulativeEtaDays: runningDays,
      finishesBeforeDraft,
    });
  });

  return {
    orderedProspects,
    itemMap,
    totalQueuedCount: orderedProspects.length,
    totalQueuedDays: runningDays,
    completesBeforeDraftCount,
    afterDraftCount,
  };
}

/**
 * Reconciles `state.draft.scoutingQueue` and `p.scoutingQueueOrder` so they
 * stay strictly in sync with all prospects in `scoutingStatus === 'scouting'`.
 */
export function syncScoutingQueue(state: SeasonState): Player[] {
  if (!state.draft || !Array.isArray(state.draft.prospects)) return [];
  const headScoutGrade =
    state.teams[state.userTeamId]?.staff?.headScout?.grade ?? 50;

  const byId = new Map<string, Player>();
  for (const p of state.draft.prospects) {
    byId.set(p.id, p);
  }

  const ordered: Player[] = [];
  const seen = new Set<string>();

  for (const id of state.draft.scoutingQueue ?? []) {
    if (seen.has(id)) continue;
    const p = byId.get(id);
    if (p && p.scoutingStatus === 'scouting') {
      seen.add(id);
      ordered.push(p);
    }
  }

  const missing = state.draft.prospects
    .filter((p) => p.scoutingStatus === 'scouting' && !seen.has(p.id))
    .sort(
      (a, b) =>
        (a.scoutingQueueOrder ?? 999999) - (b.scoutingQueueOrder ?? 999999) ||
        (a.scoutingStartedDayIndex ?? 999999) -
          (b.scoutingStartedDayIndex ?? 999999) ||
        (a.scoutingDaysRemaining ?? 99) - (b.scoutingDaysRemaining ?? 99),
    );
  for (const p of missing) {
    seen.add(p.id);
    ordered.push(p);
  }

  const orderedSet = new Set(ordered.map((p) => p.id));
  for (const p of state.draft.prospects) {
    if (!orderedSet.has(p.id)) {
      p.scoutingQueueOrder = undefined;
    }
  }

  ordered.forEach((p, idx) => {
    const defaultDays = computeProspectScoutingDays(p, headScoutGrade);
    p.scoutingDaysTotal = Math.max(
      1,
      Math.round(p.scoutingDaysTotal ?? defaultDays),
    );
    p.scoutingDaysRemaining = clampNum(
      Math.round(p.scoutingDaysRemaining ?? p.scoutingDaysTotal),
      1,
      p.scoutingDaysTotal,
    );
    p.scoutingQueueOrder = idx + 1;
  });

  state.draft.scoutingQueue = ordered.map((p) => p.id);
  return ordered;
}

/**
 * Recalculates scouting durations for all queued prospects immediately when
 * the user hires a new Head Scout, upgrades their Head Scout, or switches clubs.
 * Never reduces an active/queued prospect's remaining time below 1 day.
 */
export function recalculateQueuedScoutingDurations(
  state: SeasonState,
): number {
  if (!state.draft || !Array.isArray(state.draft.prospects)) return 0;
  const queue = syncScoutingQueue(state);
  if (queue.length === 0) return 0;
  const headScoutGrade =
    state.teams[state.userTeamId]?.staff?.headScout?.grade ?? 50;

  let updated = 0;
  for (const p of queue) {
    const newTotal = computeProspectScoutingDays(p, headScoutGrade);
    const prevTotal = Math.max(1, Math.round(p.scoutingDaysTotal ?? newTotal));
    const prevRem = clampNum(
      Math.round(p.scoutingDaysRemaining ?? prevTotal),
      1,
      prevTotal,
    );
    const workedDays = Math.max(0, prevTotal - prevRem);
    p.scoutingDaysTotal = newTotal;
    p.scoutingDaysRemaining = clampNum(newTotal - workedDays, 1, newTotal);
    updated++;
  }
  syncScoutingQueue(state);
  return updated;
}

export function computeCompletedReportSpread(headScoutGrade: number): number {
  const g = clampNum(Math.round(headScoutGrade), 0, 100);
  if (g >= 85) return 1;
  if (g >= 70) return 2;
  if (g >= 50) return 3;
  return 4;
}

function deterministicJitter(
  seedKey: string,
  spread: number,
  minVal: number,
  maxVal: number,
  trueVal: number,
): number {
  if (spread <= 0) return Math.round(clampNum(trueVal, minVal, maxVal));
  const h1 = hashString32(`${seedKey}|a`);
  const h2 = hashString32(`${seedKey}|b`);
  const u1 = (h1 % 10001) / 10000;
  const u2 = (h2 % 10001) / 10000;
  const centered = u1 + u2 - 1; // [-1, +1] triangular
  const offset = Math.round(centered * spread);
  return Math.round(clampNum(trueVal + offset, minVal, maxVal));
}

export interface ProspectScoutingView {
  status: ProspectScoutingStatus;
  isRevealed: boolean;
  isPinpoint: boolean;
  spread: number;
  ovrMid: number;
  ovrMin: number;
  ovrMax: number;
  potMid: number;
  potMin: number;
  potMax: number;
  ovrDisplay: string;
  potDisplay: string;
  scoutingGrade: ScoutingGrade | null;
  contact: number | null;
  power: number | null;
  speed: number | null;
  defense: number | null;
  velocity: number | null;
  control: number | null;
  movement: number | null;
  stamina: number | null;
  daysTotal: number;
  daysRemaining: number;
  scoutBlurb: string | null;
  interviewMakeupTrait: string | null;
  interviewNote: string | null;
}

export function getProspectScoutingView(
  player: Player,
  headScout: StaffMember | undefined,
): ProspectScoutingView {
  const status: ProspectScoutingStatus = player.scoutingStatus ?? 'unscouted';
  const safeDef = getSafePlayerDefense(player);
  const safeCtrl =
    typeof player.control === 'number' && Number.isFinite(player.control)
      ? player.control
      : player.velocity;
  const safeMov = getPitcherMovement(player);

  if (status === 'interviewed') {
    const ovr = Math.round(player.overall);
    const pot = Math.round(player.potential);
    return {
      status,
      isRevealed: true,
      isPinpoint: true,
      spread: 0,
      ovrMid: ovr,
      ovrMin: ovr,
      ovrMax: ovr,
      potMid: pot,
      potMin: pot,
      potMax: pot,
      ovrDisplay: `${ovr}`,
      potDisplay: `${pot}`,
      scoutingGrade:
        player.scoutingGrade ?? computeScoutingGrade(pot, ovr),
      contact: Math.round(player.contact),
      power: Math.round(player.power),
      speed: Math.round(player.speed),
      defense: Math.round(safeDef),
      velocity: Math.round(player.velocity),
      control: Math.round(safeCtrl),
      movement: Math.round(safeMov),
      stamina: Math.round(player.stamina),
      daysTotal: 0,
      daysRemaining: 0,
      scoutBlurb: player.scoutBlurb ?? null,
      interviewMakeupTrait:
        player.interviewMakeupTrait ?? 'Composed Under Pressure',
      interviewNote:
        player.interviewNote ??
        'Demonstrated sharp preparation, calm presence, and clear developmental focus in club meetings.',
    };
  }

  if (status === 'scouted') {
    const spread = computeCompletedReportSpread(headScout?.grade ?? 50);
    const scoutKey = `${player.id}|${headScout?.id ?? 'default'}|s${spread}`;
    const ovr = deterministicJitter(`${scoutKey}|ovr`, spread, 25, 99, player.overall);
    const pot = Math.max(
      ovr,
      deterministicJitter(`${scoutKey}|pot`, spread, 50, 99, player.potential),
    );
    return {
      status,
      isRevealed: true,
      isPinpoint: false,
      spread,
      ovrMid: ovr,
      ovrMin: Math.max(25, ovr - spread),
      ovrMax: Math.min(99, ovr + spread),
      potMid: pot,
      potMin: Math.max(50, pot - spread),
      potMax: Math.min(99, pot + spread),
      ovrDisplay: `${ovr}`,
      potDisplay: `${pot}`,
      scoutingGrade: computeScoutingGrade(pot, ovr),
      contact: deterministicJitter(`${scoutKey}|con`, spread, 20, 99, player.contact),
      power: deterministicJitter(`${scoutKey}|pwr`, spread, 20, 99, player.power),
      speed: deterministicJitter(`${scoutKey}|spd`, spread, 20, 99, player.speed),
      defense: deterministicJitter(`${scoutKey}|def`, spread, 20, 99, safeDef),
      velocity: deterministicJitter(`${scoutKey}|vel`, spread, 20, 99, player.velocity),
      control: deterministicJitter(`${scoutKey}|ctl`, spread, 20, 99, safeCtrl),
      movement: deterministicJitter(`${scoutKey}|mov`, spread, 20, 99, safeMov),
      stamina: Math.round(player.stamina),
      daysTotal: player.scoutingDaysTotal ?? 0,
      daysRemaining: 0,
      scoutBlurb: player.scoutBlurb ?? null,
      interviewMakeupTrait: null,
      interviewNote: null,
    };
  }

  // 'unscouted' or 'scouting' (in-progress): wide, rough public estimate ONLY!
  const roughSpread = 14 + (hashString32(`${player.id}|rough_sp`) % 5); // ±14..±18
  const ovrMid = deterministicJitter(
    `${player.id}|rough_ovr`,
    roughSpread,
    38,
    80,
    player.overall,
  );
  const potMid = Math.max(
    ovrMid + 4,
    deterministicJitter(
      `${player.id}|rough_pot`,
      roughSpread,
      54,
      92,
      player.potential,
    ),
  );
  const halfSpan = Math.round(roughSpread * 0.85);
  const ovrMin = Math.max(28, ovrMid - halfSpan);
  const ovrMax = Math.min(95, ovrMid + halfSpan);
  const potMin = Math.max(46, potMid - halfSpan);
  const potMax = Math.min(99, potMid + halfSpan);

  return {
    status,
    isRevealed: false,
    isPinpoint: false,
    spread: roughSpread,
    ovrMid,
    ovrMin,
    ovrMax,
    potMid,
    potMin,
    potMax,
    ovrDisplay: `${ovrMin}–${ovrMax}`,
    potDisplay: `${potMin}–${potMax}`,
    scoutingGrade: null,
    contact: null,
    power: null,
    speed: null,
    defense: null,
    velocity: null,
    control: null,
    movement: null,
    stamina: null,
    daysTotal: player.scoutingDaysTotal ?? 0,
    daysRemaining: player.scoutingDaysRemaining ?? 0,
    scoutBlurb: null,
    interviewMakeupTrait: null,
    interviewNote: null,
  };
}

const MAKEUP_TRAITS: Array<{trait: string; noteBuilder: (p: Player) => string}> = [
  {
    trait: 'High-Motor Competitor',
    noteBuilder: (p) =>
      `Relentless daily energy in club workouts; attacks every rep at ${p.position} with urgency and thrives in high-leverage drills.`,
  },
  {
    trait: 'Composed Under Pressure',
    noteBuilder: (p) =>
      `Calm, methodical presence in the interview room; broke down ${p.role === 'SP' || p.role === 'RP' ? 'pitch sequencing and mound adjustments' : 'two-strike plate approaches'} like a seasoned pro.`,
  },
  {
    trait: 'Elite Work Ethic',
    noteBuilder: (p) =>
      `Arrived with detailed mechanical notes from ${p.origin ?? 'amateur play'}; staff praised his disciplined preparation and film-room habits.`,
  },
  {
    trait: 'Natural Clubhouse Leader',
    noteBuilder: () =>
      `Articulate, team-first communicator who teammates gravitate toward; projected as a future dugout standard-setter.`,
  },
  {
    trait: 'Coachable Raw Talent',
    noteBuilder: (p) =>
      `Eagerly absorbed live mechanical cues during our workout; high adaptability gives our development staff confidence he can reach his ${p.potential} ceiling.`,
  },
  {
    trait: 'High Baseball IQ',
    noteBuilder: (p) =>
      `Instinctive feel for game situations, defensive positioning at ${p.position}, and anticipating opponent tendencies well beyond age ${p.age}.`,
  },
];

function generateInterviewProfile(player: Player): {
  trait: string;
  note: string;
} {
  const h = hashString32(`${player.id}|interview_makeup`);
  const pick = MAKEUP_TRAITS[h % MAKEUP_TRAITS.length];
  return {
    trait: pick.trait,
    note: pick.noteBuilder(player),
  };
}

function collectSeasonUsedNames(state: SeasonState): Set<string> {
  const usedNames = new Set<string>();
  Object.values(state.teams ?? {}).forEach((t) => {
    t.roster?.forEach((p) => usedNames.add(p.name));
    t.minorRoster?.forEach((p) => usedNames.add(p.name));
    if (t.staff) {
      getTeamStaffList(t.staff).forEach((s) => usedNames.add(s.name));
    }
  });
  state.freeAgents?.forEach((p) => usedNames.add(p.name));
  state.staffMarket?.forEach((s) => usedNames.add(s.name));
  state.hallOfFame?.forEach((h) => usedNames.add(h.name));
  return usedNames;
}

export function populateDraftProspectsIfReady(
  state: SeasonState,
  logEvent = true,
): boolean {
  if (!state.draft) return false;
  if (state.draft.status === 'COMPLETED') {
    state.draft.prospectsPopulated = true;
    return false;
  }
  const releaseIdx =
    state.draft.prospectsReleaseDayIndex ?? DRAFT_PROSPECTS_RELEASE_DAY_INDEX;
  if (
    state.draft.prospectsPopulated &&
    Array.isArray(state.draft.prospects) &&
    state.draft.prospects.length > 0
  ) {
    return false;
  }
  if (state.currentDayIndex < releaseIdx && state.draft.status === 'UPCOMING') {
    return false;
  }

  const usedNames = collectSeasonUsedNames(state);
  state.draft.prospects = generateDraftProspectsPool(usedNames, state.year);
  state.draft.scoutingQueue = [];
  state.draft.prospectsPopulated = true;

  if (logEvent) {
    const releaseDateStr =
      state.calendarDays[state.currentDayIndex]?.dateStr ??
      state.draft.prospectsReleaseDateStr ??
      `${state.year}-05-10`;
    const msg =
      'Draft prospect class is now open (Day 40)! Select SCOUT on prospects in the Draft tab ahead of Day 110.';
    applyPulseDelta(state, {
      category: 'DRAFT',
      dateStr: releaseDateStr,
      summary: msg,
    });
  }
  return true;
}

export function startScoutingProspects(
  state: SeasonState,
  prospectIds: string[],
): {startedCount: number; startedNames: string[]; addedDays: number} {
  if (!state.draft?.prospectsPopulated || prospectIds.length === 0) {
    return {startedCount: 0, startedNames: [], addedDays: 0};
  }
  syncScoutingQueue(state);
  const userTeam = state.teams[state.userTeamId];
  const scoutGrade = userTeam?.staff?.headScout?.grade ?? 50;
  const byId = new Map<string, Player>();
  for (const p of state.draft.prospects) {
    byId.set(p.id, p);
  }

  if (!Array.isArray(state.draft.scoutingQueue)) {
    state.draft.scoutingQueue = [];
  }

  const startedNames: string[] = [];
  let addedDays = 0;

  // Preserve the exact selection/board order passed in
  for (const id of prospectIds) {
    const p = byId.get(id);
    if (!p) continue;
    const status = p.scoutingStatus ?? 'unscouted';
    if (status !== 'unscouted') continue;
    const days = computeProspectScoutingDays(p, scoutGrade);
    p.scoutingStatus = 'scouting';
    p.scoutingDaysTotal = days;
    p.scoutingDaysRemaining = days;
    p.scoutingStartedDayIndex = state.currentDayIndex;
    state.draft.scoutingQueue.push(p.id);
    startedNames.push(p.name);
    addedDays += days;
  }

  const ordered = syncScoutingQueue(state);
  const totalQueueDays = ordered.reduce(
    (sum, p) => sum + Math.max(1, p.scoutingDaysRemaining ?? 1),
    0,
  );

  if (startedNames.length > 0) {
    // Auto-acknowledge current scouting-open / slot-ready prompt since user is actively scouting
    const openKey = `Y${state.year}-open`;
    acknowledgeScoutingAlertKey(state, openKey);
    const completedScouted = state.draft.prospects.filter(
      (p) => p.scoutingStatus === 'scouted',
    ).length;
    if (completedScouted > 0) {
      acknowledgeScoutingAlertKey(
        state,
        `Y${state.year}-ready-${completedScouted}`,
      );
    }

    state.lastSimSummary =
      startedNames.length === 1
        ? `Queued ${startedNames[0]} for scouting (${addedDays}d · #${ordered.length} in queue, ETA ${totalQueueDays}d).`
        : `Queued ${startedNames.length} prospects for sequential scouting (+${addedDays}d · Queue total: ${totalQueueDays}d across ${ordered.length} prospects).`;
  }

  return {startedCount: startedNames.length, startedNames, addedDays};
}

// ============================================================================
// 2C. PROSPECT SCOUTING READY ALERT EVALUATION & DEDUPLICATION
// ============================================================================

export function acknowledgeScoutingAlertKey(
  state: SeasonState,
  key: string,
): void {
  if (!key) return;
  if (!Array.isArray(state.acknowledgedScoutingAlertKeys)) {
    state.acknowledgedScoutingAlertKeys = [];
  }
  if (!state.acknowledgedScoutingAlertKeys.includes(key)) {
    state.acknowledgedScoutingAlertKeys.push(key);
  }
}

/**
 * Pure evaluator returning a deduplicated Prospect Scouting Ready alert when:
 *  1. The Day 40 scouting window has opened and the user hasn't acknowledged `Y{year}-open`, OR
 *  2. A Head Scout report completed, freeing up the scouting queue (`queuedCount === 0`),
 *     while unscouted prospects remain before the Day 110 Draft (`Y{year}-ready-{completedCount}`).
 * Returns `null` once acknowledged or outside the Day 40..109 scouting window.
 */
export function getPendingScoutingReadyAlert(
  state: SeasonState | null | undefined,
): ProspectScoutingReadyAlert | null {
  if (!state || state.phase !== 'REGULAR' || !state.draft) return null;
  const draft = state.draft;
  if (draft.status !== 'UPCOMING' || !draft.prospectsPopulated) return null;

  const releaseIdx =
    draft.prospectsReleaseDayIndex ?? DRAFT_PROSPECTS_RELEASE_DAY_INDEX;
  if (
    state.currentDayIndex < releaseIdx ||
    state.currentDayIndex >= state.draftDayIndex
  ) {
    return null;
  }

  const prospects = Array.isArray(draft.prospects) ? draft.prospects : [];
  if (prospects.length === 0) return null;

  const daysUntilDraft = Math.max(0, state.draftDayIndex - state.currentDayIndex);
  if (daysUntilDraft <= 0) return null;

  const unscoutedCount = prospects.filter(
    (p) => (p.scoutingStatus ?? 'unscouted') === 'unscouted',
  ).length;
  if (unscoutedCount <= 0) return null;

  const queueSummary = getScoutingQueueSummary(draft, daysUntilDraft);
  if (queueSummary.totalQueuedCount > 0) {
    // Head Scout is actively working a queued assignment
    return null;
  }

  const scoutedProspects = prospects.filter(
    (p) => p.scoutingStatus === 'scouted',
  );
  const completedScoutedCount = scoutedProspects.length;
  const totalRevealedCount = prospects.filter(
    (p) =>
      p.scoutingStatus === 'scouted' || p.scoutingStatus === 'interviewed',
  ).length;

  const acknowledged = new Set(state.acknowledgedScoutingAlertKeys ?? []);
  const headScout = state.teams[state.userTeamId]?.staff?.headScout;
  const scoutDesc =
    headScout && !headScout.vacant
      ? `Head Scout ${headScout.name} (Grade ${headScout.grade})`
      : 'Your scouting desk';

  // Trigger 1: Initial Day 40 Scouting Window Opens
  const openKey = `Y${state.year}-open`;
  if (completedScoutedCount === 0 && !acknowledged.has(openKey)) {
    return {
      key: openKey,
      kind: 'WINDOW_OPEN',
      headline: 'PROSPECT SCOUTING OPEN',
      summary: `${unscoutedCount} amateur draft prospects are now unlocked ahead of the Day 110 Draft (${daysUntilDraft}d remaining). ${scoutDesc} is standing by to evaluate your top targets.`,
      unscoutedCount,
      scoutedCount: totalRevealedCount,
      totalProspects: prospects.length,
      daysUntilDraft,
    };
  }

  // Trigger 2: Scouting Cycle / Report Complete & Queue Slot Open
  if (completedScoutedCount > 0) {
    const cycleKey = `Y${state.year}-ready-${completedScoutedCount}`;
    if (!acknowledged.has(cycleKey)) {
      const latestCompleted = [...scoutedProspects].sort(
        (a, b) =>
          (b.scoutingCompletedDayIndex ?? -1) -
          (a.scoutingCompletedDayIndex ?? -1),
      )[0];
      const latestClause = latestCompleted
        ? `Scouting report on ${latestCompleted.name} (${latestCompleted.position}) is in — `
        : 'Your latest scouting report is in — ';
      return {
        key: cycleKey,
        kind: 'SLOT_READY',
        headline: 'SCOUTING SLOT READY',
        summary: `${latestClause}${scoutDesc} has an open queue with ${unscoutedCount} unscouted prospects and ${daysUntilDraft}d left until the Day 110 Draft.`,
        unscoutedCount,
        scoutedCount: totalRevealedCount,
        totalProspects: prospects.length,
        daysUntilDraft,
        lastCompletedName: latestCompleted?.name,
      };
    }
  }

  return null;
}

export function cancelScoutingProspect(
  state: SeasonState,
  prospectId: string,
): boolean {
  if (!state.draft?.prospects) return false;
  const p = state.draft.prospects.find((x) => x.id === prospectId);
  if (!p || p.scoutingStatus !== 'scouting') return false;
  p.scoutingStatus = 'unscouted';
  p.scoutingDaysTotal = 0;
  p.scoutingDaysRemaining = 0;
  p.scoutingStartedDayIndex = undefined;
  p.scoutingQueueOrder = undefined;
  if (Array.isArray(state.draft.scoutingQueue)) {
    state.draft.scoutingQueue = state.draft.scoutingQueue.filter(
      (id) => id !== prospectId,
    );
  }
  syncScoutingQueue(state);
  state.lastSimSummary = `Removed ${p.name} from the Head Scout queue.`;
  return true;
}

export function clearScoutingQueue(state: SeasonState): number {
  if (!state.draft?.prospects) return 0;
  let cleared = 0;
  for (const p of state.draft.prospects) {
    if (p.scoutingStatus === 'scouting') {
      p.scoutingStatus = 'unscouted';
      p.scoutingDaysTotal = 0;
      p.scoutingDaysRemaining = 0;
      p.scoutingStartedDayIndex = undefined;
      p.scoutingQueueOrder = undefined;
      cleared++;
    }
  }
  state.draft.scoutingQueue = [];
  if (cleared > 0) {
    state.lastSimSummary = `Cleared ${cleared} ${cleared === 1 ? 'prospect' : 'prospects'} from the Head Scout queue.`;
  }
  return cleared;
}

export function moveScoutingQueueItem(
  state: SeasonState,
  prospectId: string,
  mode: 'UP' | 'TOP',
): boolean {
  if (!state.draft?.prospects) return false;
  syncScoutingQueue(state);
  const q = state.draft.scoutingQueue ?? [];
  const idx = q.indexOf(prospectId);
  if (idx <= 0) return false;

  if (mode === 'UP') {
    const prev = q[idx - 1];
    q[idx - 1] = q[idx];
    q[idx] = prev;
  } else {
    q.splice(idx, 1);
    q.unshift(prospectId);
  }

  state.draft.scoutingQueue = q;
  syncScoutingQueue(state);
  const p = state.draft.prospects.find((x) => x.id === prospectId);
  if (p) {
    state.lastSimSummary =
      mode === 'TOP'
        ? `Prioritized ${p.name} to #1 Active in the Head Scout queue (${p.scoutingDaysRemaining}d left).`
        : `Moved ${p.name} up to #${p.scoutingQueueOrder ?? idx} in the Head Scout queue.`;
  }
  return true;
}

/**
 * Sequential Head Scout Queue daily tick:
 * Advances ONLY the front (#1 Active) prospect in the queue by 1 day.
 * When #1 completes, the next prospect (#2) becomes #1 Active on the following day,
 * guaranteeing every individual prospect consumes strictly >= 1 full day of Head Scout time.
 */
export function advanceDailyProspectScouting(
  state: SeasonState,
  dateStr: string,
): {
  releasedToday: boolean;
  completedCount: number;
  completedNames: string[];
  queueNowEmpty: boolean;
} {
  if (state.phase !== 'REGULAR' || !state.draft) {
    return {
      releasedToday: false,
      completedCount: 0,
      completedNames: [],
      queueNowEmpty: false,
    };
  }
  const releasedToday = populateDraftProspectsIfReady(state, true);
  if (
    !state.draft.prospectsPopulated ||
    state.draft.status === 'COMPLETED' ||
    !Array.isArray(state.draft.prospects)
  ) {
    return {
      releasedToday,
      completedCount: 0,
      completedNames: [],
      queueNowEmpty: false,
    };
  }

  const queue = syncScoutingQueue(state);
  if (queue.length === 0) {
    return {
      releasedToday,
      completedCount: 0,
      completedNames: [],
      queueNowEmpty: false,
    };
  }

  const userHeadScout = state.teams[state.userTeamId]?.staff?.headScout;
  const active = queue[0];
  const rem = Math.max(0, Math.round(active.scoutingDaysRemaining ?? 1) - 1);
  active.scoutingDaysRemaining = rem;

  if (rem <= 0) {
    active.scoutingStatus = 'scouted';
    active.scoutingCompletedDayIndex = state.currentDayIndex;
    active.scoutingQueueOrder = undefined;
    state.draft.scoutingQueue = (state.draft.scoutingQueue ?? []).filter(
      (id) => id !== active.id,
    );
    const remainingQueue = syncScoutingQueue(state);
    const nextUp = remainingQueue[0];

    const sc = getProspectScoutingView(active, userHeadScout);
    const nextNote = nextUp
      ? ` Next in queue: ${nextUp.name} (${nextUp.scoutingDaysRemaining}d).`
      : ' Head Scout queue is open for your next assignment.';
    const summary = `Scouting Report Complete: ${active.name} (${active.position}) — Scouted OVR ${sc.ovrMid} / POT ${sc.potMid} (±${sc.spread}).${nextNote}`;
    applyPulseDelta(state, {
      category: 'DRAFT',
      dateStr,
      summary,
    });

    return {
      releasedToday,
      completedCount: 1,
      completedNames: [active.name],
      queueNowEmpty: remainingQueue.length === 0,
    };
  }

  return {
    releasedToday,
    completedCount: 0,
    completedNames: [],
    queueNowEmpty: false,
  };
}

export function conductProspectInterview(
  state: SeasonState,
  prospectId: string,
): {ok: boolean; message: string; prospect?: Player} {
  if (!state.draft?.prospectsPopulated) {
    return {ok: false, message: 'Draft prospects are not yet available.'};
  }
  const team = state.teams[state.userTeamId];
  if (!team) return {ok: false, message: 'Club not found.'};

  const prospect = state.draft.prospects.find((p) => p.id === prospectId);
  if (!prospect) return {ok: false, message: 'Prospect not found on board.'};
  if (prospect.scoutingStatus === 'interviewed') {
    return {
      ok: false,
      message: `${prospect.name} has already completed a 1-on-1 Interview.`,
    };
  }

  const costM = DRAFT_INTERVIEW_COST_M;
  if (team.finances.cashReserve < costM) {
    return {
      ok: false,
      message: `Insufficient Operating Cash Reserve (need ${formatCreditsM(costM)}, have ${formatCreditsM(team.finances.cashReserve)}).`,
    };
  }

  team.finances.cashReserve = round2(team.finances.cashReserve - costM);
  team.finances.scoutingSpend = round2(
    (team.finances.scoutingSpend ?? 0) + costM,
  );
  team.finances.netProfit = round2(
    team.finances.gateRevenue +
      team.finances.concessionsRevenue -
      team.finances.payrollExpense -
      team.finances.facilityUpkeep -
      (team.finances.scoutingSpend ?? 0),
  );

  const profile = generateInterviewProfile(prospect);
  prospect.scoutingStatus = 'interviewed';
  prospect.scoutingDaysRemaining = 0;
  prospect.scoutingDaysTotal = 0;
  prospect.scoutingQueueOrder = undefined;
  prospect.scoutingCompletedDayIndex = state.currentDayIndex;
  prospect.interviewMakeupTrait = profile.trait;
  prospect.interviewNote = profile.note;
  if (Array.isArray(state.draft.scoutingQueue)) {
    state.draft.scoutingQueue = state.draft.scoutingQueue.filter(
      (id) => id !== prospect.id,
    );
  }
  syncScoutingQueue(state);

  const summary = `1-on-1 Interview (${formatCreditsM(costM)}): Unlocked exact profile for ${prospect.name} (${prospect.position}, OVR ${prospect.overall} / POT ${prospect.potential}) — ${profile.trait}.`;
  applyPulseDelta(state, {
    category: 'DRAFT',
    summary,
  });
  state.lastSimSummary = summary;

  return {ok: true, message: summary, prospect};
}

export function hydrateDraftProspectScouting(state: SeasonState): SeasonState {
  if (!state.draft || !Array.isArray(state.calendarDays)) return state;

  const releaseIdx = Math.min(
    DRAFT_PROSPECTS_RELEASE_DAY_INDEX,
    Math.max(0, state.calendarDays.length - 1),
  );
  if (state.calendarDays[releaseIdx]) {
    state.calendarDays[releaseIdx].isProspectReleaseDay = true;
  }
  state.draft.prospectsReleaseDayIndex = releaseIdx;
  state.draft.prospectsReleaseDateStr =
    state.calendarDays[releaseIdx]?.dateStr ?? `${state.year || SEASON_YEAR}-05-10`;

  // Ensure team finances include scoutingSpend field safely
  Object.values(state.teams ?? {}).forEach((t) => {
    if (t.finances && typeof t.finances.scoutingSpend !== 'number') {
      t.finances.scoutingSpend = 0;
    }
  });

  if (!Array.isArray(state.draft.scoutingQueue)) {
    state.draft.scoutingQueue = [];
  }

  if (
    state.phase === 'REGULAR' &&
    state.draft.status === 'UPCOMING' &&
    state.currentDayIndex < releaseIdx
  ) {
    // Before Day 40: keep prospects locked & unpopulated so they release cleanly on Day 40
    state.draft.prospects = [];
    state.draft.scoutingQueue = [];
    state.draft.prospectsPopulated = false;
    return state;
  }

  // Already on/after Day 40 (or Draft active/completed)
  if (
    state.draft.status === 'UPCOMING' &&
    (!Array.isArray(state.draft.prospects) || state.draft.prospects.length === 0)
  ) {
    populateDraftProspectsIfReady(state, false);
  }
  state.draft.prospectsPopulated = true;

  const headScoutGrade =
    state.teams[state.userTeamId]?.staff?.headScout?.grade ?? 50;
  const speedProfile = getHeadScoutSpeedProfile(headScoutGrade);

  if (Array.isArray(state.draft.prospects)) {
    for (const p of state.draft.prospects) {
      if (!p.scoutingStatus) {
        p.scoutingStatus = 'unscouted';
        p.scoutingDaysTotal = 0;
        p.scoutingDaysRemaining = 0;
        p.scoutingQueueOrder = undefined;
      } else if (p.scoutingStatus === 'scouting') {
        // Non-destructively migrate legacy parallel-scouting saves (5–18d) onto the new >=1d sequential scale
        const targetDays = computeProspectScoutingDays(p, headScoutGrade);
        const rawTotal = p.scoutingDaysTotal ?? targetDays;
        const rawRem = p.scoutingDaysRemaining ?? rawTotal;
        if (rawTotal > speedProfile.maxDays || rawTotal < 1) {
          const oldTotal = Math.max(1, rawTotal);
          const oldRem = clampNum(rawRem, 1, oldTotal);
          const fracRem = oldRem / oldTotal;
          p.scoutingDaysTotal = targetDays;
          p.scoutingDaysRemaining = clampNum(
            Math.ceil(fracRem * targetDays),
            1,
            targetDays,
          );
        } else {
          p.scoutingDaysTotal = clampNum(Math.round(rawTotal), 1, speedProfile.maxDays);
          p.scoutingDaysRemaining = clampNum(
            Math.round(rawRem),
            1,
            p.scoutingDaysTotal,
          );
        }
      }
    }
  }

  syncScoutingQueue(state);
  return state;
}

// ============================================================================
// 3. DRAFT ORDER, AI SELECTION & PROSPECT ASSIGNMENT
// ============================================================================

export function computeReverseStandingsDraftOrder(
  teams: Record<string, Team>,
): string[] {
  return Object.values(teams)
    .sort((a, b) => {
      const ga = a.wins + a.losses;
      const gb = b.wins + b.losses;
      const pctA = ga > 0 ? a.wins / ga : 0.5;
      const pctB = gb > 0 ? b.wins / gb : 0.5;
      if (Math.abs(pctA - pctB) > 0.00001) return pctA - pctB; // worst winning pct picks #1
      if (a.wins !== b.wins) return a.wins - b.wins;
      const diffA = a.runsScored - a.runsAllowed;
      const diffB = b.runsScored - b.runsAllowed;
      if (diffA !== diffB) return diffA - diffB;
      return a.teamOverall - b.teamOverall;
    })
    .map((t) => t.id);
}

export function activateDraftIfReady(state: SeasonState): boolean {
  if (!state.draft || state.draft.status !== 'UPCOMING') return false;
  if (!state.draft.prospectsPopulated || state.draft.prospects.length === 0) {
    populateDraftProspectsIfReady(state, false);
  }
  state.draft.draftOrder = computeReverseStandingsDraftOrder(state.teams);
  state.draft.status = 'ACTIVE';
  state.draft.currentPickIndex = 0;
  return true;
}

export function getCurrentDraftSlot(
  draft: DraftState,
  draftPicks?: DraftPickAsset[],
): {
  round: number;
  pickInRound: number;
  overallPick: number;
  teamId: string;
  originalTeamId: string;
  isTraded: boolean;
} | null {
  if (draft.status !== 'ACTIVE' || draft.draftOrder.length === 0) return null;
  const totalPicks = draft.totalRounds * draft.draftOrder.length;
  if (draft.currentPickIndex >= totalPicks) return null;
  const clubs = draft.draftOrder.length;
  const round = Math.floor(draft.currentPickIndex / clubs) + 1;
  const pickInRound = (draft.currentPickIndex % clubs) + 1;
  const overallPick = draft.currentPickIndex + 1;
  const originalTeamId = draft.draftOrder[pickInRound - 1];
  const ownedAsset = draftPicks?.find(
    (pk) =>
      pk.year === draft.year &&
      pk.round === round &&
      pk.originalTeamId === originalTeamId,
  );
  const teamId = ownedAsset?.ownerTeamId ?? originalTeamId;
  return {
    round,
    pickInRound,
    overallPick,
    teamId,
    originalTeamId,
    isTraded: teamId !== originalTeamId,
  };
}

export function draftProspectForTeam(
  state: SeasonState,
  prospectId: string,
): DraftPickRecord | null {
  const draft = state.draft;
  if (!draft || draft.status !== 'ACTIVE') return null;
  const slot = getCurrentDraftSlot(draft, state.draftPicks);
  if (!slot) return null;

  const pIdx = draft.prospects.findIndex((p) => p.id === prospectId);
  if (pIdx < 0) return null;
  const team = state.teams[slot.teamId];
  if (!team) return null;
  const origTeam = state.teams[slot.originalTeamId];

  const [prospect] = draft.prospects.splice(pIdx, 1);
  if (Array.isArray(draft.scoutingQueue)) {
    draft.scoutingQueue = draft.scoutingQueue.filter((id) => id !== prospect.id);
  }
  prospect.scoutingQueueOrder = undefined;
  const assignedLevel: MinorLevel = 'MILB';

  // Ensure unique jersey number within the drafting organization
  const usedNums = new Set<number>([
    ...team.roster.map((p) => p.jerseyNumber),
    ...team.minorRoster.map((p) => p.jerseyNumber),
  ]);
  const isPitcher = prospect.role === 'SP' || prospect.role === 'RP';
  if (usedNums.has(prospect.jerseyNumber)) {
    prospect.jerseyNumber = assignJerseyNumber(usedNums, isPitcher);
  }

  prospect.teamId = team.id;
  prospect.level = assignedLevel;
  setPlayerFreshContract(prospect, 0.8, 4, state.year);
  prospect.draftInfo = {
    year: state.year,
    round: slot.round,
    overallPick: slot.overallPick,
    draftedBy: team.code,
    draftedTeamId: team.id,
  };

  team.minorRoster.push(prospect);

  const viaNote =
    slot.isTraded && origTeam ? ` (via ${origTeam.code})` : '';
  const rec: DraftPickRecord = {
    round: slot.round,
    pickInRound: slot.pickInRound,
    overallPick: slot.overallPick,
    teamId: team.id,
    teamCode: team.code,
    teamColor: team.primaryColor,
    originalTeamId: slot.originalTeamId,
    originalTeamCode: origTeam?.code ?? team.code,
    playerId: prospect.id,
    playerName: prospect.name,
    position: prospect.position,
    age: prospect.age,
    ethnicity: prospect.ethnicity,
    jerseyNumber: prospect.jerseyNumber,
    portraitSeed: prospect.portraitSeed,
    overall: prospect.overall,
    potential: prospect.potential,
    scoutingGrade:
      prospect.scoutingGrade ??
      computeScoutingGrade(prospect.potential, prospect.overall),
    assignedLevel,
  };
  draft.picks.push(rec);
  draft.currentPickIndex += 1;

  if (team.id === state.userTeamId) {
    const fanDelta =
      prospect.potential >= 90 ? 3 : prospect.potential >= 82 ? 2 : 1;
    const ownerDelta = prospect.potential >= 86 ? 2 : 1;
    applyPulseDelta(state, {
      fan: fanDelta,
      morale: 1,
      owner: ownerDelta,
      category: 'DRAFT',
      summary: `Drafted ${prospect.name} (${prospect.position}, POT ${prospect.potential}) Rd ${slot.round} (#${slot.overallPick}${viaNote}) → assigned to Minor League.`,
      dateStr: draft.dateStr,
    });
    state.lastSimSummary = `Draft Pick #${slot.overallPick}: ${team.code}${viaNote} selects ${prospect.name} (${prospect.position}, OVR ${prospect.overall} / POT ${prospect.potential}) → Minor League.`;
  }

  const totalPicks = draft.totalRounds * draft.draftOrder.length;
  if (draft.currentPickIndex >= totalPicks || draft.prospects.length === 0) {
    draft.status = 'COMPLETED';
    const userPicks = draft.picks.filter((pk) => pk.teamId === state.userTeamId);
    state.lastSimSummary = `${state.year} First-Year Player Draft complete! ${state.teams[state.userTeamId]?.code ?? 'Your club'} added ${userPicks.length} prospects to the Minor League system.`;
    // Advance past Draft Day if currently sitting on it
    if (
      state.calendarDays[state.currentDayIndex]?.isDraftDay &&
      state.currentDayIndex + 1 < state.calendarDays.length
    ) {
      state.currentDayIndex += 1;
    }
  }

  return rec;
}

export function pickBestProspectForAiTeam(
  state: SeasonState,
  teamId: string,
): Player | null {
  const prospects = state.draft.prospects;
  if (prospects.length === 0) return null;
  const team = state.teams[teamId];
  if (!team) return prospects[0];

  // Count organizational depth by position (PLB + MiLB)
  const posCounts = new Map<Position, number>();
  let totalPitchers = 0;
  let totalHitters = 0;
  for (const p of [...team.roster, ...team.minorRoster]) {
    posCounts.set(p.position, (posCounts.get(p.position) ?? 0) + 1);
    if (p.role === 'SP' || p.role === 'RP' || p.role === 'CL') totalPitchers++;
    else totalHitters++;
  }
  const wantsPitching = totalPitchers < totalHitters - 2;

  // Evaluate top 18 available prospects by true potential + OVR + team need
  // (sort a shallow copy because prospects array is sorted by rough public estimate)
  const rankedByTrueTalent = [...prospects].sort(
    (a, b) =>
      b.potential * 0.68 +
      b.overall * 0.32 -
      (a.potential * 0.68 + a.overall * 0.32),
  );
  const pool = rankedByTrueTalent.slice(
    0,
    Math.min(18, rankedByTrueTalent.length),
  );
  let best = pool[0];
  let bestScore = -Infinity;

  for (const p of pool) {
    const isPitcher = p.role === 'SP' || p.role === 'RP';
    const depth = posCounts.get(p.position) ?? 0;
    const needBonus =
      (depth <= 2 ? 4.5 : depth <= 3 ? 2.0 : 0) +
      (wantsPitching && isPitcher ? 2.5 : !wantsPitching && !isPitcher ? 1.5 : 0);
    const noise = (Math.random() - 0.5) * 3.8;
    const score = p.potential * 0.68 + p.overall * 0.32 + needBonus + noise;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }

  return best;
}

export function simDraftToUserPick(state: SeasonState): DraftPickRecord[] {
  const made: DraftPickRecord[] = [];
  if (!state.draft || state.draft.status !== 'ACTIVE') return made;
  let guard = 0;
  while (state.draft.status === 'ACTIVE' && guard < 130) {
    guard++;
    const slot = getCurrentDraftSlot(state.draft, state.draftPicks);
    if (!slot) break;
    if (slot.teamId === state.userTeamId) break;
    const best = pickBestProspectForAiTeam(state, slot.teamId);
    if (!best) break;
    const rec = draftProspectForTeam(state, best.id);
    if (rec) made.push(rec);
  }
  return made;
}

export function autoSimRemainingDraft(state: SeasonState): DraftPickRecord[] {
  const made: DraftPickRecord[] = [];
  if (!state.draft) return made;
  if (state.draft.status === 'UPCOMING') {
    activateDraftIfReady(state);
  }
  let guard = 0;
  while (state.draft.status === 'ACTIVE' && guard < 130) {
    guard++;
    const slot = getCurrentDraftSlot(state.draft, state.draftPicks);
    if (!slot) break;
    const best = pickBestProspectForAiTeam(state, slot.teamId);
    if (!best) break;
    const rec = draftProspectForTeam(state, best.id);
    if (rec) made.push(rec);
  }
  return made;
}

// ============================================================================
// 4. DAILY MINOR LEAGUE SIMULATION, STAT ACCUMULATION & PLAYER PROGRESSION
// ============================================================================

export function simulateDailyMinorLeagueGames(state: SeasonState): void {
  if (state.phase !== 'REGULAR') return;

  const minorDiffMod = 3;

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team || !Array.isArray(team.minorRoster) || team.minorRoster.length === 0) {
      continue;
    }
    const trainingLvl = team.ballparkState?.facilities?.training ?? 1;
    const staffMods = computeStaffModifiers(team.staff);

    // Each organization's unified Minor League club plays ~78% of regular-season days (~135-140 games)
    if (Math.random() > 0.78) continue;

    const squad = team.minorRoster;
    const healthySquad = squad.filter((p) => !isPlayerInjured(p));
    if (healthySquad.length === 0) continue;
    const avgOvr =
      healthySquad.reduce((sum, p) => sum + p.overall, 0) / healthySquad.length;
    const winProb = clampNum(0.5 + (avgOvr - 56) * 0.015, 0.3, 0.7);
    const minorClubWon = Math.random() < winProb;

    if (minorClubWon) {
      team.minorWins = (team.minorWins ?? 0) + 1;
    } else {
      team.minorLosses = (team.minorLosses ?? 0) + 1;
    }

    for (const p of healthySquad) {
      if (!p.minorStats) p.minorStats = createEmptyMinorStats();
      const isPitcher = p.role === 'SP' || p.role === 'RP' || p.role === 'CL';

      if (!isPitcher) {
        // Hitters play ~85% of Minor League games
        if (Math.random() > 0.85) continue;
        const b = p.minorStats.batting;
        const pa = randBetweenInt(3, 5);
        b.g += 1;
        b.pa += pa;

        const effCon = clampNum(p.contact + minorDiffMod, 30, 95);
        const effPwr = clampNum(p.power + minorDiffMod, 30, 95);
        const effSpd = clampNum(p.speed + minorDiffMod * 0.5, 25, 95);

        const pBB = clampNum(0.08 + (effCon - 55) * 0.0012, 0.035, 0.155);
        const pSO = clampNum(0.235 - (effCon - 55) * 0.0022, 0.1, 0.38);
        const pHit = clampNum(0.228 + (effCon - 55) * 0.0024, 0.145, 0.32);

        let gameHits = 0;
        let gameWalks = 0;
        let gameHr = 0;
        for (let i = 0; i < pa; i++) {
          const roll = Math.random();
          if (roll < pBB) {
            b.bb += 1;
            gameWalks++;
            if (Math.random() < 0.25) b.r += 1;
          } else if (roll < pBB + pSO) {
            b.ab += 1;
            b.so += 1;
          } else if (roll < pBB + pSO + pHit) {
            b.ab += 1;
            b.h += 1;
            gameHits++;
            const xbhRoll = Math.random();
            const hrChance = clampNum(
              0.08 + (effPwr - 55) * 0.0042,
              0.02,
              0.28,
            );
            const tripleChance = clampNum(
              0.025 + (effSpd - 60) * 0.0012,
              0.005,
              0.07,
            );
            const doubleChance = clampNum(
              0.2 + (effPwr - 55) * 0.002,
              0.12,
              0.3,
            );
            if (xbhRoll < hrChance) {
              b.hr += 1;
              b.tb = (b.tb ?? 0) + 4;
              b.r += 1;
              b.rbi += randBetweenInt(1, 3);
              gameHr++;
            } else if (xbhRoll < hrChance + tripleChance) {
              b.triples += 1;
              b.tb = (b.tb ?? 0) + 3;
              if (Math.random() < 0.65) b.r += 1;
              if (Math.random() < 0.55) b.rbi += randBetweenInt(1, 2);
            } else if (xbhRoll < hrChance + tripleChance + doubleChance) {
              b.doubles += 1;
              b.tb = (b.tb ?? 0) + 2;
              if (Math.random() < 0.48) b.r += 1;
              if (Math.random() < 0.45) b.rbi += 1;
            } else {
              b.singles = (b.singles ?? 0) + 1;
              b.tb = (b.tb ?? 0) + 1;
              if (Math.random() < 0.32) b.r += 1;
              if (Math.random() < 0.28) b.rbi += 1;
            }
          } else {
            if (Math.random() < 0.032) {
              b.sf = (b.sf ?? 0) + 1;
              b.rbi += 1;
            } else {
              b.ab += 1;
            }
          }
        }
        if (gameHits + gameWalks > 0 && effSpd >= 54) {
          const attemptProb =
            effSpd >= 64 ? (effSpd - 52) / 105 : (effSpd - 48) / 280;
          if (Math.random() < attemptProb) {
            const successProb = clampNum(
              0.56 + (effSpd - 50) * 0.0068,
              0.48,
              0.88,
            );
            if (Math.random() < successProb) {
              b.sb += 1;
            } else {
              b.cs = (b.cs ?? 0) + 1;
            }
          }
        }
        if (p.position !== 'DH') {
          const posMult =
            p.position === 'SS' || p.position === '3B' || p.position === '2B'
              ? 1.35
              : p.position === '1B' || p.position === 'C'
                ? 1.0
                : 0.6;
          const defWeak = Math.max(0.4, (90 - getSafePlayerDefense(p)) / 32);
          const errProb = clampNum(0.032 * posMult * defWeak, 0.008, 0.14);
          if (Math.random() < errProb) {
            b.errors = (b.errors ?? 0) + 1;
          }
        }
        // Keep TB and PA strictly synchronized with counting stats
        const totalSingles = Math.max(
          0,
          b.h - b.doubles - b.triples - b.hr,
        );
        b.singles = totalSingles;
        b.tb = totalSingles + 2 * b.doubles + 3 * b.triples + 4 * b.hr;
        b.pa = Math.max(
          b.pa,
          b.ab + b.bb + (b.hbp ?? 0) + (b.sf ?? 0) + (b.sh ?? 0),
        );
        void gameHr;
      } else {
        // Skip simulated MiLB pitching appearances while recovering below 65% stamina
        if (getPitcherStamina(p) < 65) continue;
        // SP starts every ~5th Minor League game; RP appears every ~2.5 games
        const appearProb = p.role === 'SP' ? 0.21 : 0.4;
        if (Math.random() > appearProb) continue;

        const ps = p.minorStats.pitching;
        const effVelo = clampNum(p.velocity + minorDiffMod, 38, 96);
        const cgProb =
          p.role === 'SP' && p.stamina >= 66
            ? clampNum(
                0.018 + ((p.stamina - 65) + (effVelo - 58)) * 0.00095,
                0.012,
                0.055,
              )
            : 0;
        const isCompleteGame = p.role === 'SP' && Math.random() < cgProb;
        const outs =
          p.role === 'SP'
            ? isCompleteGame
              ? 27 // Full 9.0 IP complete game (no relievers used)
              : randBetweenInt(12, 21) // 4.0 to 7.0 IP
            : randBetweenInt(3, 6); // 1.0 to 2.0 IP
        const ip = outs / 3;

        ps.g += 1;
        if (p.role === 'SP') ps.gs += 1;
        ps.outs += outs;

        // Expected ERA scales from velocity vs minor league hitters
        const skillEra = clampNum(
          (isCompleteGame ? 3.55 : 4.5) - (effVelo - 58) * 0.068,
          1.45,
          6.2,
        );
        const expectedEr = (skillEra / 9) * ip;
        let er = 0;
        for (let k = 0; k < Math.ceil(ip * 1.6); k++) {
          if (Math.random() < expectedEr / Math.max(1, ip * 1.6)) er++;
        }
        const unearnedRuns =
          isCompleteGame && er === 0
            ? Math.random() < 0.03
              ? 1
              : 0
            : Math.random() < 0.08
              ? 1
              : 0;
        const runsAllowed = er + unearnedRuns;
        const hits = Math.max(
          er,
          Math.round(
            ip * clampNum(0.95 - (effVelo - 60) * 0.01, 0.55, 1.35) +
              (Math.random() - 0.35),
          ),
        );
        const bb = Math.max(0, Math.round(ip * 0.38 + (Math.random() - 0.55)));
        const so = Math.max(
          0,
          Math.round(
            ip * clampNum(0.88 + (effVelo - 58) * 0.016, 0.5, 1.55) +
              (Math.random() - 0.45),
          ),
        );
        const hr = er > 0 && Math.random() < 0.32 ? 1 : 0;

        const sacFliesFaced = er > 0 && Math.random() < 0.18 ? 1 : 0;
        const abAllowedInOuting = Math.max(hits, outs + hits - sacFliesFaced);

        ps.h += hits;
        ps.r += runsAllowed;
        ps.er += er;
        ps.bb += bb;
        ps.so += so;
        ps.hr += hr;
        ps.abAllowed = (ps.abAllowed ?? 0) + abAllowedInOuting;
        // Realistic PA-based pitch count (~3.8 P/PA, naturally incorporating ~11% 1-pitch BIPs)
        const inPlayOuts = Math.max(0, outs - so);
        const totalBips = inPlayOuts + hits;
        let outingPitches = 0;
        for (let k = 0; k < so; k++) {
          outingPitches += randBetweenInt(3, 6) + (Math.random() < 0.2 ? 1 : 0);
        }
        for (let k = 0; k < bb; k++) {
          outingPitches += randBetweenInt(4, 6);
        }
        for (let k = 0; k < totalBips; k++) {
          // ~15.5% of balls in play resolve on the very first pitch (1P)
          outingPitches +=
            Math.random() < 0.155
              ? 1
              : randBetweenInt(2, 5) + (Math.random() < 0.16 ? 1 : 0);
        }
        ps.pitchesThrown += Math.max(1, outingPitches);
        const pDefWeak = Math.max(0.4, (90 - getSafePlayerDefense(p)) / 32);
        const pErrProb = clampNum(0.012 * (ip / 5) * pDefWeak, 0.002, 0.05);
        if (Math.random() < pErrProb) {
          ps.errors = (ps.errors ?? 0) + 1;
        }

        if (p.role === 'SP') {
          if (outs >= 18 && er <= 3) {
            ps.qualityStarts = (ps.qualityStarts ?? 0) + 1;
          }
          if (isCompleteGame) {
            ps.cg = (ps.cg ?? 0) + 1;
            if (runsAllowed === 0) {
              ps.sho = (ps.sho ?? 0) + 1;
              ps.w += 1;
            } else if (minorClubWon) {
              ps.w += 1;
            } else {
              ps.l += 1;
            }
          } else if (outs >= 15) {
            if (minorClubWon && er <= 3 && Math.random() < 0.72) ps.w += 1;
            else if (!minorClubWon && er >= 3 && Math.random() < 0.65) ps.l += 1;
          }
        } else {
          // Reliever entering a late close save situation (leading 1-3 runs in 7th+)
          const enteredSaveOpp = Math.random() < 0.34;
          let blewSave = false;
          if (enteredSaveOpp && er >= 1) {
            const blowProb = !minorClubWon ? 0.55 : 0.22;
            if (Math.random() < blowProb) {
              ps.bs = (ps.bs ?? 0) + 1;
              blewSave = true;
            }
          }
          if (!blewSave && enteredSaveOpp && minorClubWon && er === 0) {
            ps.sv += 1;
          } else if (minorClubWon && Math.random() < 0.12) {
            ps.w += 1;
          } else if (!minorClubWon && er >= 2 && Math.random() < 0.35) {
            ps.l += 1;
          }
        }
      }

      // Gradual in-season prospect development toward potential
      // Boosted by Hitting Coach (Contact/Power), Pitching Coach (Velocity/Control) & Training Facility
      if (p.age <= 25 && p.overall < p.potential) {
        const gap = p.potential - p.overall;
        const labBoost = 1 + (trainingLvl - 1) * 0.15;
        const coachBoost = isPitcher
          ? staffMods.pitchingDevMult
          : staffMods.hittingDevMult;
        const growthChance =
          (p.age <= 21 ? 0.019 : 0.012) *
          labBoost *
          coachBoost *
          (gap >= 12 ? 1.25 : 0.85);
        if (Math.random() < growthChance) {
          if (!isPitcher) {
            const attrRoll = Math.random();
            if (attrRoll < 0.4) p.contact = Math.min(99, p.contact + 1);
            else if (attrRoll < 0.76) p.power = Math.min(99, p.power + 1);
            else if (attrRoll < 0.9) p.defense = Math.min(99, getSafePlayerDefense(p) + 1);
            else p.speed = Math.min(99, p.speed + 1);
          } else {
            const attrRoll = Math.random();
            if (attrRoll < 0.36) p.velocity = Math.min(99, p.velocity + 1);
            else if (attrRoll < 0.68)
              p.control = Math.min(99, (p.control ?? p.velocity) + 1);
            else if (attrRoll < 0.9 || p.role !== 'SP')
              p.movement = Math.min(99, Math.round(getPitcherMovement(p)) + 1);
            else p.stamina = Math.min(98, p.stamina + 1);
          }
          p.overall = Math.min(p.potential, recalcPlayerOverall(p));
        }
      }
    }
  }
}

// ============================================================================
// 5. ROSTER CALL-UP / SEND-DOWN / RELEASE ENGINE (MIN 12 HITTERS / 10 PITCHERS)
// ============================================================================

export const CALLUP_BOOST_REVERSAL_WINDOW_DAYS = 7;

export function computeProspectCallupBoost(player: Player): {
  fan: number;
  morale: number;
  owner: number;
} {
  if (player.potential >= 86) {
    return {fan: 3, morale: 1, owner: 1};
  }
  if (player.potential >= 78 || player.overall >= 66) {
    return {fan: 1, morale: 0, owner: 0};
  }
  return {fan: 0, morale: 0, owner: 0};
}

export function isEligibleForCallupBoost(
  player: Player,
  seasonYear: number,
): boolean {
  return player.lastCallupBoostSeason !== seasonYear;
}

export function hasActiveCallupBoostReversalWindow(
  player: Player,
  seasonYear: number,
  currentDayIndex: number,
): boolean {
  if (
    player.lastCallupBoostSeason !== seasonYear ||
    typeof player.callupBoostDay !== 'number'
  ) {
    return false;
  }
  const dayDiff = currentDayIndex - player.callupBoostDay;
  return (
    dayDiff >= 0 &&
    dayDiff <= CALLUP_BOOST_REVERSAL_WINDOW_DAYS &&
    (player.callupBoostAmount ?? 0) > 0
  );
}

interface CallupBoostResolution {
  granted: boolean;
  fanDelta: number;
  moraleDelta: number;
  ownerDelta: number;
}

function resolvePromotionCallupBoost(
  state: SeasonState,
  promoted: Player,
  pulseBaseline?: {fan: number; morale: number; owner: number},
): CallupBoostResolution {
  const currentSeason = state.year;
  const currentDay = state.currentDayIndex ?? 0;
  promoted.calledUpFromMinorsDay = currentDay;

  if (!isEligibleForCallupBoost(promoted, currentSeason)) {
    return {granted: false, fanDelta: 0, moraleDelta: 0, ownerDelta: 0};
  }

  const raw = computeProspectCallupBoost(promoted);
  if (raw.fan <= 0 && raw.morale <= 0 && raw.owner <= 0) {
    return {granted: false, fanDelta: 0, moraleDelta: 0, ownerDelta: 0};
  }

  const beforeFan = pulseBaseline?.fan ?? state.pulse?.fanApproval ?? 50;
  const afterFan = clampNum(beforeFan + raw.fan, 0, 100);
  const appliedFan = afterFan - beforeFan;

  const beforeMorale = pulseBaseline?.morale ?? state.pulse?.teamMorale ?? 60;
  const afterMorale = clampNum(beforeMorale + raw.morale, 0, 100);
  const appliedMorale = afterMorale - beforeMorale;

  const beforeOwner = pulseBaseline?.owner ?? state.pulse?.ownerApproval ?? 55;
  const afterOwner = clampNum(beforeOwner + raw.owner, 0, 100);
  const appliedOwner = afterOwner - beforeOwner;

  promoted.lastCallupBoostSeason = currentSeason;
  promoted.callupBoostDay = currentDay;
  promoted.callupBoostAmount = appliedFan;
  promoted.callupBoostMoraleAmount = appliedMorale;
  promoted.callupBoostOwnerAmount = appliedOwner;

  return {
    granted: appliedFan > 0 || appliedMorale > 0 || appliedOwner > 0,
    fanDelta: appliedFan,
    moraleDelta: appliedMorale,
    ownerDelta: appliedOwner,
  };
}

interface DemotionPulseResolution {
  revertedCallupBoost: boolean;
  fanDelta: number;
  moraleDelta: number;
  ownerDelta: number;
}

function resolveDemotionCallupReversal(
  state: SeasonState,
  demoted: Player,
): DemotionPulseResolution {
  const currentSeason = state.year;
  const currentDay = state.currentDayIndex ?? 0;

  if (
    demoted.lastCallupBoostSeason === currentSeason &&
    typeof demoted.callupBoostDay === 'number'
  ) {
    const dayDiff = currentDay - demoted.callupBoostDay;
    if (dayDiff >= 0 && dayDiff <= CALLUP_BOOST_REVERSAL_WINDOW_DAYS) {
      const fanRevert = Math.max(0, Math.round(demoted.callupBoostAmount ?? 0));
      const moraleRevert = Math.max(
        0,
        Math.round(demoted.callupBoostMoraleAmount ?? 0),
      );
      const ownerRevert = Math.max(
        0,
        Math.round(demoted.callupBoostOwnerAmount ?? 0),
      );

      // Reset eligibility so if they are later called up and stick >7 days,
      // they still earn their genuine once-per-season prospect call-up boost.
      demoted.lastCallupBoostSeason = undefined;
      demoted.callupBoostDay = undefined;
      demoted.callupBoostAmount = undefined;
      demoted.callupBoostMoraleAmount = undefined;
      demoted.callupBoostOwnerAmount = undefined;

      return {
        revertedCallupBoost:
          fanRevert > 0 || moraleRevert > 0 || ownerRevert > 0,
        fanDelta: -fanRevert,
        moraleDelta: -moraleRevert,
        ownerDelta: -ownerRevert,
      };
    }

    // Demoted after 7 days: earned once-per-season boost stays locked for this season
    // with zero reversal and zero Fan Confidence penalty.
    demoted.callupBoostAmount = 0;
    demoted.callupBoostMoraleAmount = 0;
    demoted.callupBoostOwnerAmount = 0;
    return {
      revertedCallupBoost: false,
      fanDelta: 0,
      moraleDelta: 0,
      ownerDelta: 0,
    };
  }

  // Regular Pro player who did not trigger a call-up boost this season:
  // zero extra Fan Confidence penalty (preserve mild clubhouse morale risk for star veterans only).
  let moraleDelta = 0;
  if (demoted.overall >= 76 || demoted.isAllStar) {
    moraleDelta = -3;
  } else if (demoted.overall >= 70) {
    moraleDelta = -1;
  }

  return {
    revertedCallupBoost: false,
    fanDelta: 0,
    moraleDelta,
    ownerDelta: 0,
  };
}

function repairUserLineupAndRotationAfterRemoval(
  team: Team,
  vacatedRotationSlot: number | null,
): void {
  // Ensure 9 active starters from healthy Pro bench if a starter left
  const activeStarters = team.roster.filter(
    (p) => !isPitcherPlayerSafe(p) && p.lineupSlot !== null,
  );
  if (activeStarters.length < 9) {
    const benchPool = team.roster
      .filter((p) => !isPitcherPlayerSafe(p) && p.lineupSlot === null)
      .sort(
        (a, b) =>
          (isPlayerInjured(a) ? 1 : 0) - (isPlayerInjured(b) ? 1 : 0) ||
          b.overall - a.overall,
      );
    const used = new Set(activeStarters.map((p) => p.lineupSlot));
    while (activeStarters.length < 9 && benchPool.length > 0) {
      const next = benchPool.shift()!;
      let slot = 1;
      while (used.has(slot) && slot <= 9) slot++;
      next.role = 'STARTER';
      next.lineupSlot = slot;
      used.add(slot);
      activeStarters.push(next);
    }
  }

  // If a rotation SP left and the user carries an extra SP in long relief, promote that SP
  // into the open rotation slot (NEVER convert an RP into an SP!).
  if (vacatedRotationSlot !== null) {
    const extraSp = team.roster
      .filter((p) => p.role === 'SP' && p.rotationSlot === null)
      .sort(
        (a, b) =>
          (isPlayerInjured(a) ? 1 : 0) - (isPlayerInjured(b) ? 1 : 0) ||
          b.overall - a.overall,
      )[0];
    if (extraSp) {
      extraSp.rotationSlot = vacatedRotationSlot;
      extraSp.bullpenSlot = null;
    }
  }

  normalizePitchingStaffSlotsPreserveRoles(team);
  syncTeamDefensiveAssignments(team);
}

/**
 * Directly options a Pro player down to the Minor League WITHOUT calling anyone up.
 * Strictly enforces the Min 12 Hitters / 10 Pitchers Pro roster floor.
 * Unlimited free movement with zero cooldowns and zero extra Fan Confidence penalties;
 * if the player earned a call-up boost within the last 7 days, reverts that exact boost
 * cleanly (net change 0) and resets their once-per-season eligibility.
 */
export function executeDirectSendDown(
  state: SeasonState,
  sendDownPlbId: string,
): {ok: boolean; message: string} {
  const team = state.teams[state.userTeamId];
  if (!team) return {ok: false, message: 'Club not found.'};

  const mlbIdx = team.roster.findIndex((p) => p.id === sendDownPlbId);
  if (mlbIdx < 0) return {ok: false, message: 'Active Pro player not found.'};

  const demoted = team.roster[mlbIdx];
  const check = validateManualProRosterChange(team, demoted, null);
  if (!check.ok) {
    return {
      ok: false,
      message:
        check.reason ??
        `Pro roster requires at least ${MIN_PRO_HITTERS} hitters and ${MIN_PRO_PITCHERS} pitchers.`,
    };
  }

  team.roster.splice(mlbIdx, 1);
  const vacatedRotationSlot = demoted.rotationSlot;

  demoted.level = 'MILB';
  demoted.lineupSlot = null;
  demoted.rotationSlot = null;
  demoted.bullpenSlot = null;
  if (demoted.role === 'STARTER') demoted.role = 'BENCH';
  if (demoted.role === 'CL') {
    demoted.role = 'RP';
    demoted.position = 'RP';
  }
  if (!Array.isArray(team.minorRoster)) team.minorRoster = [];
  team.minorRoster.unshift(demoted);

  repairUserLineupAndRotationAfterRemoval(team, vacatedRotationSlot);

  const demotionRes = resolveDemotionCallupReversal(state, demoted);

  const summary =
    demotionRes.revertedCallupBoost && demotionRes.fanDelta < 0
      ? `Optioned ${demoted.name} (${demoted.position}) to Minor League (call-up boost reverted · ${team.roster.length} PRO).`
      : `Optioned ${demoted.name} (${demoted.position}) to Minor League (${team.roster.length} PRO).`;
  applyPulseDelta(state, {
    fan: demotionRes.fanDelta,
    morale: demotionRes.moraleDelta,
    owner: demotionRes.ownerDelta,
    category: 'ROSTER',
    summary,
  });
  state.lastSimSummary = summary;
  return {ok: true, message: summary};
}

/**
 * Directly promotes a Minor League player to the Pro roster with no maximum roster cap.
 * NEVER converts an SP to an RP!
 * Prospect call-up Fan Confidence boost is capped to once per player per season.
 */
export function executeDirectCallUp(
  state: SeasonState,
  callUpMinorId: string,
): {ok: boolean; message: string} {
  const team = state.teams[state.userTeamId];
  if (!team) return {ok: false, message: 'Club not found.'};

  const minorIdx = team.minorRoster.findIndex((p) => p.id === callUpMinorId);
  if (minorIdx < 0) return {ok: false, message: 'Minor-league player not found.'};

  const promoted = team.minorRoster.splice(minorIdx, 1)[0];
  promoted.teamId = team.id;
  promoted.level = 'PLB';
  // Preserve exact persistent stamina/freshness across Minors -> Pro call-ups!
  // Only backfill truly missing/undefined values on legacy records.
  if (isPitcherPlayerSafe(promoted)) {
    hydrateBullpenStaminaOnPlayer(promoted, state.currentDayIndex ?? 0);
  } else if (
    typeof promoted.stamina !== 'number' ||
    !Number.isFinite(promoted.stamina)
  ) {
    promoted.stamina = 100;
  }

  if (!isPitcherPlayerSafe(promoted)) {
    promoted.rotationSlot = null;
    promoted.bullpenSlot = null;
    const currentStarters = team.roster.filter(
      (p) => !isPitcherPlayerSafe(p) && p.lineupSlot !== null,
    );
    if (currentStarters.length < 9 && !isPlayerInjured(promoted)) {
      const used = new Set(currentStarters.map((p) => p.lineupSlot));
      let slot = 1;
      while (used.has(slot) && slot <= 9) slot++;
      promoted.role = 'STARTER';
      promoted.lineupSlot = slot;
    } else {
      promoted.role = 'BENCH';
      promoted.lineupSlot = null;
    }
    team.roster.push(promoted);
  } else {
    team.roster.push(promoted);
    assignIncomingPitcherSlot(team, promoted, null);
    normalizePitchingStaffSlotsPreserveRoles(team);
  }

  syncTeamDefensiveAssignments(team);

  const promoRes = resolvePromotionCallupBoost(state, promoted);

  const summary =
    promoRes.fanDelta > 0
      ? `Promoted ${promoted.name} (${promoted.position}) to Pro Roster (+${promoRes.fanDelta} Fan Confidence · ${team.roster.length} PRO).`
      : `Promoted ${promoted.name} (${promoted.position}) to Pro Roster (${team.roster.length} PRO).`;
  applyPulseDelta(state, {
    fan: promoRes.fanDelta,
    morale: promoRes.moraleDelta,
    owner: promoRes.ownerDelta,
    category: 'ROSTER',
    summary,
  });
  state.lastSimSummary = summary;
  return {ok: true, message: summary};
}

/**
 * Releases a Pro player directly to Free Agency.
 * Strictly enforces the Min 12 Hitters / 10 Pitchers Pro roster floor.
 */
export function executeDirectReleaseProPlayer(
  state: SeasonState,
  releasePlbId: string,
): {ok: boolean; message: string} {
  const team = state.teams[state.userTeamId];
  if (!team) return {ok: false, message: 'Club not found.'};

  const mlbIdx = team.roster.findIndex((p) => p.id === releasePlbId);
  if (mlbIdx < 0) return {ok: false, message: 'Active Pro player not found.'};

  const released = team.roster[mlbIdx];
  const check = validateManualProRosterChange(team, released, null);
  if (!check.ok) {
    return {
      ok: false,
      message:
        check.reason ??
        `Pro roster requires at least ${MIN_PRO_HITTERS} hitters and ${MIN_PRO_PITCHERS} pitchers.`,
    };
  }

  const wasBeloved = isFanFavoritePlayer(released);
  const wasPublicEnemy = isPublicEnemyPlayer(released);
  const vacatedRotationSlot = released.rotationSlot;

  team.roster.splice(mlbIdx, 1);
  released.teamId = 'FA';
  released.level = 'FA';
  released.lineupSlot = null;
  released.rotationSlot = null;
  released.bullpenSlot = null;
  clearPlayerContractForFreeAgency(released, state.year);
  state.freeAgents.push(released);

  repairUserLineupAndRotationAfterRemoval(team, vacatedRotationSlot);

  let fanDelta = 0;
  let moraleDelta = 0;
  if (wasBeloved) {
    fanDelta -= 14;
    moraleDelta -= 4;
    if (state.pulse) {
      state.pulse.departureDemandPenaltyUntilDay = state.currentDayIndex + 14;
    }
  } else if (wasPublicEnemy) {
    fanDelta += 5;
    moraleDelta -= 1;
  } else if (released.overall >= 78 || released.isAllStar) {
    fanDelta -= 5;
    moraleDelta -= 4;
  } else if (released.overall >= 70) {
    fanDelta -= 2;
    moraleDelta -= 2;
  } else {
    moraleDelta -= 1;
  }

  const summary = wasBeloved
    ? `Fans Outraged as Beloved ${released.name} Departs! Released ${released.name} (${released.position}) to Free Agency (${team.roster.length} PRO).`
    : `Roster Move: Released ${released.name} (${released.position}) to Free Agency (${team.roster.length} PRO).`;

  applyPulseDelta(state, {
    fan: fanDelta,
    morale: moraleDelta,
    owner: 0,
    category: 'ROSTER',
    summary,
  });
  state.lastSimSummary = summary;
  return {ok: true, message: summary};
}

export function executeRosterSwapMove(
  state: SeasonState,
  callUpMinorId: string,
  sendDownMlbId: string,
): {ok: boolean; message: string} {
  const team = state.teams[state.userTeamId];
  if (!team) return {ok: false, message: 'Club not found.'};

  const minorIdx = team.minorRoster.findIndex((p) => p.id === callUpMinorId);
  const mlbIdx = team.roster.findIndex((p) => p.id === sendDownMlbId);
  if (minorIdx < 0) return {ok: false, message: 'Minor-league player not found.'};
  if (mlbIdx < 0) return {ok: false, message: 'Active Pro player not found.'};

  const promotedCand = team.minorRoster[minorIdx];
  const demotedCand = team.roster[mlbIdx];
  const check = validateManualProRosterChange(team, demotedCand, promotedCand);
  if (!check.ok) {
    return {
      ok: false,
      message:
        check.reason ??
        `Pro roster requires at least ${MIN_PRO_HITTERS} hitters and ${MIN_PRO_PITCHERS} pitchers.`,
    };
  }

  const promoted = team.minorRoster.splice(minorIdx, 1)[0];
  const demoted = team.roster.splice(mlbIdx, 1)[0];

  const vacatedLineupSlot = demoted.lineupSlot;
  const vacatedRotationSlot = demoted.rotationSlot;
  const demotedWasCloser = demoted.role === 'CL';

  // Move demoted Pro player down to Minor League (preserving their PLB batting/pitching AND minorStats!)
  demoted.level = 'MILB';
  demoted.lineupSlot = null;
  demoted.rotationSlot = null;
  demoted.bullpenSlot = null;
  if (demoted.role === 'STARTER') demoted.role = 'BENCH';
  if (demoted.role === 'CL') {
    demoted.role = 'RP';
    demoted.position = 'RP';
  }
  team.minorRoster.unshift(demoted);

  // Move promoted minor leaguer up to Pro Roster (preserving their minorStats, exact SP/RP role & exact persistent stamina!)
  promoted.level = 'PLB';
  const promotedIsPitcher = isPitcherPlayerSafe(promoted);
  if (promotedIsPitcher) {
    hydrateBullpenStaminaOnPlayer(promoted, state.currentDayIndex ?? 0);
  } else if (
    typeof promoted.stamina !== 'number' ||
    !Number.isFinite(promoted.stamina)
  ) {
    promoted.stamina = 100;
  }

  if (!promotedIsPitcher) {
    promoted.rotationSlot = null;
    promoted.bullpenSlot = null;
    if (vacatedLineupSlot !== null) {
      promoted.role = 'STARTER';
      promoted.lineupSlot = vacatedLineupSlot;
    } else {
      const currentStarters = team.roster.filter(
        (p) => !isPitcherPlayerSafe(p) && p.lineupSlot !== null,
      );
      if (currentStarters.length < 9) {
        const used = new Set(currentStarters.map((p) => p.lineupSlot));
        let slot = 1;
        while (used.has(slot) && slot <= 9) slot++;
        promoted.role = 'STARTER';
        promoted.lineupSlot = slot;
      } else {
        promoted.role = 'BENCH';
        promoted.lineupSlot = null;
      }
    }
    team.roster.push(promoted);
    repairUserLineupAndRotationAfterRemoval(team, vacatedRotationSlot);
  } else {
    promoted.lineupSlot = null;
    if (demotedWasCloser && promoted.role !== 'SP') {
      promoted.role = 'CL';
      promoted.position = 'CL';
    }
    team.roster.push(promoted);
    assignIncomingPitcherSlot(
      team,
      promoted,
      promoted.role === 'SP' ? vacatedRotationSlot : null,
    );
    repairUserLineupAndRotationAfterRemoval(
      team,
      promoted.role === 'SP' ? null : vacatedRotationSlot,
    );
  }

  // Evaluate demotion reversal first, then promotion's once-per-season boost against the post-demotion baseline
  // so clamping near 0/100 stays 100% net-zero reversible.
  const preFan = state.pulse?.fanApproval ?? 50;
  const preMorale = state.pulse?.teamMorale ?? 60;
  const preOwner = state.pulse?.ownerApproval ?? 55;

  const demotionRes = resolveDemotionCallupReversal(state, demoted);
  const midFan = clampNum(preFan + demotionRes.fanDelta, 0, 100);
  const midMorale = clampNum(preMorale + demotionRes.moraleDelta, 0, 100);
  const midOwner = clampNum(preOwner + demotionRes.ownerDelta, 0, 100);

  const promoRes = resolvePromotionCallupBoost(state, promoted, {
    fan: midFan,
    morale: midMorale,
    owner: midOwner,
  });

  const netFanDelta =
    clampNum(midFan + promoRes.fanDelta, 0, 100) - preFan;
  const netMoraleDelta =
    clampNum(midMorale + promoRes.moraleDelta, 0, 100) - preMorale;
  const netOwnerDelta =
    clampNum(midOwner + promoRes.ownerDelta, 0, 100) - preOwner;

  const boostSuffix =
    promoRes.fanDelta > 0 ? ` (+${promoRes.fanDelta} Fan Confidence)` : '';
  const summary = `Promoted ${promoted.name} (${promoted.position}) to Pro Roster${boostSuffix} and optioned ${demoted.name} (${demoted.position}) to Minor League.`;
  applyPulseDelta(state, {
    fan: netFanDelta,
    morale: netMoraleDelta,
    owner: netOwnerDelta,
    category: 'ROSTER',
    summary,
  });
  state.lastSimSummary = summary;
  return {ok: true, message: summary};
}

export function formatMinorQuickLine(player: Player): string {
  const isPitcher =
    player.role === 'SP' || player.role === 'RP' || player.role === 'CL';
  const ms = player.minorStats;
  if (!ms) return 'No MiLB stats yet';
  if (!isPitcher) {
    const b = ms.batting;
    if (b.ab <= 0) return `0 G · Awaiting MiLB debut`;
    const avg = b.h / b.ab;
    const avgStr = avg >= 1 ? '1.000' : avg.toFixed(3).replace(/^0/, '');
    const singles = Math.max(0, b.h - b.doubles - b.triples - b.hr);
    const slg = (singles + 2 * b.doubles + 3 * b.triples + 4 * b.hr) / b.ab;
    const obp = (b.h + b.bb) / Math.max(1, b.pa || b.ab + b.bb);
    const ops = obp + slg;
    const opsStr = ops >= 1 ? ops.toFixed(3) : ops.toFixed(3).replace(/^0/, '');
    return `${avgStr} AVG · ${b.hr} HR · ${b.rbi} RBI · ${opsStr} OPS`;
  }
  const p = ms.pitching;
  if (p.outs <= 0) return `0 G · Awaiting MiLB debut`;
  const era = ((p.er * 27) / p.outs).toFixed(2);
  const ip = `${Math.floor(p.outs / 3)}.${p.outs % 3}`;
  return `${p.w}-${p.l} · ${era} ERA · ${ip} IP · ${p.so} SO`;
}

export function getUnusedDraftRoundCap(): number {
  return round1(0.8);
}

export const INITIAL_SEASON_YEAR = SEASON_YEAR;
