import React from 'react';
import {THEME} from '../../constants';
import {FacilityArtworkProps} from './shared';

// ============================================================================
// 5. MEDICAL / REHAB CENTER MINIATURE (L1 TRAILER -> L6 SPORTS SCIENCE INST.)
// ============================================================================

export function MedicalArtwork({
  level,
  primaryColor,
  secondaryColor,
  accentColor,
  clubCode,
}: FacilityArtworkProps) {
  const CrossBadge = ({
    cx,
    cy,
    size,
    color = '#EF4444',
    glow = false,
  }: {
    cx: number;
    cy: number;
    size: number;
    color?: string;
    glow?: boolean;
  }) => (
    <g>
      {glow && <circle cx={cx} cy={cy} r={size * 1.15} fill={color} opacity="0.22" />}
      <rect x={cx - size * 0.28} y={cy - size * 0.85} width={size * 0.56} height={size * 1.7} rx="1" fill={color} />
      <rect x={cx - size * 0.85} y={cy - size * 0.28} width={size * 1.7} height={size * 0.56} rx="1" fill={color} />
    </g>
  );

  if (level === 1) {
    // L1: Small worn-down portable medical trailer on blocks with metal stairs & basic cross decal
    return (
      <g>
        {/* Concrete Cinder Blocks */}
        <rect x="92" y="144" width="12" height="8" fill="#475569" />
        <rect x="154" y="144" width="12" height="8" fill="#475569" />
        <rect x="212" y="144" width="12" height="8" fill="#475569" />
        {/* Trailer Body */}
        <rect x="84" y="96" width="150" height="48" rx="3" fill="#4B5563" stroke="#94A3B8" strokeWidth="1.4" />
        <rect x="84" y="96" width="150" height="7" rx="2" fill="#334155" />
        {/* Small Window & Door */}
        <rect x="102" y="110" width="26" height="16" rx="1.5" fill="#1E293B" stroke="#94A3B8" />
        <rect x="186" y="108" width="22" height="36" rx="1" fill="#334155" stroke="#CBD5E1" />
        {/* Metal Entry Stairs */}
        <line x1="208" y1="126" x2="232" y2="152" stroke="#94A3B8" strokeWidth="1.5" />
        <line x1="214" y1="136" x2="226" y2="136" stroke="#94A3B8" strokeWidth="1.3" />
        <line x1="220" y1="144" x2="232" y2="144" stroke="#94A3B8" strokeWidth="1.3" />
        {/* Basic Medical Cross Decal */}
        <CrossBadge cx={154} cy={120} size={10} color="#F87171" />
      </g>
    );
  }

  if (level === 2) {
    // L2: Compact clinic annex with clean panels, entrance awning & medical signage
    return (
      <g>
        <rect x="66" y="88" width="188" height="64" rx="3" fill="#2A3A4B" stroke="#64748B" strokeWidth="1.4" />
        <rect x="62" y="82" width="196" height="8" rx="2" fill="#E2E8F0" />
        {/* Entrance Awning & Glass Door */}
        <polygon points="134,112 186,112 182,120 138,120" fill={primaryColor} stroke={accentColor} strokeWidth="1" />
        <rect x="144" y="120" width="32" height="32" fill="#0E304A" stroke="#7DD3FC" strokeWidth="1" />
        {/* Clean Side Windows */}
        <rect x="82" y="106" width="40" height="22" rx="1.5" fill="#0F2A40" stroke="#94A3B8" />
        <rect x="198" y="106" width="40" height="22" rx="1.5" fill="#0F2A40" stroke="#94A3B8" />
        {/* Medical Signage */}
        <rect x="128" y="92" width="64" height="14" rx="2" fill="#0F172A" stroke="#10B981" strokeWidth="1" />
        <CrossBadge cx={140} cy={99} size={5.5} color="#10B981" />
        <text x="166" y="102" textAnchor="middle" fill="#F8FAFC" fontSize="7.5" fontWeight="700" fontFamily={THEME.fontDisplay}>
          CLINIC
        </text>
      </g>
    );
  }

  if (level === 3) {
    // L3: Two-story Sports Medicine clinic with glazed lobby, rehab deck & clean trim
    return (
      <g>
        <rect x="56" y="66" width="166" height="86" rx="3.5" fill="#1F3042" stroke="#64748B" strokeWidth="1.4" />
        <rect x="52" y="62" width="174" height="7" rx="2" fill={primaryColor} stroke={accentColor} strokeWidth="1" />
        {/* Glazed Corner Lobby */}
        <rect x="66" y="108" width="54" height="44" rx="2" fill="#0E3856" stroke="#7DD3FC" strokeWidth="1.1" />
        {/* Second-Floor Windows */}
        {[68, 102, 136, 170].map((x) => (
          <rect key={x} x={x} y="76" width="24" height="20" rx="1.5" fill="#0D2C44" stroke="#7DD3FC" strokeWidth="0.9" />
        ))}
        {/* Rehab Deck Wing */}
        <rect x="222" y="106" width="48" height="46" rx="2.5" fill="#182838" stroke="#34D399" strokeWidth="1.1" />
        <line x1="222" y1="106" x2="270" y2="106" stroke="#94A3B8" strokeWidth="2" />
        <CrossBadge cx={170} cy={126} size={11} color="#10B981" glow />
      </g>
    );
  }

  if (level === 4) {
    // L4: Sleek modern Sports Rehab Center with curved glass lobby, hydrotherapy wing & glowing cross
    return (
      <g>
        {/* Hydrotherapy Aqua Wing */}
        <rect x="184" y="88" width="88" height="64" rx="4" fill="#122B3B" stroke="#22D3EE" strokeWidth="1.3" />
        <rect x="192" y="98" width="72" height="36" rx="2.5" fill="#0A3B52" stroke="#67E8F9" strokeWidth="1" />
        <text x="228" y="119" textAnchor="middle" fill="#67E8F9" fontSize="7.5" fontWeight="700" fontFamily={THEME.fontMono}>
          HYDRO REHAB
        </text>
        {/* Curved Glass Lobby Atrium */}
        <path
          d="M 42 152 L 42 78 Q 114 48 186 78 L 186 152 Z"
          fill="#152638"
          stroke={accentColor}
          strokeWidth="1.6"
        />
        <path
          d="M 54 152 L 54 88 Q 114 64 174 88 L 174 152 Z"
          fill="#0E3856"
          stroke="#7DD3FC"
          strokeWidth="1"
        />
        <CrossBadge cx={114} cy={104} size={13} color="#10B981" glow />
      </g>
    );
  }

  if (level === 5) {
    // L5: Multi-story Recovery & Conditioning Tower with glass skybridge, rooftop wellness terrace & illuminated facade
    return (
      <g>
        {/* Left Tower */}
        <rect x="34" y="48" width="94" height="104" rx="4" fill="#152536" stroke={accentColor} strokeWidth="1.5" />
        {/* Right Conditioning Wing */}
        <rect x="192" y="68" width="94" height="84" rx="4" fill="#152536" stroke="#34D399" strokeWidth="1.4" />
        {/* Elevated Glass Skybridge */}
        <rect x="128" y="88" width="64" height="22" fill="#0E3C5C" stroke="#7DD3FC" strokeWidth="1.3" />
        {[142, 160, 178].map((x) => (
          <line key={x} x1={x} y1="88" x2={x} y2="110" stroke="#BAE6FD" strokeWidth="0.9" opacity="0.7" />
        ))}
        {/* Rooftop Wellness Terrace Greenery */}
        <rect x="200" y="60" width="78" height="8" rx="3" fill="#15803D" stroke="#34D399" strokeWidth="0.9" />
        {/* Illuminated Facade Grids */}
        {[60, 82, 104, 126].map((y) => (
          <rect key={y} x="44" y={y} width="74" height="12" rx="1.5" fill="#0E3552" stroke="#38BDF8" strokeWidth="0.7" />
        ))}
        {[82, 104, 126].map((y) => (
          <rect key={y} x="202" y={y} width="74" height="12" rx="1.5" fill="#0E3552" stroke="#34D399" strokeWidth="0.7" />
        ))}
        <CrossBadge cx={81} cy={38} size={10} color="#10B981" glow />
      </g>
    );
  }

  // L6: Flagship Sports Science & Recovery Institute with glowing dual architectural glass wings, beacon emblem & healing courtyard
  return (
    <g>
      {/* Radiant Rooftop Beacon Glow */}
      <circle cx="160" cy="34" r="24" fill="#10B981" opacity="0.18" />
      {/* Dual Architectural Glass Wings */}
      <polygon points="24,148 36,64 120,56 120,148" fill="#112C42" stroke={accentColor} strokeWidth="1.6" />
      <polygon points="296,148 284,64 200,56 200,148" fill="#112C42" stroke={accentColor} strokeWidth="1.6" />
      {/* Center Flagship Glass Core */}
      <rect x="114" y="40" width="92" height="108" rx="5" fill="#152B40" stroke="#34D399" strokeWidth="2" />
      <rect x="124" y="54" width="72" height="74" rx="3" fill="#0B3B56" stroke="#7DD3FC" strokeWidth="1.1" />
      {/* Beacon Crest */}
      <circle cx="160" cy="34" r="13" fill={primaryColor} stroke="#34D399" strokeWidth="1.6" />
      <CrossBadge cx={160} cy={34} size={8} color="#34D399" glow />
      <text x="160" y="96" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontWeight="800" fontFamily={THEME.fontDisplay}>
        {clubCode} SCIENCE
      </text>
      {/* Wing Accent Lighting */}
      <line x1="36" y1="68" x2="114" y2="62" stroke={secondaryColor} strokeWidth="2.2" />
      <line x1="284" y1="68" x2="206" y2="62" stroke={secondaryColor} strokeWidth="2.2" />
      {/* Landscaped Healing Courtyard */}
      <ellipse cx="160" cy="154" rx="40" ry="6.5" fill="#10B981" fillOpacity="0.32" stroke="#34D399" strokeWidth="1.1" />
      {[34, 86, 234, 286].map((tx, i) => (
        <g key={i}>
          <rect x={tx - 1.5} y="138" width="3" height="12" fill="#785A3C" />
          <circle cx={tx} cy="133" r="7.5" fill="#15803D" stroke="#34D399" strokeWidth="0.9" />
        </g>
      ))}
    </g>
  );
}
