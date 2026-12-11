import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { hapticLight } from '../native/liveShootBridge';

interface SheetProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}

// Native dialog provides focus containment, background inertness, and focus return.
export function Sheet({ title, children, onClose, wide }: SheetProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const drag = useRef<{ id: number; y: number; last: number; time: number; velocity: number } | null>(null);
  const closeRef = useRef(onClose);
  useLayoutEffect(() => { closeRef.current = onClose; }, [onClose]);
  const close = useCallback(() => setClosing(true), []);

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => closeRef.current(),
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 185);
    return () => window.clearTimeout(timer);
  }, [closing]);

  function grab(e: PointerEvent<HTMLElement>) {
    if (closing || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('button') ||
        !matchMedia('(max-width: 639px)').matches) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, y: e.clientY, last: e.clientY, time: e.timeStamp, velocity: 0 };
    dialog.current!.dataset.drag = 'true';
  }
  function move(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.velocity = (e.clientY - d.last) / Math.max(4, e.timeStamp - d.time);
    d.time = e.timeStamp;
    d.last = e.clientY;
    const y = d.last - d.y;
    dialog.current!.style.setProperty('--offset', `${y < 0 ? y * 0.12 : y}px`);
  }
  function release(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    delete dialog.current!.dataset.drag;
    const dy = d.last - d.y;
    if (e.type === 'pointerup' && (dy > 85 || (dy > 18 && d.velocity > 0.45 && e.timeStamp - d.time < 100))) {
      void hapticLight();
      close();
    } else {
      dialog.current!.style.removeProperty('--offset');
    }
  }

  return createPortal(
    <dialog ref={dialog} aria-labelledby={id} className={wide ? 'sheet sheet-wide' : 'sheet'} data-closing={closing}
      onCancel={e => { e.preventDefault(); close(); }}
      onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="sheet-body">
        <header onPointerDown={grab} onPointerMove={move} onPointerUp={release}
          onPointerCancel={release} onLostPointerCapture={release}>
          <h2 id={id}>{title}</h2>
          <button className="round-button ios-press" aria-label={`Close ${title}`} onClick={close}><X size={18} /></button>
        </header>
        <div className="sheet-scroll">{children}</div>
      </div>
    </dialog>, document.body
  );
}
