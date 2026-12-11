import { Camera, Cpu, Focus, Gauge, Layers, ShieldCheck, Sun, Zap } from 'lucide-react';
import type { SonyCameraSpec } from '../types/camera';

export function CameraSpecs({ camera: c }: { camera: SonyCameraSpec }) {
  const specs = [
    { icon: Camera, label: 'Sensor', value: `${c.megapixels} MP`, detail: `${c.sensorWidthMm} × ${c.sensorHeightMm} mm`, tone: 'amber' },
    { icon: Layers, label: 'Stabilization', value: c.ibisStops ? `${c.ibisStops} stops` : 'No IBIS', detail: 'In-body stabilization', tone: 'mint' },
    { icon: Focus, label: 'Autofocus', value: `${c.afPoints} points`, detail: `${c.afCoveragePercent}% coverage`, tone: 'sky' },
    { icon: Gauge, label: 'Dual base ISO', value: c.dualBaseIso.join(' / '), detail: `Up to ISO ${c.nativeIsoMax.toLocaleString()}`, tone: 'violet' },
    { icon: Sun, label: 'Dynamic range', value: `${c.dynamicRangeStops} EV`, detail: `AF down to ${c.lowLightEvLimit} EV`, tone: 'rose' },
    { icon: Zap, label: 'Burst rate', value: `${c.maxBurstFps} fps`, detail: c.hasGlobalShutter ? 'Global shutter' : `${c.rollingShutterMs} ms readout`, tone: 'amber' },
  ];
  return (
    <section className="glass-panel specs" key={c.id}>
      <h1>{c.name}</h1>
      <p>{c.sensorFormat} · {c.cropFactor}× crop · {c.weightGrams} g</p>
      <dl className="spec-grid">
        {specs.map(({ icon: Icon, label, value, detail, tone }) => (
          <div key={label} data-accent={tone}>
            <dt><Icon size={17} />{label}</dt>
            <dd>{value}</dd>
            <dd>{detail}</dd>
          </div>
        ))}
      </dl>
      <div className="flex gap-4 flex-wrap">
        <span><Cpu size={16} />{c.processor}</span>
        {c.weatherSealed && <span><ShieldCheck size={16} />Weather sealed</span>}
      </div>
    </section>
  );
}
