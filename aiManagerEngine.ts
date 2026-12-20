import type {
  AiManagerLeagueState,
  BattingStats,
  CpuTeamAiState,
  FieldPosition,
  PitchingStats,
  Player,
  Position,
  SeasonState,
  Team,
} from './baseballTypes';
import {
  ACTIVE_FIELD_POSITIONS,
  buildOptimalDefensiveAssignments,
  computeTeamDefenseProfile,
  evaluateDefensiveFit,
  getPlayerAssignedFieldPosition,
  getSafePlayerDefense,
  syncTeamDefensiveAssignments,
} from './defenseEngine';
import {isPlayerInjured} from './staffEngine';
import {
  computeLeverageIndex,
  hydrateBullpenStaminaOnPlayer,
  syncTeamBullpenOrder,
} from './utils/bullpenFatigue';
import {getPlatoonSplitMod} from './utils/paOutcomeModel';

/**
 * Master safety switch for IQ/leverage/platoon-aware late-game CPU offense
 * (smart pinch-hitting upgrades & late-game pinch-running).
 * When `false`, `evaluateCpuPinchHitDecision` reverts 100% to legacy behavior
 * and `evaluateCpuPinchRunDecision` always returns `null`.
 */
export const ENABLE_SMART_LATE_GAME_OFFENSE = true;

// ============================================================================
// PURE INTERNAL UTILITIES (ZERO CIRCULAR IMPORTS)
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function isPitcherPlayer(
  p: Pick<Player, 'role' | 'position'>,
): boolean {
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
 * Exact potential star calculation matching `PlayerComparisonView.tsx` (1.0★..5.0★).
 */
export function getPotentialStars(potential: number): number {
  const clamped = Math.max(55, Math.min(99, potential));
  const raw = 1.0 + ((clamped - 55) / 42) * 4.0;
  return Math.max(1.0, Math.min(5.0, Math.round(raw * 2) / 2));
}

function computeObpLocal(b: BattingStats | undefined): number {
  if (!b) return 0;
  const sf = typeof b.sf === 'number' && Number.isFinite(b.sf) ? b.sf : 0;
  const denom = b.ab + b.bb + sf;
  if (denom <= 0) return 0;
  return (b.h + b.bb) / denom;
}

function computeSlgLocal(b: BattingStats | undefined): number {
  if (!b || b.ab <= 0) return 0;
  const singles = Math.max(0, b.h - b.doubles - b.triples - b.hr);
  const tb = singles + 2 * b.doubles + 3 * b.triples + 4 * b.hr;
  return tb / b.ab;
}

function computeOpsLocal(b: BattingStats | undefined): number {
  return computeObpLocal(b) + computeSlgLocal(b);
}

function computeEraLocal(p: PitchingStats | undefined): number {
  if (!p || p.outs <= 0) return p && p.er > 0 ? 99.99 : 0;
  return (p.er * 27) / p.outs;
}

function recalcCpuTeamRatings(team: Team): void {
  syncTeamDefensiveAssignments(team);
  const starters = team.roster.filter((p) => p.lineupSlot !== null);
  const pitchers = team.roster.filter((p) => isPitcherPlayer(p));
  const avg = (arr: number[]) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 50;

  team.teamContact = avg(starters.map((p) => p.contact));
  team.teamPower = avg(starters.map((p) => p.power));
  team.teamSpeed = avg(starters.map((p) => p.speed));
  team.teamDefense = computeTeamDefenseProfile(team).teamEffectiveDefense;
  team.teamPitching = avg(pitchers.map((p) => p.overall));
  team.teamOverall = Math.round(
    team.teamContact * 0.22 +
      team.teamPower * 0.22 +
      team.teamSpeed * 0.08 +
      team.teamDefense * 0.12 +
      team.teamPitching * 0.36,
  );
}

// ============================================================================
// 1. INITIALIZATION, SAVE HYDRATION & NEW-SEASON RESET
// ============================================================================

function createDefaultCpuTeamAiState(): CpuTeamAiState {
  return {
    daysSinceRotation: randInt(0, 3),
    nextRotationGap: randInt(4, 7),
    gamesSinceLineupAudit: randInt(0, 5),
    nextLineupAuditGap: randInt(10, 14),
    daysSinceDepthAudit: randInt(0, 5),
    tempRestSwaps: [],
    injuryCallUps: [],
  };
}

export function createInitialAiManagerState(
  teamOrder: string[],
): AiManagerLeagueState {
  const byTeamId: Record<string, CpuTeamAiState> = {};
  for (const tid of teamOrder) {
    byTeamId[tid] = createDefaultCpuTeamAiState();
  }
  return {
    byTeamId,
    lastHeadlineDayIndex: -1,
    headlinesTodayCount: 0,
    lastLineupHeadlineDayIndex: -10,
    lastInjuryCallUpHeadlineDayIndex: -10,
  };
}

function getCpuTeamAiState(
  state: SeasonState,
  teamId: string,
): CpuTeamAiState {
  if (!state.aiManagerState) {
    state.aiManagerState = createInitialAiManagerState(state.teamOrder);
  }
  if (!state.aiManagerState.byTeamId[teamId]) {
    state.aiManagerState.byTeamId[teamId] = createDefaultCpuTeamAiState();
  }
  return state.aiManagerState.byTeamId[teamId];
}

/**
 * Safely hydrates `aiManagerState` and position-player `stamina` (0–100) for
 * both new franchises and existing `localStorage` saves without breaking
 * user rosters or active medical fatigue dilemmas.
 */
export function hydrateSeasonAiManager(state: SeasonState): SeasonState {
  const isLegacyMigration =
    !state.aiManagerState || typeof state.aiManagerState !== 'object';

  if (isLegacyMigration) {
    state.aiManagerState = createInitialAiManagerState(state.teamOrder ?? []);
  }

  const ai = state.aiManagerState!;
  if (!ai.byTeamId || typeof ai.byTeamId !== 'object') {
    ai.byTeamId = {};
  }
  if (
    typeof ai.lastHeadlineDayIndex !== 'number' ||
    !Number.isFinite(ai.lastHeadlineDayIndex)
  ) {
    ai.lastHeadlineDayIndex = -1;
  }
  if (
    typeof ai.headlinesTodayCount !== 'number' ||
    !Number.isFinite(ai.headlinesTodayCount)
  ) {
    ai.headlinesTodayCount = 0;
  }
  if (
    typeof ai.lastLineupHeadlineDayIndex !== 'number' ||
    !Number.isFinite(ai.lastLineupHeadlineDayIndex)
  ) {
    ai.lastLineupHeadlineDayIndex = -10;
  }
  if (
    typeof ai.lastInjuryCallUpHeadlineDayIndex !== 'number' ||
    !Number.isFinite(ai.lastInjuryCallUpHeadlineDayIndex)
  ) {
    ai.lastInjuryCallUpHeadlineDayIndex = -10;
  }

  for (const tid of state.teamOrder ?? Object.keys(state.teams ?? {})) {
    const existing = ai.byTeamId[tid];
    if (!existing || typeof existing !== 'object') {
      ai.byTeamId[tid] = createDefaultCpuTeamAiState();
    } else {
      if (
        typeof existing.daysSinceRotation !== 'number' ||
        !Number.isFinite(existing.daysSinceRotation)
      ) {
        existing.daysSinceRotation = 0;
      }
      if (
        typeof existing.nextRotationGap !== 'number' ||
        existing.nextRotationGap < 4 ||
        existing.nextRotationGap > 7
      ) {
        existing.nextRotationGap = randInt(4, 7);
      }
      if (
        typeof existing.gamesSinceLineupAudit !== 'number' ||
        !Number.isFinite(existing.gamesSinceLineupAudit)
      ) {
        existing.gamesSinceLineupAudit = 0;
      }
      if (
        typeof existing.nextLineupAuditGap !== 'number' ||
        existing.nextLineupAuditGap < 10 ||
        existing.nextLineupAuditGap > 14
      ) {
        existing.nextLineupAuditGap = randInt(10, 14);
      }
      if (
        typeof existing.daysSinceDepthAudit !== 'number' ||
        !Number.isFinite(existing.daysSinceDepthAudit)
      ) {
        existing.daysSinceDepthAudit = 0;
      }
      if (!Array.isArray(existing.tempRestSwaps)) {
        existing.tempRestSwaps = [];
      }
      if (!Array.isArray(existing.injuryCallUps)) {
        existing.injuryCallUps = [];
      }
    }
  }

  // Hydrate position-player & relief-pitcher carryover stamina (0..100; default 100)
  const hydratePlayerStamina = (p: Player) => {
    if (isPitcherPlayer(p)) {
      if (p.role === 'SP' && (typeof p.stamina !== 'number' || !Number.isFinite(p.stamina))) {
        p.stamina = 74;
      }
      hydrateBullpenStaminaOnPlayer(p, state.currentDayIndex ?? 0);
      return;
    }
    // Preserve active Play-Through-Pain dilemma stamina cap if present
    const hasPainCap = typeof p.fatiguedUntilDay === 'number';
    if (
      isLegacyMigration &&
      !hasPainCap
    ) {
      p.stamina = 100;
    } else if (typeof p.stamina !== 'number' || !Number.isFinite(p.stamina)) {
      p.stamina = 100;
    } else {
      p.stamina = Math.round(clamp(p.stamina, 0, 100));
    }
  };

  Object.values(state.teams ?? {}).forEach((team) => {
    team.roster?.forEach(hydratePlayerStamina);
    team.minorRoster?.forEach(hydratePlayerStamina);
  });
  state.freeAgents?.forEach(hydratePlayerStamina);

  return state;
}

export function resetAiManagerForNewSeason(state: SeasonState): void {
  state.aiManagerState = createInitialAiManagerState(state.teamOrder ?? []);
  Object.values(state.teams ?? {}).forEach((team) => {
    for (const p of [...(team.roster ?? []), ...(team.minorRoster ?? [])]) {
      if (!isPitcherPlayer(p)) {
        p.stamina = 100;
      } else {
        p.bullpenStamina = 100;
        if (p.role === 'RP' || p.role === 'CL') {
          p.stamina = 100;
        }
        p.consecutiveDaysPitched = 0;
        p.lastPitchedDay = -99;
        p.lastOutingPitches = 0;
        p.recentPitches3d = 0;
        p.recentPitchLog = [];
      }
      p.calledUpFromMinorsDay = undefined;
    }
  });
}

// ============================================================================
// 2. STRICT ROSTER & LINEUP INTEGRITY GUARD (CPU TEAMS ONLY)
// ============================================================================

/**
 * Guarantees every CPU team maintains:
 * - Zero duplicate player IDs across PLB & Minors
 * - Zero injured players in the starting lineup
 * - Exactly 9 healthy starting batters (slots 1..9) when 9 healthy hitters exist
 * - Valid defensive assignments & healthy pitching rotation/closer
 * STRICTLY skips the user's club (`team.id === userTeamId`).
 */
export function enforceCpuTeamRosterIntegrity(
  team: Team,
  userTeamId: string,
  opposingStarter?: Pick<Player, 'throws'> | null,
): void {
  if (!team || team.id === userTeamId) return;

  // 1. Deduplicate IDs across active PLB roster and Minor League roster
  const seenIds = new Set<string>();
  const cleanPlb: Player[] = [];
  for (const p of team.roster ?? []) {
    if (!p || !p.id || seenIds.has(p.id)) continue;
    seenIds.add(p.id);
    p.teamId = team.id;
    p.level = 'PLB';
    cleanPlb.push(p);
  }
  const cleanMinors: Player[] = [];
  for (const mp of team.minorRoster ?? []) {
    if (!mp || !mp.id || seenIds.has(mp.id)) continue;
    seenIds.add(mp.id);
    mp.teamId = team.id;
    mp.level = 'MILB';
    mp.lineupSlot = null;
    mp.rotationSlot = null;
    if (mp.role === 'STARTER') mp.role = 'BENCH';
    if (mp.role === 'CL') {
      mp.role = 'RP';
      mp.position = 'RP';
    }
    cleanMinors.push(mp);
  }
  team.roster = cleanPlb;
  team.minorRoster = cleanMinors;

  // 2. Ensure ZERO injured players or pitchers occupy batting lineup slots 1..9
  for (const p of team.roster) {
    if (isPitcherPlayer(p)) {
      p.lineupSlot = null;
      continue;
    }
    if (isPlayerInjured(p) && p.lineupSlot !== null) {
      p.lineupSlot = null;
      p.role = 'BENCH';
    }
  }

  // 3. Reconcile starting 9 healthy hitters with unique slots 1..9
  const healthyHitters = team.roster.filter(
    (p) => !isPitcherPlayer(p) && !isPlayerInjured(p),
  );
  const currentStarters = healthyHitters
    .filter((p) => p.lineupSlot !== null)
    .sort((a, b) => (a.lineupSlot ?? 99) - (b.lineupSlot ?? 99));

  const chosenStarters: Player[] = [];
  const chosenSet = new Set<string>();
  for (const s of currentStarters) {
    if (chosenStarters.length < 9 && !chosenSet.has(s.id)) {
      chosenStarters.push(s);
      chosenSet.add(s.id);
    }
  }

  if (chosenStarters.length < 9) {
    // Fill missing starter slots from healthy bench (prioritizing missing C/SS/CF then OVR + freshness + platoon tie-breaker)
    const benchPool = healthyHitters
      .filter((p) => !chosenSet.has(p.id))
      .sort((a, b) => {
        const aPlatoon = opposingStarter
          ? getPlatoonSplitMod(a, opposingStarter) * 100
          : 0;
        const bPlatoon = opposingStarter
          ? getPlatoonSplitMod(b, opposingStarter) * 100
          : 0;
        const aScore = a.overall + (a.stamina ?? 100) * 0.05 + aPlatoon;
        const bScore = b.overall + (b.stamina ?? 100) * 0.05 + bPlatoon;
        return bScore - aScore;
      });
    const hasPos = (pos: Position) =>
      chosenStarters.some((s) => s.position === pos);

    for (const premium of ['C', 'SS', 'CF'] as Position[]) {
      if (chosenStarters.length >= 9) break;
      if (!hasPos(premium)) {
        const idx = benchPool.findIndex((p) => p.position === premium);
        if (idx >= 0) {
          const [pick] = benchPool.splice(idx, 1);
          chosenStarters.push(pick);
          chosenSet.add(pick.id);
        }
      }
    }
    while (chosenStarters.length < 9 && benchPool.length > 0) {
      const pick = benchPool.shift()!;
      chosenStarters.push(pick);
      chosenSet.add(pick.id);
    }
  }

  // Assign clean unique 1..N slots to chosenStarters and BENCH to everyone else
  const occupiedSlots = new Set<number>();
  const needsSlot: Player[] = [];
  for (const s of chosenStarters) {
    s.role = 'STARTER';
    if (
      s.lineupSlot !== null &&
      s.lineupSlot >= 1 &&
      s.lineupSlot <= 9 &&
      !occupiedSlots.has(s.lineupSlot)
    ) {
      occupiedSlots.add(s.lineupSlot);
    } else {
      needsSlot.push(s);
    }
  }
  let slotCursor = 1;
  for (const s of needsSlot) {
    while (occupiedSlots.has(slotCursor) && slotCursor <= 9) slotCursor++;
    s.lineupSlot = slotCursor;
    occupiedSlots.add(slotCursor);
  }
  for (const p of team.roster) {
    if (!isPitcherPlayer(p) && !chosenSet.has(p.id)) {
      p.role = 'BENCH';
      p.lineupSlot = null;
    }
  }

  // 4. Keep defensive assignments strictly mapped to the active healthy 9 starters
  team.defensiveAssignments = buildOptimalDefensiveAssignments(
    team,
    chosenStarters,
  );

  // 5. Ensure healthy starting rotation (up to 5 healthy SPs) & closer
  const allPitchers = team.roster.filter((p) => isPitcherPlayer(p));
  const healthyPitchers = allPitchers.filter((p) => !isPlayerInjured(p));

  const healthySps = healthyPitchers.filter((p) => p.role === 'SP');
  if (healthySps.length < 5) {
    const promotableRps = healthyPitchers
      .filter((p) => p.role === 'RP')
      .sort((a, b) => b.stamina - a.stamina || b.overall - a.overall);
    while (healthySps.length < 5 && promotableRps.length > 0) {
      const rp = promotableRps.shift()!;
      rp.role = 'SP';
      rp.position = 'SP';
      healthySps.push(rp);
    }
  }

  // Normalize rotationSlot 1..5 cleanly on SPs (extra healthy SPs stay role 'SP' with rotationSlot = null in long relief!)
  const spList = allPitchers
    .filter((p) => p.role === 'SP')
    .sort((a, b) => {
      const aInj = isPlayerInjured(a) ? 1 : 0;
      const bInj = isPlayerInjured(b) ? 1 : 0;
      if (aInj !== bInj) return aInj - bInj;
      return (a.rotationSlot ?? 99) - (b.rotationSlot ?? 99) || b.overall - a.overall;
    });
  let rotNum = 1;
  for (const sp of spList) {
    if (!isPlayerInjured(sp) && rotNum <= 5) {
      sp.rotationSlot = rotNum++;
      sp.bullpenSlot = null;
    } else {
      sp.rotationSlot = null;
    }
  }
  team.rotationIndex = 0;

  const healthyClosers = healthyPitchers.filter((p) => p.role === 'CL');
  if (healthyClosers.length === 0) {
    const bestRp = healthyPitchers
      .filter((p) => p.role === 'RP')
      .sort((a, b) => b.velocity - a.velocity || b.overall - a.overall)[0];
    if (bestRp) {
      bestRp.role = 'CL';
      bestRp.position = 'CL';
      bestRp.rotationSlot = null;
    }
  } else if (healthyClosers.length > 1) {
    healthyClosers.sort((a, b) => b.overall - a.overall);
    for (const extra of healthyClosers.slice(1)) {
      extra.role = 'RP';
      extra.position = 'RP';
    }
  }

  syncTeamBullpenOrder(team);
  recalcCpuTeamRatings(team);
}

// ============================================================================
// 3. DAILY HITTER STAMINA / FATIGUE TRACKING (ALL POSITION PLAYERS)
// ============================================================================

export function applyDailyHitterStaminaUpdate(
  state: SeasonState,
  startedBatterIds: Set<string>,
  subBatterIds: Set<string>,
  isOffDay: boolean,
): void {
  hydrateSeasonAiManager(state);

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;
    const medLvl = team.ballparkState?.facilities?.medical ?? 1;
    const trainLvl = team.ballparkState?.facilities?.training ?? 1;

    for (const p of team.roster) {
      if (isPitcherPlayer(p)) continue;

      const cur =
        typeof p.stamina === 'number' && Number.isFinite(p.stamina)
          ? p.stamina
          : 100;
      const painCap =
        typeof p.fatiguedUntilDay === 'number' &&
        state.currentDayIndex < p.fatiguedUntilDay
          ? 80
          : 100;

      if (!isOffDay && startedBatterIds.has(p.id)) {
        const assignedPos = getPlayerAssignedFieldPosition(team, p.id);
        const playedCatcher =
          assignedPos === 'C' || (assignedPos === null && p.position === 'C');
        const playedDh = assignedPos === 'DH';

        let drain = playedCatcher
          ? randInt(8, 12)
          : playedDh
            ? randInt(4, 7)
            : randInt(5, 9);

        // High-tier Medical facility slightly cushions daily wear
        if (medLvl >= 3 && Math.random() < (medLvl - 2) * 0.14) {
          drain = Math.max(3, drain - 1);
        }
        p.stamina = Math.round(clamp(cur - drain, 15, painCap));
      } else if (!isOffDay && subBatterIds.has(p.id)) {
        // Late-game pinch-hitter / def sub only played 1-2 innings -> net recovery
        const rec = randInt(12, 17);
        p.stamina = Math.round(clamp(cur + rec, 0, painCap));
      } else {
        // Full rest day on bench or league off-day (+18..+25 stamina recovery)
        const trainBonus = trainLvl >= 4 ? 2 : 0;
        const rec = randInt(18, 25) + trainBonus;
        p.stamina = Math.round(clamp(cur + rec, 0, painCap));
      }
    }

    // Keep minor league position players fresh
    for (const mp of team.minorRoster ?? []) {
      if (isPitcherPlayer(mp)) continue;
      mp.stamina = 100;
    }
  }
}

// ============================================================================
// 4. PRE-GAME CPU BENCH ROTATION & STARTER FATIGUE MANAGEMENT
// ============================================================================

function scoreBenchReplacementForStarter(
  bench: Player,
  starter: Player,
  starterFieldPos: FieldPosition,
  preferYouth: boolean,
  opposingStarter?: Pick<Player, 'throws'> | null,
): number {
  const fit = evaluateDefensiveFit(bench, starterFieldPos);
  // Avoid severe defensive mismatches (e.g., non-catcher catching)
  if (fit.status === 'severe') return -999;

  let score = bench.overall * 0.8 + fit.effectiveDefense * 0.45;
  if (fit.status === 'natural') score += 38;
  else if (fit.status === 'secondary') score += 16;
  else score -= 18;

  if (starterFieldPos === 'DH') {
    score = bench.contact * 0.48 + bench.power * 0.42 + bench.overall * 0.35 + 24;
  }

  if (preferYouth && (bench.age <= 24 || bench.potential >= 80)) {
    score += 22 + (bench.potential - 70) * 0.35;
  }
  const stam = typeof bench.stamina === 'number' ? bench.stamina : 100;
  if (stam >= 88) score += 6;
  if (opposingStarter) {
    score += getPlatoonSplitMod(bench, opposingStarter) * 150;
  }
  return score;
}

function executeTempRestSwapForCpu(
  team: Team,
  aiState: CpuTeamAiState,
  starter: Player,
  bench: Player,
  dayIndex: number,
): boolean {
  const slot = starter.lineupSlot;
  if (slot === null) return false;

  const assignedPos = getPlayerAssignedFieldPosition(team, starter.id);
  starter.lineupSlot = null;
  starter.role = 'BENCH';
  bench.lineupSlot = slot;
  bench.role = 'STARTER';

  aiState.tempRestSwaps.push({
    restedStarterId: starter.id,
    tempStarterId: bench.id,
    lineupSlot: slot,
    assignedFieldPos: assignedPos,
    restedOnDayIndex: dayIndex,
  });

  const active9 = team.roster.filter((p) => p.lineupSlot !== null);
  team.defensiveAssignments = buildOptimalDefensiveAssignments(team, active9);
  return true;
}

function restorePendingCpuTempSwaps(
  team: Team,
  aiState: CpuTeamAiState,
  forceRestoreAll = false,
): boolean {
  if (aiState.tempRestSwaps.length === 0) return false;
  let changed = false;
  const remainingSwaps: typeof aiState.tempRestSwaps = [];

  for (const swap of aiState.tempRestSwaps) {
    const rested = team.roster.find((p) => p.id === swap.restedStarterId);
    const temp = team.roster.find((p) => p.id === swap.tempStarterId);

    // Discard if either player moved off the roster or rested starter is now injured
    if (!rested || !temp || isPlayerInjured(rested)) {
      continue;
    }

    // If temp starter is no longer in the starting lineup (e.g. superseded), skip
    if (temp.lineupSlot === null || rested.lineupSlot !== null) {
      continue;
    }

    const restedStam =
      typeof rested.stamina === 'number' && Number.isFinite(rested.stamina)
        ? rested.stamina
        : 100;

    if (forceRestoreAll || restedStam >= 75) {
      const slot = temp.lineupSlot;
      temp.lineupSlot = null;
      temp.role = 'BENCH';
      rested.lineupSlot = slot;
      rested.role = 'STARTER';
      changed = true;
    } else {
      // Keep resting one more day until stamina recovers >= 75
      remainingSwaps.push(swap);
    }
  }

  aiState.tempRestSwaps = remainingSwaps;
  if (changed) {
    const active9 = team.roster.filter((p) => p.lineupSlot !== null);
    team.defensiveAssignments = buildOptimalDefensiveAssignments(team, active9);
  }
  return changed;
}

/**
 * Runs BEFORE daily games are simulated for all 29 CPU-controlled clubs:
 * 1. Restores rested starters from prior 1-day rest swaps.
 * 2. Rotates any fatigued starter (`stamina < 70%`) to the bench for a rest day.
 * 3. Every 4–7 games (or during non-contending stretches), rotates promising
 *    young bench prospects / rested bench players into starting spots.
 * STRICTLY skips `state.userTeamId`!
 */
export function runPreGameCpuManagers(
  state: SeasonState,
  playingTeamIds: Set<string>,
  opposingStarterByTeamId?: Record<string, Pick<Player, 'throws'> | null>,
): void {
  if (state.phase !== 'REGULAR') return;
  hydrateSeasonAiManager(state);

  for (const tid of state.teamOrder) {
    if (tid === state.userTeamId) continue; // STRICT CPU-ONLY GUARD
    const team = state.teams[tid];
    if (!team) continue;

    const opposingStarter = opposingStarterByTeamId?.[tid] ?? null;
    const aiState = getCpuTeamAiState(state, tid);
    let touched = restorePendingCpuTempSwaps(team, aiState, false);

    if (!playingTeamIds.has(tid)) {
      if (touched) {
        enforceCpuTeamRosterIntegrity(team, state.userTeamId, opposingStarter);
      }
      continue;
    }

    const gamesPlayed = team.wins + team.losses;
    const winPct = gamesPlayed > 0 ? team.wins / gamesPlayed : 0.5;
    const isNonContending = state.currentDayIndex >= 35 && winPct < 0.46;

    const usedBenchToday = new Set<string>(
      aiState.tempRestSwaps.map((s) => s.tempStarterId),
    );
    const restedToday = new Set<string>(
      aiState.tempRestSwaps.map((s) => s.restedStarterId),
    );
    let swapsToday = 0;

    // 1. IMMEDIATE DAILY FATIGUE CHECK: any starter below 70% stamina gets rested
    const startersByFatigue = team.roster
      .filter(
        (p) =>
          p.lineupSlot !== null &&
          !isPitcherPlayer(p) &&
          !isPlayerInjured(p) &&
          !usedBenchToday.has(p.id),
      )
      .sort((a, b) => (a.stamina ?? 100) - (b.stamina ?? 100));

    for (const starter of startersByFatigue) {
      if (swapsToday >= 2) break;
      const stam = typeof starter.stamina === 'number' ? starter.stamina : 100;
      if (stam >= 70) break;

      const starterPos =
        getPlayerAssignedFieldPosition(team, starter.id) ??
        (starter.position as FieldPosition);

      const benchCands = team.roster
        .filter(
          (p) =>
            p.lineupSlot === null &&
            !isPitcherPlayer(p) &&
            !isPlayerInjured(p) &&
            !restedToday.has(p.id) &&
            !usedBenchToday.has(p.id) &&
            (p.stamina ?? 100) >= 74,
        )
        .map((b) => ({
          b,
          score: scoreBenchReplacementForStarter(
            b,
            starter,
            starterPos,
            isNonContending,
            opposingStarter,
          ),
        }))
        .filter((x) => x.score > -100)
        .sort((a, b) => b.score - a.score);

      if (benchCands[0]) {
        if (
          executeTempRestSwapForCpu(
            team,
            aiState,
            starter,
            benchCands[0].b,
            state.currentDayIndex,
          )
        ) {
          usedBenchToday.add(benchCands[0].b.id);
          restedToday.add(starter.id);
          swapsToday++;
          touched = true;
        }
      }
    }

    // 2. PERIODIC BENCH ROTATION & YOUNG PROSPECT DEVELOPMENT (EVERY 4–7 GAMES)
    aiState.daysSinceRotation += 1;
    const duePeriodicRotation =
      aiState.daysSinceRotation >= aiState.nextRotationGap;
    if (duePeriodicRotation) {
      aiState.daysSinceRotation = 0;
      aiState.nextRotationGap = randInt(4, 7);
    }

    if (swapsToday < 2 && (duePeriodicRotation || (isNonContending && Math.random() < 0.25))) {
      const healthyBench = team.roster.filter(
        (p) =>
          p.lineupSlot === null &&
          !isPitcherPlayer(p) &&
          !isPlayerInjured(p) &&
          !restedToday.has(p.id) &&
          !usedBenchToday.has(p.id) &&
          (p.stamina ?? 100) >= 78,
      );

      // Prioritize promising young bench prospects (age <= 24 or potential >= 80)
      const youngBench = healthyBench
        .filter((p) => p.age <= 24 || p.potential >= 80)
        .sort((a, b) => b.potential - a.potential || b.overall - a.overall);
      const targetBench =
        youngBench[0] ??
        [...healthyBench].sort((a, b) => b.overall - a.overall)[0];

      if (targetBench) {
        const eligibleStarters = team.roster
          .filter(
            (p) =>
              p.lineupSlot !== null &&
              !isPitcherPlayer(p) &&
              !isPlayerInjured(p) &&
              !usedBenchToday.has(p.id) &&
              (isNonContending ? p.age >= 26 || (p.stamina ?? 100) < 86 : (p.stamina ?? 100) < 90),
          )
          .map((s) => {
            const sPos =
              getPlayerAssignedFieldPosition(team, s.id) ??
              (s.position as FieldPosition);
            const fit = evaluateDefensiveFit(targetBench, sPos);
            if (fit.status === 'severe') return {s, score: -999};
            const fatigueNeed = 100 - (s.stamina ?? 100);
            const fitBonus =
              sPos === 'DH'
                ? 22
                : fit.status === 'natural'
                  ? 34
                  : fit.status === 'secondary'
                    ? 14
                    : -16;
            const ageBonus = isNonContending && s.age >= 29 ? 12 : 0;
            return {s, score: fatigueNeed * 1.15 + fitBonus + ageBonus};
          })
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score);

        if (eligibleStarters[0]) {
          if (
            executeTempRestSwapForCpu(
              team,
              aiState,
              eligibleStarters[0].s,
              targetBench,
              state.currentDayIndex,
            )
          ) {
            touched = true;
          }
        }
      }
    }

    if (touched) {
      enforceCpuTeamRosterIntegrity(team, state.userTeamId, opposingStarter);
    }
  }
}

// ============================================================================
// 5. LATE-GAME TACTICS FOR CPU TEAMS (FAST SIM + LIVE GAME DAY)
// ============================================================================

export interface LateGameBatterProfile {
  playerId: string;
  name: string;
  position: Position;
  defensivePosition?: FieldPosition;
  bats?: Player['bats'];
  age: number;
  contact: number;
  power: number;
  speed: number;
  defense: number;
  stamina: number;
  overall: number;
  potential: number;
  seasonAb: number;
  seasonAvg: number;
}

const PLATOON_PINCH_HIT_WEIGHT = 200; // +0.03 -> +6 pts, -0.02 -> -4 pts (10-pt swing on 0..100 offense scale)

function computeLateGameOffense(
  b: Pick<LateGameBatterProfile, 'contact' | 'power'>,
): number {
  return b.contact * 0.52 + b.power * 0.48;
}

export interface CpuPinchHitDecisionInput {
  inning: number;
  battingRuns: number;
  fieldingRuns: number;
  runnersOnBase: boolean;
  currentBatter: LateGameBatterProfile;
  availableBench: LateGameBatterProfile[];
  alreadySubbedCount: number;
  activePitcher?: Pick<Player, 'throws'> | null;
  /** Batting club manager's highLeverageBullpenIq (0..1) */
  managerIq?: number;
  /** Current plate-appearance leverage index from computeLeverageIndex */
  leverage?: number;
  /** Current outs in the half-inning (0, 1, or 2) */
  outs?: number;
  /** Opposing active pitcher quality (`overall`) */
  activePitcherOverall?: number;
}

/**
 * Evaluates whether a CPU manager should deploy a pinch-hitter in the 7th+
 * inning of a close game (score diff <= 2) with runners on base or trailing/tied.
 * Incorporates handedness platoon matchups (`getPlatoonSplitMod * 200`), and when
 * `ENABLE_SMART_LATE_GAME_OFFENSE` is enabled and smart inputs are supplied,
 * scales platoon weight by manager IQ and reliever quality, shifts required bench
 * edge, adds a high-leverage unfavorable-matchup trigger, and protects strong bats (`>= 80`).
 */
export function evaluateCpuPinchHitDecision(
  params: CpuPinchHitDecisionInput,
): LateGameBatterProfile | null {
  const {
    inning,
    battingRuns,
    fieldingRuns,
    runnersOnBase,
    currentBatter,
    availableBench,
    alreadySubbedCount,
    activePitcher,
    managerIq,
    leverage,
    outs,
    activePitcherOverall,
  } = params;
  void outs;

  if (inning < 7 || availableBench.length === 0 || alreadySubbedCount >= 3) {
    return null;
  }
  const scoreDiff = battingRuns - fieldingRuns;
  if (Math.abs(scoreDiff) > 2) return null;
  if (!runnersOnBase && scoreDiff > 0) return null;

  const isColdHitter =
    currentBatter.seasonAb >= 20 && currentBatter.seasonAvg < 0.215;
  const currentOffense = computeLateGameOffense(currentBatter);
  const isWeakBat = currentOffense < 62;
  const isFatigued = currentBatter.stamina < 65;

  const currentPlatoonMod = activePitcher
    ? getPlatoonSplitMod(currentBatter, activePitcher)
    : 0;
  const isHighLeveragePlatoonSpot =
    Boolean(activePitcher) &&
    currentPlatoonMod < 0 &&
    (runnersOnBase || scoreDiff <= 0) &&
    currentOffense < 74;

  const useSmartMode =
    ENABLE_SMART_LATE_GAME_OFFENSE &&
    (managerIq !== undefined ||
      leverage !== undefined ||
      activePitcherOverall !== undefined);

  if (!useSmartMode) {
    if (
      !isColdHitter &&
      !isWeakBat &&
      !isFatigued &&
      !isHighLeveragePlatoonSpot
    ) {
      return null;
    }

    const requiredEdge = isColdHitter || isFatigued ? 2 : isWeakBat ? 5 : 7;
    const currentPlatoonScore = currentPlatoonMod * PLATOON_PINCH_HIT_WEIGHT;
    const currentEffectiveScore = currentOffense + currentPlatoonScore;
    let bestBench: LateGameBatterProfile | null = null;
    let bestEdge = -Infinity;

    for (const bench of availableBench) {
      const benchOffense = computeLateGameOffense(bench);
      const benchPlatoonScore = activePitcher
        ? getPlatoonSplitMod(bench, activePitcher) * PLATOON_PINCH_HIT_WEIGHT
        : 0;
      const coldBonus =
        isColdHitter && (bench.seasonAb < 15 || bench.seasonAvg >= 0.245)
          ? 4
          : 0;
      const edge =
        benchOffense + benchPlatoonScore + coldBonus - currentEffectiveScore;
      if (edge >= requiredEdge && edge > bestEdge) {
        bestEdge = edge;
        bestBench = bench;
      }
    }

    return bestBench;
  }

  // Smart late-game pinch-hitting (manager IQ, leverage, pitcher quality, strong-bat protection)
  const iq = clamp(
    typeof managerIq === 'number' && Number.isFinite(managerIq)
      ? managerIq
      : 0.6,
    0,
    1,
  );
  const hasLegacyTrigger =
    isColdHitter || isWeakBat || isFatigued || isHighLeveragePlatoonSpot;

  let triggered = hasLegacyTrigger;
  if (!triggered) {
    const hasFavorableBenchPlatoon =
      Boolean(activePitcher) &&
      availableBench.some((b) => getPlatoonSplitMod(b, activePitcher) > 0);
    const lev =
      typeof leverage === 'number' && Number.isFinite(leverage) ? leverage : 0;
    if (
      currentPlatoonMod < 0 &&
      hasFavorableBenchPlatoon &&
      lev >= 1.3 &&
      inning >= 7 &&
      currentOffense < 80
    ) {
      // Single IQ roll only when conditions 1-5 hold and no legacy trigger fired
      if (Math.random() < iq) {
        triggered = true;
      }
    }
  }
  if (!triggered) return null;

  let pitcherQualityAdj = 0;
  if (
    typeof activePitcherOverall === 'number' &&
    Number.isFinite(activePitcherOverall)
  ) {
    if (activePitcherOverall >= 75) {
      pitcherQualityAdj = clamp(
        0.05 + ((activePitcherOverall - 75) / 15) * 0.1,
        0.05,
        0.15,
      );
    } else if (activePitcherOverall < 55) {
      pitcherQualityAdj = -clamp(
        0.05 + ((55 - activePitcherOverall) / 15) * 0.1,
        0.05,
        0.15,
      );
    }
  }

  const platoonWeight =
    PLATOON_PINCH_HIT_WEIGHT * (0.7 + 0.6 * iq) * (1 + pitcherQualityAdj);
  const baseRequiredEdge = isColdHitter || isFatigued ? 2 : isWeakBat ? 5 : 7;
  const shiftedRequiredEdge = Math.max(1, baseRequiredEdge - (iq - 0.6) * 6);
  // Strong-bat protection: do not pinch-hit for offense >= 80 unless fatigued or edge >= 12
  const requiredEdge =
    currentOffense >= 80 && !isFatigued
      ? Math.max(shiftedRequiredEdge, 12)
      : shiftedRequiredEdge;

  const currentPlatoonScore = currentPlatoonMod * platoonWeight;
  const currentEffectiveScore = currentOffense + currentPlatoonScore;
  let bestBench: LateGameBatterProfile | null = null;
  let bestEdge = -Infinity;

  for (const bench of availableBench) {
    const benchOffense = computeLateGameOffense(bench);
    const benchPlatoonScore = activePitcher
      ? getPlatoonSplitMod(bench, activePitcher) * platoonWeight
      : 0;
    const coldBonus =
      isColdHitter && (bench.seasonAb < 15 || bench.seasonAvg >= 0.245) ? 4 : 0;
    const edge =
      benchOffense + benchPlatoonScore + coldBonus - currentEffectiveScore;
    if (edge >= requiredEdge && edge > bestEdge) {
      bestEdge = edge;
      bestBench = bench;
    }
  }

  return bestBench;
}

export interface CpuPinchRunDecisionInput {
  inning: number;
  battingRuns: number;
  fieldingRuns: number;
  outs: number;
  runnerOnFirst: LateGameBatterProfile | null;
  runnerOnSecond: LateGameBatterProfile | null;
  availableBench: LateGameBatterProfile[];
  alreadySubbedCount: number;
  alreadyPinchRan: boolean;
  managerIq: number;
  leverage: number;
}

export interface CpuPinchRunDecisionResult {
  baseIndex: 0 | 1;
  runner: LateGameBatterProfile;
}

/**
 * Evaluates whether a CPU manager should deploy a late-game pinch-runner in the
 * 8th+ inning of a tied or down-1 game (0–1 outs, leverage >= 1.2, max 1 pinch-run
 * per club per game, max 3 total subs). Prefers upgrading 2B over 1B, protects
 * catchers and strong bats (`offense >= 78`, unless tied in the 9th+), and rolls
 * once against the batting manager's IQ (`highLeverageBullpenIq`).
 */
export function evaluateCpuPinchRunDecision(
  params: CpuPinchRunDecisionInput,
): CpuPinchRunDecisionResult | null {
  if (!ENABLE_SMART_LATE_GAME_OFFENSE) return null;

  const {
    inning,
    battingRuns,
    fieldingRuns,
    outs,
    runnerOnFirst,
    runnerOnSecond,
    availableBench,
    alreadySubbedCount,
    alreadyPinchRan,
    managerIq,
    leverage,
  } = params;

  if (
    inning < 8 ||
    outs > 1 ||
    !(battingRuns === fieldingRuns || fieldingRuns - battingRuns === 1) ||
    leverage < 1.2 ||
    alreadySubbedCount >= 3 ||
    alreadyPinchRan ||
    availableBench.length === 0
  ) {
    return null;
  }

  const isTiedNinthOrLater = inning >= 9 && battingRuns === fieldingRuns;

  const findBestCandidateForRunner = (
    targetRunner: LateGameBatterProfile | null,
  ): LateGameBatterProfile | null => {
    if (!targetRunner) return null;
    if (targetRunner.speed >= 55) return null;
    if (
      targetRunner.position === 'C' ||
      targetRunner.defensivePosition === 'C'
    ) {
      return null;
    }
    const runnerOffense = computeLateGameOffense(targetRunner);
    if (runnerOffense >= 78 && !isTiedNinthOrLater) {
      return null;
    }

    let bestCandidate: LateGameBatterProfile | null = null;
    let bestScore = -Infinity;

    for (const candidate of availableBench) {
      if (candidate.speed < 66) continue;
      const posMatch =
        candidate.position === targetRunner.position ||
        (targetRunner.defensivePosition !== undefined &&
          candidate.position === targetRunner.defensivePosition);
      if (candidate.defense < 40 && !posMatch) continue;

      const candidateOffense = computeLateGameOffense(candidate);
      const score =
        candidate.speed -
        targetRunner.speed -
        Math.max(0, runnerOffense - candidateOffense) * 0.35;
      if (score >= 12 && score > bestScore) {
        bestScore = score;
        bestCandidate = candidate;
      }
    }

    return bestCandidate;
  };

  // Prefer 2B (baseIndex 1) first, then 1B (baseIndex 0)
  let pick: CpuPinchRunDecisionResult | null = null;
  const secondBaseSub = findBestCandidateForRunner(runnerOnSecond);
  if (secondBaseSub) {
    pick = {baseIndex: 1, runner: secondBaseSub};
  } else {
    const firstBaseSub = findBestCandidateForRunner(runnerOnFirst);
    if (firstBaseSub) {
      pick = {baseIndex: 0, runner: firstBaseSub};
    }
  }

  if (!pick) return null;

  const iq = clamp(
    typeof managerIq === 'number' && Number.isFinite(managerIq) ? managerIq : 0,
    0,
    1,
  );
  if (Math.random() >= iq) {
    return null;
  }

  return pick;
}

export interface DefensiveSlotCandidate {
  fieldPos: Exclude<FieldPosition, 'DH'>;
  playerId: string;
  name: string;
  effectiveDefense: number;
}

/**
 * Evaluates whether a CPU manager protecting a narrow 1–3 run lead in the 8th
 * or 9th inning should sub in a defensive replacement (+10 DEF upgrade for a
 * fielder with DEF < 65).
 */
export function evaluateCpuDefensiveReplacement(params: {
  inning: number;
  fieldingLead: number;
  activeFielders: DefensiveSlotCandidate[];
  availableBench: Array<{
    playerId: string;
    name: string;
    position: Position;
    defense: number;
    playerRef?: Player;
  }>;
}): {
  fieldPos: Exclude<FieldPosition, 'DH'>;
  outgoingPlayerId: string;
  outgoingName: string;
  outgoingDef: number;
  incomingPlayerId: string;
  incomingName: string;
  incomingDef: number;
} | null {
  const {inning, fieldingLead, activeFielders, availableBench} = params;
  if (inning < 8 || inning > 9) return null;
  if (fieldingLead < 1 || fieldingLead > 3) return null;
  if (availableBench.length === 0) return null;

  const weakFielders = activeFielders
    .filter((f) => f.effectiveDefense < 65)
    .sort((a, b) => a.effectiveDefense - b.effectiveDefense);

  for (const weak of weakFielders) {
    let bestBench: {
      playerId: string;
      name: string;
      effDef: number;
      gain: number;
    } | null = null;

    for (const bench of availableBench) {
      const pseudoPlayer =
        bench.playerRef ??
        ({
          id: bench.playerId,
          position: bench.position,
          role: 'BENCH',
          defense: bench.defense,
        } as Player);
      const fit = evaluateDefensiveFit(pseudoPlayer, weak.fieldPos);
      if (fit.status !== 'natural' && fit.status !== 'secondary') continue;
      const gain = fit.effectiveDefense - weak.effectiveDefense;
      if (gain >= 10 && (!bestBench || gain > bestBench.gain)) {
        bestBench = {
          playerId: bench.playerId,
          name: bench.name,
          effDef: fit.effectiveDefense,
          gain,
        };
      }
    }

    if (bestBench) {
      return {
        fieldPos: weak.fieldPos,
        outgoingPlayerId: weak.playerId,
        outgoingName: weak.name,
        outgoingDef: weak.effectiveDefense,
        incomingPlayerId: bestBench.playerId,
        incomingName: bestBench.name,
        incomingDef: bestBench.effDef,
      };
    }
  }

  return null;
}

/**
 * Evaluates whether a CPU manager in the 8th/9th inning of a blowout
 * (Math.abs(scoreDiff) >= 6) should sub in a young bench prospect (age <= 24)
 * for a tired veteran to give them development at-bats.
 */
export function evaluateCpuBlowoutYouthSub(params: {
  inning: number;
  scoreDiffAbs: number;
  activeStarters: Array<{
    lineIndex: number;
    playerId: string;
    name: string;
    position: Position;
    age: number;
    stamina: number;
  }>;
  availableBench: LateGameBatterProfile[];
}): {
  lineIndex: number;
  outgoingPlayerId: string;
  outgoingName: string;
  incomingBench: LateGameBatterProfile;
} | null {
  const {inning, scoreDiffAbs, activeStarters, availableBench} = params;
  if (inning < 8 || scoreDiffAbs < 6) return null;

  const youngBench = availableBench
    .filter((b) => b.age <= 24)
    .sort((a, b) => b.potential - a.potential || b.overall - a.overall);
  if (youngBench.length === 0) return null;

  const incoming = youngBench[0];
  const vetCands = activeStarters
    .filter((s) => s.age >= 27 || s.stamina < 80)
    .sort((a, b) => {
      const aSamePos = a.position === incoming.position ? 1 : 0;
      const bSamePos = b.position === incoming.position ? 1 : 0;
      if (bSamePos !== aSamePos) return bSamePos - aSamePos;
      return a.stamina - b.stamina || b.age - a.age;
    });

  const target = vetCands[0];
  if (!target) return null;

  return {
    lineIndex: target.lineIndex,
    outgoingPlayerId: target.playerId,
    outgoingName: target.name,
    incomingBench: incoming,
  };
}

// ============================================================================
// 6. MERIT-BASED LINEUP PROMOTIONS/DEMOTIONS & DYNAMIC BATTING ORDER (SILENT)
// ============================================================================

function runCpuMeritLineupAudit(
  _state: SeasonState,
  team: Team,
  aiState: CpuTeamAiState,
  _dateStr: string,
): boolean {
  // Restore any 1-day rest swaps before running the permanent merit audit
  restorePendingCpuTempSwaps(team, aiState, true);

  let changed = false;

  const healthyStarters = team.roster.filter(
    (p) => p.lineupSlot !== null && !isPitcherPlayer(p) && !isPlayerInjured(p),
  );
  const healthyBench = team.roster.filter(
    (p) => p.lineupSlot === null && !isPitcherPlayer(p) && !isPlayerInjured(p),
  );

  // Step 1: Compare healthy bench hitters vs struggling starters at compatible positions (or DH)
  let bestSwapScore = 0;
  let bestPair: {bench: Player; starter: Player; bOps: number} | null = null;

  for (const bench of healthyBench) {
    const bAb = bench.batting.ab;
    const bOps = computeOpsLocal(bench.batting);

    for (const starter of healthyStarters) {
      const sAb = starter.batting.ab;
      const sOps = computeOpsLocal(starter.batting);

      const sFieldPos =
        getPlayerAssignedFieldPosition(team, starter.id) ??
        (starter.position as FieldPosition);
      const fit = evaluateDefensiveFit(bench, sFieldPos);

      // Allow swap if natural, secondary, or starter is DH (or bench has strong bat and another starter covers defense)
      const isCompatible =
        sFieldPos === 'DH' ||
        fit.status === 'natural' ||
        fit.status === 'secondary';
      if (!isCompatible) continue;

      // Never leave C without a natural catcher on the active 9
      if (sFieldPos === 'C' && bench.position !== 'C') {
        const anotherCatcherStarting = healthyStarters.some(
          (x) => x.id !== starter.id && x.position === 'C',
        );
        if (!anotherCatcherStarting) continue;
      }

      const meritPerformanceEdge =
        bAb >= 30 && sAb >= 30 && bOps >= sOps + 0.085;
      const meritTalentSlumpEdge =
        bench.overall >= starter.overall + 3 && sAb >= 25 && sOps < 0.67;
      const clearTalentEdge =
        bench.overall >= starter.overall + 5 && (sAb < 25 || sOps < 0.72);

      if (meritPerformanceEdge || meritTalentSlumpEdge || clearTalentEdge) {
        const score =
          (meritPerformanceEdge ? (bOps - sOps) * 140 : 0) +
          (bench.overall - starter.overall) * 2.5 +
          (fit.status === 'natural' ? 10 : 0);
        if (score > bestSwapScore) {
          bestSwapScore = score;
          bestPair = {bench, starter, bOps};
        }
      }
    }
  }

  if (bestPair) {
    const {bench, starter} = bestPair;
    const inheritedSlot = starter.lineupSlot;
    starter.lineupSlot = null;
    starter.role = 'BENCH';
    bench.lineupSlot = inheritedSlot;
    bench.role = 'STARTER';
    changed = true;
  }

  // Step 2: Dynamic Batting Order Optimization (Slots 1..9)
  const active9 = team.roster.filter(
    (p) => p.lineupSlot !== null && !isPitcherPlayer(p) && !isPlayerInjured(p),
  );
  if (active9.length === 9) {
    const prevSlotMap = new Map<string, number>();
    for (const p of active9) {
      prevSlotMap.set(p.id, p.lineupSlot ?? 9);
    }

    const formMap = new Map<
      string,
      {
        blendedOps: number;
        blendedObp: number;
        powerNorm: number;
        speedNorm: number;
        contactNorm: number;
        liveOps: number;
        ab: number;
      }
    >();

    for (const p of active9) {
      const ab = p.batting.ab;
      const liveOps = computeOpsLocal(p.batting);
      const liveObp = computeObpLocal(p.batting);
      const expectedOps =
        0.58 + (p.contact * 0.52 + p.power * 0.48 - 45) * 0.0062;
      const expectedObp =
        0.265 + (p.contact * 0.72 + p.power * 0.28 - 45) * 0.0024;
      const sampleWeight =
        ab >= 30 ? clamp((ab - 12) / 95, 0.25, 0.76) : clamp(ab / 120, 0, 0.22);

      formMap.set(p.id, {
        blendedOps: expectedOps * (1 - sampleWeight) + liveOps * sampleWeight,
        blendedObp: expectedObp * (1 - sampleWeight) + liveObp * sampleWeight,
        powerNorm: p.power / 100,
        speedNorm: p.speed / 100,
        contactNorm: p.contact / 100,
        liveOps,
        ab,
      });
    }

    const pool = [...active9];
    const takeBest = (scoreFn: (p: Player) => number): Player => {
      let bestIdx = 0;
      let bestVal = -Infinity;
      for (let i = 0; i < pool.length; i++) {
        const val = scoreFn(pool[i]);
        if (val > bestVal) {
          bestVal = val;
          bestIdx = i;
        }
      }
      return pool.splice(bestIdx, 1)[0];
    };

    // Slot 1 (Leadoff): Best OBP + Speed
    const slot1 = takeBest((p) => {
      const f = formMap.get(p.id)!;
      return f.blendedObp * 1.45 + f.speedNorm * 0.48 + f.contactNorm * 0.25;
    });

    // Heart of Order (Slots 2, 3, 4): Top 3 hottest OPS + Power hitters
    const heartPool: Player[] = [];
    for (let k = 0; k < 3; k++) {
      heartPool.push(
        takeBest((p) => {
          const f = formMap.get(p.id)!;
          return f.blendedOps * 1.38 + f.powerNorm * 0.42 + f.contactNorm * 0.16;
        }),
      );
    }
    // Slot 3 = highest composite OPS; Slot 4 = highest power+OPS of remaining; Slot 2 = other heart bat
    heartPool.sort(
      (a, b) => formMap.get(b.id)!.blendedOps - formMap.get(a.id)!.blendedOps,
    );
    const slot3 = heartPool.shift()!;
    heartPool.sort((a, b) => {
      const fa = formMap.get(a.id)!;
      const fb = formMap.get(b.id)!;
      return (
        fb.powerNorm * 0.58 +
        fb.blendedOps * 0.42 -
        (fa.powerNorm * 0.58 + fa.blendedOps * 0.42)
      );
    });
    const slot4 = heartPool.shift()!;
    const slot2 = heartPool.shift()!;

    // Slots 5-6: Next strongest run producers
    const slot5 = takeBest((p) => {
      const f = formMap.get(p.id)!;
      return f.blendedOps * 1.15 + f.powerNorm * 0.35;
    });
    const slot6 = takeBest((p) => {
      const f = formMap.get(p.id)!;
      return f.blendedOps * 1.12 + f.powerNorm * 0.28;
    });

    // Slots 7-9: Coldest / lowest-OPS hitters ordered descending
    pool.sort(
      (a, b) => formMap.get(b.id)!.blendedOps - formMap.get(a.id)!.blendedOps,
    );
    const ordered9 = [slot1, slot2, slot3, slot4, slot5, slot6, ...pool];

    let orderChanged = false;
    ordered9.forEach((p, idx) => {
      const nextSlot = idx + 1;
      if (p.lineupSlot !== nextSlot) {
        p.lineupSlot = nextSlot;
        orderChanged = true;
      }
    });

    if (orderChanged) {
      changed = true;
    }
    void prevSlotMap;
  }

  return changed;
}

// ============================================================================
// 8. AI MINOR LEAGUE CALL-UPS, INJURY REPLACEMENTS & OPTION DEMOTIONS
// ============================================================================

function pickBestMinorInjuryReplacement(
  team: Team,
  injuredPlayer: Player,
): Player | null {
  const needPitcher = isPitcherPlayer(injuredPlayer);
  const cands = (team.minorRoster ?? []).filter(
    (mp) => !isPlayerInjured(mp) && isPitcherPlayer(mp) === needPitcher,
  );
  if (cands.length === 0) return null;

  const scored = cands.map((mp) => {
    let score = mp.overall * 1.4 + mp.potential * 0.2;
    if (needPitcher) {
      if (injuredPlayer.role === 'SP' && mp.role === 'SP') score += 14;
      else if (injuredPlayer.role !== 'SP' && mp.role !== 'SP') score += 10;
      const mPit = mp.minorStats?.pitching;
      if (mPit && mPit.outs >= 24) {
        score += clamp((4.3 - computeEraLocal(mPit)) * 2.5, -6, 9);
      }
    } else {
      const fit = evaluateDefensiveFit(
        mp,
        injuredPlayer.position as FieldPosition,
      );
      if (fit.status === 'natural') score += 16;
      else if (fit.status === 'secondary') score += 7;
      else if (fit.status === 'severe') score -= 18;
      const mBat = mp.minorStats?.batting;
      if (mBat && mBat.ab >= 24) {
        score += clamp((computeOpsLocal(mBat) - 0.72) * 28, -5, 9);
      }
    }
    return {mp, score};
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.mp ?? null;
}

function optionLowestCpuDepthPlayerToMinors(
  team: Team,
  preferPitcher: boolean,
  preferredDemoteId?: string,
  protectedIds?: Set<string>,
): Player | null {
  const sameSidePool = team.roster.filter(
    (p) =>
      !isPlayerInjured(p) &&
      isPitcherPlayer(p) === preferPitcher &&
      !protectedIds?.has(p.id),
  );
  const fallbackPool = team.roster.filter(
    (p) => !isPlayerInjured(p) && !protectedIds?.has(p.id),
  );
  const pool = sameSidePool.length > 0 ? sameSidePool : fallbackPool;
  if (pool.length === 0) return null;

  // If the temporary call-up didn't tear up the PLB, option them cleanly first
  if (preferredDemoteId) {
    const tempCallUp = pool.find((p) => p.id === preferredDemoteId);
    if (tempCallUp) {
      const earnedStay = !isPitcherPlayer(tempCallUp)
        ? (tempCallUp.batting.ab >= 20 &&
            computeOpsLocal(tempCallUp.batting) >= 0.8) ||
          tempCallUp.overall >= 70
        : (tempCallUp.pitching.outs >= 18 &&
            computeEraLocal(tempCallUp.pitching) <= 3.35) ||
          tempCallUp.overall >= 70;
      if (!earnedStay) {
        const idx = team.roster.findIndex((p) => p.id === tempCallUp.id);
        if (idx >= 0) {
          const [demoted] = team.roster.splice(idx, 1);
          demoted.level = 'MILB';
          demoted.lineupSlot = null;
          demoted.rotationSlot = null;
          if (demoted.role === 'STARTER') demoted.role = 'BENCH';
          if (demoted.role === 'CL') {
            demoted.role = 'RP';
            demoted.position = 'RP';
          }
          team.minorRoster.unshift(demoted);
          return demoted;
        }
      }
    }
  }

  // Otherwise option the lowest-rated / worst-performing healthy non-core depth player
  const ranked = [...pool].sort((a, b) => {
    const aStarterPen = a.lineupSlot !== null || a.role === 'CL' ? 10 : 0;
    const bStarterPen = b.lineupSlot !== null || b.role === 'CL' ? 10 : 0;
    const aPerf = !isPitcherPlayer(a)
      ? a.batting.ab >= 35
        ? (computeOpsLocal(a.batting) - 0.68) * 35
        : 0
      : a.pitching.outs >= 24
        ? (4.6 - computeEraLocal(a.pitching)) * 2.5
        : 0;
    const bPerf = !isPitcherPlayer(b)
      ? b.batting.ab >= 35
        ? (computeOpsLocal(b.batting) - 0.68) * 35
        : 0
      : b.pitching.outs >= 24
        ? (4.6 - computeEraLocal(b.pitching)) * 2.5
        : 0;
    const aScore = a.overall + aStarterPen + aPerf;
    const bScore = b.overall + bStarterPen + bPerf;
    return aScore - bScore;
  });

  const victim = ranked[0];
  if (!victim) return null;
  const idx = team.roster.findIndex((p) => p.id === victim.id);
  if (idx < 0) return null;
  const [demoted] = team.roster.splice(idx, 1);
  demoted.level = 'MILB';
  demoted.lineupSlot = null;
  demoted.rotationSlot = null;
  if (demoted.role === 'STARTER') demoted.role = 'BENCH';
  if (demoted.role === 'CL') {
    demoted.role = 'RP';
    demoted.position = 'RP';
  }
  team.minorRoster.unshift(demoted);
  return demoted;
}

function processCpuMinorLeagueTransactions(
  state: SeasonState,
  team: Team,
  aiState: CpuTeamAiState,
  dateStr: string,
): boolean {
  let changed = false;

  // --- 1A. IMMEDIATE INJURY CALL-UPS ---
  const injuredPlb = team.roster.filter((p) => isPlayerInjured(p));
  const coveredInjuredIds = new Set(
    aiState.injuryCallUps.map((r) => r.injuredPlayerId),
  );

  for (const injured of injuredPlb) {
    if (coveredInjuredIds.has(injured.id)) continue;

    // Ensure injured starter does not linger in the lineup
    if (injured.lineupSlot !== null) {
      injured.lineupSlot = null;
      injured.role = 'BENCH';
      changed = true;
    }

    const replacement = pickBestMinorInjuryReplacement(team, injured);
    if (!replacement) continue;

    const mIdx = team.minorRoster.findIndex((p) => p.id === replacement.id);
    if (mIdx < 0) continue;

    team.minorRoster.splice(mIdx, 1);
    replacement.level = 'PLB';
    replacement.teamId = team.id;
    if (!isPitcherPlayer(replacement)) {
      replacement.stamina = 100;
      replacement.rotationSlot = null;
      replacement.role = 'BENCH';
      replacement.lineupSlot = null;
    } else {
      replacement.lineupSlot = null;
      if (injured.role === 'SP') {
        replacement.role = 'SP';
        replacement.position = 'SP';
      }
    }
    replacement.calledUpFromMinorsDay = state.currentDayIndex;
    team.roster.push(replacement);

    aiState.injuryCallUps.push({
      injuredPlayerId: injured.id,
      calledUpPlayerId: replacement.id,
      isPitcher: isPitcherPlayer(injured),
      calledUpDayIndex: state.currentDayIndex,
    });
    coveredInjuredIds.add(injured.id);
    changed = true;
    // AI injury call-ups execute silently without cluttering the News / Wire feed
  }

  // --- 1B. HEALTHY-RETURN LINEUP RESTORATION & OPTIONAL TEMP CALL-UP RETURN (NO 25-PLAYER CAP) ---
  const stillActiveCallUps: typeof aiState.injuryCallUps = [];
  for (const rec of aiState.injuryCallUps) {
    const injPlayer = team.roster.find((p) => p.id === rec.injuredPlayerId);
    if (!injPlayer || !isPlayerInjured(injPlayer)) {
      // Injured player recovered (or left club) -> restore core starter cleanly
      if (injPlayer && !isPitcherPlayer(injPlayer) && injPlayer.overall >= 70) {
        const weakestStarter = team.roster
          .filter(
            (p) =>
              p.lineupSlot !== null &&
              !isPitcherPlayer(p) &&
              p.id !== injPlayer.id,
          )
          .sort((a, b) => a.overall - b.overall)[0];
        if (weakestStarter && injPlayer.overall >= weakestStarter.overall) {
          const slot = weakestStarter.lineupSlot;
          weakestStarter.lineupSlot = null;
          weakestStarter.role = 'BENCH';
          injPlayer.lineupSlot = slot;
          injPlayer.role = 'STARTER';
          changed = true;
        }
      }

      // Option back ONLY the temporary injury fill-in if they didn't earn a stay & floors stay safe
      const tempFill = team.roster.find((p) => p.id === rec.calledUpPlayerId);
      if (tempFill && !isPlayerInjured(tempFill)) {
        const isTempPitch = isPitcherPlayer(tempFill);
        const sideCount = team.roster.filter(
          (p) => isPitcherPlayer(p) === isTempPitch,
        ).length;
        const minSide = isTempPitch ? 10 : 12;
        if (sideCount > minSide) {
          const protectedSet = new Set<string>(
            injPlayer ? [injPlayer.id] : [],
          );
          const demoted = optionLowestCpuDepthPlayerToMinors(
            team,
            rec.isPitcher,
            rec.calledUpPlayerId,
            protectedSet,
          );
          if (demoted) changed = true;
        }
      }
    } else {
      stillActiveCallUps.push(rec);
    }
  }
  aiState.injuryCallUps = stillActiveCallUps;

  // --- 2. TOP-PROSPECT CALL-UPS & PERFORMANCE DEPTH SWAPS ---
  aiState.daysSinceDepthAudit += 1;
  const isLateSeasonWindow = state.currentDayIndex >= 120; // August / September
  const auditCadence = isLateSeasonWindow ? 6 : 12;
  if (aiState.daysSinceDepthAudit < auditCadence) {
    return changed;
  }
  aiState.daysSinceDepthAudit = 0;

  if (state.currentDayIndex < 30 || (team.minorRoster?.length ?? 0) === 0) {
    return changed;
  }

  const gamesPlayed = team.wins + team.losses;
  const winPct = gamesPlayed > 0 ? team.wins / gamesPlayed : 0.5;
  const isRebuildingClub = state.currentDayIndex >= 50 && winPct < 0.475;

  const strugglingPlbHitters = team.roster.filter(
    (p) =>
      !isPitcherPlayer(p) &&
      !isPlayerInjured(p) &&
      p.batting.ab >= 45 &&
      computeOpsLocal(p.batting) < 0.62 &&
      p.overall < 75 &&
      (p.calledUpFromMinorsDay === undefined ||
        state.currentDayIndex - p.calledUpFromMinorsDay >= 14),
  );
  const strugglingPlbPitchers = team.roster.filter(
    (p) =>
      isPitcherPlayer(p) &&
      !isPlayerInjured(p) &&
      p.pitching.outs >= 36 &&
      computeEraLocal(p.pitching) > 5.6 &&
      p.overall < 75 &&
      p.role !== 'CL' &&
      (p.calledUpFromMinorsDay === undefined ||
        state.currentDayIndex - p.calledUpFromMinorsDay >= 14),
  );

  // Track A: Top Minor League Prospect Call-Ups (4+ star potential OR potential >= 80)
  const allowProspectCallUp =
    isLateSeasonWindow ||
    isRebuildingClub ||
    strugglingPlbHitters.length > 0 ||
    strugglingPlbPitchers.length > 0;

  if (allowProspectCallUp) {
    const topProspectCands = (team.minorRoster ?? [])
      .filter((mp) => {
        if (isPlayerInjured(mp)) return false;
        const stars = getPotentialStars(mp.potential);
        if (stars < 4.0 && mp.potential < 80) return false;
        if (!isPitcherPlayer(mp)) {
          const mb = mp.minorStats?.batting;
          if (!mb || mb.ab < 25) return false;
          const mAvg = mb.h / mb.ab;
          const mOps = computeOpsLocal(mb);
          return isLateSeasonWindow
            ? mAvg >= 0.27 || mOps >= 0.77 || mp.overall >= 64
            : mAvg >= 0.285 || mOps >= 0.81;
        } else {
          const mpt = mp.minorStats?.pitching;
          if (!mpt || mpt.outs < 24) return false;
          const mEra = computeEraLocal(mpt);
          return isLateSeasonWindow
            ? mEra <= 3.9 || mp.overall >= 64
            : mEra <= 3.6;
        }
      })
      .sort(
        (a, b) =>
          getPotentialStars(b.potential) - getPotentialStars(a.potential) ||
          b.potential - a.potential ||
          b.overall - a.overall,
      );

    const topProspect = topProspectCands[0];
    if (topProspect) {
      const prospectIsPitcher = isPitcherPlayer(topProspect);
      // Find an underperforming or low-rating veteran/depth player on the same side to option down
      const demoteCands = team.roster
        .filter((p) => {
          if (isPlayerInjured(p)) return false;
          if (isPitcherPlayer(p) !== prospectIsPitcher) return false;
          if (p.overall >= 76 || p.role === 'CL') return false;
          if (
            p.calledUpFromMinorsDay !== undefined &&
            state.currentDayIndex - p.calledUpFromMinorsDay < 14
          ) {
            return false;
          }
          if (!prospectIsPitcher) {
            const struggling =
              p.batting.ab >= 40 && computeOpsLocal(p.batting) < 0.635;
            const lowVet =
              (isRebuildingClub || isLateSeasonWindow) &&
              p.age >= 27 &&
              p.overall <= topProspect.overall + 5;
            const weakBench =
              p.lineupSlot === null && p.overall <= topProspect.overall + 4;
            return struggling || lowVet || weakBench;
          } else {
            const struggling =
              p.pitching.outs >= 30 && computeEraLocal(p.pitching) > 5.5;
            const lowVet =
              (isRebuildingClub || isLateSeasonWindow) &&
              p.age >= 27 &&
              p.overall <= topProspect.overall + 5;
            const weakPen =
              p.role === 'RP' && p.overall <= topProspect.overall + 4;
            return struggling || lowVet || weakPen;
          }
        })
        .sort((a, b) => a.overall - b.overall);

      const demotedTarget = demoteCands[0];
      if (demotedTarget) {
        const mIdx = team.minorRoster.findIndex((p) => p.id === topProspect.id);
        const rIdx = team.roster.findIndex((p) => p.id === demotedTarget.id);
        if (mIdx >= 0 && rIdx >= 0) {
          const vacatedLineupSlot = demotedTarget.lineupSlot;
          const vacatedRotSlot = demotedTarget.rotationSlot;

          team.minorRoster.splice(mIdx, 1);
          team.roster.splice(rIdx, 1);

          demotedTarget.level = 'MILB';
          demotedTarget.lineupSlot = null;
          demotedTarget.rotationSlot = null;
          if (demotedTarget.role === 'STARTER') demotedTarget.role = 'BENCH';
          team.minorRoster.unshift(demotedTarget);

          topProspect.level = 'PLB';
          topProspect.teamId = team.id;
          topProspect.calledUpFromMinorsDay = state.currentDayIndex;

          if (!prospectIsPitcher) {
            topProspect.stamina = 100;
            topProspect.rotationSlot = null;
            if (vacatedLineupSlot !== null) {
              topProspect.role = 'STARTER';
              topProspect.lineupSlot = vacatedLineupSlot;
            } else if (isRebuildingClub || isLateSeasonWindow) {
              // Slot high-ceiling prospect into starting lineup over oldest/weakest compatible starter
              const swapStarter = team.roster
                .filter(
                  (p) =>
                    p.lineupSlot !== null &&
                    !isPitcherPlayer(p) &&
                    !isPlayerInjured(p) &&
                    p.overall <= topProspect.overall + 5,
                )
                .sort((a, b) => a.overall - b.overall || b.age - a.age)[0];
              if (swapStarter) {
                topProspect.role = 'STARTER';
                topProspect.lineupSlot = swapStarter.lineupSlot;
                swapStarter.lineupSlot = null;
                swapStarter.role = 'BENCH';
              } else {
                topProspect.role = 'BENCH';
                topProspect.lineupSlot = null;
              }
            } else {
              topProspect.role = 'BENCH';
              topProspect.lineupSlot = null;
            }
          } else {
            topProspect.lineupSlot = null;
            if (vacatedRotSlot !== null && topProspect.role === 'SP') {
              topProspect.rotationSlot = vacatedRotSlot;
            }
          }

          team.roster.push(topProspect);
          changed = true;
          // AI prospect promotions & option demotions execute silently without cluttering the News / Wire feed
          void dateStr;
          return changed;
        }
      }
    }
  }

  // Track B: General Merit Depth Swap for severely struggling low-OVR PLB depth (<64 OVR)
  const severeDepthVictim = [
    ...strugglingPlbHitters.filter(
      (p) => p.overall < 64 && computeOpsLocal(p.batting) < 0.6,
    ),
    ...strugglingPlbPitchers.filter(
      (p) => p.overall < 64 && computeEraLocal(p.pitching) > 5.8,
    ),
  ].sort((a, b) => a.overall - b.overall)[0];

  if (severeDepthVictim) {
    const needPitcher = isPitcherPlayer(severeDepthVictim);
    const hotMinor = (team.minorRoster ?? [])
      .filter((mp) => {
        if (isPlayerInjured(mp) || isPitcherPlayer(mp) !== needPitcher) {
          return false;
        }
        if (mp.overall < severeDepthVictim.overall + 2) return false;
        if (!needPitcher) {
          const mb = mp.minorStats?.batting;
          return Boolean(mb && mb.ab >= 28 && computeOpsLocal(mb) >= 0.8);
        }
        const mpt = mp.minorStats?.pitching;
        return Boolean(mpt && mpt.outs >= 24 && computeEraLocal(mpt) <= 3.5);
      })
      .sort((a, b) => b.overall - a.overall)[0];

    if (hotMinor) {
      const mIdx = team.minorRoster.findIndex((p) => p.id === hotMinor.id);
      const rIdx = team.roster.findIndex((p) => p.id === severeDepthVictim.id);
      if (mIdx >= 0 && rIdx >= 0) {
        const vacatedSlot = severeDepthVictim.lineupSlot;
        const vacatedRot = severeDepthVictim.rotationSlot;

        team.minorRoster.splice(mIdx, 1);
        team.roster.splice(rIdx, 1);

        severeDepthVictim.level = 'MILB';
        severeDepthVictim.lineupSlot = null;
        severeDepthVictim.rotationSlot = null;
        if (severeDepthVictim.role === 'STARTER') {
          severeDepthVictim.role = 'BENCH';
        }
        team.minorRoster.unshift(severeDepthVictim);

        hotMinor.level = 'PLB';
        hotMinor.teamId = team.id;
        hotMinor.calledUpFromMinorsDay = state.currentDayIndex;
        if (!needPitcher) {
          hotMinor.stamina = 100;
          hotMinor.role = vacatedSlot !== null ? 'STARTER' : 'BENCH';
          hotMinor.lineupSlot = vacatedSlot;
          hotMinor.rotationSlot = null;
        } else {
          hotMinor.lineupSlot = null;
          if (vacatedRot !== null && hotMinor.role === 'SP') {
            hotMinor.rotationSlot = vacatedRot;
          }
        }
        team.roster.push(hotMinor);
        changed = true;
      }
    }
  }

  return changed;
}

// ============================================================================
// 9. POST-DAY CPU MANAGER ORCHESTRATOR (STRICTLY 29 CPU CLUBS ONLY)
// ============================================================================

export function runPostDayCpuManagers(
  state: SeasonState,
  dateStr: string,
  playedTeamIds: Set<string>,
): void {
  if (state.phase !== 'REGULAR') return;
  hydrateSeasonAiManager(state);

  for (const tid of state.teamOrder) {
    if (tid === state.userTeamId) continue; // STRICT CPU-ONLY GUARD
    const team = state.teams[tid];
    if (!team) continue;

    const aiState = getCpuTeamAiState(state, tid);
    let modified = false;

    // 1. Automated Minor League injury call-ups, healthy-return option demotions,
    //    and performance / August-September / rebuild top-prospect call-ups
    if (processCpuMinorLeagueTransactions(state, team, aiState, dateStr)) {
      modified = true;
    }

    // 2. Merit-Based Lineup Audit & Dynamic Batting Order Optimization (Every 10–14 Games)
    if (playedTeamIds.has(tid)) {
      aiState.gamesSinceLineupAudit += 1;
      if (aiState.gamesSinceLineupAudit >= aiState.nextLineupAuditGap) {
        aiState.gamesSinceLineupAudit = 0;
        aiState.nextLineupAuditGap = randInt(10, 14);
        if (runCpuMeritLineupAudit(state, team, aiState, dateStr)) {
          modified = true;
        }
      }
    }

    // 3. Enforce strict roster & lineup integrity after any CPU move
    if (modified) {
      enforceCpuTeamRosterIntegrity(team, state.userTeamId);
    }
  }
}

/**
 * Helper used in live/fast game simulations to rebuild a team's live defensive
 * profile/snapshot cleanly when a late-game sub replaces a fielder.
 */
export function buildActiveFielderDefCandidates(
  profile: ReturnType<typeof computeTeamDefenseProfile>,
  activePlayerIds: Set<string>,
): DefensiveSlotCandidate[] {
  const out: DefensiveSlotCandidate[] = [];
  for (const pos of ACTIVE_FIELD_POSITIONS) {
    const slot = profile.slots[pos];
    if (slot?.player && activePlayerIds.has(slot.player.id) && slot.fit) {
      out.push({
        fieldPos: pos,
        playerId: slot.player.id,
        name: slot.player.name,
        effectiveDefense: slot.fit.effectiveDefense,
      });
    }
  }
  return out;
}

export function getPlayerDefenseSafe(p: Player): number {
  return getSafePlayerDefense(p);
}

// ============================================================================
// DEV-ONLY SELF-CHECK FOR SMART LATE-GAME OFFENSE (NOT AUTO-RUN)
// ============================================================================

export interface SmartLateGameOffenseScenarioRates {
  iq025Picks: number;
  iq025RatePct: string;
  iq100Picks: number;
  iq100RatePct: string;
}

export interface SmartLateGameOffenseSelfCheckResult {
  enabled: boolean;
  rolls: number;
  scenario1PinchRunTied9th1B: SmartLateGameOffenseScenarioRates;
  scenario2PinchRunDown1In8th2B: SmartLateGameOffenseScenarioRates;
  scenario3PinchHit7thBadPlatoon: SmartLateGameOffenseScenarioRates;
}

/**
 * Dev-only verification helper (NOT auto-run on page load).
 * Runs 1,000 rolls at `managerIq = 0.25` vs `managerIq = 1.0` across three fixed
 * late-game scenarios and logs pick rates via `console.debug`.
 */
export function runSmartLateGameOffenseSelfCheck(
  rolls = 1000,
): SmartLateGameOffenseSelfCheckResult {
  const safeRolls = Math.max(1, Math.round(rolls));
  const fmtPct = (n: number) => `${((n / safeRolls) * 100).toFixed(1)}%`;

  // Scenario 1: Tie game, 9th inning, 0 outs, slow non-catcher on 1B, fast bench runner
  const slow1BRunner: LateGameBatterProfile = {
    playerId: 'sc1_slow_1b',
    name: 'Slow First Baseman',
    position: '1B',
    defensivePosition: '1B',
    bats: 'R',
    age: 31,
    contact: 72,
    power: 72,
    speed: 40,
    defense: 62,
    stamina: 88,
    overall: 71,
    potential: 71,
    seasonAb: 220,
    seasonAvg: 0.268,
  };
  const fastBench1: LateGameBatterProfile = {
    playerId: 'sc1_fast_bench',
    name: 'Speedster Bench',
    position: 'CF',
    bats: 'L',
    age: 24,
    contact: 64,
    power: 60,
    speed: 82,
    defense: 64,
    stamina: 96,
    overall: 68,
    potential: 76,
    seasonAb: 60,
    seasonAvg: 0.255,
  };
  const sc1Lev = computeLeverageIndex({
    inning: 9,
    leadMargin: 0,
    outs: 0,
    runnersOn: 1,
  });

  // Scenario 2: Down 1 in the 8th, 1 out, slow runner on 2B, fast bench runner
  const slow2BRunner: LateGameBatterProfile = {
    playerId: 'sc2_slow_2b',
    name: 'Slow Corner Outfielder',
    position: 'LF',
    defensivePosition: 'LF',
    bats: 'R',
    age: 30,
    contact: 70,
    power: 70,
    speed: 42,
    defense: 58,
    stamina: 85,
    overall: 69,
    potential: 69,
    seasonAb: 200,
    seasonAvg: 0.26,
  };
  const fastBench2: LateGameBatterProfile = {
    playerId: 'sc2_fast_bench',
    name: 'Fast Utility Bench',
    position: '2B',
    bats: 'S',
    age: 25,
    contact: 62,
    power: 58,
    speed: 80,
    defense: 62,
    stamina: 95,
    overall: 66,
    potential: 74,
    seasonAb: 55,
    seasonAvg: 0.25,
  };
  const sc2Lev = computeLeverageIndex({
    inning: 8,
    leadMargin: 1,
    outs: 1,
    runnersOn: 1,
  });

  // Scenario 3: 7th inning, tie game, high leverage (>= 1.3), solid batter (offense 74, bad platoon) vs elite reliever (82 OVR)
  const solidBatterBadPlatoon: LateGameBatterProfile = {
    playerId: 'sc3_solid_lhb',
    name: 'Solid Lefty Bat',
    position: 'RF',
    defensivePosition: 'RF',
    bats: 'L',
    age: 28,
    contact: 74,
    power: 74,
    speed: 60,
    defense: 64,
    stamina: 90,
    overall: 74,
    potential: 76,
    seasonAb: 210,
    seasonAvg: 0.271,
  };
  const platoonBenchBat: LateGameBatterProfile = {
    playerId: 'sc3_platoon_rhb',
    name: 'Righty Platoon Bench',
    position: 'RF',
    bats: 'R',
    age: 27,
    contact: 74,
    power: 74,
    speed: 58,
    defense: 62,
    stamina: 96,
    overall: 73,
    potential: 75,
    seasonAb: 85,
    seasonAvg: 0.265,
  };
  const sc3Lev = computeLeverageIndex({
    inning: 7,
    leadMargin: 0,
    outs: 1,
    runnersOn: 1,
  });

  const countPicks = (fn: () => boolean): number => {
    let hits = 0;
    for (let i = 0; i < safeRolls; i++) {
      if (fn()) hits += 1;
    }
    return hits;
  };

  const s1Low = countPicks(() =>
    Boolean(
      evaluateCpuPinchRunDecision({
        inning: 9,
        battingRuns: 3,
        fieldingRuns: 3,
        outs: 0,
        runnerOnFirst: slow1BRunner,
        runnerOnSecond: null,
        availableBench: [fastBench1],
        alreadySubbedCount: 0,
        alreadyPinchRan: false,
        managerIq: 0.25,
        leverage: sc1Lev,
      }),
    ),
  );
  const s1High = countPicks(() =>
    Boolean(
      evaluateCpuPinchRunDecision({
        inning: 9,
        battingRuns: 3,
        fieldingRuns: 3,
        outs: 0,
        runnerOnFirst: slow1BRunner,
        runnerOnSecond: null,
        availableBench: [fastBench1],
        alreadySubbedCount: 0,
        alreadyPinchRan: false,
        managerIq: 1.0,
        leverage: sc1Lev,
      }),
    ),
  );

  const s2Low = countPicks(() =>
    Boolean(
      evaluateCpuPinchRunDecision({
        inning: 8,
        battingRuns: 2,
        fieldingRuns: 3,
        outs: 1,
        runnerOnFirst: null,
        runnerOnSecond: slow2BRunner,
        availableBench: [fastBench2],
        alreadySubbedCount: 0,
        alreadyPinchRan: false,
        managerIq: 0.25,
        leverage: sc2Lev,
      }),
    ),
  );
  const s2High = countPicks(() =>
    Boolean(
      evaluateCpuPinchRunDecision({
        inning: 8,
        battingRuns: 2,
        fieldingRuns: 3,
        outs: 1,
        runnerOnFirst: null,
        runnerOnSecond: slow2BRunner,
        availableBench: [fastBench2],
        alreadySubbedCount: 0,
        alreadyPinchRan: false,
        managerIq: 1.0,
        leverage: sc2Lev,
      }),
    ),
  );

  const s3Low = countPicks(() =>
    Boolean(
      evaluateCpuPinchHitDecision({
        inning: 7,
        battingRuns: 3,
        fieldingRuns: 3,
        runnersOnBase: true,
        currentBatter: solidBatterBadPlatoon,
        availableBench: [platoonBenchBat],
        alreadySubbedCount: 0,
        activePitcher: {throws: 'L'},
        managerIq: 0.25,
        leverage: sc3Lev,
        outs: 1,
        activePitcherOverall: 82,
      }),
    ),
  );
  const s3High = countPicks(() =>
    Boolean(
      evaluateCpuPinchHitDecision({
        inning: 7,
        battingRuns: 3,
        fieldingRuns: 3,
        runnersOnBase: true,
        currentBatter: solidBatterBadPlatoon,
        availableBench: [platoonBenchBat],
        alreadySubbedCount: 0,
        activePitcher: {throws: 'L'},
        managerIq: 1.0,
        leverage: sc3Lev,
        outs: 1,
        activePitcherOverall: 82,
      }),
    ),
  );

  const result: SmartLateGameOffenseSelfCheckResult = {
    enabled: ENABLE_SMART_LATE_GAME_OFFENSE,
    rolls: safeRolls,
    scenario1PinchRunTied9th1B: {
      iq025Picks: s1Low,
      iq025RatePct: fmtPct(s1Low),
      iq100Picks: s1High,
      iq100RatePct: fmtPct(s1High),
    },
    scenario2PinchRunDown1In8th2B: {
      iq025Picks: s2Low,
      iq025RatePct: fmtPct(s2Low),
      iq100Picks: s2High,
      iq100RatePct: fmtPct(s2High),
    },
    scenario3PinchHit7thBadPlatoon: {
      iq025Picks: s3Low,
      iq025RatePct: fmtPct(s3Low),
      iq100Picks: s3High,
      iq100RatePct: fmtPct(s3High),
    },
  };

  console.debug('[Smart Late-Game Offense Self-Check]', result);
  return result;
}

if (typeof globalThis !== 'undefined') {
  (
    globalThis as typeof globalThis & {
      runSmartLateGameOffenseSelfCheck?: typeof runSmartLateGameOffenseSelfCheck;
    }
  ).runSmartLateGameOffenseSelfCheck = runSmartLateGameOffenseSelfCheck;
}
