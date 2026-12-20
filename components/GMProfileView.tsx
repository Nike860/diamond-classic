import {ArrowLeft, Clock, Shield, Sparkles, Star, Trophy} from 'lucide-react';
import React from 'react';
import {formatPct} from '../baseballEngine';
import type {GMPerceptionLogEntry, SeasonState} from '../baseballTypes';
import {resolveTeamPalette, THEME} from '../constants';
import {getGMReputationBadgeSpec} from '../dilemmaEngine';
import {
  computeGMCareerTotals,
  CONTRACT_BREAKER_PERCEPTION_PENALTY,
  formatGmEarningsM,
  formatGmSalaryCr,
  getPerceptionTierSpec,
  GM_PERCEPTION_TIERS,
  INITIAL_GM_SALARY_CR,
  LOYALTY_COMPLETION_BONUS,
} from '../gmCareerEngine';
import {getTradeGradeBadgeStyle} from '../tradeEngine';
import {HexClubCrest} from './ClubBadges';

function formatCompactAnnualRate(salaryCr: number): string {
  const safe = Number.isFinite(salaryCr)
    ? Math.max(0, salaryCr)
    : INITIAL_GM_SALARY_CR;
  if (safe < 1_000_000) {
    return `${Math.round(safe / 1_000)}K/yr`;
  }
  const m = safe / 1_000_000;
  const formatted = Number.isInteger(m * 10) ? m.toFixed(1) : m.toFixed(2);
  return `${formatted}M/yr`;
}

function getPerceptionLogBadgeStyle(entry: GMPerceptionLogEntry): {
  label: string;
  bg: string;
  border: string;
  color: string;
} {
  if (entry.tradeGrade) {
    const gs = getTradeGradeBadgeStyle(entry.tradeGrade);
    return {
      label: entry.badgeLabel || `TRADE GRADE: ${entry.tradeGrade}`,
      bg: gs.bg,
      border: gs.border,
      color: gs.color,
    };
  }
  const cat = entry.category;
  if (cat === 'WL_RECORD' || cat === 'SEASON_FINISH') {
    const isPos = entry.delta > 0;
    const isNeg = entry.delta < 0;
    return {
      label: entry.badgeLabel || 'W-L RECORD',
      bg: isPos
        ? THEME.emeraldSoft
        : isNeg
          ? THEME.crimsonSoft
          : THEME.goldSoft,
      border: isPos
        ? THEME.emeraldBorder
        : isNeg
          ? THEME.crimsonBorder
          : THEME.goldBorder,
      color: isPos ? THEME.emerald : isNeg ? THEME.crimson : THEME.gold,
    };
  }
  if (cat === 'POSTSEASON') {
    return {
      label: entry.badgeLabel || 'POSTSEASON',
      bg: THEME.goldSoft,
      border: THEME.goldBorder,
      color: THEME.gold,
    };
  }
  if (cat === 'STREAK') {
    const isWin = entry.delta > 0;
    return {
      label: entry.badgeLabel || (isWin ? 'WIN STREAK' : 'LOSING SKID'),
      bg: isWin ? THEME.emeraldSoft : THEME.crimsonSoft,
      border: isWin ? THEME.emeraldBorder : THEME.crimsonBorder,
      color: isWin ? THEME.emerald : THEME.crimson,
    };
  }
  if (cat === 'CONTRACT') {
    const isNeg = entry.delta < 0;
    return {
      label: entry.badgeLabel || (isNeg ? 'BREAKER' : 'LOYALTY'),
      bg: isNeg ? THEME.crimsonSoft : THEME.emeraldSoft,
      border: isNeg ? THEME.crimsonBorder : THEME.emeraldBorder,
      color: isNeg ? THEME.crimson : THEME.emerald,
    };
  }
  if (cat === 'DILEMMA' || cat === 'MEDIA') {
    return {
      label: entry.badgeLabel || cat,
      bg: THEME.infoBg,
      border: THEME.infoBorder,
      color: THEME.infoText,
    };
  }
  if (cat === 'INIT' || entry.reason.toLowerCase().includes('hired as first-time')) {
    return {
      label: 'INIT',
      bg: 'rgba(148, 163, 184, 0.14)',
      border: 'rgba(148, 163, 184, 0.36)',
      color: '#CBD5E1',
    };
  }
  return {
    label: entry.badgeLabel || 'CAREER',
    bg: THEME.surfaceRecessed,
    border: THEME.borderHairline,
    color: THEME.inkSecondary,
  };
}

export function GMProfileView({
  season,
  onBackToClubhouse,
  onOpenOffseasonOffers,
}: {
  season: SeasonState;
  onBackToClubhouse: () => void;
  onOpenOffseasonOffers?: () => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  const gm = season.gmProfile;
  if (!userTeam || !gm) return null;

  const pal = resolveTeamPalette(userTeam);
  const tierSpec = getPerceptionTierSpec(gm.perception);
  const totals = computeGMCareerTotals(season);
  const repBadge = getGMReputationBadgeSpec(
    season.dilemmaState?.reputationTitle,
  );
  const dilemmaDecisionCount = season.dilemmaState?.history?.length ?? 0;

  const contract = gm.contract;
  const yearsCompletedInDeal = Math.max(
    0,
    contract.yearsTotal - contract.yearsRemaining,
  );
  const contractStatus =
    contract.yearsRemaining <= 0
      ? {
          label: 'Fulfilled',
          bg: THEME.emeraldSoft,
          border: THEME.emeraldBorder,
          color: THEME.emerald,
        }
      : contract.yearsRemaining === 1
        ? {
            label: 'Final Year',
            bg: THEME.goldSoft,
            border: THEME.goldBorder,
            color: THEME.gold,
          }
        : {
            label: 'Active',
            bg: THEME.infoBg,
            border: THEME.infoBorder,
            color: THEME.infoText,
          };

  const hasPendingOffers =
    season.phase === 'COMPLETED' &&
    ((gm.pendingOffseasonOffers?.length ?? 0) > 0 ||
      Boolean(gm.pendingCurrentClubExtension) ||
      Boolean(gm.pendingInterimOffer) ||
      Boolean(gm.lowPerceptionNoOffers) ||
      Boolean(gm.firedOrNotRenewed) ||
      Boolean(gm.isYearOneGraceRetention));

  const currentSeasonAlreadyArchived = gm.careerSeasons.some(
    (r) => r.year === season.year,
  );
  const currentContractYearNum = Math.min(
    contract.yearsTotal,
    Math.max(1, yearsCompletedInDeal + 1),
  );

  const archivedPerceptionDelta = gm.careerSeasons.reduce(
    (sum, row) =>
      sum + (Number.isFinite(row.perceptionDelta) ? row.perceptionDelta : 0),
    0,
  );
  const totalPerceptionDelta =
    archivedPerceptionDelta +
    (!currentSeasonAlreadyArchived ? (gm.seasonPerceptionDelta ?? 0) : 0);

  return (
    <div
      data-testid="gm-profile-career-view"
      className="space-y-3.5 sm:space-y-4">
      {/* Top Bar: Compact Back to Clubhouse + Pending Offseason Offers CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid="gm-profile-back-to-clubhouse"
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

        {hasPendingOffers && onOpenOffseasonOffers && (
          <button
            type="button"
            data-testid="gm-profile-open-offers-btn"
            onClick={onOpenOffseasonOffers}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl font-extrabold text-xs inline-flex items-center gap-1.5 shadow-md transition-opacity hover:opacity-95"
            style={{backgroundColor: THEME.gold, color: '#0A1118'}}>
            <Sparkles size={14} />
            <span>
              {gm.isYearOneGraceRetention && gm.lowPerceptionNoOffers
                ? 'Continue into Year 2 Off-Season'
                : gm.lowPerceptionNoOffers
                  ? 'Resolve Off-Season GM Status'
                  : `Review Off-Season Offers (${gm.pendingOffseasonOffers.length})`}
            </span>
          </button>
        )}
      </div>

      {/* =====================================================================
          TOP 2-COLUMN LANDSCAPE GRID:
          1. GM HEADER & ACTIVE CONTRACT CARD
          2. LEAGUE PERCEPTION SCORE (0–100) & 5-TIER REPUTATION LADDER
          ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* 1. GM Header & Active Contract Card */}
        <section
          data-testid="gm-active-contract-card"
          className="lg:col-span-6 rounded-2xl border overflow-hidden shadow-lg flex flex-col justify-between"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          {/* Team-Tinted Executive Header */}
          <div
            className="px-4 py-3.5 border-b flex items-center justify-between gap-3"
            style={{
              background: `linear-gradient(135deg, ${pal.heroFrom} 0%, ${THEME.headerBg} 100%)`,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex items-center gap-3 min-w-0">
              <HexClubCrest team={userTeam} size={46} />
              <div className="min-w-0">
                <div
                  className="text-[10px] font-mono font-bold uppercase tracking-[0.16em]"
                  style={{color: pal.accentColor}}>
                  GENERAL MANAGER · EXECUTIVE DOSSIER
                </div>
                <h1
                  className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight leading-tight truncate text-white"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {userTeam.city} {userTeam.mascot}
                </h1>
                <div
                  className="text-xs font-mono tabular-nums"
                  style={{color: THEME.inkSecondary}}>
                  {userTeam.league} {userTeam.division} · Season {season.year} (
                  {userTeam.wins}–{userTeam.losses})
                </div>
              </div>
            </div>

            <span
              className="px-2.5 py-1 rounded-lg border font-mono text-[10px] font-extrabold uppercase tracking-wider shrink-0"
              style={{
                backgroundColor: contractStatus.bg,
                borderColor: contractStatus.border,
                color: contractStatus.color,
              }}>
              {contractStatus.label}
            </span>
          </div>

          {/* Contract Terms & Reputation Status Tags */}
          <div className="p-4 space-y-3.5 flex-1 flex flex-col justify-between">
            {/* Reputation Status Badges (Contract Breaker / Loyal Executive) */}
            {(gm.isContractBreaker || gm.contractsCompleted > 0) && (
              <div className="flex flex-wrap items-center gap-2">
                {gm.isContractBreaker && (
                  <div
                    data-testid="gm-contract-breaker-badge"
                    title="Left a franchise mid-contract, incurring a -25 League Perception trust penalty."
                    className="px-2.5 py-1 rounded-lg border text-[11px] font-mono font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5"
                    style={{
                      backgroundColor: THEME.crimsonSoft,
                      borderColor: THEME.crimsonBorder,
                      color: THEME.crimson,
                    }}>
                    <Shield size={13} />
                    <span>
                      CONTRACT BREAKER
                      {gm.contractBreakerCount > 1
                        ? ` ×${gm.contractBreakerCount}`
                        : ''}
                    </span>
                  </div>
                )}
                {gm.contractsCompleted > 0 && (
                  <div
                    data-testid="gm-loyal-executive-badge"
                    className="px-2.5 py-1 rounded-lg border text-[11px] font-mono font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5"
                    style={{
                      backgroundColor: THEME.emeraldSoft,
                      borderColor: THEME.emeraldBorder,
                      color: THEME.emerald,
                    }}>
                    <Star size={13} fill="currentColor" />
                    <span>
                      LOYAL EXECUTIVE · {gm.contractsCompleted}{' '}
                      {gm.contractsCompleted === 1
                        ? 'Contract Fulfilled'
                        : 'Contracts Fulfilled'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {gm.isContractBreaker && (
              <p
                className="text-[11px] leading-snug rounded-lg border px-2.5 py-1.5"
                style={{
                  backgroundColor: 'rgba(248, 113, 113, 0.08)',
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                Rival owners remember early contract exits (−
                {CONTRACT_BREAKER_PERCEPTION_PENALTY} Perception hit each time).
                Fulfill your current contract to earn a +
                {LOYALTY_COMPLETION_BONUS} Loyalty Bonus and restore league
                trust.
              </p>
            )}

            {/* Contract Salary & Term Metrics */}
            <div className="grid grid-cols-2 gap-2 tabular-nums">
              <div
                className="rounded-lg border py-2 px-3 min-w-0"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                <div
                  className="font-mono text-[10px] uppercase tracking-wider leading-none truncate"
                  style={{color: THEME.inkMuted}}>
                  Contract Salary
                </div>
                <div
                  data-testid="gm-contract-salary"
                  className="font-mono text-base sm:text-lg font-bold leading-tight tabular-nums mt-0.5 truncate"
                  style={{color: THEME.emerald}}>
                  {formatGmSalaryCr(contract.salary, true)}
                </div>
                <div
                  className="text-[11px] text-[#8BA0B5] leading-tight tabular-nums mt-0.5 truncate"
                  title={`Total Value: ${formatGmSalaryCr(contract.salary * contract.yearsTotal)}`}>
                  Total Value:{' '}
                  {formatGmSalaryCr(contract.salary * contract.yearsTotal)}
                </div>
              </div>

              <div
                className="rounded-lg border py-2 px-3 min-w-0"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                <div
                  className="font-mono text-[10px] uppercase tracking-wider leading-none truncate"
                  style={{color: THEME.inkMuted}}>
                  Contract Term
                </div>
                <div
                  data-testid="gm-contract-years"
                  className="font-mono text-base sm:text-lg font-bold leading-tight tabular-nums mt-0.5 text-[#F3F7FB] truncate">
                  {contract.yearsRemaining} / {contract.yearsTotal}{' '}
                  <span className="text-[11px] font-semibold text-[#8BA0B5]">
                    Yrs Left
                  </span>
                </div>
                <div
                  className="text-[11px] text-[#8BA0B5] leading-tight tabular-nums mt-0.5 truncate"
                  title={`Signed ${contract.startYear} · ${contract.yearsRemaining === 0 ? 'Free-Agent GM' : `Through ${contract.startYear + contract.yearsTotal - 1}`}`}>
                  Signed {contract.startYear} ·{' '}
                  {contract.yearsRemaining === 0
                    ? 'Free-Agent GM'
                    : `Through ${contract.startYear + contract.yearsTotal - 1}`}
                </div>
              </div>
            </div>

            {/* Segmented Year Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider">
                <span style={{color: THEME.inkMuted}}>
                  Contract Progress ({yearsCompletedInDeal}/
                  {contract.yearsTotal} yrs completed)
                </span>
                <span style={{color: pal.accentColor}}>
                  {contract.yearsRemaining === 0
                    ? 'Completed — Free Agent'
                    : `${contract.yearsRemaining} ${contract.yearsRemaining === 1 ? 'Yr' : 'Yrs'} Remaining`}
                </span>
              </div>
              <div
                className="grid gap-1.5"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(1, contract.yearsTotal)}, minmax(0, 1fr))`,
                }}>
                {Array.from({length: contract.yearsTotal}, (_, idx) => {
                  const completed = idx < yearsCompletedInDeal;
                  const isActiveYear =
                    idx === yearsCompletedInDeal &&
                    contract.yearsRemaining > 0;
                  return (
                    <div
                      key={idx}
                      className="h-2.5 rounded-full border transition-all"
                      style={{
                        backgroundColor: completed
                          ? THEME.emerald
                          : isActiveYear
                            ? pal.accentColor
                            : THEME.surfaceRecessed,
                        borderColor: completed
                          ? THEME.emeraldBorder
                          : isActiveYear
                            ? pal.accentColor
                            : THEME.borderHairline,
                      }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Owner Expectation Line */}
            <div
              className="rounded-xl border px-3 py-2.5 flex items-start gap-2"
              style={{
                backgroundColor: THEME.goldSoft,
                borderColor: THEME.goldBorder,
              }}>
              <Clock
                size={14}
                color={THEME.gold}
                className="shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <div
                  className="text-[10px] font-mono font-bold uppercase tracking-widest"
                  style={{color: THEME.gold}}>
                  OWNER EXPECTATION
                </div>
                <div className="text-xs sm:text-sm font-bold text-[#F3F7FB] mt-0.5">
                  &ldquo;{contract.expectation}&rdquo;
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. League Perception Score (0–100) & 5-Tier Reputation Ladder */}
        <section
          data-testid="gm-perception-card"
          className="lg:col-span-6 rounded-2xl border overflow-hidden shadow-lg flex flex-col justify-between"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          <div
            className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex items-center gap-2">
              <Sparkles size={15} color={tierSpec.color} />
              <h2
                className="text-base sm:text-lg font-extrabold uppercase tracking-tight"
                style={{fontFamily: THEME.fontDisplay}}>
                League Perception &amp; Reputation
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                data-testid="gm-reputation-style-badge"
                title={repBadge.tagline}
                className="px-2 py-0.5 rounded-lg border font-mono text-[10px] font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: repBadge.bg,
                  borderColor: repBadge.border,
                  color: repBadge.color,
                }}>
                {repBadge.shortTag}
              </span>
              <span
                data-testid="gm-perception-tier-badge"
                className="px-2.5 py-0.5 rounded-lg border font-mono text-xs font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: tierSpec.bg,
                  borderColor: tierSpec.border,
                  color: tierSpec.color,
                }}>
                {tierSpec.tier}
              </span>
            </div>
          </div>

          <div className="p-4 space-y-3.5 flex-1 flex flex-col justify-between">
            {/* Front Office Decision Archetype Strip */}
            <div
              className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: repBadge.bg,
                borderColor: repBadge.border,
              }}>
              <div className="min-w-0">
                <div
                  className="text-[9.5px] font-mono font-bold uppercase tracking-widest"
                  style={{color: repBadge.color}}>
                  FRONT OFFICE MANAGEMENT STYLE
                </div>
                <div className="text-xs font-bold text-[#F3F7FB] leading-snug">
                  {repBadge.title}{' '}
                  <span
                    className="font-normal"
                    style={{color: THEME.inkSecondary}}>
                    — {repBadge.tagline}
                  </span>
                </div>
              </div>
              <span
                className="text-[10px] font-mono font-bold tabular-nums shrink-0"
                style={{color: repBadge.color}}>
                {dilemmaDecisionCount}{' '}
                {dilemmaDecisionCount === 1 ? 'Decision' : 'Decisions'}
              </span>
            </div>
            {/* Large Tabular Perception Score + Tier Description */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span
                    data-testid="gm-perception-score"
                    className="text-4xl sm:text-5xl font-extrabold leading-none"
                    style={{color: tierSpec.color}}>
                    {gm.perception}
                  </span>
                  <span
                    className="text-sm font-bold"
                    style={{color: THEME.inkMuted}}>
                    / 100
                  </span>
                </div>
                <p
                  className="text-xs mt-1 leading-snug"
                  style={{color: THEME.inkSecondary}}>
                  {tierSpec.description}
                </p>
              </div>

              <div
                className="rounded-xl border px-3 py-2 text-right font-mono shrink-0"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                <div
                  className="text-[9px] uppercase tracking-wider"
                  style={{color: THEME.inkMuted}}>
                  TIER RANGE
                </div>
                <div
                  className="text-sm font-extrabold"
                  style={{color: tierSpec.color}}>
                  {tierSpec.rangeLabel}
                </div>
              </div>
            </div>

            {/* 5-Segment Visual Reputation Ladder */}
            <div className="space-y-2">
              <div className="relative pt-1">
                <div className="grid grid-cols-5 gap-1">
                  {GM_PERCEPTION_TIERS.map((spec) => {
                    const isCurrent = spec.tier === tierSpec.tier;
                    const isPassed = gm.perception > spec.max;
                    return (
                      <div key={spec.tier} className="space-y-1 min-w-0">
                        <div
                          className="h-2.5 rounded-full border transition-all"
                          style={{
                            backgroundColor: isCurrent
                              ? spec.color
                              : isPassed
                                ? `${spec.color}99`
                                : THEME.surfaceRecessed,
                            borderColor: isCurrent
                              ? spec.color
                              : THEME.borderHairline,
                            boxShadow: isCurrent
                              ? `0 0 10px ${spec.color}55`
                              : undefined,
                          }}
                        />
                        <div className="text-center leading-tight">
                          <div
                            className="text-[9px] sm:text-[10px] font-bold truncate"
                            style={{
                              color: isCurrent
                                ? spec.color
                                : isPassed
                                  ? THEME.inkPrimary
                                  : THEME.inkMuted,
                            }}>
                            {spec.tier}
                          </div>
                          <div
                            className="text-[9px] font-mono tabular-nums"
                            style={{color: THEME.inkMuted}}>
                            {spec.rangeLabel}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Perception Activity Log */}
            <div
              data-testid="gm-perception-activity-log"
              className="rounded-xl border overflow-hidden"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
              }}>
              <div
                className="px-3 py-1.5 border-b flex items-center justify-between text-[10px] font-mono font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkSecondary,
                }}>
                <span>Perception Activity Log</span>
                <span>{gm.perceptionLog.length} Entries</span>
              </div>
              <div className="max-h-[210px] overflow-y-auto touch-auto divide-y divide-[#223142]">
                {gm.perceptionLog.slice(0, 24).map((entry) => {
                  const isInit =
                    entry.category === 'INIT' ||
                    (entry.delta === 0 &&
                      !entry.category &&
                      entry.reason.toLowerCase().includes('hired as'));
                  const badge = getPerceptionLogBadgeStyle(entry);
                  const deltaColor =
                    entry.delta > 0
                      ? THEME.emerald
                      : entry.delta < 0
                        ? THEME.crimson
                        : entry.stalled
                          ? THEME.gold
                          : THEME.inkSecondary;
                  const deltaBg =
                    entry.delta > 0
                      ? THEME.emeraldSoft
                      : entry.delta < 0
                        ? THEME.crimsonSoft
                        : entry.stalled
                          ? THEME.goldSoft
                          : THEME.cardBg;
                  const deltaBorder =
                    entry.delta > 0
                      ? THEME.emeraldBorder
                      : entry.delta < 0
                        ? THEME.crimsonBorder
                        : entry.stalled
                          ? THEME.goldBorder
                          : THEME.borderHairline;
                  const deltaText =
                    entry.delta > 0
                      ? `+${entry.delta}`
                      : entry.delta < 0
                        ? `${entry.delta}`
                        : isInit
                          ? 'INIT'
                          : entry.stalled
                            ? '0 · STALLED'
                            : '±0';
                  const timeStamp =
                    typeof entry.dayIndex === 'number' && !isInit
                      ? `${entry.year} · D${entry.dayIndex + 1}`
                      : `${entry.year}`;
                  return (
                    <div
                      key={entry.id}
                      data-testid={`perception-log-entry-${entry.id}`}
                      className="px-3 py-2 flex items-start justify-between gap-2.5 text-[11px]">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="font-mono text-[9.5px] font-bold shrink-0 tabular-nums"
                            style={{color: THEME.inkMuted}}>
                            {timeStamp}
                          </span>
                          <span
                            className="px-1.5 py-0.5 rounded border font-mono text-[9px] font-extrabold uppercase tracking-wider leading-none shrink-0"
                            style={{
                              backgroundColor: badge.bg,
                              borderColor: badge.border,
                              color: badge.color,
                            }}>
                            {badge.label}
                          </span>
                        </div>
                        <p className="leading-snug text-[#F3F7FB] break-words">
                          {entry.reason}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-0.5 shrink-0 font-mono tabular-nums">
                        <span
                          className="px-1.5 py-0.5 rounded border text-[10px] font-extrabold leading-none"
                          style={{
                            backgroundColor: deltaBg,
                            borderColor: deltaBorder,
                            color: deltaColor,
                          }}>
                          {deltaText}
                        </span>
                        <span
                          className="text-[9.5px] font-semibold"
                          style={{color: THEME.inkMuted}}>
                          → {entry.scoreAfter}/100
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* =====================================================================
          3. SEASON-BY-SEASON CAREER HISTORY TABLE (CONSOLIDATED LEDGER + TOTALS)
          ===================================================================== */}
      <section
        data-testid="gm-career-history-table"
        className="rounded-2xl border overflow-hidden shadow-lg"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2">
            <Trophy size={14} color={THEME.gold} />
            <h2
              className="text-base font-extrabold uppercase tracking-tight"
              style={{fontFamily: THEME.fontDisplay}}>
              Season-by-Season GM Career Ledger
            </h2>
          </div>
          <span
            className="text-[11px] font-mono"
            style={{color: THEME.inkMuted}}>
            Tracks every franchise led across your career
          </span>
        </div>

        <div className="w-full max-w-full overflow-x-auto overscroll-x-contain touch-auto">
          <table className="w-full text-xs tabular-nums whitespace-nowrap">
            <thead>
              <tr
                className="border-b text-left"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkMuted,
                }}>
                <th
                  className="sticky left-0 z-10 py-2 px-3 font-semibold"
                  style={{backgroundColor: THEME.surfaceRecessed}}>
                  YEAR / CLUB
                </th>
                <th className="py-2 px-2.5 text-center font-semibold">W–L</th>
                <th className="py-2 px-2.5 text-center font-semibold">PCT</th>
                <th className="py-2 px-2.5 text-left font-semibold">
                  FINISH / PLAYOFFS
                </th>
                <th className="py-2 px-2.5 text-center font-semibold">
                  CHAMPION
                </th>
                <th className="py-2 px-2.5 text-center font-semibold">
                  CONTRACT YR
                </th>
                <th className="py-2 px-2.5 text-right font-semibold">
                  GM EARNINGS
                </th>
                <th className="py-2 px-3 text-right font-semibold">
                  PERCEPTION Δ
                </th>
              </tr>
            </thead>
            <tbody style={{fontFamily: THEME.fontMono}}>
              {/* Live In-Progress Current Season Row */}
              {!currentSeasonAlreadyArchived && (
                <tr
                  data-testid="gm-career-live-row"
                  className="border-b"
                  style={{
                    borderColor: THEME.borderHairline,
                    backgroundColor: pal.heroTo,
                  }}>
                  <td
                    className="sticky left-0 z-10 py-2.5 px-3 font-bold"
                    style={{
                      backgroundColor: pal.heroTo,
                      fontFamily: THEME.fontSans,
                    }}>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-[#F3F7FB]">
                        {season.year}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{backgroundColor: pal.badgeBg}}
                      />
                      <span className="text-xs font-bold text-[#F3F7FB]">
                        {userTeam.code}
                      </span>
                      <span
                        className="hidden sm:inline text-xs font-medium"
                        style={{color: THEME.inkSecondary}}>
                        {userTeam.city} {userTeam.mascot}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5 text-center font-bold text-[#F3F7FB]">
                    {userTeam.wins}–{userTeam.losses}
                  </td>
                  <td className="py-2.5 px-2.5 text-center text-[#8BA0B5]">
                    {formatPct(userTeam.wins, userTeam.losses)}
                  </td>
                  <td className="py-2.5 px-2.5">
                    <span
                      className="px-2 py-0.5 rounded border text-[10px] font-bold"
                      style={{
                        backgroundColor: THEME.infoBg,
                        borderColor: THEME.infoBorder,
                        color: THEME.infoText,
                      }}>
                      In Progress
                    </span>
                  </td>
                  <td
                    className="py-2.5 px-2.5 text-center"
                    style={{color: THEME.inkMuted}}>
                    —
                  </td>
                  <td className="py-2.5 px-2.5 text-center text-[#8BA0B5]">
                    Yr {currentContractYearNum} / {contract.yearsTotal}
                  </td>
                  <td
                    data-testid="gm-career-live-earnings"
                    className="py-2.5 px-2.5 text-right font-bold"
                    style={{color: THEME.emerald}}>
                    <span>0.0M CR</span>{' '}
                    <span
                      className="text-[10px] font-medium"
                      style={{color: THEME.inkSecondary}}>
                      ({formatCompactAnnualRate(contract.salary)})
                    </span>
                  </td>
                  <td
                    className="py-2.5 px-3 text-right font-bold"
                    style={{
                      color:
                        (gm.seasonPerceptionDelta ?? 0) > 0
                          ? THEME.emerald
                          : (gm.seasonPerceptionDelta ?? 0) < 0
                            ? THEME.crimson
                            : THEME.inkMuted,
                    }}>
                    {(gm.seasonPerceptionDelta ?? 0) > 0
                      ? `+${gm.seasonPerceptionDelta} (live)`
                      : (gm.seasonPerceptionDelta ?? 0) < 0
                        ? `${gm.seasonPerceptionDelta} (live)`
                        : '0 (live)'}
                  </td>
                </tr>
              )}

              {/* Archived Completed Seasons */}
              {gm.careerSeasons.map((row) => {
                const earnedCr =
                  typeof row.salaryEarned === 'number' &&
                  Number.isFinite(row.salaryEarned)
                    ? row.salaryEarned
                    : INITIAL_GM_SALARY_CR;
                return (
                  <tr
                    key={`${row.year}_${row.teamId}`}
                    className="border-b last:border-b-0 hover:bg-[#182636]"
                    style={{borderColor: THEME.borderHairline}}>
                    <td
                      className="sticky left-0 z-10 py-2.5 px-3 font-bold"
                      style={{
                        backgroundColor: THEME.cardBg,
                        fontFamily: THEME.fontSans,
                      }}>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-[#F3F7FB]">
                          {row.year}
                        </span>
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{backgroundColor: row.primaryColor}}
                        />
                        <span className="text-xs font-bold text-[#F3F7FB]">
                          {row.teamAbbr}
                        </span>
                        <span
                          className="hidden sm:inline text-xs font-medium"
                          style={{color: THEME.inkSecondary}}>
                          {row.teamName}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-center font-bold text-[#F3F7FB]">
                      {row.wins}–{row.losses}
                    </td>
                    <td className="py-2.5 px-2.5 text-center text-[#8BA0B5]">
                      {row.pct}
                    </td>
                    <td
                      className="py-2.5 px-2.5 font-sans text-xs"
                      style={{
                        color: row.wonChampionship
                          ? THEME.gold
                          : row.madePlayoffs
                            ? THEME.emerald
                            : THEME.inkSecondary,
                      }}>
                      {row.playoffFinish}
                    </td>
                    <td className="py-2.5 px-2.5 text-center">
                      {row.wonChampionship ? (
                        <span
                          className="px-2 py-0.5 rounded border text-[10px] font-bold"
                          style={{
                            backgroundColor: THEME.goldSoft,
                            borderColor: THEME.goldBorder,
                            color: THEME.gold,
                          }}>
                          ★ CHAMP
                        </span>
                      ) : (
                        <span style={{color: THEME.inkMuted}}>—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-center text-[#8BA0B5]">
                      {row.contractYearLabel}
                    </td>
                    <td
                      className="py-2.5 px-2.5 text-right font-bold"
                      style={{color: THEME.emerald}}>
                      {formatGmSalaryCr(earnedCr)}
                    </td>
                    <td
                      className="py-2.5 px-3 text-right font-bold"
                      style={{
                        color:
                          row.perceptionDelta > 0
                            ? THEME.emerald
                            : row.perceptionDelta < 0
                              ? THEME.crimson
                              : THEME.inkSecondary,
                      }}>
                      {row.perceptionDelta > 0
                        ? `+${row.perceptionDelta}`
                        : row.perceptionDelta < 0
                          ? `${row.perceptionDelta}`
                          : '0'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot style={{fontFamily: THEME.fontMono}}>
              <tr
                data-testid="gm-career-totals-row"
                style={{backgroundColor: THEME.surfaceRecessed}}>
                <td
                  className="sticky left-0 z-10 py-3 px-3 font-extrabold text-[#F3F7FB]"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    fontFamily: THEME.fontSans,
                    boxShadow: `inset 0 2px 0 ${pal.accentColor}`,
                  }}>
                  <span className="uppercase tracking-wider text-[11px] sm:text-xs font-extrabold text-[#F3F7FB]">
                    CAREER TOTALS
                  </span>
                  <span
                    className="mx-1.5 text-[11px]"
                    style={{color: THEME.inkMuted}}>
                    ·
                  </span>
                  <span
                    className="font-mono text-[11px] font-bold"
                    style={{color: pal.accentColor}}>
                    {totals.seasonsManaged}{' '}
                    {totals.seasonsManaged === 1 ? 'Season' : 'Seasons'}
                  </span>
                </td>
                <td
                  className="py-3 px-2.5 text-center font-extrabold text-[#F3F7FB]"
                  style={{boxShadow: `inset 0 2px 0 ${pal.accentColor}`}}>
                  {totals.wins}–{totals.losses}
                </td>
                <td
                  className="py-3 px-2.5 text-center font-extrabold text-[#F3F7FB]"
                  style={{boxShadow: `inset 0 2px 0 ${pal.accentColor}`}}>
                  {totals.pct}
                </td>
                <td
                  className="py-3 px-2.5 text-left font-sans font-extrabold"
                  style={{
                    color:
                      totals.playoffAppearances > 0
                        ? THEME.emerald
                        : THEME.inkPrimary,
                    boxShadow: `inset 0 2px 0 ${pal.accentColor}`,
                  }}>
                  {totals.playoffAppearances}{' '}
                  {totals.playoffAppearances === 1
                    ? 'Playoff Berth'
                    : 'Playoff Berths'}
                </td>
                <td
                  className="py-3 px-2.5 text-center font-sans font-extrabold"
                  style={{
                    color:
                      totals.championships > 0 ? THEME.gold : THEME.inkPrimary,
                    boxShadow: `inset 0 2px 0 ${pal.accentColor}`,
                  }}>
                  {totals.championships}{' '}
                  {totals.championships === 1 ? 'Title' : 'Titles'}
                </td>
                <td
                  className="py-3 px-2.5 text-center font-extrabold text-[#F3F7FB]"
                  style={{boxShadow: `inset 0 2px 0 ${pal.accentColor}`}}>
                  Yr {currentContractYearNum} / {contract.yearsTotal}
                </td>
                <td
                  data-testid="gm-career-totals-earnings"
                  className="py-3 px-2.5 text-right font-extrabold"
                  style={{
                    color: THEME.emerald,
                    boxShadow: `inset 0 2px 0 ${pal.accentColor}`,
                  }}>
                  {formatGmEarningsM(totals.careerEarningsCr)}
                </td>
                <td
                  data-testid="gm-career-totals-perception"
                  className="py-3 px-3 text-right font-extrabold"
                  style={{
                    color:
                      totalPerceptionDelta > 0
                        ? THEME.emerald
                        : totalPerceptionDelta < 0
                          ? THEME.crimson
                          : THEME.inkSecondary,
                    boxShadow: `inset 0 2px 0 ${pal.accentColor}`,
                  }}>
                  {totalPerceptionDelta > 0
                    ? `+${totalPerceptionDelta}`
                    : totalPerceptionDelta < 0
                      ? `${totalPerceptionDelta}`
                      : '0'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
