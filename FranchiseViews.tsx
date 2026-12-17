import {ChevronDown, Heart, Home, Shield, Sparkles, Zap} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {formatDateReadable} from '../baseballEngine';
import type {
  Player,
  SeasonState,
  StaffMember,
  StaffRole,
  Team,
} from '../baseballTypes';
import {
  DEFAULT_OWNER_MANDATE,
  FacilityKey,
  getContrastText,
  MarketTier,
  MAX_FACILITY_LEVEL,
  resolveTeamPalette,
  STADIUM_FACILITIES,
  THEME,
} from '../constants';
import {
  clampNum,
  computePlayerContractDemand,
  formatAttendance,
  formatCreditsM,
  formatSalaryM,
  formatTicketCr,
  getAnnualFacilityUpkeepM,
  getBallparkCapacity,
  getBallparkQualityRating,
  getCapacityForSeatingLevel,
  getFacilityStageTitle,
  getFacilityUpgradeCostM,
  getPlayerContractSchedule,
  getPlayerCurrentSeasonSalaryM,
  getPlayerSalaryForOffset,
  getTeamPayroll,
  getTeamPayrollForOffset,
  getTeamStaffAnnualPayroll,
  projectBallparkAttendance,
  round1,
} from '../franchiseEngine';
import {
  getExpiredUserStaff,
  getScoutedPlayerView,
  getVacantUserStaff,
} from '../staffEngine';
import {BallparkMiniature} from './BallparkMiniature';
import {SquareClubBadge} from './ClubBadges';
import {FanSentimentIconBadge} from './FanSentimentBadge';
import {
  demandBadgeStyle,
  formatTrend,
  meterColor,
} from './franchiseViewHelpers';
import {PlayerPortrait} from './PlayerPortrait';
import {HeadScoutBanner, StaffPanel} from './StaffPanel';

// ============================================================================
// SHARED METER & BADGE HELPERS (DARK SLATE)
// ============================================================================

function marketTierBadgeStyle(tier: MarketTier): React.CSSProperties {
  if (tier === 'Large') {
    return {
      backgroundColor: THEME.infoBg,
      color: THEME.infoText,
      borderColor: THEME.infoBorder,
    };
  }
  if (tier === 'Mid') {
    return {
      backgroundColor: THEME.goldSoft,
      color: THEME.gold,
      borderColor: THEME.goldBorder,
    };
  }
  return {
    backgroundColor: THEME.surfaceRecessed,
    color: THEME.inkSecondary,
    borderColor: THEME.borderHairline,
  };
}

// ============================================================================
// 1B. MULTI-YEAR PAYROLL OUTLOOK MATRIX CARD (DARK SLATE)
// ============================================================================

type PayrollMatrixScope = 'ALL' | 'PRO' | 'MINORS';
type PostContractTag = 'FA' | 'ARB' | 'TC';

interface PayrollMatrixRow {
  player: Player;
  isMinor: boolean;
  levelTag: 'PRO' | 'MIN';
  schedule: number[];
  currentYearSalary: number;
  yearsRemaining: number;
  postContractTag: PostContractTag;
}

function resolvePostContractTag(
  player: Player,
  isMinor: boolean,
  salary: number,
): PostContractTag {
  if (isMinor) return 'TC';
  const seasons = player.seasonsPlayed ?? 0;
  if (player.age <= 24 && salary <= 1.8 && seasons <= 2) return 'TC';
  if (player.age <= 27 && salary <= 4.5 && seasons <= 4) return 'ARB';
  return 'FA';
}

function postContractPillStyle(tag: PostContractTag): React.CSSProperties {
  if (tag === 'TC') {
    return {
      backgroundColor: 'rgba(56, 189, 248, 0.12)',
      color: '#7DD3FC',
      borderColor: 'rgba(56, 189, 248, 0.30)',
    };
  }
  if (tag === 'ARB') {
    return {
      backgroundColor: 'rgba(129, 140, 248, 0.13)',
      color: '#A5B4FC',
      borderColor: 'rgba(129, 140, 248, 0.32)',
    };
  }
  return {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    color: '#FBBF24',
    borderColor: 'rgba(245, 158, 11, 0.30)',
  };
}

function MultiYearPayrollOutlookCard({
  season,
  team,
  onOpenPlayerCard,
}: {
  season: SeasonState;
  team: Team;
  onOpenPlayerCard?: (player: Player, teamId?: string) => void;
}) {
  const [scope, setScope] = useState<PayrollMatrixScope>('ALL');
  const userPal = resolveTeamPalette(team);
  const baseYear = season.year;
  const budgetM = team.finances.salaryBudget;

  const seasonColumns = useMemo(
    () =>
      [0, 1, 2, 3, 4, 5].map((offset) => ({
        offset,
        year: baseYear + offset,
      })),
    [baseYear],
  );

  const allOrgRows = useMemo<PayrollMatrixRow[]>(() => {
    const seen = new Set<string>();
    const rows: PayrollMatrixRow[] = [];

    const pushPlayers = (list: Player[] | undefined, isMinor: boolean) => {
      for (const p of list ?? []) {
        if (!p || seen.has(p.id)) continue;
        seen.add(p.id);
        const schedule = getPlayerContractSchedule(p);
        const yearsRemaining = schedule.length;
        const currentYearSalary = schedule[0] ?? 0;
        const tagBasisSalary =
          currentYearSalary > 0
            ? currentYearSalary
            : getPlayerCurrentSeasonSalaryM(p);
        rows.push({
          player: p,
          isMinor,
          levelTag: isMinor ? 'MIN' : 'PRO',
          schedule,
          currentYearSalary,
          yearsRemaining,
          postContractTag: resolvePostContractTag(p, isMinor, tagBasisSalary),
        });
      }
    };

    pushPlayers(team.roster, false);
    pushPlayers(team.minorRoster, true);

    rows.sort(
      (a, b) =>
        b.currentYearSalary - a.currentYearSalary ||
        b.player.overall - a.player.overall ||
        a.player.name.localeCompare(b.player.name),
    );
    return rows;
  }, [team.roster, team.minorRoster]);

  const visibleRows = useMemo(() => {
    if (scope === 'PRO') return allOrgRows.filter((r) => !r.isMinor);
    if (scope === 'MINORS') return allOrgRows.filter((r) => r.isMinor);
    return allOrgRows;
  }, [allOrgRows, scope]);

  const proCount = team.roster.length;
  const minorCount = team.minorRoster?.length ?? 0;

  // Committed Active Pro payroll & projected budget cap space per season (reads directly from per-season salarySchedule; Year 0 matches Finances KPI 100%)
  const yearlySummary = useMemo(() => {
    const year0Payroll = getTeamPayroll(team);
    return seasonColumns.map(({offset, year}) => {
      const committed =
        offset === 0 ? year0Payroll : getTeamPayrollForOffset(team, offset);
      const signedProCount =
        offset === 0
          ? team.roster.length
          : team.roster.reduce(
              (cnt, p) =>
                cnt + (getPlayerSalaryForOffset(p, offset) !== null ? 1 : 0),
              0,
            );
      const capSpace = round1(budgetM - committed);
      return {
        offset,
        year,
        committed,
        capSpace,
        signedProCount,
      };
    });
  }, [team, seasonColumns, budgetM]);

  return (
    <section
      data-testid="multi-year-payroll-outlook"
      className="rounded-2xl border overflow-hidden shadow-lg"
      style={{
        backgroundColor: THEME.cardBg,
        borderColor: THEME.borderHairline,
      }}>
      {/* Card Header */}
      <div
        className="px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
        style={{
          backgroundColor: THEME.headerBg,
          borderColor: THEME.borderHairline,
        }}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className="text-base sm:text-lg font-extrabold uppercase tracking-tight leading-none"
              style={{
                fontFamily: THEME.fontDisplay,
                color: THEME.inkPrimary,
              }}>
              Multi-Year Payroll Outlook
            </h3>
            <span
              className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold tabular-nums"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: userPal.accentColor,
              }}>
              {baseYear}–{baseYear + 5}
            </span>
          </div>
          <p
            className="text-[11px] mt-0.5 leading-snug"
            style={{color: THEME.inkSecondary}}>
            Tap any player for full profile · Pro commitments count toward{' '}
            <span
              className="font-mono font-semibold"
              style={{color: THEME.inkPrimary}}>
              {budgetM}M CR
            </span>{' '}
            budget
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Compact Org Filter */}
          <div
            className="inline-flex items-center rounded-lg border p-0.5 gap-0.5"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            {(
              [
                {id: 'ALL', label: `All (${allOrgRows.length})`},
                {id: 'PRO', label: `Pro (${proCount})`},
                {id: 'MINORS', label: `Min (${minorCount})`},
              ] as const
            ).map((opt) => {
              const active = scope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`payroll-outlook-filter-${opt.id.toLowerCase()}`}
                  onClick={() => setScope(opt.id)}
                  className="px-2 py-1 min-h-[28px] rounded-md text-[10px] font-mono font-bold transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active ? userPal.badgeBg : 'transparent',
                    color: active
                      ? getContrastText(userPal.badgeBg)
                      : THEME.inkSecondary,
                  }}>
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Subtle Legend Pills */}
          <div className="hidden sm:flex items-center gap-1 text-[9px] font-mono font-bold">
            {(
              [
                {tag: 'FA', title: 'Free Agent Eligible'},
                {tag: 'ARB', title: 'Arbitration Eligible'},
                {tag: 'TC', title: 'Team Control'},
              ] as Array<{tag: PostContractTag; title: string}>
            ).map((item) => (
              <span
                key={item.tag}
                title={item.title}
                className="px-1.5 py-0.5 rounded border"
                style={postContractPillStyle(item.tag)}>
                {item.tag}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Horizontally Scrollable 6-Year Matrix with Sticky Left Player Column & Pinned Summary Footer */}
      <div className="w-full max-w-full max-h-[500px] overflow-auto overscroll-x-contain touch-auto">
        <table className="w-full text-xs tabular-nums border-separate border-spacing-0 whitespace-nowrap">
          <thead className="sticky top-0 z-20">
            <tr
              style={{
                backgroundColor: THEME.surfaceRecessed,
                color: THEME.inkMuted,
              }}>
              <th
                scope="col"
                className="sticky left-0 top-0 z-30 py-2 px-2.5 sm:px-3 text-left font-mono text-[10px] font-bold uppercase tracking-wider border-b border-r w-[152px] min-w-[144px] max-w-[168px] sm:w-[196px] sm:min-w-[184px] sm:max-w-[220px]"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  boxShadow: '2px 0 6px rgba(0, 0, 0, 0.28)',
                }}>
                PLAYER
              </th>
              {seasonColumns.map(({offset, year}) => {
                const isCurrent = offset === 0;
                return (
                  <th
                    key={year}
                    scope="col"
                    className="py-2 px-2.5 text-right font-mono text-[11px] font-bold tracking-wide border-b border-r last:border-r-0 min-w-[82px] sm:min-w-[96px]"
                    style={{
                      backgroundColor: isCurrent
                        ? '#1A2939'
                        : THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: isCurrent
                        ? userPal.accentColor
                        : THEME.inkSecondary,
                      boxShadow: isCurrent
                        ? `inset 0 2px 0 ${userPal.accentColor}`
                        : undefined,
                    }}>
                    <div className="inline-flex items-center justify-end gap-1">
                      <span>{year}</span>
                      {isCurrent && (
                        <span
                          className="text-[8px] px-1 py-px rounded uppercase tracking-wider font-extrabold"
                          style={{
                            backgroundColor: userPal.badgeBg,
                            color: getContrastText(userPal.badgeBg),
                          }}>
                          NOW
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody style={{fontFamily: THEME.fontMono}}>
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="py-6 px-4 text-center text-xs"
                  style={{
                    color: THEME.inkMuted,
                    fontFamily: THEME.fontSans,
                  }}>
                  No players in this roster filter.
                </td>
              </tr>
            ) : (
              visibleRows.map((row, idx) => {
                const rowBg = idx % 2 === 0 ? '#121C27' : '#15202D';
                return (
                  <tr
                    key={row.player.id}
                    className="group transition-colors hover:bg-[#1A2838]"
                    style={{
                      backgroundColor: rowBg,
                    }}>
                    {/* Sticky Opaque Left Player Identity Cell */}
                    <td
                      className={`sticky left-0 z-10 py-1.5 px-2.5 sm:px-3 border-b border-r w-[152px] min-w-[144px] max-w-[168px] sm:w-[196px] sm:min-w-[184px] sm:max-w-[220px] transition-colors ${
                        idx % 2 === 0
                          ? 'bg-[#121C27] group-hover:bg-[#1A2838]'
                          : 'bg-[#15202D] group-hover:bg-[#1A2838]'
                      }`}
                      style={{
                        fontFamily: THEME.fontSans,
                        borderColor: THEME.borderHairline,
                        boxShadow: '2px 0 6px rgba(0, 0, 0, 0.24)',
                      }}>
                      <button
                        type="button"
                        data-testid={`payroll-player-btn-${row.player.id}`}
                        onClick={() =>
                          onOpenPlayerCard?.(row.player, team.id)
                        }
                        className="w-full min-h-[34px] text-left flex flex-col justify-center focus:outline-none group/btn">
                        <span
                          className="text-[12px] font-semibold leading-tight truncate block group-hover/btn:underline"
                          style={{
                            color: row.isMinor ? '#C7D6E5' : THEME.inkPrimary,
                          }}>
                          {row.player.name}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 font-mono text-[9.5px] leading-none">
                          <span
                            className="px-1 py-0.5 rounded border font-bold"
                            style={{
                              backgroundColor: row.isMinor
                                ? '#16222F'
                                : 'rgba(255, 255, 255, 0.05)',
                              borderColor: THEME.borderHairline,
                              color: row.isMinor
                                ? THEME.inkMuted
                                : THEME.inkSecondary,
                            }}>
                            {row.player.position} · {row.levelTag}
                          </span>
                          <span style={{color: THEME.inkMuted}}>
                            OVR {row.player.overall}
                          </span>
                        </span>
                      </button>
                    </td>

                    {/* 6 Season Salary / Expiry Cells (read directly from per-season salarySchedule) */}
                    {seasonColumns.map(({offset, year}) => {
                      const cellSalary = getPlayerSalaryForOffset(
                        row.player,
                        offset,
                      );
                      const isSigned = cellSalary !== null;
                      const isExpiryYear =
                        !isSigned && offset === row.yearsRemaining;
                      const isSteppedExtCell =
                        isSigned &&
                        offset > 0 &&
                        row.currentYearSalary > 0 &&
                        Math.abs(cellSalary - row.currentYearSalary) >= 0.05;
                      const isHighSalary =
                        !row.isMinor && isSigned && cellSalary >= 15;
                      const isMidSalary =
                        !row.isMinor && isSigned && cellSalary >= 5;

                      return (
                        <td
                          key={year}
                          data-testid={`payroll-cell-${row.player.id}-${year}`}
                          className="py-2 px-2.5 text-right border-b border-r last:border-r-0 align-middle"
                          style={{
                            borderColor: THEME.borderHairline,
                            backgroundColor: isSteppedExtCell
                              ? 'rgba(16, 185, 129, 0.055)'
                              : offset === 0
                                ? 'rgba(255, 255, 255, 0.015)'
                                : undefined,
                          }}>
                          {isSigned ? (
                            <span
                              title={
                                isSteppedExtCell
                                  ? `Extension year salary (${year})`
                                  : undefined
                              }
                              className={
                                isHighSalary
                                  ? 'font-bold text-[12px]'
                                  : isMidSalary
                                    ? 'font-semibold text-[11.5px]'
                                    : 'font-medium text-[11px]'
                              }
                              style={{
                                color: row.isMinor
                                  ? '#748BA3'
                                  : isSteppedExtCell
                                    ? '#6EE7B7'
                                    : isHighSalary
                                      ? THEME.inkPrimary
                                      : isMidSalary
                                        ? '#DCE7F2'
                                        : '#A5B8CC',
                              }}>
                              {formatCreditsM(cellSalary)}
                            </span>
                          ) : isExpiryYear ? (
                            <span
                              className="inline-block px-1.5 py-0.5 rounded border text-[9.5px] font-bold tracking-wider uppercase"
                              style={postContractPillStyle(
                                row.postContractTag,
                              )}>
                              {row.postContractTag}
                            </span>
                          ) : (
                            <span
                              aria-hidden="true"
                              className="text-[11px] select-none"
                              style={{color: '#2A3B4E'}}>
                              —
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>

          {/* Pinned 2-Row Summary Footer */}
          <tfoot
            data-testid="multi-year-payroll-footer"
            className="sticky bottom-0 z-20"
            style={{fontFamily: THEME.fontMono}}>
            {/* Row 1: ACTIVE / GUARANTEED PAYROLL */}
            <tr style={{backgroundColor: '#0F1822'}}>
              <td
                className="sticky left-0 z-30 py-2 px-2.5 sm:px-3 text-left whitespace-normal border-r border-b w-[152px] min-w-[144px] max-w-[168px] sm:w-[196px] sm:min-w-[184px] sm:max-w-[220px]"
                style={{
                  backgroundColor: '#0F1822',
                  borderTop: `2px solid ${THEME.borderStrong}`,
                  borderRightColor: THEME.borderHairline,
                  borderBottomColor: THEME.borderHairline,
                  boxShadow: '2px 0 6px rgba(0, 0, 0, 0.35)',
                }}>
                <div
                  className="text-[9.5px] sm:text-[10px] font-extrabold uppercase tracking-wider leading-tight"
                  style={{color: THEME.inkPrimary}}>
                  Active / Guaranteed Payroll
                </div>
                <div
                  className="text-[9px] leading-tight mt-0.5"
                  style={{color: THEME.inkMuted}}>
                  Signed Pro commitments
                </div>
              </td>
              {yearlySummary.map((col) => {
                const isOver = col.committed > budgetM + 0.05;
                return (
                  <td
                    key={col.year}
                    className="py-2 px-2.5 text-right border-r last:border-r-0 border-b align-middle"
                    style={{
                      backgroundColor: col.offset === 0 ? '#13202E' : '#0F1822',
                      borderTop: `2px solid ${THEME.borderStrong}`,
                      borderRightColor: THEME.borderHairline,
                      borderBottomColor: THEME.borderHairline,
                    }}>
                    <div
                      className="text-[11.5px] sm:text-xs font-extrabold"
                      style={{
                        color: isOver ? THEME.crimson : THEME.inkPrimary,
                      }}>
                      {formatCreditsM(col.committed)}
                    </div>
                    <div
                      className="text-[9px] leading-tight mt-0.5"
                      style={{color: THEME.inkMuted}}>
                      {col.signedProCount} Pro
                    </div>
                  </td>
                );
              })}
            </tr>

            {/* Row 2: PROJECTED BUDGET / CAP SPACE */}
            <tr style={{backgroundColor: THEME.headerBg}}>
              <td
                className="sticky left-0 z-30 py-2 px-2.5 sm:px-3 text-left whitespace-normal border-r w-[152px] min-w-[144px] max-w-[168px] sm:w-[196px] sm:min-w-[184px] sm:max-w-[220px]"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: THEME.borderHairline,
                  boxShadow: '2px 0 6px rgba(0, 0, 0, 0.35)',
                }}>
                <div
                  className="text-[9.5px] sm:text-[10px] font-extrabold uppercase tracking-wider leading-tight"
                  style={{color: THEME.inkSecondary}}>
                  Projected Budget / Cap Space
                </div>
                <div
                  className="text-[9px] leading-tight mt-0.5"
                  style={{color: THEME.inkMuted}}>
                  vs. {budgetM}M CR annual cap
                </div>
              </td>
              {yearlySummary.map((col) => {
                const spaceColor =
                  col.capSpace < 0
                    ? THEME.crimson
                    : col.capSpace < 10
                      ? THEME.gold
                      : THEME.emerald;
                return (
                  <td
                    key={col.year}
                    className="py-2 px-2.5 text-right border-r last:border-r-0 align-middle font-extrabold text-[11.5px] sm:text-xs"
                    style={{
                      backgroundColor:
                        col.offset === 0 ? '#111D29' : THEME.headerBg,
                      borderColor: THEME.borderHairline,
                      color: spaceColor,
                    }}>
                    {formatCreditsM(col.capSpace, true)}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

// ============================================================================
// 2. FRONT OFFICE VIEW (DARK SLATE)
// ============================================================================

export type FrontOfficeSection = 'STAFF' | 'CONTRACTS' | 'FINANCES';

type PayrollSortKey =
  | 'budget'
  | 'payroll'
  | 'capRoom'
  | 'cash'
  | 'revenue'
  | 'profit'
  | 'wins';

export function FrontOfficeView({
  season,
  section = 'STAFF',
  onOpenNegotiation,
  onHireStaff,
  onUpgradeStaff,
  onOpenStaffProfile,
  onOpenStaffNegotiation,
  onOpenStaffContractsModal,
  onInspectRoster,
  onOpenPlayerCard,
}: {
  season: SeasonState;
  section?: FrontOfficeSection;
  onOpenNegotiation: (playerId: string, isFreeAgent: boolean) => void;
  onHireStaff: (candidateId: string) => void;
  onUpgradeStaff: (role: StaffRole) => void;
  onOpenStaffProfile: (
    member: StaffMember,
    teamId?: string,
    isMarketCandidate?: boolean,
  ) => void;
  onOpenStaffNegotiation: (role: StaffRole) => void;
  onOpenStaffContractsModal?: () => void;
  onInspectRoster: (teamId: string) => void;
  onOpenPlayerCard?: (player: Player, teamId?: string) => void;
}) {
  const [faRoleFilter, setFaRoleFilter] = useState<
    'ALL' | 'HITTERS' | 'PITCHERS'
  >('ALL');
  const [payrollSort, setPayrollSort] = useState<PayrollSortKey>('payroll');
  const [sortAsc, setSortAsc] = useState(false);
  const [isLeagueLedgerExpanded, setIsLeagueLedgerExpanded] = useState(false);

  const team = season.teams[season.userTeamId];
  const userPal = resolveTeamPalette(team);
  const pulse = season.pulse;

  const teamPayroll = useMemo(() => (team ? getTeamPayroll(team) : 0), [team]);
  const staffPayroll = useMemo(
    () => (team ? getTeamStaffAnnualPayroll(team) : 0),
    [team],
  );
  const staffAlertCount = useMemo(
    () =>
      getExpiredUserStaff(season).length + getVacantUserStaff(season).length,
    [season],
  );
  void staffAlertCount;

  const freeAgentsWithDemands = useMemo(() => {
    if (!team || !pulse) return [];
    return season.freeAgents
      .filter((p) => {
        const isPitcher = p.role === 'SP' || p.role === 'RP' || p.role === 'CL';
        if (faRoleFilter === 'HITTERS') return !isPitcher;
        if (faRoleFilter === 'PITCHERS') return isPitcher;
        return true;
      })
      .map((p) => ({
        player: p,
        demand: computePlayerContractDemand(p, team, pulse, true),
      }))
      .sort((a, b) => b.player.overall - a.player.overall);
  }, [season.freeAgents, team, pulse, faRoleFilter]);

  const leaguePayrollRows = useMemo(() => {
    const rows = season.teamOrder.map((tid) => {
      const t = season.teams[tid];
      const payroll = getTeamPayroll(t);
      const capRoom = round1(t.finances.salaryBudget - payroll);
      const revenue =
        t.finances.gateRevenue + t.finances.concessionsRevenue;
      return {
        team: t,
        payroll,
        budget: t.finances.salaryBudget,
        capRoom,
        cash: t.finances.cashReserve,
        revenue,
        profit: t.finances.netProfit,
        wins: t.wins,
      };
    });
    rows.sort((a, b) => {
      const diff = a[payrollSort] - b[payrollSort];
      return sortAsc ? diff : -diff;
    });
    return rows;
  }, [season.teamOrder, season.teams, payrollSort, sortAsc]);

  if (!team || !pulse) return null;

  const capRoom = round1(team.finances.salaryBudget - teamPayroll);
  const overBudget = capRoom < 0;
  const totalRevenue =
    team.finances.gateRevenue + team.finances.concessionsRevenue;

  const toggleSort = (key: PayrollSortKey) => {
    if (payrollSort === key) {
      setSortAsc((prev) => !prev);
    } else {
      setPayrollSort(key);
      setSortAsc(false);
    }
  };

  if (section === 'STAFF') {
    return (
      <StaffPanel
        season={season}
        onHireStaff={onHireStaff}
        onUpgradeStaff={onUpgradeStaff}
        onOpenStaffProfile={onOpenStaffProfile}
        onOpenStaffNegotiation={onOpenStaffNegotiation}
        onOpenStaffContractsModal={onOpenStaffContractsModal}
      />
    );
  }

  if (section === 'CONTRACTS') {
    return (
      <div data-testid="free-agents-view" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h2
              className="text-2xl font-extrabold uppercase tracking-tight leading-none"
              style={{fontFamily: THEME.fontDisplay, color: THEME.inkPrimary}}>
              FREE AGENTS
            </h2>
            <span
              className="px-2 py-0.5 rounded border text-[11px] font-mono font-bold tabular-nums"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: userPal.accentColor,
              }}>
              {freeAgentsWithDemands.length} Available
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(['ALL', 'HITTERS', 'PITCHERS'] as const).map((f) => (
              <button
                key={f}
                type="button"
                data-testid={`fa-filter-${f.toLowerCase()}`}
                onClick={() => setFaRoleFilter(f)}
                className="px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-bold border transition-colors whitespace-nowrap"
                style={{
                  backgroundColor:
                    faRoleFilter === f ? THEME.emerald : THEME.cardBg,
                  color: faRoleFilter === f ? '#0A1118' : THEME.inkSecondary,
                  borderColor:
                    faRoleFilter === f ? THEME.emerald : THEME.borderHairline,
                }}>
                {f === 'ALL'
                  ? 'All Free Agents'
                  : f === 'HITTERS'
                    ? 'Hitters'
                    : 'Pitchers'}
              </button>
            ))}
          </div>
        </div>

        <HeadScoutBanner
          headScout={team.staff?.headScout}
          contextLabel="Free Agent scouting ratings reflect your Head Scout's precision"
        />

        <div
          className="rounded-2xl border overflow-hidden shadow-lg"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg touch-auto">
            <table
              data-testid="free-agents-table"
              className="w-full text-xs tabular-nums whitespace-nowrap">
              <thead>
                <tr
                  className="border-b"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                    color: THEME.inkMuted,
                  }}>
                  <th
                    className="sticky left-0 z-10 py-1.5 px-2 text-left font-semibold border-r min-w-[144px] max-w-[176px] sm:min-w-[168px] sm:max-w-[216px]"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderRightColor: THEME.borderHairline,
                    }}>
                    FREE AGENT
                  </th>
                  <th className="py-2 px-1.5 text-center font-semibold">OVR</th>
                  <th className="py-2 px-2 text-center font-semibold">
                    DEMAND
                  </th>
                  <th className="py-2 px-2 text-right font-semibold">
                    ASKING DEAL
                  </th>
                  <th className="py-2 px-2.5 sm:px-3 text-right font-semibold">
                    ACTION
                  </th>
                </tr>
              </thead>
              <tbody style={{fontFamily: THEME.fontMono}}>
                {freeAgentsWithDemands.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 px-4 text-center text-xs"
                      style={{
                        color: THEME.inkMuted,
                        fontFamily: THEME.fontSans,
                      }}>
                      No available Free Agents match this filter.
                    </td>
                  </tr>
                ) : (
                  freeAgentsWithDemands.map(({player, demand}) => {
                    const cooldownDays =
                      (player.contract.negotiationCooldownUntilDay ?? -1) -
                      season.currentDayIndex;
                    const onCooldown = cooldownDays > 0;
                    const scouted = getScoutedPlayerView(
                      player,
                      team.staff?.headScout,
                      'EXTERNAL',
                    );
                    const isPitcher =
                      player.role === 'SP' ||
                      player.role === 'RP' ||
                      player.role === 'CL';
                    const arm = isPitcher ? player.throws : player.bats;
                    return (
                      <tr
                        key={player.id}
                        data-testid={`fa-row-${player.id}`}
                        onClick={() => onOpenPlayerCard?.(player)}
                        className="group border-b last:border-b-0 cursor-pointer transition-colors hover:bg-[#182636]"
                        style={{
                          borderColor: THEME.borderHairline,
                          backgroundColor: THEME.cardBg,
                        }}>
                        <td
                          className="sticky left-0 z-10 py-1 px-2 font-semibold whitespace-nowrap border-r min-w-[144px] max-w-[176px] sm:min-w-[168px] sm:max-w-[216px] bg-[#121C27] group-hover:bg-[#182636] transition-colors"
                          style={{
                            fontFamily: THEME.fontSans,
                            borderRightColor: THEME.borderHairline,
                          }}>
                          <button
                            type="button"
                            data-testid={`fa-player-btn-${player.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenPlayerCard?.(player);
                            }}
                            className="w-full max-w-full flex items-center gap-1.5 text-left hover:underline min-w-0">
                            <span className="shrink-0">
                              <PlayerPortrait
                                id={player.id}
                                name={player.name}
                                ethnicity={player.ethnicity}
                                age={player.age}
                                position={player.position}
                                jerseyNumber={player.jerseyNumber}
                                portraitSeed={player.portraitSeed}
                                size="xs"
                              />
                            </span>
                            <div className="min-w-0 flex-1 flex flex-col">
                              <div className="flex items-center gap-1 min-w-0">
                                <span
                                  className="font-bold truncate leading-tight"
                                  style={{color: THEME.inkPrimary}}>
                                  {player.name}
                                </span>
                                <FanSentimentIconBadge
                                  player={player}
                                  size="xs"
                                />
                              </div>
                              <span
                                data-testid={`fa-player-meta-${player.id}`}
                                className="text-[10px] text-[#8BA0B5] leading-tight font-mono font-medium tabular-nums truncate mt-[1px]">
                                {player.position} · {arm} · {player.age}
                              </span>
                            </div>
                          </button>
                        </td>
                        <td className="py-2 px-1.5 text-center font-bold whitespace-nowrap">
                          <span
                            className="inline-block px-1.5 py-0.5 rounded border"
                            style={{
                              backgroundColor:
                                scouted.overall.displayed >= 80
                                  ? THEME.emeraldSoft
                                  : THEME.surfaceRecessed,
                              color:
                                scouted.overall.displayed >= 80
                                  ? THEME.emerald
                                  : THEME.inkPrimary,
                              borderColor:
                                scouted.overall.displayed >= 80
                                  ? THEME.emeraldBorder
                                  : THEME.borderHairline,
                            }}>
                            {scouted.overall.displayed}
                            {scouted.spread > 0 ? ` ±${scouted.spread}` : ''}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-center">
                          <span
                            className="px-1.5 py-0.5 rounded border text-[10px] font-bold"
                            style={demandBadgeStyle(demand.marketDemand)}>
                            {demand.marketDemand}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right whitespace-nowrap font-semibold">
                          {formatSalaryM(demand.askedSalary)} /{' '}
                          {demand.askedYears}y
                        </td>
                        <td className="py-1.5 px-2.5 sm:px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            data-testid={`fa-offer-btn-${player.id}`}
                            disabled={onCooldown}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenNegotiation(player.id, true);
                            }}
                            className="px-2.5 py-1.5 min-h-[34px] rounded-lg text-[11px] font-bold transition-colors disabled:opacity-45"
                            style={{
                              backgroundColor: onCooldown
                                ? THEME.surfaceRecessed
                                : '#EDF4FC',
                              color: onCooldown ? THEME.inkMuted : '#0A1118',
                            }}>
                            {onCooldown ? `Wait ${cooldownDays}d` : 'Make Offer'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <h2
              className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight leading-none"
              style={{fontFamily: THEME.fontDisplay}}>
              {team.city} {team.mascot} — Franchise Finances &amp; Pulse
            </h2>
            <span
              className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold leading-none shrink-0"
              style={marketTierBadgeStyle(team.finances.marketTier)}>
              {team.finances.marketTier} Market
            </span>
          </div>
          <p
            className="text-[11px] mt-0.5 leading-snug"
            style={{color: THEME.inkSecondary}}>
            Monitor operating cash, season revenue &amp; profit, Franchise Pulse
            approval drivers, and 30-team league payrolls.
          </p>
        </div>
      </div>

      {/* 4 Financial Summary Cards */}
      <div
        data-testid="finances-summary-grid"
        className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <div
          className="rounded-xl border py-2 px-2.5 shadow-md flex flex-col gap-0.5 min-w-0"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: overBudget
              ? THEME.crimsonBorder
              : THEME.borderHairline,
          }}>
          <div className="flex items-start justify-between gap-1 min-w-0">
            <div
              className="text-[10px] font-mono font-semibold uppercase tracking-wider leading-tight min-w-0"
              style={{color: THEME.inkMuted}}>
              Active Payroll / Budget
            </div>
            <span
              data-testid="finances-active-pro-count"
              className="px-1.5 py-px rounded border text-[9px] font-mono font-bold tabular-nums leading-tight shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: userPal.accentColor,
              }}>
              {team.roster.length} Pro
            </span>
          </div>
          <div
            data-testid="finances-active-payroll-value"
            className="text-base sm:text-lg font-mono font-bold tabular-nums leading-tight"
            style={{color: overBudget ? THEME.crimson : THEME.inkPrimary}}>
            {formatCreditsM(teamPayroll)}
          </div>
          <div className="text-[11px] font-mono leading-snug text-[#8BA0B5] tabular-nums flex flex-wrap items-baseline gap-x-1">
            <span className="whitespace-nowrap">
              Budget {team.finances.salaryBudget}M CR
            </span>
            <span aria-hidden="true">·</span>
            <span
              className="font-bold whitespace-nowrap"
              style={{color: overBudget ? THEME.crimson : THEME.emerald}}>
              {overBudget
                ? `Over ${formatCreditsM(Math.abs(capRoom))}`
                : `Room ${formatCreditsM(capRoom)}`}
            </span>
          </div>
        </div>

        <div
          className="rounded-xl border py-2 px-2.5 shadow-md flex flex-col gap-0.5 min-w-0"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div
            className="text-[10px] font-mono font-semibold uppercase tracking-wider leading-tight"
            style={{color: THEME.inkMuted}}>
            Operating Cash Reserve
          </div>
          <div
            className="text-base sm:text-lg font-mono font-bold tabular-nums leading-tight"
            style={{
              color:
                team.finances.cashReserve < 5 ? THEME.crimson : THEME.emerald,
            }}>
            {formatCreditsM(team.finances.cashReserve)}
          </div>
          <div className="text-[11px] font-mono leading-snug text-[#8BA0B5] tabular-nums">
            Staff Payroll {formatCreditsM(staffPayroll)}/yr · Upgrades &amp;
            Buyouts
          </div>
        </div>

        <div
          className="rounded-xl border py-2 px-2.5 shadow-md flex flex-col gap-0.5 min-w-0"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div
            className="text-[10px] font-mono font-semibold uppercase tracking-wider leading-tight"
            style={{color: THEME.inkMuted}}>
            Season Revenue (YTD)
          </div>
          <div className="text-base sm:text-lg font-mono font-bold tabular-nums leading-tight">
            {formatCreditsM(totalRevenue)}
          </div>
          <div className="text-[11px] font-mono leading-snug text-[#8BA0B5] tabular-nums flex flex-wrap items-baseline gap-x-1">
            <span className="whitespace-nowrap">
              Gate {formatCreditsM(team.finances.gateRevenue)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">
              Conc {formatCreditsM(team.finances.concessionsRevenue)}
            </span>
          </div>
        </div>

        <div
          className="rounded-xl border py-2 px-2.5 shadow-md flex flex-col gap-0.5 min-w-0"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div
            className="text-[10px] font-mono font-semibold uppercase tracking-wider leading-tight"
            style={{color: THEME.inkMuted}}>
            Season Net Profit / Loss
          </div>
          <div
            className="text-base sm:text-lg font-mono font-bold tabular-nums leading-tight"
            style={{
              color:
                team.finances.netProfit >= 0 ? THEME.emerald : THEME.crimson,
            }}>
            {formatCreditsM(team.finances.netProfit, true)}
          </div>
          <div className="text-[11px] font-mono leading-snug text-[#8BA0B5] tabular-nums truncate">
            Exp{' '}
            {formatCreditsM(
              team.finances.payrollExpense +
                team.finances.facilityUpkeep +
                (team.finances.scoutingSpend ?? 0),
            )}
          </div>
        </div>
      </div>

      {/* Multi-Year Payroll Outlook Matrix (Finances Section) */}
      {section === 'FINANCES' && (
        <MultiYearPayrollOutlookCard
          season={season}
          team={team}
          onOpenPlayerCard={onOpenPlayerCard}
        />
      )}

      {/* Expanded Franchise Pulse & Recent Events Impact Log (Finances Section) */}
      {section === 'FINANCES' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div
            className="lg:col-span-5 rounded-2xl border p-3.5 shadow-lg space-y-3"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider">
                Franchise Pulse Drivers
              </h3>
              <span
                className="text-[10px] font-mono"
                style={{color: THEME.inkMuted}}>
                0–100 Scale
              </span>
            </div>

            {[
              {
                title: 'Fan Confidence',
                val: pulse.fanApproval,
                trend: pulse.fanTrend,
                icon: <Heart size={14} />,
                note: 'Drives home attendance & ticket demand. Moves with wins, streaks, fair ticket pricing, Jumbotron/Plaza upgrades & star signings.',
              },
              {
                title: 'Team Morale',
                val: pulse.teamMorale,
                trend: pulse.moraleTrend,
                icon: <Sparkles size={14} />,
                note: 'Applies a subtle on-field batting & pitching boost. Moves with streaks, fair contract talks, Training Facility & Medical upgrades.',
              },
              {
                title: 'Owner Patience',
                val: pulse.ownerApproval,
                trend: pulse.ownerTrend,
                icon: <Shield size={14} />,
                note: `Mandate: "${pulse.ownerMandate || DEFAULT_OWNER_MANDATE}". Tracks budget discipline (${team.finances.salaryBudget}M CR cap), profit & win pace.`,
              },
            ].map((item) => {
              const col = meterColor(item.val);
              return (
                <div key={item.title} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold flex items-center gap-1.5">
                      <span style={{color: col}}>{item.icon}</span>
                      {item.title}
                    </span>
                    <div className="flex items-center gap-1.5 font-mono font-bold tabular-nums">
                      <span style={{color: col}}>{item.val}/100</span>
                      {item.trend !== 0 && (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor:
                              item.trend > 0
                                ? THEME.emeraldSoft
                                : THEME.crimsonSoft,
                            color:
                              item.trend > 0 ? THEME.emerald : THEME.crimson,
                          }}>
                          {formatTrend(item.trend)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div
                    className="w-full h-2 rounded-full overflow-hidden"
                    style={{backgroundColor: '#1E2E3F'}}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${clampNum(item.val, 0, 100)}%`,
                        backgroundColor: col,
                      }}
                    />
                  </div>
                  <p
                    className="text-[11px] leading-snug"
                    style={{color: THEME.inkSecondary}}>
                    {item.note}
                  </p>
                </div>
              );
            })}
          </div>

          <div
            className="lg:col-span-7 rounded-2xl border overflow-hidden shadow-lg flex flex-col"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <div
              className="px-3.5 py-2.5 border-b flex items-center justify-between"
              style={{
                backgroundColor: THEME.headerBg,
                borderColor: THEME.borderHairline,
              }}>
              <h3 className="text-xs font-bold uppercase tracking-wider">
                Recent Franchise &amp; Approval Events
              </h3>
              <span
                className="text-[10px] font-mono"
                style={{color: THEME.inkMuted}}>
                Latest {pulse.recentEvents.length} entries
              </span>
            </div>
            <div
              className="divide-y divide-[#223142] max-h-[250px] overflow-y-auto touch-auto"
              style={{borderColor: THEME.borderHairline}}>
              {pulse.recentEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="px-3.5 py-2 flex items-start justify-between gap-2 text-xs"
                  style={{borderColor: THEME.borderHairline}}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                      <span
                        className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderHairline,
                          color: userPal.accentColor,
                        }}>
                        {ev.category}
                      </span>
                      <span
                        className="text-[10px] font-mono"
                        style={{color: THEME.inkMuted}}>
                        {formatDateReadable(ev.dateStr)}
                      </span>
                    </div>
                    <p
                      className="leading-snug"
                      style={{color: THEME.inkPrimary}}>
                      {ev.summary}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1 shrink-0 font-mono text-[10px] font-bold">
                    {ev.fanDelta !== 0 && (
                      <span
                        className="px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor:
                            ev.fanDelta > 0
                              ? THEME.emeraldSoft
                              : THEME.crimsonSoft,
                          color:
                            ev.fanDelta > 0 ? THEME.emerald : THEME.crimson,
                        }}>
                        FAN {formatTrend(ev.fanDelta)}
                      </span>
                    )}
                    {ev.moraleDelta !== 0 && (
                      <span
                        className="px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor:
                            ev.moraleDelta > 0
                              ? THEME.emeraldSoft
                              : THEME.crimsonSoft,
                          color:
                            ev.moraleDelta > 0 ? THEME.emerald : THEME.crimson,
                        }}>
                        MOR {formatTrend(ev.moraleDelta)}
                      </span>
                    )}
                    {ev.ownerDelta !== 0 && (
                      <span
                        className="px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor:
                            ev.ownerDelta > 0
                              ? THEME.emeraldSoft
                              : THEME.crimsonSoft,
                          color:
                            ev.ownerDelta > 0 ? THEME.emerald : THEME.crimson,
                        }}>
                        OWN {formatTrend(ev.ownerDelta)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Finances Section: 30-Team League Payroll & Budget Overview */}
      {section === 'FINANCES' && (
        <div
          data-testid="league-financial-ledger-card"
          className="rounded-2xl border overflow-hidden shadow-lg"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div
            data-testid="league-financial-ledger-header"
            onClick={() => setIsLeagueLedgerExpanded((prev) => !prev)}
            className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer select-none transition-colors hover:bg-[#14202D] ${
              isLeagueLedgerExpanded ? 'border-b' : ''
            }`}
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <span className="text-xs font-bold uppercase tracking-wider leading-snug min-w-0">
              30-Team League Payroll, Budgets &amp; Financial Ledger
            </span>
            <button
              type="button"
              data-testid="toggle-league-financial-ledger"
              aria-expanded={isLeagueLedgerExpanded}
              aria-controls="league-financial-ledger-body"
              aria-label={
                isLeagueLedgerExpanded
                  ? 'Collapse 30-team financial ledger'
                  : 'Expand 30-team financial ledger'
              }
              title={
                isLeagueLedgerExpanded
                  ? 'Collapse 30-team financial ledger'
                  : 'Expand 30-team financial ledger'
              }
              onClick={(e) => {
                e.stopPropagation();
                setIsLeagueLedgerExpanded((prev) => !prev);
              }}
              className="w-7 h-7 rounded-lg flex items-center justify-center border border-[#223142] bg-[#16222F] text-[#8BA0B5] hover:text-[#F3F7FB] hover:border-[#344A63] transition-colors shrink-0">
              <ChevronDown
                size={15}
                aria-hidden="true"
                className={`transition-transform duration-200 ${
                  isLeagueLedgerExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
          {isLeagueLedgerExpanded && (
            <div
              id="league-financial-ledger-body"
              data-testid="league-financial-ledger-body">
              <div
                className="px-3.5 py-1.5 border-b text-[11px] font-mono"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkMuted,
                }}>
                Tap column headers to sort · Tap any club for roster
              </div>
              <div className="w-full max-w-full overflow-x-auto overscroll-x-contain touch-auto">
                <table className="w-full text-xs tabular-nums whitespace-nowrap">
                  <thead>
                    <tr
                      className="border-b"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderHairline,
                        color: THEME.inkMuted,
                      }}>
                      <th
                        className="sticky left-0 z-10 py-1.5 px-2.5 text-left font-semibold"
                        style={{backgroundColor: THEME.surfaceRecessed}}>
                        CLUB
                      </th>
                      <th className="py-2 px-2 text-center font-semibold">
                        MARKET
                      </th>
                      {(
                        [
                          {key: 'wins', label: 'W-L'},
                          {key: 'budget', label: 'BUDGET'},
                          {key: 'payroll', label: 'PAYROLL'},
                          {key: 'capRoom', label: 'CAP ROOM'},
                          {key: 'cash', label: 'CASH'},
                          {key: 'revenue', label: 'REV (YTD)'},
                          {key: 'profit', label: 'NET PROFIT'},
                        ] as Array<{key: PayrollSortKey; label: string}>
                      ).map((col) => (
                        <th
                          key={col.key}
                          className="py-2 px-2 text-right font-semibold">
                          <button
                            type="button"
                            onClick={() => toggleSort(col.key)}
                            className="hover:underline inline-flex items-center gap-0.5 font-semibold"
                            style={{
                              color:
                                payrollSort === col.key
                                  ? userPal.accentColor
                                  : THEME.inkMuted,
                            }}>
                            {col.label}
                            {payrollSort === col.key && (sortAsc ? '▴' : '▾')}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody style={{fontFamily: THEME.fontMono}}>
                    {leaguePayrollRows.map((row) => {
                      const isUser = row.team.id === season.userTeamId;
                      return (
                        <tr
                          key={row.team.id}
                          onClick={() => onInspectRoster(row.team.id)}
                          className="border-b last:border-b-0 cursor-pointer hover:bg-[#182636]"
                          style={{
                            borderColor: THEME.borderHairline,
                            backgroundColor: isUser
                              ? userPal.heroTo
                              : THEME.cardBg,
                            boxShadow: isUser
                              ? `inset 3px 0 0 ${userPal.accentColor}`
                              : undefined,
                          }}>
                          <td
                            className="sticky left-0 z-10 py-1.5 px-2.5 whitespace-nowrap font-semibold"
                            style={{
                              fontFamily: THEME.fontSans,
                              backgroundColor: isUser
                                ? userPal.heroTo
                                : THEME.cardBg,
                            }}>
                            <div className="flex items-center gap-2">
                              <SquareClubBadge team={row.team} size="xs" />
                              <span>
                                {row.team.city} {row.team.mascot}
                              </span>
                              <span
                                className="text-[10px] font-mono"
                                style={{color: THEME.inkMuted}}>
                                {row.team.code}
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-2 text-center">
                            <span
                              className="px-1.5 py-0.5 rounded border text-[10px] font-bold"
                              style={marketTierBadgeStyle(
                                row.team.finances.marketTier,
                              )}>
                              {row.team.finances.marketTier}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap">
                            {row.team.wins}-{row.team.losses}
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap">
                            {row.budget.toFixed(1)}M CR
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap font-bold">
                            {row.payroll.toFixed(1)}M CR
                          </td>
                          <td
                            className="py-2 px-2 text-right whitespace-nowrap font-bold"
                            style={{
                              color:
                                row.capRoom < 0 ? THEME.crimson : THEME.emerald,
                            }}>
                            {formatCreditsM(row.capRoom, true)}
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap">
                            {formatCreditsM(row.cash)}
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap">
                            {formatCreditsM(row.revenue)}
                          </td>
                          <td
                            className="py-2 px-2 text-right whitespace-nowrap font-bold"
                            style={{
                              color:
                                row.profit >= 0 ? THEME.emerald : THEME.crimson,
                            }}>
                            {formatCreditsM(row.profit, true)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. BALLPARK MANAGEMENT VIEW (DARK SLATE)
// ============================================================================

export function BallparkView({
  season,
  onUpdateTicketPrice,
  onUpgradeFacility,
}: {
  season: SeasonState;
  onUpdateTicketPrice: (priceCr: number) => void;
  onUpgradeFacility: (key: FacilityKey) => void;
}) {
  const [recentlyUpgradedKey, setRecentlyUpgradedKey] =
    useState<FacilityKey | null>(null);
  const team = season.teams[season.userTeamId];
  const pulse = season.pulse;
  if (!team || !pulse) return null;

  const userPal = resolveTeamPalette(team);
  const bp = team.ballparkState;
  const seatingLvl = clampNum(bp.facilities?.seating ?? 1, 1, MAX_FACILITY_LEVEL);
  const capacity = getBallparkCapacity(bp);
  const quality = getBallparkQualityRating(bp);
  const annualUpkeep = getAnnualFacilityUpkeepM(bp);
  const avgAttendance =
    bp.homeGamesPlayed > 0
      ? Math.round(bp.totalAttendance / bp.homeGamesPlayed)
      : 0;
  const ownerMandate = pulse.ownerMandate || DEFAULT_OWNER_MANDATE;

  const proj = projectBallparkAttendance(
    team,
    pulse.fanApproval,
    undefined,
    season.currentDayIndex,
    pulse.departureDemandPenaltyUntilDay,
  );

  const handleTriggerUpgrade = (key: FacilityKey) => {
    onUpgradeFacility(key);
    setRecentlyUpgradedKey(key);
    window.setTimeout(() => {
      setRecentlyUpgradedKey((prev) => (prev === key ? null : prev));
    }, 1150);
  };

  const presets = [
    {
      label: 'Fan Friendly',
      price: Math.max(15, proj.fairPrice - 8),
      sub: 'Max fill · +Fan Confidence',
    },
    {
      label: 'Balanced',
      price: proj.fairPrice,
      sub: 'Optimal gate & sentiment',
    },
    {
      label: 'Premium',
      price: Math.min(95, proj.fairPrice + 10),
      sub: 'Higher margin · -Confidence risk',
    },
  ];

  const pressureBadgeStyle: React.CSSProperties =
    proj.fanPressureTone === 'emerald'
      ? {
          backgroundColor: THEME.emeraldSoft,
          color: THEME.emerald,
          borderColor: THEME.emeraldBorder,
        }
      : proj.fanPressureTone === 'crimson'
        ? {
            backgroundColor: THEME.crimsonSoft,
            color: THEME.crimson,
            borderColor: THEME.crimsonBorder,
          }
        : proj.fanPressureTone === 'amber'
          ? {
              backgroundColor: THEME.goldSoft,
              color: THEME.gold,
              borderColor: THEME.goldBorder,
            }
          : {
              backgroundColor: THEME.surfaceRecessed,
              color: THEME.inkSecondary,
              borderColor: THEME.borderHairline,
            };

  const getFacilityStatDetails = (
    key: FacilityKey,
    lvl: number,
  ): {currentLine: string; nextLine: string | null} => {
    const isMax = lvl >= MAX_FACILITY_LEVEL;
    const nextLvl = Math.min(MAX_FACILITY_LEVEL, lvl + 1);
    const nextStage = getFacilityStageTitle(key, nextLvl);

    if (key === 'seating') {
      const curCap = getCapacityForSeatingLevel(lvl);
      const nextCap = getCapacityForSeatingLevel(nextLvl);
      const delta = nextCap - curCap;
      return {
        currentLine: `Capacity: ${formatAttendance(curCap)} seats · +${(lvl - 1) * 4}% suite yield`,
        nextLine: isMax
          ? null
          : `→ ${formatAttendance(nextCap)} seats (+${formatAttendance(delta)}) · ${nextStage}`,
      };
    }
    if (key === 'scoreboard') {
      return {
        currentLine: `Fan Appeal +${(lvl - 1) * 5}% draw · +${(lvl - 1) * 14}% win buzz`,
        nextLine: isMax
          ? null
          : `→ +${(nextLvl - 1) * 5}% draw & faster Fan Confidence · ${nextStage}`,
      };
    }
    if (key === 'training') {
      return {
        currentLine: `Dev Boost +${(lvl - 1) * 15}% PLB/MiLB · +${Math.round((lvl - 1) * 1.2)}% edge`,
        nextLine: isMax
          ? null
          : `→ +${(nextLvl - 1) * 15}% player & prospect growth · ${nextStage}`,
      };
    }
    if (key === 'concessions') {
      const curCr = (12.0 + (lvl - 1) * 3.5).toFixed(1);
      const nextCr = (12.0 + (nextLvl - 1) * 3.5).toFixed(1);
      return {
        currentLine: `Concessions ${curCr} CR / fan · +${(lvl - 1) * 4} Fan boost`,
        nextLine: isMax
          ? null
          : `→ ${nextCr} CR / fan (+3.5 CR) & +4 Fan Confidence · ${nextStage}`,
      };
    }
    // medical
    return {
      currentLine: `Injury Risk -${(lvl - 1) * 10}% · IL Speed +${(lvl - 1) * 8}% · Fatigue -${(lvl - 1) * 5}%`,
      nextLine: isMax
        ? null
        : `→ -${(nextLvl - 1) * 10}% injury risk & +${(nextLvl - 1) * 8}% IL recovery · ${nextStage}`,
    };
  };

  return (
    <div className="space-y-4">
      {/* Ballpark Summary Header + Owner Mandate Banner */}
      <div
        data-testid="ballpark-summary-card"
        className="rounded-2xl border p-3.5 sm:p-4 shadow-lg space-y-2.5"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center shrink-0"
            style={{
              backgroundColor: THEME.emeraldSoft,
              borderColor: THEME.emeraldBorder,
              color: THEME.emerald,
            }}>
            <Home size={20} />
          </div>
          <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2
              className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight leading-none truncate"
              style={{fontFamily: THEME.fontDisplay}}>
              {bp.name}
            </h2>
            <span
              className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold"
              style={marketTierBadgeStyle(team.finances.marketTier)}>
              {team.finances.marketTier} Market
            </span>
            <span
              className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.emerald,
              }}>
              Quality {quality}/100
            </span>
          </div>
        </div>

        <div
          data-testid="ballpark-summary-stats-row"
          className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs tabular-nums leading-snug"
          style={{color: THEME.inkSecondary}}>
          <span className="whitespace-nowrap">
            Capacity:{' '}
            <strong
              className="font-mono font-semibold"
              style={{color: THEME.inkPrimary}}>
              {capacity.toLocaleString()}
            </strong>
          </span>
          <span aria-hidden="true" style={{color: THEME.inkMuted}}>
            ·
          </span>
          <span className="whitespace-nowrap">
            Home Games:{' '}
            <strong
              className="font-mono font-semibold"
              style={{color: THEME.inkPrimary}}>
              {bp.homeGamesPlayed}
            </strong>
          </span>
          <span aria-hidden="true" style={{color: THEME.inkMuted}}>
            ·
          </span>
          <span className="whitespace-nowrap">
            Upkeep:{' '}
            <strong
              className="font-mono font-semibold"
              style={{color: THEME.inkPrimary}}>
              {formatCreditsM(annualUpkeep)}
            </strong>
          </span>
        </div>

        {/* Compact Owner Mandate Bar */}
        <div
          className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.goldBorder,
          }}>
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider shrink-0"
              style={{
                backgroundColor: THEME.goldSoft,
                color: THEME.gold,
              }}>
              Owner Mandate
            </span>
            <span
              className="font-semibold truncate"
              style={{color: THEME.inkPrimary}}>
              &ldquo;{ownerMandate}&rdquo;
            </span>
          </div>
          <span
            className="text-[11px] font-mono shrink-0"
            style={{color: THEME.inkSecondary}}>
            Fans <strong style={{color: meterColor(pulse.fanApproval)}}>{pulse.fanApproval}%</strong> · Owner{' '}
            <strong style={{color: meterColor(pulse.ownerApproval)}}>{pulse.ownerApproval}%</strong>
          </span>
        </div>
      </div>

      {/* =====================================================================
          5 CUSTOM-DRAWN EVOLVING BALLPARK & FACILITY UPGRADE CARDS (LEVELS 1-6)
          ===================================================================== */}
      <section className="space-y-3 min-w-0" data-testid="ballpark-facilities-grid">
        <div
          className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-1.5"
          style={{borderColor: THEME.borderHairline}}>
          <div>
            <h3
              className="text-lg sm:text-xl font-extrabold uppercase tracking-tight"
              style={{fontFamily: THEME.fontDisplay}}>
              Ballpark Expansion &amp; Facility Upgrades (Levels 1–{MAX_FACILITY_LEVEL})
            </h3>
            <p className="text-xs" style={{color: THEME.inkSecondary}}>
              Expand seating from 20,000 to 80,000 seats and evolve all 5 stadium
              structures across 6 visual tiers in Franchise Credits (CR).
            </p>
          </div>
          <span
            className="text-xs font-mono font-bold tabular-nums"
            style={{color: THEME.emerald}}>
            Cash Reserve: {formatCreditsM(team.finances.cashReserve)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {STADIUM_FACILITIES.map((spec) => {
            const lvl = clampNum(
              bp.facilities?.[spec.key] ?? 1,
              1,
              MAX_FACILITY_LEVEL,
            );
            const stageTitle = getFacilityStageTitle(spec.key, lvl);
            const nextCost = getFacilityUpgradeCostM(spec.key, lvl);
            const isMax = lvl >= MAX_FACILITY_LEVEL || nextCost === null;
            const canAfford =
              !isMax && nextCost !== null && team.finances.cashReserve >= nextCost;
            const details = getFacilityStatDetails(spec.key, lvl);

            return (
              <article
                key={spec.key}
                data-testid={`facility-card-${spec.key}`}
                className="rounded-2xl border p-3.5 sm:p-4 shadow-lg flex flex-col justify-between gap-3 min-w-0 transition-colors"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor:
                    recentlyUpgradedKey === spec.key
                      ? userPal.accentColor
                      : isMax
                        ? THEME.goldBorder
                        : THEME.borderHairline,
                }}>
                <div className="space-y-2.5 min-w-0">
                  {/* 1. Card Top Header: Name + Stage Title on left, Level X/6 pill on right */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm sm:text-base font-extrabold leading-tight truncate">
                        {spec.name}
                      </h4>
                      <div
                        className="text-xs font-semibold truncate mt-0.5"
                        style={{color: userPal.accentColor}}>
                        {stageTitle}
                      </div>
                    </div>
                    <span
                      className="px-2 py-0.5 rounded-lg border font-mono text-[11px] font-extrabold shrink-0 whitespace-nowrap"
                      style={{
                        backgroundColor: isMax
                          ? THEME.goldSoft
                          : THEME.emeraldSoft,
                        borderColor: isMax
                          ? THEME.goldBorder
                          : THEME.emeraldBorder,
                        color: isMax ? THEME.gold : THEME.emerald,
                      }}>
                      {isMax
                        ? `MAX · ${lvl}/${MAX_FACILITY_LEVEL}`
                        : `Level ${lvl}/${MAX_FACILITY_LEVEL}`}
                    </span>
                  </div>

                  {/* 2. Bespoke 2D Evolving Miniature Architectural Illustration */}
                  <BallparkMiniature
                    facilityKey={spec.key}
                    level={lvl}
                    primaryColor={userPal.primaryColor}
                    secondaryColor={userPal.secondaryColor}
                    accentColor={userPal.accentColor}
                    clubCode={team.code}
                    justUpgraded={recentlyUpgradedKey === spec.key}
                  />

                  {/* 6-Tier Progress Bar */}
                  <div className="grid grid-cols-6 gap-1">
                    {[1, 2, 3, 4, 5, 6].map((step) => (
                      <div
                        key={step}
                        className="h-1.5 rounded-full transition-colors"
                        style={{
                          backgroundColor:
                            step <= lvl
                              ? isMax
                                ? THEME.gold
                                : THEME.emerald
                              : '#1E2E3F',
                        }}
                      />
                    ))}
                  </div>

                  {/* 3. Exact Current Bonus & Next Tier Preview */}
                  <div
                    className="rounded-xl border p-2.5 space-y-1.5 text-[11px] font-mono"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div className="leading-snug" style={{color: THEME.emerald}}>
                      <span
                        className="text-[10px] uppercase tracking-wider mr-1.5"
                        style={{color: THEME.inkMuted}}>
                        CURRENT
                      </span>
                      <span className="font-bold">{details.currentLine}</span>
                    </div>
                    {details.nextLine ? (
                      <div
                        className="pt-1.5 border-t leading-snug"
                        style={{
                          borderColor: THEME.borderHairline,
                          color: THEME.inkPrimary,
                        }}>
                        <span
                          className="text-[10px] uppercase tracking-wider mr-1.5"
                          style={{color: userPal.accentColor}}>
                          NEXT LV.{lvl + 1}
                        </span>
                        <span>{details.nextLine}</span>
                      </div>
                    ) : (
                      <div
                        className="pt-1.5 border-t leading-snug font-bold"
                        style={{
                          borderColor: THEME.borderHairline,
                          color: THEME.gold,
                        }}>
                        ★ Maximum Tier Completed — Pinnacle Franchise Standard
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. Footer Row: Upkeep + Exact Cost in CR & Upgrade Button */}
                <div
                  className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2"
                  style={{borderColor: THEME.borderHairline}}>
                  <div className="text-[11px] font-mono leading-tight">
                    <div style={{color: THEME.inkMuted}}>
                      Upkeep {(lvl * spec.upkeepPerLevelM).toFixed(1)}M CR/yr
                    </div>
                    {!isMax && nextCost !== null && (
                      <div
                        className="font-bold mt-0.5"
                        style={{
                          color: canAfford ? THEME.inkPrimary : THEME.crimson,
                        }}>
                        Cost: {formatCreditsM(nextCost)}
                      </div>
                    )}
                  </div>

                  {isMax ? (
                    <span
                      className="px-3 py-1.5 rounded-xl text-xs font-mono font-extrabold border shrink-0"
                      style={{
                        backgroundColor: THEME.goldSoft,
                        color: THEME.gold,
                        borderColor: THEME.goldBorder,
                      }}>
                      MAXED
                    </span>
                  ) : (
                    <button
                      type="button"
                      data-testid={`upgrade-facility-${spec.key}`}
                      disabled={!canAfford}
                      onClick={() => handleTriggerUpgrade(spec.key)}
                      className="px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-extrabold transition-colors disabled:opacity-45 flex items-center gap-1.5 shrink-0"
                      style={{
                        backgroundColor: canAfford
                          ? THEME.emerald
                          : THEME.surfaceRecessed,
                        color: canAfford ? '#0A1118' : THEME.inkMuted,
                        border: canAfford
                          ? 'none'
                          : `1px solid ${THEME.borderHairline}`,
                      }}>
                      <Zap size={13} />
                      <span>
                        {canAfford
                          ? `Upgrade · ${formatCreditsM(nextCost)}`
                          : `Need ${formatCreditsM(nextCost)}`}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          TICKET PRICING & SEASON FINANCIAL LEDGER (2-COLUMN LANDSCAPE SPLIT)
          ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        <section
          className="lg:col-span-7 rounded-2xl border p-3.5 sm:p-4 shadow-lg space-y-3 min-w-0"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3
                className="text-lg font-extrabold uppercase tracking-tight"
                style={{fontFamily: THEME.fontDisplay}}>
                Dynamic Ticket Pricing
              </h3>
              <p className="text-xs" style={{color: THEME.inkSecondary}}>
                Fair market value today:{' '}
                <strong
                  className="font-mono"
                  style={{color: THEME.inkPrimary}}>
                  {formatTicketCr(proj.fairPrice)}
                </strong>{' '}
                (scales with win %, Fan Confidence &amp; stadium quality)
              </p>
            </div>
            <span
              className="px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold"
              style={pressureBadgeStyle}>
              {proj.fanPressureLabel}
            </span>
          </div>

          <div
            className="rounded-xl border p-3.5 space-y-3"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold uppercase tracking-wider">
                Average Ticket Price
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateTicketPrice(bp.ticketPrice - 1)}
                  className="w-9 h-9 rounded-lg border font-bold text-base hover:bg-[#1C2C3D]"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  −
                </button>
                <span className="min-w-[76px] text-center text-lg font-mono font-bold tabular-nums">
                  {formatTicketCr(bp.ticketPrice)}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateTicketPrice(bp.ticketPrice + 1)}
                  className="w-9 h-9 rounded-lg border font-bold text-base hover:bg-[#1C2C3D]"
                  style={{
                    backgroundColor: THEME.cardBg,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}>
                  +
                </button>
              </div>
            </div>

            <input
              type="range"
              aria-label="Average Ticket Price in CR"
              min={15}
              max={95}
              step={1}
              value={bp.ticketPrice}
              onChange={(e) => onUpdateTicketPrice(Number(e.target.value))}
              className="w-full accent-[#10B981] cursor-pointer"
            />
            <div
              className="flex justify-between text-[10px] font-mono"
              style={{color: THEME.inkMuted}}>
              <span>15 CR</span>
              <span>Fair: {proj.fairPrice} CR</span>
              <span>95 CR</span>
            </div>

            <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-1.5 pt-1">
              {presets.map((pr) => {
                const isActive = Math.abs(bp.ticketPrice - pr.price) <= 1;
                return (
                  <button
                    key={pr.label}
                    type="button"
                    onClick={() => onUpdateTicketPrice(pr.price)}
                    className="p-2 min-h-[46px] rounded-xl border text-left transition-colors"
                    style={{
                      backgroundColor: isActive
                        ? userPal.badgeBg
                        : THEME.cardBg,
                      color: isActive
                        ? getContrastText(userPal.badgeBg)
                        : THEME.inkPrimary,
                      borderColor: isActive
                        ? userPal.accentColor
                        : THEME.borderHairline,
                    }}>
                    <div className="flex items-center justify-between gap-1 text-xs font-bold">
                      <span>{pr.label}</span>
                      <span className="font-mono">{pr.price} CR</span>
                    </div>
                    <div
                      className="text-[10px] mt-0.5 truncate"
                      style={{
                        color: isActive
                          ? getContrastText(userPal.badgeBg)
                          : THEME.inkMuted,
                        opacity: isActive ? 0.85 : 1,
                      }}>
                      {pr.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              {
                label: 'Proj. Crowd',
                val: formatAttendance(proj.projectedAttendance),
                sub: `${proj.fillPct}% of ${formatAttendance(capacity)}`,
                subCol: THEME.emerald,
              },
              {
                label: 'Est. Gate / Gm',
                val: formatCreditsM(proj.perGameGateM),
                sub: `Seating Lv.${seatingLvl}/${MAX_FACILITY_LEVEL}`,
                subCol: THEME.inkMuted,
              },
              {
                label: 'Concessions / Gm',
                val: formatCreditsM(proj.perGameConcessionsM),
                sub: `${proj.perFanConcessionsCr.toFixed(1)} CR / fan`,
                subCol: THEME.inkMuted,
              },
              {
                label: 'Season Avg Draw',
                val: avgAttendance > 0 ? formatAttendance(avgAttendance) : '—',
                sub: `${bp.homeGamesPlayed} home gms`,
                subCol: THEME.inkMuted,
              },
            ].map((tile) => (
              <div
                key={tile.label}
                className="rounded-xl border p-2.5"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                <div
                  className="text-[10px] font-mono uppercase"
                  style={{color: THEME.inkMuted}}>
                  {tile.label}
                </div>
                <div className="text-sm font-mono font-bold tabular-nums mt-0.5">
                  {tile.val}
                </div>
                <div
                  className="text-[10px] font-mono truncate"
                  style={{color: tile.subCol}}>
                  {tile.sub}
                </div>
              </div>
            ))}
          </div>

          {/* Live Fan Favorites Attendance & Merchandise (CR) Boost Summary */}
          <div
            data-testid="ballpark-fan-favorites-boost"
            className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
            style={{
              backgroundColor:
                proj.departurePenaltyActive
                  ? THEME.crimsonSoft
                  : proj.fanFavoriteCount > 0
                    ? THEME.emeraldSoft
                    : THEME.surfaceRecessed,
              borderColor:
                proj.departurePenaltyActive
                  ? THEME.crimsonBorder
                  : proj.fanFavoriteCount > 0
                    ? THEME.emeraldBorder
                    : THEME.borderHairline,
            }}>
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <Heart
                size={13}
                color={
                  proj.departurePenaltyActive
                    ? THEME.crimson
                    : proj.fanFavoriteCount > 0
                      ? '#FDA4AF'
                      : THEME.inkMuted
                }
                fill={proj.fanFavoriteCount > 0 ? '#FDA4AF' : 'none'}
                className="shrink-0"
              />
              <span
                className="font-bold uppercase tracking-wider text-[10px]"
                style={{
                  color: proj.departurePenaltyActive
                    ? THEME.crimson
                    : proj.fanFavoriteCount > 0
                      ? THEME.emerald
                      : THEME.inkSecondary,
                }}>
                Fan Favorites Boost:
              </span>
              <span className="text-[#F3F7FB]">
                {proj.fanFavoriteCount}{' '}
                {proj.fanFavoriteCount === 1 ? 'Beloved Star' : 'Beloved Stars'}
                {proj.publicEnemyCount > 0
                  ? ` · ${proj.publicEnemyCount} Booed`
                  : ''}
                {proj.departurePenaltyActive ? ' · Beloved Departure Dip (-8%)' : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-bold tabular-nums shrink-0 text-[11px]">
              <span
                style={{
                  color:
                    proj.sentimentAttendancePct >= 0
                      ? THEME.emerald
                      : THEME.crimson,
                }}>
                {proj.sentimentAttendancePct >= 0 ? '+' : ''}
                {proj.sentimentAttendancePct}% Draw
              </span>
              <span style={{color: THEME.inkMuted}}>·</span>
              <span
                style={{
                  color:
                    proj.sentimentMerchCrPerFan >= 0
                      ? THEME.emerald
                      : THEME.crimson,
                }}>
                {proj.sentimentMerchCrPerFan >= 0 ? '+' : ''}
                {proj.sentimentMerchCrPerFan.toFixed(1)} CR/fan Merch
              </span>
            </div>
          </div>
        </section>

        {/* Ballpark Financial Ledger */}
        <section
          className="lg:col-span-5 rounded-2xl border overflow-hidden shadow-lg flex flex-col min-w-0"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div
            className="px-4 py-2.5 border-b flex items-center justify-between"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <h3 className="text-sm font-bold uppercase tracking-wider">
              Season Financial Ledger
            </h3>
            <span
              className="text-[10px] font-mono"
              style={{color: THEME.inkMuted}}>
              Franchise Credits (CR)
            </span>
          </div>
          <div className="p-4 space-y-2 text-xs font-mono tabular-nums flex-1">
            {[
              {
                label: 'Gate Ticket Revenue',
                val: team.finances.gateRevenue,
                positive: true,
              },
              {
                label: 'Concessions & Fan Plaza',
                val: team.finances.concessionsRevenue,
                positive: true,
              },
              {
                label: 'Prorated Player & Staff Payroll',
                val: -team.finances.payrollExpense,
                positive: false,
              },
              {
                label: 'Facility Upkeep & Ops',
                val: -team.finances.facilityUpkeep,
                positive: false,
              },
              ...((team.finances.scoutingSpend ?? 0) > 0
                ? [
                    {
                      label: 'Draft Scouting & 1-on-1 Interviews',
                      val: -(team.finances.scoutingSpend ?? 0),
                      positive: false,
                    },
                  ]
                : []),
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between py-1.5 border-b"
                style={{borderColor: THEME.borderHairline}}>
                <span
                  style={{fontFamily: THEME.fontSans, color: THEME.inkSecondary}}>
                  {row.label}
                </span>
                <span
                  className="font-bold"
                  style={{
                    color: row.positive ? THEME.emerald : THEME.crimson,
                  }}>
                  {formatCreditsM(row.val, true)}
                </span>
              </div>
            ))}

            <div className="flex items-center justify-between pt-2 text-sm">
              <span
                className="font-bold"
                style={{fontFamily: THEME.fontSans, color: THEME.inkPrimary}}>
                Operating Net Profit
              </span>
              <span
                className="font-bold"
                style={{
                  color:
                    team.finances.netProfit >= 0
                      ? THEME.emerald
                      : THEME.crimson,
                }}>
                {formatCreditsM(team.finances.netProfit, true)}
              </span>
            </div>

            <div
              className="flex items-center justify-between pt-2 border-t border-dashed text-[11px]"
              style={{borderColor: THEME.borderHairline}}>
              <span style={{fontFamily: THEME.fontSans, color: THEME.inkMuted}}>
                Capital Upgrades Invested (Season)
              </span>
              <span style={{color: THEME.inkSecondary}}>
                {formatCreditsM(team.finances.upgradeSpend)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Recent Home Attendance Cards */}
      <section
        className="rounded-2xl border overflow-hidden shadow-lg"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-4 py-2.5 border-b flex items-center justify-between"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <h3 className="text-xs font-bold uppercase tracking-wider">
            Recent Home Attendance &amp; Gate Log
          </h3>
          <span
            className="text-[10px] font-mono"
            style={{color: THEME.inkMuted}}>
            {bp.recentHomeGames.length} most recent home games
          </span>
        </div>
        {bp.recentHomeGames.length === 0 ? (
          <div
            className="p-5 text-center text-xs"
            style={{color: THEME.inkMuted}}>
            Simulate or play a home game at {bp.name} to populate live
            attendance and gate receipts.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 p-3">
            {bp.recentHomeGames.slice(0, 8).map((rec) => {
              const fill = Math.round(
                (rec.attendance / Math.max(1, rec.capacity)) * 100,
              );
              return (
                <div
                  key={`${rec.dayIndex}-${rec.opponentCode}`}
                  className="rounded-xl border p-2.5 space-y-1 text-xs"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono font-bold">
                      vs {rec.opponentCode}
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold"
                      style={{
                        backgroundColor: rec.won
                          ? THEME.emeraldSoft
                          : THEME.crimsonSoft,
                        color: rec.won ? THEME.emerald : THEME.crimson,
                      }}>
                      {rec.won ? 'WIN' : 'LOSS'}
                    </span>
                  </div>
                  <div
                    className="text-[10px] font-mono"
                    style={{color: THEME.inkMuted}}>
                    {formatDateReadable(rec.dateStr)} · Ticket{' '}
                    {formatTicketCr(rec.ticketPrice)}
                  </div>
                  <div className="flex items-baseline justify-between font-mono tabular-nums pt-0.5">
                    <span className="font-bold">
                      {formatAttendance(rec.attendance)}
                    </span>
                    <span style={{color: THEME.emerald}}>{fill}% full</span>
                  </div>
                  <div
                    className="text-[10px] font-mono tabular-nums"
                    style={{color: THEME.inkSecondary}}>
                    Gate {formatCreditsM(rec.gateRev)} · Conc{' '}
                    {formatCreditsM(rec.concessionsRev)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
