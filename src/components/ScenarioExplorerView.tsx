import React, { useState } from 'react';
import { SCENARIOS } from '../data/scenarios';
import type { ScenarioId, ScenarioSpec, SonyCameraSpec } from '../types/camera';
import { hapticSelection } from '../native/liveShootBridge';
import {
  ArrowRight,
  CheckCircle2,
  CloudRain,
  Compass,
  Droplets,
  Flame,
  Moon,
  Mountain,
  Play,
  Sparkles,
  Sun,
  Sunrise,
  Trophy,
  Users,
  Wind,
} from 'lucide-react';

interface ScenarioExplorerViewProps {
  camera: SonyCameraSpec;
  activeScenarioId: ScenarioId;
  completedScenarios: ScenarioId[];
  onLaunchScenario: (scenario: ScenarioSpec, preset: 'mistake' | 'optimal') => void;
}

const CATEGORIES = ['All', 'People', 'Weather & Light', 'Nature & Parks', 'Action & Night'] as const;

function getScenarioIcon(id: ScenarioId) {
  switch (id) {
    case 'group-photo':
      return Users;
    case 'heavy-rain':
      return CloudRain;
    case 'night-city':
      return Sparkles;
    case 'golden-morning':
      return Sunrise;
    case 'pitch-dark-astro':
      return Moon;
    case 'wildlife-animals':
      return Compass;
    case 'national-parks':
      return Mountain;
    case 'flowing-water':
      return Droplets;
    case 'bokeh-portrait':
      return Sparkles;
    case 'fast-sports':
      return Wind;
    case 'harsh-midday':
      return Sun;
    case 'indoor-candle':
      return Flame;
  }
}

function getScenarioHeaderTone(id: ScenarioId): string {
  switch (id) {
    case 'group-photo':
      return 'from-[#C86646] to-[#D97757]';
    case 'heavy-rain':
      return 'from-[#2A2926] to-[#4A4741]';
    case 'night-city':
      return 'from-[#141413] to-[#34302B]';
    case 'golden-morning':
      return 'from-[#B8623E] to-[#D98A57]';
    case 'pitch-dark-astro':
      return 'from-[#121110] to-[#2B2825]';
    case 'wildlife-animals':
      return 'from-[#2D5A43] to-[#3D7A5A]';
    case 'national-parks':
      return 'from-[#35634C] to-[#4F7D62]';
    case 'flowing-water':
      return 'from-[#2C5852] to-[#3D7A6E]';
    case 'bokeh-portrait':
      return 'from-[#8F4A33] to-[#C86B4B]';
    case 'fast-sports':
      return 'from-[#262522] to-[#B85636]';
    case 'harsh-midday':
      return 'from-[#A85D2F] to-[#D4834A]';
    case 'indoor-candle':
      return 'from-[#42291D] to-[#8C4D32]';
  }
}

export const ScenarioExplorerView: React.FC<ScenarioExplorerViewProps> = ({
  camera,
  activeScenarioId,
  completedScenarios,
  onLaunchScenario,
}) => {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');

  const filtered =
    category === 'All' ? SCENARIOS : SCENARIOS.filter((s) => s.category === category);

  return (
    <div className="space-y-4">
      {/* Warm Liquid Glass Editorial Banner */}
      <div className="liquid-glass-card rounded-[26px] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FDF3EE] text-[#9E482B] text-xs font-semibold mb-2">
            <Trophy className="w-3.5 h-3.5" />
            12 Real-World Field Scenarios · Tailored to {camera.name}
          </div>
          <h1 className="font-serif-display text-xl sm:text-2xl font-semibold text-[#141413] tracking-tight">
            Practice Every Lighting, Weather & Subject Challenge
          </h1>
          <p className="text-xs sm:text-sm text-[#6F6D66] mt-1">
            Launch any scenario with a realistic beginner mistake to diagnose and fix, or jump straight to your optimal {camera.shortName} setup.
          </p>
        </div>

        <div className="shrink-0 flex items-center gap-3 bg-[#EEF6F1] border border-[#CCE2D5] rounded-2xl px-4 py-3">
          <div className="text-2xl font-mono-tech font-bold text-[#2D6146]">
            {completedScenarios.length}/{SCENARIOS.length}
          </div>
          <div className="text-xs text-[#2D6146] leading-tight font-medium">
            Missions
            <br />
            Mastered
          </div>
        </div>
      </div>

      {/* iOS Filter Pill Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => {
              void hapticSelection();
              setCategory(cat);
            }}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              category === cat
                ? 'bg-[#141413] text-[#FAF9F5] shadow-xs'
                : 'bg-white text-[#5E5D59] border border-[#E6E3DA] hover:border-[#D97757]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 12 Scenario Cards Grid with Staggered iOS Spring Rise */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((scen, idx) => {
          const Icon = getScenarioIcon(scen.id);
          const isDone = completedScenarios.includes(scen.id);
          const isCurrent = activeScenarioId === scen.id;

          return (
            <div
              key={scen.id}
              style={{ animationDelay: `${Math.min(idx * 35, 280)}ms` }}
              className={`liquid-glass-card rounded-[26px] transition-all overflow-hidden flex flex-col justify-between animate-ios-card hover:shadow-[0_14px_34px_rgba(20,20,19,0.09)] ${
                isCurrent ? 'ring-2 ring-[#D97757]/35' : ''
              }`}
            >
              <div>
                <div
                  className={`px-4 py-3.5 bg-gradient-to-r ${getScenarioHeaderTone(scen.id)} text-[#FAF9F5] flex items-center justify-between`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center">
                      <Icon className="w-4.5 h-4.5 text-[#FAF9F5]" />
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#FAF9F5]/80">
                        {scen.category} · EV {scen.ambientEV}
                      </div>
                      <h3 className="font-serif-display text-base font-semibold leading-snug">
                        {scen.title}
                      </h3>
                    </div>
                  </div>
                  {isDone && (
                    <span
                      className="w-7 h-7 rounded-full bg-[#FAF9F5] text-[#3D7A5A] flex items-center justify-center shadow-xs shrink-0"
                      title="Mission Completed!"
                    >
                      <CheckCircle2 className="w-4.5 h-4.5" />
                    </span>
                  )}
                </div>

                <div className="p-4 space-y-2.5">
                  <div className="inline-block px-2.5 py-0.5 rounded-full bg-[#F3F1EA] text-[#5E5D59] text-[11px] font-semibold">
                    {scen.visualBadge}
                  </div>
                  <p className="text-xs text-[#141413] font-medium leading-relaxed">
                    {scen.oneLineGoal}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {scen.keyTakeaways.map((tk, idx) => (
                      <span
                        key={idx}
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono-tech font-semibold ${
                          tk.tone === 'green'
                            ? 'bg-[#EEF6F1] text-[#2D6146]'
                            : tk.tone === 'yellow'
                            ? 'bg-[#FDF6EC] text-[#9A641A]'
                            : tk.tone === 'red'
                            ? 'bg-[#FBF0EE] text-[#B94A3E]'
                            : 'bg-[#FDF3EE] text-[#9E482B]'
                        }`}
                      >
                        {tk.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 bg-[#FAF9F5] border-t border-[#EAE7DF] flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onLaunchScenario(scen, 'mistake')}
                  className="flex-1 py-2 px-3 rounded-full bg-[#D97757] hover:bg-[#C46141] active:scale-[0.98] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  <Play className="w-3.5 h-3.5" />
                  Try Challenge
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchScenario(scen, 'optimal')}
                  className="py-2 px-3 rounded-full bg-white hover:bg-[#EEF6F1] text-[#2D6146] border border-[#CCE2D5] text-xs font-semibold flex items-center gap-1 transition cursor-pointer active:scale-[0.98]"
                >
                  Smart Setup
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
