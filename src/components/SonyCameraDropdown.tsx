import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SONY_CAMERAS } from '../data/sonyCameras';
import type { SonyCameraSpec } from '../types/camera';
import { hapticSelection } from '../native/liveShootBridge';
import { Camera, Check, ChevronDown, X } from 'lucide-react';

interface SonyCameraDropdownProps {
  selectedCamera: SonyCameraSpec;
  onSelectCamera: (camera: SonyCameraSpec) => void;
  pulseHighlight?: boolean;
}

export const SonyCameraDropdown: React.FC<SonyCameraDropdownProps> = ({
  selectedCamera,
  onSelectCamera,
  pulseHighlight = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!sheetRef.current || !sheetRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const apscCameras = SONY_CAMERAS.filter((c) => c.sensorFormat === 'APS-C');
  const ffCameras = SONY_CAMERAS.filter((c) => c.sensorFormat === 'Full-Frame');

  const pickCamera = (cam: SonyCameraSpec) => {
    void hapticSelection();
    onSelectCamera(cam);
    setOpen(false);
  };

  const renderCameraGroup = (
    title: string,
    dims: string,
    list: SonyCameraSpec[],
    tone: 'accent' | 'sage'
  ) => (
    <div className="py-2">
      <div className="px-3 py-1 flex items-center justify-between text-xs font-semibold">
        <span className={tone === 'accent' ? 'text-[#A34424]' : 'text-[#27583E]'}>{title}</span>
        <span className="tabular-nums text-[#57554F] font-normal">{dims}</span>
      </div>
      <div className="mt-1 divide-y divide-[#F0ECE2]">
        {list.map((cam) => {
          const active = cam.id === selectedCamera.id;
          return (
            <button
              key={cam.id}
              type="button"
              onClick={() => pickCamera(cam)}
              className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start justify-between gap-2 cursor-pointer ios-press ${
                active
                  ? tone === 'accent'
                    ? 'bg-[#FCF1EB]'
                    : 'bg-[#ECF5F0]'
                  : 'hover:bg-[#F7F5EE]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold text-[#1A1917]">{cam.name}</span>
                  {cam.isUserCamera && (
                    <span className="text-xs font-medium text-[#A34424]">Your camera</span>
                  )}
                </div>
                <p className="text-xs text-[#57554F] mt-0.5 line-clamp-1">{cam.tagline}</p>
                <p className="text-xs tabular-nums text-[#57554F] mt-0.5">
                  {cam.megapixels}MP · {cam.afPoints} AF ·{' '}
                  {cam.ibisStops > 0 ? `${cam.ibisStops}-stop IBIS` : 'No IBIS'}
                  {cam.hasGlobalShutter ? ' · Global shutter' : cam.hasAIChip ? ' · AI chip' : ''}
                </p>
              </div>
              {active && (
                <Check
                  strokeWidth={2}
                  className={`w-4 h-4 shrink-0 mt-1 ${
                    tone === 'accent' ? 'text-[#A34424]' : 'text-[#27583E]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          void hapticSelection();
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`flex items-center gap-2.5 pl-3 pr-3 py-1.5 rounded-full liquid-glass-pill cursor-pointer ios-press ${
          open || pulseHighlight ? 'border-[#D97757] ring-2 ring-[#D97757]/18' : ''
        }`}
      >
        <Camera strokeWidth={1.75} className="w-4 h-4 text-[#A34424] shrink-0" />
        <div className="text-left leading-tight">
          <div className="text-[13px] font-semibold text-[#1A1917]">{selectedCamera.name}</div>
          <div className="text-[11.5px] tabular-nums text-[#57554F]">
            {selectedCamera.sensorFormat} {selectedCamera.cropFactor}× · {selectedCamera.megapixels}MP
          </div>
        </div>
        <ChevronDown
          strokeWidth={1.75}
          className={`w-4 h-4 text-[#57554F] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#A34424]' : ''
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-50 bg-[#1A1917]/40 sm:bg-transparent backdrop-blur-xs sm:backdrop-blur-none"
              onClick={() => setOpen(false)}
            />
            <div
              ref={sheetRef}
              role="listbox"
              aria-label="Select Sony E-Mount Camera"
              className="fixed left-0 right-0 bottom-0 sm:left-auto sm:bottom-auto sm:right-4 sm:top-[66px] w-full sm:w-[min(390px,calc(100vw-32px))] max-h-[80vh] sm:max-h-[min(560px,calc(100vh-88px))] overflow-y-auto rounded-t-[28px] sm:rounded-[22px] liquid-glass-sheet z-[60] p-3 pb-[calc(18px+env(safe-area-inset-bottom,0px))] sm:pb-3 animate-ios-sheet sm:animate-ios-popover"
            >
              <div className="pt-1 pb-2 flex justify-center sm:hidden">
                <div className="w-10 h-1 rounded-full bg-[#D5CFC1]" />
              </div>

              <div className="px-3 pb-2.5 border-b border-[#E5E1D6] flex items-center justify-between">
                <div>
                  <div className="text-[14px] font-semibold text-[#1A1917]">Sony E-Mount cameras</div>
                  <div className="text-xs text-[#57554F]">
                    Updates sensor crop, IBIS, ISO, AF and Live Shoot specs
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close camera selector"
                  className="sm:hidden p-1.5 rounded-full bg-[#F3F0E7] text-[#1A1917] ios-press"
                >
                  <X strokeWidth={1.75} className="w-4 h-4" />
                </button>
              </div>

              <div className="divide-y divide-[#E5E1D6]">
                {renderCameraGroup('APS-C (1.5× reach)', '23.3 × 15.5 mm', apscCameras, 'accent')}
                {renderCameraGroup('Full-Frame (1.0× wide)', '35.9 × 23.9 mm', ffCameras, 'sage')}
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
};
