import {
  Activity,
  ArrowLeft,
  Clock,
  Heart,
  Play,
  Shield,
  Sparkles,
  Star,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {getRoundDisplayName} from '../baseballEngine';
import type {
  MarketDemandLevel,
  NegotiationMood,
  SeasonState,
  StaffMember,
  StaffRole,
  Team,
} from '../baseballTypes';
import {resolveTeamPalette, THEME} from '../constants';
import {
  clampNum,
  formatCreditsM,
  formatSalaryM,
  round1,
} from '../franchiseEngine';
import {
  computeScoutingSpread,
  computeStaffContractDemand,
  computeStaffModifiers,
  evaluateStaffContractOffer,
  getExpiredUserStaff,
  getHeadScoutSpeedProfile,
  getStaffBuyoutCostM,
  getStaffByRole,
  getStaffLetterGrade,
  getStaffUpgradeSpec,
  getTeamStaffPayroll,
  getVacantUserStaff,
  previewStaffOfferLikelihood,
  STAFF_ROLE_META,
} from '../staffEngine';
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
import {staffGradeTier} from './StaffPanel';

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

function demandBadgeStyle(level: MarketDemandLevel): React.CSSProperties {
  if (level === 'High') {
    return {
      backgroundColor: THEME.crimsonSoft,
      color: THEME.crimson,
      borderColor: THEME.crimsonBorder,
    };
  }
  if (level === 'Moderate') {
    return {
      backgroundColor: THEME.goldSoft,
      color: THEME.gold,
      borderColor: THEME.goldBorder,
    };
  }
  return {
    backgroundColor: THEME.emeraldSoft,
    color: THEME.emerald,
    borderColor: THEME.emeraldBorder,
  };
}

function moodBadgeStyle(mood: NegotiationMood): React.CSSProperties {
  switch (mood) {
    case 'Accepted':
    case 'Eager':
      return {
        backgroundColor: THEME.emeraldSoft,
        color: THEME.emerald,
        borderColor: THEME.emeraldBorder,
      };
    case 'Considering':
      return {
        backgroundColor: THEME.goldSoft,
        color: THEME.gold,
        borderColor: THEME.goldBorder,
      };
    case 'Reluctant':
    case 'Walked Away':
    default:
      return {
        backgroundColor: THEME.crimsonSoft,
        color: THEME.crimson,
        borderColor: THEME.crimsonBorder,
      };
  }
}

function meterColor(val: number): string {
  if (val >= 70) return THEME.emerald;
  if (val >= 45) return THEME.gold;
  return THEME.crimson;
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
// 0. ROLE CANDIDATE HIRING / REPLACEMENT PICKER MODAL (STACKS ABOVE FULL-SCREEN VIEW)
// ============================================================================

export function StaffCandidatePickerModal({
  season,
  role,
  onHireCandidate,
  onClose,
}: {
  season: SeasonState;
  role: StaffRole;
  onHireCandidate: (candidateId: string) => void;
  onClose: () => void;
}) {
  const [sortBy, setSortBy] = useState<'GRADE' | 'SALARY'>('GRADE');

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
  const buyoutM = currentHolder ? getStaffBuyoutCostM(currentHolder) : 0;
  const userCash = userTeam?.finances.cashReserve ?? 0;
  const canAffordBuyout = userCash >= buyoutM;
  const roleLabel = staffRoleUpperTitle(role);

  const candidates = useMemo(() => {
    const list = (season.staffMarket ?? []).filter((c) => c.role === role);
    return [...list].sort((a, b) => {
      if (sortBy === 'SALARY') {
        return a.salary - b.salary || b.grade - a.grade;
      }
      return b.grade - a.grade || a.salary - b.salary;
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

        {/* Budget, Buyout & Sort Sub-Bar */}
        <div
          className="px-3.5 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
            <span>
              <span style={{color: THEME.inkMuted}}>Cash: </span>
              <strong
                style={{
                  color: canAffordBuyout ? THEME.emerald : THEME.crimson,
                }}>
                {formatCreditsM(userCash)}
              </strong>
            </span>
            <span>
              <span style={{color: THEME.inkMuted}}>Buyout: </span>
              <strong
                style={{
                  color:
                    buyoutM === 0
                      ? THEME.emerald
                      : canAffordBuyout
                        ? THEME.inkPrimary
                        : THEME.crimson,
                }}>
                {formatCreditsM(buyoutM)}
              </strong>
            </span>
            {!isVacant && currentHolder && (
              <span style={{color: THEME.inkSecondary}}>
                Current: {getStaffLetterGrade(currentHolder.grade)} ·{' '}
                {currentHolder.grade}/100
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {(
              [
                {id: 'GRADE', label: 'Top Grade'},
                {id: 'SALARY', label: 'Lowest CR'},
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

        {/* Scrollable Candidate List */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3 sm:p-4 space-y-2">
          {!canAffordBuyout && (
            <div
              className="rounded-xl border px-3 py-2 text-xs font-mono"
              style={{
                backgroundColor: THEME.crimsonSoft,
                borderColor: THEME.crimsonBorder,
                color: THEME.crimson,
              }}>
              Insufficient Operating Cash Reserve for{' '}
              {formatCreditsM(buyoutM)} contract buyout (have{' '}
              {formatCreditsM(userCash)}).
            </div>
          )}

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
                        Age {cand.age} ·{' '}
                        <strong style={{color: THEME.inkPrimary}}>
                          {formatSalaryM(cand.salary)}/yr
                        </strong>{' '}
                        · {cand.yearsRemaining}y term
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
                    disabled={!canAffordBuyout}
                    data-testid={`picker-hire-${cand.id}`}
                    onClick={() => {
                      onHireCandidate(cand.id);
                    }}
                    className="px-3.5 py-2 min-h-[42px] rounded-xl font-extrabold text-xs whitespace-nowrap transition-opacity disabled:opacity-45 shrink-0"
                    style={{
                      backgroundColor: canAffordBuyout
                        ? THEME.emerald
                        : THEME.cardBg,
                      color: canAffordBuyout ? '#0A1118' : THEME.inkMuted,
                    }}>
                    {isVacant
                      ? 'Hire Candidate'
                      : buyoutM > 0
                        ? `Hire · ${formatCreditsM(buyoutM)} BO`
                        : 'Hire & Replace'}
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
// 1. FULL-SCREEN COACH PROFILE, STATS & ACTIONS VIEW (fixed inset-0 z-[70])
// ============================================================================

export function StaffAlmanacModal({
  season,
  staffRef,
  onUpgradeStaff,
  onNegotiateStaff,
  onHireStaff,
  onLetWalk,
  onClose,
}: {
  season: SeasonState;
  staffRef: {
    member: StaffMember;
    teamId?: string;
    isMarketCandidate?: boolean;
  };
  onUpgradeStaff: (role: StaffRole) => void;
  onNegotiateStaff: (role: StaffRole) => void;
  onHireStaff: (candidateId: string) => void;
  onLetWalk?: (role: StaffRole) => void;
  onClose: () => void;
}) {
  const [isReplacePickerOpen, setIsReplacePickerOpen] = useState(false);

  // Resolve live member from season so Upgrade & Contract Extension update this full-screen view LIVE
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

  // If this user coach was replaced or let walk (e.g., via NegotiationModal), close cleanly back to the list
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

  const upgradeSpec = useMemo(
    () => getStaffUpgradeSpec(liveMember),
    [liveMember],
  );
  const demand = useMemo(
    () =>
      computeStaffContractDemand(
        liveMember,
        resolvedTeam ?? userTeam,
        season.pulse,
      ),
    [liveMember, resolvedTeam, userTeam, season.pulse],
  );
  const modifierTiles = useMemo(
    () => buildSingleStaffModifierTiles(liveMember),
    [liveMember],
  );

  const userCash = userTeam?.finances.cashReserve ?? 0;
  const canAffordUpgrade =
    isUserStaff && upgradeSpec.canUpgrade && userCash >= upgradeSpec.costM;
  const isExpired = Boolean(liveMember.contractExpired) && !liveMember.vacant;
  const isFinalYear =
    !liveMember.vacant && !isExpired && liveMember.yearsRemaining <= 1;
  const isExpiring = isExpired || isFinalYear;

  const currentUserRoleHolder = userTeam?.staff
    ? getStaffByRole(userTeam.staff, liveMember.role)
    : undefined;
  const replaceBuyoutM = isUserStaff ? getStaffBuyoutCostM(liveMember) : 0;
  const marketBuyoutM =
    staffRef.isMarketCandidate && currentUserRoleHolder
      ? getStaffBuyoutCostM(currentUserRoleHolder)
      : 0;
  const canAffordHire =
    Boolean(staffRef.isMarketCandidate) && userCash >= marketBuyoutM;
  const currentUserStaffPayroll = userTeam ? getTeamStaffPayroll(userTeam) : 0;
  const displacedSalaryM =
    currentUserRoleHolder && !currentUserRoleHolder.vacant
      ? currentUserRoleHolder.salary
      : 0;
  const projectedCandidatePayroll = round1(
    Math.max(0, currentUserStaffPayroll - displacedSalaryM + liveMember.salary),
  );
  const candidateGradeDiff =
    staffRef.isMarketCandidate &&
    currentUserRoleHolder &&
    !currentUserRoleHolder.vacant
      ? liveMember.grade - currentUserRoleHolder.grade
      : null;
  const candidateCostLabel = formatCreditsM(liveMember.salary);
  const candidateTotalContractM = round1(
    liveMember.salary * Math.max(1, liveMember.yearsRemaining),
  );

  const investmentsCount = liveMember.investmentsCount ?? 0;
  const upgradePremiumM = demand.upgradePremiumM;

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
  const seasonsWithClub = Math.max(
    1,
    season.year - (liveMember.signedSeason || season.year) + 1,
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
              className="px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold tabular-nums whitespace-nowrap"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: userCash < 4 ? THEME.crimson : THEME.emerald,
              }}>
              Cash {formatCreditsM(userCash)}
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
                    {investmentsCount > 0 && (
                      <span
                        className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold"
                        style={{
                          backgroundColor: THEME.emeraldSoft,
                          borderColor: THEME.emeraldBorder,
                          color: THEME.emerald,
                        }}>
                        ★ {investmentsCount}× Trained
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
                {resolvedTeam
                  ? `Club Tenure: Year ${seasonsWithClub}`
                  : 'Free-Agent Dossier'}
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
                  currently graded {letterGrade} ({liveMember.grade}/100) across
                  the league.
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
                  <span className="font-extrabold" style={{color: sentTier.color}}>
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
                  : 'Updates live on upgrade'}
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

          {/* 5. CONTRACT DETAILS */}
          <section
            data-testid="coach-detail-contract"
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
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider">
                  {staffRef.isMarketCandidate
                    ? 'Contract Terms'
                    : 'Contract Details'}
                </span>
                {!staffRef.isMarketCandidate && isExpired && (
                  <span
                    className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold"
                    style={{
                      backgroundColor: THEME.crimsonSoft,
                      borderColor: THEME.crimsonBorder,
                      color: THEME.crimson,
                    }}>
                    EXPIRED
                  </span>
                )}
                {!staffRef.isMarketCandidate && isFinalYear && (
                  <span
                    className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-extrabold"
                    style={{
                      backgroundColor: THEME.goldSoft,
                      borderColor: THEME.goldBorder,
                      color: THEME.gold,
                    }}>
                    EXPIRING
                  </span>
                )}
              </div>
              <span
                className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold"
                style={demandBadgeStyle(demand.marketDemand)}>
                {demand.marketDemand} Market Demand
              </span>
            </div>

            {staffRef.isMarketCandidate ? (
              <>
                <div className="p-3.5 sm:p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
                  <div
                    className="rounded-xl border p-2.5"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div
                      className="text-[10px] uppercase"
                      style={{color: THEME.inkMuted}}>
                      Annual Salary
                    </div>
                    <div className="text-sm font-bold mt-0.5">
                      {formatSalaryM(liveMember.salary)}/yr
                    </div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{color: THEME.inkMuted}}>
                      Added to Staff Payroll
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
                      Contract Term
                    </div>
                    <div className="text-sm font-bold mt-0.5">
                      {liveMember.yearsRemaining}{' '}
                      {liveMember.yearsRemaining === 1 ? 'Year' : 'Years'}
                    </div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{color: THEME.inkMuted}}>
                      Total: {formatCreditsM(candidateTotalContractM)}
                    </div>
                  </div>

                  <div
                    className="rounded-xl border p-2.5"
                    style={{
                      backgroundColor:
                        marketBuyoutM === 0
                          ? THEME.emeraldSoft
                          : canAffordHire
                            ? THEME.surfaceRecessed
                            : THEME.crimsonSoft,
                      borderColor:
                        marketBuyoutM === 0
                          ? THEME.emeraldBorder
                          : canAffordHire
                            ? THEME.borderHairline
                            : THEME.crimsonBorder,
                    }}>
                    <div
                      className="text-[10px] uppercase"
                      style={{color: THEME.inkMuted}}>
                      Displaced Buyout
                    </div>
                    <div
                      className="text-sm font-bold mt-0.5"
                      style={{
                        color:
                          marketBuyoutM === 0
                            ? THEME.emerald
                            : canAffordHire
                              ? THEME.inkPrimary
                              : THEME.crimson,
                      }}>
                      {formatCreditsM(marketBuyoutM)}
                    </div>
                    <div
                      className="text-[10px] mt-0.5 truncate"
                      style={{color: THEME.inkMuted}}>
                      {currentUserRoleHolder && !currentUserRoleHolder.vacant
                        ? `Replaces ${currentUserRoleHolder.name}`
                        : 'Vacant role · 0 buyout'}
                    </div>
                  </div>

                  <div
                    className="rounded-xl border p-2.5"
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
                      Cash / Budget Check
                    </div>
                    <div
                      className="text-sm font-bold mt-0.5"
                      style={{
                        color: canAffordHire ? THEME.emerald : THEME.crimson,
                      }}>
                      {formatCreditsM(userCash)}
                    </div>
                    <div
                      className="text-[10px] mt-0.5 truncate"
                      style={{color: THEME.inkMuted}}>
                      Payroll → {formatCreditsM(projectedCandidatePayroll)}/yr
                    </div>
                  </div>
                </div>

                {!canAffordHire && (
                  <div
                    className="px-3.5 sm:px-4 py-2 border-t text-[11px] font-mono"
                    style={{
                      borderColor: THEME.crimsonBorder,
                      backgroundColor: THEME.crimsonSoft,
                      color: THEME.crimson,
                    }}>
                    Insufficient Operating Cash Reserve: Need{' '}
                    {formatCreditsM(marketBuyoutM)} to buy out{' '}
                    {currentUserRoleHolder?.name ?? 'current staff'} (Available:{' '}
                    {formatCreditsM(userCash)}).
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="p-3.5 sm:p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
                  <div
                    className="rounded-xl border p-2.5"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div
                      className="text-[10px] uppercase"
                      style={{color: THEME.inkMuted}}>
                      Annual Salary
                    </div>
                    <div className="text-sm font-bold mt-0.5">
                      {liveMember.vacant
                        ? '0.0M CR'
                        : `${formatSalaryM(liveMember.salary)}/yr`}
                    </div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{color: THEME.inkMuted}}>
                      Signed {liveMember.signedSeason}
                    </div>
                  </div>

                  <div
                    className="rounded-xl border p-2.5"
                    style={{
                      borderColor: isExpiring
                        ? isExpired
                          ? THEME.crimsonBorder
                          : THEME.goldBorder
                        : THEME.borderHairline,
                      backgroundColor: isExpiring
                        ? isExpired
                          ? THEME.crimsonSoft
                          : THEME.goldSoft
                        : THEME.surfaceRecessed,
                    }}>
                    <div
                      className="text-[10px] uppercase"
                      style={{color: THEME.inkMuted}}>
                      Years Remaining
                    </div>
                    <div
                      className="text-sm font-bold mt-0.5"
                      style={{
                        color: isExpired
                          ? THEME.crimson
                          : isFinalYear
                            ? THEME.gold
                            : THEME.inkPrimary,
                      }}>
                      {liveMember.vacant
                        ? 'Vacant'
                        : isExpired
                          ? 'Expired (0y)'
                          : `${liveMember.yearsRemaining} ${liveMember.yearsRemaining === 1 ? 'yr' : 'yrs'}`}
                    </div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{
                        color: isExpired
                          ? THEME.crimson
                          : isFinalYear
                            ? THEME.gold
                            : THEME.inkMuted,
                      }}>
                      {isExpired
                        ? 'Decision required'
                        : isFinalYear
                          ? 'Final season (Expiring)'
                          : 'Under contract'}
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
                      Training / Buyout
                    </div>
                    <div
                      className="text-sm font-bold mt-0.5"
                      style={{
                        color:
                          investmentsCount > 0 ? THEME.emerald : THEME.inkPrimary,
                      }}>
                      {investmentsCount}{' '}
                      {investmentsCount === 1 ? 'Upgrade' : 'Upgrades'}
                    </div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{color: THEME.inkMuted}}>
                      {isUserStaff
                        ? `Buyout: ${formatCreditsM(replaceBuyoutM)}`
                        : upgradePremiumM > 0
                          ? `+${upgradePremiumM.toFixed(2)}M CR ask`
                          : 'Base demand curve'}
                    </div>
                  </div>

                  <div
                    className="rounded-xl border p-2.5"
                    style={{
                      backgroundColor: THEME.goldSoft,
                      borderColor: THEME.goldBorder,
                    }}>
                    <div
                      className="text-[10px] uppercase"
                      style={{color: THEME.gold}}>
                      Proj. Next Ask
                    </div>
                    <div className="text-sm font-bold mt-0.5">
                      {formatSalaryM(demand.askedSalary)} / {demand.askedYears}y
                    </div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{color: THEME.gold}}>
                      {upgradePremiumM > 0
                        ? `Base ${demand.baseGradeSalary.toFixed(1)}M + ${upgradePremiumM.toFixed(2)}M`
                        : `Grade ${liveMember.grade} market`}
                    </div>
                  </div>
                </div>

                {upgradePremiumM > 0 && (
                  <div
                    className="px-3.5 sm:px-4 py-2 border-t text-[11px]"
                    style={{
                      borderColor: THEME.borderHairline,
                      backgroundColor: THEME.goldSoft,
                      color: THEME.gold,
                    }}>
                    <strong>Training Demand Note:</strong> {demand.upgradeNote}.
                  </div>
                )}
              </>
            )}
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
                  style={{
                    color: userCash < 4 ? THEME.crimson : THEME.emerald,
                  }}>
                  Operating Cash: {formatCreditsM(userCash)}
                </span>
              </div>

              <div className="p-3.5 sm:p-4 space-y-2.5">
                {isUserStaff && !liveMember.vacant && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {/* Upgrade / Train Staff */}
                    <button
                      type="button"
                      disabled={!canAffordUpgrade}
                      onClick={() => onUpgradeStaff(liveMember.role)}
                      data-testid="modal-upgrade-staff-button"
                      title={
                        liveMember.grade >= 100
                          ? 'Maximum Grade (100/100) reached'
                          : `Costs ${formatCreditsM(upgradeSpec.costM)} from Operating Cash · +${upgradeSpec.gradeGain} Grade · +${upgradeSpec.demandBumpM.toFixed(2)}M CR future salary ask`
                      }
                      className="px-3.5 py-2.5 min-h-[48px] rounded-xl font-extrabold text-xs sm:text-sm flex flex-col items-center justify-center gap-0.5 transition-opacity disabled:opacity-45"
                      style={{
                        backgroundColor: canAffordUpgrade
                          ? THEME.emerald
                          : THEME.surfaceRecessed,
                        color: canAffordUpgrade ? '#0A1118' : THEME.inkMuted,
                        border: canAffordUpgrade
                          ? 'none'
                          : `1px solid ${THEME.borderHairline}`,
                      }}>
                      <span className="inline-flex items-center gap-1.5">
                        <Zap size={14} />
                        <span>
                          {liveMember.grade >= 100
                            ? 'Max Grade (100)'
                            : `Upgrade (+${upgradeSpec.gradeGain} Grd)`}
                        </span>
                      </span>
                      {liveMember.grade < 100 && (
                        <span className="text-[10.5px] font-mono opacity-85">
                          {canAffordUpgrade
                            ? `Cost: ${formatCreditsM(upgradeSpec.costM)}`
                            : `Need ${formatCreditsM(upgradeSpec.costM)}`}
                        </span>
                      )}
                    </button>

                    {/* Extend Contract */}
                    <button
                      type="button"
                      onClick={() => onNegotiateStaff(liveMember.role)}
                      data-testid="modal-extend-staff-button"
                      className="px-3.5 py-2.5 min-h-[48px] rounded-xl font-extrabold text-xs sm:text-sm flex flex-col items-center justify-center gap-0.5 transition-opacity hover:opacity-95"
                      style={{
                        backgroundColor: isExpired ? '#DC2626' : '#EDF4FC',
                        color: isExpired ? '#FFFFFF' : '#0A1118',
                      }}>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={14} />
                        <span>
                          {isExpired
                            ? 'Resolve Expired Deal'
                            : 'Extend Contract'}
                        </span>
                      </span>
                      <span className="text-[10.5px] font-mono opacity-80">
                        Ask {formatSalaryM(demand.askedSalary)} /{' '}
                        {demand.askedYears}y
                      </span>
                    </button>

                    {/* Replace / Hire Candidate */}
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setIsReplacePickerOpen(true);
                      }}
                      data-testid="modal-replace-staff-button"
                      className="px-3.5 py-2.5 min-h-[48px] rounded-xl border font-extrabold text-xs sm:text-sm flex flex-col items-center justify-center gap-0.5 hover:bg-[#2A181D] transition-colors"
                      style={{
                        backgroundColor: THEME.crimsonSoft,
                        borderColor: THEME.crimsonBorder,
                        color: THEME.crimson,
                      }}>
                      <span>Replace / Hire Candidate</span>
                      <span className="text-[10.5px] font-mono opacity-90">
                        {replaceBuyoutM > 0
                          ? `Buyout: ${formatCreditsM(replaceBuyoutM)}`
                          : '0.0M CR Buyout'}
                      </span>
                    </button>
                  </div>
                )}

                {/* Let Walk (Vacate) action when contract is expired */}
                {isUserStaff && isExpired && onLetWalk && (
                  <button
                    type="button"
                    data-testid="modal-let-walk-staff-button"
                    onClick={() => {
                      onLetWalk(liveMember.role);
                      onClose();
                    }}
                    className="w-full px-3.5 py-2 min-h-[42px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D] transition-colors"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.crimsonBorder,
                      color: THEME.crimson,
                    }}>
                    Let Walk to Staff Market (Vacate Role · 0.0M CR)
                  </button>
                )}

                {/* Direct Hire button when inspecting a Staff Market candidate */}
                {staffRef.isMarketCandidate && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={!canAffordHire}
                      onClick={() => {
                        if (!canAffordHire) return;
                        onHireStaff(liveMember.id);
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
                              opacity: 0.8,
                            }
                      }>
                      HIRE · {candidateCostLabel}
                    </button>
                    <p
                      className="text-center text-[11px] font-mono tabular-nums"
                      style={{color: THEME.inkSecondary}}>
                      {currentUserRoleHolder && !currentUserRoleHolder.vacant
                        ? `Replaces ${currentUserRoleHolder.name} · ${formatCreditsM(marketBuyoutM)} buyout from Operating Cash`
                        : `Fills vacant ${roleUpper} position · 0.0M CR buyout`}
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
          onHireCandidate={(candidateId) => {
            onHireStaff(candidateId);
            setIsReplacePickerOpen(false);
            onClose();
          }}
          onClose={() => setIsReplacePickerOpen(false)}
        />
      )}
    </div>
  );
}

// ============================================================================
// 2. INTERACTIVE MULTI-ROUND STAFF CONTRACT NEGOTIATION MODAL
// ============================================================================

export function StaffNegotiationModal({
  season,
  role,
  onAcceptExtension,
  onLetWalk,
  onClose,
}: {
  season: SeasonState;
  role: StaffRole;
  onAcceptExtension: (
    role: StaffRole,
    salaryM: number,
    years: number,
  ) => void;
  onLetWalk?: (role: StaffRole) => void;
  onClose: () => void;
}) {
  const team = season.teams[season.userTeamId];
  const member = team?.staff ? getStaffByRole(team.staff, role) : undefined;
  const meta = STAFF_ROLE_META[role];

  const demand = useMemo(() => {
    if (!team || !member) return null;
    return computeStaffContractDemand(member, team, season.pulse);
  }, [team, member, season.pulse]);

  const [offeredSalary, setOfferedSalary] = useState<number>(() =>
    demand ? round1(Math.max(meta.minSalaryM, demand.askedSalary * 0.94)) : 2.5,
  );
  const [offeredYears, setOfferedYears] = useState<number>(
    () => demand?.askedYears ?? 3,
  );
  const [patience, setPatience] = useState<number>(3);
  const [roundNum, setRoundNum] = useState<number>(1);
  const [mood, setMood] = useState<NegotiationMood>('Considering');
  const [quote, setQuote] = useState<string>(() => {
    if (!member || !demand) return '';
    const inv = member.investmentsCount ?? 0;
    const trainLine =
      inv > 0
        ? ` After ${inv} club training ${inv === 1 ? 'upgrade' : 'upgrades'}, my Grade ${member.grade} value is higher on the open market.`
        : '';
    return `"I appreciate my tenure with ${team?.city ?? 'the club'}.${trainLine} I'm looking for ${formatSalaryM(demand.askedSalary)} over ${demand.askedYears} ${demand.askedYears === 1 ? 'year' : 'years'}."`;
  });
  const [walkedAway, setWalkedAway] = useState(false);

  if (!team || !member || !demand || member.vacant) return null;

  const currentStaffPayroll = getTeamStaffPayroll(team);
  const projectedStaffPayroll = round1(
    currentStaffPayroll - member.salary + offeredSalary,
  );
  const livePreview = previewStaffOfferLikelihood(
    member,
    demand,
    offeredSalary,
    offeredYears,
    season.pulse,
  );

  const minSlider = round1(Math.max(0.6, meta.minSalaryM * 0.8));
  const maxSlider = round1(
    Math.max(meta.maxSalaryM + 2.5, demand.askedSalary * 1.45),
  );

  const handleSubmitOffer = () => {
    if (walkedAway) return;
    const res = evaluateStaffContractOffer(
      member,
      demand,
      offeredSalary,
      offeredYears,
      patience,
      season.pulse,
    );
    setQuote(res.feedbackText);
    setMood(res.mood);

    if (res.accepted) {
      onAcceptExtension(role, offeredSalary, offeredYears);
      onClose();
      return;
    }

    const nextPatience = Math.max(0, patience - res.patienceCost);
    setPatience(nextPatience);
    setRoundNum((r) => r + 1);
    if (res.walkedAway || nextPatience <= 0) {
      setWalkedAway(true);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Staff Contract Negotiation: ${member.name}`}
      data-playground-modal="true"
      className="fixed inset-0 z-[85] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-xl max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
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
            <div className="flex items-center gap-3 min-w-0">
              <PlayerPortrait
                id={member.id}
                name={member.name}
                ethnicity={member.ethnicity ?? 'white'}
                age={member.age}
                portraitSeed={member.portraitSeed ?? 1}
                primaryColor={team.primaryColor}
                secondaryColor={team.secondaryColor}
                accentColor={resolveTeamPalette(team).accentColor}
                teamMonogram={resolveTeamPalette(team).monogram}
                isCoach
                staffRole={member.role}
                size="md"
                eager
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2
                    className="text-lg sm:text-xl font-extrabold uppercase tracking-tight truncate"
                    style={{fontFamily: THEME.fontDisplay}}>
                    {member.name}
                  </h2>
                  <span
                    className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                    style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                    {meta.shortTitle} · Grd {member.grade}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold"
                    style={demandBadgeStyle(demand.marketDemand)}>
                    {demand.marketDemand} Demand
                  </span>
                </div>
                <p
                  className="text-xs font-mono mt-0.5"
                  style={{color: THEME.inkSecondary}}>
                  Age {member.age} · Prior Deal {formatSalaryM(member.salary)}
                  /yr
                  {(member.investmentsCount ?? 0) > 0
                    ? ` · ${member.investmentsCount}× Trained`
                    : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Staff Negotiation"
              className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <X size={18} />
            </button>
          </div>

        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-4 space-y-3">
            <div
              className="rounded-xl border p-3 space-y-1.5 text-xs"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
              }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold uppercase tracking-wider text-[11px]">
                  Contract Valuation Breakdown
                </span>
                <span className="font-mono font-bold text-sm">
                  Ask: {formatSalaryM(demand.askedSalary)} / {demand.askedYears}
                  {demand.askedYears === 1 ? 'yr' : 'yrs'}
                </span>
              </div>
              <ul
                className="space-y-0.5 text-[11px]"
                style={{color: THEME.inkSecondary}}>
                <li>
                  • Grade {member.grade} baseline:{' '}
                  <strong className="font-mono">
                    {formatSalaryM(demand.baseGradeSalary)}/yr
                  </strong>
                </li>
                {demand.upgradePremiumM > 0 && (
                  <li style={{color: THEME.gold}}>
                    • <strong>{demand.upgradeNote}</strong>
                  </li>
                )}
                <li>• {demand.ageFactorNote}</li>
                <li>• {demand.perfFactorNote}</li>
              </ul>
            </div>

            <div
              className="rounded-xl border p-3 space-y-2"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
              }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="px-2 py-0.5 rounded border text-[11px] font-mono font-bold"
                    style={moodBadgeStyle(mood)}>
                    {mood}
                  </span>
                  <span
                    className="text-[11px] font-mono"
                    style={{color: THEME.inkMuted}}>
                    Round {Math.min(roundNum, 3)} of 3
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-mono">
                  <span style={{color: THEME.inkMuted}}>Patience:</span>
                  {[1, 2, 3].map((pip) => (
                    <span
                      key={pip}
                      className="w-3 h-3 rounded-full border"
                      style={{
                        backgroundColor:
                          pip <= patience
                            ? THEME.emerald
                            : THEME.surfaceRecessed,
                        borderColor:
                          pip <= patience
                            ? THEME.emerald
                            : THEME.borderHairline,
                      }}
                    />
                  ))}
                </div>
              </div>
              <p className="text-xs sm:text-sm italic leading-relaxed">
                {quote}
              </p>
            </div>

            {!walkedAway && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="staff-neg-salary"
                      className="text-xs font-bold uppercase tracking-wider">
                      Annual Salary Offer
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setOfferedSalary((s) =>
                            round1(Math.max(minSlider, s - 0.2)),
                          )
                        }
                        className="w-8 h-8 rounded-lg border font-bold hover:bg-[#1C2C3D]"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderStrong,
                          color: THEME.inkPrimary,
                        }}>
                        −
                      </button>
                      <span className="min-w-[82px] text-center font-mono font-bold text-sm tabular-nums">
                        {formatSalaryM(offeredSalary)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setOfferedSalary((s) =>
                            round1(Math.min(maxSlider, s + 0.2)),
                          )
                        }
                        className="w-8 h-8 rounded-lg border font-bold hover:bg-[#1C2C3D]"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderStrong,
                          color: THEME.inkPrimary,
                        }}>
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOfferedSalary(demand.askedSalary);
                          setOfferedYears(demand.askedYears);
                        }}
                        className="px-2 py-1 min-h-[32px] rounded-lg border text-[10px] font-bold"
                        style={{
                          backgroundColor: THEME.goldSoft,
                          borderColor: THEME.goldBorder,
                          color: THEME.gold,
                        }}>
                        Match Ask
                      </button>
                    </div>
                  </div>
                  <input
                    id="staff-neg-salary"
                    type="range"
                    min={minSlider}
                    max={maxSlider}
                    step={0.1}
                    value={offeredSalary}
                    onChange={(e) =>
                      setOfferedSalary(round1(Number(e.target.value)))
                    }
                    className="w-full accent-[#10B981] cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Contract Length (1–5 Years)
                    </span>
                    <span className="text-xs font-mono font-bold">
                      Total Commitment:{' '}
                      {formatCreditsM(round1(offeredSalary * offeredYears))}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((yr) => {
                      const active = offeredYears === yr;
                      return (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => setOfferedYears(yr)}
                          className="py-2 min-h-[40px] rounded-xl border font-mono text-xs font-bold transition-colors"
                          style={{
                            backgroundColor: active
                              ? '#EDF4FC'
                              : THEME.surfaceRecessed,
                            color: active ? '#0A1118' : THEME.inkPrimary,
                            borderColor: active
                              ? '#EDF4FC'
                              : THEME.borderHairline,
                          }}>
                          {yr}y
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                  <div
                    className="rounded-xl border p-2.5"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div
                      className="text-[10px] uppercase"
                      style={{color: THEME.inkMuted}}>
                      New Staff Payroll
                    </div>
                    <div className="font-bold text-sm mt-0.5">
                      {formatCreditsM(projectedStaffPayroll)}/yr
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
                      Cash Reserve
                    </div>
                    <div
                      className="font-bold text-sm mt-0.5"
                      style={{
                        color:
                          team.finances.cashReserve < 4
                            ? THEME.crimson
                            : THEME.emerald,
                      }}>
                      {formatCreditsM(team.finances.cashReserve)}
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
                      Likelihood
                    </div>
                    <div
                      className="font-bold text-sm mt-0.5"
                      style={{color: meterColor(livePreview.likelihoodPct)}}>
                      {livePreview.likelihoodPct}% · {livePreview.mood}
                    </div>
                  </div>
                </div>
              </div>
            )}

        </div>

        {/* Non-Scrolling Sticky Footer */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-t flex flex-wrap items-center justify-end gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          {walkedAway && onLetWalk && member.contractExpired && (
            <button
              type="button"
              onClick={() => {
                onLetWalk(role);
                onClose();
              }}
              className="px-3.5 py-2 min-h-[40px] rounded-xl border text-xs sm:text-sm font-bold"
              style={{
                backgroundColor: THEME.crimsonSoft,
                borderColor: THEME.crimsonBorder,
                color: THEME.crimson,
              }}>
              Let Walk to Market
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 min-h-[40px] rounded-xl border text-xs sm:text-sm font-bold hover:bg-[#1C2C3D]"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            {walkedAway ? 'Close Talks' : 'Cancel'}
          </button>
          {!walkedAway && (
            <button
              type="button"
              onClick={handleSubmitOffer}
              className="px-4 py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-extrabold transition-opacity hover:opacity-95"
              style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
              Submit Offer ({formatSalaryM(offeredSalary)} / {offeredYears}y)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. END-OF-SEASON STAFF CONTRACT DECISIONS MODAL
// ============================================================================

export function EndOfSeasonStaffModal({
  season,
  onNegotiateStaff,
  onLetWalk,
  onHireStaff,
  onOpenStaffProfile,
  onOpenFrontOffice,
  onOpenSeasonSummary,
  onContinueNextSeason,
  onClose,
}: {
  season: SeasonState;
  onNegotiateStaff: (role: StaffRole) => void;
  onLetWalk: (role: StaffRole) => void;
  onHireStaff: (candidateId: string) => void;
  onOpenStaffProfile: (
    member: StaffMember,
    teamId?: string,
    isMarketCandidate?: boolean,
  ) => void;
  onOpenFrontOffice: () => void;
  onOpenSeasonSummary: () => void;
  onContinueNextSeason: () => void;
  onClose: () => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  const expiredStaff = useMemo(() => getExpiredUserStaff(season), [season]);
  const vacantStaff = useMemo(() => getVacantUserStaff(season), [season]);

  if (!userTeam) return null;

  const latestArchive = season.seasonHistory?.find(
    (h) => h.year === season.year,
  );
  const champId =
    latestArchive?.champion.teamId ?? season.postseason?.championTeamId;
  const isChamp = champId === userTeam.id;
  const seasonTag =
    season.phase === 'COMPLETED'
      ? isChamp
        ? `${season.year} Diamond Classic Champions (${userTeam.wins}-${userTeam.losses})`
        : latestArchive?.userFinish.playoffFinishLabel
          ? `${latestArchive.userFinish.playoffFinishLabel} (${userTeam.wins}-${userTeam.losses})`
          : season.postseason?.userQualified
            ? `Eliminated in ${getRoundDisplayName(season.postseason.round)} (${userTeam.wins}-${userTeam.losses})`
            : `Season Complete (${userTeam.wins}-${userTeam.losses})`
      : `${season.year} Offseason Staff Review`;

  const allResolved = expiredStaff.length === 0 && vacantStaff.length === 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="End-of-Season Staff Contract Decisions"
      data-playground-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.goldBorder,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Non-Scrolling Header */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: '#1E1B11',
            borderColor: THEME.goldBorder,
          }}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: THEME.goldSoft,
                  borderColor: THEME.goldBorder,
                }}>
                <Clock size={18} color={THEME.gold} />
              </div>
              <div className="min-w-0">
                <div
                  className="text-[10px] font-mono font-bold uppercase tracking-wider"
                  style={{color: THEME.gold}}>
                  {seasonTag}
                </div>
                <h2
                  className="text-lg sm:text-xl font-extrabold uppercase tracking-tight truncate leading-tight"
                  style={{fontFamily: THEME.fontDisplay}}>
                  End-of-Season Staff Contract Decisions
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Staff Decisions"
              className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.goldBorder,
                color: THEME.inkPrimary,
              }}>
              <X size={18} />
            </button>
          </div>

        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-4 space-y-3.5">
            <div
              className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
              }}>
              <div className="space-y-0.5">
                <div className="font-bold">
                  {allResolved
                    ? 'All 5 Coaching & Front Office Staff Roles Are Signed!'
                    : `${expiredStaff.length} Expired ${expiredStaff.length === 1 ? 'Contract' : 'Contracts'}${vacantStaff.length > 0 ? ` · ${vacantStaff.length} Vacant ${vacantStaff.length === 1 ? 'Role' : 'Roles'}` : ''}`}
                </div>
                <p style={{color: THEME.inkSecondary}}>
                  {allResolved
                    ? `Your staff is locked in and ready to carry forward into the ${season.year + 1} campaign.`
                    : 'Negotiate extensions to retain upgraded staff, or let them walk and hire fresh replacements with 0.0M CR buyout.'}
                </p>
              </div>
              <div className="font-mono text-right shrink-0">
                <div
                  className="text-[10px] uppercase"
                  style={{color: THEME.inkMuted}}>
                  Staff Payroll / Cash
                </div>
                <div className="font-bold">
                  {formatCreditsM(getTeamStaffPayroll(userTeam))}/yr ·{' '}
                  <span style={{color: THEME.emerald}}>
                    {formatCreditsM(userTeam.finances.cashReserve)}
                  </span>
                </div>
              </div>
            </div>

            {expiredStaff.length > 0 && (
              <div className="space-y-2.5">
                <h3
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{color: THEME.crimson}}>
                  Expiring Contracts Requiring Decision ({expiredStaff.length})
                </h3>
                {expiredStaff.map((member) => {
                  const meta = STAFF_ROLE_META[member.role];
                  const tier = staffGradeTier(member.grade);
                  const demand = computeStaffContractDemand(
                    member,
                    userTeam,
                    season.pulse,
                  );
                  const inv = member.investmentsCount ?? 0;

                  return (
                    <div
                      key={member.id}
                      className="rounded-xl border p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.crimsonBorder,
                      }}>
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenStaffProfile(member, userTeam.id, false)
                          }
                          className="shrink-0">
                          <PlayerPortrait
                            id={member.id}
                            name={member.name}
                            ethnicity={member.ethnicity ?? 'white'}
                            age={member.age}
                            portraitSeed={member.portraitSeed ?? 1}
                            primaryColor={userTeam.primaryColor}
                            secondaryColor={userTeam.secondaryColor}
                            accentColor={resolveTeamPalette(userTeam).accentColor}
                            teamMonogram={resolveTeamPalette(userTeam).monogram}
                            isCoach
                            staffRole={member.role}
                            size="md"
                            eager
                          />
                        </button>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border"
                              style={{
                                backgroundColor: tier.bg,
                                color: tier.text,
                                borderColor: tier.border,
                              }}>
                              {meta.title} · Grd {member.grade}
                            </span>
                            {inv > 0 && (
                              <span
                                className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border"
                                style={{
                                  backgroundColor: THEME.emeraldSoft,
                                  borderColor: THEME.emeraldBorder,
                                  color: THEME.emerald,
                                }}>
                                ★ {inv}× Trained
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenStaffProfile(member, userTeam.id, false)
                            }
                            className="text-sm sm:text-base font-bold hover:underline text-left block truncate">
                            {member.name}
                          </button>
                          <div
                            className="text-xs font-mono tabular-nums"
                            style={{color: THEME.inkSecondary}}>
                            Age {member.age} · Prior{' '}
                            {formatSalaryM(member.salary)}/yr →{' '}
                            <strong style={{color: THEME.inkPrimary}}>
                              New Ask: {formatSalaryM(demand.askedSalary)} /{' '}
                              {demand.askedYears}y
                            </strong>
                          </div>
                          {demand.upgradePremiumM > 0 && (
                            <div
                              className="text-[11px] font-mono"
                              style={{color: THEME.gold}}>
                              Includes +{demand.upgradePremiumM.toFixed(2)}M CR
                              training upgrade demand shift
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap sm:flex-col items-stretch gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onNegotiateStaff(member.role)}
                          data-testid={`negotiate-expired-${member.role.toLowerCase()}`}
                          className="px-3.5 py-2 min-h-[42px] rounded-xl font-bold text-xs transition-opacity hover:opacity-95"
                          style={{
                            backgroundColor: THEME.emerald,
                            color: '#0A1118',
                          }}>
                          Negotiate Extension
                        </button>
                        <button
                          type="button"
                          onClick={() => onLetWalk(member.role)}
                          data-testid={`let-walk-${member.role.toLowerCase()}`}
                          className="px-3.5 py-2 min-h-[40px] rounded-xl border font-bold text-xs hover:bg-[#2E171C]"
                          style={{
                            backgroundColor: THEME.crimsonSoft,
                            borderColor: THEME.crimsonBorder,
                            color: THEME.crimson,
                          }}>
                          Let Walk
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {vacantStaff.length > 0 && (
              <div className="space-y-2.5">
                <h3
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{color: THEME.gold}}>
                  Vacant Staff Roles — Quick-Hire Replacement (0.0M CR Buyout)
                </h3>
                {vacantStaff.map((vacant) => {
                  const meta = STAFF_ROLE_META[vacant.role];
                  const topCandidates = season.staffMarket
                    .filter((c) => c.role === vacant.role)
                    .sort((a, b) => b.grade - a.grade)
                    .slice(0, 3);

                  return (
                    <div
                      key={vacant.id}
                      className="rounded-xl border p-3.5 space-y-2.5"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.goldBorder,
                      }}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="px-2 py-0.5 rounded text-[10px] font-mono font-bold border"
                            style={{
                              backgroundColor: THEME.crimsonSoft,
                              color: THEME.crimson,
                              borderColor: THEME.crimsonBorder,
                            }}>
                            VACANT
                          </span>
                          <span className="text-sm font-bold">
                            {meta.title}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenFrontOffice();
                          }}
                          className="text-xs font-bold underline"
                          style={{color: THEME.emerald}}>
                          Browse Full Market →
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {topCandidates.map((cand) => {
                          const cTier = staffGradeTier(cand.grade);
                          return (
                            <div
                              key={cand.id}
                              className="rounded-xl border p-2.5 flex flex-col justify-between gap-2"
                              style={{
                                backgroundColor: THEME.cardBg,
                                borderColor: THEME.borderHairline,
                              }}>
                              <div className="flex items-center gap-2 min-w-0">
                                <PlayerPortrait
                                  id={cand.id}
                                  name={cand.name}
                                  ethnicity={cand.ethnicity ?? 'white'}
                                  age={cand.age}
                                  portraitSeed={cand.portraitSeed ?? 1}
                                  isCoach
                                  staffRole={cand.role}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenStaffProfile(cand, undefined, true)
                                    }
                                    className="text-xs font-bold truncate hover:underline block text-left">
                                    {cand.name}
                                  </button>
                                  <div
                                    className="text-[10px] font-mono"
                                    style={{color: THEME.inkMuted}}>
                                    Age {cand.age} ·{' '}
                                    {formatSalaryM(cand.salary)}/
                                    {cand.yearsRemaining}y
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold"
                                  style={{
                                    backgroundColor: cTier.bg,
                                    color: cTier.text,
                                    borderColor: cTier.border,
                                  }}>
                                  Grd {cand.grade}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onHireStaff(cand.id)}
                                  className="px-2.5 py-1.5 min-h-[34px] rounded-lg text-[11px] font-bold"
                                  style={{
                                    backgroundColor: THEME.emerald,
                                    color: '#0A1118',
                                  }}>
                                  Hire Now
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

        </div>

        {/* Non-Scrolling Sticky Footer */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center gap-1.5">
            {season.phase === 'COMPLETED' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSeasonSummary();
                }}
                className="px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D] flex items-center gap-1.5"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkPrimary,
                }}>
                <Trophy size={14} color={THEME.gold} />
                Summary
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFrontOffice();
              }}
              className="px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D]"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              Front Office
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
            {season.phase === 'COMPLETED' && (
              <button
                type="button"
                onClick={onContinueNextSeason}
                data-testid="continue-franchise-button"
                className="px-3.5 py-2 min-h-[40px] rounded-xl font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shadow-sm"
                style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                <Play size={14} fill="currentColor" />
                <span>
                  {allResolved
                    ? `Enter ${season.year + 1} Off-Season`
                    : `Enter ${season.year + 1} Off-Season (Auto-Fill)`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 min-h-[40px] rounded-xl border text-xs sm:text-sm font-bold hover:bg-[#1C2C3D]"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
