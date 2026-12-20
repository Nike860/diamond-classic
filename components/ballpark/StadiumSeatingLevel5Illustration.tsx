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

// Level 5/6 (68,000 SEATS — Triple-Tier Metropolis)
// Crisp sunlit isometric 3/4 overhead 2D vector illustration
export function StadiumSeatingLevel5Illustration({
  uid,
}: StadiumSeatingLevelProps) {
  const pfx = `cap-l5-${uid}`;

  // Concentric full-360° stadium ring dimensions
  const CX = 180;
  const R_INNER = {cy: 77.2, rx: 58.5, ry: 31.2};
  const R_T1_OUT = {cy: 77.6, rx: 75.5, ry: 40.6};
  const R_T2_IN = {cy: 77.7, rx: 78.2, ry: 42.1};
  const R_T2_OUT = {cy: 78.1, rx: 95.8, ry: 51.8};
  const R_T3_IN = {cy: 78.2, rx: 98.4, ry: 53.3};
  const R_T3_OUT = {cy: 78.6, rx: 114.6, ry: 61.8};
  const R_ROOF_OUT = {cy: 79.0, rx: 122.8, ry: 66.4};

  // Helper: Tiny stylized pedestrian streaming toward main gates
  const renderPedestrian = (
    x: number,
    y: number,
    shirt: string,
    key: string,
  ) => (
    <g key={key}>
      <ellipse cx={x + 0.9} cy={y + 0.4} rx="1.35" ry="0.6" fill="#52504A" opacity="0.32" />
      <line x1={x - 0.35} y1={y - 1.0} x2={x - 0.55} y2={y + 0.35} stroke="#334155" strokeWidth="0.55" />
      <line x1={x + 0.35} y1={y - 1.0} x2={x + 0.55} y2={y + 0.35} stroke="#334155" strokeWidth="0.55" />
      <rect x={x - 0.85} y={y - 2.75} width="1.7" height="1.95" rx="0.55" fill={shirt} />
      <circle cx={x} cy={y - 3.45} r="0.8" fill="#F2C8A2" stroke="#475569" strokeWidth="0.2" />
    </g>
  );

  // Outfield solid dark-green wall polygon nodes (2:1 isometric home plate 180,102 -> LF 124,74 & RF 236,74)
  const wallNodes: Point2D[] = [
    {x: 124, y: 74},
    {x: 135, y: 63.5},
    {x: 149, y: 55},
    {x: 164, y: 50},
    {x: 180, y: 48},
    {x: 196, y: 50},
    {x: 211, y: 55},
    {x: 225, y: 63.5},
    {x: 236, y: 74},
  ];
  const wallH = 5.2;
  const {wallBasePath, wallTopPath, wallBandPath} = buildWallPaths(
    wallNodes,
    wallH,
  );

  // Deterministic speckled crowd highlight dots spanning all 3 concentric 360° tiers
  const crowdDots: Array<{x: number; y: number; tone: number}> = [];
  const tierRingSpecs: Array<{
    cy: number;
    rx: number;
    ry: number;
    count: number;
  }> = [
    // Tier 1 (lower bowl)
    {cy: 77.4, rx: 64.5, ry: 34.6, count: 44},
    {cy: 77.5, rx: 70.5, ry: 37.8, count: 48},
    // Tier 2 (middle deck)
    {cy: 77.9, rx: 84.5, ry: 45.6, count: 56},
    {cy: 78.0, rx: 90.8, ry: 49.0, count: 60},
    // Tier 3 (upper metropolis deck)
    {cy: 78.4, rx: 104.2, ry: 56.3, count: 66},
    {cy: 78.5, rx: 110.2, ry: 59.5, count: 70},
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

  // Sculpted limestone vertical piers around the curved exterior curtain wall
  const pierAnglesDeg = Array.from({length: 19}, (_, i) => -2 + (i / 18) * 184);

  // 8 Tall Lattice-Steel Multi-Bulb Floodlight Towers (4 upper rim + 4 front rim)
  const lightTowers: LatticeLightTowerSpec[] = [
    // 4 Upper rim towers
    {x: 66, y: 54, h: 30, angle: 22, shadowDx: 13, shadowDy: 4.8, scale: 0.9},
    {x: 118, y: 29, h: 21, angle: 12, shadowDx: 10, shadowDy: 4.0, scale: 0.82},
    {x: 262, y: 34, h: 24, angle: -14, shadowDx: 11, shadowDy: 4.2, scale: 0.85},
    {x: 296, y: 58, h: 31, angle: -22, shadowDx: 13, shadowDy: 4.8, scale: 0.9},
    // 4 Front rim towers (left, home-left, home-right, right)
    {x: 76, y: 110, h: 34, angle: 24, shadowDx: 13, shadowDy: 5.0, scale: 0.95},
    {x: 135, y: 138, h: 36, angle: 14, shadowDx: 14, shadowDy: 5.2, scale: 0.98},
    {x: 225, y: 138, h: 36, angle: -14, shadowDx: 14, shadowDy: 5.2, scale: 0.98},
    {x: 284, y: 110, h: 34, angle: -24, shadowDx: 13, shadowDy: 5.0, scale: 0.95},
  ];

  // Street traffic cars (taxis, sedans & vans) sharing avenues with the 2 white transit buses
  const avenueVehicles: StreetVehicleSpec[] = [
    // Lower-left avenue (y = 0.5x + 124)
    {x: 22, y: 132, axis: 'se', body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
    {x: 112, y: 184, axis: 'se', body: '#D94444', roof: '#F16E6E', shade: '#9C2A2A'},
    {x: 138, y: 190, axis: 'se', body: '#3B82C4', roof: '#69A8E2', shade: '#285D90'},
    // Lower-right avenue (y = -0.5x + 304)
    {x: 220, y: 191, axis: 'ne', body: '#F4C419', roof: '#FDE047', shade: '#BE900A'},
    {x: 248, y: 183, axis: 'ne', body: '#EDF2F6', roof: '#FFFFFF', shade: '#BAC5D0', isVan: true},
    {x: 334, y: 134, axis: 'ne', body: '#2BA8B5', roof: '#5BCBD6', shade: '#1E7A85'},
  ];

  return (
    <svg
      viewBox="0 0 360 202"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full block"
      role="img"
      aria-label={`Stadium Seating capacity illustration level 5 of ${MAX_FACILITY_LEVEL}`}>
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
          <stop offset="100%" stopColor="#5B514C" />
        </linearGradient>

        {/* Pale metropolitan concrete sidewalk & grand plaza */}
        <linearGradient id={`${pfx}-plaza`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#EDE8E0" />
          <stop offset="55%" stopColor="#E6E1D8" />
          <stop offset="100%" stopColor="#D9D3C8" />
        </linearGradient>

        {/* Field warning track & infield dirt */}
        <linearGradient id={`${pfx}-track`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#DB9856" />
          <stop offset="100%" stopColor="#CD8848" />
        </linearGradient>
        <linearGradient id={`${pfx}-infield-dirt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E5A25E" />
          <stop offset="60%" stopColor="#DF9855" />
          <stop offset="100%" stopColor="#CE8747" />
        </linearGradient>

        {/* Full-360° Triple-Tier Packed Crimson Seating Gradients */}
        <linearGradient id={`${pfx}-tier1`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#CC2E36" />
          <stop offset="55%" stopColor="#BD252D" />
          <stop offset="100%" stopColor="#9E1B22" />
        </linearGradient>
        <linearGradient id={`${pfx}-tier2`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#D6353D" />
          <stop offset="52%" stopColor="#C62A32" />
          <stop offset="100%" stopColor="#A61E25" />
        </linearGradient>
        <linearGradient id={`${pfx}-tier3`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E04048" />
          <stop offset="50%" stopColor="#CE2F37" />
          <stop offset="100%" stopColor="#AE2028" />
        </linearGradient>

        {/* Matte dark-charcoal upper roof ring (#36343A -> #252429) */}
        <linearGradient id={`${pfx}-roof-ring`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#43414A" />
          <stop offset="48%" stopColor="#36343A" />
          <stop offset="100%" stopColor="#252429" />
        </linearGradient>

        {/* Sweeping Teal-Blue Glass Curtain-Wall Atrium Exterior */}
        <linearGradient id={`${pfx}-curtain-glass`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5D9AA9" />
          <stop offset="32%" stopColor="#4E8594" />
          <stop offset="68%" stopColor="#3B6A78" />
          <stop offset="100%" stopColor="#294E5A" />
        </linearGradient>

        {/* Sculpted Pale Limestone Structural Fascia */}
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
          <polygon points="180,100 129,74 152,58 180,51.5 208,58 231,74" />
        </clipPath>
        <clipPath id={`${pfx}-inner-infield-clip`}>
          <polygon points="180,98.2 162.5,91 180,83.8 197.5,91" />
        </clipPath>
      </defs>

      {/* ===================================================================
          1. METROPOLITAN STADIUM DISTRICT GROUND, PLAZA, AVENUES & LOTS
          =================================================================== */}
      {/* Base sunlit urban parkland green */}
      <rect x="0" y="0" width="360" height="202" fill={`url(#${pfx}-lawn)`} />
      <polygon points="0,0 185,0 60,202 0,202" fill="#AEDD44" opacity="0.14" />

      {/* Central Wide Pale Limestone Stadium Plaza Block */}
      <polygon
        points="180,0 360,90 360,126 180,202 0,126 0,90"
        fill={`url(#${pfx}-plaza)`}
      />

      {/* Subtle architectural stone paving grid across front home-plate plaza */}
      <g stroke="#CEC8BC" strokeWidth="0.55" opacity="0.72">
        <line x1="180" y1="166" x2="180" y2="201" />
        <line x1="140" y1="162" x2="120" y2="178" />
        <line x1="220" y1="162" x2="240" y2="178" />
        <line x1="90" y1="142" x2="58" y2="146" />
        <line x1="270" y1="142" x2="302" y2="146" />
        <path
          d="M 54 134 Q 116 178, 180 189 Q 244 178, 306 134"
          fill="none"
          stroke="#D3CDC2"
          strokeWidth="0.75"
        />
      </g>

      {/* Upper-Left Packed Surface Parking Lot (behind/beside concrete garages) */}
      <g>
        <polygon
          points="0,44 64,12 88,24 58,92 0,114"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4F4642"
          strokeWidth="0.7"
        />
        {/* Crisp white diagonal parking stall lines */}
        {[0, 1, 2, 3, 4].map((si) => (
          <g key={`ulst-${si}`} stroke="#F4F1EA" strokeWidth="0.5" opacity="0.72">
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
        {/* Bottom-left asphalt surface lot */}
        <polygon
          points="0,136 132,202 0,202"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4D4440"
          strokeWidth="0.7"
        />
        {/* Bottom-right asphalt surface lot */}
        <polygon
          points="360,136 228,202 360,202"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4D4440"
          strokeWidth="0.7"
        />
        {/* Crisp white stall dividers in bottom-left & bottom-right surface lots */}
        {[0, 1, 2, 3, 4, 5, 6].map((si) => (
          <g key={`blrst-${si}`} stroke="#F4F1EA" strokeWidth="0.52" opacity="0.72">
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

      {/* Wide Pale Sidewalks (#E6E1D8) & Diagonal Asphalt City Avenues */}
      <g>
        {/* Lower-left wide sidewalk band + asphalt street (centerline y = 0.5x + 124) */}
        <polygon points="0,111 182,202 126,202 0,139" fill="#E6E1D8" />
        <polygon
          points="0,116.5 171,202 141,202 0,131.5"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4C433F"
          strokeWidth="0.65"
        />
        {/* Lower-right wide sidewalk band + asphalt street (centerline y = -0.5x + 304) */}
        <polygon points="360,111 178,202 234,202 360,139" fill="#E6E1D8" />
        <polygon
          points="360,116.5 189,202 219,202 360,131.5"
          fill={`url(#${pfx}-asphalt)`}
          stroke="#4C433F"
          strokeWidth="0.65"
        />

        {/* Crisp white dashed lane markings down both metropolitan avenues */}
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

        {/* Crisp pedestrian crosswalks flanking the main home-plate intersection */}
        {[0, 1, 2].map((ci) => (
          <g key={`cw5-${ci}`} opacity="0.72">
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

        {/* Small landscaped green traffic island at bottom-center avenue split */}
        <polygon
          points="180,188 193,194.5 180,201 167,194.5"
          fill="#6FA824"
          stroke="#DCD6CA"
          strokeWidth="0.85"
        />
      </g>

      {/* ===================================================================
          2. UPPER-LEFT MULTI-LEVEL PARKING GARAGES & UPPER-RIGHT TRANSIT DECK
          =================================================================== */}
      {/* Upper-Left Surface Lot Cars (rendered behind garages where appropriate) */}
      {SURFACE_LOT_CARS_L5_L6.slice(0, 9).map((car, i) =>
        renderIsoCarL5L6(car, `ulc-${i}`),
      )}

      {/* Upper-Left Concrete Multi-Level Parking Garage #2 (back-center-left) */}
      {renderParkingGarageL5L6({
        x: 68,
        y: 16,
        uLen: 36,
        vLen: 26,
        floors: 3,
        roofCars: GARAGE_ROOF_CARS_UL2,
        key: 'garage-ul-2',
      })}

      {/* Upper-Left Concrete Multi-Level Parking Garage #1 (foreground upper-left) */}
      {renderParkingGarageL5L6({
        x: 20,
        y: 36,
        uLen: 40,
        vLen: 26,
        floors: 3,
        roofCars: GARAGE_ROOF_CARS_UL1,
        key: 'garage-ul-1',
      })}

      {/* Upper-Right Multi-Tier Concrete Parking Deck / Transit Overpass Structure */}
      <g>
        {/* Parkland green buffer tucked along the upper-right flank */}
        <polygon
          points="248,0 360,0 360,108 292,76"
          fill="#7FB622"
          opacity="0.72"
        />
        {/* Transit overpass ramp leading off right edge */}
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
        {/* Main Upper-Right Multi-Tier Concrete Parking / Transit Deck */}
        {renderParkingGarageL5L6({
          x: 274,
          y: 26,
          uLen: 64,
          vLen: 36,
          floors: 3,
          roofCars: GARAGE_ROOF_CARS_UR,
          key: 'garage-ur-transit',
        })}
        {/* Prominent yellow transit shuttle van cruising on the upper-right overpass deck */}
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
          'ur-yellow-shuttle',
        )}
        {/* Leafy green parkland trees tucked along the upper-right flank */}
        {renderRoundTreeL5L6(308, 66, 0.88, 'tr-ur1')}
        {renderRoundTreeL5L6(324, 74, 0.95, 'tr-ur2')}
        {renderRoundTreeL5L6(340, 82, 0.92, 'tr-ur3')}
        {renderRoundTreeL5L6(352, 92, 0.88, 'tr-ur4')}
        {renderRoundTreeL5L6(318, 90, 0.86, 'tr-ur5')}
      </g>

      {/* ===================================================================
          3. MODERN LIMESTONE & TEAL-BLUE GLASS CURTAIN-WALL STADIUM EXTERIOR
          =================================================================== */}
      <g>
        {/* Ground shadow cast by monumental stadium onto wide pale plaza */}
        <path
          d={arcBandD(-6, 186, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry, 22, 29, 44)}
          fill="#858076"
          opacity="0.38"
          transform="translate(3, 1.5)"
        />

        {/* Pale Limestone Ground-Level Plinth / Sidewalk Step Apron */}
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

        {/* Sunlit Diagonal Specular Glass Reflections Sweeping Across Curtain Wall */}
        {[12, 34, 58, 84, 108, 134, 158].map((deg, gi) => {
          const pA = stadiumPt((deg * Math.PI) / 180, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry);
          const pB = stadiumPt(((deg + 9) * Math.PI) / 180, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry);
          return (
            <polygon
              key={`gspec-${gi}`}
              points={`${pA.x.toFixed(1)},${(pA.y + 4.2).toFixed(1)} ${pB.x.toFixed(1)},${(pB.y + 4.2).toFixed(1)} ${(pB.x - 3.5).toFixed(1)},${(pB.y + 21.5).toFixed(1)} ${(pA.x - 3.5).toFixed(1)},${(pA.y + 21.5).toFixed(1)}`}
              fill="#9CD8E6"
              opacity={gi % 2 === 0 ? 0.28 : 0.16}
            />
          );
        })}

        {/* Crisp Fine Dark Vertical Glass Mullions between Curtain-Wall Panes */}
        {Array.from({length: 37}, (_, i) => (i / 36) * 180).map((deg, mi) => {
          const pt = stadiumPt((deg * Math.PI) / 180, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry);
          return (
            <line
              key={`gmull-${mi}`}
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

        {/* Warm Lit Interior Atrium Lobby Glow visible inside ground-floor home-plate gates */}
        {[72, 82, 92, 102].map((deg, gi) => {
          const p0 = stadiumPt((deg * Math.PI) / 180, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry);
          const p1 = stadiumPt(((deg + 7) * Math.PI) / 180, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry);
          return (
            <polygon
              key={`atrium-${gi}`}
              points={`${p0.x.toFixed(1)},${(p0.y + 15.5).toFixed(1)} ${p1.x.toFixed(1)},${(p1.y + 15.5).toFixed(1)} ${p1.x.toFixed(1)},${(p1.y + 22.2).toFixed(1)} ${p0.x.toFixed(1)},${(p0.y + 22.2).toFixed(1)}`}
              fill="#1E3A47"
              stroke="#7DB8C7"
              strokeWidth="0.45"
            />
          );
        })}

        {/* Sculpted Horizontal Pale Limestone Structural Floor Spandrel Beams (3 Stories) */}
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

        {/* Sculpted Vertical Pale Limestone Piers Framing the Curved Glass Curtain Wall */}
        {pierAnglesDeg.map((deg, pi) => {
          const pt = stadiumPt((deg * Math.PI) / 180, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry);
          const isMainAtriumPier = deg >= 68 && deg <= 112;
          const halfW = isMainAtriumPier ? 1.5 : 1.15;
          return (
            <g key={`pier5-${pi}`}>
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
          d={arcBandD(73, 107, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx + 2.6, R_ROOF_OUT.ry + 1.4, 15.2, 17.6, 14)}
          fill="#EAE5DC"
          stroke="#9C9589"
          strokeWidth="0.55"
        />
        <path
          d={arcPathD(73, 107, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx + 2.6, R_ROOF_OUT.ry + 1.4, 17.8, 14)}
          fill="none"
          stroke="#3B6A78"
          strokeWidth="0.9"
        />
      </g>

      {/* ===================================================================
          4. STEEP FULL-360° TRIPLE-TIER PACKED CRIMSON SEATING BOWL,
             GLOWING CYAN LED RIBBONS, CF CRIMSON FASCIA & RF HD JUMBOTRON
          =================================================================== */}
      {/* 4A. Recessed Dark Interior Stadium Bowl Backing */}
      <path
        d={closedLoopD(CX, R_T3_OUT.cy, R_T3_OUT.rx + 0.5, R_T3_OUT.ry + 0.5)}
        fill="#1E1C22"
      />

      {/* 4B. TIER 3 — Towering Full-360° Upper Metropolis Crimson Deck */}
      <g>
        <path
          d={`${closedLoopD(CX, R_T3_OUT.cy, R_T3_OUT.rx, R_T3_OUT.ry)} ${closedLoopD(CX, R_T3_IN.cy, R_T3_IN.rx, R_T3_IN.ry)}`}
          fill={`url(#${pfx}-tier3)`}
          fillRule="evenodd"
          stroke="#7E161C"
          strokeWidth="0.6"
        />
        {/* Stepped seating tier riser rings on Tier 3 */}
        <path
          d={closedLoopD(CX, 78.4, 103.8, 56.1)}
          fill="none"
          stroke="#8C181F"
          strokeWidth="0.65"
        />
        <path
          d={closedLoopD(CX, 78.5, 109.2, 59.0)}
          fill="none"
          stroke="#84161D"
          strokeWidth="0.65"
        />
        {/* Crisp pale concrete radial aisles across Tier 3 */}
        {AISLE_ANGLES_DEG_360.map((deg, ai) => {
          const rad = (deg * Math.PI) / 180;
          const p0 = stadiumPt(rad, CX, R_T3_IN.cy, R_T3_IN.rx, R_T3_IN.ry);
          const p1 = stadiumPt(rad, CX, R_T3_OUT.cy, R_T3_OUT.rx, R_T3_OUT.ry);
          return (
            <line
              key={`a3-${ai}`}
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
        {/* Under-deck dark shadow lip below Tier 3 */}
        <path
          d={`${closedLoopD(CX, R_T3_IN.cy, R_T3_IN.rx, R_T3_IN.ry)} ${closedLoopD(CX, R_T2_OUT.cy, R_T2_OUT.rx, R_T2_OUT.ry)}`}
          fill="#15171D"
          fillRule="evenodd"
        />
        {/* Glowing Cyan/Teal Illuminated LED Ribbon Board #2 (Between Tier 2 & Tier 3) */}
        <path
          d={closedLoopD(CX, 78.15, 97.2, 52.6)}
          fill="none"
          stroke="#28A3B5"
          strokeWidth="2.4"
          opacity="0.62"
        />
        <path
          d={closedLoopD(CX, 78.15, 97.2, 52.6)}
          fill="none"
          stroke={`url(#${pfx}-led-cyan)`}
          strokeWidth="1.25"
        />
      </g>

      {/* 4C. TIER 2 — Steep Full-360° Middle Crimson Seating Deck */}
      <g>
        <path
          d={`${closedLoopD(CX, R_T2_OUT.cy, R_T2_OUT.rx, R_T2_OUT.ry)} ${closedLoopD(CX, R_T2_IN.cy, R_T2_IN.rx, R_T2_IN.ry)}`}
          fill={`url(#${pfx}-tier2)`}
          fillRule="evenodd"
          stroke="#7A141A"
          strokeWidth="0.6"
        />
        {/* Stepped seating tier riser rings on Tier 2 */}
        <path
          d={closedLoopD(CX, 77.9, 84.0, 45.3)}
          fill="none"
          stroke="#88171E"
          strokeWidth="0.65"
        />
        <path
          d={closedLoopD(CX, 78.0, 89.8, 48.5)}
          fill="none"
          stroke="#7F151C"
          strokeWidth="0.65"
        />
        {/* Crisp pale concrete radial aisles across Tier 2 */}
        {AISLE_ANGLES_DEG_360.map((deg, ai) => {
          const rad = (deg * Math.PI) / 180;
          const p0 = stadiumPt(rad, CX, R_T2_IN.cy, R_T2_IN.rx, R_T2_IN.ry);
          const p1 = stadiumPt(rad, CX, R_T2_OUT.cy, R_T2_OUT.rx, R_T2_OUT.ry);
          return (
            <line
              key={`a2-${ai}`}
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
        {/* Under-deck dark shadow lip below Tier 2 */}
        <path
          d={`${closedLoopD(CX, R_T2_IN.cy, R_T2_IN.rx, R_T2_IN.ry)} ${closedLoopD(CX, R_T1_OUT.cy, R_T1_OUT.rx, R_T1_OUT.ry)}`}
          fill="#14161C"
          fillRule="evenodd"
        />
        {/* Glowing Cyan/Teal Illuminated LED Ribbon Board #1 (Between Tier 1 & Tier 2) */}
        <path
          d={closedLoopD(CX, 77.65, 76.9, 41.35)}
          fill="none"
          stroke="#28A3B5"
          strokeWidth="2.4"
          opacity="0.65"
        />
        <path
          d={closedLoopD(CX, 77.65, 76.9, 41.35)}
          fill="none"
          stroke={`url(#${pfx}-led-cyan)`}
          strokeWidth="1.25"
        />
        {/* Glowing Crimson-Red Center-Field Fascia Display directly above Center Field */}
        <path
          d={arcBandD(-116, -64, CX, 77.65, 76.9, 41.35, -1.6, 1.8, 16)}
          fill="#E11D35"
          stroke="#191820"
          strokeWidth="0.45"
        />
        <path
          d={arcPathD(-112, -68, CX, 77.65, 76.9, 41.35, 0.1, 12)}
          fill="none"
          stroke="#FFE4E6"
          strokeWidth="0.85"
          strokeDasharray="3 1.8"
          opacity="0.92"
        />
      </g>

      {/* 4D. TIER 1 — Lower Full-360° Crimson Seating Bowl */}
      <g>
        <path
          d={`${closedLoopD(CX, R_T1_OUT.cy, R_T1_OUT.rx, R_T1_OUT.ry)} ${closedLoopD(CX, R_INNER.cy, R_INNER.rx, R_INNER.ry)}`}
          fill={`url(#${pfx}-tier1)`}
          fillRule="evenodd"
          stroke="#751319"
          strokeWidth="0.6"
        />
        {/* Stepped seating tier riser rings on Tier 1 */}
        <path
          d={closedLoopD(CX, 77.4, 64.2, 34.4)}
          fill="none"
          stroke="#86161D"
          strokeWidth="0.62"
        />
        <path
          d={closedLoopD(CX, 77.5, 69.8, 37.5)}
          fill="none"
          stroke="#79141A"
          strokeWidth="0.62"
        />
        {/* Crisp pale concrete radial aisles across Tier 1 */}
        {AISLE_ANGLES_DEG_360.map((deg, ai) => {
          const rad = (deg * Math.PI) / 180;
          const p0 = stadiumPt(rad, CX, R_INNER.cy, R_INNER.rx, R_INNER.ry);
          const p1 = stadiumPt(rad, CX, R_T1_OUT.cy, R_T1_OUT.rx, R_T1_OUT.ry);
          return (
            <line
              key={`a1-${ai}`}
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
        {/* Recessed Colorful Lower-Left Interior Wall Ad / Video Panels (Red, Teal & Warm Gold) */}
        {[
          {a0: 158, a1: 147, fill: '#E63946', accent: '#FFE4E6'},
          {a0: 145, a1: 134, fill: '#2EC4B6', accent: '#CCFBF1'},
          {a0: 132, a1: 121, fill: '#F59E0B', accent: '#FEF3C7'},
        ].map((panel, pi) => {
          const p0 = stadiumPt((panel.a0 * Math.PI) / 180, CX, 77.6, 76.2, 41.0);
          const p1 = stadiumPt((panel.a1 * Math.PI) / 180, CX, 77.6, 76.2, 41.0);
          return (
            <g key={`ll-ad-${pi}`}>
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

      {/* 4E. Vibrant Packed Crowd Highlight Dots Speckled Across All 3 Crimson Tiers */}
      <g opacity="0.92">
        {crowdDots.map((pt, idx) => (
          <circle
            key={`cr5-${idx}`}
            cx={pt.x}
            cy={pt.y}
            r={idx % 3 === 0 ? 0.78 : 0.56}
            fill={CROWD_PALETTE_L5_L6[pt.tone]}
          />
        ))}
      </g>

      {/* 4F. Matte Dark-Charcoal Full-360° Upper Roof Ring (#36343A / #252429) */}
      <g>
        {/* Outer shaded rim drop */}
        <path
          d={arcBandD(-6, 186, CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry, 0, 3.6, 44)}
          fill="#252429"
          stroke="#19181D"
          strokeWidth="0.55"
        />
        {/* Smooth wide full-360° matte charcoal roof ring */}
        <path
          d={`${closedLoopD(CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx, R_ROOF_OUT.ry)} ${closedLoopD(CX, R_T3_OUT.cy, R_T3_OUT.rx, R_T3_OUT.ry)}`}
          fill={`url(#${pfx}-roof-ring)`}
          fillRule="evenodd"
          stroke="#1B1A20"
          strokeWidth="0.65"
        />
        {/* Crisp inner & outer sunlit roof parapet edge highlights */}
        <path
          d={closedLoopD(CX, R_T3_OUT.cy, R_T3_OUT.rx, R_T3_OUT.ry)}
          fill="none"
          stroke="#595663"
          strokeWidth="0.85"
        />
        <path
          d={closedLoopD(CX, R_ROOF_OUT.cy, R_ROOF_OUT.rx - 0.6, R_ROOF_OUT.ry - 0.4)}
          fill="none"
          stroke="#524F5C"
          strokeWidth="0.75"
          opacity="0.8"
        />
      </g>

      {/* 4G. Large Vibrant Color HD Jumbotron Mounted Inside Right-Field / 1st-Base Facade */}
      <g>
        {/* Mounting brackets & shadow onto RF/1B seating fascia */}
        <polygon
          points="247,63 277,77 277,92 247,78"
          fill="#0E1118"
          opacity="0.45"
          transform="translate(1.5, 2)"
        />
        {/* Crisp angled dark bezel housing facing the diamond */}
        <polygon
          points="246,60 278,75 278,90 246,75"
          fill="#141821"
          stroke="#526072"
          strokeWidth="0.75"
        />
        {/* Vibrant glowing blue / magenta / emerald HD video screen */}
        <polygon
          points="248,62.8 276,76.0 276,87.4 248,74.2"
          fill={`url(#${pfx}-rf-hd)`}
        />
        {/* Dynamic live broadcast graphic streaks on the HD video display */}
        <polygon
          points="248,62.8 264,70.3 258,78.9 248,74.2"
          fill="#38BDF8"
          opacity="0.55"
        />
        <polygon
          points="262,69.4 276,76.0 276,82.5 266,77.8"
          fill="#34D399"
          opacity="0.62"
        />
        <line
          x1="250.5"
          y1="67.5"
          x2="273.5"
          y2="78.3"
          stroke="#FFFFFF"
          strokeWidth="1.05"
          strokeDasharray="4 2"
          opacity="0.92"
        />
        <line
          x1="250.5"
          y1="71.2"
          x2="269.5"
          y2="80.1"
          stroke="#FEF08A"
          strokeWidth="0.85"
          opacity="0.88"
        />
        {/* Glowing cyan top bezel accent */}
        <line
          x1="246.5"
          y1="60.3"
          x2="277.5"
          y2="74.8"
          stroke="#67E8F9"
          strokeWidth="0.85"
          opacity="0.85"
        />
      </g>

      {/* ===================================================================
          5. ISOMETRIC STRIPED BASEBALL FIELD WITH ON-FIELD PLAYERS
          =================================================================== */}
      {/* Inner stadium turf apron filling cleanly inside Tier 1 oval */}
      <path
        d={closedLoopD(CX, R_INNER.cy, R_INNER.rx, R_INNER.ry)}
        fill="#4A8E1E"
        stroke="#17523C"
        strokeWidth="1.2"
      />

      {/* Warm tan outfield warning track */}
      <polygon
        points="180,104 124,74 149,55 180,48 211,55 236,74"
        fill={`url(#${pfx}-track)`}
      />

      {/* Outfield grass with alternating vertical mowed stripes */}
      <g clipPath={`url(#${pfx}-outfield-clip)`}>
        <rect x="124" y="49" width="112" height="54" fill="#59A626" />
        {Array.from({length: 12}).map((_, idx) => (
          <rect
            key={`of5-stripe-${idx}`}
            x={124 + idx * 10}
            y="49"
            width="5"
            height="54"
            fill="#4B931E"
          />
        ))}
      </g>

      {/* Smooth warm tan dirt infield arc + circular home-plate cutout */}
      <path
        d="M 180 104 L 147 86.5 Q 160 72.5, 180 70.5 Q 200 72.5, 213 86.5 Z"
        fill={`url(#${pfx}-infield-dirt)`}
      />
      <ellipse
        cx="180"
        cy="102.2"
        rx="9.4"
        ry="5.1"
        fill={`url(#${pfx}-infield-dirt)`}
      />

      {/* Inner infield green diamond with matching continuous vertical mowed stripes */}
      <g clipPath={`url(#${pfx}-inner-infield-clip)`}>
        <rect x="158" y="81" width="44" height="20" fill="#59A626" />
        {Array.from({length: 6}).map((_, idx) => (
          <rect
            key={`if5-stripe-${idx}`}
            x={154 + idx * 10}
            y="81"
            width="5"
            height="20"
            fill="#4B931E"
          />
        ))}
      </g>

      {/* Pitcher's mound & crisp white rubber */}
      <ellipse cx="180" cy="91" rx="4.9" ry="2.8" fill="#DF9855" />
      <ellipse cx="179.5" cy="90.6" rx="3.4" ry="1.8" fill="#E9AC6E" opacity="0.72" />
      <rect x="178.4" y="90.4" width="3.2" height="1.0" rx="0.2" fill="#FFFFFF" />

      {/* Crisp white foul lines down 3B & 1B sides */}
      <line
        x1="180"
        y1="102"
        x2="124"
        y2="74"
        stroke="#FFFFFF"
        strokeWidth="1.0"
        opacity="0.96"
      />
      <line
        x1="180"
        y1="102"
        x2="236"
        y2="74"
        stroke="#FFFFFF"
        strokeWidth="1.0"
        opacity="0.96"
      />

      {/* Crisp white 1st, 2nd & 3rd base bags */}
      {[
        {x: 158, y: 91},
        {x: 180, y: 80},
        {x: 202, y: 91},
      ].map((b, i) => (
        <polygon
          key={`b5-${i}`}
          points={`${b.x},${b.y - 1.35} ${b.x + 2.4},${b.y} ${b.x},${b.y + 1.35} ${b.x - 2.4},${b.y}`}
          fill="#FFFFFF"
          stroke="#B5753C"
          strokeWidth="0.34"
        />
      ))}

      {/* Crisp white home plate & batter's boxes */}
      <rect
        x="175.6"
        y="100.8"
        width="2.1"
        height="2.1"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.4"
        opacity="0.74"
      />
      <rect
        x="182.3"
        y="100.8"
        width="2.1"
        height="2.1"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.4"
        opacity="0.74"
      />
      <polygon
        points="178.6,101.0 181.4,101.0 181.6,102.1 180,103.2 178.4,102.1"
        fill="#FFFFFF"
        stroke="#B5753C"
        strokeWidth="0.3"
      />

      {/* Solid Dark-Green Outfield Wall (#1F6B4E) with Home-Run Coping & Yellow Foul Poles */}
      <g>
        <path
          d={wallBasePath}
          fill="none"
          stroke="#6A4926"
          strokeWidth="2.4"
          opacity="0.28"
          transform="translate(1.0, 1.0)"
        />
        <path
          d={wallBandPath}
          fill="#1F6B4E"
          stroke="#144A35"
          strokeWidth="0.65"
        />
        <path
          d="M 180 48 L 196 50 L 211 55 L 225 63.5 L 236 74 L 236 68.8 L 225 58.3 L 211 49.8 L 196 44.8 L 180 42.8 Z"
          fill="#17553E"
        />
        <path
          d={wallTopPath}
          fill="none"
          stroke="#E5EC8C"
          strokeWidth="1.0"
        />
        {/* Compact dugout roofs tucked down 3B & 1B lines */}
        <polygon
          points="144,86 157,93.5 155,96 142,88.5"
          fill="#2D3138"
          stroke="#595E66"
          strokeWidth="0.45"
        />
        <polygon
          points="216,86 203,93.5 205,96 218,88.5"
          fill="#2D3138"
          stroke="#595E66"
          strokeWidth="0.45"
        />
        {/* Bright Yellow Foul Poles */}
        {[
          {x: 124, y: 74, side: 1},
          {x: 236, y: 74, side: -1},
        ].map((fp, i) => (
          <g key={`fp5-${i}`}>
            <line
              x1={fp.x}
              y1={fp.y - 3.8}
              x2={fp.x}
              y2={fp.y - 19}
              stroke="#CA8A04"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <line
              x1={fp.x - 0.25}
              y1={fp.y - 3.8}
              x2={fp.x - 0.25}
              y2={fp.y - 19}
              stroke="#FDE047"
              strokeWidth="1.05"
              strokeLinecap="round"
            />
            <rect
              x={fp.side > 0 ? fp.x : fp.x - 1.7}
              y={fp.y - 17.5}
              width="1.7"
              height="8.0"
              fill="#FACC15"
              opacity="0.82"
            />
          </g>
        ))}
      </g>

      {/* Tiny Stylized On-Field Baseball Players */}
      <g>
        {renderFieldPlayerL5L6(147, 68, '#FFFFFF', '#C8232C', 'pl5-lf')}
        {renderFieldPlayerL5L6(180, 59, '#FFFFFF', '#C8232C', 'pl5-cf')}
        {renderFieldPlayerL5L6(213, 68, '#FFFFFF', '#C8232C', 'pl5-rf')}
        {renderFieldPlayerL5L6(158, 88, '#FFFFFF', '#C8232C', 'pl5-3b')}
        {renderFieldPlayerL5L6(168, 81.5, '#FFFFFF', '#C8232C', 'pl5-ss')}
        {renderFieldPlayerL5L6(192, 81.5, '#FFFFFF', '#C8232C', 'pl5-2b')}
        {renderFieldPlayerL5L6(202, 88, '#FFFFFF', '#C8232C', 'pl5-1b')}
        {renderFieldPlayerL5L6(180, 90.8, '#FFFFFF', '#C8232C', 'pl5-p')}
        {renderFieldPlayerL5L6(176.8, 102.0, '#D1D5DB', '#1E3A5F', 'pl5-bat')}
        {renderFieldPlayerL5L6(180, 104.2, '#FFFFFF', '#C8232C', 'pl5-c')}
        {renderFieldPlayerL5L6(180, 106.4, '#1F2937', '#111827', 'pl5-ump')}
      </g>

      {/* ===================================================================
          6. CLASSIC DARK-GREEN UPPER SCOREBOARD (RIGHT-CENTER ROOF RIM)
          =================================================================== */}
      <g>
        {/* Twin steel support legs anchored cleanly onto upper-right charcoal rim */}
        <rect
          x="213"
          y="23"
          width="3.4"
          height="10.5"
          fill="#202F29"
          stroke="#121C18"
          strokeWidth="0.45"
        />
        <rect
          x="237"
          y="30.5"
          width="3.4"
          height="10.5"
          fill="#202F29"
          stroke="#121C18"
          strokeWidth="0.45"
        />
        <line x1="216.2" y1="27.5" x2="237" y2="34.2" stroke="#31443C" strokeWidth="0.85" />
        {/* 3D top & side cabinet thickness */}
        <polygon points="205,9 249,22.8 251.2,21.8 207.2,8" fill="#354A41" />
        <polygon points="249,22.8 251.2,21.8 251.2,37.8 249,38.8" fill="#15231D" />
        {/* Main dark-green classic scoreboard cabinet */}
        <polygon
          points="205,9 249,22.8 249,38.8 205,25"
          fill="#1F3029"
          stroke="#465D53"
          strokeWidth="0.7"
        />
        {/* Central black display screen */}
        <polygon
          points="215.2,13.9 238.8,21.3 238.8,33.6 215.2,26.2"
          fill="#0B1310"
          stroke="#3B5349"
          strokeWidth="0.55"
        />
        {/* Dual side stat columns */}
        <polygon
          points="207.0,11.4 213.8,13.5 213.8,25.7 207.0,23.6"
          fill="#14221C"
          stroke="#31443C"
          strokeWidth="0.42"
        />
        <polygon
          points="240.2,21.8 247.0,23.9 247.0,36.1 240.2,34.0"
          fill="#14221C"
          stroke="#31443C"
          strokeWidth="0.42"
        />
        {/* Crisp miniature score lines & side stat bars */}
        {[0, 1, 2].map((ri) => {
          const dy = ri * 3.0;
          return (
            <g key={`sb5-row-${ri}`}>
              <line
                x1="217.2"
                y1={17.2 + dy}
                x2="236.8"
                y2={23.4 + dy}
                stroke={ri === 0 ? '#FDE68A' : ri === 1 ? '#FFFFFF' : '#67E8F9'}
                strokeWidth="0.9"
                strokeDasharray="2.3 1.3"
                opacity="0.92"
              />
              <line
                x1="208.2"
                y1={14.4 + dy}
                x2="212.5"
                y2={15.8 + dy}
                stroke="#94A3B8"
                strokeWidth="0.72"
                opacity="0.8"
              />
              <line
                x1="241.5"
                y1={24.8 + dy}
                x2="245.8"
                y2={26.2 + dy}
                stroke="#94A3B8"
                strokeWidth="0.72"
                opacity="0.8"
              />
            </g>
          );
        })}
        {/* Crisp white arched header crest perched cleanly on top center */}
        <path
          d="M 216.2 12.2 Q 227.2 6.0, 238.2 19.2 L 238.2 19.8 L 216.2 12.9 Z"
          fill="#F4F2EC"
          stroke="#B5B1A8"
          strokeWidth="0.6"
        />
        <line
          x1="220.4"
          y1="12.0"
          x2="234.0"
          y2="16.3"
          stroke="#25372F"
          strokeWidth="0.85"
          opacity="0.78"
        />
      </g>

      {/* ===================================================================
          7. LOWER SURFACE PARKING LOTS, STREET TREES, BUSES, CARS & CROWDS
          =================================================================== */}
      {/* Bottom-left & bottom-right packed corner surface parking lot cars */}
      {SURFACE_LOT_CARS_L5_L6.slice(9).map((car, i) =>
        renderIsoCarL5L6(car, `brc-${i}`),
      )}

      {/* Lush rounded green street trees lining wide pale sidewalks & plaza flanks */}
      {renderRoundTreeL5L6(24, 114, 0.9, 'tr-l1')}
      {renderRoundTreeL5L6(44, 126, 0.95, 'tr-l2')}
      {renderRoundTreeL5L6(68, 139, 0.92, 'tr-l3')}
      {renderRoundTreeL5L6(96, 154, 0.9, 'tr-l4')}
      {renderRoundTreeL5L6(126, 170, 0.88, 'tr-l5')}
      {renderRoundTreeL5L6(336, 114, 0.9, 'tr-r1')}
      {renderRoundTreeL5L6(316, 126, 0.95, 'tr-r2')}
      {renderRoundTreeL5L6(292, 139, 0.92, 'tr-r3')}
      {renderRoundTreeL5L6(264, 154, 0.9, 'tr-r4')}
      {renderRoundTreeL5L6(234, 170, 0.88, 'tr-r5')}
      {renderRoundTreeL5L6(180, 195, 0.84, 'tr-mid')}

      {/* Lively pedestrians streaming along wide sidewalks toward the main atrium gates */}
      {[
        {x: 82, y: 147, shirt: '#EF4444'},
        {x: 90, y: 151, shirt: '#F8FAFC'},
        {x: 112, y: 162, shirt: '#3B82F6'},
        {x: 120, y: 166, shirt: '#DC2626'},
        {x: 138, y: 173, shirt: '#F59E0B'},
        {x: 148, y: 176, shirt: '#F8FAFC'},
        {x: 158, y: 179, shirt: '#DC2626'},
        {x: 166, y: 176, shirt: '#3B82F6'},
        {x: 174, y: 180, shirt: '#F8FAFC'},
        {x: 182, y: 177, shirt: '#DC2626'},
        {x: 190, y: 181, shirt: '#10B981'},
        {x: 198, y: 176, shirt: '#F59E0B'},
        {x: 208, y: 178, shirt: '#DC2626'},
        {x: 218, y: 174, shirt: '#3B82F6'},
        {x: 238, y: 166, shirt: '#F8FAFC'},
        {x: 248, y: 162, shirt: '#EF4444'},
        {x: 274, y: 149, shirt: '#3B82F6'},
        {x: 282, y: 144, shirt: '#F8FAFC'},
      ].map((ped, pi) => renderPedestrian(ped.x, ped.y, ped.shirt, `ped5-${pi}`))}

      {/* Two crisp white isometric transit / shuttle buses + avenue taxis, sedans & vans */}
      {avenueVehicles.map((car, ci) => renderIsoCarL5L6(car, `avc-${ci}`))}
      {renderTransitBusL5L6(72, 160, 'se', 'bus-left')}
      {renderTransitBusL5L6(288, 160, 'ne', 'bus-right')}

      {/* ===================================================================
          8. 8 TALL LATTICE-STEEL MULTI-BULB FLOODLIGHT TOWERS
          =================================================================== */}
      <g>
        {lightTowers.map((lt, idx) =>
          renderLatticeLightTowerL5L6(lt, pfx, `lt5-${idx}`),
        )}
      </g>
    </svg>
  );
}
