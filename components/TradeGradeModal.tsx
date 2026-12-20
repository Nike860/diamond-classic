import {ArrowLeft, Shield, Sparkles, X} from 'lucide-react';
import React from 'react';
import type {CompletedTradeRecord, TradeGradeReport} from '../baseballTypes';
import {THEME} from '../constants';
import {formatCreditsM} from '../franchiseEngine';
import {getPerceptionTierSpec} from '../gmCareerEngine';
import {getTradeGradeBadgeStyle} from '../tradeEngine';

export interface CompletedTradeGradePresentation {
  record: CompletedTradeRecord;
  gradeReport: TradeGradeReport;
  rosterLegalityMessage?: string | null;
}

export function TradeGradeModal({
  presentation,
  onOpenRoster,
  onOpenGMProfile,
  onClose,
}: {
  presentation: CompletedTradeGradePresentation;
  onOpenRoster?: () => void;
  onOpenGMProfile?: () => void;
  onClose: () => void;
}) {
  const {record, gradeReport, rosterLegalityMessage} = presentation;
  const gradeStyle = getTradeGradeBadgeStyle(gradeReport.grade);
  const tierSpec = getPerceptionTierSpec(gradeReport.perceptionAfter);

  const delta = gradeReport.perceptionDelta;
  const deltaLabel =
    delta > 0
      ? `League Perception +${delta} → ${gradeReport.perceptionAfter}/100 (${gradeReport.tierAfter})`
      : delta < 0
        ? `League Perception ${delta} → ${gradeReport.perceptionAfter}/100 (${gradeReport.tierAfter})`
        : gradeReport.isMinorSwap
          ? `League Perception ±0 → ${gradeReport.perceptionAfter}/100 (Minor Swap)`
          : gradeReport.stallNote
            ? `League Perception ±0 → ${gradeReport.perceptionAfter}/100 (Stalled)`
            : `League Perception ±0 → ${gradeReport.perceptionAfter}/100 (Lateral Move)`;

  const deltaPillStyle: React.CSSProperties =
    delta > 0
      ? {
          backgroundColor: THEME.emeraldSoft,
          borderColor: THEME.emeraldBorder,
          color: THEME.emerald,
        }
      : delta < 0
        ? {
            backgroundColor: THEME.crimsonSoft,
            borderColor: THEME.crimsonBorder,
            color: THEME.crimson,
          }
        : {
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderStrong,
            color: THEME.inkSecondary,
          };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Trade Completed — Grade ${gradeReport.grade}`}
      data-testid="trade-grade-modal"
      data-playground-modal="true"
      className="fixed inset-0 z-[70] overflow-y-auto touch-auto bg-black/80 backdrop-blur-[2px]"
      onClick={onClose}>
      <div className="min-h-full flex flex-col items-center p-2 sm:p-4">
        <div
          className="m-auto w-full max-w-xl max-h-[calc(100dvh-16px)] overflow-y-auto touch-auto rounded-2xl border shadow-2xl flex flex-col"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: gradeStyle.border,
            color: THEME.inkPrimary,
          }}
          onClick={(e) => e.stopPropagation()}>
          {/* Top Header */}
          <div
            className="px-4 py-3 [@media(max-height:450px)]:py-2 border-b flex items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles
                size={16}
                color={gradeStyle.color}
                className="shrink-0"
              />
              <div className="min-w-0">
                <div
                  className="text-[10px] font-mono font-bold uppercase tracking-widest"
                  style={{color: gradeStyle.color}}>
                  TRADE COMPLETED · FRONT OFFICE REPORT CARD
                </div>
                <div className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold uppercase tracking-tight leading-tight">
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{backgroundColor: record.userTeamColor}}
                    />
                    {record.userTeamCode}
                  </span>
                  <ArrowLeft
                    size={13}
                    className="rotate-180 shrink-0"
                    color={THEME.inkMuted}
                  />
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{backgroundColor: record.partnerTeamColor}}
                    />
                    {record.partnerTeamCode}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Trade Grade"
              className="min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <X size={16} />
            </button>
          </div>

          {/* Main Body */}
          <div className="p-4 [@media(max-height:450px)]:p-3 space-y-3.5 [@media(max-height:450px)]:space-y-2">
            {/* Hero Grade Badge + Concise Analyst Rationale */}
            <div
              className="rounded-2xl border p-3.5 [@media(max-height:450px)]:p-2.5 flex items-center gap-3.5"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: gradeStyle.border,
              }}>
              <div
                data-testid="trade-grade-letter-badge"
                className="w-16 h-16 sm:w-20 sm:h-20 [@media(max-height:450px)]:w-14 [@media(max-height:450px)]:h-14 rounded-2xl border-2 flex flex-col items-center justify-center shrink-0 shadow-lg"
                style={{
                  backgroundColor: gradeStyle.bg,
                  borderColor: gradeStyle.border,
                }}>
                <span
                  className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-extrabold leading-none tracking-tight"
                  style={{
                    fontFamily: THEME.fontDisplay,
                    color: gradeStyle.color,
                  }}>
                  {gradeReport.grade}
                </span>
                <span
                  className="text-[8.5px] font-mono font-extrabold uppercase tracking-wider mt-0.5"
                  style={{color: gradeStyle.color}}>
                  GRADE
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="px-2 py-0.5 rounded border text-[9.5px] font-mono font-extrabold uppercase tracking-wider"
                    style={{
                      backgroundColor: gradeStyle.bg,
                      borderColor: gradeStyle.border,
                      color: gradeStyle.color,
                    }}>
                    {gradeStyle.tierLabel}
                  </span>
                  <span
                    className="text-[10.5px] font-mono font-bold tabular-nums"
                    style={{color: THEME.inkMuted}}>
                    Payroll {formatCreditsM(record.userPayrollDeltaM, true)}
                  </span>
                </div>
                <p
                  data-testid="trade-grade-rationale"
                  className="text-xs sm:text-sm font-semibold leading-snug text-[#F3F7FB]">
                  {gradeReport.rationale}
                </p>
              </div>
            </div>

            {/* League Perception Delta Strip */}
            <div
              data-testid="trade-grade-perception-pill"
              className="rounded-xl border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono font-bold tabular-nums"
              style={deltaPillStyle}>
              <div className="flex items-center gap-2 min-w-0">
                <Shield size={14} className="shrink-0" />
                <span className="leading-snug">{deltaLabel}</span>
              </div>
              <span
                className="px-2 py-0.5 rounded border text-[10px] font-extrabold uppercase shrink-0"
                style={{
                  backgroundColor: tierSpec.bg,
                  borderColor: tierSpec.border,
                  color: tierSpec.color,
                }}>
                {tierSpec.tier}
              </span>
            </div>

            {gradeReport.stallNote && (
              <div
                className="text-[11px] font-mono leading-snug px-2.5 py-1.5 rounded-lg border"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkSecondary,
                }}>
                Note: {gradeReport.stallNote}
              </div>
            )}

            {/* Acquired vs Sent Summary Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div
                className="rounded-xl border p-2.5 space-y-1.5"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.emeraldBorder,
                }}>
                <div
                  className="text-[10px] font-mono font-extrabold uppercase tracking-wider"
                  style={{color: THEME.emerald}}>
                  {record.userTeamCode} Acquired ({record.userReceived.length})
                </div>
                <ul className="space-y-1">
                  {record.userReceived.map((a) => (
                    <li
                      key={a.id}
                      className="leading-snug text-[#F3F7FB] font-semibold">
                      • {a.label}
                      {a.sublabel && (
                        <span
                          className="block pl-2.5 font-mono font-normal text-[10px]"
                          style={{color: THEME.inkSecondary}}>
                          {a.sublabel}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div
                className="rounded-xl border p-2.5 space-y-1.5"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                <div
                  className="text-[10px] font-mono font-extrabold uppercase tracking-wider"
                  style={{color: THEME.gold}}>
                  {record.userTeamCode} Sent ({record.userSent.length})
                </div>
                <ul className="space-y-1">
                  {record.userSent.map((a) => (
                    <li
                      key={a.id}
                      className="leading-snug text-[#F3F7FB] font-semibold">
                      • {a.label}
                      {a.sublabel && (
                        <span
                          className="block pl-2.5 font-mono font-normal text-[10px]"
                          style={{color: THEME.inkSecondary}}>
                          {a.sublabel}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Optional Roster Adjustment Reminder */}
            {rosterLegalityMessage && (
              <div
                className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{
                  backgroundColor: THEME.goldSoft,
                  borderColor: THEME.goldBorder,
                  color: THEME.gold,
                }}>
                <span className="font-semibold leading-snug flex-1 min-w-0">
                  Roster Action Needed: {rosterLegalityMessage}
                </span>
                {onOpenRoster && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRoster();
                    }}
                    className="px-2.5 py-1.5 min-h-[34px] rounded-lg font-extrabold text-[11px] shrink-0"
                    style={{backgroundColor: THEME.gold, color: '#0A1118'}}>
                    Open Roster →
                  </button>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {onOpenGMProfile && (
                <button
                  type="button"
                  data-testid="trade-grade-open-gm-profile-btn"
                  onClick={() => {
                    onClose();
                    onOpenGMProfile();
                  }}
                  className="px-3 py-2 min-h-[44px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D] transition-colors inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkSecondary,
                  }}>
                  <Shield size={13} />
                  <span>View Perception Log</span>
                </button>
              )}
              <button
                type="button"
                data-testid="trade-grade-continue-btn"
                onClick={onClose}
                className="flex-1 sm:flex-none px-5 py-2.5 min-h-[44px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider transition-opacity hover:opacity-95 ml-auto"
                style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                Continue
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
