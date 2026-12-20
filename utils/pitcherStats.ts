import type {
  CareerStats,
  PitchingStats,
  Player,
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
// UNIFIED PITCHER SABERMETRICS HELPER (ZERO-NaN, SYNCED ACROSS ALL SCREENS)
// ============================================================================

export const DEFAULT_LEAGUE_ERA = 4.25;
export const FIP_CONSTANT = 3.1;

export interface PitcherStatsComputeOptions {
  role?: Player['role'];
  lgEra?: number;
  isCareer?: boolean;
  parkRunFactor?: number;
}

export interface ComputedPitcherStats {
  // Raw & counting stats
  g: number;
  gs: number;
  cg: number;
  sho: number;
  outs: number;
  ip: number;
  w: number;
  l: number;
  sv: number;
  bs: number;
  qs: number;
  h: number;
  hitsAllowed: number;
  r: number;
  er: number;
  errors: number;
  bb: number;
  bbAllowed: number;
  so: number;
  hr: number;
  hrAllowed: number;
  abAllowed: number;
  pitchesThrown: number;
  // Derived sabermetric & rate stats
  era: number;
  whip: number;
  baa: number;
  k9: number;
  bb9: number;
  fip: number | null; // null when ip === 0 (formats as '—')
  war: number;
}

function estimateFallbackQualityStarts(
  gs: number,
  outs: number,
  er: number,
): number {
  if (gs <= 0 || outs <= 0) return 0;
  const avgIpPerStart = outs / 3 / gs;
  const era = (er * 27) / outs;
  const ipFactor = clampLocal((avgIpPerStart - 4.5) / 2.2, 0.12, 0.95);
  const eraFactor = clampLocal((5.4 - era) / 2.6, 0.15, 0.96);
  return Math.min(gs, Math.round(gs * ipFactor * eraFactor));
}

function resolveAbAllowed(
  rawAb: unknown,
  outs: number,
  h: number,
): number {
  if (typeof rawAb === 'number' && Number.isFinite(rawAb) && rawAb > 0) {
    return Math.max(h, Math.round(rawAb));
  }
  if (outs > 0 || h > 0) {
    // Clean deterministic fallback for legacy saves: abAllowed ≈ Math.round(ip * 3) + hitsAllowed
    return Math.max(h, outs + h);
  }
  return 0;
}

function resolveHrAllowed(
  rawHr: unknown,
  outs: number,
  er: number,
  h: number,
): number {
  if (typeof rawHr === 'number' && Number.isFinite(rawHr)) {
    return Math.max(0, Math.round(rawHr));
  }
  if (outs > 0 && er > 0) {
    return Math.min(h, Math.max(0, Math.round(er * 0.28)));
  }
  return 0;
}

export function normalizePitchingStats(
  raw?: Partial<PitchingStats> | null,
): Required<PitchingStats> {
  const rec = (raw ?? {}) as Partial<PitchingStats> & {
    blownSaves?: number;
    hitsAllowed?: number;
    runsAllowed?: number;
    bbAllowed?: number;
    hrAllowed?: number;
    qs?: number;
    gamesPitched?: number;
    losses?: number;
    gamesStarted?: number;
    completeGames?: number;
    shutouts?: number;
    earnedRuns?: number;
  };
  const rawGs = safeNonNegInt(rec.gamesStarted ?? rec.gs);
  const g = Math.max(safeNonNegInt(rec.gamesPitched ?? rec.g), rawGs);
  const gs = Math.min(g, rawGs);
  const w = safeNonNegInt(rec.w);
  const l = safeNonNegInt(rec.losses ?? rec.l);
  const sv = safeNonNegInt(rec.sv);
  const bs = safeNonNegInt(rec.bs ?? rec.blownSaves);
  const outs = safeNonNegInt(rec.outs);
  const h = safeNonNegInt(rec.h ?? rec.hitsAllowed);
  const er = safeNonNegInt(rec.earnedRuns ?? rec.er);
  const r = Math.max(er, safeNonNegInt(rec.r ?? rec.runsAllowed));
  const bb = safeNonNegInt(rec.bb ?? rec.bbAllowed);
  const so = safeNonNegInt(rec.so);
  const hr = resolveHrAllowed(rec.hr ?? rec.hrAllowed, outs, er, h);
  const abAllowed = resolveAbAllowed(rec.abAllowed, outs, h);
  const pitchesThrown = safeNonNegInt(rec.pitchesThrown);

  const rawQs = rec.qualityStarts ?? rec.qs;
  const qualityStarts =
    typeof rawQs === 'number' && Number.isFinite(rawQs)
      ? Math.min(gs > 0 ? gs : Math.max(0, Math.round(rawQs)), Math.max(0, Math.round(rawQs)))
      : estimateFallbackQualityStarts(gs, outs, er);
  const rawSho = safeNonNegInt(rec.shutouts ?? rec.sho);
  const rawCg = Math.max(safeNonNegInt(rec.completeGames ?? rec.cg), rawSho);
  const cg = gs > 0 ? Math.min(gs, rawCg) : rawCg;
  const sho = Math.min(cg, rawSho);
  const errors = safeNonNegInt(rec.errors);

  return {
    g,
    gs,
    w,
    l,
    sv,
    bs,
    outs,
    h,
    r,
    er,
    bb,
    so,
    hr,
    abAllowed,
    pitchesThrown,
    qualityStarts,
    cg,
    sho,
    errors,
  };
}

export function careerStatsToPitchingStats(
  c?: Partial<CareerStats> | null,
): Required<PitchingStats> {
  const gs = safeNonNegInt(c?.pitcherGS);
  const g = Math.max(safeNonNegInt(c?.pitcherG), gs);
  const w = safeNonNegInt(c?.W);
  const l = safeNonNegInt(c?.L);
  const sv = safeNonNegInt(c?.SV);
  const bs = safeNonNegInt(c?.BS);
  const outs = safeNonNegInt(c?.outsPitched);
  const h = safeNonNegInt(c?.pitcherH);
  const er = safeNonNegInt(c?.ER);
  const r = Math.max(er, safeNonNegInt(c?.pitcherR));
  const bb = safeNonNegInt(c?.pitcherBB);
  const so = safeNonNegInt(c?.pitcherSO);
  const hr = resolveHrAllowed(c?.pitcherHR, outs, er, h);
  const abAllowed = resolveAbAllowed(c?.pitcherAB, outs, h);
  const qualityStarts =
    typeof c?.QS === 'number' && Number.isFinite(c.QS)
      ? Math.max(0, Math.round(c.QS))
      : estimateFallbackQualityStarts(gs, outs, er);
  const rawSho = safeNonNegInt(c?.SHO);
  const rawCg = Math.max(safeNonNegInt(c?.CG), rawSho);
  const cg = gs > 0 ? Math.min(gs, rawCg) : rawCg;
  const sho = Math.min(cg, rawSho);
  const errors = safeNonNegInt(c?.pitcherE ?? c?.E);

  return {
    g,
    gs,
    w,
    l,
    sv,
    bs,
    outs,
    h,
    r,
    er,
    bb,
    so,
    hr,
    abAllowed,
    pitchesThrown: 0,
    qualityStarts,
    cg,
    sho,
    errors,
  };
}

/**
 * Computes league-wide regular-season pitcher ERA baseline across all active clubs,
 * shared cleanly by pitcher WAR calculations on every screen and in the MVP Voter Panel.
 */
export function computeLeaguePitcherEra(teams: Record<string, Team>): number {
  let totalEr = 0;
  let totalOuts = 0;

  for (const team of Object.values(teams ?? {})) {
    for (const p of team.roster ?? []) {
      if (!isPitcherRole(p.role)) continue;
      const st = p.pitching;
      if (!st) continue;
      totalEr += safeNonNegInt(st.er);
      totalOuts += safeNonNegInt(st.outs);
    }
  }

  return totalOuts > 100 ? (totalEr * 27) / totalOuts : DEFAULT_LEAGUE_ERA;
}

/**
 * Single authoritative sabermetric calculator for pitchers across the entire app:
 * - ERA  = (ER * 9) / IP
 * - WHIP = (BB + H) / IP
 * - BAA  = H / AB_allowed
 * - K/9  = (SO * 9) / IP
 * - BB/9 = (BB * 9) / IP
 * - FIP  = max(0, ((13 * HR + 3 * BB - 2 * SO) / IP) + 3.10)  (null when IP === 0)
 * - WAR  = Unified Wins Above Replacement synced identically with mvpVoterEngine.ts
 */
export function computePitcherStats(
  stats?: Partial<PitchingStats> | null,
  opts: PitcherStatsComputeOptions = {},
): ComputedPitcherStats {
  const s = normalizePitchingStats(stats);
  const ip = s.outs / 3;

  const era = s.outs > 0 ? (s.er * 27) / s.outs : s.er > 0 ? 99.99 : 0;
  const whip = s.outs > 0 ? ((s.bb + s.h) * 3) / s.outs : 0;
  const baa = s.abAllowed > 0 ? s.h / s.abAllowed : 0;
  const k9 = ip > 0 ? (s.so * 9) / ip : 0;
  const bb9 = ip > 0 ? (s.bb * 9) / ip : 0;
  const fip =
    ip > 0
      ? Math.max(0, (13 * s.hr + 3 * s.bb - 2 * s.so) / ip + FIP_CONSTANT)
      : null;

  let war = 0;
  if (s.outs > 0) {
    const lgEra =
      typeof opts.lgEra === 'number' && Number.isFinite(opts.lgEra)
        ? opts.lgEra
        : DEFAULT_LEAGUE_ERA;
    const isStarter = opts.role === 'SP' || s.gs >= 5;
    const offset = isStarter ? 1.15 : 0.72;
    const repEra =
      !opts.isCareer &&
      typeof opts.parkRunFactor === 'number' &&
      Number.isFinite(opts.parkRunFactor) &&
      opts.parkRunFactor !== 1
        ? (lgEra + offset) * opts.parkRunFactor
        : lgEra + offset;
    const runsSaved = ((repEra - era) / 9) * ip;
    const kRateBonus = (s.so / Math.max(1, ip) - 0.85) * ip * 0.08;
    const whipBonus = (1.32 - Math.min(2.2, whip)) * (ip / 35);
    const leverageBonus = isStarter ? 0 : s.sv * 0.14 - s.bs * 0.05;
    const rawWar =
      (runsSaved + kRateBonus + whipBonus) / 9.2 + leverageBonus;
    war = opts.isCareer
      ? round1Local(clampLocal(rawWar, -15, 150))
      : round1Local(clampLocal(rawWar, -2.5, 12.5));
  }

  return {
    g: s.g,
    gs: s.gs,
    cg: s.cg,
    sho: s.sho,
    outs: s.outs,
    ip,
    w: s.w,
    l: s.l,
    sv: s.sv,
    bs: s.bs,
    qs: s.qualityStarts,
    h: s.h,
    hitsAllowed: s.h,
    r: s.r,
    er: s.er,
    errors: s.errors,
    bb: s.bb,
    bbAllowed: s.bb,
    so: s.so,
    hr: s.hr,
    hrAllowed: s.hr,
    abAllowed: s.abAllowed,
    pitchesThrown: s.pitchesThrown,
    era,
    whip,
    baa,
    k9,
    bb9,
    fip,
    war,
  };
}

// ============================================================================
// CLEAN ZERO-NaN FORMATTERS
// ============================================================================

export function formatIP(outs: number): string {
  const safeOuts = safeNonNegInt(outs);
  return `${Math.floor(safeOuts / 3)}.${safeOuts % 3}`;
}

export function formatERA(era: number, outs?: number): string {
  if (!Number.isFinite(era)) return '0.00';
  if (typeof outs === 'number' && outs <= 0) {
    return era > 0 ? '99.99' : '0.00';
  }
  return Math.max(0, era).toFixed(2);
}

export function formatRate2(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '0.00';
  return val.toFixed(2);
}

export function formatFIP(fip: number | null): string {
  if (fip === null || !Number.isFinite(fip)) return '—';
  return Math.max(0, fip).toFixed(2);
}

export function formatBAA(baa: number): string {
  if (!Number.isFinite(baa) || baa <= 0) return '.000';
  if (baa >= 1) return '1.000';
  return baa.toFixed(3).replace(/^0/, '');
}

export function formatPitcherWAR(war: number): string {
  if (!Number.isFinite(war)) return '0.0';
  const rounded = round1Local(war);
  return Object.is(rounded, -0) ? '0.0' : rounded.toFixed(1);
}

// ============================================================================
// SAFE LEGACY SAVE HYDRATION (DEFAULTS MISSING bs / qs / hr / abAllowed)
// ============================================================================

export function hydrateSeasonPitcherStats(state: SeasonState): SeasonState {
  const hydrateCareerPitchFields = (c: CareerStats) => {
    const outs = safeNonNegInt(c.outsPitched);
    const h = safeNonNegInt(c.pitcherH);
    const er = safeNonNegInt(c.ER);
    const gs = safeNonNegInt(c.pitcherGS);
    c.pitcherG = safeNonNegInt(c.pitcherG);
    c.pitcherGS = gs;
    c.W = safeNonNegInt(c.W);
    c.L = safeNonNegInt(c.L);
    c.SV = safeNonNegInt(c.SV);
    c.BS = safeNonNegInt(c.BS);
    c.QS =
      typeof c.QS === 'number' && Number.isFinite(c.QS)
        ? Math.max(0, Math.round(c.QS))
        : estimateFallbackQualityStarts(gs, outs, er);
    const rawSho = safeNonNegInt(c.SHO);
    const rawCg = Math.max(safeNonNegInt(c.CG), rawSho);
    c.CG = gs > 0 ? Math.min(gs, rawCg) : rawCg;
    c.SHO = Math.min(c.CG, rawSho);
    c.outsPitched = outs;
    c.pitcherR = Math.max(er, safeNonNegInt(c.pitcherR));
    c.ER = er;
    c.pitcherH = h;
    c.pitcherBB = safeNonNegInt(c.pitcherBB);
    c.pitcherSO = safeNonNegInt(c.pitcherSO);
    c.pitcherHR = resolveHrAllowed(c.pitcherHR, outs, er, h);
    c.pitcherAB = resolveAbAllowed(c.pitcherAB, outs, h);
    c.pitcherE = safeNonNegInt(c.pitcherE);
  };

  const hydratePlayer = (p: Player) => {
    const isP = isPitcherRole(p.role);
    const legacyPitcherErrs =
      isP && p.pitching && p.pitching.errors === undefined
        ? safeNonNegInt(p.batting?.errors)
        : undefined;
    p.pitching = normalizePitchingStats(
      legacyPitcherErrs !== undefined
        ? {...p.pitching, errors: legacyPitcherErrs}
        : p.pitching,
    );
    if (p.minorStats) {
      p.minorStats.pitching = normalizePitchingStats(p.minorStats.pitching);
    }
    if (p.careerStats) {
      hydrateCareerPitchFields(p.careerStats);
      if (isP && p.careerStats.pitcherE === 0 && (p.careerStats.E ?? 0) > 0) {
        p.careerStats.pitcherE = safeNonNegInt(p.careerStats.E);
      }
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
        hydrateCareerPitchFields(ind.careerStats);
      }
    }
  }

  for (const g of Object.values(state.games ?? {})) {
    if (!g?.boxScore) continue;
    const hydratePitchLines = (
      lines: NonNullable<typeof g.boxScore>['awayPitching'],
    ) => {
      lines?.forEach((line, idx) => {
        line.outs = safeNonNegInt(line.outs);
        line.h = safeNonNegInt(line.h);
        line.r = safeNonNegInt(line.r);
        line.er = safeNonNegInt(line.er);
        line.bb = safeNonNegInt(line.bb);
        line.so = safeNonNegInt(line.so);
        line.hr = resolveHrAllowed(line.hr, line.outs, line.er, line.h);
        line.abAllowed = resolveAbAllowed(line.abAllowed, line.outs, line.h);
        if (idx === 0 && typeof line.qualityStart !== 'boolean') {
          line.qualityStart = line.outs >= 18 && line.er <= 3;
        }
        if (typeof line.blownSave !== 'boolean') {
          line.blownSave = false;
        }
      });
    };
    hydratePitchLines(g.boxScore.awayPitching);
    hydratePitchLines(g.boxScore.homePitching);
  }

  return state;
}
