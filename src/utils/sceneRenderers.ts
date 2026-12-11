import type { CameraSettings, OpticalTelemetry, ScenarioId, SonyCameraSpec } from '../types/camera';

export interface RenderContextArgs {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  t: number; // elapsed seconds
  settings: CameraSettings;
  telemetry: OpticalTelemetry;
  camera: SonyCameraSpec;
  extraBlurPx?: number;
}

function getBlur(telemetry: OpticalTelemetry, planeId: string, fallback = 0, extra = 0): number {
  const b = (telemetry.planeSharpness[planeId]?.cocPx ?? fallback) * 0.72 + extra;
  return Math.max(0, Math.min(14, b));
}

function withBlur(
  ctx: CanvasRenderingContext2D,
  blurPx: number,
  draw: () => void
): void {
  ctx.save();
  if (blurPx > 0.35) {
    ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  }
  draw();
  ctx.restore();
}

/**
 * Helper to draw a stylized, friendly human figure with crisp face & eyes
 * so depth-of-field sharpness changes are immediately visible!
 */
function drawPerson(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  opts: {
    shirtColor: string;
    hairColor: string;
    skinColor: string;
    hasGlasses?: boolean;
    longHair?: boolean;
    smile?: boolean;
    bobOffset?: number;
  }
) {
  ctx.save();
  ctx.translate(x, y + (opts.bobOffset ?? 0));
  ctx.scale(scale, scale);

  // Shoulders / Torso
  ctx.fillStyle = opts.shirtColor;
  ctx.beginPath();
  ctx.roundRect(-34, 24, 68, 92, [28, 28, 8, 8]);
  ctx.fill();

  // Subtle collar detail
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(-12, 24);
  ctx.lineTo(0, 42);
  ctx.lineTo(12, 24);
  ctx.closePath();
  ctx.fill();

  // Neck
  ctx.fillStyle = opts.skinColor;
  ctx.fillRect(-9, 10, 18, 20);

  // Long hair behind head
  if (opts.longHair) {
    ctx.fillStyle = opts.hairColor;
    ctx.beginPath();
    ctx.roundRect(-27, -36, 54, 62, 22);
    ctx.fill();
  }

  // Head
  ctx.fillStyle = opts.skinColor;
  ctx.beginPath();
  ctx.ellipse(0, -10, 22, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair cap
  ctx.fillStyle = opts.hairColor;
  ctx.beginPath();
  ctx.arc(0, -16, 23, Math.PI * 0.96, Math.PI * 2.04);
  ctx.quadraticCurveTo(10, -28, -16, -24);
  ctx.closePath();
  ctx.fill();

  // Eyes (sharpness reference!)
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(-8, -11, 4.2, 3.2, 0, 0, Math.PI * 2);
  ctx.ellipse(8, -11, 4.2, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(-8, -11, 2.2, 0, Math.PI * 2);
  ctx.arc(8, -11, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Tiny catchlights in eyes
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-7.2, -12, 0.85, 0, Math.PI * 2);
  ctx.arc(8.8, -12, 0.85, 0, Math.PI * 2);
  ctx.fill();

  // Glasses
  if (opts.hasGlasses) {
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-14.5, -16, 12.5, 9.5, 3);
    ctx.roundRect(2, -16, 12.5, 9.5, 3);
    ctx.moveTo(-2, -11.5);
    ctx.lineTo(2, -11.5);
    ctx.stroke();
  }

  // Smile
  ctx.strokeStyle = '#7C2D12';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (opts.smile !== false) {
    ctx.arc(0, -3, 7.5, 0.18 * Math.PI, 0.82 * Math.PI);
  } else {
    ctx.moveTo(-5, 1);
    ctx.lineTo(5, 1);
  }
  ctx.stroke();

  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* 1. GROUP PHOTO (5+ PEOPLE STAGGERED IN 2 DEPTH ROWS)                       */
/* -------------------------------------------------------------------------- */
function renderGroupPhoto({ ctx, w, h, t, telemetry, extraBlurPx = 0 }: RenderContextArgs) {
  const bgBlur = getBlur(telemetry, 'park-bg', 6, extraBlurPx);
  const backBlur = getBlur(telemetry, 'back-row', 2, extraBlurPx);
  const frontBlur = getBlur(telemetry, 'front-row', 0, extraBlurPx);

  // Layer 1: Park Background (18m)
  withBlur(ctx, bgBlur, () => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, '#60A5FA');
    sky.addColorStop(1, '#DBEAFE');
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, w + 60, h * 0.68);

    // Distant sunlit hills & park trees
    ctx.fillStyle = '#86EFAC';
    ctx.beginPath();
    ctx.moveTo(-20, h * 0.6);
    ctx.quadraticCurveTo(w * 0.28, h * 0.48, w * 0.6, h * 0.57);
    ctx.quadraticCurveTo(w * 0.85, h * 0.5, w + 20, h * 0.58);
    ctx.lineTo(w + 20, h + 20);
    ctx.lineTo(-20, h + 20);
    ctx.closePath();
    ctx.fill();

    // Lush park trees
    const treeXs = [0.09, 0.22, 0.78, 0.91];
    treeXs.forEach((tx, idx) => {
      const cx = w * tx;
      const cy = h * (0.34 + (idx % 2) * 0.05);
      ctx.fillStyle = '#6B4F3B';
      ctx.fillRect(cx - 7, cy + 25, 14, 90);
      ctx.fillStyle = idx % 2 === 0 ? '#2E7D32' : '#34A853';
      ctx.beginPath();
      ctx.arc(cx, cy, 48, 0, Math.PI * 2);
      ctx.arc(cx - 28, cy + 16, 34, 0, Math.PI * 2);
      ctx.arc(cx + 28, cy + 16, 34, 0, Math.PI * 2);
      ctx.fill();
    });

    // Sunlit lawn foreground ground
    const lawn = ctx.createLinearGradient(0, h * 0.6, 0, h);
    lawn.addColorStop(0, '#4ADE80');
    lawn.addColorStop(1, '#1E8E3E');
    ctx.fillStyle = lawn;
    ctx.fillRect(-30, h * 0.62, w + 60, h * 0.45);
  });

  // Layer 2: Back Row (2 people at 3.8m)
  withBlur(ctx, backBlur, () => {
    const sway = Math.sin(t * 1.4) * 1.6;
    drawPerson(ctx, w * 0.37, h * 0.57, 1.05, {
      shirtColor: '#1E8E3E',
      hairColor: '#2C2420',
      skinColor: '#E5B28C',
      hasGlasses: true,
      bobOffset: sway,
    });
    drawPerson(ctx, w * 0.63, h * 0.56, 1.06, {
      shirtColor: '#1A73E8',
      hairColor: '#4A3122',
      skinColor: '#F3C7A6',
      longHair: true,
      bobOffset: -sway,
    });
  });

  // Layer 3: Front Row (3 people at 2.2m)
  withBlur(ctx, frontBlur, () => {
    const bob = Math.sin(t * 1.8) * 1.4;
    drawPerson(ctx, w * 0.25, h * 0.72, 1.32, {
      shirtColor: '#3B82F6',
      hairColor: '#1E1B18',
      skinColor: '#C98F68',
      longHair: true,
      bobOffset: bob,
    });
    drawPerson(ctx, w * 0.5, h * 0.73, 1.35, {
      shirtColor: '#0D9488',
      hairColor: '#3A261A',
      skinColor: '#F0C09E',
      hasGlasses: true,
      bobOffset: -bob * 0.6,
    });
    drawPerson(ctx, w * 0.75, h * 0.72, 1.32, {
      shirtColor: '#2563EB',
      hairColor: '#5B3A29',
      skinColor: '#DEAA84',
      bobOffset: bob * 0.8,
    });
  });
}

/* -------------------------------------------------------------------------- */
/* 2. HEAVY RAIN & WET STREETS                                                */
/* -------------------------------------------------------------------------- */
function renderHeavyRain({ ctx, w, h, t, settings, telemetry, extraBlurPx = 0 }: RenderContextArgs) {
  const bgBlur = getBlur(telemetry, 'street-bg', 6, extraBlurPx);
  const personBlur = getBlur(telemetry, 'umbrella-person', 0, extraBlurPx);
  const rainFgBlur = getBlur(telemetry, 'rain-fg', 4, extraBlurPx);

  // Layer 1: Moody wet twilight street & neon reflections
  withBlur(ctx, bgBlur, () => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, '#1E293B');
    sky.addColorStop(1, '#334155');
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, w + 60, h * 0.68);

    // Buildings & warm/cool glowing shop windows
    const bldgs = [
      { x: 0.04, w: 0.2, h: 0.46, glow: '#60A5FA' },
      { x: 0.25, w: 0.18, h: 0.52, glow: '#34D399' },
      { x: 0.58, w: 0.22, h: 0.48, glow: '#93C5FD' },
      { x: 0.81, w: 0.18, h: 0.44, glow: '#FCD34D' },
    ];
    bldgs.forEach((b) => {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(w * b.x, h * (0.64 - b.h), w * b.w, h * b.h);
      ctx.fillStyle = b.glow;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(w * b.x + 12, h * 0.44, w * b.w - 24, 34);
      ctx.globalAlpha = 1;
    });

    // Wet asphalt with glossy vertical reflections
    const road = ctx.createLinearGradient(0, h * 0.62, 0, h);
    road.addColorStop(0, '#1E293B');
    road.addColorStop(1, '#0B1120');
    ctx.fillStyle = road;
    ctx.fillRect(-30, h * 0.62, w + 60, h * 0.45);

    bldgs.forEach((b) => {
      const grad = ctx.createLinearGradient(0, h * 0.64, 0, h);
      grad.addColorStop(0, b.glow);
      grad.addColorStop(1, 'rgba(15,23,42,0)');
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(w * b.x + 14, h * 0.65, w * b.w - 28, h * 0.33);
      ctx.globalAlpha = 1;
    });
  });

  // Layer 2: Walker with bright Google Blue umbrella (4.5m)
  const walkX = w * 0.48 + Math.sin(t * 0.7) * 24;
  const walkBob = Math.abs(Math.sin(t * 3.4)) * 5;
  const motionSmear = telemetry.subjectMotionBlur * 18;

  withBlur(ctx, personBlur, () => {
    const drawWalker = (offsetX: number, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(walkX + offsetX, h * 0.66 - walkBob);

      // Raincoat & legs
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(-16, 42, 10, 56);
      ctx.fillRect(6, 42, 10, 56);
      ctx.fillStyle = '#0F766E';
      ctx.beginPath();
      ctx.roundRect(-28, -8, 56, 68, 16);
      ctx.fill();

      // Face looking ahead
      ctx.fillStyle = '#E8BA97';
      ctx.beginPath();
      ctx.arc(0, -24, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(-5, -25, 2, 0, Math.PI * 2);
      ctx.arc(5, -25, 2, 0, Math.PI * 2);
      ctx.fill();

      // Umbrella shaft & canopy
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(10, 12);
      ctx.lineTo(6, -78);
      ctx.stroke();

      ctx.fillStyle = '#1A73E8';
      ctx.beginPath();
      ctx.arc(4, -44, 62, Math.PI * 1.05, Math.PI * 1.95);
      ctx.closePath();
      ctx.fill();

      // Umbrella highlight rib
      ctx.strokeStyle = '#93C5FD';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(4, -44, 60, Math.PI * 1.25, Math.PI * 1.75);
      ctx.stroke();

      ctx.restore();
    };

    if (motionSmear > 2) {
      drawWalker(-motionSmear, 0.25);
      drawWalker(-motionSmear * 0.5, 0.45);
    }
    drawWalker(0, 1);
  });

  // Layer 3: Animated Falling Raindrops (streak length = physical shutter speed!)
  // Fast non-nested rendering: modulate stroke width & opacity by rainFgBlur instead of heavy per-drop blur!
  const streakLen = Math.max(4, Math.min(58, 6 + Math.pow(settings.shutterSeconds * 160, 0.65) * 14));
  const slant = streakLen * 0.22;
  const softFactor = Math.min(1, rainFgBlur / 8);

  ctx.save();
  ctx.strokeStyle = `rgba(226, 240, 255, ${(0.74 - softFactor * 0.34).toFixed(2)})`;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 68; i++) {
    const seed = i * 97.31;
    const speed = 340 + (i % 5) * 70;
    const x = ((seed * 13.7 + t * 55) % (w + 80)) - 40;
    const y = ((seed * 19.3 + t * speed) % (h + 80)) - 40;
    ctx.moveTo(x, y);
    ctx.lineTo(x - slant, y + streakLen);
  }
  ctx.lineWidth = 1.4 + softFactor * 2.4;
  ctx.stroke();
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* 3. NIGHT CITY & NEON LIGHTS                                                */
/* -------------------------------------------------------------------------- */
function renderNightCity({ ctx, w, h, t, settings, telemetry, extraBlurPx = 0 }: RenderContextArgs) {
  const skyBlur = getBlur(telemetry, 'skyline', 3, extraBlurPx);
  const streetBlur = getBlur(telemetry, 'neon-cars', 0, extraBlurPx);

  // Layer 1: Deep night skyline & illuminated towers
  withBlur(ctx, skyBlur, () => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.66);
    sky.addColorStop(0, '#090E1A');
    sky.addColorStop(1, '#1E293B');
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, w + 60, h * 0.72);

    const towers = [
      { x: 0.06, w: 0.12, h: 0.42 },
      { x: 0.19, w: 0.14, h: 0.56 },
      { x: 0.35, w: 0.11, h: 0.48 },
      { x: 0.49, w: 0.15, h: 0.6 },
      { x: 0.67, w: 0.13, h: 0.51 },
      { x: 0.82, w: 0.14, h: 0.44 },
    ];
    towers.forEach((tw, idx) => {
      const bx = w * tw.x;
      const by = h * (0.66 - tw.h);
      const bw = w * tw.w;
      const bh = h * tw.h;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(bx, by, bw, bh);

      // Glowing office windows
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 4; c++) {
          if ((r * 3 + c + idx) % 3 === 0) continue;
          ctx.fillStyle = (r + c) % 4 === 0 ? '#60A5FA' : (r + c) % 5 === 0 ? '#34D399' : '#FDE68A';
          ctx.globalAlpha = 0.68;
          ctx.fillRect(bx + 8 + c * ((bw - 16) / 4), by + 12 + r * 22, 8, 10);
        }
      }
      ctx.globalAlpha = 1;
    });
  });

  // Layer 2: Neon Street Signs + Moving Traffic Light Trails
  withBlur(ctx, streetBlur, () => {
    // Street surface
    const road = ctx.createLinearGradient(0, h * 0.65, 0, h);
    road.addColorStop(0, '#111827');
    road.addColorStop(1, '#070B14');
    ctx.fillStyle = road;
    ctx.fillRect(-30, h * 0.65, w + 60, h * 0.42);

    // Neon signs (Google Blue & Green dominant neon accents — fast layered glow without expensive shadowBlur!)
    const signs = [
      { x: w * 0.14, y: h * 0.48, text: 'METRO', color: '#4285F4' },
      { x: w * 0.72, y: h * 0.46, text: 'OPEN 24H', color: '#34A853' },
    ];
    signs.forEach((s) => {
      ctx.save();
      ctx.fillStyle = s.color;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.roundRect(s.x - 48, s.y - 22, 96, 42, 8);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(s.x - 42, s.y - 16, 84, 30);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(s.text, s.x, s.y + 4);
      ctx.restore();
    });

    // Moving cars & long-exposure light trails!
    const trailPx = Math.min(w * 0.55, Math.max(8, settings.shutterSeconds * 340));
    const car1X = ((t * 170) % (w + 220)) - 110;
    const car2X = w + 110 - ((t * 200) % (w + 220));

    // Car 1 heading right (red tail trails)
    const grad1 = ctx.createLinearGradient(car1X - trailPx, 0, car1X, 0);
    grad1.addColorStop(0, 'rgba(234,67,53,0)');
    grad1.addColorStop(1, 'rgba(234,67,53,0.92)');
    ctx.strokeStyle = grad1;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(car1X - trailPx, h * 0.78);
    ctx.lineTo(car1X, h * 0.78);
    ctx.moveTo(car1X - trailPx, h * 0.81);
    ctx.lineTo(car1X, h * 0.81);
    ctx.stroke();

    // Car body visible when shutter is fast enough
    if (settings.shutterSeconds <= 1 / 15) {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(car1X - 24, h * 0.74, 58, 22, 6);
      ctx.fill();
    }

    // Car 2 heading left (bright white-gold headlight trails)
    const grad2 = ctx.createLinearGradient(car2X + trailPx, 0, car2X, 0);
    grad2.addColorStop(0, 'rgba(255,250,220,0)');
    grad2.addColorStop(1, 'rgba(255,250,235,0.95)');
    ctx.strokeStyle = grad2;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(car2X + trailPx, h * 0.85);
    ctx.lineTo(car2X, h * 0.85);
    ctx.moveTo(car2X + trailPx, h * 0.88);
    ctx.lineTo(car2X, h * 0.88);
    ctx.stroke();

    if (settings.shutterSeconds <= 1 / 15) {
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.roundRect(car2X - 26, h * 0.81, 60, 22, 6);
      ctx.fill();
    }
  });
}

/* -------------------------------------------------------------------------- */
/* 4. GOLDEN MORNING SUNRISE                                                  */
/* -------------------------------------------------------------------------- */
function renderGoldenMorning({ ctx, w, h, t, telemetry, extraBlurPx = 0 }: RenderContextArgs) {
  const skyBlur = getBlur(telemetry, 'sunrise-horizon', 2, extraBlurPx);
  const runnerBlur = getBlur(telemetry, 'morning-jogger', 0, extraBlurPx);

  // Layer 1: Luminous sunrise sky, rising sun & layered misty hills
  withBlur(ctx, skyBlur, () => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
    sky.addColorStop(0, '#3B82F6');
    sky.addColorStop(0.42, '#93C5FD');
    sky.addColorStop(0.75, '#FDE68A');
    sky.addColorStop(1, '#FDBA74');
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, w + 60, h * 0.75);

    // Rising Morning Sun + soft glow
    const sunX = w * 0.68;
    const sunY = h * 0.45;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 175);
    sunGlow.addColorStop(0, 'rgba(255,255,245,0.98)');
    sunGlow.addColorStop(0.28, 'rgba(254,240,138,0.65)');
    sunGlow.addColorStop(1, 'rgba(251,188,4,0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 175, 0, Math.PI * 2);
    ctx.fill();

    // Layered rolling misty hills
    ctx.fillStyle = '#4D7C6F';
    ctx.beginPath();
    ctx.moveTo(-20, h * 0.64);
    ctx.quadraticCurveTo(w * 0.25, h * 0.48, w * 0.56, h * 0.6);
    ctx.quadraticCurveTo(w * 0.82, h * 0.52, w + 20, h * 0.62);
    ctx.lineTo(w + 20, h + 20);
    ctx.lineTo(-20, h + 20);
    ctx.closePath();
    ctx.fill();

    // Drifting golden morning mist
    const mistShift = Math.sin(t * 0.45) * 28;
    const mist = ctx.createLinearGradient(0, h * 0.54, 0, h * 0.74);
    mist.addColorStop(0, 'rgba(255,247,220,0)');
    mist.addColorStop(0.5, 'rgba(255,247,220,0.42)');
    mist.addColorStop(1, 'rgba(255,247,220,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(-40 + mistShift, h * 0.54, w + 80, h * 0.22);
  });

  // Layer 2: Foreground meadow path, backlit tree & morning jogger (6m)
  withBlur(ctx, runnerBlur, () => {
    const meadow = ctx.createLinearGradient(0, h * 0.68, 0, h);
    meadow.addColorStop(0, '#2E6F40');
    meadow.addColorStop(1, '#143822');
    ctx.fillStyle = meadow;
    ctx.fillRect(-30, h * 0.69, w + 60, h * 0.36);

    // Backlit oak silhouette on left
    ctx.fillStyle = '#1B3326';
    ctx.fillRect(w * 0.14, h * 0.44, 18, h * 0.34);
    ctx.beginPath();
    ctx.arc(w * 0.15, h * 0.38, 56, 0, Math.PI * 2);
    ctx.arc(w * 0.1, h * 0.43, 38, 0, Math.PI * 2);
    ctx.arc(w * 0.21, h * 0.43, 40, 0, Math.PI * 2);
    ctx.fill();

    // Morning jogger silhouette with warm golden rim-light
    const jogX = w * 0.42 + Math.sin(t * 0.9) * 32;
    const stride = Math.sin(t * 6.2);
    const smear = telemetry.subjectMotionBlur * 16;

    const drawJogger = (ox: number, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(jogX + ox, h * 0.72 - Math.abs(stride) * 6);
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      // Legs
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(stride * 18, 34);
      ctx.moveTo(0, 6);
      ctx.lineTo(-stride * 18, 32);
      ctx.stroke();
      // Torso
      ctx.fillStyle = '#1D4ED8';
      ctx.beginPath();
      ctx.roundRect(-10, -24, 20, 34, 8);
      ctx.fill();
      // Head with golden sunrise rim
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(2, -36, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(2, -36, 11, -0.7, 0.8);
      ctx.stroke();
      ctx.restore();
    };

    if (smear > 2) {
      drawJogger(-smear, 0.28);
      drawJogger(-smear * 0.5, 0.48);
    }
    drawJogger(0, 1);
  });
}

/* -------------------------------------------------------------------------- */
/* 5. TOO DARK / MILKY WAY ASTROPHOTOGRAPHY                                   */
/* -------------------------------------------------------------------------- */
function renderPitchDarkAstro({ ctx, w, h, t, telemetry, extraBlurPx = 0 }: RenderContextArgs) {
  const starBlur = getBlur(telemetry, 'milky-way', 0, extraBlurPx);
  const pineBlur = getBlur(telemetry, 'pine-ridge', 0, extraBlurPx);

  // Layer 1: Deep night cosmos, Milky Way band & pinpoint/trailing stars
  withBlur(ctx, starBlur, () => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#040814');
    sky.addColorStop(0.65, '#0B1730');
    sky.addColorStop(1, '#122444');
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, w + 60, h + 60);

    // Diagonal Milky Way dust band
    ctx.save();
    ctx.translate(w * 0.52, h * 0.36);
    ctx.rotate(-0.48);
    const mw = ctx.createRadialGradient(0, 0, 12, 0, 0, w * 0.45);
    mw.addColorStop(0, 'rgba(186, 215, 255, 0.42)');
    mw.addColorStop(0.35, 'rgba(96, 165, 250, 0.22)');
    mw.addColorStop(0.7, 'rgba(52, 168, 83, 0.08)');
    mw.addColorStop(1, 'rgba(4, 8, 20, 0)');
    ctx.fillStyle = mw;
    ctx.scale(1.6, 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Stars (stretch into trails if shutter exceeds 500/NPF rule!)
    const trailLen =
      telemetry.starTrailRatio > 1.05
        ? Math.min(24, (telemetry.starTrailRatio - 1) * 14)
        : 0;

    for (let i = 0; i < 165; i++) {
      const sx = ((i * 173.17) % 1000) / 1000 * w;
      const sy = ((i * 291.73) % 1000) / 1000 * (h * 0.78);
      const r = i % 11 === 0 ? 2.1 : i % 4 === 0 ? 1.35 : 0.85;
      const twinkle = 0.65 + Math.sin(t * 2.2 + i) * 0.35;

      ctx.fillStyle = i % 9 === 0 ? '#93C5FD' : i % 13 === 0 ? '#FDE68A' : '#FFFFFF';
      ctx.strokeStyle = ctx.fillStyle;
      ctx.globalAlpha = twinkle;

      if (trailLen > 1) {
        ctx.lineWidth = r * 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + trailLen, sy + trailLen * 0.28);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  });

  // Layer 2: Alpine pine ridge silhouette (35m)
  withBlur(ctx, pineBlur, () => {
    ctx.fillStyle = '#050A14';
    ctx.beginPath();
    ctx.moveTo(-20, h + 20);
    ctx.lineTo(-20, h * 0.82);
    ctx.lineTo(w * 0.16, h * 0.72);
    ctx.lineTo(w * 0.32, h * 0.79);
    ctx.lineTo(w * 0.56, h * 0.68);
    ctx.lineTo(w * 0.78, h * 0.77);
    ctx.lineTo(w + 20, h * 0.7);
    ctx.lineTo(w + 20, h + 20);
    ctx.closePath();
    ctx.fill();

    // Tiny pine silhouettes along ridge
    for (let i = 0; i < 18; i++) {
      const px = w * (0.04 + i * 0.054);
      const py = h * (0.76 + Math.sin(i * 1.4) * 0.04);
      ctx.beginPath();
      ctx.moveTo(px, py - 24);
      ctx.lineTo(px - 9, py + 8);
      ctx.lineTo(px + 9, py + 8);
      ctx.closePath();
      ctx.fill();
    }
  });
}

/* -------------------------------------------------------------------------- */
/* 6. WILDLIFE & FAST ANIMALS (KINGFISHER & FOX)                              */
/* -------------------------------------------------------------------------- */
function renderWildlifeAnimals({ ctx, w, h, t, telemetry, extraBlurPx = 0 }: RenderContextArgs) {
  const bgBlur = getBlur(telemetry, 'meadow-bg', 6, extraBlurPx);
  const animalBlur = getBlur(telemetry, 'wildlife-subject', 0, extraBlurPx);

  // Layer 1: Golden sunlit meadow & forest trees (48m)
  withBlur(ctx, bgBlur, () => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.58);
    sky.addColorStop(0, '#60A5FA');
    sky.addColorStop(1, '#E0F2FE');
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, w + 60, h * 0.65);

    // Distant woodland treeline
    ctx.fillStyle = '#2E7D32';
    ctx.beginPath();
    ctx.moveTo(-20, h * 0.58);
    for (let i = 0; i <= 14; i++) {
      const x = (i / 14) * (w + 40) - 20;
      const y = h * (0.45 + Math.sin(i * 1.9) * 0.05);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w + 20, h * 0.65);
    ctx.closePath();
    ctx.fill();

    // Sun-dappled wildlife meadow
    const meadow = ctx.createLinearGradient(0, h * 0.58, 0, h);
    meadow.addColorStop(0, '#65A30D');
    meadow.addColorStop(1, '#365314');
    ctx.fillStyle = meadow;
    ctx.fillRect(-30, h * 0.58, w + 60, h * 0.48);

    // Shimmering creek ribbon
    ctx.fillStyle = 'rgba(147, 197, 253, 0.55)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.88, w * 0.45, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Layer 2: Swooping Kingfisher Bird + Agile Fox (14m)
  const birdX = w * 0.52 + Math.sin(t * 1.35) * (w * 0.14);
  const birdY = h * 0.43 + Math.cos(t * 2.1) * 14;
  const wingFlap = Math.sin(t * 15) * 26;
  const wingBlurSmear = telemetry.subjectMotionBlur * 26;

  withBlur(ctx, animalBlur, () => {
    // Agile Red Fox bounding on lower meadow
    const foxX = w * 0.36 + Math.sin(t * 1.1) * 38;
    const foxY = h * 0.74 - Math.abs(Math.sin(t * 4.5)) * 10;

    const drawFox = (ox: number, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(foxX + ox, foxY);
      // Bushy tail with white tip
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.ellipse(-34, 4, 20, 9, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-49, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      // Legs
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-12, 10);
      ctx.lineTo(-18, 28);
      ctx.moveTo(14, 10);
      ctx.lineTo(22, 26);
      ctx.stroke();
      // Body
      ctx.fillStyle = '#EA580C';
      ctx.beginPath();
      ctx.ellipse(0, 4, 24, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      // Head + pointy ears
      ctx.beginPath();
      ctx.arc(24, -6, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(17, -13);
      ctx.lineTo(20, -25);
      ctx.lineTo(26, -14);
      ctx.fill();
      // Eye
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(28, -8, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    if (wingBlurSmear > 3) {
      drawFox(-wingBlurSmear * 0.7, 0.28);
    }
    drawFox(0, 1);

    // Vivid Blue & Emerald Kingfisher Bird swooping across center!
    const drawBird = (ox: number, flapOffset: number, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(birdX + ox, birdY);

      // Far wing
      ctx.fillStyle = '#1D4ED8';
      ctx.beginPath();
      ctx.moveTo(-6, -2);
      ctx.quadraticCurveTo(-24, -34 + flapOffset, -44, -10 + flapOffset * 1.2);
      ctx.quadraticCurveTo(-18, 2, -4, 4);
      ctx.fill();

      // Streamlined Kingfisher Body
      ctx.fillStyle = '#1A73E8';
      ctx.beginPath();
      ctx.ellipse(0, 2, 26, 12, -0.08, 0, Math.PI * 2);
      ctx.fill();

      // Warm chestnut belly
      ctx.fillStyle = '#EA580C';
      ctx.beginPath();
      ctx.ellipse(2, 7, 17, 6.5, -0.05, 0, Math.PI);
      ctx.fill();

      // Head & long sharp beak
      ctx.fillStyle = '#0284C7';
      ctx.beginPath();
      ctx.arc(22, -4, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.moveTo(31, -6);
      ctx.lineTo(54, -2);
      ctx.lineTo(31, 0);
      ctx.closePath();
      ctx.fill();

      // Crisp Bird Eye (Sony Animal/Bird Eye AF locks right here!)
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(25, -6, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(25.4, -6, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Near flapping wing
      ctx.fillStyle = '#0D9488';
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.quadraticCurveTo(-12, -42 - flapOffset, -38, -22 - flapOffset * 1.1);
      ctx.quadraticCurveTo(-12, 4, 8, 6);
      ctx.fill();

      ctx.restore();
    };

    if (wingBlurSmear > 2) {
      drawBird(-wingBlurSmear, -14, 0.22);
      drawBird(-wingBlurSmear * 0.5, 14, 0.38);
    }
    drawBird(0, wingFlap, 1);
  });
}

/* -------------------------------------------------------------------------- */
/* 7. NATIONAL PARKS & GRAND VISTAS                                           */
/* -------------------------------------------------------------------------- */
function renderNationalParks({ ctx, w, h, t, telemetry, extraBlurPx = 0 }: RenderContextArgs) {
  const peakBlur = getBlur(telemetry, 'alpine-peaks', 0, extraBlurPx);
  const valleyBlur = getBlur(telemetry, 'pine-valley', 0, extraBlurPx);
  const flowerBlur = getBlur(telemetry, 'wildflowers', 0, extraBlurPx);

  // Layer 1: Crisp alpine sky, drifting clouds & snowy granite peaks (∞)
  withBlur(ctx, peakBlur, () => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
    sky.addColorStop(0, '#1A73E8');
    sky.addColorStop(0.65, '#60A5FA');
    sky.addColorStop(1, '#DBEAFE');
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, w + 60, h * 0.62);

    // Drifting clouds
    const cloudDrift = (t * 8) % (w + 160);
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    [0.18, 0.62].forEach((cx, idx) => {
      const x = ((w * cx + cloudDrift) % (w + 160)) - 80;
      const y = h * (0.14 + idx * 0.08);
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.arc(x + 22, y - 6, 26, 0, Math.PI * 2);
      ctx.arc(x + 48, y, 20, 0, Math.PI * 2);
      ctx.fill();
    });

    // Majestic snow-capped peaks
    const drawPeak = (x1: number, peakX: number, peakY: number, x2: number, rock: string) => {
      ctx.fillStyle = rock;
      ctx.beginPath();
      ctx.moveTo(x1, h * 0.58);
      ctx.lineTo(peakX, peakY);
      ctx.lineTo(x2, h * 0.58);
      ctx.closePath();
      ctx.fill();
      // Snow cap
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.moveTo(peakX, peakY);
      ctx.lineTo(peakX - (peakX - x1) * 0.34, peakY + (h * 0.58 - peakY) * 0.34);
      ctx.lineTo(peakX - 6, peakY + (h * 0.58 - peakY) * 0.27);
      ctx.lineTo(peakX + 8, peakY + (h * 0.58 - peakY) * 0.36);
      ctx.lineTo(peakX + (x2 - peakX) * 0.34, peakY + (h * 0.58 - peakY) * 0.34);
      ctx.closePath();
      ctx.fill();
    };
    drawPeak(-20, w * 0.22, h * 0.16, w * 0.48, '#475569');
    drawPeak(w * 0.3, w * 0.58, h * 0.11, w * 0.86, '#334155');
    drawPeak(w * 0.66, w * 0.88, h * 0.2, w + 30, '#475569');
  });

  // Layer 2: Mirror turquoise glacial lake & evergreen pines (16m)
  withBlur(ctx, valleyBlur, () => {
    const lake = ctx.createLinearGradient(0, h * 0.56, 0, h * 0.78);
    lake.addColorStop(0, '#0EA5E9');
    lake.addColorStop(1, '#0F766E');
    ctx.fillStyle = lake;
    ctx.fillRect(-30, h * 0.56, w + 60, h * 0.24);

    // Subtle mountain reflection in glacial lake
    ctx.fillStyle = 'rgba(248, 250, 252, 0.24)';
    ctx.beginPath();
    ctx.moveTo(w * 0.48, h * 0.57);
    ctx.lineTo(w * 0.58, h * 0.73);
    ctx.lineTo(w * 0.68, h * 0.57);
    ctx.closePath();
    ctx.fill();

    // Pine trees along shoreline
    for (let i = 0; i < 16; i++) {
      const px = w * (0.02 + i * 0.065);
      const ph = 36 + (i % 3) * 14;
      ctx.fillStyle = i % 2 === 0 ? '#14532D' : '#166534';
      ctx.beginPath();
      ctx.moveTo(px, h * 0.59 - ph);
      ctx.lineTo(px - 14, h * 0.61);
      ctx.lineTo(px + 14, h * 0.61);
      ctx.closePath();
      ctx.fill();
    }
  });

  // Layer 3: Close-up foreground granite boulder & colorful alpine wildflowers (2.2m)
  withBlur(ctx, flowerBlur, () => {
    const bank = ctx.createLinearGradient(0, h * 0.74, 0, h);
    bank.addColorStop(0, '#1E8E3E');
    bank.addColorStop(1, '#14532D');
    ctx.fillStyle = bank;
    ctx.beginPath();
    ctx.moveTo(-20, h * 0.76);
    ctx.quadraticCurveTo(w * 0.42, h * 0.7, w + 20, h * 0.8);
    ctx.lineTo(w + 20, h + 20);
    ctx.lineTo(-20, h + 20);
    ctx.closePath();
    ctx.fill();

    // Foreground granite boulder
    ctx.fillStyle = '#64748B';
    ctx.beginPath();
    ctx.ellipse(w * 0.16, h * 0.88, 72, 42, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.ellipse(w * 0.15, h * 0.84, 52, 20, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Crisp alpine wildflowers swaying gently
    const sway = Math.sin(t * 2) * 3;
    const flowers = [
      { x: 0.28, y: 0.85, c: '#3B82F6' },
      { x: 0.34, y: 0.89, c: '#FFFFFF' },
      { x: 0.4, y: 0.83, c: '#60A5FA' },
      { x: 0.46, y: 0.9, c: '#FBBF24' },
      { x: 0.76, y: 0.87, c: '#FFFFFF' },
      { x: 0.82, y: 0.84, c: '#3B82F6' },
    ];
    flowers.forEach((fl) => {
      const fx = w * fl.x;
      const fy = h * fl.y;
      ctx.strokeStyle = '#15803D';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(fx, fy + 26);
      ctx.quadraticCurveTo(fx + sway, fy + 10, fx + sway * 1.4, fy);
      ctx.stroke();

      ctx.fillStyle = fl.c;
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(fx + sway * 1.4 + Math.cos(a) * 6, fy + Math.sin(a) * 6, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(fx + sway * 1.4, fy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
  });
}

/* -------------------------------------------------------------------------- */
/* 8. WATERFALLS & FLOWING WATER (FROZEN DROPLETS VS SILKY MIST!)             */
/* -------------------------------------------------------------------------- */
function renderFlowingWater({ ctx, w, h, t, settings, telemetry, extraBlurPx = 0 }: RenderContextArgs) {
  const canopyBlur = getBlur(telemetry, 'forest-canopy', 3, extraBlurPx);
  const fallBlur = getBlur(telemetry, 'waterfall', 0, extraBlurPx);
  const rockBlur = getBlur(telemetry, 'moss-rocks', 1, extraBlurPx);

  // Layer 1: Forest Canopy & Sunlight Filtering (28m)
  withBlur(ctx, canopyBlur, () => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.4);
    sky.addColorStop(0, '#93C5FD');
    sky.addColorStop(1, '#D1FAE5');
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, w + 60, h * 0.45);

    // Forest canopy foliage
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#166534' : '#1E8E3E';
      ctx.beginPath();
      ctx.arc(w * (i / 8), h * 0.16 + (i % 2) * 14, 62, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Layer 2: Slate Cliff Gorge & Cascading Waterfall (8m)
  // Silkiness factor: 0 at 1/1000s (frozen crisp droplets), 1 at >= 1/2s (dreamy misty ribbons!)
  const silkiness = Math.min(1, Math.max(0, (Math.log2(settings.shutterSeconds) - Math.log2(1 / 500)) / (Math.log2(0.5) - Math.log2(1 / 500))));

  withBlur(ctx, fallBlur, () => {
    // Dark gorge cliffs framing waterfall
    ctx.fillStyle = '#334155';
    ctx.fillRect(-20, h * 0.22, w + 40, h * 0.54);
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.24);
    ctx.lineTo(w * 0.36, h * 0.26);
    ctx.lineTo(w * 0.32, h * 0.74);
    ctx.lineTo(0, h * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w, h * 0.24);
    ctx.lineTo(w * 0.66, h * 0.26);
    ctx.lineTo(w * 0.7, h * 0.74);
    ctx.lineTo(w, h * 0.74);
    ctx.closePath();
    ctx.fill();

    // Emerald plunge pool
    const pool = ctx.createLinearGradient(0, h * 0.7, 0, h);
    pool.addColorStop(0, '#0D9488');
    pool.addColorStop(1, '#115E59');
    ctx.fillStyle = pool;
    ctx.fillRect(-30, h * 0.72, w + 60, h * 0.34);

    // Waterfall body
    const fallLeft = w * 0.37;
    const fallWidth = w * 0.27;
    const fallTop = h * 0.24;
    const fallBottom = h * 0.75;

    if (silkiness > 0.22) {
      // Smooth silky luminous waterfall ribbons!
      const silkGrad = ctx.createLinearGradient(0, fallTop, 0, fallBottom);
      silkGrad.addColorStop(0, `rgba(224, 242, 254, ${0.35 + silkiness * 0.55})`);
      silkGrad.addColorStop(0.5, `rgba(255, 255, 255, ${0.42 + silkiness * 0.52})`);
      silkGrad.addColorStop(1, `rgba(209, 250, 229, ${0.45 + silkiness * 0.48})`);
      ctx.fillStyle = silkGrad;
      ctx.beginPath();
      ctx.roundRect(fallLeft, fallTop, fallWidth, fallBottom - fallTop, 10);
      ctx.fill();

      // Long silky vertical flow lines
      ctx.strokeStyle = `rgba(255,255,255,${0.4 + silkiness * 0.5})`;
      for (let s = 0; s < 14; s++) {
        const sx = fallLeft + 8 + (s / 13) * (fallWidth - 16);
        ctx.lineWidth = 3 + (s % 3) * 2;
        ctx.beginPath();
        ctx.moveTo(sx, fallTop);
        ctx.lineTo(sx + Math.sin(t * 1.4 + s) * 3, fallBottom);
        ctx.stroke();
      }

      // Soft dreamy mist cloud at bottom of waterfall
      const mist = ctx.createRadialGradient(w * 0.5, fallBottom, 10, w * 0.5, fallBottom, 115);
      mist.addColorStop(0, `rgba(255,255,255,${0.3 + silkiness * 0.52})`);
      mist.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = mist;
      ctx.beginPath();
      ctx.arc(w * 0.5, fallBottom, 115, 0, Math.PI * 2);
      ctx.fill();
    }

    // Discrete sparkling water droplets & splashes (dominant when shutter is fast!)
    const dropletAlpha = Math.max(0.08, 1 - silkiness * 0.88);
    ctx.fillStyle = `rgba(240, 249, 255, ${dropletAlpha})`;
    const dropLen = 4 + silkiness * 38;
    for (let i = 0; i < 120; i++) {
      const col = (i * 37) % 100 / 100;
      const dx = fallLeft + col * fallWidth;
      const dy = fallTop + ((i * 53 + t * 240) % (fallBottom - fallTop));
      const r = 2 + (i % 3) * 1.1;
      ctx.beginPath();
      ctx.roundRect(dx - r / 2, dy, r, dropLen, r / 2);
      ctx.fill();
    }

    // Mid-air crisp splash beads at base when shutter is fast
    if (silkiness < 0.55) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(1 - silkiness) * 0.9})`;
      for (let i = 0; i < 36; i++) {
        const angle = (i / 36) * Math.PI;
        const dist = 20 + ((t * 120 + i * 19) % 52);
        const sx = w * 0.5 + Math.cos(angle) * dist * 1.9;
        const sy = fallBottom - Math.sin(angle) * dist * 0.7;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });

  // Layer 3: Foreground mossy boulders (2.5m)
  withBlur(ctx, rockBlur, () => {
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.ellipse(w * 0.14, h * 0.88, 92, 52, 0.12, 0, Math.PI * 2);
    ctx.ellipse(w * 0.88, h * 0.9, 86, 48, -0.14, 0, Math.PI * 2);
    ctx.fill();

    // Lush emerald moss cap
    ctx.fillStyle = '#1E8E3E';
    ctx.beginPath();
    ctx.ellipse(w * 0.14, h * 0.83, 68, 20, 0.12, 0, Math.PI * 2);
    ctx.ellipse(w * 0.88, h * 0.85, 62, 18, -0.14, 0, Math.PI * 2);
    ctx.fill();
  });
}

/* -------------------------------------------------------------------------- */
/* 9. PORTRAIT & CREAMY BOKEH ORBS                                            */
/* -------------------------------------------------------------------------- */
function renderBokehPortrait({ ctx, w, h, t, telemetry, extraBlurPx = 0 }: RenderContextArgs) {
  const bgBlur = getBlur(telemetry, 'fairy-lights', 8, extraBlurPx);
  const subjectBlur = getBlur(telemetry, 'portrait-subject', 0, extraBlurPx);

  // Layer 1: Twilight foliage & luminous bokeh fairy light discs (12m)
  withBlur(ctx, Math.min(14, bgBlur * 0.65), () => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1E3A5F');
    bg.addColorStop(0.55, '#1B4332');
    bg.addColorStop(1, '#0F291E');
    ctx.fillStyle = bg;
    ctx.fillRect(-30, -30, w + 60, h + 60);

    // Physical bokeh orb diameter scales directly with CoC blur!
    const orbRadius = Math.max(4, 3 + bgBlur * 2.15);
    const colors = ['#93C5FD', '#86EFAC', '#FDE68A', '#60A5FA', '#A7F3D0', '#FFFFFF'];
    for (let i = 0; i < 34; i++) {
      const bx = ((i * 157.3) % 1000) / 1000 * w;
      const by = ((i * 239.7) % 1000) / 1000 * (h * 0.82);
      const pulse = 0.65 + Math.sin(t * 1.4 + i) * 0.25;
      ctx.fillStyle = colors[i % colors.length];
      ctx.globalAlpha = pulse * (bgBlur > 4 ? 0.42 : 0.82);
      ctx.beginPath();
      ctx.arc(bx, by, orbRadius * (0.7 + (i % 3) * 0.22), 0, Math.PI * 2);
      ctx.fill();
      // Subtle specular bokeh ring edge
      if (bgBlur > 4) {
        ctx.strokeStyle = colors[i % colors.length];
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  });

  // Layer 2: Crisp Foreground Portrait Subject (2.0m)
  withBlur(ctx, subjectBlur, () => {
    const breathe = Math.sin(t * 1.6) * 1.5;
    drawPerson(ctx, w * 0.5, h * 0.66, 2.05, {
      shirtColor: '#1A73E8',
      hairColor: '#2B1F1B',
      skinColor: '#EDBE9B',
      longHair: true,
      hasGlasses: false,
      bobOffset: breathe,
    });
  });
}

/* -------------------------------------------------------------------------- */
/* 10. FAST SPORTS & ROLLING VS GLOBAL SHUTTER                                */
/* -------------------------------------------------------------------------- */
function renderFastSports({ ctx, w, h, t, telemetry, extraBlurPx = 0 }: RenderContextArgs) {
  const bgBlur = getBlur(telemetry, 'stadium-bg', 3, extraBlurPx);
  const athleteBlur = getBlur(telemetry, 'athlete', 0, extraBlurPx);

  // Layer 1: Outdoor Championship Tennis Stadium (35m)
  withBlur(ctx, bgBlur, () => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.42);
    sky.addColorStop(0, '#1A73E8');
    sky.addColorStop(1, '#BFDBFE');
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, w + 60, h * 0.48);

    // Stadium seats
    ctx.fillStyle = '#1E3A5F';
    ctx.fillRect(-20, h * 0.36, w + 40, h * 0.24);
    for (let r = 0; r < 5; r++) {
      ctx.fillStyle = r % 2 === 0 ? '#2563EB' : '#1E8E3E';
      ctx.globalAlpha = 0.45;
      ctx.fillRect(0, h * 0.39 + r * 14, w, 5);
    }
    ctx.globalAlpha = 1;

    // Vivid Blue & Green Championship Court
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(-20, h * 0.58, w + 40, h * 0.48);
    ctx.fillStyle = '#15803D';
    ctx.fillRect(-20, h * 0.58, w * 0.16, h * 0.48);
    ctx.fillRect(w * 0.84, h * 0.58, w * 0.2, h * 0.48);

    // Crisp court white lines
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * 0.16, h * 0.58);
    ctx.lineTo(w * 0.06, h);
    ctx.moveTo(w * 0.84, h * 0.58);
    ctx.lineTo(w * 0.94, h);
    ctx.moveTo(w * 0.12, h * 0.74);
    ctx.lineTo(w * 0.88, h * 0.74);
    ctx.stroke();
  });

  // Layer 2: Swinging Tennis Athlete & Flying Ball (9m)
  const swingPhase = Math.sin(t * 4.2);
  const smear = telemetry.subjectMotionBlur * 28;
  // Rolling shutter physically skews fast horizontal motion top-to-bottom!
  // On Sony a9 III Global Shutter, rollingShutterSkew === 0!
  const skewAmount = telemetry.rollingShutterSkew * 0.42;

  withBlur(ctx, athleteBlur, () => {
    const drawAthlete = (ox: number, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(w * 0.46 + ox, h * 0.67);
      // Apply real rolling shutter shear transform!
      if (skewAmount > 0.01) {
        ctx.transform(1, 0, skewAmount * Math.sign(swingPhase || 1), 1, 0, 0);
      }

      // Legs in athletic stance
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8, 22);
      ctx.lineTo(-26, 72);
      ctx.moveTo(10, 22);
      ctx.lineTo(28, 70);
      ctx.stroke();

      // Athletic jersey
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(-20, -28, 40, 54, 12);
      ctx.fill();
      ctx.fillStyle = '#1E8E3E';
      ctx.fillRect(-20, -6, 40, 10);

      // Head + headband
      ctx.fillStyle = '#E5B28C';
      ctx.beginPath();
      ctx.arc(0, -45, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1A73E8';
      ctx.fillRect(-15, -53, 30, 5);

      // Swinging arm & tennis racket (straight vertical shaft that VISIBLY BENDS under rolling shutter!)
      ctx.save();
      ctx.translate(16, -16);
      ctx.rotate(-0.4 + swingPhase * 0.7);
      ctx.strokeStyle = '#E5B28C';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(32, -16);
      ctx.stroke();

      // Racket shaft & head
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(32, -16);
      ctx.lineTo(54, -44);
      ctx.stroke();

      ctx.strokeStyle = '#1A73E8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(68, -62, 16, 22, 0.65, 0, Math.PI * 2);
      ctx.stroke();

      // Crisp racket strings
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(58, -72);
      ctx.lineTo(78, -52);
      ctx.moveTo(64, -78);
      ctx.lineTo(82, -60);
      ctx.moveTo(56, -54);
      ctx.lineTo(76, -74);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    };

    if (smear > 2) {
      drawAthlete(-smear, 0.22);
      drawAthlete(-smear * 0.5, 0.42);
    }
    drawAthlete(0, 1);

    // Flying neon tennis ball
    const ballX = w * 0.66 + swingPhase * 52;
    const ballY = h * 0.44 - Math.abs(swingPhase) * 28;
    if (smear > 2) {
      ctx.strokeStyle = 'rgba(163, 230, 53, 0.55)';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ballX - smear * 1.4, ballY + 4);
      ctx.lineTo(ballX, ballY);
      ctx.stroke();
    }
    ctx.fillStyle = '#A3E635';
    ctx.beginPath();
    ctx.arc(ballX, ballY, 8.5, 0, Math.PI * 2);
    ctx.fill();
  });
}

/* -------------------------------------------------------------------------- */
/* 11. HARSH MIDDAY SUN CANYON                                                */
/* -------------------------------------------------------------------------- */
function renderHarshMidday({ ctx, w, h, telemetry, extraBlurPx = 0 }: RenderContextArgs) {
  const cliffBlur = getBlur(telemetry, 'bright-cliffs', 1, extraBlurPx);
  const hikerBlur = getBlur(telemetry, 'canyon-hiker', 0, extraBlurPx);

  // Layer 1: Blazing overhead sun & stark desert sandstone cliffs (32m)
  withBlur(ctx, cliffBlur, () => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.58);
    sky.addColorStop(0, '#0284C7');
    sky.addColorStop(1, '#E0F2FE');
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, w + 60, h * 0.65);

    // Blazing high midday sun
    const sunGrad = ctx.createRadialGradient(w * 0.78, h * 0.16, 12, w * 0.78, h * 0.16, 130);
    sunGrad.addColorStop(0, '#FFFFFF');
    sunGrad.addColorStop(0.35, 'rgba(255,255,240,0.8)');
    sunGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.16, 130, 0, Math.PI * 2);
    ctx.fill();

    // Sun-blasted sandstone mesas & natural arch
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.moveTo(-20, h * 0.66);
    ctx.lineTo(w * 0.1, h * 0.34);
    ctx.lineTo(w * 0.36, h * 0.34);
    ctx.lineTo(w * 0.44, h * 0.66);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(w * 0.52, h * 0.66);
    ctx.lineTo(w * 0.62, h * 0.28);
    ctx.lineTo(w * 0.94, h * 0.3);
    ctx.lineTo(w + 20, h * 0.66);
    ctx.closePath();
    ctx.fill();

    // Harsh deep shadow side on canyon rock
    ctx.fillStyle = '#78350F';
    ctx.beginPath();
    ctx.moveTo(w * 0.52, h * 0.66);
    ctx.lineTo(w * 0.62, h * 0.28);
    ctx.lineTo(w * 0.69, h * 0.66);
    ctx.closePath();
    ctx.fill();
  });

  // Layer 2: Sunlit canyon trail & hiker (5m)
  withBlur(ctx, hikerBlur, () => {
    const sand = ctx.createLinearGradient(0, h * 0.64, 0, h);
    sand.addColorStop(0, '#FCD34D');
    sand.addColorStop(1, '#B45309');
    ctx.fillStyle = sand;
    ctx.fillRect(-30, h * 0.64, w + 60, h * 0.42);

    // Stark black midday shadow right beneath hiker
    ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
    ctx.beginPath();
    ctx.ellipse(w * 0.48, h * 0.85, 38, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    drawPerson(ctx, w * 0.48, h * 0.66, 1.38, {
      shirtColor: '#FFFFFF',
      hairColor: '#292524',
      skinColor: '#E5B28C',
      hasGlasses: true,
    });
  });
}

/* -------------------------------------------------------------------------- */
/* 12. INDOOR CANDLELIT EVENT                                                 */
/* -------------------------------------------------------------------------- */
function renderIndoorCandle({ ctx, w, h, t, telemetry, extraBlurPx = 0 }: RenderContextArgs) {
  const roomBlur = getBlur(telemetry, 'warm-room', 5, extraBlurPx);
  const guestsBlur = getBlur(telemetry, 'dinner-guests', 0, extraBlurPx);

  // Layer 1: Warm cozy dining room & glowing string bulbs (9m)
  withBlur(ctx, roomBlur, () => {
    const wall = ctx.createLinearGradient(0, 0, 0, h);
    wall.addColorStop(0, '#2B1D14');
    wall.addColorStop(0.65, '#432818');
    wall.addColorStop(1, '#1F130C');
    ctx.fillStyle = wall;
    ctx.fillRect(-30, -30, w + 60, h + 60);

    // Warm string lights in background
    for (let i = 0; i < 8; i++) {
      const lx = w * (0.1 + i * 0.115);
      const ly = h * (0.18 + Math.sin(i * 0.7) * 0.05);
      const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 36);
      glow.addColorStop(0, 'rgba(255, 230, 160, 0.95)');
      glow.addColorStop(1, 'rgba(255, 160, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 36, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Layer 2: Animated Guests (moving!) + Static Candle Table (2.8m)
  // Notice: guests blur when shutter is too slow EVEN IF IBIS IS ON!
  const gesture = Math.sin(t * 2.8) * 10;
  const smear = telemetry.subjectMotionBlur * 20;

  withBlur(ctx, guestsBlur, () => {
    const drawGuests = (ox: number, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      drawPerson(ctx, w * 0.36 + ox, h * 0.59, 1.38, {
        shirtColor: '#1E8E3E',
        hairColor: '#1E1B18',
        skinColor: '#E8B896',
        longHair: true,
        bobOffset: gesture * 0.4,
      });
      drawPerson(ctx, w * 0.64 - ox, h * 0.59, 1.38, {
        shirtColor: '#1A73E8',
        hairColor: '#3D271C',
        skinColor: '#D69D76',
        hasGlasses: true,
        bobOffset: -gesture * 0.35,
      });
      ctx.restore();
    };

    if (smear > 2) {
      drawGuests(-smear, 0.24);
      drawGuests(smear * 0.55, 0.38);
    }
    drawGuests(0, 1);

    // Static wooden table & flickering candles (stays sharp with IBIS!)
    ctx.fillStyle = '#3B2314';
    ctx.fillRect(-20, h * 0.78, w + 40, h * 0.28);

    const candleXs = [0.45, 0.55];
    candleXs.forEach((cx, idx) => {
      const x = w * cx;
      const flicker = Math.sin(t * 14 + idx * 3) * 2;
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(x - 6, h * 0.72, 12, 34);

      // Warm candle glow aura
      const aura = ctx.createRadialGradient(x, h * 0.68, 2, x, h * 0.68, 72);
      aura.addColorStop(0, 'rgba(255, 220, 120, 0.7)');
      aura.addColorStop(1, 'rgba(255, 140, 40, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(x, h * 0.68, 72, 0, Math.PI * 2);
      ctx.fill();

      // Flame
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.ellipse(x + flicker * 0.4, h * 0.69, 4.5, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  });
}

export function renderScenarioScene(
  scenarioId: ScenarioId,
  args: RenderContextArgs
): void {
  switch (scenarioId) {
    case 'group-photo':
      renderGroupPhoto(args);
      break;
    case 'heavy-rain':
      renderHeavyRain(args);
      break;
    case 'night-city':
      renderNightCity(args);
      break;
    case 'golden-morning':
      renderGoldenMorning(args);
      break;
    case 'pitch-dark-astro':
      renderPitchDarkAstro(args);
      break;
    case 'wildlife-animals':
      renderWildlifeAnimals(args);
      break;
    case 'national-parks':
      renderNationalParks(args);
      break;
    case 'flowing-water':
      renderFlowingWater(args);
      break;
    case 'bokeh-portrait':
      renderBokehPortrait(args);
      break;
    case 'fast-sports':
      renderFastSports(args);
      break;
    case 'harsh-midday':
      renderHarshMidday(args);
      break;
    case 'indoor-candle':
      renderIndoorCandle(args);
      break;
  }
}
