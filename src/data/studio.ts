import type { CameraSettings, ScenarioId, SonyCameraSpec } from '../types/camera';
import { clampSettingsToCamera } from '../utils/optics';
import { getScenarioById } from './scenarios';

function scene(id: ScenarioId, image: string, name: string, title: string, settings: Partial<CameraSettings>) {
  const scenario = getScenarioById(id);
  const subject = scenario.subjectPlanes.find(plane => plane.isPrimary)!;
  return { scenario, image: `./scenes/${image}.webp`, name, title, subject, settings };
}

// The five starting exposures match the existing optical simulator's lighting model.
// These sample frames stay separate from Live and never enter shoot history.
export const STUDIO_SCENES = [
  scene('national-parks', 'alpine', 'Landscape', 'Alpine glow', {
    aperture: 5.6, shutterSeconds: 1 / 400, iso: 100, focalLengthMm: 24,
  }),
  scene('bokeh-portrait', 'portrait', 'Portrait', 'Golden hour', {
    aperture: 2, shutterSeconds: 1 / 250, iso: 100, focalLengthMm: 50, subjectDetect: 'Human',
    focusPointX: 0.56, focusPointY: 0.29,
  }),
  scene('night-city', 'street', 'Street', 'Neon rain', {
    aperture: 1.8, shutterSeconds: 1 / 125, iso: 3200, focalLengthMm: 35,
  }),
  scene('wildlife-animals', 'wildlife', 'Wildlife', 'Forest fox', {
    aperture: 4, shutterSeconds: 1 / 2000, iso: 400, focalLengthMm: 200, subjectDetect: 'Animal/Bird',
    focusPointX: 0.5, focusPointY: 0.32,
  }),
  scene('flowing-water', 'coast', 'Seascape', 'Atlantic sunset', {
    aperture: 8, shutterSeconds: 1, iso: 100, focalLengthMm: 18, ndFilterStops: 6, tripodMounted: true,
  }),
];

export type StudioScene = typeof STUDIO_SCENES[number];

// Approximate subject regions in the uncropped practice photographs. A face,
// eyes and shoulders share one distance even when their heights differ.
export function focusDistanceAt(scene: StudioScene, x: number, y: number) {
  const planes = scene.scenario.subjectPlanes;
  let foreground: boolean | undefined;
  if (scene.scenario.id === 'bokeh-portrait') {
    foreground = Math.hypot((x - .5) / .32, (y - .38) / .46) <= 1 ||
      (y > .62 && x > .17 && x < .9);
  } else if (scene.scenario.id === 'wildlife-animals') {
    foreground = Math.hypot((x - .48) / .21, (y - .32) / .35) <= 1 ||
      (y > .42 && x > .14 && x < .55);
  }
  if (foreground !== undefined) {
    const background = planes.find(plane => !plane.isPrimary);
    return foreground || !background ? scene.subject.distanceM : background.distanceM;
  }
  const distance = (plane: StudioScene['subject']) => Math.hypot(plane.xNorm - x, plane.yNorm - y);
  return planes.reduce((a, b) => distance(a) < distance(b) ? a : b).distanceM;
}

export function sceneDefaults({ scenario, subject, settings }: StudioScene, camera: SonyCameraSpec) {
  return clampSettingsToCamera({
    aperture: 4, shutterSeconds: 1 / 250, iso: 100, focalLengthMm: 35,
    focusDistanceM: subject.distanceM, afMode: 'AF-C', afArea: 'Tracking', subjectDetect: 'Off',
    meteringMode: 'Multi', whiteBalanceK: scenario.ambientKelvin, ibisEnabled: true, tripodMounted: false,
    ndFilterStops: 0, shutterType: 'mechanical', showGrid: false, showZebras: false, showFocusPeaking: false,
    focusPointX: 0.5, focusPointY: 0.5, ...settings,
  }, camera);
}
