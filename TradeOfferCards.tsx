import {X, Zap} from 'lucide-react';
import React from 'react';
import {formatDateReadable} from '../baseballEngine';
import type {
  IncomingTradeAssetSnapshot,
  IncomingTradeOffer,
  Player,
  SeasonState,
} from '../baseballTypes';
import {THEME, TRADE_DEADLINE_DAY} from '../constants';
import {getScoutedPlayerView} from '../staffEngine';
import {getTradeGradeBadgeStyle, isTradeWindowOpen} from '../tradeEngine';
import {isPitcherPlayerSafe} from '../utils/rosterLegality';
import {HexClubCrest} from './ClubBadges';
import {deltaPillStyle} from './DilemmaModal';
import {
  AssetSnapshotRow,
  directionPillStyle,
  fairnessBadgeStyle,
} from './LeagueWireShared';
import {
  canCompareTradeOffer,
  resolveTradeOfferPlayer,
} from './TradeOfferComparisonModal';

// ============================================================================
// 1. RICH INCOMING TRADE OFFER CARD
// ============================================================================

export function IncomingTradeOfferCard({
  season,
  offer,
  onAccept,
  onCounter,
  onDecline,
  onOpenPlayerCard,
  onCompareOffer,
  showInlineCompare = false,
}: {
  season: SeasonState;
  offer: IncomingTradeOffer;
  onAccept: (offerId: string) => void;
  onCounter: (offerId: string) => void;
  onDecline: (offerId: string) => void;
  onOpenPlayerCard?: (player: Player, teamId?: string) => void;
  onCompareOffer?: (offer: IncomingTradeOffer) => void;
  showInlineCompare?: boolean;
}) {
  const rivalClub = season.teams[offer.rivalTeamId];
  const tradeWindowOpen = isTradeWindowOpen(season);
  const isPending = offer.status === 'PENDING' && tradeWindowOpen;
  const effectiveStatus =
    offer.status === 'PENDING' && !tradeWindowOpen ? 'EXPIRED' : offer.status;
  const daysLeft = Math.max(0, offer.expiresDayIndex - season.currentDayIndex);
  const canCompare = canCompareTradeOffer(offer);
  const userHeadScout = season.teams[season.userTeamId]?.staff?.headScout;

  const resolveOfferPitcherTools = (
    a: IncomingTradeAssetSnapshot,
    preferredTeamId: string,
  ): {vel: number; ctl: number; mov: number} | null => {
    if (a.kind !== 'PLAYER') return null;
    const resolved = resolveTradeOfferPlayer(season, a, preferredTeamId);
    if (!isPitcherPlayerSafe(resolved.player)) return null;
    const isOwn = resolved.teamId === season.userTeamId;
    const scope = isOwn
      ? resolved.player.level === 'MILB'
        ? 'OWN_MILB'
        : 'OWN_PLB'
      : 'EXTERNAL';
    const sc = getScoutedPlayerView(resolved.player, userHeadScout, scope);
    return {
      vel: sc.velocity.displayed,
      ctl: sc.control.displayed,
      mov: sc.movement.displayed,
    };
  };

  return (
    <div
      data-testid={`incoming-offer-card-${offer.id}`}
      className="rounded-2xl border overflow-hidden shadow-md"
      style={{
        backgroundColor: THEME.surfaceRecessed,
        borderColor: isPending ? THEME.goldBorder : THEME.borderHairline,
      }}>
      {/* Top Bar */}
      <div
        className="px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
        style={{
          backgroundColor: THEME.headerBg,
          borderColor: THEME.borderHairline,
        }}>
        <div className="flex items-center gap-2.5 min-w-0">
          <HexClubCrest
            team={
              rivalClub ?? {
                id: offer.rivalTeamId,
                code: offer.rivalTeamCode,
                primaryColor: offer.rivalTeamColor,
              }
            }
            size={32}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-extrabold truncate">
                {offer.rivalTeamName}
              </span>
              <span
                className="text-[11px] font-mono font-bold tabular-nums"
                style={{color: THEME.inkSecondary}}>
                ({offer.rivalRecord})
              </span>
              <span
                className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-bold uppercase"
                style={directionPillStyle(offer.rivalDirection)}>
                {offer.rivalDirection}
              </span>
            </div>
            <div
              className="text-[10.5px] font-mono"
              style={{color: THEME.inkMuted}}>
              Day {offer.dayIndex + 1} · {formatDateReadable(offer.dateStr)}
              {isPending ? ` · Expires in ${daysLeft}d` : ''}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <span
            className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase"
            style={fairnessBadgeStyle(offer.fairness)}>
            {offer.fairness}
          </span>
          {!isPending && offer.completedGradeReport && (() => {
            const gs = getTradeGradeBadgeStyle(offer.completedGradeReport.grade);
            return (
              <span
                data-testid={`offer-trade-grade-${offer.id}`}
                className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase"
                style={{
                  backgroundColor: gs.bg,
                  borderColor: gs.border,
                  color: gs.color,
                }}>
                GRADE {offer.completedGradeReport.grade}
              </span>
            );
          })()}
          {!isPending && (
            <span
              className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase"
              style={{
                backgroundColor:
                  effectiveStatus === 'ACCEPTED'
                    ? THEME.emeraldSoft
                    : THEME.cardBg,
                borderColor:
                  effectiveStatus === 'ACCEPTED'
                    ? THEME.emeraldBorder
                    : THEME.borderHairline,
                color:
                  effectiveStatus === 'ACCEPTED'
                    ? THEME.emerald
                    : THEME.inkMuted,
              }}>
              {effectiveStatus === 'EXPIRED' && !tradeWindowOpen
                ? `EXPIRED (D${TRADE_DEADLINE_DAY})`
                : effectiveStatus}
            </span>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-3.5 space-y-3">
        {/* Rival GM Pitch */}
        <p
          className="text-xs sm:text-sm italic leading-snug"
          style={{color: THEME.inkPrimary}}>
          &ldquo;{offer.gmPitch}&rdquo;
        </p>

        {/* Side-by-Side Packages */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1.5">
            <div
              className="text-[10px] font-mono font-bold uppercase tracking-wider"
              style={{color: THEME.emerald}}>
              They Offer ({offer.rivalTeamCode})
            </div>
            <div className="space-y-1.5">
              {offer.offeredAssets.map((a) => (
                <AssetSnapshotRow
                  key={`off_${a.id}`}
                  asset={a}
                  pitcherTools={resolveOfferPitcherTools(a, offer.rivalTeamId)}
                  onSelectPlayer={
                    a.kind === 'PLAYER' && onOpenPlayerCard
                      ? () => {
                          const resolved = resolveTradeOfferPlayer(
                            season,
                            a,
                            offer.rivalTeamId,
                          );
                          onOpenPlayerCard(resolved.player, resolved.teamId);
                        }
                      : undefined
                  }
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div
              className="text-[10px] font-mono font-bold uppercase tracking-wider"
              style={{color: THEME.gold}}>
              They Request (Your Club)
            </div>
            <div className="space-y-1.5">
              {offer.requestedAssets.map((a) => (
                <AssetSnapshotRow
                  key={`req_${a.id}`}
                  asset={a}
                  pitcherTools={resolveOfferPitcherTools(a, season.userTeamId)}
                  onSelectPlayer={
                    a.kind === 'PLAYER' && onOpenPlayerCard
                      ? () => {
                          const resolved = resolveTradeOfferPlayer(
                            season,
                            a,
                            season.userTeamId,
                          );
                          onOpenPlayerCard(resolved.player, resolved.teamId);
                        }
                      : undefined
                  }
                />
              ))}
            </div>
          </div>
        </div>

        {/* Impact Preview Chips */}
        {offer.impactChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="text-[9.5px] font-mono font-bold uppercase tracking-wider"
              style={{color: THEME.inkMuted}}>
              Impact Preview:
            </span>
            {offer.impactChips.map((chip, idx) => (
              <span
                key={`imp_${idx}`}
                className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold"
                style={deltaPillStyle(chip.tone)}>
                {chip.label}
              </span>
            ))}
          </div>
        )}

        {/* Accepted Post-Trade Grade Summary */}
        {offer.status === 'ACCEPTED' && offer.completedGradeReport && (() => {
          const gr = offer.completedGradeReport;
          const gs = getTradeGradeBadgeStyle(gr.grade);
          return (
            <div
              data-testid={`offer-grade-summary-${offer.id}`}
              className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{
                backgroundColor: gs.bg,
                borderColor: gs.border,
              }}>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div
                  className="text-[10px] font-mono font-extrabold uppercase tracking-wider"
                  style={{color: gs.color}}>
                  Trade Grade: {gr.grade} · {gs.tierLabel}
                </div>
                <p className="text-[11px] leading-snug text-[#F3F7FB]">
                  {gr.rationale}
                </p>
              </div>
              <span
                className="px-2 py-0.5 rounded border font-mono text-[10px] font-extrabold tabular-nums shrink-0"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor:
                    gr.perceptionDelta > 0
                      ? THEME.emeraldBorder
                      : gr.perceptionDelta < 0
                        ? THEME.crimsonBorder
                        : THEME.borderHairline,
                  color:
                    gr.perceptionDelta > 0
                      ? THEME.emerald
                      : gr.perceptionDelta < 0
                        ? THEME.crimson
                        : THEME.inkSecondary,
                }}>
                Perception{' '}
                {gr.perceptionDelta > 0
                  ? `+${gr.perceptionDelta}`
                  : gr.perceptionDelta < 0
                    ? `${gr.perceptionDelta}`
                    : '±0'}
              </span>
            </div>
          );
        })()}

        {/* Decline AI GM Reply */}
        {offer.status === 'DECLINED' && offer.declineResponse && (
          <div
            data-testid={`offer-decline-reply-${offer.id}`}
            className="rounded-xl border px-3 py-2 text-xs italic"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
              color: THEME.inkSecondary,
            }}>
            <strong className="not-italic text-[#F3F7FB]">
              {offer.rivalTeamCode} GM Reply:
            </strong>{' '}
            &ldquo;{offer.declineResponse}&rdquo;
          </div>
        )}

        {/* 3 Clear Action Buttons (When Pending) */}
        {isPending && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              data-testid={`accept-offer-btn-${offer.id}`}
              onClick={() => onAccept(offer.id)}
              className="py-2.5 px-3 min-h-[44px] rounded-xl font-extrabold text-xs uppercase tracking-wider transition-opacity hover:opacity-95"
              style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
              Accept Trade
            </button>

            <button
              type="button"
              data-testid={`counter-offer-btn-${offer.id}`}
              onClick={() => onCounter(offer.id)}
              className="py-2.5 px-3 min-h-[44px] rounded-xl border font-extrabold text-xs uppercase tracking-wider transition-colors hover:opacity-90"
              style={{
                backgroundColor: THEME.goldSoft,
                borderColor: THEME.goldBorder,
                color: THEME.gold,
              }}>
              Negotiate / Counter
            </button>

            <button
              type="button"
              data-testid={`decline-offer-btn-${offer.id}`}
              onClick={() => onDecline(offer.id)}
              className="py-2.5 px-3 min-h-[44px] rounded-xl border font-bold text-xs uppercase tracking-wider transition-colors hover:bg-[#2E171C]"
              style={{
                backgroundColor: THEME.crimsonSoft,
                borderColor: THEME.crimsonBorder,
                color: THEME.crimson,
              }}>
              Decline
            </button>
          </div>
        )}

        {/* Inline Compare Button for League Wire / Inbox Trade Offer Cards */}
        {showInlineCompare && onCompareOffer && canCompare && (
          <div className="pt-0.5 flex items-center justify-end">
            <button
              type="button"
              data-testid={`compare-offer-card-btn-${offer.id}`}
              onClick={() => onCompareOffer(offer)}
              className="w-full sm:w-auto px-3.5 py-2 min-h-[40px] rounded-xl border font-extrabold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-colors hover:opacity-95 active:scale-[0.99]"
              style={{
                backgroundColor: THEME.infoBg,
                borderColor: THEME.infoBorder,
                color: THEME.infoText,
              }}>
              <span aria-hidden="true">⇄</span>
              <span>Compare Players</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 2. URGENT INCOMING TRADE OFFER ARRIVAL MODAL (PAUSES MULTI-DAY SIM)
// ============================================================================

export function UrgentTradeOfferModal({
  season,
  offer,
  onAccept,
  onCounter,
  onDecline,
  onOpenPlayerCard,
  onCompareOffer,
  onReviewInInbox,
  onClose,
}: {
  season: SeasonState;
  offer: IncomingTradeOffer;
  onAccept: (offerId: string) => void;
  onCounter: (offerId: string) => void;
  onDecline: (offerId: string) => void;
  onOpenPlayerCard?: (player: Player, teamId?: string) => void;
  onCompareOffer?: (offer: IncomingTradeOffer) => void;
  onReviewInInbox: () => void;
  onClose: () => void;
}) {
  const canCompare = canCompareTradeOffer(offer);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Incoming Trade Offer from ${offer.rivalTeamName}`}
      data-testid="urgent-trade-offer-modal"
      data-playground-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-[2px]">
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.goldBorder,
          color: THEME.inkPrimary,
        }}>
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2 min-w-0">
            <Zap size={15} color={THEME.gold} className="shrink-0" />
            <span
              className="text-sm sm:text-base font-extrabold uppercase tracking-wider truncate"
              style={{fontFamily: THEME.fontDisplay, color: THEME.gold}}>
              Incoming Rival Trade Offer · Simulation Paused
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Review Later"
            className="min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3 sm:p-4">
          <IncomingTradeOfferCard
            season={season}
            offer={offer}
            onAccept={onAccept}
            onCounter={onCounter}
            onDecline={onDecline}
            onOpenPlayerCard={onOpenPlayerCard}
            onCompareOffer={onCompareOffer}
            showInlineCompare={false}
          />
        </div>

        <div
          className="px-3.5 sm:px-4 py-2 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex flex-wrap items-center gap-1.5">
            {onCompareOffer && canCompare && (
              <button
                type="button"
                data-testid="trade-offer-compare-btn"
                onClick={() => onCompareOffer(offer)}
                className="px-3.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors hover:opacity-95 active:scale-[0.98]"
                style={{
                  backgroundColor: THEME.infoBg,
                  borderColor: THEME.infoBorder,
                  color: THEME.infoText,
                }}>
                <span aria-hidden="true">⇄</span>
                <span>Compare</span>
              </button>
            )}
            <button
              type="button"
              onClick={onReviewInInbox}
              className="px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-bold hover:bg-[#1C2C3D]"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkSecondary,
              }}>
              Open Inbox →
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 min-h-[38px] rounded-xl font-bold text-xs transition-opacity hover:opacity-95 ml-auto"
            style={
              offer.status === 'PENDING'
                ? {
                    backgroundColor: THEME.surfaceRecessed,
                    border: `1px solid ${THEME.borderStrong}`,
                    color: THEME.inkPrimary,
                  }
                : {
                    backgroundColor: '#EDF4FC',
                    color: '#0A1118',
                  }
            }>
            {offer.status === 'PENDING' ? 'Review Later in Inbox' : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
