import type {
  CalendarDay,
  LeagueAwardCategory,
  LeagueAwardPeriodType,
  LeagueAwardWinnerEntry,
  LeagueAwardWireMeta,
  PeriodicAwardKind,
  Player,
  PlayerPeriodStatSnapshot,
  PlayerPeriodicAwardRecord,
  SeasonState,
  Team,
} from '../baseballTypes';
import type {LeagueId} from '../constants';
import {applyPulseDelta} from '../franchiseEngine';
import {publishLeagueAwardsToWire} from '../leagueWireEngine';
import {hydratePlayerPlayoffsAndAwards} from './playerAccolades';
import {isPitcherPlayerSafe} from './rosterLegality';

// ============================================================================
// CALENDAR MONTH DEFINITIONS (REGULAR SEASON: APRIL THROUGH SEPTEMBER)
// ============================================================================

interface RegularMonthSpec {
  monthIndex: number; // 0-indexed JS month (3 = April .. 8 = September)
  keySuffix: string; // "04" .. "09"
  name: string;
  upper: string;
  short: string;
}

const REGULAR_SEASON_MONTHS: readonly RegularMonthSpec[] = [
  {monthIndex: 3, keySuffix: '04', name: 'April', upper: 'APRIL', short: 'Apr'},
  {monthIndex: 4, keySuffix: '05', name: 'May', upper: 'MAY', short: 'May'},
  {monthIndex: 5, keySuffix: '06', name: 'June', upper: 'JUNE', short: 'Jun'},
  {monthIndex: 6, keySuffix: '07', name: 'July', upper: 'JULY', short: 'Jul'},
  {monthIndex: 7, keySuffix: '08', name: 'August', upper: 'AUGUST', short: 'Aug'},
  {
    monthIndex: 8,
    keySuffix: '09',
    name: 'September',
    upper: 'SEPTEMBER',
    short: 'Sep',
  },
];

const MONTH_BY_INDEX = new Map<number, RegularMonthSpec>(
  REGULAR_SEASON_MONTHS.map((m) => [m.monthIndex, m]),
);

const ZERO_SNAPSHOT: PlayerPeriodStatSnapshot = {
  g: 0,
  ab: 0,
  h: 0,
  doubles: 0,
  triples: 0,
  hr: 0,
  rbi: 0,
  r: 0,
  bb: 0,
  hbp: 0,
  sb: 0,
  sf: 0,
  pitchG: 0,
  gs: 0,
  ipOuts: 0,
  w: 0,
  l: 0,
  sv: 0,
  er: 0,
  hAllowed: 0,
  bbAllowed: 0,
  k: 0,
  cg: 0,
  sho: 0,
};

function safeNonNeg(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val)
    ? Math.max(0, Math.round(val))
    : 0;
}

// ============================================================================
// SNAPSHOT CAPTURE, HYDRATION & NEW-SEASON RESET
// ============================================================================

export function capturePlayerPeriodStatSnapshot(
  player: Player,
): PlayerPeriodStatSnapshot {
  const b = player.batting;
  const p = player.pitching;
  return {
    g: safeNonNeg(b?.g),
    ab: safeNonNeg(b?.ab),
    h: safeNonNeg(b?.h),
    doubles: safeNonNeg(b?.doubles),
    triples: safeNonNeg(b?.triples),
    hr: safeNonNeg(b?.hr),
    rbi: safeNonNeg(b?.rbi),
    r: safeNonNeg(b?.r),
    bb: safeNonNeg(b?.bb),
    hbp: safeNonNeg(b?.hbp),
    sb: safeNonNeg(b?.sb),
    sf: safeNonNeg(b?.sf),
    pitchG: safeNonNeg(p?.g),
    gs: safeNonNeg(p?.gs),
    ipOuts: safeNonNeg(p?.outs),
    w: safeNonNeg(p?.w),
    l: safeNonNeg(p?.l),
    sv: safeNonNeg(p?.sv),
    er: safeNonNeg(p?.er),
    hAllowed: safeNonNeg(p?.h),
    bbAllowed: safeNonNeg(p?.bb),
    k: safeNonNeg(p?.so),
    cg: safeNonNeg(p?.cg),
    sho: safeNonNeg(p?.sho),
  };
}

function hasAnyRecordedPlbStats(snap: PlayerPeriodStatSnapshot): boolean {
  return (
    snap.g > 0 ||
    snap.ab > 0 ||
    snap.bb > 0 ||
    snap.hbp > 0 ||
    snap.pitchG > 0 ||
    snap.ipOuts > 0
  );
}

/**
 * Captures lightweight baseline PLB stat snapshots across all 30 PLB clubs
 * (and any optioned/FA players with existing PLB stats so mid-period moves
 * retain exact baselines without bloating save storage).
 */
export function captureLeaguePeriodStatSnapshots(
  state: SeasonState,
): Record<string, PlayerPeriodStatSnapshot> {
  const map: Record<string, PlayerPeriodStatSnapshot> = {};
  for (const tid of state.teamOrder ?? Object.keys(state.teams ?? {})) {
    const team = state.teams?.[tid];
    if (!team) continue;
    for (const p of team.roster ?? []) {
      const snap = capturePlayerPeriodStatSnapshot(p);
      if (hasAnyRecordedPlbStats(snap)) {
        map[p.id] = snap;
      }
    }
    for (const mp of team.minorRoster ?? []) {
      const snap = capturePlayerPeriodStatSnapshot(mp);
      if (hasAnyRecordedPlbStats(snap)) {
        map[mp.id] = snap;
      }
    }
  }
  for (const fa of state.freeAgents ?? []) {
    const snap = capturePlayerPeriodStatSnapshot(fa);
    if (hasAnyRecordedPlbStats(snap)) {
      map[fa.id] = snap;
    }
  }
  return map;
}

function sanitizeSnapshotMap(
  raw: unknown,
): Record<string, PlayerPeriodStatSnapshot> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, PlayerPeriodStatSnapshot> = {};
  for (const [pid, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const s = val as Partial<PlayerPeriodStatSnapshot>;
    out[pid] = {
      g: safeNonNeg(s.g),
      ab: safeNonNeg(s.ab),
      h: safeNonNeg(s.h),
      doubles: safeNonNeg(s.doubles),
      triples: safeNonNeg(s.triples),
      hr: safeNonNeg(s.hr),
      rbi: safeNonNeg(s.rbi),
      r: safeNonNeg(s.r),
      bb: safeNonNeg(s.bb),
      hbp: safeNonNeg(s.hbp),
      sb: safeNonNeg(s.sb),
      sf: safeNonNeg(s.sf),
      pitchG: safeNonNeg(s.pitchG),
      gs: safeNonNeg(s.gs),
      ipOuts: safeNonNeg(s.ipOuts),
      w: safeNonNeg(s.w),
      l: safeNonNeg(s.l),
      sv: safeNonNeg(s.sv),
      er: safeNonNeg(s.er),
      hAllowed: safeNonNeg(s.hAllowed),
      bbAllowed: safeNonNeg(s.bbAllowed),
      k: safeNonNeg(s.k),
      cg: safeNonNeg(s.cg),
      sho: safeNonNeg(s.sho),
    };
  }
  return out;
}

export function hydrateLeagueAwards(state: SeasonState): SeasonState {
  const hasPlayedAnyGames = Object.values(state.teams ?? {}).some(
    (t) => (t?.wins ?? 0) + (t?.losses ?? 0) > 0,
  );

  if (
    !state.weeklyAwardSnapshots ||
    typeof state.weeklyAwardSnapshots !== 'object' ||
    Array.isArray(state.weeklyAwardSnapshots)
  ) {
    state.weeklyAwardSnapshots = hasPlayedAnyGames
      ? captureLeaguePeriodStatSnapshots(state)
      : {};
  } else {
    state.weeklyAwardSnapshots = sanitizeSnapshotMap(state.weeklyAwardSnapshots);
  }

  if (
    !state.monthlyAwardSnapshots ||
    typeof state.monthlyAwardSnapshots !== 'object' ||
    Array.isArray(state.monthlyAwardSnapshots)
  ) {
    state.monthlyAwardSnapshots = hasPlayedAnyGames
      ? captureLeaguePeriodStatSnapshots(state)
      : {};
  } else {
    state.monthlyAwardSnapshots = sanitizeSnapshotMap(
      state.monthlyAwardSnapshots,
    );
  }

  if (
    typeof state.lastWeeklyAwardDay !== 'number' ||
    !Number.isFinite(state.lastWeeklyAwardDay)
  ) {
    state.lastWeeklyAwardDay = hasPlayedAnyGames
      ? Math.floor(Math.max(0, state.currentDayIndex) / 7) * 7
      : 0;
  }

  if (!Array.isArray(state.awardedMonthsThisSeason)) {
    const curDay = state.calendarDays?.[state.currentDayIndex];
    const priorMonths: string[] = [];
    if (hasPlayedAnyGames && curDay) {
      for (const m of REGULAR_SEASON_MONTHS) {
        if (m.monthIndex < curDay.month) {
          priorMonths.push(`${state.year}-${m.keySuffix}`);
        }
      }
    }
    state.awardedMonthsThisSeason = priorMonths;
  } else {
    state.awardedMonthsThisSeason = state.awardedMonthsThisSeason.filter(
      (k): k is string => typeof k === 'string' && k.length > 0,
    );
  }

  return state;
}

export function resetLeagueAwardsForNewSeason(state: SeasonState): void {
  state.weeklyAwardSnapshots = {};
  state.monthlyAwardSnapshots = {};
  state.lastWeeklyAwardDay = 0;
  state.awardedMonthsThisSeason = [];
}

// ============================================================================
// PERIOD DELTA COMPUTATION & SELECTION FORMULAS
// ============================================================================

interface HitterPeriodDelta {
  player: Player;
  team: Team;
  g: number;
  pa: number;
  ab: number;
  h: number;
  doubles: number;
  triples: number;
  hr: number;
  rbi: number;
  r: number;
  bb: number;
  hbp: number;
  sb: number;
  sf: number;
  avg: number;
  obp: number;
  slg: number;
  ops: number;
  score: number;
}

interface PitcherPeriodDelta {
  player: Player;
  team: Team;
  g: number;
  gs: number;
  ipOuts: number;
  ip: number;
  w: number;
  l: number;
  sv: number;
  er: number;
  hAllowed: number;
  bbAllowed: number;
  k: number;
  cg: number;
  sho: number;
  era: number;
  whip: number;
  score: number;
}

function formatPeriodAvg(h: number, ab: number): string {
  if (ab <= 0) return '.000';
  const val = h / ab;
  if (!Number.isFinite(val) || val <= 0) return '.000';
  if (val >= 1) return '1.000';
  return val.toFixed(3).replace(/^0/, '');
}

function formatPeriodOps(ops: number): string {
  if (!Number.isFinite(ops) || ops <= 0) return '.000';
  if (ops >= 1) return ops.toFixed(3);
  return ops.toFixed(3).replace(/^0/, '');
}

function formatPeriodIp(ipOuts: number): string {
  const safe = Math.max(0, Math.round(ipOuts));
  return `${Math.floor(safe / 3)}.${safe % 3}`;
}

function formatHitterPeriodStatLine(d: HitterPeriodDelta): string {
  return `${formatPeriodAvg(d.h, d.ab)} (${d.h}-${d.ab}), ${d.hr} HR, ${d.rbi} RBI, ${formatPeriodOps(d.ops)} OPS`;
}

function formatPitcherPeriodStatLine(d: PitcherPeriodDelta): string {
  const eraStr = Number.isFinite(d.era) ? Math.max(0, d.era).toFixed(2) : '0.00';
  const whipStr = Number.isFinite(d.whip)
    ? Math.max(0, d.whip).toFixed(2)
    : '0.00';
  const ipStr = formatPeriodIp(d.ipOuts);
  const parts: string[] = [
    `${d.w}-${d.l}`,
    `${eraStr} ERA`,
    `${ipStr} IP`,
  ];
  if (d.sv > 0) parts.push(`${d.sv} SV`);
  parts.push(`${d.k} K`);
  parts.push(`${whipStr} WHIP`);
  if (d.sho > 0) parts.push(`${d.sho} SHO`);
  return parts.join(', ');
}

function computeHitterDelta(
  player: Player,
  team: Team,
  baseline: PlayerPeriodStatSnapshot,
  periodType: LeagueAwardPeriodType,
): HitterPeriodDelta {
  const b = player.batting;
  const g = Math.max(0, safeNonNeg(b?.g) - baseline.g);
  const ab = Math.max(0, safeNonNeg(b?.ab) - baseline.ab);
  const h = Math.max(0, safeNonNeg(b?.h) - baseline.h);
  const doubles = Math.max(0, safeNonNeg(b?.doubles) - baseline.doubles);
  const triples = Math.max(0, safeNonNeg(b?.triples) - baseline.triples);
  const hr = Math.max(0, safeNonNeg(b?.hr) - baseline.hr);
  const rbi = Math.max(0, safeNonNeg(b?.rbi) - baseline.rbi);
  const r = Math.max(0, safeNonNeg(b?.r) - baseline.r);
  const bb = Math.max(0, safeNonNeg(b?.bb) - baseline.bb);
  const hbp = Math.max(0, safeNonNeg(b?.hbp) - baseline.hbp);
  const sb = Math.max(0, safeNonNeg(b?.sb) - baseline.sb);
  const sf = Math.max(0, safeNonNeg(b?.sf) - baseline.sf);

  const pa = ab + bb + hbp + sf;
  const singles = Math.max(0, h - doubles - triples - hr);
  const tb = singles + 2 * doubles + 3 * triples + 4 * hr;
  const avg = ab > 0 ? h / ab : 0;
  const obp = pa > 0 ? (h + bb + hbp) / pa : 0;
  const slg = ab > 0 ? tb / ab : 0;
  const ops = obp + slg;

  const score =
    periodType === 'WEEKLY'
      ? ops * 55 + hr * 6.5 + rbi * 2.1 + r * 1.6 + h * 1.4 + sb * 1.5
      : ops * 115 + hr * 4.2 + rbi * 1.25 + r * 0.95 + h * 0.85 + sb * 1.05;

  return {
    player,
    team,
    g,
    pa,
    ab,
    h,
    doubles,
    triples,
    hr,
    rbi,
    r,
    bb,
    hbp,
    sb,
    sf,
    avg,
    obp,
    slg,
    ops,
    score,
  };
}

function computePitcherDelta(
  player: Player,
  team: Team,
  baseline: PlayerPeriodStatSnapshot,
  periodType: LeagueAwardPeriodType,
): PitcherPeriodDelta {
  const p = player.pitching;
  const g = Math.max(0, safeNonNeg(p?.g) - baseline.pitchG);
  const gs = Math.max(0, safeNonNeg(p?.gs) - baseline.gs);
  const ipOuts = Math.max(0, safeNonNeg(p?.outs) - baseline.ipOuts);
  const ip = ipOuts / 3;
  const w = Math.max(0, safeNonNeg(p?.w) - baseline.w);
  const l = Math.max(0, safeNonNeg(p?.l) - baseline.l);
  const sv = Math.max(0, safeNonNeg(p?.sv) - baseline.sv);
  const er = Math.max(0, safeNonNeg(p?.er) - baseline.er);
  const hAllowed = Math.max(0, safeNonNeg(p?.h) - baseline.hAllowed);
  const bbAllowed = Math.max(0, safeNonNeg(p?.bb) - baseline.bbAllowed);
  const k = Math.max(0, safeNonNeg(p?.so) - baseline.k);
  const cg = Math.max(0, safeNonNeg(p?.cg) - baseline.cg);
  const sho = Math.max(0, safeNonNeg(p?.sho) - baseline.sho);

  const era = ipOuts > 0 ? (er * 27) / ipOuts : er > 0 ? 99.99 : 0;
  const whip = ipOuts > 0 ? ((bbAllowed + hAllowed) * 3) / ipOuts : 9.99;

  const clampedEra = Math.min(9.0, era);
  const clampedWhip = Math.min(2.4, whip);

  const score =
    periodType === 'WEEKLY'
      ? (4.2 - clampedEra) * 14.5 +
        (era <= 1.0 ? 8 : era <= 1.8 ? 4 : 0) +
        (1.3 - clampedWhip) * 26 +
        k * 2.1 +
        ip * 2.6 +
        w * 9.5 +
        sv * 7.5 -
        l * 4.5 +
        cg * 10 +
        sho * 14
      : (4.2 - clampedEra) * 24 +
        (era <= 1.5 ? 12 : era <= 2.25 ? 6 : 0) +
        (1.3 - clampedWhip) * 38 +
        k * 1.45 +
        ip * 1.9 +
        w * 8.5 +
        sv * 6.5 -
        l * 4.0 +
        cg * 10 +
        sho * 14;

  return {
    player,
    team,
    g,
    gs,
    ipOuts,
    ip,
    w,
    l,
    sv,
    er,
    hAllowed,
    bbAllowed,
    k,
    cg,
    sho,
    era,
    whip,
    score,
  };
}

function selectBestLeagueHitter(
  state: SeasonState,
  league: LeagueId,
  snapshots: Record<string, PlayerPeriodStatSnapshot>,
  periodType: LeagueAwardPeriodType,
): HitterPeriodDelta | null {
  const all: HitterPeriodDelta[] = [];
  for (const tid of state.teamOrder ?? Object.keys(state.teams ?? {})) {
    const team = state.teams?.[tid];
    if (!team || team.league !== league) continue;
    for (const player of team.roster ?? []) {
      if (isPitcherPlayerSafe(player)) continue;
      const snap = snapshots[player.id] ?? ZERO_SNAPSHOT;
      const delta = computeHitterDelta(player, team, snap, periodType);
      if (delta.pa > 0 && delta.ab > 0) {
        all.push(delta);
      }
    }
  }
  if (all.length === 0) return null;

  const primaryMinPa = periodType === 'WEEKLY' ? 15 : 60;
  const fallbackMinPa = periodType === 'WEEKLY' ? 10 : 40;

  let pool = all.filter((d) => d.pa >= primaryMinPa);
  if (pool.length === 0) {
    pool = all.filter((d) => d.pa >= fallbackMinPa);
  }
  if (pool.length === 0) {
    pool = all;
  }

  pool.sort(
    (a, b) =>
      b.score - a.score ||
      b.ops - a.ops ||
      b.hr - a.hr ||
      b.rbi - a.rbi ||
      b.h - a.h,
  );
  return pool[0] ?? null;
}

function selectBestLeaguePitcher(
  state: SeasonState,
  league: LeagueId,
  snapshots: Record<string, PlayerPeriodStatSnapshot>,
  periodType: LeagueAwardPeriodType,
): PitcherPeriodDelta | null {
  const all: PitcherPeriodDelta[] = [];
  for (const tid of state.teamOrder ?? Object.keys(state.teams ?? {})) {
    const team = state.teams?.[tid];
    if (!team || team.league !== league) continue;
    for (const player of team.roster ?? []) {
      if (!isPitcherPlayerSafe(player)) continue;
      const snap = snapshots[player.id] ?? ZERO_SNAPSHOT;
      const delta = computePitcherDelta(player, team, snap, periodType);
      if (delta.ipOuts > 0) {
        all.push(delta);
      }
    }
  }
  if (all.length === 0) return null;

  const primaryMinOuts = periodType === 'WEEKLY' ? 15 : 60; // 5.0 IP weekly / 20.0 IP monthly
  const closerMinOuts = periodType === 'WEEKLY' ? 9 : 30; // 3.0 IP weekly / 10.0 IP monthly
  const closerMinSv = periodType === 'WEEKLY' ? 3 : 6;
  const fallbackMinOuts = periodType === 'WEEKLY' ? 9 : 42; // 3.0 IP weekly / 14.0 IP monthly

  let pool = all.filter(
    (d) =>
      d.ipOuts >= primaryMinOuts ||
      (d.ipOuts >= closerMinOuts && d.sv >= closerMinSv),
  );
  if (pool.length === 0) {
    pool = all.filter((d) => d.ipOuts >= fallbackMinOuts);
  }
  if (pool.length === 0) {
    pool = all;
  }

  pool.sort(
    (a, b) =>
      b.score - a.score ||
      a.era - b.era ||
      b.k - a.k ||
      b.ipOuts - a.ipOuts ||
      a.whip - b.whip,
  );
  return pool[0] ?? null;
}

function recordPeriodicAwardOnPlayer(
  player: Player,
  record: PlayerPeriodicAwardRecord,
): void {
  hydratePlayerPlayoffsAndAwards(player);
  const awards = player.awards!;
  const existing = awards.periodicAwards ?? [];
  const dup = existing.some(
    (r) => r.kind === record.kind && r.periodKey === record.periodKey,
  );
  if (!dup) {
    awards.periodicAwards = [...existing, record];
  }
}

function awardAndPublishPeriod(args: {
  state: SeasonState;
  day: CalendarDay;
  periodType: LeagueAwardPeriodType;
  periodKey: string;
  periodBadge: string;
  periodShortLabel: string;
  headline: string;
  snapshots: Record<string, PlayerPeriodStatSnapshot>;
}): {published: boolean; userClubWon: boolean} {
  const {
    state,
    day,
    periodType,
    periodKey,
    periodBadge,
    periodShortLabel,
    headline,
    snapshots,
  } = args;

  const eastHitter = selectBestLeagueHitter(state, 'East', snapshots, periodType);
  const eastPitcher = selectBestLeaguePitcher(
    state,
    'East',
    snapshots,
    periodType,
  );
  const westHitter = selectBestLeagueHitter(state, 'West', snapshots, periodType);
  const westPitcher = selectBestLeaguePitcher(
    state,
    'West',
    snapshots,
    periodType,
  );

  const suffix = periodType === 'WEEKLY' ? 'OF THE WEEK' : 'OF THE MONTH';
  const winners: LeagueAwardWinnerEntry[] = [];

  const pushHitterWinner = (
    res: HitterPeriodDelta | null,
    league: LeagueId,
    category: LeagueAwardCategory,
  ) => {
    if (!res) return;
    const lgUpper = league === 'East' ? 'EAST' : 'WEST';
    const statLine = formatHitterPeriodStatLine(res);
    const kind: PeriodicAwardKind =
      periodType === 'WEEKLY' ? 'HITTER_OF_THE_WEEK' : 'HITTER_OF_THE_MONTH';
    recordPeriodicAwardOnPlayer(res.player, {
      kind,
      league,
      year: state.year,
      periodKey,
      periodLabel: periodShortLabel,
      statLine,
    });
    winners.push({
      category,
      league,
      isPitcher: false,
      awardLabel: `${lgUpper} HITTER ${suffix}`,
      shortTag: `${lgUpper} HITTER`,
      playerId: res.player.id,
      playerName: res.player.name,
      position: res.player.position,
      role: res.player.role,
      teamId: res.team.id,
      teamCode: res.team.code,
      teamColor: res.team.primaryColor,
      statLine,
    });
  };

  const pushPitcherWinner = (
    res: PitcherPeriodDelta | null,
    league: LeagueId,
    category: LeagueAwardCategory,
  ) => {
    if (!res) return;
    const lgUpper = league === 'East' ? 'EAST' : 'WEST';
    const statLine = formatPitcherPeriodStatLine(res);
    const kind: PeriodicAwardKind =
      periodType === 'WEEKLY' ? 'PITCHER_OF_THE_WEEK' : 'PITCHER_OF_THE_MONTH';
    recordPeriodicAwardOnPlayer(res.player, {
      kind,
      league,
      year: state.year,
      periodKey,
      periodLabel: periodShortLabel,
      statLine,
    });
    winners.push({
      category,
      league,
      isPitcher: true,
      awardLabel: `${lgUpper} PITCHER ${suffix}`,
      shortTag: `${lgUpper} PITCHER`,
      playerId: res.player.id,
      playerName: res.player.name,
      position: res.player.position,
      role: res.player.role,
      teamId: res.team.id,
      teamCode: res.team.code,
      teamColor: res.team.primaryColor,
      statLine,
    });
  };

  pushHitterWinner(eastHitter, 'East', 'EAST_HITTER');
  pushPitcherWinner(eastPitcher, 'East', 'EAST_PITCHER');
  pushHitterWinner(westHitter, 'West', 'WEST_HITTER');
  pushPitcherWinner(westPitcher, 'West', 'WEST_PITCHER');

  if (winners.length === 0) {
    return {published: false, userClubWon: false};
  }

  const userWinners = winners.filter((w) => w.teamId === state.userTeamId);
  const subheadline = winners
    .map((w) => `${w.playerName} (${w.teamCode})`)
    .join(' · ');

  const awardMeta: LeagueAwardWireMeta = {
    periodType,
    seasonYear: state.year,
    periodKey,
    periodBadge,
    periodShortLabel,
    winners,
  };

  publishLeagueAwardsToWire(state, {
    dayIndex: day.dayIndex,
    dateStr: day.dateStr,
    headline,
    subheadline,
    awardMeta,
  });

  if (userWinners.length > 0 && state.pulse) {
    const names = userWinners
      .map((w) => `${w.playerName} (${w.awardLabel})`)
      .join(', ');
    applyPulseDelta(state, {
      fan: periodType === 'MONTHLY' ? 2 : 1,
      morale: periodType === 'MONTHLY' ? 2 : 1,
      owner: 0,
      category: 'WIRE',
      dateStr: day.dateStr,
      summary: `PLB ${periodBadge}: ${names}!`,
    });
  }

  return {published: true, userClubWon: userWinners.length > 0};
}

// ============================================================================
// MAIN DAILY EVALUATOR (CALLED IN simulateActiveDay DURING REGULAR SEASON)
// ============================================================================

export interface EvaluateLeagueAwardsResult {
  weeklyPublished: boolean;
  monthlyPublished: boolean;
  userClubWon: boolean;
}

/**
 * Evaluates Weekly Awards every 7 regular-season days (`day > 0 && day % 7 === 0`)
 * and Monthly Awards on the exact final regular-season day of April, May, June,
 * July, August, and September — strictly once per period, using true period-only
 * stat deltas across all 30 PLB clubs.
 */
export function evaluateLeagueAwards(
  state: SeasonState,
  day: CalendarDay,
): EvaluateLeagueAwardsResult {
  const out: EvaluateLeagueAwardsResult = {
    weeklyPublished: false,
    monthlyPublished: false,
    userClubWon: false,
  };

  if (state.phase !== 'REGULAR' || day.isPostseason) {
    return out;
  }

  hydrateLeagueAwards(state);

  const completedDay = day.dayIndex + 1; // 1-based season day

  // 1. WEEKLY AWARDS (Every 7th regular-season sim day)
  if (
    completedDay > 0 &&
    completedDay % 7 === 0 &&
    state.lastWeeklyAwardDay !== completedDay
  ) {
    const weekNumber = Math.max(1, Math.floor(completedDay / 7));
    const weekRes = awardAndPublishPeriod({
      state,
      day,
      periodType: 'WEEKLY',
      periodKey: `${state.year}-W${weekNumber}`,
      periodBadge: `WEEK ${weekNumber} AWARDS`,
      periodShortLabel: `Wk ${weekNumber} ${state.year}`,
      headline: `PLB WEEK ${weekNumber} AWARDS (${state.year}): East & West Players of the Week`,
      snapshots: state.weeklyAwardSnapshots ?? {},
    });
    state.lastWeeklyAwardDay = completedDay;
    state.weeklyAwardSnapshots = captureLeaguePeriodStatSnapshots(state);
    if (weekRes.published) out.weeklyPublished = true;
    if (weekRes.userClubWon) out.userClubWon = true;
  }

  // 2. MONTHLY AWARDS (Exact end of April, May, June, July, August, September)
  const monthSpec = MONTH_BY_INDEX.get(day.month);
  if (monthSpec) {
    const nextDay = state.calendarDays?.[day.dayIndex + 1];
    const isEndOfCalendarMonth =
      !nextDay ||
      Boolean(nextDay.isPostseason) ||
      nextDay.month !== day.month;

    const monthKey = `${state.year}-${monthSpec.keySuffix}`;
    const alreadyAwarded = (state.awardedMonthsThisSeason ?? []).includes(
      monthKey,
    );

    if (isEndOfCalendarMonth && !alreadyAwarded) {
      const monthRes = awardAndPublishPeriod({
        state,
        day,
        periodType: 'MONTHLY',
        periodKey: monthKey,
        periodBadge: `${monthSpec.upper} MONTHLY AWARDS`,
        periodShortLabel: `${monthSpec.short} ${state.year}`,
        headline: `PLB ${monthSpec.upper} AWARDS (${state.year}): East & West Players of the Month`,
        snapshots: state.monthlyAwardSnapshots ?? {},
      });
      state.awardedMonthsThisSeason = [
        ...(state.awardedMonthsThisSeason ?? []),
        monthKey,
      ];
      state.monthlyAwardSnapshots = captureLeaguePeriodStatSnapshots(state);
      if (monthRes.published) out.monthlyPublished = true;
      if (monthRes.userClubWon) out.userClubWon = true;
    }
  }

  return out;
}
