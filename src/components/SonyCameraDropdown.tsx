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
    tone: 'coral' | 'indigo'
  ) => (
    <div className="py-2">
      <div className="px-3 py-1 flex items-center justify-between text-xs font-bold">
        <span className={tone === 'coral' ? 'text-[#B84220]' : 'text-[#473399]'}>{title}</span>
        <span className="tabular-nums text-[#4C4943] font-medium">{dims}</span>
      </div>
      <div className="mt-1 space-y-1">
        {list.map((cam) => {
          const active = cam.id === selectedCamera.id;
          return (
            <button
              key={cam.id}
              type="button"
              onClick={() => pickCamera(cam)}
              className={`w-full text-left px-3 py-2.5 rounded-2xl flex items-start justify-between gap-2 cursor-pointer ios-press border ${
                active
                  ? tone === 'coral'
                    ? 'bg-gradient-to-r from-[#FFE8DE]/95 to-[#FFF4EE]/90 border-[#F2A78B]'
                    : 'bg-gradient-to-r from-[#ECE7FF]/95 to-[#E4F6F5]/90 border-[#B7A6F5]'
                  : 'bg-white/45 hover:bg-white/85 border-transparent'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold text-[#171514]">{cam.name}</span>
                  {cam.isUserCamera && (
                    <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#E56A43] to-[#D04868] text-white text-[10px] font-semibold">
                      Yours
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#4C4943] mt-0.5 line-clamp-1">{cam.tagline}</p>
                <p className="text-xs tabular-nums text-[#4C4943] mt-0.5">
                  {cam.megapixels}MP · {cam.afPoints} AF ·{' '}
                  {cam.ibisStops > 0 ? `${cam.ibisStops}-stop IBIS` : 'No IBIS'}
                  {cam.hasGlobalShutter ? ' · Global shutter' : cam.hasAIChip ? ' · AI chip' : ''}
                </p>
              </div>
              {active && (
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-white ${
                    tone === 'coral' ? 'bg-[#E56A43]' : 'bg-[#5B46B3]'
                  }`}
                >
                  <Check strokeWidth={2.2} className="w-3.5 h-3.5" />
                </span>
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
        className={`flex items-center gap-2.5 pl-2.5 pr-3 py-1.5 rounded-full liquid-glass-pill cursor-pointer ios-press ${
          open || pulseHighlight ? 'border-[#E56A43] ring-2 ring-[#E56A43]/25' : ''
        }`}
      >
        <span
          className="w-7 h-7 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs"
          style={{
            background:
              selectedCamera.sensorFormat === 'APS-C'
                ? 'linear-gradient(135deg, #E56A43, #D04868)'
                : 'linear-gradient(135deg, #5B46B3, #128A8A)',
          }}
        >
          <Camera strokeWidth={1.9} className="w-3.5 h-3.5" />
        </span>
        <div className="text-left leading-tight">
          <div className="text-[13px] font-bold text-[#171514]">{selectedCamera.name}</div>
          <div className="text-[11px] tabular-nums font-medium text-[#4C4943]">
            {selectedCamera.sensorFormat} {selectedCamera.cropFactor}× · {selectedCamera.megapixels}MP
          </div>
        </div>
        <ChevronDown
          strokeWidth={2}
          className={`w-4 h-4 text-[#4C4943] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#E56A43]' : ''
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-50 bg-[#17151E]/45 sm:bg-transparent backdrop-blur-xs sm:backdrop-blur-none"
              onClick={() => setOpen(false)}
            />
            <div
              ref={sheetRef}
              role="listbox"
              aria-label="Select Sony E-Mount Camera"
              className="fixed left-0 right-0 bottom-0 sm:left-auto sm:bottom-auto sm:right-4 sm:top-[68px] w-full sm:w-[min(400px,calc(100vw-32px))] max-h-[82vh] sm:max-h-[min(570px,calc(100vh-88px))] overflow-y-auto rounded-t-[30px] sm:rounded-[24px] liquid-glass-sheet z-[60] p-3.5 pb-[calc(18px+env(safe-area-inset-bottom,0px))] sm:pb-3.5 animate-ios-sheet sm:animate-ios-popover"
            >
              <div className="pt-1 pb-2 flex justify-center sm:hidden">
                <div className="w-10 h-1.5 rounded-full bg-black/15" />
              </div>

              <div className="px-2 pb-2.5 border-b border-black/8 flex items-center justify-between">
                <div>
                  <div className="text-[14.5px] font-bold text-[#171514]">Sony E-Mount bodies</div>
                  <div className="text-xs text-[#4C4943]">
                    Updates sensor crop, IBIS, Dual ISO, AF & Live Shoot math
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close camera selector"
                  className="sm:hidden p-1.5 rounded-full bg-white/80 text-[#171514] ios-press"
                >
                  <X strokeWidth={1.75} className="w-4 h-4" />
                </button>
              </div>

              <div className="divide-y divide-black/8">
                {renderCameraGroup('APS-C (1.5× reach)', '23.3 × 15.5 mm', apscCameras, 'coral')}
                {renderCameraGroup('Full-Frame (1.0× wide)', '35.9 × 23.9 mm', ffCameras, 'indigo')}
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
};
