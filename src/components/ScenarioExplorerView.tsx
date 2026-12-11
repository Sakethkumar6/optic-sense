import React, { useState } from 'react';
import { SCENARIOS } from '../data/scenarios';
import type { ScenarioId, ScenarioSpec, SonyCameraSpec } from '../types/camera';
import { LiquidGlassSegmented } from './LiquidGlassSegmented';
import {
  ArrowRight,
  CheckCircle2,
  CloudRain,
  Compass,
  Droplets,
  Flame,
  Moon,
  Mountain,
  Sparkles,
  Sun,
  Sunrise,
  Users,
  Wind,
} from 'lucide-react';

interface ScenarioExplorerViewProps {
  camera: SonyCameraSpec;
  activeScenarioId: ScenarioId;
  completedScenarios: ScenarioId[];
  onLaunchScenario: (scenario: ScenarioSpec, preset: 'mistake' | 'optimal') => void;
}

type ScenarioCategory = 'All' | 'People' | 'Weather & Light' | 'Nature & Parks' | 'Action & Night';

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

export const ScenarioExplorerView: React.FC<ScenarioExplorerViewProps> = ({
  camera,
  activeScenarioId,
  completedScenarios,
  onLaunchScenario,
}) => {
  const [category, setCategory] = useState<ScenarioCategory>('All');

  const filtered =
    category === 'All' ? SCENARIOS : SCENARIOS.filter((s) => s.category === category);

  return (
    <div className="space-y-5">
      {/* Direct Typographic Header (Zero Eyebrow Kicker Clutter!) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#1A1917]">
            12 real-world camera scenarios
          </h1>
          <p className="text-sm text-[#57554F] mt-1">
            Diagnose a common beginner mistake or jump straight to your tailored {camera.name} setup.
          </p>
        </div>

        <div className="text-sm tabular-nums text-[#57554F] shrink-0">
          <strong className="text-[#27583E] text-lg font-semibold">
            {completedScenarios.length}/{SCENARIOS.length}
          </strong>{' '}
          mastered
        </div>
      </div>

      {/* Connected Non-Button Segmented Filter */}
      <div className="overflow-x-auto pb-1 no-scrollbar">
        <LiquidGlassSegmented<ScenarioCategory>
          ariaLabel="Filter scenarios by category"
          size="md"
          value={category}
          onChange={setCategory}
          options={[
            { value: 'All', label: 'All (12)' },
            { value: 'People', label: 'People' },
            { value: 'Weather & Light', label: 'Weather' },
            { value: 'Nature & Parks', label: 'Nature' },
            { value: 'Action & Night', label: 'Action & Night' },
          ]}
        />
      </div>

      {/* Clean Single-Layer Claude Editorial Cards (No Loud Gradient Bars or Pill Clutter) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((scen) => {
          const Icon = getScenarioIcon(scen.id);
          const isDone = completedScenarios.includes(scen.id);
          const isCurrent = activeScenarioId === scen.id;

          return (
            <article
              key={scen.id}
              className={`surface-panel rounded-[22px] p-5 flex flex-col justify-between gap-4 ${
                isCurrent ? 'border-[#D97757] ring-1 ring-[#D97757]/25' : ''
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Icon strokeWidth={1.75} className="w-5 h-5 text-[#A34424] shrink-0" />
                    <div>
                      <h2 className="font-serif-display text-lg font-semibold text-[#1A1917]">
                        {scen.title}
                      </h2>
                      <p className="text-xs tabular-nums text-[#57554F]">
                        {scen.category} · EV {scen.ambientEV} · {scen.visualBadge}
                      </p>
                    </div>
                  </div>
                  {isDone && (
                    <CheckCircle2
                      strokeWidth={1.75}
                      className="w-5 h-5 text-[#27583E] shrink-0"
                      aria-label="Mission completed"
                    />
                  )}
                </div>

                <p className="text-[13.5px] text-[#1A1917] leading-relaxed">{scen.oneLineGoal}</p>

                <ul className="space-y-1 pt-1 border-t border-[#F0ECE2] text-xs text-[#57554F]">
                  {scen.keyTakeaways.map((tk, idx) => (
                    <li key={idx} className="flex items-baseline gap-1.5">
                      <span className="font-semibold text-[#1A1917] tabular-nums">{tk.label}:</span>
                      <span>{tk.effect}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-[#E5E1D6] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onLaunchScenario(scen, 'mistake')}
                  className="px-4 py-2 rounded-full bg-[#D97757] hover:bg-[#C36040] text-white text-[13px] font-semibold cursor-pointer ios-press"
                >
                  Practice scenario
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchScenario(scen, 'optimal')}
                  className="text-[13px] font-semibold text-[#27583E] hover:underline inline-flex items-center gap-1 cursor-pointer ios-press"
                >
                  Smart {camera.shortName}
                  <ArrowRight strokeWidth={1.75} className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
