import React from 'react';
import type { CameraSettings, OpticalTelemetry, ScenarioSpec } from '../types/camera';
import { formatDistance } from '../utils/optics';
import { hapticSelection } from '../native/liveShootBridge';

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
    <div className="bg-white rounded-[22px] border border-[#E6E3DA] px-4 py-3 shadow-[0_2px_10px_rgba(20,20,19,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#3D7A5A]" />
          <span className="text-xs font-semibold text-[#141413]">
            Top-Down Depth of Field & Focus Plane
          </span>
          <span className="text-[11px] text-[#6F6D66] hidden sm:inline">
            (Tap any subject pin to focus)
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] font-mono-tech">
          <span className="px-2 py-0.5 rounded-full bg-[#EEF6F1] text-[#2D6146] font-medium">
            Sharp: {formatDistance(telemetry.dofNearM)} – {formatDistance(telemetry.dofFarM)}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#F3F1EA] text-[#5E5D59]">
            Hyperfocal: {formatDistance(telemetry.hyperfocalM)}
          </span>
        </div>
      </div>

      <div className="relative h-14 select-none">
        <div className="absolute left-2 right-2 top-6 h-3 rounded-full bg-[#F3F1EA] border border-[#E6E3DA]" />

        {/* Sage Green Sharp DoF Band */}
        <div
          className="absolute top-5 h-5 rounded-full bg-[#3D7A5A]/22 border border-[#3D7A5A]/60 transition-all duration-200"
          style={{
            left: `${nearPct}%`,
            width: `${Math.max(2, farPct - nearPct)}%`,
          }}
        />

        {/* Focus Plane Marker */}
        <div
          className="absolute top-3 bottom-3 w-0.5 transition-all duration-200 z-10"
          style={{
            left: `${focusPct}%`,
            backgroundColor: afWarning ? '#B94A3E' : '#D97757',
          }}
        >
          <div
            className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 rounded-full border-2 border-white shadow-sm"
            style={{ backgroundColor: afWarning ? '#B94A3E' : '#D97757' }}
            title={`Focus Plane: ${formatDistance(telemetry.actualFocusDistanceM)}`}
          />
        </div>

        {/* Camera Chip */}
        <div className="absolute left-0 top-3.5 flex flex-col items-center">
          <div className="w-6 h-6 rounded-lg bg-[#141413] text-[#FAF9F5] flex items-center justify-center text-[9px] font-bold shadow-xs">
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
              onClick={() => {
                void hapticSelection();
                onSelectFocusDistance(plane.distanceM);
              }}
              className="absolute top-0 -translate-x-1/2 group cursor-pointer z-20 focus:outline-none"
              style={{ left: `${pct}%` }}
              title={`Tap to focus on ${plane.label} (${formatDistance(plane.distanceM)})`}
            >
              <div
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap border transition-all shadow-xs ${
                  sharp
                    ? 'bg-[#EEF6F1] text-[#2D6146] border-[#6BC094]'
                    : 'bg-white text-[#6F6D66] border-[#D6D2C6] group-hover:border-[#D97757]'
                } ${activeTarget ? 'ring-2 ring-[#D97757]/35' : ''}`}
              >
                {plane.label.split(' ')[0]} · {sharp ? 'Sharp' : 'Blur'}
              </div>
              <div
                className={`w-2 h-2 rounded-full mx-auto mt-1 transition-transform group-hover:scale-125 ${
                  sharp ? 'bg-[#3D7A5A]' : 'bg-[#A8A399]'
                }`}
              />
            </button>
          );
        })}

        <div className="absolute left-0 right-0 bottom-0 flex justify-between text-[9.5px] font-mono-tech text-[#6F6D66] pointer-events-none">
          {ticks.map((t) => (
            <span key={t} className="absolute -translate-x-1/2" style={{ left: `${distToPercent(t)}%` }}>
              {t >= 60 ? '∞' : `${t}m`}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
