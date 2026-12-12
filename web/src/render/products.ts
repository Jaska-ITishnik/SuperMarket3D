import * as THREE from 'three/webgpu';
import type { Catalog } from '../core/types';
import type { Placement } from '../core/placement';
import type { Atlas, TagAtlas } from './labels';
import { packMaterials, productGeometry } from './packs';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Every product on the shelves: one InstancedMesh per product (so each one is culled,
 * picked and hidden on its own), all sharing a few materials and one label texture.
 */
export class ProductField {
  readonly group = new THREE.Group();
  readonly meshes: THREE.InstancedMesh[] = [];
  private readonly hidden: number[][] = [];

  constructor(catalog: Catalog, placement: Placement, atlas: Atlas, labelTex: THREE.Texture, rich = true) {
    const mats = packMaterials(labelTex, rich);
    const detail = rich ? 22 : 12;
    const byProduct: Placement['items'][] = catalog.products.map(() => []);
    for (const it of placement.items) byProduct[it.p].push(it);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const up = new THREE.Vector3(0, 1, 0);
    catalog.products.forEach((p, pi) => {
      const list = byProduct[pi];
      const mesh = new THREE.InstancedMesh(productGeometry(p, atlas.cells[pi], detail), mats[p.pack], Math.max(1, list.length));
      mesh.count = list.length;
      list.forEach((it, k) => {
        q.setFromAxisAngle(up, it.ry);
        m.compose(new THREE.Vector3(it.x, it.y, it.z), q, one);
        mesh.setMatrixAt(k, m);
      });
      mesh.computeBoundingSphere();
      mesh.userData.pi = pi;
      mesh.name = p.id;
      this.meshes.push(mesh);
      this.hidden.push([]);
      this.group.add(mesh);
    });
  }

  get instanceCount(): number {
    return this.meshes.reduce((n, m) => n + m.count, 0);
  }

  matrixOf(pi: number, iid: number, out = new THREE.Matrix4()) {
    this.meshes[pi].getMatrixAt(iid, out);
    return out;
  }

  /** Takes an item off the shelf (it disappears); remembers it for putBack. */
  take(pi: number, iid: number) {
    const mesh = this.meshes[pi];
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(iid, m);
    mesh.userData.saved ??= new Map<number, THREE.Matrix4>();
    (mesh.userData.saved as Map<number, THREE.Matrix4>).set(iid, m);
    mesh.setMatrixAt(iid, ZERO);
    mesh.instanceMatrix.needsUpdate = true;
    this.hidden[pi].push(iid);
  }

  /** Puts the most recently taken item of a product back; false if none is missing. */
  putBack(pi: number): boolean {
    const iid = this.hidden[pi].pop();
    if (iid === undefined) return false;
    const mesh = this.meshes[pi];
    mesh.setMatrixAt(iid, (mesh.userData.saved as Map<number, THREE.Matrix4>).get(iid)!);
    mesh.instanceMatrix.needsUpdate = true;
    return true;
  }

  restock() {
    this.hidden.forEach((_, pi) => {
      while (this.putBack(pi));
    });
  }
}

/** All shelf-edge price tags as one mesh (one draw call). */
export function buildTags(placement: Placement, atlas: TagAtlas, tex: THREE.Texture): THREE.Mesh {
  const W = 0.12;
  const H = 0.06;
  const n = placement.tags.length;
  const pos = new Float32Array(n * 12);
  const uv = new Float32Array(n * 8);
  const idx: number[] = [];
  const corners = [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]];
  placement.tags.forEach((t, k) => {
    const c = Math.cos(t.ry);
    const s = Math.sin(t.ry);
    const cell = atlas.cells[t.p];
    corners.forEach(([lx, ly], v) => {
      pos.set([t.x + lx * c, t.y + ly, t.z - lx * s], k * 12 + v * 3);
    });
    uv.set([cell.u0, cell.v0, cell.u1, cell.v0, cell.u1, cell.v1, cell.u0, cell.v1], k * 8);
    const b = k * 4;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex }));
  mesh.name = 'price-tags';
  return mesh;
}

/** Open cardboard tray (shelf-ready packaging) or plastic crate, unit size: floor at y=0, front at +Z. */
function holderGeometry(kind: 'tray' | 'crate'): THREE.BufferGeometry {
  const front = kind === 'tray' ? 0.38 : 1;
  const P: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
  const x0 = -0.5, x1 = 0.5, z0 = -0.5, z1 = 0.5;
  quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0]); // floor
  quad([x0, 0, z0], [x1, 0, z0], [x1, 1, z0], [x0, 1, z0]); // back
  quad([x0, 0, z1], [x1, 0, z1], [x1, front, z1], [x0, front, z1]); // front lip
  // Sides: full height at the back, sloping down to the lip (trays) or straight (crates).
  quad([x1, 0, z1], [x1, 0, z0], [x1, 1, z0], [x1, front, z1]);
  quad([x0, 0, z0], [x0, 0, z1], [x0, front, z1], [x0, 1, z0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  // Planar UVs (x/z on the floor, x/y elsewhere) for the crate slot texture.
  const uv: number[] = [];
  for (let i = 0; i < P.length; i += 3) uv.push(P[i] + 0.5 + P[i + 2], P[i + 1] + P[i + 2] * 0.3);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function crateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 64, 64);
  g.globalCompositeOperation = 'destination-out';
  for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) g.fillRect(4 + x * 15, 8 + y * 28, 9, 18);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 2);
  return t;
}

/** All shelf-ready trays and produce crates as two instanced meshes. */
export function buildHolders(placement: Placement, catalog: Catalog): THREE.Group {
  const group = new THREE.Group();
  const kraft = new THREE.Color(0xc29a68);
  for (const kind of ['tray', 'crate'] as const) {
    const list = placement.holders.filter((h) => h.kind === kind);
    if (!list.length) continue;
    const mat =
      kind === 'tray'
        ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide })
        : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide, map: crateTexture(), alphaTest: 0.5 });
    const mesh = new THREE.InstancedMesh(holderGeometry(kind), mat, list.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    list.forEach((h, i) => {
      q.setFromAxisAngle(up, h.ry);
      m.compose(new THREE.Vector3(h.x, h.y, h.z), q, new THREE.Vector3(h.w, h.h, h.d));
      mesh.setMatrixAt(i, m);
      if (kind === 'tray') {
        // Kraft with a hint of the product's print colour and some variation between boxes.
        col.copy(kraft).lerp(new THREE.Color(catalog.products[h.p].colors.bg), 0.18).offsetHSL(0, 0, ((i * 37) % 10) / 200 - 0.025);
      } else {
        const id = catalog.products[h.p].id;
        col.set(/uzum|shaftoli|qalampir/.test(id) ? 0x2b2b2b : 0x39a83a);
      }
      mesh.setColorAt(i, col);
    });
    mesh.computeBoundingSphere();
    mesh.name = `${kind}s`;
    group.add(mesh);
  }
  return group;
}
