import React from 'react';
import type { CameraSettings, OpticalTelemetry, ScenarioSpec } from '../types/camera';
import { formatDistance } from '../utils/optics';

interface DepthOfFieldRulerProps {
  scenario: ScenarioSpec;
  settings: CameraSettings;
  telemetry: OpticalTelemetry;
  onSelectFocusDistance: (distanceM: number) => void;
}

const MAX_LOG_M = 60;

function distToPercent(m: number): number {
  if (!Number.isFinite(m) || m >= MAX_LOG_M) return 96;
  const clamped = Math.max(0.8, Math.min(MAX_LOG_M, m));
  const norm = (Math.log10(clamped) - Math.log10(0.8)) / (Math.log10(MAX_LOG_M) - Math.log10(0.8));
  return 6 + norm * 90;
}

export const DepthOfFieldRuler: React.FC<DepthOfFieldRulerProps> = ({
  scenario,
  settings,
  telemetry,
  onSelectFocusDistance,
}) => {
  const nearPct = distToPercent(telemetry.dofNearM);
  const farPct = distToPercent(telemetry.dofFarM);
  const focusPct = distToPercent(telemetry.actualFocusDistanceM);

  const afWarning =
    telemetry.afStatus === 'hunting-dark' ||
    telemetry.afStatus === 'distracted-rain' ||
    telemetry.afStatus === 'lagging-af-s';

  const ticks = [1, 2, 4, 8, 16, 32, 60];

  return (
    <div className="bg-white rounded-2xl border border-[#E0E6EF] px-4 py-3 shadow-[0_1px_6px_rgba(26,115,232,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#1E8E3E]" />
          <span className="text-xs font-semibold text-[#202124]">
            Top-Down Depth of Field & Focus Plane
          </span>
          <span className="text-[11px] text-[#5F6368] hidden sm:inline">
            (Click any subject pin to focus there)
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono-tech">
          <span className="px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333] font-medium">
            Sharp: {formatDistance(telemetry.dofNearM)} – {formatDistance(telemetry.dofFarM)}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#F1F5FB] text-[#5F6368]">
            Hyperfocal: {formatDistance(telemetry.hyperfocalM)}
          </span>
        </div>
      </div>

      {/* Interactive Distance Track */}
      <div className="relative h-14 select-none">
        {/* Base Rail */}
        <div className="absolute left-2 right-2 top-6 h-3 rounded-full bg-[#EEF3FA] border border-[#DCE6F5]" />

        {/* Google Green Sharp DoF Band */}
        <div
          className="absolute top-5 h-5 rounded-full bg-[#34A853]/25 border border-[#1E8E3E]/65 transition-all duration-200"
          style={{
            left: `${nearPct}%`,
            width: `${Math.max(2, farPct - nearPct)}%`,
          }}
        />

        {/* Actual Focus Plane Marker */}
        <div
          className="absolute top-3 bottom-3 w-0.5 transition-all duration-200 z-10"
          style={{
            left: `${focusPct}%`,
            backgroundColor: afWarning ? '#D93025' : '#1A73E8',
          }}
        >
          <div
            className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 rounded-full border-2 border-white shadow-sm"
            style={{ backgroundColor: afWarning ? '#D93025' : '#1A73E8' }}
            title={`Focus Plane: ${formatDistance(telemetry.actualFocusDistanceM)}`}
          />
        </div>

        {/* Camera Icon at Left */}
        <div className="absolute left-0 top-3.5 flex flex-col items-center">
          <div className="w-6 h-6 rounded-md bg-[#202124] text-white flex items-center justify-center text-[9px] font-bold shadow-sm">
            CAM
          </div>
        </div>

        {/* Subject Depth Pins */}
        {scenario.subjectPlanes.map((plane) => {
          const pct = distToPercent(plane.distanceM);
          const sharp = telemetry.planeSharpness[plane.id]?.isSharp ?? false;
          const activeTarget = Math.abs(settings.focusDistanceM - plane.distanceM) < 0.7;
          return (
            <button
              key={plane.id}
              type="button"
              onClick={() => onSelectFocusDistance(plane.distanceM)}
              className="absolute top-0 -translate-x-1/2 group cursor-pointer z-20 focus:outline-none"
              style={{ left: `${pct}%` }}
              title={`Click to focus on ${plane.label} (${formatDistance(plane.distanceM)})`}
            >
              <div
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap border transition-all shadow-xs ${
                  sharp
                    ? 'bg-[#E6F4EA] text-[#137333] border-[#34A853]'
                    : 'bg-white text-[#5F6368] border-[#CBD5E1] group-hover:border-[#1A73E8]'
                } ${activeTarget ? 'ring-2 ring-[#1A73E8]/35' : ''}`}
              >
                {plane.label.split(' ')[0]} · {sharp ? 'Sharp' : 'Blur'}
              </div>
              <div
                className={`w-2 h-2 rounded-full mx-auto mt-1 transition-transform group-hover:scale-125 ${
                  sharp ? 'bg-[#1E8E3E]' : 'bg-[#94A3B8]'
                }`}
              />
            </button>
          );
        })}

        {/* Bottom Distance Scale Ticks */}
        <div className="absolute left-0 right-0 bottom-0 flex justify-between text-[9.5px] font-mono-tech text-[#5F6368] pointer-events-none">
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute -translate-x-1/2"
              style={{ left: `${distToPercent(t)}%` }}
            >
              {t >= 60 ? '∞' : `${t}m`}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
