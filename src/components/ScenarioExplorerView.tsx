import React, { useState } from 'react';
import { SCENARIOS } from '../data/scenarios';
import type { ScenarioId, ScenarioSpec, SonyCameraSpec } from '../types/camera';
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

function getScenarioGradient(id: ScenarioId): string {
  switch (id) {
    case 'group-photo':
      return 'from-[#1A73E8] to-[#34A853]';
    case 'heavy-rain':
      return 'from-[#1E3A5F] to-[#1A73E8]';
    case 'night-city':
      return 'from-[#0F172A] to-[#1D4ED8]';
    case 'golden-morning':
      return 'from-[#1A73E8] via-[#4285F4] to-[#0D9488]';
    case 'pitch-dark-astro':
      return 'from-[#090E1A] to-[#1E3A8A]';
    case 'wildlife-animals':
      return 'from-[#1E8E3E] to-[#0D9488]';
    case 'national-parks':
      return 'from-[#1A73E8] to-[#1E8E3E]';
    case 'flowing-water':
      return 'from-[#0284C7] to-[#1E8E3E]';
    case 'bokeh-portrait':
      return 'from-[#1E3A5F] to-[#1E8E3E]';
    case 'fast-sports':
      return 'from-[#1557B0] to-[#1E8E3E]';
    case 'harsh-midday':
      return 'from-[#1A73E8] to-[#0284C7]';
    case 'indoor-candle':
      return 'from-[#1E293B] to-[#0F766E]';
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
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-[#E0E6EF] p-5 shadow-[0_2px_10px_rgba(26,115,232,0.05)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#E8F0FE] text-[#174EA6] text-xs font-semibold mb-2">
            <Trophy className="w-3.5 h-3.5" />
            12 Real-World Field Scenarios · Tailored to {camera.name}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#202124] tracking-tight">
            Practice Every Real-World Lighting, Weather & Subject Challenge
          </h1>
          <p className="text-sm text-[#5F6368] mt-1">
            Jump straight into any scenario with a broken beginner setup to fix yourself, or load the smart {camera.shortName} setup instantly.
          </p>
        </div>

        <div className="shrink-0 flex items-center gap-3 bg-[#E6F4EA] border border-[#CEEAD6] rounded-xl px-4 py-3">
          <div className="text-2xl font-mono-tech font-bold text-[#137333]">
            {completedScenarios.length}/{SCENARIOS.length}
          </div>
          <div className="text-xs text-[#137333] leading-tight font-medium">
            Missions
            <br />
            Mastered
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              category === cat
                ? 'bg-[#1A73E8] text-white shadow-xs'
                : 'bg-white text-[#5F6368] border border-[#DCE6F5] hover:border-[#1A73E8] hover:text-[#202124]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 12 Scenario Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((scen) => {
          const Icon = getScenarioIcon(scen.id);
          const isDone = completedScenarios.includes(scen.id);
          const isCurrent = activeScenarioId === scen.id;

          return (
            <div
              key={scen.id}
              className={`bg-white rounded-2xl border transition-all overflow-hidden flex flex-col justify-between shadow-[0_2px_8px_rgba(26,115,232,0.04)] hover:shadow-[0_8px_24px_rgba(26,115,232,0.1)] ${
                isCurrent ? 'border-[#1A73E8] ring-2 ring-[#1A73E8]/15' : 'border-[#E0E6EF]'
              }`}
            >
              <div>
                {/* Crisp Visual Top Header Band */}
                <div
                  className={`px-4 py-3 bg-gradient-to-r ${getScenarioGradient(scen.id)} text-white flex items-center justify-between`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-white/18 backdrop-blur-xs flex items-center justify-center">
                      <Icon className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
                        {scen.category} · EV {scen.ambientEV}
                      </div>
                      <h3 className="text-sm font-bold leading-snug">{scen.title}</h3>
                    </div>
                  </div>
                  {isDone && (
                    <span
                      className="w-7 h-7 rounded-full bg-white text-[#1E8E3E] flex items-center justify-center shadow-xs shrink-0"
                      title="Mission Completed!"
                    >
                      <CheckCircle2 className="w-4.5 h-4.5" />
                    </span>
                  )}
                </div>

                {/* Body: Visual Tags & Punchy Hook */}
                <div className="p-4 space-y-3">
                  <div className="inline-block px-2.5 py-0.5 rounded-full bg-[#F1F5FB] text-[#174EA6] text-[11px] font-semibold">
                    {scen.visualBadge}
                  </div>
                  <p className="text-xs text-[#202124] font-medium leading-relaxed">
                    {scen.oneLineGoal}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {scen.keyTakeaways.map((tk, idx) => (
                      <span
                        key={idx}
                        className={`px-2 py-0.5 rounded-md text-[10.5px] font-mono-tech font-semibold ${
                          tk.tone === 'green'
                            ? 'bg-[#E6F4EA] text-[#137333]'
                            : tk.tone === 'yellow'
                            ? 'bg-[#FEF7E0] text-[#9A5B00]'
                            : tk.tone === 'red'
                            ? 'bg-[#FCE8E6] text-[#C5221F]'
                            : 'bg-[#E8F0FE] text-[#174EA6]'
                        }`}
                      >
                        {tk.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="px-4 py-3 bg-[#F8FAFD] border-t border-[#EEF3FA] flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onLaunchScenario(scen, 'mistake')}
                  className="flex-1 py-2 px-3 rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  <Play className="w-3.5 h-3.5" />
                  Try Challenge
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchScenario(scen, 'optimal')}
                  className="py-2 px-3 rounded-xl bg-white hover:bg-[#E6F4EA] text-[#137333] border border-[#CEEAD6] text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                  title={`Open with optimal ${camera.shortName} settings`}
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
