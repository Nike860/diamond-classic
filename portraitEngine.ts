import type {
  PlayerEthnicity,
  Position,
  StaffRole,
} from '../baseballTypes';

// ============================================================================
// DETERMINISTIC HIGH-AVALANCHE HASHING & PRNG (FNV-1a + SplitMix32)
// ============================================================================

export function fnv1a32(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mix32(x: number): number {
  let z = (x + 0x9e3779b9) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  return (z ^ (z >>> 16)) >>> 0;
}

export function createSplitMix32(seed: number): () => number {
  let state = (seed >>> 0) || 0x1a2b3c4d;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return ((z ^ (z >>> 16)) >>> 0) / 4294967296;
  };
}

function pickWeighted<T>(
  rng: () => number,
  items: ReadonlyArray<{value: T; weight: number}>,
): T {
  let total = 0;
  for (const item of items) {
    if (item.weight > 0) total += item.weight;
  }
  if (total <= 0) return items[0].value;
  let roll = rng() * total;
  for (const item of items) {
    if (item.weight <= 0) continue;
    roll -= item.weight;
    if (roll <= 0) return item.value;
  }
  return items[items.length - 1].value;
}

function pickFrom<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length) % list.length];
}

// ============================================================================
// PORTRAIT TRAIT TYPES & PALETTES (ZERO ETHNICITY TEXT ANYWHERE)
// ============================================================================

export type FaceShapeId =
  | 'chiseled'
  | 'broad'
  | 'lean'
  | 'classic'
  | 'square'
  | 'rounded'
  | 'long';

export type BuildSizeId = 'lean' | 'athletic' | 'broad' | 'power';

export type SkinToneId =
  | 'tone_01'
  | 'tone_02'
  | 'tone_03'
  | 'tone_04'
  | 'tone_05'
  | 'tone_06'
  | 'tone_07'
  | 'tone_08'
  | 'tone_09'
  | 'tone_10';

export interface SkinPalette {
  id: SkinToneId;
  base: string;
  highlight: string;
  shadow: string;
  deepShadow: string;
  lip: string;
  blush: string;
}

export const SKIN_PALETTES: readonly SkinPalette[] = [
  {
    id: 'tone_01',
    base: '#F2CCB4',
    highlight: '#FBE2D0',
    shadow: '#D9A78C',
    deepShadow: '#B98167',
    lip: '#B86E61',
    blush: '#E59A84',
  },
  {
    id: 'tone_02',
    base: '#EAC0A1',
    highlight: '#F6D7BF',
    shadow: '#CE9B7A',
    deepShadow: '#AA7658',
    lip: '#AE6657',
    blush: '#DB8E76',
  },
  {
    id: 'tone_03',
    base: '#E2B28A',
    highlight: '#F1CAA8',
    shadow: '#C28E66',
    deepShadow: '#9A6947',
    lip: '#A35E4E',
    blush: '#CF8468',
  },
  {
    id: 'tone_04',
    base: '#D9A477',
    highlight: '#E9BC94',
    shadow: '#B77F54',
    deepShadow: '#8F5E39',
    lip: '#9A5745',
    blush: '#C37B5C',
  },
  {
    id: 'tone_05',
    base: '#C98E62',
    highlight: '#DCA67C',
    shadow: '#A56C43',
    deepShadow: '#7E4D2B',
    lip: '#8C4D3D',
    blush: '#B56B4E',
  },
  {
    id: 'tone_06',
    base: '#B77A4F',
    highlight: '#CD9369',
    shadow: '#935A34',
    deepShadow: '#6D3E20',
    lip: '#7C4335',
    blush: '#A25D42',
  },
  {
    id: 'tone_07',
    base: '#9F643E',
    highlight: '#B77D57',
    shadow: '#7D4828',
    deepShadow: '#5A3118',
    lip: '#6E3B2F',
    blush: '#8D4F37',
  },
  {
    id: 'tone_08',
    base: '#875132',
    highlight: '#A06948',
    shadow: '#67391E',
    deepShadow: '#492511',
    lip: '#5F3228',
    blush: '#7A422E',
  },
  {
    id: 'tone_09',
    base: '#6D3F27',
    highlight: '#87573D',
    shadow: '#502A17',
    deepShadow: '#371A0D',
    lip: '#522B23',
    blush: '#663626',
  },
  {
    id: 'tone_10',
    base: '#54301E',
    highlight: '#6E4632',
    shadow: '#3B1E11',
    deepShadow: '#261209',
    lip: '#44231C',
    blush: '#532B20',
  },
] as const;

const SKIN_BY_ID = new Map<SkinToneId, SkinPalette>(
  SKIN_PALETTES.map((p) => [p.id, p]),
);

export type HairStyleId =
  | 'buzz'
  | 'tight_fade'
  | 'textured_curls'
  | 'high_top'
  | 'locs_braids'
  | 'baseball_flow'
  | 'slicked_back'
  | 'side_part'
  | 'wavy_mop'
  | 'spiky_crop'
  | 'receding_vet'
  | 'clean_bald'
  | 'cropped_afro';

export type HairColorId =
  | 'jet_black'
  | 'espresso'
  | 'chestnut'
  | 'auburn'
  | 'sandy_brown'
  | 'dirty_blonde'
  | 'golden_blonde'
  | 'ash_dark'
  | 'salt_pepper'
  | 'silver_gray'
  | 'frost_white';

export interface HairColorPalette {
  id: HairColorId;
  base: string;
  highlight: string;
  shadow: string;
  streak?: string;
}

export const HAIR_COLORS: Record<HairColorId, HairColorPalette> = {
  jet_black: {
    id: 'jet_black',
    base: '#1B1E26',
    highlight: '#353C4A',
    shadow: '#0D0F14',
  },
  espresso: {
    id: 'espresso',
    base: '#2E1F18',
    highlight: '#4C362B',
    shadow: '#1A110C',
  },
  chestnut: {
    id: 'chestnut',
    base: '#4F2F1E',
    highlight: '#704731',
    shadow: '#311B10',
  },
  auburn: {
    id: 'auburn',
    base: '#7B3C22',
    highlight: '#A25736',
    shadow: '#4E2211',
  },
  sandy_brown: {
    id: 'sandy_brown',
    base: '#715338',
    highlight: '#947353',
    shadow: '#4B3522',
  },
  dirty_blonde: {
    id: 'dirty_blonde',
    base: '#9A7C4A',
    highlight: '#BC9F6A',
    shadow: '#6C532D',
  },
  golden_blonde: {
    id: 'golden_blonde',
    base: '#BA9B5A',
    highlight: '#D9BD7D',
    shadow: '#8A6F38',
  },
  ash_dark: {
    id: 'ash_dark',
    base: '#33363E',
    highlight: '#525764',
    shadow: '#1C1E24',
  },
  salt_pepper: {
    id: 'salt_pepper',
    base: '#4C535E',
    highlight: '#9AA4B2',
    shadow: '#272C34',
    streak: '#CED7E2',
  },
  silver_gray: {
    id: 'silver_gray',
    base: '#8D97A5',
    highlight: '#C2CCD8',
    shadow: '#5D6673',
    streak: '#E4EBF2',
  },
  frost_white: {
    id: 'frost_white',
    base: '#B8C2CE',
    highlight: '#E2E9F0',
    shadow: '#8691A0',
    streak: '#F4F8FC',
  },
};

export type FacialHairId =
  | 'clean'
  | 'stubble'
  | 'chevron_mustache'
  | 'handlebar'
  | 'neat_goatee'
  | 'boxed_beard'
  | 'full_beard'
  | 'scruffy_playoff'
  | 'soul_patch'
  | 'salt_pepper_trim';

export type ExpressionId =
  | 'focused_glare'
  | 'confident_smirk'
  | 'stoic_calm'
  | 'fiery_grit'
  | 'charismatic_grin'
  | 'analytical_stern'
  | 'relaxed_nod';

export type EyeShapeId = 'almond' | 'sharp' | 'open';
export type NoseShapeId = 'narrow' | 'classic' | 'strong' | 'broad';

export type HeadwearId =
  | 'cap_forward'
  | 'cap_backward'
  | 'helmet_left'
  | 'helmet_right'
  | 'visor'
  | 'none';

export type EyeBlackId = 'none' | 'classic_streaks' | 'double_bar';

export type EyewearId =
  | 'none'
  | 'athletic_shades'
  | 'half_rim_glasses'
  | 'classic_glasses'
  | 'round_glasses';

export type NeckAccessoryId = 'none' | 'gold_chain' | 'silver_chain';

export type JerseyPatternId =
  | 'pinstripe'
  | 'raglan'
  | 'solid_piped'
  | 'vest_accent';

export type CoachWardrobeId =
  | 'dugout_pullover'
  | 'zip_jacket'
  | 'exec_blazer'
  | 'team_polo';

export type CoachGearId = 'none' | 'headset' | 'lanyard_whistle' | 'clipboard';

export interface PortraitRecipe {
  masterSeed: number;
  isCoach: boolean;
  ageTier: 'prospect' | 'prime' | 'veteran' | 'senior_coach';
  ageLinesLevel: 0 | 1 | 2 | 3;
  faceShape: FaceShapeId;
  buildSize: BuildSizeId;
  skin: SkinPalette;
  hairStyle: HairStyleId;
  hairColor: HairColorPalette;
  templeGraying: boolean;
  facialHair: FacialHairId;
  facialHairGrayed: boolean;
  expression: ExpressionId;
  eyeShape: EyeShapeId;
  irisColor: string;
  noseShape: NoseShapeId;
  headwear: HeadwearId;
  eyeBlack: EyeBlackId;
  eyewear: EyewearId;
  neckAccessory: NeckAccessoryId;
  jerseyPattern: JerseyPatternId;
  coachWardrobe: CoachWardrobeId;
  coachGear: CoachGearId;
  mirrorFacing: boolean;
  backdropAngle: number;
}

export interface PortraitDerivationInput {
  id?: string;
  name: string;
  age: number;
  ethnicity?: PlayerEthnicity;
  portraitSeed?: number;
  position?: Position;
  isCoach?: boolean;
  staffRole?: StaffRole;
}

const IRIS_COLORS = [
  '#231812',
  '#3A2518',
  '#4F3520',
  '#3D523A',
  '#2E4F6B',
  '#5A4628',
  '#1C191A',
] as const;

const FACE_SHAPES: readonly FaceShapeId[] = [
  'chiseled',
  'broad',
  'lean',
  'classic',
  'square',
  'rounded',
  'long',
];

const EYE_SHAPES: readonly EyeShapeId[] = ['almond', 'sharp', 'open'];
const NOSE_SHAPES: readonly NoseShapeId[] = [
  'narrow',
  'classic',
  'strong',
  'broad',
];
const JERSEY_PATTERNS: readonly JerseyPatternId[] = [
  'pinstripe',
  'raglan',
  'solid_piped',
  'vest_accent',
];

// Natural tonal distribution (purely visual — never rendered as text)
const ETHNICITY_SKIN_WEIGHTS: Record<
  PlayerEthnicity,
  ReadonlyArray<{value: SkinToneId; weight: number}>
> = {
  white: [
    {value: 'tone_01', weight: 32},
    {value: 'tone_02', weight: 34},
    {value: 'tone_03', weight: 24},
    {value: 'tone_04', weight: 10},
  ],
  east_asian: [
    {value: 'tone_01', weight: 20},
    {value: 'tone_02', weight: 34},
    {value: 'tone_03', weight: 32},
    {value: 'tone_04', weight: 14},
  ],
  hispanic: [
    {value: 'tone_03', weight: 18},
    {value: 'tone_04', weight: 30},
    {value: 'tone_05', weight: 28},
    {value: 'tone_06', weight: 18},
    {value: 'tone_07', weight: 6},
  ],
  south_asian: [
    {value: 'tone_05', weight: 22},
    {value: 'tone_06', weight: 32},
    {value: 'tone_07', weight: 28},
    {value: 'tone_08', weight: 18},
  ],
  black: [
    {value: 'tone_06', weight: 10},
    {value: 'tone_07', weight: 22},
    {value: 'tone_08', weight: 28},
    {value: 'tone_09', weight: 24},
    {value: 'tone_10', weight: 16},
  ],
};

const ALL_SKIN_WEIGHTS: ReadonlyArray<{value: SkinToneId; weight: number}> =
  SKIN_PALETTES.map((p) => ({value: p.id, weight: 10}));

export function computePortraitMasterSeed(
  id?: string,
  portraitSeed?: number,
  name?: string,
): number {
  const baseKey = id && id.trim().length > 0 ? id.trim() : (name || 'player');
  const idHash = fnv1a32(baseKey);
  const safeSeed =
    typeof portraitSeed === 'number' && Number.isFinite(portraitSeed)
      ? Math.trunc(portraitSeed) >>> 0
      : 0;
  // Combine idHash and portraitSeed with strong avalanche mixing so sequential
  // IDs or seeds produce completely uncorrelated visual recipes.
  const combined = mix32(idHash ^ mix32(safeSeed * 2654435761));
  return combined || 0x243f6a88;
}

export function derivePortraitRecipe(
  input: PortraitDerivationInput,
): PortraitRecipe {
  const masterSeed = computePortraitMasterSeed(
    input.id,
    input.portraitSeed,
    input.name,
  );
  const rng = createSplitMix32(masterSeed);

  const isCoach = Boolean(input.isCoach || input.staffRole);
  const age = Number.isFinite(input.age) ? input.age : isCoach ? 50 : 26;
  const isPitcher =
    input.position === 'SP' ||
    input.position === 'RP' ||
    input.position === 'CL';

  const ageTier: PortraitRecipe['ageTier'] = isCoach
    ? age >= 54
      ? 'senior_coach'
      : 'veteran'
    : age <= 22
      ? 'prospect'
      : age >= 32
        ? 'veteran'
        : 'prime';

  const ageLinesLevel: 0 | 1 | 2 | 3 = isCoach
    ? age >= 58
      ? 3
      : age >= 46
        ? 2
        : 1
    : age >= 35
      ? 2
      : age >= 32
        ? 1
        : 0;

  // 1. Skin tone palette
  const skinWeights = input.ethnicity
    ? ETHNICITY_SKIN_WEIGHTS[input.ethnicity] ?? ALL_SKIN_WEIGHTS
    : ALL_SKIN_WEIGHTS;
  const skinId = pickWeighted(rng, skinWeights);
  const skin = SKIN_BY_ID.get(skinId) ?? SKIN_PALETTES[3];

  // 2. Facial structure & build
  const faceShape: FaceShapeId =
    age <= 22
      ? pickWeighted(rng, [
          {value: 'lean', weight: 22},
          {value: 'rounded', weight: 20},
          {value: 'classic', weight: 20},
          {value: 'chiseled', weight: 16},
          {value: 'long', weight: 12},
          {value: 'square', weight: 7},
          {value: 'broad', weight: 3},
        ])
      : pickFrom(rng, FACE_SHAPES);

  const buildSize: BuildSizeId = isCoach
    ? pickWeighted(rng, [
        {value: 'athletic', weight: 30},
        {value: 'broad', weight: 36},
        {value: 'power', weight: 16},
        {value: 'lean', weight: 18},
      ])
    : age <= 22
      ? pickWeighted(rng, [
          {value: 'lean', weight: 36},
          {value: 'athletic', weight: 46},
          {value: 'broad', weight: 14},
          {value: 'power', weight: 4},
        ])
      : faceShape === 'broad' || faceShape === 'square'
        ? pickWeighted(rng, [
            {value: 'power', weight: 38},
            {value: 'broad', weight: 38},
            {value: 'athletic', weight: 24},
          ])
        : pickWeighted(rng, [
            {value: 'athletic', weight: 44},
            {value: 'lean', weight: 22},
            {value: 'broad', weight: 22},
            {value: 'power', weight: 12},
          ]);

  // 3. Hair color (age-aware graying for veterans & coaches)
  const baseHairColorId = ((): HairColorId => {
    if (isCoach) {
      if (age >= 61) {
        return pickWeighted(rng, [
          {value: 'frost_white', weight: 34},
          {value: 'silver_gray', weight: 44},
          {value: 'salt_pepper', weight: 22},
        ]);
      }
      if (age >= 52) {
        return pickWeighted(rng, [
          {value: 'silver_gray', weight: 34},
          {value: 'salt_pepper', weight: 42},
          {value: 'ash_dark', weight: 12},
          {value: 'espresso', weight: 12},
        ]);
      }
      if (age >= 44) {
        return pickWeighted(rng, [
          {value: 'salt_pepper', weight: 38},
          {value: 'espresso', weight: 22},
          {value: 'jet_black', weight: 16},
          {value: 'chestnut', weight: 14},
          {value: 'ash_dark', weight: 10},
        ]);
      }
    }

    // Veteran player (33+) subtle chance of salt-and-pepper
    if (!isCoach && age >= 35 && rng() < 0.22) {
      return 'salt_pepper';
    }

    const darkerBase =
      input.ethnicity === 'black' ||
      input.ethnicity === 'east_asian' ||
      input.ethnicity === 'south_asian';
    if (darkerBase) {
      return pickWeighted(rng, [
        {value: 'jet_black', weight: 56},
        {value: 'espresso', weight: 30},
        {value: 'ash_dark', weight: 10},
        {value: 'chestnut', weight: 4},
      ]);
    }
    if (input.ethnicity === 'hispanic') {
      return pickWeighted(rng, [
        {value: 'jet_black', weight: 36},
        {value: 'espresso', weight: 36},
        {value: 'chestnut', weight: 18},
        {value: 'sandy_brown', weight: 6},
        {value: 'ash_dark', weight: 4},
      ]);
    }
    return pickWeighted(rng, [
      {value: 'espresso', weight: 20},
      {value: 'chestnut', weight: 24},
      {value: 'sandy_brown', weight: 18},
      {value: 'dirty_blonde', weight: 14},
      {value: 'auburn', weight: 10},
      {value: 'golden_blonde', weight: 7},
      {value: 'jet_black', weight: 7},
    ]);
  })();

  const hairColor = HAIR_COLORS[baseHairColorId];
  const templeGraying =
    baseHairColorId === 'salt_pepper' ||
    baseHairColorId === 'silver_gray' ||
    baseHairColorId === 'frost_white' ||
    (isCoach && age >= 43 && rng() < 0.55) ||
    (!isCoach && age >= 33 && rng() < 0.28);

  // 4. Hairstyle (13 distinct styles, age & role weighted)
  const hairStyle: HairStyleId = isCoach
    ? pickWeighted(rng, [
        {value: 'side_part', weight: 22},
        {value: 'receding_vet', weight: 22},
        {value: 'buzz', weight: 16},
        {value: 'clean_bald', weight: 14},
        {value: 'slicked_back', weight: 12},
        {value: 'tight_fade', weight: 8},
        {value: 'wavy_mop', weight: 6},
      ])
    : age <= 22
      ? pickWeighted(rng, [
          {value: 'tight_fade', weight: 16},
          {value: 'baseball_flow', weight: 15},
          {value: 'textured_curls', weight: 14},
          {value: 'spiky_crop', weight: 12},
          {value: 'wavy_mop', weight: 11},
          {value: 'high_top', weight: 8},
          {value: 'locs_braids', weight: 8},
          {value: 'cropped_afro', weight: 6},
          {value: 'buzz', weight: 6},
          {value: 'side_part', weight: 4},
        ])
      : age >= 32
        ? pickWeighted(rng, [
            {value: 'buzz', weight: 15},
            {value: 'receding_vet', weight: 13},
            {value: 'side_part', weight: 13},
            {value: 'slicked_back', weight: 12},
            {value: 'clean_bald', weight: 11},
            {value: 'tight_fade', weight: 11},
            {value: 'baseball_flow', weight: 9},
            {value: 'textured_curls', weight: 6},
            {value: 'locs_braids', weight: 5},
            {value: 'wavy_mop', weight: 5},
          ])
        : pickWeighted(rng, [
            {value: 'tight_fade', weight: 13},
            {value: 'baseball_flow', weight: 12},
            {value: 'buzz', weight: 10},
            {value: 'textured_curls', weight: 10},
            {value: 'side_part', weight: 9},
            {value: 'slicked_back', weight: 9},
            {value: 'wavy_mop', weight: 8},
            {value: 'spiky_crop', weight: 8},
            {value: 'locs_braids', weight: 7},
            {value: 'high_top', weight: 5},
            {value: 'cropped_afro', weight: 5},
            {value: 'clean_bald', weight: 4},
          ]);

  // 5. Facial Hair (10 distinct styles, age & role aware)
  const facialHair: FacialHairId = isCoach
    ? pickWeighted(rng, [
        {value: 'clean', weight: 28},
        {value: 'salt_pepper_trim', weight: 22},
        {value: 'chevron_mustache', weight: 16},
        {value: 'neat_goatee', weight: 12},
        {value: 'boxed_beard', weight: 10},
        {value: 'stubble', weight: 7},
        {value: 'full_beard', weight: 5},
      ])
    : age <= 22
      ? pickWeighted(rng, [
          {value: 'clean', weight: 62},
          {value: 'stubble', weight: 22},
          {value: 'soul_patch', weight: 7},
          {value: 'neat_goatee', weight: 5},
          {value: 'chevron_mustache', weight: 4},
        ])
      : age >= 32
        ? pickWeighted(rng, [
            {value: 'boxed_beard', weight: 16},
            {value: 'full_beard', weight: 15},
            {value: 'stubble', weight: 14},
            {value: 'clean', weight: 14},
            {value: 'chevron_mustache', weight: 11},
            {value: 'scruffy_playoff', weight: 10},
            {value: 'neat_goatee', weight: 8},
            {value: 'salt_pepper_trim', weight: 6},
            {value: 'handlebar', weight: 6},
          ])
        : pickWeighted(rng, [
            {value: 'clean', weight: 24},
            {value: 'stubble', weight: 18},
            {value: 'boxed_beard', weight: 14},
            {value: 'neat_goatee', weight: 10},
            {value: 'chevron_mustache', weight: 9},
            {value: 'full_beard', weight: 8},
            {value: 'scruffy_playoff', weight: 7},
            {value: 'soul_patch', weight: 5},
            {value: 'handlebar', weight: 5},
          ]);

  const facialHairGrayed =
    facialHair === 'salt_pepper_trim' ||
    baseHairColorId === 'silver_gray' ||
    baseHairColorId === 'frost_white' ||
    (isCoach && age >= 48 && rng() < 0.65);

  // 6. Expressions, eyes & nose
  const expression: ExpressionId = isCoach
    ? pickWeighted(rng, [
        {value: 'analytical_stern', weight: 30},
        {value: 'stoic_calm', weight: 24},
        {value: 'focused_glare', weight: 18},
        {value: 'confident_smirk', weight: 14},
        {value: 'relaxed_nod', weight: 14},
      ])
    : pickWeighted(rng, [
        {value: 'focused_glare', weight: 22},
        {value: 'confident_smirk', weight: 18},
        {value: 'stoic_calm', weight: 16},
        {value: 'fiery_grit', weight: 15},
        {value: 'charismatic_grin', weight: 15},
        {value: 'relaxed_nod', weight: 14},
      ]);

  const eyeShape = pickFrom(rng, EYE_SHAPES);
  const irisColor = pickFrom(rng, IRIS_COLORS);
  const noseShape = pickFrom(rng, NOSE_SHAPES);

  // 7. Headwear variety (role-aware: coaches NEVER wear batting helmets or backward caps!)
  const headwear: HeadwearId = isCoach
    ? input.staffRole === 'HEAD_SCOUT' || input.staffRole === 'MEDICAL_TRAINER'
      ? pickWeighted(rng, [
          {value: 'none', weight: 58},
          {value: 'cap_forward', weight: 26},
          {value: 'visor', weight: 16},
        ])
      : pickWeighted(rng, [
          {value: 'none', weight: 42},
          {value: 'cap_forward', weight: 38},
          {value: 'visor', weight: 20},
        ])
    : isPitcher
      ? pickWeighted(rng, [
          {value: 'cap_forward', weight: 78},
          {value: 'cap_backward', weight: 11},
          {value: 'none', weight: 11},
        ])
      : pickWeighted(rng, [
          {value: 'cap_forward', weight: 68},
          {value: 'helmet_left', weight: 6},
          {value: 'helmet_right', weight: 5},
          {value: 'cap_backward', weight: 11},
          {value: 'none', weight: 10},
        ]);

  // 8. Eyewear & Eye Black (role-aware)
  const eyewear: EyewearId = isCoach
    ? pickWeighted(rng, [
        {value: 'none', weight: age >= 50 ? 54 : 66},
        {value: 'half_rim_glasses', weight: 16},
        {value: 'classic_glasses', weight: 14},
        {value: 'round_glasses', weight: 10},
      ])
    : pickWeighted(rng, [
        {value: 'none', weight: 88},
        {value: 'athletic_shades', weight: 12},
      ]);

  const eyeBlack: EyeBlackId =
    isCoach || eyewear === 'athletic_shades'
      ? 'none'
      : pickWeighted(rng, [
          {value: 'none', weight: 68},
          {value: 'classic_streaks', weight: 18},
          {value: 'double_bar', weight: 14},
        ]);

  // 9. Accessories & Wardrobe
  const neckAccessory: NeckAccessoryId = isCoach
    ? 'none'
    : pickWeighted(rng, [
        {value: 'none', weight: 70},
        {value: 'gold_chain', weight: 17},
        {value: 'silver_chain', weight: 13},
      ]);

  const jerseyPattern = pickFrom(rng, JERSEY_PATTERNS);

  const coachWardrobe: CoachWardrobeId =
    input.staffRole === 'HEAD_SCOUT'
      ? pickWeighted(rng, [
          {value: 'exec_blazer', weight: 62},
          {value: 'team_polo', weight: 26},
          {value: 'zip_jacket', weight: 12},
        ])
      : input.staffRole === 'MEDICAL_TRAINER'
        ? pickWeighted(rng, [
            {value: 'team_polo', weight: 52},
            {value: 'zip_jacket', weight: 32},
            {value: 'dugout_pullover', weight: 16},
          ])
        : pickWeighted(rng, [
            {value: 'dugout_pullover', weight: 48},
            {value: 'zip_jacket', weight: 40},
            {value: 'team_polo', weight: 12},
          ]);

  const coachGear: CoachGearId = !isCoach
    ? 'none'
    : input.staffRole === 'MEDICAL_TRAINER'
      ? pickWeighted(rng, [
          {value: 'lanyard_whistle', weight: 48},
          {value: 'clipboard', weight: 28},
          {value: 'none', weight: 24},
        ])
      : input.staffRole === 'HEAD_SCOUT'
        ? pickWeighted(rng, [
            {value: 'clipboard', weight: 44},
            {value: 'lanyard_whistle', weight: 24},
            {value: 'none', weight: 32},
          ])
        : pickWeighted(rng, [
            {value: 'headset', weight: 34},
            {value: 'lanyard_whistle', weight: 24},
            {value: 'clipboard', weight: 22},
            {value: 'none', weight: 20},
          ]);

  const mirrorFacing = rng() < 0.35;
  const backdropAngle = 128 + Math.floor(rng() * 44);

  return {
    masterSeed,
    isCoach,
    ageTier,
    ageLinesLevel,
    faceShape,
    buildSize,
    skin,
    hairStyle,
    hairColor,
    templeGraying,
    facialHair,
    facialHairGrayed,
    expression,
    eyeShape,
    irisColor,
    noseShape,
    headwear,
    eyeBlack,
    eyewear,
    neckAccessory,
    jerseyPattern,
    coachWardrobe,
    coachGear,
    mirrorFacing,
    backdropAngle,
  };
}

// ============================================================================
// ANTI-LOOKALIKE ROSTER & STAFF SEED DE-DUPLICATION HELPER
// ============================================================================

export function getPortraitSignatureKey(recipe: PortraitRecipe): string {
  return `${recipe.skin.id}|${recipe.hairStyle}|${recipe.facialHair}|${recipe.headwear}|${recipe.eyewear}`;
}

export function getPortraitCoreTupleKey(recipe: PortraitRecipe): string {
  return `${recipe.skin.id}|${recipe.hairStyle}|${recipe.facialHair}`;
}

export interface PortraitSeedableEntity {
  id: string;
  name: string;
  age: number;
  ethnicity?: PlayerEthnicity;
  portraitSeed?: number;
  position?: Position;
  role?: string;
}

/**
 * Assigns deterministic, persisted `portraitSeed` values across a club roster,
 * minor league squad, or 5-coach staff so teammates never suffer lookalike
 * collisions on `(skinTone, hairStyle, facialHair)` while remaining 100% locked
 * to their own `(id, portraitSeed)` everywhere they appear in the UI.
 */
export function assignDistinctPortraitSeedsForGroup(
  entities: PortraitSeedableEntity[],
  options?: {isCoach?: boolean},
): void {
  const usedCore = new Set<string>();
  const usedFull = new Set<string>();
  const isCoach = Boolean(options?.isCoach);

  for (let i = 0; i < entities.length; i++) {
    const entity = entities[i];
    if (!entity) continue;
    const baseSeed =
      typeof entity.portraitSeed === 'number' &&
      Number.isFinite(entity.portraitSeed) &&
      entity.portraitSeed > 0
        ? Math.trunc(entity.portraitSeed)
        : (fnv1a32(`${entity.id}|seed`) % 9999) + 1;

    const staffRole = isCoach ? (entity.role as StaffRole | undefined) : undefined;
    let chosenSeed = baseSeed;
    let chosenRecipe = derivePortraitRecipe({
      id: entity.id,
      name: entity.name,
      age: entity.age,
      ethnicity: entity.ethnicity,
      portraitSeed: chosenSeed,
      position: entity.position,
      isCoach,
      staffRole,
    });

    const core0 = getPortraitCoreTupleKey(chosenRecipe);
    const full0 = getPortraitSignatureKey(chosenRecipe);

    if (usedCore.has(core0) || usedFull.has(full0)) {
      let bestSeed = chosenSeed;
      let bestRecipe = chosenRecipe;
      let foundUniqueCore = false;

      for (let attempt = 1; attempt <= 42; attempt++) {
        const candidateSeed = ((baseSeed + attempt * 271 + i * 37) % 99991) + 1;
        const candRecipe = derivePortraitRecipe({
          id: entity.id,
          name: entity.name,
          age: entity.age,
          ethnicity: entity.ethnicity,
          portraitSeed: candidateSeed,
          position: entity.position,
          isCoach,
          staffRole,
        });
        const core = getPortraitCoreTupleKey(candRecipe);
        const full = getPortraitSignatureKey(candRecipe);

        if (!usedCore.has(core)) {
          bestSeed = candidateSeed;
          bestRecipe = candRecipe;
          foundUniqueCore = true;
          break;
        }
        if (!foundUniqueCore && !usedFull.has(full)) {
          bestSeed = candidateSeed;
          bestRecipe = candRecipe;
        }
      }
      chosenSeed = bestSeed;
      chosenRecipe = bestRecipe;
    }

    entity.portraitSeed = chosenSeed;
    usedCore.add(getPortraitCoreTupleKey(chosenRecipe));
    usedFull.add(getPortraitSignatureKey(chosenRecipe));
  }
}
