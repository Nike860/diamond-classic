import type {
  BoxScore,
  DilemmaDeltaPill,
  DraftPickAsset,
  ExpiringContractPlayerEntry,
  ExpiringContractsNotification,
  GameMomentCategory,
  IncomingTradeAssetSnapshot,
  IncomingTradeFairness,
  IncomingTradeImpactChip,
  IncomingTradeOffer,
  InjuryReturnNotification,
  InsiderInterview,
  InsiderInterviewAnswerRecord,
  InsiderInterviewPendingEffects,
  InsiderInterviewTone,
  InsiderInterviewTriggerTag,
  InterviewExchange,
  InterviewExchangeFocus,
  LeagueAwardWireMeta,
  LeagueWireItem,
  LeagueWireState,
  Player,
  PlayerPersonalityTrait,
  PowerRankingsEdition,
  PowerRankingTeamEntry,
  RivalryPlayoffMeeting,
  ScheduledGame,
  SeasonState,
  Team,
} from './baseballTypes';
import {
  ENABLE_CAREER_MILESTONE_STORIES,
  evaluateDailyMilestoneWatchCandidates,
  MILESTONE_WATCH_BADGE_LABEL,
} from './careerMilestoneEngine';
import {
  createEmptyRivalryLedger,
  ENABLE_RIVALRY_STORYLINES,
  evaluateRivalryStorylines,
  pairKey,
  RIVALRY_STORYLINE_BADGE_LABELS,
  type RivalryStorylineCategory,
} from './rivalryEngine';
import {
  TRADE_DEADLINE_DAY,
  TRADE_DEADLINE_DAY_INDEX,
} from './constants';
import {
  applyPulseDelta,
  clampNum,
  formatCreditsM,
  formatSalaryM,
  getPlayerCurrentSeasonSalaryM,
  round1,
} from './franchiseEngine';
import {applyGMPerceptionDelta} from './gmCareerEngine';
import {getUserLineupInjuryLockout} from './lineupInjuryGuard';
import {isPlayerInjured} from './staffEngine';
import {
  getStaffInsightCounts,
  markAllInboxStaffInsightsRead,
  markStaffInsightRead,
} from './staffInsightsEngine';
import {evaluateProRosterLegality} from './utils/rosterLegality';
import {
  getWeeklyDevReportCounts,
  markAllWeeklyDevReportsRead,
  markWeeklyDevReportRead,
} from './utils/weeklyDevReportEngine';
import {
  computeClubTradeProfile,
  evaluateDraftPickTradeValue,
  evaluatePlayerTradeValue,
  evaluateTradeProposal,
  executeAiToAiTrade,
  executeTradeProposal,
  getCurrentSeasonDayNumber,
  getTradableDraftPicksForTeam,
  isPlayerTradeLocked,
  isTradeWindowOpen,
  TRADE_DEADLINE_PASSED_MESSAGE,
  TradeExecutionResult,
} from './tradeEngine';
import {
  applyPlayerFanSentimentDelta,
  getFanSentimentTier,
  getSafeFanSentiment,
  getSafePlayerMorale,
  isFanFavoritePlayer,
  isPublicEnemyPlayer,
} from './utils/fanSentiment';
import {computeHitterStats} from './utils/hitterStats';
import {computePitcherStats} from './utils/pitcherStats';

const MAX_WIRE_ITEMS = 130;
const MAX_INCOMING_OFFERS = 18;
const MAX_INTERVIEWS = 24;
const MAX_POWER_RANKINGS_HISTORY = 28;
const DEADLINE_URGENCY_START_DAY_INDEX = 92; // Day 93..100 (final stretch before Day 100 Trade Deadline)

function randBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getActiveDateStr(state: SeasonState): string {
  return (
    state.calendarDays[state.currentDayIndex]?.dateStr ??
    state.calendarDays[state.calendarDays.length - 1]?.dateStr ??
    `${state.year}-04-01`
  );
}

function formatPct3(w: number, l: number): string {
  const g = w + l;
  if (g === 0) return '.000';
  const pct = w / g;
  if (pct >= 1) return '1.000';
  return pct.toFixed(3).replace(/^0/, '');
}

function isPitcherPlayer(p: Player): boolean {
  return p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
}

function sanitizeWireText(text: string): string {
  return text
    .replace(/\bMLB\b/g, 'PLB')
    .replace(/\bMajor League\b/g, 'Pro League')
    .replace(/\bMajor Leagues\b/g, 'Pro Leagues')
    .replace(/\bMajor\b/g, 'Pro');
}

// ============================================================================
// 1. INITIALIZATION, SAVE HYDRATION & NEW-SEASON RESET
// ============================================================================

export const SUPERSTAR_WIRE_INJURY_MIN_OVR = 88;
export const SUPERSTAR_WIRE_INJURY_MIN_DAYS = 45;
const SUPERSTAR_WIRE_INJURY_COOLDOWN_DAYS = 25;
const SUPERSTAR_WIRE_INJURY_MAX_PER_SEASON = 3;

export function isQualifyingSuperstarRivalInjuryItem(
  item: LeagueWireItem,
): boolean {
  if (item.kind !== 'RIVAL_INJURY') return false;
  const meta = item.injuryMeta;
  if (!meta) return false;
  return (
    meta.overall >= SUPERSTAR_WIRE_INJURY_MIN_OVR &&
    meta.days >= SUPERSTAR_WIRE_INJURY_MIN_DAYS
  );
}

export const RIVALRY_MOMENT_CATEGORIES = new Set<GameMomentCategory>([
  'DIVISION_SHOWDOWN',
  'REVENGE_GAME',
  'SERIES_SWEEP',
  'PLAYOFF_REMATCH',
]);

export function isHighSignalNewsWireItem(
  item: LeagueWireItem,
  userTeamId?: string,
): boolean {
  if (item.kind === 'GAME_MOMENT') {
    const cat = item.momentMeta?.category;
    if (cat && RIVALRY_MOMENT_CATEGORIES.has(cat)) {
      const involvesUser = userTeamId
        ? item.momentMeta?.teamId === userTeamId ||
          item.momentMeta?.secondaryTeamId === userTeamId ||
          Boolean(item.involvedTeamIds?.includes(userTeamId))
        : Boolean(item.rivalryInvolvesUser);
      return involvesUser || (item.rivalryHeat ?? 0) >= 60;
    }
    if (cat === 'MILESTONE_WATCH') {
      const involvesUser = userTeamId
        ? item.momentMeta?.teamId === userTeamId ||
          item.momentMeta?.secondaryTeamId === userTeamId ||
          Boolean(item.involvedTeamIds?.includes(userTeamId))
        : false;
      return involvesUser || item.id.startsWith('wire_mw_hi_');
    }
    return true;
  }
  if (
    item.kind === 'BLOCKBUSTER_TRADE' ||
    item.kind === 'CLUB_ALERT' ||
    item.kind === 'LEAGUE_AWARDS'
  ) {
    return true;
  }
  if (item.kind === 'RIVAL_INJURY') {
    return isQualifyingSuperstarRivalInjuryItem(item);
  }
  // Suppress 100% of routine AI call-ups, option/demotions, and routine lineup shuffles
  return false;
}

export function createInitialLeagueWireState(): LeagueWireState {
  return {
    items: [],
    incomingOffers: [],
    interviews: [],
    powerRankingsHistory: [],
    lastPowerRankingRanks: {},
    gamesSincePowerRankings: 0,
    gamesSinceTradeOffer: 0,
    nextTradeOfferGap: randBetween(12, 17),
    gamesSinceInterview: 0,
    nextInterviewGap: randBetween(14, 19),
    gamesSinceBlockbuster: 0,
    nextBlockbusterGap: randBetween(10, 15),
    activeUrgentOfferId: null,
    activeInterviewId: null,
    tradeDeadlineAnnouncedYear: null,
    lastGameMomentDayIndex: -4,
    nextGameMomentGap: randBetween(5, 8),
    lastGameMomentCategory: null,
    lastSuperstarInjuryDayIndex: -30,
    superstarInjuryCountThisSeason: 0,
    announcedMilestoneKeys: [],
    draftRecapAnnouncedYear: null,
    readInboxAlertIds: [],
    injuryReturnNotifications: [],
    expiringContractsNotifications: [],
  };
}

function hydrateRivalryLedgerOnLeagueWire(state: SeasonState): void {
  if (!ENABLE_RIVALRY_STORYLINES || !state.leagueWire) return;
  try {
    const lw = state.leagueWire;
    if (
      !lw.rivalry ||
      typeof lw.rivalry !== 'object' ||
      Array.isArray(lw.rivalry)
    ) {
      lw.rivalry = createEmptyRivalryLedger();
    } else {
      if (!Array.isArray(lw.rivalry.starDepartures)) {
        lw.rivalry.starDepartures = [];
      }
      if (!Array.isArray(lw.rivalry.playoffMeetings)) {
        lw.rivalry.playoffMeetings = [];
      }
      if (
        !lw.rivalry.seasonSeries ||
        typeof lw.rivalry.seasonSeries !== 'object' ||
        Array.isArray(lw.rivalry.seasonSeries)
      ) {
        lw.rivalry.seasonSeries = {};
      }
    }

    if (
      lw.rivalry.playoffMeetings.length === 0 &&
      Array.isArray(state.seasonHistory) &&
      state.seasonHistory.length > 0
    ) {
      const seeded: RivalryPlayoffMeeting[] = [];
      const seenKeys = new Set<string>();
      const sortedHistory = [...state.seasonHistory].sort(
        (a, b) => (b?.year ?? 0) - (a?.year ?? 0),
      );
      for (const entry of sortedHistory) {
        const yr = entry?.year;
        const champId = entry?.champion?.teamId;
        const runnerUpId = entry?.runnerUp?.teamId;
        if (
          typeof yr !== 'number' ||
          !Number.isFinite(yr) ||
          !champId ||
          !runnerUpId ||
          champId === runnerUpId
        ) {
          continue;
        }
        const key = pairKey(champId, runnerUpId);
        const dedupeKey = `${yr}|CS|${key}`;
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);

        let winnerWins = 4;
        let loserWins = 2;
        const scoreStr = entry.champion?.seriesScore;
        if (typeof scoreStr === 'string') {
          const match = scoreStr.match(/(\d+)\s*[–-]\s*(\d+)/);
          if (match) {
            const a = Number(match[1]);
            const b = Number(match[2]);
            if (Number.isFinite(a) && Number.isFinite(b)) {
              winnerWins = Math.max(a, b);
              loserWins = Math.min(a, b);
            }
          }
        }

        seeded.push({
          id: `pm_hist_${yr}_CS_${key}`,
          seriesId: 'champ_series',
          seasonYear: yr,
          round: 'CS',
          winnerId: champId,
          loserId: runnerUpId,
          winnerWins,
          loserWins,
          pairKey: key,
        });
        if (seeded.length >= 12) break;
      }
      if (seeded.length > 0) {
        lw.rivalry.playoffMeetings = seeded;
      }
    }
  } catch {
    // Old or malformed saves must always load cleanly
  }
}

export function hydrateSeasonLeagueWire(state: SeasonState): SeasonState {
  if (!state.leagueWire || typeof state.leagueWire !== 'object') {
    state.leagueWire = createInitialLeagueWireState();
    hydrateRivalryLedgerOnLeagueWire(state);
    return state;
  }
  const lw = state.leagueWire;
  if (!Array.isArray(lw.items)) lw.items = [];
  if (!Array.isArray(lw.incomingOffers)) lw.incomingOffers = [];
  if (!Array.isArray(lw.interviews)) lw.interviews = [];
  if (!Array.isArray(lw.powerRankingsHistory)) lw.powerRankingsHistory = [];
  if (!lw.lastPowerRankingRanks || typeof lw.lastPowerRankingRanks !== 'object') {
    lw.lastPowerRankingRanks = {};
  }
  if (
    typeof lw.gamesSincePowerRankings !== 'number' ||
    !Number.isFinite(lw.gamesSincePowerRankings)
  ) {
    lw.gamesSincePowerRankings = 0;
  }
  if (
    typeof lw.gamesSinceTradeOffer !== 'number' ||
    !Number.isFinite(lw.gamesSinceTradeOffer)
  ) {
    lw.gamesSinceTradeOffer = 0;
  }
  if (
    typeof lw.nextTradeOfferGap !== 'number' ||
    lw.nextTradeOfferGap < 6 ||
    lw.nextTradeOfferGap > 24
  ) {
    lw.nextTradeOfferGap = randBetween(12, 17);
  }
  if (
    typeof lw.gamesSinceInterview !== 'number' ||
    !Number.isFinite(lw.gamesSinceInterview)
  ) {
    lw.gamesSinceInterview = 0;
  }
  if (
    typeof lw.nextInterviewGap !== 'number' ||
    lw.nextInterviewGap < 8 ||
    lw.nextInterviewGap > 26
  ) {
    lw.nextInterviewGap = randBetween(14, 19);
  }
  if (
    typeof lw.gamesSinceBlockbuster !== 'number' ||
    !Number.isFinite(lw.gamesSinceBlockbuster)
  ) {
    lw.gamesSinceBlockbuster = 0;
  }
  if (
    typeof lw.nextBlockbusterGap !== 'number' ||
    lw.nextBlockbusterGap < 6 ||
    lw.nextBlockbusterGap > 22
  ) {
    lw.nextBlockbusterGap = randBetween(10, 15);
  }
  if (lw.activeUrgentOfferId === undefined) lw.activeUrgentOfferId = null;
  if (lw.activeInterviewId === undefined) lw.activeInterviewId = null;
  if (lw.tradeDeadlineAnnouncedYear === undefined) {
    lw.tradeDeadlineAnnouncedYear = null;
  }
  if (
    typeof lw.lastGameMomentDayIndex !== 'number' ||
    !Number.isFinite(lw.lastGameMomentDayIndex)
  ) {
    lw.lastGameMomentDayIndex = -4;
  }
  if (
    typeof lw.nextGameMomentGap !== 'number' ||
    lw.nextGameMomentGap < 5 ||
    lw.nextGameMomentGap > 10
  ) {
    lw.nextGameMomentGap = randBetween(5, 8);
  }
  if (lw.lastGameMomentCategory === undefined) {
    lw.lastGameMomentCategory = null;
  }
  if (
    typeof lw.lastSuperstarInjuryDayIndex !== 'number' ||
    !Number.isFinite(lw.lastSuperstarInjuryDayIndex)
  ) {
    lw.lastSuperstarInjuryDayIndex = -30;
  }
  if (
    typeof lw.superstarInjuryCountThisSeason !== 'number' ||
    !Number.isFinite(lw.superstarInjuryCountThisSeason)
  ) {
    lw.superstarInjuryCountThisSeason = 0;
  }
  if (!Array.isArray(lw.announcedMilestoneKeys)) {
    lw.announcedMilestoneKeys = [];
  }
  if (lw.draftRecapAnnouncedYear === undefined) {
    lw.draftRecapAnnouncedYear = null;
  }
  if (!Array.isArray(lw.readInboxAlertIds)) {
    lw.readInboxAlertIds = [];
  }
  if (!Array.isArray(lw.injuryReturnNotifications)) {
    lw.injuryReturnNotifications = [];
  }
  if (!Array.isArray(lw.expiringContractsNotifications)) {
    lw.expiringContractsNotifications = [];
  }

  // Purge legacy routine AI roster/call-up/option/lineup & routine AI injury spam from existing saves
  lw.items = lw.items.filter((it) => {
    if (
      it.kind === 'ROSTER_MOVE' ||
      it.kind === 'PROSPECT_CALLUP' ||
      it.kind === 'LINEUP_SHAKEUP'
    ) {
      return false;
    }
    if (it.kind === 'RIVAL_INJURY') {
      return isQualifyingSuperstarRivalInjuryItem(it);
    }
    return true;
  });

  // Backfill persistent player personality traits across clubs safely
  for (const team of Object.values(state.teams ?? {})) {
    if (!team) continue;
    for (const p of [...(team.roster ?? []), ...(team.minorRoster ?? [])]) {
      if (!isValidPersonalityTrait(p.personalityTrait)) {
        p.personalityTrait = getPlayerPersonalityTrait(p);
      }
    }
  }

  // Backward compatibility: hydrate legacy interviews (both completed & unresolved with old choices)
  for (const intv of lw.interviews) {
    hydrateAutonomousInterviewRecord(state, intv);
  }

  // Sanitize any legacy text safely
  for (const it of lw.items) {
    if (it.headline) it.headline = sanitizeWireText(it.headline);
    if (it.subheadline) it.subheadline = sanitizeWireText(it.subheadline);
    if (it.analystTake) it.analystTake = sanitizeWireText(it.analystTake);
  }
  hydrateRivalryLedgerOnLeagueWire(state);
  return state;
}

export function resetLeagueWireForNewSeason(state: SeasonState): void {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  lw.items = [];
  lw.incomingOffers = [];
  lw.interviews = [];
  lw.powerRankingsHistory = [];
  lw.lastPowerRankingRanks = {};
  lw.gamesSincePowerRankings = 0;
  lw.gamesSinceTradeOffer = 0;
  lw.nextTradeOfferGap = randBetween(12, 17);
  lw.gamesSinceInterview = 0;
  lw.nextInterviewGap = randBetween(14, 19);
  lw.gamesSinceBlockbuster = 0;
  lw.nextBlockbusterGap = randBetween(10, 15);
  lw.activeUrgentOfferId = null;
  lw.activeInterviewId = null;
  lw.tradeDeadlineAnnouncedYear = null;
  lw.lastGameMomentDayIndex = -4;
  lw.nextGameMomentGap = randBetween(5, 8);
  lw.lastGameMomentCategory = null;
  lw.lastSuperstarInjuryDayIndex = -30;
  lw.superstarInjuryCountThisSeason = 0;
  lw.draftRecapAnnouncedYear = null;
  lw.readInboxAlertIds = [];
  lw.injuryReturnNotifications = [];
  lw.expiringContractsNotifications = [];
  // Preserve announcedMilestoneKeys across seasons so career milestones never re-fire!
}

const MAX_INJURY_RETURN_NOTIFICATIONS = 24;

/**
 * Appends an unread emerald `INJURY RETURN` notification to the unified Inbox feed
 * whenever a user-franchise player (Pro OR Minor League) recovers from an injury.
 */
export function publishInjuryReturnNotification(
  state: SeasonState,
  player: Player,
  prevInjuryName: string,
  level: 'PLB' | 'MILB',
  dateStr: string,
): InjuryReturnNotification {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  const cleanInjury = sanitizeWireText(prevInjuryName || 'an injury');
  const isPitcher = isPitcherPlayer(player);
  const rosterLabel =
    level === 'PLB' ? 'Pro Roster' : 'Minor League Roster';
  const id = `injret_${state.year}_${state.currentDayIndex}_${player.id}`;

  const notice: InjuryReturnNotification = {
    id,
    seasonYear: state.year,
    dayIndex: state.currentDayIndex,
    dateStr: dateStr || getActiveDateStr(state),
    playerId: player.id,
    playerName: player.name,
    position: player.position,
    role: player.role,
    isPitcher,
    level,
    prevInjuryName: cleanInjury,
    headline: `${player.name} Cleared to Return`,
    body: `${player.name} (${player.position}) has recovered from ${cleanInjury} and is cleared to return to action (${rosterLabel}).`,
    read: false,
    dismissed: false,
  };

  lw.injuryReturnNotifications = [
    notice,
    ...(lw.injuryReturnNotifications ?? []).filter((n) => n.id !== id),
  ].slice(0, MAX_INJURY_RETURN_NOTIFICATIONS);

  return notice;
}

export function dismissInjuryReturnNotification(
  state: SeasonState,
  noticeId: string,
): boolean {
  hydrateSeasonLeagueWire(state);
  const list = state.leagueWire?.injuryReturnNotifications ?? [];
  const found = list.find((n) => n.id === noticeId);
  if (!found) return false;
  found.read = true;
  found.dismissed = true;
  return true;
}

/**
 * Generates and pushes a high-priority Off-Season Inbox alert at Week 1, Day 1
 * listing EVERY player in the user's organization (Pros & Minors) whose contract
 * has 0 years remaining and will enter Free Agency if not extended before Week 8 ends.
 */
export function publishExpiringContractsInboxNotification(
  state: SeasonState,
  dateStr?: string,
): ExpiringContractsNotification | null {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  const userTeam = state.teams?.[state.userTeamId];
  if (!userTeam) return null;

  const entries: ExpiringContractPlayerEntry[] = [];
  const pushFromList = (list: Player[] | undefined, level: 'PRO' | 'MIN') => {
    for (const p of list ?? []) {
      const yrs = p.contract?.yearsRemaining ?? 0;
      if (yrs <= 0) {
        entries.push({
          id: p.id,
          name: p.name,
          pos: p.position,
          age: p.age,
          ovr: p.overall,
          salary: round1(Math.max(0.5, p.contract?.salary ?? 0.8)),
          level,
        });
      }
    }
  };
  pushFromList(userTeam.roster, 'PRO');
  pushFromList(userTeam.minorRoster, 'MIN');

  entries.sort(
    (a, b) =>
      (a.level === 'PRO' ? 0 : 1) - (b.level === 'PRO' ? 0 : 1) ||
      b.ovr - a.ovr ||
      b.salary - a.salary,
  );

  if (entries.length === 0) return null;

  const count = entries.length;
  const proCount = entries.filter((e) => e.level === 'PRO').length;
  const minCount = entries.filter((e) => e.level === 'MIN').length;
  const id = `expiring_${state.year}`;
  const headline = `EXPIRING CONTRACTS: ${count} ${count === 1 ? 'PLAYER' : 'PLAYERS'} SET FOR FREE AGENCY`;
  const linesPreview = entries
    .slice(0, 6)
    .map(
      (e) =>
        `${e.name} (${e.pos}, Age ${e.age}, ${e.ovr} OVR, ${e.level}, ${formatCreditsM(e.salary)})`,
    )
    .join(' · ');
  const moreSuffix =
    entries.length > 6 ? ` +${entries.length - 6} more` : '';
  const body = `${count} ${count === 1 ? 'player' : 'players'} (${proCount} Pro, ${minCount} Minors) on ${userTeam.city} ${userTeam.mascot} have 0 years remaining and will enter Free Agency after Week 8 if not extended: ${linesPreview}${moreSuffix}.`;

  const notice: ExpiringContractsNotification = {
    id,
    seasonYear: state.year,
    dayIndex: 0,
    dateStr: dateStr || `${state.year}-01-15`,
    headline,
    body,
    expiringPlayers: entries,
    read: false,
    dismissed: false,
  };

  lw.expiringContractsNotifications = [
    notice,
    ...(lw.expiringContractsNotifications ?? []).filter((n) => n.id !== id),
  ].slice(0, 6);

  return notice;
}

export function dismissExpiringContractsNotification(
  state: SeasonState,
  noticeId: string,
): boolean {
  hydrateSeasonLeagueWire(state);
  const list = state.leagueWire?.expiringContractsNotifications ?? [];
  const found = list.find((n) => n.id === noticeId);
  if (!found) return false;
  found.read = true;
  found.dismissed = true;
  return true;
}

function pushWireItem(state: SeasonState, item: LeagueWireItem): void {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  lw.items = [item, ...lw.items].slice(0, MAX_WIRE_ITEMS);
}

// ============================================================================
// 2. UNREAD COUNTS & READ-STATE MUTATIONS
// ============================================================================

export interface LeagueWireSummaryCounts {
  totalUnread: number;
  inboxUnreadCount: number;
  newsUnreadCount: number;
  pendingOffersCount: number;
  pendingInterviewsCount: number;
  unreadNewsCount: number;
  unreadPowerRankingsCount: number;
  unreadCoachingMemosCount: number;
  activeCoachingMemosCount: number;
  unreadWeeklyDevReportsCount: number;
  activeWeeklyDevReportsCount: number;
  latestPowerRankings: PowerRankingsEdition | null;
}

export function getOwnerMandateInboxId(year: number): string {
  return `inbox_owner_mandate_${year}`;
}

export function getProRosterLegalityInboxId(
  state: SeasonState,
  hitters: number,
  pitchers: number,
): string {
  return `inbox_roster_legality_${state.year}_${hitters}h_${pitchers}p`;
}

export function getInjuryLockoutInboxId(
  state: SeasonState,
  injuredStarterIds: string[],
  injuredPitcherId?: string | null,
): string {
  const sig = [...injuredStarterIds, injuredPitcherId ?? '']
    .filter(Boolean)
    .sort()
    .join('_');
  return `inbox_injury_lockout_${state.year}_${sig || 'active'}`;
}

export function getProIlPlayerInboxId(
  year: number,
  playerId: string,
  injuredOnDate: string,
): string {
  return `inbox_il_${year}_${playerId}_${injuredOnDate}`;
}

/**
 * Returns the deterministic IDs of all live synthetic Inbox alert rows
 * (Owner Mandate + active Injury / Roster Alerts not already represented by
 * an active Medical Trainer coaching memo) so unread badge counts and Inbox
 * list dots stay 100% synchronized.
 */
export function getInboxSyntheticAlertIds(
  state: SeasonState | null | undefined,
): string[] {
  if (!state) return [];
  const ids: string[] = [getOwnerMandateInboxId(state.year)];
  const userTeam = state.teams?.[state.userTeamId];
  if (!userTeam || state.phase === 'COMPLETED' || state.phase === 'OFFSEASON') {
    return ids;
  }

  const rosterLegality = evaluateProRosterLegality(userTeam);
  if (!rosterLegality.isLegal) {
    ids.push(
      getProRosterLegalityInboxId(
        state,
        rosterLegality.hitters,
        rosterLegality.pitchers,
      ),
    );
  }

  const injuryLockout = getUserLineupInjuryLockout(state);
  if (injuryLockout.hasInjuryLockout) {
    ids.push(
      getInjuryLockoutInboxId(
        state,
        injuryLockout.injuredStarters.map((s) => s.player.id),
        injuryLockout.injuredStartingPitcher?.player.id,
      ),
    );
  }

  const coveredIlPlayerIds = new Set<string>(
    (state.staffInsights ?? [])
      .filter(
        (ins) =>
          !ins.dismissed &&
          ins.category === 'inbox' &&
          ins.topicKey === 'medical_il_update' &&
          Boolean(ins.playerId),
      )
      .map((ins) => ins.playerId!),
  );
  for (const s of injuryLockout.injuredStarters) {
    coveredIlPlayerIds.add(s.player.id);
  }
  if (injuryLockout.injuredStartingPitcher) {
    coveredIlPlayerIds.add(injuryLockout.injuredStartingPitcher.player.id);
  }

  for (const p of userTeam.roster ?? []) {
    if (isPlayerInjured(p) && p.injury && !coveredIlPlayerIds.has(p.id)) {
      ids.push(
        getProIlPlayerInboxId(state.year, p.id, p.injury.injuredOnDate),
      );
    }
  }

  return ids;
}

export function isPowerRankingsEditionRead(
  state: SeasonState | null | undefined,
  editionId: string,
): boolean {
  const lw = state?.leagueWire;
  if (!lw) return true;
  const readSet = new Set(lw.readInboxAlertIds ?? []);
  if (readSet.has(`inbox_pr_${editionId}`)) return true;
  const wireItem = lw.items.find(
    (it) =>
      it.kind === 'POWER_RANKINGS' &&
      (it.powerRankingsId === editionId || it.id === `wire_pr_${editionId}`),
  );
  if (wireItem) return Boolean(wireItem.read);
  return true;
}

export function getLeagueWireUnreadCounts(
  state: SeasonState | null | undefined,
): LeagueWireSummaryCounts {
  const coachCounts = getStaffInsightCounts(state);
  const devCounts = getWeeklyDevReportCounts(state);
  const syntheticIds = getInboxSyntheticAlertIds(state);
  const readSyntheticSet = new Set(state?.leagueWire?.readInboxAlertIds ?? []);
  const unreadSyntheticCount = syntheticIds.filter(
    (id) => !readSyntheticSet.has(id),
  ).length;

  if (!state?.leagueWire) {
    const baseInbox =
      coachCounts.unreadInboxMemos +
      devCounts.unreadReports +
      unreadSyntheticCount;
    return {
      totalUnread: baseInbox,
      inboxUnreadCount: baseInbox,
      newsUnreadCount: 0,
      pendingOffersCount: 0,
      pendingInterviewsCount: 0,
      unreadNewsCount: 0,
      unreadPowerRankingsCount: 0,
      unreadCoachingMemosCount: coachCounts.unreadInboxMemos,
      activeCoachingMemosCount: coachCounts.activeInboxMemos,
      unreadWeeklyDevReportsCount: devCounts.unreadReports,
      activeWeeklyDevReportsCount: devCounts.activeReports,
      latestPowerRankings: null,
    };
  }
  const lw = state.leagueWire;
  const pendingOffersCount = lw.incomingOffers.filter(
    (o) => o.status === 'PENDING',
  ).length;
  const pendingInterviewsCount = lw.interviews.filter(
    (i) => i.status === 'PENDING',
  ).length;
  const unreadPowerRankingsCount = lw.powerRankingsHistory.filter(
    (ed) => !isPowerRankingsEditionRead(state, ed.id),
  ).length;
  const unreadNewsCount = lw.items.filter(
    (it) => !it.read && isHighSignalNewsWireItem(it, state.userTeamId),
  ).length;
  const unreadOffers = lw.incomingOffers.filter((o) => !o.read).length;
  const unreadInjuryReturns = (lw.injuryReturnNotifications ?? []).filter(
    (n) => !n.dismissed && !n.read,
  ).length;
  const unreadExpiringAlerts = (lw.expiringContractsNotifications ?? []).filter(
    (n) => !n.dismissed && !n.read,
  ).length;
  const unreadInterviews = lw.interviews.filter(
    (i) => !i.read || i.status === 'PENDING',
  ).length;
  const inboxUnreadCount =
    unreadOffers +
    unreadInjuryReturns +
    unreadExpiringAlerts +
    unreadPowerRankingsCount +
    coachCounts.unreadInboxMemos +
    devCounts.unreadReports +
    unreadSyntheticCount;
  const newsUnreadCount = unreadNewsCount + unreadInterviews;
  const totalUnread = inboxUnreadCount + newsUnreadCount;
  const latestPowerRankings = lw.powerRankingsHistory[0] ?? null;

  return {
    totalUnread,
    inboxUnreadCount,
    newsUnreadCount,
    pendingOffersCount,
    pendingInterviewsCount,
    unreadNewsCount,
    unreadPowerRankingsCount,
    unreadCoachingMemosCount: coachCounts.unreadInboxMemos,
    activeCoachingMemosCount: coachCounts.activeInboxMemos,
    unreadWeeklyDevReportsCount: devCounts.unreadReports,
    activeWeeklyDevReportsCount: devCounts.activeReports,
    latestPowerRankings,
  };
}

export function markLeagueWireItemRead(
  state: SeasonState,
  itemId: string,
): void {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  const it = lw.items.find((x) => x.id === itemId);
  if (it) it.read = true;
}

/**
 * Marks a single unified Inbox notification item as read by its unified ID
 * (`inbox_offer_*`, `inbox_dev_*`, `inbox_memo_*`, `inbox_pr_*`, or synthetic
 * `inbox_owner_mandate_*` / `inbox_roster_legality_*` / `inbox_injury_lockout_*` / `inbox_il_*`).
 * Returns `true` if any unread state actually transitioned to read.
 */
export function markInboxItemRead(
  state: SeasonState,
  unifiedItemId: string,
): boolean {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  let changed = false;

  if (unifiedItemId.startsWith('inbox_offer_')) {
    const offerId = unifiedItemId.slice('inbox_offer_'.length);
    const offer = lw.incomingOffers.find((o) => o.id === offerId);
    if (offer && !offer.read) {
      offer.read = true;
      changed = true;
    }
    const wireIt = lw.items.find(
      (it) => it.kind === 'TRADE_OFFER' && it.offerId === offerId,
    );
    if (wireIt && !wireIt.read) {
      wireIt.read = true;
      changed = true;
    }
    return changed;
  }

  if (unifiedItemId.startsWith('inbox_dev_')) {
    const reportId = unifiedItemId.slice('inbox_dev_'.length);
    return markWeeklyDevReportRead(state, reportId);
  }

  if (unifiedItemId.startsWith('inbox_injret_')) {
    const noticeId = unifiedItemId.slice('inbox_injret_'.length);
    const found = (lw.injuryReturnNotifications ?? []).find(
      (n) => n.id === noticeId,
    );
    if (!found || found.read) return false;
    found.read = true;
    return true;
  }

  if (unifiedItemId.startsWith('inbox_expiring_')) {
    const noticeId = unifiedItemId.slice('inbox_expiring_'.length);
    const found = (lw.expiringContractsNotifications ?? []).find(
      (n) => n.id === noticeId,
    );
    if (!found || found.read) return false;
    found.read = true;
    return true;
  }

  if (unifiedItemId.startsWith('inbox_memo_')) {
    const insightId = unifiedItemId.slice('inbox_memo_'.length);
    const ins = (state.staffInsights ?? []).find((x) => x.id === insightId);
    if (!ins || ins.read) return false;
    return markStaffInsightRead(state, insightId);
  }

  if (unifiedItemId.startsWith('inbox_pr_')) {
    const editionId = unifiedItemId.slice('inbox_pr_'.length);
    const wireIt = lw.items.find(
      (it) =>
        it.kind === 'POWER_RANKINGS' &&
        (it.powerRankingsId === editionId || it.id === `wire_pr_${editionId}`),
    );
    if (wireIt && !wireIt.read) {
      wireIt.read = true;
      changed = true;
    }
    if (!lw.readInboxAlertIds!.includes(unifiedItemId)) {
      lw.readInboxAlertIds!.push(unifiedItemId);
      changed = true;
    }
    return changed;
  }

  // Synthetic Owner Mandate / Injury / Roster Alert IDs
  if (!lw.readInboxAlertIds!.includes(unifiedItemId)) {
    lw.readInboxAlertIds!.push(unifiedItemId);
    changed = true;
  }
  return changed;
}

export function markAllInboxRead(state: SeasonState): void {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  lw.incomingOffers.forEach((o) => {
    o.read = true;
  });
  (lw.injuryReturnNotifications ?? []).forEach((n) => {
    n.read = true;
  });
  (lw.expiringContractsNotifications ?? []).forEach((n) => {
    n.read = true;
  });
  lw.items.forEach((it) => {
    if (it.kind === 'POWER_RANKINGS' || it.kind === 'TRADE_OFFER') {
      it.read = true;
    }
  });
  const readSet = new Set(lw.readInboxAlertIds ?? []);
  for (const id of getInboxSyntheticAlertIds(state)) {
    readSet.add(id);
  }
  for (const ed of lw.powerRankingsHistory) {
    readSet.add(`inbox_pr_${ed.id}`);
  }
  lw.readInboxAlertIds = Array.from(readSet);
  markAllInboxStaffInsightsRead(state);
  markAllWeeklyDevReportsRead(state);
}

export function markAllLeagueWireRead(state: SeasonState): void {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  lw.items.forEach((it) => {
    it.read = true;
  });
  lw.interviews.forEach((i) => {
    i.read = true;
  });
  markAllInboxRead(state);
}

// ============================================================================
// 3. WEEKLY POWER RANKINGS (#1–#30 EVERY 7 SIMULATED USER GAMES)
// ============================================================================

function buildPowerRankingBlurb(args: {
  team: Team;
  rank: number;
  delta: number | null;
  l10W: number;
  l10L: number;
  runDiff: number;
}): string {
  const {team, rank, delta, l10W, l10L, runDiff} = args;
  const rec = `${team.wins}-${team.losses}`;
  const diffStr = runDiff >= 0 ? `+${runDiff}` : `${runDiff}`;
  const strk = team.streakType ? `${team.streakType}${team.streakCount}` : '';

  if (delta !== null && delta >= 4) {
    return `Surging up ${delta} spots (${l10W}-${l10L} L10${strk.startsWith('W') ? `, ${strk}` : ''}) with a ${diffStr} run diff.`;
  }
  if (delta !== null && delta <= -4) {
    return `Sliding ${Math.abs(delta)} spots after a ${l10W}-${l10L} stretch (${rec}, ${diffStr} RD).`;
  }
  if (rank === 1) {
    return `Pace-setting PLB juggernaut at ${rec} (${diffStr} run diff, ${l10W}-${l10L} L10).`;
  }
  if (rank <= 5) {
    return `Title contender cruising at ${rec} with a ${diffStr} differential (${l10W}-${l10L} L10).`;
  }
  if (team.streakType === 'W' && team.streakCount >= 4) {
    return `Red-hot ${strk} heater boosts ${team.code} to ${rec} (${diffStr} run diff).`;
  }
  if (team.streakType === 'L' && team.streakCount >= 4) {
    return `Cold ${strk} skid stalls momentum at ${rec} (${l10W}-${l10L} L10).`;
  }
  if (runDiff >= 18) {
    return `Outscoring opponents by ${diffStr} runs behind a ${team.teamOverall} OVR roster (${rec}).`;
  }
  if (runDiff <= -22) {
    return `Run prevention lagging (${diffStr} RD) as ${team.code} searches for footing at ${rec}.`;
  }
  if (l10W >= 7) {
    return `Heating up with a ${l10W}-${l10L} mark over their last 10 games (${rec}).`;
  }
  if (l10L >= 7) {
    return `Scuffling at ${l10W}-${l10L} in their last 10 while sitting ${rec} overall.`;
  }
  if (rank >= 25) {
    return `Rebuilding club (${rec}, ${diffStr} RD) leaning on youth development and depth.`;
  }
  return `Holding steady at ${rec} (${l10W}-${l10L} L10, ${diffStr} RD, ${team.teamOverall} OVR).`;
}

export function computeAndPublishWeeklyPowerRankings(
  state: SeasonState,
): PowerRankingsEdition | null {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  const teams = Object.values(state.teams);
  if (teams.length === 0) return null;

  const weekNumber = lw.powerRankingsHistory.length + 1;
  const dateStr = getActiveDateStr(state);

  const scored = teams.map((team) => {
    const g = team.wins + team.losses;
    const winPct = g > 0 ? team.wins / g : 0.5;
    const l10W = team.recentResults.filter((r) => r === 'W').length;
    const l10L = team.recentResults.filter((r) => r === 'L').length;
    const l10Total = l10W + l10L;
    const l10Pct = l10Total > 0 ? l10W / l10Total : winPct;
    const streakBonus =
      team.streakType === 'W'
        ? Math.min(0.06, team.streakCount * 0.012)
        : team.streakType === 'L'
          ? -Math.min(0.06, team.streakCount * 0.012)
          : 0;
    const runDiff = team.runsScored - team.runsAllowed;
    const rdPerGame = g > 0 ? runDiff / g : 0;
    const rdNorm = clampNum(0.5 + rdPerGame / 5.5, 0.1, 0.95);
    const ovrNorm = clampNum((team.teamOverall - 50) / 36, 0.1, 1.0);

    const compositeScore =
      winPct * 52 +
      clampNum(l10Pct + streakBonus, 0, 1.08) * 22 +
      rdNorm * 16 +
      ovrNorm * 10;

    return {
      team,
      l10W,
      l10L,
      runDiff,
      compositeScore,
    };
  });

  scored.sort(
    (a, b) =>
      b.compositeScore - a.compositeScore ||
      b.team.wins - a.team.wins ||
      b.runDiff - a.runDiff,
  );

  const entries: PowerRankingTeamEntry[] = scored.map((item, idx) => {
    const rank = idx + 1;
    const prevRank =
      typeof lw.lastPowerRankingRanks[item.team.id] === 'number'
        ? lw.lastPowerRankingRanks[item.team.id]
        : null;
    const delta = prevRank !== null ? prevRank - rank : null;
    const streak = item.team.streakType
      ? `${item.team.streakType}${item.team.streakCount}`
      : '—';

    return {
      rank,
      prevRank,
      delta,
      teamId: item.team.id,
      teamName: `${item.team.city} ${item.team.mascot}`,
      teamCode: item.team.code,
      league: item.team.league,
      division: item.team.division,
      primaryColor: item.team.primaryColor,
      wins: item.team.wins,
      losses: item.team.losses,
      pct: formatPct3(item.team.wins, item.team.losses),
      runDiff: item.runDiff,
      l10: `${item.l10W}-${item.l10L}`,
      streak,
      avgOvr: item.team.teamOverall,
      compositeScore: round1(item.compositeScore),
      blurb: buildPowerRankingBlurb({
        team: item.team,
        rank,
        delta,
        l10W: item.l10W,
        l10L: item.l10L,
        runDiff: item.runDiff,
      }),
    };
  });

  // Update previous rank map for next week
  const nextRankMap: Record<string, number> = {};
  for (const e of entries) {
    nextRankMap[e.teamId] = e.rank;
  }
  lw.lastPowerRankingRanks = nextRankMap;

  const userEntry =
    entries.find((e) => e.teamId === state.userTeamId) ?? entries[0];

  const edition: PowerRankingsEdition = {
    id: `pr_w${weekNumber}_${state.year}_${state.currentDayIndex}`,
    weekNumber,
    dayIndex: state.currentDayIndex,
    dateStr,
    entries,
    userEntry,
  };

  lw.powerRankingsHistory = [edition, ...lw.powerRankingsHistory].slice(
    0,
    MAX_POWER_RANKINGS_HISTORY,
  );

  const deltaLabel =
    userEntry.delta === null
      ? 'Debut'
      : userEntry.delta > 0
        ? `▲ +${userEntry.delta}`
        : userEntry.delta < 0
          ? `▼ ${userEntry.delta}`
          : '— Steady';

  pushWireItem(state, {
    id: `wire_pr_${edition.id}`,
    kind: 'POWER_RANKINGS',
    dayIndex: state.currentDayIndex,
    dateStr,
    headline: `Week ${weekNumber} PLB Power Rankings: ${entries[0].teamName} Hold #1`,
    subheadline: `Your ${userEntry.teamName} rank #${userEntry.rank} / 30 (${deltaLabel}) · ${userEntry.wins}-${userEntry.losses}`,
    analystTake: userEntry.blurb,
    read: false,
    powerRankingsId: edition.id,
    powerRankSummary: {
      weekNumber,
      userRank: userEntry.rank,
      userDelta: userEntry.delta,
      userRecord: `${userEntry.wins}-${userEntry.losses}`,
      userBlurb: userEntry.blurb,
      top3: entries.slice(0, 3).map((e) => ({
        rank: e.rank,
        teamId: e.teamId,
        teamCode: e.teamCode,
        teamName: e.teamName,
        teamColor: e.primaryColor,
        record: `${e.wins}-${e.losses}`,
        delta: e.delta,
      })),
    },
  });

  return edition;
}

// ============================================================================
// 4. AROUND-THE-LEAGUE NEWS: RIVAL INJURIES & BLOCKBUSTER AI-TO-AI PRO TRADES
// ============================================================================

/**
 * Publishes ONLY rare, headline-worthy superstar long-term/season-ending AI injuries
 * (`ovr >= 88` AND `>= 45` days out) with strict league-wide rarity throttling so
 * routine AI injuries NEVER clutter the daily News / Wire feed.
 */
export function publishRivalInjuryToWire(
  state: SeasonState,
  team: Team,
  player: Player,
  dateStr: string,
): LeagueWireItem | null {
  if (team.id === state.userTeamId) return null;
  if (!player.injury) return null;
  if (
    player.overall < SUPERSTAR_WIRE_INJURY_MIN_OVR ||
    player.injury.totalDays < SUPERSTAR_WIRE_INJURY_MIN_DAYS
  ) {
    return null;
  }
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;

  const daysSinceLast =
    state.currentDayIndex - (lw.lastSuperstarInjuryDayIndex ?? -30);
  const seasonCount = lw.superstarInjuryCountThisSeason ?? 0;
  if (
    daysSinceLast < SUPERSTAR_WIRE_INJURY_COOLDOWN_DAYS ||
    seasonCount >= SUPERSTAR_WIRE_INJURY_MAX_PER_SEASON
  ) {
    return null;
  }

  const days = player.injury.totalDays;
  const daysRemainingInRegSeason = Math.max(
    0,
    (state.calendarDays?.length ?? 180) - state.currentDayIndex,
  );
  const isSeasonEnding = days >= 65 || days >= daysRemainingInRegSeason;
  const ilLabel = days >= 60 ? '60-Day IL' : '45-Day IL';
  const prof = computeClubTradeProfile(team, state);
  const roleDesc =
    player.role === 'CL'
      ? 'star closer'
      : player.role === 'SP'
        ? 'franchise ace'
        : `All-Star ${player.position}`;

  const impactNote =
    prof.direction === 'Contender'
      ? `Seismic blow for contending ${team.city} (${team.wins}-${team.losses}) in the ${team.league} ${team.division} race — losing their ${roleDesc} reshapes the pennant picture.`
      : prof.direction === 'Bubble'
        ? `Devastating setback for ${team.city} (${team.wins}-${team.losses}) as their cornerstone ${roleDesc} faces a lengthy rehab.`
        : `Brutal long-term injury for ${team.city} (${team.wins}-${team.losses}) as franchise headliner ${player.name} heads to the ${ilLabel}.`;

  const headline = isSeasonEnding
    ? `SEASON-ENDING BLOW: ${team.code} Superstar ${player.position} ${player.name} (${player.overall} OVR) Out ${days}d`
    : `SUPERSTAR INJURY: ${team.code} Lose ${player.position} ${player.name} (${player.overall} OVR) to ${ilLabel}`;

  const item: LeagueWireItem = {
    id: `wire_inj_${team.id}_${player.id}_${state.currentDayIndex}_${Date.now()}`,
    kind: 'RIVAL_INJURY',
    dayIndex: state.currentDayIndex,
    dateStr,
    headline: sanitizeWireText(headline),
    subheadline: sanitizeWireText(
      `${team.city} ${team.mascot} (${team.wins}-${team.losses}) · ${player.injury.type} (${days}d est.)`,
    ),
    analystTake: sanitizeWireText(impactNote),
    read: false,
    injuryMeta: {
      playerId: player.id,
      playerName: player.name,
      position: player.position,
      overall: player.overall,
      teamId: team.id,
      teamCode: team.code,
      teamName: `${team.city} ${team.mascot}`,
      teamColor: team.primaryColor,
      injuryType: player.injury.type,
      ilLabel,
      days,
    },
  };

  lw.lastSuperstarInjuryDayIndex = state.currentDayIndex;
  lw.superstarInjuryCountThisSeason = seasonCount + 1;
  pushWireItem(state, item);
  return item;
}

/**
 * Routine AI call-ups, option/demotions, and lineup shuffles are strictly silent
 * background roster moves — never published to the News / Wire feed.
 */
export function publishAiManagerHeadlineToWire(
  _state: SeasonState,
  _params: {
    kind: 'ROSTER_MOVE' | 'PROSPECT_CALLUP' | 'LINEUP_SHAKEUP';
    badgeLabel: 'PROSPECT CALL-UP' | 'ROSTER MOVE' | 'LINEUP SHAKEUP';
    team: Team;
    dateStr: string;
    headline: string;
    subheadline: string;
    analystTake?: string;
    playerId?: string;
    playerName?: string;
  },
): LeagueWireItem | null {
  return null;
}

export function publishGameMomentToWire(
  state: SeasonState,
  params: {
    category: GameMomentCategory;
    badgeLabel: string;
    team: Team;
    secondaryTeamId?: string;
    dayIndex?: number;
    seasonYear?: number;
    dateStr: string;
    headline: string;
    subheadline: string;
    analystTake?: string;
    opponentCode?: string;
    gameId?: string;
    seriesId?: string;
    playerId?: string;
    playerName?: string;
    managerName?: string;
    rivalryHeat?: number;
    rivalryPairKey?: string;
    rivalryInvolvesUser?: boolean;
    involvedTeamIds?: string[];
    isHighSignal?: boolean;
  },
): LeagueWireItem {
  hydrateSeasonLeagueWire(state);
  const effectiveDayIndex =
    typeof params.dayIndex === 'number' && Number.isFinite(params.dayIndex)
      ? params.dayIndex
      : state.currentDayIndex;
  const effectiveSeasonYear =
    typeof params.seasonYear === 'number' && Number.isFinite(params.seasonYear)
      ? params.seasonYear
      : state.year;
  const isRivalryCategory = RIVALRY_MOMENT_CATEGORIES.has(params.category);
  const isMilestoneWatch = params.category === 'MILESTONE_WATCH';
  const resolvedBadgeLabel = isRivalryCategory
    ? RIVALRY_STORYLINE_BADGE_LABELS[params.category as RivalryStorylineCategory]
    : isMilestoneWatch
      ? MILESTONE_WATCH_BADGE_LABEL
      : params.badgeLabel;
  const itemSeq = state.leagueWire?.items.length ?? 0;
  // Note: NEVER alter `state.leagueWire.lastGameMomentCategory` here so rivalry
  // or milestone-watch items cannot affect standout game moment anti-repeat tracking.
  const item: LeagueWireItem = {
    id: isRivalryCategory
      ? `wire_riv_${params.category.toLowerCase()}_${params.rivalryPairKey ?? params.team.id}_${effectiveSeasonYear}_${effectiveDayIndex}_${itemSeq}`
      : isMilestoneWatch
        ? `wire_mw_${params.isHighSignal ? 'hi' : 'std'}_${params.playerId ?? params.team.id}_${effectiveSeasonYear}_${effectiveDayIndex}_${itemSeq}`
        : `wire_mom_${params.category.toLowerCase()}_${params.team.id}_${effectiveDayIndex}_${Math.floor(Math.random() * 100000)}`,
    kind: 'GAME_MOMENT',
    dayIndex: effectiveDayIndex,
    seasonYear: effectiveSeasonYear,
    dateStr: params.dateStr,
    headline: sanitizeWireText(params.headline),
    subheadline: sanitizeWireText(params.subheadline),
    analystTake: params.analystTake
      ? sanitizeWireText(params.analystTake)
      : undefined,
    read: false,
    ...(typeof params.rivalryHeat === 'number'
      ? {rivalryHeat: params.rivalryHeat}
      : {}),
    ...(params.rivalryPairKey ? {rivalryPairKey: params.rivalryPairKey} : {}),
    ...(typeof params.rivalryInvolvesUser === 'boolean'
      ? {rivalryInvolvesUser: params.rivalryInvolvesUser}
      : {}),
    ...(Array.isArray(params.involvedTeamIds) &&
    params.involvedTeamIds.length > 0
      ? {involvedTeamIds: [...params.involvedTeamIds]}
      : {}),
    momentMeta: {
      category: params.category,
      badgeLabel: resolvedBadgeLabel,
      teamId: params.team.id,
      ...(params.secondaryTeamId
        ? {secondaryTeamId: params.secondaryTeamId}
        : {}),
      teamCode: params.team.code,
      teamName: `${params.team.city} ${params.team.mascot}`,
      teamColor: params.team.primaryColor,
      opponentCode: params.opponentCode,
      gameId: params.gameId,
      ...(params.seriesId ? {seriesId: params.seriesId} : {}),
      playerId: params.playerId,
      playerName: params.playerName,
      managerName: params.managerName,
    },
  };
  pushWireItem(state, item);
  return item;
}

export function publishFreeAgentSigningToWire(
  state: SeasonState,
  team: Team,
  player: Player,
  salaryM: number,
  years: number,
): LeagueWireItem | null {
  if (player.overall < 74 && salaryM < 6.0) return null;
  hydrateSeasonLeagueWire(state);
  const dateStr = getActiveDateStr(state);
  return publishLeagueAlertToWire(state, {
    idPrefix: `fa_sign_${player.id}`,
    dateStr,
    headline: `FREE AGENCY: ${team.city} ${team.mascot} Sign ${player.position} ${player.name} (${player.overall} OVR)`,
    subheadline: `${years}-yr pact worth ${formatSalaryM(salaryM)}/yr · ${team.code} (${team.wins}-${team.losses})`,
    analystTake: `${team.city} makes a splash on the open market, adding ${player.position} ${player.name} (Age ${player.age}, ${player.overall} OVR) to bolster their Pro roster.`,
  });
}

export function publishDraftRecapToWireIfNeeded(
  state: SeasonState,
): LeagueWireItem | null {
  if (!state.draft || state.draft.status !== 'COMPLETED') return null;
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  if (lw.draftRecapAnnouncedYear === state.year) return null;
  const firstPick = state.draft.picks[0];
  if (!firstPick) return null;
  lw.draftRecapAnnouncedYear = state.year;

  const firstClub = state.teams[firstPick.teamId];
  const userFirstPick = state.draft.picks.find(
    (pk) => pk.teamId === state.userTeamId,
  );
  const userClause = userFirstPick
    ? ` Your club opened by selecting ${userFirstPick.position} ${userFirstPick.playerName} (#${userFirstPick.overallPick} overall, ${userFirstPick.scoutingGrade} grade).`
    : '';

  return publishLeagueAlertToWire(state, {
    idPrefix: `draft_recap_${state.year}`,
    dateStr: state.draft.dateStr || getActiveDateStr(state),
    headline: `DRAFT RECAP (${state.year}): ${firstClub ? `${firstClub.city} ${firstClub.mascot}` : firstPick.teamCode} Take ${firstPick.position} ${firstPick.playerName} #1 Overall`,
    subheadline: `${state.draft.picks.length} prospects selected across ${state.draft.totalRounds} rounds · All draftees assigned to Minor League affiliates`,
    analystTake: `${firstPick.teamCode} headlined the ${state.year} First-Year Player Draft with ${firstPick.position} ${firstPick.playerName} (Age ${firstPick.age}, ${firstPick.scoutingGrade} grade).${userClause}`,
  });
}

function formatOutsAsIp(outs: number): string {
  return `${Math.floor(outs / 3)}.${outs % 3}`;
}

export interface CompletedDayGameSnapshot {
  game: ScheduledGame;
  boxScore: BoxScore;
}

/**
 * Evaluates today's real completed PLB box scores to publish at most 1 tightly
 * throttled (every ~5–8 days across the entire 30-club league) high-impact,
 * vivid game headline — featuring strictly fictional PLB players, managers & clubs.
 * Ultra-rare historic feats (9-inning No-Hitters or 3-HR nights) may break cooldown.
 */
export function evaluateDailyStandoutGameMoment(
  state: SeasonState,
  completedGames: CompletedDayGameSnapshot[],
  dateStr: string,
): LeagueWireItem | null {
  if (state.phase !== 'REGULAR' || completedGames.length === 0) return null;
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;

  const daysSince = state.currentDayIndex - (lw.lastGameMomentDayIndex ?? -4);
  const gap = lw.nextGameMomentGap ?? 6;
  const offCooldown = daysSince >= gap;

  const commitMoment = (
    payload: Parameters<typeof publishGameMomentToWire>[1],
  ): LeagueWireItem => {
    lw.lastGameMomentDayIndex = state.currentDayIndex;
    lw.nextGameMomentGap = randBetween(5, 8);
    lw.lastGameMomentCategory = payload.category;
    return publishGameMomentToWire(state, payload);
  };

  // --- TIER 1 (ULTRA-RARE HISTORIC FEATS: No-Hitter or 3-HR Monster Night) ---
  for (const {game, boxScore} of completedGames) {
    const away = state.teams[game.awayTeamId];
    const home = state.teams[game.homeTeamId];
    if (!away || !home) continue;

    // 1a. Individual 9+ IP No-Hitter
    const checkNoHit = (
      pitchTeam: Team,
      oppTeam: Team,
      pitchLines: BoxScore['awayPitching'],
      oppHits: number,
      pitchScore: number,
      oppScore: number,
    ): LeagueWireItem | null => {
      if (oppHits !== 0 || game.innings < 9) return null;
      const starter = pitchLines[0];
      if (!starter) return null;
      if (starter.outs >= 27 && starter.h === 0) {
        return commitMoment({
          category: 'PITCHING_GEM',
          badgeLabel: 'NO-HITTER',
          team: pitchTeam,
          opponentCode: oppTeam.code,
          gameId: game.id,
          playerId: starter.playerId,
          playerName: starter.name,
          dateStr,
          headline: `NO-HITTER! ${pitchTeam.code}'s ${starter.name} Silences ${oppTeam.city} ${oppTeam.mascot} ${pitchScore}-${oppScore}`,
          subheadline: `${formatOutsAsIp(starter.outs)} IP · 0 H · ${starter.bb} BB · ${starter.so} K (${starter.pitchesThrown} P) at ${home.ballpark}`,
          analystTake: `Electric night on the mound as ${starter.name} etched his name into ${state.year} PLB lore, keeping ${oppTeam.city} hitless across nine unforgettable innings.`,
        });
      }
      return commitMoment({
        category: 'PITCHING_GEM',
        badgeLabel: 'NO-HITTER',
        team: pitchTeam,
        opponentCode: oppTeam.code,
        gameId: game.id,
        playerId: starter.playerId,
        playerName: starter.name,
        dateStr,
        headline: `COMBINED NO-HITTER! ${pitchTeam.city} ${pitchTeam.mascot} Blank ${oppTeam.code} ${pitchScore}-${oppScore}`,
        subheadline: `${pitchLines.length} pitchers combine for 0 H, ${pitchLines.reduce((s, p) => s + p.so, 0)} K at ${home.ballpark}`,
        analystTake: `Led by starter ${starter.name} (${formatOutsAsIp(starter.outs)} IP, ${starter.so} K), ${pitchTeam.city}'s pitching staff held ${oppTeam.city} completely hitless.`,
      });
    };

    const awayNoHit = checkNoHit(
      away,
      home,
      boxScore.awayPitching,
      boxScore.homeHits,
      game.awayScore,
      game.homeScore,
    );
    if (awayNoHit) return awayNoHit;
    const homeNoHit = checkNoHit(
      home,
      away,
      boxScore.homePitching,
      boxScore.awayHits,
      game.homeScore,
      game.awayScore,
    );
    if (homeNoHit) return homeNoHit;

    // 1b. 3+ Home Run Monster Night
    const checkThreeHr = (
      batTeam: Team,
      oppTeam: Team,
      batLines: BoxScore['awayBatting'],
      batScore: number,
      oppScore: number,
    ): LeagueWireItem | null => {
      const slugger = batLines.find((b) => b.hr >= 3);
      if (!slugger) return null;
      return commitMoment({
        category: 'SLUGGER_NIGHT',
        badgeLabel: '3-HR NIGHT',
        team: batTeam,
        opponentCode: oppTeam.code,
        gameId: game.id,
        playerId: slugger.playerId,
        playerName: slugger.name,
        dateStr,
        headline: `${slugger.hr}-HR MONSTER NIGHT: ${batTeam.code}'s ${slugger.name} Launches ${slugger.hr} Bombs vs. ${oppTeam.code}`,
        subheadline: `${slugger.h}-for-${slugger.ab}, ${slugger.hr} HR, ${slugger.rbi} RBI, ${slugger.r} R · Final: ${batTeam.code} ${batScore}, ${oppTeam.code} ${oppScore}`,
        analystTake: `${slugger.position} ${slugger.name} put on a batting-practice display at ${home.ballpark}, hammering ${slugger.hr} home runs to power ${batTeam.city} ${batTeam.mascot}.`,
      });
    };

    const away3Hr = checkThreeHr(
      away,
      home,
      boxScore.awayBatting,
      game.awayScore,
      game.homeScore,
    );
    if (away3Hr) return away3Hr;
    const home3Hr = checkThreeHr(
      home,
      away,
      boxScore.homeBatting,
      game.homeScore,
      game.awayScore,
    );
    if (home3Hr) return home3Hr;
  }

  // Strictly enforce 5–8 day throttle for all remaining curated standout moments
  if (!offCooldown) return null;

  // --- TIER 2 (CURATED HIGH-IMPACT PLB GAME MOMENTS) ---
  type CandidateMoment = {
    priority: number;
    category: GameMomentCategory;
    build: () => Parameters<typeof publishGameMomentToWire>[1];
  };
  const candidates: CandidateMoment[] = [];

  for (const {game, boxScore} of completedGames) {
    const away = state.teams[game.awayTeamId];
    const home = state.teams[game.homeTeamId];
    if (!away || !home) continue;

    // 2a. Complete-Game Shutout or 12+ Strikeout / 1-Hit Pitching Gem
    const inspectPitchers = (
      pitchTeam: Team,
      oppTeam: Team,
      lines: BoxScore['awayPitching'],
      pitchScore: number,
      oppScore: number,
    ) => {
      const sp = lines[0];
      if (!sp) return;
      const isCgso = sp.outs >= 27 && sp.r === 0;
      const isDominantK = sp.so >= 12 && sp.er <= 2;
      const isOneHitGem = sp.outs >= 21 && sp.h <= 1 && sp.er === 0;
      if (!isCgso && !isDominantK && !isOneHitGem) return;

      candidates.push({
        priority: isCgso ? 95 : isDominantK ? 86 : 82,
        category: 'PITCHING_GEM',
        build: () => ({
          category: 'PITCHING_GEM',
          badgeLabel: isCgso
            ? 'CG SHUTOUT'
            : isDominantK
              ? `${sp.so}-K GEM`
              : '1-HIT GEM',
          team: pitchTeam,
          opponentCode: oppTeam.code,
          gameId: game.id,
          playerId: sp.playerId,
          playerName: sp.name,
          dateStr,
          headline: isCgso
            ? `COMPLETE-GAME SHUTOUT: ${pitchTeam.code}'s ${sp.name} Blanks ${oppTeam.city} ${pitchScore}-${oppScore}`
            : isDominantK
              ? `DOMINANT GEM: ${pitchTeam.code}'s ${sp.name} Strikes Out ${sp.so} Against ${oppTeam.city}`
              : `MASTERCLASS: ${pitchTeam.code}'s ${sp.name} Fires ${formatOutsAsIp(sp.outs)} Scoreless (${sp.h} H, ${sp.so} K) vs. ${oppTeam.code}`,
          subheadline: `${formatOutsAsIp(sp.outs)} IP · ${sp.h} H · ${sp.er} ER · ${sp.bb} BB · ${sp.so} K · Final: ${pitchTeam.code} ${pitchScore}, ${oppTeam.code} ${oppScore}`,
          analystTake: `${sp.name} controlled the zone all night at ${home.ballpark}, carving through ${oppTeam.city} ${oppTeam.mascot} in one of the sharpest outings of the week.`,
        }),
      });
    };
    inspectPitchers(
      away,
      home,
      boxScore.awayPitching,
      game.awayScore,
      game.homeScore,
    );
    inspectPitchers(
      home,
      away,
      boxScore.homePitching,
      game.homeScore,
      game.awayScore,
    );

    // 2b. Dramatic 9th-Inning / Extra-Inning Walk-Off Blast or Rally
    if (game.highlights.includes('WALK-OFF') && game.homeScore > game.awayScore) {
      const walkOffPlay = [...boxScore.scoringPlays]
        .reverse()
        .find((s) => s.toUpperCase().includes('WALK-OFF'));
      const isWalkOffHr = Boolean(
        walkOffPlay &&
          (walkOffPlay.includes('HR') || walkOffPlay.includes('Grand Slam')),
      );
      const hero =
        boxScore.playerOfTheGame &&
        boxScore.playerOfTheGame.teamId === home.id
          ? boxScore.playerOfTheGame
          : null;

      candidates.push({
        priority: isWalkOffHr ? 90 : 76,
        category: 'WALK_OFF',
        build: () => ({
          category: 'WALK_OFF',
          badgeLabel: 'WALK-OFF',
          team: home,
          opponentCode: away.code,
          gameId: game.id,
          playerId: hero?.playerId,
          playerName: hero?.playerName,
          dateStr,
          headline: isWalkOffHr
            ? `WALK-OFF BLAST: ${home.city} ${home.mascot} Stun ${away.code} ${game.homeScore}-${game.awayScore} in ${game.innings > 9 ? `${game.innings} Innings` : 'the 9th'}`
            : `WALK-OFF STUNNER: ${home.city} ${home.mascot} Rally Past ${away.code} ${game.homeScore}-${game.awayScore}`,
          subheadline: `${home.ballpark} · ${home.code} (${home.wins}-${home.losses}) top ${away.code} (${away.wins}-${away.losses})${game.innings > 9 ? ` · ${game.innings} Inn.` : ''}`,
          analystTake: walkOffPlay
            ? `Bedlam at ${home.ballpark} after ${walkOffPlay.replace(/^WALK-OFF!\s*/i, '')}, handing ${home.city} a dramatic home victory.`
            : `${home.city} walked it off in front of a roaring ${home.ballpark} crowd to take a thrilling ${game.homeScore}-${game.awayScore} win over ${away.city}.`,
        }),
      });
    }

    // 2c. Extra-Inning Marathon Thriller (11+ innings, 1-2 run margin)
    const margin = Math.abs(game.homeScore - game.awayScore);
    if (game.innings >= 11 && margin <= 2) {
      const winner = game.homeScore > game.awayScore ? home : away;
      const loser = game.homeScore > game.awayScore ? away : home;
      const wScore = Math.max(game.homeScore, game.awayScore);
      const lScore = Math.min(game.homeScore, game.awayScore);
      candidates.push({
        priority: game.innings >= 13 ? 84 : 72,
        category: 'EXTRA_INNINGS',
        build: () => ({
          category: 'EXTRA_INNINGS',
          badgeLabel: `${game.innings}-INN THRILLER`,
          team: winner,
          opponentCode: loser.code,
          gameId: game.id,
          dateStr,
          headline: `MARATHON THRILLER: ${winner.city} ${winner.mascot} Outlast ${loser.code} ${wScore}-${lScore} in ${game.innings} Innings`,
          subheadline: `${winner.code} (${winner.wins}-${winner.losses}) survive a ${game.innings}-inning battle at ${home.ballpark}`,
          analystTake: `Both bullpens emptied the tank across ${game.innings} tense innings before ${winner.city} finally broke through to edge ${loser.city} ${loser.mascot}.`,
        }),
      });
    }

    // 2d. Fictional Manager Ejected Arguing Disputed Replay / Out Call in Tight 1–2 Run Game
    if (margin >= 1 && margin <= 2) {
      const loser = game.homeScore > game.awayScore ? away : home;
      const winner = game.homeScore > game.awayScore ? home : away;
      const mgr = loser.staff?.manager;
      if (mgr && !mgr.vacant && mgr.name) {
        const disputeScenarios = [
          {
            short: 'Disputed Replay Call',
            detail: `Tempers boiled over in the 8th inning after a razor-thin replay review at home plate went against ${loser.city}, prompting umpires to toss Manager ${mgr.name} after a fiery argument.`,
          },
          {
            short: 'Disputed Out Call at 2nd Base',
            detail: `Manager ${mgr.name} raced out of the dugout in the late innings to contest a controversial out call on the basepaths, drawing an ejection as ${winner.city} clung to a tight ${game.awayScore}-${game.homeScore} edge.`,
          },
          {
            short: 'Heated Strike-Zone Dispute',
            detail: `Following a disputed third-strike call with runners in scoring position, Manager ${mgr.name} earned a fiery ejection from the home-plate umpire in ${loser.code}'s tight ${Math.min(game.awayScore, game.homeScore)}-${Math.max(game.awayScore, game.homeScore)} loss.`,
          },
          {
            short: 'Disputed Check-Swing Ruling',
            detail: `Manager ${mgr.name} was ejected late in the ballgame after storming onto the field to argue a disputed check-swing strikeout that stalled ${loser.city}'s comeback rally.`,
          },
        ];
        const scenario = pickRandom(disputeScenarios);
        candidates.push({
          priority: 74,
          category: 'MANAGER_EJECTION',
          build: () => ({
            category: 'MANAGER_EJECTION',
            badgeLabel: 'EJECTION',
            team: loser,
            opponentCode: winner.code,
            gameId: game.id,
            managerName: mgr.name,
            dateStr,
            headline: `EJECTED: ${loser.code} Manager ${mgr.name} Tossed After ${scenario.short} vs. ${winner.code}`,
            subheadline: `${loser.city} ${loser.mascot} (${loser.wins}-${loser.losses}) fall ${Math.min(game.awayScore, game.homeScore)}-${Math.max(game.awayScore, game.homeScore)} to ${winner.city} at ${home.ballpark}`,
            analystTake: scenario.detail,
          }),
        });
      }
    }
  }

  if (candidates.length === 0) return null;

  // Prefer rotating categories so we never repeat two Manager Ejections or Walk-Offs back-to-back
  const lastCat = lw.lastGameMomentCategory;
  candidates.sort((a, b) => {
    const aPenalty = a.category === lastCat ? -18 : 0;
    const bPenalty = b.category === lastCat ? -18 : 0;
    return b.priority + bPenalty - (a.priority + aPenalty);
  });

  const best = candidates[0];
  return commitMoment(best.build());
}

/**
 * Checks all 30 active PLB rosters for iconic career milestones (500/400/300 HR,
 * 3,000/2,000 H, 200 W, 2,000 K, 300 SV) and publishes each milestone once.
 */
export function evaluateDailyCareerMilestonesToWire(
  state: SeasonState,
  dateStr: string,
): LeagueWireItem | null {
  if (state.phase !== 'REGULAR') return null;
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  const announced = new Set(lw.announcedMilestoneKeys ?? []);

  const hitterThresholds: Array<{
    key: string;
    stat: 'HR' | 'H' | 'RBI';
    mark: number;
    label: string;
  }> = [
    {key: 'HR_500', stat: 'HR', mark: 500, label: '500 Career Home Runs'},
    {key: 'HR_400', stat: 'HR', mark: 400, label: '400 Career Home Runs'},
    {key: 'HR_300', stat: 'HR', mark: 300, label: '300 Career Home Runs'},
    {key: 'H_3000', stat: 'H', mark: 3000, label: '3,000 Career Hits'},
    {key: 'H_2000', stat: 'H', mark: 2000, label: '2,000 Career Hits'},
    {key: 'RBI_1000', stat: 'RBI', mark: 1000, label: '1,000 Career RBI'},
  ];

  const pitcherThresholds: Array<{
    key: string;
    stat: 'W' | 'SO' | 'SV';
    mark: number;
    label: string;
  }> = [
    {key: 'W_200', stat: 'W', mark: 200, label: '200 Career Wins'},
    {key: 'SO_2000', stat: 'SO', mark: 2000, label: '2,000 Career Strikeouts'},
    {key: 'SV_300', stat: 'SV', mark: 300, label: '300 Career Saves'},
  ];

  for (const tid of state.teamOrder) {
    const team = state.teams[tid];
    if (!team) continue;
    for (const p of team.roster) {
      const c = p.careerStats;
      if (!isPitcherPlayer(p)) {
        const totHr = (c?.HR ?? 0) + (p.batting?.hr ?? 0);
        const totH = (c?.H ?? 0) + (p.batting?.h ?? 0);
        const totRbi = (c?.RBI ?? 0) + (p.batting?.rbi ?? 0);
        for (const t of hitterThresholds) {
          const val = t.stat === 'HR' ? totHr : t.stat === 'H' ? totH : totRbi;
          const mKey = `${p.id}_${t.key}`;
          if (val >= t.mark && !announced.has(mKey)) {
            lw.announcedMilestoneKeys!.push(mKey);
            return publishGameMomentToWire(state, {
              category: 'MILESTONE',
              badgeLabel: 'MILESTONE',
              team,
              playerId: p.id,
              playerName: p.name,
              dateStr,
              headline: `CAREER MILESTONE: ${team.code}'s ${p.name} Reaches ${t.label}!`,
              subheadline: `${team.city} ${team.mascot} (${team.wins}-${team.losses}) · ${p.position} · Age ${p.age}`,
              analystTake: `A standing ovation for ${p.name}, who crossed the historic ${t.label} plateau in ${state.year} PLB play.`,
            });
          }
        }
      } else {
        const totW = (c?.W ?? 0) + (p.pitching?.w ?? 0);
        const totSo = (c?.pitcherSO ?? 0) + (p.pitching?.so ?? 0);
        const totSv = (c?.SV ?? 0) + (p.pitching?.sv ?? 0);
        for (const t of pitcherThresholds) {
          const val = t.stat === 'W' ? totW : t.stat === 'SO' ? totSo : totSv;
          const mKey = `${p.id}_${t.key}`;
          if (val >= t.mark && !announced.has(mKey)) {
            lw.announcedMilestoneKeys!.push(mKey);
            return publishGameMomentToWire(state, {
              category: 'MILESTONE',
              badgeLabel: 'MILESTONE',
              team,
              playerId: p.id,
              playerName: p.name,
              dateStr,
              headline: `CAREER MILESTONE: ${team.code}'s ${p.name} Reaches ${t.label}!`,
              subheadline: `${team.city} ${team.mascot} (${team.wins}-${team.losses}) · ${p.role} · Age ${p.age}`,
              analystTake: `Historic achievement on the mound as ${p.name} joined the ${t.label} club during the ${state.year} PLB campaign.`,
            });
          }
        }
      }
    }
  }
  return null;
}

export function publishLeagueAlertToWire(
  state: SeasonState,
  params: {
    idPrefix?: string;
    dateStr?: string;
    headline: string;
    subheadline: string;
    analystTake?: string;
  },
): LeagueWireItem {
  hydrateSeasonLeagueWire(state);
  const dateStr = params.dateStr ?? getActiveDateStr(state);
  const item: LeagueWireItem = {
    id: `wire_alert_${params.idPrefix ?? 'club'}_${state.year}_${state.currentDayIndex}_${Date.now()}`,
    kind: 'CLUB_ALERT',
    dayIndex: state.currentDayIndex,
    dateStr,
    headline: sanitizeWireText(params.headline),
    subheadline: sanitizeWireText(params.subheadline),
    analystTake: params.analystTake
      ? sanitizeWireText(params.analystTake)
      : undefined,
    read: false,
  };
  pushWireItem(state, item);
  return item;
}

export function publishLeagueAwardsToWire(
  state: SeasonState,
  params: {
    dayIndex: number;
    dateStr: string;
    headline: string;
    subheadline: string;
    awardMeta: LeagueAwardWireMeta;
  },
): LeagueWireItem {
  hydrateSeasonLeagueWire(state);
  const item: LeagueWireItem = {
    id: `wire_award_${params.awardMeta.periodType.toLowerCase()}_${params.awardMeta.periodKey}`,
    kind: 'LEAGUE_AWARDS',
    dayIndex: params.dayIndex,
    dateStr: params.dateStr,
    headline: sanitizeWireText(params.headline),
    subheadline: sanitizeWireText(params.subheadline),
    read: false,
    awardMeta: params.awardMeta,
  };
  const lw = state.leagueWire!;
  lw.items = [item, ...lw.items.filter((x) => x.id !== item.id)].slice(
    0,
    MAX_WIRE_ITEMS,
  );
  return item;
}

export function generateAiBlockbusterTrade(
  state: SeasonState,
): LeagueWireItem | null {
  if (!isTradeWindowOpen(state)) return null;
  hydrateSeasonLeagueWire(state);

  const aiTeams = Object.values(state.teams).filter(
    (t) => t.id !== state.userTeamId,
  );
  if (aiTeams.length < 4) return null;

  const profiles = aiTeams.map((team) => ({
    team,
    profile: computeClubTradeProfile(team, state),
  }));

  const buyers = profiles
    .filter((x) => x.profile.direction === 'Contender')
    .sort(() => Math.random() - 0.5);
  const sellers = profiles
    .filter(
      (x) =>
        x.profile.direction === 'Rebuilding' ||
        x.profile.direction === 'Bubble',
    )
    .sort((a, b) => {
      if (
        a.profile.direction === 'Rebuilding' &&
        b.profile.direction !== 'Rebuilding'
      ) {
        return -1;
      }
      if (
        b.profile.direction === 'Rebuilding' &&
        a.profile.direction !== 'Rebuilding'
      ) {
        return 1;
      }
      return Math.random() - 0.5;
    });

  if (buyers.length === 0 || sellers.length === 0) return null;

  for (const buyerEntry of buyers.slice(0, 5)) {
    const buyer = buyerEntry.team;
    const buyerProf = buyerEntry.profile;

    for (const sellerEntry of sellers.slice(0, 6)) {
      const seller = sellerEntry.team;
      if (seller.id === buyer.id) continue;
      const sellerProf = sellerEntry.profile;

      // Find a headline 75+ OVR veteran on Seller's active roster (never draft-locked, not injured)
      const headliner = [...seller.roster]
        .filter(
          (p) =>
            p.overall >= 75 &&
            p.age >= 26 &&
            !isPlayerInjured(p) &&
            !isPlayerTradeLocked(p, state.year),
        )
        .sort((a, b) => {
          const aNeed = buyerProf.needs.includes(a.position) ? 8 : 0;
          const bNeed = buyerProf.needs.includes(b.position) ? 8 : 0;
          const aRental = (a.contract?.yearsRemaining ?? 2) <= 2 ? 4 : 0;
          const bRental = (b.contract?.yearsRemaining ?? 2) <= 2 ? 4 : 0;
          return b.overall + bNeed + bRental - (a.overall + aNeed + aRental);
        })[0];

      if (!headliner) continue;

      const headlinerVal = evaluatePlayerTradeValue(
        headliner,
        buyerProf,
        'PARTNER_RECEIVING',
      );

      // Build buyer's outgoing package: 1-2 unlocked young prospects + optional Draft Pick (Rd 1-3)
      const buyerProspects = [...(buyer.minorRoster ?? [])]
        .filter((p) => !isPlayerTradeLocked(p, state.year) && p.age <= 25)
        .map((p) => ({
          p,
          val: evaluatePlayerTradeValue(p, sellerProf, 'PARTNER_RECEIVING'),
        }))
        .sort((a, b) => b.val - a.val);

      const buyerPicks = getTradableDraftPicksForTeam(state, buyer.id)
        .filter((pk) => pk.round <= 3)
        .map((pk) => ({
          pk,
          val: evaluateDraftPickTradeValue(
            pk,
            state,
            sellerProf,
            'PARTNER_RECEIVING',
          ).value,
        }));

      const outPlayerIds: string[] = [];
      const outPickIds: string[] = [];
      let packageVal = 0;

      if (buyerProspects[0]) {
        outPlayerIds.push(buyerProspects[0].p.id);
        packageVal += buyerProspects[0].val;
      }

      if (packageVal < headlinerVal * 0.85 && buyerPicks.length > 0) {
        const targetGap = headlinerVal - packageVal;
        const bestPick = [...buyerPicks].sort(
          (a, b) => Math.abs(a.val - targetGap) - Math.abs(b.val - targetGap),
        )[0];
        if (bestPick) {
          outPickIds.push(bestPick.pk.id);
          packageVal += bestPick.val;
        }
      }

      if (packageVal < headlinerVal * 0.82 && buyerProspects[1]) {
        outPlayerIds.push(buyerProspects[1].p.id);
        packageVal += buyerProspects[1].val;
      }

      if (outPlayerIds.length + outPickIds.length === 0) continue;

      const analystTake = `Pennant-chasing ${buyer.city} (${buyer.wins}-${buyer.losses}) lands ${headliner.position} ${headliner.name} (${headliner.overall} OVR, ${formatSalaryM(headliner.contract?.salary ?? 1)}) to fortify their stretch run, while ${seller.city} reloads its farm pipeline and draft capital.`;

      const res = executeAiToAiTrade(state, {
        teamAId: buyer.id,
        teamBId: seller.id,
        teamAPlayerIds: outPlayerIds,
        teamAPickIds: outPickIds,
        teamBPlayerIds: [headliner.id],
        teamBPickIds: [],
        analystQuote: analystTake,
      });

      if (!res.ok) continue;

      const dateStr = getActiveDateStr(state);
      const item: LeagueWireItem = {
        id: `wire_tr_${res.record?.id ?? Date.now()}`,
        kind: 'BLOCKBUSTER_TRADE',
        dayIndex: state.currentDayIndex,
        dateStr,
        headline: `BLOCKBUSTER: ${buyer.code} Acquire ${headliner.position} ${headliner.name} (${headliner.overall} OVR) From ${seller.code}`,
        subheadline: `${buyer.city} ${buyer.mascot} (${buyer.wins}-${buyer.losses}) ⇄ ${seller.city} ${seller.mascot} (${seller.wins}-${seller.losses})`,
        analystTake,
        read: false,
        tradeSideA: {
          teamId: buyer.id,
          teamCode: buyer.code,
          teamName: `${buyer.city} ${buyer.mascot}`,
          teamColor: buyer.primaryColor,
          acquired: res.teamAAcquiredLabels,
        },
        tradeSideB: {
          teamId: seller.id,
          teamCode: seller.code,
          teamName: `${seller.city} ${seller.mascot}`,
          teamColor: seller.primaryColor,
          acquired: res.teamBAcquiredLabels,
        },
      };

      pushWireItem(state, item);
      return item;
    }
  }

  return null;
}

// ============================================================================
// 5. AI-INITIATED INCOMING TRADE OFFERS TO THE USER
// ============================================================================

function snapshotPlayerAsset(p: Player): IncomingTradeAssetSnapshot {
  const isPlb = p.level === 'PLB';
  return {
    kind: 'PLAYER',
    id: p.id,
    name: p.name,
    label: `${p.name} (${p.position}, ${isPlb ? 'PLB' : 'MiLB'})`,
    position: p.position,
    age: p.age,
    overall: p.overall,
    potential: p.potential,
    level: p.level,
    salaryM: isPlb ? round1(getPlayerCurrentSeasonSalaryM(p)) : 0,
    fanSentiment: getSafeFanSentiment(p),
  };
}

function snapshotPickAsset(
  pk: DraftPickAsset,
  state: SeasonState,
  ownerId: string,
): IncomingTradeAssetSnapshot {
  const origCode =
    state.teams[pk.originalTeamId]?.code ?? pk.originalTeamId.toUpperCase();
  const isOwn = pk.originalTeamId === ownerId;
  return {
    kind: 'PICK',
    id: pk.id,
    name: `${pk.year} Rd ${pk.round} Pick${isOwn ? '' : ` (via ${origCode})`}`,
    label: `${pk.year} Rd ${pk.round} Pick${isOwn ? '' : ` (via ${origCode})`}`,
    year: pk.year,
    round: pk.round,
    originalTeamCode: origCode,
  };
}

function buildIncomingOfferImpactChips(
  requestedPlayers: Player[],
  offeredPlayers: Player[],
  offeredPicks: DraftPickAsset[],
): IncomingTradeImpactChip[] {
  const chips: IncomingTradeImpactChip[] = [];

  const belovedOut = requestedPlayers.filter((p) => isFanFavoritePlayer(p));
  const enemyOut = requestedPlayers.filter((p) => isPublicEnemyPlayer(p));

  if (belovedOut.length > 0) {
    const loss = Math.min(15, 13 + (belovedOut.length - 1) * 2);
    chips.push({
      label: `-${loss}% Fan Approval (Fan Favorite ${belovedOut[0].name})`,
      tone: 'negative',
    });
    chips.push({label: '-4% Team Morale', tone: 'negative'});
  } else if (enemyOut.length > 0) {
    const gain = Math.min(8, 5 * enemyOut.length);
    chips.push({
      label: `+${gain}% Fan Approval (Shipping Booed Contract)`,
      tone: 'positive',
    });
  }

  const incomingStar = offeredPlayers.some((p) => p.overall >= 80);
  const incomingTopPick = offeredPicks.some((pk) => pk.round === 1);
  if (incomingStar) {
    chips.push({label: '+4% Fan Approval · +2% Morale (Star In)', tone: 'positive'});
  } else if (incomingTopPick) {
    chips.push({label: '+1% Fan Approval · +2% Owner (1st-Rd Pick)', tone: 'gold'});
  }

  const outSal = round1(
    requestedPlayers.reduce(
      (s, p) => s + (p.level === 'PLB' ? getPlayerCurrentSeasonSalaryM(p) : 0),
      0,
    ),
  );
  const inSal = round1(
    offeredPlayers.reduce(
      (s, p) => s + (p.level === 'PLB' ? getPlayerCurrentSeasonSalaryM(p) : 0),
      0,
    ),
  );
  const netSal = round1(inSal - outSal);
  if (Math.abs(netSal) >= 0.3) {
    chips.push({
      label: `Payroll ${formatCreditsM(netSal, true)}`,
      tone: netSal < 0 ? 'positive' : 'neutral',
    });
  }

  if (chips.length === 0) {
    chips.push({label: 'Balanced Clubhouse Impact', tone: 'neutral'});
  }
  return chips.slice(0, 4);
}

export function expireStaleIncomingTradeOffers(state: SeasonState): number {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  const tradeWindowClosed = !isTradeWindowOpen(state);
  let expiredCount = 0;
  for (const offer of lw.incomingOffers) {
    if (offer.status !== 'PENDING') continue;
    if (tradeWindowClosed || state.currentDayIndex >= offer.expiresDayIndex) {
      offer.status = 'EXPIRED';
      expiredCount++;
      if (lw.activeUrgentOfferId === offer.id) {
        lw.activeUrgentOfferId = null;
      }
    }
  }
  return expiredCount;
}

export function handleTradeDeadlinePassedIfNeeded(
  state: SeasonState,
): boolean {
  if (state.phase !== 'REGULAR') return false;
  if (isTradeWindowOpen(state)) return false;
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;

  const expiredCount = expireStaleIncomingTradeOffers(state);
  if (lw.tradeDeadlineAnnouncedYear === state.year) return false;
  lw.tradeDeadlineAnnouncedYear = state.year;

  const dateStr = getActiveDateStr(state);
  const expiredClause =
    expiredCount > 0
      ? ` ${expiredCount} pending unanswered trade ${expiredCount === 1 ? 'offer' : 'offers'} automatically expired.`
      : '';
  const headline = `TRADE DEADLINE PASSED: Day ${TRADE_DEADLINE_DAY} Window Closed Across PLB`;
  const subheadline = `All 30 PLB rosters are now locked for the stretch run and postseason until ${state.year + 1}.${expiredClause}`;
  const analystTake =
    'No further trades can be completed by any club this season — contenders and rebuilders alike must finish the campaign with their current Pro roster and Minor League depth, plus Free Agents.';

  publishLeagueAlertToWire(state, {
    idPrefix: 'tdl_passed',
    dateStr,
    headline,
    subheadline,
    analystTake,
  });

  applyPulseDelta(state, {
    category: 'TRADE',
    dateStr,
    summary: `Day ${TRADE_DEADLINE_DAY} Trade Deadline has passed — all 30 PLB rosters are locked until next season.${expiredClause}`,
  });

  state.lastSimSummary = `Day ${TRADE_DEADLINE_DAY} Trade Deadline Passed! Rosters are now locked across the PLB for the stretch run.${expiredClause}`;
  return true;
}

export function generateIncomingTradeOffer(
  state: SeasonState,
): IncomingTradeOffer | null {
  if (!isTradeWindowOpen(state)) return null;
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;

  expireStaleIncomingTradeOffers(state);
  const activePending = lw.incomingOffers.filter((o) => o.status === 'PENDING');
  if (activePending.length >= 2) return null;

  const userTeam = state.teams[state.userTeamId];
  if (!userTeam) return null;

  const alreadyTargetedPlayerIds = new Set(
    activePending.flatMap((o) => o.userRequestedPlayerIds),
  );
  const activeRivalIds = new Set(activePending.map((o) => o.rivalTeamId));

  // Score user's unlocked players (Trade Block prioritized, then hot performers / high OVR / upside youth)
  const unlockedUserPlayers = [
    ...userTeam.roster,
    ...(userTeam.minorRoster ?? []),
  ].filter(
    (p) =>
      !isPlayerTradeLocked(p, state.year) &&
      !isPlayerInjured(p) &&
      !alreadyTargetedPlayerIds.has(p.id),
  );
  if (unlockedUserPlayers.length === 0) return null;

  const scoredTargets = unlockedUserPlayers.map((p) => {
    let score = p.overall * 0.8 + p.potential * 0.2;
    if (p.onTradeBlock) score += 45;
    if (p.level === 'PLB') {
      if (!isPitcherPlayer(p) && p.batting.ab >= 25) {
        const hs = computeHitterStats(p.batting, {
          defenseRating: p.defense,
          position: p.position,
        });
        if (hs.ops >= 0.82) score += 14;
        if (hs.war >= 1.5) score += 8;
      } else if (isPitcherPlayer(p) && p.pitching.outs >= 24) {
        const ps = computePitcherStats(p.pitching, {role: p.role});
        if (ps.era <= 3.35) score += 14;
        if (ps.war >= 1.5) score += 8;
      }
    } else if (p.age <= 23 && p.potential >= 78) {
      score += 12;
    }
    return {player: p, score: score + Math.random() * 8};
  });

  scoredTargets.sort((a, b) => b.score - a.score);
  const targetPool = scoredTargets.slice(0, Math.min(6, scoredTargets.length));
  const chosenTarget = pickRandom(targetPool).player;

  // Choose an appropriate rival club (contender for PLB vet/star, rebuilder for prospect/youth)
  const candidateRivals = Object.values(state.teams)
    .filter((t) => t.id !== state.userTeamId && !activeRivalIds.has(t.id))
    .map((team) => {
      const prof = computeClubTradeProfile(team, state);
      let fit = Math.random() * 10;
      if (prof.needs.includes(chosenTarget.position)) fit += 14;
      if (chosenTarget.level === 'PLB' && chosenTarget.overall >= 66) {
        if (prof.direction === 'Contender') fit += 12;
        else if (prof.direction === 'Bubble') fit += 6;
      } else if (chosenTarget.age <= 24 && chosenTarget.potential >= 76) {
        if (prof.direction === 'Rebuilding') fit += 14;
      }
      return {team, prof, fit};
    })
    .sort((a, b) => b.fit - a.fit);

  for (const rivalEntry of candidateRivals.slice(0, 6)) {
    const rival = rivalEntry.team;
    const rivalProf = rivalEntry.prof;
    const targetVal = evaluatePlayerTradeValue(
      chosenTarget,
      rivalProf,
      'PARTNER_RECEIVING',
    );

    // Gather unlocked rival assets (prospects, picks, and depth/comparable PLB players)
    type RivalPiece = {
      kind: 'PLAYER' | 'PICK';
      id: string;
      val: number;
      player?: Player;
      pick?: DraftPickAsset;
      isProspect?: boolean;
    };

    const rivalPieces: RivalPiece[] = [];
    for (const mp of rival.minorRoster ?? []) {
      if (isPlayerTradeLocked(mp, state.year) || isPlayerInjured(mp)) continue;
      rivalPieces.push({
        kind: 'PLAYER',
        id: mp.id,
        val: evaluatePlayerTradeValue(mp, rivalProf, 'PARTNER_GIVING'),
        player: mp,
        isProspect: true,
      });
    }
    for (const pk of getTradableDraftPicksForTeam(state, rival.id)) {
      rivalPieces.push({
        kind: 'PICK',
        id: pk.id,
        val: evaluateDraftPickTradeValue(pk, state, rivalProf, 'PARTNER_GIVING')
          .value,
        pick: pk,
      });
    }
    for (const rp of rival.roster) {
      if (isPlayerTradeLocked(rp, state.year) || isPlayerInjured(rp)) continue;
      // Rival contenders keep their very top 82+ core unless targeting a true star
      if (
        rivalProf.direction === 'Contender' &&
        rp.overall >= 82 &&
        chosenTarget.overall < 80
      ) {
        continue;
      }
      rivalPieces.push({
        kind: 'PLAYER',
        id: rp.id,
        val: evaluatePlayerTradeValue(rp, rivalProf, 'PARTNER_GIVING'),
        player: rp,
        isProspect: false,
      });
    }

    if (rivalPieces.length === 0) continue;

    // Build a realistic 1-3 asset package matching targetVal (+/- 16%)
    const chosenOfferedPlayers: Player[] = [];
    const chosenOfferedPicks: DraftPickAsset[] = [];
    const usedIds = new Set<string>();
    const desiredVal = targetVal * (0.94 + Math.random() * 0.16);
    let currentVal = 0;

    for (let step = 0; step < 3; step++) {
      const remaining = desiredVal - currentVal;
      if (step > 0 && remaining <= desiredVal * 0.14) break;
      const available = rivalPieces.filter((x) => !usedIds.has(x.id));
      if (available.length === 0) break;

      // Prefer a mix of prospect/player + draft pick rather than 3 picks
      const ranked = available
        .map((piece) => {
          const dist = Math.abs(piece.val - remaining);
          const varietyBonus =
            step === 0 && piece.kind === 'PLAYER'
              ? -4
              : step >= 1 && piece.kind === 'PICK'
                ? -3
                : 0;
          return {piece, rankScore: dist + varietyBonus};
        })
        .sort((a, b) => a.rankScore - b.rankScore);

      const pickItem = ranked[0]?.piece;
      if (!pickItem) break;
      if (step > 0 && currentVal + pickItem.val > desiredVal * 1.24) break;

      usedIds.add(pickItem.id);
      currentVal += pickItem.val;
      if (pickItem.kind === 'PLAYER' && pickItem.player) {
        chosenOfferedPlayers.push(pickItem.player);
      } else if (pickItem.kind === 'PICK' && pickItem.pick) {
        chosenOfferedPicks.push(pickItem.pick);
      }
    }

    if (chosenOfferedPlayers.length + chosenOfferedPicks.length === 0) continue;

    // Verify full legality through the authoritative evaluator
    const evalRes = evaluateTradeProposal(state, {
      partnerTeamId: rival.id,
      userPlayerIds: [chosenTarget.id],
      userPickIds: [],
      partnerPlayerIds: chosenOfferedPlayers.map((p) => p.id),
      partnerPickIds: chosenOfferedPicks.map((pk) => pk.id),
    });
    if (!evalRes.valid) continue;

    // Classify Trade Fairness from user's perspective (partnerOfferValue vs userOfferValue)
    const ratioForUser =
      evalRes.partnerOfferValue / Math.max(4, evalRes.userOfferValue);
    const hasUpsideYouth = chosenOfferedPlayers.some(
      (p) => p.age <= 23 && p.potential >= 82,
    );
    let fairness: IncomingTradeFairness = 'Fair Value';
    if (ratioForUser >= 1.1) {
      fairness = 'Slight Favor: You';
    } else if (ratioForUser <= 0.88) {
      fairness = hasUpsideYouth ? 'High-Upside Gamble' : 'Slight Favor: Rival';
    } else if (hasUpsideYouth && chosenOfferedPlayers.every((p) => p.level === 'MILB')) {
      fairness = 'High-Upside Gamble';
    }

    // Craft authentic 1-sentence Rival GM Pitch
    const offeredSummary =
      chosenOfferedPlayers.length > 0 && chosenOfferedPicks.length > 0
        ? `young talent and draft capital`
        : chosenOfferedPicks.length > 0
          ? `draft capital`
          : chosenOfferedPlayers.length > 1
            ? `${chosenOfferedPlayers.length} club assets`
            : `${chosenOfferedPlayers[0].position} ${chosenOfferedPlayers[0].name}`;

    const roleTag =
      chosenTarget.role === 'CL'
        ? 'veteran closer'
        : chosenTarget.role === 'SP'
          ? 'rotation arm'
          : chosenTarget.level === 'MILB'
            ? `high-upside ${chosenTarget.position} prospect`
            : `${chosenTarget.position} bat`;

    const currentDayNum = getCurrentSeasonDayNumber(state);
    const isFinalDeadlineDay = currentDayNum === TRADE_DEADLINE_DAY;
    const isDeadlineStretch =
      state.currentDayIndex >= DEADLINE_URGENCY_START_DAY_INDEX &&
      state.currentDayIndex <= TRADE_DEADLINE_DAY_INDEX;
    const daysToDeadline = Math.max(0, TRADE_DEADLINE_DAY - currentDayNum);

    const gmPitch = isFinalDeadlineDay
      ? `FINAL DAY (Day ${TRADE_DEADLINE_DAY}) Trade Deadline push! ${rival.city} (${rival.wins}-${rival.losses}) is putting ${offeredSummary} on the table for ${chosenTarget.name} — take it before the window slams shut tonight.`
      : isDeadlineStretch
        ? `With only ${daysToDeadline} ${daysToDeadline === 1 ? 'day' : 'days'} left before the Day ${TRADE_DEADLINE_DAY} Trade Deadline, ${rival.city} (${rival.wins}-${rival.losses}) wants ${chosenTarget.name} and is offering ${offeredSummary} right now.`
        : chosenTarget.onTradeBlock
          ? `We noticed ${chosenTarget.name} is on your Trade Block — ${rival.city} (${rival.wins}-${rival.losses}) is ready to send ${offeredSummary} to get a deal done today.`
          : rivalProf.direction === 'Contender'
            ? `In a tight ${rival.league} ${rival.division} race, we need a ${roleTag} like ${chosenTarget.name} and are offering ${offeredSummary} right now.`
            : rivalProf.direction === 'Rebuilding'
              ? `As we build for the future in ${rival.city}, ${chosenTarget.name} fits our timeline — we're putting ${offeredSummary} on the table.`
              : `Our front office has been tracking ${chosenTarget.name} closely and believes sending ${offeredSummary} gives both clubs a clean win-win.`;

    const dateStr = getActiveDateStr(state);
    const offer: IncomingTradeOffer = {
      id: `offer_${state.year}_${state.currentDayIndex}_${rival.id}_${Date.now()}`,
      dayIndex: state.currentDayIndex,
      dateStr,
      expiresDayIndex: Math.min(
        state.currentDayIndex + 10,
        TRADE_DEADLINE_DAY_INDEX + 1,
      ),
      status: 'PENDING',
      rivalTeamId: rival.id,
      rivalTeamName: `${rival.city} ${rival.mascot}`,
      rivalTeamCode: rival.code,
      rivalTeamColor: rival.primaryColor,
      rivalRecord: `${rival.wins}-${rival.losses}`,
      rivalDirection: rivalProf.direction,
      fairness,
      gmPitch,
      rivalOfferedPlayerIds: chosenOfferedPlayers.map((p) => p.id),
      rivalOfferedPickIds: chosenOfferedPicks.map((pk) => pk.id),
      userRequestedPlayerIds: [chosenTarget.id],
      userRequestedPickIds: [],
      offeredAssets: [
        ...chosenOfferedPlayers.map(snapshotPlayerAsset),
        ...chosenOfferedPicks.map((pk) =>
          snapshotPickAsset(pk, state, rival.id),
        ),
      ],
      requestedAssets: [snapshotPlayerAsset(chosenTarget)],
      impactChips: buildIncomingOfferImpactChips(
        [chosenTarget],
        chosenOfferedPlayers,
        chosenOfferedPicks,
      ),
      read: false,
    };

    lw.incomingOffers = [offer, ...lw.incomingOffers].slice(
      0,
      MAX_INCOMING_OFFERS,
    );
    lw.activeUrgentOfferId = offer.id;

    pushWireItem(state, {
      id: `wire_offer_${offer.id}`,
      kind: 'TRADE_OFFER',
      dayIndex: state.currentDayIndex,
      dateStr,
      headline: `INCOMING OFFER: ${rival.code} Targeting ${chosenTarget.position} ${chosenTarget.name} (${chosenTarget.overall} OVR)`,
      subheadline: `${rival.city} ${rival.mascot} (${rival.wins}-${rival.losses} · ${rivalProf.direction}) · ${fairness}`,
      analystTake: gmPitch,
      read: false,
      offerId: offer.id,
    });

    state.lastSimSummary = `INCOMING TRADE OFFER from ${rival.city} ${rival.mascot} (${rival.code}) targeting ${chosenTarget.name}!`;
    return offer;
  }

  return null;
}

export function acceptIncomingTradeOffer(
  state: SeasonState,
  offerId: string,
): TradeExecutionResult {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  if (!isTradeWindowOpen(state)) {
    expireStaleIncomingTradeOffers(state);
    return {
      ok: false,
      message: TRADE_DEADLINE_PASSED_MESSAGE,
      evaluation: evaluateTradeProposal(state, {
        partnerTeamId: '',
        userPlayerIds: [],
        userPickIds: [],
        partnerPlayerIds: [],
        partnerPickIds: [],
      }),
    };
  }
  const offer = lw.incomingOffers.find((o) => o.id === offerId);
  if (!offer || offer.status !== 'PENDING') {
    return {
      ok: false,
      message: 'This incoming trade offer is no longer active.',
      evaluation: evaluateTradeProposal(state, {
        partnerTeamId: '',
        userPlayerIds: [],
        userPickIds: [],
        partnerPlayerIds: [],
        partnerPickIds: [],
      }),
    };
  }

  const res = executeTradeProposal(
    state,
    {
      partnerTeamId: offer.rivalTeamId,
      userPlayerIds: offer.userRequestedPlayerIds,
      userPickIds: offer.userRequestedPickIds,
      partnerPlayerIds: offer.rivalOfferedPlayerIds,
      partnerPickIds: offer.rivalOfferedPickIds,
    },
    {
      forceAccept: true,
      customGmQuote: `"${offer.gmPitch}"`,
    },
  );

  if (res.ok) {
    offer.status = 'ACCEPTED';
    offer.read = true;
    if (res.gradeReport) {
      offer.completedGradeReport = res.gradeReport;
    }
    const wireIt = lw.items.find((it) => it.offerId === offer.id);
    if (wireIt) {
      wireIt.read = true;
      if (res.gradeReport) {
        wireIt.analystTake = `Trade Grade ${res.gradeReport.grade}: ${res.gradeReport.rationale}`;
      }
    }
  } else {
    // Assets moved elsewhere -> expire cleanly
    offer.status = 'EXPIRED';
    offer.read = true;
    if (lw.activeUrgentOfferId === offer.id) {
      lw.activeUrgentOfferId = null;
    }
  }
  return res;
}

const DECLINE_GM_RESPONSES = [
  "Understood — we'll check back before the Day 100 Trade Deadline if your price comes down.",
  "Fair enough. Keep our number handy if your roster needs shift over the next few weeks.",
  "Appreciate the quick answer. We'll pivot to other clubs on our board for now.",
  "No hard feelings — we knew it was an aggressive ask. Let's revisit before the Day 100 deadline.",
];

export function declineIncomingTradeOffer(
  state: SeasonState,
  offerId: string,
): IncomingTradeOffer | null {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  const offer = lw.incomingOffers.find((o) => o.id === offerId);
  if (!offer || offer.status !== 'PENDING') return null;

  offer.status = 'DECLINED';
  offer.read = true;
  offer.declineResponse = pickRandom(DECLINE_GM_RESPONSES);
  const wireIt = lw.items.find((it) => it.offerId === offer.id);
  if (wireIt) wireIt.read = true;
  return offer;
}

export function dismissActiveUrgentOffer(state: SeasonState): void {
  if (state.leagueWire) {
    state.leagueWire.activeUrgentOfferId = null;
  }
}

export function markIncomingOfferCountered(
  state: SeasonState,
  offerId: string,
): IncomingTradeOffer | null {
  hydrateSeasonLeagueWire(state);
  if (!isTradeWindowOpen(state)) {
    expireStaleIncomingTradeOffers(state);
    return null;
  }
  const lw = state.leagueWire!;
  const offer = lw.incomingOffers.find((o) => o.id === offerId);
  if (!offer) return null;
  offer.read = true;
  if (lw.activeUrgentOfferId === offer.id) {
    lw.activeUrgentOfferId = null;
  }
  const wireIt = lw.items.find((it) => it.offerId === offer.id);
  if (wireIt) wireIt.read = true;
  return offer;
}

// ============================================================================
// 6. AUTONOMOUS INSIDER PLAYER INTERVIEWS (ZERO USER CHOICES — DYNAMIC ENGINE)
// ============================================================================

const INTERVIEW_TOPIC_GATED_VERSION = 3;

const REPORTER_NAMES = [
  'Elena Vance (PLB Insider)',
  'Marcus Cole (Beat Desk)',
  'Devon Patel (Clubhouse Beat)',
  'Hanna Cho (PLB Wire)',
  'Tomas Vega (Press Box)',
];

const VALID_PERSONALITY_TRAITS: readonly PlayerPersonalityTrait[] = [
  'TEAM_LEADER',
  'VOLATILE',
  'MEDIA_DARLING',
  'SHY_RESERVED',
  'COMPETITIVE',
  'MERCENARY',
];

export const PERSONALITY_TRAIT_LABELS: Record<PlayerPersonalityTrait, string> = {
  TEAM_LEADER: 'Team Leader',
  VOLATILE: 'Volatile',
  MEDIA_DARLING: 'Media Darling',
  SHY_RESERVED: 'Shy / Reserved',
  COMPETITIVE: 'Competitive',
  MERCENARY: 'Mercenary',
};

function isValidPersonalityTrait(
  val: unknown,
): val is PlayerPersonalityTrait {
  return (
    typeof val === 'string' &&
    (VALID_PERSONALITY_TRAITS as readonly string[]).includes(val)
  );
}

function deterministicWireHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pickSeeded<T>(arr: readonly T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

export function getPersonalityTraitLabel(trait: PlayerPersonalityTrait): string {
  return PERSONALITY_TRAIT_LABELS[trait] ?? 'Competitive';
}

export function getPlayerPersonalityTrait(player: Player): PlayerPersonalityTrait {
  if (isValidPersonalityTrait(player.personalityTrait)) {
    return player.personalityTrait;
  }

  // Map existing draft 1-on-1 interview makeup traits cleanly when present
  const makeup = (player.interviewMakeupTrait ?? '').toLowerCase();
  if (makeup.includes('leader') || makeup.includes('baseball iq')) {
    return 'TEAM_LEADER';
  }
  if (makeup.includes('competitor') || makeup.includes('work ethic')) {
    return 'COMPETITIVE';
  }
  if (makeup.includes('composed')) {
    return 'SHY_RESERVED';
  }
  if (makeup.includes('coachable')) {
    return 'MEDIA_DARLING';
  }

  // Deterministic weighted assignment across all 6 traits using player profile
  const h = deterministicWireHash(
    `${player.id}|${player.name}|${player.portraitSeed ?? 0}`,
  );
  const salary = player.contract?.salary ?? 1.0;
  const fanSent = getSafeFanSentiment(player);
  const pool: PlayerPersonalityTrait[] = [
    'TEAM_LEADER',
    'VOLATILE',
    'MEDIA_DARLING',
    'SHY_RESERVED',
    'COMPETITIVE',
    'MERCENARY',
  ];

  if (player.age >= 30 && player.overall >= 72 && !player.badContractFlag) {
    pool.push('TEAM_LEADER', 'COMPETITIVE');
  }
  if (player.badContractFlag || salary >= 10.5) {
    pool.push('MERCENARY', 'VOLATILE');
  }
  if (fanSent >= 78 || (player.isHomegrown && player.age <= 25)) {
    pool.push('MEDIA_DARLING', 'TEAM_LEADER');
  }
  if (player.age <= 23 && player.overall < 72) {
    pool.push('SHY_RESERVED', 'COMPETITIVE');
  }

  return pickSeeded(pool, h);
}

function deriveFallbackTrait(playerId: string, playerName: string): PlayerPersonalityTrait {
  const h = deterministicWireHash(`fb_trait|${playerId}|${playerName}`);
  return pickSeeded(VALID_PERSONALITY_TRAITS, h);
}

function formatSignedDelta(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}

export function buildInterviewImpactPills(
  effects: InsiderInterviewPendingEffects,
): DilemmaDeltaPill[] {
  const pills: DilemmaDeltaPill[] = [];

  if (effects.playerMoraleDelta !== 0) {
    pills.push({
      label: `Morale ${formatSignedDelta(effects.playerMoraleDelta)}`,
      tone: effects.playerMoraleDelta > 0 ? 'positive' : 'negative',
    });
  }
  if (effects.playerFanSentimentDelta !== 0) {
    pills.push({
      label: `Fan Sentiment ${formatSignedDelta(effects.playerFanSentimentDelta)}`,
      tone: effects.playerFanSentimentDelta > 0 ? 'positive' : 'negative',
    });
  }
  if (effects.teamMoraleDelta !== 0) {
    pills.push({
      label: `Clubhouse Chemistry ${formatSignedDelta(effects.teamMoraleDelta)}`,
      tone: effects.teamMoraleDelta > 0 ? 'positive' : 'negative',
    });
  }
  if (effects.fanApprovalDelta !== 0) {
    pills.push({
      label: `Fan Approval ${formatSignedDelta(effects.fanApprovalDelta)}`,
      tone: effects.fanApprovalDelta > 0 ? 'positive' : 'negative',
    });
  }
  if (effects.gmPerceptionDelta !== 0) {
    pills.push({
      label: `GM Perception ${formatSignedDelta(effects.gmPerceptionDelta)}`,
      tone: effects.gmPerceptionDelta > 0 ? 'positive' : 'negative',
    });
  }

  if (pills.length === 0) {
    pills.push({
      label: 'Steady · No Change',
      tone: 'neutral',
    });
  }

  return pills;
}

interface AutonomousInterviewPayload {
  reporterName: string;
  questionPrompt: string;
  playerQuote: string;
  personalityTrait: PlayerPersonalityTrait;
  personalityTraitLabel: string;
  responseTone: InsiderInterviewTone;
  responseToneLabel: string;
  contextPill: string;
  situationFactors: string[];
  exchanges: InterviewExchange[];
  pendingEffects: InsiderInterviewPendingEffects;
  previewDeltas: DilemmaDeltaPill[];
  mediaSpotlightTag: string;
  mediaReactionSummary: string;
}

export function aggregateInterviewExchangeEffects(
  exchanges: InterviewExchange[],
): InsiderInterviewPendingEffects {
  let playerMoraleDelta = 0;
  let playerFanSentimentDelta = 0;
  let teamMoraleDelta = 0;
  let fanApprovalDelta = 0;
  let gmPerceptionDelta = 0;

  for (const ex of exchanges) {
    const imp = ex.impact;
    if (!imp) continue;
    playerMoraleDelta += imp.playerMoraleDelta ?? 0;
    playerFanSentimentDelta += imp.playerFanSentimentDelta ?? 0;
    teamMoraleDelta += imp.teamMoraleDelta ?? 0;
    fanApprovalDelta += imp.fanApprovalDelta ?? 0;
    gmPerceptionDelta += imp.gmPerceptionDelta ?? 0;
  }

  return {
    playerMoraleDelta: clampNum(Math.round(playerMoraleDelta), -4, 6),
    playerFanSentimentDelta: clampNum(
      Math.round(playerFanSentimentDelta),
      -6,
      7,
    ),
    teamMoraleDelta: clampNum(Math.round(teamMoraleDelta), -3, 4),
    fanApprovalDelta: clampNum(Math.round(fanApprovalDelta), -3, 4),
    gmPerceptionDelta: clampNum(Math.round(gmPerceptionDelta), -2, 2),
  };
}

export function getNormalizedInterviewExchanges(
  interview: InsiderInterview,
  fallbackCity = 'this club',
): InterviewExchange[] {
  if (Array.isArray(interview.exchanges) && interview.exchanges.length > 0) {
    return interview.exchanges;
  }
  const zeroImpact: InsiderInterviewPendingEffects = {
    playerMoraleDelta: 0,
    playerFanSentimentDelta: 0,
    teamMoraleDelta: 0,
    fanApprovalDelta: 0,
    gmPerceptionDelta: 0,
  };
  const reporter =
    interview.reporterName ||
    interview.questions?.[0]?.reporterName ||
    'PLB Beat Desk';
  const fallbackPills =
    interview.appliedDeltas?.length
      ? interview.appliedDeltas
      : interview.previewDeltas?.length
        ? interview.previewDeltas
        : [{label: 'Steady · No Change', tone: 'neutral' as const}];

  if (Array.isArray(interview.answers) && interview.answers.length > 0) {
    return interview.answers.map((ans, idx) => ({
      id: `norm_ex_${interview.id}_${idx + 1}`,
      focus:
        idx === 0
          ? 'MAIN_TOPIC'
          : idx === 1
            ? 'CLUBHOUSE'
            : 'LOOKING_AHEAD',
      stepLabel:
        idx === 0
          ? 'Main Topic'
          : idx === 1
            ? 'Clubhouse Follow-Up'
            : 'Looking Ahead',
      reporterName: reporter,
      question: sanitizeWireText(ans.questionPrompt || interview.contextNote),
      quote: sanitizeWireText(
        ans.chosenQuote ||
          interview.playerQuote ||
          `"I'm focused on competing every night for ${fallbackCity}."`,
      ),
      tone: interview.responseTone || 'TEAM_FIRST',
      toneLabel: ans.toneTag || interview.contextPill || 'Response',
      isControversy:
        idx === 0 && interview.mediaSpotlightTag === 'Press Controversy',
      spotlightTag: interview.mediaSpotlightTag || 'Steady Presence',
      reactionSummary: sanitizeWireText(
        ans.reactionHeadline || interview.mediaReactionSummary || '',
      ),
      impact: idx === 0 ? interview.pendingEffects ?? zeroImpact : zeroImpact,
      impactPills:
        idx === 0
          ? fallbackPills
          : [{label: 'Steady · No Change', tone: 'neutral'}],
    }));
  }

  return [
    {
      id: `norm_ex_${interview.id}_1`,
      focus: 'MAIN_TOPIC',
      stepLabel: 'Main Topic',
      reporterName: reporter,
      question: sanitizeWireText(
        interview.questionPrompt ||
          interview.questions?.[0]?.prompt ||
          interview.contextNote,
      ),
      quote: sanitizeWireText(
        interview.playerQuote ||
          `"I'm focused on competing every night and doing my job for ${fallbackCity}."`,
      ),
      tone: interview.responseTone || 'TEAM_FIRST',
      toneLabel: interview.contextPill || 'Response',
      isControversy: interview.mediaSpotlightTag === 'Press Controversy',
      spotlightTag: interview.mediaSpotlightTag || 'Steady Presence',
      reactionSummary: sanitizeWireText(interview.mediaReactionSummary || ''),
      impact: interview.pendingEffects ?? zeroImpact,
      impactPills: fallbackPills,
    },
  ];
}

function getNextScheduledOpponentInfo(
  state: SeasonState,
  teamId: string,
): {clubName: string; code: string; isHome: boolean} | null {
  const days = state.calendarDays ?? [];
  const start = Math.max(0, state.currentDayIndex);
  const limit = Math.min(days.length, start + 6);
  for (let i = start; i < limit; i++) {
    const day = days[i];
    if (!day?.gameIds?.length) continue;
    for (const gId of day.gameIds) {
      const g = state.games?.[gId];
      if (!g || g.played || g.isAllStar) continue;
      if (g.awayTeamId === teamId || g.homeTeamId === teamId) {
        const oppId = g.awayTeamId === teamId ? g.homeTeamId : g.awayTeamId;
        const opp = state.teams?.[oppId];
        if (!opp) continue;
        return {
          clubName: `${opp.city} ${opp.mascot}`,
          code: opp.code,
          isHome: g.homeTeamId === teamId,
        };
      }
    }
  }
  return null;
}

function pickDistinctText(
  candidates: readonly string[],
  seed: number,
  used: Set<string>,
): string {
  const start = Math.abs(seed) % Math.max(1, candidates.length);
  for (let offset = 0; offset < candidates.length; offset++) {
    const raw = sanitizeWireText(candidates[(start + offset) % candidates.length]);
    const key = raw.trim().toLowerCase();
    if (!used.has(key)) {
      used.add(key);
      return raw;
    }
  }
  const fallback = sanitizeWireText(candidates[start] ?? '');
  used.add(fallback.trim().toLowerCase());
  return fallback;
}

function buildFollowUpExchange(args: {
  id: string;
  focus: Exclude<InterviewExchangeFocus, 'MAIN_TOPIC'>;
  seed: number;
  reporterName: string;
  triggerTag: InsiderInterviewTriggerTag;
  trait: PlayerPersonalityTrait;
  traitLabel: string;
  moraleBand: 'HIGH' | 'NEUTRAL' | 'LOW';
  sentimentBand: 'BELOVED' | 'NEUTRAL' | 'HOT_SEAT';
  fanSentiment: number;
  isPitcher: boolean;
  isContending: boolean;
  isRebuilding: boolean;
  isWinStreak: boolean;
  isLossStreak: boolean;
  isContractYear: boolean;
  isOnTradeBlock: boolean;
  wins: number;
  losses: number;
  city: string;
  code: string;
  ballpark: string;
  lastName: string;
  coachLabel: string;
  prepLabel: string;
  nextOpponent: {clubName: string; code: string; isHome: boolean} | null;
  usedQuestions: Set<string>;
  usedQuotes: Set<string>;
}): InterviewExchange {
  const {
    id,
    focus,
    seed,
    reporterName,
    triggerTag,
    trait,
    moraleBand,
    sentimentBand,
    fanSentiment,
    isPitcher,
    isContending,
    isRebuilding,
    isWinStreak,
    isLossStreak,
    wins,
    losses,
    city,
    code,
    ballpark,
    lastName,
    coachLabel,
    prepLabel,
    nextOpponent,
    usedQuestions,
    usedQuotes,
  } = args;

  const isHotTopic = triggerTag === 'HOT STREAK INTERVIEW';
  const isSlumpTopic = triggerTag === 'SLUMP CHECK-IN';
  const isTradeTopic = triggerTag === 'TRADE RUMOR BUZZ';
  const isContractTopic = triggerTag === 'CONTRACT YEAR CHECK-IN';
  const isCrowdHotSeat =
    triggerTag === 'CROWD SENTIMENT SPOTLIGHT' && fanSentiment < 55;
  const isCrowdBeloved =
    triggerTag === 'CROWD SENTIMENT SPOTLIGHT' && fanSentiment >= 55;
  const clubStruggling = isLossStreak || isRebuilding;
  const clubSurging = !clubStruggling && (isWinStreak || isContending);

  let stepLabel = 'Clubhouse Follow-Up';
  let questionCandidates: string[] = [];
  let quoteCandidates: string[] = [];
  let tone: InsiderInterviewTone = 'TEAM_FIRST';
  let toneLabel = 'Confident · Team-First';
  let isControversy = false;
  let spotlightTag = 'Steady Presence';
  let reactionSummary = '';
  let impact: InsiderInterviewPendingEffects = {
    playerMoraleDelta: 0,
    playerFanSentimentDelta: 0,
    teamMoraleDelta: 0,
    fanApprovalDelta: 0,
    gmPerceptionDelta: 0,
  };

  if (focus === 'CLUBHOUSE') {
    stepLabel = 'Clubhouse Follow-Up';

    // Strict topic-consistent clubhouse question
    if (isHotTopic) {
      questionCandidates = [
        `How is the rest of the ${code} clubhouse and coaching staff feeding off the surge you've been on lately?`,
        `Your teammates have been loud on the top step every time you produce during this heater — what has the dugout vibe been like behind closed doors?`,
      ];
    } else if (isSlumpTopic) {
      questionCandidates = [
        `Have the veterans in the ${code} clubhouse and your ${coachLabel} helped keep your head clear while you grind through this cold spell?`,
        `When you're battling a rough stretch like this, how much do you lean on the coaching staff and teammates to stay locked in?`,
      ];
    } else if (isTradeTopic) {
      questionCandidates = [
        `With deadline rumors swirling before Day ${TRADE_DEADLINE_DAY}, have your teammates and the skipper kept things normal inside the clubhouse?`,
        `Does all the trade chatter make the locker room tense, or has this ${code} group kept the focus strictly on baseball?`,
      ];
    } else if (isContractTopic) {
      questionCandidates = [
        `How do you keep contract-year talk from spilling into the ${code} clubhouse while everyone battles through the grind?`,
        `Have your teammates and the coaching staff kept things loose around you with free agency looming this winter?`,
      ];
    } else if (isCrowdBeloved) {
      questionCandidates = [
        `When ${ballpark} erupts for you like that, how does the rest of the ${code} dugout react to that energy?`,
        `Does that kind of home-crowd backing carry back into the clubhouse and lift the younger guys around you?`,
      ];
    } else if (isCrowdHotSeat) {
      questionCandidates = [
        `When the home stands get noisy and critical, how has the ${code} clubhouse and coaching staff backed you behind closed doors?`,
        `Has the locker room circled the wagons around you while you deal with tough crowd receptions at ${ballpark}?`,
      ];
    } else {
      questionCandidates = [
        `Behind closed doors, who in the ${code} clubhouse or coaching staff has set the daily standard for this group lately?`,
        `How tight is the chemistry between the roster and coaching staff right now as ${city} works through this ${wins}-${losses} stretch?`,
      ];
    }

    // Autonomous response shaped by trait, morale & main topic
    if (trait === 'TEAM_LEADER') {
      tone = 'TEAM_FIRST';
      toneLabel = 'Confident · Team-First';
      quoteCandidates = isHotTopic
        ? [
            `"This clubhouse feeds off each other — when one guy catches fire, everybody in the dugout walks up expecting to pass the baton. Our ${coachLabel} deserves huge credit for keeping the room united."`,
            `"Nobody cares who gets the headline in here. Seeing the bench up on the railing during this streak tells you everything about our chemistry."`,
          ]
        : isSlumpTopic
          ? [
              `"The guys in this room haven't wavered for a second. Our ${coachLabel} and the veterans keep reminding me to trust the ${prepLabel} — that brotherhood is why I know I'll break out."`,
              `"When you're scuffling, you find out how tight a clubhouse really is. Everyone in here has had my back, and I'm determined to repay that trust."`,
            ]
          : [
              `"This locker room is locked together, plain and simple. Our coaches keep the focus on daily execution, and every single guy has each other's back."`,
              `"We don't let outside noise creep past the clubhouse doors. The veterans set a calm tone, the coaches keep us sharp, and we pull in one direction."`,
            ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 1,
        teamMoraleDelta: 2,
        fanApprovalDelta: 1,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Trending Positive';
      reactionSummary = `${lastName} praises clubhouse unity and coaching support, giving team chemistry a steady lift.`;
    } else if (trait === 'MEDIA_DARLING') {
      tone = 'CONFIDENT';
      toneLabel = 'Upbeat · Team-First';
      quoteCandidates = isHotTopic
        ? [
            `"Oh, the dugout is electric right now! Every time I step back into the tunnel during this run, the guys and coaches are hyping me up — it's the most fun clubhouse I've been in."`,
            `"When you're locked in and your teammates are cheering louder than anyone, baseball feels effortless. We're genuinely pulling for each other in here."`,
          ]
        : isSlumpTopic
          ? [
              `"Honestly, the clubhouse has kept me smiling through a frustrating stretch. Our ${coachLabel} has been awesome in the ${prepLabel}, and the guys won't let me get down on myself."`,
              `"Having teammates who keep the room light while you grind out of a slump means everything. You want to break out for them as much as anyone."`,
            ]
          : [
              `"The vibe inside this locker room is awesome. Our coaches trust us, the guys keep it loose, and everybody genuinely roots for the next man up."`,
              `"You walk into ${ballpark} every afternoon and feel how much this group enjoys competing together — that energy carries right onto the field."`,
            ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 2,
        teamMoraleDelta: 1,
        fanApprovalDelta: 1,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Trending Positive';
      reactionSummary = `${lastName} flashes genuine warmth for his teammates and staff, keeping morale upbeat.`;
    } else if (
      trait === 'VOLATILE' &&
      (moraleBand === 'LOW' || isSlumpTopic || isTradeTopic || isCrowdHotSeat || clubStruggling)
    ) {
      tone = 'FRUSTRATED';
      toneLabel = 'Frustrated · Blunt';
      isControversy = true;
      quoteCandidates = isHotTopic
        ? [
            `"Look, I'm holding up my end while I'm locked in — I'd love to see a few more guys in this clubhouse bring the same edge instead of coasting."`,
            `"I'm doing my part every night right now. Everybody in this building needs to match that urgency if we actually want to win."`,
          ]
        : isSlumpTopic
          ? [
              `"Coaches can hand you all the video clips they want, but nobody steps into the fire for you. I'm tired of pep talks — I just need to fix it myself."`,
              `"I appreciate teammates meaning well, sure, but patting each other on the back during a cold stretch doesn't change the scoreboard."`,
            ]
          : [
              `"Let's be real — morale isn't all sunshine behind closed doors when things get noisy at ${wins}-${losses}. Some folks in this building need to show more urgency."`,
              `"Everybody wants polite clubhouse clichés, but I'm not faking smiles when we're leaving wins on the table. Hold everybody accountable."`,
            ];
      impact = {
        playerMoraleDelta: -1,
        playerFanSentimentDelta: -2,
        teamMoraleDelta: -2,
        fanApprovalDelta: -1,
        gmPerceptionDelta: -1,
      };
      spotlightTag = 'Press Controversy';
      reactionSummary = `${lastName}'s blunt clubhouse remark raises eyebrows around the ${code} beat and stirs locker-room friction.`;
    } else if (trait === 'VOLATILE') {
      tone = 'SPICY';
      toneLabel = 'Swagger · Chip on Shoulder';
      quoteCandidates = isHotTopic
        ? [
            `"When I'm rolling like this, you can feel the swagger jump across the whole dugout. Opponents see our body language and know they're in for a long night."`,
            `"We've got an edge in this room right now, and I love being the guy who lights the fuse. Keep feeding off that fire."`,
          ]
        : [
            `"This dugout plays best when we've got a chip on our shoulder. Forget playing nice — we're in here to bully teams and take wins."`,
            `"Our clubhouse doesn't back down from anybody. Coaches let us play with fire, and that's when this club is dangerous."`,
          ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 1,
        teamMoraleDelta: 1,
        fanApprovalDelta: 0,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Locker Room Spark';
      reactionSummary = `${lastName} brings fiery edge to his clubhouse follow-up, firing up the ${code} dugout.`;
    } else if (trait === 'COMPETITIVE') {
      tone = 'COMPETITIVE';
      toneLabel = 'Driven · Focused';
      quoteCandidates = isHotTopic
        ? [
            `"The best thing about this clubhouse during my hot stretch is nobody gets satisfied. We're pushing each other in the ${prepLabel} to turn individual heaters into team wins."`,
            `"Teammates feed off execution, not speeches. If my production sparks the guy hitting behind me, we're doing our job."`,
          ]
        : isSlumpTopic
          ? [
              `"Our ${coachLabel} has been grinding with me before every game, and the vets keep holding me to a high bar. That's the exact accountability I want."`,
              `"I don't want sympathy in the clubhouse when I'm scuffling — I want sharp work with the coaches so we turn this around fast."`,
            ]
          : [
              `"Everybody in this room is wired to compete. Our coaches push the details, and nobody is settling for average baseball."`,
              `"Chemistry starts with preparing like professionals every afternoon. When all 25 guys compete every pitch, the clubhouse takes care of itself."`,
            ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 1,
        teamMoraleDelta: 1,
        fanApprovalDelta: 0,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Locker Room Spark';
      reactionSummary = `${lastName} emphasizes daily accountability and competitive standards inside the clubhouse.`;
    } else if (trait === 'MERCENARY') {
      tone = 'BUSINESS_MINDED';
      toneLabel = 'Business-Minded';
      quoteCandidates = isHotTopic
        ? [
            `"Good teammates respect elite production. I keep my prep tight with the ${coachLabel}, put numbers on the board, and let everybody else feed off the results."`,
            `"When you're producing at this level, the clubhouse mood takes care of itself. Everybody stays professional and handles their own lane."`,
          ]
        : [
            `"It's a professional locker room — everyone knows their job and prepares accordingly. I stick to my routine with the ${coachLabel} and focus on my craft."`,
            `"At the PLB level, chemistry is really just 25 pros handling their own preparation. The coaches give us the info, and we go execute."`,
          ];
      impact = {
        playerMoraleDelta: 0,
        playerFanSentimentDelta: -1,
        teamMoraleDelta: 0,
        fanApprovalDelta: 0,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Steady Presence';
      reactionSummary = `${lastName} keeps his clubhouse answer strictly professional and matter-of-fact.`;
    } else {
      // SHY_RESERVED
      tone = 'RESERVED';
      toneLabel = 'Understated';
      quoteCandidates = isHotTopic
        ? [
            `"The guys have been great to be around during this stretch. I'm not the loudest voice in the room, just glad my work with the ${coachLabel} is helping the team."`,
            `"Good group of teammates in here. We keep it quiet, stick to our ${prepLabel}, and support each other every night."`,
          ]
        : [
            `"Great group of guys in this clubhouse. I mostly keep my head down, listen to our ${coachLabel}, and do whatever helps the team."`,
            `"Everybody's been supportive behind closed doors. Nothing dramatic — just steady work together every day."`,
          ];
      impact = {
        playerMoraleDelta: 0,
        playerFanSentimentDelta: 1,
        teamMoraleDelta: 1,
        fanApprovalDelta: 0,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Steady Presence';
      reactionSummary = `${lastName} offers a quiet, respectful nod to teammates and coaching staff.`;
    }
  } else if (focus === 'FAN_PRESSURE') {
    stepLabel = 'Fan Pressure';

    // Strict topic-consistent fan pressure question
    if (isHotTopic) {
      questionCandidates =
        sentimentBand === 'HOT_SEAT'
          ? [
              `Even with your hot stretch lately, some ${ballpark} fans have been slow to warm back up (${fanSentiment}% Fan Sentiment). Do you feel extra pressure to win the home stands over?`,
              `Your numbers are surging right now, yet the crowd reception has still been mixed. Does playing with something to prove to ${city} fans motivate you?`,
            ]
          : [
              `The ${ballpark} crowd has been buzzing every time you step up during this hot stretch — how do you handle those rising fan expectations?`,
              `${city} fans are already calling this your breakout run. Do you feel the spotlight from the stands, or do you thrive on it?`,
            ];
    } else if (isSlumpTopic) {
      questionCandidates = [
        `Home fans at ${ballpark} can get impatient during a cold stretch like this — how do you block out the crowd pressure and stay poised?`,
        `You can feel the frustration in the stands when hits aren't falling. Does that extra fan pressure creep into your mindset at all?`,
      ];
    } else if (isTradeTopic) {
      questionCandidates = [
        `Fans across ${city} have been flooding the wire debating your future ahead of Day ${TRADE_DEADLINE_DAY}. What do you want the home crowd to know right now?`,
        `With ${ballpark} fans watching every move before the Trade Deadline, how do you handle the scrutiny from the stands?`,
      ];
    } else if (isContractTopic) {
      questionCandidates = [
        `How much does the passion of the ${city} fanbase weigh on your mind as you think about where you want to play next year?`,
        `Fans at ${ballpark} are eager to know if you're invested here long-term. Do you feel that expectation when you step onto the field?`,
      ];
    } else if (clubStruggling) {
      questionCandidates = [
        `Sitting at ${wins}-${losses}, ${city} fans are growing restless at ${ballpark}. How does this roster handle the heat from the home stands?`,
        `When attendance and fan patience are tested during a rough stretch, what is your message to the ${city} faithful?`,
      ];
    } else if (clubSurging) {
      questionCandidates = [
        `${ballpark} has been electric with ${city} rolling at ${wins}-${losses}. Does that rising playoff expectation from the fans fire you up?`,
        `Fans around ${city} are starting to dream big about October — how do you balance enjoying that crowd buzz with staying grounded?`,
      ];
    } else {
      questionCandidates = [
        `Playing in front of a passionate ${city} crowd always comes with expectations. How do you tune in or tune out the noise from the ${ballpark} stands?`,
        `Home fans watch every box score closely around here — does that crowd energy push you to elevate your game?`,
      ];
    }

    // Autonomous response shaped by trait, sentimentBand, morale & main topic
    if (
      trait === 'VOLATILE' &&
      (sentimentBand === 'HOT_SEAT' || isSlumpTopic || isTradeTopic || moraleBand === 'LOW')
    ) {
      tone = 'DEFENSIVE';
      toneLabel = 'Frustrated · Blunt';
      isControversy = true;
      quoteCandidates = isHotTopic
        ? [
            `"If fans in ${ballpark} still want to nitpick while I'm tearing it up right now, that's on them. I'm not begging anyone in the stands to clap for me."`,
            `"Half the critics in the upper deck couldn't track a 95 MPH fastball, let alone handle a PLB grind. I'm producing right now — take it or leave it."`,
          ]
        : [
            `"Look, fans buy a ticket and think they know what goes on inside the white lines. Booing from the seats doesn't fix a single pitch — I tune all that noise out."`,
            `"I don't spend my evenings checking fan polls. If people in the stands want to vent, go ahead, because I'm not letting armchair critics dictate how I play."`,
          ];
      impact = {
        playerMoraleDelta: -1,
        playerFanSentimentDelta: -3,
        teamMoraleDelta: 0,
        fanApprovalDelta: -2,
        gmPerceptionDelta: -1,
      };
      spotlightTag = 'Press Controversy';
      reactionSummary = `${lastName} fires back at the ${ballpark} stands, triggering a sharp dip in Fan Sentiment and local talk-radio heat.`;
    } else if (trait === 'VOLATILE') {
      tone = 'SPICY';
      toneLabel = 'Swagger · Chip on Shoulder';
      quoteCandidates = [
        `"I love a loud, demanding crowd at ${ballpark} — give me the pressure and the bright lights every night. If you can't handle ${city}'s expectations, you shouldn't wear the uniform."`,
        `"Fan pressure? That's fuel to me. Let the stands get rowdy and watch me turn it up another notch."`,
      ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 1,
        teamMoraleDelta: 0,
        fanApprovalDelta: 1,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Viral Soundbite';
      reactionSummary = `${lastName} embraces the ${ballpark} spotlight with bold swagger that fires up home fans.`;
    } else if (trait === 'MEDIA_DARLING') {
      tone = 'CONFIDENT';
      toneLabel = 'Charismatic · Fan-First';
      quoteCandidates = isHotTopic
        ? [
            `"Hearing ${ballpark} come alive during a stretch like this gives me chills! ${city} fans bring the juice every single night, and I want to keep putting on a show for them."`,
            `"I never see fan expectations as pressure — it's love! Knowing ${city} is riding every inning with us makes this hot streak twice as sweet."`,
          ]
        : isSlumpTopic
          ? [
              `"${city} fans care deeply, and honestly I respect that passion. I'm grinding every day to give them plenty to roar about again real soon."`,
              `"When you wear this jersey, you owe the fans your full heart even in a slump. Stick with me, ${city} — the big nights are coming back!"`,
            ]
          : [
              `"${city} has one of the best fanbases in the PLB! Whether we're riding high or battling through a stretch, feeling ${ballpark} behind us means everything."`,
              `"We play for the people filling those seats every evening. Keep bringing that energy, ${city}, and we'll leave it all on the dirt for you!"`,
            ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 2,
        teamMoraleDelta: 0,
        fanApprovalDelta: 2,
        gmPerceptionDelta: 1,
      };
      spotlightTag = 'Trending Positive';
      reactionSummary = `${lastName} charms the ${city} faithful with a heartfelt shoutout, lifting both Fan Sentiment and Fan Approval.`;
    } else if (trait === 'TEAM_LEADER') {
      tone = 'TEAM_FIRST';
      toneLabel = 'Accountable · Team-First';
      quoteCandidates = isSlumpTopic
        ? [
            `"${city} fans spend their hard-earned credits to see winning baseball — they have every right to hold us to a high standard. I'm accountable to them, and I'm going to earn every cheer back."`,
            `"You don't hide from expectations in a baseball town like ${city}. I hear the passion at ${ballpark}, and I'm putting in the work to turn it around."`,
          ]
        : [
            `"Passionate fans are a blessing, never a burden. When ${ballpark} holds us to a championship standard, it pushes all 25 of us to bring our best."`,
            `"We feel the support of ${city} every homestand. Our job is to play tough, unselfish baseball that makes every fan proud to wear our colors."`,
          ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 2,
        teamMoraleDelta: 1,
        fanApprovalDelta: 1,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Trending Positive';
      reactionSummary = `${lastName}'s composed, respectful message resonates warmly with the ${city} fanbase.`;
    } else if (trait === 'COMPETITIVE') {
      tone = 'COMPETITIVE';
      toneLabel = 'Driven · Fearless';
      quoteCandidates = [
        `"I welcome the pressure from the ${ballpark} stands — nobody demands more out of my game than I do. Big crowds and high stakes are why you play in the PLB."`,
        `"Expectations mean people care about winning here. I don't shrink from a loud crowd; I use it to sharpen my focus."`,
      ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 1,
        teamMoraleDelta: 0,
        fanApprovalDelta: 1,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Locker Room Spark';
      reactionSummary = `${lastName} embraces high fan expectations with fearless competitive poise.`;
    } else if (trait === 'MERCENARY') {
      tone = 'BUSINESS_MINDED';
      toneLabel = 'Business-Minded';
      quoteCandidates = [
        `"Fan sentiment rises and falls with the box score every week. I appreciate loud support at ${ballpark}, sure, but I don't let crowd emotion dictate my approach."`,
        `"At the end of the day, fans want elite production and front offices pay for elite production. I focus on the numbers and let the cheers follow."`,
      ];
      impact = {
        playerMoraleDelta: 0,
        playerFanSentimentDelta: -1,
        teamMoraleDelta: 0,
        fanApprovalDelta: -1,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Media Buzz';
      reactionSummary = `${lastName}'s cool, transactional view of fan expectations lands lukewarmly in ${city}.`;
    } else {
      // SHY_RESERVED
      tone = 'RESERVED';
      toneLabel = 'Understated';
      quoteCandidates = [
        `"I try not to get too caught up in the outside noise, good or bad. I'm grateful for the ${city} fans and just try to play clean baseball for them."`,
        `"It's humbling seeing folks come out to ${ballpark} every night. I just keep my head down and let my play speak."`,
      ];
      impact = {
        playerMoraleDelta: 0,
        playerFanSentimentDelta: 1,
        teamMoraleDelta: 0,
        fanApprovalDelta: 0,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Steady Presence';
      reactionSummary = `${lastName} stays modest and even-keeled when asked about home-crowd pressure.`;
    }
  } else {
    // LOOKING_AHEAD
    stepLabel = 'Looking Ahead';
    const nextSeriesPhrase = nextOpponent
      ? nextOpponent.isHome
        ? `hosting the ${nextOpponent.clubName} at ${ballpark}`
        : `heading out to face the ${nextOpponent.clubName}`
      : `this upcoming stretch of PLB games`;

    if (isHotTopic) {
      questionCandidates = [
        `Looking ahead to ${nextSeriesPhrase}, how do you carry this red-hot rhythm into the next series?`,
        `Opposing scouting reports are definitely adjusting to your hot stretch — what's your mindset heading into ${nextSeriesPhrase}?`,
      ];
    } else if (isSlumpTopic) {
      questionCandidates = [
        `Looking ahead to ${nextSeriesPhrase}, what's the one key adjustment you're locking in to spark a turnaround?`,
        `A fresh series is right around the corner with ${nextSeriesPhrase} — do you view it as a clean slate to break out of this slump?`,
      ];
    } else if (isTradeTopic) {
      questionCandidates = [
        `With ${nextSeriesPhrase} up next and Day ${TRADE_DEADLINE_DAY} approaching, how do you stay locked in between the lines?`,
        `Looking ahead to ${nextSeriesPhrase}, what's your focus over the next week while trade rumors keep circulating?`,
      ];
    } else if (isContractTopic) {
      questionCandidates = [
        `Looking ahead to ${nextSeriesPhrase} and the months remaining on your deal, what's the goal you've circled for the rest of this season?`,
        `With ${nextSeriesPhrase} coming up next, how do you keep your focus strictly on the next nine innings rather than the offseason?`,
      ];
    } else if (isContending) {
      questionCandidates = [
        `With ${city} in the thick of the race (${wins}-${losses}) and ${nextSeriesPhrase} up next, how big is this upcoming stretch?`,
        `Looking ahead to ${nextSeriesPhrase}, what does this club need to sharpen to keep pace in the pennant hunt?`,
      ];
    } else {
      questionCandidates = [
        `Looking ahead to ${nextSeriesPhrase}, what's the biggest thing you want to see from yourself and this ${code} roster over the next week?`,
        `With ${nextSeriesPhrase} right around the corner, where is your focus heading into the next slate of games?`,
      ];
    }

    if (trait === 'TEAM_LEADER') {
      tone = 'TEAM_FIRST';
      toneLabel = 'Confident · Team-First';
      quoteCandidates = isHotTopic
        ? [
            `"Stay humble, stick to our daily ${prepLabel}, and keep passing the baton. If we bring this same unselfish approach into ${nextSeriesPhrase}, we'll like the results."`,
            `"The league adjusts fast, so we adjust faster. I'm locked in on helping this roster stack series wins starting right now."`,
          ]
        : [
            `"Win the next pitch, win the next inning, and stack clean series together. If all 25 of us stay locked in for ${nextSeriesPhrase}, good things are ahead for ${city}."`,
            `"Short memory in baseball — take the lessons from today, bring sharp energy into ${nextSeriesPhrase}, and play winning ball together."`,
          ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 1,
        teamMoraleDelta: 1,
        fanApprovalDelta: 1,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Trending Positive';
      reactionSummary = `${lastName} closes the session on a steady, team-first note looking ahead to the upcoming schedule.`;
    } else if (trait === 'COMPETITIVE') {
      tone = 'COMPETITIVE';
      toneLabel = 'Locked In · Competitive';
      quoteCandidates = isHotTopic
        ? [
            `"Let them adjust the scouting report — I'll adjust right back. I'm hungry to stay on the attack heading into ${nextSeriesPhrase} and keep piling up wins."`,
            `"No letting up now. A hot stretch only matters if you carry that fire into ${nextSeriesPhrase} and bury opponents."`,
          ]
        : isSlumpTopic
          ? [
              `"Every new series is a chance to punch back. I'm walking into ${nextSeriesPhrase} locked in, aggressive, and ready to flip the script."`,
              `"I can't wait for first pitch in ${nextSeriesPhrase}. One locked-in night sparks a whole streak, and I'm hunting for it."`,
            ]
          : [
              `"Every game on the calendar counts the same in October. We're treating ${nextSeriesPhrase} like a statement series and coming out swinging."`,
              `"Circle ${nextSeriesPhrase} — we're coming in sharp, hungry, and ready to take the series for ${city}."`,
            ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 1,
        teamMoraleDelta: 1,
        fanApprovalDelta: 0,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Locker Room Spark';
      reactionSummary = `${lastName} wraps up with fierce focus on the upcoming series.`;
    } else if (trait === 'MEDIA_DARLING') {
      tone = 'CONFIDENT';
      toneLabel = 'Upbeat · Confident';
      quoteCandidates = isHotTopic
        ? [
            `"Keep the cameras rolling! I feel locked in, the bats and arms are humming, and I can't wait to put on another show in ${nextSeriesPhrase}!"`,
            `"Riding this wave straight into ${nextSeriesPhrase}! This group is confident and ready to keep ${city} buzzing."`,
          ]
        : [
            `"Clean slate, bright lights, and a huge opportunity ahead with ${nextSeriesPhrase}. Tell ${city} to buckle up — our best stretch is coming!"`,
            `"Can't wait to get back out there for ${nextSeriesPhrase}. This clubhouse is ready to give our fans a week to remember!"`,
          ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 2,
        teamMoraleDelta: 1,
        fanApprovalDelta: 1,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Trending Positive';
      reactionSummary = `${lastName} ends the interview on an infectious, upbeat note that energizes fans ahead of the next series.`;
    } else if (trait === 'VOLATILE' && (moraleBand === 'LOW' || isRebuilding)) {
      tone = 'FRUSTRATED';
      toneLabel = 'Frustrated · Blunt';
      isControversy = true;
      quoteCandidates = [
        `"Honestly, talk is cheap at ${wins}-${losses}. Show me winning baseball in ${nextSeriesPhrase}, because I'm done hearing moral victories."`,
        `"We can talk about 'looking ahead' all day, but if this club doesn't wake up for ${nextSeriesPhrase}, nothing's going to change."`,
      ];
      impact = {
        playerMoraleDelta: -1,
        playerFanSentimentDelta: -2,
        teamMoraleDelta: -1,
        fanApprovalDelta: -1,
        gmPerceptionDelta: -1,
      };
      spotlightTag = 'Press Controversy';
      reactionSummary = `${lastName} closes with a blunt challenge to the organization, turning heads on the ${code} beat.`;
    } else if (trait === 'VOLATILE') {
      tone = 'SPICY';
      toneLabel = 'Swagger · Chip on Shoulder';
      quoteCandidates = isPitcher
        ? [
            `"Whoever's stepping into the box during ${nextSeriesPhrase} better bring their A-game, because I'm coming right at them."`,
            `"Let them study all the video they want before ${nextSeriesPhrase} — when my stuff is sharp, nobody's touching it."`,
          ]
        : [
            `"Whoever's taking the mound against us in ${nextSeriesPhrase} better not miss over the plate, because I'm hunting mistakes right now."`,
            `"Let the scouting reports say whatever they want — we're walking into ${nextSeriesPhrase} ready to make a loud statement."`,
          ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 1,
        teamMoraleDelta: 0,
        fanApprovalDelta: 0,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Viral Soundbite';
      reactionSummary = `${lastName} signs off with bold bulletin-board confidence ahead of the upcoming series.`;
    } else if (trait === 'MERCENARY') {
      tone = 'BUSINESS_MINDED';
      toneLabel = 'Business-Minded';
      quoteCandidates = [
        `"Stay healthy, stay sharp in my ${prepLabel}, and stack consistent production through ${nextSeriesPhrase}. Over 162 games, steady numbers always get rewarded."`,
        `"One series at a time — protect my routine, post strong numbers in ${nextSeriesPhrase}, and let the results speak."`,
      ];
      impact = {
        playerMoraleDelta: 1,
        playerFanSentimentDelta: 0,
        teamMoraleDelta: 0,
        fanApprovalDelta: 0,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Steady Presence';
      reactionSummary = `${lastName} closes with composed, numbers-first focus on the week ahead.`;
    } else {
      // SHY_RESERVED
      tone = 'RESERVED';
      toneLabel = 'Understated';
      quoteCandidates = [
        `"Just take it one game at a time. Stick to my ${prepLabel}, get some rest, and be ready to compete in ${nextSeriesPhrase}."`,
        `"Nothing fancy — show up ready for ${nextSeriesPhrase}, trust the preparation, and try to help the club win."`,
      ];
      impact = {
        playerMoraleDelta: 0,
        playerFanSentimentDelta: 1,
        teamMoraleDelta: 0,
        fanApprovalDelta: 0,
        gmPerceptionDelta: 0,
      };
      spotlightTag = 'Steady Presence';
      reactionSummary = `${lastName} closes out quietly with a simple focus on tomorrow's game.`;
    }
  }

  const question = pickDistinctText(questionCandidates, seed, usedQuestions);
  const quote = pickDistinctText(quoteCandidates, seed ^ 0x5bd1e995, usedQuotes);

  return {
    id,
    focus,
    stepLabel,
    reporterName,
    question,
    quote,
    tone,
    toneLabel,
    isControversy,
    spotlightTag,
    reactionSummary: sanitizeWireText(reactionSummary),
    impact,
    impactPills: buildInterviewImpactPills(impact),
  };
}

function buildBeatReporterQuestion(args: {
  player: Player | null;
  playerName: string;
  team: Team | null;
  triggerTag: InsiderInterviewTriggerTag;
  statBlurb: string;
  fanSentiment: number;
  isContractYear: boolean;
  isOnTradeBlock: boolean;
  isWinStreak: boolean;
  isLossStreak: boolean;
  isContending: boolean;
  isRebuilding: boolean;
}): string {
  const {
    player,
    team,
    triggerTag,
    statBlurb,
    fanSentiment,
    isWinStreak,
    isLossStreak,
    isContending,
    isRebuilding,
  } = args;
  const city = team?.city ?? 'this club';
  const ballpark = team?.ballpark ?? 'the home ballpark';
  const code = team?.code ?? 'the club';
  const rec = team ? `${team.wins}-${team.losses}` : 'on the year';

  // STRICT TOPIC-FIRST QUESTION ROUTING: never let secondary player flags
  // (like contract year or trade block) hijack a Hot Streak, Slump, Crowd,
  // or Lineup Role interview question!
  switch (triggerTag) {
    case 'TRADE RUMOR BUZZ':
      return `Your name has been circulating in PLB trade talks ahead of the Day ${TRADE_DEADLINE_DAY} deadline. How are you handling the uncertainty around ${city}?`;

    case 'CONTRACT YEAR CHECK-IN':
      return `With free agency looming after this season and ${city} sitting ${rec}, how much are you thinking about extension talks and your future here?`;

    case 'HOT STREAK INTERVIEW': {
      const streakClause =
        isWinStreak && team
          ? ` during ${city}'s W${team.streakCount} surge`
          : isContending
            ? ` in the middle of a playoff push (${rec})`
            : isRebuilding
              ? ` even while ${city} works through a rebuilding ${rec} stretch`
              : fanSentiment < 35
                ? ` even with some noisy scrutiny from the ${ballpark} stands`
                : '';
      return `You've been locked in lately (${statBlurb})${streakClause}. What's fueling this stretch for you right now?`;
    }

    case 'SLUMP CHECK-IN': {
      const skidClause =
        isLossStreak && team
          ? ` as ${city} battles an L${team.streakCount} skid`
          : isRebuilding
            ? ` during a tough ${rec} stretch`
            : fanSentiment < 35
              ? ` with fans growing restless at ${ballpark}`
              : '';
      return `It's been a cold stretch lately (${statBlurb})${skidClause}, and fans have noticed. How are you working to break out of this slump?`;
    }

    case 'CROWD SENTIMENT SPOTLIGHT': {
      if (fanSentiment >= 55) {
        return `The ${ballpark} crowd erupts every time your name hits the PA (${fanSentiment}% Fan Sentiment). What does that bond with ${city} mean to you?`;
      }
      return `You've heard some tough receptions from the ${ballpark} stands lately (${fanSentiment}% Fan Sentiment). How do you tune out the noise and respond?`;
    }

    case 'LINEUP ROLE Q&A':
    default: {
      const roleDesc =
        player && player.lineupSlot !== null
          ? `Lineup #${player.lineupSlot}`
          : player?.role ?? 'everyday role';
      if (isWinStreak && team) {
        return `${city} is rolling on a W${team.streakCount} run (${rec}) with you holding down ${roleDesc}. What's the mood inside this clubhouse?`;
      }
      if (isLossStreak && team) {
        return `With ${code} stuck in an L${team.streakCount} slide (${rec}), what does this locker room need to turn the tide?`;
      }
      if (isContending) {
        return `${city} is right in the pennant hunt at ${rec} with you in ${roleDesc}. How is this clubhouse handling the playoff-race pressure?`;
      }
      if (isRebuilding) {
        return `Sitting at ${rec} during a tough stretch for ${city}, how are you and the clubhouse staying focused in your ${roleDesc} spot?`;
      }
      return `With ${city} sitting ${rec} and you deployed in ${roleDesc}, how are you feeling about your game and where this club is headed?`;
    }
  }
}

function buildLiveInterviewStatBlurb(
  player: Player | null,
  triggerTag: InsiderInterviewTriggerTag,
  fallbackPosition: string,
  fallbackOverall: number,
  fanSentiment: number,
): string {
  if (!player) {
    if (triggerTag === 'CROWD SENTIMENT SPOTLIGHT') {
      return `${fanSentiment}% Fan Sentiment (${getFanSentimentTier(fanSentiment).shortLabel})`;
    }
    return `${fallbackPosition} · ${fallbackOverall} OVR`;
  }
  if (triggerTag === 'HOT STREAK INTERVIEW' || triggerTag === 'SLUMP CHECK-IN') {
    if (!isPitcherPlayer(player) && player.batting.ab >= 10) {
      const hs = computeHitterStats(player.batting, {
        defenseRating: player.defense,
        position: player.position,
      });
      return triggerTag === 'HOT STREAK INTERVIEW'
        ? `${hs.avg.toFixed(3).replace(/^0/, '')} AVG, ${hs.hr} HR, ${hs.ops.toFixed(3).replace(/^0/, '')} OPS`
        : `${hs.avg.toFixed(3).replace(/^0/, '')} AVG, ${hs.ops.toFixed(3).replace(/^0/, '')} OPS`;
    }
    if (isPitcherPlayer(player) && player.pitching.outs >= 9) {
      const ps = computePitcherStats(player.pitching, {role: player.role});
      return `${ps.era.toFixed(2)} ERA, ${ps.so} SO`;
    }
  }
  if (triggerTag === 'CROWD SENTIMENT SPOTLIGHT') {
    const fs = getSafeFanSentiment(player);
    return `${fs}% Fan Sentiment (${getFanSentimentTier(fs).shortLabel})`;
  }
  if (triggerTag === 'CONTRACT YEAR CHECK-IN') {
    return `${player.position} · ${player.overall} OVR · Final Contract Year`;
  }
  return `${player.position} · ${player.overall} OVR`;
}

function buildAutonomousInterviewContent(args: {
  state: SeasonState;
  player: Player | null;
  playerId: string;
  playerName: string;
  team: Team | null;
  triggerTag: InsiderInterviewTriggerTag;
  dayIndex: number;
  moraleFallback: number;
  fanSentimentFallback: number;
  statBlurb: string;
  existingQuestionPrompt?: string;
  existingReporterName?: string;
  questionCount?: 2 | 3;
}): AutonomousInterviewPayload {
  const {
    state,
    player,
    playerId,
    playerName,
    team,
    triggerTag,
    dayIndex,
    moraleFallback,
    fanSentimentFallback,
    statBlurb,
    existingQuestionPrompt,
    existingReporterName,
    questionCount,
  } = args;

  const seed = deterministicWireHash(
    `auto_intv|${playerId}|${state.year}|${dayIndex}|${triggerTag}`,
  );
  const reporterName = existingReporterName || pickSeeded(REPORTER_NAMES, seed);
  const lastName = playerName.split(' ').slice(-1)[0] || playerName;
  const city = team?.city ?? 'the city';
  const code = team?.code ?? 'PLB';
  const ballpark = team?.ballpark ?? 'our ballpark';
  const isPitcher = player ? isPitcherPlayer(player) : false;
  const coachLabel = isPitcher ? 'pitching coach' : 'hitting coach';
  const prepLabel = isPitcher ? 'bullpen routine' : 'cage routine';
  const actionVerb = isPitcher ? 'dealing on the mound' : 'seeing the ball well';

  // --- Dimension 1: Player Morale ---
  const morale = player ? getSafePlayerMorale(player) : moraleFallback;
  const moraleBand: 'HIGH' | 'NEUTRAL' | 'LOW' =
    morale >= 72 ? 'HIGH' : morale < 45 ? 'LOW' : 'NEUTRAL';

  // --- Dimension 2: Player Fan Sentiment ---
  const fanSentiment = player
    ? getSafeFanSentiment(player)
    : fanSentimentFallback;
  const sentimentBand: 'BELOVED' | 'NEUTRAL' | 'HOT_SEAT' =
    fanSentiment >= 75
      ? 'BELOVED'
      : fanSentiment < 35
        ? 'HOT_SEAT'
        : 'NEUTRAL';

  // --- Dimension 3: Team Record & Current Circumstances ---
  const wins = team?.wins ?? 0;
  const losses = team?.losses ?? 0;
  const games = wins + losses;
  const winPct = games > 0 ? wins / games : 0.5;
  const streakType = team?.streakType ?? null;
  const streakCount = team?.streakCount ?? 0;
  const isWinStreak = streakType === 'W' && streakCount >= 3;
  const isLossStreak = streakType === 'L' && streakCount >= 3;
  const isContending =
    games >= 10 &&
    (winPct >= 0.54 || (winPct >= 0.515 && state.currentDayIndex >= 75));
  const isRebuilding = games >= 10 && winPct <= 0.435;
  const isContractYear = player
    ? (player.contract?.yearsRemaining ?? 2) <= 1
    : triggerTag === 'CONTRACT YEAR CHECK-IN';
  const isOnTradeBlock = Boolean(player?.onTradeBlock);

  // Individual performance band (anchored to topic when explicit)
  let perfBand: 'HOT' | 'COLD' | 'STEADY' =
    triggerTag === 'HOT STREAK INTERVIEW'
      ? 'HOT'
      : triggerTag === 'SLUMP CHECK-IN'
        ? 'COLD'
        : 'STEADY';
  if (
    player &&
    triggerTag !== 'HOT STREAK INTERVIEW' &&
    triggerTag !== 'SLUMP CHECK-IN'
  ) {
    if (!isPitcherPlayer(player) && player.batting.ab >= 20) {
      const hs = computeHitterStats(player.batting, {
        defenseRating: player.defense,
        position: player.position,
      });
      if (hs.ops >= 0.835) perfBand = 'HOT';
      else if (hs.ops <= 0.655) perfBand = 'COLD';
    } else if (isPitcherPlayer(player) && player.pitching.outs >= 18) {
      const ps = computePitcherStats(player.pitching, {role: player.role});
      if (ps.era <= 3.15) perfBand = 'HOT';
      else if (ps.era >= 4.95) perfBand = 'COLD';
    }
  }

  // --- Dimension 4: Personal Trait ---
  const trait = player
    ? getPlayerPersonalityTrait(player)
    : deriveFallbackTrait(playerId, playerName);
  const traitLabel = getPersonalityTraitLabel(trait);
  if (player && !isValidPersonalityTrait(player.personalityTrait)) {
    player.personalityTrait = trait;
  }

  // Build concise situation factor tags so the manager can see what shaped the answer
  const situationFactors: string[] = [traitLabel];
  if (moraleBand === 'HIGH') situationFactors.push(`High Morale (${morale}%)`);
  else if (moraleBand === 'LOW') situationFactors.push(`Low Morale (${morale}%)`);
  if (sentimentBand === 'BELOVED') {
    situationFactors.push(`Beloved (${fanSentiment}%)`);
  } else if (sentimentBand === 'HOT_SEAT') {
    situationFactors.push(`Hot Seat (${fanSentiment}%)`);
  }
  if (isOnTradeBlock) situationFactors.push('Trade Block');
  if (isContractYear) situationFactors.push('Contract Year');
  if (isWinStreak) situationFactors.push(`W${streakCount} Streak`);
  else if (isLossStreak) situationFactors.push(`L${streakCount} Skid`);
  else if (isContending) situationFactors.push(`Contending (${wins}-${losses})`);
  else if (isRebuilding) situationFactors.push(`Rebuilding (${wins}-${losses})`);
  if (perfBand === 'HOT') situationFactors.push('Hot Stretch');
  else if (perfBand === 'COLD') situationFactors.push('Cold Stretch');

  const questionPrompt =
    existingQuestionPrompt ||
    buildBeatReporterQuestion({
      player,
      playerName,
      team,
      triggerTag,
      statBlurb,
      fanSentiment,
      isContractYear,
      isOnTradeBlock,
      isWinStreak,
      isLossStreak,
      isContending,
      isRebuilding,
    });

  let responseTone: InsiderInterviewTone = 'TEAM_FIRST';
  let responseToneLabel = 'Steady';
  let contextPill = `${traitLabel} · Steady`;
  let playerQuote = '';
  let spotlightTag = 'Trending Positive';
  let reactionSummary = '';
  let effects: InsiderInterviewPendingEffects = {
    playerMoraleDelta: 0,
    playerFanSentimentDelta: 0,
    teamMoraleDelta: 0,
    fanApprovalDelta: 0,
    gmPerceptionDelta: 0,
  };

  // ==========================================================================
  // STRICT TOPIC-FIRST AUTONOMOUS RESPONSE RESOLUTION
  // Gate response pools by `triggerTag` FIRST so quotes, tones, spotlight tags,
  // and numeric impact deltas ALWAYS directly answer the exact interview topic,
  // while personality traits, morale, fan sentiment, and club state shape HOW
  // the player talks about THAT topic.
  // ==========================================================================
  switch (triggerTag) {
    // ------------------------------------------------------------------------
    // TOPIC 1: HOT STREAK INTERVIEW
    // ------------------------------------------------------------------------
    case 'HOT STREAK INTERVIEW': {
      const hasChipOnShoulder =
        trait === 'VOLATILE' ||
        (sentimentBand === 'HOT_SEAT' &&
          trait !== 'TEAM_LEADER' &&
          trait !== 'MEDIA_DARLING' &&
          trait !== 'SHY_RESERVED') ||
        (moraleBand === 'LOW' &&
          trait !== 'TEAM_LEADER' &&
          trait !== 'MEDIA_DARLING' &&
          trait !== 'SHY_RESERVED' &&
          trait !== 'MERCENARY');

      const businessStreakFocus =
        trait === 'MERCENARY' ||
        ((isContractYear || isOnTradeBlock) &&
          trait !== 'TEAM_LEADER' &&
          trait !== 'MEDIA_DARLING' &&
          trait !== 'SHY_RESERVED' &&
          trait !== 'VOLATILE');

      if (hasChipOnShoulder) {
        const jabsCrowd = sentimentBand === 'HOT_SEAT';
        responseTone = 'SPICY';
        responseToneLabel = jabsCrowd ? 'Unapologetic' : 'Fiery';
        contextPill = jabsCrowd
          ? 'Hot Seat · Unapologetic'
          : isRebuilding
            ? 'Volatile · Chip on Shoulder'
            : 'Volatile · Fiery';

        if (jabsCrowd) {
          playerQuote = pickSeeded(
            isPitcher
              ? [
                  `"Funny how quiet the critics in the stands got once I started mowing lineups down. I don't need anybody's permission — I just take the mound and let the results silence the noise."`,
                  `"Everybody had an opinion from the upper deck a few weeks ago, and I kept every bit of it as fuel. Right now my stuff is electric, and the scoreboard is answering for me."`,
                ]
              : [
                  `"Funny how quiet the critics in the stands got once the ball started jumping off my bat. I don't need anybody's approval — I just lock in and let the numbers silence the noise."`,
                  `"People in the upper deck loved questioning me a few weeks ago, and I kept every bit of it as fuel. Right now I'm seeing beach balls up there, and I'm not slowing down for anybody."`,
                ],
            seed,
          );
          effects = {
            playerMoraleDelta: 3,
            playerFanSentimentDelta: -1,
            teamMoraleDelta: 0,
            fanApprovalDelta: 0,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Media Stir';
          reactionSummary = `${lastName} flashes unapologetic swagger during his hot streak, firing back at critics while backing it up with elite production.`;
        } else if (isRebuilding) {
          playerQuote = pickSeeded(
            isPitcher
              ? [
                  `"People love writing off guys on a ${wins}-${losses} club, and that chip on my shoulder has me locked in every fifth day. Nobody in the PLB wants to step in against me right now."`,
                  `"Standings don't dictate my fire. I'm out there proving every doubter wrong on the mound and showing this league what I'm made of."`,
                ]
              : [
                  `"People love writing off guys on a ${wins}-${losses} roster, and that chip on my shoulder has me locked in every single at-bat. Keep doubting me — the box score is doing the talking."`,
                  `"Nobody is giving a rebuilding club any respect, so I'm taking it personally at the plate. When I'm in rhythm like this, pitchers know they're in trouble."`,
                ],
            seed,
          );
          effects = {
            playerMoraleDelta: 3,
            playerFanSentimentDelta: 2,
            teamMoraleDelta: 1,
            fanApprovalDelta: 0,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Viral Soundbite';
          reactionSummary = `${lastName} brings fierce chip-on-the-shoulder swagger to his scorching stretch, energizing the ${code} dugout.`;
        } else {
          playerQuote = pickSeeded(
            isPitcher
              ? [
                  `"When my command is clicking like this, nobody in the PLB wants to walk into the box against me. Let the other dugouts talk — I'll keep letting the punchouts answer."`,
                  `"Funny how quiet the league's doubters got this week. I'm locked into a zone on the mound right now and feeding off every ounce of that energy."`,
                ]
              : [
                  `"When I'm locked in like this, nobody in the PLB wants to pitch to me. Let the other dugouts talk — I'll keep letting the exit velocities answer."`,
                  `"Funny how quiet all the doubters got once this heater started. I'm locked in, confident, and putting a charge into every mistake pitch I see."`,
                ],
            seed,
          );
          effects = {
            playerMoraleDelta: 3,
            playerFanSentimentDelta: 2,
            teamMoraleDelta: 1,
            fanApprovalDelta: 0,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Viral Soundbite';
          reactionSummary = `${lastName} delivers a fiery, swagger-heavy soundbite celebrating his hot streak and firing up the ${code} clubhouse.`;
        }
      } else if (businessStreakFocus) {
        responseTone = 'BUSINESS_MINDED';
        responseToneLabel = 'Business-Minded';
        contextPill = isOnTradeBlock
          ? 'Trade Block · Hot Streak'
          : isContractYear
            ? 'Contract Year · Hot Streak'
            : 'Mercenary · Confident';
        playerQuote = pickSeeded(
          isContractYear
            ? [
                `"This is the exact kind of surge I trained all winter to put on tape in a contract year. I'm locked in, stacking elite numbers, and letting my production set my value."`,
                `"When you bet on yourself, you have to deliver stretches like this. I'm staying healthy, ${actionVerb}, and building a stat line every front office has to respect."`,
              ]
            : isOnTradeBlock
              ? [
                  `"With deadline buzz swirling around my name, the best statement is stacking numbers like this. Every club in the PLB can see the value I bring right now."`,
                  `"I can't control trade calls, but I can control putting up elite production. Right now everything is clicking, and that speaks for itself."`,
                ]
              : [
                  `"I put in the work all winter to deliver elite production, and right now every mechanical adjustment is clicking. The numbers are right where they belong."`,
                  `"I know what my craft is worth in this league. Staying locked in through a heater like this is all about preparation paying off in the box score."`,
                ],
          seed,
        );
        effects = {
          playerMoraleDelta: 3,
          playerFanSentimentDelta: isContractYear || isOnTradeBlock ? 0 : 1,
          teamMoraleDelta: 0,
          fanApprovalDelta: 0,
          gmPerceptionDelta: 0,
        };
        spotlightTag =
          isContractYear || isOnTradeBlock ? 'Media Buzz' : 'Trending Positive';
        reactionSummary = `${lastName} stays cool and business-minded while spotlighting his surging production${isContractYear ? ' in a contract year' : isOnTradeBlock ? ' amid trade chatter' : ''}.`;
      } else if (
        trait === 'MEDIA_DARLING' ||
        (sentimentBand === 'BELOVED' &&
          trait !== 'SHY_RESERVED' &&
          trait !== 'COMPETITIVE')
      ) {
        responseTone = 'CONFIDENT';
        responseToneLabel = 'Electric';
        contextPill =
          trait === 'MEDIA_DARLING'
            ? 'Media Darling · Electric'
            : 'Beloved · Electric';
        playerQuote = pickSeeded(
          [
            `"Honestly, it's pure joy out there right now! Playing in front of ${city} when ${ballpark} is buzzing makes it effortless to lock in — credit to my teammates and our ${coachLabel} for keeping me loose."`,
            `"When the dugout energy is this electric and the ${city} fans are behind you, the game slows right down. I'm riding the wave and having a blast putting on a show!"`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 3,
          playerFanSentimentDelta: 5,
          teamMoraleDelta: 2,
          fanApprovalDelta: 2,
          gmPerceptionDelta: 1,
        };
        spotlightTag = 'Viral Soundbite';
        reactionSummary = `${lastName}'s charismatic hot-streak soundbite goes viral across ${city}, sending Fan Sentiment soaring.`;
      } else if (trait === 'TEAM_LEADER') {
        responseTone = 'TEAM_FIRST';
        responseToneLabel = 'Team-First';
        contextPill = 'Team Leader · Confident';
        playerQuote = pickSeeded(
          [
            `"Give all the credit to our ${coachLabel} and the guys in this clubhouse. My daily prep has been rock solid, and feeding off this lineup's energy makes it easy to stay locked in."`,
            `"Personal hot streaks are fun, but it starts with our daily work in the ${prepLabel} and teammates pushing each other every afternoon. I'm just glad I can set a tone for ${city}."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 3,
          playerFanSentimentDelta: 4,
          teamMoraleDelta: 3,
          fanApprovalDelta: 2,
          gmPerceptionDelta: 1,
        };
        spotlightTag = 'Trending Positive';
        reactionSummary = `${lastName} deflects hot-streak praise to teammates and coaches, lifting both clubhouse chemistry and ${city} fan support.`;
      } else if (trait === 'COMPETITIVE') {
        responseTone = 'COMPETITIVE';
        responseToneLabel = 'Locked In';
        contextPill = isContending
          ? 'Pennant Race · Driven'
          : 'Competitive · Locked In';
        playerQuote = pickSeeded(
          isContending
            ? [
                `"I'm locked in right now, sure, but nobody's celebrating a hot week in the middle of a pennant race. Keep our foot on the gas and turn this surge into division wins."`,
                `"The routine is dialed in and I'm ${actionVerb}, but the only stat that satisfies me is stacking wins for ${city} down the stretch."`,
              ]
            : [
                `"I'm locked in right now, and I'm not taking my foot off the gas for a single inning. You work for stretches like this so you can carry your club into the win column."`,
                `"Everything is clicking mechanically, and my mindset is simple: stay relentless, stack quality games, and turn this hot stretch into momentum for the whole dugout."`,
              ],
          seed,
        );
        effects = {
          playerMoraleDelta: 3,
          playerFanSentimentDelta: 3,
          teamMoraleDelta: 2,
          fanApprovalDelta: 1,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Locker Room Spark';
        reactionSummary = `${lastName} channels his scorching form into relentless competitive intensity inside the ${code} dugout.`;
      } else {
        // SHY_RESERVED
        responseTone = 'RESERVED';
        responseToneLabel = 'Understated';
        contextPill = 'Shy / Reserved · Understated';
        playerQuote = pickSeeded(
          isPitcher
            ? [
                `"Just sticking to my ${prepLabel}, trusting my catcher's signs, and attacking the strike zone. Trying not to overthink it while things are going well."`,
                `"Just keeping it simple out there — repeating my delivery and trying to give the guys a clean chance to win."`,
              ]
            : [
                `"Just seeing the ball well and sticking to my daily ${prepLabel}. Nothing fancy — trying to stay within myself and help the lineup."`,
                `"Things are falling right now, which always feels good. I'll just keep my head down, trust the routine, and get ready for tomorrow."`,
              ],
          seed,
        );
        effects = {
          playerMoraleDelta: 2,
          playerFanSentimentDelta: 2,
          teamMoraleDelta: 1,
          fanApprovalDelta: 0,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Steady Presence';
        reactionSummary = `${lastName} offers a calm, humble nod to routine and teammates during his hot stretch.`;
      }
      break;
    }

    // ------------------------------------------------------------------------
    // TOPIC 2: SLUMP CHECK-IN
    // ------------------------------------------------------------------------
    case 'SLUMP CHECK-IN': {
      if (
        trait === 'VOLATILE' ||
        (sentimentBand === 'HOT_SEAT' &&
          moraleBand === 'LOW' &&
          trait !== 'TEAM_LEADER' &&
          trait !== 'MEDIA_DARLING' &&
          trait !== 'SHY_RESERVED')
      ) {
        const hostileCrowd = sentimentBand === 'HOT_SEAT';
        const severeOutburst = hostileCrowd || moraleBand === 'LOW';
        responseTone = hostileCrowd ? 'DEFENSIVE' : 'FRUSTRATED';
        responseToneLabel = hostileCrowd ? 'Defensive' : 'Blunt';
        contextPill = hostileCrowd
          ? 'Hot Seat · Defensive'
          : 'Volatile · Frustrated';
        playerQuote = pickSeeded(
          hostileCrowd
            ? [
                `"Look, nobody is more furious about this slump than me — getting booed from the upper deck every night doesn't magically make results fall. I'm grinding through it my way."`,
                `"Everybody in the stands acts like PLB baseball is easy when you hit a cold spell. I'm working my tail off with the 25 guys in this room, and I'm not listening to armchair critics."`,
              ]
            : isPitcher
              ? [
                  `"It's maddening, plain and simple. Leaving pitches up and watching innings unravel during a cold spell like this is infuriating — pretending I'm fine with it isn't my style."`,
                  `"I hate scuffling like this. My timing's been off on the mound, and sugarcoating a rough stretch in front of a microphone isn't going to fix a thing."`,
                ]
              : [
                  `"It's maddening, plain and simple. Walking back to the dugout empty-handed night after night in a slump like this eats at you — pretending everything is fine isn't my style."`,
                  `"I'm pressing right now and I hate it. Nothing's finding grass during this cold spell, and sugarcoating it for the cameras isn't going to break me out."`,
                ],
          seed,
        );
        effects = severeOutburst
          ? {
              playerMoraleDelta: -2,
              playerFanSentimentDelta: -4,
              teamMoraleDelta: -1,
              fanApprovalDelta: -2,
              gmPerceptionDelta: -1,
            }
          : {
              playerMoraleDelta: -2,
              playerFanSentimentDelta: -2,
              teamMoraleDelta: -1,
              fanApprovalDelta: 0,
              gmPerceptionDelta: 0,
            };
        spotlightTag = severeOutburst
          ? 'Press Controversy'
          : 'Clubhouse Tension';
        reactionSummary = hostileCrowd
          ? `${lastName} snaps back at restless ${city} critics while scuffling, sparking a heated press controversy.`
          : `${lastName} vents openly over his cold spell, raising clubhouse tension on the ${code} beat.`;
      } else if (trait === 'TEAM_LEADER' || trait === 'MEDIA_DARLING') {
        responseTone = 'DETERMINED';
        responseToneLabel = 'Accountable';
        contextPill =
          sentimentBand === 'HOT_SEAT'
            ? 'Hot Seat · Accountable'
            : `${traitLabel} · Accountable`;
        playerQuote = pickSeeded(
          [
            `"No excuses — this slump is on me, and ${city} fans have every right to expect better. I'm putting in extra hours with our ${coachLabel} to lock my timing back in and earn back those cheers at ${ballpark}."`,
            `"Cold stretches happen over 162 games, and you own them head-on. My teammates have had my back, I'm trusting the ${prepLabel}, and I'm going to break out of this for ${city}."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 2,
          playerFanSentimentDelta: sentimentBand === 'HOT_SEAT' ? 4 : 3,
          teamMoraleDelta: 2,
          fanApprovalDelta: 1,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Trending Positive';
        reactionSummary = `${lastName} owns his cold spell with zero excuses, earning respect from ${city} fans and steadying the dugout.`;
      } else if (trait === 'COMPETITIVE') {
        responseTone = 'COMPETITIVE';
        responseToneLabel = 'Determined';
        contextPill = 'Competitive · Grinding';
        playerQuote = pickSeeded(
          [
            `"This cold stretch ticks me off more than anyone in the stands. I'm living in the video room and grinding through extra ${prepLabel} work — I'm not backing down until this turns."`,
            `"Slumps test your toughness. Nobody's going to hand me a breakout game, so I'm sharpening my approach and attacking every pitch until the numbers flip."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 2,
          playerFanSentimentDelta: 2,
          teamMoraleDelta: 1,
          fanApprovalDelta: 0,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Locker Room Spark';
        reactionSummary = `${lastName} responds to his slump with fierce accountability and extra work behind the scenes.`;
      } else if (trait === 'MERCENARY') {
        responseTone = 'BUSINESS_MINDED';
        responseToneLabel = 'Detached';
        contextPill = isContractYear
          ? 'Contract Year · Slump'
          : 'Mercenary · Detached';
        playerQuote = pickSeeded(
          [
            `"Cold spells are part of a 162-game sample. I don't ride the emotional rollercoaster from the stands — I'm focused on my mechanics and getting my stat line back where it belongs."`,
            `"Over a full season my track record evens out. I'm making quiet mechanical tweaks to break this slump without worrying about outside noise."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 0,
          playerFanSentimentDelta: -2,
          teamMoraleDelta: 0,
          fanApprovalDelta: -1,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Media Buzz';
        reactionSummary = `${lastName}'s cool, analytical reaction to his slump leaves skeptical ${city} fans wanting more urgency.`;
      } else if (trait === 'SHY_RESERVED') {
        responseTone = 'RESERVED';
        responseToneLabel = 'Quiet';
        contextPill = 'Shy / Reserved · Quiet';
        playerQuote = pickSeeded(
          [
            `"It's been a tough stretch at the ballpark. Not much to say except I'm keeping my head down, sticking to my ${prepLabel}, and working to turn it around."`,
            `"I know the results haven't been there lately. I'm keeping things simple and working quietly until it clicks again."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 0,
          playerFanSentimentDelta: 1,
          teamMoraleDelta: 0,
          fanApprovalDelta: 0,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Steady Presence';
        reactionSummary = `${lastName} handles slump questions with quiet composure and avoids adding extra noise.`;
      } else {
        responseTone = 'FRUSTRATED';
        responseToneLabel = 'Worn Down';
        contextPill = 'Low Morale · Slump';
        playerQuote = pickSeeded(
          [
            `"Honestly, grinding through a cold stretch like this weighs on you. I'm searching for the right adjustment to get back on track."`,
            `"It's tough when you feel like you're working every day and the box score still won't budge. Just trying to find one clean game to reset."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: -1,
          playerFanSentimentDelta: -1,
          teamMoraleDelta: -1,
          fanApprovalDelta: 0,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Clubhouse Tension';
        reactionSummary = `${lastName} sounds visibly worn down by his slump, signaling a need for a confidence boost.`;
      }
      break;
    }

    // ------------------------------------------------------------------------
    // TOPIC 3: TRADE RUMOR BUZZ
    // ------------------------------------------------------------------------
    case 'TRADE RUMOR BUZZ': {
      if (
        trait === 'VOLATILE' ||
        (moraleBand === 'LOW' &&
          trait !== 'TEAM_LEADER' &&
          trait !== 'MEDIA_DARLING' &&
          trait !== 'SHY_RESERVED' &&
          trait !== 'MERCENARY')
      ) {
        responseTone = 'FRUSTRATED';
        responseToneLabel = 'Blunt';
        contextPill = isOnTradeBlock
          ? 'Trade Block · Frustrated'
          : 'Volatile · Blunt';
        playerQuote = pickSeeded(
          [
            `"If the front office wants to shop me before the Day ${TRADE_DEADLINE_DAY} deadline, they know where my locker is. I'm tired of hearing trade rumors every afternoon instead of straight answers."`,
            `"Look, everybody in this room reads the wire. If ${city} doesn't see me in the long-term plans, make a move and let's stop pretending."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: -3,
          playerFanSentimentDelta: -3,
          teamMoraleDelta: -1,
          fanApprovalDelta: -1,
          gmPerceptionDelta: -1,
        };
        spotlightTag = 'Press Controversy';
        reactionSummary = `${lastName}'s blunt comments on trade rumors stir front-office tension around the ${code} clubhouse.`;
      } else if (trait === 'MERCENARY') {
        responseTone = 'BUSINESS_MINDED';
        responseToneLabel = 'Business-Minded';
        contextPill = isOnTradeBlock
          ? 'Trade Block · Business-Minded'
          : 'Mercenary · Business-Minded';
        playerQuote = pickSeeded(
          [
            `"Baseball is a business, especially ahead of the Day ${TRADE_DEADLINE_DAY} deadline. Contending clubs know what I bring — wherever I end up, my production is going to show up in the box score."`,
            `"I don't get sentimental about trade rumors. My job is to stay healthy, put up numbers, and let front offices figure out who values me most."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 1,
          playerFanSentimentDelta: perfBand === 'HOT' ? -1 : -3,
          teamMoraleDelta: 0,
          fanApprovalDelta: -1,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Media Buzz';
        reactionSummary = `${lastName} keeps deadline talk strictly business — ${city} fans sense he wouldn't blink at a change of scenery.`;
      } else if (trait === 'SHY_RESERVED') {
        responseTone = 'RESERVED';
        responseToneLabel = 'Understated';
        contextPill = isOnTradeBlock
          ? 'Trade Block · Reserved'
          : 'Shy / Reserved · Understated';
        playerQuote = pickSeeded(
          [
            `"I don't really follow the trade rumors. I just show up, do my prep, and control what I can between the lines."`,
            `"Deadline chatter is above my pay grade. I keep my head down and focus on tonight's matchup."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 0,
          playerFanSentimentDelta: 1,
          teamMoraleDelta: 0,
          fanApprovalDelta: 0,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Steady Presence';
        reactionSummary = `${lastName} brushes past trade chatter quietly, keeping clubhouse drama to a minimum.`;
      } else if (trait === 'TEAM_LEADER' || trait === 'MEDIA_DARLING') {
        responseTone = 'TEAM_FIRST';
        responseToneLabel = 'Loyal';
        contextPill = `${traitLabel} · Loyal`;
        playerQuote = pickSeeded(
          [
            `"I understand how this business works around the deadline, but I love wearing a ${city} uniform and battling for these teammates and fans."`,
            `"I'm not looking for the exit. I care deeply about this locker room in ${city}, and as long as my name is on the lineup card here, I'm giving everything I've got."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 2,
          playerFanSentimentDelta: 5,
          teamMoraleDelta: 2,
          fanApprovalDelta: 2,
          gmPerceptionDelta: 1,
        };
        spotlightTag = 'Trending Positive';
        reactionSummary = `${lastName} reaffirms his loyalty to ${city} despite deadline chatter, earning a warm surge in home Fan Sentiment.`;
      } else {
        // COMPETITIVE
        responseTone = 'COMPETITIVE';
        responseToneLabel = 'Driven';
        contextPill = isOnTradeBlock
          ? 'Trade Block · Driven'
          : 'Competitive · Driven';
        playerQuote = pickSeeded(
          [
            `"Trade buzz just means clubs notice when you compete. I'm locked in on winning tonight and proving I'm a difference-maker every single inning."`,
            `"Deadline noise doesn't distract me — it sharpens me. Put me in the biggest spot of the game and watch how I respond."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 2,
          playerFanSentimentDelta: 2,
          teamMoraleDelta: 1,
          fanApprovalDelta: 0,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Locker Room Spark';
        reactionSummary = `${lastName} channels trade deadline noise into competitive focus inside the ${code} dugout.`;
      }
      break;
    }

    // ------------------------------------------------------------------------
    // TOPIC 4: CONTRACT YEAR CHECK-IN
    // ------------------------------------------------------------------------
    case 'CONTRACT YEAR CHECK-IN': {
      if (trait === 'VOLATILE' && (moraleBand === 'LOW' || isRebuilding)) {
        responseTone = 'FRUSTRATED';
        responseToneLabel = 'Blunt';
        contextPill = 'Contract Year · Blunt';
        playerQuote = pickSeeded(
          [
            `"I haven't seen real urgency from the front office on an extension, and I'm not handing out discounts just to sit through a ${wins}-${losses} season. Show me commitment or I'll test free agency."`,
            `"Look, free agency is right around the corner. If ${city} wants me here long-term, step up to the table — otherwise 29 other clubs will have their shot."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: -2,
          playerFanSentimentDelta: -3,
          teamMoraleDelta: -1,
          fanApprovalDelta: -1,
          gmPerceptionDelta: -1,
        };
        spotlightTag = 'Press Controversy';
        reactionSummary = `${lastName} puts public pressure on the ${code} front office over his expiring contract, stirring local headlines.`;
      } else if (trait === 'MERCENARY' || trait === 'VOLATILE') {
        responseTone = 'BUSINESS_MINDED';
        responseToneLabel = 'Business-Minded';
        contextPill =
          trait === 'VOLATILE'
            ? 'Contract Year · Candid'
            : 'Contract Year · Business-Minded';
        playerQuote = pickSeeded(
          [
            `"Baseball is a business, plain and simple. I'm focused on putting up numbers that speak for themselves — we'll see who values that most when free agency opens."`,
            `"I'm not making any long-term promises right now. My job is to stay healthy, maximize my production, and let my agent handle extension talks."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 1,
          playerFanSentimentDelta: perfBand === 'HOT' ? -1 : -2,
          teamMoraleDelta: 0,
          fanApprovalDelta: -1,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Media Buzz';
        reactionSummary = `${lastName} keeps contract-year talks strictly business — fans read his noncommittal stance as a sign he may test free agency.`;
      } else if (trait === 'TEAM_LEADER' || trait === 'MEDIA_DARLING') {
        responseTone = 'TEAM_FIRST';
        responseToneLabel = 'Loyal';
        contextPill = `${traitLabel} · Loyal`;
        playerQuote = pickSeeded(
          [
            `"My agent and the front office can talk whenever they're ready, and they know I'd love to stay in ${city} long-term. Right now my heart is focused on winning for this clubhouse and ${ballpark}."`,
            `"I love what we're building in ${city} and how these fans treat me. If we can work out an extension that makes sense for both sides, this is where I want to be."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 2,
          playerFanSentimentDelta: 5,
          teamMoraleDelta: 2,
          fanApprovalDelta: 2,
          gmPerceptionDelta: 1,
        };
        spotlightTag = 'Trending Positive';
        reactionSummary = `${lastName} voices strong interest in staying in ${city}, thrilling the home fanbase.`;
      } else if (trait === 'COMPETITIVE') {
        responseTone = 'COMPETITIVE';
        responseToneLabel = 'Win-First';
        contextPill = 'Contract Year · Driven';
        playerQuote = pickSeeded(
          [
            `"Contract talk doesn't distract me — it sharpens me. Winning games fixes everything in this league, and I want to prove I can lead ${city} into October."`,
            `"I'll worry about free agency the day after the final out. Right now the only thing on my mind is competing for every win we can get."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 2,
          playerFanSentimentDelta: 2,
          teamMoraleDelta: 1,
          fanApprovalDelta: 1,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Locker Room Spark';
        reactionSummary = `${lastName} brushes past contract-year distractions and locks squarely onto winning.`;
      } else {
        // SHY_RESERVED
        responseTone = 'RESERVED';
        responseToneLabel = 'Understated';
        contextPill = 'Contract Year · Reserved';
        playerQuote = pickSeeded(
          [
            `"I let my agent handle all the contract stuff. I just show up, stick to my routine, and try to play good baseball for ${city}."`,
            `"Haven't spent much time thinking about the offseason. Just taking it one game at a time and enjoying being around the guys."`,
          ],
          seed,
        );
        effects = {
          playerMoraleDelta: 0,
          playerFanSentimentDelta: 1,
          teamMoraleDelta: 0,
          fanApprovalDelta: 0,
          gmPerceptionDelta: 0,
        };
        spotlightTag = 'Steady Presence';
        reactionSummary = `${lastName} keeps his contract year low-key and avoids locker-room distractions.`;
      }
      break;
    }

    // ------------------------------------------------------------------------
    // TOPIC 5: CROWD SENTIMENT SPOTLIGHT (Beloved vs. Hot Seat sub-contexts)
    // ------------------------------------------------------------------------
    case 'CROWD SENTIMENT SPOTLIGHT': {
      if (fanSentiment >= 55) {
        // Beloved / Positive Crowd Reception
        if (trait === 'MEDIA_DARLING') {
          responseTone = 'CONFIDENT';
          responseToneLabel = 'Electric';
          contextPill = 'Media Darling · Beloved';
          playerQuote = pickSeeded(
            [
              `"Are you kidding me? Hearing ${ballpark} erupt like that when my name hits the PA is the best rush in the PLB! ${city} has had my back from day one, and I feed off every decibel."`,
              `"This city brings unmatched energy every single night. Keep bringing the noise, ${city}, and I'll keep giving you reasons to stand up and cheer!"`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 3,
            playerFanSentimentDelta: 5,
            teamMoraleDelta: 2,
            fanApprovalDelta: 3,
            gmPerceptionDelta: 1,
          };
          spotlightTag = 'Viral Soundbite';
          reactionSummary = `${lastName}'s heartfelt shoutout to the ${ballpark} faithful goes viral across ${city}.`;
        } else if (trait === 'TEAM_LEADER') {
          responseTone = 'TEAM_FIRST';
          responseToneLabel = 'Grateful';
          contextPill = 'Team Leader · Grateful';
          playerQuote = pickSeeded(
            [
              `"You never take a reception like that for granted. ${city} fans know when a clubhouse leaves everything on the field, and that bond pushes all 25 of us every night."`,
              `"Hearing ${ballpark} get loud means the world to me and my family. We want to reward this fanbase with winning baseball all summer long."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 3,
            playerFanSentimentDelta: 4,
            teamMoraleDelta: 3,
            fanApprovalDelta: 2,
            gmPerceptionDelta: 1,
          };
          spotlightTag = 'Trending Positive';
          reactionSummary = `${lastName} shares the home-crowd love with teammates, boosting both morale and fan approval.`;
        } else if (trait === 'VOLATILE') {
          responseTone = 'SPICY';
          responseToneLabel = 'Fired Up';
          contextPill = 'Volatile · Fired Up';
          playerQuote = pickSeeded(
            [
              `"When ${ballpark} gets rowdy like that, it's pure adrenaline. I love playing for a crowd with an edge — opposing teams hate walking into our building."`,
              `"This crowd gets my fire, and I give it right back to them. Keep ${ballpark} loud and watch what we do to visitors."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 3,
            playerFanSentimentDelta: 3,
            teamMoraleDelta: 1,
            fanApprovalDelta: 1,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Viral Soundbite';
          reactionSummary = `${lastName} embraces the roaring ${ballpark} atmosphere with fiery swagger that fires up the crowd.`;
        } else if (trait === 'COMPETITIVE') {
          responseTone = 'COMPETITIVE';
          responseToneLabel = 'Driven';
          contextPill = 'Competitive · Driven';
          playerQuote = pickSeeded(
            [
              `"Hearing ${city} behind you raises the bar every single night. That kind of passion deserves October baseball, and that's what we're chasing."`,
              `"You feel that crowd in big moments, and it makes you want to deliver even more. I love competing in front of fans who care this much."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 3,
            playerFanSentimentDelta: 3,
            teamMoraleDelta: 1,
            fanApprovalDelta: 1,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Locker Room Spark';
          reactionSummary = `${lastName} channels the love from ${ballpark} into fierce motivation to deliver wins.`;
        } else if (trait === 'MERCENARY') {
          responseTone = 'BUSINESS_MINDED';
          responseToneLabel = 'Appreciative';
          contextPill = 'Mercenary · Appreciative';
          playerQuote = pickSeeded(
            [
              `"Fans respect elite production, and it's great seeing ${city} appreciate the work I put into my game. Keep producing and the cheers take care of themselves."`,
              `"Playing in front of a loud ballpark makes every night feel like a big stage. I appreciate the support and plan to keep earning it in the box score."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 2,
            playerFanSentimentDelta: 1,
            teamMoraleDelta: 0,
            fanApprovalDelta: 0,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Trending Positive';
          reactionSummary = `${lastName} acknowledges the strong ${ballpark} backing with composed confidence.`;
        } else {
          // SHY_RESERVED
          responseTone = 'RESERVED';
          responseToneLabel = 'Humble';
          contextPill = 'Shy / Reserved · Humble';
          playerQuote = pickSeeded(
            [
              `"It's really humbling, honestly. I'm not big on the spotlight, so hearing the ${city} fans cheer like that means more than I can put into words."`,
              `"Just grateful for the support at ${ballpark}. I try to repay it by playing hard every inning."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 2,
            playerFanSentimentDelta: 3,
            teamMoraleDelta: 1,
            fanApprovalDelta: 1,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Steady Presence';
          reactionSummary = `${lastName}'s humble gratitude endears him even further to the ${city} faithful.`;
        }
      } else {
        // Hot Seat / Tough Crowd Reception (fanSentiment < 55)
        if (
          trait === 'VOLATILE' ||
          (moraleBand === 'LOW' &&
            trait !== 'TEAM_LEADER' &&
            trait !== 'MEDIA_DARLING' &&
            trait !== 'SHY_RESERVED' &&
            trait !== 'MERCENARY')
        ) {
          responseTone = 'DEFENSIVE';
          responseToneLabel = 'Defensive';
          contextPill =
            trait === 'VOLATILE' ? 'Volatile · Defensive' : 'Hot Seat · Defensive';
          playerQuote = pickSeeded(
            perfBand === 'HOT'
              ? [
                  `"I'm out here producing and still hearing noise from the upper deck? I don't play for armchair critics — I play for the 25 guys grinding in this room."`,
                  `"People in the stands are going to say whatever they want regardless of the box score. I tune out the boos and let my teammates judge my work."`,
                ]
              : [
                  `"Booing your own guys in the middle of a grind doesn't help anybody win. Everybody in the stands acts like PLB baseball is easy."`,
                  `"I don't play for armchair critics in the upper deck. I play for the 25 guys grinding in this room, and jeers from the stands don't rattle me."`,
                ],
            seed,
          );
          effects = {
            playerMoraleDelta: -1,
            playerFanSentimentDelta: -4,
            teamMoraleDelta: -1,
            fanApprovalDelta: -2,
            gmPerceptionDelta: -1,
          };
          spotlightTag = 'Press Controversy';
          reactionSummary = `${lastName} pushes back at the home stands — local sports talk ignites as Fan Sentiment drops.`;
        } else if (trait === 'SHY_RESERVED') {
          responseTone = 'RESERVED';
          responseToneLabel = 'Guarded';
          contextPill = 'Shy / Reserved · Guarded';
          playerQuote = pickSeeded(
            [
              `"I hear it, sure. Not much to say right now except I'm putting my head down and working to give them more to cheer about."`,
              `"Fans want wins and big performances. I'll keep it quiet and let my play on the field answer."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 0,
            playerFanSentimentDelta: 1,
            teamMoraleDelta: 0,
            fanApprovalDelta: 0,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Steady Presence';
          reactionSummary = `${lastName} keeps his response brief and understated, avoiding further friction with the home crowd.`;
        } else if (trait === 'MERCENARY') {
          responseTone = 'BUSINESS_MINDED';
          responseToneLabel = 'Detached';
          contextPill = 'Mercenary · Detached';
          playerQuote = pickSeeded(
            [
              `"Crowds cheer when the numbers pop and boo when they dip. I don't take it personally — I'm worried about my mechanics and my stat line."`,
              `"Noise from the stands doesn't change my routine. Over 162 games my track record speaks for itself."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 1,
            playerFanSentimentDelta: -3,
            teamMoraleDelta: 0,
            fanApprovalDelta: -1,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Media Buzz';
          reactionSummary = `${lastName}'s cool detachment leaves skeptical ${city} fans wanting more fire.`;
        } else {
          // TEAM_LEADER, COMPETITIVE, MEDIA_DARLING -> Gritty accountability wins fans back
          responseTone = 'DETERMINED';
          responseToneLabel = 'Determined';
          contextPill = 'Hot Seat · Determined';
          playerQuote = pickSeeded(
            perfBand === 'HOT'
              ? [
                  `"${city} fans spend their hard-earned credits because they care deeply about winning. I'm going to keep stacking big nights until every seat at ${ballpark} is back on its feet."`,
                  `"I respect passionate fans who demand excellence. I'm locked in right now and determined to turn every skeptic in ${ballpark} back into a believer."`,
                ]
              : [
                  `"They spend their hard-earned credits to watch winning baseball, and I haven't given them my best yet. I hear every bit of it, and I'm going to earn back every cheer at ${ballpark}."`,
                  `"No excuses — I expect way more out of myself than anyone in the stands does. I'm putting in the extra hours right now to turn those boos back into standing ovations."`,
                ],
            seed,
          );
          effects = {
            playerMoraleDelta: 2,
            playerFanSentimentDelta: 5,
            teamMoraleDelta: 1,
            fanApprovalDelta: 2,
            gmPerceptionDelta: 1,
          };
          spotlightTag = 'Trending Positive';
          reactionSummary = `${lastName}'s accountable, gritty response wins respect from a restless ${city} fanbase.`;
        }
      }
      break;
    }

    // ------------------------------------------------------------------------
    // TOPIC 6: LINEUP ROLE Q&A (Clubhouse Pulse — Surging vs. Struggle vs. Steady)
    // ------------------------------------------------------------------------
    case 'LINEUP ROLE Q&A':
    default: {
      const clubStruggling = isLossStreak || isRebuilding;
      const clubSurging = !clubStruggling && (isWinStreak || isContending);

      if (clubStruggling) {
        if (trait === 'VOLATILE') {
          responseTone = 'FRUSTRATED';
          responseToneLabel = 'Frustrated';
          contextPill = 'Volatile · Frustrated';
          playerQuote = pickSeeded(
            [
              `"Let's not sugarcoat it — we're playing sloppy baseball right now and it's infuriating. Sitting at ${wins}-${losses}, everybody in this building needs to wake up."`,
              `"I hate losing like this. We keep giving away winnable games, and pretending everything is fine in front of a microphone isn't my style."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: -2,
            playerFanSentimentDelta: -3,
            teamMoraleDelta: -2,
            fanApprovalDelta: -1,
            gmPerceptionDelta: -1,
          };
          spotlightTag = 'Press Controversy';
          reactionSummary = `${lastName} vents openly over the club's tough stretch, ratcheting up media scrutiny on the ${code} clubhouse.`;
        } else if (trait === 'TEAM_LEADER') {
          responseTone = 'TEAM_FIRST';
          responseToneLabel = 'Accountable';
          contextPill = 'Team Leader · Accountable';
          playerQuote = pickSeeded(
            [
              `"Rough stretches test what a clubhouse is made of. Nobody is pointing fingers in here — I'll shoulder my share, and we're going to grind out of this ${wins}-${losses} stretch together."`,
              `"The record isn't where we want it, no question. But I believe in the character in this locker room, and we're sticking together for ${city}."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 2,
            playerFanSentimentDelta: 4,
            teamMoraleDelta: 3,
            fanApprovalDelta: 1,
            gmPerceptionDelta: 1,
          };
          spotlightTag = 'Trending Positive';
          reactionSummary = `${lastName} steps up as a steady clubhouse voice, lifting team chemistry amid the tough stretch.`;
        } else if (trait === 'COMPETITIVE') {
          responseTone = 'COMPETITIVE';
          responseToneLabel = 'Fired Up';
          contextPill = 'Competitive · Fired Up';
          playerQuote = pickSeeded(
            [
              `"This stretch stings, and it should. Nobody is coming to rescue us — we have to look in the mirror, sharpen our execution, and claw our way out starting tonight."`,
              `"I didn't sign up to coast through a tough record. We've got too much pride in this dugout to keep dropping winnable games."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 2,
            playerFanSentimentDelta: 2,
            teamMoraleDelta: 2,
            fanApprovalDelta: 1,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Locker Room Spark';
          reactionSummary = `${lastName}'s intense, accountable edge challenges the ${code} dugout to turn the tide.`;
        } else if (trait === 'MEDIA_DARLING') {
          responseTone = 'DETERMINED';
          responseToneLabel = 'Resilient';
          contextPill = 'Media Darling · Resilient';
          playerQuote = pickSeeded(
            [
              `"I know ${wins}-${losses} tests everybody's patience, including the ${city} faithful. Stick with us — the energy in here is resilient, and we're hungry to give ${ballpark} a big run."`,
              `"Tough stretches happen when you're building, but this group cares deeply about ${city}. We're going to keep battling every single night for these fans."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 2,
            playerFanSentimentDelta: 3,
            teamMoraleDelta: 1,
            fanApprovalDelta: 2,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Trending Positive';
          reactionSummary = `${lastName} keeps spirits resilient and reassures ${city} fans through a rough stretch.`;
        } else if (trait === 'MERCENARY') {
          responseTone = 'BUSINESS_MINDED';
          responseToneLabel = 'Pragmatic';
          contextPill = 'Mercenary · Pragmatic';
          playerQuote = pickSeeded(
            [
              `"The standings are what they are at ${wins}-${losses}. All I can control is my own role, my preparation, and putting strong individual numbers on the board."`,
              `"Losing stretches are frustrating, sure, but I treat every game professionally and focus on holding up my end of the ledger."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 0,
            playerFanSentimentDelta: -2,
            teamMoraleDelta: 0,
            fanApprovalDelta: -1,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Media Buzz';
          reactionSummary = `${lastName} stays detached during the club's skid, focusing squarely on his own stat line.`;
        } else {
          // SHY_RESERVED
          responseTone = 'RESERVED';
          responseToneLabel = 'Quiet';
          contextPill = 'Shy / Reserved · Quiet';
          playerQuote = pickSeeded(
            [
              `"It's been a tough stretch for the group. I'm just sticking to my ${prepLabel}, keeping things simple, and doing my job whenever my name is called."`,
              `"Not much to say when games aren't going our way. Just keep working quietly and wait for the turn."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 0,
            playerFanSentimentDelta: 0,
            teamMoraleDelta: 0,
            fanApprovalDelta: 0,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Steady Presence';
          reactionSummary = `${lastName} keeps things brief and low-key amid the club's tough stretch.`;
        }
      } else if (clubSurging) {
        if (trait === 'TEAM_LEADER') {
          responseTone = 'TEAM_FIRST';
          responseToneLabel = 'Confident';
          contextPill = 'Team Leader · Confident';
          playerQuote = pickSeeded(
            [
              `"This clubhouse chemistry is as tight as any team I've played on. Every guy embraces his role, and ${city} fans can feel that winning energy every night."`,
              `"Credit to the coaching staff and every guy in this room — we're playing unselfish baseball and feeding off the crowd at ${ballpark}."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 3,
            playerFanSentimentDelta: 4,
            teamMoraleDelta: 3,
            fanApprovalDelta: 2,
            gmPerceptionDelta: 1,
          };
          spotlightTag = 'Trending Positive';
          reactionSummary = `${lastName} spotlights clubhouse unity during ${city}'s surge, lifting morale and crowd support.`;
        } else if (trait === 'MEDIA_DARLING') {
          responseTone = 'CONFIDENT';
          responseToneLabel = 'Electric';
          contextPill = 'Media Darling · Electric';
          playerQuote = pickSeeded(
            [
              `"Playing in front of ${city} when ${ballpark} is rocking during a run like this is the best feeling in the PLB! Keep bringing the noise and we'll keep putting on a show."`,
              `"This dugout is loose, confident, and loving every minute of this stretch. When ${city} brings this kind of energy, it feels like we can beat anybody."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 3,
            playerFanSentimentDelta: 5,
            teamMoraleDelta: 2,
            fanApprovalDelta: 3,
            gmPerceptionDelta: 1,
          };
          spotlightTag = 'Viral Soundbite';
          reactionSummary = `${lastName}'s upbeat clubhouse soundbite goes viral across ${city}, sending Fan Sentiment soaring.`;
        } else if (trait === 'COMPETITIVE') {
          responseTone = 'COMPETITIVE';
          responseToneLabel = 'Driven';
          contextPill = 'Competitive · Driven';
          playerQuote = pickSeeded(
            [
              `"We love how we're clicking at ${wins}-${losses}, sure, but nobody in this room is throwing a parade yet. The standard is winning this division and playing deep into October."`,
              `"The clubhouse is hungry right now. Stack wins today, reset tomorrow, and keep our foot on the gas."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 3,
            playerFanSentimentDelta: 3,
            teamMoraleDelta: 2,
            fanApprovalDelta: 1,
            gmPerceptionDelta: 1,
          };
          spotlightTag = 'Locker Room Spark';
          reactionSummary = `${lastName} keeps the ${code} clubhouse hungry and locked onto the pennant race.`;
        } else if (trait === 'VOLATILE') {
          responseTone = 'SPICY';
          responseToneLabel = 'Fiery';
          contextPill = 'Volatile · Fiery';
          playerQuote = pickSeeded(
            [
              `"Funny how quiet all the preseason doubters got while we're rolling at ${wins}-${losses}. Keep writing ${city} off — it's pure rocket fuel for this locker room."`,
              `"Everybody in this dugout plays with an edge right now. Let the other clubs talk — we'll keep letting the scoreboard answer."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 3,
            playerFanSentimentDelta: 2,
            teamMoraleDelta: 1,
            fanApprovalDelta: 1,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Viral Soundbite';
          reactionSummary = `${lastName} fires a swagger-heavy shot at doubters, energizing the dugout during ${city}'s surge.`;
        } else if (trait === 'MERCENARY') {
          responseTone = 'BUSINESS_MINDED';
          responseToneLabel = 'Confident';
          contextPill = 'Mercenary · Confident';
          playerQuote = pickSeeded(
            [
              `"Winning baseball makes the showcase even brighter. I'm locked into my role and glad to see my production helping ${city} stack wins."`,
              `"When a roster is rolling at ${wins}-${losses}, everybody's value rises. I'm focused on keeping my numbers sharp down the stretch."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 2,
            playerFanSentimentDelta: 1,
            teamMoraleDelta: 0,
            fanApprovalDelta: 0,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Trending Positive';
          reactionSummary = `${lastName} highlights his steady contribution during ${city}'s winning stretch.`;
        } else {
          // SHY_RESERVED
          responseTone = 'RESERVED';
          responseToneLabel = 'Understated';
          contextPill = 'Shy / Reserved · Understated';
          playerQuote = pickSeeded(
            [
              `"Just trying to stick to my routine and help the guys out. Everybody in the room has been doing their part during this run."`,
              `"Feels good contributing to wins for ${city}. I'll keep my head down and get ready for tomorrow."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 1,
            playerFanSentimentDelta: 2,
            teamMoraleDelta: 1,
            fanApprovalDelta: 0,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Steady Presence';
          reactionSummary = `${lastName} gives a brief, humble nod to teammates during ${city}'s upbeat run.`;
        }
      } else {
        // Balanced / Mid-Season Role Check-In — driven cleanly by personal trait & morale
        if (trait === 'SHY_RESERVED') {
          responseTone = 'RESERVED';
          responseToneLabel = 'Understated';
          contextPill = 'Shy / Reserved · Understated';
          playerQuote = pickSeeded(
            [
              `"Taking it one day at a time. Just keeping my head down, trusting my ${prepLabel}, and staying ready whenever my name is called."`,
              `"It's a long 162-game season. Nothing flashy — just show up, prepare, and compete for ${city}."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 0,
            playerFanSentimentDelta: 0,
            teamMoraleDelta: 0,
            fanApprovalDelta: 0,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Steady Presence';
          reactionSummary = `${lastName} delivers a calm, understated soundbite with steady clubhouse footing.`;
        } else if (trait === 'TEAM_LEADER') {
          responseTone = 'TEAM_FIRST';
          responseToneLabel = 'Steady';
          contextPill = 'Team Leader · Steady';
          playerQuote = pickSeeded(
            [
              `"Wherever the skipper puts me on the card, I'm ready to help ${city} win. We've got a good group in here and we're building day by day."`,
              `"Staying even-keeled is the secret over six months of PLB baseball. Keep backing each other and the wins will stack up."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 2,
            playerFanSentimentDelta: 2,
            teamMoraleDelta: 2,
            fanApprovalDelta: 1,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Trending Positive';
          reactionSummary = `${lastName} projects steady veteran poise and strengthens clubhouse cohesion.`;
        } else if (trait === 'MEDIA_DARLING') {
          responseTone = 'CONFIDENT';
          responseToneLabel = 'Upbeat';
          contextPill = 'Media Darling · Upbeat';
          playerQuote = pickSeeded(
            [
              `"I love coming to ${ballpark} every day and seeing the ${city} faithful out there. Stick with us — our best baseball is right around the corner!"`,
              `"We're having fun competing for this city. Give us one loud homestand and watch this place come alive."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 2,
            playerFanSentimentDelta: 4,
            teamMoraleDelta: 1,
            fanApprovalDelta: 1,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Trending Positive';
          reactionSummary = `${lastName}'s upbeat tone charms the ${city} beat and nudges Fan Sentiment upward.`;
        } else if (trait === 'COMPETITIVE') {
          responseTone = 'COMPETITIVE';
          responseToneLabel = 'Locked In';
          contextPill = 'Competitive · Locked In';
          playerQuote = pickSeeded(
            [
              `"Steady isn't good enough for me — I want to push this roster into the thick of the race. Every inning matters from here on out."`,
              `"I'm hunting for an extra gear right now. Close games decide divisions, and I want to be in the middle of those moments for ${city}."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 2,
            playerFanSentimentDelta: 1,
            teamMoraleDelta: 1,
            fanApprovalDelta: 0,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Locker Room Spark';
          reactionSummary = `${lastName} brings a sharp competitive edge to the mid-season press scrum.`;
        } else if (trait === 'VOLATILE') {
          responseTone = moraleBand === 'LOW' ? 'FRUSTRATED' : 'SPICY';
          responseToneLabel = moraleBand === 'LOW' ? 'Impatient' : 'Restless';
          contextPill =
            moraleBand === 'LOW'
              ? 'Volatile · Impatient'
              : 'Volatile · Restless';
          playerQuote = pickSeeded(
            [
              `"Honestly, I feel like I can do a lot more than what we're showing at ${wins}-${losses}. Turn me loose in bigger spots and judge the results."`,
              `"Middle-of-the-pack baseball doesn't sit well with me. Somebody's got to light a spark around this clubhouse."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: -1,
            playerFanSentimentDelta: -1,
            teamMoraleDelta: 0,
            fanApprovalDelta: 0,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Media Buzz';
          reactionSummary = `${lastName}'s restless tone raises a few eyebrows on the ${code} beat.`;
        } else {
          // MERCENARY
          responseTone = 'BUSINESS_MINDED';
          responseToneLabel = 'Pragmatic';
          contextPill = 'Mercenary · Pragmatic';
          playerQuote = pickSeeded(
            [
              `"I focus on my preparation, my health, and my numbers. Take care of your individual craft and everything else takes care of itself."`,
              `"I treat every game like a job evaluation. Stay sharp, stay consistent, and let the stats talk."`,
            ],
            seed,
          );
          effects = {
            playerMoraleDelta: 1,
            playerFanSentimentDelta: -1,
            teamMoraleDelta: 0,
            fanApprovalDelta: 0,
            gmPerceptionDelta: 0,
          };
          spotlightTag = 'Steady Presence';
          reactionSummary = `${lastName} keeps it pragmatic and focused squarely on personal consistency.`;
        }
      }
      break;
    }
  }

  const cleanQ1Question = sanitizeWireText(questionPrompt);
  const cleanQ1Quote = sanitizeWireText(playerQuote);
  const q1Controversy = spotlightTag === 'Press Controversy';

  const usedQuestions = new Set<string>([cleanQ1Question.trim().toLowerCase()]);
  const usedQuotes = new Set<string>([cleanQ1Quote.trim().toLowerCase()]);

  const q1Exchange: InterviewExchange = {
    id: `ex_${dayIndex}_${playerId}_1`,
    focus: 'MAIN_TOPIC',
    stepLabel: 'Main Topic',
    reporterName,
    question: cleanQ1Question,
    quote: cleanQ1Quote,
    tone: responseTone,
    toneLabel: contextPill,
    isControversy: q1Controversy,
    spotlightTag,
    reactionSummary: sanitizeWireText(reactionSummary),
    impact: effects,
    impactPills: buildInterviewImpactPills(effects),
  };

  // Randomly generate 2 or 3 distinct questions per session (~50/50 split)
  const totalQuestions: 2 | 3 =
    questionCount ?? ((((seed >>> 3) ^ (seed >>> 7)) & 1) === 1 ? 3 : 2);

  // Pick logical, non-repeating follow-up focuses tailored to the main topic
  let q2Focus: Exclude<InterviewExchangeFocus, 'MAIN_TOPIC'>;
  if (triggerTag === 'CROWD SENTIMENT SPOTLIGHT') {
    q2Focus = 'CLUBHOUSE';
  } else if (triggerTag === 'LINEUP ROLE Q&A') {
    q2Focus = (seed >>> 5) % 4 === 0 ? 'CLUBHOUSE' : 'FAN_PRESSURE';
  } else {
    q2Focus = ((seed >>> 5) & 1) === 0 ? 'CLUBHOUSE' : 'FAN_PRESSURE';
  }

  const followUpFocuses: Array<Exclude<InterviewExchangeFocus, 'MAIN_TOPIC'>> = [
    q2Focus,
  ];

  if (totalQuestions === 3) {
    let q3Focus: Exclude<InterviewExchangeFocus, 'MAIN_TOPIC'> = 'LOOKING_AHEAD';
    if (triggerTag !== 'CROWD SENTIMENT SPOTLIGHT' && (seed >>> 9) % 3 === 0) {
      q3Focus = q2Focus === 'CLUBHOUSE' ? 'FAN_PRESSURE' : 'CLUBHOUSE';
    }
    followUpFocuses.push(q3Focus);
  }

  const nextOpponent = team
    ? getNextScheduledOpponentInfo(state, team.id)
    : null;

  const exchanges: InterviewExchange[] = [q1Exchange];
  followUpFocuses.forEach((focus, idx) => {
    const stepSeed = deterministicWireHash(
      `${seed}|step_${idx + 2}|${focus}|${triggerTag}`,
    );
    exchanges.push(
      buildFollowUpExchange({
        id: `ex_${dayIndex}_${playerId}_${idx + 2}`,
        focus,
        seed: stepSeed,
        reporterName,
        triggerTag,
        trait,
        traitLabel,
        moraleBand,
        sentimentBand,
        fanSentiment,
        isPitcher,
        isContending,
        isRebuilding,
        isWinStreak,
        isLossStreak,
        isContractYear,
        isOnTradeBlock,
        wins,
        losses,
        city,
        code,
        ballpark,
        lastName,
        coachLabel,
        prepLabel,
        nextOpponent,
        usedQuestions,
        usedQuotes,
      }),
    );
  });

  const cumulativeEffects = aggregateInterviewExchangeEffects(exchanges);
  const previewDeltas = buildInterviewImpactPills(cumulativeEffects);
  const anyControversy = exchanges.some((ex) => ex.isControversy);
  const overallSpotlight = anyControversy ? 'Press Controversy' : spotlightTag;
  const overallSummary = sanitizeWireText(
    anyControversy && !q1Controversy
      ? exchanges.find((ex) => ex.isControversy)?.reactionSummary ||
          reactionSummary
      : reactionSummary,
  );

  return {
    reporterName,
    questionPrompt: q1Exchange.question,
    playerQuote: q1Exchange.quote,
    personalityTrait: trait,
    personalityTraitLabel: traitLabel,
    responseTone: q1Exchange.tone,
    responseToneLabel,
    contextPill: q1Exchange.toneLabel,
    situationFactors: situationFactors.slice(0, 4),
    exchanges,
    pendingEffects: cumulativeEffects,
    previewDeltas,
    mediaSpotlightTag: overallSpotlight,
    mediaReactionSummary: overallSummary,
  };
}

/**
 * Backward-compatible migrator for any InsiderInterview (legacy unresolved saves
 * containing old A/B/C choice options, or legacy completed interviews). Ensures
 * every interview has an autonomous quote, context pill, and impact summary,
 * and marks already-completed interviews with `effectsApplied = true` so their
 * outcomes are NEVER double-applied.
 */
export function hydrateAutonomousInterviewRecord(
  state: SeasonState,
  interview: InsiderInterview,
): InsiderInterview {
  const team = state.teams[state.userTeamId] ?? null;
  const player =
    team?.roster.find((p) => p.id === interview.playerId) ??
    team?.minorRoster?.find((p) => p.id === interview.playerId) ??
    null;

  // Already completed interview (modern or legacy) -> lock effectsApplied = true
  if (interview.status === 'COMPLETED' || interview.resolved || interview.effectsApplied) {
    interview.status = 'COMPLETED';
    interview.resolved = true;
    interview.effectsApplied = true;

    const firstAns = interview.answers?.[0];
    const firstQ = interview.questions?.[0];
    if (!interview.reporterName) {
      interview.reporterName = firstQ?.reporterName || REPORTER_NAMES[0];
    }
    if (!interview.questionPrompt) {
      interview.questionPrompt =
        firstAns?.questionPrompt ||
        firstQ?.prompt ||
        interview.contextNote;
    }
    if (!interview.playerQuote) {
      interview.playerQuote =
        firstAns?.chosenQuote ||
        `"I'm focused on competing and helping ${team?.city ?? 'this club'} win every night."`;
    }
    const trait =
      interview.personalityTrait && isValidPersonalityTrait(interview.personalityTrait)
        ? interview.personalityTrait
        : player
          ? getPlayerPersonalityTrait(player)
          : deriveFallbackTrait(interview.playerId, interview.playerName);
    interview.personalityTrait = trait;
    interview.personalityTraitLabel = getPersonalityTraitLabel(trait);
    if (!interview.contextPill) {
      interview.contextPill = firstAns?.toneTag
        ? `${interview.personalityTraitLabel} · ${firstAns.toneTag}`
        : `${interview.personalityTraitLabel} · Logged`;
    }
    if (!Array.isArray(interview.appliedDeltas) || interview.appliedDeltas.length === 0) {
      interview.appliedDeltas = [{label: 'Steady · No Change', tone: 'neutral'}];
    }

    // Backward compatibility: hydrate legacy 1-question completed saves into a valid exchanges[] array
    if (!Array.isArray(interview.exchanges) || interview.exchanges.length === 0) {
      const zeroImpact: InsiderInterviewPendingEffects = {
        playerMoraleDelta: 0,
        playerFanSentimentDelta: 0,
        teamMoraleDelta: 0,
        fanApprovalDelta: 0,
        gmPerceptionDelta: 0,
      };
      if (Array.isArray(interview.answers) && interview.answers.length > 0) {
        interview.exchanges = interview.answers.map((ans, idx) => ({
          id: `legacy_ex_${interview.id}_${idx + 1}`,
          focus: idx === 0 ? 'MAIN_TOPIC' : idx === 1 ? 'CLUBHOUSE' : 'LOOKING_AHEAD',
          stepLabel:
            idx === 0
              ? 'Main Topic'
              : idx === 1
                ? 'Clubhouse Follow-Up'
                : 'Looking Ahead',
          reporterName: interview.reporterName || REPORTER_NAMES[0],
          question: sanitizeWireText(ans.questionPrompt || interview.contextNote),
          quote: sanitizeWireText(ans.chosenQuote || interview.playerQuote || ''),
          tone: interview.responseTone || 'TEAM_FIRST',
          toneLabel: ans.toneTag || interview.contextPill || 'Response',
          isControversy:
            idx === 0 && interview.mediaSpotlightTag === 'Press Controversy',
          spotlightTag:
            interview.mediaSpotlightTag || 'Steady Presence',
          reactionSummary: sanitizeWireText(
            ans.reactionHeadline || interview.mediaReactionSummary || '',
          ),
          impact: idx === 0 ? interview.pendingEffects ?? zeroImpact : zeroImpact,
          impactPills:
            idx === 0
              ? interview.appliedDeltas
              : [{label: 'Steady · No Change', tone: 'neutral'}],
        }));
      } else {
        interview.exchanges = [
          {
            id: `legacy_ex_${interview.id}_1`,
            focus: 'MAIN_TOPIC',
            stepLabel: 'Main Topic',
            reporterName: interview.reporterName || REPORTER_NAMES[0],
            question: sanitizeWireText(
              interview.questionPrompt || interview.contextNote,
            ),
            quote: sanitizeWireText(interview.playerQuote || ''),
            tone: interview.responseTone || 'TEAM_FIRST',
            toneLabel: interview.contextPill || 'Response',
            isControversy: interview.mediaSpotlightTag === 'Press Controversy',
            spotlightTag: interview.mediaSpotlightTag || 'Steady Presence',
            reactionSummary: sanitizeWireText(
              interview.mediaReactionSummary || '',
            ),
            impact: interview.pendingEffects ?? zeroImpact,
            impactPills: interview.appliedDeltas,
          },
        ];
      }
    }

    interview.questions = [];
    return interview;
  }

  // Unresolved interview (new or legacy save — always re-evaluate if below
  // INTERVIEW_TOPIC_GATED_VERSION or missing 2-3 exchanges so every pending
  // session provides 2-3 distinct topic-gated questions!)
  const isStaleVersion =
    interview.topicGatedVersion !== INTERVIEW_TOPIC_GATED_VERSION;
  const hasMultiExchanges =
    Array.isArray(interview.exchanges) && interview.exchanges.length >= 2;
  const needsGeneration =
    isStaleVersion ||
    !hasMultiExchanges ||
    !interview.playerQuote ||
    !interview.questionPrompt ||
    !interview.pendingEffects ||
    !interview.contextPill ||
    !Array.isArray(interview.previewDeltas);

  if (needsGeneration) {
    const legacyQ = interview.questions?.[0];
    const parenMatch = interview.contextNote?.match(/\(([^)]+)\)/);
    const derivedStatBlurb =
      parenMatch?.[1] &&
      (interview.triggerTag === 'HOT STREAK INTERVIEW' ||
        interview.triggerTag === 'SLUMP CHECK-IN' ||
        interview.triggerTag === 'CROWD SENTIMENT SPOTLIGHT')
        ? parenMatch[1]
        : buildLiveInterviewStatBlurb(
            player,
            interview.triggerTag,
            interview.position,
            interview.overall,
            interview.fanSentimentBefore,
          );

    const generated = buildAutonomousInterviewContent({
      state,
      player,
      playerId: interview.playerId,
      playerName: interview.playerName,
      team,
      triggerTag: interview.triggerTag,
      dayIndex: interview.dayIndex,
      moraleFallback: interview.moraleBefore,
      fanSentimentFallback: interview.fanSentimentBefore,
      statBlurb: derivedStatBlurb,
      // Re-generate strictly topic-gated question when upgrading stale saves
      existingQuestionPrompt: isStaleVersion ? undefined : legacyQ?.prompt,
      existingReporterName:
        interview.reporterName || legacyQ?.reporterName || undefined,
    });

    interview.reporterName = generated.reporterName;
    interview.questionPrompt = generated.questionPrompt;
    interview.playerQuote = generated.playerQuote;
    interview.personalityTrait = generated.personalityTrait;
    interview.personalityTraitLabel = generated.personalityTraitLabel;
    interview.responseTone = generated.responseTone;
    interview.responseToneLabel = generated.responseToneLabel;
    interview.contextPill = generated.contextPill;
    interview.situationFactors = generated.situationFactors;
    interview.exchanges = generated.exchanges;
    interview.pendingEffects = generated.pendingEffects;
    interview.previewDeltas = generated.previewDeltas;
    interview.mediaSpotlightTag = generated.mediaSpotlightTag;
    interview.mediaReactionSummary = generated.mediaReactionSummary;
    interview.topicGatedVersion = INTERVIEW_TOPIC_GATED_VERSION;

    // Keep matching League Wire headline & analyst take in sync with re-evaluated exchanges
    const wireIt = state.leagueWire?.items.find(
      (it) => it.interviewId === interview.id,
    );
    if (wireIt) {
      wireIt.headline = sanitizeWireText(
        `INSIDER INTERVIEW (${generated.exchanges.length} Q&A): ${interview.playerName} (${interview.position}) — ${generated.contextPill}`,
      );
      wireIt.analystTake = generated.mediaReactionSummary;
    }
  }

  interview.resolved = false;
  interview.effectsApplied = false;
  // Strip any legacy A/B/C choice options so old choice buttons can never appear
  interview.questions = [];
  return interview;
}

export function generateInsiderInterview(
  state: SeasonState,
): InsiderInterview | null {
  if (state.phase !== 'REGULAR') return null;
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;

  // Only 1 pending interview at a time
  if (lw.interviews.some((i) => i.status === 'PENDING' && !i.effectsApplied)) {
    return null;
  }

  const team = state.teams[state.userTeamId];
  if (!team || team.roster.length === 0) return null;

  const recentInterviewedIds = new Set(
    lw.interviews.slice(0, 3).map((i) => i.playerId),
  );
  const healthyPlb = team.roster.filter(
    (p) => !isPlayerInjured(p) && !recentInterviewedIds.has(p.id),
  );
  const pool = healthyPlb.length > 0 ? healthyPlb : team.roster;

  // Pick player with strongest narrative trigger
  let chosen: Player | null = null;
  let triggerTag: InsiderInterviewTriggerTag = 'LINEUP ROLE Q&A';
  let statBlurb = `${team.wins}-${team.losses} club campaign`;
  let contextNote = `Beat reporters caught up with ${team.code} talent after the game.`;

  // 1. Player on Trade Block (only while Trade Window is open through Day 100)
  const blockPlayer = isTradeWindowOpen(state)
    ? pool.find((p) => p.onTradeBlock)
    : undefined;
  if (blockPlayer) {
    chosen = blockPlayer;
    triggerTag = 'TRADE RUMOR BUZZ';
    statBlurb = `${blockPlayer.position} · ${blockPlayer.overall} OVR`;
    contextNote = `${blockPlayer.name} is on your Trade Block — beat writers pressed for reaction ahead of the Day ${TRADE_DEADLINE_DAY} Trade Deadline.`;
  }

  // 2. Hot streak hitter or pitcher
  if (!chosen) {
    const hotHitter = pool
      .filter((p) => !isPitcherPlayer(p) && p.batting.ab >= 24)
      .map((p) => ({
        p,
        hs: computeHitterStats(p.batting, {
          defenseRating: p.defense,
          position: p.position,
        }),
      }))
      .filter((x) => x.hs.ops >= 0.84)
      .sort((a, b) => b.hs.ops - a.hs.ops)[0];

    const hotPitcher = pool
      .filter((p) => isPitcherPlayer(p) && p.pitching.outs >= 24)
      .map((p) => ({
        p,
        ps: computePitcherStats(p.pitching, {role: p.role}),
      }))
      .filter((x) => x.ps.era <= 3.1)
      .sort((a, b) => a.ps.era - b.ps.era)[0];

    if (hotHitter && (!hotPitcher || Math.random() < 0.6)) {
      chosen = hotHitter.p;
      triggerTag = 'HOT STREAK INTERVIEW';
      statBlurb = `${hotHitter.hs.avg.toFixed(3).replace(/^0/, '')} AVG, ${hotHitter.hs.hr} HR, ${hotHitter.hs.ops.toFixed(3).replace(/^0/, '')} OPS`;
      contextNote = `${chosen.name} is tearing the cover off the ball (${statBlurb}).`;
    } else if (hotPitcher) {
      chosen = hotPitcher.p;
      triggerTag = 'HOT STREAK INTERVIEW';
      statBlurb = `${hotPitcher.ps.era.toFixed(2)} ERA, ${hotPitcher.ps.so} SO`;
      contextNote = `${chosen.name} has been electric on the mound (${statBlurb}).`;
    }
  }

  // 3. Cold slump check-in (hitter or pitcher)
  if (!chosen) {
    const coldHitter = pool
      .filter(
        (p) => !isPitcherPlayer(p) && p.lineupSlot !== null && p.batting.ab >= 28,
      )
      .map((p) => ({
        p,
        hs: computeHitterStats(p.batting, {
          defenseRating: p.defense,
          position: p.position,
        }),
      }))
      .filter((x) => x.hs.ops < 0.65)
      .sort((a, b) => a.hs.ops - b.hs.ops)[0];

    const coldPitcher = pool
      .filter((p) => isPitcherPlayer(p) && p.pitching.outs >= 24)
      .map((p) => ({
        p,
        ps: computePitcherStats(p.pitching, {role: p.role}),
      }))
      .filter((x) => x.ps.era >= 5.15)
      .sort((a, b) => b.ps.era - a.ps.era)[0];

    if (coldHitter && (!coldPitcher || Math.random() < 0.65)) {
      chosen = coldHitter.p;
      triggerTag = 'SLUMP CHECK-IN';
      statBlurb = `${coldHitter.hs.avg.toFixed(3).replace(/^0/, '')} AVG, ${coldHitter.hs.ops.toFixed(3).replace(/^0/, '')} OPS`;
      contextNote = `Beat reporters caught up with ${chosen.name} regarding his cold spell (${statBlurb}).`;
    } else if (coldPitcher) {
      chosen = coldPitcher.p;
      triggerTag = 'SLUMP CHECK-IN';
      statBlurb = `${coldPitcher.ps.era.toFixed(2)} ERA, ${coldPitcher.ps.so} SO`;
      contextNote = `Beat reporters caught up with ${chosen.name} regarding his rough stretch on the mound (${statBlurb}).`;
    }
  }

  // 4. Crowd Sentiment Spotlight (Beloved >= 75% or Hot Seat < 35%)
  if (!chosen) {
    const sentimentStandout = pool.find(
      (p) => getSafeFanSentiment(p) >= 75 || getSafeFanSentiment(p) < 35,
    );
    if (sentimentStandout) {
      chosen = sentimentStandout;
      const fs = getSafeFanSentiment(chosen);
      triggerTag = 'CROWD SENTIMENT SPOTLIGHT';
      statBlurb = `${fs}% Fan Sentiment (${getFanSentimentTier(fs).shortLabel})`;
      contextNote =
        fs >= 75
          ? `Hometown fans are buzzing around Fan Favorite ${chosen.name} (${fs}% Fan Sentiment).`
          : `Crowd tension around ${chosen.name} (${fs}% Fan Sentiment) drew beat reporters to his locker.`;
    }
  }

  // 5. Contract Year Check-In (expiring deal <= 1 yr left)
  if (!chosen) {
    const contractYearVet = pool.find(
      (p) =>
        (p.contract?.yearsRemaining ?? 2) <= 1 &&
        (p.lineupSlot !== null || p.role === 'SP' || p.role === 'CL'),
    );
    if (contractYearVet) {
      chosen = contractYearVet;
      triggerTag = 'CONTRACT YEAR CHECK-IN';
      statBlurb = `${chosen.position} · ${chosen.overall} OVR · Final Contract Year`;
      contextNote = `Beat writers caught up with ${chosen.name} on his expiring contract (${formatSalaryM(chosen.contract?.salary ?? 1)}) and future with ${team.city}.`;
    }
  }

  // 6. Fallback: Lineup Role / Clubhouse Q&A with a key starter or closer
  if (!chosen) {
    const starters = pool.filter(
      (p) => p.lineupSlot !== null || p.role === 'SP' || p.role === 'CL',
    );
    chosen = pickRandom(starters.length > 0 ? starters : pool);
    triggerTag = 'LINEUP ROLE Q&A';
    statBlurb = `${chosen.position} · ${chosen.overall} OVR · ${formatSalaryM(chosen.contract?.salary ?? 1)}`;
    const teamGames = team.wins + team.losses;
    const teamWinPct = teamGames > 0 ? team.wins / teamGames : 0.5;
    if (team.streakType === 'W' && team.streakCount >= 3) {
      contextNote = `${team.city} is rolling on a W${team.streakCount} streak — beat writers caught up with ${chosen.name} in a buzzing clubhouse.`;
    } else if (team.streakType === 'L' && team.streakCount >= 3) {
      contextNote = `${team.city} is battling an L${team.streakCount} skid — beat writers pressed ${chosen.name} on how the clubhouse responds.`;
    } else if (teamGames >= 10 && teamWinPct >= 0.54) {
      contextNote = `With ${team.city} (${team.wins}-${team.losses}) in the playoff hunt, beat writers caught up with ${chosen.name}.`;
    } else if (teamGames >= 10 && teamWinPct <= 0.435) {
      contextNote = `Amid a rebuilding ${team.wins}-${team.losses} stretch, beat writers caught up with ${chosen.name} on clubhouse focus.`;
    } else {
      contextNote = `Clubhouse beat writers caught up with ${chosen.name} on his role and team momentum.`;
    }
  }

  const dateStr = getActiveDateStr(state);
  const moraleBefore = getSafePlayerMorale(chosen);
  const fanSentimentBefore = getSafeFanSentiment(chosen);

  const sessionQuestionCount: 2 | 3 = Math.random() < 0.5 ? 2 : 3;

  const autonomous = buildAutonomousInterviewContent({
    state,
    player: chosen,
    playerId: chosen.id,
    playerName: chosen.name,
    team,
    triggerTag,
    dayIndex: state.currentDayIndex,
    moraleFallback: moraleBefore,
    fanSentimentFallback: fanSentimentBefore,
    statBlurb,
    questionCount: sessionQuestionCount,
  });

  const interview: InsiderInterview = {
    id: `int_${state.year}_${state.currentDayIndex}_${chosen.id}_${Date.now()}`,
    dayIndex: state.currentDayIndex,
    dateStr,
    status: 'PENDING',
    resolved: false,
    effectsApplied: false,
    playerId: chosen.id,
    playerName: chosen.name,
    position: chosen.position,
    age: chosen.age,
    overall: chosen.overall,
    ethnicity: chosen.ethnicity,
    jerseyNumber: chosen.jerseyNumber,
    portraitSeed: chosen.portraitSeed,
    moraleBefore,
    fanSentimentBefore,
    triggerTag,
    contextNote,
    reporterName: autonomous.reporterName,
    questionPrompt: autonomous.questionPrompt,
    playerQuote: autonomous.playerQuote,
    personalityTrait: autonomous.personalityTrait,
    personalityTraitLabel: autonomous.personalityTraitLabel,
    responseTone: autonomous.responseTone,
    responseToneLabel: autonomous.responseToneLabel,
    contextPill: autonomous.contextPill,
    situationFactors: autonomous.situationFactors,
    exchanges: autonomous.exchanges,
    pendingEffects: autonomous.pendingEffects,
    previewDeltas: autonomous.previewDeltas,
    questions: [],
    answers: [],
    appliedDeltas: [],
    mediaSpotlightTag: autonomous.mediaSpotlightTag,
    mediaReactionSummary: autonomous.mediaReactionSummary,
    topicGatedVersion: INTERVIEW_TOPIC_GATED_VERSION,
    read: false,
  };

  lw.interviews = [interview, ...lw.interviews].slice(0, MAX_INTERVIEWS);
  lw.activeInterviewId = interview.id;

  pushWireItem(state, {
    id: `wire_int_${interview.id}`,
    kind: 'INTERVIEW',
    dayIndex: state.currentDayIndex,
    dateStr,
    headline: `INSIDER INTERVIEW (${autonomous.exchanges.length} Q&A): ${chosen.name} (${chosen.position}) — ${autonomous.contextPill}`,
    subheadline: contextNote,
    analystTake: autonomous.mediaReactionSummary,
    read: false,
    interviewId: interview.id,
  });

  state.lastSimSummary = `INSIDER INTERVIEW (${autonomous.exchanges.length} Q&A): ${chosen.name} spoke with beat reporters (${autonomous.contextPill}).`;
  return interview;
}

/**
 * Atomically marks an Insider Interview acknowledged/resolved and applies its
 * autonomous outcome STRICTLY ONCE (idempotent across repeated calls, Inbox
 * toggles, or save reloads).
 */
export function acknowledgeInsiderInterview(
  state: SeasonState,
  interviewId: string,
): InsiderInterview | null {
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  const interview = lw.interviews.find((i) => i.id === interviewId);
  if (!interview) return null;

  // Strict single-application guard: never double-apply outcomes!
  if (interview.effectsApplied || interview.status === 'COMPLETED' || interview.resolved) {
    interview.status = 'COMPLETED';
    interview.resolved = true;
    interview.effectsApplied = true;
    interview.read = true;
    if (lw.activeInterviewId === interview.id) {
      lw.activeInterviewId = null;
    }
    const wireIt = lw.items.find((it) => it.interviewId === interview.id);
    if (wireIt) wireIt.read = true;
    return interview;
  }

  // Ensure autonomous quote & effects exist (covers any legacy unresolved save)
  hydrateAutonomousInterviewRecord(state, interview);

  const team = state.teams[state.userTeamId];
  const player =
    team?.roster.find((p) => p.id === interview.playerId) ??
    team?.minorRoster?.find((p) => p.id === interview.playerId) ??
    null;

  const eff: InsiderInterviewPendingEffects = interview.pendingEffects ?? {
    playerMoraleDelta: 0,
    playerFanSentimentDelta: 0,
    teamMoraleDelta: 0,
    fanApprovalDelta: 0,
    gmPerceptionDelta: 0,
  };

  let actualMorale = 0;
  let actualSentiment = 0;
  if (player) {
    const beforeM = getSafePlayerMorale(player);
    const nextM = clampNum(beforeM + eff.playerMoraleDelta, 0, 100);
    player.morale = nextM;
    interview.moraleAfter = nextM;
    actualMorale = nextM - beforeM;

    actualSentiment = applyPlayerFanSentimentDelta(
      player,
      eff.playerFanSentimentDelta,
    );
    interview.fanSentimentAfter = getSafeFanSentiment(player);
  } else {
    interview.moraleAfter = clampNum(
      interview.moraleBefore + eff.playerMoraleDelta,
      0,
      100,
    );
    interview.fanSentimentAfter = clampNum(
      interview.fanSentimentBefore + eff.playerFanSentimentDelta,
      0,
      100,
    );
    actualMorale = interview.moraleAfter - interview.moraleBefore;
    actualSentiment = interview.fanSentimentAfter - interview.fanSentimentBefore;
  }

  const pulseBeforeMorale = state.pulse?.teamMorale ?? 60;
  const pulseBeforeFan = state.pulse?.fanApproval ?? 50;
  const spotlightTag = interview.mediaSpotlightTag || 'Trending Positive';
  const reactionSummary =
    interview.mediaReactionSummary ||
    `Insider interview with ${interview.playerName} hit the PLB Wire.`;

  applyPulseDelta(state, {
    fan: eff.fanApprovalDelta,
    morale: eff.teamMoraleDelta,
    owner: 0,
    category: 'WIRE',
    summary: `Insider Interview (${interview.playerName} · ${interview.contextPill ?? spotlightTag}): ${reactionSummary}`,
    dateStr: interview.dateStr,
  });

  const actualTeamMorale =
    (state.pulse?.teamMorale ?? pulseBeforeMorale) - pulseBeforeMorale;
  const actualFanApproval =
    (state.pulse?.fanApproval ?? pulseBeforeFan) - pulseBeforeFan;

  let actualGm = 0;
  if (eff.gmPerceptionDelta !== 0 && state.gmProfile) {
    const gmRes = applyGMPerceptionDelta(state, {
      rawDelta: eff.gmPerceptionDelta,
      category: 'MEDIA',
      badgeLabel: 'MEDIA',
      reason: `Media interview spotlight with ${interview.playerName} (${interview.contextPill ?? spotlightTag})`,
      dateStr: interview.dateStr,
    });
    actualGm = gmRes.actualDelta;
  }

  const actualEffects: InsiderInterviewPendingEffects = {
    playerMoraleDelta: actualMorale,
    playerFanSentimentDelta: actualSentiment,
    teamMoraleDelta: actualTeamMorale,
    fanApprovalDelta: actualFanApproval,
    gmPerceptionDelta: actualGm,
  };
  const appliedDeltas = buildInterviewImpactPills(actualEffects);

  const answerRecords: InsiderInterviewAnswerRecord[] =
    Array.isArray(interview.exchanges) && interview.exchanges.length > 0
      ? interview.exchanges.map((ex) => ({
          questionPrompt: ex.question,
          toneTag: ex.toneLabel,
          chosenQuote: ex.quote,
          reactionHeadline: ex.reactionSummary || reactionSummary,
        }))
      : [
          {
            questionPrompt: interview.questionPrompt || interview.contextNote,
            toneTag:
              interview.contextPill || interview.responseToneLabel || 'Response',
            chosenQuote: interview.playerQuote || '',
            reactionHeadline: reactionSummary,
          },
        ];

  interview.status = 'COMPLETED';
  interview.resolved = true;
  interview.effectsApplied = true;
  interview.read = true;
  interview.answers = answerRecords;
  interview.appliedDeltas = appliedDeltas;
  interview.mediaSpotlightTag = spotlightTag;
  interview.mediaReactionSummary = reactionSummary;

  if (lw.activeInterviewId === interview.id) {
    lw.activeInterviewId = null;
  }

  const wireIt = lw.items.find((it) => it.interviewId === interview.id);
  if (wireIt) {
    wireIt.read = true;
    wireIt.analystTake = `${interview.contextPill ?? spotlightTag}: ${reactionSummary}`;
  }

  state.lastSimSummary = `Media Reaction (${interview.contextPill ?? spotlightTag}): ${reactionSummary}`;
  return interview;
}

/**
 * Backward-compatible alias for callers expecting `completeInsiderInterview`.
 * Ignores any legacy user choice keys and resolves the autonomous response strictly once.
 */
export function completeInsiderInterview(
  state: SeasonState,
  interviewId: string,
  _chosenKeys?: Array<'A' | 'B' | 'C'>,
): InsiderInterview | null {
  return acknowledgeInsiderInterview(state, interviewId);
}

export function dismissActiveInterview(state: SeasonState): void {
  if (state.leagueWire) {
    state.leagueWire.activeInterviewId = null;
  }
}

// ============================================================================
// 7. DAILY LEAGUE WIRE ORCHESTRATOR (CALLED IN simulateActiveDay)
// ============================================================================

export interface DailyLeagueWireResult {
  urgentOfferId: string | null;
  urgentInterviewId: string | null;
  publishedPowerRankings: boolean;
  publishedBlockbuster: boolean;
}

function publishDailyRivalryStorylines(
  state: SeasonState,
  dayIndexOverride?: number,
): void {
  if (!ENABLE_RIVALRY_STORYLINES) return;
  try {
    let evalDayIndex: number;
    if (
      typeof dayIndexOverride === 'number' &&
      Number.isFinite(dayIndexOverride)
    ) {
      evalDayIndex = dayIndexOverride;
    } else {
      const cur = state.currentDayIndex;
      const curHasPlayed = Boolean(
        state.calendarDays?.[cur]?.gameIds?.some(
          (gid) => state.games?.[gid]?.played,
        ),
      );
      if (curHasPlayed || cur <= 0) {
        evalDayIndex = cur;
      } else {
        const prevHasPlayed = Boolean(
          state.calendarDays?.[cur - 1]?.gameIds?.some(
            (gid) => state.games?.[gid]?.played,
          ),
        );
        evalDayIndex = prevHasPlayed ? cur - 1 : cur;
      }
    }

    const candidates = evaluateRivalryStorylines(state, evalDayIndex);
    for (const cand of candidates) {
      const primaryTeam = state.teams[cand.primaryTeamId];
      if (!primaryTeam) continue;
      publishGameMomentToWire(state, {
        category: cand.category,
        badgeLabel: cand.badgeLabel,
        team: primaryTeam,
        secondaryTeamId: cand.secondaryTeamId,
        opponentCode: cand.opponentCode,
        gameId: cand.gameId,
        seriesId: cand.seriesId,
        playerId: cand.playerId,
        playerName: cand.playerName,
        dayIndex: cand.dayIndex,
        seasonYear: cand.seasonYear,
        dateStr: cand.dateStr,
        headline: sanitizeWireText(cand.headline),
        subheadline: sanitizeWireText(cand.subheadline),
        analystTake: sanitizeWireText(cand.analystTake),
        rivalryHeat: cand.heat,
        rivalryPairKey: cand.pairKey,
        rivalryInvolvesUser: cand.involvesUser,
        involvedTeamIds: [cand.teamAId, cand.teamBId],
      });
    }
  } catch {
    // Narrative rivalry headlines must never disrupt simulation flow
  }
}

export function publishMilestoneWatchToWire(
  state: SeasonState,
  dayIndex: number,
): number {
  if (!ENABLE_CAREER_MILESTONE_STORIES) return 0;
  if (!state || state.phase !== 'REGULAR') return 0;
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;
  const candidates = evaluateDailyMilestoneWatchCandidates(state, dayIndex);
  let published = 0;
  for (const c of candidates) {
    const team = state.teams[c.teamId];
    if (!team) continue;
    if (!lw.announcedMilestoneKeys!.includes(c.dedupKey)) {
      lw.announcedMilestoneKeys!.push(c.dedupKey);
    }
    publishGameMomentToWire(state, {
      category: 'MILESTONE_WATCH',
      badgeLabel: MILESTONE_WATCH_BADGE_LABEL,
      team,
      playerId: c.playerId,
      playerName: c.playerName,
      dayIndex: c.dayIndex,
      seasonYear: c.seasonYear,
      dateStr: c.dateStr,
      headline: sanitizeWireText(c.headline),
      subheadline: sanitizeWireText(c.subheadline),
      analystTake: sanitizeWireText(c.analystTake),
      involvedTeamIds: [c.teamId],
      isHighSignal: c.isIntrinsicHighSignal,
    });
    published += 1;
  }
  return published;
}

export function processDailyLeagueWireEvents(
  state: SeasonState,
  options: {
    userPlayedGameToday: boolean;
    canTriggerUrgentModal: boolean;
    dayIndex?: number;
  },
): DailyLeagueWireResult {
  const out: DailyLeagueWireResult = {
    urgentOfferId: null,
    urgentInterviewId: null,
    publishedPowerRankings: false,
    publishedBlockbuster: false,
  };

  if (state.phase === 'POSTSEASON') {
    hydrateSeasonLeagueWire(state);
    publishDailyRivalryStorylines(state, options.dayIndex);
    return out;
  }

  if (state.phase !== 'REGULAR') return out;
  hydrateSeasonLeagueWire(state);
  const lw = state.leagueWire!;

  // 1. Expire stale pending trade offers & announce Day 100 Trade Deadline Passing immediately on Day 101+
  expireStaleIncomingTradeOffers(state);
  handleTradeDeadlinePassedIfNeeded(state);

  // 1b. Publish narrative rivalry storylines after standout-game evaluation (rate-limited, never touches lastGameMomentCategory)
  publishDailyRivalryStorylines(state, options.dayIndex);

  // 1c. Publish approaching career milestone & streak watch storylines (regular season only, never touches lastGameMomentCategory)
  try {
    const watchDayIndex =
      typeof options.dayIndex === 'number' && Number.isFinite(options.dayIndex)
        ? options.dayIndex
        : Math.max(0, state.currentDayIndex - 1);
    publishMilestoneWatchToWire(state, watchDayIndex);
  } catch {
    // Narrative milestone watch headlines must never disrupt simulation flow
  }

  if (!options.userPlayedGameToday) {
    return out;
  }

  lw.gamesSincePowerRankings += 1;
  lw.gamesSinceTradeOffer += 1;
  lw.gamesSinceInterview += 1;
  lw.gamesSinceBlockbuster += 1;

  // 2. Weekly Power Rankings — strictly every 7 simulated user games
  if (lw.gamesSincePowerRankings >= 7) {
    lw.gamesSincePowerRankings = 0;
    const pr = computeAndPublishWeeklyPowerRankings(state);
    if (pr) out.publishedPowerRankings = true;
  }

  // 3. Around-the-league Blockbuster AI-to-AI Pro Trade (strictly blocked after Day 100!)
  const tradeWindowOpen = isTradeWindowOpen(state);
  const nearDeadline =
    tradeWindowOpen &&
    state.currentDayIndex >= DEADLINE_URGENCY_START_DAY_INDEX &&
    state.currentDayIndex <= TRADE_DEADLINE_DAY_INDEX;
  const effectiveBlockbusterGap = nearDeadline
    ? Math.min(lw.nextBlockbusterGap, 5)
    : lw.nextBlockbusterGap;
  if (
    tradeWindowOpen &&
    state.currentDayIndex >= 14 &&
    lw.gamesSinceBlockbuster >= effectiveBlockbusterGap
  ) {
    lw.gamesSinceBlockbuster = 0;
    lw.nextBlockbusterGap = nearDeadline
      ? randBetween(4, 7)
      : randBetween(11, 16);
    const bb = generateAiBlockbusterTrade(state);
    if (bb) out.publishedBlockbuster = true;
  }

  // 4. Urgent Interactive Arrivals (strictly one modal at a time; never collide with Dilemma/Draft/All-Star)
  if (!options.canTriggerUrgentModal) {
    return out;
  }

  const curDay = state.calendarDays[state.currentDayIndex];
  if (
    curDay?.isDraftDay ||
    curDay?.isAllStarDay ||
    curDay?.isProspectReleaseDay
  ) {
    return out;
  }

  const userTeam = state.teams[state.userTeamId];
  const userGamesPlayed = (userTeam?.wins ?? 0) + (userTeam?.losses ?? 0);

  // 4a. Incoming Rival Trade Offer (Days 1..100 ONLY; heightened urgency during Days 93..100)
  const effectiveOfferGap = nearDeadline
    ? Math.min(lw.nextTradeOfferGap, 6)
    : lw.nextTradeOfferGap;
  if (
    tradeWindowOpen &&
    userGamesPlayed >= 10 &&
    lw.gamesSinceTradeOffer >= effectiveOfferGap
  ) {
    const offer = generateIncomingTradeOffer(state);
    if (offer) {
      lw.gamesSinceTradeOffer = 0;
      lw.nextTradeOfferGap = nearDeadline
        ? randBetween(4, 7)
        : randBetween(12, 18);
      out.urgentOfferId = offer.id;
      return out; // Pause on Trade Offer; do not stack Interview on the same day
    }
  }

  // 4b. Insider Player Interview (every ~14-20 games)
  if (userGamesPlayed >= 12 && lw.gamesSinceInterview >= lw.nextInterviewGap) {
    const interview = generateInsiderInterview(state);
    if (interview) {
      lw.gamesSinceInterview = 0;
      lw.nextInterviewGap = randBetween(14, 20);
      out.urgentInterviewId = interview.id;
      return out;
    }
  }

  return out;
}
