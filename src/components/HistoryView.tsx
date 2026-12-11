import React, { useEffect, useMemo, useState } from 'react';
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
  if (range === 'day') return new Date(tsMs).toDateString() === new Date(nowMs).toDateString();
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

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (timeRange === 'all') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, [timeRange]);
  const filtered = useMemo(() => {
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
  }, [records, query, timeRange, modeFilter, nowMs]);

  const clearFilters = () => {
    setQuery('');
    setTimeRange('all');
    setModeFilter('all');
  };
  const photos = filtered.filter(rec => rec.mode === 'photo').length;
  const videos = filtered.length - photos;
  const readings = filtered.reduce((sum, rec) => sum + rec.probeCount, 0);

  return (
    <div className="space-y-4">
      <div className="live-title">
        <h1>Shoot history</h1>
        {records.length > 0 && (
          <button className="liquid-glass-pill ios-press px-4 inline-flex items-center gap-2 text-sm"
            onClick={() => {
              if (window.confirm('Clear every shoot from history? Your learned preferences will stay on this device.')) {
                onClearAll();
                clearFilters();
              }
            }}><Trash2 size={16} />Clear all</button>
        )}
      </div>
      {records.length > 0 && (
        <section className="glass-panel history-tools">
          <div className="relative">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input type="search" aria-label="Search past recommendations" value={query}
              onChange={e => setQuery(e.target.value)} placeholder="Search scenes or settings" />
          </div>
          <div className="history-filters">
            <LiquidGlassSegmented<TimeRangeFilter> ariaLabel="Filter history by time period" value={timeRange}
              onChange={v => { setTimeRange(v); setNowMs(Date.now()); }}
              options={[
                { value: 'day', label: 'Today' }, { value: '7d', label: '7 days' },
                { value: 'month', label: '30 days' }, { value: 'year', label: 'Year' }, { value: 'all', label: 'All' },
              ]} />
            <LiquidGlassSegmented<'all' | ShootMode> ariaLabel="Filter history by photo or video" value={modeFilter}
              onChange={setModeFilter} options={[
                { value: 'all', label: 'All' }, { value: 'photo', label: 'Photo' }, { value: 'video', label: 'Video' },
              ]} />
          </div>
          <p role="status">{photos} photo{photos === 1 ? '' : 's'} · {videos} video{videos === 1 ? '' : 's'} · {readings} reading{readings === 1 ? '' : 's'}</p>
        </section>
      )}
      {filtered.length === 0 ? (
        <section className="empty-state glass-panel">
          <div className="empty-symbol"><Aperture size={39} strokeWidth={1.6} /></div>
          <h2>{records.length ? 'No matching shoots' : 'No shoots yet'}</h2>
          <p>{records.length ? 'Try a different scene, date range or camera setting.' :
            'Use Live to analyze a scene or a photo. Your camera settings will appear here.'}</p>
          <button onClick={records.length ? clearFilters : onJumpToLiveShoot} className="primary-action ios-press">
            {records.length ? 'Clear filters' : <><Camera size={17} /> Open Live</>}
          </button>
        </section>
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
                      {rec.probeCount} readings ({rec.zoomsUsed.map((z) => `${z}×`).join(' → ')}) ·{' '}
                      {rec.recommendation.mixSummary}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Delete history record"
                  onClick={() => {
                    if (window.confirm('Delete this shoot from history?')) {
                      if (records.length === 1) clearFilters();
                      onDeleteRecord(rec.id);
                    }
                  }}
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
                  <div className="font-semibold text-[#4C4943]">Scene readings</div>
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
                      <Check strokeWidth={2} className="w-3.5 h-3.5" /> Feedback saved
                    </span>
                  ) : (
                    'How did the shot turn out?'
                  )}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {FEEDBACK_BUTTONS.map((fb) => {
                    const selected = rec.feedbackApplied === fb.kind;
                    return (
                      <button
                        key={fb.kind}
                        aria-pressed={selected}
                        disabled={selected}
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
