import type {
  BattingStats,
  CareerStats,
  Player,
  Position,
  SeasonState,
  Team,
} from '../baseballTypes';
import {
  clampLocal,
  isPitcherRole,
  round1Local,
  safeNonNegInt,
} from './sharedHelpers';

// ============================================================================
// UNIFIED HITTER SABERMETRICS HELPER (ZERO-NaN, SYNCED ACROSS ALL SCREENS)
// ============================================================================

export const DEFAULT_LEAGUE_WOBA = 0.32;

const POSITION_DEF_ADJ_PER_162: Record<string, number> = {
  C: 8.5,
  SS: 6.5,
  CF: 4.5,
  '2B': 3.0,
  '3B': 1.5,
  RF: -1.5,
  LF: -2.5,
  '1B': -5.5,
  DH: -9.5,
};

export interface HitterStatsComputeOptions {
  defenseRating?: number;
  position?: Position | string;
  lgWoba?: number;
  isCareer?: boolean;
  parkRunFactor?: number;
}

export interface ComputedHitterStats {
  // Raw & component counting stats
  g: number;
  pa: number;
  ab: number;
  h: number;
  singles: number; // 1B
  doubles: number; // 2B
  triples: number; // 3B
  hr: number;
  r: number;
  rbi: number;
  bb: number;
  so: number;
  sf: number;
  sb: number;
  cs: number;
  sba: number; // SB + CS
  tb: number; // 1B + 2*2B + 3*3B + 4*HR
  errors: number; // Defensive fielding errors (E)
  // Derived sabermetric & rate stats
  avg: number;
  obp: number;
  slg: number;
  ops: number;
  woba: number;
  rc: number;
  sbPct: number | null; // 0..100 or null when SBA === 0
  hrPct: number | null; // 0..100 or null when PA === 0
  kPct: number | null; // 0..100 or null when PA === 0
  bbPct: number | null; // 0..100 or null when PA === 0
  war: number;
}

export function careerStatsToBattingStats(
  c?: Partial<CareerStats> | null,
): Required<BattingStats> {
  const g = safeNonNegInt(c?.G);
  const ab = safeNonNegInt(c?.AB);
  const doubles = safeNonNegInt(c?.['2B']);
  const triples = safeNonNegInt(c?.['3B']);
  const hr = safeNonNegInt(c?.HR);
  const h = Math.max(safeNonNegInt(c?.H), doubles + triples + hr);
  const singles = Math.max(0, h - doubles - triples - hr);
  const tb = singles + 2 * doubles + 3 * triples + 4 * hr;
  const r = safeNonNegInt(c?.R);
  const rbi = safeNonNegInt(c?.RBI);
  const bb = safeNonNegInt(c?.BB);
  const hbp = 0;
  const so = safeNonNegInt(c?.SO);
  const sf = safeNonNegInt(c?.SF);
  const sh = 0;
  const sb = safeNonNegInt(c?.SB);
  const cs = safeNonNegInt(c?.CS);
  const errors = safeNonNegInt(c?.E);
  const pa = Math.max(safeNonNegInt(c?.PA), ab + bb + hbp + sf + sh);

  return {
    g,
    pa,
    ab,
    r,
    h,
    singles,
    doubles,
    triples,
    hr,
    tb,
    rbi,
    bb,
    hbp,
    so,
    sf,
    sh,
    sb,
    cs,
    errors,
  };
}

export function normalizeBattingStats(
  raw?: Partial<BattingStats> | null,
): Required<BattingStats> {
  const g = safeNonNegInt(raw?.g);
  const ab = safeNonNegInt(raw?.ab);
  const doubles = safeNonNegInt(raw?.doubles);
  const triples = safeNonNegInt(raw?.triples);
  const hr = safeNonNegInt(raw?.hr);
  const rawH = safeNonNegInt(raw?.h);
  const minH = doubles + triples + hr;
  const h = Math.max(rawH, minH);
  const singles = Math.max(0, h - doubles - triples - hr);
  const tb = singles + 2 * doubles + 3 * triples + 4 * hr;
  const r = safeNonNegInt(raw?.r);
  const rbi = safeNonNegInt(raw?.rbi);
  const bb = safeNonNegInt(raw?.bb);
  const hbp = safeNonNegInt(raw?.hbp);
  const so = safeNonNegInt(raw?.so);
  const sf = safeNonNegInt(raw?.sf);
  const sh = safeNonNegInt(raw?.sh);
  const sb = safeNonNegInt(raw?.sb);
  const cs = safeNonNegInt(raw?.cs);
  const errors = safeNonNegInt(raw?.errors);
  const pa = Math.max(safeNonNegInt(raw?.pa), ab + bb + hbp + sf + sh);

  return {
    g,
    pa,
    ab,
    r,
    h,
    singles,
    doubles,
    triples,
    hr,
    tb,
    rbi,
    bb,
    hbp,
    so,
    sf,
    sh,
    sb,
    cs,
    errors,
  };
}

export function normalizeCareerStats(
  raw?: Partial<CareerStats> | null,
): Required<CareerStats> {
  const G = safeNonNegInt(raw?.G);
  const AB = safeNonNegInt(raw?.AB);
  const d2 = safeNonNegInt(raw?.['2B']);
  const d3 = safeNonNegInt(raw?.['3B']);
  const HR = safeNonNegInt(raw?.HR);
  const H = Math.max(safeNonNegInt(raw?.H), d2 + d3 + HR);
  const s1 = Math.max(0, H - d2 - d3 - HR);
  const TB = s1 + 2 * d2 + 3 * d3 + 4 * HR;
  const R = safeNonNegInt(raw?.R);
  const RBI = safeNonNegInt(raw?.RBI);
  const BB = safeNonNegInt(raw?.BB);
  const SO = safeNonNegInt(raw?.SO);
  const SF = safeNonNegInt(raw?.SF);
  const SB = safeNonNegInt(raw?.SB);
  const CS = safeNonNegInt(raw?.CS);
  const E = safeNonNegInt(raw?.E);
  const PA = Math.max(safeNonNegInt(raw?.PA), AB + BB + SF);

  const pitcherGS = safeNonNegInt(raw?.pitcherGS);
  const pitcherG = Math.max(safeNonNegInt(raw?.pitcherG), pitcherGS);
  const ER = safeNonNegInt(raw?.ER);
  const pitcherR = Math.max(ER, safeNonNegInt(raw?.pitcherR));
  const rawSho = safeNonNegInt(raw?.SHO);
  const rawCg = Math.max(safeNonNegInt(raw?.CG), rawSho);
  const CG = pitcherGS > 0 ? Math.min(pitcherGS, rawCg) : rawCg;
  const SHO = Math.min(CG, rawSho);

  return {
    G,
    PA,
    AB,
    R,
    H,
    '1B': s1,
    '2B': d2,
    '3B': d3,
    HR,
    TB,
    RBI,
    BB,
    SO,
    SF,
    SB,
    CS,
    E,
    pitcherG,
    pitcherGS,
    W: safeNonNegInt(raw?.W),
    L: safeNonNegInt(raw?.L),
    SV: safeNonNegInt(raw?.SV),
    BS: safeNonNegInt(raw?.BS),
    QS: safeNonNegInt(raw?.QS),
    CG,
    SHO,
    outsPitched: safeNonNegInt(raw?.outsPitched),
    pitcherR,
    ER,
    pitcherH: safeNonNegInt(raw?.pitcherH),
    pitcherBB: safeNonNegInt(raw?.pitcherBB),
    pitcherSO: safeNonNegInt(raw?.pitcherSO),
    pitcherHR: safeNonNegInt(raw?.pitcherHR),
    pitcherAB:
      typeof raw?.pitcherAB === 'number' &&
      Number.isFinite(raw.pitcherAB) &&
      raw.pitcherAB > 0
        ? Math.max(safeNonNegInt(raw?.pitcherH), safeNonNegInt(raw.pitcherAB))
        : safeNonNegInt(raw?.outsPitched) > 0
          ? safeNonNegInt(raw?.outsPitched) + safeNonNegInt(raw?.pitcherH)
          : safeNonNegInt(raw?.pitcherH),
    pitcherE: safeNonNegInt(raw?.pitcherE),
  };
}

/**
 * Computes league-wide regular-season hitter wOBA baseline across all active clubs,
 * shared cleanly by WAR calculations on every screen and in the MVP Voter Panel.
 */
export function computeLeagueHitterWoba(teams: Record<string, Team>): number {
  let totalDenom = 0;
  let totalWobaNum = 0;

  for (const team of Object.values(teams ?? {})) {
    for (const p of team.roster ?? []) {
      if (isPitcherRole(p.role)) continue;
      const b = p.batting;
      if (!b) continue;
      const ab = safeNonNegInt(b.ab);
      const bb = safeNonNegInt(b.bb);
      const hbp = safeNonNegInt(b.hbp);
      const sf = safeNonNegInt(b.sf);
      const denom = ab + bb + hbp + sf;
      if (denom <= 0) continue;
      const doubles = safeNonNegInt(b.doubles);
      const triples = safeNonNegInt(b.triples);
      const hr = safeNonNegInt(b.hr);
      const h = Math.max(safeNonNegInt(b.h), doubles + triples + hr);
      const singles = Math.max(0, h - doubles - triples - hr);
      totalDenom += denom;
      totalWobaNum +=
        0.69 * bb +
        0.72 * hbp +
        0.89 * singles +
        1.27 * doubles +
        1.62 * triples +
        2.1 * hr;
    }
  }

  return totalDenom > 100 ? totalWobaNum / totalDenom : DEFAULT_LEAGUE_WOBA;
}

/**
 * Single authoritative sabermetric calculator for hitters across the entire app:
 * - OBP  = (H + BB) / (AB + BB + SF)
 * - SLG  = (1B + 2*2B + 3*3B + 4*HR) / AB
 * - OPS  = OBP + SLG
 * - wOBA = (0.69*BB + 0.89*1B + 1.27*2B + 1.62*3B + 2.10*HR) / (AB + BB + SF)
 * - RC   = max(0, ((H + BB - CS) * (TB + 0.26*BB + 0.52*(SF + SB))) / (AB + BB + SF))
 * - SBA  = SB + CS
 * - SB%  = SBA > 0 ? (SB / SBA) * 100 : null
 * - WAR  = Unified Wins Above Replacement synced identically with mvpVoterEngine.ts
 */
export function computeHitterStats(
  stats?: Partial<BattingStats> | null,
  defenseRatingOrOpts?: number | HitterStatsComputeOptions,
): ComputedHitterStats {
  const opts: HitterStatsComputeOptions =
    typeof defenseRatingOrOpts === 'number'
      ? {defenseRating: defenseRatingOrOpts}
      : (defenseRatingOrOpts ?? {});

  const b = normalizeBattingStats(stats);
  const {
    g,
    ab,
    h,
    singles,
    doubles,
    triples,
    hr,
    r,
    rbi,
    bb,
    hbp,
    so,
    sf,
    sh,
    sb,
    cs,
    errors,
  } = b;
  const sba = sb + cs;
  const tb = singles + 2 * doubles + 3 * triples + 4 * hr;
  const obpDenom = ab + bb + hbp + sf;
  const pa = Math.max(b.pa, obpDenom + sh);

  const avg = ab > 0 ? h / ab : 0;
  const obp = obpDenom > 0 ? (h + bb + hbp) / obpDenom : 0;
  const slg = ab > 0 ? tb / ab : 0;
  const ops = obp + slg;
  const woba =
    obpDenom > 0
      ? (0.69 * bb +
          0.72 * hbp +
          0.89 * singles +
          1.27 * doubles +
          1.62 * triples +
          2.1 * hr) /
        obpDenom
      : 0;

  const rc =
    obpDenom > 0
      ? Math.max(
          0,
          ((h + bb + hbp - cs) * (tb + 0.26 * (bb + hbp) + 0.52 * (sf + sb))) /
            obpDenom,
        )
      : 0;

  const sbPct = sba > 0 ? (sb / sba) * 100 : null;
  const hrPct = pa > 0 ? (hr / pa) * 100 : null;
  const kPct = pa > 0 ? (so / pa) * 100 : null;
  const bbPct = pa > 0 ? (bb / pa) * 100 : null;

  let war = 0;
  if (obpDenom > 0) {
    const lgWoba =
      typeof opts.lgWoba === 'number' && Number.isFinite(opts.lgWoba)
        ? opts.lgWoba
        : DEFAULT_LEAGUE_WOBA;
    let batRunsAboveAvg = ((woba - lgWoba) / 1.18) * obpDenom;
    if (
      !opts.isCareer &&
      typeof opts.parkRunFactor === 'number' &&
      Number.isFinite(opts.parkRunFactor) &&
      opts.parkRunFactor !== 1
    ) {
      const derivedRpa =
        lgWoba > 0 ? (lgWoba / DEFAULT_LEAGUE_WOBA) * 0.115 : 0.115;
      const leagueRunsPerPA =
        Number.isFinite(derivedRpa) && derivedRpa > 0 ? derivedRpa : 0.115;
      const parkRuns = (1 - opts.parkRunFactor) * leagueRunsPerPA * obpDenom;
      batRunsAboveAvg += parkRuns;
    }
    const replacementRuns = (obpDenom / 600) * 20;
    const baserunningRuns =
      sb * 0.2 - cs * 0.4 + (r / Math.max(1, obpDenom)) * 6;
    const gameScale = opts.isCareer
      ? g / 162
      : clampLocal(g / 162, 0, 1.05);
    const defSkill =
      typeof opts.defenseRating === 'number' &&
      Number.isFinite(opts.defenseRating)
        ? opts.defenseRating
        : 60;
    const posAdj =
      opts.position && opts.position in POSITION_DEF_ADJ_PER_162
        ? POSITION_DEF_ADJ_PER_162[opts.position]
        : 0;
    const fieldingRuns =
      ((defSkill - 60) / 40) * 10 * gameScale + posAdj * gameScale * 0.45;
    const rawWar =
      (batRunsAboveAvg + replacementRuns + baserunningRuns + fieldingRuns) /
      9.5;
    war = opts.isCareer
      ? round1Local(clampLocal(rawWar, -15, 160))
      : round1Local(clampLocal(rawWar, -2.5, 14.0));
  }

  return {
    g,
    pa,
    ab,
    h,
    singles,
    doubles,
    triples,
    hr,
    r,
    rbi,
    bb,
    so,
    sf,
    sb,
    cs,
    sba,
    tb,
    errors,
    avg,
    obp,
    slg,
    ops,
    woba,
    rc,
    sbPct,
    hrPct,
    kPct,
    bbPct,
    war,
  };
}

// ============================================================================
// CLEAN ZERO-NaN FORMATTERS
// ============================================================================

export function formatRate(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '.000';
  if (val >= 1) return val.toFixed(3);
  return val.toFixed(3).replace(/^0/, '');
}

/**
 * Formats a steal percentage (`0..100` or `null`) cleanly as e.g. `81.8%` or `—`.
 */
export function formatSbPct(sbPct: number | null): string {
  if (sbPct === null || !Number.isFinite(sbPct)) return '—';
  return `${clampLocal(sbPct, 0, 100).toFixed(1)}%`;
}

/**
 * Formats a plate-appearance rate percentage (`0..100` or `null`) cleanly as e.g. `3.4%` or `—`.
 */
export function formatRatePct(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return '—';
  return `${clampLocal(pct, 0, 100).toFixed(1)}%`;
}

/**
 * Formats a percentage fraction (`0..1`) or percentage (`0..100`) cleanly as `81.8%` or `—`.
 */
export function formatPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const asPct = val >= 0 && val <= 1 ? val * 100 : val;
  return `${clampLocal(asPct, 0, 100).toFixed(1)}%`;
}

export function formatRC(rc: number): string {
  if (!Number.isFinite(rc)) return '0.0';
  return Math.max(0, rc).toFixed(1);
}

export function formatWAR(war: number): string {
  if (!Number.isFinite(war)) return '0.0';
  const rounded = round1Local(war);
  return Object.is(rounded, -0) ? '0.0' : rounded.toFixed(1);
}

// ============================================================================
// SAFE LEGACY SAVE HYDRATION (DEFAULTS MISSING sf / cs / singles / 2B / 3B / g)
// ============================================================================

export function hydrateSeasonHitterStats(state: SeasonState): SeasonState {
  const hydratePlayer = (p: Player) => {
    p.batting = normalizeBattingStats(p.batting);
    if (p.minorStats) {
      p.minorStats.batting = normalizeBattingStats(p.minorStats.batting);
    }
    if (p.careerStats) {
      p.careerStats = normalizeCareerStats(p.careerStats);
    }
  };

  for (const team of Object.values(state.teams ?? {})) {
    team.roster?.forEach(hydratePlayer);
    team.minorRoster?.forEach(hydratePlayer);
  }
  state.freeAgents?.forEach(hydratePlayer);
  state.draft?.prospects?.forEach(hydratePlayer);

  if (Array.isArray(state.hallOfFame)) {
    for (const ind of state.hallOfFame) {
      if (ind.careerStats) {
        ind.careerStats = normalizeCareerStats(ind.careerStats);
      }
    }
  }

  const hydrateBoxBatting = (box?: SeasonState['games'][string]['boxScore']) => {
    if (!box) return;
    for (const line of [
      ...(box.awayBatting ?? []),
      ...(box.homeBatting ?? []),
    ]) {
      const d2 = safeNonNegInt(line.doubles);
      const d3 = safeNonNegInt(line.triples);
      const hr = safeNonNegInt(line.hr);
      const h = Math.max(safeNonNegInt(line.h), d2 + d3 + hr);
      line.singles = Math.max(0, h - d2 - d3 - hr);
      line.tb = h + d2 + 2 * d3 + 3 * hr;
      line.sf = safeNonNegInt(line.sf);
      line.cs = safeNonNegInt(line.cs);
      line.pa = Math.max(
        safeNonNegInt(line.pa),
        safeNonNegInt(line.ab) +
          safeNonNegInt(line.bb) +
          safeNonNegInt(line.hbp) +
          line.sf,
      );
      const errVal = safeNonNegInt(line.e ?? line.errors);
      line.e = errVal;
      line.errors = errVal;
    }
  };

  for (const g of Object.values(state.games ?? {})) {
    hydrateBoxBatting(g?.boxScore);
  }
  hydrateBoxBatting(state.allStar?.game?.boxScore);

  return state;
}
