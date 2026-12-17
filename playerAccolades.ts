import type {
  CareerPlayoffStats,
  HallOfFameInductee,
  LeagueRecordCategory,
  PeriodicAwardKind,
  Player,
  PlayerAwards,
  PlayerPeriodicAwardRecord,
  PlayoffBattingStats,
  PlayoffPitchingStats,
  SeasonState,
} from '../baseballTypes';
import {isPitcherRole, safeNonNegInt} from './sharedHelpers';

// ============================================================================
// SAFE ZERO-NaN HELPERS & EMPTY CONSTRUCTORS
// ============================================================================

export function createEmptyPlayoffBatting(): PlayoffBattingStats {
  return {
    g: 0,
    pa: 0,
    ab: 0,
    r: 0,
    h: 0,
    doubles: 0,
    triples: 0,
    hr: 0,
    tb: 0,
    rbi: 0,
    bb: 0,
    so: 0,
    sb: 0,
    hbp: 0,
    sf: 0,
    errors: 0,
  };
}

export function createEmptyPlayoffPitching(): PlayoffPitchingStats {
  return {
    g: 0,
    gs: 0,
    outs: 0,
    w: 0,
    l: 0,
    sv: 0,
    er: 0,
    h: 0,
    bb: 0,
    so: 0,
    hr: 0,
  };
}

export function createEmptyCareerPlayoffStats(): CareerPlayoffStats {
  return {
    batting: createEmptyPlayoffBatting(),
    pitching: createEmptyPlayoffPitching(),
  };
}

export function normalizePlayoffBatting(
  raw?: Partial<PlayoffBattingStats> | null,
): PlayoffBattingStats {
  const g = safeNonNegInt(raw?.g);
  const ab = safeNonNegInt(raw?.ab);
  const doubles = safeNonNegInt(raw?.doubles);
  const triples = safeNonNegInt(raw?.triples);
  const hr = safeNonNegInt(raw?.hr);
  const h = Math.max(safeNonNegInt(raw?.h), doubles + triples + hr);
  const r = safeNonNegInt(raw?.r);
  const rbi = safeNonNegInt(raw?.rbi);
  const bb = safeNonNegInt(raw?.bb);
  const so = safeNonNegInt(raw?.so);
  const sb = safeNonNegInt(raw?.sb);
  const hbp = safeNonNegInt(raw?.hbp);
  const sf = safeNonNegInt(raw?.sf);
  const pa = Math.max(safeNonNegInt(raw?.pa), ab + bb + hbp + sf);
  const tb = h + doubles + 2 * triples + 3 * hr;
  const errors = safeNonNegInt(raw?.errors);

  return {
    g,
    pa,
    ab,
    r,
    h,
    doubles,
    triples,
    hr,
    tb,
    rbi,
    bb,
    so,
    sb,
    hbp,
    sf,
    errors,
  };
}

export function normalizePlayoffPitching(
  raw?: (Partial<PlayoffPitchingStats> & {ipOuts?: number}) | null,
): PlayoffPitchingStats {
  const g = safeNonNegInt(raw?.g);
  const gsRaw = safeNonNegInt(raw?.gs);
  const gs = g > 0 ? Math.min(g, gsRaw) : gsRaw;
  const outs = safeNonNegInt(raw?.outs ?? raw?.ipOuts);
  const w = safeNonNegInt(raw?.w);
  const l = safeNonNegInt(raw?.l);
  const sv = safeNonNegInt(raw?.sv);
  const er = safeNonNegInt(raw?.er);
  const h = safeNonNegInt(raw?.h);
  const bb = safeNonNegInt(raw?.bb);
  const so = safeNonNegInt(raw?.so);
  const hr = safeNonNegInt(raw?.hr);

  return {
    g,
    gs,
    outs,
    w,
    l,
    sv,
    er,
    h,
    bb,
    so,
    hr,
  };
}

export function normalizeCareerPlayoffs(
  raw?: Partial<CareerPlayoffStats> | null,
): CareerPlayoffStats {
  return {
    batting: normalizePlayoffBatting(raw?.batting),
    pitching: normalizePlayoffPitching(raw?.pitching),
  };
}

// ============================================================================
// POSTSEASON STAT ACCUMULATION (SIMULATED + LIVE GAMES)
// ============================================================================

export function ensurePlayerCareerPlayoffs(player: Player): CareerPlayoffStats {
  if (!player.careerPlayoffs) {
    player.careerPlayoffs = createEmptyCareerPlayoffStats();
  } else {
    player.careerPlayoffs = normalizeCareerPlayoffs(player.careerPlayoffs);
  }
  return player.careerPlayoffs;
}

export function accumulatePlayoffBatting(
  player: Player,
  line: {
    pa?: number;
    ab?: number;
    r?: number;
    h?: number;
    doubles?: number;
    triples?: number;
    hr?: number;
    rbi?: number;
    bb?: number;
    so?: number;
    sb?: number;
    hbp?: number;
    sf?: number;
    e?: number;
    errors?: number;
  },
): void {
  const st = ensurePlayerCareerPlayoffs(player).batting;
  const ab = safeNonNegInt(line.ab);
  const bb = safeNonNegInt(line.bb);
  const hbp = safeNonNegInt(line.hbp);
  const sf = safeNonNegInt(line.sf);
  const h = safeNonNegInt(line.h);
  const d2 = safeNonNegInt(line.doubles);
  const d3 = safeNonNegInt(line.triples);
  const hr = safeNonNegInt(line.hr);
  const pa = Math.max(safeNonNegInt(line.pa), ab + bb + hbp + sf);

  st.g += 1;
  st.pa += pa;
  st.ab += ab;
  st.r += safeNonNegInt(line.r);
  st.h += h;
  st.doubles += d2;
  st.triples += d3;
  st.hr += hr;
  st.tb = (st.tb ?? 0) + (h + d2 + 2 * d3 + 3 * hr);
  st.rbi += safeNonNegInt(line.rbi);
  st.bb += bb;
  st.so += safeNonNegInt(line.so);
  st.sb += safeNonNegInt(line.sb);
  st.hbp += hbp;
  st.sf += sf;
  st.errors = (st.errors ?? 0) + safeNonNegInt(line.e ?? line.errors);
}

export function accumulatePlayoffPitching(
  player: Player,
  line: {
    outs?: number;
    w?: number;
    l?: number;
    sv?: number;
    decision?: 'W' | 'L' | 'SV' | '';
    er?: number;
    h?: number;
    bb?: number;
    so?: number;
    hr?: number;
  },
  isStarter: boolean,
): void {
  const st = ensurePlayerCareerPlayoffs(player).pitching;
  st.g += 1;
  if (isStarter) st.gs += 1;
  st.outs += safeNonNegInt(line.outs);
  if (line.decision === 'W' || (line.w ?? 0) > 0) st.w += 1;
  if (line.decision === 'L' || (line.l ?? 0) > 0) st.l += 1;
  if (line.decision === 'SV' || (line.sv ?? 0) > 0) st.sv += 1;
  st.er += safeNonNegInt(line.er);
  st.h += safeNonNegInt(line.h);
  st.bb += safeNonNegInt(line.bb);
  st.so += safeNonNegInt(line.so);
  st.hr += safeNonNegInt(line.hr);
}

// ============================================================================
// DERIVED CAREER PLAYOFFS COMPUTED LINES (ZERO-NaN / INFINITY GUARDS)
// ============================================================================

export interface ComputedPlayoffBattingLine extends PlayoffBattingStats {
  avg: number;
  obp: number;
  slg: number;
  ops: number;
  avgDisplay: string;
  obpDisplay: string;
  slgDisplay: string;
  opsDisplay: string;
}

export interface ComputedPlayoffPitchingLine extends PlayoffPitchingStats {
  ipDisplay: string;
  era: number;
  whip: number;
  eraDisplay: string;
  whipDisplay: string;
}

function formatSlashRate(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '.000';
  if (val >= 1) return val.toFixed(3);
  return val.toFixed(3).replace(/^0/, '');
}

export function computePlayoffBattingLine(
  raw?: Partial<PlayoffBattingStats> | null,
): ComputedPlayoffBattingLine {
  const b = normalizePlayoffBatting(raw);
  const singles = Math.max(0, b.h - b.doubles - b.triples - b.hr);
  const tb = singles + 2 * b.doubles + 3 * b.triples + 4 * b.hr;
  const obpDenom = b.ab + b.bb + b.hbp + b.sf;

  const avg = b.ab > 0 ? b.h / b.ab : 0;
  const obp = obpDenom > 0 ? (b.h + b.bb + b.hbp) / obpDenom : 0;
  const slg = b.ab > 0 ? tb / b.ab : 0;
  const ops = obp + slg;

  return {
    ...b,
    avg,
    obp,
    slg,
    ops,
    avgDisplay: b.ab > 0 ? formatSlashRate(avg) : '—',
    obpDisplay: obpDenom > 0 ? formatSlashRate(obp) : '—',
    slgDisplay: b.ab > 0 ? formatSlashRate(slg) : '—',
    opsDisplay: b.ab > 0 || obpDenom > 0 ? formatSlashRate(ops) : '—',
  };
}

export function computePlayoffPitchingLine(
  raw?: Partial<PlayoffPitchingStats> | null,
): ComputedPlayoffPitchingLine {
  const p = normalizePlayoffPitching(raw);
  const ipDisplay = `${Math.floor(p.outs / 3)}.${p.outs % 3}`;
  const era = p.outs > 0 ? (p.er * 27) / p.outs : p.er > 0 ? 99.99 : 0;
  const whip = p.outs > 0 ? ((p.bb + p.h) * 3) / p.outs : 0;

  return {
    ...p,
    ipDisplay,
    era,
    whip,
    eraDisplay:
      p.outs > 0
        ? Math.max(0, era).toFixed(2)
        : p.er > 0
          ? '99.99'
          : '—',
    whipDisplay: p.outs > 0 ? Math.max(0, whip).toFixed(2) : '—',
  };
}

// ============================================================================
// AWARD YEAR RECORDING & SAVE HYDRATION
// ============================================================================

export function pushUniqueYear(arr: number[] | undefined, year: number): number[] {
  const safeYear = Math.round(year);
  if (!Number.isFinite(safeYear) || safeYear <= 0) return arr ?? [];
  const next = Array.isArray(arr)
    ? arr.filter((y) => typeof y === 'number' && Number.isFinite(y))
    : [];
  if (!next.includes(safeYear)) {
    next.push(safeYear);
    next.sort((a, b) => a - b);
  }
  return next;
}

function normalizeYearArray(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isFinite(item) && item >= 2000) {
      set.add(Math.round(item));
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function normalizePlayerAwards(
  raw?: Partial<PlayerAwards> | null,
): PlayerAwards {
  const eastMvpYears = normalizeYearArray(raw?.eastMvpYears);
  const westMvpYears = normalizeYearArray(raw?.westMvpYears);
  const panelHitterMvpYears = normalizeYearArray(raw?.panelHitterMvpYears);
  const panelPitcherMvpYears = normalizeYearArray(raw?.panelPitcherMvpYears);
  const mvpYears = normalizeYearArray([
    ...(raw?.mvpYears ?? []),
    ...eastMvpYears,
    ...westMvpYears,
  ]);
  const eastPitcherYears = normalizeYearArray(raw?.eastPitcherYears);
  const westPitcherYears = normalizeYearArray(raw?.westPitcherYears);
  const pitcherOfYearYears = normalizeYearArray([
    ...(raw?.pitcherOfYearYears ?? []),
    ...eastPitcherYears,
    ...westPitcherYears,
  ]);
  const allStarYears = normalizeYearArray(raw?.allStarYears);
  const allStarMvpYears = normalizeYearArray(raw?.allStarMvpYears);
  const championshipYears = normalizeYearArray(raw?.championshipYears);
  const postseasonMvpYears = normalizeYearArray(raw?.postseasonMvpYears);
  const statTitleRecords = Array.isArray(raw?.statTitleRecords)
    ? raw.statTitleRecords.filter(
        (r) =>
          r &&
          typeof r.year === 'number' &&
          Number.isFinite(r.year) &&
          typeof r.key === 'string' &&
          typeof r.label === 'string',
      )
    : [];

  const validPeriodicKinds: ReadonlySet<string> = new Set([
    'HITTER_OF_THE_WEEK',
    'PITCHER_OF_THE_WEEK',
    'HITTER_OF_THE_MONTH',
    'PITCHER_OF_THE_MONTH',
  ]);
  const periodicAwards: PlayerPeriodicAwardRecord[] = Array.isArray(
    raw?.periodicAwards,
  )
    ? raw.periodicAwards.filter(
        (r): r is PlayerPeriodicAwardRecord =>
          Boolean(r) &&
          typeof r.kind === 'string' &&
          validPeriodicKinds.has(r.kind) &&
          (r.league === 'East' || r.league === 'West') &&
          typeof r.year === 'number' &&
          Number.isFinite(r.year) &&
          typeof r.periodKey === 'string' &&
          typeof r.periodLabel === 'string',
      )
    : [];

  return {
    mvps: Math.max(safeNonNegInt(raw?.mvps), mvpYears.length),
    cyYoungs: Math.max(safeNonNegInt(raw?.cyYoungs), pitcherOfYearYears.length),
    allStars: Math.max(safeNonNegInt(raw?.allStars), allStarYears.length),
    titles: Math.max(safeNonNegInt(raw?.titles), statTitleRecords.length),
    championships: Math.max(
      safeNonNegInt(raw?.championships),
      championshipYears.length,
    ),
    mvpYears,
    eastMvpYears,
    westMvpYears,
    panelHitterMvpYears,
    panelPitcherMvpYears,
    pitcherOfYearYears,
    eastPitcherYears,
    westPitcherYears,
    allStarYears,
    allStarMvpYears,
    championshipYears,
    postseasonMvpYears,
    statTitleRecords,
    periodicAwards,
  };
}

export function hydratePlayerPlayoffsAndAwards(player: Player): void {
  player.careerPlayoffs = normalizeCareerPlayoffs(player.careerPlayoffs);
  player.awards = normalizePlayerAwards(player.awards);
}

// ============================================================================
// ACCOLADES AGGREGATION & COMPACT YEAR FORMATTING (PLB BRANDING ONLY)
// ============================================================================

export type AccoladeTone = 'gold' | 'amber' | 'cyan' | 'emerald';

export interface PlayerAccoladeBadge {
  id: string;
  category:
    | 'HOF'
    | 'CHAMPIONSHIP'
    | 'MAJOR_AWARD'
    | 'ALL_STAR'
    | 'PERIODIC_AWARD'
    | 'TITLE'
    | 'RECORD'
    | 'MILESTONE';
  tone: AccoladeTone;
  symbol: string;
  label: string;
  tooltip?: string;
}

export function formatCompactYears(years: number[]): string {
  const sorted = Array.from(new Set(years))
    .filter((y) => Number.isFinite(y) && y > 0)
    .sort((a, b) => a - b);
  if (sorted.length === 0) return '';
  if (sorted.length === 1) return `${sorted[0]}`;
  if (sorted.length === 2) return `${sorted[0]}, ${sorted[1]}`;

  // Group consecutive runs cleanly: [2026, 2027, 2028] -> "2026–28", [2026, 2027, 2029] -> "2026–27, 2029"
  const parts: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  const flush = (s: number, e: number) => {
    if (s === e) {
      parts.push(`${s}`);
    } else if (e === s + 1 && sorted.length === 2) {
      parts.push(`${s}, ${e}`);
    } else {
      const sameCentury = Math.floor(s / 100) === Math.floor(e / 100);
      parts.push(
        sameCentury ? `${s}–${String(e).slice(-2)}` : `${s}–${e}`,
      );
    }
  };

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      flush(start, prev);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  flush(start, prev);
  return parts.join(', ');
}

function formatHonorLabel(
  baseName: string,
  years: number[],
  fallbackCount = 0,
): string {
  const uniqueYears = Array.from(new Set(years)).sort((a, b) => a - b);
  const count = Math.max(uniqueYears.length, fallbackCount);
  if (count <= 0) return '';
  const prefix = count > 1 ? `${count}× ` : '';
  const yearStr = formatCompactYears(uniqueYears);
  return yearStr ? `${prefix}${baseName} (${yearStr})` : `${prefix}${baseName}`;
}

const STAT_TITLE_SHORT_LABEL: Record<string, string> = {
  AVG: 'Batting Title',
  HR: 'HR Leader',
  RBI: 'RBI Leader',
  SB: 'SB Leader',
  W: 'Wins Leader',
  ERA: 'ERA Title',
  SO: 'Strikeouts Leader',
  SV: 'Saves Leader',
};

const RECORD_SHORT_LABEL: Record<LeagueRecordCategory, string> = {
  HR: 'HR',
  RBI: 'RBI',
  HITS: 'Hits',
  AVG: 'AVG',
  WINS: 'Wins',
  SO: 'K',
  ERA: 'ERA',
  SAVES: 'Saves',
};

function getCombinedCareerTotalsForMilestones(player: Player) {
  const base = player.careerStats;
  const b = player.batting;
  const p = player.pitching;
  return {
    H: (base?.H ?? 0) + (b?.h ?? 0),
    HR: (base?.HR ?? 0) + (b?.hr ?? 0),
    RBI: (base?.RBI ?? 0) + (b?.rbi ?? 0),
    SB: (base?.SB ?? 0) + (b?.sb ?? 0),
    W: (base?.W ?? 0) + (p?.w ?? 0),
    K: (base?.pitcherSO ?? 0) + (p?.so ?? 0),
    SV: (base?.SV ?? 0) + (p?.sv ?? 0),
  };
}

/**
 * Aggregates every earned honor, award, All-Star nod, Championship, League Record,
 * Hall of Fame plaque, and Career Stat Milestone for a player across their Player
 * record AND Season History / All-Star / Record Book / Hall of Fame state.
 * Preserves Season 1 blank-start: returns [] until honors are earned organically.
 */
export function getPlayerAccolades(
  player: Player,
  season: SeasonState,
): PlayerAccoladeBadge[] {
  const badges: PlayerAccoladeBadge[] = [];
  const awards = normalizePlayerAwards(player.awards);
  const history = Array.isArray(season.seasonHistory)
    ? season.seasonHistory
    : [];

  // 1. Hall of Fame Enshrinement
  const hofEntry: HallOfFameInductee | undefined = (
    season.hallOfFame ?? []
  ).find((h) => h.playerId === player.id);
  if (hofEntry) {
    badges.push({
      id: 'hof',
      category: 'HOF',
      tone: 'gold',
      symbol: '★',
      label: `Hall of Fame (${hofEntry.inductionYear})`,
      tooltip: `Inducted with ${hofEntry.votePct.toFixed(1)}% ballot share`,
    });
  }

  // 2. PLB Championships
  const champYears = new Set<number>(awards.championshipYears ?? []);
  if (
    season.phase === 'COMPLETED' &&
    season.seasonArchivedYear !== season.year &&
    season.postseason?.championTeamId === player.teamId &&
    player.level === 'PLB'
  ) {
    champYears.add(season.year);
  }
  const champCount = Math.max(champYears.size, awards.championships);
  if (champCount > 0) {
    badges.push({
      id: 'championships',
      category: 'CHAMPIONSHIP',
      tone: 'gold',
      symbol: '🏆',
      label: formatHonorLabel('PLB Champion', Array.from(champYears), champCount),
    });
  }

  // 3. Postseason MVP
  const psMvpYears = new Set<number>(awards.postseasonMvpYears ?? []);
  for (const h of history) {
    if (h.postseasonMvp?.playerId === player.id) {
      psMvpYears.add(h.year);
    }
  }
  if (
    season.postseason?.postseasonMvpPlayerId === player.id &&
    season.postseason.championTeamId
  ) {
    psMvpYears.add(season.year);
  }
  if (psMvpYears.size > 0) {
    badges.push({
      id: 'postseason_mvp',
      category: 'MAJOR_AWARD',
      tone: 'gold',
      symbol: '🏆',
      label: formatHonorLabel('Postseason MVP', Array.from(psMvpYears)),
    });
  }

  // 4. East / West / PLB League MVP (Hitters)
  const eastMvpYears = new Set<number>(awards.eastMvpYears ?? []);
  const westMvpYears = new Set<number>(awards.westMvpYears ?? []);
  const panelHitterYears = new Set<number>(awards.panelHitterMvpYears ?? []);

  for (const h of history) {
    if (h.eastMvp?.playerId === player.id) eastMvpYears.add(h.year);
    if (h.westMvp?.playerId === player.id) westMvpYears.add(h.year);
    if (h.panelHitterMvp?.playerId === player.id) panelHitterYears.add(h.year);
  }
  const finalBallots = season.mvpVoterPanel?.finalBallotsByYear ?? {};
  for (const [yrKey, ballot] of Object.entries(finalBallots)) {
    const yr = Number(yrKey);
    if (!Number.isFinite(yr)) continue;
    if (ballot?.hitterMvp?.winnerId === player.id) {
      panelHitterYears.add(yr);
    }
  }

  if (eastMvpYears.size > 0) {
    badges.push({
      id: 'east_mvp',
      category: 'MAJOR_AWARD',
      tone: 'amber',
      symbol: '★',
      label: formatHonorLabel('East MVP', Array.from(eastMvpYears)),
    });
  }
  if (westMvpYears.size > 0) {
    badges.push({
      id: 'west_mvp',
      category: 'MAJOR_AWARD',
      tone: 'amber',
      symbol: '★',
      label: formatHonorLabel('West MVP', Array.from(westMvpYears)),
    });
  }
  const unattributedPanelHitterYears = Array.from(panelHitterYears).filter(
    (y) => !eastMvpYears.has(y) && !westMvpYears.has(y),
  );
  if (unattributedPanelHitterYears.length > 0) {
    badges.push({
      id: 'plb_hitter_mvp',
      category: 'MAJOR_AWARD',
      tone: 'amber',
      symbol: '★',
      label: formatHonorLabel('PLB Hitter MVP', unattributedPanelHitterYears),
    });
  }
  const totalKnownMvpYears = new Set([
    ...eastMvpYears,
    ...westMvpYears,
    ...unattributedPanelHitterYears,
  ]).size;
  if (awards.mvps > totalKnownMvpYears) {
    const extra = awards.mvps - totalKnownMvpYears;
    badges.push({
      id: 'generic_mvp',
      category: 'MAJOR_AWARD',
      tone: 'amber',
      symbol: '★',
      label: formatHonorLabel('PLB MVP', [], extra),
    });
  }

  // 5. East / West / PLB Pitcher of the Year
  const eastPitcherYears = new Set<number>(awards.eastPitcherYears ?? []);
  const westPitcherYears = new Set<number>(awards.westPitcherYears ?? []);
  const panelPitcherYears = new Set<number>(awards.panelPitcherMvpYears ?? []);

  for (const h of history) {
    if (h.eastCyYoung?.playerId === player.id) eastPitcherYears.add(h.year);
    if (h.westCyYoung?.playerId === player.id) westPitcherYears.add(h.year);
    if (h.panelPitcherMvp?.playerId === player.id) {
      panelPitcherYears.add(h.year);
    }
  }
  for (const [yrKey, ballot] of Object.entries(finalBallots)) {
    const yr = Number(yrKey);
    if (!Number.isFinite(yr)) continue;
    if (ballot?.pitcherMvp?.winnerId === player.id) {
      panelPitcherYears.add(yr);
    }
  }

  if (eastPitcherYears.size > 0) {
    badges.push({
      id: 'east_poy',
      category: 'MAJOR_AWARD',
      tone: 'amber',
      symbol: '★',
      label: formatHonorLabel(
        'East Pitcher of the Year',
        Array.from(eastPitcherYears),
      ),
    });
  }
  if (westPitcherYears.size > 0) {
    badges.push({
      id: 'west_poy',
      category: 'MAJOR_AWARD',
      tone: 'amber',
      symbol: '★',
      label: formatHonorLabel(
        'West Pitcher of the Year',
        Array.from(westPitcherYears),
      ),
    });
  }
  const unattributedPanelPitcherYears = Array.from(panelPitcherYears).filter(
    (y) => !eastPitcherYears.has(y) && !westPitcherYears.has(y),
  );
  if (unattributedPanelPitcherYears.length > 0) {
    badges.push({
      id: 'plb_pitcher_mvp',
      category: 'MAJOR_AWARD',
      tone: 'amber',
      symbol: '★',
      label: formatHonorLabel(
        'PLB Pitcher of the Year',
        unattributedPanelPitcherYears,
      ),
    });
  }
  const totalKnownPoyYears = new Set([
    ...eastPitcherYears,
    ...westPitcherYears,
    ...unattributedPanelPitcherYears,
  ]).size;
  if (awards.cyYoungs > totalKnownPoyYears) {
    const extra = awards.cyYoungs - totalKnownPoyYears;
    badges.push({
      id: 'generic_poy',
      category: 'MAJOR_AWARD',
      tone: 'amber',
      symbol: '★',
      label: formatHonorLabel('Pitcher of the Year', [], extra),
    });
  }

  // 6. All-Star Selections & All-Star MVP
  const allStarYears = new Set<number>(awards.allStarYears ?? []);
  const asState = season.allStar;
  if (asState?.rostersSelected) {
    const inCurrentAllStar =
      Boolean(player.isAllStar) ||
      asState.eastSelections?.some((e) => e.playerId === player.id) ||
      asState.westSelections?.some((e) => e.playerId === player.id);
    if (inCurrentAllStar) {
      allStarYears.add(season.year);
    }
  } else if (player.isAllStar) {
    allStarYears.add(season.year);
  }
  const allStarCount = Math.max(allStarYears.size, awards.allStars);
  if (allStarCount > 0) {
    badges.push({
      id: 'all_star',
      category: 'ALL_STAR',
      tone: 'cyan',
      symbol: '★',
      label: formatHonorLabel('All-Star', Array.from(allStarYears), allStarCount),
    });
  }

  const allStarMvpYears = new Set<number>(awards.allStarMvpYears ?? []);
  if (asState?.played) {
    if (
      asState.mvpPlayerId === player.id ||
      (!asState.mvpPlayerId &&
        asState.mvpPlayerName === player.name &&
        player.isAllStar)
    ) {
      allStarMvpYears.add(season.year);
    }
  }
  if (allStarMvpYears.size > 0) {
    badges.push({
      id: 'all_star_mvp',
      category: 'ALL_STAR',
      tone: 'amber',
      symbol: '★',
      label: formatHonorLabel('All-Star MVP', Array.from(allStarMvpYears)),
    });
  }

  // 6b. Monthly & Weekly PLB League Awards (aggregated cleanly with period detail & tooltip)
  const periodicSpecs: Array<{
    kind: PeriodicAwardKind;
    id: string;
    baseName: string;
    tone: AccoladeTone;
    symbol: string;
  }> = [
    {
      kind: 'HITTER_OF_THE_MONTH',
      id: 'hitter_of_month',
      baseName: 'Hitter of the Month',
      tone: 'amber',
      symbol: '🏆',
    },
    {
      kind: 'PITCHER_OF_THE_MONTH',
      id: 'pitcher_of_month',
      baseName: 'Pitcher of the Month',
      tone: 'amber',
      symbol: '🏆',
    },
    {
      kind: 'HITTER_OF_THE_WEEK',
      id: 'hitter_of_week',
      baseName: 'Hitter of the Week',
      tone: 'cyan',
      symbol: '★',
    },
    {
      kind: 'PITCHER_OF_THE_WEEK',
      id: 'pitcher_of_week',
      baseName: 'Pitcher of the Week',
      tone: 'cyan',
      symbol: '★',
    },
  ];
  const allPeriodic = awards.periodicAwards ?? [];
  for (const spec of periodicSpecs) {
    const matched = allPeriodic.filter((r) => r.kind === spec.kind);
    if (matched.length === 0) continue;
    const count = matched.length;
    const prefix = count > 1 ? `${count}× ` : '';
    const inlineDetail =
      count <= 2
        ? ` (${matched.map((m) => m.periodLabel).join(', ')})`
        : '';
    const tooltipLines = matched.map(
      (m) =>
        `${m.league} ${spec.baseName} · ${m.periodLabel}${m.statLine ? ` (${m.statLine})` : ''}`,
    );
    badges.push({
      id: spec.id,
      category: 'PERIODIC_AWARD',
      tone: spec.tone,
      symbol: spec.symbol,
      label: `${prefix}${spec.baseName}${inlineDetail}`,
      tooltip: tooltipLines.join(' | '),
    });
  }

  // 7. League Statistical Titles (grouped cleanly by stat category)
  const titleYearsByKey = new Map<string, Set<number>>();
  const addTitle = (key: string, year: number) => {
    const existing = titleYearsByKey.get(key) ?? new Set<number>();
    existing.add(year);
    titleYearsByKey.set(key, existing);
  };
  for (const rec of awards.statTitleRecords ?? []) {
    addTitle(rec.key, rec.year);
  }
  for (const h of history) {
    for (const st of h.statTitles ?? []) {
      if (st.playerId === player.id) {
        addTitle(st.key, h.year);
      }
    }
  }
  let detailedTitlesCount = 0;
  for (const [key, yrs] of titleYearsByKey.entries()) {
    detailedTitlesCount += yrs.size;
    const baseLabel = STAT_TITLE_SHORT_LABEL[key] ?? `${key} Leader`;
    badges.push({
      id: `title_${key}`,
      category: 'TITLE',
      tone: 'emerald',
      symbol: '◆',
      label: formatHonorLabel(baseLabel, Array.from(yrs)),
    });
  }
  if (awards.titles > detailedTitlesCount) {
    badges.push({
      id: 'titles_legacy',
      category: 'TITLE',
      tone: 'emerald',
      symbol: '◆',
      label: formatHonorLabel('PLB Stat Title', [], awards.titles - detailedTitlesCount),
    });
  }

  // 8. League Record Holder (only established completed-season or broken records, never Day-1 Season-1 noise)
  const recordBook = season.leagueRecords;
  const hasCompletedSeason = history.length > 0 || season.phase === 'COMPLETED';
  if (recordBook && hasCompletedSeason) {
    const heldSingle: string[] = [];
    const heldCareer: string[] = [];
    const cats: LeagueRecordCategory[] = [
      'HR',
      'RBI',
      'HITS',
      'AVG',
      'WINS',
      'SO',
      'ERA',
      'SAVES',
    ];
    for (const cat of cats) {
      const ssTop = recordBook.singleSeason?.[cat]?.[0];
      if (
        ssTop &&
        ssTop.playerId === player.id &&
        (ssTop.isNewRecord ||
          ssTop.yearNumber < season.year ||
          season.phase === 'COMPLETED')
      ) {
        heldSingle.push(RECORD_SHORT_LABEL[cat]);
      }
      const carTop = recordBook.career?.[cat]?.[0];
      if (
        carTop &&
        carTop.playerId === player.id &&
        (carTop.isNewRecord ||
          history.length > 0 ||
          season.phase === 'COMPLETED')
      ) {
        heldCareer.push(RECORD_SHORT_LABEL[cat]);
      }
    }
    if (heldCareer.length > 0) {
      badges.push({
        id: 'record_career',
        category: 'RECORD',
        tone: 'gold',
        symbol: '✦',
        label: `League Record Holder (${heldCareer.join(', ')})`,
        tooltip: `All-Time PLB Career #1: ${heldCareer.join(', ')}`,
      });
    } else if (heldSingle.length > 0) {
      badges.push({
        id: 'record_single',
        category: 'RECORD',
        tone: 'gold',
        symbol: '✦',
        label: `Single-Season Record (${heldSingle.join(', ')})`,
        tooltip: `Single-Season PLB Record Holder: ${heldSingle.join(', ')}`,
      });
    }
  }

  // 9. Dynamic Career Milestones (earned strictly through real accumulated stats)
  const totals = getCombinedCareerTotalsForMilestones(player);
  const isPitcher = isPitcherRole(player.role);

  if (!isPitcher) {
    if (totals.HR >= 500) {
      badges.push({
        id: 'ms_hr',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '500+ Career HR',
      });
    } else if (totals.HR >= 300) {
      badges.push({
        id: 'ms_hr',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '300+ Career HR',
      });
    } else if (totals.HR >= 100) {
      badges.push({
        id: 'ms_hr',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '100+ Career HR',
      });
    }

    if (totals.H >= 3000) {
      badges.push({
        id: 'ms_h',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '3,000+ Career H',
      });
    } else if (totals.H >= 2000) {
      badges.push({
        id: 'ms_h',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '2,000+ Career H',
      });
    } else if (totals.H >= 1000) {
      badges.push({
        id: 'ms_h',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '1,000+ Career H',
      });
    } else if (totals.H >= 500) {
      badges.push({
        id: 'ms_h',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '500+ Career H',
      });
    }

    if (totals.RBI >= 1000) {
      badges.push({
        id: 'ms_rbi',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '1,000+ Career RBI',
      });
    } else if (totals.RBI >= 500) {
      badges.push({
        id: 'ms_rbi',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '500+ Career RBI',
      });
    }

    if (totals.SB >= 300) {
      badges.push({
        id: 'ms_sb',
        category: 'MILESTONE',
        tone: 'cyan',
        symbol: '✦',
        label: '300+ Career SB',
      });
    } else if (totals.SB >= 100) {
      badges.push({
        id: 'ms_sb',
        category: 'MILESTONE',
        tone: 'cyan',
        symbol: '✦',
        label: '100+ Career SB',
      });
    }
  } else {
    if (totals.W >= 200) {
      badges.push({
        id: 'ms_w',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '200+ Career W',
      });
    } else if (totals.W >= 100) {
      badges.push({
        id: 'ms_w',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '100+ Career W',
      });
    }

    if (totals.K >= 2000) {
      badges.push({
        id: 'ms_k',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '2,000+ Career K',
      });
    } else if (totals.K >= 1000) {
      badges.push({
        id: 'ms_k',
        category: 'MILESTONE',
        tone: 'emerald',
        symbol: '✦',
        label: '1,000+ Career K',
      });
    }

    if (totals.SV >= 300) {
      badges.push({
        id: 'ms_sv',
        category: 'MILESTONE',
        tone: 'cyan',
        symbol: '✦',
        label: '300+ Career SV',
      });
    } else if (totals.SV >= 100) {
      badges.push({
        id: 'ms_sv',
        category: 'MILESTONE',
        tone: 'cyan',
        symbol: '✦',
        label: '100+ Career SV',
      });
    }
  }

  return badges;
}
