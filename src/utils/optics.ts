import type {
  CameraSettings,
  OpticalTelemetry,
  ScenarioSpec,
  SonyCameraSpec,
} from '../types/camera';

export const APERTURE_STOPS = [1.4, 1.8, 2.0, 2.8, 4.0, 5.6, 8.0, 11, 16, 22];

export const SHUTTER_SPEEDS = [
  15,
  8,
  4,
  2,
  1,
  1 / 2,
  1 / 4,
  1 / 8,
  1 / 15,
  1 / 30,
  1 / 50,
  1 / 60,
  1 / 125,
  1 / 250,
  1 / 500,
  1 / 1000,
  1 / 2000,
  1 / 4000,
  1 / 8000,
  1 / 16000,
  1 / 32000,
  1 / 80000,
];

export const ISO_STOPS = [
  100, 200, 400, 640, 800, 1600, 2500, 3200, 6400, 12800, 25600, 51200, 102400,
];

export const FOCAL_LENGTHS = [14, 16, 24, 35, 50, 70, 85, 105, 135, 200, 300];

export function formatShutter(sec: number): string {
  const safe = Math.max(1 / 80000, Math.min(30, sec));
  if (safe >= 1) {
    return `${Math.abs(safe - Math.round(safe)) < 0.05 ? Math.round(safe) : safe.toFixed(1)}s`;
  }
  if (safe >= 0.35) {
    return `${safe.toFixed(1)}s`;
  }
  const denom = Math.max(2, Math.round(1 / safe));
  return `1/${denom}`;
}

export function formatAperture(f: number): string {
  const safe = Math.max(0.5, Math.min(32, f));
  if (safe < 1) return `f/${safe.toFixed(2)}`;
  if (safe >= 10) return `f/${Math.abs(safe - Math.round(safe)) < 0.05 ? Math.round(safe) : safe.toFixed(1)}`;
  return `f/${safe.toFixed(1)}`;
}

export function formatDistance(m: number): string {
  if (!Number.isFinite(m) || m >= 55) return '∞';
  if (m < 10) return `${m.toFixed(1)}m`;
  return `${Math.round(m)}m`;
}

/** Parses direct user text input like "1/320", "0.5s", "2.5", "15" into seconds */
export function parseShutterInput(raw: string, minSec: number, maxSec: number): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/s$/g, '').replace(/\s+/g, '');
  if (!cleaned) return null;
  let val: number;
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:\/(?:\d+(?:\.\d*)?|\.\d+))?$/.test(cleaned)) return null;
  if (cleaned.includes('/')) {
    const [numStr, denStr] = cleaned.split('/');
    const num = Number(numStr);
    const den = Number(denStr);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return null;
    val = num / den;
  } else {
    val = Number(cleaned);
  }
  if (!Number.isFinite(val)) return null;
  return Math.max(minSec, Math.min(maxSec, val <= 0 ? minSec : val));
}

export function getFastestShutterSeconds(
  camera: SonyCameraSpec,
  shutterType: CameraSettings['shutterType']
): number {
  const maxDenom =
    camera.hasGlobalShutter
      ? camera.maxElecShutterDenom
      : shutterType === 'mechanical' && camera.maxMechShutterDenom > 0
      ? camera.maxMechShutterDenom
      : camera.maxElecShutterDenom;
  return 1 / Math.max(1000, maxDenom);
}

export function getAllowedShutters(camera: SonyCameraSpec, shutterType: CameraSettings['shutterType']): number[] {
  const maxDenom =
    camera.hasGlobalShutter
      ? camera.maxElecShutterDenom
      : shutterType === 'mechanical' && camera.maxMechShutterDenom > 0
      ? camera.maxMechShutterDenom
      : camera.maxElecShutterDenom;

  return SHUTTER_SPEEDS.filter((s) => {
    if (s >= 1) return true;
    return Math.round(1 / s) <= maxDenom;
  });
}

export function getAllowedIsos(camera: SonyCameraSpec): number[] {
  return ISO_STOPS.filter((iso) => iso >= camera.nativeIsoMin && iso <= camera.nativeIsoMax);
}

export function clampSettingsToCamera(settings: CameraSettings, camera: SonyCameraSpec): CameraSettings {
  let shutterType = settings.shutterType;
  if (camera.hasGlobalShutter) {
    shutterType = 'global';
  } else if (camera.maxMechShutterDenom === 0) {
    shutterType = 'electronic';
  } else if (shutterType === 'global') {
    shutterType = 'mechanical';
  }

  const fastest = getFastestShutterSeconds(camera, shutterType);
  const shutterSeconds = Math.min(30, Math.max(fastest, settings.shutterSeconds));
  const aperture = Math.min(32, Math.max(0.5, settings.aperture));
  const focalLengthMm = Math.min(600, Math.max(10, settings.focalLengthMm));
  const focusDistanceM = Math.min(60, Math.max(0.3, settings.focusDistanceM));
  const whiteBalanceK = Math.min(10000, Math.max(2000, settings.whiteBalanceK));

  const iso = Math.round(Math.min(camera.nativeIsoMax, Math.max(Math.min(50, camera.nativeIsoMin), settings.iso)));
  const ibisEnabled = camera.ibisStops > 0 ? settings.ibisEnabled : false;

  return {
    ...settings,
    aperture,
    focalLengthMm,
    focusDistanceM,
    whiteBalanceK,
    shutterType,
    shutterSeconds,
    iso,
    ibisEnabled,
  };
}

export function computeNearestIndex(list: number[], val: number): number {
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < list.length; i++) {
    const diff = Math.abs(Math.log2(list[i]) - Math.log2(val));
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Computes physical optical telemetry from real thin-lens & exposure equations
 * tailored to the selected Sony camera body and live scenario.
 */
export function computeOpticalTelemetry(
  settings: CameraSettings,
  camera: SonyCameraSpec,
  scenario: ScenarioSpec
): OpticalTelemetry {
  const effectiveFocalMm = Math.round(settings.focalLengthMm * camera.cropFactor);
  const equivAperture = Number((settings.aperture * camera.cropFactor).toFixed(1));

  // Horizontal field of view in degrees
  const horizontalFovDeg = Number(
    ((2 * Math.atan(camera.sensorWidthMm / (2 * settings.focalLengthMm)) * 180) / Math.PI).toFixed(1)
  );

  // Real EV100 exposure math
  // Camera EV100 = log2(N^2 / t) - log2(ISO / 100)
  const cameraEV100 =
    Math.log2((settings.aperture * settings.aperture) / settings.shutterSeconds) -
    Math.log2(settings.iso / 100);

  const effectiveSceneEV = scenario.ambientEV - settings.ndFilterStops;
  // Positive exposureDiffEV = brighter/overexposed, Negative = darker/underexposed
  const exposureDiffEV = effectiveSceneEV - cameraEV100;

  // Metering mode influences what the camera's internal meter reads in high contrast scenes
  let meteringBias = 0;
  if (scenario.contrastStops >= 10) {
    if (settings.meteringMode === 'Highlight') meteringBias = 1.1; // warns earlier so you protect bright sky/highlights
    else if (settings.meteringMode === 'Spot') meteringBias = -0.6; // meters specifically on subject
    else if (settings.meteringMode === 'Center') meteringBias = 0.25;
  } else if (scenario.ambientEV <= 3 && settings.meteringMode === 'Multi') {
    meteringBias = -0.3; // tries to brighten dark night scenes
  }
  const meterDisplayEV = Math.max(-3.5, Math.min(3.5, exposureDiffEV + meteringBias));

  // Autofocus simulation — determines what distance the lens ACTUALLY focuses on
  const primaryPlane =
    scenario.subjectPlanes.find((p) => p.isPrimary) ?? scenario.subjectPlanes[0];

  let afStatus: OpticalTelemetry['afStatus'] = 'locked';
  let afLabel = 'AF-S Locked';
  let actualFocusDistanceM = settings.focusDistanceM;

  const isTooDarkForAF = scenario.ambientEV < camera.lowLightEvLimit;

  if (settings.afMode === 'MF') {
    actualFocusDistanceM = settings.focusDistanceM;
    if (settings.showFocusPeaking) {
      afStatus = 'manual-peaking';
      afLabel = 'MF · Peaking Active';
    } else {
      afStatus = 'manual';
      afLabel = 'Manual Focus';
    }
  } else if (isTooDarkForAF) {
    // Pitch dark AF hunt! (Note: Sony a7S III goes down to -6 EV so it can actually focus deeper in the dark!)
    afStatus = 'hunting-dark';
    afLabel = `AF Hunting (Scene EV ${scenario.ambientEV} < ${camera.lowLightEvLimit} EV)`;
    actualFocusDistanceM = Math.max(2.5, Math.min(18, settings.focusDistanceM * 0.45));
  } else if (
    scenario.afDifficulty === 'rain-distraction' &&
    (settings.afArea === 'Wide' || settings.afMode === 'AF-S') &&
    settings.subjectDetect === 'Off'
  ) {
    // Wide AF without subject detection / AF-C gets tricked by close raindrops!
    afStatus = 'distracted-rain';
    afLabel = 'AF Distracted by Raindrops';
    actualFocusDistanceM = 1.4; // focused on close rain instead of subject at 4.5m!
  } else if (
    scenario.afDifficulty === 'fast-moving' &&
    settings.afMode === 'AF-S'
  ) {
    // AF-S locks once while subject keeps moving forward/across
    afStatus = 'lagging-af-s';
    afLabel = 'AF-S Lagging Behind Motion';
    actualFocusDistanceM = primaryPlane.distanceM * 1.38;
  } else {
    // Determine if AI/Eye AF locks cleanly onto matching subject
    const matchesSubject =
      (settings.subjectDetect === 'Human' && primaryPlane.subjectType === 'Human') ||
      (settings.subjectDetect === 'Animal/Bird' && primaryPlane.subjectType === 'Animal/Bird') ||
      (settings.subjectDetect === 'Vehicle' && primaryPlane.subjectType === 'Vehicle');

    if (matchesSubject && (settings.afArea === 'Tracking' || settings.afArea === 'Wide' || settings.afArea === 'Zone')) {
      afStatus = 'locked-eye';
      afLabel = camera.hasAIChip
        ? `Sony AI ${settings.subjectDetect} Eye Lock`
        : `${settings.subjectDetect} Eye AF Lock`;
      // When AF locks onto subject, track near primary subject distance unless user clicked another plane
      actualFocusDistanceM = settings.focusDistanceM;
    } else {
      afStatus = 'locked';
      afLabel = `${settings.afMode} · ${settings.afArea} Locked`;
      actualFocusDistanceM = settings.focusDistanceM;
    }
  }

  // Depth of Field (real optical formula)
  // Standard CoC limit = sensor diagonal / 1440 (~0.030mm FF, ~0.0196mm APS-C)
  const sensorDiagMm = Math.hypot(camera.sensorWidthMm, camera.sensorHeightMm);
  const cocLimitMm = sensorDiagMm / 1440;
  const fMm = settings.focalLengthMm;
  const N = settings.aperture;

  // Hyperfocal distance in meters
  const hyperfocalMm = (fMm * fMm) / (N * cocLimitMm) + fMm;
  const hyperfocalM = hyperfocalMm / 1000;

  const focusMm = actualFocusDistanceM >= 55 ? 200000 : actualFocusDistanceM * 1000;
  const dofNearM = (hyperfocalMm * focusMm) / (hyperfocalMm + (focusMm - fMm)) / 1000;
  const dofFarM =
    focusMm >= hyperfocalMm
      ? Infinity
      : (hyperfocalMm * focusMm) / Math.max(1, hyperfocalMm - (focusMm - fMm)) / 1000;
  const dofTotalM = Number.isFinite(dofFarM) ? Math.max(0.05, dofFarM - dofNearM) : Infinity;

  // Calculate exact optical blur (Circle of Confusion mapped to canvas pixels) for each scene plane
  const planeSharpness: OpticalTelemetry['planeSharpness'] = {};
  for (const plane of scenario.subjectPlanes) {
    const dMm = plane.distanceM >= 55 ? 200000 : plane.distanceM * 1000;
    // Thin-lens CoC on sensor (mm): |f^2 / (N * (s - f)) * |d - s| / d|
    const cocMm =
      Math.abs(((fMm * fMm) / (N * Math.max(1, focusMm - fMm))) * (Math.abs(dMm - focusMm) / dMm));
    // Convert sensor CoC fraction to visual blur px (calibrated for 900px simulated viewfinder)
    const blurPx = Math.min(24, (cocMm / camera.sensorWidthMm) * 420);
    // Sharp if within ~1.4x standard CoC tolerance
    const isSharp = cocMm <= cocLimitMm * 1.45;
    planeSharpness[plane.id] = { cocPx: Number(blurPx.toFixed(2)), isSharp };
  }

  // Handheld Shake & IBIS calculation
  const baseSafeShutter = 1 / Math.max(15, effectiveFocalMm);
  const ibisGain =
    settings.ibisEnabled && camera.ibisStops > 0 ? Math.pow(2, camera.ibisStops * 0.65) : 1;
  const handheldSafeShutterSec = Math.min(1.5, baseSafeShutter * ibisGain);

  const isCameraShaking =
    !settings.tripodMounted && settings.shutterSeconds > handheldSafeShutterSec * 1.15;
  const cameraShakeSeverity = isCameraShaking
    ? Math.min(1, Math.log2(settings.shutterSeconds / handheldSafeShutterSec) / 4.2)
    : 0;

  // Subject Motion Blur (IBIS does NOT stop subject movement!)
  const maxSubjectSpeed = Math.max(...scenario.subjectPlanes.map((p) => p.speedFactor), 0);
  // Reference freeze shutter: speed 1 (walking) ~ 1/125s, speed 4 (bird) ~ 1/1000s, speed 7 (sports) ~ 1/2000s
  const freezeThresholdSec = maxSubjectSpeed > 0 ? 1 / (maxSubjectSpeed * 260) : 10;
  const subjectMotionBlur =
    maxSubjectSpeed === 0
      ? 0
      : settings.shutterSeconds <= freezeThresholdSec
      ? 0
      : Math.min(1, Math.log2(settings.shutterSeconds / freezeThresholdSec) / 5.5);

  // Rolling Shutter distortion (only noticeable on fast action with electronic shutter on non-global bodies)
  const usingElectronicNonGlobal =
    settings.shutterType === 'electronic' && !camera.hasGlobalShutter;
  const rollingShutterSkew =
    usingElectronicNonGlobal && maxSubjectSpeed >= 3.5
      ? Math.min(1, (camera.rollingShutterMs / 35) * (maxSubjectSpeed / 6))
      : 0;

  // Sensor ISO Noise (Full-Frame gathers ~2.25x more total light area than APS-C -> ~1.15 stop cleaner)
  // Plus Dual Base ISO drops read noise slightly at the second base!
  const sensorAreaBonusStops = camera.sensorFormat === 'Full-Frame' ? 1.15 : 0;
  const pixelPitchBonus = camera.megapixels <= 15 ? 0.9 : camera.megapixels >= 50 ? -0.2 : 0;
  const isAtDualBaseIsoSweetSpot =
    Math.abs(Math.log2(settings.iso / camera.dualBaseIso[0])) < 0.25 ||
    Math.abs(Math.log2(settings.iso / camera.dualBaseIso[1])) < 0.25;
  const dualBaseBonus = isAtDualBaseIsoSweetSpot && settings.iso >= camera.dualBaseIso[1] ? 0.65 : 0;

  const effectiveIsoStopsAboveBase = Math.max(
    0,
    Math.log2(settings.iso / 100) - sensorAreaBonusStops - pixelPitchBonus - dualBaseBonus
  );
  const noiseLevel = Math.min(1, Math.max(0, (effectiveIsoStopsAboveBase - 1.5) / 7.5));

  // Highlight & Shadow clipping based on exposureDiffEV and camera Dynamic Range
  const headroomStops = (camera.dynamicRangeStops - scenario.contrastStops) * 0.5 + 1.8;
  const highlightClippingPct =
    exposureDiffEV > headroomStops * 0.5
      ? Math.min(100, Math.round((exposureDiffEV - headroomStops * 0.5) * 28))
      : 0;
  const shadowClippingPct =
    exposureDiffEV < -headroomStops * 0.6
      ? Math.min(100, Math.round((-exposureDiffEV - headroomStops * 0.6) * 26))
      : 0;

  // Star trail ratio (500 rule adjusted for sensor crop: max clean shutter = 500 / effectiveFocalMm)
  const starLimitSec = 420 / Math.max(14, effectiveFocalMm);
  const starTrailRatio =
    scenario.id === 'pitch-dark-astro' ? settings.shutterSeconds / starLimitSec : 0;

  // Compute an encouraging overall practical quality score (0..100)
  let score = 100;
  // Exposure penalty
  score -= Math.min(40, Math.abs(exposureDiffEV) * 14);
  // Camera shake penalty
  score -= cameraShakeSeverity * 30;
  // Primary focus penalty
  const primarySharp = planeSharpness[primaryPlane.id]?.isSharp ?? true;
  if (!primarySharp) score -= 22;
  if (afStatus === 'hunting-dark' || afStatus === 'distracted-rain' || afStatus === 'lagging-af-s') {
    score -= 15;
  }
  // Noise penalty (gentle, realistic)
  score -= noiseLevel * 18;
  // Motion blur penalty (except flowing water where silky motion is artistic!)
  if (scenario.id !== 'flowing-water' && scenario.id !== 'night-city') {
    score -= subjectMotionBlur * 24;
  }
  const overallScore = Math.max(12, Math.min(100, Math.round(score)));

  return {
    effectiveFocalMm,
    equivAperture,
    horizontalFovDeg,
    cameraEV100: Number(cameraEV100.toFixed(2)),
    effectiveSceneEV: Number(effectiveSceneEV.toFixed(2)),
    exposureDiffEV: Number(exposureDiffEV.toFixed(2)),
    meterDisplayEV: Number(meterDisplayEV.toFixed(2)),
    dofNearM,
    dofFarM,
    hyperfocalM,
    dofTotalM,
    handheldSafeShutterSec,
    isCameraShaking,
    cameraShakeSeverity,
    subjectMotionBlur,
    rollingShutterSkew,
    noiseLevel,
    isAtDualBaseIsoSweetSpot,
    highlightClippingPct,
    shadowClippingPct,
    starTrailRatio,
    afStatus,
    afLabel,
    actualFocusDistanceM,
    planeSharpness,
    overallScore,
  };
}

/**
 * Computes color shift RGB multipliers for camera White Balance vs scene ambient Kelvin.
 * When camera WB === ambientKelvin, colors look neutral & natural (1, 1, 1).
 * Raising camera WB Kelvin adds warmth (orange/gold); lowering cools toward blue.
 */
export function computeWhiteBalanceTint(cameraWBK: number, ambientKelvin: number): {
  rShift: number;
  gShift: number;
  bShift: number;
  label: string;
} {
  // Ratio > 0 means camera set warmer than scene -> warmer golden cast
  // Ratio < 0 means camera set cooler than scene -> cooler blue cast
  const diffK = cameraWBK - ambientKelvin;
  const norm = Math.max(-1, Math.min(1, diffK / 3200));

  const rShift = norm > 0 ? 1 + norm * 0.34 : 1 + norm * 0.24;
  const gShift = norm > 0 ? 1 + norm * 0.08 : 1 + norm * 0.04;
  const bShift = norm > 0 ? 1 - norm * 0.36 : 1 - norm * 0.36;

  let label = 'Neutral';
  if (norm > 0.32) label = 'Golden / Warm';
  else if (norm > 0.1) label = 'Slightly Warm';
  else if (norm < -0.32) label = 'Cool / Blue';
  else if (norm < -0.1) label = 'Slightly Cool';

  return { rShift, gShift, bShift, label };
}
