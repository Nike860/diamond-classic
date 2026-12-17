import React from 'react';
import {THEME} from '../constants';
import type {DropIndicatorState} from './useLineupPointerDrag';

/**
 * Glowing 3px drop-target slot line with crisp circular end dots rendered
 * right above or below the hovered target row where the dragged batter will land.
 */
export function LineupDropIndicatorLine({
  indicator,
  accentColor = THEME.emerald,
}: {
  indicator: DropIndicatorState | null;
  accentColor?: string;
}) {
  if (!indicator) return null;
  return (
    <div
      data-testid="lineup-drop-indicator"
      aria-hidden="true"
      className="fixed z-[85] pointer-events-none flex items-center"
      style={{
        left: `${indicator.left}px`,
        top: `${indicator.top - 2}px`,
        width: `${indicator.width}px`,
        height: '4px',
      }}>
      <span
        className="w-2.5 h-2.5 rounded-full shrink-0 -ml-1"
        style={{
          backgroundColor: accentColor,
          boxShadow: `0 0 10px ${accentColor}, 0 0 4px #FFFFFF`,
        }}
      />
      <span
        className="flex-1 h-[3px] rounded-full"
        style={{
          backgroundColor: accentColor,
          boxShadow: `0 0 12px ${accentColor}, 0 0 4px rgba(255,255,255,0.75)`,
        }}
      />
      <span
        className="w-2.5 h-2.5 rounded-full shrink-0 -mr-1"
        style={{
          backgroundColor: accentColor,
          boxShadow: `0 0 10px ${accentColor}, 0 0 4px #FFFFFF`,
        }}
      />
    </div>
  );
}
