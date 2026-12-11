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
  compactMode?: boolean;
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
      ? 'ring-2 ring-[#1A73E8]/35 bg-[#F4F8FF] border-[#A8C7FA]'
      : 'bg-[#F8FAFD] border-[#E3EAF4]';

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
    const nextShutters = getAllowedShutters(camera, type);
    const fastest = nextShutters[nextShutters.length - 1];
    onUpdate({
      shutterType: type,
      shutterSeconds: Math.max(fastest, settings.shutterSeconds),
    });
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E0E6EF] shadow-[0_2px_10px_rgba(26,115,232,0.05)] overflow-hidden">
      <div className="px-4 py-2.5 bg-[#F8FAFD] border-b border-[#E0E6EF] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#1A73E8]" />
          <span className="text-xs font-bold uppercase tracking-wide text-[#202124]">
            Camera Dials & Optical Sliders
          </span>
        </div>
        <span className="text-[11px] text-[#5F6368] font-medium">
          Drag any dial — watch lens & scene react live
        </span>
      </div>

      <div className="p-3.5 space-y-3">
        {/* EXPOSURE TRIANGLE: Aperture, Shutter, ISO */}
        <div className="grid grid-cols-1 gap-2.5">
          {/* Aperture Slider */}
          <div className={`rounded-xl p-3 border transition-all ${highlightRing('aperture')}`}>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <Aperture className="w-4 h-4 text-[#1A73E8]" />
                <span className="text-xs font-bold text-[#202124]">Aperture (Iris)</span>
                {isHighlighted('aperture') && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#1A73E8] text-white text-[9.5px] font-semibold">
                    Try This
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 font-mono-tech">
                <span className="text-sm font-bold text-[#1A73E8]">
                  {formatAperture(settings.aperture)}
                </span>
                <span className="text-[10px] text-[#5F6368]">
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
            <div className="flex justify-between text-[9.5px] font-mono-tech text-[#5F6368] mt-1">
              <span>f/1.4 (Wide · Blur BG)</span>
              <span>f/5.6</span>
              <span>f/22 (Tight · All Sharp)</span>
            </div>
          </div>

          {/* Shutter Speed Slider */}
          <div className={`rounded-xl p-3 border transition-all ${highlightRing('shutter')}`}>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-[#1E8E3E]" />
                <span className="text-xs font-bold text-[#202124]">Shutter Speed</span>
                {isHighlighted('shutter') && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#1E8E3E] text-white text-[9.5px] font-semibold">
                    Try This
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 font-mono-tech">
                <span className="text-sm font-bold text-[#1E8E3E]">
                  {formatShutter(settings.shutterSeconds)}
                </span>
                <span className="text-[10px] text-[#5F6368]">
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
              className="optic-slider optic-slider-green"
            />
            <div className="flex justify-between text-[9.5px] font-mono-tech text-[#5F6368] mt-1">
              <span>15s (Trails/Silky)</span>
              <span>Safe Handheld: {formatShutter(telemetry.handheldSafeShutterSec)}</span>
              <span>{formatShutter(allowedShutters[allowedShutters.length - 1])}</span>
            </div>
          </div>

          {/* ISO Slider */}
          <div className={`rounded-xl p-3 border transition-all ${highlightRing('iso')}`}>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-[#1A73E8]" />
                <span className="text-xs font-bold text-[#202124]">ISO (Sensor Gain)</span>
                {telemetry.isAtDualBaseIsoSweetSpot && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#E6F4EA] text-[#137333] text-[9.5px] font-semibold">
                    Base ISO
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 font-mono-tech">
                <span className="text-sm font-bold text-[#202124]">ISO {settings.iso}</span>
                <span
                  className={`text-[10px] font-semibold ${
                    telemetry.noiseLevel < 0.25
                      ? 'text-[#1E8E3E]'
                      : telemetry.noiseLevel < 0.55
                      ? 'text-[#1A73E8]'
                      : 'text-[#B06000]'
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
            <div className="flex justify-between text-[9.5px] font-mono-tech text-[#5F6368] mt-1">
              <span>ISO {allowedIsos[0]} (Cleanest)</span>
              <span>Dual Base: {camera.dualBaseIso[0]} / {camera.dualBaseIso[1]}</span>
              <span>ISO {allowedIsos[allowedIsos.length - 1]}</span>
            </div>
          </div>
        </div>

        {/* OPTICS: Focal Length + Focus Distance */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Focal Length */}
          <div className={`rounded-xl p-2.5 border transition-all ${highlightRing('focal')}`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11.5px] font-bold text-[#202124] flex items-center gap-1">
                <Video className="w-3.5 h-3.5 text-[#1A73E8]" />
                Focal Length
              </span>
              <span className="text-xs font-mono-tech font-bold text-[#1A73E8]">
                {settings.focalLengthMm}mm
                <span className="text-[10px] font-normal text-[#5F6368] ml-1">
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
            <div className="flex justify-between text-[9px] font-mono-tech text-[#5F6368] mt-1">
              <span>14mm Wide</span>
              <span>FOV {telemetry.horizontalFovDeg}°</span>
              <span>300mm Tele</span>
            </div>
          </div>

          {/* Focus Distance */}
          <div className={`rounded-xl p-2.5 border transition-all ${highlightRing('focus')}`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11.5px] font-bold text-[#202124] flex items-center gap-1">
                <Focus className="w-3.5 h-3.5 text-[#1E8E3E]" />
                Focus Distance
              </span>
              <span className="text-xs font-mono-tech font-bold text-[#1E8E3E]">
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
              className="optic-slider optic-slider-green"
            />
            <div className="flex justify-between text-[9px] font-mono-tech text-[#5F6368] mt-1">
              <span>1.0m Close</span>
              <span>Mid</span>
              <span>∞ Infinity</span>
            </div>
          </div>
        </div>

        {/* AUTOFOCUS BRAIN (Sony AF-S / AF-C / MF + Area + AI Subject Detect) */}
        <div className={`rounded-xl p-3 border transition-all space-y-2.5 ${highlightRing('af')}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#202124] flex items-center gap-1.5">
              <ScanEye className="w-4 h-4 text-[#1E8E3E]" />
              Autofocus Brain & Sony Subject AI
            </span>
            {camera.hasAIChip && (
              <span className="px-2 py-0.5 rounded-full bg-[#E8F0FE] text-[#174EA6] text-[10px] font-semibold flex items-center gap-1">
                <Cpu className="w-3 h-3" /> Dedicated AI Chip
              </span>
            )}
          </div>

          {/* AF Mode Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] text-[#5F6368] font-semibold w-12">Mode</span>
            {afModes.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdate({ afMode: mode })}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  settings.afMode === mode
                    ? 'bg-[#1A73E8] text-white shadow-xs'
                    : 'bg-white text-[#202124] border border-[#DCE6F5] hover:border-[#1A73E8]'
                }`}
              >
                {mode}
              </button>
            ))}
            {settings.afMode === 'MF' && (
              <button
                type="button"
                onClick={() => onUpdate({ showFocusPeaking: !settings.showFocusPeaking })}
                className={`ml-auto px-2.5 py-1 rounded-lg text-[10.5px] font-semibold transition cursor-pointer ${
                  settings.showFocusPeaking
                    ? 'bg-[#1E8E3E] text-white'
                    : 'bg-white text-[#5F6368] border border-[#DCE6F5]'
                }`}
              >
                Peaking {settings.showFocusPeaking ? 'ON' : 'OFF'}
              </button>
            )}
          </div>

          {/* AF Area Pills */}
          {settings.afMode !== 'MF' && (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] text-[#5F6368] font-semibold w-12">Area</span>
                {afAreas.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => onUpdate({ afArea: area })}
                    className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold transition cursor-pointer ${
                      settings.afArea === area
                        ? 'bg-[#1E8E3E] text-white'
                        : 'bg-white text-[#5F6368] border border-[#DCE6F5] hover:border-[#1E8E3E]'
                    }`}
                  >
                    {area}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] text-[#5F6368] font-semibold w-12">Detect</span>
                {subjectTypes.map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => onUpdate({ subjectDetect: subj })}
                    className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold transition cursor-pointer ${
                      settings.subjectDetect === subj
                        ? 'bg-[#E8F0FE] text-[#174EA6] border border-[#1A73E8]'
                        : 'bg-white text-[#5F6368] border border-[#DCE6F5] hover:border-[#1A73E8]'
                    }`}
                  >
                    {subj}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* WHITE BALANCE & METERING */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* White Balance Kelvin */}
          <div className={`rounded-xl p-2.5 border transition-all ${highlightRing('wb')}`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11.5px] font-bold text-[#202124] flex items-center gap-1">
                <Sun className="w-3.5 h-3.5 text-[#F9AB00]" />
                White Balance
              </span>
              <span className="text-xs font-mono-tech font-bold text-[#202124]">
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
            <div className="h-1.5 rounded-full mt-1.5 bg-gradient-to-r from-[#4285F4] via-[#E8F0FE] to-[#F9AB00] opacity-75" />
            <div className="flex justify-between text-[9px] font-mono-tech text-[#5F6368] mt-0.5">
              <span>2500K Cool</span>
              <span>5500K Day</span>
              <span>9000K Warm</span>
            </div>
          </div>

          {/* Metering Mode */}
          <div className={`rounded-xl p-2.5 border transition-all ${highlightRing('metering')}`}>
            <div className="text-[11.5px] font-bold text-[#202124] mb-1.5">Metering Mode</div>
            <div className="grid grid-cols-2 gap-1.5">
              {meteringModes.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdate({ meteringMode: m })}
                  className={`py-1 px-2 rounded-lg text-[10.5px] font-semibold transition cursor-pointer ${
                    settings.meteringMode === m
                      ? 'bg-[#1A73E8] text-white'
                      : 'bg-white text-[#5F6368] border border-[#DCE6F5] hover:border-[#1A73E8]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* HARDWARE & FIELD EXTRAS: IBIS, Tripod, ND Filter, Shutter Mechanism */}
        <div
          className={`rounded-xl p-2.5 border transition-all space-y-2 ${
            isHighlighted('nd') || isHighlighted('tripod')
              ? 'ring-2 ring-[#1E8E3E]/35 bg-[#F2FBF5] border-[#81C995]'
              : 'bg-[#F8FAFD] border-[#E3EAF4]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 justify-between">
            {/* IBIS Toggle */}
            <button
              type="button"
              disabled={camera.ibisStops === 0}
              onClick={() => onUpdate({ ibisEnabled: !settings.ibisEnabled })}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                camera.ibisStops === 0
                  ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                  : settings.ibisEnabled
                  ? 'bg-[#1E8E3E] text-white cursor-pointer shadow-xs'
                  : 'bg-white text-[#5F6368] border border-[#DCE6F5] cursor-pointer hover:border-[#1E8E3E]'
              }`}
              title={
                camera.ibisStops === 0
                  ? `${camera.shortName} does not have in-body stabilization`
                  : 'Toggle 5-Axis In-Body Image Stabilization'
              }
            >
              IBIS {camera.ibisStops > 0 ? (settings.ibisEnabled ? `ON (${camera.ibisStops}st)` : 'OFF') : 'N/A'}
            </button>

            {/* Tripod Toggle */}
            <button
              type="button"
              onClick={() => onUpdate({ tripodMounted: !settings.tripodMounted })}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                settings.tripodMounted
                  ? 'bg-[#1A73E8] text-white shadow-xs'
                  : 'bg-white text-[#5F6368] border border-[#DCE6F5] hover:border-[#1A73E8]'
              }`}
            >
              Tripod: {settings.tripodMounted ? 'Mounted' : 'Handheld'}
            </button>

            {/* ND Filter Selector */}
            <div className="flex items-center gap-1 bg-white rounded-lg p-0.5 border border-[#DCE6F5]">
              {ndOptions.map((nd) => (
                <button
                  key={nd.val}
                  type="button"
                  onClick={() => onUpdate({ ndFilterStops: nd.val })}
                  className={`px-2 py-1 rounded-md text-[10.5px] font-semibold transition cursor-pointer ${
                    settings.ndFilterStops === nd.val
                      ? 'bg-[#1A73E8] text-white'
                      : 'text-[#5F6368] hover:text-[#202124]'
                  }`}
                >
                  {nd.label}
                </button>
              ))}
            </div>
          </div>

          {/* Shutter Mechanism Selector (Highlights Sony a9 III Global Shutter vs Mechanical vs Electronic!) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E3EAF4]">
            <span className="text-[10.5px] font-semibold text-[#5F6368]">Shutter Type</span>
            <div className="flex items-center gap-1">
              {camera.hasGlobalShutter ? (
                <span className="px-2.5 py-0.5 rounded-lg bg-[#E6F4EA] text-[#137333] text-[10.5px] font-bold">
                  Global Shutter Active (0.0ms Readout)
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={camera.maxMechShutterDenom === 0}
                    onClick={() => handleShutterTypeChange('mechanical')}
                    className={`px-2.5 py-0.5 rounded-lg text-[10.5px] font-semibold transition ${
                      camera.maxMechShutterDenom === 0
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        : settings.shutterType === 'mechanical'
                        ? 'bg-[#1A73E8] text-white cursor-pointer'
                        : 'bg-white text-[#5F6368] border border-[#DCE6F5] cursor-pointer'
                    }`}
                  >
                    Mechanical {camera.maxMechShutterDenom === 0 ? '(None)' : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShutterTypeChange('electronic')}
                    className={`px-2.5 py-0.5 rounded-lg text-[10.5px] font-semibold transition cursor-pointer ${
                      settings.shutterType === 'electronic'
                        ? 'bg-[#1E8E3E] text-white'
                        : 'bg-white text-[#5F6368] border border-[#DCE6F5]'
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
