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
    <div className="surface-panel rounded-[24px] px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h2 className="text-[14px] font-semibold text-[#1A1917]">Depth of field & focus plane</h2>
          <p className="text-xs text-[#57554F]">Tap any subject pin to focus directly on that distance</p>
        </div>

        <div className="text-xs tabular-nums text-[#57554F]">
          Sharp{' '}
          <strong className="text-[#27583E]">
            {formatDistance(telemetry.dofNearM)} – {formatDistance(telemetry.dofFarM)}
          </strong>{' '}
          · Hyperfocal {formatDistance(telemetry.hyperfocalM)}
        </div>
      </div>

      <div className="relative h-14 select-none">
        <div className="absolute left-2 right-2 top-6 h-3 rounded-full bg-[#EFEBE1] border border-[#E5E1D6]" />

        <div
          className="absolute top-5 h-5 rounded-full bg-[#387354]/20 border border-[#387354]/60 transition-[left,width] duration-150"
          style={{
            left: `${nearPct}%`,
            width: `${Math.max(2, farPct - nearPct)}%`,
          }}
        />

        <div
          className="absolute top-3 bottom-3 w-0.5 transition-[left] duration-150 z-10"
          style={{
            left: `${focusPct}%`,
            backgroundColor: afWarning ? '#B5453A' : '#D97757',
          }}
        >
          <div
            className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 rounded-full border-2 border-white shadow-sm"
            style={{ backgroundColor: afWarning ? '#B5453A' : '#D97757' }}
            title={`Focus Plane: ${formatDistance(telemetry.actualFocusDistanceM)}`}
          />
        </div>

        <div className="absolute left-0 top-3.5">
          <div className="w-6 h-6 rounded-lg bg-[#1A1917] text-[#F7F5EE] flex items-center justify-center text-[9px] font-bold">
            CAM
          </div>
        </div>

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
              className="absolute top-0 -translate-x-1/2 group cursor-pointer z-20 focus:outline-none ios-press"
              style={{ left: `${pct}%` }}
              title={`Tap to focus on ${plane.label} (${formatDistance(plane.distanceM)})`}
            >
              <div
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap border ${
                  sharp
                    ? 'bg-[#ECF5F0] text-[#27583E] border-[#8EC6A6]'
                    : 'bg-white text-[#57554F] border-[#D5CFC1] group-hover:border-[#D97757]'
                } ${activeTarget ? 'ring-2 ring-[#D97757]/30' : ''}`}
              >
                {plane.label.split(' ')[0]} · {sharp ? 'Sharp' : 'Blur'}
              </div>
              <div
                className={`w-2 h-2 rounded-full mx-auto mt-1 ${
                  sharp ? 'bg-[#387354]' : 'bg-[#A6A095]'
                }`}
              />
            </button>
          );
        })}

        <div className="absolute left-0 right-0 bottom-0 flex justify-between text-[11px] tabular-nums text-[#57554F] pointer-events-none">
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
