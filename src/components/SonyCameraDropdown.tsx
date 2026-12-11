import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SONY_CAMERAS } from '../data/sonyCameras';
import type { SonyCameraSpec } from '../types/camera';
import { hapticSelection } from '../native/liveShootBridge';
import { Camera, Check, ChevronDown, Cpu, Sparkles, X } from 'lucide-react';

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

  const renderListContent = () => (
    <>
      <div className="px-3 py-2 border-b border-[#EAE7DF] flex items-center justify-between">
        <div>
          <div className="text-xs font-bold text-[#141413]">Select Sony E-Mount Body</div>
          <div className="text-[11px] text-[#6F6D66]">
            Updates sensor crop, IBIS, Dual Base ISO, AI AF & Live Shoot specs
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close camera selector"
          className="sm:hidden p-1.5 rounded-full bg-[#F3F1EA] text-[#141413]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* APS-C Group */}
      <div className="mt-2">
        <div className="px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[#B85636] flex items-center justify-between">
          <span>APS-C · 1.5× Reach</span>
          <span className="font-mono-tech text-[#6F6D66] font-normal">23.3 × 15.5 mm</span>
        </div>
        <div className="space-y-1 mt-1">
          {apscCameras.map((cam) => {
            const active = cam.id === selectedCamera.id;
            return (
              <button
                key={cam.id}
                type="button"
                onClick={() => pickCamera(cam)}
                className={`w-full text-left px-3 py-2.5 rounded-2xl transition flex items-start justify-between gap-2 cursor-pointer active:scale-[0.99] ${
                  active
                    ? 'bg-[#FDF3EE] border border-[#EABEA9]'
                    : 'hover:bg-[#FAF9F5] border border-transparent'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-[#141413]">{cam.name}</span>
                    {cam.isUserCamera && (
                      <span className="px-1.5 py-0.2 rounded-full bg-[#D97757] text-white text-[9.5px] font-semibold">
                        Your Camera
                      </span>
                    )}
                    <span className="px-1.5 py-0.2 rounded-full bg-[#F3F1EA] text-[#5E5D59] text-[9.5px] font-semibold">
                      {cam.highlightBadge}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-[#6F6D66] mt-0.5 line-clamp-1">
                    {cam.tagline}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] font-mono-tech text-[#6F6D66]">
                    <span>{cam.megapixels}MP</span>
                    <span>·</span>
                    <span>{cam.afPoints} AF</span>
                    <span>·</span>
                    <span>{cam.ibisStops > 0 ? `${cam.ibisStops}st IBIS` : 'No IBIS'}</span>
                    {cam.hasAIChip && (
                      <span className="inline-flex items-center gap-0.5 text-[#B85636] font-semibold">
                        <Cpu className="w-2.5 h-2.5" /> AI
                      </span>
                    )}
                  </div>
                </div>
                {active && <Check className="w-4 h-4 text-[#D97757] shrink-0 mt-1" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Full-Frame Group */}
      <div className="mt-3 pt-2 border-t border-[#EAE7DF]">
        <div className="px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[#3D7A5A] flex items-center justify-between">
          <span>Full-Frame · 1.0× Wide</span>
          <span className="font-mono-tech text-[#6F6D66] font-normal">35.9 × 23.9 mm</span>
        </div>
        <div className="space-y-1 mt-1">
          {ffCameras.map((cam) => {
            const active = cam.id === selectedCamera.id;
            return (
              <button
                key={cam.id}
                type="button"
                onClick={() => pickCamera(cam)}
                className={`w-full text-left px-3 py-2.5 rounded-2xl transition flex items-start justify-between gap-2 cursor-pointer active:scale-[0.99] ${
                  active
                    ? 'bg-[#EEF6F1] border border-[#BEDBC9]'
                    : 'hover:bg-[#FAF9F5] border border-transparent'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-[#141413]">{cam.name}</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-[#F3F1EA] text-[#5E5D59] text-[9.5px] font-semibold">
                      {cam.highlightBadge}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-[#6F6D66] mt-0.5 line-clamp-1">
                    {cam.tagline}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] font-mono-tech text-[#6F6D66]">
                    <span>{cam.megapixels}MP</span>
                    <span>·</span>
                    <span>{cam.ibisStops}st IBIS</span>
                    <span>·</span>
                    <span>{cam.maxBurstFps}fps</span>
                    {cam.hasGlobalShutter && (
                      <span className="inline-flex items-center gap-0.5 text-[#3D7A5A] font-semibold">
                        <Sparkles className="w-2.5 h-2.5" /> Global
                      </span>
                    )}
                  </div>
                </div>
                {active && <Check className="w-4 h-4 text-[#3D7A5A] shrink-0 mt-1" />}
              </button>
            );
          })}
        </div>
      </div>
    </>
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
        className={`flex items-center gap-2 pl-2.5 pr-2.5 py-1.5 rounded-full liquid-glass-pill transition-all cursor-pointer active:scale-[0.97] ${
          open
            ? 'ring-2 ring-[#D97757]/35'
            : pulseHighlight
            ? 'ring-4 ring-[#D97757]/25 animate-pulse-soft'
            : 'hover:border-[#D97757]/60'
        }`}
      >
        <div className="w-7 h-7 rounded-full bg-[#FDF3EE] text-[#D97757] flex items-center justify-center shrink-0">
          <Camera className="w-3.5 h-3.5" />
        </div>
        <div className="text-left leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-[#141413]">{selectedCamera.name}</span>
            {selectedCamera.isUserCamera && (
              <span className="hidden sm:inline-block px-1.5 py-0.2 rounded-full bg-[#FDF3EE] text-[#A84B2C] text-[9.5px] font-semibold">
                Yours
              </span>
            )}
          </div>
          <div className="text-[10px] font-mono-tech text-[#6F6D66] flex items-center gap-1">
            <span
              className={
                selectedCamera.sensorFormat === 'APS-C'
                  ? 'text-[#B85636] font-semibold'
                  : 'text-[#3D7A5A] font-semibold'
              }
            >
              {selectedCamera.sensorFormat} {selectedCamera.cropFactor}×
            </span>
            <span>·</span>
            <span>{selectedCamera.megapixels}MP</span>
          </div>
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#6F6D66] transition-transform duration-200 ${
            open ? 'rotate-180 text-[#D97757]' : ''
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            {/* Backdrop on mobile (and subtle click-catcher on desktop) */}
            <div
              className="fixed inset-0 z-50 bg-[#141413]/45 sm:bg-transparent backdrop-blur-xs sm:backdrop-blur-none"
              onClick={() => setOpen(false)}
            />
            <div
              ref={sheetRef}
              role="listbox"
              aria-label="Select Sony E-Mount Camera"
              className="fixed left-0 right-0 bottom-0 sm:left-auto sm:bottom-auto sm:right-4 sm:top-[66px] w-full sm:w-[min(390px,calc(100vw-32px))] max-h-[80vh] sm:max-h-[min(560px,calc(100vh-88px))] overflow-y-auto rounded-t-[28px] sm:rounded-[22px] bg-white border border-[#E6E3DA] shadow-[0_20px_50px_rgba(20,20,19,0.22)] z-[60] p-2.5 pb-[calc(18px+env(safe-area-inset-bottom,0px))] sm:pb-2.5 animate-ios-sheet"
            >
              <div className="pt-1 pb-2 flex justify-center sm:hidden">
                <div className="w-10 h-1 rounded-full bg-[#D6D2C6]" />
              </div>
              {renderListContent()}
            </div>
          </>,
          document.body
        )}
    </div>
  );
};
