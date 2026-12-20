import React from 'react';

export interface FacilityArtworkProps {
  level: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  clubCode: string;
}

export interface StadiumSeatingLevelProps {
  uid: string;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface StreetVehicleSpec {
  x: number;
  y: number;
  axis: 'ne' | 'se';
  body: string;
  roof: string;
  shade: string;
  isVan?: boolean;
}

export interface IsoCarSpec extends StreetVehicleSpec {
  scale?: number;
}

export interface GarageRoofCarSpec {
  u: number;
  v: number;
  body: string;
  roof: string;
  shade: string;
  isVan?: boolean;
}

export interface LatticeLightTowerSpec {
  x: number;
  y: number;
  h: number;
  angle: number;
  shadowDx: number;
  shadowDy: number;
  scale: number;
}

// ============================================================================
// SHARED GEOMETRY & CROWD GENERATION HELPERS
// ============================================================================

export function quadBezierPoint(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  u: number,
): Point2D {
  const m = 1 - u;
  return {
    x: m * m * p0.x + 2 * m * u * p1.x + u * u * p2.x,
    y: m * m * p0.y + 2 * m * u * p1.y + u * u * p2.y,
  };
}

export function buildWallPaths(
  nodes: readonly Point2D[],
  wallH: number,
): {wallBasePath: string; wallTopPath: string; wallBandPath: string} {
  const wallBasePath = nodes
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ');
  const wallTopPath = nodes
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y - wallH}`)
    .join(' ');
  const wallBandPath = `${wallBasePath} ${[...nodes]
    .reverse()
    .map((pt) => `L ${pt.x} ${pt.y - wallH}`)
    .join(' ')} Z`;
  return {wallBasePath, wallTopPath, wallBandPath};
}

// Deterministic crowd dot coordinates along quadratic deck curves
export function generateDeckCrowdDots(
  rows: Array<{
    x0: number;
    y0: number;
    cx: number;
    cy: number;
    x1: number;
    y1: number;
    count: number;
  }>,
): Array<{x: number; y: number; tone: number}> {
  const dots: Array<{x: number; y: number; tone: number}> = [];
  rows.forEach((row, rIdx) => {
    for (let i = 0; i < row.count; i++) {
      const t = row.count <= 1 ? 0.5 : i / (row.count - 1);
      const mt = 1 - t;
      const x = mt * mt * row.x0 + 2 * mt * t * row.cx + t * t * row.x1;
      const y = mt * mt * row.y0 + 2 * mt * t * row.cy + t * t * row.y1;
      const jitterY = ((i * 7 + rIdx * 13) % 3) * 0.55 - 0.55;
      dots.push({
        x: Math.round(x * 10) / 10,
        y: Math.round((y + jitterY) * 10) / 10,
        tone: (i * 5 + rIdx * 3) % 5,
      });
    }
  });
  return dots;
}

// Smooth rounded-diamond / squircle stadium parametric curve (full 360°)
export function stadiumPt(
  angleRad: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  exp = 0.88,
): Point2D {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return {
    x: cx + rx * Math.sign(c) * Math.pow(Math.abs(c), exp),
    y: cy + ry * Math.sign(s) * Math.pow(Math.abs(s), exp),
  };
}

export function closedLoopD(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  steps = 56,
  exp = 0.88,
): string {
  const parts: string[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const pt = stadiumPt(a, cx, cy, rx, ry, exp);
    parts.push(`${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`);
  }
  return `${parts.join(' ')} Z`;
}

export function arcPathD(
  aStartDeg: number,
  aEndDeg: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  dy = 0,
  steps = 36,
): string {
  const parts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const deg = aStartDeg + ((aEndDeg - aStartDeg) * i) / steps;
    const pt = stadiumPt((deg * Math.PI) / 180, cx, cy, rx, ry);
    parts.push(
      `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${(pt.y + dy).toFixed(1)}`,
    );
  }
  return parts.join(' ');
}

export function arcBandD(
  aStartDeg: number,
  aEndDeg: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  dyTop: number,
  dyBot: number,
  steps = 36,
): string {
  const topPts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const deg = aStartDeg + ((aEndDeg - aStartDeg) * i) / steps;
    topPts.push(stadiumPt((deg * Math.PI) / 180, cx, cy, rx, ry));
  }
  const fwd = topPts
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${(pt.y + dyTop).toFixed(1)}`,
    )
    .join(' ');
  const rev = [...topPts]
    .reverse()
    .map((pt) => `L ${pt.x.toFixed(1)} ${(pt.y + dyBot).toFixed(1)}`)
    .join(' ');
  return `${fwd} ${rev} Z`;
}

// ============================================================================
// SHARED CONSTANTS (LEVELS 3–6)
// ============================================================================

export const WALL_NODES_L3_L4: readonly Point2D[] = [
  {x: 104, y: 79},
  {x: 118, y: 65},
  {x: 136, y: 53},
  {x: 158, y: 46},
  {x: 180, y: 43},
  {x: 202, y: 46},
  {x: 224, y: 53},
  {x: 242, y: 65},
  {x: 256, y: 79},
];

export const CROWD_PALETTE_L3_L4: readonly string[] = [
  '#F8FAFC',
  '#FDE6D2',
  '#E83B44',
  '#FFFFFF',
  '#F6A6A6',
];

export const CROWD_PALETTE_L5_L6: readonly string[] = [
  '#F8FAFC',
  '#FDE8D6',
  '#EF4444',
  '#FFFFFF',
  '#F9B4B4',
];

export const AISLE_ANGLES_DEG_360: readonly number[] = Array.from(
  {length: 20},
  (_, i) => i * 18 + 9,
);

export const GARAGE_ROOF_CARS_UL2: readonly GarageRoofCarSpec[] = [
  {u: 0.38, v: 0.2, body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A'},
  {u: 0.62, v: 0.2, body: '#3B82C4', roof: '#69A8E2', shade: '#285D90'},
  {u: 0.82, v: 0.2, body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
  {u: 0.56, v: 0.78, body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0'},
  {u: 0.78, v: 0.78, body: '#2BA8B5', roof: '#5BCBD6', shade: '#1E7A85'},
];

export const GARAGE_ROOF_CARS_UL1: readonly GarageRoofCarSpec[] = [
  {u: 0.36, v: 0.2, body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0'},
  {u: 0.58, v: 0.2, body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
  {u: 0.8, v: 0.2, body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A'},
  {u: 0.44, v: 0.8, body: '#3B82C4', roof: '#69A8E2', shade: '#285D90'},
  {
    u: 0.72,
    v: 0.8,
    body: '#EDF2F6',
    roof: '#FFFFFF',
    shade: '#BAC5D0',
    isVan: true,
  },
];

export const GARAGE_ROOF_CARS_UR: readonly GarageRoofCarSpec[] = [
  {
    u: 0.26,
    v: 0.22,
    body: '#F4C419',
    roof: '#FDE047',
    shade: '#BE900A',
    isVan: true,
  },
  {u: 0.48, v: 0.22, body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0'},
  {u: 0.68, v: 0.22, body: '#3B82C4', roof: '#69A8E2', shade: '#285D90'},
  {u: 0.42, v: 0.78, body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A'},
  {u: 0.68, v: 0.78, body: '#2BA8B5', roof: '#5BCBD6', shade: '#1E7A85'},
];

export const SURFACE_LOT_CARS_L5_L6: readonly IsoCarSpec[] = [
  // Upper-left surface parking lot
  {x: 8, y: 64, axis: 'se', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A', scale: 0.78},
  {x: 17, y: 59, axis: 'se', body: '#F4C419', roof: '#FDE047', shade: '#BE900A', scale: 0.78},
  {x: 26, y: 54, axis: 'se', body: '#3B82C4', roof: '#69A8E2', shade: '#285D90', scale: 0.78},
  {x: 35, y: 49, axis: 'se', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', scale: 0.78},
  {x: 13, y: 78, axis: 'se', body: '#2BA8B5', roof: '#5BCBD6', shade: '#1E7A85', scale: 0.78},
  {x: 23, y: 73, axis: 'se', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', scale: 0.78},
  {x: 33, y: 68, axis: 'se', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A', scale: 0.78},
  {x: 14, y: 95, axis: 'se', body: '#8D969E', roof: '#B5BEC6', shade: '#606970', scale: 0.78},
  {x: 26, y: 89, axis: 'se', body: '#F4C419', roof: '#FDE047', shade: '#BE900A', scale: 0.78},
  // Bottom-left corner surface parking lot
  {x: 12, y: 152, axis: 'ne', body: '#3B82C4', roof: '#69A8E2', shade: '#285D90', scale: 0.8},
  {x: 24, y: 158, axis: 'ne', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A', scale: 0.8},
  {x: 36, y: 164, axis: 'ne', body: '#F4C419', roof: '#FDE047', shade: '#BE900A', scale: 0.8},
  {x: 48, y: 170, axis: 'ne', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', scale: 0.8},
  {x: 62, y: 177, axis: 'ne', body: '#2BA8B5', roof: '#5BCBD6', shade: '#1E7A85', scale: 0.8},
  {x: 78, y: 185, axis: 'ne', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A', scale: 0.8},
  {x: 94, y: 193, axis: 'ne', body: '#3B82C4', roof: '#69A8E2', shade: '#285D90', scale: 0.8},
  {x: 16, y: 170, axis: 'ne', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', scale: 0.78},
  {x: 34, y: 179, axis: 'ne', body: '#8D969E', roof: '#B5BEC6', shade: '#606970', scale: 0.78},
  // Bottom-right corner surface parking lot
  {x: 348, y: 152, axis: 'se', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A', scale: 0.8},
  {x: 336, y: 158, axis: 'se', body: '#F4C419', roof: '#FDE047', shade: '#BE900A', scale: 0.8},
  {x: 324, y: 164, axis: 'se', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', scale: 0.8},
  {x: 312, y: 170, axis: 'se', body: '#3B82C4', roof: '#69A8E2', shade: '#285D90', scale: 0.8},
  {x: 298, y: 177, axis: 'se', body: '#2BA8B5', roof: '#5BCBD6', shade: '#1E7A85', scale: 0.8},
  {x: 282, y: 185, axis: 'se', body: '#F4C419', roof: '#FDE047', shade: '#BE900A', scale: 0.8},
  {x: 266, y: 193, axis: 'se', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A', scale: 0.8},
  {x: 342, y: 174, axis: 'se', body: '#8D969E', roof: '#B5BEC6', shade: '#606970', scale: 0.8},
  {x: 326, y: 182, axis: 'se', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', scale: 0.8, isVan: true},
  {x: 308, y: 191, axis: 'se', body: '#3B82C4', roof: '#69A8E2', shade: '#285D90', scale: 0.8},
];

// ============================================================================
// SHARED SVG RENDERING SUB-HELPERS (L3/L4 & L5/L6)
// ============================================================================

export function renderStreetVehicleL3L4(
  v: StreetVehicleSpec,
  key: string,
): React.ReactElement {
  const lx = v.isVan ? 5.3 : 4.4;
  const ly = v.axis === 'ne' ? -(lx * 0.5) : lx * 0.5;
  const wx = 2.4;
  const wy = v.axis === 'ne' ? wx * 0.5 : -(wx * 0.5);
  const hBody = v.isVan ? 3.25 : 2.25;
  const hRoof = v.isVan ? 5.35 : 4.05;
  const cabBack = v.isVan ? -0.84 : -0.54;
  const cabFront = v.isVan ? 0.68 : 0.42;

  const p = (dl: number, dw: number, dz = 0) =>
    `${(v.x + dl * lx + dw * wx).toFixed(1)},${(v.y + dl * ly + dw * wy - dz).toFixed(1)}`;

  return (
    <g key={key}>
      <polygon
        points={`${p(-1.05, -1.05, -0.5)} ${p(1.18, -0.95, -0.5)} ${p(1.18, 1.15, -0.5)} ${p(-0.95, 1.05, -0.5)}`}
        fill="#2B2623"
        opacity="0.46"
      />
      <polygon
        points={`${p(-1, 1, 0)} ${p(1, 1, 0)} ${p(1, 1, hBody)} ${p(-1, 1, hBody)}`}
        fill={v.shade}
      />
      <polygon
        points={`${p(1, -1, 0)} ${p(1, 1, 0)} ${p(1, 1, hBody)} ${p(1, -1, hBody)}`}
        fill={v.body}
        stroke={v.shade}
        strokeWidth="0.32"
      />
      <polygon
        points={`${p(-1, -1, 0)} ${p(-1, 1, 0)} ${p(-1, 1, hBody)} ${p(-1, -1, hBody)}`}
        fill={v.shade}
      />
      <polygon
        points={`${p(-1, -1, hBody)} ${p(1, -1, hBody)} ${p(1, 1, hBody)} ${p(-1, 1, hBody)}`}
        fill={v.body}
        stroke={v.shade}
        strokeWidth="0.3"
      />
      <polygon
        points={`${p(cabBack, 0.86, hBody)} ${p(cabFront, 0.86, hBody)} ${p(cabFront - 0.1, 0.74, hRoof)} ${p(cabBack + 0.08, 0.74, hRoof)}`}
        fill="#253646"
      />
      <polygon
        points={`${p(cabFront, -0.86, hBody)} ${p(cabFront, 0.86, hBody)} ${p(cabFront - 0.1, 0.74, hRoof)} ${p(cabFront - 0.1, -0.74, hRoof)}`}
        fill="#354C61"
      />
      <polygon
        points={`${p(cabBack, -0.86, hBody)} ${p(cabFront, -0.86, hBody)} ${p(cabFront - 0.1, -0.74, hRoof)} ${p(cabBack + 0.08, -0.74, hRoof)}`}
        fill="#2F4457"
      />
      <polygon
        points={`${p(cabBack + 0.08, -0.74, hRoof)} ${p(cabFront - 0.1, -0.74, hRoof)} ${p(cabFront - 0.1, 0.74, hRoof)} ${p(cabBack + 0.08, 0.74, hRoof)}`}
        fill={v.roof}
        stroke={v.shade}
        strokeWidth="0.26"
      />
    </g>
  );
}

export function renderPedestrianL3L4(
  x: number,
  y: number,
  shirt: string,
  key: string,
): React.ReactElement {
  return (
    <g key={key}>
      <ellipse
        cx={x + 1.0}
        cy={y + 0.45}
        rx="1.45"
        ry="0.65"
        fill="#5A5851"
        opacity="0.32"
      />
      <line
        x1={x - 0.4}
        y1={y - 1.1}
        x2={x - 0.6}
        y2={y + 0.35}
        stroke="#334155"
        strokeWidth="0.6"
      />
      <line
        x1={x + 0.4}
        y1={y - 1.1}
        x2={x + 0.6}
        y2={y + 0.35}
        stroke="#334155"
        strokeWidth="0.6"
      />
      <rect
        x={x - 0.95}
        y={y - 3.0}
        width="1.9"
        height="2.1"
        rx="0.65"
        fill={shirt}
      />
      <circle
        cx={x}
        cy={y - 3.75}
        r="0.88"
        fill="#F2C8A2"
        stroke="#475569"
        strokeWidth="0.22"
      />
    </g>
  );
}

export function renderFieldPlayerL3L4(
  x: number,
  y: number,
  jersey: string,
  cap: string,
  key: string,
): React.ReactElement {
  return (
    <g key={key}>
      <ellipse
        cx={x + 0.8}
        cy={y + 0.4}
        rx="1.5"
        ry="0.7"
        fill="#2A4D16"
        opacity="0.35"
      />
      <rect
        x={x - 0.75}
        y={y - 1.4}
        width="1.5"
        height="1.5"
        rx="0.3"
        fill="#E2E8F0"
      />
      <rect
        x={x - 0.95}
        y={y - 2.9}
        width="1.9"
        height="1.7"
        rx="0.5"
        fill={jersey}
        stroke="#334155"
        strokeWidth="0.18"
      />
      <circle cx={x} cy={y - 3.55} r="0.82" fill="#F2C8A2" />
      <path
        d={`M ${x - 0.85} ${y - 3.75} Q ${x} ${y - 4.7}, ${x + 0.85} ${y - 3.75} Z`}
        fill={cap}
      />
    </g>
  );
}

export function renderIsoCarL5L6(
  car: IsoCarSpec,
  key: string,
): React.ReactElement {
  const sc = car.scale ?? 1;
  const lx = (car.isVan ? 4.8 : 4.0) * sc;
  const ly = car.axis === 'ne' ? -(lx * 0.5) : lx * 0.5;
  const wx = 2.15 * sc;
  const wy = car.axis === 'ne' ? wx * 0.5 : -(wx * 0.5);
  const hBody = (car.isVan ? 2.9 : 2.0) * sc;
  const hRoof = (car.isVan ? 4.8 : 3.6) * sc;
  const cabBack = car.isVan ? -0.84 : -0.54;
  const cabFront = car.isVan ? 0.68 : 0.42;

  const p = (dl: number, dw: number, dz = 0) =>
    `${(car.x + dl * lx + dw * wx).toFixed(1)},${(car.y + dl * ly + dw * wy - dz).toFixed(1)}`;

  return (
    <g key={key}>
      <polygon
        points={`${p(-1.05, -1.05, -0.4)} ${p(1.18, -0.95, -0.4)} ${p(1.18, 1.15, -0.4)} ${p(-0.95, 1.05, -0.4)}`}
        fill="#262220"
        opacity="0.42"
      />
      <polygon
        points={`${p(-1, 1, 0)} ${p(1, 1, 0)} ${p(1, 1, hBody)} ${p(-1, 1, hBody)}`}
        fill={car.shade}
      />
      <polygon
        points={`${p(1, -1, 0)} ${p(1, 1, 0)} ${p(1, 1, hBody)} ${p(1, -1, hBody)}`}
        fill={car.body}
        stroke={car.shade}
        strokeWidth="0.28"
      />
      <polygon
        points={`${p(-1, -1, 0)} ${p(-1, 1, 0)} ${p(-1, 1, hBody)} ${p(-1, -1, hBody)}`}
        fill={car.shade}
      />
      <polygon
        points={`${p(-1, -1, hBody)} ${p(1, -1, hBody)} ${p(1, 1, hBody)} ${p(-1, 1, hBody)}`}
        fill={car.body}
        stroke={car.shade}
        strokeWidth="0.26"
      />
      <polygon
        points={`${p(cabBack, 0.85, hBody)} ${p(cabFront, 0.85, hBody)} ${p(cabFront - 0.1, 0.72, hRoof)} ${p(cabBack + 0.08, 0.72, hRoof)}`}
        fill="#243545"
      />
      <polygon
        points={`${p(cabFront, -0.85, hBody)} ${p(cabFront, 0.85, hBody)} ${p(cabFront - 0.1, 0.72, hRoof)} ${p(cabFront - 0.1, -0.72, hRoof)}`}
        fill="#354C61"
      />
      <polygon
        points={`${p(cabBack, -0.85, hBody)} ${p(cabFront, -0.85, hBody)} ${p(cabFront - 0.1, -0.72, hRoof)} ${p(cabBack + 0.08, -0.72, hRoof)}`}
        fill="#2E4255"
      />
      <polygon
        points={`${p(cabBack + 0.08, -0.72, hRoof)} ${p(cabFront - 0.1, -0.72, hRoof)} ${p(cabFront - 0.1, 0.72, hRoof)} ${p(cabBack + 0.08, 0.72, hRoof)}`}
        fill={car.roof}
        stroke={car.shade}
        strokeWidth="0.24"
      />
    </g>
  );
}

export function renderTransitBusL5L6(
  x: number,
  y: number,
  axis: 'ne' | 'se',
  key: string,
): React.ReactElement {
  const lx = 10.6;
  const ly = axis === 'ne' ? -(lx * 0.5) : lx * 0.5;
  const wx = 3.15;
  const wy = axis === 'ne' ? wx * 0.5 : -(wx * 0.5);
  const h = 6.2;

  const p = (dl: number, dw: number, dz = 0) =>
    `${(x + dl * lx + dw * wx).toFixed(1)},${(y + dl * ly + dw * wy - dz).toFixed(1)}`;

  const visSideW = 1;
  const visEndL = axis === 'se' ? 1 : -1;

  return (
    <g key={key}>
      <polygon
        points={`${p(-1.02, -1.05, -0.5)} ${p(1.12, -0.92, -0.5)} ${p(1.12, 1.18, -0.5)} ${p(-0.95, 1.1, -0.5)}`}
        fill="#24201E"
        opacity="0.48"
      />
      <polygon
        points={`${p(-1, visSideW, 0)} ${p(1, visSideW, 0)} ${p(1, visSideW, h)} ${p(-1, visSideW, h)}`}
        fill={axis === 'se' ? '#D6DFE7' : '#E7EDF2'}
        stroke="#8FA0B0"
        strokeWidth="0.35"
      />
      <polygon
        points={`${p(visEndL, -1, 0)} ${p(visEndL, 1, 0)} ${p(visEndL, 1, h)} ${p(visEndL, -1, h)}`}
        fill={axis === 'se' ? '#E9EFF4' : '#CFD9E2'}
        stroke="#8FA0B0"
        strokeWidth="0.35"
      />
      <polygon
        points={`${p(-0.98, visSideW + 0.02, 1.5)} ${p(0.98, visSideW + 0.02, 1.5)} ${p(0.98, visSideW + 0.02, 2.5)} ${p(-0.98, visSideW + 0.02, 2.5)}`}
        fill="#2B8EA3"
      />
      <polygon
        points={`${p(-0.88, visSideW + 0.03, 3.0)} ${p(0.88, visSideW + 0.03, 3.0)} ${p(0.88, visSideW + 0.03, 5.25)} ${p(-0.88, visSideW + 0.03, 5.25)}`}
        fill="#223546"
      />
      {[-0.52, -0.16, 0.2, 0.56].map((u, wi) => (
        <line
          key={`bw-${wi}`}
          x1={(x + u * lx + visSideW * wx).toFixed(1)}
          y1={(y + u * ly + visSideW * wy - 3.0).toFixed(1)}
          x2={(x + u * lx + visSideW * wx).toFixed(1)}
          y2={(y + u * ly + visSideW * wy - 5.25).toFixed(1)}
          stroke="#DCE4EC"
          strokeWidth="0.55"
        />
      ))}
      <polygon
        points={`${p(visEndL, -0.82, 2.8)} ${p(visEndL, 0.82, 2.8)} ${p(visEndL, 0.82, 5.25)} ${p(visEndL, -0.82, 5.25)}`}
        fill="#2B4257"
      />
      <polygon
        points={`${p(-1, -1, h)} ${p(1, -1, h)} ${p(1, 1, h)} ${p(-1, 1, h)}`}
        fill="#F8FAFC"
        stroke="#B0BDC9"
        strokeWidth="0.35"
      />
      <polygon
        points={`${p(-0.46, -0.55, h + 0.15)} ${p(-0.08, -0.55, h + 0.15)} ${p(-0.08, 0.55, h + 0.15)} ${p(-0.46, 0.55, h + 0.15)}`}
        fill="#DCE4EC"
        stroke="#9FB0C0"
        strokeWidth="0.25"
      />
      <polygon
        points={`${p(0.18, -0.55, h + 0.15)} ${p(0.56, -0.55, h + 0.15)} ${p(0.56, 0.55, h + 0.15)} ${p(0.18, 0.55, h + 0.15)}`}
        fill="#DCE4EC"
        stroke="#9FB0C0"
        strokeWidth="0.25"
      />
    </g>
  );
}

export function renderParkingGarageL5L6({
  x,
  y,
  uLen,
  vLen,
  floors,
  roofCars,
  key,
}: {
  x: number;
  y: number;
  uLen: number;
  vLen: number;
  floors: number;
  roofCars: readonly GarageRoofCarSpec[];
  key: string;
}): React.ReactElement {
  const h = floors * 5.2;
  const gp = (u: number, v: number, z = 0) =>
    `${(x + u * uLen + v * vLen).toFixed(1)},${(y + u * uLen * 0.5 - v * vLen * 0.5 - z).toFixed(1)}`;
  const gpt = (u: number, v: number, z = 0) => ({
    x: x + u * uLen + v * vLen,
    y: y + u * uLen * 0.5 - v * vLen * 0.5 - z,
  });

  return (
    <g key={key}>
      <polygon
        points={`${gp(0, 0, -0.8)} ${gp(1.06, -0.04, -0.8)} ${gp(1.12, 0.96, -0.8)} ${gp(0.08, 1.04, -0.8)}`}
        fill="#3E492D"
        opacity="0.34"
      />
      <polygon
        points={`${gp(0, 0, 0)} ${gp(1, 0, 0)} ${gp(1, 0, h)} ${gp(0, 0, h)}`}
        fill="#B9B2A6"
        stroke="#8D867B"
        strokeWidth="0.6"
      />
      <polygon
        points={`${gp(1, 0, 0)} ${gp(1, 1, 0)} ${gp(1, 1, h)} ${gp(1, 0, h)}`}
        fill="#9E978B"
        stroke="#7A746A"
        strokeWidth="0.6"
      />
      {Array.from({length: floors}).map((_, fi) => {
        const z0 = fi * 5.2 + 1.3;
        const z1 = fi * 5.2 + 3.7;
        return (
          <g key={`gf-${fi}`}>
            <polygon
              points={`${gp(0.06, 0, z0)} ${gp(0.94, 0, z0)} ${gp(0.94, 0, z1)} ${gp(0.06, 0, z1)}`}
              fill="#2D333B"
            />
            <polygon
              points={`${gp(1, 0.08, z0)} ${gp(1, 0.92, z0)} ${gp(1, 0.92, z1)} ${gp(1, 0.08, z1)}`}
              fill="#22272E"
            />
            {[0.28, 0.5, 0.72].map((mu, mi) => {
              const a = gpt(mu, 0, z0);
              const b = gpt(mu, 0, z1);
              return (
                <line
                  key={`gm1-${mi}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="#C5BEB2"
                  strokeWidth="1.2"
                />
              );
            })}
            {[0.36, 0.66].map((mv, mi) => {
              const a = gpt(1, mv, z0);
              const b = gpt(1, mv, z1);
              return (
                <line
                  key={`gm2-${mi}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="#A9A296"
                  strokeWidth="1.15"
                />
              );
            })}
          </g>
        );
      })}
      <polygon
        points={`${gp(0, 0, h)} ${gp(1, 0, h)} ${gp(1, 1, h)} ${gp(0, 1, h)}`}
        fill="#DDD6CA"
        stroke="#9E978B"
        strokeWidth="0.65"
      />
      <polygon
        points={`${gp(0.03, 0.03, h)} ${gp(0.97, 0.03, h)} ${gp(0.97, 0.97, h)} ${gp(0.03, 0.97, h)}`}
        fill="none"
        stroke="#ECE6DC"
        strokeWidth="0.65"
      />
      {[0.18, 0.34, 0.5, 0.66, 0.82].map((su, si) => {
        const p0 = gpt(su, 0.06, h);
        const p1 = gpt(su, 0.34, h);
        const q0 = gpt(su, 0.66, h);
        const q1 = gpt(su, 0.94, h);
        return (
          <g
            key={`gst-${si}`}
            stroke="#FFFFFF"
            strokeWidth="0.55"
            opacity="0.86">
            <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} />
            <line x1={q0.x} y1={q0.y} x2={q1.x} y2={q1.y} />
          </g>
        );
      })}
      <polygon
        points={`${gp(0.08, 0.38, h)} ${gp(0.24, 0.38, h)} ${gp(0.24, 0.62, h)} ${gp(0.08, 0.62, h)}`}
        fill="#C9C2B6"
        stroke="#8E877B"
        strokeWidth="0.45"
      />
      <polygon
        points={`${gp(0.08, 0.38, h)} ${gp(0.24, 0.38, h)} ${gp(0.24, 0.38, h + 2.6)} ${gp(0.08, 0.38, h + 2.6)}`}
        fill="#A8A195"
      />
      <polygon
        points={`${gp(0.08, 0.38, h + 2.6)} ${gp(0.24, 0.38, h + 2.6)} ${gp(0.24, 0.62, h + 2.6)} ${gp(0.08, 0.62, h + 2.6)}`}
        fill="#E5DFD5"
        stroke="#9B9488"
        strokeWidth="0.4"
      />
      {roofCars.map((rc, ci) => {
        const pos = gpt(rc.u, rc.v, h);
        return renderIsoCarL5L6(
          {
            x: pos.x,
            y: pos.y,
            axis: 'ne',
            body: rc.body,
            roof: rc.roof,
            shade: rc.shade,
            scale: 0.72,
            isVan: rc.isVan,
          },
          `${key}-rc-${ci}`,
        );
      })}
    </g>
  );
}

export function renderRoundTreeL5L6(
  x: number,
  y: number,
  scale = 1,
  key: string,
): React.ReactElement {
  return (
    <g key={key}>
      <ellipse
        cx={x + 2.4 * scale}
        cy={y + 1.0 * scale}
        rx={4.8 * scale}
        ry={2.0 * scale}
        fill="#394B25"
        opacity="0.28"
      />
      <rect
        x={x - 0.9 * scale}
        y={y - 4.4 * scale}
        width={1.8 * scale}
        height={4.8 * scale}
        rx={0.4 * scale}
        fill="#6E492C"
      />
      <circle
        cx={x + 1.1 * scale}
        cy={y - 5.6 * scale}
        r={4.2 * scale}
        fill="#4E8A1A"
      />
      <circle
        cx={x - 1.4 * scale}
        cy={y - 6.3 * scale}
        r={4.0 * scale}
        fill="#69A627"
      />
      <circle
        cx={x + 0.2 * scale}
        cy={y - 7.8 * scale}
        r={3.5 * scale}
        fill="#76B82D"
      />
      <circle
        cx={x - 1.1 * scale}
        cy={y - 8.4 * scale}
        r={1.9 * scale}
        fill="#94D442"
        opacity="0.88"
      />
    </g>
  );
}

export function renderFieldPlayerL5L6(
  x: number,
  y: number,
  jersey: string,
  cap: string,
  key: string,
): React.ReactElement {
  return (
    <g key={key}>
      <ellipse
        cx={x + 0.7}
        cy={y + 0.35}
        rx="1.3"
        ry="0.6"
        fill="#2A4D16"
        opacity="0.36"
      />
      <rect
        x={x - 0.65}
        y={y - 1.25}
        width="1.3"
        height="1.35"
        rx="0.25"
        fill="#E2E8F0"
      />
      <rect
        x={x - 0.85}
        y={y - 2.6}
        width="1.7"
        height="1.5"
        rx="0.45"
        fill={jersey}
        stroke="#334155"
        strokeWidth="0.18"
      />
      <circle cx={x} cy={y - 3.2} r="0.72" fill="#F2C8A2" />
      <path
        d={`M ${x - 0.76} ${y - 3.35} Q ${x} ${y - 4.2}, ${x + 0.76} ${y - 3.35} Z`}
        fill={cap}
      />
    </g>
  );
}

export function renderLatticeLightTowerL5L6(
  lt: LatticeLightTowerSpec,
  pfx: string,
  key: string,
): React.ReactElement {
  const sc = lt.scale;
  const topY = lt.y - lt.h;
  const botHalfW = 2.55 * sc;
  const topHalfW = 1.1 * sc;
  const bays = 5;

  return (
    <g key={key}>
      <line
        x1={lt.x}
        y1={lt.y}
        x2={lt.x + lt.shadowDx}
        y2={lt.y + lt.shadowDy}
        stroke="#19181D"
        strokeWidth="1.3"
        opacity="0.22"
        strokeLinecap="round"
      />
      <ellipse
        cx={lt.x}
        cy={lt.y}
        rx={2.7 * sc}
        ry={1.2 * sc}
        fill="#4A525C"
        stroke="#252A30"
        strokeWidth="0.45"
      />
      <line
        x1={lt.x - botHalfW}
        y1={lt.y}
        x2={lt.x - topHalfW}
        y2={topY + 2}
        stroke="#6A7682"
        strokeWidth={1.1 * sc}
      />
      <line
        x1={lt.x + botHalfW}
        y1={lt.y}
        x2={lt.x + topHalfW}
        y2={topY + 2}
        stroke="#48525C"
        strokeWidth={1.1 * sc}
      />
      {Array.from({length: bays}).map((_, bi) => {
        const t0 = bi / bays;
        const t1 = (bi + 1) / bays;
        const y0 = lt.y - t0 * (lt.h - 2);
        const y1 = lt.y - t1 * (lt.h - 2);
        const w0 = botHalfW + (topHalfW - botHalfW) * t0;
        const w1 = botHalfW + (topHalfW - botHalfW) * t1;
        return (
          <g key={`truss-${bi}`} stroke="#8E9AA6" strokeWidth={0.52 * sc}>
            <line x1={lt.x - w0} y1={y0} x2={lt.x + w1} y2={y1} />
            <line x1={lt.x + w0} y1={y0} x2={lt.x - w1} y2={y1} />
            <line
              x1={lt.x - w1}
              y1={y1}
              x2={lt.x + w1}
              y2={y1}
              opacity="0.7"
            />
          </g>
        );
      })}
      <circle
        cx={lt.x}
        cy={topY}
        r={9.2 * sc}
        fill={`url(#${pfx}-bulb-glow)`}
      />
      <g
        transform={`translate(${lt.x}, ${topY}) rotate(${lt.angle}) scale(${sc})`}>
        <rect
          x="-7.2"
          y="-4.0"
          width="14.4"
          height="7.2"
          rx="0.9"
          fill="#343A42"
          stroke="#9AA5B1"
          strokeWidth="0.6"
        />
        <rect
          x="-6.1"
          y="-3.0"
          width="12.2"
          height="5.2"
          rx="0.4"
          fill="#FFFFFF"
        />
        {[-3.05, 0, 3.05].map((gx, gi) => (
          <line
            key={`gx-${gi}`}
            x1={gx}
            y1="-3.0"
            x2={gx}
            y2="2.2"
            stroke="#94A3B8"
            strokeWidth="0.45"
          />
        ))}
        <line
          x1="-6.1"
          y1="-0.4"
          x2="6.1"
          y2="-0.4"
          stroke="#94A3B8"
          strokeWidth="0.45"
        />
        {[-4.55, -1.52, 1.52, 4.55].map((bx, bi) => (
          <g key={`b-${bi}`}>
            <circle cx={bx} cy="-1.7" r="0.78" fill="#FFFFFF" />
            <circle cx={bx} cy="0.9" r="0.78" fill="#FEF9C3" />
          </g>
        ))}
      </g>
    </g>
  );
}
