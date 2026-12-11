import React, { useState } from 'react';
import { SONY_CAMERAS } from '../data/sonyCameras';
import type { SonyCameraSpec } from '../types/camera';
import { hapticSelection } from '../native/liveShootBridge';
import { Check } from 'lucide-react';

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

  const compareCamera = SONY_CAMERAS.find((c) => c.id === compareId) ?? SONY_CAMERAS[5];

  const metrics = [
    { label: 'Resolution', unit: 'MP', a: selectedCamera.megapixels, b: compareCamera.megapixels, max: 61 },
    { label: 'IBIS stabilization', unit: 'stops', a: selectedCamera.ibisStops, b: compareCamera.ibisStops, max: 8.5 },
    { label: 'Phase-detect AF points', unit: 'pts', a: selectedCamera.afPoints, b: compareCamera.afPoints, max: 759 },
    { label: 'Continuous burst', unit: 'fps', a: selectedCamera.maxBurstFps, b: compareCamera.maxBurstFps, max: 120 },
    { label: 'Dynamic range', unit: 'EV', a: selectedCamera.dynamicRangeStops, b: compareCamera.dynamicRangeStops, max: 15.5 },
  ];

  const scaleMm = 4.6;

  return (
    <div className="space-y-5">
      {/* Direct Typographic Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#1A1917]">
            Sony E-Mount camera specs
          </h1>
          <p className="text-sm text-[#57554F] mt-1">
            Compare sensor area, crop factor, IBIS stops, autofocus and shutter readout side by side.
          </p>
        </div>

        <label className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-medium text-[#57554F]">Compare {selectedCamera.shortName} with</span>
          <select
            aria-label="Compare against Sony camera"
            value={compareCamera.id}
            onChange={(e) => {
              void hapticSelection();
              setCompareId(e.target.value);
            }}
            className="px-3.5 py-1.5 rounded-full bg-white border border-[#D5CFC1] text-[13px] font-semibold text-[#1A1917] focus:outline-none focus:border-[#D97757] cursor-pointer"
          >
            {SONY_CAMERAS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.sensorFormat} · {c.megapixels}MP)
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Unified Side-by-Side Comparison Panel (Zero Nested Card Cages) */}
      <div className="surface-panel rounded-[24px] p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-5 rounded-2xl bg-[#F7F5EE] border border-[#E5E1D6] p-4 flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-2 text-xs">
            <span className="font-semibold text-[#1A1917]">True-scale sensor overlay</span>
            <span className="text-[#57554F]">E-Mount image circle</span>
          </div>

          <svg viewBox="0 0 260 190" className="w-full max-w-[290px] h-auto">
            <circle
              cx="130"
              cy="95"
              r="88"
              fill="#EFEBE1"
              stroke="#D5CFC1"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <rect
              x={130 - (compareCamera.sensorWidthMm * scaleMm) / 2}
              y={95 - (compareCamera.sensorHeightMm * scaleMm) / 2}
              width={compareCamera.sensorWidthMm * scaleMm}
              height={compareCamera.sensorHeightMm * scaleMm}
              rx="4"
              fill="#387354"
              fillOpacity="0.16"
              stroke="#387354"
              strokeWidth="2.2"
            />
            <rect
              x={130 - (selectedCamera.sensorWidthMm * scaleMm) / 2}
              y={95 - (selectedCamera.sensorHeightMm * scaleMm) / 2}
              width={selectedCamera.sensorWidthMm * scaleMm}
              height={selectedCamera.sensorHeightMm * scaleMm}
              rx="4"
              fill="#D97757"
              fillOpacity="0.22"
              stroke="#D97757"
              strokeWidth="2.5"
            />
            <text x="130" y="25" textAnchor="middle" fontSize="10" fontWeight="600" fill="#27583E">
              {compareCamera.shortName}: {compareCamera.sensorWidthMm}×{compareCamera.sensorHeightMm}mm ({compareCamera.cropFactor}×)
            </text>
            <text x="130" y="99" textAnchor="middle" fontSize="11" fontWeight="700" fill="#A34424">
              {selectedCamera.shortName} ({selectedCamera.sensorFormat})
            </text>
            <text x="130" y="176" textAnchor="middle" fontSize="9.5" fill="#57554F" fontWeight="500">
              50mm lens = {Math.round(50 * selectedCamera.cropFactor)}mm on {selectedCamera.shortName} vs{' '}
              {Math.round(50 * compareCamera.cropFactor)}mm on {compareCamera.shortName}
            </text>
          </svg>

          <div className="mt-3 pt-3 border-t border-[#E5E1D6] grid grid-cols-2 gap-3 w-full text-xs tabular-nums">
            <div>
              <div className="font-semibold text-[#A34424]">{selectedCamera.name}</div>
              <div className="text-[#57554F]">
                Dual ISO {selectedCamera.dualBaseIso[0]} / {selectedCamera.dualBaseIso[1]}
              </div>
            </div>
            <div className="text-right">
              <div className="font-semibold text-[#27583E]">{compareCamera.name}</div>
              <div className="text-[#57554F]">
                Dual ISO {compareCamera.dualBaseIso[0]} / {compareCamera.dualBaseIso[1]}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="space-y-3">
            {metrics.map((m) => (
              <div key={m.label} className="space-y-1">
                <div className="flex justify-between text-[13px]">
                  <span className="font-medium text-[#1A1917]">{m.label}</span>
                  <span className="tabular-nums">
                    <span className="text-[#A34424] font-semibold">
                      {m.a} {m.unit}
                    </span>
                    <span className="text-[#8E8A80] mx-1.5">vs</span>
                    <span className="text-[#27583E] font-semibold">
                      {m.b} {m.unit}
                    </span>
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="h-2 rounded-full bg-[#EFEBE1] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#D97757] transition-[width] duration-250"
                      style={{ width: `${Math.max(4, (m.a / m.max) * 100)}%` }}
                    />
                  </div>
                  <div className="h-2 rounded-full bg-[#EFEBE1] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#387354] transition-[width] duration-250"
                      style={{ width: `${Math.max(4, (m.b / m.max) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[#E5E1D6] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
            <div>
              <div className="text-[#57554F]">Shutter readout</div>
              <div className="font-semibold text-[#A34424] mt-0.5">
                {selectedCamera.hasGlobalShutter ? '0ms global' : `${selectedCamera.rollingShutterMs}ms`}
              </div>
              <div className="text-[#27583E]">
                vs {compareCamera.hasGlobalShutter ? '0ms global' : `${compareCamera.rollingShutterMs}ms`}
              </div>
            </div>
            <div>
              <div className="text-[#57554F]">Low-light AF</div>
              <div className="font-semibold text-[#A34424] mt-0.5">{selectedCamera.lowLightEvLimit} EV</div>
              <div className="text-[#27583E]">vs {compareCamera.lowLightEvLimit} EV</div>
            </div>
            <div>
              <div className="text-[#57554F]">Max e-shutter</div>
              <div className="font-semibold text-[#A34424] mt-0.5">
                1/{selectedCamera.maxElecShutterDenom.toLocaleString()}s
              </div>
              <div className="text-[#27583E]">
                vs 1/{compareCamera.maxElecShutterDenom.toLocaleString()}s
              </div>
            </div>
            <div>
              <div className="text-[#57554F]">Body weight</div>
              <div className="font-semibold text-[#A34424] mt-0.5">{selectedCamera.weightGrams}g</div>
              <div className="text-[#27583E]">vs {compareCamera.weightGrams}g</div>
            </div>
          </div>
        </div>
      </div>

      {/* 10 Sony Camera Directory Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {SONY_CAMERAS.map((cam) => {
          const active = cam.id === selectedCamera.id;
          return (
            <article
              key={cam.id}
              className={`surface-panel rounded-[22px] p-5 flex flex-col justify-between gap-4 ${
                active ? 'border-[#D97757] ring-1 ring-[#D97757]/25' : ''
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-serif-display text-lg font-semibold text-[#1A1917]">
                      {cam.name}
                    </h2>
                    <p className="text-xs text-[#57554F] mt-0.5">{cam.tagline}</p>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      cam.sensorFormat === 'APS-C' ? 'text-[#A34424]' : 'text-[#27583E]'
                    }`}
                  >
                    {cam.sensorFormat}
                  </span>
                </div>

                <div className="grid grid-cols-3 divide-x divide-[#EAE6DC] py-2.5 border-y border-[#EAE6DC] tabular-nums text-center">
                  <div>
                    <div className="text-xs text-[#57554F]">Sensor</div>
                    <div className="text-sm font-semibold text-[#1A1917]">{cam.megapixels}MP</div>
                  </div>
                  <div>
                    <div className="text-xs text-[#57554F]">IBIS</div>
                    <div className="text-sm font-semibold text-[#27583E]">
                      {cam.ibisStops > 0 ? `${cam.ibisStops} st` : 'None'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#57554F]">Burst</div>
                    <div className="text-sm font-semibold text-[#A34424]">{cam.maxBurstFps} fps</div>
                  </div>
                </div>

                <p className="text-xs text-[#57554F] tabular-nums">
                  ISO {cam.nativeIsoMin}–{cam.nativeIsoMax.toLocaleString()}
                  {cam.hasAIChip ? ' · Dedicated AI chip' : ''}
                  {cam.hasGlobalShutter ? ' · Global shutter' : ''}
                  {cam.weatherSealed ? ' · Weather sealed' : ''}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    void hapticSelection();
                    onSelectCamera(cam);
                    onJumpToLab();
                  }}
                  className={`px-4 py-2 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ios-press ${
                    active
                      ? 'bg-[#387354] text-white'
                      : 'bg-[#1A1917] hover:bg-[#2F2D2A] text-[#F7F5EE]'
                  }`}
                >
                  {active && <Check strokeWidth={2} className="w-3.5 h-3.5" />}
                  {active ? 'Active · Open lab' : `Simulate ${cam.shortName}`}
                </button>
                {compareCamera.id !== cam.id && (
                  <button
                    type="button"
                    onClick={() => {
                      void hapticSelection();
                      setCompareId(cam.id);
                    }}
                    className="text-[13px] font-semibold text-[#A34424] hover:underline cursor-pointer ios-press"
                  >
                    Compare
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
