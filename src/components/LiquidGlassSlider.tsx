import React, { useEffect, useState } from 'react';
import { hapticLight, hapticSelection } from '../native/liveShootBridge';
import { Pencil } from 'lucide-react';

interface LiquidGlassSliderProps {
  label: string;
  icon?: React.ReactNode;
  ariaLabel: string;
  /** Normalized 0..1 position of current value along the continuous track */
  normalizedValue: number;
  /** Called continuously as the user glides (0..1) */
  onChangeNormalized: (norm: number) => void;
  /** Formatted display value shown in the editable glass chip (e.g. "f/2.8", "1/320", "ISO 640") */
  displayValue: string;
  /** Raw text placed inside the input when user taps to edit directly (e.g. "2.8", "1/320", "640") */
  editInitialValue: string;
  /** Parses & commits direct user input; returns true if accepted */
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
      ? 'linear-gradient(90deg, #5AA07A 0%, #3D7A5A 100%)'
      : accent === 'spectrum'
      ? 'linear-gradient(90deg, #6D93B8 0%, #EFEAE0 48%, #D97757 100%)'
      : 'linear-gradient(90deg, #E79B7E 0%, #D97757 100%)';

  const valueTextColor =
    accent === 'sage' ? 'text-[#2D6146]' : accent === 'spectrum' ? 'text-[#141413]' : 'text-[#A84B2C]';

  return (
    <div
      className={`rounded-[20px] border transition-all duration-250 ${
        compact ? 'p-2.5' : 'p-3'
      } ${
        highlighted
          ? 'liquid-glass-subcard ring-2 ring-[#D97757]/32 border-[#EABEA9]'
          : 'liquid-glass-subcard border-white/80'
      }`}
    >
      {/* Top Row: Label + Direct Editable Value Pill */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {icon}
          <span className={`${compact ? 'text-[11.5px]' : 'text-xs'} font-bold text-[#141413] truncate`}>
            {label}
          </span>
          {badge}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {helperTag && (
            <span className="hidden sm:inline text-[10px] font-sans text-[#6F6D66]">{helperTag}</span>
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
              className="w-20 px-2 py-0.5 rounded-full liquid-glass-input font-mono-tech text-xs font-bold text-[#141413] text-right focus:outline-none"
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
              className="group inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full liquid-glass-pill hover:border-[#D97757]/60 transition cursor-text ios-press"
            >
              <span className={`font-mono-tech ${compact ? 'text-xs' : 'text-[13px]'} font-bold ${valueTextColor}`}>
                {displayValue}
              </span>
              <Pencil className="w-2.5 h-2.5 text-[#8E8A80] group-hover:text-[#D97757] transition-colors" />
            </button>
          )}
        </div>
      </div>

      {/* Continuous iOS 26/27 Liquid Glass Glide Track & Stretchy Droplet Thumb */}
      <div className="relative h-7 flex items-center select-none touch-none">
        {/* Glass Track Well */}
        <div
          className={`relative w-full rounded-full overflow-hidden transition-all duration-200 ${
            dragging ? 'h-2.5' : 'h-2'
          }`}
          style={{
            background:
              accent === 'spectrum'
                ? 'linear-gradient(90deg, rgba(109,147,184,0.68) 0%, rgba(242,238,229,0.92) 48%, rgba(217,119,87,0.78) 100%)'
                : 'rgba(214, 209, 198, 0.56)',
            boxShadow: 'inset 0 1px 2px rgba(20, 20, 19, 0.12), 0 1px 0 rgba(255, 255, 255, 0.85)',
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
            left: `calc(${fillPct}% - 16px)`,
            transform: `translateY(-50%) ${dragging ? 'scaleX(1.22) scaleY(1.14)' : 'scale(1)'}`,
            transition: dragging
              ? 'transform 220ms cubic-bezier(0.32, 1.24, 0.42, 1)'
              : 'transform 320ms cubic-bezier(0.32, 1.24, 0.42, 1)',
          }}
        >
          <div
            className={`w-8 h-5 rounded-full flex items-center justify-center relative overflow-hidden ${
              dragging ? 'liquid-slider-thumb-dragging' : 'liquid-slider-thumb'
            }`}
          >
            {/* Top specular glass glint inside thumb */}
            <span className="absolute top-0.5 inset-x-1.5 h-1.5 rounded-full bg-gradient-to-b from-white/90 to-transparent" />
            {/* Tiny optical center indicator line */}
            <span
              className={`w-1 h-2.5 rounded-full transition-opacity ${
                dragging ? 'opacity-90' : 'opacity-55'
              } ${accent === 'sage' ? 'bg-[#3D7A5A]' : 'bg-[#D97757]'}`}
            />
          </div>
        </div>

        {/* Invisible Native Range Input for 60fps Continuous Touch, Mouse & Keyboard Control */}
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

      {/* Bottom Scale Reference Labels */}
      <div className="flex justify-between text-[9.5px] font-mono-tech text-[#6F6D66] mt-0.5">
        <span>{leftLabel}</span>
        {centerLabel && <span className="truncate px-1">{centerLabel}</span>}
        <span>{rightLabel}</span>
      </div>
    </div>
  );
};
