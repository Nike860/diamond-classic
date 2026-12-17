import {
  Info,
  Shield,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import React from 'react';
import {formatDateReadable} from '../baseballEngine';
import type {
  DilemmaChoiceTag,
  DilemmaDeltaPill,
  DilemmaEvent,
  DilemmaSpeakerRole,
  Player,
  ResolvedDilemma,
  SeasonState,
} from '../baseballTypes';
import {resolveTeamPalette, THEME} from '../constants';
import {
  getDilemmaCategoryBadgeStyle,
  getGMReputationBadgeSpec,
} from '../dilemmaEngine';
import {formatCreditsM} from '../franchiseEngine';
import {getStaffByRole, STAFF_ROLE_META} from '../staffEngine';
import {
  buildStaffFanPulse,
  getSafePlayerMorale,
  getSafeStaffMorale,
} from '../utils/fanSentiment';
import {
  FanSentimentIconBadge,
  StaffFanSentimentBadge,
} from './FanSentimentBadge';
import {PlayerPortrait} from './PlayerPortrait';

function choiceTagStyle(tone: DilemmaChoiceTag['tone']): React.CSSProperties {
  switch (tone) {
    case 'emerald':
      return {
        backgroundColor: THEME.emeraldSoft,
        borderColor: THEME.emeraldBorder,
        color: THEME.emerald,
      };
    case 'crimson':
      return {
        backgroundColor: THEME.crimsonSoft,
        borderColor: THEME.crimsonBorder,
        color: THEME.crimson,
      };
    case 'gold':
      return {
        backgroundColor: THEME.goldSoft,
        borderColor: THEME.goldBorder,
        color: THEME.gold,
      };
    case 'info':
      return {
        backgroundColor: THEME.infoBg,
        borderColor: THEME.infoBorder,
        color: THEME.infoText,
      };
    default:
      return {
        backgroundColor: THEME.surfaceRecessed,
        borderColor: THEME.borderHairline,
        color: THEME.inkSecondary,
      };
  }
}

export function deltaPillStyle(
  tone: DilemmaDeltaPill['tone'],
): React.CSSProperties {
  switch (tone) {
    case 'positive':
      return {
        backgroundColor: THEME.emeraldSoft,
        borderColor: THEME.emeraldBorder,
        color: THEME.emerald,
      };
    case 'negative':
      return {
        backgroundColor: THEME.crimsonSoft,
        borderColor: THEME.crimsonBorder,
        color: THEME.crimson,
      };
    case 'gold':
      return {
        backgroundColor: THEME.goldSoft,
        borderColor: THEME.goldBorder,
        color: THEME.gold,
      };
    default:
      return {
        backgroundColor: THEME.infoBg,
        borderColor: THEME.infoBorder,
        color: THEME.infoText,
      };
  }
}

/**
 * Bespoke styled SVG character portrait emblem for non-player Front Office
 * speakers (Owner, Beat Reporter, Sponsor, Head Scout, Clubhouse Captain).
 */
function SpeakerPersonaPortrait({
  role,
  accent,
}: {
  role: DilemmaSpeakerRole;
  accent: string;
}) {
  const paletteMap: Record<
    DilemmaSpeakerRole,
    {bg: string; border: string; fg: string; badge: string}
  > = {
    OWNER: {
      bg: 'rgba(245, 158, 11, 0.16)',
      border: 'rgba(245, 158, 11, 0.48)',
      fg: '#F59E0B',
      badge: 'OWN',
    },
    REPORTER: {
      bg: 'rgba(56, 189, 248, 0.16)',
      border: 'rgba(56, 189, 248, 0.48)',
      fg: '#38BDF8',
      badge: 'PRESS',
    },
    SPONSOR: {
      bg: 'rgba(16, 185, 129, 0.16)',
      border: 'rgba(16, 185, 129, 0.48)',
      fg: '#34D399',
      badge: 'PARTNER',
    },
    SCOUT: {
      bg: 'rgba(192, 132, 252, 0.16)',
      border: 'rgba(192, 132, 252, 0.48)',
      fg: '#C084FC',
      badge: 'SCOUT',
    },
    CAPTAIN: {
      bg: 'rgba(16, 185, 129, 0.16)',
      border: 'rgba(16, 185, 129, 0.48)',
      fg: accent,
      badge: 'CAPT',
    },
    STAFF: {
      bg: THEME.surfaceRecessed,
      border: THEME.borderStrong,
      fg: accent,
      badge: 'STAFF',
    },
    PLAYER: {
      bg: THEME.surfaceRecessed,
      border: THEME.borderStrong,
      fg: accent,
      badge: 'CLUB',
    },
  };

  const spec = paletteMap[role] ?? paletteMap.OWNER;

  return (
    <div
      className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-xl border flex items-center justify-center shrink-0 overflow-hidden shadow-md"
      style={{
        backgroundColor: spec.bg,
        borderColor: spec.border,
      }}>
      <svg
        width="34"
        height="34"
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true">
        {/* Stylized executive / persona bust */}
        <circle
          cx="18"
          cy="12"
          r="5.6"
          fill={spec.fg}
          fillOpacity="0.22"
          stroke={spec.fg}
          strokeWidth="1.8"
        />
        <path
          d="M7.5 30C8.4 23.4 12.6 20.5 18 20.5C23.4 20.5 27.6 23.4 28.5 30"
          fill={spec.fg}
          fillOpacity="0.16"
          stroke={spec.fg}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {role === 'OWNER' && (
          <path
            d="M18 20.8L16 26.5L18 29L20 26.5L18 20.8Z"
            fill={spec.fg}
          />
        )}
        {role === 'REPORTER' && (
          <rect
            x="23.5"
            y="14"
            width="5"
            height="8"
            rx="2.5"
            fill={spec.fg}
            fillOpacity="0.85"
          />
        )}
        {role === 'SCOUT' && (
          <circle
            cx="26"
            cy="12"
            r="3.2"
            stroke={spec.fg}
            strokeWidth="1.6"
            fill="#0A1118"
          />
        )}
        {role === 'SPONSOR' && (
          <polygon
            points="27,7 28.4,10.2 31.8,10.5 29.2,12.7 30,16 27,14.2 24,16 24.8,12.7 22.2,10.5 25.6,10.2"
            fill={spec.fg}
          />
        )}
      </svg>
      <span
        className="absolute bottom-0 inset-x-0 text-center text-[8px] font-mono font-extrabold tracking-wider py-[1px]"
        style={{
          backgroundColor: 'rgba(10, 17, 24, 0.82)',
          color: spec.fg,
        }}>
        {spec.badge}
      </span>
    </div>
  );
}

export function DilemmaModal({
  season,
  activeDilemma,
  lastResolution,
  onSelectChoice,
  onContinueAfterResolution,
  onOpenPlayerCard,
}: {
  season: SeasonState;
  activeDilemma: DilemmaEvent | null;
  lastResolution: ResolvedDilemma | null;
  onSelectChoice: (choiceKey: 'A' | 'B' | 'C') => void;
  onContinueAfterResolution: () => void;
  onOpenPlayerCard?: (player: Player, teamId?: string) => void;
}) {
  if (!activeDilemma && !lastResolution) return null;

  const userTeam = season.teams[season.userTeamId];
  const pal = resolveTeamPalette(userTeam);

  const findSubjectPlayer = (id?: string): Player | null => {
    if (!id || !userTeam) return null;
    return (
      userTeam.roster.find((p) => p.id === id) ??
      (userTeam.minorRoster ?? []).find((p) => p.id === id) ??
      null
    );
  };

  // =========================================================================
  // VIEW B: IMMEDIATE DECISION OUTCOME (EXACT STAT DELTAS + CONTINUE)
  // =========================================================================
  if (!activeDilemma && lastResolution) {
    const catStyle = getDilemmaCategoryBadgeStyle(lastResolution.category);
    const repBadge = getGMReputationBadgeSpec(lastResolution.reputationAfter);

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Front Office Decision Outcome: ${lastResolution.title}`}
        data-playground-modal="true"
        data-testid="dilemma-outcome-modal"
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[3px] flex items-center justify-center p-2 sm:p-4">
        <div
          className="w-[calc(100vw-1rem)] max-w-xl max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderStrong,
            color: THEME.inkPrimary,
            boxShadow: `0 24px 60px rgba(0, 0, 0, 0.65), 0 0 0 1px ${pal.accentColor}28`,
          }}>
          {/* Top Accent Glow Hairline */}
          <div
            className="h-1 w-full shrink-0"
            style={{
              background: `linear-gradient(90deg, ${pal.accentColor} 0%, ${THEME.emerald} 100%)`,
            }}
          />

          {/* Sticky Header */}
          <div
            className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: catStyle.bg,
                  borderColor: catStyle.border,
                  color: catStyle.color,
                }}>
                {lastResolution.categoryLabel}
              </span>
              <span
                className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider inline-flex items-center gap-1"
                style={{
                  backgroundColor: THEME.emeraldSoft,
                  borderColor: THEME.emeraldBorder,
                  color: THEME.emerald,
                }}>
                <Star size={11} />
                DECISION LOGGED
              </span>
            </div>
            <span
              className="text-[11px] font-mono tabular-nums shrink-0"
              style={{color: THEME.inkMuted}}>
              {formatDateReadable(lastResolution.dateStr)}
            </span>
          </div>

          {/* Scrollable Outcome Body */}
          <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-4 sm:p-5 space-y-4">
            <div className="space-y-1.5">
              <div
                className="text-[10px] font-mono font-bold uppercase tracking-widest"
                style={{color: pal.accentColor}}>
                OPTION {lastResolution.chosenKey} SELECTED ·{' '}
                {lastResolution.chosenTitle}
              </div>
              <h2
                className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight leading-tight"
                style={{fontFamily: THEME.fontDisplay}}>
                {lastResolution.title}
              </h2>
              <p
                className="text-xs sm:text-sm leading-relaxed"
                style={{color: THEME.inkSecondary}}>
                {lastResolution.outcomeText}
              </p>
            </div>

            {/* Exact Applied Stat Changes */}
            <div
              className="rounded-xl border p-3.5 space-y-2.5"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
              }}>
              <div
                className="text-[10px] font-mono font-bold uppercase tracking-widest"
                style={{color: THEME.inkMuted}}>
                IMMEDIATE FRANCHISE IMPACT
              </div>
              {lastResolution.deltas.length > 0 ? (
                <div
                  data-testid="dilemma-outcome-deltas"
                  className="flex flex-wrap gap-1.5">
                  {lastResolution.deltas.map((d, idx) => (
                    <span
                      key={`${d.label}_${idx}`}
                      className="px-2.5 py-1 rounded-lg border text-xs font-mono font-bold tabular-nums"
                      style={deltaPillStyle(d.tone)}>
                      {d.label}
                    </span>
                  ))}
                </div>
              ) : (
                <div
                  className="text-xs font-mono"
                  style={{color: THEME.inkSecondary}}>
                  No immediate ledger stat changes.
                </div>
              )}
            </div>

            {/* GM Reputation Style Shift Banner (if changed) or Current Style */}
            <div
              className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: lastResolution.reputationShifted
                  ? repBadge.bg
                  : THEME.surfaceRecessed,
                borderColor: lastResolution.reputationShifted
                  ? repBadge.border
                  : THEME.borderHairline,
              }}>
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles
                  size={15}
                  color={repBadge.color}
                  className="shrink-0"
                />
                <div className="min-w-0">
                  <div
                    className="text-[10px] font-mono font-bold uppercase tracking-wider"
                    style={{
                      color: lastResolution.reputationShifted
                        ? repBadge.color
                        : THEME.inkMuted,
                    }}>
                    {lastResolution.reputationShifted
                      ? 'GM REPUTATION STYLE SHIFTED!'
                      : 'FRONT OFFICE REPUTATION STYLE'}
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-[#F3F7FB] truncate">
                    {lastResolution.reputationShifted
                      ? `${lastResolution.reputationBefore} → ${lastResolution.reputationAfter}`
                      : lastResolution.reputationAfter}
                  </div>
                </div>
              </div>
              <span
                className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider shrink-0"
                style={{
                  backgroundColor: repBadge.bg,
                  borderColor: repBadge.border,
                  color: repBadge.color,
                }}>
                {repBadge.shortTag}
              </span>
            </div>
          </div>

          {/* Sticky Footer */}
          <div
            className="px-4 py-3 border-t flex items-center justify-end gap-2 shrink-0"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <button
              type="button"
              autoFocus
              data-testid="dilemma-outcome-continue-btn"
              onClick={onContinueAfterResolution}
              className="w-full sm:w-auto min-w-[160px] min-h-[48px] px-6 py-2.5 rounded-xl font-extrabold text-sm uppercase tracking-wider transition-opacity hover:opacity-95 shadow-lg"
              style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
              Continue
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW A: ACTIVE URGENT FRONT OFFICE DILEMMA (A / B / C CHOICE CARDS)
  // =========================================================================
  if (!activeDilemma) return null;
  const catStyle = getDilemmaCategoryBadgeStyle(activeDilemma.category);
  const subjectPlayer = findSubjectPlayer(activeDilemma.subjectPlayerId);
  const secondaryPlayer = findSubjectPlayer(activeDilemma.secondaryPlayerId);
  const subjectStaff =
    activeDilemma.subjectStaffRole && userTeam?.staff
      ? getStaffByRole(userTeam.staff, activeDilemma.subjectStaffRole) ?? null
      : null;
  const usePlayerPortrait =
    Boolean(subjectPlayer) && activeDilemma.speakerRole === 'PLAYER';
  const useStaffPortrait =
    Boolean(subjectStaff) &&
    !usePlayerPortrait &&
    (activeDilemma.speakerRole === 'STAFF' ||
      activeDilemma.speakerRole === 'SCOUT');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Front Office Decision: ${activeDilemma.title}`}
      data-playground-modal="true"
      data-testid="dilemma-decision-modal"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[3px] flex items-center justify-center p-2 sm:p-4">
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[calc(100dvh-16px)] sm:max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
          boxShadow: `0 24px 60px rgba(0, 0, 0, 0.7), 0 0 0 1px ${pal.accentColor}30`,
        }}>
        {/* Top Team Accent Glow Bar */}
        <div
          className="h-1 w-full shrink-0"
          style={{
            background: `linear-gradient(90deg, ${pal.accentColor} 0%, ${catStyle.color} 100%)`,
          }}
        />

        {/* Sticky Non-Scrolling Header */}
        <div
          className="px-3.5 sm:px-5 py-3 border-b space-y-2.5 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          {/* Top Badge Strip */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: catStyle.bg,
                  borderColor: catStyle.border,
                  color: catStyle.color,
                }}>
                {activeDilemma.categoryLabel}
              </span>
              <span
                className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider inline-flex items-center gap-1"
                style={{
                  backgroundColor: activeDilemma.isFollowUp
                    ? THEME.goldSoft
                    : THEME.crimsonSoft,
                  borderColor: activeDilemma.isFollowUp
                    ? THEME.goldBorder
                    : THEME.crimsonBorder,
                  color: activeDilemma.isFollowUp ? THEME.gold : THEME.crimson,
                }}>
                {activeDilemma.isFollowUp ? (
                  <Zap size={10} />
                ) : (
                  <Info size={10} />
                )}
                {activeDilemma.isFollowUp ? 'FOLLOW-UP' : 'URGENT DECISION'}
              </span>
            </div>
            <span
              className="text-[11px] font-mono tabular-nums shrink-0"
              style={{color: THEME.inkMuted}}>
              Day {activeDilemma.dayIndex + 1} ·{' '}
              {formatDateReadable(activeDilemma.dateStr)}
            </span>
          </div>

          {/* Character Portrait Icon + Title Block (Interactive when featuring a Player) */}
          {usePlayerPortrait && subjectPlayer && userTeam && onOpenPlayerCard ? (
            <button
              type="button"
              data-testid="dilemma-inspect-subject-player"
              aria-label={`Inspect ${subjectPlayer.name} Player Profile Card`}
              title={`Tap to open ${subjectPlayer.name} Player Profile Card`}
              onClick={() => onOpenPlayerCard(subjectPlayer, userTeam.id)}
              className="group w-full text-left flex items-center gap-3 min-w-0 min-h-[56px] rounded-xl border border-transparent hover:border-[var(--team-accent)] hover:bg-[#1B2B3C] active:scale-[0.995] p-1.5 -m-1.5 cursor-pointer transition focus:outline-none focus:ring-2 focus:ring-white/40">
              <PlayerPortrait
                id={subjectPlayer.id}
                name={subjectPlayer.name}
                ethnicity={subjectPlayer.ethnicity}
                age={subjectPlayer.age}
                position={subjectPlayer.position}
                jerseyNumber={subjectPlayer.jerseyNumber}
                portraitSeed={subjectPlayer.portraitSeed}
                primaryColor={userTeam.primaryColor}
                secondaryColor={userTeam.secondaryColor}
                accentColor={pal.accentColor}
                teamMonogram={pal.monogram}
                size="md"
                showJerseyBadge
                eager
              />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                  <span
                    className="font-bold truncate group-hover:underline"
                    style={{color: pal.accentColor}}>
                    {activeDilemma.speakerName}
                  </span>
                  <span style={{color: THEME.inkMuted}}>·</span>
                  <span
                    className="truncate"
                    style={{color: THEME.inkSecondary}}>
                    {activeDilemma.speakerTitle}
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-bold uppercase tracking-wider inline-flex items-center gap-0.5 shrink-0 transition-opacity opacity-85 group-hover:opacity-100"
                    style={{
                      backgroundColor: THEME.infoBg,
                      borderColor: THEME.infoBorder,
                      color: THEME.infoText,
                    }}>
                    Inspect →
                  </span>
                </div>
                <h2
                  className="text-lg sm:text-2xl font-extrabold uppercase tracking-tight leading-tight mt-0.5 text-white"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {activeDilemma.title}
                </h2>
              </div>
            </button>
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              {usePlayerPortrait && subjectPlayer && userTeam ? (
                <PlayerPortrait
                  id={subjectPlayer.id}
                  name={subjectPlayer.name}
                  ethnicity={subjectPlayer.ethnicity}
                  age={subjectPlayer.age}
                  position={subjectPlayer.position}
                  jerseyNumber={subjectPlayer.jerseyNumber}
                  portraitSeed={subjectPlayer.portraitSeed}
                  primaryColor={userTeam.primaryColor}
                  secondaryColor={userTeam.secondaryColor}
                  accentColor={pal.accentColor}
                  teamMonogram={pal.monogram}
                  size="md"
                  showJerseyBadge
                  eager
                />
              ) : useStaffPortrait && subjectStaff && userTeam ? (
                <PlayerPortrait
                  id={subjectStaff.id}
                  name={subjectStaff.name}
                  ethnicity={subjectStaff.ethnicity ?? 'white'}
                  age={subjectStaff.age}
                  portraitSeed={subjectStaff.portraitSeed ?? 1}
                  primaryColor={userTeam.primaryColor}
                  secondaryColor={userTeam.secondaryColor}
                  accentColor={pal.accentColor}
                  teamMonogram={pal.monogram}
                  isCoach
                  staffRole={subjectStaff.role}
                  size="md"
                  eager
                />
              ) : (
                <SpeakerPersonaPortrait
                  role={activeDilemma.speakerRole}
                  accent={pal.accentColor}
                />
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                  <span
                    className="font-bold truncate"
                    style={{color: pal.accentColor}}>
                    {activeDilemma.speakerName}
                  </span>
                  <span style={{color: THEME.inkMuted}}>·</span>
                  <span
                    className="truncate"
                    style={{color: THEME.inkSecondary}}>
                    {activeDilemma.speakerTitle}
                  </span>
                </div>
                <h2
                  className="text-lg sm:text-2xl font-extrabold uppercase tracking-tight leading-tight mt-0.5 text-white"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {activeDilemma.title}
                </h2>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Middle Content: Scenario Copy + Live Context + A/B/C Choices */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-5 space-y-3.5">
          {/* Context-Aware Scenario Description */}
          <div
            className="rounded-xl border p-3.5 text-xs sm:text-sm leading-relaxed"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            {activeDilemma.description}
          </div>

          {/* Decoupled Player Morale vs. Player Fan Sentiment Context Strip */}
          {subjectPlayer && (
            <div
              data-testid="dilemma-player-sentiment-strip"
              className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono"
              style={{
                backgroundColor: '#0E1722',
                borderColor: THEME.borderHairline,
              }}>
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                {onOpenPlayerCard && userTeam ? (
                  <button
                    type="button"
                    data-testid="dilemma-strip-subject-player"
                    aria-label={`Inspect ${subjectPlayer.name} Player Profile Card`}
                    onClick={() => onOpenPlayerCard(subjectPlayer, userTeam.id)}
                    className="group inline-flex items-center gap-1 rounded-md border border-transparent hover:border-[var(--team-accent)] hover:bg-[#1B2B3C] px-1.5 py-0.5 -ml-1.5 cursor-pointer transition min-w-0">
                    <span className="font-bold text-[#F3F7FB] truncate group-hover:underline">
                      {subjectPlayer.name}
                    </span>
                    <span
                      className="text-[9.5px] font-bold shrink-0"
                      style={{color: THEME.infoText}}>
                      Card →
                    </span>
                  </button>
                ) : (
                  <span className="font-bold text-[#F3F7FB] truncate">
                    {subjectPlayer.name}:
                  </span>
                )}
                <span style={{color: THEME.inkSecondary}}>
                  Morale{' '}
                  <strong className="text-[#F3F7FB]">
                    {getSafePlayerMorale(subjectPlayer)}%
                  </strong>
                </span>
                <span style={{color: THEME.inkMuted}}>·</span>
                <span className="inline-flex items-center gap-1">
                  <span style={{color: THEME.inkSecondary}}>Fans:</span>
                  <FanSentimentIconBadge
                    player={subjectPlayer}
                    size="xs"
                    showPct
                    showShortLabel
                  />
                </span>
              </div>
              {secondaryPlayer && (
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span style={{color: THEME.inkMuted}}>vs.</span>
                  {onOpenPlayerCard && userTeam ? (
                    <button
                      type="button"
                      data-testid="dilemma-inspect-secondary-player"
                      aria-label={`Inspect ${secondaryPlayer.name} Player Profile Card`}
                      title={`Tap to inspect ${secondaryPlayer.name} (${secondaryPlayer.position})`}
                      onClick={() =>
                        onOpenPlayerCard(secondaryPlayer, userTeam.id)
                      }
                      className="group inline-flex items-center gap-1 rounded-md border border-[#223142] bg-[#121C27] hover:border-[var(--team-accent)] hover:bg-[#1B2B3C] px-2 py-0.5 cursor-pointer transition min-w-0">
                      <span className="font-semibold text-[#F3F7FB] truncate group-hover:underline">
                        {secondaryPlayer.position}{' '}
                        {secondaryPlayer.name.split(' ').slice(-1)[0]}
                      </span>
                      <FanSentimentIconBadge
                        player={secondaryPlayer}
                        size="xs"
                        showPct
                      />
                      <span
                        className="text-[9.5px] font-bold shrink-0"
                        style={{color: THEME.infoText}}>
                        →
                      </span>
                    </button>
                  ) : (
                    <>
                      <span className="font-semibold text-[#F3F7FB] truncate">
                        {secondaryPlayer.name.split(' ').slice(-1)[0]}
                      </span>
                      <FanSentimentIconBadge
                        player={secondaryPlayer}
                        size="xs"
                        showPct
                      />
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Decoupled Staff Morale vs. Staff Fan Sentiment Context Strip */}
          {subjectStaff && !subjectStaff.vacant && (
            <div
              data-testid="dilemma-staff-sentiment-strip"
              className="rounded-xl border px-3 py-2 space-y-1 text-[11px] font-mono"
              style={{
                backgroundColor: '#0E1722',
                borderColor: THEME.borderHairline,
              }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-bold text-[#F3F7FB] truncate">
                    {STAFF_ROLE_META[subjectStaff.role].shortTitle}{' '}
                    {subjectStaff.name}:
                  </span>
                  <span style={{color: THEME.inkSecondary}}>
                    Morale{' '}
                    <strong className="text-[#F3F7FB]">
                      {getSafeStaffMorale(subjectStaff)}%
                    </strong>
                  </span>
                  <span style={{color: THEME.inkMuted}}>·</span>
                  <span className="inline-flex items-center gap-1 min-w-0">
                    <span style={{color: THEME.inkSecondary}}>Fans:</span>
                    <StaffFanSentimentBadge
                      member={subjectStaff}
                      size="xs"
                      showPct
                      showLabel
                      compactLabel
                    />
                  </span>
                </div>
                <span
                  className="text-[10px] shrink-0"
                  style={{color: THEME.inkMuted}}>
                  Grd {subjectStaff.grade}
                </span>
              </div>
              <div
                className="text-[10.5px] font-sans leading-snug"
                style={{color: THEME.inkSecondary}}>
                <strong style={{color: THEME.inkPrimary}}>Fan Pulse:</strong>{' '}
                {subjectStaff.fanPulse ||
                  buildStaffFanPulse(subjectStaff, userTeam, season)}
              </div>
            </div>
          )}

          {/* Compact Live Franchise Context Bar (Zero '$', CR Only) */}
          {userTeam && (
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2 font-mono text-[10px] sm:text-[11px] tabular-nums">
              <div
                className="rounded-lg border px-2 py-1.5 text-center"
                style={{
                  backgroundColor: '#0E1722',
                  borderColor: THEME.borderHairline,
                }}>
                <div style={{color: THEME.inkMuted}}>CASH</div>
                <div className="font-bold" style={{color: THEME.emerald}}>
                  {formatCreditsM(userTeam.finances.cashReserve)}
                </div>
              </div>
              <div
                className="rounded-lg border px-2 py-1.5 text-center"
                style={{
                  backgroundColor: '#0E1722',
                  borderColor: THEME.borderHairline,
                }}>
                <div style={{color: THEME.inkMuted}}>FANS</div>
                <div className="font-bold text-[#F3F7FB]">
                  {Math.round(season.pulse.fanApproval)}%
                </div>
              </div>
              <div
                className="rounded-lg border px-2 py-1.5 text-center"
                style={{
                  backgroundColor: '#0E1722',
                  borderColor: THEME.borderHairline,
                }}>
                <div style={{color: THEME.inkMuted}}>MORALE</div>
                <div className="font-bold text-[#F3F7FB]">
                  {Math.round(season.pulse.teamMorale)}%
                </div>
              </div>
              <div
                className="rounded-lg border px-2 py-1.5 text-center"
                style={{
                  backgroundColor: '#0E1722',
                  borderColor: THEME.borderHairline,
                }}>
                <div style={{color: THEME.inkMuted}}>OWNER</div>
                <div className="font-bold" style={{color: THEME.gold}}>
                  {Math.round(season.pulse.ownerApproval)}%
                </div>
              </div>
            </div>
          )}

          {/* 3 Distinct Response Choices (A / B / C) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[10px] font-mono font-bold uppercase tracking-widest flex items-center gap-1.5"
                style={{color: THEME.inkSecondary}}>
                <Shield size={12} color={pal.accentColor} />
                CHOOSE YOUR FRONT OFFICE RESPONSE
              </span>
            </div>

            {activeDilemma.choices.map((opt) => (
              <button
                key={opt.key}
                type="button"
                data-testid={`dilemma-choice-${opt.key}`}
                onClick={() => onSelectChoice(opt.key)}
                className="w-full text-left rounded-xl border p-3 sm:p-3.5 min-h-[60px] transition-all hover:bg-[#1C2C3D] active:scale-[0.995] focus:outline-none focus:ring-2 focus:ring-white/40 group"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderStrong,
                }}>
                <div className="flex items-start gap-3">
                  {/* Bold Letter Badge (A / B / C) */}
                  <span
                    className="w-8 h-8 rounded-lg border font-mono font-extrabold text-sm flex items-center justify-center shrink-0 mt-0.5 transition-colors group-hover:brightness-110"
                    style={{
                      backgroundColor:
                        opt.key === 'A'
                          ? pal.badgeBg
                          : opt.key === 'B'
                            ? '#1E2E42'
                            : '#261C24',
                      borderColor:
                        opt.key === 'A'
                          ? pal.accentColor
                          : opt.key === 'B'
                            ? THEME.borderStrong
                            : THEME.crimsonBorder,
                      color:
                        opt.key === 'A'
                          ? pal.badgeText
                          : opt.key === 'B'
                            ? THEME.inkPrimary
                            : THEME.crimson,
                    }}>
                    {opt.key}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="font-bold text-xs sm:text-sm text-[#F3F7FB] leading-snug">
                      {opt.title}
                    </div>
                    <p
                      className="text-[11px] sm:text-xs leading-snug"
                      style={{color: THEME.inkSecondary}}>
                      {opt.description}
                    </p>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {opt.tags.map((tag, tIdx) => (
                        <span
                          key={`${opt.key}_${tIdx}`}
                          className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-bold uppercase tracking-wider leading-none"
                          style={choiceTagStyle(tag.tone)}>
                          {tag.label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
