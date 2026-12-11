import React, { useState } from 'react';
import { SONY_CAMERAS } from '../data/sonyCameras';
import type { SonyCameraSpec } from '../types/camera';
import { hapticSelection } from '../native/liveShootBridge';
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

  const compareCamera = SONY_CAMERAS.find((c) => c.id === compareId) ?? SONY_CAMERAS[5];

  const metrics = [
    { label: 'Resolution', unit: 'MP', a: selectedCamera.megapixels, b: compareCamera.megapixels, max: 61 },
    { label: 'IBIS Stabilization', unit: 'stops', a: selectedCamera.ibisStops, b: compareCamera.ibisStops, max: 8.5 },
    { label: 'AF Phase Points', unit: 'pts', a: selectedCamera.afPoints, b: compareCamera.afPoints, max: 759 },
    { label: 'Continuous Burst', unit: 'fps', a: selectedCamera.maxBurstFps, b: compareCamera.maxBurstFps, max: 120 },
    { label: 'Dynamic Range', unit: 'EV', a: selectedCamera.dynamicRangeStops, b: compareCamera.dynamicRangeStops, max: 15.5 },
  ];

  const scaleMm = 4.6;

  return (
    <div className="space-y-4">
      <div className="liquid-glass-card rounded-[26px] overflow-hidden">
        <div className="px-5 py-4 bg-white/45 border-b border-white/75 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FDF3EE] text-[#9E482B] text-xs font-semibold mb-1">
              <Camera className="w-3.5 h-3.5" />
              Sony E-Mount Interactive Spec Lab
            </div>
            <h1 className="font-serif-display text-xl font-semibold text-[#141413]">
              Compare Sensor Size, IBIS, AI AF & Shutter Physics
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#6F6D66]">Compare {selectedCamera.shortName} vs:</span>
            <select
              aria-label="Compare against Sony camera"
              value={compareCamera.id}
              onChange={(e) => {
                void hapticSelection();
                setCompareId(e.target.value);
              }}
              className="px-3.5 py-1.5 rounded-full bg-white border border-[#D6D2C6] text-xs font-bold text-[#141413] focus:outline-none focus:border-[#D97757] cursor-pointer"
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
          <div className="lg:col-span-5 bg-[#FAF9F5] rounded-2xl border border-[#E6E3DA] p-4 flex flex-col items-center">
            <div className="w-full flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-[#141413]">True-Scale Sensor Overlay</span>
              <span className="text-[11px] font-mono-tech text-[#6F6D66]">E-Mount Image Circle</span>
            </div>

            <svg viewBox="0 0 260 190" className="w-full max-w-[290px] h-auto">
              <circle
                cx="130"
                cy="95"
                r="88"
                fill="#F3EFE6"
                fillOpacity="0.8"
                stroke="#D6CFC2"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              <rect
                x={130 - (compareCamera.sensorWidthMm * scaleMm) / 2}
                y={95 - (compareCamera.sensorHeightMm * scaleMm) / 2}
                width={compareCamera.sensorWidthMm * scaleMm}
                height={compareCamera.sensorHeightMm * scaleMm}
                rx="4"
                fill="#3D7A5A"
                fillOpacity="0.16"
                stroke="#3D7A5A"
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
              <text x="130" y="25" textAnchor="middle" fontSize="10" fontWeight="700" fill="#2D6146">
                {compareCamera.shortName}: {compareCamera.sensorWidthMm}×{compareCamera.sensorHeightMm}mm ({compareCamera.cropFactor}×)
              </text>
              <text x="130" y="99" textAnchor="middle" fontSize="11" fontWeight="800" fill="#9E482B">
                {selectedCamera.shortName} ({selectedCamera.sensorFormat})
              </text>
              <text x="130" y="176" textAnchor="middle" fontSize="9.5" fill="#6F6D66" fontWeight="600">
                50mm lens = {Math.round(50 * selectedCamera.cropFactor)}mm on {selectedCamera.shortName} vs{' '}
                {Math.round(50 * compareCamera.cropFactor)}mm on {compareCamera.shortName}
              </text>
            </svg>

            <div className="mt-2 grid grid-cols-2 gap-2 w-full text-center text-[11px]">
              <div className="p-2 rounded-2xl bg-[#FDF3EE] text-[#9E482B] font-semibold border border-[#F1D4C6]">
                {selectedCamera.name}
                <div className="font-mono-tech text-[10px] font-normal mt-0.5">
                  Dual ISO {selectedCamera.dualBaseIso[0]} / {selectedCamera.dualBaseIso[1]}
                </div>
              </div>
              <div className="p-2 rounded-2xl bg-[#EEF6F1] text-[#2D6146] font-semibold border border-[#CCE2D5]">
                {compareCamera.name}
                <div className="font-mono-tech text-[10px] font-normal mt-0.5">
                  Dual ISO {compareCamera.dualBaseIso[0]} / {compareCamera.dualBaseIso[1]}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3.5">
            {metrics.map((m) => (
              <div key={m.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-[#141413]">{m.label}</span>
                  <span className="font-mono-tech text-[11px]">
                    <span className="text-[#B85636] font-bold">
                      {m.a} {m.unit}
                    </span>
                    <span className="text-[#A6A298] mx-1.5">vs</span>
                    <span className="text-[#3D7A5A] font-bold">
                      {m.b} {m.unit}
                    </span>
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="h-2 rounded-full bg-[#F3F1EA] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#D97757] transition-all duration-300"
                      style={{ width: `${Math.max(4, (m.a / m.max) * 100)}%` }}
                    />
                  </div>
                  <div className="h-2 rounded-full bg-[#F3F1EA] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#3D7A5A] transition-all duration-300"
                      style={{ width: `${Math.max(4, (m.b / m.max) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
              <div className="p-2.5 rounded-2xl bg-[#FAF9F5] border border-[#EAE7DF]">
                <div className="text-[10px] text-[#6F6D66] font-semibold">Readout / Rolling</div>
                <div className="text-xs font-mono-tech font-bold text-[#B85636] mt-0.5">
                  {selectedCamera.hasGlobalShutter ? '0ms Global' : `${selectedCamera.rollingShutterMs}ms`}
                </div>
                <div className="text-[10px] font-mono-tech text-[#3D7A5A]">
                  vs {compareCamera.hasGlobalShutter ? '0ms Global' : `${compareCamera.rollingShutterMs}ms`}
                </div>
              </div>

              <div className="p-2.5 rounded-2xl bg-[#FAF9F5] border border-[#EAE7DF]">
                <div className="text-[10px] text-[#6F6D66] font-semibold">Low-Light AF Limit</div>
                <div className="text-xs font-mono-tech font-bold text-[#B85636] mt-0.5">
                  {selectedCamera.lowLightEvLimit} EV
                </div>
                <div className="text-[10px] font-mono-tech text-[#3D7A5A]">
                  vs {compareCamera.lowLightEvLimit} EV
                </div>
              </div>

              <div className="p-2.5 rounded-2xl bg-[#FAF9F5] border border-[#EAE7DF]">
                <div className="text-[10px] text-[#6F6D66] font-semibold">Max E-Shutter</div>
                <div className="text-xs font-mono-tech font-bold text-[#B85636] mt-0.5">
                  1/{selectedCamera.maxElecShutterDenom.toLocaleString()}s
                </div>
                <div className="text-[10px] font-mono-tech text-[#3D7A5A]">
                  vs 1/{compareCamera.maxElecShutterDenom.toLocaleString()}s
                </div>
              </div>

              <div className="p-2.5 rounded-2xl bg-[#FAF9F5] border border-[#EAE7DF]">
                <div className="text-[10px] text-[#6F6D66] font-semibold">Body Weight</div>
                <div className="text-xs font-mono-tech font-bold text-[#B85636] mt-0.5">
                  {selectedCamera.weightGrams}g
                </div>
                <div className="text-[10px] font-mono-tech text-[#3D7A5A]">
                  vs {compareCamera.weightGrams}g
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {SONY_CAMERAS.map((cam, idx) => {
          const active = cam.id === selectedCamera.id;
          return (
            <div
              key={cam.id}
              style={{ animationDelay: `${Math.min(idx * 35, 280)}ms` }}
              className={`liquid-glass-card rounded-[26px] p-4 transition-all flex flex-col justify-between animate-ios-card ${
                active
                  ? 'ring-2 ring-[#D97757]/35 shadow-[0_10px_28px_rgba(217,119,87,0.14)]'
                  : 'hover:shadow-[0_12px_30px_rgba(20,20,19,0.08)]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="font-serif-display text-base font-semibold text-[#141413]">
                        {cam.name}
                      </h3>
                      {cam.isUserCamera && (
                        <span className="px-2 py-0.5 rounded-full bg-[#D97757] text-white text-[10px] font-bold">
                          Your Camera
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6F6D66] mt-0.5">{cam.tagline}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono-tech font-bold shrink-0 ${
                      cam.sensorFormat === 'APS-C'
                        ? 'bg-[#FDF3EE] text-[#9E482B]'
                        : 'bg-[#EEF6F1] text-[#2D6146]'
                    }`}
                  >
                    {cam.sensorFormat}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 my-3 font-mono-tech text-center">
                  <div className="p-2 rounded-2xl bg-[#FAF9F5] border border-[#EAE7DF]">
                    <div className="text-[9.5px] text-[#6F6D66]">SENSOR</div>
                    <div className="text-xs font-bold text-[#141413]">{cam.megapixels}MP</div>
                  </div>
                  <div className="p-2 rounded-2xl bg-[#FAF9F5] border border-[#EAE7DF]">
                    <div className="text-[9.5px] text-[#6F6D66]">IBIS</div>
                    <div className="text-xs font-bold text-[#3D7A5A]">
                      {cam.ibisStops > 0 ? `${cam.ibisStops} Stops` : 'None'}
                    </div>
                  </div>
                  <div className="p-2 rounded-2xl bg-[#FAF9F5] border border-[#EAE7DF]">
                    <div className="text-[9.5px] text-[#6F6D66]">BURST</div>
                    <div className="text-xs font-bold text-[#B85636]">{cam.maxBurstFps} fps</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-3">
                  {cam.hasAIChip && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDF3EE] text-[#9E482B] text-[10px] font-semibold">
                      <Cpu className="w-3 h-3" /> AI Subject Chip
                    </span>
                  )}
                  {cam.hasGlobalShutter && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF6F1] text-[#2D6146] text-[10px] font-semibold">
                      <Zap className="w-3 h-3" /> Global Shutter
                    </span>
                  )}
                  {cam.weatherSealed && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3F1EA] text-[#5E5D59] text-[10px] font-semibold">
                      <Shield className="w-3 h-3" /> Weather Sealed
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3F1EA] text-[#5E5D59] text-[10px] font-mono-tech">
                    ISO {cam.nativeIsoMin}–{cam.nativeIsoMax.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2.5 border-t border-[#EAE7DF]">
                <button
                  type="button"
                  onClick={() => {
                    void hapticSelection();
                    onSelectCamera(cam);
                    onJumpToLab();
                  }}
                  className={`flex-1 py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98] ${
                    active
                      ? 'bg-[#3D7A5A] text-white'
                      : 'bg-[#141413] hover:bg-[#2C2A27] text-[#FAF9F5]'
                  }`}
                >
                  {active ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Active · Open Lab
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-[#D97757]" /> Simulate {cam.shortName}
                    </>
                  )}
                </button>
                {compareCamera.id !== cam.id && (
                  <button
                    type="button"
                    onClick={() => {
                      void hapticSelection();
                      setCompareId(cam.id);
                    }}
                    className="py-2 px-3 rounded-full bg-[#FAF9F5] hover:bg-[#FDF3EE] text-[#9E482B] border border-[#E6E3DA] text-xs font-semibold cursor-pointer"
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
