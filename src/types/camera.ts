export type SensorFormat = 'APS-C' | 'Full-Frame';

export type ShutterType = 'mechanical' | 'electronic' | 'global';

export type AFMode = 'AF-S' | 'AF-C' | 'MF';

export type AFArea = 'Wide' | 'Zone' | 'Center' | 'Spot' | 'Tracking';

export type SubjectDetect = 'Off' | 'Human' | 'Animal/Bird' | 'Vehicle';

export type MeteringMode = 'Multi' | 'Center' | 'Spot' | 'Highlight';

export type NDFilter = 0 | 3 | 6; // Stops: Off, ND8 (3 stops), ND64 (6 stops)

export interface SonyCameraSpec {
  id: string;
  name: string;
  shortName: string;
  tagline: string;
  isUserCamera?: boolean;
  sensorFormat: SensorFormat;
  sensorWidthMm: number;
  sensorHeightMm: number;
  cropFactor: number;
  megapixels: number;
  processor: string;
  hasAIChip: boolean;
  aiSubjects: string[];
  afPoints: number;
  afCoveragePercent: number;
  ibisStops: number;
  nativeIsoMin: number;
  nativeIsoMax: number;
  dualBaseIso: [number, number];
  maxMechShutterDenom: number; // 0 if electronic-only
  maxElecShutterDenom: number;
  hasGlobalShutter: boolean;
  rollingShutterMs: number; // 0 for global shutter
  maxBurstFps: number;
  dynamicRangeStops: number;
  lowLightEvLimit: number; // e.g., -4 EV or -6 EV
  weightGrams: number;
  weatherSealed: boolean;
  bestFor: string[];
  highlightBadge: string;
}

export interface CameraSettings {
  aperture: number; // f-number e.g. 1.8, 2.8, 5.6, 8, 11
  shutterSeconds: number; // e.g. 1/500 = 0.002, or 2.0
  iso: number;
  focalLengthMm: number; // physical lens focal length in mm
  focusDistanceM: number; // 0.8m to 60m (60 treated as infinity)
  afMode: AFMode;
  afArea: AFArea;
  subjectDetect: SubjectDetect;
  meteringMode: MeteringMode;
  whiteBalanceK: number; // 2500K - 9000K
  ibisEnabled: boolean;
  tripodMounted: boolean;
  ndFilterStops: NDFilter;
  shutterType: ShutterType;
  showGrid: boolean;
  showZebras: boolean;
  showFocusPeaking: boolean;
  focusPointX: number; // 0..1 normalized viewfinder X
  focusPointY: number; // 0..1 normalized viewfinder Y
}

export type ScenarioId =
  | 'group-photo'
  | 'heavy-rain'
  | 'night-city'
  | 'golden-morning'
  | 'pitch-dark-astro'
  | 'wildlife-animals'
  | 'national-parks'
  | 'flowing-water'
  | 'bokeh-portrait'
  | 'fast-sports'
  | 'harsh-midday'
  | 'indoor-candle';

export interface SceneSubjectPlane {
  id: string;
  label: string;
  distanceM: number;
  xNorm: number; // 0..1 approximate horizontal center
  yNorm: number; // 0..1 approximate vertical center
  speedFactor: number; // 0 = static, 1 = walking, 4 = running/bird, 7 = sports ball
  isPrimary: boolean;
  subjectType: 'Human' | 'Animal/Bird' | 'Vehicle' | 'Landscape' | 'Water';
}

export interface ScenarioSpec {
  id: ScenarioId;
  title: string;
  shortTitle: string;
  category: 'People' | 'Weather & Light' | 'Nature & Parks' | 'Action & Night';
  ambientEV: number; // Real EV100 light level of scene
  ambientKelvin: number; // Natural color temp of ambient light
  contrastStops: number; // Scene dynamic range challenge
  subjectPlanes: SceneSubjectPlane[];
  afDifficulty: 'easy' | 'rain-distraction' | 'fast-moving' | 'too-dark' | 'multi-depth';
  visualBadge: string;
  oneLineGoal: string;
  cameraPerspectiveHook: string;
  keyTakeaways: { label: string; effect: string; tone: 'blue' | 'green' | 'yellow' | 'red' }[];
  beginnerMistakeSettings: Partial<CameraSettings>;
  getOptimalSettings: (camera: SonyCameraSpec) => Partial<CameraSettings>;
  missionTitle: string;
  missionHint: string;
  evaluateMission: (
    settings: CameraSettings,
    telemetry: OpticalTelemetry,
    camera: SonyCameraSpec
  ) => { passed: boolean; progress: number; statusLine: string };
}

export interface OpticalTelemetry {
  effectiveFocalMm: number;
  equivAperture: number;
  horizontalFovDeg: number;
  cameraEV100: number;
  effectiveSceneEV: number;
  exposureDiffEV: number; // + = overexposed, - = underexposed
  meterDisplayEV: number; // offset by metering mode
  dofNearM: number;
  dofFarM: number; // Infinity if past hyperfocal
  hyperfocalM: number;
  dofTotalM: number;
  handheldSafeShutterSec: number;
  isCameraShaking: boolean;
  cameraShakeSeverity: number; // 0..1
  subjectMotionBlur: number; // 0..1 for primary moving subject
  rollingShutterSkew: number; // 0..1
  noiseLevel: number; // 0..1
  isAtDualBaseIsoSweetSpot: boolean;
  highlightClippingPct: number; // 0..100
  shadowClippingPct: number; // 0..100
  starTrailRatio: number; // > 1 means star trails visible
  afStatus: 'locked-eye' | 'locked' | 'hunting-dark' | 'distracted-rain' | 'lagging-af-s' | 'manual-peaking' | 'manual';
  afLabel: string;
  actualFocusDistanceM: number; // what the lens ACTUALLY focuses on after AF behavior
  planeSharpness: Record<string, { cocPx: number; isSharp: boolean }>;
  overallScore: number; // 0..100
}

export interface GuidedLesson {
  id: string;
  stepNumber: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  scenarioId: ScenarioId;
  focusDiagramPart: 'overview' | 'aperture' | 'shutter' | 'iso' | 'triangle' | 'autofocus' | 'focal' | 'color' | 'mastery';
  highlightedControls: (
    | 'aperture'
    | 'shutter'
    | 'iso'
    | 'focal'
    | 'focus'
    | 'af'
    | 'wb'
    | 'metering'
    | 'camera'
    | 'nd'
    | 'tripod'
  )[];
  initialSettings: Partial<CameraSettings>;
  visualEquations: { cause: string; arrow: string; effect: string; accent: 'blue' | 'green' }[];
  missionTitle: string;
  missionInstruction: string;
  checkMission: (
    settings: CameraSettings,
    telemetry: OpticalTelemetry,
    camera: SonyCameraSpec,
    didSwitchCamera: boolean
  ) => { passed: boolean; feedback: string };
}

export interface CapturedShot {
  id: string;
  timestamp: string;
  scenarioTitle: string;
  cameraName: string;
  dataUrl: string;
  settings: CameraSettings;
  telemetry: OpticalTelemetry;
}
