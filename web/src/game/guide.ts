import * as THREE from 'three/webgpu';
import { NavGrid, pathLength, type Pt } from '../core/pathfind';

function arrowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(19,138,67,0.85)';
  g.fillRect(0, 8, 128, 48);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 10;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(44, 16);
  g.lineTo(76, 32);
  g.lineTo(44, 48);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface GuideTarget {
  x: number;
  z: number;
  label: string;
}

/** Route on the floor: animated arrow ribbon along an A* path, re-planned as the shopper walks. */
export class Guide {
  readonly group = new THREE.Group();
  target: GuideTarget | null = null;
  path: Pt[] = [];
  distance = 0;
  private readonly tex = arrowTexture();
  private readonly ribbon: THREE.Mesh;
  private readonly marker: THREE.Mesh;
  private replan = 0;
  private t = 0;

  constructor(private readonly nav: NavGrid) {
    this.ribbon = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.ribbon.frustumCulled = false;
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.4, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffc928, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    this.group.add(this.ribbon, this.marker);
    this.group.visible = false;
  }

  set(target: GuideTarget, from: Pt): boolean {
    const path = this.nav.findPath(from, [target.x, target.z]);
    if (!path) return false;
    this.target = target;
    this.setPath(path);
    this.marker.position.set(target.x, 0.02, target.z);
    this.group.visible = true;
    return true;
  }

  clear() {
    this.target = null;
    this.group.visible = false;
    this.path = [];
  }

  /** Returns 'arrived' when within reach of the target. */
  update(dt: number, from: Pt): 'arrived' | null {
    if (!this.target) return null;
    this.t += dt;
    this.tex.offset.x -= dt * 1.2;
    const s = 1 + Math.sin(this.t * 4) * 0.12;
    this.marker.scale.set(s, 1, s);
    if (Math.hypot(from[0] - this.target.x, from[1] - this.target.z) < 1.1) {
      this.clear();
      return 'arrived';
    }
    this.replan -= dt;
    if (this.replan <= 0) {
      this.replan = 0.35;
      const p = this.nav.findPath(from, [this.target.x, this.target.z]);
      if (p) this.setPath(p);
    }
    return null;
  }

  private setPath(path: Pt[]) {
    this.path = path;
    this.distance = pathLength(path);
    const W = 0.32;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    let along = 0;
    // Start the ribbon a little ahead of the shopper so it does not sit under the camera.
    for (let k = 1; k < path.length; k++) {
      const [ax, az] = path[k - 1];
      const [bx, bz] = path[k];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 1e-3) continue;
      const nx = (-(bz - az) / L) * (W / 2);
      const nz = ((bx - ax) / L) * (W / 2);
      const b = pos.length / 3;
      const y = 0.012 + k * 0.0005;
      pos.push(ax + nx, y, az + nz, ax - nx, y, az - nz, bx - nx, y, bz - nz, bx + nx, y, bz + nz);
      const u0 = along / 0.6;
      const u1 = (along + L) / 0.6;
      uv.push(u0, 1, u0, 0, u1, 0, u1, 1);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      along += L;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.ribbon.geometry.dispose();
    this.ribbon.geometry = g;
  }
}
