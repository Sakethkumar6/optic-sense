import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PluginListenerHandle } from '@capacitor/core';
import type { SonyCameraSpec } from '../types/camera';
import type { UserGear } from '../types/gear';
import {
  hapticLight,
  hapticMedium,
  hapticSelection,
  hapticSuccess,
  isNativeIOS,
  LiveShootNative,
  type LiveFrameData,
  type LiveVisionData,
} from '../native/liveShootBridge';
import {
  applyFeedbackToLearningModel,
  fuseProbesAndSolve,
  inferSceneMix,
  planAdaptiveProbeSequence,
  recordSelfLearningObservation,
  SCENE_DIMENSION_META,
  type FeedbackKind,
  type HistoryRecord,
  type MultiShotRecommendation,
  type OpticalProbeSample,
  type SelfLearningModelState,
  type ShootMode,
  type VideoFps,
} from '../utils/selfLearningOpticalModel';
import { LiquidGlassSegmented } from './LiquidGlassSegmented';
import {
  AlertCircle,
  Brain,
  Camera,
  Check,
  History,
  ImagePlus,
  Layers,
  ShieldCheck,
  Sparkles,
  Video,
} from 'lucide-react';

interface LiveShootViewProps {
  camera: SonyCameraSpec;
  gear: UserGear;
  learningModel: SelfLearningModelState;
  onModelUpdated: (next: SelfLearningModelState) => void;
  onRecordCreated: (record: HistoryRecord) => void;
  onRecordFeedbackApplied: (recordId: string, feedback: FeedbackKind) => void;
  onOpenHistory: () => void;
  onOpenBrain: () => void;
  onNotify: (text: string, tone?: 'coral' | 'emerald' | 'indigo') => void;
}

interface CaptureProgress {
  current: number;
  total: number;
  zoom: number;
  eqFocalMm: number;
  purpose: string;
}

const FEEDBACK_OPTIONS: { kind: FeedbackKind; label: string }[] = [
  { kind: 'perfect', label: 'Perfect' },
  { kind: 'brighter', label: '+Brighter' },
  { kind: 'darker', label: '−Darker' },
  { kind: 'more-blur', label: '+Bokeh' },
  { kind: 'more-sharp', label: '+Sharper' },
  { kind: 'faster-shutter', label: 'Faster' },
];

const STEP_CARD_STYLES: Record<
  'coral' | 'emerald' | 'indigo' | 'teal' | 'amber',
  { bg: string; label: string; border: string }
> = {
  coral: {
    bg: 'from-[#FFE6DC]/95 to-[#FFF3EE]/85',
    label: 'text-[#A33D1E]',
    border: 'border-[#F5BFA9]',
  },
  emerald: {
    bg: 'from-[#DCF6EC]/95 to-[#EFFBF6]/85',
    label: 'text-[#156E4C]',
    border: 'border-[#9EDEC6]',
  },
  indigo: {
    bg: 'from-[#EAE4FF]/95 to-[#F5F2FF]/85',
    label: 'text-[#473399]',
    border: 'border-[#C4B5F7]',
  },
  teal: {
    bg: 'from-[#DAF3F5]/95 to-[#EEFAFB]/85',
    label: 'text-[#0E6B6B]',
    border: 'border-[#9ADAE0]',
  },
  amber: {
    bg: 'from-[#FFF0D1]/95 to-[#FFF9EB]/85',
    label: 'text-[#9C5C08]',
    border: 'border-[#F0CF8E]',
  },
};

const NEUTRAL_FRAME: LiveFrameData = {
  t: 0,
  mean: 0.45,
  p02: 0.08,
  p98: 0.84,
  clipHigh: 0.01,
  clipLow: 0.02,
  greenRatio: 0.14,
  blueCyanRatio: 0.16,
  warmRatio: 0.14,
  topSkyLuma: 0.5,
  bottomLuma: 0.4,
  edgeEnergy: 0.25,
  hist: new Array(16).fill(1 / 16),
  motion: 0.012,
  gyro: 0.08,
  width: 1280,
  height: 720,
  recording: false,
  recordSeconds: 0,
  ev100: 9.5,
  iso: 160,
  exposureSeconds: 1 / 125,
  aperture: 1.78,
  kelvin: 5200,
  zoom: 1,
  eqFocalMm: 24,
  lensPosition: 0.5,
};

const EMPTY_VISION: LiveVisionData = {
  faces: [],
  humans: [],
  animals: [],
  labels: [],
};

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Pure ephemeral RAM pixel telemetry extractor:
 * Reads a 64x48 spectral sample from an HTMLVideoElement or HTMLImageElement,
 * extracts EV100 / Kelvin / foliage / water / sky / warm / skin-tone / motion / edge metrics,
 * and NEVER creates or stores any JPEG or image copy!
 */
function analyzePixelSourceInRam(
  source: HTMLVideoElement | HTMLImageElement,
  srcWidth: number,
  srcHeight: number,
  zoom: number,
  prevLuma: Float32Array | null,
  recording: boolean,
  recordSeconds: number
): { frame: LiveFrameData; vision: LiveVisionData; luma: Float32Array } {
  const cropScale = Math.max(1, zoom);
  const sw = srcWidth / cropScale;
  const sh = srcHeight / cropScale;
  const sx = (srcWidth - sw) / 2;
  const sy = (srcHeight - sh) / 2;

  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 48;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const n = 64 * 48;
  const luma = new Float32Array(n);
  const hist = new Array(16).fill(0);

  let sum = 0;
  let sumR = 0;
  let sumB = 0;
  let greenPx = 0;
  let blueCyanPx = 0;
  let warmPx = 0;
  let skinPx = 0;
  let topSum = 0;
  let topCount = 0;
  let botSum = 0;
  let botCount = 0;
  let clipHigh = 0;
  let clipLow = 0;
  let diffSum = 0;
  let edgeSum = 0;

  if (ctx) {
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, 64, 48);
    const { data } = ctx.getImageData(0, 0, 64, 48);

    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 64; x++) {
        const i = y * 64 + x;
        const r = data[i * 4];
        const g = data[i * 4 + 1];
        const b = data[i * 4 + 2];
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        luma[i] = l;
        sum += l;
        sumR += r;
        sumB += b;
        hist[Math.min(15, Math.floor(l / 16))]++;
        if (Math.max(r, g, b) >= 248) clipHigh++;
        if (l <= 10) clipLow++;
        if (g > r * 1.07 && g > b * 1.06 && g > 38) greenPx++;
        if (b > r * 1.1 && b + g > r * 2.02 && b > 42) blueCyanPx++;
        if (r > b * 1.24 && r > 58) warmPx++;
        // Broad skin-tone spectral cue for web fallback when native Apple Vision isn't available
        if (r > 90 && g > 42 && b > 24 && r > g && g > b && r - b > 18 && r - g < 105) {
          skinPx++;
        }
        if (y < 16) {
          topSum += l;
          topCount++;
        } else if (y >= 32) {
          botSum += l;
          botCount++;
        }
        if (x > 0) edgeSum += Math.abs(l - luma[i - 1]);
        if (prevLuma && prevLuma.length === n) {
          diffSum += Math.abs(l - prevLuma[i]);
        }
      }
    }
    // Immediately clear ephemeral pixel canvas
    ctx.clearRect(0, 0, 64, 48);
  }
  c.width = 0;
  c.height = 0;

  let cumulative = 0;
  let p02 = 0;
  let p98 = 15;
  let foundLow = false;
  for (let bin = 0; bin < 16; bin++) {
    cumulative += hist[bin];
    if (!foundLow && cumulative >= n * 0.02) {
      p02 = bin;
      foundLow = true;
    }
    if (cumulative >= n * 0.98) {
      p98 = bin;
      break;
    }
  }

  const mean = sum / n / 255;
  const ev100 = Number((1.4 + mean * 12.6).toFixed(1));
  const rbRatio = sumR / Math.max(1, sumB);
  const kelvin = Math.round(Math.max(2600, Math.min(8400, 5200 + (rbRatio - 1) * 2500)));
  const skinRatio = skinPx / n;

  // Lightweight spectral semantic cues on web (native iOS uses full Apple Vision CNN!)
  const inferredLabels: LiveVisionData['labels'] = [];
  if (skinRatio > 0.09) inferredLabels.push({ id: 'people', confidence: Math.min(0.92, skinRatio * 4.5) });
  if (greenPx / n > 0.22) inferredLabels.push({ id: 'nature', confidence: Math.min(0.92, (greenPx / n) * 2.4) });
  if (blueCyanPx / n > 0.22) inferredLabels.push({ id: 'water', confidence: Math.min(0.9, (blueCyanPx / n) * 2.2) });
  if (ev100 < 5.0) inferredLabels.push({ id: 'night', confidence: Math.min(0.94, (5.5 - ev100) / 4.5) });

  const frame: LiveFrameData = {
    t: performance.now() / 1000,
    mean,
    p02: p02 / 15,
    p98: p98 / 15,
    clipHigh: clipHigh / n,
    clipLow: clipLow / n,
    greenRatio: greenPx / n,
    blueCyanRatio: blueCyanPx / n,
    warmRatio: warmPx / n,
    topSkyLuma: topSum / Math.max(1, topCount) / 255,
    bottomLuma: botSum / Math.max(1, botCount) / 255,
    edgeEnergy: Math.min(1, edgeSum / n / 46),
    hist: hist.map((v) => v / n),
    motion: diffSum / n / 255,
    gyro: 0.09,
    width: srcWidth,
    height: srcHeight,
    recording,
    recordSeconds,
    ev100,
    iso: Math.round(Math.max(50, Math.min(6400, 100 * Math.pow(2, Math.max(0, 11 - ev100) * 0.55)))),
    exposureSeconds: ev100 > 10 ? 1 / 500 : ev100 > 6 ? 1 / 120 : 1 / 30,
    aperture: 1.78,
    kelvin,
    zoom,
    eqFocalMm: Math.round(24 * zoom),
    lensPosition: Number(Math.min(0.95, Math.max(0.15, 0.35 + zoom * 0.16)).toFixed(2)),
  };

  return {
    frame,
    vision: { faces: [], humans: [], animals: [], labels: inferredLabels },
    luma,
  };
}

export const LiveShootView: React.FC<LiveShootViewProps> = ({
  camera,
  gear,
  learningModel,
  onModelUpdated,
  onRecordCreated,
  onRecordFeedbackApplied,
  onOpenHistory,
  onOpenBrain,
  onNotify,
}) => {
  const nativeIOS = useMemo(() => isNativeIOS(), []);
  const [shootMode, setShootMode] = useState<ShootMode>('photo');
  const [videoFps, setVideoFps] = useState<VideoFps>(24);
  const [zoom, setZoom] = useState<number>(1);
  const [deviceZoomRange, setDeviceZoomRange] = useState<{ min: number; max: number }>({
    min: nativeIOS ? 0.5 : 1.0,
    max: 3.0,
  });
  const [frame, setFrame] = useState<LiveFrameData>(NEUTRAL_FRAME);
  const [vision, setVision] = useState<LiveVisionData>(EMPTY_VISION);
  const [cameraSource, setCameraSource] = useState<'starting' | 'native' | 'webcam' | 'unavailable'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordElapsed, setRecordElapsed] = useState<number>(0);
  const [shutterFlash, setShutterFlash] = useState<boolean>(false);
  const [focusTap, setFocusTap] = useState<{ x: number; y: number; key: number } | null>(null);

  // Ephemeral Multi-Shot Assessment State (ZERO photos stored!)
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [captureProgress, setCaptureProgress] = useState<CaptureProgress | null>(null);
  const [capturedSession, setCapturedSession] = useState<{
    recordId: string;
    probes: OpticalProbeSample[];
    recommendation: MultiShotRecommendation;
    feedbackApplied?: FeedbackKind;
  } | null>(null);

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const prevLumaRef = useRef<Float32Array | null>(null);
  const webRecordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  const livePlan = useMemo(
    () =>
      planAdaptiveProbeSequence(
        frame,
        vision,
        learningModel,
        deviceZoomRange.min,
        deviceZoomRange.max
      ),
    [frame, vision, learningModel, deviceZoomRange.min, deviceZoomRange.max]
  );

  const livePreviewRecommendation = useMemo(() => {
    const singleProbe: OpticalProbeSample = {
      index: 0,
      zoom,
      eqFocalMm: frame.eqFocalMm ?? Math.round(24 * zoom),
      purpose: 'Live optical sensor reading',
      frame,
      vision,
      sceneMix: livePlan.initialMix,
    };
    return fuseProbesAndSolve([singleProbe], camera, shootMode, videoFps, learningModel, gear);
  }, [frame, vision, zoom, livePlan.initialMix, camera, shootMode, videoFps, learningModel, gear]);

  const displayedRecommendation = useMemo(() => {
    if (capturedSession && capturedSession.probes.length > 0) {
      return fuseProbesAndSolve(
        capturedSession.probes,
        camera,
        shootMode,
        videoFps,
        learningModel,
        gear
      );
    }
    return livePreviewRecommendation;
  }, [capturedSession, camera, shootMode, videoFps, learningModel, gear, livePreviewRecommendation]);

  // Native iOS AVFoundation + Vision lifecycle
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
          if (data.recording) setRecordElapsed(data.recordSeconds);
        });
        const h2 = await LiveShootNative.addListener('vision', (data) => {
          if (cancelled) return;
          setVision(data);
        });
        const h3 = await LiveShootNative.addListener('recordingError', (err) => {
          if (cancelled) return;
          setIsRecording(false);
          onNotify(err.message || 'Video recording interrupted', 'coral');
        });
        handles.push(h1, h2, h3);

        const info = await LiveShootNative.start({ mode: 'photo' });
        if (!cancelled) {
          setDeviceZoomRange({
            min: typeof info.minZoom === 'number' ? info.minZoom : 0.5,
            max: typeof info.maxZoom === 'number' ? Math.min(6, info.maxZoom) : 3.0,
          });
          setCameraSource('native');
          setCameraError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(err instanceof Error ? err.message : 'Camera permission required');
          setCameraSource('unavailable');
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

  // Real Web Camera auto-start (no simulated demo scenes!)
  const startWebCamera = useCallback(async () => {
    if (nativeIOS) return;
    setCameraError(null);
    setCameraSource('starting');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraSource('unavailable');
      setCameraError('No live camera detected in this browser. Pick 1–5 real photos below to assess ephemerally.');
      return;
    }
    try {
      mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      mediaStreamRef.current = stream;
      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
        await videoElRef.current.play();
      }
      setDeviceZoomRange({ min: 1.0, max: 3.0 });
      setCameraSource('webcam');
      setCameraError(null);
    } catch {
      setCameraSource('unavailable');
      setCameraError('Camera access unavailable or denied. Enable camera access or assess real photos directly.');
    }
  }, [nativeIOS]);

  useEffect(() => {
    if (nativeIOS) return;
    void startWebCamera();
    return () => {
      mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
      if (webRecordTimerRef.current) window.clearInterval(webRecordTimerRef.current);
    };
  }, [nativeIOS, startWebCamera]);

  // Live Web Camera ephemeral RAM pixel analysis loop
  useEffect(() => {
    if (nativeIOS || cameraSource !== 'webcam') return;
    let timer = 0;
    const tick = () => {
      const vid = videoElRef.current;
      if (vid && vid.readyState >= 2 && !isAnalyzing) {
        const sampled = analyzePixelSourceInRam(
          vid,
          vid.videoWidth || 1280,
          vid.videoHeight || 720,
          zoom,
          prevLumaRef.current,
          isRecording,
          recordElapsed
        );
        prevLumaRef.current = sampled.luma;
        setFrame(sampled.frame);
        setVision(sampled.vision);
      }
      timer = window.setTimeout(tick, 240);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [nativeIOS, cameraSource, isRecording, recordElapsed, zoom, isAnalyzing]);

  const handleModeSwitch = async (next: ShootMode) => {
    if (isRecording || isAnalyzing) return;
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
    if (isAnalyzing) return;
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
    if (cameraSource !== 'native' && cameraSource !== 'webcam') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    setFocusTap({ x, y, key: Date.now() });
    void hapticLight();
    if (nativeIOS) {
      void LiveShootNative.focusAt({ x, y });
    }
  };

  /** Finalizes fused multi-shot session: updates 12D self-learning model + saves telemetry-only History (ZERO photos retained!) */
  const finalizeEphemeralProbes = useCallback(
    (
      capturedProbes: OpticalProbeSample[],
      activeMode: ShootMode,
      durationSec?: number
    ): HistoryRecord => {
      const fusedRec = fuseProbesAndSolve(
        capturedProbes,
        camera,
        activeMode,
        videoFps,
        learningModel,
        gear
      );

      const nextModel = recordSelfLearningObservation(learningModel, fusedRec, camera.id);
      onModelUpdated(nextModel);

      const recordId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const refProbe = capturedProbes[Math.min(1, capturedProbes.length - 1)] ?? capturedProbes[0];
      const historyRec: HistoryRecord = {
        id: recordId,
        createdAtMs: Date.now(),
        mode: activeMode,
        videoFps: activeMode === 'video' ? videoFps : undefined,
        durationSec,
        savedToPhotos: false,
        thumbnail: undefined, // Privacy guarantee: NEVER store captured photos
        cameraId: camera.id,
        cameraName: camera.shortName,
        probeCount: capturedProbes.length,
        zoomsUsed: capturedProbes.map((p) => p.zoom),
        phoneReadings: {
          ev100: fusedRec.measuredEV,
          iso: Math.round(refProbe?.frame.iso ?? frame.iso ?? 100),
          shutterSeconds: refProbe?.frame.exposureSeconds ?? frame.exposureSeconds ?? 1 / 120,
          aperture: refProbe?.frame.aperture ?? frame.aperture ?? 1.78,
          kelvin: fusedRec.measuredKelvin,
        },
        recommendation: fusedRec,
      };

      onRecordCreated(historyRec);
      setCapturedSession({
        recordId,
        probes: capturedProbes,
        recommendation: fusedRec,
      });

      void hapticSuccess();
      onNotify(
        `Assessed ${capturedProbes.length} ephemeral probe${capturedProbes.length > 1 ? 's' : ''} & discarded images → ${fusedRec.headline}`,
        'emerald'
      );
      return historyRec;
    },
    [camera, gear, videoFps, learningModel, frame, onModelUpdated, onRecordCreated, onNotify]
  );

  /**
   * Executes real Multi-Shot, Multi-Zoom Optical Probe Sequence from live camera hardware.
   * All captured probe frames are assessed strictly in RAM and discarded immediately!
   */
  const executeMultiShotAnalysis = useCallback(
    async (opts?: { modeOverride?: ShootMode; durationSec?: number }) => {
      if (isAnalyzing) return null;
      if (cameraSource !== 'native' && cameraSource !== 'webcam') {
        fileInputRef.current?.click();
        return null;
      }

      const activeMode = opts?.modeOverride ?? shootMode;
      const plan = planAdaptiveProbeSequence(
        frame,
        vision,
        learningModel,
        deviceZoomRange.min,
        deviceZoomRange.max
      );

      setIsAnalyzing(true);
      const capturedProbes: OpticalProbeSample[] = [];

      try {
        for (let i = 0; i < plan.steps.length; i++) {
          const step = plan.steps[i];
          setCaptureProgress({
            current: i + 1,
            total: plan.steps.length,
            zoom: step.zoom,
            eqFocalMm: step.eqFocalMm,
            purpose: step.purpose,
          });
          setZoom(step.zoom);
          void hapticLight();
          setShutterFlash(true);
          window.setTimeout(() => setShutterFlash(false), 150);

          if (nativeIOS) {
            const res = await LiveShootNative.captureProbe({ zoom: step.zoom });
            const probeMix = inferSceneMix(res.frame, res.vision, learningModel);
            capturedProbes.push({
              index: i,
              zoom: step.zoom,
              eqFocalMm: res.frame.eqFocalMm ?? step.eqFocalMm,
              purpose: step.purpose,
              frame: res.frame,
              vision: res.vision,
              sceneMix: probeMix,
            });
          } else if (cameraSource === 'webcam' && videoElRef.current) {
            await sleep(220);
            const vid = videoElRef.current;
            const sampled = analyzePixelSourceInRam(
              vid,
              vid.videoWidth || 1280,
              vid.videoHeight || 720,
              step.zoom,
              prevLumaRef.current,
              isRecording,
              recordElapsed
            );
            prevLumaRef.current = sampled.luma;
            const probeMix = inferSceneMix(sampled.frame, sampled.vision, learningModel);
            capturedProbes.push({
              index: i,
              zoom: step.zoom,
              eqFocalMm: step.eqFocalMm,
              purpose: step.purpose,
              frame: sampled.frame,
              vision: sampled.vision,
              sceneMix: probeMix,
            });
          }
        }

        setZoom(1.0);
        if (nativeIOS) {
          try {
            await LiveShootNative.setZoom({ factor: 1.0 });
          } catch {
            // Ignore zoom reset error
          }
        }

        return finalizeEphemeralProbes(capturedProbes, activeMode, opts?.durationSec);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Multi-shot analysis interrupted', 'coral');
        return null;
      } finally {
        setIsAnalyzing(false);
        setCaptureProgress(null);
      }
    },
    [
      isAnalyzing,
      cameraSource,
      shootMode,
      frame,
      vision,
      learningModel,
      deviceZoomRange.min,
      deviceZoomRange.max,
      nativeIOS,
      isRecording,
      recordElapsed,
      finalizeEphemeralProbes,
      onNotify,
    ]
  );

  /**
   * Ephemeral Real Photo File Assessment (for browsers/desktops without a live camera):
   * Decodes user-selected photos purely in RAM across multi-zoom crops, computes real optical telemetry,
   * immediately revokes object URLs, and retains ZERO image data!
   */
  const handleAssessSelectedPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 5);
    e.target.value = '';
    if (files.length === 0 || isAnalyzing) return;

    setIsAnalyzing(true);
    const probes: OpticalProbeSample[] = [];
    let localPrevLuma: Float32Array | null = null;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const url = URL.createObjectURL(file);
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error(`Could not decode ${file.name}`));
            el.src = url;
          });

          // If user picked 1 photo, sweep 3 virtual optical zoom probes (1x, 2x, 3x) over it; otherwise assess each photo!
          const zoomsForThisImage = files.length === 1 ? [1.0, 2.0, 3.0] : [1.0];
          for (const z of zoomsForThisImage) {
            const eqMm = Math.round(24 * z);
            setCaptureProgress({
              current: probes.length + 1,
              total: files.length === 1 ? 3 : files.length,
              zoom: z,
              eqFocalMm: eqMm,
              purpose: files.length === 1 ? `RAM spectral crop at ${eqMm}mm` : `RAM optical assessment #${i + 1}`,
            });
            const sampled = analyzePixelSourceInRam(
              img,
              img.naturalWidth || 1200,
              img.naturalHeight || 800,
              z,
              localPrevLuma,
              false,
              0
            );
            localPrevLuma = sampled.luma;
            const probeMix = inferSceneMix(sampled.frame, sampled.vision, learningModel);
            probes.push({
              index: probes.length,
              zoom: z,
              eqFocalMm: eqMm,
              purpose: files.length === 1 ? `Multi-zoom crop (${eqMm}mm)` : `Scene sample #${i + 1}`,
              frame: sampled.frame,
              vision: sampled.vision,
              sceneMix: probeMix,
            });
            setFrame(sampled.frame);
            setVision(sampled.vision);
          }
        } finally {
          // Immediately release temporary object URL from RAM
          URL.revokeObjectURL(url);
        }
      }

      if (probes.length > 0) {
        finalizeEphemeralProbes(probes, shootMode);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Photo assessment failed', 'coral');
    } finally {
      setIsAnalyzing(false);
      setCaptureProgress(null);
    }
  };

  const handlePrimaryShutter = async () => {
    if (isAnalyzing) return;
    if (cameraSource !== 'native' && cameraSource !== 'webcam') {
      fileInputRef.current?.click();
      return;
    }
    if (shootMode === 'photo') {
      void hapticMedium();
      await executeMultiShotAnalysis({ modeOverride: 'photo' });
      return;
    }

    // Video Mode: Start / Stop Real Calibration Recording
    if (!isRecording) {
      void hapticMedium();
      setRecordElapsed(0);
      if (nativeIOS) {
        try {
          await LiveShootNative.startRecording();
          setIsRecording(true);
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Could not start video metering', 'coral');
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
          await executeMultiShotAnalysis({
            modeOverride: 'video',
            durationSec: res.duration,
          });
        } catch (err) {
          setIsRecording(false);
          onNotify(err instanceof Error ? err.message : 'Stop recording failed', 'coral');
        }
      } else {
        if (webRecordTimerRef.current) window.clearInterval(webRecordTimerRef.current);
        const dur = Math.max(1, (performance.now() - recordStartRef.current) / 1000);
        setIsRecording(false);
        await executeMultiShotAnalysis({
          modeOverride: 'video',
          durationSec: dur,
        });
      }
    }
  };

  const handleInlineFeedback = (kind: FeedbackKind) => {
    void hapticSelection();
    const updatedModel = applyFeedbackToLearningModel(
      learningModel,
      displayedRecommendation,
      camera.id,
      kind
    );
    onModelUpdated(updatedModel);

    if (capturedSession) {
      onRecordFeedbackApplied(capturedSession.recordId, kind);
      const reSolved = fuseProbesAndSolve(
        capturedSession.probes,
        camera,
        shootMode,
        videoFps,
        updatedModel,
        gear
      );
      setCapturedSession({
        ...capturedSession,
        recommendation: reSolved,
        feedbackApplied: kind,
      });
    }

    onNotify(`Model evolved (${kind}) — weights updated & future shoots personalized!`, 'indigo');
  };

  const zoomPills = deviceZoomRange.min <= 0.65 ? [0.5, 1, 2, 3] : [1, 2, 3];
  const hasLiveFeed = cameraSource === 'native' || cameraSource === 'webcam';

  return (
    <div className="space-y-4 pb-2">
      {/* Hidden ephemeral photo input (strictly RAM-assessed, zero storage) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => void handleAssessSelectedPhotos(e)}
        className="hidden"
      />

      {/* ==================================================================== */}
      {/* 1. LIVE CAMERA VIEWFINDER (REAL SENSOR ONLY — NO HARDCODED SCENES)   */}
      {/* ==================================================================== */}
      <div
        className={`relative rounded-[30px] overflow-hidden border border-white/20 shadow-[0_18px_48px_rgba(0,0,0,0.4)] ${
          nativeIOS
            ? 'bg-transparent min-h-[56vh]'
            : 'bg-[#09090D] h-[410px] sm:h-[470px] lg:h-[490px]'
        }`}
      >
        {/* Real Web Camera Stream */}
        {!nativeIOS && (
          <video
            ref={videoElRef}
            playsInline
            muted
            className={`absolute inset-0 w-full h-full object-cover transition-transform duration-300 ${
              cameraSource === 'webcam' ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
            style={{ transform: `scale(${Math.max(1, zoom)})` }}
          />
        )}

        {/* Clean Real-Input Fallback when no camera hardware/permission is active */}
        {!nativeIOS && !hasLiveFeed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#13121C] via-[#0B0B11] to-[#050508]">
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#E56A43] via-[#D04868] to-[#5B46B3] text-white flex items-center justify-center shadow-lg mb-3">
              <Camera strokeWidth={1.85} className="w-7 h-7" />
            </div>
            <h2 className="font-serif-display text-xl font-semibold text-white">
              {cameraSource === 'starting' ? 'Connecting to camera sensor…' : 'Live camera sensor ready'}
            </h2>
            <p className="text-xs sm:text-sm text-white/70 max-w-md mt-1 leading-relaxed">
              {cameraError ??
                'Point your camera at any real scene — OpticSense automatically detects lighting, subjects, and depth in RAM and discards frames immediately.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4 z-30">
              <button
                type="button"
                onClick={() => void startWebCamera()}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-[#E56A43] to-[#5B46B3] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ios-press shadow-md"
              >
                <Camera strokeWidth={1.9} className="w-3.5 h-3.5" />
                Enable Camera
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-full bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ios-press"
              >
                <ImagePlus strokeWidth={1.9} className="w-3.5 h-3.5 text-[#43C292]" />
                Assess Real Photos
              </button>
            </div>
          </div>
        )}

        {/* Chromatic Prism Scan Beam during Multi-Shot Capture */}
        {isAnalyzing && (
          <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden">
            <div
              className="w-full h-24 animate-prism-scan"
              style={{
                background:
                  'linear-gradient(180deg, transparent 0%, rgba(229,106,67,0.32) 38%, rgba(124,92,214,0.42) 60%, rgba(22,160,152,0.32) 82%, transparent 100%)',
                borderBottom: '2px solid rgba(255,255,255,0.85)',
              }}
            />
          </div>
        )}

        {/* Tap-to-Focus + Live Apple Vision Detection Boxes */}
        {hasLiveFeed && (
          <div onClick={handleTapFocus} className="absolute inset-0 cursor-crosshair">
            {vision.faces.map((b, i) => (
              <div
                key={`face-${i}`}
                className="absolute border-2 border-[#FF8A65] rounded-xl pointer-events-none transition-[left,top,width,height] duration-150 shadow-[0_0_12px_rgba(229,106,67,0.45)]"
                style={{
                  left: `${b.x * 100}%`,
                  top: `${b.y * 100}%`,
                  width: `${b.w * 100}%`,
                  height: `${b.h * 100}%`,
                }}
              >
                <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-[#E56A43] to-[#D04868] text-white text-[10px] tabular-nums font-bold whitespace-nowrap">
                  Person {i + 1}
                </span>
              </div>
            ))}

            {vision.animals.map((a, i) => (
              <div
                key={`animal-${i}`}
                className="absolute border-2 border-[#43C292] rounded-xl pointer-events-none transition-[left,top,width,height] duration-150 shadow-[0_0_12px_rgba(31,150,104,0.45)]"
                style={{
                  left: `${a.x * 100}%`,
                  top: `${a.y * 100}%`,
                  width: `${a.w * 100}%`,
                  height: `${a.h * 100}%`,
                }}
              >
                <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-[#1F9668] to-[#128A8A] text-white text-[10px] tabular-nums font-bold whitespace-nowrap">
                  {a.label} {Math.round(a.confidence * 100)}%
                </span>
              </div>
            ))}

            {focusTap && (
              <div
                key={focusTap.key}
                className="absolute w-14 h-14 -ml-7 -mt-7 rounded-2xl border-2 border-[#F4B24E] pointer-events-none animate-focus-ring"
                style={{ left: `${focusTap.x * 100}%`, top: `${focusTap.y * 100}%` }}
              />
            )}
          </div>
        )}

        {shutterFlash && <div className="absolute inset-0 bg-white pointer-events-none z-30 animate-shutter-flash" />}

        {/* TOP HUD BAR */}
        <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
            {isRecording ? (
              <span className="px-3 py-1 rounded-full bg-[#D04868] text-white text-xs tabular-nums font-bold flex items-center gap-1.5 shadow">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                REC {formatTimer(recordElapsed)}
              </span>
            ) : (
              <span className="px-3 py-1 rounded-full bg-[#12111A]/80 backdrop-blur-xl border border-white/20 text-white text-[11px] font-bold flex items-center gap-1.5 max-w-[235px] sm:max-w-none">
                <span className="w-2 h-2 rounded-full bg-gradient-to-r from-[#F4B24E] to-[#E56A43] shrink-0" />
                <span className="truncate">
                  {hasLiveFeed || capturedSession ? displayedRecommendation.mixSummary : 'Awaiting camera / photo'}
                </span>
              </span>
            )}
            {(hasLiveFeed || capturedSession) && (
              <span className="px-2.5 py-1 rounded-full bg-[#12111A]/80 backdrop-blur-xl border border-white/20 text-white/95 text-[11px] tabular-nums font-semibold">
                EV {displayedRecommendation.measuredEV} · {displayedRecommendation.measuredKelvin}K
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1 rounded-full bg-[#12111A]/80 hover:bg-[#12111A] backdrop-blur-xl border border-white/20 text-white text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer ios-press"
            >
              <ImagePlus strokeWidth={1.9} className="w-3.5 h-3.5 text-[#43C292]" />
              Photos
            </button>

            <button
              type="button"
              onClick={onOpenHistory}
              className="px-3 py-1 rounded-full bg-[#12111A]/80 hover:bg-[#12111A] backdrop-blur-xl border border-white/20 text-white text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer ios-press"
            >
              <History strokeWidth={1.9} className="w-3.5 h-3.5 text-[#FF8A65]" />
              History
            </button>
          </div>
        </div>

        {/* Live Multi-Shot Capture Progress Banner */}
        {captureProgress && (
          <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 z-30 flex justify-center pointer-events-none">
            <div className="px-5 py-3.5 rounded-3xl glass-panel-dark text-white text-center space-y-1.5 max-w-sm shadow-2xl">
              <div className="text-xs font-bold uppercase tracking-wider text-[#F4B24E]">
                Probe {captureProgress.current} / {captureProgress.total} · {captureProgress.eqFocalMm}mm ({captureProgress.zoom}×)
              </div>
              <div className="text-sm font-semibold">{captureProgress.purpose}</div>
              <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#F4B24E] via-[#E56A43] to-[#5B46B3] transition-[width] duration-200"
                  style={{ width: `${(captureProgress.current / captureProgress.total) * 100}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {cameraError && hasLiveFeed && (
          <div className="absolute top-14 left-3 right-3 z-20 px-3 py-2 rounded-2xl bg-[#D04868]/90 text-white text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{cameraError}</span>
          </div>
        )}

        {/* BOTTOM VIEWFINDER CONTROLS */}
        <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#12111A]/80 backdrop-blur-xl border border-white/20 text-[10.5px] sm:text-[11px] text-white/90">
            <span className="flex flex-wrap items-center gap-1 leading-snug">
              <Layers strokeWidth={1.9} className="w-3.5 h-3.5 text-[#43C292] shrink-0" />
              <strong className="text-white">{livePlan.shotCount} probes:</strong>
              <span className="tabular-nums text-white/85">
                {livePlan.steps.map((s) => `${s.eqFocalMm}`).join('→')}mm
              </span>
            </span>

            <div className="flex items-center gap-1 shrink-0">
              {zoomPills.map((z) => (
                <button
                  key={z}
                  type="button"
                  disabled={isAnalyzing || !hasLiveFeed}
                  onClick={() => void handleZoomChange(z)}
                  className={`px-2 py-0.5 rounded-full text-[10.5px] tabular-nums font-bold cursor-pointer ios-press disabled:opacity-45 ${
                    Math.abs(zoom - z) < 0.08
                      ? 'bg-gradient-to-r from-[#E56A43] to-[#D04868] text-white'
                      : 'bg-white/12 text-white/85 hover:bg-white/22'
                  }`}
                >
                  {z}×
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-1">
            <div className="justify-self-start">
              <LiquidGlassSegmented<ShootMode>
                dark
                size="md"
                ariaLabel="Shoot mode"
                value={shootMode}
                onChange={(mode) => {
                  if (!isRecording && !isAnalyzing) void handleModeSwitch(mode);
                }}
                options={[
                  { value: 'photo', label: 'Photo', disabled: isRecording || isAnalyzing },
                  { value: 'video', label: 'Video', disabled: isRecording || isAnalyzing },
                ]}
              />
            </div>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => void handlePrimaryShutter()}
              aria-label={
                shootMode === 'photo'
                  ? hasLiveFeed
                    ? `Run ${livePlan.shotCount}-shot multi-zoom photo assessment`
                    : 'Select photos to assess ephemerally'
                  : isRecording
                  ? 'Stop video calibration and analyze'
                  : 'Start video calibration'
              }
              className="relative w-16 h-16 shrink-0 aspect-square rounded-full border-[3px] border-white/95 flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.45)] cursor-pointer ios-press disabled:opacity-60"
            >
              {shootMode === 'photo' ? (
                <span
                  className="w-[50px] h-[50px] rounded-full flex items-center justify-center text-[#171514] shadow-inner"
                  style={{ background: 'linear-gradient(135deg, #FFFFFF 0%, #FFE6DC 52%, #E56A43 100%)' }}
                >
                  <Camera strokeWidth={2} className="w-5 h-5" />
                </span>
              ) : isRecording ? (
                <span className="w-6 h-6 rounded-md bg-[#E8455A] shadow" />
              ) : (
                <span className="w-[50px] h-[50px] rounded-full bg-gradient-to-br from-[#F05A6E] to-[#C82D45] flex items-center justify-center text-white shadow-inner">
                  <Video strokeWidth={2} className="w-5 h-5" />
                </span>
              )}
            </button>

            <div className="justify-self-end flex items-center gap-1.5">
              {shootMode === 'video' ? (
                <LiquidGlassSegmented<VideoFps>
                  dark
                  size="sm"
                  ariaLabel="Video frame rate"
                  value={videoFps}
                  onChange={(fps) => setVideoFps(fps)}
                  options={[
                    { value: 24, label: '24p' },
                    { value: 30, label: '30p' },
                    { value: 60, label: '60p' },
                  ]}
                />
              ) : (
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void executeMultiShotAnalysis()}
                  className="px-3 py-1.5 rounded-full bg-gradient-to-r from-[#E56A43] via-[#D04868] to-[#5B46B3] text-white text-[11px] font-bold shadow-md cursor-pointer ios-press whitespace-nowrap"
                >
                  {isAnalyzing ? 'Probing…' : hasLiveFeed ? `Scan ${livePlan.shotCount}×` : 'Assess'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Zero-Photo-Storage Privacy Notice */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl glass-panel text-xs text-[#4C4943]">
        <span className="inline-flex items-center gap-2 font-medium">
          <ShieldCheck strokeWidth={1.9} className="w-4 h-4 text-[#1F9668] shrink-0" />
          <span>
            Ephemeral RAM-only capture — probe images are assessed and discarded immediately; only optical learnings are saved.
          </span>
        </span>
      </div>

      {/* ==================================================================== */}
      {/* 2. EPHEMERAL MULTI-ZOOM PROBE TELEMETRY STRIP (ZERO IMAGES RETAINED) */}
      {/* ==================================================================== */}
      {capturedSession && capturedSession.probes.length > 0 && (
        <section className="glass-panel rounded-[28px] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif-display text-lg sm:text-xl font-semibold text-[#171514]">
                Fused {capturedSession.probes.length} multi-zoom probes (images discarded)
              </h2>
              <p className="text-xs text-[#4C4943]">
                Assessed in RAM across {capturedSession.probes.map((p) => `${p.eqFocalMm}mm`).join(' → ')} — only optical telemetry retained.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#E3F8F0] text-[#156E4C] text-xs font-bold tabular-nums">
              Best framing: {displayedRecommendation.bestProbeZoom}×
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {capturedSession.probes.map((probe) => {
              const isBest = Math.abs(probe.zoom - displayedRecommendation.bestProbeZoom) < 0.05;
              return (
                <div
                  key={`${probe.index}-${probe.zoom}`}
                  className={`rounded-2xl p-3 bg-white/75 border space-y-1 tabular-nums ${
                    isBest ? 'border-[#E56A43] ring-1 ring-[#E56A43]/30' : 'border-white/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-bold">
                    <span className="text-[#171514]">
                      #{probe.index + 1} · {probe.eqFocalMm}mm
                    </span>
                    {isBest && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#E56A43] text-white text-[9.5px]">
                        Best
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-semibold text-[#473399]">
                    EV {(probe.frame.ev100 ?? 0).toFixed(1)} · {Math.round(probe.frame.kelvin ?? 5400)}K
                  </div>
                  <p className="text-[10.5px] text-[#4C4943] line-clamp-2 leading-snug">
                    {probe.purpose}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ==================================================================== */}
      {/* 3. CONTINUOUS PHYSICS + SELF-LEARNING SONY RECOMMENDATION PANEL      */}
      {/* ==================================================================== */}
      <section className="glass-panel rounded-[30px] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#E56A43] to-[#5B46B3] text-white text-[11px] font-bold">
                {capturedSession
                  ? `Multi-Shot Fused (${capturedSession.probes.length} probes)`
                  : 'Live Optical Meter'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white/85 border border-white text-xs font-bold text-[#156E4C] tabular-nums">
                {displayedRecommendation.modelConfidencePct}% model confidence
              </span>
              {gear.lenses.length > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFE8DE]/90 border border-[#F5BFA9] text-xs font-bold text-[#A33D1E]">
                  Gear-aware ({gear.lenses.length} lens{gear.lenses.length > 1 ? 'es' : ''}
                  {gear.filters.length > 0 ? ` · ${gear.filters.length} filter${gear.filters.length > 1 ? 's' : ''}` : ''})
                </span>
              )}
            </div>

            <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#171514]">
              {displayedRecommendation.headline}
            </h2>
            <p className="text-xs sm:text-sm text-[#4C4943]">
              {displayedRecommendation.learnedAdaptationNote}
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenBrain}
            className="self-start px-3.5 py-2 rounded-full liquid-glass-pill text-xs font-bold text-[#473399] inline-flex items-center gap-1.5 cursor-pointer ios-press shrink-0"
          >
            <Brain strokeWidth={1.85} className="w-4 h-4 text-[#5B46B3]" />
            AI Brain ({learningModel.totalProbesAnalyzed} probes)
          </button>
        </div>

        {/* Multi-Label Chromatic Scene Composition Breakdown */}
        <div className="space-y-2 p-3.5 rounded-2xl bg-white/65 border border-white/90">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#171514]">Auto-detected scene composition</span>
            <span className="tabular-nums font-medium text-[#4C4943]">
              DR {displayedRecommendation.measuredDRStops} EV · Depth spread{' '}
              {Math.round(displayedRecommendation.measuredDepthSpread * 100)}%
            </span>
          </div>

          <div className="h-2.5 rounded-full overflow-hidden flex bg-black/8">
            {displayedRecommendation.dominantDimensions.map((d) => (
              <div
                key={d.key}
                style={{
                  width: `${d.pct}%`,
                  backgroundColor: SCENE_DIMENSION_META[d.key].color,
                }}
              />
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-0.5">
            {displayedRecommendation.dominantDimensions.map((d) => (
              <span
                key={d.key}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/90 border border-white text-xs font-bold text-[#171514] tabular-nums"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: SCENE_DIMENSION_META[d.key].color }}
                />
                {d.label} {d.pct}%
              </span>
            ))}
          </div>
        </div>

        {/* 4 Vibrant Color-Coded Sony Dial Recommendation Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {displayedRecommendation.actionSteps.map((step) => {
            const st = STEP_CARD_STYLES[step.color] ?? STEP_CARD_STYLES.coral;
            return (
              <div
                key={step.dial}
                className={`rounded-2xl p-4 bg-gradient-to-br border ${st.bg} ${st.border}`}
              >
                <div className={`text-xs font-bold ${st.label}`}>{step.dial}</div>
                <div className="text-lg font-extrabold text-[#171514] tabular-nums mt-0.5">
                  {step.value}
                </div>
                <p className="text-xs text-[#4C4943] mt-1 leading-relaxed">{step.reason}</p>
              </div>
            );
          })}
        </div>

        {/* Picture Profile + Support Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-white/70 border border-white/90 text-xs">
          <div className="font-semibold text-[#171514]">
            Profile: <span className="text-[#473399] font-bold">{displayedRecommendation.pictureProfile}</span>
          </div>
          <div className="font-semibold text-[#156E4C]">
            {displayedRecommendation.tripodRecommended
              ? 'Tripod / brace recommended'
              : displayedRecommendation.ibisRecommended
              ? `${camera.shortName} ${camera.ibisStops}-stop IBIS On`
              : 'Handheld ready'}
          </div>
        </div>

        {/* 1-Tap On-Device Self-Learning Feedback Bar */}
        <div className="pt-3 border-t border-black/8 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#171514] inline-flex items-center gap-1.5">
              <Sparkles strokeWidth={1.9} className="w-4 h-4 text-[#5B46B3]" />
              {capturedSession?.feedbackApplied ? (
                <span className="text-[#156E4C] inline-flex items-center gap-1">
                  <Check strokeWidth={2.2} className="w-3.5 h-3.5" />
                  Trained model ({capturedSession.feedbackApplied}) — tap again to refine further
                </span>
              ) : (
                'Train your self-learning model on this scene (adapts live dials):'
              )}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {FEEDBACK_OPTIONS.map((fb) => {
              const selected = capturedSession?.feedbackApplied === fb.kind;
              return (
                <button
                  key={fb.kind}
                  type="button"
                  onClick={() => handleInlineFeedback(fb.kind)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ios-press ${
                    selected
                      ? 'bg-gradient-to-r from-[#5B46B3] to-[#D04868] text-white shadow-sm'
                      : 'bg-white/85 hover:bg-white text-[#171514] border border-white/95 shadow-xs'
                  }`}
                >
                  {fb.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
