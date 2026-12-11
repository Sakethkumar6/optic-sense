import { useMemo, useState } from 'react';
import { sceneDefaults, STUDIO_SCENES, type StudioScene } from '../data/studio';
import { ControlMonitor, StudioPreview } from './StudioPreview';
import type {
  AFArea,
  AFMode,
  CameraSettings,
  MeteringMode,
  NDFilter,
  ShutterType,
  SonyCameraSpec,
  SubjectDetect,
} from '../types/camera';
import {
  clampSettingsToCamera,
  computeOpticalTelemetry,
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
  ChevronDown,
  Focus,
  Gauge,
  ScanEye,
  RotateCcw,
  Sun,
  Timer,
  ZoomIn,
} from 'lucide-react';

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

export function JourneySpecsView({ camera }: { camera: SonyCameraSpec }) {
  const [scene, setScene] = useState(STUDIO_SCENES[0]);
  const [dials, setDials] = useState(() => sceneDefaults(scene, camera));
  const [pulse, setPulse] = useState(0);
  const settings = useMemo(() => clampSettingsToCamera(dials, camera), [dials, camera]);
  const telemetry = useMemo(
    () => computeOpticalTelemetry(settings, camera, scene.scenario),
    [settings, camera, scene]
  );
  const onUpdateSettings = (patch: Partial<CameraSettings>) =>
    setDials(prev => clampSettingsToCamera({ ...prev, ...patch }, camera));
  const selectScene = (next: StudioScene) => {
    setScene(next);
    setDials({ ...sceneDefaults(next, camera), showGrid: settings.showGrid });
  };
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
    <div className="studio">
      <div className="studio-grid">
        <StudioPreview scene={scene} settings={settings} telemetry={telemetry} onSelect={selectScene} onChange={onUpdateSettings} />
        <section className="controls glass-panel">
          <div className="controls-title">
            <ControlMonitor scene={scene} settings={settings} telemetry={telemetry} />
            <button className="reset-button ios-press" onClick={() => {
              void hapticSelection();
              setDials(sceneDefaults(scene, camera));
              setPulse(n => n + 1);
            }}>
              <RotateCcw key={pulse} size={16} /> Reset
            </button>
          </div>
          <div className="control-stack">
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
              accent="coral"
              leftLabel="f/0.5"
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
              accent="emerald"
              leftLabel="30s"
              rightLabel={formatShutter(fastestShutter)}
            />

            <LiquidGlassSlider
              label="ISO"
              ariaLabel="ISO sensitivity"
              icon={<Gauge strokeWidth={1.85} className="w-4 h-4 text-[#5B46B3]" />}
              normalizedValue={isoNorm}
              onChangeNormalized={(n) => {
                const raw = fromLogNorm(n, minIso, maxIso);
                const step = raw < 200 ? 5 : raw < 1000 ? 10 : raw < 6400 ? 50 : 200;
                const clean = Math.max(minIso, Math.min(maxIso, Math.round(raw / step) * step));
                onUpdateSettings({ iso: clean });
              }}
              displayValue={String(settings.iso)}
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
              accent="indigo"
              leftLabel={`ISO ${minIso}`}
              rightLabel={`ISO ${maxIso.toLocaleString()}`}
            />
            <LiquidGlassSlider
              label="Focal length"
              ariaLabel="Focal length continuous slider"
              icon={<ZoomIn strokeWidth={1.85} className="w-4 h-4 text-[#128A8A]" />}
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
              accent="teal"
              leftLabel="10 mm"
              rightLabel="600 mm"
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
              accent="rose"
              leftLabel="0.3 m"
              rightLabel="∞"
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
              leftLabel="2000 K"
              rightLabel="10000 K"
            />
          </div>
        </section>
      </div>
      <details className="advanced glass-panel">
        <summary>
          <span>Advanced settings</span>
          <small>{settings.afMode} · {settings.meteringMode} · {settings.ndFilterStops ? `ND${2 ** settings.ndFilterStops}` : 'No ND'}</small>
          <ChevronDown size={19} />
        </summary>
        <div className="advanced-body space-y-4">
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
                aria-pressed={settings.ibisEnabled}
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
          <button className="liquid-glass-pill ios-press px-4" aria-pressed={settings.tripodMounted}
            onClick={() => onUpdateSettings({ tripodMounted: !settings.tripodMounted })}>
            Tripod {settings.tripodMounted ? 'on' : 'off'}
          </button>
        </div>
      </details>
      <section className="glass-panel optical-section">
        <CameraOpticalCutaway camera={camera} settings={settings} telemetry={telemetry} shutterPulseKey={pulse} />
        {/* Live Optical Readout Strip */}
        <div className="optics-stats">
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
      </section>
    </div>
  );
}
