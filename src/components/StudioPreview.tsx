import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Check, Grid3x3, Info, Maximize2, Scan, Sun } from 'lucide-react';
import { focusDistanceAt, STUDIO_SCENES, type StudioScene } from '../data/studio';
import type { CameraSettings, OpticalTelemetry } from '../types/camera';
import { hapticLight, hapticSelection } from '../native/liveShootBridge';
import { formatAperture, formatDistance, formatShutter } from '../utils/optics';
import { Sheet } from './Sheet';

interface PreviewProps {
  scene: StudioScene;
  settings: CameraSettings;
  telemetry: OpticalTelemetry;
  onSelect: (scene: StudioScene) => void;
  onChange: (settings: Partial<CameraSettings>) => void;
}

function Histogram({ source, gain, tint, zoom }: { source: HTMLImageElement | null; gain: number; tint: number; zoom: number }) {
  // Read the photo once. Updating dials only re-bins this small RGB sample.
  const pixels = useMemo(() => {
    if (!source) return;
    const sample = document.createElement('canvas');
    sample.width = 180;
    sample.height = 120;
    const ctx = sample.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(source, 0, 0, 180, 120);
    return ctx.getImageData(0, 0, 180, 120).data;
  }, [source]);

  const paths = useMemo(() => {
    if (!pixels) return [];
    const bins = Array.from({ length: 3 }, () => new Float32Array(96));
    const balance = [1 + Math.min(tint, 0), 1 - Math.abs(tint) * 0.42, 1 - Math.max(0, tint)];
    const dx = Math.ceil(90 / Math.max(1, zoom)), dy = Math.ceil(60 / Math.max(1, zoom));
    for (let y = 60 - dy; y < 60 + dy; y++) {
      for (let x = 90 - dx; x < 90 + dx; x++) {
        const i = (y * 180 + x) * 4;
        for (let c = 0; c < 3; c++) {
          bins[c][Math.min(95, Math.floor(Math.min(255, pixels[i + c] * gain) * balance[c] * 96 / 256))]++;
        }
      }
    }
    const peak = Math.sqrt(Math.max(...bins[0], ...bins[1], ...bins[2], 1));
    return bins.map(row => 'M0 40 ' + Array.from(row, (v, i) => `L${i} ${(40 - 38 * Math.sqrt(v) / peak).toFixed(1)}`).join(' ') + ' V40 Z');
  }, [pixels, gain, tint, zoom]);

  return (
    <svg className="rgb-histogram" viewBox="0 0 96 41" role="img" aria-label="Simulated RGB histogram">
      {paths.map((d, i) => (
        <path key={i} d={d} fill={['#ff5d66', '#61f1a5', '#529bff'][i]} fillOpacity=".58"
          stroke={['#ff7373', '#62ffb9', '#7fbfff'][i]} strokeWidth=".72" />
      ))}
    </svg>
  );
}

function ExposureMeter({ telemetry }: { telemetry: OpticalTelemetry }) {
  const ev = telemetry.exposureDiffEV;
  const value = Math.abs(ev) < 0.05 ? '0.0' : `${ev > 0 ? '+' : '−'}${Math.abs(ev).toFixed(1)}`;
  return (
    <div className="exposure-meter">
      <div className="meter-reading">
        <Sun size={19} /><div>Exposure<strong>{value} EV</strong></div>
      </div>
      <div className="meter-scale" aria-hidden="true">
        <div className="meter-ticks">
          {Array.from({ length: 37 }, (_, i) => <i key={i} />)}
          <span style={{ left: `${50 + Math.min(3, Math.max(-3, telemetry.meterDisplayEV)) * 50 / 3}%` }} />
        </div>
        <div className="meter-labels">{['−3', '−2', '−1', '0', '+1', '+2', '+3'].map(n => <span key={n}>{n}</span>)}</div>
      </div>
      <strong data-balanced={Math.abs(ev) < 0.5}>
        {Math.abs(ev) < 0.5 ? 'Balanced' : ev > 0 ? 'Overexposed' : 'Underexposed'}
      </strong>
    </div>
  );
}

function previewStyle(scene: StudioScene, s: CameraSettings, t: OpticalTelemetry) {
  const gain = Math.min(4, Math.max(0.08, 2 ** (t.exposureDiffEV * 0.43)));
  const tint = (s.whiteBalanceK - scene.scenario.ambientKelvin) / 11500;
  const zoom = Math.min(6, Math.max(0.62, (s.focalLengthMm / scene.settings.focalLengthMm!) ** 0.65));
  const blur = Math.min(9, (t.planeSharpness[scene.subject.id]?.cocPx ?? 0) * 0.55 + t.cameraShakeSeverity * 4);
  return { gain, tint, zoom,
    photo: { transform: `scale(${zoom})`, filter: `brightness(${gain}) blur(${blur / zoom}px)` },
    balance: { background: tint > 0 ? '#ff9400' : '#0094ff', opacity: Math.abs(tint) },
  };
}

type MonitorProps = Pick<PreviewProps, 'scene' | 'settings' | 'telemetry'>;

export function ControlMonitor({ scene, settings, telemetry }: MonitorProps) {
  const [pinned, setPinned] = useState(false);
  const marker = useRef<HTMLHeadingElement>(null);
  const { photo, balance } = previewStyle(scene, settings, telemetry);
  const ev = telemetry.exposureDiffEV;

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setPinned(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    }, { rootMargin: '-70px 0px 0px' });
    const visuals = marker.current!.closest('.studio-grid')!.querySelector('.preview-frame')!;
    observer.observe(visuals);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <h1 ref={marker}>Camera controls</h1>
      {pinned && (
        <button className="mini-preview" aria-label="Return to full preview" onClick={() =>
          window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}>
          <span><img alt="" src={scene.image} style={photo} /><i className="sample-tint" style={balance} /></span>
          <strong>{ev > .05 ? '+' : ''}{Math.abs(ev) < .05 ? '0.0' : ev.toFixed(1)} EV</strong>
        </button>
      )}
    </>
  );
}

export function StudioPreview({ scene, settings: s, telemetry: t, onSelect, onChange }: PreviewProps) {
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const [overlay, setOverlay] = useState<'preview' | 'info' | null>(null);
  const [tap, setTap] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const { gain, tint, zoom, photo, balance } = previewStyle(scene, s, t);
  const readout = `${formatAperture(s.aperture)}    ${formatShutter(s.shutterSeconds)}    ISO ${s.iso}    ${s.focalLengthMm} mm`;

  function focus(e: MouseEvent<HTMLButtonElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.detail ? (e.clientX - rect.left) / rect.width : 0.5;
    const y = e.detail ? (e.clientY - rect.top) / rect.height : 0.5;
    // Undo the focal-length transform and object-fit: cover before hit testing.
    const aspect = source?.naturalWidth && source.naturalHeight ? source.naturalWidth / source.naturalHeight : 1.5;
    const width = Math.max(rect.width, rect.height * aspect);
    const height = width / aspect;
    const px = .5 + (x - .5) / zoom * rect.width / width;
    const py = (.5 + (y - .5) / zoom) * rect.height / height + .32 * (1 - rect.height / height);
    onChange({ focusPointX: x, focusPointY: y, focusDistanceM: focusDistanceAt(scene, px, py) });
    setTap(k => k + 1);
    void hapticLight();
  }

  const frame = (expanded: boolean) => (
    <div className="preview-frame">
      <div className="sample" key={scene.name}>
        <img src={scene.image} alt={scene.title} draggable={false}
          onLoad={e => { if (!expanded) setSource(e.currentTarget); }}
          style={photo} />
        <div className="sample-tint" style={balance} />
      </div>
      <div className="thirds" data-visible={s.showGrid} />
      <button className="focus-target" onClick={focus} aria-label="Focus on the scene">
        <span className="focus-box" key={tap} style={{
          left: `clamp(32px, ${s.focusPointX * 100}%, 100% - 32px)`,
          top: `clamp(32px, ${s.focusPointY * 100}%, 100% - 32px)`,
        }}><i /><i /><i /><i /><b /></span>
      </button>
      <div className="preview-tools">
        {!expanded && (
          <button className="preview-info ios-press" onClick={() => setOverlay('info')} aria-label="About the simulator">
            <Scan size={17} /> Simulator <Info size={14} />
          </button>
        )}
        <button className="ios-press" aria-label="Composition grid" aria-pressed={s.showGrid}
          onClick={() => { void hapticSelection(); onChange({ showGrid: !s.showGrid }); }}>
          <Grid3x3 size={18} />
        </button>
        {!expanded && <button className="ios-press" aria-label="Expand preview" onClick={() => setOverlay('preview')}><Maximize2 size={18} /></button>}
      </div>
      <div className="frame-caption">
        <div>
          <h2 key={scene.name}>{scene.title}</h2>
          <p>{readout}</p>
        </div>
        <Histogram source={source} gain={gain} tint={tint} zoom={zoom} />
      </div>
    </div>
  );

  return (
    <div className="studio-visuals">
      {frame(false)}
      <div className="scene-strip no-scrollbar" ref={strip} role="group" aria-label="Practice scenes">
        {STUDIO_SCENES.map(item => (
          <button key={item.name} aria-pressed={scene === item} className="scene-option ios-press"
            onClick={event => {
              if (scene !== item) {
                void hapticSelection();
                onSelect(item);
              }
              const row = strip.current!;
              row.scrollTo({ left: event.currentTarget.offsetLeft - (row.clientWidth - event.currentTarget.offsetWidth) / 2,
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
            }}>
            <img src={item.image} alt="" draggable={false} />
            <span>{item.name}</span>
            {scene === item && <i><Check size={12} strokeWidth={3.5} /></i>}
          </button>
        ))}
      </div>
      <ExposureMeter telemetry={t} />
      {overlay && (
        <Sheet title={overlay === 'preview' ? scene.title : 'Camera simulator'} wide={overlay === 'preview'} onClose={() => setOverlay(null)}>
          {overlay === 'preview' ? frame(true) : (
            <div className="help-copy">
              <p>Choose a sample photo to load its starting settings. Tap the picture to focus, drag a slider, or tap its value to type a number.</p>
              <p>The preview estimates brightness, framing, color and focus. The graph shows red, green and blue levels from shadows on the left to highlights on the right.</p>
              <p>The exposure number compares the settings with the scene. The marker follows your metering mode, so it can shift toward highlights or shadows.</p>
              <p>Focus is set to {formatDistance(s.focusDistanceM)}. At these settings, the sharp range starts at {formatDistance(t.dofNearM)} and extends to {formatDistance(t.dofFarM)}.</p>
              <p>Practice stays out of your history. For settings based on your own camera or photos, open Live.</p>
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}
