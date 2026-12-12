import type * as THREE from 'three/webgpu';
import type { AABB, Layout } from '../core/types';
import type { Input } from './input';

const EYE = 1.62;
const BASE_RADIUS = 0.3;

/** First-person walker: circle-vs-box collision, no physics library. */
export class Player {
  x: number;
  z: number;
  yaw: number;
  pitch = -0.08;
  private vx = 0;
  private vz = 0;
  private bobT = 0;
  speed = 0;
  /** Bigger while pushing a trolley. */
  radius = BASE_RADIUS;

  constructor(spawn: Layout['spawn']) {
    this.x = spawn.x;
    this.z = spawn.z;
    this.yaw = spawn.yaw;
  }

  update(dt: number, input: Input, boxes: AABB[], hall: Layout['hall'], circles: { x: number; z: number; r: number }[] = []) {
    const RADIUS = this.radius;
    const [lx, ly] = input.consumeLook();
    this.yaw -= lx;
    this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - ly));

    const { f, s, run } = input.move();
    const sp = run ? 3.6 : 2.0;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const tx = (fx * f + Math.cos(this.yaw) * s) * sp;
    const tz = (fz * f - Math.sin(this.yaw) * s) * sp;
    const a = Math.min(1, dt * 10);
    this.vx += (tx - this.vx) * a;
    this.vz += (tz - this.vz) * a;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // People first, then shelves: a person can never push the shopper into a fixture.
    for (const c of circles) {
      const dx = this.x - c.x;
      const dz = this.z - c.z;
      const d = Math.hypot(dx, dz);
      const min = RADIUS + c.r;
      if (d < min && d > 1e-6) {
        this.x = c.x + (dx / d) * min;
        this.z = c.z + (dz / d) * min;
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const b of boxes) {
        const cx = Math.max(b.minX, Math.min(this.x, b.maxX));
        const cz = Math.max(b.minZ, Math.min(this.z, b.maxZ));
        const dx = this.x - cx;
        const dz = this.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= RADIUS * RADIUS) continue;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          this.x = cx + (dx / d) * RADIUS;
          this.z = cz + (dz / d) * RADIUS;
        } else {
          // Centre inside the box: leave by the nearest side.
          const opts = [
            [b.minX - RADIUS - this.x, 0],
            [b.maxX + RADIUS - this.x, 0],
            [0, b.minZ - RADIUS - this.z],
            [0, b.maxZ + RADIUS - this.z],
          ].sort((p, q) => Math.abs(p[0] + p[1]) - Math.abs(q[0] + q[1]));
          this.x += opts[0][0];
          this.z += opts[0][1];
        }
      }
    }
    this.x = Math.max(hall.x0 + RADIUS, Math.min(hall.x1 - RADIUS, this.x));
    this.z = Math.max(hall.z0 + RADIUS, Math.min(hall.z1 - RADIUS, this.z));
    this.speed = Math.hypot(this.vx, this.vz);
    this.bobT += dt * this.speed * 3.2;
  }

  apply(cam: THREE.PerspectiveCamera, bob: boolean) {
    const b = bob ? Math.sin(this.bobT) * 0.025 * Math.min(1, this.speed / 2) : 0;
    cam.position.set(this.x, EYE + b, this.z);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(this.pitch, this.yaw, 0);
  }

  /** Did the step cycle just pass a footfall? (for footstep sounds) */
  stepPhase(): number {
    return this.bobT;
  }
}
