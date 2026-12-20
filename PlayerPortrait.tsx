import {Clock, Sparkles, Star, Trophy, X} from 'lucide-react';
import React, {useId, useMemo} from 'react';
import {velocityToMph} from '../baseballEngine';
import type {
  Player,
  PlayerEthnicity,
  Position,
  SeasonState,
  StaffRole,
  Team,
} from '../baseballTypes';
import {
  DRAFT_INTERVIEW_COST_M,
  getContrastText,
  PORTRAIT_ASSETS,
  PortraitAgeBracket,
  resolveTeamPalette,
  THEME,
  TRADE_DEADLINE_DAY,
} from '../constants';
import {
  evaluateDefensiveFit,
  getPlayerAssignedFieldPosition,
} from '../defenseEngine';
import {
  computeCompletedReportSpread,
  computeProspectScoutingDays,
  getProspectScoutingView,
  getScoutingQueueSummary,
} from '../draftAndMinorsEngine';
import {
  formatCreditsM,
  getPlayerContractYearsRemaining,
  getPlayerCurrentSeasonSalaryM,
  getPlayerFutureExtensionSummary,
} from '../franchiseEngine';
import {getCombinedCareerStats} from '../historyAndRecordsEngine';
import {getScoutedPlayerView, isPlayerInjured} from '../staffEngine';
import {
  getPlayerTradeLockLabel,
  isPlayerTradeLocked,
  isTradeWindowOpen,
} from '../tradeEngine';
import {
  formatRelieverWorkloadNote,
  getPitcherStamina,
  getRelieverFreshnessStatus,
  isRelieverOrBullpenArm,
} from '../utils/bullpenFatigue';
import {
  careerStatsToBattingStats,
  computeHitterStats,
  computeLeagueHitterWoba,
  formatRate,
  formatRC,
  formatSbPct,
  formatWAR,
} from '../utils/hitterStats';
import {getPlayerParkRunFactor} from '../utils/parkWar';
import {
  careerStatsToPitchingStats,
  computeLeaguePitcherEra,
  computePitcherStats,
  formatBAA,
  formatERA,
  formatFIP,
  formatIP,
  formatPitcherWAR,
  formatRate2,
} from '../utils/pitcherStats';
import {
  AccoladeTone,
  computePlayoffBattingLine,
  computePlayoffPitchingLine,
  getPlayerAccolades,
} from '../utils/playerAccolades';
import {
  derivePortraitRecipe,
  type FaceShapeId,
  type PortraitRecipe,
} from '../utils/portraitEngine';
import {
  getFanSentimentTier,
  getPlayerFanSentimentContextNote,
  getPlayerMoraleContextNote,
  getSafeFanSentiment,
  getSafePlayerMorale,
} from '../utils/fanSentiment';
import {FanSentimentSvgIcon} from './FanSentimentBadge';
import {HeadScoutBanner} from './StaffPanel';

function almanacMoraleColor(val: number): string {
  if (val >= 75) return THEME.emerald;
  if (val >= 50) return '#38BDF8';
  if (val >= 35) return THEME.gold;
  return THEME.crimson;
}

function almanacMoraleLabel(val: number): string {
  if (val >= 80) return 'Ecstatic';
  if (val >= 65) return 'Happy';
  if (val >= 45) return 'Steady';
  if (val >= 30) return 'Unhappy';
  return 'Furious';
}

const ACCOLADE_BADGE_STYLES: Record<
  AccoladeTone,
  {bg: string; border: string; color: string}
> = {
  gold: {
    bg: 'rgba(245, 158, 11, 0.16)',
    border: 'rgba(245, 158, 11, 0.45)',
    color: '#FBBF24',
  },
  amber: {
    bg: 'rgba(212, 165, 83, 0.14)',
    border: 'rgba(212, 165, 83, 0.42)',
    color: '#E5B869',
  },
  cyan: {
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.38)',
    color: '#38BDF8',
  },
  emerald: {
    bg: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.38)',
    color: '#34D399',
  },
};

// ============================================================================
// CACHED OFFSCREEN TEAM-COLOR PORTRAIT RECOLOR UTILITY
// ============================================================================

const recolorCache = new Map<string, string>();
const inflightRecolors = new Map<string, Promise<string>>();

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) return [15, 118, 110];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

export function getPortraitAgeBracket(age: number): PortraitAgeBracket {
  if (age <= 22) return 'young';
  if (age >= 32) return 'veteran';
  return 'prime';
}

export function getPortraitAssetEntry(
  ethnicity: PlayerEthnicity,
  age: number,
): {id: string; src: string; width: number; height: number} {
  const bracket = getPortraitAgeBracket(age);
  const ethMap = PORTRAIT_ASSETS[ethnicity] ?? PORTRAIT_ASSETS.white;
  return ethMap[bracket] ?? PORTRAIT_ASSETS.white.prime;
}

export function getTeamColoredPortraitUrl(
  src: string,
  primaryColor: string,
  secondaryColor: string,
): Promise<string> {
  const cacheKey = `${src}|${primaryColor}|${secondaryColor}`;
  const cached = recolorCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const pending = inflightRecolors.get(cacheKey);
  if (pending) return pending;

  const task = new Promise<string>((resolve) => {
    if (typeof document === 'undefined') {
      resolve(src);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const targetW = 148;
        const aspect =
          img.naturalWidth > 0 && img.naturalHeight > 0
            ? img.naturalHeight / img.naturalWidth
            : 1.2;
        const targetH = Math.max(120, Math.round(targetW * aspect));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const imageData = ctx.getImageData(0, 0, targetW, targetH);
        const data = imageData.data;

        const [pR, pG, pB] = hexToRgb(primaryColor);
        const [sR, sG, sB] = hexToRgb(secondaryColor);

        const capMaxY = Math.floor(targetH * 0.39);
        const jerseyMinY = Math.floor(targetH * 0.64);

        for (let y = 0; y < targetH; y++) {
          const inCap = y <= capMaxY;
          const inJersey = y >= jerseyMinY;
          if (!inCap && !inJersey) continue;

          for (let x = 0; x < targetW; x++) {
            const idx = (y * targetW + x) * 4;
            const a = data[idx + 3];
            if (a < 28) continue;

            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const [, sat, lum] = rgbToHsl(r, g, b);

            if (inCap && sat < 0.24 && lum > 0.48) {
              const shade = Math.min(1.18, Math.max(0.45, lum * 1.12));
              const blend = lum > 0.65 ? 0.88 : 0.72;
              const tR = Math.min(255, pR * shade);
              const tG = Math.min(255, pG * shade);
              const tB = Math.min(255, pB * shade);
              data[idx] = Math.round(r * (1 - blend) + tR * blend);
              data[idx + 1] = Math.round(g * (1 - blend) + tG * blend);
              data[idx + 2] = Math.round(b * (1 - blend) + tB * blend);
            } else if (inJersey && sat < 0.22 && lum > 0.48) {
              const shade = Math.min(1.18, Math.max(0.55, lum * 1.08));
              const mixR = pR * 0.58 + sR * 0.18 + 245 * 0.24;
              const mixG = pG * 0.58 + sG * 0.18 + 245 * 0.24;
              const mixB = pB * 0.58 + sB * 0.18 + 245 * 0.24;
              const blend = lum > 0.64 ? 0.78 : 0.62;
              data[idx] = Math.round(
                r * (1 - blend) + Math.min(255, mixR * shade) * blend,
              );
              data[idx + 1] = Math.round(
                g * (1 - blend) + Math.min(255, mixG * shade) * blend,
              );
              data[idx + 2] = Math.round(
                b * (1 - blend) + Math.min(255, mixB * shade) * blend,
              );
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const url = canvas.toDataURL('image/png');
        recolorCache.set(cacheKey, url);
        resolve(url);
      } catch {
        resolve(src);
      } finally {
        inflightRecolors.delete(cacheKey);
      }
    };
    img.onerror = () => {
      inflightRecolors.delete(cacheKey);
      resolve(src);
    };
    img.src = src;
  });

  inflightRecolors.set(cacheKey, task);
  return task;
}

// ============================================================================
// ILLUSTRATED MODERN-VECTOR SVG PORTRAIT RENDERER (PLAYERS & COACHES)
// ============================================================================

export type PortraitSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<PortraitSize, string> = {
  xs: 'w-7 h-7 rounded-md',
  sm: 'w-9 h-9 rounded-lg',
  md: 'w-12 h-12 rounded-lg',
  lg: 'w-20 h-20 rounded-xl',
  xl: 'w-28 h-28 sm:w-32 sm:h-32 rounded-xl',
};

function mixHexColor(hexA: string, hexB: string, ratioB: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  const r = Math.round(r1 * (1 - t) + r2 * t);
  const g = Math.round(g1 * (1 - t) + g2 * t);
  const b = Math.round(b1 * (1 - t) + b2 * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

interface FaceGeometry {
  headPath: string;
  jawY: number;
  cheekRx: number;
  earXOffset: number;
  chinY: number;
}

const FACE_GEOMETRY_MAP: Record<FaceShapeId, FaceGeometry> = {
  classic: {
    headPath:
      'M 39 48 C 39 30 48 22 60 22 C 72 22 81 30 81 48 C 81 62 77 72 70 78 C 66 81.5 63 83 60 83 C 57 83 54 81.5 50 78 C 43 72 39 62 39 48 Z',
    jawY: 75,
    cheekRx: 21,
    earXOffset: 21,
    chinY: 83,
  },
  chiseled: {
    headPath:
      'M 38.5 47 C 38.5 29.5 47.5 22 60 22 C 72.5 22 81.5 29.5 81.5 47 L 80 61 L 73 75 L 64.5 82.5 L 55.5 82.5 L 47 75 L 40 61 Z',
    jawY: 75,
    cheekRx: 21.5,
    earXOffset: 21,
    chinY: 82.5,
  },
  broad: {
    headPath:
      'M 37 49 C 37 30 46.5 22.5 60 22.5 C 73.5 22.5 83 30 83 49 C 83 65 79.5 76 71.5 80.5 C 67 83 63.5 83.5 60 83.5 C 56.5 83.5 53 83 48.5 80.5 C 40.5 76 37 65 37 49 Z',
    jawY: 77,
    cheekRx: 23,
    earXOffset: 22.5,
    chinY: 83.5,
  },
  lean: {
    headPath:
      'M 41 47 C 41 30 49 21.5 60 21.5 C 71 21.5 79 30 79 47 C 79 61 75 72 68.5 78.5 C 65 82 62.5 83.5 60 83.5 C 57.5 83.5 55 82 51.5 78.5 C 45 72 41 61 41 47 Z',
    jawY: 75,
    cheekRx: 19,
    earXOffset: 19.5,
    chinY: 83.5,
  },
  square: {
    headPath:
      'M 38 48 C 38 30 47 22.5 60 22.5 C 73 22.5 82 30 82 48 L 81.5 68 C 81.2 74.5 76 79 69 81.2 L 60 82.5 L 51 81.2 C 44 79 38.8 74.5 38.5 68 Z',
    jawY: 76,
    cheekRx: 22,
    earXOffset: 21.5,
    chinY: 82.5,
  },
  rounded: {
    headPath:
      'M 38 50 C 38 31 47 23 60 23 C 73 23 82 31 82 50 C 82 67 75.5 78.5 66.5 81.5 C 63.8 82.5 61.8 83 60 83 C 58.2 83 56.2 82.5 53.5 81.5 C 44.5 78.5 38 67 38 50 Z',
    jawY: 76,
    cheekRx: 22,
    earXOffset: 21.5,
    chinY: 83,
  },
  long: {
    headPath:
      'M 40.5 46 C 40.5 27.5 48.5 20 60 20 C 71.5 20 79.5 27.5 79.5 46 C 79.5 62.5 75.5 74.5 68 80.5 C 65 83 62.5 84.5 60 84.5 C 57.5 84.5 55 83 52 80.5 C 44.5 74.5 40.5 62.5 40.5 46 Z',
    jawY: 77,
    cheekRx: 19.5,
    earXOffset: 20,
    chinY: 84.5,
  },
};

function IllustratedPortraitSvg({
  recipe,
  primaryColor,
  secondaryColor,
  accentColor,
  monogram,
  uid,
  compact,
}: {
  recipe: PortraitRecipe;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  monogram: string;
  uid: string;
  compact: boolean;
}) {
  const geo = FACE_GEOMETRY_MAP[recipe.faceShape];
  const primaryDark = mixHexColor(primaryColor, '#091018', 0.44);
  const primaryDeep = mixHexColor(primaryColor, '#070C12', 0.65);
  const primaryLight = mixHexColor(primaryColor, '#FFFFFF', 0.22);
  const jerseyOffWhite = '#E7EEF5';
  const jerseyShadow = '#C3D0DE';
  const ink = '#0B121B';

  const capTextColor = getContrastText(primaryColor);
  const hairBase = recipe.hairColor.base;
  const hairHi = recipe.hairColor.highlight;
  const hairSh = recipe.hairColor.shadow;
  const beardBase = recipe.facialHairGrayed ? '#77818F' : hairBase;
  const beardHi = recipe.facialHairGrayed ? '#C9D3DF' : hairHi;
  const mirrored = recipe.mirrorFacing;

  // Deterministic studio gradient direction from recipe.backdropAngle
  const angleRad = (recipe.backdropAngle * Math.PI) / 180;
  const bgX1 = `${Math.round(50 - Math.cos(angleRad) * 50)}%`;
  const bgY1 = `${Math.round(50 - Math.sin(angleRad) * 50)}%`;
  const bgX2 = `${Math.round(50 + Math.cos(angleRad) * 50)}%`;
  const bgY2 = `${Math.round(50 + Math.sin(angleRad) * 50)}%`;

  // Shoulder & neck proportions scaled by athletic build
  const neckHalf =
    recipe.buildSize === 'power'
      ? 11.2
      : recipe.buildSize === 'broad'
        ? 10.2
        : recipe.buildSize === 'lean'
          ? 8.2
          : 9.2;
  const shoulderHalf =
    recipe.buildSize === 'power'
      ? 47
      : recipe.buildSize === 'broad'
        ? 44
        : recipe.buildSize === 'lean'
          ? 38
          : 41.5;

  const wearsFullCrownHat =
    recipe.headwear === 'cap_forward' ||
    recipe.headwear === 'cap_backward' ||
    recipe.headwear === 'helmet_left' ||
    recipe.headwear === 'helmet_right';
  const wearsVisor = recipe.headwear === 'visor';

  const earL = 60 - geo.earXOffset;
  const earR = 60 + geo.earXOffset;
  const headClipId = `${uid}_hclip`;
  const bgGradId = `${uid}_bg`;
  const rimGradId = `${uid}_rim`;
  const skinGradId = `${uid}_sk`;
  const capGradId = `${uid}_cap`;
  const lensGradId = `${uid}_lens`;

  const displayMono = (monogram || 'PL').slice(0, 2).toUpperCase();

  // Expression-driven eye, brow & mouth geometry
  const eyeY = 51.5;
  const eyeLeftX = 50.5;
  const eyeRightX = 69.5;
  const eyeRy =
    recipe.eyeShape === 'sharp' ? 2.4 : recipe.eyeShape === 'open' ? 3.5 : 3.0;
  const eyeRx =
    recipe.eyeShape === 'sharp' ? 4.3 : recipe.eyeShape === 'open' ? 4.0 : 4.2;

  const renderEyebrows = () => {
    const browColor = recipe.facialHairGrayed ? '#687280' : hairBase;
    switch (recipe.expression) {
      case 'focused_glare':
        return (
          <g stroke={browColor} strokeWidth="2.4" strokeLinecap="round" fill="none">
            <path d="M 44 45.2 L 55.5 47.4" />
            <path d="M 76 45.2 L 64.5 47.4" />
          </g>
        );
      case 'fiery_grit':
        return (
          <g stroke={browColor} strokeWidth="2.7" strokeLinecap="round" fill="none">
            <path d="M 43.5 44.2 L 55.8 47.9" />
            <path d="M 76.5 44.2 L 64.2 47.9" />
          </g>
        );
      case 'analytical_stern':
        return (
          <g stroke={browColor} strokeWidth="2.3" strokeLinecap="round" fill="none">
            {mirrored ? (
              <>
                <path d="M 44 45.0 Q 50 43.2 55.5 46.6" />
                <path d="M 64.5 46.2 Q 70 44.6 76 46.2" />
              </>
            ) : (
              <>
                <path d="M 44 46.2 Q 50 44.6 55.5 46.2" />
                <path d="M 64.5 46.6 Q 70 43.2 76 45.0" />
              </>
            )}
          </g>
        );
      case 'confident_smirk':
        return (
          <g stroke={browColor} strokeWidth="2.2" strokeLinecap="round" fill="none">
            {mirrored ? (
              <>
                <path d="M 44.5 44.8 Q 50 43.6 55.2 45.4" />
                <path d="M 64.8 45.8 Q 70 44.6 75.5 46.2" />
              </>
            ) : (
              <>
                <path d="M 44.5 46.2 Q 50 44.6 55.2 45.8" />
                <path d="M 64.8 45.4 Q 70 43.6 75.5 44.8" />
              </>
            )}
          </g>
        );
      case 'charismatic_grin':
      case 'relaxed_nod':
        return (
          <g stroke={browColor} strokeWidth="2.1" strokeLinecap="round" fill="none">
            <path d="M 44.5 45.5 Q 50 43.5 55.2 45.2" />
            <path d="M 64.8 45.2 Q 70 43.5 75.5 45.5" />
          </g>
        );
      case 'stoic_calm':
      default:
        return (
          <g stroke={browColor} strokeWidth="2.2" strokeLinecap="round" fill="none">
            <path d="M 44.5 46 L 55.2 46" />
            <path d="M 64.8 46 L 75.5 46" />
          </g>
        );
    }
  };

  const renderMouth = () => {
    const lipCol = recipe.skin.lip;
    switch (recipe.expression) {
      case 'charismatic_grin':
        return (
          <g>
            <path
              d="M 52.2 68.2 Q 60 74.2 67.8 68.2 Q 60 69.8 52.2 68.2 Z"
              fill="#F8FAFC"
              stroke={lipCol}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M 53.5 72.3 Q 60 74.4 66.5 72.3"
              fill="none"
              stroke={recipe.skin.shadow}
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          </g>
        );
      case 'confident_smirk':
        return (
          <path
            d={
              mirrored
                ? 'M 52.2 67.6 Q 59 70.8 66.8 69.8'
                : 'M 53.2 69.8 Q 61 70.8 67.8 67.6'
            }
            fill="none"
            stroke={lipCol}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        );
      case 'relaxed_nod':
        return (
          <path
            d="M 53.5 69.0 Q 60 72.4 66.5 69.0"
            fill="none"
            stroke={lipCol}
            strokeWidth="2.0"
            strokeLinecap="round"
          />
        );
      case 'fiery_grit':
        return (
          <g>
            <path
              d="M 53.5 70.2 Q 60 68.6 66.5 70.2"
              fill="none"
              stroke={lipCol}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M 56.5 72.6 Q 60 73.4 63.5 72.6"
              fill="none"
              stroke={recipe.skin.deepShadow}
              strokeWidth="1.0"
              strokeLinecap="round"
              opacity="0.7"
            />
          </g>
        );
      case 'analytical_stern':
        return (
          <path
            d="M 54 69.8 L 66 69.4"
            fill="none"
            stroke={lipCol}
            strokeWidth="2.0"
            strokeLinecap="round"
          />
        );
      case 'focused_glare':
      case 'stoic_calm':
      default:
        return (
          <path
            d="M 53.5 69.5 Q 60 70.4 66.5 69.5"
            fill="none"
            stroke={lipCol}
            strokeWidth="2.0"
            strokeLinecap="round"
          />
        );
    }
  };

  const renderNose = () => {
    const sh = recipe.skin.deepShadow;
    const hi = recipe.skin.highlight;
    switch (recipe.noseShape) {
      case 'broad':
        return (
          <g>
            <path
              d="M 60 51.5 L 58.6 60.5 Q 60 62.6 63.6 61.2"
              fill="none"
              stroke={sh}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M 55.8 60.8 Q 60 63.4 64.2 60.8"
              fill="none"
              stroke={sh}
              strokeWidth="1.3"
              strokeLinecap="round"
              opacity="0.7"
            />
            <line
              x1="60.4"
              y1="52.5"
              x2="60.4"
              y2="59.5"
              stroke={hi}
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.5"
            />
          </g>
        );
      case 'strong':
        return (
          <g>
            <path
              d="M 59.5 49.5 L 57.6 60.8 Q 60 62.8 63.2 61.3"
              fill="none"
              stroke={sh}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <line
              x1="60.6"
              y1="51"
              x2="60.2"
              y2="59.6"
              stroke={hi}
              strokeWidth="1.3"
              strokeLinecap="round"
              opacity="0.55"
            />
          </g>
        );
      case 'narrow':
        return (
          <g>
            <path
              d="M 60 51 L 58.8 60.5 Q 60 62.0 62.0 60.9"
              fill="none"
              stroke={sh}
              strokeWidth="1.35"
              strokeLinecap="round"
            />
            <line
              x1="60.4"
              y1="52"
              x2="60.4"
              y2="59.2"
              stroke={hi}
              strokeWidth="1.0"
              strokeLinecap="round"
              opacity="0.5"
            />
          </g>
        );
      case 'classic':
      default:
        return (
          <g>
            <path
              d="M 60 50.8 L 58.4 60.6 Q 60 62.4 62.6 61.2"
              fill="none"
              stroke={sh}
              strokeWidth="1.45"
              strokeLinecap="round"
            />
            <line
              x1="60.5"
              y1="52"
              x2="60.4"
              y2="59.4"
              stroke={hi}
              strokeWidth="1.15"
              strokeLinecap="round"
              opacity="0.5"
            />
          </g>
        );
    }
  };

  const renderBackHair = () => {
    if (recipe.hairStyle === 'baseball_flow') {
      return (
        <g>
          {/* Flowing "baseball lettuce" locks curling out the back & sides */}
          <path
            d="M 38 47 C 31 54 28 66 32 76 C 35 73 39 71 42 74 L 46 66 Z"
            fill={hairBase}
            stroke={hairSh}
            strokeWidth="1.4"
          />
          <path
            d="M 82 47 C 89 54 92 66 88 76 C 85 73 81 71 78 74 L 74 66 Z"
            fill={hairBase}
            stroke={hairSh}
            strokeWidth="1.4"
          />
          <path
            d="M 33 61 C 32 67 34 71 37 73 M 87 61 C 88 67 86 71 83 73"
            stroke={hairHi}
            strokeWidth="1.5"
            strokeLinecap="round"
            fill="none"
            opacity="0.7"
          />
        </g>
      );
    }
    if (recipe.hairStyle === 'locs_braids') {
      return (
        <g>
          {[33.5, 37.5, 41.5, 78.5, 82.5, 86.5].map((lx, idx) => (
            <path
              key={idx}
              d={`M ${lx} 48 C ${lx + (idx < 3 ? -3.2 : 3.2)} 58 ${lx + (idx < 3 ? -2.2 : 2.2)} 70 ${lx + (idx < 3 ? -1 : 1)} ${77 + (idx % 2) * 4}`}
              stroke={hairBase}
              strokeWidth="4.4"
              strokeLinecap="round"
              fill="none"
            />
          ))}
          {[33.5, 37.5, 82.5, 86.5].map((lx, idx) => (
            <path
              key={`hi_${idx}`}
              d={`M ${lx} 51 C ${lx + (idx < 2 ? -2.4 : 2.4)} 60 ${lx + (idx < 2 ? -1.8 : 1.8)} 68 ${lx + (idx < 2 ? -0.8 : 0.8)} 75`}
              stroke={hairHi}
              strokeWidth="1.2"
              strokeDasharray="2 3"
              strokeLinecap="round"
              fill="none"
              opacity="0.65"
            />
          ))}
        </g>
      );
    }
    if (
      !wearsFullCrownHat &&
      (recipe.hairStyle === 'cropped_afro' ||
        recipe.hairStyle === 'textured_curls')
    ) {
      return (
        <ellipse
          cx="60"
          cy="34"
          rx={recipe.hairStyle === 'cropped_afro' ? 25.5 : 23.5}
          ry={recipe.hairStyle === 'cropped_afro' ? 21 : 17.5}
          fill={hairBase}
          stroke={ink}
          strokeWidth="1.3"
        />
      );
    }
    if (recipe.hairStyle === 'wavy_mop') {
      return (
        <path
          d="M 35 48 C 33 56 35 64 39 69 L 81 69 C 85 64 87 56 85 48 C 86 30 76 16 60 16 C 44 16 34 30 35 48 Z"
          fill={hairBase}
          stroke={ink}
          strokeWidth="1.2"
        />
      );
    }
    return null;
  };

  const renderFrontAndSideHair = () => {
    if (recipe.hairStyle === 'clean_bald') return null;

    // Sideburns / temple hair visible under caps & helmets
    const sideTemples = (
      <g>
        <path
          d={`M ${earL + 0.5} 40 C ${earL + 1} 45 ${earL + 1.5} 50 ${earL + 2.5} 55 L ${earL + 5} 52 C ${earL + 4.5} 46 ${earL + 4} 42 ${earL + 4} 39 Z`}
          fill={hairBase}
        />
        <path
          d={`M ${earR - 0.5} 40 C ${earR - 1} 45 ${earR - 1.5} 50 ${earR - 2.5} 55 L ${earR - 5} 52 C ${earR - 4.5} 46 ${earR - 4} 42 ${earR - 4} 39 Z`}
          fill={hairBase}
        />
        {recipe.templeGraying && (
          <g stroke="#DCE4EE" strokeWidth="1.4" strokeLinecap="round" opacity="0.82">
            <line x1={earL + 2.2} y1="43" x2={earL + 3.2} y2="50" />
            <line x1={earR - 2.2} y1="43" x2={earR - 3.2} y2="50" />
          </g>
        )}
      </g>
    );

    // If wearing forward cap or batting helmet, only side temples + fringe peek out cleanly
    if (
      recipe.headwear === 'cap_forward' ||
      recipe.headwear === 'helmet_left' ||
      recipe.headwear === 'helmet_right'
    ) {
      return (
        <g>
          {sideTemples}
          {(recipe.hairStyle === 'wavy_mop' ||
            recipe.hairStyle === 'textured_curls' ||
            recipe.hairStyle === 'baseball_flow') && (
            <path
              d="M 41 39 Q 46 43 52 39 Q 57 42 63 39 Q 71 42 78 39"
              fill="none"
              stroke={hairBase}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          )}
        </g>
      );
    }

    // Backward cap: forehead hair tuft peeking cleanly under the snapback arch
    if (recipe.headwear === 'cap_backward') {
      return (
        <g>
          {sideTemples}
          <path
            d="M 48 37 Q 54 31 60 33 Q 66 31 72 37 Q 65 39 60 38 Q 55 39 48 37 Z"
            fill={hairBase}
          />
          <path
            d="M 52 36 Q 60 33 68 36"
            stroke={hairHi}
            strokeWidth="1.4"
            fill="none"
            strokeLinecap="round"
            opacity="0.7"
          />
        </g>
      );
    }

    // Hatless or Coaching Visor: full sculpted hairstyle on top!
    switch (recipe.hairStyle) {
      case 'buzz':
        return (
          <g>
            {sideTemples}
            <path
              d="M 39.5 44 C 39.5 27.5 48 20.5 60 20.5 C 72 20.5 80.5 27.5 80.5 44 C 77.5 34 71 31 60 31 C 49 31 42.5 34 39.5 44 Z"
              fill={hairBase}
            />
          </g>
        );
      case 'tight_fade':
        return (
          <g>
            <path
              d="M 40 42 C 39.5 27 47.5 18 60 18 C 72.5 18 80.5 27 80 42 C 77 35 72 33 60 33 C 48 33 43 35 40 42 Z"
              fill={hairBase}
              stroke={ink}
              strokeWidth="1.1"
            />
            <path
              d="M 46 25 Q 60 21 74 25"
              stroke={hairHi}
              strokeWidth="2.0"
              strokeLinecap="round"
              fill="none"
              opacity="0.6"
            />
          </g>
        );
      case 'high_top':
        return (
          <g>
            <path
              d="M 42 38 L 41 16 C 41 13.5 44 12 60 12 C 76 12 79 13.5 79 16 L 78 38 C 72 33 66 32.5 60 32.5 C 54 32.5 48 33 42 38 Z"
              fill={hairBase}
              stroke={ink}
              strokeWidth="1.3"
            />
            <path
              d="M 45 18 L 75 18 M 46 23 L 74 23"
              stroke={hairHi}
              strokeWidth="1.4"
              strokeDasharray="3 3"
              opacity="0.55"
            />
          </g>
        );
      case 'textured_curls':
      case 'cropped_afro':
        return (
          <g>
            {sideTemples}
            <path
              d="M 38 43 C 35 28 44 16 60 16 C 76 16 85 28 82 43 C 77 35 71 33 60 33 C 49 33 43 35 38 43 Z"
              fill={hairBase}
              stroke={ink}
              strokeWidth="1.2"
            />
            {[46, 53, 60, 67, 74].map((cx, i) => (
              <circle
                key={i}
                cx={cx}
                cy={23 + (i % 2) * 3}
                r="3.2"
                fill={hairHi}
                opacity="0.45"
              />
            ))}
          </g>
        );
      case 'spiky_crop':
        return (
          <g>
            {sideTemples}
            <path
              d="M 39 42 L 38 29 L 44 22 L 49 16 L 56 21 L 62 14 L 68 20 L 75 17 L 82 28 L 81 42 C 75 34 68 32 60 32 C 52 32 45 34 39 42 Z"
              fill={hairBase}
              stroke={ink}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M 48 24 L 54 20 L 62 23 L 71 21"
              stroke={hairHi}
              strokeWidth="1.5"
              fill="none"
              strokeLinecap="round"
              opacity="0.6"
            />
          </g>
        );
      case 'slicked_back':
        return (
          <g>
            {sideTemples}
            <path
              d="M 38.5 45 C 37 28 45 17.5 60 17.5 C 75 17.5 83 28 81.5 45 C 78 33.5 72 30.5 60 30.5 C 48 30.5 42 33.5 38.5 45 Z"
              fill={hairBase}
              stroke={ink}
              strokeWidth="1.2"
            />
            <path
              d="M 45 25 C 52 21 68 21 75 25 M 48 29 C 55 26 65 26 72 29"
              stroke={hairHi}
              strokeWidth="1.6"
              fill="none"
              strokeLinecap="round"
              opacity="0.7"
            />
          </g>
        );
      case 'side_part':
        return (
          <g>
            {sideTemples}
            <path
              d={
                mirrored
                  ? 'M 81.5 45 C 82.5 27.5 74.5 17 59.5 17 C 45 17 37 26.5 38.5 45 C 41.5 34 47 32 54 32.5 C 63 33 71 30 75 34 C 78 36.5 80 40 81.5 45 Z'
                  : 'M 38.5 45 C 37.5 27.5 45.5 17 60.5 17 C 75 17 83 26.5 81.5 45 C 78.5 34 73 32 66 32.5 C 57 33 49 30 45 34 C 42 36.5 40 40 38.5 45 Z'
              }
              fill={hairBase}
              stroke={hairSh}
              strokeWidth="1.3"
            />
            {/* Crisp side-part line */}
            <path
              d={mirrored ? 'M 73.5 22.5 L 69 31.2' : 'M 46.5 22.5 L 51 31.2'}
              stroke={recipe.skin.base}
              strokeWidth="1.3"
              strokeLinecap="round"
              opacity="0.8"
            />
            <path
              d={
                mirrored
                  ? 'M 68 23.5 C 59 21 50 22 44 26.5'
                  : 'M 52 23.5 C 61 21 70 22 76 26.5'
              }
              stroke={hairHi}
              strokeWidth="1.6"
              fill="none"
              strokeLinecap="round"
              opacity="0.7"
            />
          </g>
        );
      case 'receding_vet':
        return (
          <g>
            {sideTemples}
            <path
              d="M 39 45 C 38.5 33 41 25 46 22.5 C 47.5 28 52.5 31 60 31 C 67.5 31 72.5 28 74 22.5 C 79 25 81.5 33 81 45 C 78.5 37 75.5 34.5 72.5 34.5 C 69 31.5 64.5 30 60 30 C 55.5 30 51 31.5 47.5 34.5 C 44.5 34.5 41.5 37 39 45 Z"
              fill={hairBase}
            />
            <path
              d="M 49 23.5 C 54 20.5 66 20.5 71 23.5 C 68 27.5 64.5 29 60 29 C 55.5 29 52 27.5 49 23.5 Z"
              fill={hairBase}
            />
            {recipe.hairColor.streak && (
              <path
                d="M 41 37 L 43.5 31 M 79 37 L 76.5 31"
                stroke={recipe.hairColor.streak}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            )}
          </g>
        );
      case 'baseball_flow':
      case 'wavy_mop':
      case 'locs_braids':
      default:
        return (
          <g>
            {sideTemples}
            <path
              d="M 37.5 45 C 36.5 26 45 16 60 16 C 75 16 83.5 26 82.5 45 C 77 35 72 34 65 35 C 58 36 53 33 46 36 C 42 37.5 39.5 41 37.5 45 Z"
              fill={hairBase}
              stroke={ink}
              strokeWidth="1.2"
            />
            <path
              d="M 45 25 Q 53 20 61 24 Q 69 20 76 26"
              stroke={hairHi}
              strokeWidth="1.7"
              fill="none"
              strokeLinecap="round"
              opacity="0.65"
            />
          </g>
        );
    }
  };

  const renderFacialHair = () => {
    switch (recipe.facialHair) {
      case 'clean':
        return null;
      case 'stubble':
        return (
          <path
            d="M 41 61 C 41 72 48 82.5 60 83 C 72 82.5 79 72 79 61 C 76 66 71 67 66 66 C 62 65 58 65 54 66 C 49 67 44 66 41 61 Z"
            fill={beardBase}
            fillOpacity="0.24"
          />
        );
      case 'soul_patch':
        return (
          <g>
            <path
              d="M 42 63 C 42.5 73 49 81.5 60 82.2 C 71 81.5 77.5 73 78 63 C 74 68 68 70 60 70 C 52 70 46 68 42 63 Z"
              fill={beardBase}
              fillOpacity="0.16"
            />
            <path
              d="M 57.5 72.5 L 62.5 72.5 L 60 77.2 Z"
              fill={beardBase}
            />
          </g>
        );
      case 'chevron_mustache':
        return (
          <path
            d="M 50.5 67.8 C 52 63.6 56.5 63.4 60 64.6 C 63.5 63.4 68 63.6 69.5 67.8 C 66.5 67.2 63 66.4 60 66.8 C 57 66.4 53.5 67.2 50.5 67.8 Z"
            fill={beardBase}
            stroke={ink}
            strokeWidth="0.7"
          />
        );
      case 'handlebar':
        return (
          <path
            d="M 47.5 69.5 C 48 65.5 52.5 63.2 60 64.6 C 67.5 63.2 72 65.5 72.5 69.5 C 72.8 72.2 71.2 73.5 69.5 72.2 C 68.8 70 67.8 67.5 60 66.8 C 52.2 67.5 51.2 70 50.5 72.2 C 48.8 73.5 47.2 72.2 47.5 69.5 Z"
            fill={beardBase}
            stroke={ink}
            strokeWidth="0.7"
          />
        );
      case 'neat_goatee':
        return (
          <g>
            <path
              d="M 51.2 67.6 C 52.8 64.0 56.5 63.8 60 64.8 C 63.5 63.8 67.2 64.0 68.8 67.6 L 67.4 76.5 C 65 81.2 62.5 83 60 83 C 57.5 83 55 81.2 52.6 76.5 Z"
              fill={beardBase}
              opacity="0.92"
            />
            <path
              d="M 54.5 68.0 C 57 67.0 63 67.0 65.5 68.0 L 64.5 73.5 C 62.5 74.6 57.5 74.6 55.5 73.5 Z"
              fill={recipe.skin.base}
            />
          </g>
        );
      case 'boxed_beard':
      case 'salt_pepper_trim':
        return (
          <g>
            <path
              d="M 39.5 56 C 40 69 45.5 80 54.5 83.2 C 57.5 84.2 62.5 84.2 65.5 83.2 C 74.5 80 80 69 80.5 56 C 78.5 62 74.5 65.5 69.5 65.5 C 66.5 63.6 63 63.6 60 64.6 C 57 63.6 53.5 63.6 50.5 65.5 C 45.5 65.5 41.5 62 39.5 56 Z"
              fill={beardBase}
              stroke={ink}
              strokeWidth="0.9"
            />
            <path
              d="M 53.5 68.2 C 57 67.0 63 67.0 66.5 68.2 L 65.5 72.8 C 62.8 73.8 57.2 73.8 54.5 72.8 Z"
              fill={recipe.skin.base}
            />
            {(recipe.facialHair === 'salt_pepper_trim' ||
              recipe.facialHairGrayed) && (
              <g
                stroke="#DCE4EE"
                strokeWidth="1.2"
                strokeLinecap="round"
                opacity="0.72">
                <line x1="45" y1="71" x2="48" y2="76" />
                <line x1="75" y1="71" x2="72" y2="76" />
                <line x1="56" y1="78" x2="64" y2="78" />
              </g>
            )}
          </g>
        );
      case 'full_beard':
        return (
          <g>
            <path
              d="M 38.5 54 C 37.5 69 43 83.5 53 87.5 C 57 89 63 89 67 87.5 C 77 83.5 82.5 69 81.5 54 C 78.5 61 74 64.5 69.5 64.8 C 66.5 63.4 63 63.4 60 64.4 C 57 63.4 53.5 63.4 50.5 64.8 C 46 64.5 41.5 61 38.5 54 Z"
              fill={beardBase}
              stroke={ink}
              strokeWidth="1.1"
            />
            <path
              d="M 54 68.0 C 57 67.0 63 67.0 66 68.0 L 65 72.2 C 62.5 73.2 57.5 73.2 55 72.2 Z"
              fill={recipe.skin.base}
            />
            <path
              d="M 46 76 Q 60 85 74 76"
              stroke={beardHi}
              strokeWidth="1.5"
              fill="none"
              strokeLinecap="round"
              opacity="0.45"
            />
          </g>
        );
      case 'scruffy_playoff':
        return (
          <g>
            <path
              d="M 38.5 56 L 38 66 L 41 73 L 45 81 L 52 86 L 60 87.5 L 68 86 L 75 81 L 79 73 L 82 66 L 81.5 56 C 78 62.5 73.5 65.5 69 65.5 C 66 63.8 63 63.8 60 64.6 C 57 63.8 54 63.8 51 65.5 C 46.5 65.5 42 62.5 38.5 56 Z"
              fill={beardBase}
              stroke={ink}
              strokeWidth="1.0"
              strokeLinejoin="round"
            />
            <path
              d="M 54 68.2 C 57 67.2 63 67.2 66 68.2 L 65 72.2 C 62.5 73.2 57.5 73.2 55 72.2 Z"
              fill={recipe.skin.base}
            />
          </g>
        );
      default:
        return null;
    }
  };

  const renderWardrobe = () => {
    const leftSh = 60 - shoulderHalf;
    const rightSh = 60 + shoulderHalf;
    const neckL = 60 - neckHalf;
    const neckR = 60 + neckHalf;

    // Coach / Staff Wardrobe (distinct dugout pullover, zip jacket, blazer, or polo)
    if (recipe.isCoach) {
      if (recipe.coachWardrobe === 'exec_blazer') {
        return (
          <g>
            {/* Tailored Dark Slate Executive Blazer */}
            <path
              d={`M ${leftSh} 122 C ${leftSh + 2} 96 ${neckL - 14} 88 ${neckL - 2} 85 L ${neckR + 2} 85 C ${neckR + 14} 88 ${rightSh - 2} 96 ${rightSh} 122 Z`}
              fill="#1E293B"
              stroke={ink}
              strokeWidth="1.6"
            />
            {/* Crisp Dress Shirt V */}
            <polygon
              points={`${neckL},86 60,114 ${neckR},86`}
              fill="#F1F5F9"
            />
            {/* Team-Colored Tie */}
            <polygon
              points="57.2,89 62.8,89 61.5,95 63.5,115 60,120 56.5,115 58.5,95"
              fill={primaryColor}
              stroke={primaryDeep}
              strokeWidth="0.7"
            />
            {/* Blazer Lapels */}
            <polygon
              points={`${neckL - 2},85 45,98 51,102 60,114 ${neckL},86`}
              fill="#2B3A50"
              stroke={ink}
              strokeWidth="1.0"
            />
            <polygon
              points={`${neckR + 2},85 75,98 69,102 60,114 ${neckR},86`}
              fill="#2B3A50"
              stroke={ink}
              strokeWidth="1.0"
            />
            {/* Team Lapel Pin */}
            <circle cx="71.5" cy="98" r="2.2" fill={secondaryColor} />
          </g>
        );
      }

      if (recipe.coachWardrobe === 'team_polo') {
        return (
          <g>
            <path
              d={`M ${leftSh} 122 C ${leftSh + 2} 97 ${neckL - 12} 89 ${neckL - 1} 86 L ${neckR + 1} 86 C ${neckR + 12} 89 ${rightSh - 2} 97 ${rightSh} 122 Z`}
              fill={primaryDark}
              stroke={ink}
              strokeWidth="1.6"
            />
            {/* Polo Collar */}
            <path
              d={`M ${neckL - 3} 85 L 55 96 L 60 92 L 65 96 L ${neckR + 3} 85 L ${neckR} 89 L 60 96 L ${neckL} 89 Z`}
              fill={primaryColor}
              stroke={ink}
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            {/* Placket & Buttons */}
            <rect
              x="57.8"
              y="93"
              width="4.4"
              height="16"
              rx="1.2"
              fill={primaryDeep}
            />
            <circle cx="60" cy="98" r="1.2" fill="#E2E8F0" />
            <circle cx="60" cy="104" r="1.2" fill="#E2E8F0" />
            {/* Chest Team Crest */}
            <circle cx="74" cy="105" r="4" fill={secondaryColor} opacity="0.9" />
          </g>
        );
      }

      // Dugout Quarter-Zip Pullover or Full-Zip Coaching Windbreaker Jacket
      const isZipJacket = recipe.coachWardrobe === 'zip_jacket';
      return (
        <g>
          {/* Jacket Body */}
          <path
            d={`M ${leftSh} 122 C ${leftSh + 1} 96 ${neckL - 14} 88 ${neckL - 2} 85 L ${neckR + 2} 85 C ${neckR + 14} 88 ${rightSh - 1} 96 ${rightSh} 122 Z`}
            fill={isZipJacket ? primaryDeep : primaryColor}
            stroke={ink}
            strokeWidth="1.6"
          />
          {/* Shoulder Athletic Panels */}
          <path
            d={`M ${leftSh + 3} 105 C ${leftSh + 6} 95 ${neckL - 10} 89 ${neckL - 2} 86 L ${neckL + 3} 94 L ${leftSh + 12} 109 Z`}
            fill={isZipJacket ? primaryColor : primaryDark}
          />
          <path
            d={`M ${rightSh - 3} 105 C ${rightSh - 6} 95 ${neckR + 10} 89 ${neckR + 2} 86 L ${neckR - 3} 94 L ${rightSh - 12} 109 Z`}
            fill={isZipJacket ? primaryColor : primaryDark}
          />
          {/* Accent Shoulder Piping */}
          <path
            d={`M ${neckL - 2} 87 L ${leftSh + 9} 107 M ${neckR + 2} 87 L ${rightSh - 9} 107`}
            stroke={secondaryColor}
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.88"
          />
          {/* Raised Athletic Zip Collar */}
          <path
            d={`M ${neckL - 3} 84 L ${neckL + 2} 95 L 60 98 L ${neckR - 2} 95 L ${neckR + 3} 84 L ${neckR} 92 L 60 95 L ${neckL} 92 Z`}
            fill={primaryDark}
            stroke={ink}
            strokeWidth="1.1"
          />
          {/* Center Zipper Line & Metallic Pull */}
          <line
            x1="60"
            y1="96"
            x2="60"
            y2={isZipJacket ? '121' : '111'}
            stroke="#CBD5E1"
            strokeWidth="1.6"
            strokeDasharray="2 1.2"
          />
          <rect
            x="58.4"
            y="96.5"
            width="3.2"
            height="4.8"
            rx="1"
            fill="#F1F5F9"
            stroke={ink}
            strokeWidth="0.7"
          />
          {/* Small Dugout Chest Monogram Badge */}
          {!compact && (
            <g>
              <rect
                x="69.5"
                y="101.5"
                width="12"
                height="9.5"
                rx="2.5"
                fill={primaryColor}
                stroke={secondaryColor}
                strokeWidth="1.0"
              />
              <text
                x="75.5"
                y="108.3"
                textAnchor="middle"
                fill={capTextColor}
                fontSize="5.8"
                fontWeight="800"
                fontFamily="sans-serif">
                {displayMono}
              </text>
            </g>
          )}
        </g>
      );
    }

    // Active Player Baseball Jersey (4 authentic team-colored patterns)
    const isLightBase =
      recipe.jerseyPattern === 'pinstripe' || recipe.jerseyPattern === 'raglan';
    const bodyFill = isLightBase ? jerseyOffWhite : primaryColor;
    const sleeveFill =
      recipe.jerseyPattern === 'raglan'
        ? primaryColor
        : recipe.jerseyPattern === 'vest_accent'
          ? primaryDeep
          : bodyFill;
    const pipingCol = isLightBase ? primaryColor : secondaryColor;

    return (
      <g>
        {/* Base Jersey Torso & Shoulders */}
        <path
          d={`M ${leftSh} 122 C ${leftSh + 1} 97 ${neckL - 14} 89 ${neckL - 1} 86 L ${neckR + 1} 86 C ${neckR + 14} 89 ${rightSh - 1} 97 ${rightSh} 122 Z`}
          fill={bodyFill}
          stroke={ink}
          strokeWidth="1.6"
        />

        {/* Raglan or Vest Contrasting Sleeves */}
        {(recipe.jerseyPattern === 'raglan' ||
          recipe.jerseyPattern === 'vest_accent') && (
          <g>
            <path
              d={`M ${leftSh} 122 C ${leftSh + 1} 97 ${neckL - 14} 89 ${neckL - 1} 86 L ${leftSh + 15} 122 Z`}
              fill={sleeveFill}
              stroke={ink}
              strokeWidth="1.1"
            />
            <path
              d={`M ${rightSh} 122 C ${rightSh - 1} 97 ${neckR + 14} 89 ${neckR + 1} 86 L ${rightSh - 15} 122 Z`}
              fill={sleeveFill}
              stroke={ink}
              strokeWidth="1.1"
            />
          </g>
        )}

        {/* Classic Vertical Pinstripes */}
        {recipe.jerseyPattern === 'pinstripe' && (
          <g stroke={primaryColor} strokeWidth="1.1" opacity="0.45">
            <line x1="34" y1="96" x2="34" y2="121" />
            <line x1="42" y1="91" x2="42" y2="121" />
            <line x1="50" y1="90" x2="50" y2="121" />
            <line x1="70" y1="90" x2="70" y2="121" />
            <line x1="78" y1="91" x2="78" y2="121" />
            <line x1="86" y1="96" x2="86" y2="121" />
          </g>
        )}

        {/* Team Crew-Neck Undershirt */}
        <path
          d={`M ${neckL} 86 Q 60 100 ${neckR} 86 L ${neckR + 2} 91 Q 60 106 ${neckL - 2} 91 Z`}
          fill={primaryDark}
          stroke={ink}
          strokeWidth="1.0"
        />

        {/* Button-Down Jersey V-Neck Piping & Placket */}
        <path
          d={`M ${neckL - 2} 86 L 60 106 L ${neckR + 2} 86`}
          fill="none"
          stroke={pipingCol}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1="60"
          y1="106"
          x2="60"
          y2="121"
          stroke={pipingCol}
          strokeWidth="2.2"
        />
        <circle
          cx="60"
          cy="111.5"
          r="1.35"
          fill={isLightBase ? jerseyShadow : '#F8FAFC'}
        />
        <circle
          cx="60"
          cy="117.5"
          r="1.35"
          fill={isLightBase ? jerseyShadow : '#F8FAFC'}
        />

        {/* Subtle Chest Team Monogram Accent */}
        {!compact && (
          <text
            x="73"
            y="112"
            textAnchor="middle"
            fill={isLightBase ? primaryColor : secondaryColor}
            fontSize="7.2"
            fontWeight="900"
            fontFamily="sans-serif"
            opacity="0.9">
            {displayMono}
          </text>
        )}

        {/* Optional Gold or Silver Chain peeking at collar */}
        {recipe.neckAccessory !== 'none' && (
          <path
            d={`M ${neckL + 1} 88 Q 60 101.5 ${neckR - 1} 88`}
            fill="none"
            stroke={
              recipe.neckAccessory === 'gold_chain' ? '#FBBF24' : '#E2E8F0'
            }
            strokeWidth="2.1"
            strokeDasharray="2.5 1.1"
            strokeLinecap="round"
          />
        )}
      </g>
    );
  };

  const renderEyeBlack = () => {
    if (recipe.eyeBlack === 'none') return null;
    if (recipe.eyeBlack === 'double_bar') {
      return (
        <g fill="#111827" opacity="0.88">
          <rect x="44.8" y="56.6" width="9.8" height="1.9" rx="0.8" transform="rotate(6 49.7 57.5)" />
          <rect x="45.6" y="59.3" width="8.2" height="1.6" rx="0.7" transform="rotate(6 49.7 60.1)" />
          <rect x="65.4" y="56.6" width="9.8" height="1.9" rx="0.8" transform="rotate(-6 70.3 57.5)" />
          <rect x="66.2" y="59.3" width="8.2" height="1.6" rx="0.7" transform="rotate(-6 70.3 60.1)" />
        </g>
      );
    }
    return (
      <g fill="#111827" opacity="0.85">
        <path d="M 44.5 57.4 Q 49.8 59.8 55.0 58.2 L 54.6 60.6 Q 49.5 62.0 44.8 59.6 Z" />
        <path d="M 75.5 57.4 Q 70.2 59.8 65.0 58.2 L 65.4 60.6 Q 70.5 62.0 75.2 59.6 Z" />
      </g>
    );
  };

  const renderEyewear = () => {
    if (recipe.eyewear === 'none') return null;

    if (recipe.eyewear === 'athletic_shades') {
      return (
        <g>
          {/* Sleek Athletic Wraparound Sunglasses */}
          <path
            d="M 40.5 48.2 L 79.5 48.2 L 78.2 54.8 C 77.6 56.8 75.0 57.8 70.2 57.6 C 65.4 57.4 62.8 55.2 61.5 52.5 L 58.5 52.5 C 57.2 55.2 54.6 57.4 49.8 57.6 C 45.0 57.8 42.4 56.8 41.8 54.8 Z"
            fill={`url(#${lensGradId})`}
            stroke={accentColor}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Crisp Diagonal Lens Reflection Glints */}
          <path
            d="M 45.2 49.6 L 49.8 49.6 L 46.8 55.8 L 43.4 55.8 Z"
            fill="#FFFFFF"
            opacity="0.34"
          />
          <path
            d="M 66.2 49.6 L 70.8 49.6 L 67.8 55.8 L 64.4 55.8 Z"
            fill="#FFFFFF"
            opacity="0.34"
          />
          {/* Temples */}
          <line x1="39" y1="49.5" x2="41.5" y2="49.5" stroke={accentColor} strokeWidth="2.0" />
          <line x1="78.5" y1="49.5" x2="81" y2="49.5" stroke={accentColor} strokeWidth="2.0" />
        </g>
      );
    }

    if (recipe.eyewear === 'round_glasses') {
      return (
        <g>
          <circle
            cx="50"
            cy="52"
            r="6.2"
            fill="rgba(226, 232, 240, 0.14)"
            stroke="#CBD5E1"
            strokeWidth="1.6"
          />
          <circle
            cx="70"
            cy="52"
            r="6.2"
            fill="rgba(226, 232, 240, 0.14)"
            stroke="#CBD5E1"
            strokeWidth="1.6"
          />
          <path
            d="M 56.2 51.6 Q 60 50.2 63.8 51.6"
            stroke="#CBD5E1"
            strokeWidth="1.5"
            fill="none"
          />
          <line x1="39.5" y1="50.5" x2="43.8" y2="51.2" stroke="#CBD5E1" strokeWidth="1.4" />
          <line x1="76.2" y1="51.2" x2="80.5" y2="50.5" stroke="#CBD5E1" strokeWidth="1.4" />
          <line x1="46.5" y1="49" x2="49" y2="51.5" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.55" strokeLinecap="round" />
          <line x1="66.5" y1="49" x2="69" y2="51.5" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.55" strokeLinecap="round" />
        </g>
      );
    }

    if (recipe.eyewear === 'half_rim_glasses') {
      return (
        <g>
          <rect
            x="43.2"
            y="47.8"
            width="13.8"
            height="8.2"
            rx="2.6"
            fill="rgba(226, 232, 240, 0.12)"
            stroke="rgba(203, 213, 225, 0.35)"
            strokeWidth="0.9"
          />
          <rect
            x="63.0"
            y="47.8"
            width="13.8"
            height="8.2"
            rx="2.6"
            fill="rgba(226, 232, 240, 0.12)"
            stroke="rgba(203, 213, 225, 0.35)"
            strokeWidth="0.9"
          />
          {/* Bold Top Half-Rim Bar */}
          <path
            d="M 42.8 48.6 L 57.2 48.6 M 62.8 48.6 L 77.2 48.6 M 57 49.4 Q 60 48.2 63 49.4"
            stroke="#94A3B8"
            strokeWidth="2.0"
            strokeLinecap="round"
            fill="none"
          />
          <line x1="39.5" y1="49.5" x2="43.2" y2="49.5" stroke="#94A3B8" strokeWidth="1.5" />
          <line x1="76.8" y1="49.5" x2="80.5" y2="49.5" stroke="#94A3B8" strokeWidth="1.5" />
          <line x1="45.5" y1="50" x2="48.5" y2="53.5" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.5" strokeLinecap="round" />
          <line x1="65.5" y1="50" x2="68.5" y2="53.5" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.5" strokeLinecap="round" />
        </g>
      );
    }

    // classic_glasses
    return (
      <g>
        <rect
          x="43.0"
          y="47.4"
          width="14.2"
          height="9.0"
          rx="2.8"
          fill="rgba(226, 232, 240, 0.13)"
          stroke="#1E293B"
          strokeWidth="2.0"
        />
        <rect
          x="62.8"
          y="47.4"
          width="14.2"
          height="9.0"
          rx="2.8"
          fill="rgba(226, 232, 240, 0.13)"
          stroke="#1E293B"
          strokeWidth="2.0"
        />
        <path
          d="M 57.2 50.2 Q 60 49 62.8 50.2"
          stroke="#1E293B"
          strokeWidth="1.9"
          fill="none"
        />
        <line x1="39.5" y1="49.8" x2="43.0" y2="49.8" stroke="#1E293B" strokeWidth="1.8" />
        <line x1="77.0" y1="49.8" x2="80.5" y2="49.8" stroke="#1E293B" strokeWidth="1.8" />
        <line x1="45.5" y1="49.6" x2="48.5" y2="53.4" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.5" strokeLinecap="round" />
        <line x1="65.5" y1="49.6" x2="68.5" y2="53.4" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.5" strokeLinecap="round" />
      </g>
    );
  };

  const renderHeadwear = () => {
    if (recipe.headwear === 'none') return null;

    if (recipe.headwear === 'cap_forward') {
      return (
        <g>
          {/* Cap Crown */}
          <path
            d="M 36.5 39.5 C 36.5 21 46 13.5 60 13.5 C 74 13.5 83.5 21 83.5 39.5 Z"
            fill={`url(#${capGradId})`}
            stroke={ink}
            strokeWidth="1.5"
          />
          {/* Subtle 6-panel seam lines */}
          <path
            d="M 48.5 16.5 C 46.5 24 46 31 46 38 M 71.5 16.5 C 73.5 24 74 31 74 38"
            stroke={primaryDeep}
            strokeWidth="1.0"
            fill="none"
            opacity="0.55"
          />
          {/* Top Squatchee Button */}
          <ellipse cx="60" cy="13.5" rx="3.2" ry="1.8" fill={secondaryColor} stroke={ink} strokeWidth="0.9" />
          {/* Curved Cap Brim + Under-Brim Shadow */}
          <path
            d="M 33.5 40.5 C 44 35.2 76 35.2 86.5 40.5 C 85 43.4 76 41.2 60 41.2 C 44 41.2 35 43.4 33.5 40.5 Z"
            fill={primaryDark}
            stroke={ink}
            strokeWidth="1.3"
          />
          <path
            d="M 35 39.5 C 46 34.4 74 34.4 85 39.5"
            fill="none"
            stroke={secondaryColor}
            strokeWidth="1.4"
            opacity="0.88"
          />
          {/* Team Monogram on Crown */}
          <text
            x="60"
            y="30.6"
            textAnchor="middle"
            fill={capTextColor}
            fontSize={compact ? '11.5' : '10.8'}
            fontWeight="900"
            fontFamily="sans-serif"
            letterSpacing="0.4">
            {displayMono}
          </text>
        </g>
      );
    }

    if (recipe.headwear === 'cap_backward') {
      return (
        <g>
          {/* Rear Brim peeking neatly behind ear (left or right based on mirrorFacing) */}
          <path
            d={
              mirrored
                ? 'M 41 34 L 27 36.5 C 25.5 37.5 26.2 40.8 29.5 41.5 L 41 41 Z'
                : 'M 79 34 L 93 36.5 C 94.5 37.5 93.8 40.8 90.5 41.5 L 79 41 Z'
            }
            fill={primaryDark}
            stroke={ink}
            strokeWidth="1.3"
          />
          {/* Backward Dome */}
          <path
            d="M 36.5 40.5 C 36.5 21 46 13.5 60 13.5 C 74 13.5 83.5 21 83.5 40.5 L 72 40.5 C 71 34 66.5 31 60 31 C 53.5 31 49 34 48 40.5 Z"
            fill={`url(#${capGradId})`}
            stroke={ink}
            strokeWidth="1.5"
          />
          {/* Snapback Strap across Arch */}
          <rect
            x="50"
            y="36.2"
            width="20"
            height="3.2"
            rx="1.4"
            fill={primaryDark}
            stroke={secondaryColor}
            strokeWidth="0.9"
          />
          <ellipse cx="60" cy="13.5" rx="3.0" ry="1.6" fill={secondaryColor} stroke={ink} strokeWidth="0.8" />
        </g>
      );
    }

    if (recipe.headwear === 'helmet_left' || recipe.headwear === 'helmet_right') {
      const flapLeft = recipe.headwear === 'helmet_left';
      return (
        <g>
          {/* Glossy Batting Helmet Shell */}
          <path
            d="M 35.5 43 C 35 20.5 45.5 12.5 60 12.5 C 74.5 12.5 85 20.5 84.5 43 L 82.5 44 C 75 37.2 45 37.2 37.5 44 Z"
            fill={`url(#${capGradId})`}
            stroke={ink}
            strokeWidth="1.6"
          />
          {/* Single Batting Ear Flap */}
          {flapLeft ? (
            <path
              d="M 35.5 41 C 34.2 50 35.5 59.5 41.5 63.5 L 44.5 59 C 41.5 55.5 41 49 41.5 42 Z"
              fill={primaryColor}
              stroke={ink}
              strokeWidth="1.3"
            />
          ) : (
            <path
              d="M 84.5 41 C 85.8 50 84.5 59.5 78.5 63.5 L 75.5 59 C 78.5 55.5 79 49 78.5 42 Z"
              fill={primaryColor}
              stroke={ink}
              strokeWidth="1.3"
            />
          )}
          {/* Helmet Gloss Highlight Arc */}
          <path
            d="M 44 21 C 50 15.8 66 15.5 74 20.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity="0.32"
          />
          {/* Short Glossy Helmet Brim */}
          <path
            d="M 34 40.5 C 45 35.5 75 35.5 86 40.5 C 83.5 42.6 74 40.8 60 40.8 C 46 40.8 36.5 42.6 34 40.5 Z"
            fill={primaryDark}
            stroke={ink}
            strokeWidth="1.2"
          />
          {/* Team Decal */}
          <text
            x="60"
            y="30.5"
            textAnchor="middle"
            fill={capTextColor}
            fontSize="10.2"
            fontWeight="900"
            fontFamily="sans-serif">
            {displayMono}
          </text>
        </g>
      );
    }

    if (wearsVisor) {
      return (
        <g>
          {/* Open-Top Coaching Visor Band */}
          <path
            d="M 37.5 39.5 L 38 32.5 C 46 29.8 74 29.8 82 32.5 L 82.5 39.5 Z"
            fill={primaryColor}
            stroke={ink}
            strokeWidth="1.3"
          />
          {/* Wide Visor Brim */}
          <path
            d="M 33.5 40.2 C 44 35.2 76 35.2 86.5 40.2 C 84.5 43.2 75 41.0 60 41.0 C 45 41.0 35.5 43.2 33.5 40.2 Z"
            fill={primaryDark}
            stroke={ink}
            strokeWidth="1.25"
          />
          <path
            d="M 35 39.2 C 46 34.4 74 34.4 85 39.2"
            fill="none"
            stroke={secondaryColor}
            strokeWidth="1.3"
            opacity="0.9"
          />
          <text
            x="60"
            y="36.2"
            textAnchor="middle"
            fill={capTextColor}
            fontSize="7.4"
            fontWeight="900"
            fontFamily="sans-serif">
            {displayMono}
          </text>
        </g>
      );
    }

    return null;
  };

  const renderCoachGear = () => {
    if (!recipe.isCoach || recipe.coachGear === 'none') return null;

    if (recipe.coachGear === 'headset') {
      return (
        <g>
          {/* Dugout Headset Band & Ear Cup + Boom Mic */}
          {!wearsFullCrownHat && (
            <path
              d="M 36.5 52 C 35 28 45 14 60 14 C 75 14 85 28 83.5 52"
              fill="none"
              stroke="#1E293B"
              strokeWidth="2.4"
            />
          )}
          <rect
            x={mirrored ? earR - 1 : earL - 5.5}
            y="45"
            width="6.5"
            height="13.5"
            rx="3"
            fill="#1E293B"
            stroke={accentColor}
            strokeWidth="1.1"
          />
          <path
            d={
              mirrored
                ? `M ${earR + 2} 57.5 C ${earR - 1} 68 74 72 64.5 72.2`
                : `M ${earL - 2} 57.5 C ${earL + 1} 68 46 72 55.5 72.2`
            }
            fill="none"
            stroke="#334155"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <ellipse
            cx={mirrored ? 63.5 : 56.5}
            cy="72.2"
            rx="2.6"
            ry="1.8"
            fill="#0F172A"
            stroke="#94A3B8"
            strokeWidth="0.7"
          />
        </g>
      );
    }

    if (recipe.coachGear === 'lanyard_whistle') {
      return (
        <g>
          {/* Team Lanyard Strap + Silver Whistle */}
          <path
            d="M 49 87 L 58.2 110 M 71 87 L 61.8 110"
            stroke={secondaryColor}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <rect
            x="57.2"
            y="109"
            width="5.6"
            height="4.4"
            rx="1.6"
            fill="#E2E8F0"
            stroke={ink}
            strokeWidth="0.9"
          />
          <circle cx="63.4" cy="111.5" r="2.1" fill="#CBD5E1" stroke={ink} strokeWidth="0.8" />
        </g>
      );
    }

    // clipboard corner in lower-right foreground
    if (recipe.coachGear === 'clipboard' && !compact) {
      return (
        <g transform="translate(81, 96) rotate(-8)">
          <rect
            x="0"
            y="3"
            width="24"
            height="25"
            rx="2.5"
            fill="#92623A"
            stroke={ink}
            strokeWidth="1.3"
          />
          <rect x="2.5" y="6.5" width="19" height="19.5" rx="1" fill="#F1F5F9" />
          <rect x="7.5" y="1" width="9" height="4.5" rx="1.2" fill="#94A3B8" stroke={ink} strokeWidth="0.9" />
          <line x1="5.5" y1="11" x2="18.5" y2="11" stroke="#64748B" strokeWidth="1.2" />
          <line x1="5.5" y1="15" x2="16.5" y2="15" stroke="#64748B" strokeWidth="1.2" />
          <line x1="5.5" y1="19" x2="18" y2="19" stroke="#64748B" strokeWidth="1.2" />
        </g>
      );
    }

    return null;
  };

  return (
    <svg
      viewBox="0 0 120 120"
      className="w-full h-full block"
      aria-hidden="true">
      <defs>
        <linearGradient id={bgGradId} x1={bgX1} y1={bgY1} x2={bgX2} y2={bgY2}>
          <stop offset="0%" stopColor={primaryDeep} />
          <stop offset="56%" stopColor="#121C27" />
          <stop offset="100%" stopColor={mixHexColor(secondaryColor, '#0A1118', 0.72)} />
        </linearGradient>
        <radialGradient
          id={rimGradId}
          cx={mirrored ? '22%' : '78%'}
          cy="28%"
          r="65%">
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.34" />
          <stop offset="60%" stopColor={primaryColor} stopOpacity="0.1" />
          <stop offset="100%" stopColor="#0A1118" stopOpacity="0" />
        </radialGradient>
        <linearGradient
          id={skinGradId}
          x1={mirrored ? '80%' : '20%'}
          y1="15%"
          x2={mirrored ? '12%' : '88%'}
          y2="85%">
          <stop offset="0%" stopColor={recipe.skin.highlight} />
          <stop offset="48%" stopColor={recipe.skin.base} />
          <stop offset="100%" stopColor={recipe.skin.shadow} />
        </linearGradient>
        <linearGradient id={capGradId} x1="20%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor={primaryLight} />
          <stop offset="45%" stopColor={primaryColor} />
          <stop offset="100%" stopColor={primaryDark} />
        </linearGradient>
        <linearGradient id={lensGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="55%" stopColor={mixHexColor(primaryColor, '#0F172A', 0.55)} />
          <stop offset="100%" stopColor="#091018" />
        </linearGradient>
        <clipPath id={headClipId}>
          <path d={geo.headPath} />
        </clipPath>
      </defs>

      {/* 1. Studio Dark-Slate Backdrop + Team Rim Glow */}
      <rect width="120" height="120" fill={`url(#${bgGradId})`} />
      <rect width="120" height="120" fill={`url(#${rimGradId})`} />
      {/* Subtle Geometric Editorial Corner Accent */}
      <path
        d="M 0 92 L 32 120 L 0 120 Z"
        fill={primaryColor}
        opacity="0.18"
      />
      <path
        d="M 120 0 L 120 34 L 94 0 Z"
        fill={accentColor}
        opacity="0.14"
      />

      {/* 2. Back Hair Layer */}
      {renderBackHair()}

      {/* 3. Shoulders & Wardrobe (Player Jersey or Coach Jacket/Blazer) */}
      {renderWardrobe()}

      {/* 4. Neck & Under-Chin Shadow */}
      <path
        d={`M ${60 - neckHalf} 72 L ${60 - neckHalf} 90 Q 60 99 ${60 + neckHalf} 90 L ${60 + neckHalf} 72 Z`}
        fill={recipe.skin.shadow}
        stroke={ink}
        strokeWidth="1.3"
      />
      <ellipse
        cx="60"
        cy="82.5"
        rx={neckHalf * 0.96}
        ry="5.5"
        fill={recipe.skin.deepShadow}
        opacity="0.58"
      />

      {/* 5. Ears */}
      <g>
        <ellipse
          cx={earL}
          cy="55"
          rx="4.2"
          ry="6.6"
          fill={recipe.skin.shadow}
          stroke={ink}
          strokeWidth="1.3"
        />
        <path
          d={`M ${earL - 1.2} 52.5 Q ${earL + 1} 55 ${earL - 0.8} 58`}
          stroke={recipe.skin.deepShadow}
          strokeWidth="1.2"
          fill="none"
          strokeLinecap="round"
        />
        <ellipse
          cx={earR}
          cy="55"
          rx="4.2"
          ry="6.6"
          fill={recipe.skin.shadow}
          stroke={ink}
          strokeWidth="1.3"
        />
        <path
          d={`M ${earR + 1.2} 52.5 Q ${earR - 1} 55 ${earR + 0.8} 58`}
          stroke={recipe.skin.deepShadow}
          strokeWidth="1.2"
          fill="none"
          strokeLinecap="round"
        />
      </g>

      {/* 6. Head & Sculpted Editorial Shading */}
      <path
        d={geo.headPath}
        fill={`url(#${skinGradId})`}
        stroke={ink}
        strokeWidth="1.5"
      />
      {/* Directional Team Rim Highlight along Cheek & Jaw */}
      <g clipPath={`url(#${headClipId})`}>
        <path
          d={
            mirrored
              ? 'M 46 26 C 39 36 38 62 48 82 L 34 82 L 34 24 Z'
              : 'M 74 26 C 81 36 82 62 72 82 L 86 82 L 86 24 Z'
          }
          fill={accentColor}
          opacity="0.16"
        />
        {/* Soft Studio Forehead/Cheek Highlight */}
        <ellipse
          cx={mirrored ? 69 : 51}
          cy="44"
          rx="8"
          ry="11"
          fill={recipe.skin.highlight}
          opacity="0.28"
        />
        {/* Subtle Cheekbone Sculpting */}
        <path
          d="M 42 58 Q 47 64 52 62 M 78 58 Q 73 64 68 62"
          stroke={recipe.skin.shadow}
          strokeWidth="1.4"
          fill="none"
          strokeLinecap="round"
          opacity="0.45"
        />
        {/* Subtle Cap / Brim Cast Shadow across Upper Forehead */}
        {(recipe.headwear === 'cap_forward' ||
          recipe.headwear === 'helmet_left' ||
          recipe.headwear === 'helmet_right' ||
          recipe.headwear === 'visor') && (
          <path
            d="M 36 39 Q 60 44.5 84 39 L 84 44.5 Q 60 48.5 36 44.5 Z"
            fill="#0A1118"
            opacity="0.2"
          />
        )}
      </g>

      {/* 7. Age-Aware Character Lines (32+ Veterans & Older Coaches) */}
      {recipe.ageLinesLevel >= 1 && (
        <g
          stroke={recipe.skin.deepShadow}
          strokeLinecap="round"
          fill="none"
          opacity={recipe.ageLinesLevel >= 3 ? 0.52 : recipe.ageLinesLevel === 2 ? 0.38 : 0.24}>
          {/* Nasolabial / Smile Character Lines */}
          <path d="M 52 62.5 Q 50 66.5 51.5 70" strokeWidth="1.05" />
          <path d="M 68 62.5 Q 70 66.5 68.5 70" strokeWidth="1.05" />
          {/* Forehead / Brow Lines for Veterans & Senior Coaches */}
          {recipe.ageLinesLevel >= 2 && (
            <>
              <path d="M 51 39.8 Q 60 38.8 69 39.8" strokeWidth="0.95" />
              <path d="M 43.2 52.8 L 41.2 53.6 M 76.8 52.8 L 78.8 53.6" strokeWidth="0.9" />
            </>
          )}
          {recipe.ageLinesLevel >= 3 && (
            <>
              <path d="M 53 36.8 Q 60 36.0 67 36.8" strokeWidth="0.9" />
              <path d="M 46.5 56.2 Q 50 57.5 53.8 56.4 M 66.2 56.4 Q 70 57.5 73.5 56.2" strokeWidth="0.9" />
            </>
          )}
        </g>
      )}

      {/* 8. Facial Hair Layer (Behind Mouth) */}
      {renderFacialHair()}

      {/* 9. Eyes & Brows */}
      <g>
        {/* Sclera */}
        <ellipse cx={eyeLeftX} cy={eyeY} rx={eyeRx} ry={eyeRy} fill="#F8FAFC" />
        <ellipse cx={eyeRightX} cy={eyeY} rx={eyeRx} ry={eyeRy} fill="#F8FAFC" />
        {/* Iris & Pupil */}
        <circle cx={eyeLeftX + 0.2} cy={eyeY} r={eyeRy * 0.78} fill={recipe.irisColor} />
        <circle cx={eyeRightX - 0.2} cy={eyeY} r={eyeRy * 0.78} fill={recipe.irisColor} />
        <circle cx={eyeLeftX + 0.2} cy={eyeY} r={eyeRy * 0.42} fill="#090D12" />
        <circle cx={eyeRightX - 0.2} cy={eyeY} r={eyeRy * 0.42} fill="#090D12" />
        {/* Catchlights */}
        <circle cx={eyeLeftX - 0.8} cy={eyeY - 0.9} r="0.85" fill="#FFFFFF" />
        <circle cx={eyeRightX - 1.1} cy={eyeY - 0.9} r="0.85" fill="#FFFFFF" />
        {/* Crisp Upper Eyelid Lash Line */}
        <path
          d={`M ${eyeLeftX - eyeRx - 0.4} ${eyeY - 0.4} Q ${eyeLeftX} ${eyeY - eyeRy - 1.2} ${eyeLeftX + eyeRx + 0.3} ${eyeY - 0.2}`}
          fill="none"
          stroke={ink}
          strokeWidth="1.45"
          strokeLinecap="round"
        />
        <path
          d={`M ${eyeRightX - eyeRx - 0.3} ${eyeY - 0.2} Q ${eyeRightX} ${eyeY - eyeRy - 1.2} ${eyeRightX + eyeRx + 0.4} ${eyeY - 0.4}`}
          fill="none"
          stroke={ink}
          strokeWidth="1.45"
          strokeLinecap="round"
        />
      </g>
      {renderEyebrows()}

      {/* 10. Nose & Mouth */}
      {renderNose()}
      {renderMouth()}

      {/* 11. Under-Eye Black (Players Only) */}
      {renderEyeBlack()}

      {/* 12. Front & Side Hair */}
      {renderFrontAndSideHair()}

      {/* 13. Eyewear (Athletic Shades or Coach Prescription Glasses) */}
      {renderEyewear()}

      {/* 14. Headwear (Forward Cap, Backward Cap, Batting Helmet, Visor, or None) */}
      {renderHeadwear()}

      {/* 15. Coach Foreground Gear (Headset / Lanyard / Clipboard) */}
      {renderCoachGear()}
    </svg>
  );
}

export interface PlayerPortraitProps {
  id?: string;
  name: string;
  ethnicity?: PlayerEthnicity;
  age: number;
  position?: Position;
  jerseyNumber?: number;
  portraitSeed?: number;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  teamMonogram?: string;
  isCoach?: boolean;
  staffRole?: StaffRole;
  size?: PortraitSize;
  showJerseyBadge?: boolean;
  eager?: boolean;
  className?: string;
}

export function PlayerPortrait({
  id,
  name,
  ethnicity,
  age,
  position,
  jerseyNumber,
  portraitSeed = 0,
  primaryColor,
  secondaryColor,
  accentColor,
  teamMonogram,
  isCoach = false,
  staffRole,
  size = 'sm',
  showJerseyBadge = false,
  className = '',
}: PlayerPortraitProps) {
  const rawUid = useId();
  const safeUid = useMemo(() => rawUid.replace(/[^a-zA-Z0-9_-]/g, ''), [rawUid]);

  const effectivePrimary = primaryColor ?? (isCoach || staffRole ? '#334860' : '#2563EB');
  const effectiveSecondary = secondaryColor ?? '#F59E0B';
  const effectiveAccent = accentColor ?? mixHexColor(effectivePrimary, '#FFFFFF', 0.32);
  const resolvedCoach = Boolean(isCoach || staffRole);
  const resolvedMonogram = teamMonogram || 'PL';

  const recipe = useMemo(
    () =>
      derivePortraitRecipe({
        id,
        name,
        age,
        ethnicity,
        portraitSeed,
        position,
        isCoach: resolvedCoach,
        staffRole,
      }),
    [id, name, age, ethnicity, portraitSeed, position, resolvedCoach, staffRole],
  );

  const isCompact = size === 'xs' || size === 'sm';

  return (
    <div
      role="img"
      aria-label={name}
      data-portrait-mode={resolvedCoach ? 'coach' : 'player'}
      data-portrait-seed={recipe.masterSeed}
      className={`relative shrink-0 overflow-hidden select-none border ${SIZE_CLASSES[size]} ${className}`}
      style={{
        borderColor: `${effectivePrimary}AA`,
        backgroundColor: '#121C27',
      }}>
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] z-10 pointer-events-none"
        style={{backgroundColor: effectivePrimary}}
      />

      <IllustratedPortraitSvg
        recipe={recipe}
        primaryColor={effectivePrimary}
        secondaryColor={effectiveSecondary}
        accentColor={effectiveAccent}
        monogram={resolvedMonogram}
        uid={safeUid}
        compact={isCompact}
      />

      {showJerseyBadge && typeof jerseyNumber === 'number' && !resolvedCoach && (
        <span
          className="absolute bottom-0.5 right-0.5 z-10 px-1 py-[1px] rounded text-[9px] leading-none font-mono font-bold shadow-sm border border-white/25"
          style={{
            backgroundColor: effectivePrimary,
            color: getContrastText(effectivePrimary),
          }}>
          #{jerseyNumber}
        </span>
      )}
    </div>
  );
}

// ============================================================================
// PLAYER ALMANAC CARD MODAL (DARK SLATE)
// ============================================================================

export function PlayerAlmanacModal({
  season,
  player,
  team,
  canDraftNow,
  onDraftProspect,
  onScoutProspect,
  onCancelScouting,
  onInterviewProspect,
  onCallUp,
  onSendDown,
  onNegotiate,
  onTradeFor,
  onComparePlayer,
  onToggleTradeBlock,
  onClose,
}: {
  season: SeasonState;
  player: Player;
  team: Team | null;
  canDraftNow?: boolean;
  onDraftProspect?: (prospectId: string) => void;
  onScoutProspect?: (prospectId: string) => void;
  onCancelScouting?: (prospectId: string) => void;
  onInterviewProspect?: (prospectId: string) => void;
  onCallUp?: (player: Player) => void;
  onSendDown?: (player: Player) => void;
  onNegotiate?: (playerId: string, isFreeAgent: boolean) => void;
  onTradeFor?: (player: Player, partnerTeamId: string) => void;
  onComparePlayer?: (player: Player, teamId?: string) => void;
  onToggleTradeBlock?: (player: Player) => void;
  onClose: () => void;
}) {
  const isPitcher =
    player.role === 'SP' || player.role === 'RP' || player.role === 'CL';
  const isUserOrg = Boolean(team && team.id === season.userTeamId);
  const isMinor = player.level === 'MILB';
  const isFreeAgent = player.teamId === 'FA' || player.level === 'FA';
  const isDraftProspect = player.level === 'DRAFT';
  const showPitcherFreshness = !isDraftProspect && isPitcher;
  const pitcherStam = showPitcherFreshness ? getPitcherStamina(player) : 100;
  const pitcherFreshness = showPitcherFreshness
    ? getRelieverFreshnessStatus(pitcherStam)
    : null;
  const isBullpenRole = isRelieverOrBullpenArm(player);
  const levelDisplayLabel = isMinor
    ? 'Minor League'
    : isDraftProspect
      ? 'Draft Prospect'
      : isFreeAgent
        ? 'Free Agent'
        : 'PLB';

  const mlbBat = player.batting;
  const mlbPit = player.pitching;
  const milbBat = player.minorStats?.batting;
  const milbPit = player.minorStats?.pitching;

  const hasMlbStats = !isPitcher
    ? (mlbBat?.pa ?? 0) > 0 || (mlbBat?.g ?? 0) > 0
    : (mlbPit?.outs ?? 0) > 0 || (mlbPit?.g ?? 0) > 0;
  const hasMinorStats = !isPitcher
    ? (milbBat?.pa ?? 0) > 0 || (milbBat?.g ?? 0) > 0
    : (milbPit?.outs ?? 0) > 0 || (milbPit?.g ?? 0) > 0;

  const career = getCombinedCareerStats(player);
  const hasCareerMlb = !isPitcher
    ? career.AB > 0 || career.G > 0
    : career.outsPitched > 0 || career.pitcherG > 0;
  const playoffBatStats = useMemo(
    () => computePlayoffBattingLine(player.careerPlayoffs?.batting),
    [player.careerPlayoffs?.batting],
  );
  const playoffPitStats = useMemo(
    () => computePlayoffPitchingLine(player.careerPlayoffs?.pitching),
    [player.careerPlayoffs?.pitching],
  );
  const hasPlayoffStats = !isPitcher
    ? playoffBatStats.g > 0
    : playoffPitStats.g > 0;
  const accolades = useMemo(
    () => getPlayerAccolades(player, season),
    [player, season],
  );
  const lgWoba = useMemo(
    () => computeLeagueHitterWoba(season.teams),
    [season.teams],
  );
  const lgEra = useMemo(
    () => computeLeaguePitcherEra(season.teams),
    [season.teams],
  );
  const playerParkRunFactor = getPlayerParkRunFactor(player, season.teams);
  const seasonBatStats = useMemo(
    () =>
      computeHitterStats(mlbBat, {
        defenseRating: player.defense,
        position: player.position,
        lgWoba,
        parkRunFactor: playerParkRunFactor,
      }),
    [mlbBat, player.defense, player.position, lgWoba, playerParkRunFactor],
  );
  const careerBatStats = useMemo(
    () =>
      computeHitterStats(careerStatsToBattingStats(career), {
        defenseRating: player.defense,
        position: player.position,
        lgWoba,
        isCareer: true,
      }),
    [career, player.defense, player.position, lgWoba],
  );
  const minorBatStats = useMemo(
    () =>
      computeHitterStats(milbBat, {
        defenseRating: player.defense,
        position: player.position,
        lgWoba,
      }),
    [milbBat, player.defense, player.position, lgWoba],
  );
  const seasonPitStats = useMemo(
    () =>
      computePitcherStats(mlbPit, {
        role: player.role,
        lgEra,
        parkRunFactor: playerParkRunFactor,
      }),
    [mlbPit, player.role, lgEra, playerParkRunFactor],
  );
  const careerPitStats = useMemo(
    () =>
      computePitcherStats(careerStatsToPitchingStats(career), {
        role: player.role,
        lgEra,
        isCareer: true,
      }),
    [career, player.role, lgEra],
  );
  const minorPitStats = useMemo(
    () =>
      computePitcherStats(milbPit, {
        role: player.role,
        lgEra,
      }),
    [milbPit, player.role, lgEra],
  );

  const teamPal = team ? resolveTeamPalette(team) : null;
  const primaryColor = teamPal?.primaryColor ?? '#334860';
  const secondaryColor = teamPal?.secondaryColor ?? '#F59E0B';

  const userTeam = season.teams[season.userTeamId];
  const userHeadScout = userTeam?.staff?.headScout;
  const userCash = userTeam?.finances?.cashReserve ?? 0;
  const canAffordInterview = userCash >= DRAFT_INTERVIEW_COST_M;
  const interviewCostLabel = formatCreditsM(DRAFT_INTERVIEW_COST_M);
  const scoutScope: 'OWN_PLB' | 'OWN_MILB' | 'EXTERNAL' =
    isUserOrg && !isMinor
      ? 'OWN_PLB'
      : isUserOrg && isMinor
        ? 'OWN_MILB'
        : 'EXTERNAL';
  const scouted = getScoutedPlayerView(player, userHeadScout, scoutScope);
  const prospectView = isDraftProspect
    ? getProspectScoutingView(player, userHeadScout)
    : null;
  const spreadLabel = prospectView
    ? prospectView.isRevealed && prospectView.spread > 0
      ? ` ±${prospectView.spread}`
      : ''
    : scouted.spread > 0
      ? ` ±${scouted.spread}`
      : '';
  const prospectScoutDays = isDraftProspect
    ? computeProspectScoutingDays(player, userHeadScout?.grade ?? 50)
    : 2;
  const daysUntilDraft = Math.max(
    0,
    (season.draft?.dayIndex ?? 109) - season.currentDayIndex,
  );
  const queueSummary = isDraftProspect
    ? getScoutingQueueSummary(season.draft, daysUntilDraft)
    : null;
  const queueEntry = queueSummary?.itemMap.get(player.id) ?? null;
  const completedSpread = computeCompletedReportSpread(
    userHeadScout?.grade ?? 50,
  );
  const injured = isPlayerInjured(player);
  const tradeWindowOpen = isTradeWindowOpen(season);
  const tradeLocked = isPlayerTradeLocked(player, season.year);
  const tradeLockNote = getPlayerTradeLockLabel(player, season.year);
  const tradeUnavailable = tradeLocked || !tradeWindowOpen;
  const tradeUnavailableLabel = !tradeWindowOpen
    ? 'Deadline Passed'
    : (tradeLockNote ?? 'Trade Locked');
  const tradeUnavailableTitle = !tradeWindowOpen
    ? `Trade Deadline passed after Day ${TRADE_DEADLINE_DAY}`
    : (tradeLockNote ?? `Open Trade Machine for ${player.name}`);
  const isOtherClubPlayer = Boolean(
    team &&
      team.id !== season.userTeamId &&
      (player.level === 'PLB' || player.level === 'MILB'),
  );
  const assignedFieldPos =
    team && player.level === 'PLB'
      ? getPlayerAssignedFieldPosition(team, player.id)
      : null;
  const activeFieldFit = assignedFieldPos
    ? evaluateDefensiveFit(player, assignedFieldPos)
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Player Almanac Card: ${player.name}`}
      data-playground-modal="true"
      className="fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[calc(100dvh-16px)] sm:max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Non-Scrolling Sticky Header */}
        <div
          className="px-3 sm:px-4 py-2 sm:py-2.5 border-b flex items-start sm:items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
            <div className="flex items-start sm:items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
              <span
                className="w-2 sm:w-2.5 h-7 rounded-sm shrink-0 mt-0.5 sm:mt-0"
                style={{backgroundColor: teamPal?.badgeBg ?? primaryColor}}
              />
              <div className="min-w-0 flex-1">
                <h2
                  className="text-base sm:text-lg font-extrabold uppercase tracking-tight break-words leading-tight"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {player.name}
                </h2>
                <p
                  className="text-xs font-mono break-words leading-tight"
                  style={{color: THEME.inkSecondary}}>
                  {team
                    ? `${team.city} ${team.mascot} (${team.code})`
                    : isDraftProspect
                      ? `${season.year} Draft Prospect`
                      : 'Free Agent'}{' '}
                  · {player.position} · #{player.jerseyNumber} ·{' '}
                  <strong style={{color: THEME.emerald}}>
                    {levelDisplayLabel}
                  </strong>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onComparePlayer && (
                <button
                  type="button"
                  data-testid="player-card-compare-btn"
                  onClick={() => {
                    onClose();
                    onComparePlayer(player, team?.id);
                  }}
                  aria-label={`Compare ${player.name} side-by-side`}
                  title={`Compare ${player.name} side-by-side`}
                  className="min-h-[40px] min-w-[40px] sm:min-w-0 sm:px-3 rounded-xl border text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors hover:opacity-95 shrink-0"
                  style={{
                    backgroundColor: THEME.infoBg,
                    borderColor: THEME.infoBorder,
                    color: THEME.infoText,
                  }}>
                  <span aria-hidden="true">⇄</span>
                  <span className="hidden sm:inline">Compare</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Player Card"
                className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                <X size={18} />
              </button>
            </div>
          </div>

        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-2.5 sm:p-4 space-y-2">
            {/* Head Scout Banner */}
            {isDraftProspect && prospectView ? (
              <div
                className="rounded-xl border px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{
                  backgroundColor:
                    prospectView.status === 'interviewed'
                      ? THEME.goldSoft
                      : prospectView.status === 'scouted'
                        ? THEME.emeraldSoft
                        : prospectView.status === 'scouting'
                          ? THEME.infoBg
                          : THEME.surfaceRecessed,
                  borderColor:
                    prospectView.status === 'interviewed'
                      ? THEME.goldBorder
                      : prospectView.status === 'scouted'
                        ? THEME.emeraldBorder
                        : prospectView.status === 'scouting'
                          ? THEME.infoBorder
                          : THEME.borderHairline,
                }}>
                <span className="font-bold flex items-center gap-1.5">
                  {prospectView.status === 'interviewed' ? (
                    <>
                      <Star size={14} color={THEME.gold} fill={THEME.gold} />
                      <span style={{color: THEME.gold}}>
                        1-on-1 Interview Complete · Pinpoint (±0) Profile
                      </span>
                    </>
                  ) : prospectView.status === 'scouted' ? (
                    <>
                      <Sparkles size={14} color={THEME.emerald} />
                      <span style={{color: THEME.emerald}}>
                        Scouting Report Complete · ±{prospectView.spread}{' '}
                        Accuracy
                      </span>
                    </>
                  ) : prospectView.status === 'scouting' ? (
                    <>
                      <Clock size={14} color={THEME.infoText} />
                      <span style={{color: THEME.infoText}}>
                        {queueEntry?.isActive
                          ? `Active #1 in Queue · ${queueEntry.daysRemaining} of ${queueEntry.daysTotal}d left`
                          : queueEntry
                            ? `Queued #${queueEntry.position} · ${queueEntry.daysRemaining}d work (ETA ${queueEntry.cumulativeEtaDays}d${!queueEntry.finishesBeforeDraft && season.draft?.status === 'UPCOMING' ? ' · After Draft' : ''})`
                            : `Queued · ${prospectView.daysRemaining}d remaining`}
                      </span>
                    </>
                  ) : (
                    <>
                      <Clock size={14} color={THEME.inkMuted} />
                      <span style={{color: THEME.inkSecondary}}>
                        Unscouted Prospect · Wide Public Estimate (±
                        {prospectView.spread})
                      </span>
                    </>
                  )}
                </span>
                <span
                  className="text-[11px] font-mono"
                  style={{color: THEME.inkSecondary}}>
                  Cash: {formatCreditsM(userCash)}
                </span>
              </div>
            ) : (
              scoutScope !== 'OWN_PLB' && (
                <HeadScoutBanner
                  headScout={userHeadScout}
                  halfSpread={scoutScope === 'OWN_MILB'}
                  compact
                  contextLabel={
                    scoutScope === 'OWN_MILB'
                      ? 'Internal prospect projection'
                      : 'External scouting report'
                  }
                />
              )
            )}

            {/* Active Injury Alert Banner */}
            {injured && player.injury && (
              <div
                className="rounded-xl border px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{
                  backgroundColor: THEME.crimsonSoft,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                <span className="font-bold">
                  INJURED LIST · {player.injury.type}
                </span>
                <span className="font-mono font-bold tabular-nums">
                  {player.injury.daysRemaining} of {player.injury.totalDays}d
                  remaining
                </span>
              </div>
            )}

            {/* Hero Profile Block: Row at every width on top; ratings & contract go full-width below portrait on <sm and stay in right column on sm+ */}
            <div className="grid grid-cols-[7rem_minmax(0,1fr)] sm:grid-cols-[8rem_minmax(0,1fr)] items-start gap-x-3 sm:gap-x-4 gap-y-2">
              <div className="col-start-1 row-start-1 sm:row-span-3 w-28 sm:w-32 shrink-0">
                <PlayerPortrait
                  id={player.id}
                  name={player.name}
                  ethnicity={player.ethnicity}
                  age={player.age}
                  position={player.position}
                  jerseyNumber={player.jerseyNumber}
                  portraitSeed={player.portraitSeed}
                  primaryColor={primaryColor}
                  secondaryColor={secondaryColor}
                  accentColor={teamPal?.accentColor}
                  teamMonogram={teamPal?.monogram}
                  size="xl"
                  showJerseyBadge
                  eager
                />
              </div>

              <div className="col-start-2 row-start-1 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 text-[11px] font-mono">
                  <span
                    className="px-2 py-0.5 rounded font-bold"
                    style={{
                      backgroundColor: '#EDF4FC',
                      color: '#0A1118',
                    }}>
                    OVR{' '}
                    {prospectView
                      ? `${prospectView.ovrDisplay}${spreadLabel}`
                      : `${scouted.overall.displayed}${spreadLabel}`}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded border font-bold"
                    style={{
                      backgroundColor: prospectView
                        ? !prospectView.isRevealed
                          ? THEME.surfaceRecessed
                          : prospectView.potMid >= 85
                            ? THEME.emeraldSoft
                            : THEME.goldSoft
                        : scouted.potential.displayed >= 85
                          ? THEME.emeraldSoft
                          : THEME.goldSoft,
                      borderColor: prospectView
                        ? !prospectView.isRevealed
                          ? THEME.borderHairline
                          : prospectView.potMid >= 85
                            ? THEME.emeraldBorder
                            : THEME.goldBorder
                        : scouted.potential.displayed >= 85
                          ? THEME.emeraldBorder
                          : THEME.goldBorder,
                      color: prospectView
                        ? !prospectView.isRevealed
                          ? THEME.inkSecondary
                          : prospectView.potMid >= 85
                            ? THEME.emerald
                            : THEME.gold
                        : scouted.potential.displayed >= 85
                          ? THEME.emerald
                          : THEME.gold,
                    }}>
                    POT{' '}
                    {prospectView
                      ? `${prospectView.potDisplay}${spreadLabel}${prospectView.scoutingGrade ? ` (${prospectView.scoutingGrade})` : ''}`
                      : `${scouted.potential.displayed}${spreadLabel}${player.scoutingGrade ? ` (${player.scoutingGrade})` : ''}`}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded border"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    Age {player.age}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded border"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    B/T {player.bats}/{player.throws}
                  </span>
                  {showPitcherFreshness && pitcherFreshness && !injured && (
                    <span
                      data-testid="player-card-stamina-pill"
                      className="px-2 py-0.5 rounded border font-extrabold tabular-nums"
                      style={{
                        backgroundColor: pitcherFreshness.bg,
                        borderColor: pitcherFreshness.border,
                        color: pitcherFreshness.color,
                      }}>
                      {pitcherStam}% {pitcherFreshness.label}
                    </span>
                  )}
                  {player.isAllStar && (
                    <span
                      className="px-2 py-0.5 rounded border font-bold"
                      style={{
                        backgroundColor: THEME.goldSoft,
                        borderColor: THEME.goldBorder,
                        color: THEME.gold,
                      }}>
                      ★ All-Star
                    </span>
                  )}
                  {(() => {
                    const seasonPotg = player.potgAwards ?? 0;
                    const careerPotg = Math.max(
                      seasonPotg,
                      player.careerPotgAwards ?? 0,
                    );
                    if (careerPotg <= 0) return null;
                    const label =
                      seasonPotg > 0 && careerPotg > seasonPotg
                        ? `★ ${seasonPotg} POTG (${careerPotg} Car.)`
                        : seasonPotg > 0
                          ? `★ ${seasonPotg} POTG`
                          : `★ ${careerPotg} Career POTG`;
                    return (
                      <span
                        data-testid="player-card-potg-pill"
                        title={
                          careerPotg > seasonPotg
                            ? `Player of the Game: ${seasonPotg} this season · ${careerPotg} career`
                            : `Player of the Game: ${seasonPotg} this season`
                        }
                        className="px-2 py-0.5 rounded border font-bold tabular-nums"
                        style={{
                          background:
                            'linear-gradient(90deg, rgba(245, 158, 11, 0.18), rgba(16, 185, 129, 0.16))',
                          borderColor: 'rgba(245, 158, 11, 0.45)',
                          color: '#FBBF24',
                        }}>
                        {label}
                      </span>
                    );
                  })()}
                  {player.onTradeBlock && isUserOrg && (
                    <span
                      data-testid="player-card-on-trade-block-badge"
                      className="px-2 py-0.5 rounded border font-bold"
                      style={{
                        backgroundColor: THEME.goldSoft,
                        borderColor: THEME.goldBorder,
                        color: THEME.gold,
                      }}>
                      TRADE BLOCK
                    </span>
                  )}
                  {assignedFieldPos && activeFieldFit && (
                    <span
                      className="px-2 py-0.5 rounded border font-bold"
                      style={{
                        backgroundColor:
                          activeFieldFit.status === 'natural'
                            ? THEME.emeraldSoft
                            : activeFieldFit.status === 'secondary'
                              ? THEME.goldSoft
                              : THEME.crimsonSoft,
                        borderColor:
                          activeFieldFit.status === 'natural'
                            ? THEME.emeraldBorder
                            : activeFieldFit.status === 'secondary'
                              ? THEME.goldBorder
                              : THEME.crimsonBorder,
                        color:
                          activeFieldFit.status === 'natural'
                            ? THEME.emerald
                            : activeFieldFit.status === 'secondary'
                              ? THEME.gold
                              : THEME.crimson,
                      }}>
                      Field: {assignedFieldPos}
                      {activeFieldFit.status !== 'natural'
                        ? ` (${activeFieldFit.label})`
                        : ''}
                    </span>
                  )}
                </div>
              </div>

              {/* Ratings Table (Locked Scouting State preserved identically) */}
              <div className="col-span-2 sm:col-span-1 sm:col-start-2 min-w-0">
                {prospectView && !prospectView.isRevealed ? (
                  <div
                    className="rounded-xl border p-2.5 sm:p-3 space-y-1 text-xs"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                    }}>
                    <div className="font-bold">
                      {prospectView.status === 'scouting'
                        ? queueEntry?.isActive
                          ? `Active #1 Assignment — ${queueEntry.daysRemaining} of ${queueEntry.daysTotal}d remaining`
                          : queueEntry
                            ? `Queued #${queueEntry.position} — ${queueEntry.daysRemaining}d report (Cumulative ETA ${queueEntry.cumulativeEtaDays}d)`
                            : `Scouting Queued — ${prospectView.daysRemaining}d remaining`
                        : 'Tool Grades Locked (Unscouted)'}
                    </div>
                    <p style={{color: THEME.inkSecondary}}>
                      {prospectView.status === 'scouting'
                        ? `Your Head Scout works sequentially one prospect at a time. Tool grades (${isPitcher ? 'VEL, CTL, MOV, DEF' : 'CON, PWR, SPD, DEF'}) and ±${completedSpread} ratings unlock once this report finishes, or pay ${interviewCostLabel} to bypass the queue immediately.`
                        : `Queue ${player.name} for a ${prospectScoutDays}-day sequential Head Scout report${queueSummary && queueSummary.totalQueuedDays > 0 ? ` (+${queueSummary.totalQueuedDays}d currently ahead in queue)` : ''}, or conduct a paid 1-on-1 Interview (${interviewCostLabel}) for instant exact (±0) ratings and a Makeup report.`}
                    </p>
                  </div>
                ) : (() => {
                  const ratingCols = isPitcher
                    ? [
                        {
                          label: 'VELO',
                          val: prospectView
                            ? (prospectView.velocity ?? 50)
                            : scouted.velocity.displayed,
                          spread: prospectView
                            ? prospectView.spread
                            : scouted.velocity.spread,
                          sub: `${velocityToMph(
                            prospectView
                              ? (prospectView.velocity ?? 50)
                              : scouted.velocity.displayed,
                          )}`,
                          isLiveStam: false,
                        },
                        {
                          label: 'CTRL',
                          val: prospectView
                            ? (prospectView.control ?? 50)
                            : scouted.control.displayed,
                          spread: prospectView
                            ? prospectView.spread
                            : scouted.control.spread,
                          sub: undefined,
                          isLiveStam: false,
                        },
                        {
                          label: 'MOV',
                          val: prospectView
                            ? (prospectView.movement ?? 50)
                            : scouted.movement.displayed,
                          spread: prospectView
                            ? prospectView.spread
                            : scouted.movement.spread,
                          sub: undefined,
                          isLiveStam: false,
                        },
                        {
                          label: 'STAM',
                          val: prospectView
                            ? (prospectView.stamina ?? player.stamina)
                            : showPitcherFreshness
                              ? pitcherStam
                              : player.stamina,
                          spread: 0,
                          sub: undefined,
                          isLiveStam: showPitcherFreshness && !prospectView,
                        },
                        {
                          label: 'DEF',
                          val: prospectView
                            ? (prospectView.defense ?? 50)
                            : scouted.defense.displayed,
                          spread: prospectView
                            ? prospectView.spread
                            : scouted.defense.spread,
                          sub: undefined,
                          isLiveStam: false,
                        },
                      ]
                    : [
                        {
                          label: 'CON',
                          val: prospectView
                            ? (prospectView.contact ?? 50)
                            : scouted.contact.displayed,
                          spread: prospectView
                            ? prospectView.spread
                            : scouted.contact.spread,
                          sub: undefined,
                          isLiveStam: false,
                        },
                        {
                          label: 'PWR',
                          val: prospectView
                            ? (prospectView.power ?? 50)
                            : scouted.power.displayed,
                          spread: prospectView
                            ? prospectView.spread
                            : scouted.power.spread,
                          sub: undefined,
                          isLiveStam: false,
                        },
                        {
                          label: 'SPD',
                          val: prospectView
                            ? (prospectView.speed ?? 50)
                            : scouted.speed.displayed,
                          spread: prospectView
                            ? prospectView.spread
                            : scouted.speed.spread,
                          sub: undefined,
                          isLiveStam: false,
                        },
                        {
                          label: 'DEF',
                          val: prospectView
                            ? (prospectView.defense ?? 50)
                            : scouted.defense.displayed,
                          spread: prospectView
                            ? prospectView.spread
                            : scouted.defense.spread,
                          sub: undefined,
                          isLiveStam: false,
                        },
                        {
                          label: 'VELO',
                          val: prospectView
                            ? (prospectView.velocity ?? 50)
                            : scouted.velocity.displayed,
                          spread: prospectView
                            ? prospectView.spread
                            : scouted.velocity.spread,
                          sub: undefined,
                          isLiveStam: false,
                        },
                        {
                          label: 'CTRL',
                          val: prospectView
                            ? (prospectView.control ?? 50)
                            : scouted.control.displayed,
                          spread: prospectView
                            ? prospectView.spread
                            : scouted.control.spread,
                          sub: undefined,
                          isLiveStam: false,
                        },
                        {
                          label: 'STAM',
                          val: prospectView
                            ? (prospectView.stamina ?? player.stamina)
                            : player.stamina,
                          spread: 0,
                          sub: undefined,
                          isLiveStam: false,
                        },
                      ];

                  return (
                    <div
                      className="rounded-xl border overflow-hidden"
                      style={{
                        borderColor: THEME.borderHairline,
                        backgroundColor: THEME.surfaceRecessed,
                      }}>
                      <table
                        data-testid="player-card-ratings-grid"
                        className="table-fixed w-full border-collapse text-center font-mono tabular-nums">
                        <thead>
                          <tr>
                            {ratingCols.map((attr, idx) => {
                              const isElite =
                                !attr.isLiveStam && attr.val >= 80;
                              return (
                                <th
                                  key={attr.label}
                                  className={`px-0.5 pt-1.5 pb-0.5 text-[9.5px] sm:text-[10px] font-bold uppercase tracking-tight leading-none whitespace-nowrap ${
                                    idx > 0 ? 'border-l' : ''
                                  }`}
                                  style={{
                                    color: THEME.inkMuted,
                                    backgroundColor: isElite
                                      ? THEME.emeraldSoft
                                      : THEME.surfaceRecessed,
                                    borderColor: THEME.borderHairline,
                                  }}>
                                  {attr.label}
                                </th>
                              );
                            })}
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            {ratingCols.map((attr, idx) => {
                              const isElite =
                                !attr.isLiveStam && attr.val >= 80;
                              const valColor =
                                attr.isLiveStam && pitcherFreshness
                                  ? pitcherFreshness.color
                                  : attr.val >= 80
                                    ? THEME.emerald
                                    : attr.val >= 65
                                      ? THEME.inkPrimary
                                      : THEME.inkSecondary;
                              return (
                                <td
                                  key={attr.label}
                                  data-testid={`player-card-attr-${attr.label.toLowerCase()}`}
                                  className={`px-0.5 pt-0.5 pb-1 align-top ${
                                    idx > 0 ? 'border-l' : ''
                                  }`}
                                  style={{
                                    backgroundColor: isElite
                                      ? THEME.emeraldSoft
                                      : THEME.surfaceRecessed,
                                    borderColor: THEME.borderHairline,
                                  }}>
                                  <div
                                    className={`${
                                      isPitcher
                                        ? 'text-xs sm:text-sm'
                                        : 'text-[11px] sm:text-sm'
                                    } font-bold leading-tight whitespace-nowrap`}
                                    style={{color: valColor}}>
                                    {attr.val}
                                    {attr.isLiveStam ? '%' : ''}
                                    {attr.sub && attr.spread > 0 && (
                                      <span
                                        className="text-[9px] font-normal ml-0.5"
                                        style={{color: THEME.inkMuted}}>
                                        ±{attr.spread}
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    className="text-[9px] leading-[12px] min-h-[12px] h-[12px] whitespace-nowrap"
                                    style={{color: THEME.inkMuted}}>
                                    {attr.sub
                                      ? `${attr.sub} mph`
                                      : attr.spread > 0
                                        ? `±${attr.spread}`
                                        : '\u00A0'}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>

              {/* Contract, Origin & Draft Pedigree */}
              <div className="col-span-2 sm:col-span-1 sm:col-start-2 min-w-0">
                <div
                  className="rounded-xl border px-2.5 py-1.5 text-xs space-y-1"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span style={{color: THEME.inkSecondary}}>
                        {isDraftProspect
                          ? `Origin: ${player.origin ?? 'Amateur Showcase'}`
                          : isFreeAgent
                            ? `Market Status: Free Agent`
                            : (player.contract?.yearsRemaining ?? 1) <= 0
                              ? `Contract: ${formatCreditsM(getPlayerCurrentSeasonSalaryM(player))} (Prev)`
                              : `Contract: ${formatCreditsM(getPlayerCurrentSeasonSalaryM(player))} · ${getPlayerContractYearsRemaining(player)}y left`}
                      </span>
                      {!isDraftProspect &&
                        !isFreeAgent &&
                        (player.contract?.yearsRemaining ?? 1) <= 0 && (
                          <span
                            data-testid="player-card-expiring-badge"
                            className="bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded uppercase tracking-wider leading-none">
                            0 yr · EXPIRING
                          </span>
                        )}
                      {!isDraftProspect &&
                        !isFreeAgent &&
                        (() => {
                          const extInfo = getPlayerFutureExtensionSummary(
                            player,
                            season.year,
                          );
                          if (!extInfo) return null;
                          return (
                            <span
                              data-testid="player-card-ext-tag"
                              title={`Extension kicks in ${extInfo.startsYear}–${extInfo.endsYear} after current deal expires`}
                              className="px-1.5 py-0.5 rounded border text-[10px] font-bold"
                              style={{
                                backgroundColor: THEME.emeraldSoft,
                                borderColor: THEME.emeraldBorder,
                                color: THEME.emerald,
                              }}>
                              +{extInfo.extensionYears} yr ext @{' '}
                              {formatCreditsM(extInfo.extensionSalaryM)} (
                              {extInfo.startsYear})
                            </span>
                          );
                        })()}
                    </div>
                    {player.draftInfo && (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-bold text-[10px]"
                        style={{
                          backgroundColor: THEME.goldSoft,
                          borderColor: THEME.goldBorder,
                          color: THEME.gold,
                        }}>
                        <Trophy size={11} />
                        {player.draftInfo.year} Rd {player.draftInfo.round} (#
                        {player.draftInfo.overallPick} ·{' '}
                        {player.draftInfo.draftedBy})
                      </span>
                    )}
                  </div>
                  {(!prospectView || prospectView.isRevealed) &&
                    player.scoutBlurb && (
                      <p
                        className="text-xs italic leading-snug"
                        style={{color: THEME.inkSecondary}}>
                        &ldquo;{player.scoutBlurb}&rdquo;
                      </p>
                    )}
                  {prospectView?.status === 'interviewed' &&
                    prospectView.interviewMakeupTrait && (
                      <div
                        className="rounded-lg border p-1.5 mt-0.5 space-y-0.5"
                        style={{
                          backgroundColor: THEME.goldSoft,
                          borderColor: THEME.goldBorder,
                        }}>
                        <div
                          className="text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1"
                          style={{color: THEME.gold}}>
                          <Star
                            size={11}
                            color={THEME.gold}
                            fill={THEME.gold}
                          />
                          1-on-1 Interview Makeup Report:{' '}
                          {prospectView.interviewMakeupTrait}
                        </div>
                        {prospectView.interviewNote && (
                          <p
                            className="text-[11px] leading-snug"
                            style={{color: THEME.inkPrimary}}>
                            {prospectView.interviewNote}
                          </p>
                        )}
                      </div>
                    )}
                </div>
              </div>
            </div>

            {/* Unified Pitcher Persistent Stamina & Freshness Card (SP, RP, CL — Pro & Minors) */}
            {showPitcherFreshness && pitcherFreshness && (
              <div
                data-testid="player-card-bullpen-freshness"
                className="rounded-xl border px-2.5 py-1.5 space-y-1"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor:
                    pitcherFreshness.tier === 'GASSED'
                      ? THEME.crimsonBorder
                      : pitcherFreshness.tier === 'TIRED'
                        ? THEME.goldBorder
                        : THEME.borderHairline,
                }}>
                {/* Row 1: Title + Status Pill */}
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span
                    className="text-[10px] sm:text-[10.5px] font-mono font-extrabold uppercase tracking-wider min-w-0"
                    style={{color: THEME.inkSecondary}}>
                    {player.role === 'SP'
                      ? 'Starter Stamina & Freshness'
                      : 'Bullpen Stamina & Freshness'}
                  </span>
                  <span
                    data-testid="player-card-bullpen-status-pill"
                    className="px-1.5 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase tabular-nums shrink-0"
                    style={{
                      backgroundColor: pitcherFreshness.bg,
                      borderColor: pitcherFreshness.border,
                      color: pitcherFreshness.color,
                    }}>
                    {pitcherStam}% {pitcherFreshness.label}
                  </span>
                </div>

                {/* Row 2: Thin Bar + Workload Status Text */}
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="h-1.5 flex-1 min-w-0 rounded-full overflow-hidden"
                    style={{backgroundColor: THEME.cardBg}}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(3, pitcherStam)}%`,
                        backgroundColor: pitcherFreshness.barColor,
                      }}
                    />
                  </div>
                  <span
                    className="text-[10.5px] font-mono tabular-nums shrink-0 max-w-[56%] text-right leading-tight"
                    style={{color: THEME.inkSecondary}}>
                    {formatRelieverWorkloadNote(player)}
                  </span>
                </div>

                {/* Row 3: Rest / Last Outing / 3-Day Load */}
                <div
                  className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] sm:text-[11px] font-mono tabular-nums"
                  style={{color: THEME.inkMuted}}>
                  {player.role === 'SP' ? (
                    <span>
                      Rest:{' '}
                      <strong style={{color: THEME.inkPrimary}}>
                        {player.restDays ?? 0}d
                      </strong>
                    </span>
                  ) : (
                    <span>
                      Streak:{' '}
                      <strong style={{color: THEME.inkPrimary}}>
                        {(player.consecutiveDaysPitched ?? 0) > 0
                          ? `${player.consecutiveDaysPitched}d straight`
                          : '0d (Rested)'}
                      </strong>
                    </span>
                  )}
                  <span>
                    Last Outing:{' '}
                    <strong style={{color: THEME.inkPrimary}}>
                      {(player.lastOutingPitches ?? 0) > 0
                        ? `${player.lastOutingPitches}P`
                        : '—'}
                    </strong>
                  </span>
                  <span>
                    3-Day Load:{' '}
                    <strong style={{color: THEME.inkPrimary}}>
                      {player.recentPitches3d ?? 0}P
                    </strong>
                  </span>
                </div>

                {(pitcherFreshness.tier === 'TIRED' ||
                  pitcherFreshness.tier === 'GASSED') && (
                  <div
                    className="text-[10px] font-bold leading-tight"
                    style={{color: pitcherFreshness.color}}>
                    {!isBullpenRole
                      ? '⚠ Recovering between starts — reduced pitch limit & command if started early'
                      : pitcherFreshness.tier === 'GASSED'
                        ? '⚠ Heavy stuff/control penalty & high injury risk'
                        : '⚠ Reduced command/velocity & elevated injury risk'}
                  </div>
                )}
              </div>
            )}

            {/* Decoupled Individual Fan Sentiment vs. Personal Player Morale (Compact Side-by-Side Row) */}
            {!isDraftProspect &&
              (() => {
                const sentiment = getSafeFanSentiment(player);
                const tier = getFanSentimentTier(sentiment);
                const sentimentIconColor =
                  tier.id === 'BELOVED' ? tier.accentColor : tier.color;
                const sentimentNote = getPlayerFanSentimentContextNote(player);

                const morale = getSafePlayerMorale(player);
                const mCol = almanacMoraleColor(morale);
                const mLabel = almanacMoraleLabel(morale);
                const moraleNote = getPlayerMoraleContextNote(player);

                return (
                  <div
                    data-testid="player-sentiment-morale-panel"
                    className="grid grid-cols-2 gap-1.5 sm:gap-2">
                    {/* 1. Individual Fan Sentiment (Crowd Standing) */}
                    <div
                      data-testid="player-card-fan-sentiment"
                      className="rounded-xl border px-2 py-1.5 sm:px-2.5 sm:py-2 space-y-1 min-w-0"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: tier.border,
                      }}>
                      <div className="flex items-center justify-between gap-1 min-w-0">
                        <div className="flex items-center gap-1 min-w-0">
                          <FanSentimentSvgIcon
                            tier={tier.id}
                            size={13}
                            color={sentimentIconColor}
                          />
                          <span
                            className="text-[9.5px] sm:text-[10px] font-mono font-bold uppercase tracking-tight leading-tight min-w-0"
                            style={{color: THEME.inkSecondary}}>
                            Fan Sentiment
                          </span>
                        </div>
                        <span
                          className="font-mono text-xs sm:text-sm font-extrabold tabular-nums shrink-0"
                          style={{color: tier.color}}>
                          {sentiment}%
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] sm:text-[10px] font-mono font-extrabold uppercase tracking-tight leading-tight"
                          style={{
                            backgroundColor: tier.bg,
                            borderColor: tier.border,
                            color: tier.color,
                          }}>
                          {tier.label}
                        </span>
                        {player.badContractFlag && (
                          <span
                            className="px-1 py-0.5 rounded border text-[8.5px] font-mono font-extrabold uppercase leading-none"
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
                        className="w-full h-1.5 rounded-full overflow-hidden"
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
                        className="text-[10px] sm:text-[11px] leading-tight"
                        style={{color: THEME.inkSecondary}}>
                        {sentimentNote}
                      </p>
                    </div>

                    {/* 2. Personal Player Morale (Strictly Decoupled from Fans) */}
                    <div
                      data-testid="player-card-personal-morale"
                      className="rounded-xl border px-2 py-1.5 sm:px-2.5 sm:py-2 space-y-1 min-w-0"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: THEME.borderHairline,
                      }}>
                      <div className="flex items-center justify-between gap-1 min-w-0">
                        <span
                          className="text-[9.5px] sm:text-[10px] font-mono font-bold uppercase tracking-tight leading-tight min-w-0"
                          style={{color: THEME.inkSecondary}}>
                          Player Morale
                        </span>
                        <span
                          className="font-mono text-xs sm:text-sm font-extrabold tabular-nums shrink-0"
                          style={{color: mCol}}>
                          {morale}%
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className="inline-flex items-center px-1.5 py-0.5 rounded border text-[9px] sm:text-[10px] font-mono font-extrabold uppercase tracking-tight leading-tight"
                          style={{
                            backgroundColor: 'rgba(255,255,255,0.04)',
                            borderColor: THEME.borderStrong,
                            color: mCol,
                          }}>
                          {mLabel}
                        </span>
                        <span
                          className="hidden sm:inline text-[10px] font-mono"
                          style={{color: THEME.inkMuted}}>
                          Decoupled from crowd
                        </span>
                      </div>

                      <div
                        className="w-full h-1.5 rounded-full overflow-hidden"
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
                        className="text-[10px] sm:text-[11px] leading-tight"
                        style={{color: THEME.inkSecondary}}>
                        {moraleNote}
                      </p>
                    </div>
                  </div>
                );
              })()}

            {/* PLB Regular-Season Stat Line */}
            <div
              className="rounded-xl border overflow-hidden"
              style={{borderColor: THEME.borderHairline}}>
              <div
                className="px-2.5 py-1 border-b flex items-center justify-between text-xs font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: THEME.borderHairline,
                }}>
                <span>Pro League Stats ({season.year} PLB)</span>
                <span
                  className="text-[10px] font-mono font-normal"
                  style={{color: THEME.inkMuted}}>
                  {hasMlbStats ? 'Active Season Totals' : 'No PLB appearances yet'}
                </span>
              </div>
              <div
                className="w-full max-w-full overflow-x-auto overscroll-x-contain touch-auto px-1.5 py-1"
                style={{backgroundColor: THEME.surfaceRecessed}}>
                {!isPitcher ? (
                  <table
                    data-testid="player-card-season-batting-table"
                    className="w-full text-xs tabular-nums text-right whitespace-nowrap"
                    style={{fontFamily: THEME.fontMono}}>
                    <thead>
                      <tr style={{color: THEME.inkMuted}}>
                        <th className="px-1.5 py-0.5">G</th>
                        <th className="px-1.5 py-0.5">AB</th>
                        <th className="px-1.5 py-0.5">AVG</th>
                        <th className="px-1.5 py-0.5">OBP</th>
                        <th className="px-1.5 py-0.5">SLG</th>
                        <th className="px-1.5 py-0.5">OPS</th>
                        <th className="px-1.5 py-0.5">wOBA</th>
                        <th className="px-1.5 py-0.5">H</th>
                        <th className="px-1.5 py-0.5">1B</th>
                        <th className="px-1.5 py-0.5">2B</th>
                        <th className="px-1.5 py-0.5">3B</th>
                        <th className="px-1.5 py-0.5">HR</th>
                        <th className="px-1.5 py-0.5">R</th>
                        <th className="px-1.5 py-0.5">RBI</th>
                        <th className="px-1.5 py-0.5">BB</th>
                        <th className="px-1.5 py-0.5">SF</th>
                        <th className="px-1.5 py-0.5">SB</th>
                        <th className="px-1.5 py-0.5">SBA</th>
                        <th className="px-1.5 py-0.5">SB%</th>
                        <th className="px-1.5 py-0.5">RC</th>
                        <th className="px-1.5 py-0.5">WAR</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-semibold">
                        <td className="px-1.5 py-0.5">{seasonBatStats.g}</td>
                        <td className="px-1.5 py-0.5">{seasonBatStats.ab}</td>
                        <td className="px-1.5 py-0.5">
                          {formatRate(seasonBatStats.avg)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate(seasonBatStats.obp)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate(seasonBatStats.slg)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate(seasonBatStats.ops)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate(seasonBatStats.woba)}
                        </td>
                        <td className="px-1.5 py-0.5">{seasonBatStats.h}</td>
                        <td className="px-1.5 py-0.5">{seasonBatStats.singles}</td>
                        <td className="px-1.5 py-0.5">{seasonBatStats.doubles}</td>
                        <td className="px-1.5 py-0.5">{seasonBatStats.triples}</td>
                        <td className="px-1.5 py-0.5">{seasonBatStats.hr}</td>
                        <td className="px-1.5 py-0.5">{seasonBatStats.r}</td>
                        <td className="px-1.5 py-0.5">{seasonBatStats.rbi}</td>
                        <td className="px-1.5 py-0.5">{seasonBatStats.bb}</td>
                        <td className="px-1.5 py-0.5">{seasonBatStats.sf}</td>
                        <td className="px-1.5 py-0.5">{seasonBatStats.sb}</td>
                        <td className="px-1.5 py-0.5">{seasonBatStats.sba}</td>
                        <td className="px-1.5 py-0.5">
                          {formatSbPct(seasonBatStats.sbPct)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRC(seasonBatStats.rc)}
                        </td>
                        <td
                          className="px-1.5 py-0.5"
                          style={{
                            color:
                              seasonBatStats.war >= 3.0
                                ? THEME.emerald
                                : seasonBatStats.war < 0
                                  ? THEME.crimson
                                  : undefined,
                          }}>
                          {formatWAR(seasonBatStats.war)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  <table
                    data-testid="player-card-season-pitching-table"
                    className="w-full text-xs tabular-nums text-right whitespace-nowrap"
                    style={{fontFamily: THEME.fontMono}}>
                    <thead>
                      <tr style={{color: THEME.inkMuted}}>
                        <th className="px-1.5 py-0.5">G</th>
                        <th className="px-1.5 py-0.5">GS</th>
                        <th className="px-1.5 py-0.5">CG</th>
                        <th className="px-1.5 py-0.5">SHO</th>
                        <th className="px-1.5 py-0.5">W</th>
                        <th className="px-1.5 py-0.5">L</th>
                        <th className="px-1.5 py-0.5">ERA</th>
                        <th className="px-1.5 py-0.5">FIP</th>
                        <th className="px-1.5 py-0.5">WHIP</th>
                        <th className="px-1.5 py-0.5">BAA</th>
                        <th className="px-1.5 py-0.5">IP</th>
                        <th className="px-1.5 py-0.5">H</th>
                        <th className="px-1.5 py-0.5">R</th>
                        <th className="px-1.5 py-0.5">ER</th>
                        <th className="px-1.5 py-0.5">BB</th>
                        <th className="px-1.5 py-0.5">SO</th>
                        <th className="px-1.5 py-0.5">K/9</th>
                        <th className="px-1.5 py-0.5">BB/9</th>
                        <th className="px-1.5 py-0.5">SV</th>
                        <th className="px-1.5 py-0.5">BS</th>
                        <th className="px-1.5 py-0.5">QS</th>
                        <th className="px-1.5 py-0.5">E</th>
                        <th className="px-1.5 py-0.5">WAR</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-semibold">
                        <td className="px-1.5 py-0.5">{seasonPitStats.g}</td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.gs}</td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.cg}</td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.sho}</td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.w}</td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.l}</td>
                        <td className="px-1.5 py-0.5">
                          {formatERA(seasonPitStats.era, seasonPitStats.outs)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatFIP(seasonPitStats.fip)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate2(seasonPitStats.whip)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatBAA(seasonPitStats.baa)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatIP(seasonPitStats.outs)}
                        </td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.h}</td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.r}</td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.er}</td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.bb}</td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.so}</td>
                        <td className="px-1.5 py-0.5">
                          {formatRate2(seasonPitStats.k9)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate2(seasonPitStats.bb9)}
                        </td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.sv}</td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.bs}</td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.qs}</td>
                        <td className="px-1.5 py-0.5">{seasonPitStats.errors}</td>
                        <td
                          className="px-1.5 py-0.5"
                          style={{
                            color:
                              seasonPitStats.war >= 3.0
                                ? THEME.emerald
                                : seasonPitStats.war < 0
                                  ? THEME.crimson
                                  : undefined,
                          }}>
                          {formatPitcherWAR(seasonPitStats.war)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Career PLB Totals */}
            <div
              data-testid="player-career-stats-card"
              className="rounded-xl border overflow-hidden"
              style={{borderColor: 'rgba(212, 165, 83, 0.42)'}}>
              <div
                className="px-2.5 py-1 border-b flex flex-wrap items-center justify-between gap-1.5 text-xs font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: 'rgba(180, 126, 43, 0.14)',
                  borderColor: 'rgba(212, 165, 83, 0.35)',
                  color: '#E5B869',
                }}>
                <span>
                  Career PLB Totals (
                  {hasCareerMlb
                    ? player.seasonsPlayed
                      ? `${player.seasonsPlayed + (hasMlbStats ? 1 : 0)} yrs`
                      : `Debut ${player.debutYear ?? season.year}`
                    : `Debut ${player.debutYear ?? season.year}`}
                  )
                </span>
                {!hasCareerMlb && (
                  <span
                    className="text-[10px] font-mono font-normal normal-case"
                    style={{color: THEME.inkSecondary}}>
                    No PLB career stats yet
                  </span>
                )}
              </div>
              <div
                className="w-full max-w-full overflow-x-auto overscroll-x-contain touch-auto px-1.5 py-1"
                style={{backgroundColor: THEME.surfaceRecessed}}>
                {!isPitcher ? (
                  <table
                    data-testid="player-card-career-batting-table"
                    className="w-full text-xs tabular-nums text-right whitespace-nowrap"
                    style={{fontFamily: THEME.fontMono}}>
                    <thead>
                      <tr style={{color: THEME.inkMuted}}>
                        <th className="px-1.5 py-0.5">G</th>
                        <th className="px-1.5 py-0.5">AB</th>
                        <th className="px-1.5 py-0.5">AVG</th>
                        <th className="px-1.5 py-0.5">OBP</th>
                        <th className="px-1.5 py-0.5">SLG</th>
                        <th className="px-1.5 py-0.5">OPS</th>
                        <th className="px-1.5 py-0.5">wOBA</th>
                        <th className="px-1.5 py-0.5">H</th>
                        <th className="px-1.5 py-0.5">1B</th>
                        <th className="px-1.5 py-0.5">2B</th>
                        <th className="px-1.5 py-0.5">3B</th>
                        <th className="px-1.5 py-0.5">HR</th>
                        <th className="px-1.5 py-0.5">R</th>
                        <th className="px-1.5 py-0.5">RBI</th>
                        <th className="px-1.5 py-0.5">BB</th>
                        <th className="px-1.5 py-0.5">SF</th>
                        <th className="px-1.5 py-0.5">SB</th>
                        <th className="px-1.5 py-0.5">SBA</th>
                        <th className="px-1.5 py-0.5">SB%</th>
                        <th className="px-1.5 py-0.5">RC</th>
                        <th className="px-1.5 py-0.5">WAR</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-semibold">
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.g.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.ab.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate(careerBatStats.avg)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate(careerBatStats.obp)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate(careerBatStats.slg)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate(careerBatStats.ops)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate(careerBatStats.woba)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.h.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.singles.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.doubles.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.triples.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.hr.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.r.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.rbi.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.bb.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.sf.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.sb.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerBatStats.sba.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatSbPct(careerBatStats.sbPct)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRC(careerBatStats.rc)}
                        </td>
                        <td
                          className="px-1.5 py-0.5"
                          style={{
                            color:
                              careerBatStats.war >= 5.0
                                ? THEME.emerald
                                : careerBatStats.war < 0
                                  ? THEME.crimson
                                  : undefined,
                          }}>
                          {formatWAR(careerBatStats.war)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  <table
                    data-testid="player-card-career-pitching-table"
                    className="w-full text-xs tabular-nums text-right whitespace-nowrap"
                    style={{fontFamily: THEME.fontMono}}>
                    <thead>
                      <tr style={{color: THEME.inkMuted}}>
                        <th className="px-1.5 py-0.5">G</th>
                        <th className="px-1.5 py-0.5">GS</th>
                        <th className="px-1.5 py-0.5">CG</th>
                        <th className="px-1.5 py-0.5">SHO</th>
                        <th className="px-1.5 py-0.5">W</th>
                        <th className="px-1.5 py-0.5">L</th>
                        <th className="px-1.5 py-0.5">ERA</th>
                        <th className="px-1.5 py-0.5">FIP</th>
                        <th className="px-1.5 py-0.5">WHIP</th>
                        <th className="px-1.5 py-0.5">BAA</th>
                        <th className="px-1.5 py-0.5">IP</th>
                        <th className="px-1.5 py-0.5">H</th>
                        <th className="px-1.5 py-0.5">R</th>
                        <th className="px-1.5 py-0.5">ER</th>
                        <th className="px-1.5 py-0.5">BB</th>
                        <th className="px-1.5 py-0.5">SO</th>
                        <th className="px-1.5 py-0.5">K/9</th>
                        <th className="px-1.5 py-0.5">BB/9</th>
                        <th className="px-1.5 py-0.5">SV</th>
                        <th className="px-1.5 py-0.5">BS</th>
                        <th className="px-1.5 py-0.5">QS</th>
                        <th className="px-1.5 py-0.5">E</th>
                        <th className="px-1.5 py-0.5">WAR</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-semibold">
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.g.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.gs.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.cg.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.sho.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.w.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.l.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.outs > 0
                            ? formatERA(careerPitStats.era, careerPitStats.outs)
                            : '—'}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatFIP(careerPitStats.fip)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.outs > 0
                            ? formatRate2(careerPitStats.whip)
                            : '—'}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.outs > 0
                            ? formatBAA(careerPitStats.baa)
                            : '—'}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatIP(careerPitStats.outs)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.h.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.r.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.er.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.bb.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.so.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate2(careerPitStats.k9)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {formatRate2(careerPitStats.bb9)}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.sv.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.bs.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.qs.toLocaleString('en-US')}
                        </td>
                        <td className="px-1.5 py-0.5">
                          {careerPitStats.errors.toLocaleString('en-US')}
                        </td>
                        <td
                          className="px-1.5 py-0.5"
                          style={{
                            color:
                              careerPitStats.war >= 5.0
                                ? THEME.emerald
                                : careerPitStats.war < 0
                                  ? THEME.crimson
                                  : undefined,
                          }}>
                          {formatPitcherWAR(careerPitStats.war)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Career Playoffs Stats Section */}
            <div
              data-testid="player-career-playoffs-card"
              className="rounded-xl border overflow-hidden"
              style={{
                borderColor: hasPlayoffStats
                  ? THEME.goldBorder
                  : THEME.borderHairline,
              }}>
              <div
                className="px-2.5 py-1 border-b flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: hasPlayoffStats
                    ? THEME.goldSoft
                    : THEME.headerBg,
                  borderColor: hasPlayoffStats
                    ? THEME.goldBorder
                    : THEME.borderHairline,
                  color: hasPlayoffStats ? THEME.gold : THEME.inkPrimary,
                }}>
                <span>Career Playoffs</span>
                {hasPlayoffStats && (
                  <span
                    className="text-[10px] font-mono font-normal normal-case tabular-nums"
                    style={{color: THEME.inkSecondary}}>
                    {(!isPitcher ? playoffBatStats.g : playoffPitStats.g).toLocaleString('en-US')}{' '}
                    Postseason{' '}
                    {(!isPitcher ? playoffBatStats.g : playoffPitStats.g) === 1
                      ? 'Game'
                      : 'Games'}
                  </span>
                )}
              </div>
              {!hasPlayoffStats ? (
                <div
                  data-testid="player-card-playoffs-empty"
                  className="px-2.5 py-1.5 text-xs font-mono"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    color: THEME.inkSecondary,
                  }}>
                  No postseason appearances yet
                </div>
              ) : (
                <div
                  className="w-full max-w-full overflow-x-auto overscroll-x-contain touch-auto px-1.5 py-1"
                  style={{backgroundColor: THEME.surfaceRecessed}}>
                  {!isPitcher ? (
                    <table
                      data-testid="player-card-playoffs-batting-table"
                      className="w-full text-xs tabular-nums text-right whitespace-nowrap"
                      style={{fontFamily: THEME.fontMono}}>
                      <thead>
                        <tr style={{color: THEME.inkMuted}}>
                          <th className="px-1.5 py-0.5">G</th>
                          <th className="px-1.5 py-0.5">PA</th>
                          <th className="px-1.5 py-0.5">AB</th>
                          <th className="px-1.5 py-0.5">R</th>
                          <th className="px-1.5 py-0.5">H</th>
                          <th className="px-1.5 py-0.5">HR</th>
                          <th className="px-1.5 py-0.5">RBI</th>
                          <th className="px-1.5 py-0.5">BB</th>
                          <th className="px-1.5 py-0.5">SO</th>
                          <th className="px-1.5 py-0.5">AVG</th>
                          <th className="px-1.5 py-0.5">OBP</th>
                          <th className="px-1.5 py-0.5">SLG</th>
                          <th className="px-1.5 py-0.5">OPS</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="font-semibold">
                          <td className="px-1.5 py-0.5">
                            {playoffBatStats.g.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffBatStats.pa.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffBatStats.ab.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffBatStats.r.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffBatStats.h.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffBatStats.hr.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffBatStats.rbi.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffBatStats.bb.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffBatStats.so.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffBatStats.avgDisplay}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffBatStats.obpDisplay}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffBatStats.slgDisplay}
                          </td>
                          <td
                            className="px-1.5 py-0.5"
                            style={{
                              color:
                                playoffBatStats.ops >= 0.85
                                  ? THEME.emerald
                                  : undefined,
                            }}>
                            {playoffBatStats.opsDisplay}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  ) : (
                    <table
                      data-testid="player-card-playoffs-pitching-table"
                      className="w-full text-xs tabular-nums text-right whitespace-nowrap"
                      style={{fontFamily: THEME.fontMono}}>
                      <thead>
                        <tr style={{color: THEME.inkMuted}}>
                          <th className="px-1.5 py-0.5">G</th>
                          <th className="px-1.5 py-0.5">GS</th>
                          <th className="px-1.5 py-0.5">IP</th>
                          <th className="px-1.5 py-0.5">W</th>
                          <th className="px-1.5 py-0.5">L</th>
                          <th className="px-1.5 py-0.5">SV</th>
                          <th className="px-1.5 py-0.5">ERA</th>
                          <th className="px-1.5 py-0.5">SO</th>
                          <th className="px-1.5 py-0.5">BB</th>
                          <th className="px-1.5 py-0.5">WHIP</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="font-semibold">
                          <td className="px-1.5 py-0.5">
                            {playoffPitStats.g.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffPitStats.gs.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffPitStats.ipDisplay}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffPitStats.w.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffPitStats.l.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffPitStats.sv.toLocaleString('en-US')}
                          </td>
                          <td
                            className="px-1.5 py-0.5"
                            style={{
                              color:
                                playoffPitStats.outs > 0 &&
                                playoffPitStats.era <= 3.0
                                  ? THEME.emerald
                                  : undefined,
                            }}>
                            {playoffPitStats.eraDisplay}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffPitStats.so.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffPitStats.bb.toLocaleString('en-US')}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {playoffPitStats.whipDisplay}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>

            {/* Accolades Section */}
            <div
              data-testid="player-accolades-card"
              className="rounded-xl border overflow-hidden"
              style={{
                borderColor:
                  accolades.length > 0
                    ? 'rgba(245, 158, 11, 0.36)'
                    : THEME.borderHairline,
              }}>
              <div
                className="px-2.5 py-1 border-b flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkPrimary,
                }}>
                <span className="inline-flex items-center gap-1.5">
                  <Trophy
                    size={12}
                    color={accolades.length > 0 ? THEME.gold : THEME.inkMuted}
                  />
                  <span>Accolades</span>
                </span>
                {accolades.length > 0 && (
                  <span
                    className="text-[10px] font-mono font-normal normal-case tabular-nums"
                    style={{color: THEME.inkSecondary}}>
                    {accolades.length}{' '}
                    {accolades.length === 1 ? 'Honor' : 'Honors'}
                  </span>
                )}
              </div>
              {accolades.length === 0 ? (
                <div
                  data-testid="player-card-accolades-empty"
                  className="px-2.5 py-1.5 text-xs font-mono"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    color: THEME.inkSecondary,
                  }}>
                  None yet
                </div>
              ) : (
                <div
                  data-testid="player-card-accolades-list"
                  className="px-2.5 py-1.5 flex flex-wrap gap-1.5"
                  style={{backgroundColor: THEME.surfaceRecessed}}>
                  {accolades.map((badge) => {
                    const st = ACCOLADE_BADGE_STYLES[badge.tone];
                    return (
                      <span
                        key={badge.id}
                        data-accolade-id={badge.id}
                        title={badge.tooltip ?? badge.label}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold leading-snug"
                        style={{
                          backgroundColor: st.bg,
                          borderColor: st.border,
                          color: st.color,
                        }}>
                        <span aria-hidden="true" className="text-[10px] leading-none">
                          {badge.symbol}
                        </span>
                        <span>{badge.label}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Minor League Stat Line */}
            {(isMinor || hasMinorStats) && milbBat && milbPit && (
              <div
                className="rounded-xl border overflow-hidden"
                style={{borderColor: THEME.infoBorder}}>
                <div
                  className="px-2.5 py-1 border-b flex items-center justify-between text-xs font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: THEME.infoBg,
                    borderColor: THEME.infoBorder,
                    color: THEME.infoText,
                  }}>
                  <span>Minor League Stats ({season.year} MiLB)</span>
                  <span className="text-[10px] font-mono font-normal">
                    Tracked separately from PLB totals
                  </span>
                </div>
                <div
                  className="w-full max-w-full overflow-x-auto overscroll-x-contain touch-auto px-1.5 py-1"
                  style={{backgroundColor: THEME.surfaceRecessed}}>
                  {!isPitcher ? (
                    <table
                      className="w-full text-xs tabular-nums text-right whitespace-nowrap"
                      style={{fontFamily: THEME.fontMono}}>
                      <thead>
                        <tr style={{color: THEME.inkMuted}}>
                          <th className="px-1.5 py-0.5">G</th>
                          <th className="px-1.5 py-0.5">AB</th>
                          <th className="px-1.5 py-0.5">AVG</th>
                          <th className="px-1.5 py-0.5">OBP</th>
                          <th className="px-1.5 py-0.5">SLG</th>
                          <th className="px-1.5 py-0.5">OPS</th>
                          <th className="px-1.5 py-0.5">wOBA</th>
                          <th className="px-1.5 py-0.5">H</th>
                          <th className="px-1.5 py-0.5">1B</th>
                          <th className="px-1.5 py-0.5">2B</th>
                          <th className="px-1.5 py-0.5">3B</th>
                          <th className="px-1.5 py-0.5">HR</th>
                          <th className="px-1.5 py-0.5">R</th>
                          <th className="px-1.5 py-0.5">RBI</th>
                          <th className="px-1.5 py-0.5">BB</th>
                          <th className="px-1.5 py-0.5">SF</th>
                          <th className="px-1.5 py-0.5">SB</th>
                          <th className="px-1.5 py-0.5">SBA</th>
                          <th className="px-1.5 py-0.5">SB%</th>
                          <th className="px-1.5 py-0.5">RC</th>
                          <th className="px-1.5 py-0.5">WAR</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="font-semibold">
                          <td className="px-1.5 py-0.5">{minorBatStats.g}</td>
                          <td className="px-1.5 py-0.5">{minorBatStats.ab}</td>
                          <td className="px-1.5 py-0.5">
                            {formatRate(minorBatStats.avg)}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {formatRate(minorBatStats.obp)}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {formatRate(minorBatStats.slg)}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {formatRate(minorBatStats.ops)}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {formatRate(minorBatStats.woba)}
                          </td>
                          <td className="px-1.5 py-0.5">{minorBatStats.h}</td>
                          <td className="px-1.5 py-0.5">{minorBatStats.singles}</td>
                          <td className="px-1.5 py-0.5">{minorBatStats.doubles}</td>
                          <td className="px-1.5 py-0.5">{minorBatStats.triples}</td>
                          <td className="px-1.5 py-0.5">{minorBatStats.hr}</td>
                          <td className="px-1.5 py-0.5">{minorBatStats.r}</td>
                          <td className="px-1.5 py-0.5">{minorBatStats.rbi}</td>
                          <td className="px-1.5 py-0.5">{minorBatStats.bb}</td>
                          <td className="px-1.5 py-0.5">{minorBatStats.sf}</td>
                          <td className="px-1.5 py-0.5">{minorBatStats.sb}</td>
                          <td className="px-1.5 py-0.5">{minorBatStats.sba}</td>
                          <td className="px-1.5 py-0.5">
                            {formatSbPct(minorBatStats.sbPct)}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {formatRC(minorBatStats.rc)}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {formatWAR(minorBatStats.war)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  ) : (
                    <table
                      className="w-full text-xs tabular-nums text-right whitespace-nowrap"
                      style={{fontFamily: THEME.fontMono}}>
                      <thead>
                        <tr style={{color: THEME.inkMuted}}>
                          <th className="px-1.5 py-0.5">G</th>
                          <th className="px-1.5 py-0.5">GS</th>
                          <th className="px-1.5 py-0.5">CG</th>
                          <th className="px-1.5 py-0.5">SHO</th>
                          <th className="px-1.5 py-0.5">W</th>
                          <th className="px-1.5 py-0.5">L</th>
                          <th className="px-1.5 py-0.5">ERA</th>
                          <th className="px-1.5 py-0.5">FIP</th>
                          <th className="px-1.5 py-0.5">WHIP</th>
                          <th className="px-1.5 py-0.5">BAA</th>
                          <th className="px-1.5 py-0.5">IP</th>
                          <th className="px-1.5 py-0.5">H</th>
                          <th className="px-1.5 py-0.5">R</th>
                          <th className="px-1.5 py-0.5">ER</th>
                          <th className="px-1.5 py-0.5">BB</th>
                          <th className="px-1.5 py-0.5">SO</th>
                          <th className="px-1.5 py-0.5">K/9</th>
                          <th className="px-1.5 py-0.5">BB/9</th>
                          <th className="px-1.5 py-0.5">SV</th>
                          <th className="px-1.5 py-0.5">BS</th>
                          <th className="px-1.5 py-0.5">QS</th>
                          <th className="px-1.5 py-0.5">E</th>
                          <th className="px-1.5 py-0.5">WAR</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="font-semibold">
                          <td className="px-1.5 py-0.5">{minorPitStats.g}</td>
                          <td className="px-1.5 py-0.5">{minorPitStats.gs}</td>
                          <td className="px-1.5 py-0.5">{minorPitStats.cg}</td>
                          <td className="px-1.5 py-0.5">{minorPitStats.sho}</td>
                          <td className="px-1.5 py-0.5">{minorPitStats.w}</td>
                          <td className="px-1.5 py-0.5">{minorPitStats.l}</td>
                          <td className="px-1.5 py-0.5">
                            {formatERA(minorPitStats.era, minorPitStats.outs)}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {formatFIP(minorPitStats.fip)}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {formatRate2(minorPitStats.whip)}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {formatBAA(minorPitStats.baa)}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {formatIP(minorPitStats.outs)}
                          </td>
                          <td className="px-1.5 py-0.5">{minorPitStats.h}</td>
                          <td className="px-1.5 py-0.5">{minorPitStats.r}</td>
                          <td className="px-1.5 py-0.5">{minorPitStats.er}</td>
                          <td className="px-1.5 py-0.5">{minorPitStats.bb}</td>
                          <td className="px-1.5 py-0.5">{minorPitStats.so}</td>
                          <td className="px-1.5 py-0.5">
                            {formatRate2(minorPitStats.k9)}
                          </td>
                          <td className="px-1.5 py-0.5">
                            {formatRate2(minorPitStats.bb9)}
                          </td>
                          <td className="px-1.5 py-0.5">{minorPitStats.sv}</td>
                          <td className="px-1.5 py-0.5">{minorPitStats.bs}</td>
                          <td className="px-1.5 py-0.5">{minorPitStats.qs}</td>
                          <td className="px-1.5 py-0.5">{minorPitStats.errors}</td>
                          <td className="px-1.5 py-0.5">
                            {formatPitcherWAR(minorPitStats.war)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}

        </div>

        {/* Non-Scrolling Sticky Footer for Quick Contextual Actions */}
        <div
          className="px-2.5 sm:px-4 py-2 sm:py-2.5 border-t flex flex-nowrap sm:flex-wrap items-center justify-end gap-1.5 sm:gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          {isDraftProspect &&
            prospectView?.status === 'unscouted' &&
            onScoutProspect && (
              <button
                type="button"
                onClick={() => onScoutProspect(player.id)}
                className="flex-1 sm:flex-none min-w-0 px-2 sm:px-3.5 py-1.5 sm:py-2 min-h-[40px] rounded-xl font-bold text-[11px] sm:text-sm leading-tight text-center inline-flex items-center justify-center"
                style={{backgroundColor: THEME.infoText, color: '#0A1118'}}>
                SCOUT ({prospectScoutDays}d
                {queueSummary && queueSummary.totalQueuedDays > 0
                  ? ` · +${queueSummary.totalQueuedDays}d q`
                  : ''}
                )
              </button>
            )}

          {isDraftProspect &&
            prospectView?.status === 'scouting' &&
            onCancelScouting && (
              <button
                type="button"
                onClick={() => onCancelScouting(player.id)}
                className="flex-1 sm:flex-none min-w-0 px-2 sm:px-3 py-1.5 sm:py-2 min-h-[40px] rounded-xl border font-bold text-[11px] sm:text-sm leading-tight text-center inline-flex items-center justify-center hover:bg-[#2E171C]"
                style={{
                  backgroundColor: THEME.crimsonSoft,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                Cancel Scouting
              </button>
            )}

          {isDraftProspect &&
            prospectView &&
            prospectView.status !== 'interviewed' &&
            onInterviewProspect && (
              <button
                type="button"
                disabled={!canAffordInterview}
                onClick={() => onInterviewProspect(player.id)}
                className="flex-1 sm:flex-none min-w-0 px-2 sm:px-3.5 py-1.5 sm:py-2 min-h-[40px] rounded-xl border font-bold text-[11px] sm:text-sm leading-tight text-center transition-colors disabled:opacity-45 inline-flex items-center justify-center gap-1 sm:gap-1.5"
                style={{
                  backgroundColor: canAffordInterview
                    ? THEME.goldSoft
                    : THEME.surfaceRecessed,
                  borderColor: canAffordInterview
                    ? THEME.goldBorder
                    : THEME.borderHairline,
                  color: canAffordInterview ? THEME.gold : THEME.inkMuted,
                }}>
                <Star size={13} className="shrink-0" />
                <span>
                  {canAffordInterview
                    ? `Interview (${interviewCostLabel})`
                    : `Interview (${interviewCostLabel} · Low CR)`}
                </span>
              </button>
            )}

          {isDraftProspect && canDraftNow && onDraftProspect && (
            <button
              type="button"
              onClick={() => {
                onDraftProspect(player.id);
                onClose();
              }}
              className="flex-1 sm:flex-none min-w-0 px-2 sm:px-3.5 py-1.5 sm:py-2 min-h-[40px] rounded-xl font-bold text-[11px] sm:text-sm leading-tight text-center inline-flex items-center justify-center"
              style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
              Draft {player.name}
            </button>
          )}

          {isUserOrg && isMinor && onCallUp && (
            <button
              type="button"
              data-testid="player-card-call-up-btn"
              title={`Promote ${player.name} directly to Pro Roster`}
              onClick={() => {
                onClose();
                onCallUp(player);
              }}
              className="flex-1 sm:flex-none min-w-0 px-2 sm:px-3.5 py-1.5 sm:py-2 min-h-[40px] rounded-xl font-bold text-[11px] sm:text-sm leading-tight text-center inline-flex items-center justify-center gap-1 sm:gap-1.5 hover:opacity-95 active:scale-95 transition-all"
              style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
              <Sparkles size={13} className="shrink-0" />
              <span>↑ Call Up to Pro</span>
            </button>
          )}

          {isUserOrg &&
            (player.level === 'PLB' || player.level === 'MILB') &&
            !tradeLocked &&
            tradeWindowOpen &&
            onToggleTradeBlock && (
              <button
                type="button"
                data-testid="player-card-trade-block-btn"
                onClick={() => onToggleTradeBlock(player)}
                className="flex-1 sm:flex-none min-w-0 px-2 sm:px-3 py-1.5 sm:py-2 min-h-[40px] rounded-xl border font-bold text-[11px] sm:text-sm leading-tight text-center transition-colors inline-flex items-center justify-center gap-1 sm:gap-1.5"
                style={{
                  backgroundColor: player.onTradeBlock
                    ? THEME.goldSoft
                    : THEME.surfaceRecessed,
                  borderColor: player.onTradeBlock
                    ? THEME.goldBorder
                    : THEME.borderStrong,
                  color: player.onTradeBlock ? THEME.gold : THEME.inkPrimary,
                }}>
                <span>
                  {player.onTradeBlock ? '★ On Trade Block' : '+ Trade Block'}
                </span>
              </button>
            )}

          {isUserOrg && player.level === 'PLB' && onSendDown && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSendDown(player);
              }}
              className="flex-1 sm:flex-none min-w-0 px-2 sm:px-3 py-1.5 sm:py-2 min-h-[40px] rounded-xl border font-bold text-[11px] sm:text-sm leading-tight text-center hover:bg-[#1C2C3D] inline-flex items-center justify-center gap-1 sm:gap-1.5"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              <span>↓ Send Down</span>
            </button>
          )}

          {isOtherClubPlayer && team && onTradeFor && (
            <button
              type="button"
              data-testid="almanac-trade-for-btn"
              disabled={tradeUnavailable}
              title={tradeUnavailableTitle}
              onClick={() => {
                if (tradeUnavailable) return;
                onClose();
                onTradeFor(player, team.id);
              }}
              className="flex-1 sm:flex-none min-w-0 px-2 sm:px-3.5 py-1.5 sm:py-2 min-h-[40px] rounded-xl font-bold text-[11px] sm:text-sm leading-tight text-center transition-colors disabled:opacity-55 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1 sm:gap-1.5"
              style={{
                backgroundColor: tradeUnavailable
                  ? THEME.crimsonSoft
                  : THEME.emerald,
                color: tradeUnavailable ? THEME.crimson : '#0A1118',
                border: tradeUnavailable
                  ? `1px solid ${THEME.crimsonBorder}`
                  : undefined,
              }}>
              {tradeUnavailable ? (
                <>
                  <Clock size={13} className="shrink-0" />
                  <span>{tradeUnavailableLabel}</span>
                </>
              ) : (
                <span>Trade For ({team.code})</span>
              )}
            </button>
          )}

          {((isUserOrg &&
            (player.level === 'PLB' ||
              (player.level === 'MILB' &&
                (player.contract?.yearsRemaining ?? 1) <= 0))) ||
            isFreeAgent) &&
            onNegotiate && (
              <button
                type="button"
                data-testid="player-card-negotiate-btn"
                onClick={() => {
                  onClose();
                  onNegotiate(player.id, isFreeAgent);
                }}
                className="flex-1 sm:flex-none min-w-0 px-2 sm:px-3.5 py-1.5 sm:py-2 min-h-[40px] rounded-xl font-extrabold text-[11px] sm:text-sm leading-tight text-center inline-flex items-center justify-center"
                style={
                  !isFreeAgent && (player.contract?.yearsRemaining ?? 1) <= 0
                    ? {backgroundColor: THEME.gold, color: '#0A1118'}
                    : {backgroundColor: '#EDF4FC', color: '#0A1118'}
                }>
                {isFreeAgent
                  ? 'Make Offer'
                  : (player.contract?.yearsRemaining ?? 1) <= 0
                    ? 'Extend Contract'
                    : 'Negotiate'}
              </button>
            )}

          <button
            type="button"
            onClick={onClose}
            className="hidden sm:inline-flex items-center justify-center px-3.5 py-2 min-h-[40px] rounded-xl border font-bold text-xs sm:text-sm hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
