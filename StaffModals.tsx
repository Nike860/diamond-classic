import {
  Activity,
  ArrowLeft,
  Heart,
  RefreshCw,
  Shield,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import type {
  SeasonState,
  StaffMember,
  StaffRole,
  Team,
} from '../baseballTypes';
import {resolveTeamPalette, THEME} from '../constants';
import {clampNum} from '../franchiseEngine';
import {
  computeScoutingSpread,
  computeStaffModifiers,
  getHeadScoutSpeedProfile,
  getStaffByRole,
  getStaffLetterGrade,
  getStaffLevel,
  getStaffTrainingSpec,
  STAFF_ROLE_META,
} from '../staffEngine';
import {
  getDailyTasksView,
  hireCostTP,
  refreshCostTP,
} from '../trainingPointsEngine';
import {
  buildStaffFanPulse,
  getSafeStaffFanSentiment,
  getStaffFanSentimentTier,
} from '../utils/fanSentiment';
import {gameAudio} from '../utils/helper';
import {
  StaffFanSentimentSvgIcon,
  StaffSentimentAndMoralePanel,
} from './FanSentimentBadge';
import {PlayerPortrait} from './PlayerPortrait';
import {
  staffGradeTier,
  StaffLevelBadge,
  type StaffUpgradeFeedback,
} from './StaffPanel';

// ============================================================================
// SHARED BADGE & ROLE HELPERS
// ============================================================================

export function staffRoleUpperTitle(role: StaffRole): string {
  switch (role) {
    case 'MANAGER':
      return 'MANAGER';
    case 'HITTING_COACH':
      return 'HITTING COACH';
    case 'PITCHING_COACH':
      return 'PITCHING COACH';
    case 'MEDICAL_TRAINER':
      return 'MEDICAL TRAINER';
    case 'HEAD_SCOUT':
    default:
      return 'HEAD SCOUT';
  }
}

function getJobSecurityStatusLabel(
  tierId: ReturnType<typeof getStaffFanSentimentTier>['id'],
): string {
  switch (tierId) {
    case 'BELOVED_GENIUS':
      return 'Beloved';
    case 'TRUSTED_SOLID':
      return 'Secure';
    case 'HOT_SEAT':
      return 'Hot Seat';
    case 'SCAPEGOAT':
    default:
      return 'Watchlist · Hot Seat';
  }
}

function getCandidateKeyModifierSummary(candidate: StaffMember): string {
  const synthStaff = {
    manager: candidate,
    hittingCoach: candidate,
    pitchingCoach: candidate,
    medicalTrainer: candidate,
    headScout: candidate,
  };
  const mods = computeStaffModifiers(synthStaff);
  switch (candidate.role) {
    case 'MANAGER':
      return `${mods.clutchWinPctLabel} Clutch · ${mods.bullpenIqLabel}`;
    case 'HITTING_COACH':
      return `${mods.battingAvgMod >= 0 ? '+' : ''}${mods.battingAvgMod.toFixed(3)} AVG · ${mods.hittingDevMult.toFixed(2)}× Hit Dev`;
    case 'PITCHING_COACH':
      return `${mods.eraDeltaEstimate > 0 ? '+' : ''}${mods.eraDeltaEstimate.toFixed(2)} ERA · ${mods.pitchingDevMult.toFixed(2)}× Pitch Dev`;
    case 'MEDICAL_TRAINER':
      return `${mods.injuryRiskDeltaPct > 0 ? '+' : ''}${mods.injuryRiskDeltaPct}% Injury Risk · ${mods.recoverySpeedLabel} IL`;
    case 'HEAD_SCOUT':
    default:
      return `${mods.scoutingSpeedRangeLabel} · ±${mods.scoutingSpread} Acc`;
  }
}

function roleIcon(role: StaffRole, size = 15) {
  switch (role) {
    case 'MANAGER':
      return <Shield size={size} />;
    case 'HITTING_COACH':
      return <Zap size={size} />;
    case 'PITCHING_COACH':
      return <Activity size={size} />;
    case 'MEDICAL_TRAINER':
      return <Heart size={size} />;
    case 'HEAD_SCOUT':
    default:
      return <Sparkles size={size} />;
  }
}

/**
 * Computes clean editorial simulation modifier tiles for any single StaffMember
 * (even a Staff Market candidate or rival team's coach).
 */
function buildSingleStaffModifierTiles(member: StaffMember): Array<{
  label: string;
  value: string;
  sub: string;
  tone: 'emerald' | 'crimson' | 'neutral' | 'gold';
}> {
  const synthStaff = {
    manager: member,
    hittingCoach: member,
    pitchingCoach: member,
    medicalTrainer: member,
    headScout: member,
  };
  const mods = computeStaffModifiers(synthStaff);

  switch (member.role) {
    case 'MANAGER':
      return [
        {
          label: 'Clutch Win Edge',
          value: mods.clutchWinPctLabel,
          sub: 'Late-inning close-game execution',
          tone: mods.clutchWinEdge >= 0 ? 'emerald' : 'crimson',
        },
        {
          label: 'Bullpen IQ',
          value: `${Math.round(mods.highLeverageBullpenIq * 100)}%`,
          sub: mods.bullpenIqLabel,
          tone:
            mods.managerGrade >= 70
              ? 'emerald'
              : mods.managerGrade >= 50
                ? 'gold'
                : 'crimson',
        },
        {
          label: 'Starter Hook Timing',
          value: `${Math.round(mods.starterHookScale * 100)}% PC`,
          sub: 'Innings 6–9 pitch-budget pull point',
          tone: 'neutral',
        },
      ];
    case 'HITTING_COACH':
      return [
        {
          label: 'Team Batting AVG Mod',
          value: `${mods.battingAvgMod >= 0 ? '+' : ''}${mods.battingAvgMod.toFixed(3)}`,
          sub: 'Applied live to PLB plate appearances',
          tone: mods.battingAvgMod >= 0 ? 'emerald' : 'crimson',
        },
        {
          label: 'Contact & Power Dev',
          value: `${mods.hittingDevMult.toFixed(2)}×`,
          sub: 'Growth rate in PLB & Minor Leagues',
          tone: mods.hittingDevMult >= 1 ? 'emerald' : 'crimson',
        },
        {
          label: 'Prospect Pipeline Boost',
          value:
            mods.hittingCoachGrade >= 80
              ? 'Elite Impact'
              : mods.hittingCoachGrade >= 60
                ? 'Steady Growth'
                : 'Below Avg',
          sub: 'Accelerates hitters under age 27',
          tone: mods.hittingCoachGrade >= 70 ? 'emerald' : 'gold',
        },
      ];
    case 'PITCHING_COACH':
      return [
        {
          label: 'Team ERA Impact',
          value: `${mods.eraDeltaEstimate > 0 ? '+' : ''}${mods.eraDeltaEstimate.toFixed(2)} ERA`,
          sub: 'Strikeout, walk & HR suppression edge',
          tone: mods.eraDeltaEstimate <= 0 ? 'emerald' : 'crimson',
        },
        {
          label: 'Velocity & Control Dev',
          value: `${mods.pitchingDevMult.toFixed(2)}×`,
          sub: 'Pitcher development in PLB & MiLB',
          tone: mods.pitchingDevMult >= 1 ? 'emerald' : 'crimson',
        },
        {
          label: 'Command & Sequencing',
          value: `${mods.pitchingSimEdge >= 0 ? '+' : ''}${(mods.pitchingSimEdge * 100).toFixed(1)}%`,
          sub: 'Live mound sim advantage',
          tone: mods.pitchingSimEdge >= 0 ? 'emerald' : 'crimson',
        },
      ];
    case 'MEDICAL_TRAINER':
      return [
        {
          label: 'Injury Risk Change',
          value: `${mods.injuryRiskDeltaPct > 0 ? '+' : ''}${mods.injuryRiskDeltaPct}%`,
          sub: `${mods.injuryRiskMult.toFixed(2)}× baseline daily injury rate`,
          tone: mods.injuryRiskDeltaPct <= 0 ? 'emerald' : 'crimson',
        },
        {
          label: 'Recovery Speed',
          value: mods.recoverySpeedLabel,
          sub: 'Faster return from Injured List',
          tone: mods.medicalTrainerGrade >= 55 ? 'emerald' : 'crimson',
        },
        {
          label: 'Daily Bonus Healing',
          value: `${Math.round(mods.recoverySpeedBonus * 100)}%`,
          sub: 'Chance of extra recovery day on IL',
          tone: mods.medicalTrainerGrade >= 70 ? 'emerald' : 'gold',
        },
      ];
    case 'HEAD_SCOUT':
    default: {
      const sc = computeScoutingSpread(member.grade);
      const speed = getHeadScoutSpeedProfile(member.grade);
      return [
        {
          label: 'Draft Scouting Speed',
          value: speed.rangeLabel,
          sub: `Sequential queue · ~${speed.est70DayCapacity} prospects / 70d`,
          tone:
            speed.maxDays <= 3
              ? 'emerald'
              : speed.maxDays <= 4
                ? 'gold'
                : 'crimson',
        },
        {
          label: 'Rating Uncertainty',
          value: `±${sc.spread}`,
          sub: `External & Draft Room band (MiLB ±${Math.round(sc.spread * 0.5)})`,
          tone:
            sc.spread <= 6 ? 'emerald' : sc.spread <= 12 ? 'gold' : 'crimson',
        },
        {
          label: 'Report Precision',
          value: sc.tierLabel,
          sub: 'Draft, Free Agency & rival accuracy',
          tone:
            sc.tierLabel === 'Pinpoint' || sc.tierLabel === 'Reliable'
              ? 'emerald'
              : sc.tierLabel === 'Moderate'
                ? 'gold'
                : 'crimson',
        },
      ];
    }
  }
}

// ============================================================================
// 0. ROLE CANDIDATE HIRING / REPLACEMENT PICKER MODAL (TP-BASED)
// ============================================================================

export function StaffCandidatePickerModal({
  season,
  role,
  onHireCandidate,
  onRefreshMarket,
  onClose,
}: {
  season: SeasonState;
  role: StaffRole;
  onHireCandidate: (role: StaffRole, candidateId: string) => void;
  onRefreshMarket?: (role: StaffRole) => void;
  onClose: () => void;
}) {
  const [sortBy, setSortBy] = useState<'GRADE' | 'COST_TP'>('GRADE');

  // Capture-phase Esc closes ONLY this picker before App.tsx closes the underlying coach detail screen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const userTeam = season.teams[season.userTeamId];
  const currentHolder = userTeam?.staff
    ? getStaffByRole(userTeam.staff, role)
    : undefined;
  const isVacant = !currentHolder || Boolean(currentHolder.vacant);
  const tpView = getDailyTasksView(season);
  const tpBalance = tpView.balance;
  const nextRefreshCost = refreshCostTP(tpView.refreshesThisSeason);
  const refreshDeficit = Math.max(0, nextRefreshCost - tpBalance);
  const canAffordRefresh = tpBalance >= nextRefreshCost;
  const roleLabel = staffRoleUpperTitle(role);

  const candidates = useMemo(() => {
    const list = (season.staffMarket ?? []).filter((c) => c.role === role);
    return [...list].sort((a, b) => {
      const aCost = hireCostTP(a.grade, getStaffLevel(a));
      const bCost = hireCostTP(b.grade, getStaffLevel(b));
      if (sortBy === 'COST_TP') {
        return aCost - bCost || b.grade - a.grade;
      }
      return b.grade - a.grade || aCost - bCost;
    });
  }, [season.staffMarket, role, sortBy]);

  if (!userTeam) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${isVacant ? 'Hire' : 'Replace'} ${roleLabel} Candidates`}
      data-playground-modal="true"
      data-testid="staff-candidate-picker-modal"
      className="fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[calc(100dvh-16px)] sm:max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Non-Scrolling Header */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: THEME.emeraldSoft,
                  borderColor: THEME.emeraldBorder,
                  color: THEME.emerald,
                }}>
                {roleIcon(role, 11)}
                <span>{roleLabel}</span>
              </span>
              <span
                className="text-[10.5px] font-mono"
                style={{color: THEME.inkSecondary}}>
                {candidates.length} Available
              </span>
            </div>
            <h2
              className="text-lg sm:text-xl font-extrabold uppercase tracking-tight leading-tight mt-0.5 truncate"
              style={{fontFamily: THEME.fontDisplay}}>
              {isVacant
                ? `Hire ${roleLabel} Candidate`
                : `Replace ${currentHolder?.name ?? roleLabel}`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Candidate Picker"
            className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <X size={18} />
          </button>
        </div>

        {/* TP Balance, Refresh & Sort Sub-Bar */}
        <div
          className="px-3.5 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
            <span
              className="px-2 py-0.5 rounded border font-bold"
              style={{
                backgroundColor: THEME.goldSoft,
                borderColor: THEME.goldBorder,
                color: THEME.gold,
              }}>
              TP {tpBalance}
            </span>
            {!isVacant && currentHolder && (
              <span
                className="inline-flex flex-wrap items-center gap-1.5"
                style={{color: THEME.inkSecondary}}>
                <span>
                  Current: {getStaffLetterGrade(currentHolder.grade)} ·{' '}
                  {currentHolder.grade}/100
                </span>
                <StaffLevelBadge level={getStaffLevel(currentHolder)} compact />
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {onRefreshMarket && (
              <button
                type="button"
                disabled={!canAffordRefresh}
                data-testid="picker-refresh-market-btn"
                onClick={() => onRefreshMarket(role)}
                title={
                  canAffordRefresh
                    ? `Refresh ${roleLabel} candidates for ${nextRefreshCost} TP`
                    : `Need ${refreshDeficit} more TP to refresh (have ${tpBalance} TP)`
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg border text-[10.5px] font-mono font-bold transition-opacity disabled:opacity-45"
                style={{
                  backgroundColor: canAffordRefresh
                    ? THEME.goldSoft
                    : THEME.cardBg,
                  color: canAffordRefresh ? THEME.gold : THEME.inkMuted,
                  borderColor: canAffordRefresh
                    ? THEME.goldBorder
                    : THEME.borderHairline,
                }}>
                <RefreshCw size={11} />
                <span>
                  {canAffordRefresh
                    ? `Refresh candidates (${nextRefreshCost} TP)`
                    : `Refresh candidates (${nextRefreshCost} TP) · Need ${refreshDeficit} more TP`}
                </span>
              </button>
            )}

            <div className="flex items-center gap-1">
              {(
                [
                  {id: 'GRADE', label: 'Top Grade'},
                  {id: 'COST_TP', label: 'Lowest TP'},
                ] as const
              ).map((opt) => {
                const active = sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSortBy(opt.id)}
                    className="px-2.5 py-1 min-h-[30px] rounded-lg border text-[10.5px] font-mono font-bold transition-colors"
                    style={{
                      backgroundColor: active ? '#EDF4FC' : THEME.cardBg,
                      color: active ? '#0A1118' : THEME.inkSecondary,
                      borderColor: active ? '#EDF4FC' : THEME.borderHairline,
                    }}>
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Scrollable Candidate List */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3 sm:p-4 space-y-2">
          {candidates.length === 0 ? (
            <div
              className="rounded-xl border p-6 text-center text-xs"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkMuted,
              }}>
              No free-agent candidates currently listed for {roleLabel}.
            </div>
          ) : (
            candidates.map((cand) => {
              const cTier = staffGradeTier(cand.grade);
              const candLevel = getStaffLevel(cand);
              const costTP = hireCostTP(cand.grade, candLevel);
              const canAfford = tpBalance >= costTP;
              const tpDeficit = Math.max(0, costTP - tpBalance);
              const diff =
                !isVacant && currentHolder
                  ? cand.grade - currentHolder.grade
                  : null;
              return (
                <div
                  key={cand.id}
                  data-testid={`picker-candidate-${cand.id}`}
                  className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors hover:bg-[#182534]"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <PlayerPortrait
                      id={cand.id}
                      name={cand.name}
                      ethnicity={cand.ethnicity ?? 'white'}
                      age={cand.age}
                      portraitSeed={cand.portraitSeed ?? 1}
                      isCoach
                      staffRole={cand.role}
                      size="md"
                      eager
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="text-sm font-bold leading-tight truncate"
                          style={{color: THEME.inkPrimary}}>
                          {cand.name}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-extrabold tabular-nums"
                          style={{
                            backgroundColor: cTier.bg,
                            color: cTier.text,
                            borderColor: cTier.border,
                          }}>
                          {getStaffLetterGrade(cand.grade)} · {cand.grade}/100
                        </span>
                        <StaffLevelBadge level={candLevel} compact />
                        {diff !== null && (
                          <span
                            className="text-[10.5px] font-mono font-bold tabular-nums"
                            style={{
                              color:
                                diff > 0
                                  ? THEME.emerald
                                  : diff < 0
                                    ? THEME.crimson
                                    : THEME.inkMuted,
                            }}>
                            ({diff > 0 ? `+${diff}` : diff} vs cur.)
                          </span>
                        )}
                      </div>
                      <div
                        className="text-[11px] font-mono tabular-nums"
                        style={{color: THEME.inkSecondary}}>
                        Age {cand.age} · Hire:{' '}
                        <strong
                          style={{
                            color: canAfford ? THEME.gold : THEME.crimson,
                          }}>
                          {costTP} TP
                        </strong>{' '}
                        · You have <strong>{tpBalance} TP</strong>
                      </div>
                      <div
                        className="text-[11px] leading-snug"
                        style={{color: THEME.inkSecondary}}>
                        {getCandidateKeyModifierSummary(cand)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford}
                    data-testid={`picker-hire-${cand.id}`}
                    onClick={() => {
                      onHireCandidate(cand.role, cand.id);
                    }}
                    className="px-3.5 py-2 min-h-[42px] rounded-xl font-extrabold text-xs whitespace-nowrap transition-opacity disabled:opacity-45 shrink-0"
                    style={{
                      backgroundColor: canAfford
                        ? THEME.emerald
                        : THEME.cardBg,
                      color: canAfford ? '#0A1118' : THEME.crimson,
                      border: canAfford
                        ? 'none'
                        : `1px solid ${THEME.crimsonBorder}`,
                    }}>
                    {canAfford
                      ? `Hire: ${costTP} TP`
                      : `Need ${tpDeficit} more TP`}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Non-Scrolling Footer */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-t flex items-center justify-end gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] rounded-xl border text-xs sm:text-sm font-bold hover:bg-[#1C2C3D]"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 1. FULL-SCREEN COACH PROFILE, STATS & TP TRAINING ACTIONS VIEW
// ============================================================================

export function StaffAlmanacModal({
  season,
  staffRef,
  onUpgradeStaff,
  onHireStaff,
  onRefreshStaffMarket,
  lastUpgradeFeedback,
  onClose,
}: {
  season: SeasonState;
  staffRef: {
    member: StaffMember;
    teamId?: string;
    isMarketCandidate?: boolean;
  };
  onUpgradeStaff: (role: StaffRole) => void;
  onHireStaff: (role: StaffRole, candidateId: string) => void;
  onRefreshStaffMarket?: (role: StaffRole) => void;
  lastUpgradeFeedback?: StaffUpgradeFeedback | null;
  onClose: () => void;
}) {
  const [isReplacePickerOpen, setIsReplacePickerOpen] = useState(false);

  // Resolve live member from season so TP Upgrade updates this full-screen view LIVE
  const resolvedTeam: Team | null = staffRef.teamId
    ? (season.teams[staffRef.teamId] ?? null)
    : null;
  const currentRoleHolder: StaffMember | undefined =
    resolvedTeam?.staff && !staffRef.isMarketCandidate
      ? getStaffByRole(resolvedTeam.staff, staffRef.member.role)
      : undefined;

  const liveMember: StaffMember = useMemo(() => {
    if (currentRoleHolder && currentRoleHolder.id === staffRef.member.id) {
      return currentRoleHolder;
    }
    if (staffRef.isMarketCandidate) {
      const mkt = season.staffMarket.find((c) => c.id === staffRef.member.id);
      if (mkt) return mkt;
    }
    return staffRef.member;
  }, [season.staffMarket, currentRoleHolder, staffRef]);

  // If this user coach was replaced, close cleanly back to the list
  useEffect(() => {
    if (
      resolvedTeam &&
      resolvedTeam.id === season.userTeamId &&
      !staffRef.isMarketCandidate &&
      currentRoleHolder &&
      currentRoleHolder.id !== staffRef.member.id
    ) {
      onClose();
    }
  }, [resolvedTeam, season.userTeamId, staffRef, currentRoleHolder, onClose]);

  const userTeam = season.teams[season.userTeamId];
  const isUserStaff = Boolean(
    resolvedTeam &&
      resolvedTeam.id === season.userTeamId &&
      !staffRef.isMarketCandidate,
  );
  const meta = STAFF_ROLE_META[liveMember.role];
  const roleUpper = staffRoleUpperTitle(liveMember.role);
  const tier = staffGradeTier(liveMember.grade);
  const letterGrade = getStaffLetterGrade(liveMember.grade);
  const resolvedPal = resolvedTeam ? resolveTeamPalette(resolvedTeam) : null;
  const primaryColor = resolvedPal?.primaryColor ?? '#4F5760';
  const secondaryColor = resolvedPal?.secondaryColor ?? '#C8922A';
  const accentColor = resolvedPal?.accentColor ?? '#38BDF8';

  const trainingSpec = useMemo(
    () => getStaffTrainingSpec(liveMember),
    [liveMember],
  );
  const modifierTiles = useMemo(
    () => buildSingleStaffModifierTiles(liveMember),
    [liveMember],
  );

  const tpBalance = getDailyTasksView(season).balance;
  const currentLevel = getStaffLevel(liveMember);
  const upgradeDeficit = Math.max(0, trainingSpec.costTP - tpBalance);
  const canAffordUpgrade =
    isUserStaff && trainingSpec.canUpgrade && tpBalance >= trainingSpec.costTP;
  const matchingUpgradeFeedback =
    isUserStaff &&
    lastUpgradeFeedback &&
    (lastUpgradeFeedback.memberId
      ? lastUpgradeFeedback.memberId === liveMember.id
      : lastUpgradeFeedback.role === liveMember.role)
      ? lastUpgradeFeedback
      : null;

  const currentUserRoleHolder = userTeam?.staff
    ? getStaffByRole(userTeam.staff, liveMember.role)
    : undefined;
  const candidateHireCost = hireCostTP(liveMember.grade, currentLevel);
  const candidateHireDeficit = Math.max(0, candidateHireCost - tpBalance);
  const canAffordHire =
    Boolean(staffRef.isMarketCandidate) && tpBalance >= candidateHireCost;
  const candidateGradeDiff =
    staffRef.isMarketCandidate &&
    currentUserRoleHolder &&
    !currentUserRoleHolder.vacant
      ? liveMember.grade - currentUserRoleHolder.grade
      : null;

  const staffSentiment = getSafeStaffFanSentiment(liveMember);
  const sentTier = getStaffFanSentimentTier(staffSentiment);
  const sentIconColor =
    sentTier.id === 'BELOVED_GENIUS' ? sentTier.accentColor : sentTier.color;
  const jobSecurityLabel = getJobSecurityStatusLabel(sentTier.id);
  const fanPulseQuote =
    liveMember.fanPulse ||
    buildStaffFanPulse(
      liveMember,
      staffRef.isMarketCandidate ? null : resolvedTeam,
      season,
    );

  // Clean deterministic pro coaching experience estimate from age & role baseline
  const estExperienceYears = Math.max(
    2,
    liveMember.age - Math.max(26, meta.minAge - 6),
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Coach Profile: ${liveMember.name}`}
      data-playground-modal="true"
      data-testid="coach-detail-fullscreen"
      className="fixed inset-0 z-[70] w-screen h-[100dvh] flex flex-col overflow-hidden"
      style={{
        backgroundColor: THEME.paperBg,
        color: THEME.inkPrimary,
      }}>
      {/* Clean Top Bar with Top-Left ← Back Button */}
      <header
        className="w-full max-w-full overflow-x-hidden px-3 sm:px-5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: THEME.headerBg,
          borderColor: THEME.borderHairline,
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.625rem)',
        }}>
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-testid="coach-detail-back-btn"
            onClick={() => {
              gameAudio.playCrispClick();
              onClose();
            }}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:bg-[#1C2C3D] transition-colors shrink-0"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            <ArrowLeft size={15} className="shrink-0" />
            <span>Back</span>
          </button>

          <div className="min-w-0 hidden min-[380px]:block">
            <div
              className="text-[10px] font-mono font-bold uppercase tracking-wider truncate leading-tight"
              style={{color: THEME.inkMuted}}>
              {staffRef.isMarketCandidate
                ? `${roleUpper} CANDIDATE`
                : `${roleUpper} PROFILE`}
            </div>
            <div className="text-xs sm:text-sm font-bold truncate leading-tight">
              {liveMember.name}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(isUserStaff || staffRef.isMarketCandidate) && (
            <span
              data-testid="coach-detail-tp-chip"
              className="px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold tabular-nums whitespace-nowrap"
              style={{
                backgroundColor: THEME.goldSoft,
                borderColor: THEME.goldBorder,
                color: THEME.gold,
              }}>
              TP {tpBalance}
            </span>
          )}
        </div>
      </header>

      {/* Scrollable Full-Screen Coach Profile Body */}
      <div
        className="flex-1 min-h-0 overflow-y-auto touch-auto"
        style={{
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)',
        }}>
        <div className="w-full max-w-3xl mx-auto px-3 sm:px-5 py-4 space-y-4">
          {/* 1. COACH HERO HEADER */}
          <section
            data-testid="coach-detail-hero"
            className="rounded-2xl border p-4 sm:p-5 shadow-lg space-y-4"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderStrong,
              boxShadow: `inset 0 3px 0 ${primaryColor}`,
            }}>
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
              <PlayerPortrait
                id={liveMember.id}
                name={liveMember.name}
                ethnicity={liveMember.ethnicity ?? 'white'}
                age={liveMember.age}
                portraitSeed={liveMember.portraitSeed ?? 1}
                primaryColor={
                  staffRef.isMarketCandidate ? undefined : primaryColor
                }
                secondaryColor={
                  staffRef.isMarketCandidate ? undefined : secondaryColor
                }
                accentColor={
                  staffRef.isMarketCandidate ? undefined : accentColor
                }
                teamMonogram={
                  staffRef.isMarketCandidate ? undefined : resolvedPal?.monogram
                }
                isCoach
                staffRole={liveMember.role}
                size="xl"
                eager
              />

              <div className="flex-1 w-full min-w-0 space-y-3 text-center sm:text-left">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: accentColor,
                      }}>
                      {roleIcon(liveMember.role, 11)}
                      <span>{roleUpper}</span>
                    </span>
                    <span
                      data-testid="coach-detail-grade-badge"
                      className="px-2.5 py-0.5 rounded-md border text-xs font-mono font-extrabold tabular-nums"
                      style={{
                        backgroundColor: tier.bg,
                        color: tier.text,
                        borderColor: tier.border,
                      }}>
                      {letterGrade} · {liveMember.grade}/100 · {tier.label}
                    </span>
                    <StaffLevelBadge
                      level={currentLevel}
                      testId="coach-detail-level-badge"
                    />
                    {staffRef.isMarketCandidate &&
                      candidateGradeDiff !== null && (
                        <span
                          className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold tabular-nums"
                          style={
                            candidateGradeDiff > 0
                              ? {
                                  backgroundColor: THEME.emeraldSoft,
                                  borderColor: THEME.emeraldBorder,
                                  color: THEME.emerald,
                                }
                              : candidateGradeDiff < 0
                                ? {
                                    backgroundColor: THEME.crimsonSoft,
                                    borderColor: THEME.crimsonBorder,
                                    color: THEME.crimson,
                                  }
                                : {
                                    backgroundColor: THEME.surfaceRecessed,
                                    borderColor: THEME.borderHairline,
                                    color: THEME.inkSecondary,
                                  }
                          }>
                          {candidateGradeDiff > 0
                            ? `+${candidateGradeDiff}`
                            : candidateGradeDiff}{' '}
                          vs Current
                        </span>
                      )}
                    {staffRef.isMarketCandidate &&
                      (!currentUserRoleHolder ||
                        currentUserRoleHolder.vacant) && (
                        <span
                          className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold"
                          style={{
                            backgroundColor: THEME.goldSoft,
                            borderColor: THEME.goldBorder,
                            color: THEME.gold,
                          }}>
                          Fills Vacant Role
                        </span>
                      )}
                  </div>

                  <h1
                    className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight leading-tight"
                    style={{fontFamily: THEME.fontDisplay}}>
                    {liveMember.name}
                  </h1>

                  <p
                    className="text-xs sm:text-sm font-mono tabular-nums"
                    style={{color: THEME.inkSecondary}}>
                    {resolvedTeam
                      ? `${resolvedTeam.city} ${resolvedTeam.mascot} (${resolvedTeam.code})`
                      : 'PLB Staff Market Candidate'}{' '}
                    · AGE {liveMember.age} · {estExperienceYears} yrs Pro Exp.
                  </p>
                </div>

                {/* Overall Grade Progress Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span style={{color: THEME.inkMuted}}>
                      Overall Coaching Rating
                    </span>
                    <span className="font-bold" style={{color: tier.text}}>
                      {letterGrade} ({liveMember.grade} / 100)
                    </span>
                  </div>
                  <div
                    className="w-full h-2.5 rounded-full overflow-hidden"
                    style={{backgroundColor: '#1E2E3F'}}>
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${clampNum(liveMember.grade, 0, 100)}%`,
                        backgroundColor: tier.bar,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 2. FULL BIO & BACKGROUND */}
          <section
            data-testid="coach-detail-bio"
            className="rounded-2xl border overflow-hidden shadow-md"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="px-3.5 sm:px-4 py-2 border-b flex items-center justify-between gap-2"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
              }}>
              <span className="text-xs font-bold uppercase tracking-wider">
                Coaching Bio &amp; Background
              </span>
              <span
                className="text-[10px] font-mono"
                style={{color: THEME.inkMuted}}>
                {resolvedTeam ? `Training Level ${currentLevel}/5` : 'Free-Agent Dossier'}
              </span>
            </div>
            <div className="p-3.5 sm:p-4 space-y-2 text-xs sm:text-sm leading-relaxed">
              <p
                className="italic font-medium"
                style={{color: THEME.inkPrimary}}>
                &ldquo;{liveMember.specialty ?? meta.description}&rdquo;
              </p>
              <p className="text-xs" style={{color: THEME.inkSecondary}}>
                <strong style={{color: THEME.inkPrimary}}>Role Scope:</strong>{' '}
                {meta.description}
              </p>
              {staffRef.isMarketCandidate && (
                <p className="text-xs" style={{color: THEME.inkSecondary}}>
                  <strong style={{color: THEME.inkPrimary}}>
                    Background:
                  </strong>{' '}
                  Free-agent PLB {meta.title.toLowerCase()} entering age{' '}
                  {liveMember.age} with ~{estExperienceYears} seasons of
                  professional clubhouse and player-development experience,
                  currently graded {letterGrade} ({liveMember.grade}/100) at
                  Level {currentLevel}/5.
                </p>
              )}
            </div>
          </section>

          {/* 3. FAN PULSE & JOB SECURITY STATUS (Active Club Staff Only) */}
          {!staffRef.isMarketCandidate && (
            <section
              data-testid="coach-detail-fan-pulse"
              className="rounded-2xl border overflow-hidden shadow-md"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
              }}>
              <div
                className="px-3.5 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: THEME.borderHairline,
                }}>
                <span className="text-xs font-bold uppercase tracking-wider">
                  Fan Pulse &amp; Job Security
                </span>
                <span
                  data-testid="coach-detail-job-security-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider tabular-nums"
                  style={{
                    backgroundColor: sentTier.bg,
                    borderColor: sentTier.border,
                    color: sentTier.color,
                  }}>
                  <StaffFanSentimentSvgIcon
                    tier={sentTier.id}
                    size={11}
                    color={sentIconColor}
                  />
                  <span>
                    {staffSentiment}% · {jobSecurityLabel}
                  </span>
                </span>
              </div>
              <div className="p-3.5 sm:p-4 space-y-3">
                {/* Primary FAN PULSE Meter Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span
                      className="font-bold uppercase tracking-wider"
                      style={{color: THEME.inkMuted}}>
                      FAN PULSE APPROVAL
                    </span>
                    <span
                      className="font-extrabold"
                      style={{color: sentTier.color}}>
                      {staffSentiment}% · {sentTier.label}
                    </span>
                  </div>
                  <div
                    className="w-full h-2.5 rounded-full overflow-hidden"
                    style={{backgroundColor: '#0E1722'}}>
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${staffSentiment}%`,
                        backgroundColor: sentTier.barColor,
                      }}
                    />
                  </div>
                  <p
                    className="text-xs leading-snug"
                    style={{color: THEME.inkSecondary}}>
                    {fanPulseQuote}
                  </p>
                </div>

                <StaffSentimentAndMoralePanel
                  member={liveMember}
                  team={resolvedTeam}
                  season={season}
                />
              </div>
            </section>
          )}

          {/* 4. COMPLETE COACHING MODIFIERS / STATS */}
          <section
            data-testid="coach-detail-modifiers"
            className="rounded-2xl border overflow-hidden shadow-md"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="px-3.5 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
              }}>
              <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Star size={13} color={THEME.gold} />
                <span>
                  {staffRef.isMarketCandidate
                    ? `Coaching & Scouting Modifiers (${roleUpper})`
                    : `Coaching Modifiers & Live Perks (${roleUpper})`}
                </span>
              </span>
              <span
                className="text-[10px] font-mono"
                style={{color: THEME.inkMuted}}>
                {staffRef.isMarketCandidate
                  ? 'Active immediately upon hire'
                  : 'Updates live on TP upgrade'}
              </span>
            </div>
            <div className="p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {modifierTiles.map((tile) => (
                <div
                  key={tile.label}
                  className="rounded-xl border p-3 space-y-1"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div
                    className="text-[10px] font-mono uppercase font-bold"
                    style={{color: THEME.inkMuted}}>
                    {tile.label}
                  </div>
                  <div
                    className="text-base font-mono font-bold tabular-nums"
                    style={{
                      color:
                        tile.tone === 'emerald'
                          ? THEME.emerald
                          : tile.tone === 'crimson'
                            ? THEME.crimson
                            : tile.tone === 'gold'
                              ? THEME.gold
                              : THEME.inkPrimary,
                    }}>
                    {tile.value}
                  </div>
                  <div
                    className="text-[11px] leading-snug"
                    style={{color: THEME.inkSecondary}}>
                    {tile.sub}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 5. TRAINING LEVEL (1–5) & TP COST */}
          <section
            data-testid="coach-detail-training"
            className="rounded-2xl border overflow-hidden shadow-md"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="px-3.5 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
              }}>
              <span className="text-xs font-bold uppercase tracking-wider">
                {staffRef.isMarketCandidate
                  ? 'Training Points Hire Cost'
                  : 'Training Level & Upgrades (TP)'}
              </span>
              <StaffLevelBadge level={currentLevel} compact />
            </div>

            <div className="p-3.5 sm:p-4 space-y-3">
              {/* 5-Level Visual Bar */}
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((step) => (
                  <div
                    key={step}
                    className="h-2 rounded-full transition-colors"
                    style={{
                      backgroundColor:
                        step <= currentLevel
                          ? currentLevel >= 5
                            ? THEME.emerald
                            : THEME.gold
                          : '#1E2E3F',
                    }}
                  />
                ))}
              </div>

              {staffRef.isMarketCandidate ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
                  <div
                    className="rounded-xl border p-2.5"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div
                      className="text-[10px] uppercase"
                      style={{color: THEME.inkMuted}}>
                      Hire Cost
                    </div>
                    <div
                      className="text-sm font-bold mt-0.5"
                      style={{
                        color: canAffordHire ? THEME.gold : THEME.crimson,
                      }}>
                      {candidateHireCost} TP
                    </div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{color: THEME.inkMuted}}>
                      One-time TP fee
                    </div>
                  </div>

                  <div
                    className="rounded-xl border p-2.5"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div
                      className="text-[10px] uppercase"
                      style={{color: THEME.inkMuted}}>
                      Starting Level
                    </div>
                    <div className="text-sm font-bold mt-0.5">
                      Lv {currentLevel} / 5
                    </div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{color: THEME.inkMuted}}>
                      Kept across seasons
                    </div>
                  </div>

                  <div
                    className="col-span-2 sm:col-span-1 rounded-xl border p-2.5"
                    style={{
                      backgroundColor: canAffordHire
                        ? THEME.surfaceRecessed
                        : THEME.crimsonSoft,
                      borderColor: canAffordHire
                        ? THEME.borderHairline
                        : THEME.crimsonBorder,
                    }}>
                    <div
                      className="text-[10px] uppercase"
                      style={{color: THEME.inkMuted}}>
                      Your TP Balance
                    </div>
                    <div
                      className="text-sm font-bold mt-0.5"
                      style={{
                        color: canAffordHire ? THEME.emerald : THEME.crimson,
                      }}>
                      {tpBalance} TP
                    </div>
                    <div
                      className="text-[10px] mt-0.5 truncate"
                      style={{color: THEME.inkMuted}}>
                      {currentUserRoleHolder && !currentUserRoleHolder.vacant
                        ? `Replaces ${currentUserRoleHolder.name}`
                        : 'Fills vacant role'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
                  <div
                    className="rounded-xl border p-2.5"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div
                      className="text-[10px] uppercase"
                      style={{color: THEME.inkMuted}}>
                      Current Level
                    </div>
                    <div className="text-sm font-bold mt-0.5">
                      Lv {currentLevel} / 5
                    </div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{color: THEME.inkMuted}}>
                      Permanent role · Lv 1–5
                    </div>
                  </div>

                  <div
                    className="rounded-xl border p-2.5"
                    style={{
                      backgroundColor:
                        trainingSpec.canUpgrade
                          ? THEME.goldSoft
                          : THEME.emeraldSoft,
                      borderColor:
                        trainingSpec.canUpgrade
                          ? THEME.goldBorder
                          : THEME.emeraldBorder,
                    }}>
                    <div
                      className="text-[10px] uppercase"
                      style={{
                        color: trainingSpec.canUpgrade
                          ? THEME.gold
                          : THEME.emerald,
                      }}>
                      {trainingSpec.canUpgrade ? 'Next Upgrade Cost' : 'Status'}
                    </div>
                    <div className="text-sm font-bold mt-0.5">
                      {trainingSpec.canUpgrade
                        ? `${trainingSpec.costTP} TP`
                        : 'MAXED (5/5)'}
                    </div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{
                        color: trainingSpec.canUpgrade
                          ? THEME.gold
                          : THEME.emerald,
                      }}>
                      {trainingSpec.canUpgrade
                        ? `Lv ${trainingSpec.level} → ${trainingSpec.nextLevel}`
                        : trainingSpec.reason ?? 'Max level reached'}
                    </div>
                  </div>

                  <div
                    className="col-span-2 sm:col-span-1 rounded-xl border p-2.5"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div
                      className="text-[10px] uppercase"
                      style={{color: THEME.inkMuted}}>
                      Grade Boost Range
                    </div>
                    <div
                      className="text-sm font-bold mt-0.5"
                      style={{color: THEME.emerald}}>
                      {trainingSpec.canUpgrade
                        ? `+${trainingSpec.gainMin}–${trainingSpec.gainMax} Grd`
                        : 'Max Level'}
                    </div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{color: THEME.inkMuted}}>
                      Earn TP via Daily Tasks
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 6. INTERACTIVE FRONT OFFICE ACTION BUTTONS */}
          {((isUserStaff && !liveMember.vacant) ||
            staffRef.isMarketCandidate) && (
            <section
              data-testid="coach-detail-actions"
              className="rounded-2xl border overflow-hidden shadow-md"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderStrong,
              }}>
              <div
                className="px-3.5 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: THEME.borderHairline,
                }}>
                <span className="text-xs font-bold uppercase tracking-wider">
                  Front Office Actions
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{color: THEME.gold}}>
                  Available: {tpBalance} TP
                </span>
              </div>

              <div className="p-3.5 sm:p-4 space-y-2.5">
                {matchingUpgradeFeedback && (
                  <div
                    data-testid="staff-upgrade-result-feedback"
                    className="rounded-xl border px-3 py-2 text-xs font-mono font-bold tabular-nums text-center"
                    style={{
                      backgroundColor: THEME.emeraldSoft,
                      borderColor: THEME.emeraldBorder,
                      color: THEME.emerald,
                    }}>
                    {matchingUpgradeFeedback.text}
                  </div>
                )}

                {isUserStaff && !liveMember.vacant && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {/* Upgrade / Train Staff with TP */}
                    <button
                      type="button"
                      disabled={!canAffordUpgrade}
                      onClick={() => onUpgradeStaff(liveMember.role)}
                      data-testid="modal-upgrade-staff-button"
                      title={
                        !trainingSpec.canUpgrade
                          ? trainingSpec.reason ?? 'MAX LEVEL'
                          : !canAffordUpgrade
                            ? `Need ${upgradeDeficit} more TP (have ${tpBalance} TP)`
                            : `Upgrade to Lv ${trainingSpec.nextLevel} · ${trainingSpec.costTP} TP · +${trainingSpec.gainMin} to +${trainingSpec.gainMax} grade`
                      }
                      className="px-3.5 py-2.5 min-h-[52px] rounded-xl font-extrabold text-xs sm:text-sm flex flex-col items-center justify-center gap-0.5 transition-opacity disabled:opacity-55 disabled:cursor-not-allowed"
                      style={{
                        backgroundColor: canAffordUpgrade
                          ? THEME.emerald
                          : !trainingSpec.canUpgrade
                            ? THEME.emeraldSoft
                            : THEME.surfaceRecessed,
                        color: canAffordUpgrade
                          ? '#0A1118'
                          : !trainingSpec.canUpgrade
                            ? THEME.emerald
                            : THEME.crimson,
                        border: canAffordUpgrade
                          ? 'none'
                          : !trainingSpec.canUpgrade
                            ? `1px solid ${THEME.emeraldBorder}`
                            : `1px solid ${THEME.crimsonBorder}`,
                      }}>
                      <span className="inline-flex items-center gap-1.5 text-center leading-tight">
                        <Zap size={14} className="shrink-0" />
                        <span>
                          {trainingSpec.canUpgrade
                            ? `Upgrade to Lv ${trainingSpec.nextLevel} · ${trainingSpec.costTP} TP · +${trainingSpec.gainMin} to +${trainingSpec.gainMax} grade`
                            : currentLevel >= 5
                              ? 'MAX LEVEL'
                              : 'VACANT'}
                        </span>
                      </span>
                      {trainingSpec.canUpgrade && !canAffordUpgrade && (
                        <span
                          className="text-[10.5px] font-mono tabular-nums"
                          style={{color: THEME.crimson}}>
                          Need {upgradeDeficit} more TP (have {tpBalance} TP)
                        </span>
                      )}
                    </button>

                    {/* Replace / Hire Candidate */}
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setIsReplacePickerOpen(true);
                      }}
                      data-testid="modal-replace-staff-button"
                      className="px-3.5 py-2.5 min-h-[52px] rounded-xl border font-extrabold text-xs sm:text-sm flex flex-col items-center justify-center gap-0.5 hover:bg-[#1C2C3D] transition-colors"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkPrimary,
                      }}>
                      <span>Replace / Hire Candidate</span>
                      <span
                        className="text-[10.5px] font-mono"
                        style={{color: THEME.inkSecondary}}>
                        Browse {roleUpper} Market (TP)
                      </span>
                    </button>
                  </div>
                )}

                {/* Direct Hire button when inspecting a Staff Market candidate */}
                {staffRef.isMarketCandidate && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums px-1">
                      <span style={{color: canAffordHire ? THEME.gold : THEME.crimson}}>
                        Hire: <strong>{candidateHireCost} TP</strong>
                      </span>
                      <span style={{color: THEME.inkSecondary}}>
                        You have <strong>{tpBalance} TP</strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!canAffordHire}
                      onClick={() => {
                        if (!canAffordHire) return;
                        onHireStaff(liveMember.role, liveMember.id);
                        onClose();
                      }}
                      data-testid="modal-hire-candidate-button"
                      className="w-full px-4 py-3 min-h-[50px] rounded-xl font-mono font-extrabold text-sm uppercase tracking-wider tabular-nums transition-all active:scale-[0.99] disabled:cursor-not-allowed"
                      style={
                        canAffordHire
                          ? {
                              backgroundColor: THEME.emerald,
                              color: '#0A1118',
                            }
                          : {
                              backgroundColor: THEME.crimsonSoft,
                              color: THEME.crimson,
                              border: `1px solid ${THEME.crimsonBorder}`,
                              opacity: 0.85,
                            }
                      }>
                      {canAffordHire
                        ? `Hire: ${candidateHireCost} TP`
                        : `Need ${candidateHireDeficit} more TP`}
                    </button>
                    <p
                      className="text-center text-[11px] font-mono tabular-nums"
                      style={{color: THEME.inkSecondary}}>
                      {currentUserRoleHolder && !currentUserRoleHolder.vacant
                        ? `Replaces ${currentUserRoleHolder.name} (returned to market at Lv ${getStaffLevel(currentUserRoleHolder)})`
                        : `Fills vacant ${roleUpper} position`}
                    </p>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Role Candidate Replacement Picker (Renders cleanly at z-[80] above this z-[70] full-screen screen) */}
      {isReplacePickerOpen && isUserStaff && (
        <StaffCandidatePickerModal
          season={season}
          role={liveMember.role}
          onHireCandidate={(role, candidateId) => {
            onHireStaff(role, candidateId);
            setIsReplacePickerOpen(false);
            onClose();
          }}
          onRefreshMarket={onRefreshStaffMarket}
          onClose={() => setIsReplacePickerOpen(false)}
        />
      )}
    </div>
  );
}
