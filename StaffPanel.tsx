import {
  Activity,
  Clock,
  Heart,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import type {SeasonState, StaffMember, StaffRole} from '../baseballTypes';
import {resolveTeamPalette, THEME} from '../constants';
import {formatCreditsM} from '../franchiseEngine';
import {
  computeScoutingSpread,
  getExpiredUserStaff,
  getStaffBuyoutCostM,
  getStaffByRole,
  getStaffLetterGrade,
  getTeamStaffPayroll,
  getVacantUserStaff,
  STAFF_ROLE_LIST,
} from '../staffEngine';
import {gameAudio} from '../utils/helper';
import {SquareClubBadge} from './ClubBadges';
import {PlayerPortrait} from './PlayerPortrait';
import {
  StaffCandidatePickerModal,
  staffRoleUpperTitle,
} from './StaffModals';

// ============================================================================
// COLOR-CODED STAFF GRADE TIER HELPERS (DARK SLATE)
// ============================================================================

export function staffGradeTier(grade: number): {
  label: string;
  bg: string;
  text: string;
  border: string;
  bar: string;
} {
  if (grade >= 85) {
    return {
      label: 'ELITE',
      bg: THEME.emeraldSoft,
      text: THEME.emerald,
      border: THEME.emeraldBorder,
      bar: THEME.emerald,
    };
  }
  if (grade >= 70) {
    return {
      label: 'STRONG',
      bg: THEME.infoBg,
      text: THEME.infoText,
      border: THEME.infoBorder,
      bar: THEME.infoText,
    };
  }
  if (grade >= 50) {
    return {
      label: 'SOLID',
      bg: THEME.goldSoft,
      text: THEME.gold,
      border: THEME.goldBorder,
      bar: THEME.gold,
    };
  }
  return {
    label: 'DEV',
    bg: THEME.crimsonSoft,
    text: THEME.crimson,
    border: THEME.crimsonBorder,
    bar: THEME.crimson,
  };
}

function roleIcon(role: StaffRole, size = 12) {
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

// ============================================================================
// REUSABLE HEAD SCOUT ACCURACY BANNER (DARK SLATE)
// ============================================================================

export function HeadScoutBanner({
  headScout,
  contextLabel,
  compact = false,
  halfSpread = false,
}: {
  headScout?: StaffMember;
  contextLabel?: string;
  compact?: boolean;
  halfSpread?: boolean;
}) {
  if (!headScout) return null;
  const {spread, tierLabel} = computeScoutingSpread(headScout.grade);
  const shownSpread = halfSpread ? Math.round(spread * 0.5) : spread;
  const tier = staffGradeTier(headScout.grade);

  return (
    <div
      className={`rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
        compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
      }`}
      style={{
        backgroundColor: tier.bg,
        borderColor: tier.border,
        color: THEME.inkPrimary,
      }}>
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <Sparkles size={14} color={tier.text} className="shrink-0" />
        <span className="font-bold" style={{color: tier.text}}>
          Head Scout: {headScout.name}
        </span>
        <span
          className="px-1.5 py-0.5 rounded border font-mono font-bold text-[10px]"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: tier.border,
            color: tier.text,
          }}>
          Grade {headScout.grade} · ±{shownSpread} Rating Uncertainty (
          {tierLabel})
        </span>
      </div>
      {contextLabel && (
        <span
          className="text-[11px] font-mono"
          style={{color: THEME.inkSecondary}}>
          {contextLabel}
        </span>
      )}
    </div>
  );
}

// ============================================================================
// COACHING & FRONT OFFICE STAFF MANAGEMENT PANEL (DARK SLATE)
// ============================================================================

export function StaffPanel({
  season,
  onHireStaff,
  onUpgradeStaff,
  onOpenStaffProfile,
  onOpenStaffNegotiation,
  onOpenStaffContractsModal,
}: {
  season: SeasonState;
  onHireStaff: (candidateId: string) => void;
  onUpgradeStaff: (role: StaffRole) => void;
  onOpenStaffProfile: (
    member: StaffMember,
    teamId?: string,
    isMarketCandidate?: boolean,
  ) => void;
  onOpenStaffNegotiation: (role: StaffRole) => void;
  onOpenStaffContractsModal?: () => void;
}) {
  const [inspectedTeamId, setInspectedTeamId] = useState<string>(
    () => season.userTeamId,
  );
  const [marketRoleFilter, setMarketRoleFilter] = useState<StaffRole | 'ALL'>(
    'ALL',
  );
  const [marketSort, setMarketSort] = useState<'GRADE' | 'SALARY'>('GRADE');
  const [hiringPickerRole, setHiringPickerRole] = useState<StaffRole | null>(
    null,
  );
  void onUpgradeStaff;
  void onOpenStaffNegotiation;

  const userTeam = season.teams[season.userTeamId];
  const viewedTeam = season.teams[inspectedTeamId] ?? userTeam;
  const isViewingOwnClub = viewedTeam?.id === season.userTeamId;

  const expiredUserStaff = useMemo(
    () => getExpiredUserStaff(season),
    [season],
  );
  const vacantUserStaff = useMemo(() => getVacantUserStaff(season), [season]);

  const filteredCandidates = useMemo(() => {
    const list = (season.staffMarket ?? []).filter(
      (c) => marketRoleFilter === 'ALL' || c.role === marketRoleFilter,
    );
    return [...list].sort((a, b) => {
      if (marketSort === 'SALARY') {
        return a.salary - b.salary || b.grade - a.grade;
      }
      return b.grade - a.grade || a.salary - b.salary;
    });
  }, [season.staffMarket, marketRoleFilter, marketSort]);

  if (!userTeam || !viewedTeam || !viewedTeam.staff) return null;

  const viewedTeamPalette = resolveTeamPalette(viewedTeam);
  const viewedStaffPayroll = getTeamStaffPayroll(viewedTeam);
  const userCash = userTeam.finances.cashReserve;
  const avgStaffGrade = Math.round(
    (viewedTeam.staff.manager.grade +
      viewedTeam.staff.hittingCoach.grade +
      viewedTeam.staff.pitchingCoach.grade +
      viewedTeam.staff.medicalTrainer.grade +
      viewedTeam.staff.headScout.grade) /
      5,
  );

  const avgGradeTier = staffGradeTier(avgStaffGrade);

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {isViewingOwnClub &&
        (expiredUserStaff.length > 0 || vacantUserStaff.length > 0) &&
        onOpenStaffContractsModal && (
          <div
            className="rounded-xl border px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 shadow-sm"
            style={{
              backgroundColor: THEME.crimsonSoft,
              borderColor: THEME.crimsonBorder,
            }}>
            <div className="flex items-center gap-1.5 min-w-0">
              <Clock size={14} color={THEME.crimson} className="shrink-0" />
              <span
                className="text-[11px] sm:text-xs font-bold leading-snug"
                style={{color: THEME.crimson}}>
                {expiredUserStaff.length > 0
                  ? `${expiredUserStaff.length} Staff ${expiredUserStaff.length === 1 ? 'Contract Expired' : 'Contracts Expired'} — Negotiate or let walk`
                  : `${vacantUserStaff.length} Vacant Staff ${vacantUserStaff.length === 1 ? 'Position' : 'Positions'} — Hire from Market (0.0M CR buyout)`}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenStaffContractsModal}
              className="px-2.5 py-1 min-h-[32px] rounded-lg font-bold text-[11px] text-white shrink-0"
              style={{backgroundColor: '#DC2626'}}>
              Review Contracts →
            </button>
          </div>
        )}

      {/* Tight Top Staff Summary Header & Team Switcher Bar */}
      <div
        data-testid="staff-summary-header"
        className="rounded-xl border p-2.5 sm:p-3 shadow-md space-y-2"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <SquareClubBadge team={viewedTeam} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="text-[9.5px] font-mono font-bold uppercase tracking-wider truncate"
                  style={{color: THEME.inkMuted}}>
                  COACHING &amp; FRONT OFFICE
                </span>
                {isViewingOwnClub && (
                  <span
                    className="px-1.5 py-[1px] rounded text-[8.5px] font-mono font-bold border shrink-0 leading-tight"
                    style={{
                      backgroundColor: THEME.goldSoft,
                      borderColor: THEME.goldBorder,
                      color: THEME.gold,
                    }}>
                    YOUR STAFF
                  </span>
                )}
              </div>
              <h3
                className="text-sm sm:text-base font-extrabold uppercase tracking-tight leading-tight truncate"
                style={{fontFamily: THEME.fontDisplay}}>
                {viewedTeam.city} {viewedTeam.mascot}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <select
              aria-label="Inspect Club Staff"
              value={viewedTeam.id}
              onChange={(e) => setInspectedTeamId(e.target.value)}
              className="min-h-[34px] max-w-[138px] sm:max-w-[230px] px-2 py-1 rounded-lg border text-[11px] sm:text-xs font-semibold truncate"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              {season.teamOrder.map((tid) => {
                const t = season.teams[tid];
                if (!t) return null;
                const avgG = t.staff
                  ? Math.round(
                      (t.staff.manager.grade +
                        t.staff.hittingCoach.grade +
                        t.staff.pitchingCoach.grade +
                        t.staff.medicalTrainer.grade +
                        t.staff.headScout.grade) /
                        5,
                    )
                  : 50;
                return (
                  <option key={tid} value={tid}>
                    {t.code} · {t.mascot} ({avgG})
                    {tid === season.userTeamId ? ' ★' : ''}
                  </option>
                );
              })}
            </select>

            {!isViewingOwnClub && (
              <button
                type="button"
                onClick={() => setInspectedTeamId(season.userTeamId)}
                className="min-h-[34px] px-2 py-1 rounded-lg border text-[11px] font-bold hover:bg-[#1C2C3D] whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkPrimary,
                }}>
                My Staff
              </button>
            )}
          </div>
        </div>

        {/* Single-Row Compact 3-Column Summary Strip */}
        <div
          data-testid="staff-summary-metrics"
          className="grid grid-cols-3 gap-1.5">
          <div
            className="rounded-lg border px-2 py-1 min-w-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="text-[9px] font-mono font-bold uppercase tracking-wider truncate leading-tight"
              style={{color: THEME.inkMuted}}>
              Avg Grade
            </div>
            <div
              className="text-xs sm:text-sm font-mono font-bold tabular-nums leading-tight truncate mt-0.5"
              style={{color: avgGradeTier.text}}>
              {getStaffLetterGrade(avgStaffGrade)} · {avgStaffGrade}/100
            </div>
          </div>

          <div
            className="rounded-lg border px-2 py-1 min-w-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="text-[9px] font-mono font-bold uppercase tracking-wider truncate leading-tight"
              style={{color: THEME.inkMuted}}>
              Staff Payroll
            </div>
            <div
              className="text-xs sm:text-sm font-mono font-bold tabular-nums leading-tight truncate mt-0.5"
              style={{color: THEME.inkPrimary}}>
              {formatCreditsM(viewedStaffPayroll)}/yr
            </div>
          </div>

          <div
            className="rounded-lg border px-2 py-1 min-w-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="text-[9px] font-mono font-bold uppercase tracking-wider truncate leading-tight"
              style={{color: THEME.inkMuted}}>
              Operating Cash
            </div>
            <div
              className="text-xs sm:text-sm font-mono font-bold tabular-nums leading-tight truncate mt-0.5"
              style={{
                color:
                  viewedTeam.finances.cashReserve < 5
                    ? THEME.crimson
                    : THEME.emerald,
              }}>
              {formatCreditsM(viewedTeam.finances.cashReserve)}
            </div>
          </div>
        </div>
      </div>

      {/* Compact Player-Style Vertical Coaching & Staff Row List */}
      <section
        data-testid="staff-roster-list"
        className="rounded-2xl border overflow-hidden shadow-md"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-3 sm:px-4 py-2 border-b flex items-center justify-between gap-2"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider">
            Coaching &amp; Staff Roster
          </span>
          <span
            className="text-[10px] font-mono"
            style={{color: THEME.inkMuted}}>
            Tap any row for full profile
          </span>
        </div>

        <div
          className="divide-y divide-[#223142]"
          style={{borderColor: THEME.borderHairline}}>
          {STAFF_ROLE_LIST.map((meta) => {
            const member = viewedTeam.staff[meta.staffKey];
            const isVacant = !member || Boolean(member.vacant);
            const roleTitle = staffRoleUpperTitle(meta.role);

            if (isVacant) {
              return (
                <button
                  key={meta.role}
                  type="button"
                  data-testid={`staff-card-${meta.role.toLowerCase()}`}
                  onClick={() => {
                    gameAudio.playCrispClick();
                    if (isViewingOwnClub) {
                      setMarketRoleFilter(meta.role);
                      setHiringPickerRole(meta.role);
                    } else if (member) {
                      onOpenStaffProfile(member, viewedTeam.id, false);
                    }
                  }}
                  className="group/row w-full px-3 sm:px-4 py-2.5 min-h-[60px] flex items-center justify-between gap-3 text-left transition-colors bg-[#121C27] hover:bg-[#182534] active:bg-[#1C2C3D] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#38BDF8]">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      aria-hidden="true"
                      className="w-9 h-9 rounded-lg border border-dashed flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderStrong,
                        color: THEME.inkMuted,
                      }}>
                      {roleIcon(meta.role, 15)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="text-sm font-bold leading-snug truncate"
                          style={{color: THEME.gold}}>
                          VACANT · Hire Candidate
                        </span>
                      </div>
                      <div className="mt-0.5">
                        <span
                          className="inline-block px-1.5 py-[1px] rounded border text-[10px] font-mono font-bold uppercase tracking-wider leading-tight"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderColor: THEME.borderHairline,
                            color: THEME.inkSecondary,
                          }}>
                          {roleTitle}
                        </span>
                      </div>
                    </div>
                  </div>

                  <span
                    aria-hidden="true"
                    className="text-lg font-mono leading-none shrink-0 transition-transform group-hover/row:translate-x-0.5"
                    style={{color: THEME.inkMuted}}>
                    ›
                  </span>
                </button>
              );
            }

            return (
              <button
                key={meta.role}
                type="button"
                data-testid={`staff-card-${meta.role.toLowerCase()}`}
                onClick={() => onOpenStaffProfile(member, viewedTeam.id, false)}
                className="group/row w-full px-3 sm:px-4 py-2.5 min-h-[60px] flex items-center justify-between gap-3 text-left transition-colors bg-[#121C27] hover:bg-[#182534] active:bg-[#1C2C3D] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#38BDF8]">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <PlayerPortrait
                    id={member.id}
                    name={member.name}
                    ethnicity={member.ethnicity ?? 'white'}
                    age={member.age}
                    portraitSeed={member.portraitSeed ?? 1}
                    primaryColor={viewedTeamPalette.primaryColor}
                    secondaryColor={viewedTeamPalette.secondaryColor}
                    accentColor={viewedTeamPalette.accentColor}
                    teamMonogram={viewedTeamPalette.monogram}
                    isCoach
                    staffRole={member.role}
                    size="sm"
                  />

                  <div className="min-w-0 flex-1">
                    <div
                      className="text-sm font-bold leading-snug truncate"
                      style={{color: THEME.inkPrimary}}>
                      {member.name}
                    </div>
                    <div className="mt-0.5">
                      <span
                        className="inline-block px-1.5 py-[1px] rounded border text-[10px] font-mono font-bold uppercase tracking-wider leading-tight"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderHairline,
                          color: THEME.inkSecondary,
                        }}>
                        {roleTitle}
                      </span>
                    </div>
                  </div>
                </div>

                <span
                  aria-hidden="true"
                  className="text-lg font-mono leading-none shrink-0 transition-transform group-hover/row:translate-x-0.5"
                  style={{color: THEME.inkMuted}}>
                  ›
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Staff Market / Hire & Replace Section */}
      <section
        className="rounded-2xl border overflow-hidden shadow-lg"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-3 sm:px-4 py-3 border-b"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
            <div className="min-w-0">
              <h4
                className="text-lg font-extrabold uppercase tracking-tight leading-tight"
                style={{fontFamily: THEME.fontDisplay}}>
                STAFF MARKET — HIRE &amp; REPLACE
              </h4>
              <p className="text-xs" style={{color: THEME.inkSecondary}}>
                Buyouts for displaced staff are paid from Operating Cash Reserve
                (Available:{' '}
                <strong
                  className="font-mono"
                  style={{
                    color: userCash < 4 ? THEME.crimson : THEME.emerald,
                  }}>
                  {formatCreditsM(userCash)}
                </strong>
                ). Tap any candidate card to inspect full bio, stats &amp;
                contract terms.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:flex-nowrap gap-2 sm:gap-3 w-full lg:w-auto lg:shrink-0 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0 sm:shrink-0">
                <label
                  htmlFor="staff-market-role-filter"
                  className="text-[11px] font-mono uppercase tracking-wider shrink-0"
                  style={{color: THEME.inkMuted}}>
                  ROLE
                </label>
                <select
                  id="staff-market-role-filter"
                  aria-label="Filter Coaching Market by Role"
                  data-testid="staff-market-role-select"
                  value={marketRoleFilter}
                  onChange={(e) =>
                    setMarketRoleFilter(e.target.value as StaffRole | 'ALL')
                  }
                  className="bg-[#16222F] border border-[#223142] text-[#F3F7FB] rounded-lg px-2.5 py-1.5 text-xs font-semibold min-h-[38px] w-full sm:w-auto min-w-0 focus:outline-none focus:border-[var(--team-accent)] cursor-pointer">
                  <option value="ALL">All</option>
                  {STAFF_ROLE_LIST.map((meta) => (
                    <option key={meta.role} value={meta.role}>
                      {meta.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 min-w-0 sm:shrink-0">
                <label
                  htmlFor="staff-market-sort-select"
                  className="text-[11px] font-mono uppercase tracking-wider shrink-0"
                  style={{color: THEME.inkMuted}}>
                  SORT
                </label>
                <select
                  id="staff-market-sort-select"
                  aria-label="Sort Staff Market Candidates"
                  data-testid="staff-market-sort-select"
                  value={marketSort}
                  onChange={(e) =>
                    setMarketSort(e.target.value as 'GRADE' | 'SALARY')
                  }
                  className="bg-[#16222F] border border-[#223142] text-[#F3F7FB] rounded-lg px-2.5 py-1.5 text-xs font-semibold min-h-[38px] w-full sm:w-auto min-w-0 focus:outline-none focus:border-[var(--team-accent)] cursor-pointer">
                  <option value="GRADE">Top Grade</option>
                  <option value="SALARY">Lowest CR</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div
          data-testid="staff-market-grid"
          className="p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
          {filteredCandidates.length === 0 ? (
            <div
              className="col-span-full rounded-xl border p-6 text-center text-xs"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkMuted,
              }}>
              No free-agent staff candidates currently listed for this role.
            </div>
          ) : (
            filteredCandidates.map((cand) => {
              const current = getStaffByRole(userTeam.staff, cand.role);
              const buyout = current ? getStaffBuyoutCostM(current) : 0;
              const canAfford = userCash >= buyout;
              const canHireNow = isViewingOwnClub && canAfford;
              const tier = staffGradeTier(cand.grade);
              const letterGrade = getStaffLetterGrade(cand.grade);
              const roleTitle = staffRoleUpperTitle(cand.role);
              const costLabel = formatCreditsM(cand.salary);

              return (
                <div
                  key={cand.id}
                  role="button"
                  tabIndex={0}
                  data-testid={`staff-market-card-${cand.id}`}
                  aria-label={`Inspect ${cand.name}, ${roleTitle}, Age ${cand.age}, Grade ${letterGrade} ${cand.grade} out of 100`}
                  onClick={() => onOpenStaffProfile(cand, undefined, true)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenStaffProfile(cand, undefined, true);
                    }
                  }}
                  className="group rounded-xl border p-3 flex flex-col justify-between gap-2.5 text-left cursor-pointer transition-colors bg-[#121C27] hover:bg-[#182534] active:bg-[#1C2C3D] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                  style={{
                    borderColor: THEME.borderHairline,
                  }}>
                  {/* Tier 1: Top Section — Portrait + Name/Role (Line 1) + AGE/Grade (Line 2) */}
                  <div className="flex items-center gap-2.5 min-w-0">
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
                    <div className="min-w-0 flex-1 space-y-1">
                      {/* Line 1: Candidate Name + Role Title Badge */}
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="text-sm font-bold leading-tight truncate group-hover:underline"
                          style={{color: THEME.inkPrimary}}>
                          {cand.name}
                        </span>
                        <span
                          className="inline-block px-1.5 py-[1px] rounded border text-[9.5px] font-mono font-bold uppercase tracking-wider leading-tight shrink-0"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderColor: THEME.borderHairline,
                            color: THEME.inkSecondary,
                          }}>
                          {roleTitle}
                        </span>
                      </div>

                      {/* Line 2: AGE [X] + Overall Grade / Rating Pill */}
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="text-[11px] font-mono font-semibold uppercase tracking-wide tabular-nums shrink-0"
                          style={{color: THEME.inkSecondary}}>
                          AGE {cand.age}
                        </span>
                        <span
                          className="inline-flex items-center px-1.5 py-[1px] rounded border text-[10.5px] font-mono font-extrabold tabular-nums leading-tight shrink-0"
                          style={{
                            backgroundColor: tier.bg,
                            color: tier.text,
                            borderColor: tier.border,
                          }}>
                          {letterGrade} · {cand.grade}/100
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Tier 2: Full-Width HIRE Action Button (stopPropagation prevents opening full-screen bio) */}
                  <button
                    type="button"
                    disabled={!canHireNow}
                    data-testid={`hire-staff-${cand.role.toLowerCase()}`}
                    title={
                      !isViewingOwnClub
                        ? 'Switch to My Staff to hire candidates for your club'
                        : !canAfford
                          ? `Insufficient Operating Cash for ${formatCreditsM(buyout)} buyout (Available: ${formatCreditsM(userCash)})`
                          : `Hire ${cand.name} (${costLabel}/yr${buyout > 0 ? ` · ${formatCreditsM(buyout)} buyout` : ''})`
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!canHireNow) return;
                      onHireStaff(cand.id);
                    }}
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg font-mono font-extrabold text-xs uppercase tracking-wider tabular-nums transition-all active:scale-[0.99] disabled:cursor-not-allowed"
                    style={
                      canHireNow
                        ? {
                            backgroundColor: THEME.emerald,
                            color: '#0A1118',
                          }
                        : !isViewingOwnClub
                          ? {
                              backgroundColor: THEME.surfaceRecessed,
                              color: THEME.inkMuted,
                              border: `1px solid ${THEME.borderHairline}`,
                              opacity: 0.6,
                            }
                          : {
                              backgroundColor: THEME.crimsonSoft,
                              color: THEME.crimson,
                              border: `1px solid ${THEME.crimsonBorder}`,
                              opacity: 0.8,
                            }
                    }>
                    HIRE · {costLabel}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Vacant Role Candidate Hiring Picker Modal */}
      {hiringPickerRole && isViewingOwnClub && (
        <StaffCandidatePickerModal
          season={season}
          role={hiringPickerRole}
          onHireCandidate={(candidateId) => {
            onHireStaff(candidateId);
            setHiringPickerRole(null);
          }}
          onClose={() => setHiringPickerRole(null)}
        />
      )}
    </div>
  );
}
