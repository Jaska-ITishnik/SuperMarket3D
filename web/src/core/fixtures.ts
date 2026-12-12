import type { AABB, Fixture, FixtureType } from './types';

/**
 * Where products go on a fixture, in fixture-local space (front = +Z, one face).
 * Shelf zones fill rows from the front edge backwards; bin zones fill a box seen from above.
 */
export interface Zone {
  /** Height of the surface products stand on. */
  y: number;
  /** Free height above the surface. */
  clear: number;
  /** Local Z of the zone's front edge (for the +Z face). */
  front: number;
  depth: number;
  bin?: boolean;
  /** Products sit in open cardboard trays (shelf-ready packaging), as in Havas. */
  trays?: boolean;
  /** Produce sits in plastic crates, one per bay. */
  crates?: boolean;
  maxStack: number;
  /** Price tag position: on the shelf edge (default) or none. */
  tag?: 'edge' | 'none';
}

export interface FixtureSpec {
  d: number;
  h: number;
  /** Products on both the front and the back. */
  double: boolean;
  /** Width of one bay (product block) along local X. */
  bay: number;
  zones: Zone[];
}

function shelves(levels: number[], top: number, front: number, depth: number | number[], extra: Partial<Zone> = {}): Zone[] {
  return levels.map((y, i) => ({
    y,
    clear: (i + 1 < levels.length ? levels[i + 1] : top) - y - 0.05,
    front,
    depth: Array.isArray(depth) ? depth[i] : depth,
    maxStack: 2,
    ...extra,
  }));
}

export const SPEC: Record<FixtureType, FixtureSpec> = {
  // Light-grey metal gondola, 5 levels, both sides, products in cardboard trays.
  gondola: { d: 0.9, h: 2.0, double: true, bay: 1.0, zones: shelves([0.14, 0.5, 0.86, 1.22, 1.58], 1.98, 0.42, 0.38, { trays: true }) },
  wallShelf: { d: 0.55, h: 2.15, double: false, bay: 1.0, zones: shelves([0.14, 0.52, 0.9, 1.28, 1.66], 2.1, 0.24, 0.46, { trays: true }) },
  // Pine slatted bread racks by the entrance.
  bakery: { d: 0.5, h: 1.9, double: false, bay: 0.9, zones: shelves([0.3, 0.72, 1.14, 1.56], 1.88, 0.22, 0.42) },
  // Upright fridges with glass doors (water, soft drinks); one door = one bay.
  glassFridge: { d: 0.75, h: 2.05, double: false, bay: 0.7, zones: shelves([0.14, 0.52, 0.9, 1.28, 1.64], 1.95, 0.28, 0.55, { maxStack: 1 }) },
  // Open dairy/deli fridge; shelves get shallower towards the top.
  multideck: { d: 0.85, h: 2.0, double: false, bay: 1.0, zones: shelves([0.42, 0.78, 1.1, 1.4, 1.68], 1.92, 0.36, [0.62, 0.52, 0.46, 0.42, 0.38], { trays: true }) },
  // Sloped three-tier produce stand with green crates.
  produce: {
    d: 1.25, h: 1.4, double: false, bay: 0.6,
    zones: [
      { y: 0.5, clear: 0.3, front: 0.6, depth: 0.44, bin: true, crates: true, maxStack: 2 },
      { y: 0.84, clear: 0.3, front: 0.14, depth: 0.4, bin: true, crates: true, maxStack: 2 },
      { y: 1.18, clear: 0.3, front: -0.28, depth: 0.34, bin: true, crates: true, maxStack: 2 },
    ],
  },
  // Chest freezer with glass lids in front, shelves rising behind it (ketchup, noodles over frozen food).
  freezerCombo: {
    d: 1.45, h: 2.0, double: false, bay: 0.7,
    zones: [
      { y: 0.5, clear: 0.3, front: 0.68, depth: 0.74, bin: true, maxStack: 2 },
      ...shelves([1.04, 1.4, 1.74], 1.98, -0.12, 0.5, { trays: true }),
    ],
  },
  freezer: { d: 0.9, h: 0.85, double: false, bay: 0.7, zones: [{ y: 0.38, clear: 0.4, front: 0.41, depth: 0.82, bin: true, maxStack: 3 }] },
  // White wire promo bins on wheels: goods heaped inside.
  wireBin: { d: 0.8, h: 0.85, double: false, bay: 0.5, zones: [{ y: 0.22, clear: 0.6, front: 0.37, depth: 0.74, bin: true, maxStack: 4 }] },
  // Shrink-wrapped drinks stacked straight on a pallet.
  pallet: { d: 1.0, h: 1.2, double: false, bay: 0.6, zones: [{ y: 0.15, clear: 1.1, front: 0.48, depth: 0.96, bin: true, maxStack: 4 }] },
  melonCage: { d: 1.0, h: 0.85, double: false, bay: 0.5, zones: [{ y: 0.12, clear: 0.7, front: 0.46, depth: 0.92, bin: true, maxStack: 2 }] },
  // Small candy rack by the till.
  impulse: { d: 0.35, h: 1.5, double: false, bay: 0.8, zones: shelves([0.62, 0.86, 1.1, 1.34], 1.5, 0.15, 0.28, { trays: true }) },
  checkout: { d: 0.9, h: 0.9, double: false, bay: 1, zones: [] },
  scale: { d: 0.5, h: 1.05, double: false, bay: 1, zones: [] },
  acUnit: { d: 0.4, h: 1.85, double: false, bay: 1, zones: [] },
  basketStack: { d: 0.45, h: 0.9, double: false, bay: 1, zones: [] },
  barrier: { d: 0.08, h: 1.0, double: false, bay: 1, zones: [] },
};

export const rotRad = (f: Fixture) => (f.rot * Math.PI) / 180;

/** Fixture-local (x, z) → world (x, z), matching three.js rotation.y = rotRad(f). */
export function toWorld(f: Fixture, lx: number, lz: number): [number, number] {
  const a = rotRad(f);
  const c = Math.round(Math.cos(a) * 1e6) / 1e6;
  const s = Math.round(Math.sin(a) * 1e6) / 1e6;
  return [f.x + lx * c + lz * s, f.z - lx * s + lz * c];
}

export function fixtureAABB(f: Fixture): AABB {
  const d = SPEC[f.type].d;
  const along = f.rot === 0 || f.rot === 180;
  const hx = (along ? f.w : d) / 2;
  const hz = (along ? d : f.w) / 2;
  return { minX: f.x - hx, maxX: f.x + hx, minZ: f.z - hz, maxZ: f.z + hz };
}

/** Where a shopper stands to face the fixture's front (or a given side of a double fixture). */
export function standSpot(f: Fixture, side: 1 | -1 = 1, lx = 0, gap = 0.7): [number, number] {
  return toWorld(f, lx, side * (SPEC[f.type].d / 2 + gap));
}
