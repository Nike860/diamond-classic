import type {Player, SeasonState, Team} from './baseballTypes';
import {
  reconcileDefensiveMapForBenchSwap,
  syncTeamDefensiveAssignments,
} from './defenseEngine';
import {isPlayerInjured} from './staffEngine';
import {getRelieverStamina} from './utils/bullpenFatigue';
import {getPlatoonSplitMod} from './utils/paOutcomeModel';
import {
  normalizePitchingStaffSlotsPreserveRoles,
  partitionPitchingStaff,
} from './utils/rosterLegality';
import {isPitcherPlayer} from './utils/sharedHelpers';

export interface InjuredStarterInfo {
  player: Player;
  slot: number;
  daysRemaining: number;
  injuryType: string;
}

export interface InjuredPitcherInfo {
  player: Player;
  rotationSlot: number;
  daysRemaining: number;
  injuryType: string;
}

export interface LineupInjuryLockout {
  hasInjuryLockout: boolean;
  injuredStarters: InjuredStarterInfo[];
  scheduledStarter: Player | null;
  injuredStartingPitcher: InjuredPitcherInfo | null;
  healthyBenchCount: number;
  healthyPitcherCount: number;
  summaryNames: string;
}

/**
 * Returns the exact Starting Pitcher currently scheduled at `team.rotationIndex`
 * WITHOUT silently skipping them if they are injured.
 */
export function getScheduledStartingPitcher(
  team: Team | null | undefined,
): Player | null {
  if (!team?.roster?.length) return null;
  const {rotation, bullpen} = partitionPitchingStaff(team.roster);
  if (rotation.length > 0) {
    const idx =
      ((team.rotationIndex % rotation.length) + rotation.length) %
      rotation.length;
    return rotation[idx] ?? rotation[0] ?? null;
  }
  const rp = [...bullpen].sort(
    (a, b) => getRelieverStamina(b) - getRelieverStamina(a) || b.overall - a.overall,
  )[0];
  return rp ?? null;
}

/**
 * Returns the user's configured `#1–#9` batting lineup INCLUDING any injured
 * starters still assigned to a `#1–#9` slot (so injury badges & lockout guards
 * are always transparent and enforceable).
 */
export function getUserActiveLineupSlots(team: Team): Player[] {
  const configured = team.roster
    .filter((p) => p.lineupSlot !== null && !isPitcherPlayer(p))
    .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99));
  if (configured.length >= 9) return configured.slice(0, 9);

  const usedIds = new Set(configured.map((p) => p.id));
  const healthyBench = team.roster
    .filter((p) => !isPitcherPlayer(p) && !usedIds.has(p.id) && !isPlayerInjured(p))
    .sort((a, b) => b.overall - a.overall);
  const combined = [...configured, ...healthyBench];
  if (combined.length >= 9) return combined.slice(0, 9);

  const rest = team.roster.filter(
    (p) => !isPitcherPlayer(p) && !combined.some((c) => c.id === p.id),
  );
  return [...combined, ...rest].slice(0, 9);
}

/**
 * Returns all healthy starting pitcher replacement options on `team`
 * (healthy SPs sorted by restDays desc -> overall desc, with rested RPs as fallback).
 */
export function getHealthyStartingPitcherOptions(
  team: Team | null | undefined,
  excludePlayerId?: string,
): Player[] {
  if (!team?.roster?.length) return [];
  const healthySps = team.roster
    .filter(
      (p) =>
        p.role === 'SP' &&
        !isPlayerInjured(p) &&
        p.id !== excludePlayerId,
    )
    .sort(
      (a, b) =>
        b.restDays - a.restDays ||
        b.overall - a.overall ||
        (a.rotationSlot ?? 99) - (b.rotationSlot ?? 99),
    );
  if (healthySps.length > 0) return healthySps;

  return team.roster
    .filter(
      (p) =>
        (p.role === 'RP' || p.role === 'CL') &&
        !isPlayerInjured(p) &&
        p.id !== excludePlayerId,
    )
    .sort((a, b) => b.restDays - a.restDays || b.stamina - a.stamina || b.overall - a.overall);
}

/**
 * Evaluates whether the user's club currently has any injured `#1–#9` starting
 * batter or an injured scheduled Starting Pitcher.
 */
export function getUserLineupInjuryLockout(
  season: SeasonState | null | undefined,
): LineupInjuryLockout {
  const empty: LineupInjuryLockout = {
    hasInjuryLockout: false,
    injuredStarters: [],
    scheduledStarter: null,
    injuredStartingPitcher: null,
    healthyBenchCount: 0,
    healthyPitcherCount: 0,
    summaryNames: '',
  };
  if (!season) return empty;
  const userTeam = season.teams[season.userTeamId];
  if (!userTeam) return empty;

  const activeStarters = getUserActiveLineupSlots(userTeam);
  const injuredStarters: InjuredStarterInfo[] = [];
  activeStarters.forEach((p, idx) => {
    if (isPlayerInjured(p) && p.injury) {
      injuredStarters.push({
        player: p,
        slot: p.lineupSlot ?? idx + 1,
        daysRemaining: p.injury.daysRemaining,
        injuryType: p.injury.type,
      });
    }
  });

  const scheduledStarter = getScheduledStartingPitcher(userTeam);
  const injuredStartingPitcher: InjuredPitcherInfo | null =
    scheduledStarter && isPlayerInjured(scheduledStarter) && scheduledStarter.injury
      ? {
          player: scheduledStarter,
          rotationSlot: scheduledStarter.rotationSlot ?? 1,
          daysRemaining: scheduledStarter.injury.daysRemaining,
          injuryType: scheduledStarter.injury.type,
        }
      : null;

  const healthyBenchCount = userTeam.roster.filter(
    (p) => !isPitcherPlayer(p) && p.lineupSlot === null && !isPlayerInjured(p),
  ).length;
  const healthyPitcherCount = getHealthyStartingPitcherOptions(
    userTeam,
    injuredStartingPitcher?.player.id,
  ).length;

  const parts: string[] = [
    ...injuredStarters.map(
      (s) => `#${s.slot} ${s.player.name} (IL ${s.daysRemaining}d)`,
    ),
    ...(injuredStartingPitcher
      ? [
          `SP${injuredStartingPitcher.rotationSlot} ${injuredStartingPitcher.player.name} (IL ${injuredStartingPitcher.daysRemaining}d)`,
        ]
      : []),
  ];

  return {
    hasInjuryLockout:
      injuredStarters.length > 0 || injuredStartingPitcher !== null,
    injuredStarters,
    scheduledStarter,
    injuredStartingPitcher,
    healthyBenchCount,
    healthyPitcherCount,
    summaryNames: parts.join(', '),
  };
}

/**
 * Returns true if the user's club has an unplayed scheduled game on `dayIndex`.
 */
export function hasUserScheduledGameOnDay(
  season: SeasonState | null | undefined,
  dayIndex?: number,
): boolean {
  if (!season || season.phase === 'COMPLETED') return false;
  const idx = dayIndex ?? season.currentDayIndex;
  const day = season.calendarDays[idx];
  if (!day || day.isOffDay || day.isDraftDay || day.isAllStarDay) return false;
  return day.gameIds.some((gId) => {
    const g = season.games[gId];
    return Boolean(
      g &&
        !g.played &&
        (g.awayTeamId === season.userTeamId ||
          g.homeTeamId === season.userTeamId),
    );
  });
}

/**
 * One-tap helper: replaces every injured `#1–#9` starter on `team` with the best
 * healthy bench bat (strictly preserving & reconciling defensive assignments,
 * with an optional platoon-matchup tie-breaker vs `opposingStarter`) and shifts
 * `team.rotationIndex` to the best rested healthy Starting Pitcher if the
 * scheduled SP is injured.
 */
export function autoReplaceInjuredLineupAndPitcher(
  team: Team,
  opposingStarter?: Pick<Player, 'throws'> | null,
): {
  replacedBatters: string[];
  replacedPitcher: string | null;
  remainingIssues: number;
} {
  const replacedBatters: string[] = [];
  let replacedPitcher: string | null = null;
  let remainingIssues = 0;

  let defMap = {...syncTeamDefensiveAssignments(team)};

  // 1. Replace every injured starter in #1-#9 with best healthy bench hitter
  const starters = getUserActiveLineupSlots(team);
  for (const starter of starters) {
    if (!isPlayerInjured(starter)) continue;
    const slot = starter.lineupSlot;
    if (slot === null) continue;

    // Identify outgoing starter's assigned defensive position (if any)
    let targetPos: string | null = null;
    for (const [pos, pid] of Object.entries(defMap)) {
      if (pid === starter.id) {
        targetPos = pos;
        break;
      }
    }

    const healthyBench = team.roster
      .filter(
        (p) =>
          !isPitcherPlayer(p) &&
          p.lineupSlot === null &&
          !isPlayerInjured(p),
      )
      .sort((a, b) => {
        const aNat = targetPos && a.position === targetPos ? 12 : 0;
        const bNat = targetPos && b.position === targetPos ? 12 : 0;
        const aPlatoon = opposingStarter
          ? getPlatoonSplitMod(a, opposingStarter) * 100
          : 0;
        const bPlatoon = opposingStarter
          ? getPlatoonSplitMod(b, opposingStarter) * 100
          : 0;
        const aScore = a.overall + aNat + (a.stamina ?? 100) * 0.08 + aPlatoon;
        const bScore = b.overall + bNat + (b.stamina ?? 100) * 0.08 + bPlatoon;
        return bScore - aScore;
      });

    const replacement = healthyBench[0];
    if (!replacement) {
      remainingIssues++;
      continue;
    }

    starter.lineupSlot = null;
    starter.role = 'BENCH';
    replacement.lineupSlot = slot;
    replacement.role = 'STARTER';

    const activeIds = team.roster
      .filter((p) => p.lineupSlot !== null && !isPitcherPlayer(p))
      .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99))
      .map((p) => p.id);

    const reconciled = reconcileDefensiveMapForBenchSwap(
      defMap,
      starter.id,
      replacement.id,
      activeIds,
      team.roster,
    );
    defMap = reconciled.assignments;
    replacedBatters.push(`#${slot} ${replacement.name} for ${starter.name}`);
  }

  team.defensiveAssignments = defMap;
  syncTeamDefensiveAssignments(team);

  // 2. Replace injured scheduled Starting Pitcher (SP1) with best rested healthy SP (including extra bullpen SPs!)
  const scheduledSp = getScheduledStartingPitcher(team);
  if (scheduledSp && isPlayerInjured(scheduledSp)) {
    normalizePitchingStaffSlotsPreserveRoles(team);
    const {rotation} = partitionPitchingStaff(team.roster);
    const healthyOptions = getHealthyStartingPitcherOptions(
      team,
      scheduledSp.id,
    );
    const bestSp = healthyOptions.find((p) => p.role === 'SP') ?? healthyOptions[0];
    if (bestSp) {
      const rotIdx = rotation.findIndex((p) => p.id === bestSp.id);
      if (rotIdx >= 0) {
        // Physically swap the healthy SP into SP1 (NEXT) and move injured SP1 into their slot
        const targetSlot = bestSp.rotationSlot ?? rotIdx + 1;
        scheduledSp.rotationSlot = targetSlot;
        bestSp.rotationSlot = 1;
        team.rotationIndex = 0;
        normalizePitchingStaffSlotsPreserveRoles(team);
        replacedPitcher = `${bestSp.name} (SP1) for ${scheduledSp.name}`;
      } else if (bestSp.role === 'SP') {
        // Swap healthy extra SP from bullpen into SP1 (both keep SP role!)
        const prevBpSlot = bestSp.bullpenSlot ?? null;
        scheduledSp.rotationSlot = null;
        scheduledSp.bullpenSlot = prevBpSlot;
        bestSp.rotationSlot = 1;
        bestSp.bullpenSlot = null;
        team.rotationIndex = 0;
        normalizePitchingStaffSlotsPreserveRoles(team);
        replacedPitcher = `${bestSp.name} (SP1) for ${scheduledSp.name}`;
      } else {
        // Emergency reliever promoted into SP1 (keep injured SP as SP in bullpen/IL)
        scheduledSp.rotationSlot = null;
        bestSp.role = 'SP';
        bestSp.position = 'SP';
        bestSp.rotationSlot = 1;
        bestSp.bullpenSlot = null;
        team.rotationIndex = 0;
        normalizePitchingStaffSlotsPreserveRoles(team);
        replacedPitcher = `${bestSp.name} (SP1) for ${scheduledSp.name}`;
      }
    } else {
      remainingIssues++;
    }
  }

  return {replacedBatters, replacedPitcher, remainingIssues};
}
