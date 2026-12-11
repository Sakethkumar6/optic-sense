import sharp from 'sharp';
import fs from 'node:fs';

const iconSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E28464"/>
      <stop offset="55%" stop-color="#D97757"/>
      <stop offset="100%" stop-color="#BF5B3A"/>
    </linearGradient>
    <radialGradient id="lens" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="#2A2825"/>
      <stop offset="100%" stop-color="#141413"/>
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <circle cx="512" cy="512" r="350" fill="url(#lens)" stroke="#FAF9F5" stroke-width="26" stroke-opacity="0.94"/>
  <circle cx="512" cy="512" r="295" fill="none" stroke="#D97757" stroke-width="8" stroke-opacity="0.5"/>
  <g transform="translate(512,512)">
    <path d="M 0 -248 L 154 -96 L 62 -38 Z" fill="#FAF9F5"/>
    <path d="M 215 -124 L 188 86 L 76 36 Z" fill="#EFEAE1"/>
    <path d="M 215 124 L 0 248 L 0 104 Z" fill="#E3D7C8"/>
    <path d="M 0 248 L -154 96 L -62 38 Z" fill="#FAF9F5"/>
    <path d="M -215 124 L -188 -86 L -76 -36 Z" fill="#EFEAE1"/>
    <path d="M -215 -124 L 0 -248 L 0 -104 Z" fill="#E3D7C8"/>
  </g>
  <circle cx="512" cy="512" r="92" fill="#141413"/>
  <circle cx="512" cy="512" r="56" fill="#D97757"/>
  <circle cx="492" cy="492" r="18" fill="#FAF9F5" fill-opacity="0.88"/>
</svg>
`;

const splashSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732">
  <rect width="2732" height="2732" fill="#FAF9F5"/>
  <g transform="translate(1366, 1280)">
    <rect x="-180" y="-180" width="360" height="360" rx="84" fill="#D97757"/>
    <circle cx="0" cy="0" r="118" fill="#141413" fill-opacity="0.22" stroke="#FAF9F5" stroke-width="12"/>
    <path d="M 0 -88 L 56 -34 L 22 -14 Z" fill="#FAF9F5"/>
    <path d="M 76 -44 L 66 30 L 26 12 Z" fill="#EFEAE1"/>
    <path d="M 76 44 L 0 88 L 0 36 Z" fill="#E3D7C8"/>
    <path d="M 0 88 L -56 34 L -22 14 Z" fill="#FAF9F5"/>
    <path d="M -76 44 L -66 -30 L -26 -12 Z" fill="#EFEAE1"/>
    <path d="M -76 -44 L 0 -88 L 0 -36 Z" fill="#E3D7C8"/>
    <circle cx="0" cy="0" r="32" fill="#FAF9F5"/>
    <circle cx="0" cy="0" r="14" fill="#D97757"/>
  </g>
  <text x="1366" y="1565" text-anchor="middle" font-family="Georgia, serif" font-size="88" font-weight="600" fill="#141413">OpticSense</text>
  <text x="1366" y="1635" text-anchor="middle" font-family="-apple-system, sans-serif" font-size="38" fill="#6F6D66">Through Your Camera's Eyes</text>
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

console.log('Generated Claude-themed iOS AppIcon (1024x1024), apple-touch-icon (180x180), and Splash screens.');
