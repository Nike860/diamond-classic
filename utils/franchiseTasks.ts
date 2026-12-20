import type {
  DilemmaEvent,
  Player,
  SeasonState,
  StaffInsight,
  StaffMember,
} from '../baseballTypes';
import {
  getActionLabelForTarget,
} from '../staffInsightsEngine';
import {
  DEFAULT_OWNER_MANDATE,
  DRAFT_PROSPECTS_RELEASE_DAY_INDEX,
  MAX_FACILITY_LEVEL,
  MIN_PRO_HITTERS,
  MIN_PRO_PITCHERS,
  STADIUM_FACILITIES,
  TRADE_DEADLINE_DAY,
} from '../constants';
import {computeTeamDefenseProfile} from '../defenseEngine';
import {
  formatAttendance,
  formatCreditsM,
  getCapacityForSeatingLevel,
  getFacilityUpgradeCostM,
  getTeamPayroll,
} from '../franchiseEngine';
import {getPerceptionTier} from '../gmCareerEngine';
import {getUserLineupInjuryLockout} from '../lineupInjuryGuard';
import {
  getStaffLetterGrade,
  getStaffTrainingSpec,
  getTeamStaffList,
  isPlayerInjured,
  STAFF_ROLE_META,
} from '../staffEngine';
import {getDailyTasksView} from '../trainingPointsEngine';
import {getTradeDeadlineStatus} from '../tradeEngine';
import {
  getSafeFanSentiment,
  getSafePlayerMorale,
  getSafeStaffFanSentiment,
  isFanFavoritePlayer,
  isPublicEnemyPlayer,
} from './fanSentiment';
import {evaluateProRosterLegality} from './rosterLegality';

export type FranchiseTaskStakeholder =
  | 'OWNER'
  | 'PLAYER'
  | 'TEAM'
  | 'COACH'
  | 'FAN';

export type FranchiseTaskPriority = 'URGENT' | 'ACTION' | 'GOAL' | 'COMPLETE';

export type FranchiseTaskActionKind =
  | 'OPEN_ROSTER'
  | 'OPEN_MINORS'
  | 'OPEN_FIELD'
  | 'OPEN_STAFF'
  | 'OPEN_TRADE'
  | 'OPEN_CONTRACTS'
  | 'OPEN_DRAFT'
  | 'OPEN_BALLPARK'
  | 'OPEN_FINANCES'
  | 'OPEN_GM_PROFILE'
  | 'OPEN_GM_OFFERS'
  | 'OPEN_POSTSEASON'
  | 'RESOLVE_DILEMMA'
  | 'OPEN_PLAYER_CARD';

export interface FranchiseTaskItem {
  id: string;
  stakeholder: FranchiseTaskStakeholder;
  priority: FranchiseTaskPriority;
  title: string;
  detail: string;
  statusText: string;
  progressPct?: number;
  actionLabel?: string;
  actionKind?: FranchiseTaskActionKind;
  playerRef?: Player;
  coachInsight?: StaffInsight;
}

export interface FranchiseTaskSummary {
  tasks: FranchiseTaskItem[];
  activeCount: number;
  urgentCount: number;
  countsByStakeholder: Record<FranchiseTaskStakeholder, number>;
}

const PRIORITY_RANK: Record<FranchiseTaskPriority, number> = {
  URGENT: 0,
  ACTION: 1,
  GOAL: 2,
  COMPLETE: 3,
};

const STAKEHOLDER_ORDER: Record<FranchiseTaskStakeholder, number> = {
  OWNER: 0,
  PLAYER: 1,
  TEAM: 2,
  COACH: 3,
  FAN: 4,
};

function stakeholderForDilemma(dilemma: DilemmaEvent): FranchiseTaskStakeholder {
  if (dilemma.speakerRole === 'OWNER' || dilemma.category === 'OWNER') {
    return 'OWNER';
  }
  if (
    dilemma.speakerRole === 'PLAYER' ||
    dilemma.speakerRole === 'CAPTAIN' ||
    dilemma.category === 'MEDICAL' ||
    Boolean(dilemma.subjectPlayerId)
  ) {
    return 'PLAYER';
  }
  if (dilemma.speakerRole === 'STAFF' || Boolean(dilemma.subjectStaffRole)) {
    return 'COACH';
  }
  if (dilemma.speakerRole === 'SPONSOR' || dilemma.category === 'MEDIA') {
    return 'FAN';
  }
  return 'TEAM';
}

function roundLabelForPostseason(round?: string): string {
  switch (round) {
    case 'WC':
      return 'Wild Card Series';
    case 'DS':
      return 'Division Series';
    case 'LCS':
      return 'League Championship Series';
    case 'CS':
      return 'Championship Series';
    default:
      return 'Postseason';
  }
}

/**
 * Derives live, prioritized front-office tasks, demands, and objectives directly
 * from `SeasonState` across all five stakeholders (OWNER, PLAYER, TEAM, COACH, FAN).
 */
export function computeFranchiseTasks(
  season: SeasonState | null | undefined,
): FranchiseTaskSummary {
  const emptyCounts: Record<FranchiseTaskStakeholder, number> = {
    OWNER: 0,
    PLAYER: 0,
    TEAM: 0,
    COACH: 0,
    FAN: 0,
  };
  if (!season) {
    return {
      tasks: [],
      activeCount: 0,
      urgentCount: 0,
      countsByStakeholder: emptyCounts,
    };
  }

  const userTeam = season.teams[season.userTeamId];
  if (!userTeam) {
    return {
      tasks: [],
      activeCount: 0,
      urgentCount: 0,
      countsByStakeholder: emptyCounts,
    };
  }

  const tasks: FranchiseTaskItem[] = [];
  const curDayIdx = season.currentDayIndex ?? 0;
  const currentDayNum = curDayIdx + 1;
  const ownerApproval = Math.round(season.pulse?.ownerApproval ?? 35);
  const fanApproval = Math.round(season.pulse?.fanApproval ?? 25);
  const payroll = getTeamPayroll(userTeam);
  const budget = userTeam.finances.salaryBudget;
  const cash = userTeam.finances.cashReserve;
  const gamesPlayed = userTeam.wins + userTeam.losses;
  const winPct = gamesPlayed > 0 ? userTeam.wins / gamesPlayed : 0.5;

  // ==========================================================================
  // 1. ACTIVE FRONT OFFICE DILEMMA & FOLLOW-UP CHAIN TRACKERS
  // ==========================================================================
  const activeDilemma = season.dilemmaState?.activeDilemma;
  if (activeDilemma) {
    tasks.push({
      id: `task_dilemma_${activeDilemma.id}`,
      stakeholder: stakeholderForDilemma(activeDilemma),
      priority: 'URGENT',
      title: activeDilemma.title,
      detail: activeDilemma.description,
      statusText: 'DECISION REQUIRED',
      actionLabel: 'Resolve Dilemma →',
      actionKind: 'RESOLVE_DILEMMA',
    });
  }

  const pendingFollowUps = season.dilemmaState?.pendingFollowUps ?? [];
  for (const fu of pendingFollowUps.slice(0, 3)) {
    const daysLeft = Math.max(1, fu.triggerDayIndex - curDayIdx);
    if (fu.type === 'PLAYING_TIME_PROMISE') {
      tasks.push({
        id: `task_fu_${fu.id}`,
        stakeholder: 'PLAYER',
        priority: 'ACTION',
        title: `Playing Time Promise: ${fu.playerName ?? 'Roster Player'}`,
        detail: `Honor your playing-time commitment before the follow-up review in ${daysLeft}d.`,
        statusText: `${daysLeft}d left`,
        actionLabel: 'Open Roster →',
        actionKind: 'OPEN_ROSTER',
      });
    } else if (fu.type === 'OWNER_DEADLINE_INJECTION') {
      tasks.push({
        id: `task_fu_${fu.id}`,
        stakeholder: 'OWNER',
        priority: 'ACTION',
        title: 'Owner Trade Upgrade Check-In',
        detail: `Ownership expects an impact roster addition before the follow-up check in ${daysLeft}d.`,
        statusText: `${daysLeft}d left`,
        actionLabel: 'Open Trade Machine →',
        actionKind: 'OPEN_TRADE',
      });
    } else if (fu.type === 'SPONSOR_WIN_STREAK') {
      const target = fu.targetValue ?? 4;
      const best = fu.maxStreakAchieved ?? 0;
      tasks.push({
        id: `task_fu_${fu.id}`,
        stakeholder: 'FAN',
        priority: best >= target ? 'COMPLETE' : 'GOAL',
        title: `Sponsor Bonus: ${target}-Game Win Streak`,
        detail: `Reach a ${target}-game winning streak within the next ${daysLeft}d to cash the sponsorship bonus.`,
        statusText: `${Math.min(best, target)}/${target} W · ${daysLeft}d left`,
        progressPct: Math.min(100, Math.round((best / Math.max(1, target)) * 100)),
      });
    } else if (fu.type === 'COACH_ON_NOTICE') {
      tasks.push({
        id: `task_fu_${fu.id}`,
        stakeholder: 'COACH',
        priority: 'ACTION',
        title: 'Coaching Staff On Notice',
        detail: `Staff performance review triggers in ${daysLeft}d — upgrade or replace underperforming coaches.`,
        statusText: `${daysLeft}d left`,
        actionLabel: 'Open Staff →',
        actionKind: 'OPEN_STAFF',
      });
    } else {
      tasks.push({
        id: `task_fu_${fu.id}`,
        stakeholder: 'PLAYER',
        priority: 'ACTION',
        title: `Active Follow-Up: ${fu.playerName ?? 'Clubhouse Commitment'}`,
        detail: `Pending front-office commitment resolves in ${daysLeft}d.`,
        statusText: `${daysLeft}d left`,
        actionLabel: 'Open Roster →',
        actionKind: 'OPEN_ROSTER',
      });
    }
  }

  // ==========================================================================
  // 2. OWNER TASKS / OBJECTIVES
  // ==========================================================================
  const hasPendingGmResolution = Boolean(
    season.phase === 'COMPLETED' &&
      ((season.gmProfile?.pendingOffseasonOffers?.length ?? 0) > 0 ||
        Boolean(season.gmProfile?.pendingCurrentClubExtension) ||
        Boolean(season.gmProfile?.pendingInterimOffer) ||
        Boolean(season.gmProfile?.lowPerceptionNoOffers) ||
        Boolean(season.gmProfile?.firedOrNotRenewed)),
  );
  const pendingGmOffers =
    season.phase === 'COMPLETED'
      ? (season.gmProfile?.pendingOffseasonOffers?.length ?? 0) +
        (season.gmProfile?.pendingCurrentClubExtension ? 1 : 0) +
        (season.gmProfile?.pendingInterimOffer ? 1 : 0)
      : 0;
  if (hasPendingGmResolution) {
    const isLowPercNoOffers = Boolean(season.gmProfile?.lowPerceptionNoOffers);
    tasks.push({
      id: 'task_owner_gm_offers',
      stakeholder: 'OWNER',
      priority: 'URGENT',
      title: isLowPercNoOffers
        ? '0 Rival GM Offers — Resolve Off-Season Status'
        : `Review ${pendingGmOffers} Off-Season GM Contract ${pendingGmOffers === 1 ? 'Offer' : 'Offers'}`,
      detail: isLowPercNoOffers
        ? 'League owners passed due to low GM Perception (< 25/100). Confirm your club status or review Interim options.'
        : (season.gmProfile?.contract.yearsRemaining ?? 1) === 0
          ? 'Your GM contract is complete — accept a club offer or re-sign to enter the Off-Season.'
          : 'Rival owners have submitted GM offers; decide whether to honor your current contract or switch clubs.',
      statusText: isLowPercNoOffers ? '0 Rival Offers' : `${pendingGmOffers} Active`,
      actionLabel: isLowPercNoOffers ? 'Resolve GM Status →' : 'Review GM Offers →',
      actionKind: 'OPEN_GM_OFFERS',
    });
  }

  const overBudgetM = Math.round((payroll - budget) * 10) / 10;
  if (overBudgetM > 0.2 || cash < 3) {
    tasks.push({
      id: 'task_owner_budget',
      stakeholder: 'OWNER',
      priority: 'ACTION',
      title:
        overBudgetM > 0.2
          ? `Payroll Over Budget (+${formatCreditsM(overBudgetM)})`
          : `Low Operating Cash Reserve (${formatCreditsM(cash)})`,
      detail:
        overBudgetM > 0.2
          ? `Club payroll (${payroll.toFixed(1)}M CR) exceeds ownership's ${budget}M CR target — trim salary or boost gate yield.`
          : `Liquid reserve is thin (${formatCreditsM(cash)}). Tune ballpark ticket prices or avoid heavy buyouts.`,
      statusText: `${payroll.toFixed(1)}/${budget}M CR`,
      actionLabel: 'Open Finances →',
      actionKind: 'OPEN_FINANCES',
    });
  }

  const gmPerception = Math.round(season.gmProfile?.perception ?? 8);
  const gmTier = getPerceptionTier(gmPerception);
  const mandate = season.pulse?.ownerMandate || DEFAULT_OWNER_MANDATE;
  const targetOwnerPatience = ownerApproval < 50 ? 50 : ownerApproval < 75 ? 75 : 90;
  const ownerStatus: FranchiseTaskPriority =
    ownerApproval < 40
      ? 'ACTION'
      : ownerApproval >= 75 && overBudgetM <= 0.2
        ? 'COMPLETE'
        : 'GOAL';

  tasks.push({
    id: 'task_owner_mandate',
    stakeholder: 'OWNER',
    priority: ownerStatus,
    title: `Owner Mandate: ${mandate}`,
    detail: `Owner Patience ${ownerApproval}% · Record ${userTeam.wins}–${userTeam.losses} · GM Perception ${gmPerception}/100 (${gmTier}).`,
    statusText:
      ownerStatus === 'COMPLETE'
        ? `${ownerApproval}% · On Track`
        : `${ownerApproval}% → ${targetOwnerPatience}%`,
    progressPct: Math.min(100, ownerApproval),
    actionLabel: 'GM Profile →',
    actionKind: 'OPEN_GM_PROFILE',
  });

  // ==========================================================================
  // 3. PLAYER TASKS / DEMANDS
  // ==========================================================================
  if (season.phase === 'OFFSEASON') {
    const expProCount = userTeam.roster.filter(
      (p) => (p.contract?.yearsRemaining ?? 1) <= 0,
    ).length;
    const expMinorsCount = (userTeam.minorRoster ?? []).filter(
      (p) => (p.contract?.yearsRemaining ?? 1) <= 0,
    ).length;
    const expTotal = expProCount + expMinorsCount;
    if (expTotal > 0) {
      tasks.push({
        id: 'task_player_offseason_expiring',
        stakeholder: 'PLAYER',
        priority: 'URGENT',
        title: `Expiring Contracts: ${expTotal} ${expTotal === 1 ? 'Player' : 'Players'} Set for Free Agency`,
        detail: `${expProCount} Pro · ${expMinorsCount} Minors at 0 yrs remaining — negotiate extensions before Week 8 ends or they hit Free Agency on Opening Day.`,
        statusText: `Wk ${season.offseasonWeek ?? 1}/8`,
        actionLabel: 'Open Roster →',
        actionKind: 'OPEN_ROSTER',
      });
    }
  }

  const injuryLockout = getUserLineupInjuryLockout(season);
  if (
    injuryLockout.hasInjuryLockout &&
    season.phase !== 'COMPLETED' &&
    season.phase !== 'OFFSEASON'
  ) {
    const ilCount =
      injuryLockout.injuredStarters.length +
      (injuryLockout.injuredStartingPitcher ? 1 : 0);
    tasks.push({
      id: 'task_player_injury_lockout',
      stakeholder: 'PLAYER',
      priority: 'URGENT',
      title: `Replace ${ilCount} Injured ${ilCount === 1 ? 'Starter' : 'Starters'} on IL`,
      detail: `${injuryLockout.summaryNames} — swap in healthy bench/rotation replacements before Play Game or Sim.`,
      statusText: `${ilCount} IL LOCKOUT`,
      actionLabel: 'Open Roster →',
      actionKind: 'OPEN_ROSTER',
    });
  }

  const lowMoralePlayers = userTeam.roster
    .filter((p) => getSafePlayerMorale(p) < 40)
    .sort((a, b) => getSafePlayerMorale(a) - getSafePlayerMorale(b));
  if (lowMoralePlayers.length > 0) {
    const topNames = lowMoralePlayers
      .slice(0, 2)
      .map((p) => `${p.name} (${getSafePlayerMorale(p)}%)`)
      .join(', ');
    const more =
      lowMoralePlayers.length > 2 ? ` +${lowMoralePlayers.length - 2} more` : '';
    tasks.push({
      id: 'task_player_low_morale',
      stakeholder: 'PLAYER',
      priority: 'ACTION',
      title: `Low-Morale ${lowMoralePlayers.length === 1 ? 'Player' : 'Players'} Need Attention`,
      detail: `${topNames}${more} — consider lineup role adjustments, extensions, or trade options.`,
      statusText: `${lowMoralePlayers.length} Under 40%`,
      actionLabel: 'Open Roster →',
      actionKind: 'OPEN_ROSTER',
      playerRef: lowMoralePlayers[0],
    });
  }

  const expiringStars = userTeam.roster
    .filter(
      (p) =>
        (p.contract?.yearsRemaining ?? 2) <= 1 &&
        p.overall >= 72 &&
        (p.contract?.negotiationCooldownUntilDay ?? -1) <= curDayIdx,
    )
    .sort((a, b) => b.overall - a.overall);
  if (expiringStars.length > 0) {
    const names = expiringStars
      .slice(0, 2)
      .map((p) => `${p.name} (${p.position}, ${p.overall} OVR)`)
      .join(', ');
    const more =
      expiringStars.length > 2 ? ` +${expiringStars.length - 2} more` : '';
    tasks.push({
      id: 'task_player_contract_year',
      stakeholder: 'PLAYER',
      priority: currentDayNum >= 80 ? 'ACTION' : 'GOAL',
      title: `${expiringStars.length} Contract-Year Core ${expiringStars.length === 1 ? 'Player' : 'Players'}`,
      detail: `${names}${more} — negotiate extensions or explore value before free agency.`,
      statusText: `${expiringStars.length} Expiring`,
      actionLabel: 'Contracts & FA →',
      actionKind: 'OPEN_CONTRACTS',
    });
  }

  // ==========================================================================
  // 4. TEAM TASKS / SEASONAL MILESTONES & LINEUP CHECKS
  // ==========================================================================
  const rosterLegality = evaluateProRosterLegality(userTeam);
  if (
    !rosterLegality.isLegal &&
    season.phase !== 'COMPLETED' &&
    season.phase !== 'OFFSEASON'
  ) {
    tasks.push({
      id: 'task_team_roster_legality',
      stakeholder: 'TEAM',
      priority: 'URGENT',
      title: `Pro Roster Below Minimum (${rosterLegality.hitters}H / ${rosterLegality.pitchers}P)`,
      detail: `${rosterLegality.blockingMessage}. At least ${MIN_PRO_HITTERS} Hitters and ${MIN_PRO_PITCHERS} Pitchers are required on the Pro roster before Play Game or Sim.`,
      statusText: `MIN ${MIN_PRO_HITTERS}H / ${MIN_PRO_PITCHERS}P`,
      actionLabel: 'Open Roster →',
      actionKind: 'OPEN_ROSTER',
    });
  }

  if (season.draft?.status === 'ACTIVE') {
    tasks.push({
      id: 'task_team_draft_live',
      stakeholder: 'TEAM',
      priority: 'URGENT',
      title: `${season.year} Amateur Draft Is LIVE`,
      detail: `Enter the Draft Room to make your 4-round selections and build your Minor League pipeline.`,
      statusText: 'DRAFT LIVE',
      actionLabel: 'Open Draft →',
      actionKind: 'OPEN_DRAFT',
    });
  } else if (
    season.phase === 'REGULAR' &&
    season.draft?.prospectsPopulated &&
    season.draft.status === 'UPCOMING'
  ) {
    const prospects = season.draft.prospects ?? [];
    const scoutedCount = prospects.filter(
      (p) =>
        p.scoutingStatus === 'scouted' || p.scoutingStatus === 'interviewed',
    ).length;
    const queuedCount = (season.draft.scoutingQueue ?? []).length;
    const daysToDraft = Math.max(0, season.draftDayIndex - curDayIdx);
    const untouched = scoutedCount === 0 && queuedCount === 0;
    tasks.push({
      id: 'task_team_scouting_open',
      stakeholder: 'TEAM',
      priority: untouched ? 'ACTION' : 'GOAL',
      title: untouched
        ? 'Queue Amateur Draft Scouting Reports'
        : 'Draft Scouting Board Active',
      detail: untouched
        ? `Day 40–109 scouting window is open with ${daysToDraft}d until the Day 110 Draft. Queue prospects now!`
        : `${scoutedCount} scouted · ${queuedCount} in queue · ${daysToDraft}d until the Day 110 Amateur Draft.`,
      statusText: `${scoutedCount} Scouted · ${daysToDraft}d`,
      progressPct: Math.min(100, Math.round((scoutedCount / 15) * 100)),
      actionLabel: 'Open Draft →',
      actionKind: 'OPEN_DRAFT',
    });
  }

  const tradeDeadline = getTradeDeadlineStatus(season);
  if (
    season.phase === 'REGULAR' &&
    tradeDeadline.isOpen &&
    tradeDeadline.daysRemaining <= 14
  ) {
    tasks.push({
      id: 'task_team_trade_deadline',
      stakeholder: 'TEAM',
      priority: tradeDeadline.isFinalDay ? 'URGENT' : 'ACTION',
      title: tradeDeadline.isFinalDay
        ? `FINAL DAY: Day ${TRADE_DEADLINE_DAY} Trade Deadline`
        : `Trade Deadline in ${tradeDeadline.daysRemaining} ${tradeDeadline.daysRemaining === 1 ? 'Day' : 'Days'}`,
      detail: tradeDeadline.isFinalDay
        ? 'Rosters lock after tonight! Finalize any deals or incoming trade offers before Day 101.'
        : `Complete roster upgrades or prospect flips before trades lock after Day ${TRADE_DEADLINE_DAY}.`,
      statusText: tradeDeadline.isFinalDay
        ? 'LOCKS TONIGHT'
        : `Day ${currentDayNum}/${TRADE_DEADLINE_DAY}`,
      actionLabel: 'Open Trade Machine →',
      actionKind: 'OPEN_TRADE',
    });
  }

  if (season.phase === 'POSTSEASON' && season.postseason) {
    tasks.push({
      id: 'task_team_postseason',
      stakeholder: 'TEAM',
      priority: 'ACTION',
      title: `${roundLabelForPostseason(season.postseason.round)} Underway`,
      detail: season.postseason.userQualified
        ? 'Manage pitching rest and lineup matchups in your October series push.'
        : 'Follow the October bracket as PLB contenders battle for the Championship.',
      statusText: season.postseason.round,
      actionLabel: 'Open Postseason →',
      actionKind: 'OPEN_POSTSEASON',
    });
  }

  const defProfile = computeTeamDefenseProfile(userTeam);
  const oopCount = defProfile.penalizedSlots.length;
  if (
    oopCount > 0 &&
    season.phase !== 'COMPLETED' &&
    season.phase !== 'OFFSEASON'
  ) {
    tasks.push({
      id: 'task_team_defense_oop',
      stakeholder: 'TEAM',
      priority: 'ACTION',
      title: `${oopCount} Out-of-Position ${oopCount === 1 ? 'Fielder' : 'Fielders'} on Defense`,
      detail: `Team Effective DEF is ${defProfile.teamEffectiveDefense}. Realign your starting 9 on Field & Defense to eliminate glove penalties.`,
      statusText: `${oopCount} OOP · DEF ${defProfile.teamEffectiveDefense}`,
      actionLabel: 'Open Field →',
      actionKind: 'OPEN_FIELD',
    });
  } else if (
    season.phase === 'REGULAR' &&
    !season.draft?.prospectsPopulated
  ) {
    const releaseIdx =
      season.draft?.prospectsReleaseDayIndex ??
      DRAFT_PROSPECTS_RELEASE_DAY_INDEX;
    const daysToUnlock = Math.max(1, releaseIdx - curDayIdx);
    tasks.push({
      id: 'task_team_season_calendar',
      stakeholder: 'TEAM',
      priority: 'GOAL',
      title: 'Upcoming Calendar Milestone: Day 40 Scouting Unlock',
      detail: `Amateur draft prospects unlock in ${daysToUnlock}d (Day 40). Keep your lineup optimized (${userTeam.wins}–${userTeam.losses}) through the opening stretch.`,
      statusText: `In ${daysToUnlock}d`,
      progressPct: Math.min(100, Math.round((currentDayNum / 40) * 100)),
      actionLabel: 'Open Roster →',
      actionKind: 'OPEN_ROSTER',
    });
  }

  // ==========================================================================
  // 5. COACH / STAFF TASKS (Live Coaching Staff Actionable Recommendations + Hot-Seat/TP Upgrade)
  // ==========================================================================
  const activeCoachingTasks = (season.staffInsights ?? []).filter(
    (ins) => !ins.dismissed && ins.category === 'task',
  );
  for (const ins of activeCoachingTasks) {
    const resolvedPlayer = ins.playerId
      ? userTeam.roster.find((p) => p.id === ins.playerId) ??
        (userTeam.minorRoster ?? []).find((p) => p.id === ins.playerId)
      : undefined;
    const actionKind: FranchiseTaskActionKind =
      ins.actionTarget === 'field'
        ? 'OPEN_FIELD'
        : ins.actionTarget === 'minors'
          ? 'OPEN_MINORS'
          : ins.actionTarget === 'staff'
            ? 'OPEN_STAFF'
            : ins.actionTarget === 'draft'
              ? 'OPEN_DRAFT'
              : 'OPEN_ROSTER';
    tasks.push({
      id: `task_staff_insight_${ins.id}`,
      stakeholder: 'COACH',
      priority: ins.urgency === 'urgent' ? 'URGENT' : 'ACTION',
      title: ins.headline,
      detail: ins.body,
      statusText: `Day ${ins.day}`,
      actionLabel: getActionLabelForTarget(ins.actionTarget),
      actionKind,
      playerRef: resolvedPlayer,
      coachInsight: ins,
    });
  }

  const teamStaffList = getTeamStaffList(userTeam.staff);
  const hotSeatCoaches: StaffMember[] = teamStaffList.filter((s) => {
    if (s.vacant) return false;
    const fs = getSafeStaffFanSentiment(s);
    return fs < 30 || (s.role === 'MANAGER' && fs < 35);
  });
  if (hotSeatCoaches.length > 0) {
    const worst = [...hotSeatCoaches].sort(
      (a, b) => getSafeStaffFanSentiment(a) - getSafeStaffFanSentiment(b),
    )[0];
    const fs = getSafeStaffFanSentiment(worst);
    tasks.push({
      id: 'task_coach_hot_seat',
      stakeholder: 'COACH',
      priority: 'ACTION',
      title: `Hot Seat Alert: ${STAFF_ROLE_META[worst.role].title} ${worst.name}`,
      detail: `${fs}% Fan Sentiment (${fs < 30 ? 'Public Scapegoat' : 'Hot Seat'})${hotSeatCoaches.length > 1 ? ` · ${hotSeatCoaches.length} staff under fire` : ''}. Upgrade with Training Points or hire a fresh voice.`,
      statusText: `${fs}% Fan Sent.`,
      actionLabel: 'Open Staff →',
      actionKind: 'OPEN_STAFF',
    });
  }

  const tpBalance = getDailyTasksView(season).balance;
  const upgradeableStaff = teamStaffList
    .filter((s) => !s.vacant)
    .map((s) => ({member: s, spec: getStaffTrainingSpec(s)}))
    .filter(
      ({spec}) => spec.canUpgrade && spec.level < 5 && spec.nextLevel !== null,
    )
    .sort((a, b) => a.member.grade - b.member.grade);
  const affordableUpgradeStaff = upgradeableStaff.find(
    ({spec}) => tpBalance >= spec.costTP,
  );
  if (affordableUpgradeStaff) {
    const {member: lowest, spec} = affordableUpgradeStaff;
    const letter = getStaffLetterGrade(lowest.grade);
    tasks.push({
      id: 'task_coach_upgrade',
      stakeholder: 'COACH',
      priority: 'ACTION',
      title: `Upgrade ${STAFF_ROLE_META[lowest.role].shortTitle}: ${lowest.name}`,
      detail: `You have ${tpBalance} TP: upgrade ${lowest.name} (${letter}, Grade ${lowest.grade}) to Level ${spec.nextLevel} for ${spec.costTP} TP`,
      statusText: `Lv ${spec.level}→${spec.nextLevel} · ${spec.costTP} TP`,
      actionLabel: 'Open Staff →',
      actionKind: 'OPEN_STAFF',
    });
  } else if (upgradeableStaff.length > 0) {
    const {member: lowest, spec} = upgradeableStaff[0];
    if (lowest.grade < 60) {
      const letter = getStaffLetterGrade(lowest.grade);
      tasks.push({
        id: 'task_coach_upgrade',
        stakeholder: 'COACH',
        priority: 'GOAL',
        title: `Upgrade ${STAFF_ROLE_META[lowest.role].shortTitle}: ${lowest.name}`,
        detail: `You have ${tpBalance} TP: upgrade ${lowest.name} (${letter}, Grade ${lowest.grade}) to Level ${spec.nextLevel} for ${spec.costTP} TP`,
        statusText: `${tpBalance}/${spec.costTP} TP`,
        actionLabel: 'Open Staff →',
        actionKind: 'OPEN_STAFF',
      });
    }
  }

  // ==========================================================================
  // 6. FAN TASKS / SENTIMENT & BALLPARK OBJECTIVES
  // ==========================================================================
  const bp = userTeam.ballparkState;
  const affordableUpgrade = STADIUM_FACILITIES.map((spec) => {
    const lvl = bp?.facilities?.[spec.key] ?? 1;
    const cost = getFacilityUpgradeCostM(spec.key, lvl);
    return {spec, lvl, cost};
  }).find(
    (item) =>
      item.lvl < MAX_FACILITY_LEVEL &&
      item.cost !== null &&
      cash >= item.cost,
  );

  if (affordableUpgrade && affordableUpgrade.cost !== null) {
    const nextLvl = affordableUpgrade.lvl + 1;
    const seatDetail =
      affordableUpgrade.spec.key === 'seating'
        ? ` Expands park to ${formatAttendance(getCapacityForSeatingLevel(nextLvl))} seats!`
        : ` +${affordableUpgrade.spec.fanBoostOnUpgrade} Fan Confidence on upgrade.`;
    tasks.push({
      id: `task_fan_ballpark_${affordableUpgrade.spec.key}`,
      stakeholder: 'FAN',
      priority: 'ACTION',
      title: `Ball Park Upgrade Ready: ${affordableUpgrade.spec.shortLabel} Lv ${nextLvl}`,
      detail: `Club funds (${formatCreditsM(cash)}) cover the ${formatCreditsM(affordableUpgrade.cost)} build.${seatDetail}`,
      statusText: formatCreditsM(affordableUpgrade.cost),
      actionLabel: 'Open Ball Park →',
      actionKind: 'OPEN_BALLPARK',
    });
  }

  const booedPlayers = userTeam.roster
    .filter((p) => isPublicEnemyPlayer(p) && !isPlayerInjured(p))
    .sort((a, b) => getSafeFanSentiment(a) - getSafeFanSentiment(b));
  if (booedPlayers.length > 0) {
    const names = booedPlayers
      .slice(0, 2)
      .map((p) => `${p.name} (${getSafeFanSentiment(p)}%)`)
      .join(', ');
    tasks.push({
      id: 'task_fan_booed_players',
      stakeholder: 'FAN',
      priority: 'ACTION',
      title: `Home Crowd Friction: ${booedPlayers.length} Booed ${booedPlayers.length === 1 ? 'Player' : 'Players'}`,
      detail: `${names} — under 30% Fan Sentiment hurts attendance. Spark a hot stretch or retool via trade.`,
      statusText: `${booedPlayers.length} <30% Fan`,
      actionLabel: tradeDeadline.isOpen ? 'Open Trade Machine →' : 'Open Roster →',
      actionKind: tradeDeadline.isOpen ? 'OPEN_TRADE' : 'OPEN_ROSTER',
    });
  }

  const belovedCount = userTeam.roster.filter((p) =>
    isFanFavoritePlayer(p),
  ).length;
  const fanTarget = fanApproval < 50 ? 50 : fanApproval < 75 ? 75 : 90;
  const fanPriority: FranchiseTaskPriority =
    fanApproval >= 85 ? 'COMPLETE' : fanApproval < 35 ? 'ACTION' : 'GOAL';

  tasks.push({
    id: 'task_fan_confidence_goal',
    stakeholder: 'FAN',
    priority: fanPriority,
    title:
      fanPriority === 'COMPLETE'
        ? 'Fanbase Electrified at Home'
        : `Grow Fan Confidence to ${fanTarget}%`,
    detail: `Currently ${fanApproval}% Fan Approval with ${belovedCount} Beloved Fan ${belovedCount === 1 ? 'Favorite' : 'Favorites'} on the PLB roster${gamesPlayed >= 10 && winPct >= 0.52 ? ' and winning momentum.' : '.'}`,
    statusText:
      fanPriority === 'COMPLETE'
        ? `${fanApproval}% · Thrilled`
        : `${fanApproval}% / ${fanTarget}%`,
    progressPct: Math.min(100, Math.round((fanApproval / fanTarget) * 100)),
    actionLabel: 'Open Ball Park →',
    actionKind: 'OPEN_BALLPARK',
  });

  // Sort strictly by urgency first, then stakeholder order
  tasks.sort(
    (a, b) =>
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
      STAKEHOLDER_ORDER[a.stakeholder] - STAKEHOLDER_ORDER[b.stakeholder],
  );

  const countsByStakeholder: Record<FranchiseTaskStakeholder, number> = {
    OWNER: 0,
    PLAYER: 0,
    TEAM: 0,
    COACH: 0,
    FAN: 0,
  };
  let activeCount = 0;
  let urgentCount = 0;
  for (const t of tasks) {
    if (t.priority !== 'COMPLETE') {
      activeCount++;
      countsByStakeholder[t.stakeholder]++;
    }
    if (t.priority === 'URGENT') {
      urgentCount++;
    }
  }

  return {
    tasks,
    activeCount,
    urgentCount,
    countsByStakeholder,
  };
}
