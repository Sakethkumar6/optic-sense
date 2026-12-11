import type { UserGear } from '../types/gear';

const GEAR_KEY = 'opticsense_user_gear_v1';

function nanoid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Default starter gear seeded for Sony α6700 owners */
export const DEFAULT_GEAR: UserGear = {
  lenses: [
    {
      id: nanoid(),
      name: 'Sony E 18-135mm f/3.5-5.6 OSS',
      brand: 'Sony',
      focalLengthMm: 18,
      zoomMaxMm: 135,
      maxAperture: 3.5,
      kind: 'zoom',
      weatherSealed: false,
      hasOIS: true,
    },
  ],
  filters: [],
  accessories: [
    {
      id: nanoid(),
      kind: 'tripod',
      name: 'Travel Tripod',
    },
  ],
};

export function loadUserGear(): UserGear {
  try {
    const raw = localStorage.getItem(GEAR_KEY);
    if (!raw) return DEFAULT_GEAR;
    const parsed = JSON.parse(raw) as Partial<UserGear>;
    return {
      lenses: Array.isArray(parsed.lenses) ? parsed.lenses : DEFAULT_GEAR.lenses,
      filters: Array.isArray(parsed.filters) ? parsed.filters : [],
      accessories: Array.isArray(parsed.accessories) ? parsed.accessories : [],
    };
  } catch {
    return DEFAULT_GEAR;
  }
}

export function saveUserGear(gear: UserGear): void {
  try {
    localStorage.setItem(GEAR_KEY, JSON.stringify(gear));
  } catch {
    // ignore storage quota errors
  }
}

export { nanoid };
