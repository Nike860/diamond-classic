import React from 'react';
import {MAX_FACILITY_LEVEL} from '../../constants';
import {
  buildWallPaths,
  CROWD_PALETTE_L3_L4,
  generateDeckCrowdDots,
  Point2D,
  quadBezierPoint,
  renderFieldPlayerL3L4,
  renderPedestrianL3L4,
  renderStreetVehicleL3L4,
  StadiumSeatingLevelProps,
  StreetVehicleSpec,
  WALL_NODES_L3_L4,
} from './shared';

// Level 4/6 (55,000 SEATS — Club & Suite Pavilion)
// Crisp sunlit isometric 3/4 overhead 2D vector illustration
export function StadiumSeatingLevel4Illustration({
  uid,
}: StadiumSeatingLevelProps) {
  const pfx = `cap-l4-${uid}`;

  // Helper: Sample exact point along the expanded smooth rounded-diamond outer rim
  // Extended higher & wider down both foul lines than Level 3 for 55,000-seat stature
  const sampleBowlOuterRim = (t: number): Point2D => {
    if (t <= 0.32) {
      return quadBezierPoint(
        {x: 54, y: 76},
        {x: 78, y: 116},
        {x: 135, y: 143.5},
        t / 0.32,
      );
    }
    if (t <= 0.68) {
      return quadBezierPoint(
        {x: 135, y: 143.5},
        {x: 180, y: 163},
        {x: 225, y: 143.5},
        (t - 0.32) / 0.36,
      );
    }
    return quadBezierPoint(
      {x: 225, y: 143.5},
      {x: 282, y: 116},
      {x: 306, y: 76},
      (t - 0.68) / 0.32,
    );
  };

  // Sample interior Luxury Suite ribbon curve cleanly between Lower Deck & Upper Deck
  const sampleInteriorSuiteCurve = (t: number): Point2D => {
    if (t <= 0.34) {
      return quadBezierPoint(
        {x: 78, y: 58},
        {x: 92, y: 92},
        {x: 136, y: 120},
        t / 0.34,
      );
    }
    if (t <= 0.66) {
      return quadBezierPoint(
        {x: 136, y: 120},
        {x: 180, y: 137},
        {x: 224, y: 120},
        (t - 0.34) / 0.32,
      );
    }
    return quadBezierPoint(
      {x: 224, y: 120},
      {x: 268, y: 92},
      {x: 282, y: 58},
      (t - 0.66) / 0.34,
    );
  };

  const rimSamples = Array.from({length: 37}, (_, i) =>
    sampleBowlOuterRim(i / 36),
  );
  const rimPathAtOffset = (dy: number) =>
    rimSamples
      .map(
        (pt, i) =>
          `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${(pt.y + dy).toFixed(1)}`,
      )
      .join(' ');
  const rimBandPath = (dyTop: number, dyBot: number) =>
    `${rimPathAtOffset(dyTop)} ${[...rimSamples]
      .reverse()
      .map((pt) => `L ${pt.x.toFixed(1)} ${(pt.y + dyBot).toFixed(1)}`)
      .join(' ')} Z`;

  const suiteSamples = Array.from({length: 33}, (_, i) =>
    sampleInteriorSuiteCurve(i / 32),
  );
  const suitePathAtOffset = (dy: number) =>
    suiteSamples
      .map(
        (pt, i) =>
          `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${(pt.y + dy).toFixed(1)}`,
      )
      .join(' ');
  const suiteBandPath = (dyTop: number, dyBot: number) =>
    `${suitePathAtOffset(dyTop)} ${[...suiteSamples]
      .reverse()
      .map((pt) => `L ${pt.x.toFixed(1)} ${(pt.y + dyBot).toFixed(1)}`)
      .join(' ')} Z`;

  // Busy game-day isometric vehicles across all 4 city streets
  const streetVehicles: StreetVehicleSpec[] = [
    // Upper-left street (y = -0.5x + 84)
    {x: 18, y: 72, axis: 'ne', body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
    {x: 45, y: 65, axis: 'ne', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A'},
    {x: 74, y: 44, axis: 'ne', body: '#2BA8B5', roof: '#5BCBD6', shade: '#1E7A85'},
    {x: 105, y: 35, axis: 'ne', body: '#8D969E', roof: '#B5BEC6', shade: '#606970'},
    {x: 136, y: 13, axis: 'ne', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', isVan: true},
    // Upper-right street (y = 0.5x - 96)
    {x: 248, y: 24, axis: 'se', body: '#3B82C4', roof: '#69A8E2', shade: '#285D90'},
    {x: 294, y: 50, axis: 'se', body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
    {x: 332, y: 74, axis: 'se', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A'},
    // Lower-left street (y = 0.5x + 114)
    {x: 24, y: 128, axis: 'se', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0'},
    {x: 66, y: 150, axis: 'se', body: '#8FB2CE', roof: '#B9D4EA', shade: '#5F809B'},
    {x: 112, y: 172, axis: 'se', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A'},
    // Lower-right street (y = -0.5x + 294)
    {x: 232, y: 180, axis: 'ne', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', isVan: true},
    {x: 268, y: 156, axis: 'ne', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A'},
    {x: 300, y: 147, axis: 'ne', body: '#3B82C4', roof: '#69A8E2', shade: '#285D90'},
    {x: 332, y: 124, axis: 'ne', body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
  ];

  // Helper: Sunlit isometric palm tree
  const renderPalmTree = (
    x: number,
    y: number,
    scale = 1,
    leanDir: -1 | 1 = 1,
    key: string,
  ) => {
    const h = 14.2 * scale;
    const tx = x + leanDir * 2.0 * scale;
    const ty = y - h;
    const cx = x + leanDir * 1.25 * scale;
    const cy = y - h * 0.52;
    const fronds = [
      {dx: -7.6, dy: -2.2, cpx: -3.9, cpy: -4.5, shade: '#4D911B'},
      {dx: 7.8, dy: -1.9, cpx: 4.2, cpy: -4.3, shade: '#4D911B'},
      {dx: -6.3, dy: 3.1, cpx: -4.3, cpy: -0.5, shade: '#5EA421'},
      {dx: 6.5, dy: 3.2, cpx: 4.5, cpy: -0.4, shade: '#5EA421'},
      {dx: -3.9, dy: -5.9, cpx: -2.9, cpy: -4.1, shade: '#74BC28'},
      {dx: 4.2, dy: -5.7, cpx: 2.9, cpy: -3.9, shade: '#74BC28'},
      {dx: 0.3, dy: 4.8, cpx: 0.2, cpy: 1.7, shade: '#82C830'},
    ];
    return (
      <g key={key}>
        <ellipse
          cx={x + 4.3 * scale}
          cy={y + 1.0 * scale}
          rx={5.2 * scale}
          ry={1.9 * scale}
          fill="#4A553E"
          opacity="0.24"
        />
        <path
          d={`M ${x} ${y} Q ${cx} ${cy}, ${tx} ${ty}`}
          fill="none"
          stroke="#7A4F2F"
          strokeWidth={1.9 * scale}
          strokeLinecap="round"
        />
        <path
          d={`M ${x - 0.3 * scale} ${y - 0.5 * scale} Q ${cx - 0.3 * scale} ${cy}, ${tx - 0.25 * scale} ${ty}`}
          fill="none"
          stroke="#A6744C"
          strokeWidth={0.68 * scale}
          strokeLinecap="round"
        />
        {fronds.map((f, fi) => (
          <path
            key={fi}
            d={`M ${tx} ${ty} Q ${tx + f.cpx * scale} ${ty + f.cpy * scale}, ${tx + f.dx * scale} ${ty + f.dy * scale}`}
            fill="none"
            stroke={f.shade}
            strokeWidth={1.9 * scale}
            strokeLinecap="round"
          />
        ))}
        <circle cx={tx} cy={ty - 0.35 * scale} r={1.65 * scale} fill="#8FD638" />
      </g>
    );
  };

  // Helper: Rounded green bush cluster
  const renderBushCluster = (
    x: number,
    y: number,
    scale = 1,
    key: string,
  ) => (
    <g key={key}>
      <ellipse
        cx={x + 1.6 * scale}
        cy={y + 1.25 * scale}
        rx={5.6 * scale}
        ry={2.3 * scale}
        fill="#445633"
        opacity="0.24"
      />
      <circle cx={x - 2.9 * scale} cy={y} r={3.1 * scale} fill="#5C9C1B" />
      <circle cx={x + 2.7 * scale} cy={y + 0.3 * scale} r={2.9 * scale} fill="#5C9C1B" />
      <circle cx={x} cy={y - 1.35 * scale} r={3.7 * scale} fill="#78BC26" />
      <circle cx={x - 1.2 * scale} cy={y - 2.0 * scale} r={1.95 * scale} fill="#8FD638" />
    </g>
  );

  // Outfield solid dark-green wall polygon nodes (LF -> LCF -> CF -> RCF -> RF)
  const wallH = 6.2;
  const {wallBasePath, wallTopPath, wallBandPath} = buildWallPaths(
    WALL_NODES_L3_L4,
    wallH,
  );

  // Dense packed crowd micro-dots across expanded double-deck wings + all 3 outfield pavilions
  const l4CrowdDots = generateDeckCrowdDots([
    // Expanded Center-Field Bleacher Pavilion
    {x0: 148, y0: 36.2, cx: 180, cy: 33.6, x1: 212, y1: 36.2, count: 18},
    {x0: 147, y0: 32.0, cx: 180, cy: 29.6, x1: 213, y1: 32.0, count: 18},
    {x0: 146, y0: 27.8, cx: 180, cy: 25.6, x1: 214, y1: 27.8, count: 18},
    // Expanded Left-Center / Left-Field Outfield Pavilion
    {x0: 84, y0: 66, cx: 104, cy: 52, x1: 136, y1: 42, count: 14},
    {x0: 76, y0: 63, cx: 98, cy: 47, x1: 135, y1: 37, count: 14},
    {x0: 91, y0: 71, cx: 110, cy: 57, x1: 139, y1: 46, count: 13},
    // Expanded Right-Center / Right-Field Terraced Pavilion
    {x0: 242, y0: 55, cx: 266, cy: 65, x1: 282, y1: 77, count: 15},
    {x0: 247, y0: 49, cx: 273, cy: 60, x1: 291, y1: 73, count: 15},
    {x0: 252, y0: 44, cx: 279, cy: 55, x1: 298, y1: 69, count: 14},
    // Lower Deck (3B -> Home -> 1B)
    {x0: 90, y0: 76, cx: 112, cy: 96, x1: 148, y1: 118, count: 19},
    {x0: 84, y0: 79, cx: 106, cy: 101, x1: 144, y1: 123, count: 19},
    {x0: 150, y0: 123, cx: 180, cy: 134, x1: 210, y1: 123, count: 19},
    {x0: 212, y0: 118, cx: 248, cy: 96, x1: 270, y1: 76, count: 19},
    {x0: 216, y0: 123, cx: 254, cy: 101, x1: 276, y1: 79, count: 19},
    // Full Double-Deck Left-Field / 3B Upper Wing (extended all the way down foul line)
    {x0: 75, y0: 61, cx: 88, cy: 92, x1: 134, y1: 123, count: 25},
    {x0: 68, y0: 65, cx: 82, cy: 98, x1: 131, y1: 130, count: 25},
    {x0: 62, y0: 69, cx: 77, cy: 104, x1: 129, y1: 136, count: 25},
    {x0: 57, y0: 73, cx: 73, cy: 109, x1: 128, y1: 141, count: 24},
    // Home-Plate Upper Deck
    {x0: 134, y0: 130, cx: 180, cy: 146, x1: 226, y1: 130, count: 24},
    {x0: 132, y0: 136, cx: 180, cy: 153, x1: 228, y1: 136, count: 24},
    {x0: 131, y0: 141, cx: 180, cy: 159, x1: 229, y1: 141, count: 24},
    // Full Double-Deck 1st-Base / RF Upper Wing (extended all the way down foul line)
    {x0: 226, y0: 123, cx: 272, cy: 92, x1: 285, y1: 61, count: 25},
    {x0: 229, y0: 130, cx: 278, cy: 98, x1: 292, y1: 65, count: 25},
    {x0: 231, y0: 136, cx: 283, cy: 104, x1: 298, y1: 69, count: 25},
    {x0: 232, y0: 141, cx: 287, cy: 109, x1: 303, y1: 73, count: 24},
  ]);

  // Evenly spaced light-gray vertical exterior colonnade columns around the charcoal shell
  const colonnadeStops = Array.from(
    {length: 21},
    (_, i) => 0.02 + (i / 20) * 0.96,
  );

  // Exterior & interior luxury suite mullion stops
  const extSuiteMullionStops = Array.from(
    {length: 28},
    (_, i) => 0.03 + (i / 27) * 0.94,
  );
  const intSuiteMullionStops = Array.from(
    {length: 23},
    (_, i) => 0.04 + (i / 22) * 0.92,
  );

  // 8 Tall Lattice-Steel Multi-Bulb Floodlight Towers around the expanded stadium rim
  const lightTowers: Array<{
    x: number;
    y: number;
    h: number;
    angle: number;
    shadowDx: number;
    shadowDy: number;
    scale?: number;
  }> = [
    // Back 4 towers (LF wing, LCF outfield, RCF/CF behind scoreboard, RF wing)
    {x: 61, y: 67, h: 37, angle: 22, shadowDx: 15, shadowDy: 5.5, scale: 0.95},
    {x: 107, y: 44, h: 33, angle: 14, shadowDx: 13, shadowDy: 5, scale: 0.9},
    {x: 204, y: 28, h: 27, angle: -12, shadowDx: 11, shadowDy: 4.2, scale: 0.85},
    {x: 299, y: 67, h: 37, angle: -22, shadowDx: 15, shadowDy: 5.5, scale: 0.95},
    // Front 4 towers rising cleanly from the front left / home / right expanded rim
    {x: 74, y: 110, h: 38, angle: 24, shadowDx: 14, shadowDy: 5.2, scale: 0.98},
    {x: 136, y: 144, h: 40, angle: 14, shadowDx: 15, shadowDy: 5.6, scale: 1.02},
    {x: 224, y: 144, h: 40, angle: -14, shadowDx: 15, shadowDy: 5.6, scale: 1.02},
    {x: 286, y: 110, h: 38, angle: -24, shadowDx: 14, shadowDy: 5.2, scale: 0.98},
  ];

  // Helper: Render a single lattice-steel cross-truss floodlight tower with multi-bulb white-grid bank
  const renderLatticeLightTower = (
    lt: {
      x: number;
      y: number;
      h: number;
      angle: number;
      shadowDx: number;
      shadowDy: number;
      scale?: number;
    },
    idx: number,
  ) => {
    const sc = lt.scale ?? 1;
    const topY = lt.y - lt.h;
    const botHalfW = 2.65 * sc;
    const topHalfW = 1.15 * sc;
    const bays = 5;

    return (
      <g key={`lt4-${idx}`}>
        <line
          x1={lt.x}
          y1={lt.y}
          x2={lt.x + lt.shadowDx}
          y2={lt.y + lt.shadowDy}
          stroke="#1E2025"
          strokeWidth="1.35"
          opacity="0.22"
          strokeLinecap="round"
        />
        <ellipse
          cx={lt.x}
          cy={lt.y}
          rx={2.8 * sc}
          ry={1.25 * sc}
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
          strokeWidth={1.15 * sc}
        />
        <line
          x1={lt.x + botHalfW}
          y1={lt.y}
          x2={lt.x + topHalfW}
          y2={topY + 2}
          stroke="#48525C"
          strokeWidth={1.15 * sc}
        />
        {Array.from({length: bays}).map((_, bi) => {
          const t0 = bi / bays;
          const t1 = (bi + 1) / bays;
          const y0 = lt.y - t0 * (lt.h - 2);
          const y1 = lt.y - t1 * (lt.h - 2);
          const w0 = botHalfW + (topHalfW - botHalfW) * t0;
          const w1 = botHalfW + (topHalfW - botHalfW) * t1;
          return (
            <g key={`truss4-${bi}`} stroke="#8E9AA6" strokeWidth={0.55 * sc}>
              <line x1={lt.x - w0} y1={y0} x2={lt.x + w1} y2={y1} />
              <line x1={lt.x + w0} y1={y0} x2={lt.x - w1} y2={y1} />
              <line x1={lt.x - w1} y1={y1} x2={lt.x + w1} y2={y1} opacity="0.7" />
            </g>
          );
        })}
        <circle
          cx={lt.x}
          cy={topY}
          r={9.8 * sc}
          fill={`url(#${pfx}-bulb-glow)`}
        />
        <g
          transform={`translate(${lt.x}, ${topY}) rotate(${lt.angle}) scale(${sc})`}>
          <rect
            x="-7.4"
            y="-4.1"
            width="14.8"
            height="7.4"
            rx="0.9"
            fill="#343A42"
            stroke="#9AA5B1"
            strokeWidth="0.6"
          />
          <rect
            x="-6.3"
            y="-3.1"
            width="12.6"
            height="5.4"
            rx="0.4"
            fill="#FFFFFF"
          />
          {[-3.15, 0, 3.15].map((gx, gi) => (
            <line
              key={`gx4-${gi}`}
              x1={gx}
              y1="-3.1"
              x2={gx}
              y2="2.3"
              stroke="#94A3B8"
              strokeWidth="0.45"
            />
          ))}
          <line
            x1="-6.3"
            y1="-0.4"
            x2="6.3"
            y2="-0.4"
            stroke="#94A3B8"
            strokeWidth="0.45"
          />
          {[-4.7, -1.56, 1.56, 4.7].map((bx, bi) => (
            <g key={`b4-${bi}`}>
              <circle cx={bx} cy="-1.75" r="0.8" fill="#FFFFFF" />
              <circle cx={bx} cy="0.95" r="0.8" fill="#FEF9C3" />
            </g>
          ))}
        </g>
      </g>
    );
  };

  return (
    <svg
      viewBox="0 0 360 202"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full block"
      role="img"
      aria-label={`Stadium Seating capacity illustration level 4 of ${MAX_FACILITY_LEVEL}`}>
      <defs>
        {/* Sunlit daylight spring-green park lawn */}
        <linearGradient id={`${pfx}-lawn`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#9CD02C" />
          <stop offset="52%" stopColor="#95C927" />
          <stop offset="100%" stopColor="#8AC022" />
        </linearGradient>

        {/* Warm taupe-gray city street asphalt */}
        <linearGradient id={`${pfx}-asphalt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6A5E58" />
          <stop offset="55%" stopColor="#645852" />
          <stop offset="100%" stopColor="#5F5550" />
        </linearGradient>

        {/* Pale ivory/concrete entrance plaza */}
        <linearGradient id={`${pfx}-plaza`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F1EDE5" />
          <stop offset="55%" stopColor="#EBE7DF" />
          <stop offset="100%" stopColor="#DFDAD0" />
        </linearGradient>

        {/* Warm tan outfield warning track & infield dirt */}
        <linearGradient id={`${pfx}-track`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#DC9956" />
          <stop offset="100%" stopColor="#CE8948" />
        </linearGradient>
        <linearGradient id={`${pfx}-infield-dirt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E5A25E" />
          <stop offset="60%" stopColor="#DF9855" />
          <stop offset="100%" stopColor="#CE8747" />
        </linearGradient>

        {/* Packed crimson-red seating tiers */}
        <linearGradient id={`${pfx}-seats-lower`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#D6323B" />
          <stop offset="55%" stopColor="#C42830" />
          <stop offset="100%" stopColor="#A61D24" />
        </linearGradient>
        <linearGradient id={`${pfx}-seats-upper`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#DC3840" />
          <stop offset="52%" stopColor="#C82831" />
          <stop offset="100%" stopColor="#A81F26" />
        </linearGradient>

        {/* Dark charcoal exterior stadium shell */}
        <linearGradient id={`${pfx}-charcoal-rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#424048" />
          <stop offset="50%" stopColor="#343238" />
          <stop offset="100%" stopColor="#26252B" />
        </linearGradient>
        <linearGradient id={`${pfx}-charcoal-wall`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#2A292F" />
          <stop offset="48%" stopColor="#232227" />
          <stop offset="100%" stopColor="#1B1A1F" />
        </linearGradient>

        {/* Bold crimson horizontal exterior accent band */}
        <linearGradient id={`${pfx}-crimson-band`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#DC2C35" />
          <stop offset="52%" stopColor="#C8232C" />
          <stop offset="100%" stopColor="#A51A22" />
        </linearGradient>

        {/* Luminous warm-gold/amber Luxury Suite glass ribbon (interior bowl) */}
        <linearGradient id={`${pfx}-suite-int`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF7C2" />
          <stop offset="38%" stopColor="#FCD34D" />
          <stop offset="76%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>

        {/* Warm-gold/amber illuminated Luxury Suite glass ribbon (mid-exterior facade) */}
        <linearGradient id={`${pfx}-suite-ext`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="28%" stopColor="#FBBF24" />
          <stop offset="52%" stopColor="#FEF08A" />
          <stop offset="78%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>

        {/* Recessed main gate glass window reflection */}
        <linearGradient id={`${pfx}-gate-glass`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5D87A3" />
          <stop offset="45%" stopColor="#2D4A61" />
          <stop offset="100%" stopColor="#172734" />
        </linearGradient>

        {/* Multi-bulb daytime floodlight bloom */}
        <radialGradient id={`${pfx}-bulb-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="45%" stopColor="#FEF3C7" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
        </radialGradient>

        {/* Clip paths for crisp alternating vertical mowed grass stripes */}
        <clipPath id={`${pfx}-outfield-clip`}>
          <polygon points="180,114 110,79 140,56 180,47 220,56 250,79" />
        </clipPath>
        <clipPath id={`${pfx}-inner-infield-clip`}>
          <polygon points="180,112 157,102.5 180,93 203,102.5" />
        </clipPath>
      </defs>

      {/* ===================================================================
          1. SUNLIT PARK LAWN & 4 ISOMETRIC CITY STREETS WITH SIDEWALKS
          =================================================================== */}
      <rect x="0" y="0" width="360" height="202" fill={`url(#${pfx}-lawn)`} />
      <polygon
        points="0,0 185,0 65,202 0,202"
        fill="#B6E443"
        opacity="0.16"
      />

      <g>
        {/* Pale stone sidewalks (#E4E0D8) */}
        <polygon points="0,72 144,0 192,0 0,96" fill="#E4E0D8" />
        <polygon points="168,0 216,0 360,72 360,96" fill="#E4E0D8" />
        <polygon points="0,102 200,202 152,202 0,126" fill="#E4E0D8" />
        <polygon points="360,102 160,202 208,202 360,126" fill="#E4E0D8" />

        <line x1="0" y1="72" x2="144" y2="0" stroke="#B4B89B" strokeWidth="0.8" />
        <line x1="216" y1="0" x2="360" y2="72" stroke="#B4B89B" strokeWidth="0.8" />
        <line x1="0" y1="126" x2="152" y2="202" stroke="#B4B89B" strokeWidth="0.8" />
        <line x1="208" y1="202" x2="360" y2="126" stroke="#B4B89B" strokeWidth="0.8" />

        {/* 4 Diagonal asphalt city streets */}
        <polygon
          points="0,75.5 151,0 185,0 0,92.5"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4F4642"
          strokeWidth="0.65"
        />
        <polygon
          points="175,0 209,0 360,75.5 360,92.5"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4F4642"
          strokeWidth="0.65"
        />
        <polygon
          points="0,105.5 193,202 159,202 0,122.5"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4F4642"
          strokeWidth="0.65"
        />
        <polygon
          points="360,105.5 167,202 201,202 360,122.5"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4F4642"
          strokeWidth="0.65"
        />

        {/* Crisp white dashed center-lane road markings */}
        <line
          x1="0"
          y1="84"
          x2="168"
          y2="0"
          stroke="#F4F1EA"
          strokeWidth="0.85"
          strokeDasharray="6 5"
          opacity="0.86"
        />
        <line
          x1="192"
          y1="0"
          x2="360"
          y2="84"
          stroke="#F4F1EA"
          strokeWidth="0.85"
          strokeDasharray="6 5"
          opacity="0.86"
        />
        <line
          x1="0"
          y1="114"
          x2="176"
          y2="202"
          stroke="#F4F1EA"
          strokeWidth="0.85"
          strokeDasharray="6 5"
          opacity="0.86"
        />
        <line
          x1="360"
          y1="114"
          x2="184"
          y2="202"
          stroke="#F4F1EA"
          strokeWidth="0.85"
          strokeDasharray="6 5"
          opacity="0.86"
        />

        {/* Crisp pedestrian crosswalks near bottom entrance intersection */}
        {[0, 1, 2].map((ci) => (
          <g key={`cw4-${ci}`} opacity="0.65">
            <line
              x1={155 + ci * 4}
              y1={192.5 - ci * 2}
              x2={161 + ci * 4}
              y2={195.5 - ci * 2}
              stroke="#F5F3EE"
              strokeWidth="1.2"
            />
            <line
              x1={205 - ci * 4}
              y1={192.5 - ci * 2}
              x2={199 - ci * 4}
              y2={195.5 - ci * 2}
              stroke="#F5F3EE"
              strokeWidth="1.2"
            />
          </g>
        ))}
      </g>

      {/* ===================================================================
          2. WIDE PALE IVORY ENTRANCE PLAZA & TOP-APEX LANDSCAPED TRIANGLE
          =================================================================== */}
      <polygon
        points="180,6 356,94 356,104 180,192 4,104 4,94"
        fill={`url(#${pfx}-plaza)`}
        stroke="#C5C0B5"
        strokeWidth="0.9"
      />

      {/* Subtle architectural paving expansion joints */}
      <g stroke="#D1CCC2" strokeWidth="0.55" opacity="0.72">
        <line x1="180" y1="170" x2="180" y2="191" />
        <line x1="138" y1="160" x2="114" y2="170" />
        <line x1="222" y1="160" x2="246" y2="170" />
        <line x1="74" y1="126" x2="44" y2="122" />
        <line x1="286" y1="126" x2="316" y2="122" />
        <path
          d="M 48 120 Q 116 173, 180 184 Q 244 173, 312 120"
          fill="none"
          stroke="#D6D1C7"
          strokeWidth="0.75"
        />
      </g>

      {/* Landscaped green triangle behind center field (top apex) */}
      <polygon
        points="180,7 248,41 112,41"
        fill="#89BF22"
        stroke="#78AD1C"
        strokeWidth="0.75"
      />
      <polygon
        points="180,10 228,35 132,35"
        fill="#94CA29"
        opacity="0.55"
      />

      {/* Green landscaped corner beds framing outer plaza edges */}
      <polygon
        points="10,99 44,82 54,89 24,105"
        fill="#85BC24"
        stroke="#C7C2B7"
        strokeWidth="0.65"
      />
      <polygon
        points="350,99 316,82 306,89 336,105"
        fill="#85BC24"
        stroke="#C7C2B7"
        strokeWidth="0.65"
      />
      <polygon
        points="180,182 194,186 180,191 166,186"
        fill="#7CB822"
        stroke="#C5C0B5"
        strokeWidth="0.75"
      />

      {/* Palm trees & shrubs in the top-apex landscaped triangle */}
      {renderBushCluster(150, 23, 0.76, 'b4-cf1')}
      {renderBushCluster(180, 13.5, 0.84, 'b4-cf2')}
      {renderBushCluster(210, 23, 0.76, 'b4-cf3')}
      {renderPalmTree(163, 20, 0.8, -1, 'p4-cf1')}
      {renderPalmTree(196, 20, 0.8, 1, 'p4-cf2')}

      {/* ===================================================================
          3. EXPANDED CENTER-FIELD, LEFT-CENTER & RIGHT-CENTER OUTFIELD
             BLEACHER PAVILIONS (LEVEL 4/6 GRAND OUTFIELD EXPANSION)
          =================================================================== */}
      {/* 3A. Expanded Elevated Center-Field Red Seating Pavilion with Club Window Strip & 7 Pennants */}
      <g>
        {/* Cast shadow onto top-apex lawn */}
        <polygon
          points="139,30 221,30 225,39 135,39"
          fill="#4A6B18"
          opacity="0.34"
        />
        {/* Matte charcoal back wall & upper coping */}
        <polygon
          points="141,19 219,19 222,43 138,43"
          fill="#25242A"
          stroke="#18171D"
          strokeWidth="0.7"
        />
        {/* Bold crimson parapet stripe along CF pavilion crown */}
        <line
          x1="141.5"
          y1="20.4"
          x2="218.5"
          y2="20.4"
          stroke="#D62831"
          strokeWidth="1.55"
        />
        {/* Luminous warm-gold Club Terrace Glass Ribbon tucked along top of CF pavilion */}
        <rect
          x="144"
          y="22.1"
          width="72"
          height="2.6"
          rx="0.4"
          fill={`url(#${pfx}-suite-ext)`}
          stroke="#1D1C22"
          strokeWidth="0.35"
        />
        {[153, 162, 171, 180, 189, 198, 207].map((mx, mi) => (
          <line
            key={`cfm-${mi}`}
            x1={mx}
            y1="22.1"
            x2={mx}
            y2="24.7"
            stroke="#222127"
            strokeWidth="0.5"
          />
        ))}
        {/* Expanded packed crimson-red seating tiers inside CF pavilion */}
        <polygon
          points="144,25.2 216,25.2 218,40.5 142,40.5"
          fill={`url(#${pfx}-seats-lower)`}
          stroke="#8E1920"
          strokeWidth="0.55"
        />
        {[28.6, 32.3, 36.2].map((ry, ri) => (
          <line
            key={`cfr4-${ri}`}
            x1={143.5 - ri * 0.4}
            y1={ry}
            x2={216.5 + ri * 0.4}
            y2={ry}
            stroke="#85171E"
            strokeWidth="0.65"
          />
        ))}
        {/* 3 crisp pale concrete radial stair aisles in CF bleachers */}
        <line x1="160" y1="25.2" x2="158.5" y2="40.5" stroke="#F1EFEA" strokeWidth="1.35" />
        <line x1="180" y1="25.2" x2="180" y2="40.5" stroke="#F1EFEA" strokeWidth="1.35" />
        <line x1="200" y1="25.2" x2="201.5" y2="40.5" stroke="#F1EFEA" strokeWidth="1.35" />
        {/* Dark-green center-field batter's eye directly in front of CF pavilion */}
        <polygon
          points="160,38 200,38 200,44.5 160,44.5"
          fill="#144A35"
          stroke="#0D3424"
          strokeWidth="0.65"
        />
        <line x1="160" y1="38.2" x2="200" y2="38.2" stroke="#D7E69C" strokeWidth="0.85" />
        {/* 7 fluttering crimson pennant flags along the expanded CF pavilion roofline */}
        {[146, 157.3, 168.6, 180, 191.4, 202.7, 214].map((fx, fi) => (
          <g key={`cf4-flag-${fi}`}>
            <line
              x1={fx}
              y1="19.5"
              x2={fx}
              y2="10.8"
              stroke="#DCE2E8"
              strokeWidth="0.72"
            />
            <path
              d={`M ${fx} 11.0 Q ${fx + 3.4} 10.2, ${fx + 6.5} 12.4 Q ${fx + 3.3} 13.7, ${fx} 14.2 Z`}
              fill={fi % 2 === 0 ? '#DC2626' : '#C8232C'}
              stroke="#8B151B"
              strokeWidth="0.25"
            />
          </g>
        ))}
      </g>

      {/* 3B. Expanded Left-Center / Left-Field Terraced Outfield Seating Deck */}
      <g>
        {/* Outer matte charcoal retaining shell + crimson parapet stripe */}
        <path
          d="M 65 61 Q 96 41, 141 30 L 143 44 Q 108 55, 84 74 Z"
          fill="#25242A"
          stroke="#18171C"
          strokeWidth="0.7"
        />
        <path
          d="M 67 61 Q 97 42, 141 32"
          fill="none"
          stroke="#D62831"
          strokeWidth="1.5"
        />
        {/* Warm amber club terrace strip along upper LC concourse */}
        <path
          d="M 70 63 Q 99 44.5, 141 34.5"
          fill="none"
          stroke="#FBBF24"
          strokeWidth="1.25"
          opacity="0.88"
        />
        {/* Terraced packed crimson LC/LF outfield seating bowl */}
        <path
          d="M 73 64 Q 101 46, 140 37 L 141 49 Q 112 58, 95 75 Z"
          fill={`url(#${pfx}-seats-lower)`}
          stroke="#8E1920"
          strokeWidth="0.6"
        />
        <path
          d="M 80 67 Q 105 51, 140 42"
          fill="none"
          stroke="#89181F"
          strokeWidth="0.7"
        />
        <path
          d="M 86 71 Q 109 55, 140 46"
          fill="none"
          stroke="#89181F"
          strokeWidth="0.7"
        />
        {/* Crisp pale concrete radial stair aisles dividing LC pavilion sections */}
        <line x1="88" y1="57" x2="100" y2="69" stroke="#F1EFEA" strokeWidth="1.35" />
        <line x1="108" y1="47" x2="117" y2="59" stroke="#F1EFEA" strokeWidth="1.35" />
        <line x1="127" y1="40" x2="132" y2="52" stroke="#F1EFEA" strokeWidth="1.35" />
      </g>

      {/* 3C. Expanded Right-Center & Right-Field Multi-Section Terraced Seating Pavilion */}
      <g>
        {/* Outer matte charcoal shell + crimson parapet stripe */}
        <path
          d="M 244 40 Q 282 53, 306 75 L 303 88 Q 277 67, 239 53 Z"
          fill="#25242A"
          stroke="#18171C"
          strokeWidth="0.7"
        />
        <path
          d="M 244 42 Q 281 55, 304 76"
          fill="none"
          stroke="#D62831"
          strokeWidth="1.5"
        />
        {/* Warm amber club terrace strip along upper RC/RF concourse */}
        <path
          d="M 243 44.5 Q 279 57.5, 301 77.5"
          fill="none"
          stroke="#FBBF24"
          strokeWidth="1.25"
          opacity="0.88"
        />
        {/* Terraced crimson-red RF seating sections */}
        <path
          d="M 238 48 Q 272 59, 297 79 L 266 85 Q 249 69, 228 57 Z"
          fill={`url(#${pfx}-seats-lower)`}
          stroke="#8E1920"
          strokeWidth="0.6"
        />
        <path
          d="M 235 52 Q 266 63, 290 80"
          fill="none"
          stroke="#89181F"
          strokeWidth="0.7"
        />
        <path
          d="M 232 56 Q 260 66, 281 82"
          fill="none"
          stroke="#89181F"
          strokeWidth="0.7"
        />
        <path
          d="M 229 59 Q 254 69, 272 83.5"
          fill="none"
          stroke="#89181F"
          strokeWidth="0.65"
        />
        {/* Crisp pale concrete radial stair aisles dividing RF pavilion sections */}
        <line x1="251" y1="53" x2="240" y2="63" stroke="#F1EFEA" strokeWidth="1.35" />
        <line x1="268" y1="61" x2="255" y2="73" stroke="#F1EFEA" strokeWidth="1.35" />
        <line x1="284" y1="70" x2="270" y2="81" stroke="#F1EFEA" strokeWidth="1.35" />
      </g>

      {/* ===================================================================
          4. ISOMETRIC STRIPED BASEBALL FIELD WITH ON-FIELD PLAYERS
          =================================================================== */}
      {/* Warm tan outfield warning track */}
      <polygon
        points="180,119 104,79 136,53 180,43 224,53 256,79"
        fill={`url(#${pfx}-track)`}
      />

      {/* Outfield grass with sharp alternating vertical mowed stripes */}
      <g clipPath={`url(#${pfx}-outfield-clip)`}>
        <rect x="104" y="44" width="152" height="75" fill="#59A626" />
        {Array.from({length: 13}).map((_, idx) => (
          <rect
            key={`of4-stripe-${idx}`}
            x={105 + idx * 12}
            y="44"
            width="6"
            height="75"
            fill="#4B931E"
          />
        ))}
      </g>

      {/* Smooth warm tan dirt infield arc + circular home-plate cutout */}
      <path
        d="M 180 119 L 138 97 Q 155 79, 180 76.5 Q 205 79, 222 97 Z"
        fill={`url(#${pfx}-infield-dirt)`}
      />
      <ellipse
        cx="180"
        cy="117.2"
        rx="11.2"
        ry="6.0"
        fill={`url(#${pfx}-infield-dirt)`}
      />

      {/* Inner infield green diamond with matching vertical mowed stripes */}
      <g clipPath={`url(#${pfx}-inner-infield-clip)`}>
        <rect x="152" y="90" width="56" height="26" fill="#59A626" />
        {Array.from({length: 6}).map((_, idx) => (
          <rect
            key={`if4-stripe-${idx}`}
            x={149 + idx * 12}
            y="90"
            width="6"
            height="26"
            fill="#4B931E"
          />
        ))}
      </g>

      {/* Pitcher's mound & white rubber */}
      <ellipse cx="180" cy="102.5" rx="5.8" ry="3.3" fill="#DF9855" />
      <ellipse
        cx="179.4"
        cy="102"
        rx="4.0"
        ry="2.1"
        fill="#E9AC6E"
        opacity="0.72"
      />
      <rect x="178.1" y="101.9" width="3.8" height="1.15" rx="0.2" fill="#FFFFFF" />

      {/* Crisp white foul lines down 3B & 1B sides */}
      <line
        x1="180"
        y1="117"
        x2="104"
        y2="79"
        stroke="#FFFFFF"
        strokeWidth="1.1"
        opacity="0.96"
      />
      <line
        x1="180"
        y1="117"
        x2="256"
        y2="79"
        stroke="#FFFFFF"
        strokeWidth="1.1"
        opacity="0.96"
      />

      {/* Crisp white 1st, 2nd & 3rd base bags */}
      {[
        {x: 151, y: 102.5},
        {x: 180, y: 88},
        {x: 209, y: 102.5},
      ].map((b, i) => (
        <polygon
          key={`b4-${i}`}
          points={`${b.x},${b.y - 1.55} ${b.x + 2.8},${b.y} ${b.x},${b.y + 1.55} ${b.x - 2.8},${b.y}`}
          fill="#FFFFFF"
          stroke="#B5753C"
          strokeWidth="0.38"
        />
      ))}

      {/* Crisp white home plate & batter's boxes */}
      <rect
        x="174.8"
        y="115.6"
        width="2.5"
        height="2.5"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.45"
        opacity="0.74"
      />
      <rect
        x="182.7"
        y="115.6"
        width="2.5"
        height="2.5"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.45"
        opacity="0.74"
      />
      <polygon
        points="178.4,115.8 181.6,115.8 181.8,117.1 180,118.4 178.2,117.1"
        fill="#FFFFFF"
        stroke="#B5753C"
        strokeWidth="0.35"
      />

      {/* Solid Dark-Green Outfield Wall with Right-Center Bullpen Cutout & Yellow Foul Poles */}
      <g>
        <path
          d={wallBasePath}
          fill="none"
          stroke="#6A4926"
          strokeWidth="2.8"
          opacity="0.28"
          transform="translate(1.2, 1.2)"
        />
        <path
          d={wallBandPath}
          fill="#1F6B4E"
          stroke="#144A35"
          strokeWidth="0.7"
        />
        <path
          d="M 180 43 L 202 46 L 224 53 L 242 65 L 256 79 L 256 72.8 L 242 58.8 L 224 46.8 L 202 39.8 L 180 36.8 Z"
          fill="#17553E"
        />
        {/* Bullpen / dugout cutout pocket behind right-center wall */}
        <polygon
          points="214,47.5 235,56.5 231,60.5 210,51.5"
          fill="#559B23"
          stroke="#134532"
          strokeWidth="0.6"
        />
        <ellipse cx="222.5" cy="54.2" rx="3.2" ry="1.3" fill="#DF9855" />
        <line
          x1="214"
          y1="47.5"
          x2="235"
          y2="56.5"
          stroke="#D7E69C"
          strokeWidth="0.95"
        />
        {WALL_NODES_L3_L4.slice(1, -1).map((pt, i) => (
          <line
            key={`ws4-${i}`}
            x1={pt.x}
            y1={pt.y}
            x2={pt.x}
            y2={pt.y - wallH}
            stroke="#124230"
            strokeWidth="0.6"
            opacity="0.72"
          />
        ))}
        <path
          d={wallTopPath}
          fill="none"
          stroke="#E5EC8C"
          strokeWidth="1.15"
        />
        {[
          {x: 104, y: 79, side: 1},
          {x: 256, y: 79, side: -1},
        ].map((fp, i) => (
          <g key={`fp4-${i}`}>
            <line
              x1={fp.x}
              y1={fp.y - 4.5}
              x2={fp.x}
              y2={fp.y - 23}
              stroke="#CA8A04"
              strokeWidth="2.0"
              strokeLinecap="round"
            />
            <line
              x1={fp.x - 0.3}
              y1={fp.y - 4.5}
              x2={fp.x - 0.3}
              y2={fp.y - 23}
              stroke="#FDE047"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <rect
              x={fp.side > 0 ? fp.x : fp.x - 2.0}
              y={fp.y - 21}
              width="2.0"
              height="9.5"
              fill="#FACC15"
              opacity="0.82"
            />
          </g>
        ))}
      </g>

      {/* Tiny Stylized On-Field Baseball Players (Pitcher, Catcher, Batter, Umpire, 4 Infielders, 3 Outfielders) */}
      <g>
        {renderFieldPlayerL3L4(135, 70, '#FFFFFF', '#C8232C', 'pl4-lf')}
        {renderFieldPlayerL3L4(180, 58, '#FFFFFF', '#C8232C', 'pl4-cf')}
        {renderFieldPlayerL3L4(225, 70, '#FFFFFF', '#C8232C', 'pl4-rf')}
        {renderFieldPlayerL3L4(151, 97.5, '#FFFFFF', '#C8232C', 'pl4-3b')}
        {renderFieldPlayerL3L4(165, 88.5, '#FFFFFF', '#C8232C', 'pl4-ss')}
        {renderFieldPlayerL3L4(195, 88.5, '#FFFFFF', '#C8232C', 'pl4-2b')}
        {renderFieldPlayerL3L4(209, 97.5, '#FFFFFF', '#C8232C', 'pl4-1b')}
        {renderFieldPlayerL3L4(180, 102.2, '#FFFFFF', '#C8232C', 'pl4-p')}
        {renderFieldPlayerL3L4(176.2, 117.0, '#D1D5DB', '#1E3A5F', 'pl4-bat')}
        {renderFieldPlayerL3L4(180, 119.8, '#FFFFFF', '#C8232C', 'pl4-c')}
        {renderFieldPlayerL3L4(180, 122.4, '#1F2937', '#111827', 'pl4-ump')}
      </g>

      {/* ===================================================================
          5. ENHANCED DARK-GREEN OUTFIELD SCOREBOARD (BEHIND RIGHT-CENTER FIELD)
          =================================================================== */}
      <g>
        {/* Ground shadow behind right-center wall */}
        <polygon
          points="212,41 255,55 263,52 220,38"
          fill="#2D4A15"
          opacity="0.32"
        />
        {/* Twin stout dark charcoal-green steel support columns */}
        <rect
          x="217"
          y="28"
          width="3.8"
          height="16"
          fill="#1F2E28"
          stroke="#111A17"
          strokeWidth="0.45"
        />
        <rect
          x="243"
          y="36.5"
          width="3.8"
          height="16"
          fill="#1F2E28"
          stroke="#111A17"
          strokeWidth="0.45"
        />
        <line
          x1="220.5"
          y1="34"
          x2="243"
          y2="42"
          stroke="#30443C"
          strokeWidth="0.9"
        />
        {/* 3D top & side housing thickness */}
        <polygon points="207,11.5 256,27.2 258.4,26.1 209.4,10.4" fill="#354A41" />
        <polygon points="256,27.2 258.4,26.1 258.4,44.6 256,45.7" fill="#15231D" />
        {/* Main expanded dark-green scoreboard cabinet */}
        <polygon
          points="207,11.5 256,27.2 256,45.7 207,30"
          fill="#1F3029"
          stroke="#465D53"
          strokeWidth="0.75"
        />
        {/* Wide central HD video display screen */}
        <polygon
          points="218.2,16.8 244.8,25.4 244.8,39.8 218.2,31.2"
          fill="#0B1310"
          stroke="#3E584D"
          strokeWidth="0.6"
        />
        {/* Subtle live HD screen accent graphic (illuminated diamond & live header) */}
        <polygon
          points="219.5,18.4 243.5,26.1 243.5,29.2 219.5,21.5"
          fill="#C8232C"
          opacity="0.72"
        />
        {/* Dual crisp side stat wings */}
        <polygon
          points="209.2,14.2 216.6,16.6 216.6,30.7 209.2,28.3"
          fill="#14221C"
          stroke="#31443C"
          strokeWidth="0.45"
        />
        <polygon
          points="246.4,26.0 253.8,28.4 253.8,42.5 246.4,40.1"
          fill="#14221C"
          stroke="#31443C"
          strokeWidth="0.45"
        />
        {/* Crisp line-score & stat wing readout bars */}
        {[0, 1, 2].map((ri) => {
          const dy = ri * 3.15;
          return (
            <g key={`sb4-row-${ri}`}>
              <line
                x1="220.4"
                y1={23.4 + dy}
                x2="242.6"
                y2={30.5 + dy}
                stroke={ri === 0 ? '#FDE68A' : ri === 1 ? '#FFFFFF' : '#7DD3FC'}
                strokeWidth="0.95"
                strokeDasharray="2.5 1.3"
                opacity="0.92"
              />
              <line
                x1="210.5"
                y1={17.5 + dy}
                x2="215.3"
                y2={19.0 + dy}
                stroke="#94A3B8"
                strokeWidth="0.75"
                opacity="0.82"
              />
              <line
                x1="247.7"
                y1={29.4 + dy}
                x2="252.5"
                y2={30.9 + dy}
                stroke="#94A3B8"
                strokeWidth="0.75"
                opacity="0.82"
              />
            </g>
          );
        })}
        {/* Warm glowing lower scoreboard ribbon bar */}
        <line
          x1="209.5"
          y1="29.4"
          x2="253.6"
          y2="43.5"
          stroke="#FBBF24"
          strokeWidth="1.15"
          opacity="0.88"
        />
        {/* Classic white arched header crest perched cleanly on top center */}
        <path
          d="M 219.5 15.2 Q 231.5 8.4, 243.5 23.0 L 243.5 23.7 L 219.5 15.9 Z"
          fill="#F4F2EC"
          stroke="#B5B1A8"
          strokeWidth="0.65"
        />
        <line
          x1="224"
          y1="14.9"
          x2="239"
          y2="19.7"
          stroke="#25372F"
          strokeWidth="0.9"
          opacity="0.78"
        />
      </g>

      {/* ===================================================================
          6. EXPANDED DOUBLE-DECK CHARCOAL & CRIMSON STADIUM BOWL +
             GLOWING GLASS-FRONTED LUXURY SUITE RIBBON (55,000 SEATS)
          =================================================================== */}
      {/* 6A. Lower Seating Deck Wrapping 3B -> Home Plate -> 1B */}
      <g>
        <path
          d="M 101 77 L 154 114 Q 180 126, 206 114 L 259 77 L 283 84 L 224 128 Q 180 144, 136 128 L 77 84 Z"
          fill={`url(#${pfx}-seats-lower)`}
          stroke="#7E161C"
          strokeWidth="0.7"
        />
        <path
          d="M 95 79.5 L 150 118 Q 180 131, 210 118 L 265 79.5"
          fill="none"
          stroke="#89181F"
          strokeWidth="0.85"
        />
        <path
          d="M 88 82.5 L 145 122 Q 180 136, 215 122 L 272 82.5"
          fill="none"
          stroke="#7A151B"
          strokeWidth="0.85"
        />
        {/* Crisp pale concrete radial stair aisles in the lower deck */}
        {[
          {x1: 109, y1: 83, x2: 94, y2: 92},
          {x1: 127, y1: 96, x2: 112, y2: 107},
          {x1: 146, y1: 109, x2: 133, y2: 122},
          {x1: 166, y1: 119, x2: 161, y2: 132},
          {x1: 194, y1: 119, x2: 199, y2: 132},
          {x1: 214, y1: 109, x2: 227, y2: 122},
          {x1: 233, y1: 96, x2: 248, y2: 107},
          {x1: 251, y1: 83, x2: 266, y2: 92},
        ].map((st, si) => (
          <line
            key={`las4-${si}`}
            x1={st.x1}
            y1={st.y1}
            x2={st.x2}
            y2={st.y2}
            stroke="#F4F2EC"
            strokeWidth="1.25"
            opacity="0.92"
          />
        ))}
        {/* Dark-green padded inner field wall & compact dugout roofs along 3B/1B */}
        <path
          d="M 101 77 L 154 114 Q 180 126, 206 114 L 259 77"
          fill="none"
          stroke="#1A5C43"
          strokeWidth="2.0"
        />
        <polygon
          points="133,96 150,106.5 147.5,109.5 130.5,99"
          fill="#2F3238"
          stroke="#595E66"
          strokeWidth="0.5"
        />
        <polygon
          points="227,96 210,106.5 212.5,109.5 229.5,99"
          fill="#2F3238"
          stroke="#595E66"
          strokeWidth="0.5"
        />
      </g>

      {/* 6B. Luminous Glass-Fronted Club & Luxury Suite Level
             (Tucked Cleanly Between Lower Deck & Full-Length Upper Deck!) */}
      <g>
        {/* Deep recessed overhang shadow directly below the Club & Suite deck */}
        <path
          d={suiteBandPath(4.8, 12.2)}
          fill="#141318"
          opacity="0.72"
        />
        {/* Dark metallic structural suite backing frame */}
        <path
          d={suiteBandPath(-0.4, 6.2)}
          fill="#1F1E24"
          stroke="#141318"
          strokeWidth="0.55"
        />
        {/* Glowing warm-gold/amber Luxury Suite glass window ribbon */}
        <path
          d={suiteBandPath(0.6, 5.2)}
          fill={`url(#${pfx}-suite-int)`}
        />
        {/* Subtle luminous interior warm-white ceiling glint along top of suite glass */}
        <path
          d={suitePathAtOffset(1.4)}
          fill="none"
          stroke="#FFFBEB"
          strokeWidth="0.85"
          opacity="0.78"
        />
        {/* Partitioned dark charcoal mullions dividing individual luxury skyboxes */}
        {intSuiteMullionStops.map((t, mi) => {
          const pt = sampleInteriorSuiteCurve(t);
          return (
            <line
              key={`ism-${mi}`}
              x1={pt.x}
              y1={pt.y + 0.3}
              x2={pt.x}
              y2={pt.y + 5.5}
              stroke="#24232A"
              strokeWidth="0.9"
            />
          );
        })}
        {/* Crisp pale concrete/aluminum lower suite sill & upper deck fascia trim */}
        <path
          d={suitePathAtOffset(5.5)}
          fill="none"
          stroke="#DFDBD1"
          strokeWidth="1.25"
        />
        <path
          d={suitePathAtOffset(0.1)}
          fill="none"
          stroke="#EFECE4"
          strokeWidth="1.8"
        />
      </g>

      {/* 6C. Full Double-Deck Upper Seating Tier Extended All the Way Down Both Foul Lines */}
      <g>
        {/* Expansive upper-deck crimson bowl stretching from deep LF pole around home to deep RF pole */}
        <path
          d="M 78 58 Q 92 92, 136 120 Q 180 137, 224 120 Q 268 92, 282 58 L 303 73 Q 280 112, 225 142 Q 180 161, 135 142 Q 80 112, 57 73 Z"
          fill={`url(#${pfx}-seats-upper)`}
          stroke="#7A141A"
          strokeWidth="0.75"
        />
        {/* 4 Stepped upper-deck seating tier riser curves */}
        <path
          d="M 73 61.5 Q 89 96.5, 135.5 125.5 Q 180 143, 224.5 125.5 Q 271 96.5, 287 61.5"
          fill="none"
          stroke="#88171E"
          strokeWidth="0.82"
        />
        <path
          d="M 67.5 65.5 Q 86 101.5, 135 131 Q 180 149, 225 131 Q 274 101.5, 292.5 65.5"
          fill="none"
          stroke="#88171E"
          strokeWidth="0.82"
        />
        <path
          d="M 62.5 69.2 Q 83 106.5, 135 136.5 Q 180 155, 225 136.5 Q 277 106.5, 297.5 69.2"
          fill="none"
          stroke="#741319"
          strokeWidth="0.8"
        />
        <path
          d="M 59 71.8 Q 81 110, 135 140 Q 180 159, 225 140 Q 279 110, 301 71.8"
          fill="none"
          stroke="#6A1117"
          strokeWidth="0.7"
        />
        {/* 14 Crisp pale concrete radial stair aisles dividing every upper-deck section down both wings */}
        {[
          {x1: 81, y1: 65, x2: 60, y2: 75},
          {x1: 89, y1: 80, x2: 69, y2: 92},
          {x1: 100, y1: 94, x2: 81, y2: 109},
          {x1: 114, y1: 107, x2: 97, y2: 123},
          {x1: 131, y1: 117, x2: 118, y2: 135},
          {x1: 150, y1: 125, x2: 142, y2: 145},
          {x1: 171, y1: 129, x2: 168, y2: 152},
          {x1: 189, y1: 129, x2: 192, y2: 152},
          {x1: 210, y1: 125, x2: 218, y2: 145},
          {x1: 229, y1: 117, x2: 242, y2: 135},
          {x1: 246, y1: 107, x2: 263, y2: 123},
          {x1: 260, y1: 94, x2: 279, y2: 109},
          {x1: 271, y1: 80, x2: 291, y2: 92},
          {x1: 279, y1: 65, x2: 300, y2: 75},
        ].map((st, si) => (
          <line
            key={`uas4-${si}`}
            x1={st.x1}
            y1={st.y1}
            x2={st.x2}
            y2={st.y2}
            stroke="#F4F2EC"
            strokeWidth="1.35"
            opacity="0.93"
          />
        ))}
        {/* Dark concourse portal vomitories tucked cleanly into upper deck */}
        {[
          {x: 75, y: 79},
          {x: 92, y: 103},
          {x: 115, y: 123},
          {x: 156, y: 140},
          {x: 204, y: 140},
          {x: 245, y: 123},
          {x: 268, y: 103},
          {x: 285, y: 79},
        ].map((vom, vi) => (
          <rect
            key={`vom4-${vi}`}
            x={vom.x - 2.1}
            y={vom.y - 1.3}
            width="4.2"
            height="2.6"
            rx="0.4"
            fill="#1A191F"
            stroke="#E5E1D8"
            strokeWidth="0.35"
          />
        ))}
      </g>

      {/* 6D. Lively Packed Crowd Texture Speckled Across All Crimson Seating Sections */}
      <g opacity="0.92">
        {l4CrowdDots.map((pt, idx) => (
          <circle
            key={`cr4-${idx}`}
            cx={pt.x}
            cy={pt.y}
            r={idx % 3 === 0 ? 0.88 : 0.66}
            fill={CROWD_PALETTE_L3_L4[pt.tone]}
          />
        ))}
      </g>

      {/* 6E. Matte Charcoal Exterior Shell, Bold Dual Crimson Stripes,
             Glowing Mid-Exterior Luxury Suite Glass Ribbon, Exterior Colonnade
             Pillars & Sleek Dark-Glass Main Entrance Bay Windows */}
      <g>
        {/* Ground shadow cast by expanded stadium onto pale ivory entrance plaza */}
        <path
          d={rimBandPath(18.8, 25.4)}
          fill="#8E8A80"
          opacity="0.38"
          transform="translate(3, 1.5)"
        />

        {/* Lower matte charcoal exterior wall (#1B1A1F / #232227) */}
        <path
          d={rimBandPath(3.2, 21.2)}
          fill={`url(#${pfx}-charcoal-wall)`}
          stroke="#131217"
          strokeWidth="0.65"
        />

        {/* Sleek Dark-Glass Main Entrance Bay Windows along foreground base */}
        {[
          0.16, 0.22, 0.28, 0.34, 0.4, 0.46, 0.52, 0.58, 0.64, 0.7, 0.76, 0.82,
        ].map((t, gi) => {
          const p = sampleBowlOuterRim(t);
          const isMainGate = t >= 0.33 && t <= 0.65;
          const bw = isMainGate ? 8.6 : 6.4;
          const bh = isMainGate ? 8.2 : 6.6;
          const by = p.y + (isMainGate ? 10.6 : 11.4);
          return (
            <g key={`glass4-${gi}`}>
              <rect
                x={p.x - bw / 2}
                y={by}
                width={bw}
                height={bh}
                rx="0.6"
                fill={`url(#${pfx}-gate-glass)`}
                stroke="#434750"
                strokeWidth="0.55"
              />
              <line
                x1={p.x - bw / 2 + 1.2}
                y1={by + 1.1}
                x2={p.x + bw / 2 - 1.2}
                y2={by + 1.1}
                stroke="#9EC5DF"
                strokeWidth="0.55"
                opacity="0.65"
              />
              <line
                x1={p.x}
                y1={by}
                x2={p.x}
                y2={by + bh}
                stroke="#1A2530"
                strokeWidth="0.65"
              />
              {isMainGate && (
                <>
                  <line
                    x1={p.x - bw / 4}
                    y1={by}
                    x2={p.x - bw / 4}
                    y2={by + bh}
                    stroke="#1A2530"
                    strokeWidth="0.45"
                  />
                  <line
                    x1={p.x + bw / 4}
                    y1={by}
                    x2={p.x + bw / 4}
                    y2={by + bh}
                    stroke="#1A2530"
                    strokeWidth="0.45"
                  />
                </>
              )}
            </g>
          );
        })}

        {/* Evenly spaced light-gray vertical exterior colonnade pillars */}
        {colonnadeStops.map((t, pi) => {
          const p = sampleBowlOuterRim(t);
          const pyTop = p.y + 9.8;
          const pyBot = p.y + 19.2;
          return (
            <g key={`col4-${pi}`}>
              <rect
                x={p.x - 1.1}
                y={pyTop}
                width="1.2"
                height={pyBot - pyTop}
                fill="#D4D1C9"
              />
              <rect
                x={p.x + 0.1}
                y={pyTop}
                width="0.95"
                height={pyBot - pyTop}
                fill="#8E8B84"
              />
            </g>
          );
        })}

        {/* Glowing Mid-Exterior Glass-Fronted Luxury Suite Band wrapping around facade */}
        <path
          d={rimBandPath(6.0, 9.5)}
          fill={`url(#${pfx}-suite-ext)`}
          stroke="#2A2620"
          strokeWidth="0.45"
        />
        <path
          d={rimPathAtOffset(6.7)}
          fill="none"
          stroke="#FFFBEB"
          strokeWidth="0.65"
          opacity="0.72"
        />
        {/* Crisp dark exterior suite window mullions */}
        {extSuiteMullionStops.map((t, mi) => {
          const p = sampleBowlOuterRim(t);
          return (
            <line
              key={`esm4-${mi}`}
              x1={p.x}
              y1={p.y + 6.0}
              x2={p.x}
              y2={p.y + 9.6}
              stroke="#232227"
              strokeWidth="0.85"
            />
          );
        })}
        {/* Metallic architectural trim ledge directly beneath exterior suite ribbon */}
        <path
          d={rimPathAtOffset(9.7)}
          fill="none"
          stroke="#B7B3AA"
          strokeWidth="0.95"
        />

        {/* LOWER Bold Crimson Horizontal Accent Stripe framing ground-level concourse base */}
        <path
          d={rimBandPath(18.8, 21.4)}
          fill={`url(#${pfx}-crimson-band)`}
          stroke="#7C1319"
          strokeWidth="0.45"
        />

        {/* UPPER Bold Crimson Horizontal Accent Stripe directly under upper charcoal rim */}
        <path
          d={rimBandPath(3.3, 5.9)}
          fill={`url(#${pfx}-crimson-band)`}
          stroke="#7C1319"
          strokeWidth="0.45"
        />

        {/* Sleek Matte Dark Charcoal Upper Roof Rim & Outer Parapet Shell (#343238) */}
        <path
          d={rimBandPath(-1.8, 3.5)}
          fill={`url(#${pfx}-charcoal-rim)`}
          stroke="#1A191E"
          strokeWidth="0.7"
        />
        <path
          d={rimPathAtOffset(-1.6)}
          fill="none"
          stroke="#605E6A"
          strokeWidth="1.15"
        />
        {/* Radial charcoal parapet lip connecting upper deck top to outer shell */}
        <path
          d="M 54 74.5 Q 78 114.5, 135 142 Q 180 161.5, 225 142 Q 282 114.5, 306 74.5 L 303 73 Q 280 112, 225 142 Q 180 161, 135 142 Q 80 112, 57 73 Z"
          fill="#343238"
          stroke="#212026"
          strokeWidth="0.55"
        />
      </g>

      {/* ===================================================================
          7. PALM TREES, SHRUBS, LIVELY PEDESTRIANS ON PLAZA & STREET VEHICLES
          =================================================================== */}
      {/* Rounded green bushes & palm trees lining the pale ivory exterior concourse plaza */}
      {renderBushCluster(39, 91, 0.85, 'b4-l1')}
      {renderBushCluster(55, 128, 0.84, 'b4-l2')}
      {renderBushCluster(102, 159, 0.82, 'b4-l3')}
      {renderBushCluster(321, 91, 0.85, 'b4-r1')}
      {renderBushCluster(305, 128, 0.84, 'b4-r2')}
      {renderBushCluster(258, 159, 0.82, 'b4-r3')}
      {renderBushCluster(180, 187, 0.85, 'b4-mid')}

      {renderPalmTree(27, 102, 0.9, -1, 'p4-l1')}
      {renderPalmTree(64, 136, 0.92, 1, 'p4-l2')}
      {renderPalmTree(114, 166, 0.88, -1, 'p4-l3')}
      {renderPalmTree(333, 102, 0.9, 1, 'p4-r1')}
      {renderPalmTree(296, 136, 0.92, -1, 'p4-r2')}
      {renderPalmTree(246, 166, 0.88, 1, 'p4-r3')}
      {renderPalmTree(156, 183, 0.84, -1, 'p4-m1')}
      {renderPalmTree(204, 183, 0.84, 1, 'p4-m2')}

      {/* Lively tiny pedestrians strolling around the exterior plaza toward the stadium entrances */}
      {[
        {x: 80, y: 138, shirt: '#EF4444'},
        {x: 88, y: 142, shirt: '#F8FAFC'},
        {x: 110, y: 153, shirt: '#3B82F6'},
        {x: 126, y: 165, shirt: '#DC2626'},
        {x: 135, y: 170, shirt: '#F59E0B'},
        {x: 145, y: 173, shirt: '#F8FAFC'},
        {x: 163, y: 179, shirt: '#DC2626'},
        {x: 171, y: 176, shirt: '#3B82F6'},
        {x: 180, y: 178, shirt: '#F59E0B'},
        {x: 188, y: 177, shirt: '#F8FAFC'},
        {x: 196, y: 175, shirt: '#DC2626'},
        {x: 214, y: 172, shirt: '#10B981'},
        {x: 225, y: 167, shirt: '#F59E0B'},
        {x: 234, y: 162, shirt: '#DC2626'},
        {x: 270, y: 144, shirt: '#3B82F6'},
        {x: 279, y: 138, shirt: '#F8FAFC'},
        {x: 288, y: 132, shirt: '#EF4444'},
      ].map((ped, pi) => renderPedestrianL3L4(ped.x, ped.y, ped.shirt, `ped4-${pi}`))}

      {/* Isometric vehicles driving along all 4 surrounding city streets */}
      {streetVehicles.map((car, ci) => renderStreetVehicleL3L4(car, `car4-${ci}`))}

      {/* ===================================================================
          8. 8 TALL LATTICE-STEEL MULTI-BULB FLOODLIGHT TOWERS
          =================================================================== */}
      <g>
        {lightTowers.map((lt, idx) => renderLatticeLightTower(lt, idx))}
      </g>
    </svg>
  );
}
