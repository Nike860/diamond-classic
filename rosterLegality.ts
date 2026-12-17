import type {Player, Team} from '../baseballTypes';
import {
  MIN_PRO_HITTERS,
  MIN_PRO_PITCHERS,
} from '../constants';
import {
  sortBullpenByFreshness,
  syncTeamBullpenOrder,
} from './bullpenFatigue';
import {isPitcherPlayer as isPitcherPlayerSafe} from './sharedHelpers';

export const MAX_ACTIVE_ROTATION_SLOTS = 5;

export {isPitcherPlayerSafe};

export interface ProRosterCounts {
  total: number;
  hitters: number;
  pitchers: number;
  spCount: number;
  rpCount: number;
  clCount: number;
}

export function getProRosterCounts(
  team: Team | null | undefined,
): ProRosterCounts {
  const roster = team?.roster ?? [];
  let hitters = 0;
  let pitchers = 0;
  let spCount = 0;
  let rpCount = 0;
  let clCount = 0;

  for (const p of roster) {
    if (isPitcherPlayerSafe(p)) {
      pitchers++;
      if (p.role === 'SP' || p.position === 'SP') spCount++;
      else if (p.role === 'CL') clCount++;
      else rpCount++;
    } else {
      hitters++;
    }
  }

  return {
    total: roster.length,
    hitters,
    pitchers,
    spCount,
    rpCount,
    clCount,
  };
}

export interface ProRosterLegalityResult {
  isLegal: boolean;
  total: number;
  hitters: number;
  minHitters: number;
  pitchers: number;
  minPitchers: number;
  spCount: number;
  missingHitters: number;
  missingPitchers: number;
  isUnderHitters: boolean;
  isUnderPitchers: boolean;
  issues: string[];
  blockingMessage: string;
  recommendedRosterTab: 'PLB' | 'MINORS';
}

/**
 * Evaluates whether a club's active Pro roster satisfies PLB legality rules:
 * - Uncapped maximum Pro roster size (no 25-player limit)
 * - Total Hitters >= MIN_PRO_HITTERS (12)
 * - Total Pitchers >= MIN_PRO_PITCHERS (10)
 * - ZERO caps on Starting Pitchers (SP) or any individual position!
 */
export function evaluateProRosterLegality(
  team: Team | null | undefined,
): ProRosterLegalityResult {
  if (!team) {
    return {
      isLegal: true,
      total: 0,
      hitters: 0,
      minHitters: MIN_PRO_HITTERS,
      pitchers: 0,
      minPitchers: MIN_PRO_PITCHERS,
      spCount: 0,
      missingHitters: 0,
      missingPitchers: 0,
      isUnderHitters: false,
      isUnderPitchers: false,
      issues: [],
      blockingMessage: '',
      recommendedRosterTab: 'PLB',
    };
  }

  const counts = getProRosterCounts(team);
  const missingHitters = Math.max(0, MIN_PRO_HITTERS - counts.hitters);
  const missingPitchers = Math.max(0, MIN_PRO_PITCHERS - counts.pitchers);
  const isUnderHitters = missingHitters > 0;
  const isUnderPitchers = missingPitchers > 0;

  const issues: string[] = [];
  if (isUnderHitters && isUnderPitchers) {
    issues.push(
      `Pro roster requires at least ${MIN_PRO_HITTERS} hitters and ${MIN_PRO_PITCHERS} pitchers (currently ${counts.hitters}H / ${counts.pitchers}P)`,
    );
  } else if (isUnderHitters) {
    issues.push(
      `Pro roster requires at least ${MIN_PRO_HITTERS} hitters (currently ${counts.hitters}) — call up or sign ${missingHitters} ${missingHitters === 1 ? 'hitter' : 'hitters'}`,
    );
  } else if (isUnderPitchers) {
    issues.push(
      `Pro roster requires at least ${MIN_PRO_PITCHERS} pitchers (currently ${counts.pitchers}) — call up or sign ${missingPitchers} ${missingPitchers === 1 ? 'pitcher' : 'pitchers'}`,
    );
  }

  const isLegal = issues.length === 0;
  const blockingMessage = isLegal ? '' : issues.join(' · ');
  const recommendedRosterTab: 'PLB' | 'MINORS' =
    isUnderHitters || isUnderPitchers ? 'MINORS' : 'PLB';

  return {
    isLegal,
    total: counts.total,
    hitters: counts.hitters,
    minHitters: MIN_PRO_HITTERS,
    pitchers: counts.pitchers,
    minPitchers: MIN_PRO_PITCHERS,
    spCount: counts.spCount,
    missingHitters,
    missingPitchers,
    isUnderHitters,
    isUnderPitchers,
    issues,
    blockingMessage,
    recommendedRosterTab,
  };
}

/**
 * Validates a manual Send Down, Release, or 1-for-1 Swap on the user's Pro roster.
 * Blocks any manual move that would drop Pro hitters below 12 or Pro pitchers below 10
 * (or worsen an existing deficit).
 */
export function validateManualProRosterChange(
  team: Team,
  removingProPlayer: Player | null,
  addingProPlayer?: Player | null,
): {ok: boolean; reason?: string} {
  const cur = getProRosterCounts(team);
  let hittersAfter = cur.hitters;
  let pitchersAfter = cur.pitchers;

  if (removingProPlayer) {
    if (isPitcherPlayerSafe(removingProPlayer)) pitchersAfter -= 1;
    else hittersAfter -= 1;
  }
  if (addingProPlayer) {
    if (isPitcherPlayerSafe(addingProPlayer)) pitchersAfter += 1;
    else hittersAfter += 1;
  }

  if (hittersAfter < MIN_PRO_HITTERS && hittersAfter < cur.hitters) {
    return {
      ok: false,
      reason: `Pro roster requires at least ${MIN_PRO_HITTERS} hitters and ${MIN_PRO_PITCHERS} pitchers (would leave ${hittersAfter} hitters).`,
    };
  }
  if (pitchersAfter < MIN_PRO_PITCHERS && pitchersAfter < cur.pitchers) {
    return {
      ok: false,
      reason: `Pro roster requires at least ${MIN_PRO_HITTERS} hitters and ${MIN_PRO_PITCHERS} pitchers (would leave ${pitchersAfter} pitchers).`,
    };
  }

  return {ok: true};
}

/**
 * Losslessly partitions EVERY pitcher on a Pro roster into:
 * - `rotation`: active Starting Rotation (up to 5 SPs holding slots 1..5)
 * - `bullpen`: all remaining pitchers — Closer (CL), Relievers (RP), AND any 6th+ extra SPs
 *   sitting cleanly in long-relief / extra pitching slots ready to Tap-to-Swap into SP1..SP5!
 * Guarantees ZERO duplicated or hidden pitchers for any number of SPs (0 to 15+).
 */
export function partitionPitchingStaff(roster: Player[]): {
  rotation: Player[];
  bullpen: Player[];
} {
  const allPitchers = (roster ?? []).filter((p) => isPitcherPlayerSafe(p));
  const allSps = allPitchers.filter((p) => p.role === 'SP');

  const slottedSps = allSps
    .filter(
      (p) =>
        typeof p.rotationSlot === 'number' &&
        p.rotationSlot >= 1 &&
        p.rotationSlot <= MAX_ACTIVE_ROTATION_SLOTS,
    )
    .sort(
      (a, b) =>
        (a.rotationSlot ?? 99) - (b.rotationSlot ?? 99) ||
        b.overall - a.overall ||
        a.id.localeCompare(b.id),
    );

  const rotation: Player[] = [];
  const rotationIdSet = new Set<string>();

  for (const sp of slottedSps) {
    if (rotation.length >= MAX_ACTIVE_ROTATION_SLOTS) break;
    if (!rotationIdSet.has(sp.id)) {
      rotation.push(sp);
      rotationIdSet.add(sp.id);
    }
  }

  if (rotation.length < MAX_ACTIVE_ROTATION_SLOTS) {
    const unslottedSps = allSps
      .filter((p) => !rotationIdSet.has(p.id))
      .sort(
        (a, b) =>
          (a.rotationSlot ?? 99) - (b.rotationSlot ?? 99) ||
          b.overall - a.overall ||
          a.id.localeCompare(b.id),
      );
    for (const sp of unslottedSps) {
      if (rotation.length >= MAX_ACTIVE_ROTATION_SLOTS) break;
      rotation.push(sp);
      rotationIdSet.add(sp.id);
    }
  }

  const bullpen = sortBullpenByFreshness(
    allPitchers.filter((p) => !rotationIdSet.has(p.id)),
  );

  return {rotation, bullpen};
}

/**
 * Backward-compatible rotation normalizer:
 * If a team carries a legacy `rotationIndex > 0`, physically rotates its starting
 * rotation forward by `rotationIndex % rotation.length` so the true next scheduled
 * starter sits at `SP1` (index `0`, `rotationSlot = 1`), and normalizes `team.rotationIndex = 0`.
 */
export function normalizeLegacyRotationOrder(team: Team): boolean {
  const {rotation} = partitionPitchingStaff(team.roster);
  const rawIdx =
    typeof team.rotationIndex === 'number' && Number.isFinite(team.rotationIndex)
      ? Math.round(team.rotationIndex)
      : 0;

  if (rotation.length === 0) {
    const changed = team.rotationIndex !== 0;
    team.rotationIndex = 0;
    return changed;
  }

  const shift = ((rawIdx % rotation.length) + rotation.length) % rotation.length;
  const ordered =
    shift > 0
      ? [...rotation.slice(shift), ...rotation.slice(0, shift)]
      : rotation;

  let changed = rawIdx !== 0 || shift > 0;
  ordered.forEach((sp, idx) => {
    if (sp.rotationSlot !== idx + 1 || sp.bullpenSlot !== null) {
      sp.rotationSlot = idx + 1;
      sp.bullpenSlot = null;
      changed = true;
    }
  });
  team.rotationIndex = 0;
  return changed;
}

/**
 * Automatically cycles a club's Starting Rotation immediately after a completed game:
 * physically moves the starting pitcher who actually started (`starterId`) to the
 * bottom of the rotation (`SP5` / last SP slot), shifts all remaining starters up by
 * one slot (`SP2 -> SP1` with `NEXT`, `SP3 -> SP2`, `SP4 -> SP3`, `SP5 -> SP4`),
 * and keeps `team.rotationIndex = 0`.
 */
export function rotateStartingRotationAfterStart(
  team: Team,
  starterId?: string | null,
): void {
  normalizeLegacyRotationOrder(team);
  const {rotation} = partitionPitchingStaff(team.roster);
  if (rotation.length === 0) {
    team.rotationIndex = 0;
    return;
  }

  const starterIdx = starterId
    ? rotation.findIndex((p) => p.id === starterId)
    : 0;

  const nextOrder =
    rotation.length > 1 && starterIdx >= 0
      ? [
          ...rotation.slice(0, starterIdx),
          ...rotation.slice(starterIdx + 1),
          rotation[starterIdx],
        ]
      : rotation;

  nextOrder.forEach((sp, idx) => {
    sp.rotationSlot = idx + 1;
    sp.bullpenSlot = null;
  });
  team.rotationIndex = 0;
}

/**
 * Assigns an incoming Pro pitcher (via trade, call-up, or Free Agency) cleanly into
 * the pitching staff WITHOUT EVER converting an SP into an RP or an RP into an SP!
 * - If `pitcher.role === 'SP'` and an active rotation slot (1..5) is open, assigns it.
 * - If 5 rotation slots are already occupied, keeps `role = 'SP'` & `position = 'SP'`
 *   with `rotationSlot = null` and places them neatly in the bullpen / long-relief list.
 */
export function assignIncomingPitcherSlot(
  team: Team,
  pitcher: Player,
  preferredRotationSlot?: number | null,
): void {
  pitcher.lineupSlot = null;
  const otherPitchers = team.roster.filter(
    (p) => p.id !== pitcher.id && isPitcherPlayerSafe(p),
  );
  const maxBullpenSlot = otherPitchers.reduce(
    (max, p) =>
      typeof p.bullpenSlot === 'number' && p.bullpenSlot > max
        ? p.bullpenSlot
        : max,
    0,
  );

  if (pitcher.role === 'SP' || pitcher.position === 'SP') {
    pitcher.role = 'SP';
    pitcher.position = 'SP';
    const {rotation} = partitionPitchingStaff(otherPitchers);
    if (rotation.length < MAX_ACTIVE_ROTATION_SLOTS) {
      const usedSlots = new Set(
        rotation
          .map((p) => p.rotationSlot)
          .filter(
            (s): s is number =>
              typeof s === 'number' && s >= 1 && s <= MAX_ACTIVE_ROTATION_SLOTS,
          ),
      );
      if (
        typeof preferredRotationSlot === 'number' &&
        preferredRotationSlot >= 1 &&
        preferredRotationSlot <= MAX_ACTIVE_ROTATION_SLOTS &&
        !usedSlots.has(preferredRotationSlot)
      ) {
        pitcher.rotationSlot = preferredRotationSlot;
      } else {
        let slot = 1;
        while (usedSlots.has(slot) && slot <= MAX_ACTIVE_ROTATION_SLOTS) slot++;
        pitcher.rotationSlot = slot <= MAX_ACTIVE_ROTATION_SLOTS ? slot : null;
      }
      pitcher.bullpenSlot = null;
    } else {
      // Unrestricted SP count: 6th+ SP stays an SP in long-relief / extra bullpen slots!
      pitcher.rotationSlot = null;
      pitcher.bullpenSlot = maxBullpenSlot + 1;
    }
    return;
  }

  // Reliever or Closer
  pitcher.rotationSlot = null;
  pitcher.bullpenSlot = maxBullpenSlot + 1;
}

/**
 * Normalizes `rotationSlot` (1..5) and `bullpenSlot` (1..M) on a club's pitching staff
 * while strictly preserving every pitcher's `SP` / `RP` / `CL` identity (never converting
 * a 6th+ SP into an RP, and never converting an RP into an SP!).
 */
export function normalizePitchingStaffSlotsPreserveRoles(team: Team): void {
  normalizeLegacyRotationOrder(team);
  const {rotation} = partitionPitchingStaff(team.roster);
  rotation.forEach((sp, idx) => {
    sp.rotationSlot = idx + 1;
    sp.bullpenSlot = null;
  });
  team.rotationIndex = 0;
  syncTeamBullpenOrder(team);
}
