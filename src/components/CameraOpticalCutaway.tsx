import React, { useMemo } from 'react';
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
  // Aperture normalized openness: f/1.4 -> 1.0, f/22 -> 0.14
  const irisOpenness = useMemo(() => {
    const minLog = Math.log2(1.4);
    const maxLog = Math.log2(22);
    const curLog = Math.log2(Math.max(1.4, Math.min(22, settings.aperture)));
    return 1 - ((curLog - minLog) / (maxLog - minLog)) * 0.84;
  }, [settings.aperture]);

  // Incoming light ray spread from focal length (14mm wide -> steep angle, 300mm -> narrow)
  const incomingRayYOffset = useMemo(() => {
    const norm = Math.min(1, Math.max(0, (Math.log2(settings.focalLengthMm) - Math.log2(14)) / (Math.log2(300) - Math.log2(14))));
    return 56 - norm * 42; // 56px wide down to 14px narrow beam
  }, [settings.focalLengthMm]);

  // Lens focus group shifts slightly forward when focusing closer
  const focusShiftX = useMemo(() => {
    const closeNorm = 1 - Math.min(1, Math.log10(Math.max(1, settings.focusDistanceM)) / Math.log10(60));
    return -closeNorm * 14;
  }, [settings.focusDistanceM]);

  // Sensor height in SVG: Full-Frame = 56px, APS-C = 37px (true 1.5x ratio!)
  const sensorHeightSvg = camera.sensorFormat === 'Full-Frame' ? 56 : 37;
  const apertureGapHalf = 5 + irisOpenness * 26; // half-gap between upper and lower iris blades

  // Compute 9-blade polygonal iris path for the front-on Aperture visualizer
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

  // ISO gain bars (8 bars showing signal amplification + noise)
  const isoGainNorm = useMemo(() => {
    const minL = Math.log2(100);
    const maxL = Math.log2(51200);
    return Math.min(1, Math.max(0.08, (Math.log2(Math.max(100, settings.iso)) - minL) / (maxL - minL)));
  }, [settings.iso]);

  // Photon beam opacity reflects incoming light intensity (aperture + ND filter)
  const beamOpacity = Math.max(0.18, Math.min(0.85, (0.28 + irisOpenness * 0.55) * (settings.ndFilterStops === 6 ? 0.35 : settings.ndFilterStops === 3 ? 0.62 : 1)));

  const isHighlighted = (part: string) =>
    highlightPart === part || highlightPart === 'overview' || highlightPart === 'triangle';

  return (
    <div className="bg-white rounded-2xl border border-[#E0E6EF] shadow-[0_2px_10px_rgba(26,115,232,0.05)] overflow-hidden">
      {/* Header Strip */}
      <div className="px-4 py-2.5 bg-[#F8FAFD] border-b border-[#E0E6EF] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#1A73E8]" />
          <span className="text-xs font-semibold tracking-wide uppercase text-[#202124]">
            Inside Your {camera.shortName} · Live Optical Path
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono-tech">
          <span className="px-2 py-0.5 rounded-full bg-[#E8F0FE] text-[#174EA6] font-medium">
            {camera.sensorFormat} ({camera.cropFactor}×)
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333] font-medium">
            {settings.focalLengthMm}mm → {telemetry.effectiveFocalMm}mm eq
          </span>
          {camera.hasGlobalShutter && (
            <span className="px-2 py-0.5 rounded-full bg-[#1E8E3E] text-white font-semibold">
              Global Shutter
            </span>
          )}
        </div>
      </div>

      {/* Main Cutaway Grid: Side Cross-Section + Front Iris + Sensor Size Box */}
      <div className="p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
        {/* Side Cross-Section Optical Path SVG */}
        <div className="lg:col-span-7 relative rounded-xl bg-gradient-to-br from-[#F8FAFD] to-[#EEF4FC] border border-[#DCE6F5] p-2">
          <svg viewBox="0 0 540 185" className="w-full h-auto block" role="img" aria-label="Camera optical path cutaway">
            <defs>
              <linearGradient id="lightConeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#4285F4" stopOpacity={beamOpacity * 0.55} />
                <stop offset="55%" stopColor="#1A73E8" stopOpacity={beamOpacity * 0.72} />
                <stop offset="100%" stopColor="#34A853" stopOpacity={beamOpacity * 0.85} />
              </linearGradient>
              <linearGradient id="glassElem" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#D2E3FC" stopOpacity="0.92" />
                <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#AECBFA" stopOpacity="0.9" />
              </linearGradient>
              <linearGradient id="cameraBodyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#2B3340" />
                <stop offset="100%" stopColor="#181E27" />
              </linearGradient>
            </defs>

            {/* Incoming light cone outside lens */}
            <polygon
              points={`8,${92 - incomingRayYOffset} 126,56 126,128 8,${92 + incomingRayYOffset}`}
              fill="url(#lightConeGrad)"
              opacity="0.45"
            />
            {/* Incoming guide rays */}
            <line x1="8" y1={92 - incomingRayYOffset} x2="126" y2="56" stroke="#1A73E8" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.7" />
            <line x1="8" y1={92 + incomingRayYOffset} x2="126" y2="128" stroke="#1A73E8" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.7" />
            <line x1="8" y1="92" x2="432" y2="92" stroke="#1A73E8" strokeWidth="1" strokeDasharray="3 5" opacity="0.35" />

            {/* Lens Barrel Outer Casing */}
            <rect x="112" y="34" width="218" height="116" rx="10" fill="url(#cameraBodyGrad)" stroke="#3B4554" strokeWidth="1.5" />
            {/* Inner Lens Chamber */}
            <rect x="122" y="42" width="198" height="100" rx="5" fill="#0F172A" />

            {/* Sony Camera Body Chamber */}
            <path
              d="M 326 24 L 466 24 Q 478 24 478 36 L 478 148 Q 478 160 466 160 L 326 160 Z"
              fill="url(#cameraBodyGrad)"
              stroke="#3B4554"
              strokeWidth="1.5"
            />
            <rect x="330" y="36" width="114" height="112" rx="6" fill="#0C1320" />
            {/* E-Mount Orange/Blue Signature Ring Accent (subtle Google Blue/Green mount) */}
            <rect x="323" y="42" width="5" height="100" rx="2" fill="#34A853" />

            {/* ND Filter Plate (slides in front when active) */}
            {settings.ndFilterStops > 0 && (
              <g>
                <rect
                  x="100"
                  y="40"
                  width="8"
                  height="104"
                  rx="2"
                  fill="#1E293B"
                  fillOpacity={settings.ndFilterStops === 6 ? 0.78 : 0.48}
                  stroke="#4285F4"
                  strokeWidth="1.2"
                />
                <text x="104" y="28" textAnchor="middle" fill="#1A73E8" fontSize="9.5" fontWeight="700">
                  ND{settings.ndFilterStops === 6 ? '64' : '8'}
                </text>
              </g>
            )}

            {/* Internal Light Cone: Front Element -> Aperture -> Sensor */}
            <polygon
              points={`136,56 236,${92 - apertureGapHalf} 236,${92 + apertureGapHalf} 136,128`}
              fill="url(#lightConeGrad)"
            />
            <polygon
              points={`242,${92 - apertureGapHalf} 428,${92 - sensorHeightSvg / 2} 428,${92 + sensorHeightSvg / 2} 242,${92 + apertureGapHalf}`}
              fill="url(#lightConeGrad)"
            />

            {/* Animated Traveling Light Photons */}
            {[0, 1, 2, 3].map((idx) => (
              <circle
                key={idx}
                r="2.6"
                fill={idx % 2 === 0 ? '#E8F0FE' : '#81C995'}
                opacity="0.9"
              >
                <animate
                  attributeName="cx"
                  values="22;138;238;426"
                  dur={`${Math.max(0.9, 1.8 - irisOpenness * 0.6)}s`}
                  begin={`${idx * 0.35}s`}
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="cy"
                  values={`${92 + (idx - 1.5) * (incomingRayYOffset * 0.35)};${92 + (idx - 1.5) * 14};${92 + (idx - 1.5) * (apertureGapHalf * 0.45)};${92 + (idx - 1.5) * (sensorHeightSvg * 0.25)}`}
                  dur={`${Math.max(0.9, 1.8 - irisOpenness * 0.6)}s`}
                  begin={`${idx * 0.35}s`}
                  repeatCount="indefinite"
                />
              </circle>
            ))}

            {/* Front Convex Lens Element */}
            <path
              d="M 134 48 Q 148 92 134 136 L 126 136 Q 134 92 126 48 Z"
              fill="url(#glassElem)"
              stroke="#4285F4"
              strokeWidth="1.2"
            />

            {/* Moving Focus Lens Group (shifts with focusDistanceM) */}
            <g transform={`translate(${focusShiftX.toFixed(1)}, 0)`}>
              <path
                d="M 184 52 Q 194 92 184 132 L 176 132 Q 168 92 176 52 Z"
                fill="url(#glassElem)"
                stroke={isHighlighted('autofocus') || isHighlighted('focal') ? '#34A853' : '#60A5FA'}
                strokeWidth="1.4"
              />
            </g>

            {/* Aperture Blades Inside Lens */}
            <g>
              <rect
                x="234"
                y="43"
                width="10"
                height={Math.max(4, 49 - apertureGapHalf)}
                rx="2"
                fill={isHighlighted('aperture') ? '#4285F4' : '#64748B'}
                stroke="#E8F0FE"
                strokeWidth="0.8"
              />
              <rect
                x="234"
                y={92 + apertureGapHalf}
                width="10"
                height={Math.max(4, 49 - apertureGapHalf)}
                rx="2"
                fill={isHighlighted('aperture') ? '#4285F4' : '#64748B'}
                stroke="#E8F0FE"
                strokeWidth="0.8"
              />
            </g>

            {/* Rear Focusing Glass Element */}
            <path
              d="M 294 54 Q 284 92 294 130 L 302 130 Q 296 92 302 54 Z"
              fill="url(#glassElem)"
              stroke="#4285F4"
              strokeWidth="1.1"
            />

            {/* Shutter Curtain Track (right in front of sensor) */}
            <g>
              <rect x="406" y="42" width="6" height="100" rx="2" fill="#1E293B" stroke="#475569" strokeWidth="1" />
              {/* Shutter animation flash on capture */}
              {shutterPulseKey > 0 && (
                <rect
                  key={shutterPulseKey}
                  x="406"
                  y="42"
                  width="6"
                  height="100"
                  rx="2"
                  fill={camera.hasGlobalShutter ? '#34A853' : '#4285F4'}
                >
                  <animate attributeName="opacity" values="1;0" dur="0.32s" fill="freeze" />
                </rect>
              )}
              {/* Small shutter status pill indicator */}
              <circle
                cx="409"
                cy="92"
                r="2.4"
                fill={isHighlighted('shutter') ? '#34A853' : '#94A3B8'}
              />
            </g>

            {/* Sensor Plane + Full-Frame Reference Outline */}
            <g>
              {/* Full-Frame reference ghost box when APS-C is active */}
              <rect
                x="426"
                y={92 - 28}
                width="12"
                height="56"
                rx="2"
                fill="none"
                stroke="#475569"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              {/* Active Sensor (APS-C or Full-Frame true height!) */}
              <rect
                x="426"
                y={92 - sensorHeightSvg / 2}
                width="12"
                height={sensorHeightSvg}
                rx="2"
                fill={camera.sensorFormat === 'Full-Frame' ? '#1E8E3E' : '#1A73E8'}
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
              {/* IBIS Stabilization arrows when enabled */}
              {settings.ibisEnabled && camera.ibisStops > 0 && (
                <g stroke="#34A853" strokeWidth="1.5" strokeLinecap="round">
                  <line x1="432" y1={92 - sensorHeightSvg / 2 - 9} x2="432" y2={92 - sensorHeightSvg / 2 - 3} />
                  <line x1="432" y1={92 + sensorHeightSvg / 2 + 3} x2="432" y2={92 + sensorHeightSvg / 2 + 9} />
                </g>
              )}
            </g>

            {/* BIONZ XR + AI Processor Chip inside back of body */}
            <g>
              <rect
                x="448"
                y="62"
                width="22"
                height="60"
                rx="4"
                fill={camera.hasAIChip ? '#1E3A5F' : '#1E293B'}
                stroke={camera.hasAIChip ? '#4285F4' : '#475569'}
                strokeWidth="1.2"
              />
              <text
                x="459"
                y="95"
                textAnchor="middle"
                fill="#E8F0FE"
                fontSize="8.5"
                fontWeight="700"
                transform="rotate(-90 459 95)"
              >
                {camera.hasAIChip ? 'AI · XR' : 'BIONZ'}
              </text>
            </g>

            {/* Live ISO Signal Gain Bars on Far Right */}
            <g transform="translate(486, 48)">
              <text x="24" y="-6" textAnchor="middle" fill="#5F6368" fontSize="8.5" fontWeight="700">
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
                        ? '#1E8E3E'
                        : noisy
                        ? '#F9AB00'
                        : '#1A73E8'
                    }
                    opacity={0.85}
                  />
                );
              })}
              <text x="24" y="96" textAnchor="middle" fill="#202124" fontSize="9.5" fontWeight="700" className="font-mono-tech">
                {settings.iso}
              </text>
            </g>

            {/* Clean Bottom Component Labels */}
            <g fontSize="9.5" fontWeight="600" textAnchor="middle">
              <text x="58" y="175" fill="#1A73E8">
                FOV {telemetry.horizontalFovDeg}°
              </text>
              <text x="176" y="175" fill="#5F6368">
                Focus {formatDistance(telemetry.actualFocusDistanceM)}
              </text>
              <text x="239" y="175" fill={isHighlighted('aperture') ? '#1A73E8' : '#202124'}>
                Iris {formatAperture(settings.aperture)}
              </text>
              <text x="382" y="175" fill={isHighlighted('shutter') ? '#1E8E3E' : '#202124'}>
                {formatShutter(settings.shutterSeconds)}
              </text>
              <text x="436" y="175" fill="#1E8E3E">
                {camera.sensorFormat === 'Full-Frame' ? 'FF' : 'APS-C'}
              </text>
            </g>
          </svg>
        </div>

        {/* Front-On Animated 9-Blade Aperture Iris + Sensor Size Comparator */}
        <div className="lg:col-span-5 grid grid-cols-2 gap-3">
          {/* 9-Blade Aperture Iris Live Animation */}
          <div
            className={`rounded-xl p-2.5 border transition-all flex flex-col items-center justify-between ${
              isHighlighted('aperture')
                ? 'bg-[#E8F0FE]/55 border-[#1A73E8]/50 shadow-sm'
                : 'bg-[#F8FAFD] border-[#DCE6F5]'
            }`}
          >
            <div className="w-full flex items-center justify-between text-[11px] font-semibold text-[#202124]">
              <span>Aperture Iris</span>
              <span className="font-mono-tech text-[#1A73E8]">{formatAperture(settings.aperture)}</span>
            </div>

            <svg viewBox="0 0 112 112" className="w-24 h-24 my-1">
              <circle cx="56" cy="56" r="47" fill="#0F172A" stroke="#CBD5E1" strokeWidth="2.5" />
              {/* Glowing light passing through iris */}
              <circle
                cx="56"
                cy="56"
                r={irisBlades.innerR + 2}
                fill="#E8F0FE"
                opacity={0.95}
              />
              <circle
                cx="56"
                cy="56"
                r={irisBlades.innerR * 0.72}
                fill="#4285F4"
                opacity={0.32}
              />
              {/* 9 overlapping mechanical blades */}
              {irisBlades.blades.map((d, idx) => (
                <path
                  key={idx}
                  d={d}
                  fill={idx % 2 === 0 ? '#1E293B' : '#283548'}
                  stroke="#475569"
                  strokeWidth="0.9"
                />
              ))}
              <circle cx="56" cy="56" r="45" fill="none" stroke="#1A73E8" strokeWidth="1.6" opacity="0.55" />
            </svg>

            <div className="text-[10.5px] text-center text-[#5F6368] leading-tight">
              {settings.aperture <= 2.2
                ? 'Wide Open · Creamy Bokeh'
                : settings.aperture <= 5.6
                ? 'Balanced · Sharp Subject'
                : 'Stopped Down · Deep Focus'}
            </div>
          </div>

          {/* Sensor Size & Crop Factor Box Comparator */}
          <div
            className={`rounded-xl p-2.5 border transition-all flex flex-col items-center justify-between ${
              isHighlighted('focal') || highlightPart === 'overview'
                ? 'bg-[#E6F4EA]/55 border-[#1E8E3E]/50 shadow-sm'
                : 'bg-[#F8FAFD] border-[#DCE6F5]'
            }`}
          >
            <div className="w-full flex items-center justify-between text-[11px] font-semibold text-[#202124]">
              <span>Sensor Box</span>
              <span className="font-mono-tech text-[#1E8E3E]">{camera.megapixels}MP</span>
            </div>

            <svg viewBox="0 0 120 90" className="w-28 h-24 my-0.5">
              {/* Lens Image Circle */}
              <circle cx="60" cy="45" r="41" fill="#E8F0FE" stroke="#AECBFA" strokeWidth="1.2" strokeDasharray="3 3" />
              {/* Full-Frame 35.9 x 23.9 mm box */}
              <rect
                x="24"
                y="21"
                width="72"
                height="48"
                rx="3"
                fill={camera.sensorFormat === 'Full-Frame' ? '#1E8E3E' : '#FFFFFF'}
                fillOpacity={camera.sensorFormat === 'Full-Frame' ? 0.22 : 0.7}
                stroke={camera.sensorFormat === 'Full-Frame' ? '#1E8E3E' : '#94A3B8'}
                strokeWidth={camera.sensorFormat === 'Full-Frame' ? 2 : 1.2}
                strokeDasharray={camera.sensorFormat === 'Full-Frame' ? undefined : '3 2'}
              />
              {/* APS-C 23.3 x 15.5 mm box (exact 1/1.5 scale!) */}
              <rect
                x="36"
                y="29"
                width="48"
                height="32"
                rx="2.5"
                fill={camera.sensorFormat === 'APS-C' ? '#1A73E8' : 'none'}
                fillOpacity={camera.sensorFormat === 'APS-C' ? 0.25 : 0}
                stroke={camera.sensorFormat === 'APS-C' ? '#1A73E8' : '#CBD5E1'}
                strokeWidth={camera.sensorFormat === 'APS-C' ? 2.2 : 1}
              />
              <text x="60" y="17" textAnchor="middle" fontSize="8" fill="#5F6368" fontWeight="600">
                Full-Frame 1.0×
              </text>
              <text
                x="60"
                y="48"
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill={camera.sensorFormat === 'APS-C' ? '#174EA6' : '#137333'}
              >
                {camera.sensorFormat === 'APS-C' ? 'APS-C 1.5×' : 'ACTIVE FF'}
              </text>
              <text x="60" y="83" textAnchor="middle" fontSize="8" fill="#5F6368" className="font-mono-tech">
                {camera.sensorWidthMm}×{camera.sensorHeightMm}mm
              </text>
            </svg>

            <div className="text-[10.5px] text-center text-[#5F6368] leading-tight">
              IBIS:{' '}
              <span className="font-semibold text-[#1E8E3E]">
                {camera.ibisStops > 0 ? `${camera.ibisStops} stops` : 'None'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
