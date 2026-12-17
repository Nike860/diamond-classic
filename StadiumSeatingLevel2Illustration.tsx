import React from 'react';
import {MAX_FACILITY_LEVEL} from '../../constants';
import {
  buildWallPaths,
  Point2D,
  quadBezierPoint,
  StadiumSeatingLevelProps,
  StreetVehicleSpec,
} from './shared';

// Level 2/6 (30,000 SEATS — Concrete Grandstand)
// Crisp sunlit isometric 3/4 overhead 2D vector illustration
export function StadiumSeatingLevel2Illustration({
  uid,
}: StadiumSeatingLevelProps) {
  const pfx = `cap-l2-${uid}`;

  // Helper: Sample exact point along the curved outer concrete grandstand rim
  // Left wing (t: 0..0.34), Center curve (t: 0.34..0.66), Right wing (t: 0.66..1)
  const sampleGrandstandRim = (t: number): Point2D => {
    if (t <= 0.34) {
      return quadBezierPoint(
        {x: 95, y: 107},
        {x: 118, y: 124},
        {x: 146, y: 140},
        t / 0.34,
      );
    }
    if (t <= 0.66) {
      return quadBezierPoint(
        {x: 146, y: 140},
        {x: 180, y: 154},
        {x: 214, y: 140},
        (t - 0.34) / 0.32,
      );
    }
    return quadBezierPoint(
      {x: 214, y: 140},
      {x: 246, y: 124},
      {x: 273, y: 101},
      (t - 0.66) / 0.34,
    );
  };

  // Helper: Isometric street vehicle (sedan or boxy van) aligned to 2:1 street axes
  // axis: 'ne' -> length along (2, -1); 'se' -> length along (2, 1)
  const renderStreetVehicle = (v: StreetVehicleSpec, idx: number) => {
    const lx = v.isVan ? 5.2 : 4.5;
    const ly = v.axis === 'ne' ? -(lx * 0.5) : lx * 0.5;
    const wx = 2.45;
    const wy = v.axis === 'ne' ? wx * 0.5 : -(wx * 0.5);
    const hBody = v.isVan ? 3.2 : 2.3;
    const hRoof = v.isVan ? 5.3 : 4.1;
    const cabBack = v.isVan ? -0.84 : -0.54;
    const cabFront = v.isVan ? 0.68 : 0.42;

    const p = (dl: number, dw: number, dz = 0) =>
      `${(v.x + dl * lx + dw * wx).toFixed(1)},${(v.y + dl * ly + dw * wy - dz).toFixed(1)}`;

    return (
      <g key={`car2-${idx}`}>
        {/* Ground contact shadow */}
        <polygon
          points={`${p(-1.05, -1.05, -0.5)} ${p(1.18, -0.95, -0.5)} ${p(1.18, 1.15, -0.5)} ${p(-0.95, 1.05, -0.5)}`}
          fill="#2B2623"
          opacity="0.45"
        />
        {/* Lower vehicle body side faces */}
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
        {/* Lower hood/trunk top */}
        <polygon
          points={`${p(-1, -1, hBody)} ${p(1, -1, hBody)} ${p(1, 1, hBody)} ${p(-1, 1, hBody)}`}
          fill={v.body}
          stroke={v.shade}
          strokeWidth="0.3"
        />
        {/* Cabin windshields & side windows */}
        <polygon
          points={`${p(cabBack, 0.86, hBody)} ${p(cabFront, 0.86, hBody)} ${p(cabFront - 0.1, 0.74, hRoof)} ${p(cabBack + 0.08, 0.74, hRoof)}`}
          fill="#263646"
        />
        <polygon
          points={`${p(cabFront, -0.86, hBody)} ${p(cabFront, 0.86, hBody)} ${p(cabFront - 0.1, 0.74, hRoof)} ${p(cabFront - 0.1, -0.74, hRoof)}`}
          fill="#354C61"
        />
        <polygon
          points={`${p(cabBack, -0.86, hBody)} ${p(cabFront, -0.86, hBody)} ${p(cabFront - 0.1, -0.74, hRoof)} ${p(cabBack + 0.08, -0.74, hRoof)}`}
          fill="#2F4457"
        />
        {/* Sunlit cabin roof */}
        <polygon
          points={`${p(cabBack + 0.08, -0.74, hRoof)} ${p(cabFront - 0.1, -0.74, hRoof)} ${p(cabFront - 0.1, 0.74, hRoof)} ${p(cabBack + 0.08, 0.74, hRoof)}`}
          fill={v.roof}
          stroke={v.shade}
          strokeWidth="0.26"
        />
      </g>
    );
  };

  // Isometric street vehicles on all 4 surrounding roads
  const streetVehicles: StreetVehicleSpec[] = [
    // Upper-left street (y = -0.5x + 84)
    {x: 24, y: 69, axis: 'ne', body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
    {x: 62, y: 56, axis: 'ne', body: '#5CA9DF', roof: '#8CC9F3', shade: '#3A79A8'},
    {x: 98, y: 31, axis: 'ne', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', isVan: true},
    {x: 134, y: 20, axis: 'ne', body: '#6D859B', roof: '#94AABF', shade: '#4A5F72'},
    // Upper-right street (y = 0.5x - 96)
    {x: 254, y: 27, axis: 'se', body: '#A4AEB8', roof: '#CCD4DC', shade: '#6F7A85'},
    {x: 312, y: 63, axis: 'se', body: '#D94545', roof: '#F16E6E', shade: '#9C2A2A'},
    // Lower-left street (y = 0.5x + 114)
    {x: 42, y: 131, axis: 'se', body: '#5EAADF', roof: '#8FC9F2', shade: '#3A7AA8'},
    {x: 102, y: 169, axis: 'se', body: '#8D959E', roof: '#B4BCC4', shade: '#606870'},
    // Lower-right street (y = -0.5x + 294)
    {x: 224, y: 185, axis: 'ne', body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
    {x: 262, y: 159, axis: 'ne', body: '#8C949C', roof: '#B3BAC2', shade: '#5F676F'},
    {x: 298, y: 148, axis: 'ne', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', isVan: true},
    {x: 332, y: 124, axis: 'ne', body: '#D94545', roof: '#F16E6E', shade: '#9C2A2A'},
  ];

  // Helper: Render a crisp sunlit isometric palm tree with curved brown trunk & radial fronds
  const renderPalmTree = (
    x: number,
    y: number,
    scale = 1,
    leanDir: -1 | 1 = 1,
    key: string,
  ) => {
    const h = 15.5 * scale;
    const tx = x + leanDir * 2.2 * scale;
    const ty = y - h;
    const cx = x + leanDir * 1.4 * scale;
    const cy = y - h * 0.52;
    const fronds = [
      {dx: -8.2, dy: -2.4, cpx: -4.2, cpy: -4.8, shade: '#4D911B'},
      {dx: 8.4, dy: -2.0, cpx: 4.5, cpy: -4.6, shade: '#4D911B'},
      {dx: -6.8, dy: 3.4, cpx: -4.6, cpy: -0.6, shade: '#5EA421'},
      {dx: 7.0, dy: 3.5, cpx: 4.8, cpy: -0.4, shade: '#5EA421'},
      {dx: -4.2, dy: -6.4, cpx: -3.2, cpy: -4.4, shade: '#74BC28'},
      {dx: 4.5, dy: -6.1, cpx: 3.2, cpy: -4.2, shade: '#74BC28'},
      {dx: 0.3, dy: 5.2, cpx: 0.2, cpy: 1.8, shade: '#82C830'},
    ];
    return (
      <g key={key}>
        {/* Soft cast ground shadow */}
        <ellipse
          cx={x + 4.8 * scale}
          cy={y + 1.1 * scale}
          rx={5.8 * scale}
          ry={2.2 * scale}
          fill="#4A553E"
          opacity="0.24"
        />
        {/* Slender curved brown trunk */}
        <path
          d={`M ${x} ${y} Q ${cx} ${cy}, ${tx} ${ty}`}
          fill="none"
          stroke="#7A4F2F"
          strokeWidth={2.05 * scale}
          strokeLinecap="round"
        />
        <path
          d={`M ${x - 0.35 * scale} ${y - 0.5 * scale} Q ${cx - 0.35 * scale} ${cy}, ${tx - 0.3 * scale} ${ty}`}
          fill="none"
          stroke="#A6744C"
          strokeWidth={0.75 * scale}
          strokeLinecap="round"
        />
        {/* Layered arching radial palm fronds */}
        {fronds.map((f, fi) => (
          <path
            key={fi}
            d={`M ${tx} ${ty} Q ${tx + f.cpx * scale} ${ty + f.cpy * scale}, ${tx + f.dx * scale} ${ty + f.dy * scale}`}
            fill="none"
            stroke={f.shade}
            strokeWidth={2.05 * scale}
            strokeLinecap="round"
          />
        ))}
        {/* Bright sunlit crown tuft */}
        <circle cx={tx} cy={ty - 0.4 * scale} r={1.8 * scale} fill="#8FD638" />
      </g>
    );
  };

  // Helper: Rounded green bush cluster with soft ground shadow
  const renderBushCluster = (
    x: number,
    y: number,
    scale = 1,
    key: string,
  ) => (
    <g key={key}>
      <ellipse
        cx={x + 1.8 * scale}
        cy={y + 1.4 * scale}
        rx={6.2 * scale}
        ry={2.7 * scale}
        fill="#445633"
        opacity="0.24"
      />
      <circle cx={x - 3.2 * scale} cy={y} r={3.4 * scale} fill="#508F1A" />
      <circle cx={x + 3.0 * scale} cy={y + 0.3 * scale} r={3.2 * scale} fill="#508F1A" />
      <circle cx={x} cy={y - 1.5 * scale} r={4.0 * scale} fill="#6AB022" />
      <circle cx={x - 1.3 * scale} cy={y - 2.3 * scale} r={2.2 * scale} fill="#84CA30" />
    </g>
  );

  // Helper: Tiny stylized pedestrian walking across the entrance plaza
  const renderPedestrian = (
    x: number,
    y: number,
    shirt: string,
    key: string,
  ) => (
    <g key={key}>
      <ellipse cx={x + 1.1} cy={y + 0.5} rx="1.6" ry="0.7" fill="#5A5851" opacity="0.32" />
      <line x1={x - 0.45} y1={y - 1.2} x2={x - 0.65} y2={y + 0.4} stroke="#334155" strokeWidth="0.65" />
      <line x1={x + 0.45} y1={y - 1.2} x2={x + 0.65} y2={y + 0.4} stroke="#334155" strokeWidth="0.65" />
      <rect x={x - 1.05} y={y - 3.3} width="2.1" height="2.3" rx="0.7" fill={shirt} />
      <circle cx={x} cy={y - 4.1} r="0.95" fill="#F2C8A2" stroke="#475569" strokeWidth="0.25" />
    </g>
  );

  // Outfield solid dark-green wall polygon nodes (LF -> LCF -> CF -> RCF -> RF)
  const wallNodes: Point2D[] = [
    {x: 88, y: 72},
    {x: 106, y: 56},
    {x: 126, y: 42},
    {x: 153, y: 34},
    {x: 180, y: 29},
    {x: 207, y: 34},
    {x: 234, y: 42},
    {x: 254, y: 56},
    {x: 272, y: 72},
  ];
  const wallH = 6.8;
  const {wallBasePath, wallTopPath, wallBandPath} = buildWallPaths(
    wallNodes,
    wallH,
  );

  // 6 tall light-gray steel floodlight towers (4 outfield + 1st-base roof + 3rd-base flank)
  const lightTowers: Array<{
    x: number;
    y: number;
    h: number;
    angle: number;
    shadowDx: number;
    shadowDy: number;
    onRoof?: boolean;
  }> = [
    {x: 74, y: 72, h: 38, angle: 22, shadowDx: 18, shadowDy: 6.5},
    {x: 124, y: 41, h: 30, angle: 12, shadowDx: 14, shadowDy: 5.5},
    {x: 261, y: 51, h: 34, angle: -18, shadowDx: 16, shadowDy: 6},
    {x: 284, y: 76, h: 36, angle: -24, shadowDx: 17, shadowDy: 6.5},
    {x: 244, y: 112, h: 34, angle: -22, shadowDx: 14, shadowDy: 5, onRoof: true},
    {x: 98, y: 109, h: 34, angle: 20, shadowDx: 15, shadowDy: 5.5, onRoof: true},
  ];

  // Evenly spaced concrete colonnade pillar parametric stops around the foreground facade
  const colonnadeStops = Array.from({length: 15}, (_, i) => 0.03 + (i / 14) * 0.94);

  // Outer grandstand rim points for smooth colonnade wall & fascia construction
  const rimSamples = Array.from({length: 25}, (_, i) =>
    sampleGrandstandRim(i / 24),
  );
  const rimPathAtOffset = (dy: number) =>
    rimSamples
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${(pt.y + dy).toFixed(1)}`)
      .join(' ');
  const rimBandPath = (dyTop: number, dyBot: number) =>
    `${rimPathAtOffset(dyTop)} ${[...rimSamples]
      .reverse()
      .map((pt) => `L ${pt.x.toFixed(1)} ${(pt.y + dyBot).toFixed(1)}`)
      .join(' ')} Z`;

  // Press box perched atop the 3rd-base side of the concrete grandstand roof
  // Centered at (142, 124), aligned cleanly to 3B axis u=(1, 0.5) & depth v=(-1, 0.5)
  const pbPoint = (u: number, v: number, z = 0) =>
    `${(142 + u * 1 + v * -1).toFixed(1)},${(124 + u * 0.5 + v * 0.5 - z).toFixed(1)}`;

  return (
    <svg
      viewBox="0 0 360 202"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full block"
      role="img"
      aria-label={`Stadium Seating capacity illustration level 2 of ${MAX_FACILITY_LEVEL}`}>
      <defs>
        {/* Sunlit daylight spring-green park lawn */}
        <linearGradient id={`${pfx}-lawn`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#9CD02C" />
          <stop offset="52%" stopColor="#95C927" />
          <stop offset="100%" stopColor="#86BC20" />
        </linearGradient>

        {/* Warm taupe-gray city street asphalt */}
        <linearGradient id={`${pfx}-asphalt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6D615B" />
          <stop offset="55%" stopColor="#665A54" />
          <stop offset="100%" stopColor="#5B514C" />
        </linearGradient>

        {/* Pale ivory/concrete entrance plaza */}
        <linearGradient id={`${pfx}-plaza`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#EFECE4" />
          <stop offset="55%" stopColor="#E7E3DA" />
          <stop offset="100%" stopColor="#DCD7CC" />
        </linearGradient>

        {/* Warm tan outfield warning track & infield dirt */}
        <linearGradient id={`${pfx}-track`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#DD9A57" />
          <stop offset="100%" stopColor="#CD8848" />
        </linearGradient>
        <linearGradient id={`${pfx}-infield-dirt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E5A25E" />
          <stop offset="60%" stopColor="#DF9855" />
          <stop offset="100%" stopColor="#CE8747" />
        </linearGradient>

        {/* Pale concrete grandstand roof deck */}
        <linearGradient id={`${pfx}-roof`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ECE8DF" />
          <stop offset="52%" stopColor="#DFDBD1" />
          <stop offset="100%" stopColor="#CCC7BC" />
        </linearGradient>

        {/* Shaded concrete outer fascia */}
        <linearGradient id={`${pfx}-fascia`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#C4BFB5" />
          <stop offset="55%" stopColor="#B6B1A7" />
          <stop offset="100%" stopColor="#9B968D" />
        </linearGradient>

        {/* Multi-bulb daytime floodlight bloom */}
        <radialGradient id={`${pfx}-bulb-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="48%" stopColor="#FEF3C7" stopOpacity="0.46" />
          <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
        </radialGradient>

        {/* Clip paths for crisp alternating vertical mowed grass stripes */}
        <clipPath id={`${pfx}-outfield-clip`}>
          <polygon points="180,115 95,73 129,47 180,35 231,47 265,73" />
        </clipPath>
        <clipPath id={`${pfx}-inner-infield-clip`}>
          <polygon points="180,112 153,100.5 180,89 207,100.5" />
        </clipPath>
      </defs>

      {/* ===================================================================
          1. SUNLIT PARK LAWN & ISOMETRIC CITY STREET GRID WITH SIDEWALKS
          =================================================================== */}
      <rect x="0" y="0" width="360" height="202" fill={`url(#${pfx}-lawn)`} />
      {/* Subtle sunlit morning sheen on upper-left lawn */}
      <polygon
        points="0,0 185,0 65,202 0,202"
        fill="#B6E443"
        opacity="0.16"
      />

      {/* Pale stone outer & inner sidewalks bordering all 4 diagonal isometric streets */}
      <g>
        {/* Upper-left street sidewalk band (y = -0.5x + 84, ±12px) */}
        <polygon points="0,72 144,0 192,0 0,96" fill="#E2DED6" />
        {/* Upper-right street sidewalk band (y = 0.5x - 96, ±12px) */}
        <polygon points="168,0 216,0 360,72 360,96" fill="#E2DED6" />
        {/* Lower-left street sidewalk band (y = 0.5x + 114, ±12px) */}
        <polygon points="0,102 200,202 152,202 0,126" fill="#E2DED6" />
        {/* Lower-right street sidewalk band (y = -0.5x + 294, ±12px) */}
        <polygon points="360,102 160,202 208,202 360,126" fill="#E2DED6" />

        {/* Subtle curb lines where sidewalks meet the green lawn */}
        <line x1="0" y1="72" x2="144" y2="0" stroke="#B4B89B" strokeWidth="0.8" />
        <line x1="216" y1="0" x2="360" y2="72" stroke="#B4B89B" strokeWidth="0.8" />
        <line x1="0" y1="126" x2="152" y2="202" stroke="#B4B89B" strokeWidth="0.8" />
        <line x1="208" y1="202" x2="360" y2="126" stroke="#B4B89B" strokeWidth="0.8" />

        {/* Warm taupe-gray isometric asphalt streets (±8.5px around each centerline) */}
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

        {/* Crisp crosswalk stripes near bottom-center & top-center street approaches */}
        {[0, 1, 2].map((ci) => (
          <g key={`cw-${ci}`} opacity="0.65">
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
          2. BALLPARK BLOCK: WIDE PAVED ENTRANCE PLAZA & LANDSCAPED GREENS
          =================================================================== */}
      {/* Wide pale ivory/concrete entrance plaza spanning the ballpark diamond block */}
      <polygon
        points="180,6 356,94 356,104 180,192 4,104 4,94"
        fill={`url(#${pfx}-plaza)`}
        stroke="#C5C0B5"
        strokeWidth="0.9"
      />

      {/* Subtle architectural concrete paving joints across the lower entrance plaza */}
      <g stroke="#CFCAC0" strokeWidth="0.55" opacity="0.7">
        <line x1="180" y1="158" x2="180" y2="191" />
        <line x1="142" y1="150" x2="112" y2="165" />
        <line x1="218" y1="150" x2="248" y2="165" />
        <line x1="88" y1="126" x2="54" y2="128" />
        <line x1="272" y1="126" x2="306" y2="128" />
        <path
          d="M 74 128 Q 124 166, 180 176 Q 236 166, 286 128"
          fill="none"
          stroke="#D3CEC4"
          strokeWidth="0.7"
        />
      </g>

      {/* Crisp green landscaped triangle behind center field & sloping green outfield berm */}
      <path
        d="M 180 7 L 296 65 L 278 86 L 236 46 L 180 32 L 124 46 L 82 86 L 64 65 Z"
        fill="#89BF22"
        stroke="#78AD1C"
        strokeWidth="0.75"
      />
      {/* Sloping shaded green grass berm rising directly behind center & right-center outfield wall */}
      <path
        d="M 116 45 Q 148 25, 180 20 Q 218 24, 256 47 L 276 70 L 268 74 L 234 42 L 180 29 L 126 42 L 92 74 Z"
        fill="#66A61F"
        stroke="#579019"
        strokeWidth="0.65"
      />
      <path
        d="M 180 21 Q 214 25, 252 47 L 234 42 L 180 29 Z"
        fill="#76B828"
        opacity="0.7"
      />

      {/* Crisp green landscaped planter strips along lower plaza corners & foreground median */}
      <polygon
        points="180,178 197,183 180,191 163,183"
        fill="#7CB822"
        stroke="#C5C0B5"
        strokeWidth="0.8"
      />
      <polygon
        points="12,99 58,76 70,84 26,107"
        fill="#85BC24"
        stroke="#C7C2B7"
        strokeWidth="0.65"
      />
      <polygon
        points="348,99 302,76 290,84 334,107"
        fill="#85BC24"
        stroke="#C7C2B7"
        strokeWidth="0.65"
      />

      {/* ===================================================================
          3. ISOMETRIC STRIPED BASEBALL FIELD & SOLID DARK-GREEN OUTFIELD WALL
          =================================================================== */}
      {/* Warm tan outfield warning track base */}
      <polygon
        points="180,120 88,72 126,42 180,29 234,42 272,72"
        fill={`url(#${pfx}-track)`}
      />

      {/* Outfield grass with alternating vertical mowed stripes */}
      <g clipPath={`url(#${pfx}-outfield-clip)`}>
        <rect x="88" y="31" width="184" height="90" fill="#59A626" />
        {Array.from({length: 14}).map((_, idx) => (
          <rect
            key={`of2-stripe-${idx}`}
            x={87 + idx * 14}
            y="31"
            width="7"
            height="90"
            fill="#4B931E"
          />
        ))}
      </g>

      {/* Smooth warm tan dirt infield arc + circular home-plate cutout */}
      <path
        d="M 180 120 L 130 95 Q 150 74, 180 71 Q 210 74, 230 95 Z"
        fill={`url(#${pfx}-infield-dirt)`}
      />
      <ellipse
        cx="180"
        cy="118.5"
        rx="12.5"
        ry="6.8"
        fill={`url(#${pfx}-infield-dirt)`}
      />

      {/* Inner infield green diamond with matching vertical mowed stripes */}
      <g clipPath={`url(#${pfx}-inner-infield-clip)`}>
        <rect x="148" y="86" width="64" height="30" fill="#59A626" />
        {Array.from({length: 6}).map((_, idx) => (
          <rect
            key={`if2-stripe-${idx}`}
            x={143 + idx * 14}
            y="86"
            width="7"
            height="30"
            fill="#4B931E"
          />
        ))}
      </g>

      {/* Pitcher's mound & white pitching rubber */}
      <ellipse cx="180" cy="100.5" rx="6.6" ry="3.8" fill="#DF9855" />
      <ellipse
        cx="179.3"
        cy="100"
        rx="4.6"
        ry="2.5"
        fill="#E9AC6E"
        opacity="0.7"
      />
      <rect x="177.9" y="99.8" width="4.2" height="1.25" rx="0.25" fill="#FFFFFF" />

      {/* Crisp white foul lines down 3B & 1B sides */}
      <line
        x1="180"
        y1="118"
        x2="88"
        y2="72"
        stroke="#FFFFFF"
        strokeWidth="1.2"
        opacity="0.96"
      />
      <line
        x1="180"
        y1="118"
        x2="272"
        y2="72"
        stroke="#FFFFFF"
        strokeWidth="1.2"
        opacity="0.96"
      />

      {/* Crisp white 1st, 2nd & 3rd base bags */}
      {[
        {x: 146, y: 100.5}, // 3B
        {x: 180, y: 83.5}, // 2B
        {x: 214, y: 100.5}, // 1B
      ].map((b, i) => (
        <polygon
          key={`b2-${i}`}
          points={`${b.x},${b.y - 1.75} ${b.x + 3.2},${b.y} ${b.x},${b.y + 1.75} ${b.x - 3.2},${b.y}`}
          fill="#FFFFFF"
          stroke="#B5753C"
          strokeWidth="0.4"
        />
      ))}

      {/* Crisp white home plate & batter's boxes */}
      <rect
        x="174.2"
        y="116.7"
        width="2.9"
        height="2.9"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.5"
        opacity="0.74"
      />
      <rect
        x="182.9"
        y="116.7"
        width="2.9"
        height="2.9"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.5"
        opacity="0.74"
      />
      <polygon
        points="178.2,116.9 181.8,116.9 182,118.4 180,119.8 178,118.4"
        fill="#FFFFFF"
        stroke="#B5753C"
        strokeWidth="0.38"
      />

      {/* Solid Dark-Green Outfield Wall with Top Coping Trim & Yellow Foul Poles */}
      <g>
        {/* Subtle cast shadow along inner warning track */}
        <path
          d={wallBasePath}
          fill="none"
          stroke="#6A4926"
          strokeWidth="3.2"
          opacity="0.28"
          transform="translate(1.4, 1.4)"
        />
        {/* Solid dark-green outfield wall face */}
        <path
          d={wallBandPath}
          fill="#1F6B4E"
          stroke="#154B36"
          strokeWidth="0.75"
        />
        {/* Shaded right-field half of outfield wall for sunlit depth */}
        <path
          d="M 180 29 L 207 34 L 234 42 L 254 56 L 272 72 L 272 65.2 L 254 49.2 L 234 35.2 L 207 27.2 L 180 22.2 Z"
          fill="#17553E"
        />
        {/* Crisp wall panel seam lines */}
        {wallNodes.slice(1, -1).map((pt, i) => (
          <line
            key={`ws-${i}`}
            x1={pt.x}
            y1={pt.y}
            x2={pt.x}
            y2={pt.y - wallH}
            stroke="#134532"
            strokeWidth="0.65"
            opacity="0.75"
          />
        ))}
        {/* Crisp light-green/yellow home-run top coping trim */}
        <path
          d={wallTopPath}
          fill="none"
          stroke="#D7E69C"
          strokeWidth="1.25"
        />
        {/* Bright Yellow Foul Poles at LF & RF corners */}
        {[
          {x: 88, y: 72, side: 1},
          {x: 272, y: 72, side: -1},
        ].map((fp, i) => (
          <g key={`fpole-${i}`}>
            <line
              x1={fp.x}
              y1={fp.y - 5}
              x2={fp.x}
              y2={fp.y - 25}
              stroke="#CA8A04"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <line
              x1={fp.x - 0.3}
              y1={fp.y - 5}
              x2={fp.x - 0.3}
              y2={fp.y - 25}
              stroke="#FDE047"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
            <rect
              x={fp.side > 0 ? fp.x : fp.x - 2.2}
              y={fp.y - 23}
              width="2.2"
              height="10.5"
              fill="#FACC15"
              opacity="0.82"
            />
          </g>
        ))}
      </g>

      {/* ===================================================================
          4. CLASSIC DARK-GREEN OUTFIELD SCOREBOARD (RIGHT-CENTER FIELD)
          =================================================================== */}
      <g>
        {/* Ground shadow on sloping green outfield berm */}
        <polygon
          points="210,36 244,47 254,44 220,33"
          fill="#2D4A15"
          opacity="0.32"
        />
        {/* Two sturdy dark steel support legs */}
        <rect x="215" y="25" width="3.2" height="14" fill="#23322C" stroke="#141F1B" strokeWidth="0.45" />
        <rect x="237" y="32" width="3.2" height="14" fill="#23322C" stroke="#141F1B" strokeWidth="0.45" />
        <line x1="218" y1="31" x2="237" y2="38" stroke="#31453D" strokeWidth="0.85" />
        {/* Isometric angled classic dark-green scoreboard cabinet facing home plate */}
        {/* Back/side 3D housing thickness */}
        <polygon
          points="207,11 247,24 249,23 209,10"
          fill="#374D43"
        />
        <polygon
          points="247,24 249,23 249,39 247,40"
          fill="#182620"
        />
        {/* Main dark forest-charcoal scoreboard front face */}
        <polygon
          points="207,11 247,24 247,40 207,27"
          fill="#1F3029"
          stroke="#465D53"
          strokeWidth="0.75"
        />
        {/* Central black display screen */}
        <polygon
          points="217.5,16.2 236.5,22.4 236.5,34.4 217.5,28.2"
          fill="#0E1512"
          stroke="#364A41"
          strokeWidth="0.55"
        />
        {/* Left & Right side stat columns */}
        <polygon
          points="209.2,13.6 215.8,15.7 215.8,27.6 209.2,25.5"
          fill="#15221D"
          stroke="#31443C"
          strokeWidth="0.45"
        />
        <polygon
          points="238.2,23.0 244.8,25.2 244.8,37.0 238.2,34.8"
          fill="#15221D"
          stroke="#31443C"
          strokeWidth="0.45"
        />
        {/* Crisp miniature line-score & stat column readout marks */}
        {[0, 1, 2].map((ri) => {
          const dy = ri * 3.1;
          return (
            <g key={`sb-row-${ri}`}>
              <line
                x1="219.2"
                y1={19.4 + dy}
                x2="234.6"
                y2={24.4 + dy}
                stroke={ri === 0 ? '#FDE68A' : '#E2E8F0'}
                strokeWidth="0.95"
                strokeDasharray="2.2 1.4"
                opacity="0.88"
              />
              <line
                x1="210.4"
                y1={16.5 + dy}
                x2="214.6"
                y2={17.9 + dy}
                stroke="#94A3B8"
                strokeWidth="0.75"
                opacity="0.75"
              />
              <line
                x1="239.4"
                y1={25.9 + dy}
                x2="243.6"
                y2={27.3 + dy}
                stroke="#94A3B8"
                strokeWidth="0.75"
                opacity="0.75"
              />
            </g>
          );
        })}
        {/* Small white arched header cap perched cleanly on top center */}
        <path
          d="M 218.5 14.5 Q 227 9.2, 236 20.2 L 236 20.8 L 218.5 15.1 Z"
          fill="#F2F0EA"
          stroke="#B7B3AA"
          strokeWidth="0.65"
        />
        <line
          x1="222"
          y1="14.2"
          x2="232.5"
          y2="17.6"
          stroke="#283A32"
          strokeWidth="0.8"
          opacity="0.72"
        />
      </g>

      {/* ===================================================================
          5. CURVED LEFT-FIELD CONCRETE BLEACHERS & PERMANENT SINGLE-DECK
             CONCRETE WRAPAROUND GRANDSTAND, COLONNADE & PITCHED PRESS BOX
          =================================================================== */}
      {/* 5A. Stepped Curved Concrete Seating Bleachers along Left-Field / 3rd-Base Side */}
      <g>
        {/* Ground shadow cast onto pale plaza */}
        <polygon
          points="72,92 104,116 112,113 80,89"
          fill="#8F8B81"
          opacity="0.34"
        />
        {/* Exterior concrete back retaining wall of left-field bleacher section */}
        <path
          d="M 74 82 Q 86 96, 102 107 L 102 115 Q 86 104, 74 90 Z"
          fill="#BCB7AD"
          stroke="#8D8980"
          strokeWidth="0.7"
        />
        {/* Concrete end cap near LF corner */}
        <polygon
          points="74,82 88,75 88,82 74,90"
          fill="#A9A49A"
          stroke="#837F77"
          strokeWidth="0.65"
        />
        {/* Stepped concrete seating bowl base (extending from LF corner to roofed grandstand) */}
        <path
          d="M 88 75 L 116 95 L 102 107 Q 86 96, 74 82 Z"
          fill="#CEC9BF"
          stroke="#8D8980"
          strokeWidth="0.7"
        />
        {/* Alternating light concrete seating rows & darker risers */}
        {[0.18, 0.36, 0.54, 0.72, 0.88].map((f, i) => {
          const x0 = 88 - 14 * f;
          const y0 = 75 + 7 * f;
          const x1 = 116 - 14 * f;
          const y1 = 95 + 12 * f;
          return (
            <line
              key={`lfb-${i}`}
              x1={x0}
              y1={y0}
              x2={x1}
              y2={y1}
              stroke="#827F7A"
              strokeWidth="0.95"
            />
          );
        })}
        {/* Crisp white radial aisle stairs on left-field bleachers */}
        <line x1="94" y1="80" x2="80.5" y2="89.5" stroke="#F4F2EC" strokeWidth="1.5" />
        <line x1="108" y1="89.5" x2="94.5" y2="100.5" stroke="#F4F2EC" strokeWidth="1.5" />
        {/* Recessed dark concrete tunnel portal mid-section */}
        <polygon
          points="90,89 96,93.2 94.5,96.5 88.5,92.2"
          fill="#2B3238"
          stroke="#75736E"
          strokeWidth="0.55"
        />
      </g>

      {/* 5B. Low Infield Concrete Seating Bowl Visible Under the Roof Overhang */}
      <g>
        {/* Infield seating bowl stepped floor */}
        <path
          d="M 112 94 L 164 120 Q 180 127, 196 120 L 258 87 L 266 96 L 200 131 Q 180 140, 160 131 L 104 103 Z"
          fill="#C9C4BA"
          stroke="#85817B"
          strokeWidth="0.65"
        />
        {/* Stepped seating row risers */}
        <path
          d="M 110 97 L 162 123 Q 180 131, 198 123 L 260 90"
          fill="none"
          stroke="#827F7A"
          strokeWidth="0.95"
        />
        <path
          d="M 108 100 L 161 126.5 Q 180 134.5, 199 126.5 L 262 93"
          fill="none"
          stroke="#726F6A"
          strokeWidth="0.95"
        />
        {/* Crisp white stair aisles peeking out beneath the roof */}
        {[
          {x1: 128, y1: 102, x2: 122, y2: 109},
          {x1: 148, y1: 112, x2: 143, y2: 119},
          {x1: 180, y1: 124, x2: 180, y2: 132},
          {x1: 212, y1: 112, x2: 217, y2: 119},
          {x1: 236, y1: 99, x2: 242, y2: 106},
        ].map((st, si) => (
          <line
            key={`ias-${si}`}
            x1={st.x1}
            y1={st.y1}
            x2={st.x2}
            y2={st.y2}
            stroke="#F4F2EC"
            strokeWidth="1.2"
          />
        ))}
        {/* Dark-green padded low field retaining wall + pale coping */}
        <path
          d="M 112 94 L 164 120 Q 180 127, 196 120 L 258 87"
          fill="none"
          stroke="#1D6248"
          strokeWidth="2.1"
        />
        {/* Compact concrete dugout roofs down 3B & 1B lines */}
        <polygon
          points="132,101 151,110.5 148.5,113.5 129.5,104"
          fill="#CFCAC0"
          stroke="#7F7B74"
          strokeWidth="0.55"
        />
        <polygon
          points="228,101 209,110.5 211.5,113.5 230.5,104"
          fill="#CFCAC0"
          stroke="#7F7B74"
          strokeWidth="0.55"
        />
        {/* Dark cast shadow directly under the cantilevered grandstand roof overhang */}
        <path
          d="M 110 97 L 158 121 Q 180 131, 202 121 L 259 91 L 263 97 L 201 129 Q 180 138, 159 129 L 106 103 Z"
          fill="#222930"
          opacity="0.48"
        />
      </g>

      {/* 5C. Permanent Concrete Wraparound Grandstand Exterior Colonnade & Roof */}
      <g>
        {/* Ground shadow cast by grandstand facade & colonnade onto pale entrance plaza */}
        <path
          d={rimBandPath(16, 22.5)}
          fill="#8E8A80"
          opacity="0.35"
          transform="translate(3, 1.5)"
        />

        {/* Dark recessed lower concourse wall wrapping behind the colonnade pillars */}
        <path
          d={rimBandPath(4.2, 16.8)}
          fill="#2E353B"
          stroke="#21272C"
          strokeWidth="0.65"
        />
        {/* Deeper inner concourse shadow band right below roof fascia */}
        <path
          d={rimBandPath(4.2, 8.2)}
          fill="#1D2328"
          opacity="0.72"
        />
        {/* Subtle warm-lit entrance portal bays recessed between pillars */}
        {colonnadeStops.slice(0, -1).map((t0, bi) => {
          const tMid = (t0 + colonnadeStops[bi + 1]) * 0.5;
          const p = sampleGrandstandRim(tMid);
          return (
            <rect
              key={`gate-${bi}`}
              x={p.x - 2.3}
              y={p.y + 9.2}
              width="4.6"
              height="7.2"
              rx="0.6"
              fill="#1E2429"
              stroke="#485159"
              strokeWidth="0.45"
            />
          );
        })}

        {/* Evenly spaced vertical concrete colonnade pillars marching around the entire curve */}
        {colonnadeStops.map((t, pi) => {
          const p = sampleGrandstandRim(t);
          const pyTop = p.y + 4.1;
          const pyBot = p.y + 16.9;
          return (
            <g key={`pil-${pi}`}>
              {/* Subtle pillar shadow on plaza floor */}
              <polygon
                points={`${p.x - 1.4},${pyBot} ${p.x + 1.6},${pyBot} ${p.x + 4.5},${pyBot + 2.4} ${p.x + 1.4},${pyBot + 2.4}`}
                fill="#7D7970"
                opacity="0.34"
              />
              {/* Lit concrete left face */}
              <rect
                x={p.x - 1.65}
                y={pyTop}
                width="1.8"
                height={pyBot - pyTop}
                fill="#E3DFD6"
              />
              {/* Shaded concrete right face */}
              <rect
                x={p.x + 0.15}
                y={pyTop}
                width="1.45"
                height={pyBot - pyTop}
                fill="#A7A298"
              />
              {/* Crisp base plinth line */}
              <line
                x1={p.x - 1.75}
                y1={pyBot}
                x2={p.x + 1.7}
                y2={pyBot}
                stroke="#76726A"
                strokeWidth="0.65"
              />
            </g>
          );
        })}

        {/* Shaded concrete outer fascia band running along the roof edge */}
        <path
          d={rimBandPath(0, 4.5)}
          fill={`url(#${pfx}-fascia)`}
          stroke="#89847B"
          strokeWidth="0.65"
        />

        {/* Pale concrete wraparound roof deck (3rd base -> home plate -> 1st base) */}
        <path
          d="M 110 96 L 158 120 Q 180 130, 202 120 L 259 90 L 273 101 Q 246 124, 214 140 Q 180 154, 146 140 Q 118 124, 95 107 Z"
          fill={`url(#${pfx}-roof)`}
          stroke="#9B968C"
          strokeWidth="0.85"
        />
        {/* Clean sunlit inner bevel & outer parapet trim on concrete roof deck */}
        <path
          d="M 110.5 96.5 L 158 120.5 Q 180 130.5, 202 120.5 L 258.5 90.5"
          fill="none"
          stroke="#F5F3ED"
          strokeWidth="1.05"
          opacity="0.9"
        />
        <path
          d={rimPathAtOffset(-0.4)}
          fill="none"
          stroke="#F1EFE9"
          strokeWidth="0.9"
          opacity="0.85"
        />
        {/* Crisp radial architectural roof expansion joints */}
        {[0.14, 0.28, 0.42, 0.5, 0.58, 0.72, 0.86].map((t, ji) => {
          const outer = sampleGrandstandRim(t);
          // Project radially inward toward home plate (180, 114) by ~16px
          const dx = 180 - outer.x;
          const dy = 112 - outer.y;
          const len = Math.hypot(dx, dy) || 1;
          const ix = outer.x + (dx / len) * 16.5;
          const iy = outer.y + (dy / len) * 16.5;
          return (
            <line
              key={`rjoint-${ji}`}
              x1={outer.x}
              y1={outer.y}
              x2={ix}
              y2={iy}
              stroke="#C0BBB0"
              strokeWidth="0.6"
              opacity="0.75"
            />
          );
        })}

        {/* 5D. Small Pitched-Roof Press Box Perched Atop 3rd-Base Side of Grandstand Roof */}
        <g>
          {/* Cast shadow on pale concrete roof deck */}
          <polygon
            points={`${pbPoint(-13, -4.5, 0)} ${pbPoint(15, -4.5, 0)} ${pbPoint(15, 7.5, 0)} ${pbPoint(-11, 7.5, 0)}`}
            fill="#8E8A80"
            opacity="0.38"
          />
          {/* Shaded outer wall facing lower-left plaza */}
          <polygon
            points={`${pbPoint(-12, 4.5, 0)} ${pbPoint(12, 4.5, 0)} ${pbPoint(12, 4.5, 6.2)} ${pbPoint(-12, 4.5, 6.2)}`}
            fill="#C7C2B8"
            stroke="#8B867D"
            strokeWidth="0.55"
          />
          {/* Front-right gable end wall */}
          <polygon
            points={`${pbPoint(12, -4.5, 0)} ${pbPoint(12, 4.5, 0)} ${pbPoint(12, 4.5, 6.2)} ${pbPoint(12, 0, 9.8)} ${pbPoint(12, -4.5, 6.2)}`}
            fill="#ABA69D"
            stroke="#7B776F"
            strokeWidth="0.55"
          />
          {/* Field-facing wall with dark horizontal viewing glass windows */}
          <polygon
            points={`${pbPoint(-12, -4.5, 0)} ${pbPoint(12, -4.5, 0)} ${pbPoint(12, -4.5, 6.2)} ${pbPoint(-12, -4.5, 6.2)}`}
            fill="#DDD8CE"
            stroke="#8B867D"
            strokeWidth="0.55"
          />
          {/* Dark horizontal viewing windows + vertical mullions */}
          <polygon
            points={`${pbPoint(-10.2, -4.6, 2.2)} ${pbPoint(10.2, -4.6, 2.2)} ${pbPoint(10.2, -4.6, 5.2)} ${pbPoint(-10.2, -4.6, 5.2)}`}
            fill="#1F2E3B"
          />
          <polygon
            points={`${pbPoint(-9.8, -4.65, 3.8)} ${pbPoint(9.8, -4.65, 3.8)} ${pbPoint(9.8, -4.65, 4.9)} ${pbPoint(-9.8, -4.65, 4.9)}`}
            fill="#56768E"
            opacity="0.52"
          />
          {/* Small viewing window on outer fascia wall too for crisp detail */}
          <polygon
            points={`${pbPoint(-8.5, 4.6, 2.6)} ${pbPoint(8.5, 4.6, 2.6)} ${pbPoint(8.5, 4.6, 4.8)} ${pbPoint(-8.5, 4.6, 4.8)}`}
            fill="#2B3C4B"
          />
          {/* Sloped corrugated gray gable roof (sunlit back-left slope & shaded front slope) */}
          <polygon
            points={`${pbPoint(-13.2, -5.4, 5.8)} ${pbPoint(13.2, -5.4, 5.8)} ${pbPoint(13.2, 0, 10.1)} ${pbPoint(-13.2, 0, 10.1)}`}
            fill="#B7BDC1"
            stroke="#7B8287"
            strokeWidth="0.55"
          />
          <polygon
            points={`${pbPoint(-13.2, 5.4, 5.8)} ${pbPoint(13.2, 5.4, 5.8)} ${pbPoint(13.2, 0, 10.1)} ${pbPoint(-13.2, 0, 10.1)}`}
            fill="#939BA0"
            stroke="#6C7378"
            strokeWidth="0.55"
          />
          {/* Subtle corrugated roof seam lines & bright ridge cap */}
          {[-9, -4.5, 0, 4.5, 9].map((uPos, ri) => (
            <line
              key={`pbr-${ri}`}
              x1={142 + uPos}
              y1={124 + uPos * 0.5 - 10.1}
              x2={142 + uPos - 5.2}
              y2={124 + uPos * 0.5 + 2.6 - 5.9}
              stroke="#7A8288"
              strokeWidth="0.45"
              opacity="0.65"
            />
          ))}
          <line
            x1={142 - 13.2}
            y1={124 - 6.6 - 10.1}
            x2={142 + 13.2}
            y2={124 + 6.6 - 10.1}
            stroke="#E2E7EA"
            strokeWidth="0.85"
          />
        </g>
      </g>

      {/* ===================================================================
          6. PALM TREES, ROUNDED BUSHES, PEDESTRIANS & ISOMETRIC STREET CARS
          =================================================================== */}
      {/* Bushes & Palm Trees in the green landscaped triangle behind center field */}
      {renderBushCluster(143, 25, 0.85, 'b-cf1')}
      {renderBushCluster(170, 16, 0.9, 'b-cf2')}
      {renderBushCluster(193, 18, 0.82, 'b-cf3')}
      {renderPalmTree(156, 23, 0.86, -1, 'p-cf1')}
      {renderPalmTree(186, 19, 0.88, 1, 'p-cf2')}

      {/* Bushes & Palm Trees framing left & right stadium flanks and entrance plaza */}
      {renderBushCluster(52, 86, 0.92, 'b-l1')}
      {renderBushCluster(68, 128, 0.9, 'b-l2')}
      {renderBushCluster(112, 160, 0.85, 'b-l3')}
      {renderBushCluster(308, 86, 0.92, 'b-r1')}
      {renderBushCluster(292, 128, 0.9, 'b-r2')}
      {renderBushCluster(248, 160, 0.85, 'b-r3')}
      {renderBushCluster(180, 184, 0.95, 'b-mid')}

      {renderPalmTree(42, 102, 0.95, -1, 'p-l1')}
      {renderPalmTree(82, 142, 1.0, 1, 'p-l2')}
      {renderPalmTree(124, 166, 0.96, -1, 'p-l3')}
      {renderPalmTree(318, 102, 0.95, 1, 'p-r1')}
      {renderPalmTree(278, 142, 1.0, -1, 'p-r2')}
      {renderPalmTree(236, 166, 0.96, 1, 'p-r3')}
      {renderPalmTree(158, 181, 0.92, -1, 'p-m1')}
      {renderPalmTree(202, 181, 0.92, 1, 'p-m2')}

      {/* Tiny stylized pedestrians walking across the lower entrance plaza toward the gates */}
      {[
        {x: 136, y: 158, shirt: '#3B82F6'},
        {x: 141, y: 161, shirt: '#EF4444'},
        {x: 151, y: 169, shirt: '#F59E0B'},
        {x: 164, y: 166, shirt: '#F8FAFC'},
        {x: 169, y: 171, shirt: '#0EA5E9'},
        {x: 176, y: 164, shirt: '#EF4444'},
        {x: 185, y: 167, shirt: '#10B981'},
        {x: 192, y: 163, shirt: '#F8FAFC'},
        {x: 198, y: 171, shirt: '#3B82F6'},
        {x: 211, y: 168, shirt: '#F59E0B'},
        {x: 221, y: 160, shirt: '#EF4444'},
        {x: 226, y: 157, shirt: '#38BDF8'},
        {x: 112, y: 144, shirt: '#F8FAFC'},
        {x: 249, y: 145, shirt: '#3B82F6'},
      ].map((ped, pi) => renderPedestrian(ped.x, ped.y, ped.shirt, `ped-${pi}`))}

      {/* Isometric vehicles driving along all 4 surrounding city streets */}
      {streetVehicles.map((car, ci) => renderStreetVehicle(car, ci))}

      {/* ===================================================================
          7. 6 TALL LIGHT-GRAY STEEL FLOODLIGHT TOWERS WITH MULTI-BULB BANKS
          =================================================================== */}
      <g>
        {/* Subtle diagonal ground / roof shadows */}
        {lightTowers.map((lt, idx) => (
          <g key={`lt2-sh-${idx}`} opacity={lt.onRoof ? 0.18 : 0.24}>
            <line
              x1={lt.x}
              y1={lt.y}
              x2={lt.x + lt.shadowDx}
              y2={lt.y + lt.shadowDy}
              stroke="#3E3B2E"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <ellipse
              cx={lt.x + lt.shadowDx}
              cy={lt.y + lt.shadowDy}
              rx="4.2"
              ry="1.7"
              fill="#3E3B2E"
            />
          </g>
        ))}

        {/* Tapered steel masts & bright white-grid multi-bulb rectangular light banks */}
        {lightTowers.map((lt, idx) => {
          const topY = lt.y - lt.h;
          return (
            <g key={`lt2-${idx}`}>
              {/* Concrete footing pad */}
              <ellipse
                cx={lt.x}
                cy={lt.y}
                rx="2.3"
                ry="1.15"
                fill="#8C949B"
                stroke="#586168"
                strokeWidth="0.45"
              />
              {/* Tapered light-gray steel tower shaft */}
              <polygon
                points={`${lt.x - 1.35},${lt.y} ${lt.x + 1.35},${lt.y} ${lt.x + 0.7},${topY + 2} ${lt.x - 0.7},${topY + 2}`}
                fill="#7D8790"
              />
              <line
                x1={lt.x - 0.45}
                y1={lt.y - 0.5}
                x2={lt.x - 0.3}
                y2={topY + 2}
                stroke="#C5CFD6"
                strokeWidth="0.65"
              />
              {/* Soft bright daytime glow halo behind bulb grid */}
              <circle
                cx={lt.x}
                cy={topY}
                r="9.2"
                fill={`url(#${pfx}-bulb-glow)`}
              />
              {/* Multi-bulb white-grid rectangular light bank */}
              <g transform={`translate(${lt.x}, ${topY}) rotate(${lt.angle})`}>
                <rect
                  x="-6.6"
                  y="-3.6"
                  width="13.2"
                  height="6.6"
                  rx="0.9"
                  fill="#44505B"
                  stroke="#9BA7B2"
                  strokeWidth="0.6"
                />
                <rect
                  x="-5.6"
                  y="-2.6"
                  width="11.2"
                  height="4.6"
                  rx="0.4"
                  fill="#F8FAFC"
                />
                {/* Crisp white-grid bulb matrix dividers */}
                {[-2.8, 0, 2.8].map((gx, gi) => (
                  <line
                    key={`gx-${gi}`}
                    x1={gx}
                    y1="-2.6"
                    x2={gx}
                    y2="2"
                    stroke="#94A3B8"
                    strokeWidth="0.45"
                  />
                ))}
                <line
                  x1="-5.6"
                  y1="-0.3"
                  x2="5.6"
                  y2="-0.3"
                  stroke="#94A3B8"
                  strokeWidth="0.45"
                />
                {[-4.2, -1.4, 1.4, 4.2].map((bx, bi) => (
                  <g key={`b2-${bi}`}>
                    <circle cx={bx} cy="-1.45" r="0.72" fill="#FFFFFF" />
                    <circle cx={bx} cy="0.85" r="0.72" fill="#FEF9C3" />
                  </g>
                ))}
              </g>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
