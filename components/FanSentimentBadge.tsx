import React from 'react';
import type {Player, SeasonState, StaffMember, Team} from '../baseballTypes';
import {THEME} from '../constants';
import {
  buildStaffFanPulse,
  FanSentimentTierId,
  getFanSentimentTier,
  getPlayerFanSentimentContextNote,
  getPlayerMoraleContextNote,
  getSafeFanSentiment,
  getSafePlayerMorale,
  getSafeStaffFanSentiment,
  getSafeStaffMorale,
  getStaffFanSentimentTier,
  getStaffMoraleContextNote,
  StaffFanSentimentTierId,
} from '../utils/fanSentiment';

/**
 * Crisp thematic SVG icons for the 4 Fan Sentiment tiers:
 * - BELOVED (80-100%): Heart (♥)
 * - LIKED (55-79%): Thumbs Up
 * - DIVISIVE (30-54%): Neutral / Split Face
 * - PUBLIC_ENEMY (0-29%): Thumbs Down (Boo)
 */
export function FanSentimentSvgIcon({
  tier,
  size = 13,
  color,
}: {
  tier: FanSentimentTierId;
  size?: number;
  color: string;
}) {
  if (tier === 'BELOVED') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={color}
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0">
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    );
  }
  if (tier === 'LIKED') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0">
        <path d="M7 10v12" />
        <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2h0a3.13 3.13 0 0 1 3 3.88Z" />
      </svg>
    );
  }
  if (tier === 'DIVISIVE') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0">
        <circle cx="12" cy="12" r="10" />
        <line x1="8" y1="15" x2="16" y2="15" />
        <line x1="9" y1="9" x2="9.01" y2="9" strokeWidth="2.6" />
        <line x1="15" y1="9" x2="15.01" y2="9" strokeWidth="2.6" />
      </svg>
    );
  }
  // PUBLIC_ENEMY (Boo / Thumbs Down)
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0">
      <path d="M17 14V2" />
      <path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22h0a3.13 3.13 0 0 1-3-3.88Z" />
    </svg>
  );
}

/**
 * Compact inline Fan Sentiment icon badge designed for Roster, Trade Machine,
 * Contracts/Free Agency, Game Day, and Player Profile headers.
 */
export function FanSentimentIconBadge({
  player,
  scoreOverride,
  showPct = false,
  showShortLabel = false,
  size = 'xs',
}: {
  player?: Player | null;
  scoreOverride?: number;
  showPct?: boolean;
  showShortLabel?: boolean;
  size?: 'xs' | 'sm';
}) {
  const score =
    typeof scoreOverride === 'number'
      ? Math.round(Math.max(0, Math.min(100, scoreOverride)))
      : getSafeFanSentiment(player);
  const tier = getFanSentimentTier(score);
  const iconColor = tier.id === 'BELOVED' ? tier.accentColor : tier.color;
  const tooltip = `Fan Sentiment: ${score}% — ${tier.label}`;

  return (
    <span
      title={tooltip}
      aria-label={tooltip}
      data-testid={`fan-sentiment-badge-${tier.id.toLowerCase()}`}
      className={`inline-flex items-center gap-1 rounded border font-mono font-bold leading-none whitespace-nowrap shrink-0 ${
        size === 'sm' ? 'px-1.5 py-0.5 text-[10px]' : 'px-1 py-[2px] text-[9px]'
      }`}
      style={{
        backgroundColor: tier.bg,
        borderColor: tier.border,
        color: tier.color,
      }}>
      <FanSentimentSvgIcon
        tier={tier.id}
        size={size === 'sm' ? 12 : 11}
        color={iconColor}
      />
      {showPct && <span className="tabular-nums">{score}%</span>}
      {showShortLabel && <span>{tier.shortLabel}</span>}
    </span>
  );
}

function moraleColor(val: number): string {
  if (val >= 75) return THEME.emerald;
  if (val >= 50) return '#38BDF8';
  if (val >= 35) return THEME.gold;
  return THEME.crimson;
}

function moraleLabel(val: number): string {
  if (val >= 80) return 'Ecstatic';
  if (val >= 65) return 'Happy';
  if (val >= 45) return 'Steady';
  if (val >= 30) return 'Unhappy';
  return 'Furious';
}

/**
 * Side-by-side decoupled Fan Sentiment (0-100%) vs. personal Player Morale (0-100%)
 * panel rendered inside the Player Card / Almanac Modal.
 */
export function PlayerSentimentAndMoralePanel({player}: {player: Player}) {
  const sentiment = getSafeFanSentiment(player);
  const tier = getFanSentimentTier(sentiment);
  const sentimentIconColor =
    tier.id === 'BELOVED' ? tier.accentColor : tier.color;
  const sentimentNote = getPlayerFanSentimentContextNote(player);

  const morale = getSafePlayerMorale(player);
  const mCol = moraleColor(morale);
  const mLabel = moraleLabel(morale);
  const moraleNote = getPlayerMoraleContextNote(player);

  return (
    <div
      data-testid="player-sentiment-morale-panel"
      className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {/* 1. Individual Fan Sentiment (Crowd Standing) */}
      <div
        data-testid="player-card-fan-sentiment"
        className="rounded-xl border p-3 space-y-2"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: tier.border,
        }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <FanSentimentSvgIcon
              tier={tier.id}
              size={15}
              color={sentimentIconColor}
            />
            <span
              className="text-[10px] font-mono font-bold uppercase tracking-wider truncate"
              style={{color: THEME.inkSecondary}}>
              Fan Sentiment
            </span>
          </div>
          <span
            className="font-mono text-sm font-extrabold tabular-nums shrink-0"
            style={{color: tier.color}}>
            {sentiment}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider"
            style={{
              backgroundColor: tier.bg,
              borderColor: tier.border,
              color: tier.color,
            }}>
            {tier.label}
          </span>
          {player.badContractFlag && (
            <span
              className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase"
              style={{
                backgroundColor: THEME.crimsonSoft,
                borderColor: THEME.crimsonBorder,
                color: THEME.crimson,
              }}>
              Bad Contract!
            </span>
          )}
        </div>

        <div
          className="w-full h-2 rounded-full overflow-hidden"
          style={{backgroundColor: '#0E1722'}}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${sentiment}%`,
              backgroundColor: tier.barColor,
            }}
          />
        </div>

        <p
          className="text-[11px] leading-snug"
          style={{color: THEME.inkSecondary}}>
          {sentimentNote}
        </p>
      </div>

      {/* 2. Personal Player Morale (Strictly Decoupled from Fans) */}
      <div
        data-testid="player-card-personal-morale"
        className="rounded-xl border p-3 space-y-2"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: THEME.borderHairline,
        }}>
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[10px] font-mono font-bold uppercase tracking-wider truncate"
            style={{color: THEME.inkSecondary}}>
            Player Morale (Personal)
          </span>
          <span
            className="font-mono text-sm font-extrabold tabular-nums shrink-0"
            style={{color: mCol}}>
            {morale}%
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className="inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider"
            style={{
              backgroundColor: 'rgba(255,255,255,0.04)',
              borderColor: THEME.borderStrong,
              color: mCol,
            }}>
            {mLabel}
          </span>
          <span
            className="text-[10px] font-mono"
            style={{color: THEME.inkMuted}}>
            Decoupled from crowd
          </span>
        </div>

        <div
          className="w-full h-2 rounded-full overflow-hidden"
          style={{backgroundColor: '#0E1722'}}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${morale}%`,
              backgroundColor: mCol,
            }}
          />
        </div>

        <p
          className="text-[11px] leading-snug"
          style={{color: THEME.inkSecondary}}>
          {moraleNote}
        </p>
      </div>
    </div>
  );
}

// ============================================================================
// COACHING & FRONT OFFICE STAFF FAN SENTIMENT ICONS, BADGES & PROFILE PANEL
// ============================================================================

/**
 * Crisp thematic SVG icons for the 4 Coaching & Front Office Staff tiers:
 * - BELOVED_GENIUS (80-100%): Star-Heart icon (emerald/gold)
 * - TRUSTED_SOLID (55-79%): Thumbs Up icon (sky/cyan)
 * - HOT_SEAT (30-54%): Alert Circle icon (amber)
 * - SCAPEGOAT (0-29%): Boo / Thumbs Down icon (crimson)
 */
export function StaffFanSentimentSvgIcon({
  tier,
  size = 13,
  color,
}: {
  tier: StaffFanSentimentTierId;
  size?: number;
  color: string;
}) {
  if (tier === 'BELOVED_GENIUS') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={color}
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0">
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    );
  }
  if (tier === 'TRUSTED_SOLID') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0">
        <path d="M7 10v12" />
        <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2h0a3.13 3.13 0 0 1 3 3.88Z" />
      </svg>
    );
  }
  if (tier === 'HOT_SEAT') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" strokeWidth="2.6" />
      </svg>
    );
  }
  // SCAPEGOAT (Boo / Thumbs Down)
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0">
      <path d="M17 14V2" />
      <path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22h0a3.13 3.13 0 0 1-3-3.88Z" />
    </svg>
  );
}

export function StaffFanSentimentBadge({
  member,
  scoreOverride,
  showPct = true,
  showLabel = true,
  compactLabel = false,
  size = 'xs',
}: {
  member?: StaffMember | null;
  scoreOverride?: number;
  showPct?: boolean;
  showLabel?: boolean;
  compactLabel?: boolean;
  size?: 'xs' | 'sm';
}) {
  const score =
    typeof scoreOverride === 'number'
      ? Math.round(Math.max(0, Math.min(100, scoreOverride)))
      : getSafeStaffFanSentiment(member);
  const tier = getStaffFanSentimentTier(score);
  const iconColor =
    tier.id === 'BELOVED_GENIUS' ? tier.accentColor : tier.color;
  const labelText = compactLabel ? tier.shortLabel : tier.label;
  const tooltip = `Staff Fan Sentiment: ${score}% — ${tier.label}`;

  return (
    <span
      title={tooltip}
      aria-label={tooltip}
      data-testid={`staff-fan-sentiment-badge-${tier.id.toLowerCase()}`}
      className={`inline-flex items-center gap-1 rounded-md border font-mono font-bold leading-tight max-w-full ${
        size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-1.5 py-0.5 text-[9.5px]'
      }`}
      style={{
        backgroundColor: tier.bg,
        borderColor: tier.border,
        color: tier.color,
      }}>
      <StaffFanSentimentSvgIcon
        tier={tier.id}
        size={size === 'sm' ? 12 : 11}
        color={iconColor}
      />
      {showPct && <span className="tabular-nums shrink-0">{score}%</span>}
      {showLabel && <span className="truncate">{labelText}</span>}
    </span>
  );
}

function staffMoraleLabel(val: number): string {
  if (val >= 80) return 'Devoted';
  if (val >= 65) return 'Loyal';
  if (val >= 45) return 'Steady';
  if (val >= 30) return 'Uneasy';
  return 'Alienated';
}

/**
 * Side-by-side decoupled Staff Fan Sentiment (0–100%) + live Fan Pulse vs.
 * Staff Morale / Loyalty (0–100%) panel rendered inside StaffAlmanacModal.
 */
export function StaffSentimentAndMoralePanel({
  member,
  team,
  season,
}: {
  member: StaffMember;
  team?: Team | null;
  season?: SeasonState;
}) {
  const sentiment = getSafeStaffFanSentiment(member);
  const tier = getStaffFanSentimentTier(sentiment);
  const sentimentIconColor =
    tier.id === 'BELOVED_GENIUS' ? tier.accentColor : tier.color;
  const fanPulse =
    member.fanPulse || buildStaffFanPulse(member, team ?? null, season);

  const morale = getSafeStaffMorale(member);
  const mCol = moraleColor(morale);
  const mLabel = staffMoraleLabel(morale);
  const moraleNote = getStaffMoraleContextNote(member);

  return (
    <div
      data-testid="staff-sentiment-morale-panel"
      className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {/* 1. Staff Fan Sentiment (Public Crowd Standing) */}
      <div
        data-testid="staff-modal-fan-sentiment"
        className="rounded-xl border p-3 space-y-2"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: tier.border,
        }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <StaffFanSentimentSvgIcon
              tier={tier.id}
              size={15}
              color={sentimentIconColor}
            />
            <span
              className="text-[10px] font-mono font-bold uppercase tracking-wider truncate"
              style={{color: THEME.inkSecondary}}>
              Fan Sentiment
            </span>
          </div>
          <span
            className="font-mono text-sm font-extrabold tabular-nums shrink-0"
            style={{color: tier.color}}>
            {sentiment}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider"
            style={{
              backgroundColor: tier.bg,
              borderColor: tier.border,
              color: tier.color,
            }}>
            {tier.label}
          </span>
        </div>

        <div
          className="w-full h-2 rounded-full overflow-hidden"
          style={{backgroundColor: '#0E1722'}}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${sentiment}%`,
              backgroundColor: tier.barColor,
            }}
          />
        </div>

        <p
          data-testid="staff-modal-fan-pulse"
          className="text-[11px] leading-snug"
          style={{color: THEME.inkSecondary}}>
          <strong style={{color: THEME.inkPrimary}}>Fan Pulse:</strong>{' '}
          {fanPulse}
        </p>
      </div>

      {/* 2. Staff Morale / Loyalty (Explicitly Separate from Fan Sentiment & Skill Grade) */}
      <div
        data-testid="staff-modal-morale"
        className="rounded-xl border p-3 space-y-2"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: THEME.borderHairline,
        }}>
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[10px] font-mono font-bold uppercase tracking-wider truncate"
            style={{color: THEME.inkSecondary}}>
            Staff Morale / Loyalty
          </span>
          <span
            className="font-mono text-sm font-extrabold tabular-nums shrink-0"
            style={{color: mCol}}>
            {morale}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tracking-wider"
            style={{
              backgroundColor: 'rgba(255,255,255,0.04)',
              borderColor: THEME.borderStrong,
              color: mCol,
            }}>
            {mLabel}
          </span>
          <span
            className="text-[10px] font-mono"
            style={{color: THEME.inkMuted}}>
            Separate from Rating &amp; Fans
          </span>
        </div>

        <div
          className="w-full h-2 rounded-full overflow-hidden"
          style={{backgroundColor: '#0E1722'}}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${morale}%`,
              backgroundColor: mCol,
            }}
          />
        </div>

        <p
          className="text-[11px] leading-snug"
          style={{color: THEME.inkSecondary}}>
          {moraleNote}
        </p>
      </div>
    </div>
  );
}
