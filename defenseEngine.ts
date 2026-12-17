import type {
  DefensiveAssignments,
  DefensiveFitEvaluation,
  DefensiveFitStatus,
  FieldPosition,
  LiveFielderInfo,
  LiveTeamDefenseSnapshot,
  Player,
  Position,
  SeasonState,
  Team,
} from './baseballTypes';
import {partitionPitchingStaff} from './utils/rosterLegality';

// ============================================================================
// CONSTANTS & FIELD POSITION METADATA
// ============================================================================

export const FIELD_POSITIONS: FieldPosition[] = [
  'C',
  '1B',
  '2B',
  '3B',
  'SS',
  'LF',
  'CF',
  'RF',
  'DH',
];

export const ACTIVE_FIELD_POSITIONS: Exclude<FieldPosition, 'DH'>[] = [
  'C',
  '1B',
  '2B',
  '3B',
  'SS',
  'LF',
  'CF',
  'RF',
];

export const FIELD_POSITION_LABELS: Record<FieldPosition | 'P', string> = {
  C: 'Catcher',
  '1B': 'First Base',
  '2B': 'Second Base',
  '3B': 'Third Base',
  SS: 'Shortstop',
  LF: 'Left Field',
  CF: 'Center Field',
  RF: 'Right Field',
  DH: 'Designated Hitter',
  P: 'Pitcher',
};

// Position weights for computing overall Team Effective Defense (premium spots weigh higher)
const POSITION_DEFENSE_WEIGHTS: Record<Exclude<FieldPosition, 'DH'> | 'P', number> = {
  C: 1.35,
  SS: 1.45,
  CF: 1.3,
  '2B': 1.15,
  '3B': 1.05,
  RF: 0.92,
  LF: 0.85,
  '1B': 0.78,
  P: 0.55,
};

export const BASELINE_ERROR_RATE = 0.017;

// ============================================================================
// INTERNAL PURE HELPERS (NO EXTERNAL ENGINE IMPORTS = ZERO CYCLES)
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hashStr32(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function isPitcherPlayer(p: Pick<Player, 'role' | 'position'>): boolean {
  return (
    p.role === 'SP' ||
    p.role === 'RP' ||
    p.role === 'CL' ||
    p.position === 'SP' ||
    p.position === 'RP' ||
    p.position === 'CL'
  );
}

function isInjuredLocal(p: Player | null | undefined): boolean {
  return Boolean(p?.injury && p.injury.daysRemaining > 0);
}

function shortPlayerName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length < 2) return fullName;
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}

function extractLastName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length < 2) return fullName;
  return parts[parts.length - 1];
}

// ============================================================================
// 1. POSITION-WEIGHTED DEFENSIVE RATING GENERATION & HYDRATION
// ============================================================================

interface PositionDefenseSpec {
  mean: number;
  std: number;
  min: number;
  max: number;
}

const POSITION_DEFENSE_SPECS: Record<Position, PositionDefenseSpec> = {
  SS: {mean: 75, std: 10, min: 44, max: 98},
  CF: {mean: 74, std: 10, min: 44, max: 98},
  C: {mean: 73, std: 10, min: 42, max: 98},
  '2B': {mean: 71, std: 10, min: 40, max: 97},
  '3B': {mean: 68, std: 11, min: 38, max: 96},
  RF: {mean: 65, std: 12, min: 34, max: 95},
  LF: {mean: 62, std: 12, min: 30, max: 94},
  '1B': {mean: 60, std: 13, min: 28, max: 92},
  DH: {mean: 46, std: 11, min: 22, max: 76},
  SP: {mean: 56, std: 10, min: 28, max: 86},
  RP: {mean: 54, std: 10, min: 26, max: 84},
  CL: {mean: 55, std: 10, min: 28, max: 85},
};

function randGaussian(mean: number, std: number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return mean + z * std;
}

/**
 * Generates a realistic position-weighted defensive rating (20-99) for newly created
 * PLB, Minor League, Free Agent, or Draft prospect players.
 */
export function generatePositionWeightedDefense(
  position: Position,
  tierBonus = 0,
  speed = 60,
  level: 'PLB' | 'MILB' | 'DRAFT' | 'FA' = 'PLB',
): number {
  const spec = POSITION_DEFENSE_SPECS[position] ?? POSITION_DEFENSE_SPECS.LF;
  const levelOffset = level === 'DRAFT' ? -8 : level === 'MILB' ? -6 : 0;
  const speedLink =
    position === 'CF' || position === 'SS' || position === 'LF' || position === 'RF'
      ? (speed - 62) * 0.18
      : position === '2B'
        ? (speed - 60) * 0.12
        : 0;
  const raw = randGaussian(
    spec.mean + tierBonus * 0.6 + levelOffset + speedLink,
    spec.std,
  );
  return Math.round(clamp(raw, Math.max(20, spec.min - (level === 'PLB' ? 0 : 6)), spec.max));
}

/**
 * Deterministic fallback defensive rating for legacy saved players in localStorage.
 * Preserves existing save progress without ever resetting rosters or stats.
 */
export function deriveDefaultDefense(player: Player): number {
  const spec =
    POSITION_DEFENSE_SPECS[player.position] ?? POSITION_DEFENSE_SPECS.LF;
  const h1 = hashStr32(`${player.id}|defense|a`);
  const h2 = hashStr32(`${player.id}|defense|b`);
  // Triangular distribution centered on 0 in [-1, 1]
  const tri = (h1 % 1001) / 1000 + (h2 % 1001) / 1000 - 1;
  const levelOffset =
    player.level === 'DRAFT' ? -8 : player.level === 'MILB' ? -6 : 0;
  const ovrTilt = ((player.overall ?? 65) - 65) * 0.28;
  const speedTilt =
    player.position === 'CF' || player.position === 'SS'
      ? ((player.speed ?? 60) - 60) * 0.16
      : 0;
  const raw =
    spec.mean + levelOffset + ovrTilt + speedTilt + tri * spec.std * 1.45;
  return Math.round(clamp(raw, 20, 99));
}

export function getSafePlayerDefense(player: Player): number {
  if (typeof player.defense === 'number' && Number.isFinite(player.defense)) {
    return Math.round(clamp(player.defense, 20, 99));
  }
  return deriveDefaultDefense(player);
}

/**
 * Position-player Overall formula cleanly factoring in `defense` alongside
 * Contact, Power, and Speed (with DH weighting defense lightly).
 */
export function computePositionPlayerOverall(
  position: Position,
  contact: number,
  power: number,
  speed: number,
  defense: number,
): number {
  if (position === 'DH') {
    return Math.round(
      clamp(
        contact * 0.43 + power * 0.38 + speed * 0.14 + defense * 0.05,
        40,
        99,
      ),
    );
  }
  return Math.round(
    clamp(
      contact * 0.37 + power * 0.31 + speed * 0.14 + defense * 0.18,
      40,
      99,
    ),
  );
}

// ============================================================================
// 2. OUT-OF-POSITION COMPATIBILITY & PENALTY ENGINE
// ============================================================================

const SECONDARY_PENALTY_MAP: Partial<
  Record<Position, Partial<Record<FieldPosition, {penaltyPct: number; errorRatePenalty: number}>>>
> = {
  SS: {
    '2B': {penaltyPct: 15, errorRatePenalty: 0.006},
    '3B': {penaltyPct: 18, errorRatePenalty: 0.006},
    CF: {penaltyPct: 22, errorRatePenalty: 0.007},
  },
  '2B': {
    SS: {penaltyPct: 17, errorRatePenalty: 0.006},
    '3B': {penaltyPct: 18, errorRatePenalty: 0.006},
    CF: {penaltyPct: 22, errorRatePenalty: 0.007},
    '1B': {penaltyPct: 20, errorRatePenalty: 0.006},
  },
  '3B': {
    '2B': {penaltyPct: 20, errorRatePenalty: 0.006},
    SS: {penaltyPct: 22, errorRatePenalty: 0.007},
    '1B': {penaltyPct: 15, errorRatePenalty: 0.005},
  },
  '1B': {
    '3B': {penaltyPct: 22, errorRatePenalty: 0.007},
    LF: {penaltyPct: 22, errorRatePenalty: 0.007},
    RF: {penaltyPct: 22, errorRatePenalty: 0.007},
  },
  CF: {
    LF: {penaltyPct: 15, errorRatePenalty: 0.005},
    RF: {penaltyPct: 15, errorRatePenalty: 0.005},
  },
  LF: {
    RF: {penaltyPct: 15, errorRatePenalty: 0.005},
    CF: {penaltyPct: 20, errorRatePenalty: 0.007},
    '1B': {penaltyPct: 19, errorRatePenalty: 0.006},
  },
  RF: {
    LF: {penaltyPct: 15, errorRatePenalty: 0.005},
    CF: {penaltyPct: 20, errorRatePenalty: 0.007},
    '1B': {penaltyPct: 19, errorRatePenalty: 0.006},
  },
  C: {
    '1B': {penaltyPct: 18, errorRatePenalty: 0.006},
  },
  DH: {
    '1B': {penaltyPct: 18, errorRatePenalty: 0.006},
    LF: {penaltyPct: 22, errorRatePenalty: 0.007},
    RF: {penaltyPct: 22, errorRatePenalty: 0.007},
  },
};

/**
 * Shared, transparent defensive compatibility evaluator used across
 * the Field assignment UI, Quick Sim, and Live Game Day play-by-play.
 */
export function evaluateDefensiveFit(
  player: Player,
  assignedPos: FieldPosition | 'P',
): DefensiveFitEvaluation {
  const baseDefense = getSafePlayerDefense(player);
  const nat = player.position;
  const playerIsPitcher = isPitcherPlayer(player);

  // 1. Natural Position (0% penalty)
  if (
    assignedPos === nat ||
    (assignedPos === 'DH' && !playerIsPitcher) ||
    (assignedPos === 'P' && playerIsPitcher)
  ) {
    return {
      assignedPosition: assignedPos,
      naturalPosition: nat,
      baseDefense,
      effectiveDefense: baseDefense,
      penaltyPct: 0,
      errorRatePenalty: 0,
      status: 'natural',
      label: 'Natural',
    };
  }

  // 2. Severe Mismatches (-58% to -68% eff DEF, +5.0%+ error rate)
  if (assignedPos === 'P' && !playerIsPitcher) {
    const penaltyPct = 68;
    return {
      assignedPosition: assignedPos,
      naturalPosition: nat,
      baseDefense,
      effectiveDefense: Math.max(10, Math.round(baseDefense * (1 - penaltyPct / 100))),
      penaltyPct,
      errorRatePenalty: 0.054,
      status: 'severe',
      label: `Severe -${penaltyPct}%`,
    };
  }

  if (playerIsPitcher) {
    const penaltyPct = assignedPos === 'DH' ? 58 : assignedPos === 'C' ? 68 : 64;
    const errorRatePenalty = assignedPos === 'DH' ? 0 : 0.052;
    return {
      assignedPosition: assignedPos,
      naturalPosition: nat,
      baseDefense,
      effectiveDefense: Math.max(10, Math.round(baseDefense * (1 - penaltyPct / 100))),
      penaltyPct,
      errorRatePenalty,
      status: 'severe',
      label: `Severe -${penaltyPct}%`,
    };
  }

  if (assignedPos === 'C' && nat !== 'C') {
    const penaltyPct = 62;
    return {
      assignedPosition: assignedPos,
      naturalPosition: nat,
      baseDefense,
      effectiveDefense: Math.max(10, Math.round(baseDefense * (1 - penaltyPct / 100))),
      penaltyPct,
      errorRatePenalty: 0.052,
      status: 'severe',
      label: `Severe -${penaltyPct}%`,
    };
  }

  // 3. Secondary / Adjacent Position (-15% to -22% eff DEF, +0.5%..+0.7% error rate)
  const secondary = SECONDARY_PENALTY_MAP[nat]?.[assignedPos as FieldPosition];
  if (secondary) {
    return {
      assignedPosition: assignedPos,
      naturalPosition: nat,
      baseDefense,
      effectiveDefense: Math.max(
        12,
        Math.round(baseDefense * (1 - secondary.penaltyPct / 100)),
      ),
      penaltyPct: secondary.penaltyPct,
      errorRatePenalty: secondary.errorRatePenalty,
      status: 'secondary',
      label: `Secondary -${secondary.penaltyPct}%`,
    };
  }

  // 4. Out of Position / Cross-Group (-35% to -45% eff DEF, +2.2%..+2.5% error rate)
  const isPremiumMiddle = assignedPos === 'SS' || assignedPos === 'CF';
  const penaltyPct = isPremiumMiddle ? 44 : 38;
  const errorRatePenalty = isPremiumMiddle ? 0.025 : 0.022;
  return {
    assignedPosition: assignedPos,
    naturalPosition: nat,
    baseDefense,
    effectiveDefense: Math.max(
      12,
      Math.round(baseDefense * (1 - penaltyPct / 100)),
    ),
    penaltyPct,
    errorRatePenalty,
    status: 'out_of_position',
    label: `Out of Pos -${penaltyPct}%`,
  };
}

// ============================================================================
// 3. OPTIMAL DEFENSIVE ASSIGNMENT, SYNC & SWAP MUTATORS
// ============================================================================

function getActiveStarterCandidates(team: Team): Player[] {
  const healthyLineup = team.roster
    .filter((p) => p.lineupSlot !== null && !isInjuredLocal(p))
    .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99));
  if (healthyLineup.length >= 9) return healthyLineup.slice(0, 9);

  const healthyHitters = team.roster
    .filter(
      (p) =>
        !isPitcherPlayer(p) &&
        !healthyLineup.includes(p) &&
        !isInjuredLocal(p),
    )
    .sort((a, b) => b.overall - a.overall);
  const combined = [...healthyLineup, ...healthyHitters];
  if (combined.length >= 9) return combined.slice(0, 9);

  const remainingHitters = team.roster
    .filter((p) => !isPitcherPlayer(p) && !combined.includes(p))
    .sort((a, b) => b.overall - a.overall);
  const withHitters = [...combined, ...remainingHitters];
  if (withHitters.length >= 9) return withHitters.slice(0, 9);

  const anyRest = team.roster.filter((p) => !withHitters.includes(p));
  return [...withHitters, ...anyRest].slice(0, 9);
}

/**
 * Scores assigning a single player to a specific defensive slot (`C..RF` or `DH`)
 * using the game's actual defensive efficiency, position weight, position familiarity,
 * and error-rate penalty formula.
 */
function scorePlayerForFieldSlot(player: Player, pos: FieldPosition): number {
  const fit = evaluateDefensiveFit(player, pos);
  if (pos === 'DH') {
    if (isPitcherPlayer(player)) return -260;
    // DH receives zero defensive penalty; prefer placing a natural DH or the
    // weakest/least-familiar fielder at DH so the 8 active fielders maximize DEF.
    const naturalDhBonus = player.position === 'DH' ? 16 : 0;
    return naturalDhBonus - getSafePlayerDefense(player) * 0.12;
  }

  const weight = POSITION_DEFENSE_WEIGHTS[pos];
  const familiarityBonus =
    fit.status === 'natural'
      ? 28 * weight
      : fit.status === 'secondary'
        ? 8 * weight
        : fit.status === 'out_of_position'
          ? -18 * weight
          : -65 * weight;

  return (
    fit.effectiveDefense * weight +
    familiarityBonus -
    fit.errorRatePenalty * 900
  );
}

// Precomputed mask buckets by popcount for exact 9-slot bitmask DP (2^9 = 512 states)
const FIELD_MASKS_BY_POPCOUNT: number[][] = (() => {
  const numSlots = FIELD_POSITIONS.length;
  const numMasks = 1 << numSlots;
  const buckets: number[][] = Array.from({length: numSlots + 1}, () => []);
  for (let mask = 0; mask < numMasks; mask++) {
    let bits = 0;
    let m = mask;
    while (m > 0) {
      bits += m & 1;
      m >>= 1;
    }
    buckets[bits].push(mask);
  }
  return buckets;
})();

/**
 * Computes the 100% globally optimal defensive assignment across `C, 1B, 2B, 3B, SS,
 * LF, CF, RF, DH` using an exact bitmask DP solver over the 9 slots (`2^9 = 512` states).
 * Never introduces players outside `candidatePool` (or the club's active starters).
 */
export function buildOptimalDefensiveAssignments(
  team: Team,
  candidatePool?: Player[],
): DefensiveAssignments {
  const numSlots = FIELD_POSITIONS.length; // 9
  const players = (candidatePool ?? getActiveStarterCandidates(team)).slice(
    0,
    numSlots,
  );
  const n = players.length;
  const assignments = {} as DefensiveAssignments;
  if (n === 0) return assignments;

  const scores: number[][] = players.map((p) =>
    FIELD_POSITIONS.map((pos) => scorePlayerForFieldSlot(p, pos)),
  );

  const numMasks = 1 << numSlots;
  const choiceSlot: Int8Array[] = Array.from({length: n}, () =>
    new Int8Array(numMasks).fill(-1),
  );
  let prevDp = new Float64Array(numMasks).fill(-Infinity);
  prevDp[0] = 0;

  for (let i = 0; i < n; i++) {
    const nextDp = new Float64Array(numMasks).fill(-Infinity);
    const rowScores = scores[i];
    const rowChoice = choiceSlot[i];
    const validMasks = FIELD_MASKS_BY_POPCOUNT[i];

    for (let mIdx = 0; mIdx < validMasks.length; mIdx++) {
      const mask = validMasks[mIdx];
      const baseVal = prevDp[mask];
      if (baseVal === -Infinity) continue;

      for (let j = 0; j < numSlots; j++) {
        const bit = 1 << j;
        if ((mask & bit) !== 0) continue;
        const nextMask = mask | bit;
        const candVal = baseVal + rowScores[j];
        if (candVal > nextDp[nextMask]) {
          nextDp[nextMask] = candVal;
          rowChoice[nextMask] = j;
        }
      }
    }
    prevDp = nextDp;
  }

  let bestMask = -1;
  let bestTotal = -Infinity;
  const finalMasks = FIELD_MASKS_BY_POPCOUNT[n];
  for (let mIdx = 0; mIdx < finalMasks.length; mIdx++) {
    const mask = finalMasks[mIdx];
    if (prevDp[mask] > bestTotal) {
      bestTotal = prevDp[mask];
      bestMask = mask;
    }
  }

  if (bestMask >= 0) {
    let curMask = bestMask;
    for (let i = n - 1; i >= 0; i--) {
      const slotIdx = choiceSlot[i][curMask];
      if (slotIdx < 0) break;
      assignments[FIELD_POSITIONS[slotIdx]] = players[i].id;
      curMask ^= 1 << slotIdx;
    }
  }

  return assignments;
}

/**
 * Ensures `team.defensiveAssignments` has 9 valid, unique `player.id`s from
 * `team.roster` while preserving every intentional manager placement (including
 * out-of-position assignments!). Repairs missing/sent-down/released players cleanly.
 */
export function syncTeamDefensiveAssignments(team: Team): DefensiveAssignments {
  const rosterById = new Map(team.roster.map((p) => [p.id, p]));
  if (!team.defensiveAssignments) {
    team.defensiveAssignments = buildOptimalDefensiveAssignments(team);
    return team.defensiveAssignments;
  }

  const current = team.defensiveAssignments;
  const seen = new Set<string>();
  const missingPositions: FieldPosition[] = [];

  for (const pos of FIELD_POSITIONS) {
    const pid = current[pos];
    const p = pid ? rosterById.get(pid) : undefined;
    if (!p || seen.has(p.id)) {
      missingPositions.push(pos);
    } else {
      seen.add(p.id);
    }
  }

  if (missingPositions.length === 0) {
    return current;
  }

  // Fill only the missing slots using unassigned starters first, then healthy hitters
  const unassignedStarters = team.roster
    .filter((p) => p.lineupSlot !== null && !seen.has(p.id))
    .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99));
  const unassignedHitters = team.roster
    .filter(
      (p) =>
        p.lineupSlot === null && !isPitcherPlayer(p) && !seen.has(p.id),
    )
    .sort((a, b) => b.overall - a.overall);
  const unassignedAny = team.roster.filter((p) => !seen.has(p.id));
  const pool = [...unassignedStarters, ...unassignedHitters, ...unassignedAny];

  for (const pos of missingPositions) {
    if (pool.length === 0) break;
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      const fit = evaluateDefensiveFit(p, pos);
      const starterBonus = p.lineupSlot !== null ? 40 : 0;
      const healthyBonus = !isInjuredLocal(p) ? 25 : -20;
      const score =
        fit.effectiveDefense +
        starterBonus +
        healthyBonus -
        fit.errorRatePenalty * 500;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    const [picked] = pool.splice(bestIdx, 1);
    if (picked) {
      current[pos] = picked.id;
      seen.add(picked.id);
    }
  }

  return current;
}

/**
 * Returns the FieldPosition currently assigned to a player on `team`, if any.
 */
export function getPlayerAssignedFieldPosition(
  team: Team,
  playerId: string,
): FieldPosition | null {
  const assignments = team.defensiveAssignments;
  if (!assignments) return null;
  for (const pos of FIELD_POSITIONS) {
    if (assignments[pos] === playerId) return pos;
  }
  return null;
}

/**
 * Assigns `playerId` to `targetPos` on `team`:
 * - If `playerId` is already assigned to another field slot, cleanly swaps the two slots.
 * - If `playerId` is on the bench (hitter), promotes them into the starting lineup in place of
 *   the displaced starter so lineup & field assignments stay 100% synchronized.
 * - If `playerId` is a pitcher assigned to a field position (severe mismatch), places them in
 *   `defensiveAssignments[targetPos]` cleanly without breaking the 5-man pitching rotation.
 */
export function assignPlayerToFieldPosition(
  team: Team,
  targetPos: FieldPosition,
  playerId: string,
): {ok: boolean; swappedWithPos?: FieldPosition} {
  const assignments = syncTeamDefensiveAssignments(team);
  const incoming = team.roster.find((p) => p.id === playerId);
  if (!incoming) return {ok: false};

  const currentOccupantId = assignments[targetPos];
  if (currentOccupantId === playerId) return {ok: true};

  // Check if incoming player already holds another field spot -> direct swap!
  const existingPos = getPlayerAssignedFieldPosition(team, playerId);
  if (existingPos) {
    assignments[targetPos] = playerId;
    assignments[existingPos] = currentOccupantId;
    return {ok: true, swappedWithPos: existingPos};
  }

  // Incoming player is not currently assigned to any of the 9 field spots
  const displaced = team.roster.find((p) => p.id === currentOccupantId);
  assignments[targetPos] = playerId;

  // Keep batting lineup synced for hitter-for-hitter promotions from the bench
  if (!isPitcherPlayer(incoming)) {
    const inheritedSlot = displaced?.lineupSlot ?? null;
    if (displaced && !isPitcherPlayer(displaced)) {
      displaced.lineupSlot = null;
      displaced.role = 'BENCH';
    }
    if (inheritedSlot !== null) {
      incoming.lineupSlot = inheritedSlot;
      incoming.role = 'STARTER';
    } else {
      const usedSlots = new Set(
        team.roster
          .filter((p) => p.lineupSlot !== null)
          .map((p) => p.lineupSlot),
      );
      let freeSlot = 1;
      while (usedSlots.has(freeSlot) && freeSlot <= 9) freeSlot++;
      if (freeSlot <= 9) {
        incoming.lineupSlot = freeSlot;
        incoming.role = 'STARTER';
      }
    }
  }

  return {ok: true};
}

/**
 * Directly swaps the players assigned to two field positions (including DH).
 */
export function swapFieldPositions(
  team: Team,
  posA: FieldPosition,
  posB: FieldPosition,
): boolean {
  if (posA === posB) return false;
  const assignments = syncTeamDefensiveAssignments(team);
  const idA = assignments[posA];
  const idB = assignments[posB];
  if (!idA || !idB) return false;
  assignments[posA] = idB;
  assignments[posB] = idA;
  return true;
}

/**
 * Reconciles a `DefensiveAssignments` map when a healthy bench hitter swaps
 * into a starting batter's lineup slot: cleanly transfers the outgoing starter's
 * assigned defensive position onto the incoming player with zero duplicate or
 * missing fielders.
 */
export function reconcileDefensiveMapForBenchSwap(
  currentAssignments: DefensiveAssignments,
  outgoingStarterId: string,
  incomingBenchId: string,
  activeStarterIds: string[],
  roster: Player[],
): {assignments: DefensiveAssignments; transferredPos: FieldPosition | null} {
  const next: DefensiveAssignments = {...currentAssignments};
  let transferredPos: FieldPosition | null = null;
  let existingIncomingPos: FieldPosition | null = null;

  for (const pos of FIELD_POSITIONS) {
    if (next[pos] === outgoingStarterId && !transferredPos) {
      transferredPos = pos;
    }
    if (next[pos] === incomingBenchId) {
      existingIncomingPos = pos;
    }
  }

  if (transferredPos) {
    if (existingIncomingPos && existingIncomingPos !== transferredPos) {
      // Edge case: incoming player already occupied another slot; fill that slot with any unassigned starter
      const activeSet = new Set(activeStarterIds);
      const assignedIds = new Set(
        FIELD_POSITIONS.map((p) =>
          p === transferredPos ? incomingBenchId : next[p],
        ),
      );
      const spareStarterId = activeStarterIds.find(
        (id) =>
          id !== incomingBenchId &&
          id !== outgoingStarterId &&
          !assignedIds.has(id) &&
          activeSet.has(id),
      );
      if (spareStarterId) {
        next[existingIncomingPos] = spareStarterId;
      }
    }
    next[transferredPos] = incomingBenchId;
  } else {
    // Fallback: if outgoing starter wasn't found in the map, replace any non-active slot
    const activeSet = new Set(activeStarterIds);
    const openPos = FIELD_POSITIONS.find((pos) => !activeSet.has(next[pos]));
    if (openPos) {
      next[openPos] = incomingBenchId;
      transferredPos = openPos;
    }
  }

  // Final uniqueness & coverage guarantee across the 9 active starters
  const rosterById = new Map(roster.map((p) => [p.id, p]));
  const activeSet = new Set(activeStarterIds);
  const seen = new Set<string>();
  const invalidPositions: FieldPosition[] = [];
  for (const pos of FIELD_POSITIONS) {
    const pid = next[pos];
    if (!pid || !rosterById.has(pid) || !activeSet.has(pid) || seen.has(pid)) {
      invalidPositions.push(pos);
    } else {
      seen.add(pid);
    }
  }
  if (invalidPositions.length > 0) {
    const missingPool = activeStarterIds
      .filter((id) => !seen.has(id))
      .map((id) => rosterById.get(id))
      .filter((p): p is Player => Boolean(p));
    for (const pos of invalidPositions) {
      if (missingPool.length === 0) break;
      let bestIdx = 0;
      let bestScore = -Infinity;
      for (let i = 0; i < missingPool.length; i++) {
        const fit = evaluateDefensiveFit(missingPool[i], pos);
        const sc = fit.effectiveDefense - fit.errorRatePenalty * 500;
        if (sc > bestScore) {
          bestScore = sc;
          bestIdx = i;
        }
      }
      const [picked] = missingPool.splice(bestIdx, 1);
      if (picked) {
        next[pos] = picked.id;
        seen.add(picked.id);
        if (picked.id === incomingBenchId && !transferredPos) {
          transferredPos = pos;
        }
      }
    }
  }

  return {assignments: next, transferredPos};
}

/**
 * Smart Batting Order Optimizer (preserves the exact 9 starters AND their
 * defensive assignments — only reorders slots #1..#9):
 * - #1 Leadoff: Highest blended OBP + Speed + Contact
 * - #2–#4 Heart of the Order: Top 3 blended OPS + Power bats (#3 best OPS, #4 biggest power)
 * - #5–#6 Run Producers: Next best OPS + Power
 * - #7–#9 Bottom of Order: Remaining batters ordered descending by blended OPS
 */
export function computeSmartBattingOrderIds(starters: Player[]): string[] {
  if (starters.length <= 1) return starters.map((p) => p.id);

  const metrics = new Map<
    string,
    {blendedObp: number; blendedOps: number; powerNorm: number; speedNorm: number; contactNorm: number}
  >();

  for (const p of starters) {
    const b = p.batting;
    const ab = b?.ab ?? 0;
    const h = b?.h ?? 0;
    const bb = b?.bb ?? 0;
    const sf = b?.sf ?? 0;
    const doubles = b?.doubles ?? 0;
    const triples = b?.triples ?? 0;
    const hr = b?.hr ?? 0;
    const obpDenom = ab + bb + sf;
    const liveObp = obpDenom > 0 ? (h + bb) / obpDenom : 0.31;
    const singles = Math.max(0, h - doubles - triples - hr);
    const liveSlg =
      ab > 0 ? (singles + 2 * doubles + 3 * triples + 4 * hr) / ab : 0.4;
    const liveOps = liveObp + liveSlg;

    const expectedObp =
      0.265 + (p.contact * 0.72 + p.power * 0.28 - 45) * 0.0024;
    const expectedOps =
      0.58 + (p.contact * 0.52 + p.power * 0.48 - 45) * 0.0062;
    const sampleWeight =
      ab >= 30 ? clamp((ab - 12) / 95, 0.25, 0.72) : clamp(ab / 120, 0, 0.2);

    metrics.set(p.id, {
      blendedObp: expectedObp * (1 - sampleWeight) + liveObp * sampleWeight,
      blendedOps: expectedOps * (1 - sampleWeight) + liveOps * sampleWeight,
      powerNorm: p.power / 100,
      speedNorm: p.speed / 100,
      contactNorm: p.contact / 100,
    });
  }

  const pool = [...starters];
  const takeBest = (scoreFn: (p: Player) => number): Player | null => {
    if (pool.length === 0) return null;
    let bestIdx = 0;
    let bestVal = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const v = scoreFn(pool[i]);
      if (v > bestVal) {
        bestVal = v;
        bestIdx = i;
      }
    }
    return pool.splice(bestIdx, 1)[0] ?? null;
  };

  // #1 Leadoff: OBP + Speed + Contact
  const slot1 = takeBest((p) => {
    const m = metrics.get(p.id)!;
    return m.blendedObp * 1.45 + m.speedNorm * 0.5 + m.contactNorm * 0.25;
  });

  // #2, #3, #4 Heart of the Order
  const heart: Player[] = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const picked = takeBest((p) => {
      const m = metrics.get(p.id)!;
      return m.blendedOps * 1.38 + m.powerNorm * 0.44 + m.contactNorm * 0.16;
    });
    if (picked) heart.push(picked);
  }
  heart.sort(
    (a, b) => metrics.get(b.id)!.blendedOps - metrics.get(a.id)!.blendedOps,
  );
  const slot3 = heart.shift() ?? null;
  heart.sort((a, b) => {
    const ma = metrics.get(a.id)!;
    const mb = metrics.get(b.id)!;
    return (
      mb.powerNorm * 0.58 +
      mb.blendedOps * 0.42 -
      (ma.powerNorm * 0.58 + ma.blendedOps * 0.42)
    );
  });
  const slot4 = heart.shift() ?? null;
  const slot2 = heart.shift() ?? null;

  // #5, #6 Run Producers
  const slot5 = takeBest((p) => {
    const m = metrics.get(p.id)!;
    return m.blendedOps * 1.15 + m.powerNorm * 0.36;
  });
  const slot6 = takeBest((p) => {
    const m = metrics.get(p.id)!;
    return m.blendedOps * 1.12 + m.powerNorm * 0.28;
  });

  // #7–#9 Remaining descending by blended OPS
  pool.sort(
    (a, b) => metrics.get(b.id)!.blendedOps - metrics.get(a.id)!.blendedOps,
  );

  return [slot1, slot2, slot3, slot4, slot5, slot6, ...pool]
    .filter((p): p is Player => Boolean(p))
    .map((p) => p.id);
}

/**
 * Applies an explicit `#1–#9` batting order of player IDs onto `team.roster`
 * while strictly keeping `team.defensiveAssignments` intact for every starter.
 */
export function applyOrderedStarterLineup(
  team: Team,
  orderedStarterIds: string[],
  overrideDefAssignments?: DefensiveAssignments,
): void {
  const starterIndexMap = new Map<string, number>();
  orderedStarterIds.slice(0, 9).forEach((id, idx) => {
    starterIndexMap.set(id, idx + 1);
  });

  for (const p of team.roster) {
    if (isPitcherPlayer(p)) continue;
    const slot = starterIndexMap.get(p.id);
    if (slot !== undefined) {
      p.lineupSlot = slot;
      p.role = 'STARTER';
    } else {
      p.lineupSlot = null;
      p.role = 'BENCH';
    }
  }

  if (overrideDefAssignments) {
    team.defensiveAssignments = {...overrideDefAssignments};
  }
  syncTeamDefensiveAssignments(team);
}

/**
 * Strictly optimizes defensive positioning (`C, 1B, 2B, 3B, SS, LF, CF, RF, DH`)
 * exclusively among the club's exact currently active starting lineup (`#1–#9`).
 * - NEVER substitutes in any bench player (even if a bench player has higher DEF,
 *   natural catcher eligibility, or better position familiarity).
 * - NEVER changes any starter's `#1–#9` batting order (`lineupSlot`) or `role`.
 * - Leaves every bench player completely untouched on the bench.
 */
export function autoOptimizeTeamDefense(team: Team): DefensiveAssignments {
  const rosterById = new Map(team.roster.map((p) => [p.id, p]));

  // 1. Lock the exact set of batters currently in the starting lineup (#1–#9)
  let lockedStarters = team.roster
    .filter((p) => !isPitcherPlayer(p) && p.lineupSlot !== null)
    .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99))
    .slice(0, FIELD_POSITIONS.length);

  // Fallback only if lineupSlot metadata is absent: lock players currently assigned on field
  if (lockedStarters.length === 0 && team.defensiveAssignments) {
    const seen = new Set<string>();
    const fromField: Player[] = [];
    for (const pos of FIELD_POSITIONS) {
      const pid = team.defensiveAssignments[pos];
      const p = pid ? rosterById.get(pid) : undefined;
      if (p && !seen.has(p.id)) {
        seen.add(p.id);
        fromField.push(p);
      }
    }
    lockedStarters = fromField.slice(0, FIELD_POSITIONS.length);
  }

  // 2. Run exact bitmask DP optimal assignment strictly among those locked starters
  const assignments = buildOptimalDefensiveAssignments(team, lockedStarters);

  // 3. Edge case: if fewer than 9 starters exist, preserve non-conflicting prior field
  //    occupants without pulling unexpected bench swaps or mutating lineupSlot/role
  if (
    lockedStarters.length < FIELD_POSITIONS.length &&
    team.defensiveAssignments
  ) {
    const usedIds = new Set(Object.values(assignments));
    for (const pos of FIELD_POSITIONS) {
      if (!assignments[pos]) {
        const prevId = team.defensiveAssignments[pos];
        if (prevId && rosterById.has(prevId) && !usedIds.has(prevId)) {
          assignments[pos] = prevId;
          usedIds.add(prevId);
        }
      }
    }
  }

  team.defensiveAssignments = assignments;
  team.teamDefense = computeTeamDefenseProfile(team).teamEffectiveDefense;
  return assignments;
}

/**
 * Full-roster lineup & defense optimizer (used on Roster "Auto-Optimize",
 * initial club generation, and AI post-trade roster reconciliation): selects
 * the best healthy 9 hitters, orders `#1–#9`, and assigns exact optimal defense.
 */
export function autoOptimizeFullLineupAndDefense(
  team: Team,
): DefensiveAssignments {
  const healthyHitters = team.roster.filter(
    (p) => !isPitcherPlayer(p) && !isInjuredLocal(p),
  );
  const allHitters =
    healthyHitters.length >= 9
      ? healthyHitters
      : [
          ...healthyHitters,
          ...team.roster.filter(
            (p) => !isPitcherPlayer(p) && isInjuredLocal(p),
          ),
        ];

  const chosen: Player[] = [];
  const pool = [...allHitters];

  // Ensure natural coverage at premium defensive spots (C, SS, CF) if available
  const premiumSpots: Position[] = ['C', 'SS', 'CF'];
  for (const spot of premiumSpots) {
    const naturalCands = pool
      .filter((p) => p.position === spot)
      .sort(
        (a, b) =>
          b.overall - a.overall ||
          getSafePlayerDefense(b) - getSafePlayerDefense(a),
      );
    if (naturalCands[0]) {
      chosen.push(naturalCands[0]);
      pool.splice(pool.indexOf(naturalCands[0]), 1);
    }
  }

  pool.sort((a, b) => b.overall - a.overall);
  while (chosen.length < 9 && pool.length > 0) {
    chosen.push(pool.shift()!);
  }

  const chosenSet = new Set(chosen.map((p) => p.id));
  const bench = team.roster.filter(
    (p) => !isPitcherPlayer(p) && !chosenSet.has(p.id),
  );
  bench.forEach((p) => {
    p.role = 'BENCH';
    p.lineupSlot = null;
  });

  const orderPool = [...chosen];
  const ordered: Player[] = [];
  const pickBest = (fn: (p: Player) => number) => {
    if (orderPool.length === 0) return;
    let bestIdx = 0;
    let bestVal = -Infinity;
    for (let i = 0; i < orderPool.length; i++) {
      const v = fn(orderPool[i]);
      if (v > bestVal) {
        bestVal = v;
        bestIdx = i;
      }
    }
    ordered.push(orderPool.splice(bestIdx, 1)[0]);
  };
  pickBest((p) => p.contact * 0.55 + p.speed * 0.45);
  pickBest((p) => p.contact * 0.6 + p.power * 0.4);
  pickBest((p) => p.overall);
  pickBest((p) => p.power * 0.72 + p.contact * 0.28);
  while (orderPool.length > 0) pickBest((p) => p.overall);

  ordered.forEach((p, idx) => {
    p.role = 'STARTER';
    p.lineupSlot = idx + 1;
  });

  const assignments = buildOptimalDefensiveAssignments(team, ordered);
  team.defensiveAssignments = assignments;
  team.teamDefense = computeTeamDefenseProfile(team).teamEffectiveDefense;
  return assignments;
}

// ============================================================================
// 4. TEAM EFFECTIVE DEFENSE PROFILE & SIMULATION MODIFIERS
// ============================================================================

export interface TeamDefenseSlotSummary {
  position: FieldPosition | 'P';
  player: Player | null;
  fit: DefensiveFitEvaluation | null;
  isInjuredFallback: boolean;
}

export interface PenalizedDefenseAlert {
  position: FieldPosition | 'P';
  playerId: string;
  playerName: string;
  naturalPosition: Position;
  fit: DefensiveFitEvaluation;
}

export interface TeamDefenseProfile {
  teamEffectiveDefense: number; // 0..99
  infieldGrade: number; // avg eff DEF of 1B, 2B, 3B, SS
  outfieldGrade: number; // avg eff DEF of LF, CF, RF
  batteryGrade: number; // avg eff DEF of C, P
  babipModifier: number; // additive modifier to opponent pHitInPlay (negative = better defense)
  errorRateTotal: number; // probability on ball-in-play-out roll that becomes an error
  errorRiskDeltaPct: number; // % delta vs 1.7% baseline
  penalizedSlots: PenalizedDefenseAlert[];
  slots: Record<FieldPosition | 'P', TeamDefenseSlotSummary>;
}

function peekActivePitcherForField(team: Team): Player | null {
  const {rotation, bullpen} = partitionPitchingStaff(team.roster);
  if (rotation.length > 0) {
    for (let offset = 0; offset < rotation.length; offset++) {
      const cand = rotation[(team.rotationIndex + offset) % rotation.length];
      if (!isInjuredLocal(cand)) return cand;
    }
  }
  const rp = bullpen
    .filter((p) => !isInjuredLocal(p))
    .sort((a, b) => b.stamina - a.stamina || b.overall - a.overall)[0];
  return rp ?? rotation[0] ?? null;
}

/**
 * Computes a team's live effective defensive profile from `team.defensiveAssignments`,
 * automatically resolving healthy IL fallbacks when an assigned fielder is injured,
 * and returning exact simulation modifiers (`babipModifier` and `errorRateTotal`).
 */
export function computeTeamDefenseProfile(
  team: Team,
  activePitcherOverride?: Player | null,
): TeamDefenseProfile {
  const assignments = syncTeamDefensiveAssignments(team);
  const rosterById = new Map(team.roster.map((p) => [p.id, p]));
  const usedHealthyIds = new Set<string>();

  // Reserve all healthy assigned players first
  for (const pos of FIELD_POSITIONS) {
    const p = rosterById.get(assignments[pos]);
    if (p && !isInjuredLocal(p)) {
      usedHealthyIds.add(p.id);
    }
  }

  const healthyUnassigned = team.roster
    .filter((p) => !isPitcherPlayer(p) && !isInjuredLocal(p) && !usedHealthyIds.has(p.id))
    .sort((a, b) => b.overall - a.overall);

  const slots = {} as Record<FieldPosition | 'P', TeamDefenseSlotSummary>;
  const penalizedSlots: PenalizedDefenseAlert[] = [];

  for (const pos of FIELD_POSITIONS) {
    const assigned = rosterById.get(assignments[pos]) ?? null;
    let effectivePlayer = assigned;
    let isInjuredFallback = false;

    if (assigned && isInjuredLocal(assigned) && healthyUnassigned.length > 0) {
      // Pick the best healthy bench fallback for this position
      let bestIdx = 0;
      let bestEff = -Infinity;
      for (let i = 0; i < healthyUnassigned.length; i++) {
        const candFit = evaluateDefensiveFit(healthyUnassigned[i], pos);
        const sc = candFit.effectiveDefense - candFit.errorRatePenalty * 500;
        if (sc > bestEff) {
          bestEff = sc;
          bestIdx = i;
        }
      }
      effectivePlayer = healthyUnassigned.splice(bestIdx, 1)[0];
      isInjuredFallback = true;
    }

    const fit = effectivePlayer ? evaluateDefensiveFit(effectivePlayer, pos) : null;
    slots[pos] = {
      position: pos,
      player: effectivePlayer,
      fit,
      isInjuredFallback,
    };

    if (effectivePlayer && fit && fit.status !== 'natural') {
      penalizedSlots.push({
        position: pos,
        playerId: effectivePlayer.id,
        playerName: effectivePlayer.name,
        naturalPosition: effectivePlayer.position,
        fit,
      });
    }
  }

  const moundPitcher = activePitcherOverride ?? peekActivePitcherForField(team);
  const moundFit = moundPitcher ? evaluateDefensiveFit(moundPitcher, 'P') : null;
  slots.P = {
    position: 'P',
    player: moundPitcher,
    fit: moundFit,
    isInjuredFallback: false,
  };
  if (moundPitcher && moundFit && moundFit.status !== 'natural') {
    penalizedSlots.push({
      position: 'P',
      playerId: moundPitcher.id,
      playerName: moundPitcher.name,
      naturalPosition: moundPitcher.position,
      fit: moundFit,
    });
  }

  // Weighted Team Effective Defense across the 8 active fielders + pitcher
  let weightSum = 0;
  let weightedDefSum = 0;
  let totalErrorPenalty = 0;

  const activeSpots: Array<Exclude<FieldPosition, 'DH'> | 'P'> = [
    ...ACTIVE_FIELD_POSITIONS,
    'P',
  ];
  for (const pos of activeSpots) {
    const w = POSITION_DEFENSE_WEIGHTS[pos];
    const slot = slots[pos];
    const eff = slot.fit?.effectiveDefense ?? 60;
    weightedDefSum += eff * w;
    weightSum += w;
    totalErrorPenalty += slot.fit?.errorRatePenalty ?? 0;
  }

  const teamEffectiveDefense = Math.round(
    clamp(weightSum > 0 ? weightedDefSum / weightSum : 65, 15, 99),
  );

  const avgEff = (posList: Array<FieldPosition | 'P'>) => {
    const vals = posList.map((pos) => slots[pos]?.fit?.effectiveDefense ?? 60);
    return Math.round(vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length));
  };

  const infieldGrade = avgEff(['1B', '2B', '3B', 'SS']);
  const outfieldGrade = avgEff(['LF', 'CF', 'RF']);
  const batteryGrade = avgEff(['C', 'P']);

  // BABIP Modifier applied directly to opponent BABIP:
  // Baseline teamEffectiveDefense = 68 -> 0.000 modifier
  // Elite 88 -> -0.015 (saves ~15–20 points of BABIP); Weak / out-of-position 45 -> +0.021
  const defDelta = teamEffectiveDefense - 68;
  const babipModifier = clamp(
    defDelta >= 0 ? -defDelta * 0.00075 : -defDelta * 0.0009,
    -0.022,
    0.032,
  );

  // Error Rate Modifier applied directly on ball-in-play-out roll:
  // Baseline 0.017 at 65 DEF; elite defense drops errors down toward ~0.008;
  // out-of-position players add their exact errorRatePenalty directly!
  const ratingErrAdj = -((teamEffectiveDefense - 65) / 35) * 0.007;
  const errorRateTotal = clamp(
    BASELINE_ERROR_RATE + ratingErrAdj + totalErrorPenalty,
    0.007,
    0.22,
  );
  const errorRiskDeltaPct = Math.round(
    ((errorRateTotal - BASELINE_ERROR_RATE) / BASELINE_ERROR_RATE) * 100,
  );

  return {
    teamEffectiveDefense,
    infieldGrade,
    outfieldGrade,
    batteryGrade,
    babipModifier,
    errorRateTotal,
    errorRiskDeltaPct,
    penalizedSlots,
    slots,
  };
}

/**
 * Builds a serializable `LiveTeamDefenseSnapshot` for Game Day so the overhead
 * field renders actual assigned fielders and attributes errors accurately.
 */
export function buildLiveTeamDefenseSnapshot(
  team: Team,
  activePitcher?: Player | null,
): LiveTeamDefenseSnapshot {
  const profile = computeTeamDefenseProfile(team, activePitcher);
  const fielders = {} as Record<FieldPosition, LiveFielderInfo>;

  for (const pos of FIELD_POSITIONS) {
    const slot = profile.slots[pos];
    const p = slot.player;
    const fit = slot.fit;
    fielders[pos] = {
      position: pos,
      playerId: p?.id ?? `anon_${pos}`,
      name: p?.name ?? FIELD_POSITION_LABELS[pos],
      shortName: p ? shortPlayerName(p.name) : pos,
      lastName: p ? extractLastName(p.name) : pos,
      naturalPosition: p?.position ?? pos,
      baseDefense: fit?.baseDefense ?? 60,
      effectiveDefense: fit?.effectiveDefense ?? 60,
      penaltyPct: fit?.penaltyPct ?? 0,
      errorRatePenalty: fit?.errorRatePenalty ?? 0,
      status: fit?.status ?? 'natural',
    };
  }

  return {
    teamEffectiveDefense: profile.teamEffectiveDefense,
    babipModifier: profile.babipModifier,
    errorRateTotal: profile.errorRateTotal,
    penalizedCount: profile.penalizedSlots.length,
    fielders,
  };
}

/**
 * Picks which fielder committed an error on a ball in play, weighted strongly
 * toward out-of-position or low-effective-defense fielders!
 */
export function pickErrorFielderFromSnapshot(
  snapshot: LiveTeamDefenseSnapshot | undefined,
): LiveFielderInfo | null {
  if (!snapshot?.fielders) return null;
  const candidates = ACTIVE_FIELD_POSITIONS.map((pos) => snapshot.fielders[pos]).filter(
    Boolean,
  );
  if (candidates.length === 0) return null;

  const weights = candidates.map((f) => {
    const posTraffic =
      f.position === 'SS' || f.position === '3B' || f.position === '2B'
        ? 1.5
        : f.position === '1B' || f.position === 'C'
          ? 1.1
          : 0.75;
    const defWeakness = Math.max(0.4, (95 - f.effectiveDefense) / 30);
    // Out-of-position fielders draw a massive share of error attribution!
    const penaltyWeight = f.errorRatePenalty * 220;
    return posTraffic * defWeakness + penaltyWeight;
  });

  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[0];
}

// ============================================================================
// 4B. BATTED-BALL POSITION POOLS & EXACT-POSITION FIELDING/ERROR RESOLUTION
// ============================================================================

export type ActiveFielderPos = Exclude<FieldPosition, 'DH'> | 'P';

export type BattedBallOutType =
  | 'groundout'
  | 'fielders_choice'
  | 'double_play'
  | 'flyout'
  | 'sac_fly'
  | 'popup'
  | 'lineout';

export interface AssignedFielderResolution {
  position: ActiveFielderPos;
  playerId: string;
  name: string;
  shortName: string;
  lastName: string;
  naturalPosition: Position;
  effectiveDefense: number;
  errorRatePenalty: number;
  status: DefensiveFitStatus;
}

/**
 * Groundouts strictly assign ONLY infielders (SS, 2B, 3B, 1B, P, C) with
 * authentic baseball ball-in-play weights. Outfielders (LF, CF, RF) are NEVER eligible.
 */
export const INFIELD_GROUNDOUT_POOL: ReadonlyArray<{
  pos: ActiveFielderPos;
  weight: number;
}> = [
  {pos: 'SS', weight: 28},
  {pos: '2B', weight: 24},
  {pos: '3B', weight: 20},
  {pos: '1B', weight: 15},
  {pos: 'P', weight: 8},
  {pos: 'C', weight: 5},
];

/**
 * Ground-ball double plays & fielder's choices strictly assign ONLY infielders,
 * heavily favoring middle/corner infielders (SS, 2B, 3B, 1B) with rare P/C plays.
 */
export const DOUBLE_PLAY_FIELDER_POOL: ReadonlyArray<{
  pos: ActiveFielderPos;
  weight: number;
}> = [
  {pos: 'SS', weight: 36},
  {pos: '2B', weight: 30},
  {pos: '3B', weight: 18},
  {pos: '1B', weight: 9},
  {pos: 'P', weight: 5},
  {pos: 'C', weight: 2},
];

/** Flyouts & sacrifice flies strictly assign outfielders (LF, CF, RF). */
export const OUTFIELD_FLYOUT_POOL: ReadonlyArray<{
  pos: ActiveFielderPos;
  weight: number;
}> = [
  {pos: 'CF', weight: 38},
  {pos: 'LF', weight: 31},
  {pos: 'RF', weight: 31},
];

/** Shallow popups strictly assign infielders (SS, 2B, 3B, 1B, C, P). */
export const INFIELD_POPUP_POOL: ReadonlyArray<{
  pos: ActiveFielderPos;
  weight: number;
}> = [
  {pos: 'SS', weight: 22},
  {pos: '2B', weight: 22},
  {pos: '3B', weight: 18},
  {pos: '1B', weight: 18},
  {pos: 'C', weight: 15},
  {pos: 'P', weight: 5},
];

/** Lineouts span realistic infield + outfield targets (SS, 2B, 3B, 1B, LF, CF, RF). */
export const LINEOUT_POOL: ReadonlyArray<{
  pos: ActiveFielderPos;
  weight: number;
}> = [
  {pos: 'CF', weight: 17},
  {pos: 'LF', weight: 15},
  {pos: 'RF', weight: 15},
  {pos: 'SS', weight: 15},
  {pos: '2B', weight: 14},
  {pos: '3B', weight: 13},
  {pos: '1B', weight: 11},
];

function pickWeightedPos(
  pool: ReadonlyArray<{pos: ActiveFielderPos; weight: number}>,
): ActiveFielderPos {
  const total = pool.reduce((sum, item) => sum + item.weight, 0);
  let r = Math.random() * total;
  for (const item of pool) {
    r -= item.weight;
    if (r <= 0) return item.pos;
  }
  return pool[0].pos;
}

/**
 * Computes the groundout share cutoff among non-hit balls in play (excluding sac flies).
 * High-movement pitchers shift more balls in play onto the ground (boosting groundouts & double plays).
 */
export function computeGroundoutCutoff(pitcherMoveDelta = 0): number {
  return clamp(0.46 + pitcherMoveDelta * 0.055, 0.38, 0.55);
}

/**
 * Rolls the base batted-ball out trajectory class for a non-hit ball in play.
 * High-movement pitchers shift more balls in play onto the ground (boosting groundouts & double plays).
 */
export function rollBattedBallOutType(
  hasRunnerOnThird: boolean,
  outs: number,
  pitcherMoveDelta = 0,
): 'groundout' | 'flyout' | 'sac_fly' | 'popup' | 'lineout' {
  if (hasRunnerOnThird && outs < 2 && Math.random() < 0.2) {
    return 'sac_fly';
  }
  const groundoutCutoff = computeGroundoutCutoff(pitcherMoveDelta);
  const flyoutCutoff = Math.min(0.84, groundoutCutoff + 0.31);
  const lineoutCutoff = Math.min(0.93, flyoutCutoff + 0.12);
  const r = Math.random();
  if (r < groundoutCutoff) return 'groundout';
  if (r < flyoutCutoff) return 'flyout';
  if (r < lineoutCutoff) return 'lineout';
  return 'popup';
}

/**
 * Selects a strictly valid defensive position for the given batted-ball type.
 */
export function pickFielderPosForBattedBall(
  battedBallType: BattedBallOutType,
): ActiveFielderPos {
  switch (battedBallType) {
    case 'groundout':
      return pickWeightedPos(INFIELD_GROUNDOUT_POOL);
    case 'fielders_choice':
    case 'double_play':
      return pickWeightedPos(DOUBLE_PLAY_FIELDER_POOL);
    case 'flyout':
    case 'sac_fly':
      return pickWeightedPos(OUTFIELD_FLYOUT_POOL);
    case 'popup':
      return pickWeightedPos(INFIELD_POPUP_POOL);
    case 'lineout':
      return pickWeightedPos(LINEOUT_POOL);
  }
}

/**
 * Returns the authentic baseball scoring notation for a ground-ball double play
 * initiated by the assigned infielder.
 */
export function getDoublePlayComboLabel(pos: ActiveFielderPos): string {
  switch (pos) {
    case 'SS':
      return '6-4-3';
    case '2B':
      return '4-6-3';
    case '3B':
      return '5-4-3';
    case '1B':
      return '3-6-3';
    case 'P':
      return '1-6-3';
    case 'C':
      return '2-6-3';
    default:
      return '6-4-3';
  }
}

/**
 * Resolves the exact live-game fielder assigned to a batted-ball type so
 * defensive error checks, SVG trajectory, and play-by-play text always name
 * the exact same valid fielder.
 */
export function resolveFielderFromLiveSnapshot(
  battedBallType: BattedBallOutType,
  snapshot: LiveTeamDefenseSnapshot | undefined,
  activePitcher?: {
    playerId: string;
    name: string;
    shortName: string;
    role?: Position;
    defense?: number;
  } | null,
): AssignedFielderResolution {
  const pos = pickFielderPosForBattedBall(battedBallType);

  if (pos === 'P') {
    const pName = activePitcher?.name ?? 'Pitcher';
    const effDef =
      typeof activePitcher?.defense === 'number' &&
      Number.isFinite(activePitcher.defense)
        ? Math.round(clamp(activePitcher.defense, 20, 99))
        : 58;
    return {
      position: 'P',
      playerId: activePitcher?.playerId ?? 'anon_P',
      name: pName,
      shortName: activePitcher?.shortName ?? shortPlayerName(pName),
      lastName: extractLastName(pName),
      naturalPosition: activePitcher?.role ?? 'SP',
      effectiveDefense: effDef,
      errorRatePenalty: 0,
      status: 'natural',
    };
  }

  const info = snapshot?.fielders?.[pos];
  if (info) {
    return {
      position: pos,
      playerId: info.playerId,
      name: info.name,
      shortName: info.shortName,
      lastName: info.lastName,
      naturalPosition: info.naturalPosition,
      effectiveDefense: info.effectiveDefense,
      errorRatePenalty: info.errorRatePenalty,
      status: info.status,
    };
  }

  const fallbackLabel = FIELD_POSITION_LABELS[pos];
  return {
    position: pos,
    playerId: `anon_${pos}`,
    name: fallbackLabel,
    shortName: pos,
    lastName: pos,
    naturalPosition: pos,
    effectiveDefense: 62,
    errorRatePenalty: 0,
    status: 'natural',
  };
}

/**
 * Resolves the exact fielder from a fast-sim `TeamDefenseProfile` using the
 * identical position pools so quick sim and live Game Day obey identical rules.
 */
export function resolveFielderFromDefenseProfile(
  battedBallType: BattedBallOutType,
  profile: TeamDefenseProfile,
): AssignedFielderResolution {
  const pos = pickFielderPosForBattedBall(battedBallType);
  const slot = profile.slots[pos];
  const p = slot?.player;
  const fit = slot?.fit;
  const fallbackLabel = FIELD_POSITION_LABELS[pos];

  return {
    position: pos,
    playerId: p?.id ?? `anon_${pos}`,
    name: p?.name ?? fallbackLabel,
    shortName: p ? shortPlayerName(p.name) : pos,
    lastName: p ? extractLastName(p.name) : pos,
    naturalPosition: p?.position ?? (pos === 'P' ? 'SP' : pos),
    effectiveDefense: fit?.effectiveDefense ?? 62,
    errorRatePenalty: fit?.errorRatePenalty ?? 0,
    status: fit?.status ?? 'natural',
  };
}

/**
 * Computes the fielding error probability at the EXACT assigned fielder's
 * position for the specific batted-ball type.
 */
export function computeErrorChanceForFielder(
  fielder: AssignedFielderResolution,
  battedBallType: BattedBallOutType,
): number {
  const typeMult =
    battedBallType === 'groundout' ||
    battedBallType === 'fielders_choice' ||
    battedBallType === 'double_play'
      ? 1.35
      : battedBallType === 'lineout'
        ? 0.72
        : battedBallType === 'popup'
          ? 0.32
          : 0.52;

  const ratingAdj = -((fielder.effectiveDefense - 65) / 35) * 0.0085;
  const baseAtPos = Math.max(
    0.006,
    BASELINE_ERROR_RATE + ratingAdj + fielder.errorRatePenalty * 1.45,
  );
  return clamp(baseAtPos * typeMult, 0.003, 0.24);
}

// ============================================================================
// 5. NON-DESTRUCTIVE SAVE HYDRATION (LOCALSTORAGE BACKWARD COMPATIBILITY)
// ============================================================================

export function hydrateSeasonDefense(state: SeasonState): SeasonState {
  const hydratePlayerDefense = (p: Player) => {
    if (typeof p.defense !== 'number' || !Number.isFinite(p.defense)) {
      p.defense = deriveDefaultDefense(p);
    } else {
      p.defense = Math.round(clamp(p.defense, 20, 99));
    }
  };

  Object.values(state.teams ?? {}).forEach((team) => {
    team.roster?.forEach(hydratePlayerDefense);
    team.minorRoster?.forEach(hydratePlayerDefense);
    syncTeamDefensiveAssignments(team);
    team.teamDefense = computeTeamDefenseProfile(team).teamEffectiveDefense;
  });

  state.freeAgents?.forEach(hydratePlayerDefense);
  state.draft?.prospects?.forEach(hydratePlayerDefense);

  return state;
}
