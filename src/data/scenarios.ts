import type { ScenarioSpec, SonyCameraSpec } from '../types/camera';

export const SCENARIOS: ScenarioSpec[] = [
  {
    id: 'group-photo',
    title: 'Group Photo (5+ People)',
    shortTitle: 'Group (5+)',
    category: 'People',
    ambientEV: 12,
    ambientKelvin: 5500,
    contrastStops: 7,
    afDifficulty: 'multi-depth',
    visualBadge: '2 Staggered Rows · DoF Challenge',
    oneLineGoal: 'Keep both the front row (2.2m) and back row (3.8m) razor-sharp.',
    cameraPerspectiveHook:
      'Wide f/1.8 creates a paper-thin focus slice — front faces stay crisp while the back row melts into blur.',
    subjectPlanes: [
      { id: 'front-row', label: 'Front Row (3 People)', distanceM: 2.2, xNorm: 0.5, yNorm: 0.62, speedFactor: 0.2, isPrimary: true, subjectType: 'Human' },
      { id: 'back-row', label: 'Back Row (2 People)', distanceM: 3.8, xNorm: 0.5, yNorm: 0.48, speedFactor: 0.2, isPrimary: false, subjectType: 'Human' },
      { id: 'park-bg', label: 'Park Trees', distanceM: 18, xNorm: 0.5, yNorm: 0.3, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
    ],
    keyTakeaways: [
      { label: 'f/5.6 – f/8', effect: 'Expands Depth of Field across both rows', tone: 'green' },
      { label: 'Focus ~2.8m', effect: 'Place focus 1/3 into the group depth', tone: 'blue' },
      { label: 'Wide / Zone + Human Eye', effect: 'Locks onto faces without dropping outer people', tone: 'blue' },
    ],
    beginnerMistakeSettings: {
      aperture: 1.8,
      shutterSeconds: 1 / 2000,
      iso: 100,
      focalLengthMm: 35,
      focusDistanceM: 2.2,
      afMode: 'AF-S',
      afArea: 'Spot',
      subjectDetect: 'Human',
      meteringMode: 'Multi',
      whiteBalanceK: 5500,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    getOptimalSettings: (camera: SonyCameraSpec) => ({
      aperture: 8.0,
      shutterSeconds: 1 / 125,
      iso: 200,
      focalLengthMm: camera.sensorFormat === 'APS-C' ? 24 : 35,
      focusDistanceM: 2.8,
      afMode: 'AF-S',
      afArea: 'Wide',
      subjectDetect: 'Human',
      meteringMode: 'Multi',
      whiteBalanceK: 5500,
      ibisEnabled: camera.ibisStops > 0,
      tripodMounted: false,
      ndFilterStops: 0,
    }),
    missionTitle: 'Sharpen All 5 People',
    missionHint: 'Stop down to f/5.6–f/8 and balance shutter/ISO so BOTH rows are sharp and exposure is within ±1 EV.',
    evaluateMission: (settings, telemetry) => {
      const frontSharp = telemetry.planeSharpness['front-row']?.isSharp ?? false;
      const backSharp = telemetry.planeSharpness['back-row']?.isSharp ?? false;
      const goodExp = Math.abs(telemetry.exposureDiffEV) <= 1.0;
      const noShake = !telemetry.isCameraShaking;
      const steps = [frontSharp, backSharp, goodExp, noShake].filter(Boolean).length;
      const passed = frontSharp && backSharp && goodExp && noShake && settings.aperture >= 5.6;
      return {
        passed,
        progress: Math.round((steps / 4) * 100),
        statusLine: passed
          ? 'Both rows razor-sharp & balanced!'
          : !backSharp
          ? 'Back row is still blurry — raise f-number (f/5.6–f/8)!'
          : !goodExp
          ? 'Adjust shutter or ISO to center the exposure meter.'
          : 'Watch camera shake — keep shutter fast enough.',
      };
    },
  },
  {
    id: 'heavy-rain',
    title: 'Heavy Rain & Wet Streets',
    shortTitle: 'Heavy Rain',
    category: 'Weather & Light',
    ambientEV: 9,
    ambientKelvin: 6500,
    contrastStops: 7,
    afDifficulty: 'rain-distraction',
    visualBadge: 'Rain Streaks · AF Distraction',
    oneLineGoal: 'Keep AF locked past falling raindrops onto the walker & control raindrop freeze vs streak.',
    cameraPerspectiveHook:
      'Falling raindrops right in front of the lens fool Wide AF — Sony Subject Detection + AF-C ignores rain and locks onto the person.',
    subjectPlanes: [
      { id: 'rain-fg', label: 'Close Raindrops', distanceM: 1.3, xNorm: 0.5, yNorm: 0.5, speedFactor: 3.5, isPrimary: false, subjectType: 'Water' },
      { id: 'umbrella-person', label: 'Walker w/ Umbrella', distanceM: 4.5, xNorm: 0.48, yNorm: 0.58, speedFactor: 1.1, isPrimary: true, subjectType: 'Human' },
      { id: 'street-bg', label: 'Wet City Lights', distanceM: 22, xNorm: 0.5, yNorm: 0.38, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
    ],
    keyTakeaways: [
      { label: 'AF-C + Tracking + Human', effect: 'Ignores foreground raindrops', tone: 'green' },
      { label: '1/500s+ vs 1/60s', effect: 'Freezes crisp drops vs dramatic rain streaks', tone: 'blue' },
      { label: 'ISO 800 on overcast', effect: 'Keeps fast shutter bright in storm light', tone: 'blue' },
    ],
    beginnerMistakeSettings: {
      aperture: 5.6,
      shutterSeconds: 1 / 30,
      iso: 100,
      focalLengthMm: 50,
      focusDistanceM: 4.5,
      afMode: 'AF-S',
      afArea: 'Wide',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 6500,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    getOptimalSettings: (camera: SonyCameraSpec) => ({
      aperture: 2.8,
      shutterSeconds: 1 / 500,
      iso: 800,
      focalLengthMm: camera.sensorFormat === 'APS-C' ? 35 : 50,
      focusDistanceM: 4.5,
      afMode: 'AF-C',
      afArea: 'Tracking',
      subjectDetect: 'Human',
      meteringMode: 'Multi',
      whiteBalanceK: 6200,
      ibisEnabled: camera.ibisStops > 0,
      tripodMounted: false,
      ndFilterStops: 0,
    }),
    missionTitle: 'Lock Past the Rain',
    missionHint: 'Turn on AF-C + Human Subject Detection (or Spot/Tracking) and raise shutter ≥ 1/250s with balanced exposure.',
    evaluateMission: (settings, telemetry) => {
      const notDistracted = telemetry.afStatus !== 'distracted-rain';
      const crispSubject = telemetry.planeSharpness['umbrella-person']?.isSharp ?? false;
      const fastEnough = settings.shutterSeconds <= 1 / 250;
      const goodExp = Math.abs(telemetry.exposureDiffEV) <= 1.0;
      const steps = [notDistracted, crispSubject, fastEnough, goodExp].filter(Boolean).length;
      const passed = notDistracted && crispSubject && fastEnough && goodExp;
      return {
        passed,
        progress: Math.round((steps / 4) * 100),
        statusLine: passed
          ? 'AF locked straight through the downpour!'
          : !notDistracted
          ? 'AF is jumping to raindrops! Enable AF-C + Human Detection.'
          : !fastEnough
          ? 'Raise shutter to 1/250s+ to freeze the walker & raindrops.'
          : 'Raise ISO or open aperture to balance storm exposure.',
      };
    },
  },
  {
    id: 'night-city',
    title: 'Night City & Neon Lights',
    shortTitle: 'Night City',
    category: 'Action & Night',
    ambientEV: 3.5,
    ambientKelvin: 4200,
    contrastStops: 10,
    afDifficulty: 'easy',
    visualBadge: 'IBIS Shake vs ISO Noise',
    oneLineGoal: 'Shoot clean neon night streets handheld using wide aperture, IBIS, and smart ISO.',
    cameraPerspectiveHook:
      'Below your handheld shutter limit, tiny hand tremors blur the entire city — watch how Sony IBIS (5–8 stops vs 0 on α6400) rescues low-light shots!',
    subjectPlanes: [
      { id: 'neon-cars', label: 'Neon Street & Cars', distanceM: 10, xNorm: 0.5, yNorm: 0.62, speedFactor: 2.2, isPrimary: true, subjectType: 'Vehicle' },
      { id: 'skyline', label: 'City Skyline', distanceM: 45, xNorm: 0.5, yNorm: 0.32, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
    ],
    keyTakeaways: [
      { label: 'Wide Aperture (f/1.8–f/2.8)', effect: 'Floods the sensor with night light', tone: 'blue' },
      { label: 'IBIS / Tripod', effect: 'Stops hand shake at slow shutters', tone: 'green' },
      { label: 'Dual Base ISO', effect: 'Cleaner shadows without muddy grain', tone: 'green' },
    ],
    beginnerMistakeSettings: {
      aperture: 5.6,
      shutterSeconds: 1 / 4,
      iso: 200,
      focalLengthMm: 50,
      focusDistanceM: 10,
      afMode: 'AF-S',
      afArea: 'Wide',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 4200,
      ibisEnabled: false,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    getOptimalSettings: (camera: SonyCameraSpec) => ({
      aperture: 2.0,
      shutterSeconds: camera.ibisStops >= 4 ? 1 / 30 : 1 / 60,
      iso: camera.ibisStops >= 4 ? 800 : 1600,
      focalLengthMm: camera.sensorFormat === 'APS-C' ? 24 : 35,
      focusDistanceM: 10,
      afMode: 'AF-S',
      afArea: 'Center',
      subjectDetect: 'Off',
      meteringMode: 'Highlight',
      whiteBalanceK: 4200,
      ibisEnabled: camera.ibisStops > 0,
      tripodMounted: false,
      ndFilterStops: 0,
    }),
    missionTitle: 'Crisp Night Neon',
    missionHint: 'Eliminate camera shake (IBIS/tripod or faster shutter), keep exposure within ±1 EV, and keep ISO ≤ 3200.',
    evaluateMission: (settings, telemetry) => {
      const noShake = !telemetry.isCameraShaking;
      const goodExp = Math.abs(telemetry.exposureDiffEV) <= 1.0;
      const cleanIso = settings.iso <= 3200 || telemetry.noiseLevel < 0.45;
      const steps = [noShake, goodExp, cleanIso].filter(Boolean).length;
      const passed = noShake && goodExp && cleanIso;
      return {
        passed,
        progress: Math.round((steps / 3) * 100),
        statusLine: passed
          ? 'Clean, shake-free night cityscape!'
          : !noShake
          ? 'Camera is shaking! Enable IBIS, mount tripod, or raise shutter.'
          : !goodExp
          ? 'Open aperture to f/1.8–f/2.8 or raise ISO to brighten the night.'
          : 'Open aperture wider so you can lower ISO for cleaner shadows.',
      };
    },
  },
  {
    id: 'golden-morning',
    title: 'Golden Morning Sunrise',
    shortTitle: 'Morning Sun',
    category: 'Weather & Light',
    ambientEV: 11,
    ambientKelvin: 3600,
    contrastStops: 11,
    afDifficulty: 'easy',
    visualBadge: 'Warm Kelvin · Backlight Range',
    oneLineGoal: 'Preserve warm sunrise gold without blowing out the bright horizon sky.',
    cameraPerspectiveHook:
      'Auto White Balance often cools sunrise into boring gray — setting 5500K–6500K lets the camera keep the genuine golden glow!',
    subjectPlanes: [
      { id: 'morning-jogger', label: 'Morning Runner & Mist', distanceM: 6, xNorm: 0.42, yNorm: 0.65, speedFactor: 1.5, isPrimary: true, subjectType: 'Human' },
      { id: 'sunrise-horizon', label: 'Golden Hills & Sun', distanceM: 55, xNorm: 0.65, yNorm: 0.36, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
    ],
    keyTakeaways: [
      { label: '5500K–6500K WB', effect: 'Keeps golden warmth rich and vivid', tone: 'yellow' },
      { label: 'Highlight Metering', effect: 'Prevents the bright sun sky from clipping white', tone: 'blue' },
      { label: '1/250s+', effect: 'Keeps moving silhouettes crisp', tone: 'green' },
    ],
    beginnerMistakeSettings: {
      aperture: 2.8,
      shutterSeconds: 1 / 125,
      iso: 800,
      focalLengthMm: 35,
      focusDistanceM: 6,
      afMode: 'AF-S',
      afArea: 'Wide',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 3000,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    getOptimalSettings: (camera: SonyCameraSpec) => ({
      aperture: 4.0,
      shutterSeconds: 1 / 500,
      iso: 400,
      focalLengthMm: camera.sensorFormat === 'APS-C' ? 35 : 50,
      focusDistanceM: 6,
      afMode: 'AF-C',
      afArea: 'Zone',
      subjectDetect: 'Human',
      meteringMode: 'Highlight',
      whiteBalanceK: 5800,
      ibisEnabled: camera.ibisStops > 0,
      tripodMounted: false,
      ndFilterStops: 0,
    }),
    missionTitle: 'Capture Golden Hour Glow',
    missionHint: 'Keep exposure balanced (no sky clipping!) and warm White Balance to 5000K–7000K to keep sunrise colors golden.',
    evaluateMission: (settings, telemetry) => {
      const noClip = telemetry.highlightClippingPct <= 10;
      const goodExp = telemetry.exposureDiffEV >= -1.2 && telemetry.exposureDiffEV <= 0.7;
      const warmWB = settings.whiteBalanceK >= 5000 && settings.whiteBalanceK <= 7200;
      const steps = [noClip, goodExp, warmWB].filter(Boolean).length;
      const passed = noClip && goodExp && warmWB;
      return {
        passed,
        progress: Math.round((steps / 3) * 100),
        statusLine: passed
          ? 'Rich golden sunrise with clean sky highlights!'
          : !noClip
          ? 'Bright sky is clipping! Speed up shutter or lower ISO.'
          : !warmWB
          ? 'Dial White Balance to 5200K–6800K so morning gold shines.'
          : 'Center exposure around 0 EV.',
      };
    },
  },
  {
    id: 'pitch-dark-astro',
    title: 'Too Dark / Milky Way Night',
    shortTitle: 'Pitch Dark',
    category: 'Action & Night',
    ambientEV: -7.0,
    ambientKelvin: 4000,
    contrastStops: 8,
    afDifficulty: 'too-dark',
    visualBadge: 'AF Fails · Manual Focus + 500 Rule',
    oneLineGoal: 'Overcome pitch darkness where Autofocus hunts — switch to MF + Focus Peaking, Tripod, Wide Fast Lens & Long Exposure.',
    cameraPerspectiveHook:
      'At EV -7, phase-detect AF pixels starve of light and hunt endlessly. Switch to MF with Focus Peaking, dial to ∞, and stay under the star-trail shutter limit!',
    subjectPlanes: [
      { id: 'pine-ridge', label: 'Silhouette Pines', distanceM: 35, xNorm: 0.5, yNorm: 0.78, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
      { id: 'milky-way', label: 'Milky Way Stars', distanceM: 60, xNorm: 0.5, yNorm: 0.35, speedFactor: 0, isPrimary: true, subjectType: 'Landscape' },
    ],
    keyTakeaways: [
      { label: 'MF + Focus ∞', effect: 'Bypasses pitch-dark AF hunting completely', tone: 'green' },
      { label: 'Tripod + 8–15s', effect: 'Gathers faint starlight without star trails', tone: 'blue' },
      { label: 'f/1.8 + ISO 3200', effect: 'Wide-open glass + clean high ISO', tone: 'blue' },
    ],
    beginnerMistakeSettings: {
      aperture: 4.0,
      shutterSeconds: 1 / 30,
      iso: 800,
      focalLengthMm: 35,
      focusDistanceM: 8,
      afMode: 'AF-S',
      afArea: 'Wide',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 4200,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    getOptimalSettings: (camera: SonyCameraSpec) => ({
      aperture: 1.8,
      shutterSeconds: 15,
      iso: 3200,
      focalLengthMm: camera.sensorFormat === 'APS-C' ? 16 : 24,
      focusDistanceM: 60,
      afMode: 'MF',
      afArea: 'Center',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 4000,
      ibisEnabled: false,
      tripodMounted: true,
      ndFilterStops: 0,
      showFocusPeaking: true,
    }),
    missionTitle: 'Nail Pinpoint Milky Way',
    missionHint: 'Mount Tripod, switch to MF at ∞, use wide aperture (≤ f/2.8), long shutter (8–15s without star trails), and ISO 1600–6400.',
    evaluateMission: (settings, telemetry) => {
      const manualInf = settings.afMode === 'MF' && settings.focusDistanceM >= 50;
      const onTripod = settings.tripodMounted;
      const noTrails = telemetry.starTrailRatio <= 1.15 && settings.shutterSeconds >= 4;
      const brightEnough = telemetry.exposureDiffEV >= -1.8 && telemetry.exposureDiffEV <= 1.5;
      const steps = [manualInf, onTripod, noTrails, brightEnough].filter(Boolean).length;
      const passed = manualInf && onTripod && noTrails && brightEnough;
      return {
        passed,
        progress: Math.round((steps / 4) * 100),
        statusLine: passed
          ? 'Pinpoint Milky Way stars in pitch darkness!'
          : !manualInf
          ? 'Too dark for AF! Switch to MF and drag Focus Distance to ∞.'
          : !onTripod
          ? 'Enable Tripod mount for multi-second night exposure!'
          : !noTrails
          ? settings.shutterSeconds < 4
            ? 'Lengthen shutter to 8s–15s to gather starlight.'
            : 'Stars are trailing! Use a wider lens (16mm) or shorter shutter.'
          : 'Open to f/1.4–f/2.0 and raise ISO to 3200.',
      };
    },
  },
  {
    id: 'wildlife-animals',
    title: 'Wildlife & Fast Animals',
    shortTitle: 'Wildlife',
    category: 'Nature & Parks',
    ambientEV: 13,
    ambientKelvin: 5400,
    contrastStops: 7,
    afDifficulty: 'fast-moving',
    visualBadge: 'Sony AI Bird/Animal Eye · 1.5× Reach',
    oneLineGoal: 'Freeze a swooping kingfisher & bounding fox with AI Animal/Bird AF and telephoto reach.',
    cameraPerspectiveHook:
      'Your α6700 APS-C sensor crops 1.5× tighter — turning a 200mm lens into 300mm reach while the AI chip locks straight onto the bird’s tiny eye!',
    subjectPlanes: [
      { id: 'wildlife-subject', label: 'Kingfisher & Fox', distanceM: 14, xNorm: 0.54, yNorm: 0.48, speedFactor: 4.5, isPrimary: true, subjectType: 'Animal/Bird' },
      { id: 'meadow-bg', label: 'Forest Clearing', distanceM: 48, xNorm: 0.5, yNorm: 0.35, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
    ],
    keyTakeaways: [
      { label: '1/1000s – 1/2000s', effect: 'Freezes fast flapping wings completely', tone: 'blue' },
      { label: 'AF-C + Animal/Bird AI', effect: 'Tracks eye across every frame', tone: 'green' },
      { label: '1.5× APS-C Reach', effect: 'α6700 brings shy wildlife 50% closer', tone: 'green' },
    ],
    beginnerMistakeSettings: {
      aperture: 5.6,
      shutterSeconds: 1 / 60,
      iso: 100,
      focalLengthMm: 50,
      focusDistanceM: 14,
      afMode: 'AF-S',
      afArea: 'Center',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 5400,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    getOptimalSettings: (camera: SonyCameraSpec) => ({
      aperture: 4.0,
      shutterSeconds: 1 / 2000,
      iso: 400,
      focalLengthMm: camera.sensorFormat === 'APS-C' ? 135 : 200,
      focusDistanceM: 14,
      afMode: 'AF-C',
      afArea: 'Tracking',
      subjectDetect: 'Animal/Bird',
      meteringMode: 'Multi',
      whiteBalanceK: 5400,
      ibisEnabled: camera.ibisStops > 0,
      tripodMounted: false,
      ndFilterStops: 0,
    }),
    missionTitle: 'Freeze Wildlife in Flight',
    missionHint: 'Use AF-C + Animal/Bird Detect, zoom ≥ 105mm, shutter ≥ 1/1000s, and balance exposure.',
    evaluateMission: (settings, telemetry) => {
      const afLocked = settings.afMode === 'AF-C' && settings.subjectDetect === 'Animal/Bird';
      const frozen = settings.shutterSeconds <= 1 / 1000;
      const zoomed = telemetry.effectiveFocalMm >= 135;
      const goodExp = Math.abs(telemetry.exposureDiffEV) <= 1.0;
      const steps = [afLocked, frozen, zoomed, goodExp].filter(Boolean).length;
      const passed = afLocked && frozen && zoomed && goodExp;
      return {
        passed,
        progress: Math.round((steps / 4) * 100),
        statusLine: passed
          ? 'Tack-sharp bird eye & frozen wings!'
          : !afLocked
          ? 'Switch to AF-C + Animal/Bird Subject Detect!'
          : !frozen
          ? 'Wings are smearing — boost shutter to 1/1000s or faster!'
          : !zoomed
          ? 'Zoom telephoto (105mm–200mm) to fill the frame.'
          : 'Raise ISO (e.g. 400–800) to match your fast shutter.',
      };
    },
  },
  {
    id: 'national-parks',
    title: 'National Parks & Grand Vistas',
    shortTitle: 'National Parks',
    category: 'Nature & Parks',
    ambientEV: 13.5,
    ambientKelvin: 5600,
    contrastStops: 9,
    afDifficulty: 'multi-depth',
    visualBadge: 'Wide Angle · Hyperfocal Sharpness',
    oneLineGoal: 'Make foreground wildflowers (2.2m) AND distant alpine peaks (∞) razor sharp together.',
    cameraPerspectiveHook:
      'At 16mm and f/11, focusing just 3–4m ahead hits the Hyperfocal sweet spot — locking everything from your boots to the mountain peaks in crisp focus!',
    subjectPlanes: [
      { id: 'wildflowers', label: 'Foreground Flowers & Rock', distanceM: 2.2, xNorm: 0.35, yNorm: 0.8, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
      { id: 'pine-valley', label: 'Pine Lake & Valley', distanceM: 16, xNorm: 0.5, yNorm: 0.56, speedFactor: 0, isPrimary: true, subjectType: 'Landscape' },
      { id: 'alpine-peaks', label: 'Snowy Alpine Peaks', distanceM: 60, xNorm: 0.5, yNorm: 0.28, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
    ],
    keyTakeaways: [
      { label: '14–24mm Wide', effect: 'Captures grand sweeping scale', tone: 'blue' },
      { label: 'f/8 – f/11', effect: 'Peak lens sharpness + deep front-to-back DoF', tone: 'green' },
      { label: 'ISO 100', effect: 'Maximum dynamic range for sky & shadows', tone: 'green' },
    ],
    beginnerMistakeSettings: {
      aperture: 1.8,
      shutterSeconds: 1 / 4000,
      iso: 100,
      focalLengthMm: 50,
      focusDistanceM: 2.2,
      afMode: 'AF-S',
      afArea: 'Spot',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 5600,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    getOptimalSettings: (camera: SonyCameraSpec) => ({
      aperture: 11,
      shutterSeconds: 1 / 125,
      iso: 100,
      focalLengthMm: camera.sensorFormat === 'APS-C' ? 16 : 24,
      focusDistanceM: 4.5,
      afMode: 'AF-S',
      afArea: 'Center',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 5600,
      ibisEnabled: camera.ibisStops > 0,
      tripodMounted: false,
      ndFilterStops: 0,
    }),
    missionTitle: 'Front-to-Back Park Sharpness',
    missionHint: 'Go wide (≤ 24mm eq), close aperture to f/8–f/11, keep ISO 100–200, and get BOTH flowers & mountains sharp!',
    evaluateMission: (settings, telemetry) => {
      const flowersSharp = telemetry.planeSharpness['wildflowers']?.isSharp ?? false;
      const peaksSharp = telemetry.planeSharpness['alpine-peaks']?.isSharp ?? false;
      const wideEnough = telemetry.effectiveFocalMm <= 36;
      const goodExp = Math.abs(telemetry.exposureDiffEV) <= 1.0 && settings.iso <= 400;
      const steps = [flowersSharp, peaksSharp, wideEnough, goodExp].filter(Boolean).length;
      const passed = flowersSharp && peaksSharp && wideEnough && goodExp;
      return {
        passed,
        progress: Math.round((steps / 4) * 100),
        statusLine: passed
          ? 'Epic hyperfocal vista — flowers to peaks crystal sharp!'
          : !wideEnough
          ? 'Zoom wider (14–24mm) to take in the grand park vista.'
          : !flowersSharp || !peaksSharp
          ? 'Stop down to f/8–f/11 and focus around 4–6m for front-to-back focus!'
          : 'Balance exposure near 0 EV at low ISO (100–200).',
      };
    },
  },
  {
    id: 'flowing-water',
    title: 'Waterfalls & Flowing Streams',
    shortTitle: 'Waterfalls',
    category: 'Nature & Parks',
    ambientEV: 12,
    ambientKelvin: 5400,
    contrastStops: 8,
    afDifficulty: 'easy',
    visualBadge: 'Frozen Drops vs Silky Mist · ND Filter',
    oneLineGoal: 'Transform choppy rushing water into silky misty ribbons using slow shutter + ND filter.',
    cameraPerspectiveHook:
      'Slowing shutter to 1/2s in daylight floods the sensor with too much light — snapping on an ND64 filter acts like sunglasses for your lens!',
    subjectPlanes: [
      { id: 'moss-rocks', label: 'Mossy Foreground Rocks', distanceM: 2.5, xNorm: 0.3, yNorm: 0.78, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
      { id: 'waterfall', label: 'Cascading Waterfall', distanceM: 8, xNorm: 0.52, yNorm: 0.5, speedFactor: 3.2, isPrimary: true, subjectType: 'Water' },
      { id: 'forest-canopy', label: 'Forest Canopy', distanceM: 28, xNorm: 0.5, yNorm: 0.22, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
    ],
    keyTakeaways: [
      { label: '1/1000s', effect: 'Freezes every single splash droplet mid-air', tone: 'blue' },
      { label: '1/4s – 2s + Tripod', effect: 'Paints water into silky dreamy ribbons', tone: 'green' },
      { label: 'ND64 Filter (-6 EV)', effect: 'Prevents daylight whiteout during slow shutter', tone: 'blue' },
    ],
    beginnerMistakeSettings: {
      aperture: 2.8,
      shutterSeconds: 1 / 1000,
      iso: 400,
      focalLengthMm: 24,
      focusDistanceM: 8,
      afMode: 'AF-S',
      afArea: 'Center',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 5400,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    getOptimalSettings: (camera: SonyCameraSpec) => ({
      aperture: 8.0,
      shutterSeconds: 1 / 2,
      iso: 200,
      focalLengthMm: camera.sensorFormat === 'APS-C' ? 24 : 35,
      focusDistanceM: 7.0,
      afMode: 'AF-S',
      afArea: 'Center',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 5400,
      ibisEnabled: false,
      tripodMounted: true,
      ndFilterStops: 6,
    }),
    missionTitle: 'Paint Silky Waterfall Mist',
    missionHint: 'Slow shutter to 1/4s or longer, enable Tripod + ND filter so rocks stay sharp and exposure isn’t blown out!',
    evaluateMission: (settings, telemetry) => {
      const silky = settings.shutterSeconds >= 0.25;
      const steady = !telemetry.isCameraShaking;
      const goodExp = Math.abs(telemetry.exposureDiffEV) <= 1.0;
      const steps = [silky, steady, goodExp].filter(Boolean).length;
      const passed = silky && steady && goodExp;
      return {
        passed,
        progress: Math.round((steps / 3) * 100),
        statusLine: passed
          ? 'Dreamy silky waterfall with tack-sharp mossy rocks!'
          : !silky
          ? 'Slow shutter to 1/4s, 1/2s, or 1s to turn droplets silky!'
          : !goodExp
          ? 'Too bright for slow shutter! Turn on the ND8/ND64 Filter & close aperture.'
          : 'Turn on Tripod so the mossy rocks stay crisp during long exposure!',
      };
    },
  },
  {
    id: 'bokeh-portrait',
    title: 'Portrait & Creamy Bokeh',
    shortTitle: 'Bokeh Portrait',
    category: 'People',
    ambientEV: 10,
    ambientKelvin: 5200,
    contrastStops: 7,
    afDifficulty: 'easy',
    visualBadge: 'Wide f/1.8 · Eye AF · Compression',
    oneLineGoal: 'Lock razor-sharp focus on the eye while melting background fairy lights into glowing bokeh orbs.',
    cameraPerspectiveHook:
      'Longer focal length (50–85mm) + wide f/1.4–f/2.0 aperture expands background light points into large circular bokeh discs!',
    subjectPlanes: [
      { id: 'portrait-subject', label: 'Portrait Subject', distanceM: 2.0, xNorm: 0.5, yNorm: 0.54, speedFactor: 0.15, isPrimary: true, subjectType: 'Human' },
      { id: 'fairy-lights', label: 'Background Lights & Trees', distanceM: 12, xNorm: 0.5, yNorm: 0.35, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
    ],
    keyTakeaways: [
      { label: 'f/1.4 – f/2.0', effect: 'Creates huge creamy circular bokeh orbs', tone: 'green' },
      { label: '50–85mm Lens', effect: 'Natural flattering proportions & compression', tone: 'blue' },
      { label: 'Human Eye AF', effect: 'At f/1.8 even 3cm off misses the eye', tone: 'green' },
    ],
    beginnerMistakeSettings: {
      aperture: 11,
      shutterSeconds: 1 / 60,
      iso: 400,
      focalLengthMm: 24,
      focusDistanceM: 2.0,
      afMode: 'AF-S',
      afArea: 'Center',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 5200,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    getOptimalSettings: (camera: SonyCameraSpec) => ({
      aperture: 1.8,
      shutterSeconds: 1 / 250,
      iso: 100,
      focalLengthMm: camera.sensorFormat === 'APS-C' ? 50 : 85,
      focusDistanceM: 2.0,
      afMode: 'AF-C',
      afArea: 'Tracking',
      subjectDetect: 'Human',
      meteringMode: 'Multi',
      whiteBalanceK: 5400,
      ibisEnabled: camera.ibisStops > 0,
      tripodMounted: false,
      ndFilterStops: 0,
    }),
    missionTitle: 'Create Creamy Portrait Bokeh',
    missionHint: 'Open to f/1.4–f/2.0, zoom to ≥ 50mm eq, lock Human Eye AF onto the subject (2.0m), and balance exposure.',
    evaluateMission: (settings, telemetry) => {
      const wideOpen = settings.aperture <= 2.0;
      const creamyBg = (telemetry.planeSharpness['fairy-lights']?.cocPx ?? 0) >= 6.5;
      const sharpFace = telemetry.planeSharpness['portrait-subject']?.isSharp ?? false;
      const goodExp = Math.abs(telemetry.exposureDiffEV) <= 1.0;
      const steps = [wideOpen, creamyBg, sharpFace, goodExp].filter(Boolean).length;
      const passed = wideOpen && creamyBg && sharpFace && goodExp;
      return {
        passed,
        progress: Math.round((steps / 4) * 100),
        statusLine: passed
          ? 'Studio-grade subject separation & dreamy bokeh orbs!'
          : !wideOpen
          ? 'Open aperture wide (f/1.4–f/2.0) to melt the background.'
          : !creamyBg
          ? 'Zoom to 50mm–85mm to enlarge those background bokeh discs!'
          : !sharpFace
          ? 'Keep focus locked cleanly at 2.0m on the subject.'
          : 'Speed up shutter to compensate for the bright wide aperture.',
      };
    },
  },
  {
    id: 'fast-sports',
    title: 'Fast Sports & Global Shutter',
    shortTitle: 'Fast Sports',
    category: 'Action & Night',
    ambientEV: 13.5,
    ambientKelvin: 5500,
    contrastStops: 7,
    afDifficulty: 'fast-moving',
    visualBadge: '1/2000s+ · Rolling vs Global Shutter',
    oneLineGoal: 'Freeze explosive tennis/sprint action without motion smear or electronic rolling shutter lean.',
    cameraPerspectiveHook:
      'Switch to Electronic Shutter on standard cameras to see the swinging racket bend (Rolling Shutter) — then pick Sony α9 III in the dropdown to watch Global Shutter eliminate bend instantly!',
    subjectPlanes: [
      { id: 'athlete', label: 'Tennis Player & Ball', distanceM: 9, xNorm: 0.5, yNorm: 0.56, speedFactor: 6.5, isPrimary: true, subjectType: 'Human' },
      { id: 'stadium-bg', label: 'Court & Stands', distanceM: 35, xNorm: 0.5, yNorm: 0.34, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
    ],
    keyTakeaways: [
      { label: '1/2000s – 1/4000s', effect: 'Stops a 120mph ball & racket crisp', tone: 'blue' },
      { label: 'Mech vs Global Shutter', effect: 'Prevents bent rackets & jello warp', tone: 'green' },
      { label: 'AF-C + Tracking', effect: 'Predicts rapid forward/side speed', tone: 'green' },
    ],
    beginnerMistakeSettings: {
      aperture: 4.0,
      shutterSeconds: 1 / 60,
      iso: 100,
      focalLengthMm: 70,
      focusDistanceM: 9,
      afMode: 'AF-S',
      afArea: 'Center',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 5500,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
      shutterType: 'electronic',
    },
    getOptimalSettings: (camera: SonyCameraSpec) => ({
      aperture: 2.8,
      shutterSeconds: 1 / 4000,
      iso: 200,
      focalLengthMm: camera.sensorFormat === 'APS-C' ? 70 : 105,
      focusDistanceM: 9,
      afMode: 'AF-C',
      afArea: 'Tracking',
      subjectDetect: 'Human',
      meteringMode: 'Multi',
      whiteBalanceK: 5500,
      ibisEnabled: camera.ibisStops > 0,
      tripodMounted: false,
      ndFilterStops: 0,
      shutterType: camera.hasGlobalShutter
        ? 'global'
        : camera.maxMechShutterDenom > 0
        ? 'mechanical'
        : 'electronic',
    }),
    missionTitle: 'Freeze Pro Sports Action',
    missionHint: 'Set shutter ≥ 1/2000s, use AF-C + Tracking, avoid rolling shutter skew (Mechanical or Global shutter), and balance exposure.',
    evaluateMission: (settings, telemetry) => {
      const ultraFast = settings.shutterSeconds <= 1 / 2000;
      const tracking = settings.afMode === 'AF-C';
      const noWarp = telemetry.rollingShutterSkew < 0.2;
      const goodExp = Math.abs(telemetry.exposureDiffEV) <= 1.0;
      const steps = [ultraFast, tracking, noWarp, goodExp].filter(Boolean).length;
      const passed = ultraFast && tracking && noWarp && goodExp;
      return {
        passed,
        progress: Math.round((steps / 4) * 100),
        statusLine: passed
          ? 'Ball & racket frozen crisp with zero shutter warp!'
          : !ultraFast
          ? 'Crank shutter to 1/2000s or 1/4000s to freeze the swing!'
          : !tracking
          ? 'Switch to AF-C so focus keeps pace with the athlete!'
          : !noWarp
          ? 'Electronic shutter is bending the racket! Use Mechanical Shutter or try Sony α9 III Global Shutter.'
          : 'Open aperture or bump ISO to balance the fast shutter.',
      };
    },
  },
  {
    id: 'harsh-midday',
    title: 'Harsh Midday Sun',
    shortTitle: 'Harsh Sun',
    category: 'Weather & Light',
    ambientEV: 15,
    ambientKelvin: 5600,
    contrastStops: 12,
    afDifficulty: 'easy',
    visualBadge: 'EV 15 Sunny 16 · Zebra Clipping',
    oneLineGoal: 'Tame blinding overhead midday sun without blowing highlights to pure white.',
    cameraPerspectiveHook:
      'At EV 15, shooting f/1.8 maxes out your shutter speed ceiling — watch Zebras flash across clipped sky & sand until you stop down or use Highlight Metering!',
    subjectPlanes: [
      { id: 'canyon-hiker', label: 'Sunlit Hiker & Arch', distanceM: 5, xNorm: 0.48, yNorm: 0.62, speedFactor: 0.3, isPrimary: true, subjectType: 'Human' },
      { id: 'bright-cliffs', label: 'Blazing Sandstone Cliffs', distanceM: 32, xNorm: 0.5, yNorm: 0.32, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
    ],
    keyTakeaways: [
      { label: 'Sunny 16 Baseline', effect: 'ISO 100 · f/16 · 1/125s = balanced bright sun', tone: 'yellow' },
      { label: 'Highlight Metering', effect: 'Protects clouds & skin from pure white clip', tone: 'blue' },
      { label: 'Zebras Toggle', effect: 'Shows clipped areas instantly in viewfinder', tone: 'red' },
    ],
    beginnerMistakeSettings: {
      aperture: 1.8,
      shutterSeconds: 1 / 1000,
      iso: 400,
      focalLengthMm: 35,
      focusDistanceM: 5,
      afMode: 'AF-S',
      afArea: 'Wide',
      subjectDetect: 'Human',
      meteringMode: 'Multi',
      whiteBalanceK: 5600,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
      showZebras: true,
    },
    getOptimalSettings: (camera: SonyCameraSpec) => ({
      aperture: 8.0,
      shutterSeconds: 1 / 500,
      iso: 100,
      focalLengthMm: camera.sensorFormat === 'APS-C' ? 24 : 35,
      focusDistanceM: 5,
      afMode: 'AF-S',
      afArea: 'Wide',
      subjectDetect: 'Human',
      meteringMode: 'Highlight',
      whiteBalanceK: 5600,
      ibisEnabled: camera.ibisStops > 0,
      tripodMounted: false,
      ndFilterStops: 0,
      showZebras: true,
    }),
    missionTitle: 'Rescue Blown Midday Highlights',
    missionHint: 'Drop ISO to 100, close aperture or add ND/faster shutter until Highlight Clipping drops to 0% with balanced exposure.',
    evaluateMission: (settings, telemetry) => {
      const noClip = telemetry.highlightClippingPct === 0;
      const goodExp = telemetry.exposureDiffEV >= -1.2 && telemetry.exposureDiffEV <= 0.4;
      const baseIso = settings.iso <= 200;
      const steps = [noClip, goodExp, baseIso].filter(Boolean).length;
      const passed = noClip && goodExp && baseIso;
      return {
        passed,
        progress: Math.round((steps / 3) * 100),
        statusLine: passed
          ? 'Zero blown highlights — rich midday detail preserved!'
          : !baseIso
          ? 'Drop ISO down to base (100–200) in bright sun.'
          : !noClip
          ? 'Highlights are clipping! Close aperture to f/8–f/16 or speed up shutter.'
          : 'Balance exposure near -0.5 to 0 EV to keep rich shadows too.',
      };
    },
  },
  {
    id: 'indoor-candle',
    title: 'Indoor Candlelit Event',
    shortTitle: 'Indoor Warm',
    category: 'People',
    ambientEV: 4.5,
    ambientKelvin: 2800,
    contrastStops: 9,
    afDifficulty: 'easy',
    visualBadge: 'IBIS ≠ Subject Freeze · Warm WB',
    oneLineGoal: 'Freeze moving guests in dim warm light — learning why IBIS stops YOUR hand shake, NOT moving people!',
    cameraPerspectiveHook:
      'Beginners drop shutter to 1/8s trusting 5-axis IBIS — the table stays sharp while people turn into ghosts! Use f/1.8 + 1/125s + ISO 1600 instead.',
    subjectPlanes: [
      { id: 'dinner-guests', label: 'Animated Guests & Candles', distanceM: 2.8, xNorm: 0.5, yNorm: 0.58, speedFactor: 1.4, isPrimary: true, subjectType: 'Human' },
      { id: 'warm-room', label: 'Dim Cozy Dining Room', distanceM: 9, xNorm: 0.5, yNorm: 0.38, speedFactor: 0, isPrimary: false, subjectType: 'Landscape' },
    ],
    keyTakeaways: [
      { label: '≥ 1/125s for People', effect: 'IBIS stabilizes YOUR hands, NOT moving guests!', tone: 'red' },
      { label: 'f/1.8 + Higher ISO', effect: 'Always better to have slight grain than motion blur', tone: 'green' },
      { label: '3200K–4200K WB', effect: 'Tames muddy orange tungsten while keeping cozy glow', tone: 'blue' },
    ],
    beginnerMistakeSettings: {
      aperture: 4.0,
      shutterSeconds: 1 / 8,
      iso: 400,
      focalLengthMm: 35,
      focusDistanceM: 2.8,
      afMode: 'AF-S',
      afArea: 'Wide',
      subjectDetect: 'Human',
      meteringMode: 'Multi',
      whiteBalanceK: 6500,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    getOptimalSettings: (camera: SonyCameraSpec) => ({
      aperture: 1.8,
      shutterSeconds: 1 / 125,
      iso: 1600,
      focalLengthMm: camera.sensorFormat === 'APS-C' ? 24 : 35,
      focusDistanceM: 2.8,
      afMode: 'AF-C',
      afArea: 'Wide',
      subjectDetect: 'Human',
      meteringMode: 'Multi',
      whiteBalanceK: 3600,
      ibisEnabled: camera.ibisStops > 0,
      tripodMounted: false,
      ndFilterStops: 0,
    }),
    missionTitle: 'Freeze Dim Indoor Moments',
    missionHint: 'Keep shutter ≥ 1/125s so moving guests stay crisp, open aperture to f/1.4–f/2.0, raise ISO, and cool WB to 3000K–4400K.',
    evaluateMission: (settings, telemetry) => {
      const peopleSharp = settings.shutterSeconds <= 1 / 125;
      const goodExp = Math.abs(telemetry.exposureDiffEV) <= 1.0;
      const balancedWB = settings.whiteBalanceK >= 2800 && settings.whiteBalanceK <= 4500;
      const steps = [peopleSharp, goodExp, balancedWB].filter(Boolean).length;
      const passed = peopleSharp && goodExp && balancedWB;
      return {
        passed,
        progress: Math.round((steps / 3) * 100),
        statusLine: passed
          ? 'Crisp, natural candlelit portraits — no ghostly blur!'
          : !peopleSharp
          ? 'Guests are motion-blurred! Raise shutter to 1/125s+ (IBIS cannot freeze moving people).'
          : !balancedWB
          ? 'Room is overly orange! Cool White Balance down to 3200K–4200K.'
          : 'Open aperture to f/1.8 and raise ISO to 1600–3200 for clean indoor exposure.',
      };
    },
  },
];

export function getScenarioById(id: string): ScenarioSpec {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
