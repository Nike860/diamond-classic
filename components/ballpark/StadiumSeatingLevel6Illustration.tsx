import React from 'react';
import {MAX_FACILITY_LEVEL} from '../../constants';
import {
  AISLE_ANGLES_DEG_360,
  arcBandD,
  arcPathD,
  buildWallPaths,
  closedLoopD,
  CROWD_PALETTE_L5_L6,
  GARAGE_ROOF_CARS_UL1,
  GARAGE_ROOF_CARS_UL2,
  GARAGE_ROOF_CARS_UR,
  LatticeLightTowerSpec,
  Point2D,
  renderFieldPlayerL5L6,
  renderIsoCarL5L6,
  renderLatticeLightTowerL5L6,
  renderParkingGarageL5L6,
  renderRoundTreeL5L6,
  renderTransitBusL5L6,
  StadiumSeatingLevelProps,
  stadiumPt,
  StreetVehicleSpec,
  SURFACE_LOT_CARS_L5_L6,
} from './shared';

// Level 6/6 (80,000 SEATS — Monumental Mega-Ballpark)
// Sunlit isometric 3/4 overhead 2D vector illustration matching the cohesive 6-tier progression
export function StadiumSeatingLevel6Illustration({
  uid,
}: StadiumSeatingLevelProps) {
  const pfx = `cap-l6-${uid}`;

  // Concentric full-360° stadium ring geometry (shifted +2.5px in Y for clean canopy & scoreboard headroom)
  const CX = 180;
  const R_INNER = {cy: 79.7, rx: 58.5, ry: 31.2};
  const R_T1_OUT = {cy: 80.1, rx: 75.5, ry: 40.6};
  const R_T2_IN = {cy: 80.2, rx: 78.2, ry: 42.1};
  const R_T2_OUT = {cy: 80.6, rx: 95.8, ry: 51.8};
  const R_T3_IN = {cy: 80.7, rx: 98.4, ry: 53.3};
  const R_T3_OUT = {cy: 81.1, rx: 114.6, ry: 61.8};
  const R_ROOF_OUT = {cy: 81.5, rx: 122.8, ry: 66.4};

  // Sweeping Silver-Steel Partial Canopy geometry (146° left-front -> 180° left -> 270° CF -> 360° right -> 394° right-front)
  const CANOPY_START = 146;
  const CANOPY_END = 394;
  const CANOPY_STEPS = 48;

  const sampleCanopy = (deg: number) => {
    const u = (deg - CANOPY_START) / (CANOPY_END - CANOPY_START);
    const edgeDist = Math.min(u, 1 - u);
    const taper = Math.min(
      1,
      Math.sin((Math.min(Math.max(edgeDist, 0), 0.11) / 0.11) * (Math.PI / 2)),
    );
    const rad = (deg * Math.PI) / 180;
    const outPt = stadiumPt(
      rad,
      CX,
      R_ROOF_OUT.cy,
      R_ROOF_OUT.rx + 2.6 * taper,
      R_ROOF_OUT.ry + 1.4 * taper,
    );
    const inPt = stadiumPt(
      rad,
      CX,
      R_T3_OUT.cy,
      R_T3_OUT.rx - 15.8 * taper,
      R_T3_OUT.ry - 9.2 * taper,
    );
    const midPt = stadiumPt(
      rad,
      CX,
      R_ROOF_OUT.cy,
      R_ROOF_OUT.rx - 9.5 * taper,
      R_ROOF_OUT.ry - 5.4 * taper,
    );
    const liftOut = 2.4 * taper;
    const liftIn = 3.5 * taper;
    return {
      taper,
      ox: outPt.x,
      oy: outPt.y - liftOut,
      ix: inPt.x,
      iy: inPt.y - liftIn,
      mx: midPt.x,
      my: midPt.y - (liftOut + liftIn) * 0.5,
    };
  };

  const canopySamples = Array.from({length: CANOPY_STEPS + 1}, (_, i) => {
    const deg = CANOPY_START + ((CANOPY_END - CANOPY_START) * i) / CANOPY_STEPS;
    return sampleCanopy(deg);
  });

  const canopySurfacePath = `${canopySamples
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${pt.ox.toFixed(1)} ${pt.oy.toFixed(1)}`,
    )
    .join(' ')} ${[...canopySamples]
    .reverse()
    .map((pt) => `L ${pt.ix.toFixed(1)} ${pt.iy.toFixed(1)}`)
    .join(' ')} Z`;

  const canopyOuterHighlightD = canopySamples
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${pt.ox.toFixed(1)} ${(pt.oy + 0.5).toFixed(1)}`,
    )
    .join(' ');

  const canopyMidSeamD = canopySamples
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${pt.mx.toFixed(1)} ${pt.my.toFixed(1)}`,
    )
    .join(' ');

  const canopyInnerEdgeD = canopySamples
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${pt.ix.toFixed(1)} ${pt.iy.toFixed(1)}`,
    )
    .join(' ');

  // Shadowed inner canopy soffit (underside overhang facing the camera across the upper bowl)
  const soffitSamples = Array.from({length: 33}, (_, i) =>
    sampleCanopy(178 + (184 * i) / 32),
  );
  const canopySoffitPath = `${soffitSamples
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${pt.ix.toFixed(1)} ${pt.iy.toFixed(1)}`,
    )
    .join(' ')} ${[...soffitSamples]
    .reverse()
    .map((pt) => `L ${pt.ix.toFixed(1)} ${(pt.iy + 3.8).toFixed(1)}`)
    .join(' ')} Z`;

  // Soft cast shadow dropped onto Tier 3 seating directly beneath the cantilevered canopy
  const canopyShadowPath = `${canopySamples
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${pt.ox.toFixed(1)} ${(pt.oy + 4.8).toFixed(1)}`,
    )
    .join(' ')} ${[...canopySamples]
    .reverse()
    .map((pt) => `L ${pt.ix.toFixed(1)} ${(pt.iy + 5.2).toFixed(1)}`)
    .join(' ')} Z`;

  // Sculpted outer steel fascia edge on visible left & right canopy flanks
  const outerFasciaBand = (degA: number, degB: number) => {
    const pts = Array.from({length: 13}, (_, i) =>
      sampleCanopy(degA + ((degB - degA) * i) / 12),
    );
    return `${pts
      .map(
        (pt, i) =>
          `${i === 0 ? 'M' : 'L'} ${pt.ox.toFixed(1)} ${pt.oy.toFixed(1)}`,
      )
      .join(' ')} ${[...pts]
      .reverse()
      .map((pt) => `L ${pt.ox.toFixed(1)} ${(pt.oy + 3.2).toFixed(1)}`)
      .join(' ')} Z`;
  };

  // Helper: Tiny stylized fan / pedestrian streaming across plaza
  const renderPedestrian = (
    x: number,
    y: number,
    shirt: string,
    key: string,
  ) => (
    <g key={key}>
      <ellipse
        cx={x + 0.8}
        cy={y + 0.35}
        rx="1.25"
        ry="0.55"
        fill="#52504A"
        opacity="0.3"
      />
      <line
        x1={x - 0.32}
        y1={y - 0.9}
        x2={x - 0.48}
        y2={y + 0.32}
        stroke="#334155"
        strokeWidth="0.52"
      />
      <line
        x1={x + 0.32}
        y1={y - 0.9}
        x2={x + 0.48}
        y2={y + 0.32}
        stroke="#334155"
        strokeWidth="0.52"
      />
      <rect
        x={x - 0.82}
        y={y - 2.6}
        width="1.64"
        height="1.85"
        rx="0.5"
        fill={shirt}
      />
      <circle
        cx={x}
        cy={y - 3.25}
        r="0.74"
        fill="#F2C8A2"
        stroke="#475569"
        strokeWidth="0.18"
      />
    </g>
  );

  // Helper: Towering vertical hero banner hugging the curved curtain-wall facade
  const renderFacadeBanner = ({
    degLeft,
    degRight,
    dyTop,
    dyBot,
    variant,
    key,
  }: {
    degLeft: number; // larger angle (left side on bottom arc)
    degRight: number; // smaller angle (right side on bottom arc)
    dyTop: number;
    dyBot: number;
    variant:
      | 'crimson-emblem'
      | 'player-batter'
      | 'center-hero'
      | 'player-pitcher'
      | 'promo-crimson'
      | 'promo-navy';
    key: string;
  }) => {
    const pL = stadiumPt(
      (degLeft * Math.PI) / 180,
      CX,
      R_ROOF_OUT.cy,
      R_ROOF_OUT.rx + 0.9,
      R_ROOF_OUT.ry + 0.5,
    );
    const pR = stadiumPt(
      (degRight * Math.PI) / 180,
      CX,
      R_ROOF_OUT.cy,
      R_ROOF_OUT.rx + 0.9,
      R_ROOF_OUT.ry + 0.5,
    );
    const tl = {x: pL.x, y: pL.y + dyTop};
    const tr = {x: pR.x, y: pR.y + dyTop};
    const br = {x: pR.x, y: pR.y + dyBot};
    const bl = {x: pL.x, y: pL.y + dyBot};

    // Bilinear map (u in 0..1 left->right, v in 0..1 top->bottom) onto banner quad
    const bm = (u: number, v: number) => ({
      x: tl.x + (tr.x - tl.x) * u,
      y: tl.y + (tr.y - tl.y) * u + (dyBot - dyTop) * v,
    });
    const quad = (u0: number, v0: number, u1: number, v1: number) => {
      const a = bm(u0, v0);
      const b = bm(u1, v0);
      const c = bm(u1, v1);
      const d = bm(u0, v1);
      return `${a.x.toFixed(1)},${a.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)} ${c.x.toFixed(1)},${c.y.toFixed(1)} ${d.x.toFixed(1)},${d.y.toFixed(1)}`;
    };
    const ctr = bm(0.5, 0.5);

    const isCenter = variant === 'center-hero';
    const isCrimsonBase =
      variant === 'crimson-emblem' ||
      variant === 'center-hero' ||
      variant === 'promo-crimson';

    return (
      <g key={key}>
        {/* Subtle drop shadow behind hanging banner */}
        <polygon
          points={`${(tl.x + 1.1).toFixed(1)},${(tl.y + 1.0).toFixed(1)} ${(tr.x + 1.1).toFixed(1)},${(tr.y + 1.0).toFixed(1)} ${(br.x + 1.1).toFixed(1)},${(br.y + 1.0).toFixed(1)} ${(bl.x + 1.1).toFixed(1)},${(bl.y + 1.0).toFixed(1)}`}
          fill="#0F172A"
          opacity="0.38"
        />
        {/* Primary banner cloth field */}
        <polygon
          points={`${tl.x.toFixed(1)},${tl.y.toFixed(1)} ${tr.x.toFixed(1)},${tr.y.toFixed(1)} ${br.x.toFixed(1)},${br.y.toFixed(1)} ${bl.x.toFixed(1)},${bl.y.toFixed(1)}`}
          fill={isCrimsonBase ? '#C8232C' : '#142947'}
          stroke={isCenter ? '#F8FAFC' : '#E2E8F0'}
          strokeWidth={isCenter ? 0.65 : 0.45}
        />

        {/* Variant-specific crisp vector emblem / player portrait graphics */}
        {variant === 'crimson-emblem' && (
          <>
            <polygon points={quad(0.06, 0.06, 0.94, 0.36)} fill="#132238" />
            <polygon points={quad(0.06, 0.72, 0.94, 0.94)} fill="#132238" />
            <polygon
              points={`${bm(0.5, 0.39).x.toFixed(1)},${bm(0.5, 0.39).y.toFixed(1)} ${bm(0.82, 0.54).x.toFixed(1)},${bm(0.82, 0.54).y.toFixed(1)} ${bm(0.5, 0.69).x.toFixed(1)},${bm(0.5, 0.69).y.toFixed(1)} ${bm(0.18, 0.54).x.toFixed(1)},${bm(0.18, 0.54).y.toFixed(1)}`}
              fill="#F8FAFC"
              stroke="#F59E0B"
              strokeWidth="0.45"
            />
            <circle cx={bm(0.5, 0.21).x} cy={bm(0.5, 0.21).y} r="1.2" fill="#FBBF24" />
            <line
              x1={bm(0.18, 0.83).x}
              y1={bm(0.18, 0.83).y}
              x2={bm(0.82, 0.83).x}
              y2={bm(0.82, 0.83).y}
              stroke="#F8FAFC"
              strokeWidth="0.8"
            />
          </>
        )}

        {(variant === 'player-batter' || variant === 'player-pitcher') && (
          <>
            {/* Bright sunlit white/gold portrait backdrop panel */}
            <polygon points={quad(0.08, 0.14, 0.92, 0.78)} fill="#F1F5F9" />
            <polygon points={quad(0.08, 0.05, 0.92, 0.15)} fill="#F59E0B" />
            <polygon points={quad(0.08, 0.78, 0.92, 0.94)} fill="#C8232C" />
            {/* Stylized Player Portrait Silhouette (Navy + Gold highlights) */}
            <circle
              cx={bm(0.5, 0.31).x}
              cy={bm(0.5, 0.31).y}
              r="1.55"
              fill="#132238"
            />
            <polygon
              points={`${bm(0.28, 0.43).x.toFixed(1)},${bm(0.28, 0.43).y.toFixed(1)} ${bm(0.72, 0.43).x.toFixed(1)},${bm(0.72, 0.43).y.toFixed(1)} ${bm(0.66, 0.76).x.toFixed(1)},${bm(0.66, 0.76).y.toFixed(1)} ${bm(0.34, 0.76).x.toFixed(1)},${bm(0.34, 0.76).y.toFixed(1)}`}
              fill="#1E3A5F"
            />
            {variant === 'player-batter' ? (
              <line
                x1={bm(0.62, 0.48).x}
                y1={bm(0.62, 0.48).y}
                x2={bm(0.86, 0.22).x}
                y2={bm(0.86, 0.22).y}
                stroke="#B45309"
                strokeWidth="1.05"
                strokeLinecap="round"
              />
            ) : (
              <line
                x1={bm(0.32, 0.5).x}
                y1={bm(0.32, 0.5).y}
                x2={bm(0.14, 0.3).x}
                y2={bm(0.14, 0.3).y}
                stroke="#1E3A5F"
                strokeWidth="1.15"
                strokeLinecap="round"
              />
            )}
            <line
              x1={bm(0.2, 0.86).x}
              y1={bm(0.2, 0.86).y}
              x2={bm(0.8, 0.86).x}
              y2={bm(0.8, 0.86).y}
              stroke="#FEF08A"
              strokeWidth="0.75"
            />
          </>
        )}

        {variant === 'center-hero' && (
          <>
            {/* Grand Centerpiece Crimson / Navy / White Championship Hero Banner */}
            <polygon points={quad(0.05, 0.05, 0.95, 0.42)} fill="#102340" />
            <polygon points={quad(0.05, 0.42, 0.95, 0.49)} fill="#F59E0B" />
            <polygon points={quad(0.05, 0.84, 0.95, 0.95)} fill="#102340" />
            {/* White & Gold Center Shield Emblem */}
            <polygon
              points={`${bm(0.5, 0.14).x.toFixed(1)},${bm(0.5, 0.14).y.toFixed(1)} ${bm(0.82, 0.36).x.toFixed(1)},${bm(0.82, 0.36).y.toFixed(1)} ${bm(0.74, 0.72).x.toFixed(1)},${bm(0.74, 0.72).y.toFixed(1)} ${bm(0.5, 0.82).x.toFixed(1)},${bm(0.5, 0.82).y.toFixed(1)} ${bm(0.26, 0.72).x.toFixed(1)},${bm(0.26, 0.72).y.toFixed(1)} ${bm(0.18, 0.36).x.toFixed(1)},${bm(0.18, 0.36).y.toFixed(1)}`}
              fill="#F8FAFC"
              stroke="#FBBF24"
              strokeWidth="0.65"
            />
            <polygon
              points={`${bm(0.5, 0.24).x.toFixed(1)},${bm(0.5, 0.24).y.toFixed(1)} ${bm(0.7, 0.48).x.toFixed(1)},${bm(0.7, 0.48).y.toFixed(1)} ${bm(0.5, 0.72).x.toFixed(1)},${bm(0.5, 0.72).y.toFixed(1)} ${bm(0.3, 0.48).x.toFixed(1)},${bm(0.3, 0.48).y.toFixed(1)}`}
              fill="#C8232C"
            />
            <circle cx={ctr.x} cy={ctr.y - 0.2} r="1.45" fill="#FFFFFF" />
            <line
              x1={bm(0.2, 0.9).x}
              y1={bm(0.2, 0.9).y}
              x2={bm(0.8, 0.9).x}
              y2={bm(0.8, 0.9).y}
              stroke="#FDE68A"
              strokeWidth="0.85"
            />
          </>
        )}

        {variant === 'promo-crimson' && (
          <>
            <polygon points={quad(0.08, 0.08, 0.92, 0.34)} fill="#132238" />
            <polygon points={quad(0.12, 0.42, 0.88, 0.62)} fill="#F8FAFC" />
            <polygon points={quad(0.08, 0.72, 0.92, 0.92)} fill="#F59E0B" />
          </>
        )}

        {variant === 'promo-navy' && (
          <>
            <polygon points={quad(0.08, 0.08, 0.92, 0.28)} fill="#C8232C" />
            <polygon points={quad(0.1, 0.36, 0.9, 0.68)} fill="#38BDF8" />
            <circle cx={ctr.x} cy={ctr.y + 0.3} r="1.5" fill="#F8FAFC" />
            <polygon points={quad(0.08, 0.76, 0.92, 0.92)} fill="#F59E0B" />
          </>
        )}

        {/* Crisp top & bottom steel banner mounting rods */}
        <line
          x1={tl.x - 0.6}
          y1={tl.y}
          x2={tr.x + 0.6}
          y2={tr.y}
          stroke="#CBD5E1"
          strokeWidth="0.9"
        />
        <line
          x1={bl.x - 0.5}
          y1={bl.y}
          x2={br.x + 0.5}
          y2={br.y}
          stroke="#94A3B8"
          strokeWidth="0.7"
        />
      </g>
    );
  };

  // Outfield solid dark-green wall polygon nodes
  const wallNodes: Point2D[] = [
    {x: 124, y: 76.5},
    {x: 135, y: 66},
    {x: 149, y: 57.5},
    {x: 164, y: 52.5},
    {x: 180, y: 50.5},
    {x: 196, y: 52.5},
    {x: 211, y: 57.5},
    {x: 225, y: 66},
    {x: 236, y: 76.5},
  ];
  const wallH = 5.2;
  const {wallBasePath, wallTopPath, wallBandPath} = buildWallPaths(
    wallNodes,
    wallH,
  );

  // Deterministic speckled sold-out crowd highlight dots across all 3 concentric 360° tiers
  const crowdDots: Array<{x: number; y: number; tone: number}> = [];
  const tierRingSpecs: Array<{
    cy: number;
    rx: number;
    ry: number;
    count: number;
  }> = [
    {cy: 79.9, rx: 64.5, ry: 34.6, count: 46},
    {cy: 80.0, rx: 70.5, ry: 37.8, count: 50},
    {cy: 80.4, rx: 84.5, ry: 45.6, count: 58},
    {cy: 80.5, rx: 90.8, ry: 49.0, count: 62},
    {cy: 80.9, rx: 104.2, ry: 56.3, count: 68},
    {cy: 81.0, rx: 110.2, ry: 59.5, count: 72},
  ];
  tierRingSpecs.forEach((ring, rIdx) => {
    for (let i = 0; i < ring.count; i++) {
      const a = ((i + (rIdx % 2) * 0.5) / ring.count) * Math.PI * 2;
      const jitterR = ((i * 11 + rIdx * 7) % 3) - 1;
      const pt = stadiumPt(
        a,
        CX,
        ring.cy,
        ring.rx + jitterR * 0.85,
        ring.ry + jitterR * 0.45,
      );
      crowdDots.push({
        x: Math.round(pt.x * 10) / 10,
        y: Math.round(pt.y * 10) / 10,
        tone: (i * 5 + rIdx * 3) % 5,
      });
    }
  });

  // Sculpted pale limestone vertical piers spaced cleanly around facade & flanking hero banners
  const pierAnglesDeg = [
    0, 12, 24, 36, 48, 59, 70.5, 82, 98, 109.5, 121, 130, 140, 150, 160, 170,
    180,
  ];

  // 8 Tall Lattice-Steel Multi-Bulb Floodlight Towers around the perimeter
  const lightTowers: LatticeLightTowerSpec[] = [
    {x: 62, y: 55, h: 31, angle: 22, shadowDx: 13, shadowDy: 4.8, scale: 0.9},
    {x: 116, y: 31, h: 21, angle: 12, shadowDx: 10, shadowDy: 4.0, scale: 0.82},
    {x: 266, y: 37, h: 25, angle: -15, shadowDx: 11, shadowDy: 4.2, scale: 0.85},
    {x: 299, y: 60, h: 32, angle: -22, shadowDx: 13, shadowDy: 4.8, scale: 0.9},
    {x: 74, y: 113, h: 34, angle: 24, shadowDx: 13, shadowDy: 5.0, scale: 0.95},
    {x: 135, y: 141, h: 36, angle: 14, shadowDx: 14, shadowDy: 5.2, scale: 0.98},
    {x: 225, y: 141, h: 36, angle: -14, shadowDx: 14, shadowDy: 5.2, scale: 0.98},
    {x: 286, y: 113, h: 34, angle: -24, shadowDx: 13, shadowDy: 5.0, scale: 0.95},
  ];

  // Street traffic cars (taxis, sedans & vans) sharing avenues with 2 white shuttle buses
  const avenueVehicles: StreetVehicleSpec[] = [
    {x: 22, y: 132, axis: 'se', body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
    {x: 110, y: 183, axis: 'se', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A'},
    {x: 136, y: 190, axis: 'se', body: '#3B82C4', roof: '#69A8E2', shade: '#285D90'},
    {x: 222, y: 191, axis: 'ne', body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
    {x: 250, y: 182, axis: 'ne', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', isVan: true},
    {x: 334, y: 134, axis: 'ne', body: '#2BA8B5', roof: '#5BCBD6', shade: '#1E7A85'},
  ];

  // Densely packed, lively swarm of sold-out fans streaming across lower-left & bottom-center plaza
  const plazaFans: Array<{x: number; y: number; shirt: string}> = [
    // Lower-left entrance pavilion swarm (in front of the 2 left banners)
    {x: 56, y: 134, shirt: '#DC2626'},
    {x: 62, y: 138, shirt: '#F8FAFC'},
    {x: 67, y: 141, shirt: '#1E40AF'},
    {x: 73, y: 145, shirt: '#DC2626'},
    {x: 78, y: 142, shirt: '#F59E0B'},
    {x: 82, y: 149, shirt: '#F8FAFC'},
    {x: 87, y: 146, shirt: '#DC2626'},
    {x: 91, y: 152, shirt: '#3B82F6'},
    {x: 95, y: 155, shirt: '#DC2626'},
    {x: 100, y: 153, shirt: '#F8FAFC'},
    {x: 105, y: 158, shirt: '#10B981'},
    {x: 109, y: 162, shirt: '#DC2626'},
    {x: 114, y: 160, shirt: '#F59E0B'},
    {x: 118, y: 165, shirt: '#F8FAFC'},
    {x: 123, y: 168, shirt: '#1D4ED8'},
    {x: 128, y: 166, shirt: '#DC2626'},
    // Bottom-center grand home-plate entrance crowd swarm (dense wave entering main doors)
    {x: 133, y: 171, shirt: '#F8FAFC'},
    {x: 137, y: 175, shirt: '#DC2626'},
    {x: 141, y: 172, shirt: '#3B82F6'},
    {x: 145, y: 177, shirt: '#F59E0B'},
    {x: 149, y: 174, shirt: '#DC2626'},
    {x: 153, y: 180, shirt: '#F8FAFC'},
    {x: 156, y: 175, shirt: '#DC2626'},
    {x: 160, y: 182, shirt: '#1E40AF'},
    {x: 163, y: 177, shirt: '#F8FAFC'},
    {x: 167, y: 184, shirt: '#DC2626'},
    {x: 170, y: 179, shirt: '#F59E0B'},
    {x: 174, y: 185, shirt: '#DC2626'},
    {x: 177, y: 178, shirt: '#F8FAFC'},
    {x: 180, y: 183, shirt: '#DC2626'},
    {x: 183, y: 179, shirt: '#3B82F6'},
    {x: 187, y: 185, shirt: '#F8FAFC'},
    {x: 190, y: 178, shirt: '#DC2626'},
    {x: 194, y: 183, shirt: '#10B981'},
    {x: 197, y: 177, shirt: '#DC2626'},
    {x: 201, y: 182, shirt: '#F59E0B'},
    {x: 205, y: 176, shirt: '#F8FAFC'},
    {x: 209, y: 181, shirt: '#DC2626'},
    {x: 213, y: 175, shirt: '#3B82F6'},
    {x: 217, y: 179, shirt: '#F8FAFC'},
    {x: 222, y: 174, shirt: '#DC2626'},
    {x: 227, y: 172, shirt: '#F59E0B'},
    // Lower-right plaza stream
    {x: 236, y: 168, shirt: '#F8FAFC'},
    {x: 243, y: 164, shirt: '#DC2626'},
    {x: 249, y: 161, shirt: '#3B82F6'},
    {x: 256, y: 158, shirt: '#F8FAFC'},
    {x: 263, y: 154, shirt: '#DC2626'},
    {x: 271, y: 150, shirt: '#10B981'},
    {x: 278, y: 146, shirt: '#F8FAFC'},
    {x: 285, y: 142, shirt: '#DC2626'},
    {x: 294, y: 137, shirt: '#3B82F6'},
  ];

  return (
    <svg
      viewBox="0 0 360 202"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full block"
      role="img"
      aria-label={`Stadium Seating capacity illustration level 6 of ${MAX_FACILITY_LEVEL}`}>
      <defs>
        {/* Sunlit metropolitan parkland grass */}
        <linearGradient id={`${pfx}-lawn`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#94C929" />
          <stop offset="55%" stopColor="#89BE22" />
          <stop offset="100%" stopColor="#77AB1B" />
        </linearGradient>

        {/* Metropolitan asphalt city streets & surface parking lots */}
        <linearGradient id={`${pfx}-asphalt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6A5E58" />
          <stop offset="55%" stopColor="#635852" />
          <stop offset="100%" stopColor="#5F5550" />
        </linearGradient>

        {/* Pale metropolitan concrete sidewalk & grand plaza */}
        <linearGradient id={`${pfx}-plaza`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#EDE8E0" />
          <stop offset="55%" stopColor="#E6E1D8" />
          <stop offset="100%" stopColor="#D9D3C8" />
        </linearGradient>

        {/* Field warning track & infield dirt */}
        <linearGradient id={`${pfx}-track`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#D59252" />
          <stop offset="100%" stopColor="#C98545" />
        </linearGradient>
        <linearGradient id={`${pfx}-infield-dirt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E5A25E" />
          <stop offset="60%" stopColor="#DF9855" />
          <stop offset="100%" stopColor="#CE8747" />
        </linearGradient>

        {/* Full-360° Triple-Tier Packed Crimson Seating Gradients */}
        <linearGradient id={`${pfx}-tier1`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#CE323A" />
          <stop offset="55%" stopColor="#C22830" />
          <stop offset="100%" stopColor="#9E1B22" />
        </linearGradient>
        <linearGradient id={`${pfx}-tier2`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#DA3C44" />
          <stop offset="52%" stopColor="#C62A32" />
          <stop offset="100%" stopColor="#A61E25" />
        </linearGradient>
        <linearGradient id={`${pfx}-tier3`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E2424A" />
          <stop offset="50%" stopColor="#CE2F37" />
          <stop offset="100%" stopColor="#AE2028" />
        </linearGradient>

        {/* Foreground matte dark-charcoal upper rim (#36343A / #252429) */}
        <linearGradient id={`${pfx}-roof-ring`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#43414A" />
          <stop offset="48%" stopColor="#36343A" />
          <stop offset="100%" stopColor="#252429" />
        </linearGradient>

        {/* Sculpted Brushed Silver-Steel Partial Canopy Roof (#C8D3DC -> #A2B1BC -> #8596A4) */}
        <linearGradient id={`${pfx}-canopy-steel`} x1="0" y1="0" x2="1" y2="0.85">
          <stop offset="0%" stopColor="#D3DDE5" />
          <stop offset="28%" stopColor="#C8D3DC" />
          <stop offset="58%" stopColor="#A2B1BC" />
          <stop offset="86%" stopColor="#91A1AE" />
          <stop offset="100%" stopColor="#7E8E9B" />
        </linearGradient>

        {/* Shadowed Inner Canopy Soffit / Overhang (#677682 -> #4A5863) */}
        <linearGradient id={`${pfx}-canopy-soffit`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#677682" />
          <stop offset="100%" stopColor="#46545F" />
        </linearGradient>

        {/* Sweeping Teal-Blue Glass Curtain-Wall Atrium Exterior */}
        <linearGradient id={`${pfx}-curtain-glass`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5D9AA9" />
          <stop offset="32%" stopColor="#4E8594" />
          <stop offset="68%" stopColor="#3B6A78" />
          <stop offset="100%" stopColor="#294E5A" />
        </linearGradient>

        {/* Sculpted Pale Limestone Structural Piers & Spandrels */}
        <linearGradient id={`${pfx}-limestone`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#E4DFD6" />
          <stop offset="48%" stopColor="#DCD6CC" />
          <stop offset="100%" stopColor="#BEB7AC" />
        </linearGradient>

        {/* Vibrant Color HD Jumbotron Graphic (Right-Field / 1st-Base Facade) */}
        <linearGradient id={`${pfx}-rf-hd`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0EA5E9" />
          <stop offset="48%" stopColor="#D946EF" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>

        {/* Glowing Cyan/Teal LED Ribbon Gradient */}
        <linearGradient id={`${pfx}-led-cyan`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#28A3B5" />
          <stop offset="30%" stopColor="#4ED0DF" />
          <stop offset="50%" stopColor="#A5F3FC" />
          <stop offset="70%" stopColor="#4ED0DF" />
          <stop offset="100%" stopColor="#28A3B5" />
        </linearGradient>

        {/* Floodlight bright white/soft-gold daytime glow */}
        <radialGradient id={`${pfx}-bulb-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="46%" stopColor="#FEF3C7" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
        </radialGradient>

        {/* Field mowed grass clips */}
        <clipPath id={`${pfx}-outfield-clip`}>
          <polygon points="180,102.5 129,76.5 152,60.5 180,54 208,60.5 231,76.5" />
        </clipPath>
        <clipPath id={`${pfx}-inner-infield-clip`}>
          <polygon points="180,100.7 162.5,93.5 180,86.3 197.5,93.5" />
        </clipPath>
      </defs>

      {/* ===================================================================
          1. BUSTLING METROPOLITAN STADIUM DISTRICT GROUND, LOTS & AVENUES
          =================================================================== */}
      <rect x="0" y="0" width="360" height="202" fill={`url(#${pfx}-lawn)`} />
      <polygon points="0,0 185,0 60,202 0,202" fill="#AEDD44" opacity="0.14" />

      {/* Central Wide Pale Limestone Stadium Plaza Block */}
      <polygon
        points="180,0 360,90 360,126 180,202 0,126 0,90"
        fill={`url(#${pfx}-plaza)`}
      />

      {/* Subtle architectural stone paving grid across front home-plate plaza */}
      <g stroke="#CEC8BC" strokeWidth="0.55" opacity="0.72">
        <line x1="180" y1="168" x2="180" y2="201" />
        <line x1="140" y1="164" x2="120" y2="180" />
        <line x1="220" y1="164" x2="240" y2="180" />
        <line x1="90" y1="144" x2="58" y2="148" />
        <line x1="270" y1="144" x2="302" y2="148" />
        <path
          d="M 54 136 Q 116 180, 180 191 Q 244 180, 306 136"
          fill="none"
          stroke="#D3CDC2"
          strokeWidth="0.75"
        />
      </g>

      {/* Upper-Left Packed Surface Parking Lot */}
      <g>
        <polygon
          points="0,44 64,12 88,24 58,92 0,114"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4F4642"
          strokeWidth="0.7"
        />
        {[0, 1, 2, 3, 4].map((si) => (
          <g
            key={`ulst6-${si}`}
            stroke="#F4F1EA"
            strokeWidth="0.5"
            opacity="0.72">
            <line
              x1={4 + si * 10}
              y1={64 - si * 5}
              x2={12 + si * 10}
              y2={68 - si * 5}
            />
            <line
              x1={8 + si * 10}
              y1={80 - si * 5}
              x2={16 + si * 10}
              y2={84 - si * 5}
            />
          </g>
        ))}
      </g>

      {/* Bottom-Left & Bottom-Right Packed Corner Surface Parking Lots */}
      <g>
        <polygon
          points="0,136 132,202 0,202"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4D4440"
          strokeWidth="0.7"
        />
        <polygon
          points="360,136 228,202 360,202"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4D4440"
          strokeWidth="0.7"
        />
        {[0, 1, 2, 3, 4, 5, 6].map((si) => (
          <g
            key={`blrst6-${si}`}
            stroke="#F4F1EA"
            strokeWidth="0.52"
            opacity="0.72">
            <line
              x1={6 + si * 14}
              y1={148 + si * 7}
              x2={14 + si * 14}
              y2={144 + si * 7}
            />
            <line
              x1={354 - si * 14}
              y1={148 + si * 7}
              x2={346 - si * 14}
              y2={144 + si * 7}
            />
          </g>
        ))}
      </g>

      {/* Wide Pale Sidewalks (#E6E1D8) & Diagonal Asphalt City Streets */}
      <g>
        <polygon points="0,111 182,202 126,202 0,139" fill="#E6E1D8" />
        <polygon
          points="0,116.5 171,202 141,202 0,131.5"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4C433F"
          strokeWidth="0.65"
        />
        <polygon points="360,111 178,202 234,202 360,139" fill="#E6E1D8" />
        <polygon
          points="360,116.5 189,202 219,202 360,131.5"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4C433F"
          strokeWidth="0.65"
        />
        <line
          x1="0"
          y1="124"
          x2="156"
          y2="202"
          stroke="#F4F1EA"
          strokeWidth="0.85"
          strokeDasharray="6 5"
          opacity="0.88"
        />
        <line
          x1="360"
          y1="124"
          x2="204"
          y2="202"
          stroke="#F4F1EA"
          strokeWidth="0.85"
          strokeDasharray="6 5"
          opacity="0.88"
        />
        {[0, 1, 2].map((ci) => (
          <g key={`cw6-${ci}`} opacity="0.72">
            <line
              x1={148 + ci * 4}
              y1={195 - ci * 2}
              x2={155 + ci * 4}
              y2={198.5 - ci * 2}
              stroke="#FFFFFF"
              strokeWidth="1.25"
            />
            <line
              x1={212 - ci * 4}
              y1={195 - ci * 2}
              x2={205 - ci * 4}
              y2={198.5 - ci * 2}
              stroke="#FFFFFF"
              strokeWidth="1.25"
            />
          </g>
        ))}
        <polygon
          points="180,189 192,195 180,201 168,195"
          fill="#6FA824"
          stroke="#DCD6CA"
          strokeWidth="0.85"
        />
      </g>

      {/* ===================================================================
          2. UPPER-LEFT PARKING GARAGES & UPPER-RIGHT TRANSIT OVERPASS DECK
          =================================================================== */}
      {SURFACE_LOT_CARS_L5_L6.slice(0, 9).map((car, i) =>
        renderIsoCarL5L6(car, `ulc6-${i}`),
      )}

      {renderParkingGarageL5L6({
        x: 68,
        y: 16,
        uLen: 36,
        vLen: 26,
        floors: 3,
        roofCars: GARAGE_ROOF_CARS_UL2,
        key: 'garage6-ul-2',
      })}

      {renderParkingGarageL5L6({
        x: 20,
        y: 36,
        uLen: 40,
        vLen: 26,
        floors: 3,
        roofCars: GARAGE_ROOF_CARS_UL1,
        key: 'garage6-ul-1',
      })}

      <g>
        <polygon
          points="248,0 360,0 360,108 292,76"
          fill="#7FB622"
          opacity="0.72"
        />
        <polygon
          points="324,52 360,70 360,84 324,66"
          fill="#B9B2A6"
          stroke="#8D867B"
          strokeWidth="0.6"
        />
        <polygon
          points="324,42 360,60 360,72 324,54"
          fill="#DDD6CA"
          stroke="#9E978B"
          strokeWidth="0.65"
        />
        {renderParkingGarageL5L6({
          x: 274,
          y: 26,
          uLen: 64,
          vLen: 36,
          floors: 3,
          roofCars: GARAGE_ROOF_CARS_UR,
          key: 'garage6-ur-transit',
        })}
        {renderIsoCarL5L6(
          {
            x: 344,
            y: 57,
            axis: 'se',
            body: '#F4C419',
            roof: '#FDE047',
            shade: '#BE900A',
            scale: 0.9,
            isVan: true,
          },
          'ur6-yellow-shuttle',
        )}
        {renderRoundTreeL5L6(308, 66, 0.88, 'tr6-ur1')}
        {renderRoundTreeL5L6(324, 74, 0.95, 'tr6-ur2')}
        {renderRoundTreeL5L6(340, 82, 0.92, 'tr6-ur3')}
        {renderRoundTreeL5L6(352, 92, 0.88, 'tr6-ur4')}
        {renderRoundTreeL5L6(318, 90, 0.86, 'tr6-ur5')}
      </g>

      {/* ===================================================================
          3. MODERN LIMESTONE & TEAL-BLUE GLASS CURTAIN-WALL EXTERIOR
             + 5 TOWERING CENTRAL HERO BANNERS + 2 LEFT-PAVILION BANNERS
          =================================================================== */}
      <g>
        {/* Ground shadow cast by monumental stadium onto wide pale plaza */}
        <path
          d={arcBandD(-6, 186, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry, 22, 29, 44)}
          fill="#858076"
          opacity="0.4"
          transform="translate(3, 1.5)"
        />
        {/* Pale Limestone Ground-Level Plinth */}
        <path
          d={arcBandD(-4, 184, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx + 1.5, R_ROOF_OUT.ry + 0.8, 21.8, 25.0, 44)}
          fill={`url(#${pfx}-limestone)`}
          stroke="#9C9589"
          strokeWidth="0.6"
        />
        {/* Sweeping Multi-Story Teal-Blue Glass Curtain-Wall Atrium Facade */}
        <path
          d={arcBandD(-4, 184, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry, 3.0, 22.8, 44)}
          fill={`url(#${pfx}-curtain-glass)`}
          stroke="#254450"
          strokeWidth="0.65"
        />
        {/* Diagonal Specular Glass Reflections */}
        {[12, 34, 56, 82, 108, 134, 158].map((deg, gi) => {
          const pA = stadiumPt((deg * Math.PI) / 180, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry);
          const pB = stadiumPt(((deg + 9) * Math.PI) / 180, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry);
          return (
            <polygon
              key={`gspec6-${gi}`}
              points={`${pA.x.toFixed(1)},${(pA.y + 4.2).toFixed(1)} ${pB.x.toFixed(1)},${(pB.y + 4.2).toFixed(1)} ${(pB.x - 3.5).toFixed(1)},${(pB.y + 21.5).toFixed(1)} ${(pA.x - 3.5).toFixed(1)},${(pA.y + 21.5).toFixed(1)}`}
              fill="#9CD8E6"
              opacity={gi % 2 === 0 ? 0.28 : 0.16}
            />
          );
        })}
        {/* Fine Dark Vertical Curtain-Wall Glass Mullions */}
        {Array.from({length: 37}, (_, i) => (i / 36) * 180).map((deg, mi) => {
          const pt = stadiumPt((deg * Math.PI) / 180, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry);
          return (
            <line
              key={`gmull6-${mi}`}
              x1={pt.x}
              y1={pt.y + 3.4}
              x2={pt.x}
              y2={pt.y + 22.4}
              stroke="#1E3843"
              strokeWidth="0.48"
              opacity="0.72"
            />
          );
        })}
        {/* Main Entrance Atrium Doorways directly below the 5 Hero Banners */}
        {[70, 80, 90, 100].map((deg, gi) => {
          const p0 = stadiumPt((deg * Math.PI) / 180, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry);
          const p1 = stadiumPt(((deg + 8) * Math.PI) / 180, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry);
          return (
            <polygon
              key={`atrium6-${gi}`}
              points={`${p0.x.toFixed(1)},${(p0.y + 18.2).toFixed(1)} ${p1.x.toFixed(1)},${(p1.y + 18.2).toFixed(1)} ${p1.x.toFixed(1)},${(p1.y + 22.8).toFixed(1)} ${p0.x.toFixed(1)},${(p0.y + 22.8).toFixed(1)}`}
              fill="#132934"
              stroke="#8AC7D6"
              strokeWidth="0.45"
            />
          );
        })}
        {/* Sculpted Horizontal Pale Limestone Structural Floor Spandrels (3 Stories) */}
        <path
          d={arcBandD(-4, 184, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry, 3.0, 5.2, 44)}
          fill={`url(#${pfx}-limestone)`}
          stroke="#9E978B"
          strokeWidth="0.45"
        />
        <path
          d={arcBandD(-4, 184, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry, 9.4, 11.1, 44)}
          fill={`url(#${pfx}-limestone)`}
          stroke="#9B9488"
          strokeWidth="0.4"
        />
        <path
          d={arcBandD(-4, 184, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry, 15.6, 17.3, 44)}
          fill={`url(#${pfx}-limestone)`}
          stroke="#9B9488"
          strokeWidth="0.4"
        />
        {/* Sculpted Vertical Pale Limestone Piers Framing Curtain Wall & Banner Bays */}
        {pierAnglesDeg.map((deg, pi) => {
          const pt = stadiumPt((deg * Math.PI) / 180, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry);
          const isMainPier = deg >= 58 && deg <= 122;
          const halfW = isMainPier ? 1.45 : 1.15;
          return (
            <g key={`pier6-${pi}`}>
              <rect
                x={pt.x - halfW}
                y={pt.y + 3.0}
                width={halfW * 1.15}
                height="20.4"
                fill="#E3DDD4"
              />
              <rect
                x={pt.x + halfW * 0.15}
                y={pt.y + 3.0}
                width={halfW * 0.85}
                height="20.4"
                fill="#B3ACA0"
              />
            </g>
          );
        })}

        {/* Main Home-Plate Cantilevered Glass & Limestone Entrance Canopy */}
        <path
          d={arcBandD(70, 110, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx + 2.8, R_ROOF_OUT.ry + 1.5, 18.2, 20.4, 16)}
          fill="#EAE5DC"
          stroke="#9C9589"
          strokeWidth="0.55"
        />
        <path
          d={arcPathD(70, 110, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx + 2.8, R_ROOF_OUT.ry + 1.5, 20.6, 16)}
          fill="none"
          stroke="#3B6A78"
          strokeWidth="0.85"
        />

        {/* 5 TOWERING VERTICAL FULL-HEIGHT HERO BANNERS across Curved Central Entrance Facade */}
        {renderFacadeBanner({
          degLeft: 119.5,
          degRight: 111.5,
          dyTop: 3.4,
          dyBot: 19.2,
          variant: 'crimson-emblem',
          key: 'hero-b1',
        })}
        {renderFacadeBanner({
          degLeft: 108,
          degRight: 100,
          dyTop: 3.4,
          dyBot: 19.2,
          variant: 'player-batter',
          key: 'hero-b2',
        })}
        {renderFacadeBanner({
          degLeft: 96.5,
          degRight: 83.5,
          dyTop: 2.6,
          dyBot: 19.6,
          variant: 'center-hero',
          key: 'hero-b3',
        })}
        {renderFacadeBanner({
          degLeft: 80,
          degRight: 72,
          dyTop: 3.4,
          dyBot: 19.2,
          variant: 'player-pitcher',
          key: 'hero-b4',
        })}
        {renderFacadeBanner({
          degLeft: 68.5,
          degRight: 60.5,
          dyTop: 3.4,
          dyBot: 19.2,
          variant: 'crimson-emblem',
          key: 'hero-b5',
        })}

        {/* 2 VERTICAL PROMOTIONAL BANNERS on Left-Front Entrance Pavilion Facade */}
        {renderFacadeBanner({
          degLeft: 148.5,
          degRight: 141.5,
          dyTop: 4.0,
          dyBot: 18.8,
          variant: 'promo-crimson',
          key: 'left-b1',
        })}
        {renderFacadeBanner({
          degLeft: 138.5,
          degRight: 131.5,
          dyTop: 4.0,
          dyBot: 18.8,
          variant: 'promo-navy',
          key: 'left-b2',
        })}
      </g>

      {/* ===================================================================
          4. FULL 3-TIER PACKED CRIMSON STADIUM BOWL, CYAN LED RIBBONS,
             CF CRIMSON FASCIA & RIGHT-FIELD HD JUMBOTRON
          =================================================================== */}
      <path
        d={closedLoopD(CX, R_T3_OUT.cy, R_T3_OUT.rx + 0.5, R_T3_OUT.ry + 0.5)}
        fill="#1E1C22"
      />

      {/* TIER 3 — Upper Mega-Deck */}
      <g>
        <path
          d={`${closedLoopD(CX, R_T3_OUT.cy, R_T3_OUT.rx, R_T3_OUT.ry)} ${closedLoopD(CX, R_T3_IN.cy, R_T3_IN.rx, R_T3_IN.ry)}`}
          fill={`url(#${pfx}-tier3)`}
          fillRule="evenodd"
          stroke="#7E161C"
          strokeWidth="0.6"
        />
        <path
          d={closedLoopD(CX, 80.9, 103.8, 56.1)}
          fill="none"
          stroke="#8C181F"
          strokeWidth="0.65"
        />
        <path
          d={closedLoopD(CX, 81.0, 109.2, 59.0)}
          fill="none"
          stroke="#84161D"
          strokeWidth="0.65"
        />
        {AISLE_ANGLES_DEG_360.map((deg, ai) => {
          const rad = (deg * Math.PI) / 180;
          const p0 = stadiumPt(rad, CX, R_T3_IN.cy, R_T3_IN.rx, R_T3_IN.ry);
          const p1 = stadiumPt(rad, CX, R_T3_OUT.cy, R_T3_OUT.rx, R_T3_OUT.ry);
          return (
            <line
              key={`a6-3-${ai}`}
              x1={p0.x}
              y1={p0.y}
              x2={p1.x}
              y2={p1.y}
              stroke="#F3EFE8"
              strokeWidth="1.05"
              opacity="0.88"
            />
          );
        })}
        <path
          d={`${closedLoopD(CX, R_T3_IN.cy, R_T3_IN.rx, R_T3_IN.ry)} ${closedLoopD(CX, R_T2_OUT.cy, R_T2_OUT.rx, R_T2_OUT.ry)}`}
          fill="#15171D"
          fillRule="evenodd"
        />
        {/* Glowing Cyan/Teal LED Ribbon #2 (Between Tier 2 & Tier 3) */}
        <path
          d={closedLoopD(CX, 80.65, 97.2, 52.6)}
          fill="none"
          stroke="#28A3B5"
          strokeWidth="2.4"
          opacity="0.62"
        />
        <path
          d={closedLoopD(CX, 80.65, 97.2, 52.6)}
          fill="none"
          stroke={`url(#${pfx}-led-cyan)`}
          strokeWidth="1.25"
        />
      </g>

      {/* TIER 2 — Middle Club Deck */}
      <g>
        <path
          d={`${closedLoopD(CX, R_T2_OUT.cy, R_T2_OUT.rx, R_T2_OUT.ry)} ${closedLoopD(CX, R_T2_IN.cy, R_T2_IN.rx, R_T2_IN.ry)}`}
          fill={`url(#${pfx}-tier2)`}
          fillRule="evenodd"
          stroke="#7A141A"
          strokeWidth="0.6"
        />
        <path
          d={closedLoopD(CX, 80.4, 84.0, 45.3)}
          fill="none"
          stroke="#88171E"
          strokeWidth="0.65"
        />
        <path
          d={closedLoopD(CX, 80.5, 89.8, 48.5)}
          fill="none"
          stroke="#7F151C"
          strokeWidth="0.65"
        />
        {AISLE_ANGLES_DEG_360.map((deg, ai) => {
          const rad = (deg * Math.PI) / 180;
          const p0 = stadiumPt(rad, CX, R_T2_IN.cy, R_T2_IN.rx, R_T2_IN.ry);
          const p1 = stadiumPt(rad, CX, R_T2_OUT.cy, R_T2_OUT.rx, R_T2_OUT.ry);
          return (
            <line
              key={`a6-2-${ai}`}
              x1={p0.x}
              y1={p0.y}
              x2={p1.x}
              y2={p1.y}
              stroke="#F3EFE8"
              strokeWidth="1.05"
              opacity="0.88"
            />
          );
        })}
        <path
          d={`${closedLoopD(CX, R_T2_IN.cy, R_T2_IN.rx, R_T2_IN.ry)} ${closedLoopD(CX, R_T1_OUT.cy, R_T1_OUT.rx, R_T1_OUT.ry)}`}
          fill="#14161C"
          fillRule="evenodd"
        />
        {/* Glowing Cyan/Teal LED Ribbon #1 (Between Tier 1 & Tier 2) */}
        <path
          d={closedLoopD(CX, 80.15, 76.9, 41.35)}
          fill="none"
          stroke="#28A3B5"
          strokeWidth="2.4"
          opacity="0.65"
        />
        <path
          d={closedLoopD(CX, 80.15, 76.9, 41.35)}
          fill="none"
          stroke={`url(#${pfx}-led-cyan)`}
          strokeWidth="1.25"
        />
        {/* Glowing Crimson-Red Center-Field Fascia Display */}
        <path
          d={arcBandD(-116, -64, CX, 80.15, 76.9, 41.35, -1.6, 1.8, 16)}
          fill="#E11D35"
          stroke="#191820"
          strokeWidth="0.45"
        />
        <path
          d={arcPathD(-112, -68, CX, 80.15, 76.9, 41.35, 0.1, 12)}
          fill="none"
          stroke="#FFE4E6"
          strokeWidth="0.85"
          strokeDasharray="3 1.8"
          opacity="0.92"
        />
      </g>

      {/* TIER 1 — Lower Bowl */}
      <g>
        <path
          d={`${closedLoopD(CX, R_T1_OUT.cy, R_T1_OUT.rx, R_T1_OUT.ry)} ${closedLoopD(CX, R_INNER.cy, R_INNER.rx, R_INNER.ry)}`}
          fill={`url(#${pfx}-tier1)`}
          fillRule="evenodd"
          stroke="#751319"
          strokeWidth="0.6"
        />
        <path
          d={closedLoopD(CX, 79.9, 64.2, 34.4)}
          fill="none"
          stroke="#86161D"
          strokeWidth="0.62"
        />
        <path
          d={closedLoopD(CX, 80.0, 69.8, 37.5)}
          fill="none"
          stroke="#79141A"
          strokeWidth="0.62"
        />
        {AISLE_ANGLES_DEG_360.map((deg, ai) => {
          const rad = (deg * Math.PI) / 180;
          const p0 = stadiumPt(rad, CX, R_INNER.cy, R_INNER.rx, R_INNER.ry);
          const p1 = stadiumPt(rad, CX, R_T1_OUT.cy, R_T1_OUT.rx, R_T1_OUT.ry);
          return (
            <line
              key={`a6-1-${ai}`}
              x1={p0.x}
              y1={p0.y}
              x2={p1.x}
              y2={p1.y}
              stroke="#F3EFE8"
              strokeWidth="0.95"
              opacity="0.86"
            />
          );
        })}
        {/* Colorful Lower-Left Interior Wall Video Panels */}
        {[
          {a0: 158, a1: 147, fill: '#E63946', accent: '#FFE4E6'},
          {a0: 145, a1: 134, fill: '#2EC4B6', accent: '#CCFBF1'},
          {a0: 132, a1: 121, fill: '#F59E0B', accent: '#FEF3C7'},
        ].map((panel, pi) => {
          const p0 = stadiumPt((panel.a0 * Math.PI) / 180, CX, 80.1, 76.2, 41.0);
          const p1 = stadiumPt((panel.a1 * Math.PI) / 180, CX, 80.1, 76.2, 41.0);
          return (
            <g key={`ll6-ad-${pi}`}>
              <polygon
                points={`${p0.x.toFixed(1)},${(p0.y - 1.6).toFixed(1)} ${p1.x.toFixed(1)},${(p1.y - 1.6).toFixed(1)} ${p1.x.toFixed(1)},${(p1.y + 2.2).toFixed(1)} ${p0.x.toFixed(1)},${(p0.y + 2.2).toFixed(1)}`}
                fill={panel.fill}
                stroke="#181920"
                strokeWidth="0.5"
              />
              <line
                x1={p0.x + 1.2}
                y1={p0.y + 0.3}
                x2={p1.x - 1.2}
                y2={p1.y + 0.3}
                stroke={panel.accent}
                strokeWidth="0.7"
                opacity="0.85"
              />
            </g>
          );
        })}
      </g>

      {/* Sold-Out Packed Crowd Highlight Speckles */}
      <g opacity="0.93">
        {crowdDots.map((pt, idx) => (
          <circle
            key={`cr6-${idx}`}
            cx={pt.x}
            cy={pt.y}
            r={idx % 3 === 0 ? 0.78 : 0.56}
            fill={CROWD_PALETTE_L5_L6[pt.tone]}
          />
        ))}
      </g>

      {/* Large Vibrant Color HD Jumbotron Mounted Inside Right-Field / 1st-Base Facade + Warm Gold Lower Ticker */}
      <g>
        <polygon
          points="245,65.5 275,79.5 275,95.5 245,81.5"
          fill="#0E1118"
          opacity="0.46"
          transform="translate(1.5, 2)"
        />
        <polygon
          points="244,62.5 276,77.5 276,94.0 244,79.0"
          fill="#141821"
          stroke="#526072"
          strokeWidth="0.75"
        />
        {/* Vibrant glowing blue / magenta / emerald HD video screen */}
        <polygon
          points="246,65.2 274,78.4 274,89.4 246,76.2"
          fill={`url(#${pfx}-rf-hd)`}
        />
        <polygon
          points="246,65.2 262,72.7 256,80.8 246,76.2"
          fill="#38BDF8"
          opacity="0.56"
        />
        <polygon
          points="260,71.8 274,78.4 274,84.8 264,80.1"
          fill="#34D399"
          opacity="0.62"
        />
        <line
          x1="248.5"
          y1="69.8"
          x2="271.5"
          y2="80.6"
          stroke="#FFFFFF"
          strokeWidth="1.05"
          strokeDasharray="4 2"
          opacity="0.92"
        />
        <line
          x1="248.5"
          y1="73.4"
          x2="267.5"
          y2="82.3"
          stroke="#FEF08A"
          strokeWidth="0.85"
          opacity="0.88"
        />
        {/* Warm Gold Lower Ticker Bar */}
        <polygon
          points="246,77.0 274,90.2 274,92.6 246,79.4"
          fill="#F59E0B"
        />
        <line
          x1="248"
          y1="79.0"
          x2="272"
          y2="90.3"
          stroke="#FEF3C7"
          strokeWidth="0.75"
          strokeDasharray="3 1.5"
        />
        <line
          x1="244.5"
          y1="62.8"
          x2="275.5"
          y2="77.3"
          stroke="#67E8F9"
          strokeWidth="0.85"
          opacity="0.85"
        />
      </g>

      {/* ===================================================================
          5. ISOMETRIC STRIPED BASEBALL FIELD WITH ON-FIELD PLAYERS
          =================================================================== */}
      <path
        d={closedLoopD(CX, R_INNER.cy, R_INNER.rx, R_INNER.ry)}
        fill="#4A8E1E"
        stroke="#17523C"
        strokeWidth="1.2"
      />
      <polygon
        points="180,106.5 124,76.5 149,57.5 180,50.5 211,57.5 236,76.5"
        fill={`url(#${pfx}-track)`}
      />
      <g clipPath={`url(#${pfx}-outfield-clip)`}>
        <rect x="124" y="51.5" width="112" height="54" fill="#59A626" />
        {Array.from({length: 12}).map((_, idx) => (
          <rect
            key={`of6-stripe-${idx}`}
            x={124 + idx * 10}
            y="51.5"
            width="5"
            height="54"
            fill="#4B931E"
          />
        ))}
      </g>
      <path
        d="M 180 106.5 L 147 89 Q 160 75, 180 73 Q 200 75, 213 89 Z"
        fill={`url(#${pfx}-infield-dirt)`}
      />
      <ellipse
        cx="180"
        cy="104.7"
        rx="9.4"
        ry="5.1"
        fill={`url(#${pfx}-infield-dirt)`}
      />
      <g clipPath={`url(#${pfx}-inner-infield-clip)`}>
        <rect x="158" y="83.5" width="44" height="20" fill="#59A626" />
        {Array.from({length: 6}).map((_, idx) => (
          <rect
            key={`if6-stripe-${idx}`}
            x={154 + idx * 10}
            y="83.5"
            width="5"
            height="20"
            fill="#4B931E"
          />
        ))}
      </g>
      <ellipse cx="180" cy="93.5" rx="4.9" ry="2.8" fill="#DF9855" />
      <ellipse cx="179.5" cy="93.1" rx="3.4" ry="1.8" fill="#E9AC6E" opacity="0.72" />
      <rect x="178.4" y="92.9" width="3.2" height="1.0" rx="0.2" fill="#FFFFFF" />
      <line x1="180" y1="104.5" x2="124" y2="76.5" stroke="#FFFFFF" strokeWidth="1.0" opacity="0.96" />
      <line x1="180" y1="104.5" x2="236" y2="76.5" stroke="#FFFFFF" strokeWidth="1.0" opacity="0.96" />
      {[
        {x: 158, y: 93.5},
        {x: 180, y: 82.5},
        {x: 202, y: 93.5},
      ].map((b, i) => (
        <polygon
          key={`b6-${i}`}
          points={`${b.x},${b.y - 1.35} ${b.x + 2.4},${b.y} ${b.x},${b.y + 1.35} ${b.x - 2.4},${b.y}`}
          fill="#FFFFFF"
          stroke="#B5753C"
          strokeWidth="0.34"
        />
      ))}
      <rect x="175.6" y="103.3" width="2.1" height="2.1" fill="none" stroke="#FFFFFF" strokeWidth="0.4" opacity="0.74" />
      <rect x="182.3" y="103.3" width="2.1" height="2.1" fill="none" stroke="#FFFFFF" strokeWidth="0.4" opacity="0.74" />
      <polygon
        points="178.6,103.5 181.4,103.5 181.6,104.6 180,105.7 178.4,104.6"
        fill="#FFFFFF"
        stroke="#B5753C"
        strokeWidth="0.3"
      />
      <g>
        <path
          d={wallBasePath}
          fill="none"
          stroke="#6A4926"
          strokeWidth="2.4"
          opacity="0.28"
          transform="translate(1.0, 1.0)"
        />
        <path d={wallBandPath} fill="#1F6B4E" stroke="#144A35" strokeWidth="0.65" />
        <path
          d="M 180 50.5 L 196 52.5 L 211 57.5 L 225 66 L 236 76.5 L 236 71.3 L 225 60.8 L 211 52.3 L 196 47.3 L 180 45.3 Z"
          fill="#17553E"
        />
        <path d={wallTopPath} fill="none" stroke="#E5EC8C" strokeWidth="1.0" />
        <polygon points="144,88.5 157,96 155,98.5 142,91" fill="#2D3138" stroke="#595E66" strokeWidth="0.45" />
        <polygon points="216,88.5 203,96 205,98.5 218,91" fill="#2D3138" stroke="#595E66" strokeWidth="0.45" />
        {[
          {x: 124, y: 76.5, side: 1},
          {x: 236, y: 76.5, side: -1},
        ].map((fp, i) => (
          <g key={`fp6-${i}`}>
            <line x1={fp.x} y1={fp.y - 3.8} x2={fp.x} y2={fp.y - 19} stroke="#CA8A04" strokeWidth="1.8" strokeLinecap="round" />
            <line x1={fp.x - 0.25} y1={fp.y - 3.8} x2={fp.x - 0.25} y2={fp.y - 19} stroke="#FDE047" strokeWidth="1.05" strokeLinecap="round" />
            <rect x={fp.side > 0 ? fp.x : fp.x - 1.7} y={fp.y - 17.5} width="1.7" height="8.0" fill="#FACC15" opacity="0.82" />
          </g>
        ))}
      </g>
      <g>
        {renderFieldPlayerL5L6(147, 70.5, '#FFFFFF', '#C8232C', 'pl6-lf')}
        {renderFieldPlayerL5L6(180, 61.5, '#FFFFFF', '#C8232C', 'pl6-cf')}
        {renderFieldPlayerL5L6(213, 70.5, '#FFFFFF', '#C8232C', 'pl6-rf')}
        {renderFieldPlayerL5L6(158, 90.5, '#FFFFFF', '#C8232C', 'pl6-3b')}
        {renderFieldPlayerL5L6(168, 84.0, '#FFFFFF', '#C8232C', 'pl6-ss')}
        {renderFieldPlayerL5L6(192, 84.0, '#FFFFFF', '#C8232C', 'pl6-2b')}
        {renderFieldPlayerL5L6(202, 90.5, '#FFFFFF', '#C8232C', 'pl6-1b')}
        {renderFieldPlayerL5L6(180, 93.3, '#FFFFFF', '#C8232C', 'pl6-p')}
        {renderFieldPlayerL5L6(176.8, 104.5, '#D1D5DB', '#1E3A5F', 'pl6-bat')}
        {renderFieldPlayerL5L6(180, 106.7, '#FFFFFF', '#C8232C', 'pl6-c')}
        {renderFieldPlayerL5L6(180, 108.9, '#1F2937', '#111827', 'pl6-ump')}
      </g>

      {/* ===================================================================
          6. FOREGROUND MATTE CHARCOAL UPPER RIM + SIGNATURE SWEEPING
             SILVER-STEEL PARTIAL CANOPY ROOF OVERHANGING THE UPPER BOWL
          =================================================================== */}
      {/* 6A. Matte Dark-Charcoal Lower Foreground Rim (#36343A / #252429) */}
      <g>
        <path
          d={arcBandD(-6, 186, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry, 0, 3.6, 44)}
          fill="#252429"
          stroke="#19181D"
          strokeWidth="0.55"
        />
        <path
          d={`${closedLoopD(CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry)} ${closedLoopD(CX, R_T3_OUT.cy, R_T3_OUT.rx, R_T3_OUT.ry)}`}
          fill={`url(#${pfx}-roof-ring)`}
          fillRule="evenodd"
          stroke="#1B1A20"
          strokeWidth="0.65"
        />
        <path
          d={arcPathD(28, 152, CX, R_T3_OUT.cy, R_T3_OUT.rx, R_T3_OUT.ry, 0, 28)}
          fill="none"
          stroke="#595663"
          strokeWidth="0.85"
        />
        <path
          d={arcPathD(28, 152, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx - 0.6, R_ROOF_OUT.ry - 0.4, 0, 28)}
          fill="none"
          stroke="#524F5C"
          strokeWidth="0.75"
          opacity="0.85"
        />
      </g>

      {/* 6B. Sweeping Sculpted Silver-Steel Partial Canopy Roof */}
      <g>
        {/* Cast shadow dropped onto Tier 3 upper bowl beneath canopy overhang */}
        <path d={canopyShadowPath} fill="#141820" opacity="0.44" />

        {/* Shadowed inner canopy soffit / overhang thickness (#677682) */}
        <path
          d={canopySoffitPath}
          fill={`url(#${pfx}-canopy-soffit)`}
          stroke="#3E4B55"
          strokeWidth="0.55"
        />

        {/* Sculpted outer steel canopy fascia edge along visible left & right wings */}
        <path
          d={outerFasciaBand(146, 198)}
          fill="#7D8D99"
          stroke="#556470"
          strokeWidth="0.5"
        />
        <path
          d={outerFasciaBand(342, 394)}
          fill="#6F7F8C"
          stroke="#4C5A66"
          strokeWidth="0.5"
        />

        {/* Broad Curved Brushed-Steel Silver-Blue Partial Canopy Deck */}
        <path
          d={canopySurfacePath}
          fill={`url(#${pfx}-canopy-steel)`}
          stroke="#6A7A86"
          strokeWidth="0.8"
        />

        {/* Subtle mid-canopy metallic purlin seam curve */}
        <path
          d={canopyMidSeamD}
          fill="none"
          stroke="#80919E"
          strokeWidth="0.55"
          opacity="0.62"
        />

        {/* Crisp subtle radial structural rib lines across the silver canopy */}
        {Array.from({length: 25}, (_, i) => CANOPY_START + 8 + ((CANOPY_END - CANOPY_START - 16) * i) / 24).map(
          (deg, ri) => {
            const pt = sampleCanopy(deg);
            return (
              <g key={`crib6-${ri}`}>
                <line
                  x1={pt.ox.toFixed(1)}
                  y1={pt.oy.toFixed(1)}
                  x2={pt.ix.toFixed(1)}
                  y2={pt.iy.toFixed(1)}
                  stroke="#728390"
                  strokeWidth="0.75"
                  opacity="0.78"
                />
                <line
                  x1={(pt.ox + 0.6).toFixed(1)}
                  y1={pt.oy.toFixed(1)}
                  x2={(pt.ix + 0.6).toFixed(1)}
                  y2={pt.iy.toFixed(1)}
                  stroke="#E4ECF2"
                  strokeWidth="0.45"
                  opacity="0.55"
                />
              </g>
            );
          },
        )}

        {/* Sunlit Top Outer Rim Highlight (#DCE5EC / #C8D3DC) & Crisp Inner Coping Trim */}
        <path
          d={canopyOuterHighlightD}
          fill="none"
          stroke="#E4ECF2"
          strokeWidth="1.2"
          opacity="0.9"
        />
        <path
          d={canopyInnerEdgeD}
          fill="none"
          stroke="#D6E0E8"
          strokeWidth="0.95"
          opacity="0.88"
        />
      </g>

      {/* ===================================================================
          7. CLASSIC DARK-GREEN UPPER-RIGHT SCOREBOARD (BEHIND RIGHT-CENTER CANOPY RIM)
          =================================================================== */}
      <g>
        {/* Twin steel stanchions tucked behind the right-center canopy rim */}
        <rect
          x="227"
          y="18"
          width="3.2"
          height="9"
          fill="#202F29"
          stroke="#121C18"
          strokeWidth="0.45"
        />
        <rect
          x="251"
          y="25.5"
          width="3.2"
          height="9"
          fill="#202F29"
          stroke="#121C18"
          strokeWidth="0.45"
        />
        <line
          x1="230"
          y1="22.5"
          x2="251"
          y2="29.2"
          stroke="#31443C"
          strokeWidth="0.8"
        />
        {/* 3D top & side cabinet thickness */}
        <polygon points="219,5 263,18.8 265.2,17.8 221.2,4" fill="#354A41" />
        <polygon points="263,18.8 265.2,17.8 265.2,33.2 263,34.2" fill="#15231D" />
        {/* Main dark-green classic scoreboard cabinet */}
        <polygon
          points="219,5 263,18.8 263,34.2 219,20.4"
          fill="#1F3029"
          stroke="#465D53"
          strokeWidth="0.7"
        />
        {/* Central black screen */}
        <polygon
          points="229.2,9.8 252.8,17.2 252.8,29.1 229.2,21.7"
          fill="#0B1310"
          stroke="#3B5349"
          strokeWidth="0.55"
        />
        {/* Left & right side stat columns */}
        <polygon
          points="221.0,7.3 227.8,9.4 227.8,21.2 221.0,19.1"
          fill="#14221C"
          stroke="#31443C"
          strokeWidth="0.42"
        />
        <polygon
          points="254.2,17.7 261.0,19.8 261.0,31.6 254.2,29.5"
          fill="#14221C"
          stroke="#31443C"
          strokeWidth="0.42"
        />
        {[0, 1, 2].map((ri) => {
          const dy = ri * 2.9;
          return (
            <g key={`sb6-row-${ri}`}>
              <line
                x1="231.2"
                y1={13.0 + dy}
                x2="250.8"
                y2={19.2 + dy}
                stroke={ri === 0 ? '#FDE68A' : ri === 1 ? '#FFFFFF' : '#67E8F9'}
                strokeWidth="0.88"
                strokeDasharray="2.3 1.3"
                opacity="0.92"
              />
              <line
                x1="222.2"
                y1={10.2 + dy}
                x2="226.5"
                y2={11.6 + dy}
                stroke="#94A3B8"
                strokeWidth="0.7"
                opacity="0.8"
              />
              <line
                x1="255.5"
                y1={20.6 + dy}
                x2="259.8"
                y2={22.0 + dy}
                stroke="#94A3B8"
                strokeWidth="0.7"
                opacity="0.8"
              />
            </g>
          );
        })}
        {/* White arched header crest perched cleanly on top center */}
        <path
          d="M 230.2 8.2 Q 241.2 2.2, 252.2 15.2 L 252.2 15.8 L 230.2 8.9 Z"
          fill="#F4F2EC"
          stroke="#B5B1A8"
          strokeWidth="0.6"
        />
        <line
          x1="234.4"
          y1="8.0"
          x2="248.0"
          y2="12.3"
          stroke="#25372F"
          strokeWidth="0.82"
          opacity="0.78"
        />
      </g>

      {/* ===================================================================
          8. LOWER LOTS, STREET TREES, DENSE PLAZA CROWDS & SHUTTLE BUSES
          =================================================================== */}
      {SURFACE_LOT_CARS_L5_L6.slice(9).map((car, i) =>
        renderIsoCarL5L6(car, `brc6-${i}`),
      )}

      {renderRoundTreeL5L6(24, 114, 0.9, 'tr6-l1')}
      {renderRoundTreeL5L6(44, 126, 0.95, 'tr6-l2')}
      {renderRoundTreeL5L6(68, 139, 0.92, 'tr6-l3')}
      {renderRoundTreeL5L6(96, 155, 0.9, 'tr6-l4')}
      {renderRoundTreeL5L6(126, 171, 0.88, 'tr6-l5')}
      {renderRoundTreeL5L6(336, 114, 0.9, 'tr6-r1')}
      {renderRoundTreeL5L6(316, 126, 0.95, 'tr6-r2')}
      {renderRoundTreeL5L6(292, 139, 0.92, 'tr6-r3')}
      {renderRoundTreeL5L6(264, 155, 0.9, 'tr6-r4')}
      {renderRoundTreeL5L6(234, 171, 0.88, 'tr6-r5')}
      {renderRoundTreeL5L6(180, 196, 0.84, 'tr6-mid')}

      {/* Densely packed, lively swarm of tiny fans streaming across lower-left & bottom-center plaza */}
      {plazaFans.map((fan, fi) =>
        renderPedestrian(fan.x, fan.y, fan.shirt, `fan6-${fi}`),
      )}

      {/* Avenue taxis, sedans, vans & two crisp white isometric shuttle buses */}
      {avenueVehicles.map((car, ci) => renderIsoCarL5L6(car, `avc6-${ci}`))}
      {renderTransitBusL5L6(72, 160, 'se', 'bus6-left')}
      {renderTransitBusL5L6(288, 160, 'ne', 'bus6-right')}

      {/* ===================================================================
          9. 8 TALL LATTICE-STEEL MULTI-BULB FLOODLIGHT TOWERS
          =================================================================== */}
      <g>
        {lightTowers.map((lt, idx) =>
          renderLatticeLightTowerL5L6(lt, pfx, `lt6-${idx}`),
        )}
      </g>
    </svg>
  );
}
