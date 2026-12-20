import type {
  BullpenOption,
  Player,
  SeasonState,
  Team,
} from '../baseballTypes';
import {THEME} from '../constants';
import {getPlatoonSplitMod} from './paOutcomeModel';

// ============================================================================
// RELIEF PITCHER CARRYOVER STAMINA & FATIGUE SYSTEM
// ============================================================================

export type RelieverFreshnessTier = 'FRESH' | 'READY' | 'TIRED' | 'GASSED';

export interface RelieverFreshnessStatus {
  tier: RelieverFreshnessTier;
  label: 'Fresh' | 'Ready' | 'Tired' | 'Gassed';
  stamina: number; // 0..100
  color: string;
  bg: string;
  border: string;
  barColor: string;
}

const RELIEVER_OUTING_DRAIN_SCALE = 0.6;
const RELIEVER_RECOVERY_SCALE = 1.5;
const RELIEVER_IN_GAME_DRAIN_PER_PITCH = 0.9;

export interface RelieverFatiguePenalties {
  tier: RelieverFreshnessTier;
  veloPenalty: number; // rating points subtracted from velocity (0..18, hard-floored >= 40 in PA model)
  ctrlPenalty: number; // rating points subtracted from control (0..18, hard-floored >= 38 in PA model)
  stuffPenalty: number; // bounded situational stuff penalty (0..0.22)
  walkRateBonus: number; // bounded additive walk probability spike (0..0.036)
  hitRateBonus: number; // bounded additive BABIP / hard-contact spike (0..0.035)
  hrMult: number; // bounded multiplier on HR rate (1.0..1.28)
  injuryRiskMult: number; // 1.0 (Fresh) -> 1.8 (Tired) -> 3.2..4.0 (Gassed)
}

function clampNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function randBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function isRelieverOrBullpenArm(
  p: Pick<Player, 'role' | 'position' | 'rotationSlot'> | null | undefined,
): boolean {
  if (!p) return false;
  if (p.role === 'RP' || p.role === 'CL') return true;
  if (p.role === 'SP' && (p.rotationSlot === null || p.rotationSlot === undefined)) {
    return true;
  }
  return false;
}

export function isStrictReliever(
  p: Pick<Player, 'role' | 'position'> | null | undefined,
): boolean {
  if (!p) return false;
  return p.role === 'RP' || p.role === 'CL';
}

/**
 * Returns ANY pitcher's (SP, RP, or CL — Pro or Minors) persistent live stamina / freshness (0–100%).
 * Authoritatively reads `player.bullpenStamina`, preserving exact stamina across Pro <-> Minors
 * moves and SP <-> RP <-> CL role swaps without ever overwriting an SP's endurance rating.
 */
export function getPitcherStamina(
  p: Pick<Player, 'role' | 'stamina' | 'bullpenStamina'> | null | undefined,
): number {
  if (!p) return 100;
  if (typeof p.bullpenStamina === 'number' && Number.isFinite(p.bullpenStamina)) {
    return Math.round(clampNum(p.bullpenStamina, 0, 100));
  }
  if (p.role === 'RP' || p.role === 'CL') {
    if (typeof p.stamina === 'number' && Number.isFinite(p.stamina)) {
      return Math.round(clampNum(p.stamina, 0, 100));
    }
  }
  return 100;
}

/**
 * Sets ANY pitcher's persistent live stamina / freshness (0–100%).
 * Syncs `player.stamina` for RP/CL while preserving permanent SP endurance rating on `player.stamina`.
 */
export function setPitcherStamina(p: Player, value: number): void {
  const clamped = Math.round(clampNum(value, 0, 100));
  p.bullpenStamina = clamped;
  if (p.role === 'RP' || p.role === 'CL') {
    p.stamina = clamped;
  }
}

export function getRelieverStamina(
  p: Pick<Player, 'role' | 'stamina' | 'bullpenStamina'> | null | undefined,
): number {
  return getPitcherStamina(p);
}

export function setRelieverStamina(p: Player, value: number): void {
  setPitcherStamina(p, value);
}

/**
 * Maps a 0–100% relief stamina value to consistent status tiers & color tokens:
 * - 85–100%: Fresh (emerald)
 * - 65–84%:  Ready (cyan/sky)
 * - 40–64%:  Tired (amber)
 * - 0–39%:   Gassed (rose/crimson)
 */
export function getRelieverFreshnessStatus(
  stamina: number,
): RelieverFreshnessStatus {
  const s = Math.round(clampNum(Number.isFinite(stamina) ? stamina : 100, 0, 100));
  if (s >= 85) {
    return {
      tier: 'FRESH',
      label: 'Fresh',
      stamina: s,
      color: THEME.emerald,
      bg: THEME.emeraldSoft,
      border: THEME.emeraldBorder,
      barColor: '#10B981',
    };
  }
  if (s >= 65) {
    return {
      tier: 'READY',
      label: 'Ready',
      stamina: s,
      color: THEME.infoText,
      bg: THEME.infoBg,
      border: THEME.infoBorder,
      barColor: '#38BDF8',
    };
  }
  if (s >= 40) {
    return {
      tier: 'TIRED',
      label: 'Tired',
      stamina: s,
      color: THEME.gold,
      bg: THEME.goldSoft,
      border: THEME.goldBorder,
      barColor: '#F59E0B',
    };
  }
  return {
    tier: 'GASSED',
    label: 'Gassed',
    stamina: s,
    color: THEME.crimson,
    bg: THEME.crimsonSoft,
    border: THEME.crimsonBorder,
    barColor: '#F87171',
  };
}

/**
 * Computes effective in-game stuff/velocity/control penalties and injury risk
 * multipliers from a reliever's current effective stamina (0–100).
 */
export function computeRelieverFatiguePenalties(
  effectiveStamina: number,
): RelieverFatiguePenalties {
  const s = clampNum(Number.isFinite(effectiveStamina) ? effectiveStamina : 100, 0, 100);
  if (s >= 85) {
    return {
      tier: 'FRESH',
      veloPenalty: 0,
      ctrlPenalty: 0,
      stuffPenalty: 0,
      walkRateBonus: 0,
      hitRateBonus: 0,
      hrMult: 1.0,
      injuryRiskMult: 1.0,
    };
  }
  if (s >= 65) {
    const t = (85 - s) / 20; // 0..1 across Ready
    return {
      tier: 'READY',
      veloPenalty: Math.round(t * 2),
      ctrlPenalty: Math.round(t * 2),
      stuffPenalty: t * 0.03,
      walkRateBonus: t * 0.004,
      hitRateBonus: t * 0.004,
      hrMult: 1.0 + t * 0.03,
      injuryRiskMult: 1.0 + t * 0.18,
    };
  }
  if (s >= 40) {
    // Tired (40–64%): capped -8 to -11 effective rating penalty, noticeable BB/BABIP/HR risk & ~1.8x injury risk
    const t = (64 - s) / 24; // 0..1 across Tired
    return {
      tier: 'TIRED',
      veloPenalty: Math.round(8 + t * 3), // 8..11
      ctrlPenalty: Math.round(8 + t * 3), // 8..11
      stuffPenalty: 0.08 + t * 0.05, // 0.08..0.13
      walkRateBonus: 0.01 + t * 0.008, // +1.0%..+1.8% BB rate
      hitRateBonus: 0.01 + t * 0.008, // +10..+18 pts BABIP
      hrMult: 1.08 + t * 0.07, // +8%..+15% HR vulnerability
      injuryRiskMult: 1.65 + t * 0.35, // ~1.8x average
    };
  }
  // Gassed (0–39%): punishing yet strictly bounded -15 to -18 rating penalty (floored >= 38–40 in PA model), 3.2x..4.0x injury risk
  const t = (39 - s) / 39; // 0..1 across Gassed
  return {
    tier: 'GASSED',
    veloPenalty: Math.round(15 + t * 3), // 15..18 max
    ctrlPenalty: Math.round(15 + t * 3), // 15..18 max
    stuffPenalty: 0.15 + t * 0.07, // 0.15..0.22 max
    walkRateBonus: 0.022 + t * 0.014, // +2.2%..+3.6% walk spike
    hitRateBonus: 0.022 + t * 0.013, // +22..+35 pts BABIP spike
    hrMult: 1.16 + t * 0.12, // +16%..+28% HR rate
    injuryRiskMult: 3.2 + t * 0.8, // 3.2x..4.0x
  };
}

/**
 * Computes live effective in-game stamina for a reliever combining their
 * entering carryover freshness with pitches already thrown in the current game.
 */
export function computeInGameRelieverEffectiveStamina(
  startingBullpenStamina: number,
  pitchesThrownInGame: number,
  medicalFacilityLvl = 1,
): number {
  const medScale = Math.max(0.82, 1 - (medicalFacilityLvl - 1) * 0.035);
  const inGameDrain = pitchesThrownInGame * RELIEVER_IN_GAME_DRAIN_PER_PITCH * medScale;
  return clampNum(startingBullpenStamina - inGameDrain, 0, 100);
}

/**
 * Computes pitch budget for a relief appearance scaled from their entering
 * carryover bullpen stamina (0–100). Fresh relievers get ~30–36P; Ready ~25–30P;
 * Tired ~18–24P (<= 25P); Gassed ~14–18P.
 */
export function computeRelieverPitchBudget(
  bullpenStamina: number,
  isAllStar: boolean,
): number {
  if (isAllStar) return 22;
  const s = clampNum(bullpenStamina, 0, 100);
  if (s >= 85) return Math.round(30 + ((s - 85) / 15) * 6); // 30..36
  if (s >= 65) return Math.round(25 + ((s - 65) / 20) * 5); // 25..30
  if (s >= 40) return Math.round(18 + ((s - 40) / 25) * 6); // 18..24
  return Math.round(14 + (s / 40) * 4); // 14..18
}

/**
 * Calculates and applies multi-day carryover stamina drain after a relief outing
 * (in either simulated or live Game Day games).
 * - Light outing (~10–14P, Day 1): drains ~18–26% (leaves ~74–82% Ready, NOT 100%)
 * - Normal outing (~15–24P, Day 1): drains ~28–42% (leaves ~58–72%)
 * - Heavy outing (25–30+P, Day 1): drains ~48–68% (leaves Tired / Gassed)
 * - Back-to-back (2nd consecutive day): extra -15 to -22% drain
 * - 3+ consecutive days: extra -28 to -40% drain (pushes straight into Gassed)
 */
export function applyRelieverOutingFatigue(
  player: Player,
  pitchesThrown: number,
  dayIndex: number,
  medicalFacilityLvl = 1,
): {
  staminaBefore: number;
  staminaAfter: number;
  drainApplied: number;
  consecutiveDays: number;
  enteredStatus: RelieverFreshnessTier;
} {
  const staminaBefore = getRelieverStamina(player);
  const enteredStatus = getRelieverFreshnessStatus(staminaBefore).tier;

  // Idempotency guard: never double-drain if already recorded on this exact dayIndex
  if (player.lastPitchedDay === dayIndex) {
    return {
      staminaBefore,
      staminaAfter: staminaBefore,
      drainApplied: 0,
      consecutiveDays: player.consecutiveDaysPitched ?? 1,
      enteredStatus,
    };
  }

  const safePitches = Math.max(1, Math.round(pitchesThrown));
  const prevDay =
    typeof player.lastPitchedDay === 'number' && Number.isFinite(player.lastPitchedDay)
      ? player.lastPitchedDay
      : -99;
  const prevConsec =
    typeof player.consecutiveDaysPitched === 'number' &&
    Number.isFinite(player.consecutiveDaysPitched)
      ? player.consecutiveDaysPitched
      : 0;
  const consecutiveDays = prevDay === dayIndex - 1 ? prevConsec + 1 : 1;

  // 1. Pitch-count drain curve
  let pitchDrain: number;
  if (safePitches <= 14) {
    // 10–14 pitches -> ~18–26% (scales smoothly below 10 pitches down to 12%)
    pitchDrain =
      safePitches < 10
        ? Math.max(12, Math.round(safePitches * 1.85))
        : Math.round(18 + ((safePitches - 10) / 4) * 8);
  } else if (safePitches <= 24) {
    // 15–24 pitches -> ~28–42%
    pitchDrain = Math.round(28 + ((safePitches - 15) / 9) * 14);
  } else {
    // 25–30+ pitches -> ~48–68%+ (capped at 76%)
    pitchDrain = Math.min(76, Math.round(48 + (safePitches - 25) * 3.35));
  }

  // 2. Consecutive-day penalty
  let consecPenalty = 0;
  if (consecutiveDays === 2) {
    // Back-to-back days: additional -15 to -22% drain
    consecPenalty = Math.min(22, 15 + Math.round(safePitches / 4));
  } else if (consecutiveDays >= 3) {
    // 3+ consecutive days: additional -28 to -40% drain
    consecPenalty = Math.min(
      40,
      28 + Math.round(safePitches / 3) + (consecutiveDays - 3) * 4,
    );
  }

  // Subtle medical facility cushion (up to -8% drain at Lv 6 so fatigue stays genuine)
  const medScale = Math.max(0.92, 1 - (medicalFacilityLvl - 1) * 0.016);
  const totalDrain = Math.round((pitchDrain + consecPenalty) * medScale * RELIEVER_OUTING_DRAIN_SCALE);
  const staminaAfter = Math.round(clampNum(staminaBefore - totalDrain, 0, 100));

  // Update rolling 3-day pitch log
  const existingLog = Array.isArray(player.recentPitchLog)
    ? player.recentPitchLog.filter(
        (entry) =>
          entry &&
          typeof entry.dayIndex === 'number' &&
          dayIndex - entry.dayIndex >= 0 &&
          dayIndex - entry.dayIndex <= 2 &&
          entry.dayIndex !== dayIndex,
      )
    : [];
  existingLog.push({dayIndex, pitches: safePitches});
  player.recentPitchLog = existingLog;
  player.recentPitches3d = existingLog.reduce((sum, e) => sum + e.pitches, 0);

  player.lastPitchedDay = dayIndex;
  player.lastOutingPitches = safePitches;
  player.consecutiveDaysPitched = consecutiveDays;
  player.restDays = 0;
  setPitcherStamina(player, staminaAfter);

  return {
    staminaBefore,
    staminaAfter,
    drainApplied: staminaBefore - staminaAfter,
    consecutiveDays,
    enteredStatus,
  };
}

/**
 * Calculates and applies persistent 0%–100% stamina depletion after a Starting Pitcher
 * appearance (both simulated and live Game Day games):
 * - ~0.78–0.83 stamina drained per pitch (plus slight extra drain past 85 pitches + IP load),
 *   so a normal 90–105P / 6–7 IP start leaves an SP around 15%–28% (Gassed/Tired),
 *   a 60–75P outing leaves them around 40%–52% (Tired), and a quick 20–35P outing drains ~20%–32%.
 * - Seamlessly consistent if a pitcher is later moved between SP, RP, and CL roles!
 */
export function applyStarterOutingFatigue(
  player: Player,
  pitchesThrown: number,
  outsRecorded: number,
  dayIndex: number,
  medicalFacilityLvl = 1,
): {
  staminaBefore: number;
  staminaAfter: number;
  drainApplied: number;
  consecutiveDays: number;
  enteredStatus: RelieverFreshnessTier;
} {
  const staminaBefore = getPitcherStamina(player);
  const enteredStatus = getRelieverFreshnessStatus(staminaBefore).tier;

  // Idempotency guard: never double-drain if already recorded on this exact dayIndex
  if (player.lastPitchedDay === dayIndex) {
    return {
      staminaBefore,
      staminaAfter: staminaBefore,
      drainApplied: 0,
      consecutiveDays: player.consecutiveDaysPitched ?? 1,
      enteredStatus,
    };
  }

  const safePitches = Math.max(1, Math.round(pitchesThrown));
  const safeOuts = Math.max(0, Math.round(outsRecorded));
  const prevDay =
    typeof player.lastPitchedDay === 'number' &&
    Number.isFinite(player.lastPitchedDay)
      ? player.lastPitchedDay
      : -99;
  const prevConsec =
    typeof player.consecutiveDaysPitched === 'number' &&
    Number.isFinite(player.consecutiveDaysPitched)
      ? player.consecutiveDaysPitched
      : 0;
  const consecutiveDays = prevDay === dayIndex - 1 ? prevConsec + 1 : 1;

  // Endurance subtly scales drain rate (~0.77/pitch for high-endurance workhorses up to ~0.83/pitch)
  const endurance =
    player.role === 'SP' &&
    typeof player.stamina === 'number' &&
    Number.isFinite(player.stamina)
      ? clampNum(player.stamina, 45, 98)
      : 74;
  const ratePerPitch = clampNum(0.835 - ((endurance - 55) / 43) * 0.06, 0.77, 0.84);

  const basePitchDrain = safePitches * ratePerPitch;
  const highPitchExtra = safePitches > 85 ? (safePitches - 85) * 0.32 : 0;
  const ipFatigueExtra = safeOuts >= 18 ? (safeOuts - 17) * 0.35 : 0;
  const consecPenalty = consecutiveDays >= 2 ? 12 + (consecutiveDays - 2) * 8 : 0;

  // Subtle medical facility cushion (up to -6% drain at Lv 6)
  const medScale = Math.max(0.94, 1 - (medicalFacilityLvl - 1) * 0.012);
  const totalDrain = Math.round(
    (basePitchDrain + highPitchExtra + ipFatigueExtra + consecPenalty) * medScale,
  );
  const staminaAfter = Math.round(clampNum(staminaBefore - totalDrain, 0, 100));

  // Update rolling 3-day pitch log
  const existingLog = Array.isArray(player.recentPitchLog)
    ? player.recentPitchLog.filter(
        (entry) =>
          entry &&
          typeof entry.dayIndex === 'number' &&
          dayIndex - entry.dayIndex >= 0 &&
          dayIndex - entry.dayIndex <= 2 &&
          entry.dayIndex !== dayIndex,
      )
    : [];
  existingLog.push({dayIndex, pitches: safePitches});
  player.recentPitchLog = existingLog;
  player.recentPitches3d = existingLog.reduce((sum, e) => sum + e.pitches, 0);

  player.lastPitchedDay = dayIndex;
  player.lastOutingPitches = safePitches;
  player.consecutiveDaysPitched = consecutiveDays;
  player.restDays = 0;
  setPitcherStamina(player, staminaAfter);

  return {
    staminaBefore,
    staminaAfter,
    drainApplied: staminaBefore - staminaAfter,
    consecutiveDays,
    enteredStatus,
  };
}

function recoverSinglePitcherAfterDay(
  p: Player,
  dayIndex: number,
  trainLvl: number,
  facilityBonus: number,
): void {
  const isPitcher =
    p.role === 'SP' ||
    p.role === 'RP' ||
    p.role === 'CL' ||
    p.position === 'SP' ||
    p.position === 'RP' ||
    p.position === 'CL';
  if (!isPitcher) return;

  // Refresh rolling 3-day pitch log relative to current dayIndex
  if (Array.isArray(p.recentPitchLog)) {
    p.recentPitchLog = p.recentPitchLog.filter(
      (entry) =>
        entry &&
        typeof entry.dayIndex === 'number' &&
        dayIndex - entry.dayIndex >= 0 &&
        dayIndex - entry.dayIndex <= 2,
    );
    p.recentPitches3d = p.recentPitchLog.reduce(
      (sum, e) => sum + e.pitches,
      0,
    );
  } else {
    p.recentPitchLog = [];
    p.recentPitches3d = 0;
  }

  // If this pitcher pitched TODAY (dayIndex), NO off-day recovery!
  if (p.lastPitchedDay === dayIndex) {
    return;
  }

  // Full non-pitching calendar day: reset consecutive streak and advance restDays
  p.consecutiveDaysPitched = 0;
  const bonusRest =
    trainLvl > 1 && Math.random() < (trainLvl - 1) * 0.1 ? 1 : 0;
  p.restDays = Math.min(5, (p.restDays ?? 0) + 1 + bonusRest);

  const cur = getPitcherStamina(p);
  if (cur < 100) {
    let rec: number;
    if (p.role === 'SP') {
      // Starting Pitchers recover ~+22% to +25% per rest day so 4 days rest in a 5-man rotation
      // brings a 15%–28% drained SP smoothly back to 95%–100% Fresh!
      rec = randBetween(22, 25) + Math.min(2, facilityBonus);
    } else {
      const lastPitches = p.lastOutingPitches ?? 0;
      const recent3d = p.recentPitches3d ?? 0;
      if (lastPitches >= 25 || recent3d >= 40 || cur < 40) {
        // Heavy outing / multi-day stretch / Gassed: slower +18..+24% recovery
        rec = randBetween(18, 24) + Math.min(2, facilityBonus);
      } else if (lastPitches >= 15) {
        // Moderate outing (15–24P): standard +25..+32% recovery
        rec = randBetween(25, 32) + Math.min(2, facilityBonus);
      } else {
        // Light outing (<=14P): faster +35..+45% recovery
        rec = randBetween(35, 45) + facilityBonus;
      }
    }
    if (p.role !== 'SP') rec *= RELIEVER_RECOVERY_SCALE;
    const next = Math.round(clampNum(cur + rec, 0, 100));
    setPitcherStamina(p, next);
    if (next >= 100) {
      p.lastOutingPitches = 0;
    }
  }
}

/**
 * Full natural calendar-day rest recovery for EVERY pitcher (SP, RP, CL) across BOTH
 * Pro (`team.roster`) AND Minor League (`team.minorRoster`) who did NOT pitch on `dayIndex`.
 * - Never instantaneously resets Minor League pitchers to 100% — rest progresses strictly
 *   and naturally as calendar days pass!
 * - Resets `consecutiveDaysPitched = 0` on any non-pitching calendar day.
 */
export function recoverRelieversAfterDay(
  teams: Record<string, Team>,
  dayIndex: number,
): void {
  Object.values(teams).forEach((team) => {
    const trainLvl = team.ballparkState?.facilities?.training ?? 1;
    const medLvl = team.ballparkState?.facilities?.medical ?? 1;
    const facilityBonus =
      trainLvl >= 5 || medLvl >= 5 ? 3 : trainLvl >= 3 || medLvl >= 3 ? 1 : 0;

    for (const p of team.roster ?? []) {
      recoverSinglePitcherAfterDay(p, dayIndex, trainLvl, facilityBonus);
    }

    // Re-sort bullpen immediately so recovered arms rise above tired arms
    syncTeamBullpenOrder(team);

    // Run identical natural daily calendar rest recovery for Minor League pitchers (NO instant 100% reset!)
    for (const mp of team.minorRoster ?? []) {
      recoverSinglePitcherAfterDay(mp, dayIndex, trainLvl, facilityBonus);
    }
  });
}

/**
 * Cleanly resets every pitcher's carryover bullpen stamina & consecutive-day
 * tracking back to 100% Fresh (used on All-Star Break, Offseason, New Season).
 */
export function resetAllBullpenStamina(teams: Record<string, Team>): void {
  Object.values(teams).forEach((team) => {
    for (const p of [...(team.roster ?? []), ...(team.minorRoster ?? [])]) {
      const isPitcher = p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
      if (!isPitcher) continue;
      p.bullpenStamina = 100;
      if (p.role === 'RP' || p.role === 'CL') {
        p.stamina = 100;
      }
      p.consecutiveDaysPitched = 0;
      p.lastPitchedDay = -99;
      p.lastOutingPitches = 0;
      p.recentPitches3d = 0;
      p.recentPitchLog = [];
      p.restDays = 5;
    }
    syncTeamBullpenOrder(team);
  });
}

/**
 * Backward-compatible hydration for existing saves so zero legacy saves break.
 * Legacy relievers who previously stored endurance attributes (28–66) in `stamina`
 * are cleanly initialized to 100% Fresh (or scaled gently if restDays === 0/1)
 * with explicit workload defaults (`consecutiveDaysPitched: 0`, `lastPitchedDay: -99`, etc.).
 */
export function hydrateBullpenStaminaOnPlayer(
  p: Player,
  currentDayIndex = 0,
): boolean {
  const isPitcher =
    p.role === 'SP' ||
    p.role === 'RP' ||
    p.role === 'CL' ||
    p.position === 'SP' ||
    p.position === 'RP' ||
    p.position === 'CL';
  if (!isPitcher) return false;

  let touched = false;
  if (
    typeof p.bullpenStamina !== 'number' ||
    !Number.isFinite(p.bullpenStamina)
  ) {
    // Legacy save migration: default ONLY truly missing/undefined values cleanly to 100
    const initFresh = 100;
    p.bullpenStamina = initFresh;
    if (p.role === 'RP' || p.role === 'CL') {
      p.stamina = initFresh;
    }
    touched = true;
  } else {
    p.bullpenStamina = Math.round(clampNum(p.bullpenStamina, 0, 100));
    if (p.role === 'RP' || p.role === 'CL') {
      p.stamina = p.bullpenStamina;
    }
  }

  if (
    typeof p.consecutiveDaysPitched !== 'number' ||
    !Number.isFinite(p.consecutiveDaysPitched)
  ) {
    p.consecutiveDaysPitched = 0;
    touched = true;
  } else {
    p.consecutiveDaysPitched = Math.max(0, Math.round(p.consecutiveDaysPitched));
  }

  if (
    typeof p.lastPitchedDay !== 'number' ||
    !Number.isFinite(p.lastPitchedDay)
  ) {
    p.lastPitchedDay = -99;
    touched = true;
  }

  if (
    typeof p.lastOutingPitches !== 'number' ||
    !Number.isFinite(p.lastOutingPitches)
  ) {
    p.lastOutingPitches = 0;
    touched = true;
  } else {
    p.lastOutingPitches = Math.max(0, Math.round(p.lastOutingPitches));
  }

  if (!Array.isArray(p.recentPitchLog)) {
    p.recentPitchLog = [];
    touched = true;
  } else {
    p.recentPitchLog = p.recentPitchLog.filter(
      (e) =>
        e &&
        typeof e.dayIndex === 'number' &&
        typeof e.pitches === 'number' &&
        Number.isFinite(e.dayIndex) &&
        Number.isFinite(e.pitches) &&
        currentDayIndex - e.dayIndex <= 3,
    );
  }

  if (
    typeof p.recentPitches3d !== 'number' ||
    !Number.isFinite(p.recentPitches3d)
  ) {
    p.recentPitches3d = p.recentPitchLog.reduce((s, e) => s + e.pitches, 0);
    touched = true;
  }

  return touched;
}

export function hydrateSeasonBullpenFatigue(state: SeasonState): SeasonState {
  const dayIdx = state.currentDayIndex ?? 0;
  Object.values(state.teams ?? {}).forEach((team) => {
    team.roster?.forEach((p) => hydrateBullpenStaminaOnPlayer(p, dayIdx));
    team.minorRoster?.forEach((p) => hydrateBullpenStaminaOnPlayer(p, dayIdx));
    syncTeamBullpenOrder(team);
  });
  state.freeAgents?.forEach((p) => hydrateBullpenStaminaOnPlayer(p, dayIdx));
  state.draft?.prospects?.forEach((p) =>
    hydrateBullpenStaminaOnPlayer(p, dayIdx),
  );
  return state;
}

// ============================================================================
// UNIFIED TOP-DOWN FRESHNESS & LEVERAGE BULLPEN SELECTION (ENGINE + LIVE)
// ============================================================================

export interface LeverageIndexInput {
  inning: number;
  leadMargin: number; // pitching team's lead (positive = ahead, negative = trailing, 0 = tied)
  outs: number; // 0, 1, or 2
  runnersOn: number; // 0, 1, 2, or 3 (number of baserunners currently on base)
}

/**
 * Pure, zero-allocation baseball Leverage Index estimator clamped to [0.1, 3.0].
 * Scales realistically by inning (early low, 7th–9th+ high), score margin (tied/1–2
 * run games highest; 4+ run blowouts <= 0.5), and base-out traffic (more runners
 * and fewer outs raise leverage; bases loaded 2 outs in close late games stays very high).
 */
export function computeLeverageIndex(input: LeverageIndexInput): number {
  const inn = Number.isFinite(input.inning)
    ? Math.max(1, Math.floor(input.inning))
    : 1;
  const absMargin = Number.isFinite(input.leadMargin)
    ? Math.abs(input.leadMargin)
    : 0;
  const outs = Number.isFinite(input.outs)
    ? Math.max(0, Math.min(2, Math.floor(input.outs)))
    : 0;
  const runners = Number.isFinite(input.runnersOn)
    ? Math.max(0, Math.min(3, Math.floor(input.runnersOn)))
    : 0;

  let inningMult: number;
  if (inn <= 1) inningMult = 0.58;
  else if (inn === 2) inningMult = 0.62;
  else if (inn === 3) inningMult = 0.68;
  else if (inn === 4) inningMult = 0.76;
  else if (inn === 5) inningMult = 0.88;
  else if (inn === 6) inningMult = 1.04;
  else if (inn === 7) inningMult = 1.28;
  else if (inn === 8) inningMult = 1.56;
  else if (inn === 9) inningMult = 1.88;
  else inningMult = 2.15;

  let marginMult: number;
  if (absMargin === 0) marginMult = 1.18;
  else if (absMargin === 1) marginMult = 1.1;
  else if (absMargin === 2) marginMult = 0.9;
  else if (absMargin === 3) marginMult = 0.64;
  else if (absMargin === 4) marginMult = 0.26;
  else if (absMargin === 5) marginMult = 0.18;
  else marginMult = 0.12;

  let baseOutMult: number;
  if (runners === 0) {
    baseOutMult = outs === 0 ? 0.92 : outs === 1 ? 0.84 : 0.74;
  } else if (runners === 1) {
    baseOutMult = outs === 0 ? 1.22 : outs === 1 ? 1.12 : 0.96;
  } else if (runners === 2) {
    baseOutMult = outs === 0 ? 1.5 : outs === 1 ? 1.42 : 1.22;
  } else {
    baseOutMult = outs === 0 ? 1.78 : outs === 1 ? 1.74 : 1.62;
  }

  return clampNum(inningMult * marginMult * baseOutMult, 0.1, 3.0);
}

export interface TopDownRelieverCandidate {
  id: string;
  role: Player['role'];
  overall?: number;
  bullpenStamina: number; // 0..100
  consecutiveDaysPitched: number;
  throws?: 'L' | 'R';
  restDays?: number;
  rotationSlot?: number | null;
  bullpenSlot?: number | null;
  used?: boolean;
  injured?: boolean;
}

export type TopDownBullpenCandidate = TopDownRelieverCandidate;

export interface TopDownBullpenSelectionContext {
  inning: number;
  /** Fielding team lead (fieldingRuns - battingRuns). Positive = leading. */
  leadMargin: number;
  /** Pitcher IDs who have already entered this game (starter + all prior relievers). */
  usedPitcherIds?: ReadonlySet<string>;
  /** Next 1–3 due-up batters (index 0 = immediate batter, 1 = on-deck, 2 = in-the-hole). */
  upcomingBatters?: ReadonlyArray<Pick<Player, 'bats'>>;
  /** True when making a mid-inning pitching change (outs > 0 or runners on base). */
  isMidInning?: boolean;
  /** Current outs in the half-inning (0, 1, or 2). */
  outs?: number;
  /** Number of baserunners currently on base (0, 1, 2, or 3). */
  runnersOn?: number;
  /** Precomputed leverage index (0.1–3.0); computed on demand when omitted. */
  leverage?: number;
  /** Manager bullpen IQ (0–1, from computeStaffModifiers().highLeverageBullpenIq). */
  managerIq?: number;
  /** Immediate due-up batter handedness ('L' | 'R' | 'S') for high-leverage platoon bonus. */
  batterBats?: 'L' | 'R' | 'S';
  /** Optional RNG hook defaulting to Math.random for deterministic testing/self-checks. */
  rng?: () => number;
}

const UPCOMING_BATTER_WEIGHTS = [1.5, 1.0, 0.7] as const;

/**
 * Evaluates how favorably a reliever's throwing hand (`throws`) matches up
 * against the next 1–3 due-up batters (weighted highest on the immediate batter).
 * Sums `-getPlatoonSplitMod(batter, reliever)` across the pocket and awards a
 * lefty-specialist priority bonus when a LHP faces 2+ left-handed bats.
 */
export function computeRelieverPlatoonMatchupScore(
  reliever: Pick<Player, 'throws'> | {throws?: Player['throws']},
  upcomingBatters?: ReadonlyArray<Pick<Player, 'bats'>>,
  isMidInning = false,
): number {
  if (!upcomingBatters || upcomingBatters.length === 0) return 0;

  const pocket = upcomingBatters.slice(0, 3);
  const relieverPitcher: Pick<Player, 'throws'> = {
    throws: reliever.throws === 'L' ? 'L' : 'R',
  };

  let weightedPitcherEdge = 0;
  let leftyBatCount = 0;
  for (let i = 0; i < pocket.length; i++) {
    const batter = pocket[i];
    const w = UPCOMING_BATTER_WEIGHTS[i] ?? 0.7;
    // Negate batter platoon mod so same-hand (-0.02) becomes +0.02 for pitcher
    weightedPitcherEdge += w * -getPlatoonSplitMod(batter, relieverPitcher);
    const normalizedBats =
      typeof batter?.bats === 'string'
        ? batter.bats.trim().toUpperCase()
        : 'R';
    if (normalizedBats === 'L') {
      leftyBatCount += 1;
    }
  }

  // Scale onto a ~[-19, +13] score matching stamina/OVR scales cleanly
  const scale = isMidInning ? 210 : 175;
  let score = weightedPitcherEdge * scale;

  // Clear lefty-specialist priority bonus whenever facing 2+ left-handed hitters in the 3-batter pocket
  if (relieverPitcher.throws === 'L' && leftyBatCount >= 2) {
    score += isMidInning ? 14 : 10;
  }

  return score;
}

/**
 * Deterministic freshness comparator matching the Roster Bullpen display order:
 *  1. Current stamina/freshness descending (100% Fresh at top -> 0% Gassed at bottom)
 *  2. Fewer consecutive days pitched ascending (0d before 1d before 2d)
 *  3. Overall rating descending
 *  4. Player ID ascending
 */
export function compareRelieversByFreshnessDesc(
  a: Pick<
    TopDownRelieverCandidate,
    'id' | 'overall' | 'bullpenStamina' | 'consecutiveDaysPitched'
  >,
  b: Pick<
    TopDownRelieverCandidate,
    'id' | 'overall' | 'bullpenStamina' | 'consecutiveDaysPitched'
  >,
): number {
  const aStam = Number.isFinite(a.bullpenStamina)
    ? Math.round(clampNum(a.bullpenStamina, 0, 100))
    : 100;
  const bStam = Number.isFinite(b.bullpenStamina)
    ? Math.round(clampNum(b.bullpenStamina, 0, 100))
    : 100;
  if (bStam !== aStam) return bStam - aStam;

  const aConsec = Number.isFinite(a.consecutiveDaysPitched)
    ? a.consecutiveDaysPitched
    : 0;
  const bConsec = Number.isFinite(b.consecutiveDaysPitched)
    ? b.consecutiveDaysPitched
    : 0;
  if (aConsec !== bConsec) return aConsec - bConsec;

  const aOvr =
    typeof a.overall === 'number' && Number.isFinite(a.overall)
      ? a.overall
      : 70;
  const bOvr =
    typeof b.overall === 'number' && Number.isFinite(b.overall)
      ? b.overall
      : 70;
  if (bOvr !== aOvr) return bOvr - aOvr;
  return a.id.localeCompare(b.id);
}

/**
 * Unified, deterministic top-down AI relief pitcher selector used identically by
 * both `baseballEngine.ts` (background simulation) and `liveGameEngine.ts` (live Game Day):
 *  - Strictly excludes IL (injured) pitchers, active rotation SP1–SP5, and every pitcher
 *    who has already appeared in the current game (`usedPitcherIds` / `used === true`).
 *  - Save Situation (9th+ inning with 1–3 run lead): deploys designated active `CL` when
 *    unused and >= 60% stamina (or >= 45% non-gassed when no >= 75% RP is fresher or CL < 2 straight days).
 *  - Outside save situations: SKIPS designated `CL` and walks active `RP` list strictly top-down:
 *      * Tier 1: Very first unused active `RP` from top with stamina >= 60% (100% before 85% before 75% before 60%).
 *      * Tier 2: Unused healthy `CL` emergency fallback ONLY if zero unused `RP`s have >= 60% stamina
 *        (and CL >= 60% OR zero unused `RP`s remain at all).
 *      * Tier 3: Highest-stamina unused active reliever from remaining < 60% arms.
 *      * Tier 4: Returns `null` if every active bullpen arm has already pitched (caller keeps current pitcher).
 */
export function selectNextRelieverTopDown<T extends TopDownRelieverCandidate>(
  candidates: readonly T[],
  ctx: TopDownBullpenSelectionContext,
): T | null {
  if (!candidates || candidates.length === 0) return null;

  const isInActiveRotation = (c: T): boolean =>
    c.role === 'SP' &&
    typeof c.rotationSlot === 'number' &&
    c.rotationSlot >= 1 &&
    c.rotationSlot <= 5;

  // Rule 1: Exclude IL pitchers, active SP1–SP5 rotation starters, and already-pitched arms
  const eligible = candidates.filter(
    (c) =>
      !c.injured &&
      !isInActiveRotation(c) &&
      !c.used &&
      !ctx.usedPitcherIds?.has(c.id),
  );
  if (eligible.length === 0) return null;

  const closers = eligible
    .filter((c) => c.role === 'CL')
    .sort(compareRelieversByFreshnessDesc);
  const designatedCloser = closers[0] ?? null;
  const extraClosers = closers.slice(1);
  const sortedRps = [
    ...eligible.filter((c) => c.role !== 'CL'),
    ...extraClosers,
  ].sort(compareRelieversByFreshnessDesc);

  // Rule 2: Save Situation Check (9th inning+ with a lead of 1–3 runs)
  const isSaveSituation =
    ctx.inning >= 9 && ctx.leadMargin >= 1 && ctx.leadMargin <= 3;

  if (isSaveSituation && designatedCloser) {
    const clStam = Number.isFinite(designatedCloser.bullpenStamina)
      ? designatedCloser.bullpenStamina
      : 100;
    const clConsec = designatedCloser.consecutiveDaysPitched ?? 0;
    const hasFresherRp75 = sortedRps.some((rp) => rp.bullpenStamina >= 75);
    if (
      clStam >= 60 ||
      (clStam >= 45 && (!hasFresherRp75 || clConsec < 2))
    ) {
      return designatedCloser;
    }
  }

  // Rule 3 — Tier 1 (Preferred — Fresh/Ready): unused RPs with stamina >= 60%
  // Never pulls a Tired/Gassed (<60%) or IL arm ahead of a Fresh/Ready arm!
  const readyRps = sortedRps.filter((rp) => rp.bullpenStamina >= 60);
  if (readyRps.length > 0) {
    if (readyRps.length === 1) {
      return readyRps[0];
    }

    // Leverage- & Manager-IQ-gated preferred-tier re-ranking (strictly within stamina >= 60% arms)
    if (
      typeof ctx.managerIq === 'number' &&
      Number.isFinite(ctx.managerIq) &&
      ctx.managerIq > 0
    ) {
      const leverage =
        typeof ctx.leverage === 'number' && Number.isFinite(ctx.leverage)
          ? ctx.leverage
          : ctx.inning != null && ctx.leadMargin != null
            ? computeLeverageIndex({
                inning: ctx.inning,
                leadMargin: ctx.leadMargin,
                outs: ctx.outs ?? 0,
                runnersOn: ctx.runnersOn ?? 0,
              })
            : 1.0;

      const iq = clampNum(ctx.managerIq, 0, 1);

      if (leverage >= 1.5) {
        const roll = (ctx.rng ?? Math.random)();
        if (roll < iq) {
          const rawBats = ctx.batterBats ?? ctx.upcomingBatters?.[0]?.bats;
          const normalizedBats =
            typeof rawBats === 'string'
              ? rawBats.trim().toUpperCase()
              : undefined;
          let bestCand = readyRps[0];
          let bestScore = -Infinity;
          for (let i = 0; i < readyRps.length; i++) {
            const rp = readyRps[i];
            const ovr =
              typeof rp.overall === 'number' && Number.isFinite(rp.overall)
                ? rp.overall
                : 70;
            const stam = Number.isFinite(rp.bullpenStamina)
              ? clampNum(rp.bullpenStamina, 60, 100)
              : 100;
            const freshnessBonus = ((stam - 60) / 40) * 4;
            // Same-side pitcher platoon advantage (+3.5 OVR-equivalent); switch hitters ('S') get 0
            const platoonBonus =
              (normalizedBats === 'L' || normalizedBats === 'R') &&
              rp.throws === normalizedBats
                ? 3.5
                : 0;
            const score = ovr + freshnessBonus + platoonBonus;
            if (
              score > bestScore + 1e-6 ||
              (Math.abs(score - bestScore) <= 1e-6 &&
                compareRelieversByFreshnessDesc(rp, bestCand) < 0)
            ) {
              bestScore = score;
              bestCand = rp;
            }
          }
          return bestCand;
        }
        // Failed IQ roll: keep exact freshness-ordered first candidate
        return readyRps[0];
      }

      if (leverage <= 0.6) {
        const roll = (ctx.rng ?? Math.random)();
        if (roll < iq) {
          let bestCand = readyRps[0];
          let bestScore = -Infinity;
          for (let i = 0; i < readyRps.length; i++) {
            const rp = readyRps[i];
            const ovr =
              typeof rp.overall === 'number' && Number.isFinite(rp.overall)
                ? rp.overall
                : 70;
            const stam = Number.isFinite(rp.bullpenStamina)
              ? clampNum(rp.bullpenStamina, 60, 100)
              : 100;
            const freshnessBonus = ((stam - 60) / 40) * 3;
            const score = -ovr + freshnessBonus;
            if (
              score > bestScore + 1e-6 ||
              (Math.abs(score - bestScore) <= 1e-6 &&
                compareRelieversByFreshnessDesc(rp, bestCand) < 0)
            ) {
              bestScore = score;
              bestCand = rp;
            }
          }
          return bestCand;
        }
        // Failed IQ roll: keep exact freshness-ordered first candidate
        return readyRps[0];
      }
      // Medium leverage (0.6 < leverage < 1.5): completely unchanged!
    }

    const hasMatchupContext = Boolean(
      ctx.upcomingBatters && ctx.upcomingBatters.length > 0,
    );
    if (!hasMatchupContext) {
      return readyRps[0];
    }

    const scoreReadyRp = (rp: T): number => {
      const stam = Number.isFinite(rp.bullpenStamina)
        ? clampNum(rp.bullpenStamina, 0, 100)
        : 100;
      const consec = Number.isFinite(rp.consecutiveDaysPitched)
        ? rp.consecutiveDaysPitched
        : 0;
      const ovr =
        typeof rp.overall === 'number' && Number.isFinite(rp.overall)
          ? rp.overall
          : 70;
      const matchupScore = computeRelieverPlatoonMatchupScore(
        rp,
        ctx.upcomingBatters,
        Boolean(ctx.isMidInning),
      );
      return stam - consec * 4 + ovr * 0.25 + matchupScore;
    };

    const rankedReady = [...readyRps].sort((a, b) => {
      const scoreDiff = scoreReadyRp(b) - scoreReadyRp(a);
      if (Math.abs(scoreDiff) > 0.001) return scoreDiff;
      return compareRelieversByFreshnessDesc(a, b);
    });
    return rankedReady[0];
  }

  // Rule 3 — Tier 2 (CL Emergency Fallback): ONLY when zero unused RPs have >= 60% stamina
  if (
    designatedCloser &&
    (designatedCloser.bullpenStamina >= 60 || sortedRps.length === 0)
  ) {
    return designatedCloser;
  }

  // Rule 3 — Tier 3 (Tired/Gassed Unused Reliever Fallback): highest-stamina unused active arm
  const remaining = [
    ...sortedRps,
    ...(designatedCloser ? [designatedCloser] : []),
  ].sort((a, b) => {
    const freshDiff = compareRelieversByFreshnessDesc(a, b);
    if (freshDiff !== 0) return freshDiff;
    if (ctx.upcomingBatters && ctx.upcomingBatters.length > 0) {
      const mDiff =
        computeRelieverPlatoonMatchupScore(
          b,
          ctx.upcomingBatters,
          Boolean(ctx.isMidInning),
        ) -
        computeRelieverPlatoonMatchupScore(
          a,
          ctx.upcomingBatters,
          Boolean(ctx.isMidInning),
        );
      if (Math.abs(mDiff) > 0.001) return mDiff;
    }
    const aCl = a.role === 'CL' ? 1 : 0;
    const bCl = b.role === 'CL' ? 1 : 0;
    return isSaveSituation ? bCl - aCl : aCl - bCl;
  });

  return remaining[0] ?? null;
}

/**
 * Returns true when an AI manager should hand the ball to an unused designated Closer (`CL`)
 * entering the 9th+ inning of a 1–3 run save situation after a non-closer reliever has
 * already recorded at least 1.0 IP (3+ outs).
 */
export function shouldBringInCloserForSave<T extends TopDownRelieverCandidate>(
  candidates: readonly T[],
  ctx: {
    isStarter: boolean;
    currentPitcherRole: Player['role'];
    currentOutsRecorded: number;
    inning: number;
    leadMargin: number;
    usedPitcherIds?: ReadonlySet<string>;
  },
): boolean {
  if (ctx.isStarter || ctx.currentPitcherRole === 'CL') return false;
  if (ctx.currentOutsRecorded < 3) return false;
  if (ctx.inning < 9 || ctx.leadMargin < 1 || ctx.leadMargin > 3) return false;
  const pick = selectNextRelieverTopDown(candidates, {
    inning: ctx.inning,
    leadMargin: ctx.leadMargin,
    usedPitcherIds: ctx.usedPitcherIds,
  });
  return Boolean(pick && pick.role === 'CL');
}

export interface AiRelieverCandidate extends TopDownRelieverCandidate {
  restDays: number;
}

/**
 * Backward-compatible wrapper delegating directly to `selectNextRelieverTopDown`.
 */
export function pickSmartAiReliever<T extends AiRelieverCandidate>(
  available: T[],
  ctx: {
    inning: number;
    leadMargin: number;
    highLeverageIq?: number;
    managerGrade?: number;
    usedPitcherIds?: ReadonlySet<string>;
  },
): T | null {
  return selectNextRelieverTopDown(available, {
    inning: ctx.inning,
    leadMargin: ctx.leadMargin,
    usedPitcherIds: ctx.usedPitcherIds,
    managerIq: ctx.highLeverageIq,
  });
}

// ============================================================================
// DEV-ONLY BULLPEN LEVERAGE & MANAGER IQ SELF-CHECK (1,000-ROLL VERIFICATION)
// ============================================================================

export interface BullpenLeverageSelfCheckBucket {
  counts: Record<string, number>;
  percentages: Record<string, string>;
}

export interface BullpenLeverageSelfCheckResult {
  rolls: number;
  highLeverageSpot: LeverageIndexInput & {leverage: number};
  lowLeverageSpot: LeverageIndexInput & {leverage: number};
  highLeverageVsRhb: {
    iq025: BullpenLeverageSelfCheckBucket;
    iq100: BullpenLeverageSelfCheckBucket;
  };
  highLeverageVsLhb: {
    iq025: BullpenLeverageSelfCheckBucket;
    iq100: BullpenLeverageSelfCheckBucket;
  };
  highLeverageVsShb: {
    iq100: BullpenLeverageSelfCheckBucket;
  };
  lowLeverageBlowout: {
    iq025: BullpenLeverageSelfCheckBucket;
    iq100: BullpenLeverageSelfCheckBucket;
  };
}

declare global {
  interface Window {
    __runBullpenLeverageSelfCheck?: (
      rolls?: number,
    ) => BullpenLeverageSelfCheckResult;
  }
}

let hasScheduledBullpenLeverageSelfCheck = false;

/**
 * Lightweight dev-only self-check running 1,000 rolls against one fixed preferred-tier
 * candidate list (`rp_freshest`, `rp_setup_rhp`, `rp_setup_lhp`, `rp_mopup`) to verify:
 *  - High leverage (`LI >= 1.5`) at `managerIq = 0.25` vs `1.0`
 *  - Handedness platoon shift (`rp_setup_lhp` beats `rp_setup_rhp` vs LHB, loses vs RHB/SHB)
 *  - Low leverage blowout (`LI <= 0.6`) protecting top arms with `rp_mopup`
 */
export function runBullpenLeverageSelfCheck(
  rolls = 1000,
  rng?: () => number,
): BullpenLeverageSelfCheckResult {
  const safeRolls = Math.max(1, Math.round(rolls));
  const fixedCandidates: readonly TopDownRelieverCandidate[] = [
    {
      id: 'rp_freshest',
      role: 'RP',
      overall: 71,
      bullpenStamina: 98,
      consecutiveDaysPitched: 0,
      throws: 'R',
    },
    {
      id: 'rp_setup_rhp',
      role: 'RP',
      overall: 85,
      bullpenStamina: 74,
      consecutiveDaysPitched: 0,
      throws: 'R',
    },
    {
      id: 'rp_setup_lhp',
      role: 'RP',
      overall: 83,
      bullpenStamina: 76,
      consecutiveDaysPitched: 0,
      throws: 'L',
    },
    {
      id: 'rp_mopup',
      role: 'RP',
      overall: 64,
      bullpenStamina: 92,
      consecutiveDaysPitched: 0,
      throws: 'R',
    },
  ];

  const highSpot: LeverageIndexInput = {
    inning: 8,
    leadMargin: 1,
    outs: 1,
    runnersOn: 2,
  };
  const highLeverage = Number(computeLeverageIndex(highSpot).toFixed(3));

  const lowSpot: LeverageIndexInput = {
    inning: 8,
    leadMargin: 5,
    outs: 1,
    runnersOn: 0,
  };
  const lowLeverage = Number(computeLeverageIndex(lowSpot).toFixed(3));

  const runBatch = (
    spot: LeverageIndexInput,
    leverage: number,
    managerIq: number,
    batterBats: 'L' | 'R' | 'S',
  ): BullpenLeverageSelfCheckBucket => {
    const counts: Record<string, number> = {
      rp_freshest: 0,
      rp_setup_rhp: 0,
      rp_setup_lhp: 0,
      rp_mopup: 0,
    };
    for (let i = 0; i < safeRolls; i++) {
      const picked = selectNextRelieverTopDown(fixedCandidates, {
        inning: spot.inning,
        leadMargin: spot.leadMargin,
        outs: spot.outs,
        runnersOn: spot.runnersOn,
        leverage,
        managerIq,
        batterBats,
        rng,
      });
      if (picked) {
        counts[picked.id] = (counts[picked.id] ?? 0) + 1;
      }
    }
    const percentages: Record<string, string> = {};
    for (const [id, count] of Object.entries(counts)) {
      percentages[id] = `${((count / safeRolls) * 100).toFixed(1)}%`;
    }
    return {counts, percentages};
  };

  const result: BullpenLeverageSelfCheckResult = {
    rolls: safeRolls,
    highLeverageSpot: {...highSpot, leverage: highLeverage},
    lowLeverageSpot: {...lowSpot, leverage: lowLeverage},
    highLeverageVsRhb: {
      iq025: runBatch(highSpot, highLeverage, 0.25, 'R'),
      iq100: runBatch(highSpot, highLeverage, 1.0, 'R'),
    },
    highLeverageVsLhb: {
      iq025: runBatch(highSpot, highLeverage, 0.25, 'L'),
      iq100: runBatch(highSpot, highLeverage, 1.0, 'L'),
    },
    highLeverageVsShb: {
      iq100: runBatch(highSpot, highLeverage, 1.0, 'S'),
    },
    lowLeverageBlowout: {
      iq025: runBatch(lowSpot, lowLeverage, 0.25, 'R'),
      iq100: runBatch(lowSpot, lowLeverage, 1.0, 'R'),
    },
  };

  console.debug('[Bullpen Leverage Self-Check]', result);
  return result;
}

/**
 * Lazily schedules `runBullpenLeverageSelfCheck()` ONCE via `setTimeout(..., 0)`
 * and exposes `window.__runBullpenLeverageSelfCheck` without blocking startup.
 */
export function scheduleBullpenLeverageSelfCheckOnce(): void {
  if (typeof window !== 'undefined') {
    window.__runBullpenLeverageSelfCheck = (rolls?: number) =>
      runBullpenLeverageSelfCheck(rolls);
  }
  if (hasScheduledBullpenLeverageSelfCheck) return;
  hasScheduledBullpenLeverageSelfCheck = true;
  setTimeout(() => {
    runBullpenLeverageSelfCheck(1000);
  }, 0);
}

if (typeof window !== 'undefined') {
  window.__runBullpenLeverageSelfCheck = (rolls?: number) =>
    runBullpenLeverageSelfCheck(rolls);
}

/**
 * Formats a concise human-readable workload subtitle for a reliever
 * (e.g., "Pitched 2 straight · 29P", "Last outing: 18P", or "Rested").
 */
export function formatRelieverWorkloadNote(
  p: Pick<
    Player | BullpenOption,
    'consecutiveDaysPitched' | 'lastOutingPitches' | 'recentPitches3d' | 'restDays'
  > & {bullpenStamina?: number; stamina?: number; role?: Player['role']},
): string {
  const consec = p.consecutiveDaysPitched ?? 0;
  const lastP = p.lastOutingPitches ?? 0;
  const recent3d = p.recentPitches3d ?? 0;
  const stam =
    typeof p.bullpenStamina === 'number'
      ? p.bullpenStamina
      : (p.stamina ?? 100);

  if (p.role === 'SP') {
    const rest = typeof p.restDays === 'number' ? p.restDays : 5;
    if (stam >= 85) return rest >= 4 ? 'Fully Rested' : `${rest}d Rest · Ready`;
    if (lastP > 0) {
      return rest === 0
        ? `Pitched today (${lastP}P)`
        : `${rest}d Rest · Recovering (${lastP}P last)`;
    }
    return rest === 0 ? 'Pitched today' : `${rest}d Rest · Recovering`;
  }

  if (consec >= 2) {
    const pNote = recent3d > 0 ? ` (${recent3d}P/3d)` : lastP > 0 ? ` (${lastP}P)` : '';
    return `Pitched ${consec} straight${pNote}`;
  }
  if (consec === 1 && lastP > 0) {
    return `Pitched yest. (${lastP}P)`;
  }
  if (stam < 85 && lastP > 0) {
    return `Recovering (${lastP}P last)`;
  }
  if (stam < 85 && recent3d > 0) {
    return `Recovering (${recent3d}P/3d)`;
  }
  return 'Rested';
}

/**
 * Dynamically orders a bullpen pitching list for display & selection:
 *  1. Active (non-IL) designated Closer (`CL`) pinned at the very top.
 *  2. Active (non-IL) relief pitchers (`RP`, plus any non-rotation `SP·LR` arms)
 *     sorted by current carryover `stamina` descending (`100%` Fresh -> `Ready` -> `Tired` -> `0%` Gassed),
 *     with deterministic tie-breakers (`customTieBreak` if provided, then `overall` desc, then `id` asc).
 *  3. Injured (`IL`) relievers (including an injured `CL`) pushed cleanly to the bottom beneath all active arms.
 */
export function sortBullpenByFreshness(
  bullpen: Player[],
  customTieBreak?: (a: Player, b: Player) => number,
): Player[] {
  const isInj = (p: Player): boolean =>
    Boolean(p?.injury && p.injury.daysRemaining > 0);
  const bucketOf = (p: Player): number => {
    if (isInj(p)) return 2;
    if (p.role === 'CL') return 0;
    return 1;
  };

  return [...bullpen].sort((a, b) => {
    const aBucket = bucketOf(a);
    const bBucket = bucketOf(b);
    if (aBucket !== bBucket) return aBucket - bBucket;

    if (aBucket !== 2) {
      const stamDiff = getRelieverStamina(b) - getRelieverStamina(a);
      if (stamDiff !== 0) return stamDiff;

      const consecDiff =
        (a.consecutiveDaysPitched ?? 0) - (b.consecutiveDaysPitched ?? 0);
      if (consecDiff !== 0) return consecDiff;
    } else {
      const clDiff = (a.role === 'CL' ? 0 : 1) - (b.role === 'CL' ? 0 : 1);
      if (clDiff !== 0) return clDiff;
    }

    if (customTieBreak) {
      const customDiff = customTieBreak(a, b);
      if (customDiff !== 0) return customDiff;
    }

    if (b.overall !== a.overall) return b.overall - a.overall;
    return a.id.localeCompare(b.id);
  });
}

const MAX_ACTIVE_ROTATION_COUNT = 5;

function isTeamPitcherRole(p: Player | null | undefined): boolean {
  if (!p) return false;
  return (
    p.role === 'SP' ||
    p.role === 'RP' ||
    p.role === 'CL' ||
    p.position === 'SP' ||
    p.position === 'RP' ||
    p.position === 'CL'
  );
}

/**
 * Dynamically re-sorts a club's underlying bullpen pitcher order inside `team.roster`
 * AND updates `bullpenSlot` (1..M) immediately after every game or recovery tick:
 *  - Active Starting Rotation `SP1–SP5` stay untouched in their rotation slots.
 *  - Active (non-IL) `CL` is pinned first, active `RP` / `SP·LR` arms are strictly
 *    ordered descending by live freshness (`100% Fresh` -> `0% Gassed`, breaking ties
 *    by fewer consecutive days pitched -> `overall` desc -> `id` asc), and `IL` arms
 *    move cleanly to the bottom.
 */
export function syncTeamBullpenOrder(team: Team | null | undefined): void {
  if (!team || !Array.isArray(team.roster) || team.roster.length === 0) return;

  const allPitchers = team.roster.filter((p) => isTeamPitcherRole(p));
  const allSps = allPitchers.filter((p) => p.role === 'SP');

  const rotationIdSet = new Set<string>();
  const slottedSps = allSps
    .filter(
      (p) =>
        typeof p.rotationSlot === 'number' &&
        p.rotationSlot >= 1 &&
        p.rotationSlot <= MAX_ACTIVE_ROTATION_COUNT,
    )
    .sort(
      (a, b) =>
        (a.rotationSlot ?? 99) - (b.rotationSlot ?? 99) ||
        b.overall - a.overall ||
        a.id.localeCompare(b.id),
    );
  for (const sp of slottedSps) {
    if (rotationIdSet.size >= MAX_ACTIVE_ROTATION_COUNT) break;
    rotationIdSet.add(sp.id);
  }
  if (rotationIdSet.size < MAX_ACTIVE_ROTATION_COUNT) {
    const unslottedSps = allSps
      .filter((p) => !rotationIdSet.has(p.id))
      .sort(
        (a, b) =>
          (a.rotationSlot ?? 99) - (b.rotationSlot ?? 99) ||
          b.overall - a.overall ||
          a.id.localeCompare(b.id),
      );
    for (const sp of unslottedSps) {
      if (rotationIdSet.size >= MAX_ACTIVE_ROTATION_COUNT) break;
      rotationIdSet.add(sp.id);
    }
  }

  const bullpenIdSet = new Set<string>();
  const bullpenRaw: Player[] = [];
  for (const p of allPitchers) {
    if (!rotationIdSet.has(p.id)) {
      bullpenIdSet.add(p.id);
      bullpenRaw.push(p);
    }
  }
  if (bullpenRaw.length === 0) return;

  const sortedBullpen = sortBullpenByFreshness(bullpenRaw);
  sortedBullpen.forEach((p, idx) => {
    p.rotationSlot = null;
    p.bullpenSlot = idx + 1;
  });

  // Physically align the bullpen entries inside team.roster to the live freshness order
  let bpIdx = 0;
  for (let i = 0; i < team.roster.length; i++) {
    if (bullpenIdSet.has(team.roster[i].id)) {
      team.roster[i] = sortedBullpen[bpIdx++];
    }
  }
}
