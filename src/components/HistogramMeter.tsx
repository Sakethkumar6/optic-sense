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
    <div className="bg-white rounded-2xl border border-[#E0E6EF] p-3.5 shadow-[0_1px_6px_rgba(26,115,232,0.04)] flex flex-col gap-3">
      {/* Live Light Meter Bar */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-semibold text-[#202124]">Live Light Meter</span>
          <span
            className={`text-xs font-mono-tech font-bold px-2 py-0.5 rounded-full ${
              isBalanced
                ? 'bg-[#E6F4EA] text-[#137333]'
                : isModerate
                ? 'bg-[#FEF7E0] text-[#B06000]'
                : 'bg-[#FCE8E6] text-[#C5221F]'
            }`}
          >
            {telemetry.exposureDiffEV > 0 ? '+' : ''}
            {telemetry.exposureDiffEV.toFixed(1)} EV
          </span>
        </div>

        <div className="relative h-7 rounded-lg bg-[#F1F5FB] border border-[#DCE6F5] px-2 flex items-center">
          {/* Center optimal green band */}
          <div className="absolute left-[40%] right-[40%] top-1 bottom-1 rounded bg-[#34A853]/18 border border-[#34A853]/40" />
          {/* Ticks */}
          <div className="w-full flex justify-between text-[9.5px] font-mono-tech text-[#5F6368] z-10 select-none">
            <span>-3</span>
            <span>-2</span>
            <span>-1</span>
            <span className="font-bold text-[#137333]">0</span>
            <span>+1</span>
            <span>+2</span>
            <span>+3</span>
          </div>
          {/* Live needle */}
          <div
            className="absolute top-0.5 bottom-0.5 w-1.5 rounded-full transition-all duration-150 z-20"
            style={{
              left: `calc(${meterPct}% - 3px)`,
              backgroundColor: isBalanced ? '#1E8E3E' : isModerate ? '#F9AB00' : '#D93025',
            }}
          />
        </div>
      </div>

      {/* Real-Time RGB + Luminance Histogram */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] font-semibold text-[#5F6368]">Live Pixel Histogram</span>
          <div className="flex items-center gap-2 text-[10px] font-mono-tech">
            {telemetry.shadowClippingPct > 10 && (
              <span className="text-[#1A73E8] font-semibold">Shadows Crushed</span>
            )}
            {telemetry.highlightClippingPct > 8 && (
              <span className="text-[#D93025] font-semibold">
                Clip {telemetry.highlightClippingPct}%
              </span>
            )}
            {telemetry.shadowClippingPct <= 10 && telemetry.highlightClippingPct <= 8 && (
              <span className="text-[#1E8E3E] font-medium">Clean Range</span>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-[#0F172A] p-2 border border-[#1E293B]">
          <svg viewBox="0 0 240 62" className="w-full h-14 block">
            {/* Quarter-zone gridlines */}
            <line x1="60" y1="0" x2="60" y2="62" stroke="#334155" strokeWidth="0.7" strokeDasharray="2 2" />
            <line x1="120" y1="0" x2="120" y2="62" stroke="#475569" strokeWidth="0.9" strokeDasharray="2 2" />
            <line x1="180" y1="0" x2="180" y2="62" stroke="#334155" strokeWidth="0.7" strokeDasharray="2 2" />

            {/* RGB Channels */}
            <path d={buildAreaPath(histogram.b, 240, 62)} fill="#4285F4" fillOpacity="0.38" />
            <path d={buildAreaPath(histogram.g, 240, 62)} fill="#34A853" fillOpacity="0.38" />
            <path d={buildAreaPath(histogram.r, 240, 62)} fill="#EA4335" fillOpacity="0.22" />
            {/* Luminance top stroke */}
            <path d={buildAreaPath(histogram.luma, 240, 62)} fill="#E2E8F0" fillOpacity="0.32" stroke="#FFFFFF" strokeWidth="1.2" />
          </svg>
          <div className="flex justify-between text-[9px] font-mono-tech text-[#94A3B8] mt-1">
            <span>Blacks</span>
            <span>Midtones</span>
            <span>Highlights</span>
          </div>
        </div>
      </div>
    </div>
  );
};
