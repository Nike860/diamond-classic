import React from 'react';
import {THEME} from '../../constants';
import {FacilityArtworkProps} from './shared';

// ============================================================================
// 4. CONCESSIONS / FAN PLAZA MINIATURE (L1 CARTS -> L6 FAN DISTRICT)
// ============================================================================

export function ConcessionsArtwork({
  level,
  primaryColor,
  secondaryColor,
  accentColor,
  clubCode,
}: FacilityArtworkProps) {
  if (level === 1) {
    // L1: Two small striped food carts and a wooden bench on bare concrete
    return (
      <g>
        {/* Bare Concrete Pad */}
        <rect x="46" y="146" width="228" height="10" rx="2" fill="#334155" />
        {/* Cart 1 */}
        <rect x="78" y="122" width="42" height="24" rx="2" fill="#475569" stroke="#94A3B8" strokeWidth="1" />
        <rect x="74" y="114" width="50" height="8" rx="1.5" fill={primaryColor} />
        <line x1="99" y1="96" x2="99" y2="114" stroke="#CBD5E1" strokeWidth="1.5" />
        <path d="M 76 98 Q 99 82 122 98 Z" fill={secondaryColor} stroke="#FFFFFF" strokeWidth="0.9" />
        <circle cx="88" cy="146" r="4" fill="#1E293B" stroke="#94A3B8" />
        <circle cx="110" cy="146" r="4" fill="#1E293B" stroke="#94A3B8" />
        {/* Cart 2 */}
        <rect x="148" y="124" width="38" height="22" rx="2" fill="#475569" stroke="#94A3B8" strokeWidth="1" />
        <rect x="144" y="116" width="46" height="8" rx="1.5" fill={accentColor} />
        <circle cx="156" cy="146" r="4" fill="#1E293B" stroke="#94A3B8" />
        <circle cx="178" cy="146" r="4" fill="#1E293B" stroke="#94A3B8" />
        {/* Wooden Bench */}
        <rect x="206" y="136" width="40" height="5" rx="1" fill="#8B5E3C" />
        <rect x="210" y="141" width="3" height="6" fill="#5C4033" />
        <rect x="239" y="141" width="3" height="6" fill="#5C4033" />
      </g>
    );
  }

  if (level === 2) {
    // L2: Brick concession kiosk with team awning, string lights & small merch booth
    return (
      <g>
        {/* String Lights */}
        <path d="M 52 94 Q 160 112 268 94" fill="none" stroke="#64748B" strokeWidth="1" />
        {[72, 102, 132, 160, 188, 218, 248].map((lx, i) => (
          <circle key={i} cx={lx} cy={98 + Math.sin((i / 6) * Math.PI) * 8} r="2.2" fill="#FDE68A" />
        ))}
        {/* Brick Kiosk */}
        <rect x="64" y="96" width="118" height="56" rx="2" fill="#5A2F2F" stroke="#8C4B4B" strokeWidth="1.2" />
        <rect x="78" y="114" width="90" height="22" rx="1.5" fill="#0F1B26" stroke="#FDE68A" strokeWidth="0.9" />
        {/* Scalloped Team Awning */}
        <path d="M 58 96 L 188 96 L 184 110 L 62 110 Z" fill={primaryColor} stroke={accentColor} strokeWidth="1.1" />
        {/* Small Merch Booth */}
        <rect x="198" y="108" width="60" height="44" rx="2" fill="#243447" stroke={accentColor} strokeWidth="1.1" />
        <rect x="194" y="102" width="68" height="8" rx="1.5" fill={secondaryColor} />
        <text x="228" y="128" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="800" fontFamily={THEME.fontDisplay}>
          {clubCode} SHOP
        </text>
      </g>
    );
  }

  if (level === 3) {
    // L3: Paved fan concourse with team banners, covered food stalls & corner team shop
    return (
      <g>
        <rect x="28" y="146" width="264" height="10" rx="2" fill="#28384A" />
        {/* Lamp Posts with Team Banners */}
        {[46, 274].map((px, i) => (
          <g key={i}>
            <line x1={px} y1="74" x2={px} y2="148" stroke="#94A3B8" strokeWidth="2" />
            <circle cx={px} cy="72" r="4" fill="#FEF3C7" />
            <rect x={i === 0 ? px + 2 : px - 12} y="84" width="10" height="22" rx="1" fill={primaryColor} stroke={accentColor} strokeWidth="0.8" />
          </g>
        ))}
        {/* Covered Food Stalls */}
        <rect x="68" y="92" width="114" height="56" rx="2.5" fill="#1E2F42" stroke="#475569" strokeWidth="1.2" />
        <rect x="64" y="84" width="122" height="11" rx="2" fill={primaryColor} stroke={accentColor} strokeWidth="1.1" />
        <rect x="76" y="106" width="44" height="26" rx="1.5" fill="#0B1926" stroke="#FBBF24" strokeWidth="0.9" />
        <rect x="128" y="106" width="44" height="26" rx="1.5" fill="#0B1926" stroke="#34D399" strokeWidth="0.9" />
        {/* Corner Team Shop */}
        <rect x="190" y="82" width="72" height="66" rx="3" fill="#17283A" stroke={accentColor} strokeWidth="1.3" />
        <rect x="198" y="96" width="56" height="34" rx="2" fill="#0E3450" stroke="#7DD3FC" strokeWidth="0.9" />
        <text x="226" y="92" textAnchor="middle" fill={accentColor} fontSize="8" fontWeight="800" fontFamily={THEME.fontDisplay}>
          {clubCode} TEAM STORE
        </text>
      </g>
    );
  }

  if (level === 4) {
    // L4: Bustling landscaped plaza with trees, multi-stall food hall, illuminated Team Store & pennants
    return (
      <g>
        <rect x="20" y="146" width="280" height="12" rx="3" fill="#243547" />
        {/* Multi-Stall Food Hall */}
        <rect x="38" y="80" width="136" height="68" rx="3" fill="#2A3441" stroke="#64748B" strokeWidth="1.2" />
        <polygon points="32,80 106,62 180,80" fill={primaryColor} stroke={accentColor} strokeWidth="1.2" />
        {[48, 90, 132].map((sx, i) => (
          <rect key={i} x={sx} y="96" width="32" height="36" rx="2" fill="#0B1926" stroke={i === 1 ? secondaryColor : accentColor} strokeWidth="1" />
        ))}
        {/* Illuminated Team Store */}
        <rect x="184" y="68" width="96" height="80" rx="3.5" fill="#152739" stroke={accentColor} strokeWidth="1.6" />
        <rect x="192" y="84" width="80" height="44" rx="2" fill="#0E3A58" stroke="#BAE6FD" strokeWidth="1" />
        <rect x="194" y="72" width="76" height="10" rx="2" fill={primaryColor} />
        <text x="232" y="80" textAnchor="middle" fill="#FFFFFF" fontSize="7.5" fontWeight="800" fontFamily={THEME.fontDisplay}>
          {clubCode} FLAGSHIP
        </text>
        {/* Flying Pennants & Trees */}
        {[28, 178, 290].map((tx, i) => (
          <g key={i}>
            <rect x={tx - 1.5} y="134" width="3" height="14" fill="#785A3C" />
            <circle cx={tx} cy="128" r="8" fill="#15803D" stroke="#34D399" strokeWidth="0.8" />
          </g>
        ))}
      </g>
    );
  }

  if (level === 5) {
    // L5: Two-level Fan Pavilion with glass flagship store, dining terrace, glowing plaza arches & fountain
    return (
      <g>
        {/* Glowing Plaza Arches */}
        <path d="M 28 148 Q 52 104 76 148" fill="none" stroke={accentColor} strokeWidth="2.2" />
        <path d="M 244 148 Q 268 104 292 148" fill="none" stroke={accentColor} strokeWidth="2.2" />
        {/* Two-Level Fan Pavilion */}
        <rect x="66" y="54" width="188" height="94" rx="4" fill="#152537" stroke={accentColor} strokeWidth="1.6" />
        {/* Upper Dining Terrace */}
        <rect x="74" y="62" width="172" height="34" rx="2" fill="#0F2D45" stroke="#7DD3FC" strokeWidth="1" />
        {/* Terrace Umbrellas */}
        {[98, 134, 186, 222].map((ux, i) => (
          <g key={i}>
            <line x1={ux} y1="78" x2={ux} y2="92" stroke="#E2E8F0" strokeWidth="1.2" />
            <path d={`M ${ux - 10} 79 Q ${ux} 70 ${ux + 10} 79 Z`} fill={i % 2 === 0 ? accentColor : secondaryColor} />
          </g>
        ))}
        {/* Glass Flagship Team Store Lower Level */}
        <rect x="74" y="102" width="172" height="44" rx="2" fill="#0B2235" stroke={primaryColor} strokeWidth="1.4" />
        <text x="160" y="122" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800" fontFamily={THEME.fontDisplay}>
          {clubCode} FAN PAVILION
        </text>
        {/* Illuminated Centerpiece Fountain */}
        <ellipse cx="160" cy="153" rx="26" ry="6" fill="#0EA5E9" fillOpacity="0.45" stroke="#7DD3FC" strokeWidth="1.2" />
        <path d="M 160 152 Q 152 138 146 148 M 160 152 Q 168 138 174 148" fill="none" stroke="#BAE6FD" strokeWidth="1.2" />
      </g>
    );
  }

  // L6: Grand Championship Fan District with landscaped promenade, multi-story store, festive lights, banners & spires
  return (
    <g>
      {/* Illuminated Pavilion Spires */}
      <polygon points="56,54 66,22 76,54" fill={primaryColor} stroke={accentColor} strokeWidth="1.2" />
      <polygon points="244,54 254,22 264,54" fill={primaryColor} stroke={accentColor} strokeWidth="1.2" />
      {/* Festive Overhead String Lights */}
      <path d="M 24 66 Q 160 92 296 66" fill="none" stroke="#94A3B8" strokeWidth="0.9" opacity="0.65" />
      {[42, 74, 108, 142, 178, 212, 246, 278].map((lx, i) => (
        <circle key={i} cx={lx} cy={70 + Math.sin((i / 7) * Math.PI) * 14} r="2.3" fill={i % 2 === 0 ? '#FEF08A' : accentColor} />
      ))}
      {/* Multi-Story Flagship District Building */}
      <rect x="52" y="48" width="216" height="98" rx="5" fill="#132233" stroke={accentColor} strokeWidth="2" />
      <rect x="60" y="56" width="200" height="36" rx="2.5" fill="#0E3858" stroke="#7DD3FC" strokeWidth="1" />
      <rect x="60" y="98" width="200" height="44" rx="2.5" fill="#0B2235" stroke={secondaryColor} strokeWidth="1.1" />
      <rect x="104" y="40" width="112" height="16" rx="3" fill={primaryColor} stroke={secondaryColor} strokeWidth="1.2" />
      <text x="160" y="51.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="800" fontFamily={THEME.fontDisplay}>
        {clubCode} FAN DISTRICT
      </text>
      {/* Promenade Fountain & Landscaped Trees */}
      <ellipse cx="160" cy="154" rx="34" ry="7" fill="#38BDF8" fillOpacity="0.45" stroke="#BAE6FD" strokeWidth="1.3" />
      {[28, 92, 228, 292].map((tx, i) => (
        <g key={i}>
          <rect x={tx - 1.5} y="138" width="3" height="14" fill="#785A3C" />
          <circle cx={tx} cy="132" r="8" fill="#15803D" stroke="#34D399" strokeWidth="0.9" />
        </g>
      ))}
    </g>
  );
}
