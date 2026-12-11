import React, { useEffect, useState } from 'react';
import { hapticLight, hapticSelection } from '../native/liveShootBridge';
import { Pencil } from 'lucide-react';

export type SliderAccent = 'coral' | 'emerald' | 'indigo' | 'teal' | 'spectrum' | 'terracotta' | 'sage';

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
  accent?: SliderAccent;
  leftLabel: string;
  centerLabel?: string;
  rightLabel: string;
  highlighted?: boolean;
  compact?: boolean;
}

const ACCENT_STYLES: Record<
  SliderAccent,
  {
    track: string;
    text: string;
    pillBg: string;
    thumbBar: string;
    highlightBg: string;
  }
> = {
  coral: {
    track: 'linear-gradient(90deg, #F39B73 0%, #E56A43 60%, #D04868 100%)',
    text: 'text-[#B84220]',
    pillBg: 'bg-[#FFF0EA]/90 hover:bg-[#FFE3D7] border-[#F5C5B3]',
    thumbBar: 'bg-[#E56A43]',
    highlightBg: 'bg-[#FFEBE3]/70',
  },
  terracotta: {
    track: 'linear-gradient(90deg, #F39B73 0%, #E56A43 60%, #D04868 100%)',
    text: 'text-[#B84220]',
    pillBg: 'bg-[#FFF0EA]/90 hover:bg-[#FFE3D7] border-[#F5C5B3]',
    thumbBar: 'bg-[#E56A43]',
    highlightBg: 'bg-[#FFEBE3]/70',
  },
  emerald: {
    track: 'linear-gradient(90deg, #43C292 0%, #1F9668 60%, #128A8A 100%)',
    text: 'text-[#156E4C]',
    pillBg: 'bg-[#E3F8F0]/90 hover:bg-[#D1F3E6] border-[#A8E3CC]',
    thumbBar: 'bg-[#1F9668]',
    highlightBg: 'bg-[#E2F7EF]/70',
  },
  sage: {
    track: 'linear-gradient(90deg, #43C292 0%, #1F9668 60%, #128A8A 100%)',
    text: 'text-[#156E4C]',
    pillBg: 'bg-[#E3F8F0]/90 hover:bg-[#D1F3E6] border-[#A8E3CC]',
    thumbBar: 'bg-[#1F9668]',
    highlightBg: 'bg-[#E2F7EF]/70',
  },
  indigo: {
    track: 'linear-gradient(90deg, #8B76E0 0%, #5B46B3 65%, #8C4BA8 100%)',
    text: 'text-[#473399]',
    pillBg: 'bg-[#EFEAFF]/90 hover:bg-[#E3DBFF] border-[#C9BCFA]',
    thumbBar: 'bg-[#5B46B3]',
    highlightBg: 'bg-[#EFEAFF]/70',
  },
  teal: {
    track: 'linear-gradient(90deg, #32B8B8 0%, #128A8A 65%, #2C67A8 100%)',
    text: 'text-[#0E6B6B]',
    pillBg: 'bg-[#E0F5F6]/90 hover:bg-[#CEEEF0] border-[#A5DDE0]',
    thumbBar: 'bg-[#128A8A]',
    highlightBg: 'bg-[#E0F5F6]/70',
  },
  spectrum: {
    track: 'linear-gradient(90deg, #3F8BE0 0%, #7AC4C4 28%, #FAF5EC 50%, #F4B24E 76%, #E56A43 100%)',
    text: 'text-[#171514]',
    pillBg: 'bg-white/85 hover:bg-white border-white/95',
    thumbBar: 'bg-[#5B46B3]',
    highlightBg: 'bg-[#FFF4E5]/70',
  },
};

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
  accent = 'coral',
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
  const theme = ACCENT_STYLES[accent] ?? ACCENT_STYLES.coral;

  const commitDraft = () => {
    if (draft.trim().length > 0) {
      onCommitDirectInput(draft);
      void hapticSelection();
    }
    setEditing(false);
  };

  return (
    <div
      className={`${compact ? 'py-2.5' : 'py-3'} ${
        highlighted ? `px-3 -mx-3 rounded-2xl ${theme.highlightBg}` : ''
      }`}
    >
      {/* Top Row: Label + Direct Tap-to-Type Value Pill */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="shrink-0">{icon}</span>
          <span className="text-[13px] font-semibold text-[#171514] truncate">{label}</span>
          {badge}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {helperTag && (
            <span className="hidden sm:inline text-xs font-medium text-[#4C4943]">{helperTag}</span>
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
              className="w-24 px-2.5 py-0.5 rounded-full liquid-glass-input tabular-nums text-[13px] font-semibold text-[#171514] text-right focus:outline-none"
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
              className={`group inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border cursor-text ios-press ${theme.pillBg}`}
            >
              <span className={`tabular-nums text-[13px] font-bold ${theme.text}`}>
                {displayValue}
              </span>
              <Pencil
                strokeWidth={1.75}
                className="w-3 h-3 text-[#4C4943] opacity-65 group-hover:opacity-100 transition-opacity duration-150"
              />
            </button>
          )}
        </div>
      </div>

      {/* Continuous iOS 27 Liquid Glass Glide Track & Stretchy Droplet Thumb */}
      <div className="relative h-7 flex items-center select-none touch-pan-y">
        <div
          className={`relative w-full rounded-full overflow-hidden transition-[height] duration-150 ${
            dragging ? 'h-2.5' : 'h-2'
          }`}
          style={{
            background: accent === 'spectrum' ? theme.track : 'rgba(23, 21, 20, 0.1)',
          }}
        >
          {accent !== 'spectrum' && (
            <div
              className="absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${fillPct}%`,
                background: theme.track,
              }}
            />
          )}
        </div>

        {/* Refractive iOS 27 Liquid Glass Pill Thumb */}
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
            <span className="absolute top-0.5 inset-x-1.5 h-1.5 rounded-full bg-gradient-to-b from-white/95 to-transparent" />
            <span
              className={`w-0.5 h-2.5 rounded-full transition-opacity duration-150 ${
                dragging ? 'opacity-95' : 'opacity-65'
              } ${theme.thumbBar}`}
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

      {/* Bottom Scale Reference Labels */}
      <div className="flex justify-between text-[11.5px] tabular-nums text-[#4C4943] mt-0.5">
        <span>{leftLabel}</span>
        {centerLabel && <span className="truncate px-1.5 font-medium">{centerLabel}</span>}
        <span>{rightLabel}</span>
      </div>
    </div>
  );
};
