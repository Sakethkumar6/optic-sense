import React, { useCallback, useEffect, useRef, useState } from 'react';
import { hapticLight, hapticSelection } from '../native/liveShootBridge';
import { Camera, ChevronRight } from 'lucide-react';

export interface DockTabItem<T extends string> {
  id: T;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

interface LiquidGlassTabBarProps<T extends string> {
  tabs: DockTabItem<T>[];
  activeTab: T | 'live';
  isDarkDock: boolean;
  onSelectTab: (tab: T) => void;
  onSelectLive: () => void;
}

/** Apple Designing Fluid Interfaces (WWDC) rubber-banding formula */
function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function LiquidGlassTabBar<T extends string>({
  tabs,
  activeTab,
  isDarkDock,
  onSelectTab,
  onSelectLive,
}: LiquidGlassTabBarProps<T>) {
  const capsuleRef = useRef<HTMLDivElement | null>(null);
  const lensRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const tabsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const collapsedButton = useRef<HTMLButtonElement>(null);

  const count = tabs.length;
  const activeIdx = tabs.findIndex((t) => t.id === activeTab);
  const isLive = activeTab === 'live';

  const [minimizedTab, setMinimizedTab] = useState<string | null>(null);
  const collapsed = minimizedTab === activeTab;
  const setCollapsed = useCallback((value: boolean) => {
    setMinimizedTab(value ? activeTab : null);
  }, [activeTab]);
  const [hovered, setHovered] = useState<number | null>(null);
  const scroll = useRef({ y: 0, distance: 0 });
  const swipeStart = useRef<number | null>(null);
  const suppressClick = useRef(false);

  const physRef = useRef({
    pos: Math.max(0, activeIdx), // 0 .. count - 1
    vel: 0, // units / sec
    target: Math.max(0, activeIdx),
    scale: 1,
    targetScale: 1,
    scaleVel: 0,
    opacity: activeIdx >= 0 ? 1 : 0,
    targetOpacity: activeIdx >= 0 ? 1 : 0,
    dragging: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    moved: false,
    lastX: 0,
    lastT: 0,
    dragVel: 0,
    lastCrossedIdx: Math.max(0, activeIdx),
    rafId: 0,
    lastFrameMs: 0,
  });

  const applyLensTransform = useCallback(() => {
    const el = lensRef.current;
    if (!el) return;
    const p = physRef.current;

    // Stretch the lens briefly in proportion to its glide speed.
    const speedNorm = Math.min(1, Math.abs(p.vel) / 14);
    const stretchX = 1 + speedNorm * 0.14;
    const squashY = 1 - speedNorm * 0.045;
    const sx = p.scale * stretchX;
    const sy = p.scale * squashY;

    el.style.transform = `translate3d(${p.pos * 100}%, 0, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`;
    el.style.opacity = p.opacity.toFixed(3);
  }, []);

  const ensureLoop = useCallback(() => {
    const p = physRef.current;
    if (prefersReducedMotion()) {
      cancelAnimationFrame(p.rafId);
      p.rafId = 0;
      if (!p.dragging) p.pos = p.target;
      p.vel = 0;
      p.scale = 1;
      p.scaleVel = 0;
      p.opacity = p.targetOpacity;
      applyLensTransform();
      return;
    }

    if (p.rafId) return;
    p.lastFrameMs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - p.lastFrameMs) / 1000));
      p.lastFrameMs = now;

      // Smoothly interpolate opacity
      p.opacity += (p.targetOpacity - p.opacity) * Math.min(1, dt * 18);

      // Scale independently from horizontal motion while the user scrubs.
      const scaleK = 440;
      const scaleD = 29;
      const scaleAcc = (p.targetScale - p.scale) * scaleK - p.scaleVel * scaleD;
      p.scaleVel += scaleAcc * dt;
      p.scale += p.scaleVel * dt;

      // Settle the selection spring after release.
      if (!p.dragging) {
        const posK = 420;
        const posD = 32;
        const posAcc = (p.target - p.pos) * posK - p.vel * posD;
        p.vel += posAcc * dt;
        p.pos += p.vel * dt;
      }

      applyLensTransform();

      const settled =
        !p.dragging &&
        Math.abs(p.target - p.pos) < 0.0015 &&
        Math.abs(p.vel) < 0.005 &&
        Math.abs(p.targetScale - p.scale) < 0.0015 &&
        Math.abs(p.scaleVel) < 0.005 &&
        Math.abs(p.targetOpacity - p.opacity) < 0.01;

      if (settled) {
        p.pos = p.target;
        p.vel = 0;
        p.scale = p.targetScale;
        p.scaleVel = 0;
        p.opacity = p.targetOpacity;
        applyLensTransform();
        p.rafId = 0;
      } else {
        p.rafId = window.requestAnimationFrame(step);
      }
    };

    p.rafId = window.requestAnimationFrame(step);
  }, [applyLensTransform]);

  const settle = useCallback((index: number) => {
    const p = physRef.current;
    p.dragging = false;
    p.pointerId = -1;
    p.targetOpacity = index >= 0 ? 1 : 0;
    if (index >= 0) {
      if (p.opacity < 0.1) p.pos = index;
      p.target = index;
    }
    p.targetScale = 1;
    setHovered(null);
    ensureLoop();
  }, [ensureLoop]);

  useEffect(() => {
    scroll.current = { y: Math.max(0, window.scrollY), distance: 0 };
    const frame = requestAnimationFrame(() => {
      setCollapsed(false);
      if (!physRef.current.dragging) settle(activeIdx);
    });
    return () => cancelAnimationFrame(frame);
  }, [activeIdx, settle, setCollapsed]);

  useEffect(() => {
    const p = physRef.current;
    const onBlur = () => {
      if (p.dragging) {
        suppressClick.current = true;
        settle(activeIdx);
      }
      swipeStart.current = null;
    };
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => settle(activeIdx);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onBlur);
    motion.addEventListener('change', onChange);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onBlur);
      motion.removeEventListener('change', onChange);
      cancelAnimationFrame(p.rafId);
      p.rafId = 0;
    };
  }, [activeIdx, settle]);

  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const state = scroll.current;
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      // Clamp both elastic scroll edges before detecting changes of direction.
      const y = Math.min(max, Math.max(0, window.scrollY));
      const dy = y - state.y;
      state.y = y;
      if (max < 88 || y <= 24 || physRef.current.dragging || navRef.current?.matches(':has(:focus-visible)')) {
        state.distance = 0;
        setCollapsed(false);
        return;
      }
      if (!dy || document.querySelector('dialog[open]')) return;
      state.distance = state.distance * dy < 0 ? dy : state.distance + dy;
      if (state.distance < -12 || (y > 55 && state.distance > 26)) {
        setCollapsed(state.distance > 0);
        state.distance = 0;
      }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(measure); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [setCollapsed]);

  function expand() {
    if (!collapsed) return;
    const returnFocus = collapsedButton.current?.matches(':focus-visible');
    scroll.current.distance = 0;
    void hapticLight();
    setCollapsed(false);
    if (returnFocus) requestAnimationFrame(() => tabsRef.current[Math.max(activeIdx, 0)]?.focus({ preventScroll: true }));
  }

  const nearest = (position: number) => Math.min(count - 1, Math.max(0, Math.round(position)));
  function position(x: number) {
    const box = capsuleRef.current!.getBoundingClientRect();
    const raw = (x - box.left) * count / Math.max(1, box.width) - 0.5;
    if (raw < 0) return rubberband(raw, 0.45);
    if (raw > count - 1) return count - 1 + rubberband(raw - count + 1, 0.45);
    return raw;
  }

  function start(e: React.PointerEvent<HTMLDivElement>) {
    const p = physRef.current;
    if (!e.isPrimary || p.dragging || e.button !== 0 || collapsed || !(e.target as Element).closest('button')) return;
    suppressClick.current = false;
    const index = nearest(position(e.clientX));
    p.pointerId = e.pointerId;
    p.startX = p.lastX = e.clientX;
    p.startY = e.clientY;
    p.lastT = e.timeStamp;
    p.dragVel = 0;
    p.moved = false;
    p.lastCrossedIdx = index;
    p.dragging = true;
    if (isLive) p.pos = index;
    p.targetScale = 1.06;
    p.targetOpacity = 1;
    setHovered(index);
    // Capture on the actual button so normal taps keep native click semantics.
    (e.target as Element).closest('button')?.setPointerCapture(e.pointerId);
    ensureLoop();
  }

  function move(e: React.PointerEvent<HTMLDivElement>) {
    const p = physRef.current;
    if (!p.dragging || e.pointerId !== p.pointerId) return;
    if (!p.moved && Math.abs(e.clientX - p.startX) < 6) return;
    p.moved = true;
    const slot = Math.max(1, e.currentTarget.clientWidth / count);
    const dt = Math.max(8, e.timeStamp - p.lastT);
    const velocity = (e.clientX - p.lastX) / slot * 1000 / dt;
    p.dragVel = p.dragVel * 0.52 + velocity * 0.48;
    p.lastX = e.clientX;
    p.lastT = e.timeStamp;
    p.pos = position(e.clientX);
    p.vel = p.dragVel * 0.35;
    p.targetScale = 1.09;
    const index = nearest(p.pos);
    if (index !== p.lastCrossedIdx) {
      p.lastCrossedIdx = index;
      setHovered(index);
      void hapticSelection();
    }
    applyLensTransform();
  }

  function finish(e: React.PointerEvent<HTMLDivElement>) {
    const p = physRef.current;
    if (!p.dragging || e.pointerId !== p.pointerId) return;
    const cancelled = e.type !== 'pointerup' || Math.abs(e.clientY - p.startY) > 44;
    suppressClick.current = cancelled || p.moved;
    if (cancelled || !p.moved) {
      settle(activeIdx);
      return;
    }
    // A flick can tip a boundary decision, never skip the tab under the finger.
    const extra = e.timeStamp - p.lastT > 80 ? 0 : Math.max(-0.12, Math.min(0.12, p.dragVel * 0.02));
    const index = nearest(position(e.clientX) + extra);
    p.vel = Math.min(7, Math.max(-7, p.dragVel * 0.3));
    // Only the committed tab may keep the lens. Live can reject a switch
    // while a recording is still in progress.
    settle(activeIdx);
    if (index !== activeIdx) onSelectTab(tabs[index].id);
  }

  function selectWithKey(e: React.KeyboardEvent, index: number) {
    const keys: Record<string, number> = {
      ArrowRight: (index + 1) % count, ArrowLeft: (index + count - 1) % count,
      Home: 0, End: count - 1,
    };
    const next = keys[e.key];
    if (next === undefined) return;
    e.preventDefault();
    tabsRef.current[next]?.focus({ preventScroll: true });
    if (next !== activeIdx) onSelectTab(tabs[next].id);
  }

  const Current = tabs[activeIdx]?.icon ?? Camera;
  return (
    <nav className="dock" aria-label="Primary navigation" ref={navRef} data-dark={isDarkDock}
      data-dock-collapsed={collapsed}>
      <div className="dock-position">
        <div className="dock-glass">
          <button className="dock-expand" aria-label={`Expand navigation, ${tabs[activeIdx]?.label ?? 'Live'}`}
            ref={collapsedButton} aria-hidden={!collapsed} tabIndex={collapsed ? 0 : -1}
            onClick={expand}
            onPointerDown={e => {
              if (e.button !== 0 || !e.isPrimary) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              swipeStart.current = e.clientX;
            }}
            onPointerMove={e => {
              if (e.isPrimary && swipeStart.current !== null && e.clientX - swipeStart.current > 18) {
                swipeStart.current = null;
                expand();
              }
            }}
            onLostPointerCapture={() => { swipeStart.current = null; }}>
            <Current className="size-6" strokeWidth={2.1} /><ChevronRight size={13} />
          </button>
          <div className="dock-tabs" role="tablist" aria-label="Workspaces" ref={capsuleRef}
            aria-hidden={collapsed} inert={collapsed} onPointerDown={start} onPointerMove={move}
            onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
            <div className="dock-lens" ref={lensRef} aria-hidden="true" style={{ width: `${100 / count}%` }} />
            {tabs.map(({ id, label, icon: Icon }, index) => (
              <button type="button" role="tab" id={`tab-${id}`} aria-controls={`panel-${id}`}
                key={id} aria-selected={activeIdx === index} data-highlight={(hovered ?? activeIdx) === index}
                tabIndex={index === Math.max(activeIdx, 0) ? 0 : -1}
                ref={el => { tabsRef.current[index] = el; }}
                onKeyDown={e => selectWithKey(e, index)}
                onClick={e => {
                  if (suppressClick.current && e.detail) return;
                  onSelectTab(id);
                }}>
                <Icon className="dock-icon" strokeWidth={activeIdx === index ? 2.25 : 1.9} />
                {label}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="dock-live" tabIndex={collapsed ? -1 : 0} aria-hidden={collapsed}
          aria-label="Open Live camera" aria-pressed={isLive} onClick={onSelectLive}>
          <Camera className="dock-icon" strokeWidth={2.2} />Live
        </button>
      </div>
    </nav>
  );
}
