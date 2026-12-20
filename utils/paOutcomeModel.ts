import type {Player} from '../baseballTypes';
import type {RelieverFatiguePenalties} from './bullpenFatigue';
import {LEAGUE_AVG_MOVEMENT} from './pitcherRatings';

// ============================================================================
// HANDEDNESS PLATOON SPLIT HELPER
// ============================================================================

/**
 * Computes the batting situational modifier for a batter/pitcher handedness matchup.
 * Safely defaults missing `batter?.bats` and `pitcher?.throws` to `'R'`.
 * - `+0.03` when the batter has the platoon advantage (`L` vs `R`, `R` vs `L`, or switch `'S'` vs either)
 * - `-0.02` for same-hand matchups (`L` vs `L`, `R` vs `R`)
 */
export function getPlatoonSplitMod(
  batter?: {bats?: Player['bats'] | null} | null,
  pitcher?: {throws?: Player['throws'] | null} | null,
): number {
  const rawBats =
    typeof batter?.bats === 'string' ? batter.bats.trim().toUpperCase() : 'R';
  const rawThrows =
    typeof pitcher?.throws === 'string'
      ? pitcher.throws.trim().toUpperCase()
      : 'R';
  const bats: 'L' | 'R' | 'S' =
    rawBats === 'L' || rawBats === 'S' || rawBats === 'R' ? rawBats : 'R';
  const throws: 'L' | 'R' =
    rawThrows === 'L' || rawThrows === 'R' ? rawThrows : 'R';

  if (bats === 'S' || bats !== throws) {
    return 0.03;
  }
  return -0.02;
}

// ============================================================================
// SHARED PRO-BASEBALL CALIBRATED PA OUTCOME & PITCHING-HOOK ENGINE
// ============================================================================
// Anchored strictly to authentic pro baseball baselines for a league-average
// (~68–72 OVR) batter vs. league-average (~68–72 OVR) pitcher:
//   - K%:           ~22.5% – 23.5%  (clamped [0.09, 0.42])
//   - BB% + HBP%:   ~8.0% – 9.0%    (BB [0.025, 0.165], HBP [0.002, 0.018])
//   - HR%:          ~3.0% – 3.5%    (clamped [0.006, 0.072])
//   - BIP% (no HR): ~64% – 66%
//   - BABIP:        ~0.292 – 0.302  (clamped [0.220, 0.365] -> >= 63.5% outs on BIP!)
//   - Max non-out:  <= 0.48 per PA even in the single worst mismatch possible
//   - Resulting:    ~0.245–0.255 AVG, ~0.310–0.322 OBP, ~4.3–4.8 R/G per team
// ============================================================================

export const LEAGUE_AVG_BATTER_CONTACT = 70;
export const LEAGUE_AVG_BATTER_POWER = 70;
export const LEAGUE_AVG_BATTER_SPEED = 64;
export const LEAGUE_AVG_PITCHER_VELO = 68;
export const LEAGUE_AVG_PITCHER_CTRL = 67;
export const LEAGUE_AVG_TEAM_DEFENSE = 68;

export const MIN_EFFECTIVE_PITCHER_VELO = 40;
export const MIN_EFFECTIVE_PITCHER_CTRL = 38;
export const MAX_PA_ON_BASE_PROB = 0.48;

export const BASELINE_K_PROB = 0.23;
export const BASELINE_BB_PROB = 0.079;
export const BASELINE_HR_PROB = 0.032;
/** Log-odds model BABIP baseline (legacy 0.296 minus 0.013, matching MLB ~.290). */
const LOGODDS_BABIP_BASELINE = 0.283;

function clampNum(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function logit(p: number): number {
  const clamped = clampNum(p, 1e-6, 1 - 1e-6);
  return Math.log(clamped / (1 - clamped));
}

export function sigmoid(x: number): number {
  if (!Number.isFinite(x)) return x > 0 ? 1 : 0;
  return 1 / (1 + Math.exp(-x));
}

/** Full-season calibrated intercepts, tuned so a simulated league lands near
 *  MLB averages: ~4.5 R/G, ~22% K, ~8.5% BB, ~3.0% HR. */
export const DEFAULT_K_LOGIT_INTERCEPT = -1.203636;
export const DEFAULT_BB_LOGIT_INTERCEPT = -2.514781;
export const DEFAULT_HR_LOGIT_INTERCEPT = -3.603971;

export interface LogitIntercepts {
  k: number;
  bb: number;
  hr: number;
}

/** @internal Dev-only toggle for R/G A/B verification; remove after verification. */
let useLegacyPaModelOverride = false;

/** @internal Dev-only setter for R/G A/B verification; remove after verification. */
export function setUseLegacyPaModelForDev(useLegacy: boolean): void {
  useLegacyPaModelOverride = useLegacy;
}

/** @internal Dev-only toggle comparing derived 0.45*velo+0.55*ctrl vs. real pitcherMovement; remove after verification. */
let useDerivedMovementForDev = false;

/** @internal Dev-only setter for derived vs. real pitcherMovement verification; remove after verification. */
export function setUseDerivedMovementForDev(useDerived: boolean): void {
  useDerivedMovementForDev = useDerived;
}

// ============================================================================
// TIMES-THROUGH-THE-ORDER (TTO) FAMILIARITY SHIFTS & STAMINA DAMPENING
// ============================================================================

export interface TtoPassShift {
  readonly kLogit: number;
  readonly bbLogit: number;
  readonly hrLogit: number;
  readonly babip: number;
}

/**
 * Tunable baseline Times-Through-the-Order (TTO) familiarity shifts indexed by
 * prior PAs against the current pitcher in the game:
 *  - 0 (1st pass): K 0, BB 0, HR 0, BABIP 0
 *  - 1 (2nd pass): K -0.04, BB 0, HR +0.06, BABIP +0.004
 *  - 2 (3rd pass): K -0.10, BB +0.03, HR +0.15, BABIP +0.010
 *  - 3+ (4th+ pass): K -0.18, BB +0.06, HR +0.28, BABIP +0.018
 *
 * Applied strictly as logit shifts on K/BB/HR and an additive BABIP shift
 * without reducing velocity, control, or movement (handled by pitch-count fatigue).
 */
export const TTO_PASS_SHIFTS: readonly [
  TtoPassShift,
  TtoPassShift,
  TtoPassShift,
  TtoPassShift,
] = [
  {kLogit: 0, bbLogit: 0, hrLogit: 0, babip: 0},
  {kLogit: -0.04, bbLogit: 0, hrLogit: 0.06, babip: 0.004},
  {kLogit: -0.1, bbLogit: 0.03, hrLogit: 0.15, babip: 0.01},
  {kLogit: -0.18, bbLogit: 0.06, hrLogit: 0.28, babip: 0.018},
] as const;

/** Starter stamina dampening anchors (audited PLB starter stamina mean ~78.7, range 54–98). */
export const TTO_STAMINA_DAMPEN_LOW = 75;
export const TTO_STAMINA_DAMPEN_HIGH = 95;
export const TTO_STAMINA_DAMPEN_MAX_REDUCTION = 0.2;

/** @internal Dev-only toggle for TTO off vs. on 5,000-game verification; remove after verification. */
let ttoEnabledForDev = true;

/** @internal Dev-only setter for TTO off vs. on 5,000-game verification; remove after verification. */
export function setTtoEnabledForDev(enabled: boolean): void {
  ttoEnabledForDev = enabled;
}

/**
 * Computes effective TTO logit & BABIP shifts for a plate appearance.
 * Returns exact zeroes when TTO is disabled, `ttoEffect === 0`, or on the 1st pass (`0`).
 * Applies linear stamina dampening (0% at <=75 up to 20% at >=95) on 3rd & 4th+ passes only.
 */
export function computeTtoShifts(
  timesFacedPitcher?: number,
  ttoEffect?: number,
  pitcherStaminaRating?: number,
): TtoPassShift {
  const effTto = ttoEnabledForDev
    ? Math.max(
        0,
        typeof ttoEffect === 'number' && Number.isFinite(ttoEffect)
          ? ttoEffect
          : 1.0,
      )
    : 0;
  const rawPass =
    typeof timesFacedPitcher === 'number' && Number.isFinite(timesFacedPitcher)
      ? Math.floor(timesFacedPitcher)
      : 0;
  if (effTto === 0 || rawPass <= 0) {
    return TTO_PASS_SHIFTS[0];
  }
  const passIdx = Math.min(3, rawPass) as 1 | 2 | 3;
  const base = TTO_PASS_SHIFTS[passIdx];
  const staminaRating =
    typeof pitcherStaminaRating === 'number' &&
    Number.isFinite(pitcherStaminaRating)
      ? clampNum(pitcherStaminaRating, 20, 99)
      : TTO_STAMINA_DAMPEN_LOW;
  const dampen =
    passIdx >= 2
      ? clampNum(
          (staminaRating - TTO_STAMINA_DAMPEN_LOW) /
            (TTO_STAMINA_DAMPEN_HIGH - TTO_STAMINA_DAMPEN_LOW),
          0,
          1,
        ) * TTO_STAMINA_DAMPEN_MAX_REDUCTION
      : 0;
  const scale = effTto * (1 - dampen);
  return {
    kLogit: base.kLogit * scale,
    bbLogit: base.bbLogit * scale,
    hrLogit: base.hrLogit * scale,
    babip: base.babip * scale,
  };
}

// First-order probability-to-logit conversion scales at league baseline rates:
// coef_logit = coef_prob / (p0 * (1 - p0))
const K_LOGIT_SCALE = BASELINE_K_PROB * (1 - BASELINE_K_PROB);
const BB_LOGIT_SCALE = BASELINE_BB_PROB * (1 - BASELINE_BB_PROB);

const K_COEF_STUFF = 0.068 / K_LOGIT_SCALE;
const K_COEF_CTRL = 0.022 / K_LOGIT_SCALE;
const K_COEF_BAT_CON = 0.062 / K_LOGIT_SCALE;
const K_COEF_BAT_PWR = 0.015 / K_LOGIT_SCALE;
const K_COEF_PITCH_SIT = 0.095 / K_LOGIT_SCALE;
const K_COEF_BAT_SIT = 0.065 / K_LOGIT_SCALE;

const BB_COEF_EYE = 0.024 / BB_LOGIT_SCALE;
const BB_COEF_CTRL = 0.032 / BB_LOGIT_SCALE;
const BB_COEF_STUFF = 0.006 / BB_LOGIT_SCALE;
const BB_COEF_PITCH_SIT = 0.052 / BB_LOGIT_SCALE;
const BB_COEF_BAT_SIT = 0.024 / BB_LOGIT_SCALE;

const CALIBRATION_TOLERANCE = 0.0005;
const CALIBRATION_MAX_PASSES = 5;
const CALIBRATION_BISECTION_STEPS = 24;
const CALIBRATION_BISECTION_LOW = -6;
const CALIBRATION_BISECTION_HIGH = 2;

export interface CalibratedPaInput {
  batterContact: number;
  batterPower: number;
  batterSpeed: number;
  /** Batter handedness ('L' | 'R' | 'S', defaults to 'R' if omitted) */
  batterBats?: Player['bats'] | null;
  pitcherVelocity: number;
  pitcherControl: number;
  /** Pitcher movement rating (20-99, defaults to LEAGUE_AVG_MOVEMENT = 67.5 if omitted/non-finite) */
  pitcherMovement?: number;
  /** Pitcher throwing hand ('L' | 'R', defaults to 'R' if omitted) */
  pitcherThrows?: Player['throws'] | null;
  /** Optional batter object (alternative to batterBats) */
  batter?: Pick<Player, 'bats'> | null;
  /** Optional pitcher object (alternative to pitcherThrows) */
  pitcher?: Pick<Player, 'throws'> | null;
  /** Team effective defense BABIP modifier (centered at 0 for avg defense ~68) */
  fieldDefBabipModifier: number;
  /** Global offense environment multiplier from CONFIG (default 1.0) */
  offenseEnv: number;
  /** Home-field advantage scalar from CONFIG (default 0.04) */
  homeAdv: number;
  /** True when the home team is batting (bottom of inning) */
  isHomeBatting: boolean;
  /** Global pitcher fatigue impact multiplier from CONFIG (default 1.0) */
  fatigueMult: number;
  /** Pitch count already thrown in this game */
  pitchesThrown: number;
  /** Pitcher's pitch budget for this outing */
  pitchBudget: number;
  /** Medical facility fatigue cushioning scale (0.72..1.0) */
  medicalFatigueScale?: number;
  /** Multi-day carryover fatigue penalties for relief pitchers (null for SP / All-Star) */
  relieverPenalties?: RelieverFatiguePenalties | null;
  /** Batting-side situational modifiers (training, morale, clutch, assist) */
  batterSituationalMod?: number;
  /** Pitching-side situational modifiers (training, morale, clutch, assist) */
  pitcherSituationalMod?: number;
  /** Hitting coach AVG modifier (-0.012..+0.015, centered around league avg) */
  hittingCoachAvgMod?: number;
  /** Pitching coach simulation edge (-0.095..+0.095, centered around league avg) */
  pitchingCoachEdge?: number;
  /** True for All-Star / exhibition games where club staff/morale mods are neutral */
  isExhibition?: boolean;
  /** Effective ballpark home-run multiplier applied symmetrically to both teams (default 1.0) */
  parkHrFactor?: number;
  /** Effective ballpark BABIP multiplier applied symmetrically to both teams (default 1.0) */
  parkBabipFactor?: number;
  /** Prior PAs this batter has already faced vs. the current pitcher today (0 = 1st pass; default 0) */
  timesFacedPitcher?: number;
  /** Global Times-Through-the-Order config multiplier (0 = off, 1.0 = default, up to 1.5) */
  ttoEffect?: number;
  /** Pitcher 20–99 stamina endurance rating for 3rd/4th+ pass TTO dampening (default 75) */
  pitcherStaminaRating?: number;
}

export interface CalibratedPaProbs {
  kProb: number;
  bbProb: number;
  hbpProb: number;
  hrProb: number;
  /** Unconditional PA probability of a non-HR hit in play (1B, 2B, or 3B) */
  hitInPlayProb: number;
  /** Calibrated BABIP on fair non-HR balls in play [0.220, 0.365] */
  babip: number;
  /** Total balls-in-play probability mass (1 - kProb - bbProb - hbpProb) */
  bipPoolProb: number;
  /** Effective pitcher velocity after capped fatigue floor [40, 99] */
  effectiveVelo: number;
  /** Effective pitcher control after capped fatigue floor [38, 99] */
  effectiveControl: number;
  /** Normalized pitcher movement delta (positive = higher groundball & DP rate) */
  pitcherMoveDelta: number;
  /** Normalized batter speed delta (for 2B/3B splits & DP avoidance) */
  batterSpeedDelta: number;
  /** Normalized batter power delta (for 2B splits) */
  batterPowerDelta: number;
  /** Applied handedness platoon split modifier (+0.03 advantage / -0.02 same-hand) */
  platoonSplitMod: number;
}

/**
 * Computes HBP probability per PA (~0.75% baseline at league-average control),
 * hard-clamped strictly to [0.002, 0.018].
 */
export function computeCalibratedHbpProb(
  effectiveControl: number,
  relieverTier?: 'FRESH' | 'READY' | 'TIRED' | 'GASSED',
): number {
  const ctrlDelta = (effectiveControl - LEAGUE_AVG_PITCHER_CTRL) / 35;
  const fatigueBump =
    relieverTier === 'GASSED'
      ? 0.0038
      : relieverTier === 'TIRED'
        ? 0.0018
        : 0;
  return clampNum(0.0075 - ctrlDelta * 0.0028 + fatigueBump, 0.002, 0.018);
}

/** @deprecated Legacy additive PA probability baseline retained temporarily for dev verification; remove after verification. */
export function computeCalibratedPaProbsLegacy(
  input: CalibratedPaInput,
): CalibratedPaProbs {
  const offenseEnv = clampNum(input.offenseEnv, 0.7, 1.4);
  const fatigueMult = clampNum(input.fatigueMult, 0.5, 1.5);
  const medScale = clampNum(input.medicalFatigueScale ?? 1.0, 0.72, 1.0);
  const relPen = input.relieverPenalties ?? null;

  // 1. In-game pitch-count fatigue penalty (strictly bounded so pitchers never collapse to 0!)
  const fatigueRatio = input.pitchesThrown / Math.max(12, input.pitchBudget);
  const rawInGameFatigue =
    Math.max(0, fatigueRatio - 0.72) * 0.28 * fatigueMult * medScale;
  const inGameFatiguePen = clampNum(rawInGameFatigue, 0, 0.16);

  // Additional capped effective rating drop when pitching past budget (max -10 SP / -6 RP)
  const overBudgetRatio = Math.max(0, fatigueRatio - 0.85);
  const inGameRatingDrop = clampNum(
    overBudgetRatio * (relPen ? 10 : 18) * fatigueMult * medScale,
    0,
    relPen ? 6 : 10,
  );

  // 2. Effective pitcher Velocity & Control with HARD effectiveness floor (>= 40 / >= 38)
  const rawVelo = clampNum(input.pitcherVelocity, 20, 99);
  const rawCtrl = clampNum(input.pitcherControl, 20, 99);
  const relVeloDrop = relPen
    ? clampNum(relPen.veloPenalty * fatigueMult, 0, 18)
    : 0;
  const relCtrlDrop = relPen
    ? clampNum(relPen.ctrlPenalty * fatigueMult, 0, 18)
    : 0;

  // Cap combined rating penalty at 18 pts max and enforce hard effectiveness floor!
  const totalVeloDrop = Math.min(18, relVeloDrop + inGameRatingDrop);
  const totalCtrlDrop = Math.min(18, relCtrlDrop + inGameRatingDrop);
  const effectiveVelo = clampNum(
    rawVelo - totalVeloDrop,
    MIN_EFFECTIVE_PITCHER_VELO,
    99,
  );
  const effectiveControl = clampNum(
    rawCtrl - totalCtrlDrop,
    MIN_EFFECTIVE_PITCHER_CTRL,
    99,
  );

  // 3. Symmetric rating deltas centered at TRUE league averages (~70 batter, ~68/67 pitcher)
  const batterConDelta = clampNum(
    (input.batterContact - LEAGUE_AVG_BATTER_CONTACT) / 35,
    -1.2,
    0.9,
  );
  const batterPwrDelta = clampNum(
    (input.batterPower - LEAGUE_AVG_BATTER_POWER) / 35,
    -1.2,
    0.9,
  );
  const batterEyeDelta = clampNum(
    (input.batterContact * 0.55 +
      input.batterPower * 0.45 -
      LEAGUE_AVG_BATTER_CONTACT) /
      35,
    -1.2,
    0.9,
  );
  const batterSpeedDelta = clampNum(
    (input.batterSpeed - LEAGUE_AVG_BATTER_SPEED) / 35,
    -1.2,
    1.0,
  );

  const pitcherStuffDelta = clampNum(
    (effectiveVelo - LEAGUE_AVG_PITCHER_VELO) / 35,
    -0.85,
    0.95,
  );
  const pitcherCtrlDelta = clampNum(
    (effectiveControl - LEAGUE_AVG_PITCHER_CTRL) / 35,
    -0.85,
    0.95,
  );
  const baseMovement = useDerivedMovementForDev
    ? 0.45 * rawVelo + 0.55 * rawCtrl
    : typeof input.pitcherMovement === 'number' &&
        Number.isFinite(input.pitcherMovement)
      ? clampNum(input.pitcherMovement, 20, 99)
      : LEAGUE_AVG_MOVEMENT;
  const moveFatigueDrop = 0.45 * totalVeloDrop + 0.55 * totalCtrlDrop;
  const effectiveMovement = clampNum(baseMovement - moveFatigueDrop, 20, 99);
  const pitcherMoveDelta = clampNum(
    (effectiveMovement - LEAGUE_AVG_MOVEMENT) / 35,
    -0.85,
    0.95,
  );

  // 4. Symmetric Home-Field Advantage (zero league-wide run inflation!)
  // Home team gets a modest symmetric edge both batting (+0.35*homeAdv) and pitching (+0.35*homeAdv)
  const homeSymEdge = clampNum(input.homeAdv, 0, 0.12) * 0.35;
  const batHomeMod = input.isHomeBatting ? homeSymEdge : -homeSymEdge * 0.5;
  const pitchHomeMod = !input.isHomeBatting ? homeSymEdge : -homeSymEdge * 0.5;

  // Center staff coaching modifiers around typical league staff grade (~62) so average clubs get ~0 net shift
  const hittingCoachAdj = input.isExhibition
    ? 0
    : clampNum((input.hittingCoachAvgMod ?? 0) - 0.0045, -0.012, 0.012);
  const pitchingCoachAdj = input.isExhibition
    ? 0
    : clampNum((input.pitchingCoachEdge ?? 0) - 0.02, -0.08, 0.08);

  // Handedness platoon split (+0.03 opposite-hand or switch hitter, -0.02 same-hand)
  const platoonBatter =
    input.batter ??
    (input.batterBats != null ? {bats: input.batterBats} : null);
  const platoonPitcher =
    input.pitcher ??
    (input.pitcherThrows != null ? {throws: input.pitcherThrows} : null);
  const platoonSplitMod = getPlatoonSplitMod(platoonBatter, platoonPitcher);

  // Cap total combined situational modifiers cleanly before computing probabilities
  const batSitMod = clampNum(
    (input.batterSituationalMod ?? 0) + batHomeMod + platoonSplitMod,
    -0.12,
    0.12,
  );
  const relStuffPen = relPen
    ? clampNum(relPen.stuffPenalty * fatigueMult, 0, 0.22)
    : 0;
  const pitchSitMod = clampNum(
    (input.pitcherSituationalMod ?? 0) +
      pitchHomeMod +
      pitchingCoachAdj * 0.5 -
      inGameFatiguePen -
      relStuffPen * 0.35,
    -0.26,
    0.1,
  );

  // 5. Strikeout Rate (K%): baseline ~23.0%, clamped strictly to [0.09, 0.42]
  const kProb = clampNum(
    0.23 +
      pitcherStuffDelta * 0.068 +
      pitcherCtrlDelta * 0.022 -
      batterConDelta * 0.062 +
      batterPwrDelta * 0.015 +
      pitchSitMod * 0.095 -
      batSitMod * 0.065,
    0.09,
    0.42,
  );

  // 6. Walk Rate (BB%): baseline ~7.9%, clamped strictly to [0.025, 0.165]
  const relWalkBonus = relPen
    ? clampNum(relPen.walkRateBonus * fatigueMult, 0, 0.036)
    : 0;
  const bbProb = clampNum(
    0.079 +
      batterEyeDelta * 0.024 -
      pitcherCtrlDelta * 0.032 -
      pitcherStuffDelta * 0.006 -
      pitchSitMod * 0.052 +
      batSitMod * 0.024 +
      relWalkBonus,
    0.025,
    0.165,
  );

  // 7. Hit-By-Pitch Rate (HBP%): baseline ~0.75%, clamped strictly to [0.002, 0.018]
  const hbpProb = computeCalibratedHbpProb(effectiveControl, relPen?.tier);

  // Symmetric ballpark HR & BABIP multipliers (default 1.0 when omitted/non-finite)
  const parkHrFactor =
    typeof input.parkHrFactor === 'number' && Number.isFinite(input.parkHrFactor)
      ? Math.max(0, input.parkHrFactor)
      : 1.0;
  const parkBabipFactor =
    typeof input.parkBabipFactor === 'number' &&
    Number.isFinite(input.parkBabipFactor)
      ? Math.max(0, input.parkBabipFactor)
      : 1.0;

  // 8. Home Run Rate (HR%): baseline ~3.20%, multiplied by parkHrFactor BEFORE clamp [0.006, 0.072]
  const relHrMult = relPen ? clampNum(relPen.hrMult, 1.0, 1.28) : 1.0;
  const hrProb = clampNum(
    0.032 *
      offenseEnv *
      (1 +
        batterPwrDelta * 0.52 -
        pitcherMoveDelta * 0.24 -
        pitcherStuffDelta * 0.12 +
        batSitMod * 0.45 -
        pitchSitMod * 0.35) *
      relHrMult *
      parkHrFactor,
    0.006,
    0.072,
  );

  // 9. Fair Balls in Play (excluding HR) & Calibrated BABIP [0.220, 0.365]
  // Guarantees >= 63.5% of all fair balls in play result in outs even in worst mismatch!
  const bipPoolProb = clampNum(1 - kProb - bbProb - hbpProb, 0.4, 0.88);
  const bipNonHrProb = Math.max(0.2, 1 - kProb - bbProb - hbpProb - hrProb);

  const babipEnvAdj = (offenseEnv - 1.0) * 0.055;
  const defBabipAdj = clampNum(input.fieldDefBabipModifier, -0.022, 0.032);
  const relHitBonus = relPen
    ? clampNum(relPen.hitRateBonus * fatigueMult, 0, 0.035)
    : 0;

  let babip = clampNum(
    (0.296 +
      babipEnvAdj +
      batterConDelta * 0.036 +
      batterSpeedDelta * 0.014 -
      pitcherStuffDelta * 0.022 -
      pitcherMoveDelta * 0.016 +
      batSitMod * 0.055 -
      pitchSitMod * 0.048 +
      hittingCoachAdj +
      defBabipAdj +
      relHitBonus) *
      parkBabipFactor,
    0.22,
    0.365,
  );

  let hitInPlayProb = bipNonHrProb * babip;

  // 10. Hard Overall Non-Out (On-Base) Cap <= 0.48 per PA
  // Mathematically prevents runaway 15–50 run innings under any circumstances!
  const totalNonOut = bbProb + hbpProb + hrProb + hitInPlayProb;
  if (totalNonOut > MAX_PA_ON_BASE_PROB) {
    const excess = totalNonOut - MAX_PA_ON_BASE_PROB;
    hitInPlayProb = Math.max(0.08, hitInPlayProb - excess);
    babip = clampNum(hitInPlayProb / bipNonHrProb, 0.22, 0.365);
  }

  // Final defensive normalization guard: ensure all explicit weights + implicit out-in-play stay strictly inside (0, 1)
  const totalAssigned = kProb + bbProb + hbpProb + hrProb + hitInPlayProb;
  if (totalAssigned > 0.96) {
    const excess = totalAssigned - 0.96;
    hitInPlayProb = Math.max(0.05, hitInPlayProb - excess);
    babip = clampNum(hitInPlayProb / bipNonHrProb, 0.22, 0.365);
  }

  return {
    kProb,
    bbProb,
    hbpProb,
    hrProb,
    hitInPlayProb,
    babip,
    bipPoolProb,
    effectiveVelo,
    effectiveControl,
    pitcherMoveDelta,
    batterSpeedDelta,
    batterPowerDelta: batterPwrDelta,
    platoonSplitMod,
  };
}

/**
 * Internal log-odds PA probability model accepting optional intercept overrides
 * without mutating any module-level state.
 */
function computeCalibratedPaProbsLogOdds(
  input: CalibratedPaInput,
  intercepts?: Partial<LogitIntercepts>,
): CalibratedPaProbs {
  const offenseEnv = clampNum(input.offenseEnv, 0.7, 1.4);
  const fatigueMult = clampNum(input.fatigueMult, 0.5, 1.5);
  const medScale = clampNum(input.medicalFatigueScale ?? 1.0, 0.72, 1.0);
  const relPen = input.relieverPenalties ?? null;

  // 1. In-game pitch-count fatigue penalty (strictly bounded so pitchers never collapse to 0!)
  const fatigueRatio = input.pitchesThrown / Math.max(12, input.pitchBudget);
  const rawInGameFatigue =
    Math.max(0, fatigueRatio - 0.72) * 0.28 * fatigueMult * medScale;
  const inGameFatiguePen = clampNum(rawInGameFatigue, 0, 0.16);

  // Additional capped effective rating drop when pitching past budget (max -10 SP / -6 RP)
  const overBudgetRatio = Math.max(0, fatigueRatio - 0.85);
  const inGameRatingDrop = clampNum(
    overBudgetRatio * (relPen ? 10 : 18) * fatigueMult * medScale,
    0,
    relPen ? 6 : 10,
  );

  // 2. Effective pitcher Velocity & Control with HARD effectiveness floor (>= 40 / >= 38)
  const rawVelo = clampNum(input.pitcherVelocity, 20, 99);
  const rawCtrl = clampNum(input.pitcherControl, 20, 99);
  const relVeloDrop = relPen
    ? clampNum(relPen.veloPenalty * fatigueMult, 0, 18)
    : 0;
  const relCtrlDrop = relPen
    ? clampNum(relPen.ctrlPenalty * fatigueMult, 0, 18)
    : 0;

  // Cap combined rating penalty at 18 pts max and enforce hard effectiveness floor!
  const totalVeloDrop = Math.min(18, relVeloDrop + inGameRatingDrop);
  const totalCtrlDrop = Math.min(18, relCtrlDrop + inGameRatingDrop);
  const effectiveVelo = clampNum(
    rawVelo - totalVeloDrop,
    MIN_EFFECTIVE_PITCHER_VELO,
    99,
  );
  const effectiveControl = clampNum(
    rawCtrl - totalCtrlDrop,
    MIN_EFFECTIVE_PITCHER_CTRL,
    99,
  );

  // 3. Symmetric rating deltas centered at TRUE league averages (~70 batter, ~68/67 pitcher)
  const batterConDelta = clampNum(
    (input.batterContact - LEAGUE_AVG_BATTER_CONTACT) / 35,
    -1.2,
    0.9,
  );
  const batterPwrDelta = clampNum(
    (input.batterPower - LEAGUE_AVG_BATTER_POWER) / 35,
    -1.2,
    0.9,
  );
  const batterEyeDelta = clampNum(
    (input.batterContact * 0.55 +
      input.batterPower * 0.45 -
      LEAGUE_AVG_BATTER_CONTACT) /
      35,
    -1.2,
    0.9,
  );
  const batterSpeedDelta = clampNum(
    (input.batterSpeed - LEAGUE_AVG_BATTER_SPEED) / 35,
    -1.2,
    1.0,
  );

  const pitcherStuffDelta = clampNum(
    (effectiveVelo - LEAGUE_AVG_PITCHER_VELO) / 35,
    -0.85,
    0.95,
  );
  const pitcherCtrlDelta = clampNum(
    (effectiveControl - LEAGUE_AVG_PITCHER_CTRL) / 35,
    -0.85,
    0.95,
  );
  const baseMovement = useDerivedMovementForDev
    ? 0.45 * rawVelo + 0.55 * rawCtrl
    : typeof input.pitcherMovement === 'number' &&
        Number.isFinite(input.pitcherMovement)
      ? clampNum(input.pitcherMovement, 20, 99)
      : LEAGUE_AVG_MOVEMENT;
  const moveFatigueDrop = 0.45 * totalVeloDrop + 0.55 * totalCtrlDrop;
  const effectiveMovement = clampNum(baseMovement - moveFatigueDrop, 20, 99);
  const pitcherMoveDelta = clampNum(
    (effectiveMovement - LEAGUE_AVG_MOVEMENT) / 35,
    -0.85,
    0.95,
  );

  // 4. Symmetric Home-Field Advantage (zero league-wide run inflation!)
  const homeSymEdge = clampNum(input.homeAdv, 0, 0.12) * 0.35;
  const batHomeMod = input.isHomeBatting ? homeSymEdge : -homeSymEdge * 0.5;
  const pitchHomeMod = !input.isHomeBatting ? homeSymEdge : -homeSymEdge * 0.5;

  // Center staff coaching modifiers around typical league staff grade (~62)
  const hittingCoachAdj = input.isExhibition
    ? 0
    : clampNum((input.hittingCoachAvgMod ?? 0) - 0.0045, -0.012, 0.012);
  const pitchingCoachAdj = input.isExhibition
    ? 0
    : clampNum((input.pitchingCoachEdge ?? 0) - 0.02, -0.08, 0.08);

  // Handedness platoon split (+0.03 opposite-hand or switch hitter, -0.02 same-hand)
  const platoonBatter =
    input.batter ??
    (input.batterBats != null ? {bats: input.batterBats} : null);
  const platoonPitcher =
    input.pitcher ??
    (input.pitcherThrows != null ? {throws: input.pitcherThrows} : null);
  const platoonSplitMod = getPlatoonSplitMod(platoonBatter, platoonPitcher);

  // Cap total combined situational modifiers cleanly before computing probabilities
  const batSitMod = clampNum(
    (input.batterSituationalMod ?? 0) + batHomeMod + platoonSplitMod,
    -0.12,
    0.12,
  );
  const relStuffPen = relPen
    ? clampNum(relPen.stuffPenalty * fatigueMult, 0, 0.22)
    : 0;
  const pitchSitMod = clampNum(
    (input.pitcherSituationalMod ?? 0) +
      pitchHomeMod +
      pitchingCoachAdj * 0.5 -
      inGameFatiguePen -
      relStuffPen * 0.35,
    -0.26,
    0.1,
  );

  // Times-Through-the-Order (TTO) familiarity logit & BABIP shifts (exact 0 when off or 1st pass)
  const ttoShifts = computeTtoShifts(
    input.timesFacedPitcher,
    input.ttoEffect,
    input.pitcherStaminaRating,
  );

  // 5. Strikeout Rate (K%) via log-odds: baseline ~23.0%, safety bounds [0.03, 0.55]
  const kIntercept = intercepts?.k ?? DEFAULT_K_LOGIT_INTERCEPT;
  const kLogit =
    kIntercept +
    pitcherStuffDelta * K_COEF_STUFF +
    pitcherCtrlDelta * K_COEF_CTRL -
    batterConDelta * K_COEF_BAT_CON +
    batterPwrDelta * K_COEF_BAT_PWR +
    pitchSitMod * K_COEF_PITCH_SIT -
    batSitMod * K_COEF_BAT_SIT +
    ttoShifts.kLogit;
  let kProb = clampNum(sigmoid(kLogit), 0.03, 0.55);

  // 6. Walk Rate (BB%) via log-odds: baseline ~7.9%, safety bounds [0.01, 0.30]
  const relWalkBonus = relPen
    ? clampNum(relPen.walkRateBonus * fatigueMult, 0, 0.036)
    : 0;
  const bbIntercept = intercepts?.bb ?? DEFAULT_BB_LOGIT_INTERCEPT;
  const bbLogit =
    bbIntercept +
    batterEyeDelta * BB_COEF_EYE -
    pitcherCtrlDelta * BB_COEF_CTRL -
    pitcherStuffDelta * BB_COEF_STUFF -
    pitchSitMod * BB_COEF_PITCH_SIT +
    batSitMod * BB_COEF_BAT_SIT +
    relWalkBonus / BB_LOGIT_SCALE +
    ttoShifts.bbLogit;
  let bbProb = clampNum(sigmoid(bbLogit), 0.01, 0.3);

  // 7. Hit-By-Pitch Rate (HBP%): baseline ~0.75%, clamped strictly to [0.002, 0.018]
  let hbpProb = computeCalibratedHbpProb(effectiveControl, relPen?.tier);

  // Symmetric ballpark HR & BABIP multipliers (default 1.0 when omitted/non-finite)
  const parkHrFactor =
    typeof input.parkHrFactor === 'number' && Number.isFinite(input.parkHrFactor)
      ? Math.max(0, input.parkHrFactor)
      : 1.0;
  const parkBabipFactor =
    typeof input.parkBabipFactor === 'number' &&
    Number.isFinite(input.parkBabipFactor)
      ? Math.max(0, input.parkBabipFactor)
      : 1.0;

  // 8. Home Run Rate (HR%) via log-odds: direct logit shifts + log multiplicative env terms,
  // safety bounds [0.002, 0.15]
  const relHrMult = relPen ? clampNum(relPen.hrMult, 1.0, 1.28) : 1.0;
  const hrIntercept = intercepts?.hr ?? DEFAULT_HR_LOGIT_INTERCEPT;
  const hrLogit =
    hrIntercept +
    batterPwrDelta * 0.52 -
    pitcherMoveDelta * 0.24 -
    pitcherStuffDelta * 0.12 +
    batSitMod * 0.45 -
    pitchSitMod * 0.35 +
    Math.log(Math.max(1e-6, parkHrFactor)) +
    Math.log(Math.max(1e-6, offenseEnv)) +
    Math.log(Math.max(1e-6, relHrMult)) +
    ttoShifts.hrLogit;
  let hrProb = clampNum(sigmoid(hrLogit), 0.002, 0.15);

  // 9. Joint non-BIP cap <= 0.85 guaranteeing >= 15% balls in play (bipNonHrProb >= 0.15)
  const nonBipSum = kProb + bbProb + hbpProb + hrProb;
  if (nonBipSum > 0.85) {
    const scale = 0.85 / nonBipSum;
    kProb *= scale;
    bbProb *= scale;
    hbpProb *= scale;
    hrProb *= scale;
  }

  // 10. Fair Balls in Play (excluding HR) & Calibrated BABIP [0.220, 0.365]
  // parkBabipFactor remains multiplicative BEFORE the existing BABIP clamps.
  const bipPoolProb = clampNum(1 - kProb - bbProb - hbpProb, 0.15, 0.96);
  const bipNonHrProb = Math.max(0.15, 1 - kProb - bbProb - hbpProb - hrProb);

  const babipEnvAdj = (offenseEnv - 1.0) * 0.055;
  const defBabipAdj = clampNum(input.fieldDefBabipModifier, -0.022, 0.032);
  const relHitBonus = relPen
    ? clampNum(relPen.hitRateBonus * fatigueMult, 0, 0.035)
    : 0;

  let babip = clampNum(
    (LOGODDS_BABIP_BASELINE +
      babipEnvAdj +
      batterConDelta * 0.036 +
      batterSpeedDelta * 0.014 -
      pitcherStuffDelta * 0.022 -
      pitcherMoveDelta * 0.016 +
      batSitMod * 0.055 -
      pitchSitMod * 0.048 +
      hittingCoachAdj +
      defBabipAdj +
      relHitBonus +
      ttoShifts.babip) *
      parkBabipFactor,
    0.22,
    0.365,
  );

  let hitInPlayProb = bipNonHrProb * babip;

  // 11. Hard Overall Non-Out (On-Base) Cap <= 0.48 per PA
  const totalNonOut = bbProb + hbpProb + hrProb + hitInPlayProb;
  if (totalNonOut > MAX_PA_ON_BASE_PROB) {
    const excess = totalNonOut - MAX_PA_ON_BASE_PROB;
    const minFloor = Math.min(0.08, hitInPlayProb);
    hitInPlayProb = Math.max(minFloor, hitInPlayProb - excess);
    babip = clampNum(hitInPlayProb / bipNonHrProb, 0.22, 0.365);
  }

  // Final defensive normalization guard: ensure all explicit weights + implicit out-in-play stay strictly inside (0, 1)
  const totalAssigned = kProb + bbProb + hbpProb + hrProb + hitInPlayProb;
  if (totalAssigned > 0.96) {
    const excess = totalAssigned - 0.96;
    const minFloor = Math.min(0.05, hitInPlayProb);
    hitInPlayProb = Math.max(minFloor, hitInPlayProb - excess);
    babip = clampNum(hitInPlayProb / bipNonHrProb, 0.22, 0.365);
  }

  return {
    kProb,
    bbProb,
    hbpProb,
    hrProb,
    hitInPlayProb,
    babip,
    bipPoolProb,
    effectiveVelo,
    effectiveControl,
    pitcherMoveDelta,
    batterSpeedDelta,
    batterPowerDelta: batterPwrDelta,
    platoonSplitMod,
  };
}

/**
 * Shared Plate Appearance outcome probability calculator used identically by
 * both `baseballEngine.ts` (background simulation) and `liveGameEngine.ts`
 * (live Game Day), using log-odds math for K, BB, and HR with realistic safety
 * bounds, a 0.85 joint non-BIP cap, and an overall <= 0.48 non-out ceiling.
 */
export function computeCalibratedPaProbs(
  input: CalibratedPaInput,
): CalibratedPaProbs {
  if (useLegacyPaModelOverride) return computeCalibratedPaProbsLegacy(input);
  return computeCalibratedPaProbsLogOdds(input);
}

/**
 * Pure iterative bisection solver for log-odds intercepts against a supplied
 * matchup sample. Evaluates final returned probabilities (after safety bounds
 * and the 0.85 joint cap) with zero global state mutations or roster reads.
 */
export function calibrateLogitIntercepts(matchups: CalibratedPaInput[]): {
  intercepts: LogitIntercepts;
  achieved: {k: number; bb: number; hr: number; hbp: number; babip: number};
  passes: number;
} {
  const current: LogitIntercepts = {
    k: DEFAULT_K_LOGIT_INTERCEPT,
    bb: DEFAULT_BB_LOGIT_INTERCEPT,
    hr: DEFAULT_HR_LOGIT_INTERCEPT,
  };

  if (!matchups || matchups.length === 0) {
    return {
      intercepts: current,
      achieved: {k: 0, bb: 0, hr: 0, hbp: 0, babip: 0},
      passes: 0,
    };
  }

  const n = matchups.length;

  const evalSingleMean = (
    metric: 'k' | 'bb' | 'hr',
    candidateIntercept: number,
  ): number => {
    const trial: LogitIntercepts = {...current, [metric]: candidateIntercept};
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const probs = computeCalibratedPaProbsLogOdds(matchups[i], trial);
      if (metric === 'k') sum += probs.kProb;
      else if (metric === 'bb') sum += probs.bbProb;
      else sum += probs.hrProb;
    }
    return sum / n;
  };

  const evalAllMeans = (
    intercepts: LogitIntercepts,
  ): {k: number; bb: number; hr: number; hbp: number; babip: number} => {
    let kSum = 0;
    let bbSum = 0;
    let hrSum = 0;
    let hbpSum = 0;
    let babipSum = 0;
    for (let i = 0; i < n; i++) {
      const probs = computeCalibratedPaProbsLogOdds(matchups[i], intercepts);
      kSum += probs.kProb;
      bbSum += probs.bbProb;
      hrSum += probs.hrProb;
      hbpSum += probs.hbpProb;
      babipSum += probs.babip;
    }
    return {
      k: kSum / n,
      bb: bbSum / n,
      hr: hrSum / n,
      hbp: hbpSum / n,
      babip: babipSum / n,
    };
  };

  const bisectMetric = (metric: 'k' | 'bb' | 'hr', target: number): number => {
    let low = CALIBRATION_BISECTION_LOW;
    let high = CALIBRATION_BISECTION_HIGH;
    for (let step = 0; step < CALIBRATION_BISECTION_STEPS; step++) {
      const mid = (low + high) * 0.5;
      const mean = evalSingleMean(metric, mid);
      if (mean < target) {
        low = mid;
      } else {
        high = mid;
      }
    }
    return (low + high) * 0.5;
  };

  let passes = 0;
  let achieved = evalAllMeans(current);

  for (let pass = 1; pass <= CALIBRATION_MAX_PASSES; pass++) {
    passes = pass;
    current.k = bisectMetric('k', BASELINE_K_PROB);
    current.bb = bisectMetric('bb', BASELINE_BB_PROB);
    current.hr = bisectMetric('hr', BASELINE_HR_PROB);
    achieved = evalAllMeans(current);

    if (
      Math.abs(achieved.k - BASELINE_K_PROB) <= CALIBRATION_TOLERANCE &&
      Math.abs(achieved.bb - BASELINE_BB_PROB) <= CALIBRATION_TOLERANCE &&
      Math.abs(achieved.hr - BASELINE_HR_PROB) <= CALIBRATION_TOLERANCE
    ) {
      break;
    }
  }

  console.debug('[PA LogOdds Calibration]', {
    sampleSize: n,
    passes,
    targets: {
      k: BASELINE_K_PROB,
      bb: BASELINE_BB_PROB,
      hr: BASELINE_HR_PROB,
    },
    intercepts: {
      k: Number(current.k.toFixed(6)),
      bb: Number(current.bb.toFixed(6)),
      hr: Number(current.hr.toFixed(6)),
    },
    pasteConstants: [
      `export const DEFAULT_K_LOGIT_INTERCEPT = ${current.k.toFixed(6)};`,
      `export const DEFAULT_BB_LOGIT_INTERCEPT = ${current.bb.toFixed(6)};`,
      `export const DEFAULT_HR_LOGIT_INTERCEPT = ${current.hr.toFixed(6)};`,
    ].join('\n'),
    achieved: {
      k: Number(achieved.k.toFixed(6)),
      bb: Number(achieved.bb.toFixed(6)),
      hr: Number(achieved.hr.toFixed(6)),
      hbp: Number(achieved.hbp.toFixed(6)),
      babip: Number(achieved.babip.toFixed(6)),
      kPct: `${(achieved.k * 100).toFixed(3)}%`,
      bbPct: `${(achieved.bb * 100).toFixed(3)}%`,
      hrPct: `${(achieved.hr * 100).toFixed(3)}%`,
      hbpPct: `${(achieved.hbp * 100).toFixed(3)}%`,
    },
  });

  return {
    intercepts: {...current},
    achieved,
    passes,
  };
}

// ============================================================================
// SHARED AI MERCY / SHELLED-PITCHER BULLPEN HOOK EVALUATOR
// ============================================================================

export interface PitchingHookInput {
  isStarter: boolean;
  isAllStar: boolean;
  inning: number;
  /** Fielding team lead (fieldingRuns - battingRuns) */
  leadMargin: number;
  outsRecorded: number;
  pitchesThrown: number;
  pitchBudget: number;
  runsAllowed: number;
  earnedRunsAllowed: number;
  inningRunsAllowed: number;
  inningBaserunnersAllowed: number;
  /** Reliever's entering carryover bullpen stamina (100 for SP / All-Star) */
  startingBullpenStamina: number;
  /** True when runner(s) are currently on 2nd or 3rd base */
  hasRisp: boolean;
  /** Total runners currently on base (0..3; falls back to hasRisp ? 1 : 0 when omitted) */
  runnersOnBase?: number;
  /** Strictly pre-PA batters faced by the current pitcher in this outing */
  battersFaced?: number;
  /** Manager grade (0..100) */
  managerGrade: number;
  /** Manager starter hook scale (0.84..1.14; lower = quicker hook, higher = slower hook) */
  starterHookScale: number;
}

export interface PitchingHookDecision {
  shouldPull: boolean;
  reason:
    | 'NONE'
    | 'SHELLED_ER'
    | 'SHELLED_INNING'
    | 'PITCH_LIMIT'
    | 'FATIGUED_RISP'
    | 'LATE_CLOSE_HOOK'
    | 'tto_3rd_pass'
    | 'RELIEVER_WORKLOAD';
}

/**
 * Evaluates mid-inning and between-inning pitching change hooks identically
 * across both `baseballEngine.ts` and `liveGameEngine.ts`:
 * - SP immediate pull: >= 5 ER (or >= 6 R), >= 4 baserunners in current inning,
 *   >= 3 runs in current inning, >= 105 pitches normally (up to 112–115 hard ceiling
 *   ONLY for a 0–1 run gem in innings 7–9), or fatigued with RISP in 6th+.
 * - RP/CL immediate pull: >= 3 runs in outing, >= 4 baserunners in current inning,
 *   >= 25 pitches when entering Tired/Gassed, >= 35–40 pitches when Fresh, or 2.0+ IP.
 */
export function evaluateAiPitchingHook(
  input: PitchingHookInput,
): PitchingHookDecision {
  if (input.isAllStar) {
    if (input.isStarter) {
      if (
        input.runsAllowed >= 3 ||
        input.inningBaserunnersAllowed >= 4 ||
        input.inningRunsAllowed >= 3
      ) {
        return {shouldPull: true, reason: 'SHELLED_INNING'};
      }
      if (input.outsRecorded >= 6 || input.pitchesThrown >= 34) {
        return {shouldPull: true, reason: 'PITCH_LIMIT'};
      }
      return {shouldPull: false, reason: 'NONE'};
    }
    if (
      input.runsAllowed >= 2 ||
      input.inningBaserunnersAllowed >= 3 ||
      input.inningRunsAllowed >= 2
    ) {
      return {shouldPull: true, reason: 'SHELLED_INNING'};
    }
    if (input.outsRecorded >= 3 || input.pitchesThrown >= 22) {
      return {shouldPull: true, reason: 'RELIEVER_WORKLOAD'};
    }
    return {shouldPull: false, reason: 'NONE'};
  }

  // --- STARTING PITCHER (SP) HOOKS ---
  if (input.isStarter) {
    // 1. Immediate shelled-pitcher meltdown hooks (game-level & single-inning!)
    if (input.earnedRunsAllowed >= 5 || input.runsAllowed >= 6) {
      return {shouldPull: true, reason: 'SHELLED_ER'};
    }
    if (input.inningBaserunnersAllowed >= 4 || input.inningRunsAllowed >= 3) {
      return {shouldPull: true, reason: 'SHELLED_INNING'};
    }

    // 2. Pitch count limit: normally pull at <= 105; allow up to 112–115 ONLY on a 0-1 run gem in 7th–9th!
    const isLateGem =
      input.inning >= 7 &&
      input.inning <= 9 &&
      input.runsAllowed <= 1 &&
      input.earnedRunsAllowed <= 1 &&
      input.inningBaserunnersAllowed <= 1;
    const rawScaledBudget =
      input.inning >= 6
        ? Math.round(input.pitchBudget * input.starterHookScale)
        : input.pitchBudget;
    const normalPitchLimit = clampNum(rawScaledBudget, 86, 105);
    const effectivePitchLimit = isLateGem
      ? clampNum(Math.max(normalPitchLimit + 7, 112), 112, 115)
      : normalPitchLimit;

    if (input.pitchesThrown >= effectivePitchLimit || input.pitchesThrown >= 115) {
      return {shouldPull: true, reason: 'PITCH_LIMIT'};
    }

    // 3. Fatigued in-game with runners in scoring position (RISP) in 6th+ inning
    const fatigueRatio = input.pitchesThrown / Math.max(15, normalPitchLimit);
    if (
      input.inning >= 6 &&
      input.hasRisp &&
      (fatigueRatio >= 0.86 || input.pitchesThrown >= 92)
    ) {
      return {shouldPull: true, reason: 'FATIGUED_RISP'};
    }

    // 4. Late-inning trouble / sharp manager hook
    const closeGame = Math.abs(input.leadMargin) <= 3;
    if (
      input.inning >= 7 &&
      (input.runsAllowed >= 4 || (closeGame && input.runsAllowed >= 3))
    ) {
      return {shouldPull: true, reason: 'LATE_CLOSE_HOOK'};
    }
    if (
      input.inning >= 6 &&
      closeGame &&
      input.managerGrade >= 68 &&
      (input.runsAllowed >= 3 ||
        input.pitchesThrown >= Math.round(normalPitchLimit * 0.92))
    ) {
      return {shouldPull: true, reason: 'LATE_CLOSE_HOOK'};
    }

    // 5. Third-Time-Through-the-Order (TTO) starter pull trigger (starters only)
    // Lower starterHookScale = quicker hook (e.g. 0.84 -> 16 BF); higher = slower hook (1.14 -> 20 BF).
    const hookScale = clampNum(
      Number.isFinite(input.starterHookScale) ? input.starterHookScale : 1.0,
      0.84,
      1.14,
    );
    const prePaBf =
      typeof input.battersFaced === 'number' &&
      Number.isFinite(input.battersFaced)
        ? input.battersFaced
        : 0;
    const ttoBfThreshold = clampNum(Math.round(18 * hookScale), 16, 20);
    if (prePaBf >= ttoBfThreshold) {
      const runnersOn =
        typeof input.runnersOnBase === 'number' &&
        Number.isFinite(input.runnersOnBase)
          ? input.runnersOnBase
          : input.hasRisp
            ? 1
            : 0;
      const ttoPitchThreshold = Math.round(
        input.pitchBudget * clampNum(0.84 * hookScale, 0.72, 0.94),
      );
      const ttoRunsThreshold = Math.max(2, Math.round(3 * hookScale));
      const isHighLeverageTraffic =
        runnersOn > 0 && Math.abs(input.leadMargin) <= 2;
      const isDominatingClean =
        input.runsAllowed <= 1 &&
        input.earnedRunsAllowed <= 1 &&
        runnersOn === 0;
      if (
        !isDominatingClean &&
        (input.pitchesThrown >= ttoPitchThreshold ||
          (input.runsAllowed >= ttoRunsThreshold &&
            input.pitchesThrown >= input.pitchBudget * 0.6) ||
          (isHighLeverageTraffic &&
            input.pitchesThrown >= input.pitchBudget * 0.75))
      ) {
        return {shouldPull: true, reason: 'tto_3rd_pass'};
      }
    }

    return {shouldPull: false, reason: 'NONE'};
  }

  // --- RELIEF PITCHER (RP / CL) HOOKS ---
  // 1. Immediate meltdown hooks (runs in outing OR single-inning traffic)
  if (input.runsAllowed >= 3) {
    return {shouldPull: true, reason: 'SHELLED_ER'};
  }
  if (input.inningBaserunnersAllowed >= 4 || input.inningRunsAllowed >= 3) {
    return {shouldPull: true, reason: 'SHELLED_INNING'};
  }

  // 2. Pitch count & workload caps (Tired/Gassed <= 25P; Fresh/Ready <= 35–40P; 2.0+ IP cap)
  const enteredFatigued = input.startingBullpenStamina < 65;
  const maxRelieverPitches = enteredFatigued
    ? Math.min(25, Math.max(14, input.pitchBudget))
    : clampNum(input.pitchBudget, 26, 38);

  if (input.pitchesThrown >= maxRelieverPitches || input.pitchesThrown >= 40) {
    return {shouldPull: true, reason: 'RELIEVER_WORKLOAD'};
  }
  // Standard RP/CL cap at 2.0 IP (6 outs), or 1.1+ IP (4 outs) once pitch count >= 22 or in tight games
  if (
    input.outsRecorded >= 6 ||
    (input.outsRecorded >= 4 &&
      (input.pitchesThrown >= 22 || Math.abs(input.leadMargin) <= 3))
  ) {
    return {shouldPull: true, reason: 'RELIEVER_WORKLOAD'};
  }

  return {shouldPull: false, reason: 'NONE'};
}

/**
 * Concise, non-intrusive status cue for the user's own active pitcher on Live Game Day
 * (keeps manual bullpen control in the user's hands while highlighting shelled/exhausted trouble).
 */
export function evaluateUserPitcherHookCue(params: {
  isStarter: boolean;
  isAllStar: boolean;
  pitchesThrown: number;
  pitchBudget: number;
  runsAllowed: number;
  earnedRunsAllowed: number;
  inningRunsAllowed: number;
  inningBaserunnersAllowed: number;
  fatigueStatus: 'Fresh' | 'Solid' | 'Tiring' | 'Exhausted';
}): {urgent: boolean; label: string; detail: string} | null {
  if (params.isAllStar) {
    if (params.runsAllowed >= 3 || params.pitchesThrown >= params.pitchBudget) {
      return {
        urgent: true,
        label: 'HOOK?',
        detail: 'All-Star pitcher reached showcase limit — bullpen ready!',
      };
    }
    return null;
  }

  if (params.isStarter) {
    if (params.earnedRunsAllowed >= 5 || params.runsAllowed >= 6) {
      return {
        urgent: true,
        label: 'SHELLED',
        detail: `Starter has allowed ${params.earnedRunsAllowed} ER (${params.runsAllowed} R) — consider calling the bullpen!`,
      };
    }
    if (params.inningBaserunnersAllowed >= 4 || params.inningRunsAllowed >= 3) {
      return {
        urgent: true,
        label: 'TROUBLE',
        detail: `Heavy inning traffic (${params.inningBaserunnersAllowed} baserunners, ${params.inningRunsAllowed} R this inning) — bullpen ready!`,
      };
    }
    if (params.pitchesThrown >= 105 || params.fatigueStatus === 'Exhausted') {
      return {
        urgent: true,
        label: 'EXHAUSTED',
        detail: `Starter at ${params.pitchesThrown} pitches (${params.fatigueStatus}) — consider a pitching change!`,
      };
    }
    return null;
  }

  // Relief pitcher cues
  if (params.runsAllowed >= 3) {
    return {
      urgent: true,
      label: 'SHELLED',
      detail: `Reliever has allowed ${params.runsAllowed} R — call to the bullpen!`,
    };
  }
  if (params.inningBaserunnersAllowed >= 4 || params.inningRunsAllowed >= 3) {
    return {
      urgent: true,
      label: 'TROUBLE',
      detail: `Reliever in a jam (${params.inningBaserunnersAllowed} baserunners this inning) — bullpen ready!`,
    };
  }
  if (params.pitchesThrown >= 35 || params.fatigueStatus === 'Exhausted') {
    return {
      urgent: true,
      label: 'GASSED',
      detail: `Reliever at ${params.pitchesThrown} pitches (${params.fatigueStatus}) — call to the bullpen!`,
    };
  }
  return null;
}
