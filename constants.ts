import type {ParkFactors} from './baseballTypes';
import {SpriteConfig} from './utils/helper';

/**
 * Configuration for Diamond Ledger.
 * All tunable parameters and asset dimensions are centralized here.
 */
export const CONFIG = {
  // Core Game Metadata & Dimensions
  title: {
    value: 'Diamond Ledger',
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  playerSprite: {
    value: undefined as SpriteConfig | undefined,
    type: 'sprite',
    label: 'Player Sprite',
    group: 'Visuals',
  },
  baseCanvasWidth: {
    value: 1376,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 768,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },

  // System Constants
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },

  // Theme Palette & Typography
  backgroundColor: {
    value: '#0A1118',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#10B981',
    type: 'color',
    label: 'Primary Color',
    group: 'THEME',
  },
  accentCrimson: {
    value: '#F87171',
    type: 'color',
    label: 'Loss Crimson Color',
    group: 'THEME',
  },
  accentGold: {
    value: '#F59E0B',
    type: 'color',
    label: 'Almanac Gold Color',
    group: 'THEME',
  },
  inkColor: {
    value: '#F3F7FB',
    type: 'color',
    label: 'Ink Text Color',
    group: 'THEME',
  },
  fontFamily: {
    value: "'Barlow Condensed', system-ui, sans-serif",
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },

  // Audio Levels
  defaultMusicVolume: {
    value: 0.3,
    type: 'number',
    label: 'Default Music Volume',
    group: 'AUDIO',
  },
  defaultSfxVolume: {
    value: 0.55,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'AUDIO',
  },

  // Baseball Simulation Rules & Scoring
  offenseEnvironment: {
    value: 1.0,
    type: 'number',
    label: 'Offense Environment',
    group: 'Rules',
  },
  homeFieldAdvantage: {
    value: 0.04,
    type: 'number',
    label: 'Home Field Advantage',
    group: 'Rules',
  },
  fatigueImpact: {
    value: 1.0,
    type: 'number',
    label: 'Pitcher Fatigue Impact',
    group: 'Rules',
  },
  parkEffects: {
    value: 1.0,
    type: 'number',
    label: 'Ballpark Effects',
    group: 'Rules',
  },
  ttoEffect: {
    value: 1.0,
    type: 'number',
    label: 'Times Through Order (TTO)',
    group: 'Rules',
  },
  tradeAiRealism: {
    value: 1.0,
    type: 'number',
    label: 'Trade AI Positional Realism',
    group: 'Rules',
  },
  pointsPerWin: {
    value: 100,
    type: 'number',
    label: 'Points Per Win',
    group: 'Rules',
  },
  playoffSeriesBonus: {
    value: 750,
    type: 'number',
    label: 'Playoff Series Bonus',
    group: 'Rules',
  },
  championshipBonus: {
    value: 2500,
    type: 'number',
    label: 'Championship Bonus',
    group: 'Rules',
  },
  enableDhEverywhere: {
    value: true,
    type: 'boolean',
    label: 'Universal DH',
    group: 'Rules',
  },

  // Asset Dimensions & Aspect Ratios (derived from read_assets_metadata)
  assetBaseballIconAspectRatio: {
    value: 654 / 652,
    type: 'number',
    label: 'Baseball Icon Aspect Ratio',
    group: 'ASSETS',
  },
  assetBaseballIconWidth: {
    value: 654,
    type: 'number',
    label: 'Baseball Icon Width',
    group: 'ASSETS',
  },
  assetBaseballIconHeight: {
    value: 652,
    type: 'number',
    label: 'Baseball Icon Height',
    group: 'ASSETS',
  },
  assetDashboardBackdropAspectRatio: {
    value: 1376 / 768,
    type: 'number',
    label: 'Dashboard Backdrop Aspect Ratio',
    group: 'ASSETS',
  },
  assetDashboardBackdropWidth: {
    value: 1376,
    type: 'number',
    label: 'Dashboard Backdrop Width',
    group: 'ASSETS',
  },
  assetDashboardBackdropHeight: {
    value: 768,
    type: 'number',
    label: 'Dashboard Backdrop Height',
    group: 'ASSETS',
  },
  assetLeagueEmblemAspectRatio: {
    value: 627 / 748,
    type: 'number',
    label: 'League Emblem Aspect Ratio',
    group: 'ASSETS',
  },
  assetLeagueEmblemWidth: {
    value: 627,
    type: 'number',
    label: 'League Emblem Width',
    group: 'ASSETS',
  },
  assetLeagueEmblemHeight: {
    value: 748,
    type: 'number',
    label: 'League Emblem Height',
    group: 'ASSETS',
  },
  assetChampionshipTrophyAspectRatio: {
    value: 374 / 739,
    type: 'number',
    label: 'Championship Trophy Aspect Ratio',
    group: 'ASSETS',
  },
  assetChampionshipTrophyWidth: {
    value: 374,
    type: 'number',
    label: 'Championship Trophy Width',
    group: 'ASSETS',
  },
  assetChampionshipTrophyHeight: {
    value: 739,
    type: 'number',
    label: 'Championship Trophy Height',
    group: 'ASSETS',
  },

  // AI Player Portrait Dimensions & Aspect Ratios (derived from read_assets_metadata)
  assetPortraitEastAsianYoungAspectRatio: {
    value: 604 / 724,
    type: 'number',
    label: 'Portrait East Asian Young Aspect',
    group: 'ASSETS',
  },
  assetPortraitEastAsianPrimeAspectRatio: {
    value: 665 / 824,
    type: 'number',
    label: 'Portrait East Asian Prime Aspect',
    group: 'ASSETS',
  },
  assetPortraitEastAsianVeteranAspectRatio: {
    value: 643 / 780,
    type: 'number',
    label: 'Portrait East Asian Veteran Aspect',
    group: 'ASSETS',
  },
  assetPortraitBlackYoungAspectRatio: {
    value: 626 / 772,
    type: 'number',
    label: 'Portrait Black Young Aspect',
    group: 'ASSETS',
  },
  assetPortraitBlackPrimeAspectRatio: {
    value: 623 / 746,
    type: 'number',
    label: 'Portrait Black Prime Aspect',
    group: 'ASSETS',
  },
  assetPortraitBlackVeteranAspectRatio: {
    value: 664 / 792,
    type: 'number',
    label: 'Portrait Black Veteran Aspect',
    group: 'ASSETS',
  },
  assetPortraitHispanicYoungAspectRatio: {
    value: 614 / 820,
    type: 'number',
    label: 'Portrait Hispanic Young Aspect',
    group: 'ASSETS',
  },
  assetPortraitHispanicPrimeAspectRatio: {
    value: 632 / 761,
    type: 'number',
    label: 'Portrait Hispanic Prime Aspect',
    group: 'ASSETS',
  },
  assetPortraitHispanicVeteranAspectRatio: {
    value: 616 / 742,
    type: 'number',
    label: 'Portrait Hispanic Veteran Aspect',
    group: 'ASSETS',
  },
  assetPortraitWhiteYoungAspectRatio: {
    value: 652 / 786,
    type: 'number',
    label: 'Portrait White Young Aspect',
    group: 'ASSETS',
  },
  assetPortraitWhitePrimeAspectRatio: {
    value: 653 / 784,
    type: 'number',
    label: 'Portrait White Prime Aspect',
    group: 'ASSETS',
  },
  assetPortraitWhiteVeteranAspectRatio: {
    value: 604 / 702,
    type: 'number',
    label: 'Portrait White Veteran Aspect',
    group: 'ASSETS',
  },
  assetPortraitSouthAsianYoungAspectRatio: {
    value: 557 / 668,
    type: 'number',
    label: 'Portrait South Asian Young Aspect',
    group: 'ASSETS',
  },
  assetPortraitSouthAsianPrimeAspectRatio: {
    value: 684 / 845,
    type: 'number',
    label: 'Portrait South Asian Prime Aspect',
    group: 'ASSETS',
  },
  assetPortraitSouthAsianVeteranAspectRatio: {
    value: 640 / 752,
    type: 'number',
    label: 'Portrait South Asian Veteran Aspect',
    group: 'ASSETS',
  },
};

// Merge customized config values if present (injected by Playground)
function applyPlaygroundConfigOverrides(
  overrides?: Record<string, unknown> | null,
): void {
  if (!overrides || typeof overrides !== 'object') return;
  for (const [key, value] of Object.entries(overrides)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

const initialGlobalConfig = (
  globalThis as {playgroundConfig?: Record<string, unknown>}
).playgroundConfig;
applyPlaygroundConfigOverrides(initialGlobalConfig);

if (typeof window !== 'undefined') {
  window.addEventListener('message', (event: MessageEvent) => {
    const data = event.data as Record<string, unknown> | null | undefined;
    if (!data || typeof data !== 'object') return;
    const type = typeof data.type === 'string' ? data.type : '';
    const candidate =
      data.config && typeof data.config === 'object'
        ? (data.config as Record<string, unknown>)
        : data.values && typeof data.values === 'object'
          ? (data.values as Record<string, unknown>)
          : data.payload && typeof data.payload === 'object'
            ? (data.payload as Record<string, unknown>)
            : null;
    if (
      candidate &&
      /config/i.test(type)
    ) {
      applyPlaygroundConfigOverrides(candidate);
      const g = globalThis as {playgroundConfig?: Record<string, unknown>};
      g.playgroundConfig = {...(g.playgroundConfig ?? {}), ...candidate};
    }
  });
}

/** Type helper for reading values in game code. */
export type ConfigKey = keyof typeof CONFIG;

/**
 * Gets a configuration value by key.
 * @param key The configuration key.
 * @return The configuration value.
 */
export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  const liveGlobal = (
    globalThis as {playgroundConfig?: Record<string, unknown>}
  ).playgroundConfig;
  if (liveGlobal && key in liveGlobal && liveGlobal[key] !== undefined) {
    return liveGlobal[key] as (typeof CONFIG)[K]['value'];
  }
  return CONFIG[key].value;
}

/**
 * Reads the live `parkEffects` configuration multiplier (defaulting to `1.0` when absent).
 * `0` disables ballpark factor deviation (neutral `1.0`); `1.0` applies baseline factors; `1.5` amplifies deviation by 50%.
 */
export function getParkEffectsMultiplier(): number {
  const raw = getConfig('parkEffects');
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, raw);
  }
  return 1.0;
}

/**
 * Reads the live `ttoEffect` configuration multiplier (defaulting to `1.0` when absent).
 * `0` disables Times-Through-the-Order familiarity shifts; `1.0` applies baseline shifts;
 * `1.5` amplifies them by 50%.
 */
export function getTtoEffectMultiplier(): number {
  const raw = getConfig('ttoEffect');
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, raw);
  }
  return 1.0;
}

/**
 * Reads the live `tradeAiRealism` configuration multiplier, clamped cleanly to `[0, 1.5]`
 * (defaulting to `1.0` when absent).
 * `0` reproduces legacy flat-need trade valuations identically; `1.0` enables default
 * positional need weighting, thin-starter protection, and surplus willingness; `1.5` amplifies them.
 */
export function getTradeAiRealism(): number {
  const raw = getConfig('tradeAiRealism');
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.min(1.5, raw));
  }
  return 1.0;
}

export const PRESETS = {};

// Thematic Design System Tokens (Dark Broadcast Sports Clubhouse)
export const THEME = {
  paperBg: '#0A1118',
  headerBg: '#0D151E',
  cardBg: '#121C27',
  cardHover: '#182534',
  surfaceRecessed: '#16222F',
  surfaceElevated: '#1A2838',
  borderHairline: '#223142',
  borderStrong: '#334860',
  inkPrimary: '#F3F7FB',
  inkSecondary: '#8BA0B5',
  inkMuted: '#64798F',
  emerald: '#10B981',
  emeraldHover: '#059669',
  emeraldSoft: 'rgba(16, 185, 129, 0.15)',
  emeraldBorder: 'rgba(16, 185, 129, 0.36)',
  crimson: '#F87171',
  crimsonSoft: 'rgba(248, 113, 113, 0.15)',
  crimsonBorder: 'rgba(248, 113, 113, 0.36)',
  gold: '#F59E0B',
  goldSoft: 'rgba(245, 158, 11, 0.15)',
  goldBorder: 'rgba(245, 158, 11, 0.38)',
  infoBg: 'rgba(56, 189, 248, 0.14)',
  infoText: '#38BDF8',
  infoBorder: 'rgba(56, 189, 248, 0.36)',
  fontDisplay: "'Barlow Condensed', 'Inter', system-ui, sans-serif",
  fontSerif: "'Barlow Condensed', 'Inter', system-ui, sans-serif",
  fontSans: "'Inter', system-ui, -apple-system, sans-serif",
  fontMono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
} as const;

/**
 * Returns crisp high-contrast ink ('#0A1118' or '#F3F7FB') for text rendered
 * directly over any hex background color (WCAG AA/AAA legibility guard).
 */
export function getContrastText(hex: string): '#0A1118' | '#F3F7FB' {
  const clean = (hex || '').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return '#F3F7FB';
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  const toLin = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const lum = 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  return lum > 0.36 ? '#0A1118' : '#F3F7FB';
}

export const TOTAL_LEVELS = 5; // 1: Regular Season, 2: Wild Card, 3: Div Series, 4: LCS, 5: Championship Series
export const REGULAR_SEASON_GAMES = 162;
export const MIN_PRO_HITTERS = 12;
export const MIN_PRO_PITCHERS = 10;
export const SEASON_YEAR = 2026;
export const DRAFT_PROSPECTS_RELEASE_DAY_INDEX = 39; // 0-based index 39 = Day 40 of the regular season
export const ALL_STAR_DAY = 90; // 1-based Day 90 of the regular season
export const ALL_STAR_DAY_INDEX = ALL_STAR_DAY - 1; // 0-based index 89 = Day 90
export const TRADE_DEADLINE_DAY = 100; // 1-based Day 100 = final day any team can make trades
export const TRADE_DEADLINE_DAY_INDEX = TRADE_DEADLINE_DAY - 1; // 0-based index 99 = Day 100
export const DRAFT_DAY_INDEX = 109; // 0-based index 109 = Day 110 of the regular season (post All-Star & Trade Deadline)
export const DRAFT_ROUNDS = 4;
export const DRAFT_INTERVIEW_COST_M = 0.75; // 750K CR (0.75M CR) for instant 1-on-1 Prospect Interview
export const STORAGE_KEY = 'diamond_ledger_franchise_v4';
export const GAME_DAY_SPEED_STORAGE_KEY = 'diamond_ledger_gameday_speed_v1';
export const AUDIO_PREFS_STORAGE_KEY = 'diamond_ledger_audio_prefs_v1';

export type GameDayAutoSpeed = 0.5 | 0.75 | 1 | 1.5 | 2;

export interface GameDaySpeedSpec {
  readonly value: GameDayAutoSpeed;
  readonly label: string;
  readonly paceName: string;
  readonly delayMs: number;
}

export const GAME_DAY_AUTO_SPEEDS: readonly GameDaySpeedSpec[] = [
  {value: 0.5, label: '0.5x', paceName: 'Slow', delayMs: 2500},
  {value: 0.75, label: '0.75x', paceName: 'Relaxed', delayMs: 1700},
  {value: 1, label: '1.0x', paceName: 'Normal', delayMs: 1250},
  {value: 1.5, label: '1.5x', paceName: 'Brisk', delayMs: 800},
  {value: 2, label: '2.0x', paceName: 'Fast', delayMs: 520},
] as const;

export function getGameDaySpeedSpec(speed: GameDayAutoSpeed): GameDaySpeedSpec {
  return (
    GAME_DAY_AUTO_SPEEDS.find((s) => s.value === speed) ??
    GAME_DAY_AUTO_SPEEDS[2]
  );
}

export interface GameMusicTrack {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly url: string;
  readonly tag: string;
}

export const DEFAULT_MUSIC_TRACK_ID = 'bgm_pennant_chase';

export const BACKGROUND_MUSIC_ASSET = {
  id: 'bgm_ballpark_ambient',
  title: 'Stadium Synth Groove',
  url: 'assets/audio/bgm_ballpark_ambient.mp3',
} as const;

export const GAME_MUSIC_PLAYLIST: readonly GameMusicTrack[] = [
  {
    id: 'bgm_pennant_chase',
    title: 'Pennant Chase',
    subtitle: 'Driving modern rock & synth hybrid',
    url: 'assets/audio/bgm_pennant_chase.mp3',
    tag: 'ROCK',
  },
  {
    id: 'bgm_october_drama',
    title: 'October Drama',
    subtitle: 'Cinematic horns, strings & stadium drums',
    url: 'assets/audio/bgm_october_drama.mp3',
    tag: 'EPIC',
  },
  {
    id: BACKGROUND_MUSIC_ASSET.id,
    title: BACKGROUND_MUSIC_ASSET.title,
    subtitle: 'Classic ambient synth-groove ballpark theme',
    url: BACKGROUND_MUSIC_ASSET.url,
    tag: 'CLASSIC',
  },
] as const;

export type PlayerEthnicityKey =
  | 'east_asian'
  | 'black'
  | 'hispanic'
  | 'white'
  | 'south_asian';

export type PortraitAgeBracket = 'young' | 'prime' | 'veteran';

export const PORTRAIT_ASSETS: Record<
  PlayerEthnicityKey,
  Record<PortraitAgeBracket, {id: string; src: string; width: number; height: number}>
> = {
  east_asian: {
    young: {
      id: 'portrait_east_asian_young',
      src: 'assets/images/portrait_east_asian_young.png',
      width: 604,
      height: 724,
    },
    prime: {
      id: 'portrait_east_asian_prime',
      src: 'assets/images/portrait_east_asian_prime.png',
      width: 665,
      height: 824,
    },
    veteran: {
      id: 'portrait_east_asian_veteran',
      src: 'assets/images/portrait_east_asian_veteran.png',
      width: 643,
      height: 780,
    },
  },
  black: {
    young: {
      id: 'portrait_black_young',
      src: 'assets/images/portrait_black_young.png',
      width: 626,
      height: 772,
    },
    prime: {
      id: 'portrait_black_prime',
      src: 'assets/images/portrait_black_prime.png',
      width: 623,
      height: 746,
    },
    veteran: {
      id: 'portrait_black_veteran',
      src: 'assets/images/portrait_black_veteran.png',
      width: 664,
      height: 792,
    },
  },
  hispanic: {
    young: {
      id: 'portrait_hispanic_young',
      src: 'assets/images/portrait_hispanic_young.png',
      width: 614,
      height: 820,
    },
    prime: {
      id: 'portrait_hispanic_prime',
      src: 'assets/images/portrait_hispanic_prime.png',
      width: 632,
      height: 761,
    },
    veteran: {
      id: 'portrait_hispanic_veteran',
      src: 'assets/images/portrait_hispanic_veteran.png',
      width: 616,
      height: 742,
    },
  },
  white: {
    young: {
      id: 'portrait_white_young',
      src: 'assets/images/portrait_white_young.png',
      width: 652,
      height: 786,
    },
    prime: {
      id: 'portrait_white_prime',
      src: 'assets/images/portrait_white_prime.png',
      width: 653,
      height: 784,
    },
    veteran: {
      id: 'portrait_white_veteran',
      src: 'assets/images/portrait_white_veteran.png',
      width: 604,
      height: 702,
    },
  },
  south_asian: {
    young: {
      id: 'portrait_south_asian_young',
      src: 'assets/images/portrait_south_asian_young.png',
      width: 557,
      height: 668,
    },
    prime: {
      id: 'portrait_south_asian_prime',
      src: 'assets/images/portrait_south_asian_prime.png',
      width: 684,
      height: 845,
    },
    veteran: {
      id: 'portrait_south_asian_veteran',
      src: 'assets/images/portrait_south_asian_veteran.png',
      width: 640,
      height: 752,
    },
  },
};

export const ETHNIC_NAME_POOLS: Record<
  PlayerEthnicityKey,
  {first: string[]; last: string[]}
> = {
  east_asian: {
    first: [
      'Kenji', 'Haruto', 'Min-Jun', 'Ren', 'Sora', 'Daiki', 'Jin', 'Kaito',
      'Taro', 'Hyun', 'Wei', 'Jun', 'Yuto', 'Hiro', 'Riku', 'Tae',
      'Leo', 'Lucas', 'Kevin', 'Ryan', 'Daniel', 'Justin', 'Eric', 'Ethan',
    ],
    last: [
      'Tanaka', 'Sato', 'Nakamura', 'Kim', 'Park', 'Chen', 'Lin', 'Ito',
      'Takahashi', 'Watanabe', 'Wong', 'Yang', 'Lee', 'Wu', 'Zhang', 'Choi',
      'Kato', 'Fujita', 'Saito', 'Matsuda', 'Cho', 'Han', 'Liu', 'Shimizu',
    ],
  },
  black: {
    first: [
      'Marcus', 'Jalen', 'Andre', 'Malik', 'Devin', 'Darius', 'Isaiah', 'Xavier',
      'Terrell', 'Cameron', 'Jordan', 'Kendrick', 'Trey', 'Desmond', 'Cedric',
      'Dante', 'Elijah', 'Micah', 'Lamar', 'Quentin', 'Tyrese', 'Bryce',
      'Kaleb', 'Rashad', 'Trevor', 'Damian', 'Curtis', 'Wesley',
    ],
    last: [
      'Jackson', 'Washington', 'Robinson', 'Brooks', 'Freeman', 'Coleman',
      'Bryant', 'Griffin', 'Hayes', 'Henderson', 'Jenkins', 'Simmons', 'Bell',
      'Howard', 'Patterson', 'Foster', 'Barnes', 'Powell', 'Sanders', 'Grant',
      'Butler', 'Mitchell', 'Hawkins', 'Frazier', 'Gaines', 'Dixon', 'Rivers',
    ],
  },
  hispanic: {
    first: [
      'Carlos', 'Diego', 'Mateo', 'Santiago', 'Javier', 'Rafael', 'Luis',
      'Jose', 'Emilio', 'Hector', 'Marco', 'Ramon', 'Pedro', 'Adrian',
      'Tomas', 'Gabriel', 'Oscar', 'Felix', 'Ivan', 'Victor', 'Esteban',
      'Miguel', 'Andres', 'Julian', 'Nico', 'Dario', 'Cesar', 'Arturo',
    ],
    last: [
      'Alvarez', 'Castillo', 'Cruz', 'Delgado', 'Diaz', 'Espinoza', 'Flores',
      'Garcia', 'Gomez', 'Guerrero', 'Guzman', 'Hernandez', 'Herrera',
      'Jimenez', 'Lopez', 'Martinez', 'Medina', 'Mendez', 'Mendoza', 'Morales',
      'Moreno', 'Navarro', 'Nunez', 'Ortega', 'Ortiz', 'Perez', 'Ramirez',
      'Ramos', 'Reyes', 'Rivera', 'Rodriguez', 'Rojas', 'Romero', 'Ruiz',
      'Salazar', 'Sanchez', 'Santana', 'Santos', 'Silva', 'Soto', 'Torres',
      'Valdez', 'Vargas', 'Vasquez', 'Vega', 'Zamora',
    ],
  },
  white: {
    first: [
      'Aaron', 'Alec', 'Ben', 'Blake', 'Brandon', 'Caleb', 'Carter', 'Chase',
      'Cole', 'Connor', 'David', 'Derek', 'Dylan', 'Eli', 'Ethan', 'Evan',
      'Gavin', 'Grant', 'Henry', 'Hunter', 'Ian', 'Isaac', 'Jack', 'Jackson',
      'Jared', 'Jesse', 'Joel', 'Jonah', 'Kyle', 'Landon', 'Liam', 'Logan',
      'Max', 'Miles', 'Nathan', 'Noah', 'Nolan', 'Owen', 'Parker', 'Quinn',
      'Reid', 'Rowan', 'Sam', 'Sean', 'Seth', 'Shane', 'Simon', 'Spencer',
      'Tanner', 'Theo', 'Travis', 'Trent', 'Tyler', 'Will', 'Wyatt', 'Zach',
    ],
    last: [
      'Adams', 'Andersen', 'Barker', 'Bauer', 'Bennett', 'Bowen', 'Boyd',
      'Burns', 'Caldwell', 'Carlson', 'Carroll', 'Chambers', 'Chapman',
      'Clarke', 'Collins', 'Cook', 'Cooper', 'Crawford', 'Dawson', 'Douglas',
      'Doyle', 'Duncan', 'Dunn', 'Edwards', 'Elliott', 'Ellis', 'Evans',
      'Farrell', 'Fields', 'Fisher', 'Fleming', 'Fletcher', 'Ford', 'Fowler',
      'Franklin', 'Gallagher', 'Garrett', 'Gibson', 'Gilbert', 'Goodwin',
      'Gordon', 'Graham', 'Graves', 'Gray', 'Green', 'Hale', 'Hall', 'Hamilton',
      'Hansen', 'Harper', 'Harrington', 'Harrison', 'Hart', 'Harvey', 'Hoffman',
      'Holland', 'Holmes', 'Holt', 'Hopkins', 'Horton', 'Hudson', 'Hughes',
      'Hunter', 'Jensen', 'Keller', 'Kelly', 'Kennedy', 'Knight', 'Kramer',
      'Lambert', 'Lane', 'Larson', 'Lawrence', 'Lawson', 'Leonard', 'Little',
      'Lloyd', 'Long', 'Lynch', 'Malone', 'Manning', 'Marsh', 'Marshall',
      'Martin', 'Mason', 'Matthews', 'Maxwell', 'McCarthy', 'McDonald', 'Meyer',
      'Miller', 'Mills', 'Monroe', 'Montgomery', 'Moore', 'Morgan', 'Morris',
      'Morrison', 'Murphy', 'Murray', 'Myers', 'Nelson', 'Newman', 'Nichols',
      'Norman', 'Norris', 'Norton', 'Oliver', 'Olsen', 'Olson', 'Osborne',
      'Owen', 'Owens', 'Palmer', 'Parker', 'Parsons', 'Payne', 'Pearson',
      'Perkins', 'Perry', 'Peters', 'Peterson', 'Phelps', 'Phillips', 'Pierce',
      'Porter', 'Potter', 'Pratt', 'Preston', 'Price', 'Quinn', 'Reed', 'Reeves',
      'Reid', 'Reynolds', 'Rhodes', 'Rice', 'Richards', 'Richardson', 'Riley',
      'Roberts', 'Robertson', 'Rogers', 'Rose', 'Ross', 'Roth', 'Rowe',
      'Russell', 'Russo', 'Ryan', 'Saunders', 'Sawyer', 'Schmidt', 'Schneider',
      'Schultz', 'Schwartz', 'Scott', 'Shaffer', 'Sharp', 'Shaw', 'Shelton',
      'Shepherd', 'Sherman', 'Shields', 'Sloan', 'Smith', 'Snyder', 'Spencer',
      'Stanley', 'Stanton', 'Stark', 'Steele', 'Stein', 'Stephens', 'Stevens',
      'Stewart', 'Stone', 'Sullivan', 'Sutton', 'Swanson', 'Sweeney', 'Tanner',
      'Taylor', 'Thomas', 'Thompson', 'Thornton', 'Todd', 'Tucker', 'Turner',
      'Underwood', 'Vance', 'Vaughan', 'Wade', 'Wagner', 'Walker', 'Wallace',
      'Walsh', 'Walter', 'Walters', 'Walton', 'Ward', 'Warner', 'Warren',
      'Waters', 'Watson', 'Weaver', 'Webb', 'Weber', 'Webster', 'Weiss',
      'Welch', 'Wells', 'West', 'Wheeler', 'White', 'Whitney', 'Wilcox',
      'Wiley', 'Wilkins', 'Wilson', 'Winters', 'Wise', 'Wolf', 'Wolfe', 'Wood',
      'Woods', 'Wright', 'Yates', 'York', 'Young', 'Zimmerman',
    ],
  },
  south_asian: {
    first: [
      'Aarav', 'Rohan', 'Vikram', 'Arjun', 'Dev', 'Kiran', 'Nikhil', 'Rishi',
      'Sameer', 'Kabir', 'Pranav', 'Siddharth', 'Anand', 'Neel', 'Koa',
      'Kai', 'Makoa', 'Tane', 'Sione', 'Keanu', 'Ravi', 'Aryan', 'Zain',
      'Nolan', 'Devon',
    ],
    last: [
      'Patel', 'Sharma', 'Mehta', 'Kapoor', 'Nair', 'Rao', 'Verma', 'Desai',
      'Bhatt', 'Joshi', 'Kulkarni', 'Menon', 'Singh', 'Iyer', 'Gupta',
      'Reddy', 'Chaudhary', 'Malhotra', 'Kealoha', 'Kahananui', 'Tuiasosopo',
      'Fale', 'Kalani', 'Manu', 'Subramanian',
    ],
  },
};

export const DRAFT_ORIGIN_SCHOOLS = [
  'Pacific Coast Univ.',
  'Bayou Tech',
  'Granite State',
  'Redrock College',
  'Cedar Valley Univ.',
  'Heartland A&M',
  'Keystone Polytechnic',
  'Foundry State',
  'Saltmarsh Prep',
  'Cascade Institute',
  'Blue Ridge Academy',
  'Timberline Univ.',
  'Prairie Highlands Col.',
  'Harborview Prep',
  'Canyon Mesa State',
  'Lighthouse Academy',
  'Sunbelt Baseball Inst.',
  'Greatlakes College',
  'Ironbridge Tech',
  'Rainier Coastal Univ.',
];

export type LeagueId = 'East' | 'West';
export type DivisionName = 'North' | 'Central' | 'South';
export const LEAGUE_IDS: LeagueId[] = ['East', 'West'];
export const DIVISION_NAMES: DivisionName[] = ['North', 'Central', 'South'];
export type ClubArchetype = 'Slugging' | 'Pitching' | 'Small-Ball' | 'Balanced';
export type MarketTier = 'Small' | 'Mid' | 'Large';
export type FacilityKey =
  | 'seating'
  | 'scoreboard'
  | 'training'
  | 'concessions'
  | 'medical';

export const MAX_FACILITY_LEVEL = 6;
export const DEFAULT_OWNER_MANDATE =
  'Improve team record and rebuild fan support';

export const STADIUM_CAPACITY_TIERS: readonly [
  number,
  number,
  number,
  number,
  number,
  number,
] = [20000, 30000, 42000, 55000, 68000, 80000];

export const FACILITY_STAGE_TITLES: Record<
  FacilityKey,
  readonly [string, string, string, string, string, string]
> = {
  seating: [
    'Municipal Bleacher Park',
    'Concrete Grandstand',
    'Upper-Deck Bowl',
    'Wraparound Club Tier',
    'Luxury Skybox Pavilion',
    'Championship Cathedral',
  ],
  scoreboard: [
    'Manual Tin Scoreboard',
    'Amber-Bulb Matrix Board',
    'Color LED Scoreboard',
    'HD Video Display',
    'Ultra-Wide HD Jumbotron',
    'Panoramic Video Wall',
  ],
  training: [
    'Corrugated Batting Shed',
    'Concrete Batting Barn',
    'Clubhouse Gym & Cages',
    'Modern Athletic Pavilion',
    'Performance Complex',
    'Premier Performance Institute',
  ],
  concessions: [
    'Concrete Food Carts',
    'Brick Concession Kiosk',
    'Paved Fan Concourse',
    'Landscaped Food Hall',
    'Two-Level Fan Pavilion',
    'Championship Fan District',
  ],
  medical: [
    'Portable Medical Trailer',
    'Compact Clinic Annex',
    'Sports Medicine Clinic',
    'Modern Rehab Center',
    'Recovery & Conditioning Tower',
    'Sports Science Institute',
  ],
};

export interface FacilitySpec {
  key: FacilityKey;
  name: string;
  shortLabel: string;
  description: string;
  effectPerLevel: string;
  upgradeCostsM: [number, number, number, number, number]; // costs in M CR for Lvl 2, 3, 4, 5, 6
  upkeepPerLevelM: number; // annual upkeep in M CR per level
  fanBoostOnUpgrade: number;
  moraleBoostOnUpgrade: number;
}

export const STADIUM_FACILITIES: FacilitySpec[] = [
  {
    key: 'seating',
    name: 'Stadium Seating / Capacity',
    shortLabel: 'Seating',
    description:
      'Expands the ballpark from a 20,000-seat single-deck park into an 80,000-seat championship cathedral.',
    effectPerLevel: 'Expands capacity up to 80,000 seats & +4% suite gate yield',
    upgradeCostsM: [8.0, 13.5, 21.0, 31.0, 44.0],
    upkeepPerLevelM: 1.5,
    fanBoostOnUpgrade: 4,
    moraleBoostOnUpgrade: 1,
  },
  {
    key: 'scoreboard',
    name: 'Jumbotron / Scoreboard',
    shortLabel: 'Jumbotron',
    description:
      'Replaces aging manual boards with panoramic HD video walls and ribbon displays that energize home crowds.',
    effectPerLevel: '+5.0% game-day draw & faster Fan Confidence growth',
    upgradeCostsM: [5.5, 9.5, 15.0, 22.0, 32.0],
    upkeepPerLevelM: 1.0,
    fanBoostOnUpgrade: 5,
    moraleBoostOnUpgrade: 1,
  },
  {
    key: 'training',
    name: 'Training Facility',
    shortLabel: 'Training',
    description:
      'Transforms worn batting sheds into a modern performance institute accelerating PLB & Minor League growth.',
    effectPerLevel: '+15% prospect & PLB skill dev speed + faster rest',
    upgradeCostsM: [6.5, 11.0, 17.5, 25.5, 36.0],
    upkeepPerLevelM: 1.2,
    fanBoostOnUpgrade: 1,
    moraleBoostOnUpgrade: 4,
  },
  {
    key: 'concessions',
    name: 'Concessions / Fan Plaza',
    shortLabel: 'Fan Plaza',
    description:
      'Upgrades bare concrete carts into a bustling championship fan district with flagship team stores & dining.',
    effectPerLevel: '+3.5 CR per-fan concessions yield & +4 Fan Confidence',
    upgradeCostsM: [6.0, 10.0, 16.0, 23.5, 33.5],
    upkeepPerLevelM: 1.1,
    fanBoostOnUpgrade: 4,
    moraleBoostOnUpgrade: 0,
  },
  {
    key: 'medical',
    name: 'Medical / Rehab Center',
    shortLabel: 'Medical',
    description:
      'Upgrades portable clinic trailers into a flagship sports science & recovery institute protecting roster health.',
    effectPerLevel: '-10% injury risk, +8% faster IL recovery & -5% fatigue',
    upgradeCostsM: [5.5, 9.5, 15.0, 22.5, 32.5],
    upkeepPerLevelM: 1.0,
    fanBoostOnUpgrade: 1,
    moraleBoostOnUpgrade: 3,
  },
];

export interface TeamColorPalette {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string; // bright readable accent on dark slate
  heroFrom: string; // atmospheric dark-rich gradient start
  heroTo: string; // atmospheric dark-rich gradient end
  badgeBg: string; // high-contrast monogram badge fill
  badgeText: string; // high-contrast monogram text
  monogram: string; // crisp 1-2 letter emblem mark
}

export interface FranchiseBlueprint extends TeamColorPalette {
  id: string;
  city: string;
  mascot: string;
  code: string;
  league: LeagueId;
  division: DivisionName;
  archetype: ClubArchetype;
  ballpark: string;
  marketTier: MarketTier;
  salaryBudget: number; // annual budget in M CR (95 - 210)
  startingCash: number; // operating cash reserve in M CR
  baseCapacity: number; // 34,000 - 46,000
}

export const FRANCHISE_BLUEPRINTS: FranchiseBlueprint[] = [
  // East League North
  {
    id: 'hbr',
    city: 'Atlanta',
    mascot: 'Anchors',
    code: 'ATL',
    league: 'East',
    division: 'North',
    primaryColor: '#0F766E',
    secondaryColor: '#EAB308',
    accentColor: '#2DD4BF',
    heroFrom: '#0F3D3E',
    heroTo: '#0A2530',
    badgeBg: '#0D9488',
    badgeText: '#F0FDFA',
    monogram: 'AT',
    archetype: 'Balanced',
    ballpark: 'Atlanta Park',
    marketTier: 'Mid',
    salaryBudget: 152,
    startingCash: 28,
    baseCapacity: 40500,
  },
  {
    id: 'mtr',
    city: 'New York',
    mascot: 'Rails',
    code: 'NYE',
    league: 'East',
    division: 'North',
    primaryColor: '#1D4ED8',
    secondaryColor: '#F97316',
    accentColor: '#60A5FA',
    heroFrom: '#172E5C',
    heroTo: '#111C38',
    badgeBg: '#2563EB',
    badgeText: '#EFF6FF',
    monogram: 'NY',
    archetype: 'Slugging',
    ballpark: 'Grand Depot Field',
    marketTier: 'Large',
    salaryBudget: 210,
    startingCash: 42,
    baseCapacity: 46000,
  },
  {
    id: 'key',
    city: 'Philadelphia',
    mascot: 'Bells',
    code: 'PHI',
    league: 'East',
    division: 'North',
    primaryColor: '#BE123C',
    secondaryColor: '#FBBF24',
    accentColor: '#FB7185',
    heroFrom: '#5B1226',
    heroTo: '#2E0D1B',
    badgeBg: '#E11D48',
    badgeText: '#FFF1F2',
    monogram: 'PH',
    archetype: 'Pitching',
    ballpark: 'Philadelphia Park',
    marketTier: 'Large',
    salaryBudget: 192,
    startingCash: 36,
    baseCapacity: 44000,
  },
  {
    id: 'mag',
    city: 'Washington',
    mascot: 'Swans',
    code: 'WSH',
    league: 'East',
    division: 'North',
    primaryColor: '#3B5998',
    secondaryColor: '#FB923C',
    accentColor: '#93C5FD',
    heroFrom: '#203659',
    heroTo: '#152038',
    badgeBg: '#3B82F6',
    badgeText: '#F8FAFC',
    monogram: 'DC',
    archetype: 'Small-Ball',
    ballpark: 'Veranda Grounds',
    marketTier: 'Mid',
    salaryBudget: 142,
    startingCash: 26,
    baseCapacity: 39000,
  },
  {
    id: 'slt',
    city: 'Miami',
    mascot: 'Crabs',
    code: 'MIA',
    league: 'East',
    division: 'North',
    primaryColor: '#0E7490',
    secondaryColor: '#FB7185',
    accentColor: '#22D3EE',
    heroFrom: '#103D4C',
    heroTo: '#0D2430',
    badgeBg: '#0891B2',
    badgeText: '#ECFEFF',
    monogram: 'MI',
    archetype: 'Balanced',
    ballpark: 'Tidewater Yard',
    marketTier: 'Small',
    salaryBudget: 108,
    startingCash: 20,
    baseCapacity: 35500,
  },

  // East League Central
  {
    id: 'fnd',
    city: 'Pittsburgh',
    mascot: 'Hammers',
    code: 'PIT',
    league: 'East',
    division: 'Central',
    primaryColor: '#D97706',
    secondaryColor: '#FDE047',
    accentColor: '#FBBF24',
    heroFrom: '#4A310E',
    heroTo: '#241B10',
    badgeBg: '#F59E0B',
    badgeText: '#0A1118',
    monogram: 'PT',
    archetype: 'Slugging',
    ballpark: 'Anvil Stadium',
    marketTier: 'Mid',
    salaryBudget: 148,
    startingCash: 27,
    baseCapacity: 40000,
  },
  {
    id: 'prs',
    city: 'Milwaukee',
    mascot: 'Stags',
    code: 'MIL',
    league: 'East',
    division: 'Central',
    primaryColor: '#4D7C0F',
    secondaryColor: '#FACC15',
    accentColor: '#A3E635',
    heroFrom: '#294010',
    heroTo: '#16240F',
    badgeBg: '#65A30D',
    badgeText: '#F7FEE7',
    monogram: 'ML',
    archetype: 'Small-Ball',
    ballpark: 'Meadowview Diamond',
    marketTier: 'Small',
    salaryBudget: 102,
    startingCash: 19,
    baseCapacity: 34500,
  },
  {
    id: 'rvb',
    city: 'St. Louis',
    mascot: 'Barges',
    code: 'STL',
    league: 'East',
    division: 'Central',
    primaryColor: '#B91C1C',
    secondaryColor: '#FDE68A',
    accentColor: '#F87171',
    heroFrom: '#581519',
    heroTo: '#2B1016',
    badgeBg: '#DC2626',
    badgeText: '#FEF2F2',
    monogram: 'SL',
    archetype: 'Pitching',
    ballpark: 'Levee Commons',
    marketTier: 'Mid',
    salaryBudget: 158,
    startingCash: 30,
    baseCapacity: 41500,
  },
  {
    id: 'lim',
    city: 'Cincinnati',
    mascot: 'Foxes',
    code: 'CIN',
    league: 'East',
    division: 'Central',
    primaryColor: '#C2410C',
    secondaryColor: '#FDBA74',
    accentColor: '#FB923C',
    heroFrom: '#5A240E',
    heroTo: '#2C1510',
    badgeBg: '#EA580C',
    badgeText: '#FFF7ED',
    monogram: 'CI',
    archetype: 'Balanced',
    ballpark: 'Quarry Field',
    marketTier: 'Small',
    salaryBudget: 112,
    startingCash: 21,
    baseCapacity: 36000,
  },
  {
    id: 'hrt',
    city: 'Chicago',
    mascot: 'Millers',
    code: 'CHE',
    league: 'East',
    division: 'Central',
    primaryColor: '#1E40AF',
    secondaryColor: '#FACC15',
    accentColor: '#FCD34D',
    heroFrom: '#1A2D5A',
    heroTo: '#111B36',
    badgeBg: '#1D4ED8',
    badgeText: '#FEF9C3',
    monogram: 'CH',
    archetype: 'Slugging',
    ballpark: 'Grainbelt Park',
    marketTier: 'Large',
    salaryBudget: 188,
    startingCash: 35,
    baseCapacity: 43500,
  },

  // East League South
  {
    id: 'cyn',
    city: 'Phoenix',
    mascot: 'Hawks',
    code: 'PHX',
    league: 'East',
    division: 'South',
    primaryColor: '#9F1239',
    secondaryColor: '#F59E0B',
    accentColor: '#FDA4AF',
    heroFrom: '#541A24',
    heroTo: '#2A111A',
    badgeBg: '#BE123C',
    badgeText: '#FFF1F2',
    monogram: 'PX',
    archetype: 'Slugging',
    ballpark: 'Redrock Bowl',
    marketTier: 'Mid',
    salaryBudget: 145,
    startingCash: 26,
    baseCapacity: 41000,
  },
  {
    id: 'ced',
    city: 'San Diego',
    mascot: 'Pines',
    code: 'SD',
    league: 'East',
    division: 'South',
    primaryColor: '#15803D',
    secondaryColor: '#BEF264',
    accentColor: '#4ADE80',
    heroFrom: '#133E26',
    heroTo: '#0D231B',
    badgeBg: '#16A34A',
    badgeText: '#F0FDF4',
    monogram: 'SD',
    archetype: 'Pitching',
    ballpark: 'San Diego Commons',
    marketTier: 'Small',
    salaryBudget: 115,
    startingCash: 22,
    baseCapacity: 36500,
  },
  {
    id: 'rdw',
    city: 'San Francisco',
    mascot: 'Bears',
    code: 'SF',
    league: 'East',
    division: 'South',
    primaryColor: '#92400E',
    secondaryColor: '#FBBF24',
    accentColor: '#F59E0B',
    heroFrom: '#4A2511',
    heroTo: '#23140E',
    badgeBg: '#B45309',
    badgeText: '#FEF3C7',
    monogram: 'SF',
    archetype: 'Balanced',
    ballpark: 'Sequoia Grounds',
    marketTier: 'Large',
    salaryBudget: 196,
    startingCash: 38,
    baseCapacity: 44500,
  },
  {
    id: 'mes',
    city: 'Denver',
    mascot: 'Scorpions',
    code: 'DEN',
    league: 'East',
    division: 'South',
    primaryColor: '#7E22CE',
    secondaryColor: '#F97316',
    accentColor: '#C084FC',
    heroFrom: '#3D195E',
    heroTo: '#211235',
    badgeBg: '#9333EA',
    badgeText: '#FAF5FF',
    monogram: 'DN',
    archetype: 'Small-Ball',
    ballpark: 'Sundial Park',
    marketTier: 'Small',
    salaryBudget: 98,
    startingCash: 18,
    baseCapacity: 34500,
  },
  {
    id: 'pac',
    city: 'Los Angeles',
    mascot: 'Otters',
    code: 'LA',
    league: 'East',
    division: 'South',
    primaryColor: '#0369A1',
    secondaryColor: '#F59E0B',
    accentColor: '#38BDF8',
    heroFrom: '#0C3B59',
    heroTo: '#0A2236',
    badgeBg: '#0284C7',
    badgeText: '#F0F9FF',
    monogram: 'LA',
    archetype: 'Pitching',
    ballpark: 'Breakwater Field',
    marketTier: 'Large',
    salaryBudget: 204,
    startingCash: 40,
    baseCapacity: 45500,
  },

  // West League North
  {
    id: 'grn',
    city: 'Boston',
    mascot: 'Peaks',
    code: 'BOS',
    league: 'West',
    division: 'North',
    primaryColor: '#475569',
    secondaryColor: '#6EE7B7',
    accentColor: '#94A3B8',
    heroFrom: '#243445',
    heroTo: '#141E2B',
    badgeBg: '#64748B',
    badgeText: '#F8FAFC',
    monogram: 'BO',
    archetype: 'Pitching',
    ballpark: 'Boston Field',
    marketTier: 'Large',
    salaryBudget: 198,
    startingCash: 38,
    baseCapacity: 44000,
  },
  {
    id: 'shp',
    city: 'New York',
    mascot: 'Clippers',
    code: 'NYW',
    league: 'West',
    division: 'North',
    primaryColor: '#1E3A8A',
    secondaryColor: '#E2B478',
    accentColor: '#818CF8',
    heroFrom: '#192954',
    heroTo: '#0E1730',
    badgeBg: '#3730A3',
    badgeText: '#EEF2FF',
    monogram: 'NY',
    archetype: 'Slugging',
    ballpark: 'Drydock Stadium',
    marketTier: 'Large',
    salaryBudget: 206,
    startingCash: 41,
    baseCapacity: 45500,
  },
  {
    id: 'lht',
    city: 'Baltimore',
    mascot: 'Gulls',
    code: 'BAL',
    league: 'West',
    division: 'North',
    primaryColor: '#0F766E',
    secondaryColor: '#FB7185',
    accentColor: '#F97316',
    heroFrom: '#163D49',
    heroTo: '#0D212D',
    badgeBg: '#EA580C',
    badgeText: '#FFF7ED',
    monogram: 'BA',
    archetype: 'Balanced',
    ballpark: 'Beacon Point',
    marketTier: 'Mid',
    salaryBudget: 146,
    startingCash: 27,
    baseCapacity: 39500,
  },
  {
    id: 'cob',
    city: 'Tampa',
    mascot: 'Terriers',
    code: 'TB',
    league: 'West',
    division: 'North',
    primaryColor: '#A16207',
    secondaryColor: '#FDE68A',
    accentColor: '#FACC15',
    heroFrom: '#4A3412',
    heroTo: '#241B10',
    badgeBg: '#CA8A04',
    badgeText: '#0A1118',
    monogram: 'TB',
    archetype: 'Small-Ball',
    ballpark: 'Lantern Yard',
    marketTier: 'Small',
    salaryBudget: 105,
    startingCash: 20,
    baseCapacity: 35000,
  },
  {
    id: 'irn',
    city: 'Toronto',
    mascot: 'Ravens',
    code: 'TOR',
    league: 'West',
    division: 'North',
    primaryColor: '#6D28D9',
    secondaryColor: '#F472B6',
    accentColor: '#A78BFA',
    heroFrom: '#341D5C',
    heroTo: '#1C1333',
    badgeBg: '#7C3AED',
    badgeText: '#F5F3FF',
    monogram: 'TO',
    archetype: 'Slugging',
    ballpark: 'Span Field',
    marketTier: 'Mid',
    salaryBudget: 155,
    startingCash: 29,
    baseCapacity: 41000,
  },

  // West League Central
  {
    id: 'bay',
    city: 'Kansas City',
    mascot: 'Herons',
    code: 'KC',
    league: 'West',
    division: 'Central',
    primaryColor: '#047857',
    secondaryColor: '#FB923C',
    accentColor: '#34D399',
    heroFrom: '#104031',
    heroTo: '#0B2420',
    badgeBg: '#059669',
    badgeText: '#ECFDF5',
    monogram: 'KC',
    archetype: 'Small-Ball',
    ballpark: 'Cypress Commons',
    marketTier: 'Small',
    salaryBudget: 100,
    startingCash: 19,
    baseCapacity: 35000,
  },
  {
    id: 'gtl',
    city: 'Chicago',
    mascot: 'Loons',
    code: 'CHW',
    league: 'West',
    division: 'Central',
    primaryColor: '#0284C7',
    secondaryColor: '#7DD3FC',
    accentColor: '#38BDF8',
    heroFrom: '#0F3854',
    heroTo: '#0B1F33',
    badgeBg: '#0EA5E9',
    badgeText: '#0A1118',
    monogram: 'CH',
    archetype: 'Pitching',
    ballpark: 'Northshore Park',
    marketTier: 'Mid',
    salaryBudget: 138,
    startingCash: 25,
    baseCapacity: 38500,
  },
  {
    id: 'stk',
    city: 'Detroit',
    mascot: 'Bulls',
    code: 'DET',
    league: 'West',
    division: 'Central',
    primaryColor: '#991B1B',
    secondaryColor: '#FDE68A',
    accentColor: '#EF4444',
    heroFrom: '#541216',
    heroTo: '#290D12',
    badgeBg: '#B91C1C',
    badgeText: '#FEF2F2',
    monogram: 'DT',
    archetype: 'Slugging',
    ballpark: 'Railhead Arena',
    marketTier: 'Large',
    salaryBudget: 184,
    startingCash: 34,
    baseCapacity: 43000,
  },
  {
    id: 'tmb',
    city: 'Cleveland',
    mascot: 'Wolves',
    code: 'CLE',
    league: 'West',
    division: 'Central',
    primaryColor: '#334155',
    secondaryColor: '#38BDF8',
    accentColor: '#5EEAD4',
    heroFrom: '#1D3338',
    heroTo: '#111F26',
    badgeBg: '#0F766E',
    badgeText: '#F0FDFA',
    monogram: 'CL',
    archetype: 'Balanced',
    ballpark: 'Pinecrest Yard',
    marketTier: 'Mid',
    salaryBudget: 140,
    startingCash: 25,
    baseCapacity: 39000,
  },
  {
    id: 'crn',
    city: 'Minneapolis',
    mascot: 'Cranes',
    code: 'MIN',
    league: 'West',
    division: 'Central',
    primaryColor: '#3F6212',
    secondaryColor: '#FBBF24',
    accentColor: '#BEF264',
    heroFrom: '#2F3D14',
    heroTo: '#1A2411',
    badgeBg: '#84CC16',
    badgeText: '#0A1118',
    monogram: 'MN',
    archetype: 'Small-Ball',
    ballpark: 'Harvest Field',
    marketTier: 'Small',
    salaryBudget: 95,
    startingCash: 18,
    baseCapacity: 34000,
  },

  // West League South
  {
    id: 'sum',
    city: 'Anaheim',
    mascot: 'Owls',
    code: 'ANA',
    league: 'West',
    division: 'South',
    primaryColor: '#E11D48',
    secondaryColor: '#94A3B8',
    accentColor: '#FB7185',
    heroFrom: '#3B182E',
    heroTo: '#191426',
    badgeBg: '#F43F5E',
    badgeText: '#FFF1F2',
    monogram: 'AN',
    archetype: 'Pitching',
    ballpark: 'Highline Field',
    marketTier: 'Mid',
    salaryBudget: 150,
    startingCash: 28,
    baseCapacity: 40500,
  },
  {
    id: 'dsr',
    city: 'Sacramento',
    mascot: 'Coyotes',
    code: 'SAC',
    league: 'West',
    division: 'South',
    primaryColor: '#B45309',
    secondaryColor: '#FDBA74',
    accentColor: '#FDBA74',
    heroFrom: '#542D14',
    heroTo: '#291810',
    badgeBg: '#D97706',
    badgeText: '#FFFBEB',
    monogram: 'SA',
    archetype: 'Small-Ball',
    ballpark: 'Arroyo Park',
    marketTier: 'Small',
    salaryBudget: 104,
    startingCash: 20,
    baseCapacity: 35500,
  },
  {
    id: 'csc',
    city: 'Seattle',
    mascot: 'Salmon',
    code: 'SEA',
    league: 'West',
    division: 'South',
    primaryColor: '#0D9488',
    secondaryColor: '#FB923C',
    accentColor: '#2DD4BF',
    heroFrom: '#0E4246',
    heroTo: '#0B242B',
    badgeBg: '#14B8A6',
    badgeText: '#0A1118',
    monogram: 'SE',
    archetype: 'Balanced',
    ballpark: 'Rapids Stadium',
    marketTier: 'Mid',
    salaryBudget: 160,
    startingCash: 30,
    baseCapacity: 41500,
  },
  {
    id: 'gld',
    city: 'Houston',
    mascot: 'Miners',
    code: 'HOU',
    league: 'West',
    division: 'South',
    primaryColor: '#B45309',
    secondaryColor: '#FDE047',
    accentColor: '#FCD34D',
    heroFrom: '#4C3311',
    heroTo: '#241A0F',
    badgeBg: '#EAB308',
    badgeText: '#0A1118',
    monogram: 'HO',
    archetype: 'Slugging',
    ballpark: 'Lode Star Park',
    marketTier: 'Large',
    salaryBudget: 182,
    startingCash: 34,
    baseCapacity: 43000,
  },
  {
    id: 'rnr',
    city: 'Arlington',
    mascot: 'Elks',
    code: 'ARL',
    league: 'West',
    division: 'South',
    primaryColor: '#166534',
    secondaryColor: '#4ADE80',
    accentColor: '#4ADE80',
    heroFrom: '#133B22',
    heroTo: '#0B2118',
    badgeBg: '#22C55E',
    badgeText: '#0A1118',
    monogram: 'AR',
    archetype: 'Pitching',
    ballpark: 'Glacier View Field',
    marketTier: 'Mid',
    salaryBudget: 144,
    startingCash: 26,
    baseCapacity: 40000,
  },
];

// ============================================================================
// NORMALIZED 30-BALLPARK HR & BABIP PARK FACTORS TABLE
// ============================================================================
// Raw park profiles span HR [0.90, 1.12] and BABIP [0.97, 1.03] across all 30
// PLB ballparks and are normalized ONCE at module definition time so the exact
// 30-park arithmetic average is 1.0 for both HR and BABIP.
// `parkEffects` is NEVER baked into this table or into `team.parkFactors`.

const RAW_BALLPARK_PARK_FACTORS: Readonly<Record<string, ParkFactors>> = {
  'Atlanta Park': {hr: 1.03, babip: 1.008},
  'Grand Depot Field': {hr: 1.08, babip: 1.004},
  'Philadelphia Park': {hr: 1.07, babip: 1.01},
  'Veranda Grounds': {hr: 1.0, babip: 1.0},
  'Tidewater Yard': {hr: 0.92, babip: 0.98},
  'Anvil Stadium': {hr: 0.93, babip: 0.986},
  'Meadowview Diamond': {hr: 1.02, babip: 0.992},
  'Levee Commons': {hr: 0.94, babip: 0.99},
  'Quarry Field': {hr: 1.1, babip: 1.012},
  'Grainbelt Park': {hr: 1.04, babip: 1.01},
  'Redrock Bowl': {hr: 1.06, babip: 1.022},
  'San Diego Commons': {hr: 0.92, babip: 0.978},
  'Sequoia Grounds': {hr: 0.9, babip: 0.97},
  'Sundial Park': {hr: 1.12, babip: 1.03},
  'Breakwater Field': {hr: 0.99, babip: 0.988},
  'Boston Field': {hr: 0.97, babip: 1.026},
  'Drydock Stadium': {hr: 1.07, babip: 0.992},
  'Beacon Point': {hr: 0.98, babip: 0.996},
  'Lantern Yard': {hr: 0.95, babip: 0.986},
  'Span Field': {hr: 1.05, babip: 1.008},
  'Cypress Commons': {hr: 0.93, babip: 1.018},
  'Northshore Park': {hr: 1.03, babip: 0.99},
  'Railhead Arena': {hr: 0.93, babip: 1.008},
  'Pinecrest Yard': {hr: 0.97, babip: 0.992},
  'Harvest Field': {hr: 0.98, babip: 1.002},
  'Highline Field': {hr: 1.03, babip: 1.002},
  'Arroyo Park': {hr: 1.01, babip: 1.014},
  'Rapids Stadium': {hr: 0.91, babip: 0.974},
  'Lode Star Park': {hr: 1.05, babip: 1.006},
  'Glacier View Field': {hr: 1.02, babip: 1.006},
};

function buildNormalizedBallparkFactorsTable(
  raw: Readonly<Record<string, ParkFactors>>,
): Readonly<Record<string, Readonly<ParkFactors>>> {
  const entries = Object.entries(raw);
  const count = entries.length;
  if (count === 0) return Object.freeze({});

  const avgHr = entries.reduce((sum, [, f]) => sum + f.hr, 0) / count;
  const avgBabip = entries.reduce((sum, [, f]) => sum + f.babip, 0) / count;
  const needsHrScale = Math.abs(avgHr - 1.0) > 1e-12;
  const needsBabipScale = Math.abs(avgBabip - 1.0) > 1e-12;

  const work: Record<string, ParkFactors> = {};
  for (const [name, f] of entries) {
    work[name] = {
      hr: needsHrScale && avgHr > 0 ? f.hr / avgHr : f.hr,
      babip: needsBabipScale && avgBabip > 0 ? f.babip / avgBabip : f.babip,
    };
  }

  // Absorb any sub-epsilon IEEE-754 summation residual into the neutral center park
  const hrResidual =
    Object.values(work).reduce((sum, f) => sum + f.hr, 0) - count;
  const babipResidual =
    Object.values(work).reduce((sum, f) => sum + f.babip, 0) - count;
  const anchorKey = work['Veranda Grounds'] ? 'Veranda Grounds' : entries[0][0];
  if (Math.abs(hrResidual) > 0 && Math.abs(hrResidual) < 1e-9) {
    work[anchorKey].hr -= hrResidual;
  }
  if (Math.abs(babipResidual) > 0 && Math.abs(babipResidual) < 1e-9) {
    work[anchorKey].babip -= babipResidual;
  }

  const frozen: Record<string, Readonly<ParkFactors>> = {};
  for (const [name, f] of Object.entries(work)) {
    frozen[name] = Object.freeze({hr: f.hr, babip: f.babip});
  }
  return Object.freeze(frozen);
}

export const BALLPARK_PARK_FACTORS: Readonly<
  Record<string, Readonly<ParkFactors>>
> = buildNormalizedBallparkFactorsTable(RAW_BALLPARK_PARK_FACTORS);

/**
 * Looks up a fresh `{ hr, babip }` copy of the normalized (pre-`parkEffects`)
 * park factors for a given PLB ballpark name, or `{ hr: 1.0, babip: 1.0 }` if not found.
 */
export function lookupBallparkFactors(
  ballparkName?: string | null,
): ParkFactors {
  if (typeof ballparkName === 'string') {
    const trimmed = ballparkName.trim();
    const found = BALLPARK_PARK_FACTORS[trimmed];
    if (found) {
      return {hr: found.hr, babip: found.babip};
    }
  }
  return {hr: 1.0, babip: 1.0};
}

/**
 * Applies the runtime `parkEffects` config multiplier to a park's normalized
 * `{ hr, babip }` factors at PA-evaluation time ONLY.
 */
export function getEffectiveParkFactors(
  factors?: ParkFactors | null,
  parkEffects: number = 1.0,
): ParkFactors {
  const hr =
    typeof factors?.hr === 'number' && Number.isFinite(factors.hr)
      ? factors.hr
      : 1.0;
  const babip =
    typeof factors?.babip === 'number' && Number.isFinite(factors.babip)
      ? factors.babip
      : 1.0;
  const scale =
    typeof parkEffects === 'number' && Number.isFinite(parkEffects)
      ? Math.max(0, parkEffects)
      : 1.0;
  return {
    hr: 1 + (hr - 1) * scale,
    babip: 1 + (babip - 1) * scale,
  };
}

const BLUEPRINT_BY_ID = new Map<string, FranchiseBlueprint>(
  FRANCHISE_BLUEPRINTS.map((bp) => [bp.id, bp]),
);

export function getFranchiseBlueprintById(
  teamId?: string,
): FranchiseBlueprint | undefined {
  if (!teamId) return undefined;
  return BLUEPRINT_BY_ID.get(teamId);
}

const DEFAULT_TEAM_PALETTE: TeamColorPalette = {
  primaryColor: '#0F766E',
  secondaryColor: '#F59E0B',
  accentColor: '#2DD4BF',
  heroFrom: '#0F3D3E',
  heroTo: '#0A2530',
  badgeBg: '#0D9488',
  badgeText: '#F0FDFA',
  monogram: 'DL',
};

export function getTeamPaletteById(teamId?: string): TeamColorPalette {
  if (!teamId) return DEFAULT_TEAM_PALETTE;
  if (teamId === 'as_east' || teamId === 'as_nl') {
    return {
      primaryColor: '#1D4ED8',
      secondaryColor: '#F59E0B',
      accentColor: '#60A5FA',
      heroFrom: '#172E5C',
      heroTo: '#0F1B38',
      badgeBg: '#2563EB',
      badgeText: '#EFF6FF',
      monogram: 'EL',
    };
  }
  if (teamId === 'as_west' || teamId === 'as_al') {
    return {
      primaryColor: '#BE123C',
      secondaryColor: '#F59E0B',
      accentColor: '#FB7185',
      heroFrom: '#581523',
      heroTo: '#2A0F18',
      badgeBg: '#E11D48',
      badgeText: '#FFF1F2',
      monogram: 'WL',
    };
  }
  const bp = BLUEPRINT_BY_ID.get(teamId);
  if (!bp) return DEFAULT_TEAM_PALETTE;
  return {
    primaryColor: bp.primaryColor,
    secondaryColor: bp.secondaryColor,
    accentColor: bp.accentColor,
    heroFrom: bp.heroFrom,
    heroTo: bp.heroTo,
    badgeBg: bp.badgeBg,
    badgeText: bp.badgeText,
    monogram: bp.monogram,
  };
}

export function resolveTeamPalette(
  team?: {
    id?: string;
    city?: string;
    code?: string;
    primaryColor?: string;
    secondaryColor?: string;
    accentColor?: string;
    heroFrom?: string;
    heroTo?: string;
    badgeBg?: string;
    badgeText?: string;
    monogram?: string;
  } | null,
): TeamColorPalette {
  const bp = getTeamPaletteById(team?.id);
  const badgeBg = team?.badgeBg || bp.badgeBg || team?.primaryColor || '#0D9488';
  return {
    primaryColor: team?.primaryColor || bp.primaryColor,
    secondaryColor: team?.secondaryColor || bp.secondaryColor,
    accentColor: team?.accentColor || bp.accentColor,
    heroFrom: team?.heroFrom || bp.heroFrom,
    heroTo: team?.heroTo || bp.heroTo,
    badgeBg,
    badgeText: team?.badgeText || getContrastText(badgeBg),
    monogram:
      team?.monogram ||
      bp.monogram ||
      team?.city?.slice(0, 1).toUpperCase() ||
      team?.code?.slice(0, 2) ||
      'DL',
  };
}

export const FIRST_NAMES = [
  'Aaron', 'Adrian', 'Alec', 'Andre', 'Ben', 'Blake', 'Brandon', 'Caleb',
  'Cameron', 'Carlos', 'Carter', 'Chase', 'Cole', 'Connor', 'Dante', 'David',
  'Derek', 'Devin', 'Diego', 'Dominic', 'Dylan', 'Eli', 'Elijah', 'Emilio',
  'Ethan', 'Evan', 'Felix', 'Gabriel', 'Gavin', 'Grant', 'Hector', 'Henry',
  'Hunter', 'Ian', 'Isaac', 'Ivan', 'Jack', 'Jackson', 'Jalen', 'Jared',
  'Javier', 'Jesse', 'Joel', 'Jonah', 'Jordan', 'Jose', 'Julian', 'Justin',
  'Kaleb', 'Kenji', 'Kevin', 'Kyle', 'Landon', 'Leo', 'Liam', 'Logan',
  'Lucas', 'Luis', 'Malik', 'Marco', 'Marcus', 'Mateo', 'Max', 'Miles',
  'Nathan', 'Nico', 'Noah', 'Nolan', 'Omar', 'Oscar', 'Owen', 'Parker',
  'Pedro', 'Quinn', 'Rafael', 'Ramon', 'Reid', 'Roman', 'Rowan', 'Ryan',
  'Sam', 'Santiago', 'Sean', 'Seth', 'Shane', 'Simon', 'Spencer', 'Tanner',
  'Theo', 'Tomas', 'Travis', 'Trent', 'Trevor', 'Tyler', 'Victor', 'Wesley',
  'Will', 'Wyatt', 'Xavier', 'Zach',
];

export const LAST_NAMES = [
  'Acosta', 'Adams', 'Aguilar', 'Alvarez', 'Andersen', 'Barker', 'Barnes',
  'Bauer', 'Bell', 'Bennett', 'Black', 'Bowen', 'Boyd', 'Brooks', 'Bryant',
  'Burgess', 'Burns', 'Cabrera', 'Caldwell', 'Campos', 'Carlson', 'Carroll',
  'Castillo', 'Castro', 'Chambers', 'Chapman', 'Chavez', 'Chen', 'Clarke',
  'Coleman', 'Collins', 'Cook', 'Cooper', 'Cortez', 'Crawford', 'Cross',
  'Cruz', 'Daniels', 'Davenport', 'Dawson', 'Delgado', 'Diaz', 'Dixon',
  'Douglas', 'Doyle', 'Duncan', 'Dunn', 'Edwards', 'Elliott', 'Ellis',
  'Espinoza', 'Estrada', 'Evans', 'Farrell', 'Fields', 'Figueroa', 'Fisher',
  'Fleming', 'Fletcher', 'Flores', 'Ford', 'Foster', 'Fowler', 'Franco',
  'Franklin', 'Frazier', 'Freeman', 'Fuentes', 'Gaines', 'Gallagher', 'Garcia',
  'Garner', 'Garrett', 'Garza', 'Gibson', 'Gilbert', 'Gomez', 'Gonzales',
  'Goodwin', 'Gordon', 'Graham', 'Grant', 'Graves', 'Gray', 'Green', 'Greene',
  'Griffin', 'Guerrero', 'Guzman', 'Hale', 'Hall', 'Hamilton', 'Hammond',
  'Hampton', 'Hansen', 'Hanson', 'Hardy', 'Harper', 'Harrington', 'Harris',
  'Harrison', 'Hart', 'Harvey', 'Hawkins', 'Hayes', 'Haynes', 'Henderson',
  'Henry', 'Hernandez', 'Herrera', 'Hicks', 'Higgins', 'Hill', 'Hines',
  'Hoffman', 'Holland', 'Holloway', 'Holmes', 'Holt', 'Hopkins', 'Horton',
  'Howard', 'Howell', 'Hubbard', 'Hudson', 'Huff', 'Hughes', 'Hunt', 'Hunter',
  'Ingram', 'Ito', 'Jackson', 'Jacobs', 'James', 'Jenkins', 'Jennings',
  'Jensen', 'Jimenez', 'Johnson', 'Johnston', 'Jones', 'Jordan', 'Keller',
  'Kelley', 'Kelly', 'Kennedy', 'Kim', 'King', 'Knight', 'Kramer', 'Lambert',
  'Lane', 'Larson', 'Lawrence', 'Lawson', 'Le', 'Lee', 'Leonard', 'Lewis',
  'Lin', 'Little', 'Lloyd', 'Logan', 'Long', 'Lopez', 'Love', 'Lowe', 'Lucas',
  'Luna', 'Lynch', 'Lyons', 'Mack', 'Maldonado', 'Malone', 'Mann', 'Manning',
  'Marsh', 'Marshall', 'Martin', 'Martinez', 'Mason', 'Massey', 'Matthews',
  'Maxwell', 'May', 'McBride', 'McCarthy', 'McCoy', 'McDonald', 'McGee',
  'McKinney', 'McLaughlin', 'Medina', 'Mejia', 'Mendez', 'Mendoza', 'Meyer',
  'Miles', 'Miller', 'Mills', 'Miranda', 'Mitchell', 'Molina', 'Monroe',
  'Montgomery', 'Montoya', 'Moody', 'Moon', 'Moore', 'Morales', 'Moran',
  'Moreno', 'Morgan', 'Morris', 'Morrison', 'Morrow', 'Morton', 'Moss',
  'Mueller', 'Mullins', 'Munoz', 'Murphy', 'Murray', 'Myers', 'Nakamura',
  'Nash', 'Navarro', 'Neal', 'Nelson', 'Newman', 'Newton', 'Nguyen', 'Nichols',
  'Norman', 'Norris', 'Norton', 'Nunez', 'Ochoa', 'Oliver', 'Olsen', 'Olson',
  'Ortega', 'Ortiz', 'Osborne', 'Owen', 'Owens', 'Pacheco', 'Padilla', 'Page',
  'Palmer', 'Park', 'Parker', 'Parks', 'Parsons', 'Patel', 'Patrick',
  'Patterson', 'Patton', 'Paul', 'Payne', 'Pearson', 'Pena', 'Perez',
  'Perkins', 'Perry', 'Peters', 'Peterson', 'Pham', 'Phelps', 'Phillips',
  'Pierce', 'Pittman', 'Pitts', 'Poole', 'Pope', 'Porter', 'Potter', 'Powell',
  'Powers', 'Pratt', 'Preston', 'Price', 'Prince', 'Pruitt', 'Pugh', 'Quinn',
  'Ramirez', 'Ramos', 'Ramsey', 'Randall', 'Rangel', 'Ray', 'Reed', 'Reese',
  'Reeves', 'Reid', 'Reyes', 'Reynolds', 'Rhodes', 'Rice', 'Rich', 'Richards',
  'Richardson', 'Riley', 'Rios', 'Rivas', 'Rivera', 'Robbins', 'Roberson',
  'Roberts', 'Robertson', 'Robinson', 'Robles', 'Rocha', 'Rodgers',
  'Rodriguez', 'Rogers', 'Rojas', 'Roman', 'Romero', 'Rosales', 'Rosario',
  'Rose', 'Ross', 'Roth', 'Rowe', 'Rowland', 'Roy', 'Rubio', 'Ruiz', 'Rush',
  'Russell', 'Russo', 'Ryan', 'Salas', 'Salazar', 'Salinas', 'Sampson',
  'Sanchez', 'Sanders', 'Sandoval', 'Sanford', 'Santana', 'Santiago', 'Santos',
  'Sato', 'Saunders', 'Savage', 'Sawyer', 'Schmidt', 'Schneider', 'Schroeder',
  'Schultz', 'Schwartz', 'Scott', 'Sellers', 'Serrano', 'Sexton', 'Shaffer',
  'Shannon', 'Sharp', 'Shaw', 'Shelton', 'Shepard', 'Shepherd', 'Sherman',
  'Shields', 'Short', 'Silva', 'Simmons', 'Simon', 'Simpson', 'Sims',
  'Singleton', 'Skinner', 'Slater', 'Sloan', 'Small', 'Smith', 'Snow',
  'Snyder', 'Solis', 'Solomon', 'Soto', 'Sparks', 'Spears', 'Spence',
  'Spencer', 'Stafford', 'Stanley', 'Stanton', 'Stark', 'Steele', 'Stein',
  'Stephens', 'Stephenson', 'Stevens', 'Stevenson', 'Stewart', 'Stokes',
  'Stone', 'Stout', 'Strickland', 'Strong', 'Stuart', 'Suarez', 'Sullivan',
  'Summers', 'Sutton', 'Swanson', 'Sweeney', 'Sweet', 'Sykes', 'Takahashi',
  'Talley', 'Tanaka', 'Tanner', 'Tapia', 'Tate', 'Taylor', 'Terrell', 'Terry',
  'Thomas', 'Thompson', 'Thornton', 'Todd', 'Torres', 'Townsend', 'Tran',
  'Travis', 'Trevino', 'Trujillo', 'Tucker', 'Turner', 'Tyler', 'Tyson',
  'Underwood', 'Valdez', 'Valencia', 'Valentine', 'Valenzuela', 'Vance',
  'Vargas', 'Vasquez', 'Vaughan', 'Vaughn', 'Vazquez', 'Vega', 'Velasquez',
  'Velazquez', 'Velez', 'Villa', 'Villanueva', 'Villarreal', 'Villegas',
  'Vincent', 'Wade', 'Wagner', 'Walker', 'Wall', 'Wallace', 'Waller', 'Walls',
  'Walsh', 'Walter', 'Walters', 'Walton', 'Wang', 'Ward', 'Ware', 'Warner',
  'Warren', 'Washington', 'Waters', 'Watkins', 'Watson', 'Watts', 'Weaver',
  'Webb', 'Weber', 'Webster', 'Weeks', 'Weiss', 'Welch', 'Wells', 'West',
  'Wheeler', 'Whitaker', 'White', 'Whitehead', 'Whitfield', 'Whitley',
  'Whitney', 'Wiggins', 'Wilcox', 'Wilder', 'Wiley', 'Wilkerson', 'Wilkins',
  'Wilkinson', 'William', 'Williams', 'Williamson', 'Willis', 'Wilson',
  'Winters', 'Wise', 'Witt', 'Wolf', 'Wolfe', 'Wong', 'Wood', 'Woodard',
  'Woods', 'Woodward', 'Wooten', 'Workman', 'Wright', 'Wu', 'Wyatt', 'Wynn',
  'Yang', 'Yates', 'York', 'Young', 'Zamora', 'Zavala', 'Zhang', 'Zimmerman',
  'Zuniga',
];
