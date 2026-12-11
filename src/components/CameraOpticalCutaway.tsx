import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CameraSettings, OpticalTelemetry, SonyCameraSpec } from '../types/camera';
import { formatAperture, formatDistance, formatShutter } from '../utils/optics';

interface CameraOpticalCutawayProps {
  camera: SonyCameraSpec;
  settings: CameraSettings;
  telemetry: OpticalTelemetry;
  highlightPart?: 'overview' | 'aperture' | 'shutter' | 'iso' | 'triangle' | 'autofocus' | 'focal' | 'color' | 'mastery';
  shutterPulseKey: number;
}

export const CameraOpticalCutaway: React.FC<CameraOpticalCutawayProps> = ({
  camera,
  settings,
  telemetry,
  highlightPart = 'overview',
  shutterPulseKey,
}) => {
  // SVG animation ignores CSS animation-duration. Only mount the moving
  // elements while the diagram is visible and motion is enabled.
  const diagram = useRef<SVGSVGElement>(null);
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const update = () => setAnimate(visible && !motion.matches);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    if (diagram.current) observer.observe(diagram.current);
    motion.addEventListener('change', update);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', update);
    };
  }, []);

  const irisOpenness = useMemo(() => {
    const minLog = Math.log2(0.5);
    const maxLog = Math.log2(32);
    const curLog = Math.log2(Math.max(0.5, Math.min(32, settings.aperture)));
    return 1 - ((curLog - minLog) / (maxLog - minLog)) * 0.88;
  }, [settings.aperture]);

  const incomingRayYOffset = useMemo(() => {
    const norm = Math.min(
      1,
      Math.max(0, (Math.log2(settings.focalLengthMm) - Math.log2(10)) / (Math.log2(600) - Math.log2(10)))
    );
    return 56 - norm * 44;
  }, [settings.focalLengthMm]);

  const focusShiftX = useMemo(() => {
    const closeNorm = 1 - Math.min(1, Math.log10(Math.max(1, settings.focusDistanceM)) / Math.log10(60));
    return -closeNorm * 14;
  }, [settings.focusDistanceM]);

  const sensorHeightSvg = camera.sensorFormat === 'Full-Frame' ? 56 : 37;
  const apertureGapHalf = 5 + irisOpenness * 26;

  const irisBlades = useMemo(() => {
    const count = 9;
    const cx = 56;
    const cy = 56;
    const outerR = 44;
    const innerR = 6 + irisOpenness * 31;
    const blades: string[] = [];
    for (let i = 0; i < count; i++) {
      const a1 = (i / count) * Math.PI * 2;
      const a2 = ((i + 1) / count) * Math.PI * 2;
      const twist = 0.42 * (1 - irisOpenness) + 0.15;
      const x1 = cx + Math.cos(a1) * outerR;
      const y1 = cy + Math.sin(a1) * outerR;
      const x2 = cx + Math.cos(a2) * outerR;
      const y2 = cy + Math.sin(a2) * outerR;
      const x3 = cx + Math.cos(a2 + twist) * innerR;
      const y3 = cy + Math.sin(a2 + twist) * innerR;
      const x4 = cx + Math.cos(a1 + twist) * innerR;
      const y4 = cy + Math.sin(a1 + twist) * innerR;
      blades.push(`M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} L ${x4.toFixed(1)} ${y4.toFixed(1)} Z`);
    }
    return { blades, innerR };
  }, [irisOpenness]);

  const isoGainNorm = useMemo(() => {
    const minL = Math.log2(100);
    const maxL = Math.log2(51200);
    return Math.min(1, Math.max(0.08, (Math.log2(Math.max(100, settings.iso)) - minL) / (maxL - minL)));
  }, [settings.iso]);

  const beamOpacity = Math.max(
    0.22,
    Math.min(
      0.9,
      (0.32 + irisOpenness * 0.56) * (settings.ndFilterStops === 6 ? 0.35 : settings.ndFilterStops === 3 ? 0.62 : 1)
    )
  );

  const isHighlighted = (part: string) =>
    highlightPart === part || highlightPart === 'overview' || highlightPart === 'triangle';

  return (
    <div className="rounded-[var(--radius)] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-black/8 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{
              background:
                camera.sensorFormat === 'APS-C'
                  ? 'linear-gradient(135deg, #E56A43, #D04868)'
                  : 'linear-gradient(135deg, #5B46B3, #128A8A)',
            }}
          />
          <h2 className="text-[14.5px] font-bold text-[#171514]">
            Optical path · {camera.name}
          </h2>
        </div>
        <div className="text-xs tabular-nums font-medium text-[#4C4943]">
          {camera.sensorFormat} ({camera.cropFactor}×) · {settings.focalLengthMm}mm ({telemetry.effectiveFocalMm}mm eq)
          {camera.hasGlobalShutter ? ' · Global shutter' : ''}
        </div>
      </div>

      <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        {/* Side Cross-Section Optical Path SVG */}
        <div className="lg:col-span-7 relative rounded-2xl bg-gradient-to-br from-white/80 via-[#FFF8F2]/75 to-[#F3EEFF]/80 border border-white/90 p-2.5 shadow-inner">
          <svg ref={diagram} viewBox="0 0 540 185" className="w-full h-auto block" role="img" aria-label="Camera optical path cutaway">
            <defs>
              <linearGradient id="prismLightCone" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#F4B24E" stopOpacity={beamOpacity * 0.62} />
                <stop offset="42%" stopColor="#E56A43" stopOpacity={beamOpacity * 0.78} />
                <stop offset="76%" stopColor="#7C5CD6" stopOpacity={beamOpacity * 0.76} />
                <stop offset="100%" stopColor="#16A098" stopOpacity={beamOpacity * 0.9} />
              </linearGradient>
              <linearGradient id="prismGlass" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#D6F4F7" stopOpacity="0.92" />
                <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#E9DDFF" stopOpacity="0.9" />
              </linearGradient>
              <linearGradient id="cameraBodyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#2A2538" />
                <stop offset="100%" stopColor="#15131E" />
              </linearGradient>
              <linearGradient id="eMountRing" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#F38A5B" />
                <stop offset="50%" stopColor="#E56A43" />
                <stop offset="100%" stopColor="#D04868" />
              </linearGradient>
            </defs>

            <polygon
              points={`8,${92 - incomingRayYOffset} 126,56 126,128 8,${92 + incomingRayYOffset}`}
              fill="url(#prismLightCone)"
              opacity="0.48"
            />
            <line x1="8" y1={92 - incomingRayYOffset} x2="126" y2="56" stroke="#E56A43" strokeWidth="1.4" strokeDasharray="4 4" opacity="0.8" />
            <line x1="8" y1={92 + incomingRayYOffset} x2="126" y2="128" stroke="#5B46B3" strokeWidth="1.4" strokeDasharray="4 4" opacity="0.8" />
            <line x1="8" y1="92" x2="432" y2="92" stroke="#128A8A" strokeWidth="1" strokeDasharray="3 5" opacity="0.4" />

            {/* Lens Barrel Outer Casing */}
            <rect x="112" y="34" width="218" height="116" rx="10" fill="url(#cameraBodyGrad)" stroke="#4C4563" strokeWidth="1.5" />
            <rect x="122" y="42" width="198" height="100" rx="5" fill="#171522" />

            {/* Sony Camera Body Chamber */}
            <path
              d="M 326 24 L 466 24 Q 478 24 478 36 L 478 148 Q 478 160 466 160 L 326 160 Z"
              fill="url(#cameraBodyGrad)"
              stroke="#4C4563"
              strokeWidth="1.5"
            />
            <rect x="330" y="36" width="114" height="112" rx="6" fill="#111018" />
            {/* Signature Sunset Coral Sony E-Mount Ring */}
            <rect x="323" y="42" width="5.5" height="100" rx="2.5" fill="url(#eMountRing)" />

            {/* ND Filter Plate */}
            {settings.ndFilterStops > 0 && (
              <g>
                <rect
                  x="100"
                  y="40"
                  width="8"
                  height="104"
                  rx="2"
                  fill="#252136"
                  fillOpacity={settings.ndFilterStops === 6 ? 0.85 : 0.55}
                  stroke="#5B46B3"
                  strokeWidth="1.3"
                />
                <text x="104" y="28" textAnchor="middle" fill="#473399" fontSize="9.5" fontWeight="700">
                  ND{settings.ndFilterStops === 6 ? '64' : '8'}
                </text>
              </g>
            )}

            {/* Internal Chromatic Light Cone */}
            <polygon
              points={`136,56 236,${92 - apertureGapHalf} 236,${92 + apertureGapHalf} 136,128`}
              fill="url(#prismLightCone)"
            />
            <polygon
              points={`242,${92 - apertureGapHalf} 428,${92 - sensorHeightSvg / 2} 428,${92 + sensorHeightSvg / 2} 242,${92 + apertureGapHalf}`}
              fill="url(#prismLightCone)"
            />

            {/* Animated Traveling Chromatic Photons */}
            {animate && [
              { idx: 0, fill: '#FFD27F' },
              { idx: 1, fill: '#FF8A65' },
              { idx: 2, fill: '#B39DDB' },
              { idx: 3, fill: '#64E3D6' },
            ].map(({ idx, fill }) => (
              <circle key={idx} r="2.8" fill={fill} opacity="0.96">
                <animate
                  attributeName="cx"
                  values="22;138;238;426"
                  dur={`${Math.max(0.85, 1.7 - irisOpenness * 0.55)}s`}
                  begin={`${idx * 0.34}s`}
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="cy"
                  values={`${92 + (idx - 1.5) * (incomingRayYOffset * 0.35)};${92 + (idx - 1.5) * 14};${92 + (idx - 1.5) * (apertureGapHalf * 0.45)};${92 + (idx - 1.5) * (sensorHeightSvg * 0.25)}`}
                  dur={`${Math.max(0.85, 1.7 - irisOpenness * 0.55)}s`}
                  begin={`${idx * 0.34}s`}
                  repeatCount="indefinite"
                />
              </circle>
            ))}

            {/* Front Convex Lens Element */}
            <path d="M 134 48 Q 148 92 134 136 L 126 136 Q 134 92 126 48 Z" fill="url(#prismGlass)" stroke="#128A8A" strokeWidth="1.3" />

            {/* Moving Focus Lens Group */}
            <g transform={`translate(${focusShiftX.toFixed(1)}, 0)`}>
              <path
                d="M 184 52 Q 194 92 184 132 L 176 132 Q 168 92 176 52 Z"
                fill="url(#prismGlass)"
                stroke={isHighlighted('autofocus') || isHighlighted('focal') ? '#1F9668' : '#7C5CD6'}
                strokeWidth="1.5"
              />
            </g>

            {/* Aperture Blades */}
            <g>
              <rect
                x="234"
                y="43"
                width="10"
                height={Math.max(4, 49 - apertureGapHalf)}
                rx="2"
                fill={isHighlighted('aperture') ? '#E56A43' : '#5E5875'}
                stroke="#FAF9F5"
                strokeWidth="0.9"
              />
              <rect
                x="234"
                y={92 + apertureGapHalf}
                width="10"
                height={Math.max(4, 49 - apertureGapHalf)}
                rx="2"
                fill={isHighlighted('aperture') ? '#E56A43' : '#5E5875'}
                stroke="#FAF9F5"
                strokeWidth="0.9"
              />
            </g>

            {/* Rear Glass Element */}
            <path d="M 294 54 Q 284 92 294 130 L 302 130 Q 296 92 302 54 Z" fill="url(#prismGlass)" stroke="#5B46B3" strokeWidth="1.2" />

            {/* Shutter Curtain Track */}
            <g>
              <rect x="406" y="42" width="6" height="100" rx="2" fill="#231F30" stroke="#625A7A" strokeWidth="1" />
              {animate && shutterPulseKey > 0 && (
                <rect
                  key={shutterPulseKey}
                  x="406"
                  y="42"
                  width="6"
                  height="100"
                  rx="2"
                  fill={camera.hasGlobalShutter ? '#43C292' : '#E56A43'}
                >
                  <animate attributeName="opacity" values="1;0" dur="0.32s" fill="freeze" />
                </rect>
              )}
              <circle cx="409" cy="92" r="2.5" fill={isHighlighted('shutter') ? '#43C292' : '#A6A298'} />
            </g>

            {/* Sensor Plane + Full-Frame Reference Outline */}
            <g>
              <rect x="426" y={92 - 28} width="12" height="56" rx="2" fill="none" stroke="#6B6485" strokeWidth="1" strokeDasharray="2 2" />
              <rect
                x="426"
                y={92 - sensorHeightSvg / 2}
                width="12"
                height={sensorHeightSvg}
                rx="2"
                fill={camera.sensorFormat === 'Full-Frame' ? '#1F9668' : '#E56A43'}
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
              {settings.ibisEnabled && camera.ibisStops > 0 && (
                <g stroke="#45D19E" strokeWidth="1.7" strokeLinecap="round">
                  <line x1="432" y1={92 - sensorHeightSvg / 2 - 9} x2="432" y2={92 - sensorHeightSvg / 2 - 3} />
                  <line x1="432" y1={92 + sensorHeightSvg / 2 + 3} x2="432" y2={92 + sensorHeightSvg / 2 + 9} />
                </g>
              )}
            </g>

            {/* BIONZ XR + AI Processor Chip */}
            <g>
              <rect
                x="448"
                y="62"
                width="22"
                height="60"
                rx="4"
                fill={camera.hasAIChip ? '#3A245E' : '#252232'}
                stroke={camera.hasAIChip ? '#A88BFF' : '#5E5875'}
                strokeWidth="1.3"
              />
              <text
                x="459"
                y="95"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="8.5"
                fontWeight="700"
                transform="rotate(-90 459 95)"
              >
                {camera.hasAIChip ? 'AI · XR' : 'BIONZ'}
              </text>
            </g>

            {/* Live ISO Signal Gain Bars */}
            <g transform="translate(486, 48)">
              <text x="24" y="-6" textAnchor="middle" fill="#8B76E0" fontSize="8.5" fontWeight="700">
                ISO GAIN
              </text>
              {[0, 1, 2, 3, 4, 5].map((bar) => {
                const barLevel = Math.min(1, isoGainNorm * (0.72 + (bar % 3) * 0.14));
                const h = Math.max(6, barLevel * 72);
                const noisy = telemetry.noiseLevel > 0.45 && bar % 2 === 1;
                return (
                  <rect
                    key={bar}
                    x={bar * 8}
                    y={80 - h}
                    width="5.5"
                    height={h}
                    rx="2"
                    fill={
                      telemetry.isAtDualBaseIsoSweetSpot
                        ? '#1F9668'
                        : noisy
                        ? '#D98A1C'
                        : '#5B46B3'
                    }
                    opacity={0.9}
                  />
                );
              })}
              <text x="24" y="96" textAnchor="middle" fill="currentColor" fontSize="9.5" fontWeight="700" className="font-mono-tech">
                {settings.iso}
              </text>
            </g>

            {/* Component Labels */}
            <g fontSize="9.5" fontWeight="700" textAnchor="middle">
              <text x="58" y="175" fill="#E56A43">
                FOV {telemetry.horizontalFovDeg}°
              </text>
              <text x="176" y="175" fill="#16A098">
                Focus {formatDistance(telemetry.actualFocusDistanceM)}
              </text>
              <text x="239" y="175" fill="#E56A43">
                Iris {formatAperture(settings.aperture)}
              </text>
              <text x="382" y="175" fill="#2AA672">
                {formatShutter(settings.shutterSeconds)}
              </text>
              <text x="436" y="175" fill="#8B76E0">
                {camera.sensorFormat === 'Full-Frame' ? 'FF' : 'APS-C'}
              </text>
            </g>
          </svg>
        </div>

        {/* Front-On 9-Blade Aperture Iris + Sensor Size Comparator */}
        <div className="lg:col-span-5 grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#FFF0E8]/90 to-[#FFE6EE]/75 border border-white/90 flex flex-col items-center justify-between">
            <div className="w-full flex flex-wrap items-center justify-between text-xs font-bold text-[#171514]">
              <span>Aperture iris</span>
              <span className="tabular-nums text-[#B84220]">{formatAperture(settings.aperture)}</span>
            </div>

            <svg viewBox="0 0 112 112" className="w-24 h-24 my-1.5">
              <circle cx="56" cy="56" r="47" fill="#171522" stroke="#F4B24E" strokeWidth="2.4" />
              <circle cx="56" cy="56" r={irisBlades.innerR + 2} fill="#FFFFFF" opacity={0.96} />
              <circle cx="56" cy="56" r={irisBlades.innerR * 0.72} fill="#E56A43" opacity={0.35} />
              {irisBlades.blades.map((d, idx) => (
                <path
                  key={idx}
                  d={d}
                  fill={idx % 2 === 0 ? '#242033' : '#312A45'}
                  stroke="#7D729C"
                  strokeWidth="0.9"
                />
              ))}
              <circle cx="56" cy="56" r="45" fill="none" stroke="#E56A43" strokeWidth="1.8" opacity="0.7" />
            </svg>

            <div className="text-xs font-semibold text-center text-[#9A3A1B] leading-tight">
              {settings.aperture <= 2.2
                ? 'Wide open · Bokeh'
                : settings.aperture <= 5.6
                ? 'Balanced depth'
                : 'Stopped down · Deep'}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#E4F7F2]/90 to-[#EDE8FF]/80 border border-white/90 flex flex-col items-center justify-between">
            <div className="w-full flex items-center justify-between text-xs font-bold text-[#171514]">
              <span>Sensor size</span>
              <span className="tabular-nums text-[#156E4C]">{camera.megapixels}MP</span>
            </div>

            <svg viewBox="0 0 120 90" className="w-28 h-24 my-1">
              <circle cx="60" cy="45" r="41" fill="rgba(140,130,185,0.14)" stroke="#9B8AD4" strokeWidth="1.3" strokeDasharray="3 3" />
              <rect
                x="24"
                y="21"
                width="72"
                height="48"
                rx="3"
                fill={camera.sensorFormat === 'Full-Frame' ? '#1F9668' : 'rgba(140,130,185,0.14)'}
                fillOpacity={camera.sensorFormat === 'Full-Frame' ? 0.28 : 1}
                stroke={camera.sensorFormat === 'Full-Frame' ? '#2AA672' : '#9B8AD4'}
                strokeWidth={camera.sensorFormat === 'Full-Frame' ? 2.2 : 1.2}
                strokeDasharray={camera.sensorFormat === 'Full-Frame' ? undefined : '3 2'}
              />
              <rect
                x="36"
                y="29"
                width="48"
                height="32"
                rx="2.5"
                fill={camera.sensorFormat === 'APS-C' ? '#E56A43' : 'none'}
                fillOpacity={camera.sensorFormat === 'APS-C' ? 0.28 : 0}
                stroke={camera.sensorFormat === 'APS-C' ? '#E56A43' : '#C8C2DC'}
                strokeWidth={camera.sensorFormat === 'APS-C' ? 2.2 : 1}
              />
              <text x="60" y="17" textAnchor="middle" fontSize="8" fill="#8B76E0" fontWeight="700">
                Full-Frame 1.0×
              </text>
              <text
                x="60"
                y="48"
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill={camera.sensorFormat === 'APS-C' ? '#E56A43' : '#2AA672'}
              >
                {camera.sensorFormat === 'APS-C' ? 'APS-C 1.5×' : 'Full-Frame'}
              </text>
              <text x="60" y="83" textAnchor="middle" fontSize="8" fill="currentColor" opacity="0.78" className="tabular-nums font-semibold">
                {camera.sensorWidthMm}×{camera.sensorHeightMm}mm
              </text>
            </svg>

            <div className="text-xs font-semibold text-center text-[#156E4C] leading-tight">
              {settings.ibisEnabled ? `${camera.ibisStops}-stop IBIS` : camera.ibisStops ? 'IBIS off' : 'No IBIS'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
