import type {
  SeasonState,
  StaffInsight,
  StaffInsightActionTarget,
  StaffInsightCategory,
  StaffInsightUrgency,
  StaffMember,
  StaffRole,
  Team,
} from './baseballTypes';
import {computeTeamDefenseProfile} from './defenseEngine';
import {
  getStaffByRole,
  getStaffLetterGrade,
  hashString32,
  isPlayerInjured,
  STAFF_ROLE_META,
} from './staffEngine';
import {
  getRelieverFreshnessStatus,
  getRelieverStamina,
  isStrictReliever,
} from './utils/bullpenFatigue';
import {getSafePlayerMorale} from './utils/fanSentiment';
import {computeHitterStats, formatRate} from './utils/hitterStats';
import {computePitcherStats, formatERA, formatRate2} from './utils/pitcherStats';
import {isPitcherPlayerSafe, partitionPitchingStaff} from './utils/rosterLegality';

const MAX_STORED_INSIGHTS = 18;
const TOPIC_COOLDOWN_DAYS = 18;
const MAX_INSIGHTS_PER_DAY = 2;

const ACTIVE_COACH_ROLES: readonly StaffRole[] = [
  'MANAGER',
  'HITTING_COACH',
  'PITCHING_COACH',
  'MEDICAL_TRAINER',
];

type GradePrecisionTier = 'ELITE' | 'SOLID' | 'DEVELOPING';

function getGradePrecisionTier(grade: number): GradePrecisionTier {
  if (grade >= 80) return 'ELITE';
  if (grade >= 60) return 'SOLID';
  return 'DEVELOPING';
}

/**
 * Deterministic cadence interval in days scaled directly from coach Overall Grade (0–100):
 *  - Elite (80–100): 5–7 days
 *  - Solid (60–79): 8–11 days
 *  - Developing (<60): 13–17 days
 */
export function getCoachInsightCadenceDays(
  grade: number,
  seedKey: string,
): number {
  const h = hashString32(seedKey);
  if (grade >= 80) return 5 + (h % 3); // 5..7
  if (grade >= 60) return 8 + (h % 4); // 8..11
  return 13 + (h % 5); // 13..17
}

/**
 * Initial season stagger so all 4 coaches don't speak on the exact same day early in April.
 */
function getInitialRoleStartDay(role: StaffRole, grade: number): number {
  const tierOffset = grade >= 80 ? 0 : grade >= 60 ? 2 : 4;
  switch (role) {
    case 'MANAGER':
      return 4 + tierOffset;
    case 'HITTING_COACH':
      return 6 + tierOffset;
    case 'PITCHING_COACH':
      return 8 + tierOffset;
    case 'MEDICAL_TRAINER':
      return 5 + tierOffset;
    default:
      return 7 + tierOffset;
  }
}

function isCoachFilledAndActive(coach: StaffMember | undefined): coach is StaffMember {
  return Boolean(coach && !coach.vacant && !coach.contractExpired);
}

function hasRecentTopicMatch(
  insights: StaffInsight[],
  currentDayIndex: number,
  role: StaffRole,
  topicKey: string,
  playerId?: string,
): boolean {
  const targetPid = playerId ?? 'team';
  return insights.some((ins) => {
    if (ins.role !== role || ins.topicKey !== topicKey) return false;
    const insPid = ins.playerId ?? 'team';
    if (insPid !== targetPid) return false;
    return currentDayIndex - ins.dayIndex < TOPIC_COOLDOWN_DAYS;
  });
}

function pruneInsights(insights: StaffInsight[]): StaffInsight[] {
  if (insights.length <= MAX_STORED_INSIGHTS) return insights;
  const keep = [...insights];
  // First prune oldest dismissed items, then oldest read items, then oldest overall
  while (keep.length > MAX_STORED_INSIGHTS) {
    let removeIdx = -1;
    for (let i = keep.length - 1; i >= 0; i--) {
      if (keep[i].dismissed) {
        removeIdx = i;
        break;
      }
    }
    if (removeIdx < 0) {
      for (let i = keep.length - 1; i >= 0; i--) {
        if (keep[i].read) {
          removeIdx = i;
          break;
        }
      }
    }
    if (removeIdx < 0) {
      removeIdx = keep.length - 1;
    }
    keep.splice(removeIdx, 1);
  }
  return keep;
}

interface InsightCandidate {
  topicKey: string;
  category: StaffInsightCategory;
  urgency: StaffInsightUrgency;
  headline: string;
  body: string;
  playerId?: string;
  playerName?: string;
  actionTarget?: StaffInsightActionTarget;
  priority: number; // Higher wins for that role on this day
}

function sanitizeInsightText(text: string): string {
  return text
    .replace(/\bMLB\b/g, 'PLB')
    .replace(/\bMajor League\b/g, 'Pro League')
    .replace(/\bMajors\b/g, 'Pros')
    .replace(/\bMajor\b/g, 'Pro');
}

function buildInsightRecord(
  state: SeasonState,
  coach: StaffMember,
  dateStr: string,
  cand: InsightCandidate,
): StaffInsight {
  const dayIndex = state.currentDayIndex;
  const day = dayIndex + 1;
  return {
    id: `ins_${state.year}_d${day}_${coach.role.toLowerCase()}_${cand.topicKey}_${cand.playerId ?? 'team'}`,
    day,
    dayIndex,
    dateStr,
    seasonYear: state.year,
    role: coach.role,
    coachId: coach.id,
    coachName: coach.name,
    coachGrade: Math.round(coach.grade),
    coachAge: coach.age,
    coachEthnicity: coach.ethnicity,
    coachPortraitSeed: coach.portraitSeed,
    category: cand.category,
    urgency: cand.urgency,
    topicKey: cand.topicKey,
    headline: sanitizeInsightText(cand.headline),
    body: sanitizeInsightText(cand.body),
    playerId: cand.playerId,
    playerName: cand.playerName,
    actionTarget: cand.actionTarget,
    read: false,
    dismissed: false,
  };
}

// ============================================================================
// 1. MANAGER INSIGHTS (Lineup order, Defense alignment, Bullpen usage, Pulse)
// ============================================================================

function evaluateManagerInsight(
  state: SeasonState,
  team: Team,
  coach: StaffMember,
  existing: StaffInsight[],
): InsightCandidate | null {
  const tier = getGradePrecisionTier(coach.grade);
  const curDayIdx = state.currentDayIndex;
  const candidates: InsightCandidate[] = [];

  // 1a. Out-of-position fielder hurting defensive efficiency
  const defProfile = computeTeamDefenseProfile(team);
  if (defProfile.penalizedSlots.length > 0) {
    const worst = [...defProfile.penalizedSlots].sort(
      (a, b) => b.fit.penaltyPct - a.fit.penaltyPct,
    )[0];
    const minPenalty = tier === 'ELITE' ? 10 : tier === 'SOLID' ? 18 : 28;
    if (
      worst &&
      worst.fit.penaltyPct >= minPenalty &&
      !hasRecentTopicMatch(existing, curDayIdx, 'MANAGER', 'defense_oop', worst.playerId)
    ) {
      const body =
        tier === 'ELITE'
          ? `${worst.playerName} (natural ${worst.naturalPosition}) is taking a -${worst.fit.penaltyPct}% glove hit at ${worst.position}, pulling Team DEF down to ${defProfile.teamEffectiveDefense}. Realign your starting 9 on Field & Defense to tighten run prevention.`
          : tier === 'SOLID'
            ? `${worst.playerName} is playing out of position at ${worst.position} (Eff DEF ${worst.fit.effectiveDefense}), costing us outs in the field. Check Field & Defense to get him back in a natural spot.`
            : `${worst.playerName} looks a bit stretched defensively at ${worst.position}. It might be worth double-checking our defensive alignment on Field & Defense.`;
      candidates.push({
        topicKey: 'defense_oop',
        category: 'task',
        urgency: worst.fit.penaltyPct >= 25 ? 'urgent' : 'suggestion',
        headline: `Defensive Alignment Gap at ${worst.position}`,
        body,
        playerId: worst.playerId,
        playerName: worst.playerName,
        actionTarget: 'field',
        priority: worst.fit.penaltyPct >= 25 ? 95 : 78,
      });
    }
  }

  // 1b. Batting-order inefficiency: Hot bat buried in #7–#9
  const minAb = tier === 'ELITE' ? 18 : tier === 'SOLID' ? 24 : 32;
  const hotOpsCut = tier === 'ELITE' ? 0.805 : tier === 'SOLID' ? 0.835 : 0.87;
  const bottomHot = team.roster
    .filter(
      (p) =>
        !isPitcherPlayerSafe(p) &&
        !isPlayerInjured(p) &&
        p.lineupSlot !== null &&
        p.lineupSlot >= 7 &&
        p.batting.ab >= minAb,
    )
    .map((p) => ({
      p,
      hs: computeHitterStats(p.batting, {
        defenseRating: p.defense,
        position: p.position,
      }),
    }))
    .filter((x) => x.hs.ops >= hotOpsCut)
    .sort((a, b) => b.hs.ops - a.hs.ops)[0];

  if (
    bottomHot &&
    !hasRecentTopicMatch(existing, curDayIdx, 'MANAGER', 'lineup_hot_bottom', bottomHot.p.id)
  ) {
    const p = bottomHot.p;
    const avgStr = formatRate(bottomHot.hs.avg);
    const opsStr = formatRate(bottomHot.hs.ops);
    const body =
      tier === 'ELITE'
        ? `${p.name} is raking at ${avgStr} AVG / ${opsStr} OPS from the #${p.lineupSlot} spot — we're leaving plate appearances on the table. Move him up into the top half of the order.`
        : tier === 'SOLID'
          ? `${p.name} has been swinging a hot bat (${opsStr} OPS) down in the #${p.lineupSlot} slot. Sliding him up the batting order should generate more RBI chances.`
          : `${p.name} seems to be hitting the ball hard lately from the bottom of the lineup. Consider bumping him up a few spots in Roster.`;
    candidates.push({
      topicKey: 'lineup_hot_bottom',
      category: 'task',
      urgency: 'suggestion',
      headline: `Move Hot Bat ${p.name} Up From #${p.lineupSlot}`,
      body,
      playerId: p.id,
      playerName: p.name,
      actionTarget: 'roster',
      priority: 82,
    });
  }

  // 1c. Batting-order inefficiency: Cold bat stuck in #1–#4
  const coldOpsCut = tier === 'ELITE' ? 0.665 : tier === 'SOLID' ? 0.635 : 0.595;
  const topCold = team.roster
    .filter(
      (p) =>
        !isPitcherPlayerSafe(p) &&
        !isPlayerInjured(p) &&
        p.lineupSlot !== null &&
        p.lineupSlot <= 4 &&
        p.batting.ab >= minAb,
    )
    .map((p) => ({
      p,
      hs: computeHitterStats(p.batting, {
        defenseRating: p.defense,
        position: p.position,
      }),
    }))
    .filter((x) => x.hs.ops <= coldOpsCut)
    .sort((a, b) => a.hs.ops - b.hs.ops)[0];

  if (
    topCold &&
    !hasRecentTopicMatch(existing, curDayIdx, 'MANAGER', 'lineup_cold_top', topCold.p.id)
  ) {
    const p = topCold.p;
    const avgStr = formatRate(topCold.hs.avg);
    const opsStr = formatRate(topCold.hs.ops);
    const body =
      tier === 'ELITE'
        ? `${p.name} is scuffling at ${avgStr} AVG / ${opsStr} OPS in the #${p.lineupSlot} hole, stalling early rallies. Drop him to #6–#8 until his timing rebounds.`
        : tier === 'SOLID'
          ? `${p.name} has struggled near the top of our lineup (${opsStr} OPS in #${p.lineupSlot}). Moving him down the order could take pressure off his at-bats.`
          : `${p.name} hasn't produced much in the top four spots lately. It may help to slide him lower in the batting order for a stretch.`;
    candidates.push({
      topicKey: 'lineup_cold_top',
      category: 'task',
      urgency: 'suggestion',
      headline: `Slide Cold Bat ${p.name} Out of #${p.lineupSlot}`,
      body,
      playerId: p.id,
      playerName: p.name,
      actionTarget: 'roster',
      priority: 79,
    });
  }

  // 1d. Late-inning bullpen usage issue (Closer / high-leverage RP struggling or low morale)
  const {bullpen} = partitionPitchingStaff(team.roster);
  const minRelOuts = tier === 'ELITE' ? 12 : tier === 'SOLID' ? 15 : 21;
  const eraCut = tier === 'ELITE' ? 4.85 : tier === 'SOLID' ? 5.25 : 5.75;
  const closerOrReliever = bullpen
    .filter((p) => !isPlayerInjured(p) && p.pitching.outs >= minRelOuts)
    .map((p) => ({
      p,
      ps: computePitcherStats(p.pitching, {role: p.role}),
      morale: getSafePlayerMorale(p),
    }))
    .filter(
      (x) =>
        (x.p.role === 'CL' && (x.ps.era >= eraCut || x.ps.bs >= 2 || x.morale < 42)) ||
        (x.p.role !== 'CL' && x.ps.era >= eraCut + 0.8),
    )
    .sort((a, b) => (b.p.role === 'CL' ? 1 : 0) - (a.p.role === 'CL' ? 1 : 0) || b.ps.era - a.ps.era)[0];

  if (
    closerOrReliever &&
    !hasRecentTopicMatch(existing, curDayIdx, 'MANAGER', 'bullpen_usage', closerOrReliever.p.id)
  ) {
    const p = closerOrReliever.p;
    const isCl = p.role === 'CL';
    const eraStr = formatERA(closerOrReliever.ps.era, closerOrReliever.ps.outs);
    const whipStr = formatRate2(closerOrReliever.ps.whip);
    const body =
      tier === 'ELITE'
        ? `${isCl ? 'Closer' : 'Reliever'} ${p.name} has posted a ${eraStr} ERA and ${whipStr} WHIP${closerOrReliever.ps.bs >= 2 ? ` (${closerOrReliever.ps.bs} BS)` : ''}, putting late leads at risk. Reorder your bullpen leverage hierarchy on the Roster screen.`
        : tier === 'SOLID'
          ? `${p.name} (${eraStr} ERA) has been shaky in late-inning appearances lately. Consider swapping bullpen roles until he regains sharp command.`
          : `Our late-inning relief work with ${p.name} has felt shaky recently. You may want to review the bullpen order in Roster.`;
    candidates.push({
      topicKey: 'bullpen_usage',
      category: 'task',
      urgency: isCl ? 'urgent' : 'suggestion',
      headline: isCl
        ? `Closer ${p.name} Struggling in the 9th`
        : `Bullpen Leverage Alert: ${p.name}`,
      body,
      playerId: p.id,
      playerName: p.name,
      actionTarget: 'roster',
      priority: isCl ? 88 : 74,
    });
  }

  // 1e. Periodic Manager dugout check-in memo (Inbox)
  const gamesPlayed = team.wins + team.losses;
  if (
    gamesPlayed >= 6 &&
    !hasRecentTopicMatch(existing, curDayIdx, 'MANAGER', 'manager_pulse_memo')
  ) {
    const isHot = team.streakType === 'W' && team.streakCount >= 3;
    const isCold = team.streakType === 'L' && team.streakCount >= 3;
    const diff = team.runsScored - team.runsAllowed;
    const diffStr = diff >= 0 ? `+${diff}` : `${diff}`;
    const headline = isHot
      ? `Dugout Riding W${team.streakCount} Momentum`
      : isCold
        ? `Clubhouse Reset Needed Amid L${team.streakCount} Skid`
        : `Mid-Stretch Dugout Check-In (${team.wins}–${team.losses})`;
    const body = isHot
      ? tier === 'DEVELOPING'
        ? `The dugout energy feels great during this W${team.streakCount} stretch — let's keep rolling with the current group.`
        : `Clubhouse poise is high during our W${team.streakCount} surge (${team.wins}–${team.losses}, ${diffStr} RD). Keep matchups sharp and protect late-inning arms to sustain this run.`
      : isCold
        ? tier === 'DEVELOPING'
          ? `This L${team.streakCount} slide has been rough on the dugout, though guys are still competing hard.`
          : `Our L${team.streakCount} skid (${team.wins}–${team.losses}, ${diffStr} RD) is testing clubhouse focus. Tightening lineup order and bullpen hooks should help stabilize close games.`
        : `Through ${gamesPlayed} games at ${team.wins}–${team.losses} (${diffStr} run diff), the dugout is competing steadily. Stay alert for small lineup or defensive edges over the next homestand.`;
    candidates.push({
      topicKey: 'manager_pulse_memo',
      category: 'inbox',
      urgency: 'memo',
      headline,
      body,
      actionTarget: 'roster',
      priority: 35,
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates[0] ?? null;
}

// ============================================================================
// 2. HITTING COACH INSIGHTS (Slumps, Bench Swaps, Hot Streaks, MiLB Call-Ups)
// ============================================================================

function evaluateHittingCoachInsight(
  state: SeasonState,
  team: Team,
  coach: StaffMember,
  existing: StaffInsight[],
): InsightCandidate | null {
  const tier = getGradePrecisionTier(coach.grade);
  const curDayIdx = state.currentDayIndex;
  const candidates: InsightCandidate[] = [];

  const minAb = tier === 'ELITE' ? 18 : tier === 'SOLID' ? 24 : 32;
  const slumpOpsCut = tier === 'ELITE' ? 0.65 : tier === 'SOLID' ? 0.62 : 0.585;
  const hotOpsCut = tier === 'ELITE' ? 0.86 : tier === 'SOLID' ? 0.89 : 0.92;

  const starters = team.roster
    .filter((p) => !isPitcherPlayerSafe(p) && !isPlayerInjured(p) && p.lineupSlot !== null)
    .map((p) => ({
      p,
      hs: computeHitterStats(p.batting, {
        defenseRating: p.defense,
        position: p.position,
      }),
    }));

  const healthyBench = team.roster
    .filter((p) => !isPitcherPlayerSafe(p) && !isPlayerInjured(p) && p.lineupSlot === null)
    .map((p) => ({
      p,
      hs: computeHitterStats(p.batting, {
        defenseRating: p.defense,
        position: p.position,
      }),
    }))
    .sort((a, b) => b.p.overall - a.p.overall);

  // 2a. Slumping starter vs stronger bench option -> Task
  const slumper = starters
    .filter((x) => x.hs.ab >= minAb && x.hs.ops <= slumpOpsCut)
    .sort((a, b) => a.hs.ops - b.hs.ops)[0];

  if (slumper) {
    const benchUpgrade = healthyBench.find(
      (b) =>
        b.p.overall >= slumper.p.overall - 3 ||
        (b.hs.ab >= 10 && b.hs.ops >= slumper.hs.ops + 0.12),
    );
    if (
      benchUpgrade &&
      !hasRecentTopicMatch(existing, curDayIdx, 'HITTING_COACH', 'hitter_slump_swap', slumper.p.id)
    ) {
      const avgStr = formatRate(slumper.hs.avg);
      const opsStr = formatRate(slumper.hs.ops);
      const body =
        tier === 'ELITE'
          ? `${slumper.p.name} is stuck in a ${avgStr} AVG / ${opsStr} OPS slump (${slumper.hs.so} K in ${slumper.hs.ab} AB). Give him a reset day on the bench and start ${benchUpgrade.p.name} (${benchUpgrade.p.overall} OVR) to spark the lineup.`
          : tier === 'SOLID'
            ? `${slumper.p.name} is scuffling at ${opsStr} OPS lately and pressing at the plate. Swapping in ${benchUpgrade.p.name} from the bench for a few games could help both bats.`
            : `${slumper.p.name} has looked cold in the batter's box recently. Consider rotating ${benchUpgrade.p.name} into the lineup to shake things up.`;
      candidates.push({
        topicKey: 'hitter_slump_swap',
        category: 'task',
        urgency: 'suggestion',
        headline: `Rest Slumping ${slumper.p.name} for ${benchUpgrade.p.name}`,
        body,
        playerId: slumper.p.id,
        playerName: slumper.p.name,
        actionTarget: 'roster',
        priority: 86,
      });
    } else if (
      !hasRecentTopicMatch(existing, curDayIdx, 'HITTING_COACH', 'hitter_slump_memo', slumper.p.id)
    ) {
      const opsStr = formatRate(slumper.hs.ops);
      const body =
        tier === 'DEVELOPING'
          ? `${slumper.p.name} has been fighting his swing over the past couple of weeks. We're keeping him in the batting cage to work through it.`
          : `${slumper.p.name} is grinding through a cold spell (${formatRate(slumper.hs.avg)} AVG, ${opsStr} OPS) with timing slightly late on fastballs. We've adjusted his pregame cage routine to get his line-drive path back.`;
      candidates.push({
        topicKey: 'hitter_slump_memo',
        category: 'inbox',
        urgency: 'memo',
        headline: `Cage Report: ${slumper.p.name} Working Through Slump`,
        body,
        playerId: slumper.p.id,
        playerName: slumper.p.name,
        actionTarget: 'roster',
        priority: 52,
      });
    }
  }

  // 2b. High-upside or hot Minor League hitter ready for Pro call-up -> Task
  const minMilbAb = tier === 'ELITE' ? 16 : tier === 'SOLID' ? 22 : 30;
  const milbHotHitter = (team.minorRoster ?? [])
    .filter((p) => !isPitcherPlayerSafe(p) && !isPlayerInjured(p))
    .map((p) => ({
      p,
      mhs: computeHitterStats(p.minorStats?.batting, {
        defenseRating: p.defense,
        position: p.position,
      }),
    }))
    .filter(
      (x) =>
        (x.mhs.ab >= minMilbAb && x.mhs.ops >= (tier === 'ELITE' ? 0.82 : 0.86)) ||
        (x.p.overall >= (tier === 'ELITE' ? 62 : 65) && x.p.potential >= 80),
    )
    .sort((a, b) => b.mhs.ops + b.p.potential * 0.005 - (a.mhs.ops + a.p.potential * 0.005))[0];

  if (
    milbHotHitter &&
    !hasRecentTopicMatch(existing, curDayIdx, 'HITTING_COACH', 'minors_hitter_callup', milbHotHitter.p.id)
  ) {
    const mp = milbHotHitter.p;
    const hasStats = milbHotHitter.mhs.ab >= 12;
    const statChunk = hasStats
      ? ` (${formatRate(milbHotHitter.mhs.avg)} AVG, ${milbHotHitter.mhs.hr} HR, ${formatRate(milbHotHitter.mhs.ops)} OPS in MiLB)`
      : ` (${mp.overall} OVR / ${mp.potential} POT)`;
    const body =
      tier === 'ELITE'
        ? `Prospect ${mp.name} (${mp.position}, Age ${mp.age}) is forcing the issue${statChunk}. His bat speed looks Pro-ready — consider a call-up from Minors for regular at-bats.`
        : tier === 'SOLID'
          ? `Young ${mp.position} ${mp.name} has been tearing up Minor League pitching${statChunk}. He's earned a look for a Pro call-up when a roster spot opens.`
          : `${mp.name} down in the Minors has been swinging a nice bat lately. Keep him on your radar for a future call-up.`;
    candidates.push({
      topicKey: 'minors_hitter_callup',
      category: 'task',
      urgency: 'suggestion',
      headline: `Minors Bat Ready: ${mp.name} (${mp.position})`,
      body,
      playerId: mp.id,
      playerName: mp.name,
      actionTarget: 'minors',
      priority: 76,
    });
  }

  // 2c. Hot-streak praise -> Inbox Memo
  const hotBat = starters
    .filter((x) => x.hs.ab >= minAb && x.hs.ops >= hotOpsCut)
    .sort((a, b) => b.hs.ops - a.hs.ops)[0];

  if (
    hotBat &&
    !hasRecentTopicMatch(existing, curDayIdx, 'HITTING_COACH', 'hitter_hot_streak', hotBat.p.id)
  ) {
    const p = hotBat.p;
    const body =
      tier === 'DEVELOPING'
        ? `${p.name} has been seeing the ball well lately and giving our offense a real spark.`
        : `${p.name} is locked in at ${formatRate(hotBat.hs.avg)} AVG / ${formatRate(hotBat.hs.ops)} OPS with ${hotBat.hs.hr} HR and ${hotBat.hs.rbi} RBI. His pitch recognition and gap-to-gap contact are setting the tone for the entire lineup.`;
    candidates.push({
      topicKey: 'hitter_hot_streak',
      category: 'inbox',
      urgency: 'memo',
      headline: `Hot Bat Report: ${p.name} Locked In`,
      body,
      playerId: p.id,
      playerName: p.name,
      actionTarget: 'roster',
      priority: 48,
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates[0] ?? null;
}

// ============================================================================
// 3. PITCHING COACH INSIGHTS (Overworked arms, Rotation/BP swaps, MiLB arms)
// ============================================================================

function evaluatePitchingCoachInsight(
  state: SeasonState,
  team: Team,
  coach: StaffMember,
  existing: StaffInsight[],
): InsightCandidate | null {
  const tier = getGradePrecisionTier(coach.grade);
  const curDayIdx = state.currentDayIndex;
  const candidates: InsightCandidate[] = [];

  const {rotation, bullpen} = partitionPitchingStaff(team.roster);
  const allPitchers = [...rotation, ...bullpen].filter((p) => !isPlayerInjured(p));

  // 3a. Overworked Relief Pitcher (STRICTLY RP/CL bullpen arms — NEVER Starting Pitchers!)
  const tiredThreshold = tier === 'ELITE' ? 60 : tier === 'SOLID' ? 55 : 48;
  const overworkedReliever = bullpen
    .filter((p) => !isPlayerInjured(p) && isStrictReliever(p))
    .map((p) => ({
      p,
      stam: getRelieverStamina(p),
      consec: p.consecutiveDaysPitched ?? 0,
      recent3d: p.recentPitches3d ?? p.lastOutingPitches ?? 0,
    }))
    .filter(
      (x) =>
        x.stam < 40 ||
        x.consec >= 3 ||
        (x.stam < tiredThreshold && (x.consec >= 2 || x.recent3d >= 28)),
    )
    .sort(
      (a, b) =>
        a.stam - b.stam ||
        b.consec - a.consec ||
        b.recent3d - a.recent3d,
    )[0];

  if (
    overworkedReliever &&
    !hasRecentTopicMatch(
      existing,
      curDayIdx,
      'PITCHING_COACH',
      'pitcher_overworked',
      overworkedReliever.p.id,
    )
  ) {
    const p = overworkedReliever.p;
    const stam = overworkedReliever.stam;
    const consec = overworkedReliever.consec;
    const recent3d = overworkedReliever.recent3d;
    const freshInfo = getRelieverFreshnessStatus(stam);
    const isGassed = stam < 40 || consec >= 3;
    const streakNote =
      consec >= 2
        ? `after pitching ${consec} straight days`
        : recent3d > 0
          ? `after throwing ${recent3d} pitches recently`
          : 'from heavy relief usage';
    const body =
      tier === 'ELITE'
        ? `${p.name} (${p.role}) is down to ${stam}% stamina (${freshInfo.label}) ${streakNote} — his velocity and command will crater if he pitches today. Keep him off the mound until he recovers.`
        : tier === 'SOLID'
          ? `${p.name} (${p.role}) is ${freshInfo.label.toLowerCase()} at ${stam}% stamina ${streakNote}. Give him a full off-day in the bullpen before velocity and control slip.`
          : `${p.name} (${p.role}) looks worn down (${stam}% · ${freshInfo.label}) out of the bullpen. Giving him a day off should help restore his arm.`;
    candidates.push({
      topicKey: 'pitcher_overworked',
      category: 'task',
      urgency: isGassed ? 'urgent' : 'suggestion',
      headline: isGassed
        ? `Bullpen Gassed: Rest ${p.name} (${p.role}, ${stam}%)`
        : `Bullpen Workload Alert: ${p.name} (${p.role}, ${stam}%)`,
      body,
      playerId: p.id,
      playerName: p.name,
      actionTarget: 'roster',
      priority: isGassed ? 92 : 79,
    });
  }

  // 3b. Struggling rotation starter or bullpen arm -> Task
  const minSpOuts = tier === 'ELITE' ? 18 : tier === 'SOLID' ? 24 : 33;
  const minRpOuts = tier === 'ELITE' ? 12 : tier === 'SOLID' ? 15 : 21;
  const spEraCut = tier === 'ELITE' ? 4.75 : tier === 'SOLID' ? 5.15 : 5.65;
  const rpEraCut = tier === 'ELITE' ? 4.95 : tier === 'SOLID' ? 5.35 : 5.85;

  const strugglingArm = allPitchers
    .map((p) => ({
      p,
      ps: computePitcherStats(p.pitching, {role: p.role}),
      isSp: p.role === 'SP',
    }))
    .filter((x) =>
      x.isSp
        ? x.ps.outs >= minSpOuts && (x.ps.era >= spEraCut || x.ps.whip >= 1.52)
        : x.ps.outs >= minRpOuts && (x.ps.era >= rpEraCut || x.ps.whip >= 1.55),
    )
    .sort((a, b) => b.ps.era - a.ps.era)[0];

  if (
    strugglingArm &&
    !hasRecentTopicMatch(existing, curDayIdx, 'PITCHING_COACH', 'pitcher_struggle_swap', strugglingArm.p.id)
  ) {
    const p = strugglingArm.p;
    const eraStr = formatERA(strugglingArm.ps.era, strugglingArm.ps.outs);
    const whipStr = formatRate2(strugglingArm.ps.whip);
    const body =
      tier === 'ELITE'
        ? `${p.name} (${p.role}) is sitting at a ${eraStr} ERA and ${whipStr} WHIP (${strugglingArm.ps.bb} BB / ${strugglingArm.ps.hr} HR allowed). Consider a ${strugglingArm.isSp ? 'rotation swap' : 'bullpen shuffle'} on the Roster screen.`
        : tier === 'SOLID'
          ? `${p.name} has struggled on the mound (${eraStr} ERA, ${whipStr} WHIP) and is missing spots over the middle. Adjusting his ${strugglingArm.isSp ? 'rotation slot' : 'bullpen role'} could stop the bleeding.`
          : `${p.name} has been getting hit hard on the mound lately. It may be time to rethink his spot in the pitching staff.`;
    candidates.push({
      topicKey: 'pitcher_struggle_swap',
      category: 'task',
      urgency: strugglingArm.ps.era >= spEraCut + 1.1 ? 'urgent' : 'suggestion',
      headline: `${strugglingArm.isSp ? 'Rotation' : 'Bullpen'} Concern: ${p.name}`,
      body,
      playerId: p.id,
      playerName: p.name,
      actionTarget: 'roster',
      priority: 83,
    });
  }

  // 3c. Promising Minor League pitcher ready for Pro call-up -> Task
  const minMilbOuts = tier === 'ELITE' ? 15 : tier === 'SOLID' ? 21 : 30;
  const milbHotArm = (team.minorRoster ?? [])
    .filter((p) => isPitcherPlayerSafe(p) && !isPlayerInjured(p))
    .map((p) => ({
      p,
      mps: computePitcherStats(p.minorStats?.pitching, {role: p.role}),
    }))
    .filter(
      (x) =>
        (x.mps.outs >= minMilbOuts && x.mps.era <= (tier === 'ELITE' ? 3.45 : 3.15)) ||
        (x.p.overall >= (tier === 'ELITE' ? 62 : 65) && x.p.potential >= 80),
    )
    .sort((a, b) => a.mps.era - b.mps.era || b.p.potential - a.p.potential)[0];

  if (
    milbHotArm &&
    !hasRecentTopicMatch(existing, curDayIdx, 'PITCHING_COACH', 'minors_pitcher_callup', milbHotArm.p.id)
  ) {
    const mp = milbHotArm.p;
    const hasStats = milbHotArm.mps.outs >= 12;
    const statChunk = hasStats
      ? ` (${formatERA(milbHotArm.mps.era, milbHotArm.mps.outs)} ERA, ${milbHotArm.mps.so} SO in MiLB)`
      : ` (${mp.overall} OVR / ${mp.potential} POT)`;
    const body =
      tier === 'ELITE'
        ? `Minor League ${mp.role} ${mp.name} is commanding the zone${statChunk}${strugglingArm ? ` while ${strugglingArm.p.name} searches for consistency` : ''}. Consider calling him up from Minors for a Pro look.`
        : tier === 'SOLID'
          ? `${mp.name} (${mp.role}) has looked sharp in the Minors${statChunk}. He's a strong call-up candidate if you want fresh pitching depth.`
          : `Young arm ${mp.name} has been throwing strikes in the Minors lately. Keep him in mind if we need help on the pitching staff.`;
    candidates.push({
      topicKey: 'minors_pitcher_callup',
      category: 'task',
      urgency: 'suggestion',
      headline: `Minors Arm Ready: ${mp.name} (${mp.role})`,
      body,
      playerId: mp.id,
      playerName: mp.name,
      actionTarget: 'minors',
      priority: strugglingArm ? 80 : 72,
    });
  }

  // 3d. Dominant mound form -> Inbox Memo
  const hotArm = allPitchers
    .map((p) => ({
      p,
      ps: computePitcherStats(p.pitching, {role: p.role}),
    }))
    .filter((x) => x.ps.outs >= (x.p.role === 'SP' ? 24 : 15) && x.ps.era <= 3.1)
    .sort((a, b) => a.ps.era - b.ps.era)[0];

  if (
    hotArm &&
    !hasRecentTopicMatch(existing, curDayIdx, 'PITCHING_COACH', 'pitcher_hot_memo', hotArm.p.id)
  ) {
    const p = hotArm.p;
    const body =
      tier === 'DEVELOPING'
        ? `${p.name} has been throwing the ball really well for us lately and giving the defense clean innings.`
        : `${p.name} (${p.role}) is dealing with a ${formatERA(hotArm.ps.era, hotArm.ps.outs)} ERA, ${formatRate2(hotArm.ps.whip)} WHIP, and ${hotArm.ps.so} SO. His sequencing and strike-zone command are anchoring the entire pitching staff.`;
    candidates.push({
      topicKey: 'pitcher_hot_memo',
      category: 'inbox',
      urgency: 'memo',
      headline: `Mound Report: ${p.name} Dealing`,
      body,
      playerId: p.id,
      playerName: p.name,
      actionTarget: 'roster',
      priority: 46,
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates[0] ?? null;
}

// ============================================================================
// 4. HEAD MEDICAL TRAINER INSIGHTS (Fatigue, Injury Risk, Proactive Rest, IL)
// ============================================================================

function evaluateMedicalTrainerInsight(
  state: SeasonState,
  team: Team,
  coach: StaffMember,
  existing: StaffInsight[],
): InsightCandidate | null {
  const tier = getGradePrecisionTier(coach.grade);
  const curDayIdx = state.currentDayIndex;
  const candidates: InsightCandidate[] = [];

  // 4a. Active injured Pro player needing roster replacement / IL attention -> Urgent Task
  const injuredActive = team.roster
    .filter((p) => isPlayerInjured(p) && (p.lineupSlot !== null || p.rotationSlot !== null))
    .sort((a, b) => b.overall - a.overall)[0];
  const anyInjuredPro =
    injuredActive ??
    team.roster
      .filter((p) => isPlayerInjured(p))
      .sort((a, b) => (b.injury?.daysRemaining ?? 0) - (a.injury?.daysRemaining ?? 0))[0];

  if (
    anyInjuredPro &&
    anyInjuredPro.injury &&
    !hasRecentTopicMatch(existing, curDayIdx, 'MEDICAL_TRAINER', 'medical_il_update', anyInjuredPro.id)
  ) {
    const inj = anyInjuredPro.injury;
    const needsSwap = Boolean(
      anyInjuredPro.lineupSlot !== null || anyInjuredPro.rotationSlot !== null,
    );
    const body = needsSwap
      ? `${anyInjuredPro.name} (${anyInjuredPro.position}) is sidelined ${inj.daysRemaining}d with ${inj.type} while still slotted in your active lineup/rotation. Move a healthy replacement in on Roster immediately.`
      : `${anyInjuredPro.name} (${anyInjuredPro.position}) has ${inj.daysRemaining}d left recovering from ${inj.type}. Rehab is progressing steadily — check Roster depth to keep his backup fresh.`;
    candidates.push({
      topicKey: 'medical_il_update',
      category: needsSwap ? 'task' : 'inbox',
      urgency: needsSwap ? 'urgent' : 'memo',
      headline: needsSwap
        ? `IL Action Required: ${anyInjuredPro.name}`
        : `Rehab Update: ${anyInjuredPro.name} (${inj.daysRemaining}d Left)`,
      body,
      playerId: anyInjuredPro.id,
      playerName: anyInjuredPro.name,
      actionTarget: 'roster',
      priority: needsSwap ? 98 : 54,
    });
  }

  // 4b. Rising fatigue / elevated injury risk on key active hitter -> Task
  const fatigueCut = tier === 'ELITE' ? 76 : tier === 'SOLID' ? 68 : 60;
  const tiredHitter = team.roster
    .filter(
      (p) =>
        !isPitcherPlayerSafe(p) &&
        !isPlayerInjured(p) &&
        p.lineupSlot !== null &&
        ((typeof p.stamina === 'number' && p.stamina <= fatigueCut) ||
          (typeof p.fatiguedUntilDay === 'number' && p.fatiguedUntilDay >= curDayIdx)),
    )
    .sort((a, b) => (a.stamina ?? 100) - (b.stamina ?? 100))[0];

  if (
    tiredHitter &&
    !hasRecentTopicMatch(existing, curDayIdx, 'MEDICAL_TRAINER', 'medical_fatigue_rest', tiredHitter.id)
  ) {
    const stam = Math.round(tiredHitter.stamina ?? 70);
    const body =
      tier === 'ELITE'
        ? `${tiredHitter.name} (${tiredHitter.position}) has dipped to ${stam}% stamina across ${tiredHitter.batting.g} games — soft-tissue injury risk is climbing. Swap him to the bench for a proactive rest day before it turns into an IL stint.`
        : tier === 'SOLID'
          ? `${tiredHitter.name}'s legs are wearing down (${stam}% stamina). Giving him a day off on the bench soon will lower strain risk and restore energy.`
          : `${tiredHitter.name} looks noticeably fatigued after recent games. Consider giving him a rest day on the Roster screen.`;
    candidates.push({
      topicKey: 'medical_fatigue_rest',
      category: 'task',
      urgency: stam <= 64 ? 'urgent' : 'suggestion',
      headline: `Fatigue Warning: Rest ${tiredHitter.name} (${stam}%)`,
      body,
      playerId: tiredHitter.id,
      playerName: tiredHitter.name,
      actionTarget: 'roster',
      priority: stam <= 64 ? 92 : 84,
    });
  }

  // 4b-ii. Gassed / consecutive-day Relief Pitcher arm injury risk (STRICTLY RP/CL — NEVER SP!)
  const {bullpen: medicalBullpen} = partitionPitchingStaff(team.roster);
  const gassedReliever = medicalBullpen
    .filter((p) => !isPlayerInjured(p) && isStrictReliever(p))
    .map((p) => ({
      p,
      stam: getRelieverStamina(p),
      consec: p.consecutiveDaysPitched ?? 0,
      recent3d: p.recentPitches3d ?? p.lastOutingPitches ?? 0,
    }))
    .filter(
      (x) =>
        x.stam < 40 ||
        x.consec >= 3 ||
        (tier === 'ELITE' && x.stam < 52 && x.consec >= 2),
    )
    .sort((a, b) => a.stam - b.stam || b.consec - a.consec)[0];

  if (
    gassedReliever &&
    !hasRecentTopicMatch(
      existing,
      curDayIdx,
      'MEDICAL_TRAINER',
      'medical_bullpen_overuse',
      gassedReliever.p.id,
    )
  ) {
    const p = gassedReliever.p;
    const stam = gassedReliever.stam;
    const consec = gassedReliever.consec;
    const statusLabel = getRelieverFreshnessStatus(stam).label;
    const body =
      tier === 'ELITE'
        ? `Reliever ${p.name} (${p.role}) is ${statusLabel} at ${stam}% stamina${consec >= 2 ? ` (${consec} straight days pitched)` : ''} — forearm and shoulder strain risk is 3x–4x elevated. Shut him down for an off-day.`
        : tier === 'SOLID'
          ? `${p.name} (${p.role}) is running on fumes (${stam}% · ${statusLabel}) in the bullpen. Pitching him again carries high arm-injury risk — give him a recovery day.`
          : `${p.name} (${p.role}) has thrown a heavy bullpen load (${stam}%) and is at higher injury risk. Try to rest his arm today.`;
    candidates.push({
      topicKey: 'medical_bullpen_overuse',
      category: 'task',
      urgency: stam < 40 || consec >= 3 ? 'urgent' : 'suggestion',
      headline: `Bullpen Injury Risk: ${p.name} (${p.role}, ${stam}%)`,
      body,
      playerId: p.id,
      playerName: p.name,
      actionTarget: 'roster',
      priority: stam < 40 || consec >= 3 ? 94 : 83,
    });
  }

  // 4c. Heavy workload wear-and-tear watch on veteran everyday position players (NEVER SPs!) -> Task
  const vetWorkloadHitter = team.roster
    .filter(
      (p) =>
        !isPitcherPlayerSafe(p) &&
        !isPlayerInjured(p) &&
        p.lineupSlot !== null &&
        p.age >= 32 &&
        p.batting.g >= (tier === 'ELITE' ? 16 : 24) &&
        (p.stamina ?? 100) < 86,
    )
    .sort((a, b) => (a.stamina ?? 100) - (b.stamina ?? 100))[0];

  if (
    vetWorkloadHitter &&
    !hasRecentTopicMatch(existing, curDayIdx, 'MEDICAL_TRAINER', 'medical_workload_watch', vetWorkloadHitter.id)
  ) {
    const stam = Math.round(vetWorkloadHitter.stamina ?? 80);
    const body =
      tier === 'DEVELOPING'
        ? `Veteran ${vetWorkloadHitter.name} has logged heavy games lately. Keep an eye on his workload so he stays fresh.`
        : `At age ${vetWorkloadHitter.age}, ${vetWorkloadHitter.name} has played ${vetWorkloadHitter.batting.g} games (${stam}% stamina). Scheduling an occasional DH or bench breather will protect him against mid-season soft-tissue wear.`;
    candidates.push({
      topicKey: 'medical_workload_watch',
      category: 'task',
      urgency: 'suggestion',
      headline: `Veteran Workload Watch: ${vetWorkloadHitter.name}`,
      body,
      playerId: vetWorkloadHitter.id,
      playerName: vetWorkloadHitter.name,
      actionTarget: 'roster',
      priority: 68,
    });
  }

  // 4d. Clean Bill of Health / Conditioning Check-In -> Inbox Memo
  const gamesPlayed = team.wins + team.losses;
  const injuredProCount = team.roster.filter((p) => isPlayerInjured(p)).length;
  if (
    gamesPlayed >= 8 &&
    injuredProCount === 0 &&
    !hasRecentTopicMatch(existing, curDayIdx, 'MEDICAL_TRAINER', 'medical_health_memo')
  ) {
    const body =
      tier === 'DEVELOPING'
        ? `The training room is quiet right now with the Pro roster healthy. We'll keep monitoring daily recovery.`
        : `Clean bill of health across all ${team.roster.length} Pro players through ${gamesPlayed} games — zero active IL stints. Recovery work and conditioning routines are keeping injury risk low.`;
    candidates.push({
      topicKey: 'medical_health_memo',
      category: 'inbox',
      urgency: 'memo',
      headline: 'Training Room Report: Full Pro Roster Healthy',
      body,
      actionTarget: 'roster',
      priority: 32,
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates[0] ?? null;
}

// ============================================================================
// PUBLIC ENGINE ORCHESTRATOR & HYDRATION / STATE MUTATORS
// ============================================================================

export function hydrateStaffInsights(state: SeasonState): SeasonState {
  if (!Array.isArray(state.staffInsights)) {
    state.staffInsights = [];
  } else {
    const userTeam = state.teams?.[state.userTeamId];
    const spIds = new Set(
      (userTeam?.roster ?? [])
        .filter((p) => p.role === 'SP' || p.position === 'SP')
        .map((p) => p.id),
    );
    state.staffInsights = state.staffInsights
      .filter((x) => {
        if (!x || typeof x.id !== 'string' || typeof x.body !== 'string') {
          return false;
        }
        // Strip any legacy Starting Pitcher (SP) rest/workload warnings so only overworked RP/CL & real IL alerts appear
        if (x.topicKey === 'pitcher_overworked') {
          if (x.playerId && spIds.has(x.playerId)) return false;
          if (/\(SP\)|rotation turns/i.test(`${x.headline ?? ''} ${x.body ?? ''}`)) {
            return false;
          }
        }
        return true;
      })
      .map((x) => ({
        ...x,
        headline: sanitizeInsightText(x.headline ?? 'Staff Memo'),
        body: sanitizeInsightText(x.body ?? ''),
        read: Boolean(x.read),
        dismissed: Boolean(x.dismissed),
      }))
      .slice(0, MAX_STORED_INSIGHTS);
  }
  if (
    !state.staffInsightLastDayByRole ||
    typeof state.staffInsightLastDayByRole !== 'object'
  ) {
    state.staffInsightLastDayByRole = {};
  }
  if (!Array.isArray(state.acknowledgedScoutingAlertKeys)) {
    state.acknowledgedScoutingAlertKeys = [];
  }
  return state;
}

export function resetStaffInsightsForNewSeason(state: SeasonState): void {
  state.staffInsights = [];
  state.staffInsightLastDayByRole = {};
  state.acknowledgedScoutingAlertKeys = [];
}

/**
 * Evaluates filled coaching roles (Manager, Hitting Coach, Pitching Coach,
 * Head Medical Trainer) once per simulated regular-season day and appends at
 * most 1–2 concise insights/suggestions scaled by each coach's 0–100 grade.
 * Vacant or expired roles stay 100% silent.
 */
export function processDailyStaffInsights(
  state: SeasonState,
  dateStr: string,
): StaffInsight[] {
  if (state.phase !== 'REGULAR') return [];
  hydrateStaffInsights(state);

  const curDay = state.calendarDays[state.currentDayIndex];
  if (curDay?.isDraftDay || curDay?.isAllStarDay) return [];

  const userTeam = state.teams[state.userTeamId];
  if (!userTeam?.staff) return [];

  const existing = state.staffInsights!;
  const lastDayMap = state.staffInsightLastDayByRole!;
  const curDayIdx = state.currentDayIndex;
  const currentDayNum = curDayIdx + 1;

  const eligibleProposals: Array<{
    role: StaffRole;
    coach: StaffMember;
    cand: InsightCandidate;
  }> = [];

  for (const role of ACTIVE_COACH_ROLES) {
    const coach = getStaffByRole(userTeam.staff, role);
    // Strictly silent when Vacant or Expired!
    if (!isCoachFilledAndActive(coach)) continue;

    const lastDay = lastDayMap[role];
    if (typeof lastDay !== 'number') {
      const firstDueDay = getInitialRoleStartDay(role, coach.grade);
      if (currentDayNum < firstDueDay) continue;
    } else {
      const gap = getCoachInsightCadenceDays(
        coach.grade,
        `${state.year}|${coach.id}|${role}|${lastDay}`,
      );
      if (curDayIdx - lastDay < gap) continue;
    }

    let cand: InsightCandidate | null = null;
    if (role === 'MANAGER') {
      cand = evaluateManagerInsight(state, userTeam, coach, existing);
    } else if (role === 'HITTING_COACH') {
      cand = evaluateHittingCoachInsight(state, userTeam, coach, existing);
    } else if (role === 'PITCHING_COACH') {
      cand = evaluatePitchingCoachInsight(state, userTeam, coach, existing);
    } else if (role === 'MEDICAL_TRAINER') {
      cand = evaluateMedicalTrainerInsight(state, userTeam, coach, existing);
    }

    if (cand) {
      eligibleProposals.push({role, coach, cand});
    }
  }

  if (eligibleProposals.length === 0) return [];

  // Prioritize urgent/high-value suggestions, cap at MAX_INSIGHTS_PER_DAY (1 normal, up to 2 if urgent)
  eligibleProposals.sort((a, b) => b.cand.priority - a.cand.priority);
  const chosen: typeof eligibleProposals = [eligibleProposals[0]];
  if (
    eligibleProposals.length > 1 &&
    (eligibleProposals[0].cand.urgency === 'urgent' ||
      eligibleProposals[1].cand.urgency === 'urgent')
  ) {
    chosen.push(eligibleProposals[1]);
  }

  const created: StaffInsight[] = [];
  for (const pick of chosen.slice(0, MAX_INSIGHTS_PER_DAY)) {
    const record = buildInsightRecord(state, pick.coach, dateStr, pick.cand);
    created.push(record);
    lastDayMap[pick.role] = curDayIdx;
  }

  if (created.length > 0) {
    state.staffInsights = pruneInsights([...created, ...existing]);
  }

  return created;
}

export function markStaffInsightRead(
  state: SeasonState,
  insightId: string,
): boolean {
  hydrateStaffInsights(state);
  const found = state.staffInsights!.find((i) => i.id === insightId);
  if (!found) return false;
  found.read = true;
  return true;
}

export function dismissStaffInsight(
  state: SeasonState,
  insightId: string,
): boolean {
  hydrateStaffInsights(state);
  const found = state.staffInsights!.find((i) => i.id === insightId);
  if (!found) return false;
  found.read = true;
  found.dismissed = true;
  return true;
}

export function markAllInboxStaffInsightsRead(state: SeasonState): void {
  hydrateStaffInsights(state);
  for (const ins of state.staffInsights!) {
    if (ins.category === 'inbox' && !ins.dismissed) {
      ins.read = true;
    }
  }
}

export function getStaffInsightCounts(state: SeasonState | null | undefined): {
  unreadInboxMemos: number;
  activeInboxMemos: number;
  activeCoachTasks: number;
  urgentCoachTasks: number;
} {
  const list = state?.staffInsights;
  if (!Array.isArray(list) || list.length === 0) {
    return {
      unreadInboxMemos: 0,
      activeInboxMemos: 0,
      activeCoachTasks: 0,
      urgentCoachTasks: 0,
    };
  }
  let unreadInboxMemos = 0;
  let activeInboxMemos = 0;
  let activeCoachTasks = 0;
  let urgentCoachTasks = 0;
  for (const ins of list) {
    if (ins.dismissed) continue;
    if (ins.category === 'inbox') {
      activeInboxMemos++;
      if (!ins.read) unreadInboxMemos++;
    } else if (ins.category === 'task') {
      activeCoachTasks++;
      if (ins.urgency === 'urgent') urgentCoachTasks++;
    }
  }
  return {
    unreadInboxMemos,
    activeInboxMemos,
    activeCoachTasks,
    urgentCoachTasks,
  };
}

export function formatStaffInsightRolePill(insight: StaffInsight): string {
  const meta = STAFF_ROLE_META[insight.role];
  const letter = getStaffLetterGrade(insight.coachGrade);
  const roleUpper = (meta?.title ?? insight.role).toUpperCase();
  return `${roleUpper} · ${letter} (${insight.coachGrade})`;
}

export function getActionLabelForTarget(
  target?: StaffInsightActionTarget,
): string {
  switch (target) {
    case 'field':
      return 'Go to Field →';
    case 'minors':
      return 'Go to Minors →';
    case 'staff':
      return 'Open Staff →';
    case 'draft':
      return 'Open Draft →';
    case 'roster':
    default:
      return 'Go to Roster →';
  }
}
