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
      <div className="bg-white rounded-[22px] border border-[#E6E3DA] p-3.5 shadow-[0_2px_10px_rgba(20,20,19,0.04)]">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#D97757]" />
            <span className="text-xs font-bold text-[#141413]">
              Captured Shots ({shots.length})
            </span>
            <span className="text-[11px] text-[#6F6D66] hidden sm:inline">
              Tap any shot to inspect EXIF & score
            </span>
          </div>
          <button
            type="button"
            onClick={onClearShots}
            className="text-[11px] font-semibold text-[#6F6D66] hover:text-[#B94A3E] flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
          {shots.map((shot) => (
            <button
              key={shot.id}
              type="button"
              onClick={() => setInspectShot(shot)}
              className="shrink-0 w-44 rounded-2xl overflow-hidden border border-[#E6E3DA] hover:border-[#D97757] transition group text-left bg-[#FAF9F5] cursor-pointer active:scale-[0.98]"
            >
              <div className="relative aspect-[16/10] bg-[#141413] overflow-hidden">
                <img
                  src={shot.dataUrl}
                  alt={shot.scenarioTitle}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <span
                  className={`absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono-tech font-bold shadow ${
                    shot.telemetry.overallScore >= 82
                      ? 'bg-[#3D7A5A] text-white'
                      : shot.telemetry.overallScore >= 58
                      ? 'bg-[#D97757] text-white'
                      : 'bg-[#B94A3E] text-white'
                  }`}
                >
                  {shot.telemetry.overallScore}
                </span>
              </div>
              <div className="p-2.5">
                <div className="text-[11px] font-bold text-[#141413] truncate">
                  {shot.scenarioTitle}
                </div>
                <div className="text-[10px] font-mono-tech text-[#6F6D66] truncate mt-0.5">
                  {shot.cameraName} · {formatAperture(shot.settings.aperture)} ·{' '}
                  {formatShutter(shot.settings.shutterSeconds)} · ISO {shot.settings.iso}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* iOS Bottom Sheet / Modal EXIF Preview */}
      {inspectShot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect captured shot: ${inspectShot.scenarioTitle}`}
          className="fixed inset-0 z-50 bg-[#141413]/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setInspectShot(null)}
        >
          <div
            className="bg-[#FAF9F5] rounded-t-[28px] sm:rounded-[28px] max-w-2xl w-full overflow-hidden shadow-2xl border border-[#E6E3DA] animate-ios-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
              <div className="w-10 h-1 rounded-full bg-[#D6D2C6]" />
            </div>
            <div className="px-5 py-3 bg-[#FAF9F5] border-b border-[#E6E3DA] flex items-center justify-between">
              <div>
                <h3 className="font-serif-display text-base font-semibold text-[#141413]">
                  {inspectShot.scenarioTitle}
                </h3>
                <p className="text-[11px] text-[#6F6D66] font-mono-tech">
                  {inspectShot.cameraName} · Captured {inspectShot.timestamp}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close photo preview"
                onClick={() => setInspectShot(null)}
                className="p-2 rounded-full bg-white border border-[#E6E3DA] hover:bg-[#FDF3EE] text-[#141413] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#121110]">
              <img
                src={inspectShot.dataUrl}
                alt={inspectShot.scenarioTitle}
                className="w-full h-auto max-h-[52vh] object-contain mx-auto"
              />
            </div>
            <div className="p-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] sm:pb-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center font-mono-tech">
              <div className="p-2.5 rounded-2xl bg-white border border-[#E6E3DA]">
                <div className="text-[10px] text-[#6F6D66]">APERTURE</div>
                <div className="text-sm font-bold text-[#B85636]">
                  {formatAperture(inspectShot.settings.aperture)}
                </div>
              </div>
              <div className="p-2.5 rounded-2xl bg-white border border-[#E6E3DA]">
                <div className="text-[10px] text-[#6F6D66]">SHUTTER</div>
                <div className="text-sm font-bold text-[#2D6146]">
                  {formatShutter(inspectShot.settings.shutterSeconds)}
                </div>
              </div>
              <div className="p-2.5 rounded-2xl bg-white border border-[#E6E3DA]">
                <div className="text-[10px] text-[#6F6D66]">ISO · FOCAL</div>
                <div className="text-sm font-bold text-[#141413]">
                  {inspectShot.settings.iso} · {inspectShot.telemetry.effectiveFocalMm}mm
                </div>
              </div>
              <div className="p-2.5 rounded-2xl bg-[#EEF6F1] border border-[#CCE2D5]">
                <div className="text-[10px] text-[#2D6146]">OPTICAL SCORE</div>
                <div className="text-sm font-bold text-[#2D6146]">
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
