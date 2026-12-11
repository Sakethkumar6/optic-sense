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
    icon: React.ComponentType<{ className?: string }>;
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
    <div className="min-h-screen flex flex-col bg-[#FAF9F5] text-[#141413]">
      {/* Compact iOS 26 Liquid Glass Top Header */}
      <header
        className={`sticky top-0 z-40 transition-colors duration-300 border-b ${
          isLiveDarkGlass
            ? 'bg-[#FAF9F5]/78 backdrop-blur-2xl border-[#E6E3DA]/80'
            : 'bg-[#FAF9F5]/72 backdrop-blur-2xl border-[#E6E3DA]/75'
        }`}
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
              <section className="bg-white rounded-[24px] border border-[#E6E3DA] shadow-[0_2px_12px_rgba(20,20,19,0.04)] overflow-hidden">
                {/* Horizontal iOS 9-Step Pill Stepper */}
                <div className="px-3.5 py-2.5 bg-[#FAF9F5] border-b border-[#EAE7DF] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {GUIDED_LESSONS.map((lesson, idx) => {
                    const isCurrent = idx === lessonIndex;
                    const isDone = completedLessons.includes(lesson.id);
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => loadLesson(idx)}
                        className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer active:scale-96 ${
                          isCurrent
                            ? 'bg-[#141413] text-[#FAF9F5] shadow-xs'
                            : isDone
                            ? 'bg-[#EEF6F1] text-[#2D6146] border border-[#CCE2D5]'
                            : 'bg-white text-[#5E5D59] border border-[#E6E3DA] hover:border-[#D97757]'
                        }`}
                      >
                        {isDone && !isCurrent ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#3D7A5A]" />
                        ) : (
                          <span
                            className={`w-4 h-4 rounded-full text-[10px] font-mono-tech flex items-center justify-center font-bold ${
                              isCurrent ? 'bg-[#D97757] text-white' : 'bg-[#F3F1EA] text-[#6F6D66]'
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

                {/* Lesson Content & Live Mission */}
                <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                  <div className="lg:col-span-7 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FDF3EE] text-[#9E482B] text-[11px] font-bold">
                        Step {currentLesson.stepNumber} of {GUIDED_LESSONS.length}
                      </span>
                      <h1 className="font-serif-display text-lg sm:text-xl font-semibold text-[#141413] tracking-tight">
                        {currentLesson.title}
                      </h1>
                    </div>
                    <p className="text-xs sm:text-sm text-[#5E5D59] leading-snug">
                      {currentLesson.subtitle}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                      {currentLesson.visualEquations.map((eq, idx) => (
                        <div
                          key={idx}
                          className={`px-3 py-2 rounded-2xl border text-xs flex flex-col gap-0.5 ${
                            eq.accent === 'green'
                              ? 'bg-[#EEF6F1]/80 border-[#CCE2D5]'
                              : 'bg-[#FDF3EE]/85 border-[#F1D4C6]'
                          }`}
                        >
                          <span
                            className={`font-bold ${
                              eq.accent === 'green' ? 'text-[#2D6146]' : 'text-[#9E482B]'
                            }`}
                          >
                            {eq.cause} {eq.arrow}
                          </span>
                          <span className="text-[#141413] font-medium text-[11.5px]">
                            {eq.effect}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Hands-on Mission Card */}
                  <div
                    className={`lg:col-span-5 rounded-[20px] p-3.5 border transition-all ${
                      lessonMission.passed
                        ? 'bg-[#EEF6F1] border-[#6BC094]'
                        : 'bg-[#FAF9F5] border-[#E6E3DA]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {lessonMission.passed ? (
                          <CheckCircle2 className="w-4.5 h-4.5 text-[#3D7A5A] shrink-0" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-[#D97757] shrink-0" />
                        )}
                        <span
                          className={`text-xs font-bold ${
                            lessonMission.passed ? 'text-[#2D6146]' : 'text-[#9E482B]'
                          }`}
                        >
                          {lessonMission.passed
                            ? 'Mission Complete!'
                            : `Try It: ${currentLesson.missionTitle}`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyOptimal}
                        className="text-[10.5px] font-semibold px-2.5 py-1 rounded-full bg-white border border-[#E6E3DA] hover:border-[#3D7A5A] text-[#2D6146] flex items-center gap-1 cursor-pointer shrink-0 active:scale-96"
                      >
                        <Wand2 className="w-3 h-3" />
                        Show Me
                      </button>
                    </div>

                    <p className="text-xs text-[#141413] mt-1.5 leading-snug">
                      {lessonMission.passed
                        ? lessonMission.feedback
                        : currentLesson.missionInstruction}
                    </p>

                    {!lessonMission.passed && (
                      <div className="mt-2 px-2.5 py-1.5 rounded-xl bg-white border border-[#EAE7DF] text-[11px] text-[#6F6D66] font-medium">
                        Live hint: <span className="text-[#141413]">{lessonMission.feedback}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 mt-3 pt-2 border-t border-black/5">
                      <button
                        type="button"
                        disabled={lessonIndex === 0}
                        onClick={() => loadLesson(lessonIndex - 1)}
                        className="px-2.5 py-1 rounded-full text-xs font-semibold text-[#5E5D59] hover:bg-white disabled:opacity-35 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" /> Prev
                      </button>

                      {lessonIndex < GUIDED_LESSONS.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => loadLesson(lessonIndex + 1)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer active:scale-96 shadow-xs ${
                            lessonMission.passed
                              ? 'bg-[#3D7A5A] hover:bg-[#2D6146] text-white'
                              : 'bg-[#D97757] hover:bg-[#C46141] text-white'
                          }`}
                        >
                          Next: {GUIDED_LESSONS[lessonIndex + 1].shortTitle}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => switchTab('live')}
                          className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#D97757] hover:bg-[#C46141] text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          Open Live Shoot
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* CAMERA LAB HEADER */}
            {activeTab === 'lab' && (
              <section className="bg-white rounded-[24px] border border-[#E6E3DA] shadow-[0_2px_12px_rgba(20,20,19,0.04)] overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[#FAF9F5] border-b border-[#EAE7DF] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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
                        className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer active:scale-96 ${
                          active
                            ? 'bg-[#141413] text-[#FAF9F5] shadow-xs'
                            : done
                            ? 'bg-[#EEF6F1] text-[#2D6146] border border-[#CCE2D5]'
                            : 'bg-white text-[#5E5D59] border border-[#E6E3DA] hover:border-[#D97757]'
                        }`}
                      >
                        {done && !active && <CheckCircle2 className="w-3 h-3 text-[#3D7A5A]" />}
                        <span>{sc.shortTitle}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FDF3EE] text-[#9E482B] text-[10.5px] font-bold">
                        {scenario.category} · EV {scenario.ambientEV}
                      </span>
                      <h1 className="font-serif-display text-lg font-semibold text-[#141413]">
                        {scenario.title}
                      </h1>
                      {scenarioMission.passed && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EEF6F1] text-[#2D6146] text-[10.5px] font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Mission Passed
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5E5D59] leading-snug">
                      <strong className="text-[#141413]">Camera’s eye: </strong>
                      {scenario.cameraPerspectiveHook}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {scenario.keyTakeaways.map((tk, i) => (
                        <span
                          key={i}
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold ${
                            tk.tone === 'green'
                              ? 'bg-[#EEF6F1] text-[#2D6146]'
                              : tk.tone === 'yellow'
                              ? 'bg-[#FDF6EC] text-[#9A641A]'
                              : tk.tone === 'red'
                              ? 'bg-[#FBF0EE] text-[#B94A3E]'
                              : 'bg-[#FDF3EE] text-[#9E482B]'
                          }`}
                        >
                          {tk.label}: <span className="font-normal">{tk.effect}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="shrink-0 flex flex-col gap-2 min-w-[260px]">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleApplyMistake}
                        className="flex-1 px-3 py-2 rounded-full bg-white hover:bg-[#FBF0EE] text-[#141413] border border-[#E6E3DA] hover:border-[#B94A3E]/50 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-96"
                      >
                        <AlertCircle className="w-3.5 h-3.5 text-[#B94A3E]" />
                        Mistake
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyOptimal}
                        className="flex-1 px-3 py-2 rounded-full bg-[#3D7A5A] hover:bg-[#2D6146] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs active:scale-96"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        Smart {camera.shortName}
                      </button>
                    </div>

                    <div
                      className={`px-3 py-1.5 rounded-full border text-[11px] font-semibold flex items-center justify-between gap-2 ${
                        scenarioMission.passed
                          ? 'bg-[#EEF6F1] border-[#9CD0B2] text-[#2D6146]'
                          : 'bg-[#FAF9F5] border-[#E6E3DA] text-[#5E5D59]'
                      }`}
                    >
                      <span className="truncate">{scenarioMission.statusLine}</span>
                      <span className="font-mono-tech shrink-0 text-[#B85636]">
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

      {/* iOS 26 LIQUID GLASS FLOATING BOTTOM NAVIGATION DOCK */}
      {/* Main refractive Liquid Glass capsule (4 tabs + gliding spring glass droplet) + detached floating Live Shoot Liquid Glass Orb */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 px-3.5 sm:px-6 pointer-events-none"
        style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom, 12px))' }}
      >
        <div className="max-w-[520px] mx-auto flex items-center justify-center gap-2.5">
          {/* Primary Liquid Glass Floating Capsule */}
          <div
            className={`pointer-events-auto relative flex-1 rounded-full p-1.5 transition-all duration-300 ${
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
                    className={`relative py-2 px-1 rounded-full flex flex-col items-center justify-center gap-0.5 transition-all duration-200 cursor-pointer active:scale-92 focus:outline-none ${
                      active
                        ? isLiveDarkGlass
                          ? 'text-[#FAF9F5]'
                          : 'text-[#B85636]'
                        : isLiveDarkGlass
                        ? 'text-[#E6E3DA]/78 hover:text-[#FAF9F5]'
                        : 'text-[#5E5D59] hover:text-[#141413]'
                    }`}
                  >
                    <Icon
                      className={`w-[19px] h-[19px] transition-transform duration-200 ${
                        active ? 'scale-108' : ''
                      }`}
                    />
                    <span className="text-[10px] font-semibold tracking-tight leading-none">
                      {item.label}
                    </span>
                    {item.badge && (
                      <span
                        className={`absolute top-1 right-2 px-1 rounded-full text-[8.5px] font-mono-tech font-bold leading-tight transition-colors ${
                          active
                            ? 'bg-[#D97757] text-white'
                            : isLiveDarkGlass
                            ? 'bg-white/15 text-[#FAF9F5]/85'
                            : 'bg-[#141413]/8 text-[#5E5D59]'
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

          {/* Detached iOS 26 Circular Liquid Glass Live Shoot Action Orb */}
          <button
            type="button"
            onClick={() => switchTab('live')}
            aria-label="Live Shoot Photo & Video Camera Advisor"
            className={`pointer-events-auto relative w-[60px] h-[60px] shrink-0 rounded-full flex flex-col items-center justify-center transition-all duration-300 cursor-pointer active:scale-90 focus:outline-none overflow-hidden ${
              activeTab === 'live'
                ? 'liquid-glass-orb-active text-[#F2A388] scale-105'
                : 'liquid-glass-orb text-[#FAF9F5] hover:scale-104'
            }`}
          >
            {/* Subtle Liquid Glass Top Specular Crescent */}
            <span
              aria-hidden="true"
              className="absolute top-0.5 inset-x-2.5 h-3.5 rounded-full bg-gradient-to-b from-white/45 to-transparent pointer-events-none"
            />
            <Aperture
              className={`w-5 h-5 relative z-10 transition-transform duration-300 ${
                activeTab === 'live' ? 'rotate-45 text-[#D97757]' : ''
              }`}
            />
            <span className="text-[8.5px] font-bold tracking-tight leading-none mt-0.5 relative z-10">
              Live
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}

export default App;
