import sharp from 'sharp';
import fs from 'node:fs';

const iconSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F59668"/>
      <stop offset="38%" stop-color="#E56A43"/>
      <stop offset="72%" stop-color="#B64B7E"/>
      <stop offset="100%" stop-color="#5B46B3"/>
    </linearGradient>
    <radialGradient id="lens" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="#292338"/>
      <stop offset="100%" stop-color="#14121D"/>
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <circle cx="512" cy="512" r="356" fill="url(#lens)" stroke="#FFFFFF" stroke-width="26" stroke-opacity="0.96"/>
  <circle cx="512" cy="512" r="298" fill="none" stroke="#F4B24E" stroke-width="8" stroke-opacity="0.62"/>
  <g transform="translate(512,512)">
    <path d="M 0 -248 L 154 -96 L 62 -38 Z" fill="#FFFFFF"/>
    <path d="M 215 -124 L 188 86 L 76 36 Z" fill="#FFE6DC"/>
    <path d="M 215 124 L 0 248 L 0 104 Z" fill="#E6DFFF"/>
    <path d="M 0 248 L -154 96 L -62 38 Z" fill="#FFFFFF"/>
    <path d="M -215 124 L -188 -86 L -76 -36 Z" fill="#D5F4F2"/>
    <path d="M -215 -124 L 0 -248 L 0 -104 Z" fill="#FFE6DC"/>
  </g>
  <circle cx="512" cy="512" r="94" fill="#171522"/>
  <circle cx="512" cy="512" r="58" fill="url(#bg)"/>
  <circle cx="490" cy="490" r="18" fill="#FFFFFF" fill-opacity="0.92"/>
</svg>
`;

const splashSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732">
  <defs>
    <radialGradient id="g1" cx="15%" cy="12%" r="55%">
      <stop offset="0%" stop-color="#EB764E" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#F7EFE8" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="g2" cx="85%" cy="20%" r="52%">
      <stop offset="0%" stop-color="#6B4EB8" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#F7EFE8" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="g3" cx="50%" cy="85%" r="56%">
      <stop offset="0%" stop-color="#16A098" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#F7EFE8" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="iconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F59668"/>
      <stop offset="45%" stop-color="#E56A43"/>
      <stop offset="80%" stop-color="#B64B7E"/>
      <stop offset="100%" stop-color="#5B46B3"/>
    </linearGradient>
  </defs>
  <rect width="2732" height="2732" fill="#F7EFE8"/>
  <rect width="2732" height="2732" fill="url(#g1)"/>
  <rect width="2732" height="2732" fill="url(#g2)"/>
  <rect width="2732" height="2732" fill="url(#g3)"/>
  <g transform="translate(1366, 1280)">
    <rect x="-184" y="-184" width="368" height="368" rx="88" fill="url(#iconGrad)"/>
    <circle cx="0" cy="0" r="120" fill="#171522" fill-opacity="0.26" stroke="#FFFFFF" stroke-width="12"/>
    <path d="M 0 -88 L 56 -34 L 22 -14 Z" fill="#FFFFFF"/>
    <path d="M 76 -44 L 66 30 L 26 12 Z" fill="#FFE6DC"/>
    <path d="M 76 44 L 0 88 L 0 36 Z" fill="#E6DFFF"/>
    <path d="M 0 88 L -56 34 L -22 14 Z" fill="#FFFFFF"/>
    <path d="M -76 44 L -66 -30 L -26 -12 Z" fill="#D5F4F2"/>
    <path d="M -76 -44 L 0 -88 L 0 -36 Z" fill="#FFE6DC"/>
    <circle cx="0" cy="0" r="34" fill="#FFFFFF"/>
    <circle cx="0" cy="0" r="15" fill="#E56A43"/>
  </g>
  <text x="1366" y="1578" text-anchor="middle" font-family="Georgia, serif" font-size="92" font-weight="600" fill="#171514">OpticSense</text>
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

const splashBuf = await sharp(Buffer.from(splashSvg)).resize(2732, 2732).png().toBuffer();
for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
  fs.writeFileSync(`ios/App/App/Assets.xcassets/Splash.imageset/${name}`, splashBuf);
}

console.log('Generated Chromatic v3.0 iOS AppIcon (1024x1024), apple-touch-icon (180x180), and Splash screens.');
