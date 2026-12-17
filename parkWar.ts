import type {Player, Team} from '../baseballTypes';
import {getParkEffectsMultiplier} from '../constants';
import {computeHitterStats, computeLeagueHitterWoba} from './hitterStats';
import {computeLeaguePitcherEra, computePitcherStats} from './pitcherStats';

// ============================================================================
// PARK-ADJUSTED CURRENT-SEASON WAR UTILITIES (WEAKMAP-CACHED, ZERO-NaN)
// ============================================================================

export const PARK_HR_RUN_WEIGHT = 0.3;
export const PARK_BABIP_RUN_WEIGHT = 0.6;

export type TeamCollection = readonly Team[] | Readonly<Record<string, Team>>;

const teamRunFactorCache = new WeakMap<
  TeamCollection,
  Map<number, Map<string, number>>
>();

function toTeamArray(teams: TeamCollection): readonly Team[] {
  return Array.isArray(teams) ? teams : Object.values(teams);
}

function toTeamRecord(teams: TeamCollection): Record<string, Team> {
  if (!Array.isArray(teams)) {
    return teams as Record<string, Team>;
  }
  const rec: Record<string, Team> = {};
  for (const team of teams) {
    if (team && typeof team.id === 'string') {
      rec[team.id] = team;
    }
  }
  return rec;
}

/**
 * Returns a WeakMap-cached `{ teamId -> runFactor }` map keyed by the `teams`
 * reference and normalized `parkEffects` scale.
 */
export function getTeamParkRunFactorMap(
  teams: TeamCollection,
  parkEffects: number = getParkEffectsMultiplier(),
): Map<string, number> {
  const scale =
    typeof parkEffects === 'number' && Number.isFinite(parkEffects)
      ? Math.max(0, parkEffects)
      : 1.0;

  let byScale = teamRunFactorCache.get(teams);
  const cached = byScale?.get(scale);
  if (cached) {
    return cached;
  }

  const map = new Map<string, number>();
  for (const team of toTeamArray(teams)) {
    if (!team || typeof team.id !== 'string') continue;
    if (scale === 0) {
      map.set(team.id, 1.0);
      continue;
    }
    const rawHr =
      typeof team.parkFactors?.hr === 'number' &&
      Number.isFinite(team.parkFactors.hr)
        ? team.parkFactors.hr
        : 1.0;
    const rawBabip =
      typeof team.parkFactors?.babip === 'number' &&
      Number.isFinite(team.parkFactors.babip)
        ? team.parkFactors.babip
        : 1.0;
    const effHr = 1 + (rawHr - 1) * scale;
    const effBabip = 1 + (rawBabip - 1) * scale;
    const runFactor =
      1 +
      PARK_HR_RUN_WEIGHT * (effHr - 1) +
      PARK_BABIP_RUN_WEIGHT * (effBabip - 1);
    map.set(team.id, Number.isFinite(runFactor) ? runFactor : 1.0);
  }

  if (!byScale) {
    byScale = new Map<number, Map<string, number>>();
    teamRunFactorCache.set(teams, byScale);
  }
  byScale.set(scale, map);
  return map;
}

/**
 * Computes a player's half-home-games current-season park run factor clamped to
 * `[0.90, 1.10]`. Strictly uses `player.teamId` (never career-scoped
 * `player.teamGamesMap`) and defaults to `1.0` when `parkEffects === 0` or
 * for unknown / Free Agent team IDs.
 */
export function getPlayerParkRunFactor(
  player: Pick<Player, 'teamId'> | null | undefined,
  teams: TeamCollection | null | undefined,
  parkEffects: number = getParkEffectsMultiplier(),
): number {
  if (
    !player ||
    !teams ||
    typeof parkEffects !== 'number' ||
    !Number.isFinite(parkEffects) ||
    parkEffects <= 0
  ) {
    return 1.0;
  }

  const teamMap = getTeamParkRunFactorMap(teams, parkEffects);
  const blendedParkFactor =
    (player.teamId ? teamMap.get(player.teamId) : undefined) ?? 1.0;
  const raw = 1 + (blendedParkFactor - 1) / 2;
  const clamped = Math.min(1.1, Math.max(0.9, raw));
  return Number.isFinite(clamped) ? clamped : 1.0;
}

// ============================================================================
// ONE-TIME DEV VERIFICATION CHECK (NEUTRAL VS PARK-ADJUSTED @ parkEffects=1.0)
// ============================================================================

let hasRunParkWarDevCheck = false;

export interface ParkWarDevCheckMaxPlayer {
  playerName: string;
  teamAbbr: string;
  role: 'HITTER' | 'PITCHER';
  parkRunFactor: number;
  warNeutral: number;
  warPark: number;
  delta: number;
}

function isPitcherRoleLocal(role: Player['role']): boolean {
  return role === 'SP' || role === 'RP' || role === 'CL';
}

export function runParkWarDevCheckOnce(
  teams: TeamCollection | null | undefined,
  leagueHitterCtx?: number | {lgWoba?: number},
  leaguePitcherCtx?: number | {lgEra?: number},
): void {
  if (hasRunParkWarDevCheck || !teams) return;

  const teamList = toTeamArray(teams);
  const activeHitters: Array<{player: Player; team: Team}> = [];
  const activePitchers: Array<{player: Player; team: Team}> = [];

  for (const team of teamList) {
    if (!team?.roster) continue;
    for (const player of team.roster) {
      if (isPitcherRoleLocal(player.role)) {
        const outs = player.pitching?.outs ?? 0;
        if (outs > 0) {
          activePitchers.push({player, team});
        }
      } else {
        const b = player.batting;
        const pa = Math.max(
          b?.pa ?? 0,
          (b?.ab ?? 0) + (b?.bb ?? 0) + (b?.hbp ?? 0) + (b?.sf ?? 0),
        );
        if (pa > 0) {
          activeHitters.push({player, team});
        }
      }
    }
  }

  if (activeHitters.length === 0 || activePitchers.length === 0) {
    return;
  }

  hasRunParkWarDevCheck = true;

  const teamsRecord = toTeamRecord(teams);
  const rawLgWoba =
    typeof leagueHitterCtx === 'number'
      ? leagueHitterCtx
      : leagueHitterCtx?.lgWoba;
  const lgWoba =
    typeof rawLgWoba === 'number' && Number.isFinite(rawLgWoba)
      ? rawLgWoba
      : computeLeagueHitterWoba(teamsRecord);

  const rawLgEra =
    typeof leaguePitcherCtx === 'number'
      ? leaguePitcherCtx
      : leaguePitcherCtx?.lgEra;
  const lgEra =
    typeof rawLgEra === 'number' && Number.isFinite(rawLgEra)
      ? rawLgEra
      : computeLeaguePitcherEra(teamsRecord);

  let hitterDeltaSum = 0;
  let pitcherDeltaSum = 0;
  let maxSinglePlayer: ParkWarDevCheckMaxPlayer | null = null;

  for (const {player, team} of activeHitters) {
    const prf = getPlayerParkRunFactor(player, teams, 1.0);
    const warNeutral = computeHitterStats(player.batting, {
      defenseRating: player.defense,
      position: player.position,
      lgWoba,
      parkRunFactor: 1.0,
    }).war;
    const warPark = computeHitterStats(player.batting, {
      defenseRating: player.defense,
      position: player.position,
      lgWoba,
      parkRunFactor: prf,
    }).war;
    const delta = warPark - warNeutral;
    hitterDeltaSum += delta;
    if (
      !maxSinglePlayer ||
      Math.abs(delta) > Math.abs(maxSinglePlayer.delta)
    ) {
      maxSinglePlayer = {
        playerName: player.name,
        teamAbbr: team.code,
        role: 'HITTER',
        parkRunFactor: Number(prf.toFixed(4)),
        warNeutral,
        warPark,
        delta: Number(delta.toFixed(4)),
      };
    }
  }

  for (const {player, team} of activePitchers) {
    const prf = getPlayerParkRunFactor(player, teams, 1.0);
    const warNeutral = computePitcherStats(player.pitching, {
      role: player.role,
      lgEra,
      parkRunFactor: 1.0,
    }).war;
    const warPark = computePitcherStats(player.pitching, {
      role: player.role,
      lgEra,
      parkRunFactor: prf,
    }).war;
    const delta = warPark - warNeutral;
    pitcherDeltaSum += delta;
    if (
      !maxSinglePlayer ||
      Math.abs(delta) > Math.abs(maxSinglePlayer.delta)
    ) {
      maxSinglePlayer = {
        playerName: player.name,
        teamAbbr: team.code,
        role: 'PITCHER',
        parkRunFactor: Number(prf.toFixed(4)),
        warNeutral,
        warPark,
        delta: Number(delta.toFixed(4)),
      };
    }
  }

  console.debug('[ParkWAR DevCheck @ parkEffects=1.0]', {
    hitterCount: activeHitters.length,
    hitterDeltaSum: Number(hitterDeltaSum.toFixed(4)),
    pitcherCount: activePitchers.length,
    pitcherDeltaSum: Number(pitcherDeltaSum.toFixed(4)),
    maxSinglePlayer,
  });
}
