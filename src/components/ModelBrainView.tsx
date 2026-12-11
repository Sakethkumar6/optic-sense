import React from 'react';
import {
  summarizeModelPersonality,
  type SelfLearningModelState,
} from '../utils/selfLearningOpticalModel';
import { Camera, ChevronDown, RotateCcw, Sparkles } from 'lucide-react';

interface ModelBrainViewProps {
  model: SelfLearningModelState;
  onResetModel: () => void;
  onJumpToLiveShoot: () => void;
}

const FEATURE_LABELS = [
  { name: 'Ambient brightness (EV)', color: '#D98A1C' },
  { name: 'Dynamic contrast', color: '#E56A43' },
  { name: 'Subject motion speed', color: '#D04868' },
  { name: 'Hand gyro stability', color: '#5B46B3' },
  { name: 'Color warmth (Kelvin)', color: '#E56A43' },
  { name: 'People / Group weight', color: '#E86F4A' },
  { name: 'Night / Low-light weight', color: '#6B4E9B' },
  { name: 'Nature & Hills weight', color: '#1F9668' },
  { name: 'Water & Sky weight', color: '#128A8A' },
  { name: 'Wildlife / Action weight', color: '#D98A1C' },
  { name: 'Measured depth spread', color: '#1F9668' },
  { name: 'Highlight clipping risk', color: '#C85A53' },
];

export const ModelBrainView: React.FC<ModelBrainViewProps> = ({
  model,
  onResetModel,
  onJumpToLiveShoot,
}) => {
  const personality = summarizeModelPersonality(model);
  const hasData = model.totalSessionsLearned > 0 || model.totalFeedbackUpdates > 0;

  return (
    <>
      <div className="live-title">
        <h1>Photo coach</h1>
        <button className="primary-action ios-press" onClick={onJumpToLiveShoot}><Camera size={16} /> Open Live</button>
      </div>
      <section className="glass-panel coach-overview">
        <div className="coach-summary">
          <div className="empty-symbol"><Sparkles size={28} strokeWidth={1.65} /></div>
          <div>
            <h2>{hasData ? 'Your shooting style' : 'Personalize your settings'}</h2>
            <p>{hasData ? 'Based on the shots and feedback on this device.' :
              'Analyze a scene in Live, then rate the result. Your next recommendations will reflect that feedback.'}</p>
          </div>
        </div>
        <dl>
          <div data-accent="amber"><dt>Shoots</dt><dd>{model.totalSessionsLearned}</dd></div>
          <div data-accent="sky"><dt>Readings</dt><dd>{model.totalProbesAnalyzed}</dd></div>
          <div data-accent="mint"><dt>Ratings</dt><dd>{model.totalFeedbackUpdates}</dd></div>
        </dl>
        {hasData && <ul>{personality.map(note => <li key={note}>{note}</li>)}</ul>}
      </section>
      <details className="glass-panel advanced">
        <summary><span>Learning details</span><small>{model.memory.length} of 120 examples</small><ChevronDown size={18} /></summary>
        <div className="advanced-body">
          <p className="text-sm text-[#4C4943]">How each scene feature affects aperture, shutter speed and exposure.</p>
          <div className="divide-y divide-black/6">
          {FEATURE_LABELS.map((feat, i) => {
            const ap = model.wAperture[i] ?? 0;
            const sh = model.wShutter[i] ?? 0;
            const ev = model.wEv[i] ?? 0;
            const mag = Math.min(100, Math.round((Math.abs(ap) + Math.abs(sh) + Math.abs(ev)) * 90));

            return (
              <div key={feat.name} className="py-2.5 grid grid-cols-1 sm:grid-cols-12 items-center gap-2 text-xs tabular-nums">
                <div className="sm:col-span-4 font-semibold text-[#171514] flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: feat.color }} />
                  <span>{feat.name}</span>
                </div>
                <div className="sm:col-span-4">
                  <div className="h-2 rounded-full bg-black/8 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-250"
                      style={{ width: `${mag}%`, backgroundColor: feat.color }}
                    />
                  </div>
                </div>
                <div className="sm:col-span-4 flex justify-between sm:justify-end gap-3 text-[11.5px] text-[#4C4943]">
                  <span>f/ {ap >= 0 ? `+${ap.toFixed(2)}` : ap.toFixed(2)}</span>
                  <span>sh {sh >= 0 ? `+${sh.toFixed(2)}` : sh.toFixed(2)}</span>
                  <span>EV {ev >= 0 ? `+${ev.toFixed(2)}` : ev.toFixed(2)}</span>
                </div>
              </div>
            );
          })}
          </div>
          {hasData && (
            <button className="liquid-glass-pill ios-press flex items-center gap-2 px-4"
              onClick={() => { if (window.confirm('Reset learned preferences on this device? Shoot history will stay intact.')) onResetModel(); }}>
              <RotateCcw size={16} /> Reset learning
            </button>
          )}
        </div>
      </details>
    </>
  );
};
