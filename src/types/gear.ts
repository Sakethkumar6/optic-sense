export type LensKind = 'prime' | 'zoom' | 'tilt-shift' | 'fisheye';

export interface UserLens {
  id: string;
  name: string;
  brand: string;
  focalLengthMm: number;      // Physical mm (not equivalent). For zooms: wide end.
  zoomMaxMm?: number;         // Zoom tele end (undefined for primes)
  maxAperture: number;        // e.g. 1.4, 1.8, 2.8
  kind: LensKind;
  weatherSealed?: boolean;
  hasOIS?: boolean;           // Optical Image Stabilisation on the lens
  note?: string;
}

export type FilterKind = 'ND' | 'CPL' | 'UV' | 'GND' | 'Variable-ND' | 'Star' | 'Infrared';

export interface UserFilter {
  id: string;
  name: string;
  kind: FilterKind;
  ndStops?: number;           // Fixed ND: 1=ND2, 2=ND4, 3=ND8, 6=ND64, 10=ND1000
  variableNdMinStops?: number;
  variableNdMaxStops?: number;
  diameterMm?: number;        // e.g. 77
}

export type AccessoryKind =
  | 'tripod'
  | 'monopod'
  | 'remote-shutter'
  | 'flash'
  | 'ringlight'
  | 'reflector'
  | 'diffuser'
  | 'drone'
  | 'lens-hood'
  | 'teleconverter';

export interface UserAccessory {
  id: string;
  kind: AccessoryKind;
  name: string;
  note?: string;
  /** For teleconverters: multiplier, e.g. 1.4 or 2.0 */
  tcMultiplier?: number;
}

export interface UserGear {
  lenses: UserLens[];
  filters: UserFilter[];
  accessories: UserAccessory[];
}

interface EffectiveRange {
  minMm: number;
  maxMm: number;
  maxAperture: number;
  lens: UserLens;
  tcMultiplier?: number;
}

function getEffectiveLensRanges(gear: UserGear): EffectiveRange[] {
  const ranges: EffectiveRange[] = [];
  const tcMultipliers = gear.accessories
    .filter((a) => a.kind === 'teleconverter' && a.tcMultiplier && a.tcMultiplier > 1)
    .map((a) => a.tcMultiplier as number);

  for (const lens of gear.lenses) {
    const minMm = Math.max(8, lens.focalLengthMm);
    const maxMm = lens.zoomMaxMm && lens.zoomMaxMm > minMm ? lens.zoomMaxMm : minMm;
    ranges.push({ minMm, maxMm, maxAperture: lens.maxAperture, lens });

    for (const tc of tcMultipliers) {
      // Teleconverters multiply focal length AND reduce max aperture by factor (1.4x -> +1 stop, 2x -> +2 stops)
      ranges.push({
        minMm: Math.round(minMm * tc),
        maxMm: Math.round(maxMm * tc),
        maxAperture: Number((lens.maxAperture * tc).toFixed(1)),
        lens,
        tcMultiplier: tc,
      });
    }
  }
  return ranges;
}

/** Returns every unique ND stop value available in the user's filter bag */
export function getAvailableNdStops(gear: UserGear): number[] {
  const stops = new Set<number>();
  for (const f of gear.filters) {
    if (f.kind === 'ND' && f.ndStops != null) stops.add(f.ndStops);
    if (f.kind === 'Variable-ND') {
      const lo = f.variableNdMinStops ?? 1;
      const hi = f.variableNdMaxStops ?? 8;
      for (const s of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
        if (s >= lo && s <= hi) stops.add(s);
      }
    }
  }
  return Array.from(stops).sort((a, b) => a - b);
}

/** Returns representative physical focal lengths the user can shoot (including zoom endpoints & teleconverters) */
export function getAvailableFocalLengths(gear: UserGear): number[] {
  const fls: number[] = [];
  for (const r of getEffectiveLensRanges(gear)) {
    fls.push(r.minMm);
    if (r.maxMm > r.minMm) {
      fls.push(Math.round((r.minMm + r.maxMm) / 2));
      fls.push(r.maxMm);
    }
  }
  return Array.from(new Set(fls)).sort((a, b) => a - b);
}

/**
 * Snap an ideal focal length to the nearest focal length achievable by the user's lenses.
 * Respects continuous zoom ranges (e.g. an 18–135mm lens covers every mm between 18 and 135 natively!).
 */
export function snapToOwnedFocalLength(
  idealMm: number,
  gear: UserGear,
  cropFactor: number
): number | null {
  const ranges = getEffectiveLensRanges(gear);
  if (ranges.length === 0) return null;

  // 1. If any owned lens (or lens+TC) covers idealMm directly within its continuous range, use idealMm as-is!
  for (const r of ranges) {
    if (idealMm >= r.minMm && idealMm <= r.maxMm) {
      return Math.round(idealMm);
    }
  }

  // 2. Otherwise, snap to the nearest reachable boundary endpoint in log-focal space
  const eqIdeal = idealMm * cropFactor;
  let best = ranges[0].minMm;
  let bestDiff = Infinity;

  for (const r of ranges) {
    for (const candidate of [r.minMm, r.maxMm]) {
      const eqCand = candidate * cropFactor;
      const diff = Math.abs(Math.log2(Math.max(1, eqCand)) - Math.log2(Math.max(1, eqIdeal)));
      if (diff < bestDiff) {
        bestDiff = diff;
        best = candidate;
      }
    }
  }
  return best;
}

/** Finds the fastest (widest maxAperture) owned lens covering a given focal length */
export function findBestOwnedLensAtFocal(
  focalMm: number,
  gear: UserGear
): { lens: UserLens; maxAperture: number; tcMultiplier?: number } | null {
  const ranges = getEffectiveLensRanges(gear);
  let best: EffectiveRange | null = null;
  for (const r of ranges) {
    if (focalMm >= r.minMm - 2 && focalMm <= r.maxMm + 2) {
      if (!best || r.maxAperture < best.maxAperture) {
        best = r;
      }
    }
  }
  return best ? { lens: best.lens, maxAperture: best.maxAperture, tcMultiplier: best.tcMultiplier } : null;
}

/** Widest aperture (lowest f-number) the user can achieve at a given focal length across ALL owned lenses */
export function getWidestApertureAtFocal(focalMm: number, gear: UserGear): number {
  const match = findBestOwnedLensAtFocal(focalMm, gear);
  if (match) return match.maxAperture;
  // Fallback to fastest owned lens overall if focal was outside all ranges
  if (gear.lenses.length > 0) {
    return Math.min(...gear.lenses.map((l) => l.maxAperture));
  }
  return 2.8;
}

export function hasTripod(gear: UserGear): boolean {
  return gear.accessories.some((a) => a.kind === 'tripod' || a.kind === 'monopod');
}

export function hasCPL(gear: UserGear): boolean {
  return gear.filters.some((a) => a.kind === 'CPL');
}
