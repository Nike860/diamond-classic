import {Clock, Sparkles, X} from 'lucide-react';
import React from 'react';
import type {
  ProspectScoutingReadyAlert,
  SeasonState,
} from '../baseballTypes';
import {resolveTeamPalette, THEME} from '../constants';
import {
  getHeadScoutSpeedProfile,
  getStaffLetterGrade,
} from '../staffEngine';
import {PlayerPortrait} from './PlayerPortrait';

export function ProspectScoutingReadyModal({
  season,
  alert,
  onOpenDraftAndScouting,
  onLater,
}: {
  season: SeasonState;
  alert: ProspectScoutingReadyAlert;
  onOpenDraftAndScouting: () => void;
  onLater: () => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  const pal = resolveTeamPalette(userTeam);
  const headScout = userTeam?.staff?.headScout;
  const hasFilledScout = Boolean(headScout && !headScout.vacant);
  const scoutGrade = headScout?.grade ?? 35;
  const scoutLetter = getStaffLetterGrade(scoutGrade);
  const speedProfile = getHeadScoutSpeedProfile(scoutGrade);
  const isOpenWindow = alert.kind === 'WINDOW_OPEN';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alert.headline}
      data-testid="prospect-scouting-ready-modal"
      data-playground-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-[2px]"
      onClick={onLater}>
      <div
        className="w-[calc(100vw-1rem)] max-w-md max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: isOpenWindow ? THEME.infoBorder : THEME.emeraldBorder,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Crisp Header */}
        <div
          className="px-3.5 sm:px-4 py-2.5 [@media(max-height:450px)]:py-1.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: isOpenWindow
                  ? THEME.infoBg
                  : THEME.emeraldSoft,
                borderColor: isOpenWindow
                  ? THEME.infoBorder
                  : THEME.emeraldBorder,
                color: isOpenWindow ? THEME.infoText : THEME.emerald,
              }}>
              <Sparkles size={15} />
            </span>
            <div className="min-w-0">
              <div
                className="text-[9.5px] font-mono font-extrabold uppercase tracking-widest leading-none"
                style={{
                  color: isOpenWindow ? THEME.infoText : THEME.emerald,
                }}>
                {isOpenWindow
                  ? `${season.year} DRAFT CLASS UNLOCKED`
                  : 'SCOUTING REPORT COMPLETE'}
              </div>
              <h2
                data-testid="scouting-ready-headline"
                className="text-base sm:text-lg font-extrabold uppercase tracking-tight leading-tight truncate mt-0.5"
                style={{fontFamily: THEME.fontDisplay}}>
                {alert.headline}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onLater}
            aria-label="Dismiss Scouting Notification"
            className="min-w-[36px] min-h-[36px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-4 [@media(max-height:450px)]:p-2.5 space-y-3 [@media(max-height:450px)]:space-y-2">
          {/* Head Scout Identity Strip */}
          <div
            className="rounded-xl border p-2.5 flex items-center gap-3"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            {hasFilledScout && headScout ? (
              <PlayerPortrait
                id={headScout.id}
                name={headScout.name}
                ethnicity={headScout.ethnicity ?? 'white'}
                age={headScout.age}
                portraitSeed={headScout.portraitSeed ?? 1}
                primaryColor={userTeam?.primaryColor}
                secondaryColor={userTeam?.secondaryColor}
                accentColor={pal.accentColor}
                teamMonogram={pal.monogram}
                isCoach
                staffRole="HEAD_SCOUT"
                size="md"
              />
            ) : (
              <div
                className="w-12 h-12 rounded-lg border flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkSecondary,
                }}>
                <Sparkles size={20} />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs sm:text-sm font-extrabold truncate text-[#F3F7FB]">
                  {hasFilledScout && headScout
                    ? headScout.name
                    : 'Interim Scouting Desk'}
                </span>
                <span
                  className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold tabular-nums shrink-0"
                  style={{
                    backgroundColor: isOpenWindow
                      ? THEME.infoBg
                      : THEME.emeraldSoft,
                    borderColor: isOpenWindow
                      ? THEME.infoBorder
                      : THEME.emeraldBorder,
                    color: isOpenWindow ? THEME.infoText : THEME.emerald,
                  }}>
                  HEAD SCOUT · {scoutLetter} ({scoutGrade})
                </span>
              </div>
              <div
                className="text-[11px] font-mono tabular-nums"
                style={{color: THEME.inkSecondary}}>
                Pace: {speedProfile.rangeLabel} ·{' '}
                {alert.scoutedCount} scouted / {alert.unscoutedCount} remaining
              </div>
            </div>
          </div>

          {/* 1-2 Sentence Concise Status Summary */}
          <p
            data-testid="scouting-ready-summary"
            className="text-xs sm:text-sm leading-relaxed"
            style={{color: THEME.inkPrimary}}>
            {alert.summary}
          </p>

          {/* Compact Countdown & Queue Readout */}
          <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
            <div
              className="rounded-xl border px-2.5 py-2"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
              }}>
              <div
                className="text-[9.5px] uppercase font-bold"
                style={{color: THEME.inkMuted}}>
                Available to Scout
              </div>
              <div
                className="text-sm font-extrabold mt-0.5"
                style={{color: THEME.emerald}}>
                {alert.unscoutedCount} Prospects
              </div>
            </div>
            <div
              className="rounded-xl border px-2.5 py-2"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
              }}>
              <div
                className="text-[9.5px] uppercase font-bold flex items-center gap-1"
                style={{color: THEME.inkMuted}}>
                <Clock size={10} />
                <span>Until Day 110 Draft</span>
              </div>
              <div
                className="text-sm font-extrabold mt-0.5"
                style={{color: THEME.infoText}}>
                {alert.daysUntilDraft}{' '}
                {alert.daysUntilDraft === 1 ? 'Day' : 'Days'} Left
              </div>
            </div>
          </div>
        </div>

        {/* Action Footer */}
        <div
          className="px-3.5 sm:px-4 py-2.5 [@media(max-height:450px)]:py-2 border-t grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 sm:grid-cols-[1fr_auto] gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <button
            type="button"
            data-testid="scouting-ready-open-draft-btn"
            onClick={onOpenDraftAndScouting}
            className="px-4 py-2.5 min-h-[44px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-1.5 transition-opacity hover:opacity-95 active:scale-[0.99]"
            style={{
              backgroundColor: isOpenWindow ? THEME.infoText : THEME.emerald,
              color: '#0A1118',
            }}>
            <span>Open Draft &amp; Scouting →</span>
          </button>
          <button
            type="button"
            data-testid="scouting-ready-later-btn"
            onClick={onLater}
            className="px-4 py-2.5 min-h-[44px] rounded-xl border font-bold text-xs sm:text-sm hover:bg-[#1C2C3D] transition-colors"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            Later
          </button>
        </div>
      </div>
    </div>
  );
}
