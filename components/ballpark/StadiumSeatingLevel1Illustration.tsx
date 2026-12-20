import React from 'react';
import {MAX_FACILITY_LEVEL} from '../../constants';
import {buildWallPaths, Point2D, StadiumSeatingLevelProps} from './shared';

// Level 1/6 (20,000 SEATS — Municipal Bleacher Park)
// Crisp sunlit isometric 3/4 overhead 2D vector illustration
export function StadiumSeatingLevel1Illustration({
  uid,
}: StadiumSeatingLevelProps) {
  const pfx = `cap-l1-iso-${uid}`;

  // 6 slender steel floodlight towers around outfield perimeter & flanking front bleachers
  const lightPoles: Array<{
    x: number;
    y: number;
    h: number;
    headAngle: number;
    shadowDx: number;
    shadowDy: number;
  }> = [
    {x: 66, y: 80, h: 42, headAngle: 24, shadowDx: 22, shadowDy: 8},
    {x: 112, y: 42, h: 31, headAngle: 14, shadowDx: 17, shadowDy: 6.5},
    {x: 244, y: 42, h: 31, headAngle: -14, shadowDx: 17, shadowDy: 6.5},
    {x: 290, y: 80, h: 42, headAngle: -24, shadowDx: 22, shadowDy: 8},
    {x: 105, y: 146, h: 40, headAngle: -20, shadowDx: 21, shadowDy: 8},
    {x: 251, y: 146, h: 40, headAngle: 20, shadowDx: 21, shadowDy: 8},
  ];

  // Outfield polygonal chain-link fence nodes (LF -> LC -> CF -> RC -> RF)
  const fenceNodes: Point2D[] = [
    {x: 74, y: 80},
    {x: 95, y: 63},
    {x: 116, y: 46},
    {x: 147, y: 39},
    {x: 178, y: 32},
    {x: 209, y: 39},
    {x: 240, y: 46},
    {x: 261, y: 63},
    {x: 282, y: 80},
  ];
  const fenceH = 7.5;
  const {
    wallBasePath: fenceBasePath,
    wallTopPath: fenceTopPath,
    wallBandPath: fenceBandPath,
  } = buildWallPaths(fenceNodes, fenceH);

  // Isometric parking lot geometry (lower-right corner, 2:1 isometric axes)
  const lotA = {x: 252, y: 166}; // upper-left (entrance side)
  const lotB = {x: 318, y: 133}; // upper-right
  const lotC = {x: 352, y: 150}; // lower-right
  const lotD = {x: 286, y: 183}; // lower-left
  const lotPoint = (u: number, v: number) => ({
    x: lotA.x + (lotB.x - lotA.x) * u + (lotD.x - lotA.x) * v,
    y: lotA.y + (lotB.y - lotA.y) * u + (lotD.y - lotA.y) * v,
  });

  // 8 parked miniature isometric cars (4 upper row, 4 lower row)
  const parkedCars: Array<{
    u: number;
    v: number;
    body: string;
    roof: string;
    shade: string;
  }> = [
    // Upper row (left to right): teal-blue, white, medium-blue, red
    {u: 0.11, v: 0.18, body: '#2BA8B5', roof: '#5BCBD6', shade: '#1F7D88'},
    {u: 0.28, v: 0.18, body: '#EEF3F7', roof: '#FFFFFF', shade: '#BCC8D4'},
    {u: 0.45, v: 0.18, body: '#3B82C4', roof: '#69A8E2', shade: '#285D90'},
    {u: 0.62, v: 0.18, body: '#D84444', roof: '#EF6D6D', shade: '#9E2B2B'},
    // Lower row: 2 yellow lower-left + 1 red & 1 yellow lower-right
    {u: 0.11, v: 0.81, body: '#F4C419', roof: '#FDE047', shade: '#C2930B'},
    {u: 0.28, v: 0.81, body: '#EAB308', roof: '#FCD34D', shade: '#B68307'},
    {u: 0.76, v: 0.81, body: '#D84444', roof: '#EF6D6D', shade: '#9E2B2B'},
    {u: 0.92, v: 0.81, body: '#F4C419', roof: '#FDE047', shade: '#C2930B'},
  ];

  const renderIsoCar = (
    car: {u: number; v: number; body: string; roof: string; shade: string},
    idx: number,
  ) => {
    const c = lotPoint(car.u, car.v);
    // Axis vectors aligned to stall: length along (2, 1), width along (2, -1)
    const lx = 4.4;
    const ly = 2.2;
    const wx = 2.5;
    const wy = -1.25;
    const hBody = 2.5;
    const hRoof = 4.4;

    const p = (dl: number, dw: number, dz = 0) =>
      `${(c.x + dl * lx + dw * wx).toFixed(1)},${(c.y + dl * ly + dw * wy - dz).toFixed(1)}`;

    return (
      <g key={`car-${idx}`}>
        {/* Ground contact shadow */}
        <polygon
          points={`${p(-1.05, -1.1, -0.5)} ${p(1.18, -0.9, -0.5)} ${p(1.18, 1.15, -0.5)} ${p(-0.95, 1.05, -0.5)}`}
          fill="#2D2825"
          opacity="0.48"
        />
        {/* Shaded lower-left / rear-right body walls */}
        <polygon
          points={`${p(-1, -1, 0)} ${p(1, -1, 0)} ${p(1, -1, hBody)} ${p(-1, -1, hBody)}`}
          fill={car.shade}
        />
        <polygon
          points={`${p(1, -1, 0)} ${p(1, 1, 0)} ${p(1, 1, hBody)} ${p(1, -1, hBody)}`}
          fill={car.body}
          stroke={car.shade}
          strokeWidth="0.35"
        />
        {/* Lower hood/trunk top surface */}
        <polygon
          points={`${p(-1, -1, hBody)} ${p(1, -1, hBody)} ${p(1, 1, hBody)} ${p(-1, 1, hBody)}`}
          fill={car.body}
          stroke={car.shade}
          strokeWidth="0.35"
        />
        {/* Cabin windshields (dark glass) */}
        <polygon
          points={`${p(-0.55, -0.82, hBody)} ${p(0.45, -0.82, hBody)} ${p(0.32, -0.72, hRoof)} ${p(-0.42, -0.72, hRoof)}`}
          fill="#253647"
        />
        <polygon
          points={`${p(0.45, -0.82, hBody)} ${p(0.45, 0.82, hBody)} ${p(0.32, 0.72, hRoof)} ${p(0.32, -0.72, hRoof)}`}
          fill="#354C61"
        />
        <polygon
          points={`${p(-0.55, 0.82, hBody)} ${p(-0.55, -0.82, hBody)} ${p(-0.42, -0.72, hRoof)} ${p(-0.42, 0.72, hRoof)}`}
          fill="#3B556C"
        />
        {/* Sunlit cabin roof */}
        <polygon
          points={`${p(-0.42, -0.72, hRoof)} ${p(0.32, -0.72, hRoof)} ${p(0.32, 0.72, hRoof)} ${p(-0.42, 0.72, hRoof)}`}
          fill={car.roof}
          stroke={car.shade}
          strokeWidth="0.28"
        />
      </g>
    );
  };

  // Helper: Render an open-frame wooden/metal bleacher with visible X-braced scaffolding legs
  const renderOpenBleacher = ({
    f1,
    f2,
    b1,
    b2,
    height,
    rows,
    key,
  }: {
    f1: Point2D;
    f2: Point2D;
    b1: Point2D;
    b2: Point2D;
    height: number;
    rows: number;
    key: string;
  }) => {
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const topB1 = {x: b1.x, y: b1.y - height};
    const topB2 = {x: b2.x, y: b2.y - height};
    const topF1 = {x: f1.x, y: f1.y - 1.6};
    const topF2 = {x: f2.x, y: f2.y - 1.6};
    const bayCount = 4;

    return (
      <g key={key}>
        {/* Ground shadow cast onto concrete apron */}
        <polygon
          points={`${f1.x + 2},${f1.y + 1.5} ${f2.x + 2},${f2.y + 1.5} ${b2.x + 4},${b2.y + 2.5} ${b1.x + 4},${b1.y + 2.5}`}
          fill="#4A574D"
          opacity="0.34"
        />

        {/* Recessed open-frame rear scaffolding dark back shadow */}
        <polygon
          points={`${topB1.x},${topB1.y} ${topB2.x},${topB2.y} ${b2.x},${b2.y} ${b1.x},${b1.y}`}
          fill="#262E35"
          fillOpacity="0.26"
        />

        {/* Side open-frame triangles with diagonal struts */}
        <polygon
          points={`${topF1.x},${topF1.y} ${topB1.x},${topB1.y} ${b1.x},${b1.y} ${f1.x},${f1.y}`}
          fill="#7D5E41"
          fillOpacity="0.42"
          stroke="#46525C"
          strokeWidth="0.7"
        />
        <line
          x1={f1.x}
          y1={f1.y}
          x2={topB1.x}
          y2={topB1.y}
          stroke="#4B5863"
          strokeWidth="0.75"
        />
        <polygon
          points={`${topF2.x},${topF2.y} ${topB2.x},${topB2.y} ${b2.x},${b2.y} ${f2.x},${f2.y}`}
          fill="#6B4F36"
          fillOpacity="0.48"
          stroke="#46525C"
          strokeWidth="0.7"
        />
        <line
          x1={f2.x}
          y1={f2.y}
          x2={topB2.x}
          y2={topB2.y}
          stroke="#4B5863"
          strokeWidth="0.75"
        />

        {/* Rear open cross-braced X-frame steel scaffolding legs */}
        {Array.from({length: bayCount}).map((_, i) => {
          const t0 = i / bayCount;
          const t1 = (i + 1) / bayCount;
          const bx0 = lerp(b1.x, b2.x, t0);
          const by0 = lerp(b1.y, b2.y, t0);
          const bx1 = lerp(b1.x, b2.x, t1);
          const by1 = lerp(b1.y, b2.y, t1);
          const tx0 = lerp(topB1.x, topB2.x, t0);
          const ty0 = lerp(topB1.y, topB2.y, t0);
          const tx1 = lerp(topB1.x, topB2.x, t1);
          const ty1 = lerp(topB1.y, topB2.y, t1);
          return (
            <g key={`xframe-${i}`}>
              {/* Diagonal X-bracing */}
              <line
                x1={bx0}
                y1={by0}
                x2={tx1}
                y2={ty1}
                stroke="#43505B"
                strokeWidth="0.75"
              />
              <line
                x1={bx1}
                y1={by1}
                x2={tx0}
                y2={ty0}
                stroke="#43505B"
                strokeWidth="0.75"
              />
              {/* Vertical support post */}
              <line
                x1={bx0}
                y1={by0}
                x2={tx0}
                y2={ty0}
                stroke="#394550"
                strokeWidth="1.05"
              />
              {i === bayCount - 1 && (
                <line
                  x1={bx1}
                  y1={by1}
                  x2={tx1}
                  y2={ty1}
                  stroke="#394550"
                  strokeWidth="1.05"
                />
              )}
            </g>
          );
        })}

        {/* Lower horizontal tie bar across scaffolding legs */}
        <line
          x1={b1.x}
          y1={b1.y - height * 0.25}
          x2={b2.x}
          y2={b2.y - height * 0.25}
          stroke="#4E5C68"
          strokeWidth="0.7"
        />

        {/* Sloped wooden plank seating deck base */}
        <polygon
          points={`${topF1.x},${topF1.y} ${topF2.x},${topF2.y} ${topB2.x},${topB2.y} ${topB1.x},${topB1.y}`}
          fill="#B4895C"
          stroke="#6F5135"
          strokeWidth="0.75"
        />

        {/* Alternating sunlit wooden seating planks & dark riser steps */}
        {Array.from({length: rows}).map((_, ri) => {
          const t0 = ri / rows;
          const t1 = (ri + 0.62) / rows;
          const x0a = lerp(topF1.x, topB1.x, t0);
          const y0a = lerp(topF1.y, topB1.y, t0);
          const x0b = lerp(topF2.x, topB2.x, t0);
          const y0b = lerp(topF2.y, topB2.y, t0);
          const x1a = lerp(topF1.x, topB1.x, t1);
          const y1a = lerp(topF1.y, topB1.y, t1);
          const x1b = lerp(topF2.x, topB2.x, t1);
          const y1b = lerp(topF2.y, topB2.y, t1);
          return (
            <g key={`plank-${ri}`}>
              <polygon
                points={`${x0a},${y0a} ${x0b},${y0b} ${x1b},${y1b} ${x1a},${y1a}`}
                fill={ri % 2 === 0 ? '#CEAA80' : '#C59B6D'}
              />
              <line
                x1={x1a}
                y1={y1a}
                x2={x1b}
                y2={y1b}
                stroke="#7B5A3A"
                strokeWidth="0.55"
              />
            </g>
          );
        })}

        {/* Crisp light-gray center stair aisle running up the bleacher */}
        <polygon
          points={`${lerp(topF1.x, topF2.x, 0.44)},${lerp(topF1.y, topF2.y, 0.44)} ${lerp(topF1.x, topF2.x, 0.56)},${lerp(topF1.y, topF2.y, 0.56)} ${lerp(topB1.x, topB2.x, 0.56)},${lerp(topB1.y, topB2.y, 0.56)} ${lerp(topB1.x, topB2.x, 0.44)},${lerp(topB1.y, topB2.y, 0.44)}`}
          fill="#E5EAE3"
          opacity="0.88"
        />

        {/* Slender rear safety guardrail */}
        <line
          x1={topB1.x}
          y1={topB1.y - 2.3}
          x2={topB2.x}
          y2={topB2.y - 2.3}
          stroke="#758491"
          strokeWidth="0.75"
        />
        {[0, 0.33, 0.67, 1].map((t, gi) => {
          const gx = lerp(topB1.x, topB2.x, t);
          const gy = lerp(topB1.y, topB2.y, t);
          return (
            <line
              key={`gr-${gi}`}
              x1={gx}
              y1={gy}
              x2={gx}
              y2={gy - 2.4}
              stroke="#647482"
              strokeWidth="0.65"
            />
          );
        })}
      </g>
    );
  };

  return (
    <svg
      viewBox="0 0 360 202"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full block"
      role="img"
      aria-label={`Stadium Seating capacity illustration level 1 of ${MAX_FACILITY_LEVEL}`}>
      <defs>
        {/* Sunlit daylight spring-green park lawn */}
        <linearGradient id={`${pfx}-lawn`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#9CD02C" />
          <stop offset="52%" stopColor="#95C927" />
          <stop offset="100%" stopColor="#84B81E" />
        </linearGradient>

        {/* Warm tan sandy dirt perimeter plaza */}
        <linearGradient id={`${pfx}-plaza`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#DFB078" />
          <stop offset="55%" stopColor="#D9A76E" />
          <stop offset="100%" stopColor="#CCA065" />
        </linearGradient>

        {/* Warm terracotta-tan outfield warning track & infield dirt */}
        <linearGradient id={`${pfx}-track`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#DE9B59" />
          <stop offset="100%" stopColor="#CF8A4B" />
        </linearGradient>

        <linearGradient id={`${pfx}-infield-dirt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E4A05C" />
          <stop offset="60%" stopColor="#DF9855" />
          <stop offset="100%" stopColor="#D18948" />
        </linearGradient>

        {/* Concrete bleacher apron */}
        <linearGradient id={`${pfx}-concrete`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E6ECE2" />
          <stop offset="60%" stopColor="#DCE3D8" />
          <stop offset="100%" stopColor="#CDD6C9" />
        </linearGradient>

        {/* Asphalt parking lot surface */}
        <linearGradient id={`${pfx}-asphalt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#726964" />
          <stop offset="55%" stopColor="#6B625D" />
          <stop offset="100%" stopColor="#5E5651" />
        </linearGradient>

        {/* Floodlight bright white/soft-gold daytime glow */}
        <radialGradient id={`${pfx}-bulb-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#FEF3C7" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
        </radialGradient>

        {/* Fine diagonal cross-hatch chain-link fence mesh pattern */}
        <pattern
          id={`${pfx}-chainlink`}
          width="3.6"
          height="3.6"
          patternUnits="userSpaceOnUse">
          <path
            d="M 0 0 L 3.6 3.6 M 3.6 0 L 0 3.6"
            stroke="#3C4D5A"
            strokeWidth="0.48"
            opacity="0.58"
          />
        </pattern>

        {/* Clip paths for crisp vertical alternating mowed grass stripes */}
        <clipPath id={`${pfx}-outfield-clip`}>
          <polygon points="178,131 82,82 120,52 178,39 236,52 274,82" />
        </clipPath>
        <clipPath id={`${pfx}-inner-infield-clip`}>
          <polygon points="178,125.5 148,113 178,100.5 208,113" />
        </clipPath>
      </defs>

      {/* ===================================================================
          1. SUNLIT ISOMETRIC PARK LAWN & BROAD TAN DIRT PERIMETER PLAZA
          =================================================================== */}
      <rect x="0" y="0" width="360" height="202" fill={`url(#${pfx}-lawn)`} />

      {/* Subtle sunlit diagonal sheen on outer park lawn */}
      <polygon
        points="0,0 190,0 70,202 0,202"
        fill="#B5E342"
        opacity="0.16"
      />

      {/* Broad diamond-shaped warm tan/sandy dirt perimeter & foreground plaza */}
      <path
        d="M 178 16 L 254 34 L 312 80 Q 320 88, 310 100 L 296 116 L 316 128 L 284 185 L 234 172 L 194 186 Q 178 192, 162 186 L 114 170 L 76 146 L 46 102 Q 36 88, 44 80 L 102 34 Z"
        fill={`url(#${pfx}-plaza)`}
        stroke="#7BA920"
        strokeWidth="1.2"
      />
      {/* Subtle warm sandy dirt contour highlight near front plaza */}
      <path
        d="M 178 22 L 248 38 L 303 82 L 244 158 L 178 182 L 112 158 L 53 82 L 108 38 Z"
        fill="#E3B680"
        opacity="0.22"
      />

      {/* ===================================================================
          2. ISOMETRIC STRIPED BASEBALL FIELD (HOME AT BOTTOM, OUTFIELD TOP)
          =================================================================== */}
      {/* Outfield warning track base */}
      <polygon
        points="178,134 74,80 116,46 178,32 240,46 282,80"
        fill={`url(#${pfx}-track)`}
      />

      {/* Outfield grass with sharp alternating vertical mowed stripes */}
      <g clipPath={`url(#${pfx}-outfield-clip)`}>
        <rect x="74" y="34" width="210" height="104" fill="#59A626" />
        {Array.from({length: 14}).map((_, idx) => (
          <rect
            key={`of-stripe-${idx}`}
            x={76 + idx * 15}
            y="34"
            width="7.5"
            height="104"
            fill="#4B931E"
          />
        ))}
      </g>

      {/* Smooth curved tan dirt infield arc + circular home-plate batter's box */}
      <path
        d="M 178 134 L 124 106 Q 146 84, 178 81 Q 210 84, 232 106 Z"
        fill={`url(#${pfx}-infield-dirt)`}
      />
      {/* Circular dirt cutout around home plate */}
      <ellipse
        cx="178"
        cy="132.5"
        rx="13.5"
        ry="7.5"
        fill={`url(#${pfx}-infield-dirt)`}
      />

      {/* Inner infield green diamond with matching continuous vertical mowed stripes */}
      <g clipPath={`url(#${pfx}-inner-infield-clip)`}>
        <rect x="144" y="98" width="68" height="32" fill="#59A626" />
        {Array.from({length: 6}).map((_, idx) => (
          <rect
            key={`if-stripe-${idx}`}
            x={136 + idx * 15}
            y="98"
            width="7.5"
            height="32"
            fill="#4B931E"
          />
        ))}
      </g>

      {/* Subtle dirt basepath edge & pitcher's mound */}
      <ellipse cx="178" cy="113" rx="7.2" ry="4.2" fill="#DF9855" />
      <ellipse
        cx="177.2"
        cy="112.4"
        rx="5.2"
        ry="2.9"
        fill="#E8A96A"
        opacity="0.65"
      />
      {/* Crisp white pitching rubber */}
      <rect x="175.8" y="112.2" width="4.4" height="1.35" rx="0.3" fill="#FFFFFF" />

      {/* Crisp white foul lines down 3B & 1B sides */}
      <line
        x1="178"
        y1="132"
        x2="74"
        y2="80"
        stroke="#FFFFFF"
        strokeWidth="1.25"
        opacity="0.95"
      />
      <line
        x1="178"
        y1="132"
        x2="282"
        y2="80"
        stroke="#FFFFFF"
        strokeWidth="1.25"
        opacity="0.95"
      />

      {/* Crisp white 1st, 2nd & 3rd base bags (isometric diamonds) */}
      {[
        {x: 140, y: 113}, // 3rd base
        {x: 178, y: 94}, // 2nd base
        {x: 216, y: 113}, // 1st base
      ].map((b, i) => (
        <polygon
          key={`base-${i}`}
          points={`${b.x},${b.y - 1.9} ${b.x + 3.5},${b.y} ${b.x},${b.y + 1.9} ${b.x - 3.5},${b.y}`}
          fill="#FFFFFF"
          stroke="#BA793F"
          strokeWidth="0.45"
        />
      ))}

      {/* Subtle white batter's box marks & crisp white home plate */}
      <rect
        x="171.8"
        y="130.6"
        width="3.2"
        height="3.2"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.55"
        opacity="0.72"
      />
      <rect
        x="181"
        y="130.6"
        width="3.2"
        height="3.2"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.55"
        opacity="0.72"
      />
      <polygon
        points="176.1,130.8 179.9,130.8 180.2,132.4 178,133.9 175.8,132.4"
        fill="#FFFFFF"
        stroke="#B5753C"
        strokeWidth="0.4"
      />

      {/* ===================================================================
          3. SEMI-TRANSPARENT CHAIN-LINK OUTFIELD FENCE & FOUL-LINE SIDES
          =================================================================== */}
      <g>
        {/* Subtle ground shadow along inner warning track */}
        <path
          d={fenceBasePath}
          fill="none"
          stroke="#6A4A28"
          strokeWidth="2.8"
          opacity="0.28"
          transform="translate(1.5, 1.5)"
        />
        {/* Semi-transparent steel mesh fill + diagonal cross-hatch pattern */}
        <path d={fenceBandPath} fill="#E2EDF4" fillOpacity="0.16" />
        <path d={fenceBandPath} fill={`url(#${pfx}-chainlink)`} />
        {/* Bottom & top steel fence rails */}
        <path
          d={fenceBasePath}
          fill="none"
          stroke="#465664"
          strokeWidth="0.95"
        />
        <path
          d={fenceTopPath}
          fill="none"
          stroke="#596C7B"
          strokeWidth="1.2"
        />
        {/* Vertical chain-link fence posts */}
        {fenceNodes.map((pt, i) => (
          <line
            key={`fpost-${i}`}
            x1={pt.x}
            y1={pt.y}
            x2={pt.x}
            y2={pt.y - fenceH - 0.5}
            stroke="#3B4B58"
            strokeWidth="1.1"
          />
        ))}
        {/* Short low side chain-link wings hugging the inside of both foul berms */}
        <polygon
          points="74,80 120,104 120,99.5 74,75.5"
          fill={`url(#${pfx}-chainlink)`}
          stroke="#4E606E"
          strokeWidth="0.7"
        />
        <polygon
          points="282,80 236,104 236,99.5 282,75.5"
          fill={`url(#${pfx}-chainlink)`}
          stroke="#4E606E"
          strokeWidth="0.7"
        />
      </g>

      {/* ===================================================================
          4. SCULPTED TWO-TONE GRASSY BERMS DOWN BOTH FOUL LINES
          =================================================================== */}
      {/* Left (3rd-base) sculpted grassy hill/berm */}
      <g>
        {/* Ground shadow cast onto tan dirt */}
        <path
          d="M 69 89 Q 66 105, 84 116 L 116 127 Q 124 121, 123 114 L 77 86 Z"
          fill="#7D5A34"
          opacity="0.28"
          transform="translate(2.5, 2.5)"
        />
        {/* Shaded outer hillside slope */}
        <path
          d="M 74 82 Q 62 96, 75 110 Q 94 122, 118 126 Q 127 119, 124 111 L 76 81 Z"
          fill="#5B9619"
          stroke="#4D8115"
          strokeWidth="0.7"
        />
        {/* Sunlit upper ridge facing the field */}
        <path
          d="M 75 82 Q 70 94, 83 105 Q 100 116, 122 117 L 124 111 L 76 81 Z"
          fill="#74B424"
        />
        {/* Crisp sunlit ridge crest accent */}
        <path
          d="M 75 86 Q 82 99, 118 114"
          fill="none"
          stroke="#88C832"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.75"
        />
      </g>

      {/* Right (1st-base) sculpted grassy hill/berm */}
      <g>
        {/* Ground shadow cast onto tan dirt */}
        <path
          d="M 287 89 Q 290 105, 272 116 L 240 127 Q 232 121, 233 114 L 279 86 Z"
          fill="#7D5A34"
          opacity="0.28"
          transform="translate(2.5, 2.5)"
        />
        {/* Shaded outer hillside slope */}
        <path
          d="M 282 82 Q 294 96, 281 110 Q 262 122, 238 126 Q 229 119, 232 111 L 280 81 Z"
          fill="#5B9619"
          stroke="#4D8115"
          strokeWidth="0.7"
        />
        {/* Sunlit upper-left slope facing sun */}
        <path
          d="M 280 81 L 232 111 Q 241 117, 258 114 Q 275 104, 282 86 Z"
          fill="#74B424"
        />
        <path
          d="M 279 86 Q 270 100, 239 113"
          fill="none"
          stroke="#88C832"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.7"
        />
      </g>

      {/* ===================================================================
          5. CONCRETE APRON, BACKSTOP & 3 OPEN-FRAME WOODEN/METAL BLEACHERS
          =================================================================== */}
      <g>
        {/* Light gray/off-white concrete apron wrapping behind home plate */}
        <polygon
          points="126,112 164,132 178,139.5 192,132 230,112 252,131 236,154 206,169 150,169 120,154 104,131"
          fill={`url(#${pfx}-concrete)`}
          stroke="#909D92"
          strokeWidth="1.05"
        />
        {/* Subtle concrete expansion joint lines */}
        <line
          x1="164"
          y1="132"
          x2="150"
          y2="169"
          stroke="#BCC6BA"
          strokeWidth="0.7"
          opacity="0.7"
        />
        <line
          x1="192"
          y1="132"
          x2="206"
          y2="169"
          stroke="#BCC6BA"
          strokeWidth="0.7"
          opacity="0.7"
        />
        <line
          x1="120"
          y1="154"
          x2="236"
          y2="154"
          stroke="#BCC6BA"
          strokeWidth="0.6"
          opacity="0.55"
        />

        {/* Compact curved chain-link backstop directly behind home plate */}
        <path
          d="M 166 134 Q 178 142, 190 134 L 190 128 Q 178 136, 166 128 Z"
          fill={`url(#${pfx}-chainlink)`}
          stroke="#526270"
          strokeWidth="0.75"
        />
        {[
          {x: 166, y: 134},
          {x: 174, y: 137.5},
          {x: 182, y: 137.5},
          {x: 190, y: 134},
        ].map((bp, i) => (
          <line
            key={`bs-${i}`}
            x1={bp.x}
            y1={bp.y}
            x2={bp.x}
            y2={bp.y - 6}
            stroke="#43525F"
            strokeWidth="0.85"
          />
        ))}

        {/* Left angled open-frame bleacher (3rd-base side) */}
        {renderOpenBleacher({
          f1: {x: 126, y: 119},
          f2: {x: 156, y: 134},
          b1: {x: 111, y: 130.5},
          b2: {x: 141, y: 145.5},
          height: 8.5,
          rows: 4,
          key: 'bleacher-left',
        })}

        {/* Right angled open-frame bleacher (1st-base side) */}
        {renderOpenBleacher({
          f1: {x: 200, y: 134},
          f2: {x: 230, y: 119},
          b1: {x: 215, y: 145.5},
          b2: {x: 245, y: 130.5},
          height: 8.5,
          rows: 4,
          key: 'bleacher-right',
        })}

        {/* Center straight open-frame bleacher directly behind home plate */}
        {renderOpenBleacher({
          f1: {x: 155, y: 144},
          f2: {x: 201, y: 144},
          b1: {x: 155, y: 160.5},
          b2: {x: 201, y: 160.5},
          height: 8.8,
          rows: 4,
          key: 'bleacher-center',
        })}
      </g>

      {/* ===================================================================
          6. ISOMETRIC ASPHALT PARKING LOT WITH 8 COLORFUL PARKED CARS
          =================================================================== */}
      <g>
        {/* Subtle asphalt curb drop shadow */}
        <polygon
          points={`${lotA.x + 1.5},${lotA.y + 1.8} ${lotB.x + 1.5},${lotB.y + 1.8} ${lotC.x + 1.5},${lotC.y + 1.8} ${lotD.x + 1.5},${lotD.y + 1.8}`}
          fill="#4A433E"
          opacity="0.45"
        />
        {/* Asphalt lot surface */}
        <polygon
          points={`${lotA.x},${lotA.y} ${lotB.x},${lotB.y} ${lotC.x},${lotC.y} ${lotD.x},${lotD.y}`}
          fill={`url(#${pfx}-asphalt)`}
          stroke="#524B47"
          strokeWidth="0.9"
        />

        {/* Crisp white painted parking stall lines on both upper & lower rows */}
        {[0.02, 0.19, 0.36, 0.53, 0.7, 0.87, 0.99].map((u, idx) => {
          const u0 = lotPoint(u, 0.03);
          const u1 = lotPoint(u, 0.34);
          const l0 = lotPoint(u, 0.66);
          const l1 = lotPoint(u, 0.97);
          return (
            <g key={`stall-${idx}`} opacity="0.82">
              <line
                x1={u0.x}
                y1={u0.y}
                x2={u1.x}
                y2={u1.y}
                stroke="#FFFFFF"
                strokeWidth="0.65"
              />
              <line
                x1={l0.x}
                y1={l0.y}
                x2={l1.x}
                y2={l1.y}
                stroke="#FFFFFF"
                strokeWidth="0.65"
              />
            </g>
          );
        })}

        {/* Subtle dashed white centerline in driving lane */}
        {(() => {
          const m0 = lotPoint(0.06, 0.5);
          const m1 = lotPoint(0.94, 0.5);
          return (
            <line
              x1={m0.x}
              y1={m0.y}
              x2={m1.x}
              y2={m1.y}
              stroke="#E5E7EB"
              strokeWidth="0.55"
              strokeDasharray="3.5 3.5"
              opacity="0.48"
            />
          );
        })()}

        {/* 8 crisp miniature isometric parked cars */}
        {parkedCars.map((car, idx) => renderIsoCar(car, idx))}
      </g>

      {/* ===================================================================
          7. 6 TALL SLENDER STEEL FLOODLIGHT TOWERS WITH DIAGONAL SHADOWS
          =================================================================== */}
      <g>
        {/* Diagonal cast shadows on surrounding dirt/grass */}
        {lightPoles.map((lp, idx) => (
          <g key={`lps-${idx}`} opacity="0.26">
            <line
              x1={lp.x}
              y1={lp.y}
              x2={lp.x + lp.shadowDx}
              y2={lp.y + lp.shadowDy}
              stroke="#3E3622"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <ellipse
              cx={lp.x + lp.shadowDx}
              cy={lp.y + lp.shadowDy}
              rx="4.2"
              ry="1.7"
              fill="#3E3622"
            />
          </g>
        ))}

        {/* Slender steel poles & glowing multi-bulb rectangular light heads */}
        {lightPoles.map((lp, idx) => {
          const topY = lp.y - lp.h;
          return (
            <g key={`lp-${idx}`}>
              {/* Concrete footing pad */}
              <ellipse
                cx={lp.x}
                cy={lp.y}
                rx="2.3"
                ry="1.2"
                fill="#7D888F"
                stroke="#4D575E"
                strokeWidth="0.5"
              />
              {/* Slender tapered steel mast */}
              <line
                x1={lp.x}
                y1={lp.y}
                x2={lp.x}
                y2={topY + 2}
                stroke="#4A5763"
                strokeWidth="1.8"
              />
              <line
                x1={lp.x - 0.5}
                y1={lp.y - 1}
                x2={lp.x - 0.5}
                y2={topY + 2}
                stroke="#9FB0BE"
                strokeWidth="0.55"
              />
              {/* Soft bright daytime glow halo behind bulb bank */}
              <circle
                cx={lp.x}
                cy={topY}
                r="8.5"
                fill={`url(#${pfx}-bulb-glow)`}
              />
              {/* Multi-bulb rectangular floodlight fixture head */}
              <g transform={`translate(${lp.x}, ${topY}) rotate(${lp.headAngle})`}>
                <rect
                  x="-5.8"
                  y="-2.8"
                  width="11.6"
                  height="5.2"
                  rx="1"
                  fill="#3A4754"
                  stroke="#7D8F9E"
                  strokeWidth="0.6"
                />
                {[-3.6, -1.2, 1.2, 3.6].map((bx, bi) => (
                  <g key={`b-${bi}`}>
                    <circle cx={bx} cy="-1" r="0.85" fill="#FFFBEB" />
                    <circle cx={bx} cy="0.9" r="0.85" fill="#FEF08A" />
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
