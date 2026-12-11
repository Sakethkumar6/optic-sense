import React from 'react';

interface OpticSenseLogoProps {
  className?: string;
  size?: number;
}

/**
 * OpticSense Reworked Camera Lens Mark:
 * Precision anodized optical barrel, Sony-inspired copper-coral mount ring,
 * multi-coated sapphire optical glass dome, recessed iris, and radiant studio
 * light + anamorphic sunstar flare shining onto the top edge of the camera lens.
 */
export const OpticSenseLogo: React.FC<OpticSenseLogoProps> = ({ className = 'w-9 h-9', size }) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-bg`} x1="25%" y1="0%" x2="75%" y2="100%">
          <stop offset="0%" stopColor="#242036" />
          <stop offset="50%" stopColor="#12101C" />
          <stop offset="100%" stopColor="#07060C" />
        </linearGradient>

        <radialGradient id={`${uid}-overhead`} cx="50%" cy="0%" r="74%">
          <stop offset="0%" stopColor="#FFFDF7" stopOpacity="0.98" />
          <stop offset="22%" stopColor="#FFE1BF" stopOpacity="0.72" />
          <stop offset="48%" stopColor="#E56A43" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#07060C" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={`${uid}-barrel`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#A69FB8" />
          <stop offset="16%" stopColor="#46405A" />
          <stop offset="48%" stopColor="#161420" />
          <stop offset="100%" stopColor="#353048" />
        </linearGradient>

        <linearGradient id={`${uid}-copper`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#FFF5E6" />
          <stop offset="22%" stopColor="#F7A072" />
          <stop offset="55%" stopColor="#E56A43" />
          <stop offset="85%" stopColor="#BD4878" />
          <stop offset="100%" stopColor="#6B4EB8" />
        </linearGradient>

        <radialGradient id={`${uid}-glass`} cx="46%" cy="34%" r="64%">
          <stop offset="0%" stopColor="#3F6BB8" />
          <stop offset="28%" stopColor="#29245F" />
          <stop offset="58%" stopColor="#121633" />
          <stop offset="85%" stopColor="#0B2F40" />
          <stop offset="100%" stopColor="#04050B" />
        </radialGradient>

        <radialGradient id={`${uid}-teal`} cx="74%" cy="74%" r="52%">
          <stop offset="0%" stopColor="#40EBC6" stopOpacity="0.62" />
          <stop offset="46%" stopColor="#6750C4" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={`${uid}-dome`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.94" />
          <stop offset="44%" stopColor="#FFE8D4" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>

        <linearGradient id={`${uid}-rim`} x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>

        <radialGradient id={`${uid}-flare`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="30%" stopColor="#FFEED6" stopOpacity="0.86" />
          <stop offset="100%" stopColor="#E56A43" stopOpacity="0" />
        </radialGradient>

        <clipPath id={`${uid}-sq`}>
          <rect x="0" y="0" width="120" height="120" rx="28" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${uid}-sq)`}>
        <rect width="120" height="120" fill={`url(#${uid}-bg)`} />
        <rect width="120" height="120" fill={`url(#${uid}-overhead)`} />

        {/* Outer Barrel & Signature Copper-Coral Mount Ring */}
        <circle cx="60" cy="64" r="44.5" fill={`url(#${uid}-barrel)`} stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="1" />
        <circle cx="60" cy="64" r="39.5" fill="none" stroke={`url(#${uid}-copper)`} strokeWidth="2.8" />
        <circle cx="60" cy="64" r="35.5" fill="#0B0A13" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="0.8" />

        {/* Multi-Coated Sapphire Front Element */}
        <circle cx="60" cy="64" r="31.5" fill={`url(#${uid}-glass)`} stroke="#9B89F0" strokeOpacity="0.34" strokeWidth="0.9" />
        <circle cx="60" cy="64" r="31" fill={`url(#${uid}-teal)`} />
        <circle cx="60" cy="64" r="22.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="0.8" />

        {/* Recessed Pupil & Catchlights */}
        <circle cx="60" cy="64" r="14" fill="#05060E" stroke="#F59668" strokeOpacity="0.46" strokeWidth="1" />
        <circle cx="60" cy="64" r="8.5" fill="#020308" />
        <circle cx="64" cy="68" r="3.2" fill="#40EBC6" opacity="0.52" />
        <circle cx="56.5" cy="60" r="2.6" fill="#FFFFFF" opacity="0.92" />

        {/* Curved Glass Specular Crescent */}
        <path d="M 34 53 A 27 27 0 0 1 86 53 C 75 48 45 48 34 53 Z" fill={`url(#${uid}-dome)`} />

        {/* Feathered Top Rim Specular Highlight */}
        <path d="M 28 34 A 44 44 0 0 1 92 34" fill="none" stroke={`url(#${uid}-rim)`} strokeWidth="2.2" />

        {/* Radiant Anamorphic Optical Sunstar Flare Kissing Top of Camera Lens */}
        <g transform="translate(60, 19.5)">
          <circle cx="0" cy="0" r="18" fill={`url(#${uid}-flare)`} />
          <ellipse cx="0" cy="0" rx="30" ry="1.1" fill={`url(#${uid}-rim)`} opacity="0.96" />
          <ellipse cx="0" cy="0" rx="0.9" ry="11.5" fill="#FFFFFF" opacity="0.92" />
          <circle cx="0" cy="0" r="2.8" fill="#FFFFFF" />
        </g>

        {/* Optical Axis Flare Bokeh */}
        <circle cx="71" cy="77" r="3.8" fill="#F59668" opacity="0.3" />
        <circle cx="76" cy="83" r="2" fill="#40EBC6" opacity="0.48" />
      </g>
    </svg>
  );
};
