import type { GuidedLesson } from '../types/camera';

export const GUIDED_LESSONS: GuidedLesson[] = [
  {
    id: 'meet-camera',
    stepNumber: 1,
    title: 'Inside Your Sony Camera',
    shortTitle: 'Camera Inside',
    subtitle: 'Watch light enter the lens, squeeze through the iris, sweep past the shutter, and hit your sensor.',
    scenarioId: 'national-parks',
    focusDiagramPart: 'overview',
    highlightedControls: ['camera', 'focal'],
    initialSettings: {
      aperture: 8.0,
      shutterSeconds: 1 / 125,
      iso: 100,
      focalLengthMm: 24,
      focusDistanceM: 6,
      afMode: 'AF-S',
      afArea: 'Center',
      subjectDetect: 'Off',
      whiteBalanceK: 5600,
      ndFilterStops: 0,
      tripodMounted: false,
    },
    visualEquations: [
      { cause: 'APS-C Sensor (α6700)', arrow: '→', effect: '1.5× tighter crop · extra telephoto reach', accent: 'blue' },
      { cause: 'Full-Frame Sensor (α7 IV)', arrow: '→', effect: '1.0× wider view · +1.1 stops cleaner night ISO', accent: 'green' },
    ],
    missionTitle: 'Try Switching Sony Sensors',
    missionInstruction:
      'Use the Sony Camera dropdown in the top bar (or drag Focal Length) to watch how APS-C vs Full-Frame changes your frame!',
    checkMission: (settings, _telemetry, camera, didSwitchCamera) => {
      const passed = didSwitchCamera || settings.focalLengthMm !== 24;
      return {
        passed,
        feedback: passed
          ? `Nice! You saw ${camera.shortName}'s ${camera.sensorFormat} (${camera.cropFactor}×) view in action.`
          : 'Switch cameras in the top dropdown or slide Focal Length to see the sensor box shift.',
      };
    },
  },
  {
    id: 'aperture-eye',
    stepNumber: 2,
    title: 'Aperture: The Camera’s Eye',
    shortTitle: 'Aperture (f/)',
    subtitle: 'See the 9 metal blades open wide for creamy blur or close tight to sharpen an entire group of 5.',
    scenarioId: 'group-photo',
    focusDiagramPart: 'aperture',
    highlightedControls: ['aperture', 'shutter', 'iso'],
    initialSettings: {
      aperture: 1.8,
      shutterSeconds: 1 / 1000,
      iso: 100,
      focalLengthMm: 24,
      focusDistanceM: 2.6,
      afMode: 'AF-S',
      afArea: 'Wide',
      subjectDetect: 'Human',
      whiteBalanceK: 5500,
      ndFilterStops: 0,
      tripodMounted: false,
    },
    visualEquations: [
      { cause: 'Small f-number (f/1.8)', arrow: '→', effect: 'Wide iris · Brighter · Blurry background (Bokeh)', accent: 'blue' },
      { cause: 'Large f-number (f/8)', arrow: '→', effect: 'Tiny iris · Darker · Everyone front-to-back sharp', accent: 'green' },
    ],
    missionTitle: 'Sharpen Both Rows of the Group',
    missionInstruction:
      'Notice the back row is blurry at f/1.8! Close Aperture to f/5.6–f/8 and balance shutter/ISO so ALL 5 people are sharp.',
    checkMission: (settings, telemetry) => {
      const bothSharp =
        (telemetry.planeSharpness['front-row']?.isSharp ?? false) &&
        (telemetry.planeSharpness['back-row']?.isSharp ?? false);
      const balanced = Math.abs(telemetry.exposureDiffEV) <= 1.2;
      const passed = bothSharp && balanced && settings.aperture >= 5.6;
      return {
        passed,
        feedback: passed
          ? 'Both rows snapped into focus! Watch how the green Depth of Field band expanded.'
          : !bothSharp
          ? 'Slide Aperture toward f/5.6 or f/8 and watch the back row sharpen!'
          : 'Now slow shutter slightly (e.g. 1/125s) or bump ISO so the exposure meter centers.',
      };
    },
  },
  {
    id: 'shutter-time',
    stepNumber: 3,
    title: 'Shutter Speed: Freezing & Painting Time',
    shortTitle: 'Shutter Speed',
    subtitle: 'The shutter curtain decides how long light strikes your sensor — freezing splashes or turning waterfalls to silk.',
    scenarioId: 'flowing-water',
    focusDiagramPart: 'shutter',
    highlightedControls: ['shutter', 'nd', 'tripod', 'aperture'],
    initialSettings: {
      aperture: 8.0,
      shutterSeconds: 1 / 500,
      iso: 200,
      focalLengthMm: 24,
      focusDistanceM: 7,
      afMode: 'AF-S',
      afArea: 'Center',
      subjectDetect: 'Off',
      whiteBalanceK: 5400,
      ndFilterStops: 0,
      tripodMounted: false,
    },
    visualEquations: [
      { cause: 'Fast Shutter (1/1000s)', arrow: '→', effect: 'Freezes water droplets & flying wings solid', accent: 'blue' },
      { cause: 'Slow Shutter (1/2s + Tripod)', arrow: '→', effect: 'Paints silky water mist (use ND filter in daylight)', accent: 'green' },
    ],
    missionTitle: 'Turn the Waterfall Silky Smooth',
    missionInstruction:
      'Slow Shutter to 1/4s or longer, turn ON Tripod (stops camera shake), and add the ND64 Filter so the daylight waterfall doesn’t blow out!',
    checkMission: (settings, telemetry) => {
      const silky = settings.shutterSeconds >= 0.25;
      const steady = !telemetry.isCameraShaking;
      const goodExp = Math.abs(telemetry.exposureDiffEV) <= 1.2;
      const passed = silky && steady && goodExp;
      return {
        passed,
        feedback: passed
          ? 'Silky flowing water with crisp mossy rocks — you mastered time!'
          : !silky
          ? 'Drag Shutter slower (left) to 1/4s, 1/2s, or 1s.'
          : !goodExp
          ? 'Daylight is flooding the sensor — click ND64 Filter to cut 6 stops of light!'
          : 'Click Tripod Mount so your hands don’t blur the rocks.',
      };
    },
  },
  {
    id: 'iso-sensor',
    stepNumber: 4,
    title: 'ISO: Amplifying Sensor Light',
    shortTitle: 'ISO & Grain',
    subtitle: 'When the city turns dark, ISO amplifies the electrical signal from photons — brighten the night while keeping grain clean.',
    scenarioId: 'night-city',
    focusDiagramPart: 'iso',
    highlightedControls: ['iso', 'aperture', 'shutter'],
    initialSettings: {
      aperture: 2.0,
      shutterSeconds: 1 / 60,
      iso: 100,
      focalLengthMm: 24,
      focusDistanceM: 10,
      afMode: 'AF-S',
      afArea: 'Center',
      subjectDetect: 'Off',
      whiteBalanceK: 4200,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    visualEquations: [
      { cause: 'Low ISO (100–800)', arrow: '→', effect: 'Silky smooth shadows · Max dynamic range', accent: 'green' },
      { cause: 'High ISO (12800+)', arrow: '→', effect: 'Brightens darkness · Adds digital grain noise', accent: 'blue' },
    ],
    missionTitle: 'Light Up the Night Cleanly',
    missionInstruction:
      'The neon street is too dark at ISO 100! Raise ISO to around 800–3200 (notice your camera’s Dual Base ISO badge) until exposure hits 0 EV.',
    checkMission: (settings, telemetry) => {
      const goodExp = Math.abs(telemetry.exposureDiffEV) <= 1.0;
      const reasonableIso = settings.iso >= 400 && settings.iso <= 6400;
      const passed = goodExp && reasonableIso && !telemetry.isCameraShaking;
      return {
        passed,
        feedback: passed
          ? `Balanced neon night at ISO ${settings.iso} with clean shadows!`
          : !goodExp
          ? 'Slide ISO up toward 800–1600 (or slow shutter slightly with IBIS) until meter hits 0 EV.'
          : 'Keep ISO ≤ 6400 so shadows stay crisp instead of grainy.',
      };
    },
  },
  {
    id: 'exposure-triangle',
    stepNumber: 5,
    title: 'The Exposure Triangle & Light Meter',
    shortTitle: 'Triangle & EV',
    subtitle: 'Aperture, Shutter, and ISO are linked like three faucets filling one bucket of light — watch the live Histogram & EV meter balance.',
    scenarioId: 'bokeh-portrait',
    focusDiagramPart: 'triangle',
    highlightedControls: ['aperture', 'shutter', 'iso'],
    initialSettings: {
      aperture: 5.6,
      shutterSeconds: 1 / 1000,
      iso: 100,
      focalLengthMm: 50,
      focusDistanceM: 2.0,
      afMode: 'AF-C',
      afArea: 'Tracking',
      subjectDetect: 'Human',
      whiteBalanceK: 5400,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    visualEquations: [
      { cause: 'Meter < 0 EV (Left)', arrow: '→', effect: 'Underexposed — open f/, slow shutter, or raise ISO', accent: 'blue' },
      { cause: 'Meter = 0 EV (Green)', arrow: '→', effect: 'Balanced exposure — rich highlights & shadows', accent: 'green' },
    ],
    missionTitle: 'Balance Bokeh + 0 EV Exposure',
    missionInstruction:
      'Open Aperture to f/1.8 for creamy background orbs, then rebalance Shutter/ISO so the EV meter lands right in the green zone (-0.7 to +0.7 EV)!',
    checkMission: (settings, telemetry) => {
      const wide = settings.aperture <= 2.0;
      const spotOn = Math.abs(telemetry.exposureDiffEV) <= 0.75;
      const passed = wide && spotOn;
      return {
        passed,
        feedback: passed
          ? 'Triangle mastered! Creamy bokeh AND spot-on 0 EV histogram.'
          : !wide
          ? 'First open Aperture to f/1.8 or f/1.4 to unlock dreamy bokeh.'
          : 'Now nudge Shutter Speed until the green EV meter hits 0.0!',
      };
    },
  },
  {
    id: 'autofocus-brain',
    stepNumber: 6,
    title: 'Autofocus Brain & Sony AI Tracking',
    shortTitle: 'Autofocus AI',
    subtitle: 'See how your camera hunts in rain or lags in AF-S — and how AF-C + Sony AI Subject Recognition locks onto moving eyes.',
    scenarioId: 'heavy-rain',
    focusDiagramPart: 'autofocus',
    highlightedControls: ['af', 'shutter'],
    initialSettings: {
      aperture: 2.8,
      shutterSeconds: 1 / 500,
      iso: 800,
      focalLengthMm: 35,
      focusDistanceM: 4.5,
      afMode: 'AF-S',
      afArea: 'Wide',
      subjectDetect: 'Off',
      whiteBalanceK: 6200,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    visualEquations: [
      { cause: 'AF-S + Wide in Rain', arrow: '→', effect: 'Locks onto close falling raindrops by mistake', accent: 'blue' },
      { cause: 'AF-C + Tracking + AI Detect', arrow: '→', effect: 'Sees through rain and sticks to the person’s eye', accent: 'green' },
    ],
    missionTitle: 'Beat the Rain Autofocus Trap',
    missionInstruction:
      'Watch the orange/red warning: AF is distracted by rain! Switch AF Mode to AF-C and enable Human Subject Detection.',
    checkMission: (settings, telemetry) => {
      const passed =
        settings.afMode === 'AF-C' &&
        settings.subjectDetect === 'Human' &&
        telemetry.afStatus !== 'distracted-rain';
      return {
        passed,
        feedback: passed
          ? 'Green Eye AF locked straight through the storm!'
          : 'Set AF Mode to AF-C and Subject Detect to Human so the camera ignores raindrops.',
      };
    },
  },
  {
    id: 'focal-reach',
    stepNumber: 7,
    title: 'Focal Length & APS-C 1.5× Reach',
    shortTitle: 'Focal & Crop',
    subtitle: 'Zoom from sweeping wide-angle to tight telephoto — and see how your α6700 sensor gives wildlife photographers free extra reach.',
    scenarioId: 'wildlife-animals',
    focusDiagramPart: 'focal',
    highlightedControls: ['focal', 'shutter', 'af'],
    initialSettings: {
      aperture: 4.0,
      shutterSeconds: 1 / 2000,
      iso: 400,
      focalLengthMm: 35,
      focusDistanceM: 14,
      afMode: 'AF-C',
      afArea: 'Tracking',
      subjectDetect: 'Animal/Bird',
      whiteBalanceK: 5400,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    visualEquations: [
      { cause: 'Wide (16–24mm)', arrow: '→', effect: 'Huge field of view · Emphasizes dramatic scale', accent: 'blue' },
      { cause: 'Telephoto (135–200mm)', arrow: '→', effect: 'Narrows cone · Compresses background · 200mm = 300mm on α6700', accent: 'green' },
    ],
    missionTitle: 'Zoom Tight on the Kingfisher',
    missionInstruction:
      'Drag Focal Length up to 135mm–200mm and watch the lens light-cone narrow while the distant bird & fox fill the frame!',
    checkMission: (_settings, telemetry) => {
      const passed = telemetry.effectiveFocalMm >= 180;
      return {
        passed,
        feedback: passed
          ? `Awesome reach (${telemetry.effectiveFocalMm}mm equivalent)! Notice the background compression too.`
          : 'Drag Focal Length slider higher (135mm–200mm) to bring wildlife up close.',
      };
    },
  },
  {
    id: 'color-metering',
    stepNumber: 8,
    title: 'White Balance, Color & Metering',
    shortTitle: 'Color & Meter',
    subtitle: 'Tell your camera what color light is hitting the room — and pick how it reads bright skies vs cozy candlelight.',
    scenarioId: 'indoor-candle',
    focusDiagramPart: 'color',
    highlightedControls: ['wb', 'metering', 'shutter', 'aperture'],
    initialSettings: {
      aperture: 1.8,
      shutterSeconds: 1 / 125,
      iso: 1600,
      focalLengthMm: 24,
      focusDistanceM: 2.8,
      afMode: 'AF-C',
      afArea: 'Wide',
      subjectDetect: 'Human',
      meteringMode: 'Multi',
      whiteBalanceK: 6800,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
    },
    visualEquations: [
      { cause: 'High Kelvin WB (6500K+)', arrow: '→', effect: 'Adds warm amber gold (great for sunrise, too orange indoors)', accent: 'blue' },
      { cause: 'Low Kelvin WB (3200K–4000K)', arrow: '→', effect: 'Cools tungsten bulbs back to natural skin tones', accent: 'green' },
    ],
    missionTitle: 'Fix the Orange Candlelight Cast',
    missionInstruction:
      'The indoor room looks overly orange at 6800K! Slide White Balance down to 3000K–4200K until skin tones look cozy and natural.',
    checkMission: (settings) => {
      const passed = settings.whiteBalanceK >= 2800 && settings.whiteBalanceK <= 4300;
      return {
        passed,
        feedback: passed
          ? 'Natural, cozy skin tones! Now try sliding it warmer in Golden Morning too.'
          : 'Slide White Balance Kelvin left into the 3000K–4200K sweet spot.',
      };
    },
  },
  {
    id: 'field-mastery',
    stepNumber: 9,
    title: 'Pitch-Dark Mastery & 12 Real Scenarios',
    shortTitle: 'Dark & Mastery',
    subtitle: 'Put everything together in pitch darkness where even Autofocus gives up — then explore all 12 real-world scenarios!',
    scenarioId: 'pitch-dark-astro',
    focusDiagramPart: 'mastery',
    highlightedControls: ['af', 'focus', 'tripod', 'shutter', 'aperture', 'iso'],
    initialSettings: {
      aperture: 2.8,
      shutterSeconds: 1 / 15,
      iso: 800,
      focalLengthMm: 16,
      focusDistanceM: 8,
      afMode: 'AF-S',
      afArea: 'Wide',
      subjectDetect: 'Off',
      meteringMode: 'Multi',
      whiteBalanceK: 4000,
      ibisEnabled: true,
      tripodMounted: false,
      ndFilterStops: 0,
      showFocusPeaking: true,
    },
    visualEquations: [
      { cause: 'Too Dark (< -3 EV)', arrow: '→', effect: 'Switch to MF + Focus Peaking → ∞', accent: 'blue' },
      { cause: 'Tripod + 15s + f/1.8 + ISO 3200', arrow: '→', effect: 'Reveals the Milky Way with pinpoint stars', accent: 'green' },
    ],
    missionTitle: 'Unlock the Milky Way Sky',
    missionInstruction:
      'Switch AF to MF (Focus → ∞), mount Tripod, open Aperture to f/1.8, lengthen Shutter to 8–15s, and raise ISO to 3200!',
    checkMission: (settings, telemetry) => {
      const manualInf = settings.afMode === 'MF' && settings.focusDistanceM >= 50;
      const steady = settings.tripodMounted;
      const bright = telemetry.exposureDiffEV >= -1.8 && telemetry.exposureDiffEV <= 1.5;
      const noTrails = telemetry.starTrailRatio <= 1.15 && settings.shutterSeconds >= 4;
      const passed = manualInf && steady && bright && noTrails;
      return {
        passed,
        feedback: passed
          ? 'Graduation complete! You conquered pitch darkness — jump into all 12 Scenarios next!'
          : !manualInf
          ? 'Switch AF Mode to MF and drag Focus Distance to ∞.'
          : !steady
          ? 'Mount Tripod to hold a multi-second exposure steady.'
          : !noTrails
          ? 'Set Shutter to 8s–15s (wide 16mm prevents star trails).'
          : 'Open Aperture to f/1.8 and boost ISO to 3200!',
      };
    },
  },
];
