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

// Level 3/6 (42,000 SEATS — Double-Deck Bowl)
// Crisp sunlit isometric 3/4 overhead 2D vector illustration
export function StadiumSeatingLevel3Illustration({
  uid,
}: StadiumSeatingLevelProps) {
  const pfx = `cap-l3-${uid}`;

  // Helper: Sample exact point along the smooth rounded-diamond outer rim of the double-deck bowl
  // Segments: LF/3B outer flank (0..0.32), Home-plate curve (0.32..0.68), 1B/RF outer flank (0.68..1)
  const sampleBowlOuterRim = (t: number): Point2D => {
    if (t <= 0.32) {
      return quadBezierPoint(
        {x: 61, y: 88},
        {x: 84, y: 118},
        {x: 132, y: 145},
        t / 0.32,
      );
    }
    if (t <= 0.68) {
      return quadBezierPoint(
        {x: 132, y: 145},
        {x: 180, y: 164},
        {x: 228, y: 145},
        (t - 0.32) / 0.36,
      );
    }
    return quadBezierPoint(
      {x: 228, y: 145},
      {x: 276, y: 118},
      {x: 299, y: 88},
      (t - 0.68) / 0.32,
    );
  };

  // Sample outer rim points for smooth dark charcoal exterior shell, crimson bands & colonnade
  const rimSamples = Array.from({length: 33}, (_, i) =>
    sampleBowlOuterRim(i / 32),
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

  // Exact street vehicle lineup across all 4 isometric city streets
  const streetVehicles: StreetVehicleSpec[] = [
    // Upper-left street (y = -0.5x + 84): yellow, red, teal-blue, gray sedan, white van/camper
    {x: 18, y: 72, axis: 'ne', body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
    {x: 45, y: 65, axis: 'ne', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A'},
    {x: 74, y: 44, axis: 'ne', body: '#2BA8B5', roof: '#5BCBD6', shade: '#1E7A85'},
    {x: 105, y: 35, axis: 'ne', body: '#8D969E', roof: '#B5BEC6', shade: '#606970'},
    {x: 136, y: 13, axis: 'ne', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', isVan: true},
    // Upper-right street (y = 0.5x - 96): yellow car
    {x: 294, y: 50, axis: 'se', body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
    // Lower-left street (y = 0.5x + 114): white car, silver-blue car, blue-gray car
    {x: 26, y: 129, axis: 'se', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0'},
    {x: 68, y: 151, axis: 'se', body: '#8FB2CE', roof: '#B9D4EA', shade: '#5F809B'},
    {x: 114, y: 173, axis: 'se', body: '#667E94', roof: '#8EA6BC', shade: '#455A6E'},
    // Lower-right street (y = -0.5x + 294): white delivery van, red car, blue car, yellow car
    {x: 234, y: 179, axis: 'ne', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', isVan: true},
    {x: 270, y: 155, axis: 'ne', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A'},
    {x: 302, y: 146, axis: 'ne', body: '#3B82C4', roof: '#69A8E2', shade: '#285D90'},
    {x: 332, y: 124, axis: 'ne', body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
  ];

  // Helper: Sunlit isometric palm tree with curved brown trunk & radial fronds
  const renderPalmTree = (
    x: number,
    y: number,
    scale = 1,
    leanDir: -1 | 1 = 1,
    key: string,
  ) => {
    const h = 14.5 * scale;
    const tx = x + leanDir * 2.1 * scale;
    const ty = y - h;
    const cx = x + leanDir * 1.3 * scale;
    const cy = y - h * 0.52;
    const fronds = [
      {dx: -7.8, dy: -2.2, cpx: -4.0, cpy: -4.6, shade: '#4D911B'},
      {dx: 8.0, dy: -1.9, cpx: 4.3, cpy: -4.4, shade: '#4D911B'},
      {dx: -6.5, dy: 3.2, cpx: -4.4, cpy: -0.5, shade: '#5EA421'},
      {dx: 6.7, dy: 3.3, cpx: 4.6, cpy: -0.4, shade: '#5EA421'},
      {dx: -4.0, dy: -6.1, cpx: -3.0, cpy: -4.2, shade: '#74BC28'},
      {dx: 4.3, dy: -5.9, cpx: 3.0, cpy: -4.0, shade: '#74BC28'},
      {dx: 0.3, dy: 4.9, cpx: 0.2, cpy: 1.7, shade: '#82C830'},
    ];
    return (
      <g key={key}>
        <ellipse
          cx={x + 4.5 * scale}
          cy={y + 1.0 * scale}
          rx={5.4 * scale}
          ry={2.0 * scale}
          fill="#4A553E"
          opacity="0.24"
        />
        <path
          d={`M ${x} ${y} Q ${cx} ${cy}, ${tx} ${ty}`}
          fill="none"
          stroke="#7A4F2F"
          strokeWidth={1.95 * scale}
          strokeLinecap="round"
        />
        <path
          d={`M ${x - 0.3 * scale} ${y - 0.5 * scale} Q ${cx - 0.3 * scale} ${cy}, ${tx - 0.25 * scale} ${ty}`}
          fill="none"
          stroke="#A6744C"
          strokeWidth={0.7 * scale}
          strokeLinecap="round"
        />
        {fronds.map((f, fi) => (
          <path
            key={fi}
            d={`M ${tx} ${ty} Q ${tx + f.cpx * scale} ${ty + f.cpy * scale}, ${tx + f.dx * scale} ${ty + f.dy * scale}`}
            fill="none"
            stroke={f.shade}
            strokeWidth={1.95 * scale}
            strokeLinecap="round"
          />
        ))}
        <circle cx={tx} cy={ty - 0.35 * scale} r={1.7 * scale} fill="#8FD638" />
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
        cy={y + 1.3 * scale}
        rx={5.8 * scale}
        ry={2.4 * scale}
        fill="#445633"
        opacity="0.24"
      />
      <circle cx={x - 3.0 * scale} cy={y} r={3.2 * scale} fill="#5C9C1B" />
      <circle cx={x + 2.8 * scale} cy={y + 0.3 * scale} r={3.0 * scale} fill="#5C9C1B" />
      <circle cx={x} cy={y - 1.4 * scale} r={3.8 * scale} fill="#78BC26" />
      <circle cx={x - 1.2 * scale} cy={y - 2.1 * scale} r={2.0 * scale} fill="#8FD638" />
    </g>
  );

  // Outfield solid dark-green wall polygon nodes (LF -> LCF -> CF -> RCF -> RF)
  // Matches exact 2:1 isometric home plate (180,117) -> LF (104,79) & RF (256,79)
  const wallH = 6.2;
  const {wallBasePath, wallTopPath, wallBandPath} = buildWallPaths(
    WALL_NODES_L3_L4,
    wallH,
  );

  // Packed red crowd micro-dots across lower bowl, upper deck, RF pavilion & CF bleachers
  const l3CrowdDots = generateDeckCrowdDots([
    // Center-field bleacher pavilion
    {x0: 156, y0: 36.5, cx: 180, cy: 34, x1: 204, y1: 36.5, count: 14},
    {x0: 154, y0: 32.5, cx: 180, cy: 30, x1: 206, y1: 32.5, count: 15},
    {x0: 153, y0: 28.5, cx: 180, cy: 26, x1: 207, y1: 28.5, count: 15},
    // Right-field & right-center terraced pavilion
    {x0: 245, y0: 56, cx: 264, cy: 66, x1: 277, y1: 79, count: 13},
    {x0: 250, y0: 51, cx: 271, cy: 62, x1: 286, y1: 77, count: 14},
    {x0: 255, y0: 47, cx: 277, cy: 59, x1: 293, y1: 75, count: 13},
    // Left-field / 3B Lower Deck
    {x0: 93, y0: 76, cx: 112, cy: 96, x1: 148, y1: 118, count: 18},
    {x0: 87, y0: 79, cx: 106, cy: 100, x1: 144, y1: 123, count: 18},
    // Home-plate & 1B Lower Deck
    {x0: 150, y0: 123, cx: 180, cy: 134, x1: 210, y1: 123, count: 18},
    {x0: 212, y0: 118, cx: 248, cy: 96, x1: 267, y1: 76, count: 18},
    {x0: 216, y0: 123, cx: 254, cy: 100, x1: 273, y1: 79, count: 18},
    // Towering Left-field / 3B Second Upper Deck
    {x0: 84, y0: 66, cx: 92, cy: 95, x1: 136, y1: 127, count: 22},
    {x0: 76, y0: 70, cx: 84, cy: 100, x1: 132, y1: 134, count: 22},
    {x0: 68, y0: 75, cx: 78, cy: 106, x1: 128, y1: 140, count: 22},
    // Home-plate Second Upper Deck
    {x0: 134, y0: 135, cx: 180, cy: 151, x1: 226, y1: 135, count: 22},
    {x0: 131, y0: 141, cx: 180, cy: 158, x1: 229, y1: 141, count: 22},
    // 1st-Base / RF Second Upper Deck
    {x0: 224, y0: 127, cx: 268, cy: 95, x1: 276, y1: 66, count: 22},
    {x0: 228, y0: 134, cx: 276, cy: 100, x1: 284, y1: 70, count: 22},
    {x0: 232, y0: 140, cx: 282, cy: 106, x1: 292, y1: 75, count: 22},
  ]);

  // Evenly spaced light-gray vertical exterior colonnade columns around the charcoal shell
  const colonnadeStops = Array.from(
    {length: 19},
    (_, i) => 0.025 + (i / 18) * 0.95,
  );

  // 8 Tall Lattice-Steel Multi-Bulb Floodlight Towers around the stadium perimeter:
  // 2 behind LF upper deck, 1 left-of-scoreboard behind center-right, 1 on RF wing, 4 along front rim
  const lightTowers: Array<{
    x: number;
    y: number;
    h: number;
    angle: number;
    shadowDx: number;
    shadowDy: number;
    scale?: number;
  }> = [
    // Back 4 towers
    {x: 68, y: 74, h: 36, angle: 22, shadowDx: 15, shadowDy: 5.5, scale: 0.94},
    {x: 108, y: 50, h: 33, angle: 14, shadowDx: 13, shadowDy: 5, scale: 0.9},
    {x: 204, y: 31, h: 27, angle: -12, shadowDx: 11, shadowDy: 4.2, scale: 0.84},
    {x: 288, y: 74, h: 36, angle: -22, shadowDx: 15, shadowDy: 5.5, scale: 0.94},
    // Front 4 towers rising cleanly from the front left / home / right rim
    {x: 80, y: 114, h: 37, angle: 24, shadowDx: 14, shadowDy: 5.2, scale: 0.96},
    {x: 138, y: 146, h: 39, angle: 14, shadowDx: 15, shadowDy: 5.6, scale: 1.0},
    {x: 222, y: 146, h: 39, angle: -14, shadowDx: 15, shadowDy: 5.6, scale: 1.0},
    {x: 280, y: 114, h: 37, angle: -24, shadowDx: 14, shadowDy: 5.2, scale: 0.96},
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
    const botHalfW = 2.6 * sc;
    const topHalfW = 1.15 * sc;
    const bays = 5;

    return (
      <g key={`lt3-${idx}`}>
        {/* Subtle cast shadow */}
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
        {/* Steel mounting base plate */}
        <ellipse
          cx={lt.x}
          cy={lt.y}
          rx={2.8 * sc}
          ry={1.25 * sc}
          fill="#4A525C"
          stroke="#252A30"
          strokeWidth="0.45"
        />
        {/* Left & Right tapered steel lattice rails */}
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
        {/* Lattice steel X-truss diagonal cross-bracing */}
        {Array.from({length: bays}).map((_, bi) => {
          const t0 = bi / bays;
          const t1 = (bi + 1) / bays;
          const y0 = lt.y - t0 * (lt.h - 2);
          const y1 = lt.y - t1 * (lt.h - 2);
          const w0 = botHalfW + (topHalfW - botHalfW) * t0;
          const w1 = botHalfW + (topHalfW - botHalfW) * t1;
          return (
            <g key={`truss-${bi}`} stroke="#8E9AA6" strokeWidth={0.55 * sc}>
              <line x1={lt.x - w0} y1={y0} x2={lt.x + w1} y2={y1} />
              <line x1={lt.x + w0} y1={y0} x2={lt.x - w1} y2={y1} />
              <line x1={lt.x - w1} y1={y1} x2={lt.x + w1} y2={y1} opacity="0.7" />
            </g>
          );
        })}
        {/* Bright daytime glow halo behind multi-bulb light bank */}
        <circle
          cx={lt.x}
          cy={topY}
          r={9.5 * sc}
          fill={`url(#${pfx}-bulb-glow)`}
        />
        {/* Multi-bulb glowing white-grid rectangular floodlight bank */}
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
          {/* Crisp white-grid bulb matrix dividers */}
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
            <g key={`b3-${bi}`}>
              <circle cx={bx} cy="-1.7" r="0.78" fill="#FFFFFF" />
              <circle cx={bx} cy="0.9" r="0.78" fill="#FEF9C3" />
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
      aria-label={`Stadium Seating capacity illustration level 3 of ${MAX_FACILITY_LEVEL}`}>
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
          <stop offset="0%" stopColor="#403E45" />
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

      {/* Pale stone sidewalks (#E4E0D8) + taupe-gray asphalt streets + white dashed lanes */}
      <g>
        <polygon points="0,72 144,0 192,0 0,96" fill="#E4E0D8" />
        <polygon points="168,0 216,0 360,72 360,96" fill="#E4E0D8" />
        <polygon points="0,102 200,202 152,202 0,126" fill="#E4E0D8" />
        <polygon points="360,102 160,202 208,202 360,126" fill="#E4E0D8" />

        <line x1="0" y1="72" x2="144" y2="0" stroke="#B4B89B" strokeWidth="0.8" />
        <line x1="216" y1="0" x2="360" y2="72" stroke="#B4B89B" strokeWidth="0.8" />
        <line x1="0" y1="126" x2="152" y2="202" stroke="#B4B89B" strokeWidth="0.8" />
        <line x1="208" y1="202" x2="360" y2="126" stroke="#B4B89B" strokeWidth="0.8" />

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

        {/* White dashed center-lane road markings */}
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
          <g key={`cw3-${ci}`} opacity="0.65">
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
          2. WIDE PAVED ENTRANCE PLAZA & LANDSCAPED CENTER-FIELD APEX TRIANGLE
          =================================================================== */}
      <polygon
        points="180,6 356,94 356,104 180,192 4,104 4,94"
        fill={`url(#${pfx}-plaza)`}
        stroke="#C5C0B5"
        strokeWidth="0.9"
      />

      {/* Subtle architectural paving expansion joints across the plaza */}
      <g stroke="#D1CCC2" strokeWidth="0.55" opacity="0.72">
        <line x1="180" y1="168" x2="180" y2="191" />
        <line x1="138" y1="158" x2="114" y2="170" />
        <line x1="222" y1="158" x2="246" y2="170" />
        <line x1="78" y1="128" x2="46" y2="124" />
        <line x1="282" y1="128" x2="314" y2="124" />
        <path
          d="M 52 122 Q 116 172, 180 183 Q 244 172, 308 122"
          fill="none"
          stroke="#D6D1C7"
          strokeWidth="0.75"
        />
      </g>

      {/* Landscaped green triangle behind center field (top apex) */}
      <polygon
        points="180,7 246,40 114,40"
        fill="#89BF22"
        stroke="#78AD1C"
        strokeWidth="0.75"
      />
      <polygon
        points="180,10 226,34 134,34"
        fill="#94CA29"
        opacity="0.55"
      />

      {/* Green landscaped corner beds framing outer plaza edges */}
      <polygon
        points="10,99 48,80 58,87 24,105"
        fill="#85BC24"
        stroke="#C7C2B7"
        strokeWidth="0.65"
      />
      <polygon
        points="350,99 312,80 302,87 336,105"
        fill="#85BC24"
        stroke="#C7C2B7"
        strokeWidth="0.65"
      />
      <polygon
        points="180,181 194,185 180,191 166,185"
        fill="#7CB822"
        stroke="#C5C0B5"
        strokeWidth="0.75"
      />

      {/* 2 palm trees & rounded green bushes in the top-apex landscaped triangle */}
      {renderBushCluster(151, 24, 0.78, 'b3-cf1')}
      {renderBushCluster(180, 14, 0.85, 'b3-cf2')}
      {renderBushCluster(208, 24, 0.78, 'b3-cf3')}
      {renderPalmTree(164, 21, 0.82, -1, 'p3-cf1')}
      {renderPalmTree(194, 21, 0.82, 1, 'p3-cf2')}

      {/* ===================================================================
          3. CENTER-FIELD BLEACHER PAVILION WITH 5 FLUTTERING CRIMSON PENNANTS
             & BACK-LEFT / RIGHT-CENTER EXTERIOR SHELL
          =================================================================== */}
      {/* 3A. Center-Field Bleacher Pavilion rising behind the dark-green batter's eye */}
      <g>
        {/* Pavilion shadow on green apex lawn */}
        <polygon
          points="146,31 214,31 218,39 142,39"
          fill="#4A6B18"
          opacity="0.34"
        />
        {/* Dark charcoal back wall & upper coping of CF pavilion */}
        <polygon
          points="148,22 212,22 215,43 145,43"
          fill="#26252B"
          stroke="#19181D"
          strokeWidth="0.7"
        />
        {/* Bold crimson trim stripe along CF pavilion top parapet */}
        <line
          x1="148.5"
          y1="23.2"
          x2="211.5"
          y2="23.2"
          stroke="#D62831"
          strokeWidth="1.5"
        />
        {/* Tiered packed crimson-red seating rows inside CF pavilion */}
        <polygon
          points="151,25 209,25 211,40 149,40"
          fill={`url(#${pfx}-seats-lower)`}
          stroke="#8E1920"
          strokeWidth="0.55"
        />
        {[28.5, 32.5, 36.5].map((ry, ri) => (
          <line
            key={`cfr-${ri}`}
            x1={150.5 - ri * 0.4}
            y1={ry}
            x2={209.5 + ri * 0.4}
            y2={ry}
            stroke="#85171E"
            strokeWidth="0.65"
          />
        ))}
        {/* Crisp pale concrete radial stair aisles in CF bleachers */}
        <line x1="168" y1="25" x2="166.5" y2="40" stroke="#F1EFEA" strokeWidth="1.45" />
        <line x1="192" y1="25" x2="193.5" y2="40" stroke="#F1EFEA" strokeWidth="1.45" />
        {/* Dark-green center-field batter's eye screen directly in front of CF bleachers */}
        <polygon
          points="162,38 198,38 198,44.5 162,44.5"
          fill="#144A35"
          stroke="#0D3424"
          strokeWidth="0.65"
        />
        <line x1="162" y1="38.2" x2="198" y2="38.2" stroke="#D7E69C" strokeWidth="0.85" />
        {/* 5 fluttering crimson pennant flags along the CF pavilion back railing */}
        {[154, 167, 180, 193, 206].map((fx, fi) => (
          <g key={`cf-flag-${fi}`}>
            <line
              x1={fx}
              y1="22.5"
              x2={fx}
              y2="13.5"
              stroke="#DCE2E8"
              strokeWidth="0.75"
            />
            <path
              d={`M ${fx} 13.6 Q ${fx + 3.5} 12.8, ${fx + 6.8} 15.1 Q ${fx + 3.4} 16.4, ${fx} 16.9 Z`}
              fill={fi % 2 === 0 ? '#DC2626' : '#C8232C'}
              stroke="#8B151B"
              strokeWidth="0.25"
            />
          </g>
        ))}
      </g>

      {/* 3B. Left-Center / Back-Left Connecting Concourse Deck & Wall */}
      <g>
        <path
          d="M 88 64 Q 112 46, 148 34 L 150 45 Q 118 56, 98 73 Z"
          fill="#2B2A30"
          stroke="#1B1A1F"
          strokeWidth="0.65"
        />
        <path
          d="M 92 65 Q 115 49, 148 37"
          fill="none"
          stroke="#C8232C"
          strokeWidth="1.35"
        />
      </g>

      {/* 3C. Right-Center & Right-Field Multi-Section Terraced Seating Pavilion */}
      <g>
        {/* Outer dark charcoal exterior wall behind RF pavilion */}
        <path
          d="M 244 43 Q 278 56, 301 79 L 299 90 Q 276 68, 240 54 Z"
          fill="#25242A"
          stroke="#18171C"
          strokeWidth="0.7"
        />
        <path
          d="M 244 45 Q 277 58, 299 80"
          fill="none"
          stroke="#D62831"
          strokeWidth="1.5"
        />
        {/* Terraced crimson-red RF seating sections */}
        <path
          d="M 238 51 Q 268 62, 291 81 L 266 86 Q 250 70, 229 59 Z"
          fill={`url(#${pfx}-seats-lower)`}
          stroke="#8E1920"
          strokeWidth="0.6"
        />
        {/* Stepped seating tier riser lines */}
        <path
          d="M 235 55 Q 263 66, 284 82"
          fill="none"
          stroke="#89181F"
          strokeWidth="0.7"
        />
        <path
          d="M 232 58 Q 257 68, 275 84"
          fill="none"
          stroke="#89181F"
          strokeWidth="0.7"
        />
        {/* Crisp pale concrete radial stair aisles dividing RF pavilion sections */}
        <line x1="251" y1="56" x2="241" y2="65" stroke="#F1EFEA" strokeWidth="1.4" />
        <line x1="268" y1="64" x2="256" y2="75" stroke="#F1EFEA" strokeWidth="1.4" />
        <line x1="283" y1="74" x2="270" y2="83" stroke="#F1EFEA" strokeWidth="1.4" />
      </g>

      {/* ===================================================================
          4. ISOMETRIC STRIPED BASEBALL FIELD WITH TINY ON-FIELD PLAYERS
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
            key={`of3-stripe-${idx}`}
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

      {/* Inner infield green diamond with matching continuous vertical mowed stripes */}
      <g clipPath={`url(#${pfx}-inner-infield-clip)`}>
        <rect x="152" y="90" width="56" height="26" fill="#59A626" />
        {Array.from({length: 6}).map((_, idx) => (
          <rect
            key={`if3-stripe-${idx}`}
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
        {x: 151, y: 102.5}, // 3B
        {x: 180, y: 88}, // 2B
        {x: 209, y: 102.5}, // 1B
      ].map((b, i) => (
        <polygon
          key={`b3-${i}`}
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
        {/* Shaded right half of outfield wall */}
        <path
          d="M 180 43 L 202 46 L 224 53 L 242 65 L 256 79 L 256 72.8 L 242 58.8 L 224 46.8 L 202 39.8 L 180 36.8 Z"
          fill="#17553E"
        />
        {/* Bullpen / dugout cutout pocket tucked behind right-center wall */}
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
        {/* Wall panel seam lines & yellow home-run coping trim */}
        {WALL_NODES_L3_L4.slice(1, -1).map((pt, i) => (
          <line
            key={`ws3-${i}`}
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
        {/* Bright Yellow Foul Poles at LF & RF corners */}
        {[
          {x: 104, y: 79, side: 1},
          {x: 256, y: 79, side: -1},
        ].map((fp, i) => (
          <g key={`fp3-${i}`}>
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
        {/* 3 Outfielders */}
        {renderFieldPlayerL3L4(135, 70, '#FFFFFF', '#C8232C', 'pl-lf')}
        {renderFieldPlayerL3L4(180, 58, '#FFFFFF', '#C8232C', 'pl-cf')}
        {renderFieldPlayerL3L4(225, 70, '#FFFFFF', '#C8232C', 'pl-rf')}
        {/* 4 Infielders */}
        {renderFieldPlayerL3L4(151, 97.5, '#FFFFFF', '#C8232C', 'pl-3b')}
        {renderFieldPlayerL3L4(165, 88.5, '#FFFFFF', '#C8232C', 'pl-ss')}
        {renderFieldPlayerL3L4(195, 88.5, '#FFFFFF', '#C8232C', 'pl-2b')}
        {renderFieldPlayerL3L4(209, 97.5, '#FFFFFF', '#C8232C', 'pl-1b')}
        {/* Pitcher on mound */}
        {renderFieldPlayerL3L4(180, 102.2, '#FFFFFF', '#C8232C', 'pl-p')}
        {/* Batter, Catcher & Umpire at home plate */}
        {renderFieldPlayerL3L4(176.2, 117.0, '#D1D5DB', '#1E3A5F', 'pl-bat')}
        {renderFieldPlayerL3L4(180, 119.8, '#FFFFFF', '#C8232C', 'pl-c')}
        {renderFieldPlayerL3L4(180, 122.4, '#1F2937', '#111827', 'pl-ump')}
      </g>

      {/* ===================================================================
          5. CLASSIC DARK-GREEN OUTFIELD SCOREBOARD (BEHIND RIGHT-CENTER FIELD)
          =================================================================== */}
      <g>
        {/* Ground shadow behind right-center wall */}
        <polygon
          points="214,42 252,55 260,52 222,39"
          fill="#2D4A15"
          opacity="0.32"
        />
        {/* Two stout dark charcoal-green support columns */}
        <rect
          x="219"
          y="29"
          width="3.6"
          height="15"
          fill="#1F2E28"
          stroke="#111A17"
          strokeWidth="0.45"
        />
        <rect
          x="241"
          y="36"
          width="3.6"
          height="15"
          fill="#1F2E28"
          stroke="#111A17"
          strokeWidth="0.45"
        />
        <line
          x1="222"
          y1="35"
          x2="241"
          y2="42"
          stroke="#30443C"
          strokeWidth="0.85"
        />
        {/* 3D top & side housing thickness */}
        <polygon points="210,14 252,27.5 254.2,26.5 212.2,13" fill="#354A41" />
        <polygon points="252,27.5 254.2,26.5 254.2,43.5 252,44.5" fill="#15231D" />
        {/* Main dark charcoal-green scoreboard cabinet */}
        <polygon
          points="210,14 252,27.5 252,44.5 210,31"
          fill="#1F3029"
          stroke="#465D53"
          strokeWidth="0.75"
        />
        {/* Wide central black video display */}
        <polygon
          points="220.5,19.2 241.5,26.0 241.5,38.8 220.5,32.0"
          fill="#0D1411"
          stroke="#364A41"
          strokeWidth="0.55"
        />
        {/* Left & Right stat wings */}
        <polygon
          points="212.2,16.6 218.8,18.7 218.8,31.4 212.2,29.3"
          fill="#15221D"
          stroke="#31443C"
          strokeWidth="0.45"
        />
        <polygon
          points="243.2,26.6 249.8,28.8 249.8,41.4 243.2,39.2"
          fill="#15221D"
          stroke="#31443C"
          strokeWidth="0.45"
        />
        {/* Crisp subtle readout bars on center video screen & flanking stat wings */}
        {[0, 1, 2].map((ri) => {
          const dy = ri * 3.2;
          return (
            <g key={`sb3-row-${ri}`}>
              <line
                x1="222.2"
                y1={22.4 + dy}
                x2="239.5"
                y2={28.0 + dy}
                stroke={ri === 0 ? '#FDE68A' : '#E2E8F0'}
                strokeWidth="0.95"
                strokeDasharray="2.3 1.4"
                opacity="0.9"
              />
              <line
                x1="213.4"
                y1={19.6 + dy}
                x2="217.6"
                y2={21.0 + dy}
                stroke="#94A3B8"
                strokeWidth="0.75"
                opacity="0.78"
              />
              <line
                x1="244.4"
                y1={29.6 + dy}
                x2="248.6"
                y2={31.0 + dy}
                stroke="#94A3B8"
                strokeWidth="0.75"
                opacity="0.78"
              />
            </g>
          );
        })}
        {/* White arched header crest perched cleanly on top center */}
        <path
          d="M 221.5 17.5 Q 231 11.4, 241 23.8 L 241 24.4 L 221.5 18.1 Z"
          fill="#F4F2EC"
          stroke="#B5B1A8"
          strokeWidth="0.65"
        />
        <line
          x1="225.2"
          y1="17.2"
          x2="237.2"
          y2="21.0"
          stroke="#25372F"
          strokeWidth="0.85"
          opacity="0.75"
        />
      </g>

      {/* ===================================================================
          6. FULL DOUBLE-DECK WRAPAROUND STADIUM BOWL
             (LOWER DECK + SHADED OVERHANG + CONCRETE FASCIA + UPPER DECK +
              PACKED CRIMSON CROWD + DARK CHARCOAL SHELL + DUAL RED STRIPES)
          =================================================================== */}
      {/* 6A. Lower Seating Deck Wrapping 3B -> Home Plate -> 1B */}
      <g>
        {/* Lower deck crimson seating bowl */}
        <path
          d="M 103 78 L 154 114 Q 180 126, 206 114 L 257 78 L 278 86 L 222 128 Q 180 144, 138 128 L 82 86 Z"
          fill={`url(#${pfx}-seats-lower)`}
          stroke="#7E161C"
          strokeWidth="0.7"
        />
        {/* Stepped lower-deck seating riser contours */}
        <path
          d="M 97 80 L 150 118 Q 180 131, 210 118 L 263 80"
          fill="none"
          stroke="#89181F"
          strokeWidth="0.85"
        />
        <path
          d="M 90 83 L 145 122 Q 180 136, 215 122 L 270 83"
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
            key={`las3-${si}`}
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
          d="M 103 78 L 154 114 Q 180 126, 206 114 L 257 78"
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

      {/* 6B. Dark Shaded Under-Deck Overhang & Crisp Pale Concrete Fascia Divider
             (Unmistakably separates Lower Deck from Towering Second Upper Deck!) */}
      <g>
        {/* Deep cast shadow under the cantilevered second deck */}
        <path
          d="M 86 68 L 138 119 Q 180 137, 222 119 L 274 68 L 281 79 L 224 130 Q 180 148, 136 130 L 79 79 Z"
          fill="#141318"
          opacity="0.72"
        />
        {/* Recessed club/concourse dark fascia band directly under upper deck lip */}
        <path
          d="M 85 64 Q 95 96, 137 123 Q 180 140, 223 123 Q 265 96, 275 64 L 279 70 Q 267 101, 224 128 Q 180 145, 136 128 Q 93 101, 81 70 Z"
          fill="#1D1C22"
        />
        {/* Crisp pale concrete fascia divider separating Lower Deck & Second Upper Deck */}
        <path
          d="M 85 63.5 Q 95 95.5, 137 122.5 Q 180 139.5, 223 122.5 Q 265 95.5, 275 63.5"
          fill="none"
          stroke="#ECE8DF"
          strokeWidth="2.2"
        />
        <path
          d="M 85 65.3 Q 95 97.3, 137 124.3 Q 180 141.3, 223 124.3 Q 265 97.3, 275 65.3"
          fill="none"
          stroke="#9B978E"
          strokeWidth="0.75"
        />
      </g>

      {/* 6C. Towering Second Upper Deck (Crimson Packed Stands + White Radial Aisles) */}
      <g>
        {/* Second upper deck crimson seating bowl */}
        <path
          d="M 85 63 Q 95 95, 137 122 Q 180 139, 223 122 Q 265 95, 275 63 L 296 81 Q 274 114, 228 142 Q 180 160, 132 142 Q 86 114, 64 81 Z"
          fill={`url(#${pfx}-seats-upper)`}
          stroke="#7A141A"
          strokeWidth="0.75"
        />
        {/* Upper deck stepped seating tier riser curves */}
        <path
          d="M 79 68 Q 91 101, 135 129 Q 180 146, 225 129 Q 269 101, 281 68"
          fill="none"
          stroke="#88171E"
          strokeWidth="0.85"
        />
        <path
          d="M 73 73 Q 88 107, 134 135 Q 180 153, 226 135 Q 272 107, 287 73"
          fill="none"
          stroke="#88171E"
          strokeWidth="0.85"
        />
        <path
          d="M 68 78 Q 86 111, 133 140 Q 180 158, 227 140 Q 274 111, 292 78"
          fill="none"
          stroke="#741319"
          strokeWidth="0.8"
        />
        {/* Crisp pale concrete radial stair aisles dividing every upper-deck section */}
        {[
          {x1: 88, y1: 72, x2: 68, y2: 83},
          {x1: 98, y1: 88, x2: 78, y2: 101},
          {x1: 112, y1: 104, x2: 94, y2: 119},
          {x1: 129, y1: 117, x2: 115, y2: 134},
          {x1: 150, y1: 127, x2: 141, y2: 146},
          {x1: 171, y1: 132, x2: 168, y2: 153},
          {x1: 189, y1: 132, x2: 192, y2: 153},
          {x1: 210, y1: 127, x2: 219, y2: 146},
          {x1: 231, y1: 117, x2: 245, y2: 134},
          {x1: 248, y1: 104, x2: 266, y2: 119},
          {x1: 262, y1: 88, x2: 282, y2: 101},
          {x1: 272, y1: 72, x2: 292, y2: 83},
        ].map((st, si) => (
          <line
            key={`uas3-${si}`}
            x1={st.x1}
            y1={st.y1}
            x2={st.x2}
            y2={st.y2}
            stroke="#F4F2EC"
            strokeWidth="1.4"
            opacity="0.92"
          />
        ))}
        {/* Dark concourse portal vomitories tucked cleanly into upper deck */}
        {[
          {x: 84, y: 92},
          {x: 108, y: 116},
          {x: 155, y: 140},
          {x: 205, y: 140},
          {x: 252, y: 116},
          {x: 276, y: 92},
        ].map((vom, vi) => (
          <rect
            key={`vom-${vi}`}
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

      {/* 6D. Vibrant Packed Crowd Texture Speckled Across All Crimson Seating Sections */}
      <g opacity="0.9">
        {l3CrowdDots.map((pt, idx) => (
          <circle
            key={`cr3-${idx}`}
            cx={pt.x}
            cy={pt.y}
            r={idx % 3 === 0 ? 0.9 : 0.68}
            fill={CROWD_PALETTE_L3_L4[pt.tone]}
          />
        ))}
      </g>

      {/* 6E. Sleek Dark Charcoal Exterior Shell, Dual Bold Crimson Accent Bands,
             Light-Gray Exterior Colonnade Columns & Recessed Glass Main Gate Bays */}
      <g>
        {/* Soft cast ground shadow of stadium exterior onto pale entrance plaza */}
        <path
          d={rimBandPath(16.5, 23.5)}
          fill="#8E8A80"
          opacity="0.38"
          transform="translate(3, 1.5)"
        />

        {/* Lower dark charcoal exterior wall (#1B1A1F / #232227) */}
        <path
          d={rimBandPath(3.5, 19.2)}
          fill={`url(#${pfx}-charcoal-wall)`}
          stroke="#131217"
          strokeWidth="0.65"
        />

        {/* Recessed Glass Main Entrance Bays along bottom-left & bottom-center facade */}
        {[
          0.19, 0.25, 0.31, 0.37, 0.43, 0.49, 0.55, 0.61, 0.67, 0.74, 0.8,
        ].map((t, gi) => {
          const p = sampleBowlOuterRim(t);
          const isMainGate = t >= 0.31 && t <= 0.61;
          const bw = isMainGate ? 8.6 : 6.4;
          const bh = isMainGate ? 8.4 : 6.8;
          const by = p.y + (isMainGate ? 8.4 : 9.4);
          return (
            <g key={`glass-${gi}`}>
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
              {/* Crisp diagonal glass highlight sheen & vertical mullions */}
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

        {/* Evenly spaced light-gray vertical exterior colonnade columns */}
        {colonnadeStops.map((t, pi) => {
          const p = sampleBowlOuterRim(t);
          const pyTop = p.y + 5.6;
          const pyBot = p.y + 18.8;
          return (
            <g key={`col3-${pi}`}>
              <rect
                x={p.x - 1.15}
                y={pyTop}
                width="1.25"
                height={pyBot - pyTop}
                fill="#D4D1C9"
              />
              <rect
                x={p.x + 0.1}
                y={pyTop}
                width="1.0"
                height={pyBot - pyTop}
                fill="#8E8B84"
              />
            </g>
          );
        })}

        {/* SECOND Bold Crimson Horizontal Accent Band framing the ground-level concourse base */}
        <path
          d={rimBandPath(16.6, 19.4)}
          fill={`url(#${pfx}-crimson-band)`}
          stroke="#7C1319"
          strokeWidth="0.45"
        />

        {/* FIRST Bold Crimson Horizontal Accent Band tucked right under the upper charcoal roof rim */}
        <path
          d={rimBandPath(3.6, 6.4)}
          fill={`url(#${pfx}-crimson-band)`}
          stroke="#7C1319"
          strokeWidth="0.45"
        />

        {/* Sleek Matte Dark Charcoal Upper Roof Rim & Outer Parapet Shell (#343238) */}
        <path
          d={rimBandPath(-1.5, 3.8)}
          fill={`url(#${pfx}-charcoal-rim)`}
          stroke="#1A191E"
          strokeWidth="0.7"
        />
        {/* Crisp upper rim top coping highlight */}
        <path
          d={rimPathAtOffset(-1.3)}
          fill="none"
          stroke="#5A5863"
          strokeWidth="1.15"
        />
        {/* Clean radial roof deck lip connecting upper deck top to charcoal outer rim */}
        <path
          d="M 61 86.5 Q 84 116.5, 132 143.5 Q 180 162.5, 228 143.5 Q 276 116.5, 299 86.5 L 296 81 Q 274 114, 228 142 Q 180 160, 132 142 Q 86 114, 64 81 Z"
          fill="#343238"
          stroke="#212026"
          strokeWidth="0.55"
        />
      </g>

      {/* ===================================================================
          7. PALM TREES, SHRUBS, PEDESTRIANS ON PLAZA & STREET VEHICLES
          =================================================================== */}
      {/* Rounded green bushes & palm trees lining the pale ivory exterior concourse plaza */}
      {renderBushCluster(42, 92, 0.88, 'b3-l1')}
      {renderBushCluster(58, 128, 0.86, 'b3-l2')}
      {renderBushCluster(104, 158, 0.84, 'b3-l3')}
      {renderBushCluster(318, 92, 0.88, 'b3-r1')}
      {renderBushCluster(302, 128, 0.86, 'b3-r2')}
      {renderBushCluster(256, 158, 0.84, 'b3-r3')}
      {renderBushCluster(180, 186, 0.88, 'b3-mid')}

      {renderPalmTree(30, 102, 0.92, -1, 'p3-l1')}
      {renderPalmTree(68, 136, 0.94, 1, 'p3-l2')}
      {renderPalmTree(116, 165, 0.9, -1, 'p3-l3')}
      {renderPalmTree(330, 102, 0.92, 1, 'p3-r1')}
      {renderPalmTree(292, 136, 0.94, -1, 'p3-r2')}
      {renderPalmTree(244, 165, 0.9, 1, 'p3-r3')}
      {renderPalmTree(156, 182, 0.86, -1, 'p3-m1')}
      {renderPalmTree(204, 182, 0.86, 1, 'p3-m2')}

      {/* Tiny pedestrians strolling around the exterior plaza toward the stadium entrances */}
      {[
        {x: 84, y: 138, shirt: '#EF4444'},
        {x: 91, y: 142, shirt: '#F8FAFC'},
        {x: 112, y: 152, shirt: '#3B82F6'},
        {x: 129, y: 164, shirt: '#DC2626'},
        {x: 138, y: 168, shirt: '#F59E0B'},
        {x: 147, y: 171, shirt: '#F8FAFC'},
        {x: 165, y: 177, shirt: '#DC2626'},
        {x: 173, y: 174, shirt: '#3B82F6'},
        {x: 186, y: 176, shirt: '#F8FAFC'},
        {x: 194, y: 173, shirt: '#DC2626'},
        {x: 213, y: 171, shirt: '#10B981'},
        {x: 224, y: 166, shirt: '#F59E0B'},
        {x: 233, y: 161, shirt: '#DC2626'},
        {x: 268, y: 143, shirt: '#3B82F6'},
        {x: 277, y: 137, shirt: '#F8FAFC'},
      ].map((ped, pi) => renderPedestrianL3L4(ped.x, ped.y, ped.shirt, `ped3-${pi}`))}

      {/* Isometric vehicles driving along all 4 surrounding city streets */}
      {streetVehicles.map((car, ci) => renderStreetVehicleL3L4(car, `car3-${ci}`))}

      {/* ===================================================================
          8. 8 TALL LATTICE-STEEL MULTI-BULB FLOODLIGHT TOWERS
          =================================================================== */}
      <g>
        {lightTowers.map((lt, idx) => renderLatticeLightTower(lt, idx))}
      </g>
    </svg>
  );
}
