import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type {
  CameraSettings,
  OpticalTelemetry,
  ScenarioSpec,
  SonyCameraSpec,
} from '../types/camera';
import { renderScenarioScene } from '../utils/sceneRenderers';
import {
  computeWhiteBalanceTint,
  formatAperture,
  formatDistance,
  formatShutter,
} from '../utils/optics';
import type { HistogramData } from './HistogramMeter';
import { Camera, Grid3X3, Sparkles, TriangleAlert, Zap } from 'lucide-react';

export interface LiveViewfinderHandle {
  captureCleanShot: () => string | null;
}

interface LiveViewfinderCanvasProps {
  camera: SonyCameraSpec;
  scenario: ScenarioSpec;
  settings: CameraSettings;
  telemetry: OpticalTelemetry;
  onUpdateSettings: (patch: Partial<CameraSettings>) => void;
  onHistogramUpdate: (hist: HistogramData) => void;
  onCapture: () => void;
}

/**
 * Calibrated baseline effective focal length per scenario so default framing looks natural,
 * while zooming wider/tighter or switching APS-C (1.5x) vs Full-Frame (1.0x) scales visibly!
 */
const SCENARIO_BASE_EQ_MM: Record<string, number> = {
  'group-photo': 36,
  'heavy-rain': 52,
  'night-city': 36,
  'golden-morning': 52,
  'pitch-dark-astro': 24,
  'wildlife-animals': 180,
  'national-parks': 24,
  'flowing-water': 36,
  'bokeh-portrait': 75,
  'fast-sports': 105,
  'harsh-midday': 36,
  'indoor-candle': 36,
};

function createNoiseCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const g = c.getContext('2d');
  if (g) {
    const img = g.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      // Slight chroma speckle realistic of high-ISO sensors
      img.data[i] = Math.min(255, Math.max(0, v + (Math.random() - 0.5) * 32));
      img.data[i + 1] = v;
      img.data[i + 2] = Math.min(255, Math.max(0, v + (Math.random() - 0.5) * 42));
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }
  return c;
}

export const LiveViewfinderCanvas = forwardRef<LiveViewfinderHandle, LiveViewfinderCanvasProps>(
  ({ camera, scenario, settings, telemetry, onUpdateSettings, onHistogramUpdate, onCapture }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const histCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const noiseCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const noisePatternRef = useRef<CanvasPattern | null>(null);
    const [shutterFlash, setShutterFlash] = useState(false);

    // Keep latest props in a ref so the single 60fps rAF loop never restarts or leaks!
    const stateRef = useRef({ camera, scenario, settings, telemetry, onHistogramUpdate });
    stateRef.current = { camera, scenario, settings, telemetry, onHistogramUpdate };

    const wbTint = useMemo(
      () => computeWhiteBalanceTint(settings.whiteBalanceK, scenario.ambientKelvin),
      [settings.whiteBalanceK, scenario.ambientKelvin]
    );

    // Render one complete optical frame (with optional HUD) onto any 2D canvas
    const drawOpticalFrame = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      t: number,
      includeHud: boolean
    ) => {
      const { camera: cam, scenario: scen, settings: set, telemetry: tel } = stateRef.current;

      ctx.save();
      ctx.fillStyle = '#0B1120';
      ctx.fillRect(0, 0, w, h);

      // 1. Focal length + Sensor Crop Factor optical zoom around center
      const baseEq = SCENARIO_BASE_EQ_MM[scen.id] ?? 50;
      const rawZoom = tel.effectiveFocalMm / baseEq;
      const visualZoom = Math.max(0.62, Math.min(2.35, Math.pow(rawZoom, 0.55)));

      // 2. Handheld camera shake jitter (when shutter slower than handheld IBIS safe speed!)
      const shakePx = tel.isCameraShaking ? tel.cameraShakeSeverity * 12 : 0;
      const shakeX = shakePx > 0 ? Math.sin(t * 29) * shakePx + Math.cos(t * 43) * shakePx * 0.5 : 0;
      const shakeY = shakePx > 0 ? Math.cos(t * 34) * shakePx + Math.sin(t * 23) * shakePx * 0.5 : 0;

      ctx.save();
      ctx.translate(w / 2 + shakeX, h / 2 + shakeY);
      ctx.scale(visualZoom, visualZoom);
      ctx.translate(-w / 2, -h / 2);

      // Draw multi-layer procedural scene with per-layer optical DoF blur + merged shake softness (zero nested filters!)
      renderScenarioScene(scen.id, {
        ctx,
        w,
        h,
        t,
        settings: set,
        telemetry: tel,
        camera: cam,
        extraBlurPx: shakePx > 1.2 ? shakePx * 0.45 : 0,
      });
      ctx.restore();

      // 3. White Balance Kelvin Color Cast Overlay
      const tint = computeWhiteBalanceTint(set.whiteBalanceK, scen.ambientKelvin);
      const warmDiff = tint.rShift - tint.bShift;
      if (Math.abs(warmDiff) > 0.04) {
        ctx.save();
        ctx.globalCompositeOperation = 'color';
        ctx.fillStyle =
          warmDiff > 0
            ? `rgba(255, 168, 56, ${Math.min(0.45, warmDiff * 0.58)})`
            : `rgba(56, 152, 255, ${Math.min(0.45, Math.abs(warmDiff) * 0.58)})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // 4. Physical Exposure Brightness & Dynamic Range Clipping Overlay
      const ev = tel.exposureDiffEV;
      if (ev < -0.1) {
        // Underexposure darkening
        const darkAlpha = Math.min(0.95, 1 - Math.pow(2, ev * 0.55));
        ctx.fillStyle = `rgba(3, 7, 16, ${darkAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      } else if (ev > 0.1) {
        // Overexposure brightening + highlight blowout
        const brightAlpha = Math.min(0.93, 1 - Math.pow(2, -ev * 0.52));
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.85, brightAlpha * 0.9).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();

        if (ev > 1.8) {
          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.88, (ev - 1.8) * 0.32).toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);
        }
      }

      // 5. High-ISO Sensor Grain Overlay (cached pattern for zero per-frame allocation)
      if (tel.noiseLevel > 0.04 && noiseCanvasRef.current) {
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.globalAlpha = Math.min(0.55, tel.noiseLevel * 0.58);
        const shiftX = Math.floor((t * 320) % 160);
        const shiftY = Math.floor((t * 210) % 160);
        if (!noisePatternRef.current) {
          noisePatternRef.current = ctx.createPattern(noiseCanvasRef.current, 'repeat');
        }
        const pat = includeHud ? noisePatternRef.current : ctx.createPattern(noiseCanvasRef.current, 'repeat');
        if (pat) {
          ctx.translate(-shiftX, -shiftY);
          ctx.fillStyle = pat;
          ctx.fillRect(shiftX, shiftY, w, h);
        }
        ctx.restore();
      }

      // 6. Optional Viewfinder Overlays (ONLY in live EVF, excluded from captured photo!)
      if (includeHud) {
        // 6a. Zebra Stripes warning on blown highlights
        if (set.showZebras && tel.highlightClippingPct > 5) {
          ctx.save();
          ctx.strokeStyle = 'rgba(217, 48, 37, 0.55)';
          ctx.lineWidth = 2;
          const stripeH = Math.min(h * 0.58, (tel.highlightClippingPct / 100) * h * 0.62 + 24);
          const anim = (t * 24) % 14;
          ctx.beginPath();
          for (let x = -stripeH; x < w + stripeH; x += 14) {
            ctx.moveTo(x + anim, 0);
            ctx.lineTo(x + anim - stripeH, stripeH);
          }
          ctx.stroke();
          ctx.restore();
        }

        // 6b. Manual Focus Peaking edge highlight shimmer
        if (set.afMode === 'MF' && set.showFocusPeaking) {
          const primary = scen.subjectPlanes.find((p) => p.isPrimary) ?? scen.subjectPlanes[0];
          const isPrimarySharp = tel.planeSharpness[primary.id]?.isSharp ?? false;
          if (isPrimarySharp) {
            ctx.save();
            ctx.strokeStyle = 'rgba(66, 133, 244, 0.85)';
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 4]);
            const px = primary.xNorm * w;
            const py = primary.yNorm * h;
            ctx.strokeRect(px - 66, py - 46, 132, 92);
            ctx.fillStyle = '#1A73E8';
            ctx.fillRect(px - 66, py - 62, 108, 16);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
            ctx.fillText('PEAKING: IN FOCUS', px - 61, py - 50);
            ctx.restore();
          }
        }

        // 6c. Rule-of-Thirds Grid
        if (set.showGrid) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(w / 3, 0);
          ctx.lineTo(w / 3, h);
          ctx.moveTo((2 * w) / 3, 0);
          ctx.lineTo((2 * w) / 3, h);
          ctx.moveTo(0, h / 3);
          ctx.lineTo(w, h / 3);
          ctx.moveTo(0, (2 * h) / 3);
          ctx.lineTo(w, (2 * h) / 3);
          ctx.stroke();
          ctx.restore();
        }

        // 6d. Sony-Style Real-Time AF Box & AI Eye Tracking Box
        if (set.afMode !== 'MF') {
          const primary = scen.subjectPlanes.find((p) => p.isPrimary) ?? scen.subjectPlanes[0];
          let boxX = set.focusPointX * w;
          let boxY = set.focusPointY * h;
          let boxW = 68;
          let boxH = 68;
          let boxColor = '#34A853'; // Google Green Locked!

          if (tel.afStatus === 'hunting-dark') {
            // Red pulsing hunting frame!
            boxColor = '#EA4335';
            const pulse = 1 + Math.sin(t * 10) * 0.16;
            boxW = 92 * pulse;
            boxH = 92 * pulse;
            boxX = w * 0.5 + Math.sin(t * 6) * 24;
            boxY = h * 0.45 + Math.cos(t * 5) * 14;
          } else if (tel.afStatus === 'distracted-rain') {
            // AF jumps erratically onto foreground raindrops!
            boxColor = '#F9AB00';
            boxX = w * (0.28 + Math.abs(Math.sin(t * 3.2)) * 0.44);
            boxY = h * (0.26 + Math.abs(Math.cos(t * 4.1)) * 0.36);
            boxW = 46;
            boxH = 46;
          } else if (tel.afStatus === 'lagging-af-s') {
            boxColor = '#F9AB00';
            boxX = primary.xNorm * w - 48;
            boxY = primary.yNorm * h;
          } else if (tel.afStatus === 'locked-eye') {
            // Track live moving subjects cleanly!
            boxColor = '#34A853';
            if (scen.id === 'wildlife-animals') {
              boxX = (w * 0.52 + Math.sin(t * 1.35) * (w * 0.14) + 25 - w / 2) * visualZoom + w / 2;
              boxY = (h * 0.43 + Math.cos(t * 2.1) * 14 - 6 - h / 2) * visualZoom + h / 2;
              boxW = 42;
              boxH = 42;
            } else if (scen.id === 'heavy-rain') {
              boxX = (w * 0.48 + Math.sin(t * 0.7) * 24 - w / 2) * visualZoom + w / 2;
              boxY = (h * 0.66 - 24 - h / 2) * visualZoom + h / 2;
              boxW = 54;
              boxH = 54;
            } else if (scen.id === 'bokeh-portrait') {
              boxX = w * 0.5;
              boxY = h * 0.54;
              boxW = 58;
              boxH = 58;
            } else {
              boxX = primary.xNorm * w;
              boxY = primary.yNorm * h - 18;
            }
          }

          ctx.save();
          ctx.strokeStyle = boxColor;
          ctx.lineWidth = 2.2;
          const bx = boxX - boxW / 2;
          const by = boxY - boxH / 2;
          const corner = 12;
          // Sleek Sony corner brackets
          ctx.beginPath();
          // Top-left
          ctx.moveTo(bx, by + corner);
          ctx.lineTo(bx, by);
          ctx.lineTo(bx + corner, by);
          // Top-right
          ctx.moveTo(bx + boxW - corner, by);
          ctx.lineTo(bx + boxW, by);
          ctx.lineTo(bx + boxW, by + corner);
          // Bottom-right
          ctx.moveTo(bx + boxW, by + boxH - corner);
          ctx.lineTo(bx + boxW, by + boxH);
          ctx.lineTo(bx + boxW - corner, by + boxH);
          // Bottom-left
          ctx.moveTo(bx + corner, by + boxH);
          ctx.lineTo(bx, by + boxH);
          ctx.lineTo(bx, by + boxH - corner);
          ctx.stroke();

          // Mini Eye-AF reticle inside main tracking frame!
          if (tel.afStatus === 'locked-eye') {
            ctx.strokeStyle = '#86EFAC';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(boxX - 9, boxY - 9, 18, 18);
          }

          // Compact pill tag above AF frame
          const tagText =
            tel.afStatus === 'locked-eye'
              ? cam.hasAIChip
                ? `AI ${set.subjectDetect.toUpperCase()} LOCK`
                : 'EYE AF LOCK'
              : tel.afStatus === 'hunting-dark'
              ? 'AF HUNTING · TOO DARK'
              : tel.afStatus === 'distracted-rain'
              ? 'LOCKED ON RAINDROP!'
              : tel.afStatus === 'lagging-af-s'
              ? 'AF-S LAGGING'
              : `${set.afMode} · ${set.afArea.toUpperCase()}`;

          ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
          const tw = ctx.measureText(tagText).width + 12;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
          ctx.beginPath();
          ctx.roundRect(Math.max(8, Math.min(w - tw - 8, bx)), Math.max(8, by - 21), tw, 17, 4);
          ctx.fill();
          ctx.fillStyle = boxColor === '#34A853' ? '#86EFAC' : boxColor === '#F9AB00' ? '#FDE68A' : '#FCA5A5';
          ctx.fillText(tagText, Math.max(14, Math.min(w - tw - 2, bx + 6)), Math.max(20, by - 9));
          ctx.restore();
        }
      }

      ctx.restore();
    };

    // Imperative Clean Shot capture (no HUD clutter!)
    useImperativeHandle(ref, () => ({
      captureCleanShot: () => {
        const off = document.createElement('canvas');
        off.width = 720;
        off.height = 450;
        const g = off.getContext('2d');
        if (!g) return null;
        drawOpticalFrame(g, 720, 450, performance.now() / 1000, false);
        setShutterFlash(true);
        setTimeout(() => setShutterFlash(false), 230);
        return off.toDataURL('image/jpeg', 0.88);
      },
    }));

    // Main 60fps animation loop + ~7fps live pixel histogram analyzer
    useEffect(() => {
      if (!noiseCanvasRef.current) {
        noiseCanvasRef.current = createNoiseCanvas();
      }
      if (!histCanvasRef.current) {
        const hc = document.createElement('canvas');
        hc.width = 96;
        hc.height = 60;
        histCanvasRef.current = hc;
      }

      let rafId = 0;
      let lastFrameTime = 0;
      let lastHistTime = 0;
      const startTime = performance.now();
      const INTERNAL_W = 720;
      const INTERNAL_H = 450;

      const loop = (now: number) => {
        rafId = requestAnimationFrame(loop);
        // Smooth 30fps cap keeps UI clicks/drags 100% responsive across all 12 optical scenes
        if (now - lastFrameTime < 32) return;
        lastFrameTime = now;

        const canvas = canvasRef.current;
        if (canvas) {
          if (canvas.width !== INTERNAL_W || canvas.height !== INTERNAL_H) {
            canvas.width = INTERNAL_W;
            canvas.height = INTERNAL_H;
            noisePatternRef.current = null;
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const elapsed = (now - startTime) / 1000;
            drawOpticalFrame(ctx, INTERNAL_W, INTERNAL_H, elapsed, true);

            // Sample real pixel RGB/Luminance histogram ~5 times per second
            if (now - lastHistTime > 200 && histCanvasRef.current) {
              lastHistTime = now;
              const hctx = histCanvasRef.current.getContext('2d', { willReadFrequently: true });
              if (hctx) {
                hctx.drawImage(canvas, 0, 0, 96, 60);
                const data = hctx.getImageData(0, 0, 96, 60).data;
                const bins = 32;
                const r = new Array(bins).fill(0);
                const g = new Array(bins).fill(0);
                const b = new Array(bins).fill(0);
                const luma = new Array(bins).fill(0);
                const step = 256 / bins;

                for (let i = 0; i < data.length; i += 4) {
                  const rv = data[i];
                  const gv = data[i + 1];
                  const bv = data[i + 2];
                  const lv = 0.299 * rv + 0.587 * gv + 0.114 * bv;
                  r[Math.min(bins - 1, Math.floor(rv / step))]++;
                  g[Math.min(bins - 1, Math.floor(gv / step))]++;
                  b[Math.min(bins - 1, Math.floor(bv / step))]++;
                  luma[Math.min(bins - 1, Math.floor(lv / step))]++;
                }

                const maxVal = Math.max(
                  1,
                  ...luma.slice(1, bins - 1),
                  luma[0] * 0.45,
                  luma[bins - 1] * 0.45
                );
                const norm = (arr: number[]) => arr.map((v) => Math.min(1, v / maxVal));
                stateRef.current.onHistogramUpdate({
                  r: norm(r),
                  g: norm(g),
                  b: norm(b),
                  luma: norm(luma),
                });
              }
            }
          }
        }
      };

      rafId = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(rafId);
    }, []);

    // Touch-to-Focus right on the simulated Sony screen!
    const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const xNorm = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width));
      const yNorm = Math.max(0.08, Math.min(0.92, (e.clientY - rect.top) / rect.height));

      // Find nearest depth plane to tapped location
      let bestPlane = scenario.subjectPlanes[0];
      let bestDist = Infinity;
      for (const p of scenario.subjectPlanes) {
        const d = Math.hypot(p.xNorm - xNorm, (p.yNorm - yNorm) * 1.4);
        if (d < bestDist) {
          bestDist = d;
          bestPlane = p;
        }
      }

      onUpdateSettings({
        focusPointX: xNorm,
        focusPointY: yNorm,
        focusDistanceM: bestPlane.distanceM,
      });
    };

    return (
      <div className="bg-[#0F172A] rounded-2xl overflow-hidden border border-[#1E293B] shadow-[0_8px_30px_rgba(15,23,42,0.14)]">
        {/* Top Sony EVF Control Bar */}
        <div className="px-3.5 py-2 bg-[#111827] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-[#1A73E8] text-white font-semibold tracking-tight">
              EVF LIVE
            </span>
            <span className="text-slate-200 font-medium truncate max-w-[200px] sm:max-w-none">
              {scenario.title}
            </span>
            <span className="hidden md:inline text-[11px] text-slate-400">
              · Click anywhere to Touch Focus
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateSettings({ showGrid: !settings.showGrid })}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition cursor-pointer ${
                settings.showGrid
                  ? 'bg-[#1A73E8]/30 text-[#93C5FD] border border-[#4285F4]/40'
                  : 'bg-white/5 text-slate-400 hover:text-white border border-transparent'
              }`}
              title="Toggle Rule of Thirds Grid"
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              Grid
            </button>

            <button
              type="button"
              onClick={() => onUpdateSettings({ showZebras: !settings.showZebras })}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition cursor-pointer ${
                settings.showZebras
                  ? 'bg-[#D93025]/25 text-[#FCA5A5] border border-[#EA4335]/40'
                  : 'bg-white/5 text-slate-400 hover:text-white border border-transparent'
              }`}
              title="Toggle Overexposure Zebra Stripes"
            >
              <Zap className="w-3.5 h-3.5" />
              Zebras
            </button>

            <button
              type="button"
              onClick={onCapture}
              className="ml-1 px-3 py-1 rounded-lg bg-[#1E8E3E] hover:bg-[#188038] active:scale-95 text-white font-semibold text-[11px] flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              title="Take a photo snapshot and inspect its score & EXIF"
            >
              <Camera className="w-3.5 h-3.5" />
              Shoot
            </button>
          </div>
        </div>

        {/* Live Optical Canvas */}
        <div className="relative aspect-[16/10] w-full bg-[#090E1A] select-none overflow-hidden">
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            className="w-full h-full block cursor-crosshair"
          />

          {/* Shutter Capture Flash */}
          {shutterFlash && (
            <div className="absolute inset-0 bg-white pointer-events-none animate-shutter-flash" />
          )}

          {/* Contextual Live Optical Callout Pills (Top-Left inside EVF) */}
          <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5 pointer-events-none max-w-[78%]">
            {telemetry.isCameraShaking && (
              <span className="px-2 py-0.5 rounded-md bg-[#D93025]/90 text-white text-[10.5px] font-semibold flex items-center gap-1 shadow">
                <TriangleAlert className="w-3 h-3" />
                Hand Shake! Safe ≤ {formatShutter(telemetry.handheldSafeShutterSec)}
              </span>
            )}
            {telemetry.rollingShutterSkew > 0.25 && (
              <span className="px-2 py-0.5 rounded-md bg-[#F9AB00]/90 text-[#202124] text-[10.5px] font-semibold flex items-center gap-1 shadow">
                <TriangleAlert className="w-3 h-3" />
                Rolling Shutter Skew (Try Mech or α9 III!)
              </span>
            )}
            {telemetry.starTrailRatio > 1.1 && (
              <span className="px-2 py-0.5 rounded-md bg-[#F9AB00]/90 text-[#202124] text-[10.5px] font-semibold flex items-center gap-1 shadow">
                Star Trails! Shorten Shutter
              </span>
            )}
            {telemetry.isAtDualBaseIsoSweetSpot && settings.iso >= camera.dualBaseIso[1] && (
              <span className="px-2 py-0.5 rounded-md bg-[#1E8E3E]/90 text-white text-[10.5px] font-semibold flex items-center gap-1 shadow">
                <Sparkles className="w-3 h-3" />
                Dual Base ISO Sweet Spot
              </span>
            )}
            {settings.ndFilterStops > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-[#1A73E8]/90 text-white text-[10.5px] font-semibold shadow">
                ND{settings.ndFilterStops === 6 ? '64 (-6 EV)' : '8 (-3 EV)'}
              </span>
            )}
          </div>

          {/* Live Shot Quality Indicator (Top-Right inside EVF) */}
          <div className="absolute top-2.5 right-2.5 pointer-events-none">
            <div className="px-2.5 py-1 rounded-lg bg-[#0F172A]/80 backdrop-blur-xs border border-white/15 text-right">
              <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                Optical Score
              </div>
              <div
                className={`text-sm font-mono-tech font-bold leading-none mt-0.5 ${
                  telemetry.overallScore >= 82
                    ? 'text-[#86EFAC]'
                    : telemetry.overallScore >= 58
                    ? 'text-[#93C5FD]'
                    : 'text-[#FCA5A5]'
                }`}
              >
                {telemetry.overallScore}/100
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Sony EVF Telemetry Strip */}
        <div className="px-3.5 py-2 bg-[#0B1120] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px] text-slate-200">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="text-white font-bold">{formatShutter(settings.shutterSeconds)}</span>
            <span className="text-[#93C5FD] font-bold">{formatAperture(settings.aperture)}</span>
            <span className="text-[#86EFAC] font-bold">ISO {settings.iso}</span>
            <span className="text-slate-300">
              {settings.focalLengthMm}mm
              <span className="text-slate-500 ml-1">({telemetry.effectiveFocalMm}mm eq)</span>
            </span>
            <span className="hidden sm:inline text-slate-400">
              WB {settings.whiteBalanceK}K · {wbTint.label}
            </span>
          </div>

          <div className="flex items-center gap-2 text-[10.5px]">
            <span
              className={`px-2 py-0.5 rounded font-semibold ${
                telemetry.afStatus === 'locked-eye' || telemetry.afStatus === 'locked'
                  ? 'bg-[#1E8E3E]/25 text-[#86EFAC]'
                  : telemetry.afStatus === 'manual-peaking' || telemetry.afStatus === 'manual'
                  ? 'bg-[#1A73E8]/25 text-[#93C5FD]'
                  : 'bg-[#D93025]/25 text-[#FCA5A5]'
              }`}
            >
              {telemetry.afLabel}
            </span>
            <span className="text-slate-400 hidden sm:inline">
              {settings.tripodMounted
                ? 'TRIPOD'
                : settings.ibisEnabled && camera.ibisStops > 0
                ? `IBIS ${camera.ibisStops}ST`
                : 'HANDHELD'}
            </span>
            <span className="text-slate-400 hidden md:inline">
              Focus {formatDistance(telemetry.actualFocusDistanceM)}
            </span>
          </div>
        </div>
      </div>
    );
  }
);

LiveViewfinderCanvas.displayName = 'LiveViewfinderCanvas';
