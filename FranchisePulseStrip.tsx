import React from 'react';
import type {SeasonState} from '../baseballTypes';
import {THEME} from '../constants';
import {clampNum, formatCreditsM, getTeamPayroll} from '../franchiseEngine';
import {formatTrend, meterColor} from './franchiseViewHelpers';

// ============================================================================
// 1. PERSISTENT COMPACT FRANCHISE PULSE STRIP (DARK SLATE)
// ============================================================================

export function FranchisePulseStrip({
  season,
  onOpenFrontOffice,
  onOpenBallpark,
}: {
  season: SeasonState;
  onOpenFrontOffice: () => void;
  onOpenBallpark: () => void;
}) {
  const team = season.teams[season.userTeamId];
  if (!team || !season.pulse) return null;

  const payroll = getTeamPayroll(team);
  const budget = team.finances.salaryBudget;
  const overBudget = payroll > budget + 0.05;
  const pulse = season.pulse;

  const meters = [
    {
      label: 'Fan Confidence',
      short: 'Fans',
      val: pulse.fanApproval,
      trend: pulse.fanTrend,
      onClick: onOpenBallpark,
    },
    {
      label: 'Team Morale',
      short: 'Morale',
      val: pulse.teamMorale,
      trend: pulse.moraleTrend,
      onClick: onOpenFrontOffice,
    },
    {
      label: 'Owner Patience',
      short: 'Owner',
      val: pulse.ownerApproval,
      trend: pulse.ownerTrend,
      onClick: onOpenFrontOffice,
    },
  ];

  return (
    <div
      className="mb-2 rounded-xl border px-2.5 sm:px-3 py-1.5 shadow-sm flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-xs"
      style={{
        backgroundColor: THEME.cardBg,
        borderColor: THEME.borderHairline,
      }}>
      <div className="flex-1 min-w-[200px] grid grid-cols-3 gap-2">
        {meters.map((m) => {
          const col = meterColor(m.val);
          return (
            <button
              key={m.label}
              type="button"
              onClick={m.onClick}
              className="text-left group min-w-0 focus:outline-none">
              <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] leading-none mb-1">
                <span
                  className="font-semibold truncate group-hover:underline"
                  style={{color: THEME.inkSecondary}}>
                  <span className="hidden md:inline">{m.label}</span>
                  <span className="md:hidden">{m.short}</span>
                </span>
                <span className="font-mono font-bold tabular-nums shrink-0 flex items-center gap-0.5">
                  <span style={{color: col}}>{m.val}</span>
                  {m.trend !== 0 && (
                    <span
                      className="text-[9px] px-1 rounded"
                      style={{
                        backgroundColor:
                          m.trend > 0 ? THEME.emeraldSoft : THEME.crimsonSoft,
                        color: m.trend > 0 ? THEME.emerald : THEME.crimson,
                      }}>
                      {formatTrend(m.trend)}
                    </span>
                  )}
                </span>
              </div>
              <div
                className="w-full h-1 rounded-full overflow-hidden"
                style={{backgroundColor: '#1E2E3F'}}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${clampNum(m.val, 0, 100)}%`,
                    backgroundColor: col,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 shrink-0 font-mono text-[10px] sm:text-[11px] tabular-nums">
        <button
          type="button"
          onClick={onOpenFrontOffice}
          className="px-2 py-0.5 rounded-lg border flex items-center gap-1 transition-colors hover:bg-[#1C2C3D] whitespace-nowrap"
          style={{
            borderColor: overBudget
              ? THEME.crimsonBorder
              : THEME.borderHairline,
            backgroundColor: overBudget
              ? THEME.crimsonSoft
              : THEME.surfaceRecessed,
            color: overBudget ? THEME.crimson : THEME.inkPrimary,
          }}>
          <span style={{color: THEME.inkMuted}}>PAY</span>
          <span className="font-bold">
            {payroll.toFixed(1)}/{budget}M CR
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenBallpark}
          className="px-2 py-0.5 rounded-lg border flex items-center gap-1 transition-colors hover:bg-[#1C2C3D] whitespace-nowrap"
          style={{
            borderColor: THEME.borderHairline,
            backgroundColor: THEME.surfaceRecessed,
            color:
              team.finances.cashReserve < 0 ? THEME.crimson : THEME.emerald,
          }}>
          <span style={{color: THEME.inkMuted}}>CASH</span>
          <span className="font-bold">
            {formatCreditsM(team.finances.cashReserve)}
          </span>
        </button>
      </div>
    </div>
  );
}
