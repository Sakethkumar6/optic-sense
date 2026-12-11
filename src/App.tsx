import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DEFAULT_SONY_CAMERA_ID, getSonyCameraById } from './data/sonyCameras';
import type { SonyCameraSpec } from './types/camera';
import { CameraSpecs } from './components/CameraSpecs';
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
import { hapticLight, hapticSelection, setStatusBarTheme } from './native/liveShootBridge';
import { SonyCameraDropdown } from './components/SonyCameraDropdown';
import { JourneySpecsView } from './components/JourneySpecsView';
import { LiveShootView } from './components/LiveShootView';
import { HistoryView } from './components/HistoryView';
import { ModelBrainView } from './components/ModelBrainView';
import { GearEditorSection } from './components/GearEditorSection';
import { AgentView } from './components/AgentView';
import { LiquidGlassTabBar, type DockTabItem } from './components/LiquidGlassTabBar';
import { OpticSenseLogo } from './components/OpticSenseLogo';
import { loadUserGear, saveUserGear } from './data/userGear';
import type { UserGear } from './types/gear';
import { Aperture, Backpack, Check, CircleAlert, Contrast, History, Moon, Sparkles, Sun } from 'lucide-react';

type MainTab = 'journey' | 'gear' | 'history' | 'brain';
type ActiveTab = MainTab | 'live';
type AppTheme = 'light' | 'dark' | 'amoled';

const TABS: DockTabItem<MainTab>[] = [
  { id: 'journey', label: 'Studio', icon: Aperture },
  { id: 'gear', label: 'Gear', icon: Backpack },
  { id: 'history', label: 'History', icon: History },
  { id: 'brain', label: 'Coach', icon: Sparkles },
];
const THEME_META = {
  light: { label: 'Light', next: 'dark', metaColor: '#f3f4f7', icon: Moon },
  dark: { label: 'Dark', next: 'amoled', metaColor: '#101114', icon: Contrast },
  amoled: { label: 'OLED', next: 'light', metaColor: '#000000', icon: Sun },
} as const;

const CAMERA_KEY = 'opticsense_camera_v1';
const THEME_KEY = 'opticsense_theme_v1';

function loadSavedTheme(): AppTheme {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'amoled') return raw;
  } catch {
    // ignore
  }
  return 'dark';
}

function loadCamera() {
  try {
    return getSonyCameraById(localStorage.getItem(CAMERA_KEY) || DEFAULT_SONY_CAMERA_ID);
  } catch {
    return getSonyCameraById(DEFAULT_SONY_CAMERA_ID);
  }
}

export function App() {
  const [connectionVersion, setConnectionVersion] = useState(0);
  const [activeTab, setActiveTab] = useState<ActiveTab>('journey');
  const [recording, setRecording] = useState(false);
  const [tabTransition, setTabTransition] = useState('view-enter');
  const [theme, setTheme] = useState(loadSavedTheme);
  const [camera, setCamera] = useState(loadCamera);
  const [learningModel, setLearningModel] = useState<SelfLearningModelState>(() =>
    loadLearningModel()
  );
  const [historyRecords, setHistoryRecords] = useState<HistoryRecord[]>(() =>
    loadHistoryRecords()
  );
  const lastSavedHistory = useRef(historyRecords);
  const [userGear, setUserGear] = useState<UserGear>(() => loadUserGear());
  const [toast, setToast] = useState<{
    text: string;
    tone: 'coral' | 'emerald' | 'indigo';
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const tabScrollPositionsRef = useRef<Record<ActiveTab, number>>({
    journey: 0,
    gear: 0,
    history: 0,
    brain: 0,
    live: 0,
  });

  // Keep each workspace mounted and restore its document scroll before paint.
  useLayoutEffect(() => {
    window.scrollTo({ top: tabScrollPositionsRef.current[activeTab], behavior: 'instant' });
  }, [activeTab]);

  useEffect(() => () => window.clearTimeout(toastTimerRef.current ?? undefined), []);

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
    void setStatusBarTheme(theme === 'light' ? 'light-bg' : 'dark-bg');
  }, [theme, activeTab]);

  // Complete OpenRouter 1-click OAuth PKCE callback if returning from sign-in
  useEffect(() => {
    void completeOpenRouterOAuthIfPresent()
      .then((connected) => {
        if (connected) {
          setConnectionVersion(v => v + 1);
          setActiveTab('brain');
          showToast('OpenRouter connected', 'emerald');
        }
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'OpenRouter sign-in failed', 'coral');
      });
  }, [showToast]);

  // Opening the app must not rewrite storage, especially after a failed read.
  useEffect(() => {
    if (lastSavedHistory.current === historyRecords) return;
    saveHistoryRecords(historyRecords);
    lastSavedHistory.current = historyRecords;
  }, [historyRecords]);

  const handleSelectCamera = (next: SonyCameraSpec) => {
    if (next.id === camera.id) return;
    setCamera(next);
    try {
      localStorage.setItem(CAMERA_KEY, next.id);
    } catch {
      // Session-only selection when storage is unavailable.
    }
    showToast(`${next.name} selected`, 'emerald');
  };

  const handleRecordCreated = useCallback((record: HistoryRecord) => {
    setHistoryRecords((prev) => [record, ...prev].slice(0, 60));
  }, []);

  const handleApplyHistoryFeedback = useCallback(
    (recordId: string, feedback: FeedbackKind) => {
      const target = historyRecords.find((r) => r.id === recordId);
      if (target && target.feedbackApplied !== feedback) {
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
      showToast(`Feedback saved`, 'indigo');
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
      showToast('Shoot removed', 'emerald');
    },
    [showToast]
  );

  const handleClearHistory = useCallback(() => {
    setHistoryRecords([]);
    showToast('Shoot history cleared', 'emerald');
  }, [showToast]);

  const handleResetModel = useCallback(() => {
    const fresh = createInitialModel();
    saveLearningModel(fresh);
    setLearningModel(fresh);
    showToast('Learning data reset', 'indigo');
  }, [showToast]);

  const handleGearChange = useCallback((gear: UserGear) => {
    setUserGear(gear);
    saveUserGear(gear);
  }, []);

  function switchTab(next: ActiveTab) {
    if (activeTab === 'live' && next !== 'live' && recording) {
      showToast('Stop video capture before leaving Live.');
      return;
    }
    if (next === activeTab) {
      void hapticLight();
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      return;
    }
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    tabScrollPositionsRef.current[activeTab] = Math.min(max, Math.max(0, window.scrollY));
    tabScrollPositionsRef.current.live = 0;
    const index = (tab: ActiveTab) => TABS.findIndex(t => t.id === tab);
    setTabTransition(next === 'live' ? 'live-enter' : activeTab === 'live' ? 'live-return'
      : index(next) > index(activeTab) ? 'view-next' : 'view-previous');
    void hapticSelection();
    setToast(null);
    setActiveTab(next);
  }

  const openLive = () => switchTab('live');
  const { icon: ThemeIcon, next } = THEME_META[theme];
  const panel = (id: MainTab) => ({
    id: `panel-${id}`, role: 'tabpanel', 'aria-labelledby': `tab-${id}`, hidden: activeTab !== id,
    className: activeTab === id ? `workspace ${tabTransition}` : 'workspace',
  });

  return (
    <div className="app-canvas">
      <header className="app-header">
        <div className="app-width toolbar">
          <button className="wordmark ios-press" aria-label="OpticSense studio" onClick={() => switchTab('journey')}>
            <OpticSenseLogo className="brand-mark" />
            OpticSense
          </button>
          <div className="toolbar-actions">
            <SonyCameraDropdown selectedCamera={camera} onSelectCamera={handleSelectCamera} disabled={recording} />
            <button className="round-button ios-press"
              aria-label={`Theme: ${THEME_META[theme].label}. Switch to ${THEME_META[next].label}`}
              title={`Switch to ${THEME_META[next].label}`}
              onClick={() => { void hapticSelection(); setTheme(next); }}>
              <ThemeIcon key={theme} size={20} className="animate-ios-icon-pop" />
            </button>
          </div>
        </div>
      </header>
      {toast && (
        <div className="toast" data-tone={toast.tone} key={toast.text} role="status">
          {toast.tone === 'coral' ? <CircleAlert size={17} /> : <Check size={17} />}<span>{toast.text}</span>
        </div>
      )}
      <main className="app-width">
        <div {...panel('journey')}>
          <JourneySpecsView camera={camera} />
        </div>
        <div {...panel('gear')}>
          <CameraSpecs camera={camera} />
          <GearEditorSection gear={userGear} onGearChange={handleGearChange} />
        </div>
        <div {...panel('history')}>
          <HistoryView records={historyRecords} onApplyFeedback={handleApplyHistoryFeedback}
            onDeleteRecord={handleDeleteRecord} onClearAll={handleClearHistory} onJumpToLiveShoot={openLive} />
        </div>
        <div {...panel('brain')}>
          <ModelBrainView model={learningModel} onResetModel={handleResetModel} onJumpToLiveShoot={openLive} />
          <AgentView key={connectionVersion} model={learningModel} history={historyRecords} camera={camera} gear={userGear} />
        </div>
        {activeTab === 'live' && (
          <div className="workspace live-enter">
            <LiveShootView camera={camera} gear={userGear} learningModel={learningModel}
              onRecordingChange={setRecording}
              onModelUpdated={setLearningModel} onRecordCreated={handleRecordCreated}
              onRecordFeedbackApplied={handleMarkRecordFeedback}
              onOpenHistory={() => switchTab('history')} onOpenBrain={() => switchTab('brain')} onNotify={showToast} />
          </div>
        )}
      </main>
      <LiquidGlassTabBar<MainTab> tabs={TABS} activeTab={activeTab} isDarkDock={activeTab === 'live' || theme !== 'light'}
        onSelectTab={switchTab} onSelectLive={openLive} />
    </div>
  );
}

export default App;
