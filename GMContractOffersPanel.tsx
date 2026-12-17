import {Clock, Home, Play, Shield, Sparkles, X} from 'lucide-react';
import React, {useState} from 'react';
import type {GMRivalOffer, SeasonState} from '../baseballTypes';
import {resolveTeamPalette, THEME} from '../constants';
import {formatAttendance, formatCreditsM} from '../franchiseEngine';
import {
  CONTRACT_BREAKER_PERCEPTION_PENALTY,
  formatGmSalaryCr,
  getGMClubTenureYears,
  getPerceptionTierSpec,
  INTERIM_GM_SALARY_CR,
  LOW_PERCEPTION_NO_OFFERS_THRESHOLD,
  LOYALTY_COMPLETION_BONUS,
} from '../gmCareerEngine';
import {HexClubCrest, SquareClubBadge} from './ClubBadges';

// ============================================================================
// REUSABLE OFF-SEASON GM CONTRACT OFFERS PANEL
// (Used inside SeasonFinaleModal AND standalone GMContractOffersModal)
// ============================================================================

export function GMContractOffersPanel({
  season,
  onHonorContractAndAdvance,
  onAcceptOfferAndAdvance,
  onReturnToSeasonSelector,
  compact = false,
}: {
  season: SeasonState;
  onHonorContractAndAdvance: () => void;
  onAcceptOfferAndAdvance: (offerId: string) => void;
  onReturnToSeasonSelector?: () => void;
  compact?: boolean;
}) {
  const [confirmBreakOfferId, setConfirmBreakOfferId] = useState<string | null>(
    null,
  );

  const gm = season.gmProfile;
  const userTeam = season.teams[season.userTeamId];
  if (!gm || !userTeam) return null;

  const clubTenureYears = getGMClubTenureYears(season);
  const isFiredOrNotRenewed =
    Boolean(gm.firedOrNotRenewed) && clubTenureYears >= 2;
  const isYearOneGraceRetention =
    !isFiredOrNotRenewed &&
    (Boolean(gm.isYearOneGraceRetention) ||
      (clubTenureYears <= 1 &&
        gm.offseasonDecisionMadeForYear !== season.year));
  const isMidContract = gm.contract.yearsRemaining > 0 && !isFiredOrNotRenewed;
  const isContractFulfilled =
    gm.contract.yearsRemaining === 0 && !isFiredOrNotRenewed;
  const rivalOffers = gm.pendingOffseasonOffers ?? [];
  const currentClubExt = gm.pendingCurrentClubExtension;
  const interimOffer = gm.pendingInterimOffer ?? null;
  const isLowPerceptionZeroOffers =
    rivalOffers.length === 0 &&
    (Boolean(gm.lowPerceptionNoOffers) ||
      (gm.perception < LOW_PERCEPTION_NO_OFFERS_THRESHOLD &&
        gm.offseasonDecisionMadeForYear !== season.year));
  const tierSpec = getPerceptionTierSpec(gm.perception);
  const pal = resolveTeamPalette(userTeam);

  const renderOfferCard = (offer: GMRivalOffer, isExtensionCard: boolean) => {
    const club = season.teams[offer.teamId];
    const clubPal = resolveTeamPalette(club ?? {
      id: offer.teamId,
      primaryColor: offer.primaryColor,
      code: offer.teamAbbr,
    });
    const isConfirming = confirmBreakOfferId === offer.id;
    const requiresBreak = isMidContract && !isExtensionCard;

    return (
      <div
        key={offer.id}
        data-testid={
          isExtensionCard
            ? 'gm-offer-current-extension'
            : `gm-offer-rival-${offer.teamId}`
        }
        className="rounded-xl border p-3 flex flex-col justify-between gap-2.5 text-left transition-colors"
        style={{
          backgroundColor: isExtensionCard ? clubPal.heroTo : THEME.surfaceRecessed,
          borderColor: isExtensionCard
            ? THEME.emeraldBorder
            : isConfirming
              ? THEME.crimsonBorder
              : THEME.borderStrong,
        }}>
        <div className="space-y-2">
          {/* Club Identity Row */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {club ? (
                <SquareClubBadge team={club} size="sm" />
              ) : (
                <span
                  className="w-8 h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold shrink-0"
                  style={{
                    backgroundColor: offer.primaryColor,
                    color: '#F3F7FB',
                  }}>
                  {offer.teamAbbr}
                </span>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-extrabold truncate text-[#F3F7FB]">
                    {offer.teamName}
                  </span>
                  {isExtensionCard && (
                    <span
                      className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase border"
                      style={{
                        backgroundColor: THEME.emeraldSoft,
                        borderColor: THEME.emeraldBorder,
                        color: THEME.emerald,
                      }}>
                      EXTENSION
                    </span>
                  )}
                </div>
                <div
                  className="text-[11px] font-mono tabular-nums"
                  style={{color: THEME.inkSecondary}}>
                  {offer.league} {offer.division} · {offer.lastWins}–
                  {offer.lastLosses} · OVR {offer.teamOverall}
                </div>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div
                className="text-xs sm:text-sm font-mono font-extrabold tabular-nums"
                style={{
                  color: isExtensionCard ? THEME.emerald : THEME.gold,
                }}>
                {formatGmSalaryCr(offer.offeredSalary, true)}
              </div>
              <div
                className="text-[10px] font-mono font-bold"
                style={{color: THEME.inkSecondary}}>
                {offer.years}-Year Deal
              </div>
            </div>
          </div>

          {/* Club Financial & Stadium Metrics */}
          <div
            className="grid grid-cols-3 gap-1.5 text-[10px] font-mono tabular-nums"
            style={{color: THEME.inkSecondary}}>
            <div
              className="rounded-lg border px-2 py-1"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
              }}>
              <div style={{color: THEME.inkMuted}}>BUDGET</div>
              <div className="font-bold text-[#F3F7FB]">
                {formatCreditsM(offer.salaryBudgetM)}
              </div>
            </div>
            <div
              className="rounded-lg border px-2 py-1"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
              }}>
              <div style={{color: THEME.inkMuted}}>PAYROLL</div>
              <div className="font-bold text-[#F3F7FB]">
                {formatCreditsM(offer.payrollM)}
              </div>
            </div>
            <div
              className="rounded-lg border px-2 py-1"
              style={{
                backgroundColor: THEME.cardBg,
                borderColor: THEME.borderHairline,
              }}>
              <div style={{color: THEME.inkMuted}}>CAPACITY</div>
              <div className="font-bold text-[#F3F7FB]">
                {formatAttendance(offer.stadiumCapacity)}
              </div>
            </div>
          </div>

          {/* Owner Expectation */}
          <div
            className="rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
              color: THEME.inkSecondary,
            }}>
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider mr-1.5"
              style={{color: THEME.inkMuted}}>
              Mandate:
            </span>
            <span className="text-[#F3F7FB] font-medium">
              &ldquo;{offer.expectation}&rdquo;
            </span>
          </div>
        </div>

        {/* Action Button(s) with Inline Two-Step Confirmation for Breaking Contract */}
        <div className="pt-1">
          {requiresBreak ? (
            isConfirming ? (
              <div
                className="rounded-xl border p-2.5 space-y-2"
                style={{
                  backgroundColor: THEME.crimsonSoft,
                  borderColor: THEME.crimsonBorder,
                }}>
                <div
                  className="text-[11px] font-bold leading-snug"
                  style={{color: THEME.crimson}}>
                  Confirm early exit? You will lose −
                  {CONTRACT_BREAKER_PERCEPTION_PENALTY} League Perception and
                  receive the &ldquo;Contract Breaker&rdquo; tag.
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid={`confirm-break-contract-${offer.teamId}`}
                    onClick={() => {
                      setConfirmBreakOfferId(null);
                      onAcceptOfferAndAdvance(offer.id);
                    }}
                    className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg font-extrabold text-[11px] text-white"
                    style={{backgroundColor: '#DC2626'}}>
                    Confirm Break &amp; Sign ({offer.teamAbbr})
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmBreakOfferId(null)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border text-[11px] font-bold"
                    style={{
                      backgroundColor: THEME.cardBg,
                      borderColor: THEME.borderStrong,
                      color: THEME.inkPrimary,
                    }}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                data-testid={`break-contract-btn-${offer.teamId}`}
                onClick={() => setConfirmBreakOfferId(offer.id)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border font-bold text-xs transition-colors hover:bg-[#31171D]"
                style={{
                  backgroundColor: THEME.crimsonSoft,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                Break Contract &amp; Sign (−
                {CONTRACT_BREAKER_PERCEPTION_PENALTY} Perception)
              </button>
            )
          ) : (
            <button
              type="button"
              data-testid={
                offer.isInterimLastChance
                  ? 'accept-interim-offer-btn'
                  : isExtensionCard
                    ? 'resign-current-club-btn'
                    : `sign-rival-free-btn-${offer.teamId}`
              }
              onClick={() => onAcceptOfferAndAdvance(offer.id)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl font-extrabold text-xs transition-opacity hover:opacity-95"
              style={{
                backgroundColor: offer.isInterimLastChance
                  ? THEME.gold
                  : isExtensionCard
                    ? THEME.emerald
                    : '#EDF4FC',
                color: '#0A1118',
              }}>
              {offer.isInterimLastChance
                ? `Accept 1-Yr Interim Deal (${offer.teamAbbr} · ${formatGmSalaryCr(offer.offeredSalary, true)})`
                : isExtensionCard
                  ? `Re-Sign with ${offer.teamName} (${offer.years}y) → Off-Season`
                  : `Sign with ${offer.teamName} — No Penalty`}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="gm-offseason-offers-panel"
      className="w-full space-y-3 text-left">
      {/* Status Banner: Year 1 Guaranteed Retention vs. Year 2+ Retained vs. Contract Fulfilled vs. Fired/Not Renewed */}
      {isFiredOrNotRenewed ? (
        <div
          data-testid="gm-fired-status-banner"
          className="rounded-xl border p-3 space-y-1.5"
          style={{
            backgroundColor: THEME.crimsonSoft,
            borderColor: THEME.crimsonBorder,
          }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="text-[10px] font-mono font-extrabold uppercase tracking-widest flex items-center gap-1.5"
              style={{color: THEME.crimson}}>
              <Shield size={13} />
              UNEMPLOYMENT / LIMITED OPTIONS — NOT RETAINED BY {userTeam.code}
            </div>
            <span
              className="px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold shrink-0"
              style={{
                backgroundColor: tierSpec.bg,
                borderColor: tierSpec.border,
                color: tierSpec.color,
              }}>
              {tierSpec.tier} · {gm.perception}/100
            </span>
          </div>
          <p className="text-xs leading-snug text-[#F3F7FB]">
            Ownership at{' '}
            <strong style={{color: pal.accentColor}}>
              {userTeam.city} {userTeam.mascot}
            </strong>{' '}
            has decided to move in a different direction after the {season.year}{' '}
            campaign.
          </p>
        </div>
      ) : isYearOneGraceRetention ? (
        <div
          data-testid="gm-year-one-retention-banner"
          className="rounded-xl border p-3.5 space-y-2.5"
          style={{
            background:
              'linear-gradient(135deg, rgba(16, 185, 129, 0.16) 0%, rgba(56, 189, 248, 0.14) 100%)',
            borderColor: 'rgba(16, 185, 129, 0.52)',
          }}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <div
                className="text-[10px] sm:text-[11px] font-mono font-extrabold uppercase tracking-wider flex items-center gap-1.5"
                style={{color: '#34D399'}}>
                <Shield size={13} className="shrink-0" />
                <span>
                  RETAINED FOR YEAR 2 — OWNERSHIP COMMITTED TO THE BUILD
                </span>
              </div>
              <p className="text-xs leading-snug text-[#F3F7FB]">
                Ownership honors at least a{' '}
                <strong style={{color: '#38BDF8'}}>two-year runway</strong> to
                establish your front-office vision and build the{' '}
                <strong style={{color: pal.accentColor}}>
                  {userTeam.city} {userTeam.mascot}
                </strong>
                . Your return for Year 2 is{' '}
                <strong style={{color: THEME.emerald}}>guaranteed</strong> under
                your existing contract (
                {formatGmSalaryCr(gm.contract.salary, true)}
                {gm.contract.yearsRemaining > 0
                  ? ` · ${gm.contract.yearsRemaining} ${gm.contract.yearsRemaining === 1 ? 'yr' : 'yrs'} remaining`
                  : ''}
                ).
                {rivalOffers.length > 0 && isMidContract ? (
                  <>
                    {' '}
                    Leaving early for a competing offer below incurs a{' '}
                    <strong style={{color: THEME.crimson}}>
                      −{CONTRACT_BREAKER_PERCEPTION_PENALTY} League Perception
                      penalty
                    </strong>{' '}
                    &amp;{' '}
                    <strong style={{color: THEME.crimson}}>
                      &lsquo;Contract Breaker&rsquo;
                    </strong>{' '}
                    tag.
                  </>
                ) : null}
              </p>
            </div>
            <span
              className="px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold shrink-0"
              style={{
                backgroundColor: tierSpec.bg,
                borderColor: tierSpec.border,
                color: tierSpec.color,
              }}>
              {tierSpec.tier} · {gm.perception}/100
            </span>
          </div>

          {isMidContract && (
            <button
              type="button"
              data-testid="honor-contract-stay-btn"
              onClick={onHonorContractAndAdvance}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-opacity hover:opacity-95 shadow-md"
              style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
              <Play size={14} fill="currentColor" />
              <span>
                Continue into Year 2 Off-Season with {userTeam.city}{' '}
                {userTeam.mascot}
              </span>
            </button>
          )}
        </div>
      ) : isMidContract ? (
        <div
          className="rounded-xl border p-3 space-y-2.5"
          style={{
            backgroundColor: THEME.goldSoft,
            borderColor: THEME.goldBorder,
          }}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <div
                className="text-[10px] font-mono font-bold uppercase tracking-widest flex items-center gap-1.5"
                style={{color: THEME.gold}}>
                <Clock size={12} />
                RETAINED · ACTIVE GM CONTRACT ({gm.contract.yearsRemaining}{' '}
                {gm.contract.yearsRemaining === 1 ? 'YEAR' : 'YEARS'} REMAINING)
              </div>
              <p className="text-xs leading-snug text-[#F3F7FB]">
                <strong>
                  {gm.contract.yearsRemaining}{' '}
                  {gm.contract.yearsRemaining === 1 ? 'Year' : 'Years'}{' '}
                  Remaining
                </strong>{' '}
                on your{' '}
                <strong style={{color: pal.accentColor}}>
                  {userTeam.city} {userTeam.mascot}
                </strong>{' '}
                contract ({formatGmSalaryCr(gm.contract.salary, true)}).
                {rivalOffers.length > 0 ? (
                  <>
                    {' '}
                    Leaving early incurs a{' '}
                    <strong style={{color: THEME.crimson}}>
                      −{CONTRACT_BREAKER_PERCEPTION_PENALTY} League Perception
                      penalty
                    </strong>{' '}
                    &amp;{' '}
                    <strong style={{color: THEME.crimson}}>
                      &lsquo;Contract Breaker&rsquo;
                    </strong>{' '}
                    reputation tag.
                  </>
                ) : (
                  <>
                    {' '}
                    Remain with your club and enter the 8-Week Off-Season to
                    extend expiring players and rebuild your League Perception.
                  </>
                )}
              </p>
            </div>
            <span
              className="px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold shrink-0"
              style={{
                backgroundColor: tierSpec.bg,
                borderColor: tierSpec.border,
                color: tierSpec.color,
              }}>
              {tierSpec.tier} · {gm.perception}/100
            </span>
          </div>

          <button
            type="button"
            data-testid="honor-contract-stay-btn"
            onClick={onHonorContractAndAdvance}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-opacity hover:opacity-95"
            style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
            <Play size={14} fill="currentColor" />
            <span>
              Remain with {userTeam.city} {userTeam.mascot} → Enter{' '}
              {season.year + 1} Off-Season
            </span>
          </button>
        </div>
      ) : (
        <div
          className="rounded-xl border p-3 space-y-1.5"
          style={{
            backgroundColor: THEME.emeraldSoft,
            borderColor: THEME.emeraldBorder,
          }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="text-[10px] font-mono font-bold uppercase tracking-widest flex items-center gap-1.5"
              style={{color: THEME.emerald}}>
              <Sparkles size={13} />
              CONTRACT FULFILLED · LOYALTY BONUS EARNED (+
              {LOYALTY_COMPLETION_BONUS} PERCEPTION)
            </div>
            <span
              className="px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold shrink-0"
              style={{
                backgroundColor: tierSpec.bg,
                borderColor: tierSpec.border,
                color: tierSpec.color,
              }}>
              {tierSpec.tier} · {gm.perception}/100
            </span>
          </div>
          <p className="text-xs leading-snug text-[#F3F7FB]">
            You completed your full{' '}
            <strong>
              {gm.contract.yearsTotal}-year {userTeam.city} {userTeam.mascot}
            </strong>{' '}
            contract! You are now a <strong>Free-Agent GM</strong> — re-sign with{' '}
            {userTeam.code}
            {rivalOffers.length > 0
              ? ' or sign with any rival club below'
              : ''}{' '}
            with{' '}
            <strong style={{color: THEME.emerald}}>zero loyalty penalty</strong>.
          </p>
        </div>
      )}

      {/* Unmistakable Amber/Rose Banner When 0 Rival Offers Were Received Due to Low Perception (< 25/100) */}
      {isLowPerceptionZeroOffers && (
        <div
          data-testid="gm-low-perception-zero-offers-banner"
          role="alert"
          className="rounded-xl border-2 p-3 space-y-1.5"
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.13)',
            borderColor: 'rgba(244, 63, 94, 0.58)',
          }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono font-extrabold uppercase tracking-wider text-amber-300">
              0 Rival Offers — League owners passed due to low GM Perception (
              {gm.perception}/100)
            </span>
            <span className="px-2 py-0.5 rounded border text-[10px] font-mono font-extrabold uppercase bg-rose-500/20 border-rose-400/50 text-rose-300 shrink-0">
              &lt; {LOW_PERCEPTION_NO_OFFERS_THRESHOLD}/100 THRESHOLD
            </span>
          </div>
          <p className="text-xs leading-snug text-[#F3F7FB]">
            {gm.lowPerceptionReason ||
              `League owners unanimously passed on extending competing offers due to your very low GM Perception rating (${gm.perception}/100, below ${LOW_PERCEPTION_NO_OFFERS_THRESHOLD}/100).`}
          </p>
        </div>
      )}

      {/* Current Club Extension Offer (shown when Contract Fulfilled & Retained) */}
      {isContractFulfilled && currentClubExt && (
        <div className="space-y-1.5">
          <div
            className="text-[10px] font-mono font-bold uppercase tracking-widest"
            style={{color: THEME.emerald}}>
            Current Club Extension Offer
          </div>
          {renderOfferCard(currentClubExt, true)}
        </div>
      )}

      {/* Unemployment / Limited Options Path (Fired/Not Renewed + 0 Rival Offers -> Zero Soft-Lock!) */}
      {isFiredOrNotRenewed && rivalOffers.length === 0 && (
        <div
          data-testid="gm-unemployment-options-card"
          className="rounded-xl border p-3.5 space-y-3"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.goldBorder,
          }}>
          <div className="space-y-1">
            <div
              className="text-[10px] font-mono font-extrabold uppercase tracking-widest"
              style={{color: THEME.gold}}>
              LIMITED OPTIONS · TWO REALISTIC PATHS FORWARD
            </div>
            <p className="text-xs leading-snug text-[#D6E2EE]">
              With no competing rival offers on the table, you can accept a{' '}
              <strong className="text-amber-300">
                1-Year Last-Chance / Interim prove-it deal (
                {formatGmSalaryCr(INTERIM_GM_SALARY_CR, true)})
              </strong>{' '}
              at the league&apos;s lowest-ranked rebuilding club, or step down
              and launch a fresh franchise from the Season Selector.
            </p>
          </div>

          {interimOffer && renderOfferCard(interimOffer, false)}

          {onReturnToSeasonSelector && (
            <button
              type="button"
              data-testid="gm-step-down-selector-btn"
              onClick={onReturnToSeasonSelector}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors hover:bg-[#2A1B1E]"
              style={{
                backgroundColor: THEME.crimsonSoft,
                borderColor: THEME.crimsonBorder,
                color: THEME.crimson,
              }}>
              <Home size={14} />
              <span>Step Down / Return to Season Selector</span>
            </button>
          )}
        </div>
      )}

      {/* Rival Club GM Offers (1-3 clubs when Perception >= 25) */}
      {rivalOffers.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[10px] font-mono font-bold uppercase tracking-widest"
              style={{color: THEME.inkSecondary}}>
              Off-Season Rival GM Contract Offers ({rivalOffers.length})
            </span>
            <span
              className="text-[10px] font-mono"
              style={{color: THEME.inkMuted}}>
              {isMidContract
                ? 'Mid-Contract Loyalty Rule Active'
                : 'Free-Agent GM · No Penalty'}
            </span>
          </div>
          <div
            className={`grid grid-cols-1 ${
              compact ? '' : 'md:grid-cols-2'
            } gap-2.5`}>
            {rivalOffers.map((offer) => renderOfferCard(offer, false))}
          </div>
        </div>
      ) : (
        !isLowPerceptionZeroOffers &&
        !isFiredOrNotRenewed && (
          <div
            className="rounded-xl border p-3 text-xs text-center"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkSecondary,
            }}>
            Your offseason GM contract decision for {season.year} has been
            locked in. Enter the {season.year + 1} Off-Season whenever ready!
          </div>
        )
      )}
    </div>
  );
}

// ============================================================================
// STANDALONE OFF-SEASON GM CONTRACT OFFERS MODAL (WHEN OPENED FROM BANNER / GM PROFILE)
// ============================================================================

export function GMContractOffersModal({
  season,
  onHonorContractAndAdvance,
  onAcceptOfferAndAdvance,
  onReturnToSeasonSelector,
  onOpenGMProfile,
  onClose,
}: {
  season: SeasonState;
  onHonorContractAndAdvance: () => void;
  onAcceptOfferAndAdvance: (offerId: string) => void;
  onReturnToSeasonSelector?: () => void;
  onOpenGMProfile: () => void;
  onClose: () => void;
}) {
  const userTeam = season.teams[season.userTeamId];
  if (!userTeam || !season.gmProfile) return null;
  const pal = resolveTeamPalette(userTeam);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Off-Season GM Contract Offers"
      data-playground-modal="true"
      data-testid="gm-contract-offers-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-3xl max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.goldBorder,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Sticky Header */}
        <div
          className="px-3.5 sm:px-5 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            background: `linear-gradient(135deg, ${pal.heroFrom} 0%, ${THEME.headerBg} 100%)`,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2.5 min-w-0">
            <HexClubCrest team={userTeam} size={36} />
            <div className="min-w-0">
              <div
                className="text-[10px] font-mono font-bold uppercase tracking-widest"
                style={{color: THEME.gold}}>
                {season.year} OFF-SEASON FRONT OFFICE CAROUSEL
              </div>
              <h2
                className="text-lg sm:text-2xl font-extrabold uppercase tracking-tight leading-tight truncate text-white"
                style={{fontFamily: THEME.fontDisplay}}>
                GM Contract &amp; Rival Offers
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close GM Offers Modal"
            className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-5">
          <GMContractOffersPanel
            season={season}
            onHonorContractAndAdvance={onHonorContractAndAdvance}
            onAcceptOfferAndAdvance={onAcceptOfferAndAdvance}
            onReturnToSeasonSelector={onReturnToSeasonSelector}
          />
        </div>

        {/* Sticky Footer */}
        <div
          className="px-3.5 sm:px-5 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenGMProfile();
            }}
            className="px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold flex items-center gap-1.5 hover:bg-[#1C2C3D]"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            <Shield size={14} color={pal.accentColor} />
            <span>Open GM Profile</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D]"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            Decide Later
          </button>
        </div>
      </div>
    </div>
  );
}
