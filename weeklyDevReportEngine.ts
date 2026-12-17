import type {
  CalendarDay,
  Player,
  PlayerAttrSnapshot,
  SeasonState,
  StaffMember,
  Team,
  WeeklyDevAttrCode,
  WeeklyDevAttrDelta,
  WeeklyDevCoachSection,
  WeeklyDevPlayerEntry,
  WeeklyDevReport,
} from '../baseballTypes';
import {getSafePlayerDefense} from '../defenseEngine';
import {clampNum} from '../franchiseEngine';
import {isPlayerInjured, recalcPlayerOverall} from '../staffEngine';
import {computeHitterStats} from './hitterStats';
import {getPitcherMovement} from './pitcherRatings';
import {computePitcherStats} from './pitcherStats';
import {isPitcherPlayerSafe} from './rosterLegality';

export const MAX_WEEKLY_DEV_REPORTS = 12;

function isCoachFilledAndActive(
  coach: StaffMember | undefined,
): coach is StaffMember {
  return Boolean(coach && !coach.vacant && !coach.contractExpired);
}

function safeControlVal(p: Player): number {
  return typeof p.control === 'number' && Number.isFinite(p.control)
    ? Math.round(p.control)
    : Math.round(p.velocity);
}

function safeMovementVal(p: Player): number {
  return Math.round(getPitcherMovement(p));
}

export function capturePlayerAttrSnapshot(p: Player): PlayerAttrSnapshot {
  const isPitcher = isPitcherPlayerSafe(p);
  return {
    contact: Math.round(p.contact),
    power: Math.round(p.power),
    speed: Math.round(p.speed),
    defense: Math.round(getSafePlayerDefense(p)),
    velocity: Math.round(p.velocity),
    control: safeControlVal(p),
    ...(isPitcher ? {movement: safeMovementVal(p)} : {}),
    stamina: Math.round(p.stamina),
    overall: Math.round(p.overall),
  };
}

export function captureTeamWeeklyDevSnapshots(
  team: Team | undefined,
): Record<string, PlayerAttrSnapshot> {
  const map: Record<string, PlayerAttrSnapshot> = {};
  if (!team) return map;
  for (const p of team.roster ?? []) {
    map[p.id] = capturePlayerAttrSnapshot(p);
  }
  for (const mp of team.minorRoster ?? []) {
    map[mp.id] = capturePlayerAttrSnapshot(mp);
  }
  return map;
}

export function refreshWeeklyDevSnapshots(state: SeasonState): void {
  const userTeam = state.teams?.[state.userTeamId];
  state.weeklyDevSnapshots = captureTeamWeeklyDevSnapshots(userTeam);
}

export function hydrateWeeklyDevReports(state: SeasonState): SeasonState {
  if (!Array.isArray(state.weeklyDevReports)) {
    state.weeklyDevReports = [];
  } else {
    state.weeklyDevReports = state.weeklyDevReports
      .filter((r) => {
        if (!r || typeof r.id !== 'string') return false;
        const hasHit = Boolean(r.hittingSection?.players?.length);
        const hasPit = Boolean(r.pitchingSection?.players?.length);
        return hasHit || hasPit;
      })
      .map((r) => ({
        ...r,
        hittingSection:
          r.hittingSection && r.hittingSection.players?.length > 0
            ? r.hittingSection
            : null,
        pitchingSection:
          r.pitchingSection && r.pitchingSection.players?.length > 0
            ? r.pitchingSection
            : null,
        read: Boolean(r.read),
        dismissed: Boolean(r.dismissed),
      }))
      .slice(0, MAX_WEEKLY_DEV_REPORTS);
  }

  if (
    !state.weeklyDevSnapshots ||
    typeof state.weeklyDevSnapshots !== 'object' ||
    Array.isArray(state.weeklyDevSnapshots) ||
    Object.keys(state.weeklyDevSnapshots).length === 0
  ) {
    refreshWeeklyDevSnapshots(state);
  }

  if (
    typeof state.lastWeeklyDevReportDay !== 'number' ||
    !Number.isFinite(state.lastWeeklyDevReportDay)
  ) {
    state.lastWeeklyDevReportDay = 0;
  }
  if (
    typeof state.lastWeeklyDevReportYear !== 'number' ||
    !Number.isFinite(state.lastWeeklyDevReportYear)
  ) {
    state.lastWeeklyDevReportYear = state.year;
  }

  return state;
}

export function resetWeeklyDevReportsForNewSeason(state: SeasonState): void {
  state.weeklyDevReports = [];
  state.lastWeeklyDevReportDay = 0;
  state.lastWeeklyDevReportYear = state.year;
  refreshWeeklyDevSnapshots(state);
}

function diffPlayerAgainstSnapshot(
  p: Player,
  snap: PlayerAttrSnapshot,
): WeeklyDevAttrDelta[] {
  const isPitcher = isPitcherPlayerSafe(p);
  const deltas: WeeklyDevAttrDelta[] = [];

  const pushIfChanged = (
    attrCode: WeeklyDevAttrCode,
    before: number,
    after: number,
  ) => {
    const b = Math.round(before);
    const a = Math.round(after);
    if (a !== b) {
      deltas.push({attrCode, before: b, after: a, delta: a - b});
    }
  };

  if (!isPitcher) {
    pushIfChanged('CON', snap.contact, p.contact);
    pushIfChanged('PWR', snap.power, p.power);
    pushIfChanged('SPD', snap.speed, p.speed);
    pushIfChanged('DEF', snap.defense, getSafePlayerDefense(p));
  } else {
    pushIfChanged('VEL', snap.velocity, p.velocity);
    pushIfChanged('CTL', snap.control, safeControlVal(p));
    if (typeof snap.movement === 'number' && Number.isFinite(snap.movement)) {
      pushIfChanged('MOV', snap.movement, safeMovementVal(p));
    }
    // Track permanent endurance/stamina ONLY for Starting Pitchers (RP/CL stamina is live carryover fatigue!)
    if (p.role === 'SP') {
      pushIfChanged('STM', snap.stamina, p.stamina);
    }
  }

  if (deltas.length === 0) return [];
  pushIfChanged('OVR', snap.overall, p.overall);
  return deltas;
}

/**
 * Balanced, realistic in-season weekly micro-development pass across Pro and Minor
 * League players:
 *  - Modest +1 to +2 gains for young/high-ceiling players scaled by age, potential
 *    headroom, playing time, Training Facility level, and Hitting/Pitching Coach grade.
 *  - Occasional -1 to -2 dips for aging 33+ Pro veterans or prolonged slumps.
 *  - Softly caps user-club movers so a week naturally produces 0–5 movers (including
 *    authentic quiet weeks with 0 changes).
 */
function runWeeklyMicroDevelopmentPass(state: SeasonState): string[] {
  const changedTeamIds: string[] = [];
  const snapshots = state.weeklyDevSnapshots ?? {};

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;

    const isUserTeam = tid === state.userTeamId;
    const trainingLvl = team.ballparkState?.facilities?.training ?? 1;
    const labMult = 1 + (trainingLvl - 1) * 0.12;

    const hitCoach = team.staff?.hittingCoach;
    const pitCoach = team.staff?.pitchingCoach;
    const hitGrade = hitCoach && !hitCoach.vacant ? hitCoach.grade : 35;
    const pitGrade = pitCoach && !pitCoach.vacant ? pitCoach.grade : 35;
    const hitCoachMult =
      hitCoach && !hitCoach.vacant ? 0.65 + (hitGrade / 100) * 0.9 : 0.55;
    const pitCoachMult =
      pitCoach && !pitCoach.vacant ? 0.65 + (pitGrade / 100) * 0.9 : 0.55;

    const allOrgPlayers: Array<{player: Player; isPro: boolean}> = [
      ...(team.roster ?? []).map((player) => ({player, isPro: true})),
      ...(team.minorRoster ?? []).map((player) => ({player, isPro: false})),
    ];

    // Count how many user-club players already shifted during daily ticks this week
    let existingUserMovers = 0;
    if (isUserTeam) {
      for (const {player} of allOrgPlayers) {
        const snap = snapshots[player.id];
        if (snap && diffPlayerAgainstSnapshot(player, snap).length > 0) {
          existingUserMovers++;
        }
      }
    }

    let teamTouched = false;
    let addedThisPass = 0;
    const maxTotalUserMovers = 5;

    for (const {player: p, isPro} of allOrgPlayers) {
      if (isPlayerInjured(p)) continue;

      const isPitcher = isPitcherPlayerSafe(p);
      const alreadyChanged =
        isUserTeam &&
        Boolean(snapshots[p.id]) &&
        diffPlayerAgainstSnapshot(p, snapshots[p.id]).length > 0;

      if (
        isUserTeam &&
        !alreadyChanged &&
        existingUserMovers + addedThisPass >= maxTotalUserMovers
      ) {
        continue;
      }

      const coachMult = isPitcher ? pitCoachMult : hitCoachMult;
      const coachGrade = isPitcher ? pitGrade : hitGrade;

      // 1. Young / high-ceiling progression (+1, occasionally +2 breakout)
      if (p.age <= 26 && p.overall < p.potential) {
        const gap = p.potential - p.overall;
        const ageFactor =
          p.age <= 21 ? 1.25 : p.age <= 24 ? 1.0 : 0.65;
        const gapFactor = gap >= 14 ? 1.28 : gap >= 8 ? 1.05 : 0.78;

        let playingTimeFactor = 0.85;
        if (isPro) {
          if (!isPitcher) {
            playingTimeFactor =
              p.lineupSlot !== null || p.batting.pa >= 14 ? 1.15 : 0.68;
          } else {
            playingTimeFactor =
              p.role === 'SP' || p.pitching.outs >= 6 ? 1.15 : 0.75;
          }
        } else {
          const activeMinors = !isPitcher
            ? (p.minorStats?.batting?.pa ?? 0) > 0
            : (p.minorStats?.pitching?.outs ?? 0) > 0;
          playingTimeFactor = activeMinors ? 1.1 : 0.85;
        }

        const gainProb = clampNum(
          0.042 *
            ageFactor *
            gapFactor *
            playingTimeFactor *
            coachMult *
            labMult,
          0.008,
          0.14,
        );

        if (Math.random() < gainProb) {
          const breakoutChance =
            gap >= 10 && p.age <= 23 && coachGrade >= 60 ? 0.22 : 0.1;
          const bump = Math.random() < breakoutChance ? 2 : 1;

          if (!isPitcher) {
            const r = Math.random();
            if (r < 0.38) p.contact = Math.min(99, p.contact + bump);
            else if (r < 0.72) p.power = Math.min(99, p.power + bump);
            else if (r < 0.88) {
              p.defense = Math.min(99, getSafePlayerDefense(p) + bump);
            } else {
              p.speed = Math.min(99, p.speed + bump);
            }
          } else {
            const r = Math.random();
            if (r < 0.34) p.velocity = Math.min(99, p.velocity + bump);
            else if (r < 0.64) {
              p.control = Math.min(99, safeControlVal(p) + bump);
            } else if (r < 0.88 || p.role !== 'SP') {
              p.movement = Math.min(99, safeMovementVal(p) + bump);
            } else {
              p.stamina = Math.min(98, p.stamina + bump);
            }
          }

          const recomputed = recalcPlayerOverall(p);
          p.overall = Math.max(
            p.overall,
            Math.min(p.potential, recomputed),
          );
          teamTouched = true;
          if (!alreadyChanged) addedThisPass++;
          continue;
        }
      }

      // 2. Aging 33+ Pro veteran regression (-1, rare -2 for 36+)
      if (isPro && p.age >= 33) {
        const ageDeclineBase =
          p.age >= 37
            ? 0.065
            : p.age >= 35
              ? 0.044
              : p.age >= 34
                ? 0.028
                : 0.018;
        // High-grade coaching gently slows age-related decline
        const coachSlowdown = clampNum(1.12 - (coachGrade / 100) * 0.36, 0.76, 1.12);
        const declineProb = ageDeclineBase * coachSlowdown;

        if (Math.random() < declineProb) {
          const drop = p.age >= 36 && Math.random() < 0.22 ? 2 : 1;
          if (!isPitcher) {
            const r = Math.random();
            if (r < 0.34) p.speed = Math.max(22, p.speed - drop);
            else if (r < 0.62) p.contact = Math.max(30, p.contact - drop);
            else if (r < 0.84) p.power = Math.max(26, p.power - drop);
            else p.defense = Math.max(24, getSafePlayerDefense(p) - drop);
          } else {
            const r = Math.random();
            // Movement ages slightly more gracefully than pure velocity
            if (r < 0.44) p.velocity = Math.max(38, p.velocity - drop);
            else if (r < 0.68) {
              p.control = Math.max(32, safeControlVal(p) - drop);
            } else if (r < 0.84 || p.role !== 'SP') {
              p.movement = Math.max(20, safeMovementVal(p) - drop);
            } else {
              p.stamina = Math.max(36, p.stamina - drop);
            }
          }
          const nextOvr = recalcPlayerOverall(p);
          p.overall = Math.max(
            40,
            Math.min(p.overall, Math.max(p.overall - drop, nextOvr)),
          );
          p.potential = Math.max(p.overall, p.potential);
          teamTouched = true;
          if (!alreadyChanged) addedThisPass++;
          continue;
        }
      }

      // 3. Prolonged Pro slump dip (-1) for veterans/prime players struggling badly
      if (isPro && p.age >= 24) {
        let inSevereSlump = false;
        if (!isPitcher && p.batting.ab >= 38) {
          const hs = computeHitterStats(p.batting, {
            defenseRating: p.defense,
            position: p.position,
          });
          inSevereSlump = hs.ops < 0.605;
        } else if (isPitcher && p.pitching.outs >= 27) {
          const ps = computePitcherStats(p.pitching, {role: p.role});
          inSevereSlump = ps.era >= 5.55;
        }

        if (inSevereSlump) {
          const slumpProb =
            0.036 * clampNum(1.15 - (coachGrade / 100) * 0.45, 0.7, 1.15);
          if (Math.random() < slumpProb) {
            if (!isPitcher) {
              if (Math.random() < 0.58) {
                p.contact = Math.max(30, p.contact - 1);
              } else {
                p.power = Math.max(26, p.power - 1);
              }
            } else {
              const r = Math.random();
              if (r < 0.48) {
                p.control = Math.max(32, safeControlVal(p) - 1);
              } else if (r < 0.78) {
                p.movement = Math.max(20, safeMovementVal(p) - 1);
              } else {
                p.velocity = Math.max(38, p.velocity - 1);
              }
            }
            const nextOvr = recalcPlayerOverall(p);
            p.overall = Math.max(
              40,
              Math.min(p.overall, Math.max(p.overall - 1, nextOvr)),
            );
            p.potential = Math.max(p.overall, p.potential);
            teamTouched = true;
            if (!alreadyChanged) addedThisPass++;
          }
        }
      }
    }

    if (teamTouched) {
      changedTeamIds.push(tid);
    }
  }

  return changedTeamIds;
}

/**
 * Evaluates the end-of-week 7-day player development summary for the user club
 * (`day > 0 && day % 7 === 0` during the regular season, deduplicated by
 * `lastWeeklyDevReportDay` & `lastWeeklyDevReportYear`).
 *
 * - Respects Hitting Coach and Pitching Coach vacancies strictly (vacant = omitted).
 * - Strictly suppresses empty reports when zero eligible players changed attributes.
 * - Always refreshes `weeklyDevSnapshots` after evaluation so the next 7-day window
 *   tracks exact deltas (including newly acquired/drafted players).
 */
export function evaluateWeeklyPlayerDevelopment(
  state: SeasonState,
  day: CalendarDay,
): {report: WeeklyDevReport | null; changedTeamIds: string[]} {
  if (state.phase !== 'REGULAR') {
    return {report: null, changedTeamIds: []};
  }

  hydrateWeeklyDevReports(state);

  const completedDay = day.dayIndex + 1; // 1-based season day
  if (completedDay <= 0 || completedDay % 7 !== 0) {
    return {report: null, changedTeamIds: []};
  }

  // Deduplication guard: never evaluate the same week twice
  if (
    state.lastWeeklyDevReportYear === state.year &&
    state.lastWeeklyDevReportDay === completedDay
  ) {
    return {report: null, changedTeamIds: []};
  }

  // Run balanced weekly micro-development pass (skip extra ticks on All-Star break day,
  // while still evaluating any prior days' changes cleanly)
  const changedTeamIds = !day.isAllStarBreak
    ? runWeeklyMicroDevelopmentPass(state)
    : [];

  const userTeam = state.teams[state.userTeamId];
  const snapshots = state.weeklyDevSnapshots ?? {};

  const hitterEntries: WeeklyDevPlayerEntry[] = [];
  const pitcherEntries: WeeklyDevPlayerEntry[] = [];

  if (userTeam) {
    const collectRoster = (list: Player[], level: 'PRO' | 'MIN') => {
      for (const p of list) {
        const snap = snapshots[p.id];
        // Skip brand-new players not in this week's baseline snapshot; they enter the next snapshot below
        if (!snap) continue;
        const changes = diffPlayerAgainstSnapshot(p, snap);
        if (changes.length === 0) continue;

        const nonOvrDeltas = changes.filter((c) => c.attrCode !== 'OVR');
        const netDelta =
          nonOvrDeltas.length > 0
            ? nonOvrDeltas.reduce((sum, c) => sum + c.delta, 0)
            : changes.reduce((sum, c) => sum + c.delta, 0);

        const entry: WeeklyDevPlayerEntry = {
          playerId: p.id,
          playerName: p.name,
          position: p.position,
          role: p.role,
          level,
          age: p.age,
          overallAfter: Math.round(p.overall),
          changes,
          netDelta,
        };

        if (isPitcherPlayerSafe(p)) {
          pitcherEntries.push(entry);
        } else {
          hitterEntries.push(entry);
        }
      }
    };

    collectRoster(userTeam.roster ?? [], 'PRO');
    collectRoster(userTeam.minorRoster ?? [], 'MIN');
  }

  const sortEntries = (list: WeeklyDevPlayerEntry[]) =>
    list.sort(
      (a, b) =>
        b.netDelta - a.netDelta ||
        Math.abs(b.netDelta) - Math.abs(a.netDelta) ||
        (a.level === b.level ? 0 : a.level === 'PRO' ? -1 : 1) ||
        b.overallAfter - a.overallAfter,
    );

  sortEntries(hitterEntries);
  sortEntries(pitcherEntries);

  // Always refresh baseline snapshot & mark this 7-day boundary evaluated
  refreshWeeklyDevSnapshots(state);
  state.lastWeeklyDevReportDay = completedDay;
  state.lastWeeklyDevReportYear = state.year;

  // Respect coaching vacancies strictly
  const hittingCoach = userTeam?.staff?.hittingCoach;
  const pitchingCoach = userTeam?.staff?.pitchingCoach;

  const hittingSection: WeeklyDevCoachSection | null =
    isCoachFilledAndActive(hittingCoach) && hitterEntries.length > 0
      ? {
          role: 'HITTING_COACH',
          coachId: hittingCoach.id,
          coachName: hittingCoach.name,
          coachGrade: Math.round(hittingCoach.grade),
          coachAge: hittingCoach.age,
          coachEthnicity: hittingCoach.ethnicity,
          coachPortraitSeed: hittingCoach.portraitSeed,
          players: hitterEntries,
        }
      : null;

  const pitchingSection: WeeklyDevCoachSection | null =
    isCoachFilledAndActive(pitchingCoach) && pitcherEntries.length > 0
      ? {
          role: 'PITCHING_COACH',
          coachId: pitchingCoach.id,
          coachName: pitchingCoach.name,
          coachGrade: Math.round(pitchingCoach.grade),
          coachAge: pitchingCoach.age,
          coachEthnicity: pitchingCoach.ethnicity,
          coachPortraitSeed: pitchingCoach.portraitSeed,
          players: pitcherEntries,
        }
      : null;

  // Strict zero-change suppression: never create empty or "no changes" reports
  if (!hittingSection && !pitchingSection) {
    return {report: null, changedTeamIds};
  }

  const weekNumber = Math.max(1, Math.floor(completedDay / 7));
  const report: WeeklyDevReport = {
    id: `wdr_${state.year}_w${weekNumber}_d${completedDay}`,
    seasonYear: state.year,
    weekNumber,
    day: completedDay,
    dayIndex: day.dayIndex,
    dateStr: day.dateStr,
    hittingSection,
    pitchingSection,
    read: false,
    dismissed: false,
  };

  const existing = (state.weeklyDevReports ?? []).filter(
    (r) => r.id !== report.id,
  );
  state.weeklyDevReports = [report, ...existing].slice(
    0,
    MAX_WEEKLY_DEV_REPORTS,
  );

  return {report, changedTeamIds};
}

export function getWeeklyDevReportCounts(
  state: SeasonState | null | undefined,
): {unreadReports: number; activeReports: number} {
  const list = state?.weeklyDevReports;
  if (!Array.isArray(list) || list.length === 0) {
    return {unreadReports: 0, activeReports: 0};
  }
  let unreadReports = 0;
  let activeReports = 0;
  for (const r of list) {
    if (r.dismissed) continue;
    activeReports++;
    if (!r.read) unreadReports++;
  }
  return {unreadReports, activeReports};
}

export function markWeeklyDevReportRead(
  state: SeasonState,
  reportId: string,
): boolean {
  hydrateWeeklyDevReports(state);
  const found = state.weeklyDevReports!.find((r) => r.id === reportId);
  if (!found || found.read) return false;
  found.read = true;
  return true;
}

export function toggleWeeklyDevReportRead(
  state: SeasonState,
  reportId: string,
): boolean {
  hydrateWeeklyDevReports(state);
  const found = state.weeklyDevReports!.find((r) => r.id === reportId);
  if (!found) return false;
  found.read = !found.read;
  return true;
}

export function dismissWeeklyDevReport(
  state: SeasonState,
  reportId: string,
): boolean {
  hydrateWeeklyDevReports(state);
  const found = state.weeklyDevReports!.find((r) => r.id === reportId);
  if (!found) return false;
  found.read = true;
  found.dismissed = true;
  return true;
}

export function markAllWeeklyDevReportsRead(state: SeasonState): void {
  hydrateWeeklyDevReports(state);
  for (const r of state.weeklyDevReports!) {
    if (!r.dismissed) {
      r.read = true;
    }
  }
}
