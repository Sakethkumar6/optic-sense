import sharp from 'sharp';
import fs from 'node:fs';

/**
 * OpticSense Reworked Camera Lens Icon (1024x1024):
 * Flagship iOS 26/27 multi-element optical camera lens with soft volumetric studio
 * light pouring from above onto the upper lens rim & curved sapphire front glass.
 */
const iconSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <!-- Deep Anodized Obsidian Background -->
    <linearGradient id="bg" x1="25%" y1="0%" x2="75%" y2="100%">
      <stop offset="0%" stop-color="#221E33"/>
      <stop offset="48%" stop-color="#110F1B"/>
      <stop offset="100%" stop-color="#07060C"/>
    </linearGradient>

    <!-- Soft Volumetric Overhead Sunlight Wash (zero hard edges) -->
    <radialGradient id="overheadSun" cx="50%" cy="-2%" r="72%" fx="48%" fy="0%">
      <stop offset="0%" stop-color="#FFFDF7" stop-opacity="0.98"/>
      <stop offset="18%" stop-color="#FFE4C2" stop-opacity="0.72"/>
      <stop offset="42%" stop-color="#E56A43" stop-opacity="0.3"/>
      <stop offset="70%" stop-color="#6B4EB8" stop-opacity="0.1"/>
      <stop offset="100%" stop-color="#07060C" stop-opacity="0"/>
    </radialGradient>

    <!-- Secondary Soft Tilted Light Shaft (feathered via Gaussian blur) -->
    <radialGradient id="lightShaft" cx="46%" cy="16%" r="48%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.68"/>
      <stop offset="45%" stop-color="#FFD7B0" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#E56A43" stop-opacity="0"/>
    </radialGradient>

    <filter id="softBlur" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="24"/>
    </filter>

    <filter id="rimBlur" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="7"/>
    </filter>

    <!-- Outer Machined Dark Titanium Lens Barrel -->
    <linearGradient id="barrel" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="#A69FB8"/>
      <stop offset="12%" stop-color="#4A445E"/>
      <stop offset="38%" stop-color="#1A1826"/>
      <stop offset="76%" stop-color="#0E0D15"/>
      <stop offset="100%" stop-color="#353048"/>
    </linearGradient>

    <!-- Inner Stepped Barrel -->
    <linearGradient id="innerBarrel" x1="40%" y1="0%" x2="60%" y2="100%">
      <stop offset="0%" stop-color="#4C4663"/>
      <stop offset="35%" stop-color="#14131E"/>
      <stop offset="80%" stop-color="#09080F"/>
      <stop offset="100%" stop-color="#252236"/>
    </linearGradient>

    <!-- Signature Sony-Inspired Copper-Coral Anodized Accent Ring -->
    <linearGradient id="copperRing" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="#FFF5E6"/>
      <stop offset="16%" stop-color="#F7A072"/>
      <stop offset="48%" stop-color="#E56A43"/>
      <stop offset="78%" stop-color="#BD4878"/>
      <stop offset="100%" stop-color="#6B4EB8"/>
    </linearGradient>

    <!-- Multi-Coated Sapphire Optical Glass -->
    <radialGradient id="glass" cx="46%" cy="34%" r="64%">
      <stop offset="0%" stop-color="#3F6BB8"/>
      <stop offset="24%" stop-color="#29245F"/>
      <stop offset="52%" stop-color="#121633"/>
      <stop offset="80%" stop-color="#0B2F40"/>
      <stop offset="100%" stop-color="#04050B"/>
    </radialGradient>

    <!-- Zeiss / G-Master T* Emerald & Violet AR Coating Sheen -->
    <radialGradient id="coatingTeal" cx="72%" cy="74%" r="52%">
      <stop offset="0%" stop-color="#40EBC6" stop-opacity="0.58"/>
      <stop offset="42%" stop-color="#6750C4" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>

    <radialGradient id="coatingWarm" cx="30%" cy="22%" r="48%">
      <stop offset="0%" stop-color="#FFF2DC" stop-opacity="0.52"/>
      <stop offset="45%" stop-color="#E56A43" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>

    <!-- Curved Upper Sapphire Dome Specular Reflection -->
    <linearGradient id="domeCrescent" x1="48%" y1="0%" x2="52%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.92"/>
      <stop offset="38%" stop-color="#FFEAD6" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>

    <!-- Feathered Top-Rim Specular Light Gradient (fades cleanly to transparent at both ends!) -->
    <linearGradient id="topRimGrad" x1="0%" y1="50%" x2="100%" y2="50%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="25%" stop-color="#FFEAD0" stop-opacity="0.55"/>
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="1"/>
      <stop offset="75%" stop-color="#FFEAD0" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>

    <!-- Lower Curved Optical Teal-Indigo Caustic Rim -->
    <linearGradient id="bottomCaustic" x1="0%" y1="50%" x2="100%" y2="50%">
      <stop offset="0%" stop-color="#56E8CE" stop-opacity="0"/>
      <stop offset="35%" stop-color="#56E8CE" stop-opacity="0.72"/>
      <stop offset="65%" stop-color="#9A82F5" stop-opacity="0.6"/>
      <stop offset="100%" stop-color="#9A82F5" stop-opacity="0"/>
    </linearGradient>

    <!-- Crisp Optical Sunstar Flare Glow -->
    <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="1"/>
      <stop offset="22%" stop-color="#FFF0D9" stop-opacity="0.88"/>
      <stop offset="55%" stop-color="#F59668" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#E56A43" stop-opacity="0"/>
    </radialGradient>

    <!-- Grounding Shadow -->
    <radialGradient id="dropShadow" cx="50%" cy="50%" r="50%">
      <stop offset="68%" stop-color="#000000" stop-opacity="0.74"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- Obsidian Canvas -->
  <rect width="1024" height="1024" fill="url(#bg)"/>

  <!-- Smooth Soft Overhead Sunlight Pouring Down -->
  <rect width="1024" height="1024" fill="url(#overheadSun)"/>
  <ellipse cx="486" cy="146" rx="340" ry="180" fill="url(#lightShaft)" filter="url(#softBlur)"/>

  <!-- Grounding Lens Shadow -->
  <circle cx="512" cy="566" r="418" fill="url(#dropShadow)"/>

  <!-- Outer Machined Dark Titanium Lens Barrel -->
  <circle cx="512" cy="542" r="378" fill="url(#barrel)" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="5"/>

  <!-- Precision Focus Ring Knurling -->
  <circle cx="512" cy="542" r="358" fill="none" stroke="#FFFFFF" stroke-opacity="0.11" stroke-width="14" stroke-dasharray="4 10"/>

  <!-- Signature Copper-Coral Chromatic Lens Ring -->
  <circle cx="512" cy="542" r="336" fill="none" stroke="url(#copperRing)" stroke-width="20"/>
  <circle cx="512" cy="542" r="325" fill="none" stroke="#000000" stroke-opacity="0.6" stroke-width="4"/>

  <!-- Stepped Inner Lens Barrel -->
  <circle cx="512" cy="542" r="306" fill="url(#innerBarrel)" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="4"/>
  <circle cx="512" cy="542" r="286" fill="none" stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="2.5"/>

  <!-- Recessed Deep Sapphire Multi-Coated Front Glass Element -->
  <circle cx="512" cy="542" r="268" fill="url(#glass)" stroke="#9B89F0" stroke-opacity="0.32" stroke-width="4"/>
  <circle cx="512" cy="542" r="264" fill="url(#coatingTeal)"/>
  <circle cx="512" cy="542" r="264" fill="url(#coatingWarm)"/>

  <!-- Inner Precision Glass Element Rings -->
  <circle cx="512" cy="542" r="218" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="3"/>
  <circle cx="512" cy="542" r="174" fill="none" stroke="#8AD0F8" stroke-opacity="0.18" stroke-width="2.5"/>

  <!-- 6-Blade Subtle Recessed Aperture Iris -->
  <g transform="translate(512,542)" opacity="0.58">
    <path d="M 0 -144 L 98 -64 L 44 -26 Z" fill="#1C2038" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="2"/>
    <path d="M 126 -72 L 116 48 L 46 22 Z" fill="#14172B" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="2"/>
    <path d="M 126 72 L 0 144 L 0 58 Z" fill="#181C33" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="2"/>
    <path d="M 0 144 L -98 64 L -44 26 Z" fill="#121527" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="2"/>
    <path d="M -126 72 L -116 -48 L -46 -22 Z" fill="#1B1E35" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="2"/>
    <path d="M -126 -72 L 0 -144 L 0 -58 Z" fill="#15182C" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="2"/>
  </g>

  <!-- Central Deep Optical Pupil -->
  <circle cx="512" cy="542" r="118" fill="#05060E" stroke="#F59668" stroke-opacity="0.44" stroke-width="4.5"/>
  <circle cx="512" cy="542" r="76" fill="#020308"/>

  <!-- Delicate Internal Glass Catchlights -->
  <circle cx="546" cy="574" r="25" fill="#40EBC6" opacity="0.46"/>
  <circle cx="484" cy="508" r="19" fill="#FFFFFF" opacity="0.9"/>
  <circle cx="464" cy="488" r="8" fill="#FFE8D0" opacity="0.7"/>

  <!-- Smooth Curved Sapphire Dome Reflection Catching Overhead Light -->
  <path d="M 290 452 A 232 232 0 0 1 734 452 C 646 410 378 410 290 452 Z" fill="url(#domeCrescent)"/>

  <!-- Lower Curved Teal-Violet Optical Caustic Rim -->
  <path d="M 326 714 A 242 242 0 0 0 698 714" fill="none" stroke="url(#bottomCaustic)" stroke-width="11" stroke-linecap="round"/>

  <!-- Feathered Soft Specular Top Rim Light Kissing the Top of the Barrel -->
  <path d="M 218 310 A 376 376 0 0 1 806 310" fill="none" stroke="url(#topRimGrad)" stroke-width="24" filter="url(#rimBlur)" opacity="0.85"/>
  <path d="M 250 282 A 376 376 0 0 1 774 282" fill="none" stroke="url(#topRimGrad)" stroke-width="7"/>

  <!-- Radiant Photorealistic Anamorphic Optical Sunstar Flare Kissing the Top Curve of the Lens -->
  <g transform="translate(512, 164)">
    <!-- Soft volumetric golden-white light halo -->
    <circle cx="0" cy="0" r="158" fill="url(#starGlow)" opacity="0.92"/>
    <!-- Razor-thin horizontal anamorphic lens streak -->
    <ellipse cx="0" cy="0" rx="260" ry="3.6" fill="url(#topRimGrad)" opacity="0.96"/>
    <ellipse cx="0" cy="0" rx="180" ry="8" fill="url(#topRimGrad)" filter="url(#rimBlur)" opacity="0.72"/>
    <!-- Razor-thin vertical optical diffraction spike -->
    <ellipse cx="0" cy="0" rx="3.2" ry="104" fill="#FFFFFF" opacity="0.88" filter="url(#rimBlur)"/>
    <ellipse cx="0" cy="0" rx="1.8" ry="88" fill="#FFFFFF" opacity="0.95"/>
    <!-- Subtle crisp 45-degree diffraction rays -->
    <g transform="rotate(45)" opacity="0.58">
      <ellipse cx="0" cy="0" rx="68" ry="1.8" fill="#FFF4E2"/>
      <ellipse cx="0" cy="0" rx="1.8" ry="68" fill="#FFF4E2"/>
    </g>
    <!-- Pure radiant specular core -->
    <circle cx="0" cy="0" r="22" fill="#FFFFFF" filter="url(#rimBlur)" opacity="0.9"/>
    <circle cx="0" cy="0" r="10" fill="#FFFFFF"/>
  </g>

  <!-- Subtle Optical Axis Bokeh Ghosts Below Center -->
  <circle cx="596" cy="656" r="30" fill="#F59668" opacity="0.24"/>
  <circle cx="642" cy="712" r="16" fill="#40EBC6" opacity="0.42"/>
  <circle cx="672" cy="748" r="9" fill="#B79BFF" opacity="0.38"/>
</svg>
`;

const splashSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732">
  <defs>
    <radialGradient id="g1" cx="15%" cy="12%" r="55%">
      <stop offset="0%" stop-color="#EB764E" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#F7EFE8" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="g2" cx="85%" cy="20%" r="52%">
      <stop offset="0%" stop-color="#6B4EB8" stop-opacity="0.26"/>
      <stop offset="100%" stop-color="#F7EFE8" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="g3" cx="50%" cy="85%" r="56%">
      <stop offset="0%" stop-color="#16A098" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#F7EFE8" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="splashIconClip">
      <rect x="0" y="0" width="1024" height="1024" rx="230"/>
    </clipPath>
  </defs>
  <rect width="2732" height="2732" fill="#F7EFE8"/>
  <rect width="2732" height="2732" fill="url(#g1)"/>
  <rect width="2732" height="2732" fill="url(#g2)"/>
  <rect width="2732" height="2732" fill="url(#g3)"/>
  <g transform="translate(1176, 1084) scale(0.37109375)" clip-path="url(#splashIconClip)">
    ${iconSvg.replace(/<svg[^>]*>/, '').replace(/<\/svg>/, '')}
  </g>
  <text x="1366" y="1596" text-anchor="middle" font-family="Georgia, serif" font-size="92" font-weight="600" fill="#171514">OpticSense</text>
</svg>
`;

await sharp(Buffer.from(iconSvg))
  .resize(1024, 1024)
  .png()
  .toFile('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');

await sharp(Buffer.from(iconSvg))
  .resize(180, 180)
  .png()
  .toFile('public/apple-touch-icon.png');

const faviconSvg = iconSvg
  .replace('width="1024" height="1024"', 'width="64" height="64"')
  .replace(
    '<rect width="1024" height="1024" fill="url(#bg)"/>',
    '<clipPath id="favClip"><rect width="1024" height="1024" rx="236"/></clipPath><g clip-path="url(#favClip)"><rect width="1024" height="1024" fill="url(#bg)"/>'
  )
  .replace('</svg>', '</g></svg>');

fs.writeFileSync('public/favicon.svg', faviconSvg.trim() + '\n');

const splashBuf = await sharp(Buffer.from(splashSvg)).resize(2732, 2732).png().toBuffer();
for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
  fs.writeFileSync(`ios/App/App/Assets.xcassets/Splash.imageset/${name}`, splashBuf);
}

console.log('Generated refined Camera Lens + Overhead Light iOS AppIcon, favicon, and Splash screens.');
