import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PluginListenerHandle } from '@capacitor/core';
import type { CameraSettings, ScenarioId, SonyCameraSpec } from '../types/camera';
import {
  hapticLight,
  hapticMedium,
  hapticSelection,
  hapticSuccess,
  isNativeIOS,
  LiveShootNative,
  setStatusBarTheme,
  type LiveFrameData,
  type LiveVisionData,
} from '../native/liveShootBridge';
import {
  buildSonyRecommendation,
  loadLiveShootRecords,
  recommendationToLabSettings,
  saveLiveShootRecords,
  SUBJECT_OVERRIDE_OPTIONS,
  type DetectedSubjectKind,
  type LiveShootRecord,
  type ShootMode,
  type VideoFps,
} from '../utils/liveShootAdvisor';
import { formatAperture, formatShutter } from '../utils/optics';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  History,
  Sliders,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';

interface LiveShootViewProps {
  camera: SonyCameraSpec;
  onSimulateInLab: (scenarioId: ScenarioId, settingsPatch: Partial<CameraSettings>) => void;
  onNotify: (text: string, tone?: 'accent' | 'sage') => void;
}

const DEFAULT_FRAME: LiveFrameData = {
  t: 0,
  mean: 0.48,
  p02: 0.08,
  p98: 0.86,
  clipHigh: 0.01,
  clipLow: 0.02,
  hist: [0.04, 0.08, 0.14, 0.22, 0.35, 0.48, 0.62, 0.72, 0.64, 0.49, 0.36, 0.25, 0.17, 0.12, 0.07, 0.03],
  motion: 0.018,
  gyro: 0.08,
  width: 1080,
  height: 1920,
  recording: false,
  recordSeconds: 0,
  ev100: 11.2,
  iso: 125,
  exposureSeconds: 1 / 250,
  aperture: 1.78,
  kelvin: 5400,
  zoom: 1,
};

const EMPTY_VISION: LiveVisionData = {
  faces: [],
  humans: [],
  animals: [],
  labels: [],
};

interface DemoFeedPreset {
  id: string;
  label: string;
  ev100: number;
  kelvin: number;
  motion: number;
  clipHigh: number;
  vision: LiveVisionData;
  bgGradient: [string, string, string];
}

const DEMO_PRESETS: DemoFeedPreset[] = [
  {
    id: 'group-park',
    label: 'Group of 4 Outdoors',
    ev100: 12.1,
    kelvin: 5500,
    motion: 0.015,
    clipHigh: 0.02,
    vision: {
      faces: [
        { x: 0.14, y: 0.28, w: 0.13, h: 0.16 },
        { x: 0.34, y: 0.25, w: 0.13, h: 0.16 },
        { x: 0.54, y: 0.29, w: 0.13, h: 0.16 },
        { x: 0.74, y: 0.26, w: 0.13, h: 0.16 },
      ],
      humans: [],
      animals: [],
      labels: [{ id: 'outdoor', confidence: 0.88 }],
    },
    bgGradient: ['#2E4A3D', '#3D5E4C', '#1D2923'],
  },
  {
    id: 'indoor-portrait',
    label: 'Indoor Warm Portrait',
    ev100: 5.4,
    kelvin: 3100,
    motion: 0.022,
    clipHigh: 0.01,
    vision: {
      faces: [{ x: 0.41, y: 0.28, w: 0.18, h: 0.22 }],
      humans: [{ x: 0.32, y: 0.25, w: 0.36, h: 0.58 }],
      animals: [],
      labels: [{ id: 'indoor', confidence: 0.85 }],
    },
    bgGradient: ['#3E281C', '#5C3A24', '#1F140E'],
  },
  {
    id: 'wildlife-bird',
    label: 'Wildlife Bird in Park',
    ev100: 13.0,
    kelvin: 5400,
    motion: 0.055,
    clipHigh: 0.03,
    vision: {
      faces: [],
      humans: [],
      animals: [{ x: 0.42, y: 0.34, w: 0.2, h: 0.18, label: 'Bird', confidence: 0.94 }],
      labels: [{ id: 'bird', confidence: 0.91 }, { id: 'nature', confidence: 0.85 }],
    },
    bgGradient: ['#29443A', '#446854', '#1B2D25'],
  },
  {
    id: 'night-neon',
    label: 'Night Street & Neon',
    ev100: 2.6,
    kelvin: 4100,
    motion: 0.04,
    clipHigh: 0.06,
    vision: {
      faces: [],
      humans: [],
      animals: [],
      labels: [{ id: 'night', confidence: 0.92 }, { id: 'street', confidence: 0.78 }],
    },
    bgGradient: ['#14161F', '#252130', '#0D0E13'],
  },
  {
    id: 'waterfall-bright',
    label: 'Sunlit Waterfall',
    ev100: 13.8,
    kelvin: 5600,
    motion: 0.05,
    clipHigh: 0.08,
    vision: {
      faces: [],
      humans: [],
      animals: [],
      labels: [{ id: 'waterfall', confidence: 0.93 }, { id: 'water', confidence: 0.88 }],
    },
    bgGradient: ['#214247', '#35666A', '#132629'],
  },
];

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const LiveShootView: React.FC<LiveShootViewProps> = ({
  camera,
  onSimulateInLab,
  onNotify,
}) => {
  const nativeIOS = useMemo(() => isNativeIOS(), []);
  const [shootMode, setShootMode] = useState<ShootMode>('photo');
  const [videoFps, setVideoFps] = useState<VideoFps>(24);
  const [zoom, setZoom] = useState<number>(1);
  const [subjectOverride, setSubjectOverride] = useState<DetectedSubjectKind | 'auto'>('auto');
  const [frame, setFrame] = useState<LiveFrameData>(DEFAULT_FRAME);
  const [vision, setVision] = useState<LiveVisionData>(EMPTY_VISION);
  const [cameraSource, setCameraSource] = useState<'starting' | 'native' | 'webcam' | 'demo'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [demoPresetIdx, setDemoPresetIdx] = useState<number>(0);

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordElapsed, setRecordElapsed] = useState<number>(0);
  const [shutterFlash, setShutterFlash] = useState<boolean>(false);
  const [focusTap, setFocusTap] = useState<{ x: number; y: number; key: number } | null>(null);
  const [detailsExpanded, setDetailsExpanded] = useState<boolean>(true);
  const [showLogSheet, setShowLogSheet] = useState<boolean>(false);
  const [records, setRecords] = useState<LiveShootRecord[]>(() => loadLiveShootRecords());

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const analyzerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const prevLumaRef = useRef<Float32Array | null>(null);
  const webRecordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  const recommendation = useMemo(
    () => buildSonyRecommendation(frame, vision, camera, shootMode, videoFps, subjectOverride),
    [frame, vision, camera, shootMode, videoFps, subjectOverride]
  );

  // Persist recorded shots & video sessions
  useEffect(() => {
    saveLiveShootRecords(records);
  }, [records]);

  // Switch iOS status bar to light text over dark camera viewfinder
  useEffect(() => {
    void setStatusBarTheme('dark-bg');
    return () => {
      void setStatusBarTheme('light-bg');
    };
  }, []);

  // Native iOS AVFoundation + Vision camera lifecycle
  useEffect(() => {
    if (!nativeIOS) return;

    let cancelled = false;
    const handles: PluginListenerHandle[] = [];
    document.documentElement.classList.add('ios-camera-live');
    document.body.classList.add('ios-camera-live');

    (async () => {
      try {
        const h1 = await LiveShootNative.addListener('frame', (data) => {
          if (cancelled) return;
          setFrame(data);
          if (data.recording) {
            setRecordElapsed(data.recordSeconds);
          }
        });
        const h2 = await LiveShootNative.addListener('vision', (data) => {
          if (cancelled) return;
          setVision(data);
        });
        const h3 = await LiveShootNative.addListener('recordingError', (err) => {
          if (cancelled) return;
          setIsRecording(false);
          onNotify(err.message || 'Video recording interrupted', 'accent');
        });
        handles.push(h1, h2, h3);

        await LiveShootNative.start({ mode: 'photo' });
        if (!cancelled) {
          setCameraSource('native');
          setCameraError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(err instanceof Error ? err.message : 'Camera permission required');
          setCameraSource('demo');
        }
      }
    })();

    return () => {
      cancelled = true;
      document.documentElement.classList.remove('ios-camera-live');
      document.body.classList.remove('ios-camera-live');
      handles.forEach((h) => void h.remove());
      void LiveShootNative.stop();
    };
  }, [nativeIOS, onNotify]);

  // Web fallback: attempt real getUserMedia camera, fall back smoothly to interactive Demo Feed
  const startWebCamera = useCallback(async () => {
    if (nativeIOS) return;
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraSource('demo');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      mediaStreamRef.current = stream;
      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
        await videoElRef.current.play();
      }
      setCameraSource('webcam');
    } catch {
      // No webcam or denied — start clean interactive Live Field Demo Feed automatically
      setCameraSource('demo');
    }
  }, [nativeIOS]);

  useEffect(() => {
    if (nativeIOS) return;
    // Start in interactive Demo Feed on desktop unless user taps "Use Webcam"
    // (avoids blocking permissions prompt on desktop while allowing 1-tap webcam switch!)
    setCameraSource('demo');
    return () => {
      mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
      if (webRecordTimerRef.current) window.clearInterval(webRecordTimerRef.current);
    };
  }, [nativeIOS]);

  // Web Webcam pixel analyzer loop
  useEffect(() => {
    if (nativeIOS || cameraSource !== 'webcam') return;
    if (!analyzerCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 48;
      analyzerCanvasRef.current = c;
    }
    let timer = 0;
    const tick = () => {
      const vid = videoElRef.current;
      const c = analyzerCanvasRef.current;
      if (vid && c && vid.readyState >= 2) {
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(vid, 0, 0, 64, 48);
          const { data } = ctx.getImageData(0, 0, 64, 48);
          const n = 64 * 48;
          const luma = new Float32Array(n);
          const hist = new Array(16).fill(0);
          let sum = 0;
          let sumR = 0;
          let sumB = 0;
          let clipHigh = 0;
          let clipLow = 0;
          let diffSum = 0;

          for (let i = 0; i < n; i++) {
            const r = data[i * 4];
            const g = data[i * 4 + 1];
            const b = data[i * 4 + 2];
            const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            luma[i] = l;
            sum += l;
            sumR += r;
            sumB += b;
            hist[Math.min(15, Math.floor(l / 16))]++;
            if (Math.max(r, g, b) >= 250) clipHigh++;
            if (l <= 6) clipLow++;
            if (prevLumaRef.current) {
              diffSum += Math.abs(l - prevLumaRef.current[i]);
            }
          }
          prevLumaRef.current = luma;
          const mean = sum / n / 255;
          const ev100 = Number((2.2 + mean * 11.5).toFixed(1));
          const rbRatio = sumR / Math.max(1, sumB);
          const kelvin = Math.round(Math.max(2800, Math.min(8200, 5200 + (rbRatio - 1) * 2600)));

          setFrame({
            t: performance.now() / 1000,
            mean,
            p02: 0.08,
            p98: Math.min(1, mean + 0.42),
            clipHigh: clipHigh / n,
            clipLow: clipLow / n,
            hist: hist.map((v) => v / n),
            motion: diffSum / n / 255,
            gyro: 0.08,
            width: vid.videoWidth || 1280,
            height: vid.videoHeight || 720,
            recording: isRecording,
            recordSeconds: recordElapsed,
            ev100,
            iso: Math.round(Math.max(50, Math.min(3200, 100 * Math.pow(2, Math.max(0, 11 - ev100) * 0.55)))),
            exposureSeconds: ev100 > 10 ? 1 / 500 : ev100 > 6 ? 1 / 120 : 1 / 30,
            aperture: 1.78,
            kelvin,
            zoom,
          });
        }
      }
      timer = window.setTimeout(tick, 220);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [nativeIOS, cameraSource, isRecording, recordElapsed, zoom]);

  // Interactive Demo Feed live metering pulse (on desktop without webcam)
  useEffect(() => {
    if (nativeIOS || cameraSource !== 'demo') return;
    const preset = DEMO_PRESETS[demoPresetIdx];
    setVision(preset.vision);

    const update = () => {
      const t = performance.now() / 1000;
      const wobble = Math.sin(t * 1.4) * 0.15;
      const ev = Number((preset.ev100 + wobble).toFixed(1));
      const phoneShutter = ev > 12 ? 1 / 1000 : ev > 9 ? 1 / 250 : ev > 5 ? 1 / 60 : 1 / 20;
      const phoneIso = Math.round(
        Math.max(50, Math.min(6400, 100 * Math.pow(2, Math.log2((1.78 * 1.78) / phoneShutter) - ev)))
      );
      setFrame({
        ...DEFAULT_FRAME,
        t,
        ev100: ev,
        kelvin: preset.kelvin,
        motion: preset.motion + Math.abs(Math.sin(t * 2.1)) * 0.01,
        clipHigh: preset.clipHigh,
        iso: phoneIso,
        exposureSeconds: phoneShutter,
        aperture: 1.78,
        mean: Math.max(0.08, Math.min(0.88, (ev - 1) / 14)),
        recording: isRecording,
        recordSeconds: recordElapsed,
        zoom,
      });
    };
    update();
    const id = window.setInterval(update, 350);
    return () => window.clearInterval(id);
  }, [nativeIOS, cameraSource, demoPresetIdx, isRecording, recordElapsed, zoom]);

  const handleModeSwitch = async (next: ShootMode) => {
    if (isRecording) return;
    void hapticSelection();
    setShootMode(next);
    if (nativeIOS) {
      try {
        await LiveShootNative.setMode({ mode: next });
      } catch {
        // Ignore
      }
    }
  };

  const handleZoomChange = async (factor: number) => {
    void hapticSelection();
    setZoom(factor);
    if (nativeIOS) {
      try {
        await LiveShootNative.setZoom({ factor });
      } catch {
        // Ignore
      }
    }
  };

  const handleTapFocus = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    setFocusTap({ x, y, key: Date.now() });
    void hapticLight();
    if (nativeIOS) {
      void LiveShootNative.focusAt({ x, y });
    }
  };

  const createWebSnapshot = (): string | undefined => {
    if (cameraSource === 'webcam' && videoElRef.current) {
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 300;
      const g = c.getContext('2d');
      if (g) {
        g.drawImage(videoElRef.current, 0, 0, 480, 300);
        return c.toDataURL('image/jpeg', 0.78);
      }
    }
    return undefined;
  };

  const appendRecord = useCallback(
    (opts: {
      mode: ShootMode;
      savedToPhotos: boolean;
      thumbnail?: string;
      durationSec?: number;
      exifIso?: number;
      exifShutter?: number;
      exifAperture?: number;
    }) => {
      const rec: LiveShootRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        mode: opts.mode,
        videoFps: opts.mode === 'video' ? videoFps : undefined,
        durationSec: opts.durationSec,
        savedToPhotos: opts.savedToPhotos,
        thumbnail: opts.thumbnail,
        cameraId: camera.id,
        cameraName: camera.shortName,
        phoneReadings: {
          ev100: recommendation.measuredEV,
          iso: Math.round(opts.exifIso ?? frame.iso ?? 100),
          shutterSeconds: opts.exifShutter ?? frame.exposureSeconds ?? 1 / 120,
          aperture: opts.exifAperture ?? frame.aperture ?? 1.78,
          kelvin: recommendation.measuredKelvin,
          motion: frame.motion,
          gyro: frame.gyro,
        },
        recommendation,
      };
      setRecords((prev) => [rec, ...prev].slice(0, 20));
    },
    [camera.id, camera.shortName, frame, recommendation, videoFps]
  );

  const handleCaptureOrRecord = async () => {
    if (shootMode === 'photo') {
      void hapticMedium();
      setShutterFlash(true);
      setTimeout(() => setShutterFlash(false), 220);

      if (nativeIOS) {
        try {
          const res = await LiveShootNative.capturePhoto();
          void hapticSuccess();
          appendRecord({
            mode: 'photo',
            savedToPhotos: res.saved,
            thumbnail: res.thumbnail ? `data:image/jpeg;base64,${res.thumbnail}` : undefined,
            exifIso: res.exif?.iso,
            exifShutter: res.exif?.exposureSeconds,
            exifAperture: res.exif?.fNumber,
          });
          onNotify(
            res.saved
              ? `Photo saved to Photos + ${camera.shortName} specs logged!`
              : `Shot & ${camera.shortName} specs logged!`,
            'sage'
          );
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Capture failed', 'accent');
        }
      } else {
        appendRecord({
          mode: 'photo',
          savedToPhotos: false,
          thumbnail: createWebSnapshot(),
        });
        onNotify(`Logged live photo metering & ${camera.shortName} recommendations!`, 'sage');
      }
      return;
    }

    // VIDEO MODE: Toggle start/stop recording
    if (!isRecording) {
      void hapticMedium();
      setRecordElapsed(0);
      if (nativeIOS) {
        try {
          await LiveShootNative.startRecording();
          setIsRecording(true);
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Could not start recording', 'accent');
        }
      } else {
        setIsRecording(true);
        recordStartRef.current = performance.now();
        webRecordTimerRef.current = window.setInterval(() => {
          setRecordElapsed((performance.now() - recordStartRef.current) / 1000);
        }, 250);
      }
    } else {
      void hapticSuccess();
      if (nativeIOS) {
        try {
          const res = await LiveShootNative.stopRecording();
          setIsRecording(false);
          appendRecord({
            mode: 'video',
            savedToPhotos: res.saved,
            durationSec: res.duration,
            thumbnail: res.thumbnail ? `data:image/jpeg;base64,${res.thumbnail}` : undefined,
          });
          onNotify(
            res.saved
              ? `Video (${formatTimer(res.duration)}) saved + ${camera.shortName} cinema specs logged!`
              : `Video session logged for ${camera.shortName}!`,
            'sage'
          );
        } catch (err) {
          setIsRecording(false);
          onNotify(err instanceof Error ? err.message : 'Stop recording failed', 'accent');
        }
      } else {
        if (webRecordTimerRef.current) window.clearInterval(webRecordTimerRef.current);
        const dur = Math.max(1, (performance.now() - recordStartRef.current) / 1000);
        setIsRecording(false);
        appendRecord({
          mode: 'video',
          savedToPhotos: false,
          durationSec: dur,
          thumbnail: createWebSnapshot(),
        });
        onNotify(`Logged ${formatTimer(dur)} video metering & ${camera.shortName} specs!`, 'sage');
      }
    }
  };

  const activeDemo = DEMO_PRESETS[demoPresetIdx];

  return (
    <div className="space-y-3 pb-2">
      {/* Live Camera Viewfinder Stage (Native transparent iOS overlay OR Web Camera / Interactive Demo Feed) */}
      <div
        className={`relative rounded-[26px] overflow-hidden border border-[#2C2A27] shadow-[0_14px_40px_rgba(20,20,19,0.22)] ${
          nativeIOS
            ? 'bg-transparent min-h-[56vh]'
            : 'bg-[#141413] h-[390px] sm:h-[460px] lg:h-[480px]'
        }`}
      >
        {/* Background Feed (Web Only — on native iOS the real AVFoundation preview sits directly underneath!) */}
        {!nativeIOS && cameraSource === 'webcam' && (
          <video
            ref={videoElRef}
            playsInline
            muted
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-300"
            style={{ transform: `scale(${zoom})` }}
          />
        )}

        {!nativeIOS && cameraSource === 'demo' && (
          <div
            className="absolute inset-0 transition-all duration-500"
            style={{
              background: `radial-gradient(circle at 52% 36%, ${activeDemo.bgGradient[1]}, ${activeDemo.bgGradient[0]} 52%, ${activeDemo.bgGradient[2]} 100%)`,
              transform: `scale(${1 + (zoom - 1) * 0.3})`,
            }}
          >
            {/* Subtle optical framing grid */}
            <div className="absolute inset-0 opacity-20 pointer-events-none grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div key={idx} className="border border-white/25" />
              ))}
            </div>
            <div className="absolute inset-x-4 bottom-[148px] flex justify-center pointer-events-none">
              <div className="px-3 py-1 rounded-full bg-black/42 backdrop-blur-md border border-white/12 text-[10.5px] font-medium text-[#F5F4EF]/85 truncate max-w-full">
                Simulated Feed: {activeDemo.label} · Tap Use Webcam or install iOS IPA for live lens
              </div>
            </div>
          </div>
        )}

        {/* Interactive Tap-to-Focus Layer + Vision Bounding Boxes */}
        <div onClick={handleTapFocus} className="absolute inset-0 cursor-crosshair">
          {/* Vision Face / Human / Animal Detection Frames */}
          {vision.faces.map((b, i) => (
            <div
              key={`face-${i}`}
              className="absolute border-2 border-[#D97757] rounded-lg pointer-events-none transition-all duration-200"
              style={{
                left: `${b.x * 100}%`,
                top: `${b.y * 100}%`,
                width: `${b.w * 100}%`,
                height: `${b.h * 100}%`,
              }}
            >
              <span className="absolute -top-4 left-0 px-1.5 py-0.2 rounded bg-[#D97757] text-[#FAF9F5] text-[9px] font-mono-tech font-semibold whitespace-nowrap">
                FACE {i + 1}
              </span>
            </div>
          ))}

          {vision.animals.map((a, i) => (
            <div
              key={`animal-${i}`}
              className="absolute border-2 border-[#6BC094] rounded-lg pointer-events-none transition-all duration-200"
              style={{
                left: `${a.x * 100}%`,
                top: `${a.y * 100}%`,
                width: `${a.w * 100}%`,
                height: `${a.h * 100}%`,
              }}
            >
              <span className="absolute -top-4 left-0 px-1.5 py-0.2 rounded bg-[#3D7A5A] text-white text-[9px] font-mono-tech font-semibold uppercase">
                {a.label} {Math.round(a.confidence * 100)}%
              </span>
            </div>
          ))}

          {/* Tap-to-Focus Animated Reticle */}
          {focusTap && (
            <div
              key={focusTap.key}
              className="absolute w-14 h-14 -ml-7 -mt-7 rounded-xl border-2 border-[#D97757] pointer-events-none animate-focus-ring"
              style={{ left: `${focusTap.x * 100}%`, top: `${focusTap.y * 100}%` }}
            />
          )}
        </div>

        {/* Shutter Flash */}
        {shutterFlash && <div className="absolute inset-0 bg-[#FAF9F5] pointer-events-none animate-shutter-flash" />}

        {/* TOP HUD BAR: Live Subject Pill + Recording Timer + Webcam/Log Actions */}
        <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            {isRecording ? (
              <span className="px-2.5 py-1 rounded-full bg-[#B94A3E] text-white text-[11px] font-mono-tech font-bold flex items-center gap-1.5 shadow">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                REC {formatTimer(recordElapsed)}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-[#141413]/72 backdrop-blur-md border border-white/15 text-[#FAF9F5] text-[11px] font-semibold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#D97757]" />
                {recommendation.subject.label}
              </span>
            )}
            <span className="px-2 py-1 rounded-full bg-[#141413]/72 backdrop-blur-md border border-white/15 text-[#F5F4EF] text-[10.5px] font-mono-tech">
              EV {recommendation.measuredEV} · {recommendation.measuredKelvin}K
            </span>
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            {!nativeIOS && (
              <button
                type="button"
                onClick={() => {
                  if (cameraSource === 'webcam') {
                    mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
                    mediaStreamRef.current = null;
                    setCameraSource('demo');
                  } else {
                    void startWebCamera();
                  }
                }}
                className="px-2.5 py-1 rounded-full bg-[#141413]/72 hover:bg-[#141413]/90 backdrop-blur-md border border-white/15 text-[#FAF9F5] text-[11px] font-semibold cursor-pointer transition"
              >
                {cameraSource === 'webcam' ? 'Demo Feed' : 'Use Webcam'}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                void hapticLight();
                setShowLogSheet(true);
              }}
              className="px-2.5 py-1 rounded-full bg-[#141413]/72 hover:bg-[#141413]/90 backdrop-blur-md border border-white/15 text-[#FAF9F5] text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition"
            >
              <History className="w-3.5 h-3.5 text-[#D97757]" />
              Log ({records.length})
            </button>
          </div>
        </div>

        {/* Camera Permission Warning if needed */}
        {cameraError && (
          <div className="absolute top-14 left-3 right-3 px-3 py-2 rounded-xl bg-[#B94A3E]/90 text-white text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{cameraError}</span>
          </div>
        )}

        {/* BOTTOM VIEWFINDER CONTROLS: Zoom Pills, Photo/Video Segmented Switch & Tactile Shutter Button */}
        <div className="absolute bottom-3 left-3 right-3 flex flex-col gap-2.5">
          {/* Phone Live Sensor Readings Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-2xl bg-[#141413]/68 backdrop-blur-md border border-white/12 text-[10.5px] font-mono-tech text-[#E6E3DA]">
            <span className="truncate">
              Phone Meter:{' '}
              <strong className="text-white">{formatAperture(frame.aperture ?? 1.78)}</strong> ·{' '}
              <strong className="text-white">{formatShutter(frame.exposureSeconds ?? 1 / 120)}</strong> ·{' '}
              <strong className="text-white">ISO {Math.round(frame.iso ?? 100)}</strong>
            </span>
            <div className="flex items-center gap-1">
              {[1, 2, 3].map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => void handleZoomChange(z)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer ${
                    zoom === z
                      ? 'bg-[#D97757] text-white'
                      : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  {z}×
                </button>
              ))}
            </div>
          </div>

          {/* Shutter Row: Balanced 3-Column iPhone Controls (perfect circular shutter on every screen width!) */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-1">
            {/* Left: iOS Segmented Control Photo | Video */}
            <div className="justify-self-start flex items-center bg-[#141413]/80 backdrop-blur-md p-1 rounded-full border border-white/15">
              <button
                type="button"
                disabled={isRecording}
                onClick={() => void handleModeSwitch('photo')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                  shootMode === 'photo'
                    ? 'bg-[#FAF9F5] text-[#141413] shadow-xs'
                    : 'text-[#FAF9F5]/80 hover:text-white'
                }`}
              >
                <Camera className="w-3.5 h-3.5 shrink-0" />
                Photo
              </button>
              <button
                type="button"
                disabled={isRecording}
                onClick={() => void handleModeSwitch('video')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                  shootMode === 'video'
                    ? 'bg-[#D97757] text-white shadow-xs'
                    : 'text-[#FAF9F5]/80 hover:text-white'
                }`}
              >
                <Video className="w-3.5 h-3.5 shrink-0" />
                Video
              </button>
            </div>

            {/* Center: Perfect Circular Tactile iPhone Shutter / Record Button */}
            <button
              type="button"
              aria-label={shootMode === 'photo' ? 'Capture Photo & Log Sony Specs' : isRecording ? 'Stop Recording' : 'Start Video Recording'}
              onClick={() => void handleCaptureOrRecord()}
              className="w-16 h-16 shrink-0 aspect-square rounded-full border-[3.5px] border-[#FAF9F5] p-1 flex items-center justify-center active:scale-92 transition-transform cursor-pointer shadow-lg bg-black/25 backdrop-blur-xs"
            >
              {shootMode === 'photo' ? (
                <span className="w-full h-full rounded-full bg-[#FAF9F5] block transition-transform" />
              ) : isRecording ? (
                <span className="w-6 h-6 rounded-md bg-[#D97757] block transition-all" />
              ) : (
                <span className="w-full h-full rounded-full bg-[#D97757] block transition-all" />
              )}
            </button>

            {/* Right: Video FPS Toggle OR Compact Lab Shortcut */}
            <div className="justify-self-end">
              {shootMode === 'video' ? (
                <div className="flex items-center bg-[#141413]/80 backdrop-blur-md p-1 rounded-full border border-white/15">
                  {([24, 30, 60] as VideoFps[]).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => {
                        void hapticSelection();
                        setVideoFps(fps);
                      }}
                      className={`px-2 py-1 rounded-full text-[10.5px] font-mono-tech font-bold transition cursor-pointer ${
                        videoFps === fps
                          ? 'bg-[#D97757] text-white'
                          : 'text-[#FAF9F5]/75 hover:text-white'
                      }`}
                    >
                      {fps}p
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    void hapticLight();
                    onSimulateInLab(
                      recommendation.subject.suggestedScenarioId,
                      recommendationToLabSettings(recommendation)
                    );
                  }}
                  className="px-3 py-2 rounded-full bg-[#141413]/80 hover:bg-[#141413] backdrop-blur-md border border-white/15 text-[#FAF9F5] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#D97757] shrink-0" />
                  Lab
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Demo Scene Switcher Strip (only visible when using Demo Feed on desktop) */}
      {!nativeIOS && cameraSource === 'demo' && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          <span className="text-[11px] font-semibold text-[#6F6D66] shrink-0 mr-1">
            Simulate Live Feed:
          </span>
          {DEMO_PRESETS.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setDemoPresetIdx(idx);
                setSubjectOverride('auto');
              }}
              className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                demoPresetIdx === idx
                  ? 'bg-[#141413] text-[#FAF9F5]'
                  : 'bg-white text-[#5E5D59] border border-[#E6E3DA] hover:border-[#D97757]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      {/* Subject Override Strip (tap to override auto-detected subject anytime) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {SUBJECT_OVERRIDE_OPTIONS.map((opt) => {
          const active = subjectOverride === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                void hapticSelection();
                setSubjectOverride(opt.id);
              }}
              className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                active
                  ? 'bg-[#D97757] text-white shadow-xs'
                  : 'bg-white text-[#5E5D59] border border-[#E6E3DA] hover:border-[#D97757]/60'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* REAL-TIME SONY CAMERA RECOMMENDATION CARD (Claude Warm Editorial Aesthetic) */}
      <section className="bg-white rounded-[24px] border border-[#E6E3DA] shadow-[0_6px_24px_rgba(20,20,19,0.05)] overflow-hidden">
        <div className="px-4 py-3.5 bg-[#FAF9F5] border-b border-[#EAE7DF] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FDF3EE] border border-[#F2D5C8] text-[#D97757] flex items-center justify-center shrink-0">
              {shootMode === 'video' ? (
                <Clapperboard className="w-4 h-4" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#D97757]">
                Recommended For Your {camera.name} · {shootMode === 'video' ? `${videoFps}p Video` : 'Stills'}
              </div>
              <h2 className="font-serif-display text-base sm:text-lg font-semibold text-[#141413] leading-snug">
                {recommendation.proSummary}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDetailsExpanded((v) => !v)}
            className="px-2.5 py-1 rounded-full bg-white border border-[#E6E3DA] text-[11px] font-semibold text-[#5E5D59] flex items-center gap-1 cursor-pointer"
          >
            {detailsExpanded ? 'Compact' : 'Details'}
            {detailsExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Instant Dial Tiles */}
        <div className="p-4 space-y-3.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-tech">
            <div className="p-3 rounded-2xl bg-[#FDF3EE] border border-[#F2D5C8]">
              <div className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[#9A4E34]">
                Aperture
              </div>
              <div className="text-lg font-bold text-[#141413] mt-0.5">
                {formatAperture(recommendation.aperture)}
              </div>
              <div className="text-[10px] font-sans text-[#6F6D66] mt-0.5">
                {recommendation.focalLengthMm}mm ({recommendation.effectiveFocalMm}mm eq)
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#EEF6F1] border border-[#CBE3D4]">
              <div className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[#2D6146]">
                {shootMode === 'video' ? '180° Shutter' : 'Shutter'}
              </div>
              <div className="text-lg font-bold text-[#141413] mt-0.5">
                {formatShutter(recommendation.shutterSeconds)}
              </div>
              <div className="text-[10px] font-sans text-[#6F6D66] mt-0.5">
                {recommendation.ndFilterStops > 0
                  ? `ND${recommendation.ndFilterStops === 6 ? '64' : '8'} needed`
                  : recommendation.tripodRecommended
                  ? 'Tripod advised'
                  : recommendation.ibisRecommended
                  ? `IBIS ${camera.ibisStops}st ON`
                  : 'Handheld'}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#FAF9F5] border border-[#E6E3DA]">
              <div className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[#6F6D66]">
                ISO · WB
              </div>
              <div className="text-lg font-bold text-[#141413] mt-0.5">
                {recommendation.iso}
              </div>
              <div className="text-[10px] font-sans text-[#6F6D66] mt-0.5">
                WB {recommendation.whiteBalanceK}K · {recommendation.meteringMode}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#FAF9F5] border border-[#E6E3DA]">
              <div className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[#6F6D66]">
                Autofocus
              </div>
              <div className="text-base font-bold text-[#141413] mt-0.5 truncate">
                {recommendation.afMode} · {recommendation.afArea}
              </div>
              <div className="text-[10px] font-sans text-[#3D7A5A] font-semibold mt-0.5 truncate">
                {recommendation.subjectDetect !== 'Off'
                  ? `AI ${recommendation.subjectDetect}`
                  : recommendation.afMode === 'MF'
                  ? 'Focus Peaking → ∞'
                  : 'Standard Lock'}
              </div>
            </div>
          </div>

          {/* Expandable Delta Coaching Cards ("What To Change On Your Actual Camera") */}
          {detailsExpanded && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {recommendation.changesToMake.map((item, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-2xl border flex flex-col gap-1 ${
                      item.priority === 'warn'
                        ? 'bg-[#FDF6EC] border-[#EED9B7]'
                        : item.priority === 'sage'
                        ? 'bg-[#F2F8F4] border-[#D4E6DB]'
                        : 'bg-[#FDF7F4] border-[#F2DDD4]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-[#5E5D59]">
                        {item.dial}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-black/8 font-mono-tech text-[11px] font-bold text-[#141413]">
                        {item.value}
                      </span>
                    </div>
                    <p className="text-xs text-[#262624] leading-snug">{item.reason}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <span className="text-[#5E5D59]">
                  Profile: <strong className="text-[#141413]">{recommendation.pictureProfile}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void hapticLight();
                    onSimulateInLab(
                      recommendation.subject.suggestedScenarioId,
                      recommendationToLabSettings(recommendation)
                    );
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-[#141413] hover:bg-[#2C2A27] text-[#FAF9F5] font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition active:scale-96"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#D97757]" />
                  Open These Specs in Camera Lab
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* RECORDED LIVE SHOOT SESSION LOG BOTTOM SHEET */}
      {showLogSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Live Shoot Session Log"
          className="fixed inset-0 z-50 bg-[#141413]/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowLogSheet(false)}
        >
          <div
            className="bg-[#FAF9F5] w-full sm:max-w-xl max-h-[82vh] rounded-t-[28px] sm:rounded-[28px] border border-[#E6E3DA] shadow-2xl flex flex-col overflow-hidden animate-ios-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            {/* iOS Grabber Bar */}
            <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
              <div className="w-10 h-1 rounded-full bg-[#D1CEC5]" />
            </div>

            <div className="px-5 py-3 border-b border-[#E6E3DA] flex items-center justify-between">
              <div>
                <h3 className="font-serif-display text-lg font-semibold text-[#141413]">
                  Live Shoot Log
                </h3>
                <p className="text-xs text-[#6F6D66]">
                  Recorded phone metering + recommended Sony specs per shot
                </p>
              </div>
              <div className="flex items-center gap-2">
                {records.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRecords([])}
                    className="p-2 rounded-full hover:bg-[#F2E7E4] text-[#6F6D66] hover:text-[#B94A3E] cursor-pointer"
                    aria-label="Clear shoot log"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowLogSheet(false)}
                  aria-label="Close shoot log"
                  className="p-2 rounded-full bg-white border border-[#E6E3DA] text-[#141413] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              {records.length === 0 ? (
                <div className="text-center py-10 text-sm text-[#6F6D66]">
                  Tap the shutter or record button in Live Shoot to log your real-world scene settings and Sony recommendations here.
                </div>
              ) : (
                records.map((rec) => (
                  <div
                    key={rec.id}
                    className="bg-white rounded-2xl border border-[#E6E3DA] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {rec.thumbnail ? (
                          <img
                            src={rec.thumbnail}
                            alt={rec.recommendation.subject.label}
                            className="w-14 h-14 rounded-xl object-cover border border-[#E6E3DA] shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-xl bg-[#FDF3EE] border border-[#F2D5C8] flex items-center justify-center shrink-0 text-[#D97757]">
                            {rec.mode === 'video' ? <Video className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-full bg-[#141413] text-[#FAF9F5] text-[10px] font-bold uppercase">
                              {rec.mode === 'video'
                                ? `Video ${rec.videoFps ?? 24}p · ${formatTimer(rec.durationSec ?? 0)}`
                                : 'Photo'}
                            </span>
                            <span className="text-xs font-bold text-[#141413] truncate">
                              {rec.recommendation.subject.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#6F6D66] mt-0.5">
                            {rec.timestamp}
                            {rec.savedToPhotos && (
                              <span className="ml-2 inline-flex items-center gap-0.5 text-[#3D7A5A] font-semibold">
                                <CheckCircle2 className="w-3 h-3" /> Saved to Photos
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setShowLogSheet(false);
                          onSimulateInLab(
                            rec.recommendation.subject.suggestedScenarioId,
                            recommendationToLabSettings(rec.recommendation)
                          );
                        }}
                        className="px-2.5 py-1.5 rounded-full bg-[#FDF3EE] text-[#B85636] text-[11px] font-semibold shrink-0 cursor-pointer hover:bg-[#F7E3D9]"
                      >
                        Load in Lab
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono-tech">
                      <div className="px-2.5 py-1.5 rounded-xl bg-[#FAF9F5] border border-[#EAE7DF] text-[#5E5D59]">
                        Phone: {formatAperture(rec.phoneReadings.aperture)} ·{' '}
                        {formatShutter(rec.phoneReadings.shutterSeconds)} · ISO {rec.phoneReadings.iso} · EV {rec.phoneReadings.ev100}
                      </div>
                      <div className="px-2.5 py-1.5 rounded-xl bg-[#EEF6F1] border border-[#D4E6DB] text-[#24533B] font-semibold">
                        {rec.cameraName}: {formatAperture(rec.recommendation.aperture)} ·{' '}
                        {formatShutter(rec.recommendation.shutterSeconds)} · ISO {rec.recommendation.iso}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
