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
  formatAperture,
  formatDistance,
  formatShutter,
  getFastestShutterSeconds,
  parseShutterInput,
} from '../utils/optics';
import { hapticSelection } from '../native/liveShootBridge';
import { LiquidGlassSlider } from './LiquidGlassSlider';
import { LiquidGlassSegmented } from './LiquidGlassSegmented';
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

function toLogNorm(val: number, min: number, max: number): number {
  const safeVal = Math.max(min, Math.min(max, val));
  return (Math.log(safeVal) - Math.log(min)) / (Math.log(max) - Math.log(min));
}

function fromLogNorm(norm: number, min: number, max: number): number {
  const clamped = Math.max(0, Math.min(1, norm));
  return Math.exp(Math.log(min) + clamped * (Math.log(max) - Math.log(min)));
}

export const CameraControlsPanel: React.FC<CameraControlsPanelProps> = ({
  camera,
  settings,
  telemetry,
  onUpdate,
  highlightedControls = [],
}) => {
  const fastestShutter = useMemo(
    () => getFastestShutterSeconds(camera, settings.shutterType),
    [camera, settings.shutterType]
  );

  const minIso = Math.min(50, camera.nativeIsoMin);
  const maxIso = camera.nativeIsoMax;

  // Continuous normalized positions (0..1)
  const apertureNorm = toLogNorm(settings.aperture, 0.5, 32);
  // Shutter: left = slow 30s (norm 0), right = fastest 1/4000..1/80000 (norm 1)
  const shutterNorm = 1 - toLogNorm(settings.shutterSeconds, fastestShutter, 30);
  const isoNorm = toLogNorm(settings.iso, minIso, maxIso);
  const focalNorm = toLogNorm(settings.focalLengthMm, 10, 600);
  const focusNorm = toLogNorm(settings.focusDistanceM, 0.3, 60);
  const wbNorm = (settings.whiteBalanceK - 2000) / (10000 - 2000);

  const isHighlighted = (key: string) => highlightedControls.includes(key);

  const afAreas: AFArea[] = ['Wide', 'Zone', 'Center', 'Spot', 'Tracking'];
  const subjectTypes: SubjectDetect[] = ['Off', 'Human', 'Animal/Bird', 'Vehicle'];
  const meteringModes: MeteringMode[] = ['Multi', 'Center', 'Spot', 'Highlight'];

  const handleShutterTypeChange = (type: ShutterType) => {
    const nextFastest = getFastestShutterSeconds(camera, type);
    onUpdate({
      shutterType: type,
      shutterSeconds: Math.max(nextFastest, settings.shutterSeconds),
    });
  };

  return (
    <div className="liquid-glass-card rounded-[24px] overflow-hidden">
      <div className="px-4 py-2.5 bg-white/45 border-b border-white/75 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#D97757]" />
          <span className="text-xs font-bold uppercase tracking-wide text-[#141413]">
            Liquid Optical Dials
          </span>
        </div>
        <span className="text-[10.5px] text-[#6F6D66] font-medium">
          Glide smoothly or tap any value to type
        </span>
      </div>

      <div className="p-3.5 space-y-3">
        {/* Continuous Exposure Triangle Sliders */}
        <div className="grid grid-cols-1 gap-2.5">
          {/* APERTURE: Continuous 0.5 -> 32.0 + Direct Input */}
          <LiquidGlassSlider
            label="Aperture (Iris)"
            ariaLabel="Aperture f-stop continuous slider"
            icon={<Aperture className="w-4 h-4 text-[#D97757] shrink-0" />}
            normalizedValue={apertureNorm}
            onChangeNormalized={(n) => {
              const raw = fromLogNorm(n, 0.5, 32);
              const rounded = raw < 1 ? Number(raw.toFixed(2)) : Number(raw.toFixed(1));
              onUpdate({ aperture: rounded });
            }}
            displayValue={formatAperture(settings.aperture)}
            editInitialValue={
              settings.aperture < 1
                ? settings.aperture.toFixed(2)
                : settings.aperture.toFixed(1)
            }
            inputPlaceholder="e.g. 2.8"
            onCommitDirectInput={(raw) => {
              const num = Number(raw.replace(/^f\/?/i, '').trim());
              if (Number.isFinite(num)) {
                onUpdate({ aperture: Math.max(0.5, Math.min(32, num <= 0 ? 0.5 : num)) });
              }
            }}
            helperTag={
              settings.aperture <= 2.2
                ? 'Creamy Bokeh'
                : settings.aperture <= 5.6
                ? 'Balanced'
                : 'Deep Sharp'
            }
            badge={
              isHighlighted('aperture') ? (
                <span className="px-1.5 py-0.2 rounded-full bg-[#D97757] text-white text-[9.5px] font-semibold">
                  Try
                </span>
              ) : undefined
            }
            accent="terracotta"
            leftLabel="f/0.5 (Ultra Wide)"
            centerLabel="f/4.0"
            rightLabel="f/32 (Pinpoint)"
            highlighted={isHighlighted('aperture')}
          />

          {/* SHUTTER SPEED: Continuous 30s -> Camera Max + Direct Fraction/Decimal Input */}
          <LiquidGlassSlider
            label="Shutter Speed"
            ariaLabel="Shutter speed continuous slider"
            icon={<Timer className="w-4 h-4 text-[#3D7A5A] shrink-0" />}
            normalizedValue={shutterNorm}
            onChangeNormalized={(n) => {
              const rawSec = fromLogNorm(1 - n, fastestShutter, 30);
              const cleanSec =
                rawSec >= 1
                  ? Number(rawSec.toFixed(1))
                  : rawSec >= 0.35
                  ? Number(rawSec.toFixed(2))
                  : 1 / Math.max(2, Math.round(1 / rawSec));
              onUpdate({ shutterSeconds: cleanSec });
            }}
            displayValue={formatShutter(settings.shutterSeconds)}
            editInitialValue={formatShutter(settings.shutterSeconds).replace(/s$/, '')}
            inputPlaceholder="1/320 or 2.5"
            onCommitDirectInput={(raw) => {
              const parsed = parseShutterInput(raw, fastestShutter, 30);
              if (parsed !== null) {
                onUpdate({ shutterSeconds: parsed });
              }
            }}
            helperTag={
              settings.shutterSeconds >= 0.25
                ? 'Silky Motion'
                : settings.shutterSeconds <= 1 / 1000
                ? 'Action Freeze'
                : 'Everyday'
            }
            badge={
              isHighlighted('shutter') ? (
                <span className="px-1.5 py-0.2 rounded-full bg-[#3D7A5A] text-white text-[9.5px] font-semibold">
                  Try
                </span>
              ) : undefined
            }
            accent="sage"
            leftLabel="30s (Trails)"
            centerLabel={`Safe: ${formatShutter(telemetry.handheldSafeShutterSec)}`}
            rightLabel={formatShutter(fastestShutter)}
            highlighted={isHighlighted('shutter')}
          />

          {/* ISO: Continuous 50 -> Native Max + Direct Integer Input */}
          <LiquidGlassSlider
            label="ISO (Sensor Gain)"
            ariaLabel="ISO sensitivity continuous slider"
            icon={<Gauge className="w-4 h-4 text-[#D97757] shrink-0" />}
            normalizedValue={isoNorm}
            onChangeNormalized={(n) => {
              const raw = fromLogNorm(n, minIso, maxIso);
              const step = raw < 200 ? 5 : raw < 1000 ? 10 : raw < 6400 ? 50 : 200;
              const clean = Math.max(minIso, Math.min(maxIso, Math.round(raw / step) * step));
              onUpdate({ iso: clean });
            }}
            displayValue={`ISO ${settings.iso}`}
            editInitialValue={String(settings.iso)}
            inputPlaceholder="e.g. 640"
            onCommitDirectInput={(raw) => {
              const num = Number(raw.replace(/^iso\s*/i, '').trim());
              if (Number.isFinite(num)) {
                onUpdate({ iso: Math.max(minIso, Math.min(maxIso, Math.round(num <= 0 ? minIso : num))) });
              }
            }}
            helperTag={
              telemetry.noiseLevel < 0.25
                ? 'Clean'
                : telemetry.noiseLevel < 0.55
                ? 'Light Grain'
                : 'High Grain'
            }
            badge={
              telemetry.isAtDualBaseIsoSweetSpot ? (
                <span className="px-1.5 py-0.2 rounded-full bg-[#EEF6F1] text-[#2D6146] text-[9.5px] font-semibold">
                  Base ISO
                </span>
              ) : undefined
            }
            accent="terracotta"
            leftLabel={`ISO ${minIso}`}
            centerLabel={`Dual Base: ${camera.dualBaseIso[0]} / ${camera.dualBaseIso[1]}`}
            rightLabel={`ISO ${maxIso.toLocaleString()}`}
            highlighted={isHighlighted('iso')}
          />
        </div>

        {/* Continuous Optics Sliders: Focal Length + Focus Distance */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <LiquidGlassSlider
            compact
            label="Focal Length"
            ariaLabel="Focal length continuous slider"
            icon={<Video className="w-3.5 h-3.5 text-[#D97757] shrink-0" />}
            normalizedValue={focalNorm}
            onChangeNormalized={(n) => {
              const mm = Math.round(fromLogNorm(n, 10, 600));
              onUpdate({ focalLengthMm: mm });
            }}
            displayValue={`${settings.focalLengthMm}mm`}
            editInitialValue={String(settings.focalLengthMm)}
            inputPlaceholder="e.g. 35"
            onCommitDirectInput={(raw) => {
              const num = Number(raw.replace(/mm$/i, '').trim());
              if (Number.isFinite(num)) {
                onUpdate({ focalLengthMm: Math.max(10, Math.min(600, Math.round(num <= 0 ? 10 : num))) });
              }
            }}
            accent="terracotta"
            leftLabel="10mm"
            centerLabel={`${telemetry.effectiveFocalMm}mm eq`}
            rightLabel="600mm"
            highlighted={isHighlighted('focal')}
          />

          <LiquidGlassSlider
            compact
            label="Focus Distance"
            ariaLabel="Focus distance continuous slider"
            icon={<Focus className="w-3.5 h-3.5 text-[#3D7A5A] shrink-0" />}
            normalizedValue={focusNorm}
            onChangeNormalized={(n) => {
              const d = fromLogNorm(n, 0.3, 60);
              const clean = d < 10 ? Number(d.toFixed(1)) : Math.round(d);
              onUpdate({ focusDistanceM: clean });
            }}
            displayValue={formatDistance(settings.focusDistanceM)}
            editInitialValue={settings.focusDistanceM >= 55 ? 'inf' : String(settings.focusDistanceM)}
            inputPlaceholder="e.g. 2.8 or inf"
            onCommitDirectInput={(raw) => {
              const t = raw.trim().toLowerCase().replace(/m$/g, '');
              if (t === 'inf' || t === 'infinity' || t === '∞') {
                onUpdate({ focusDistanceM: 60 });
                return;
              }
              const num = Number(t);
              if (Number.isFinite(num)) {
                onUpdate({ focusDistanceM: Math.max(0.3, Math.min(60, num <= 0 ? 0.3 : num)) });
              }
            }}
            accent="sage"
            leftLabel="0.3m Macro"
            centerLabel={`FOV ${telemetry.horizontalFovDeg}°`}
            rightLabel="∞ Infinity"
            highlighted={isHighlighted('focus')}
          />
        </div>

        {/* Autofocus Brain with Gliding Liquid Glass Segmented Mode Control */}
        <div
          className={`rounded-[20px] p-3 border transition-all space-y-2.5 liquid-glass-subcard ${
            isHighlighted('af') ? 'ring-2 ring-[#D97757]/32 border-[#EABEA9]' : 'border-white/80'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#141413] flex items-center gap-1.5">
              <ScanEye className="w-4 h-4 text-[#3D7A5A]" />
              Autofocus & Sony AI
            </span>
            {camera.hasAIChip && (
              <span className="px-2 py-0.5 rounded-full bg-[#FDF3EE]/90 border border-[#F1D4C6] text-[#9E482B] text-[10px] font-semibold flex items-center gap-1">
                <Cpu className="w-3 h-3" /> AI Chip
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10.5px] text-[#6F6D66] font-semibold w-11">Mode</span>
            <LiquidGlassSegmented<AFMode>
              ariaLabel="Autofocus mode"
              value={settings.afMode}
              onChange={(mode) => onUpdate({ afMode: mode })}
              options={[
                { value: 'AF-S', label: 'AF-S' },
                { value: 'AF-C', label: 'AF-C' },
                { value: 'MF', label: 'MF' },
              ]}
            />
            {settings.afMode === 'MF' && (
              <button
                type="button"
                onClick={() => {
                  void hapticSelection();
                  onUpdate({ showFocusPeaking: !settings.showFocusPeaking });
                }}
                className={`ml-auto px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition cursor-pointer ios-press ${
                  settings.showFocusPeaking
                    ? 'bg-[#3D7A5A] text-white shadow-xs'
                    : 'liquid-glass-pill text-[#6F6D66]'
                }`}
              >
                Peaking {settings.showFocusPeaking ? 'ON' : 'OFF'}
              </button>
            )}
          </div>

          {settings.afMode !== 'MF' && (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] text-[#6F6D66] font-semibold w-11">Area</span>
                {afAreas.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => {
                      void hapticSelection();
                      onUpdate({ afArea: area });
                    }}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition cursor-pointer ios-press ${
                      settings.afArea === area
                        ? 'bg-[#3D7A5A] text-white shadow-xs'
                        : 'liquid-glass-pill text-[#5E5D59] hover:text-[#141413]'
                    }`}
                  >
                    {area}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] text-[#6F6D66] font-semibold w-11">Detect</span>
                {subjectTypes.map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => {
                      void hapticSelection();
                      onUpdate({ subjectDetect: subj });
                    }}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition cursor-pointer ios-press ${
                      settings.subjectDetect === subj
                        ? 'bg-[#D97757] text-white shadow-xs'
                        : 'liquid-glass-pill text-[#5E5D59] hover:text-[#141413]'
                    }`}
                  >
                    {subj}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* White Balance Continuous Spectrum Slider & Metering */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <LiquidGlassSlider
            compact
            label="White Balance"
            ariaLabel="White balance Kelvin continuous slider"
            icon={<Sun className="w-3.5 h-3.5 text-[#D97757] shrink-0" />}
            normalizedValue={wbNorm}
            onChangeNormalized={(n) => {
              const k = Math.round((2000 + n * 8000) / 50) * 50;
              onUpdate({ whiteBalanceK: k });
            }}
            displayValue={`${settings.whiteBalanceK}K`}
            editInitialValue={String(settings.whiteBalanceK)}
            inputPlaceholder="e.g. 5500"
            onCommitDirectInput={(raw) => {
              const num = Number(raw.replace(/k$/i, '').trim());
              if (Number.isFinite(num)) {
                onUpdate({ whiteBalanceK: Math.max(2000, Math.min(10000, Math.round(num))) });
              }
            }}
            accent="spectrum"
            leftLabel="2000K Cool"
            centerLabel="5500K"
            rightLabel="10000K Warm"
            highlighted={isHighlighted('wb')}
          />

          <div
            className={`rounded-[20px] p-2.5 border transition-all liquid-glass-subcard flex flex-col justify-between ${
              isHighlighted('metering') ? 'ring-2 ring-[#D97757]/32 border-[#EABEA9]' : 'border-white/80'
            }`}
          >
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
                  className={`py-1.5 px-2 rounded-full text-[10.5px] font-semibold transition cursor-pointer ios-press ${
                    settings.meteringMode === m
                      ? 'bg-[#141413] text-[#FAF9F5] shadow-xs'
                      : 'liquid-glass-pill text-[#5E5D59] hover:text-[#141413]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Hardware & Field Extras with Gliding Liquid Glass Segmented Controls */}
        <div
          className={`rounded-[20px] p-3 border transition-all space-y-2.5 liquid-glass-subcard ${
            isHighlighted('nd') || isHighlighted('tripod')
              ? 'ring-2 ring-[#3D7A5A]/30 border-[#BBD9C7]'
              : 'border-white/80'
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
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition ios-press ${
                camera.ibisStops === 0
                  ? 'bg-[#EAE7DF]/70 text-[#A6A298] border border-white/60 cursor-not-allowed'
                  : settings.ibisEnabled
                  ? 'bg-[#3D7A5A] text-white cursor-pointer shadow-xs'
                  : 'liquid-glass-pill text-[#5E5D59] cursor-pointer'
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
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition cursor-pointer ios-press ${
                settings.tripodMounted
                  ? 'bg-[#D97757] text-white shadow-xs'
                  : 'liquid-glass-pill text-[#5E5D59]'
              }`}
            >
              Tripod: {settings.tripodMounted ? 'Mounted' : 'Handheld'}
            </button>

            <LiquidGlassSegmented<NDFilter>
              ariaLabel="ND filter strength"
              value={settings.ndFilterStops}
              onChange={(nd) => onUpdate({ ndFilterStops: nd })}
              options={[
                { value: 0, label: 'No ND' },
                { value: 3, label: 'ND8' },
                { value: 6, label: 'ND64' },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/6">
            <span className="text-[10.5px] font-semibold text-[#6F6D66]">Shutter Type</span>
            {camera.hasGlobalShutter ? (
              <span className="px-2.5 py-0.5 rounded-full bg-[#EEF6F1] text-[#2D6146] text-[10.5px] font-bold">
                Global Shutter Active (0.0ms)
              </span>
            ) : (
              <LiquidGlassSegmented<ShutterType>
                ariaLabel="Shutter mechanism"
                value={settings.shutterType}
                onChange={(t) => handleShutterTypeChange(t)}
                options={[
                  {
                    value: 'mechanical',
                    label: camera.maxMechShutterDenom === 0 ? 'Mech (None)' : 'Mechanical',
                    disabled: camera.maxMechShutterDenom === 0,
                  },
                  { value: 'electronic', label: 'Electronic' },
                ]}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
