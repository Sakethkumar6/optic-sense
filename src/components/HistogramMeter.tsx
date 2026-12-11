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
    <div className="bg-white rounded-[22px] border border-[#E6E3DA] p-3.5 shadow-[0_2px_10px_rgba(20,20,19,0.04)] flex flex-col gap-3">
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-semibold text-[#141413]">Live Light Meter</span>
          <span
            className={`text-xs font-mono-tech font-bold px-2.5 py-0.5 rounded-full ${
              isBalanced
                ? 'bg-[#EEF6F1] text-[#2D6146]'
                : isModerate
                ? 'bg-[#FDF6EC] text-[#9A641A]'
                : 'bg-[#FBF0EE] text-[#B94A3E]'
            }`}
          >
            {telemetry.exposureDiffEV > 0 ? '+' : ''}
            {telemetry.exposureDiffEV.toFixed(1)} EV
          </span>
        </div>

        <div className="relative h-7 rounded-xl bg-[#F3F1EA] border border-[#E6E3DA] px-2.5 flex items-center">
          <div className="absolute left-[40%] right-[40%] top-1 bottom-1 rounded-md bg-[#3D7A5A]/18 border border-[#3D7A5A]/40" />
          <div className="w-full flex justify-between text-[9.5px] font-mono-tech text-[#6F6D66] z-10 select-none">
            <span>-3</span>
            <span>-2</span>
            <span>-1</span>
            <span className="font-bold text-[#2D6146]">0</span>
            <span>+1</span>
            <span>+2</span>
            <span>+3</span>
          </div>
          <div
            className="absolute top-0.5 bottom-0.5 w-1.5 rounded-full transition-all duration-150 z-20"
            style={{
              left: `calc(${meterPct}% - 3px)`,
              backgroundColor: isBalanced ? '#3D7A5A' : isModerate ? '#B87D28' : '#B94A3E',
            }}
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] font-semibold text-[#6F6D66]">Live Pixel Histogram</span>
          <div className="flex items-center gap-2 text-[10px] font-mono-tech">
            {telemetry.shadowClippingPct > 10 && (
              <span className="text-[#B85636] font-semibold">Shadows Crushed</span>
            )}
            {telemetry.highlightClippingPct > 8 && (
              <span className="text-[#B94A3E] font-semibold">Clip {telemetry.highlightClippingPct}%</span>
            )}
            {telemetry.shadowClippingPct <= 10 && telemetry.highlightClippingPct <= 8 && (
              <span className="text-[#3D7A5A] font-medium">Clean Range</span>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-[#161513] p-2.5 border border-[#2C2A27]">
          <svg viewBox="0 0 240 62" className="w-full h-14 block">
            <line x1="60" y1="0" x2="60" y2="62" stroke="#36332F" strokeWidth="0.7" strokeDasharray="2 2" />
            <line x1="120" y1="0" x2="120" y2="62" stroke="#4D4A44" strokeWidth="0.9" strokeDasharray="2 2" />
            <line x1="180" y1="0" x2="180" y2="62" stroke="#36332F" strokeWidth="0.7" strokeDasharray="2 2" />

            <path d={buildAreaPath(histogram.b, 240, 62)} fill="#8FA8C8" fillOpacity="0.32" />
            <path d={buildAreaPath(histogram.g, 240, 62)} fill="#6BC094" fillOpacity="0.34" />
            <path d={buildAreaPath(histogram.r, 240, 62)} fill="#D97757" fillOpacity="0.34" />
            <path d={buildAreaPath(histogram.luma, 240, 62)} fill="#FAF9F5" fillOpacity="0.28" stroke="#FAF9F5" strokeWidth="1.2" />
          </svg>
          <div className="flex justify-between text-[9px] font-mono-tech text-[#A6A298] mt-1">
            <span>Blacks</span>
            <span>Midtones</span>
            <span>Highlights</span>
          </div>
        </div>
      </div>
    </div>
  );
};
