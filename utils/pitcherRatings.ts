import type {Player, Team} from '../baseballTypes';
import {isPitcherPlayerSafe} from './rosterLegality';

// ============================================================================
// DEDICATED PITCHER MOVEMENT RATING — CONSTANTS, ACCESSOR, OVERALL & GENERATOR
// ============================================================================

/**
 * Center of the legacy `0.45 * velocity + 0.55 * control` derived movement
 * formula across PLB pitchers (~68 VELO, ~67 CTRL => 67.5).
 */
export const LEAGUE_AVG_MOVEMENT = 67.5;

/** Reference league-average pitcher velocity used for loose anti-correlation centering. */
export const LEAGUE_AVG_PITCHER_VELO_REF = 68;

/**
 * Empirical standard deviation of `0.45 * velocity + 0.55 * control` across
 * generated 30-team PLB pitchers:
 *   Var(pitchBase+roleBoost ≈ 22.4) + Var(clubTier ≈ 14.4) +
 *   Var(0.6975 * bias.velocity ≈ 4.6) + (0.45^2 + 0.55^2) * 11^2 (61.1) ≈ 102.5
 *   -> unclamped SD ≈ 10.1, post-clamp empirical SD ≈ 9.9.
 */
export const EMPIRICAL_LEGACY_MOVEMENT_SD = 9.9;

/** Empirical standard deviation of generated PLB pitcher velocity ratings. */
export const EMPIRICAL_PITCHER_VELO_SD = 12.6;

/** Loose anti-correlation between generated movement and velocity (sinking/breaking vs. straight gas). */
export const MOVEMENT_VELO_CORRELATION = -0.28;

/**
 * Pitcher Overall movement weight (`w_m = 0.20`), transferred out of the legacy
 * `velocity` (0.48) and `control` (0.30) weights in the exact `0.45 : 0.55` ratio:
 *   w_v_new = 0.48 - 0.45 * 0.20 = 0.39
 *   w_c_new = 0.30 - 0.55 * 0.20 = 0.19
 *   w_m_new = 0.20
 *
 * Algebraic identity when movement === 0.45 * V + 0.55 * C:
 *   0.39 * V + 0.19 * C + 0.20 * (0.45 * V + 0.55 * C) === 0.48 * V + 0.30 * C
 */
export const PITCHER_OVR_MOVEMENT_WEIGHT = 0.2;
export const PITCHER_OVR_LEGACY_VELO_WEIGHT = 0.48;
export const PITCHER_OVR_LEGACY_CTRL_WEIGHT = 0.3;
export const PITCHER_OVR_VELO_WEIGHT =
  PITCHER_OVR_LEGACY_VELO_WEIGHT - 0.45 * PITCHER_OVR_MOVEMENT_WEIGHT; // 0.39
export const PITCHER_OVR_CTRL_WEIGHT =
  PITCHER_OVR_LEGACY_CTRL_WEIGHT - 0.55 * PITCHER_OVR_MOVEMENT_WEIGHT; // 0.19
export const PITCHER_OVR_SP_STAMINA_WEIGHT = 0.22;
export const PITCHER_OVR_RP_ENDURANCE_WEIGHT = 0.12;
export const PITCHER_OVR_RP_OFFSET = 8;
export const PITCHER_OVR_RP_DEFAULT_ENDURANCE = 44;

function clampRating(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

/**
 * Shared authoritative accessor for a pitcher's `movement` rating on the 20–99 scale.
 * - Uses finite `p.movement` when present, clamped to [20, 99].
 * - Falls back seamlessly to the legacy blend `clamp(0.45 * v + 0.55 * c, 20, 99)`
 *   (defaulting non-finite `velocity`/`control` to `LEAGUE_AVG_MOVEMENT`).
 * - Returns `LEAGUE_AVG_MOVEMENT` (67.5) when `p` is null/undefined.
 */
export function getPitcherMovement(
  p: Pick<Player, 'movement' | 'velocity' | 'control'> | null | undefined,
): number {
  if (!p) return LEAGUE_AVG_MOVEMENT;
  if (typeof p.movement === 'number' && Number.isFinite(p.movement)) {
    return clampRating(p.movement, 20, 99);
  }
  const v =
    typeof p.velocity === 'number' && Number.isFinite(p.velocity)
      ? p.velocity
      : LEAGUE_AVG_MOVEMENT;
  const c =
    typeof p.control === 'number' && Number.isFinite(p.control)
      ? p.control
      : LEAGUE_AVG_MOVEMENT;
  return clampRating(0.45 * v + 0.55 * c, 20, 99);
}

/**
 * Pure deterministic FNV-1a 32-bit string hash mapped uniformly onto an exact
 * zero-mean integer in `[-maxAbs, +maxAbs]` (for `maxAbs = 6`: `(hash % 13) - 6`).
 * Uses ZERO `Math.random()`.
 */
export function hashStringToZeroMeanOffset(
  id: string,
  maxAbs: number = 6,
): number {
  const safeMax = Math.max(
    0,
    Math.floor(Number.isFinite(maxAbs) ? maxAbs : 6),
  );
  if (safeMax === 0) return 0;

  let h = 2166136261 >>> 0;
  const str = String(id ?? '');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const span = 2 * safeMax + 1;
  return ((h >>> 0) % span) - safeMax;
}

export interface PitcherOverallInput {
  role?: Player['role'];
  position?: Player['position'];
  velocity: number;
  control?: number;
  movement?: number;
  stamina?: number;
}

export interface PitcherOverallOptions {
  min?: number;
  max?: number;
  /**
   * Optional endurance input for non-SP pitchers (`RP`/`CL`).
   * Defaults to `44` (decoupled from live fluctuating bullpen carryover stamina).
   */
  relieverEndurance?: number;
}

function computePitcherOverallRaw(
  p: PitcherOverallInput,
  options?: PitcherOverallOptions,
): number {
  const isSp = p.role === 'SP' || (p.role === undefined && p.position === 'SP');
  const velo =
    typeof p.velocity === 'number' && Number.isFinite(p.velocity)
      ? p.velocity
      : LEAGUE_AVG_MOVEMENT;
  const ctrl =
    typeof p.control === 'number' && Number.isFinite(p.control)
      ? p.control
      : velo;
  const mov = getPitcherMovement({
    movement: p.movement,
    velocity: velo,
    control: ctrl,
  });
  const endurance = isSp
    ? typeof p.stamina === 'number' && Number.isFinite(p.stamina)
      ? p.stamina
      : 74
    : typeof options?.relieverEndurance === 'number' &&
        Number.isFinite(options.relieverEndurance)
      ? options.relieverEndurance
      : PITCHER_OVR_RP_DEFAULT_ENDURANCE;

  return (
    velo * PITCHER_OVR_VELO_WEIGHT +
    ctrl * PITCHER_OVR_CTRL_WEIGHT +
    mov * PITCHER_OVR_MOVEMENT_WEIGHT +
    endurance *
      (isSp ? PITCHER_OVR_SP_STAMINA_WEIGHT : PITCHER_OVR_RP_ENDURANCE_WEIGHT) +
    (isSp ? 0 : PITCHER_OVR_RP_OFFSET)
  );
}

function computeLegacyPitcherOverallRaw(
  p: PitcherOverallInput,
  options?: PitcherOverallOptions,
): number {
  const isSp = p.role === 'SP' || (p.role === undefined && p.position === 'SP');
  const velo =
    typeof p.velocity === 'number' && Number.isFinite(p.velocity)
      ? p.velocity
      : LEAGUE_AVG_MOVEMENT;
  const ctrl =
    typeof p.control === 'number' && Number.isFinite(p.control)
      ? p.control
      : velo;
  const endurance = isSp
    ? typeof p.stamina === 'number' && Number.isFinite(p.stamina)
      ? p.stamina
      : 74
    : typeof options?.relieverEndurance === 'number' &&
        Number.isFinite(options.relieverEndurance)
      ? options.relieverEndurance
      : PITCHER_OVR_RP_DEFAULT_ENDURANCE;

  return (
    velo * PITCHER_OVR_LEGACY_VELO_WEIGHT +
    ctrl * PITCHER_OVR_LEGACY_CTRL_WEIGHT +
    endurance *
      (isSp ? PITCHER_OVR_SP_STAMINA_WEIGHT : PITCHER_OVR_RP_ENDURANCE_WEIGHT) +
    (isSp ? 0 : PITCHER_OVR_RP_OFFSET)
  );
}

/**
 * Centralized pitcher Overall calculator preserving the exact `0.45 : 0.55`
 * velocity-to-control weight-transfer identity when `movement` is missing or
 * equals `0.45 * velocity + 0.55 * control`.
 */
export function computePitcherOverall(
  p: PitcherOverallInput,
  options?: PitcherOverallOptions,
): number {
  const minOvr = options?.min ?? 40;
  const maxOvr = options?.max ?? 99;
  const raw = computePitcherOverallRaw(p, options);
  return Math.round(clampRating(raw, minOvr, maxOvr));
}

function sampleStandardNormal(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u <= 1e-12) u = rng();
  while (v <= 1e-12) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

/**
 * Generates an independent pitcher `movement` rating (20–99) calibrated to
 * mean `67.5 + tierOffset` and the empirical standard deviation (~9.9) of the
 * legacy `0.45 * velocity + 0.55 * control` blend, with loose anti-correlation
 * against `velocity` (`r = -0.28`) so distinct archetypes (sinkerballers vs.
 * high-velo flyball arms) emerge naturally.
 */
export function generatePitcherMovement(
  velocity: number,
  control: number,
  options?: {tierOffset?: number; rng?: () => number},
): number {
  void control;
  const rng = options?.rng ?? Math.random;
  const tierOffset =
    typeof options?.tierOffset === 'number' &&
    Number.isFinite(options.tierOffset)
      ? options.tierOffset
      : 0;
  const expectedVelo = LEAGUE_AVG_PITCHER_VELO_REF + tierOffset;
  const safeVelo =
    typeof velocity === 'number' && Number.isFinite(velocity)
      ? velocity
      : expectedVelo;

  const zVelo = clampRating(
    (safeVelo - expectedVelo) / EMPIRICAL_PITCHER_VELO_SD,
    -2.5,
    2.5,
  );
  const zIndep = sampleStandardNormal(rng);
  const r = MOVEMENT_VELO_CORRELATION;
  const zMove = r * zVelo + Math.sqrt(1 - r * r) * zIndep;
  const raw =
    LEAGUE_AVG_MOVEMENT + tierOffset + zMove * EMPIRICAL_LEGACY_MOVEMENT_SD;
  return Math.round(clampRating(raw, 20, 99));
}

// ============================================================================
// ONE-TIME DEV IDENTITY & EMPIRICAL DISTRIBUTION CHECK
// ============================================================================

let hasRunPitcherOverallIdentityCheck = false;

function computeMeanSd(values: readonly number[]): {mean: number; sd: number} {
  if (values.length === 0) return {mean: 0, sd: 0};
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((acc, x) => acc + (x - mean) * (x - mean), 0) / values.length;
  return {mean, sd: Math.sqrt(variance)};
}

function computePearsonCorr(
  xs: readonly number[],
  ys: readonly number[],
): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;
  const xStats = computeMeanSd(xs);
  const yStats = computeMeanSd(ys);
  if (xStats.sd < 1e-9 || yStats.sd < 1e-9) return 0;
  let cov = 0;
  for (let i = 0; i < n; i++) {
    cov += (xs[i] - xStats.mean) * (ys[i] - yStats.mean);
  }
  return cov / (n * xStats.sd * yStats.sd);
}

/**
 * One-time dev assertion verifying across every Pro & Minor League pitcher
 * that substituting `movement = 0.45 * velocity + 0.55 * control` into
 * `computePitcherOverall` matches the legacy overall formula to `< 1e-9` raw
 * and exact rounded integer equality, while logging empirical distribution
 * metrics (legacy blend SD vs. generated movement mean, SD, and corr with velocity).
 */
export function assertPitcherOverallMovementIdentityOnce(
  teams: readonly Team[],
): void {
  if (hasRunPitcherOverallIdentityCheck) return;
  if (!Array.isArray(teams) || teams.length === 0) return;
  hasRunPitcherOverallIdentityCheck = true;

  let pitchersChecked = 0;
  let maxDiff = 0;
  let roundMismatches = 0;

  const proLegacyBlends: number[] = [];
  const proMovements: number[] = [];
  const proVelocities: number[] = [];

  for (const team of teams) {
    if (!team) continue;
    const scanList = (list: Player[] | undefined, isPro: boolean) => {
      for (const p of list ?? []) {
        if (!isPitcherPlayerSafe(p)) continue;
        pitchersChecked++;

        const v =
          typeof p.velocity === 'number' && Number.isFinite(p.velocity)
            ? p.velocity
            : LEAGUE_AVG_MOVEMENT;
        const c =
          typeof p.control === 'number' && Number.isFinite(p.control)
            ? p.control
            : v;
        const legacyMove = 0.45 * v + 0.55 * c;

        const newRaw = computePitcherOverallRaw({
          role: p.role,
          position: p.position,
          velocity: v,
          control: c,
          movement: legacyMove,
          stamina: p.stamina,
        });
        const legacyRaw = computeLegacyPitcherOverallRaw({
          role: p.role,
          position: p.position,
          velocity: v,
          control: c,
          stamina: p.stamina,
        });

        const diff = Math.abs(newRaw - legacyRaw);
        if (diff > maxDiff) maxDiff = diff;
        if (
          Math.round(clampRating(newRaw, 40, 99)) !==
          Math.round(clampRating(legacyRaw, 40, 99))
        ) {
          roundMismatches++;
        }

        if (isPro) {
          proLegacyBlends.push(legacyMove);
          proMovements.push(getPitcherMovement(p));
          proVelocities.push(v);
        }
      }
    };

    scanList(team.roster, true);
    scanList(team.minorRoster, false);
  }

  const legacyStats = computeMeanSd(proLegacyBlends);
  const movStats = computeMeanSd(proMovements);
  const corrMovVelo = computePearsonCorr(proMovements, proVelocities);
  const passed = maxDiff < 1e-9 && roundMismatches === 0;

  const payload = {
    pitchersChecked,
    maxDiff,
    roundMismatches,
    passed,
    proCount: proMovements.length,
    proLegacyBlendMean: Number(legacyStats.mean.toFixed(2)),
    proLegacyBlendSd: Number(legacyStats.sd.toFixed(2)),
    proMovementMean: Number(movStats.mean.toFixed(2)),
    proMovementSd: Number(movStats.sd.toFixed(2)),
    proCorrMovVelo: Number(corrMovVelo.toFixed(3)),
  };

  if (passed) {
    console.debug('[PitcherOverall Identity Check]', payload);
  } else {
    console.error('[PitcherOverall Identity Check]', payload);
  }
}
