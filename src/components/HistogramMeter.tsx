import React from 'react';
import type { OpticalTelemetry } from '../types/camera';

export interface HistogramData {
  r: number[];
  g: number[];
  b: number[];
  luma: number[];
}

interface HistogramMeterProps {
  histogram: HistogramData;
  telemetry: OpticalTelemetry;
}

function buildAreaPath(bins: number[], w: number, h: number): string {
  if (bins.length === 0) return '';
  const step = w / Math.max(1, bins.length - 1);
  let d = `M 0 ${h}`;
  for (let i = 0; i < bins.length; i++) {
    const x = i * step;
    const y = h - Math.min(1, bins[i]) * (h - 4);
    d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  d += ` L ${w} ${h} Z`;
  return d;
}

export const HistogramMeter: React.FC<HistogramMeterProps> = ({ histogram, telemetry }) => {
  const clampedEv = Math.max(-3, Math.min(3, telemetry.meterDisplayEV));
  const meterPct = ((clampedEv + 3) / 6) * 100;

  const isBalanced = Math.abs(telemetry.exposureDiffEV) <= 0.7;
  const isModerate = Math.abs(telemetry.exposureDiffEV) > 0.7 && Math.abs(telemetry.exposureDiffEV) <= 1.6;

  return (
    <div className="surface-panel rounded-[24px] p-4 flex flex-col gap-3.5">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[14px] font-semibold text-[#1A1917]">Exposure meter</h2>
          <span
            className={`text-[13px] tabular-nums font-semibold ${
              isBalanced ? 'text-[#27583E]' : isModerate ? 'text-[#8C5914]' : 'text-[#B5453A]'
            }`}
          >
            {telemetry.exposureDiffEV > 0 ? '+' : ''}
            {telemetry.exposureDiffEV.toFixed(1)} EV
          </span>
        </div>

        <div className="relative h-7 rounded-xl bg-[#F3F0E7] border border-[#E5E1D6] px-2.5 flex items-center">
          <div className="absolute left-[40%] right-[40%] top-1 bottom-1 rounded-md bg-[#387354]/18 border border-[#387354]/40" />
          <div className="w-full flex justify-between text-[11px] tabular-nums text-[#57554F] z-10 select-none">
            <span>-3</span>
            <span>-2</span>
            <span>-1</span>
            <span className="font-bold text-[#27583E]">0</span>
            <span>+1</span>
            <span>+2</span>
            <span>+3</span>
          </div>
          <div
            className="absolute top-0.5 bottom-0.5 w-1.5 rounded-full transition-[left,background-color] duration-150 z-20"
            style={{
              left: `calc(${meterPct}% - 3px)`,
              backgroundColor: isBalanced ? '#387354' : isModerate ? '#8C5914' : '#B5453A',
            }}
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-medium text-[#57554F]">Pixel histogram</span>
          <span
            className={`text-xs font-semibold tabular-nums ${
              telemetry.highlightClippingPct > 8
                ? 'text-[#B5453A]'
                : telemetry.shadowClippingPct > 10
                ? 'text-[#A34424]'
                : 'text-[#27583E]'
            }`}
          >
            {telemetry.highlightClippingPct > 8
              ? `Highlights clipped (${telemetry.highlightClippingPct}%)`
              : telemetry.shadowClippingPct > 10
              ? 'Shadows crushed'
              : 'Clean tonal range'}
          </span>
        </div>

        <div className="rounded-2xl bg-[#161513] p-2.5 border border-[#2C2A27]">
          <svg viewBox="0 0 240 60" className="w-full h-14 block">
            <line x1="60" y1="0" x2="60" y2="60" stroke="#36332F" strokeWidth="0.7" strokeDasharray="2 2" />
            <line x1="120" y1="0" x2="120" y2="60" stroke="#4D4A44" strokeWidth="0.9" strokeDasharray="2 2" />
            <line x1="180" y1="0" x2="180" y2="60" stroke="#36332F" strokeWidth="0.7" strokeDasharray="2 2" />

            <path d={buildAreaPath(histogram.b, 240, 60)} fill="#8FA8C8" fillOpacity="0.32" />
            <path d={buildAreaPath(histogram.g, 240, 60)} fill="#6BC094" fillOpacity="0.34" />
            <path d={buildAreaPath(histogram.r, 240, 60)} fill="#D97757" fillOpacity="0.34" />
            <path d={buildAreaPath(histogram.luma, 240, 60)} fill="#FAF9F5" fillOpacity="0.28" stroke="#FAF9F5" strokeWidth="1.2" />
          </svg>
          <div className="flex justify-between text-[11px] text-[#B8B4AA] mt-1">
            <span>Blacks</span>
            <span>Midtones</span>
            <span>Highlights</span>
          </div>
        </div>
      </div>
    </div>
  );
};
