import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SONY_CAMERA_ID, getSonyCameraById } from './data/sonyCameras';
import { getScenarioById, SCENARIOS } from './data/scenarios';
import { GUIDED_LESSONS } from './data/guidedLessons';
import type {
  CameraSettings,
  CapturedShot,
  ScenarioId,
  ScenarioSpec,
  SonyCameraSpec,
} from './types/camera';
import {
  clampSettingsToCamera,
  computeOpticalTelemetry,
  formatAperture,
  formatShutter,
} from './utils/optics';
import {
  hapticLight,
  hapticSelection,
  hapticSuccess,
  setStatusBarTheme,
} from './native/liveShootBridge';
import { SonyCameraDropdown } from './components/SonyCameraDropdown';
import { CameraOpticalCutaway } from './components/CameraOpticalCutaway';
import { DepthOfFieldRuler } from './components/DepthOfFieldRuler';
import { type HistogramData, HistogramMeter } from './components/HistogramMeter';
import { LiveViewfinderCanvas, type LiveViewfinderHandle } from './components/LiveViewfinderCanvas';
import { CameraControlsPanel } from './components/CameraControlsPanel';
import { ScenarioExplorerView } from './components/ScenarioExplorerView';
import { SonySpecsView } from './components/SonySpecsView';
import { PhotoFilmstrip } from './components/PhotoFilmstrip';
import { LiveShootView } from './components/LiveShootView';
import {
  AlertCircle,
  Aperture,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Cpu,
  RotateCcw,
  Sliders,
  Sparkles,
  Wand2,
} from 'lucide-react';

type ActiveTab = 'guided' | 'lab' | 'live' | 'scenarios' | 'specs';

const BASE_DEFAULT_SETTINGS: CameraSettings = {
  aperture: 8.0,
  shutterSeconds: 1 / 125,
  iso: 100,
  focalLengthMm: 24,
  focusDistanceM: 6,
  afMode: 'AF-S',
  afArea: 'Center',
  subjectDetect: 'Off',
  meteringMode: 'Multi',
  whiteBalanceK: 5600,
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

const EMPTY_HIST: HistogramData = {
  r: new Array(32).fill(0.1),
  g: new Array(32).fill(0.12),
  b: new Array(32).fill(0.14),
  luma: new Array(32).fill(0.15),
};

function readStorageArray<T extends string>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('guided');
  const [camera, setCamera] = useState<SonyCameraSpec>(() =>
    getSonyCameraById(DEFAULT_SONY_CAMERA_ID)
  );
  const [lessonIndex, setLessonIndex] = useState<number>(0);
  const [scenarioId, setScenarioId] = useState<ScenarioId>(GUIDED_LESSONS[0].scenarioId);
  const [settings, setSettings] = useState<CameraSettings>(() =>
    clampSettingsToCamera(
      { ...BASE_DEFAULT_SETTINGS, ...GUIDED_LESSONS[0].initialSettings },
      getSonyCameraById(DEFAULT_SONY_CAMERA_ID)
    )
  );
  const [didSwitchCamera, setDidSwitchCamera] = useState<boolean>(false);
  const [completedLessons, setCompletedLessons] = useState<string[]>(() =>
    readStorageArray<string>('opticsense_lessons_v1')
  );
  const [completedScenarios, setCompletedScenarios] = useState<ScenarioId[]>(() =>
    readStorageArray<ScenarioId>('opticsense_scenarios_v1')
  );
  const [histogram, setHistogram] = useState<HistogramData>(EMPTY_HIST);
  const [shots, setShots] = useState<CapturedShot[]>([]);
  const [shutterPulseKey, setShutterPulseKey] = useState<number>(0);
  const [toast, setToast] = useState<{ text: string; tone: 'accent' | 'sage' } | null>(null);

  const viewfinderRef = useRef<LiveViewfinderHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const currentLesson = GUIDED_LESSONS[lessonIndex];
  const scenario = useMemo(() => getScenarioById(scenarioId), [scenarioId]);

  const telemetry = useMemo(
    () => computeOpticalTelemetry(settings, camera, scenario),
    [settings, camera, scenario]
  );

  // Sync native iOS status bar style on launch
  useEffect(() => {
    void setStatusBarTheme(activeTab === 'live' ? 'dark-bg' : 'light-bg');
  }, [activeTab]);

  const showToast = useCallback((text: string, tone: 'accent' | 'sage' = 'accent') => {
    setToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('opticsense_lessons_v1', JSON.stringify(completedLessons));
    } catch {
      // Ignore
    }
  }, [completedLessons]);

  useEffect(() => {
    try {
      localStorage.setItem('opticsense_scenarios_v1', JSON.stringify(completedScenarios));
    } catch {
      // Ignore
    }
  }, [completedScenarios]);

  const lessonMission = useMemo(
    () => currentLesson.checkMission(settings, telemetry, camera, didSwitchCamera),
    [currentLesson, settings, telemetry, camera, didSwitchCamera]
  );

  const scenarioMission = useMemo(
    () => scenario.evaluateMission(settings, telemetry, camera),
    [scenario, settings, telemetry, camera]
  );

  useEffect(() => {
    if (activeTab === 'guided' && lessonMission.passed) {
      setCompletedLessons((prev) => {
        if (prev.includes(currentLesson.id)) return prev;
        void hapticSuccess();
        showToast(`Step ${currentLesson.stepNumber} mastered: ${currentLesson.shortTitle}`, 'sage');
        return [...prev, currentLesson.id];
      });
    }
  }, [activeTab, lessonMission.passed, currentLesson.id, currentLesson.stepNumber, currentLesson.shortTitle, showToast]);

  useEffect(() => {
    if ((activeTab === 'lab' || activeTab === 'guided') && scenarioMission.passed) {
      setCompletedScenarios((prev) => {
        if (prev.includes(scenario.id)) return prev;
        return [...prev, scenario.id];
      });
    }
  }, [activeTab, scenarioMission.passed, scenario.id]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<CameraSettings>) => {
      setSettings((prev) => clampSettingsToCamera({ ...prev, ...patch }, camera));
    },
    [camera]
  );

  const handleSelectCamera = useCallback(
    (nextCam: SonyCameraSpec) => {
      setCamera(nextCam);
      setDidSwitchCamera(true);
      setSettings((prev) => clampSettingsToCamera(prev, nextCam));
      const detail = nextCam.hasGlobalShutter
        ? 'Global Shutter · 0ms readout · 120fps'
        : `${nextCam.sensorFormat} (${nextCam.cropFactor}×) · ${
            nextCam.ibisStops > 0 ? `${nextCam.ibisStops}-stop IBIS` : 'No IBIS'
          }`;
      showToast(`Switched to ${nextCam.name} — ${detail}`, nextCam.sensorFormat === 'Full-Frame' ? 'sage' : 'accent');
    },
    [showToast]
  );

  const loadLesson = useCallback(
    (idx: number) => {
      void hapticSelection();
      const target = GUIDED_LESSONS[idx];
      setLessonIndex(idx);
      setScenarioId(target.scenarioId);
      setSettings(
        clampSettingsToCamera({ ...BASE_DEFAULT_SETTINGS, ...target.initialSettings }, camera)
      );
    },
    [camera]
  );

  const handleLaunchScenario = useCallback(
    (targetScenario: ScenarioSpec, preset: 'mistake' | 'optimal') => {
      void hapticSelection();
      setScenarioId(targetScenario.id);
      const patch =
        preset === 'optimal'
          ? targetScenario.getOptimalSettings(camera)
          : targetScenario.beginnerMistakeSettings;
      setSettings(clampSettingsToCamera({ ...BASE_DEFAULT_SETTINGS, ...patch }, camera));
      setActiveTab('lab');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(
        preset === 'optimal'
          ? `Loaded smart ${camera.shortName} setup for ${targetScenario.shortTitle}`
          : `Loaded ${targetScenario.shortTitle} challenge — fix the dials!`,
        preset === 'optimal' ? 'sage' : 'accent'
      );
    },
    [camera, showToast]
  );

  const handleSimulateFromLiveShoot = useCallback(
    (targetScenarioId: ScenarioId, settingsPatch: Partial<CameraSettings>) => {
      setScenarioId(targetScenarioId);
      setSettings(clampSettingsToCamera({ ...BASE_DEFAULT_SETTINGS, ...settingsPatch }, camera));
      setActiveTab('lab');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(`Loaded Live Shoot specs into ${camera.shortName} Lab`, 'sage');
    },
    [camera, showToast]
  );

  const handleApplyOptimal = useCallback(() => {
    void hapticSuccess();
    const opt = scenario.getOptimalSettings(camera);
    setSettings((prev) => clampSettingsToCamera({ ...prev, ...opt }, camera));
    showToast(`Applied optimal ${camera.shortName} settings — watch what changed`, 'sage');
  }, [scenario, camera, showToast]);

  const handleApplyMistake = useCallback(() => {
    void hapticLight();
    setSettings((prev) =>
      clampSettingsToCamera({ ...prev, ...scenario.beginnerMistakeSettings }, camera)
    );
    showToast('Loaded common beginner mistake — see what broke in the viewfinder', 'accent');
  }, [scenario, camera, showToast]);

  const handleCapturePhoto = useCallback(() => {
    setShutterPulseKey((k) => k + 1);
    const dataUrl = viewfinderRef.current?.captureCleanShot();
    if (!dataUrl) return;
    const timestamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const newShot: CapturedShot = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      scenarioTitle: scenario.title,
      cameraName: camera.shortName,
      dataUrl,
      settings: { ...settings },
      telemetry: { ...telemetry },
    };
    setShots((prev) => [newShot, ...prev].slice(0, 12));
    showToast(
      `Captured ${formatAperture(settings.aperture)} · ${formatShutter(settings.shutterSeconds)} · Score ${telemetry.overallScore}/100`,
      telemetry.overallScore >= 80 ? 'sage' : 'accent'
    );
  }, [scenario.title, camera.shortName, settings, telemetry, showToast]);

  const switchTab = (tab: ActiveTab) => {
    void hapticSelection();
    if (tab === 'guided' && activeTab !== 'guided') {
      loadLesson(lessonIndex);
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const capsuleTabs: {
    id: Exclude<ActiveTab, 'live'>;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    badge?: string;
  }[] = [
    {
      id: 'guided',
      label: 'Journey',
      icon: BookOpen,
      badge: `${completedLessons.length}/${GUIDED_LESSONS.length}`,
    },
    { id: 'lab', label: 'Lab', icon: Sliders },
    {
      id: 'scenarios',
      label: 'Scenarios',
      icon: Compass,
      badge: `${completedScenarios.length}/${SCENARIOS.length}`,
    },
    { id: 'specs', label: 'Sony', icon: Cpu },
  ];

  const activeCapsuleIdx = capsuleTabs.findIndex((t) => t.id === activeTab);
  const isLiveDarkGlass = activeTab === 'live';

  return (
    <div className="min-h-screen flex flex-col claude-ambient-canvas text-[#141413]">
      {/* Compact iOS 26/27 Liquid Glass Top Header */}
      <header
        className="sticky top-0 z-40 liquid-glass-header"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="max-w-[1360px] mx-auto px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-2.5">
          {/* Claude-styled Editorial Brand Wordmark */}
          <button
            type="button"
            onClick={() => switchTab('guided')}
            className="flex items-center gap-2.5 cursor-pointer focus:outline-none active:scale-[0.98] transition-transform"
          >
            <div className="w-9 h-9 rounded-[12px] bg-[#D97757] p-1.5 shadow-[0_3px_10px_rgba(217,119,87,0.3)] flex items-center justify-center">
              <svg viewBox="0 0 36 36" className="w-full h-full">
                <circle cx="18" cy="18" r="14" stroke="#FAF9F5" strokeWidth="2.1" fill="#141413" fillOpacity="0.18" />
                <polygon points="18,7.5 25,14.5 21,17.5" fill="#FAF9F5" />
                <polygon points="27.5,16 23,25.5 19,21" fill="#EFE8DE" />
                <polygon points="18,28.5 11,21.5 15,18.5" fill="#E3D2C3" />
                <polygon points="8.5,20 13,10.5 17,15" fill="#FAF9F5" />
                <circle cx="18" cy="18" r="3.4" fill="#FAF9F5" />
              </svg>
            </div>
            <div className="text-left leading-tight">
              <div className="font-serif-display text-lg font-semibold tracking-tight text-[#141413]">
                Optic<span className="text-[#D97757]">Sense</span>
              </div>
              <div className="text-[10px] text-[#6F6D66] font-medium hidden xs:block sm:block">
                Through Your Camera’s Eyes
              </div>
            </div>
          </button>

          {/* Pinned Sony Camera Selector Pill */}
          <SonyCameraDropdown
            selectedCamera={camera}
            onSelectCamera={handleSelectCamera}
            pulseHighlight={
              activeTab === 'guided' &&
              currentLesson.highlightedControls.includes('camera') &&
              !didSwitchCamera
            }
          />
        </div>
      </header>

      {/* Floating iOS Micro-Toast (clears bottom tab bar cleanly!) */}
      {toast && (
        <div className="fixed bottom-24 right-4 sm:right-6 z-50 animate-toast pointer-events-none max-w-[calc(100vw-32px)]">
          <div
            className={`px-4 py-2.5 rounded-full shadow-[0_10px_28px_rgba(20,20,19,0.2)] border text-xs font-semibold flex items-center gap-2 ${
              toast.tone === 'sage'
                ? 'bg-[#2D6146] text-[#FAF9F5] border-[#3D7A5A]'
                : 'bg-[#141413] text-[#FAF9F5] border-[#2C2A27]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#D97757] shrink-0" />
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Main Content Area (padded for iOS Bottom Tab Bar + Home Indicator) */}
      <main
        key={activeTab}
        className="flex-1 max-w-[1360px] w-full mx-auto px-3.5 sm:px-5 pt-4 pb-28 sm:pb-28 space-y-4 animate-ios-view"
      >
        {/* ============================================================== */}
        {/* VIEW 1 & 2: GUIDED JOURNEY & CAMERA LAB                        */}
        {/* ============================================================== */}
        {(activeTab === 'guided' || activeTab === 'lab') && (
          <>
            {activeTab === 'guided' && (
              <section className="surface-panel rounded-[24px] overflow-hidden">
                {/* Horizontal 9-Step Pill Stepper */}
                <div className="px-4 py-2.5 bg-[#FAF9F5] border-b border-[#E5E1D6] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {GUIDED_LESSONS.map((lesson, idx) => {
                    const isCurrent = idx === lessonIndex;
                    const isDone = completedLessons.includes(lesson.id);
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => loadLesson(idx)}
                        className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer ios-press ${
                          isCurrent
                            ? 'bg-[#1A1917] text-[#F7F5EE]'
                            : isDone
                            ? 'bg-[#ECF5F0] text-[#27583E]'
                            : 'bg-white text-[#57554F] border border-[#E5E1D6] hover:border-[#D97757]'
                        }`}
                      >
                        {isDone && !isCurrent ? (
                          <CheckCircle2 strokeWidth={1.75} className="w-3.5 h-3.5 text-[#27583E]" />
                        ) : (
                          <span
                            className={`w-4 h-4 rounded-full text-[11px] tabular-nums flex items-center justify-center font-semibold ${
                              isCurrent ? 'bg-[#D97757] text-white' : 'bg-[#F3F0E7] text-[#57554F]'
                            }`}
                          >
                            {lesson.stepNumber}
                          </span>
                        )}
                        <span>{lesson.shortTitle}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Clean 2-Column Lesson & Mission (Separated by Hairline Divider, Zero Nested Boxes!) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#EAE6DC]">
                  <div className="lg:col-span-7 p-5 space-y-3">
                    <div>
                      <h1 className="font-serif-display text-xl sm:text-2xl font-semibold text-[#1A1917]">
                        {currentLesson.title}
                      </h1>
                      <p className="text-[13.5px] text-[#57554F] mt-1 leading-relaxed max-w-[62ch]">
                        {currentLesson.subtitle}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#F0ECE2]">
                      {currentLesson.visualEquations.map((eq, idx) => (
                        <div key={idx} className="space-y-0.5 text-[13px]">
                          <div
                            className={`font-semibold ${
                              eq.accent === 'green' ? 'text-[#27583E]' : 'text-[#A34424]'
                            }`}
                          >
                            {eq.cause} {eq.arrow}
                          </div>
                          <div className="text-[#1A1917] leading-snug">{eq.effect}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Mission Column */}
                  <div
                    className={`lg:col-span-5 p-5 flex flex-col justify-between gap-3 ${
                      lessonMission.passed ? 'bg-[#ECF5F0]/65' : 'bg-[#FAF9F5]/80'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {lessonMission.passed ? (
                            <CheckCircle2 strokeWidth={1.75} className="w-4 h-4 text-[#27583E] shrink-0" />
                          ) : (
                            <Sparkles strokeWidth={1.75} className="w-4 h-4 text-[#A34424] shrink-0" />
                          )}
                          <span
                            className={`text-[13px] font-semibold ${
                              lessonMission.passed ? 'text-[#27583E]' : 'text-[#A34424]'
                            }`}
                          >
                            {lessonMission.passed
                              ? 'Step complete'
                              : currentLesson.missionTitle}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleApplyOptimal}
                          className="text-xs font-semibold text-[#27583E] hover:underline inline-flex items-center gap-1 cursor-pointer ios-press shrink-0"
                        >
                          <Wand2 strokeWidth={1.75} className="w-3.5 h-3.5" />
                          Show me
                        </button>
                      </div>

                      <p className="text-[13px] text-[#1A1917] leading-relaxed">
                        {lessonMission.passed
                          ? lessonMission.feedback
                          : currentLesson.missionInstruction}
                      </p>

                      {!lessonMission.passed && (
                        <p className="text-xs text-[#57554F] pt-1">
                          Live check: <span className="text-[#1A1917] font-medium">{lessonMission.feedback}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E5E1D6]">
                      <button
                        type="button"
                        disabled={lessonIndex === 0}
                        onClick={() => loadLesson(lessonIndex - 1)}
                        className="text-[13px] font-semibold text-[#57554F] hover:text-[#1A1917] disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed ios-press"
                      >
                        <ArrowLeft strokeWidth={1.75} className="w-3.5 h-3.5" /> Back
                      </button>

                      {lessonIndex < GUIDED_LESSONS.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => loadLesson(lessonIndex + 1)}
                          className={`px-4 py-1.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ios-press ${
                            lessonMission.passed
                              ? 'bg-[#387354] hover:bg-[#27583E] text-white'
                              : 'bg-[#D97757] hover:bg-[#C36040] text-white'
                          }`}
                        >
                          Next: {GUIDED_LESSONS[lessonIndex + 1].shortTitle}
                          <ArrowRight strokeWidth={1.75} className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => switchTab('live')}
                          className="px-4 py-1.5 rounded-full text-[13px] font-semibold bg-[#D97757] hover:bg-[#C36040] text-white inline-flex items-center gap-1.5 cursor-pointer ios-press"
                        >
                          Open Live Shoot
                          <ArrowRight strokeWidth={1.75} className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* CAMERA LAB HEADER */}
            {activeTab === 'lab' && (
              <section className="surface-panel rounded-[24px] overflow-hidden">
                <div className="px-4 py-2.5 bg-[#FAF9F5] border-b border-[#E5E1D6] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {SCENARIOS.map((sc) => {
                    const active = sc.id === scenario.id;
                    const done = completedScenarios.includes(sc.id);
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => {
                          void hapticSelection();
                          setScenarioId(sc.id);
                          setSettings(
                            clampSettingsToCamera(
                              { ...BASE_DEFAULT_SETTINGS, ...sc.beginnerMistakeSettings },
                              camera
                            )
                          );
                        }}
                        className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer ios-press ${
                          active
                            ? 'bg-[#1A1917] text-[#F7F5EE]'
                            : done
                            ? 'bg-[#ECF5F0] text-[#27583E]'
                            : 'bg-white text-[#57554F] border border-[#E5E1D6] hover:border-[#D97757]'
                        }`}
                      >
                        {done && !active && <CheckCircle2 strokeWidth={1.75} className="w-3.5 h-3.5 text-[#27583E]" />}
                        <span>{sc.shortTitle}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <h1 className="font-serif-display text-xl font-semibold text-[#1A1917]">
                        {scenario.title}
                      </h1>
                      <span className="text-xs tabular-nums text-[#57554F]">
                        {scenario.category} · EV {scenario.ambientEV}
                        {scenarioMission.passed ? ' · Mastered' : ''}
                      </span>
                    </div>
                    <p className="text-[13.5px] text-[#57554F] leading-relaxed">
                      <strong className="text-[#1A1917] font-semibold">Camera’s eye: </strong>
                      {scenario.cameraPerspectiveHook}
                    </p>
                  </div>

                  <div className="shrink-0 flex flex-col gap-2 min-w-[260px]">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleApplyMistake}
                        className="flex-1 px-3.5 py-2 rounded-full bg-[#F3F0E7] hover:bg-[#EAE5D9] text-[#1A1917] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ios-press"
                      >
                        <AlertCircle strokeWidth={1.75} className="w-4 h-4 text-[#B5453A]" />
                        Mistake
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyOptimal}
                        className="flex-1 px-3.5 py-2 rounded-full bg-[#387354] hover:bg-[#27583E] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ios-press"
                      >
                        <Wand2 strokeWidth={1.75} className="w-4 h-4" />
                        Smart {camera.shortName}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={scenarioMission.passed ? 'text-[#27583E] font-semibold' : 'text-[#57554F]'}>
                        {scenarioMission.statusLine}
                      </span>
                      <span className="tabular-nums font-semibold text-[#A34424] shrink-0">
                        {scenarioMission.progress}%
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Split Live Optical Workspace */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
              <div className="xl:col-span-7 space-y-4">
                <LiveViewfinderCanvas
                  ref={viewfinderRef}
                  camera={camera}
                  scenario={scenario}
                  settings={settings}
                  telemetry={telemetry}
                  onUpdateSettings={handleUpdateSettings}
                  onHistogramUpdate={setHistogram}
                  onCapture={handleCapturePhoto}
                />

                <DepthOfFieldRuler
                  scenario={scenario}
                  settings={settings}
                  telemetry={telemetry}
                  onSelectFocusDistance={(dist) => handleUpdateSettings({ focusDistanceM: dist })}
                />

                <CameraOpticalCutaway
                  camera={camera}
                  settings={settings}
                  telemetry={telemetry}
                  highlightPart={activeTab === 'guided' ? currentLesson.focusDiagramPart : 'overview'}
                  shutterPulseKey={shutterPulseKey}
                />
              </div>

              <div className="xl:col-span-5 space-y-4">
                <HistogramMeter histogram={histogram} telemetry={telemetry} />

                <CameraControlsPanel
                  camera={camera}
                  settings={settings}
                  telemetry={telemetry}
                  onUpdate={handleUpdateSettings}
                  highlightedControls={
                    activeTab === 'guided' ? currentLesson.highlightedControls : []
                  }
                />

                <div className="flex items-center justify-between px-1 text-[11px] text-[#6F6D66]">
                  <span>
                    Active body: <strong className="text-[#141413]">{camera.name}</strong> ({camera.sensorFormat})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      activeTab === 'guided' ? loadLesson(lessonIndex) : handleApplyMistake()
                    }
                    className="inline-flex items-center gap-1 font-semibold text-[#B85636] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Dials
                  </button>
                </div>
              </div>
            </div>

            <PhotoFilmstrip shots={shots} onClearShots={() => setShots([])} />
          </>
        )}

        {/* ============================================================== */}
        {/* VIEW 3: LIVE SHOOT (REAL PHOTO & VIDEO CAMERA ADVISOR!)        */}
        {/* ============================================================== */}
        {activeTab === 'live' && (
          <LiveShootView
            camera={camera}
            onSimulateInLab={handleSimulateFromLiveShoot}
            onNotify={showToast}
          />
        )}

        {/* ============================================================== */}
        {/* VIEW 4: 12 SCENARIOS EXPLORER                                  */}
        {/* ============================================================== */}
        {activeTab === 'scenarios' && (
          <ScenarioExplorerView
            camera={camera}
            activeScenarioId={scenarioId}
            completedScenarios={completedScenarios}
            onLaunchScenario={handleLaunchScenario}
          />
        )}

        {/* ============================================================== */}
        {/* VIEW 5: SONY SPECS & SENSOR COMPARATOR                         */}
        {/* ============================================================== */}
        {activeTab === 'specs' && (
          <SonySpecsView
            selectedCamera={camera}
            onSelectCamera={handleSelectCamera}
            onJumpToLab={() => switchTab('lab')}
          />
        )}
      </main>

      {/* iOS 26/27 LIQUID GLASS FLOATING BOTTOM NAVIGATION DOCK */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 px-3.5 sm:px-6 pointer-events-none"
        style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom, 12px))' }}
      >
        <div className="max-w-[520px] mx-auto flex items-center justify-center gap-2.5">
          {/* Primary Liquid Glass Floating Capsule */}
          <div
            className={`pointer-events-auto relative flex-1 rounded-full p-1.5 transition-colors duration-250 ${
              isLiveDarkGlass ? 'liquid-glass-dock-dark' : 'liquid-glass-dock'
            }`}
          >
            {/* Gliding Spring-Animated Liquid Glass Active Lens Droplet */}
            <div
              aria-hidden="true"
              className="absolute inset-y-1.5 left-1.5 right-1.5 pointer-events-none"
            >
              <div
                className={`h-full w-1/4 rounded-full ${
                  isLiveDarkGlass ? 'liquid-glass-lens-dark' : 'liquid-glass-lens'
                }`}
                style={{
                  transform: `translateX(${Math.max(0, activeCapsuleIdx) * 100}%)`,
                  opacity: activeCapsuleIdx >= 0 ? 1 : 0,
                }}
              />
            </div>

            <div className="relative z-10 grid grid-cols-4 items-center">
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
                        ? isLiveDarkGlass
                          ? 'text-[#FAF9F5]'
                          : 'text-[#A34424]'
                        : isLiveDarkGlass
                        ? 'text-[#E6E3DA]/80 hover:text-[#FAF9F5]'
                        : 'text-[#57554F] hover:text-[#1A1917]'
                    }`}
                  >
                    <Icon
                      strokeWidth={active ? 2 : 1.75}
                      className="w-[19px] h-[19px]"
                    />
                    <span className="text-[11px] font-semibold tracking-tight leading-none">
                      {item.label}
                    </span>
                    {item.badge && (
                      <span
                        className={`absolute top-1 right-2 px-1 rounded-full text-[9px] tabular-nums font-semibold leading-tight ${
                          active
                            ? 'bg-[#D97757] text-white'
                            : isLiveDarkGlass
                            ? 'bg-white/15 text-[#FAF9F5]/85'
                            : 'bg-[#1A1917]/8 text-[#57554F]'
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

          {/* Detached iOS 26/27 Circular Liquid Glass Live Shoot Action Orb */}
          <button
            type="button"
            onClick={() => switchTab('live')}
            aria-label="Live Shoot Photo & Video Camera Advisor"
            className={`pointer-events-auto relative w-[60px] h-[60px] shrink-0 rounded-full flex flex-col items-center justify-center cursor-pointer ios-press focus:outline-none overflow-hidden ${
              activeTab === 'live'
                ? 'liquid-glass-orb-active text-[#F2A388] scale-104'
                : 'liquid-glass-orb text-[#FAF9F5]'
            }`}
          >
            <span
              aria-hidden="true"
              className="absolute top-0.5 inset-x-2.5 h-3.5 rounded-full bg-gradient-to-b from-white/45 to-transparent pointer-events-none"
            />
            <Aperture
              strokeWidth={1.75}
              className={`w-5 h-5 relative z-10 transition-transform duration-250 ${
                activeTab === 'live' ? 'rotate-45 text-[#D97757]' : ''
              }`}
            />
            <span className="text-[9.5px] font-semibold tracking-tight leading-none mt-0.5 relative z-10">
              Live
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}

export default App;
