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
import { CameraOpticalCutaway } from './CameraOpticalCutaway';
import { LiquidGlassSlider } from './LiquidGlassSlider';
import { LiquidGlassSegmented } from './LiquidGlassSegmented';
import {
  Aperture,
  Cpu,
  Focus,
  Gauge,
  ScanEye,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Timer,
  Video,
} from 'lucide-react';

interface JourneySpecsViewProps {
  camera: SonyCameraSpec;
  settings: CameraSettings;
  telemetry: OpticalTelemetry;
  shutterPulseKey: number;
  onUpdateSettings: (patch: Partial<CameraSettings>) => void;
  onJumpToLiveShoot: () => void;
}

function toLogNorm(val: number, min: number, max: number): number {
  const safeVal = Math.max(min, Math.min(max, val));
  return (Math.log(safeVal) - Math.log(min)) / (Math.log(max) - Math.log(min));
}

function fromLogNorm(norm: number, min: number, max: number): number {
  const clamped = Math.max(0, Math.min(1, norm));
  return Math.exp(Math.log(min) + clamped * (Math.log(max) - Math.log(min)));
}

const AF_AREAS: AFArea[] = ['Wide', 'Zone', 'Center', 'Spot', 'Tracking'];
const SUBJECT_TYPES: SubjectDetect[] = ['Off', 'Human', 'Animal/Bird', 'Vehicle'];

export const JourneySpecsView: React.FC<JourneySpecsViewProps> = ({
  camera,
  settings,
  telemetry,
  shutterPulseKey,
  onUpdateSettings,
  onJumpToLiveShoot,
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

  const handleShutterTypeChange = (type: ShutterType) => {
    const nextFastest = getFastestShutterSeconds(camera, type);
    onUpdateSettings({
      shutterType: type,
      shutterSeconds: Math.max(nextFastest, settings.shutterSeconds),
    });
  };

  return (
    <div className="space-y-4">
      {/* ==================================================================== */}
      {/* 1. ACTIVE SONY CAMERA SPECS HERO (SWITCH CAMERA IN TOP-RIGHT HEADER) */}
      {/* ==================================================================== */}
      <section className="glass-panel rounded-[28px] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="px-3 py-1 rounded-full text-xs font-bold text-white shadow-xs"
                style={{
                  background:
                    camera.sensorFormat === 'APS-C'
                      ? 'linear-gradient(135deg, #E56A43, #D04868)'
                      : 'linear-gradient(135deg, #5B46B3, #128A8A)',
                }}
              >
                {camera.sensorFormat} · {camera.cropFactor}× crop
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#E3F8F0]/90 text-xs font-semibold text-[#156E4C]">
                {camera.highlightBadge}
              </span>
            </div>

            <h1 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#171514]">
              {camera.name}
            </h1>
            <p className="text-sm text-[#4C4943] max-w-[60ch]">
              {camera.tagline}. Switch Sony bodies anytime from the top-right selector.
            </p>
          </div>

          <button
            type="button"
            onClick={onJumpToLiveShoot}
            className="self-start sm:self-auto px-5 py-2.5 rounded-full bg-gradient-to-r from-[#E56A43] via-[#D04868] to-[#5B46B3] text-white text-xs sm:text-[13px] font-bold inline-flex items-center gap-2 shadow-[0_8px_24px_rgba(229,106,67,0.34)] cursor-pointer ios-press shrink-0"
          >
            <Sparkles strokeWidth={1.9} className="w-4 h-4" />
            Live Multi-Shot Shoot
          </button>
        </div>

        {/* 6 Color-Coded Core Hardware Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 tabular-nums">
          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#FFE4D9]/90 to-[#FFF4EE]/80 border border-white/90">
            <div className="text-[11px] font-bold text-[#A33D1E]">Sensor</div>
            <div className="text-lg font-extrabold text-[#171514] mt-0.5">{camera.megapixels}MP</div>
            <div className="text-[11px] text-[#4C4943]">
              {camera.sensorWidthMm}×{camera.sensorHeightMm}mm
            </div>
          </div>

          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#DDF6ED]/90 to-[#F0FBF7]/80 border border-white/90">
            <div className="text-[11px] font-bold text-[#156E4C]">IBIS</div>
            <div className="text-lg font-extrabold text-[#171514] mt-0.5">
              {camera.ibisStops > 0 ? `${camera.ibisStops} stops` : 'None'}
            </div>
            <div className="text-[11px] text-[#4C4943]">
              Safe {formatShutter(telemetry.handheldSafeShutterSec)}
            </div>
          </div>

          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#EAE4FF]/90 to-[#F6F3FF]/80 border border-white/90">
            <div className="text-[11px] font-bold text-[#473399]">Autofocus</div>
            <div className="text-lg font-extrabold text-[#171514] mt-0.5">{camera.afPoints} pts</div>
            <div className="text-[11px] text-[#4C4943]">
              {camera.hasAIChip ? 'AI Subject Chip' : `${camera.afCoveragePercent}% frame`}
            </div>
          </div>

          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#DCF4F6]/90 to-[#EFFBFC]/80 border border-white/90">
            <div className="text-[11px] font-bold text-[#0E6B6B]">Dual Base ISO</div>
            <div className="text-lg font-extrabold text-[#171514] mt-0.5">
              {camera.dualBaseIso[0]} / {camera.dualBaseIso[1]}
            </div>
            <div className="text-[11px] text-[#4C4943]">
              Max {camera.nativeIsoMax.toLocaleString()}
            </div>
          </div>

          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#FFF0D4]/90 to-[#FFF9EC]/80 border border-white/90">
            <div className="text-[11px] font-bold text-[#9C5C08]">Dynamic Range</div>
            <div className="text-lg font-extrabold text-[#171514] mt-0.5">
              {camera.dynamicRangeStops} EV
            </div>
            <div className="text-[11px] text-[#4C4943]">AF floor {camera.lowLightEvLimit} EV</div>
          </div>

          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#FFE0EC]/90 to-[#FFF3F7]/80 border border-white/90">
            <div className="text-[11px] font-bold text-[#A3294D]">Burst & Readout</div>
            <div className="text-lg font-extrabold text-[#171514] mt-0.5">{camera.maxBurstFps} fps</div>
            <div className="text-[11px] text-[#4C4943]">
              {camera.hasGlobalShutter ? '0ms Global' : `${camera.rollingShutterMs}ms`}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-white font-semibold text-[#171514]">
            <Cpu strokeWidth={1.75} className="w-3.5 h-3.5 text-[#5B46B3]" />
            {camera.processor}
          </span>
          {camera.weatherSealed && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-white font-semibold text-[#156E4C]">
              <Shield strokeWidth={1.75} className="w-3.5 h-3.5 text-[#1F9668]" />
              Weather sealed ({camera.weightGrams}g)
            </span>
          )}
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 2. LIVE OPTICAL PATH CUTAWAY                                         */}
      {/* ==================================================================== */}
      <CameraOpticalCutaway
        camera={camera}
        settings={settings}
        telemetry={telemetry}
        highlightPart="overview"
        shutterPulseKey={shutterPulseKey}
      />

      {/* ==================================================================== */}
      {/* 3. CAMERA SETTINGS & CONTINUOUS OPTICAL DIALS                        */}
      {/* ==================================================================== */}
      <section className="glass-panel rounded-[28px] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-black/8 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal strokeWidth={1.8} className="w-4 h-4 text-[#E56A43]" />
            <h2 className="text-[15px] font-bold text-[#171514]">Camera settings & optical dials</h2>
          </div>
          <span className="text-xs font-medium text-[#4C4943]">
            Smooth glide · Tap any value to type directly
          </span>
        </div>

        {/* Live Optical Readout Strip */}
        <div className="px-5 py-3 bg-gradient-to-r from-[#FFF0E8]/70 via-[#EAE4FF]/55 to-[#DEF6F1]/70 border-b border-black/6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
          <div>
            <div className="text-[#4C4943] font-medium">Sharp depth of field</div>
            <div className="text-[13.5px] font-bold text-[#B84220] mt-0.5">
              {formatDistance(telemetry.dofNearM)} → {formatDistance(telemetry.dofFarM)}
            </div>
          </div>
          <div>
            <div className="text-[#4C4943] font-medium">Hyperfocal point</div>
            <div className="text-[13.5px] font-bold text-[#156E4C] mt-0.5">
              {formatDistance(telemetry.hyperfocalM)}
            </div>
          </div>
          <div>
            <div className="text-[#4C4943] font-medium">35mm equiv. lens</div>
            <div className="text-[13.5px] font-bold text-[#473399] mt-0.5">
              {telemetry.effectiveFocalMm}mm · f/{telemetry.equivAperture}
            </div>
          </div>
          <div>
            <div className="text-[#4C4943] font-medium">Field of view</div>
            <div className="text-[13.5px] font-bold text-[#0E6B6B] mt-0.5">
              {telemetry.horizontalFovDeg}° horizontal
            </div>
          </div>
        </div>

        {/* Continuous Dials Grid */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-x-7 divide-y lg:divide-y-0 divide-black/6">
          <div className="divide-y divide-black/6">
            <LiquidGlassSlider
              label="Aperture"
              ariaLabel="Aperture f-stop continuous slider"
              icon={<Aperture strokeWidth={1.85} className="w-4 h-4 text-[#E56A43]" />}
              normalizedValue={apertureNorm}
              onChangeNormalized={(n) => {
                const raw = fromLogNorm(n, 0.5, 32);
                const rounded = raw < 1 ? Number(raw.toFixed(2)) : Number(raw.toFixed(1));
                onUpdateSettings({ aperture: rounded });
              }}
              displayValue={formatAperture(settings.aperture)}
              editInitialValue={
                settings.aperture < 1 ? settings.aperture.toFixed(2) : settings.aperture.toFixed(1)
              }
              inputPlaceholder="e.g. 2.8"
              onCommitDirectInput={(raw) => {
                const num = Number(raw.replace(/^f\/?/i, '').trim());
                if (Number.isFinite(num)) {
                  onUpdateSettings({ aperture: Math.max(0.5, Math.min(32, num <= 0 ? 0.5 : num)) });
                }
              }}
              helperTag={
                settings.aperture <= 2.2
                  ? 'Shallow bokeh'
                  : settings.aperture <= 5.6
                  ? 'Balanced'
                  : 'Deep focus'
              }
              accent="coral"
              leftLabel="f/0.5"
              centerLabel="f/4.0"
              rightLabel="f/32"
            />

            <LiquidGlassSlider
              label="Shutter speed"
              ariaLabel="Shutter speed continuous slider"
              icon={<Timer strokeWidth={1.85} className="w-4 h-4 text-[#1F9668]" />}
              normalizedValue={shutterNorm}
              onChangeNormalized={(n) => {
                const rawSec = fromLogNorm(1 - n, fastestShutter, 30);
                const cleanSec =
                  rawSec >= 1
                    ? Number(rawSec.toFixed(1))
                    : rawSec >= 0.35
                    ? Number(rawSec.toFixed(2))
                    : 1 / Math.max(2, Math.round(1 / rawSec));
                onUpdateSettings({ shutterSeconds: cleanSec });
              }}
              displayValue={formatShutter(settings.shutterSeconds)}
              editInitialValue={formatShutter(settings.shutterSeconds).replace(/s$/, '')}
              inputPlaceholder="1/320 or 2.5"
              onCommitDirectInput={(raw) => {
                const parsed = parseShutterInput(raw, fastestShutter, 30);
                if (parsed !== null) onUpdateSettings({ shutterSeconds: parsed });
              }}
              helperTag={
                settings.shutterSeconds >= 0.25
                  ? 'Long exposure'
                  : settings.shutterSeconds <= 1 / 1000
                  ? 'Action freeze'
                  : 'Handheld crisp'
              }
              accent="emerald"
              leftLabel="30s"
              centerLabel={`Safe ${formatShutter(telemetry.handheldSafeShutterSec)}`}
              rightLabel={formatShutter(fastestShutter)}
            />

            <LiquidGlassSlider
              label="ISO sensitivity"
              ariaLabel="ISO sensitivity continuous slider"
              icon={<Gauge strokeWidth={1.85} className="w-4 h-4 text-[#5B46B3]" />}
              normalizedValue={isoNorm}
              onChangeNormalized={(n) => {
                const raw = fromLogNorm(n, minIso, maxIso);
                const step = raw < 200 ? 5 : raw < 1000 ? 10 : raw < 6400 ? 50 : 200;
                const clean = Math.max(minIso, Math.min(maxIso, Math.round(raw / step) * step));
                onUpdateSettings({ iso: clean });
              }}
              displayValue={`ISO ${settings.iso}`}
              editInitialValue={String(settings.iso)}
              inputPlaceholder="e.g. 800"
              onCommitDirectInput={(raw) => {
                const num = Number(raw.replace(/^iso\s*/i, '').trim());
                if (Number.isFinite(num)) {
                  onUpdateSettings({
                    iso: Math.max(minIso, Math.min(maxIso, Math.round(num <= 0 ? minIso : num))),
                  });
                }
              }}
              helperTag={
                telemetry.isAtDualBaseIsoSweetSpot
                  ? 'Dual base sweet spot'
                  : telemetry.noiseLevel < 0.3
                  ? 'Clean shadows'
                  : 'High gain'
              }
              accent="indigo"
              leftLabel={`ISO ${minIso}`}
              centerLabel={`Base ${camera.dualBaseIso[0]} / ${camera.dualBaseIso[1]}`}
              rightLabel={`ISO ${maxIso.toLocaleString()}`}
            />
          </div>

          <div className="divide-y divide-black/6">
            <LiquidGlassSlider
              label="Focal length"
              ariaLabel="Focal length continuous slider"
              icon={<Video strokeWidth={1.85} className="w-4 h-4 text-[#128A8A]" />}
              normalizedValue={focalNorm}
              onChangeNormalized={(n) => {
                const mm = Math.round(fromLogNorm(n, 10, 600));
                onUpdateSettings({ focalLengthMm: mm });
              }}
              displayValue={`${settings.focalLengthMm}mm`}
              editInitialValue={String(settings.focalLengthMm)}
              inputPlaceholder="e.g. 35"
              onCommitDirectInput={(raw) => {
                const num = Number(raw.replace(/mm$/i, '').trim());
                if (Number.isFinite(num)) {
                  onUpdateSettings({ focalLengthMm: Math.max(10, Math.min(600, Math.round(num <= 0 ? 10 : num))) });
                }
              }}
              helperTag={`${telemetry.effectiveFocalMm}mm eq`}
              accent="teal"
              leftLabel="10mm wide"
              centerLabel={`FOV ${telemetry.horizontalFovDeg}°`}
              rightLabel="600mm tele"
            />

            <LiquidGlassSlider
              label="Focus distance"
              ariaLabel="Focus distance continuous slider"
              icon={<Focus strokeWidth={1.85} className="w-4 h-4 text-[#1F9668]" />}
              normalizedValue={focusNorm}
              onChangeNormalized={(n) => {
                const d = fromLogNorm(n, 0.3, 60);
                const clean = d < 10 ? Number(d.toFixed(1)) : Math.round(d);
                onUpdateSettings({ focusDistanceM: clean });
              }}
              displayValue={formatDistance(settings.focusDistanceM)}
              editInitialValue={settings.focusDistanceM >= 55 ? 'inf' : String(settings.focusDistanceM)}
              inputPlaceholder="e.g. 3.5 or inf"
              onCommitDirectInput={(raw) => {
                const t = raw.trim().toLowerCase().replace(/m$/g, '');
                if (t === 'inf' || t === 'infinity' || t === '∞') {
                  onUpdateSettings({ focusDistanceM: 60 });
                  return;
                }
                const num = Number(t);
                if (Number.isFinite(num)) {
                  onUpdateSettings({ focusDistanceM: Math.max(0.3, Math.min(60, num <= 0 ? 0.3 : num)) });
                }
              }}
              accent="emerald"
              leftLabel="0.3m macro"
              centerLabel="Subject plane"
              rightLabel="∞ infinity"
            />

            <LiquidGlassSlider
              label="White balance"
              ariaLabel="White balance Kelvin continuous slider"
              icon={<Sun strokeWidth={1.85} className="w-4 h-4 text-[#D98A1C]" />}
              normalizedValue={wbNorm}
              onChangeNormalized={(n) => {
                const k = Math.round((2000 + n * 8000) / 50) * 50;
                onUpdateSettings({ whiteBalanceK: k });
              }}
              displayValue={`${settings.whiteBalanceK}K`}
              editInitialValue={String(settings.whiteBalanceK)}
              inputPlaceholder="e.g. 5600"
              onCommitDirectInput={(raw) => {
                const num = Number(raw.replace(/k$/i, '').trim());
                if (Number.isFinite(num)) {
                  onUpdateSettings({ whiteBalanceK: Math.max(2000, Math.min(10000, Math.round(num))) });
                }
              }}
              accent="spectrum"
              leftLabel="2000K cool"
              centerLabel="5500K sun"
              rightLabel="10000K golden"
            />
          </div>
        </div>

        {/* Autofocus, Metering, ND Filter, IBIS & Shutter Type Controls */}
        <div className="px-5 py-4 border-t border-black/8 space-y-3.5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#4C4943] inline-flex items-center gap-1.5">
                <ScanEye strokeWidth={1.8} className="w-3.5 h-3.5 text-[#1F9668]" />
                Autofocus
              </span>
              <LiquidGlassSegmented<AFMode>
                ariaLabel="Autofocus mode"
                value={settings.afMode}
                onChange={(mode) => onUpdateSettings({ afMode: mode })}
                options={[
                  { value: 'AF-S', label: 'AF-S' },
                  { value: 'AF-C', label: 'AF-C' },
                  { value: 'MF', label: 'MF' },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#4C4943]">Metering</span>
              <LiquidGlassSegmented<MeteringMode>
                ariaLabel="Metering mode"
                value={settings.meteringMode}
                onChange={(m) => onUpdateSettings({ meteringMode: m })}
                options={[
                  { value: 'Multi', label: 'Multi' },
                  { value: 'Center', label: 'Center' },
                  { value: 'Spot', label: 'Spot' },
                  { value: 'Highlight', label: 'Highlight' },
                ]}
              />
            </div>
          </div>

          {settings.afMode !== 'MF' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="gear-label">
                Focus area
                <select
                  aria-label="Focus area"
                  value={settings.afArea}
                  onChange={(e) => {
                    void hapticSelection();
                    onUpdateSettings({ afArea: e.target.value as AFArea });
                  }}
                  className="gear-input cursor-pointer"
                >
                  {AF_AREAS.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
              </label>

              <label className="gear-label">
                Subject detection
                <select
                  aria-label="Subject detection"
                  value={settings.subjectDetect}
                  onChange={(e) => {
                    void hapticSelection();
                    onUpdateSettings({ subjectDetect: e.target.value as SubjectDetect });
                  }}
                  className="gear-input cursor-pointer"
                >
                  {SUBJECT_TYPES.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj === 'Off' ? 'Off (Standard)' : `${subj} Eye AF`}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-black/6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#4C4943]">ND filter</span>
              <LiquidGlassSegmented<NDFilter>
                ariaLabel="ND filter strength"
                value={settings.ndFilterStops}
                onChange={(nd) => onUpdateSettings({ ndFilterStops: nd })}
                options={[
                  { value: 0, label: 'None' },
                  { value: 3, label: 'ND8 (-3)' },
                  { value: 6, label: 'ND64 (-6)' },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={camera.ibisStops === 0}
                onClick={() => {
                  void hapticSelection();
                  onUpdateSettings({ ibisEnabled: !settings.ibisEnabled });
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold ios-press ${
                  camera.ibisStops === 0
                    ? 'bg-black/6 text-[#6B6760] cursor-not-allowed'
                    : settings.ibisEnabled
                    ? 'bg-gradient-to-r from-[#1F9668] to-[#128A8A] text-white shadow-xs cursor-pointer'
                    : 'liquid-glass-pill text-[#4C4943] cursor-pointer'
                }`}
              >
                IBIS {camera.ibisStops > 0 ? (settings.ibisEnabled ? `On (${camera.ibisStops}st)` : 'Off') : 'None'}
              </button>

              {camera.hasGlobalShutter ? (
                <span className="px-3 py-1.5 rounded-full bg-[#E3F8F0] text-xs font-bold text-[#156E4C]">
                  Global shutter (0.0ms)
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
      </section>
    </div>
  );
};
