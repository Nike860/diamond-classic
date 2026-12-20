import {ArrowLeft, Sparkles, X} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {formatDateReadable} from '../baseballEngine';
import type {
  DilemmaDeltaPill,
  InsiderInterview,
  InsiderInterviewTone,
  InterviewExchange,
  SeasonState,
} from '../baseballTypes';
import {resolveTeamPalette, THEME} from '../constants';
import {
  getNormalizedInterviewExchanges,
  getPersonalityTraitLabel,
  getPlayerPersonalityTrait,
} from '../leagueWireEngine';
import {getSafeFanSentiment, getSafePlayerMorale} from '../utils/fanSentiment';
import {gameAudio} from '../utils/helper';
import {deltaPillStyle} from './DilemmaModal';
import {FanSentimentIconBadge} from './FanSentimentBadge';
import {PlayerPortrait} from './PlayerPortrait';

function contextPillStyle(tone?: InsiderInterviewTone): React.CSSProperties {
  switch (tone) {
    case 'TEAM_FIRST':
    case 'DETERMINED':
      return {
        backgroundColor: THEME.emeraldSoft,
        borderColor: THEME.emeraldBorder,
        color: THEME.emerald,
      };
    case 'CONFIDENT':
    case 'COMPETITIVE':
      return {
        backgroundColor: THEME.infoBg,
        borderColor: THEME.infoBorder,
        color: THEME.infoText,
      };
    case 'FRUSTRATED':
    case 'DEFENSIVE':
      return {
        backgroundColor: THEME.crimsonSoft,
        borderColor: THEME.crimsonBorder,
        color: THEME.crimson,
      };
    case 'BUSINESS_MINDED':
    case 'SPICY':
      return {
        backgroundColor: THEME.goldSoft,
        borderColor: THEME.goldBorder,
        color: THEME.gold,
      };
    case 'RESERVED':
    default:
      return {
        backgroundColor: 'rgba(148, 163, 184, 0.14)',
        borderColor: 'rgba(148, 163, 184, 0.36)',
        color: '#CBD5E1',
      };
  }
}

function triggerBadgeStyle(
  tag: InsiderInterview['triggerTag'],
): React.CSSProperties {
  switch (tag) {
    case 'HOT STREAK INTERVIEW':
      return {
        backgroundColor: THEME.emeraldSoft,
        borderColor: THEME.emeraldBorder,
        color: THEME.emerald,
      };
    case 'SLUMP CHECK-IN':
      return {
        backgroundColor: THEME.crimsonSoft,
        borderColor: THEME.crimsonBorder,
        color: THEME.crimson,
      };
    case 'TRADE RUMOR BUZZ':
    case 'CONTRACT YEAR CHECK-IN':
      return {
        backgroundColor: THEME.goldSoft,
        borderColor: THEME.goldBorder,
        color: THEME.gold,
      };
    case 'CROWD SENTIMENT SPOTLIGHT':
      return {
        backgroundColor: THEME.infoBg,
        borderColor: THEME.infoBorder,
        color: THEME.infoText,
      };
    default:
      return {
        backgroundColor: 'rgba(148, 163, 184, 0.14)',
        borderColor: 'rgba(148, 163, 184, 0.36)',
        color: '#CBD5E1',
      };
  }
}

export function InsiderInterviewModal({
  season,
  interview,
  onAcknowledgeInterview,
  onClose,
  zIndexClass = 'z-50',
}: {
  season: SeasonState;
  interview: InsiderInterview;
  onAcknowledgeInterview: (interviewId: string) => void;
  onClose: () => void;
  zIndexClass?: string;
}) {
  const userTeam = season.teams[season.userTeamId];
  const pal = resolveTeamPalette(userTeam);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);

  const exchanges: InterviewExchange[] = useMemo(
    () => getNormalizedInterviewExchanges(interview, userTeam?.city),
    [interview, userTeam?.city],
  );
  const totalSteps = exchanges.length;
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    setStepIndex(0);
  }, [interview.id]);

  const safeStepIndex = Math.max(0, Math.min(stepIndex, totalSteps - 1));
  const currentExchange = exchanges[safeStepIndex];
  const isLastStep = safeStepIndex >= totalSteps - 1;

  const livePlayer =
    userTeam?.roster.find((p) => p.id === interview.playerId) ??
    userTeam?.minorRoster?.find((p) => p.id === interview.playerId) ??
    null;

  const isResolved =
    Boolean(interview.resolved) ||
    Boolean(interview.effectsApplied) ||
    interview.status === 'COMPLETED';

  const displayMorale =
    isResolved && typeof interview.moraleAfter === 'number'
      ? interview.moraleAfter
      : livePlayer
        ? getSafePlayerMorale(livePlayer)
        : interview.moraleBefore;

  const displayFanSentiment =
    isResolved && typeof interview.fanSentimentAfter === 'number'
      ? interview.fanSentimentAfter
      : livePlayer
        ? getSafeFanSentiment(livePlayer)
        : interview.fanSentimentBefore;

  const traitLabel =
    interview.personalityTraitLabel ||
    (interview.personalityTrait
      ? getPersonalityTraitLabel(interview.personalityTrait)
      : livePlayer
        ? getPersonalityTraitLabel(getPlayerPersonalityTrait(livePlayer))
        : 'Competitive');

  const cumulativeImpactPills: DilemmaDeltaPill[] = isResolved
    ? interview.appliedDeltas?.length
      ? interview.appliedDeltas
      : [{label: 'Steady · No Change', tone: 'neutral'}]
    : interview.previewDeltas?.length
      ? interview.previewDeltas
      : [{label: 'Steady · No Change', tone: 'neutral'}];

  const exchangeImpactPills: DilemmaDeltaPill[] =
    currentExchange.impactPills?.length
      ? currentExchange.impactPills
      : [{label: 'Steady · No Change', tone: 'neutral'}];

  const scrollBodyTop = () => {
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  };

  const handlePrev = () => {
    if (safeStepIndex <= 0) return;
    gameAudio.playCrispClick();
    setStepIndex((prev) => Math.max(0, prev - 1));
    scrollBodyTop();
  };

  const handleNext = () => {
    if (safeStepIndex >= totalSteps - 1) return;
    gameAudio.playCrispClick();
    setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
    scrollBodyTop();
  };

  const handleFinishAction = () => {
    if (!isResolved) {
      onAcknowledgeInterview(interview.id);
    } else {
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`PLB Insider Interview: ${interview.playerName}`}
      data-testid="insider-interview-modal"
      data-playground-modal="true"
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-[2px]`}>
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}>
        {/* Sticky Header with Topic Badge + Sequential Step Indicator */}
        <div
          className="px-3.5 sm:px-4 py-2.5 [@media(max-height:450px)]:py-1.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <span
              className="px-2 py-0.5 rounded-md border text-[9.5px] font-mono font-extrabold uppercase tracking-wider shrink-0"
              style={triggerBadgeStyle(interview.triggerTag)}>
              {interview.triggerTag}
            </span>
            <span
              data-testid="interview-step-indicator"
              className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider tabular-nums shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: `${pal.accentColor}66`,
                color: pal.accentColor,
              }}>
              Question {safeStepIndex + 1} of {totalSteps}
            </span>
            <span
              className="hidden sm:inline text-[11px] font-mono truncate"
              style={{color: THEME.inkMuted}}>
              Day {interview.dayIndex + 1} · {formatDateReadable(interview.dateStr)}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Interview"
            className="min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <X size={16} />
          </button>
        </div>

        {/* Interactive Progress Dots Bar (When 2+ Questions) */}
        {totalSteps > 1 && (
          <div
            data-testid="interview-progress-bar"
            className="px-3.5 sm:px-4 py-1.5 border-b flex items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <span
              className="text-[10px] font-mono font-bold uppercase tracking-wider truncate"
              style={{color: THEME.inkSecondary}}>
              {currentExchange.stepLabel}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {exchanges.map((ex, idx) => {
                const isActive = idx === safeStepIndex;
                const isVisited = idx < safeStepIndex;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    aria-label={`Jump to Question ${idx + 1}: ${ex.stepLabel}`}
                    data-testid={`interview-step-dot-${idx}`}
                    onClick={() => {
                      if (idx === safeStepIndex) return;
                      gameAudio.playCrispClick();
                      setStepIndex(idx);
                      scrollBodyTop();
                    }}
                    className="h-2.5 rounded-full transition-all"
                    style={{
                      width: isActive ? 22 : 10,
                      backgroundColor: isActive
                        ? pal.accentColor
                        : isVisited
                          ? THEME.emerald
                          : THEME.borderStrong,
                    }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Scrollable Body */}
        <div
          ref={bodyScrollRef}
          className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-4 [@media(max-height:450px)]:p-2.5 space-y-3 [@media(max-height:450px)]:space-y-2">
          {/* Player Spotlight Header Card */}
          <div
            className="rounded-xl border p-3 [@media(max-height:450px)]:p-2 flex items-center gap-3"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <PlayerPortrait
              id={interview.playerId}
              name={interview.playerName}
              ethnicity={interview.ethnicity}
              age={interview.age}
              position={interview.position}
              jerseyNumber={interview.jerseyNumber}
              portraitSeed={interview.portraitSeed}
              primaryColor={userTeam?.primaryColor}
              secondaryColor={userTeam?.secondaryColor}
              accentColor={pal.accentColor}
              teamMonogram={pal.monogram}
              size="md"
              showJerseyBadge
              eager
            />
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2
                  className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-none truncate"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {interview.playerName}
                </h2>
                <span
                  className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderHairline,
                  }}>
                  {interview.position}
                </span>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                  style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                  OVR {interview.overall}
                </span>
                <span
                  className="text-[11px] font-mono"
                  style={{color: THEME.inkMuted}}>
                  Age {interview.age}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <span
                  data-testid="interview-player-trait-pill"
                  className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  {traitLabel}
                </span>
                <span
                  className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold tabular-nums"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderHairline,
                    color:
                      displayMorale >= 72
                        ? THEME.emerald
                        : displayMorale < 45
                          ? THEME.crimson
                          : THEME.inkPrimary,
                  }}>
                  Morale {displayMorale}%
                </span>
                <FanSentimentIconBadge
                  scoreOverride={displayFanSentiment}
                  showPct
                  showShortLabel
                  size="sm"
                />
              </div>

              <p
                className="text-[11px] leading-snug mt-1 [@media(max-height:450px)]:hidden"
                style={{color: THEME.inkSecondary}}>
                {interview.contextNote}
              </p>
            </div>
          </div>

          {/* Current Beat Reporter Question Box */}
          <div
            data-testid="interview-reporter-question"
            className="rounded-xl border p-3 sm:p-3.5 space-y-1.5"
            style={{
              backgroundColor: '#101B26',
              borderColor: `${pal.accentColor}55`,
            }}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono font-bold uppercase tracking-wider">
              <span style={{color: pal.accentColor}}>
                {currentExchange.reporterName}
              </span>
              <span style={{color: THEME.inkMuted}}>
                Q{safeStepIndex + 1} · {currentExchange.stepLabel}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-semibold leading-relaxed text-[#F3F7FB]">
              &ldquo;{currentExchange.question}&rdquo;
            </p>
          </div>

          {/* Current Autonomous Player Quote & Per-Question Micro-Impact */}
          <div
            data-testid="interview-autonomous-response"
            className="rounded-xl border p-3.5 space-y-3"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: currentExchange.isControversy
                ? THEME.crimsonBorder
                : THEME.borderStrong,
            }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="text-[10px] font-mono font-extrabold uppercase tracking-widest"
                style={{color: THEME.inkSecondary}}>
                {interview.playerName}&apos;s Response
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {currentExchange.isControversy && (
                  <span
                    data-testid="interview-controversy-badge"
                    className="px-2 py-0.5 rounded-md border text-[9.5px] font-mono font-extrabold uppercase tracking-wider"
                    style={{
                      backgroundColor: THEME.crimsonSoft,
                      borderColor: THEME.crimsonBorder,
                      color: THEME.crimson,
                    }}>
                    PRESS CONTROVERSY
                  </span>
                )}
                <span
                  data-testid="interview-context-pill"
                  className="px-2.5 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider"
                  style={contextPillStyle(currentExchange.tone)}>
                  {currentExchange.toneLabel}
                </span>
              </div>
            </div>

            <blockquote
              data-testid="interview-player-quote"
              className="text-sm sm:text-[15px] leading-relaxed italic font-medium text-[#F3F7FB] pl-3 border-l-2"
              style={{
                borderColor: currentExchange.isControversy
                  ? THEME.crimson
                  : pal.accentColor,
              }}>
              {currentExchange.quote}
            </blockquote>

            {/* Per-Question Micro-Impact Preview */}
            <div
              data-testid="interview-step-impact"
              className="pt-2 border-t flex flex-wrap items-center gap-1.5"
              style={{borderColor: THEME.borderHairline}}>
              <span
                className="text-[10px] font-mono font-bold uppercase tracking-wider mr-0.5"
                style={{color: THEME.inkMuted}}>
                {totalSteps > 1
                  ? `Q${safeStepIndex + 1} Reaction:`
                  : isResolved
                    ? 'Applied Impact:'
                    : 'Impact:'}
              </span>
              {exchangeImpactPills.map((d, idx) => (
                <span
                  key={`step_imp_${safeStepIndex}_${idx}`}
                  className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold tabular-nums"
                  style={deltaPillStyle(d.tone)}>
                  {d.label}
                </span>
              ))}
            </div>

            {/* Brief Desk Take for This Answer */}
            {currentExchange.reactionSummary && (
              <div
                className="rounded-lg border px-2.5 py-2 space-y-1 text-xs"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: THEME.borderHairline,
                }}>
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-mono font-extrabold uppercase tracking-wider"
                    style={{
                      color: currentExchange.isControversy
                        ? THEME.crimson
                        : currentExchange.spotlightTag === 'Viral Soundbite' ||
                            currentExchange.spotlightTag === 'Media Stir' ||
                            currentExchange.spotlightTag === 'Media Buzz' ||
                            currentExchange.spotlightTag === 'Clubhouse Tension'
                          ? THEME.gold
                          : currentExchange.spotlightTag === 'Steady Presence'
                            ? '#CBD5E1'
                            : THEME.emerald,
                    }}>
                    <Sparkles size={11} />
                    <span>
                      {currentExchange.spotlightTag || 'PLB Wire Desk'}
                    </span>
                  </span>
                  {safeStepIndex === 0 &&
                    interview.situationFactors &&
                    interview.situationFactors.length > 0 && (
                      <span
                        className="text-[10px] font-mono"
                        style={{color: THEME.inkMuted}}>
                        {interview.situationFactors.join(' · ')}
                      </span>
                    )}
                </div>
                <p
                  className="text-xs leading-snug"
                  style={{color: THEME.inkSecondary}}>
                  {currentExchange.reactionSummary}
                </p>
              </div>
            )}
          </div>

          {/* Final Step: Aggregated CUMULATIVE IMPACT Card across all 2–3 Questions */}
          {isLastStep && (
            <div
              data-testid="interview-cumulative-impact"
              className="rounded-xl border p-3 sm:p-3.5 space-y-2"
              style={{
                backgroundColor: '#101B26',
                borderColor: `${pal.accentColor}66`,
              }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="text-[10.5px] font-mono font-extrabold uppercase tracking-widest"
                  style={{color: pal.accentColor}}>
                  {isResolved
                    ? `APPLIED CUMULATIVE IMPACT (${totalSteps} Q&A)`
                    : `CUMULATIVE IMPACT (${totalSteps} Q&A)`}
                </span>
                {interview.situationFactors &&
                  interview.situationFactors.length > 0 && (
                    <span
                      className="text-[10px] font-mono"
                      style={{color: THEME.inkMuted}}>
                      {interview.situationFactors.join(' · ')}
                    </span>
                  )}
              </div>
              <div
                data-testid="interview-impact-summary"
                className="flex flex-wrap items-center gap-1.5">
                {cumulativeImpactPills.map((d, idx) => (
                  <span
                    key={`cum_imp_${idx}`}
                    data-testid={`interview-impact-pill-${idx}`}
                    className="px-2.5 py-1 rounded-md border text-[11px] font-mono font-extrabold tabular-nums"
                    style={deltaPillStyle(d.tone)}>
                    {d.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer — Sequential Prev / Next Question -> Continue / Close */}
        <div
          className="px-3.5 sm:px-4 py-2.5 [@media(max-height:450px)]:py-2 border-t flex items-center gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          {safeStepIndex > 0 && (
            <button
              type="button"
              data-testid="interview-prev-btn"
              onClick={handlePrev}
              className="px-3.5 py-2.5 min-h-[48px] [@media(max-height:450px)]:min-h-[42px] rounded-xl border font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1 hover:bg-[#1C2C3D] transition-colors shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              <ArrowLeft size={14} />
              <span>Prev</span>
            </button>
          )}

          {!isLastStep ? (
            <button
              type="button"
              data-testid="interview-next-btn"
              onClick={handleNext}
              className="flex-1 py-2.5 min-h-[48px] [@media(max-height:450px)]:min-h-[42px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider transition-opacity hover:opacity-95"
              style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
              Next Question →
            </button>
          ) : (
            <button
              type="button"
              data-testid="interview-continue-btn"
              onClick={handleFinishAction}
              className="flex-1 py-2.5 min-h-[48px] [@media(max-height:450px)]:min-h-[42px] rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wider transition-opacity hover:opacity-95"
              style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
              {isResolved ? 'Close' : 'Continue'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
