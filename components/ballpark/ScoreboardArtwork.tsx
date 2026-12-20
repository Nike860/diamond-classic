import React from 'react';
import {THEME} from '../../constants';
import {FacilityArtworkProps} from './shared';

// ============================================================================
// 2. JUMBOTRON / SCOREBOARD MINIATURE (L1 TIN BOARD -> L6 PANORAMIC HD WALL)
// ============================================================================

export function ScoreboardArtwork({
  level,
  primaryColor,
  secondaryColor,
  accentColor,
  clubCode,
}: FacilityArtworkProps) {
  if (level === 1) {
    // L1: Tiny manual wooden/metal scoreboard on 2 posts with chalk/tin tiles
    return (
      <g>
        <rect x="120" y="108" width="5" height="48" fill="#525F6E" />
        <rect x="195" y="108" width="5" height="48" fill="#525F6E" />
        <rect
          x="104"
          y="74"
          width="112"
          height="46"
          rx="3"
          fill="#22382B"
          stroke="#7A654F"
          strokeWidth="2.5"
        />
        <text
          x="160"
          y="86"
          textAnchor="middle"
          fill="#E2E8F0"
          fontSize="8"
          fontWeight="700"
          fontFamily={THEME.fontMono}>
          {clubCode} FIELD
        </text>
        {/* Hand-hung tin inning tiles */}
        {[0, 1, 2, 3, 4, 5].map((c) => (
          <g key={c}>
            <rect
              x={114 + c * 15}
              y="92"
              width="11"
              height="9"
              rx="1"
              fill="#14231B"
              stroke="#64748B"
              strokeWidth="0.7"
            />
            <rect
              x={114 + c * 15}
              y="105"
              width="11"
              height="9"
              rx="1"
              fill="#14231B"
              stroke="#64748B"
              strokeWidth="0.7"
            />
          </g>
        ))}
      </g>
    );
  }

  if (level === 2) {
    // L2: Basic amber-bulb monochrome electronic board
    return (
      <g>
        <rect x="108" y="116" width="7" height="42" fill="#475569" />
        <rect x="205" y="116" width="7" height="42" fill="#475569" />
        <rect
          x="84"
          y="64"
          width="152"
          height="62"
          rx="4"
          fill="#101822"
          stroke="#475569"
          strokeWidth="2.5"
        />
        <rect
          x="92"
          y="72"
          width="136"
          height="46"
          rx="2"
          fill="#090D12"
          stroke="#334155"
          strokeWidth="1"
        />
        <text
          x="100"
          y="85"
          fill="#F59E0B"
          fontSize="8.5"
          fontWeight="700"
          fontFamily={THEME.fontMono}>
          VIS  0 1 0 0 2   3
        </text>
        <text
          x="100"
          y="99"
          fill="#FBBF24"
          fontSize="8.5"
          fontWeight="700"
          fontFamily={THEME.fontMono}>
          {clubCode.padEnd(4, ' ')} 1 0 2 0 1   4
        </text>
        <text
          x="160"
          y="112"
          textAnchor="middle"
          fill="#D97706"
          fontSize="7"
          fontFamily={THEME.fontMono}>
          B ●●  S ●  O ●
        </text>
      </g>
    );
  }

  if (level === 3) {
    // L3: Mid-size color LED scoreboard with team monogram wing panels
    return (
      <g>
        <rect x="94" y="118" width="8" height="40" fill="#475569" />
        <rect x="218" y="118" width="8" height="40" fill="#475569" />
        {/* Wing Panels */}
        <rect
          x="62"
          y="68"
          width="28"
          height="52"
          rx="3"
          fill={primaryColor}
          stroke={accentColor}
          strokeWidth="1.2"
        />
        <rect
          x="230"
          y="68"
          width="28"
          height="52"
          rx="3"
          fill={primaryColor}
          stroke={accentColor}
          strokeWidth="1.2"
        />
        <text
          x="76"
          y="98"
          textAnchor="middle"
          fill="#F8FAFC"
          fontSize="10"
          fontWeight="800"
          fontFamily={THEME.fontDisplay}>
          {clubCode}
        </text>
        <text
          x="244"
          y="98"
          textAnchor="middle"
          fill="#F8FAFC"
          fontSize="10"
          fontWeight="800"
          fontFamily={THEME.fontDisplay}>
          {clubCode}
        </text>
        {/* Main LED Display */}
        <rect
          x="92"
          y="58"
          width="136"
          height="66"
          rx="4"
          fill="#0F172A"
          stroke={accentColor}
          strokeWidth="2"
        />
        <rect x="98" y="64" width="124" height="54" rx="2" fill="#091322" />
        <rect x="102" y="68" width="116" height="12" rx="1.5" fill={primaryColor} />
        <text
          x="160"
          y="77"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="8"
          fontWeight="800"
          fontFamily={THEME.fontDisplay}>
          {clubCode} STADIUM LED
        </text>
        <text
          x="105"
          y="94"
          fill="#38BDF8"
          fontSize="8"
          fontWeight="700"
          fontFamily={THEME.fontMono}>
          INNING 7   R  H  E
        </text>
        <text
          x="105"
          y="108"
          fill="#10B981"
          fontSize="8.5"
          fontWeight="700"
          fontFamily={THEME.fontMono}>
          {clubCode}  5  9  0
        </text>
      </g>
    );
  }

  if (level === 4) {
    // L4: Wide HD video display with side player-stat columns & arched clock crown
    return (
      <g>
        <rect x="78" y="124" width="10" height="34" fill="#475569" />
        <rect x="232" y="124" width="10" height="34" fill="#475569" />
        {/* Arched Clock Crown */}
        <path
          d="M 122 50 Q 160 22 198 50 Z"
          fill={primaryColor}
          stroke={accentColor}
          strokeWidth="1.5"
        />
        <circle
          cx="160"
          cy="40"
          r="9"
          fill="#0A1118"
          stroke={secondaryColor}
          strokeWidth="1.4"
        />
        <line x1="160" y1="40" x2="160" y2="34" stroke="#F8FAFC" strokeWidth="1.2" />
        <line x1="160" y1="40" x2="165" y2="40" stroke={accentColor} strokeWidth="1.2" />
        {/* Wide Frame */}
        <rect
          x="48"
          y="48"
          width="224"
          height="80"
          rx="5"
          fill="#0F1B29"
          stroke={accentColor}
          strokeWidth="2"
        />
        {/* Left & Right Player Stat Columns */}
        <rect x="54" y="54" width="40" height="68" rx="2" fill="#09111B" stroke="#23374D" />
        <rect x="226" y="54" width="40" height="68" rx="2" fill="#09111B" stroke="#23374D" />
        {[0, 1, 2, 3, 4].map((r) => (
          <g key={r}>
            <rect x="58" y={60 + r * 12} width="32" height="5" rx="1" fill={r === 0 ? accentColor : '#334E68'} />
            <rect x="230" y={60 + r * 12} width="32" height="5" rx="1" fill={r === 0 ? secondaryColor : '#334E68'} />
          </g>
        ))}
        {/* Center HD Video Screen */}
        <rect x="98" y="54" width="124" height="68" rx="2.5" fill="#0E2A40" stroke="#38BDF8" strokeWidth="1" />
        <path d="M 118 116 L 160 72 L 202 116 Z" fill="#15803D" opacity="0.65" />
        <polygon points="160,84 176,100 160,114 144,100" fill="#B98352" opacity="0.85" />
        <text
          x="160"
          y="67"
          textAnchor="middle"
          fill="#F8FAFC"
          fontSize="8.5"
          fontWeight="800"
          fontFamily={THEME.fontDisplay}>
          LIVE HD · {clubCode}
        </text>
      </g>
    );
  }

  if (level === 5) {
    // L5: Oversized ultra-wide HD Jumbotron + glowing lower LED ribbon + steel truss towers
    return (
      <g>
        {/* Illuminated Steel Truss Towers */}
        {[46, 262].map((tx, i) => (
          <g key={i}>
            <rect x={tx} y="38" width="12" height="120" fill="#1E2E40" stroke="#475569" strokeWidth="1" />
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <line
                key={k}
                x1={tx}
                y1={44 + k * 18}
                x2={tx + 12}
                y2={62 + k * 18}
                stroke={accentColor}
                strokeWidth="0.9"
                opacity="0.7"
              />
            ))}
          </g>
        ))}
        {/* Ultra-Wide HD Jumbotron */}
        <rect
          x="36"
          y="36"
          width="248"
          height="84"
          rx="6"
          fill="#0B1522"
          stroke={accentColor}
          strokeWidth="2.2"
        />
        <rect x="44" y="43" width="232" height="70" rx="3" fill="#0B2239" />
        {/* Dynamic Video Graphic */}
        <rect x="48" y="47" width="52" height="62" rx="2" fill="#0E1B2B" stroke="#243B53" />
        <rect x="104" y="47" width="112" height="62" rx="2" fill={primaryColor} fillOpacity="0.32" stroke={accentColor} strokeWidth="0.9" />
        <rect x="220" y="47" width="52" height="62" rx="2" fill="#0E1B2B" stroke="#243B53" />
        <text
          x="160"
          y="74"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="15"
          fontWeight="800"
          fontFamily={THEME.fontDisplay}>
          {clubCode} HD JUMBOTRON
        </text>
        <text
          x="160"
          y="92"
          textAnchor="middle"
          fill={accentColor}
          fontSize="9"
          fontWeight="700"
          fontFamily={THEME.fontMono}>
          99.4 MPH · EXIT VELO 108.2
        </text>
        {[0, 1, 2, 3].map((r) => (
          <g key={r}>
            <rect x="53" y={54 + r * 13} width="42" height="6" rx="1.2" fill={r === 0 ? accentColor : '#334E68'} />
            <rect x="225" y={54 + r * 13} width="42" height="6" rx="1.2" fill={r === 0 ? secondaryColor : '#334E68'} />
          </g>
        ))}
        {/* Glowing Lower LED Ribbon Board */}
        <rect
          x="26"
          y="128"
          width="268"
          height="14"
          rx="3"
          fill={primaryColor}
          stroke={accentColor}
          strokeWidth="1.4"
        />
        <text
          x="160"
          y="138"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="8"
          fontWeight="800"
          fontFamily={THEME.fontMono}
          letterSpacing="0.15em">
          ★ MAKE SOME NOISE · {clubCode} ★
        </text>
      </g>
    );
  }

  // L6: Colossal panoramic stadium HD video wall with dual wraparound glowing ribbons, light bars & crown crest
  return (
    <g>
      {/* Backlit Atmospheric Halo */}
      <ellipse cx="160" cy="84" rx="146" ry="56" fill={accentColor} opacity="0.14" />
      {/* Steel Support Columns */}
      <rect x="52" y="122" width="12" height="36" fill="#25364A" />
      <rect x="256" y="122" width="12" height="36" fill="#25364A" />
      {/* Illuminated Crown Crest */}
      <polygon
        points="116,32 160,12 204,32"
        fill={primaryColor}
        stroke={accentColor}
        strokeWidth="1.6"
      />
      <text
        x="160"
        y="28"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="9"
        fontWeight="800"
        fontFamily={THEME.fontDisplay}>
        ★ {clubCode} ★
      </text>
      {/* Vertical Team-Color Light Bars Flanking the Panoramic Wall */}
      <rect x="14" y="34" width="6" height="86" rx="3" fill={accentColor} />
      <rect x="300" y="34" width="6" height="86" rx="3" fill={accentColor} />
      {/* Panoramic Video Wall */}
      <rect
        x="24"
        y="30"
        width="272"
        height="90"
        rx="7"
        fill="#07111C"
        stroke={accentColor}
        strokeWidth="2.4"
      />
      <rect x="30" y="36" width="260" height="78" rx="4" fill="#0B2239" />
      {/* Panoramic Multi-Zone Broadcast Display */}
      <rect x="34" y="40" width="58" height="70" rx="2.5" fill="#0D1928" stroke={primaryColor} />
      <rect x="96" y="40" width="128" height="70" rx="2.5" fill={primaryColor} fillOpacity="0.38" stroke={accentColor} />
      <rect x="228" y="40" width="58" height="70" rx="2.5" fill="#0D1928" stroke={primaryColor} />
      <text
        x="160"
        y="68"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="16"
        fontWeight="800"
        fontFamily={THEME.fontDisplay}>
        {clubCode} PANORAMIC 4K
      </text>
      <text
        x="160"
        y="84"
        textAnchor="middle"
        fill={secondaryColor}
        fontSize="9.5"
        fontWeight="700"
        fontFamily={THEME.fontMono}>
        HOME RUN · 448 FT · 112 MPH
      </text>
      <rect x="108" y="94" width="104" height="8" rx="4" fill="#10B981" opacity="0.85" />
      {[0, 1, 2, 3, 4].map((r) => (
        <g key={r}>
          <rect x="40" y={46 + r * 12} width="46" height="6" rx="1" fill={r === 0 ? accentColor : '#2C4259'} />
          <rect x="234" y={46 + r * 12} width="46" height="6" rx="1" fill={r === 0 ? secondaryColor : '#2C4259'} />
        </g>
      ))}
      {/* Dual Wraparound Glowing LED Ribbon Displays */}
      <rect x="14" y="126" width="292" height="10" rx="3" fill={primaryColor} stroke={accentColor} strokeWidth="1.2" />
      <rect x="22" y="140" width="276" height="9" rx="3" fill="#0E2034" stroke={secondaryColor} strokeWidth="1.1" />
      <text
        x="160"
        y="133.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="6.8"
        fontWeight="800"
        fontFamily={THEME.fontMono}
        letterSpacing="0.16em">
        CHAMPIONSHIP STADIUM EXPERIENCE · {clubCode}
      </text>
    </g>
  );
}
