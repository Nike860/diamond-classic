import type {
  ClubArchetype,
  DivisionName,
  FacilityKey,
  LeagueId,
  MarketTier,
  PlayerEthnicityKey,
} from './constants';

export type Position =
  | 'C'
  | '1B'
  | '2B'
  | '3B'
  | 'SS'
  | 'LF'
  | 'CF'
  | 'RF'
  | 'DH'
  | 'SP'
  | 'RP'
  | 'CL';

export type FieldPosition =
  | 'C'
  | '1B'
  | '2B'
  | '3B'
  | 'SS'
  | 'LF'
  | 'CF'
  | 'RF'
  | 'DH';

export type DefensiveFitStatus =
  | 'natural'
  | 'secondary'
  | 'out_of_position'
  | 'severe';

export type DefensiveAssignments = Record<FieldPosition, string>;

export interface DefensiveFitEvaluation {
  assignedPosition: FieldPosition | 'P';
  naturalPosition: Position;
  baseDefense: number;
  effectiveDefense: number;
  penaltyPct: number; // 0..68
  errorRatePenalty: number; // additive error probability per ball-in-play-out
  status: DefensiveFitStatus;
  label: string;
}

export type PlayerRole = 'STARTER' | 'BENCH' | 'SP' | 'RP' | 'CL';
export type PlayerEthnicity = PlayerEthnicityKey;
export type PlayerPersonalityTrait =
  | 'TEAM_LEADER'
  | 'VOLATILE'
  | 'MEDIA_DARLING'
  | 'SHY_RESERVED'
  | 'COMPETITIVE'
  | 'MERCENARY';
export type MinorLevel = 'MILB';
export type PlayerLevel = 'PLB' | MinorLevel | 'FA' | 'DRAFT';
export type ScoutingGrade = 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+' | 'C';
export type ProspectScoutingStatus =
  | 'unscouted'
  | 'scouting'
  | 'scouted'
  | 'interviewed';

export interface DraftInfo {
  year: number;
  round: number;
  overallPick: number;
  draftedBy: string; // team code
  draftedTeamId: string;
}

export interface MinorStats {
  batting: BattingStats;
  pitching: PitchingStats;
}

export interface BattingStats {
  g: number;
  pa: number;
  ab: number;
  r: number;
  h: number;
  singles?: number;
  doubles: number;
  triples: number;
  hr: number;
  tb?: number;
  rbi: number;
  bb: number;
  hbp?: number;
  so: number;
  sf?: number;
  sh?: number;
  sb: number;
  cs?: number;
  errors?: number;
}

export interface PitchingStats {
  g: number;
  gs: number;
  w: number;
  l: number;
  sv: number;
  bs?: number; // blown saves (save opportunity surrendered in 7th+ inning)
  outs: number; // outs pitched; 3 outs = 1.0 IP
  h: number;
  r: number;
  er: number;
  bb: number;
  so: number;
  hr: number;
  abAllowed?: number; // opponent at-bats faced (excludes BB and SF)
  pitchesThrown: number;
  qualityStarts?: number; // starts with >= 6.0 IP (18 outs) and <= 3 ER
  cg?: number; // complete games pitched
  sho?: number; // complete-game shutouts pitched
  errors?: number; // pitcher fielding errors committed
}

export interface PlayerContract {
  salary: number; // active current-season annual salary in M CR (e.g. 12.4)
  yearsRemaining: number; // total remaining contracted seasons (active + appended extension years)
  signedSeason: number;
  salarySchedule?: number[]; // per-season guaranteed annual salaries in M CR: [year0, year1, year2, ...]
  negotiationCooldownUntilDay?: number;
  lastExtendedDay?: number;
}

export type StaffRole =
  | 'MANAGER'
  | 'HITTING_COACH'
  | 'PITCHING_COACH'
  | 'MEDICAL_TRAINER'
  | 'HEAD_SCOUT';

export interface StaffMember {
  id: string;
  role: StaffRole;
  name: string;
  age: number; // 35..68
  grade: number; // 0..100 integer
  /** @deprecated Staff use Training Points (TP) instead of CR salaries. Always hydrated to 0. */
  salary?: number;
  /** @deprecated Staff no longer use contracts. Always hydrated to 0. */
  yearsRemaining?: number;
  /** @deprecated Staff no longer use contracts. */
  signedSeason?: number;
  ethnicity?: PlayerEthnicity;
  portraitSeed?: number;
  specialty?: string;
  investmentsCount?: number; // number of TP upgrades completed (level = Math.min(5, 1 + investmentsCount))
  /** @deprecated Staff no longer use contract demand bonuses. Always hydrated to 0. */
  demandBonus?: number;
  /** @deprecated Staff no longer expire. Always hydrated to false. */
  contractExpired?: boolean;
  vacant?: boolean; // true when role is unfilled and awaiting a hire from the Staff Market
  fanSentiment?: number; // 0..100 crowd sentiment (decoupled from grade, morale)
  morale?: number; // 0..100 staff loyalty / morale
  fanPulse?: string; // dynamic, data-driven 1-line crowd summary
}

export interface StaffContractDemand {
  askedSalary: number; // annual M CR
  askedYears: number; // 1..5
  baseGradeSalary: number; // baseline annual M CR from grade alone
  upgradePremiumM: number; // extra annual M CR demand from Invest/Upgrade training
  ageFactorNote: string;
  perfFactorNote: string;
  upgradeNote: string;
  marketDemand: MarketDemandLevel;
}

export interface TeamStaff {
  manager: StaffMember;
  hittingCoach: StaffMember;
  pitchingCoach: StaffMember;
  medicalTrainer: StaffMember;
  headScout: StaffMember;
}

export interface PlayerInjury {
  type: string;
  daysRemaining: number;
  totalDays: number;
  injuredOnDate: string;
}

export interface CareerStats {
  // Batting cumulative PLB totals
  G: number;
  PA: number;
  AB: number;
  R: number;
  H: number;
  '1B'?: number;
  '2B': number;
  '3B': number;
  HR: number;
  TB?: number;
  RBI: number;
  BB: number;
  SO: number;
  SF?: number;
  SB: number;
  CS?: number;
  E?: number;
  // Pitching cumulative PLB totals
  pitcherG: number;
  pitcherGS: number;
  W: number;
  L: number;
  SV: number;
  BS?: number;
  QS?: number;
  CG?: number;
  SHO?: number;
  outsPitched: number;
  pitcherR?: number;
  ER: number;
  pitcherH: number;
  pitcherBB: number;
  pitcherSO: number;
  pitcherHR: number;
  pitcherAB?: number;
  pitcherE?: number;
}

export interface PlayoffBattingStats {
  g: number;
  pa: number;
  ab: number;
  r: number;
  h: number;
  doubles: number;
  triples: number;
  hr: number;
  tb?: number;
  rbi: number;
  bb: number;
  so: number;
  sb: number;
  hbp: number;
  sf: number;
  errors?: number;
}

export interface PlayoffPitchingStats {
  g: number;
  gs: number;
  outs: number; // outs pitched; 3 outs = 1.0 IP
  w: number;
  l: number;
  sv: number;
  er: number;
  h: number;
  bb: number;
  so: number;
  hr: number;
}

export interface CareerPlayoffStats {
  batting: PlayoffBattingStats;
  pitching: PlayoffPitchingStats;
}

export interface PlayerStatTitleRecord {
  year: number;
  key: SeasonStatTitleKey;
  label: string;
}

export type PeriodicAwardKind =
  | 'HITTER_OF_THE_WEEK'
  | 'PITCHER_OF_THE_WEEK'
  | 'HITTER_OF_THE_MONTH'
  | 'PITCHER_OF_THE_MONTH';

export interface PlayerPeriodicAwardRecord {
  kind: PeriodicAwardKind;
  league: LeagueId;
  year: number;
  periodKey: string; // e.g. "2026-W4" or "2026-05"
  periodLabel: string; // e.g. "Wk 4 2026" or "May 2026"
  statLine: string;
}

export interface PlayerAwards {
  mvps: number;
  cyYoungs: number;
  allStars: number;
  titles: number;
  championships: number;
  mvpYears?: number[];
  eastMvpYears?: number[];
  westMvpYears?: number[];
  panelHitterMvpYears?: number[];
  panelPitcherMvpYears?: number[];
  pitcherOfYearYears?: number[];
  eastPitcherYears?: number[];
  westPitcherYears?: number[];
  allStarYears?: number[];
  allStarMvpYears?: number[];
  championshipYears?: number[];
  postseasonMvpYears?: number[];
  statTitleRecords?: PlayerStatTitleRecord[];
  periodicAwards?: PlayerPeriodicAwardRecord[];
}

export interface Player {
  id: string;
  teamId: string; // 'FA' when Free Agent, 'DRAFT' when undrafted prospect
  name: string;
  position: Position;
  role: PlayerRole;
  age: number;
  ethnicity: PlayerEthnicity;
  jerseyNumber: number;
  portraitSeed: number;
  bats: 'R' | 'L' | 'S';
  throws: 'R' | 'L';
  contact: number; // 20-99
  power: number; // 20-99
  speed: number; // 20-99
  defense: number; // 20-99 (fielding range, hands, arm & positioning)
  velocity: number; // 20-99 (maps to 86-101 MPH for pitchers)
  control: number; // 20-99 (pitcher command & strike-zone accuracy)
  movement?: number; // 20-99 (pitcher pitch break, sink & HR suppression; pitchers only)
  stamina: number; // 20-99
  overall: number; // 20-99
  potential: number; // 55-99
  level: PlayerLevel;
  lineupSlot: number | null; // 1..9 for active batting lineup
  rotationSlot: number | null; // 1..5 for starting pitchers
  bullpenSlot?: number | null; // 1..N explicit bullpen order for relievers/closer
  restDays: number; // 0..5 (4+ = rested)
  bullpenStamina?: number; // 0..100 persistent multi-day carryover relief stamina (synced with stamina for RP/CL)
  consecutiveDaysPitched?: number; // consecutive calendar days pitched in relief
  lastPitchedDay?: number; // dayIndex of most recent relief/pitching outing (-99 if none)
  lastOutingPitches?: number; // pitches thrown in most recent outing
  recentPitches3d?: number; // rolling 3-day total pitches thrown
  recentPitchLog?: Array<{dayIndex: number; pitches: number}>; // rolling recent outing log
  morale?: number; // 0..100 individual player morale (decoupled from fanSentiment)
  fanSentiment?: number; // 0..100 individual fan popularity (decoupled from morale)
  personalityTrait?: PlayerPersonalityTrait; // personal clubhouse/media trait shaping autonomous interviews
  isHomegrown?: boolean; // homegrown prospect or long-time club favorite
  badContractFlag?: boolean; // flagged after risky/overpaid extension
  onTradeBlock?: boolean; // marked by GM as available for incoming AI trade offers
  fatiguedUntilDay?: number; // dayIndex until temporary stamina cap expires
  baseStaminaBeforeFatigue?: number; // original stamina saved during temporary play-through-pain cap
  calledUpFromMinorsDay?: number; // dayIndex when most recently called up from Minors
  lastCallupBoostSeason?: number; // season year when this player last granted a prospect call-up Fan Confidence boost
  callupBoostDay?: number; // currentDayIndex when the call-up Fan Confidence boost was granted in lastCallupBoostSeason
  callupBoostAmount?: number; // exact positive Fan Confidence delta applied on call-up (reverted net-zero if demoted within 7 days)
  callupBoostMoraleAmount?: number; // exact positive Team Morale delta applied on call-up (reverted net-zero if demoted within 7 days)
  callupBoostOwnerAmount?: number; // exact positive Owner Approval delta applied on call-up (reverted net-zero if demoted within 7 days)
  injury?: PlayerInjury | null;
  isAllStar?: boolean;
  origin?: string;
  scoutBlurb?: string;
  scoutingGrade?: ScoutingGrade;
  scoutingStatus?: ProspectScoutingStatus;
  scoutingDaysTotal?: number;
  scoutingDaysRemaining?: number;
  scoutingQueueOrder?: number;
  scoutingStartedDayIndex?: number;
  scoutingCompletedDayIndex?: number;
  interviewMakeupTrait?: string;
  interviewNote?: string;
  draftInfo?: DraftInfo;
  contract: PlayerContract;
  salarySchedule?: number[]; // mirror of contract.salarySchedule ([year0, year1, ...]) in M CR
  batting: BattingStats;
  pitching: PitchingStats;
  minorStats: MinorStats;
  careerStats?: CareerStats;
  careerPlayoffs?: CareerPlayoffStats;
  seasonsPlayed?: number;
  primaryTeamId?: string;
  teamGamesMap?: Record<string, number>;
  debutYear?: number;
  awards?: PlayerAwards;
  potgAwards?: number; // Player of the Game awards earned this PLB season (resets each season)
  careerPotgAwards?: number; // Cumulative career PLB Player of the Game awards
  hitStreak?: number;
  hitStreakBest?: number;
  gamesPlayedStreak?: number;
}

export interface HomeAttendanceRecord {
  dayIndex: number;
  dateStr: string;
  opponentCode: string;
  attendance: number;
  capacity: number;
  ticketPrice: number; // CR
  gateRev: number; // M CR
  concessionsRev: number; // M CR
  won: boolean;
}

export interface ParkFactors {
  hr: number;
  babip: number;
}

export interface BallparkState {
  name: string;
  baseCapacity: number; // 20,000 starting tier (scales 20K -> 80K via seating level 1..6)
  ticketPrice: number; // 15 - 95 CR
  facilities: Record<FacilityKey, number>; // 1..6 per facility
  homeGamesPlayed: number;
  totalAttendance: number;
  recentHomeGames: HomeAttendanceRecord[];
}

export interface TeamFinances {
  marketTier: MarketTier;
  salaryBudget: number; // annual cap target in M CR (95 - 210)
  cashReserve: number; // liquid operating reserve in M CR
  gateRevenue: number; // M CR season-to-date
  concessionsRevenue: number; // M CR season-to-date
  payrollExpense: number; // M CR prorated season-to-date
  facilityUpkeep: number; // M CR prorated season-to-date
  upgradeSpend: number; // M CR spent on stadium upgrades this season
  scoutingSpend?: number; // M CR spent on 1-on-1 draft prospect interviews this season
  netProfit: number; // gate + concessions - payrollExpense - facilityUpkeep - scoutingSpend
}

export interface Team {
  id: string;
  city: string;
  mascot: string;
  code: string;
  league: LeagueId;
  division: DivisionName;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  heroFrom?: string;
  heroTo?: string;
  badgeBg?: string;
  badgeText?: string;
  monogram?: string;
  archetype: ClubArchetype;
  ballpark: string;
  parkFactors?: ParkFactors;
  ballparkState: BallparkState;
  finances: TeamFinances;
  staff: TeamStaff;
  wins: number;
  losses: number;
  runsScored: number;
  runsAllowed: number;
  recentResults: ('W' | 'L')[]; // last 10
  streakType: 'W' | 'L' | null;
  streakCount: number;
  rotationIndex: number; // 0..4 next starter slot
  roster: Player[];
  minorRoster: Player[];
  minorClubName: string;
  minorWins: number;
  minorLosses: number;
  defensiveAssignments?: DefensiveAssignments;
  teamContact: number;
  teamPower: number;
  teamSpeed: number;
  teamDefense?: number;
  teamPitching: number;
  teamOverall: number;
}

export type MarketDemandLevel = 'High' | 'Moderate' | 'Low';
export type NegotiationMood =
  | 'Eager'
  | 'Considering'
  | 'Reluctant'
  | 'Walked Away'
  | 'Accepted';

export interface PlayerContractDemand {
  askedSalary: number; // M CR
  askedYears: number; // 1..6
  marketDemand: MarketDemandLevel;
  ageFactorNote: string;
  perfFactorNote: string;
  contextNote: string;
}

export interface ApprovalEvent {
  id: string;
  dayIndex: number;
  dateStr: string;
  category:
    | 'GAME'
    | 'CONTRACT'
    | 'BALLPARK'
    | 'FINANCE'
    | 'ROSTER'
    | 'ALLSTAR'
    | 'DRAFT'
    | 'STAFF'
    | 'INJURY'
    | 'RECORD'
    | 'HOF'
    | 'HISTORY'
    | 'TRADE'
    | 'GM'
    | 'DILEMMA'
    | 'MVP'
    | 'WIRE';
  summary: string;
  fanDelta: number;
  moraleDelta: number;
  ownerDelta: number;
}

export interface FranchisePulse {
  fanApproval: number; // 0..100
  teamMorale: number; // 0..100
  ownerApproval: number; // 0..100
  fanTrend: number;
  moraleTrend: number;
  ownerTrend: number;
  ownerMandate?: string;
  departureDemandPenaltyUntilDay?: number; // temporary ticket-demand dip after losing a Fan Favorite
  recentEvents: ApprovalEvent[];
}

export interface BoxScoreBatterLine {
  playerId: string;
  name: string;
  position: Position;
  teamCode?: string; // shown for All-Star exhibition games
  pa: number;
  ab: number;
  r: number;
  h: number;
  singles?: number;
  doubles: number;
  triples: number;
  hr: number;
  tb?: number;
  rbi: number;
  bb: number;
  hbp?: number;
  so: number;
  sf?: number;
  sb: number;
  cs?: number;
  e?: number;
  errors?: number;
  seasonAvg: string;
}

export interface BoxScorePitcherLine {
  playerId: string;
  name: string;
  role: PlayerRole;
  teamCode?: string; // shown for All-Star exhibition games
  outs: number;
  h: number;
  r: number;
  er: number;
  bb: number;
  so: number;
  hr: number;
  abAllowed?: number;
  pitchesThrown: number;
  strikes?: number;
  decision: 'W' | 'L' | 'SV' | '';
  blownSave?: boolean;
  qualityStart?: boolean;
  inheritedRunners?: number;
  inheritedRunnersScored?: number;
  e?: number;
  seasonEra: string;
}

export type GameHighlightTag =
  | 'SHUTOUT'
  | 'WALK-OFF'
  | 'EXTRAS'
  | '10+ K GEM'
  | 'SLUGFEST'
  | 'POSTSEASON'
  | 'ALL-STAR';

export interface PlayerOfTheGameSummary {
  playerId: string;
  playerName: string;
  teamId: string;
  teamCode: string;
  position: Position;
  isPitcher: boolean;
  statLine: string;
  clutchTag?: string;
  score: number;
}

export interface BoxScore {
  awayInnings: number[];
  homeInnings: number[];
  awayRuns: number;
  homeRuns: number;
  awayHits: number;
  homeHits: number;
  awayErrors: number;
  homeErrors: number;
  awayBatting: BoxScoreBatterLine[];
  homeBatting: BoxScoreBatterLine[];
  awayPitching: BoxScorePitcherLine[];
  homePitching: BoxScorePitcherLine[];
  winningPitcher: string;
  losingPitcher: string;
  savePitcher?: string;
  scoringPlays: string[];
  highlights: GameHighlightTag[];
  playerOfTheGame?: PlayerOfTheGameSummary;
  gidp?: number;
}

export interface ScheduledGame {
  id: string;
  dateStr: string; // YYYY-MM-DD
  dayIndex: number;
  awayTeamId: string;
  homeTeamId: string;
  played: boolean;
  awayScore: number;
  homeScore: number;
  innings: number;
  highlights: GameHighlightTag[];
  winningPitcher?: string;
  losingPitcher?: string;
  savePitcher?: string;
  isPostseason?: boolean;
  isAllStar?: boolean;
  seriesId?: string;
  seriesLabel?: string;
  gameNumberInSeries?: number;
  boxScore?: BoxScore;
  playerOfTheGame?: PlayerOfTheGameSummary;
  financialsProcessed?: boolean;
  attendance?: number;
  stadiumCapacity?: number;
  attendancePct?: number;
}

export interface CalendarDay {
  dayIndex: number;
  dateStr: string; // YYYY-MM-DD
  month: number; // 0-indexed (3 = April .. 9 = October)
  dayOfMonth: number;
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  isOffDay: boolean;
  isPostseason: boolean;
  isProspectReleaseDay?: boolean;
  isTradeDeadlineDay?: boolean;
  isDraftDay?: boolean;
  isAllStarBreak?: boolean;
  isAllStarDay?: boolean;
  gameIds: string[];
}

export interface DraftPickAsset {
  id: string; // e.g. pick_2026_r1_hbr
  year: number;
  round: 1 | 2 | 3 | 4;
  originalTeamId: string; // determines draft-order slot via reverse standings
  ownerTeamId: string; // club that currently owns and executes the pick
}

export interface TradeAssetRecord {
  kind: 'PLAYER' | 'PICK';
  id: string;
  label: string;
  sublabel?: string;
  position?: Position;
  level?: PlayerLevel;
  salaryM?: number;
  year?: number;
  round?: 1 | 2 | 3 | 4;
  originalTeamCode?: string;
}

export type TradeGradeLetter =
  | 'A+'
  | 'A'
  | 'A-'
  | 'B+'
  | 'B'
  | 'B-'
  | 'C+'
  | 'C'
  | 'C-'
  | 'D'
  | 'F';

export interface TradeGradeReport {
  grade: TradeGradeLetter;
  rationale: string;
  perceptionDelta: number;
  rawPerceptionDelta: number;
  perceptionBefore: number;
  perceptionAfter: number;
  tierAfter: GMPerceptionTier;
  valueGained: number;
  valueGiven: number;
  valueDelta: number;
  isMinorSwap?: boolean;
  stallNote?: string;
}

export interface CompletedTradeRecord {
  id: string;
  seasonYear: number;
  dayIndex: number;
  dateStr: string;
  userTeamId: string;
  userTeamCode: string;
  userTeamColor: string;
  partnerTeamId: string;
  partnerTeamCode: string;
  partnerTeamColor: string;
  userSent: TradeAssetRecord[];
  userReceived: TradeAssetRecord[];
  userPayrollDeltaM: number;
  partnerPayrollDeltaM: number;
  gmQuote: string;
  gradeReport?: TradeGradeReport;
}

export interface DraftPickRecord {
  round: number;
  pickInRound: number;
  overallPick: number;
  teamId: string;
  teamCode: string;
  teamColor: string;
  originalTeamId?: string;
  originalTeamCode?: string;
  playerId: string;
  playerName: string;
  position: Position;
  age: number;
  ethnicity: PlayerEthnicity;
  jerseyNumber: number;
  portraitSeed: number;
  overall: number;
  potential: number;
  scoutingGrade: ScoutingGrade;
  assignedLevel: MinorLevel;
}

export interface DraftState {
  year: number;
  dayIndex: number;
  dateStr: string;
  totalRounds: number;
  status: 'UPCOMING' | 'ACTIVE' | 'COMPLETED';
  prospectsPopulated: boolean;
  prospectsReleaseDayIndex: number;
  prospectsReleaseDateStr: string;
  draftOrder: string[]; // 30 teamIds ordered worst -> best winning pct
  currentPickIndex: number; // 0..(30*totalRounds - 1)
  prospects: Player[]; // remaining available prospects (empty until Day 40)
  scoutingQueue?: string[]; // ordered prospect IDs queued for sequential Head Scout evaluation (index 0 = #1 Active)
  picks: DraftPickRecord[]; // completed selections in chronological order
}

export interface StandingRow {
  team: Team;
  wins: number;
  losses: number;
  pct: number;
  gb: number;
  wcGb: number | null;
  rs: number;
  ra: number;
  diff: number;
  l10: string;
  streak: string;
  divisionRank: number;
  playoffSeed: number | null; // 1..6 if currently in playoffs
  isDivisionLeader: boolean;
  isWildCard: boolean;
}

export interface AllStarRosterEntry {
  playerId: string;
  teamId: string;
  teamCode: string;
  teamColor: string;
  teamSecondaryColor?: string;
  name: string;
  age: number;
  ethnicity: PlayerEthnicity;
  jerseyNumber: number;
  portraitSeed: number;
  position: Position;
  role: PlayerRole;
  isStarter: boolean;
  overall: number;
  selectionStatLine: string;
}

export interface AllStarState {
  dayIndex: number;
  dateStr: string;
  hostTeamId: string;
  hostBallpark: string;
  rostersSelected: boolean;
  played: boolean;
  eastSelections: AllStarRosterEntry[];
  westSelections: AllStarRosterEntry[];
  game: ScheduledGame | null;
  mvpPlayerId?: string;
  mvpPlayerName?: string;
  mvpTeamCode?: string;
  mvpStatLine?: string;
}

export type PostseasonRound = 'WC' | 'DS' | 'LCS' | 'CS';

export interface PlayoffSeries {
  id: string;
  round: PostseasonRound;
  league: LeagueId | 'PLB';
  label: string;
  bestOf: number; // 3, 5, or 7
  highSeedTeamId: string;
  lowSeedTeamId: string;
  highSeed: number;
  lowSeed: number;
  highWins: number;
  lowWins: number;
  winnerId: string | null;
  gameIds: string[];
}

export interface PostseasonState {
  active: boolean;
  round: PostseasonRound;
  eastSeeds: string[]; // [seed1..seed6]
  westSeeds: string[]; // [seed1..seed6]
  series: PlayoffSeries[];
  championTeamId: string | null;
  postseasonMvpPlayerId?: string | null;
  postseasonMvpName?: string;
  postseasonMvpStatLine?: string;
  userEliminated: boolean;
  userQualified: boolean;
}

// ============================================================================
// ALMANAC: SEASON HISTORY, LEAGUE RECORDS & HALL OF FAME TYPES
// ============================================================================

export interface SeasonAwardWinner {
  playerId: string;
  name: string;
  position: Position;
  role: PlayerRole;
  teamId: string;
  teamAbbr: string;
  primaryColor: string;
  secondaryColor: string;
  age: number;
  ethnicity: PlayerEthnicity;
  jerseyNumber: number;
  portraitSeed: number;
  statLine: string;
}

export type SeasonStatTitleKey =
  | 'AVG'
  | 'HR'
  | 'RBI'
  | 'SB'
  | 'W'
  | 'ERA'
  | 'SO'
  | 'SV';

export interface SeasonStatTitle {
  key: SeasonStatTitleKey;
  label: string;
  group: 'BATTING' | 'PITCHING';
  playerId: string;
  playerName: string;
  teamId: string;
  teamAbbr: string;
  teamColor: string;
  valueDisplay: string;
  numericValue: number;
}

export interface SeasonClubSnapshot {
  teamId: string;
  teamName: string;
  abbr: string;
  primaryColor: string;
  secondaryColor: string;
  wins: number;
  losses: number;
  seriesScore?: string; // e.g., "4–2"
}

export interface UserSeasonFinish {
  teamId: string;
  teamName: string;
  abbr: string;
  primaryColor: string;
  secondaryColor: string;
  wins: number;
  losses: number;
  pct: string;
  divisionRank: number;
  league: LeagueId;
  division: DivisionName;
  playoffFinishLabel: string;
}

export interface SeasonHistoryEntry {
  year: number;
  champion: SeasonClubSnapshot;
  runnerUp: SeasonClubSnapshot;
  eastMvp: SeasonAwardWinner;
  westMvp: SeasonAwardWinner;
  eastCyYoung: SeasonAwardWinner;
  westCyYoung: SeasonAwardWinner;
  panelHitterMvp?: SeasonAwardWinner & {points?: number; isUnanimous?: boolean};
  panelPitcherMvp?: SeasonAwardWinner & {points?: number; isUnanimous?: boolean};
  postseasonMvp?: SeasonAwardWinner;
  statTitles: SeasonStatTitle[];
  userFinish: UserSeasonFinish;
  notableRecordsBroken: string[];
}

export type LeagueRecordCategory =
  | 'HR'
  | 'RBI'
  | 'HITS'
  | 'AVG'
  | 'WINS'
  | 'SO'
  | 'ERA'
  | 'SAVES';

export interface LeagueRecordEntry {
  id: string;
  playerId: string;
  playerName: string;
  position: Position;
  teamId: string;
  teamAbbr: string;
  teamColor: string;
  value: number;
  displayValue: string;
  yearLabel: string; // e.g. "2026" or "2014–2026"
  yearNumber: number; // year set/updated
  isNewRecord?: boolean;
  isActivePlayer?: boolean;
  isSeededLegend?: boolean;
}

export interface LeagueRecordBook {
  singleSeason: Record<LeagueRecordCategory, LeagueRecordEntry[]>;
  career: Record<LeagueRecordCategory, LeagueRecordEntry[]>;
  announcedRecordKeys: string[]; // prevents duplicate event-feed spam per season
}

export interface HallOfFameInductee {
  playerId: string;
  name: string;
  position: Position;
  role: PlayerRole;
  ethnicity: PlayerEthnicity;
  retirementAge: number;
  jerseyNumber: number;
  portraitSeed: number;
  primaryTeamId: string;
  primaryTeamName: string;
  primaryTeamAbbr: string;
  primaryColor: string;
  secondaryColor: string;
  inductionYear: number;
  careerSpan: string; // e.g. "2011–2026"
  votePct: number; // e.g. 92.4
  hofScore: number;
  seasonsPlayed: number;
  plaqueSummary: string;
  careerStats: CareerStats;
  careerPlayoffs?: CareerPlayoffStats;
  awards: PlayerAwards;
}

export interface RetiredPlayerSummary {
  playerId: string;
  name: string;
  position: Position;
  role: PlayerRole;
  retirementAge: number;
  retiredYear: number;
  primaryTeamAbbr: string;
  primaryColor: string;
  inductedHof: boolean;
  headlineStats: string;
}

export interface OffseasonArchiveReport {
  completedYear: number;
  totalRetired: number;
  notableRetirees: RetiredPlayerSummary[];
  newHofInductees: HallOfFameInductee[];
  voterTurnoverNotes?: VoterTurnoverEntry[];
  dismissed?: boolean;
}

// ============================================================================
// PERSISTENT 10-MEMBER MVP VOTER PANEL TYPES
// ============================================================================

export type VoterPhilosophy =
  | 'Analytics Purist'
  | 'Old-School Traditionalist'
  | 'Slugger / Power Hawk'
  | 'Team Winner'
  | 'Run Prevention & Efficiency'
  | 'Workhorse & Durability';

export interface MVPVoter {
  id: string;
  name: string;
  age: number;
  yearsOnPanel: number;
  joinedYear: number;
  philosophy: VoterPhilosophy;
}

export interface VoterTurnoverEntry {
  id: string;
  year: number;
  departedName: string;
  departedAge: number;
  departedYears: number;
  departedPhilosophy: VoterPhilosophy;
  reason: 'retired' | 'left';
  replacementName: string;
  replacementAge: number;
  replacementPhilosophy: VoterPhilosophy;
  headline: string;
}

export interface MVPBallotEntry {
  rank: 1 | 2 | 3 | 4 | 5;
  points: 10 | 7 | 5 | 3 | 1;
  playerId: string;
  playerName: string;
  position: Position;
  teamId: string;
  teamCode: string;
  teamColor: string;
  statSummary: string;
  reason: string;
}

export interface VoterBallot {
  voterId: string;
  voterName: string;
  voterAge: number;
  yearsOnPanel: number;
  philosophy: VoterPhilosophy;
  entries: MVPBallotEntry[];
}

export interface MVPCandidateStanding {
  playerId: string;
  playerName: string;
  position: Position;
  role: PlayerRole;
  teamId: string;
  teamCode: string;
  teamName: string;
  teamColor: string;
  teamWins: number;
  teamLosses: number;
  teamWinPct: number;
  isPlayoffTeam: boolean;
  war: number;
  totalPoints: number;
  firstPlaceVotes: number;
  placeCounts: [number, number, number, number, number];
  statLine: string;
  // Hitter metrics
  g: number;
  avg: string;
  obp: string;
  ops: string;
  hr: number;
  rbi: number;
  r: number;
  h: number;
  sb: number;
  // Pitcher metrics
  gs: number;
  w: number;
  l: number;
  sv: number;
  ip: string;
  era: string;
  whip: string;
  so: number;
  qs: number;
}

export interface MVPAwardBallotResult {
  awardType: 'HITTER' | 'PITCHER';
  year: number;
  isFinal: boolean;
  winnerId: string;
  winnerName: string;
  winnerTeamId: string;
  winnerTeamCode: string;
  winnerTeamColor: string;
  winnerPoints: number;
  winnerFirstPlaceVotes: number;
  isUnanimous: boolean;
  standings: MVPCandidateStanding[];
  ballots: VoterBallot[];
}

export interface SeasonMVPBallotResult {
  year: number;
  finalizedOnDate: string;
  hitterMvp: MVPAwardBallotResult;
  pitcherMvp: MVPAwardBallotResult;
}

export interface MVPVoterPanelState {
  voters: MVPVoter[];
  turnoverLog: VoterTurnoverEntry[];
  finalBallotsByYear: Record<number, SeasonMVPBallotResult>;
  allStarAnnouncedYear?: number | null;
}

// ============================================================================
// GM CAREER, CONTRACT, LEAGUE PERCEPTION & OFF-SEASON RIVAL OFFERS
// ============================================================================

export type GMPerceptionTier =
  | 'Unknown'
  | 'Unproven'
  | 'Respected'
  | 'Mastermind'
  | 'Legend';

export interface GMContract {
  teamId: string;
  salary: number; // annual salary in CR (e.g. 750_000 = 750K CR / yr)
  yearsTotal: number;
  yearsRemaining: number; // 0..5
  startYear: number;
  expectation: string;
}

export type GMPerceptionLogCategory =
  | 'INIT'
  | 'WL_RECORD'
  | 'STREAK'
  | 'SEASON_FINISH'
  | 'POSTSEASON'
  | 'TRADE'
  | 'DILEMMA'
  | 'MEDIA'
  | 'CONTRACT';

export interface GMPerceptionLogEntry {
  id: string;
  year: number;
  dayIndex?: number;
  dateStr?: string;
  category?: GMPerceptionLogCategory;
  badgeLabel?: string;
  tradeGrade?: TradeGradeLetter;
  delta: number;
  rawDelta?: number;
  scoreAfter: number;
  reason: string;
  stalled?: boolean;
}

export interface GMSeasonRecord {
  year: number;
  teamId: string;
  teamName: string;
  teamAbbr: string;
  primaryColor: string;
  wins: number;
  losses: number;
  pct: string;
  playoffFinish: string;
  madePlayoffs: boolean;
  wonDivision: boolean;
  wonChampionship: boolean;
  contractYearLabel: string; // e.g., "Yr 1 / 5"
  salaryEarned: number; // CR earned that season
  perceptionDelta: number;
}

export interface GMRivalOffer {
  id: string;
  teamId: string;
  teamName: string;
  teamAbbr: string;
  league: LeagueId;
  division: DivisionName;
  primaryColor: string;
  lastWins: number;
  lastLosses: number;
  teamOverall: number;
  salaryBudgetM: number;
  payrollM: number;
  stadiumCapacity: number;
  offeredSalary: number; // annual salary in CR (e.g. 1_500_000)
  years: number; // 1..5
  expectation: string;
  isCurrentClubExtension?: boolean;
  isInterimLastChance?: boolean;
}

export interface GMProfile {
  contract: GMContract;
  perception: number; // 0..100
  isContractBreaker: boolean;
  contractBreakerCount: number;
  contractsCompleted: number;
  careerEarningsCr: number;
  careerSeasons: GMSeasonRecord[];
  perceptionLog: GMPerceptionLogEntry[];
  pendingOffseasonOffers: GMRivalOffer[];
  pendingCurrentClubExtension: GMRivalOffer | null;
  pendingInterimOffer?: GMRivalOffer | null;
  lowPerceptionNoOffers?: boolean;
  lowPerceptionReason?: string | null;
  firedOrNotRenewed?: boolean;
  retainedByCurrentClub?: boolean;
  isYearOneGraceRetention?: boolean;
  timesFired?: number;
  offseasonEvaluatedYear: number | null;
  offseasonDecisionMadeForYear: number | null;
  loyaltyBonusAwardedYear?: number | null;
  lastWLCheckGames?: number;
  lastWLCheckWins?: number;
  lastWLCheckLosses?: number;
  lastWLCheckYear?: number;
  lastStreakMilestoneKey?: string | null;
  seasonPerceptionDelta?: number;
}

// ============================================================================
// FRONT OFFICE INBOX & DILEMMA ENGINE TYPES
// ============================================================================

export type DilemmaCategory =
  | 'CLUBHOUSE'
  | 'OWNER'
  | 'MEDIA'
  | 'MEDICAL'
  | 'SCOUTING'
  | 'FOLLOW_UP';

export type DilemmaSpeakerRole =
  | 'PLAYER'
  | 'STAFF'
  | 'OWNER'
  | 'REPORTER'
  | 'SPONSOR'
  | 'SCOUT'
  | 'CAPTAIN';

export type GMReputationTitle =
  | "Player's GM"
  | 'Ruthless Businessman'
  | 'Fan Favorite'
  | "Owner's Loyalist"
  | 'Balanced Architect';

export type DilemmaStyleKey =
  | 'playerFriendly'
  | 'ruthless'
  | 'fanPleaser'
  | 'ownerAligned';

export interface DilemmaDeltaPill {
  label: string;
  tone: 'positive' | 'negative' | 'neutral' | 'gold';
}

export interface DilemmaChoiceTag {
  label: string;
  tone: 'emerald' | 'crimson' | 'gold' | 'info' | 'neutral';
}

export interface DilemmaChoiceOption {
  key: 'A' | 'B' | 'C';
  title: string;
  description: string;
  tags: DilemmaChoiceTag[];
}

export interface DilemmaEvent {
  id: string;
  templateKey: string;
  category: DilemmaCategory;
  categoryLabel: string;
  title: string;
  description: string;
  dayIndex: number;
  dateStr: string;
  isUrgent?: boolean;
  isFollowUp?: boolean;
  speakerRole: DilemmaSpeakerRole;
  speakerName: string;
  speakerTitle: string;
  subjectPlayerId?: string;
  secondaryPlayerId?: string;
  subjectStaffRole?: StaffRole;
  rivalTeamId?: string;
  meta?: Record<string, string | number | boolean>;
  choices: [DilemmaChoiceOption, DilemmaChoiceOption, DilemmaChoiceOption];
}

export interface ResolvedDilemma {
  id: string;
  templateKey: string;
  dayIndex: number;
  dateStr: string;
  title: string;
  category: DilemmaCategory;
  categoryLabel: string;
  chosenKey: 'A' | 'B' | 'C';
  chosenTitle: string;
  outcomeText: string;
  deltas: DilemmaDeltaPill[];
  reputationBefore: GMReputationTitle;
  reputationAfter: GMReputationTitle;
  reputationShifted: boolean;
}

export type PendingFollowUpType =
  | 'PLAYING_TIME_PROMISE'
  | 'OFFSEASON_EXT_CHECK'
  | 'OWNER_DEADLINE_INJECTION'
  | 'SPONSOR_WIN_STREAK'
  | 'PLAY_THROUGH_PAIN'
  | 'BAD_CONTRACT_BACKLASH'
  | 'COACH_ON_NOTICE';

export interface PendingFollowUp {
  id: string;
  type: PendingFollowUpType;
  triggerDayIndex: number;
  createdDayIndex: number;
  createdDateStr: string;
  playerId?: string;
  playerName?: string;
  baselineValue?: number;
  targetValue?: number;
  maxStreakAchieved?: number;
  initialRosterIds?: string[];
  acquiredImpactPlayerName?: string;
  meta?: Record<string, string | number | boolean>;
}

export interface DilemmaStyleCounters {
  playerFriendly: number;
  ruthless: number;
  fanPleaser: number;
  ownerAligned: number;
}

export interface DilemmaState {
  gamesSinceLastDilemma: number;
  nextDilemmaGap: number;
  lastDilemmaDayIndex: number;
  lastTemplateKey: string | null;
  activeDilemma: DilemmaEvent | null;
  lastResolution: ResolvedDilemma | null;
  pendingFollowUps: PendingFollowUp[];
  history: ResolvedDilemma[];
  styleCounters: DilemmaStyleCounters;
  reputationTitle: GMReputationTitle;
  triggeredMilestones: Record<string, boolean>;
}

export interface OffseasonLogEntry {
  id: string;
  week: number; // 1..8
  day: number; // 1..56
  headline: string;
  category: 'EXTENSION' | 'SIGNING' | 'DEPARTURE' | 'NEWS' | 'SYSTEM';
}

export interface SeasonState {
  schemaVersion?: number;
  saveDefaultLineup?: boolean;
  seasonId: string;
  year: number;
  userTeamId: string;
  currentDayIndex: number; // index into calendarDays (0 = Opening Day)
  phase: 'REGULAR' | 'POSTSEASON' | 'COMPLETED' | 'OFFSEASON';
  offseasonDay?: number; // 1..56 (8 full weeks)
  offseasonWeek?: number; // 1..8 = Math.min(8, Math.ceil(offseasonDay / 7))
  offseasonStartedForYear?: number; // guards against double contract decrement / double archive
  offseasonLog?: OffseasonLogEntry[];
  teams: Record<string, Team>;
  teamOrder: string[];
  calendarDays: CalendarDay[];
  games: Record<string, ScheduledGame>;
  draftDayIndex: number;
  draft: DraftState;
  draftPicks?: DraftPickAsset[];
  completedTrades?: CompletedTradeRecord[];
  allStarDayIndex: number;
  allStar: AllStarState | null;
  postseason: PostseasonState | null;
  freeAgents: Player[];
  staffMarket: StaffMember[];
  pulse: FranchisePulse;
  lastSimSummary: string;
  ledgerScore: number;
  divisionTitlesAwarded: boolean;
  offseasonStaffEvaluated?: boolean;
  seasonHistory?: SeasonHistoryEntry[];
  leagueRecords?: LeagueRecordBook;
  hallOfFame?: HallOfFameInductee[];
  retiredPlayers?: RetiredPlayerSummary[];
  lastOffseasonReport?: OffseasonArchiveReport | null;
  seasonArchivedYear?: number | null;
  introBriefingSeen?: boolean;
  gmProfile?: GMProfile;
  dilemmaState?: DilemmaState;
  mvpVoterPanel?: MVPVoterPanelState;
  leagueWire?: LeagueWireState;
  aiManagerState?: AiManagerLeagueState;
  gamesSinceStaffSentimentUpdate?: number;
  nextStaffSentimentGap?: number;
  acknowledgedScoutingAlertKeys?: string[];
  staffInsights?: StaffInsight[];
  staffInsightLastDayByRole?: Partial<Record<StaffRole, number>>;
  weeklyDevSnapshots?: Record<string, PlayerAttrSnapshot>;
  weeklyDevReports?: WeeklyDevReport[];
  lastWeeklyDevReportDay?: number;
  lastWeeklyDevReportYear?: number;
  weeklyAwardSnapshots?: Record<string, PlayerPeriodStatSnapshot>;
  monthlyAwardSnapshots?: Record<string, PlayerPeriodStatSnapshot>;
  lastWeeklyAwardDay?: number;
  awardedMonthsThisSeason?: string[];
  trainingPoints?: TrainingPointsState;
}

// ============================================================================
// TRAINING POINTS (TP) & DAILY / WEEKLY / SEASON TASKS TYPES
// ============================================================================

export type TaskScope = 'DAILY' | 'WEEKLY' | 'SEASON';

export type DailyTaskId =
  | 'LOGIN_BONUS'
  | 'PLAY_GAMES'
  | 'HOME_RUNS'
  | 'STRIKEOUTS'
  | 'COMPLETE_ALL';

export type WeeklyTaskId =
  | 'W_WINS'
  | 'W_HOME_RUNS'
  | 'W_STRIKEOUTS'
  | 'W_DAILY_ALL_DAYS';

export type SeasonTaskId =
  | 'S_WINS'
  | 'S_HOME_RUNS'
  | 'S_STRIKEOUTS'
  | 'S_PLAYOFFS'
  | 'S_DIVISION'
  | 'S_CHAMPIONSHIP';

export type AnyTaskId = DailyTaskId | WeeklyTaskId | SeasonTaskId;

export interface TrainingPointLogEntry {
  label: string;
  delta: number;
  at: string;
}

export interface ScopedTaskEntry<TId extends string = string> {
  id: TId;
  target: number;
  progress: number;
  rewardTP: number;
  completed: boolean;
  claimed: boolean;
}

export interface TrainingPointsScopedState<TId extends string = string> {
  key: string;
  tasks: Array<ScopedTaskEntry<TId>>;
}

export type DailyTaskEntry = ScopedTaskEntry<DailyTaskId>;

export interface TrainingPointsDailyState {
  dayKey: string;
  tasks: DailyTaskEntry[];
}

export interface TrainingPointsState {
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  refreshesThisSeason: number;
  log: TrainingPointLogEntry[];
  daily?: TrainingPointsDailyState;
  weekly?: TrainingPointsScopedState<WeeklyTaskId>;
  season?: TrainingPointsScopedState<SeasonTaskId>;
}

// ============================================================================
// WEEKLY & MONTHLY LEAGUE AWARDS (PERIOD STAT SNAPSHOTS & WIRE CARDS)
// ============================================================================

export interface PlayerPeriodStatSnapshot {
  // Hitting baseline
  g: number;
  ab: number;
  h: number;
  doubles: number;
  triples: number;
  hr: number;
  rbi: number;
  r: number;
  bb: number;
  hbp: number;
  sb: number;
  sf: number;
  // Pitching baseline
  pitchG: number;
  gs: number;
  ipOuts: number;
  w: number;
  l: number;
  sv: number;
  er: number;
  hAllowed: number;
  bbAllowed: number;
  k: number;
  cg: number;
  sho: number;
}

export type LeagueAwardPeriodType = 'WEEKLY' | 'MONTHLY';

export type LeagueAwardCategory =
  | 'EAST_HITTER'
  | 'EAST_PITCHER'
  | 'WEST_HITTER'
  | 'WEST_PITCHER';

export interface LeagueAwardWinnerEntry {
  category: LeagueAwardCategory;
  league: LeagueId;
  isPitcher: boolean;
  awardLabel: string; // e.g., "EAST HITTER OF THE WEEK"
  shortTag: string; // e.g., "EAST HITTER"
  playerId: string;
  playerName: string;
  position: Position;
  role: PlayerRole;
  teamId: string;
  teamCode: string;
  teamColor: string;
  statLine: string;
}

export interface LeagueAwardWireMeta {
  periodType: LeagueAwardPeriodType;
  seasonYear: number;
  periodKey: string; // e.g., "2026-W4" or "2026-05"
  periodBadge: string; // e.g., "WEEK 4 AWARDS" or "MAY MONTHLY AWARDS"
  periodShortLabel: string; // e.g., "Wk 4 2026" or "May 2026"
  winners: LeagueAwardWinnerEntry[];
}

// ============================================================================
// STAFF & COACH SEASON INSIGHTS & PROSPECT SCOUTING ALERTS
// ============================================================================

export type StaffInsightCategory = 'inbox' | 'task';
export type StaffInsightUrgency = 'urgent' | 'suggestion' | 'memo';
export type StaffInsightActionTarget =
  | 'roster'
  | 'minors'
  | 'field'
  | 'staff'
  | 'draft';

export interface StaffInsight {
  id: string;
  day: number; // 1-based season day
  dayIndex: number; // 0-based index into calendarDays
  dateStr: string;
  seasonYear: number;
  role: StaffRole;
  coachId: string;
  coachName: string;
  coachGrade: number; // 0..100
  coachAge: number;
  coachEthnicity?: PlayerEthnicity;
  coachPortraitSeed?: number;
  category: StaffInsightCategory;
  urgency: StaffInsightUrgency;
  topicKey: string;
  headline: string;
  body: string; // Concise 1-2 sentence takeaway
  playerId?: string;
  playerName?: string;
  actionTarget?: StaffInsightActionTarget;
  read: boolean;
  dismissed: boolean;
}

export interface ProspectScoutingReadyAlert {
  key: string; // Persistent deduplication key, e.g. Y2026-open or Y2026-ready-3
  kind: 'WINDOW_OPEN' | 'SLOT_READY';
  headline: string;
  summary: string;
  unscoutedCount: number;
  scoutedCount: number;
  totalProspects: number;
  daysUntilDraft: number;
  lastCompletedName?: string;
}

// ============================================================================
// WEEKLY PLAYER DEVELOPMENT SUMMARY REPORT TYPES
// ============================================================================

export type WeeklyDevAttrCode =
  | 'CON'
  | 'PWR'
  | 'SPD'
  | 'DEF'
  | 'VEL'
  | 'CTL'
  | 'MOV'
  | 'STM'
  | 'OVR';

export interface PlayerAttrSnapshot {
  contact: number;
  power: number;
  speed: number;
  defense: number;
  velocity: number;
  control: number;
  movement?: number;
  stamina: number;
  overall: number;
}

export interface WeeklyDevAttrDelta {
  attrCode: WeeklyDevAttrCode;
  before: number;
  after: number;
  delta: number; // after - before (always non-zero)
}

export interface WeeklyDevPlayerEntry {
  playerId: string;
  playerName: string;
  position: Position;
  role: PlayerRole;
  level: 'PRO' | 'MIN';
  age: number;
  overallAfter: number;
  changes: WeeklyDevAttrDelta[];
  netDelta: number;
}

export interface WeeklyDevCoachSection {
  role: 'HITTING_COACH' | 'PITCHING_COACH';
  coachId: string;
  coachName: string;
  coachGrade: number; // 0..100
  coachAge: number;
  coachEthnicity?: PlayerEthnicity;
  coachPortraitSeed?: number;
  players: WeeklyDevPlayerEntry[];
}

export interface WeeklyDevReport {
  id: string;
  seasonYear: number;
  weekNumber: number;
  day: number; // 1-based season day (7, 14, 21, ...)
  dayIndex: number; // 0-based index into calendarDays
  dateStr: string;
  hittingSection: WeeklyDevCoachSection | null;
  pitchingSection: WeeklyDevCoachSection | null;
  read: boolean;
  dismissed: boolean;
}

// ============================================================================
// AI MANAGER ENGINE STATE (STRICTLY FOR THE 29 CPU-CONTROLLED CLUBS)
// ============================================================================

export interface AiTempBenchRestSwap {
  restedStarterId: string;
  tempStarterId: string;
  lineupSlot: number;
  assignedFieldPos: FieldPosition | null;
  restedOnDayIndex: number;
}

export interface AiInjuryCallUpRecord {
  injuredPlayerId: string;
  calledUpPlayerId: string;
  isPitcher: boolean;
  calledUpDayIndex: number;
}

export interface CpuTeamAiState {
  daysSinceRotation: number;
  nextRotationGap: number; // 4..7 games
  gamesSinceLineupAudit: number;
  nextLineupAuditGap: number; // 10..14 simulated games
  daysSinceDepthAudit: number;
  tempRestSwaps: AiTempBenchRestSwap[];
  injuryCallUps: AiInjuryCallUpRecord[];
}

export interface AiManagerLeagueState {
  byTeamId: Record<string, CpuTeamAiState>;
  lastHeadlineDayIndex: number;
  headlinesTodayCount: number;
  lastLineupHeadlineDayIndex: number;
  lastInjuryCallUpHeadlineDayIndex: number;
}

// ============================================================================
// LEAGUE WIRE, INBOX, INCOMING TRADE OFFERS, POWER RANKINGS & INTERVIEWS
// ============================================================================

export type LeagueWireFilter = 'INBOX' | 'TASKS' | 'NEWS';

export type IncomingTradeOfferStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'EXPIRED'
  | 'COUNTERED';

export type IncomingTradeFairness =
  | 'Fair Value'
  | 'Slight Favor: You'
  | 'Slight Favor: Rival'
  | 'High-Upside Gamble';

export interface IncomingTradeAssetSnapshot {
  kind: 'PLAYER' | 'PICK';
  id: string;
  label: string;
  name: string;
  position?: Position;
  age?: number;
  overall?: number;
  potential?: number;
  level?: PlayerLevel;
  salaryM?: number;
  fanSentiment?: number;
  year?: number;
  round?: 1 | 2 | 3 | 4;
  originalTeamCode?: string;
}

export interface IncomingTradeImpactChip {
  label: string;
  tone: 'positive' | 'negative' | 'neutral' | 'gold';
}

export interface IncomingTradeOffer {
  id: string;
  dayIndex: number;
  dateStr: string;
  expiresDayIndex: number;
  status: IncomingTradeOfferStatus;
  rivalTeamId: string;
  rivalTeamName: string;
  rivalTeamCode: string;
  rivalTeamColor: string;
  rivalRecord: string;
  rivalDirection: 'Contender' | 'Bubble' | 'Rebuilding';
  fairness: IncomingTradeFairness;
  gmPitch: string;
  rivalOfferedPlayerIds: string[];
  rivalOfferedPickIds: string[];
  userRequestedPlayerIds: string[];
  userRequestedPickIds: string[];
  offeredAssets: IncomingTradeAssetSnapshot[];
  requestedAssets: IncomingTradeAssetSnapshot[];
  impactChips: IncomingTradeImpactChip[];
  declineResponse?: string;
  completedGradeReport?: TradeGradeReport;
  read: boolean;
}

export interface PowerRankingTeamEntry {
  rank: number;
  prevRank: number | null;
  delta: number | null; // positive = climbed, negative = dropped
  teamId: string;
  teamName: string;
  teamCode: string;
  league: LeagueId;
  division: DivisionName;
  primaryColor: string;
  wins: number;
  losses: number;
  pct: string;
  runDiff: number;
  l10: string;
  streak: string;
  avgOvr: number;
  compositeScore: number;
  blurb: string;
}

export interface PowerRankingsEdition {
  id: string;
  weekNumber: number;
  dayIndex: number;
  dateStr: string;
  entries: PowerRankingTeamEntry[];
  userEntry: PowerRankingTeamEntry;
}

export type InsiderInterviewTone =
  | 'TEAM_FIRST'
  | 'CONFIDENT'
  | 'SPICY'
  | 'FRUSTRATED'
  | 'DETERMINED'
  | 'DEFENSIVE'
  | 'BUSINESS_MINDED'
  | 'RESERVED'
  | 'COMPETITIVE';

export type InsiderInterviewTriggerTag =
  | 'HOT STREAK INTERVIEW'
  | 'SLUMP CHECK-IN'
  | 'TRADE RUMOR BUZZ'
  | 'CONTRACT YEAR CHECK-IN'
  | 'LINEUP ROLE Q&A'
  | 'CROWD SENTIMENT SPOTLIGHT';

export interface InsiderInterviewOption {
  key: 'A' | 'B' | 'C';
  tone: InsiderInterviewTone;
  toneTag: string;
  quote: string;
  playerMoraleDelta: number;
  playerFanSentimentDelta: number;
  fanApprovalDelta: number;
  gmPerceptionDelta: number;
  spotlightTag: string;
  reactionHeadline: string;
}

export interface InsiderInterviewQuestion {
  id: string;
  reporterName: string;
  prompt: string;
  options?: [
    InsiderInterviewOption,
    InsiderInterviewOption,
    InsiderInterviewOption,
  ];
}

export interface InsiderInterviewAnswerRecord {
  questionPrompt: string;
  chosenKey?: 'A' | 'B' | 'C';
  toneTag: string;
  chosenQuote: string;
  reactionHeadline: string;
}

export interface InsiderInterviewPendingEffects {
  playerMoraleDelta: number;
  playerFanSentimentDelta: number;
  teamMoraleDelta: number;
  fanApprovalDelta: number;
  gmPerceptionDelta: number;
}

export type InterviewExchangeFocus =
  | 'MAIN_TOPIC'
  | 'CLUBHOUSE'
  | 'FAN_PRESSURE'
  | 'LOOKING_AHEAD';

export interface InterviewExchange {
  id: string;
  focus: InterviewExchangeFocus;
  stepLabel: string;
  reporterName: string;
  question: string;
  quote: string;
  tone: InsiderInterviewTone;
  toneLabel: string;
  isControversy: boolean;
  spotlightTag: string;
  reactionSummary: string;
  impact: InsiderInterviewPendingEffects;
  impactPills: DilemmaDeltaPill[];
}

export interface InsiderInterview {
  id: string;
  dayIndex: number;
  dateStr: string;
  status: 'PENDING' | 'COMPLETED';
  resolved?: boolean;
  effectsApplied?: boolean;
  playerId: string;
  playerName: string;
  position: Position;
  age: number;
  overall: number;
  ethnicity: PlayerEthnicity;
  jerseyNumber: number;
  portraitSeed: number;
  moraleBefore: number;
  fanSentimentBefore: number;
  moraleAfter?: number;
  fanSentimentAfter?: number;
  triggerTag: InsiderInterviewTriggerTag;
  contextNote: string;
  reporterName?: string;
  questionPrompt?: string;
  playerQuote?: string;
  personalityTrait?: PlayerPersonalityTrait;
  personalityTraitLabel?: string;
  responseTone?: InsiderInterviewTone;
  responseToneLabel?: string;
  contextPill?: string;
  situationFactors?: string[];
  exchanges?: InterviewExchange[];
  pendingEffects?: InsiderInterviewPendingEffects;
  previewDeltas?: DilemmaDeltaPill[];
  questions: InsiderInterviewQuestion[];
  answers: InsiderInterviewAnswerRecord[];
  appliedDeltas: DilemmaDeltaPill[];
  mediaSpotlightTag?: string;
  mediaReactionSummary?: string;
  topicGatedVersion?: number;
  read: boolean;
}

export type LeagueWireItemKind =
  | 'TRADE_OFFER'
  | 'BLOCKBUSTER_TRADE'
  | 'RIVAL_INJURY'
  | 'POWER_RANKINGS'
  | 'INTERVIEW'
  | 'CLUB_ALERT'
  | 'GAME_MOMENT'
  | 'LEAGUE_AWARDS'
  | 'ROSTER_MOVE'
  | 'PROSPECT_CALLUP'
  | 'LINEUP_SHAKEUP';

export type GameMomentCategory =
  | 'MANAGER_EJECTION'
  | 'WALK_OFF'
  | 'EXTRA_INNINGS'
  | 'PITCHING_GEM'
  | 'SLUGGER_NIGHT'
  | 'MILESTONE'
  | 'DIVISION_SHOWDOWN'
  | 'REVENGE_GAME'
  | 'SERIES_SWEEP'
  | 'PLAYOFF_REMATCH'
  | 'MILESTONE_WATCH';

export interface LeagueWireItem {
  id: string;
  kind: LeagueWireItemKind;
  dayIndex: number;
  seasonYear?: number;
  dateStr: string;
  headline: string;
  subheadline: string;
  analystTake?: string;
  read: boolean;
  offerId?: string;
  interviewId?: string;
  powerRankingsId?: string;
  rivalryHeat?: number;
  rivalryPairKey?: string;
  rivalryInvolvesUser?: boolean;
  involvedTeamIds?: string[];
  tradeSideA?: {
    teamId: string;
    teamCode: string;
    teamName: string;
    teamColor: string;
    acquired: string[];
  };
  tradeSideB?: {
    teamId: string;
    teamCode: string;
    teamName: string;
    teamColor: string;
    acquired: string[];
  };
  injuryMeta?: {
    playerId: string;
    playerName: string;
    position: Position;
    overall: number;
    teamId: string;
    teamCode: string;
    teamName: string;
    teamColor: string;
    injuryType: string;
    ilLabel: string;
    days: number;
  };
  aiMoveMeta?: {
    teamId: string;
    teamCode: string;
    teamName: string;
    teamColor: string;
    badgeLabel: 'PROSPECT CALL-UP' | 'ROSTER MOVE' | 'LINEUP SHAKEUP';
    playerId?: string;
    playerName?: string;
  };
  momentMeta?: {
    category: GameMomentCategory;
    badgeLabel: string;
    teamId: string;
    secondaryTeamId?: string;
    teamCode: string;
    teamName: string;
    teamColor: string;
    opponentCode?: string;
    gameId?: string;
    seriesId?: string;
    playerId?: string;
    playerName?: string;
    managerName?: string;
  };
  powerRankSummary?: {
    weekNumber: number;
    userRank: number;
    userDelta: number | null;
    userRecord: string;
    userBlurb: string;
    top3: Array<{
      rank: number;
      teamId: string;
      teamCode: string;
      teamName: string;
      teamColor: string;
      record: string;
      delta: number | null;
    }>;
  };
  awardMeta?: LeagueAwardWireMeta;
}

export interface InjuryReturnNotification {
  id: string;
  seasonYear: number;
  dayIndex: number;
  dateStr: string;
  playerId: string;
  playerName: string;
  position: Position;
  role: PlayerRole;
  isPitcher: boolean;
  level: 'PLB' | 'MILB';
  prevInjuryName: string;
  headline: string;
  body: string;
  read: boolean;
  dismissed?: boolean;
}

export interface ExpiringContractPlayerEntry {
  id: string;
  name: string;
  pos: Position;
  age: number;
  ovr: number;
  salary: number; // previous annual salary in M CR
  level: 'PRO' | 'MIN';
}

export interface ExpiringContractsNotification {
  id: string;
  seasonYear: number;
  dayIndex: number;
  dateStr: string;
  headline: string;
  body: string;
  expiringPlayers: ExpiringContractPlayerEntry[];
  read: boolean;
  dismissed?: boolean;
}

export type RivalryStarDepartureReason = 'TRADE' | 'FA_SIGNING';

export interface RivalryStarDeparture {
  playerId: string;
  playerName: string;
  position: Position;
  overall: number;
  fromTeamId: string;
  toTeamId: string;
  pairKey: string;
  reason: RivalryStarDepartureReason;
  seasonYear: number;
  dayIndex: number;
}

export interface RivalryPlayoffMeeting {
  id: string;
  seriesId: string;
  seasonYear: number;
  round: PostseasonRound;
  winnerId: string;
  loserId: string;
  winnerWins: number;
  loserWins: number;
  pairKey: string;
}

export interface RivalrySeasonSeriesRecord {
  seasonYear: number;
  teamAId: string;
  teamBId: string;
  teamAWins: number;
  teamBWins: number;
  gamesPlayed: number;
  lastSweepWinnerId?: string;
  lastSweepDayIndex?: number;
}

export interface RivalryLedger {
  starDepartures: RivalryStarDeparture[];
  playoffMeetings: RivalryPlayoffMeeting[];
  seasonSeries: Record<string, RivalrySeasonSeriesRecord>;
}

export interface LeagueWireState {
  items: LeagueWireItem[];
  incomingOffers: IncomingTradeOffer[];
  interviews: InsiderInterview[];
  powerRankingsHistory: PowerRankingsEdition[];
  lastPowerRankingRanks: Record<string, number>;
  gamesSincePowerRankings: number;
  gamesSinceTradeOffer: number;
  nextTradeOfferGap: number;
  gamesSinceInterview: number;
  nextInterviewGap: number;
  gamesSinceBlockbuster: number;
  nextBlockbusterGap: number;
  activeUrgentOfferId: string | null;
  activeInterviewId: string | null;
  tradeDeadlineAnnouncedYear?: number | null;
  lastGameMomentDayIndex?: number;
  nextGameMomentGap?: number;
  lastGameMomentCategory?: GameMomentCategory | null;
  lastSuperstarInjuryDayIndex?: number;
  superstarInjuryCountThisSeason?: number;
  announcedMilestoneKeys?: string[];
  draftRecapAnnouncedYear?: number | null;
  readInboxAlertIds?: string[];
  injuryReturnNotifications?: InjuryReturnNotification[];
  expiringContractsNotifications?: ExpiringContractsNotification[];
  rivalry?: RivalryLedger;
}

// ============================================================================
// LIVE GAME DAY ENGINE TYPES
// ============================================================================

export type PlayResultCode =
  | 'SO'
  | 'BB'
  | 'HBP'
  | '1B'
  | '2B'
  | '3B'
  | 'HR'
  | 'OUT'
  | 'FC'
  | 'GIDP'
  | 'SF'
  | 'ERR'
  | 'SB'
  | 'CS'
  | 'SUB';

export type FatigueStatus = 'Fresh' | 'Solid' | 'Tiring' | 'Exhausted';

export interface HitZone {
  x: number; // SVG 0..460
  y: number; // SVG 0..390
  kind:
    | 'grounder'
    | 'liner'
    | 'lineout'
    | 'fly'
    | 'homer'
    | 'strikeout'
    | 'walk'
    | 'steal';
  label: string;
  sprayAngleDeg?: number;
  distanceFt?: number;
  wallDistanceFt?: number;
}

export interface LiveRunner {
  playerId: string;
  name: string;
  shortName: string;
  speed: number;
  lineIndex: number;
  responsiblePitcherId?: string | null;
  reachedOnError?: boolean;
  isGhostRunner?: boolean;
}

export interface LiveMilestoneWatchItem {
  key: string;
  label: string;
  stat: 'HR' | 'H' | 'RBI' | 'W' | 'SO' | 'SV';
  mark: number;
}

export interface LiveMilestoneWatch {
  baseline: {
    HR?: number;
    H?: number;
    RBI?: number;
    W?: number;
    SO?: number;
    SV?: number;
    hitStreak?: number;
    gamesPlayedStreak?: number;
  };
  items: LiveMilestoneWatchItem[];
}

export interface PlayMilestoneEvent {
  key: string;
  playerId: string;
  playerName: string;
  stat: 'HR' | 'H' | 'RBI' | 'W' | 'SO' | 'SV';
  mark: number;
  label: string;
}

export interface LiveBatterLine {
  playerId: string;
  name: string;
  shortName: string;
  age: number;
  ethnicity: PlayerEthnicity;
  jerseyNumber: number;
  portraitSeed: number;
  position: Position;
  teamCode?: string;
  bats: 'R' | 'L' | 'S';
  contact: number;
  power: number;
  speed: number;
  pa: number;
  ab: number;
  r: number;
  h: number;
  singles: number;
  doubles: number;
  triples: number;
  hr: number;
  rbi: number;
  bb: number;
  hbp?: number;
  so: number;
  sf: number;
  sb: number;
  cs: number;
  tb?: number;
  e?: number;
  seasonAvg: string;
  seasonOps: string;
  seasonHr?: number;
  seasonH?: number;
  seasonAb?: number;
  seasonAvgNum?: number;
  defense?: number;
  stamina?: number;
  overall?: number;
  fanSentiment?: number;
  injuredDays?: number;
  injuryType?: string;
  milestoneWatch?: LiveMilestoneWatch;
}

export interface LiveBenchPlayer {
  playerId: string;
  name: string;
  shortName: string;
  age: number;
  ethnicity: PlayerEthnicity;
  jerseyNumber: number;
  portraitSeed: number;
  position: Position;
  teamCode?: string;
  bats: 'R' | 'L' | 'S';
  contact: number;
  power: number;
  speed: number;
  defense: number;
  stamina: number;
  overall: number;
  potential: number;
  seasonAvg: string;
  seasonOps: string;
  seasonHr?: number;
  seasonH?: number;
  seasonAb: number;
  seasonAvgNum: number;
  fanSentiment: number;
  used: boolean;
  milestoneWatch?: LiveMilestoneWatch;
}

export interface LivePitcherLine {
  playerId: string;
  name: string;
  shortName: string;
  age: number;
  ethnicity: PlayerEthnicity;
  jerseyNumber: number;
  portraitSeed: number;
  role: PlayerRole;
  teamCode?: string;
  throws: 'R' | 'L';
  velocity: number;
  control: number;
  movement?: number;
  stamina: number;
  defense?: number;
  overall?: number;
  isStarter: boolean;
  outs: number;
  h: number;
  r: number;
  er: number;
  bb: number;
  so: number;
  hr: number;
  abAllowed?: number;
  battersFaced: number;
  pitchesThrown: number;
  strikes: number;
  balls: number;
  pitchBudget: number;
  fatiguePct: number; // 0..100+
  fatigueStatus: FatigueStatus;
  decision: 'W' | 'L' | 'SV' | '';
  enteredInSaveSituation?: boolean;
  blownSave?: boolean;
  qualityStart?: boolean;
  inheritedRunners?: number;
  inheritedRunnersScored?: number;
  e?: number;
  seasonEra: string;
  seasonEr?: number;
  seasonOuts?: number;
  fanSentiment?: number;
  restDays?: number;
  startingBullpenStamina?: number; // 0..100 carryover stamina when entering from bullpen
  consecutiveDaysPitched?: number;
  inningRunsAllowed?: number; // runs allowed in the current half-inning (for mid-inning meltdown hooks)
  inningBaserunnersAllowed?: number; // H + BB + HBP allowed in the current half-inning
  injuredDays?: number;
  injuryType?: string;
  milestoneWatch?: LiveMilestoneWatch;
}

export interface BullpenOption {
  playerId: string;
  name: string;
  age: number;
  ethnicity: PlayerEthnicity;
  jerseyNumber: number;
  portraitSeed: number;
  role: PlayerRole;
  teamCode?: string;
  throws: 'R' | 'L';
  velocity: number;
  control: number;
  movement?: number;
  stamina: number;
  defense?: number;
  bullpenStamina: number; // 0..100 persistent carryover bullpen freshness
  consecutiveDaysPitched: number;
  lastOutingPitches: number;
  recentPitches3d: number;
  overall: number;
  restDays: number;
  seasonEra: string;
  seasonEr?: number;
  seasonOuts?: number;
  used: boolean;
  injuredDays?: number;
  injuryType?: string;
  milestoneWatch?: LiveMilestoneWatch;
}

export type BigMomentKind =
  | 'WALK_OFF'
  | 'MILESTONE'
  | 'GRAND_SLAM'
  | 'HOME_RUN'
  | 'TEN_STRIKEOUTS'
  | 'HIGH_PRESSURE_K';

export interface PlayBigMomentContext {
  preInning: number;
  preIsTop: boolean;
  preAwayRuns: number;
  preHomeRuns: number;
  preOuts: number;
  preBases: [boolean, boolean, boolean];
  batterId: string;
  pitcherId: string;
  prePitcherSo: number;
  postPitcherSo: number;
  hrDistanceFt?: number;
}

export interface BigMomentAlert {
  id: string;
  kind: BigMomentKind;
  categoryLabel: string;
  exclamation: string;
  subtext: string;
  playId: number;
}

export type BatContactQuality = 'weak' | 'solid' | 'extra_base' | 'home_run';

export interface PlayByPlayEntry {
  id: number;
  inning: number;
  isTop: boolean;
  outsAfter: number;
  batterName: string;
  pitcherName: string;
  resultCode: PlayResultCode;
  batContactQuality?: BatContactQuality;
  description: string;
  pitchesInPa: number;
  isFirstPitchPlay?: boolean;
  pitcherTotalPitches: number;
  runsScored: number;
  awayScoreAfter: number;
  homeScoreAfter: number;
  isScoringPlay: boolean;
  isWalkOff?: boolean;
  hitZone?: HitZone;
  crowdReaction?:
    | 'boo_light'
    | 'boo_heavy'
    | 'cheer_rally'
    | 'cheer_homer'
    | 'cheer_fan_favorite';
  crowdReactionTag?: string;
  bigMomentContext?: PlayBigMomentContext;
  milestoneEvent?: PlayMilestoneEvent;
}

export interface LiveFielderInfo {
  position: FieldPosition;
  playerId: string;
  name: string;
  shortName: string;
  lastName: string;
  naturalPosition: Position;
  baseDefense: number;
  effectiveDefense: number;
  penaltyPct: number;
  errorRatePenalty: number;
  status: DefensiveFitStatus;
}

export interface LiveTeamDefenseSnapshot {
  teamEffectiveDefense: number;
  babipModifier: number;
  errorRateTotal: number;
  penalizedCount: number;
  fielders: Record<FieldPosition, LiveFielderInfo>;
}

export interface LiveGameState {
  gameId: string;
  dayIndex: number;
  dateStr: string;
  ballpark: string;
  parkFactors?: ParkFactors;
  isPostseason: boolean;
  isAllStar: boolean;
  seriesLabel?: string;
  gameNumberInSeries?: number;
  attendance?: number;
  stadiumCapacity?: number;
  attendancePct?: number;
  awayTeam: {
    id: string;
    city: string;
    mascot: string;
    code: string;
    primaryColor: string;
    secondaryColor: string;
    wins: number;
    losses: number;
  };
  homeTeam: {
    id: string;
    city: string;
    mascot: string;
    code: string;
    primaryColor: string;
    secondaryColor: string;
    wins: number;
    losses: number;
  };
  userControlsSide: 'AWAY' | 'HOME' | 'BOTH' | 'NONE';
  inning: number;
  isTop: boolean;
  outs: number;
  inningErrorOuts?: number;
  bases: [LiveRunner | null, LiveRunner | null, LiveRunner | null]; // [1B, 2B, 3B]
  awayInnings: number[];
  homeInnings: number[];
  awayRuns: number;
  homeRuns: number;
  awayHits: number;
  homeHits: number;
  awayErrors: number;
  homeErrors: number;
  awayBatIdx: number;
  homeBatIdx: number;
  awayBatLines: LiveBatterLine[];
  homeBatLines: LiveBatterLine[];
  awayPitchLines: LivePitcherLine[];
  homePitchLines: LivePitcherLine[];
  /** Transient per-game batter appearance counts vs. current away pitcher (reset on pitching change) */
  awayPitcherFacedCounts?: Record<string, number>;
  /** Transient per-game batter appearance counts vs. current home pitcher (reset on pitching change) */
  homePitcherFacedCounts?: Record<string, number>;
  awayBullpen: BullpenOption[];
  homeBullpen: BullpenOption[];
  awayBench?: LiveBenchPlayer[];
  homeBench?: LiveBenchPlayer[];
  awayExitedBatters?: LiveBatterLine[];
  homeExitedBatters?: LiveBatterLine[];
  awayDefSubInning?: number;
  homeDefSubInning?: number;
  awayBlowoutSubbed?: boolean;
  homeBlowoutSubbed?: boolean;
  awayPinchRan?: boolean;
  homePinchRan?: boolean;
  awayStaffGrades?: {
    manager: number;
    hittingCoach: number;
    pitchingCoach: number;
  };
  homeStaffGrades?: {
    manager: number;
    hittingCoach: number;
    pitchingCoach: number;
  };
  homeManagerInfo?: {
    name: string;
    fanSentiment: number;
  };
  awayDefense?: LiveTeamDefenseSnapshot;
  homeDefense?: LiveTeamDefenseSnapshot;
  leadTeam: 'AWAY' | 'HOME' | 'TIE';
  winningPitcherIdx: {side: 'AWAY' | 'HOME'; idx: number} | null;
  losingPitcherIdx: {side: 'AWAY' | 'HOME'; idx: number} | null;
  isWalkOff: boolean;
  isComplete: boolean;
  committed: boolean;
  preGameLineupConfirmed?: boolean;
  playCounter: number;
  playLog: PlayByPlayEntry[];
  scoringPlays: string[];
  lastHitZone: HitZone | null;
  lastBannerText: string;
  lastBannerTone: 'neutral' | 'emerald' | 'crimson' | 'gold';
  playerOfTheGame?: PlayerOfTheGameSummary;
  celebratedMilestoneKeys?: string[];
}
