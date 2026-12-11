import { SPEC, rotRad, standSpot, toWorld } from './fixtures';
import type { Catalog, Fixture, Layout, Product } from './types';

/** One product on a shelf: world position of its bottom centre and rotation about Y. */
export interface Item {
  p: number;
  x: number;
  y: number;
  z: number;
  ry: number;
}

export interface Placement {
  items: Item[];
  /** Shelf-edge price tags, one per shelf cell. */
  tags: Item[];
  /** Per product id: where to stand to see it, and the fixture holding it. */
  spots: Map<string, { x: number; z: number; fixture: string }>;
}

const GAP = 0.008;

/**
 * Fills every product-bearing fixture from the catalogue: each face is split into ~1 m bays,
 * each bay × shelf level is one cell, and the fixture's products take contiguous runs of cells.
 */
export function placeProducts(layout: Layout, catalog: Catalog, maxPerCell = 36): Placement {
  const items: Item[] = [];
  const tags: Item[] = [];
  const spots: Placement['spots'] = new Map();
  const index = new Map(catalog.products.map((p, i) => [p.id, i]));

  for (const f of layout.fixtures) {
    const spec = SPEC[f.type];
    if (!spec.levels.length || !f.cats?.length) continue;
    const list = catalog.products.filter((p) => f.cats!.includes(p.cat));
    if (!list.length) continue;
    const faces: (1 | -1)[] = spec.double ? [1, -1] : [1];
    const per = Math.ceil(list.length / faces.length);
    faces.forEach((side, fi) => {
      const L = faces.length > 1 && list.length > 1 ? list.slice(fi * per, (fi + 1) * per) : list;
      if (L.length) fillFace(f, side, L);
    });
  }
  return { items, tags, spots };

  function fillFace(f: Fixture, side: 1 | -1, L: Product[]) {
    const spec = SPEC[f.type];
    const bays = Math.max(1, Math.round(f.w / (spec.bin ? 0.5 : 1)));
    const bayW = f.w / bays;
    const levels = spec.levels;
    const cells = bays * levels.length;
    // Depth available for rows, measured inward from the front edge.
    const front = spec.d / 2 - 0.03;
    const depth = spec.bin ? spec.d - 0.12 : spec.double ? spec.d / 2 - 0.06 : spec.d - 0.1;
    const fRot = rotRad(f) + (side === 1 ? 0 : Math.PI);

    for (let c = 0; c < cells; c++) {
      const b = Math.floor(c / levels.length);
      const li = c % levels.length;
      const prod = L[Math.min(L.length - 1, Math.floor((c * L.length) / cells))];
      const pi = index.get(prod.id)!;
      const [pw, ph, pd] = prod.dims;
      const y0 = levels[li];
      const clear = (li + 1 < levels.length ? levels[li + 1] : spec.h) - y0 - 0.05;
      const nx = Math.max(1, Math.floor((bayW - 0.04) / (pw + GAP)));
      const nz = Math.max(1, Math.min(spec.bin ? 10 : 3, Math.floor(depth / (pd + GAP))));
      let ny = Math.max(1, Math.min(spec.maxStack, Math.floor(clear / (ph + 0.002))));
      while (nx * nz * ny > maxPerCell && ny > 1) ny--;
      const nzc = Math.max(1, Math.min(nz, Math.floor(maxPerCell / (nx * ny))));
      const bx = -f.w / 2 + (b + 0.5) * bayW; // bay centre along local X
      const rowW = nx * (pw + GAP);
      for (let iy = 0; iy < ny; iy++) {
        for (let iz = 0; iz < nzc; iz++) {
          for (let ix = 0; ix < nx; ix++) {
            // Produce piles: jitter so fruit does not look gridded.
            const jit = prod.pack === 'produce' ? hash(c, ix, iy, iz) : 0;
            const lx = (bx - rowW / 2 + (ix + 0.5) * (pw + GAP) + jit * 0.01) * side;
            const lz = side * (front - (iz + 0.5) * (pd + GAP));
            const [x, z] = toWorld(f, lx, lz);
            const y = y0 + iy * (prod.pack === 'produce' ? ph * 0.8 : ph + 0.002);
            items.push({ p: pi, x, y, z, ry: fRot + jit * 0.6 });
          }
        }
      }
      // Price tag at the shelf edge, centred under the product run.
      const [tx, tz] = toWorld(f, bx * side, side * (spec.d / 2 + 0.004));
      tags.push({ p: pi, x: tx, y: spec.bin ? spec.h - 0.08 : y0 - 0.035, z: tz, ry: fRot });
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
