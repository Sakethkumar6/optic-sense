import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Brain,
  Camera,
  History,
  ImagePlus,
  ShieldCheck,
  Video,
} from 'lucide-react';

interface LiveShootViewProps {
  camera: SonyCameraSpec;
  gear: UserGear;
  learningModel: SelfLearningModelState;
  onModelUpdated: (next: SelfLearningModelState) => void;
  onRecordCreated: (record: HistoryRecord) => void;
  onRecordFeedbackApplied: (recordId: string, feedback: FeedbackKind) => void;
  onRecordingChange: (recording: boolean) => void;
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

// The native preview is a singleton. A stop must follow its own pending start,
// even if the permission prompt outlives the tab. The next start waits its turn.
let nativeTransition = Promise.resolve();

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
  onRecordingChange,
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

  const [retry, setRetry] = useState(0);
  const [meterReady, setMeterReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordElapsed, setRecordElapsed] = useState<number>(0);
  const [shutterFlash, setShutterFlash] = useState<boolean>(false);
  const [focusTap, setFocusTap] = useState<{ x: number; y: number; key: number } | null>(null);

  // Keep only measurements and the recommendation from the last analysis.
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  // Native recording can be armed before the first frame arrives. Protect
  // that interval through finalization, including the save permission prompt.
  const recordingInProgress = isRecording || (shootMode === 'video' && busy && !isAnalyzing);
  useEffect(() => {
    onRecordingChange(recordingInProgress);
    return () => onRecordingChange(false);
  }, [onRecordingChange, recordingInProgress]);
  const [captureProgress, setCaptureProgress] = useState<CaptureProgress | null>(null);
  const [lastSession, setCapturedSession] = useState<{
    cameraId: string;
    recordId: string;
    probes: OpticalProbeSample[];
    recommendation: MultiShotRecommendation;
    feedbackApplied?: FeedbackKind;
  } | null>(null);

  // Feedback belongs to the camera and settings in the original history entry.
  const capturedSession = lastSession?.cameraId === camera.id &&
    lastSession.recommendation.shootMode === shootMode &&
    (shootMode === 'photo' || lastSession.recommendation.videoFps === videoFps)
    ? lastSession : null;

  const advice = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!capturedSession?.recordId) return;
    advice.current?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    });
  }, [capturedSession?.recordId]);

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    const disconnect = () => {
      if (cancelled) return;
      setCameraSource('unavailable');
      setCameraError('Camera disconnected. Reconnect it or choose photos.');
      setMeterReady(false);
      setIsRecording(false);
      window.clearInterval(webRecordTimerRef.current ?? undefined);
    };
    async function start() {
      if (cancelled) return;
      try {
        if (nativeIOS) {
          handles.push(await LiveShootNative.addListener('frame', data => {
            if (cancelled) return;
            setFrame(data);
            setMeterReady(true);
            if (data.recording) setRecordElapsed(data.recordSeconds);
          }));
          if (cancelled) return;
          handles.push(await LiveShootNative.addListener('vision', data => {
            if (!cancelled) setVision(data);
          }));
          if (cancelled) return;
          handles.push(await LiveShootNative.addListener('recordingError', err => {
            if (cancelled) return;
            setIsRecording(false);
            onNotify(err.message || 'Video recording interrupted', 'coral');
          }));
          if (cancelled) return;
          const info = await LiveShootNative.start({ mode: 'photo' });
          if (cancelled) return;
          setDeviceZoomRange({ min: info.minZoom ?? 0.5, max: Math.min(6, info.maxZoom ?? 3) });
          document.documentElement.classList.add('ios-camera-live');
          setCameraSource('native');
        } else {
          if (!navigator.mediaDevices?.getUserMedia) throw new Error('No camera');
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
          if (cancelled || !videoElRef.current) {
            stream.getTracks().forEach(track => track.stop());
            return;
          }
          stream.getVideoTracks().forEach(track => track.addEventListener('ended', disconnect));
          videoElRef.current.srcObject = stream;
          await videoElRef.current.play();
          if (!cancelled) setCameraSource('webcam');
        }
      } catch (err) {
        stream?.getTracks().forEach(track => track.stop());
        if (cancelled) return;
        setCameraError(nativeIOS && err instanceof Error ? err.message
          : 'Check camera permissions or choose up to five photos to analyze.');
        setCameraSource('unavailable');
      }
    }
    if (nativeIOS) nativeTransition = nativeTransition.then(start);
    else queueMicrotask(() => void start());

    return () => {
      cancelled = true;
      window.clearInterval(webRecordTimerRef.current ?? undefined);
      stream?.getTracks().forEach(track => track.stop());
      if (!nativeIOS) return;
      document.documentElement.classList.remove('ios-camera-live');
      nativeTransition = nativeTransition.then(async () => {
        await Promise.allSettled(handles.map(handle => handle.remove()));
        await LiveShootNative.stop();
      }).catch(() => undefined);
    };
  }, [nativeIOS, onNotify, retry]);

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
        setMeterReady(true);
        setFrame(sampled.frame);
        setVision(sampled.vision);
      }
      timer = window.setTimeout(tick, 240);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [nativeIOS, cameraSource, isRecording, recordElapsed, zoom, isAnalyzing]);

  const handleModeSwitch = async (next: ShootMode) => {
    if (busy || isRecording || isAnalyzing) return;
    setBusy(true);
    try {
      if (cameraSource === 'native') await LiveShootNative.setMode({ mode: next });
      setShootMode(next);
    } catch {
      onNotify('Unable to switch capture mode. Please try again.', 'coral');
    } finally {
      setBusy(false);
    }
  };

  const handleZoomChange = async (factor: number) => {
    if (isAnalyzing) return;
    void hapticSelection();
    if (!nativeIOS) return setZoom(factor);
    try {
      setZoom((await LiveShootNative.setZoom({ factor })).zoom);
    } catch {
      onNotify('This zoom is unavailable.', 'coral');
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
      // AVFoundation's preview layer spans the entire web view.
      void LiveShootNative.focusAt({ x: e.clientX / innerWidth, y: e.clientY / innerHeight }).catch(() =>
        onNotify('Focus is unavailable on this lens.', 'coral'));
    }
  };

  const finalizeEphemeralProbes = useCallback(
    (
      capturedProbes: OpticalProbeSample[],
      activeMode: ShootMode,
      durationSec?: number,
      savedToPhotos = false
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
        savedToPhotos,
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
        cameraId: camera.id,
        recordId,
        probes: capturedProbes,
        recommendation: fusedRec,
      });

      void hapticSuccess();
      onNotify(savedToPhotos ? 'Video saved to Photos. Settings ready.' : 'Settings added to history', 'emerald');
      return historyRec;
    },
    [camera, gear, videoFps, learningModel, frame, onModelUpdated, onRecordCreated, onNotify]
  );

  /**
   * Executes real Multi-Shot, Multi-Zoom Optical Probe Sequence from live camera hardware.
   * All captured probe frames are assessed strictly in RAM and discarded immediately!
   */
  const executeMultiShotAnalysis = useCallback(
    async (opts?: { modeOverride?: ShootMode; durationSec?: number; savedToPhotos?: boolean }) => {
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
            if (!active.current) return null;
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
            if (!active.current || !vid) return null;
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

        if (!active.current || capturedProbes.length !== plan.steps.length || !capturedProbes.length) return null;
        return finalizeEphemeralProbes(capturedProbes, activeMode, opts?.durationSec, opts?.savedToPhotos);
      } catch (err) {
        if (active.current) onNotify(err instanceof Error ? err.message : 'Analysis interrupted', 'coral');
        return null;
      } finally {
        if (active.current) {
          setZoom(1);
          if (nativeIOS) void LiveShootNative.setZoom({ factor: 1 }).catch(() => undefined);
        }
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

  // Analyze temporary object URLs and release each image as soon as it is sampled.
  const handleAssessSelectedPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0 || isAnalyzing || isRecording || busy) return;
    if (files.length > 5) {
      onNotify('Choose up to five photos at a time.', 'coral');
      return;
    }

    setIsAnalyzing(true);
    const probes: OpticalProbeSample[] = [];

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

          if (!active.current) return;
          // Sample one image at three crop levels or compare a group at the same scale.
          const zoomsForThisImage = files.length === 1 ? [1.0, 2.0, 3.0] : [1.0];
          for (const z of zoomsForThisImage) {
            const eqMm = Math.round(24 * z);
            setCaptureProgress({
              current: probes.length + 1,
              total: files.length === 1 ? 3 : files.length,
              zoom: z,
              eqFocalMm: eqMm,
              purpose: files.length === 1 ? `Sampling at ${eqMm} mm` : `Analyzing photo ${i + 1}`,
            });
            const sampled = analyzePixelSourceInRam(
              img,
              img.naturalWidth || 1200,
              img.naturalHeight || 800,
              z,
              null, // Separate photos and crops cannot establish motion between video frames.
              false,
              0
            );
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
      if (active.current) onNotify(err instanceof Error ? err.message : 'Photo assessment failed', 'coral');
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
          if (active.current) setIsRecording(true);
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
          if (!active.current) return;
          setIsRecording(false);
          await executeMultiShotAnalysis({
            modeOverride: 'video',
            durationSec: res.duration,
            savedToPhotos: res.saved,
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
    if (!capturedSession || kind === capturedSession.feedbackApplied) return;
    void hapticSelection();
    const updatedModel = applyFeedbackToLearningModel(
      learningModel,
      capturedSession.recommendation,
      capturedSession.cameraId,
      kind
    );
    onModelUpdated(updatedModel);

    onRecordFeedbackApplied(capturedSession.recordId, kind);
    setCapturedSession({ ...capturedSession, feedbackApplied: kind });
    onNotify('Feedback saved', 'indigo');
  };

  const zoomPills = [0.5, 1, 2, 3].filter(z => z >= deviceZoomRange.min && z <= deviceZoomRange.max);
  const hasLiveFeed = cameraSource === 'native' || cameraSource === 'webcam';
  const pending = isAnalyzing || busy;
  const disabled = pending || isRecording || (nativeIOS && cameraSource === 'starting');
  const rec = capturedSession?.recommendation ?? livePreviewRecommendation;
  const choosePhotos = () => fileInputRef.current?.click();

  return (
    <div className="live-page">
      <input ref={fileInputRef} type="file" aria-label="Select photos to analyze" accept="image/*" multiple
        onChange={event => void handleAssessSelectedPhotos(event)} hidden />
      <div className="live-title">
        <h1>Live shoot</h1>
        <button className="liquid-glass-pill ios-press" onClick={onOpenHistory}>
          <History size={16} /> History
        </button>
      </div>
      <section className="glass-panel live-controls">
        <div className="capture-mode">
          <LiquidGlassSegmented<ShootMode> value={shootMode} ariaLabel="Shoot mode" onChange={handleModeSwitch}
            options={[{ value: 'photo', label: 'Photo', disabled }, { value: 'video', label: 'Video', disabled }]} />
          {shootMode === 'video' && (
            <LiquidGlassSegmented<VideoFps> value={videoFps} ariaLabel="Video frame rate" onChange={setVideoFps}
              options={[{value: 24, label: '24p', disabled}, {value: 30, label: '30p', disabled}, {value: 60, label: '60p', disabled}]} />
          )}
          {hasLiveFeed && (
            <button className="liquid-glass-pill ios-press" disabled={disabled} onClick={choosePhotos}>
              <ImagePlus size={17} /> Photos
            </button>
          )}
        </div>
        <div className="camera-feed" data-feed={cameraSource}>
          {!nativeIOS && (
            <video ref={videoElRef} playsInline muted className="absolute inset-0 w-full h-full object-cover"
              style={{ opacity: hasLiveFeed ? 1 : 0, transform: `scale(${zoom})` }} />
          )}
          {!hasLiveFeed && (
            <div className="camera-fallback">
              <Camera size={38} strokeWidth={1.6} />
              <h2>{capturedSession ? 'Analyze another scene' : cameraSource === 'starting' ? 'Connecting to camera…' : 'Camera unavailable'}</h2>
              <p>{capturedSession ? 'Choose up to five photos to compare settings.' : cameraError || 'Allow camera access or choose photos to get settings for your Sony.'}</p>
              <div className="flex justify-center flex-wrap gap-2">
                <button className="primary-action ios-press" disabled={disabled} onClick={choosePhotos}>
                  <ImagePlus size={18} /> Choose photos
                </button>
                {cameraSource === 'unavailable' && (
                  <button className="liquid-glass-pill ios-press px-4" disabled={disabled}
                    onClick={() => {
                      setMeterReady(false);
                      setCameraError(null);
                      setCameraSource('starting');
                      setShootMode('photo');
                      setRetry(n => n + 1);
                    }}>Try again</button>
                )}
              </div>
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


          {captureProgress && (
            <div className="scan-progress" role="status">
              <span className="animate-prism-scan" />
              <strong>Analyzing {captureProgress.current} of {captureProgress.total} · {captureProgress.zoom}×</strong>
              <progress max={captureProgress.total} value={captureProgress.current} />
            </div>
          )}
          {hasLiveFeed && !isAnalyzing && (
            <>
              <div className="live-hud">
                {isRecording ? <span className="recording">{nativeIOS ? 'REC' : 'Metering'} {formatTimer(recordElapsed)}</span>
                  : meterReady && <span>{livePreviewRecommendation.mixSummary}</span>}
              </div>
              <div className="capture-actions">
                <div className="zoom-switch">
                  {zoomPills.map(z => (
                    <button key={z} onClick={() => void handleZoomChange(z)} aria-pressed={Math.abs(zoom - z) < 0.08}>
                      {z}×
                    </button>
                  ))}
                </div>
                <button className="shutter ios-press" disabled={!meterReady || pending} data-recording={isRecording}
                  aria-label={shootMode === 'photo' ? 'Analyze scene' : isRecording ? 'Stop video and analyze'
                    : nativeIOS ? 'Start video recording' : 'Start video calibration'}
                  onClick={async () => {
                    setBusy(true);
                    try { await handlePrimaryShutter(); } finally { setBusy(false); }
                  }}>
                  {shootMode === 'photo' ? <Camera size={25} /> : isRecording ? <i /> : <Video size={25} />}
                </button>
              </div>
            </>
          )}
        </div>
        <p className="privacy-note">
          <ShieldCheck size={18} />
          {shootMode === 'video' && cameraSource === 'native'
            ? 'Recording saves video to Photos with permission. History stores only settings and readings.'
            : shootMode === 'video' && cameraSource === 'webcam'
            ? 'The browser meters your scene for video settings. No video file is saved.'
            : 'Analysis runs on this device. History saves settings and readings only.'}
        </p>
      </section>

      {(capturedSession || (hasLiveFeed && meterReady)) && (
        <section ref={advice} className="glass-panel advice" key={capturedSession?.recordId ?? 'meter'}>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2>{capturedSession ? `${camera.shortName} settings` : 'Live estimate'}</h2>
            <button className="liquid-glass-pill ios-press" onClick={onOpenBrain}><Brain size={17} /> Coach</button>
          </div>
          <p>{rec.measuredEV} EV · {rec.measuredKelvin} K · {rec.modelConfidencePct}% confidence</p>
          <div className="scene-mix">
            {rec.dominantDimensions.map(d => (
              <span key={d.key} style={{ borderColor: SCENE_DIMENSION_META[d.key].color }}>{d.label} {d.pct}%</span>
            ))}
          </div>
          <div className="advice-dials">
            {rec.actionSteps.map((step, index) => (
              <div data-accent={['amber','sky','violet','mint'][index]} key={step.dial}>
                <h3>{step.dial}</h3><strong>{step.value}</strong><p>{step.reason}</p>
              </div>
            ))}
          </div>
          <p>{rec.pictureProfile} · {rec.tripodRecommended ? 'Use a tripod' :
            rec.ibisRecommended ? `${camera.ibisStops}-stop IBIS on` : 'Handheld'}</p>
          {capturedSession && (
            <>
              <details>
                <summary>{capturedSession.probes.length} readings · Best framing {rec.bestProbeZoom}×</summary>
                <p>{rec.learnedAdaptationNote}</p>
                {capturedSession.probes.map(p => (
                  <p key={p.index}>{p.eqFocalMm} mm · {p.zoom}× · {p.frame.ev100?.toFixed(1)} EV · {p.purpose}</p>
                ))}
              </details>
              <h3>{capturedSession.feedbackApplied ? 'Feedback saved' : 'How did the shot turn out?'}</h3>
              <div className="feedback">
                {FEEDBACK_OPTIONS.map(fb => (
                  <button key={fb.kind} className="liquid-glass-pill ios-press"
                    aria-pressed={fb.kind === capturedSession.feedbackApplied}
                    onClick={() => handleInlineFeedback(fb.kind)}>{fb.label}</button>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
};
