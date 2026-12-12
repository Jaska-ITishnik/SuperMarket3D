import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pack, Product } from '../core/types';
import { FRONT, type Cell, type Rect } from './labels';

/**
 * Pack geometry at the product's real size (metres), origin at the bottom centre, front facing +Z.
 * UVs point into the product's label-atlas cell: printed panels map to the front/side designs,
 * caps and plain plastic sample a flat colour spot.
 */
type Region = 'front' | 'back' | 'side' | 'top' | 'wrap' | 'cap' | 'bg';

const lerp = (r: Rect, u: number, v: number): [number, number] => [r.u0 + u * (r.u1 - r.u0), r.v0 + v * (r.v1 - r.v0)];
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Inclusive band test with a little tolerance: profile points sit exactly on band edges. */
const inBand = (t: number, a: number, b: number) => t >= a - 1e-3 && t <= b + 1e-3;

function mapUV(
  geo: THREE.BufferGeometry,
  dims: [number, number, number],
  cell: Cell,
  classify: (n: THREE.Vector3, y: number) => Region,
  band: [number, number] = [0, 1],
) {
  const [w, h, d] = dims;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(nor, i);
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let out: [number, number];
    switch (classify(n, y / h)) {
      case 'front':
        out = lerp(cell.front, clamp01(x / w + 0.5), clamp01(y / h));
        break;
      case 'back':
        out = lerp(cell.front, clamp01(0.5 - x / w), clamp01(y / h));
        break;
      case 'side':
        out = lerp(cell.side, clamp01(n.x > 0 ? 0.5 - z / d : 0.5 + z / d), clamp01(y / h));
        break;
      case 'top':
        out = lerp(cell.front, clamp01(x / w + 0.5), clamp01(0.5 - z / d));
        break;
      case 'wrap':
        // Lathe u runs around the pack; phiStart puts the front design's centre on +Z.
        out = lerp(cell.full, uv.getX(i), clamp01((y / h - band[0]) / (band[1] - band[0])));
        break;
      case 'cap':
        out = cell.cap;
        break;
      default:
        out = cell.bg;
    }
    uv.setXY(i, out[0], out[1]);
  }
  uv.needsUpdate = true;
}

/** Faces of a box-like shape by dominant normal. */
const boxRegions =
  (top: Region = 'cap') =>
  (n: THREE.Vector3): Region => {
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);
    if (az >= ax && az >= ay) return n.z > 0 ? 'front' : 'back';
    if (ax >= ay) return 'side';
    return n.y > 0 ? top : 'bg';
  };

function lathe(profile: [number, number][], r: number, h: number, segs: number): THREE.BufferGeometry {
  const pts = profile.map(([a, b]) => new THREE.Vector2(a * r, b * h));
  return new THREE.LatheGeometry(pts, segs, -FRONT * Math.PI, Math.PI * 2);
}

/** Make every triangle of a non-indexed geometry face away from `c`. */
function orientOutward(g: THREE.BufferGeometry, c: THREE.Vector3) {
  const p = g.attributes.position as THREE.BufferAttribute;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    d.fromBufferAttribute(p, i + 2);
    const nrm = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a));
    const centroid = a.clone().add(b).add(d).divideScalar(3).sub(c);
    if (nrm.dot(centroid) < 0) {
      p.setXYZ(i + 1, d.x, d.y, d.z);
      p.setXYZ(i + 2, b.x, b.y, b.z);
    }
  }
  g.computeVertexNormals();
}

function tris(points: number[][]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((points.length / 3) * 6).fill(0), 2));
  return g;
}

function rounded(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
  g.translate(0, h / 2, 0);
  return g;
}

function box(p: Product, cell: Cell) {
  const [w, h, d] = p.dims;
  const g = rounded(w, h, d, Math.min(w, h, d) * 0.08);
  mapUV(g, p.dims, cell, boxRegions());
  return g;
}

function carton(p: Product, cell: Cell) {
  const [w, h, d] = p.dims;
  const hb = h * 0.78;
  const yr = h * 0.95;
  const body = rounded(w, hb, d, 0.003); // RoundedBoxGeometry is already non-indexed
  const W = w / 2;
  const D = d / 2;
  const roof = tris([
    [-W, hb, D], [W, hb, D], [W, yr, 0], [-W, hb, D], [W, yr, 0], [-W, yr, 0],
    [W, hb, -D], [-W, hb, -D], [-W, yr, 0], [W, hb, -D], [-W, yr, 0], [W, yr, 0],
    [W, hb, D], [W, hb, -D], [W, yr, 0],
    [-W, hb, -D], [-W, hb, D], [-W, yr, 0],
  ]);
  orientOutward(roof, new THREE.Vector3(0, hb, 0));
  const fin = new THREE.BoxGeometry(w, h - yr, 0.006).toNonIndexed();
  fin.translate(0, yr + (h - yr) / 2, 0);
  for (const part of [body, roof, fin]) {
    part.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(part.attributes.position.count * 2), 2));
  }
  const g = mergeGeometries([body, roof, fin])!;
  mapUV(g, p.dims, cell, (n, t) => {
    if (t > 0.955) return 'cap';
    if (Math.abs(n.x) > 0.6) return 'side';
    if (n.z > 0.3) return 'front';
    if (n.z < -0.3) return 'back';
    return n.y > 0 ? 'cap' : 'bg';
  });
  return g;
}

function can(p: Product, cell: Cell, segs: number) {
  const [w, h] = p.dims;
  const g = lathe(
    // Extra points just outside the label band give it its own vertex rows (crisp edges).
    [[0, 0], [0.88, 0], [0.97, 0.012], [1, 0.04], [1, 0.045], [1, 0.92], [1, 0.925], [0.92, 0.965], [0.94, 1], [0.84, 1], [0, 0.99]],
    w / 2, h, segs,
  );
  mapUV(g, p.dims, cell, (_n, t) => (inBand(t, 0.045, 0.92) ? 'wrap' : 'cap'), [0.045, 0.92]);
  return g;
}

function cup(p: Product, cell: Cell, segs: number) {
  const [w, h] = p.dims;
  const g = lathe(
    [[0, 0], [0.76, 0], [0.78, 0.025], [0.79, 0.03], [0.97, 0.9], [0.98, 0.905], [1, 0.92], [1.03, 0.96], [1.03, 1], [0, 1]],
    w / 2, h, segs,
  );
  mapUV(g, p.dims, cell, (_n, t) => (inBand(t, 0.03, 0.9) ? 'wrap' : t < 0.03 ? 'bg' : 'cap'), [0.03, 0.9]);
  return g;
}

function bottle(p: Product, cell: Cell, segs: number) {
  const [w, h] = p.dims;
  const g = lathe(
    [
      [0, 0], [0.8, 0], [0.95, 0.015], [1, 0.06], [0.95, 0.12], [1, 0.18], [1, 0.195], [1, 0.2], [1, 0.6],
      [1, 0.605], [1, 0.62], [0.95, 0.68], [0.6, 0.78], [0.36, 0.84], [0.36, 0.872], [0.44, 0.875], [0.44, 0.995], [0.4, 1], [0, 1],
    ],
    w / 2, h, segs,
  );
  mapUV(g, p.dims, cell, (_n, t) => (t >= 0.874 ? 'cap' : inBand(t, 0.2, 0.6) ? 'wrap' : 'bg'), [0.2, 0.6]);
  if (p.dims[2] < p.dims[0] * 0.8) g.scale(1, 1, p.dims[2] / p.dims[0]); // flat bottles (dish soap)
  return g;
}

function jar(p: Product, cell: Cell, segs: number) {
  // Glass jar: rounded shoulder, metal twist-off lid; label band in the middle.
  const [w, h] = p.dims;
  const g = lathe(
    [[0, 0], [0.86, 0], [0.97, 0.03], [1, 0.1], [1, 0.14], [1, 0.72], [1, 0.76], [0.94, 0.84], [0.84, 0.86],
     [0.86, 0.87], [0.86, 1], [0, 1]],
    w / 2, h, segs,
  );
  mapUV(g, p.dims, cell, (_n, t) => (t >= 0.865 ? 'cap' : inBand(t, 0.14, 0.72) ? 'wrap' : 'bg'), [0.14, 0.72]);
  return g;
}

function stick(p: Product, cell: Cell, segs: number) {
  // Sausage in casing, lying along Z: label wraps round the middle, clipped ends.
  const [w, h, d] = p.dims;
  const r = Math.min(w, h) / 2;
  const g = lathe(
    [[0, 0], [0.35, 0.005], [0.85, 0.03], [1, 0.08], [1, 0.25], [1, 0.75], [1, 0.92], [0.85, 0.97], [0.35, 0.995], [0, 1]],
    r, d, segs,
  );
  mapUV(g, [w, d, h], cell, (_n, t) => (inBand(t, 0.25, 0.75) ? 'wrap' : 'bg'), [0.25, 0.75]);
  // Lathe axis is Y: lay it along Z, bottom on the floor.
  g.rotateY(Math.PI); // label up once laid down
  g.rotateX(Math.PI / 2);
  g.translate(0, r, -d / 2);
  return g;
}

function pouch(p: Product, cell: Cell) {
  const [w, h, d] = p.dims;
  const g = new THREE.BoxGeometry(w, h, d, 6, 10, 1);
  g.translate(0, h / 2, 0);
  mapUV(g, p.dims, cell, (n, t) => (t < 0.06 || t > 0.94 ? 'cap' : boxRegions()(n)));
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = (pos.getX(i) / w) * 2;
    const t = pos.getY(i) / h;
    const y = t * 2 - 1;
    // Pillow: full in the middle, thin at the crimped top/bottom seals and the side edges.
    let k = (1 - 0.45 * x ** 4) * (1 - 0.9 * Math.abs(y) ** 5);
    if (t < 0.06 || t > 0.94) k = 0.06;
    pos.setZ(i, pos.getZ(i) * Math.max(0.05, k));
  }
  g.computeVertexNormals();
  return g;
}

function tray(p: Product, cell: Cell) {
  const [w, h, d] = p.dims;
  const g = rounded(w, h, d, Math.min(w, h, d) * 0.2);
  mapUV(g, p.dims, cell, (n) => (n.y > 0.6 ? 'top' : 'bg'));
  return g;
}

function hash3(x: number, y: number, z: number) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

function produce(p: Product, cell: Cell, segs: number) {
  const [w, h, d] = p.dims;
  const long = Math.max(w, d) / Math.min(w, h, d) > 2.2;
  let g: THREE.BufferGeometry;
  if (long) {
    // Capsule along the long horizontal axis; bananas bend, carrots taper.
    const L = Math.max(w, d);
    const r = Math.min(w, d, h) / 2;
    g = new THREE.CapsuleGeometry(r, Math.max(0.001, L - 2 * r), 6, Math.max(8, segs >> 1));
    g.rotateZ(Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const t = x / (L / 2);
      if (p.id === 'banana') pos.setY(i, pos.getY(i) + t * t * L * 0.12);
      if (p.id === 'carrot') {
        const k = 0.35 + 0.65 * (1 - (t + 1) / 2);
        pos.setY(i, pos.getY(i) * k);
        pos.setZ(i, pos.getZ(i) * k);
      }
    }
    if (d > w) g.rotateY(Math.PI / 2);
    g.computeBoundingBox();
    g.translate(0, -g.boundingBox!.min.y, 0);
  } else {
    g = new THREE.SphereGeometry(0.5, segs, Math.max(8, Math.round(segs * 0.7)));
    const pos = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = v.clone().normalize();
      // Lumpy surface and a dimple at the stalk.
      let k = 1 + (hash3(Math.round(n.x * 3), Math.round(n.y * 3), Math.round(n.z * 3)) - 0.5) * 0.08;
      if (n.y > 0.9) k *= 0.88;
      v.multiplyScalar(k);
      pos.setXYZ(i, v.x * w, (v.y + 0.5) * h, v.z * d);
    }
  }
  g.computeVertexNormals();
  // Sphere/capsule UVs already wrap 0..1: point them at the skin cell.
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const [a, b] = lerp(cell.full, uv.getX(i), uv.getY(i));
    uv.setXY(i, a, b);
  }
  return g;
}

export function productGeometry(p: Product, cell: Cell, detail = 20): THREE.BufferGeometry {
  switch (p.pack) {
    case 'box': return box(p, cell);
    case 'carton': return carton(p, cell);
    case 'can': return can(p, cell, detail);
    case 'cup': return cup(p, cell, detail);
    case 'jar': return jar(p, cell, detail);
    case 'stick': return stick(p, cell, detail);
    case 'bottle': return bottle(p, cell, detail);
    case 'pouch': return pouch(p, cell);
    case 'tray': return tray(p, cell);
    case 'produce': return produce(p, cell, detail);
  }
}

export function packMaterials(map: THREE.Texture, rich: boolean): Record<Pack, THREE.Material> {
  const std = (roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ map, roughness, metalness });
  const glossy = (roughness: number, metalness = 0) =>
    rich
      ? new THREE.MeshPhysicalMaterial({ map, roughness, metalness, clearcoat: 0.8, clearcoatRoughness: 0.12 })
      : std(roughness, metalness);
  return {
    box: std(0.55),
    carton: std(0.42),
    tray: glossy(0.35),
    can: glossy(0.28, 0.55),
    cup: glossy(0.3),
    jar: glossy(0.1),
    stick: glossy(0.35),
    bottle: glossy(0.12),
    pouch: glossy(0.3, 0.12),
    produce: glossy(0.42),
  };
}
