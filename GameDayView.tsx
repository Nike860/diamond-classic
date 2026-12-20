import {
  Activity,
  ArrowLeft,
  Pause,
  Play,
  Shield,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  formatDateReadable,
  formatIp,
  velocityToMph,
} from '../baseballEngine';
import type {
  BigMomentAlert,
  BigMomentKind,
  BullpenOption,
  FatigueStatus,
  LiveBatterLine,
  LiveGameState,
  LivePitcherLine,
  PlayByPlayEntry,
  Player,
  ScheduledGame,
  SeasonState,
} from '../baseballTypes';
import {
  GAME_DAY_AUTO_SPEEDS,
  GameDayAutoSpeed,
  getContrastText,
  getGameDaySpeedSpec,
  resolveTeamPalette,
  THEME,
} from '../constants';
import {ENABLE_CAREER_MILESTONE_STORIES} from '../careerMilestoneEngine';
import {
  computeLiveBatterAvg,
  computeLivePitcherEra,
  isBatterHavingMonsterGame,
  resolveLiveGameAttendance,
} from '../liveGameEngine';
import {
  computeDynamicStadiumViewBox,
  FIELD_VIEWBOX_HEIGHT,
  FIELD_VIEWBOX_WIDTH,
  FIRST_BASE_PT,
  FOUL_ORIGIN_PT,
  FOUL_TERRITORY_PATH_D,
  GAME_DAY_FIELDER_COORDS,
  HOME_PLATE_PT,
  INFIELD_DIRT_PATH_D,
  INFIELD_GRASS_POINTS,
  LEFT_FOUL_POLE_PT,
  OUTFIELD_GRASS_CLIP_D,
  OUTFIELD_WALL_OUTER_ARC_D,
  OUTFIELD_WALL_RAIL_ARC_D,
  OUTFIELD_WALL_STROKE_WIDTH,
  PITCHER_MOUND_PT,
  RIGHT_FOUL_POLE_PT,
  SECOND_BASE_PT,
  STADIUM_VIEWBOX_HEIGHT,
  STADIUM_VIEWBOX_MIN_Y,
  STADIUM_VIEWBOX_SAFE_WIDTH,
  THIRD_BASE_PT,
  WARNING_TRACK_PATH_D,
} from '../utils/ballparkFieldGeometry';
import {isPlayerInjured} from '../staffEngine';
import {
  compareRelieversByFreshnessDesc,
  formatRelieverWorkloadNote,
  getRelieverFreshnessStatus,
  getRelieverStamina,
} from '../utils/bullpenFatigue';
import {partitionPitchingStaff} from '../utils/rosterLegality';
import {evaluateUserPitcherHookCue} from '../utils/paOutcomeModel';
import {getPitcherMovement} from '../utils/pitcherRatings';
import {gameAudio} from '../utils/helper';
import type {MusicPlaylistController} from '../utils/musicPlaylistManager';
import {selectPlayerOfTheGameFromLiveGame} from '../utils/potgEngine';
import {FanSentimentIconBadge} from './FanSentimentBadge';
import {
  GameDayFoulPolesLayer,
  GameDayStadiumLayer,
} from './GameDayStadiumLayer';
import {AudioPlayerModal, MusicEqualizerIcon} from './MusicPlayerWidget';
import {PlayerPortrait} from './PlayerPortrait';

// ============================================================================
// HELPER STYLES & FORMATTERS
// ============================================================================

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function fatigueColors(status: FatigueStatus): {
  bar: string;
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case 'Fresh':
      return {
        bar: THEME.emerald,
        bg: THEME.emeraldSoft,
        text: THEME.emerald,
        border: THEME.emeraldBorder,
      };
    case 'Solid':
      return {
        bar: '#38BDF8',
        bg: THEME.infoBg,
        text: THEME.infoText,
        border: THEME.infoBorder,
      };
    case 'Tiring':
      return {
        bar: THEME.gold,
        bg: THEME.goldSoft,
        text: THEME.gold,
        border: THEME.goldBorder,
      };
    case 'Exhausted':
      return {
        bar: THEME.crimson,
        bg: THEME.crimsonSoft,
        text: THEME.crimson,
        border: THEME.crimsonBorder,
      };
  }
}

function getBatterArchetype(batter: LiveBatterLine): {
  label: string;
  bg: string;
  text: string;
  border: string;
} {
  if (batter.power >= 80) {
    return {
      label: 'Slugger',
      bg: THEME.goldSoft,
      text: THEME.gold,
      border: THEME.goldBorder,
    };
  }
  if (batter.power >= 72 && batter.power >= batter.contact) {
    return {
      label: 'Power Bat',
      bg: THEME.goldSoft,
      text: THEME.gold,
      border: THEME.goldBorder,
    };
  }
  if (batter.speed >= 80) {
    return {
      label: 'Speedster',
      bg: THEME.emeraldSoft,
      text: THEME.emerald,
      border: THEME.emeraldBorder,
    };
  }
  if (batter.contact >= 75) {
    return {
      label: 'Contact',
      bg: THEME.infoBg,
      text: THEME.infoText,
      border: THEME.infoBorder,
    };
  }
  return {
    label: `${batter.position} · ${batter.bats}HB`,
    bg: THEME.surfaceRecessed,
    text: THEME.inkSecondary,
    border: THEME.borderHairline,
  };
}

function resultBadgeColors(code: PlayByPlayEntry['resultCode']): {
  bg: string;
  text: string;
} {
  switch (code) {
    case 'HR':
      return {bg: THEME.goldSoft, text: THEME.gold};
    case '3B':
    case '2B':
    case '1B':
    case 'SB':
      return {bg: THEME.emeraldSoft, text: THEME.emerald};
    case 'BB':
    case 'HBP':
    case 'SF':
      return {bg: THEME.infoBg, text: THEME.infoText};
    case 'FC':
      return {bg: 'rgba(251, 146, 60, 0.16)', text: '#FB923C'};
    case 'SO':
    case 'GIDP':
    case 'CS':
      return {bg: THEME.crimsonSoft, text: THEME.crimson};
    case 'SUB':
      return {bg: '#EDF4FC', text: '#0A1118'};
    default:
      return {bg: THEME.surfaceRecessed, text: THEME.inkSecondary};
  }
}

// ============================================================================
// COMIC / BROADCAST BIG MOMENT POP-UP OVERLAY
// ============================================================================

const BIG_MOMENT_THEME: Record<
  BigMomentKind,
  {
    cardBg: string;
    borderColor: string;
    comicShadow: string;
    ribbonBg: string;
    ribbonText: string;
    headlineColor: string;
    headlineShadow: string;
    stripeColor: string;
    hintColor: string;
    hintBorder: string;
  }
> = {
  WALK_OFF: {
    cardBg:
      'linear-gradient(145deg, rgba(9, 46, 33, 0.97) 0%, rgba(14, 29, 36, 0.98) 54%, rgba(56, 39, 8, 0.97) 100%)',
    borderColor: '#F59E0B',
    comicShadow:
      '5px 5px 0px #10B981, 0 14px 36px rgba(0, 0, 0, 0.75), 0 0 32px rgba(16, 185, 129, 0.44)',
    ribbonBg: 'linear-gradient(90deg, #F59E0B 0%, #34D399 100%)',
    ribbonText: '#06110D',
    headlineColor: '#FEF3C7',
    headlineShadow: '0 3px 0 #072219, 0 0 18px rgba(245, 158, 11, 0.5)',
    stripeColor: '#10B981',
    hintColor: '#6EE7B7',
    hintBorder: 'rgba(110, 231, 183, 0.4)',
  },
  MILESTONE: {
    cardBg:
      'linear-gradient(145deg, rgba(58, 38, 6, 0.98) 0%, rgba(18, 28, 39, 0.98) 52%, rgba(66, 42, 7, 0.98) 100%)',
    borderColor: THEME.gold,
    comicShadow:
      '5px 5px 0px #B45309, 0 14px 36px rgba(0, 0, 0, 0.78), 0 0 36px rgba(245, 158, 11, 0.52)',
    ribbonBg: 'linear-gradient(90deg, #FDE68A 0%, #F59E0B 100%)',
    ribbonText: '#1A0F02',
    headlineColor: '#FEF3C7',
    headlineShadow: '0 3px 0 #451A03, 0 0 18px rgba(245, 158, 11, 0.58)',
    stripeColor: THEME.gold,
    hintColor: '#FDE68A',
    hintBorder: 'rgba(245, 158, 11, 0.48)',
  },
  GRAND_SLAM: {
    cardBg:
      'linear-gradient(145deg, rgba(61, 36, 6, 0.98) 0%, rgba(28, 22, 14, 0.98) 52%, rgba(71, 33, 8, 0.98) 100%)',
    borderColor: '#FBBF24',
    comicShadow:
      '5px 5px 0px #D97706, 0 14px 36px rgba(0, 0, 0, 0.75), 0 0 34px rgba(245, 158, 11, 0.46)',
    ribbonBg: 'linear-gradient(90deg, #FDE047 0%, #F59E0B 100%)',
    ribbonText: '#1A0F02',
    headlineColor: '#FFFBEB',
    headlineShadow: '0 3px 0 #451A03, 0 0 18px rgba(251, 191, 36, 0.52)',
    stripeColor: '#F59E0B',
    hintColor: '#FDE68A',
    hintBorder: 'rgba(253, 230, 138, 0.42)',
  },
  HOME_RUN: {
    cardBg:
      'linear-gradient(145deg, rgba(63, 18, 15, 0.98) 0%, rgba(28, 17, 22, 0.98) 52%, rgba(68, 26, 9, 0.98) 100%)',
    borderColor: '#FB923C',
    comicShadow:
      '5px 5px 0px #DC2626, 0 14px 36px rgba(0, 0, 0, 0.75), 0 0 30px rgba(239, 68, 68, 0.42)',
    ribbonBg: 'linear-gradient(90deg, #FB923C 0%, #EF4444 100%)',
    ribbonText: '#190705',
    headlineColor: '#FFF7ED',
    headlineShadow: '0 3px 0 #450A0A, 0 0 16px rgba(251, 146, 60, 0.48)',
    stripeColor: '#EF4444',
    hintColor: '#FDBA74',
    hintBorder: 'rgba(253, 186, 116, 0.42)',
  },
  TEN_STRIKEOUTS: {
    cardBg:
      'linear-gradient(145deg, rgba(7, 42, 66, 0.98) 0%, rgba(13, 25, 44, 0.98) 54%, rgba(10, 50, 74, 0.98) 100%)',
    borderColor: '#22D3EE',
    comicShadow:
      '5px 5px 0px #2563EB, 0 14px 36px rgba(0, 0, 0, 0.75), 0 0 32px rgba(34, 211, 238, 0.44)',
    ribbonBg: 'linear-gradient(90deg, #22D3EE 0%, #3B82F6 100%)',
    ribbonText: '#03131E',
    headlineColor: '#ECFEFF',
    headlineShadow: '0 3px 0 #082F49, 0 0 16px rgba(34, 211, 238, 0.48)',
    stripeColor: '#38BDF8',
    hintColor: '#67E8F9',
    hintBorder: 'rgba(103, 232, 249, 0.42)',
  },
  HIGH_PRESSURE_K: {
    cardBg:
      'linear-gradient(145deg, rgba(39, 20, 70, 0.98) 0%, rgba(20, 21, 41, 0.98) 54%, rgba(52, 32, 14, 0.98) 100%)',
    borderColor: '#A78BFA',
    comicShadow:
      '5px 5px 0px #F59E0B, 0 14px 36px rgba(0, 0, 0, 0.75), 0 0 30px rgba(167, 139, 250, 0.42)',
    ribbonBg: 'linear-gradient(90deg, #C4B5FD 0%, #F59E0B 100%)',
    ribbonText: '#130A24',
    headlineColor: '#F5F3FF',
    headlineShadow: '0 3px 0 #2E1065, 0 0 16px rgba(167, 139, 250, 0.48)',
    stripeColor: '#F59E0B',
    hintColor: '#DDD6FE',
    hintBorder: 'rgba(221, 214, 254, 0.42)',
  },
};

function BigMomentPopupOverlay({
  moment,
  onDismiss,
}: {
  moment: BigMomentAlert;
  onDismiss: () => void;
}) {
  const palette = BIG_MOMENT_THEME[moment.kind];

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const styleId = 'diamond-ledger-big-moment-anim';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        @keyframes dlBigMomentBackdropIn {
          0% { opacity: 0; }
          100% { opacity: 1; }
        }
        @keyframes dlBigMomentPopIn {
          0% { opacity: 0; transform: scale(0.74) rotate(-3.5deg) translateY(10px); }
          64% { opacity: 1; transform: scale(1.045) rotate(-1.5deg) translateY(-2px); }
          100% { opacity: 1; transform: scale(1) rotate(-1.1deg) translateY(0); }
        }
        @keyframes dlBigMomentPulse {
          0%, 100% { opacity: 0.72; transform: scale(0.985); }
          50% { opacity: 1; transform: scale(1.03); }
        }
      `;
      document.head.appendChild(style);
    }
  }, []);

  return (
    <div
      data-testid="gameday-big-moment-overlay"
      data-moment-kind={moment.kind}
      role="button"
      tabIndex={0}
      aria-label={`${moment.categoryLabel}: ${moment.exclamation}. ${moment.subtext}. Tap to continue.`}
      onClick={(e) => {
        e.stopPropagation();
        onDismiss();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
          e.stopPropagation();
          onDismiss();
        }
      }}
      className="absolute inset-0 z-30 flex items-center justify-center p-2.5 sm:p-4 cursor-pointer select-none focus:outline-none"
      style={{
        backgroundColor: 'rgba(6, 11, 17, 0.68)',
        backdropFilter: 'blur(2.5px)',
        animation: 'dlBigMomentBackdropIn 160ms ease-out forwards',
      }}>
      <div
        key={moment.id}
        data-testid="gameday-big-moment-card"
        className="relative w-full max-w-[330px] sm:max-w-[390px] max-h-full overflow-hidden rounded-2xl border-[2.5px] px-3.5 py-2.5 sm:px-5 sm:py-3.5 text-center flex flex-col items-center gap-1.5 sm:gap-2"
        style={{
          background: palette.cardBg,
          borderColor: palette.borderColor,
          boxShadow: palette.comicShadow,
          animation:
            'dlBigMomentPopIn 290ms cubic-bezier(0.22, 1.25, 0.36, 1) forwards',
        }}>
        {/* Subtle Comic Halftone Dot Texture Overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.1]"
          style={{
            backgroundImage:
              'radial-gradient(circle, rgba(255,255,255,0.9) 1px, transparent 1.2px)',
            backgroundSize: '10px 10px',
          }}
        />

        {/* Diagonal Broadcast Accent Edge Bars */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-0 h-1"
          style={{background: palette.ribbonBg}}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 inset-x-0 h-0.5 opacity-75"
          style={{backgroundColor: palette.stripeColor}}
        />

        {/* Top Category Ribbon Pill */}
        <div
          data-testid="gameday-big-moment-ribbon"
          className="relative z-10 inline-flex items-center justify-center px-3 py-0.5 sm:px-3.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-mono font-black uppercase tracking-[0.14em] shadow-md -skew-x-6"
          style={{
            background: palette.ribbonBg,
            color: palette.ribbonText,
          }}>
          <span className="skew-x-6">{moment.categoryLabel}</span>
        </div>

        {/* Bold Condensed Broadcast Exclamation Headline */}
        <div
          data-testid="gameday-big-moment-headline"
          className="relative z-10 font-extrabold uppercase tracking-tight leading-[1.03] text-2xl sm:text-[30px] [@media(max-height:450px)]:text-xl -skew-x-3 px-1"
          style={{
            fontFamily: THEME.fontDisplay,
            color: palette.headlineColor,
            textShadow: palette.headlineShadow,
          }}>
          {moment.exclamation}
        </div>

        {/* Concise Player / Play Subtext */}
        <div
          data-testid="gameday-big-moment-subtext"
          className="relative z-10 max-w-full px-2.5 py-1 rounded-lg border text-[11px] sm:text-xs font-mono font-bold leading-snug tracking-tight"
          style={{
            backgroundColor: 'rgba(7, 13, 21, 0.72)',
            borderColor: 'rgba(255, 255, 255, 0.16)',
            color: '#F3F7FB',
          }}>
          {moment.subtext}
        </div>

        {/* Pulsing Tap-to-Continue Hint */}
        <div
          data-testid="gameday-big-moment-hint"
          className="relative z-10 mt-0.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[10px] sm:text-[11px] font-mono font-extrabold uppercase tracking-wider"
          style={{
            backgroundColor: 'rgba(10, 17, 24, 0.62)',
            borderColor: palette.hintBorder,
            color: palette.hintColor,
            animation: 'dlBigMomentPulse 1.35s ease-in-out infinite',
          }}>
          <span>Tap to continue</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// LIVE MILESTONE & STREAK STORYLINE PILL RESOLVER (NARRATIVE-ONLY)
// ============================================================================

const STORYLINE_GP_MARKS: readonly number[] = [100, 250, 500, 750, 1000];
const STORYLINE_MAX_CHARS = 58;

interface LiveMatchupStoryline {
  kind: 'MILESTONE' | 'HIT_STREAK' | 'GP_STREAK';
  text: string;
  fullText: string;
  color: string;
}

function getStorylinePlayerLastName(
  player: {name: string; shortName: string},
): string {
  const parts = (player.name || '').trim().split(/\s+/);
  if (parts.length >= 2) return parts[parts.length - 1];
  return (player.shortName || player.name || 'Player').trim();
}

function truncateStorylineText(text: string, maxChars = STORYLINE_MAX_CHARS): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1).trimEnd()}…`;
}

function computeLiveMatchupStoryline(
  live: LiveGameState,
  currentBatter: LiveBatterLine | undefined,
  activePitcher: LivePitcherLine | undefined,
): LiveMatchupStoryline | null {
  if (
    !ENABLE_CAREER_MILESTONE_STORIES ||
    live.isComplete ||
    live.isAllStar ||
    live.isPostseason
  ) {
    return null;
  }

  type MilestoneCandidate = {
    remaining: number;
    isBatter: boolean;
    fullText: string;
  };
  const milestoneCandidates: MilestoneCandidate[] = [];

  if (currentBatter?.milestoneWatch?.items?.length) {
    const lastName = getStorylinePlayerLastName(currentBatter);
    for (const item of currentBatter.milestoneWatch.items) {
      if (item.stat !== 'HR' && item.stat !== 'H' && item.stat !== 'RBI') {
        continue;
      }
      const base = currentBatter.milestoneWatch.baseline[item.stat];
      if (typeof base !== 'number' || !Number.isFinite(base)) continue;
      const liveStat =
        item.stat === 'HR'
          ? currentBatter.hr
          : item.stat === 'H'
            ? currentBatter.h
            : currentBatter.rbi;
      const remaining = item.mark - (base + liveStat);
      if (remaining > 0) {
        milestoneCandidates.push({
          remaining,
          isBatter: true,
          fullText: `${lastName}: Needs ${remaining} ${item.stat} for ${item.mark.toLocaleString('en-US')} career`,
        });
      }
    }
  }

  if (activePitcher?.milestoneWatch?.items?.length) {
    const lastName = getStorylinePlayerLastName(activePitcher);
    for (const item of activePitcher.milestoneWatch.items) {
      if (item.stat !== 'SO' && item.stat !== 'W' && item.stat !== 'SV') {
        continue;
      }
      const base = activePitcher.milestoneWatch.baseline[item.stat];
      if (typeof base !== 'number' || !Number.isFinite(base)) continue;
      const liveStat = item.stat === 'SO' ? activePitcher.so : 0;
      const remaining = item.mark - (base + liveStat);
      if (remaining > 0) {
        milestoneCandidates.push({
          remaining,
          isBatter: false,
          fullText: `${lastName}: Needs ${remaining} ${item.stat} for ${item.mark.toLocaleString('en-US')} career`,
        });
      }
    }
  }

  milestoneCandidates.sort(
    (a, b) =>
      a.remaining - b.remaining || (b.isBatter ? 1 : 0) - (a.isBatter ? 1 : 0),
  );

  // Priority 1: Milestone needing 1–3 more
  const urgentMilestone = milestoneCandidates.find(
    (c) => c.remaining >= 1 && c.remaining <= 3,
  );
  if (urgentMilestone) {
    return {
      kind: 'MILESTONE',
      fullText: urgentMilestone.fullText,
      text: truncateStorylineText(urgentMilestone.fullText),
      color: THEME.gold,
    };
  }

  // Priority 2: Hit streak (>= 10 games, current batter)
  const baseHitStreak = currentBatter?.milestoneWatch?.baseline.hitStreak;
  if (
    currentBatter &&
    typeof baseHitStreak === 'number' &&
    Number.isFinite(baseHitStreak) &&
    baseHitStreak >= 10
  ) {
    const lastName = getStorylinePlayerLastName(currentBatter);
    const fullText =
      currentBatter.h >= 1
        ? `${lastName}: Hit streak extended to ${baseHitStreak + 1}`
        : `${lastName}: Hit streak on the line: ${baseHitStreak} games`;
    return {
      kind: 'HIT_STREAK',
      fullText,
      text: truncateStorylineText(fullText),
      color: THEME.emerald,
    };
  }

  // Priority 3: Games-played streak within 5 of 100/250/500/750/1000
  const checkGpStreak = (
    p: {name: string; shortName: string; milestoneWatch?: LiveBatterLine['milestoneWatch']} | undefined,
  ): LiveMatchupStoryline | null => {
    const baseGp = p?.milestoneWatch?.baseline.gamesPlayedStreak;
    if (!p || typeof baseGp !== 'number' || !Number.isFinite(baseGp)) {
      return null;
    }
    const gpNow = baseGp + 1;
    const withinRange = STORYLINE_GP_MARKS.some(
      (m) => m - gpNow >= 0 && m - gpNow <= 5,
    );
    if (!withinRange) return null;
    const lastName = getStorylinePlayerLastName(p);
    const fullText = `${lastName}: Games-played streak: ${gpNow.toLocaleString('en-US')}`;
    return {
      kind: 'GP_STREAK',
      fullText,
      text: truncateStorylineText(fullText),
      color: THEME.infoText,
    };
  };

  const batterGp = checkGpStreak(currentBatter);
  if (batterGp) return batterGp;
  const pitcherGp = checkGpStreak(activePitcher);
  if (pitcherGp) return pitcherGp;

  // Priority 4 (fallback): Tier-1 approaching milestone with remaining > 3
  if (milestoneCandidates.length > 0) {
    const best = milestoneCandidates[0];
    return {
      kind: 'MILESTONE',
      fullText: best.fullText,
      text: truncateStorylineText(best.fullText),
      color: THEME.gold,
    };
  }

  return null;
}

// ============================================================================
// OVERHEAD 2D BASEBALL FIELD SVG
// ============================================================================

function OverheadBaseballFieldSvg({
  live,
  season,
  onFieldCardMaxHeightChange,
}: {
  live: LiveGameState;
  season: SeasonState;
  onFieldCardMaxHeightChange?: (maxHeightPx: number | undefined) => void;
}) {
  const [svgStageEl, setSvgStageEl] = useState<HTMLDivElement | null>(null);
  const [lastPlayBannerEl, setLastPlayBannerEl] =
    useState<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{width: number; height: number}>({
    width: 0,
    height: 0,
  });

  useEffect(() => {
    if (!svgStageEl) {
      onFieldCardMaxHeightChange?.(undefined);
      return;
    }
    const measure = () => {
      const w = Math.round(svgStageEl.clientWidth);
      const h = Math.round(svgStageEl.clientHeight);
      setStageSize((prev) =>
        prev.width === w && prev.height === h ? prev : {width: w, height: h},
      );
      if (w > 0 && lastPlayBannerEl) {
        const bannerH = Math.round(lastPlayBannerEl.offsetHeight);
        if (bannerH > 0) {
          const maxSvgH = Math.round(
            w * (STADIUM_VIEWBOX_HEIGHT / STADIUM_VIEWBOX_SAFE_WIDTH),
          );
          onFieldCardMaxHeightChange?.(maxSvgH + bannerH + 2);
        }
      }
    };
    measure();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(svgStageEl);
      if (lastPlayBannerEl) ro.observe(lastPlayBannerEl);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [svgStageEl, lastPlayBannerEl, onFieldCardMaxHeightChange]);

  const dynamicVb = useMemo(
    () => computeDynamicStadiumViewBox(stageSize.width, stageSize.height),
    [stageSize.width, stageSize.height],
  );

  const fieldingColor = live.isTop
    ? live.homeTeam.primaryColor
    : live.awayTeam.primaryColor;
  const battingColor = live.isTop
    ? live.awayTeam.primaryColor
    : live.homeTeam.primaryColor;

  const activePitcher = live.isTop
    ? live.homePitchLines[live.homePitchLines.length - 1]
    : live.awayPitchLines[live.awayPitchLines.length - 1];
  const batLines = live.isTop ? live.awayBatLines : live.homeBatLines;
  const batIdx = live.isTop ? live.awayBatIdx : live.homeBatIdx;
  const currentBatter = batLines[batIdx % batLines.length];

  const homePalette = useMemo(
    () => resolveTeamPalette(live.homeTeam),
    [live.homeTeam],
  );

  const storyline = computeLiveMatchupStoryline(
    live,
    currentBatter,
    activePitcher,
  );

  const attendanceInfo = useMemo(
    () => resolveLiveGameAttendance(live, season),
    [
      live.gameId,
      live.dayIndex,
      live.attendance,
      live.stadiumCapacity,
      live.attendancePct,
      live.homeTeam.id,
      live.awayTeam.id,
      live.isPostseason,
      live.isAllStar,
      season.userTeamId,
    ],
  );
  const stadiumGameSeed = `${live.gameId}-${live.dayIndex}-${live.homeTeam.id}`;

  const [r1, r2, r3] =
    live.isComplete || live.outs >= 3 ? [null, null, null] : live.bases;
  const hz = live.lastHitZone;
  const fieldDef = live.isTop ? live.homeDefense : live.awayDefense;

  // Shared field coordinates (Home at 230, 342; enclosed by 508x521 multi-deck stadium bowl)
  const fielders = GAME_DAY_FIELDER_COORDS;
  const homePt = HOME_PLATE_PT;
  const firstPt = FIRST_BASE_PT;
  const secondPt = SECOND_BASE_PT;
  const thirdPt = THIRD_BASE_PT;

  // Top HUD pill horizontal alignment tracks dynamic viewBox bounds (>= 4 units inset per side)
  const topPillInsetX = 4;
  const attPillX = dynamicVb.minX + topPillInsetX;
  const defPillWidth = 112;
  const defPillX =
    dynamicVb.minX + dynamicVb.width - defPillWidth - topPillInsetX;
  const storylinePillWidth = Math.max(0, dynamicVb.width - topPillInsetX * 2);

  const trajectoryColor =
    hz?.kind === 'homer'
      ? '#FACC15'
      : hz?.kind === 'liner' || hz?.kind === 'steal'
        ? '#7CE3AE'
        : hz?.kind === 'strikeout'
          ? '#F58A82'
          : '#FFFFFF';

  return (
    <div className="relative flex-1 min-h-0 w-full flex flex-col overflow-hidden">
      <div
        ref={setSvgStageEl}
        data-testid="gameday-svg-stage"
        className="relative flex-1 min-h-0 w-full m-0 flex items-center justify-center overflow-hidden">
      <svg
        viewBox={dynamicVb.viewBox}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full max-w-full max-h-full block select-none"
        role="img"
        aria-label="Overhead Baseball Stadium & Field View">
        <defs>
          {/* Clip path for the outfield playing surface wedge */}
          <clipPath id="field-grass-clip">
            <path d={OUTFIELD_GRASS_CLIP_D} />
          </clipPath>
          {/* Mowed grass stripe pattern */}
          <pattern
            id="mow-stripes"
            width="28"
            height="28"
            patternUnits="userSpaceOnUse">
            <rect width="14" height="28" fill="#236841" />
            <rect x="14" width="14" height="28" fill="#297449" />
          </pattern>
        </defs>

        {/* Full 360° Flat-Vector Multi-Deck Stadium Bowl, Scoreboard & Dynamic Attendance Spectators */}
        <GameDayStadiumLayer
          homeTeamId={live.homeTeam.id}
          homeTeamCode={live.homeTeam.code}
          primaryColor={homePalette.primaryColor}
          secondaryColor={homePalette.secondaryColor}
          accentColor={homePalette.accentColor}
          attendancePct={attendanceInfo.attendancePct}
          gameSeed={stadiumGameSeed}
        />

        {/* Foul Territory Turf (Strictly inside/below the outfield wall & stadium retaining wall) */}
        <path d={FOUL_TERRITORY_PATH_D} fill="#1F5636" />

        {/* Warning Track Arc (Warm Cedar Dirt) */}
        <path d={WARNING_TRACK_PATH_D} fill="#A97B53" />

        {/* Lush Mowed Outfield Grass */}
        <g clipPath="url(#field-grass-clip)">
          <rect
            x="0"
            y="0"
            width={FIELD_VIEWBOX_WIDTH}
            height={FIELD_VIEWBOX_HEIGHT}
            fill="url(#mow-stripes)"
          />
        </g>

        {/* Outfield Wall Outline & Yellow Home-Run Rail */}
        <path
          data-testid="gameday-outfield-wall"
          d={OUTFIELD_WALL_OUTER_ARC_D}
          fill="none"
          stroke="#102619"
          strokeWidth={OUTFIELD_WALL_STROKE_WIDTH}
        />
        <path
          d={OUTFIELD_WALL_RAIL_ARC_D}
          fill="none"
          stroke="#E5C67A"
          strokeWidth="1.6"
          strokeOpacity="0.88"
        />

        {/* Outfield Distance Markers (Aligned to 330 ft lines / 405 ft dead center) */}
        <text
          x="56"
          y="153"
          fill="#EFE7D6"
          fontSize="9"
          fontWeight="700"
          fontFamily="monospace"
          opacity="0.88">
          330
        </text>
        <text
          x="230"
          y="68"
          textAnchor="middle"
          fill="#EFE7D6"
          fontSize="9"
          fontWeight="700"
          fontFamily="monospace"
          opacity="0.88">
          405
        </text>
        <text
          x="404"
          y="153"
          textAnchor="end"
          fill="#EFE7D6"
          fontSize="9"
          fontWeight="700"
          fontFamily="monospace"
          opacity="0.88">
          330
        </text>

        {/* Authentic Curved Infield Clay Arc (Generously Enclosing 1B, 2B & 3B) */}
        <path
          data-testid="gameday-infield-dirt-arc"
          d={INFIELD_DIRT_PATH_D}
          fill="#C99A6B"
          stroke="#B48556"
          strokeWidth="1.3"
        />

        {/* Inner Infield Grass Diamond */}
        <polygon points={INFIELD_GRASS_POINTS} fill="#287348" />

        {/* Basepaths (Crisp Clay Lanes) */}
        <line
          x1={homePt.x}
          y1={homePt.y}
          x2={firstPt.x}
          y2={firstPt.y}
          stroke="#D7AC7E"
          strokeWidth="7"
        />
        <line
          x1={firstPt.x}
          y1={firstPt.y}
          x2={secondPt.x}
          y2={secondPt.y}
          stroke="#D7AC7E"
          strokeWidth="7"
        />
        <line
          x1={secondPt.x}
          y1={secondPt.y}
          x2={thirdPt.x}
          y2={thirdPt.y}
          stroke="#D7AC7E"
          strokeWidth="7"
        />
        <line
          x1={thirdPt.x}
          y1={thirdPt.y}
          x2={homePt.x}
          y2={homePt.y}
          stroke="#D7AC7E"
          strokeWidth="7"
        />

        {/* Foul Lines extending from Home Plate to Foul Poles */}
        <line
          x1={FOUL_ORIGIN_PT.x}
          y1={FOUL_ORIGIN_PT.y}
          x2={LEFT_FOUL_POLE_PT.x}
          y2={LEFT_FOUL_POLE_PT.y}
          stroke="#F8F6F0"
          strokeWidth="1.8"
          strokeOpacity="0.92"
        />
        <line
          x1={FOUL_ORIGIN_PT.x}
          y1={FOUL_ORIGIN_PT.y}
          x2={RIGHT_FOUL_POLE_PT.x}
          y2={RIGHT_FOUL_POLE_PT.y}
          stroke="#F8F6F0"
          strokeWidth="1.8"
          strokeOpacity="0.92"
        />

        {/* Crisp Retaining Wall Coping, Recessed Dugouts & Tall Yellow Foul Poles */}
        <GameDayFoulPolesLayer />

        {/* Home Plate Dirt Circle & Batter's Boxes */}
        <circle cx={homePt.x} cy={homePt.y} r="20" fill="#C99A6B" />
        <rect
          x="213"
          y="334"
          width="8"
          height="16"
          fill="none"
          stroke="#F8F6F0"
          strokeWidth="1"
          opacity="0.8"
        />
        <rect
          x="239"
          y="334"
          width="8"
          height="16"
          fill="none"
          stroke="#F8F6F0"
          strokeWidth="1"
          opacity="0.8"
        />

        {/* Pitcher's Mound & Rubber */}
        <circle
          cx={PITCHER_MOUND_PT.x}
          cy={PITCHER_MOUND_PT.y}
          r="15"
          fill="#C99A6B"
          stroke="#B48556"
          strokeWidth="1.2"
        />
        <rect x="224" y="262.5" width="12" height="3" rx="1" fill="#FFFFFF" />

        {/* Home Plate Pentagon */}
        <polygon
          points="225,337 235,337 235,342 230,347 225,342"
          fill="#FFFFFF"
          stroke="#181C20"
          strokeWidth="1"
        />

        {/* 1B / 2B / 3B Bases (Highlighted Gold When Occupied!) */}
        {[
          {pt: firstPt, occupied: Boolean(r1), runnerId: r1?.playerId ?? 'empty', label: '1B'},
          {pt: secondPt, occupied: Boolean(r2), runnerId: r2?.playerId ?? 'empty', label: '2B'},
          {pt: thirdPt, occupied: Boolean(r3), runnerId: r3?.playerId ?? 'empty', label: '3B'},
        ].map(({pt, occupied, runnerId, label}) => (
          <g
            key={`${label}-${runnerId}`}
            data-testid={`diamond-base-${label}`}
            data-occupied={occupied ? 'true' : 'false'}
            transform={`translate(${pt.x}, ${pt.y})`}>
            {occupied && (
              <circle
                cx="0"
                cy="0"
                r="14"
                fill="#F5C242"
                fillOpacity="0.32"
              />
            )}
            <rect
              x="-6.5"
              y="-6.5"
              width="13"
              height="13"
              transform="rotate(45)"
              fill={occupied ? '#F5C242' : '#FFFFFF'}
              stroke={occupied ? '#181C20' : '#4F5760'}
              strokeWidth={occupied ? '2' : '1.2'}
            />
          </g>
        ))}

        {/* Defensive Position Markers with Assigned Fielder Names & OOP Rings */}
        {fielders.map((f) => {
          const isP = f.pos === 'P';
          const info =
            !isP && fieldDef?.fielders ? fieldDef.fielders[f.pos] : undefined;
          const isOop = Boolean(info && info.status !== 'natural');
          const ringStroke = !isOop
            ? '#FFFFFF'
            : info?.status === 'secondary'
              ? '#F5C242'
              : '#F87171';
          const labelName = isP
            ? activePitcher?.name.split(' ').slice(-1)[0] ?? ''
            : info?.lastName ?? '';
          return (
            <g key={f.pos} transform={`translate(${f.x}, ${f.y})`}>
              {isOop && (
                <circle
                  cx="0"
                  cy="0"
                  r="13.5"
                  fill="none"
                  stroke={ringStroke}
                  strokeWidth="1.7"
                  strokeDasharray="3 2"
                />
              )}
              <circle
                cx="0"
                cy="0"
                r={isP ? 11.2 : 9.6}
                fill={
                  isOop
                    ? info?.status === 'secondary'
                      ? '#9A6B12'
                      : '#9E231B'
                    : fieldingColor
                }
                stroke={ringStroke}
                strokeWidth={isP || isOop ? '2.1' : '1.5'}
              />
              <text
                x="0"
                y="3.2"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={isP ? '9' : '8'}
                fontWeight="700"
                fontFamily="monospace">
                {f.pos}
              </text>
              {labelName && !isP && (
                <g transform={`translate(0, ${f.pos === 'C' ? 17 : 16})`}>
                  <rect
                    x="-30"
                    y="-7.5"
                    width="60"
                    height="13"
                    rx="3.2"
                    fill="#121C27"
                    fillOpacity="0.9"
                    stroke={isOop ? ringStroke : '#334860'}
                    strokeWidth={isOop ? '0.9' : '0.6'}
                  />
                  <text
                    x="0"
                    y="1.8"
                    textAnchor="middle"
                    fill={isOop ? '#FDE68A' : '#F8F6F0'}
                    fontSize="7.5"
                    fontWeight="700"
                    fontFamily="sans-serif">
                    {labelName.slice(0, 10)}
                    {isOop ? '!' : ''}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Last Play Ball Trajectory & Landing Marker (Layered ABOVE Stadium Stands & Spectators!) */}
        {hz && hz.kind !== 'strikeout' && hz.kind !== 'walk' && (() => {
          const dx = hz.x - homePt.x;
          const midX = (homePt.x + hz.x) / 2;
          const midY = (homePt.y + hz.y) / 2;
          const centerBow =
            Math.abs(dx) < 22
              ? (dx >= 0 ? 1 : -1) * (12 * (1 - Math.abs(dx) / 22))
              : 0;
          const arcCtrlX = midX + centerBow;
          const arcCtrlY =
            hz.kind === 'homer'
              ? Math.max(STADIUM_VIEWBOX_MIN_Y + 8, midY - 64)
              : Math.max(12, midY - 42);
          const pathD =
            hz.kind === 'steal'
              ? `M ${firstPt.x} ${firstPt.y} Q 285 205 ${secondPt.x} ${secondPt.y}`
              : hz.kind === 'homer' || hz.kind === 'fly'
                ? `M ${homePt.x} ${homePt.y} Q ${arcCtrlX.toFixed(1)} ${arcCtrlY.toFixed(1)} ${hz.x} ${hz.y}`
                : `M ${homePt.x} ${homePt.y} L ${hz.x} ${hz.y}`;

          return (
            <g
              data-testid="gameday-ball-tracker"
              data-hit-kind={hz.kind}
              data-hr-distance={hz.distanceFt ?? undefined}
              data-wall-distance={hz.wallDistanceFt ?? undefined}>
              {/* High-Contrast Dark Halo Underlay for Instant Legibility Over Packed Stands */}
              <path
                d={pathD}
                fill="none"
                stroke="#0A1118"
                strokeWidth="4.8"
                strokeLinecap="round"
                opacity="0.72"
              />
              <path
                data-testid="gameday-ball-trajectory"
                d={pathD}
                fill="none"
                stroke={trajectoryColor}
                strokeWidth="2.5"
                strokeDasharray="6 4"
                strokeLinecap="round"
                opacity="0.98"
              />
              <circle
                cx={hz.x}
                cy={hz.y}
                r={hz.kind === 'homer' ? '10' : '8'}
                fill={trajectoryColor}
                fillOpacity="0.34"
              />
              <circle
                cx={hz.x}
                cy={hz.y}
                r="6.2"
                fill="#0A1118"
                fillOpacity="0.88"
              />
              <circle
                data-testid="gameday-ball-landing"
                cx={hz.x}
                cy={hz.y}
                r="4.4"
                fill="#FFFFFF"
                stroke={trajectoryColor}
                strokeWidth="1.2"
              />
            </g>
          );
        })()}

        {/* Live Runner Badges (Name + Speed Rating) on Occupied Bases */}
        {r1 && (
          <g
            key={`runner-1b-${r1.playerId}`}
            data-testid="diamond-runner-1b"
            transform="translate(322, 248)">
            <rect
              x="0"
              y="-13"
              width="126"
              height="24"
              rx="6"
              fill="#181C20"
              fillOpacity="0.92"
              stroke="#F5C242"
              strokeWidth="1.4"
            />
            <circle cx="10" cy="-1" r="4" fill={battingColor} stroke="#FFF" strokeWidth="1" />
            <text
              x="19"
              y="-2"
              fill="#FFFFFF"
              fontSize="9"
              fontWeight="700"
              fontFamily="sans-serif">
              {r1.shortName.slice(0, 12)}
            </text>
            <text
              x="19"
              y="7.5"
              fill="#F5C242"
              fontSize="7.5"
              fontWeight="700"
              fontFamily="monospace">
              1B · SPD {r1.speed}
            </text>
          </g>
        )}

        {r2 && (
          <g
            key={`runner-2b-${r2.playerId}`}
            data-testid="diamond-runner-2b"
            transform="translate(167, 146)">
            <rect
              x="0"
              y="-13"
              width="126"
              height="24"
              rx="6"
              fill="#181C20"
              fillOpacity="0.92"
              stroke="#F5C242"
              strokeWidth="1.4"
            />
            <circle cx="10" cy="-1" r="4" fill={battingColor} stroke="#FFF" strokeWidth="1" />
            <text
              x="19"
              y="-2"
              fill="#FFFFFF"
              fontSize="9"
              fontWeight="700"
              fontFamily="sans-serif">
              {r2.shortName.slice(0, 12)}
            </text>
            <text
              x="19"
              y="7.5"
              fill="#F5C242"
              fontSize="7.5"
              fontWeight="700"
              fontFamily="monospace">
              2B · SPD {r2.speed}
            </text>
          </g>
        )}

        {r3 && (
          <g
            key={`runner-3b-${r3.playerId}`}
            data-testid="diamond-runner-3b"
            transform="translate(12, 248)">
            <rect
              x="0"
              y="-13"
              width="126"
              height="24"
              rx="6"
              fill="#181C20"
              fillOpacity="0.92"
              stroke="#F5C242"
              strokeWidth="1.4"
            />
            <circle cx="10" cy="-1" r="4" fill={battingColor} stroke="#FFF" strokeWidth="1" />
            <text
              x="19"
              y="-2"
              fill="#FFFFFF"
              fontSize="9"
              fontWeight="700"
              fontFamily="sans-serif">
              {r3.shortName.slice(0, 12)}
            </text>
            <text
              x="19"
              y="7.5"
              fill="#F5C242"
              fontSize="7.5"
              fontWeight="700"
              fontFamily="monospace">
              3B · SPD {r3.speed}
            </text>
          </g>
        )}

        {/* Live Milestone / Streak Storyline Pill (4 units below MIN_Y=-58 and 4 units above ATT/DEF at y=-32; hidden in short landscape) */}
        {storyline && (
          <g
            data-testid="gameday-milestone-storyline-pill"
            data-storyline-kind={storyline.kind}
            transform={`translate(${attPillX}, -54)`}
            className="[@media(max-height:450px)]:hidden">
            <title>{storyline.fullText}</title>
            <rect
              x="0"
              y="0"
              width={storylinePillWidth}
              height="18"
              rx="5"
              fill="#121C27"
              fillOpacity={0.94}
              stroke={storyline.color}
              strokeWidth={1.2}
            />
            <text
              x={storylinePillWidth / 2}
              y="12.2"
              textAnchor="middle"
              fill={storyline.color}
              fontSize="9"
              fontWeight={700}
              fontFamily="monospace">
              {storyline.text}
            </text>
          </g>
        )}

        {/* Live Stadium Attendance Pill (Top-Left Exterior Corner — Symmetrical to DEF Pill, Zero Stand Overlap) */}
        {(() => {
          const attPct = attendanceInfo.attendancePct;
          const isSellout = attPct >= 95;
          const pillWidth = isSellout ? 132 : 76;
          const strokeColor = isSellout
            ? '#F59E0B'
            : attPct >= 71
              ? '#7CE3AE'
              : attPct >= 31
                ? '#38BDF8'
                : '#64798F';
          const textColor = isSellout
            ? '#FDE68A'
            : attPct >= 71
              ? '#86EFAC'
              : attPct >= 31
                ? '#BAE6FD'
                : '#CBD5E1';
          return (
            <g
              data-testid="gameday-attendance-badge"
              data-attendance-pct={attPct}
              data-attendance-count={attendanceInfo.attendance}
              data-stadium-capacity={attendanceInfo.stadiumCapacity}
              transform={`translate(${attPillX}, -32)`}>
              <title>
                {`Attendance: ${attendanceInfo.attendance.toLocaleString('en-US')} / ${attendanceInfo.stadiumCapacity.toLocaleString('en-US')} (${attPct}%)`}
              </title>
              <rect
                x="0"
                y="0"
                width={pillWidth}
                height="21"
                rx="5.5"
                fill="#121C27"
                fillOpacity="0.94"
                stroke={strokeColor}
                strokeWidth="1.2"
              />
              <text
                x={pillWidth / 2}
                y="13.8"
                textAnchor="middle"
                fill={textColor}
                fontSize="9.2"
                fontWeight="700"
                fontFamily="monospace">
                {isSellout ? `ATT ${attPct}% · SELLOUT` : `ATT: ${attPct}%`}
              </text>
            </g>
          );
        })()}

        {/* Live Team Effective Defense Tag (Top-Right Exterior Corner — Zero Stand Overlap) */}
        {fieldDef && (
          <g transform={`translate(${defPillX}, -32)`}>
            <rect
              x="0"
              y="0"
              width={defPillWidth}
              height="21"
              rx="5.5"
              fill="#121C27"
              fillOpacity="0.94"
              stroke={fieldDef.penalizedCount > 0 ? '#E87A70' : '#7CE3AE'}
              strokeWidth="1.2"
            />
            <text
              x={defPillWidth / 2}
              y="13.8"
              textAnchor="middle"
              fill={fieldDef.penalizedCount > 0 ? '#FCA5A5' : '#86EFAC'}
              fontSize="9.2"
              fontWeight="700"
              fontFamily="monospace">
              DEF {fieldDef.teamEffectiveDefense}
              {fieldDef.penalizedCount > 0
                ? ` · ${fieldDef.penalizedCount} OOP`
                : ' · NAT'}
            </text>
          </g>
        )}
      </svg>
      </div>

      {/* Reserved Three-Line Last Play Outcome Strip flush edge-to-edge inside outer field card */}
      <div
        ref={setLastPlayBannerEl}
        data-testid="gameday-last-play-banner"
        className="w-full shrink-0 px-2.5 py-1.5 [@media(max-height:450px)]:py-1 min-h-[56px] sm:min-h-[60px] [@media(max-height:450px)]:min-h-[40px] border-t flex items-center justify-between gap-2 text-[11px] sm:text-xs font-medium leading-tight"
        style={{
          backgroundColor:
            live.lastBannerTone === 'gold'
              ? '#241E0F'
              : live.lastBannerTone === 'emerald'
                ? '#0E2921'
                : live.lastBannerTone === 'crimson'
                  ? '#2B1519'
                  : THEME.headerBg,
          borderColor: THEME.borderHairline,
          color:
            live.lastBannerTone === 'gold'
              ? THEME.gold
              : live.lastBannerTone === 'emerald'
                ? THEME.emerald
                : live.lastBannerTone === 'crimson'
                  ? THEME.crimson
                  : THEME.inkPrimary,
        }}>
        <span className="min-w-0 flex-1 line-clamp-3 [@media(max-height:450px)]:line-clamp-2 break-words leading-tight font-semibold">
          {live.lastBannerText}
        </span>
        {hz && (
          <span
            className="self-center shrink-0 font-mono text-[9.5px] sm:text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border leading-none"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            {hz.label}
          </span>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// SHARED LIVE SIMULATION CONTROLS BAR (FIELD VIEW & PLAY-BY-PLAY LEDGER)
// ============================================================================

function SimulationControlsBar({
  liveGame,
  completedGameObj,
  autoPlay,
  autoSpeed,
  accentColor,
  badgeBg,
  bigMomentOpen,
  isMobile,
  viewMode,
  onStepPlay,
  onStepHalfInning,
  onToggleAutoPlay,
  onSelectSpeed,
  onFinishGame,
  onToggleView,
  onOpenBoxScore,
  onReturnToCalendar,
}: {
  liveGame: LiveGameState;
  completedGameObj: ScheduledGame | null;
  autoPlay: boolean;
  autoSpeed: GameDayAutoSpeed;
  accentColor: string;
  badgeBg: string;
  bigMomentOpen?: boolean;
  isMobile: boolean;
  viewMode: 'FIELD' | 'PLAY_BY_PLAY';
  onStepPlay: () => void;
  onStepHalfInning: () => void;
  onToggleAutoPlay: () => void;
  onSelectSpeed: (speed: GameDayAutoSpeed) => void;
  onFinishGame: () => void;
  onToggleView: () => void;
  onOpenBoxScore: (game: ScheduledGame) => void;
  onReturnToCalendar: () => void;
}) {
  const isLedger = viewMode === 'PLAY_BY_PLAY';
  const activeSpeedContrast = getContrastText(badgeBg);
  void onStepHalfInning;

  if (liveGame.isComplete) {
    return (
      <div
        data-testid={
          isLedger ? 'play-by-play-controls-row' : 'gameday-controls-row'
        }
        className="w-full max-w-full flex flex-wrap items-center justify-between sm:justify-center gap-1 sm:gap-1.5">
        {isLedger && (
          <span
            data-testid="play-by-play-final-badge"
            className="px-2.5 py-1 min-h-[34px] sm:min-h-[38px] rounded-full border font-mono font-extrabold text-[10.5px] sm:text-xs flex items-center justify-center whitespace-nowrap shrink-0"
            style={{
              backgroundColor: THEME.emeraldSoft,
              borderColor: THEME.emeraldBorder,
              color: THEME.emerald,
            }}>
            {liveGame.awayInnings.length > 9
              ? `FINAL/${liveGame.awayInnings.length}`
              : 'FINAL'}
          </span>
        )}
        {completedGameObj && (
          <button
            type="button"
            data-testid={
              isLedger
                ? 'play-by-play-box-score-button'
                : 'gameday-box-score-button'
            }
            onClick={() => onOpenBoxScore(completedGameObj)}
            className="flex-1 sm:flex-initial px-3 py-1.5 min-h-[34px] sm:min-h-[38px] rounded-full font-extrabold text-[11px] sm:text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
            style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
            <Trophy size={13} />
            <span>{isLedger ? 'View Box Score' : 'Full Box Score'}</span>
          </button>
        )}
        <button
          type="button"
          data-testid={
            isLedger
              ? 'gameday-field-view-button'
              : 'gameday-play-by-play-button'
          }
          onClick={onToggleView}
          className="flex-1 sm:flex-initial px-2.5 py-1.5 min-h-[34px] sm:min-h-[38px] rounded-full border font-semibold text-[11px] sm:text-xs flex items-center justify-center gap-1 hover:bg-[#1C2C3D] active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderStrong,
            color: THEME.inkPrimary,
          }}>
          {isLedger ? (
            <>
              <ArrowLeft size={13} />
              <span>Field View</span>
            </>
          ) : (
            <>
              <span>Play-by-Play</span>
              {liveGame.playLog.length > 0 && (
                <span
                  className="px-1.5 py-0.5 rounded-full text-[9.5px] font-mono font-bold leading-none"
                  style={{
                    backgroundColor: THEME.cardBg,
                    color: THEME.emerald,
                  }}>
                  {liveGame.playLog.length}
                </span>
              )}
            </>
          )}
        </button>
        <button
          type="button"
          data-testid={
            isLedger
              ? 'play-by-play-continue-button'
              : 'gameday-complete-overview-button'
          }
          onClick={onReturnToCalendar}
          className="px-3 py-1.5 min-h-[34px] sm:min-h-[38px] rounded-full border font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1 hover:bg-[#1C2C3D] active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
            color: isLedger ? THEME.inkPrimary : THEME.inkSecondary,
          }}>
          {!isLedger && <ArrowLeft size={13} />}
          <span>{isLedger ? 'Continue' : 'Overview'}</span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid={
        isLedger ? 'play-by-play-controls-row' : 'gameday-controls-row'
      }
      className="w-full max-w-full flex items-center justify-between sm:justify-center gap-1 sm:gap-1.5 min-w-0">
      <button
        type="button"
        disabled={bigMomentOpen}
        onClick={onStepPlay}
        data-testid="gameday-next-play"
        className="px-2 sm:px-3.5 py-1 min-h-[36px] sm:min-h-[38px] [@media(max-height:450px)]:min-h-[30px] rounded-full font-extrabold text-[10.5px] sm:text-xs flex items-center justify-center gap-1 shadow-sm active:scale-[0.97] transition-all whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
        style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
        <Play
          size={11}
          fill="currentColor"
          className="hidden min-[460px]:inline shrink-0"
        />
        <span>Next Play</span>
        {!isMobile && (
          <span className="hidden lg:inline text-[9px] font-mono px-1 py-0.5 rounded-full bg-black/15">
            SPC
          </span>
        )}
      </button>

      <button
        type="button"
        disabled={bigMomentOpen}
        onClick={onToggleAutoPlay}
        data-testid="gameday-auto-play"
        className="px-2 sm:px-3 py-1 min-h-[36px] sm:min-h-[38px] [@media(max-height:450px)]:min-h-[30px] rounded-full border font-semibold text-[10.5px] sm:text-xs flex items-center justify-center gap-1 active:scale-[0.97] transition-all whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
        style={{
          backgroundColor: autoPlay ? THEME.emerald : THEME.surfaceRecessed,
          color: autoPlay ? '#0A1118' : THEME.inkPrimary,
          borderColor: autoPlay ? THEME.emerald : THEME.borderStrong,
        }}>
        {autoPlay ? (
          <Pause
            size={11}
            className="hidden min-[460px]:inline shrink-0"
          />
        ) : (
          <Play
            size={11}
            className="hidden min-[460px]:inline shrink-0"
          />
        )}
        <span>{autoPlay ? 'Pause' : 'Auto'}</span>
      </button>

      {/* Inline 5-Pill Segmented Auto-Play Speed Selector */}
      <div
        role="group"
        aria-label="Auto-Play Speed"
        data-testid="gameday-speed-selector"
        className="flex-1 sm:flex-none min-w-0 flex items-center p-0.5 rounded-full border"
        style={{
          backgroundColor: THEME.headerBg,
          borderColor: THEME.borderHairline,
        }}>
        {GAME_DAY_AUTO_SPEEDS.map((spec) => {
          const isActive = autoSpeed === spec.value;
          const compactLabel = spec.label
            .replace(/^0\./, '.')
            .replace(/\.0x$/, 'x');
          return (
            <button
              key={spec.label}
              type="button"
              data-testid={`gameday-speed-${spec.label}`}
              aria-pressed={isActive}
              title={`${spec.label} (${spec.paceName} pace · ${(spec.delayMs / 1000).toFixed(2)}s/play)`}
              onClick={() => onSelectSpeed(spec.value)}
              className="flex-1 min-w-0 min-h-[30px] sm:min-h-[32px] [@media(max-height:450px)]:min-h-[26px] px-0.5 min-[430px]:px-1.5 sm:px-2.5 rounded-full font-mono text-[9.5px] min-[400px]:text-[10px] sm:text-[11px] font-extrabold tabular-nums transition-all active:scale-[0.96] whitespace-nowrap flex items-center justify-center"
              style={
                isActive
                  ? {
                      backgroundColor: badgeBg,
                      color: activeSpeedContrast,
                      boxShadow: `0 0 0 1px ${accentColor}`,
                    }
                  : {
                      backgroundColor: 'transparent',
                      color: THEME.inkSecondary,
                    }
              }>
              <span className="min-[400px]:hidden">{compactLabel}</span>
              <span className="hidden min-[400px]:inline">{spec.label}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onFinishGame}
        data-testid="gameday-finish-game"
        className="px-2 sm:px-3 py-1 min-h-[36px] sm:min-h-[38px] [@media(max-height:450px)]:min-h-[30px] rounded-full border font-semibold text-[10.5px] sm:text-xs hover:bg-[#1C2C3D] active:scale-[0.97] transition-all flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}>
        <Zap
          size={11}
          className="hidden min-[480px]:inline shrink-0"
        />
        <span>Finish</span>
      </button>
    </div>
  );
}

// ============================================================================
// MAIN GAME DAY VIEW
// ============================================================================

export function GameDayView({
  season,
  liveGame,
  autoPlay,
  autoSpeed,
  audioController,
  activeBigMoment = null,
  onDismissBigMoment,
  onStartScheduledGame,
  onStartAllStarGame,
  onAdvanceOffDay,
  onStepPlay,
  onStepHalfInning,
  onToggleAutoPlay,
  onSelectSpeed,
  onPitchingChange,
  onFinishGame,
  onOpenBoxScore,
  onOpenPlayerCard,
  onReturnToCalendar,
  isMobile,
}: {
  season: SeasonState;
  liveGame: LiveGameState | null;
  autoPlay: boolean;
  autoSpeed: GameDayAutoSpeed;
  audioController: MusicPlaylistController;
  activeBigMoment?: BigMomentAlert | null;
  onDismissBigMoment?: () => void;
  onStartScheduledGame: (gameId: string) => void;
  onStartAllStarGame: () => void;
  onAdvanceOffDay: () => void;
  onStepPlay: () => void;
  onStepHalfInning: () => void;
  onToggleAutoPlay: () => void;
  onSelectSpeed: (speed: GameDayAutoSpeed) => void;
  onPitchingChange: (side: 'AWAY' | 'HOME', relieverId: string) => void;
  onFinishGame: () => void;
  onOpenBoxScore: (game: ScheduledGame) => void;
  onOpenPlayerCard?: (player: Player, teamId?: string) => void;
  onReturnToCalendar: () => void;
  isMobile: boolean;
}) {
  const [bullpenOpen, setBullpenOpen] = useState(false);
  const [audioModalOpen, setAudioModalOpen] = useState(false);
  const [showPlayByPlayView, setShowPlayByPlayView] = useState(false);
  const [fieldCardMaxHeight, setFieldCardMaxHeight] = useState<
    number | undefined
  >(undefined);
  const logContainerRef = useRef<HTMLDivElement>(null);
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const userPalette = useMemo(
    () => resolveTeamPalette(season.teams[season.userTeamId]),
    [season.teams, season.userTeamId],
  );
  const sfxMuted = audioController.sfxMuted;
  const activeSpeedLabel = getGameDaySpeedSpec(autoSpeed).label;

  // Reset dedicated Play-by-Play sub-view only when switching to a different game
  const liveGameId = liveGame?.gameId ?? null;
  useEffect(() => {
    setShowPlayByPlayView(false);
    setUserScrolledUp(false);
  }, [liveGameId]);

  const isPlayableLiveGame = Boolean(liveGame && !liveGame.isComplete);
  const onStepPlayRef = useRef(onStepPlay);
  onStepPlayRef.current = onStepPlay;
  const activeBigMomentRef = useRef(activeBigMoment);
  activeBigMomentRef.current = activeBigMoment;
  const onDismissBigMomentRef = useRef(onDismissBigMoment);
  onDismissBigMomentRef.current = onDismissBigMoment;

  // Capture Spacebar / Enter while a Big Moment pop-up is open so it dismisses cleanly without double-stepping a play
  useEffect(() => {
    if (!activeBigMoment) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ' && e.key !== 'Enter') {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target?.isContentEditable ||
        target?.closest('input, textarea, select')
      ) {
        return;
      }
      if (
        document.querySelector(
          '[data-playground-modal="true"], [role="dialog"], dialog[open]',
        )
      ) {
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      onDismissBigMomentRef.current?.();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [activeBigMoment]);

  // Escape closes Play-by-Play Ledger back to Field View; Space triggers Next Play directly on the ledger
  useEffect(() => {
    if (!showPlayByPlayView) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.isContentEditable ||
        target?.closest('input, textarea, select')
      ) {
        return;
      }
      if (
        document.querySelector(
          '[data-playground-modal="true"], [role="dialog"], dialog[open]',
        )
      ) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        gameAudio.playCrispClick();
        setShowPlayByPlayView(false);
      } else if (e.code === 'Space' || e.key === ' ') {
        if (activeBigMomentRef.current) return;
        if (target?.closest('button, a, [role="button"]')) return;
        if (!isPlayableLiveGame) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        setUserScrolledUp(false);
        onStepPlayRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [showPlayByPlayView, isPlayableLiveGame]);

  const handleOpenPlayByPlay = () => {
    gameAudio.playCrispClick();
    setUserScrolledUp(false);
    setShowPlayByPlayView(true);
  };

  const handleBackToGame = () => {
    gameAudio.playCrispClick();
    setShowPlayByPlayView(false);
  };

  const handleLedgerStepPlay = () => {
    setUserScrolledUp(false);
    onStepPlay();
  };

  const handleLedgerStepHalfInning = () => {
    setUserScrolledUp(false);
    onStepHalfInning();
  };

  const handleLedgerFinishGame = () => {
    setUserScrolledUp(false);
    onFinishGame();
  };

  // Auto-scroll Play-by-Play log unless user scrolled up to read earlier plays
  const playCount = liveGame?.playLog.length ?? 0;
  useEffect(() => {
    if (!showPlayByPlayView) return;
    const el = logContainerRef.current;
    if (!el || userScrolledUp) return;
    el.scrollTop = el.scrollHeight;
  }, [playCount, userScrolledUp, showPlayByPlayView]);

  const handleLogScroll = () => {
    const el = logContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setUserScrolledUp(distanceFromBottom > 48);
  };

  // Group play-by-play entries by half-inning
  const groupedPlays = useMemo(() => {
    if (!liveGame) return [];
    const groups: Array<{
      key: string;
      label: string;
      entries: PlayByPlayEntry[];
    }> = [];
    for (const entry of liveGame.playLog) {
      const key = `${entry.inning}-${entry.isTop ? 'T' : 'B'}`;
      const label = `${entry.isTop ? 'Top' : 'Bot'} ${ordinal(entry.inning)}`;
      const last = groups[groups.length - 1];
      if (last && last.key === key) {
        last.entries.push(entry);
      } else {
        groups.push({key, label, entries: [entry]});
      }
    }
    return groups;
  }, [liveGame]);

  // --- PRE-GAME READY STATE (WHEN USER TAPS GAME DAY TAB WITH NO LIVE GAME) ---
  if (!liveGame) {
    const activeDay = season.calendarDays[season.currentDayIndex];
    const isAllStarDay = Boolean(activeDay?.isAllStarDay);
    const activeUserGame = activeDay?.gameIds
      .map((id) => season.games[id])
      .find(
        (g) =>
          g &&
          !g.played &&
          (g.awayTeamId === season.userTeamId ||
            g.homeTeamId === season.userTeamId),
      );
    const anyActiveGame =
      activeUserGame ??
      activeDay?.gameIds
        .map((id) => season.games[id])
        .find((g) => g && !g.played);

    return (
      <div
        className="rounded-2xl border p-5 sm:p-7 shadow-xl max-w-2xl mx-auto text-center space-y-4"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <div
          className="w-12 h-12 rounded-full mx-auto flex items-center justify-center border"
          style={{
            backgroundColor: isAllStarDay ? THEME.goldSoft : THEME.emeraldSoft,
            borderColor: isAllStarDay ? THEME.goldBorder : THEME.emeraldBorder,
          }}>
          {isAllStarDay ? (
            <Star size={24} color={THEME.gold} />
          ) : (
            <Activity size={24} color={THEME.emerald} />
          )}
        </div>

        <div>
          <div
            className="text-xs font-mono font-bold uppercase tracking-wider"
            style={{color: isAllStarDay ? THEME.gold : THEME.emerald}}>
            {activeDay ? formatDateReadable(activeDay.dateStr) : 'Game Day'}
          </div>
          <h2
            className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight mt-1"
            style={{fontFamily: THEME.fontDisplay}}>
            {season.phase === 'COMPLETED'
              ? 'Season Complete'
              : isAllStarDay
                ? `${season.year} Mid-Summer All-Star Game`
                : activeDay?.isOffDay
                  ? 'Scheduled League Off Day'
                  : anyActiveGame
                    ? `${season.teams[anyActiveGame.awayTeamId]?.city} ${season.teams[anyActiveGame.awayTeamId]?.mascot} at ${season.teams[anyActiveGame.homeTeamId]?.city} ${season.teams[anyActiveGame.homeTeamId]?.mascot}`
                    : 'No Active Game Scheduled'}
          </h2>
          <p className="text-xs sm:text-sm mt-1.5" style={{color: THEME.inkSecondary}}>
            {season.phase === 'COMPLETED'
              ? 'Start a new season from the Menu or Club Switcher to take the field again.'
              : isAllStarDay
                ? 'Manage the West All-Stars vs. East All-Stars pitch-by-pitch on the overhead field.'
                : activeDay?.isOffDay
                  ? 'All 30 clubs are resting today. Advance past the off day to reach your next scheduled matchup.'
                  : 'Step through every plate appearance live on the overhead baseball diamond, track baserunners and pitcher fatigue, and call to the bullpen.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {season.phase !== 'COMPLETED' && isAllStarDay && !season.allStar?.played && (
            <button
              type="button"
              onClick={onStartAllStarGame}
              className="px-5 py-2.5 min-h-[44px] rounded-xl font-extrabold text-sm flex items-center gap-2"
              style={{backgroundColor: THEME.gold, color: '#0A1118'}}>
              <Star size={16} />
              Launch All-Star Game Day
            </button>
          )}
          {season.phase !== 'COMPLETED' && anyActiveGame && (
            <button
              type="button"
              onClick={() => onStartScheduledGame(anyActiveGame.id)}
              className="px-5 py-2.5 min-h-[44px] rounded-xl font-extrabold text-sm flex items-center gap-2"
              style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
              <Play size={16} fill="currentColor" />
              Take the Field — Play Game Day
            </button>
          )}
          {season.phase !== 'COMPLETED' && activeDay?.isOffDay && (
            <button
              type="button"
              onClick={onAdvanceOffDay}
              className="px-5 py-2.5 min-h-[44px] rounded-xl font-extrabold text-sm flex items-center gap-2"
              style={{backgroundColor: '#EDF4FC', color: '#0A1118'}}>
              <Play size={16} fill="currentColor" />
              Advance Past Off Day
            </button>
          )}
          <button
            type="button"
            data-testid="gameday-back-to-overview"
            onClick={onReturnToCalendar}
            className="px-4 py-2.5 min-h-[44px] rounded-xl border font-semibold text-sm flex items-center gap-1.5 hover:bg-[#1C2C3D]"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderStrong,
              color: THEME.inkPrimary,
            }}>
            <ArrowLeft size={14} />
            <span>Back to Overview</span>
          </button>
        </div>
      </div>
    );
  }

  // --- ACTIVE LIVE GAME VIEW ---
  const fieldingSide: 'AWAY' | 'HOME' = liveGame.isTop ? 'HOME' : 'AWAY';
  const fieldingTeamId =
    fieldingSide === 'HOME' ? liveGame.homeTeam.id : liveGame.awayTeam.id;
  const battingTeamId = liveGame.isTop
    ? liveGame.awayTeam.id
    : liveGame.homeTeam.id;
  const activePitcher = liveGame.isTop
    ? liveGame.homePitchLines[liveGame.homePitchLines.length - 1]
    : liveGame.awayPitchLines[liveGame.awayPitchLines.length - 1];
  const batLines = liveGame.isTop
    ? liveGame.awayBatLines
    : liveGame.homeBatLines;
  const batIdx = liveGame.isTop ? liveGame.awayBatIdx : liveGame.homeBatIdx;
  const currentBatter = batLines[batIdx % batLines.length];

  const handleInspectLivePlayer = (
    playerId: string,
    preferredTeamId: string,
  ) => {
    if (!onOpenPlayerCard) return;
    const preferredTeam = season.teams[preferredTeamId];
    const directMatch =
      preferredTeam?.roster.find((p) => p.id === playerId) ??
      preferredTeam?.minorRoster?.find((p) => p.id === playerId);
    if (directMatch) {
      onOpenPlayerCard(directMatch, preferredTeamId);
      return;
    }
    for (const tid of season.teamOrder) {
      const team = season.teams[tid];
      if (!team) continue;
      const found =
        team.roster.find((p) => p.id === playerId) ??
        team.minorRoster?.find((p) => p.id === playerId);
      if (found) {
        onOpenPlayerCard(found, tid);
        return;
      }
    }
  };
  const currentBatterJeered =
    !liveGame.isComplete &&
    !liveGame.isAllStar &&
    liveGame.userControlsSide !== 'AWAY' &&
    liveGame.isTop &&
    isBatterHavingMonsterGame(currentBatter);
  const isHomeBatterAtPlate =
    !liveGame.isComplete && !liveGame.isAllStar && !liveGame.isTop;
  const homeBatterSentiment = currentBatter?.fanSentiment ?? 60;
  const currentBatterFanFavoriteHome =
    isHomeBatterAtPlate && homeBatterSentiment >= 80;
  const currentBatterBooedHome =
    isHomeBatterAtPlate && homeBatterSentiment < 30;

  const userCanUseBullpen =
    !liveGame.isComplete &&
    (liveGame.userControlsSide === 'BOTH' ||
      liveGame.userControlsSide === fieldingSide);
  const activeBullpen: BullpenOption[] =
    fieldingSide === 'HOME' ? liveGame.homeBullpen : liveGame.awayBullpen;
  const activePitcherIdsInGame = new Set(
    (fieldingSide === 'HOME'
      ? liveGame.homePitchLines
      : liveGame.awayPitchLines
    ).map((l) => l.playerId),
  );
  const availableRelievers = activeBullpen
    .filter(
      (r) =>
        !r.used &&
        !activePitcherIdsInGame.has(r.playerId) &&
        !(r.injuredDays && r.injuredDays > 0),
    )
    .sort((a, b) => {
      const aCl = a.role === 'CL' ? 0 : 1;
      const bCl = b.role === 'CL' ? 0 : 1;
      if (aCl !== bCl) return aCl - bCl;
      return compareRelieversByFreshnessDesc(
        {
          id: a.playerId,
          overall: a.overall,
          bullpenStamina: liveGame.isAllStar ? 100 : (a.bullpenStamina ?? 100),
          consecutiveDaysPitched: liveGame.isAllStar
            ? 0
            : (a.consecutiveDaysPitched ?? 0),
        },
        {
          id: b.playerId,
          overall: b.overall,
          bullpenStamina: liveGame.isAllStar ? 100 : (b.bullpenStamina ?? 100),
          consecutiveDaysPitched: liveGame.isAllStar
            ? 0
            : (b.consecutiveDaysPitched ?? 0),
        },
      );
    });
  const usedRelievers = activeBullpen.filter(
    (r) => r.used || activePitcherIdsInGame.has(r.playerId),
  );
  const injuredRelievers: BullpenOption[] = (() => {
    const fromLive = activeBullpen.filter(
      (r) =>
        !r.used &&
        !activePitcherIdsInGame.has(r.playerId) &&
        Boolean(r.injuredDays && r.injuredDays > 0),
    );
    if (liveGame.isAllStar) return fromLive;
    const seen = new Set(activeBullpen.map((r) => r.playerId));
    const club = season.teams[fieldingTeamId];
    if (!club) return fromLive;
    const {bullpen} = partitionPitchingStaff(club.roster);
    const extras: BullpenOption[] = [];
    for (const p of bullpen) {
      if (seen.has(p.id) || activePitcherIdsInGame.has(p.id)) continue;
      if (!isPlayerInjured(p)) continue;
      extras.push({
        playerId: p.id,
        name: p.name,
        age: p.age,
        ethnicity: p.ethnicity,
        jerseyNumber: p.jerseyNumber,
        portraitSeed: p.portraitSeed,
        role: p.role,
        throws: p.throws,
        velocity: p.velocity,
        control: typeof p.control === 'number' ? p.control : p.velocity,
        movement: Math.round(getPitcherMovement(p)),
        stamina: p.stamina,
        bullpenStamina: getRelieverStamina(p),
        consecutiveDaysPitched: p.consecutiveDaysPitched ?? 0,
        lastOutingPitches: p.lastOutingPitches ?? 0,
        recentPitches3d: p.recentPitches3d ?? 0,
        overall: p.overall,
        restDays: p.restDays,
        seasonEra: '-.--',
        used: false,
        injuredDays: p.injury?.daysRemaining ?? 1,
        injuryType: p.injury?.type,
      });
    }
    return [...fromLive, ...extras];
  })();
  const userPitcherHookCue =
    userCanUseBullpen && activePitcher
      ? evaluateUserPitcherHookCue({
          isStarter: activePitcher.isStarter,
          isAllStar: liveGame.isAllStar,
          pitchesThrown: activePitcher.pitchesThrown,
          pitchBudget: activePitcher.pitchBudget,
          runsAllowed: activePitcher.r,
          earnedRunsAllowed: activePitcher.er,
          inningRunsAllowed: activePitcher.inningRunsAllowed ?? 0,
          inningBaserunnersAllowed: activePitcher.inningBaserunnersAllowed ?? 0,
          fatigueStatus: activePitcher.fatigueStatus,
        })
      : null;

  const fatigueStyle = activePitcher
    ? fatigueColors(activePitcher.fatigueStatus)
    : fatigueColors('Fresh');
  const inningCols = Math.max(
    9,
    liveGame.awayInnings.length,
    liveGame.homeInnings.length,
  );

  const completedGameObj: ScheduledGame | null = liveGame.isComplete
    ? liveGame.isAllStar
      ? season.allStar?.game ?? null
      : season.games[liveGame.gameId] ?? null
    : null;

  const livePotg = liveGame.isComplete
    ? (liveGame.playerOfTheGame ??
      completedGameObj?.playerOfTheGame ??
      completedGameObj?.boxScore?.playerOfTheGame ??
      selectPlayerOfTheGameFromLiveGame(liveGame))
    : null;

  // Shared Bullpen Modal (accessible from both Field View & Play-by-Play Ledger View)
  const bullpenModal =
    bullpenOpen && userCanUseBullpen ? (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Bullpen Pitching Change"
        data-playground-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-[2px]"
        onClick={() => setBullpenOpen(false)}>
        <div
          className="w-[calc(100vw-1rem)] max-w-lg max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderStrong,
            color: THEME.inkPrimary,
          }}
          onClick={(e) => e.stopPropagation()}>
          <div
            className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <div>
              <h3
                className="text-xl font-extrabold uppercase tracking-tight"
                style={{fontFamily: THEME.fontDisplay}}>
                Call to the Bullpen
              </h3>
              <p className="text-xs" style={{color: THEME.inkSecondary}}>
                Select a fresh reliever to replace {activePitcher?.name} (
                {activePitcher?.pitchesThrown} pitches ·{' '}
                {activePitcher?.fatigueStatus}).
              </p>
              {!liveGame.isAllStar &&
                fieldingSide === 'HOME' &&
                liveGame.userControlsSide === 'HOME' &&
                liveGame.homeRuns < liveGame.awayRuns &&
                (liveGame.homeManagerInfo?.fanSentiment ?? 60) < 30 && (
                  <div
                    data-testid="gameday-manager-boo-warning"
                    className="mt-1.5 px-2 py-1 rounded-lg border text-[10.5px] font-mono font-bold"
                    style={{
                      backgroundColor: THEME.crimsonSoft,
                      borderColor: THEME.crimsonBorder,
                      color: THEME.crimson,
                    }}>
                    Hostile Home Crowd: Manager{' '}
                    {liveGame.homeManagerInfo?.name} (
                    {liveGame.homeManagerInfo?.fanSentiment}% Fan Sentiment)
                    will hear boos on this pitching change!
                  </div>
                )}
            </div>
            <button
              type="button"
              onClick={() => setBullpenOpen(false)}
              aria-label="Close Bullpen"
              className="min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: THEME.inkPrimary,
              }}>
              <X size={18} />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-4">
            {availableRelievers.length === 0 ? (
              <div
                className="p-4 rounded-xl border text-center text-xs"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                  color: THEME.inkSecondary,
                }}>
                All available bullpen arms have already appeared in this game.
              </div>
            ) : (
              <div
                className="divide-y divide-[#223142] rounded-xl border overflow-hidden"
                style={{borderColor: THEME.borderHairline}}>
                {availableRelievers.map((rp) => {
                  const bpStam =
                    typeof rp.bullpenStamina === 'number'
                      ? rp.bullpenStamina
                      : 100;
                  const fresh = getRelieverFreshnessStatus(bpStam);
                  const workloadNote = formatRelieverWorkloadNote(rp);
                  const isGassed = fresh.tier === 'GASSED';
                  const isTired = fresh.tier === 'TIRED';
                  const rowBg = isGassed
                    ? 'rgba(248, 113, 113, 0.11)'
                    : isTired
                      ? 'rgba(245, 158, 11, 0.09)'
                      : THEME.surfaceRecessed;
                  return (
                    <div
                      key={rp.playerId}
                      data-testid={`bullpen-option-${rp.playerId}`}
                      className="p-3 hover:bg-[#182636] flex items-center justify-between gap-2.5 transition-colors"
                      style={{
                        backgroundColor: rowBg,
                        borderColor: THEME.borderHairline,
                        boxShadow: isGassed
                          ? `inset 3px 0 0 ${THEME.crimson}`
                          : isTired
                            ? `inset 3px 0 0 ${THEME.gold}`
                            : undefined,
                      }}>
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <PlayerPortrait
                          id={rp.playerId}
                          name={rp.name}
                          ethnicity={rp.ethnicity}
                          age={rp.age}
                          position={rp.role === 'CL' ? 'CL' : 'RP'}
                          jerseyNumber={rp.jerseyNumber}
                          portraitSeed={rp.portraitSeed}
                          primaryColor={
                            fieldingSide === 'HOME'
                              ? liveGame.homeTeam.primaryColor
                              : liveGame.awayTeam.primaryColor
                          }
                          secondaryColor={
                            fieldingSide === 'HOME'
                              ? liveGame.homeTeam.secondaryColor
                              : liveGame.awayTeam.secondaryColor
                          }
                          teamMonogram={(fieldingSide === 'HOME'
                            ? liveGame.homeTeam.code
                            : liveGame.awayTeam.code
                          ).slice(0, 2)}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                              style={{
                                backgroundColor:
                                  rp.role === 'CL'
                                    ? THEME.crimsonSoft
                                    : THEME.cardBg,
                                color:
                                  rp.role === 'CL'
                                    ? THEME.crimson
                                    : THEME.inkSecondary,
                              }}>
                              {rp.role}
                            </span>
                            <span className="text-sm font-bold truncate">
                              {rp.name}
                            </span>
                            {rp.teamCode && (
                              <span
                                className="text-[10px] font-mono"
                                style={{color: THEME.inkMuted}}>
                                ({rp.teamCode})
                              </span>
                            )}
                            <span
                              data-testid={`bullpen-freshness-badge-${rp.playerId}`}
                              className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-extrabold tabular-nums leading-none"
                              style={{
                                backgroundColor: fresh.bg,
                                borderColor: fresh.border,
                                color: fresh.color,
                              }}>
                              {bpStam}% · {fresh.label}
                            </span>
                          </div>

                          {/* Compact Stamina Bar + Workload Note */}
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                            <div
                              className="w-16 h-1.5 rounded-full overflow-hidden shrink-0"
                              style={{backgroundColor: THEME.cardBg}}>
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${Math.max(4, bpStam)}%`,
                                  backgroundColor: fresh.barColor,
                                }}
                              />
                            </div>
                            <span
                              className="text-[10.5px] font-mono tabular-nums break-words whitespace-normal leading-snug"
                              style={{
                                color:
                                  isGassed
                                    ? THEME.crimson
                                    : isTired
                                      ? THEME.gold
                                      : THEME.inkSecondary,
                              }}>
                              {workloadNote}
                            </span>
                          </div>

                          <div
                            className="text-[11px] font-mono tabular-nums"
                            style={{color: THEME.inkSecondary}}>
                            {rp.throws}HP · {velocityToMph(rp.velocity)} MPH · OVR{' '}
                            {rp.overall} · {rp.seasonEra} ERA
                          </div>
                          <div
                            data-testid={`bullpen-ratings-${rp.playerId}`}
                            className="text-[10px] font-mono tabular-nums flex flex-wrap items-center gap-x-2"
                            style={{color: THEME.inkMuted}}>
                            <span>
                              VEL{' '}
                              <strong
                                style={{
                                  color:
                                    rp.velocity >= 80
                                      ? THEME.emerald
                                      : THEME.inkPrimary,
                                }}>
                                {Math.round(rp.velocity)}
                              </strong>
                            </span>
                            <span>
                              CTL{' '}
                              <strong
                                style={{
                                  color:
                                    rp.control >= 80
                                      ? THEME.emerald
                                      : THEME.inkPrimary,
                                }}>
                                {Math.round(rp.control)}
                              </strong>
                            </span>
                            <span>
                              MOV{' '}
                              <strong
                                style={{
                                  color:
                                    Math.round(getPitcherMovement(rp)) >= 80
                                      ? THEME.emerald
                                      : THEME.inkPrimary,
                                }}>
                                {Math.round(getPitcherMovement(rp))}
                              </strong>
                            </span>
                          </div>

                          {(isGassed || isTired) && (
                            <div
                              className="text-[10px] font-mono font-bold leading-snug"
                              style={{
                                color: isGassed ? THEME.crimson : THEME.gold,
                              }}>
                              {isGassed
                                ? '⚠ Steep velocity/control drop & high injury risk'
                                : '⚠ Fatigued: reduced command & elevated injury risk'}
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`bullpen-bring-in-${rp.playerId}`}
                        onClick={() => {
                          onPitchingChange(fieldingSide, rp.playerId);
                          setBullpenOpen(false);
                        }}
                        className="px-3 py-2 min-h-[40px] rounded-xl font-bold text-xs shrink-0 transition-opacity hover:opacity-95"
                        style={
                          isGassed
                            ? {
                                backgroundColor: THEME.crimsonSoft,
                                border: `1px solid ${THEME.crimsonBorder}`,
                                color: THEME.crimson,
                              }
                            : isTired
                              ? {
                                  backgroundColor: THEME.goldSoft,
                                  border: `1px solid ${THEME.goldBorder}`,
                                  color: THEME.gold,
                                }
                              : {backgroundColor: '#EDF4FC', color: '#0A1118'}
                        }>
                        Bring In
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {(usedRelievers.length > 0 || injuredRelievers.length > 0) && (
              <div className="mt-3 space-y-1.5">
                <div
                  className="text-[10px] font-mono font-bold uppercase tracking-wider px-1"
                  style={{color: THEME.inkMuted}}>
                  Unavailable ({usedRelievers.length + injuredRelievers.length})
                </div>
                <div
                  className="divide-y divide-[#223142] rounded-xl border overflow-hidden opacity-75"
                  style={{borderColor: THEME.borderHairline}}>
                  {usedRelievers.map((rp) => (
                    <div
                      key={`used-${rp.playerId}`}
                      data-testid={`bullpen-used-${rp.playerId}`}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                      style={{backgroundColor: '#0E1721'}}>
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold shrink-0"
                          style={{
                            backgroundColor: THEME.cardBg,
                            color: THEME.inkMuted,
                          }}>
                          {rp.role}
                        </span>
                        <span
                          className="text-xs font-semibold truncate"
                          style={{color: THEME.inkSecondary}}>
                          {rp.name}
                        </span>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase shrink-0"
                        style={{
                          backgroundColor: THEME.surfaceRecessed,
                          borderColor: THEME.borderHairline,
                          color: THEME.inkMuted,
                        }}>
                        Pitched
                      </span>
                    </div>
                  ))}
                  {injuredRelievers.map((rp) => (
                    <div
                      key={`il-${rp.playerId}`}
                      data-testid={`bullpen-il-${rp.playerId}`}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                      style={{backgroundColor: 'rgba(248, 113, 113, 0.08)'}}>
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold shrink-0"
                          style={{
                            backgroundColor: THEME.crimsonSoft,
                            color: THEME.crimson,
                          }}>
                          {rp.role}
                        </span>
                        <span
                          className="text-xs font-semibold truncate"
                          style={{color: THEME.inkSecondary}}>
                          {rp.name}
                        </span>
                        {rp.injuryType && (
                          <span
                            className="text-[10px] font-mono truncate hidden sm:inline"
                            style={{color: THEME.inkMuted}}>
                            · {rp.injuryType}
                          </span>
                        )}
                      </div>
                      <span
                        className="px-2 py-0.5 rounded border text-[10px] font-mono font-extrabold uppercase shrink-0"
                        style={{
                          backgroundColor: THEME.crimsonSoft,
                          borderColor: THEME.crimsonBorder,
                          color: THEME.crimson,
                        }}>
                        IL ({rp.injuredDays}d)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    ) : null;

  const audioPopoverModal = audioModalOpen ? (
    <AudioPlayerModal
      controller={audioController}
      accentColor={userPalette.accentColor}
      badgeBg={userPalette.badgeBg}
      onClose={() => {
        gameAudio.playCrispClick();
        setAudioModalOpen(false);
      }}
    />
  ) : null;

  // Razor-Compact Single Top Action Row (Overview, Bullpen, Music Playlist Mini-Button, Quick SFX Mute)
  const renderTopActionBar = (sfxTestId: string) => (
    <div
      data-testid="gameday-top-action-row"
      className="shrink-0 w-full flex items-center justify-between gap-1 py-0.5 min-w-0">
      <button
        type="button"
        data-testid="gameday-live-back-to-overview"
        onClick={onReturnToCalendar}
        title="Return to Season Overview"
        className="px-2 py-1 min-h-[28px] sm:min-h-[30px] rounded-lg border text-[11px] font-semibold flex items-center gap-1 hover:bg-[#1C2C3D] active:scale-[0.98] transition-colors whitespace-nowrap shrink-0"
        style={{
          backgroundColor: THEME.surfaceRecessed,
          borderColor: THEME.borderHairline,
          color: THEME.inkSecondary,
        }}>
        <ArrowLeft size={11} />
        <span>Back</span>
      </button>

      <div className="flex items-center justify-end gap-1 min-w-0">
        {userCanUseBullpen && (
          <button
            type="button"
            data-testid="gameday-bullpen-button"
            onClick={() => setBullpenOpen(true)}
            title={
              userPitcherHookCue
                ? userPitcherHookCue.detail
                : activePitcher?.fatigueStatus === 'Exhausted'
                  ? 'Pitcher exhausted — call to the bullpen!'
                  : activePitcher?.fatigueStatus === 'Tiring'
                    ? 'Pitcher tiring — bullpen ready'
                    : 'Open Bullpen for pitching change'
            }
            className={`px-2 py-1 min-h-[28px] sm:min-h-[30px] rounded-lg border font-bold text-[11px] flex items-center gap-1 hover:bg-[#1C2C3D] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 ${
              userPitcherHookCue?.urgent && availableRelievers.length > 0
                ? 'animate-pulse'
                : ''
            }`}
            style={{
              backgroundColor:
                userPitcherHookCue?.urgent ||
                activePitcher?.fatigueStatus === 'Exhausted'
                  ? THEME.crimsonSoft
                  : activePitcher?.fatigueStatus === 'Tiring'
                    ? THEME.goldSoft
                    : THEME.surfaceRecessed,
              borderColor:
                userPitcherHookCue?.urgent ||
                activePitcher?.fatigueStatus === 'Exhausted'
                  ? THEME.crimsonBorder
                  : activePitcher?.fatigueStatus === 'Tiring'
                    ? THEME.goldBorder
                    : THEME.borderStrong,
              color:
                userPitcherHookCue?.urgent ||
                activePitcher?.fatigueStatus === 'Exhausted'
                  ? THEME.crimson
                  : activePitcher?.fatigueStatus === 'Tiring'
                    ? THEME.gold
                    : THEME.inkPrimary,
            }}>
            <Shield size={11} />
            <span>
              Bullpen ({availableRelievers.length})
              {userPitcherHookCue?.urgent && availableRelievers.length > 0
                ? ` · ${userPitcherHookCue.label}`
                : ''}
            </span>
          </button>
        )}

        {/* Compact Game Day Audio / Music Playlist Mini-Button (Zero Added Height) */}
        <button
          type="button"
          data-testid="gameday-audio-player-button"
          onClick={() => {
            gameAudio.playCrispClick();
            setAudioModalOpen(true);
          }}
          aria-label={`Open Audio & Music Playlist (${audioController.currentTrack.title})`}
          title={`Audio & Playlist · ${audioController.currentTrack.title}`}
          className="px-2 py-1 min-h-[28px] sm:min-h-[30px] max-w-[130px] sm:max-w-[180px] rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 transition-colors hover:bg-[#1C2C3D] active:scale-[0.98] min-w-0 shrink"
          style={{
            backgroundColor: audioController.isPlaying
              ? `${userPalette.accentColor}20`
              : THEME.surfaceRecessed,
            borderColor: audioController.isPlaying
              ? `${userPalette.accentColor}80`
              : THEME.borderHairline,
            color: audioController.isPlaying
              ? userPalette.accentColor
              : THEME.inkSecondary,
          }}>
          <MusicEqualizerIcon
            playing={audioController.isPlaying}
            size={11}
          />
          <span className="truncate hidden min-[420px]:inline">
            {audioController.currentTrack.title}
          </span>
          <span className="min-[420px]:hidden text-[10px]">Audio</span>
        </button>

        {/* Quick 1-Tap SFX Mute Pill */}
        <button
          type="button"
          data-testid={sfxTestId}
          onClick={audioController.onToggleSfxMute}
          aria-pressed={!sfxMuted}
          aria-label={sfxMuted ? 'Unmute Baseball SFX' : 'Mute Baseball SFX'}
          title={
            sfxMuted
              ? 'Unmute Baseball Sound Effects & Ballpark Ambience'
              : 'Mute Baseball Sound Effects & Ballpark Ambience'
          }
          className="px-1.5 sm:px-2 py-1 min-h-[28px] sm:min-h-[30px] rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
          style={{
            backgroundColor: !sfxMuted
              ? THEME.emeraldSoft
              : THEME.surfaceRecessed,
            borderColor: !sfxMuted
              ? THEME.emeraldBorder
              : THEME.borderHairline,
            color: !sfxMuted ? THEME.emerald : THEME.inkSecondary,
          }}>
          {sfxMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
          <span className="hidden sm:inline">
            {sfxMuted ? 'Muted' : 'SFX'}
          </span>
        </button>
      </div>
    </div>
  );

  // --- DEDICATED PLAY-BY-PLAY LEDGER VIEW (VIEWPORT-FITTED, ZERO PAGE SCROLL) ---
  if (showPlayByPlayView) {
    return (
      <div
        data-testid="gameday-play-by-play-view"
        className="flex flex-col flex-1 min-h-0 h-full max-h-full w-full max-w-3xl mx-auto overflow-hidden gap-1 sm:gap-1.5">
        {/* 1. Top Compact Action Row (Overview, Bullpen, SFX Toggle) */}
        {renderTopActionBar('play-by-play-sfx-toggle')}

        {/* 2. Viewport-Fitted Ledger Card (Header + Controls anchored; Only Plays List Scrolls) */}
        <section
          className="relative flex-1 min-h-0 rounded-xl border overflow-hidden shadow-xl flex flex-col"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
          }}>
          {/* Top Ledger Header with Compact ← Field View Pill + Live Score/Inning/Outs Summary */}
          <div
            className="shrink-0 px-2.5 sm:px-3.5 py-1.5 sm:py-2 border-b flex flex-wrap items-center justify-between gap-1.5"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <button
                type="button"
                data-testid={
                  liveGame.isComplete
                    ? 'play-by-play-back-to-game-top'
                    : 'gameday-field-view-button'
                }
                onClick={handleBackToGame}
                className="px-2.5 py-1 min-h-[30px] sm:min-h-[34px] rounded-full border font-bold text-[11px] sm:text-xs flex items-center gap-1 hover:bg-[#1C2C3D] active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.emeraldBorder,
                  color: THEME.emerald,
                }}>
                <ArrowLeft size={12} className="shrink-0" />
                <span>Field View</span>
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2
                    className="text-base sm:text-lg font-extrabold uppercase tracking-tight leading-none truncate"
                    style={{fontFamily: THEME.fontDisplay}}>
                    Play-by-Play Ledger
                  </h2>
                  {autoPlay && !liveGame.isComplete && (
                    <span
                      data-testid="play-by-play-auto-indicator"
                      className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-extrabold uppercase tracking-wider shrink-0"
                      style={{
                        backgroundColor: THEME.emeraldSoft,
                        color: THEME.emerald,
                      }}>
                      AUTO {activeSpeedLabel}
                    </span>
                  )}
                </div>
                <p
                  className="text-[10px] font-mono tabular-nums truncate mt-0.5"
                  style={{color: THEME.inkSecondary}}>
                  {liveGame.playLog.length}{' '}
                  {liveGame.playLog.length === 1 ? 'event' : 'events'} ·{' '}
                  {liveGame.ballpark}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div
                data-testid="play-by-play-score-summary"
                className="px-2 py-1 rounded-full border flex items-center gap-1.5 font-mono text-[11px] font-bold tabular-nums whitespace-nowrap"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderHairline,
                }}>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{backgroundColor: liveGame.awayTeam.primaryColor}}
                  />
                  <span>{liveGame.awayTeam.code}</span>
                  <span
                    style={{
                      color:
                        liveGame.awayRuns > liveGame.homeRuns
                          ? THEME.emerald
                          : THEME.inkPrimary,
                    }}>
                    {liveGame.awayRuns}
                  </span>
                </span>
                <span style={{color: THEME.inkMuted}}>–</span>
                <span className="inline-flex items-center gap-1">
                  <span
                    style={{
                      color:
                        liveGame.homeRuns > liveGame.awayRuns
                          ? THEME.emerald
                          : THEME.inkPrimary,
                    }}>
                    {liveGame.homeRuns}
                  </span>
                  <span>{liveGame.homeTeam.code}</span>
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{backgroundColor: liveGame.homeTeam.primaryColor}}
                  />
                </span>
                <span
                  className="pl-1.5 border-l text-[10px]"
                  style={{
                    borderColor: THEME.borderStrong,
                    color: liveGame.isComplete
                      ? THEME.emerald
                      : THEME.inkSecondary,
                  }}>
                  {liveGame.isComplete
                    ? liveGame.awayInnings.length > 9
                      ? `FINAL/${liveGame.awayInnings.length}`
                      : 'FINAL'
                    : `${liveGame.isTop ? '▲' : '▼'} ${ordinal(liveGame.inning)} · ${liveGame.outs} ${liveGame.outs === 1 ? 'OUT' : 'OUTS'}`}
                </span>
              </div>

              {userScrolledUp && (
                <button
                  type="button"
                  onClick={() => {
                    setUserScrolledUp(false);
                    if (logContainerRef.current) {
                      logContainerRef.current.scrollTop =
                        logContainerRef.current.scrollHeight;
                    }
                  }}
                  className="px-2 py-1 min-h-[28px] rounded-full text-[10.5px] font-bold whitespace-nowrap"
                  style={{backgroundColor: THEME.emerald, color: '#0A1118'}}>
                  Latest ↓
                </button>
              )}
            </div>
          </div>

          {/* Shared Live Simulation Controls Bar (Direct Live Play right from Play-by-Play Ledger) */}
          <div
            className="shrink-0 px-1.5 sm:px-3 py-1 sm:py-1.5 border-b"
            style={{
              backgroundColor: THEME.cardBg,
              borderColor: THEME.borderHairline,
            }}>
            <SimulationControlsBar
              liveGame={liveGame}
              completedGameObj={completedGameObj}
              autoPlay={autoPlay}
              autoSpeed={autoSpeed}
              accentColor={userPalette.accentColor}
              badgeBg={userPalette.badgeBg}
              bigMomentOpen={Boolean(activeBigMoment)}
              isMobile={isMobile}
              viewMode="PLAY_BY_PLAY"
              onStepPlay={handleLedgerStepPlay}
              onStepHalfInning={handleLedgerStepHalfInning}
              onToggleAutoPlay={onToggleAutoPlay}
              onSelectSpeed={onSelectSpeed}
              onFinishGame={handleLedgerFinishGame}
              onToggleView={handleBackToGame}
              onOpenBoxScore={onOpenBoxScore}
              onReturnToCalendar={onReturnToCalendar}
            />
          </div>

          {/* Compact Post-Game Player of the Game Banner (Play-by-Play Ledger Final View) */}
          {liveGame.isComplete && livePotg && (
            <div
              data-testid="gameday-pbp-potg-banner"
              className="shrink-0 px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1"
              style={{
                background:
                  'linear-gradient(135deg, rgba(245, 158, 11, 0.14) 0%, #121C27 55%, rgba(16, 185, 129, 0.12) 100%)',
                borderColor: 'rgba(245, 158, 11, 0.36)',
                boxShadow: 'inset 3px 0 0 #F59E0B',
              }}>
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span
                  className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase tracking-wider leading-none shrink-0"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(245, 158, 11, 0.22), rgba(16, 185, 129, 0.18))',
                    borderColor: 'rgba(245, 158, 11, 0.5)',
                    color: '#FBBF24',
                  }}>
                  ★ POTG
                </span>
                {livePotg.clutchTag && (
                  <span
                    className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase leading-none shrink-0"
                    style={{
                      backgroundColor: THEME.emeraldSoft,
                      borderColor: THEME.emeraldBorder,
                      color: THEME.emerald,
                    }}>
                    {livePotg.clutchTag}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleInspectLivePlayer(livePotg.playerId, livePotg.teamId)
                  }
                  className="text-xs sm:text-sm font-extrabold hover:underline truncate text-left"
                  style={{color: THEME.inkPrimary}}>
                  {livePotg.playerName}
                </button>
                <span
                  className="text-[10.5px] font-mono shrink-0"
                  style={{color: THEME.inkSecondary}}>
                  ({livePotg.position} · {livePotg.teamCode})
                </span>
              </div>
              <span
                className="font-mono text-[11px] sm:text-xs font-bold tabular-nums shrink-0"
                style={{color: '#F3F7FB'}}>
                {livePotg.statLine}
              </span>
            </div>
          )}

          {/* Internally Scrollable Chronological Play-by-Play Entries (flex-1 min-h-0) */}
          <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
          <div
            ref={logContainerRef}
            onScroll={handleLogScroll}
            className="flex-1 min-h-0 overflow-y-auto touch-auto divide-y divide-[#223142]"
            style={{borderColor: THEME.borderHairline}}>
            {groupedPlays.length === 0 ? (
              <div
                data-testid="play-by-play-empty-state"
                className="p-6 text-center text-xs sm:text-sm space-y-2"
                style={{color: THEME.inkSecondary}}>
                <p className="font-semibold" style={{color: THEME.inkPrimary}}>
                  Lineups exchanged at home plate.
                </p>
                <p>
                  Tap <strong>Next Play</strong> to throw the first pitch.
                </p>
              </div>
            ) : (
              groupedPlays.map((grp) => (
                <div key={grp.key}>
                  <div
                    className="sticky top-0 z-10 px-3 py-1 text-[10px] font-mono font-bold uppercase tracking-wider border-b"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkSecondary,
                    }}>
                    {grp.label}
                  </div>
                  <div
                    className="divide-y divide-[#223142]"
                    style={{borderColor: THEME.borderHairline}}>
                    {grp.entries.map((entry) => {
                      const badge = resultBadgeColors(entry.resultCode);
                      const isFirstPitchPa =
                        (entry.isFirstPitchPlay ?? entry.pitchesInPa === 1) &&
                        entry.pitchesInPa === 1 &&
                        entry.resultCode !== 'SB' &&
                        entry.resultCode !== 'CS' &&
                        entry.resultCode !== 'SUB';
                      return (
                        <div
                          key={entry.id}
                          className="px-3 py-2 text-xs sm:text-[13px] space-y-1"
                          style={{
                            backgroundColor: entry.isWalkOff
                              ? '#241E0F'
                              : entry.isScoringPlay
                                ? '#0F2520'
                                : THEME.cardBg,
                            borderColor: THEME.borderHairline,
                            boxShadow: entry.isScoringPlay
                              ? `inset 3px 0 0 ${entry.isWalkOff ? THEME.gold : THEME.emerald}`
                              : undefined,
                          }}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                              <div className="flex flex-col items-center gap-0.5 shrink-0 mt-0.5">
                                <span
                                  className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold leading-none"
                                  style={{
                                    backgroundColor: badge.bg,
                                    color: badge.text,
                                  }}>
                                  {entry.resultCode}
                                </span>
                                {isFirstPitchPa && (
                                  <span
                                    data-testid="pbp-first-pitch-badge"
                                    title="Resolved on the first pitch (0-0 count)"
                                    className="px-1 py-[1px] rounded border font-mono text-[8.5px] font-extrabold leading-none"
                                    style={{
                                      backgroundColor: THEME.goldSoft,
                                      borderColor: THEME.goldBorder,
                                      color: THEME.gold,
                                    }}>
                                    1P
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <p
                                  className={`leading-snug ${entry.isScoringPlay ? 'font-semibold' : ''}`}
                                  style={{color: THEME.inkPrimary}}>
                                  {entry.description}
                                </p>
                                {ENABLE_CAREER_MILESTONE_STORIES &&
                                  entry.milestoneEvent && (
                                    <span
                                      data-testid="pbp-milestone-badge"
                                      className="inline-block px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold mr-1"
                                      style={{
                                        backgroundColor: THEME.goldSoft,
                                        borderColor: THEME.goldBorder,
                                        color: THEME.gold,
                                      }}>
                                      🏆 {entry.milestoneEvent.label}
                                    </span>
                                  )}
                                {entry.crowdReactionTag && (
                                  <span
                                    data-testid={`crowd-reaction-${entry.crowdReaction ?? 'tag'}`}
                                    className="inline-block px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold"
                                    style={{
                                      backgroundColor:
                                        entry.crowdReaction ===
                                          'cheer_fan_favorite' ||
                                        entry.crowdReaction === 'cheer_homer'
                                          ? THEME.emeraldSoft
                                          : entry.crowdReaction === 'boo_heavy'
                                            ? 'rgba(248, 113, 113, 0.22)'
                                            : THEME.crimsonSoft,
                                      borderColor:
                                        entry.crowdReaction ===
                                          'cheer_fan_favorite' ||
                                        entry.crowdReaction === 'cheer_homer'
                                          ? 'rgba(253, 164, 175, 0.55)'
                                          : THEME.crimsonBorder,
                                      color:
                                        entry.crowdReaction ===
                                          'cheer_fan_favorite' ||
                                        entry.crowdReaction === 'cheer_homer'
                                          ? THEME.emerald
                                          : THEME.crimson,
                                    }}>
                                    {entry.crowdReactionTag}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div
                            className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono tabular-nums pl-9"
                            style={{color: THEME.inkMuted}}>
                            <span>
                              {entry.pitchesInPa > 0
                                ? `${isFirstPitchPa ? '0-0 · ' : ''}+${entry.pitchesInPa}p → ${entry.pitcherTotalPitches}P (${entry.pitcherName})`
                                : entry.pitcherName}
                              {' · '}
                              {entry.outsAfter}{' '}
                              {entry.outsAfter === 1 ? 'out' : 'outs'}
                            </span>
                            {entry.isScoringPlay && (
                              <span
                                className="font-bold px-1.5 py-0.5 rounded"
                                style={{
                                  backgroundColor: THEME.emeraldSoft,
                                  color: THEME.emerald,
                                }}>
                                {liveGame.awayTeam.code} {entry.awayScoreAfter}
                                {' – '}
                                {liveGame.homeTeam.code} {entry.homeScoreAfter}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {activeBigMoment && onDismissBigMoment && (
            <BigMomentPopupOverlay
              moment={activeBigMoment}
              onDismiss={onDismissBigMoment}
            />
          )}
          </div>

          {/* Compact Bottom Bar with Matching Back to Field View Pill */}
          <div
            className="shrink-0 px-2.5 sm:px-3.5 py-1.5 border-t flex items-center justify-between gap-2"
            style={{
              backgroundColor: THEME.headerBg,
              borderColor: THEME.borderHairline,
            }}>
            <span
              className="text-[10.5px] font-mono tabular-nums truncate"
              style={{color: THEME.inkSecondary}}>
              {liveGame.isComplete
                ? `Final · ${liveGame.awayTeam.code} ${liveGame.awayRuns}, ${liveGame.homeTeam.code} ${liveGame.homeRuns}`
                : `${liveGame.isTop ? 'Top' : 'Bot'} ${ordinal(liveGame.inning)} · ${liveGame.outs} ${liveGame.outs === 1 ? 'Out' : 'Outs'} · ${liveGame.playLog.length} ${liveGame.playLog.length === 1 ? 'Play' : 'Plays'}`}
            </span>
            <button
              type="button"
              data-testid="play-by-play-back-to-game-bottom"
              onClick={handleBackToGame}
              className="px-3 py-1 min-h-[32px] rounded-full border font-bold text-[11px] sm:text-xs flex items-center gap-1 hover:bg-[#1C2C3D] active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              <ArrowLeft size={12} />
              <span>Field View</span>
            </button>
          </div>
        </section>

        {bullpenModal}
        {audioPopoverModal}
      </div>
    );
  }

  const [stripR1, stripR2, stripR3] =
    liveGame.isComplete || liveGame.outs >= 3
      ? [null, null, null]
      : liveGame.bases;
  const batterArchetype = currentBatter
    ? getBatterArchetype(currentBatter)
    : null;
  const liveBatterAvg = computeLiveBatterAvg(
    currentBatter,
    liveGame,
    season,
    battingTeamId,
  );
  const livePitcherEra = computeLivePitcherEra(
    activePitcher,
    liveGame,
    season,
    fieldingTeamId,
  );

  return (
    <div
      data-testid="gameday-field-cockpit"
      className="flex flex-col flex-1 min-h-0 h-full max-h-full w-full max-w-3xl mx-auto gap-1 sm:gap-1.5">
      {/* 1A. RAZOR-COMPACT TOP ACTION PILLS (FLUSH AT TOP OF VIEWPORT) */}
      {renderTopActionBar('gameday-sfx-toggle')}

      {/* 1B. COMPACT LIVE SCOREBOARD & HORIZONTALLY SCROLLABLE LINESCORE CARD */}
      <div
        className="shrink-0 rounded-xl border px-2 py-1 sm:px-2.5 sm:py-1.5 shadow-md"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: liveGame.isAllStar
            ? THEME.goldBorder
            : THEME.borderHairline,
        }}>
        <div
          className="flex items-center justify-between gap-1.5 pb-1 border-b min-w-0"
          style={{borderColor: THEME.borderHairline}}>
          {/* Away vs Home Compact Headline Score */}
          <div className="flex items-center gap-1 sm:gap-2 min-w-0 shrink-0">
            <div className="flex items-center gap-1 shrink-0">
              <span
                className="w-2 h-4 rounded-sm shrink-0"
                style={{backgroundColor: liveGame.awayTeam.primaryColor}}
              />
              <span className="text-[11px] sm:text-xs font-bold leading-none">
                {liveGame.awayTeam.code}
              </span>
              <span
                className="text-[9.5px] font-mono leading-none hidden min-[500px]:inline"
                style={{color: THEME.inkMuted}}>
                {!liveGame.isAllStar
                  ? `${liveGame.awayTeam.wins}-${liveGame.awayTeam.losses}`
                  : 'WEST'}
              </span>
              <span
                className="text-base sm:text-lg font-mono font-extrabold tabular-nums leading-none ml-0.5"
                style={{
                  color:
                    liveGame.awayRuns > liveGame.homeRuns
                      ? THEME.emerald
                      : THEME.inkPrimary,
                }}>
                {liveGame.awayRuns}
              </span>
            </div>

            <span
              className="text-[10px] font-mono font-bold shrink-0"
              style={{color: THEME.inkMuted}}>
              @
            </span>

            <div className="flex items-center gap-1 shrink-0">
              <span
                className="text-base sm:text-lg font-mono font-extrabold tabular-nums leading-none mr-0.5"
                style={{
                  color:
                    liveGame.homeRuns > liveGame.awayRuns
                      ? THEME.emerald
                      : THEME.inkPrimary,
                }}>
                {liveGame.homeRuns}
              </span>
              <span
                className="text-[9.5px] font-mono leading-none hidden min-[500px]:inline"
                style={{color: THEME.inkMuted}}>
                {!liveGame.isAllStar
                  ? `${liveGame.homeTeam.wins}-${liveGame.homeTeam.losses}`
                  : 'EAST'}
              </span>
              <span className="text-[11px] sm:text-xs font-bold leading-none">
                {liveGame.homeTeam.code}
              </span>
              <span
                className="w-2 h-4 rounded-sm shrink-0"
                style={{backgroundColor: liveGame.homeTeam.primaryColor}}
              />
            </div>
          </div>

          {/* Series / ASG Tag + Play-by-Play Toggle + Live Inning Pill */}
          <div className="flex items-center justify-end gap-1 min-w-0 flex-1">
            {liveGame.isAllStar && (
              <span
                className="px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold uppercase border flex items-center gap-0.5 leading-none whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: THEME.goldSoft,
                  borderColor: THEME.goldBorder,
                  color: THEME.gold,
                }}>
                <Star size={9} />
                ASG
              </span>
            )}
            {liveGame.seriesLabel && !liveGame.isAllStar && (
              <span
                title={`${liveGame.seriesLabel} · G${liveGame.gameNumberInSeries}`}
                className="min-w-0 truncate px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold uppercase border leading-none"
                style={{
                  backgroundColor: THEME.goldSoft,
                  borderColor: THEME.goldBorder,
                  color: THEME.gold,
                }}>
                {liveGame.seriesLabel} · G{liveGame.gameNumberInSeries}
              </span>
            )}
            {!liveGame.isComplete && (
              <button
                type="button"
                data-testid="gameday-play-by-play-button"
                onClick={handleOpenPlayByPlay}
                className="px-1.5 sm:px-2 py-0.5 rounded-md border text-[10px] sm:text-[11px] font-semibold leading-none inline-flex items-center justify-center gap-1 hover:bg-[#1C2C3D] active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: THEME.surfaceRecessed,
                  borderColor: THEME.borderStrong,
                  color: THEME.inkPrimary,
                }}>
                <span>Play-by-Play</span>
                {liveGame.playLog.length > 0 && (
                  <span
                    className="hidden min-[401px]:inline-flex items-center justify-center px-1 py-0 rounded-full text-[9px] font-mono font-bold leading-none tabular-nums"
                    style={{
                      backgroundColor: THEME.cardBg,
                      color: THEME.emerald,
                    }}>
                    {liveGame.playLog.length}
                  </span>
                )}
              </button>
            )}
            <span
              className="px-1.5 py-0.5 rounded-md border font-mono text-[10px] sm:text-[11px] font-bold tabular-nums leading-none whitespace-nowrap shrink-0"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderHairline,
                color: liveGame.isComplete
                  ? THEME.emerald
                  : THEME.inkPrimary,
              }}>
              {liveGame.isComplete
                ? liveGame.awayInnings.length > 9
                  ? `FINAL/${liveGame.awayInnings.length}`
                  : 'FINAL'
                : `${liveGame.isTop ? '▲' : '▼'} ${ordinal(liveGame.inning)}`}
            </span>
          </div>
        </div>

        {/* Tight Horizontally Scrollable Linescore Table */}
        <div className="w-full max-w-full overflow-x-auto overscroll-x-contain touch-auto pt-0.5">
          <table
            className="w-full text-[10px] sm:text-xs leading-tight tabular-nums whitespace-nowrap"
            style={{fontFamily: THEME.fontMono}}>
            <thead>
              <tr style={{color: THEME.inkMuted}}>
                <th
                  className="sticky left-0 z-10 py-0.5 pr-1.5 text-left font-semibold"
                  style={{backgroundColor: THEME.cardBg}}>
                  CLUB
                </th>
                {Array.from({length: inningCols}, (_, idx) => (
                  <th
                    key={idx}
                    className="py-0.5 px-1 sm:px-1.5 text-center font-medium w-5 sm:w-6"
                    style={{
                      color:
                        !liveGame.isComplete && liveGame.inning === idx + 1
                          ? THEME.emerald
                          : undefined,
                      fontWeight:
                        !liveGame.isComplete && liveGame.inning === idx + 1
                          ? 700
                          : undefined,
                    }}>
                    {idx + 1}
                  </th>
                ))}
                <th
                  className="py-0.5 px-1.5 sm:px-2 text-center font-bold border-l"
                  style={{
                    borderColor: THEME.borderHairline,
                    color: THEME.inkPrimary,
                  }}>
                  R
                </th>
                <th className="py-0.5 px-1 sm:px-1.5 text-center font-semibold">
                  H
                </th>
                <th className="py-0.5 px-1 sm:px-1.5 text-center font-semibold">
                  E
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                className="border-t"
                style={{borderColor: THEME.borderHairline}}>
                <td
                  className="sticky left-0 z-10 py-0.5 pr-1.5 font-bold whitespace-nowrap"
                  style={{backgroundColor: THEME.cardBg}}>
                  {liveGame.awayTeam.code}
                </td>
                {Array.from({length: inningCols}, (_, idx) => {
                  const v = liveGame.awayInnings[idx];
                  return (
                    <td key={idx} className="py-0.5 px-1 sm:px-1.5 text-center">
                      {v === undefined ? '' : v}
                    </td>
                  );
                })}
                <td
                  className="py-0.5 px-1.5 sm:px-2 text-center font-bold border-l"
                  style={{borderColor: THEME.borderHairline}}>
                  {liveGame.awayRuns}
                </td>
                <td className="py-0.5 px-1 sm:px-1.5 text-center">
                  {liveGame.awayHits}
                </td>
                <td className="py-0.5 px-1 sm:px-1.5 text-center">
                  {liveGame.awayErrors}
                </td>
              </tr>
              <tr
                className="border-t"
                style={{borderColor: THEME.borderHairline}}>
                <td
                  className="sticky left-0 z-10 py-0.5 pr-1.5 font-bold whitespace-nowrap"
                  style={{backgroundColor: THEME.cardBg}}>
                  {liveGame.homeTeam.code}
                </td>
                {Array.from({length: inningCols}, (_, idx) => {
                  const v = liveGame.homeInnings[idx];
                  return (
                    <td key={idx} className="py-0.5 px-1 sm:px-1.5 text-center">
                      {v === undefined ? '' : v < 0 ? 'X' : v}
                    </td>
                  );
                })}
                <td
                  className="py-0.5 px-1.5 sm:px-2 text-center font-bold border-l"
                  style={{borderColor: THEME.borderHairline}}>
                  {liveGame.homeRuns}
                </td>
                <td className="py-0.5 px-1 sm:px-1.5 text-center">
                  {liveGame.homeHits}
                </td>
                <td className="py-0.5 px-1 sm:px-1.5 text-center">
                  {liveGame.homeErrors}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. FLEXIBLE OVERHEAD FIELD DIAMOND (EDGE-TO-EDGE INSIDE OUTER CARD, ZERO GUTTER) */}
      <div
        data-testid="gameday-field-card"
        className="relative flex-1 min-h-0 my-auto -mx-0.5 sm:-mx-1.5 md:mx-0 rounded-xl border p-0 shadow-lg flex flex-col overflow-hidden [@media(max-height:450px)]:max-h-none"
        style={{
          backgroundColor: '#0D1620',
          borderColor: THEME.borderHairline,
          maxHeight:
            fieldCardMaxHeight !== undefined
              ? `${fieldCardMaxHeight}px`
              : undefined,
        }}>
        <OverheadBaseballFieldSvg
          live={liveGame}
          season={season}
          onFieldCardMaxHeightChange={setFieldCardMaxHeight}
        />
        {activeBigMoment && onDismissBigMoment && (
          <BigMomentPopupOverlay
            moment={activeBigMoment}
            onDismiss={onDismissBigMoment}
          />
        )}
      </div>

      {/* 3. COMPACT HORIZONTAL PITCHER / HITTER MATCHUP STRIP (SWAPS CLEANLY TO POTG CARD ON FINAL) */}
      {liveGame.isComplete && livePotg ? (
        <div
          data-testid="gameday-final-potg-card"
          className="shrink-0 rounded-xl border px-2.5 py-2 sm:px-3.5 sm:py-2 shadow-md flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
          style={{
            background:
              'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, #121C27 52%, rgba(16, 185, 129, 0.12) 100%)',
            borderColor: 'rgba(245, 158, 11, 0.45)',
            boxShadow: 'inset 3px 0 0 #F59E0B',
          }}>
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {(() => {
              const pTeam = season.teams[livePotg.teamId];
              const pObj =
                pTeam?.roster.find((x) => x.id === livePotg.playerId) ??
                pTeam?.minorRoster?.find((x) => x.id === livePotg.playerId);
              if (!pObj || !pTeam) return null;
              const pPal = resolveTeamPalette(pTeam);
              return (
                <PlayerPortrait
                  id={pObj.id}
                  name={pObj.name}
                  ethnicity={pObj.ethnicity}
                  age={pObj.age}
                  position={pObj.position}
                  jerseyNumber={pObj.jerseyNumber}
                  portraitSeed={pObj.portraitSeed}
                  primaryColor={pPal.primaryColor}
                  secondaryColor={pPal.secondaryColor}
                  accentColor={pPal.accentColor}
                  teamMonogram={pPal.monogram}
                  size="xs"
                />
              );
            })()}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="px-1.5 py-0.5 rounded border text-[9px] sm:text-[9.5px] font-mono font-extrabold uppercase tracking-wider leading-none shrink-0"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(245, 158, 11, 0.22), rgba(16, 185, 129, 0.18))',
                    borderColor: 'rgba(245, 158, 11, 0.5)',
                    color: '#FBBF24',
                  }}>
                  ★ PLAYER OF THE GAME
                </span>
                {livePotg.clutchTag && (
                  <span
                    className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase tracking-wider leading-none shrink-0"
                    style={{
                      backgroundColor:
                        livePotg.clutchTag === 'WALK-OFF'
                          ? THEME.goldSoft
                          : THEME.emeraldSoft,
                      borderColor:
                        livePotg.clutchTag === 'WALK-OFF'
                          ? THEME.goldBorder
                          : THEME.emeraldBorder,
                      color:
                        livePotg.clutchTag === 'WALK-OFF'
                          ? THEME.gold
                          : THEME.emerald,
                    }}>
                    {livePotg.clutchTag}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 mt-0.5 min-w-0">
                <button
                  type="button"
                  data-testid="gameday-final-potg-player-btn"
                  onClick={() =>
                    handleInspectLivePlayer(livePotg.playerId, livePotg.teamId)
                  }
                  className="text-xs sm:text-sm font-extrabold hover:underline text-left truncate"
                  style={{color: THEME.inkPrimary}}>
                  {livePotg.playerName}
                </button>
                <span
                  className="text-[10.5px] sm:text-[11px] font-mono font-semibold shrink-0"
                  style={{color: THEME.inkSecondary}}>
                  ({livePotg.position} · {livePotg.teamCode})
                </span>
              </div>
            </div>
          </div>
          <div
            data-testid="gameday-final-potg-statline"
            className="font-mono text-[11px] sm:text-xs font-bold tabular-nums px-2 py-1 rounded-lg border shrink-0 max-w-full truncate"
            style={{
              backgroundColor: 'rgba(10, 17, 24, 0.65)',
              borderColor: 'rgba(245, 158, 11, 0.3)',
              color: '#F3F7FB',
            }}>
            {livePotg.statLine}
          </div>
        </div>
      ) : (
      <div
        data-testid="gameday-matchup-strip"
        className="shrink-0 bg-[#121C27] border border-[#223142] rounded-xl px-2 py-1.5 sm:px-3 sm:py-2 shadow-md">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-3">
          {/* LEFT ZONE: AT BAT (HITTER) */}
          <div className="min-w-0 flex flex-col gap-0.5 text-left">
            {currentBatter ? (
              <>
                <div className="flex flex-wrap items-center gap-1 min-w-0">
                  <span
                    className="text-[8.5px] sm:text-[10px] font-mono font-bold uppercase tracking-wider shrink-0"
                    style={{color: THEME.inkMuted}}>
                    AT BAT
                  </span>
                  {batterArchetype && (
                    <span
                      data-testid="matchup-batter-archetype"
                      className="px-1 py-[0.5px] rounded border text-[8.5px] sm:text-[9px] font-mono font-bold leading-tight whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: batterArchetype.bg,
                        color: batterArchetype.text,
                        borderColor: batterArchetype.border,
                      }}>
                      {batterArchetype.label}
                    </span>
                  )}
                  {!liveGame.isAllStar && (
                    <FanSentimentIconBadge
                      scoreOverride={currentBatter.fanSentiment ?? 60}
                      size="xs"
                    />
                  )}
                </div>

                <div className="flex items-baseline gap-1.5 min-w-0 w-full">
                  <button
                    type="button"
                    data-testid="matchup-batter-name"
                    onClick={() =>
                      handleInspectLivePlayer(
                        currentBatter.playerId,
                        battingTeamId,
                      )
                    }
                    title={`Inspect ${currentBatter.name}`}
                    className="text-[11.5px] sm:text-sm font-bold leading-tight truncate text-left hover:underline focus:outline-none focus:underline min-w-0"
                    style={{color: THEME.inkPrimary}}>
                    {currentBatter.name}
                  </button>
                  <span
                    data-testid="matchup-batter-avg"
                    className="text-[9.5px] sm:text-[11px] font-mono font-semibold tabular-nums whitespace-nowrap shrink-0"
                    style={{color: THEME.inkSecondary}}>
                    <span
                      className="text-[8.5px] sm:text-[10px] uppercase tracking-wider"
                      style={{color: THEME.inkMuted}}>
                      AVG
                    </span>{' '}
                    {liveBatterAvg}
                  </span>
                </div>

                <div
                  data-testid="matchup-batter-stats"
                  className="flex flex-wrap items-center gap-x-0.5 sm:gap-x-1 gap-y-0 text-[9.5px] min-[390px]:text-[10px] sm:text-[11px] font-mono tabular-nums leading-tight"
                  style={{color: THEME.inkSecondary}}>
                  <span
                    className="font-bold whitespace-nowrap"
                    style={{color: THEME.inkPrimary}}>
                    {currentBatter.h}-{currentBatter.ab}
                  </span>
                  <span aria-hidden="true" style={{color: THEME.inkMuted}}>
                    ·
                  </span>
                  <span className="whitespace-nowrap">
                    <strong
                      style={{
                        color:
                          currentBatter.r > 0
                            ? THEME.emerald
                            : THEME.inkPrimary,
                      }}>
                      {currentBatter.r}
                    </strong>
                    R
                  </span>
                  <span aria-hidden="true" style={{color: THEME.inkMuted}}>
                    ·
                  </span>
                  <span className="whitespace-nowrap">
                    <strong
                      style={{
                        color:
                          currentBatter.hr > 0 ? THEME.gold : THEME.inkPrimary,
                      }}>
                      {currentBatter.hr}
                    </strong>
                    HR
                  </span>
                  <span aria-hidden="true" style={{color: THEME.inkMuted}}>
                    ·
                  </span>
                  <span className="whitespace-nowrap">
                    <strong
                      style={{
                        color:
                          currentBatter.rbi > 0
                            ? THEME.emerald
                            : THEME.inkPrimary,
                      }}>
                      {currentBatter.rbi}
                    </strong>
                    RBI
                  </span>
                  <span aria-hidden="true" style={{color: THEME.inkMuted}}>
                    ·
                  </span>
                  <span className="whitespace-nowrap">
                    <strong style={{color: THEME.inkPrimary}}>
                      {currentBatter.bb}
                    </strong>
                    BB
                  </span>
                  <span aria-hidden="true" style={{color: THEME.inkMuted}}>
                    ·
                  </span>
                  <span className="whitespace-nowrap">
                    <strong
                      style={{
                        color:
                          currentBatter.so > 0
                            ? THEME.crimson
                            : THEME.inkPrimary,
                      }}>
                      {currentBatter.so}
                    </strong>
                    K
                  </span>
                </div>
              </>
            ) : (
              <span
                className="text-[11px] font-mono"
                style={{color: THEME.inkMuted}}>
                —
              </span>
            )}
          </div>

          {/* CENTER ZONE: COMPACT SITUATION INDICATOR (MINI DIAMOND + INNING + OUTS DOTS) */}
          <div
            data-testid="matchup-situation-center"
            className="flex flex-col items-center justify-center gap-0.5 px-1.5 sm:px-3 border-x border-[#223142] shrink-0">
            <svg
              viewBox="0 0 36 30"
              data-testid="matchup-mini-diamond"
              className="w-6 h-5 sm:w-8 sm:h-6 shrink-0 select-none"
              role="img"
              aria-label={`Bases: ${stripR1 ? '1st ' : ''}${stripR2 ? '2nd ' : ''}${stripR3 ? '3rd ' : ''}${!stripR1 && !stripR2 && !stripR3 ? 'Empty' : ''}`}>
              <path
                d="M 18 7 L 27 16 L 18 25 L 9 16 Z"
                fill="none"
                stroke="#2A3B4F"
                strokeWidth="1.2"
              />
              <polygon
                points="16.2,23.5 19.8,23.5 19.8,25.2 18,26.8 16.2,25.2"
                fill="#475E75"
              />
              {/* 2nd Base */}
              <g transform="translate(18, 7)">
                {stripR2 && (
                  <circle
                    cx="0"
                    cy="0"
                    r="6"
                    fill="#F59E0B"
                    fillOpacity="0.3"
                  />
                )}
                <rect
                  x="-3.6"
                  y="-3.6"
                  width="7.2"
                  height="7.2"
                  transform="rotate(45)"
                  fill={stripR2 ? '#F5C242' : '#1A2736'}
                  stroke={stripR2 ? '#F59E0B' : '#475E75'}
                  strokeWidth="1.2"
                />
              </g>
              {/* 3rd Base */}
              <g transform="translate(9, 16)">
                {stripR3 && (
                  <circle
                    cx="0"
                    cy="0"
                    r="6"
                    fill="#F59E0B"
                    fillOpacity="0.3"
                  />
                )}
                <rect
                  x="-3.6"
                  y="-3.6"
                  width="7.2"
                  height="7.2"
                  transform="rotate(45)"
                  fill={stripR3 ? '#F5C242' : '#1A2736'}
                  stroke={stripR3 ? '#F59E0B' : '#475E75'}
                  strokeWidth="1.2"
                />
              </g>
              {/* 1st Base */}
              <g transform="translate(27, 16)">
                {stripR1 && (
                  <circle
                    cx="0"
                    cy="0"
                    r="6"
                    fill="#F59E0B"
                    fillOpacity="0.3"
                  />
                )}
                <rect
                  x="-3.6"
                  y="-3.6"
                  width="7.2"
                  height="7.2"
                  transform="rotate(45)"
                  fill={stripR1 ? '#F5C242' : '#1A2736'}
                  stroke={stripR1 ? '#F59E0B' : '#475E75'}
                  strokeWidth="1.2"
                />
              </g>
            </svg>

            <div
              className="font-mono text-[9.5px] sm:text-[11px] font-extrabold tabular-nums leading-none whitespace-nowrap"
              style={{
                color: liveGame.isComplete ? THEME.emerald : THEME.inkPrimary,
              }}>
              {liveGame.isComplete
                ? liveGame.awayInnings.length > 9
                  ? `F/${liveGame.awayInnings.length}`
                  : 'FINAL'
                : `${liveGame.isTop ? '▲' : '▼'} ${ordinal(liveGame.inning)}`}
            </div>

            {!liveGame.isComplete && (
              <div
                data-testid="matchup-outs-dots"
                className="flex items-center gap-0.5 sm:gap-1"
                aria-label={`${liveGame.outs} outs`}>
                <span
                  className="text-[8px] font-mono font-bold uppercase leading-none"
                  style={{color: THEME.inkMuted}}>
                  OUT
                </span>
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full border"
                    style={{
                      backgroundColor:
                        i < liveGame.outs ? THEME.crimson : '#16222F',
                      borderColor:
                        i < liveGame.outs
                          ? THEME.crimson
                          : THEME.borderStrong,
                      boxShadow:
                        i < liveGame.outs
                          ? '0 0 6px rgba(248, 113, 113, 0.55)'
                          : undefined,
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* RIGHT ZONE: ON THE MOUND (PITCHER, RIGHT-ALIGNED) */}
          <div className="min-w-0 flex flex-col items-end gap-0.5 text-right">
            {activePitcher ? (
              <>
                <div className="flex flex-wrap items-center justify-end gap-1 min-w-0">
                  <span
                    className="hidden sm:inline-block px-1 py-[0.5px] rounded border text-[9px] font-mono font-bold leading-tight whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.borderHairline,
                      color: THEME.inkSecondary,
                    }}>
                    {activePitcher.role}
                  </span>
                  <span
                    data-testid="matchup-pitcher-status"
                    className="px-1 py-[0.5px] rounded border text-[8.5px] sm:text-[9px] font-mono font-bold leading-tight whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: fatigueStyle.bg,
                      color: fatigueStyle.text,
                      borderColor: fatigueStyle.border,
                    }}>
                    {activePitcher.fatigueStatus}
                  </span>
                  <span
                    className="text-[8.5px] sm:text-[10px] font-mono font-bold uppercase tracking-wider shrink-0"
                    style={{color: THEME.inkMuted}}>
                    ON THE MOUND
                  </span>
                </div>

                <div className="flex items-baseline justify-end gap-1.5 min-w-0 w-full max-w-full">
                  <button
                    type="button"
                    data-testid="matchup-pitcher-name"
                    onClick={() =>
                      handleInspectLivePlayer(
                        activePitcher.playerId,
                        fieldingTeamId,
                      )
                    }
                    title={`Inspect ${activePitcher.name}`}
                    className="text-[11.5px] sm:text-sm font-bold leading-tight truncate text-right hover:underline focus:outline-none focus:underline min-w-0"
                    style={{color: THEME.inkPrimary}}>
                    {activePitcher.name}
                  </button>
                  <span
                    data-testid="matchup-pitcher-era"
                    className="text-[9.5px] sm:text-[11px] font-mono font-semibold tabular-nums whitespace-nowrap shrink-0"
                    style={{color: THEME.inkSecondary}}>
                    <span
                      className="text-[8.5px] sm:text-[10px] uppercase tracking-wider"
                      style={{color: THEME.inkMuted}}>
                      ERA
                    </span>{' '}
                    {livePitcherEra}
                  </span>
                </div>

                <div
                  data-testid="matchup-pitcher-stats"
                  className="flex flex-wrap items-center justify-end gap-x-0.5 sm:gap-x-1 gap-y-0 text-[9.5px] min-[390px]:text-[10px] sm:text-[11px] font-mono tabular-nums leading-tight"
                  style={{color: THEME.inkSecondary}}>
                  <span className="whitespace-nowrap">
                    <strong style={{color: THEME.inkPrimary}}>
                      {formatIp(activePitcher.outs)}
                    </strong>{' '}
                    IP
                  </span>
                  <span aria-hidden="true" style={{color: THEME.inkMuted}}>
                    ·
                  </span>
                  <span className="whitespace-nowrap">
                    <strong style={{color: THEME.inkPrimary}}>
                      {activePitcher.h}
                    </strong>
                    H
                  </span>
                  <span aria-hidden="true" style={{color: THEME.inkMuted}}>
                    ·
                  </span>
                  <span className="whitespace-nowrap">
                    <strong
                      style={{
                        color:
                          activePitcher.er > 0
                            ? THEME.crimson
                            : THEME.inkPrimary,
                      }}>
                      {activePitcher.er}
                    </strong>
                    ER
                  </span>
                  <span aria-hidden="true" style={{color: THEME.inkMuted}}>
                    ·
                  </span>
                  <span
                    className="whitespace-nowrap"
                    title={`${activePitcher.pitchesThrown} Pitches (${activePitcher.strikes} Strikes, ${activePitcher.balls} Balls)`}>
                    <strong
                      style={{
                        color:
                          activePitcher.fatigueStatus === 'Exhausted'
                            ? THEME.crimson
                            : activePitcher.fatigueStatus === 'Tiring'
                              ? THEME.gold
                              : THEME.inkPrimary,
                      }}>
                      {activePitcher.pitchesThrown}
                    </strong>{' '}
                    PC
                  </span>
                  <span aria-hidden="true" style={{color: THEME.inkMuted}}>
                    ·
                  </span>
                  <span className="whitespace-nowrap">
                    <strong style={{color: THEME.inkPrimary}}>
                      {activePitcher.bb}
                    </strong>
                    BB
                  </span>
                  <span aria-hidden="true" style={{color: THEME.inkMuted}}>
                    ·
                  </span>
                  <span className="whitespace-nowrap">
                    <strong
                      style={{
                        color:
                          activePitcher.so > 0
                            ? THEME.emerald
                            : THEME.inkPrimary,
                      }}>
                      {activePitcher.so}
                    </strong>
                    K
                  </span>
                  {(activePitcher.inheritedRunners ?? 0) > 0 && (
                    <>
                      <span aria-hidden="true" style={{color: THEME.inkMuted}}>
                        ·
                      </span>
                      <span
                        data-testid="matchup-pitcher-irs"
                        className="whitespace-nowrap"
                        title={`Inherited ${activePitcher.inheritedRunners} runner${activePitcher.inheritedRunners === 1 ? '' : 's'}, ${activePitcher.inheritedRunnersScored ?? 0} scored (charged to responsible pitcher)`}>
                        <strong
                          style={{
                            color:
                              (activePitcher.inheritedRunnersScored ?? 0) > 0
                                ? THEME.gold
                                : THEME.emerald,
                          }}>
                          {activePitcher.inheritedRunners}-
                          {activePitcher.inheritedRunnersScored ?? 0}
                        </strong>{' '}
                        IR
                      </span>
                    </>
                  )}
                </div>
              </>
            ) : (
              <span
                className="text-[11px] font-mono"
                style={{color: THEME.inkMuted}}>
                —
              </span>
            )}
          </div>
        </div>

        {/* Slim Optional Situational Home-Crowd Reaction Micro-Banner */}
        {(currentBatterJeered ||
          currentBatterFanFavoriteHome ||
          currentBatterBooedHome) && (
          <div className="mt-1 pt-1 border-t border-[#223142] flex flex-wrap items-center gap-1">
            {currentBatterJeered && (
              <div
                data-testid="gameday-monster-game-jeer-banner"
                className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border leading-tight"
                style={{
                  backgroundColor: THEME.crimsonSoft,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                [Home crowd jeers monster game]
              </div>
            )}
            {currentBatterFanFavoriteHome && (
              <div
                data-testid="gameday-fan-favorite-cheer-banner"
                className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border leading-tight"
                style={{
                  backgroundColor: THEME.emeraldSoft,
                  borderColor: 'rgba(253, 164, 175, 0.55)',
                  color: THEME.emerald,
                }}>
                [Home crowd cheers loudly for Fan Favorite!]
              </div>
            )}
            {currentBatterBooedHome && (
              <div
                data-testid="gameday-home-booed-banner"
                className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border leading-tight"
                style={{
                  backgroundColor: THEME.crimsonSoft,
                  borderColor: THEME.crimsonBorder,
                  color: THEME.crimson,
                }}>
                [Light boos greet {currentBatter?.name} from the home stands]
              </div>
            )}
          </div>
        )}
      </div>

      )}

      {/* 4. BOTTOM SIMULATION PILL ROW (DIRECTLY ABOVE MOBILE BOTTOM NAV DOCK) */}
      <div
        className="shrink-0 rounded-xl border px-1.5 py-1 sm:px-2.5 sm:py-1.5 shadow-md"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderHairline,
        }}>
        <SimulationControlsBar
          liveGame={liveGame}
          completedGameObj={completedGameObj}
          autoPlay={autoPlay}
          autoSpeed={autoSpeed}
          accentColor={userPalette.accentColor}
          badgeBg={userPalette.badgeBg}
          bigMomentOpen={Boolean(activeBigMoment)}
          isMobile={isMobile}
          viewMode="FIELD"
          onStepPlay={onStepPlay}
          onStepHalfInning={onStepHalfInning}
          onToggleAutoPlay={onToggleAutoPlay}
          onSelectSpeed={onSelectSpeed}
          onFinishGame={onFinishGame}
          onToggleView={handleOpenPlayByPlay}
          onOpenBoxScore={onOpenBoxScore}
          onReturnToCalendar={onReturnToCalendar}
        />
      </div>

      {bullpenModal}
      {audioPopoverModal}
    </div>
  );
}
