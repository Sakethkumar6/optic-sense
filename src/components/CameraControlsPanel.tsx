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
  Focus,
  Gauge,
  ScanEye,
  SlidersHorizontal,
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

  const apertureNorm = toLogNorm(settings.aperture, 0.5, 32);
  const shutterNorm = 1 - toLogNorm(settings.shutterSeconds, fastestShutter, 30);
  const isoNorm = toLogNorm(settings.iso, minIso, maxIso);
  const focalNorm = toLogNorm(settings.focalLengthMm, 10, 600);
  const focusNorm = toLogNorm(settings.focusDistanceM, 0.3, 60);
  const wbNorm = (settings.whiteBalanceK - 2000) / (10000 - 2000);

  const isHighlighted = (key: string) => highlightedControls.includes(key);

  const afAreas: AFArea[] = ['Wide', 'Zone', 'Center', 'Spot', 'Tracking'];
  const subjectTypes: SubjectDetect[] = ['Off', 'Human', 'Animal/Bird', 'Vehicle'];

  const handleShutterTypeChange = (type: ShutterType) => {
    const nextFastest = getFastestShutterSeconds(camera, type);
    onUpdate({
      shutterType: type,
      shutterSeconds: Math.max(nextFastest, settings.shutterSeconds),
    });
  };

  return (
    <div className="surface-panel rounded-[24px] overflow-hidden">
      {/* Clean Header Bar — Sentence Case, Consistent Icon Weight */}
      <div className="px-5 py-3.5 border-b border-[#E5E1D6] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal strokeWidth={1.75} className="w-4 h-4 text-[#A34424]" />
          <h2 className="text-[14px] font-semibold text-[#1A1917]">Camera dials</h2>
        </div>
        <span className="text-xs text-[#57554F]">Glide or tap any value to type</span>
      </div>

      {/* Single Flat Unified Body with Crisp 1px Hairlines (Zero Nested Card Cages!) */}
      <div className="px-5 divide-y divide-[#EAE6DC]">
        {/* Section 1: Exposure Triangle */}
        <div className="py-1 divide-y divide-[#F0ECE2]">
          <LiquidGlassSlider
            label="Aperture"
            ariaLabel="Aperture f-stop continuous slider"
            icon={<Aperture strokeWidth={1.75} className="w-4 h-4 text-[#A34424]" />}
            normalizedValue={apertureNorm}
            onChangeNormalized={(n) => {
              const raw = fromLogNorm(n, 0.5, 32);
              const rounded = raw < 1 ? Number(raw.toFixed(2)) : Number(raw.toFixed(1));
              onUpdate({ aperture: rounded });
            }}
            displayValue={formatAperture(settings.aperture)}
            editInitialValue={
              settings.aperture < 1 ? settings.aperture.toFixed(2) : settings.aperture.toFixed(1)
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
                ? 'Shallow bokeh'
                : settings.aperture <= 5.6
                ? 'Balanced'
                : 'Deep focus'
            }
            accent="terracotta"
            leftLabel="f/0.5"
            centerLabel="f/4.0"
            rightLabel="f/32"
            highlighted={isHighlighted('aperture')}
          />

          <LiquidGlassSlider
            label="Shutter speed"
            ariaLabel="Shutter speed continuous slider"
            icon={<Timer strokeWidth={1.75} className="w-4 h-4 text-[#27583E]" />}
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
                ? 'Silky flow'
                : settings.shutterSeconds <= 1 / 1000
                ? 'Action freeze'
                : 'Everyday'
            }
            accent="sage"
            leftLabel="30s"
            centerLabel={`Handheld safe ${formatShutter(telemetry.handheldSafeShutterSec)}`}
            rightLabel={formatShutter(fastestShutter)}
            highlighted={isHighlighted('shutter')}
          />

          <LiquidGlassSlider
            label="ISO sensitivity"
            ariaLabel="ISO sensitivity continuous slider"
            icon={<Gauge strokeWidth={1.75} className="w-4 h-4 text-[#A34424]" />}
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
                onUpdate({
                  iso: Math.max(minIso, Math.min(maxIso, Math.round(num <= 0 ? minIso : num))),
                });
              }
            }}
            helperTag={
              telemetry.isAtDualBaseIsoSweetSpot
                ? 'Dual base sweet spot'
                : telemetry.noiseLevel < 0.25
                ? 'Clean shadows'
                : telemetry.noiseLevel < 0.55
                ? 'Light grain'
                : 'High grain'
            }
            accent="terracotta"
            leftLabel={`ISO ${minIso}`}
            centerLabel={`Base ${camera.dualBaseIso[0]} / ${camera.dualBaseIso[1]}`}
            rightLabel={`ISO ${maxIso.toLocaleString()}`}
            highlighted={isHighlighted('iso')}
          />
        </div>

        {/* Section 2: Optics (Focal Length + Focus Distance) */}
        <div className="py-1 grid grid-cols-1 sm:grid-cols-2 sm:gap-5 divide-y sm:divide-y-0 divide-[#F0ECE2]">
          <LiquidGlassSlider
            compact
            label="Focal length"
            ariaLabel="Focal length continuous slider"
            icon={<Video strokeWidth={1.75} className="w-4 h-4 text-[#A34424]" />}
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
            label="Focus distance"
            ariaLabel="Focus distance continuous slider"
            icon={<Focus strokeWidth={1.75} className="w-4 h-4 text-[#27583E]" />}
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
            leftLabel="0.3m"
            centerLabel={`FOV ${telemetry.horizontalFovDeg}°`}
            rightLabel="∞"
            highlighted={isHighlighted('focus')}
          />
        </div>

        {/* Section 3: Autofocus & Sony Subject Recognition */}
        <div
          className={`py-3.5 space-y-2.5 ${
            isHighlighted('af') ? 'px-3 -mx-3 rounded-2xl bg-[#FCF1EB]/65' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ScanEye strokeWidth={1.75} className="w-4 h-4 text-[#27583E]" />
              <span className="text-[13px] font-semibold text-[#1A1917]">Autofocus</span>
            </div>
            <span className="text-xs text-[#57554F]">
              {camera.hasAIChip ? 'Dedicated Sony AI chip' : `${camera.afPoints} phase points`}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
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
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ios-press ${
                  settings.showFocusPeaking
                    ? 'bg-[#387354] text-white'
                    : 'bg-[#F3F0E7] text-[#57554F] border border-[#E5E1D6]'
                }`}
              >
                Focus peaking: {settings.showFocusPeaking ? 'On' : 'Off'}
              </button>
            )}
          </div>

          {settings.afMode !== 'MF' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-[#57554F] font-medium">Focus area</span>
                <select
                  aria-label="Focus area"
                  value={settings.afArea}
                  onChange={(e) => {
                    void hapticSelection();
                    onUpdate({ afArea: e.target.value as AFArea });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#F3F0E7] border border-[#E5E1D6] text-[13px] font-medium text-[#1A1917] focus:outline-none focus:border-[#D97757] cursor-pointer"
                >
                  {afAreas.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs text-[#57554F] font-medium">Subject detection</span>
                <select
                  aria-label="Subject detection"
                  value={settings.subjectDetect}
                  onChange={(e) => {
                    void hapticSelection();
                    onUpdate({ subjectDetect: e.target.value as SubjectDetect });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#F3F0E7] border border-[#E5E1D6] text-[13px] font-medium text-[#1A1917] focus:outline-none focus:border-[#D97757] cursor-pointer"
                >
                  {subjectTypes.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj === 'Off' ? 'Off (Standard)' : `${subj} Eye AF`}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>

        {/* Section 4: White Balance & Metering */}
        <div className="py-1 space-y-2">
          <LiquidGlassSlider
            compact
            label="White balance"
            ariaLabel="White balance Kelvin continuous slider"
            icon={<Sun strokeWidth={1.75} className="w-4 h-4 text-[#A34424]" />}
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
            leftLabel="2000K cool"
            centerLabel="5500K daylight"
            rightLabel="10000K warm"
            highlighted={isHighlighted('wb')}
          />

          <div
            className={`pb-3 flex flex-wrap items-center justify-between gap-2 ${
              isHighlighted('metering') ? 'px-3 -mx-3 py-2 rounded-2xl bg-[#FCF1EB]/65' : ''
            }`}
          >
            <span className="text-[13px] font-semibold text-[#1A1917]">Metering</span>
            <LiquidGlassSegmented<MeteringMode>
              ariaLabel="Metering mode"
              value={settings.meteringMode}
              onChange={(m) => onUpdate({ meteringMode: m })}
              options={[
                { value: 'Multi', label: 'Multi' },
                { value: 'Center', label: 'Center' },
                { value: 'Spot', label: 'Spot' },
                { value: 'Highlight', label: 'Highlight' },
              ]}
            />
          </div>
        </div>

        {/* Section 5: Stabilization, ND Filter & Shutter Mechanism */}
        <div
          className={`py-3.5 space-y-3 ${
            isHighlighted('nd') || isHighlighted('tripod')
              ? 'px-3 -mx-3 rounded-2xl bg-[#ECF5F0]/70'
              : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-[#1A1917]">ND filter</span>
            <LiquidGlassSegmented<NDFilter>
              ariaLabel="ND filter strength"
              value={settings.ndFilterStops}
              onChange={(nd) => onUpdate({ ndFilterStops: nd })}
              options={[
                { value: 0, label: 'No ND' },
                { value: 3, label: 'ND8 (-3)' },
                { value: 6, label: 'ND64 (-6)' },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-[#1A1917]">Support</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={camera.ibisStops === 0}
                onClick={() => {
                  void hapticSelection();
                  onUpdate({ ibisEnabled: !settings.ibisEnabled });
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold ios-press ${
                  camera.ibisStops === 0
                    ? 'bg-[#F3F0E7] text-[#8E8A80] cursor-not-allowed'
                    : settings.ibisEnabled
                    ? 'bg-[#387354] text-white cursor-pointer'
                    : 'bg-[#F3F0E7] text-[#57554F] border border-[#E5E1D6] cursor-pointer'
                }`}
              >
                IBIS {camera.ibisStops > 0 ? (settings.ibisEnabled ? `On (${camera.ibisStops}st)` : 'Off') : 'None'}
              </button>

              <button
                type="button"
                onClick={() => {
                  void hapticSelection();
                  onUpdate({ tripodMounted: !settings.tripodMounted });
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ios-press ${
                  settings.tripodMounted
                    ? 'bg-[#D97757] text-white'
                    : 'bg-[#F3F0E7] text-[#57554F] border border-[#E5E1D6]'
                }`}
              >
                {settings.tripodMounted ? 'Tripod mounted' : 'Handheld'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-[#1A1917]">Shutter type</span>
            {camera.hasGlobalShutter ? (
              <span className="text-xs font-semibold text-[#27583E]">
                Global shutter active (0.0ms)
              </span>
            ) : (
              <LiquidGlassSegmented<ShutterType>
                ariaLabel="Shutter mechanism"
                value={settings.shutterType}
                onChange={(t) => handleShutterTypeChange(t)}
                options={[
                  {
                    value: 'mechanical',
                    label: camera.maxMechShutterDenom === 0 ? 'None' : 'Mechanical',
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
