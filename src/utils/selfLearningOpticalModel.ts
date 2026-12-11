import type {
  AFArea,
  AFMode,
  MeteringMode,
  NDFilter,
  SonyCameraSpec,
  SubjectDetect,
} from '../types/camera';
import type { UserGear } from '../types/gear';
import {
  findBestOwnedLensAtFocal,
  getAvailableNdStops,
  getWidestApertureAtFocal,
  hasTripod,
  snapToOwnedFocalLength,
} from '../types/gear';
import type { LiveFrameData, LiveVisionData } from '../native/liveShootBridge';
import { formatAperture, formatShutter, getFastestShutterSeconds } from './optics';

export type ShootMode = 'photo' | 'video';
export type VideoFps = 24 | 30 | 60;

export type SceneDimension = 'people' | 'night' | 'nature' | 'water' | 'wildlife' | 'indoor';

/** Continuous 0..1 probabilities across all 6 scene dimensions — handles ANY real-world mix! */
export interface SceneMix {
  people: number;
  night: number;
  nature: number; // hills, mountains, trees, parks, sky
  water: number; // rivers, waterfalls, ocean, rain, reflections
  wildlife: number; // animals, birds, fast moving subjects
  indoor: number; // warm interior / architecture
}

export interface OpticalProbeSample {
  index: number;
  zoom: number;
  eqFocalMm: number;
  purpose: string;
  frame: LiveFrameData;
  vision: LiveVisionData;
  thumbnail?: string;
  sceneMix: SceneMix;
}

export interface AdaptiveProbePlan {
  shotCount: number;
  steps: { zoom: number; eqFocalMm: number; purpose: string }[];
  rationale: string;
  initialMix: SceneMix;
}

export type FeedbackKind =
  | 'perfect'
  | 'brighter'
  | 'darker'
  | 'more-blur'
  | 'more-sharp'
  | 'faster-shutter';

export interface LearnedShotMemory {
  id: string;
  timestampMs: number;
  features: number[]; // 12D normalized feature vector
  sceneMix: SceneMix;
  cameraId: string;
  mode: ShootMode;
  apertureDeltaStops: number;
  shutterDeltaStops: number;
  evDeltaStops: number;
  wbDeltaK: number;
  rating: 'positive' | 'adjusted';
}

export interface SelfLearningModelState {
  version: number;
  totalProbesAnalyzed: number;
  totalSessionsLearned: number;
  totalFeedbackUpdates: number;
  /** Online SGD 12D weights */
  wAperture: number[];
  wShutter: number[];
  wEv: number[];
  wWb: number[];
  /** Learned k-NN shot memory bank */
  memory: LearnedShotMemory[];
  /** Per-dimension scene confidence calibration multipliers */
  sceneCalibration: Record<SceneDimension, number>;
}

export interface MultiShotRecommendation {
  shootMode: ShootMode;
  videoFps: VideoFps;
  probes: OpticalProbeSample[];
  sceneMix: SceneMix;
  mixSummary: string; // e.g. "46% People · 31% Hills/Nature · 23% Water"
  dominantDimensions: { key: SceneDimension; label: string; pct: number }[];
  measuredEV: number;
  measuredKelvin: number;
  measuredDRStops: number;
  measuredDepthSpread: number; // 0..1
  measuredMotion: number; // 0..1
  bestProbeZoom: number;
  aperture: number;
  shutterSeconds: number;
  iso: number;
  focalLengthMm: number;
  effectiveFocalMm: number;
  afMode: AFMode;
  afArea: AFArea;
  subjectDetect: SubjectDetect;
  meteringMode: MeteringMode;
  whiteBalanceK: number;
  ndFilterStops: NDFilter;
  ibisRecommended: boolean;
  tripodRecommended: boolean;
  pictureProfile: string;
  shutterType: 'mechanical' | 'electronic' | 'global';
  featureVector: number[];
  modelConfidencePct: number;
  similarPastShots: number;
  learnedAdaptationNote: string;
  actionSteps: {
    dial: string;
    value: string;
    reason: string;
    color: 'coral' | 'emerald' | 'indigo' | 'teal' | 'amber';
  }[];
  headline: string;
}

export interface HistoryRecord {
  id: string;
  createdAtMs: number;
  mode: ShootMode;
  videoFps?: VideoFps;
  durationSec?: number;
  savedToPhotos: boolean;
  thumbnail?: string;
  cameraId: string;
  cameraName: string;
  probeCount: number;
  zoomsUsed: number[];
  phoneReadings: {
    ev100: number;
    iso: number;
    shutterSeconds: number;
    aperture: number;
    kelvin: number;
  };
  recommendation: MultiShotRecommendation;
  feedbackApplied?: FeedbackKind;
}

const MODEL_KEY = 'opticsense_self_learning_model_v3';
const HISTORY_KEY = 'opticsense_history_records_v3';

export const SCENE_DIMENSION_META: Record<SceneDimension, { label: string; color: string }> = {
  people: { label: 'People', color: '#E86F4A' },
  night: { label: 'Night', color: '#6B4E9B' },
  nature: { label: 'Nature & Hills', color: '#2A9D6F' },
  water: { label: 'Water & Sky', color: '#1E8C88' },
  wildlife: { label: 'Wildlife / Motion', color: '#D98A2B' },
  indoor: { label: 'Indoor Warm', color: '#C85A53' },
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function dot(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) s += a[i] * b[i];
  return s;
}

function cosineSim(a: number[], b: number[]): number {
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    ab += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  const denom = Math.sqrt(aa * bb);
  return denom > 1e-6 ? ab / denom : 0;
}

export function createInitialModel(): SelfLearningModelState {
  return {
    version: 3,
    totalProbesAnalyzed: 0,
    totalSessionsLearned: 0,
    totalFeedbackUpdates: 0,
    wAperture: new Array(12).fill(0),
    wShutter: new Array(12).fill(0),
    wEv: new Array(12).fill(0),
    wWb: new Array(12).fill(0),
    memory: [],
    sceneCalibration: {
      people: 1,
      night: 1,
      nature: 1,
      water: 1,
      wildlife: 1,
      indoor: 1,
    },
  };
}

function isFeatureVector(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === 12 && value.every(Number.isFinite);
}

export function loadLearningModel(): SelfLearningModelState {
  try {
    const raw = localStorage.getItem(MODEL_KEY);
    if (!raw) return createInitialModel();
    const parsed = JSON.parse(raw) as Partial<SelfLearningModelState>;
    const model = { ...createInitialModel(), ...parsed };
    if (![model.wAperture, model.wShutter, model.wEv, model.wWb].every(isFeatureVector) ||
        ![model.totalFeedbackUpdates, model.totalSessionsLearned, model.totalProbesAnalyzed].every(Number.isFinite) ||
        !Array.isArray(model.memory) ||
        !Object.keys(SCENE_DIMENSION_META).every(key => Number.isFinite(model.sceneCalibration?.[key as SceneDimension]))) {
      return createInitialModel();
    }
    model.memory = model.memory.filter(entry => isFeatureVector(entry?.features) &&
      [entry.apertureDeltaStops, entry.shutterDeltaStops, entry.evDeltaStops, entry.wbDeltaK].every(Number.isFinite)
    ).slice(0, 120);
    return model;
  } catch {
    return createInitialModel();
  }
}

export function saveLearningModel(model: SelfLearningModelState): void {
  try {
    localStorage.setItem(MODEL_KEY, JSON.stringify({ ...model, memory: model.memory.slice(0, 120) }));
  } catch {
    // Ignore private mode storage errors
  }
}

export function loadHistoryRecords(): HistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Keep valid shoots accessible if a single entry is incomplete or obsolete.
    return parsed.filter((item: HistoryRecord) => {
      const rec = item?.recommendation;
      return typeof item?.id === 'string' && Number.isFinite(item.createdAtMs) &&
        (item.mode === 'photo' || item.mode === 'video') && typeof item.cameraId === 'string' &&
        typeof item.cameraName === 'string' && item.phoneReadings && Array.isArray(item.zoomsUsed) &&
        Array.isArray(rec?.probes) && isFeatureVector(rec.featureVector) &&
        Array.isArray(rec.dominantDimensions) && rec.dominantDimensions.every(d =>
          d && Object.hasOwn(SCENE_DIMENSION_META, d.key) && Number.isFinite(d.pct)
        );
    }).slice(0, 60);
  } catch {
    return [];
  }
}

export function saveHistoryRecords(records: HistoryRecord[]): void {
  try {
    // Privacy guarantee: NEVER persist photos or image thumbnails — only numeric telemetry & optical learnings!
    const trimmed = records.slice(0, 60).map((r) => ({
      ...r,
      thumbnail: undefined,
      recommendation: {
        ...r.recommendation,
        probes: r.recommendation.probes.map((p) => ({ ...p, thumbnail: undefined })),
      },
    }));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota
  }
}

/**
 * Extracts a continuous multi-label SceneMix from raw pixel spectral ratios,
 * exposure EV100, Kelvin, motion, and Apple Vision observations.
 * Can detect pure scenes OR any simultaneous mix of all 6 dimensions!
 */
export function inferSceneMix(
  frame: LiveFrameData,
  vision: LiveVisionData,
  model: SelfLearningModelState
): SceneMix {
  const ev = typeof frame.ev100 === 'number' && Number.isFinite(frame.ev100) ? frame.ev100 : 2 + frame.mean * 12;
  const kelvin = frame.kelvin ?? 5400;
  const green = frame.greenRatio ?? 0.14;
  const blueCyan = frame.blueCyanRatio ?? 0.18;
  const warm = frame.warmRatio ?? 0.15;
  const topSky = frame.topSkyLuma ?? 0.5;
  const botLuma = frame.bottomLuma ?? 0.4;
  const subjectMotion = Math.max(0, frame.motion - frame.gyro * 0.045);

  const labelScore = (re: RegExp) =>
    vision.labels.reduce((acc, l) => (re.test(l.id.toLowerCase()) ? Math.max(acc, l.confidence) : acc), 0);

  const faceCount = vision.faces.length;
  const humanCount = Math.max(faceCount, vision.humans.length);

  // Continuous evidence scores (no hard binary walls!)
  const peopleRaw =
    clamp(
      (humanCount > 0 ? 0.55 + Math.min(0.45, humanCount * 0.14) : 0) +
        labelScore(/\b(person|people|portrait|crowd|group|face|human)\b/) * 0.5,
      0,
      1
    ) * model.sceneCalibration.people;

  const nightRaw =
    clamp(
      sigmoid((5.2 - ev) * 0.72) * 0.85 +
        (frame.clipLow > 0.18 ? 0.25 : 0) +
        labelScore(/\b(night|dark|star|astro|neon|evening|dusk)\b/) * 0.45,
      0,
      1
    ) * model.sceneCalibration.night;

  const natureRaw =
    clamp(
      green * 1.65 +
        Math.max(0, topSky - botLuma) * 0.45 +
        labelScore(/\b(mountain|hill|forest|tree|park|nature|landscape|meadow|grass|valley|outdoor|flower)\b/) * 0.75,
      0,
      1
    ) * model.sceneCalibration.nature;

  const waterRaw =
    clamp(
      blueCyan * 1.35 +
        (botLuma > 0.45 && blueCyan > 0.2 ? 0.25 : 0) +
        (subjectMotion > 0.025 && blueCyan > 0.18 ? 0.2 : 0) +
        labelScore(/\b(water|waterfall|river|lake|ocean|sea|stream|rain|fountain|beach|coast)\b/) * 0.82,
      0,
      1
    ) * model.sceneCalibration.water;

  const wildlifeRaw =
    clamp(
      (vision.animals.length > 0 ? 0.82 : 0) +
        clamp(subjectMotion * 7.5, 0, 0.72) +
        labelScore(/\b(bird|animal|dog|cat|wildlife|deer|fox|horse|sport|athlete|runner)\b/) * 0.8,
      0,
      1
    ) * model.sceneCalibration.wildlife;

  const indoorRaw =
    clamp(
      sigmoid((4400 - kelvin) / 650) * 0.55 * (ev > 2.5 && ev < 9.5 ? 1 : 0.4) +
        warm * 0.75 * (topSky < 0.55 ? 1 : 0.3) +
        labelScore(/\b(indoor|room|restaurant|cafe|candle|building|interior|stage|concert)\b/) * 0.65,
      0,
      1
    ) * model.sceneCalibration.indoor;

  return {
    people: Number(clamp(peopleRaw, 0, 1).toFixed(3)),
    night: Number(clamp(nightRaw, 0, 1).toFixed(3)),
    nature: Number(clamp(natureRaw, 0, 1).toFixed(3)),
    water: Number(clamp(waterRaw, 0, 1).toFixed(3)),
    wildlife: Number(clamp(wildlifeRaw, 0, 1).toFixed(3)),
    indoor: Number(clamp(indoorRaw, 0, 1).toFixed(3)),
  };
}

/**
 * Dynamically decides HOW MANY probe shots to take and AT WHICH ZOOMS / MM
 * based on the live scene mix and hardware zoom range (no rigid single-shot assumption!).
 */
export function planAdaptiveProbeSequence(
  initialFrame: LiveFrameData,
  initialVision: LiveVisionData,
  model: SelfLearningModelState,
  minZoom = 0.5,
  maxZoom = 3.0
): AdaptiveProbePlan {
  const mix = inferSceneMix(initialFrame, initialVision, model);
  const canWide = minZoom <= 0.65;
  const canTele = maxZoom >= 2.8;
  const steps: { zoom: number; eqFocalMm: number; purpose: string }[] = [];

  const activeDims = (Object.entries(mix) as [SceneDimension, number][])
    .filter(([, v]) => v >= 0.28)
    .sort((a, b) => b[1] - a[1]);

  // 1. Wide context probe when nature / hills / water / multi-element scene is detected
  if (mix.nature > 0.32 || mix.water > 0.32 || activeDims.length >= 3) {
    const z = canWide ? 0.5 : 1.0;
    steps.push({
      zoom: z,
      eqFocalMm: Math.round(24 * z),
      purpose: 'Wide vista, sky & horizon dynamic range',
    });
  }

  // 2. Primary 1x baseline metering probe
  steps.push({
    zoom: 1.0,
    eqFocalMm: 24,
    purpose: 'Primary 24mm EV100, color & subject layout',
  });

  // 3. Mid-tele 2x probe for face depth spread, texture detail & highlight check
  steps.push({
    zoom: Math.min(maxZoom, 2.0),
    eqFocalMm: 48,
    purpose: mix.people > 0.35 ? 'Face depth spread & eye sharpness' : 'Midground detail & contrast check',
  });

  // 4. Telephoto 3x reach probe for wildlife, distant hills, or portraits
  if (canTele && (mix.wildlife > 0.25 || mix.people > 0.3 || mix.nature > 0.4)) {
    steps.push({
      zoom: Math.min(maxZoom, 3.0),
      eqFocalMm: 77,
      purpose: mix.wildlife > 0.25 ? 'Wildlife reach & wing speed check' : 'Background compression & bokeh reach',
    });
  }

  // 5. Extra temporal stability / motion probe in night, water, or high-motion mixes
  if (mix.night > 0.35 || mix.water > 0.35 || mix.wildlife > 0.35 || activeDims.length >= 3) {
    steps.push({
      zoom: 1.0,
      eqFocalMm: 24,
      purpose: mix.night > 0.35 ? 'Low-light noise & gyro shake sample' : 'Temporal water/subject motion delta',
    });
  }

  const labelList =
    activeDims.length > 0
      ? activeDims.slice(0, 3).map(([k]) => SCENE_DIMENSION_META[k].label).join(' + ')
      : 'Balanced Scene';

  const zoomList = steps.map((s) => `${s.eqFocalMm}mm`).join(' → ');
  return {
    shotCount: steps.length,
    steps,
    rationale: `Detected ${labelList} → capturing ${steps.length} probes (${zoomList}) to measure real lighting, depth spread & motion.`,
    initialMix: mix,
  };
}

/** Extracts normalized 12D optical feature vector for the self-learning SGD & k-NN engine */
export function buildFeatureVector(
  ev: number,
  drStops: number,
  motion: number,
  gyro: number,
  kelvin: number,
  mix: SceneMix,
  depthSpread: number,
  clipHigh: number
): number[] {
  return [
    clamp((ev + 6) / 22, 0, 1),
    clamp(drStops / 14, 0, 1),
    clamp(motion * 8, 0, 1),
    clamp(gyro / 1.2, 0, 1),
    clamp((kelvin - 2400) / 6600, 0, 1),
    mix.people,
    mix.night,
    mix.nature,
    mix.water,
    mix.wildlife,
    clamp(depthSpread, 0, 1),
    clamp(clipHigh * 8, 0, 1),
  ];
}

/**
 * Fuses N multi-zoom optical probe captures + queries the On-Device Self-Learning Model
 * (SGD weights + cosine-similarity k-NN over your past rated shots) to compute
 * continuous, camera-tailored recommendations with ZERO hardcoded lookup presets!
 */
export function fuseProbesAndSolve(
  probes: OpticalProbeSample[],
  camera: SonyCameraSpec,
  shootMode: ShootMode,
  videoFps: VideoFps,
  model: SelfLearningModelState,
  gear?: UserGear
): MultiShotRecommendation {
  const safeProbes = probes.length > 0 ? probes : [];
  const n = Math.max(1, safeProbes.length);

  // 1. Fuse multi-shot SceneMix across ALL probes (mean + max emphasis for rare subjects caught on telephoto!)
  const avgMix: SceneMix = { people: 0, night: 0, nature: 0, water: 0, wildlife: 0, indoor: 0 };
  const maxMix: SceneMix = { people: 0, night: 0, nature: 0, water: 0, wildlife: 0, indoor: 0 };

  for (const p of safeProbes) {
    (Object.keys(avgMix) as SceneDimension[]).forEach((k) => {
      avgMix[k] += p.sceneMix[k] / n;
      maxMix[k] = Math.max(maxMix[k], p.sceneMix[k]);
    });
  }

  const sceneMix: SceneMix = {
    people: Number(clamp(avgMix.people * 0.55 + maxMix.people * 0.45, 0, 1).toFixed(3)),
    night: Number(clamp(avgMix.night * 0.7 + maxMix.night * 0.3, 0, 1).toFixed(3)),
    nature: Number(clamp(avgMix.nature * 0.65 + maxMix.nature * 0.35, 0, 1).toFixed(3)),
    water: Number(clamp(avgMix.water * 0.65 + maxMix.water * 0.35, 0, 1).toFixed(3)),
    wildlife: Number(clamp(avgMix.wildlife * 0.5 + maxMix.wildlife * 0.5, 0, 1).toFixed(3)),
    indoor: Number(clamp(avgMix.indoor * 0.7 + maxMix.indoor * 0.3, 0, 1).toFixed(3)),
  };

  // Normalize dominant mix percentages so up to all 5 simultaneous dimensions display and sum to 100%
  const rawEntries = (Object.entries(sceneMix) as [SceneDimension, number][])
    .filter(([, v]) => v >= 0.16)
    .sort((a, b) => b[1] - a[1]);
  const sliced = rawEntries.slice(0, 5);
  const topSum = sliced.reduce((s, [, v]) => s + v, 0) || 1;
  const dominantDimensions =
    sliced.length > 0
      ? sliced.map(([key, v]) => ({
          key,
          label: SCENE_DIMENSION_META[key].label,
          pct: Math.round((v / topSum) * 100),
        }))
      : [{ key: 'nature' as SceneDimension, label: 'Balanced Daylight', pct: 100 }];

  const mixSummary = dominantDimensions.map((d) => `${d.pct}% ${d.label}`).join(' · ');

  // 2. Fuse physical light, contrast, motion, gyro, color & depth spread across all probes
  const evValues = safeProbes
    .map((p) =>
      typeof p.frame.ev100 === 'number' && Number.isFinite(p.frame.ev100)
        ? p.frame.ev100
        : 2 + p.frame.mean * 12
    )
    .sort((a, b) => a - b);
  const medianEV = evValues[Math.floor(evValues.length / 2)] ?? 10.5;
  const maxClipHigh = Math.max(...safeProbes.map((p) => p.frame.clipHigh), 0);
  const avgClipLow = safeProbes.reduce((s, p) => s + p.frame.clipLow, 0) / n;
  // Highlight-protect fused EV when bright sky/water clips on wide probe
  const measuredEV = Number(clamp(medianEV + (maxClipHigh > 0.05 ? 0.45 : 0), -7, 16).toFixed(1));

  const kelvins = safeProbes.map((p) => p.frame.kelvin ?? 5400);
  const measuredKelvin = Math.round(kelvins.reduce((s, v) => s + v, 0) / n);

  const avgSpan = safeProbes.reduce((s, p) => s + (p.frame.p98 - p.frame.p02), 0) / n;
  const measuredDRStops = Number(
    clamp(5.5 + avgSpan * 5.8 + (maxClipHigh + avgClipLow) * 6.5, 5, 14.5).toFixed(1)
  );

  const peakMotion = Math.max(
    ...safeProbes.map((p) => Math.max(0, p.frame.motion - p.frame.gyro * 0.045)),
    0
  );
  const avgGyro = safeProbes.reduce((s, p) => s + p.frame.gyro, 0) / n;

  // Measure real optical depth spread from:
  // (a) Multiple face box size variance (front row vs back row!), (b) hardware lensPosition spread across zooms, (c) nature+water depth!
  let maxFaces = 0;
  let faceAreaVariance = 0;
  for (const p of safeProbes) {
    const count = Math.max(p.vision.faces.length, p.vision.humans.length);
    if (count > maxFaces) maxFaces = count;
    if (p.vision.faces.length >= 2) {
      const areas = p.vision.faces.map((f) => f.w * f.h).sort((a, b) => a - b);
      const ratio = areas[areas.length - 1] / Math.max(0.001, areas[0]);
      faceAreaVariance = Math.max(faceAreaVariance, clamp((ratio - 1.1) / 1.4, 0, 1));
    }
  }
  const lensPositions = safeProbes
    .map((p) => p.frame.lensPosition)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const lensRange =
    lensPositions.length >= 2 ? Math.max(...lensPositions) - Math.min(...lensPositions) : 0;

  const isMultiPersonGroup = maxFaces >= 3;
  const isSoloPortrait = maxFaces === 1 && sceneMix.people > 0.45 && sceneMix.nature < 0.45;
  const measuredDepthSpread = Number(
    clamp(
      (isMultiPersonGroup ? 0.58 + faceAreaVariance * 0.32 : 0) +
        lensRange * 0.65 +
        sceneMix.nature * 0.46 +
        sceneMix.water * 0.25 -
        (isSoloPortrait ? 0.38 : 0),
      0,
      1
    ).toFixed(2)
  );

  // 3. Evaluate which captured zoom level framed the scene best!
  let bestProbe = safeProbes[0];
  let bestFrameScore = -1;
  for (const p of safeProbes) {
    const subjects = [...p.vision.faces, ...p.vision.animals];
    let score = 0.5 + (p.frame.edgeEnergy ?? 0.2) * 0.4 - p.frame.clipHigh * 0.6;
    if (subjects.length > 0) {
      const totalArea = subjects.reduce((s, b) => s + b.w * b.h, 0);
      // Golden framing fill: subjects occupy 14%..46% of frame
      const fillFitness = 1 - Math.abs(totalArea - 0.28) * 1.8;
      score += clamp(fillFitness, -0.4, 1.2);
    } else if (sceneMix.nature > 0.4 || sceneMix.water > 0.4) {
      // Wide probes score higher for sweeping hills/parks/water
      score += p.zoom <= 1.0 ? 0.7 : -0.2 * p.zoom;
    }
    if (score > bestFrameScore) {
      bestFrameScore = score;
      bestProbe = p;
    }
  }
  const bestProbeZoom = bestProbe?.zoom ?? 1.0;

  // 4. Query On-Device Self-Learning Model (12D SGD weights + cosine k-NN memory retrieval!)
  const featureVector = buildFeatureVector(
    measuredEV,
    measuredDRStops,
    peakMotion,
    avgGyro,
    measuredKelvin,
    sceneMix,
    measuredDepthSpread,
    maxClipHigh
  );

  let learnedApertureStops = clamp(dot(model.wAperture, featureVector), -2.0, 2.0);
  let learnedShutterStops = clamp(dot(model.wShutter, featureVector), -2.0, 2.0);
  let learnedEvStops = clamp(dot(model.wEv, featureVector), -1.5, 1.5);
  let learnedWbK = clamp(dot(model.wWb, featureVector) * 1200, -1200, 1200);

  // Cosine-similarity k-NN over past rated shots
  const scoredNeighbors = model.memory
    .map((m) => ({ m, sim: cosineSim(featureVector, m.features) }))
    .filter((x) => x.sim >= 0.72)
    .sort((a, b) => b.sim - a.sim)
    .slice(0, 4);

  if (scoredNeighbors.length > 0) {
    let wSum = 0;
    let knnAp = 0;
    let knnSh = 0;
    let knnEv = 0;
    let knnWb = 0;
    for (const { m, sim } of scoredNeighbors) {
      const w = Math.pow(sim, 3);
      wSum += w;
      knnAp += m.apertureDeltaStops * w;
      knnSh += m.shutterDeltaStops * w;
      knnEv += m.evDeltaStops * w;
      knnWb += m.wbDeltaK * w;
    }
    if (wSum > 0) {
      learnedApertureStops = clamp(learnedApertureStops * 0.55 + (knnAp / wSum) * 0.45, -2.0, 2.0);
      learnedShutterStops = clamp(learnedShutterStops * 0.55 + (knnSh / wSum) * 0.45, -2.0, 2.0);
      learnedEvStops = clamp(learnedEvStops * 0.55 + (knnEv / wSum) * 0.45, -1.5, 1.5);
      learnedWbK = clamp(learnedWbK * 0.55 + (knnWb / wSum) * 0.45, -1200, 1200);
    }
  }

  // 5. Continuous Physics Solver (ZERO hardcoded scenario lookup table!)
  // (a) Target equivalent focal length blended continuously from winning probe + scene mix
  const baseEqFocal =
    (bestProbe?.eqFocalMm ?? 24) * 0.55 +
    (sceneMix.wildlife * 180 +
      (isSoloPortrait ? 85 : sceneMix.people * 42) +
      sceneMix.nature * 20 +
      sceneMix.water * 26 +
      sceneMix.night * 24 +
      sceneMix.indoor * 35) /
      Math.max(0.55, sceneMix.wildlife + sceneMix.people + sceneMix.nature + sceneMix.water + sceneMix.night + sceneMix.indoor) *
      0.45;
  const rawFocalMm = Math.round(clamp(baseEqFocal / camera.cropFactor, 12, 300));
  // Snap to nearest lens the user actually owns (if gear is provided)
  const ownedFocalMm = gear && gear.lenses.length > 0
    ? snapToOwnedFocalLength(rawFocalMm, gear, camera.cropFactor)
    : null;
  const focalLengthMm = ownedFocalMm ?? rawFocalMm;

  // (b) Continuous Aperture derived from depth spread, light scarcity, bokeh desire & learned model bias
  const rawApertureLog2 =
    Math.log2(1.4) +
    measuredDepthSpread * 2.55 +
    sceneMix.nature * 0.65 -
    sceneMix.night * 1.15 -
    sceneMix.indoor * 0.55 -
    (isSoloPortrait ? 0.85 : 0) +
    (measuredEV > 13.5 ? 0.5 : 0) +
    learnedApertureStops * 0.5;
  const idealApertureUnclamped = Number(clamp(Math.pow(2, rawApertureLog2), 1.4, 16).toFixed(1));

  // Smart Fast-Prime Upgrade: if the scene wants wide aperture (low light / bokeh) and our initial focal length
  // landed on a slower zoom (e.g. f/3.5), check if the user carries a noticeably faster lens within ~1.85× reach!
  let finalFocalMm = focalLengthMm;
  let ownedLensMatch = gear && gear.lenses.length > 0
    ? findBestOwnedLensAtFocal(finalFocalMm, gear)
    : null;
  let lensMaxAperture = gear && gear.lenses.length > 0
    ? getWidestApertureAtFocal(finalFocalMm, gear)
    : 1.4;
  let upgradedToFastPrime = false;

  if (gear && gear.lenses.length > 1 && idealApertureUnclamped < lensMaxAperture - 0.7) {
    let bestFastCandidate: { focalMm: number; lens: typeof gear.lenses[number] } | null = null;
    for (const candidate of gear.lenses) {
      if (candidate.maxAperture >= lensMaxAperture - 0.5) continue;
      const candFocal = candidate.zoomMaxMm
        ? Math.round(clamp(rawFocalMm, candidate.focalLengthMm, candidate.zoomMaxMm))
        : candidate.focalLengthMm;
      const ratio = Math.max(candFocal, rawFocalMm) / Math.max(1, Math.min(candFocal, rawFocalMm));
      if (ratio <= 2.35) {
        if (!bestFastCandidate || candidate.maxAperture < bestFastCandidate.lens.maxAperture) {
          bestFastCandidate = { focalMm: candFocal, lens: candidate };
        }
      }
    }
    if (bestFastCandidate) {
      finalFocalMm = bestFastCandidate.focalMm;
      ownedLensMatch = { lens: bestFastCandidate.lens, maxAperture: bestFastCandidate.lens.maxAperture };
      lensMaxAperture = bestFastCandidate.lens.maxAperture;
      upgradedToFastPrime = true;
    }
  }

  const finalEffectiveFocalMm = Math.round(finalFocalMm * camera.cropFactor);
  // Gear floor: can't open wider than the actual lens allows
  let aperture = Number(clamp(Math.pow(2, rawApertureLog2), lensMaxAperture, 16).toFixed(1));
  const apertureFlooredByLens = Boolean(gear && gear.lenses.length > 0 && idealApertureUnclamped < lensMaxAperture - 0.05);

  // (c) Continuous Shutter Speed derived from 180° cinema rule OR subject velocity + IBIS + gyro + star rule
  const fastestShutter = getFastestShutterSeconds(camera, camera.hasGlobalShutter ? 'global' : camera.maxMechShutterDenom > 0 ? 'mechanical' : 'electronic');
  const ibisGain = camera.ibisStops > 0 ? Math.pow(2, camera.ibisStops * 0.62) : 1;
  const handheldSafe = Math.min(1.0, (1 / Math.max(18, finalEffectiveFocalMm)) * ibisGain / (1 + avgGyro * 1.35));

  const userHasTripod = gear ? hasTripod(gear) : true; // assume tripod available if no gear configured
  let shutterSeconds: number;
  let tripodRecommended = false;

  if (shootMode === 'video') {
    shutterSeconds = videoFps === 24 ? 1 / 50 : videoFps === 30 ? 1 / 60 : 1 / 125;
  } else if (measuredEV <= -1.5) {
    // Pitch dark / Astro continuous star-trail limit
    shutterSeconds = Number(clamp(400 / Math.max(16, finalEffectiveFocalMm), 2, 20).toFixed(1));
    tripodRecommended = userHasTripod;
  } else {
    // Continuous motion-freeze denominator scaled sensibly by light headroom so dusk/night doesn't force ISO 32000
    const lightMotionScale = clamp((measuredEV - 1) / 9, 0.28, 1.0);
    const freezeDenom =
      70 +
      (peakMotion * 9500 + sceneMix.wildlife * 950) * lightMotionScale +
      sceneMix.people * 95 +
      sceneMix.indoor * 45;
    const motionShutter = 1 / clamp(freezeDenom, 60, 4000);
    // Apply learned shutter bias (negative stops = faster shutter)
    const biased = Math.min(handheldSafe, motionShutter) * Math.pow(2, learnedShutterStops);
    shutterSeconds = clamp(biased, fastestShutter, 15);
    // Smooth water option if static tripod-worthy bright waterfall with low people/wildlife
    if (sceneMix.water > 0.55 && sceneMix.people < 0.2 && sceneMix.wildlife < 0.25 && avgGyro < 0.15 && userHasTripod) {
      shutterSeconds = 0.5;
      tripodRecommended = true;
    }
    if (shutterSeconds > handheldSafe * 1.25) tripodRecommended = true;
  }

  // Format crisp continuous shutter step (clean reciprocal or decimal)
  shutterSeconds =
    shutterSeconds >= 1
      ? Number(shutterSeconds.toFixed(1))
      : shutterSeconds >= 0.35
      ? Number(shutterSeconds.toFixed(2))
      : 1 / Math.max(2, Math.round(1 / shutterSeconds));

  // (d) Exact Analytical ISO + Automatic ND Filter calculation
  const targetEV = measuredEV - learnedEvStops;
  const solveIso = (nVal: number, tVal: number, sceneEv: number) =>
    100 * Math.pow(2, Math.log2((nVal * nVal) / tVal) - sceneEv);

  let ndFilterStops: NDFilter = 0;
  let missingNdFilterNote = false;
  const ownedNdStops = gear ? getAvailableNdStops(gear) : null;
  let rawIso = solveIso(aperture, shutterSeconds, targetEV);

  if (rawIso < camera.nativeIsoMin * 0.75) {
    if (shootMode === 'video' || (sceneMix.water > 0.55 && shutterSeconds >= 0.25)) {
      const excess = Math.log2(camera.nativeIsoMin / Math.max(1, rawIso));
      const idealNd: NDFilter = excess >= 4.2 ? 6 : excess >= 1.4 ? 3 : 0;
      if (ownedNdStops === null) {
        ndFilterStops = idealNd;
      } else if (idealNd > 0) {
        if (ownedNdStops.length === 0) {
          ndFilterStops = 0;
          missingNdFilterNote = true;
        } else {
          // Pick closest owned ND stop mapped cleanly onto NDFilter (0 | 3 | 6)
          const has6 = ownedNdStops.some((s) => s >= 5);
          const has3 = ownedNdStops.some((s) => s >= 2 && s <= 4);
          if (idealNd === 6) {
            ndFilterStops = has6 ? 6 : has3 ? 3 : 0;
          } else {
            ndFilterStops = has3 ? 3 : has6 ? 6 : 0;
          }
          if (ndFilterStops === 0) missingNdFilterNote = true;
        }
      }
      rawIso = solveIso(aperture, shutterSeconds, targetEV - ndFilterStops);
      if (rawIso < camera.nativeIsoMin * 0.75 && aperture < 16) {
        aperture = Number(clamp(aperture * Math.sqrt(camera.nativeIsoMin / Math.max(1, rawIso)), lensMaxAperture, 16).toFixed(1));
        rawIso = solveIso(aperture, shutterSeconds, targetEV - ndFilterStops);
      }
    } else {
      const neededT = (aperture * aperture) / (Math.pow(2, targetEV) * (camera.nativeIsoMin / 100));
      shutterSeconds = clamp(neededT, fastestShutter, 15);
      shutterSeconds =
        shutterSeconds >= 1
          ? Number(shutterSeconds.toFixed(1))
          : 1 / Math.max(2, Math.round(1 / shutterSeconds));
      rawIso = solveIso(aperture, shutterSeconds, targetEV);
      if (rawIso < camera.nativeIsoMin * 0.75) {
        aperture = Number(
          clamp(Math.sqrt(shutterSeconds * Math.pow(2, targetEV) * (camera.nativeIsoMin / 100)), lensMaxAperture, 16).toFixed(1)
        );
        rawIso = solveIso(aperture, shutterSeconds, targetEV);
      }
    }
  } else if (rawIso > Math.min(6400, camera.nativeIsoMax * 0.45)) {
    // Intelligent low-light trade-off: avoid clamping at max ISO (32,000+) by balancing aperture & shutter first, while NEVER violating owned lens maxAperture!
    const isoComfortCeiling = Math.min(6400, camera.nativeIsoMax * 0.45);
    const minSafeAperture = Math.max(lensMaxAperture, isMultiPersonGroup ? 3.2 : 1.4);
    if (aperture > minSafeAperture) {
      const neededAp = Math.sqrt(
        shutterSeconds * Math.pow(2, targetEV - ndFilterStops) * (isoComfortCeiling / 100)
      );
      aperture = Number(clamp(neededAp, minSafeAperture, aperture).toFixed(1));
      rawIso = solveIso(aperture, shutterSeconds, targetEV - ndFilterStops);
    }
    if (shootMode === 'photo' && rawIso > isoComfortCeiling) {
      // Ease shutter smoothly toward a realistic low-light action/handheld limit (never slower than handheldSafe or 1/160 for moving scenes)
      const slowestAcceptable = Math.min(
        handheldSafe,
        sceneMix.wildlife > 0.35 ? 1 / 250 : sceneMix.people > 0.35 ? 1 / 125 : handheldSafe
      );
      if (shutterSeconds < slowestAcceptable) {
        const neededT =
          (aperture * aperture) /
          (Math.pow(2, targetEV - ndFilterStops) * (isoComfortCeiling / 100));
        shutterSeconds = clamp(neededT, shutterSeconds, slowestAcceptable);
        shutterSeconds =
          shutterSeconds >= 1
            ? Number(shutterSeconds.toFixed(1))
            : 1 / Math.max(2, Math.round(1 / shutterSeconds));
        rawIso = solveIso(aperture, shutterSeconds, targetEV - ndFilterStops);
      }
    }
  }

  let iso = Math.round(clamp(rawIso, camera.nativeIsoMin, camera.nativeIsoMax));
  // Clean musical rounding + Dual Base ISO gravity well
  const isoStep = iso < 200 ? 10 : iso < 1000 ? 25 : iso < 6400 ? 100 : 400;
  iso = Math.max(camera.nativeIsoMin, Math.round(iso / isoStep) * isoStep);
  for (const base of camera.dualBaseIso) {
    if (Math.abs(Math.log2(iso / base)) <= 0.35 && base >= camera.nativeIsoMin && base <= camera.nativeIsoMax) {
      iso = base;
    }
  }

  // (e) Autofocus, Metering, White Balance & Profile
  let afMode: AFMode = 'AF-C';
  let afArea: AFArea = 'Tracking';
  let subjectDetect: SubjectDetect = 'Off';

  if (measuredEV < camera.lowLightEvLimit) {
    afMode = 'MF';
    afArea = 'Center';
  } else if (sceneMix.wildlife >= 0.38) {
    afMode = 'AF-C';
    afArea = 'Tracking';
    subjectDetect = 'Animal/Bird';
  } else if (sceneMix.people >= 0.35) {
    afMode = isMultiPersonGroup && peakMotion < 0.025 ? 'AF-S' : 'AF-C';
    afArea = isMultiPersonGroup ? 'Wide' : 'Tracking';
    subjectDetect = 'Human';
  } else if (sceneMix.nature >= 0.45 && peakMotion < 0.03) {
    afMode = shootMode === 'video' ? 'AF-C' : 'AF-S';
    afArea = 'Center';
  } else {
    afMode = 'AF-C';
    afArea = 'Zone';
  }

  const meteringMode: MeteringMode = maxClipHigh > 0.035 || measuredDRStops > 10.5 ? 'Highlight' : 'Multi';
  const whiteBalanceK = Math.round(clamp(measuredKelvin + learnedWbK, 2500, 9000) / 50) * 50;
  const ibisRecommended = camera.ibisStops > 0 && !tripodRecommended;
  const shutterType: MultiShotRecommendation['shutterType'] = camera.hasGlobalShutter
    ? 'global'
    : peakMotion > 0.045 && camera.maxMechShutterDenom > 0
    ? 'mechanical'
    : camera.maxMechShutterDenom === 0
    ? 'electronic'
    : 'mechanical';

  const pictureProfile =
    shootMode === 'video'
      ? measuredDRStops > 9.5
        ? `S-Log3 · 10-bit 4:2:2 (Base ISO ${camera.dualBaseIso[1]})`
        : 'S-Cinetone · 10-bit 4:2:2'
      : measuredDRStops > 10
      ? '14-bit RAW · Highlight-Protected'
      : 'RAW + JPEG · Creative Look ST';

  // Confidence grows from multi-shot agreement + self-learning model experience
  const probeBonus = Math.min(18, safeProbes.length * 4.5);
  const learningBonus = Math.min(16, model.totalSessionsLearned * 1.4 + scoredNeighbors.length * 3);
  const modelConfidencePct = Math.min(99, Math.round(64 + probeBonus + learningBonus));

  const learnedAdaptationNote =
    scoredNeighbors.length > 0
      ? `Adapted from ${scoredNeighbors.length} similar past shoot${scoredNeighbors.length > 1 ? 's' : ''} (${Math.round(scoredNeighbors[0].sim * 100)}% match)`
      : model.totalFeedbackUpdates > 0
      ? `Personalized using ${model.totalFeedbackUpdates} prior feedback adjustments`
      : `Fresh physics model from ${safeProbes.length} live probes — rate this shot to train your style`;

  const gearSnapped = ownedFocalMm !== null && ownedFocalMm !== rawFocalMm;
  const lensLabel = ownedLensMatch
    ? `${ownedLensMatch.lens.name}${ownedLensMatch.tcMultiplier ? ` + ${ownedLensMatch.tcMultiplier}× TC` : ''}`
    : null;
  const actionSteps: MultiShotRecommendation['actionSteps'] = [
    {
      dial: 'Aperture & Lens',
      value: `${formatAperture(aperture)} · ${finalFocalMm}mm`,
      reason: upgradedToFastPrime && lensLabel
        ? `Switched to your faster ${lensLabel} (f/${lensMaxAperture}) for cleaner low-light & bokeh (${finalEffectiveFocalMm}mm eq).`
        : gearSnapped
        ? `Snapped from ideal ${rawFocalMm}mm to your nearest owned lens (${finalFocalMm}mm · ${finalEffectiveFocalMm}mm eq${lensLabel ? ` on ${lensLabel}` : ''}).`
        : apertureFlooredByLens && lensLabel
        ? `Matched to ${lensLabel} max aperture f/${lensMaxAperture} (${finalEffectiveFocalMm}mm eq on ${camera.sensorFormat}).`
        : measuredDepthSpread > 0.55
        ? `Multi-zoom probes measured ${(measuredDepthSpread * 100).toFixed(0)}% depth spread (${finalEffectiveFocalMm}mm eq${lensLabel ? ` · ${lensLabel}` : ''}).`
        : `Optimal separation & light intake for ${mixSummary.toLowerCase()}${lensLabel ? ` on ${lensLabel}` : ''}.`,
      color: 'coral',
    },
    {
      dial: shootMode === 'video' ? `180° Cinema (${videoFps}p)` : 'Shutter Speed',
      value: `${formatShutter(shutterSeconds)}${ndFilterStops > 0 ? ` + ND${ndFilterStops === 6 ? '64' : '8'}` : ''}`,
      reason:
        shootMode === 'video'
          ? ndFilterStops > 0
            ? `Uses your owned ND${ndFilterStops === 6 ? '64' : '8'} to hold 180° shutter in ${measuredEV} EV light.`
            : missingNdFilterNote
            ? `No ND filter in My Gear Bag — stopped down to ${formatAperture(aperture)} to hold 180° shutter.`
            : 'Smooth natural film cadence matched to frame rate.'
          : tripodRecommended
          ? `Long exposure exceeds handheld ${formatShutter(handheldSafe)} limit — mount on your tripod.`
          : `Measured motion ${(peakMotion * 100).toFixed(1)}% & gyro ${avgGyro.toFixed(2)} rad/s safe with ${camera.ibisStops}-stop IBIS.`,
      color: 'emerald',
    },
    {
      dial: 'ISO & Dynamic Range',
      value: `ISO ${iso} · ${meteringMode}`,
      reason:
        iso === camera.dualBaseIso[0] || iso === camera.dualBaseIso[1]
          ? `Lands cleanly on ${camera.shortName}’s Dual Base ISO across ${measuredDRStops} EV contrast.`
          : `Exact exposure for ${measuredEV} EV measured across ${safeProbes.length} zooms.`,
      color: 'indigo',
    },
    {
      dial: 'Autofocus & Color',
      value: `${afMode} ${afArea} · ${whiteBalanceK}K`,
      reason:
        afMode === 'MF'
          ? `Measured ${measuredEV} EV is darker than ${camera.shortName}’s ${camera.lowLightEvLimit} EV AF floor.`
          : subjectDetect !== 'Off'
          ? `${camera.hasAIChip ? 'Sony AI chip' : 'Eye AF'} tracks ${subjectDetect.toLowerCase()} across mixed layers.`
          : `Color calibrated from live ${measuredKelvin}K sensor readings.`,
      color: 'teal',
    },
  ];

  const headline = `Set ${camera.shortName} to ${formatAperture(aperture)} · ${formatShutter(shutterSeconds)} · ISO ${iso}`;

  return {
    shootMode,
    videoFps,
    probes: safeProbes,
    sceneMix,
    mixSummary,
    dominantDimensions,
    measuredEV,
    measuredKelvin,
    measuredDRStops,
    measuredDepthSpread,
    measuredMotion: Number(peakMotion.toFixed(4)),
    bestProbeZoom,
    aperture,
    shutterSeconds,
    iso,
    focalLengthMm: finalFocalMm,
    effectiveFocalMm: finalEffectiveFocalMm,
    afMode,
    afArea,
    subjectDetect,
    meteringMode,
    whiteBalanceK,
    ndFilterStops,
    ibisRecommended,
    tripodRecommended,
    pictureProfile,
    shutterType,
    featureVector,
    modelConfidencePct,
    similarPastShots: scoredNeighbors.length,
    learnedAdaptationNote,
    actionSteps,
    headline,
  };
}

/**
 * Self-Learning Update #1: Automatic self-training when a multi-shot session finishes
 * (records probes analyzed and updates running experience counters).
 */
export function recordSelfLearningObservation(
  model: SelfLearningModelState,
  rec: MultiShotRecommendation,
  cameraId: string
): SelfLearningModelState {
  const next: SelfLearningModelState = {
    ...model,
    totalProbesAnalyzed: model.totalProbesAnalyzed + rec.probes.length,
    totalSessionsLearned: model.totalSessionsLearned + 1,
    memory: [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestampMs: Date.now(),
        features: rec.featureVector,
        sceneMix: rec.sceneMix,
        cameraId,
        mode: rec.shootMode,
        apertureDeltaStops: 0,
        shutterDeltaStops: 0,
        evDeltaStops: 0,
        wbDeltaK: 0,
        rating: 'positive' as const,
      },
      ...model.memory,
    ].slice(0, 120),
  };
  saveLearningModel(next);
  return next;
}

/**
 * Self-Learning Update #2: Real Online Stochastic Gradient Descent (SGD) + Memory Prototype Update!
 * Every tap ("Perfect", "Brighter", "Darker", "More Blur", "Sharper Depth", "Freeze Faster")
 * mathematically shifts the 12D weights so future recommendations evolve to YOUR exact taste & gear.
 */
export function applyFeedbackToLearningModel(
  model: SelfLearningModelState,
  rec: MultiShotRecommendation,
  cameraId: string,
  feedback: FeedbackKind
): SelfLearningModelState {
  const lr = 0.16;
  const f = rec.featureVector;

  let dAp = 0;
  let dSh = 0;
  let dEv = 0;
  const dWb = 0;

  switch (feedback) {
    case 'brighter':
      dEv = 0.5;
      break;
    case 'darker':
      dEv = -0.5;
      break;
    case 'more-blur':
      dAp = -0.65;
      break;
    case 'more-sharp':
      dAp = 0.65;
      break;
    case 'faster-shutter':
      dSh = -0.7;
      break;
    case 'perfect':
      // Reinforce current weights gently with small regularization stability
      break;
  }

  const updateVec = (w: number[], targetDelta: number) =>
    w.map((wi, idx) => Number(clamp(wi * 0.98 + lr * targetDelta * (f[idx] ?? 0), -1.5, 1.5).toFixed(4)));

  const next: SelfLearningModelState = {
    ...model,
    totalFeedbackUpdates: model.totalFeedbackUpdates + 1,
    wAperture: dAp !== 0 ? updateVec(model.wAperture, dAp) : model.wAperture,
    wShutter: dSh !== 0 ? updateVec(model.wShutter, dSh) : model.wShutter,
    wEv: dEv !== 0 ? updateVec(model.wEv, dEv) : model.wEv,
    wWb: dWb !== 0 ? updateVec(model.wWb, dWb) : model.wWb,
    memory: [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestampMs: Date.now(),
        features: f,
        sceneMix: rec.sceneMix,
        cameraId,
        mode: rec.shootMode,
        apertureDeltaStops: dAp,
        shutterDeltaStops: dSh,
        evDeltaStops: dEv,
        wbDeltaK: dWb,
        rating: (feedback === 'perfect' ? 'positive' : 'adjusted') as 'positive' | 'adjusted',
      },
      ...model.memory,
    ].slice(0, 120),
  };

  saveLearningModel(next);
  return next;
}

export function summarizeModelPersonality(model: SelfLearningModelState): string[] {
  const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / Math.max(1, arr.length);
  const notes: string[] = [];
  const evBias = avg(model.wEv);
  const apBias = avg(model.wAperture);
  const shBias = avg(model.wShutter);

  if (evBias > 0.04) notes.push('Leans airy & brighter (+EV bias)');
  else if (evBias < -0.04) notes.push('Protects moody shadows (-EV bias)');
  else notes.push('Neutral balanced exposure curve');

  if (apBias < -0.04) notes.push('Favors creamier shallow bokeh');
  else if (apBias > 0.04) notes.push('Favors crisp front-to-back depth');
  else notes.push('Adaptive depth-of-field solver');

  if (shBias < -0.04) notes.push('Prioritizes faster action-freeze shutter');
  else notes.push('Balances handheld IBIS & clean ISO');

  return notes;
}
