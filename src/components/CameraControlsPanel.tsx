import React, { useMemo } from 'react';
import type {
  AFArea,
  AFMode,
  CameraSettings,
  MeteringMode,
  NDFilter,
  OpticalTelemetry,
  ShutterType,
  SonyCameraSpec,
  SubjectDetect,
} from '../types/camera';
import {
  APERTURE_STOPS,
  computeNearestIndex,
  FOCAL_LENGTHS,
  formatAperture,
  formatDistance,
  formatShutter,
  getAllowedIsos,
  getAllowedShutters,
} from '../utils/optics';
import { hapticSelection } from '../native/liveShootBridge';
import {
  Aperture,
  Cpu,
  Focus,
  Gauge,
  ScanEye,
  Sliders,
  Sun,
  Timer,
  Video,
} from 'lucide-react';

interface CameraControlsPanelProps {
  camera: SonyCameraSpec;
  settings: CameraSettings;
  telemetry: OpticalTelemetry;
  onUpdate: (patch: Partial<CameraSettings>) => void;
  highlightedControls?: string[];
}

const FOCUS_DISTANCES = [1.0, 1.5, 2.0, 2.2, 2.5, 2.8, 3.2, 3.8, 4.5, 5.0, 6.0, 7.0, 8.0, 9.0, 10, 14, 18, 25, 40, 60];

export const CameraControlsPanel: React.FC<CameraControlsPanelProps> = ({
  camera,
  settings,
  telemetry,
  onUpdate,
  highlightedControls = [],
}) => {
  const allowedShutters = useMemo(
    () => getAllowedShutters(camera, settings.shutterType),
    [camera, settings.shutterType]
  );
  const allowedIsos = useMemo(() => getAllowedIsos(camera), [camera]);

  const apertureIdx = computeNearestIndex(APERTURE_STOPS, settings.aperture);
  const shutterIdx = computeNearestIndex(allowedShutters, settings.shutterSeconds);
  const isoIdx = computeNearestIndex(allowedIsos, settings.iso);
  const focalIdx = computeNearestIndex(FOCAL_LENGTHS, settings.focalLengthMm);
  const focusIdx = computeNearestIndex(FOCUS_DISTANCES, settings.focusDistanceM);

  const isHighlighted = (key: string) => highlightedControls.includes(key);

  const highlightRing = (key: string) =>
    isHighlighted(key)
      ? 'ring-2 ring-[#D97757]/30 bg-[#FDF7F4] border-[#EABEA9]'
      : 'bg-[#FAF9F5] border-[#EAE7DF]';

  const afModes: AFMode[] = ['AF-S', 'AF-C', 'MF'];
  const afAreas: AFArea[] = ['Wide', 'Zone', 'Center', 'Spot', 'Tracking'];
  const subjectTypes: SubjectDetect[] = ['Off', 'Human', 'Animal/Bird', 'Vehicle'];
  const meteringModes: MeteringMode[] = ['Multi', 'Center', 'Spot', 'Highlight'];
  const ndOptions: { val: NDFilter; label: string }[] = [
    { val: 0, label: 'Off' },
    { val: 3, label: 'ND8 (-3)' },
    { val: 6, label: 'ND64 (-6)' },
  ];

  const handleShutterTypeChange = (type: ShutterType) => {
    void hapticSelection();
    const nextShutters = getAllowedShutters(camera, type);
    const fastest = nextShutters[nextShutters.length - 1];
    onUpdate({
      shutterType: type,
      shutterSeconds: Math.max(fastest, settings.shutterSeconds),
    });
  };

  return (
    <div className="bg-white rounded-[22px] border border-[#E6E3DA] shadow-[0_2px_12px_rgba(20,20,19,0.04)] overflow-hidden">
      <div className="px-4 py-2.5 bg-[#FAF9F5] border-b border-[#EAE7DF] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#D97757]" />
          <span className="text-xs font-bold uppercase tracking-wide text-[#141413]">
            Camera Dials & Sliders
          </span>
        </div>
        <span className="text-[11px] text-[#6F6D66] font-medium">
          Drag — watch optics respond
        </span>
      </div>

      <div className="p-3.5 space-y-3">
        <div className="grid grid-cols-1 gap-2.5">
          {/* Aperture */}
          <div className={`rounded-2xl p-3 border transition-all ${highlightRing('aperture')}`}>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <Aperture className="w-4 h-4 text-[#D97757]" />
                <span className="text-xs font-bold text-[#141413]">Aperture (Iris)</span>
                {isHighlighted('aperture') && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#D97757] text-white text-[9.5px] font-semibold">
                    Try This
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 font-mono-tech">
                <span className="text-sm font-bold text-[#B85636]">
                  {formatAperture(settings.aperture)}
                </span>
                <span className="text-[10px] font-sans text-[#6F6D66]">
                  ({settings.aperture <= 2.2 ? 'Shallow Bokeh' : settings.aperture <= 5.6 ? 'Balanced' : 'Deep Sharp'})
                </span>
              </div>
            </div>
            <input
              type="range"
              aria-label="Aperture f-stop"
              min={0}
              max={APERTURE_STOPS.length - 1}
              step={1}
              value={apertureIdx}
              onChange={(e) => onUpdate({ aperture: APERTURE_STOPS[Number(e.target.value)] })}
              className="optic-slider"
            />
            <div className="flex justify-between text-[9.5px] font-mono-tech text-[#6F6D66] mt-1.5">
              <span>f/1.4 (Wide · Blur)</span>
              <span>f/5.6</span>
              <span>f/22 (All Sharp)</span>
            </div>
          </div>

          {/* Shutter Speed */}
          <div className={`rounded-2xl p-3 border transition-all ${highlightRing('shutter')}`}>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-[#3D7A5A]" />
                <span className="text-xs font-bold text-[#141413]">Shutter Speed</span>
                {isHighlighted('shutter') && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#3D7A5A] text-white text-[9.5px] font-semibold">
                    Try This
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 font-mono-tech">
                <span className="text-sm font-bold text-[#2D6146]">
                  {formatShutter(settings.shutterSeconds)}
                </span>
                <span className="text-[10px] font-sans text-[#6F6D66]">
                  ({settings.shutterSeconds >= 0.25 ? 'Silky Motion' : settings.shutterSeconds <= 1 / 1000 ? 'Action Freeze' : 'Everyday'})
                </span>
              </div>
            </div>
            <input
              type="range"
              aria-label="Shutter Speed"
              min={0}
              max={allowedShutters.length - 1}
              step={1}
              value={shutterIdx}
              onChange={(e) => onUpdate({ shutterSeconds: allowedShutters[Number(e.target.value)] })}
              className="optic-slider optic-slider-sage"
            />
            <div className="flex justify-between text-[9.5px] font-mono-tech text-[#6F6D66] mt-1.5">
              <span>15s (Silky)</span>
              <span>Safe Handheld: {formatShutter(telemetry.handheldSafeShutterSec)}</span>
              <span>{formatShutter(allowedShutters[allowedShutters.length - 1])}</span>
            </div>
          </div>

          {/* ISO */}
          <div className={`rounded-2xl p-3 border transition-all ${highlightRing('iso')}`}>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-[#D97757]" />
                <span className="text-xs font-bold text-[#141413]">ISO (Sensor Gain)</span>
                {telemetry.isAtDualBaseIsoSweetSpot && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#EEF6F1] text-[#2D6146] text-[9.5px] font-semibold">
                    Base ISO
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 font-mono-tech">
                <span className="text-sm font-bold text-[#141413]">ISO {settings.iso}</span>
                <span
                  className={`text-[10px] font-sans font-semibold ${
                    telemetry.noiseLevel < 0.25
                      ? 'text-[#3D7A5A]'
                      : telemetry.noiseLevel < 0.55
                      ? 'text-[#B85636]'
                      : 'text-[#B87D28]'
                  }`}
                >
                  {telemetry.noiseLevel < 0.25 ? 'Clean' : telemetry.noiseLevel < 0.55 ? 'Light Grain' : 'High Grain'}
                </span>
              </div>
            </div>
            <input
              type="range"
              aria-label="ISO sensitivity"
              min={0}
              max={allowedIsos.length - 1}
              step={1}
              value={isoIdx}
              onChange={(e) => onUpdate({ iso: allowedIsos[Number(e.target.value)] })}
              className="optic-slider"
            />
            <div className="flex justify-between text-[9.5px] font-mono-tech text-[#6F6D66] mt-1.5">
              <span>ISO {allowedIsos[0]}</span>
              <span>Dual Base: {camera.dualBaseIso[0]} / {camera.dualBaseIso[1]}</span>
              <span>ISO {allowedIsos[allowedIsos.length - 1]}</span>
            </div>
          </div>
        </div>

        {/* Optics: Focal Length & Focus Distance */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className={`rounded-2xl p-3 border transition-all ${highlightRing('focal')}`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11.5px] font-bold text-[#141413] flex items-center gap-1">
                <Video className="w-3.5 h-3.5 text-[#D97757]" />
                Focal Length
              </span>
              <span className="text-xs font-mono-tech font-bold text-[#B85636]">
                {settings.focalLengthMm}mm
                <span className="text-[10px] font-normal text-[#6F6D66] ml-1">
                  ({telemetry.effectiveFocalMm}mm eq)
                </span>
              </span>
            </div>
            <input
              type="range"
              aria-label="Focal length"
              min={0}
              max={FOCAL_LENGTHS.length - 1}
              step={1}
              value={focalIdx}
              onChange={(e) => onUpdate({ focalLengthMm: FOCAL_LENGTHS[Number(e.target.value)] })}
              className="optic-slider"
            />
            <div className="flex justify-between text-[9px] font-mono-tech text-[#6F6D66] mt-1.5">
              <span>14mm Wide</span>
              <span>FOV {telemetry.horizontalFovDeg}°</span>
              <span>300mm Tele</span>
            </div>
          </div>

          <div className={`rounded-2xl p-3 border transition-all ${highlightRing('focus')}`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11.5px] font-bold text-[#141413] flex items-center gap-1">
                <Focus className="w-3.5 h-3.5 text-[#3D7A5A]" />
                Focus Distance
              </span>
              <span className="text-xs font-mono-tech font-bold text-[#2D6146]">
                {formatDistance(settings.focusDistanceM)}
              </span>
            </div>
            <input
              type="range"
              aria-label="Focus distance"
              min={0}
              max={FOCUS_DISTANCES.length - 1}
              step={1}
              value={focusIdx}
              onChange={(e) => onUpdate({ focusDistanceM: FOCUS_DISTANCES[Number(e.target.value)] })}
              className="optic-slider optic-slider-sage"
            />
            <div className="flex justify-between text-[9px] font-mono-tech text-[#6F6D66] mt-1.5">
              <span>1.0m Close</span>
              <span>Mid</span>
              <span>∞ Infinity</span>
            </div>
          </div>
        </div>

        {/* Autofocus Brain */}
        <div className={`rounded-2xl p-3 border transition-all space-y-2.5 ${highlightRing('af')}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#141413] flex items-center gap-1.5">
              <ScanEye className="w-4 h-4 text-[#3D7A5A]" />
              Autofocus & Sony AI
            </span>
            {camera.hasAIChip && (
              <span className="px-2 py-0.5 rounded-full bg-[#FDF3EE] text-[#9E482B] text-[10px] font-semibold flex items-center gap-1">
                <Cpu className="w-3 h-3" /> AI Chip
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] text-[#6F6D66] font-semibold w-12">Mode</span>
            <div className="inline-flex bg-[#EFECE4] p-0.5 rounded-xl">
              {afModes.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    void hapticSelection();
                    onUpdate({ afMode: mode });
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    settings.afMode === mode
                      ? 'bg-[#141413] text-[#FAF9F5] shadow-xs'
                      : 'text-[#5E5D59] hover:text-[#141413]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            {settings.afMode === 'MF' && (
              <button
                type="button"
                onClick={() => {
                  void hapticSelection();
                  onUpdate({ showFocusPeaking: !settings.showFocusPeaking });
                }}
                className={`ml-auto px-2.5 py-1 rounded-xl text-[10.5px] font-semibold transition cursor-pointer ${
                  settings.showFocusPeaking
                    ? 'bg-[#3D7A5A] text-white'
                    : 'bg-white text-[#6F6D66] border border-[#E6E3DA]'
                }`}
              >
                Peaking {settings.showFocusPeaking ? 'ON' : 'OFF'}
              </button>
            )}
          </div>

          {settings.afMode !== 'MF' && (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] text-[#6F6D66] font-semibold w-12">Area</span>
                {afAreas.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => {
                      void hapticSelection();
                      onUpdate({ afArea: area });
                    }}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition cursor-pointer ${
                      settings.afArea === area
                        ? 'bg-[#3D7A5A] text-white'
                        : 'bg-white text-[#5E5D59] border border-[#E6E3DA] hover:border-[#3D7A5A]'
                    }`}
                  >
                    {area}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] text-[#6F6D66] font-semibold w-12">Detect</span>
                {subjectTypes.map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => {
                      void hapticSelection();
                      onUpdate({ subjectDetect: subj });
                    }}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition cursor-pointer ${
                      settings.subjectDetect === subj
                        ? 'bg-[#FDF3EE] text-[#9E482B] border border-[#D97757]'
                        : 'bg-white text-[#5E5D59] border border-[#E6E3DA] hover:border-[#D97757]'
                    }`}
                  >
                    {subj}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* White Balance & Metering */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className={`rounded-2xl p-3 border transition-all ${highlightRing('wb')}`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11.5px] font-bold text-[#141413] flex items-center gap-1">
                <Sun className="w-3.5 h-3.5 text-[#D97757]" />
                White Balance
              </span>
              <span className="text-xs font-mono-tech font-bold text-[#141413]">
                {settings.whiteBalanceK}K
              </span>
            </div>
            <input
              type="range"
              aria-label="White balance Kelvin"
              min={2500}
              max={9000}
              step={100}
              value={settings.whiteBalanceK}
              onChange={(e) => onUpdate({ whiteBalanceK: Number(e.target.value) })}
              className="optic-slider"
            />
            <div className="h-1.5 rounded-full mt-1.5 bg-gradient-to-r from-[#6D93B8] via-[#F3EFE6] to-[#D97757] opacity-85" />
            <div className="flex justify-between text-[9px] font-mono-tech text-[#6F6D66] mt-0.5">
              <span>2500K Cool</span>
              <span>5500K Day</span>
              <span>9000K Warm</span>
            </div>
          </div>

          <div className={`rounded-2xl p-3 border transition-all ${highlightRing('metering')}`}>
            <div className="text-[11.5px] font-bold text-[#141413] mb-1.5">Metering Mode</div>
            <div className="grid grid-cols-2 gap-1.5">
              {meteringModes.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    void hapticSelection();
                    onUpdate({ meteringMode: m });
                  }}
                  className={`py-1.5 px-2 rounded-xl text-[10.5px] font-semibold transition cursor-pointer ${
                    settings.meteringMode === m
                      ? 'bg-[#141413] text-[#FAF9F5]'
                      : 'bg-white text-[#5E5D59] border border-[#E6E3DA] hover:border-[#D97757]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Hardware & Field Extras */}
        <div
          className={`rounded-2xl p-3 border transition-all space-y-2.5 ${
            isHighlighted('nd') || isHighlighted('tripod')
              ? 'ring-2 ring-[#3D7A5A]/30 bg-[#F2F8F4] border-[#BBD9C7]'
              : 'bg-[#FAF9F5] border-[#EAE7DF]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <button
              type="button"
              disabled={camera.ibisStops === 0}
              onClick={() => {
                void hapticSelection();
                onUpdate({ ibisEnabled: !settings.ibisEnabled });
              }}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition ${
                camera.ibisStops === 0
                  ? 'bg-[#F0EEE8] text-[#A6A298] border border-[#E6E3DA] cursor-not-allowed'
                  : settings.ibisEnabled
                  ? 'bg-[#3D7A5A] text-white cursor-pointer shadow-xs'
                  : 'bg-white text-[#5E5D59] border border-[#E6E3DA] cursor-pointer hover:border-[#3D7A5A]'
              }`}
            >
              IBIS {camera.ibisStops > 0 ? (settings.ibisEnabled ? `ON (${camera.ibisStops}st)` : 'OFF') : 'N/A'}
            </button>

            <button
              type="button"
              onClick={() => {
                void hapticSelection();
                onUpdate({ tripodMounted: !settings.tripodMounted });
              }}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                settings.tripodMounted
                  ? 'bg-[#D97757] text-white shadow-xs'
                  : 'bg-white text-[#5E5D59] border border-[#E6E3DA] hover:border-[#D97757]'
              }`}
            >
              Tripod: {settings.tripodMounted ? 'Mounted' : 'Handheld'}
            </button>

            <div className="flex items-center gap-1 bg-white rounded-full p-0.5 border border-[#E6E3DA]">
              {ndOptions.map((nd) => (
                <button
                  key={nd.val}
                  type="button"
                  onClick={() => {
                    void hapticSelection();
                    onUpdate({ ndFilterStops: nd.val });
                  }}
                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition cursor-pointer ${
                    settings.ndFilterStops === nd.val
                      ? 'bg-[#141413] text-[#FAF9F5]'
                      : 'text-[#6F6D66] hover:text-[#141413]'
                  }`}
                >
                  {nd.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EAE7DF]">
            <span className="text-[10.5px] font-semibold text-[#6F6D66]">Shutter Type</span>
            <div className="flex items-center gap-1">
              {camera.hasGlobalShutter ? (
                <span className="px-2.5 py-0.5 rounded-full bg-[#EEF6F1] text-[#2D6146] text-[10.5px] font-bold">
                  Global Shutter Active (0.0ms)
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={camera.maxMechShutterDenom === 0}
                    onClick={() => handleShutterTypeChange('mechanical')}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition ${
                      camera.maxMechShutterDenom === 0
                        ? 'bg-[#F0EEE8] text-[#A6A298] cursor-not-allowed'
                        : settings.shutterType === 'mechanical'
                        ? 'bg-[#141413] text-[#FAF9F5] cursor-pointer'
                        : 'bg-white text-[#5E5D59] border border-[#E6E3DA] cursor-pointer'
                    }`}
                  >
                    Mechanical {camera.maxMechShutterDenom === 0 ? '(None)' : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShutterTypeChange('electronic')}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition cursor-pointer ${
                      settings.shutterType === 'electronic'
                        ? 'bg-[#3D7A5A] text-white'
                        : 'bg-white text-[#5E5D59] border border-[#E6E3DA]'
                    }`}
                  >
                    Electronic Silent
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
