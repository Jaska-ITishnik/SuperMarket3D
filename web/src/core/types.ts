export type Lang = 'uz' | 'ru' | 'en';
export const LANGS: Lang[] = ['uz', 'ru', 'en'];
export type L10n = Record<Lang, string>;

export type Pack = 'box' | 'carton' | 'can' | 'cup' | 'jar' | 'bottle' | 'pouch' | 'tray' | 'stick' | 'produce';
export type Promo = { type: 'sale'; old: number } | { type: 'bogo' };

export interface Product {
  id: string;
  brand: string;
  cat: string;
  name: L10n;
  size: string;
  /** UZS, integer. For unit 'kg' it is the price per kilogram. */
  price: number;
  unit: 'pc' | 'kg';
  pack: Pack;
  /** Real size in metres: width, height, depth. */
  dims: [number, number, number];
  colors: { bg: string; fg: string; cap: string };
  promo?: Promo;
  /** Emoji printed on the pack. */
  art?: string;
  /** Optional real packshot (path under public/), drawn on the front instead of the generated label. */
  image?: string;
}

export interface Category {
  name: L10n;
  color: string;
}

export interface Catalog {
  cats: Record<string, Category>;
  products: Product[];
}

export type FixtureType =
  | 'gondola'
  | 'wallShelf'
  | 'bakery'
  | 'glassFridge'
  | 'multideck'
  | 'produce'
  | 'freezerCombo'
  | 'freezer'
  | 'wireBin'
  | 'pallet'
  | 'melonCage'
  | 'impulse'
  | 'checkout'
  | 'scale'
  | 'acUnit'
  | 'basketStack'
  | 'barrier';

export interface Fixture {
  id: string;
  type: FixtureType;
  /** Centre in world metres. */
  x: number;
  z: number;
  /** Degrees about +Y; the fixture's front (local +Z) faces: 0 → +Z, 90 → +X, 180 → -Z, 270 → -X. */
  rot: 0 | 90 | 180 | 270;
  /** Length along local X. */
  w: number;
  cats?: string[];
  /** Categories for the bin part of a combo fixture (freezer below, shelves above). */
  binCats?: string[];
}

export interface Layout {
  hall: { x0: number; x1: number; z0: number; z1: number; height: number };
  entrance: { x0: number; x1: number };
  spawn: { x: number; z: number; yaw: number };
  fixtures: Fixture[];
}

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
