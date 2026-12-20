import {Info} from 'lucide-react';
import React from 'react';
import type {
  IncomingTradeAssetSnapshot,
  IncomingTradeFairness,
  InsiderInterviewTone,
} from '../baseballTypes';
import {THEME} from '../constants';
import {formatSalaryM} from '../franchiseEngine';
import {FanSentimentIconBadge} from './FanSentimentBadge';

// ============================================================================
// BADGE & STYLE HELPERS
// ============================================================================

export function fairnessBadgeStyle(
  fairness: IncomingTradeFairness,
): React.CSSProperties {
  if (fairness === 'Slight Favor: You') {
    return {
      backgroundColor: THEME.emeraldSoft,
      borderColor: THEME.emeraldBorder,
      color: THEME.emerald,
    };
  }
  if (fairness === 'High-Upside Gamble') {
    return {
      backgroundColor: THEME.infoBg,
      borderColor: THEME.infoBorder,
      color: THEME.infoText,
    };
  }
  if (fairness === 'Slight Favor: Rival') {
    return {
      backgroundColor: THEME.crimsonSoft,
      borderColor: THEME.crimsonBorder,
      color: THEME.crimson,
    };
  }
  return {
    backgroundColor: THEME.goldSoft,
    borderColor: THEME.goldBorder,
    color: THEME.gold,
  };
}

export function interviewContextPillStyle(
  tone?: InsiderInterviewTone,
): React.CSSProperties {
  switch (tone) {
    case 'TEAM_FIRST':
    case 'DETERMINED':
      return {
        backgroundColor: THEME.emeraldSoft,
        borderColor: THEME.emeraldBorder,
        color: THEME.emerald,
      };
    case 'CONFIDENT':
    case 'COMPETITIVE':
      return {
        backgroundColor: THEME.infoBg,
        borderColor: THEME.infoBorder,
        color: THEME.infoText,
      };
    case 'FRUSTRATED':
    case 'DEFENSIVE':
      return {
        backgroundColor: THEME.crimsonSoft,
        borderColor: THEME.crimsonBorder,
        color: THEME.crimson,
      };
    case 'BUSINESS_MINDED':
    case 'SPICY':
      return {
        backgroundColor: THEME.goldSoft,
        borderColor: THEME.goldBorder,
        color: THEME.gold,
      };
    case 'RESERVED':
    default:
      return {
        backgroundColor: 'rgba(148, 163, 184, 0.14)',
        borderColor: 'rgba(148, 163, 184, 0.36)',
        color: '#CBD5E1',
      };
  }
}

export function directionPillStyle(
  dir: 'Contender' | 'Bubble' | 'Rebuilding',
): React.CSSProperties {
  if (dir === 'Contender') {
    return {
      backgroundColor: THEME.emeraldSoft,
      borderColor: THEME.emeraldBorder,
      color: THEME.emerald,
    };
  }
  if (dir === 'Rebuilding') {
    return {
      backgroundColor: THEME.infoBg,
      borderColor: THEME.infoBorder,
      color: THEME.infoText,
    };
  }
  return {
    backgroundColor: THEME.goldSoft,
    borderColor: THEME.goldBorder,
    color: THEME.gold,
  };
}

export function renderDeltaChip(delta: number | null) {
  if (delta === null) {
    return (
      <span
        className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-bold uppercase"
        style={{
          backgroundColor: THEME.infoBg,
          borderColor: THEME.infoBorder,
          color: THEME.infoText,
        }}>
        NEW
      </span>
    );
  }
  if (delta > 0) {
    return (
      <span
        className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-extrabold tabular-nums"
        style={{
          backgroundColor: THEME.emeraldSoft,
          borderColor: THEME.emeraldBorder,
          color: THEME.emerald,
        }}>
        ▲ +{delta}
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span
        className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-extrabold tabular-nums"
        style={{
          backgroundColor: THEME.crimsonSoft,
          borderColor: THEME.crimsonBorder,
          color: THEME.crimson,
        }}>
        ▼ {delta}
      </span>
    );
  }
  return (
    <span
      className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold"
      style={{
        backgroundColor: THEME.surfaceRecessed,
        borderColor: THEME.borderHairline,
        color: THEME.inkMuted,
      }}>
      —
    </span>
  );
}

export function AssetSnapshotRow({
  asset,
  pitcherTools,
  onSelectPlayer,
}: {
  asset: IncomingTradeAssetSnapshot;
  pitcherTools?: {vel: number; ctl: number; mov: number} | null;
  onSelectPlayer?: () => void;
}) {
  if (asset.kind === 'PICK') {
    return (
      <div
        className="rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
        style={{
          backgroundColor: THEME.goldSoft,
          borderColor: THEME.goldBorder,
        }}>
        <span className="font-mono font-bold" style={{color: THEME.gold}}>
          {asset.name}
        </span>
        <span
          className="text-[10px] font-mono uppercase"
          style={{color: THEME.inkSecondary}}>
          Draft Pick
        </span>
      </div>
    );
  }

  const content = (
    <>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="font-bold text-[#F3F7FB] truncate group-hover:underline">
            {asset.name}
          </span>
          {asset.position && (
            <span
              className="px-1 py-0.5 rounded border text-[9.5px] font-mono font-bold"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
              }}>
              {asset.position}
            </span>
          )}
          {typeof asset.fanSentiment === 'number' && (
            <FanSentimentIconBadge scoreOverride={asset.fanSentiment} size="xs" />
          )}
        </div>
        {pitcherTools && (
          <div
            data-testid={`trade-offer-pitcher-tools-${asset.id}`}
            className="flex flex-wrap items-center gap-x-2 text-[10px] font-mono tabular-nums"
            style={{color: THEME.inkMuted}}>
            <span>
              VEL{' '}
              <strong
                style={{
                  color:
                    pitcherTools.vel >= 80 ? THEME.emerald : THEME.inkPrimary,
                }}>
                {pitcherTools.vel}
              </strong>
            </span>
            <span>
              CTL{' '}
              <strong
                style={{
                  color:
                    pitcherTools.ctl >= 80 ? THEME.emerald : THEME.inkPrimary,
                }}>
                {pitcherTools.ctl}
              </strong>
            </span>
            <span>
              MOV{' '}
              <strong
                style={{
                  color:
                    pitcherTools.mov >= 80 ? THEME.emerald : THEME.inkPrimary,
                }}>
                {pitcherTools.mov}
              </strong>
            </span>
          </div>
        )}
      </div>
      <div
        className="flex items-center gap-1.5 font-mono text-[10.5px] tabular-nums shrink-0"
        style={{color: THEME.inkSecondary}}>
        {typeof asset.age === 'number' && <span>Age {asset.age}</span>}
        {typeof asset.overall === 'number' && (
          <span className="font-bold text-[#F3F7FB]">OVR {asset.overall}</span>
        )}
        <span>
          {asset.level === 'MILB'
            ? 'MiLB'
            : formatSalaryM(asset.salaryM ?? 0.8)}
        </span>
        {onSelectPlayer && (
          <span
            aria-hidden="true"
            className="inline-flex items-center gap-0.5 pl-0.5 opacity-70 group-hover:opacity-100 transition-opacity"
            style={{color: THEME.infoText}}>
            <Info size={11} />
            <span className="text-sm leading-none">›</span>
          </span>
        )}
      </div>
    </>
  );

  if (onSelectPlayer) {
    return (
      <button
        type="button"
        data-testid={`trade-offer-player-box-${asset.id}`}
        aria-label={`Inspect ${asset.name} player card`}
        title={`Tap to open ${asset.name} Player Profile Card`}
        onClick={(e) => {
          e.stopPropagation();
          onSelectPlayer();
        }}
        className="group w-full text-left rounded-lg border border-[#223142] bg-[#121C27] px-2.5 py-2 min-h-[42px] flex flex-wrap items-center justify-between gap-1.5 text-xs hover:border-[var(--team-accent)] hover:bg-[#1A2A3B] active:scale-[0.99] transition cursor-pointer">
        {content}
      </button>
    );
  }

  return (
    <div
      className="rounded-lg border px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5 text-xs"
      style={{
        backgroundColor: THEME.cardBg,
        borderColor: THEME.borderHairline,
      }}>
      {content}
    </div>
  );
}
