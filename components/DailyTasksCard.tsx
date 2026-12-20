import {Clock, Sparkles} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import type {
  AnyTaskId,
  DailyTaskId,
  SeasonState,
  TaskScope,
} from '../baseballTypes';
import {THEME} from '../constants';
import {
  ensureDailyTasks,
  ensureSeasonTasks,
  ensureWeeklyTasks,
  getClaimableCountsByScope,
  getTasksView,
  type ScopedTaskViewItem,
  TP_CONFIG,
} from '../trainingPointsEngine';

const TAB_ORDER: readonly TaskScope[] = ['DAILY', 'WEEKLY', 'SEASON'];

const TAB_LABELS: Record<TaskScope, string> = {
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  SEASON: 'Season',
};

const SCOPE_TITLES: Record<TaskScope, string> = {
  DAILY: 'Daily Tasks',
  WEEKLY: 'Weekly Tasks',
  SEASON: 'Season Tasks',
};

function CheckmarkIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function TaskRow({
  scope,
  task,
  canClaim,
  onClaim,
}: {
  scope: TaskScope;
  task: ScopedTaskViewItem<AnyTaskId>;
  canClaim: boolean;
  onClaim: () => void;
}) {
  const isCompleteAll = scope === 'DAILY' && task.id === 'COMPLETE_ALL';
  const isLoginBonus = scope === 'DAILY' && task.id === 'LOGIN_BONUS';
  const isClaimed = task.claimed;
  const isClaimable = task.claimable;
  const testIdPrefix =
    scope === 'DAILY' ? 'daily' : scope === 'WEEKLY' ? 'weekly' : 'season';
  const idLower = task.id.toLowerCase();

  return (
    <div
      data-testid={`${testIdPrefix}-task-${idLower}`}
      className="rounded-xl border p-2.5 space-y-1.5 min-w-0"
      style={{
        backgroundColor: isClaimable
          ? THEME.emeraldSoft
          : isCompleteAll && !task.completed
            ? THEME.goldSoft
            : THEME.surfaceRecessed,
        borderColor:
          isClaimable || isClaimed
            ? THEME.emeraldBorder
            : isCompleteAll
              ? THEME.goldBorder
              : THEME.borderHairline,
      }}>
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {isClaimed ? (
            <span
              data-testid={`${testIdPrefix}-task-check-${idLower}`}
              aria-label="Claimed"
              className="w-5 h-5 rounded-full border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: THEME.emeraldSoft,
                borderColor: THEME.emeraldBorder,
                color: THEME.emerald,
              }}>
              <CheckmarkIcon />
            </span>
          ) : isCompleteAll ? (
            <span
              aria-hidden="true"
              className="w-5 h-5 rounded-full border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.goldBorder,
                color: THEME.gold,
              }}>
              <Sparkles size={11} />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <span
              className="block text-xs sm:text-[13px] font-bold leading-snug truncate"
              style={{
                color:
                  isClaimed || isClaimable
                    ? THEME.emerald
                    : isCompleteAll
                      ? THEME.gold
                      : THEME.inkPrimary,
              }}>
              {task.label}
            </span>
            {isLoginBonus && !task.completed && (
              <span
                className="block text-[10px] font-mono leading-tight mt-0.5"
                style={{color: THEME.inkSecondary}}>
                Open game today
              </span>
            )}
          </div>
        </div>

        {isClaimable ? (
          <button
            type="button"
            data-testid={`${testIdPrefix}-task-claim-${idLower}`}
            disabled={!canClaim}
            onClick={onClaim}
            className="px-3 py-2 min-h-[44px] rounded-xl font-extrabold text-xs tracking-wide shadow-sm transition-all active:scale-95 hover:brightness-110 disabled:opacity-60 whitespace-nowrap shrink-0 tabular-nums"
            style={{
              backgroundColor: THEME.emerald,
              color: '#0A1118',
            }}>
            Claim +{task.rewardTP} TP
          </button>
        ) : isClaimed ? (
          <span
            data-testid={`${testIdPrefix}-task-claimed-${idLower}`}
            className="px-2 py-0.5 rounded border font-mono text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            style={{
              backgroundColor: THEME.emeraldSoft,
              borderColor: THEME.emeraldBorder,
              color: THEME.emerald,
            }}>
            <CheckmarkIcon />
            <span>Claimed</span>
          </span>
        ) : (
          <span
            className="px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold tabular-nums whitespace-nowrap shrink-0"
            style={{
              backgroundColor: THEME.goldSoft,
              borderColor: THEME.goldBorder,
              color: THEME.gold,
            }}>
            +{task.rewardTP} TP
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 min-w-0">
        <div
          role="progressbar"
          aria-valuenow={task.progress}
          aria-valuemin={0}
          aria-valuemax={task.target}
          aria-label={`${task.label} progress`}
          className="flex-1 h-2 rounded-full overflow-hidden min-w-0"
          style={{backgroundColor: THEME.cardBg}}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${task.pct}%`,
              backgroundColor: task.completed ? THEME.emerald : THEME.gold,
            }}
          />
        </div>
        <span
          className="text-[11px] font-mono font-bold tabular-nums whitespace-nowrap shrink-0"
          style={{
            color: task.completed
              ? THEME.emerald
              : isCompleteAll
                ? THEME.gold
                : THEME.inkSecondary,
          }}>
          {task.progress}/{task.target}
        </span>
      </div>
    </div>
  );
}

export function DailyTasksCard({
  season,
  onClaim,
  onClaimAll,
  onClaimTask,
  onClaimAllScope,
  hideBalanceHeader = false,
  hideRecentLog = false,
}: {
  season: SeasonState;
  onClaim?: (taskId: DailyTaskId) => void;
  onClaimAll?: () => void;
  onClaimTask?: (scope: TaskScope, taskId: AnyTaskId) => void;
  onClaimAllScope?: (scope: TaskScope) => void;
  hideBalanceHeader?: boolean;
  hideRecentLog?: boolean;
}) {
  const [, setTick] = useState(0);

  // Default tab chosen once on mount: first tab with claimableCount > 0, else DAILY
  const [activeTab, setActiveTab] = useState<TaskScope>(() => {
    try {
      const counts = getClaimableCountsByScope(season);
      for (const scope of TAB_ORDER) {
        if (counts[scope] > 0) return scope;
      }
    } catch {
      // Fall back to DAILY
    }
    return 'DAILY';
  });

  // Lazily ensure Daily, Weekly, and Season task blocks exist when opening Clubhouse
  // without mutating during render.
  useEffect(() => {
    try {
      const prevDailyKey = season.trainingPoints?.daily?.dayKey ?? null;
      const prevDailyCount = season.trainingPoints?.daily?.tasks?.length ?? 0;
      const prevDailyMissingClaimed = (
        season.trainingPoints?.daily?.tasks ?? []
      ).some((t) => typeof t.claimed !== 'boolean');

      const prevWeeklyKey = season.trainingPoints?.weekly?.key ?? null;
      const prevWeeklyCount = season.trainingPoints?.weekly?.tasks?.length ?? 0;
      const prevWeeklyMissingClaimed = (
        season.trainingPoints?.weekly?.tasks ?? []
      ).some((t) => typeof t.claimed !== 'boolean');

      const prevSeasonKey = season.trainingPoints?.season?.key ?? null;
      const prevSeasonCount = season.trainingPoints?.season?.tasks?.length ?? 0;
      const prevSeasonMissingClaimed = (
        season.trainingPoints?.season?.tasks ?? []
      ).some((t) => typeof t.claimed !== 'boolean');

      const daily = ensureDailyTasks(season);
      const weekly = ensureWeeklyTasks(season);
      const seasonTasks = ensureSeasonTasks(season);

      if (
        daily.dayKey !== prevDailyKey ||
        daily.tasks.length !== prevDailyCount ||
        prevDailyMissingClaimed ||
        weekly.key !== prevWeeklyKey ||
        weekly.tasks.length !== prevWeeklyCount ||
        prevWeeklyMissingClaimed ||
        seasonTasks.key !== prevSeasonKey ||
        seasonTasks.tasks.length !== prevSeasonCount ||
        prevSeasonMissingClaimed
      ) {
        setTick((n) => n + 1);
      }
    } catch {
      // Keep UI resilient
    }
  }, [season]);

  // Keep the countdown timer fresh (and auto-roll when midnight / Monday arrives)
  useEffect(() => {
    if (TP_CONFIG.refresh.mode !== 'REAL_DAY') return;
    const timer = window.setInterval(() => {
      try {
        ensureDailyTasks(season);
        ensureWeeklyTasks(season);
        ensureSeasonTasks(season);
      } catch {
        // Keep UI resilient
      }
      setTick((n) => n + 1);
    }, 30000);
    return () => window.clearInterval(timer);
  }, [season]);

  const allView = getTasksView(season);
  const currentScopeView = allView.scopes[activeTab];

  const canClaimIndividual =
    Boolean(onClaimTask) || (activeTab === 'DAILY' && Boolean(onClaim));
  const canClaimAllInScope =
    Boolean(onClaimAllScope) || (activeTab === 'DAILY' && Boolean(onClaimAll));

  const handleClaimTask = (taskId: AnyTaskId) => {
    if (onClaimTask) {
      onClaimTask(activeTab, taskId);
      return;
    }
    if (activeTab === 'DAILY' && onClaim) {
      onClaim(taskId as DailyTaskId);
    }
  };

  const handleClaimAll = () => {
    if (onClaimAllScope) {
      onClaimAllScope(activeTab);
      return;
    }
    if (activeTab === 'DAILY' && onClaimAll) {
      onClaimAll();
    }
  };

  return (
    <section
      data-testid="daily-tasks-card"
      className="rounded-2xl border overflow-hidden shadow-md min-w-0"
      style={{
        backgroundColor: THEME.cardBg,
        borderColor: THEME.borderHairline,
      }}>
      {/* Header: Training Points balance & active tab reset countdown */}
      {!hideBalanceHeader ? (
        <div
          className="px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 min-w-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: THEME.goldSoft,
                borderColor: THEME.goldBorder,
                color: THEME.gold,
              }}>
              <Sparkles size={14} />
            </div>
            <div className="min-w-0">
              <h2
                className="text-xs sm:text-sm font-extrabold uppercase tracking-wider leading-tight truncate"
                style={{
                  fontFamily: THEME.fontDisplay,
                  color: THEME.inkPrimary,
                }}>
                {SCOPE_TITLES[activeTab]}
              </h2>
              <div
                data-testid="daily-tasks-reset-label"
                className="inline-flex items-center gap-1 text-[10px] font-mono tabular-nums leading-tight"
                style={{color: THEME.inkSecondary}}>
                <Clock size={10} className="shrink-0" />
                <span>{currentScopeView.resetLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            {currentScopeView.claimableCount >= 2 && canClaimAllInScope && (
              <button
                type="button"
                data-testid="daily-tasks-claim-all-btn"
                onClick={handleClaimAll}
                className="px-2.5 py-1 min-h-[34px] rounded-full font-extrabold text-[11px] uppercase tracking-wider shadow-sm transition-all active:scale-95 hover:brightness-110 whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: THEME.emerald,
                  color: '#0A1118',
                }}>
                Claim all
              </button>
            )}

            <div
              data-testid="daily-tasks-tp-balance"
              className="px-2.5 py-1 rounded-full border font-mono text-xs font-extrabold tabular-nums inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              style={{
                backgroundColor: THEME.goldSoft,
                borderColor: THEME.goldBorder,
                color: THEME.gold,
              }}>
              <span>TP</span>
              <span>{allView.balance.toLocaleString('en-US')}</span>
            </div>
          </div>
        </div>
      ) : (
        <div
          className="px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 min-w-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div
            data-testid="daily-tasks-reset-label"
            className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums leading-tight"
            style={{color: THEME.inkSecondary}}>
            <Clock size={12} className="shrink-0" />
            <span>{currentScopeView.resetLabel}</span>
          </div>

          {currentScopeView.claimableCount >= 2 && canClaimAllInScope && (
            <button
              type="button"
              data-testid="daily-tasks-claim-all-btn"
              onClick={handleClaimAll}
              className="px-2.5 py-1 min-h-[34px] rounded-full font-extrabold text-[11px] uppercase tracking-wider shadow-sm transition-all active:scale-95 hover:brightness-110 whitespace-nowrap shrink-0"
              style={{
                backgroundColor: THEME.emerald,
                color: '#0A1118',
              }}>
              Claim all
            </button>
          )}
        </div>
      )}

      {/* Segmented Control: Daily | Weekly | Season */}
      <div
        className="px-3 pt-2.5 min-w-0"
        role="tablist"
        aria-label="Training Points task periods">
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-xl border min-w-0"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
          }}>
          {TAB_ORDER.map((scope) => {
            const isSelected = activeTab === scope;
            const badgeCount = allView.claimableByScope[scope];
            return (
              <button
                key={scope}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`task-tab-${scope.toLowerCase()}`}
                onClick={() => setActiveTab(scope)}
                className="min-h-[40px] px-2 rounded-lg text-xs font-extrabold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 min-w-0 whitespace-nowrap"
                style={{
                  backgroundColor: isSelected ? THEME.cardBg : 'transparent',
                  color: isSelected ? THEME.inkPrimary : THEME.inkSecondary,
                  border: isSelected
                    ? `1px solid ${THEME.borderStrong}`
                    : '1px solid transparent',
                }}>
                <span className="truncate">{TAB_LABELS[scope]}</span>
                {badgeCount > 0 && (
                  <span
                    data-testid={`task-tab-badge-${scope.toLowerCase()}`}
                    className="min-w-[18px] h-[18px] px-1 rounded-full font-mono text-[10px] font-extrabold tabular-nums inline-flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: THEME.emerald,
                      color: '#0A1118',
                    }}>
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab Task Rows */}
      <div className="p-3 space-y-2" role="tabpanel">
        {currentScopeView.tasks.map((task) => (
          <TaskRow
            key={task.id}
            scope={activeTab}
            task={task}
            canClaim={canClaimIndividual}
            onClaim={() => handleClaimTask(task.id)}
          />
        ))}
      </div>

      {/* Recent TP Log (Last 5 entries) */}
      {!hideRecentLog && (
        <div
          className="px-3 pb-3 pt-2 border-t min-w-0"
          style={{borderColor: THEME.borderHairline}}>
          <div
            className="text-[10px] font-mono font-bold uppercase tracking-wider mb-1.5"
            style={{color: THEME.inkMuted}}>
            Recent Activity
          </div>
          {allView.recentLog.length === 0 ? (
            <div
              data-testid="daily-tasks-log-empty"
              className="text-[11px] leading-snug"
              style={{color: THEME.inkMuted}}>
              Play games to progress tasks and earn Training Points.
            </div>
          ) : (
            <ul data-testid="daily-tasks-log" className="space-y-1">
              {allView.recentLog.map((entry, idx) => {
                const isPositive = entry.delta >= 0;
                return (
                  <li
                    key={`${entry.at}-${idx}`}
                    className="flex items-center justify-between gap-2 text-[11px] min-w-0">
                    <span
                      className="truncate min-w-0 flex-1"
                      style={{color: THEME.inkSecondary}}>
                      {entry.label}
                    </span>
                    <span
                      className="font-mono font-bold tabular-nums whitespace-nowrap shrink-0"
                      style={{
                        color: isPositive ? THEME.emerald : THEME.crimson,
                      }}>
                      {isPositive ? `+${entry.delta}` : entry.delta} TP
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
