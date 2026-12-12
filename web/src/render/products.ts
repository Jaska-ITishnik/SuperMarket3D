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
