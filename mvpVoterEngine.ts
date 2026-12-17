import type {
  MVPAwardBallotResult,
  MVPBallotEntry,
  MVPCandidateStanding,
  MVPVoter,
  MVPVoterPanelState,
  Player,
  SeasonMVPBallotResult,
  SeasonState,
  Team,
  VoterBallot,
  VoterPhilosophy,
  VoterTurnoverEntry,
} from './baseballTypes';
import {ALL_STAR_DAY_INDEX, LeagueId, SEASON_YEAR} from './constants';
import {applyPulseDelta} from './franchiseEngine';
import {
  computeHitterStats,
  computeLeagueHitterWoba,
} from './utils/hitterStats';
import {getPlayerParkRunFactor} from './utils/parkWar';
import {
  computeLeaguePitcherEra,
  computePitcherStats,
} from './utils/pitcherStats';
import {clampLocal} from './utils/sharedHelpers';

// ============================================================================
// CONSTANTS & 6 VOTING PHILOSOPHY METADATA
// ============================================================================

export const VOTER_PANEL_SIZE = 10;
export const BALLOT_POINTS: readonly [10, 7, 5, 3, 1] = [10, 7, 5, 3, 1];

export const VOTER_PHILOSOPHIES: readonly VoterPhilosophy[] = [
  'Analytics Purist',
  'Old-School Traditionalist',
  'Slugger / Power Hawk',
  'Team Winner',
  'Run Prevention & Efficiency',
  'Workhorse & Durability',
] as const;

export interface VoterPhilosophyMeta {
  key: VoterPhilosophy;
  shortLabel: string;
  accentColor: string;
  softBg: string;
  borderColor: string;
  hitterSummary: string;
  pitcherSummary: string;
  blurb: string;
}

export const VOTER_PHILOSOPHY_META: Record<
  VoterPhilosophy,
  VoterPhilosophyMeta
> = {
  'Analytics Purist': {
    key: 'Analytics Purist',
    shortLabel: 'Analytics Purist',
    accentColor: '#38BDF8',
    softBg: 'rgba(56, 189, 248, 0.14)',
    borderColor: 'rgba(56, 189, 248, 0.38)',
    hitterSummary: 'Strictly highest WAR (overall value)',
    pitcherSummary: 'Strictly highest WAR (overall value)',
    blurb: 'Votes strictly by comprehensive Wins Above Replacement (WAR).',
  },
  'Old-School Traditionalist': {
    key: 'Old-School Traditionalist',
    shortLabel: 'Old-School',
    accentColor: '#F59E0B',
    softBg: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(245, 158, 11, 0.38)',
    hitterSummary: 'Batting Avg (AVG) + Home Runs (HR) + RBI',
    pitcherSummary: 'Wins (W) + Saves (SV)',
    blurb: 'Trusts classic back-of-the-card Triple Crown & W/SV benchmarks.',
  },
  'Slugger / Power Hawk': {
    key: 'Slugger / Power Hawk',
    shortLabel: 'Power Hawk',
    accentColor: '#F87171',
    softBg: 'rgba(248, 113, 113, 0.14)',
    borderColor: 'rgba(248, 113, 113, 0.38)',
    hitterSummary: 'OPS (OBP + SLG) + Home Runs (HR)',
    pitcherSummary: 'Strikeouts (K / SO)',
    blurb: 'Rewards overwhelming slugging impact and dominant swing-and-miss arms.',
  },
  'Team Winner': {
    key: 'Team Winner',
    shortLabel: 'Team Winner',
    accentColor: '#10B981',
    softBg: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(16, 185, 129, 0.38)',
    hitterSummary: 'Playoff-bound / high-win% club + strong offense',
    pitcherSummary: 'Playoff-bound / high-win% club + strong pitching',
    blurb: 'Believes a true MVP carries a contending, playoff-bound franchise.',
  },
  'Run Prevention & Efficiency': {
    key: 'Run Prevention & Efficiency',
    shortLabel: 'Run Prevention',
    accentColor: '#A78BFA',
    softBg: 'rgba(167, 139, 250, 0.14)',
    borderColor: 'rgba(167, 139, 250, 0.38)',
    hitterSummary: 'On-Base % (OBP) + Runs Scored (R)',
    pitcherSummary: 'Lowest ERA + Lowest WHIP (qualified)',
    blurb: 'Prizes table-setting OBP/Runs and stingy, baserunner-free pitching.',
  },
  'Workhorse & Durability': {
    key: 'Workhorse & Durability',
    shortLabel: 'Workhorse',
    accentColor: '#2DD4BF',
    softBg: 'rgba(45, 212, 191, 0.14)',
    borderColor: 'rgba(45, 212, 191, 0.38)',
    hitterSummary: 'Games Played (G) + Hits (H)',
    pitcherSummary: 'Innings Pitched (IP) + Quality Starts (QS)',
    blurb: 'Honors everyday ironmen and starting pitchers who eat heavy innings.',
  },
};

// ============================================================================
// ORIGINAL FICTIONAL WRITER NAME GENERATOR
// ============================================================================

const WRITER_FIRST_NAMES = [
  'Arthur',
  'Beatrice',
  'Caleb',
  'Clara',
  'Damon',
  'Daphne',
  'Edgar',
  'Elena',
  'Felix',
  'Fiona',
  'Gideon',
  'Grace',
  'Hector',
  'Hannah',
  'Isaac',
  'Iris',
  'Julian',
  'June',
  'Kenneth',
  'Keiko',
  'Lydia',
  'Malcolm',
  'Maren',
  'Nadia',
  'Nathaniel',
  'Nora',
  'Oliver',
  'Priya',
  'Quentin',
  'Rachel',
  'Raymond',
  'Rosa',
  'Samuel',
  'Simone',
  'Tessa',
  'Tomas',
  'Valerie',
  'Victor',
  'Walter',
  'Wendy',
  'Xavier',
  'Yvette',
];

const WRITER_LAST_NAMES = [
  'Aldridge',
  'Bannister',
  'Caldwell',
  'Carrington',
  'Delaney',
  'Ellsworth',
  'Fairbanks',
  'Garrison',
  'Halstead',
  'Holloway',
  'Ibarra',
  'Kensington',
  'Langston',
  'Marchetti',
  'McAllister',
  'Montoya',
  'Nakashima',
  'Okafor',
  'Pemberton',
  'Prescott',
  'Quintero',
  'Redmond',
  'Rosenthal',
  'Sanford',
  'Serrano',
  'Sinclair',
  'Spaulding',
  'Sutherland',
  'Takada',
  'Thorne',
  'Underwood',
  'Vance',
  'Whitaker',
  'Waverly',
  'Yarbrough',
  'Zimmer',
];

const DEPARTURE_DESTINATIONS = [
  'a national broadcast desk',
  'an editorial director post',
  'a front-office advisory role',
  'a syndicated sports column',
  'a university journalism fellowship',
];

function randIntLocal(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateWriterName(usedNames: Set<string>): string {
  for (let attempt = 0; attempt < 80; attempt++) {
    const first =
      WRITER_FIRST_NAMES[Math.floor(Math.random() * WRITER_FIRST_NAMES.length)];
    const last =
      WRITER_LAST_NAMES[Math.floor(Math.random() * WRITER_LAST_NAMES.length)];
    const full = `${first} ${last}`;
    if (!usedNames.has(full)) {
      usedNames.add(full);
      return full;
    }
  }
  const fallback = `Jordan Mercer-${randIntLocal(10, 99)}`;
  usedNames.add(fallback);
  return fallback;
}

function randomPhilosophy(): VoterPhilosophy {
  return VOTER_PHILOSOPHIES[
    Math.floor(Math.random() * VOTER_PHILOSOPHIES.length)
  ];
}

// ============================================================================
// PANEL INITIALIZATION, HYDRATION & MULTI-SEASON LIFECYCLE
// ============================================================================

export function createInitialMVPVoterPanel(
  year = SEASON_YEAR,
): MVPVoterPanelState {
  const usedNames = new Set<string>();

  // Guarantee all 6 philosophies appear at least once, plus 4 random picks = 10 voters
  const philosophies: VoterPhilosophy[] = [...VOTER_PHILOSOPHIES];
  while (philosophies.length < VOTER_PANEL_SIZE) {
    philosophies.push(randomPhilosophy());
  }
  // Fisher-Yates shuffle
  for (let i = philosophies.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [philosophies[i], philosophies[j]] = [philosophies[j], philosophies[i]];
  }

  // Spread starting ages authentically across 28..68
  const ageBands: Array<[number, number]> = [
    [28, 34],
    [32, 38],
    [36, 42],
    [40, 46],
    [44, 50],
    [48, 54],
    [52, 58],
    [56, 61],
    [60, 65],
    [63, 68],
  ];
  for (let i = ageBands.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ageBands[i], ageBands[j]] = [ageBands[j], ageBands[i]];
  }

  const voters: MVPVoter[] = philosophies.map((philosophy, idx) => {
    const [minA, maxA] = ageBands[idx];
    const age = randIntLocal(minA, maxA);
    const maxTenure = Math.max(1, Math.min(age - 25, 24));
    const minTenure = age >= 55 ? Math.min(8, maxTenure) : 1;
    const yearsOnPanel = randIntLocal(minTenure, maxTenure);
    return {
      id: `voter_${year}_${idx + 1}_${randIntLocal(100, 999)}`,
      name: generateWriterName(usedNames),
      age,
      yearsOnPanel,
      joinedYear: year - (yearsOnPanel - 1),
      philosophy,
    };
  });

  return {
    voters,
    turnoverLog: [],
    finalBallotsByYear: {},
    allStarAnnouncedYear: null,
  };
}

export function hydrateSeasonMVPVoterPanel(state: SeasonState): SeasonState {
  const year = state.year || SEASON_YEAR;
  if (
    !state.mvpVoterPanel ||
    !Array.isArray(state.mvpVoterPanel.voters) ||
    state.mvpVoterPanel.voters.length === 0
  ) {
    state.mvpVoterPanel = createInitialMVPVoterPanel(year);
  }

  const panel = state.mvpVoterPanel;
  const usedNames = new Set<string>(panel.voters.map((v) => v.name));

  // Normalize philosophies and guarantee exact 10-voter count
  panel.voters = panel.voters.slice(0, VOTER_PANEL_SIZE).map((v, idx) => {
    const validPhil = VOTER_PHILOSOPHIES.includes(v.philosophy)
      ? v.philosophy
      : VOTER_PHILOSOPHIES[idx % VOTER_PHILOSOPHIES.length];
    const age = clampLocal(
      typeof v.age === 'number' && Number.isFinite(v.age) ? v.age : 42,
      26,
      74,
    );
    const yearsOnPanel = Math.max(
      1,
      typeof v.yearsOnPanel === 'number' && Number.isFinite(v.yearsOnPanel)
        ? v.yearsOnPanel
        : 1,
    );
    return {
      id: v.id || `voter_hyd_${idx + 1}`,
      name: v.name || generateWriterName(usedNames),
      age,
      yearsOnPanel,
      joinedYear:
        typeof v.joinedYear === 'number'
          ? v.joinedYear
          : year - (yearsOnPanel - 1),
      philosophy: validPhil,
    };
  });

  while (panel.voters.length < VOTER_PANEL_SIZE) {
    const age = randIntLocal(28, 52);
    const yearsOnPanel = randIntLocal(1, Math.min(age - 25, 12));
    panel.voters.push({
      id: `voter_fill_${year}_${panel.voters.length + 1}_${randIntLocal(100, 999)}`,
      name: generateWriterName(usedNames),
      age,
      yearsOnPanel,
      joinedYear: year - (yearsOnPanel - 1),
      philosophy: randomPhilosophy(),
    });
  }

  if (!Array.isArray(panel.turnoverLog)) {
    panel.turnoverLog = [];
  }
  if (
    !panel.finalBallotsByYear ||
    typeof panel.finalBallotsByYear !== 'object'
  ) {
    panel.finalBallotsByYear = {};
  }

  // If loading an existing completed/postseason save without locked ballots for this year, lock them cleanly
  if (
    (state.phase === 'POSTSEASON' || state.phase === 'COMPLETED') &&
    !panel.finalBallotsByYear[year]
  ) {
    const anyGames = Object.values(state.teams ?? {}).some(
      (t) => t.wins + t.losses > 0,
    );
    if (anyGames) {
      finalizeSeasonMVPBallots(state, true);
    }
  }

  return state;
}

/**
 * Computes annual retirement / departure probability for a voter AFTER incrementing age by 1:
 * - Mandatory retirement at age >= 75 (100%)
 * - Rising retirement chance for age 60..74 (6% at 60 up to 55% at 74)
 * - Small 4% career-change departure chance for age < 60
 */
function evaluateVoterDeparture(age: number): 'retired' | 'left' | null {
  if (age >= 75) return 'retired';
  if (age >= 60) {
    const prob = 0.06 + ((age - 60) / 14) * 0.49;
    return Math.random() < prob ? 'retired' : null;
  }
  return Math.random() < 0.04 ? 'left' : null;
}

/**
 * Advances the persistent 10-member voter panel from one season into `nextYear`:
 * 1. Keeps the exact same voters carrying over, incrementing age & yearsOnPanel
 *    while preserving each continuing voter's exact philosophy.
 * 2. Processes mandatory (75+), senior (60-74), and career-change (<60) departures.
 * 3. Replaces each departing writer with a young writer (age 26-35, Yr 1, random philosophy).
 * 4. Logs turnover entries & posts crisp Inbox notes.
 */
export function advanceMVPVoterPanelForNextSeason(
  state: SeasonState,
  nextYear: number,
): VoterTurnoverEntry[] {
  hydrateSeasonMVPVoterPanel(state);
  const panel = state.mvpVoterPanel!;
  const usedNames = new Set<string>([
    ...panel.voters.map((v) => v.name),
    ...panel.turnoverLog.slice(0, 20).map((t) => t.departedName),
  ]);

  const newTurnover: VoterTurnoverEntry[] = [];
  const nextVoters: MVPVoter[] = [];

  for (let i = 0; i < panel.voters.length; i++) {
    const voter = panel.voters[i];
    const nextAge = voter.age + 1;
    const nextTenure = voter.yearsOnPanel + 1;
    const departure = evaluateVoterDeparture(nextAge);

    if (departure) {
      const replacementAge = randIntLocal(26, 35);
      const replacementName = generateWriterName(usedNames);
      const replacementPhilosophy = randomPhilosophy();
      const dest =
        DEPARTURE_DESTINATIONS[
          Math.floor(Math.random() * DEPARTURE_DESTINATIONS.length)
        ];

      const headline =
        departure === 'retired'
          ? `${voter.name} (${voter.philosophy}, age ${nextAge}, ${voter.yearsOnPanel} yrs on panel) retired — replaced by ${replacementName} (age ${replacementAge}, ${replacementPhilosophy}).`
          : `${voter.name} (${voter.philosophy}, age ${nextAge}) departed for ${dest} — replaced by ${replacementName} (age ${replacementAge}, ${replacementPhilosophy}).`;

      const entry: VoterTurnoverEntry = {
        id: `vturn_${nextYear}_${i + 1}_${randIntLocal(100, 999)}`,
        year: nextYear,
        departedName: voter.name,
        departedAge: nextAge,
        departedYears: voter.yearsOnPanel,
        departedPhilosophy: voter.philosophy,
        reason: departure,
        replacementName,
        replacementAge,
        replacementPhilosophy,
        headline,
      };
      newTurnover.push(entry);

      nextVoters.push({
        id: `voter_${nextYear}_rep_${i + 1}_${randIntLocal(100, 999)}`,
        name: replacementName,
        age: replacementAge,
        yearsOnPanel: 1,
        joinedYear: nextYear,
        philosophy: replacementPhilosophy,
      });
    } else {
      nextVoters.push({
        ...voter,
        age: nextAge,
        yearsOnPanel: nextTenure,
      });
    }
  }

  panel.voters = nextVoters.slice(0, VOTER_PANEL_SIZE);
  panel.allStarAnnouncedYear = null;

  if (newTurnover.length > 0) {
    panel.turnoverLog = [...newTurnover, ...panel.turnoverLog].slice(0, 40);
    if (state.pulse) {
      for (const note of newTurnover) {
        applyPulseDelta(state, {
          category: 'MVP',
          dateStr: `${nextYear}-04-01`,
          summary: `MVP Voter Panel Turnover: ${note.headline}`,
        });
      }
    }
  }

  return newTurnover;
}

// ============================================================================
// POST-ALL-STAR VISIBILITY RULE & UNLOCK ANNOUNCEMENT
// ============================================================================

/**
 * Strict visibility rule:
 * - Hidden during the entire first half of the season (before the All-Star Game finishes).
 * - Immediately unlocked once the All-Star Game completes, staying visible through the
 *   2nd half, Postseason, and Offseason.
 */
export function isMvpPanelUnlocked(season: SeasonState | null | undefined): boolean {
  if (!season) return false;
  if (season.phase === 'POSTSEASON' || season.phase === 'COMPLETED') {
    return true;
  }
  const allStarIdx =
    season.allStar?.dayIndex ?? season.allStarDayIndex ?? ALL_STAR_DAY_INDEX;
  return Boolean(season.allStar?.played) || season.currentDayIndex > allStarIdx;
}

export function announceMvpPanelUnlockIfReady(state: SeasonState): void {
  hydrateSeasonMVPVoterPanel(state);
  const panel = state.mvpVoterPanel!;
  if (!state.allStar?.played) return;
  if (panel.allStarAnnouncedYear === state.year) return;
  panel.allStarAnnouncedYear = state.year;

  if (state.pulse) {
    applyPulseDelta(state, {
      category: 'MVP',
      dateStr: state.allStar.dateStr,
      summary:
        'Mid-Season MVP Straw Poll LIVE! The 10-Member MVP Voter Panel & live Hitter/Pitcher MVP projections are now unlocked in League → MVP Race & Voter Panel.',
    });
  }
}

// ============================================================================
// TRANSPARENT WAR & QUALITY STARTS (QS) COMPUTATION
// ============================================================================

function isPitcherPlayer(p: Player): boolean {
  return p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
}

function getBattingPa(p: Player): number {
  const b = p.batting;
  const sf = typeof b.sf === 'number' && Number.isFinite(b.sf) ? b.sf : 0;
  return Math.max(b.pa, b.ab + b.bb + sf);
}

function calcObp(p: Player): number {
  const b = p.batting;
  const sf = typeof b.sf === 'number' && Number.isFinite(b.sf) ? b.sf : 0;
  const denom = b.ab + b.bb + sf;
  if (denom <= 0) return 0;
  return (b.h + b.bb) / denom;
}

function calcSlg(p: Player): number {
  const b = p.batting;
  if (b.ab <= 0) return 0;
  const singles = Math.max(0, b.h - b.doubles - b.triples - b.hr);
  return (singles + 2 * b.doubles + 3 * b.triples + 4 * b.hr) / b.ab;
}

function calcOps(p: Player): number {
  return calcObp(p) + calcSlg(p);
}

function calcEra(p: Player): number {
  const st = p.pitching;
  if (st.outs <= 0) return st.er > 0 ? 99.99 : 0;
  return (st.er * 27) / st.outs;
}

function calcWhip(p: Player): number {
  const st = p.pitching;
  if (st.outs <= 0) return 0;
  return ((st.bb + st.h) * 3) / st.outs;
}

function fmtAvg(h: number, ab: number): string {
  if (ab <= 0) return '.000';
  const v = h / ab;
  if (v >= 1) return '1.000';
  return v.toFixed(3).replace(/^0/, '');
}

function fmtRate(v: number): string {
  if (v >= 1) return v.toFixed(3);
  return v.toFixed(3).replace(/^0/, '');
}

function fmtIp(outs: number): string {
  return `${Math.floor(outs / 3)}.${outs % 3}`;
}

/**
 * Returns tracked Quality Starts (`>= 6.0 IP` and `<= 3 ER`), with a clean
 * deterministic estimate fallback for legacy mid-season saves created before QS tracking.
 */
export function getEffectiveQualityStarts(p: Player): number {
  return computePitcherStats(p.pitching, {role: p.role}).qs;
}

export interface LeagueBaseline {
  lgWoba: number;
  lgEra: number;
  maxTeamGames: number;
  playoffTeamIds: Set<string>;
  divisionLeaderIds: Set<string>;
}

function computePlayoffSets(teams: Record<string, Team>): {
  playoffTeamIds: Set<string>;
  divisionLeaderIds: Set<string>;
} {
  const playoffTeamIds = new Set<string>();
  const divisionLeaderIds = new Set<string>();

  const sortClubs = (list: Team[]) =>
    [...list].sort((a, b) => {
      const pa = a.wins + a.losses > 0 ? a.wins / (a.wins + a.losses) : 0.5;
      const pb = b.wins + b.losses > 0 ? b.wins / (b.wins + b.losses) : 0.5;
      if (Math.abs(pb - pa) > 0.00001) return pb - pa;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.runsScored - b.runsAllowed - (a.runsScored - a.runsAllowed);
    });

  for (const league of ['East', 'West'] as LeagueId[]) {
    const lgTeams = Object.values(teams).filter((t) => t.league === league);
    const leaders: Team[] = [];
    const nonLeaders: Team[] = [];
    for (const div of ['North', 'Central', 'South'] as const) {
      const sorted = sortClubs(lgTeams.filter((t) => t.division === div));
      if (sorted[0]) {
        leaders.push(sorted[0]);
        divisionLeaderIds.add(sorted[0].id);
      }
      nonLeaders.push(...sorted.slice(1));
    }
    const sortedLeaders = sortClubs(leaders);
    const sortedWc = sortClubs(nonLeaders);
    for (const t of [...sortedLeaders.slice(0, 3), ...sortedWc.slice(0, 3)]) {
      playoffTeamIds.add(t.id);
    }
  }
  return {playoffTeamIds, divisionLeaderIds};
}

export function computeLeagueBaseline(
  teams: Record<string, Team>,
): LeagueBaseline {
  let maxTeamGames = 0;

  for (const team of Object.values(teams)) {
    const g = team.wins + team.losses;
    if (g > maxTeamGames) maxTeamGames = g;
  }

  const lgWoba = computeLeagueHitterWoba(teams);
  const lgEra = computeLeaguePitcherEra(teams);
  const {playoffTeamIds, divisionLeaderIds} = computePlayoffSets(teams);
  return {
    lgWoba,
    lgEra,
    maxTeamGames: Math.max(1, maxTeamGames),
    playoffTeamIds,
    divisionLeaderIds,
  };
}

export function computeHitterWar(
  p: Player,
  base: LeagueBaseline,
  parkRunFactor?: number,
): number {
  return computeHitterStats(p.batting, {
    defenseRating: p.defense,
    position: p.position,
    lgWoba: base.lgWoba,
    parkRunFactor,
  }).war;
}

export function computePitcherWar(
  p: Player,
  base: LeagueBaseline,
  parkRunFactor?: number,
): number {
  return computePitcherStats(p.pitching, {
    role: p.role,
    lgEra: base.lgEra,
    parkRunFactor,
  }).war;
}

// ============================================================================
// CANDIDATE POOL & 6-PHILOSOPHY RANKING + REASON GENERATOR
// ============================================================================

interface HitterMetricPack {
  player: Player;
  team: Team;
  war: number;
  avg: number;
  obp: number;
  ops: number;
  hr: number;
  rbi: number;
  r: number;
  h: number;
  g: number;
  sb: number;
  pa: number;
  teamWinPct: number;
  isPlayoffTeam: boolean;
  isDivLeader: boolean;
  qualified: boolean;
}

interface PitcherMetricPack {
  player: Player;
  team: Team;
  war: number;
  era: number;
  whip: number;
  so: number;
  w: number;
  l: number;
  sv: number;
  ip: number;
  qs: number;
  gs: number;
  g: number;
  teamWinPct: number;
  isPlayoffTeam: boolean;
  isDivLeader: boolean;
  qualifiedStarter: boolean;
  qualifiedEfficiency: boolean;
}

function buildHitterPool(
  teams: Record<string, Team>,
  base: LeagueBaseline,
): HitterMetricPack[] {
  const minQualPa = Math.max(12, Math.floor(base.maxTeamGames * 2.4));
  const pool: HitterMetricPack[] = [];

  for (const team of Object.values(teams)) {
    const teamG = team.wins + team.losses;
    const teamWinPct = teamG > 0 ? team.wins / teamG : 0.5;
    const isPlayoffTeam = base.playoffTeamIds.has(team.id);
    const isDivLeader = base.divisionLeaderIds.has(team.id);

    for (const player of team.roster) {
      if (isPitcherPlayer(player)) continue;
      const pa = getBattingPa(player);
      if (pa <= 0) continue;
      const b = player.batting;
      pool.push({
        player,
        team,
        war: computeHitterWar(
          player,
          base,
          getPlayerParkRunFactor(player, teams),
        ),
        avg: b.ab > 0 ? b.h / b.ab : 0,
        obp: calcObp(player),
        ops: calcOps(player),
        hr: b.hr,
        rbi: b.rbi,
        r: b.r,
        h: b.h,
        g: b.g,
        sb: b.sb,
        pa,
        teamWinPct,
        isPlayoffTeam,
        isDivLeader,
        qualified: pa >= minQualPa && b.ab >= Math.max(10, Math.floor(minQualPa * 0.78)),
      });
    }
  }
  return pool;
}

function buildPitcherPool(
  teams: Record<string, Team>,
  base: LeagueBaseline,
): PitcherMetricPack[] {
  const minStarterIp = Math.max(10, base.maxTeamGames * 0.8);
  const minEffIp = Math.max(8, base.maxTeamGames * 0.38);
  const pool: PitcherMetricPack[] = [];

  for (const team of Object.values(teams)) {
    const teamG = team.wins + team.losses;
    const teamWinPct = teamG > 0 ? team.wins / teamG : 0.5;
    const isPlayoffTeam = base.playoffTeamIds.has(team.id);
    const isDivLeader = base.divisionLeaderIds.has(team.id);

    for (const player of team.roster) {
      if (!isPitcherPlayer(player)) continue;
      if (player.pitching.outs <= 0) continue;
      const st = player.pitching;
      const ip = st.outs / 3;
      const isSp = player.role === 'SP' || st.gs >= 5;
      pool.push({
        player,
        team,
        war: computePitcherWar(
          player,
          base,
          getPlayerParkRunFactor(player, teams),
        ),
        era: calcEra(player),
        whip: calcWhip(player),
        so: st.so,
        w: st.w,
        l: st.l,
        sv: st.sv,
        ip,
        qs: getEffectiveQualityStarts(player),
        gs: st.gs,
        g: st.g,
        teamWinPct,
        isPlayoffTeam,
        isDivLeader,
        qualifiedStarter: ip >= minStarterIp,
        qualifiedEfficiency: isSp ? ip >= minStarterIp : ip >= minEffIp,
      });
    }
  }
  return pool;
}

function normStats(values: number[]): {mean: number; std: number} {
  if (values.length === 0) return {mean: 0, std: 1};
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) / values.length;
  return {mean, std: Math.max(0.0001, Math.sqrt(variance))};
}

function zScore(val: number, stats: {mean: number; std: number}): number {
  return (val - stats.mean) / stats.std;
}

function rankHittersForPhilosophy(
  pool: HitterMetricPack[],
  philosophy: VoterPhilosophy,
): HitterMetricPack[] {
  const qualPool = pool.filter((x) => x.qualified);
  const activePool = qualPool.length >= 12 ? qualPool : pool;

  const avgN = normStats(activePool.map((x) => x.avg));
  const obpN = normStats(activePool.map((x) => x.obp));
  const opsN = normStats(activePool.map((x) => x.ops));
  const hrN = normStats(activePool.map((x) => x.hr));
  const rbiN = normStats(activePool.map((x) => x.rbi));
  const rN = normStats(activePool.map((x) => x.r));
  const hN = normStats(activePool.map((x) => x.h));
  const gN = normStats(activePool.map((x) => x.g));
  const warN = normStats(activePool.map((x) => x.war));

  const scoreHitter = (x: HitterMetricPack): number => {
    const qualPenalty = x.qualified ? 0 : -4.5;
    switch (philosophy) {
      case 'Analytics Purist':
        // Strictly highest WAR (overall value)
        return x.war * 100 + x.ops * 0.1;

      case 'Old-School Traditionalist':
        // Batting Average (AVG) + Home Runs (HR) + RBI
        return (
          zScore(x.avg, avgN) * 1.15 +
          zScore(x.hr, hrN) * 1.15 +
          zScore(x.rbi, rbiN) * 1.15 +
          qualPenalty
        );

      case 'Slugger / Power Hawk':
        // OPS (OBP + SLG) + Home Runs (HR)
        return (
          zScore(x.ops, opsN) * 1.45 +
          zScore(x.hr, hrN) * 1.35 +
          qualPenalty
        );

      case 'Team Winner': {
        // Heavily weights playoff-bound / high-win% teams + strong offensive production
        const playoffBonus = x.isPlayoffTeam ? 2.6 : -2.2;
        const divBonus = x.isDivLeader ? 0.55 : 0;
        const winPctScore = (x.teamWinPct - 0.5) * 9.5;
        const prodScore =
          zScore(x.war, warN) * 0.7 +
          zScore(x.ops, opsN) * 0.55 +
          zScore(x.rbi, rbiN) * 0.35;
        return playoffBonus + divBonus + winPctScore + prodScore + qualPenalty;
      }

      case 'Run Prevention & Efficiency':
        // OBP + Runs Scored (R)
        return (
          zScore(x.obp, obpN) * 1.4 +
          zScore(x.r, rN) * 1.25 +
          qualPenalty
        );

      case 'Workhorse & Durability':
        // Games Played (G) + Hits (H)
        return (
          zScore(x.g, gN) * 1.1 +
          zScore(x.h, hN) * 1.55 +
          (x.qualified ? 0.3 : -1.5)
        );
    }
  };

  return [...pool].sort((a, b) => scoreHitter(b) - scoreHitter(a));
}

function rankPitchersForPhilosophy(
  pool: PitcherMetricPack[],
  philosophy: VoterPhilosophy,
): PitcherMetricPack[] {
  const effPool = pool.filter((x) => x.qualifiedEfficiency);
  const activeEffPool = effPool.length >= 12 ? effPool : pool;

  const eraN = normStats(activeEffPool.map((x) => x.era));
  const whipN = normStats(activeEffPool.map((x) => x.whip));
  const ipN = normStats(pool.map((x) => x.ip));
  const qsN = normStats(pool.map((x) => x.qs));
  const warN = normStats(pool.map((x) => x.war));

  const scorePitcher = (x: PitcherMetricPack): number => {
    switch (philosophy) {
      case 'Analytics Purist':
        // Strictly highest WAR (overall value)
        return x.war * 100 + x.so * 0.001;

      case 'Old-School Traditionalist': {
        // Wins (W) + Saves (SV)
        // Scale W (top ~18-22) and SV (top ~38-45) so elite 20-game winners and 40-save closers both compete naturally
        const wScore = x.w * 2.15;
        const svScore = x.sv * 0.98;
        const eraTie = Math.max(0, 5.0 - x.era) * 0.35;
        return wScore + svScore + eraTie;
      }

      case 'Slugger / Power Hawk':
        // Strikeouts (K / SO)
        return x.so * 100 + (x.so / Math.max(1, x.ip)) * 0.5;

      case 'Team Winner': {
        // Heavily weights playoff-bound / high-win% teams + strong pitching production
        const playoffBonus = x.isPlayoffTeam ? 2.7 : -2.3;
        const divBonus = x.isDivLeader ? 0.55 : 0;
        const winPctScore = (x.teamWinPct - 0.5) * 9.5;
        const qualBonus = x.qualifiedEfficiency ? 0.6 : -2.5;
        const prodScore =
          zScore(x.war, warN) * 0.75 +
          -zScore(x.era, eraN) * 0.45 +
          x.w * 0.06 +
          x.sv * 0.03;
        return playoffBonus + divBonus + winPctScore + prodScore + qualBonus;
      }

      case 'Run Prevention & Efficiency': {
        // Lowest ERA + Lowest WHIP among qualified pitchers (starters preferred slightly over low-IP setup arms)
        if (!x.qualifiedEfficiency) {
          return -50 - x.era - x.whip * 4;
        }
        const spVolumeEdge = x.qualifiedStarter ? 0.55 : 0;
        return (
          -zScore(x.era, eraN) * 1.45 +
          -zScore(x.whip, whipN) * 1.35 +
          spVolumeEdge
        );
      }

      case 'Workhorse & Durability':
        // Innings Pitched (IP) + Quality Starts (QS)
        return (
          zScore(x.ip, ipN) * 1.35 +
          zScore(x.qs, qsN) * 1.45 +
          (x.gs > 0 ? 0.5 : -4.0)
        );
    }
  };

  return [...pool].sort((a, b) => scorePitcher(b) - scorePitcher(a));
}

function buildHitterReason(
  philosophy: VoterPhilosophy,
  rank: number,
  h: HitterMetricPack,
): string {
  const rankTag = `#${rank}`;
  const avgStr = fmtAvg(h.player.batting.h, h.player.batting.ab);
  const obpStr = fmtRate(h.obp);
  const opsStr = fmtRate(h.ops);

  switch (philosophy) {
    case 'Analytics Purist':
      return `${rank === 1 ? 'League-best' : `${rankTag}-ranked`} ${h.war.toFixed(1)} WAR anchored this Analytics Purist ballot (${opsStr} OPS).`;
    case 'Old-School Traditionalist':
      return `Old-School Triple Crown blend: ${avgStr} AVG, ${h.hr} HR, ${h.rbi} RBI earned ${rankTag} spot.`;
    case 'Slugger / Power Hawk':
      return `Power Hawk slugging surge: ${opsStr} OPS paired with ${h.hr} HR secured ${rankTag} vote.`;
    case 'Team Winner':
      return `${h.isPlayoffTeam ? 'Playoff contender' : 'Winning-club'} anchor for ${h.team.wins}-${h.team.losses} ${h.team.code} with ${opsStr} OPS & ${h.rbi} RBI.`;
    case 'Run Prevention & Efficiency':
      return `Elite efficiency & run creation: ${obpStr} OBP and ${h.r} Runs Scored earned ${rankTag} pick.`;
    case 'Workhorse & Durability':
      return `Everyday durability standout: ${h.g} G and ${h.h} Hits drove this ${rankTag} Workhorse vote.`;
  }
}

function buildPitcherReason(
  philosophy: VoterPhilosophy,
  rank: number,
  p: PitcherMetricPack,
): string {
  const rankTag = `#${rank}`;
  const eraStr = p.era.toFixed(2);
  const whipStr = p.whip.toFixed(2);
  const ipStr = fmtIp(p.player.pitching.outs);

  switch (philosophy) {
    case 'Analytics Purist':
      return `${rank === 1 ? 'Pitching-best' : `${rankTag}-ranked`} ${p.war.toFixed(1)} WAR drove this Analytics Purist vote (${eraStr} ERA, ${p.so} K).`;
    case 'Old-School Traditionalist':
      return p.sv >= 10
        ? `Classic bullpen stopper with ${p.sv} SV & ${p.w} W earned ${rankTag} Old-School vote.`
        : `Traditional win-total anchor (${p.w}-${p.l}, ${eraStr} ERA) locked in ${rankTag} spot.`;
    case 'Slugger / Power Hawk':
      return `Dominated the Power Hawk strikeout ledger with ${p.so} K in ${ipStr} IP (${rankTag} pick).`;
    case 'Team Winner':
      return `Staff catalyst for ${p.team.wins}-${p.team.losses} ${p.team.code} (${p.isPlayoffTeam ? 'playoff spot' : 'contender'}) posting ${eraStr} ERA.`;
    case 'Run Prevention & Efficiency':
      return `Stingy Run Prevention gem: ${eraStr} ERA & ${whipStr} WHIP across ${ipStr} IP (${rankTag} vote).`;
    case 'Workhorse & Durability':
      return `Ironman workhorse: ${ipStr} IP & ${p.qs} Quality Starts powered this ${rankTag} ballot slot.`;
  }
}

function formatHitterCompactLine(h: HitterMetricPack): string {
  const avgStr = fmtAvg(h.player.batting.h, h.player.batting.ab);
  return `${h.war.toFixed(1)} WAR · ${avgStr} AVG · ${h.hr} HR · ${h.rbi} RBI · ${fmtRate(h.ops)} OPS`;
}

function formatPitcherCompactLine(p: PitcherMetricPack): string {
  const ipStr = fmtIp(p.player.pitching.outs);
  if (p.player.role === 'CL' || p.sv >= 10) {
    return `${p.war.toFixed(1)} WAR · ${p.era.toFixed(2)} ERA · ${p.sv} SV · ${p.so} K · ${p.whip.toFixed(2)} WHIP`;
  }
  return `${p.war.toFixed(1)} WAR · ${p.w}-${p.l} · ${p.era.toFixed(2)} ERA · ${p.so} K · ${ipStr} IP · ${p.qs} QS`;
}

// ============================================================================
// BALLOT EVALUATION & 10-7-5-3-1 TABULATION
// ============================================================================

export function computeLiveAwardBallotResult(
  state: SeasonState,
  awardType: 'HITTER' | 'PITCHER',
  isFinal = false,
): MVPAwardBallotResult {
  hydrateSeasonMVPVoterPanel(state);
  const voters = state.mvpVoterPanel!.voters;
  const base = computeLeagueBaseline(state.teams);

  const standingsMap = new Map<string, MVPCandidateStanding>();
  const ballots: VoterBallot[] = [];

  if (awardType === 'HITTER') {
    const pool = buildHitterPool(state.teams, base);
    const rankedByPhilosophy = new Map<VoterPhilosophy, HitterMetricPack[]>();
    for (const phil of VOTER_PHILOSOPHIES) {
      rankedByPhilosophy.set(phil, rankHittersForPhilosophy(pool, phil));
    }

    const ensureStanding = (h: HitterMetricPack): MVPCandidateStanding => {
      let row = standingsMap.get(h.player.id);
      if (!row) {
        row = {
          playerId: h.player.id,
          playerName: h.player.name,
          position: h.player.position,
          role: h.player.role,
          teamId: h.team.id,
          teamCode: h.team.code,
          teamName: `${h.team.city} ${h.team.mascot}`,
          teamColor: h.team.badgeBg ?? h.team.primaryColor,
          teamWins: h.team.wins,
          teamLosses: h.team.losses,
          teamWinPct: h.teamWinPct,
          isPlayoffTeam: h.isPlayoffTeam,
          war: h.war,
          totalPoints: 0,
          firstPlaceVotes: 0,
          placeCounts: [0, 0, 0, 0, 0],
          statLine: formatHitterCompactLine(h),
          g: h.g,
          avg: fmtAvg(h.player.batting.h, h.player.batting.ab),
          obp: fmtRate(h.obp),
          ops: fmtRate(h.ops),
          hr: h.hr,
          rbi: h.rbi,
          r: h.r,
          h: h.h,
          sb: h.sb,
          gs: 0,
          w: 0,
          l: 0,
          sv: 0,
          ip: '0.0',
          era: '0.00',
          whip: '0.00',
          so: 0,
          qs: 0,
        };
        standingsMap.set(h.player.id, row);
      }
      return row;
    };

    for (const voter of voters) {
      const top5 = (rankedByPhilosophy.get(voter.philosophy) ?? []).slice(0, 5);
      const entries: MVPBallotEntry[] = top5.map((h, idx) => {
        const rank = (idx + 1) as 1 | 2 | 3 | 4 | 5;
        const points = BALLOT_POINTS[idx];
        const standing = ensureStanding(h);
        standing.totalPoints += points;
        standing.placeCounts[idx] += 1;
        if (idx === 0) standing.firstPlaceVotes += 1;

        return {
          rank,
          points,
          playerId: h.player.id,
          playerName: h.player.name,
          position: h.player.position,
          teamId: h.team.id,
          teamCode: h.team.code,
          teamColor: h.team.badgeBg ?? h.team.primaryColor,
          statSummary: formatHitterCompactLine(h),
          reason: buildHitterReason(voter.philosophy, rank, h),
        };
      });

      ballots.push({
        voterId: voter.id,
        voterName: voter.name,
        voterAge: voter.age,
        yearsOnPanel: voter.yearsOnPanel,
        philosophy: voter.philosophy,
        entries,
      });
    }
  } else {
    const pool = buildPitcherPool(state.teams, base);
    const rankedByPhilosophy = new Map<VoterPhilosophy, PitcherMetricPack[]>();
    for (const phil of VOTER_PHILOSOPHIES) {
      rankedByPhilosophy.set(phil, rankPitchersForPhilosophy(pool, phil));
    }

    const ensureStanding = (p: PitcherMetricPack): MVPCandidateStanding => {
      let row = standingsMap.get(p.player.id);
      if (!row) {
        row = {
          playerId: p.player.id,
          playerName: p.player.name,
          position: p.player.position,
          role: p.player.role,
          teamId: p.team.id,
          teamCode: p.team.code,
          teamName: `${p.team.city} ${p.team.mascot}`,
          teamColor: p.team.badgeBg ?? p.team.primaryColor,
          teamWins: p.team.wins,
          teamLosses: p.team.losses,
          teamWinPct: p.teamWinPct,
          isPlayoffTeam: p.isPlayoffTeam,
          war: p.war,
          totalPoints: 0,
          firstPlaceVotes: 0,
          placeCounts: [0, 0, 0, 0, 0],
          statLine: formatPitcherCompactLine(p),
          g: p.g,
          avg: '.000',
          obp: '.000',
          ops: '.000',
          hr: 0,
          rbi: 0,
          r: 0,
          h: 0,
          sb: 0,
          gs: p.gs,
          w: p.w,
          l: p.l,
          sv: p.sv,
          ip: fmtIp(p.player.pitching.outs),
          era: p.era.toFixed(2),
          whip: p.whip.toFixed(2),
          so: p.so,
          qs: p.qs,
        };
        standingsMap.set(p.player.id, row);
      }
      return row;
    };

    for (const voter of voters) {
      const top5 = (rankedByPhilosophy.get(voter.philosophy) ?? []).slice(0, 5);
      const entries: MVPBallotEntry[] = top5.map((p, idx) => {
        const rank = (idx + 1) as 1 | 2 | 3 | 4 | 5;
        const points = BALLOT_POINTS[idx];
        const standing = ensureStanding(p);
        standing.totalPoints += points;
        standing.placeCounts[idx] += 1;
        if (idx === 0) standing.firstPlaceVotes += 1;

        return {
          rank,
          points,
          playerId: p.player.id,
          playerName: p.player.name,
          position: p.player.position,
          teamId: p.team.id,
          teamCode: p.team.code,
          teamColor: p.team.badgeBg ?? p.team.primaryColor,
          statSummary: formatPitcherCompactLine(p),
          reason: buildPitcherReason(voter.philosophy, rank, p),
        };
      });

      ballots.push({
        voterId: voter.id,
        voterName: voter.name,
        voterAge: voter.age,
        yearsOnPanel: voter.yearsOnPanel,
        philosophy: voter.philosophy,
        entries,
      });
    }
  }

  const standings = Array.from(standingsMap.values()).sort(
    (a, b) =>
      b.totalPoints - a.totalPoints ||
      b.firstPlaceVotes - a.firstPlaceVotes ||
      b.war - a.war,
  );

  const winner = standings[0];
  return {
    awardType,
    year: state.year,
    isFinal,
    winnerId: winner?.playerId ?? '',
    winnerName: winner?.playerName ?? 'TBD',
    winnerTeamId: winner?.teamId ?? '',
    winnerTeamCode: winner?.teamCode ?? 'PLB',
    winnerTeamColor: winner?.teamColor ?? '#10B981',
    winnerPoints: winner?.totalPoints ?? 0,
    winnerFirstPlaceVotes: winner?.firstPlaceVotes ?? 0,
    isUnanimous: Boolean(
      winner &&
        winner.firstPlaceVotes === voters.length &&
        winner.totalPoints === voters.length * 10,
    ),
    standings,
    ballots,
  };
}

/**
 * Locks in the official 10-voter end-of-season Hitter MVP & Pitcher MVP ballots
 * for `state.year` immediately after Regular Season completion (Game 162).
 */
export function finalizeSeasonMVPBallots(
  state: SeasonState,
  silent = false,
): SeasonMVPBallotResult {
  hydrateSeasonMVPVoterPanel(state);
  const panel = state.mvpVoterPanel!;
  if (panel.finalBallotsByYear[state.year]) {
    return panel.finalBallotsByYear[state.year];
  }

  const hitterMvp = computeLiveAwardBallotResult(state, 'HITTER', true);
  const pitcherMvp = computeLiveAwardBallotResult(state, 'PITCHER', true);
  const activeDay =
    state.calendarDays[state.currentDayIndex] ??
    state.calendarDays[state.calendarDays.length - 1];

  const result: SeasonMVPBallotResult = {
    year: state.year,
    finalizedOnDate: activeDay?.dateStr ?? `${state.year}-09-30`,
    hitterMvp,
    pitcherMvp,
  };

  panel.finalBallotsByYear[state.year] = result;

  if (!silent && state.pulse) {
    const hUnan = hitterMvp.isUnanimous ? ' (UNANIMOUS 100 PTS!)' : ` (${hitterMvp.winnerPoints} pts)`;
    const pUnan = pitcherMvp.isUnanimous ? ' (UNANIMOUS 100 PTS!)' : ` (${pitcherMvp.winnerPoints} pts)`;
    applyPulseDelta(state, {
      category: 'MVP',
      dateStr: result.finalizedOnDate,
      summary: `${state.year} Official MVP Panel Results: Hitter MVP — ${hitterMvp.winnerName} (${hitterMvp.winnerTeamCode})${hUnan} · Pitcher MVP — ${pitcherMvp.winnerName} (${pitcherMvp.winnerTeamCode})${pUnan}. Inspect all 10 ballots in League → MVP Race & Voter Panel.`,
    });
  }

  return result;
}

/**
 * Returns the active Season's finalized official ballots (if already locked after Game 162)
 * OR live mid-season straw-poll projections (post-All-Star through Regular Season Finale).
 */
export function getSeasonMVPBallotDisplay(
  state: SeasonState,
  inspectYear?: number,
): SeasonMVPBallotResult {
  hydrateSeasonMVPVoterPanel(state);
  const panel = state.mvpVoterPanel!;
  const targetYear = inspectYear ?? state.year;

  if (panel.finalBallotsByYear[targetYear]) {
    return panel.finalBallotsByYear[targetYear];
  }

  const activeDay =
    state.calendarDays[state.currentDayIndex] ??
    state.calendarDays[state.calendarDays.length - 1];
  return {
    year: state.year,
    finalizedOnDate: activeDay?.dateStr ?? `${state.year}-06-29`,
    hitterMvp: computeLiveAwardBallotResult(state, 'HITTER', false),
    pitcherMvp: computeLiveAwardBallotResult(state, 'PITCHER', false),
  };
}

export function getPhilosophyCounts(
  voters: MVPVoter[],
): Array<{philosophy: VoterPhilosophy; count: number}> {
  const counts = new Map<VoterPhilosophy, number>();
  for (const phil of VOTER_PHILOSOPHIES) counts.set(phil, 0);
  for (const v of voters) {
    counts.set(v.philosophy, (counts.get(v.philosophy) ?? 0) + 1);
  }
  return VOTER_PHILOSOPHIES.map((philosophy) => ({
    philosophy,
    count: counts.get(philosophy) ?? 0,
  }));
}
