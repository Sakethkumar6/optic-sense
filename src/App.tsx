import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SONY_CAMERA_ID, getSonyCameraById } from './data/sonyCameras';
import type { CameraSettings, ScenarioSpec, SonyCameraSpec } from './types/camera';
import { clampSettingsToCamera, computeOpticalTelemetry } from './utils/optics';
import {
  applyFeedbackToLearningModel,
  createInitialModel,
  loadHistoryRecords,
  loadLearningModel,
  saveHistoryRecords,
  saveLearningModel,
  type FeedbackKind,
  type HistoryRecord,
  type SelfLearningModelState,
} from './utils/selfLearningOpticalModel';
import { completeOpenRouterOAuthIfPresent } from './utils/aiAdvisorPlugin';
import { hapticSelection, setStatusBarTheme } from './native/liveShootBridge';
import { SonyCameraDropdown } from './components/SonyCameraDropdown';
import { JourneySpecsView } from './components/JourneySpecsView';
import { LiveShootView } from './components/LiveShootView';
import { HistoryView } from './components/HistoryView';
import { ModelBrainView } from './components/ModelBrainView';
import { GearEditorSection } from './components/GearEditorSection';
import { AgentView } from './components/AgentView';
import { loadUserGear, saveUserGear } from './data/userGear';
import type { UserGear } from './types/gear';
import {
  Aperture,
  BookOpen,
  Brain,
  Contrast,
  History,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-react';

type ActiveTab = 'journey' | 'history' | 'brain' | 'live';
type AppTheme = 'light' | 'dark' | 'amoled';

const THEME_KEY = 'opticsense_theme_v1';

function loadSavedTheme(): AppTheme {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'amoled') return raw;
  } catch {
    // ignore
  }
  return 'light';
}

const BASE_DEFAULT_SETTINGS: CameraSettings = {
  aperture: 2.8,
  shutterSeconds: 1 / 250,
  iso: 100,
  focalLengthMm: 35,
  focusDistanceM: 4.5,
  afMode: 'AF-C',
  afArea: 'Tracking',
  subjectDetect: 'Human',
  meteringMode: 'Multi',
  whiteBalanceK: 5500,
  ibisEnabled: true,
  tripodMounted: false,
  ndFilterStops: 0,
  shutterType: 'mechanical',
  showGrid: false,
  showZebras: false,
  showFocusPeaking: true,
  focusPointX: 0.5,
  focusPointY: 0.5,
};

const JOURNEY_OPTICAL_BENCHMARK: ScenarioSpec = {
  id: 'golden-morning',
  title: 'Optical Reference',
  shortTitle: 'Reference',
  category: 'Weather & Light',
  ambientEV: 11.5,
  ambientKelvin: 5500,
  contrastStops: 8.5,
  subjectPlanes: [
    {
      id: 'primary',
      label: 'Subject',
      distanceM: 4.5,
      xNorm: 0.5,
      yNorm: 0.5,
      speedFactor: 1,
      isPrimary: true,
      subjectType: 'Human',
    },
  ],
  afDifficulty: 'easy',
  visualBadge: 'Reference',
  oneLineGoal: 'Optical benchmark',
  cameraPerspectiveHook: 'Optical benchmark',
  keyTakeaways: [],
  beginnerMistakeSettings: {},
  getOptimalSettings: () => ({}),
  missionTitle: '',
  missionHint: '',
  evaluateMission: () => ({ passed: true, progress: 100, statusLine: '' }),
};

const THEME_META: Record<
  AppTheme,
  { label: string; next: AppTheme; metaColor: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }
> = {
  light: { label: 'Light', next: 'dark', metaColor: '#F7EFE8', icon: Sun },
  dark: { label: 'Dark', next: 'amoled', metaColor: '#111019', icon: Moon },
  amoled: { label: 'AMOLED', next: 'light', metaColor: '#000000', icon: Contrast },
};

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('journey');
  const [theme, setTheme] = useState<AppTheme>(() => loadSavedTheme());
  const [camera, setCamera] = useState<SonyCameraSpec>(() =>
    getSonyCameraById(DEFAULT_SONY_CAMERA_ID)
  );
  const [settings, setSettings] = useState<CameraSettings>(() =>
    clampSettingsToCamera(BASE_DEFAULT_SETTINGS, getSonyCameraById(DEFAULT_SONY_CAMERA_ID))
  );

  const [learningModel, setLearningModel] = useState<SelfLearningModelState>(() =>
    loadLearningModel()
  );
  const [historyRecords, setHistoryRecords] = useState<HistoryRecord[]>(() =>
    loadHistoryRecords()
  );
  const [userGear, setUserGear] = useState<UserGear>(() => loadUserGear());
  const [toast, setToast] = useState<{
    text: string;
    tone: 'coral' | 'emerald' | 'indigo';
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const telemetry = useMemo(
    () => computeOpticalTelemetry(settings, camera, JOURNEY_OPTICAL_BENCHMARK),
    [settings, camera]
  );

  const showToast = useCallback(
    (text: string, tone: 'coral' | 'emerald' | 'indigo' = 'coral') => {
      setToast({ text, tone });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3400);
    },
    []
  );

  // Sync Light / Dark / Super AMOLED theme to DOM, browser chrome, and native iOS Status Bar
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_META[theme].metaColor);
    void setStatusBarTheme(theme === 'light' && activeTab !== 'live' ? 'light-bg' : 'dark-bg');
  }, [theme, activeTab]);

  // Complete OpenRouter 1-click OAuth PKCE callback if returning from sign-in
  useEffect(() => {
    void completeOpenRouterOAuthIfPresent()
      .then((connected) => {
        if (connected) {
          setActiveTab('brain');
          showToast('Signed in via OpenRouter — AI Photography Coach ready!', 'emerald');
        }
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'OpenRouter sign-in failed', 'coral');
      });
  }, [showToast]);

  // Persist history records (metadata only — zero photos!)
  useEffect(() => {
    saveHistoryRecords(historyRecords);
  }, [historyRecords]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<CameraSettings>) => {
      setSettings((prev) => clampSettingsToCamera({ ...prev, ...patch }, camera));
    },
    [camera]
  );

  const handleSelectCamera = useCallback(
    (nextCam: SonyCameraSpec) => {
      setCamera(nextCam);
      setSettings((prev) => clampSettingsToCamera(prev, nextCam));
      const detail = nextCam.hasGlobalShutter
        ? 'Global Shutter · 0ms readout · 120fps'
        : `${nextCam.sensorFormat} (${nextCam.cropFactor}×) · ${
            nextCam.ibisStops > 0 ? `${nextCam.ibisStops}-stop IBIS` : 'No IBIS'
          }`;
      showToast(
        `Switched to ${nextCam.name} — ${detail}`,
        nextCam.sensorFormat === 'Full-Frame' ? 'indigo' : 'coral'
      );
    },
    [showToast]
  );

  const handleRecordCreated = useCallback((record: HistoryRecord) => {
    setHistoryRecords((prev) => [record, ...prev].slice(0, 60));
  }, []);

  const handleApplyHistoryFeedback = useCallback(
    (recordId: string, feedback: FeedbackKind) => {
      const target = historyRecords.find((r) => r.id === recordId);
      if (target) {
        const nextModel = applyFeedbackToLearningModel(
          learningModel,
          target.recommendation,
          target.cameraId,
          feedback
        );
        setLearningModel(nextModel);
      }
      setHistoryRecords((prev) =>
        prev.map((r) => (r.id === recordId ? { ...r, feedbackApplied: feedback } : r))
      );
      showToast(`Trained self-learning model (${feedback}) from shoot history`, 'indigo');
    },
    [historyRecords, learningModel, showToast]
  );

  const handleMarkRecordFeedback = useCallback((recordId: string, feedback: FeedbackKind) => {
    setHistoryRecords((prev) =>
      prev.map((r) => (r.id === recordId ? { ...r, feedbackApplied: feedback } : r))
    );
  }, []);

  const handleDeleteRecord = useCallback(
    (recordId: string) => {
      setHistoryRecords((prev) => prev.filter((r) => r.id !== recordId));
      showToast('Removed record from shoot history', 'coral');
    },
    [showToast]
  );

  const handleClearHistory = useCallback(() => {
    setHistoryRecords([]);
    showToast('Cleared shoot history', 'coral');
  }, [showToast]);

  const handleResetModel = useCallback(() => {
    const fresh = createInitialModel();
    saveLearningModel(fresh);
    setLearningModel(fresh);
    showToast('Reset on-device self-learning model to neutral physics baseline', 'indigo');
  }, [showToast]);

  const handleGearChange = useCallback((gear: UserGear) => {
    setUserGear(gear);
    saveUserGear(gear);
  }, []);

  const switchTab = (tab: ActiveTab) => {
    void hapticSelection();
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectTheme = (next: AppTheme) => {
    void hapticSelection();
    setTheme(next);
  };

  const maturityPct = Math.min(
    100,
    Math.round(learningModel.totalSessionsLearned * 8 + learningModel.totalFeedbackUpdates * 14)
  );

  const capsuleTabs: {
    id: Exclude<ActiveTab, 'live'>;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    badge?: string;
  }[] = [
    { id: 'journey', label: 'Journey', icon: BookOpen },
    {
      id: 'history',
      label: 'History',
      icon: History,
      badge: historyRecords.length > 0 ? String(historyRecords.length) : undefined,
    },
    {
      id: 'brain',
      label: 'AI Brain',
      icon: Brain,
      badge: maturityPct > 0 ? `${maturityPct}%` : undefined,
    },
  ];

  const activeCapsuleIdx = capsuleTabs.findIndex((t) => t.id === activeTab);
  const isDarkDock = activeTab === 'live' || theme !== 'light';
  const CurrentThemeIcon = THEME_META[theme].icon;

  return (
    <div className="min-h-screen flex flex-col app-canvas text-[#171514]">
      {/* Clean Liquid Glass Top Header */}
      <header
        className="sticky top-0 z-40 glass-header"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="max-w-[1360px] mx-auto px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => switchTab('journey')}
            className="flex items-center gap-2 cursor-pointer focus:outline-none ios-press shrink-0"
          >
            <div
              className="w-9 h-9 rounded-[12px] p-1.5 shadow-[0_6px_18px_rgba(229,106,67,0.34)] flex items-center justify-center border border-white/50"
              style={{
                background: 'linear-gradient(145deg, #F38A5B 0%, #E56A43 45%, #B64B7E 82%, #5B46B3 100%)',
              }}
            >
              <svg viewBox="0 0 36 36" className="w-full h-full">
                <circle cx="18" cy="18" r="14" stroke="#FFFFFF" strokeWidth="2.1" fill="#171522" fillOpacity="0.22" />
                <polygon points="18,7.5 25,14.5 21,17.5" fill="#FFFFFF" />
                <polygon points="27.5,16 23,25.5 19,21" fill="#FFE6DC" />
                <polygon points="18,28.5 11,21.5 15,18.5" fill="#E6DFFF" />
                <polygon points="8.5,20 13,10.5 17,15" fill="#FFFFFF" />
                <circle cx="18" cy="18" r="3.4" fill="#FFFFFF" />
              </svg>
            </div>
            <div className="font-serif-display text-lg sm:text-xl font-semibold tracking-tight text-[#171514]">
              Optic
              <span className="bg-gradient-to-r from-[#E56A43] via-[#D04868] to-[#5B46B3] bg-clip-text text-transparent">
                Sense
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            {/* Desktop 3-Mode Theme Switcher (Light / Dark / Super AMOLED) */}
            <div
              role="radiogroup"
              aria-label="Theme mode"
              className="hidden md:inline-flex items-center p-1 rounded-full liquid-glass-segmented gap-0.5"
            >
              {(['light', 'dark', 'amoled'] as AppTheme[]).map((t) => {
                const Icon = THEME_META[t].icon;
                const active = theme === t;
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => selectTheme(t)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ios-press ${
                      active
                        ? 'bg-gradient-to-r from-[#E56A43] to-[#5B46B3] text-white shadow-xs'
                        : 'text-[#4C4943] hover:text-[#171514]'
                    }`}
                  >
                    <Icon strokeWidth={2} className="w-3 h-3" />
                    {THEME_META[t].label}
                  </button>
                );
              })}
            </div>

            {/* Compact Mobile Theme Cycle Pill (Light → Dark → AMOLED) */}
            <button
              type="button"
              onClick={() => selectTheme(THEME_META[theme].next)}
              aria-label={`Theme: ${THEME_META[theme].label}. Tap to switch to ${THEME_META[THEME_META[theme].next].label}`}
              title={`Theme: ${THEME_META[theme].label} (tap to cycle)`}
              className="md:hidden px-2.5 py-2 rounded-full liquid-glass-pill text-[11px] font-bold text-[#171514] inline-flex items-center gap-1 cursor-pointer ios-press shrink-0"
            >
              <CurrentThemeIcon strokeWidth={2} className="w-3.5 h-3.5 text-[#E56A43]" />
              <span className="hidden xs:inline">{THEME_META[theme].label}</span>
            </button>

            <SonyCameraDropdown
              selectedCamera={camera}
              onSelectCamera={handleSelectCamera}
            />
          </div>
        </div>
      </header>

      {/* Floating Chromatic Toast */}
      {toast && (
        <div className="fixed bottom-24 right-4 sm:right-6 z-50 animate-toast pointer-events-none max-w-[calc(100vw-32px)]">
          <div
            className="px-4 py-2.5 rounded-full shadow-[0_12px_30px_rgba(24,16,40,0.28)] border border-white/25 text-white text-xs font-bold flex items-center gap-2"
            style={{
              background:
                toast.tone === 'emerald'
                  ? 'linear-gradient(135deg, #1F9668, #128A8A)'
                  : toast.tone === 'indigo'
                  ? 'linear-gradient(135deg, #5B46B3, #B64B7E)'
                  : 'linear-gradient(135deg, #E56A43, #B84220)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5 text-white shrink-0" />
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Main View Canvas */}
      <main
        key={activeTab}
        className="flex-1 max-w-[1360px] w-full mx-auto px-3.5 sm:px-5 pt-4 pb-28 space-y-4 animate-ios-view"
      >
        {activeTab === 'journey' && (
          <>
            <JourneySpecsView
              camera={camera}
              settings={settings}
              telemetry={telemetry}
              shutterPulseKey={0}
              onUpdateSettings={handleUpdateSettings}
              onJumpToLiveShoot={() => switchTab('live')}
            />
            <GearEditorSection gear={userGear} onGearChange={handleGearChange} />
          </>
        )}

        {activeTab === 'history' && (
          <HistoryView
            records={historyRecords}
            onApplyFeedback={handleApplyHistoryFeedback}
            onDeleteRecord={handleDeleteRecord}
            onClearAll={handleClearHistory}
            onJumpToLiveShoot={() => switchTab('live')}
          />
        )}

        {activeTab === 'brain' && (
          <>
            <ModelBrainView
              model={learningModel}
              onResetModel={handleResetModel}
              onJumpToLiveShoot={() => switchTab('live')}
            />
            <AgentView
              model={learningModel}
              history={historyRecords}
              camera={camera}
              gear={userGear}
              onJumpToLiveShoot={() => switchTab('live')}
            />
          </>
        )}

        {activeTab === 'live' && (
          <LiveShootView
            camera={camera}
            gear={userGear}
            learningModel={learningModel}
            onModelUpdated={setLearningModel}
            onRecordCreated={handleRecordCreated}
            onRecordFeedbackApplied={handleMarkRecordFeedback}
            onOpenHistory={() => switchTab('history')}
            onOpenBrain={() => switchTab('brain')}
            onNotify={showToast}
          />
        )}
      </main>

      {/* ==================================================================== */}
      {/* FLOATING LIQUID GLASS BOTTOM NAVIGATION DOCK                         */}
      {/* 3-Tab Refractive Capsule (Journey · History · AI Brain) + Live Orb   */}
      {/* ==================================================================== */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 px-3.5 sm:px-6 pointer-events-none"
        style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom, 12px))' }}
      >
        <div className="max-w-[460px] mx-auto flex items-center justify-center gap-3">
          <div
            className={`pointer-events-auto relative flex-1 rounded-full p-1.5 transition-colors duration-250 ${
              isDarkDock ? 'liquid-glass-dock-dark' : 'liquid-glass-dock'
            }`}
          >
            <div
              aria-hidden="true"
              className="absolute inset-y-1.5 left-1.5 right-1.5 pointer-events-none"
            >
              <div
                className={`h-full w-1/3 rounded-full ${
                  isDarkDock ? 'liquid-glass-lens-dark' : 'liquid-glass-lens'
                }`}
                style={{
                  transform: `translateX(${Math.max(0, activeCapsuleIdx) * 100}%)`,
                  opacity: activeCapsuleIdx >= 0 ? 1 : 0,
                }}
              />
            </div>

            <div className="relative z-10 grid grid-cols-3 items-center">
              {capsuleTabs.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchTab(item.id)}
                    className={`relative py-2 px-1 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ios-press focus:outline-none ${
                      active
                        ? isDarkDock
                          ? 'text-white'
                          : 'text-[#B84220]'
                        : isDarkDock
                        ? 'text-white/75 hover:text-white'
                        : 'text-[#4C4943] hover:text-[#171514]'
                    }`}
                  >
                    <Icon strokeWidth={active ? 2.15 : 1.75} className="w-[19px] h-[19px]" />
                    <span className="text-[11px] font-bold tracking-tight leading-none">
                      {item.label}
                    </span>
                    {item.badge && (
                      <span
                        className={`absolute top-1 right-2.5 px-1.5 rounded-full text-[9px] tabular-nums font-bold leading-tight ${
                          active
                            ? 'bg-gradient-to-r from-[#E56A43] to-[#D04868] text-white'
                            : isDarkDock
                            ? 'bg-white/20 text-white'
                            : 'bg-[#5B46B3]/15 text-[#473399]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => switchTab('live')}
            aria-label="Open Live Multi-Shot Shoot"
            className={`pointer-events-auto relative w-[60px] h-[60px] shrink-0 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ios-press focus:outline-none ${
              activeTab === 'live'
                ? 'liquid-glass-orb-active text-white'
                : 'liquid-glass-orb text-white'
            }`}
          >
            <Aperture strokeWidth={2} className="w-[22px] h-[22px]" />
            <span className="text-[10px] font-bold tracking-tight leading-none">Live</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

export default App;
