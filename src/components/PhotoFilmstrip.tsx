import React, { useEffect, useState } from 'react';
import type { CapturedShot } from '../types/camera';
import { formatAperture, formatShutter } from '../utils/optics';
import { Camera, Trash2, X } from 'lucide-react';

interface PhotoFilmstripProps {
  shots: CapturedShot[];
  onClearShots: () => void;
}

export const PhotoFilmstrip: React.FC<PhotoFilmstripProps> = ({ shots, onClearShots }) => {
  const [inspectShot, setInspectShot] = useState<CapturedShot | null>(null);

  useEffect(() => {
    if (!inspectShot) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectShot(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [inspectShot]);

  if (shots.length === 0) return null;

  return (
    <>
      <div className="surface-panel rounded-[24px] p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Camera strokeWidth={1.75} className="w-4 h-4 text-[#A34424]" />
            <h2 className="text-[14px] font-semibold text-[#1A1917]">
              Captured shots ({shots.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClearShots}
            className="text-xs font-medium text-[#57554F] hover:text-[#B5453A] flex items-center gap-1 cursor-pointer ios-press"
          >
            <Trash2 strokeWidth={1.75} className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
          {shots.map((shot) => (
            <button
              key={shot.id}
              type="button"
              onClick={() => setInspectShot(shot)}
              className="shrink-0 w-44 rounded-2xl overflow-hidden border border-[#E5E1D6] hover:border-[#D97757] group text-left bg-[#F7F5EE] cursor-pointer ios-press"
            >
              <div className="relative aspect-[16/10] bg-[#1A1917] overflow-hidden">
                <img
                  src={shot.dataUrl}
                  alt={shot.scenarioTitle}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-250"
                />
                <span
                  className={`absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full text-[11px] tabular-nums font-semibold ${
                    shot.telemetry.overallScore >= 82
                      ? 'bg-[#387354] text-white'
                      : shot.telemetry.overallScore >= 58
                      ? 'bg-[#D97757] text-white'
                      : 'bg-[#B5453A] text-white'
                  }`}
                >
                  {shot.telemetry.overallScore}
                </span>
              </div>
              <div className="p-2.5">
                <div className="text-xs font-semibold text-[#1A1917] truncate">
                  {shot.scenarioTitle}
                </div>
                <div className="text-[11px] tabular-nums text-[#57554F] truncate mt-0.5">
                  {shot.cameraName} · {formatAperture(shot.settings.aperture)} ·{' '}
                  {formatShutter(shot.settings.shutterSeconds)} · ISO {shot.settings.iso}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {inspectShot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect captured shot: ${inspectShot.scenarioTitle}`}
          className="fixed inset-0 z-50 bg-[#1A1917]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setInspectShot(null)}
        >
          <div
            className="liquid-glass-sheet rounded-t-[28px] sm:rounded-[28px] max-w-2xl w-full overflow-hidden animate-ios-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
              <div className="w-10 h-1 rounded-full bg-[#D5CFC1]" />
            </div>
            <div className="px-5 py-3.5 border-b border-[#E5E1D6] flex items-center justify-between">
              <div>
                <h3 className="font-serif-display text-lg font-semibold text-[#1A1917]">
                  {inspectShot.scenarioTitle}
                </h3>
                <p className="text-xs text-[#57554F] tabular-nums">
                  {inspectShot.cameraName} · Captured {inspectShot.timestamp}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close photo preview"
                onClick={() => setInspectShot(null)}
                className="p-2 rounded-full bg-[#F3F0E7] hover:bg-[#EAE5D9] text-[#1A1917] cursor-pointer ios-press"
              >
                <X strokeWidth={1.75} className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#121110]">
              <img
                src={inspectShot.dataUrl}
                alt={inspectShot.scenarioTitle}
                className="w-full h-auto max-h-[52vh] object-contain mx-auto"
              />
            </div>
            <div className="px-5 py-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] sm:pb-4 grid grid-cols-2 sm:grid-cols-4 divide-x divide-[#E5E1D6] text-center tabular-nums">
              <div className="px-2">
                <div className="text-xs text-[#57554F]">Aperture</div>
                <div className="text-base font-semibold text-[#A34424] mt-0.5">
                  {formatAperture(inspectShot.settings.aperture)}
                </div>
              </div>
              <div className="px-2">
                <div className="text-xs text-[#57554F]">Shutter</div>
                <div className="text-base font-semibold text-[#27583E] mt-0.5">
                  {formatShutter(inspectShot.settings.shutterSeconds)}
                </div>
              </div>
              <div className="px-2">
                <div className="text-xs text-[#57554F]">ISO · Focal</div>
                <div className="text-base font-semibold text-[#1A1917] mt-0.5">
                  {inspectShot.settings.iso} · {inspectShot.telemetry.effectiveFocalMm}mm
                </div>
              </div>
              <div className="px-2">
                <div className="text-xs text-[#57554F]">Score</div>
                <div className="text-base font-semibold text-[#27583E] mt-0.5">
                  {inspectShot.telemetry.overallScore}/100
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
