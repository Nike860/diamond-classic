// ============================================================================
// SHARED GAME DAY BALLPARK SVG GEOMETRY & TRAJECTORY SINGLE SOURCE OF TRUTH
// ============================================================================
// Coordinate Space: SVG viewBox="0 0 460 390"
// Spray Angle Convention:
//   -45° = Left-Field Foul Line
//     0° = Dead Center Field
//   +45° = Right-Field Foul Line

export const FIELD_VIEWBOX_WIDTH = 460;
export const FIELD_VIEWBOX_HEIGHT = 390;

// Expanded Game Day Stadium Bowl SVG coordinate frame keeping all playing-field
// coordinates 100% identical while tightly framing the 360° multi-deck seating,
// outfield bleachers, center-field scoreboard, and top ATT/DEF + storyline pills.
// Static default crops 16 units per side (-40..500 -> -24..484); dynamic framing
// adapts smoothly between full uncropped [-40, 500] (width 540) and most-cropped
// safe bounds [-10, 470] (width 480, max 30 units cropped per side).
// Top includes 26-unit band above ATT/DEF (-32) for the storyline pill (-54..-36);
// bottom sits 4 units below lowest stadium exterior shadow (y = 459 -> 463).
export const STADIUM_VIEWBOX_MIN_X = -24;
export const STADIUM_VIEWBOX_MIN_Y = -58;
export const STADIUM_VIEWBOX_WIDTH = 508;
export const STADIUM_VIEWBOX_HEIGHT = 521;
export const STADIUM_VIEWBOX = `${STADIUM_VIEWBOX_MIN_X} ${STADIUM_VIEWBOX_MIN_Y} ${STADIUM_VIEWBOX_WIDTH} ${STADIUM_VIEWBOX_HEIGHT}`;

// Dynamic horizontal framing bounds (height stays fixed at STADIUM_VIEWBOX_HEIGHT)
export const STADIUM_VIEWBOX_FULL_MIN_X = -40;
export const STADIUM_VIEWBOX_FULL_WIDTH = 540; // spans [-40, 500]
export const STADIUM_VIEWBOX_SAFE_MIN_X = -10;
export const STADIUM_VIEWBOX_SAFE_WIDTH = 480; // spans [-10, 470] (max 30/side crop)

export interface StadiumViewBox {
  minX: number;
  minY: number;
  width: number;
  height: number;
  viewBox: string;
}

/**
 * Computes a dynamic horizontal viewBox for the stadium SVG keeping height fixed
 * at `STADIUM_VIEWBOX_HEIGHT` (`521`, `minY = -58`) and clamping width to `[480, 540]`
 * so wide containers show the full uncropped `[-40, 500]` bowl and tall portrait
 * containers crop at most 30 units per side (`[-10, 470]`).
 * Falls back to static defaults when dimensions are not yet measured.
 */
export function computeDynamicStadiumViewBox(
  containerWidth: number,
  containerHeight: number,
): StadiumViewBox {
  if (
    !Number.isFinite(containerWidth) ||
    !Number.isFinite(containerHeight) ||
    containerWidth <= 0 ||
    containerHeight <= 0
  ) {
    return {
      minX: STADIUM_VIEWBOX_MIN_X,
      minY: STADIUM_VIEWBOX_MIN_Y,
      width: STADIUM_VIEWBOX_WIDTH,
      height: STADIUM_VIEWBOX_HEIGHT,
      viewBox: STADIUM_VIEWBOX,
    };
  }
  const width = Math.min(
    STADIUM_VIEWBOX_FULL_WIDTH,
    Math.max(
      STADIUM_VIEWBOX_SAFE_WIDTH,
      STADIUM_VIEWBOX_HEIGHT * (containerWidth / containerHeight),
    ),
  );
  const minX =
    STADIUM_VIEWBOX_FULL_MIN_X + (STADIUM_VIEWBOX_FULL_WIDTH - width) / 2;
  return {
    minX,
    minY: STADIUM_VIEWBOX_MIN_Y,
    width,
    height: STADIUM_VIEWBOX_HEIGHT,
    viewBox: `${minX.toFixed(2)} ${STADIUM_VIEWBOX_MIN_Y} ${width.toFixed(2)} ${STADIUM_VIEWBOX_HEIGHT}`,
  };
}

export const HOME_PLATE_PT = {x: 230, y: 342} as const;
export const FOUL_ORIGIN_PT = {x: 230, y: 344} as const;
export const FIRST_BASE_PT = {x: 310, y: 262} as const;
export const SECOND_BASE_PT = {x: 230, y: 182} as const;
export const THIRD_BASE_PT = {x: 150, y: 262} as const;
export const PITCHER_MOUND_PT = {x: 230, y: 264} as const;

// Outfield wall circular arc: M 42 156 A 230 230 0 0 1 418 156
// Left foul pole: (42, 156), Right foul pole: (418, 156) -> exact ±45° from (230, 344)
export const LEFT_FOUL_POLE_PT = {x: 42, y: 156} as const;
export const RIGHT_FOUL_POLE_PT = {x: 418, y: 156} as const;

export const OUTFIELD_WALL_RADIUS = 230;
export const OUTFIELD_WALL_STROKE_WIDTH = 5;
export const OUTFIELD_WALL_OUTER_RADIUS =
  OUTFIELD_WALL_RADIUS + OUTFIELD_WALL_STROKE_WIDTH / 2; // 232.5 (outer dark wall edge)
export const OUTFIELD_WALL_INNER_RADIUS = OUTFIELD_WALL_RADIUS - 3; // 227 (inner top rail)
export const OUTFIELD_WALL_CX = 230;
export const OUTFIELD_WALL_CY =
  LEFT_FOUL_POLE_PT.y +
  Math.sqrt(
    OUTFIELD_WALL_RADIUS * OUTFIELD_WALL_RADIUS -
      (OUTFIELD_WALL_CX - LEFT_FOUL_POLE_PT.x) *
        (OUTFIELD_WALL_CX - LEFT_FOUL_POLE_PT.x),
  ); // ≈ 288.499 (dead-center wall centerline at y ≈ 58.5, outer edge at y ≈ 56.0)

// Warning track inner edge (mowed grass outer boundary): M 50 164 A 218 218 0 0 1 410 164
export const OUTFIELD_GRASS_LEFT_PT = {x: 50, y: 164} as const;
export const OUTFIELD_GRASS_RIGHT_PT = {x: 410, y: 164} as const;
export const OUTFIELD_GRASS_RADIUS = 218;

// Expanded infield dirt cutout arc centered near pitcher's mound so 1B, 2B, and 3B
// all sit cleanly inside the curved brown dirt rim (arc top at y ≈ 157.8, 15px behind 2B bag)
export const INFIELD_DIRT_PATH_D =
  'M 230 362 L 121 253 A 110 110 0 0 1 339 253 Z';
export const INFIELD_GRASS_POINTS = '230,198 294,262 230,326 166,262';

// G1-continuous infield/foul retaining wall geometry wrapping cleanly behind
// home plate (y = 390, clearing Catcher badge) and sweeping smoothly up both
// 3rd-base & 1st-base foul territories to meet the outfield wall at ±45° poles.
export const HOME_BACKSTOP_CX = 230;
export const HOME_BACKSTOP_CY = 334;
export const HOME_BACKSTOP_RADIUS = 56;
export const BACKSTOP_TANGENT_DEG = 51;
const BACKSTOP_TANGENT_RAD = (BACKSTOP_TANGENT_DEG * Math.PI) / 180;
export const LEFT_BACKSTOP_TANGENT_PT = {
  x: HOME_BACKSTOP_CX - HOME_BACKSTOP_RADIUS * Math.sin(BACKSTOP_TANGENT_RAD),
  y: HOME_BACKSTOP_CY + HOME_BACKSTOP_RADIUS * Math.cos(BACKSTOP_TANGENT_RAD),
} as const;
export const RIGHT_BACKSTOP_TANGENT_PT = {
  x: HOME_BACKSTOP_CX + HOME_BACKSTOP_RADIUS * Math.sin(BACKSTOP_TANGENT_RAD),
  y: HOME_BACKSTOP_CY + HOME_BACKSTOP_RADIUS * Math.cos(BACKSTOP_TANGENT_RAD),
} as const;
export const FOUL_SIDE_WALL_LENGTH = 254;
export const LEFT_FOUL_CORNER_PT = {
  x:
    LEFT_BACKSTOP_TANGENT_PT.x -
    FOUL_SIDE_WALL_LENGTH * Math.cos(BACKSTOP_TANGENT_RAD),
  y:
    LEFT_BACKSTOP_TANGENT_PT.y -
    FOUL_SIDE_WALL_LENGTH * Math.sin(BACKSTOP_TANGENT_RAD),
} as const;
export const RIGHT_FOUL_CORNER_PT = {
  x:
    RIGHT_BACKSTOP_TANGENT_PT.x +
    FOUL_SIDE_WALL_LENGTH * Math.cos(BACKSTOP_TANGENT_RAD),
  y:
    RIGHT_BACKSTOP_TANGENT_PT.y -
    FOUL_SIDE_WALL_LENGTH * Math.sin(BACKSTOP_TANGENT_RAD),
} as const;
export const OUTFIELD_POLE_ANGLE_RAD = Math.atan2(
  OUTFIELD_WALL_CX - LEFT_FOUL_POLE_PT.x,
  OUTFIELD_WALL_CY - LEFT_FOUL_POLE_PT.y,
); // ≈ 0.9568 rad (54.82° from dead-center vertical)
export const OUTFIELD_STADIUM_OUTER_RADIUS = 304;

// Outfield SVG path definitions derived directly from the shared constants above
export const FOUL_TERRITORY_PATH_D = `M ${LEFT_FOUL_POLE_PT.x} ${LEFT_FOUL_POLE_PT.y} A ${OUTFIELD_WALL_RADIUS} ${OUTFIELD_WALL_RADIUS} 0 0 1 ${RIGHT_FOUL_POLE_PT.x} ${RIGHT_FOUL_POLE_PT.y} L ${RIGHT_FOUL_CORNER_PT.x.toFixed(2)} ${RIGHT_FOUL_CORNER_PT.y.toFixed(2)} L ${RIGHT_BACKSTOP_TANGENT_PT.x.toFixed(2)} ${RIGHT_BACKSTOP_TANGENT_PT.y.toFixed(2)} A ${HOME_BACKSTOP_RADIUS} ${HOME_BACKSTOP_RADIUS} 0 0 1 ${LEFT_BACKSTOP_TANGENT_PT.x.toFixed(2)} ${LEFT_BACKSTOP_TANGENT_PT.y.toFixed(2)} L ${LEFT_FOUL_CORNER_PT.x.toFixed(2)} ${LEFT_FOUL_CORNER_PT.y.toFixed(2)} Z`;
export const WARNING_TRACK_PATH_D = `M ${FOUL_ORIGIN_PT.x} ${FOUL_ORIGIN_PT.y} L ${LEFT_FOUL_POLE_PT.x} ${LEFT_FOUL_POLE_PT.y} A ${OUTFIELD_WALL_RADIUS} ${OUTFIELD_WALL_RADIUS} 0 0 1 ${RIGHT_FOUL_POLE_PT.x} ${RIGHT_FOUL_POLE_PT.y} Z`;
export const OUTFIELD_WALL_OUTER_ARC_D = `M ${LEFT_FOUL_POLE_PT.x} ${LEFT_FOUL_POLE_PT.y} A ${OUTFIELD_WALL_RADIUS} ${OUTFIELD_WALL_RADIUS} 0 0 1 ${RIGHT_FOUL_POLE_PT.x} ${RIGHT_FOUL_POLE_PT.y}`;
export const OUTFIELD_WALL_RAIL_ARC_D = `M ${LEFT_FOUL_POLE_PT.x + 2} ${LEFT_FOUL_POLE_PT.y + 1.5} A ${OUTFIELD_WALL_RADIUS - 2.5} ${OUTFIELD_WALL_RADIUS - 2.5} 0 0 1 ${RIGHT_FOUL_POLE_PT.x - 2} ${RIGHT_FOUL_POLE_PT.y + 1.5}`;
export const OUTFIELD_GRASS_CLIP_D = `M ${FOUL_ORIGIN_PT.x} ${FOUL_ORIGIN_PT.y} L ${OUTFIELD_GRASS_LEFT_PT.x} ${OUTFIELD_GRASS_LEFT_PT.y} A ${OUTFIELD_GRASS_RADIUS} ${OUTFIELD_GRASS_RADIUS} 0 0 1 ${OUTFIELD_GRASS_RIGHT_PT.x} ${OUTFIELD_GRASS_RIGHT_PT.y} Z`;

// Defender marker coordinates aligned to the expanded infield dirt lip & outfield grass
export const GAME_DAY_FIELDER_COORDS: ReadonlyArray<{
  pos: 'P' | 'C' | '1B' | '2B' | '3B' | 'SS' | 'LF' | 'CF' | 'RF';
  x: number;
  y: number;
}> = [
  {pos: 'P', x: 230, y: 264},
  {pos: 'C', x: 230, y: 365},
  {pos: '1B', x: 312, y: 252},
  {pos: '2B', x: 286, y: 178},
  {pos: 'SS', x: 174, y: 178},
  {pos: '3B', x: 148, y: 252},
  {pos: 'LF', x: 122, y: 134},
  {pos: 'CF', x: 230, y: 96},
  {pos: 'RF', x: 338, y: 134},
];

export const HR_VIEWBOX_SAFE_MARGIN_PX = 14;
export const HR_MIN_WALL_CLEARANCE_PX = 10.5;

export interface WallRayIntersection {
  wallX: number;
  wallY: number;
  ux: number;
  uy: number;
  rayDistToWallPx: number;
  availableBeyondWallPx: number;
}

export interface HomeRunLandingResult {
  x: number;
  y: number;
  wallX: number;
  wallY: number;
  sprayAngleDeg: number;
  wallDistanceFt: number;
  hrDistanceFt: number;
  clearanceFt: number;
  depthFraction: number;
}

export interface GeneratedHomeRunTrajectory extends HomeRunLandingResult {
  fieldArea:
    | 'left field'
    | 'left-center field'
    | 'center field'
    | 'right-center field'
    | 'right field';
}

function clampNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Maps any fair spray angle in [-45°, +45°] (0° = dead center, ±45° = foul poles)
 * to the exact ballpark outfield wall distance in feet:
 *   ±45° foul lines -> 330 ft
 *   ±22.5° power alleys -> ~386 ft
 *     0° dead center -> 405 ft
 */
export function getWallDistanceFt(angleDeg: number): number {
  const clampedDeg = clampNum(angleDeg, -45, 45);
  const angleRad = (clampedDeg * Math.PI) / 180;
  const centerFactor = Math.max(0, Math.cos(angleRad * 2));
  return Math.round(330 + 75 * Math.pow(centerFactor, 0.85));
}

/**
 * Exact ray-circle intersection from Home Plate along spray angle `angleRad`
 * (0 rad = dead center straight up, -PI/4 = left foul line, +PI/4 = right foul line)
 * against a concentric circle of `circleRadius` centered at `(OUTFIELD_WALL_CX, OUTFIELD_WALL_CY)`.
 */
function intersectRayFromHomeWithWallCircle(
  angleRad: number,
  circleRadius: number,
): {x: number; y: number; ux: number; uy: number; distPx: number} {
  const ux = Math.sin(angleRad);
  const uy = -Math.cos(angleRad);
  const ox = HOME_PLATE_PT.x - OUTFIELD_WALL_CX;
  const oy = HOME_PLATE_PT.y - OUTFIELD_WALL_CY;
  const b = ox * ux + oy * uy;
  const c = ox * ox + oy * oy - circleRadius * circleRadius;
  const disc = Math.max(0, b * b - c);
  const distPx = -b + Math.sqrt(disc);
  return {
    x: HOME_PLATE_PT.x + distPx * ux,
    y: HOME_PLATE_PT.y + distPx * uy,
    ux,
    uy,
    distPx,
  };
}

/**
 * Returns the exact SVG point `(wallX, wallY)` on the OUTER edge of the outfield wall
 * along the ray from Home Plate at `angleRad` (0 = dead center, ±PI/4 = foul poles),
 * plus the unit ray vector `(ux, uy)` and safe available beyond-the-wall distance
 * to the clamped SVG viewBox edge.
 */
export function getOutfieldWallPoint(
  angleRad: number,
  safeMarginPx = HR_VIEWBOX_SAFE_MARGIN_PX,
): WallRayIntersection {
  const clampedRad = clampNum(angleRad, (-44.5 * Math.PI) / 180, (44.5 * Math.PI) / 180);
  const hit = intersectRayFromHomeWithWallCircle(
    clampedRad,
    OUTFIELD_WALL_OUTER_RADIUS,
  );
  // Outer boundary of the outfield stadium upper deck / concourse so moonshots
  // land deep in the upper stands/scoreboard plaza rather than outside the ballpark.
  const outerRimHit = intersectRayFromHomeWithWallCircle(
    clampedRad,
    OUTFIELD_STADIUM_OUTER_RADIUS - 4,
  );

  const minX = STADIUM_VIEWBOX_SAFE_MIN_X + safeMarginPx;
  const maxX = STADIUM_VIEWBOX_SAFE_MIN_X + STADIUM_VIEWBOX_SAFE_WIDTH - safeMarginPx;
  const minY = STADIUM_VIEWBOX_MIN_Y + safeMarginPx;
  const maxY = STADIUM_VIEWBOX_MIN_Y + STADIUM_VIEWBOX_HEIGHT - safeMarginPx;

  let tAvail = Math.max(0, outerRimHit.distPx - hit.distPx);
  if (hit.ux > 1e-6) {
    tAvail = Math.min(tAvail, (maxX - hit.x) / hit.ux);
  } else if (hit.ux < -1e-6) {
    tAvail = Math.min(tAvail, (minX - hit.x) / hit.ux);
  }
  if (hit.uy < -1e-6) {
    tAvail = Math.min(tAvail, (minY - hit.y) / hit.uy);
  } else if (hit.uy > 1e-6) {
    tAvail = Math.min(tAvail, (maxY - hit.y) / hit.uy);
  }

  return {
    wallX: hit.x,
    wallY: hit.y,
    ux: hit.ux,
    uy: hit.uy,
    rayDistToWallPx: hit.distPx,
    availableBeyondWallPx: Math.max(
      0,
      Number.isFinite(tAvail) ? tAvail : 0,
    ),
  };
}

/**
 * Maps a home run's exact `sprayAngleDeg` and `hrDistanceFt` to its over-the-wall
 * SVG landing coordinates `(x, y)` in direct proportion to `clearanceFt = hrDistanceFt - wallFt`:
 *   - Wall-scraper (4–15 ft clearance): 18%–28% past the fence (min 9.5 px outside the dark wall)
 *   - Solid blast (16–45 ft clearance): 28%–68% past the fence
 *   - Moonshot / Tape-measure (46+ ft clearance or 450+ ft total): 72%–95% past the fence
 * Guaranteed strictly outside the outfield wall and strictly inside the safe SVG viewBox.
 */
export function computeHomeRunLandingPoint(
  sprayAngleDeg: number,
  hrDistanceFt: number,
): HomeRunLandingResult {
  const clampedDeg = clampNum(sprayAngleDeg, -43.5, 43.5);
  const angleRad = (clampedDeg * Math.PI) / 180;
  const wallDistanceFt = getWallDistanceFt(clampedDeg);
  const safeHrFt = Math.max(wallDistanceFt + 4, Math.round(hrDistanceFt));
  const clearanceFt = safeHrFt - wallDistanceFt;

  const wall = getOutfieldWallPoint(angleRad, HR_VIEWBOX_SAFE_MARGIN_PX);

  let depthFraction: number;
  if (clearanceFt <= 15) {
    const t = clampNum((clearanceFt - 4) / 11, 0, 1);
    depthFraction = 0.18 + t * 0.1; // 18% .. 28%
  } else if (clearanceFt <= 45) {
    const t = clampNum((clearanceFt - 15) / 30, 0, 1);
    depthFraction = 0.28 + t * 0.4; // 28% .. 68%
  } else {
    const t = clampNum((clearanceFt - 45) / 35, 0, 1);
    depthFraction = 0.68 + t * 0.27; // 68% .. 95%
  }

  if (safeHrFt >= 450) {
    const tapeFloor = 0.76 + clampNum((safeHrFt - 450) / 35, 0, 1) * 0.19;
    depthFraction = Math.max(depthFraction, tapeFloor);
  }
  depthFraction = clampNum(depthFraction, 0.18, 0.95);

  const desiredOvershootPx = wall.availableBeyondWallPx * depthFraction;
  const overshootPx = Math.min(
    wall.availableBeyondWallPx,
    Math.max(
      Math.min(HR_MIN_WALL_CLEARANCE_PX, wall.availableBeyondWallPx),
      desiredOvershootPx,
    ),
  );

  const x = Math.round(
    clampNum(
      wall.wallX + wall.ux * overshootPx,
      STADIUM_VIEWBOX_SAFE_MIN_X + HR_VIEWBOX_SAFE_MARGIN_PX,
      STADIUM_VIEWBOX_SAFE_MIN_X + STADIUM_VIEWBOX_SAFE_WIDTH - HR_VIEWBOX_SAFE_MARGIN_PX,
    ),
  );
  const y = Math.round(
    clampNum(
      wall.wallY + wall.uy * overshootPx,
      STADIUM_VIEWBOX_MIN_Y + HR_VIEWBOX_SAFE_MARGIN_PX,
      STADIUM_VIEWBOX_MIN_Y + STADIUM_VIEWBOX_HEIGHT - HR_VIEWBOX_SAFE_MARGIN_PX,
    ),
  );

  return {
    x,
    y,
    wallX: wall.wallX,
    wallY: wall.wallY,
    sprayAngleDeg: Math.round(clampedDeg * 10) / 10,
    wallDistanceFt,
    hrDistanceFt: safeHrFt,
    clearanceFt,
    depthFraction,
  };
}

export function getFieldAreaFromSprayAngle(
  sprayAngleDeg: number,
): GeneratedHomeRunTrajectory['fieldArea'] {
  if (sprayAngleDeg < -26) return 'left field';
  if (sprayAngleDeg < -10) return 'left-center field';
  if (sprayAngleDeg <= 10) return 'center field';
  if (sprayAngleDeg <= 26) return 'right-center field';
  return 'right field';
}

/**
 * Generates a realistic Home Run spray angle, wall-consistent distance in feet
 * (strictly > wall distance at that angle, scaled by batter power), and matching
 * over-the-wall SVG landing coordinates — single source of truth for play-by-play,
 * Big Moment Pop-Up, and overhead field ball tracker!
 */
export function generateHomeRunTrajectory(
  batterPower: number,
): GeneratedHomeRunTrajectory {
  // Fair spray angle in [-41°, +41°] covering LF, LCF, CF, RCF, RF
  const sprayAngleDeg = -41 + Math.random() * 82;
  const wallDistanceFt = getWallDistanceFt(sprayAngleDeg);
  const powerNorm = clampNum((batterPower - 50) / 49, -0.5, 1.0);

  // Power shifts the mix toward solid blasts and moonshots while still keeping wall-scrapers possible
  const moonshotChance = clampNum(0.16 + powerNorm * 0.2, 0.06, 0.38);
  const scraperChance = clampNum(0.28 - powerNorm * 0.14, 0.12, 0.42);
  const tierRoll = Math.random();

  let clearanceFt: number;
  if (tierRoll < scraperChance) {
    // Wall-scraper: 4..15 ft beyond the fence at this exact angle
    clearanceFt = 4 + Math.random() * 11;
  } else if (tierRoll < 1 - moonshotChance) {
    // Solid blast: 16..45 ft beyond the fence
    const base = 16 + Math.random() * 25 + Math.max(0, powerNorm) * 6;
    clearanceFt = clampNum(base, 16, 45);
  } else {
    // Moonshot / Tape-measure HR: deep blast (often 450–485+ ft!)
    const desiredTotal = 446 + Math.max(0, powerNorm) * 24 + Math.random() * 24;
    const minClearance = 48 + Math.random() * 26;
    clearanceFt = Math.max(minClearance, desiredTotal - wallDistanceFt);
  }

  const hrDistanceFt = Math.round(
    clampNum(wallDistanceFt + clearanceFt, wallDistanceFt + 4, 492),
  );
  const landing = computeHomeRunLandingPoint(sprayAngleDeg, hrDistanceFt);

  return {
    ...landing,
    fieldArea: getFieldAreaFromSprayAngle(landing.sprayAngleDeg),
  };
}

/**
 * Projects a non-home-run batted ball along `sprayAngleDeg` at `wallFraction`
 * (0..1 of the ray distance to the inner outfield wall), strictly clamped inside
 * the outfield fence by at least `wallInsetPx` so non-HRs NEVER cross the wall!
 */
export function projectInPlayBallPoint(
  sprayAngleDeg: number,
  wallFraction: number,
  wallInsetPx = 10,
): {x: number; y: number; sprayAngleDeg: number} {
  const clampedDeg = clampNum(sprayAngleDeg, -42, 42);
  const angleRad = (clampedDeg * Math.PI) / 180;
  const innerWall = intersectRayFromHomeWithWallCircle(
    angleRad,
    OUTFIELD_WALL_INNER_RADIUS,
  );
  const maxDist = Math.max(24, innerWall.distPx - Math.max(6, wallInsetPx));
  const dist = clampNum(innerWall.distPx * wallFraction, 24, maxDist);

  return {
    x: Math.round(clampNum(HOME_PLATE_PT.x + innerWall.ux * dist, 38, 422)),
    y: Math.round(clampNum(HOME_PLATE_PT.y + innerWall.uy * dist, 64, 336)),
    sprayAngleDeg: Math.round(clampedDeg * 10) / 10,
  };
}

/**
 * Clamps an arbitrary in-play coordinate (e.g., fielder catch point) strictly
 * inside the outfield wall circle so flyouts/lineouts never appear over the fence.
 */
export function clampPointInsideOutfieldWall(
  x: number,
  y: number,
  wallInsetPx = 10,
): {x: number; y: number} {
  const dx = x - OUTFIELD_WALL_CX;
  const dy = y - OUTFIELD_WALL_CY;
  const dist = Math.hypot(dx, dy);
  const maxR = OUTFIELD_WALL_INNER_RADIUS - Math.max(4, wallInsetPx);
  if (dist > maxR && dist > 1e-6) {
    const scale = maxR / dist;
    return {
      x: Math.round(OUTFIELD_WALL_CX + dx * scale),
      y: Math.round(OUTFIELD_WALL_CY + dy * scale),
    };
  }
  return {
    x: Math.round(clampNum(x, 42, 418)),
    y: Math.round(clampNum(y, 64, 336)),
  };
}
