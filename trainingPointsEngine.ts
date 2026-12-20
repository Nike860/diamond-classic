import type {
  AnyTaskId,
  DailyTaskEntry,
  DailyTaskId,
  ScopedTaskEntry,
  SeasonState,
  SeasonTaskId,
  TaskScope,
  TrainingPointLogEntry,
  TrainingPointsDailyState,
  TrainingPointsScopedState,
  TrainingPointsState,
  WeeklyTaskId,
} from './baseballTypes';

// ============================================================================
// TRAINING POINTS (TP) & DAILY / WEEKLY / SEASON TASKS CONFIGURATION
// (Type-only imports from game files to guarantee zero circular imports.)
// ============================================================================

export const TP_CONFIG = {
  startBalance: 150,
  maxLogEntries: 30,
  upgradeCostsTP: [500, 850, 1350, 2000] as readonly [number, number, number, number],
  gainBands: {
    below65: {min: 6, max: 12},
    from65To84: {min: 4, max: 8},
    from85Up: {min: 2, max: 5},
  },
  hireCostBase: 250,
  hireCostPerGrade: 7,
  hireCostPerLevelStep: 50,
  refreshCostTP: 800,
  tasks: {
    PLAY_GAMES: {
      min: 5,
      max: 10,
      tpPerUnit: 10,
      labelTemplate: 'Play {n} games',
    },
    HOME_RUNS: {
      min: 10,
      max: 20,
      tpPerUnit: 2,
      labelTemplate: 'Hit {n} home runs',
    },
    STRIKEOUTS: {
      min: 20,
      max: 60,
      tpPerUnit: 1.5,
      labelTemplate: 'Get {n} strikeouts',
    },
  },
  weekly: {
    gameDaysWindow: 56, // used only in 'GAME_DAYS' mode
    tasks: {
      W_WINS: {
        min: 15,
        max: 25,
        tpPerUnit: 10,
        labelTemplate: 'Win {n} games',
      },
      W_HOME_RUNS: {
        min: 40,
        max: 70,
        tpPerUnit: 2,
        labelTemplate: 'Hit {n} home runs',
      },
      W_STRIKEOUTS: {
        min: 120,
        max: 200,
        tpPerUnit: 1.5,
        labelTemplate: 'Get {n} strikeouts',
      },
      W_DAILY_ALL_DAYS: {
        min: 3,
        max: 5,
        tpPerUnit: 60,
        labelTemplate: 'Complete all daily tasks on {n} days',
      },
    },
  },
  season: {
    tasks: {
      S_WINS: {
        min: 80,
        max: 95,
        tpPerUnit: 12,
        labelTemplate: 'Win {n} games',
      },
      S_HOME_RUNS: {
        min: 170,
        max: 230,
        tpPerUnit: 3,
        labelTemplate: 'Hit {n} home runs',
      },
      S_STRIKEOUTS: {
        min: 1250,
        max: 1550,
        tpPerUnit: 0.5,
        labelTemplate: 'Get {n} strikeouts',
      },
    },
    milestones: {
      S_PLAYOFFS: {rewardTP: 750, label: 'Reach the postseason'},
      S_DIVISION: {rewardTP: 1000, label: 'Win your division'},
      S_CHAMPIONSHIP: {rewardTP: 3000, label: 'Win the championship'},
    },
  },
  loginBonusTP: 25,
  loginBonusTask: {
    label: 'Daily login bonus',
    target: 1,
  },
  completeAllBonusTP: 50,
  autoClaimAtReset: true,
  refresh: {
    mode: 'REAL_DAY' as 'REAL_DAY' | 'GAME_DAYS',
    gameDaysWindow: 14,
  },
} as const;

export function hireCostTP(grade: number, level: number): number {
  const safeGrade = Number.isFinite(grade) ? grade : 0;
  const safeLevel = Number.isFinite(level)
    ? Math.max(1, Math.min(5, Math.round(level)))
    : 1;
  return Math.round(
    TP_CONFIG.hireCostBase +
      TP_CONFIG.hireCostPerGrade * safeGrade +
      TP_CONFIG.hireCostPerLevelStep * (safeLevel - 1),
  );
}

export function refreshCostTP(_refreshesThisSeason?: number): number {
  return TP_CONFIG.refreshCostTP;
}

type GameDailyTaskId = Exclude<DailyTaskId, 'LOGIN_BONUS' | 'COMPLETE_ALL'>;
type NumericSeasonTaskId = 'S_WINS' | 'S_HOME_RUNS' | 'S_STRIKEOUTS';
type MilestoneSeasonTaskId = 'S_PLAYOFFS' | 'S_DIVISION' | 'S_CHAMPIONSHIP';

const GAME_DAILY_TASK_IDS: readonly GameDailyTaskId[] = [
  'PLAY_GAMES',
  'HOME_RUNS',
  'STRIKEOUTS',
];

const DAILY_TASK_IDS: readonly DailyTaskId[] = [
  'LOGIN_BONUS',
  ...GAME_DAILY_TASK_IDS,
  'COMPLETE_ALL',
];

const LEGACY_FOUR_TASK_IDS: readonly DailyTaskId[] = [
  ...GAME_DAILY_TASK_IDS,
  'COMPLETE_ALL',
];

const WEEKLY_TASK_IDS: readonly WeeklyTaskId[] = [
  'W_WINS',
  'W_HOME_RUNS',
  'W_STRIKEOUTS',
  'W_DAILY_ALL_DAYS',
];

const NUMERIC_SEASON_TASK_IDS: readonly NumericSeasonTaskId[] = [
  'S_WINS',
  'S_HOME_RUNS',
  'S_STRIKEOUTS',
];

const MILESTONE_SEASON_TASK_IDS: readonly MilestoneSeasonTaskId[] = [
  'S_PLAYOFFS',
  'S_DIVISION',
  'S_CHAMPIONSHIP',
];

const SEASON_TASK_IDS: readonly SeasonTaskId[] = [
  ...NUMERIC_SEASON_TASK_IDS,
  ...MILESTONE_SEASON_TASK_IDS,
];

const GAME_DAILY_TASK_ID_SET = new Set<string>(GAME_DAILY_TASK_IDS);
const DAILY_TASK_ID_SET = new Set<string>(DAILY_TASK_IDS);
const LEGACY_FOUR_TASK_ID_SET = new Set<string>(LEGACY_FOUR_TASK_IDS);
const WEEKLY_TASK_ID_SET = new Set<string>(WEEKLY_TASK_IDS);
const SEASON_TASK_ID_SET = new Set<string>(SEASON_TASK_IDS);

export interface ScopedTaskViewItem<TId extends string = string> {
  id: TId;
  label: string;
  target: number;
  progress: number;
  rewardTP: number;
  completed: boolean;
  claimed: boolean;
  claimable: boolean;
  pct: number;
}

export type DailyTaskViewItem = ScopedTaskViewItem<DailyTaskId>;

export interface ScopedTasksView<TId extends string = string> {
  scope: TaskScope;
  key: string;
  resetLabel: string;
  isStale: boolean;
  tasks: Array<ScopedTaskViewItem<TId>>;
  claimableCount: number;
}

export interface DailyTasksView {
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  refreshesThisSeason: number;
  refreshMode: 'REAL_DAY' | 'GAME_DAYS';
  dayKey: string;
  resetLabel: string;
  isStale: boolean;
  tasks: DailyTaskViewItem[];
  claimableCount: number;
  recentLog: TrainingPointLogEntry[];
}

export interface AllTasksView {
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  refreshesThisSeason: number;
  refreshMode: 'REAL_DAY' | 'GAME_DAYS';
  totalClaimableCount: number;
  claimableByScope: Record<TaskScope, number>;
  scopes: {
    DAILY: ScopedTasksView<DailyTaskId>;
    WEEKLY: ScopedTasksView<WeeklyTaskId>;
    SEASON: ScopedTasksView<SeasonTaskId>;
  };
  recentLog: TrainingPointLogEntry[];
}

export interface ClaimDailyTaskResult {
  ok: boolean;
  amount: number;
  message: string;
}

// ============================================================================
// INTERNAL SANITIZATION, LABEL & KEY HELPERS
// ============================================================================

function toNonNegativeInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.round(value));
}

function isPitcherRole(role: unknown): boolean {
  return role === 'SP' || role === 'RP' || role === 'CL';
}

function formatDailyTaskLabel(id: DailyTaskId, target: number): string {
  if (id === 'LOGIN_BONUS') {
    return TP_CONFIG.loginBonusTask.label;
  }
  if (id === 'COMPLETE_ALL') {
    return 'Complete all daily tasks';
  }
  return TP_CONFIG.tasks[id].labelTemplate.replace('{n}', String(target));
}

function formatWeeklyTaskLabel(id: WeeklyTaskId, target: number): string {
  return TP_CONFIG.weekly.tasks[id].labelTemplate.replace('{n}', String(target));
}

function formatSeasonTaskLabel(id: SeasonTaskId, target: number): string {
  if (
    id === 'S_PLAYOFFS' ||
    id === 'S_DIVISION' ||
    id === 'S_CHAMPIONSHIP'
  ) {
    return TP_CONFIG.season.milestones[id].label;
  }
  return TP_CONFIG.season.tasks[id].labelTemplate.replace('{n}', String(target));
}

function formatTaskLabelByScope(
  scope: TaskScope,
  id: AnyTaskId,
  target: number,
): string {
  if (scope === 'DAILY') {
    return formatDailyTaskLabel(id as DailyTaskId, target);
  }
  if (scope === 'WEEKLY') {
    return formatWeeklyTaskLabel(id as WeeklyTaskId, target);
  }
  return formatSeasonTaskLabel(id as SeasonTaskId, target);
}

function computeDailyRewardTP(id: DailyTaskId, target: number): number {
  if (id === 'LOGIN_BONUS') return TP_CONFIG.loginBonusTP;
  if (id === 'COMPLETE_ALL') return TP_CONFIG.completeAllBonusTP;
  return Math.round(target * TP_CONFIG.tasks[id].tpPerUnit);
}

function computeWeeklyRewardTP(id: WeeklyTaskId, target: number): number {
  return Math.round(target * TP_CONFIG.weekly.tasks[id].tpPerUnit);
}

function computeSeasonRewardTP(id: SeasonTaskId, target: number): number {
  if (
    id === 'S_PLAYOFFS' ||
    id === 'S_DIVISION' ||
    id === 'S_CHAMPIONSHIP'
  ) {
    return TP_CONFIG.season.milestones[id].rewardTP;
  }
  return Math.round(target * TP_CONFIG.season.tasks[id].tpPerUnit);
}

function getLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeCurrentDayKey(
  state: Pick<SeasonState, 'year' | 'currentDayIndex'>,
  now: Date = new Date(),
): string {
  if (TP_CONFIG.refresh.mode === 'GAME_DAYS') {
    const windowDays = Math.max(1, Math.floor(TP_CONFIG.refresh.gameDaysWindow));
    const dayIdx = Math.max(0, Math.floor(state.currentDayIndex ?? 0));
    const bucket = Math.floor(dayIdx / windowDays);
    return `${state.year}-${bucket}`;
  }
  return getLocalDateKey(now);
}

export function getCurrentWeeklyKey(
  state: Pick<SeasonState, 'year' | 'currentDayIndex'>,
  now: Date = new Date(),
): string {
  if (TP_CONFIG.refresh.mode === 'GAME_DAYS') {
    const windowDays = Math.max(1, Math.floor(TP_CONFIG.weekly.gameDaysWindow));
    const dayIdx = Math.max(0, Math.floor(state.currentDayIndex ?? 0));
    return `${state.year}-w${Math.floor(dayIdx / windowDays)}`;
  }
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = monday.getDay();
  const daysSinceMonday = (dow + 6) % 7;
  monday.setDate(monday.getDate() - daysSinceMonday);
  return getLocalDateKey(monday);
}

export function getCurrentSeasonKey(state: Pick<SeasonState, 'year'>): string {
  return String(state.year);
}

function computeDailyResetLabel(
  state: Pick<SeasonState, 'currentDayIndex'>,
  now: Date = new Date(),
): string {
  if (TP_CONFIG.refresh.mode === 'GAME_DAYS') {
    const windowDays = Math.max(1, Math.floor(TP_CONFIG.refresh.gameDaysWindow));
    const dayIdx = Math.max(0, Math.floor(state.currentDayIndex ?? 0));
    const remainder = dayIdx % windowDays;
    const daysRemaining = windowDays - remainder;
    return `Resets in ${daysRemaining} game days`;
  }
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0,
  );
  const diffMs = Math.max(0, nextMidnight.getTime() - now.getTime());
  const totalMinutes = Math.ceil(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  return `Resets in ${hh}:${mm}`;
}

function computeWeeklyResetLabel(
  state: Pick<SeasonState, 'currentDayIndex'>,
  now: Date = new Date(),
): string {
  if (TP_CONFIG.refresh.mode === 'GAME_DAYS') {
    const windowDays = Math.max(1, Math.floor(TP_CONFIG.weekly.gameDaysWindow));
    const dayIdx = Math.max(0, Math.floor(state.currentDayIndex ?? 0));
    const remainder = dayIdx % windowDays;
    const daysRemaining = windowDays - remainder;
    return `Resets in ${daysRemaining} game days`;
  }
  const dow = now.getDay();
  const daysSinceMonday = (dow + 6) % 7;
  const nextMonday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + (7 - daysSinceMonday),
    0,
    0,
    0,
    0,
  );
  const diffMs = Math.max(0, nextMonday.getTime() - now.getTime());
  const totalMinutes = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const remMinutes = totalMinutes - days * 60 * 24;
  const hours = Math.floor(remMinutes / 60);
  const minutes = remMinutes % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  return `Resets in ${days}d ${hh}:${mm}`;
}

function computeSeasonResetLabel(): string {
  return 'Ends with the season';
}

function isValidRawTaskEntryWithSet<TId extends string>(
  item: unknown,
  allowedSet: Set<string>,
): item is Omit<ScopedTaskEntry<TId>, 'claimed'> & {claimed?: boolean} {
  if (!item || typeof item !== 'object') return false;
  const entry = item as Partial<ScopedTaskEntry<TId>>;
  if (typeof entry.id !== 'string' || !allowedSet.has(entry.id)) {
    return false;
  }
  if (
    typeof entry.target !== 'number' ||
    !Number.isFinite(entry.target) ||
    entry.target <= 0
  ) {
    return false;
  }
  if (
    typeof entry.progress !== 'number' ||
    !Number.isFinite(entry.progress) ||
    entry.progress < 0
  ) {
    return false;
  }
  if (
    typeof entry.rewardTP !== 'number' ||
    !Number.isFinite(entry.rewardTP) ||
    entry.rewardTP < 0
  ) {
    return false;
  }
  if (typeof entry.completed !== 'boolean') {
    return false;
  }
  if (entry.claimed !== undefined && typeof entry.claimed !== 'boolean') {
    return false;
  }
  return true;
}

function matchesExactIdSet<TId extends string>(
  tasks: unknown,
  allowedIds: Set<string>,
): tasks is Array<Omit<ScopedTaskEntry<TId>, 'claimed'> & {claimed?: boolean}> {
  if (!Array.isArray(tasks) || tasks.length !== allowedIds.size) {
    return false;
  }
  const seen = new Set<string>();
  for (const item of tasks) {
    if (!isValidRawTaskEntryWithSet<TId>(item, allowedIds)) return false;
    if (!allowedIds.has(item.id)) return false;
    if (seen.has(item.id)) return false;
    seen.add(item.id);
  }
  return seen.size === allowedIds.size;
}

function hasExactValidScopedTasks<TId extends string>(
  tasks: unknown,
  allowedIds: Set<string>,
): tasks is Array<ScopedTaskEntry<TId>> {
  if (!Array.isArray(tasks) || tasks.length !== allowedIds.size) {
    return false;
  }
  const seen = new Set<string>();
  for (const item of tasks) {
    if (!isValidRawTaskEntryWithSet<TId>(item, allowedIds)) return false;
    if (typeof item.claimed !== 'boolean') return false;
    if (seen.has(item.id)) return false;
    seen.add(item.id);
  }
  return seen.size === allowedIds.size;
}

function sanitizeLog(rawLog: unknown): TrainingPointLogEntry[] {
  if (!Array.isArray(rawLog)) return [];
  const cleaned: TrainingPointLogEntry[] = [];
  for (const entry of rawLog) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Partial<TrainingPointLogEntry>;
    if (typeof rec.label !== 'string') continue;
    if (typeof rec.delta !== 'number' || !Number.isFinite(rec.delta)) continue;
    if (typeof rec.at !== 'string') continue;
    cleaned.push({
      label: rec.label,
      delta: Math.round(rec.delta),
      at: rec.at,
    });
    if (cleaned.length >= TP_CONFIG.maxLogEntries) break;
  }
  return cleaned;
}

function sanitizeDailyState(
  rawDaily: unknown,
): TrainingPointsDailyState | undefined {
  if (!rawDaily || typeof rawDaily !== 'object') return undefined;
  const rec = rawDaily as {dayKey?: unknown; tasks?: unknown};
  if (typeof rec.dayKey !== 'string' || !rec.dayKey.trim()) return undefined;

  const isFiveTask = matchesExactIdSet<DailyTaskId>(
    rec.tasks,
    DAILY_TASK_ID_SET,
  );
  const isLegacyFourTask =
    !isFiveTask &&
    matchesExactIdSet<DailyTaskId>(rec.tasks, LEGACY_FOUR_TASK_ID_SET);
  const isLegacyThreeTask =
    !isFiveTask &&
    !isLegacyFourTask &&
    matchesExactIdSet<DailyTaskId>(rec.tasks, GAME_DAILY_TASK_ID_SET);
  if (!isFiveTask && !isLegacyFourTask && !isLegacyThreeTask) {
    return undefined;
  }

  const byId = new Map<DailyTaskId, DailyTaskEntry>();
  for (const t of rec.tasks as Array<
    Omit<DailyTaskEntry, 'claimed'> & {claimed?: boolean}
  >) {
    const target = Math.max(1, Math.floor(t.target));
    const progress = Math.max(0, Math.min(target, Math.floor(t.progress)));
    const completed = Boolean(t.completed) || progress >= target;
    const claimed = typeof t.claimed === 'boolean' ? t.claimed : completed;
    byId.set(t.id, {
      id: t.id,
      target,
      progress: completed ? target : progress,
      rewardTP: Math.max(0, Math.round(t.rewardTP)),
      completed,
      claimed,
    });
  }

  // 1. LOGIN_BONUS always FIRST
  const existingLogin = byId.get('LOGIN_BONUS');
  const loginTask: DailyTaskEntry = existingLogin
    ? {
        id: 'LOGIN_BONUS',
        target: TP_CONFIG.loginBonusTask.target,
        progress: existingLogin.completed ? 1 : 0,
        rewardTP:
          existingLogin.rewardTP > 0
            ? Math.round(existingLogin.rewardTP)
            : TP_CONFIG.loginBonusTP,
        completed: existingLogin.completed,
        claimed: existingLogin.claimed,
      }
    : {
        id: 'LOGIN_BONUS',
        target: TP_CONFIG.loginBonusTask.target,
        progress: 0,
        rewardTP: TP_CONFIG.loginBonusTP,
        completed: false,
        claimed: false,
      };

  const ordered: DailyTaskEntry[] = [loginTask];
  let gameCompletedCount = 0;
  for (const id of GAME_DAILY_TASK_IDS) {
    const entry = byId.get(id);
    if (!entry) return undefined;
    if (entry.completed) gameCompletedCount += 1;
    ordered.push(entry);
  }

  // COMPLETE_ALL counts ONLY PLAY_GAMES, HOME_RUNS, STRIKEOUTS (never LOGIN_BONUS)
  const existingCompleteAll = byId.get('COMPLETE_ALL');
  if ((isFiveTask || isLegacyFourTask) && existingCompleteAll) {
    ordered.push({
      id: 'COMPLETE_ALL',
      target: GAME_DAILY_TASK_IDS.length,
      progress: Math.min(GAME_DAILY_TASK_IDS.length, gameCompletedCount),
      rewardTP:
        existingCompleteAll.rewardTP > 0
          ? Math.round(existingCompleteAll.rewardTP)
          : TP_CONFIG.completeAllBonusTP,
      completed: existingCompleteAll.completed,
      claimed: existingCompleteAll.claimed,
    });
  } else {
    const allDone = gameCompletedCount >= GAME_DAILY_TASK_IDS.length;
    ordered.push({
      id: 'COMPLETE_ALL',
      target: GAME_DAILY_TASK_IDS.length,
      progress: Math.min(GAME_DAILY_TASK_IDS.length, gameCompletedCount),
      rewardTP: TP_CONFIG.completeAllBonusTP,
      completed: allDone,
      claimed: allDone,
    });
  }

  return {
    dayKey: rec.dayKey,
    tasks: ordered,
  };
}

/**
 * Strictly drops any unknown or removed task IDs (including any legacy
 * weekly/season complete-all bonus entries) without paying anything for them.
 */
function sanitizeScopedState<TId extends string>(
  rawScoped: unknown,
  orderedIds: readonly TId[],
  allowedIdSet: Set<string>,
): TrainingPointsScopedState<TId> | undefined {
  if (!rawScoped || typeof rawScoped !== 'object') return undefined;
  const rec = rawScoped as {key?: unknown; tasks?: unknown};
  if (typeof rec.key !== 'string' || !rec.key.trim()) return undefined;
  if (!Array.isArray(rec.tasks)) return undefined;

  const filtered = rec.tasks.filter((item) =>
    isValidRawTaskEntryWithSet<TId>(item, allowedIdSet),
  ) as Array<Omit<ScopedTaskEntry<TId>, 'claimed'> & {claimed?: boolean}>;

  if (!matchesExactIdSet<TId>(filtered, allowedIdSet)) {
    return undefined;
  }

  const byId = new Map<TId, ScopedTaskEntry<TId>>();
  for (const t of filtered) {
    const target = Math.max(1, Math.floor(t.target));
    const progress = Math.max(0, Math.min(target, Math.floor(t.progress)));
    const completed = Boolean(t.completed) || progress >= target;
    const claimed = typeof t.claimed === 'boolean' ? t.claimed : completed;
    byId.set(t.id, {
      id: t.id,
      target,
      progress: completed ? target : progress,
      rewardTP: Math.max(0, Math.round(t.rewardTP)),
      completed,
      claimed,
    });
  }

  const ordered: Array<ScopedTaskEntry<TId>> = [];
  for (const id of orderedIds) {
    const entry = byId.get(id);
    if (!entry) return undefined;
    ordered.push(entry);
  }

  return {
    key: rec.key,
    tasks: ordered,
  };
}

function sanitizeWeeklyState(
  rawWeekly: unknown,
): TrainingPointsScopedState<WeeklyTaskId> | undefined {
  return sanitizeScopedState<WeeklyTaskId>(
    rawWeekly,
    WEEKLY_TASK_IDS,
    WEEKLY_TASK_ID_SET,
  );
}

function sanitizeSeasonState(
  rawSeason: unknown,
): TrainingPointsScopedState<SeasonTaskId> | undefined {
  return sanitizeScopedState<SeasonTaskId>(
    rawSeason,
    SEASON_TASK_IDS,
    SEASON_TASK_ID_SET,
  );
}

function rollTarget(min: number, max: number): number {
  const span = Math.max(1, max - min + 1);
  return min + Math.floor(Math.random() * span);
}

function createFreshDailyTasks(dayKey: string): TrainingPointsDailyState {
  const loginTask: DailyTaskEntry = {
    id: 'LOGIN_BONUS',
    target: TP_CONFIG.loginBonusTask.target,
    progress: 0,
    rewardTP: TP_CONFIG.loginBonusTP,
    completed: false,
    claimed: false,
  };
  const gameTasks: DailyTaskEntry[] = GAME_DAILY_TASK_IDS.map((id) => {
    const spec = TP_CONFIG.tasks[id];
    const target = rollTarget(spec.min, spec.max);
    return {
      id,
      target,
      progress: 0,
      rewardTP: computeDailyRewardTP(id, target),
      completed: false,
      claimed: false,
    };
  });
  return {
    dayKey,
    tasks: [
      loginTask,
      ...gameTasks,
      {
        id: 'COMPLETE_ALL',
        target: GAME_DAILY_TASK_IDS.length,
        progress: 0,
        rewardTP: TP_CONFIG.completeAllBonusTP,
        completed: false,
        claimed: false,
      },
    ],
  };
}

function createFreshWeeklyTasks(
  key: string,
): TrainingPointsScopedState<WeeklyTaskId> {
  const tasks: Array<ScopedTaskEntry<WeeklyTaskId>> = WEEKLY_TASK_IDS.map(
    (id) => {
      const spec = TP_CONFIG.weekly.tasks[id];
      const target = rollTarget(spec.min, spec.max);
      return {
        id,
        target,
        progress: 0,
        rewardTP: computeWeeklyRewardTP(id, target),
        completed: false,
        claimed: false,
      };
    },
  );
  return {key, tasks};
}

function readMidSeasonUserTotals(state: SeasonState): {
  wins: number;
  homeRuns: number;
  strikeouts: number;
} {
  const userTeam = state.teams?.[state.userTeamId];
  if (!userTeam) {
    return {wins: 0, homeRuns: 0, strikeouts: 0};
  }
  const wins = Math.max(0, Math.floor(userTeam.wins ?? 0));
  let homeRuns = 0;
  let strikeouts = 0;
  for (const player of userTeam.roster ?? []) {
    if (!player) continue;
    if (isPitcherRole(player.role)) {
      strikeouts += Math.max(0, Math.floor(player.pitching?.so ?? 0));
    } else {
      homeRuns += Math.max(0, Math.floor(player.batting?.hr ?? 0));
    }
  }
  return {wins, homeRuns, strikeouts};
}

function createFreshSeasonTasks(
  key: string,
  seedTotals?: {wins: number; homeRuns: number; strikeouts: number},
): TrainingPointsScopedState<SeasonTaskId> {
  const numericTasks: Array<ScopedTaskEntry<SeasonTaskId>> =
    NUMERIC_SEASON_TASK_IDS.map((id) => {
      const spec = TP_CONFIG.season.tasks[id];
      const target = rollTarget(spec.min, spec.max);
      const rawSeed = seedTotals
        ? id === 'S_WINS'
          ? seedTotals.wins
          : id === 'S_HOME_RUNS'
            ? seedTotals.homeRuns
            : seedTotals.strikeouts
        : 0;
      const progress = Math.max(0, Math.min(target, Math.floor(rawSeed)));
      const completed = progress >= target;
      return {
        id,
        target,
        progress,
        rewardTP: computeSeasonRewardTP(id, target),
        completed,
        claimed: false,
      };
    });

  const milestoneTasks: Array<ScopedTaskEntry<SeasonTaskId>> =
    MILESTONE_SEASON_TASK_IDS.map((id) => ({
      id,
      target: 1,
      progress: 0,
      rewardTP: computeSeasonRewardTP(id, 1),
      completed: false,
      claimed: false,
    }));

  return {key, tasks: [...numericTasks, ...milestoneTasks]};
}

function buildDailyPreviewTasks(): DailyTaskEntry[] {
  const loginTask: DailyTaskEntry = {
    id: 'LOGIN_BONUS',
    target: TP_CONFIG.loginBonusTask.target,
    progress: 0,
    rewardTP: TP_CONFIG.loginBonusTP,
    completed: false,
    claimed: false,
  };
  const gameTasks: DailyTaskEntry[] = GAME_DAILY_TASK_IDS.map((id) => {
    const spec = TP_CONFIG.tasks[id];
    const target = Math.round((spec.min + spec.max) / 2);
    return {
      id,
      target,
      progress: 0,
      rewardTP: computeDailyRewardTP(id, target),
      completed: false,
      claimed: false,
    };
  });
  return [
    loginTask,
    ...gameTasks,
    {
      id: 'COMPLETE_ALL',
      target: GAME_DAILY_TASK_IDS.length,
      progress: 0,
      rewardTP: TP_CONFIG.completeAllBonusTP,
      completed: false,
      claimed: false,
    },
  ];
}

function buildWeeklyPreviewTasks(): Array<ScopedTaskEntry<WeeklyTaskId>> {
  return WEEKLY_TASK_IDS.map((id) => {
    const spec = TP_CONFIG.weekly.tasks[id];
    const target = Math.round((spec.min + spec.max) / 2);
    return {
      id,
      target,
      progress: 0,
      rewardTP: computeWeeklyRewardTP(id, target),
      completed: false,
      claimed: false,
    };
  });
}

function buildSeasonPreviewTasks(): Array<ScopedTaskEntry<SeasonTaskId>> {
  const numericTasks: Array<ScopedTaskEntry<SeasonTaskId>> =
    NUMERIC_SEASON_TASK_IDS.map((id) => {
      const spec = TP_CONFIG.season.tasks[id];
      const target = Math.round((spec.min + spec.max) / 2);
      return {
        id,
        target,
        progress: 0,
        rewardTP: computeSeasonRewardTP(id, target),
        completed: false,
        claimed: false,
      };
    });
  const milestoneTasks: Array<ScopedTaskEntry<SeasonTaskId>> =
    MILESTONE_SEASON_TASK_IDS.map((id) => ({
      id,
      target: 1,
      progress: 0,
      rewardTP: computeSeasonRewardTP(id, 1),
      completed: false,
      claimed: false,
    }));
  return [...numericTasks, ...milestoneTasks];
}

function toViewTask<TId extends AnyTaskId>(
  scope: TaskScope,
  entry: ScopedTaskEntry<TId>,
): ScopedTaskViewItem<TId> {
  const safeTarget = Math.max(1, Math.floor(entry.target));
  const safeProgress = Math.max(
    0,
    Math.min(safeTarget, Math.floor(entry.progress)),
  );
  const completed = Boolean(entry.completed) || safeProgress >= safeTarget;
  const claimed = Boolean(entry.claimed);
  return {
    id: entry.id,
    label: formatTaskLabelByScope(scope, entry.id, safeTarget),
    target: safeTarget,
    progress: completed ? safeTarget : safeProgress,
    rewardTP: Math.max(0, Math.round(entry.rewardTP)),
    completed,
    claimed,
    claimable: completed && !claimed,
    pct: Math.round((Math.min(safeProgress, safeTarget) / safeTarget) * 100),
  };
}

function getLiveScopeTasks(
  tp: TrainingPointsState | undefined,
  scope: TaskScope,
): Array<ScopedTaskEntry<AnyTaskId>> | undefined {
  if (!tp) return undefined;
  if (scope === 'DAILY') {
    return tp.daily?.tasks as Array<ScopedTaskEntry<AnyTaskId>> | undefined;
  }
  if (scope === 'WEEKLY') {
    return tp.weekly?.tasks as Array<ScopedTaskEntry<AnyTaskId>> | undefined;
  }
  return tp.season?.tasks as Array<ScopedTaskEntry<AnyTaskId>> | undefined;
}

function autoClaimOldScopeTasks<TId extends AnyTaskId>(
  state: SeasonState,
  scope: TaskScope,
  oldTasks: Array<ScopedTaskEntry<TId>>,
  allowedIdSet: Set<string>,
): void {
  if (!TP_CONFIG.autoClaimAtReset) return;
  const snapshot = [...oldTasks];
  for (const oldTask of snapshot) {
    if (!allowedIdSet.has(oldTask.id)) continue;
    if (!oldTask.completed || oldTask.claimed || oldTask.rewardTP <= 0) continue;
    const amount = Math.round(oldTask.rewardTP);
    if (amount <= 0) continue;
    const liveList = getLiveScopeTasks(state.trainingPoints, scope);
    const liveTask = liveList?.find((t) => t.id === oldTask.id);
    if (!liveTask || liveTask.claimed) continue;
    liveTask.claimed = true;
    const label = formatTaskLabelByScope(scope, oldTask.id, oldTask.target);
    awardTrainingPoints(
      state,
      amount,
      `Auto-claimed: ${label} (+${amount} TP)`,
    );
  }
}

// ============================================================================
// PUBLIC API
// ============================================================================

export function ensureTrainingPoints(state: SeasonState): TrainingPointsState {
  const existing = state.trainingPoints as unknown;
  if (!existing || typeof existing !== 'object' || Array.isArray(existing)) {
    const fresh: TrainingPointsState = {
      balance: TP_CONFIG.startBalance,
      lifetimeEarned: 0,
      lifetimeSpent: 0,
      refreshesThisSeason: 0,
      log: [],
    };
    state.trainingPoints = fresh;
    return fresh;
  }

  const raw = existing as Record<string, unknown>;
  const sanitizedDaily = sanitizeDailyState(raw.daily);
  const sanitizedWeekly = sanitizeWeeklyState(raw.weekly);
  const sanitizedSeason = sanitizeSeasonState(raw.season);
  const sanitized: TrainingPointsState = {
    balance: toNonNegativeInt(raw.balance, TP_CONFIG.startBalance),
    lifetimeEarned: toNonNegativeInt(raw.lifetimeEarned, 0),
    lifetimeSpent: toNonNegativeInt(raw.lifetimeSpent, 0),
    refreshesThisSeason: toNonNegativeInt(raw.refreshesThisSeason, 0),
    log: sanitizeLog(raw.log),
    ...(sanitizedDaily ? {daily: sanitizedDaily} : {}),
    ...(sanitizedWeekly ? {weekly: sanitizedWeekly} : {}),
    ...(sanitizedSeason ? {season: sanitizedSeason} : {}),
  };
  state.trainingPoints = sanitized;
  return sanitized;
}

export function awardTrainingPoints(
  state: SeasonState,
  amount: number,
  reason: string,
): number {
  const tp = ensureTrainingPoints(state);
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return tp.balance;
  }
  const rounded = Math.round(amount);
  if (rounded <= 0) {
    return tp.balance;
  }
  tp.balance += rounded;
  tp.lifetimeEarned += rounded;
  tp.log = [
    {
      label: reason,
      delta: rounded,
      at: new Date().toISOString(),
    },
    ...tp.log,
  ].slice(0, TP_CONFIG.maxLogEntries);
  return tp.balance;
}

export function spendTrainingPoints(
  state: SeasonState,
  amount: number,
  reason: string,
): boolean {
  const tp = ensureTrainingPoints(state);
  if (
    typeof amount !== 'number' ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > tp.balance
  ) {
    return false;
  }
  const rounded = Math.round(amount);
  if (rounded <= 0 || rounded > tp.balance) {
    return false;
  }
  tp.balance -= rounded;
  tp.lifetimeSpent += rounded;
  tp.log = [
    {
      label: reason,
      delta: -rounded,
      at: new Date().toISOString(),
    },
    ...tp.log,
  ].slice(0, TP_CONFIG.maxLogEntries);
  return true;
}

export function ensureDailyTasks(
  state: SeasonState,
): TrainingPointsDailyState {
  const tp = ensureTrainingPoints(state);
  const currentKey = computeCurrentDayKey(state);
  const currentDaily = tp.daily;
  const hasValidCurrent =
    Boolean(currentDaily) &&
    currentDaily!.dayKey === currentKey &&
    hasExactValidScopedTasks<DailyTaskId>(
      currentDaily!.tasks,
      DAILY_TASK_ID_SET,
    );

  if (hasValidCurrent && currentDaily) {
    return currentDaily;
  }

  const hadPreviousDayKey = Boolean(
    currentDaily &&
      typeof currentDaily.dayKey === 'string' &&
      currentDaily.dayKey !== currentKey,
  );
  if (hadPreviousDayKey && currentDaily) {
    autoClaimOldScopeTasks(
      state,
      'DAILY',
      currentDaily.tasks,
      DAILY_TASK_ID_SET,
    );
  }

  const latestTp = ensureTrainingPoints(state);
  if (hadPreviousDayKey) {
    latestTp.refreshesThisSeason += 1;
  }

  const freshDaily = createFreshDailyTasks(currentKey);
  latestTp.daily = freshDaily;
  return freshDaily;
}

export function ensureWeeklyTasks(
  state: SeasonState,
): TrainingPointsScopedState<WeeklyTaskId> {
  const tp = ensureTrainingPoints(state);
  const currentKey = getCurrentWeeklyKey(state);
  const currentWeekly = tp.weekly;
  const hasValidCurrent =
    Boolean(currentWeekly) &&
    currentWeekly!.key === currentKey &&
    hasExactValidScopedTasks<WeeklyTaskId>(
      currentWeekly!.tasks,
      WEEKLY_TASK_ID_SET,
    );

  if (hasValidCurrent && currentWeekly) {
    return currentWeekly;
  }

  const hadPreviousKey = Boolean(
    currentWeekly &&
      typeof currentWeekly.key === 'string' &&
      currentWeekly.key !== currentKey,
  );
  if (hadPreviousKey && currentWeekly) {
    autoClaimOldScopeTasks(
      state,
      'WEEKLY',
      currentWeekly.tasks,
      WEEKLY_TASK_ID_SET,
    );
  }

  const latestTp = ensureTrainingPoints(state);
  const freshWeekly = createFreshWeeklyTasks(currentKey);
  latestTp.weekly = freshWeekly;
  return freshWeekly;
}

export function ensureSeasonTasks(
  state: SeasonState,
): TrainingPointsScopedState<SeasonTaskId> {
  const tp = ensureTrainingPoints(state);
  const currentKey = getCurrentSeasonKey(state);
  const currentSeason = tp.season;
  const isFirstCreation = !currentSeason;
  const hasValidCurrent =
    Boolean(currentSeason) &&
    currentSeason!.key === currentKey &&
    hasExactValidScopedTasks<SeasonTaskId>(
      currentSeason!.tasks,
      SEASON_TASK_ID_SET,
    );

  if (hasValidCurrent && currentSeason) {
    return currentSeason;
  }

  const hadPreviousKey = Boolean(
    currentSeason &&
      typeof currentSeason.key === 'string' &&
      currentSeason.key !== currentKey,
  );
  if (hadPreviousKey && currentSeason) {
    autoClaimOldScopeTasks(
      state,
      'SEASON',
      currentSeason.tasks,
      SEASON_TASK_ID_SET,
    );
  }

  const latestTp = ensureTrainingPoints(state);
  const seedTotals = isFirstCreation
    ? readMidSeasonUserTotals(state)
    : undefined;
  const freshSeason = createFreshSeasonTasks(currentKey, seedTotals);
  latestTp.season = freshSeason;
  return freshSeason;
}

export function markLoginBonusAvailable(state: SeasonState): boolean {
  const daily = ensureDailyTasks(state);
  const loginTask = daily.tasks.find((t) => t.id === 'LOGIN_BONUS');
  if (!loginTask || loginTask.completed || loginTask.claimed) {
    return false;
  }
  loginTask.progress = loginTask.target;
  loginTask.completed = true;
  // Leave claimed = false — user must manually claim (or auto-claim on reset)
  return true;
}

export function recordGameForTasks(
  state: SeasonState,
  stats: {
    won: boolean;
    homeRuns: number;
    strikeouts: number;
    isRegularSeason: boolean;
  },
): void {
  const daily = ensureDailyTasks(state);
  const weekly = ensureWeeklyTasks(state);
  const seasonTasks = ensureSeasonTasks(state);

  const homeRuns = Math.max(
    0,
    Math.floor(Number.isFinite(stats.homeRuns) ? stats.homeRuns : 0),
  );
  const strikeouts = Math.max(
    0,
    Math.floor(Number.isFinite(stats.strikeouts) ? stats.strikeouts : 0),
  );
  const winDelta = stats.won ? 1 : 0;

  const completeAllBefore = daily.tasks.find((t) => t.id === 'COMPLETE_ALL');
  const wasDailyCompleteAllDone = Boolean(completeAllBefore?.completed);

  // 1. DAILY tasks (regular season AND postseason)
  const gameTasks = daily.tasks.filter((t) => GAME_DAILY_TASK_ID_SET.has(t.id));
  for (const task of gameTasks) {
    if (task.completed) continue;

    let delta = 0;
    if (task.id === 'PLAY_GAMES') {
      delta = 1;
    } else if (task.id === 'HOME_RUNS') {
      delta = homeRuns;
    } else if (task.id === 'STRIKEOUTS') {
      delta = strikeouts;
    }

    if (delta <= 0) continue;

    const nextProgress = Math.min(task.target, task.progress + delta);
    task.progress = nextProgress;
    if (nextProgress >= task.target) {
      task.completed = true;
      // Leave claimed = false — NO automatic TP payout!
    }
  }

  // COMPLETE_ALL counts ONLY PLAY_GAMES, HOME_RUNS, STRIKEOUTS (claimed or not).
  // LOGIN_BONUS NEVER counts toward COMPLETE_ALL.
  let dailyCompleteAllJustCompleted = false;
  if (completeAllBefore) {
    const completedGameCount = gameTasks.filter((t) => t.completed).length;
    completeAllBefore.progress = Math.min(
      GAME_DAILY_TASK_IDS.length,
      completedGameCount,
    );
    if (
      !completeAllBefore.completed &&
      completedGameCount >= GAME_DAILY_TASK_IDS.length
    ) {
      completeAllBefore.completed = true;
      // Leave claimed = false — NO automatic TP payout!
    }
    dailyCompleteAllJustCompleted =
      !wasDailyCompleteAllDone && completeAllBefore.completed;
  }

  // 2. WEEKLY tasks (regular season AND postseason; NO weekly complete-all!)
  for (const task of weekly.tasks) {
    if (task.completed) continue;

    let delta = 0;
    if (task.id === 'W_WINS') {
      delta = winDelta;
    } else if (task.id === 'W_HOME_RUNS') {
      delta = homeRuns;
    } else if (task.id === 'W_STRIKEOUTS') {
      delta = strikeouts;
    } else if (task.id === 'W_DAILY_ALL_DAYS') {
      delta = dailyCompleteAllJustCompleted ? 1 : 0;
    }

    if (delta <= 0) continue;

    const nextProgress = Math.min(task.target, task.progress + delta);
    task.progress = nextProgress;
    if (nextProgress >= task.target) {
      task.completed = true;
    }
  }

  // 3. SEASON numeric tasks (regular season ONLY; NO season complete-all!)
  if (stats.isRegularSeason === true) {
    for (const task of seasonTasks.tasks) {
      if (task.completed) continue;

      let delta = 0;
      if (task.id === 'S_WINS') {
        delta = winDelta;
      } else if (task.id === 'S_HOME_RUNS') {
        delta = homeRuns;
      } else if (task.id === 'S_STRIKEOUTS') {
        delta = strikeouts;
      }

      if (delta <= 0) continue;

      const nextProgress = Math.min(task.target, task.progress + delta);
      task.progress = nextProgress;
      if (nextProgress >= task.target) {
        task.completed = true;
      }
    }
  }
}

export function recordGameForDailyTasks(
  state: SeasonState,
  stats: {
    homeRuns: number;
    strikeouts: number;
    won?: boolean;
    isRegularSeason?: boolean;
  },
): void {
  recordGameForTasks(state, {
    won: Boolean(stats.won),
    homeRuns: stats.homeRuns,
    strikeouts: stats.strikeouts,
    isRegularSeason: stats.isRegularSeason ?? true,
  });
}

export function recordSeasonMilestone(
  state: SeasonState,
  milestone: 'PLAYOFFS' | 'DIVISION' | 'CHAMPIONSHIP',
): void {
  const seasonTasks = ensureSeasonTasks(state);
  const taskId: SeasonTaskId =
    milestone === 'PLAYOFFS'
      ? 'S_PLAYOFFS'
      : milestone === 'DIVISION'
        ? 'S_DIVISION'
        : 'S_CHAMPIONSHIP';
  const task = seasonTasks.tasks.find((t) => t.id === taskId);
  if (!task || task.completed) return;
  task.progress = 1;
  task.completed = true;
  // Leave claimed = false — NEVER auto-pay!
}

export function claimTask(
  state: SeasonState,
  scope: TaskScope,
  taskId: AnyTaskId,
): ClaimDailyTaskResult {
  const allowedSet =
    scope === 'DAILY'
      ? DAILY_TASK_ID_SET
      : scope === 'WEEKLY'
        ? WEEKLY_TASK_ID_SET
        : SEASON_TASK_ID_SET;
  if (!allowedSet.has(taskId)) {
    return {ok: false, amount: 0, message: 'Task not found.'};
  }

  if (scope === 'DAILY') ensureDailyTasks(state);
  else if (scope === 'WEEKLY') ensureWeeklyTasks(state);
  else ensureSeasonTasks(state);

  const tasks = getLiveScopeTasks(state.trainingPoints, scope);
  const task = tasks?.find((t) => t.id === taskId);
  if (!task) {
    return {ok: false, amount: 0, message: 'Task not found.'};
  }
  if (!task.completed) {
    return {ok: false, amount: 0, message: 'Task is not completed yet.'};
  }
  if (task.claimed) {
    return {ok: false, amount: 0, message: 'Reward already claimed.'};
  }

  const amount = Math.max(0, Math.round(task.rewardTP));
  const label = formatTaskLabelByScope(scope, task.id, task.target);
  task.claimed = true;
  if (amount > 0) {
    awardTrainingPoints(state, amount, `Claimed: ${label} (+${amount} TP)`);
  }
  return {
    ok: true,
    amount,
    message: `+${amount} TP claimed`,
  };
}

export function claimAll(state: SeasonState, scope: TaskScope): number {
  const orderedIds: readonly AnyTaskId[] =
    scope === 'DAILY'
      ? DAILY_TASK_IDS
      : scope === 'WEEKLY'
        ? WEEKLY_TASK_IDS
        : SEASON_TASK_IDS;

  if (scope === 'DAILY') ensureDailyTasks(state);
  else if (scope === 'WEEKLY') ensureWeeklyTasks(state);
  else ensureSeasonTasks(state);

  let total = 0;
  for (const id of orderedIds) {
    const liveTasks = getLiveScopeTasks(state.trainingPoints, scope);
    const liveTask = liveTasks?.find((t) => t.id === id);
    if (!liveTask || !liveTask.completed || liveTask.claimed) continue;
    const res = claimTask(state, scope, id);
    if (res.ok) {
      total += res.amount;
    }
  }
  return total;
}

export function claimDailyTask(
  state: SeasonState,
  taskId: DailyTaskId,
): ClaimDailyTaskResult {
  return claimTask(state, 'DAILY', taskId);
}

export function claimAllDailyTasks(state: SeasonState): number {
  return claimAll(state, 'DAILY');
}

export function getClaimableCountsByScope(state: SeasonState): {
  DAILY: number;
  WEEKLY: number;
  SEASON: number;
  total: number;
} {
  const now = new Date();
  const raw = state.trainingPoints as unknown;
  const tpObj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;
  if (!tpObj) {
    return {DAILY: 0, WEEKLY: 0, SEASON: 0, total: 0};
  }

  const dayKey = computeCurrentDayKey(state, now);
  const weekKey = getCurrentWeeklyKey(state, now);
  const seasonKey = getCurrentSeasonKey(state);

  const countClaimable = (tasks: Array<{completed: boolean; claimed: boolean}>) => {
    let c = 0;
    for (const t of tasks) {
      if (t.completed && !t.claimed) c += 1;
    }
    return c;
  };

  const daily = sanitizeDailyState(tpObj.daily);
  const weekly = sanitizeWeeklyState(tpObj.weekly);
  const season = sanitizeSeasonState(tpObj.season);

  const dailyCount =
    daily && daily.dayKey === dayKey ? countClaimable(daily.tasks) : 0;
  const weeklyCount =
    weekly && weekly.key === weekKey ? countClaimable(weekly.tasks) : 0;
  const seasonCount =
    season && season.key === seasonKey ? countClaimable(season.tasks) : 0;

  return {
    DAILY: dailyCount,
    WEEKLY: weeklyCount,
    SEASON: seasonCount,
    total: dailyCount + weeklyCount + seasonCount,
  };
}

export function getClaimableDailyTaskCount(state: SeasonState): number {
  return getClaimableCountsByScope(state).DAILY;
}

export function getTotalClaimableTaskCount(state: SeasonState): number {
  return getClaimableCountsByScope(state).total;
}

export function getTasksView(state: SeasonState): AllTasksView {
  const now = new Date();
  const dayKey = computeCurrentDayKey(state, now);
  const weekKey = getCurrentWeeklyKey(state, now);
  const seasonKey = getCurrentSeasonKey(state);

  const raw = state.trainingPoints as unknown;
  const tpObj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;

  const balance = tpObj
    ? toNonNegativeInt(tpObj.balance, TP_CONFIG.startBalance)
    : TP_CONFIG.startBalance;
  const lifetimeEarned = tpObj ? toNonNegativeInt(tpObj.lifetimeEarned, 0) : 0;
  const lifetimeSpent = tpObj ? toNonNegativeInt(tpObj.lifetimeSpent, 0) : 0;
  const refreshesThisSeason = tpObj
    ? toNonNegativeInt(tpObj.refreshesThisSeason, 0)
    : 0;
  const recentLog = tpObj ? sanitizeLog(tpObj.log).slice(0, 5) : [];

  const sanitizedDaily = tpObj ? sanitizeDailyState(tpObj.daily) : undefined;
  const isDailyFresh = Boolean(sanitizedDaily && sanitizedDaily.dayKey === dayKey);
  const dailyViewTasks = (
    isDailyFresh ? sanitizedDaily!.tasks : buildDailyPreviewTasks()
  ).map((t) => toViewTask<DailyTaskId>('DAILY', t));
  const dailyClaimable = dailyViewTasks.filter((t) => t.claimable).length;

  const sanitizedWeekly = tpObj ? sanitizeWeeklyState(tpObj.weekly) : undefined;
  const isWeeklyFresh = Boolean(
    sanitizedWeekly && sanitizedWeekly.key === weekKey,
  );
  const weeklyViewTasks = (
    isWeeklyFresh ? sanitizedWeekly!.tasks : buildWeeklyPreviewTasks()
  ).map((t) => toViewTask<WeeklyTaskId>('WEEKLY', t));
  const weeklyClaimable = weeklyViewTasks.filter((t) => t.claimable).length;

  const sanitizedSeason = tpObj ? sanitizeSeasonState(tpObj.season) : undefined;
  const isSeasonFresh = Boolean(
    sanitizedSeason && sanitizedSeason.key === seasonKey,
  );
  const seasonViewTasks = (
    isSeasonFresh ? sanitizedSeason!.tasks : buildSeasonPreviewTasks()
  ).map((t) => toViewTask<SeasonTaskId>('SEASON', t));
  const seasonClaimable = seasonViewTasks.filter((t) => t.claimable).length;

  return {
    balance,
    lifetimeEarned,
    lifetimeSpent,
    refreshesThisSeason,
    refreshMode: TP_CONFIG.refresh.mode,
    totalClaimableCount: dailyClaimable + weeklyClaimable + seasonClaimable,
    claimableByScope: {
      DAILY: dailyClaimable,
      WEEKLY: weeklyClaimable,
      SEASON: seasonClaimable,
    },
    scopes: {
      DAILY: {
        scope: 'DAILY',
        key: dayKey,
        resetLabel: computeDailyResetLabel(state, now),
        isStale: !isDailyFresh,
        tasks: dailyViewTasks,
        claimableCount: dailyClaimable,
      },
      WEEKLY: {
        scope: 'WEEKLY',
        key: weekKey,
        resetLabel: computeWeeklyResetLabel(state, now),
        isStale: !isWeeklyFresh,
        tasks: weeklyViewTasks,
        claimableCount: weeklyClaimable,
      },
      SEASON: {
        scope: 'SEASON',
        key: seasonKey,
        resetLabel: computeSeasonResetLabel(),
        isStale: !isSeasonFresh,
        tasks: seasonViewTasks,
        claimableCount: seasonClaimable,
      },
    },
    recentLog,
  };
}

export function getDailyTasksView(state: SeasonState): DailyTasksView {
  const all = getTasksView(state);
  const daily = all.scopes.DAILY;
  return {
    balance: all.balance,
    lifetimeEarned: all.lifetimeEarned,
    lifetimeSpent: all.lifetimeSpent,
    refreshesThisSeason: all.refreshesThisSeason,
    refreshMode: all.refreshMode,
    dayKey: daily.key,
    resetLabel: daily.resetLabel,
    isStale: daily.isStale,
    tasks: daily.tasks,
    claimableCount: daily.claimableCount,
    recentLog: all.recentLog,
  };
}
