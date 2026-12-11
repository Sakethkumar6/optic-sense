import React, { useMemo, useState } from 'react';
import {
  SCENE_DIMENSION_META,
  type FeedbackKind,
  type HistoryRecord,
  type ShootMode,
} from '../utils/selfLearningOpticalModel';
import { formatAperture, formatShutter } from '../utils/optics';
import { LiquidGlassSegmented } from './LiquidGlassSegmented';
import { hapticSelection } from '../native/liveShootBridge';
import {
  Aperture,
  Calendar,
  Camera,
  Check,
  Search,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';

export type TimeRangeFilter = 'day' | '7d' | 'month' | 'year' | 'all';

interface HistoryViewProps {
  records: HistoryRecord[];
  onApplyFeedback: (recordId: string, feedback: FeedbackKind) => void;
  onDeleteRecord: (recordId: string) => void;
  onClearAll: () => void;
  onJumpToLiveShoot: () => void;
}

const FEEDBACK_BUTTONS: { kind: FeedbackKind; label: string }[] = [
  { kind: 'perfect', label: 'Perfect' },
  { kind: 'brighter', label: '+Brighter' },
  { kind: 'darker', label: '−Darker' },
  { kind: 'more-blur', label: '+Bokeh' },
  { kind: 'more-sharp', label: '+Sharper' },
  { kind: 'faster-shutter', label: 'Faster' },
];

function isWithinRange(tsMs: number, range: TimeRangeFilter, nowMs: number): boolean {
  if (range === 'all') return true;
  const ageMs = Math.max(0, nowMs - tsMs);
  const DAY = 24 * 60 * 60 * 1000;
  if (range === 'day') return ageMs <= DAY;
  if (range === '7d') return ageMs <= 7 * DAY;
  if (range === 'month') return ageMs <= 30 * DAY;
  if (range === 'year') return ageMs <= 365 * DAY;
  return true;
}

function formatDateBadge(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  records,
  onApplyFeedback,
  onDeleteRecord,
  onClearAll,
  onJumpToLiveShoot,
}) => {
  const [query, setQuery] = useState('');
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('all');
  const [modeFilter, setModeFilter] = useState<'all' | ShootMode>('all');

  const filtered = useMemo(() => {
    const nowMs = Date.now();
    const q = query.trim().toLowerCase();
    return records.filter((rec) => {
      if (!isWithinRange(rec.createdAtMs, timeRange, nowMs)) return false;
      if (modeFilter !== 'all' && rec.mode !== modeFilter) return false;
      if (!q) return true;
      const haystack = [
        rec.cameraName,
        rec.mode,
        rec.recommendation.mixSummary,
        rec.recommendation.headline,
        rec.recommendation.pictureProfile,
        formatAperture(rec.recommendation.aperture),
        formatShutter(rec.recommendation.shutterSeconds),
        `iso ${rec.recommendation.iso}`,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [records, query, timeRange, modeFilter]);

  const photoCount = filtered.filter((r) => r.mode === 'photo').length;
  const videoCount = filtered.filter((r) => r.mode === 'video').length;
  const totalProbes = filtered.reduce((s, r) => s + r.probeCount, 0);

  return (
    <div className="space-y-4">
      {/* Colorful Chromatic Header Banner */}
      <section className="glass-panel rounded-[28px] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#171514]">
              Shoot history & learned settings
            </h1>
            <p className="text-sm text-[#4C4943] mt-1">
              Review past Photo & Video recommendations, filter by time window, and rate results to train your model.
            </p>
          </div>

          {records.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="self-start sm:self-auto px-3 py-1.5 rounded-full liquid-glass-pill text-xs font-semibold text-[#B84220] inline-flex items-center gap-1.5 cursor-pointer ios-press"
            >
              <Trash2 strokeWidth={1.75} className="w-3.5 h-3.5" />
              Clear all
            </button>
          )}
        </div>

        {/* Vibrant Color-Coded Stats Row */}
        <div className="grid grid-cols-3 gap-2.5 tabular-nums">
          <div className="rounded-2xl p-3 bg-gradient-to-br from-[#FFE6DC]/80 to-[#FFF4EE]/70 border border-white/80">
            <div className="text-xs font-medium text-[#9A3A1B]">Photos logged</div>
            <div className="text-xl font-bold text-[#171514] mt-0.5">{photoCount}</div>
          </div>
          <div className="rounded-2xl p-3 bg-gradient-to-br from-[#E6E0FF]/80 to-[#F3F0FF]/70 border border-white/80">
            <div className="text-xs font-medium text-[#473399]">Videos logged</div>
            <div className="text-xl font-bold text-[#171514] mt-0.5">{videoCount}</div>
          </div>
          <div className="rounded-2xl p-3 bg-gradient-to-br from-[#D7F3EC]/80 to-[#ECFAF6]/70 border border-white/80">
            <div className="text-xs font-medium text-[#0E6B6B]">Probes analyzed</div>
            <div className="text-xl font-bold text-[#171514] mt-0.5">{totalProbes}</div>
          </div>
        </div>

        {/* Search + Time Range (Day / 7 Days / Month / Year / All) + Photo/Video Filters */}
        <div className="space-y-2.5 pt-1">
          <div className="relative">
            <Search
              strokeWidth={1.75}
              className="w-4 h-4 text-[#5B46B3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              aria-label="Search past recommendations"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by scene (night, people, hills, water), camera, f-stop, ISO…"
              className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white/80 border border-white/90 text-[13.5px] text-[#171514] placeholder:text-[#6B6760] focus:outline-none focus:border-[#E56A43] shadow-xs"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
              <Calendar strokeWidth={1.75} className="w-4 h-4 text-[#E56A43] shrink-0" />
              <LiquidGlassSegmented<TimeRangeFilter>
                ariaLabel="Filter history by time period"
                value={timeRange}
                onChange={setTimeRange}
                options={[
                  { value: 'day', label: 'Today' },
                  { value: '7d', label: '7 Days' },
                  { value: 'month', label: 'Month' },
                  { value: 'year', label: 'Year' },
                  { value: 'all', label: 'All' },
                ]}
              />
            </div>

            <LiquidGlassSegmented<'all' | ShootMode>
              ariaLabel="Filter history by photo or video"
              value={modeFilter}
              onChange={setModeFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'photo', label: 'Photo' },
                { value: 'video', label: 'Video' },
              ]}
            />
          </div>
        </div>
      </section>

      {/* Empty State OR Filtered History Cards */}
      {filtered.length === 0 ? (
        <div className="glass-panel rounded-[28px] p-8 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-full liquid-glass-orb flex items-center justify-center text-white">
            <Aperture strokeWidth={1.75} className="w-7 h-7" />
          </div>
          <h2 className="font-serif-display text-xl font-semibold text-[#171514]">
            {records.length === 0 ? 'No shoots recorded yet' : 'No shoots match your filter'}
          </h2>
          <p className="text-sm text-[#4C4943] max-w-md mx-auto">
            {records.length === 0
              ? 'Open Live Shoot and run a multi-shot multi-zoom analysis — every Photo and Video recommendation is logged here automatically.'
              : 'Try broadening your time filter (7 Days, Month, Year, All) or clearing the search query.'}
          </p>
          {records.length === 0 && (
            <button
              type="button"
              onClick={onJumpToLiveShoot}
              className="mt-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#E56A43] to-[#6B4EB8] text-white text-sm font-semibold shadow-md cursor-pointer ios-press inline-flex items-center gap-2"
            >
              <Sparkles strokeWidth={1.75} className="w-4 h-4" />
              Open Live Shoot Analyzer
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((rec) => (
            <article key={rec.id} className="glass-panel rounded-[26px] p-4 sm:p-5 space-y-3.5">
              {/* Top Header Row */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  {rec.thumbnail ? (
                    <img
                      src={rec.thumbnail}
                      alt={rec.recommendation.mixSummary}
                      className="w-16 h-16 rounded-2xl object-cover border border-white/90 shadow-xs shrink-0"
                    />
                  ) : (
                    <div
                      className="w-16 h-16 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-sm"
                      style={{
                        background:
                          rec.mode === 'video'
                            ? 'linear-gradient(135deg, #5B46B3, #128A8A)'
                            : 'linear-gradient(135deg, #E56A43, #D98A1C)',
                      }}
                    >
                      {rec.mode === 'video' ? (
                        <Video strokeWidth={1.75} className="w-6 h-6" />
                      ) : (
                        <Camera strokeWidth={1.75} className="w-6 h-6" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-white ${
                          rec.mode === 'video' ? 'bg-[#5B46B3]' : 'bg-[#E56A43]'
                        }`}
                      >
                        {rec.mode === 'video'
                          ? `Video ${rec.videoFps ?? 24}p${rec.durationSec ? ` · ${Math.round(rec.durationSec)}s` : ''}`
                          : 'Photo'}
                      </span>
                      <span className="text-xs font-semibold text-[#171514]">{rec.cameraName}</span>
                      <span className="text-xs tabular-nums text-[#4C4943]">
                        · {formatDateBadge(rec.createdAtMs)}
                      </span>
                    </div>

                    <h2 className="font-serif-display text-lg font-semibold text-[#171514] mt-1">
                      {rec.recommendation.headline}
                    </h2>
                    <p className="text-xs text-[#4C4943] mt-0.5 tabular-nums">
                      {rec.probeCount} probe shots ({rec.zoomsUsed.map((z) => `${z}×`).join(' → ')}) ·{' '}
                      {rec.recommendation.mixSummary}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Delete history record"
                  onClick={() => onDeleteRecord(rec.id)}
                  className="p-2 rounded-full hover:bg-white/70 text-[#6B6760] hover:text-[#B84220] cursor-pointer ios-press shrink-0"
                >
                  <Trash2 strokeWidth={1.75} className="w-4 h-4" />
                </button>
              </div>

              {/* Multi-Label Chromatic Scene Mix Bar */}
              <div className="h-2 rounded-full overflow-hidden flex bg-black/8">
                {rec.recommendation.dominantDimensions.map((d) => (
                  <div
                    key={d.key}
                    style={{
                      width: `${d.pct}%`,
                      backgroundColor: SCENE_DIMENSION_META[d.key].color,
                    }}
                    title={`${d.label}: ${d.pct}%`}
                  />
                ))}
              </div>

              {/* Recorded iPhone Sensor vs Recommended Sony Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs tabular-nums">
                <div className="px-3.5 py-2.5 rounded-2xl bg-white/60 border border-white/80">
                  <div className="font-semibold text-[#4C4943]">Phone sensor measured</div>
                  <div className="text-[13px] font-semibold text-[#171514] mt-0.5">
                    {formatAperture(rec.phoneReadings.aperture)} ·{' '}
                    {formatShutter(rec.phoneReadings.shutterSeconds)} · ISO {rec.phoneReadings.iso} · EV{' '}
                    {rec.phoneReadings.ev100} · {rec.phoneReadings.kelvin}K
                  </div>
                </div>

                <div className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-[#FFF1EA]/90 via-[#EDF9F4]/90 to-[#EFEAFF]/90 border border-white/90">
                  <div className="font-semibold text-[#1F9668]">Recommended for {rec.cameraName}</div>
                  <div className="text-[13px] font-bold text-[#171514] mt-0.5">
                    {formatAperture(rec.recommendation.aperture)} ·{' '}
                    {formatShutter(rec.recommendation.shutterSeconds)} · ISO {rec.recommendation.iso} ·{' '}
                    {rec.recommendation.focalLengthMm}mm · {rec.recommendation.afMode}{' '}
                    {rec.recommendation.afArea}
                  </div>
                </div>
              </div>

              {/* Self-Learning Feedback Strip */}
              <div className="pt-2 border-t border-black/8 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#4C4943] flex items-center gap-1.5">
                  <Sparkles strokeWidth={1.75} className="w-3.5 h-3.5 text-[#5B46B3]" />
                  {rec.feedbackApplied ? (
                    <span className="text-[#1F9668] font-semibold inline-flex items-center gap-1">
                      <Check strokeWidth={2} className="w-3.5 h-3.5" /> Trained model ({rec.feedbackApplied})
                    </span>
                  ) : (
                    'Teach model from this shoot:'
                  )}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {FEEDBACK_BUTTONS.map((fb) => {
                    const selected = rec.feedbackApplied === fb.kind;
                    return (
                      <button
                        key={fb.kind}
                        type="button"
                        onClick={() => {
                          void hapticSelection();
                          onApplyFeedback(rec.id, fb.kind);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer ios-press ${
                          selected
                            ? 'bg-[#5B46B3] text-white'
                            : 'bg-white/75 hover:bg-white text-[#171514] border border-white/90'
                        }`}
                      >
                        {fb.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
