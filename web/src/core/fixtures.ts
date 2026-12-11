import type { AABB, Fixture, FixtureType } from './types';

export interface FixtureSpec {
  /** Depth along local Z. */
  d: number;
  h: number;
  /** Products on both the front and the back. */
  double: boolean;
  /** Heights of the shelf surfaces products stand on. */
  levels: number[];
  /** Products are laid in a bin seen from above (freezer, produce table). */
  bin?: boolean;
  /** How many items may be stacked in one column. */
  maxStack: number;
}

export const SPEC: Record<FixtureType, FixtureSpec> = {
  gondola: { d: 1.0, h: 1.9, double: true, levels: [0.12, 0.48, 0.84, 1.2, 1.56], maxStack: 3 },
  wallShelf: { d: 0.6, h: 2.0, double: false, levels: [0.12, 0.5, 0.88, 1.26, 1.64], maxStack: 3 },
  fridge: { d: 0.8, h: 2.1, double: false, levels: [0.14, 0.54, 0.94, 1.34, 1.74], maxStack: 2 },
  freezer: { d: 1.1, h: 0.9, double: false, levels: [0.5], bin: true, maxStack: 3 },
  produce: { d: 1.4, h: 0.85, double: false, levels: [0.62], bin: true, maxStack: 3 },
  checkout: { d: 0.9, h: 0.9, double: false, levels: [], maxStack: 0 },
  scale: { d: 0.5, h: 1.05, double: false, levels: [], maxStack: 0 },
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
export function standSpot(f: Fixture, side: 1 | -1 = 1, lx = 0, gap = 0.75): [number, number] {
  return toWorld(f, lx, side * (SPEC[f.type].d / 2 + gap));
}
