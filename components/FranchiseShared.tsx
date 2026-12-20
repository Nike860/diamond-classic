import {X} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {
  formatAvg,
  formatEra,
  formatIp,
  formatOps,
  velocityToMph,
} from '../baseballEngine';
import type {
  NegotiationMood,
  Player,
  SeasonState,
} from '../baseballTypes';
import {
  getContrastText,
  resolveTeamPalette,
  THEME,
} from '../constants';
import {
  computePlayerContractDemand,
  evaluateContractOffer,
  formatCreditsM,
  formatSalaryM,
  getPlayerContractYearsRemaining,
  getPlayerCurrentSeasonSalaryM,
  getTeamPayroll,
  getTeamPayrollForOffset,
  previewOfferLikelihood,
  round1,
} from '../franchiseEngine';
import {
  getScoutedPlayerView,
  ScoutedPlayerView,
} from '../staffEngine';
import {getPitcherMovement} from '../utils/pitcherRatings';
import {FanSentimentIconBadge} from './FanSentimentBadge';
import {demandBadgeStyle, meterColor} from './franchiseViewHelpers';
import {PlayerPortrait} from './PlayerPortrait';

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

function formatPlayerQuickStats(
  player: Player,
  scouted?: ScoutedPlayerView | null,
): string {
  const isPitcher =
    player.role === 'SP' || player.role === 'RP' || player.role === 'CL';
  if (!isPitcher) {
    const b = player.batting;
    if (b.ab > 0) {
      return `${formatAvg(b.h, b.ab)} AVG · ${b.hr} HR · ${b.rbi} RBI · ${formatOps(b)} OPS`;
    }
    const con = scouted ? scouted.contact.displayed : Math.round(player.contact);
    const pwr = scouted ? scouted.power.displayed : Math.round(player.power);
    const spd = scouted ? scouted.speed.displayed : Math.round(player.speed);
    return `CON ${con} · PWR ${pwr} · SPD ${spd}`;
  }
  const p = player.pitching;
  if (p.outs > 0) {
    return `${p.w}-${p.l} · ${formatEra(p)} ERA · ${formatIp(p.outs)} IP · ${p.so} SO`;
  }
  const vel = scouted ? scouted.velocity.displayed : Math.round(player.velocity);
  const ctl = scouted
    ? scouted.control.displayed
    : Math.round(player.control ?? player.velocity);
  const mov = scouted
    ? scouted.movement.displayed
    : Math.round(getPitcherMovement(player));
  return `${velocityToMph(vel)} MPH · VEL ${vel} · CTL ${ctl} · MOV ${mov}`;
}

// ============================================================================
// 4. INTERACTIVE MULTI-ROUND CONTRACT NEGOTIATION MODAL (DARK SLATE)
// ============================================================================

export function NegotiationModal({
  season,
  playerId,
  isFreeAgent,
  onAcceptExtension,
  onAcceptFreeAgent,
  onWalkAway,
  onClose,
}: {
  season: SeasonState;
  playerId: string;
  isFreeAgent: boolean;
  onAcceptExtension: (
    playerId: string,
    salaryM: number,
    years: number,
  ) => void;
  onAcceptFreeAgent: (
    freeAgentId: string,
    salaryM: number,
    years: number,
    releasePlayerId?: string,
  ) => void;
  onWalkAway: (playerId: string, isFreeAgent: boolean, wasLowball: boolean) => void;
  onClose: () => void;
}) {
  const team = season.teams[season.userTeamId];
  const userPal = resolveTeamPalette(team);
  const player = isFreeAgent
    ? season.freeAgents.find((p) => p.id === playerId)
    : team?.roster.find((p) => p.id === playerId) ??
      team?.minorRoster?.find((p) => p.id === playerId);

  const initialDemand = useMemo(() => {
    if (!team || !player) return null;
    return computePlayerContractDemand(player, team, season.pulse, isFreeAgent);
  }, [team, player, season.pulse, isFreeAgent]);

  const [offeredSalary, setOfferedSalary] = useState<number>(() =>
    initialDemand ? round1(Math.max(0.8, initialDemand.askedSalary * 0.92)) : 5.0,
  );
  const [offeredYears, setOfferedYears] = useState<number>(
    () => initialDemand?.askedYears ?? 3,
  );
  const [patience, setPatience] = useState<number>(3);
  const [roundNum, setRoundNum] = useState<number>(1);
  const [mood, setMood] = useState<NegotiationMood>('Considering');
  const [quote, setQuote] = useState<string>(() => {
    if (!player || !initialDemand) return '';
    return `"I'm open to talking ${isFreeAgent ? 'with ' + (team?.city ?? 'your club') : 'an extension'}. Looking for around ${formatSalaryM(initialDemand.askedSalary)} over ${initialDemand.askedYears} ${initialDemand.askedYears === 1 ? 'yr' : 'yrs'}."`;
  });
  const [walkedAway, setWalkedAway] = useState(false);

  const scoutedModalPlayer = useMemo(() => {
    if (!player || !team) return null;
    return getScoutedPlayerView(
      player,
      team.staff?.headScout,
      isFreeAgent ? 'EXTERNAL' : 'OWN_PLB',
    );
  }, [player, team, isFreeAgent]);

  if (!team || !player || !initialDemand) return null;

  const currentPayroll = getTeamPayroll(team);
  const existingYears = isFreeAgent
    ? 0
    : getPlayerContractYearsRemaining(player);
  const isAppendedExtension = !isFreeAgent && existingYears >= 1;
  const currentPlayerSalary = isFreeAgent
    ? 0
    : getPlayerCurrentSeasonSalaryM(player);
  const extStartsYear = season.year + existingYears;
  const extEndsYear = extStartsYear + offeredYears - 1;
  const newTotalYears = existingYears + offeredYears;
  const projectedNewPayroll = isAppendedExtension
    ? currentPayroll
    : round1(currentPayroll + offeredSalary);
  const projectedExtStartPayroll = isAppendedExtension
    ? round1(getTeamPayrollForOffset(team, existingYears) + offeredSalary)
    : projectedNewPayroll;
  const projectedCapRoom = round1(
    team.finances.salaryBudget -
      (isAppendedExtension ? projectedExtStartPayroll : projectedNewPayroll),
  );
  const overCap = projectedCapRoom < 0;

  const livePreview = previewOfferLikelihood(
    player,
    initialDemand,
    offeredSalary,
    offeredYears,
    season.pulse,
  );

  const minSliderSalary = 0.7;
  const maxSliderSalary = Math.max(
    40,
    Math.ceil(initialDemand.askedSalary * 1.45),
  );

  const handleSubmitOffer = () => {
    if (walkedAway) return;
    const res = evaluateContractOffer(
      player,
      initialDemand,
      offeredSalary,
      offeredYears,
      patience,
      season.pulse,
    );

    setQuote(res.feedbackText);
    setMood(res.mood);

    if (res.accepted) {
      if (!isFreeAgent) {
        onAcceptExtension(player.id, offeredSalary, offeredYears);
        onClose();
        return;
      }
      onAcceptFreeAgent(player.id, offeredSalary, offeredYears);
      onClose();
      return;
    }

    const nextPatience = Math.max(0, patience - res.patienceCost);
    setPatience(nextPatience);
    setRoundNum((r) => r + 1);

    if (res.walkedAway || nextPatience <= 0) {
      setWalkedAway(true);
      onWalkAway(player.id, isFreeAgent, res.patienceCost >= 2);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Contract Negotiation with ${player.name}`}
      data-playground-modal="true"
      className="fixed inset-0 z-[85] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Non-Scrolling Sticky Header */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
            <div className="flex items-center gap-3 min-w-0">
              <PlayerPortrait
                id={player.id}
                name={player.name}
                ethnicity={player.ethnicity}
                age={player.age}
                position={player.position}
                jerseyNumber={player.jerseyNumber}
                portraitSeed={player.portraitSeed}
                primaryColor={isFreeAgent ? undefined : team.primaryColor}
                secondaryColor={isFreeAgent ? undefined : team.secondaryColor}
                accentColor={isFreeAgent ? undefined : userPal.accentColor}
                teamMonogram={isFreeAgent ? undefined : userPal.monogram}
                size="md"
                showJerseyBadge
                eager
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    className="text-lg sm:text-xl font-extrabold uppercase tracking-tight truncate"
                    style={{fontFamily: THEME.fontDisplay}}>
                    {player.name}
                  </h2>
                  <FanSentimentIconBadge player={player} size="sm" showPct />
                  <span
                    className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                    style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
                    {player.position} · OVR{' '}
                    {scoutedModalPlayer?.overall.displayed ?? player.overall}
                    {scoutedModalPlayer && scoutedModalPlayer.spread > 0
                      ? ` ±${scoutedModalPlayer.spread}`
                      : ''}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold"
                    style={demandBadgeStyle(initialDemand.marketDemand)}>
                    {initialDemand.marketDemand} Demand
                  </span>
                  {player.isAllStar && (
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border"
                      style={{
                        backgroundColor: THEME.goldSoft,
                        borderColor: THEME.goldBorder,
                        color: THEME.gold,
                      }}>
                      ★ All-Star
                    </span>
                  )}
                </div>
                <p
                  className="text-xs font-mono mt-0.5"
                  style={{color: THEME.inkSecondary}}>
                  Age {player.age} ·{' '}
                  {isFreeAgent
                    ? 'Free Agent'
                    : existingYears <= 0
                      ? `Expiring (0 yr · Prev ${formatCreditsM(currentPlayerSalary)})`
                      : `Current: ${formatCreditsM(currentPlayerSalary)} (${existingYears}y left)`}{' '}
                  · {formatPlayerQuickStats(player, scoutedModalPlayer)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Negotiation"
              className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <X size={18} />
            </button>
          </div>

        {/* Scrollable Middle Body */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-4 space-y-3">
                {isAppendedExtension && (
                  <div
                    data-testid="extension-timing-notice"
                    className="rounded-xl border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-1.5"
                    style={{
                      backgroundColor: THEME.emeraldSoft,
                      borderColor: THEME.emeraldBorder,
                    }}>
                    <span
                      className="font-semibold leading-snug"
                      style={{color: THEME.inkPrimary}}>
                      <strong
                        className="font-mono uppercase tracking-wider text-[10.5px] mr-1.5"
                        style={{color: THEME.emerald}}>
                        Extension Kick-In:
                      </strong>
                      Kicks in{' '}
                      <strong style={{color: THEME.emerald}}>
                        {extStartsYear}
                      </strong>{' '}
                      after current{' '}
                      {existingYears === 1
                        ? `${season.year} deal (${formatCreditsM(currentPlayerSalary)})`
                        : `${season.year}–${season.year + existingYears - 1} deal (${formatCreditsM(currentPlayerSalary)}/yr)`}{' '}
                      expires
                    </span>
                    <span
                      className="font-mono text-[10.5px] font-bold shrink-0"
                      style={{color: THEME.emerald}}>
                      {newTotalYears}y total (thru {extEndsYear})
                    </span>
                  </div>
                )}

                <div
                  className="rounded-xl border p-3 space-y-1.5 text-xs"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold uppercase tracking-wider text-[11px]">
                      Player Market Valuation
                    </span>
                    <span className="font-mono font-bold text-sm">
                      Ask: {formatCreditsM(initialDemand.askedSalary)} /{' '}
                      {initialDemand.askedYears}{' '}
                      {initialDemand.askedYears === 1 ? 'yr' : 'yrs'}
                    </span>
                  </div>
                  <ul
                    className="space-y-0.5 text-[11px]"
                    style={{color: THEME.inkSecondary}}>
                    <li>• {initialDemand.ageFactorNote}</li>
                    <li>• {initialDemand.perfFactorNote}</li>
                    <li>• Context: {initialDemand.contextNote}</li>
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
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="neg-salary-range"
                          className="text-xs font-bold uppercase tracking-wider">
                          Offered Annual Salary
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setOfferedSalary((s) =>
                                round1(Math.max(minSliderSalary, s - 0.5)),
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
                            {formatCreditsM(offeredSalary)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setOfferedSalary((s) =>
                                round1(Math.min(maxSliderSalary, s + 0.5)),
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
                              setOfferedSalary(initialDemand.askedSalary);
                              setOfferedYears(initialDemand.askedYears);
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
                        id="neg-salary-range"
                        type="range"
                        min={minSliderSalary}
                        max={maxSliderSalary}
                        step={0.1}
                        value={offeredSalary}
                        onChange={(e) =>
                          setOfferedSalary(round1(Number(e.target.value)))
                        }
                        className="w-full accent-[#10B981] cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-xs font-bold uppercase tracking-wider">
                          {isAppendedExtension
                            ? `Extension Term (+1–6 Yrs · ${extStartsYear}–${extEndsYear})`
                            : 'Contract Length (1–6 Years)'}
                        </span>
                        <span className="text-xs font-mono font-bold">
                          {isAppendedExtension ? 'Ext. Value:' : 'Total Value:'}{' '}
                          {formatCreditsM(round1(offeredSalary * offeredYears))}
                        </span>
                      </div>
                      <div className="grid grid-cols-6 gap-1.5">
                        {[1, 2, 3, 4, 5, 6].map((yr) => {
                          const active = offeredYears === yr;
                          return (
                            <button
                              key={yr}
                              type="button"
                              onClick={() => setOfferedYears(yr)}
                              className="py-2 min-h-[40px] rounded-xl border font-mono text-xs font-bold transition-colors"
                              style={{
                                backgroundColor: active
                                  ? userPal.badgeBg
                                  : THEME.surfaceRecessed,
                                color: active
                                  ? getContrastText(userPal.badgeBg)
                                  : THEME.inkPrimary,
                                borderColor: active
                                  ? userPal.accentColor
                                  : THEME.borderHairline,
                              }}>
                              {isAppendedExtension ? `+${yr}y` : `${yr}y`}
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
                          {isAppendedExtension
                            ? `${season.year} Payroll`
                            : 'New Payroll'}
                        </div>
                        <div className="font-bold text-sm mt-0.5">
                          {formatCreditsM(projectedNewPayroll)}
                        </div>
                        {isAppendedExtension ? (
                          <div
                            className="text-[9.5px] mt-0.5"
                            style={{color: THEME.emerald}}>
                            Unchanged
                          </div>
                        ) : isFreeAgent ? (
                          <div
                            className="text-[9.5px] mt-0.5"
                            style={{color: THEME.inkMuted}}>
                            {team.roster.length + 1} Pro Roster
                          </div>
                        ) : null}
                      </div>
                      <div
                        className="rounded-xl border p-2.5"
                        style={{
                          borderColor: overCap
                            ? THEME.crimsonBorder
                            : THEME.borderHairline,
                          backgroundColor: overCap
                            ? THEME.crimsonSoft
                            : THEME.surfaceRecessed,
                        }}>
                        <div
                          className="text-[10px] uppercase"
                          style={{color: THEME.inkMuted}}>
                          {isAppendedExtension
                            ? `${extStartsYear} Cap Space`
                            : 'Budget Space'}
                        </div>
                        <div
                          className="font-bold text-sm mt-0.5"
                          style={{
                            color: overCap ? THEME.crimson : THEME.emerald,
                          }}>
                          {formatCreditsM(projectedCapRoom, true)}
                        </div>
                        {isAppendedExtension && (
                          <div
                            className="text-[9.5px] mt-0.5"
                            style={{color: THEME.inkMuted}}>
                            {formatCreditsM(projectedExtStartPayroll)} committed
                          </div>
                        )}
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

        {/* Non-Scrolling Sticky Footer for Offer Submission */}
        <div
          className="px-3.5 sm:px-4 py-2.5 border-t flex flex-wrap items-center justify-end gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[42px] rounded-xl border text-xs sm:text-sm font-bold hover:bg-[#1C2C3D]"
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
              className="px-4 sm:px-5 py-2 min-h-[42px] rounded-xl text-xs sm:text-sm font-extrabold transition-opacity hover:opacity-95"
              style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
              {isAppendedExtension
                ? `Submit Extension (+${offeredYears}y @ ${formatCreditsM(offeredSalary)} · ${extStartsYear})`
                : `Submit Offer (${formatCreditsM(offeredSalary)} / ${offeredYears}y)`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
