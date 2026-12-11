import * as THREE from 'three/webgpu';
import type { Catalog } from '../core/types';
import type { ProductField } from '../render/products';

export interface Hit {
  pi: number;
  iid: number;
}

/** Ray from the screen centre into the shelves; outlines the item being looked at. */
export class Picker {
  hit: Hit | null = null;
  readonly outline: THREE.LineSegments;
  private readonly ray = new THREE.Raycaster();
  /**
   * Centre first, then a small grid around it (nearest rows first): aiming at a shelf edge or the
   * gap between two bottles still finds the item next to it.
   */
  private readonly probes = [0, -0.08, 0.08, -0.16, 0.16, -0.24]
    .flatMap((y) => [0, -0.03, 0.03].map((x) => new THREE.Vector2(x, y)));
  private readonly m = new THREE.Matrix4();
  private readonly s = new THREE.Matrix4();

  constructor(
    private readonly field: ProductField,
    private readonly catalog: Catalog,
  ) {
    this.ray.far = 2.6;
    const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)).translate(0, 0.5, 0);
    this.outline = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffc928 }));
    this.outline.matrixAutoUpdate = false;
    this.outline.visible = false;
    this.outline.renderOrder = 10;
  }

  update(camera: THREE.Camera): Hit | null {
    camera.updateMatrixWorld();
    let h: THREE.Intersection | undefined;
    for (const p of this.probes) {
      this.ray.setFromCamera(p, camera);
      h = this.ray.intersectObjects(this.field.meshes, false).find((x) => x.instanceId !== undefined);
      if (h) break;
    }
    this.hit = h ? { pi: (h.object.userData.pi as number), iid: h.instanceId! } : null;
    if (this.hit) {
      const [w, hh, d] = this.catalog.products[this.hit.pi].dims;
      this.field.matrixOf(this.hit.pi, this.hit.iid, this.m);
      this.s.makeScale(w * 1.06 + 0.01, hh * 1.04 + 0.01, d * 1.06 + 0.01);
      this.outline.matrix.multiplyMatrices(this.m, this.s);
      this.outline.matrixWorldNeedsUpdate = true;
    }
    this.outline.visible = !!this.hit;
    return this.hit;
  }
}
