import React from 'react';
import {
  summarizeModelPersonality,
  type SelfLearningModelState,
} from '../utils/selfLearningOpticalModel';
import { Brain, RotateCcw, Sparkles } from 'lucide-react';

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
  const maturityPct = Math.min(
    100,
    Math.round(model.totalSessionsLearned * 8 + model.totalFeedbackUpdates * 14)
  );

  return (
    <div className="space-y-4">
      {/* Vibrant Gradient Hero Panel */}
      <section className="glass-panel rounded-[28px] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#5B46B3] via-[#D04868] to-[#E56A43] text-white flex items-center justify-center shadow-md shrink-0">
              <Brain strokeWidth={1.75} className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#171514]">
                Self-learning optical model
              </h1>
              <p className="text-sm text-[#4C4943] mt-0.5">
                On-device 12D online SGD weights + cosine-similarity shot memory — zero hardcoded presets, evolving with every shoot.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onResetModel}
            className="self-start sm:self-auto px-3.5 py-2 rounded-full liquid-glass-pill text-xs font-semibold text-[#B84220] inline-flex items-center gap-1.5 cursor-pointer ios-press"
          >
            <RotateCcw strokeWidth={1.75} className="w-3.5 h-3.5" />
            Reset model
          </button>
        </div>

        {/* Colorful 4-Tile Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#EFEAFF]/90 to-[#F9F6FF]/80 border border-white/85">
            <div className="text-xs font-medium text-[#4A369C]">Model evolution</div>
            <div className="text-2xl font-bold text-[#171514] mt-0.5">{maturityPct}%</div>
          </div>
          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#FFE8DE]/90 to-[#FFF5F0]/80 border border-white/85">
            <div className="text-xs font-medium text-[#A33D1E]">Probes fused</div>
            <div className="text-2xl font-bold text-[#171514] mt-0.5">{model.totalProbesAnalyzed}</div>
          </div>
          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#D9F4EB]/90 to-[#EEFBF6]/80 border border-white/85">
            <div className="text-xs font-medium text-[#156E4C]">Feedback updates</div>
            <div className="text-2xl font-bold text-[#171514] mt-0.5">{model.totalFeedbackUpdates}</div>
          </div>
          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#DDF3F5]/90 to-[#F0FAFB]/80 border border-white/85">
            <div className="text-xs font-medium text-[#0E6B6B]">Shot prototypes</div>
            <div className="text-2xl font-bold text-[#171514] mt-0.5">{model.memory.length}/120</div>
          </div>
        </div>

        {/* Learned Photographer Style */}
        <div className="pt-2 border-t border-black/8 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {personality.map((note, idx) => (
              <span
                key={idx}
                className="px-3 py-1 rounded-full bg-white/80 border border-white/95 text-xs font-semibold text-[#171514]"
              >
                {note}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={onJumpToLiveShoot}
            className="px-4 py-2 rounded-full bg-gradient-to-r from-[#E56A43] to-[#5B46B3] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ios-press shadow-sm"
          >
            <Sparkles strokeWidth={1.75} className="w-3.5 h-3.5" />
            Train with Live Multi-Shot
          </button>
        </div>
      </section>

      {/* Live 12D Learned Weight Vector Matrix */}
      <section className="glass-panel rounded-[28px] p-5 space-y-3">
        <div>
          <h2 className="font-serif-display text-xl font-semibold text-[#171514]">
            Live learned feature weights (12 dimensions)
          </h2>
          <p className="text-xs text-[#4C4943] mt-0.5">
            Each bar shows how your feedback shifts Aperture, Shutter, and Exposure EV weights across optical features.
          </p>
        </div>

        <div className="divide-y divide-black/6">
          {FEATURE_LABELS.map((feat, i) => {
            const ap = model.wAperture[i] ?? 0;
            const sh = model.wShutter[i] ?? 0;
            const ev = model.wEv[i] ?? 0;
            const mag = Math.min(100, Math.round((Math.abs(ap) + Math.abs(sh) + Math.abs(ev)) * 90 + 6));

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
      </section>
    </div>
  );
};
