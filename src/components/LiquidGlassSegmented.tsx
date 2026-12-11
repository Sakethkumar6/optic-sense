import { hapticSelection } from '../native/liveShootBridge';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  disabled?: boolean;
}

interface LiquidGlassSegmentedProps<T extends string | number> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  dark?: boolean;
  size?: 'sm' | 'md';
}

export function LiquidGlassSegmented<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  dark = false,
  size = 'sm',
}: LiquidGlassSegmentedProps<T>) {
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const count = Math.max(1, options.length);

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`relative inline-grid p-1 rounded-full select-none ${
        dark
          ? 'bg-[#17151E]/75 backdrop-blur-xl border border-white/20 shadow-inner'
          : 'liquid-glass-segmented'
      }`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {/* Gliding iOS 27 Chromatic Liquid Glass Indicator Pill */}
      <div aria-hidden="true" className="absolute inset-1 pointer-events-none">
        <div
          className={`h-full rounded-full ${
            dark
              ? 'bg-gradient-to-r from-[#E56A43] via-[#D04868] to-[#6B4EB8] shadow-[0_3px_14px_rgba(229,106,67,0.5),inset_0_1px_0_rgba(255,255,255,0.48)] transition-transform duration-300'
              : 'liquid-glass-segmented-thumb'
          }`}
          style={{
            width: `${100 / count}%`,
            transform: `translateX(${activeIdx * 100}%)`,
            transitionTimingFunction: 'cubic-bezier(0.32, 1.24, 0.42, 1)',
          }}
        />
      </div>

      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={opt.disabled}
            onClick={() => {
              if (opt.disabled || active) return;
              void hapticSelection();
              onChange(opt.value);
            }}
            className={`relative z-10 rounded-full font-semibold whitespace-nowrap transition-colors duration-200 ${
              size === 'md' ? 'px-3 py-1.5 text-[12px]' : 'px-2.5 py-1 text-[11px]'
            } ${
              opt.disabled
                ? 'opacity-40 cursor-not-allowed text-[#8C887F]'
                : active
                ? dark
                  ? 'text-white cursor-pointer'
                  : 'text-[#B84220] dark:text-white [html[data-theme=dark]_&]:text-white [html[data-theme=amoled]_&]:text-white cursor-pointer'
                : dark
                ? 'text-white/75 hover:text-white cursor-pointer'
                : 'text-[#4C4943] hover:text-[#171514] cursor-pointer'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
