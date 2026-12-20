import {
  ArrowLeft,
  Play,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, {useMemo, useRef, useState} from 'react';
import {
  formatDateReadable,
  formatEra,
  velocityToMph,
} from '../baseballEngine';
import type {
  FieldPosition,
  LiveGameState,
  SeasonState,
} from '../baseballTypes';
import {getContrastText, resolveTeamPalette, THEME} from '../constants';
import {FIELD_POSITIONS} from '../defenseEngine';
import {getHealthyStartingPitcherOptions} from '../lineupInjuryGuard';
import {isPlayerInjured} from '../staffEngine';
import {SquareClubBadge} from './ClubBadges';
import {FanSentimentIconBadge} from './FanSentimentBadge';
import {PlayerPortrait} from './PlayerPortrait';
import {LineupDropIndicatorLine} from './LineupDropIndicator';
import {useLineupPointerDrag} from './useLineupPointerDrag';

function staminaBadgeColors(stamina: number): {
  bg: string;
  border: string;
  color: string;
} {
  if (stamina >= 80) {
    return {
      bg: THEME.emeraldSoft,
      border: THEME.emeraldBorder,
      color: THEME.emerald,
    };
  }
  if (stamina >= 70) {
    return {
      bg: THEME.infoBg,
      border: THEME.infoBorder,
      color: THEME.infoText,
    };
  }
  if (stamina >= 55) {
    return {
      bg: THEME.goldSoft,
      border: THEME.goldBorder,
      color: THEME.gold,
    };
  }
  return {
    bg: THEME.crimsonSoft,
    border: THEME.crimsonBorder,
    color: THEME.crimson,
  };
}

export interface BattingOrderEditorProps {
  season: SeasonState;
  liveGame: LiveGameState;
  sfxMuted: boolean;
  saveAsDefault: boolean;
  onToggleSfx: () => void;
  onToggleSaveAsDefault: () => void;
  onSwapPlayers: (playerAId: string, playerBId: string) => void;
  onDragReorder: (fromPlayerId: string, toPlayerId: string) => void;
  onAutoOrder: () => void;
  onSwapPitcher?: (pitcherId: string) => void;
  onAutoReplaceInjured?: () => void;
  onPlayBall: () => void;
  onReturnToOverview: () => void;
}

export function BattingOrderEditor({
  season,
  liveGame,
  sfxMuted,
  saveAsDefault,
  onToggleSfx,
  onToggleSaveAsDefault,
  onSwapPlayers,
  onDragReorder,
  onAutoOrder,
  onSwapPitcher,
  onAutoReplaceInjured,
  onPlayBall,
  onReturnToOverview,
}: BattingOrderEditorProps) {
  const userSide: 'AWAY' | 'HOME' =
    liveGame.userControlsSide === 'AWAY' ? 'AWAY' : 'HOME';
  const userClub =
    season.teams[
      userSide === 'HOME' ? liveGame.homeTeam.id : liveGame.awayTeam.id
    ];
  const awayClub = season.teams[liveGame.awayTeam.id];
  const homeClub = season.teams[liveGame.homeTeam.id];
  const pal = resolveTeamPalette(userClub);

  const batLines =
    userSide === 'HOME' ? liveGame.homeBatLines : liveGame.awayBatLines;
  const benchList =
    (userSide === 'HOME' ? liveGame.homeBench : liveGame.awayBench) ?? [];
  const defSnap =
    userSide === 'HOME' ? liveGame.homeDefense : liveGame.awayDefense;

  const awayPitcher = liveGame.awayPitchLines[0];
  const homePitcher = liveGame.homePitchLines[0];
  const userPitcher = userSide === 'HOME' ? homePitcher : awayPitcher;

  const [selectedSwapId, setSelectedSwapId] = useState<string | null>(null);
  const [benchExpandedMobile, setBenchExpandedMobile] = useState(true);
  const lineupListRef = useRef<HTMLDivElement>(null);

  const batPlayerIds = useMemo(
    () => batLines.map((b) => b.playerId),
    [batLines],
  );

  const {
    dragState,
    registerRowRef,
    handleRowPointerDown,
    consumeJustDragged,
  } = useLineupPointerDrag({
    itemIds: batPlayerIds,
    enabled: batLines.length > 1,
    ignoreSelector: 'button, a, input, select, [data-no-drag="true"]',
    listContainerRef: lineupListRef,
    onDragStart: () => {
      setSelectedSwapId(null);
    },
    onReorder: (fromId, toId) => {
      setSelectedSwapId(null);
      onDragReorder(fromId, toId);
    },
  });

  // Map playerId -> { fieldPos, status, effectiveDefense } from live defense snapshot
  const fieldAssignmentByPlayerId = useMemo(() => {
    const map = new Map<
      string,
      {
        fieldPos: FieldPosition;
        status: string;
        effectiveDefense: number;
      }
    >();
    if (defSnap?.fielders) {
      for (const pos of FIELD_POSITIONS) {
        const f = defSnap.fielders[pos];
        if (f?.playerId) {
          map.set(f.playerId, {
            fieldPos: pos,
            status: f.status,
            effectiveDefense: f.effectiveDefense,
          });
        }
      }
    }
    return map;
  }, [defSnap]);

  const awayPitcherObj = awayClub?.roster.find(
    (p) => p.id === awayPitcher?.playerId,
  );
  const homePitcherObj = homeClub?.roster.find(
    (p) => p.id === homePitcher?.playerId,
  );
  const userPitcherObj =
    userSide === 'HOME' ? homePitcherObj : awayPitcherObj;

  const userPitcherInjuredDays =
    userPitcherObj?.injury?.daysRemaining ?? userPitcher?.injuredDays ?? 0;
  const userPitcherInjuryType =
    userPitcherObj?.injury?.type ?? userPitcher?.injuryType ?? 'Injury';
  const isUserPitcherInjured = userPitcherInjuredDays > 0;

  const injuredLineupStarters = useMemo(() => {
    return batLines
      .map((batter, idx) => {
        const clubP = userClub?.roster.find((p) => p.id === batter.playerId);
        const days = clubP?.injury?.daysRemaining ?? batter.injuredDays ?? 0;
        if (days <= 0) return null;
        return {
          playerId: batter.playerId,
          slot: idx + 1,
          name: batter.name,
          position: batter.position,
          days,
          injuryType: clubP?.injury?.type ?? batter.injuryType ?? 'Injury',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [batLines, userClub]);

  const hasInjuryLockout =
    injuredLineupStarters.length > 0 || isUserPitcherInjured;

  const healthySpOptions = useMemo(
    () => getHealthyStartingPitcherOptions(userClub, userPitcher?.playerId),
    [userClub, userPitcher?.playerId],
  );

  const injuredHitters = useMemo(() => {
    if (!userClub) return [];
    const activeSet = new Set(batLines.map((b) => b.playerId));
    return userClub.roster.filter(
      (p) =>
        p.role !== 'SP' &&
        p.role !== 'RP' &&
        p.role !== 'CL' &&
        isPlayerInjured(p) &&
        !activeSet.has(p.id),
    );
  }, [userClub, batLines]);

  // Resolve currently selected batter info for the accent banner
  const selectedInfo = useMemo(() => {
    if (!selectedSwapId) return null;
    const starterIdx = batLines.findIndex((b) => b.playerId === selectedSwapId);
    if (starterIdx >= 0) {
      const b = batLines[starterIdx];
      const def = fieldAssignmentByPlayerId.get(b.playerId);
      return {
        isBench: false,
        slotLabel: `#${starterIdx + 1}`,
        name: b.name,
        pos: def?.fieldPos ?? b.position,
      };
    }
    const benchP = benchList.find((b) => b.playerId === selectedSwapId);
    if (benchP) {
      return {
        isBench: true,
        slotLabel: 'BENCH',
        name: benchP.name,
        pos: benchP.position,
      };
    }
    return null;
  }, [selectedSwapId, batLines, benchList, fieldAssignmentByPlayerId]);

  const handleTapSwapTarget = (targetId: string) => {
    if (!selectedSwapId) {
      setSelectedSwapId(targetId);
      return;
    }
    if (selectedSwapId === targetId) {
      setSelectedSwapId(null);
      return;
    }
    // Prevent bench-to-bench no-op; re-select the newly tapped bench batter instead
    const selIsBench = benchList.some((b) => b.playerId === selectedSwapId);
    const targetIsBench = benchList.some((b) => b.playerId === targetId);
    if (selIsBench && targetIsBench) {
      setSelectedSwapId(targetId);
      return;
    }
    onSwapPlayers(selectedSwapId, targetId);
    setSelectedSwapId(null);
  };

  const draggedBatter =
    dragState?.isDragging &&
    dragState.fromIndex >= 0 &&
    dragState.fromIndex < batLines.length
      ? batLines[dragState.fromIndex]
      : null;

  const lockoutButtonHint =
    injuredLineupStarters.length > 0 && isUserPitcherInjured
      ? 'Replace injured starter(s) & SP before Play Ball'
      : isUserPitcherInjured
        ? 'Replace injured Starting Pitcher before Play Ball'
        : 'Replace injured starter(s) before Play Ball';

  return (
    <div
      data-testid="pregame-lineup-card"
      className="space-y-3 max-w-full overflow-x-hidden">
      {/* =====================================================================
          1. PRE-GAME MATCHUP HEADER & STARTING PITCHERS
          ===================================================================== */}
      <section
        className="rounded-2xl border p-3 sm:p-4 shadow-lg space-y-3"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b"
          style={{borderColor: THEME.borderHairline}}>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className="px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold uppercase tracking-widest border"
              style={{
                backgroundColor: THEME.emeraldSoft,
                borderColor: THEME.emeraldBorder,
                color: THEME.emerald,
              }}>
              PRE-GAME LINEUP CARD
            </span>
            <span
              className="text-[11px] font-mono font-semibold"
              style={{color: THEME.inkSecondary}}>
              {formatDateReadable(liveGame.dateStr)} · {liveGame.ballpark}
            </span>
            {liveGame.seriesLabel && (
              <span
                className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase border"
                style={{
                  backgroundColor: THEME.goldSoft,
                  borderColor: THEME.goldBorder,
                  color: THEME.gold,
                }}>
                {liveGame.seriesLabel} · G{liveGame.gameNumberInSeries}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="pregame-back-to-overview"
              onClick={onReturnToOverview}
              className="px-2.5 py-1.5 min-h-[36px] rounded-xl border text-xs font-semibold flex items-center gap-1 hover:bg-[#1C2C3D] transition-colors"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              <ArrowLeft size={12} />
              <span>Overview</span>
            </button>
            <button
              type="button"
              data-testid="pregame-sfx-toggle"
              onClick={onToggleSfx}
              aria-pressed={!sfxMuted}
              className="px-2.5 py-1.5 min-h-[36px] rounded-xl border text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap"
              style={{
                backgroundColor: !sfxMuted
                  ? THEME.emeraldSoft
                  : THEME.surfaceRecessed,
                borderColor: !sfxMuted
                  ? THEME.emeraldBorder
                  : THEME.borderHairline,
                color: !sfxMuted ? THEME.emerald : THEME.inkSecondary,
              }}>
              {sfxMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
              <span>{sfxMuted ? 'SFX Muted' : 'SFX On'}</span>
            </button>
          </div>
        </div>

        {/* Matchup Headline + Starting Pitchers (with Health/Stamina Status & Injured SP Swap) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {(
            [
              {
                side: 'AWAY' as const,
                club: awayClub,
                teamInfo: liveGame.awayTeam,
                pitcher: awayPitcher,
                pitcherObj: awayPitcherObj,
              },
              {
                side: 'HOME' as const,
                club: homeClub,
                teamInfo: liveGame.homeTeam,
                pitcher: homePitcher,
                pitcherObj: homePitcherObj,
              },
            ] as const
          ).map(({side, club, teamInfo, pitcher, pitcherObj}) => {
            const isUserCard = userSide === side;
            const pInjuredDays =
              pitcherObj?.injury?.daysRemaining ?? pitcher?.injuredDays ?? 0;
            const pInjured = pInjuredDays > 0;
            const pRestDays = pitcherObj?.restDays ?? pitcher?.restDays ?? 4;

            return (
              <div
                key={side}
                data-testid={
                  isUserCard ? 'pregame-user-pitcher-card' : undefined
                }
                className="rounded-xl border p-2.5 sm:p-3 space-y-2 min-w-0"
                style={{
                  backgroundColor:
                    isUserCard && pInjured
                      ? 'rgba(248, 113, 113, 0.12)'
                      : isUserCard
                        ? pal.heroTo
                        : THEME.surfaceRecessed,
                  borderColor:
                    isUserCard && pInjured
                      ? THEME.crimson
                      : isUserCard
                        ? pal.accentColor
                        : THEME.borderHairline,
                }}>
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {club && <SquareClubBadge team={club} size="md" />}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className="text-base sm:text-lg font-extrabold uppercase tracking-tight truncate leading-none"
                          style={{fontFamily: THEME.fontDisplay}}>
                          {teamInfo.city} {teamInfo.mascot}
                        </span>
                        <span
                          className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0"
                          style={{
                            backgroundColor: 'rgba(10,17,24,0.45)',
                            color: isUserCard
                              ? pal.accentColor
                              : THEME.inkSecondary,
                          }}>
                          {isUserCard ? `YOU · ${side}` : side}
                        </span>
                      </div>
                      <div
                        className="text-[11px] font-mono tabular-nums mt-0.5 truncate"
                        style={{color: THEME.inkSecondary}}>
                        {teamInfo.wins}–{teamInfo.losses}
                        {pitcher && (
                          <>
                            {' · '}
                            <strong style={{color: THEME.inkPrimary}}>
                              SP: {pitcher.shortName}
                            </strong>{' '}
                            ({pitcher.throws}HP ·{' '}
                            {velocityToMph(pitcher.velocity)} MPH ·{' '}
                            {pitcherObj
                              ? `${pitcherObj.pitching.w}-${pitcherObj.pitching.l}, ${formatEra(pitcherObj.pitching)} ERA`
                              : `${pitcher.seasonEra} ERA`}
                            )
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Scheduled SP Health / Readiness Pill */}
                  {pitcher && (
                    <span
                      data-testid={
                        isUserCard ? 'pregame-sp-status-badge' : undefined
                      }
                      className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase whitespace-nowrap shrink-0"
                      style={
                        pInjured
                          ? {
                              backgroundColor: THEME.crimsonSoft,
                              borderColor: THEME.crimson,
                              color: THEME.crimson,
                            }
                          : {
                              backgroundColor: THEME.emeraldSoft,
                              borderColor: THEME.emeraldBorder,
                              color: THEME.emerald,
                            }
                      }>
                      {pInjured
                        ? `INJURED — IL (${pInjuredDays}d)`
                        : pRestDays >= 4
                          ? 'Ready · Fresh'
                          : `Ready · ${pRestDays}d`}
                    </span>
                  )}
                </div>

                {/* 1-Tap Healthy SP Swap Selector when User's Scheduled Starting Pitcher is Injured */}
                {isUserCard && pInjured && onSwapPitcher && (
                  <div
                    data-testid="pregame-injured-sp-swap-bar"
                    className="pt-2 border-t space-y-1.5"
                    style={{borderColor: THEME.crimsonBorder}}>
                    <div
                      className="text-[10.5px] font-mono font-bold"
                      style={{color: THEME.crimson}}>
                      {pitcher?.name} is on the IL ({userPitcherInjuryType} ·{' '}
                      {pInjuredDays}d) — select a healthy starter:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {healthySpOptions.slice(0, 4).map((sp) => (
                        <button
                          key={sp.id}
                          type="button"
                          data-testid={`pregame-swap-sp-${sp.id}`}
                          onClick={() => onSwapPitcher(sp.id)}
                          className="px-2 py-1 min-h-[34px] rounded-lg border text-[10.5px] font-mono font-bold hover:opacity-90 active:scale-95 transition-all"
                          style={{
                            backgroundColor: THEME.emeraldSoft,
                            borderColor: THEME.emeraldBorder,
                            color: THEME.emerald,
                          }}>
                          Start{' '}
                          {sp.rotationSlot ? `SP${sp.rotationSlot} ` : ''}
                          {sp.name.split(' ').slice(-1)[0]} ({sp.restDays >= 4 ? 'Fresh' : `${sp.restDays}d`} · OVR {sp.overall})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* =====================================================================
            TOP INJURY ALERT BANNER (IF ANY #1-#9 STARTER OR SCHEDULED SP IS INJURED)
            ===================================================================== */}
        {hasInjuryLockout && (
          <div
            data-testid="pregame-injury-alert-banner"
            role="alert"
            className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
            style={{
              backgroundColor: 'rgba(248, 113, 113, 0.14)',
              borderColor: THEME.crimson,
            }}>
            <div className="space-y-0.5 min-w-0 flex-1">
              <div
                className="text-xs font-mono font-extrabold uppercase tracking-wider flex items-center gap-1.5"
                style={{color: THEME.crimson}}>
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full animate-pulse shrink-0"
                  style={{backgroundColor: THEME.crimson}}
                />
                <span>INJURY ALERT — ACTION REQUIRED BEFORE PLAY BALL</span>
              </div>
              <div
                className="text-xs leading-snug"
                style={{color: THEME.inkPrimary}}>
                {[
                  ...injuredLineupStarters.map(
                    (s) =>
                      `#${s.slot} ${s.name} (${s.position}, IL ${s.days}d)`,
                  ),
                  ...(isUserPitcherInjured && userPitcher
                    ? [
                        `SP ${userPitcher.name} (IL ${userPitcherInjuredDays}d)`,
                      ]
                    : []),
                ].join(' · ')}
              </div>
            </div>

            {onAutoReplaceInjured && (
              <button
                type="button"
                data-testid="pregame-auto-replace-injured-button"
                onClick={() => {
                  setSelectedSwapId(null);
                  onAutoReplaceInjured();
                }}
                className="px-3.5 py-2 min-h-[38px] rounded-xl font-extrabold text-xs uppercase tracking-wider shrink-0 shadow-md active:scale-95 transition-all"
                style={{
                  backgroundColor: THEME.crimson,
                  color: '#0A1118',
                }}>
                Auto-Replace Injured
              </button>
            )}
          </div>
        )}

        {/* =====================================================================
            PRE-GAME CONTROLS BAR: AUTO-ORDER | SAVE AS DEFAULT | ▶ PLAY BALL
            ===================================================================== */}
        <div
          className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2"
          style={{borderColor: THEME.borderHairline}}>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="pregame-auto-order-button"
              onClick={() => {
                setSelectedSwapId(null);
                onAutoOrder();
              }}
              title="Optimize #1–#9 batting order (high OBP+Speed leadoff, best OPS/Power #2–#4) while keeping defensive positions intact"
              className="px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold flex items-center gap-1.5 hover:bg-[#1C2C3D] transition-colors whitespace-nowrap"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              <Sparkles size={14} color={pal.accentColor} />
              <span>Auto-Order</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={saveAsDefault}
              data-testid="pregame-save-default-toggle"
              onClick={onToggleSaveAsDefault}
              className="px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold flex items-center gap-2 transition-colors whitespace-nowrap"
              style={{
                backgroundColor: saveAsDefault
                  ? THEME.emeraldSoft
                  : THEME.surfaceRecessed,
                borderColor: saveAsDefault
                  ? THEME.emeraldBorder
                  : THEME.borderStrong,
                color: saveAsDefault ? THEME.emerald : THEME.inkSecondary,
              }}>
              <span
                aria-hidden="true"
                className="w-8 h-4 rounded-full p-0.5 flex items-center transition-colors shrink-0"
                style={{
                  backgroundColor: saveAsDefault
                    ? THEME.emerald
                    : THEME.borderStrong,
                  justifyContent: saveAsDefault ? 'flex-end' : 'flex-start',
                }}>
                <span className="w-3 h-3 rounded-full bg-[#0A1118]" />
              </span>
              <span>
                Save as Default Lineup:{' '}
                <strong>{saveAsDefault ? 'ON' : 'Today Only'}</strong>
              </span>
            </button>
          </div>

          <div className="w-full sm:w-auto flex flex-col items-stretch sm:items-end gap-1">
            <button
              type="button"
              disabled={hasInjuryLockout}
              data-testid="pregame-play-ball-button"
              onClick={() => {
                if (!hasInjuryLockout) onPlayBall();
              }}
              className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-xl font-extrabold text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-all whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
              style={
                hasInjuryLockout
                  ? {
                      backgroundColor: THEME.crimsonSoft,
                      color: THEME.crimson,
                      border: `1.5px solid ${THEME.crimsonBorder}`,
                    }
                  : {
                      backgroundColor: THEME.emerald,
                      color: '#0A1118',
                    }
              }>
              <Play size={16} fill="currentColor" />
              <span>PLAY BALL</span>
            </button>
            {hasInjuryLockout && (
              <span
                data-testid="pregame-play-ball-lockout-msg"
                className="text-[10.5px] font-mono font-bold text-center sm:text-right"
                style={{color: THEME.crimson}}>
                {lockoutButtonHint}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* =====================================================================
          TAP-TO-SWAP ACTIVE SELECTION BANNER
          ===================================================================== */}
      {selectedInfo && (
        <div
          data-testid="pregame-swap-banner"
          className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-md"
          style={{
            backgroundColor: pal.heroTo,
            borderColor: pal.accentColor,
          }}>
          <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm font-bold">
            <span
              className="px-2 py-0.5 rounded font-mono text-[11px] font-extrabold shrink-0"
              style={{
                backgroundColor: pal.badgeBg,
                color: getContrastText(pal.badgeBg),
              }}>
              {selectedInfo.slotLabel}
            </span>
            <span className="truncate" style={{color: THEME.inkPrimary}}>
              Selected: {selectedInfo.name} ({selectedInfo.pos}) —{' '}
              <span style={{color: pal.accentColor}}>
                {selectedInfo.isBench
                  ? 'tap any #1–#9 slot to insert into lineup'
                  : 'tap any #1–#9 slot or healthy bench batter to swap'}
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedSwapId(null)}
            className="px-2.5 py-1 min-h-[34px] rounded-lg border text-xs font-bold flex items-center gap-1 hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            <X size={12} />
            <span>Cancel</span>
          </button>
        </div>
      )}

      {/* =====================================================================
          2. MAIN 2-COLUMN WORKSPACE: #1–#9 BATTING ORDER + AVAILABLE BENCH
          ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* LEFT (lg:col-span-8): #1–#9 STARTING BATTING ORDER */}
        <section
          className="lg:col-span-8 rounded-2xl border overflow-hidden shadow-lg min-w-0"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div
            className="px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <Shield
                  size={15}
                  color={pal.accentColor}
                  className="shrink-0"
                />
                <h2
                  className="text-base sm:text-lg font-extrabold uppercase tracking-tight leading-none truncate"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {userClub?.code} Starting Batting Order (#1–#9)
                </h2>
              </div>
              <p
                data-testid="pregame-drag-hint"
                className="text-[10.5px] font-mono mt-1 leading-tight"
                style={{color: THEME.inkSecondary}}>
                Hold &amp; drag any batter row to reorder • tap Swap to switch
                slots or bench bats
              </p>
            </div>
            <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono shrink-0">
              {defSnap && (
                <span
                  className="px-2 py-0.5 rounded border font-bold"
                  style={{
                    backgroundColor:
                      defSnap.penalizedCount > 0
                        ? THEME.goldSoft
                        : THEME.emeraldSoft,
                    borderColor:
                      defSnap.penalizedCount > 0
                        ? THEME.goldBorder
                        : THEME.emeraldBorder,
                    color:
                      defSnap.penalizedCount > 0 ? THEME.gold : THEME.emerald,
                  }}>
                  DEF {defSnap.teamEffectiveDefense}
                  {defSnap.penalizedCount > 0
                    ? ` · ${defSnap.penalizedCount} OOP`
                    : ' · NAT'}
                </span>
              )}
            </div>
          </div>

          <div
            ref={lineupListRef}
            className="divide-y divide-[#223142]"
            style={{borderColor: THEME.borderHairline}}>
            {batLines.map((batter, idx) => {
              const slotNum = idx + 1;
              const defInfo = fieldAssignmentByPlayerId.get(batter.playerId);
              const assignedPos = defInfo?.fieldPos ?? batter.position;
              const isOop = Boolean(defInfo && defInfo.status !== 'natural');
              const isSelected = selectedSwapId === batter.playerId;
              const isBeingDragged = Boolean(
                dragState?.isDragging && dragState.itemId === batter.playerId,
              );
              const isDropHighlight = Boolean(
                dragState?.isDragging &&
                  dragState.targetIndex === idx &&
                  dragState.fromIndex !== idx,
              );
              const staminaVal =
                typeof batter.stamina === 'number' ? batter.stamina : 100;
              const stamStyle = staminaBadgeColors(staminaVal);
              const clubPlayer = userClub?.roster.find(
                (p) => p.id === batter.playerId,
              );
              const injuredDays =
                clubPlayer?.injury?.daysRemaining ?? batter.injuredDays ?? 0;
              const isInjured = injuredDays > 0;
              const hrCount =
                typeof batter.seasonHr === 'number'
                  ? batter.seasonHr
                  : (clubPlayer?.batting.hr ?? 0);

              return (
                <div
                  key={batter.playerId}
                  ref={registerRowRef(idx)}
                  data-testid={`pregame-lineup-row-${slotNum}`}
                  onPointerDown={(e) =>
                    handleRowPointerDown(e, idx, batter.playerId)
                  }
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={() => {
                    if (consumeJustDragged()) return;
                    if (selectedSwapId) {
                      handleTapSwapTarget(batter.playerId);
                    }
                  }}
                  className={`px-2.5 sm:px-3.5 py-2.5 transition-colors flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 select-none ${
                    isBeingDragged
                      ? 'opacity-35 border border-dashed'
                      : 'hover:bg-[#182636]'
                  } ${
                    dragState?.isDragging
                      ? 'cursor-grabbing'
                      : selectedSwapId
                        ? 'cursor-pointer'
                        : 'cursor-grab'
                  }`}
                  style={{
                    WebkitTouchCallout: 'none',
                    WebkitUserSelect: 'none',
                    userSelect: 'none',
                    backgroundColor: isSelected
                      ? pal.heroTo
                      : isDropHighlight
                        ? 'rgba(16, 185, 129, 0.12)'
                        : isInjured
                          ? 'rgba(248, 113, 113, 0.11)'
                          : idx % 2 === 1
                            ? '#0F1822'
                            : THEME.cardBg,
                    borderColor: isBeingDragged
                      ? pal.accentColor
                      : THEME.borderHairline,
                    boxShadow: isSelected
                      ? `inset 0 0 0 2px ${pal.accentColor}`
                      : isDropHighlight
                        ? `inset 0 0 0 1.5px ${pal.accentColor}`
                        : isInjured
                          ? `inset 0 0 0 1.5px ${THEME.crimson}`
                          : undefined,
                  }}>
                  {/* Left: Grip Handle + #Slot + Def Pos + Portrait + Identity + Live Stats (Press & Hold Drag Zone) */}
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {/* Grip Handle */}
                    <span
                      aria-hidden="true"
                      title="Hold & drag to reorder batting slot"
                      className="inline-flex items-center justify-center w-4 text-xs font-mono select-none shrink-0"
                      style={{
                        color: isBeingDragged
                          ? pal.accentColor
                          : THEME.inkMuted,
                      }}>
                      ⋮⋮
                    </span>

                    {/* Batting Order Slot Badge */}
                    <span
                      className="w-7 h-7 rounded-lg font-mono text-xs font-extrabold flex items-center justify-center shrink-0 border"
                      style={{
                        backgroundColor: isInjured
                          ? THEME.crimsonSoft
                          : isSelected
                            ? pal.badgeBg
                            : slotNum <= 4
                              ? THEME.emeraldSoft
                              : THEME.surfaceRecessed,
                        borderColor: isInjured
                          ? THEME.crimson
                          : isSelected
                            ? pal.accentColor
                            : slotNum <= 4
                              ? THEME.emeraldBorder
                              : THEME.borderHairline,
                        color: isInjured
                          ? THEME.crimson
                          : isSelected
                            ? getContrastText(pal.badgeBg)
                            : slotNum <= 4
                              ? THEME.emerald
                              : THEME.inkPrimary,
                      }}>
                      #{slotNum}
                    </span>

                    {/* Assigned Defensive Position Pill */}
                    <span
                      title={
                        isOop
                          ? `Playing ${assignedPos} (Natural ${batter.position} · Eff DEF ${defInfo?.effectiveDefense})`
                          : `Assigned Defense: ${assignedPos}`
                      }
                      className="min-w-[34px] px-1.5 py-1 rounded-md border text-[10px] font-mono font-extrabold text-center shrink-0"
                      style={{
                        backgroundColor: isOop
                          ? THEME.goldSoft
                          : THEME.surfaceRecessed,
                        borderColor: isOop
                          ? THEME.goldBorder
                          : THEME.borderStrong,
                        color: isOop ? THEME.gold : THEME.inkPrimary,
                      }}>
                      {assignedPos}
                    </span>

                    <PlayerPortrait
                      id={batter.playerId}
                      name={batter.name}
                      ethnicity={batter.ethnicity}
                      age={batter.age}
                      position={batter.position}
                      jerseyNumber={batter.jerseyNumber}
                      portraitSeed={batter.portraitSeed}
                      primaryColor={userClub?.primaryColor ?? pal.primaryColor}
                      secondaryColor={
                        userClub?.secondaryColor ?? pal.secondaryColor
                      }
                      accentColor={pal.accentColor}
                      teamMonogram={pal.monogram}
                      size="xs"
                    />

                    {/* Batter Name, IL Badge, Sentiment, Hand/OVR + Stats */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className="text-xs sm:text-sm font-bold truncate"
                          style={{color: THEME.inkPrimary}}>
                          {batter.name}
                        </span>
                        {isInjured && (
                          <span
                            data-testid={`pregame-injured-badge-${slotNum}`}
                            className="px-1.5 py-0.5 rounded font-mono text-[9.5px] font-extrabold border shrink-0"
                            style={{
                              backgroundColor: THEME.crimsonSoft,
                              borderColor: THEME.crimson,
                              color: THEME.crimson,
                            }}>
                            IL ({injuredDays}d)
                          </span>
                        )}
                        <FanSentimentIconBadge
                          scoreOverride={batter.fanSentiment ?? 60}
                          size="xs"
                        />
                        <span
                          className="text-[10px] font-mono font-semibold shrink-0"
                          style={{color: THEME.inkMuted}}>
                          {batter.bats}HB · OVR{' '}
                          <strong style={{color: THEME.inkPrimary}}>
                            {batter.overall ?? clubPlayer?.overall ?? 65}
                          </strong>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[10.5px] font-mono tabular-nums">
                        <span style={{color: THEME.inkSecondary}}>
                          AVG{' '}
                          <strong style={{color: THEME.inkPrimary}}>
                            {batter.seasonAvg}
                          </strong>
                        </span>
                        <span style={{color: THEME.inkSecondary}}>
                          OPS{' '}
                          <strong style={{color: THEME.inkPrimary}}>
                            {batter.seasonOps}
                          </strong>
                        </span>
                        <span style={{color: THEME.inkSecondary}}>
                          HR{' '}
                          <strong style={{color: THEME.inkPrimary}}>
                            {hrCount}
                          </strong>
                        </span>
                        <span
                          className="px-1.5 py-[1px] rounded border text-[9.5px] font-bold"
                          style={{
                            backgroundColor: stamStyle.bg,
                            borderColor: stamStyle.border,
                            color: stamStyle.color,
                          }}>
                          STM {Math.round(staminaVal)}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Swap (⇄) Control (Explicitly No-Drag) */}
                  <div
                    data-no-drag="true"
                    className="flex items-center gap-1 shrink-0 ml-auto"
                    onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      data-testid={`pregame-swap-slot-${slotNum}`}
                      aria-pressed={isSelected}
                      onClick={() => handleTapSwapTarget(batter.playerId)}
                      className="px-2.5 min-h-[36px] rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 active:scale-95 transition-all whitespace-nowrap"
                      style={{
                        backgroundColor: isSelected
                          ? pal.badgeBg
                          : isInjured && !selectedSwapId
                            ? THEME.crimson
                            : selectedSwapId
                              ? THEME.emeraldSoft
                              : THEME.surfaceRecessed,
                        borderColor: isSelected
                          ? pal.accentColor
                          : isInjured && !selectedSwapId
                            ? THEME.crimson
                            : selectedSwapId
                              ? THEME.emeraldBorder
                              : THEME.borderStrong,
                        color: isSelected
                          ? getContrastText(pal.badgeBg)
                          : isInjured && !selectedSwapId
                            ? '#0A1118'
                            : selectedSwapId
                              ? THEME.emerald
                              : THEME.inkPrimary,
                      }}>
                      <span>⇄</span>
                      <span>
                        {isSelected
                          ? 'Selected'
                          : selectedSwapId
                            ? 'Swap Here'
                            : isInjured
                              ? 'Replace'
                              : 'Swap'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* RIGHT (lg:col-span-4): AVAILABLE BENCH (COLLAPSIBLE ON MOBILE) */}
        <section
          className="lg:col-span-4 rounded-2xl border overflow-hidden shadow-lg min-w-0"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <button
            type="button"
            onClick={() => setBenchExpandedMobile((prev) => !prev)}
            className="w-full px-3.5 py-2.5 border-b flex items-center justify-between gap-2 text-left lg:cursor-default"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="min-w-0">
              <h3
                className="text-base font-extrabold uppercase tracking-tight leading-none"
                style={{fontFamily: THEME.fontDisplay}}>
                Available Bench ({benchList.length})
              </h3>
              <p
                className="text-[10.5px] font-mono mt-0.5"
                style={{color: THEME.inkSecondary}}>
                {selectedInfo && !selectedInfo.isBench
                  ? `Tap any bench bat to sub into ${selectedInfo.slotLabel} (${selectedInfo.pos})`
                  : 'Tap a healthy bench bat to swap into #1–#9'}
              </p>
            </div>
            <span
              className="lg:hidden px-2 py-0.5 rounded border text-[10px] font-mono font-bold shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              {benchExpandedMobile ? 'Hide ▲' : 'Show ▼'}
            </span>
          </button>

          <div className={benchExpandedMobile ? 'block' : 'hidden lg:block'}>
            {benchList.length === 0 ? (
              <div
                className="p-4 text-center text-xs"
                style={{color: THEME.inkMuted}}>
                No healthy bench batters available on today&apos;s active roster.
              </div>
            ) : (
              <div
                className="divide-y divide-[#223142]"
                style={{borderColor: THEME.borderHairline}}>
                {benchList.map((bp) => {
                  const isSelected = selectedSwapId === bp.playerId;
                  const readyToSubIn = Boolean(
                    selectedInfo && !selectedInfo.isBench,
                  );
                  const stamStyle = staminaBadgeColors(bp.stamina);
                  const clubP = userClub?.roster.find(
                    (p) => p.id === bp.playerId,
                  );
                  const hrCount =
                    typeof bp.seasonHr === 'number'
                      ? bp.seasonHr
                      : (clubP?.batting.hr ?? 0);

                  return (
                    <div
                      key={bp.playerId}
                      data-testid={`pregame-bench-row-${bp.playerId}`}
                      onClick={() => handleTapSwapTarget(bp.playerId)}
                      className="p-2.5 sm:p-3 cursor-pointer hover:bg-[#182636] transition-colors flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: isSelected
                          ? pal.heroTo
                          : readyToSubIn
                            ? 'rgba(16, 185, 129, 0.06)'
                            : THEME.cardBg,
                        boxShadow: isSelected
                          ? `inset 0 0 0 2px ${pal.accentColor}`
                          : undefined,
                      }}>
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className="min-w-[32px] px-1 py-0.5 rounded border text-[10px] font-mono font-bold text-center shrink-0"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderColor: THEME.borderHairline,
                            color: THEME.inkSecondary,
                          }}>
                          {bp.position}
                        </span>
                        <PlayerPortrait
                          id={bp.playerId}
                          name={bp.name}
                          ethnicity={bp.ethnicity}
                          age={bp.age}
                          position={bp.position}
                          jerseyNumber={bp.jerseyNumber}
                          portraitSeed={bp.portraitSeed}
                          primaryColor={
                            userClub?.primaryColor ?? pal.primaryColor
                          }
                          secondaryColor={
                            userClub?.secondaryColor ?? pal.secondaryColor
                          }
                          accentColor={pal.accentColor}
                          teamMonogram={pal.monogram}
                          size="xs"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-xs font-bold truncate">
                              {bp.name}
                            </span>
                            <FanSentimentIconBadge
                              scoreOverride={bp.fanSentiment}
                              size="xs"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] font-mono tabular-nums mt-0.5">
                            <span style={{color: THEME.inkMuted}}>
                              {bp.bats}HB · OVR{' '}
                              <strong style={{color: THEME.inkPrimary}}>
                                {bp.overall}
                              </strong>
                            </span>
                            <span style={{color: THEME.inkSecondary}}>
                              {bp.seasonAvg}/{bp.seasonOps} · {hrCount}HR
                            </span>
                            <span
                              className="px-1 rounded border text-[9px] font-bold"
                              style={{
                                backgroundColor: stamStyle.bg,
                                borderColor: stamStyle.border,
                                color: stamStyle.color,
                              }}>
                              {Math.round(bp.stamina)}%
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        data-testid={`pregame-bench-swap-${bp.playerId}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTapSwapTarget(bp.playerId);
                        }}
                        className="px-2.5 min-h-[36px] rounded-lg border text-[11px] font-bold shrink-0 whitespace-nowrap active:scale-95 transition-all"
                        style={{
                          backgroundColor: isSelected
                            ? pal.badgeBg
                            : readyToSubIn
                              ? THEME.emerald
                              : THEME.surfaceRecessed,
                          borderColor: isSelected
                            ? pal.accentColor
                            : readyToSubIn
                              ? THEME.emerald
                              : THEME.borderStrong,
                          color: isSelected
                            ? getContrastText(pal.badgeBg)
                            : readyToSubIn
                              ? '#0A1118'
                              : THEME.inkPrimary,
                        }}>
                        {isSelected
                          ? 'Selected'
                          : readyToSubIn
                            ? `Sub ${selectedInfo?.slotLabel}`
                            : 'Swap In'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Unavailable Injured List Bench Position Players (Read-Only Reference) */}
            {injuredHitters.length > 0 && (
              <div
                className="border-t p-2.5 space-y-1.5"
                style={{
                  backgroundColor: 'rgba(248, 113, 113, 0.06)',
                  borderColor: THEME.borderHairline,
                }}>
                <div
                  className="text-[10px] font-mono font-bold uppercase tracking-wider"
                  style={{color: THEME.crimson}}>
                  Injured List (Unavailable Today)
                </div>
                {injuredHitters.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 text-[11px] opacity-80">
                    <span className="truncate font-semibold">
                      {p.position} · {p.name}
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold border shrink-0"
                      style={{
                        backgroundColor: THEME.crimsonSoft,
                        borderColor: THEME.crimsonBorder,
                        color: THEME.crimson,
                      }}>
                      IL ({p.injury?.daysRemaining ?? 1}d)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Bottom Convenience CTA for Portrait Mobile Scroll */}
      <div className="sm:hidden pt-1 space-y-1">
        <button
          type="button"
          disabled={hasInjuryLockout}
          onClick={() => {
            if (!hasInjuryLockout) onPlayBall();
          }}
          className="w-full py-3 min-h-[46px] rounded-xl font-extrabold text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          style={
            hasInjuryLockout
              ? {
                  backgroundColor: THEME.crimsonSoft,
                  color: THEME.crimson,
                  border: `1.5px solid ${THEME.crimsonBorder}`,
                }
              : {
                  backgroundColor: THEME.emerald,
                  color: '#0A1118',
                }
          }>
          <Play size={16} fill="currentColor" />
          <span>
            {hasInjuryLockout
              ? 'REPLACE INJURED STARTER(S)'
              : 'PLAY BALL — START TOP 1ST'}
          </span>
        </button>
      </div>

      {/* =====================================================================
          GLOWING DROP-TARGET INDICATOR LINE & ELEVATED FLOATING DRAG CARD
          ===================================================================== */}
      <LineupDropIndicatorLine
        indicator={dragState?.dropIndicator ?? null}
        accentColor={THEME.emerald}
      />

      {dragState?.isDragging && draggedBatter && (
        <div
          data-testid="pregame-floating-drag-card"
          aria-hidden="true"
          className="fixed top-0 left-0 z-[90] pointer-events-none rounded-xl border-2 px-3 py-2.5 shadow-2xl flex items-center justify-between gap-2.5"
          style={{
            width: `${dragState.floatingRect.width}px`,
            transform: `translate3d(${dragState.floatingRect.left}px, ${dragState.floatingRect.top}px, 0) scale(1.03)`,
            transformOrigin: 'center center',
            backgroundColor: THEME.surfaceElevated,
            borderColor: pal.accentColor,
            boxShadow: `0 22px 46px rgba(0, 0, 0, 0.72), 0 0 0 1px ${pal.accentColor}66`,
          }}>
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span
              className="w-7 h-7 rounded-lg font-mono text-xs font-extrabold flex items-center justify-center shrink-0"
              style={{
                backgroundColor: pal.badgeBg,
                color: getContrastText(pal.badgeBg),
              }}>
              #{dragState.fromIndex + 1}
            </span>
            <span
              className="min-w-[32px] px-1.5 py-0.5 rounded-md border text-[10px] font-mono font-extrabold text-center shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              {fieldAssignmentByPlayerId.get(draggedBatter.playerId)
                ?.fieldPos ?? draggedBatter.position}
            </span>
            <PlayerPortrait
              id={draggedBatter.playerId}
              name={draggedBatter.name}
              ethnicity={draggedBatter.ethnicity}
              age={draggedBatter.age}
              position={draggedBatter.position}
              jerseyNumber={draggedBatter.jerseyNumber}
              portraitSeed={draggedBatter.portraitSeed}
              primaryColor={userClub?.primaryColor ?? pal.primaryColor}
              secondaryColor={userClub?.secondaryColor ?? pal.secondaryColor}
              accentColor={pal.accentColor}
              teamMonogram={pal.monogram}
              size="xs"
            />
            <div className="min-w-0 flex-1">
              <div
                className="text-xs sm:text-sm font-extrabold truncate"
                style={{color: THEME.inkPrimary}}>
                {draggedBatter.name}
              </div>
              <div
                className="text-[10px] font-mono tabular-nums truncate"
                style={{color: THEME.inkSecondary}}>
                {draggedBatter.bats}HB · OVR {draggedBatter.overall ?? 65} ·{' '}
                {draggedBatter.seasonAvg} AVG · {draggedBatter.seasonOps} OPS
              </div>
            </div>
          </div>

          <span
            data-testid="floating-drag-target-pill"
            className="px-2.5 py-1 rounded-lg font-mono text-[11px] font-extrabold uppercase tracking-wide shrink-0 whitespace-nowrap"
            style={{
              backgroundColor:
                dragState.targetIndex !== dragState.fromIndex
                  ? THEME.emerald
                  : pal.badgeBg,
              color:
                dragState.targetIndex !== dragState.fromIndex
                  ? '#0A1118'
                  : getContrastText(pal.badgeBg),
            }}>
            Moving to #{dragState.targetIndex + 1}
          </span>
        </div>
      )}
    </div>
  );
}
