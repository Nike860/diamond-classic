import React from 'react';
import {THEME} from '../../constants';
import {FacilityArtworkProps} from './shared';

// ============================================================================
// 3. TRAINING FACILITY MINIATURE (L1 METAL SHED -> L6 PERFORMANCE INSTITUTE)
// ============================================================================

export function TrainingArtwork({
  level,
  primaryColor,
  secondaryColor,
  accentColor,
  clubCode,
}: FacilityArtworkProps) {
  if (level === 1) {
    // L1: Worn corrugated-metal shed + single outdoor chain-link batting cage
    return (
      <g>
        {/* Worn Corrugated Shed */}
        <polygon points="56,102 104,84 152,102" fill="#4B5563" stroke="#6B7280" strokeWidth="1.2" />
        <rect x="62" y="102" width="84" height="50" fill="#374151" stroke="#64748B" strokeWidth="1.2" />
        {/* Corrugated ribs */}
        {[72, 84, 96, 108, 120, 132].map((x) => (
          <line key={x} x1={x} y1="102" x2={x} y2="152" stroke="#1F2937" strokeWidth="1" />
        ))}
        <rect x="94" y="124" width="18" height="28" fill="#1E293B" stroke="#64748B" />
        {/* Single Chain-Link Batting Cage */}
        <rect
          x="168"
          y="112"
          width="92"
          height="40"
          fill="#0F261D"
          fillOpacity="0.65"
          stroke="#94A3B8"
          strokeWidth="1.4"
          strokeDasharray="3 2"
        />
        <line x1="168" y1="126" x2="260" y2="126" stroke="#64748B" strokeWidth="0.7" opacity="0.6" />
        <line x1="168" y1="139" x2="260" y2="139" stroke="#64748B" strokeWidth="0.7" opacity="0.6" />
        {[190, 214, 238].map((x) => (
          <line key={x} x1={x} y1="112" x2={x} y2="152" stroke="#64748B" strokeWidth="0.8" opacity="0.6" />
        ))}
        {/* Batting Tee */}
        <line x1="186" y1="152" x2="186" y2="138" stroke="#E2E8F0" strokeWidth="1.4" />
        <circle cx="186" cy="136.5" r="2" fill="#F8FAFC" />
      </g>
    );
  }

  if (level === 2) {
    // L2: Reinforced concrete batting barn + twin covered cages + turf warm-up lane
    return (
      <g>
        {/* Turf Warm-Up Lane */}
        <rect x="38" y="144" width="244" height="12" rx="2" fill="#157347" opacity="0.75" />
        {/* Concrete Batting Barn */}
        <polygon points="52,92 126,72 200,92" fill="#334155" stroke={primaryColor} strokeWidth="1.5" />
        <rect x="58" y="92" width="136" height="58" rx="2" fill="#2A394A" stroke="#475569" strokeWidth="1.4" />
        {/* Twin Covered Batting Bays */}
        <rect x="72" y="108" width="46" height="42" rx="2" fill="#0F1B26" stroke={accentColor} strokeWidth="1.1" />
        <rect x="134" y="108" width="46" height="42" rx="2" fill="#0F1B26" stroke={accentColor} strokeWidth="1.1" />
        {[82, 95, 108, 144, 157, 170].map((x) => (
          <line key={x} x1={x} y1="108" x2={x} y2="150" stroke="#475569" strokeWidth="0.8" strokeDasharray="2 2" />
        ))}
        {/* Outdoor Bullpen Turf Box */}
        <rect x="206" y="116" width="64" height="34" rx="3" fill="#156C43" stroke="#34D399" strokeWidth="1" />
        <ellipse cx="238" cy="133" rx="10" ry="4" fill="#B98352" />
      </g>
    );
  }

  if (level === 3) {
    // L3: Two-story brick-and-steel clubhouse gym with glass door, indoor cages & covered bullpen
    return (
      <g>
        {/* Two-Story Brick & Steel Gym */}
        <rect x="46" y="72" width="154" height="80" rx="3" fill="#4A2B2B" stroke="#7F4A4A" strokeWidth="1.4" />
        <rect x="44" y="68" width="158" height="8" rx="1.5" fill={primaryColor} />
        {/* Upper-floor Windows */}
        {[58, 86, 114, 142, 170].map((x) => (
          <rect key={x} x={x} y="84" width="20" height="16" rx="1.5" fill="#0F2A40" stroke="#7DD3FC" strokeWidth="0.9" />
        ))}
        {/* Glazed Ground Entry */}
        <rect x="104" y="114" width="38" height="38" rx="2" fill="#0F2A40" stroke={accentColor} strokeWidth="1.2" />
        <line x1="123" y1="114" x2="123" y2="152" stroke={accentColor} strokeWidth="1" />
        {/* Team Banner */}
        <rect x="58" y="112" width="32" height="14" rx="2" fill={primaryColor} stroke={accentColor} strokeWidth="0.9" />
        <text x="74" y="122" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="800" fontFamily={THEME.fontDisplay}>
          {clubCode} GYM
        </text>
        {/* Covered Bullpen Mound Wing */}
        <polygon points="200,104 274,104 280,114 200,114" fill="#334155" stroke={accentColor} strokeWidth="1" />
        <rect x="204" y="114" width="70" height="38" fill="#134E36" stroke="#475569" />
        <ellipse cx="238" cy="138" rx="12" ry="4.5" fill="#B98352" />
      </g>
    );
  }

  if (level === 4) {
    // L4: Sleek modern athletic pavilion with curved glass atrium, pitching-lab wing & lighted turf diamond
    return (
      <g>
        {/* Lighted Outdoor Turf Practice Diamond */}
        <polygon points="214,146 254,126 294,146 254,160" fill="#15803D" stroke="#34D399" strokeWidth="1" />
        <polygon points="254,136 268,144 254,152 240,144" fill="#B98352" />
        {/* Pitching Lab Wing */}
        <rect x="160" y="88" width="66" height="64" rx="3" fill="#1D2F43" stroke="#38BDF8" strokeWidth="1.1" />
        <rect x="168" y="96" width="50" height="24" rx="2" fill="#0C2A42" stroke="#7DD3FC" strokeWidth="0.9" />
        <text x="193" y="111" textAnchor="middle" fill="#7DD3FC" fontSize="7.5" fontWeight="700" fontFamily={THEME.fontMono}>
          PITCH LAB
        </text>
        {/* Curved Glass Atrium Pavilion */}
        <path
          d="M 38 152 L 38 86 Q 102 52 164 86 L 164 152 Z"
          fill="#152638"
          stroke={accentColor}
          strokeWidth="1.6"
        />
        <path
          d="M 48 152 L 48 92 Q 102 64 154 92 L 154 152 Z"
          fill="#0E3450"
          fillOpacity="0.85"
          stroke="#7DD3FC"
          strokeWidth="1"
        />
        {[72, 102, 132].map((x) => (
          <line key={x} x1={x} y1="74" x2={x} y2="152" stroke="#38BDF8" strokeWidth="0.8" opacity="0.55" />
        ))}
        <rect x="76" y="76" width="52" height="12" rx="2" fill={primaryColor} />
        <text x="102" y="85" textAnchor="middle" fill="#FFFFFF" fontSize="7.5" fontWeight="800" fontFamily={THEME.fontDisplay}>
          {clubCode} LAB
        </text>
      </g>
    );
  }

  if (level === 5) {
    // L5: Multi-story modern performance complex with glass curtain wall, team roofline accent & twin bullpen bays
    return (
      <g>
        {/* Multi-story Performance Complex */}
        <rect x="34" y="58" width="168" height="94" rx="4" fill="#162536" stroke="#3B536D" strokeWidth="1.4" />
        {/* Bold Team-Colored Roofline Accent */}
        <polygon points="28,60 208,50 208,60 28,66" fill={primaryColor} stroke={accentColor} strokeWidth="1.3" />
        {/* Glass Curtain Wall Grid */}
        <rect x="44" y="70" width="148" height="62" rx="2.5" fill="#0D314D" stroke="#7DD3FC" strokeWidth="1" />
        {[68, 92, 116, 140, 164].map((x) => (
          <line key={x} x1={x} y1="70" x2={x} y2="132" stroke="#38BDF8" strokeWidth="0.8" opacity="0.5" />
        ))}
        {[90, 110].map((y) => (
          <line key={y} x1="44" y1={y} x2="192" y2={y} stroke="#38BDF8" strokeWidth="0.8" opacity="0.5" />
        ))}
        {/* Illuminated Ground Entry */}
        <rect x="94" y="132" width="48" height="20" fill="#0B1E2E" stroke={accentColor} strokeWidth="1.1" />
        {/* Twin Covered Bullpen Bays */}
        <rect x="208" y="96" width="78" height="56" rx="3" fill="#1E3044" stroke={accentColor} strokeWidth="1.2" />
        <rect x="216" y="108" width="28" height="44" rx="2" fill="#145A3D" stroke="#34D399" strokeWidth="0.9" />
        <rect x="250" y="108" width="28" height="44" rx="2" fill="#145A3D" stroke="#34D399" strokeWidth="0.9" />
        <circle cx="230" cy="134" r="4" fill="#B98352" />
        <circle cx="264" cy="134" r="4" fill="#B98352" />
      </g>
    );
  }

  // L6: Premier multi-wing Performance Institute with glowing glass facade, indoor dome wing, landscaped plaza & rooftop emblem
  return (
    <g>
      {/* Geodesic / Ribbed Indoor Dome Wing */}
      <path
        d="M 188 148 Q 242 62 296 148 Z"
        fill="#1E344B"
        stroke={accentColor}
        strokeWidth="1.6"
      />
      <path d="M 212 148 Q 242 80 272 148" fill="none" stroke="#7DD3FC" strokeWidth="1" opacity="0.6" />
      <path d="M 196 126 Q 242 114 288 126" fill="none" stroke="#7DD3FC" strokeWidth="0.9" opacity="0.5" />
      {/* Main Institute Tower */}
      <rect x="28" y="48" width="166" height="104" rx="5" fill="#142334" stroke={accentColor} strokeWidth="1.8" />
      <rect x="24" y="42" width="174" height="9" rx="3" fill={primaryColor} stroke={accentColor} strokeWidth="1.2" />
      {/* Rooftop Emblem */}
      <circle cx="111" cy="34" r="11" fill={primaryColor} stroke={secondaryColor} strokeWidth="1.6" />
      <text x="111" y="37.5" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontWeight="800" fontFamily={THEME.fontDisplay}>
        {clubCode}
      </text>
      {/* Illuminated Floor-to-Ceiling Glass Facade */}
      <rect x="38" y="58" width="146" height="78" rx="3" fill="#0E3B5C" stroke="#BAE6FD" strokeWidth="1.1" />
      {[62, 86, 110, 134, 158].map((x) => (
        <line key={x} x1={x} y1="58" x2={x} y2="136" stroke="#7DD3FC" strokeWidth="0.9" opacity="0.6" />
      ))}
      {[82, 108].map((y) => (
        <line key={y} x1="38" y1={y} x2="184" y2={y} stroke="#7DD3FC" strokeWidth="0.9" opacity="0.6" />
      ))}
      {/* Landscaped Entry Plaza & Trees */}
      <rect x="20" y="148" width="280" height="10" rx="3" fill="#1E2F40" />
      {[32, 64, 160, 286].map((tx, i) => (
        <g key={i}>
          <rect x={tx - 1.5} y="140" width="3" height="10" fill="#785A3C" />
          <circle cx={tx} cy="136" r="7" fill="#15803D" stroke="#34D399" strokeWidth="0.8" />
        </g>
      ))}
    </g>
  );
}
