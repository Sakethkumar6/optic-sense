import React, { useState } from 'react';
import { SONY_CAMERAS } from '../data/sonyCameras';
import type { SonyCameraSpec } from '../types/camera';
import { Camera, Check, Cpu, Shield, Sparkles, Zap } from 'lucide-react';

interface SonySpecsViewProps {
  selectedCamera: SonyCameraSpec;
  onSelectCamera: (camera: SonyCameraSpec) => void;
  onJumpToLab: () => void;
}

export const SonySpecsView: React.FC<SonySpecsViewProps> = ({
  selectedCamera,
  onSelectCamera,
  onJumpToLab,
}) => {
  const [compareId, setCompareId] = useState<string>(
    selectedCamera.id === 'a7-iv' ? 'a9-iii' : 'a7-iv'
  );

  const compareCamera =
    SONY_CAMERAS.find((c) => c.id === compareId) ?? SONY_CAMERAS[5];

  const metrics = [
    {
      label: 'Resolution',
      unit: 'MP',
      a: selectedCamera.megapixels,
      b: compareCamera.megapixels,
      max: 61,
    },
    {
      label: 'IBIS Stabilization',
      unit: 'stops',
      a: selectedCamera.ibisStops,
      b: compareCamera.ibisStops,
      max: 8.5,
    },
    {
      label: 'AF Phase Points',
      unit: 'pts',
      a: selectedCamera.afPoints,
      b: compareCamera.afPoints,
      max: 759,
    },
    {
      label: 'Continuous Burst',
      unit: 'fps',
      a: selectedCamera.maxBurstFps,
      b: compareCamera.maxBurstFps,
      max: 120,
    },
    {
      label: 'Dynamic Range',
      unit: 'EV',
      a: selectedCamera.dynamicRangeStops,
      b: compareCamera.dynamicRangeStops,
      max: 15.5,
    },
  ];

  // Physical sensor SVG scale: 1mm = 4.6px
  const scaleMm = 4.6;

  return (
    <div className="space-y-5">
      {/* Interactive Side-by-Side Visual Comparator */}
      <div className="bg-white rounded-2xl border border-[#E0E6EF] shadow-[0_2px_12px_rgba(26,115,232,0.06)] overflow-hidden">
        <div className="px-5 py-4 bg-[#F8FAFD] border-b border-[#E0E6EF] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E8F0FE] text-[#174EA6] text-xs font-semibold mb-1">
              <Camera className="w-3.5 h-3.5" />
              Sony E-Mount Interactive Spec Lab
            </div>
            <h1 className="text-xl font-bold text-[#202124]">
              Compare Sensor Size, IBIS, AI AF & Shutter Physics
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#5F6368]">Compare {selectedCamera.shortName} vs:</span>
            <select
              aria-label="Compare against Sony camera"
              value={compareCamera.id}
              onChange={(e) => setCompareId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#C7D7EE] text-xs font-bold text-[#202124] focus:outline-none focus:border-[#1A73E8] cursor-pointer"
            >
              {SONY_CAMERAS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.sensorFormat} · {c.megapixels}MP)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: Scaled Visual Sensor Overlay SVG */}
          <div className="lg:col-span-5 bg-[#F8FAFD] rounded-2xl border border-[#DCE6F5] p-4 flex flex-col items-center">
            <div className="w-full flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-[#202124]">True-Scale Sensor Overlay</span>
              <span className="text-[11px] font-mono-tech text-[#5F6368]">E-Mount Image Circle</span>
            </div>

            <svg viewBox="0 0 260 190" className="w-full max-w-[290px] h-auto">
              {/* Lens E-Mount Image Circle */}
              <circle
                cx="130"
                cy="95"
                r="88"
                fill="#E8F0FE"
                fillOpacity="0.55"
                stroke="#AECBFA"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />

              {/* Compare Camera Sensor Box (Green) */}
              <rect
                x={130 - (compareCamera.sensorWidthMm * scaleMm) / 2}
                y={95 - (compareCamera.sensorHeightMm * scaleMm) / 2}
                width={compareCamera.sensorWidthMm * scaleMm}
                height={compareCamera.sensorHeightMm * scaleMm}
                rx="4"
                fill="#34A853"
                fillOpacity="0.18"
                stroke="#1E8E3E"
                strokeWidth="2.2"
              />

              {/* Selected Active Camera Sensor Box (Google Blue) */}
              <rect
                x={130 - (selectedCamera.sensorWidthMm * scaleMm) / 2}
                y={95 - (selectedCamera.sensorHeightMm * scaleMm) / 2}
                width={selectedCamera.sensorWidthMm * scaleMm}
                height={selectedCamera.sensorHeightMm * scaleMm}
                rx="4"
                fill="#1A73E8"
                fillOpacity="0.22"
                stroke="#1A73E8"
                strokeWidth="2.5"
              />

              {/* Labels */}
              <text x="130" y="25" textAnchor="middle" fontSize="10" fontWeight="700" fill="#137333">
                {compareCamera.shortName}: {compareCamera.sensorWidthMm}×{compareCamera.sensorHeightMm}mm ({compareCamera.cropFactor}×)
              </text>
              <text x="130" y="99" textAnchor="middle" fontSize="11" fontWeight="800" fill="#174EA6">
                {selectedCamera.shortName} ({selectedCamera.sensorFormat})
              </text>
              <text x="130" y="176" textAnchor="middle" fontSize="9.5" fill="#5F6368" fontWeight="600">
                50mm lens = {Math.round(50 * selectedCamera.cropFactor)}mm on {selectedCamera.shortName} vs{' '}
                {Math.round(50 * compareCamera.cropFactor)}mm on {compareCamera.shortName}
              </text>
            </svg>

            <div className="mt-2 grid grid-cols-2 gap-2 w-full text-center text-[11px]">
              <div className="p-2 rounded-xl bg-[#E8F0FE] text-[#174EA6] font-semibold">
                {selectedCamera.name}
                <div className="font-mono-tech text-[10px] font-normal mt-0.5">
                  Dual ISO {selectedCamera.dualBaseIso[0]} / {selectedCamera.dualBaseIso[1]}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-[#E6F4EA] text-[#137333] font-semibold">
                {compareCamera.name}
                <div className="font-mono-tech text-[10px] font-normal mt-0.5">
                  Dual ISO {compareCamera.dualBaseIso[0]} / {compareCamera.dualBaseIso[1]}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Metric Comparison Bars */}
          <div className="lg:col-span-7 space-y-3.5">
            {metrics.map((m) => (
              <div key={m.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-[#202124]">{m.label}</span>
                  <span className="font-mono-tech text-[11px]">
                    <span className="text-[#1A73E8] font-bold">
                      {m.a} {m.unit}
                    </span>
                    <span className="text-[#94A3B8] mx-1.5">vs</span>
                    <span className="text-[#1E8E3E] font-bold">
                      {m.b} {m.unit}
                    </span>
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="h-2 rounded-full bg-[#EEF3FA] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1A73E8] transition-all duration-300"
                      style={{ width: `${Math.max(4, (m.a / m.max) * 100)}%` }}
                    />
                  </div>
                  <div className="h-2 rounded-full bg-[#EEF3FA] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#34A853] transition-all duration-300"
                      style={{ width: `${Math.max(4, (m.b / m.max) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}

            {/* Special Capabilities Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
              <div className="p-2.5 rounded-xl bg-[#F8FAFD] border border-[#E3EAF4]">
                <div className="text-[10px] text-[#5F6368] font-semibold">Readout / Rolling</div>
                <div className="text-xs font-mono-tech font-bold text-[#1A73E8] mt-0.5">
                  {selectedCamera.hasGlobalShutter ? '0ms Global' : `${selectedCamera.rollingShutterMs}ms`}
                </div>
                <div className="text-[10px] font-mono-tech text-[#1E8E3E]">
                  vs {compareCamera.hasGlobalShutter ? '0ms Global' : `${compareCamera.rollingShutterMs}ms`}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F8FAFD] border border-[#E3EAF4]">
                <div className="text-[10px] text-[#5F6368] font-semibold">Low-Light AF Limit</div>
                <div className="text-xs font-mono-tech font-bold text-[#1A73E8] mt-0.5">
                  {selectedCamera.lowLightEvLimit} EV
                </div>
                <div className="text-[10px] font-mono-tech text-[#1E8E3E]">
                  vs {compareCamera.lowLightEvLimit} EV
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F8FAFD] border border-[#E3EAF4]">
                <div className="text-[10px] text-[#5F6368] font-semibold">Max E-Shutter</div>
                <div className="text-xs font-mono-tech font-bold text-[#1A73E8] mt-0.5">
                  1/{selectedCamera.maxElecShutterDenom.toLocaleString()}s
                </div>
                <div className="text-[10px] font-mono-tech text-[#1E8E3E]">
                  vs 1/{compareCamera.maxElecShutterDenom.toLocaleString()}s
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F8FAFD] border border-[#E3EAF4]">
                <div className="text-[10px] text-[#5F6368] font-semibold">Body Weight</div>
                <div className="text-xs font-mono-tech font-bold text-[#1A73E8] mt-0.5">
                  {selectedCamera.weightGrams}g
                </div>
                <div className="text-[10px] font-mono-tech text-[#1E8E3E]">
                  vs {compareCamera.weightGrams}g
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full Sony Collection Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {SONY_CAMERAS.map((cam) => {
          const active = cam.id === selectedCamera.id;
          return (
            <div
              key={cam.id}
              className={`bg-white rounded-2xl border p-4 transition-all flex flex-col justify-between ${
                active
                  ? 'border-[#1A73E8] ring-2 ring-[#1A73E8]/15 shadow-[0_6px_22px_rgba(26,115,232,0.1)]'
                  : 'border-[#E0E6EF] hover:border-[#AECBFA]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-base font-bold text-[#202124]">{cam.name}</h3>
                      {cam.isUserCamera && (
                        <span className="px-2 py-0.5 rounded-full bg-[#1A73E8] text-white text-[10px] font-bold">
                          Your Camera
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5F6368] mt-0.5">{cam.tagline}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10.5px] font-mono-tech font-bold shrink-0 ${
                      cam.sensorFormat === 'APS-C'
                        ? 'bg-[#E8F0FE] text-[#174EA6]'
                        : 'bg-[#E6F4EA] text-[#137333]'
                    }`}
                  >
                    {cam.sensorFormat}
                  </span>
                </div>

                {/* Quick Spec Grid */}
                <div className="grid grid-cols-3 gap-2 my-3 font-mono-tech text-center">
                  <div className="p-2 rounded-xl bg-[#F8FAFD] border border-[#EEF3FA]">
                    <div className="text-[9.5px] text-[#5F6368]">SENSOR</div>
                    <div className="text-xs font-bold text-[#202124]">{cam.megapixels}MP</div>
                  </div>
                  <div className="p-2 rounded-xl bg-[#F8FAFD] border border-[#EEF3FA]">
                    <div className="text-[9.5px] text-[#5F6368]">IBIS</div>
                    <div className="text-xs font-bold text-[#1E8E3E]">
                      {cam.ibisStops > 0 ? `${cam.ibisStops} Stops` : 'None'}
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-[#F8FAFD] border border-[#EEF3FA]">
                    <div className="text-[9.5px] text-[#5F6368]">BURST</div>
                    <div className="text-xs font-bold text-[#1A73E8]">{cam.maxBurstFps} fps</div>
                  </div>
                </div>

                {/* Feature Chips */}
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {cam.hasAIChip && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E8F0FE] text-[#174EA6] text-[10px] font-semibold">
                      <Cpu className="w-3 h-3" /> AI Subject Chip
                    </span>
                  )}
                  {cam.hasGlobalShutter && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333] text-[10px] font-semibold">
                      <Zap className="w-3 h-3" /> Global Shutter
                    </span>
                  )}
                  {cam.weatherSealed && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F1F5FB] text-[#5F6368] text-[10px] font-semibold">
                      <Shield className="w-3 h-3" /> Weather Sealed
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F1F5FB] text-[#5F6368] text-[10px] font-mono-tech">
                    ISO {cam.nativeIsoMin}–{cam.nativeIsoMax.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[#EEF3FA]">
                <button
                  type="button"
                  onClick={() => {
                    onSelectCamera(cam);
                    onJumpToLab();
                  }}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-[#1E8E3E] text-white'
                      : 'bg-[#1A73E8] hover:bg-[#1557B0] text-white'
                  }`}
                >
                  {active ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Active · Open Lab
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" /> Simulate {cam.shortName}
                    </>
                  )}
                </button>
                {compareCamera.id !== cam.id && (
                  <button
                    type="button"
                    onClick={() => setCompareId(cam.id)}
                    className="py-2 px-2.5 rounded-xl bg-[#F8FAFD] hover:bg-[#E8F0FE] text-[#174EA6] border border-[#DCE6F5] text-xs font-semibold cursor-pointer"
                  >
                    Compare
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
