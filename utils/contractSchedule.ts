import type {Player, Team} from '../baseballTypes';
import {SEASON_YEAR} from '../constants';

// ============================================================================
// PER-SEASON PLAYER CONTRACT SCHEDULE HELPERS (IN M CR — FRANCHISE CREDITS)
// ============================================================================

export function roundSalaryM(val: number, fallback = 0.8): number {
  const safe = Number.isFinite(val) ? val : fallback;
  return Math.max(0.5, Math.round(safe * 10) / 10);
}

/**
 * Returns the player's guaranteed per-season annual salary schedule (in M CR)
 * starting from the current active season: `[year0, year1, year2, ...]`.
 *
 * Backward-compatible: if `salarySchedule` is missing on legacy saves, derives
 * it seamlessly as `Array(yearsRemaining).fill(salary)`.
 */
export function getPlayerContractSchedule(
  player: Player | null | undefined,
): number[] {
  if (!player) return [];

  const contract = player.contract;
  const rawYrs =
    typeof contract?.yearsRemaining === 'number' &&
    Number.isFinite(contract.yearsRemaining)
      ? Math.max(0, Math.round(contract.yearsRemaining))
      : undefined;

  if (
    rawYrs === 0 &&
    (player.level === 'FA' ||
      player.teamId === 'FA' ||
      !Array.isArray(contract?.salarySchedule) ||
      contract.salarySchedule.length === 0)
  ) {
    return [];
  }

  const rawSched = Array.isArray(contract?.salarySchedule)
    ? contract.salarySchedule
    : Array.isArray(player.salarySchedule)
      ? player.salarySchedule
      : null;

  if (rawSched && rawSched.length > 0) {
    const cleaned = rawSched
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0)
      .map((v) => roundSalaryM(v));
    if (cleaned.length > 0) {
      return cleaned;
    }
  }

  const yrs = rawYrs ?? (player.level === 'FA' || player.teamId === 'FA' ? 0 : 1);
  if (yrs <= 0) return [];
  const baseSal = roundSalaryM(contract?.salary ?? 0.8);
  return Array.from({length: yrs}, () => baseSal);
}

/**
 * Returns the player's guaranteed salary (in M CR) for `yearOffset` seasons
 * from the active season (`0` = current season, `1` = next season, etc.),
 * or `null` if the player is not under contract for that season.
 */
export function getPlayerSalaryForOffset(
  player: Player | null | undefined,
  yearOffset: number,
): number | null {
  if (!player || !Number.isInteger(yearOffset) || yearOffset < 0) return null;
  const schedule = getPlayerContractSchedule(player);
  if (yearOffset >= schedule.length) return null;
  return schedule[yearOffset] ?? null;
}

/**
 * Returns the exact count of remaining contracted seasons (including the active season).
 */
export function getPlayerContractYearsRemaining(
  player: Player | null | undefined,
): number {
  return getPlayerContractSchedule(player).length;
}

/**
 * Returns the player's active current-season salary (Year 0) in M CR.
 */
export function getPlayerCurrentSeasonSalaryM(
  player: Player | null | undefined,
): number {
  const schedule = getPlayerContractSchedule(player);
  if (schedule.length > 0) return schedule[0];
  return roundSalaryM(player?.contract?.salary ?? 0.8);
}

/**
 * Returns the sum of all guaranteed remaining contract years in M CR.
 */
export function getPlayerTotalRemainingValueM(
  player: Player | null | undefined,
): number {
  const schedule = getPlayerContractSchedule(player);
  if (schedule.length === 0) return 0;
  const total = schedule.reduce((sum, s) => sum + s, 0);
  return Math.round(total * 10) / 10;
}

/**
 * Returns the average annual salary (AAV in M CR) across all remaining contracted years.
 */
export function getPlayerAverageRemainingSalaryM(
  player: Player | null | undefined,
): number {
  const schedule = getPlayerContractSchedule(player);
  if (schedule.length === 0) return roundSalaryM(player?.contract?.salary ?? 0.8);
  const total = schedule.reduce((sum, s) => sum + s, 0);
  return Math.round((total / schedule.length) * 10) / 10;
}

export interface FutureExtensionSummary {
  extensionYears: number;
  extensionSalaryM: number;
  startsYear: number;
  endsYear: number;
  currentDealYears: number;
  currentSalaryM: number;
  isUniformExtension: boolean;
}

/**
 * Detects whether a player has future contracted extension years starting after
 * their current salary tier (e.g., 1 yr @ 5.2M CR followed by 2 yrs @ 900K CR).
 * Automatically clears once the extension kicks in during a future season rollover.
 */
export function getPlayerFutureExtensionSummary(
  player: Player | null | undefined,
  currentSeasonYear: number,
): FutureExtensionSummary | null {
  const schedule = getPlayerContractSchedule(player);
  if (schedule.length <= 1) return null;

  const currentSalaryM = schedule[0];
  const firstDiffIdx = schedule.findIndex(
    (s, idx) => idx > 0 && Math.abs(s - currentSalaryM) >= 0.05,
  );
  if (firstDiffIdx < 0) return null;

  const futureSlice = schedule.slice(firstDiffIdx);
  const firstFutureSal = futureSlice[0];
  const isUniformExtension = futureSlice.every(
    (s) => Math.abs(s - firstFutureSal) < 0.05,
  );
  const avgFutureSal = isUniformExtension
    ? firstFutureSal
    : Math.round(
        (futureSlice.reduce((sum, s) => sum + s, 0) / futureSlice.length) * 10,
      ) / 10;

  return {
    extensionYears: futureSlice.length,
    extensionSalaryM: avgFutureSal,
    startsYear: currentSeasonYear + firstDiffIdx,
    endsYear: currentSeasonYear + schedule.length - 1,
    currentDealYears: firstDiffIdx,
    currentSalaryM,
    isUniformExtension,
  };
}

/**
 * Assigns a brand-new flat multi-year contract starting in the active season
 * (used for initial rosters, Free Agent signings, drafted prospects & renewals).
 */
export function setPlayerFreshContract(
  player: Player,
  salaryM: number,
  years: number,
  signedSeason: number,
  lastExtendedDay?: number,
): number[] {
  const safeSal = roundSalaryM(salaryM);
  const safeYrs = Math.max(0, Math.round(years));
  const schedule = safeYrs > 0 ? Array.from({length: safeYrs}, () => safeSal) : [];

  player.contract = {
    salary: safeSal,
    yearsRemaining: safeYrs,
    signedSeason,
    salarySchedule: schedule,
    ...(lastExtendedDay !== undefined ? {lastExtendedDay} : {}),
  };
  player.salarySchedule = [...schedule];
  return schedule;
}

/**
 * Clears a player's contract schedule when released to Free Agency.
 */
export function clearPlayerContractForFreeAgency(
  player: Player,
  seasonYear?: number,
): void {
  const fallbackSal = roundSalaryM(player.contract?.salary ?? 0.8);
  player.contract = {
    ...player.contract,
    salary: fallbackSal,
    yearsRemaining: 0,
    signedSeason: player.contract?.signedSeason ?? seasonYear ?? SEASON_YEAR,
    salarySchedule: [],
  };
  player.salarySchedule = [];
}

export interface AppendExtensionResult {
  baseYears: number;
  baseCurrentSalaryM: number;
  extYears: number;
  extSalaryM: number;
  startsYear: number;
  endsYear: number;
  totalYearsRemaining: number;
  salarySchedule: number[];
}

/**
 * Appends an accepted in-season contract extension sequentially AFTER all
 * existing contracted seasons — NEVER overwriting the current season's salary
 * or any remaining years on the active deal.
 *
 * If the player has 0 remaining years (expired / Free Agent), starts their new
 * deal fresh in `currentYear`.
 */
export function appendPlayerContractExtension(
  player: Player,
  extSalaryM: number,
  extYears: number,
  currentYear: number,
  lastExtendedDay?: number,
): AppendExtensionResult {
  const safeExtSal = roundSalaryM(extSalaryM);
  const safeExtYrs = Math.max(1, Math.min(6, Math.round(extYears)));
  const baseSchedule = getPlayerContractSchedule(player);

  if (baseSchedule.length === 0) {
    const freshSchedule = setPlayerFreshContract(
      player,
      safeExtSal,
      safeExtYrs,
      currentYear,
      lastExtendedDay,
    );
    return {
      baseYears: 0,
      baseCurrentSalaryM: safeExtSal,
      extYears: safeExtYrs,
      extSalaryM: safeExtSal,
      startsYear: currentYear,
      endsYear: currentYear + safeExtYrs - 1,
      totalYearsRemaining: freshSchedule.length,
      salarySchedule: freshSchedule,
    };
  }

  const appended = Array.from({length: safeExtYrs}, () => safeExtSal);
  const nextSchedule = [...baseSchedule, ...appended];
  const preservedCurrentSalary = baseSchedule[0];

  player.contract = {
    ...player.contract,
    salary: preservedCurrentSalary,
    yearsRemaining: nextSchedule.length,
    signedSeason: player.contract?.signedSeason ?? currentYear,
    salarySchedule: nextSchedule,
    ...(lastExtendedDay !== undefined ? {lastExtendedDay} : {}),
  };
  player.salarySchedule = [...nextSchedule];

  return {
    baseYears: baseSchedule.length,
    baseCurrentSalaryM: preservedCurrentSalary,
    extYears: safeExtYrs,
    extSalaryM: safeExtSal,
    startsYear: currentYear + baseSchedule.length,
    endsYear: currentYear + nextSchedule.length - 1,
    totalYearsRemaining: nextSchedule.length,
    salarySchedule: nextSchedule,
  };
}

export interface AdvanceContractSeasonResult {
  expired: boolean;
  previousSalaryM: number;
  newSalaryM: number;
  yearsRemaining: number;
  salarySchedule: number[];
}

/**
 * Transitions a player's contract forward by exactly 1 completed season:
 * - Drops ONLY Year 0 (`schedule.slice(1)`), guaranteeing zero double-decrement.
 * - Updates `contract.yearsRemaining = nextSchedule.length`.
 * - If `nextSchedule.length > 0`, promotes `nextSchedule[0]` into `contract.salary`
 *   and saves `nextSchedule` onto both `contract.salarySchedule` and `player.salarySchedule`.
 * - If `nextSchedule.length === 0`, sets `salarySchedule = []` and marks `expired: true`.
 */
export function advancePlayerContractOneSeason(
  player: Player,
  seasonYear?: number,
): AdvanceContractSeasonResult {
  const currentSchedule = getPlayerContractSchedule(player);
  const previousSalaryM =
    currentSchedule[0] ?? roundSalaryM(player.contract?.salary ?? 0.8);
  const nextSchedule = currentSchedule.slice(1);

  if (nextSchedule.length > 0) {
    const newSalaryM = nextSchedule[0];
    player.contract = {
      ...player.contract,
      salary: newSalaryM,
      yearsRemaining: nextSchedule.length,
      signedSeason: player.contract?.signedSeason ?? seasonYear ?? SEASON_YEAR,
      negotiationCooldownUntilDay: undefined,
      salarySchedule: nextSchedule,
    };
    player.salarySchedule = [...nextSchedule];
    return {
      expired: false,
      previousSalaryM,
      newSalaryM,
      yearsRemaining: nextSchedule.length,
      salarySchedule: nextSchedule,
    };
  }

  player.contract = {
    ...player.contract,
    salary: previousSalaryM,
    yearsRemaining: 0,
    signedSeason: player.contract?.signedSeason ?? seasonYear ?? SEASON_YEAR,
    negotiationCooldownUntilDay: undefined,
    salarySchedule: [],
  };
  player.salarySchedule = [];
  return {
    expired: true,
    previousSalaryM,
    newSalaryM: previousSalaryM,
    yearsRemaining: 0,
    salarySchedule: [],
  };
}

/**
 * Non-destructively hydrates & synchronizes `player.contract.salarySchedule`,
 * `player.salarySchedule`, `player.contract.salary`, and `player.contract.yearsRemaining`
 * for both new and legacy saves. Returns `true` if any field was backfilled/repaired.
 */
export function hydratePlayerContractSchedule(
  player: Player,
  seasonYear: number,
): boolean {
  let touched = false;
  if (!player.contract || typeof player.contract !== 'object') {
    const yrs = player.level === 'FA' || player.teamId === 'FA' ? 0 : 2;
    setPlayerFreshContract(player, 1.5, yrs, seasonYear);
    return true;
  }

  const isFa = player.level === 'FA' || player.teamId === 'FA';
  const rawSal = roundSalaryM(player.contract.salary ?? 1.2, 1.2);
  const rawYrs =
    typeof player.contract.yearsRemaining === 'number' &&
    Number.isFinite(player.contract.yearsRemaining)
      ? Math.max(0, Math.min(18, Math.round(player.contract.yearsRemaining)))
      : isFa
        ? 0
        : 1;

  const existingSched = Array.isArray(player.contract.salarySchedule)
    ? player.contract.salarySchedule
    : Array.isArray(player.salarySchedule)
      ? player.salarySchedule
      : null;

  let resolvedSchedule: number[];
  if (existingSched && existingSched.length > 0 && !(isFa && rawYrs === 0)) {
    resolvedSchedule = existingSched
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0)
      .slice(0, 18)
      .map((v) => roundSalaryM(v));
    if (resolvedSchedule.length === 0 && rawYrs > 0) {
      resolvedSchedule = Array.from({length: rawYrs}, () => rawSal);
      touched = true;
    }
  } else if (rawYrs > 0) {
    resolvedSchedule = Array.from({length: rawYrs}, () => rawSal);
    touched = true;
  } else {
    resolvedSchedule = [];
    if (!Array.isArray(player.contract.salarySchedule)) touched = true;
  }

  if (resolvedSchedule.length > 0) {
    if (Math.abs(player.contract.salary - resolvedSchedule[0]) >= 0.001) {
      player.contract.salary = resolvedSchedule[0];
      touched = true;
    }
  } else if (Math.abs(player.contract.salary - rawSal) >= 0.001) {
    player.contract.salary = rawSal;
    touched = true;
  }

  if (player.contract.yearsRemaining !== resolvedSchedule.length) {
    player.contract.yearsRemaining = resolvedSchedule.length;
    touched = true;
  }

  if (
    !Array.isArray(player.contract.salarySchedule) ||
    player.contract.salarySchedule.length !== resolvedSchedule.length
  ) {
    touched = true;
  }
  player.contract.salarySchedule = resolvedSchedule;
  player.salarySchedule = [...resolvedSchedule];

  return touched;
}

/**
 * Sums guaranteed active Pro roster payroll (in M CR) for a given `yearOffset`
 * (`0` = current season, `1` = next season, etc.).
 */
export function getTeamPayrollForOffset(team: Team, yearOffset: number): number {
  const total = (team.roster ?? []).reduce((sum, p) => {
    const sal = getPlayerSalaryForOffset(p, yearOffset);
    return sum + (sal ?? 0);
  }, 0);
  return Math.round(total * 10) / 10;
}
