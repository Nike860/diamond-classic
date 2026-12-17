import type {
  BoxScore,
  BoxScoreBatterLine,
  BoxScorePitcherLine,
  LiveBatterLine,
  LiveGameState,
  LivePitcherLine,
  PlayByPlayEntry,
  Player,
  PlayerOfTheGameSummary,
  Position,
  ScheduledGame,
  Team,
} from '../baseballTypes';

// ============================================================================
// PLAYER OF THE GAME (POTG) SELECTION & FORMATTING ENGINE
// ============================================================================
// Evaluates every batter and pitcher from BOTH clubs on a unified single-game
// impact scale. Winning-team performances receive a balanced +18% boost so
// close calls favor the winner, while extraordinary losing-team games (e.g.,
// 3-HR outbursts or 8.0 IP 12-K 1-ER gems) can still legitimately win POTG.
// ============================================================================

const WINNING_TEAM_MULTIPLIER = 1.18;

function safeInt(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return Math.max(0, Math.round(v));
}

function formatOutsAsIp(outs: number): string {
  const safeOuts = safeInt(outs);
  return `${Math.floor(safeOuts / 3)}.${safeOuts % 3}`;
}

function shortLastName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length < 2) return fullName.trim();
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}

function resolveTeamCode(
  teamId: string,
  teams?: Record<string, Team>,
  fallbackCode?: string,
): string {
  if (fallbackCode) return fallbackCode;
  if (teams?.[teamId]?.code) return teams[teamId].code;
  if (teamId === 'as_east' || teamId === 'as_nl') return 'EAST';
  if (teamId === 'as_west' || teamId === 'as_al') return 'WEST';
  return teamId.slice(0, 3).toUpperCase();
}

function roleToPitcherPosition(role: string): Position {
  if (role === 'CL') return 'CL';
  if (role === 'RP') return 'RP';
  return 'SP';
}

export function formatPotgBatterLine(b: {
  h: number;
  ab: number;
  doubles?: number;
  triples?: number;
  hr?: number;
  rbi?: number;
  r?: number;
  bb?: number;
  sb?: number;
}): string {
  const h = safeInt(b.h);
  const ab = safeInt(b.ab);
  const doubles = safeInt(b.doubles);
  const triples = safeInt(b.triples);
  const hr = safeInt(b.hr);
  const rbi = safeInt(b.rbi);
  const r = safeInt(b.r);
  const bb = safeInt(b.bb);
  const sb = safeInt(b.sb);

  const parts: string[] = [`${h}-${ab}`];
  if (hr > 0) parts.push(hr === 1 ? 'HR' : `${hr} HR`);
  if (triples > 0) parts.push(triples === 1 ? '3B' : `${triples} 3B`);
  if (doubles > 0) parts.push(doubles === 1 ? '2B' : `${doubles} 2B`);
  if (rbi > 0) parts.push(`${rbi} RBI`);
  if (r > 0) parts.push(`${r} R`);
  if (bb > 0) parts.push(`${bb} BB`);
  if (sb > 0) parts.push(`${sb} SB`);
  return parts.join(', ');
}

export function formatPotgPitcherLine(
  p: {
    outs: number;
    h: number;
    r?: number;
    er: number;
    bb?: number;
    so: number;
    decision?: 'W' | 'L' | 'SV' | '';
  },
  flags?: {isCompleteGame?: boolean; isShutout?: boolean},
): string {
  const outs = safeInt(p.outs);
  const h = safeInt(p.h);
  const er = safeInt(p.er);
  const bb = safeInt(p.bb);
  const so = safeInt(p.so);

  const parts: string[] = [
    `${formatOutsAsIp(outs)} IP`,
    `${h} H`,
    `${er} ER`,
  ];
  if (bb === 0 && outs >= 18) {
    parts.push('0 BB');
  } else if (bb > 0 && outs < 18) {
    parts.push(`${bb} BB`);
  }
  parts.push(`${so} K`);

  if (flags?.isCompleteGame && flags?.isShutout) {
    parts.push('CG SHO');
  } else if (flags?.isCompleteGame) {
    parts.push('CG');
  }
  if (p.decision === 'W' || p.decision === 'SV') {
    parts.push(p.decision);
  }
  return parts.join(', ');
}

interface ClutchContext {
  walkOffBatterId: string | null;
  walkOffBatterShortName: string | null;
  lateGoAheadBatterIds: Set<string>;
  lateGoAheadShortNames: Set<string>;
}

function extractClutchContext(
  scoringPlays: string[] | undefined,
  playLog: PlayByPlayEntry[] | undefined,
  awayWon: boolean,
  homeWon: boolean,
): ClutchContext {
  let walkOffBatterId: string | null = null;
  let walkOffBatterShortName: string | null = null;
  const lateGoAheadBatterIds = new Set<string>();
  const lateGoAheadShortNames = new Set<string>();

  if (Array.isArray(playLog) && playLog.length > 0) {
    for (const entry of playLog) {
      const ctx = entry.bigMomentContext;
      if (!ctx) continue;

      if (entry.isWalkOff && ctx.batterId) {
        walkOffBatterId = ctx.batterId;
      }

      if (entry.inning >= 7 && entry.runsScored > 0 && ctx.batterId) {
        const awayTookLead =
          ctx.preIsTop &&
          ctx.preAwayRuns <= ctx.preHomeRuns &&
          entry.awayScoreAfter > entry.homeScoreAfter;
        const homeTookLead =
          !ctx.preIsTop &&
          ctx.preHomeRuns <= ctx.preAwayRuns &&
          entry.homeScoreAfter > entry.awayScoreAfter;
        if ((awayTookLead && awayWon) || (homeTookLead && homeWon)) {
          lateGoAheadBatterIds.add(ctx.batterId);
        }
      }
    }
  }

  if (Array.isArray(scoringPlays) && scoringPlays.length > 0) {
    for (const play of scoringPlays) {
      if (play.startsWith('WALK-OFF!')) {
        // e.g. "WALK-OFF! B9: J. Soto Solo HR (415 ft) (ATL 3, BOS 4)"
        const match = play.match(/:\s*([A-Z]\.\s*[^(\d]+?)(?:\s+(?:Solo|Grand|RBI|\d+-|bases-loaded|sac|walks|blasts))/i);
        if (match?.[1]) {
          walkOffBatterShortName = match[1].trim();
        }
      }
      const lateMatch = play.match(/^(?:WALK-OFF!\s*)?([TB])(\d+):\s*([A-Z]\.\s*[^(\d]+?)\s+/);
      if (lateMatch) {
        const innNum = Number(lateMatch[2]);
        const half = lateMatch[1];
        const batterShort = lateMatch[3]?.trim();
        if (
          innNum >= 7 &&
          batterShort &&
          ((half === 'T' && awayWon) || (half === 'B' && homeWon))
        ) {
          lateGoAheadShortNames.add(batterShort);
        }
      }
    }
  }

  return {
    walkOffBatterId,
    walkOffBatterShortName,
    lateGoAheadBatterIds,
    lateGoAheadShortNames,
  };
}

interface PotgCandidate {
  summary: PlayerOfTheGameSummary;
  tieBreakerRaw: number;
  onWinningTeam: boolean;
}

function evaluateBatterCandidate(
  b: {
    playerId: string;
    name: string;
    position: Position;
    teamCode?: string;
    pa?: number;
    ab: number;
    r: number;
    h: number;
    doubles?: number;
    triples?: number;
    hr: number;
    rbi: number;
    bb: number;
    so: number;
    sb: number;
    cs?: number;
  },
  meta: {
    teamId: string;
    teamCode: string;
    isWinningTeam: boolean;
    margin: number;
    maxWinningTeamRbi: number;
    clutch: ClutchContext;
  },
): PotgCandidate | null {
  const ab = safeInt(b.ab);
  const bb = safeInt(b.bb);
  const pa = Math.max(safeInt(b.pa), ab + bb);
  const r = safeInt(b.r);
  const sb = safeInt(b.sb);
  if (pa <= 0 && r <= 0 && sb <= 0) return null;

  const h = safeInt(b.h);
  const doubles = safeInt(b.doubles);
  const triples = safeInt(b.triples);
  const hr = safeInt(b.hr);
  const rbi = safeInt(b.rbi);
  const so = safeInt(b.so);
  const cs = safeInt(b.cs);

  // Exact Total Bases: 1B=1, 2B=2, 3B=3, HR=4 (gracefully falls back if 2B/3B missing)
  const singles = Math.max(0, h - doubles - triples - hr);
  const totalBases = singles + doubles * 2 + triples * 3 + hr * 4;
  const outsMade = Math.max(0, ab - h);

  let rawScore =
    totalBases * 2.4 +
    h * 1.5 +
    hr * 2.2 +
    rbi * 2.8 +
    r * 1.6 +
    bb * 1.4 +
    sb * 1.6 -
    cs * 0.9 -
    outsMade * 0.85 -
    so * 0.35;

  const shortN = shortLastName(b.name);
  const isWalkOffHero =
    meta.isWinningTeam &&
    (meta.clutch.walkOffBatterId === b.playerId ||
      (meta.clutch.walkOffBatterShortName !== null &&
        meta.clutch.walkOffBatterShortName === shortN));

  const isLateGoAhead =
    meta.isWinningTeam &&
    (meta.clutch.lateGoAheadBatterIds.has(b.playerId) ||
      (meta.margin <= 2 &&
        rbi > 0 &&
        meta.clutch.lateGoAheadShortNames.has(shortN)));

  const isCloseGameRbiLeader =
    meta.isWinningTeam &&
    meta.margin <= 2 &&
    rbi >= 2 &&
    rbi === meta.maxWinningTeamRbi;

  let clutchTag: string | undefined;
  if (isWalkOffHero) {
    rawScore += 9.0;
    clutchTag = 'WALK-OFF';
  } else if (isLateGoAhead) {
    rawScore += 4.5;
    clutchTag = hr >= 2 ? 'MULTI-HR' : 'CLUTCH';
  } else if (isCloseGameRbiLeader) {
    rawScore += 3.0;
    clutchTag = hr >= 2 ? 'MULTI-HR' : 'CLUTCH';
  } else if (hr >= 2) {
    clutchTag = 'MULTI-HR';
  } else if (h >= 4) {
    clutchTag = '4-HIT GAME';
  }

  const finalScore =
    meta.isWinningTeam && rawScore > 0
      ? rawScore * WINNING_TEAM_MULTIPLIER
      : rawScore;

  return {
    summary: {
      playerId: b.playerId,
      playerName: b.name,
      teamId: meta.teamId,
      teamCode: b.teamCode || meta.teamCode,
      position: b.position,
      isPitcher: false,
      statLine: formatPotgBatterLine(b),
      clutchTag,
      score: Math.round(finalScore * 10) / 10,
    },
    tieBreakerRaw: rawScore,
    onWinningTeam: meta.isWinningTeam,
  };
}

function evaluatePitcherCandidate(
  p: {
    playerId: string;
    name: string;
    role: string;
    teamCode?: string;
    outs: number;
    h: number;
    r: number;
    er: number;
    bb: number;
    so: number;
    hr?: number;
    decision: 'W' | 'L' | 'SV' | '';
    blownSave?: boolean;
  },
  meta: {
    teamId: string;
    teamCode: string;
    isWinningTeam: boolean;
    isStarter: boolean;
    teamPitcherCount: number;
    margin: number;
    gameInnings: number;
  },
): PotgCandidate | null {
  const outs = safeInt(p.outs);
  const h = safeInt(p.h);
  const r = safeInt(p.r);
  const er = safeInt(p.er);
  const bb = safeInt(p.bb);
  const so = safeInt(p.so);
  const hr = safeInt(p.hr);

  if (outs <= 0 && h === 0 && bb === 0 && er === 0) return null;

  const ip = outs / 3;
  const isCompleteGame =
    meta.isStarter &&
    meta.teamPitcherCount === 1 &&
    outs >= Math.max(24, (meta.gameInnings - 1) * 3);
  const isCgShutout = isCompleteGame && r === 0 && er === 0;
  const isShutoutOuting = er === 0 && ip >= 6.0;

  let rawScore =
    ip * 3.2 +
    Math.max(0, ip - 5.0) * 1.3 +
    so * 1.75 -
    er * 4.5 -
    Math.max(0, er - 2) * 1.8 -
    Math.max(0, r - er) * 0.6 -
    h * 0.9 -
    bb * 1.1 -
    hr * 1.0;

  // Scoreless / low-run gem scaling
  if (isCgShutout) {
    rawScore += 11.0;
  } else if (er === 0 && ip >= 8.0) {
    rawScore += 9.0;
  } else if (isShutoutOuting) {
    rawScore += 6.0;
  } else if (er === 0 && ip >= 3.0) {
    rawScore += 2.5;
  } else if (er === 0 && ip >= 1.0) {
    rawScore += 1.0;
  } else if (er === 1 && ip >= 7.0) {
    rawScore += 2.0;
  }

  // WHIP control bonus for sustained dominance
  if (ip >= 5.0) {
    const whip = (h + bb) / ip;
    if (whip <= 0.75) rawScore += 3.5;
    else if (whip <= 1.0) rawScore += 1.8;
  }

  // Decision bonuses (W and high-leverage SV)
  if (p.decision === 'W') {
    rawScore += 4.5;
  } else if (p.decision === 'SV') {
    rawScore +=
      3.5 +
      (ip >= 1.6 ? 2.5 : 0) +
      (meta.margin === 1 ? 1.8 : 0) +
      (so >= 2 ? 1.2 : 0);
  }
  if (p.blownSave) {
    rawScore -= 5.0;
  }

  let clutchTag: string | undefined;
  if (isCgShutout) {
    clutchTag = 'CG SHUTOUT';
  } else if (so >= 10 && er <= 2) {
    clutchTag = '10+ K GEM';
  } else if (isShutoutOuting) {
    clutchTag = 'SHUTOUT';
  } else if (ip >= 7.0 && er <= 1) {
    clutchTag = 'GEM';
  } else if (p.decision === 'SV' && (meta.margin <= 1 || outs >= 5)) {
    clutchTag = 'CLUTCH SAVE';
  }

  const finalScore =
    meta.isWinningTeam && rawScore > 0
      ? rawScore * WINNING_TEAM_MULTIPLIER
      : rawScore;

  return {
    summary: {
      playerId: p.playerId,
      playerName: p.name,
      teamId: meta.teamId,
      teamCode: p.teamCode || meta.teamCode,
      position: roleToPitcherPosition(p.role),
      isPitcher: true,
      statLine: formatPotgPitcherLine(p, {
        isCompleteGame,
        isShutout: r === 0 && er === 0,
      }),
      clutchTag,
      score: Math.round(finalScore * 10) / 10,
    },
    tieBreakerRaw: rawScore,
    onWinningTeam: meta.isWinningTeam,
  };
}

function pickBestCandidate(
  candidates: PotgCandidate[],
): PlayerOfTheGameSummary | null {
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (Math.abs(b.summary.score - a.summary.score) > 0.05) {
      return b.summary.score - a.summary.score;
    }
    if (a.onWinningTeam !== b.onWinningTeam) {
      return a.onWinningTeam ? -1 : 1;
    }
    if (Math.abs(b.tieBreakerRaw - a.tieBreakerRaw) > 0.05) {
      return b.tieBreakerRaw - a.tieBreakerRaw;
    }
    return a.summary.playerId.localeCompare(b.summary.playerId);
  });
  return candidates[0].summary;
}

/**
 * Selects the Player of the Game directly from a BoxScore payload.
 */
export function selectPlayerOfTheGameFromBoxScore(params: {
  boxScore: BoxScore;
  awayTeamId: string;
  homeTeamId: string;
  awayTeamCode: string;
  homeTeamCode: string;
  awayScore?: number;
  homeScore?: number;
  innings?: number;
  playLog?: PlayByPlayEntry[];
}): PlayerOfTheGameSummary | null {
  const {boxScore, awayTeamId, homeTeamId, awayTeamCode, homeTeamCode} = params;
  const awayRuns = params.awayScore ?? boxScore.awayRuns;
  const homeRuns = params.homeScore ?? boxScore.homeRuns;
  const awayWon = awayRuns > homeRuns;
  const homeWon = homeRuns > awayRuns;
  const margin = Math.abs(homeRuns - awayRuns);
  const gameInnings = Math.max(
    9,
    params.innings ?? boxScore.awayInnings?.length ?? 9,
  );

  const clutch = extractClutchContext(
    boxScore.scoringPlays,
    params.playLog,
    awayWon,
    homeWon,
  );

  const winningBatters = homeWon
    ? (boxScore.homeBatting ?? [])
    : awayWon
      ? (boxScore.awayBatting ?? [])
      : [];
  const maxWinningTeamRbi = winningBatters.reduce(
    (m, b) => Math.max(m, safeInt(b.rbi)),
    0,
  );

  const candidates: PotgCandidate[] = [];

  const evalBatList = (
    list: BoxScoreBatterLine[] | undefined,
    teamId: string,
    teamCode: string,
    isWinningTeam: boolean,
  ) => {
    for (const b of list ?? []) {
      const c = evaluateBatterCandidate(b, {
        teamId,
        teamCode,
        isWinningTeam,
        margin,
        maxWinningTeamRbi,
        clutch,
      });
      if (c) candidates.push(c);
    }
  };

  const evalPitchList = (
    list: BoxScorePitcherLine[] | undefined,
    teamId: string,
    teamCode: string,
    isWinningTeam: boolean,
  ) => {
    const arr = list ?? [];
    arr.forEach((p, idx) => {
      const c = evaluatePitcherCandidate(p, {
        teamId,
        teamCode,
        isWinningTeam,
        isStarter: idx === 0,
        teamPitcherCount: arr.length,
        margin,
        gameInnings,
      });
      if (c) candidates.push(c);
    });
  };

  evalBatList(boxScore.awayBatting, awayTeamId, awayTeamCode, awayWon);
  evalBatList(boxScore.homeBatting, homeTeamId, homeTeamCode, homeWon);
  evalPitchList(boxScore.awayPitching, awayTeamId, awayTeamCode, awayWon);
  evalPitchList(boxScore.homePitching, homeTeamId, homeTeamCode, homeWon);

  return pickBestCandidate(candidates);
}

/**
 * Selects the Player of the Game from a completed LiveGameState (uses full live
 * play-by-play data for exact walk-off & late go-ahead clutch attribution).
 */
export function selectPlayerOfTheGameFromLiveGame(
  live: LiveGameState,
): PlayerOfTheGameSummary | null {
  const awayWon = live.awayRuns > live.homeRuns;
  const homeWon = live.homeRuns > live.awayRuns;
  const margin = Math.abs(live.homeRuns - live.awayRuns);
  const gameInnings = Math.max(9, live.awayInnings?.length ?? 9);

  const clutch = extractClutchContext(
    live.scoringPlays,
    live.playLog,
    awayWon,
    homeWon,
  );

  const dedupeLive = (
    active: LiveBatterLine[],
    exited?: LiveBatterLine[],
  ): LiveBatterLine[] => {
    const seen = new Set<string>();
    const out: LiveBatterLine[] = [];
    for (const l of [...active, ...(exited ?? [])]) {
      if (seen.has(l.playerId)) continue;
      seen.add(l.playerId);
      out.push(l);
    }
    return out;
  };

  const awayBat = dedupeLive(live.awayBatLines, live.awayExitedBatters);
  const homeBat = dedupeLive(live.homeBatLines, live.homeExitedBatters);
  const winningBatters = homeWon ? homeBat : awayWon ? awayBat : [];
  const maxWinningTeamRbi = winningBatters.reduce(
    (m, b) => Math.max(m, safeInt(b.rbi)),
    0,
  );

  const candidates: PotgCandidate[] = [];

  for (const b of awayBat) {
    const c = evaluateBatterCandidate(b, {
      teamId: live.awayTeam.id,
      teamCode: live.awayTeam.code,
      isWinningTeam: awayWon,
      margin,
      maxWinningTeamRbi,
      clutch,
    });
    if (c) candidates.push(c);
  }
  for (const b of homeBat) {
    const c = evaluateBatterCandidate(b, {
      teamId: live.homeTeam.id,
      teamCode: live.homeTeam.code,
      isWinningTeam: homeWon,
      margin,
      maxWinningTeamRbi,
      clutch,
    });
    if (c) candidates.push(c);
  }

  const evalLivePitch = (
    list: LivePitcherLine[],
    teamId: string,
    teamCode: string,
    isWinningTeam: boolean,
  ) => {
    list.forEach((p, idx) => {
      const c = evaluatePitcherCandidate(p, {
        teamId,
        teamCode,
        isWinningTeam,
        isStarter: idx === 0,
        teamPitcherCount: list.length,
        margin,
        gameInnings,
      });
      if (c) candidates.push(c);
    });
  };

  evalLivePitch(
    live.awayPitchLines,
    live.awayTeam.id,
    live.awayTeam.code,
    awayWon,
  );
  evalLivePitch(
    live.homePitchLines,
    live.homeTeam.id,
    live.homeTeam.code,
    homeWon,
  );

  return pickBestCandidate(candidates);
}

/**
 * Deterministic Player of the Game selector for any completed ScheduledGame.
 * Works both when games finish AND as a dynamic on-the-fly fallback when opening
 * legacy saved Box Scores that do not yet have `playerOfTheGame` stored.
 */
export function selectPlayerOfTheGame(
  game: ScheduledGame,
  teams?: Record<string, Team>,
  playLog?: PlayByPlayEntry[],
): PlayerOfTheGameSummary | null {
  if (!game?.played) return null;
  if (!game.boxScore) {
    return game.playerOfTheGame ?? null;
  }
  return selectPlayerOfTheGameFromBoxScore({
    boxScore: game.boxScore,
    awayTeamId: game.awayTeamId,
    homeTeamId: game.homeTeamId,
    awayTeamCode: resolveTeamCode(game.awayTeamId, teams),
    homeTeamCode: resolveTeamCode(game.homeTeamId, teams),
    awayScore: game.awayScore,
    homeScore: game.homeScore,
    innings: game.innings,
    playLog,
  });
}

/**
 * Increments season & career POTG award counters on the winning player
 * strictly once when a PLB regular-season or postseason game finishes.
 */
export function recordPotgAwardOnTeams(
  teams: Record<string, Team>,
  potg: PlayerOfTheGameSummary | null | undefined,
): boolean {
  if (!potg?.playerId) return false;
  const findInTeam = (t?: Team): Player | undefined =>
    t?.roster.find((p) => p.id === potg.playerId) ??
    t?.minorRoster?.find((p) => p.id === potg.playerId);

  let target = findInTeam(teams[potg.teamId]);
  if (!target) {
    for (const club of Object.values(teams)) {
      target = findInTeam(club);
      if (target) break;
    }
  }
  if (!target) return false;

  target.potgAwards = safeInt(target.potgAwards) + 1;
  target.careerPotgAwards = Math.max(
    target.potgAwards,
    safeInt(target.careerPotgAwards) + 1,
  );
  return true;
}
