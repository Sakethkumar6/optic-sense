import React, { useEffect, useState } from 'react';
import { hapticLight, hapticSelection } from '../native/liveShootBridge';
import { Pencil } from 'lucide-react';

interface LiquidGlassSliderProps {
  label: string;
  icon?: React.ReactNode;
  ariaLabel: string;
  normalizedValue: number;
  onChangeNormalized: (norm: number) => void;
  displayValue: string;
  editInitialValue: string;
  onCommitDirectInput: (raw: string) => void;
  inputPlaceholder?: string;
  helperTag?: string;
  badge?: React.ReactNode;
  accent?: 'terracotta' | 'sage' | 'spectrum';
  leftLabel: string;
  centerLabel?: string;
  rightLabel: string;
  highlighted?: boolean;
  compact?: boolean;
}

export const LiquidGlassSlider: React.FC<LiquidGlassSliderProps> = ({
  label,
  icon,
  ariaLabel,
  normalizedValue,
  onChangeNormalized,
  displayValue,
  editInitialValue,
  onCommitDirectInput,
  inputPlaceholder,
  helperTag,
  badge,
  accent = 'terracotta',
  leftLabel,
  centerLabel,
  rightLabel,
  highlighted = false,
  compact = false,
}) => {
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(editInitialValue);

  useEffect(() => {
    if (!editing) {
      setDraft(editInitialValue);
    }
  }, [editInitialValue, editing]);

  const clampedNorm = Math.max(0, Math.min(1, normalizedValue));
  const sliderInt = Math.round(clampedNorm * 1000);
  const fillPct = clampedNorm * 100;

  const commitDraft = () => {
    if (draft.trim().length > 0) {
      onCommitDirectInput(draft);
      void hapticSelection();
    }
    setEditing(false);
  };

  const trackFillGradient =
    accent === 'sage'
      ? 'linear-gradient(90deg, #4E916D 0%, #387354 100%)'
      : accent === 'spectrum'
      ? 'linear-gradient(90deg, #6A8FB5 0%, #EFEBE1 48%, #D97757 100%)'
      : 'linear-gradient(90deg, #E39173 0%, #D97757 100%)';

  const valueTextColor =
    accent === 'sage' ? 'text-[#27583E]' : accent === 'spectrum' ? 'text-[#1A1917]' : 'text-[#A34424]';

  return (
    <div
      className={`${compact ? 'py-2.5' : 'py-3'} ${
        highlighted ? 'px-3 -mx-3 rounded-2xl bg-[#FCF1EB]/65' : ''
      }`}
    >
      {/* Top Row: Label + Direct Tap-to-Type Value Pill */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[#57554F] shrink-0">{icon}</span>
          <span className="text-[13px] font-semibold text-[#1A1917] truncate">{label}</span>
          {badge}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {helperTag && (
            <span className="hidden sm:inline text-xs text-[#57554F]">{helperTag}</span>
          )}

          {editing ? (
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              aria-label={`Enter exact ${label}`}
              placeholder={inputPlaceholder}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitDraft}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  setDraft(editInitialValue);
                  setEditing(false);
                }
              }}
              className="w-22 px-2.5 py-0.5 rounded-full liquid-glass-input tabular-nums text-[13px] font-semibold text-[#1A1917] text-right focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                void hapticLight();
                setDraft(editInitialValue);
                setEditing(true);
              }}
              title={`Tap to type an exact ${label} value`}
              className="group inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F3F0E7] hover:bg-[#EAE5D9] border border-[#E5E1D6] cursor-text ios-press"
            >
              <span className={`tabular-nums text-[13px] font-semibold ${valueTextColor}`}>
                {displayValue}
              </span>
              <Pencil
                strokeWidth={1.75}
                className="w-3 h-3 text-[#57554F] opacity-60 group-hover:opacity-100 group-hover:text-[#A34424] transition-opacity duration-150"
              />
            </button>
          )}
        </div>
      </div>

      {/* Continuous iOS 26/27 Liquid Glass Glide Track & Stretchy Droplet Thumb */}
      <div className="relative h-7 flex items-center select-none touch-none">
        <div
          className={`relative w-full rounded-full overflow-hidden transition-[height] duration-150 ${
            dragging ? 'h-2.5' : 'h-1.5'
          }`}
          style={{
            background:
              accent === 'spectrum'
                ? 'linear-gradient(90deg, rgba(106,143,181,0.72) 0%, rgba(240,236,227,0.95) 48%, rgba(217,119,87,0.82) 100%)'
                : '#E4DFD3',
          }}
        >
          {accent !== 'spectrum' && (
            <div
              className="absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${fillPct}%`,
                background: trackFillGradient,
              }}
            />
          )}
        </div>

        {/* Refractive iOS 26/27 Liquid Glass Pill Thumb */}
        <div
          aria-hidden="true"
          className="absolute top-1/2 pointer-events-none"
          style={{
            left: `calc(${fillPct}% - 15px)`,
            transform: `translateY(-50%) ${dragging ? 'scaleX(1.22) scaleY(1.12)' : 'scale(1)'}`,
            transition: 'transform 180ms cubic-bezier(0.32, 1.18, 0.42, 1)',
          }}
        >
          <div
            className={`w-[30px] h-[20px] rounded-full flex items-center justify-center relative overflow-hidden ${
              dragging ? 'liquid-slider-thumb-dragging' : 'liquid-slider-thumb'
            }`}
          >
            <span className="absolute top-0.5 inset-x-1.5 h-1.5 rounded-full bg-gradient-to-b from-white/90 to-transparent" />
            <span
              className={`w-0.5 h-2.5 rounded-full transition-opacity duration-150 ${
                dragging ? 'opacity-90' : 'opacity-50'
              } ${accent === 'sage' ? 'bg-[#387354]' : 'bg-[#D97757]'}`}
            />
          </div>
        </div>

        <input
          type="range"
          aria-label={ariaLabel}
          min={0}
          max={1000}
          step={1}
          value={sliderInt}
          onPointerDown={() => {
            setDragging(true);
            void hapticLight();
          }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onBlur={() => setDragging(false)}
          onChange={(e) => onChangeNormalized(Number(e.target.value) / 1000)}
          className="absolute inset-0 w-full h-full opacity-0 cursor-grab active:cursor-grabbing m-0"
        />
      </div>

      {/* Bottom Scale Reference Labels (WCAG AA+ contrast, sentence case) */}
      <div className="flex justify-between text-[11.5px] tabular-nums text-[#57554F] mt-0.5">
        <span>{leftLabel}</span>
        {centerLabel && <span className="truncate px-1.5">{centerLabel}</span>}
        <span>{rightLabel}</span>
      </div>
    </div>
  );
};
