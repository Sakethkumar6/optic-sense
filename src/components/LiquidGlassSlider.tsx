import React, { useRef, useState } from 'react';
import { hapticLight, hapticSelection } from '../native/liveShootBridge';


export type SliderAccent = 'rose' | 'coral' | 'emerald' | 'indigo' | 'teal' | 'spectrum' | 'terracotta' | 'sage';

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

const colors = { coral: 'amber', emerald: 'sky', teal: 'mint', indigo: 'violet', spectrum: 'spectrum',
  rose: 'rose', terracotta: 'amber', sage: 'mint' };

export function LiquidGlassSlider({
  label, icon, ariaLabel, normalizedValue, onChangeNormalized, displayValue, editInitialValue,
  onCommitDirectInput, inputPlaceholder, badge, accent = 'coral', leftLabel, rightLabel, centerLabel,
}: LiquidGlassSliderProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [dragging, setDragging] = useState(false);
  const cancelled = useRef(false);
  const fraction = Math.max(0, Math.min(1, normalizedValue));
  const position = `${fraction * 100}%`;
  const valueButton = useRef<HTMLButtonElement>(null);

  function endEditing() {
    if (!cancelled.current && draft.trim() && draft !== editInitialValue) {
      onCommitDirectInput(draft.trim().replace(',', '.'));
      void hapticSelection();
    }
    setEditing(false);
  }

  return (
    <div className="dial" data-accent={colors[accent]} data-active={dragging}>
      <div className="dial-title">
        {icon}{label}{badge}
        {editing ? (
          <input type="text" autoFocus aria-label={`Enter exact ${label}`} placeholder={inputPlaceholder}
            inputMode={label === 'Shutter speed' || label === 'Focus distance' ? 'text' : 'decimal'}
            autoComplete="off" enterKeyHint="done" value={draft}
            onChange={event => setDraft(event.target.value)}
            onFocus={event => event.target.select()} onBlur={endEditing}
            onKeyDown={event => {
              if (event.key !== 'Escape' && event.key !== 'Enter') return;
              cancelled.current = event.key === 'Escape';
              event.currentTarget.blur();
              requestAnimationFrame(() => valueButton.current?.focus({ preventScroll: true }));
            }} />
        ) : (
          <button className="ios-press" ref={valueButton} aria-label={`Edit ${label}, ${displayValue}`}
            title={`Enter exact ${label}`}
            onClick={() => {
              void hapticLight();
              cancelled.current = false;
              setDraft(editInitialValue);
              setEditing(true);
            }}><span>{displayValue}</span></button>
        )}
      </div>
      <div className="dial-rail">
        <div className="dial-track"><i style={{ width: position }} /></div>
        <div className="dial-thumb" style={{ left: position }} />
        <input type="range" aria-label={ariaLabel} aria-valuetext={displayValue} min={0} max={1000}
          value={Math.round(fraction * 1000)}
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
            void hapticLight();
          }}
          onKeyDown={event => {
            // Single range steps can round back to the same camera value.
            const step = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 :
              event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : 0;
            if (!step) return;
            event.preventDefault();
            const increment = event.shiftKey ? 0.1 : 0.025;
            onChangeNormalized(Math.min(1, Math.max(0, fraction + step * increment)));
          }}
          onLostPointerCapture={() => setDragging(false)}
          onPointerUp={() => setDragging(false)} onPointerCancel={() => setDragging(false)}
          onBlur={() => setDragging(false)}
          onChange={e => onChangeNormalized(e.currentTarget.valueAsNumber / 1000)} />
      </div>
      <div className="dial-labels"><span>{leftLabel}</span>{centerLabel}<span>{rightLabel}</span></div>
    </div>
  );
}
