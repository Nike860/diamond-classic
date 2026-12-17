import type {
  FranchisePulse,
  MarketDemandLevel,
  NegotiationMood,
  Player,
  PlayerInjury,
  SeasonState,
  StaffContractDemand,
  StaffMember,
  StaffRole,
  Team,
  TeamStaff,
} from './baseballTypes';
import {
  ETHNIC_NAME_POOLS,
  MarketTier,
  PlayerEthnicityKey,
  SEASON_YEAR,
} from './constants';
import {
  computePositionPlayerOverall,
  deriveDefaultDefense,
  getSafePlayerDefense,
} from './defenseEngine';
import {
  applyPulseDelta,
  clampNum,
  formatCreditsM,
  formatSalaryM,
  round1,
  round2,
} from './franchiseEngine';
import {
  publishInjuryReturnNotification,
  publishRivalInjuryToWire,
} from './leagueWireEngine';
import {
  buildStaffFanPulse,
  clampFanSentiment,
} from './utils/fanSentiment';
import {
  computeRelieverFatiguePenalties,
  getRelieverStamina,
  isStrictReliever,
} from './utils/bullpenFatigue';
import {
  computePitcherOverall,
  getPitcherMovement,
} from './utils/pitcherRatings';
import {assignDistinctPortraitSeedsForGroup} from './utils/portraitEngine';

// ============================================================================
// STAFF ROLE METADATA & CONFIG
// ============================================================================

export interface StaffRoleMeta {
  role: StaffRole;
  staffKey: keyof TeamStaff;
  title: string;
  shortTitle: string;
  minAge: number;
  maxAge: number;
  minSalaryM: number;
  maxSalaryM: number;
  description: string;
}

export const STAFF_ROLE_LIST: StaffRoleMeta[] = [
  {
    role: 'MANAGER',
    staffKey: 'manager',
    title: 'Manager',
    shortTitle: 'Manager',
    minAge: 42,
    maxAge: 68,
    minSalaryM: 1.6,
    maxSalaryM: 6.5,
    description:
      'Directs late-inning bullpen hooks, high-leverage reliever selection, and clutch execution in close games.',
  },
  {
    role: 'HITTING_COACH',
    staffKey: 'hittingCoach',
    title: 'Hitting Coach',
    shortTitle: 'Hitting',
    minAge: 36,
    maxAge: 64,
    minSalaryM: 1.0,
    maxSalaryM: 4.2,
    description:
      'Accelerates Contact & Power development across PLB and Minor Leagues while lifting team Batting AVG.',
  },
  {
    role: 'PITCHING_COACH',
    staffKey: 'pitchingCoach',
    title: 'Pitching Coach',
    shortTitle: 'Pitching',
    minAge: 36,
    maxAge: 65,
    minSalaryM: 1.0,
    maxSalaryM: 4.4,
    description:
      'Develops pitcher Velocity, Control & Movement across the organization and trims team ERA via sharper command.',
  },
  {
    role: 'MEDICAL_TRAINER',
    staffKey: 'medicalTrainer',
    title: 'Head Medical Trainer',
    shortTitle: 'Medical',
    minAge: 35,
    maxAge: 62,
    minSalaryM: 0.8,
    maxSalaryM: 3.4,
    description:
      'Lowers daily player injury frequency and accelerates Injured List recovery timelines.',
  },
  {
    role: 'HEAD_SCOUT',
    staffKey: 'headScout',
    title: 'Head Scout',
    shortTitle: 'Scout',
    minAge: 38,
    maxAge: 68,
    minSalaryM: 0.9,
    maxSalaryM: 3.8,
    description:
      'Controls sequential Draft prospect scouting speed (1–6d / prospect) and sharpens rating accuracy across the Draft, Free Agency & rival rosters.',
  },
];

export const STAFF_ROLE_META: Record<StaffRole, StaffRoleMeta> = {
  MANAGER: STAFF_ROLE_LIST[0],
  HITTING_COACH: STAFF_ROLE_LIST[1],
  PITCHING_COACH: STAFF_ROLE_LIST[2],
  MEDICAL_TRAINER: STAFF_ROLE_LIST[3],
  HEAD_SCOUT: STAFF_ROLE_LIST[4],
};

export type StaffLetterGrade =
  | 'A+'
  | 'A'
  | 'A-'
  | 'B+'
  | 'B'
  | 'B-'
  | 'C+'
  | 'C'
  | 'C-'
  | 'D+'
  | 'D';

/**
 * Maps a 0–100 numeric staff grade onto a crisp editorial letter grade
 * (36–48 starting rebuild staff map cleanly to D / D+ / C-).
 */
export function getStaffLetterGrade(grade: number): StaffLetterGrade {
  const g = clampNum(Math.round(grade), 0, 100);
  if (g >= 93) return 'A+';
  if (g >= 87) return 'A';
  if (g >= 82) return 'A-';
  if (g >= 77) return 'B+';
  if (g >= 71) return 'B';
  if (g >= 65) return 'B-';
  if (g >= 59) return 'C+';
  if (g >= 52) return 'C';
  if (g >= 45) return 'C-';
  if (g >= 40) return 'D+';
  return 'D';
}

// ============================================================================
// DETERMINISTIC HASH, SEEDED PRNG & SPECIALTY NOTES
// ============================================================================

export function hashString32(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seedStr: string): () => number {
  let s = hashString32(seedStr) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rngInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

const STAFF_ETHNICITIES: PlayerEthnicityKey[] = [
  'white',
  'hispanic',
  'black',
  'east_asian',
  'south_asian',
];

const STAFF_SPECIALTY_NOTES: Record<StaffRole, string[]> = {
  MANAGER: [
    'High-leverage bullpen tactician who stays one inning ahead of opponent pinch-hitters.',
    'Steady clubhouse leader prized for calm ninth-inning execution and roster poise.',
    'Aggressive matchup skipper who pulls fatigued starters before the third time through.',
    'Old-school dugout strategist emphasizing situational hitting and late-game fundamentals.',
    'Analytics-minded bench boss who maximizes reliever rest cycles across 162 games.',
  ],
  HITTING_COACH: [
    'Plate-discipline architect focused on pitch recognition and gap-to-gap line drives.',
    'Biomechanics swing specialist who unlocks loft and pull-side power in young hitters.',
    'Two-strike contact technician known for elevating batting averages up and down the order.',
    'Video-room hitting strategist who tailors individualized batting-cage plans daily.',
    'Hands-on instructor blending classic bat-path drills with modern exit-velocity metrics.',
  ],
  PITCHING_COACH: [
    'Pitch-design strategist focused on tunneling fastballs with sharp secondary breakers.',
    'Command-first pitching guru who trims walks and suppresses hard contact across the staff.',
    'Mechanical efficiency specialist who adds late life and protects starter durability.',
    'Game-planning veteran who pairs catcher sequencing with relentless strike-zone attack.',
    'Bullpen whisperer adept at turning raw high-velocity arms into reliable late-inning weapons.',
  ],
  MEDICAL_TRAINER: [
    'Preventative sports-medicine director specializing in oblique and soft-tissue care.',
    'Workload-monitoring clinician focused on keeping starters healthy through September.',
    'Rehabilitation specialist recognized for brisk, safe Injured List return protocols.',
    'Mobility and recovery innovator blending sleep science with targeted arm-care routines.',
    'Veteran clubhouse trainer dedicated to durability and rapid muscle-strain recovery.',
  ],
  HEAD_SCOUT: [
    'League-wide cross-checker with a sharp eye for amateur ceiling and projectable tools.',
    'Pro-scouting evaluator renowned for pinpoint reports on Free Agents and trade targets.',
    'Video-and-live-look director who strips noise out of raw minor-league stat lines.',
    'Veteran area-scout mentor who spots breakout velocity and plate-discipline traits early.',
    'Methodical talent grader prized for narrow projection spreads across all 30 systems.',
  ],
};

export function deriveStaffSpecialty(
  role: StaffRole,
  grade: number,
  seed: number,
): string {
  const list = STAFF_SPECIALTY_NOTES[role] ?? STAFF_SPECIALTY_NOTES.MANAGER;
  const base = list[Math.abs(seed) % list.length];
  if (grade >= 88) {
    return `Premier league authority — ${base.charAt(0).toLowerCase()}${base.slice(1)}`;
  }
  return base;
}

export function inferEthnicityFromName(
  name: string,
  fallbackId: string,
): PlayerEthnicityKey {
  const parts = name.trim().split(/\s+/);
  const first = parts[0] ?? '';
  const last = parts[parts.length - 1] ?? '';
  for (const eth of STAFF_ETHNICITIES) {
    const pool = ETHNIC_NAME_POOLS[eth];
    if (pool.last.includes(last) && pool.first.includes(first)) {
      return eth;
    }
  }
  for (const eth of STAFF_ETHNICITIES) {
    const pool = ETHNIC_NAME_POOLS[eth];
    if (pool.last.includes(last)) {
      return eth;
    }
  }
  return STAFF_ETHNICITIES[hashString32(fallbackId) % STAFF_ETHNICITIES.length];
}

function pickStaffNameWithEthnicity(
  rng: () => number,
  usedNames: Set<string>,
): {name: string; ethnicity: PlayerEthnicityKey} {
  const eth = STAFF_ETHNICITIES[Math.floor(rng() * STAFF_ETHNICITIES.length)];
  const pool = ETHNIC_NAME_POOLS[eth] ?? ETHNIC_NAME_POOLS.white;
  for (let i = 0; i < 30; i++) {
    const fn = pool.first[Math.floor(rng() * pool.first.length)];
    const ln = pool.last[Math.floor(rng() * pool.last.length)];
    const full = `${fn} ${ln}`;
    if (!usedNames.has(full)) {
      usedNames.add(full);
      return {name: full, ethnicity: eth};
    }
  }
  const fn = pool.first[Math.floor(rng() * pool.first.length)];
  const ln = pool.last[Math.floor(rng() * pool.last.length)];
  const fallback = `${fn} ${ln}`;
  usedNames.add(fallback);
  return {name: fallback, ethnicity: eth};
}

export function computeStaffSalaryM(role: StaffRole, grade: number): number {
  const meta = STAFF_ROLE_META[role];
  const norm = clampNum(grade, 0, 100) / 100;
  // Smooth curve: elite 85+ staff command meaningful premium in Franchise Credits
  const curved = Math.pow(norm, 1.45);
  const raw = meta.minSalaryM + (meta.maxSalaryM - meta.minSalaryM) * curved;
  return round1(clampNum(raw, meta.minSalaryM, meta.maxSalaryM));
}

export function createNeutralStaff(prefix = 'neutral'): TeamStaff {
  const mk = (role: StaffRole, name: string): StaffMember => {
    const seed = hashString32(`${prefix}_${role}`) % 9999;
    return {
      id: `${prefix}_${role.toLowerCase()}`,
      role,
      name,
      age: 50,
      grade: 50,
      salary: computeStaffSalaryM(role, 50),
      yearsRemaining: 2,
      signedSeason: SEASON_YEAR,
      ethnicity: 'white',
      portraitSeed: seed,
      specialty: deriveStaffSpecialty(role, 50, seed),
      investmentsCount: 0,
      demandBonus: 0,
      contractExpired: false,
      vacant: false,
      fanSentiment: 62,
      morale: 70,
    };
  };
  return {
    manager: mk('MANAGER', 'League Skipper'),
    hittingCoach: mk('HITTING_COACH', 'League Hitting Coach'),
    pitchingCoach: mk('PITCHING_COACH', 'League Pitching Coach'),
    medicalTrainer: mk('MEDICAL_TRAINER', 'League Trainer'),
    headScout: mk('HEAD_SCOUT', 'League Scout'),
  };
}

export function createVacantStaffPlaceholder(
  teamId: string,
  role: StaffRole,
  seasonYear: number,
): StaffMember {
  const meta = STAFF_ROLE_META[role];
  return {
    id: `${teamId}_vacant_${role.toLowerCase()}_${seasonYear}`,
    role,
    name: `Vacant ${meta.shortTitle} (Interim)`,
    age: 48,
    grade: 35,
    salary: 0,
    yearsRemaining: 0,
    signedSeason: seasonYear,
    ethnicity: 'white',
    portraitSeed: hashString32(`${teamId}|${role}|vacant`) % 9999,
    specialty:
      'Temporary interim coverage running at Grade 35 until a full-time hire is signed from the Staff Market.',
    investmentsCount: 0,
    demandBonus: 0,
    contractExpired: false,
    vacant: true,
    fanSentiment: 35,
    morale: 50,
    fanPulse: 'Fans await a permanent front-office hire for this role.',
  };
}

export function generateStaffMember(
  id: string,
  role: StaffRole,
  usedNames: Set<string>,
  seasonYear: number,
  options?: {
    marketTier?: MarketTier;
    rng?: () => number;
    minGrade?: number;
    maxGrade?: number;
    yearsRemaining?: number;
  },
): StaffMember {
  const rng = options?.rng ?? Math.random;
  const meta = STAFF_ROLE_META[role];
  const tierOffset =
    options?.marketTier === 'Large'
      ? 7
      : options?.marketTier === 'Small'
        ? -6
        : 0;

  let grade: number;
  if (
    typeof options?.minGrade === 'number' &&
    typeof options?.maxGrade === 'number'
  ) {
    grade = rngInt(rng, options.minGrade, options.maxGrade);
  } else {
    // Bell-ish distribution across 28..94 so clubs have clear strengths & weaknesses to manage
    const avg3 = (rng() + rng() + rng()) / 3;
    grade = Math.round(clampNum(28 + avg3 * 68 + tierOffset, 24, 96));
  }

  const age = rngInt(rng, meta.minAge, meta.maxAge);
  const salary = computeStaffSalaryM(role, grade);
  const yearsRemaining = options?.yearsRemaining ?? rngInt(rng, 1, 5);
  const {name, ethnicity} = pickStaffNameWithEthnicity(rng, usedNames);
  const portraitSeed = rngInt(rng, 1, 9999);

  return {
    id,
    role,
    name,
    age,
    grade,
    salary,
    yearsRemaining,
    signedSeason: seasonYear,
    ethnicity,
    portraitSeed,
    specialty: deriveStaffSpecialty(role, grade, portraitSeed),
    investmentsCount: 0,
    demandBonus: 0,
    contractExpired: false,
    vacant: false,
  };
}

export function generateTeamStaff(
  teamId: string,
  marketTier: MarketTier,
  usedNames: Set<string>,
  seasonYear: number,
  rng?: () => number,
  isUserRebuild = false,
): TeamStaff {
  const gen = rng ?? Math.random;
  const gradeOpts = isUserRebuild
    ? {marketTier, rng: gen, minGrade: 36, maxGrade: 48}
    : {marketTier, rng: gen};
  const staff: TeamStaff = {
    manager: generateStaffMember(
      `${teamId}_st_mgr`,
      'MANAGER',
      usedNames,
      seasonYear,
      gradeOpts,
    ),
    hittingCoach: generateStaffMember(
      `${teamId}_st_hit`,
      'HITTING_COACH',
      usedNames,
      seasonYear,
      gradeOpts,
    ),
    pitchingCoach: generateStaffMember(
      `${teamId}_st_pit`,
      'PITCHING_COACH',
      usedNames,
      seasonYear,
      gradeOpts,
    ),
    medicalTrainer: generateStaffMember(
      `${teamId}_st_med`,
      'MEDICAL_TRAINER',
      usedNames,
      seasonYear,
      gradeOpts,
    ),
    headScout: generateStaffMember(
      `${teamId}_st_sct`,
      'HEAD_SCOUT',
      usedNames,
      seasonYear,
      gradeOpts,
    ),
  };
  assignDistinctPortraitSeedsForGroup(getTeamStaffList(staff), {isCoach: true});
  return staff;
}

/**
 * Guarantees that on fresh season creation, at least 2 of the user's 5 starting
 * staff members begin with `yearsRemaining: 1` so end-of-season contract decisions
 * are immediately meaningful in Season 1.
 */
export function ensureStartingStaffExpirations(staff: TeamStaff): void {
  const list = getTeamStaffList(staff);
  const expiring = list.filter((s) => s.yearsRemaining <= 1);
  if (expiring.length >= 2) return;

  const nonExpiring = list.filter((s) => s.yearsRemaining > 1);
  // Shuffle non-expiring and assign 1-year deals until 2 staffers are on expiring deals
  for (let i = nonExpiring.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [nonExpiring[i], nonExpiring[j]] = [nonExpiring[j], nonExpiring[i]];
  }
  const needed = 2 - expiring.length;
  for (let i = 0; i < Math.min(needed, nonExpiring.length); i++) {
    nonExpiring[i].yearsRemaining = 1;
  }
}

export function generateStaffMarket(
  usedNames: Set<string>,
  seasonYear: number,
  rng?: () => number,
): StaffMember[] {
  const gen = rng ?? Math.random;
  const market: StaffMember[] = [];
  // 6 candidates per role spanning bargain (38-55), solid (58-74), strong (75-86), and elite (87-97)
  const gradeBands: Array<[number, number]> = [
    [88, 97],
    [79, 87],
    [70, 78],
    [60, 69],
    [48, 59],
    [35, 47],
  ];

  let seq = 0;
  for (const meta of STAFF_ROLE_LIST) {
    for (const [minG, maxG] of gradeBands) {
      seq++;
      market.push(
        generateStaffMember(
          `st_mkt_${seasonYear}_${seq}`,
          meta.role,
          usedNames,
          seasonYear,
          {rng: gen, minGrade: minG, maxGrade: maxG},
        ),
      );
    }
  }
  assignDistinctPortraitSeedsForGroup(market, {isCoach: true});
  return market;
}

export function getTeamStaffList(staff?: TeamStaff): StaffMember[] {
  if (!staff) return [];
  return [
    staff.manager,
    staff.hittingCoach,
    staff.pitchingCoach,
    staff.medicalTrainer,
    staff.headScout,
  ].filter(Boolean);
}

export function getStaffByRole(
  staff: TeamStaff | undefined,
  role: StaffRole,
): StaffMember | undefined {
  if (!staff) return undefined;
  return staff[STAFF_ROLE_META[role].staffKey];
}

export function getTeamStaffPayroll(team?: Team): number {
  if (!team?.staff) return 0;
  const total = getTeamStaffList(team.staff).reduce(
    (sum, s) => sum + (s.vacant ? 0 : s.salary ?? 0),
    0,
  );
  return round1(total);
}

export function getStaffBuyoutCostM(current: StaffMember): number {
  if (current.vacant || current.contractExpired || current.yearsRemaining <= 0) {
    return 0;
  }
  // Fair buyout: 50% of remaining contract value (capped gently so user can actively reshape staff)
  const raw = current.salary * Math.max(1, current.yearsRemaining) * 0.5;
  return round1(clampNum(raw, 0.4, 14.0));
}

export function getExpiredUserStaff(state: SeasonState): StaffMember[] {
  const team = state.teams[state.userTeamId];
  if (!team?.staff) return [];
  return getTeamStaffList(team.staff).filter(
    (s) => Boolean(s.contractExpired) && !s.vacant,
  );
}

export function getVacantUserStaff(state: SeasonState): StaffMember[] {
  const team = state.teams[state.userTeamId];
  if (!team?.staff) return [];
  return getTeamStaffList(team.staff).filter((s) => Boolean(s.vacant));
}

// ============================================================================
// STAFF UPGRADES & TRAINING (INVEST / UPGRADE)
// ============================================================================

export interface StaffUpgradeSpec {
  canUpgrade: boolean;
  reason?: string;
  costM: number; // 2.5M CR .. 8.0M CR
  gradeGain: number; // +3..+5 (clamped to cap at 100)
  nextGrade: number;
  demandBumpM: number; // +0.35M..+0.55M CR added to future contract demand
}

export function getStaffUpgradeSpec(member: StaffMember): StaffUpgradeSpec {
  if (member.vacant) {
    return {
      canUpgrade: false,
      reason: 'Hire a full-time staff member first.',
      costM: 0,
      gradeGain: 0,
      nextGrade: member.grade,
      demandBumpM: 0,
    };
  }
  if (member.grade >= 100) {
    return {
      canUpgrade: false,
      reason: 'Maximum Grade (100/100) reached.',
      costM: 0,
      gradeGain: 0,
      nextGrade: 100,
      demandBumpM: 0,
    };
  }

  const investments = member.investmentsCount ?? 0;
  const gradeNorm = clampNum(member.grade, 20, 99) / 100;
  const rawCost = 2.5 + Math.pow(gradeNorm, 1.55) * 4.5 + investments * 0.45;
  const costM = round1(clampNum(rawCost, 2.5, 8.0));

  const rawGain = member.grade < 65 ? 5 : member.grade < 84 ? 4 : 3;
  const nextGrade = Math.min(100, member.grade + rawGain);
  const gradeGain = nextGrade - member.grade;

  const demandBumpM =
    member.role === 'MANAGER'
      ? 0.55
      : member.role === 'PITCHING_COACH' || member.role === 'HITTING_COACH'
        ? 0.45
        : 0.35;

  return {
    canUpgrade: gradeGain > 0,
    costM,
    gradeGain,
    nextGrade,
    demandBumpM,
  };
}

export function investInStaffUpgrade(
  state: SeasonState,
  role: StaffRole,
): {
  ok: boolean;
  message: string;
  newGrade?: number;
  gradeGain?: number;
  costM?: number;
} {
  const team = state.teams[state.userTeamId];
  if (!team?.staff) {
    return {ok: false, message: 'Club staff record not available.'};
  }
  const meta = STAFF_ROLE_META[role];
  const member = team.staff[meta.staffKey];
  if (!member) {
    return {ok: false, message: 'Staff member not found.'};
  }

  const spec = getStaffUpgradeSpec(member);
  if (!spec.canUpgrade) {
    return {ok: false, message: spec.reason ?? 'Cannot upgrade staff member.'};
  }

  if (team.finances.cashReserve < spec.costM) {
    return {
      ok: false,
      message: `Insufficient Operating Cash Reserve (need ${formatCreditsM(spec.costM)}, have ${formatCreditsM(team.finances.cashReserve)}).`,
    };
  }

  const prevGrade = member.grade;
  team.finances.cashReserve = round2(team.finances.cashReserve - spec.costM);
  team.finances.upgradeSpend = round2(team.finances.upgradeSpend + spec.costM);

  member.grade = spec.nextGrade;
  member.investmentsCount = (member.investmentsCount ?? 0) + 1;
  member.demandBonus = round2((member.demandBonus ?? 0) + spec.demandBumpM);
  if (prevGrade < 88 && member.grade >= 88) {
    member.specialty = deriveStaffSpecialty(
      member.role,
      member.grade,
      member.portraitSeed ?? 1,
    );
  }

  const summary = `Staff Training (${formatCreditsM(spec.costM)}): ${meta.title} ${member.name} upgraded Grade ${prevGrade} → ${member.grade} (+${spec.gradeGain}). Future salary ask +${spec.demandBumpM.toFixed(2)}M CR.`;

  applyPulseDelta(state, {
    morale: 1,
    owner: team.finances.cashReserve >= 8 ? 1 : 0,
    category: 'STAFF',
    summary,
  });
  state.lastSimSummary = summary;

  return {
    ok: true,
    message: summary,
    newGrade: member.grade,
    gradeGain: spec.gradeGain,
    costM: spec.costM,
  };
}

// ============================================================================
// STAFF CONTRACT DEMAND & MULTI-ROUND EXTENSION NEGOTIATION ENGINE
// ============================================================================

export function computeStaffContractDemand(
  member: StaffMember,
  team?: Team | null,
  pulse?: FranchisePulse,
): StaffContractDemand {
  const meta = STAFF_ROLE_META[member.role];
  const baseGradeSalary = computeStaffSalaryM(member.role, member.grade);
  const upgradePremiumM = round2(member.demandBonus ?? 0);
  const investments = member.investmentsCount ?? 0;

  // Age curve for preferred term and AAV
  let askedYears = 3;
  let ageMult = 1.0;
  let ageFactorNote = '';
  if (member.age <= 44) {
    askedYears = member.grade >= 78 ? 5 : 4;
    ageMult = 1.02;
    ageFactorNote = `Age ${member.age} rising executive — targets ${askedYears}-yr security`;
  } else if (member.age <= 57) {
    askedYears = member.grade >= 82 ? 4 : 3;
    ageMult = 1.05;
    ageFactorNote = `Age ${member.age} prime tenure — commands peak annual rate`;
  } else if (member.age <= 63) {
    askedYears = 2;
    ageMult = 0.97;
    ageFactorNote = `Age ${member.age} seasoned veteran — prefers focused 2-yr term`;
  } else {
    askedYears = 1;
    ageMult = 0.9;
    ageFactorNote = `Age ${member.age} elder statesman — seeks 1-yr year-to-year pact`;
  }

  // Team performance & clubhouse environment
  let perfMult = 1.0;
  let perfFactorNote = 'Standard market valuation for club tenure';
  if (team) {
    const games = team.wins + team.losses;
    const winPct = games > 0 ? team.wins / games : 0.5;
    const morale = pulse?.teamMorale ?? 68;
    if (games >= 20 && winPct >= 0.56) {
      perfMult = 1.06;
      perfFactorNote = `Winning ${team.wins}-${team.losses} campaign raises market stock (+6%)`;
    } else if (games >= 20 && winPct <= 0.42) {
      perfMult = morale < 55 ? 1.05 : 0.97;
      perfFactorNote =
        morale < 55
          ? `Tough ${team.wins}-${team.losses} season & low morale adds retention premium`
          : `Rebuilding ${team.wins}-${team.losses} finish moderates market ask`;
    } else if (morale >= 76) {
      perfMult = 0.97;
      perfFactorNote = `Strong clubhouse culture encourages a modest hometown discount`;
    }
  }

  const rawAsk = baseGradeSalary * ageMult * perfMult + upgradePremiumM;
  const askedSalary = round1(
    clampNum(rawAsk, meta.minSalaryM, meta.maxSalaryM + 3.8),
  );

  const marketDemand: MarketDemandLevel =
    member.grade >= 82 || investments >= 2
      ? 'High'
      : member.grade >= 62
        ? 'Moderate'
        : 'Low';

  const upgradeNote =
    investments > 0
      ? `${investments} club training ${investments === 1 ? 'investment' : 'investments'} raised next-contract ask by +${upgradePremiumM.toFixed(2)}M CR/yr`
      : 'No training upgrade surcharge yet';

  return {
    askedSalary,
    askedYears,
    baseGradeSalary,
    upgradePremiumM,
    ageFactorNote,
    perfFactorNote,
    upgradeNote,
    marketDemand,
  };
}

export function previewStaffOfferLikelihood(
  member: StaffMember,
  demand: StaffContractDemand,
  offeredSalary: number,
  offeredYears: number,
  pulse?: FranchisePulse,
): {likelihoodPct: number; mood: NegotiationMood} {
  const aavRatio = offeredSalary / Math.max(0.5, demand.askedSalary);
  const yrDiff = offeredYears - demand.askedYears;

  let termAdj = 0;
  if (yrDiff === 0) {
    termAdj = 0.03;
  } else if (member.age <= 48) {
    termAdj = yrDiff > 0 ? Math.min(0.05, yrDiff * 0.02) : yrDiff * 0.05;
  } else if (member.age >= 61) {
    termAdj = yrDiff < 0 ? -Math.abs(yrDiff) * 0.025 : -yrDiff * 0.03;
  } else {
    termAdj = -Math.abs(yrDiff) * 0.035;
  }

  const moraleAdj = ((pulse?.teamMorale ?? 68) - 65) * 0.0012;
  const composite = aavRatio + termAdj + moraleAdj;
  const likelihoodPct = Math.round(
    clampNum((composite - 0.72) / 0.31, 0, 1) * 100,
  );

  let mood: NegotiationMood = 'Reluctant';
  if (composite >= 0.99) mood = 'Eager';
  else if (composite >= 0.88) mood = 'Considering';
  else mood = 'Reluctant';

  return {likelihoodPct, mood};
}

export interface StaffOfferEvaluationResult {
  accepted: boolean;
  walkedAway: boolean;
  mood: NegotiationMood;
  likelihoodPct: number;
  patienceCost: number;
  counterSalary: number;
  counterYears: number;
  feedbackText: string;
}

export function evaluateStaffContractOffer(
  member: StaffMember,
  demand: StaffContractDemand,
  offeredSalary: number,
  offeredYears: number,
  patienceLeft: number,
  pulse?: FranchisePulse,
): StaffOfferEvaluationResult {
  const preview = previewStaffOfferLikelihood(
    member,
    demand,
    offeredSalary,
    offeredYears,
    pulse,
  );
  const aavRatio = offeredSalary / Math.max(0.5, demand.askedSalary);
  const meta = STAFF_ROLE_META[member.role];
  const investments = member.investmentsCount ?? 0;

  const acceptThreshold =
    demand.marketDemand === 'High'
      ? 90
      : demand.marketDemand === 'Low'
        ? 80
        : 85;

  if (
    preview.likelihoodPct >= acceptThreshold ||
    (preview.likelihoodPct >= acceptThreshold - 9 &&
      Math.random() * 100 < preview.likelihoodPct - 6)
  ) {
    return {
      accepted: true,
      walkedAway: false,
      mood: 'Accepted',
      likelihoodPct: 100,
      patienceCost: 0,
      counterSalary: offeredSalary,
      counterYears: offeredYears,
      feedbackText: `"Agreed! ${formatSalaryM(offeredSalary)} over ${offeredYears} ${offeredYears === 1 ? 'year' : 'years'} reflects my Grade ${member.grade} track record as ${meta.title}. Excited to keep building here."`,
    };
  }

  const severeLowball = aavRatio < 0.72;
  const patienceCost = severeLowball ? 2 : 1;
  const remainingAfter = patienceLeft - patienceCost;

  const counterSalary = round1(
    Math.max(
      offeredSalary + 0.1,
      aavRatio >= 0.86
        ? demand.askedSalary * 0.96
        : demand.askedSalary * 0.985,
    ),
  );
  const counterYears = demand.askedYears;

  const upgradeRef =
    investments > 0
      ? ` after ${investments} advanced training ${investments === 1 ? 'upgrade' : 'upgrades'}`
      : '';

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
        ? `"${formatSalaryM(offeredSalary)} is well below what a Grade ${member.grade} ${meta.title} earns${upgradeRef}. I'm stepping away from extension talks."`
        : `"We couldn't bridge the gap to ${formatSalaryM(counterSalary)} over ${counterYears} ${counterYears === 1 ? 'yr' : 'yrs'}. You can revisit or explore the Staff Market."`,
    };
  }

  let feedbackText = '';
  if (severeLowball) {
    feedbackText = `"Respectfully, ${formatSalaryM(offeredSalary)} undervalues a Grade ${member.grade} ${meta.title}${upgradeRef}. I'm looking closer to ${formatSalaryM(counterSalary)} for ${counterYears} ${counterYears === 1 ? 'yr' : 'yrs'}."`;
  } else if (offeredYears !== demand.askedYears && aavRatio >= 0.9) {
    feedbackText = `"The annual rate of ${formatSalaryM(offeredSalary)} is close, but at age ${member.age} I really want a ${counterYears}-year commitment around ${formatSalaryM(counterSalary)}."`;
  } else {
    feedbackText = `"With a Grade ${member.grade} profile${upgradeRef}, competing clubs will pay near ${formatSalaryM(counterSalary)} over ${counterYears} ${counterYears === 1 ? 'yr' : 'yrs'}."`;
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

export function applyStaffContractExtension(
  state: SeasonState,
  role: StaffRole,
  salaryM: number,
  years: number,
  demand: StaffContractDemand,
): {ok: boolean; message: string} {
  const team = state.teams[state.userTeamId];
  if (!team?.staff) return {ok: false, message: 'Club staff not found.'};
  const meta = STAFF_ROLE_META[role];
  const member = team.staff[meta.staffKey];
  if (!member || member.vacant) {
    return {ok: false, message: 'No active staff member in this role.'};
  }

  const prevSalary = member.salary;
  member.salary = round1(salaryM);
  member.yearsRemaining = clampNum(Math.round(years), 1, 5);
  member.signedSeason = state.year;
  member.contractExpired = false;
  member.vacant = false;
  // Upgrade premium is now baked into their newly signed contract salary
  member.demandBonus = 0;

  const fanDelta = member.grade >= 82 ? 2 : 0;
  const moraleDelta = 2;
  const ownerDelta = salaryM <= demand.askedSalary ? 1 : -1;

  const summary = `Re-signed ${meta.title} ${member.name} (Grade ${member.grade}) to ${formatSalaryM(member.salary)} / ${member.yearsRemaining}y (prev ${formatSalaryM(prevSalary)}).`;
  applyPulseDelta(state, {
    fan: fanDelta,
    morale: moraleDelta,
    owner: ownerDelta,
    category: 'STAFF',
    summary,
  });
  state.lastSimSummary = summary;
  return {ok: true, message: summary};
}

export function letStaffMemberWalk(
  state: SeasonState,
  role: StaffRole,
): {ok: boolean; message: string} {
  const team = state.teams[state.userTeamId];
  if (!team?.staff) return {ok: false, message: 'Club staff not found.'};
  const meta = STAFF_ROLE_META[role];
  const current = team.staff[meta.staffKey];
  if (!current || current.vacant) {
    return {ok: false, message: 'Role is already vacant.'};
  }

  // Send departing staff member to the Staff Market with updated market valuation
  const marketDemand = computeStaffContractDemand(current, team, state.pulse);
  state.staffMarket.unshift({
    ...current,
    salary: marketDemand.askedSalary,
    yearsRemaining: marketDemand.askedYears,
    contractExpired: false,
    vacant: false,
    demandBonus: 0,
  });

  // Mark role vacant with safe interim coverage
  team.staff[meta.staffKey] = createVacantStaffPlaceholder(
    team.id,
    role,
    state.year,
  );

  const fanDelta = current.grade >= 85 ? -2 : 0;
  const moraleDelta = current.grade >= 80 ? -2 : -1;
  const summary = `Let ${meta.title} ${current.name} (Grade ${current.grade}) walk to the Staff Market. Position is now Vacant (Interim Grade 35) until filled.`;

  applyPulseDelta(state, {
    fan: fanDelta,
    morale: moraleDelta,
    owner: 0,
    category: 'STAFF',
    summary,
  });
  state.lastSimSummary = summary;
  return {ok: true, message: summary};
}

// ============================================================================
// END-OF-SEASON STAFF CONTRACT EVALUATION (ALL 30 CLUBS)
// ============================================================================

export function processEndOfSeasonStaffContracts(
  state: SeasonState,
): StaffMember[] {
  if (state.offseasonStaffEvaluated) {
    return getExpiredUserStaff(state);
  }
  state.offseasonStaffEvaluated = true;

  const userExpired: StaffMember[] = [];
  const usedNames = collectAllNames(state);

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team?.staff) continue;
    const isUser = tid === state.userTeamId;

    for (const meta of STAFF_ROLE_LIST) {
      const member = team.staff[meta.staffKey];
      if (!member || member.vacant) continue;

      member.yearsRemaining = Math.max(0, (member.yearsRemaining ?? 1) - 1);

      if (member.yearsRemaining <= 0) {
        if (isUser) {
          member.contractExpired = true;
          userExpired.push(member);
        } else {
          // AI clubs automatically retain strong staff or hire a replacement
          if (member.grade >= 62 && Math.random() < 0.78) {
            const dem = computeStaffContractDemand(member, team);
            member.salary = dem.askedSalary;
            member.yearsRemaining = dem.askedYears;
            member.signedSeason = state.year;
            member.contractExpired = false;
            member.demandBonus = 0;
          } else {
            const mktIdx = state.staffMarket.findIndex(
              (c) => c.role === meta.role,
            );
            if (mktIdx >= 0) {
              const [hired] = state.staffMarket.splice(mktIdx, 1);
              team.staff[meta.staffKey] = {
                ...hired,
                signedSeason: state.year,
                contractExpired: false,
                vacant: false,
              };
            } else {
              team.staff[meta.staffKey] = generateStaffMember(
                `${team.id}_st_${meta.role.toLowerCase()}_${state.year + 1}`,
                meta.role,
                usedNames,
                state.year + 1,
                {marketTier: team.finances?.marketTier ?? 'Mid'},
              );
            }
          }
        }
      }
    }
  }

  if (userExpired.length > 0) {
    const names = userExpired
      .map((s) => `${STAFF_ROLE_META[s.role].shortTitle} ${s.name}`)
      .join(', ');
    applyPulseDelta(state, {
      category: 'STAFF',
      summary: `End of ${state.year} Season: ${userExpired.length} staff ${userExpired.length === 1 ? 'contract expired' : 'contracts expired'} (${names}). Review to negotiate extensions or let walk.`,
    });
  }

  return userExpired;
}

/**
 * Ensures every role on the user's club is filled before starting the next season
 * if the manager clicks Advance to Next Season with unresolved vacancies or expirations.
 */
export function autoResolveUnresolvedUserStaff(state: SeasonState): string[] {
  const team = state.teams[state.userTeamId];
  if (!team?.staff) return [];
  const actions: string[] = [];
  const usedNames = collectAllNames(state);

  for (const meta of STAFF_ROLE_LIST) {
    const cur = team.staff[meta.staffKey];
    if (!cur || cur.vacant || cur.contractExpired || cur.yearsRemaining <= 0) {
      // If expired (not let walk), release them to market first
      if (cur && !cur.vacant && cur.contractExpired) {
        const dem = computeStaffContractDemand(cur, team, state.pulse);
        state.staffMarket.push({
          ...cur,
          salary: dem.askedSalary,
          yearsRemaining: dem.askedYears,
          contractExpired: false,
          vacant: false,
          demandBonus: 0,
        });
      }
      // Hire best affordable candidate from Staff Market for this role
      const candidates = state.staffMarket
        .filter((c) => c.role === meta.role)
        .sort((a, b) => b.grade - a.grade);
      const chosen =
        candidates.find((c) => c.salary <= meta.maxSalaryM * 0.8) ??
        candidates[0];
      if (chosen) {
        const idx = state.staffMarket.findIndex((c) => c.id === chosen.id);
        if (idx >= 0) state.staffMarket.splice(idx, 1);
        team.staff[meta.staffKey] = {
          ...chosen,
          signedSeason: state.year + 1,
          contractExpired: false,
          vacant: false,
        };
        actions.push(
          `Auto-filled ${meta.title}: signed ${chosen.name} (Grade ${chosen.grade}, ${formatSalaryM(chosen.salary)}/${chosen.yearsRemaining}y).`,
        );
      } else {
        const fresh = generateStaffMember(
          `${team.id}_st_${meta.role.toLowerCase()}_${state.year + 1}`,
          meta.role,
          usedNames,
          state.year + 1,
          {marketTier: team.finances?.marketTier ?? 'Mid'},
        );
        team.staff[meta.staffKey] = fresh;
        actions.push(
          `Auto-filled ${meta.title}: signed ${fresh.name} (Grade ${fresh.grade}).`,
        );
      }
    }
  }
  return actions;
}

// ============================================================================
// EXACT LIVE SIMULATION MODIFIERS (SHARED BY ENGINE & UI BREAKDOWN)
// ============================================================================

export interface ActiveStaffModifiers {
  managerGrade: number;
  clutchWinEdge: number; // applied to batting/pitching norm in close late innings (e.g. -0.055..+0.055)
  clutchWinPctLabel: string; // e.g. '+3.4%'
  starterHookScale: number; // multiplier on starter pitch budget in innings 6-9 (0.84..1.14)
  highLeverageBullpenIq: number; // 0..1 probability of choosing optimal rested high-OVR reliever
  bullpenIqLabel: string;

  hittingCoachGrade: number;
  battingAvgMod: number; // -0.012 at grade 0 up to +0.015 at grade 100
  hittingDevMult: number; // 0.65x..1.60x multiplier on Contact & Power dev ticks

  pitchingCoachGrade: number;
  pitchingSimEdge: number; // -0.095..+0.095 on strikeout/command & run prevention
  eraDeltaEstimate: number; // approx ERA impact (-0.42..+0.38)
  pitchingDevMult: number; // 0.65x..1.60x multiplier on Velocity & Control dev ticks

  medicalTrainerGrade: number;
  injuryRiskMult: number; // 1.45x at grade 0 down to 0.55x at grade 100
  injuryRiskDeltaPct: number; // e.g. -34% or +22%
  recoverySpeedBonus: number; // 0..0.44 daily chance of extra recovery day
  initialInjuryDurationScale: number; // 1.22x at grade 0 down to 0.76x at grade 100
  recoverySpeedLabel: string;

  headScoutGrade: number;
  scoutingSpread: number; // ±0..±20 rating uncertainty
  scoutingTierLabel: 'Pinpoint' | 'Reliable' | 'Moderate' | 'Uncertain';
  scoutingMinDays: number;
  scoutingMaxDays: number;
  scoutingAvgDays: number;
  scoutingSpeedRangeLabel: string; // e.g. '2–3d / prospect'
  scoutingEst70DayCapacity: number; // approx prospects completable in the 70d Day 40->110 window
}

export interface HeadScoutSpeedProfile {
  minDays: number;
  maxDays: number;
  avgDays: number;
  fastChancePct: number; // 0..100 probability of taking minDays (else maxDays)
  rangeLabel: string; // e.g. '2–3d / prospect'
  shortRangeLabel: string; // e.g. '2–3d'
  est70DayCapacity: number;
}

/**
 * Grade-driven sequential Draft scouting speed tiers.
 * Every individual prospect strictly requires at least 1 full day of Head Scout time.
 */
export function getHeadScoutSpeedProfile(
  headScoutGrade: number,
): HeadScoutSpeedProfile {
  const g = clampNum(Math.round(headScoutGrade), 0, 100);
  if (g >= 90) {
    // 1d for ~65%, 2d for ~35% (avg ~1.35d => ~51 prospects in 70d)
    return {
      minDays: 1,
      maxDays: 2,
      avgDays: 1.35,
      fastChancePct: 65,
      rangeLabel: '1–2d / prospect',
      shortRangeLabel: '1–2d',
      est70DayCapacity: 51,
    };
  }
  if (g >= 75) {
    // 2d for ~70%, 3d for ~30% (avg ~2.30d => ~30 prospects in 70d)
    return {
      minDays: 2,
      maxDays: 3,
      avgDays: 2.3,
      fastChancePct: 70,
      rangeLabel: '2–3d / prospect',
      shortRangeLabel: '2–3d',
      est70DayCapacity: 30,
    };
  }
  if (g >= 55) {
    // 3d for ~60%, 4d for ~40% (avg ~3.40d => ~20 prospects in 70d)
    return {
      minDays: 3,
      maxDays: 4,
      avgDays: 3.4,
      fastChancePct: 60,
      rangeLabel: '3–4d / prospect',
      shortRangeLabel: '3–4d',
      est70DayCapacity: 20,
    };
  }
  if (g >= 35) {
    // 4d for ~50%, 5d for ~50% (avg ~4.50d => ~15 prospects in 70d)
    return {
      minDays: 4,
      maxDays: 5,
      avgDays: 4.5,
      fastChancePct: 50,
      rangeLabel: '4–5d / prospect',
      shortRangeLabel: '4–5d',
      est70DayCapacity: 15,
    };
  }
  // 0–34: 5d for ~50%, 6d for ~50% (avg ~5.50d => ~12 prospects in 70d)
  return {
    minDays: 5,
    maxDays: 6,
    avgDays: 5.5,
    fastChancePct: 50,
    rangeLabel: '5–6d / prospect',
    shortRangeLabel: '5–6d',
    est70DayCapacity: 12,
  };
}

export function computeScoutingSpread(grade: number): {
  spread: number;
  tierLabel: 'Pinpoint' | 'Reliable' | 'Moderate' | 'Uncertain';
} {
  const g = clampNum(Math.round(grade), 0, 100);
  if (g >= 90) {
    // 90-100 => ±0–2 pts
    const spread = Math.round(((100 - g) / 10) * 2);
    return {spread, tierLabel: 'Pinpoint'};
  }
  if (g >= 70) {
    // 70-89 => ±3–6 pts
    const spread = Math.round(3 + ((89 - g) / 19) * 3);
    return {spread, tierLabel: 'Reliable'};
  }
  if (g >= 45) {
    // 45-69 => ±7–12 pts
    const spread = Math.round(7 + ((69 - g) / 24) * 5);
    return {spread, tierLabel: 'Moderate'};
  }
  // 0-44 => ±13–20 pts
  const spread = Math.round(13 + ((44 - g) / 44) * 7);
  return {spread, tierLabel: 'Uncertain'};
}

export function computeStaffModifiers(staff?: TeamStaff): ActiveStaffModifiers {
  const mgr = clampNum(staff?.manager?.grade ?? 50, 0, 100);
  const hit = clampNum(staff?.hittingCoach?.grade ?? 50, 0, 100);
  const pit = clampNum(staff?.pitchingCoach?.grade ?? 50, 0, 100);
  const med = clampNum(staff?.medicalTrainer?.grade ?? 50, 0, 100);
  const sct = clampNum(staff?.headScout?.grade ?? 50, 0, 100);

  const mgrNorm = (mgr - 50) / 50; // -1..+1
  const clutchWinEdge = mgrNorm * 0.055;
  const clutchDisplayPct = round1(mgrNorm * 5.5);
  const clutchWinPctLabel = `${clutchDisplayPct >= 0 ? '+' : ''}${clutchDisplayPct.toFixed(1)}%`;
  const starterHookScale = 0.99 - mgrNorm * 0.15; // 1.14 at 0 -> 0.84 at 100
  const highLeverageBullpenIq = clampNum(0.25 + (mgr / 100) * 0.75, 0.25, 1.0);
  const bullpenIqLabel =
    mgr >= 85
      ? 'Elite Leverage IQ'
      : mgr >= 70
        ? 'Sharp Bullpen Hook'
        : mgr >= 50
          ? 'Standard Rotation Hook'
          : 'Slow Bullpen Hook';

  // Hitting Coach: -0.012 at grade 0 -> +0.015 at grade 100
  const battingAvgMod = -0.012 + (hit / 100) * 0.027;
  const hittingDevMult = round2(0.65 + (hit / 100) * 0.95);

  // Pitching Coach: ERA edge & Velo/Control dev boost
  const pitNorm = (pit - 50) / 50;
  const pitchingSimEdge = pitNorm * 0.095;
  const eraDeltaEstimate = round2(-pitNorm * 0.4);
  const pitchingDevMult = round2(0.65 + (pit / 100) * 0.95);

  // Medical Trainer: Injury risk & recovery speed
  const injuryRiskMult = round2(1.45 - (med / 100) * 0.9);
  const injuryRiskDeltaPct = Math.round((injuryRiskMult - 1) * 100);
  const recoverySpeedBonus = round2((med / 100) * 0.44);
  const initialInjuryDurationScale = round2(1.22 - (med / 100) * 0.46);
  const speedPct = Math.round(
    (1 / initialInjuryDurationScale - 1 + recoverySpeedBonus * 0.55) * 100,
  );
  const recoverySpeedLabel = `${speedPct >= 0 ? '+' : ''}${speedPct}%`;

  // Head Scout: Deterministic uncertainty spread & sequential scouting speed
  const scoutInfo = computeScoutingSpread(sct);
  const speedInfo = getHeadScoutSpeedProfile(sct);

  return {
    managerGrade: mgr,
    clutchWinEdge,
    clutchWinPctLabel,
    starterHookScale,
    highLeverageBullpenIq,
    bullpenIqLabel,

    hittingCoachGrade: hit,
    battingAvgMod,
    hittingDevMult,

    pitchingCoachGrade: pit,
    pitchingSimEdge,
    eraDeltaEstimate,
    pitchingDevMult,

    medicalTrainerGrade: med,
    injuryRiskMult,
    injuryRiskDeltaPct,
    recoverySpeedBonus,
    initialInjuryDurationScale,
    recoverySpeedLabel,

    headScoutGrade: sct,
    scoutingSpread: scoutInfo.spread,
    scoutingTierLabel: scoutInfo.tierLabel,
    scoutingMinDays: speedInfo.minDays,
    scoutingMaxDays: speedInfo.maxDays,
    scoutingAvgDays: speedInfo.avgDays,
    scoutingSpeedRangeLabel: speedInfo.rangeLabel,
    scoutingEst70DayCapacity: speedInfo.est70DayCapacity,
  };
}

export function computeStaffModifiersFromGrades(grades?: {
  manager: number;
  hittingCoach: number;
  pitchingCoach: number;
}): {
  clutchWinEdge: number;
  starterHookScale: number;
  highLeverageBullpenIq: number;
  battingAvgMod: number;
  pitchingSimEdge: number;
} {
  const mgr = clampNum(grades?.manager ?? 50, 0, 100);
  const hit = clampNum(grades?.hittingCoach ?? 50, 0, 100);
  const pit = clampNum(grades?.pitchingCoach ?? 50, 0, 100);
  const mgrNorm = (mgr - 50) / 50;
  const pitNorm = (pit - 50) / 50;
  return {
    clutchWinEdge: mgrNorm * 0.055,
    starterHookScale: 0.99 - mgrNorm * 0.15,
    highLeverageBullpenIq: clampNum(0.25 + (mgr / 100) * 0.75, 0.25, 1.0),
    battingAvgMod: -0.012 + (hit / 100) * 0.027,
    pitchingSimEdge: pitNorm * 0.095,
  };
}

// ============================================================================
// DETERMINISTIC HEAD SCOUT RATING DISPLAY PROJECTION
// ============================================================================

export type ScoutableAttr =
  | 'contact'
  | 'power'
  | 'speed'
  | 'defense'
  | 'velocity'
  | 'control'
  | 'movement'
  | 'overall'
  | 'potential';

export interface ScoutedValue {
  displayed: number;
  spread: number;
  isExact: boolean;
}

export interface ScoutedPlayerView {
  contact: ScoutedValue;
  power: ScoutedValue;
  speed: ScoutedValue;
  defense: ScoutedValue;
  velocity: ScoutedValue;
  control: ScoutedValue;
  movement: ScoutedValue;
  overall: ScoutedValue;
  potential: ScoutedValue;
  spread: number;
  isScouted: boolean;
  scoutName: string;
  scoutGrade: number;
  tierLabel: 'Pinpoint' | 'Reliable' | 'Moderate' | 'Uncertain';
}

export function projectScoutedAttr(
  trueVal: number,
  playerId: string,
  attr: ScoutableAttr,
  scout: StaffMember | undefined,
  spreadScale: number, // 0 = exact, 0.5 = own prospect subtle uncertainty, 1 = full external scouting
): ScoutedValue {
  const baseSpread = computeScoutingSpread(scout?.grade ?? 50).spread;
  const effectiveSpread = Math.round(baseSpread * spreadScale);
  if (effectiveSpread <= 0 || !scout) {
    return {displayed: Math.round(trueVal), spread: 0, isExact: true};
  }

  // Deterministic two-hash triangular noise in [-effectiveSpread, +effectiveSpread]
  const h1 = hashString32(`${playerId}|${attr}|${scout.id}|${scout.grade}|a`);
  const h2 = hashString32(`${playerId}|${attr}|${scout.id}|${scout.grade}|b`);
  const u1 = (h1 % 10001) / 10000;
  const u2 = (h2 % 10001) / 10000;
  const centered = u1 + u2 - 1; // [-1, +1]
  const offset = Math.round(centered * effectiveSpread);
  const minBound = attr === 'potential' ? 50 : 20;
  const displayed = Math.round(clampNum(trueVal + offset, minBound, 99));
  return {
    displayed,
    spread: effectiveSpread,
    isExact: false,
  };
}

export function getScoutedPlayerView(
  player: Player,
  userHeadScout: StaffMember | undefined,
  scope: 'OWN_PLB' | 'OWN_MILB' | 'EXTERNAL',
): ScoutedPlayerView {
  const spreadScale =
    scope === 'OWN_PLB' ? 0 : scope === 'OWN_MILB' ? 0.5 : 1.0;
  const scoutInfo = computeScoutingSpread(userHeadScout?.grade ?? 50);
  const effectiveSpread = Math.round(scoutInfo.spread * spreadScale);

  const safeControl =
    typeof player.control === 'number' && Number.isFinite(player.control)
      ? player.control
      : deriveDefaultControl(player);
  const safeMovement = getPitcherMovement(player);
  const safeDefense = getSafePlayerDefense(player);

  return {
    contact: projectScoutedAttr(
      player.contact,
      player.id,
      'contact',
      userHeadScout,
      spreadScale,
    ),
    power: projectScoutedAttr(
      player.power,
      player.id,
      'power',
      userHeadScout,
      spreadScale,
    ),
    speed: projectScoutedAttr(
      player.speed,
      player.id,
      'speed',
      userHeadScout,
      spreadScale,
    ),
    defense: projectScoutedAttr(
      safeDefense,
      player.id,
      'defense',
      userHeadScout,
      spreadScale,
    ),
    velocity: projectScoutedAttr(
      player.velocity,
      player.id,
      'velocity',
      userHeadScout,
      spreadScale,
    ),
    control: projectScoutedAttr(
      safeControl,
      player.id,
      'control',
      userHeadScout,
      spreadScale,
    ),
    movement: projectScoutedAttr(
      safeMovement,
      player.id,
      'movement',
      userHeadScout,
      spreadScale,
    ),
    overall: projectScoutedAttr(
      player.overall,
      player.id,
      'overall',
      userHeadScout,
      spreadScale,
    ),
    potential: projectScoutedAttr(
      player.potential,
      player.id,
      'potential',
      userHeadScout,
      spreadScale,
    ),
    spread: effectiveSpread,
    isScouted: effectiveSpread > 0,
    scoutName: userHeadScout?.name ?? 'Club Scout',
    scoutGrade: userHeadScout?.grade ?? 50,
    tierLabel: scoutInfo.tierLabel,
  };
}

// ============================================================================
// STAFF HIRING / REPLACEMENT ACTION
// ============================================================================

export function hireStaffReplacement(
  state: SeasonState,
  candidateId: string,
): {ok: boolean; message: string} {
  const team = state.teams[state.userTeamId];
  if (!team || !team.staff) {
    return {ok: false, message: 'Club staff record not available.'};
  }
  const idx = (state.staffMarket ?? []).findIndex((c) => c.id === candidateId);
  if (idx < 0) {
    return {ok: false, message: 'Staff candidate is no longer available.'};
  }

  const candidate = state.staffMarket[idx];
  const meta = STAFF_ROLE_META[candidate.role];
  const current = team.staff[meta.staffKey];
  const buyoutCost = current ? getStaffBuyoutCostM(current) : 0;

  if (team.finances.cashReserve < buyoutCost) {
    return {
      ok: false,
      message: `Insufficient Operating Cash Reserve for ${formatCreditsM(buyoutCost)} contract buyout (have ${formatCreditsM(team.finances.cashReserve)}).`,
    };
  }

  // Deduct buyout cleanly from Operating Cash Reserve
  team.finances.cashReserve = round2(team.finances.cashReserve - buyoutCost);

  // Remove candidate from market and assign to club
  state.staffMarket.splice(idx, 1);
  const freshSentiment = clampFanSentiment(
    60 + Math.round((candidate.grade - 62) * 0.28),
  );
  const hired: StaffMember = {
    ...candidate,
    signedSeason: state.year,
    contractExpired: false,
    vacant: false,
    investmentsCount: candidate.investmentsCount ?? 0,
    demandBonus: 0,
    fanSentiment: freshSentiment,
    morale: 74,
  };
  hired.fanPulse = buildStaffFanPulse(hired, team, state);
  team.staff[meta.staffKey] = hired;

  // Return outgoing non-vacant staffer to the market pool, and ensure role depth >= 5
  if (current && !current.vacant) {
    state.staffMarket.push({
      ...current,
      yearsRemaining: clampNum(Math.max(2, current.yearsRemaining), 2, 4),
      contractExpired: false,
      vacant: false,
      demandBonus: 0,
    });
  }

  const sameRoleCount = state.staffMarket.filter(
    (m) => m.role === candidate.role,
  ).length;
  if (sameRoleCount < 5) {
    const usedNames = collectAllNames(state);
    state.staffMarket.push(
      generateStaffMember(
        `st_mkt_${state.year}_${Date.now()}_${Math.floor(Math.random() * 999)}`,
        candidate.role,
        usedNames,
        state.year,
      ),
    );
  }

  const gradeDiff = current ? hired.grade - current.grade : 0;
  const fanDelta =
    gradeDiff >= 15 ? 3 : gradeDiff >= 7 ? 1 : gradeDiff <= -12 ? -2 : 0;
  const moraleDelta =
    gradeDiff >= 12 ? 3 : gradeDiff >= 5 ? 1 : gradeDiff <= -10 ? -2 : 0;
  const ownerDelta =
    buyoutCost >= 8
      ? -2
      : gradeDiff >= 10 && team.finances.cashReserve >= 8
        ? 1
        : 0;

  const replaceNote =
    current && !current.vacant
      ? `replacing ${current.name}${buyoutCost > 0 ? ` (${formatCreditsM(buyoutCost)} buyout)` : ' (expired deal)'}`
      : 'filling vacant role (0.0M CR buyout)';

  const summary = `Hired ${meta.title} ${hired.name} (Grade ${hired.grade}, ${hired.salary.toFixed(1)}M CR/${hired.yearsRemaining}y), ${replaceNote}.`;

  applyPulseDelta(state, {
    fan: fanDelta,
    morale: moraleDelta,
    owner: ownerDelta,
    category: 'STAFF',
    summary,
  });
  state.lastSimSummary = summary;

  return {ok: true, message: summary};
}

/**
 * Fires and immediately replaces a staff member mid-season (used by Front Office
 * Dilemma events). Generates a clean replacement with solid grade, fresh Fan
 * Sentiment (e.g. 60-62%), healthy morale, and a fresh live Fan Pulse quote.
 */
export function replaceStaffMemberMidSeason(
  state: SeasonState,
  role: StaffRole,
  initialFanSentiment = 62,
): {replaced: StaffMember | null; hired: StaffMember | null} {
  const team = state.teams[state.userTeamId];
  if (!team?.staff) return {replaced: null, hired: null};

  const meta = STAFF_ROLE_META[role];
  const current = team.staff[meta.staffKey] ?? null;
  const usedNames = collectAllNames(state);

  const minGrade = current ? clampNum(current.grade + 4, 54, 72) : 58;
  const maxGrade = current ? clampNum(current.grade + 16, 66, 82) : 74;

  const replacement = generateStaffMember(
    `${team.id}_st_mid_${role.toLowerCase()}_${state.year}_${Date.now()}`,
    role,
    usedNames,
    state.year,
    {
      marketTier: team.finances?.marketTier ?? 'Mid',
      minGrade,
      maxGrade,
      yearsRemaining: 2,
    },
  );
  replacement.fanSentiment = clampFanSentiment(initialFanSentiment);
  replacement.morale = 74;
  replacement.fanPulse = buildStaffFanPulse(replacement, team, state);

  team.staff[meta.staffKey] = replacement;

  // Move fired coach into the open Staff Market so no entity disappears abruptly
  if (current && !current.vacant) {
    state.staffMarket.push({
      ...current,
      yearsRemaining: clampNum(Math.max(2, current.yearsRemaining), 2, 3),
      contractExpired: false,
      vacant: false,
      demandBonus: 0,
      fanSentiment: clampFanSentiment(Math.max(35, current.fanSentiment ?? 40)),
      morale: 62,
      fanPulse: buildStaffFanPulse(current, null),
    });
  }

  return {replaced: current, hired: replacement};
}

// ============================================================================
// PLAYER INJURY & RECOVERY SYSTEM (DRIVEN BY HEAD MEDICAL TRAINER)
// ============================================================================

const HITTER_INJURIES: Array<{type: string; minDays: number; maxDays: number}> =
  [
    {type: 'Hamstring Tightness', minDays: 5, maxDays: 10},
    {type: 'Oblique Soreness', minDays: 7, maxDays: 14},
    {type: 'Ankle Sprain', minDays: 6, maxDays: 12},
    {type: 'Wrist Contusion', minDays: 4, maxDays: 8},
    {type: 'Quad Strain', minDays: 6, maxDays: 11},
  ];

const PITCHER_INJURIES: Array<{
  type: string;
  minDays: number;
  maxDays: number;
}> = [
  {type: 'Forearm Strain', minDays: 8, maxDays: 16},
  {type: 'Shoulder Fatigue', minDays: 6, maxDays: 12},
  {type: 'Oblique Soreness', minDays: 7, maxDays: 13},
  {type: 'Finger Blister', minDays: 4, maxDays: 7},
  {type: 'Hamstring Tightness', minDays: 5, maxDays: 9},
];

const LONG_TERM_HITTER_INJURIES: Array<{
  type: string;
  minDays: number;
  maxDays: number;
}> = [
  {type: 'Fractured Hamate Bone', minDays: 48, maxDays: 68},
  {type: 'Knee Ligament Sprain', minDays: 52, maxDays: 78},
  {type: 'Grade-3 Hamstring Tear', minDays: 46, maxDays: 64},
];

const LONG_TERM_PITCHER_INJURIES: Array<{
  type: string;
  minDays: number;
  maxDays: number;
}> = [
  {type: 'Elbow Ligament Sprain', minDays: 55, maxDays: 85},
  {type: 'Shoulder Labrum Strain', minDays: 50, maxDays: 76},
  {type: 'Lat Muscle Tear', minDays: 46, maxDays: 66},
];

export function isPlayerInjured(player: Player | null | undefined): boolean {
  return Boolean(player?.injury && player.injury.daysRemaining > 0);
}

export function processDailyInjuriesAndRecovery(
  state: SeasonState,
  dateStr: string,
): void {
  if (state.phase !== 'REGULAR') return;

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;
    const isUserClub = tid === state.userTeamId;
    const mods = computeStaffModifiers(team.staff);
    const medicalLvl = team.ballparkState?.facilities?.medical ?? 1;
    const medicalInjuryMult = Math.max(0.5, 1 - (medicalLvl - 1) * 0.1);
    const medicalRecoveryBonus = (medicalLvl - 1) * 0.08;
    const medicalDurationScale = Math.max(0.75, 1 - (medicalLvl - 1) * 0.05);
    const combinedRecoveryChance = clampNum(
      mods.recoverySpeedBonus + medicalRecoveryBonus,
      0,
      0.85,
    );
    const combinedInjuryMult = mods.injuryRiskMult * medicalInjuryMult;
    const combinedDurationScale =
      mods.initialInjuryDurationScale * medicalDurationScale;

    // 1. Advance recovery on all injured MLB & Minor League players
    const advanceList = (list: Player[], isMlb: boolean) => {
      for (const p of list) {
        if (!p.injury || p.injury.daysRemaining <= 0) {
          if (p.injury) p.injury = null;
          continue;
        }
        const bonusRecoveryDay = Math.random() < combinedRecoveryChance ? 1 : 0;
        p.injury.daysRemaining = Math.max(
          0,
          p.injury.daysRemaining - 1 - bonusRecoveryDay,
        );
        if (p.injury.daysRemaining <= 0) {
          const prevInjuryName = p.injury.type || 'an injury';
          p.injury = null;
          if (isUserClub) {
            if (isMlb) {
              applyPulseDelta(state, {
                morale: p.overall >= 76 ? 1 : 0,
                category: 'INJURY',
                summary: `${p.name} (${p.position}) activated from Injured List after recovering from ${prevInjuryName}.`,
                dateStr,
              });
            }
            publishInjuryReturnNotification(
              state,
              p,
              prevInjuryName,
              isMlb ? 'PLB' : 'MILB',
              dateStr,
            );
          }
        }
      }
    };

    advanceList(team.roster, true);
    if (Array.isArray(team.minorRoster)) {
      advanceList(team.minorRoster, false);
    }

    // 2. Roll realistic daily injury check for healthy active MLB players
    const currentInjuredMlb = team.roster.filter((p) => isPlayerInjured(p));
    // Cap simultaneous MLB IL stints at 3 so rosters never collapse
    if (currentInjuredMlb.length < 3) {
      const healthyHitters = team.roster.filter(
        (p) =>
          (p.role === 'STARTER' || p.role === 'BENCH') && !isPlayerInjured(p),
      );
      const healthyPitchers = team.roster.filter(
        (p) =>
          (p.role === 'SP' || p.role === 'RP' || p.role === 'CL') &&
          !isPlayerInjured(p),
      );

      for (const p of team.roster) {
        if (isPlayerInjured(p)) continue;
        const isPitcher = p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
        // Never injure below minimum healthy lineup/staff floor
        if (!isPitcher && healthyHitters.length <= 10) continue;
        if (isPitcher && healthyPitchers.length <= 7) continue;

        // Age slightly increases susceptibility; starters & pitchers carry slightly higher workload
        const ageFactor = p.age >= 33 ? 1.25 : p.age <= 24 ? 0.85 : 1.0;
        const roleFactor =
          p.role === 'SP'
            ? 1.15
            : p.role === 'STARTER'
              ? 1.05
              : 0.72;
        // Overworked Relief Pitchers (Tired ~1.8x, Gassed 3.2x-4.0x) carry elevated injury risk!
        let bullpenFatigueInjuryMult = 1.0;
        if (isStrictReliever(p) || (p.role === 'SP' && p.rotationSlot === null)) {
          const bpStam = getRelieverStamina(p);
          const bpPen = computeRelieverFatiguePenalties(bpStam);
          const consec = p.consecutiveDaysPitched ?? 0;
          bullpenFatigueInjuryMult =
            consec >= 3
              ? Math.max(3.5, bpPen.injuryRiskMult)
              : bpPen.injuryRiskMult;
        }
        const baseDailyProb = 0.00145;
        const prob =
          baseDailyProb *
          combinedInjuryMult *
          ageFactor *
          roleFactor *
          bullpenFatigueInjuryMult;

        if (Math.random() < prob) {
          // Very rare long-term / season-ending injury roll ONLY for superstar AI players (OVR >= 88)
          const isSuperstarLongTerm =
            !isUserClub && p.overall >= 88 && Math.random() < 0.08;
          const catalog = isSuperstarLongTerm
            ? isPitcher
              ? LONG_TERM_PITCHER_INJURIES
              : LONG_TERM_HITTER_INJURIES
            : isPitcher
              ? PITCHER_INJURIES
              : HITTER_INJURIES;
          const pick = catalog[Math.floor(Math.random() * catalog.length)];
          const rawDays =
            pick.minDays +
            Math.floor(Math.random() * (pick.maxDays - pick.minDays + 1));
          const scaledDays = isSuperstarLongTerm
            ? Math.max(45, Math.round(rawDays * combinedDurationScale))
            : Math.max(3, Math.round(rawDays * combinedDurationScale));
          const injury: PlayerInjury = {
            type: pick.type,
            daysRemaining: scaledDays,
            totalDays: scaledDays,
            injuredOnDate: dateStr,
          };
          p.injury = injury;

          if (isUserClub) {
            applyPulseDelta(state, {
              morale: p.overall >= 78 ? -2 : -1,
              fan: p.overall >= 82 ? -1 : 0,
              category: 'INJURY',
              summary: `IL Alert: ${p.name} (${p.position}) placed on Injured List (${scaledDays}d) with ${pick.type}.`,
              dateStr,
            });
          } else if (p.overall >= 88 && scaledDays >= 45) {
            // Strictly rare superstar long-term/season-ending AI injury headline (throttled in leagueWireEngine)
            publishRivalInjuryToWire(state, team, p, dateStr);
          }
          // At most 1 new PLB injury per club per day
          break;
        }
      }
    }

    // 3. Light daily injury check on Minor League roster (max 2 injured at once)
    if (Array.isArray(team.minorRoster)) {
      const injuredMilb = team.minorRoster.filter((p) => isPlayerInjured(p));
      if (injuredMilb.length < 2) {
        for (const p of team.minorRoster) {
          if (isPlayerInjured(p)) continue;
          const prob = 0.0008 * combinedInjuryMult;
          if (Math.random() < prob) {
            const isPitcher =
              p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
            const catalog = isPitcher ? PITCHER_INJURIES : HITTER_INJURIES;
            const pick = catalog[Math.floor(Math.random() * catalog.length)];
            const rawDays =
              pick.minDays +
              Math.floor(Math.random() * (pick.maxDays - pick.minDays + 1));
            const scaledDays = Math.max(
              3,
              Math.round(rawDays * combinedDurationScale),
            );
            p.injury = {
              type: pick.type,
              daysRemaining: scaledDays,
              totalDays: scaledDays,
              injuredOnDate: dateStr,
            };
            break;
          }
        }
      }
    }
  }
}

/**
 * Evaluates elevated per-outing injury risk whenever a reliever pitches while
 * already Tired (40–64% -> ~1.8x risk) or Gassed (<40% or 3+ straight days -> 3.2x–4.0x risk).
 * Works identically for both simulated games and live Game Day appearances.
 */
export function maybeRollRelieverOveruseInjury(
  state: SeasonState,
  team: Team,
  pitcher: Player,
  enteredStamina: number,
  consecutiveDays: number,
  dateStr: string,
): boolean {
  if (state.phase !== 'REGULAR' || isPlayerInjured(pitcher)) return false;
  if (enteredStamina >= 65 && consecutiveDays < 3) return false;

  // Respect 3-IL cap and minimum 7 healthy pitchers floor so rosters never collapse
  const currentInjured = team.roster.filter((p) => isPlayerInjured(p)).length;
  const healthyPitchers = team.roster.filter(
    (p) =>
      (p.role === 'SP' || p.role === 'RP' || p.role === 'CL') &&
      !isPlayerInjured(p),
  ).length;
  if (currentInjured >= 3 || healthyPitchers <= 7) return false;

  const mods = computeStaffModifiers(team.staff);
  const medicalLvl = team.ballparkState?.facilities?.medical ?? 1;
  const medicalInjuryMult = Math.max(0.55, 1 - (medicalLvl - 1) * 0.09);
  const combinedMult = mods.injuryRiskMult * medicalInjuryMult;
  const pen = computeRelieverFatiguePenalties(enteredStamina);
  const ageFactor = pitcher.age >= 33 ? 1.25 : 1.0;

  // Base outing overuse risk: Tired ~0.95% (1.8x baseline), Gassed / 3d straight ~2.6%–3.5% (3.5x–4.0x)
  const baseOutingRisk =
    enteredStamina < 40 || consecutiveDays >= 3
      ? 0.0085 * Math.max(3.3, pen.injuryRiskMult)
      : 0.0052 * pen.injuryRiskMult;
  const prob = clampNum(baseOutingRisk * combinedMult * ageFactor, 0, 0.095);

  if (Math.random() >= prob) return false;

  const armCatalog = PITCHER_INJURIES.slice(0, 3); // Forearm Strain, Shoulder Fatigue, Oblique Soreness
  const pick = armCatalog[Math.floor(Math.random() * armCatalog.length)];
  const rawDays =
    pick.minDays +
    Math.floor(Math.random() * (pick.maxDays - pick.minDays + 1));
  const durScale =
    mods.initialInjuryDurationScale * Math.max(0.75, 1 - (medicalLvl - 1) * 0.05);
  const scaledDays = Math.max(4, Math.round(rawDays * durScale));

  pitcher.injury = {
    type: pick.type,
    daysRemaining: scaledDays,
    totalDays: scaledDays,
    injuredOnDate: dateStr,
  };

  if (team.id === state.userTeamId) {
    applyPulseDelta(state, {
      morale: -1,
      category: 'INJURY',
      summary: `Bullpen Overuse IL: ${pitcher.name} (${pitcher.role}, entered at ${Math.round(enteredStamina)}% stamina) suffered ${pick.type} (${scaledDays}d IL).`,
      dateStr,
    });
  }
  return true;
}

// ============================================================================
// DAILY MLB PLAYER DEVELOPMENT TICKS (HITTING & PITCHING COACH BOOSTED)
// ============================================================================

export function recalcPlayerOverall(p: Player): number {
  const isPitcher = p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
  if (!isPitcher) {
    return computePositionPlayerOverall(
      p.position,
      p.contact,
      p.power,
      p.speed,
      getSafePlayerDefense(p),
    );
  }
  return computePitcherOverall(p);
}

export function processDailyMlbDevelopmentTicks(state: SeasonState): void {
  if (state.phase !== 'REGULAR') return;

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;
    const trainingLvl = team.ballparkState?.facilities?.training ?? 1;
    const labBoost = 1 + (trainingLvl - 1) * 0.15;
    const mods = computeStaffModifiers(team.staff);

    for (const p of team.roster) {
      if (isPlayerInjured(p)) continue;
      if (p.age > 27 || p.overall >= p.potential) continue;
      const isPitcher = p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
      const coachMult = isPitcher ? mods.pitchingDevMult : mods.hittingDevMult;
      const baseChance = p.age <= 23 ? 0.011 : 0.0065;
      const growthChance = baseChance * labBoost * coachMult;

      if (Math.random() < growthChance) {
        if (!isPitcher) {
          const r = Math.random();
          if (r < 0.41) p.contact = Math.min(99, p.contact + 1);
          else if (r < 0.78) p.power = Math.min(99, p.power + 1);
          else if (r < 0.9) p.defense = Math.min(99, getSafePlayerDefense(p) + 1);
          else p.speed = Math.min(99, p.speed + 1);
        } else {
          const r = Math.random();
          if (r < 0.38) p.velocity = Math.min(99, p.velocity + 1);
          else if (r < 0.69)
            p.control = Math.min(99, (p.control ?? p.velocity) + 1);
          else if (r < 0.92 || p.role !== 'SP')
            p.movement = Math.min(99, Math.round(getPitcherMovement(p)) + 1);
          else p.stamina = Math.min(98, p.stamina + 1);
        }
        p.overall = Math.min(p.potential, recalcPlayerOverall(p));
      }
    }
  }
}

// ============================================================================
// NON-DESTRUCTIVE SAVE HYDRATION (BACKWARD COMPATIBLE WITH EXISTING SAVES)
// ============================================================================

export function deriveDefaultControl(player: Player): number {
  const isPitcher =
    player.role === 'SP' || player.role === 'RP' || player.role === 'CL';
  const h = hashString32(`${player.id}|ctrl`);
  const jitter = (h % 15) - 7; // -7..+7 deterministic offset
  if (!isPitcher) {
    return Math.round(clampNum(32 + jitter, 20, 48));
  }
  const base = Math.round(player.overall * 0.55 + player.velocity * 0.45);
  return Math.round(clampNum(base + jitter, 34, 98));
}

function collectAllNames(state: SeasonState): Set<string> {
  const names = new Set<string>();
  Object.values(state.teams ?? {}).forEach((t) => {
    t.roster?.forEach((p) => names.add(p.name));
    t.minorRoster?.forEach((p) => names.add(p.name));
    getTeamStaffList(t.staff).forEach((s) => names.add(s.name));
  });
  state.freeAgents?.forEach((p) => names.add(p.name));
  state.draft?.prospects?.forEach((p) => names.add(p.name));
  state.staffMarket?.forEach((s) => names.add(s.name));
  return names;
}

function hydrateStaffMemberFields(member: StaffMember): void {
  if (!member.ethnicity) {
    member.ethnicity = inferEthnicityFromName(member.name, member.id);
  }
  if (
    typeof member.portraitSeed !== 'number' ||
    !Number.isFinite(member.portraitSeed)
  ) {
    member.portraitSeed = hashString32(member.id) % 9999;
  }
  if (typeof member.investmentsCount !== 'number') {
    member.investmentsCount = 0;
  }
  if (typeof member.demandBonus !== 'number') {
    member.demandBonus = 0;
  }
  if (typeof member.contractExpired !== 'boolean') {
    member.contractExpired = false;
  }
  if (typeof member.vacant !== 'boolean') {
    member.vacant = false;
  }
  if (!member.specialty) {
    member.specialty = deriveStaffSpecialty(
      member.role,
      member.grade,
      member.portraitSeed,
    );
  }
}

export function hydrateSeasonStaffAndInjuries(state: SeasonState): SeasonState {
  const usedNames = collectAllNames(state);
  const year = state.year || SEASON_YEAR;

  const hydratePlayer = (p: Player) => {
    if (typeof p.control !== 'number' || !Number.isFinite(p.control)) {
      p.control = deriveDefaultControl(p);
    }
    if (typeof p.defense !== 'number' || !Number.isFinite(p.defense)) {
      p.defense = deriveDefaultDefense(p);
    }
    if (p.injury === undefined) {
      p.injury = null;
    }
  };

  Object.values(state.teams ?? {}).forEach((team) => {
    team.roster?.forEach(hydratePlayer);
    team.minorRoster?.forEach(hydratePlayer);

    if (
      !team.staff ||
      !team.staff.manager ||
      !team.staff.hittingCoach ||
      !team.staff.pitchingCoach ||
      !team.staff.medicalTrainer ||
      !team.staff.headScout
    ) {
      const rng = createSeededRng(`staff_hydrate_${team.id}_${year}`);
      const generated = generateTeamStaff(
        team.id,
        team.finances?.marketTier ?? 'Mid',
        usedNames,
        year,
        rng,
      );
      team.staff = {
        manager: team.staff?.manager ?? generated.manager,
        hittingCoach: team.staff?.hittingCoach ?? generated.hittingCoach,
        pitchingCoach: team.staff?.pitchingCoach ?? generated.pitchingCoach,
        medicalTrainer: team.staff?.medicalTrainer ?? generated.medicalTrainer,
        headScout: team.staff?.headScout ?? generated.headScout,
      };
    }

    getTeamStaffList(team.staff).forEach(hydrateStaffMemberFields);
  });

  state.freeAgents?.forEach(hydratePlayer);
  state.draft?.prospects?.forEach(hydratePlayer);

  if (!Array.isArray(state.staffMarket) || state.staffMarket.length < 10) {
    const rng = createSeededRng(`staff_market_hydrate_${state.seasonId || year}`);
    state.staffMarket = generateStaffMarket(usedNames, year, rng);
  } else {
    state.staffMarket.forEach(hydrateStaffMemberFields);
  }

  if (typeof state.offseasonStaffEvaluated !== 'boolean') {
    state.offseasonStaffEvaluated = false;
  }

  return state;
}
