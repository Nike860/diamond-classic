import {ArrowLeft, Shield, Sparkles, X} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {formatAvg, formatEra, velocityToMph} from '../baseballEngine';
import type {
  DefensiveFitEvaluation,
  DefensiveFitStatus,
  FieldPosition,
  Player,
  SeasonState,
} from '../baseballTypes';
import {resolveTeamPalette, THEME} from '../constants';
import {
  computeTeamDefenseProfile,
  evaluateDefensiveFit,
  FIELD_POSITION_LABELS,
  getPlayerAssignedFieldPosition,
} from '../defenseEngine';
import {getScoutedPlayerView, isPlayerInjured} from '../staffEngine';
import {gameAudio} from '../utils/helper';
import {PlayerPortrait} from './PlayerPortrait';
import {HeadScoutBanner} from './StaffPanel';

type SelectedSpot = FieldPosition | 'P';

interface FieldNodeCoord {
  pos: SelectedSpot;
  leftPct: number;
  topPct: number;
}

// Precisely positioned over the 460x410 overhead SVG diamond + DH dugout apron
const FIELD_NODE_COORDS: FieldNodeCoord[] = [
  {pos: 'LF', leftPct: 20, topPct: 27},
  {pos: 'CF', leftPct: 50, topPct: 16},
  {pos: 'RF', leftPct: 80, topPct: 27},
  {pos: 'SS', leftPct: 35, topPct: 45},
  {pos: '2B', leftPct: 65, topPct: 45},
  {pos: '3B', leftPct: 20, topPct: 59},
  {pos: '1B', leftPct: 80, topPct: 59},
  {pos: 'P', leftPct: 50, topPct: 62},
  {pos: 'C', leftPct: 50, topPct: 84},
  {pos: 'DH', leftPct: 84, topPct: 85},
];

function fitColors(status: DefensiveFitStatus): {
  ring: string;
  bg: string;
  text: string;
  border: string;
  pillBg: string;
} {
  switch (status) {
    case 'natural':
      return {
        ring: '#10B981',
        bg: THEME.emeraldSoft,
        text: THEME.emerald,
        border: THEME.emeraldBorder,
        pillBg: '#059669',
      };
    case 'secondary':
      return {
        ring: '#F59E0B',
        bg: THEME.goldSoft,
        text: THEME.gold,
        border: THEME.goldBorder,
        pillBg: '#D97706',
      };
    case 'out_of_position':
      return {
        ring: '#F87171',
        bg: THEME.crimsonSoft,
        text: THEME.crimson,
        border: THEME.crimsonBorder,
        pillBg: '#DC2626',
      };
    case 'severe':
    default:
      return {
        ring: '#EF4444',
        bg: THEME.crimsonSoft,
        text: '#FCA5A5',
        border: THEME.crimsonBorder,
        pillBg: '#B91C1C',
      };
  }
}

function formatFitOptionLabel(fit: DefensiveFitEvaluation): string {
  if (fit.status === 'natural') return 'Natural';
  if (fit.status === 'secondary') return `Secondary (-${fit.penaltyPct}%)`;
  return `Out of Pos (-${fit.penaltyPct}%)`;
}

function getDefenseTierLabel(def: number): {label: string; color: string} {
  if (def >= 80) return {label: 'Gold Glove Unit', color: THEME.emerald};
  if (def >= 68) return {label: 'Solid Defense', color: THEME.infoText};
  if (def >= 56) return {label: 'Vulnerable', color: THEME.gold};
  return {label: 'Defensive Liability', color: THEME.crimson};
}

function lastNameOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : fullName;
}

interface ReplacementCandidate {
  player: Player;
  fit: DefensiveFitEvaluation;
  assignedPos: FieldPosition | null;
  assignmentLabel: string;
  projectedDisplayEff: number;
  displayedBaseDef: number;
  displayedCon: number;
  displayedPwr: number;
  displayedVelo: number;
  displayedCtrl: number;
  displayedMov: number;
  displayedOvr: number;
  isPitcherSpot: boolean;
}

export function FieldView({
  season,
  inspectedTeamId,
  onSelectInspectedTeam,
  onAssignFieldPosition,
  onSwapFieldPositions,
  onAutoOptimizeDefense,
  onSetNextStarter,
  onOpenPlayerCard,
  onBackToClubhouse,
  onBackToRoster,
}: {
  season: SeasonState;
  inspectedTeamId: string;
  onSelectInspectedTeam: (teamId: string) => void;
  onAssignFieldPosition: (pos: FieldPosition, playerId: string) => void;
  onSwapFieldPositions: (posA: FieldPosition, posB: FieldPosition) => void;
  onAutoOptimizeDefense: () => void;
  onSetNextStarter: (playerId: string) => void;
  onOpenPlayerCard: (player: Player, teamId?: string) => void;
  onBackToClubhouse?: () => void;
  onBackToRoster?: () => void;
}) {
  const [modalSpot, setModalSpot] = useState<SelectedSpot | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [includePitchers, setIncludePitchers] = useState(false);
  const [dragOverSpot, setDragOverSpot] = useState<FieldPosition | null>(null);

  const team = season.teams[inspectedTeamId] ?? season.teams[season.userTeamId];
  const isUserTeam = Boolean(team && team.id === season.userTeamId);
  const userHeadScout = season.teams[season.userTeamId]?.staff?.headScout;

  const profile = useMemo(
    () => (team ? computeTeamDefenseProfile(team) : null),
    [team],
  );

  // Escape dismiss for the Tap-to-Replace modal (captures before App.tsx global Escape)
  useEffect(() => {
    if (!modalSpot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        gameAudio.playCrispClick();
        setModalSpot(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [modalSpot]);

  const currentModalSlot =
    modalSpot && profile ? profile.slots[modalSpot] : null;
  const currentModalPlayer = currentModalSlot?.player ?? null;
  const currentModalFit = currentModalSlot?.fit ?? null;

  // Underlying assigned player (to surface IL warnings if slot is using an IL fallback)
  const rawAssignedForModal = useMemo(() => {
    if (!team || !modalSpot || modalSpot === 'P') return null;
    const rawId = team.defensiveAssignments?.[modalSpot];
    return rawId ? team.roster.find((p) => p.id === rawId) ?? null : null;
  }, [team, modalSpot]);

  // Eligible active PLB roster replacements for the tapped spot
  const replacementCandidates = useMemo<ReplacementCandidate[]>(() => {
    if (!team || !modalSpot) return [];
    const currentId = currentModalPlayer?.id ?? null;

    if (modalSpot === 'P') {
      const activePitchers = team.roster.filter(
        (p) =>
          (p.role === 'SP' || p.role === 'RP' || p.role === 'CL') &&
          !isPlayerInjured(p) &&
          p.id !== currentId,
      );

      const rows = activePitchers.map((p): ReplacementCandidate => {
        const fit = evaluateDefensiveFit(p, 'P');
        const scouted = getScoutedPlayerView(
          p,
          userHeadScout,
          isUserTeam ? 'OWN_PLB' : 'EXTERNAL',
        );
        const projectedDisplayEff = Math.max(
          10,
          Math.round(scouted.defense.displayed * (1 - fit.penaltyPct / 100)),
        );
        const assignmentLabel =
          p.role === 'SP'
            ? p.rotationSlot
              ? `Active SP${p.rotationSlot}`
              : 'Bullpen SP·LR'
            : `Bullpen ${p.role}`;
        return {
          player: p,
          fit,
          assignedPos: null,
          assignmentLabel,
          projectedDisplayEff,
          displayedBaseDef: scouted.defense.displayed,
          displayedCon: scouted.contact.displayed,
          displayedPwr: scouted.power.displayed,
          displayedVelo: scouted.velocity.displayed,
          displayedCtrl: scouted.control.displayed,
          displayedMov: scouted.movement.displayed,
          displayedOvr: scouted.overall.displayed,
          isPitcherSpot: true,
        };
      });

      rows.sort((a, b) => {
        const aIsSp = a.player.role === 'SP' ? 1 : 0;
        const bIsSp = b.player.role === 'SP' ? 1 : 0;
        if (aIsSp !== bIsSp) return bIsSp - aIsSp;
        if (aIsSp && bIsSp) {
          const aFresh = a.player.restDays >= 4 ? 1 : 0;
          const bFresh = b.player.restDays >= 4 ? 1 : 0;
          if (aFresh !== bFresh) return bFresh - aFresh;
        }
        return (
          b.player.overall - a.player.overall ||
          b.projectedDisplayEff - a.projectedDisplayEff
        );
      });
      return rows;
    }

    const targetPos = modalSpot as FieldPosition;
    const activeRoster = team.roster.filter(
      (p) => !isPlayerInjured(p) && p.id !== currentId,
    );
    const filtered = includePitchers
      ? activeRoster
      : activeRoster.filter(
          (p) => p.role !== 'SP' && p.role !== 'RP' && p.role !== 'CL',
        );

    const rows = filtered.map((p): ReplacementCandidate => {
      const fit = evaluateDefensiveFit(p, targetPos);
      const assignedPos = getPlayerAssignedFieldPosition(team, p.id);
      const scouted = getScoutedPlayerView(
        p,
        userHeadScout,
        isUserTeam ? 'OWN_PLB' : 'EXTERNAL',
      );
      const projectedDisplayEff = Math.max(
        10,
        Math.round(scouted.defense.displayed * (1 - fit.penaltyPct / 100)),
      );
      const assignmentLabel = assignedPos ? `Active ${assignedPos}` : 'Bench';
      return {
        player: p,
        fit,
        assignedPos,
        assignmentLabel,
        projectedDisplayEff,
        displayedBaseDef: scouted.defense.displayed,
        displayedCon: scouted.contact.displayed,
        displayedPwr: scouted.power.displayed,
        displayedVelo: scouted.velocity.displayed,
        displayedCtrl: scouted.control.displayed,
        displayedMov: scouted.movement.displayed,
        displayedOvr: scouted.overall.displayed,
        isPitcherSpot: false,
      };
    });

    rows.sort((a, b) => {
      if (targetPos === 'DH') {
        const aScore =
          (a.fit.status === 'natural' ? 50 : -50) +
          a.player.contact * 0.5 +
          a.player.power * 0.5;
        const bScore =
          (b.fit.status === 'natural' ? 50 : -50) +
          b.player.contact * 0.5 +
          b.player.power * 0.5;
        return bScore - aScore || b.player.overall - a.player.overall;
      }
      const fitTier = (s: DefensiveFitStatus) =>
        s === 'natural'
          ? 20
          : s === 'secondary'
            ? 5
            : s === 'out_of_position'
              ? -16
              : -40;
      const aSortVal =
        a.projectedDisplayEff +
        fitTier(a.fit.status) -
        a.fit.errorRatePenalty * 350;
      const bSortVal =
        b.projectedDisplayEff +
        fitTier(b.fit.status) -
        b.fit.errorRatePenalty * 350;
      return bSortVal - aSortVal || b.player.overall - a.player.overall;
    });

    return rows;
  }, [
    team,
    modalSpot,
    currentModalPlayer?.id,
    includePitchers,
    userHeadScout,
    isUserTeam,
  ]);

  // Keep selected dropdown candidate synced with available replacements
  useEffect(() => {
    if (!modalSpot) return;
    if (replacementCandidates.length === 0) {
      setSelectedCandidateId('');
      return;
    }
    const stillValid = replacementCandidates.some(
      (c) => c.player.id === selectedCandidateId,
    );
    if (!stillValid) {
      setSelectedCandidateId(replacementCandidates[0].player.id);
    }
  }, [modalSpot, replacementCandidates, selectedCandidateId]);

  if (!team || !profile) return null;

  const tierInfo = getDefenseTierLabel(profile.teamEffectiveDefense);
  const babipPts = Math.round(profile.babipModifier * 1000);
  const errorPctStr = `${(profile.errorRateTotal * 100).toFixed(1)}%`;

  const openModalForSpot = (pos: SelectedSpot) => {
    gameAudio.playCrispClick();
    setIncludePitchers(false);
    setSelectedCandidateId('');
    setModalSpot(pos);
  };

  const handleCloseModal = () => {
    gameAudio.playCrispClick();
    setModalSpot(null);
  };

  const handleConfirmReplacement = () => {
    if (!modalSpot || !isUserTeam || !selectedCandidateId) return;
    if (modalSpot === 'P') {
      onSetNextStarter(selectedCandidateId);
    } else {
      onAssignFieldPosition(modalSpot, selectedCandidateId);
    }
    setModalSpot(null);
  };

  const handleDropOnFieldPos = (
    e: React.DragEvent<HTMLButtonElement>,
    targetPos: FieldPosition,
  ) => {
    e.preventDefault();
    setDragOverSpot(null);
    if (!isUserTeam) return;
    const raw = e.dataTransfer.getData('text/plain');
    if (!raw) return;
    if (raw.startsWith('pos:')) {
      const fromPos = raw.slice(4) as FieldPosition;
      if (fromPos && fromPos !== targetPos) {
        onSwapFieldPositions(fromPos, targetPos);
      }
    }
  };

  const selectedCandidate =
    replacementCandidates.find((c) => c.player.id === selectedCandidateId) ??
    replacementCandidates[0] ??
    null;

  const currentModalScouted = currentModalPlayer
    ? getScoutedPlayerView(
        currentModalPlayer,
        userHeadScout,
        isUserTeam ? 'OWN_PLB' : 'EXTERNAL',
      )
    : null;
  const currentDisplayEff =
    currentModalPlayer && currentModalFit && currentModalScouted
      ? Math.max(
          10,
          Math.round(
            currentModalScouted.defense.displayed *
              (1 - currentModalFit.penaltyPct / 100),
          ),
        )
      : 0;
  const defDelta = selectedCandidate
    ? selectedCandidate.projectedDisplayEff - currentDisplayEff
    : 0;

  const swapReturnFit =
    selectedCandidate &&
    !selectedCandidate.isPitcherSpot &&
    selectedCandidate.assignedPos &&
    currentModalPlayer
      ? evaluateDefensiveFit(currentModalPlayer, selectedCandidate.assignedPos)
      : null;

  return (
    <div className="max-w-5xl mx-auto space-y-3">
      {(onBackToClubhouse || onBackToRoster) && (
        <div className="flex flex-wrap items-center gap-2">
          {onBackToClubhouse && (
            <button
              type="button"
              data-testid="field-back-to-clubhouse-button"
              onClick={onBackToClubhouse}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D] transition-colors shrink-0"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              <ArrowLeft size={14} className="shrink-0" />
              <span>Clubhouse</span>
            </button>
          )}
          {onBackToRoster && (
            <button
              type="button"
              data-testid="field-back-to-roster-button"
              onClick={onBackToRoster}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D] transition-colors shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              <span>Roster</span>
            </button>
          )}
        </div>
      )}

      {/* =====================================================================
          HEADER & CLUB SELECTOR BAR
          ===================================================================== */}
      <div
        className="rounded-2xl border p-2.5 sm:p-3.5 shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-2.5"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="w-3.5 h-11 rounded-md shrink-0"
            style={{backgroundColor: team.badgeBg ?? team.primaryColor}}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight truncate"
                style={{fontFamily: THEME.fontDisplay}}>
                {team.city} {team.mascot} — Field Defense
              </h2>
              {isUserTeam ? (
                <span
                  className="px-2 py-0.5 rounded text-[10px] font-mono font-bold border"
                  style={{
                    backgroundColor: THEME.goldSoft,
                    borderColor: THEME.goldBorder,
                    color: THEME.gold,
                  }}>
                  EDITABLE ALIGNMENT
                </span>
              ) : (
                <span
                  className="px-2 py-0.5 rounded text-[10px] font-mono font-bold border"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkSecondary,
                  }}>
                  SCOUTING VIEW (READ-ONLY)
                </span>
              )}
            </div>
            <p
              className="text-xs mt-0.5 leading-snug"
              style={{color: THEME.inkSecondary}}>
              Tap any fielder on the overhead alignment to assign or swap
              replacements. Out-of-position players suffer live DEF and
              error-rate penalties in simulation &amp; Game Day.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <select
            aria-label="Inspect Club Defensive Field"
            value={team.id}
            onChange={(e) => {
              setModalSpot(null);
              onSelectInspectedTeam(e.target.value);
            }}
            className="min-h-[40px] w-full sm:w-auto max-w-full min-w-0 px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            {season.teamOrder.map((tid) => {
              const t = season.teams[tid];
              return (
                <option key={tid} value={tid}>
                  {t.code} — {t.city} {t.mascot} (DEF {t.teamDefense ?? 65})
                  {tid === season.userTeamId ? ' ★' : ''}
                </option>
              );
            })}
          </select>

          {!isUserTeam && (
            <button
              type="button"
              onClick={() => {
                setModalSpot(null);
                onSelectInspectedTeam(season.userTeamId);
              }}
              className="min-h-[42px] px-3 rounded-xl border text-xs font-bold hover:bg-[#1C2C3D]"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              My Club
            </button>
          )}
        </div>
      </div>

      {!isUserTeam && (
        <HeadScoutBanner
          headScout={userHeadScout}
          contextLabel={`Scouting defensive ratings for ${team.city} ${team.mascot}`}
          compact
        />
      )}

      {/* =====================================================================
          TEAM DEFENSE & PENALTY SUMMARY BAR (FULL-WIDTH BALANCED GRID)
          ===================================================================== */}
      <section
        className="rounded-2xl border p-2.5 sm:p-3.5 shadow-lg space-y-2.5"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor:
            profile.penalizedSlots.length > 0
              ? THEME.crimsonBorder
              : THEME.borderHairline,
        }}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div
            className="rounded-xl border p-2.5 sm:p-3"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1"
              style={{color: THEME.inkMuted}}>
              <Shield size={11} />
              Team Effective DEF
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                data-testid="team-effective-def-value"
                className="text-xl sm:text-2xl font-mono font-bold tabular-nums"
                style={{color: tierInfo.color}}>
                {profile.teamEffectiveDefense}
              </span>
              <span
                className="text-[11px] font-semibold truncate"
                style={{color: tierInfo.color}}>
                {tierInfo.label}
              </span>
            </div>
          </div>

          <div
            className="rounded-xl border p-2.5 sm:p-3"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="text-[10px] font-mono font-bold uppercase tracking-wider"
              style={{color: THEME.inkMuted}}>
              Unit Sub-Grades
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-center font-mono text-xs tabular-nums">
              {[
                {label: 'INF', val: profile.infieldGrade},
                {label: 'OF', val: profile.outfieldGrade},
                {label: 'BAT', val: profile.batteryGrade},
              ].map((u) => (
                <div
                  key={u.label}
                  className="rounded-lg border py-0.5"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div className="text-[9px]" style={{color: THEME.inkMuted}}>
                    {u.label}
                  </div>
                  <div className="font-bold">{u.val}</div>
                </div>
              ))}
            </div>
          </div>

          <div
            className="rounded-xl border p-2.5 sm:p-3"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="text-[10px] font-mono font-bold uppercase tracking-wider"
              style={{color: THEME.inkMuted}}>
              Live Simulation Impact
            </div>
            <div className="mt-1 space-y-0.5 font-mono text-xs tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span style={{color: THEME.inkSecondary}}>Opp BABIP</span>
                <span
                  className="font-bold"
                  style={{
                    color:
                      babipPts < 0
                        ? THEME.emerald
                        : babipPts > 0
                          ? THEME.crimson
                          : THEME.inkPrimary,
                  }}>
                  {babipPts > 0 ? `+${babipPts}` : babipPts} pts
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span style={{color: THEME.inkSecondary}}>Error Risk</span>
                <span
                  className="font-bold"
                  style={{
                    color:
                      profile.errorRiskDeltaPct <= 0
                        ? THEME.emerald
                        : profile.errorRiskDeltaPct <= 45
                          ? THEME.gold
                          : THEME.crimson,
                  }}>
                  {errorPctStr} (
                  {profile.errorRiskDeltaPct > 0
                    ? `+${profile.errorRiskDeltaPct}%`
                    : `${profile.errorRiskDeltaPct}%`}
                  )
                </span>
              </div>
            </div>
          </div>

          <div
            className="rounded-xl border p-2.5 sm:p-3"
            style={{
              backgroundColor:
                profile.penalizedSlots.length === 0
                  ? THEME.emeraldSoft
                  : THEME.crimsonSoft,
              borderColor:
                profile.penalizedSlots.length === 0
                  ? THEME.emeraldBorder
                  : THEME.crimsonBorder,
            }}>
            <div
              className="text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1"
              style={{
                color:
                  profile.penalizedSlots.length === 0
                    ? THEME.emerald
                    : THEME.crimson,
              }}>
              <svg
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true">
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              Out-of-Position Alerts
            </div>
            <div
              className="mt-1 text-lg sm:text-xl font-mono font-bold tabular-nums"
              style={{
                color:
                  profile.penalizedSlots.length === 0
                    ? THEME.emerald
                    : THEME.crimson,
              }}>
              {profile.penalizedSlots.length === 0
                ? '0 Penalties'
                : `${profile.penalizedSlots.length} ${profile.penalizedSlots.length === 1 ? 'Alert' : 'Alerts'}`}
            </div>
            <div
              className="text-[10px] font-medium truncate"
              style={{
                color:
                  profile.penalizedSlots.length === 0
                    ? THEME.emerald
                    : THEME.crimson,
              }}>
              {profile.penalizedSlots.length === 0
                ? 'All fielders at natural spots'
                : 'Tap any alert below to replace'}
            </div>
          </div>
        </div>

        {profile.penalizedSlots.length > 0 && (
          <div
            className="pt-2 border-t flex flex-wrap items-center gap-1.5"
            style={{borderColor: THEME.borderHairline}}>
            <span
              className="text-[10px] font-mono font-bold uppercase tracking-wider mr-1"
              style={{color: THEME.crimson}}>
              Active Penalties:
            </span>
            {profile.penalizedSlots.map((alert) => {
              const fc = fitColors(alert.fit.status);
              return (
                <button
                  key={`${alert.position}-${alert.playerId}`}
                  type="button"
                  onClick={() => openModalForSpot(alert.position)}
                  className="px-2 py-1 rounded-lg border text-[11px] font-mono font-semibold flex items-center gap-1.5 transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: fc.bg,
                    borderColor: fc.border,
                    color: fc.text,
                  }}>
                  <span className="font-bold">{alert.position}:</span>
                  <span>{lastNameOf(alert.playerName)}</span>
                  <span className="opacity-85">
                    (Nat {alert.naturalPosition} · -{alert.fit.penaltyPct}% DEF
                    · +{(alert.fit.errorRatePenalty * 100).toFixed(1)}% ERR)
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* =====================================================================
          CENTERED OVERHEAD FIELD ALIGNMENT CARD (ZERO DEAD COLUMN)
          ===================================================================== */}
      <section
        className="rounded-2xl border overflow-hidden shadow-lg"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b space-y-1.5"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center justify-between gap-2">
            <h3
              className="text-base sm:text-lg font-extrabold uppercase tracking-tight leading-tight min-w-0 truncate"
              style={{fontFamily: THEME.fontDisplay}}>
              Overhead Field Alignment
            </h3>
            {isUserTeam && (
              <button
                type="button"
                onClick={onAutoOptimizeDefense}
                data-testid="auto-optimize-defense-button"
                title="Optimize defensive positions among the active starting 9 (preserves batting order & bench)"
                className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider rounded-lg inline-flex items-center gap-1 transition-opacity hover:opacity-95 active:scale-[0.98] shadow-sm shrink-0 whitespace-nowrap"
                style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                <Sparkles size={12} className="shrink-0" />
                <span>OPTIMIZE</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] sm:text-[11px] font-mono">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#10B981]" />
              Natural
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
              Secondary
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#F87171]" />
              Out of Pos
            </span>
          </div>
        </div>

        <div className="p-2.5 sm:p-4" style={{backgroundColor: '#0B141D'}}>
          <div
            className="relative w-full max-w-[580px] mx-auto aspect-[460/425] sm:aspect-[460/405] rounded-xl overflow-hidden border-2 border-[#234A34] bg-[#173322] shadow-inner select-none"
            data-testid="overhead-field-assignment-diagram">
            {/* Crisp Overhead Baseball Diamond SVG */}
            <svg
              viewBox="0 0 460 410"
              preserveAspectRatio="xMidYMid slice"
              className="absolute inset-0 w-full h-full block pointer-events-none"
              aria-hidden="true">
              <defs>
                <clipPath id="assign-field-grass-clip">
                  <path d="M 230 370 L 20 160 A 256 256 0 0 1 440 160 Z" />
                </clipPath>
                <pattern
                  id="assign-mow-stripes"
                  width="30"
                  height="30"
                  patternUnits="userSpaceOnUse">
                  <rect width="15" height="30" fill="#22663F" />
                  <rect x="15" width="15" height="30" fill="#287348" />
                </pattern>
              </defs>

              {/* Stadium Apron */}
              <rect width="460" height="410" fill="#163020" />

              {/* Foul Territory */}
              <path
                d="M 230 392 L 6 168 A 276 276 0 0 1 454 168 Z"
                fill="#1E5233"
              />

              {/* Warning Track */}
              <path
                d="M 230 370 L 14 154 A 264 264 0 0 1 446 154 Z"
                fill="#A97B53"
              />

              {/* Outfield Wall */}
              <path
                d="M 14 154 A 264 264 0 0 1 446 154"
                fill="none"
                stroke="#0F2417"
                strokeWidth="5"
              />
              <path
                d="M 17 156 A 261 261 0 0 1 443 156"
                fill="none"
                stroke="#E5C67A"
                strokeWidth="1.5"
                strokeOpacity="0.8"
              />

              {/* Mowed Grass */}
              <g clipPath="url(#assign-field-grass-clip)">
                <rect
                  x="0"
                  y="0"
                  width="460"
                  height="410"
                  fill="url(#assign-mow-stripes)"
                />
              </g>

              {/* Distance Markers */}
              <text
                x="32"
                y="144"
                fill="#EFE7D6"
                fontSize="9"
                fontWeight="700"
                fontFamily="monospace"
                opacity="0.75">
                330
              </text>
              <text
                x="230"
                y="24"
                textAnchor="middle"
                fill="#EFE7D6"
                fontSize="9"
                fontWeight="700"
                fontFamily="monospace"
                opacity="0.75">
                405
              </text>
              <text
                x="428"
                y="144"
                textAnchor="end"
                fill="#EFE7D6"
                fontSize="9"
                fontWeight="700"
                fontFamily="monospace"
                opacity="0.75">
                330
              </text>

              {/* Warm Infield Clay Arc */}
              <path
                d="M 230 372 L 122 264 A 126 126 0 0 1 338 264 Z"
                fill="#C99A6B"
                stroke="#B48556"
                strokeWidth="1.2"
              />

              {/* Infield Grass Cutout */}
              <polygon
                points="230,196 300,266 230,336 160,266"
                fill="#277046"
              />

              {/* Basepaths */}
              <line
                x1="230"
                y1="348"
                x2="314"
                y2="264"
                stroke="#D9B084"
                strokeWidth="7"
              />
              <line
                x1="314"
                y1="264"
                x2="230"
                y2="180"
                stroke="#D9B084"
                strokeWidth="7"
              />
              <line
                x1="230"
                y1="180"
                x2="146"
                y2="264"
                stroke="#D9B084"
                strokeWidth="7"
              />
              <line
                x1="146"
                y1="264"
                x2="230"
                y2="348"
                stroke="#D9B084"
                strokeWidth="7"
              />

              {/* Foul Lines */}
              <line
                x1="230"
                y1="350"
                x2="16"
                y2="136"
                stroke="#F8F6F0"
                strokeWidth="1.8"
                strokeOpacity="0.88"
              />
              <line
                x1="230"
                y1="350"
                x2="444"
                y2="136"
                stroke="#F8F6F0"
                strokeWidth="1.8"
                strokeOpacity="0.88"
              />

              {/* Home Plate Circle & Mound */}
              <circle cx="230" cy="348" r="20" fill="#C99A6B" />
              <circle
                cx="230"
                cy="264"
                r="16"
                fill="#C99A6B"
                stroke="#B48556"
                strokeWidth="1.2"
              />
              <rect
                x="224"
                y="262.5"
                width="12"
                height="3"
                rx="1"
                fill="#FFFFFF"
              />

              {/* Bases */}
              <polygon
                points="225,343 235,343 235,348 230,353 225,348"
                fill="#FFFFFF"
                stroke="#181C20"
                strokeWidth="1"
              />
              {[
                {x: 314, y: 264},
                {x: 230, y: 180},
                {x: 146, y: 264},
              ].map((pt, i) => (
                <rect
                  key={i}
                  x={pt.x - 6}
                  y={pt.y - 6}
                  width="12"
                  height="12"
                  transform={`rotate(45 ${pt.x} ${pt.y})`}
                  fill="#FFFFFF"
                  stroke="#4F5760"
                  strokeWidth="1.2"
                />
              ))}

              {/* Dugout Label for DH Card */}
              <rect
                x="336"
                y="328"
                width="110"
                height="64"
                rx="8"
                fill="#102519"
                fillOpacity="0.7"
                stroke="#E5C67A"
                strokeOpacity="0.45"
                strokeDasharray="4 3"
              />
              <text
                x="391"
                y="399"
                textAnchor="middle"
                fill="#E5C67A"
                fontSize="8"
                fontWeight="700"
                fontFamily="monospace"
                opacity="0.85">
                DH DUGOUT
              </text>
            </svg>

            {/* Interactive Position Assignment Nodes */}
            {FIELD_NODE_COORDS.map(({pos, leftPct, topPct}) => {
              const slot = profile.slots[pos];
              const player = slot?.player;
              const fit = slot?.fit;
              const isSelected = modalSpot === pos;
              const isDragTarget = pos !== 'P' && dragOverSpot === pos;
              const fc = fitColors(fit?.status ?? 'natural');
              const isPenalized = Boolean(fit && fit.status !== 'natural');
              const isDraggable = isUserTeam && pos !== 'P';

              const displayedBase = player
                ? getScoutedPlayerView(
                    player,
                    userHeadScout,
                    isUserTeam ? 'OWN_PLB' : 'EXTERNAL',
                  ).defense.displayed
                : 0;
              const displayedEff =
                fit && player
                  ? Math.max(
                      10,
                      Math.round(displayedBase * (1 - fit.penaltyPct / 100)),
                    )
                  : 0;

              return (
                <button
                  key={pos}
                  type="button"
                  data-testid={`field-node-${pos}`}
                  draggable={isDraggable}
                  onClick={() => openModalForSpot(pos)}
                  onDragStart={(e) => {
                    if (!isDraggable) return;
                    e.dataTransfer.setData('text/plain', `pos:${pos}`);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    if (!isUserTeam || pos === 'P') return;
                    e.preventDefault();
                    setDragOverSpot(pos);
                  }}
                  onDragLeave={() => {
                    if (dragOverSpot === pos) setDragOverSpot(null);
                  }}
                  onDrop={(e) => {
                    if (pos !== 'P') handleDropOnFieldPos(e, pos);
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-xl backdrop-blur-[3px] px-1.5 py-1 shadow-md transition-transform text-left focus:outline-none hover:scale-[1.04] active:scale-[0.98]"
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    width: 'clamp(76px, 21%, 118px)',
                    backgroundColor: 'rgba(13, 21, 30, 0.94)',
                    border: `2px solid ${
                      isDragTarget
                        ? '#F5C242'
                        : isSelected
                          ? '#EDF4FC'
                          : fc.ring
                    }`,
                    boxShadow: isSelected
                      ? '0 0 0 3px rgba(245, 194, 66, 0.85), 0 4px 12px rgba(0,0,0,0.45)'
                      : isDragTarget
                        ? '0 0 0 3px rgba(124, 227, 174, 0.9)'
                        : '0 2px 10px rgba(0,0,0,0.45)',
                    zIndex: isSelected ? 20 : 10,
                  }}>
                  {/* Top Row: Pos Code + Effective DEF */}
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <span
                      className="px-1 py-[1px] rounded text-[9px] sm:text-[10px] font-mono font-bold text-white leading-none"
                      style={{backgroundColor: fc.pillBg}}>
                      {pos}
                    </span>
                    {player && fit && (
                      <span
                        className="text-[9px] sm:text-[10px] font-mono font-bold tabular-nums leading-none truncate"
                        style={{color: fc.text}}>
                        {pos === 'DH' && fit.status === 'natural'
                          ? `OVR ${player.overall}`
                          : isPenalized
                            ? `${displayedBase}→${displayedEff}`
                            : `DEF ${displayedEff}`}
                      </span>
                    )}
                  </div>

                  {/* Middle Row: Portrait + Last Name */}
                  {player ? (
                    <div className="flex items-center gap-1 min-w-0">
                      <PlayerPortrait
                        id={player.id}
                        name={player.name}
                        ethnicity={player.ethnicity}
                        age={player.age}
                        position={player.position}
                        jerseyNumber={player.jerseyNumber}
                        portraitSeed={player.portraitSeed}
                        primaryColor={team.primaryColor}
                        secondaryColor={team.secondaryColor}
                        accentColor={resolveTeamPalette(team).accentColor}
                        teamMonogram={resolveTeamPalette(team).monogram}
                        size="xs"
                        className="!w-5 !h-5 sm:!w-6 sm:!h-6 rounded"
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-[10px] sm:text-[11px] font-bold leading-tight truncate"
                          style={{color: THEME.inkPrimary}}>
                          {lastNameOf(player.name)}
                        </div>
                        <div
                          className="text-[8px] sm:text-[9px] font-mono leading-tight truncate"
                          style={{
                            color: isPenalized ? fc.text : THEME.inkSecondary,
                            fontWeight: isPenalized ? 700 : 500,
                          }}>
                          {isPenalized
                            ? `Nat:${player.position} -${fit?.penaltyPct}%`
                            : pos === 'P'
                              ? player.role === 'SP'
                                ? `${player.throws}HP · SP${player.rotationSlot ?? 1}`
                                : `${player.throws}HP · ${player.role}`
                              : slot.isInjuredFallback
                                ? 'IL Fill'
                                : `Nat:${player.position}`}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="text-[10px] font-mono"
                      style={{color: THEME.inkMuted}}>
                      Unassigned
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div
          data-testid="field-alignment-helper-tip"
          className="px-4 py-2.5 border-t text-center text-xs font-medium"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
            color: THEME.inkSecondary,
          }}>
          {isUserTeam
            ? 'Tap any fielder on the field alignment to assign or swap replacements.'
            : `Inspecting ${team.city} ${team.mascot}'s starting defensive alignment — tap any fielder to view details.`}
        </div>
      </section>

      {/* =====================================================================
          TAP-TO-REPLACE CENTERED MODAL OVERLAY
          ===================================================================== */}
      {modalSpot && (
        <div
          data-testid="field-replace-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="field-replace-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseModal();
          }}
          className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-sm overflow-y-auto touch-auto">
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) handleCloseModal();
            }}
            className="min-h-full flex flex-col items-center p-3 sm:p-4">
            <div
              data-testid="field-replace-modal"
              className="m-auto w-[92vw] max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border shadow-2xl flex flex-col"
              style={{
                backgroundColor: '#121C27',
                borderColor: '#223142',
              }}>
              {/* Modal Header */}
              <div
                className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: '#223142',
                }}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="px-2 py-1 rounded-lg font-mono text-xs font-extrabold text-white shrink-0"
                    style={{
                      backgroundColor: fitColors(
                        currentModalFit?.status ?? 'natural',
                      ).pillBg,
                    }}>
                    {modalSpot}
                  </span>
                  <div className="min-w-0">
                    <div
                      className="text-[10px] font-mono font-bold uppercase tracking-wider leading-none"
                      style={{color: THEME.inkMuted}}>
                      {isUserTeam ? 'Assign or Swap Fielder' : 'Position Details'}
                    </div>
                    <h3
                      id="field-replace-modal-title"
                      className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-tight truncate mt-0.5"
                      style={{
                        fontFamily: THEME.fontDisplay,
                        color: THEME.inkPrimary,
                      }}>
                      {modalSpot} — {FIELD_POSITION_LABELS[modalSpot]}
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="field-replace-modal-close"
                  onClick={handleCloseModal}
                  aria-label="Close position assignment modal"
                  className="w-9 h-9 rounded-xl border flex items-center justify-center transition-colors hover:bg-[#1C2C3D] shrink-0"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  <X size={16} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-3.5 sm:p-4 space-y-3.5">
                {/* 1. Current Assignment Card */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[10px] font-mono font-bold uppercase tracking-wider"
                      style={{color: THEME.inkMuted}}>
                      Current Assignment
                    </span>
                    {currentModalPlayer && (
                      <button
                        type="button"
                        onClick={() => {
                          setModalSpot(null);
                          onOpenPlayerCard(currentModalPlayer, team.id);
                        }}
                        className="text-[10px] font-mono font-bold underline underline-offset-2 hover:opacity-90"
                        style={{color: THEME.infoText}}>
                        Inspect Player Card →
                      </button>
                    )}
                  </div>

                  {currentModalPlayer && currentModalFit ? (
                    <div
                      data-testid="field-replace-current-card"
                      className="rounded-xl border p-3 space-y-2"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: fitColors(currentModalFit.status).border,
                      }}>
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlayerPortrait
                            id={currentModalPlayer.id}
                            name={currentModalPlayer.name}
                            ethnicity={currentModalPlayer.ethnicity}
                            age={currentModalPlayer.age}
                            position={currentModalPlayer.position}
                            jerseyNumber={currentModalPlayer.jerseyNumber}
                            portraitSeed={currentModalPlayer.portraitSeed}
                            primaryColor={team.primaryColor}
                            secondaryColor={team.secondaryColor}
                            accentColor={resolveTeamPalette(team).accentColor}
                            teamMonogram={resolveTeamPalette(team).monogram}
                            size="sm"
                            showJerseyBadge
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="text-sm font-bold truncate"
                                style={{color: THEME.inkPrimary}}>
                                {currentModalPlayer.name}
                              </span>
                              {isPlayerInjured(currentModalPlayer) && (
                                <span
                                  className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold"
                                  style={{
                                    backgroundColor: THEME.crimsonSoft,
                                    borderColor: THEME.crimson,
                                    color: THEME.crimson,
                                  }}>
                                  IL · {currentModalPlayer.injury?.daysRemaining}d
                                </span>
                              )}
                            </div>
                            <div
                              className="text-[11px] font-mono tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5"
                              style={{color: THEME.inkSecondary}}>
                              <span>
                                Nat:{' '}
                                <strong style={{color: THEME.inkPrimary}}>
                                  {currentModalPlayer.position}
                                </strong>
                              </span>
                              <span>
                                OVR{' '}
                                <strong style={{color: THEME.inkPrimary}}>
                                  {currentModalScouted?.overall.displayed ??
                                    currentModalPlayer.overall}
                                </strong>
                              </span>
                              <span>
                                Eff DEF{' '}
                                <strong
                                  style={{
                                    color: fitColors(currentModalFit.status)
                                      .text,
                                  }}>
                                  {currentDisplayEff}
                                </strong>
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0 space-y-0.5">
                          <span
                            className="inline-block px-2 py-0.5 rounded border text-[10px] font-mono font-bold whitespace-nowrap"
                            style={{
                              backgroundColor: fitColors(currentModalFit.status)
                                .bg,
                              borderColor: fitColors(currentModalFit.status)
                                .border,
                              color: fitColors(currentModalFit.status).text,
                            }}>
                            {formatFitOptionLabel(currentModalFit)}
                          </span>
                          {currentModalFit.errorRatePenalty > 0 && (
                            <div
                              className="text-[10px] font-mono font-bold"
                              style={{color: THEME.crimson}}>
                              +{(currentModalFit.errorRatePenalty * 100).toFixed(1)}%
                              Err
                            </div>
                          )}
                        </div>
                      </div>

                      {currentModalSlot?.isInjuredFallback &&
                        rawAssignedForModal && (
                          <div
                            className="rounded-lg border px-2.5 py-1.5 text-[11px] font-mono flex items-center gap-1.5"
                            style={{
                              backgroundColor: THEME.crimsonSoft,
                              borderColor: THEME.crimsonBorder,
                              color: THEME.crimson,
                            }}>
                            <span className="font-extrabold">IL WARNING:</span>
                            <span className="truncate">
                              Starter {rawAssignedForModal.name} is on IL (
                              {rawAssignedForModal.injury?.daysRemaining ?? 0}d)
                              — {currentModalPlayer.name} is filling in.
                            </span>
                          </div>
                        )}
                    </div>
                  ) : (
                    <div
                      className="rounded-xl border p-3 text-xs font-mono"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderHairline,
                        color: THEME.inkMuted,
                      }}>
                      No player currently assigned to {modalSpot}.
                    </div>
                  )}
                </div>

                {/* 2. Eligible Replacement Dropdown + Live Preview Card (Editable Club) */}
                {isUserTeam ? (
                  <>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="field-replace-select"
                          className="text-[10px] font-mono font-bold uppercase tracking-wider"
                          style={{color: THEME.inkSecondary}}>
                          {modalSpot === 'P'
                            ? 'Select Active Pitcher'
                            : 'Select Replacement Player'}
                        </label>
                        {modalSpot !== 'P' && (
                          <label
                            className="inline-flex items-center gap-1.5 text-[11px] font-mono cursor-pointer select-none"
                            style={{color: THEME.inkSecondary}}>
                            <input
                              type="checkbox"
                              data-testid="field-replace-include-pitchers"
                              checked={includePitchers}
                              onChange={(e) =>
                                setIncludePitchers(e.target.checked)
                              }
                              className="rounded border-[#334860] bg-[#16222F] accent-[#10B981]"
                            />
                            <span>Include pitchers</span>
                          </label>
                        )}
                      </div>

                      {replacementCandidates.length > 0 ? (
                        <select
                          id="field-replace-select"
                          data-testid="field-replace-select"
                          value={selectedCandidate?.player.id ?? ''}
                          onChange={(e) =>
                            setSelectedCandidateId(e.target.value)
                          }
                          className="min-h-[44px] w-full rounded-xl border px-3 py-2 text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#10B981]/60"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderColor: THEME.borderStrong,
                            color: THEME.inkPrimary,
                          }}>
                          {replacementCandidates.map((cand) => {
                            const optionLabel = cand.isPitcherSpot
                              ? `${cand.player.name} (${cand.player.role}) • ${cand.assignmentLabel} • Natural • DEF ${cand.projectedDisplayEff}`
                              : `${cand.player.name} (${cand.player.position}) • ${cand.assignmentLabel} • ${formatFitOptionLabel(cand.fit)} • DEF ${cand.projectedDisplayEff}`;
                            return (
                              <option
                                key={cand.player.id}
                                value={cand.player.id}>
                                {optionLabel}
                              </option>
                            );
                          })}
                        </select>
                      ) : (
                        <div
                          className="rounded-xl border px-3 py-2.5 text-xs font-mono"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderColor: THEME.borderHairline,
                            color: THEME.inkMuted,
                          }}>
                          No eligible healthy replacements available on the
                          active roster.
                        </div>
                      )}
                    </div>

                    {/* 3. Compact Live Preview Card for Selected Dropdown Candidate */}
                    {selectedCandidate && (
                      <div
                        data-testid="field-replace-preview-card"
                        className="rounded-xl border p-3 space-y-2"
                        style={{
                          backgroundColor: '#16222F',
                          borderColor: fitColors(selectedCandidate.fit.status)
                            .border,
                        }}>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[10px] font-mono font-bold uppercase tracking-wider"
                            style={{color: THEME.inkMuted}}>
                            Replacement Preview
                          </span>
                          <span
                            data-testid="field-replace-action-badge"
                            className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold"
                            style={
                              selectedCandidate.isPitcherSpot
                                ? {
                                    backgroundColor: THEME.infoBg,
                                    borderColor: THEME.infoBorder,
                                    color: THEME.infoText,
                                  }
                                : selectedCandidate.assignedPos
                                  ? {
                                      backgroundColor: THEME.infoBg,
                                      borderColor: THEME.infoBorder,
                                      color: THEME.infoText,
                                    }
                                  : {
                                      backgroundColor: THEME.emeraldSoft,
                                      borderColor: THEME.emeraldBorder,
                                      color: THEME.emerald,
                                    }
                            }>
                            {selectedCandidate.isPitcherSpot
                              ? selectedCandidate.player.role === 'SP'
                                ? selectedCandidate.player.rotationSlot
                                  ? `Set Next Starter (SP${selectedCandidate.player.rotationSlot})`
                                  : 'Swap Into Rotation (SP·LR)'
                                : `Swap with Bullpen (${selectedCandidate.player.role})`
                              : selectedCandidate.assignedPos
                                ? `Swap with ${selectedCandidate.assignedPos}`
                                : 'Assign from Bench'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PlayerPortrait
                              id={selectedCandidate.player.id}
                              name={selectedCandidate.player.name}
                              ethnicity={selectedCandidate.player.ethnicity}
                              age={selectedCandidate.player.age}
                              position={selectedCandidate.player.position}
                              jerseyNumber={
                                selectedCandidate.player.jerseyNumber
                              }
                              portraitSeed={
                                selectedCandidate.player.portraitSeed
                              }
                              primaryColor={team.primaryColor}
                              secondaryColor={team.secondaryColor}
                              accentColor={resolveTeamPalette(team).accentColor}
                              teamMonogram={resolveTeamPalette(team).monogram}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <div
                                className="text-xs sm:text-sm font-bold truncate"
                                style={{color: THEME.inkPrimary}}>
                                {selectedCandidate.player.name}
                              </div>
                              <div
                                className="text-[10px] font-mono tabular-nums truncate"
                                style={{color: THEME.inkSecondary}}>
                                {selectedCandidate.isPitcherSpot
                                  ? `OVR ${selectedCandidate.displayedOvr} · VEL ${selectedCandidate.displayedVelo} · CTL ${selectedCandidate.displayedCtrl} · MOV ${selectedCandidate.displayedMov} · ${velocityToMph(selectedCandidate.displayedVelo)} MPH`
                                  : `Nat:${selectedCandidate.player.position} · OVR ${selectedCandidate.displayedOvr} · CON ${selectedCandidate.displayedCon} · PWR ${selectedCandidate.displayedPwr} · ${formatAvg(selectedCandidate.player.batting.h, selectedCandidate.player.batting.ab)}`}
                              </div>
                              {selectedCandidate.isPitcherSpot && (
                                <div
                                  className="text-[10px] font-mono tabular-nums truncate"
                                  style={{color: THEME.inkMuted}}>
                                  {formatEra(selectedCandidate.player.pitching)} ERA ·{' '}
                                  {selectedCandidate.player.restDays >= 4
                                    ? 'Fresh'
                                    : `${selectedCandidate.player.restDays}d rest`}
                                </div>
                              )}
                            </div>
                          </div>

                          <span
                            className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold shrink-0"
                            style={{
                              backgroundColor: fitColors(
                                selectedCandidate.fit.status,
                              ).bg,
                              borderColor: fitColors(
                                selectedCandidate.fit.status,
                              ).border,
                              color: fitColors(selectedCandidate.fit.status)
                                .text,
                            }}>
                            {formatFitOptionLabel(selectedCandidate.fit)}
                          </span>
                        </div>

                        {/* Before / After Effective DEF Delta Row */}
                        <div
                          className="pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
                          style={{borderColor: THEME.borderHairline}}>
                          <div style={{color: THEME.inkSecondary}}>
                            Eff DEF at <strong>{modalSpot}</strong>:{' '}
                            <span style={{color: THEME.inkPrimary}}>
                              {currentDisplayEff}
                            </span>{' '}
                            →{' '}
                            <strong
                              style={{
                                color: fitColors(selectedCandidate.fit.status)
                                  .text,
                              }}>
                              {selectedCandidate.projectedDisplayEff}
                            </strong>
                          </div>

                          <span
                            data-testid="field-replace-def-delta"
                            className="px-2 py-0.5 rounded font-bold text-[11px]"
                            style={{
                              backgroundColor:
                                defDelta > 0
                                  ? THEME.emeraldSoft
                                  : defDelta < 0
                                    ? THEME.crimsonSoft
                                    : THEME.cardBg,
                              color:
                                defDelta > 0
                                  ? THEME.emerald
                                  : defDelta < 0
                                    ? THEME.crimson
                                    : THEME.inkSecondary,
                            }}>
                            {defDelta > 0
                              ? `+${defDelta} DEF`
                              : defDelta < 0
                                ? `${defDelta} DEF`
                                : '±0 DEF'}
                          </span>
                        </div>

                        {selectedCandidate.assignedPos &&
                          currentModalPlayer &&
                          swapReturnFit && (
                            <div
                              className="text-[10px] font-mono leading-snug"
                              style={{color: THEME.inkSecondary}}>
                              Swap effect: {currentModalPlayer.name} moves to{' '}
                              <strong style={{color: THEME.inkPrimary}}>
                                {selectedCandidate.assignedPos}
                              </strong>{' '}
                              (
                              <span
                                style={{
                                  color: fitColors(swapReturnFit.status).text,
                                }}>
                                {formatFitOptionLabel(swapReturnFit)} · DEF{' '}
                                {swapReturnFit.effectiveDefense}
                              </span>
                              )
                            </div>
                          )}
                      </div>
                    )}
                  </>
                ) : (
                  <div
                    className="rounded-xl border p-3 text-xs leading-snug"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkSecondary,
                    }}>
                    Scouting View is read-only. Switch back to your club to
                    assign or swap defensive starters.
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div
                className="px-4 py-3 border-t flex items-center justify-end gap-2 shrink-0"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: '#223142',
                }}>
                <button
                  type="button"
                  data-testid="field-replace-cancel-button"
                  onClick={handleCloseModal}
                  className="min-h-[44px] px-4 rounded-xl border text-xs sm:text-sm font-bold transition-colors hover:bg-[#1C2C3D]"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  {isUserTeam ? 'Cancel' : 'Close'}
                </button>

                {isUserTeam && (
                  <button
                    type="button"
                    data-testid="field-replace-confirm-button"
                    disabled={!selectedCandidate}
                    onClick={handleConfirmReplacement}
                    className="min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-extrabold transition-opacity hover:opacity-95 disabled:opacity-40 shadow-md"
                    style={{
                      backgroundColor: THEME.emerald,
                      color: '#0A1118',
                    }}>
                    Assign / Swap Player
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
