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
import { SonyCameraDropdown } from './components/SonyCameraDropdown';
import { CameraOpticalCutaway } from './components/CameraOpticalCutaway';
import { DepthOfFieldRuler } from './components/DepthOfFieldRuler';
import { type HistogramData, HistogramMeter } from './components/HistogramMeter';
import { LiveViewfinderCanvas, type LiveViewfinderHandle } from './components/LiveViewfinderCanvas';
import { CameraControlsPanel } from './components/CameraControlsPanel';
import { ScenarioExplorerView } from './components/ScenarioExplorerView';
import { SonySpecsView } from './components/SonySpecsView';
import { PhotoFilmstrip } from './components/PhotoFilmstrip';
import {
  AlertCircle,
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

type ActiveTab = 'guided' | 'lab' | 'scenarios' | 'specs';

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
  const [toast, setToast] = useState<{ text: string; tone: 'blue' | 'green' } | null>(null);

  const viewfinderRef = useRef<LiveViewfinderHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const currentLesson = GUIDED_LESSONS[lessonIndex];
  const scenario = useMemo(() => getScenarioById(scenarioId), [scenarioId]);

  const telemetry = useMemo(
    () => computeOpticalTelemetry(settings, camera, scenario),
    [settings, camera, scenario]
  );

  const showToast = useCallback((text: string, tone: 'blue' | 'green' = 'blue') => {
    setToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  // Persist progress cleanly
  useEffect(() => {
    try {
      localStorage.setItem('opticsense_lessons_v1', JSON.stringify(completedLessons));
    } catch {
      // Ignore private mode storage errors
    }
  }, [completedLessons]);

  useEffect(() => {
    try {
      localStorage.setItem('opticsense_scenarios_v1', JSON.stringify(completedScenarios));
    } catch {
      // Ignore private mode storage errors
    }
  }, [completedScenarios]);

  // Evaluate Guided Lesson mission & Scenario mission live
  const lessonMission = useMemo(
    () => currentLesson.checkMission(settings, telemetry, camera, didSwitchCamera),
    [currentLesson, settings, telemetry, camera, didSwitchCamera]
  );

  const scenarioMission = useMemo(
    () => scenario.evaluateMission(settings, telemetry, camera),
    [scenario, settings, telemetry, camera]
  );

  // Auto-mark guided lesson completed when user nails it!
  useEffect(() => {
    if (activeTab === 'guided' && lessonMission.passed) {
      setCompletedLessons((prev) => {
        if (prev.includes(currentLesson.id)) return prev;
        showToast(`Step ${currentLesson.stepNumber} complete: ${currentLesson.shortTitle}!`, 'green');
        return [...prev, currentLesson.id];
      });
    }
  }, [activeTab, lessonMission.passed, currentLesson.id, currentLesson.stepNumber, currentLesson.shortTitle, showToast]);

  // Auto-mark scenario mission completed when user nails it!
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
      showToast(`Switched to ${nextCam.name} — ${detail}`, nextCam.sensorFormat === 'Full-Frame' ? 'green' : 'blue');
    },
    [showToast]
  );

  const loadLesson = useCallback(
    (idx: number) => {
      const target = GUIDED_LESSONS[idx];
      setLessonIndex(idx);
      setScenarioId(target.scenarioId);
      setSettings(
        clampSettingsToCamera(
          { ...BASE_DEFAULT_SETTINGS, ...target.initialSettings },
          camera
        )
      );
    },
    [camera]
  );

  const handleLaunchScenario = useCallback(
    (targetScenario: ScenarioSpec, preset: 'mistake' | 'optimal') => {
      setScenarioId(targetScenario.id);
      const patch =
        preset === 'optimal'
          ? targetScenario.getOptimalSettings(camera)
          : targetScenario.beginnerMistakeSettings;
      setSettings(clampSettingsToCamera({ ...BASE_DEFAULT_SETTINGS, ...patch }, camera));
      setActiveTab('lab');
      showToast(
        preset === 'optimal'
          ? `Loaded smart ${camera.shortName} setup for ${targetScenario.shortTitle}`
          : `Loaded ${targetScenario.shortTitle} challenge — fix the camera settings!`,
        preset === 'optimal' ? 'green' : 'blue'
      );
    },
    [camera, showToast]
  );

  const handleApplyOptimal = useCallback(() => {
    const opt = scenario.getOptimalSettings(camera);
    setSettings((prev) => clampSettingsToCamera({ ...prev, ...opt }, camera));
    showToast(`Applied optimal ${camera.shortName} settings — watch what changed!`, 'green');
  }, [scenario, camera, showToast]);

  const handleApplyMistake = useCallback(() => {
    setSettings((prev) =>
      clampSettingsToCamera({ ...prev, ...scenario.beginnerMistakeSettings }, camera)
    );
    showToast('Loaded common beginner mistake — notice what broke in the viewfinder!', 'blue');
  }, [scenario, camera, showToast]);

  const handleCapturePhoto = useCallback(() => {
    setShutterPulseKey((k) => k + 1);
    const dataUrl = viewfinderRef.current?.captureCleanShot();
    if (!dataUrl) return;
    const now = new Date();
    const timestamp = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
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
      `Shot captured (${formatAperture(settings.aperture)} · ${formatShutter(settings.shutterSeconds)} · Score ${telemetry.overallScore}/100)`,
      telemetry.overallScore >= 80 ? 'green' : 'blue'
    );
  }, [scenario.title, camera.shortName, settings, telemetry, showToast]);

  const navItems: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: string }[] = [
    {
      id: 'guided',
      label: 'Guided Journey',
      icon: BookOpen,
      badge: `${completedLessons.length}/${GUIDED_LESSONS.length}`,
    },
    { id: 'lab', label: 'Camera Lab', icon: Sliders },
    {
      id: 'scenarios',
      label: '12 Scenarios',
      icon: Compass,
      badge: `${completedScenarios.length}/${SCENARIOS.length}`,
    },
    { id: 'specs', label: 'Sony Specs', icon: Cpu },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFD] text-[#202124]">
      {/* Sticky Google-Styled Top Navigation Header */}
      <header className="sticky top-0 z-40 bg-white/92 backdrop-blur-md border-b border-[#E0E6EF]">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => setActiveTab('guided')}
            className="flex items-center gap-2.5 cursor-pointer group focus:outline-none"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1A73E8] to-[#1E8E3E] p-1.5 shadow-sm flex items-center justify-center relative">
              <svg viewBox="0 0 36 36" className="w-full h-full">
                <circle cx="18" cy="18" r="14" stroke="#FFFFFF" strokeWidth="2.2" fill="none" />
                <polygon points="18,8 25,15 21,18" fill="#E8F0FE" />
                <polygon points="27,16 23,25 19,21" fill="#81C995" />
                <polygon points="18,28 11,21 15,18" fill="#AECBFA" />
                <polygon points="9,20 13,11 17,15" fill="#E6F4EA" />
                <circle cx="18" cy="18" r="3.5" fill="#FFFFFF" />
              </svg>
              {/* Tiny tasteful micro-dots of Google Yellow & Red */}
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#FBBC04] ring-2 ring-white" />
              <span className="absolute -bottom-0.5 -left-0.5 w-1.5 h-1.5 rounded-full bg-[#EA4335] ring-2 ring-white" />
            </div>
            <div className="text-left leading-tight">
              <div className="text-base font-bold tracking-tight text-[#202124] flex items-center gap-1">
                <span>Optic</span>
                <span className="text-[#1A73E8]">Sense</span>
              </div>
              <div className="text-[10.5px] text-[#5F6368] font-medium">
                Photography From Your Camera’s Eyes
              </div>
            </div>
          </button>

          {/* Center Navigation Pills */}
          <nav className="order-3 lg:order-2 w-full lg:w-auto flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'guided') {
                      loadLesson(lessonIndex);
                    }
                    setActiveTab(item.id);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-[#E8F0FE] text-[#174EA6] border border-[#C2D8FC]'
                      : 'text-[#5F6368] hover:bg-[#F1F5FB] hover:text-[#202124] border border-transparent'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#1A73E8]' : ''}`} />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono-tech font-bold ${
                        active ? 'bg-[#1A73E8] text-white' : 'bg-[#E6F4EA] text-[#137333]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Pinned Sony Camera Selector Dropdown */}
          <div className="order-2 lg:order-3">
            <SonyCameraDropdown
              selectedCamera={camera}
              onSelectCamera={handleSelectCamera}
              pulseHighlight={activeTab === 'guided' && currentLesson.highlightedControls.includes('camera') && !didSwitchCamera}
            />
          </div>
        </div>
      </header>

      {/* Subtle Floating Micro-Toast (bottom-right so it never blocks top stepper or scenario pills) */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 animate-toast pointer-events-none max-w-[calc(100vw-32px)]">
          <div
            className={`px-3.5 py-2 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
              toast.tone === 'green'
                ? 'bg-[#137333] text-white border-[#1E8E3E]'
                : 'bg-[#1A73E8] text-white border-[#1557B0]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-5 py-4 space-y-4">
        {/* ============================================================== */}
        {/* VIEW 1 & 2: GUIDED JOURNEY & CAMERA LAB (SHARED LIVE ENGINE!)  */}
        {/* ============================================================== */}
        {(activeTab === 'guided' || activeTab === 'lab') && (
          <>
            {/* GUIDED JOURNEY HEADER & STEPPER */}
            {activeTab === 'guided' && (
              <section className="bg-white rounded-2xl border border-[#E0E6EF] shadow-[0_2px_10px_rgba(26,115,232,0.05)] overflow-hidden">
                {/* Interactive 9-Step Horizontal Stepper */}
                <div className="px-4 py-2.5 bg-[#F8FAFD] border-b border-[#E0E6EF] flex items-center gap-1.5 overflow-x-auto">
                  {GUIDED_LESSONS.map((lesson, idx) => {
                    const isCurrent = idx === lessonIndex;
                    const isDone = completedLessons.includes(lesson.id);
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => loadLesson(idx)}
                        className={`shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                          isCurrent
                            ? 'bg-[#1A73E8] text-white shadow-xs'
                            : isDone
                            ? 'bg-[#E6F4EA] text-[#137333] border border-[#CEEAD6] hover:bg-[#D7EEDF]'
                            : 'bg-white text-[#5F6368] border border-[#DCE6F5] hover:border-[#1A73E8]'
                        }`}
                      >
                        {isDone && !isCurrent ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#1E8E3E]" />
                        ) : (
                          <span
                            className={`w-4 h-4 rounded-full text-[10px] font-mono-tech flex items-center justify-center font-bold ${
                              isCurrent ? 'bg-white/25 text-white' : 'bg-[#EEF3FA] text-[#5F6368]'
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

                {/* Current Lesson Visual Summary & Interactive Mission Bar */}
                <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                  {/* Left: Visual Cause -> Effect Equations (No walls of text!) */}
                  <div className="lg:col-span-7 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#E8F0FE] text-[#174EA6] text-[11px] font-bold">
                        Step {currentLesson.stepNumber} of {GUIDED_LESSONS.length}
                      </span>
                      <h1 className="text-lg sm:text-xl font-bold text-[#202124] tracking-tight">
                        {currentLesson.title}
                      </h1>
                    </div>
                    <p className="text-xs sm:text-sm text-[#5F6368] leading-snug">
                      {currentLesson.subtitle}
                    </p>

                    {/* Punchy Visual Cause -> Effect Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                      {currentLesson.visualEquations.map((eq, idx) => (
                        <div
                          key={idx}
                          className={`px-3 py-2 rounded-xl border text-xs flex flex-col gap-0.5 ${
                            eq.accent === 'green'
                              ? 'bg-[#E6F4EA]/70 border-[#CEEAD6]'
                              : 'bg-[#E8F0FE]/70 border-[#D2E3FC]'
                          }`}
                        >
                          <span
                            className={`font-bold ${
                              eq.accent === 'green' ? 'text-[#137333]' : 'text-[#174EA6]'
                            }`}
                          >
                            {eq.cause} {eq.arrow}
                          </span>
                          <span className="text-[#202124] font-medium text-[11.5px]">
                            {eq.effect}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right: Hands-On Interactive Mission Box */}
                  <div
                    className={`lg:col-span-5 rounded-2xl p-3.5 border transition-all ${
                      lessonMission.passed
                        ? 'bg-[#E6F4EA] border-[#34A853]'
                        : 'bg-[#F8FAFD] border-[#D8E3F2]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {lessonMission.passed ? (
                          <CheckCircle2 className="w-4.5 h-4.5 text-[#1E8E3E] shrink-0" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-[#1A73E8] shrink-0" />
                        )}
                        <span
                          className={`text-xs font-bold ${
                            lessonMission.passed ? 'text-[#137333]' : 'text-[#1A73E8]'
                          }`}
                        >
                          {lessonMission.passed ? 'Mission Complete!' : `Try It: ${currentLesson.missionTitle}`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyOptimal}
                        className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg bg-white border border-[#DCE6F5] hover:border-[#1E8E3E] text-[#137333] flex items-center gap-1 cursor-pointer shrink-0"
                        title="Let the app show you the optimal settings automatically"
                      >
                        <Wand2 className="w-3 h-3" />
                        Show Me
                      </button>
                    </div>

                    <p className="text-xs text-[#202124] mt-1.5 leading-snug">
                      {lessonMission.passed
                        ? lessonMission.feedback
                        : currentLesson.missionInstruction}
                    </p>

                    {!lessonMission.passed && (
                      <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-white border border-[#E3EAF4] text-[11px] text-[#5F6368] font-medium">
                        Live hint: <span className="text-[#202124]">{lessonMission.feedback}</span>
                      </div>
                    )}

                    {/* Prev / Next Step Controls */}
                    <div className="flex items-center justify-between gap-2 mt-3 pt-2 border-t border-black/5">
                      <button
                        type="button"
                        disabled={lessonIndex === 0}
                        onClick={() => loadLesson(lessonIndex - 1)}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold text-[#5F6368] hover:bg-white disabled:opacity-40 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" /> Prev
                      </button>

                      {lessonIndex < GUIDED_LESSONS.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => loadLesson(lessonIndex + 1)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs ${
                            lessonMission.passed
                              ? 'bg-[#1E8E3E] hover:bg-[#137333] text-white'
                              : 'bg-[#1A73E8] hover:bg-[#1557B0] text-white'
                          }`}
                        >
                          Next: {GUIDED_LESSONS[lessonIndex + 1].shortTitle}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveTab('scenarios')}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#1E8E3E] hover:bg-[#137333] text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          Explore All 12 Scenarios
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* CAMERA LAB HEADER: 12-SCENARIO QUICK SWITCHER & MISSION BAR */}
            {activeTab === 'lab' && (
              <section className="bg-white rounded-2xl border border-[#E0E6EF] shadow-[0_2px_10px_rgba(26,115,232,0.05)] overflow-hidden">
                {/* 12-Scenario Horizontal Pill Strip */}
                <div className="px-4 py-2.5 bg-[#F8FAFD] border-b border-[#E0E6EF] flex items-center gap-1.5 overflow-x-auto">
                  {SCENARIOS.map((sc) => {
                    const active = sc.id === scenario.id;
                    const done = completedScenarios.includes(sc.id);
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => {
                          setScenarioId(sc.id);
                          setSettings(
                            clampSettingsToCamera(
                              { ...BASE_DEFAULT_SETTINGS, ...sc.beginnerMistakeSettings },
                              camera
                            )
                          );
                        }}
                        className={`shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                          active
                            ? 'bg-[#1A73E8] text-white shadow-xs'
                            : done
                            ? 'bg-[#E6F4EA] text-[#137333] border border-[#CEEAD6]'
                            : 'bg-white text-[#5F6368] border border-[#DCE6F5] hover:border-[#1A73E8]'
                        }`}
                      >
                        {done && !active && <CheckCircle2 className="w-3 h-3 text-[#1E8E3E]" />}
                        <span>{sc.shortTitle}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Scenario Insight + Mistake vs Smart Setup Comparison Bar */}
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-[#E8F0FE] text-[#174EA6] text-[10.5px] font-bold">
                        {scenario.category} · EV {scenario.ambientEV}
                      </span>
                      <h1 className="text-lg font-bold text-[#202124]">{scenario.title}</h1>
                      {scenarioMission.passed && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333] text-[10.5px] font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Mission Passed
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5F6368] leading-snug">
                      <strong className="text-[#202124]">Camera’s eye: </strong>
                      {scenario.cameraPerspectiveHook}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {scenario.keyTakeaways.map((tk, i) => (
                        <span
                          key={i}
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                            tk.tone === 'green'
                              ? 'bg-[#E6F4EA] text-[#137333]'
                              : tk.tone === 'yellow'
                              ? 'bg-[#FEF7E0] text-[#9A5B00]'
                              : tk.tone === 'red'
                              ? 'bg-[#FCE8E6] text-[#C5221F]'
                              : 'bg-[#E8F0FE] text-[#174EA6]'
                          }`}
                        >
                          {tk.label}: <span className="font-normal">{tk.effect}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Quick A/B Compare Buttons + Live Status */}
                  <div className="shrink-0 flex flex-col gap-2 min-w-[260px]">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleApplyMistake}
                        className="flex-1 px-3 py-2 rounded-xl bg-white hover:bg-[#FCE8E6]/50 text-[#202124] border border-[#DCE6F5] hover:border-[#EA4335]/50 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <AlertCircle className="w-3.5 h-3.5 text-[#D93025]" />
                        Beginner Mistake
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyOptimal}
                        className="flex-1 px-3 py-2 rounded-xl bg-[#1E8E3E] hover:bg-[#137333] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        Smart {camera.shortName}
                      </button>
                    </div>

                    <div
                      className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center justify-between gap-2 ${
                        scenarioMission.passed
                          ? 'bg-[#E6F4EA] border-[#81C995] text-[#137333]'
                          : 'bg-[#F8FAFD] border-[#DCE6F5] text-[#5F6368]'
                      }`}
                    >
                      <span className="truncate">{scenarioMission.statusLine}</span>
                      <span className="font-mono-tech shrink-0 text-[#1A73E8]">
                        {scenarioMission.progress}%
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* MAIN INTERACTIVE SPLIT WORKSPACE */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
              {/* LEFT COLUMN (7/12): Live EVF Canvas + DoF Radar + Inside-the-Camera Cutaway */}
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

              {/* RIGHT COLUMN (5/12): Histogram/Meter + All Tactile Sliders & Dials */}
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

                {/* Reset Current Step / Scenario Button */}
                <div className="flex items-center justify-between px-1 text-[11px] text-[#5F6368]">
                  <span>
                    Active body: <strong className="text-[#202124]">{camera.name}</strong> ({camera.sensorFormat})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      activeTab === 'guided' ? loadLesson(lessonIndex) : handleApplyMistake()
                    }
                    className="inline-flex items-center gap-1 font-semibold text-[#1A73E8] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Dials
                  </button>
                </div>
              </div>
            </div>

            {/* Captured Shot Review Filmstrip */}
            <PhotoFilmstrip shots={shots} onClearShots={() => setShots([])} />
          </>
        )}

        {/* ============================================================== */}
        {/* VIEW 3: 12 SCENARIOS EXPLORER                                  */}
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
        {/* VIEW 4: SONY SPECS & SENSOR COMPARATOR                         */}
        {/* ============================================================== */}
        {activeTab === 'specs' && (
          <SonySpecsView
            selectedCamera={camera}
            onSelectCamera={handleSelectCamera}
            onJumpToLab={() => setActiveTab('lab')}
          />
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="mt-8 border-t border-[#E0E6EF] bg-white">
        <div className="max-w-[1440px] mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5F6368]">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#1A73E8]" />
              <span className="w-2 h-2 rounded-full bg-[#34A853]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#FBBC04]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#EA4335]" />
            </span>
            <span className="font-semibold text-[#202124]">OpticSense</span>
            <span>· Interactive Photography Simulator built around Sony α6700 & E-Mount Optics</span>
          </div>
          <span className="font-mono-tech text-[11px]">
            Real Thin-Lens DoF · EV100 Physics · 10 Sony Bodies · 12 Live Scenarios
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
