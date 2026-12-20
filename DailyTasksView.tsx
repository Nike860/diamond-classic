import {ArrowLeft, Shield, Sparkles} from 'lucide-react';
import React, {useMemo} from 'react';
import type {
  AnyTaskId,
  SeasonState,
  TaskScope,
  TrainingPointLogEntry,
} from '../baseballTypes';
import {THEME} from '../constants';
import {getTasksView} from '../trainingPointsEngine';
import {DailyTasksCard} from './DailyTasksCard';

function formatLogTimestamp(iso: string): string | null {
  if (!iso || typeof iso !== 'string') return null;
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return null;
    return dt.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return null;
  }
}

function readRecentTenLogEntries(season: SeasonState): TrainingPointLogEntry[] {
  const rawLog = season.trainingPoints?.log;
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
    if (cleaned.length >= 10) break;
  }
  return cleaned;
}

export function DailyTasksView({
  season,
  onBack,
  onClaimTask,
  onClaimAllScope,
  onOpenStaff,
}: {
  season: SeasonState;
  onBack: () => void;
  onClaimTask: (scope: TaskScope, taskId: AnyTaskId) => void;
  onClaimAllScope: (scope: TaskScope) => void;
  onOpenStaff?: () => void;
}) {
  const allView = getTasksView(season);
  const recentLog = useMemo(() => readRecentTenLogEntries(season), [season]);

  return (
    <div
      data-testid="daily-tasks-view"
      className="space-y-3.5 sm:space-y-4 min-w-0 max-w-2xl mx-auto">
      {/* Header row matching GMProfileView style */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <button
          type="button"
          data-testid="daily-tasks-back-button"
          onClick={onBack}
          className="min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D] transition-colors shrink-0"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderStrong,
            color: THEME.inkPrimary,
          }}>
          <ArrowLeft size={14} className="shrink-0" />
          <span>Back</span>
        </button>

        <h1
          className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight leading-none truncate text-center min-w-0"
          style={{
            fontFamily: THEME.fontDisplay,
            color: THEME.inkPrimary,
          }}>
          DAILY TASKS
        </h1>

        <div
          data-testid="daily-tasks-tp-balance"
          className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border font-mono text-xs sm:text-sm font-extrabold tabular-nums inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          style={{
            backgroundColor: THEME.goldSoft,
            borderColor: THEME.goldBorder,
            color: THEME.gold,
          }}>
          <Sparkles size={13} className="shrink-0" />
          <span>TP {allView.balance.toLocaleString('en-US')}</span>
        </div>
      </div>

      {/* Shared Daily / Weekly / Season Tasks Body */}
      <DailyTasksCard
        season={season}
        onClaimTask={onClaimTask}
        onClaimAllScope={onClaimAllScope}
        hideBalanceHeader
        hideRecentLog
      />

      {/* Quick Action: Spend TP in Staff */}
      {onOpenStaff && (
        <button
          type="button"
          data-testid="daily-tasks-open-staff-button"
          onClick={onOpenStaff}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all hover:bg-[#1C2C3D] active:scale-[0.99] shadow-md"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.goldBorder,
            color: THEME.gold,
          }}>
          <Shield size={15} className="shrink-0" />
          <span>Spend TP in Staff</span>
        </button>
      )}

      {/* Recent Activity (Last 10 TP Log Entries) */}
      <section
        data-testid="daily-tasks-recent-activity"
        className="rounded-2xl border overflow-hidden shadow-md min-w-0"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 min-w-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <h2
            className="text-sm sm:text-base font-extrabold uppercase tracking-wider leading-none truncate"
            style={{
              fontFamily: THEME.fontDisplay,
              color: THEME.inkPrimary,
            }}>
            Recent Activity
          </h2>
          <span
            className="text-[10px] font-mono font-bold tabular-nums uppercase tracking-wider shrink-0"
            style={{color: THEME.inkMuted}}>
            Last {recentLog.length > 0 ? recentLog.length : 10}
          </span>
        </div>

        <div className="p-3 sm:p-3.5 min-w-0">
          {recentLog.length === 0 ? (
            <div
              data-testid="daily-tasks-log-empty"
              className="text-xs leading-snug py-2"
              style={{color: THEME.inkMuted}}>
              Play games to progress tasks and earn Training Points.
            </div>
          ) : (
            <ul
              data-testid="daily-tasks-log"
              className="divide-y divide-[#223142]">
              {recentLog.map((entry, idx) => {
                const isPositive = entry.delta >= 0;
                const formattedTime = formatLogTimestamp(entry.at);
                return (
                  <li
                    key={`${entry.at}-${idx}`}
                    className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs min-w-0">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <span
                        className="block leading-snug break-words"
                        style={{color: THEME.inkPrimary}}>
                        {entry.label}
                      </span>
                      {formattedTime && (
                        <span
                          className="block text-[10px] font-mono tabular-nums"
                          style={{color: THEME.inkMuted}}>
                          {formattedTime}
                        </span>
                      )}
                    </div>
                    <span
                      className="font-mono font-bold tabular-nums whitespace-nowrap shrink-0 pt-0.5"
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
      </section>
    </div>
  );
}
