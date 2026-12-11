import type {
  AFArea,
  AFMode,
  CameraSettings,
  MeteringMode,
  NDFilter,
  ScenarioId,
  SonyCameraSpec,
  SubjectDetect,
} from '../types/camera';
import type { LiveFrameData, LiveVisionData } from '../native/liveShootBridge';
import {
  APERTURE_STOPS,
  formatAperture,
  formatShutter,
  getAllowedIsos,
  getAllowedShutters,
} from './optics';

export type ShootMode = 'photo' | 'video';
export type VideoFps = 24 | 30 | 60;

export type DetectedSubjectKind =
  | 'group'
  | 'portrait'
  | 'wildlife'
  | 'action'
  | 'night'
  | 'astro'
  | 'water'
  | 'landscape'
  | 'indoor'
  | 'general';

export interface SubjectClassification {
  kind: DetectedSubjectKind;
  label: string;
  detail: string;
  confidence: number; // 0..1
  suggestedScenarioId: ScenarioId;
}

export interface SonyRecommendation {
  shootMode: ShootMode;
  videoFps: VideoFps;
  subject: SubjectClassification;
  measuredEV: number;
  measuredKelvin: number;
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
  ndAdvice: string;
  ibisRecommended: boolean;
  tripodRecommended: boolean;
  pictureProfile: string;
  shutterType: 'mechanical' | 'electronic' | 'global';
  changesToMake: {
    dial: string;
    value: string;
    reason: string;
    priority: 'accent' | 'sage' | 'warn';
  }[];
  proSummary: string;
}

export interface LiveShootRecord {
  id: string;
  timestamp: string;
  mode: ShootMode;
  videoFps?: VideoFps;
  durationSec?: number;
  savedToPhotos: boolean;
  thumbnail?: string;
  cameraId: string;
  cameraName: string;
  phoneReadings: {
    ev100: number;
    iso: number;
    shutterSeconds: number;
    aperture: number;
    kelvin: number;
    motion: number;
    gyro: number;
  };
  recommendation: SonyRecommendation;
}

export const SUBJECT_OVERRIDE_OPTIONS: { id: DetectedSubjectKind | 'auto'; label: string }[] = [
  { id: 'auto', label: 'Auto Detect' },
  { id: 'portrait', label: 'Portrait' },
  { id: 'group', label: 'Group 4+' },
  { id: 'wildlife', label: 'Wildlife / Pet' },
  { id: 'action', label: 'Fast Action' },
  { id: 'landscape', label: 'Nature / Park' },
  { id: 'water', label: 'Water / Rain' },
  { id: 'indoor', label: 'Indoor Warm' },
  { id: 'night', label: 'Night' },
  { id: 'astro', label: 'Pitch Dark' },
];

function snapNearest(list: number[], target: number): number {
  let best = list[0];
  let bestDiff = Infinity;
  for (const v of list) {
    const d = Math.abs(Math.log2(Math.max(1e-6, v)) - Math.log2(Math.max(1e-6, target)));
    if (d < bestDiff) {
      bestDiff = d;
      best = v;
    }
  }
  return best;
}

export function estimateEVFromFrame(frame: LiveFrameData): number {
  if (typeof frame.ev100 === 'number' && Number.isFinite(frame.ev100)) {
    return Number(Math.max(-7, Math.min(16, frame.ev100)).toFixed(1));
  }
  // Web fallback estimation from mean luminance (maps 0.05..0.95 to EV 2..14)
  const clamped = Math.max(0.03, Math.min(0.97, frame.mean));
  return Number((2 + clamped * 12).toFixed(1));
}

export function classifyLiveSubject(
  frame: LiveFrameData,
  vision: LiveVisionData,
  override: DetectedSubjectKind | 'auto'
): SubjectClassification {
  const ev = estimateEVFromFrame(frame);
  const kelvin = frame.kelvin ?? 5400;
  const faceCount = vision.faces.length;
  const humanCount = Math.max(faceCount, vision.humans.length);
  const animalCount = vision.animals.length;
  const labelString = vision.labels.map((l) => l.id.toLowerCase()).join(' ');

  // Subject motion discounted by camera pan speed (gyro)
  const subjectMotion = Math.max(0, frame.motion - frame.gyro * 0.045);

  const build = (kind: DetectedSubjectKind, detail: string, confidence: number): SubjectClassification => {
    switch (kind) {
      case 'group':
        return { kind, label: 'Group (4+ People)', detail, confidence, suggestedScenarioId: 'group-photo' };
      case 'portrait':
        return { kind, label: 'Portrait / Person', detail, confidence, suggestedScenarioId: 'bokeh-portrait' };
      case 'wildlife':
        return { kind, label: 'Wildlife / Animal', detail, confidence, suggestedScenarioId: 'wildlife-animals' };
      case 'action':
        return { kind, label: 'Fast Motion / Action', detail, confidence, suggestedScenarioId: 'fast-sports' };
      case 'astro':
        return { kind, label: 'Pitch Dark / Night Sky', detail, confidence, suggestedScenarioId: 'pitch-dark-astro' };
      case 'night':
        return { kind, label: 'Night / Low Light', detail, confidence, suggestedScenarioId: 'night-city' };
      case 'water':
        return { kind, label: 'Water / Rain Scene', detail, confidence, suggestedScenarioId: 'flowing-water' };
      case 'landscape':
        return { kind, label: 'Nature / Landscape', detail, confidence, suggestedScenarioId: 'national-parks' };
      case 'indoor':
        return { kind, label: 'Indoor Warm Light', detail, confidence, suggestedScenarioId: 'indoor-candle' };
      default:
        return { kind: 'general', label: 'Everyday Scene', detail, confidence, suggestedScenarioId: 'golden-morning' };
    }
  };

  if (override !== 'auto') {
    return build(override, 'Manual subject target selected', 1);
  }

  if (ev <= -1.5) {
    return build('astro', `Extreme darkness (${ev} EV) detected`, 0.94);
  }
  if (humanCount >= 3) {
    return build('group', `${humanCount} people detected across frame`, 0.95);
  }
  if (animalCount >= 1 || /\b(bird|dog|cat|animal|wildlife|deer|pet|horse|fox)\b/.test(labelString)) {
    const animalName = vision.animals[0]?.label ?? 'Animal';
    return build('wildlife', `${animalName} detected in frame`, 0.92);
  }
  if (subjectMotion > 0.068) {
    return build('action', 'High subject movement detected', 0.88);
  }
  if (humanCount >= 1) {
    return build(
      'portrait',
      faceCount >= 1 ? `${faceCount} face locked by Vision` : 'Person detected in frame',
      0.93
    );
  }
  if (/\b(waterfall|water|river|stream|ocean|rain|lake|fountain|beach)\b/.test(labelString)) {
    return build('water', 'Water / reflective flow detected', 0.86);
  }
  if (ev <= 3.8) {
    return build('night', `Low-light scene (${ev} EV)`, 0.9);
  }
  if (/\b(mountain|forest|tree|sky|park|landscape|hill|nature|plant|flower|outdoor)\b/.test(labelString)) {
    return build('landscape', 'Outdoor nature & distant vista detected', 0.84);
  }
  if (ev <= 8.5 && kelvin <= 4300) {
    return build('indoor', `Warm indoor light (${Math.round(kelvin)}K · ${ev} EV)`, 0.86);
  }
  return build('general', `Balanced ambient light (${ev} EV · ${Math.round(kelvin)}K)`, 0.78);
}

/**
 * Translates real-time iPhone camera metering + Vision subject classification into
 * exact, ready-to-dial camera specs tailored to the user's selected Sony body!
 */
export function buildSonyRecommendation(
  frame: LiveFrameData,
  vision: LiveVisionData,
  camera: SonyCameraSpec,
  shootMode: ShootMode,
  videoFps: VideoFps,
  subjectOverride: DetectedSubjectKind | 'auto'
): SonyRecommendation {
  const ev = estimateEVFromFrame(frame);
  const measuredKelvin = Math.round(Math.max(2500, Math.min(9000, frame.kelvin ?? 5400)));
  const subject = classifyLiveSubject(frame, vision, subjectOverride);
  const isAPS = camera.sensorFormat === 'APS-C';
  const highContrast = frame.clipHigh > 0.04 || frame.p98 - frame.p02 > 0.84;
  const handUnsteady = frame.gyro > 0.32;

  const allowedShutters = getAllowedShutters(
    camera,
    camera.hasGlobalShutter
      ? 'global'
      : camera.maxMechShutterDenom > 0
      ? 'mechanical'
      : 'electronic'
  );
  const allowedIsos = getAllowedIsos(camera);

  // 1. Choose target focal length adjusted for selected Sony sensor crop
  let targetEqFocal = 50;
  switch (subject.kind) {
    case 'group':
      targetEqFocal = 35;
      break;
    case 'portrait':
      targetEqFocal = 85;
      break;
    case 'wildlife':
      targetEqFocal = 200;
      break;
    case 'action':
      targetEqFocal = 105;
      break;
    case 'landscape':
    case 'astro':
      targetEqFocal = 24;
      break;
    case 'water':
    case 'night':
    case 'indoor':
      targetEqFocal = 35;
      break;
    default:
      targetEqFocal = 50;
  }
  const focalLengthMm = Math.max(14, Math.round(targetEqFocal / camera.cropFactor));
  const effectiveFocalMm = Math.round(focalLengthMm * camera.cropFactor);

  // 2. Choose ideal Aperture for subject & light
  let desiredAperture = 4.0;
  switch (subject.kind) {
    case 'group':
      desiredAperture = ev < 6 ? 5.6 : 8.0;
      break;
    case 'portrait':
      desiredAperture = 1.8;
      break;
    case 'wildlife':
      desiredAperture = 4.0;
      break;
    case 'action':
      desiredAperture = 2.8;
      break;
    case 'landscape':
      desiredAperture = ev < 8 ? 5.6 : 11;
      break;
    case 'water':
      desiredAperture = shootMode === 'video' ? 4.0 : 8.0;
      break;
    case 'night':
    case 'astro':
    case 'indoor':
      desiredAperture = 1.8;
      break;
    default:
      desiredAperture = ev > 12 ? 5.6 : 2.8;
  }
  let aperture = snapNearest(APERTURE_STOPS, desiredAperture);

  // 3. Choose ideal Shutter Speed (Photo vs Video 180-degree rule!)
  const ibisGain = camera.ibisStops > 0 ? Math.pow(2, camera.ibisStops * 0.62) : 1;
  const safeHandheld = Math.min(
    1.0,
    (1 / Math.max(20, effectiveFocalMm)) * ibisGain * (handUnsteady ? 0.5 : 1)
  );

  let desiredShutter = 1 / 250;
  let ndFilterStops: NDFilter = 0;
  let ndAdvice = 'No ND needed';
  let tripodRecommended = false;

  if (shootMode === 'video') {
    // 180-degree cinema shutter rule!
    desiredShutter = videoFps === 24 ? 1 / 50 : videoFps === 30 ? 1 / 60 : 1 / 125;
  } else {
    switch (subject.kind) {
      case 'action':
        desiredShutter = 1 / 2000;
        break;
      case 'wildlife':
        desiredShutter = 1 / 1600;
        break;
      case 'portrait':
      case 'group':
        desiredShutter = Math.min(1 / 160, safeHandheld);
        break;
      case 'indoor':
        // IBIS stops hands, NOT moving people indoors!
        desiredShutter = Math.min(1 / 125, safeHandheld);
        break;
      case 'astro':
        desiredShutter = Math.min(15, 400 / Math.max(16, effectiveFocalMm));
        tripodRecommended = true;
        break;
      case 'night':
        desiredShutter = Math.min(1 / 30, safeHandheld);
        if (desiredShutter > safeHandheld * 1.1) tripodRecommended = true;
        break;
      case 'water':
        // Silky water flow if bright with ND, or crisp if handheld
        desiredShutter = ev > 10 ? 1 / 2 : 1 / 4;
        tripodRecommended = true;
        break;
      case 'landscape':
        desiredShutter = Math.min(1 / 125, safeHandheld);
        break;
      default:
        desiredShutter = Math.min(1 / 250, safeHandheld);
    }
  }

  let shutterSeconds = snapNearest(allowedShutters, desiredShutter);

  // 4. Solve exact ISO from measured EV100 & apply ND filter if too bright!
  const solveIso = (n: number, t: number, sceneEv: number) => {
    const camEvAt100 = Math.log2((n * n) / t);
    return 100 * Math.pow(2, camEvAt100 - sceneEv);
  };

  let rawIso = solveIso(aperture, shutterSeconds, ev);

  // If too bright for desired shutter/aperture:
  if (rawIso < camera.nativeIsoMin * 0.7) {
    if (shootMode === 'video' || subject.kind === 'water') {
      // Keep cinema 180° shutter or silky water shutter -> recommend ND filter!
      const excessStops = Math.log2(camera.nativeIsoMin / Math.max(1, rawIso));
      if (excessStops >= 4.2) {
        ndFilterStops = 6;
        ndAdvice = 'Attach ND64 (-6 EV) to hold shutter speed';
      } else if (excessStops >= 1.5) {
        ndFilterStops = 3;
        ndAdvice = 'Attach ND8 (-3 EV) to hold shutter speed';
      }
      rawIso = solveIso(aperture, shutterSeconds, ev - ndFilterStops);
      if (rawIso < camera.nativeIsoMin * 0.7 && aperture < 8) {
        aperture = snapNearest(APERTURE_STOPS, Math.min(11, aperture * 2));
        rawIso = solveIso(aperture, shutterSeconds, ev - ndFilterStops);
      }
    } else {
      // In photo mode, speed up shutter first to protect wide aperture!
      const neededShutter = (aperture * aperture) / (Math.pow(2, ev) * (camera.nativeIsoMin / 100));
      const faster = snapNearest(allowedShutters, neededShutter);
      shutterSeconds = faster;
      rawIso = solveIso(aperture, shutterSeconds, ev);
      // Still hitting shutter ceiling (e.g. EV 15 at f/1.8)? Stop down aperture!
      if (rawIso < camera.nativeIsoMin * 0.65) {
        const neededN = Math.sqrt(shutterSeconds * Math.pow(2, ev) * (camera.nativeIsoMin / 100));
        aperture = snapNearest(APERTURE_STOPS, Math.max(aperture, neededN));
        rawIso = solveIso(aperture, shutterSeconds, ev);
      }
    }
  }

  // If too dark even at high ISO: open aperture if possible
  if (rawIso > camera.nativeIsoMax * 0.8 && aperture > 2.0 && subject.kind !== 'group') {
    aperture = 1.8;
    rawIso = solveIso(aperture, shutterSeconds, ev - ndFilterStops);
  }

  // Snap ISO to camera native list, preferring Dual Base ISO sweet spot if close
  let iso = snapNearest(allowedIsos, Math.max(camera.nativeIsoMin, Math.min(camera.nativeIsoMax, rawIso)));
  for (const base of camera.dualBaseIso) {
    if (Math.abs(Math.log2(iso / base)) <= 0.45 && base >= camera.nativeIsoMin && base <= camera.nativeIsoMax) {
      iso = base;
    }
  }

  // 5. Autofocus & Sony Subject Recognition Recommendation
  let afMode: AFMode = 'AF-C';
  let afArea: AFArea = 'Tracking';
  let subjectDetect: SubjectDetect = 'Off';

  if (ev < camera.lowLightEvLimit) {
    afMode = 'MF';
    afArea = 'Center';
    subjectDetect = 'Off';
  } else if (subject.kind === 'group') {
    afMode = 'AF-S';
    afArea = 'Wide';
    subjectDetect = 'Human';
  } else if (subject.kind === 'portrait' || subject.kind === 'indoor') {
    afMode = 'AF-C';
    afArea = 'Tracking';
    subjectDetect = 'Human';
  } else if (subject.kind === 'wildlife') {
    afMode = 'AF-C';
    afArea = 'Tracking';
    subjectDetect = 'Animal/Bird';
  } else if (subject.kind === 'action') {
    afMode = 'AF-C';
    afArea = 'Tracking';
    subjectDetect = vision.humans.length > 0 || vision.faces.length > 0 ? 'Human' : 'Vehicle';
  } else if (subject.kind === 'landscape' || subject.kind === 'water') {
    afMode = shootMode === 'video' ? 'AF-C' : 'AF-S';
    afArea = 'Center';
    subjectDetect = 'Off';
  } else {
    afMode = 'AF-C';
    afArea = 'Zone';
    subjectDetect = vision.faces.length > 0 ? 'Human' : 'Off';
  }

  // 6. White Balance & Metering & Picture Profile
  let whiteBalanceK = measuredKelvin;
  if (subject.kind === 'indoor' && measuredKelvin < 3400) {
    whiteBalanceK = 3500; // Clean cozy warmth without orange cast
  } else if (subject.kind === 'landscape' && measuredKelvin < 4500) {
    whiteBalanceK = 5600; // Preserve golden sunrise/sunset color!
  }
  whiteBalanceK = Math.round(whiteBalanceK / 100) * 100;

  const meteringMode: MeteringMode = highContrast ? 'Highlight' : 'Multi';
  const ibisRecommended = camera.ibisStops > 0 && !tripodRecommended;
  const shutterType: SonyRecommendation['shutterType'] = camera.hasGlobalShutter
    ? 'global'
    : subject.kind === 'action' && camera.maxMechShutterDenom > 0
    ? 'mechanical'
    : camera.maxMechShutterDenom === 0
    ? 'electronic'
    : 'mechanical';

  const pictureProfile =
    shootMode === 'video'
      ? highContrast
        ? `S-Log3 (10-bit 4:2:2 · Base ISO ${camera.dualBaseIso[1]})`
        : 'S-Cinetone (Natural Skin & Fast Delivery)'
      : highContrast
      ? 'RAW (14-bit) · Protect Highlights'
      : 'RAW + JPEG · Creative Look ST';

  // 7. Build crisp, practical "Change These On Your Sony" action cards!
  const changesToMake: SonyRecommendation['changesToMake'] = [];

  if (subject.kind === 'group') {
    changesToMake.push({
      dial: 'Aperture',
      value: formatAperture(aperture),
      reason: `iPhone’s tiny sensor looks sharp at f/1.8, but ${camera.shortName} needs ${formatAperture(aperture)} so all rows stay sharp.`,
      priority: 'accent',
    });
  } else if (subject.kind === 'portrait') {
    changesToMake.push({
      dial: 'Aperture & Lens',
      value: `${formatAperture(aperture)} · ${focalLengthMm}mm`,
      reason: `Opens iris wide for real creamy bokeh (${effectiveFocalMm}mm eq on ${camera.sensorFormat}).`,
      priority: 'accent',
    });
  } else if (subject.kind === 'landscape') {
    changesToMake.push({
      dial: 'Aperture',
      value: formatAperture(aperture),
      reason: `Peak corner sharpness & deep hyperfocal focus across foreground and peaks.`,
      priority: 'sage',
    });
  } else {
    changesToMake.push({
      dial: 'Aperture',
      value: formatAperture(aperture),
      reason: ev < 5 ? 'Wide open to flood the sensor with low-light photons.' : 'Balanced light & depth control.',
      priority: 'accent',
    });
  }

  if (shootMode === 'video') {
    changesToMake.push({
      dial: '180° Cinema Shutter',
      value: `${formatShutter(shutterSeconds)} @ ${videoFps}p`,
      reason:
        ndFilterStops > 0
          ? `${ndAdvice} so motion blur stays cinematic.`
          : 'Matches the 180° rule for natural film-like motion cadence.',
      priority: ndFilterStops > 0 ? 'warn' : 'sage',
    });
  } else {
    changesToMake.push({
      dial: 'Shutter Speed',
      value: formatShutter(shutterSeconds),
      reason:
        subject.kind === 'action' || subject.kind === 'wildlife'
          ? `Freezes rapid motion${camera.hasGlobalShutter ? ' with zero Global Shutter skew' : ''}.`
          : subject.kind === 'indoor'
          ? 'Keeps moving people sharp — remember IBIS only stops hand shake!'
          : tripodRecommended
          ? 'Mount tripod for shake-free long exposure.'
          : `Safe handheld with ${camera.shortName}’s ${camera.ibisStops > 0 ? `${camera.ibisStops}-stop IBIS` : 'non-IBIS body'}.`,
      priority: tripodRecommended ? 'warn' : 'sage',
    });
  }

  changesToMake.push({
    dial: 'Autofocus',
    value:
      afMode === 'MF'
        ? 'MF + Focus Peaking'
        : `${afMode} · ${afArea}${subjectDetect !== 'Off' ? ` · ${subjectDetect}` : ''}`,
    reason:
      afMode === 'MF'
        ? `Measured ${ev} EV is darker than ${camera.shortName}’s ${camera.lowLightEvLimit} EV AF floor.`
        : camera.hasAIChip && subjectDetect !== 'Off'
        ? `${camera.shortName}’s dedicated AI chip locks straight onto the subject’s eye.`
        : 'Reliable lock matched to current subject speed & depth.',
    priority: afMode === 'MF' ? 'warn' : 'accent',
  });

  if (highContrast) {
    changesToMake.push({
      dial: 'Metering & Color',
      value: `Highlight · ${whiteBalanceK}K`,
      reason: `High contrast detected (${Math.round(frame.clipHigh * 100)}% bright peaks) — protect skies & highlights.`,
      priority: 'warn',
    });
  } else {
    changesToMake.push({
      dial: 'ISO & Color',
      value: `ISO ${iso} · ${whiteBalanceK}K`,
      reason:
        iso === camera.dualBaseIso[0] || iso === camera.dualBaseIso[1]
          ? `Hits ${camera.shortName}’s clean Dual Base ISO sweet spot.`
          : `Clean ${isAPS ? 'APS-C' : 'Full-Frame'} exposure matched to ${ev} EV ambient light.`,
      priority: 'sage',
    });
  }

  const proSummary =
    shootMode === 'video'
      ? `Dial ${camera.shortName} to ${videoFps}fps · ${formatShutter(shutterSeconds)} · ${formatAperture(aperture)} · ISO ${iso}${ndFilterStops > 0 ? ` + ND${ndFilterStops === 6 ? '64' : '8'}` : ''} for ${subject.label.toLowerCase()}.`
      : `Dial ${camera.shortName} to ${formatAperture(aperture)} · ${formatShutter(shutterSeconds)} · ISO ${iso} (${afMode}${subjectDetect !== 'Off' ? ` ${subjectDetect}` : ''}) for ${subject.label.toLowerCase()}.`;

  return {
    shootMode,
    videoFps,
    subject,
    measuredEV: ev,
    measuredKelvin,
    aperture,
    shutterSeconds,
    iso,
    focalLengthMm,
    effectiveFocalMm,
    afMode,
    afArea,
    subjectDetect,
    meteringMode,
    whiteBalanceK,
    ndFilterStops,
    ndAdvice,
    ibisRecommended,
    tripodRecommended,
    pictureProfile,
    shutterType,
    changesToMake,
    proSummary,
  };
}

export function recommendationToLabSettings(rec: SonyRecommendation): Partial<CameraSettings> {
  return {
    aperture: rec.aperture,
    shutterSeconds: rec.shutterSeconds,
    iso: rec.iso,
    focalLengthMm: rec.focalLengthMm,
    afMode: rec.afMode,
    afArea: rec.afArea,
    subjectDetect: rec.subjectDetect,
    meteringMode: rec.meteringMode,
    whiteBalanceK: rec.whiteBalanceK,
    ndFilterStops: rec.ndFilterStops,
    ibisEnabled: rec.ibisRecommended,
    tripodMounted: rec.tripodRecommended,
    shutterType: rec.shutterType,
  };
}

const STORAGE_KEY = 'opticsense_liveshoot_records_v2';

export function loadLiveShootRecords(): LiveShootRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLiveShootRecords(records: LiveShootRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, 20)));
  } catch {
    // Ignore storage quota / private mode
  }
}
