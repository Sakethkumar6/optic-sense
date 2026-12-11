import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';

export interface NormalizedBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AnimalBox extends NormalizedBox {
  label: string;
  confidence: number;
}

export interface VisionLabel {
  id: string;
  confidence: number;
}

export interface LiveFrameData {
  t: number;
  mean: number; // 0..1 average luminance
  p02: number; // 0..1 shadow floor
  p98: number; // 0..1 highlight ceiling
  clipHigh: number; // 0..1 fraction of clipped highlights
  clipLow: number; // 0..1 fraction of crushed blacks
  greenRatio?: number; // 0..1 foliage/nature spectral ratio
  blueCyanRatio?: number; // 0..1 sky/water spectral ratio
  warmRatio?: number; // 0..1 indoor/golden spectral ratio
  topSkyLuma?: number; // 0..1 upper-third brightness
  bottomLuma?: number; // 0..1 lower-third brightness
  edgeEnergy?: number; // 0..1 scene micro-contrast/texture
  hist: number[]; // 16 bins normalized 0..1
  motion: number; // 0..1 frame-to-frame pixel delta
  gyro: number; // rad/s rotation magnitude
  width: number;
  height: number;
  recording: boolean;
  recordSeconds: number;
  ev100?: number;
  iso?: number;
  exposureSeconds?: number;
  aperture?: number;
  targetOffset?: number;
  lensPosition?: number;
  zoom?: number;
  fovDeg?: number;
  eqFocalMm?: number;
  kelvin?: number;
  tint?: number;
}

export interface LiveProbeCaptureResult {
  frame: LiveFrameData;
  vision: LiveVisionData;
  thumbnail?: string;
}

export interface LiveVisionData {
  faces: NormalizedBox[];
  humans: NormalizedBox[];
  animals: AnimalBox[];
  labels: VisionLabel[];
}

export interface LiveDeviceInfo {
  aperture?: number;
  fovDeg?: number;
  minZoom?: number;
  maxZoom?: number;
  mode?: 'photo' | 'video';
  audio?: boolean;
}

export interface LivePhotoCaptureResult {
  saved: boolean;
  thumbnail?: string;
  exif?: {
    iso?: number;
    exposureSeconds?: number;
    fNumber?: number;
    brightness?: number;
  };
}

export interface LiveVideoStopResult {
  saved: boolean;
  duration: number;
  thumbnail?: string;
}

export interface LiveShootPluginInterface {
  start(options: { mode: 'photo' | 'video' }): Promise<LiveDeviceInfo>;
  stop(): Promise<void>;
  setMode(options: { mode: 'photo' | 'video' }): Promise<LiveDeviceInfo>;
  setZoom(options: { factor: number }): Promise<{ zoom: number }>;
  focusAt(options: { x: number; y: number }): Promise<void>;
  capturePhoto(): Promise<LivePhotoCaptureResult>;
  captureProbe(options: { zoom: number }): Promise<LiveProbeCaptureResult>;
  startRecording(): Promise<{ audio: boolean }>;
  stopRecording(): Promise<LiveVideoStopResult>;
  addListener(
    eventName: 'frame',
    listenerFunc: (data: LiveFrameData) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'vision',
    listenerFunc: (data: LiveVisionData) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'recordingError',
    listenerFunc: (data: { message: string }) => void
  ): Promise<PluginListenerHandle>;
}

export const LiveShootNative = registerPlugin<LiveShootPluginInterface>('LiveShoot');

export function isNativeIOS(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
}

export async function hapticSelection(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.selectionChanged();
  } catch {
    // Ignore on unsupported hardware
  }
}

export async function hapticLight(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // Ignore
  }
}

export async function hapticMedium(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Medium });
  } catch {
    // Ignore
  }
}

export async function hapticSuccess(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.notification({ type: NotificationType.Success });
  } catch {
    // Ignore
  }
}

export async function setStatusBarTheme(theme: 'light-bg' | 'dark-bg'): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setStyle({
      style: theme === 'dark-bg' ? Style.Dark : Style.Light,
    });
  } catch {
    // Ignore
  }
}
