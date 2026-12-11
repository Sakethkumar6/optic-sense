import { useState } from 'react';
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
  options, value, onChange, ariaLabel,
}: LiquidGlassSegmentedProps<T>) {
  const [pressing, setPressing] = useState(false);
  const active = Math.max(0, options.findIndex(o => o.value === value));
  const count = Math.max(1, options.length);

  return (
    <div role="radiogroup" aria-label={ariaLabel} className="segments"
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
      <div aria-hidden="true">
        <i style={{ width: `${100 / count}%`, transform: `translateX(${active * 100}%) scale(${pressing ? .96 : 1})` }} />
      </div>
      {options.map(({value: v, label, disabled}, index) => (
        <button key={v} type="button" role="radio" aria-checked={v === value}
          tabIndex={v === value ? 0 : -1} disabled={disabled}
          onPointerDown={() => setPressing(true)} onPointerUp={() => setPressing(false)}
          onPointerCancel={() => setPressing(false)} onPointerLeave={() => setPressing(false)}
          onKeyDown={e => {
            const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 :
              e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
            if (!dir) return;
            e.preventDefault();
            const buttons = e.currentTarget.parentElement!.querySelectorAll('button');
            for (let offset = 1; offset < count; offset++) {
              const next = buttons[(index + dir * offset + count) % count];
              if (next.disabled) continue;
              next.focus();
              next.click();
              break;
            }
          }}
          onClick={() => {
            if (v === value) return;
            void hapticSelection();
            onChange(v);
          }}>{label}</button>
      ))}
    </div>
  );
}
