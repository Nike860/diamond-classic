import type React from 'react';
import type {MarketDemandLevel} from '../baseballTypes';
import {THEME} from '../constants';

// ============================================================================
// SHARED METER & BADGE HELPERS (DARK SLATE)
// ============================================================================

export function meterColor(val: number): string {
  if (val >= 70) return THEME.emerald;
  if (val >= 45) return THEME.gold;
  return THEME.crimson;
}

export function demandBadgeStyle(level: MarketDemandLevel): React.CSSProperties {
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

export function formatTrend(delta: number): string {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `${delta}`;
  return '0';
}
