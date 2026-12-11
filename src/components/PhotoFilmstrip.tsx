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
      <div className="bg-white rounded-2xl border border-[#E0E6EF] p-3.5 shadow-[0_1px_6px_rgba(26,115,232,0.04)]">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#1A73E8]" />
            <span className="text-xs font-bold text-[#202124]">
              Your Captured Shots ({shots.length})
            </span>
            <span className="text-[11px] text-[#5F6368]">Click any shot to inspect EXIF & score</span>
          </div>
          <button
            type="button"
            onClick={onClearShots}
            className="text-[11px] font-semibold text-[#5F6368] hover:text-[#D93025] flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-1">
          {shots.map((shot) => (
            <button
              key={shot.id}
              type="button"
              onClick={() => setInspectShot(shot)}
              className="shrink-0 w-44 rounded-xl overflow-hidden border border-[#DCE6F5] hover:border-[#1A73E8] transition group text-left bg-[#F8FAFD] cursor-pointer"
            >
              <div className="relative aspect-[16/10] bg-[#0F172A] overflow-hidden">
                <img
                  src={shot.dataUrl}
                  alt={shot.scenarioTitle}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <span
                  className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-mono-tech font-bold shadow ${
                    shot.telemetry.overallScore >= 82
                      ? 'bg-[#1E8E3E] text-white'
                      : shot.telemetry.overallScore >= 58
                      ? 'bg-[#1A73E8] text-white'
                      : 'bg-[#D93025] text-white'
                  }`}
                >
                  {shot.telemetry.overallScore}
                </span>
              </div>
              <div className="p-2">
                <div className="text-[11px] font-bold text-[#202124] truncate">
                  {shot.scenarioTitle}
                </div>
                <div className="text-[10px] font-mono-tech text-[#5F6368] truncate mt-0.5">
                  {shot.cameraName} · {formatAperture(shot.settings.aperture)} ·{' '}
                  {formatShutter(shot.settings.shutterSeconds)} · ISO {shot.settings.iso}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Shot Inspection Lightbox Modal */}
      {inspectShot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect captured shot: ${inspectShot.scenarioTitle}`}
          className="fixed inset-0 z-50 bg-[#0F172A]/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspectShot(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl border border-[#DCE6F5]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#F8FAFD] border-b border-[#E0E6EF] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#202124]">{inspectShot.scenarioTitle}</h3>
                <p className="text-[11px] text-[#5F6368] font-mono-tech">
                  {inspectShot.cameraName} · Captured {inspectShot.timestamp}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close photo preview"
                onClick={() => setInspectShot(null)}
                className="p-1.5 rounded-lg hover:bg-[#E8F0FE] text-[#5F6368] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#0B1120]">
              <img
                src={inspectShot.dataUrl}
                alt={inspectShot.scenarioTitle}
                className="w-full h-auto max-h-[55vh] object-contain mx-auto"
              />
            </div>
            <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center font-mono-tech">
              <div className="p-2 rounded-xl bg-[#F8FAFD] border border-[#E3EAF4]">
                <div className="text-[10px] text-[#5F6368]">APERTURE</div>
                <div className="text-sm font-bold text-[#1A73E8]">
                  {formatAperture(inspectShot.settings.aperture)}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-[#F8FAFD] border border-[#E3EAF4]">
                <div className="text-[10px] text-[#5F6368]">SHUTTER</div>
                <div className="text-sm font-bold text-[#1E8E3E]">
                  {formatShutter(inspectShot.settings.shutterSeconds)}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-[#F8FAFD] border border-[#E3EAF4]">
                <div className="text-[10px] text-[#5F6368]">ISO · FOCAL</div>
                <div className="text-sm font-bold text-[#202124]">
                  {inspectShot.settings.iso} · {inspectShot.telemetry.effectiveFocalMm}mm
                </div>
              </div>
              <div className="p-2 rounded-xl bg-[#E6F4EA] border border-[#CEEAD6]">
                <div className="text-[10px] text-[#137333]">OPTICAL SCORE</div>
                <div className="text-sm font-bold text-[#137333]">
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
