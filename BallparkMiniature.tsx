import React, {useId} from 'react';
import {
  FacilityKey,
  MAX_FACILITY_LEVEL,
  STADIUM_CAPACITY_TIERS,
  THEME,
} from '../constants';
import {ConcessionsArtwork} from './ballpark/ConcessionsArtwork';
import {MedicalArtwork} from './ballpark/MedicalArtwork';
import {ScoreboardArtwork} from './ballpark/ScoreboardArtwork';
import {generateDeckCrowdDots} from './ballpark/shared';
import {StadiumSeatingLevel1Illustration} from './ballpark/StadiumSeatingLevel1Illustration';
import {StadiumSeatingLevel2Illustration} from './ballpark/StadiumSeatingLevel2Illustration';
import {StadiumSeatingLevel3Illustration} from './ballpark/StadiumSeatingLevel3Illustration';
import {StadiumSeatingLevel4Illustration} from './ballpark/StadiumSeatingLevel4Illustration';
import {StadiumSeatingLevel5Illustration} from './ballpark/StadiumSeatingLevel5Illustration';
import {StadiumSeatingLevel6Illustration} from './ballpark/StadiumSeatingLevel6Illustration';
import {TrainingArtwork} from './ballpark/TrainingArtwork';

interface BallparkMiniatureProps {
  facilityKey: FacilityKey;
  level: number; // 1..6
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  clubCode: string;
  justUpgraded?: boolean;
}

const STARS: Array<{x: number; y: number; r: number; o: number}> = [
  {x: 24, y: 18, r: 0.9, o: 0.55},
  {x: 58, y: 28, r: 1.1, o: 0.45},
  {x: 96, y: 14, r: 0.8, o: 0.65},
  {x: 138, y: 22, r: 1.0, o: 0.4},
  {x: 184, y: 16, r: 0.9, o: 0.55},
  {x: 228, y: 26, r: 1.1, o: 0.5},
  {x: 268, y: 14, r: 0.8, o: 0.6},
  {x: 298, y: 30, r: 1.0, o: 0.45},
  {x: 42, y: 46, r: 0.7, o: 0.35},
  {x: 278, y: 44, r: 0.7, o: 0.35},
];

function clampLvl(lvl: number): number {
  return Math.max(1, Math.min(MAX_FACILITY_LEVEL, Math.round(lvl)));
}

// ============================================================================
// 1. STADIUM SEATING / CAPACITY ILLUSTRATION (L1 20K -> L6 80K MEGA-BALLPARK)
//    Full-frame 360x200 2D architectural exterior/cutaway ballpark evolution
// ============================================================================

const STADIUM_STARS: Array<{x: number; y: number; r: number; o: number}> = [
  {x: 18, y: 16, r: 0.9, o: 0.6},
  {x: 48, y: 26, r: 1.1, o: 0.48},
  {x: 82, y: 12, r: 0.85, o: 0.65},
  {x: 122, y: 20, r: 1.0, o: 0.45},
  {x: 164, y: 11, r: 0.9, o: 0.58},
  {x: 204, y: 19, r: 1.05, o: 0.5},
  {x: 248, y: 13, r: 0.85, o: 0.62},
  {x: 292, y: 22, r: 1.1, o: 0.48},
  {x: 332, y: 14, r: 0.95, o: 0.58},
  {x: 344, y: 36, r: 0.8, o: 0.42},
  {x: 28, y: 44, r: 0.75, o: 0.38},
  {x: 142, y: 34, r: 0.7, o: 0.32},
  {x: 272, y: 34, r: 0.75, o: 0.36},
];

// Deterministic sold-out crowd coordinates for Level 6/6 packed stands
const L6_CROWD_DOTS = generateDeckCrowdDots([
  // Lower Infield Bowl (packed)
  {x0: 174, y0: 96, cx: 112, cy: 114, x1: 108, y1: 146, count: 22},
  {x0: 170, y0: 101, cx: 118, cy: 119, x1: 114, y1: 148, count: 20},
  {x0: 112, y0: 152, cx: 158, cy: 168, x1: 232, y1: 168, count: 24},
  // Second Deck (Club & Infield Upper)
  {x0: 186, y0: 66, cx: 88, cy: 86, x1: 72, y1: 126, count: 24},
  {x0: 182, y0: 72, cx: 94, cy: 92, x1: 80, y1: 130, count: 22},
  // Towering Third Deck
  {x0: 192, y0: 42, cx: 74, cy: 62, x1: 50, y1: 104, count: 26},
  {x0: 188, y0: 48, cx: 80, cy: 68, x1: 58, y1: 109, count: 24},
  // Outfield Lower & Wraparound Upper Pavilion
  {x0: 196, y0: 84, cx: 230, cy: 84, x1: 256, y1: 96, count: 14},
  {x0: 274, y0: 112, cx: 300, cy: 128, x1: 294, y1: 154, count: 16},
  {x0: 200, y0: 56, cx: 242, cy: 58, x1: 274, y1: 74, count: 16},
  {x0: 286, y0: 88, cx: 318, cy: 108, x1: 316, y1: 142, count: 16},
]);

function StadiumSeatingIllustration({
  level,
  primaryColor,
  secondaryColor,
  accentColor,
  clubCode,
  uid,
}: {
  level: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  clubCode: string;
  uid: string;
}) {
  if (level === 1) {
    return <StadiumSeatingLevel1Illustration uid={uid} />;
  }
  if (level === 2) {
    return <StadiumSeatingLevel2Illustration uid={uid} />;
  }
  if (level === 3) {
    return <StadiumSeatingLevel3Illustration uid={uid} />;
  }
  if (level === 4) {
    return <StadiumSeatingLevel4Illustration uid={uid} />;
  }
  if (level === 5) {
    return <StadiumSeatingLevel5Illustration uid={uid} />;
  }
  if (level === 6) {
    return <StadiumSeatingLevel6Illustration uid={uid} />;
  }

  const pfx = `cap-l${level}-${uid}`;

  // Helper: Draw a stylized architectural tree for L1 park edge & L5-L6 entrance plazas
  const renderTree = (cx: number, baseY: number, scale = 1, key: string) => (
    <g key={key}>
      <rect
        x={cx - 1.2 * scale}
        y={baseY - 7 * scale}
        width={2.4 * scale}
        height={7 * scale}
        rx="0.6"
        fill="#5C4430"
      />
      <circle
        cx={cx}
        cy={baseY - 10 * scale}
        r={5.2 * scale}
        fill="#14532D"
        stroke="#22C55E"
        strokeWidth="0.55"
        strokeOpacity="0.6"
      />
      <circle
        cx={cx - 1.4 * scale}
        cy={baseY - 11.4 * scale}
        r={2.5 * scale}
        fill="#16A34A"
        opacity="0.55"
      />
    </g>
  );

  // Helper: Render light pole/tower according to level tier
  const renderLightFixture = (
    x: number,
    baseY: number,
    height: number,
    tier: 'single' | 'four' | 'bank',
    idx: number,
  ) => {
    const topY = baseY - height;
    if (tier === 'single') {
      return (
        <g key={`lt-s-${idx}`}>
          <line
            x1={x}
            y1={baseY}
            x2={x}
            y2={topY}
            stroke="#52657A"
            strokeWidth="1.8"
          />
          <line
            x1={x - 3.5}
            y1={topY + 1}
            x2={x + 3.5}
            y2={topY + 1}
            stroke="#7B8FA6"
            strokeWidth="1.2"
          />
          <circle
            cx={x}
            cy={topY}
            r="11"
            fill={`url(#${pfx}-halo)`}
            opacity="0.6"
          />
          <circle cx={x} cy={topY} r="2.6" fill="#FEF9C3" />
          <circle cx={x} cy={topY} r="1.4" fill="#FFFFFF" />
        </g>
      );
    }

    if (tier === 'four') {
      return (
        <g key={`lt-4-${idx}`}>
          {/* Sturdy lattice steel mast */}
          <line
            x1={x - 2.2}
            y1={baseY}
            x2={x - 0.8}
            y2={topY + 3}
            stroke="#566B82"
            strokeWidth="1.1"
          />
          <line
            x1={x + 2.2}
            y1={baseY}
            x2={x + 0.8}
            y2={topY + 3}
            stroke="#566B82"
            strokeWidth="1.1"
          />
          {[0.25, 0.5, 0.75].map((f) => {
            const ry = baseY - height * f;
            return (
              <line
                key={f}
                x1={x - 1.8}
                y1={ry}
                x2={x + 1.8}
                y2={ry + 3}
                stroke="#43566B"
                strokeWidth="0.7"
              />
            );
          })}
          {/* 4-bulb crossbar head */}
          <circle
            cx={x}
            cy={topY}
            r="15"
            fill={`url(#${pfx}-halo)`}
            opacity="0.7"
          />
          <rect
            x={x - 7.5}
            y={topY - 3}
            width="15"
            height="5.5"
            rx="1.2"
            fill="#1D2B3A"
            stroke="#8BA0B5"
            strokeWidth="0.75"
          />
          {[-5, -1.7, 1.7, 5].map((dx, bi) => (
            <circle
              key={bi}
              cx={x + dx}
              cy={topY - 0.2}
              r="1.25"
              fill="#FEF9C3"
            />
          ))}
        </g>
      );
    }

    // Multi-bank LED floodlight tower (Levels 3-6)
    const bankW = level >= 5 ? 20 : 17;
    const bankH = level >= 5 ? 8.5 : 7;
    const cols = level >= 5 ? 5 : 4;
    return (
      <g key={`lt-b-${idx}`}>
        {/* Tapered steel mast with cross bracing */}
        <polygon
          points={`${x - 2.6},${baseY} ${x + 2.6},${baseY} ${x + 1.2},${topY + 3} ${x - 1.2},${topY + 3}`}
          fill="#2B3D51"
          stroke="#698099"
          strokeWidth="0.7"
        />
        <circle
          cx={x}
          cy={topY}
          r={level >= 5 ? 22 : 17}
          fill={`url(#${pfx}-halo)`}
          opacity={level >= 5 ? 0.82 : 0.68}
        />
        <rect
          x={x - bankW / 2}
          y={topY - bankH / 2}
          width={bankW}
          height={bankH}
          rx="1.5"
          fill="#162230"
          stroke="#CBD5E1"
          strokeWidth="0.85"
        />
        {[0, 1].map((row) =>
          Array.from({length: cols}).map((_, col) => {
            const lx =
              x -
              bankW / 2 +
              2.6 +
              (col * (bankW - 5.2)) / Math.max(1, cols - 1);
            const ly = topY - bankH / 2 + 2.4 + row * (bankH - 4.8);
            return (
              <circle
                key={`${row}-${col}`}
                cx={lx}
                cy={ly}
                r="1.15"
                fill="#FFFFFF"
              />
            );
          }),
        )}
      </g>
    );
  };

  // Floodlight coordinates per level
  const lightTowers: Array<{
    x: number;
    baseY: number;
    h: number;
    tier: 'single' | 'four' | 'bank';
    beamTx: number;
    beamTy: number;
  }> =
    level === 1
      ? [
          {x: 102, baseY: 132, h: 48, tier: 'single', beamTx: 168, beamTy: 138},
          {x: 258, baseY: 114, h: 46, tier: 'single', beamTx: 184, beamTy: 136},
        ]
      : level === 2
        ? [
            {x: 68, baseY: 134, h: 58, tier: 'four', beamTx: 158, beamTy: 140},
            {x: 156, baseY: 100, h: 48, tier: 'four', beamTx: 174, beamTy: 138},
            {x: 242, baseY: 102, h: 48, tier: 'four', beamTx: 196, beamTy: 136},
            {x: 282, baseY: 138, h: 52, tier: 'four', beamTx: 204, beamTy: 142},
          ]
        : level === 3
          ? [
              {x: 52, baseY: 118, h: 58, tier: 'bank', beamTx: 158, beamTy: 140},
              {x: 132, baseY: 84, h: 44, tier: 'bank', beamTx: 176, beamTy: 136},
              {x: 236, baseY: 98, h: 48, tier: 'bank', beamTx: 198, beamTy: 136},
              {x: 286, baseY: 136, h: 56, tier: 'bank', beamTx: 208, beamTy: 142},
            ]
          : level === 4
            ? [
                {x: 42, baseY: 114, h: 60, tier: 'bank', beamTx: 152, beamTy: 140},
                {x: 104, baseY: 80, h: 44, tier: 'bank', beamTx: 170, beamTy: 136},
                {x: 184, baseY: 68, h: 38, tier: 'bank', beamTx: 186, beamTy: 134},
                {x: 256, baseY: 84, h: 46, tier: 'bank', beamTx: 206, beamTy: 136},
                {x: 314, baseY: 124, h: 56, tier: 'bank', beamTx: 214, beamTy: 142},
              ]
            : level === 5
              ? [
                  {x: 34, baseY: 96, h: 56, tier: 'bank', beamTx: 150, beamTy: 140},
                  {x: 92, baseY: 62, h: 38, tier: 'bank', beamTx: 168, beamTy: 136},
                  {x: 168, baseY: 46, h: 28, tier: 'bank', beamTx: 188, beamTy: 134},
                  {x: 230, baseY: 64, h: 36, tier: 'bank', beamTx: 206, beamTy: 136},
                  {x: 332, baseY: 106, h: 58, tier: 'bank', beamTx: 216, beamTy: 142},
                ]
              : [
                  {x: 26, baseY: 92, h: 56, tier: 'bank', beamTx: 152, beamTy: 140},
                  {x: 88, baseY: 54, h: 34, tier: 'bank', beamTx: 170, beamTy: 136},
                  {x: 168, baseY: 38, h: 24, tier: 'bank', beamTx: 188, beamTy: 134},
                  {x: 234, baseY: 52, h: 30, tier: 'bank', beamTx: 206, beamTy: 136},
                  {x: 334, baseY: 96, h: 56, tier: 'bank', beamTx: 218, beamTy: 142},
                ];

  // Fireworks burst helper for Level 6/6 midnight celebration sky
  const renderFirework = (
    cx: number,
    cy: number,
    r: number,
    color: string,
    core: string,
    key: string,
  ) => (
    <g key={key}>
      <circle cx={cx} cy={cy} r={r * 1.4} fill={color} opacity="0.16" />
      {Array.from({length: 12}).map((_, i) => {
        const ang = (i / 12) * Math.PI * 2;
        const inner = r * 0.24;
        const outer = i % 2 === 0 ? r : r * 0.72;
        const x1 = cx + Math.cos(ang) * inner;
        const y1 = cy + Math.sin(ang) * inner;
        const x2 = cx + Math.cos(ang) * outer;
        const y2 = cy + Math.sin(ang) * outer;
        return (
          <g key={i}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={color}
              strokeWidth={i % 2 === 0 ? 1.15 : 0.8}
              strokeLinecap="round"
              opacity={i % 2 === 0 ? 0.92 : 0.72}
            />
            <circle
              cx={x2}
              cy={y2}
              r={i % 2 === 0 ? 1.05 : 0.75}
              fill={core}
            />
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r="1.8" fill="#FFFFFF" />
    </g>
  );

  // Crowd dot palette for L6 packed stands
  const crowdColors = [
    '#F8FAFC',
    accentColor,
    primaryColor,
    secondaryColor,
    '#FDE68A',
  ];

  // Brick arch exterior bays along the curved stadium facade (L3-L6)
  const brickArchBays =
    level >= 5
      ? [
          {x: 42, y: 142, w: 12, h: 17},
          {x: 58, y: 150, w: 13, h: 18},
          {x: 76, y: 157, w: 14, h: 18},
          {x: 96, y: 163, w: 14, h: 18},
          {x: 116, y: 168, w: 14, h: 18},
          {x: 136, y: 172, w: 14, h: 18},
          {x: 156, y: 174, w: 14, h: 18},
          {x: 176, y: 175, w: 14, h: 18},
          {x: 196, y: 175, w: 14, h: 18},
          {x: 216, y: 174, w: 14, h: 18},
          {x: 236, y: 172, w: 14, h: 17},
          {x: 256, y: 169, w: 13, h: 16},
        ]
      : level === 4
        ? [
            {x: 52, y: 145, w: 12, h: 16},
            {x: 68, y: 153, w: 13, h: 17},
            {x: 86, y: 160, w: 14, h: 17},
            {x: 106, y: 166, w: 14, h: 17},
            {x: 126, y: 170, w: 14, h: 17},
            {x: 146, y: 173, w: 14, h: 17},
            {x: 166, y: 174, w: 14, h: 17},
            {x: 186, y: 174, w: 14, h: 17},
            {x: 206, y: 172, w: 13, h: 17},
            {x: 226, y: 169, w: 13, h: 16},
          ]
        : [
            {x: 62, y: 149, w: 12, h: 15},
            {x: 78, y: 156, w: 13, h: 16},
            {x: 96, y: 162, w: 13, h: 16},
            {x: 115, y: 167, w: 13, h: 16},
            {x: 134, y: 170, w: 13, h: 16},
            {x: 153, y: 172, w: 13, h: 16},
            {x: 172, y: 172, w: 13, h: 16},
            {x: 191, y: 170, w: 12, h: 15},
          ];

  return (
    <svg
      viewBox="0 0 360 200"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full block"
      role="img"
      aria-label={`Stadium Seating capacity illustration level ${level} of ${MAX_FACILITY_LEVEL}`}>
      <defs>
        {/* Twilight-to-Midnight Stadium Sky */}
        <linearGradient id={`${pfx}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop
            offset="0%"
            stopColor={level >= 5 ? '#040914' : level >= 3 ? '#07101F' : '#0B1728'}
          />
          <stop
            offset="58%"
            stopColor={level >= 5 ? '#0D1B33' : level >= 3 ? '#12243E' : '#18304D'}
          />
          <stop
            offset="100%"
            stopColor={primaryColor}
            stopOpacity={0.2 + level * 0.045}
          />
        </linearGradient>

        {/* Stadium Ground / Campus Horizon */}
        <linearGradient id={`${pfx}-ground`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#172638" />
          <stop offset="50%" stopColor="#101B29" />
          <stop offset="100%" stopColor="#080E16" />
        </linearGradient>

        {/* Lush Mowed Ballpark Grass */}
        <linearGradient id={`${pfx}-turf`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#15803D" />
          <stop offset="52%" stopColor="#1EA154" />
          <stop offset="100%" stopColor="#116937" />
        </linearGradient>

        {/* Warm Infield Clay */}
        <linearGradient id={`${pfx}-dirt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#CC925A" />
          <stop offset="100%" stopColor="#9A6638" />
        </linearGradient>

        {/* Architectural Concrete Facade */}
        <linearGradient id={`${pfx}-concrete`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5D7289" />
          <stop offset="48%" stopColor="#3B4E63" />
          <stop offset="100%" stopColor="#223142" />
        </linearGradient>

        {/* Classic Ballpark Brick Masonry */}
        <linearGradient id={`${pfx}-brick`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#944337" />
          <stop offset="55%" stopColor="#6D2D25" />
          <stop offset="100%" stopColor="#461A16" />
        </linearGradient>

        {/* Recessed Seating Bowl Depth */}
        <linearGradient id={`${pfx}-bowl`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#354C66" />
          <stop offset="100%" stopColor="#1A293A" />
        </linearGradient>

        {/* Upper Deck Concrete/Steel Tier */}
        <linearGradient id={`${pfx}-upper`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#415B76" />
          <stop offset="100%" stopColor="#203144" />
        </linearGradient>

        {/* Glowing Glass Luxury Suites (L4-L6) */}
        <linearGradient id={`${pfx}-suite`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>

        {/* Retractable Canopy Metallic Roof (L6) */}
        <linearGradient id={`${pfx}-canopy`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#CBD5E1" stopOpacity="0.92" />
          <stop offset="45%" stopColor="#64748B" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#1E293B" stopOpacity="0.95" />
        </linearGradient>

        {/* Jumbotron HD Display Glow (L5-L6) */}
        <linearGradient id={`${pfx}-screen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0C4A6E" />
          <stop offset="50%" stopColor="#072B47" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>

        {/* Floodlight Light-Cone Beam */}
        <linearGradient id={`${pfx}-beam`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FEF9C3" stopOpacity="0.65" />
          <stop offset="65%" stopColor="#FEF9C3" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#FEF9C3" stopOpacity="0" />
        </linearGradient>

        {/* Skyward Spotlight Cone (L5-L6) */}
        <linearGradient id={`${pfx}-skybeam`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#FEF9C3" stopOpacity="0.42" />
          <stop offset="60%" stopColor={accentColor} stopOpacity="0.14" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>

        {/* Lamp & Stadium Glow Halo */}
        <radialGradient id={`${pfx}-halo`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FEF9C3" stopOpacity="0.9" />
          <stop offset="45%" stopColor="#FDE68A" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
        </radialGradient>

        {/* Atmospheric Ballpark Horizon Glow */}
        <radialGradient id={`${pfx}-atmo`} cx="50%" cy="62%" r="54%">
          <stop
            offset="0%"
            stopColor={accentColor}
            stopOpacity={0.14 + level * 0.03}
          />
          <stop
            offset="55%"
            stopColor={primaryColor}
            stopOpacity={0.08 + level * 0.018}
          />
          <stop offset="100%" stopColor="#07101C" stopOpacity="0" />
        </radialGradient>

        {/* LED Ribbon Glow (L6) */}
        <linearGradient id={`${pfx}-ribbon`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={accentColor} />
          <stop offset="32%" stopColor="#FBBF24" />
          <stop offset="68%" stopColor={accentColor} />
          <stop offset="100%" stopColor={secondaryColor} />
        </linearGradient>

        {/* Outfield Grass Clip for Crisp Mowed Stripes */}
        <clipPath id={`${pfx}-field-clip`}>
          <path d="M 136 148 L 184 100 Q 248 98, 272 126 Q 280 144, 268 160 Z" />
        </clipPath>
      </defs>

      {/* ===================================================================
          1. SKY, STARS, METROPOLIS HORIZON & ATMOSPHERIC GLOW
          =================================================================== */}
      <rect x="0" y="0" width="360" height="156" fill={`url(#${pfx}-sky)`} />
      <rect x="0" y="0" width="360" height="162" fill={`url(#${pfx}-atmo)`} />

      {/* Crisp Night Sky Stars */}
      {STADIUM_STARS.map((st, idx) => (
        <circle
          key={idx}
          cx={st.x}
          cy={st.y}
          r={st.r}
          fill="#E2E8F0"
          opacity={st.o}
        />
      ))}

      {/* Subtle Distant City Skyline Silhouette (L4-L6 Metropolis Context) */}
      {level >= 4 && (
        <g opacity={level >= 5 ? 0.36 : 0.2}>
          <rect x="6" y="108" width="16" height="44" fill="#0F1C2E" />
          <rect x="24" y="96" width="14" height="56" fill="#132238" />
          <rect x="318" y="94" width="15" height="58" fill="#132238" />
          <rect x="335" y="106" width="19" height="46" fill="#0F1C2E" />
          {level >= 5 && (
            <>
              <rect x="10" y="114" width="2" height="2" fill="#FDE68A" />
              <rect x="15" y="122" width="2" height="2" fill="#7DD3FC" />
              <rect x="28" y="104" width="2" height="2" fill="#FDE68A" />
              <rect x="323" y="102" width="2" height="2" fill="#FDE68A" />
              <rect x="341" y="114" width="2" height="2" fill="#7DD3FC" />
            </>
          )}
        </g>
      )}

      {/* L6 Crossing Searchlight / Spotlight Beams & Fireworks Bursts */}
      {level >= 6 && (
        <g>
          <polygon
            points="72,62 90,62 178,0 132,0"
            fill={`url(#${pfx}-skybeam)`}
            opacity="0.72"
          />
          <polygon
            points="270,62 288,62 224,0 178,0"
            fill={`url(#${pfx}-skybeam)`}
            opacity="0.72"
          />
          <polygon
            points="166,40 192,40 248,0 124,0"
            fill={`url(#${pfx}-skybeam)`}
            opacity="0.4"
          />
          {renderFirework(76, 22, 14, '#FDE047', '#FFFFFF', 'fw-left')}
          {renderFirework(182, 14, 12, accentColor, '#FEF9C3', 'fw-mid')}
          {renderFirework(288, 20, 15, '#FB7185', '#FEF08A', 'fw-right')}
        </g>
      )}

      {/* L5 Dramatic Upward Skyward Stadium Lighting Beams */}
      {level === 5 && (
        <g opacity="0.65">
          <polygon
            points="30,42 42,42 92,0 56,0"
            fill={`url(#${pfx}-skybeam)`}
          />
          <polygon
            points="162,20 176,20 202,0 144,0"
            fill={`url(#${pfx}-skybeam)`}
          />
          <polygon
            points="324,50 338,50 318,0 282,0"
            fill={`url(#${pfx}-skybeam)`}
          />
        </g>
      )}

      {/* ===================================================================
          2. GROUND HORIZON & EXPANDING PERSPECTIVE DROP SHADOW
          =================================================================== */}
      <rect x="0" y="152" width="360" height="48" fill={`url(#${pfx}-ground)`} />
      <line
        x1="0"
        y1="152"
        x2="360"
        y2="152"
        stroke="#273B50"
        strokeWidth="1"
      />

      {/* Grounded Stadium Footprint Shadow */}
      <ellipse
        cx="180"
        cy={level >= 5 ? 174 : 166}
        rx={98 + level * 11.5}
        ry={16 + level * 2.4}
        fill="#03070E"
        opacity="0.64"
      />

      {/* ===================================================================
          3. L5 & L6 MASSIVE GLOWING OUTFIELD SCOREBOARD / JUMBOTRON STRUCTURE
          =================================================================== */}
      {level >= 5 && (
        <g>
          {/* Steel Support Truss Legs behind Center Field */}
          {[250, 304].map((tx, idx) => (
            <g key={`jb-leg-${idx}`}>
              <rect
                x={tx}
                y="84"
                width="7"
                height="34"
                fill="#1D2D40"
                stroke="#475569"
                strokeWidth="0.7"
              />
              <line
                x1={tx}
                y1="88"
                x2={tx + 7}
                y2="98"
                stroke="#64748B"
                strokeWidth="0.7"
              />
              <line
                x1={tx + 7}
                y1="98"
                x2={tx}
                y2="108"
                stroke="#64748B"
                strokeWidth="0.7"
              />
            </g>
          ))}
          {/* Backlit Jumbotron Halo */}
          <ellipse
            cx="280"
            cy="64"
            rx="54"
            ry="28"
            fill={accentColor}
            opacity={level === 6 ? 0.24 : 0.16}
          />
          {/* Jumbotron Outer Steel Housing */}
          <rect
            x="236"
            y="38"
            width="88"
            height="48"
            rx="3.5"
            fill="#0A131E"
            stroke={accentColor}
            strokeWidth={level === 6 ? 1.8 : 1.3}
          />
          {/* Team-Color Marquee Header Crown */}
          <rect
            x="244"
            y="31"
            width="72"
            height="9"
            rx="2"
            fill={primaryColor}
            stroke={level === 6 ? '#FBBF24' : accentColor}
            strokeWidth="1"
          />
          <text
            x="280"
            y="38"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="6.5"
            fontWeight="800"
            fontFamily={THEME.fontDisplay}
            letterSpacing="0.08em">
            {clubCode} STADIUM HD
          </text>
          {/* Glowing HD Screen Interior */}
          <rect
            x="240"
            y="42"
            width="80"
            height="36"
            rx="2"
            fill={`url(#${pfx}-screen)`}
            stroke="#38BDF8"
            strokeWidth="0.7"
          />
          {/* Scoreboard Line Graphics */}
          <rect
            x="244"
            y="46"
            width="24"
            height="28"
            rx="1.2"
            fill="#0D2238"
            stroke="#1E4A73"
            strokeWidth="0.6"
          />
          <rect
            x="271"
            y="46"
            width="45"
            height="15"
            rx="1.2"
            fill={primaryColor}
            fillOpacity="0.45"
            stroke={accentColor}
            strokeWidth="0.6"
          />
          <text
            x="293.5"
            y="56"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="7"
            fontWeight="800"
            fontFamily={THEME.fontDisplay}>
            LIVE · {clubCode}
          </text>
          {/* Line Score Bars */}
          <rect x="247" y="50" width="18" height="3" rx="0.8" fill={accentColor} />
          <rect x="247" y="56" width="15" height="2.6" rx="0.8" fill="#94A3B8" />
          <rect x="247" y="62" width="17" height="2.6" rx="0.8" fill="#FBBF24" />
          <rect x="247" y="68" width="13" height="2.6" rx="0.8" fill="#34D399" />
          <rect x="273" y="65" width="41" height="4" rx="1" fill="#10B981" opacity="0.85" />
          <rect x="273" y="71" width="31" height="2.5" rx="0.8" fill="#FDE68A" opacity="0.8" />
          {/* Lower Jumbotron LED Strip */}
          <rect
            x="240"
            y="80"
            width="80"
            height="3.5"
            rx="1"
            fill={level === 6 ? `url(#${pfx}-ribbon)` : primaryColor}
          />
        </g>
      )}

      {/* ===================================================================
          4. OUTFIELD SEATING PAVILIONS (L4-L5) & 360° WRAPAROUND UPPER DECK (L6)
          =================================================================== */}
      {/* L6 Full 360-Degree Wraparound Outfield Upper Deck Cauldron */}
      {level >= 6 && (
        <g>
          {/* Left-Center to Right-Center Upper Outfield Wraparound Tier */}
          <path
            d="M 186 44 Q 248 44, 294 74 Q 332 100, 330 144 L 310 150 Q 312 114, 280 90 Q 242 64, 188 64 Z"
            fill={`url(#${pfx}-upper)`}
            stroke="#647D99"
            strokeWidth="1"
          />
          {/* Outfield Upper Seating Step Lines */}
          <path
            d="M 190 50 Q 246 50, 290 79 Q 324 103, 323 145"
            fill="none"
            stroke="#1A293B"
            strokeWidth="1.2"
          />
          <path
            d="M 190 57 Q 244 57, 285 84 Q 317 107, 316 147"
            fill="none"
            stroke="#1A293B"
            strokeWidth="1.2"
          />
          {/* Glowing Outfield Upper LED Ribbon Fascia */}
          <path
            d="M 188 63 Q 242 63, 280 89 Q 312 113, 310 149"
            fill="none"
            stroke={`url(#${pfx}-ribbon)`}
            strokeWidth="2.4"
          />
        </g>
      )}

      {/* L4-L6 Left-Field & Right-Field Outfield Bleacher Pavilions */}
      {level >= 4 && (
        <g>
          {/* Left-Field Bleacher Pavilion behind LF Wall */}
          <path
            d="M 184 74 Q 228 73, 260 90 L 254 106 Q 226 93, 184 96 Z"
            fill={`url(#${pfx}-bowl)`}
            stroke="#4E6782"
            strokeWidth="0.9"
          />
          <path
            d="M 185 81 Q 227 80, 257 95"
            fill="none"
            stroke="#1A2838"
            strokeWidth="1.1"
          />
          <path
            d="M 185 88 Q 226 87, 255 100"
            fill="none"
            stroke="#1A2838"
            strokeWidth="1.1"
          />
          {/* LF Pavilion Team Banner Trim */}
          <path
            d="M 184 95 Q 226 92, 254 105"
            fill="none"
            stroke={primaryColor}
            strokeWidth="2.2"
          />
          <path
            d="M 184 74 Q 228 73, 260 90"
            fill="none"
            stroke="#94A3B8"
            strokeWidth="1"
          />

          {/* Right-Field Bleacher Pavilion behind RF Wall */}
          <path
            d="M 272 104 Q 312 122, 310 158 L 270 162 Q 282 142, 268 122 Z"
            fill={`url(#${pfx}-bowl)`}
            stroke="#4E6782"
            strokeWidth="0.9"
          />
          <path
            d="M 274 111 Q 305 126, 302 158"
            fill="none"
            stroke="#1A2838"
            strokeWidth="1.1"
          />
          <path
            d="M 272 117 Q 296 130, 293 159"
            fill="none"
            stroke="#1A2838"
            strokeWidth="1.1"
          />
          {/* RF Pavilion Team Banner Trim & Railing */}
          <path
            d="M 270 123 Q 286 136, 282 160"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.8"
          />
          <path
            d="M 272 104 Q 312 122, 310 158"
            fill="none"
            stroke="#94A3B8"
            strokeWidth="1"
          />
          {/* RF Pavilion Exterior Retaining Wall */}
          <path
            d="M 310 158 L 310 171 L 268 175 L 268 162 Z"
            fill={`url(#${pfx}-brick)`}
            stroke="#3A1815"
            strokeWidth="0.8"
          />
        </g>
      )}

      {/* ===================================================================
          5. MAIN INFIELD STADIUM BOWL TIERS (GROWING FROM L1 -> L6)
          =================================================================== */}

      {/* L5 & L6 Towering Third Upper-Deck Tier Soaring Upward */}
      {level >= 5 && (
        <g>
          {/* Rear Outer Structural Rim of 3rd Deck */}
          <path
            d="M 194 34 Q 108 36, 62 72 Q 30 98, 28 134 L 46 136 Q 52 102, 82 78 Q 122 52, 194 52 Z"
            fill={`url(#${pfx}-upper)`}
            stroke="#738EA8"
            strokeWidth="1"
          />
          {/* 3rd Deck Stepped Seating Rows */}
          <path
            d="M 193 40 Q 112 42, 68 76 Q 38 100, 35 134"
            fill="none"
            stroke="#192838"
            strokeWidth="1.2"
          />
          <path
            d="M 193 46 Q 116 48, 74 80 Q 45 103, 41 135"
            fill="none"
            stroke="#192838"
            strokeWidth="1.2"
          />
          {/* 3rd Deck Structural Aisle Ribs */}
          {[74, 102, 134, 166].map((rx, i) => (
            <line
              key={`d3-aisle-${i}`}
              x1={rx}
              y1={42 + Math.max(0, (140 - rx) * 0.42)}
              x2={rx + 8}
              y2={58 + Math.max(0, (140 - rx) * 0.36)}
              stroke="#14202E"
              strokeWidth="1"
              opacity="0.7"
            />
          ))}
          {/* 3rd Deck Overhang Shadow onto 2nd Deck */}
          <path
            d="M 194 52 Q 122 52, 82 78 Q 52 102, 46 136 L 52 138 Q 58 106, 86 84 Q 124 59, 194 59 Z"
            fill="#07101A"
            opacity="0.6"
          />
          {/* 3rd Deck Fascia (Team Trim at L5 -> Glowing LED Ribbon at L6) */}
          <path
            d="M 194 52 Q 122 52, 82 78 Q 52 102, 46 136"
            fill="none"
            stroke={level === 6 ? `url(#${pfx}-ribbon)` : accentColor}
            strokeWidth={level === 6 ? 2.6 : 2}
          />
          {/* L5 Roofline Pennants atop 3rd Deck (L6 has Canopy Roof) */}
          {level === 5 &&
            [68, 96, 126, 156, 184].map((px, i) => {
              const py = 36 + Math.max(0, (150 - px) * 0.38);
              return (
                <g key={`p5-${i}`}>
                  <line
                    x1={px}
                    y1={py}
                    x2={px}
                    y2={py - 11}
                    stroke="#CBD5E1"
                    strokeWidth="0.9"
                  />
                  <polygon
                    points={`${px},${py - 11} ${px + 9},${py - 8.5} ${px},${py - 6}`}
                    fill={i % 2 === 0 ? accentColor : secondaryColor}
                  />
                </g>
              );
            })}
        </g>
      )}

      {/* L3-L6 Full Second Upper-Deck Tier Curving Around Infield (Extends to Foul Poles at L4+) */}
      {level >= 3 && (
        <g>
          {/* Second Deck Main Tier */}
          <path
            d={
              level >= 4
                ? 'M 192 60 Q 118 62, 78 90 Q 48 112, 44 146 L 68 150 Q 74 120, 102 98 Q 134 78, 190 78 Z'
                : 'M 176 70 Q 116 74, 80 100 Q 56 118, 54 146 L 76 149 Q 82 124, 106 106 Q 134 88, 174 88 Z'
            }
            fill={`url(#${pfx}-upper)`}
            stroke="#5D7792"
            strokeWidth="1"
          />
          {/* Second Deck Stepped Seating Rows */}
          <path
            d={
              level >= 4
                ? 'M 191 66 Q 122 68, 84 94 Q 56 115, 52 147'
                : 'M 175 76 Q 120 80, 86 104 Q 64 121, 61 147'
            }
            fill="none"
            stroke="#182737"
            strokeWidth="1.2"
          />
          <path
            d={
              level >= 4
                ? 'M 190 72 Q 127 73, 92 97 Q 65 117, 60 148'
                : 'M 174 82 Q 126 85, 94 107 Q 72 123, 69 148'
            }
            fill="none"
            stroke="#182737"
            strokeWidth="1.2"
          />
          {/* Recessed Concourse Shadow under 2nd Deck Overhang */}
          <path
            d={
              level >= 4
                ? 'M 190 78 Q 134 78, 102 98 Q 74 120, 68 150 L 76 153 Q 82 126, 108 106 Q 138 87, 190 86 Z'
                : 'M 174 88 Q 134 88, 106 106 Q 82 124, 76 149 L 84 152 Q 90 129, 112 113 Q 138 97, 174 96 Z'
            }
            fill="#07101A"
            opacity="0.65"
          />
          {/* Second Deck Fascia Trim (Team Color at L3-L5, Glowing LED Ribbon at L6) */}
          <path
            d={
              level >= 4
                ? 'M 190 78 Q 134 78, 102 98 Q 74 120, 68 150'
                : 'M 174 88 Q 134 88, 106 106 Q 82 124, 76 149'
            }
            fill="none"
            stroke={level === 6 ? `url(#${pfx}-ribbon)` : primaryColor}
            strokeWidth={level === 6 ? 2.8 : 2.6}
          />
          {level < 6 && (
            <path
              d={
                level >= 4
                  ? 'M 190 76.5 Q 134 76.5, 102 96.5 Q 74 118.5, 68 148.5'
                  : 'M 174 86.5 Q 134 86.5, 106 104.5 Q 82 122.5, 76 147.5'
              }
              fill="none"
              stroke={accentColor}
              strokeWidth="0.95"
              opacity="0.9"
            />
          )}

          {/* L3 Roofline Banners & Fluttering Pennant Flags along 2nd Deck */}
          {(level === 3 || level === 4) &&
            (level === 3
              ? [66, 92, 118, 144, 168]
              : [56, 84, 114, 146, 178]
            ).map((px, i) => {
              const py =
                level === 3
                  ? 72 + Math.max(0, (148 - px) * 0.44)
                  : 62 + Math.max(0, (150 - px) * 0.44);
              return (
                <g key={`p34-${i}`}>
                  <line
                    x1={px}
                    y1={py}
                    x2={px}
                    y2={py - 11}
                    stroke="#E2E8F0"
                    strokeWidth="0.95"
                  />
                  <polygon
                    points={`${px},${py - 11} ${px + 9.5},${py - 8.2} ${px},${py - 5.5}`}
                    fill={
                      i % 3 === 0
                        ? accentColor
                        : i % 3 === 1
                          ? primaryColor
                          : secondaryColor
                    }
                  />
                </g>
              );
            })}

          {/* L4-L6 Glowing Glass-Fronted Luxury Suite Band Sandwiched Between Lower & Upper Decks */}
          {level >= 4 && (
            <g>
              <path
                d="M 188 80 Q 135 81, 104 101 Q 77 122, 71 150 L 79 152 Q 85 127, 110 109 Q 139 90, 188 89 Z"
                fill={`url(#${pfx}-suite)`}
                opacity="0.92"
              />
              {/* Metallic Suite Window Frame Trim */}
              <path
                d="M 188 80 Q 135 81, 104 101 Q 77 122, 71 150"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="0.9"
              />
              <path
                d="M 188 89 Q 139 90, 110 109 Q 85 127, 79 152"
                fill="none"
                stroke="#94A3B8"
                strokeWidth="0.9"
              />
              {/* Dark Vertical Luxury Suite Mullions */}
              {[
                {x1: 174, y1: 81, x2: 175, y2: 89},
                {x1: 158, y1: 83, x2: 160, y2: 91},
                {x1: 142, y1: 87, x2: 145, y2: 95},
                {x1: 126, y1: 92, x2: 130, y2: 100},
                {x1: 112, y1: 99, x2: 117, y2: 107},
                {x1: 98, y1: 108, x2: 104, y2: 115},
                {x1: 87, y1: 119, x2: 94, y2: 125},
                {x1: 79, y1: 132, x2: 86, y2: 136},
              ].map((m, mi) => (
                <line
                  key={`sm-${mi}`}
                  x1={m.x1}
                  y1={m.y1}
                  x2={m.x2}
                  y2={m.y2}
                  stroke="#1E293B"
                  strokeWidth="1.2"
                />
              ))}
            </g>
          )}
        </g>
      )}

      {/* L2-L6 Permanent Concrete Lower Bowl Wraparound (1st Base around Home to 3rd Base) */}
      {level >= 2 && (
        <g>
          {/* Lower Seating Bowl Arc */}
          <path
            d={
              level >= 4
                ? 'M 186 88 Q 136 90, 108 110 Q 82 130, 82 152 Q 112 172, 186 175 L 266 168 L 264 159 L 184 164 Q 124 162, 104 148 Q 108 128, 134 114 Q 158 102, 184 100 Z'
                : 'M 178 93 Q 132 98, 106 116 Q 84 134, 86 152 Q 114 169, 182 171 L 216 168 L 212 158 L 176 161 Q 122 159, 106 148 Q 110 130, 134 116 Q 156 105, 178 101 Z'
            }
            fill={`url(#${pfx}-bowl)`}
            stroke="#516A85"
            strokeWidth="0.9"
          />
          {/* Lower Bowl Stepped Seating Lines */}
          <path
            d="M 182 94 Q 134 99, 111 118 Q 92 134, 94 150 Q 120 165, 184 168"
            fill="none"
            stroke="#162332"
            strokeWidth="1.2"
          />
          <path
            d="M 183 98 Q 138 103, 117 121 Q 100 135, 101 149 Q 126 162, 184 164"
            fill="none"
            stroke="#162332"
            strokeWidth="1"
          />
          {/* Crisp Team-Color Lower Bowl Field Wall Trim */}
          <path
            d="M 183 100 Q 144 107, 122 124 Q 106 138, 106 149 Q 130 160, 186 162"
            fill="none"
            stroke={primaryColor}
            strokeWidth="2.2"
          />
        </g>
      )}

      {/* L2 Small Pitched Press Box Perched Cleanly Atop the Concrete Grandstand Behind Home Plate */}
      {level === 2 && (
        <g>
          {/* Press Box Structural Support Posts */}
          <line x1="80" y1="112" x2="80" y2="120" stroke="#64748B" strokeWidth="1.6" />
          <line x1="116" y1="100" x2="116" y2="108" stroke="#64748B" strokeWidth="1.6" />
          {/* Press Box Body */}
          <polygon
            points="72,115 122,99 122,112 72,126"
            fill="#2B3E52"
            stroke="#7B93AB"
            strokeWidth="0.9"
          />
          {/* Pitched Roof Overhang */}
          <polygon
            points="68,116 97,94 126,98 122,102 72,116"
            fill={primaryColor}
            stroke={accentColor}
            strokeWidth="1"
          />
          {/* Illuminated Broadcast Windows */}
          {[0, 1, 2, 3].map((wi) => {
            const wx = 77 + wi * 10.5;
            const wy = 114.5 - wi * 3.2;
            return (
              <polygon
                key={`pbw-${wi}`}
                points={`${wx},${wy} ${wx + 7.5},${wy - 2.3} ${wx + 7.5},${wy + 3.8} ${wx},${wy + 6}`}
                fill="#FDE68A"
                stroke="#1E293B"
                strokeWidth="0.6"
              />
            );
          })}
          {/* Mini Radio Mast */}
          <line x1="97" y1="94" x2="97" y2="85" stroke="#94A3B8" strokeWidth="0.9" />
          <circle cx="97" cy="84.5" r="1.3" fill="#F87171" />
        </g>
      )}

      {/* ===================================================================
          6. LUSH GREEN PLAYING FIELD, INFIELD DIAMOND & OUTFIELD FENCE / WALL
          =================================================================== */}
      <g>
        {/* L1 Gentle Grassy Berms Sloping Down Both Left & Right Foul Lines */}
        {level === 1 && (
          <g>
            {/* Left-Line Grassy Berm */}
            <path
              d="M 118 128 Q 144 102, 184 94 L 184 102 L 136 148 Z"
              fill="#14532D"
              stroke="#1E6B3E"
              strokeWidth="0.8"
            />
            <path
              d="M 130 123 Q 152 106, 178 99"
              fill="none"
              stroke="#22C55E"
              strokeWidth="0.8"
              opacity="0.35"
            />
            {/* Right-Line Grassy Berm */}
            <path
              d="M 142 152 L 268 160 L 254 170 Q 194 172, 146 164 Z"
              fill="#14532D"
              stroke="#1E6B3E"
              strokeWidth="0.8"
            />
            <path
              d="M 164 162 Q 204 165, 250 165"
              fill="none"
              stroke="#22C55E"
              strokeWidth="0.8"
              opacity="0.35"
            />
            {/* Cozy Park Trees Beyond the Outfield Fence */}
            {renderTree(206, 98, 0.9, 'l1-t1')}
            {renderTree(228, 99, 1.05, 'l1-t2')}
            {renderTree(274, 118, 0.95, 'l1-t3')}
            {renderTree(286, 144, 0.85, 'l1-t4')}
          </g>
        )}

        {/* Base Outfield Grass */}
        <path
          d="M 136 148 L 184 100 Q 248 98, 272 126 Q 280 144, 268 160 Z"
          fill={`url(#${pfx}-turf)`}
        />

        {/* Crisp Alternating Mowed Outfield Grass Stripes */}
        <g clipPath={`url(#${pfx}-field-clip)`}>
          {[0, 1, 2, 3, 4, 5, 6].map((si) => (
            <polygon
              key={`mow-${si}`}
              points={`${134 + si * 22},94 ${145 + si * 22},94 ${128 + si * 22},168 ${117 + si * 22},168`}
              fill="#FFFFFF"
              opacity="0.075"
            />
          ))}
        </g>

        {/* Dirt Warning Track Arc */}
        <path
          d="M 184 102 Q 245 100, 269 127 Q 277 144, 266 158"
          fill="none"
          stroke="#9E6A3E"
          strokeWidth="3.2"
          opacity="0.72"
        />

        {/* Warm Infield Dirt Cutout */}
        <path
          d="M 131 148 L 154 124 Q 182 117, 203 130 Q 205 144, 178 156 L 136 152 Z"
          fill={`url(#${pfx}-dirt)`}
          stroke="#7E512B"
          strokeWidth="0.7"
        />

        {/* Inner Infield Grass Diamond */}
        <polygon
          points="146,146 158,132 186,133 172,149"
          fill="#1B974F"
          stroke="#15803D"
          strokeWidth="0.6"
        />

        {/* Pitcher's Mound & Rubber */}
        <ellipse cx="166" cy="140" rx="5" ry="2.8" fill="#C9905B" />
        <rect x="164.5" y="139.5" width="3" height="1" fill="#F8FAFC" />

        {/* Crisp White Foul Lines */}
        <line
          x1="136"
          y1="148"
          x2="184"
          y2="100"
          stroke="#FFFFFF"
          strokeWidth="1.05"
          opacity="0.88"
        />
        <line
          x1="136"
          y1="148"
          x2="268"
          y2="160"
          stroke="#FFFFFF"
          strokeWidth="1.05"
          opacity="0.88"
        />

        {/* Crisp White Bases & Home Plate */}
        <rect
          x="154.5"
          y="126.5"
          width="3.4"
          height="3.4"
          transform="rotate(45 156.2 128.2)"
          fill="#FFFFFF"
        />
        <rect
          x="192"
          y="130.5"
          width="3.4"
          height="3.4"
          transform="rotate(45 193.7 132.2)"
          fill="#FFFFFF"
        />
        <rect
          x="172.5"
          y="150.5"
          width="3.4"
          height="3.4"
          transform="rotate(45 174.2 152.2)"
          fill="#FFFFFF"
        />
        <polygon
          points="134.5,146.5 137.5,146.5 138,148.5 136,150 134,148.5"
          fill="#FFFFFF"
        />

        {/* L1 Simple Chain-Link Outfield Fence vs L2+ Solid Stadium Outfield Wall */}
        {level === 1 ? (
          <g>
            {/* Semi-translucent Chain-Link Fence Mesh Band */}
            <path
              d="M 184 100 Q 248 98, 272 126 Q 280 144, 268 160 L 268 153 Q 279 138, 271 120 Q 248 92, 184 94 Z"
              fill="#CBD5E1"
              fillOpacity="0.16"
            />
            {/* Fine Crisscross Mesh Lines */}
            <path
              d="M 184 97 Q 248 95, 271.5 123 Q 279.5 141, 268 156.5"
              fill="none"
              stroke="#CBD5E1"
              strokeWidth="1.6"
              strokeDasharray="2 2"
              opacity="0.7"
            />
            <path
              d="M 184 95.5 Q 248 93.5, 271.5 121.5 Q 279.5 139.5, 268 155"
              fill="none"
              stroke="#94A3B8"
              strokeWidth="1.2"
              strokeDasharray="1.5 2.5"
              opacity="0.65"
            />
            {/* Top Metal Rail */}
            <path
              d="M 184 94 Q 248 92, 271 120 Q 279 138, 268 153"
              fill="none"
              stroke="#CBD5E1"
              strokeWidth="1.15"
            />
            {/* Chain-Link Fence Posts */}
            {[
              {x: 196, y: 94},
              {x: 214, y: 94},
              {x: 232, y: 97},
              {x: 250, y: 103},
              {x: 265, y: 113},
              {x: 274, y: 129},
              {x: 274, y: 145},
            ].map((fp, fi) => (
              <line
                key={`fp-${fi}`}
                x1={fp.x}
                y1={fp.y}
                x2={fp.x}
                y2={fp.y + 6.5}
                stroke="#94A3B8"
                strokeWidth="0.95"
              />
            ))}
          </g>
        ) : (
          <g>
            {/* Solid Padded Stadium-Green Outfield Wall */}
            <path
              d="M 184 100 Q 248 98, 272 126 Q 280 144, 268 160 L 268 152 Q 279 136, 271 118 Q 248 90, 184 92 Z"
              fill="#0D4A2E"
              stroke="#14532D"
              strokeWidth="0.8"
            />
            {/* Bright Yellow Home-Run Top Line */}
            <path
              d="M 184 92 Q 248 90, 271 118 Q 279 136, 268 152"
              fill="none"
              stroke="#FACC15"
              strokeWidth="1.3"
            />
            {/* Crisp Outfield Distance Markers */}
            <text
              x="196"
              y="98"
              fill="#E2E8F0"
              fontSize="4.6"
              fontWeight="700"
              fontFamily={THEME.fontMono}>
              330
            </text>
            <text
              x="248"
              y="107"
              fill="#E2E8F0"
              fontSize="4.6"
              fontWeight="700"
              fontFamily={THEME.fontMono}>
              405
            </text>
            <text
              x="266"
              y="148"
              fill="#E2E8F0"
              fontSize="4.6"
              fontWeight="700"
              fontFamily={THEME.fontMono}>
              325
            </text>
            {/* Center-Field Batter's Eye (L2-L4; L5-L6 have giant Jumbotron above) */}
            {level >= 2 && level <= 4 && (
              <g>
                <polygon
                  points="238,88 264,99 264,111 238,100"
                  fill="#082719"
                  stroke={level >= 3 ? accentColor : '#22C55E'}
                  strokeWidth="0.8"
                />
                {level >= 3 && (
                  <text
                    x="251"
                    y="102"
                    textAnchor="middle"
                    fill={accentColor}
                    fontSize="5.5"
                    fontWeight="800"
                    fontFamily={THEME.fontDisplay}>
                    {clubCode}
                  </text>
                )}
              </g>
            )}
          </g>
        )}

        {/* Bright Yellow Foul Poles (LF & RF) */}
        <line
          x1="184"
          y1="100"
          x2="184"
          y2={level >= 4 ? 72 : 80}
          stroke="#FACC15"
          strokeWidth="1.5"
        />
        <line
          x1="268"
          y1="160"
          x2="268"
          y2={level >= 4 ? 128 : 136}
          stroke="#FACC15"
          strokeWidth="1.5"
        />
      </g>

      {/* ===================================================================
          7. L1 MODEST WOODEN/METAL BLEACHER BEHIND HOME PLATE & SIMPLE DUGOUTS
          =================================================================== */}
      {level === 1 && (
        <g>
          {/* Visible Metal Support Struts under the Curved Bleacher */}
          {[96, 108, 122, 138, 154, 166].map((sx, idx) => {
            const sy = 148 + Math.max(0, (sx - 108) * 0.25);
            return (
              <g key={`strut-${idx}`}>
                <line
                  x1={sx}
                  y1={sy - 10}
                  x2={sx}
                  y2={sy + 11}
                  stroke="#52657A"
                  strokeWidth="1.2"
                />
                <line
                  x1={sx}
                  y1={sy}
                  x2={sx + 8}
                  y2={sy + 10}
                  stroke="#3E5063"
                  strokeWidth="0.85"
                />
              </g>
            );
          })}
          {/* Single Low Curved Wooden/Metal Bleacher Body */}
          <path
            d="M 128 118 Q 92 132, 92 150 Q 112 164, 170 166 L 174 157 Q 126 156, 112 146 Q 112 134, 134 124 Z"
            fill="#6E553E"
            stroke="#A18264"
            strokeWidth="1"
          />
          {/* Crisp Wooden/Aluminum Plank Rows */}
          <path
            d="M 130 121 Q 99 133, 99 149 Q 118 161, 171 163"
            fill="none"
            stroke="#C7A98B"
            strokeWidth="1"
          />
          <path
            d="M 132 123 Q 105 134, 105 148 Q 122 159, 172 160"
            fill="none"
            stroke="#4B3828"
            strokeWidth="0.9"
          />
          <path
            d="M 129 119.5 Q 95 132, 95 150 Q 115 163, 170 165"
            fill="none"
            stroke="#8B6F54"
            strokeWidth="0.9"
          />
          {/* Team Accent Trim Strip on Front Wall */}
          <path
            d="M 134 124 Q 112 134, 112 146 Q 126 156, 174 157"
            fill="none"
            stroke={primaryColor}
            strokeWidth="1.5"
          />
          {/* Simple Flat-Roof Dugouts along 3rd & 1st Base Lines */}
          <polygon
            points="126,134 142,122 146,125 130,137"
            fill="#2E3F52"
            stroke="#7A8FA6"
            strokeWidth="0.8"
          />
          <polygon
            points="146,154 166,157 165,161 145,158"
            fill="#2E3F52"
            stroke="#7A8FA6"
            strokeWidth="0.8"
          />
        </g>
      )}

      {/* ===================================================================
          8. EXTERIOR ARCHITECTURAL FACADE (CONCRETE L2 -> BRICK ARCHES L3-L6)
          =================================================================== */}
      {/* L2 Clean Poured-Concrete Exterior Retaining Wall + Entrance Portals */}
      {level === 2 && (
        <g>
          <path
            d="M 80 148 Q 108 171, 182 174 L 216 170 L 216 184 L 182 187 Q 106 184, 78 161 Z"
            fill={`url(#${pfx}-concrete)`}
            stroke="#6C8299"
            strokeWidth="0.9"
          />
          {/* Left Side Concrete Wall Wrapping Behind Home Plate */}
          <path
            d="M 66 130 Q 68 148, 80 148 L 78 161 Q 66 156, 64 140 Z"
            fill="#2E3F52"
            stroke="#597088"
            strokeWidth="0.8"
          />
          {/* Team-Color Exterior Fascia Band */}
          <path
            d="M 80 148 Q 108 171, 182 174 L 216 170"
            fill="none"
            stroke={primaryColor}
            strokeWidth="2.4"
          />
          {/* Concrete Entrance Portals & Structural Ribs */}
          {[94, 118, 144, 170, 194].map((px, i) => {
            const py = 160 + Math.min(13, i * 4.2);
            return (
              <g key={`c-port-${i}`}>
                <rect
                  x={px}
                  y={py}
                  width="11"
                  height="11"
                  rx="1.5"
                  fill="#0B131D"
                  stroke="#64748B"
                  strokeWidth="0.7"
                />
                <rect
                  x={px + 2}
                  y={py + 2}
                  width="7"
                  height="4"
                  fill="#FDE68A"
                  opacity="0.32"
                />
              </g>
            );
          })}
          {/* Dugouts inside the bowl */}
          <polygon
            points="126,133 144,120 148,123 130,136"
            fill="#172433"
            stroke={accentColor}
            strokeWidth="0.7"
          />
          <polygon
            points="146,154 168,157 167,161 145,158"
            fill="#172433"
            stroke={accentColor}
            strokeWidth="0.7"
          />
        </g>
      )}

      {/* L3-L6 Classic Brick Exterior Facade Arches with Masonry Piers & Keystones */}
      {level >= 3 && (
        <g>
          {/* Main Curved Terracotta Brick Exterior Wall */}
          <path
            d={
              level >= 5
                ? 'M 30 132 Q 56 164, 134 176 Q 198 184, 272 173 L 272 192 Q 196 200, 130 193 Q 52 182, 28 150 Z'
                : level === 4
                  ? 'M 44 139 Q 68 166, 138 176 Q 196 182, 246 173 L 246 190 Q 194 198, 134 192 Q 64 182, 42 156 Z'
                  : 'M 54 143 Q 78 166, 138 174 Q 178 178, 210 172 L 210 188 Q 176 193, 134 189 Q 74 180, 52 158 Z'
            }
            fill={`url(#${pfx}-brick)`}
            stroke="#4A1D19"
            strokeWidth="0.9"
          />
          {/* Stone Cornice Ledge along Top of Brick Facade */}
          <path
            d={
              level >= 5
                ? 'M 30 132 Q 56 164, 134 176 Q 198 184, 272 173'
                : level === 4
                  ? 'M 44 139 Q 68 166, 138 176 Q 196 182, 246 173'
                  : 'M 54 143 Q 78 166, 138 174 Q 178 178, 210 172'
            }
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="1.6"
            opacity="0.85"
          />
          {/* Team Accent Trim Band under Stone Cornice */}
          <path
            d={
              level >= 5
                ? 'M 30 134.5 Q 56 166.5, 134 178.5 Q 198 186.5, 272 175.5'
                : level === 4
                  ? 'M 44 141.5 Q 68 168.5, 138 178.5 Q 196 184.5, 246 175.5'
                  : 'M 54 145.5 Q 78 168.5, 138 176.5 Q 178 180.5, 210 174.5'
            }
            fill="none"
            stroke={primaryColor}
            strokeWidth="2.1"
          />

          {/* Repeating Recessed Brick Arch Entryway Bays with Warm Glow & Keystones */}
          {brickArchBays.map((bay, bi) => (
            <g key={`arch-${bi}`}>
              {/* Recessed Dark Archway */}
              <path
                d={`M ${bay.x} ${bay.y + bay.h} L ${bay.x} ${bay.y + 5} Q ${bay.x + bay.w / 2} ${bay.y - 2}, ${bay.x + bay.w} ${bay.y + 5} L ${bay.x + bay.w} ${bay.y + bay.h} Z`}
                fill="#111824"
                stroke="#A85C4D"
                strokeWidth="0.75"
              />
              {/* Warm Lit Concourse Interior Glow */}
              <path
                d={`M ${bay.x + 2} ${bay.y + bay.h - 2} L ${bay.x + 2} ${bay.y + 6.5} Q ${bay.x + bay.w / 2} ${bay.y + 1.5}, ${bay.x + bay.w - 2} ${bay.y + 6.5} L ${bay.x + bay.w - 2} ${bay.y + bay.h - 2} Z`}
                fill="#F59E0B"
                opacity={level >= 5 ? 0.36 : 0.25}
              />
              {/* Pale Stone Keystone Accent */}
              <rect
                x={bay.x + bay.w / 2 - 1.4}
                y={bay.y - 1.2}
                width="2.8"
                height="2.6"
                rx="0.4"
                fill="#E2E8F0"
                opacity="0.85"
              />
              {/* Team Vertical Pier Banner on Alternating Piers */}
              {bi % 2 === 1 && (
                <rect
                  x={bay.x - 3.6}
                  y={bay.y + 2}
                  width="2.6"
                  height="9"
                  rx="0.5"
                  fill={bi % 4 === 1 ? accentColor : primaryColor}
                />
              )}
            </g>
          ))}
        </g>
      )}

      {/* ===================================================================
          9. L6 PACKED SOLD-OUT CROWD SILHOUETTES ACROSS ALL DECKS
          =================================================================== */}
      {level >= 6 && (
        <g opacity="0.92">
          {L6_CROWD_DOTS.map((pt, idx) => (
            <circle
              key={`cr-${idx}`}
              cx={pt.x}
              cy={pt.y}
              r={idx % 3 === 0 ? 1.25 : 0.95}
              fill={crowdColors[pt.tone]}
            />
          ))}
        </g>
      )}

      {/* ===================================================================
          10. L6 SLEEK RETRACTABLE / PARTIAL ARCHITECTURAL CANOPY ROOF
          =================================================================== */}
      {level >= 6 && (
        <g>
          {/* Glowing Underside Reflection beneath Canopy */}
          <path
            d="M 16 122 Q 22 66, 74 36 Q 134 12, 212 18 Q 282 24, 326 68 Q 344 92, 344 124 L 330 126 Q 328 96, 312 76 Q 272 36, 208 30 Q 138 24, 84 48 Q 38 74, 32 124 Z"
            fill={accentColor}
            opacity="0.22"
          />
          {/* Main Sleek Ribbed Retractable Canopy Rim */}
          <path
            d="M 16 118 Q 22 62, 74 32 Q 134 8, 212 14 Q 282 20, 326 64 Q 344 88, 344 120 L 328 122 Q 326 94, 310 74 Q 272 34, 208 28 Q 138 22, 84 46 Q 38 72, 32 120 Z"
            fill={`url(#${pfx}-canopy)`}
            stroke="#E2E8F0"
            strokeWidth="1.2"
          />
          {/* Team-Color Inner Canopy Edge */}
          <path
            d="M 32 120 Q 38 72, 84 46 Q 138 22, 208 28 Q 272 34, 310 74 Q 326 94, 328 122"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.8"
          />
          {/* Architectural Steel Truss Arcs Spanning the Canopy */}
          {[
            {x1: 24, y1: 96, x2: 38, y2: 100},
            {x1: 42, y1: 64, x2: 56, y2: 72},
            {x1: 76, y1: 32, x2: 86, y2: 46},
            {x1: 118, y1: 17, x2: 124, y2: 31},
            {x1: 164, y1: 12, x2: 166, y2: 26},
            {x1: 212, y1: 14, x2: 208, y2: 28},
            {x1: 256, y1: 24, x2: 248, y2: 37},
            {x1: 294, y1: 42, x2: 284, y2: 53},
            {x1: 324, y1: 68, x2: 310, y2: 76},
            {x1: 340, y1: 98, x2: 326, y2: 102},
          ].map((rib, ri) => (
            <line
              key={`rib-${ri}`}
              x1={rib.x1}
              y1={rib.y1}
              x2={rib.x2}
              y2={rib.y2}
              stroke="#0F172A"
              strokeWidth="1.35"
              opacity="0.72"
            />
          ))}
        </g>
      )}

      {/* ===================================================================
          11. L5 & L6 DECORATIVE ENTRANCE PLAZAS FLANKING FOREGROUND EXTERIOR
          =================================================================== */}
      {level >= 5 && (
        <g>
          {/* Left Foreground Entrance Plaza Walkway & Grand Gatehouse */}
          <polygon
            points="6,198 66,174 108,186 78,200"
            fill="#1D2D3F"
            stroke="#364C64"
            strokeWidth="0.8"
          />
          {/* Grand Team-Crest Entry Archway (Left) */}
          <path
            d="M 18 176 L 18 158 Q 36 146, 54 158 L 54 176 Z"
            fill="#162436"
            stroke={accentColor}
            strokeWidth="1.2"
          />
          <path
            d="M 24 176 L 24 162 Q 36 154, 48 162 L 48 176 Z"
            fill="#0A131E"
          />
          <rect
            x="24"
            y="153"
            width="24"
            height="6"
            rx="1.2"
            fill={primaryColor}
            stroke={secondaryColor}
            strokeWidth="0.7"
          />
          <text
            x="36"
            y="157.8"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="4.6"
            fontWeight="800"
            fontFamily={THEME.fontDisplay}>
            {clubCode}
          </text>
          {/* Left Plaza Lamp Post & Tree */}
          <line x1="62" y1="166" x2="62" y2="181" stroke="#94A3B8" strokeWidth="1.1" />
          <circle cx="62" cy="165" r="5" fill={`url(#${pfx}-halo)`} opacity="0.75" />
          <circle cx="62" cy="165" r="1.4" fill="#FEF9C3" />
          {renderTree(11, 178, 0.9, 'plaza-tl1')}

          {/* Right Foreground Entrance Plaza Walkway & Grand Gatehouse */}
          <polygon
            points="254,186 296,174 354,198 282,200"
            fill="#1D2D3F"
            stroke="#364C64"
            strokeWidth="0.8"
          />
          {/* Grand Team-Crest Entry Archway (Right) */}
          <path
            d="M 304 182 L 304 163 Q 322 151, 340 163 L 340 182 Z"
            fill="#162436"
            stroke={accentColor}
            strokeWidth="1.2"
          />
          <path
            d="M 310 182 L 310 167 Q 322 159, 334 167 L 334 182 Z"
            fill="#0A131E"
          />
          <rect
            x="310"
            y="158"
            width="24"
            height="6"
            rx="1.2"
            fill={primaryColor}
            stroke={secondaryColor}
            strokeWidth="0.7"
          />
          <text
            x="322"
            y="162.8"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="4.6"
            fontWeight="800"
            fontFamily={THEME.fontDisplay}>
            GATE
          </text>
          {/* Right Plaza Lamp Posts & Trees */}
          <line x1="292" y1="170" x2="292" y2="186" stroke="#94A3B8" strokeWidth="1.1" />
          <circle cx="292" cy="169" r="5" fill={`url(#${pfx}-halo)`} opacity="0.75" />
          <circle cx="292" cy="169" r="1.4" fill="#FEF9C3" />
          {renderTree(348, 184, 0.9, 'plaza-tr1')}
          {renderTree(278, 186, 0.78, 'plaza-tr2')}
        </g>
      )}

      {/* ===================================================================
          12. STADIUM FLOODLIGHT BEAMS & LIGHT TOWERS (ALL LEVELS)
          =================================================================== */}
      {/* Translucent Angled Light-Cone Beams Sweeping Across Field (L3-L6) */}
      {level >= 3 &&
        lightTowers.map((lt, idx) => {
          const topY = lt.baseY - lt.h;
          const spread = level >= 5 ? 28 : level === 4 ? 22 : 16;
          return (
            <polygon
              key={`cone-${idx}`}
              points={`${lt.x - 5},${topY} ${lt.x + 5},${topY} ${lt.beamTx + spread},${lt.beamTy} ${lt.beamTx - spread},${lt.beamTy}`}
              fill={`url(#${pfx}-beam)`}
              opacity={level === 6 ? 0.44 : level === 5 ? 0.36 : level === 4 ? 0.24 : 0.16}
            />
          );
        })}

      {/* Light Poles / Lattice Towers / Multi-Bank Floodlight Masts */}
      {lightTowers.map((lt, idx) =>
        renderLightFixture(lt.x, lt.baseY, lt.h, lt.tier, idx),
      )}
    </svg>
  );
}

// ============================================================================
// MAIN EXPORTED 16:9 MINIATURE STAGE COMPONENT
// ============================================================================

export function BallparkMiniature({
  facilityKey,
  level,
  primaryColor,
  secondaryColor,
  accentColor,
  clubCode,
  justUpgraded = false,
}: BallparkMiniatureProps) {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeLvl = clampLvl(level);

  const seatCount =
    facilityKey === 'seating'
      ? STADIUM_CAPACITY_TIERS[safeLvl - 1]
      : undefined;

  return (
    <div
      data-testid={`ballpark-miniature-${facilityKey}-lv${safeLvl}`}
      className="relative w-full aspect-[16/9] rounded-xl overflow-hidden border select-none"
      style={{
        borderColor: justUpgraded ? accentColor : THEME.borderHairline,
        backgroundColor: '#07101C',
        boxShadow: justUpgraded
          ? `0 0 22px ${accentColor}44, inset 0 0 18px ${accentColor}28`
          : 'inset 0 1px 0 rgba(255,255,255,0.06)',
        transition: 'box-shadow 0.35s ease, border-color 0.35s ease',
      }}>
      {facilityKey === 'seating' ? (
        <StadiumSeatingIllustration
          level={safeLvl}
          primaryColor={primaryColor}
          secondaryColor={secondaryColor}
          accentColor={accentColor}
          clubCode={clubCode}
          uid={uid}
        />
      ) : (
        <svg
          viewBox="0 0 320 180"
          className="w-full h-full block"
          role="img"
          aria-label={`${facilityKey} miniature illustration level ${safeLvl} of ${MAX_FACILITY_LEVEL}`}>
          <defs>
            <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#060E18" />
              <stop offset="62%" stopColor="#0E1D30" />
              <stop
                offset="100%"
                stopColor={primaryColor}
                stopOpacity={0.18 + safeLvl * 0.04}
              />
            </linearGradient>
            <linearGradient id={`${uid}-ground`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#162434" />
              <stop offset="100%" stopColor="#0A121C" />
            </linearGradient>
            <linearGradient id={`${uid}-turf`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#12683B" />
              <stop offset="100%" stopColor="#168049" />
            </linearGradient>
            <linearGradient id={`${uid}-beam`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FEF9C3" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#FEF9C3" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Twilight Stadium Sky */}
          <rect x="0" y="0" width="320" height="148" fill={`url(#${uid}-sky)`} />

          {/* Subtle Night Stars */}
          {STARS.map((st, idx) => (
            <circle
              key={idx}
              cx={st.x}
              cy={st.y}
              r={st.r}
              fill="#E2E8F0"
              opacity={st.o}
            />
          ))}

          {/* Horizon Glow */}
          <ellipse
            cx="160"
            cy="144"
            rx={95 + safeLvl * 11}
            ry={20 + safeLvl * 3}
            fill={accentColor}
            opacity={0.07 + safeLvl * 0.02}
          />

          {/* Ground Plane */}
          <rect x="0" y="146" width="320" height="34" fill={`url(#${uid}-ground)`} />
          <line
            x1="0"
            y1="146"
            x2="320"
            y2="146"
            stroke="#27394D"
            strokeWidth="1"
          />

          {/* Perspective Ground Shadow */}
          <ellipse
            cx="160"
            cy="154"
            rx={72 + safeLvl * 11}
            ry="8"
            fill="#03070D"
            opacity="0.55"
          />

          {/* Category-Specific Evolving Architectural Miniature */}
          {facilityKey === 'scoreboard' && (
            <ScoreboardArtwork
              level={safeLvl}
              primaryColor={primaryColor}
              secondaryColor={secondaryColor}
              accentColor={accentColor}
              clubCode={clubCode}
            />
          )}
          {facilityKey === 'training' && (
            <TrainingArtwork
              level={safeLvl}
              primaryColor={primaryColor}
              secondaryColor={secondaryColor}
              accentColor={accentColor}
              clubCode={clubCode}
            />
          )}
          {facilityKey === 'concessions' && (
            <ConcessionsArtwork
              level={safeLvl}
              primaryColor={primaryColor}
              secondaryColor={secondaryColor}
              accentColor={accentColor}
              clubCode={clubCode}
            />
          )}
          {facilityKey === 'medical' && (
            <MedicalArtwork
              level={safeLvl}
              primaryColor={primaryColor}
              secondaryColor={secondaryColor}
              accentColor={accentColor}
              clubCode={clubCode}
            />
          )}
        </svg>
      )}

      {/* Bottom-Left Subtle Tier Capacity Pill on Seating Miniature */}
      {seatCount !== undefined && (
        <div
          className="pointer-events-none absolute bottom-2 left-2 px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase tracking-wide tabular-nums backdrop-blur-sm"
          style={
            safeLvl <= 6
              ? {
                  backgroundColor: '#0A151E',
                  borderColor: '#263B4D',
                  color: '#F3F7FB',
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.35)',
                }
              : {
                  backgroundColor: 'rgba(10, 17, 24, 0.82)',
                  borderColor: `${accentColor}55`,
                  color: '#F3F7FB',
                }
          }>
          {seatCount.toLocaleString('en-US')} SEATS
        </div>
      )}

      {/* Upgrade Celebration Shimmer Overlay */}
      {justUpgraded && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-pulse"
          style={{
            background: `radial-gradient(circle at 50% 45%, ${accentColor}38 0%, transparent 72%)`,
          }}
        />
      )}
    </div>
  );
}
