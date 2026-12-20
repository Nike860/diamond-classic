import React, {useMemo} from 'react';
import {
  BACKSTOP_TANGENT_DEG,
  FOUL_SIDE_WALL_LENGTH,
  HOME_BACKSTOP_CX,
  HOME_BACKSTOP_CY,
  HOME_BACKSTOP_RADIUS,
  LEFT_BACKSTOP_TANGENT_PT,
  LEFT_FOUL_CORNER_PT,
  LEFT_FOUL_POLE_PT,
  OUTFIELD_POLE_ANGLE_RAD,
  OUTFIELD_STADIUM_OUTER_RADIUS,
  OUTFIELD_WALL_CX,
  OUTFIELD_WALL_CY,
  RIGHT_BACKSTOP_TANGENT_PT,
  RIGHT_FOUL_CORNER_PT,
  RIGHT_FOUL_POLE_PT,
  STADIUM_VIEWBOX_FULL_MIN_X,
  STADIUM_VIEWBOX_FULL_WIDTH,
  STADIUM_VIEWBOX_HEIGHT,
  STADIUM_VIEWBOX_MIN_Y,
} from '../utils/ballparkFieldGeometry';

// ============================================================================
// FLAT-VECTOR 2D BASEBALL STADIUM BOWL & BATCHED SPECTATORS LAYER
// ============================================================================
// Renders a crisp, clean flat-vector multi-deck stadium bowl completely enclosing
// the Game Day playing field:
//  - 360° curved lower grandstand & upper grandstand behind home plate & both foul lines
//  - Curved left/right outfield bleachers, outfield concourses & upper outfield decks
//  - Dead-center dark batter's eye, flanking concrete plazas & central scoreboard structure
//  - Recessed 3rd-base & 1st-base dugouts, radial concrete stair aisles & vomitory tunnels
//  - ~3,000+ crisp flat-vector spectators batched into ~14 static SVG <path> nodes (60fps)

interface Pt {
  x: number;
  y: number;
}

interface PtNormal {
  x: number;
  y: number;
  nx: number;
  ny: number;
}

const TANGENT_RAD = (BACKSTOP_TANGENT_DEG * Math.PI) / 180;
const ARC_LEN = HOME_BACKSTOP_RADIUS * (2 * TANGENT_RAD); // ≈ 99.69
const GRANDSTAND_TOTAL_LEN = FOUL_SIDE_WALL_LENGTH * 2 + ARC_LEN; // ≈ 607.69

// Outfield radial dimensions (centered at OUTFIELD_WALL_CX, OUTFIELD_WALL_CY)
const OF_LOWER_R0 = 232.5;
const OF_LOWER_R1 = 266.5;
const OF_CONC_R0 = 266.5;
const OF_CONC_R1 = 275.5;
const OF_UPPER_R0 = 276.5;
const OF_UPPER_R1 = 301.5;
const OF_RIM_R = OUTFIELD_STADIUM_OUTER_RADIUS + 2; // 306

// Infield/foul grandstand perpendicular depth bands (outward from retaining wall)
const GS_LOWER_D0 = 0;
const GS_LOWER_D1 = 29;
const GS_CONC_D0 = 29;
const GS_CONC_D1 = 37;
const GS_UPPER_D0 = 38;
const GS_UPPER_D1 = 60.5;
const GS_RIM_D = 65;

// Center-field structure angular bounds (measured from dead-center vertical 0 rad)
const BATTER_EYE_HALF_ANGLE = (10.2 * Math.PI) / 180;
const UPPER_PLAZA_HALF_ANGLE = (18.6 * Math.PI) / 180;

// Crisp flat-vector stadium architectural palette
const PALETTE = {
  exteriorBg: '#0D1620',
  exteriorShadow: '#131E2B',
  outline: '#0D1620',
  outlineMid: '#182534',
  rimFill: '#243547',
  rimTop: '#455B72',
  lowerDeckFill: '#2B3E52',
  lowerDeckRowLine: '#1B2A3A',
  seatTierHighlight: '#364D63',
  upperDeckFill: '#243648',
  upperDeckRowLine: '#192736',
  outfieldDeckFill: '#293D50',
  concrete: '#98978E',
  concreteLight: '#B6B2A4',
  concreteShadow: '#7B8894',
  vomitory: '#111A24',
  dugoutRoof: '#3A4F63',
  dugoutInterior: '#111B26',
  batterEye: '#12241B',
  batterEyeSlat: '#193326',
  scoreboardBody: '#1D2C3C',
  scoreboardScreen: '#0E1822',
  scoreboardTrim: '#7B8894',
} as const;

// ============================================================================
// 7-TIER DYNAMIC CROWD DENSITY & PRIME-SEAT-FIRST SEATING DISTRIBUTION
// ============================================================================

export type StadiumSeatingZone =
  | 'home_plate_lower'
  | 'dugout_infield_lower'
  | 'foul_corner_lower'
  | 'outfield_bleachers'
  | 'upper_deck_infield'
  | 'upper_deck_outfield'
  | 'concourse_plaza';

type ZoneRates = Record<StadiumSeatingZone, number>;

interface CrowdDensityTierSpec {
  tier: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  label: string;
  minPct: number;
  maxPct: number;
  clusterCoherence: number;
  low: ZoneRates;
  high: ZoneRates;
}

const CROWD_DENSITY_TIERS: readonly CrowdDensityTierSpec[] = [
  {
    // Tier 1 (0%-5%): Very Sparse — only scattered, isolated fans behind home plate & dugouts; corners/bleachers/upper/plazas bare (0%)
    tier: 1,
    label: 'Very Sparse',
    minPct: 0,
    maxPct: 5,
    clusterCoherence: 0.34,
    low: {
      home_plate_lower: 0.04,
      dugout_infield_lower: 0.025,
      foul_corner_lower: 0,
      outfield_bleachers: 0,
      upper_deck_infield: 0,
      upper_deck_outfield: 0,
      concourse_plaza: 0,
    },
    high: {
      home_plate_lower: 0.14,
      dugout_infield_lower: 0.1,
      foul_corner_lower: 0,
      outfield_bleachers: 0,
      upper_deck_infield: 0,
      upper_deck_outfield: 0,
      concourse_plaza: 0,
    },
  },
  {
    // Tier 2 (6%-15%): Light Crowd — sparse clusters in lower infield, very light foul corners, upper decks & bleachers nearly empty
    tier: 2,
    label: 'Light Crowd',
    minPct: 6,
    maxPct: 15,
    clusterCoherence: 0.5,
    low: {
      home_plate_lower: 0.16,
      dugout_infield_lower: 0.14,
      foul_corner_lower: 0.04,
      outfield_bleachers: 0.005,
      upper_deck_infield: 0.003,
      upper_deck_outfield: 0,
      concourse_plaza: 0.02,
    },
    high: {
      home_plate_lower: 0.32,
      dugout_infield_lower: 0.28,
      foul_corner_lower: 0.08,
      outfield_bleachers: 0.03,
      upper_deck_infield: 0.02,
      upper_deck_outfield: 0.012,
      concourse_plaza: 0.05,
    },
  },
  {
    // Tier 3 (16%-30%): Modest Crowd — noticeable pockets & small rows in lower infield, moderate corners, scattered bleachers, almost empty upper
    tier: 3,
    label: 'Modest Crowd',
    minPct: 16,
    maxPct: 30,
    clusterCoherence: 0.56,
    low: {
      home_plate_lower: 0.36,
      dugout_infield_lower: 0.34,
      foul_corner_lower: 0.18,
      outfield_bleachers: 0.06,
      upper_deck_infield: 0.022,
      upper_deck_outfield: 0.015,
      concourse_plaza: 0.08,
    },
    high: {
      home_plate_lower: 0.55,
      dugout_infield_lower: 0.52,
      foul_corner_lower: 0.3,
      outfield_bleachers: 0.14,
      upper_deck_infield: 0.06,
      upper_deck_outfield: 0.045,
      concourse_plaza: 0.18,
    },
  },
  {
    // Tier 4 (31%-50%): Half-Full — lower infield ~2/3 filled, foul corners 45-58%, moderate bleacher clusters, light sprinkling in upper deck
    tier: 4,
    label: 'Half-Full',
    minPct: 31,
    maxPct: 50,
    clusterCoherence: 0.54,
    low: {
      home_plate_lower: 0.62,
      dugout_infield_lower: 0.6,
      foul_corner_lower: 0.45,
      outfield_bleachers: 0.28,
      upper_deck_infield: 0.11,
      upper_deck_outfield: 0.09,
      concourse_plaza: 0.26,
    },
    high: {
      home_plate_lower: 0.74,
      dugout_infield_lower: 0.72,
      foul_corner_lower: 0.58,
      outfield_bleachers: 0.45,
      upper_deck_infield: 0.22,
      upper_deck_outfield: 0.19,
      concourse_plaza: 0.45,
    },
  },
  {
    // Tier 5 (51%-70%): Solid Crowd — lower bowl well-populated foul pole to foul pole, steady outfield stands, partial upper-deck rows
    tier: 5,
    label: 'Solid Crowd',
    minPct: 51,
    maxPct: 70,
    clusterCoherence: 0.5,
    low: {
      home_plate_lower: 0.78,
      dugout_infield_lower: 0.76,
      foul_corner_lower: 0.65,
      outfield_bleachers: 0.55,
      upper_deck_infield: 0.34,
      upper_deck_outfield: 0.3,
      concourse_plaza: 0.54,
    },
    high: {
      home_plate_lower: 0.88,
      dugout_infield_lower: 0.86,
      foul_corner_lower: 0.76,
      outfield_bleachers: 0.68,
      upper_deck_infield: 0.48,
      upper_deck_outfield: 0.44,
      concourse_plaza: 0.7,
    },
  },
  {
    // Tier 6 (71%-90%): Near Capacity — dense vibrant lower bowl & outfield, most upper-deck rows occupied with scattered empty seats
    tier: 6,
    label: 'Near Capacity',
    minPct: 71,
    maxPct: 90,
    clusterCoherence: 0.44,
    low: {
      home_plate_lower: 0.9,
      dugout_infield_lower: 0.89,
      foul_corner_lower: 0.85,
      outfield_bleachers: 0.8,
      upper_deck_infield: 0.64,
      upper_deck_outfield: 0.6,
      concourse_plaza: 0.76,
    },
    high: {
      home_plate_lower: 0.97,
      dugout_infield_lower: 0.96,
      foul_corner_lower: 0.94,
      outfield_bleachers: 0.92,
      upper_deck_infield: 0.82,
      upper_deck_outfield: 0.78,
      concourse_plaza: 0.9,
    },
  },
  {
    // Tier 7 (91%-100%): Jam-Packed / Sellout — every deck, bleacher, corner & concourse packed shoulder-to-shoulder
    tier: 7,
    label: 'Sellout',
    minPct: 91,
    maxPct: 100,
    clusterCoherence: 0.35,
    low: {
      home_plate_lower: 0.972,
      dugout_infield_lower: 0.968,
      foul_corner_lower: 0.955,
      outfield_bleachers: 0.95,
      upper_deck_infield: 0.92,
      upper_deck_outfield: 0.92,
      concourse_plaza: 0.92,
    },
    high: {
      home_plate_lower: 1.0,
      dugout_infield_lower: 1.0,
      foul_corner_lower: 0.995,
      outfield_bleachers: 0.996,
      upper_deck_infield: 0.992,
      upper_deck_outfield: 0.99,
      concourse_plaza: 1.0,
    },
  },
];

export function resolveCrowdDensityProfile(attendancePct: number): {
  tier: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  label: string;
  clusterCoherence: number;
  rates: ZoneRates;
} {
  const pct = Math.max(
    0,
    Math.min(100, Math.round(Number.isFinite(attendancePct) ? attendancePct : 100)),
  );
  const spec =
    CROWD_DENSITY_TIERS.find((t) => pct >= t.minPct && pct <= t.maxPct) ??
    CROWD_DENSITY_TIERS[CROWD_DENSITY_TIERS.length - 1];
  const span = Math.max(1, spec.maxPct - spec.minPct);
  const f = Math.max(0, Math.min(1, (pct - spec.minPct) / span));
  const lerp = (a: number, b: number) => a + (b - a) * f;
  return {
    tier: spec.tier,
    label: spec.label,
    clusterCoherence: spec.clusterCoherence,
    rates: {
      home_plate_lower: lerp(spec.low.home_plate_lower, spec.high.home_plate_lower),
      dugout_infield_lower: lerp(
        spec.low.dugout_infield_lower,
        spec.high.dugout_infield_lower,
      ),
      foul_corner_lower: lerp(spec.low.foul_corner_lower, spec.high.foul_corner_lower),
      outfield_bleachers: lerp(
        spec.low.outfield_bleachers,
        spec.high.outfield_bleachers,
      ),
      upper_deck_infield: lerp(
        spec.low.upper_deck_infield,
        spec.high.upper_deck_infield,
      ),
      upper_deck_outfield: lerp(
        spec.low.upper_deck_outfield,
        spec.high.upper_deck_outfield,
      ),
      concourse_plaza: lerp(spec.low.concourse_plaza, spec.high.concourse_plaza),
    },
  };
}

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let state = seed || 1337;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fmt(n: number): string {
  return n.toFixed(1);
}

/**
 * Evaluates a point & unit outward normal along the G1-continuous infield/foul
 * retaining wall (`s` in `[0, GRANDSTAND_TOTAL_LEN]`):
 *  - `[0, FOUL_SIDE_WALL_LENGTH]`: 3rd-base wall (left foul corner -> left backstop)
 *  - `[FOUL_SIDE_WALL_LENGTH, FOUL_SIDE_WALL_LENGTH + ARC_LEN]`: curved home-plate backstop
 *  - `[..., GRANDSTAND_TOTAL_LEN]`: 1st-base wall (right backstop -> right foul corner)
 */
function evalGrandstandBase(s: number): PtNormal {
  const clamped = Math.max(0, Math.min(GRANDSTAND_TOTAL_LEN, s));
  if (clamped <= FOUL_SIDE_WALL_LENGTH) {
    const t = clamped / FOUL_SIDE_WALL_LENGTH;
    return {
      x:
        LEFT_FOUL_CORNER_PT.x +
        (LEFT_BACKSTOP_TANGENT_PT.x - LEFT_FOUL_CORNER_PT.x) * t,
      y:
        LEFT_FOUL_CORNER_PT.y +
        (LEFT_BACKSTOP_TANGENT_PT.y - LEFT_FOUL_CORNER_PT.y) * t,
      nx: -Math.sin(TANGENT_RAD),
      ny: Math.cos(TANGENT_RAD),
    };
  }
  if (clamped <= FOUL_SIDE_WALL_LENGTH + ARC_LEN) {
    const arcS = clamped - FOUL_SIDE_WALL_LENGTH;
    const phi = -TANGENT_RAD + (arcS / ARC_LEN) * (2 * TANGENT_RAD);
    const nx = Math.sin(phi);
    const ny = Math.cos(phi);
    return {
      x: HOME_BACKSTOP_CX + HOME_BACKSTOP_RADIUS * nx,
      y: HOME_BACKSTOP_CY + HOME_BACKSTOP_RADIUS * ny,
      nx,
      ny,
    };
  }
  const t = (clamped - FOUL_SIDE_WALL_LENGTH - ARC_LEN) / FOUL_SIDE_WALL_LENGTH;
  return {
    x:
      RIGHT_BACKSTOP_TANGENT_PT.x +
      (RIGHT_FOUL_CORNER_PT.x - RIGHT_BACKSTOP_TANGENT_PT.x) * t,
    y:
      RIGHT_BACKSTOP_TANGENT_PT.y +
      (RIGHT_FOUL_CORNER_PT.y - RIGHT_BACKSTOP_TANGENT_PT.y) * t,
    nx: Math.sin(TANGENT_RAD),
    ny: Math.cos(TANGENT_RAD),
  };
}

function evalGrandstandPt(s: number, depth: number): Pt {
  const base = evalGrandstandBase(s);
  return {
    x: base.x + base.nx * depth,
    y: base.y + base.ny * depth,
  };
}

/**
 * Evaluates a point on the concentric outfield circular bowl around
 * `(OUTFIELD_WALL_CX, OUTFIELD_WALL_CY)`. `theta = 0` is dead center field,
 * negative is left field, positive is right field.
 */
function evalOutfieldPt(theta: number, radius: number): Pt {
  return {
    x: OUTFIELD_WALL_CX + radius * Math.sin(theta),
    y: OUTFIELD_WALL_CY - radius * Math.cos(theta),
  };
}

/**
 * Evaluates a smooth angular fan point inside the Left (`side = -1`) or Right
 * (`side = +1`) foul-corner connector wedge bridging the foul grandstand seamlessly
 * into the outfield bleachers with zero gaps or kinks.
 * `t = 0` aligns with the outfield foul pole wall; `t = 1` aligns with the foul-side grandstand.
 * `depthNorm` is normalized `[0, 1]` where we interpolate radial depth cleanly.
 */
function evalCornerWedgePt(
  side: -1 | 1,
  t: number,
  ofRadius: number,
  gsDepth: number,
): Pt {
  const ofStart = evalOutfieldPt(side * OUTFIELD_POLE_ANGLE_RAD, ofRadius);
  const gsEnd = evalGrandstandPt(
    side === -1 ? 0 : GRANDSTAND_TOTAL_LEN,
    gsDepth,
  );
  // Pivot around the foul pole corner to swing smoothly through the exterior arc
  const pivotX = side === -1 ? LEFT_FOUL_POLE_PT.x + 12 : RIGHT_FOUL_POLE_PT.x - 12;
  const pivotY = LEFT_FOUL_POLE_PT.y + 10;

  const dx0 = ofStart.x - pivotX;
  const dy0 = ofStart.y - pivotY;
  const dx1 = gsEnd.x - pivotX;
  const dy1 = gsEnd.y - pivotY;

  const r0 = Math.hypot(dx0, dy0);
  const r1 = Math.hypot(dx1, dy1);
  let a0 = Math.atan2(dy0, dx0);
  let a1 = Math.atan2(dy1, dx1);

  // Ensure shortest exterior sweep around left (-X) or right (+X)
  if (side === -1) {
    // Left side: ofStart is ~216°, gsEnd is ~154° -> sweep smoothly through 180° (-X exterior)
    if (a0 < 0) a0 += Math.PI * 2;
    if (a1 < 0) a1 += Math.PI * 2;
  } else {
    // Right side: ofStart is ~-35°, gsEnd is ~+35°
    if (a1 - a0 > Math.PI) a0 += Math.PI * 2;
    if (a0 - a1 > Math.PI) a1 += Math.PI * 2;
  }

  const r = r0 + (r1 - r0) * t;
  const a = a0 + (a1 - a0) * t;
  return {
    x: pivotX + Math.cos(a) * r,
    y: pivotY + Math.sin(a) * r,
  };
}

function buildPolygonPath(pts: Pt[]): string {
  if (pts.length === 0) return '';
  const parts = [`M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`];
  for (let i = 1; i < pts.length; i++) {
    parts.push(`L ${fmt(pts[i].x)} ${fmt(pts[i].y)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

function buildPolylinePath(pts: Pt[]): string {
  if (pts.length === 0) return '';
  const parts = [`M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`];
  for (let i = 1; i < pts.length; i++) {
    parts.push(`L ${fmt(pts[i].x)} ${fmt(pts[i].y)}`);
  }
  return parts.join(' ');
}

function buildGrandstandStripPath(
  sStart: number,
  sEnd: number,
  d0: number,
  d1: number,
  steps = 20,
): string {
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = sStart + ((sEnd - sStart) * i) / steps;
    pts.push(evalGrandstandPt(s, d0));
  }
  for (let i = steps; i >= 0; i--) {
    const s = sStart + ((sEnd - sStart) * i) / steps;
    pts.push(evalGrandstandPt(s, d1));
  }
  return buildPolygonPath(pts);
}

function buildOutfieldStripPath(
  thetaStart: number,
  thetaEnd: number,
  r0: number,
  r1: number,
  steps = 20,
): string {
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const th = thetaStart + ((thetaEnd - thetaStart) * i) / steps;
    pts.push(evalOutfieldPt(th, r0));
  }
  for (let i = steps; i >= 0; i--) {
    const th = thetaStart + ((thetaEnd - thetaStart) * i) / steps;
    pts.push(evalOutfieldPt(th, r1));
  }
  return buildPolygonPath(pts);
}

function buildCornerStripPath(
  side: -1 | 1,
  tStart: number,
  tEnd: number,
  ofR0: number,
  ofR1: number,
  gsD0: number,
  gsD1: number,
  steps = 10,
): string {
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = tStart + ((tEnd - tStart) * i) / steps;
    pts.push(evalCornerWedgePt(side, t, ofR0, gsD0));
  }
  for (let i = steps; i >= 0; i--) {
    const t = tStart + ((tEnd - tStart) * i) / steps;
    pts.push(evalCornerWedgePt(side, t, ofR1, gsD1));
  }
  return buildPolygonPath(pts);
}

function buildFullStadiumShellPath(ofRadius: number, gsDepth: number): string {
  const pts: Pt[] = [];
  // 1. Outfield arc (left pole -> dead center -> right pole)
  const ofSteps = 44;
  for (let i = 0; i <= ofSteps; i++) {
    const th =
      -OUTFIELD_POLE_ANGLE_RAD +
      (2 * OUTFIELD_POLE_ANGLE_RAD * i) / ofSteps;
    pts.push(evalOutfieldPt(th, ofRadius));
  }
  // 2. Right foul corner wedge (outfield -> right foul grandstand)
  for (let i = 1; i <= 8; i++) {
    pts.push(evalCornerWedgePt(1, i / 8, ofRadius, gsDepth));
  }
  // 3. Full infield/foul grandstand (right foul corner -> home plate -> left foul corner)
  const gsSteps = 48;
  for (let i = 1; i <= gsSteps; i++) {
    const s = GRANDSTAND_TOTAL_LEN * (1 - i / gsSteps);
    pts.push(evalGrandstandPt(s, gsDepth));
  }
  // 4. Left foul corner wedge (left foul grandstand -> outfield)
  for (let i = 1; i < 8; i++) {
    pts.push(evalCornerWedgePt(-1, 1 - i / 8, ofRadius, gsDepth));
  }
  return buildPolygonPath(pts);
}

/** Appends a compact circle subpath to a batched SVG path array. */
function pushCircle(arr: string[], cx: number, cy: number, r: number): void {
  const d = r * 2;
  arr.push(
    `M${(cx - r).toFixed(1)},${cy.toFixed(1)}a${r.toFixed(1)},${r.toFixed(1)} 0 1,0 ${d.toFixed(1)},0a${r.toFixed(1)},${r.toFixed(1)} 0 1,0 ${(-d).toFixed(1)},0`,
  );
}

/** Appends a compact oval (torso/shoulders) subpath to a batched SVG path array. */
function pushOval(
  arr: string[],
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): void {
  const dx = rx * 2;
  arr.push(
    `M${(cx - rx).toFixed(1)},${cy.toFixed(1)}a${rx.toFixed(1)},${ry.toFixed(1)} 0 1,0 ${dx.toFixed(1)},0a${rx.toFixed(1)},${ry.toFixed(1)} 0 1,0 ${(-dx).toFixed(1)},0`,
  );
}

interface BatchedSpectatorPaths {
  shirtBuckets: Array<{color: string; d: string}>;
  headBuckets: Array<{color: string; d: string}>;
  totalFans: number;
  totalSeats: number;
  tier: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  tierLabel: string;
}

interface StadiumArchitectureGeometry {
  outerShadowPath: string;
  outerRimPath: string;
  innerRimHighlightPath: string;
  lowerGrandstandPath: string;
  midConcoursePath: string;
  upperGrandstandPath: string;
  upperFasciaRibbonPath: string;
  lfLowerBleachersPath: string;
  rfLowerBleachersPath: string;
  lfConcoursePath: string;
  rfConcoursePath: string;
  lfUpperDeckPath: string;
  rfUpperDeckPath: string;
  lfUpperFasciaPath: string;
  rfUpperFasciaPath: string;
  leftCornerLowerPath: string;
  rightCornerLowerPath: string;
  leftCornerConcoursePath: string;
  rightCornerConcoursePath: string;
  leftCornerUpperPath: string;
  rightCornerUpperPath: string;
  leftPlazaPath: string;
  rightPlazaPath: string;
  batterEyePath: string;
  batterEyeSlatsPath: string;
  rowLinesPath: string;
  rowHighlightPath: string;
  aislesPath: string;
  aisleStepsPath: string;
  vomitoriesPath: string;
  vomitoryHeadersPath: string;
  dugouts: Array<{
    roofPath: string;
    interiorPath: string;
    lipPath: string;
  }>;
  lightTowers: Array<{
    cx: number;
    cy: number;
    angleDeg: number;
  }>;
  grandstandAisleS: number[];
  outfieldLowerLeftAngles: number[];
  outfieldLowerRightAngles: number[];
  outfieldUpperLeftAngles: number[];
  outfieldUpperRightAngles: number[];
}

function buildStaticStadiumArchitecture(): StadiumArchitectureGeometry {
  const outerShadowPath = buildFullStadiumShellPath(OF_RIM_R + 4.5, GS_RIM_D + 4);
  const outerRimPath = buildFullStadiumShellPath(OF_RIM_R, GS_RIM_D);
  const innerRimHighlightPath = buildFullStadiumShellPath(
    OF_UPPER_R1 + 0.8,
    GS_UPPER_D1 + 0.8,
  );

  // Sweeping Infield & Foul Grandstands
  const lowerGrandstandPath = buildGrandstandStripPath(
    0,
    GRANDSTAND_TOTAL_LEN,
    GS_LOWER_D0,
    GS_LOWER_D1,
    56,
  );
  const midConcoursePath = buildGrandstandStripPath(
    0,
    GRANDSTAND_TOTAL_LEN,
    GS_CONC_D0,
    GS_CONC_D1,
    56,
  );
  const upperGrandstandPath = buildGrandstandStripPath(
    0,
    GRANDSTAND_TOTAL_LEN,
    GS_UPPER_D0,
    GS_UPPER_D1,
    56,
  );
  const upperFasciaRibbonPath = buildGrandstandStripPath(
    0,
    GRANDSTAND_TOTAL_LEN,
    GS_CONC_D1 - 0.5,
    GS_UPPER_D0 + 1.4,
    56,
  );

  // Outfield Bleachers, Concourses & Upper Outfield Decks
  const lfLowerBleachersPath = buildOutfieldStripPath(
    -OUTFIELD_POLE_ANGLE_RAD,
    -BATTER_EYE_HALF_ANGLE,
    OF_LOWER_R0,
    OF_LOWER_R1,
    24,
  );
  const rfLowerBleachersPath = buildOutfieldStripPath(
    BATTER_EYE_HALF_ANGLE,
    OUTFIELD_POLE_ANGLE_RAD,
    OF_LOWER_R0,
    OF_LOWER_R1,
    24,
  );
  const lfConcoursePath = buildOutfieldStripPath(
    -OUTFIELD_POLE_ANGLE_RAD,
    -BATTER_EYE_HALF_ANGLE,
    OF_CONC_R0,
    OF_CONC_R1,
    24,
  );
  const rfConcoursePath = buildOutfieldStripPath(
    BATTER_EYE_HALF_ANGLE,
    OUTFIELD_POLE_ANGLE_RAD,
    OF_CONC_R0,
    OF_CONC_R1,
    24,
  );
  const lfUpperDeckPath = buildOutfieldStripPath(
    -OUTFIELD_POLE_ANGLE_RAD,
    -UPPER_PLAZA_HALF_ANGLE,
    OF_UPPER_R0,
    OF_UPPER_R1,
    20,
  );
  const rfUpperDeckPath = buildOutfieldStripPath(
    UPPER_PLAZA_HALF_ANGLE,
    OUTFIELD_POLE_ANGLE_RAD,
    OF_UPPER_R0,
    OF_UPPER_R1,
    20,
  );
  const lfUpperFasciaPath = buildOutfieldStripPath(
    -OUTFIELD_POLE_ANGLE_RAD,
    -UPPER_PLAZA_HALF_ANGLE,
    OF_CONC_R1 - 0.5,
    OF_UPPER_R0 + 1.4,
    20,
  );
  const rfUpperFasciaPath = buildOutfieldStripPath(
    UPPER_PLAZA_HALF_ANGLE,
    OUTFIELD_POLE_ANGLE_RAD,
    OF_CONC_R1 - 0.5,
    OF_UPPER_R0 + 1.4,
    20,
  );

  // Left & Right Foul-Corner Connectors
  const leftCornerLowerPath = buildCornerStripPath(
    -1,
    0,
    1,
    OF_LOWER_R0,
    OF_LOWER_R1,
    GS_LOWER_D0,
    GS_LOWER_D1,
    10,
  );
  const rightCornerLowerPath = buildCornerStripPath(
    1,
    0,
    1,
    OF_LOWER_R0,
    OF_LOWER_R1,
    GS_LOWER_D0,
    GS_LOWER_D1,
    10,
  );
  const leftCornerConcoursePath = buildCornerStripPath(
    -1,
    0,
    1,
    OF_CONC_R0,
    OF_CONC_R1,
    GS_CONC_D0,
    GS_CONC_D1,
    10,
  );
  const rightCornerConcoursePath = buildCornerStripPath(
    1,
    0,
    1,
    OF_CONC_R0,
    OF_CONC_R1,
    GS_CONC_D0,
    GS_CONC_D1,
    10,
  );
  const leftCornerUpperPath = buildCornerStripPath(
    -1,
    0,
    1,
    OF_UPPER_R0,
    OF_UPPER_R1,
    GS_UPPER_D0,
    GS_UPPER_D1,
    10,
  );
  const rightCornerUpperPath = buildCornerStripPath(
    1,
    0,
    1,
    OF_UPPER_R0,
    OF_UPPER_R1,
    GS_UPPER_D0,
    GS_UPPER_D1,
    10,
  );

  // Center-Field Concrete Plazas flanking the central Scoreboard
  const leftPlazaPath = buildOutfieldStripPath(
    -UPPER_PLAZA_HALF_ANGLE - 0.015,
    -BATTER_EYE_HALF_ANGLE + 0.03,
    OF_CONC_R0 - 1,
    OF_UPPER_R1 + 1,
    10,
  );
  const rightPlazaPath = buildOutfieldStripPath(
    BATTER_EYE_HALF_ANGLE - 0.03,
    UPPER_PLAZA_HALF_ANGLE + 0.015,
    OF_CONC_R0 - 1,
    OF_UPPER_R1 + 1,
    10,
  );

  // Dead-Center Batter's Eye directly behind the 405 marker
  const batterEyePath = buildOutfieldStripPath(
    -BATTER_EYE_HALF_ANGLE,
    BATTER_EYE_HALF_ANGLE,
    OF_LOWER_R0,
    254.5,
    12,
  );
  const batterEyeSlats: string[] = [];
  for (const r of [237.5, 242, 246.5, 251]) {
    const pts: Pt[] = [];
    for (let i = 0; i <= 10; i++) {
      const th =
        -BATTER_EYE_HALF_ANGLE * 0.9 +
        ((BATTER_EYE_HALF_ANGLE * 1.8) * i) / 10;
      pts.push(evalOutfieldPt(th, r));
    }
    batterEyeSlats.push(buildPolylinePath(pts));
  }

  // Concentric stepped seating tier lines (dark riser + subtle empty-seat bench highlight)
  const rowLineParts: string[] = [];
  const rowHighlightParts: string[] = [];
  for (const d of [5, 9.5, 14, 18.5, 23, 27, 42, 46.5, 51, 55.5, 59]) {
    const pts: Pt[] = [];
    const hiPts: Pt[] = [];
    for (let i = 0; i <= 48; i++) {
      const s = (GRANDSTAND_TOTAL_LEN * i) / 48;
      pts.push(evalGrandstandPt(s, d));
      hiPts.push(evalGrandstandPt(s, d - 1.1));
    }
    rowLineParts.push(buildPolylinePath(pts));
    rowHighlightParts.push(buildPolylinePath(hiPts));
  }
  for (const r of [238, 243.5, 249, 254.5, 260, 264.5]) {
    const lfPts: Pt[] = [];
    const rfPts: Pt[] = [];
    const lfHi: Pt[] = [];
    const rfHi: Pt[] = [];
    for (let i = 0; i <= 18; i++) {
      const thL =
        -OUTFIELD_POLE_ANGLE_RAD +
        ((-BATTER_EYE_HALF_ANGLE + OUTFIELD_POLE_ANGLE_RAD) * i) / 18;
      lfPts.push(evalOutfieldPt(thL, r));
      lfHi.push(evalOutfieldPt(thL, r - 1.1));
      const thR =
        BATTER_EYE_HALF_ANGLE +
        ((OUTFIELD_POLE_ANGLE_RAD - BATTER_EYE_HALF_ANGLE) * i) / 18;
      rfPts.push(evalOutfieldPt(thR, r));
      rfHi.push(evalOutfieldPt(thR, r - 1.1));
    }
    rowLineParts.push(buildPolylinePath(lfPts), buildPolylinePath(rfPts));
    rowHighlightParts.push(buildPolylinePath(lfHi), buildPolylinePath(rfHi));
  }
  for (const r of [281.5, 286.5, 291.5, 296.5]) {
    const lfPts: Pt[] = [];
    const rfPts: Pt[] = [];
    const lfHi: Pt[] = [];
    const rfHi: Pt[] = [];
    for (let i = 0; i <= 16; i++) {
      const thL =
        -OUTFIELD_POLE_ANGLE_RAD +
        ((-UPPER_PLAZA_HALF_ANGLE + OUTFIELD_POLE_ANGLE_RAD) * i) / 16;
      lfPts.push(evalOutfieldPt(thL, r));
      lfHi.push(evalOutfieldPt(thL, r - 1.1));
      const thR =
        UPPER_PLAZA_HALF_ANGLE +
        ((OUTFIELD_POLE_ANGLE_RAD - UPPER_PLAZA_HALF_ANGLE) * i) / 16;
      rfPts.push(evalOutfieldPt(thR, r));
      rfHi.push(evalOutfieldPt(thR, r - 1.1));
    }
    rowLineParts.push(buildPolylinePath(lfPts), buildPolylinePath(rfPts));
    rowHighlightParts.push(buildPolylinePath(lfHi), buildPolylinePath(rfHi));
  }
  // Stepped empty-seat tier lines across left & right foul-corner connector wedges
  for (const side of [-1, 1] as const) {
    for (const f of [0.18, 0.34, 0.5, 0.66, 0.82]) {
      const ofR = OF_LOWER_R0 + (OF_LOWER_R1 - OF_LOWER_R0) * f;
      const gsD = GS_LOWER_D0 + (GS_LOWER_D1 - GS_LOWER_D0) * f;
      const pts: Pt[] = [];
      const hiPts: Pt[] = [];
      for (let i = 0; i <= 8; i++) {
        pts.push(evalCornerWedgePt(side, i / 8, ofR, gsD));
        hiPts.push(evalCornerWedgePt(side, i / 8, ofR - 1.0, gsD - 1.0));
      }
      rowLineParts.push(buildPolylinePath(pts));
      rowHighlightParts.push(buildPolylinePath(hiPts));
    }
    for (const f of [0.22, 0.48, 0.74]) {
      const ofR = OF_UPPER_R0 + (OF_UPPER_R1 - OF_UPPER_R0) * f;
      const gsD = GS_UPPER_D0 + (GS_UPPER_D1 - GS_UPPER_D0) * f;
      const pts: Pt[] = [];
      const hiPts: Pt[] = [];
      for (let i = 0; i <= 8; i++) {
        pts.push(evalCornerWedgePt(side, i / 8, ofR, gsD));
        hiPts.push(evalCornerWedgePt(side, i / 8, ofR - 1.0, gsD - 1.0));
      }
      rowLineParts.push(buildPolylinePath(pts));
      rowHighlightParts.push(buildPolylinePath(hiPts));
    }
  }

  // Radial Concrete Stair Aisles & Dark Vomitory Tunnels
  const aisleParts: string[] = [];
  const stepParts: string[] = [];
  const vomParts: string[] = [];
  const vomHeaderParts: string[] = [];

  // 13 sections along the infield/foul grandstand -> 12 interior aisles
  const gsSections = 13;
  const grandstandAisleS: number[] = [];
  for (let i = 1; i < gsSections; i++) {
    const s = (GRANDSTAND_TOTAL_LEN * i) / gsSections;
    grandstandAisleS.push(s);
    const halfW = 2.05;

    // Lower deck radial aisle
    aisleParts.push(
      buildGrandstandStripPath(s - halfW, s + halfW, GS_LOWER_D0 + 1, GS_LOWER_D1 + 0.5, 2),
    );
    // Upper deck radial aisle
    aisleParts.push(
      buildGrandstandStripPath(s - halfW * 1.05, s + halfW * 1.05, GS_UPPER_D0, GS_UPPER_D1, 2),
    );

    // Subtle concrete stair step ticks
    for (const dStep of [4, 8, 12, 16, 20, 42, 46, 50, 54, 58]) {
      const p0 = evalGrandstandPt(s - halfW * 0.85, dStep);
      const p1 = evalGrandstandPt(s + halfW * 0.85, dStep);
      stepParts.push(`M ${fmt(p0.x)} ${fmt(p0.y)} L ${fmt(p1.x)} ${fmt(p1.y)}`);
    }

    // Dark recessed vomitory portal at top of lower-deck aisle & upper-deck aisle
    const vW = 3.2;
    vomParts.push(
      buildGrandstandStripPath(s - vW, s + vW, GS_LOWER_D1 - 5.2, GS_LOWER_D1 + 0.3, 2),
    );
    vomHeaderParts.push(
      buildGrandstandStripPath(s - vW - 0.5, s + vW + 0.5, GS_LOWER_D1 - 6.4, GS_LOWER_D1 - 5.0, 2),
    );
    if (i % 2 === 1) {
      vomParts.push(
        buildGrandstandStripPath(s - vW, s + vW, GS_UPPER_D0 - 0.2, GS_UPPER_D0 + 4.8, 2),
      );
      vomHeaderParts.push(
        buildGrandstandStripPath(s - vW - 0.5, s + vW + 0.5, GS_UPPER_D0 + 4.7, GS_UPPER_D0 + 6.0, 2),
      );
    }
  }

  // Outfield lower bleacher aisles (5 sections per side -> 4 interior aisles)
  const ofLowerSections = 5;
  const outfieldLowerLeftAngles: number[] = [];
  const outfieldLowerRightAngles: number[] = [];
  const ofHalfAng = 0.0085;
  for (let i = 1; i < ofLowerSections; i++) {
    const thL =
      -OUTFIELD_POLE_ANGLE_RAD +
      ((-BATTER_EYE_HALF_ANGLE + OUTFIELD_POLE_ANGLE_RAD) * i) / ofLowerSections;
    const thR =
      BATTER_EYE_HALF_ANGLE +
      ((OUTFIELD_POLE_ANGLE_RAD - BATTER_EYE_HALF_ANGLE) * i) / ofLowerSections;
    outfieldLowerLeftAngles.push(thL);
    outfieldLowerRightAngles.push(thR);

    for (const th of [thL, thR]) {
      aisleParts.push(
        buildOutfieldStripPath(
          th - ofHalfAng,
          th + ofHalfAng,
          OF_LOWER_R0 + 1,
          OF_LOWER_R1 + 0.5,
          2,
        ),
      );
      for (const rStep of [237, 242, 247, 252, 257]) {
        const p0 = evalOutfieldPt(th - ofHalfAng * 0.8, rStep);
        const p1 = evalOutfieldPt(th + ofHalfAng * 0.8, rStep);
        stepParts.push(`M ${fmt(p0.x)} ${fmt(p0.y)} L ${fmt(p1.x)} ${fmt(p1.y)}`);
      }
      vomParts.push(
        buildOutfieldStripPath(
          th - ofHalfAng * 1.45,
          th + ofHalfAng * 1.45,
          OF_LOWER_R1 - 5.5,
          OF_LOWER_R1 + 0.4,
          2,
        ),
      );
      vomHeaderParts.push(
        buildOutfieldStripPath(
          th - ofHalfAng * 1.6,
          th + ofHalfAng * 1.6,
          OF_LOWER_R1 - 6.8,
          OF_LOWER_R1 - 5.4,
          2,
        ),
      );
    }
  }

  // Outfield upper deck aisles (4 sections per side -> 3 interior aisles)
  const ofUpperSections = 4;
  const outfieldUpperLeftAngles: number[] = [];
  const outfieldUpperRightAngles: number[] = [];
  const ofUpHalfAng = 0.008;
  for (let i = 1; i < ofUpperSections; i++) {
    const thL =
      -OUTFIELD_POLE_ANGLE_RAD +
      ((-UPPER_PLAZA_HALF_ANGLE + OUTFIELD_POLE_ANGLE_RAD) * i) / ofUpperSections;
    const thR =
      UPPER_PLAZA_HALF_ANGLE +
      ((OUTFIELD_POLE_ANGLE_RAD - UPPER_PLAZA_HALF_ANGLE) * i) / ofUpperSections;
    outfieldUpperLeftAngles.push(thL);
    outfieldUpperRightAngles.push(thR);

    for (const th of [thL, thR]) {
      aisleParts.push(
        buildOutfieldStripPath(
          th - ofUpHalfAng,
          th + ofUpHalfAng,
          OF_UPPER_R0,
          OF_UPPER_R1,
          2,
        ),
      );
      for (const rStep of [281, 286, 291, 296]) {
        const p0 = evalOutfieldPt(th - ofUpHalfAng * 0.8, rStep);
        const p1 = evalOutfieldPt(th + ofUpHalfAng * 0.8, rStep);
        stepParts.push(`M ${fmt(p0.x)} ${fmt(p0.y)} L ${fmt(p1.x)} ${fmt(p1.y)}`);
      }
      if (i !== 2) {
        vomParts.push(
          buildOutfieldStripPath(
            th - ofUpHalfAng * 1.45,
            th + ofUpHalfAng * 1.45,
            OF_UPPER_R0 - 0.2,
            OF_UPPER_R0 + 4.8,
            2,
          ),
        );
      }
    }
  }

  // Foul-corner radial concrete divider aisles at t = 0.5 on left & right corners
  for (const side of [-1, 1] as const) {
    aisleParts.push(
      buildCornerStripPath(
        side,
        0.44,
        0.56,
        OF_LOWER_R0 + 1,
        OF_LOWER_R1 + 0.5,
        GS_LOWER_D0 + 1,
        GS_LOWER_D1 + 0.5,
        2,
      ),
    );
    aisleParts.push(
      buildCornerStripPath(
        side,
        0.44,
        0.56,
        OF_UPPER_R0,
        OF_UPPER_R1,
        GS_UPPER_D0,
        GS_UPPER_D1,
        2,
      ),
    );
  }

  // Recessed 3rd-Base & 1st-Base Dugouts nestled along the inner retaining walls
  const dugoutRanges: Array<[number, number]> = [
    [138, 192], // 3rd-base dugout (left side, between 3B & Home)
    [GRANDSTAND_TOTAL_LEN - 192, GRANDSTAND_TOTAL_LEN - 138], // 1st-base dugout (right side)
  ];
  const dugouts = dugoutRanges.map(([s0, s1]) => ({
    interiorPath: buildGrandstandStripPath(s0, s1, -3.4, 1.5, 4),
    roofPath: buildGrandstandStripPath(s0 - 1.5, s1 + 1.5, 0.8, 7.2, 4),
    lipPath: buildGrandstandStripPath(s0 - 1.5, s1 + 1.5, -0.4, 1.1, 4),
  }));

  // 4 Crisp Stadium Floodlight Banks along the outer rim
  const lightTowers: Array<{cx: number; cy: number; angleDeg: number}> = [
    (() => {
      const p = evalOutfieldPt(-0.66, OF_RIM_R - 1.5);
      return {cx: p.x, cy: p.y, angleDeg: -38};
    })(),
    (() => {
      const p = evalOutfieldPt(0.66, OF_RIM_R - 1.5);
      return {cx: p.x, cy: p.y, angleDeg: 38};
    })(),
    (() => {
      const p = evalGrandstandPt(125, GS_RIM_D - 1.5);
      return {cx: p.x, cy: p.y, angleDeg: 51};
    })(),
    (() => {
      const p = evalGrandstandPt(GRANDSTAND_TOTAL_LEN - 125, GS_RIM_D - 1.5);
      return {cx: p.x, cy: p.y, angleDeg: -51};
    })(),
  ];

  return {
    outerShadowPath,
    outerRimPath,
    innerRimHighlightPath,
    lowerGrandstandPath,
    midConcoursePath,
    upperGrandstandPath,
    upperFasciaRibbonPath,
    lfLowerBleachersPath,
    rfLowerBleachersPath,
    lfConcoursePath,
    rfConcoursePath,
    lfUpperDeckPath,
    rfUpperDeckPath,
    lfUpperFasciaPath,
    rfUpperFasciaPath,
    leftCornerLowerPath,
    rightCornerLowerPath,
    leftCornerConcoursePath,
    rightCornerConcoursePath,
    leftCornerUpperPath,
    rightCornerUpperPath,
    leftPlazaPath,
    rightPlazaPath,
    batterEyePath,
    batterEyeSlatsPath: batterEyeSlats.join(' '),
    rowLinesPath: rowLineParts.join(' '),
    rowHighlightPath: rowHighlightParts.join(' '),
    aislesPath: aisleParts.join(' '),
    aisleStepsPath: stepParts.join(' '),
    vomitoriesPath: vomParts.join(' '),
    vomitoryHeadersPath: vomHeaderParts.join(' '),
    dugouts,
    lightTowers,
    grandstandAisleS,
    outfieldLowerLeftAngles,
    outfieldLowerRightAngles,
    outfieldUpperLeftAngles,
    outfieldUpperRightAngles,
  };
}

const STATIC_ARCHITECTURE = buildStaticStadiumArchitecture();

/**
 * Generates crisp flat-vector spectators dynamically matched to the game's
 * live attendance percentage (`0-100%`) across 7 realistic density tiers,
 * filling prime seats first (home plate -> 1st/3rd dugouts -> foul corners ->
 * outfield bleachers -> upper decks -> concourse plazas) with front-row priority
 * and natural 2-5 fan pocket/cluster coherence — batched into <= 14 static SVG
 * `<path>` strings for effortless 60fps mobile rendering.
 */
function buildBatchedSpectators(
  homeTeamId: string,
  primaryColor: string,
  secondaryColor: string,
  accentColor: string,
  attendancePct: number,
  gameSeed: string,
): BatchedSpectatorPaths {
  const density = resolveCrowdDensityProfile(attendancePct);
  const occRng = createRng(hashString(`occ|${gameSeed}|${homeTeamId}`));
  const attireRng = createRng(
    hashString(`att|${gameSeed}|${homeTeamId}|${primaryColor}`),
  );

  // 10 crisp flat-vector shirt/jersey attire buckets (home team heavily represented!)
  const shirtColors = [
    primaryColor || '#0F766E', // 0: Home team primary jersey (22%)
    accentColor || secondaryColor || '#38BDF8', // 1: Home bright accent (10%)
    '#EAE7DE', // 2: Crisp off-white / cream jersey (18%)
    '#9CAAB8', // 3: Light slate / heather gray (12%)
    '#1F3A5C', // 4: Classic ballpark navy (10%)
    '#4A7CA6', // 5: Denim / steel blue (8%)
    '#C44B4B', // 6: Warm ballpark red (7%)
    '#D9A852', // 7: Gold / tan (5%)
    '#2E7D6B', // 8: Forest teal (4%)
    '#3B4D5F', // 9: Charcoal jacket (4%)
  ];
  const shirtCumWeights = [0.22, 0.32, 0.50, 0.62, 0.72, 0.80, 0.87, 0.92, 0.96, 1.0];

  // 4 crisp head / cap tone buckets
  const headColors = [
    '#ECC6A6', // light warm skin
    '#C9946C', // medium warm skin
    '#8B5B3E', // deep warm skin
    primaryColor || '#1D4ED8', // home team cap!
  ];
  const headCumWeights = [0.34, 0.64, 0.84, 1.0];

  const shirtPaths: string[][] = shirtColors.map(() => []);
  const headPaths: string[][] = headColors.map(() => []);
  let totalFans = 0;
  let totalSeats = 0;

  const pickBucket = (weights: number[]): number => {
    const r = attireRng();
    for (let i = 0; i < weights.length; i++) {
      if (r <= weights[i]) return i;
    }
    return weights.length - 1;
  };

  const addFan = (
    x: number,
    y: number,
    inwardX: number,
    inwardY: number,
    scale = 1.0,
  ) => {
    const sIdx = pickBucket(shirtCumWeights);
    const hIdx = pickBucket(headCumWeights);
    const jx = (attireRng() - 0.5) * 0.72;
    const jy = (attireRng() - 0.5) * 0.72;
    const fx = x + jx;
    const fy = y + jy;
    // Slightly flat shoulder/torso oval + head dot shifted subtly toward the field
    pushOval(shirtPaths[sIdx], fx, fy, 1.5 * scale, 1.15 * scale);
    pushCircle(
      headPaths[hIdx],
      fx + inwardX * 0.45 * scale,
      fy + inwardY * 0.45 * scale,
      0.82 * scale,
    );
    totalFans += 1;
  };

  /**
   * Computes a seat's marginal occupancy probability from its seating zone's
   * tier target rate, front-row proximity (`0 = front row`, `1 = back row`),
   * center/infield proximity (`0 = prime center`, `1 = outer edge`), and a
   * subtle per-section affinity jitter. Preserves the zone's target mean across rows.
   */
  const computeSeatProb = (
    zone: StadiumSeatingZone,
    rowProximity: number,
    centerBias: number,
    sectionAffinity: number,
  ): number => {
    const baseRate = density.rates[zone];
    if (baseRate <= 0) return 0;
    if (baseRate >= 0.996) return 1;
    const damp = 1 - baseRate;
    const rowMult = 1 + (0.5 - rowProximity) * 0.84 * damp;
    const centerMult = 1 + (0.5 - centerBias) * 0.24 * damp;
    const secMult = 1 + sectionAffinity * 0.26 * damp;
    return Math.max(0.002, Math.min(0.998, baseRate * rowMult * centerMult * secMult));
  };

  /**
   * Stationary 2-state Markov chain along a seating row so fans naturally sit in
   * organic pockets of 2-5 (couples, families, friend groups) while maintaining
   * exact marginal probability `pSeat`.
   */
  const sampleRowSeat = (
    pSeat: number,
    prevOccupied: boolean | null,
  ): boolean => {
    if (pSeat <= 0) return false;
    if (pSeat >= 0.998) return true;
    if (prevOccupied === null) {
      return occRng() < pSeat;
    }
    const c = density.clusterCoherence;
    const pCond = prevOccupied ? pSeat + c * (1 - pSeat) : pSeat * (1 - c);
    return occRng() < pCond;
  };

  const arch = STATIC_ARCHITECTURE;
  const midS = GRANDSTAND_TOTAL_LEN / 2;

  const approxArcLengthAtDepth = (s0: number, s1: number, d: number): number => {
    const segs = 4;
    let total = 0;
    let prev = evalGrandstandPt(s0, d);
    for (let i = 1; i <= segs; i++) {
      const cur = evalGrandstandPt(s0 + ((s1 - s0) * i) / segs, d);
      total += Math.hypot(cur.x - prev.x, cur.y - prev.y);
      prev = cur;
    }
    return total;
  };

  const classifyLowerGrandstand = (
    s: number,
  ): {zone: StadiumSeatingZone; centerBias: number} => {
    const dist = Math.abs(s - midS);
    if (dist <= 78) {
      return {zone: 'home_plate_lower', centerBias: dist / 78};
    }
    if (dist <= 192) {
      return {zone: 'dugout_infield_lower', centerBias: (dist - 78) / 114};
    }
    return {
      zone: 'foul_corner_lower',
      centerBias: Math.min(1, (dist - 192) / Math.max(1, midS - 192)),
    };
  };

  // 1. INFIELD & FOUL-LINE LOWER GRANDSTAND (13 sections × 7 dense rows)
  const gsBounds = [0, ...arch.grandstandAisleS, GRANDSTAND_TOTAL_LEN];
  const gsLowerRows = [3.6, 7.6, 11.6, 15.6, 19.6, 23.6, 27.0];
  for (let sec = 0; sec < gsBounds.length - 1; sec++) {
    const sMin = gsBounds[sec] + (sec === 0 ? 2.4 : 3.6);
    const sMax = gsBounds[sec + 1] - (sec === gsBounds.length - 2 ? 2.4 : 3.6);
    const sectionAffinity = occRng() * 2 - 1;
    for (let rowIdx = 0; rowIdx < gsLowerRows.length; rowIdx++) {
      const d = gsLowerRows[rowIdx];
      const rowProximity = rowIdx / Math.max(1, gsLowerRows.length - 1);
      // Avoid dugout roof footprints along rows 1-2 near 3rd & 1st base
      const isDugoutRow = d < 8.5;
      // Leave clean margin around vomitories on back 2 rows
      const vomPad = d >= 22.5 ? 2.2 : 0;
      const effMin = sMin + vomPad;
      const effMax = sMax - vomPad;
      const span = effMax - effMin;
      if (span <= 2) continue;

      const physicalSpan = approxArcLengthAtDepth(effMin, effMax, d);
      const seatSpacing = 3.55;
      const count = Math.max(2, Math.floor(physicalSpan / seatSpacing));
      let prevOccupied: boolean | null = null;
      for (let k = 0; k <= count; k++) {
        const s = effMin + (span * k) / Math.max(1, count);
        if (
          isDugoutRow &&
          ((s >= 135 && s <= 195) ||
            (s >= GRANDSTAND_TOTAL_LEN - 195 && s <= GRANDSTAND_TOTAL_LEN - 135))
        ) {
          prevOccupied = null;
          continue;
        }
        totalSeats += 1;
        const {zone, centerBias} = classifyLowerGrandstand(s);
        const pSeat = computeSeatProb(zone, rowProximity, centerBias, sectionAffinity);
        const occupied = sampleRowSeat(pSeat, prevOccupied);
        prevOccupied = occupied;
        if (!occupied) continue;
        const base = evalGrandstandBase(s);
        addFan(
          base.x + base.nx * d,
          base.y + base.ny * d,
          -base.nx,
          -base.ny,
          0.98,
        );
      }
    }
  }

  // 2. INFIELD & FOUL-LINE UPPER GRANDSTAND (13 sections × 5 dense rows)
  const gsUpperRows = [41.2, 45.2, 49.2, 53.2, 57.2];
  for (let sec = 0; sec < gsBounds.length - 1; sec++) {
    const sMin = gsBounds[sec] + (sec === 0 ? 2.5 : 3.7);
    const sMax = gsBounds[sec + 1] - (sec === gsBounds.length - 2 ? 2.5 : 3.7);
    const sectionAffinity = occRng() * 2 - 1;
    for (let rowIdx = 0; rowIdx < gsUpperRows.length; rowIdx++) {
      const d = gsUpperRows[rowIdx];
      const rowProximity = rowIdx / Math.max(1, gsUpperRows.length - 1);
      const vomPad = d <= 44.5 ? 2.0 : 0;
      const effMin = sMin + vomPad;
      const effMax = sMax - vomPad;
      const span = effMax - effMin;
      if (span <= 2) continue;

      const physicalSpan = approxArcLengthAtDepth(effMin, effMax, d);
      const seatSpacing = 3.5;
      const count = Math.max(2, Math.floor(physicalSpan / seatSpacing));
      let prevOccupied: boolean | null = null;
      for (let k = 0; k <= count; k++) {
        const s = effMin + (span * k) / Math.max(1, count);
        totalSeats += 1;
        const centerBias = Math.min(1, Math.abs(s - midS) / Math.max(1, midS));
        const pSeat = computeSeatProb(
          'upper_deck_infield',
          rowProximity,
          centerBias,
          sectionAffinity,
        );
        const occupied = sampleRowSeat(pSeat, prevOccupied);
        prevOccupied = occupied;
        if (!occupied) continue;
        const base = evalGrandstandBase(s);
        addFan(
          base.x + base.nx * d,
          base.y + base.ny * d,
          -base.nx,
          -base.ny,
          0.95,
        );
      }
    }
  }

  // 3. LEFT & RIGHT OUTFIELD LOWER BLEACHERS (5 sections each × 7 dense rows)
  const ofLowerRows = [236.5, 241.0, 245.5, 250.0, 254.5, 259.0, 263.5];
  const ofLowerBands: Array<number[]> = [
    [-OUTFIELD_POLE_ANGLE_RAD, ...arch.outfieldLowerLeftAngles, -BATTER_EYE_HALF_ANGLE],
    [BATTER_EYE_HALF_ANGLE, ...arch.outfieldLowerRightAngles, OUTFIELD_POLE_ANGLE_RAD],
  ];
  for (const band of ofLowerBands) {
    for (let sec = 0; sec < band.length - 1; sec++) {
      const a0 = band[sec] + 0.016;
      const a1 = band[sec + 1] - 0.016;
      const sectionAffinity = occRng() * 2 - 1;
      for (let rowIdx = 0; rowIdx < ofLowerRows.length; rowIdx++) {
        const r = ofLowerRows[rowIdx];
        const rowProximity = rowIdx / Math.max(1, ofLowerRows.length - 1);
        const vomAngPad = r >= 258.5 ? 0.01 : 0;
        const effA0 = a0 + vomAngPad;
        const effA1 = a1 - vomAngPad;
        const arcPx = (effA1 - effA0) * r;
        if (arcPx <= 3) continue;
        const count = Math.max(2, Math.floor(arcPx / 3.6));
        let prevOccupied: boolean | null = null;
        for (let k = 0; k <= count; k++) {
          totalSeats += 1;
          const th = effA0 + ((effA1 - effA0) * k) / Math.max(1, count);
          const absTh = Math.abs(th);
          const centerBias = Math.min(
            1,
            Math.max(
              0,
              (absTh - BATTER_EYE_HALF_ANGLE) /
                Math.max(0.01, OUTFIELD_POLE_ANGLE_RAD - BATTER_EYE_HALF_ANGLE),
            ),
          );
          const pSeat = computeSeatProb(
            'outfield_bleachers',
            rowProximity,
            0.35 + centerBias * 0.3,
            sectionAffinity,
          );
          const occupied = sampleRowSeat(pSeat, prevOccupied);
          prevOccupied = occupied;
          if (!occupied) continue;
          const pt = evalOutfieldPt(th, r);
          addFan(pt.x, pt.y, -Math.sin(th), Math.cos(th), 0.96);
        }
      }
    }
  }

  // 4. LEFT & RIGHT OUTFIELD UPPER DECKS (4 sections each × 5 dense rows)
  const ofUpperRows = [280.2, 284.7, 289.2, 293.7, 298.2];
  const ofUpperBands: Array<number[]> = [
    [-OUTFIELD_POLE_ANGLE_RAD, ...arch.outfieldUpperLeftAngles, -UPPER_PLAZA_HALF_ANGLE],
    [UPPER_PLAZA_HALF_ANGLE, ...arch.outfieldUpperRightAngles, OUTFIELD_POLE_ANGLE_RAD],
  ];
  for (const band of ofUpperBands) {
    for (let sec = 0; sec < band.length - 1; sec++) {
      const a0 = band[sec] + 0.016;
      const a1 = band[sec + 1] - 0.016;
      const sectionAffinity = occRng() * 2 - 1;
      for (let rowIdx = 0; rowIdx < ofUpperRows.length; rowIdx++) {
        const r = ofUpperRows[rowIdx];
        const rowProximity = rowIdx / Math.max(1, ofUpperRows.length - 1);
        const vomAngPad = r <= 283.5 ? 0.009 : 0;
        const effA0 = a0 + vomAngPad;
        const effA1 = a1 - vomAngPad;
        const arcPx = (effA1 - effA0) * r;
        if (arcPx <= 3) continue;
        const count = Math.max(2, Math.floor(arcPx / 3.6));
        let prevOccupied: boolean | null = null;
        for (let k = 0; k <= count; k++) {
          totalSeats += 1;
          const th = effA0 + ((effA1 - effA0) * k) / Math.max(1, count);
          const pSeat = computeSeatProb(
            'upper_deck_outfield',
            rowProximity,
            0.5,
            sectionAffinity,
          );
          const occupied = sampleRowSeat(pSeat, prevOccupied);
          prevOccupied = occupied;
          if (!occupied) continue;
          const pt = evalOutfieldPt(th, r);
          addFan(pt.x, pt.y, -Math.sin(th), Math.cos(th), 0.92);
        }
      }
    }
  }

  // 5. LEFT & RIGHT FOUL-CORNER CONNECTOR STANDS (Lower + Upper)
  const cornerSubs: Array<[number, number]> = [
    [0.08, 0.39],
    [0.61, 0.92],
  ];
  for (const side of [-1, 1] as const) {
    const lowerCornerAffinity = occRng() * 2 - 1;
    // Lower corner rows
    for (let rowIdx = 0; rowIdx < 6; rowIdx++) {
      const rowProximity = rowIdx / 5;
      const f = (rowIdx + 0.6) / 6.3;
      const ofR = OF_LOWER_R0 + (OF_LOWER_R1 - OF_LOWER_R0) * f;
      const gsD = GS_LOWER_D0 + (GS_LOWER_D1 - GS_LOWER_D0) * f;
      for (const [t0, t1] of cornerSubs) {
        const pStart = evalCornerWedgePt(side, t0, ofR, gsD);
        const pEnd = evalCornerWedgePt(side, t1, ofR, gsD);
        const dist = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y);
        const count = Math.max(2, Math.floor(dist / 3.8));
        let prevOccupied: boolean | null = null;
        for (let k = 0; k <= count; k++) {
          totalSeats += 1;
          const t = t0 + ((t1 - t0) * k) / Math.max(1, count);
          const pSeat = computeSeatProb(
            'foul_corner_lower',
            rowProximity,
            1 - t * 0.4,
            lowerCornerAffinity,
          );
          const occupied = sampleRowSeat(pSeat, prevOccupied);
          prevOccupied = occupied;
          if (!occupied) continue;
          const pt = evalCornerWedgePt(side, t, ofR, gsD);
          addFan(pt.x, pt.y, -side * 0.8, 0.1, 0.94);
        }
      }
    }
    const upperCornerAffinity = occRng() * 2 - 1;
    // Upper corner rows
    for (let rowIdx = 0; rowIdx < 4; rowIdx++) {
      const rowProximity = rowIdx / 3;
      const f = (rowIdx + 0.6) / 4.4;
      const ofR = OF_UPPER_R0 + (OF_UPPER_R1 - OF_UPPER_R0) * f;
      const gsD = GS_UPPER_D0 + (GS_UPPER_D1 - GS_UPPER_D0) * f;
      for (const [t0, t1] of cornerSubs) {
        const pStart = evalCornerWedgePt(side, t0, ofR, gsD);
        const pEnd = evalCornerWedgePt(side, t1, ofR, gsD);
        const dist = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y);
        const count = Math.max(2, Math.floor(dist / 3.8));
        let prevOccupied: boolean | null = null;
        for (let k = 0; k <= count; k++) {
          totalSeats += 1;
          const t = t0 + ((t1 - t0) * k) / Math.max(1, count);
          const pSeat = computeSeatProb(
            'upper_deck_outfield',
            rowProximity,
            0.65,
            upperCornerAffinity,
          );
          const occupied = sampleRowSeat(pSeat, prevOccupied);
          prevOccupied = occupied;
          if (!occupied) continue;
          const pt = evalCornerWedgePt(side, t, ofR, gsD);
          addFan(pt.x, pt.y, -side * 0.8, 0.1, 0.9);
        }
      }
    }
  }

  // 6. WALKING / STANDING SPECTATORS ON THE CONCRETE PLAZAS & CONCOURSES (scaled by concourse_plaza zone rate)
  const plazaRate = density.rates.concourse_plaza;
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 13; i++) {
      const th =
        side *
        (BATTER_EYE_HALF_ANGLE +
          0.02 +
          occRng() * (UPPER_PLAZA_HALF_ANGLE - BATTER_EYE_HALF_ANGLE - 0.035));
      const r = OF_CONC_R0 + 4 + occRng() * (OF_UPPER_R1 - OF_CONC_R0 - 8);
      totalSeats += 1;
      if (plazaRate <= 0 || occRng() >= plazaRate) continue;
      const pt = evalOutfieldPt(th, r);
      addFan(pt.x, pt.y, -Math.sin(th), Math.cos(th), 0.95);
    }
  }
  for (let i = 0; i < 12; i++) {
    const s = 24 + occRng() * (GRANDSTAND_TOTAL_LEN - 48);
    const d = GS_CONC_D0 + 2.5 + occRng() * 3.0;
    totalSeats += 1;
    if (plazaRate <= 0 || occRng() >= plazaRate) continue;
    const base = evalGrandstandBase(s);
    addFan(base.x + base.nx * d, base.y + base.ny * d, -base.nx, -base.ny, 0.88);
  }

  return {
    shirtBuckets: shirtColors
      .map((color, idx) => ({color, d: shirtPaths[idx].join('')}))
      .filter((b) => b.d.length > 0),
    headBuckets: headColors
      .map((color, idx) => ({color, d: headPaths[idx].join('')}))
      .filter((b) => b.d.length > 0),
    totalFans,
    totalSeats,
    tier: density.tier,
    tierLabel: density.label,
  };
}

// ============================================================================
// MAIN EXPORTED STADIUM BOWL LAYER (RENDERED DIRECTLY BEHIND PLAYING FIELD)
// ============================================================================

export function GameDayStadiumLayer({
  homeTeamId,
  homeTeamCode,
  primaryColor,
  secondaryColor,
  accentColor,
  attendancePct = 100,
  gameSeed,
}: {
  homeTeamId: string;
  homeTeamCode: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  attendancePct?: number;
  gameSeed?: string;
}) {
  const safePrimary = primaryColor || '#0F766E';
  const safeSecondary = secondaryColor || '#EAB308';
  const safeAccent = accentColor || safeSecondary;
  const clampedAttendancePct = Math.max(
    0,
    Math.min(100, Math.round(Number.isFinite(attendancePct) ? attendancePct : 100)),
  );
  const resolvedGameSeed = gameSeed || homeTeamId;

  const spectators = useMemo(
    () =>
      buildBatchedSpectators(
        homeTeamId,
        safePrimary,
        safeSecondary,
        safeAccent,
        clampedAttendancePct,
        resolvedGameSeed,
      ),
    [
      homeTeamId,
      safePrimary,
      safeSecondary,
      safeAccent,
      clampedAttendancePct,
      resolvedGameSeed,
    ],
  );

  const arch = STATIC_ARCHITECTURE;

  return (
    <g
      data-testid="gameday-stadium-bowl"
      data-spectator-count={spectators.totalFans}
      data-seat-capacity={spectators.totalSeats}
      data-attendance-pct={clampedAttendancePct}
      data-crowd-tier={spectators.tier}>
      {/* 1. Deep Obsidian-Slate Exterior Backdrop (covers full uncropped [-40, 500] range) */}
      <rect
        x={STADIUM_VIEWBOX_FULL_MIN_X}
        y={STADIUM_VIEWBOX_MIN_Y}
        width={STADIUM_VIEWBOX_FULL_WIDTH}
        height={STADIUM_VIEWBOX_HEIGHT}
        fill={PALETTE.exteriorBg}
      />

      {/* 2. Stadium Exterior Footprint Drop Shadow & Concrete Parapet Rim */}
      <path d={arch.outerShadowPath} fill={PALETTE.exteriorShadow} />
      <path
        d={arch.outerRimPath}
        fill={PALETTE.rimFill}
        stroke={PALETTE.outline}
        strokeWidth="1.6"
      />
      <path
        d={arch.innerRimHighlightPath}
        fill="none"
        stroke={PALETTE.rimTop}
        strokeWidth="1.1"
        strokeOpacity="0.85"
      />

      {/* 3. Multi-Deck Structural Seating Tier Backing (Lower + Upper + Corners + Outfield) */}
      <g stroke={PALETTE.outlineMid} strokeWidth="0.9">
        <path d={arch.upperGrandstandPath} fill={PALETTE.upperDeckFill} />
        <path d={arch.leftCornerUpperPath} fill={PALETTE.upperDeckFill} />
        <path d={arch.rightCornerUpperPath} fill={PALETTE.upperDeckFill} />
        <path d={arch.lfUpperDeckPath} fill={PALETTE.upperDeckFill} />
        <path d={arch.rfUpperDeckPath} fill={PALETTE.upperDeckFill} />

        <path d={arch.lowerGrandstandPath} fill={PALETTE.lowerDeckFill} />
        <path d={arch.leftCornerLowerPath} fill={PALETTE.lowerDeckFill} />
        <path d={arch.rightCornerLowerPath} fill={PALETTE.lowerDeckFill} />
        <path d={arch.lfLowerBleachersPath} fill={PALETTE.outfieldDeckFill} />
        <path d={arch.rfLowerBleachersPath} fill={PALETTE.outfieldDeckFill} />
      </g>

      {/* 4. Concentric Tiered Seating Riser & Empty-Seat Row Lines (Clearly Visible Beneath Empty Sections) */}
      <path
        d={arch.rowHighlightPath}
        fill="none"
        stroke={PALETTE.seatTierHighlight}
        strokeWidth="0.75"
        strokeOpacity="0.52"
      />
      <path
        d={arch.rowLinesPath}
        fill="none"
        stroke={PALETTE.lowerDeckRowLine}
        strokeWidth="1.05"
        strokeOpacity="0.92"
      />

      {/* 5. Warm Stone Concrete Concourse Walkways & Center-Field Plazas */}
      <g stroke={PALETTE.outlineMid} strokeWidth="0.85">
        <path d={arch.midConcoursePath} fill={PALETTE.concrete} />
        <path d={arch.leftCornerConcoursePath} fill={PALETTE.concrete} />
        <path d={arch.rightCornerConcoursePath} fill={PALETTE.concrete} />
        <path d={arch.lfConcoursePath} fill={PALETTE.concrete} />
        <path d={arch.rfConcoursePath} fill={PALETTE.concrete} />
        <path d={arch.leftPlazaPath} fill={PALETTE.concreteLight} />
        <path d={arch.rightPlazaPath} fill={PALETTE.concreteLight} />
      </g>

      {/* 6. Subtle Team-Color Upper-Deck Fascia Ribbon */}
      <g opacity="0.92">
        <path
          d={arch.upperFasciaRibbonPath}
          fill={safePrimary}
          stroke={PALETTE.outline}
          strokeWidth="0.7"
        />
        <path
          d={arch.lfUpperFasciaPath}
          fill={safePrimary}
          stroke={PALETTE.outline}
          strokeWidth="0.7"
        />
        <path
          d={arch.rfUpperFasciaPath}
          fill={safePrimary}
          stroke={PALETTE.outline}
          strokeWidth="0.7"
        />
      </g>

      {/* 7. Radial Concrete Stairways / Aisles & Dark Vomitory Entry Portals */}
      <path
        d={arch.aislesPath}
        fill={PALETTE.concreteLight}
        stroke={PALETTE.outlineMid}
        strokeWidth="0.65"
      />
      <path
        d={arch.aisleStepsPath}
        fill="none"
        stroke={PALETTE.concreteShadow}
        strokeWidth="0.6"
        strokeOpacity="0.8"
      />
      <path
        d={arch.vomitoriesPath}
        fill={PALETTE.vomitory}
        stroke={PALETTE.outline}
        strokeWidth="0.65"
      />
      <path d={arch.vomitoryHeadersPath} fill={PALETTE.concreteShadow} />

      {/* 8. Thousands of Crisp Batched Flat-Vector Spectators (~14 SVG <path> nodes total) */}
      <g data-testid="gameday-stadium-spectators" aria-hidden="true">
        {spectators.shirtBuckets.map((bucket, idx) => (
          <path key={`s-${idx}`} d={bucket.d} fill={bucket.color} />
        ))}
        {spectators.headBuckets.map((bucket, idx) => (
          <path key={`h-${idx}`} d={bucket.d} fill={bucket.color} />
        ))}
      </g>

      {/* 9. Dead-Center Dark Batter's Eye directly behind the 405 Marker */}
      <path
        d={arch.batterEyePath}
        fill={PALETTE.batterEye}
        stroke={PALETTE.outline}
        strokeWidth="1.2"
      />
      <path
        d={arch.batterEyeSlatsPath}
        fill="none"
        stroke={PALETTE.batterEyeSlat}
        strokeWidth="0.9"
      />

      {/* 10. Iconic Flat-Vector Center-Field Scoreboard & Stadium Centerpiece Structure */}
      <g data-testid="gameday-center-scoreboard">
        {/* Concrete architectural plinth & side wing piers */}
        <path
          d="M 183 34 L 187 -20 L 273 -20 L 277 34 Z"
          fill="#2D4054"
          stroke={PALETTE.outline}
          strokeWidth="1.3"
        />
        <rect
          x="184"
          y="26"
          width="92"
          height="9"
          rx="1.5"
          fill={PALETTE.concrete}
          stroke={PALETTE.outline}
          strokeWidth="1"
        />
        {/* Flanking vertical steel scoreboard light pylons */}
        <rect
          x="181"
          y="-22"
          width="8"
          height="50"
          rx="1.5"
          fill="#3E546B"
          stroke={PALETTE.outline}
          strokeWidth="1"
        />
        <rect
          x="271"
          y="-22"
          width="8"
          height="50"
          rx="1.5"
          fill="#3E546B"
          stroke={PALETTE.outline}
          strokeWidth="1"
        />
        {/* Main video scoreboard outer casing & crisp dark display screen */}
        <rect
          x="190"
          y="-25"
          width="80"
          height="50"
          rx="3"
          fill={PALETTE.scoreboardBody}
          stroke={PALETTE.outline}
          strokeWidth="1.3"
        />
        {/* Home Team Header Ribbon on Top of Scoreboard */}
        <rect
          x="192"
          y="-23"
          width="76"
          height="9"
          rx="1.5"
          fill={safePrimary}
          stroke={PALETTE.outline}
          strokeWidth="0.7"
        />
        <text
          x="230"
          y="-16.4"
          textAnchor="middle"
          fill="#F3F7FB"
          fontSize="6.5"
          fontWeight="800"
          fontFamily="monospace"
          letterSpacing="0.8">
          {homeTeamCode} PARK
        </text>
        {/* Inner Scoreboard LED Matrix Display */}
        <rect
          x="194"
          y="-12"
          width="72"
          height="33"
          rx="2"
          fill={PALETTE.scoreboardScreen}
          stroke={PALETTE.scoreboardTrim}
          strokeWidth="0.85"
        />
        {/* Crisp Miniature Flat-Vector LED Scoreboard Graphics */}
        <rect x="197" y="-8.5" width="22" height="5" rx="1" fill="#23374B" />
        <rect x="222" y="-8.5" width="41" height="5" rx="1" fill="#1B2B3B" />
        <rect x="197" y="-1.5" width="66" height="3.2" rx="0.8" fill={safeAccent} opacity="0.85" />
        <rect x="197" y="4" width="16" height="4.5" rx="0.8" fill="#2A3F54" />
        <rect x="216" y="4" width="47" height="4.5" rx="0.8" fill="#182736" />
        <rect x="197" y="10.5" width="16" height="4.5" rx="0.8" fill="#2A3F54" />
        <rect x="216" y="10.5" width="47" height="4.5" rx="0.8" fill="#182736" />
        {/* Tiny LED indicator dots */}
        <circle cx="201" cy="18.2" r="1.1" fill="#10B981" />
        <circle cx="206" cy="18.2" r="1.1" fill="#F5C242" />
        <circle cx="211" cy="18.2" r="1.1" fill="#F87171" />
        <rect x="219" y="17.2" width="44" height="2" rx="0.8" fill="#3B5269" />

        {/* Subtle Home-Team Bunting Flags flanking the top stadium rim */}
        <polygon points="169,-17 175,-19 175,-13" fill={safePrimary} />
        <polygon points="175,-19 181,-20 181,-14" fill={safeSecondary} />
        <polygon points="291,-17 285,-19 285,-13" fill={safePrimary} />
        <polygon points="285,-19 279,-20 279,-14" fill={safeSecondary} />
      </g>

      {/* 11. 4 Crisp Corner Stadium Floodlight Banks along the Outer Rim */}
      {arch.lightTowers.map((lt, idx) => (
        <g
          key={`lt-${idx}`}
          transform={`translate(${fmt(lt.cx)}, ${fmt(lt.cy)}) rotate(${lt.angleDeg})`}>
          <rect
            x="-13"
            y="-4"
            width="26"
            height="8"
            rx="2"
            fill="#253647"
            stroke={PALETTE.outline}
            strokeWidth="1"
          />
          {[-8.5, -4.2, 0, 4.2, 8.5].map((lx, i) => (
            <React.Fragment key={i}>
              <circle cx={lx} cy="-1.5" r="1.15" fill="#FAF6E8" />
              <circle cx={lx} cy="1.6" r="1.15" fill="#F5E9C2" />
            </React.Fragment>
          ))}
        </g>
      ))}

    </g>
  );
}

// Crisp inner retaining wall path along 3rd-base -> curved home backstop -> 1st-base
const INNER_FOUL_RETAINING_WALL_D = `M ${LEFT_FOUL_POLE_PT.x} ${LEFT_FOUL_POLE_PT.y} L ${LEFT_FOUL_CORNER_PT.x.toFixed(2)} ${LEFT_FOUL_CORNER_PT.y.toFixed(2)} L ${LEFT_BACKSTOP_TANGENT_PT.x.toFixed(2)} ${LEFT_BACKSTOP_TANGENT_PT.y.toFixed(2)} A ${HOME_BACKSTOP_RADIUS} ${HOME_BACKSTOP_RADIUS} 0 0 0 ${RIGHT_BACKSTOP_TANGENT_PT.x.toFixed(2)} ${RIGHT_BACKSTOP_TANGENT_PT.y.toFixed(2)} L ${RIGHT_FOUL_CORNER_PT.x.toFixed(2)} ${RIGHT_FOUL_CORNER_PT.y.toFixed(2)} L ${RIGHT_FOUL_POLE_PT.x} ${RIGHT_FOUL_POLE_PT.y}`;

const BACKSTOP_SCREEN_ARC_D = `M ${(HOME_BACKSTOP_CX - 34).toFixed(1)} ${(HOME_BACKSTOP_CY + 44.5).toFixed(1)} A ${HOME_BACKSTOP_RADIUS} ${HOME_BACKSTOP_RADIUS} 0 0 0 ${(HOME_BACKSTOP_CX + 34).toFixed(1)} ${(HOME_BACKSTOP_CY + 44.5).toFixed(1)}`;

// ============================================================================
// FOREGROUND RETAINING WALL, DUGOUTS & TALL YELLOW FOUL POLES
// (LAYERED ABOVE FIELD TURF/WALL, STRICTLY BELOW FIELDERS & BALL TRACKER)
// ============================================================================

export function GameDayFoulPolesLayer() {
  const arch = STATIC_ARCHITECTURE;
  const poleHeight = 32;
  const poles = [
    {pt: LEFT_FOUL_POLE_PT, screenDir: 1, key: 'lf-pole'},
    {pt: RIGHT_FOUL_POLE_PT, screenDir: -1, key: 'rf-pole'},
  ];

  return (
    <g data-testid="gameday-foul-poles" pointerEvents="none">
      {/* Crisp Inner Concrete Retaining Wall Framing Foul Territory */}
      <path
        d={INNER_FOUL_RETAINING_WALL_D}
        fill="none"
        stroke={PALETTE.outline}
        strokeWidth="3.6"
        strokeLinejoin="round"
      />
      <path
        d={INNER_FOUL_RETAINING_WALL_D}
        fill="none"
        stroke={PALETTE.concreteLight}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Subtle Curved Backstop Netting Accent behind Home Plate */}
      <path
        d={BACKSTOP_SCREEN_ARC_D}
        fill="none"
        stroke="#E2E8F0"
        strokeWidth="1.1"
        strokeDasharray="2.5 2.5"
        strokeOpacity="0.6"
      />

      {/* Recessed 3rd-Base & 1st-Base Dugouts along the Inner Retaining Wall */}
      {arch.dugouts.map((dug, idx) => (
        <g key={`dug-${idx}`}>
          <path
            d={dug.interiorPath}
            fill={PALETTE.dugoutInterior}
            stroke={PALETTE.outline}
            strokeWidth="0.95"
          />
          <path
            d={dug.roofPath}
            fill={PALETTE.dugoutRoof}
            stroke={PALETTE.outline}
            strokeWidth="1"
          />
          <path d={dug.lipPath} fill={PALETTE.concreteLight} />
        </g>
      ))}

      {/* Tall Crisp Yellow Foul Poles at Left (330) & Right (330) Corners */}
      {poles.map(({pt, screenDir, key}) => (
        <g key={key} transform={`translate(${pt.x}, ${pt.y})`}>
          {/* Crisp dark base anchor pad */}
          <circle
            cx="0"
            cy="0"
            r="3.8"
            fill="#102619"
            stroke="#FACC15"
            strokeWidth="1"
          />
          {/* Subtle shadow cast onto corner stand */}
          <line
            x1="0"
            y1="0"
            x2={-screenDir * 10}
            y2="-8"
            stroke="#0D1620"
            strokeWidth="2.4"
            strokeOpacity="0.42"
            strokeLinecap="round"
          />
          {/* Fair-side yellow mesh/screen wing */}
          <rect
            x={screenDir > 0 ? 1 : -5.5}
            y={-poleHeight + 3}
            width="4.5"
            height={poleHeight - 8}
            fill="#FACC15"
            fillOpacity="0.34"
            stroke="#FACC15"
            strokeWidth="0.85"
          />
          {/* Horizontal screen crossbar ticks */}
          {[-9, -15, -21, -27].map((sy) => (
            <line
              key={sy}
              x1={screenDir > 0 ? 1 : -5.5}
              y1={sy}
              x2={screenDir > 0 ? 5.5 : -1}
              y2={sy}
              stroke="#FACC15"
              strokeWidth="0.7"
              strokeOpacity="0.85"
            />
          ))}
          {/* Main vertical yellow foul pole shaft with crisp dark outline */}
          <line
            x1="0"
            y1="0"
            x2="0"
            y2={-poleHeight}
            stroke="#0D1620"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <line
            x1="0"
            y1="0"
            x2="0"
            y2={-poleHeight}
            stroke="#FACC15"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Top finial cap */}
          <circle
            cx="0"
            cy={-poleHeight}
            r="1.9"
            fill="#FEF08A"
            stroke="#0D1620"
            strokeWidth="0.8"
          />
        </g>
      ))}
    </g>
  );
}
