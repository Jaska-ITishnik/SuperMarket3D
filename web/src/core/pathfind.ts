import type { AABB, Layout } from './types';

export type Pt = [number, number];

/** Walkable grid over the hall floor and A* search on it (8 directions, no corner cutting). */
export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  readonly blocked: Uint8Array;

  constructor(
    readonly hall: Layout['hall'],
    obstacles: AABB[],
    readonly cell = 0.4,
    inflate = 0.35,
  ) {
    this.cols = Math.ceil((hall.x1 - hall.x0) / cell);
    this.rows = Math.ceil((hall.z1 - hall.z0) / cell);
    this.blocked = new Uint8Array(this.cols * this.rows);
    for (let j = 0; j < this.rows; j++) {
      for (let i = 0; i < this.cols; i++) {
        const [x, z] = this.toWorld(i, j);
        const nearWall =
          x - hall.x0 < inflate || hall.x1 - x < inflate || z - hall.z0 < inflate || hall.z1 - z < inflate;
        const hit = obstacles.some(
          (b) => x > b.minX - inflate && x < b.maxX + inflate && z > b.minZ - inflate && z < b.maxZ + inflate,
        );
        if (nearWall || hit) this.blocked[j * this.cols + i] = 1;
      }
    }
  }

  toCell(x: number, z: number): [number, number] {
    const i = Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.hall.x0) / this.cell)));
    const j = Math.min(this.rows - 1, Math.max(0, Math.floor((z - this.hall.z0) / this.cell)));
    return [i, j];
  }

  toWorld(i: number, j: number): Pt {
    return [this.hall.x0 + (i + 0.5) * this.cell, this.hall.z0 + (j + 0.5) * this.cell];
  }

  isFree(i: number, j: number): boolean {
    return i >= 0 && j >= 0 && i < this.cols && j < this.rows && !this.blocked[j * this.cols + i];
  }

  /** Closest free cell to a point (spiral search). */
  nearestFree(x: number, z: number): [number, number] | null {
    const [ci, cj] = this.toCell(x, z);
    if (this.isFree(ci, cj)) return [ci, cj];
    for (let r = 1; r < Math.max(this.cols, this.rows); r++) {
      let best: [number, number] | null = null;
      let bestD = Infinity;
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const i = ci + di;
          const j = cj + dj;
          if (!this.isFree(i, j)) continue;
          const [wx, wz] = this.toWorld(i, j);
          const d = (wx - x) ** 2 + (wz - z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = [i, j];
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** World-space path from → to, smoothed; null if unreachable. First point is `from`. */
  findPath(from: Pt, to: Pt): Pt[] | null {
    const s = this.nearestFree(from[0], from[1]);
    const g = this.nearestFree(to[0], to[1]);
    if (!s || !g) return null;
    const N = this.cols * this.rows;
    const start = s[1] * this.cols + s[0];
    const goal = g[1] * this.cols + g[0];
    const gScore = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const heap = new MinHeap();
    const h = (k: number) => {
      const dx = Math.abs((k % this.cols) - g[0]);
      const dz = Math.abs(Math.floor(k / this.cols) - g[1]);
      return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
    };
    gScore[start] = 0;
    heap.push(start, h(start));
    while (heap.size) {
      const k = heap.pop();
      if (k === goal) break;
      if (closed[k]) continue;
      closed[k] = 1;
      const i = k % this.cols;
      const j = Math.floor(k / this.cols);
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = i + di;
          const nj = j + dj;
          if (!this.isFree(ni, nj)) continue;
          if (di && dj && (!this.isFree(i + di, j) || !this.isFree(i, j + dj))) continue;
          const nk = nj * this.cols + ni;
          const cost = gScore[k] + (di && dj ? Math.SQRT2 : 1);
          if (cost < gScore[nk]) {
            gScore[nk] = cost;
            came[nk] = k;
            heap.push(nk, cost + h(nk));
          }
        }
      }
    }
    if (start !== goal && came[goal] < 0) return null;
    const cells: Pt[] = [];
    for (let k = goal; k !== -1; k = k === start ? -1 : came[k]) {
      cells.push(this.toWorld(k % this.cols, Math.floor(k / this.cols)));
    }
    cells.reverse();
    cells[0] = [from[0], from[1]];
    return this.smooth(cells);
  }

  /** Drop points that a straight walk can skip. */
  private smooth(pts: Pt[]): Pt[] {
    if (pts.length < 3) return pts;
    const out: Pt[] = [pts[0]];
    let a = 0;
    while (a < pts.length - 1) {
      let b = pts.length - 1;
      while (b > a + 1 && !this.lineFree(pts[a], pts[b])) b--;
      out.push(pts[b]);
      a = b;
    }
    return out;
  }

  lineFree(a: Pt, b: Pt): boolean {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.ceil(len / (this.cell * 0.5));
    for (let n = 1; n < steps; n++) {
      const t = n / steps;
      const [i, j] = this.toCell(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
      if (!this.isFree(i, j)) return false;
    }
    return true;
  }
}

export function pathLength(p: Pt[]): number {
  let L = 0;
  for (let k = 1; k < p.length; k++) L += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]);
  return L;
}

class MinHeap {
  private k: number[] = [];
  private v: number[] = [];
  get size() {
    return this.k.length;
  }
  push(key: number, val: number) {
    const { k, v } = this;
    k.push(key);
    v.push(val);
    let i = k.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (v[p] <= v[i]) break;
      [k[p], k[i]] = [k[i], k[p]];
      [v[p], v[i]] = [v[i], v[p]];
      i = p;
    }
  }
  pop(): number {
    const { k, v } = this;
    const top = k[0];
    const lk = k.pop()!;
    const lv = v.pop()!;
    if (k.length) {
      k[0] = lk;
      v[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < k.length && v[l] < v[m]) m = l;
        if (r < k.length && v[r] < v[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]];
        [v[m], v[i]] = [v[i], v[m]];
        i = m;
      }
    }
    return top;
  }
}
