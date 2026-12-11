import React, { useEffect, useRef, useState } from 'react';
import { SONY_CAMERAS } from '../data/sonyCameras';
import type { SonyCameraSpec } from '../types/camera';
import { Camera, Check, ChevronDown, Cpu, Sparkles } from 'lucide-react';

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

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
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

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`flex items-center gap-2.5 pl-3 pr-2.5 py-1.5 rounded-xl bg-white border transition-all cursor-pointer shadow-xs ${
          open
            ? 'border-[#1A73E8] ring-3 ring-[#1A73E8]/15'
            : pulseHighlight
            ? 'border-[#1A73E8] ring-4 ring-[#1A73E8]/20 animate-pulse-soft'
            : 'border-[#D8E1EE] hover:border-[#1A73E8]/70'
        }`}
      >
        <div className="w-7 h-7 rounded-lg bg-[#E8F0FE] text-[#1A73E8] flex items-center justify-center shrink-0">
          <Camera className="w-4 h-4" />
        </div>
        <div className="text-left leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="text-xs sm:text-sm font-bold text-[#202124]">
              {selectedCamera.name}
            </span>
            {selectedCamera.isUserCamera && (
              <span className="hidden sm:inline-block px-1.5 py-0.2 rounded bg-[#E8F0FE] text-[#174EA6] text-[10px] font-semibold">
                Yours
              </span>
            )}
          </div>
          <div className="text-[10.5px] font-mono-tech text-[#5F6368] flex items-center gap-1.5">
            <span
              className={
                selectedCamera.sensorFormat === 'APS-C'
                  ? 'text-[#1A73E8] font-semibold'
                  : 'text-[#1E8E3E] font-semibold'
              }
            >
              {selectedCamera.sensorFormat} ({selectedCamera.cropFactor}×)
            </span>
            <span>·</span>
            <span>{selectedCamera.megapixels}MP</span>
            <span className="hidden md:inline">·</span>
            <span className="hidden md:inline">
              {selectedCamera.ibisStops > 0 ? `${selectedCamera.ibisStops}-stop IBIS` : 'No IBIS'}
            </span>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[#5F6368] transition-transform ${open ? 'rotate-180 text-[#1A73E8]' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="fixed sm:absolute right-3 sm:right-0 top-[68px] sm:top-auto sm:mt-2 w-[min(380px,calc(100vw-24px))] max-h-[min(560px,calc(100vh-92px))] overflow-y-auto rounded-2xl bg-white border border-[#D8E1EE] shadow-[0_16px_44px_rgba(15,23,42,0.16)] z-50 p-2"
        >
          <div className="px-2.5 py-2 border-b border-[#EEF3FA] flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-[#202124]">Select Sony E-Mount Camera</div>
              <div className="text-[11px] text-[#5F6368]">
                Instantly updates sensor size, crop factor, IBIS, AI AF & shutter physics
              </div>
            </div>
          </div>

          {/* APS-C Group */}
          <div className="mt-2">
            <div className="px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[#1A73E8] flex items-center justify-between">
              <span>APS-C Sensors · 1.5× Crop Reach</span>
              <span className="font-mono-tech text-[#5F6368] font-normal">23.3 × 15.5 mm</span>
            </div>
            <div className="space-y-1 mt-1">
              {apscCameras.map((cam) => {
                const active = cam.id === selectedCamera.id;
                return (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => {
                      onSelectCamera(cam);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-xl transition flex items-start justify-between gap-2 cursor-pointer ${
                      active
                        ? 'bg-[#E8F0FE] border border-[#1A73E8]/40'
                        : 'hover:bg-[#F8FAFD] border border-transparent'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-[#202124]">{cam.name}</span>
                        {cam.isUserCamera && (
                          <span className="px-1.5 py-0.2 rounded-full bg-[#1A73E8] text-white text-[9.5px] font-semibold">
                            Your Camera
                          </span>
                        )}
                        <span className="px-1.5 py-0.2 rounded-full bg-[#E6F4EA] text-[#137333] text-[9.5px] font-semibold">
                          {cam.highlightBadge}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-[#5F6368] mt-0.5 line-clamp-1">
                        {cam.tagline}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] font-mono-tech text-[#5F6368]">
                        <span>{cam.megapixels}MP</span>
                        <span>·</span>
                        <span>{cam.afPoints} AF pts</span>
                        <span>·</span>
                        <span>{cam.ibisStops > 0 ? `${cam.ibisStops}st IBIS` : 'No IBIS'}</span>
                        {cam.hasAIChip && (
                          <span className="inline-flex items-center gap-0.5 text-[#1A73E8] font-semibold">
                            <Cpu className="w-2.5 h-2.5" /> AI
                          </span>
                        )}
                      </div>
                    </div>
                    {active && <Check className="w-4 h-4 text-[#1A73E8] shrink-0 mt-1" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Full-Frame Group */}
          <div className="mt-3 pt-2 border-t border-[#EEF3FA]">
            <div className="px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[#1E8E3E] flex items-center justify-between">
              <span>Full-Frame Sensors · 1.0× Wide & Low-Light</span>
              <span className="font-mono-tech text-[#5F6368] font-normal">35.9 × 23.9 mm</span>
            </div>
            <div className="space-y-1 mt-1">
              {ffCameras.map((cam) => {
                const active = cam.id === selectedCamera.id;
                return (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => {
                      onSelectCamera(cam);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-xl transition flex items-start justify-between gap-2 cursor-pointer ${
                      active
                        ? 'bg-[#E6F4EA] border border-[#1E8E3E]/40'
                        : 'hover:bg-[#F8FAFD] border border-transparent'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-[#202124]">{cam.name}</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-[#E8F0FE] text-[#174EA6] text-[9.5px] font-semibold">
                          {cam.highlightBadge}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-[#5F6368] mt-0.5 line-clamp-1">
                        {cam.tagline}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] font-mono-tech text-[#5F6368]">
                        <span>{cam.megapixels}MP</span>
                        <span>·</span>
                        <span>{cam.ibisStops}st IBIS</span>
                        <span>·</span>
                        <span>{cam.maxBurstFps}fps</span>
                        {cam.hasGlobalShutter && (
                          <span className="inline-flex items-center gap-0.5 text-[#1E8E3E] font-semibold">
                            <Sparkles className="w-2.5 h-2.5" /> Global
                          </span>
                        )}
                      </div>
                    </div>
                    {active && <Check className="w-4 h-4 text-[#1E8E3E] shrink-0 mt-1" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
