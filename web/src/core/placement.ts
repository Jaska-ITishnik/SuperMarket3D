import { SPEC, rotRad, standSpot, toWorld, type Zone } from './fixtures';
import type { Catalog, Fixture, Layout, Product } from './types';

/** One product on a shelf: world position of its bottom centre and rotation about Y. */
export interface Item {
  p: number;
  x: number;
  y: number;
  z: number;
  ry: number;
}

/** A cardboard tray or plastic crate under a block of products (world centre of its floor). */
export interface Holder {
  kind: 'tray' | 'crate';
  x: number;
  y: number;
  z: number;
  ry: number;
  w: number;
  d: number;
  h: number;
  /** Product index, for colouring (print band, crate colour). */
  p: number;
}

export interface Placement {
  items: Item[];
  tags: Item[];
  holders: Holder[];
  /** Per product id: where to stand to see it, and the fixture holding it. */
  spots: Map<string, { x: number; z: number; fixture: string }>;
}

const GAP = 0.006;

/**
 * Fills every product-bearing fixture from the catalogue. Each face is split into bays; each
 * bay × zone is one cell, and the fixture's products take contiguous runs of cells (as stores
 * do: one product family together). Shelf zones get rows from the front; bin zones are filled
 * as seen from above.
 */
export function placeProducts(layout: Layout, catalog: Catalog, maxPerCell = 30): Placement {
  const items: Item[] = [];
  const tags: Item[] = [];
  const holders: Holder[] = [];
  const spots: Placement['spots'] = new Map();
  const index = new Map(catalog.products.map((p, i) => [p.id, i]));
  const byCats = (cats?: string[]) => (cats ? catalog.products.filter((p) => cats.includes(p.cat)) : []);

  for (const f of layout.fixtures) {
    const spec = SPEC[f.type];
    if (!spec.zones.length || !f.cats?.length) continue;
    const faces: (1 | -1)[] = spec.double ? [1, -1] : [1];
    const shelfList = byCats(f.cats);
    const binList = f.binCats ? byCats(f.binCats) : shelfList;
    faces.forEach((side, fi) => {
      const split = (L: Product[]) => {
        if (faces.length < 2 || L.length < 2) return L;
        const per = Math.ceil(L.length / 2);
        return L.slice(fi * per, (fi + 1) * per);
      };
      const shelfZones = spec.zones.filter((z) => !z.bin);
      const binZones = spec.zones.filter((z) => z.bin);
      if (shelfZones.length && shelfList.length) fillFace(f, side, shelfZones, split(shelfList));
      if (binZones.length && binList.length) fillFace(f, side, binZones, split(binList));
    });
  }
  return { items, tags, holders, spots };

  function fillFace(f: Fixture, side: 1 | -1, zones: Zone[], L: Product[]) {
    const spec = SPEC[f.type];
    const bays = Math.max(1, Math.round(f.w / spec.bay));
    const bayW = f.w / bays;
    const cells = bays * zones.length;
    const fRot = rotRad(f) + (side === 1 ? 0 : Math.PI);

    for (let c = 0; c < cells; c++) {
      const b = Math.floor(c / zones.length);
      const zone = zones[c % zones.length];
      const prod = L[Math.min(L.length - 1, Math.floor((c * L.length) / cells))];
      const pi = index.get(prod.id)!;
      const produce = prod.pack === 'produce';
      // Bins hold goods lying flat when they are tall (bottles in a pallet stand, though).
      const [pw, ph, pd] = prod.dims;
      const inset = zone.crates ? 0.05 : zone.trays ? 0.025 : 0.02;
      const usableW = bayW - inset * 2;
      const nx = Math.max(1, Math.floor(usableW / (pw + GAP)));
      const nz = Math.max(1, Math.min(zone.bin ? 14 : 4, Math.floor((zone.depth - inset) / (pd + GAP))));
      // Bins (crates, freezers, promo bins) are heaped full; shelves show a few rows.
      const cap = zone.bin ? maxPerCell * 2.5 : maxPerCell;
      let ny = Math.max(1, Math.min(zone.maxStack, Math.floor(zone.clear / (ph + 0.002))));
      while (nx * nz * ny > cap && ny > 1) ny--;
      const nzc = Math.max(1, Math.min(nz, Math.floor(cap / (nx * ny))));
      const bx = -f.w / 2 + (b + 0.5) * bayW;
      const rowW = nx * (pw + GAP);
      const rowD = nzc * (pd + GAP);
      const floorY = zone.y + (zone.trays ? 0.008 : zone.crates ? 0.02 : 0);

      if (zone.trays || zone.crates) {
        const hw = zone.crates ? bayW - 0.03 : Math.min(bayW - 0.01, rowW + 0.03);
        const hd = zone.crates ? zone.depth - 0.02 : Math.min(zone.depth, rowD + 0.025);
        const hh = zone.crates ? 0.2 : Math.max(0.035, Math.min(0.14, ph * 0.45));
        const [hx, hz] = toWorld(f, bx * side, side * (zone.front - hd / 2 - 0.005));
        holders.push({ kind: zone.crates ? 'crate' : 'tray', x: hx, y: zone.y, z: hz, ry: fRot, w: hw, d: hd, h: hh, p: pi });
      }

      for (let iy = 0; iy < ny; iy++) {
        for (let iz = 0; iz < nzc; iz++) {
          for (let ix = 0; ix < nx; ix++) {
            const jit = produce || zone.bin ? hash(c, ix, iy, iz) : 0;
            const lx = (bx - rowW / 2 + (ix + 0.5) * (pw + GAP) + jit * (produce ? 0.012 : 0.02)) * side;
            const lz = side * (zone.front - inset - (iz + 0.5) * (pd + GAP));
            const [x, z] = toWorld(f, lx, lz);
            // Heaps: produce and bins settle into each other a little.
            const y = floorY + iy * (produce ? ph * 0.75 : ph + 0.002);
            items.push({ p: pi, x, y, z, ry: fRot + jit * (zone.bin && !produce ? 0.5 : produce ? 0.8 : 0) });
          }
        }
      }
      if (zone.tag !== 'none') {
        const [tx, tz] = toWorld(f, bx * side, side * (zone.front + 0.006));
        // Shelf edge; crate front; freezer lid rim; top rail of bins and pallets.
        const freezerLike = f.type === 'freezer' || f.type === 'freezerCombo';
        const ty = zone.crates ? zone.y + 0.1 : zone.bin ? (freezerLike ? zone.y + 0.3 : spec.h - 0.08) : zone.y - 0.035;
        tags.push({ p: pi, x: tx, y: ty, z: tz, ry: fRot });
      }
      if (!spots.has(prod.id)) {
        const [sx, sz] = standSpot(f, side, bx);
        spots.set(prod.id, { x: sx, z: sz, fixture: f.id });
      }
    }
  }
}

function hash(a: number, b: number, c: number, d: number): number {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719 + d * 11.137) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}
