import * as THREE from 'three/webgpu';
import { SPEC, fixtureAABB, rotRad, toWorld } from '../core/fixtures';
import type { NavGrid, Pt } from '../core/pathfind';
import type { Placement } from '../core/placement';
import type { Fixture, Layout } from '../core/types';
import { Carrier, buildBasket, buildTrolley, type ContainerModel } from '../render/carrier';

/**
 * The store's life: cashiers at the tills, staff stocking shelves, shoppers who walk in, fill a
 * basket or trolley, queue, pay and leave. One CC0 rigged model (Quaternius "Animated Human",
 * public/models) with Idle / Walk / Working clips; clothes come from per-person palette textures.
 */

const MODEL_URL = 'models/human.fbx';
const MODEL_HEIGHT = 552; // model units, measured from the FBX
/** Turns the model so that its face looks along the group's +Z. */
const MODEL_YAW = 0;

type Anim = 'idle' | 'walk' | 'work';
type Role = 'cashier' | 'staff' | 'shopper';
type State = 'away' | 'walk' | 'browse' | 'queue' | 'pay' | 'leave' | 'stand';

interface Outfit {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  shoes: string;
}

const SKIN = ['#ffd9b3', '#f1c27d', '#e0ac69', '#c68642', '#9c7248'];
const HAIR = ['#232323', '#3b2618', '#5a3b22', '#7c5823', '#9a9a9a', '#151515'];
const SHIRT = ['#2f5d8a', '#b83b3b', '#e8e4da', '#4f7d4a', '#6b4c8a', '#d98b2b', '#2b2b2b', '#c9a227', '#3f8f9e', '#a63d6b'];
const PANTS = ['#2c3e66', '#1f1f1f', '#8a7a5c', '#4a4a4a', '#3a4f7a'];

function paletteTexture(o: Outfit): THREE.CanvasTexture {
  // Same band layout as the model's original 32×32 palettes: skin, shoes, hair, shirt, trousers.
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const band = (color: string, y0: number, y1: number) => {
    g.fillStyle = color;
    g.fillRect(0, y0, 32, y1 - y0 + 1);
  };
  band(o.skin, 0, 5);
  band(o.shoes, 6, 10);
  band(o.hair, 11, 16);
  band(o.shirt, 17, 22);
  band(o.pants, 23, 31);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function shadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.38)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

interface Lane {
  f: Fixture;
  /** Customer standing points along the lane: [0] is the paying spot. */
  slots: Pt[];
  exit: Pt;
  /** Where the cashier stands and which way they face. */
  cashier: Pt;
  cashierYaw: number;
  queue: Npc[];
  cashierNpc?: Npc;
}

interface Npc {
  role: Role;
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Record<Anim, THREE.AnimationAction>;
  anim: Anim;
  hand: THREE.Object3D | null;
  state: State;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  path: Pt[];
  pathI: number;
  timer: number;
  blocked: number;
  goals: { x: number; z: number; face: Pt; pi: number }[];
  lane: Lane | null;
  onArrive: (() => void) | null;
  carrier: Carrier | null;
  container: ContainerModel | null;
  carryKind: 'basket' | 'trolley' | 'none';
  face: Pt | null;
}

export interface PeopleOptions {
  shoppers: number;
  staff: number;
  /** Product geometry for things shoppers put in their baskets. */
  productMesh: (pi: number) => { geometry: THREE.BufferGeometry; material: THREE.Material; dims: [number, number, number] };
  /** Catalogue ids in index order. */
  productIds: string[];
  logo: HTMLImageElement;
  /** A till beeps (distance-attenuated by the caller). */
  onScan: (x: number, z: number) => void;
}

export class People {
  readonly group = new THREE.Group();
  private npcs: Npc[] = [];
  private lanes: Lane[] = [];
  private spots: { x: number; z: number; face: Pt; pis: number[] }[] = [];
  private entrance: Pt;
  private exitPt: Pt;
  private shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
  private shadowGeo = new THREE.PlaneGeometry(0.7, 0.7).rotateX(-Math.PI / 2);
  ready = false;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly nav: NavGrid,
    layout: Layout,
    placement: Placement,
    private readonly opts: PeopleOptions,
  ) {
    const e = layout.entrance;
    this.entrance = [(e.x0 + e.x1) / 2 - 0.8, layout.hall.z1 - 0.6];
    this.exitPt = [(e.x0 + e.x1) / 2 + 1.2, layout.hall.z1 - 0.5];
    // Browse points: one per product stand spot, facing the shelf, with the products found there.
    const byFixture = new Map(layout.fixtures.map((f) => [f.id, f]));
    const index = new Map(opts.productIds.map((id, i) => [id, i]));
    const seen = new Map<string, { x: number; z: number; face: Pt; pis: number[] }>();
    for (const [id, s] of placement.spots) {
      const key = `${s.x.toFixed(1)},${s.z.toFixed(1)}`;
      let spot = seen.get(key);
      if (!spot) {
        const b = fixtureAABB(byFixture.get(s.fixture)!);
        spot = { x: s.x, z: s.z, face: [Math.max(b.minX, Math.min(s.x, b.maxX)), Math.max(b.minZ, Math.min(s.z, b.maxZ))], pis: [] };
        seen.set(key, spot);
      }
      spot.pis.push(index.get(id)!);
    }
    this.spots = [...seen.values()];
    this.lanes = layout.fixtures.filter((f) => f.type === 'checkout').map((f) => this.lane(f));
  }

  private lane(f: Fixture): Lane {
    const d = SPEC.checkout.d;
    const lz = d / 2 + 0.45;
    const slots: Pt[] = [0, 1, 2, 3].map((k) => toWorld(f, 0.25 + k * 0.85, lz));
    const exit = toWorld(f, -f.w / 2 - 0.9, lz);
    const cashier = toWorld(f, 0.1, -(d / 2 + 0.38));
    return { f, slots, exit, cashier, cashierYaw: rotRad(f), queue: [] };
  }

  /** Loads the model (lazily, after the store is open) and populates the store. */
  async load(): Promise<void> {
    const [{ FBXLoader }, { clone }] = await Promise.all([
      import('three/addons/loaders/FBXLoader.js'),
      import('three/addons/utils/SkeletonUtils.js'),
    ]);
    const manager = new THREE.LoadingManager();
    // The FBX references its palette PNGs; we paint our own palettes, so skip those requests.
    manager.setURLModifier((url) =>
      /\.(png|jpe?g)$/i.test(url) ? 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' : url,
    );
    const base = await new FBXLoader(manager).loadAsync(new URL(MODEL_URL, document.baseURI).href);
    const clip = (name: string) => base.animations.find((a) => a.name.endsWith(`|${name}`)) ?? base.animations[0];
    const clips: Record<Anim, THREE.AnimationClip> = { idle: clip('Idle'), walk: clip('Walk'), work: clip('Working') };

    const make = (role: Role, outfit: Outfit, height: number): Npc => {
      const model = clone(base) as THREE.Group;
      const s = height / MODEL_HEIGHT;
      model.scale.setScalar(s);
      model.rotation.y = MODEL_YAW;
      const mat = new THREE.MeshStandardMaterial({ map: paletteTexture(outfit), roughness: 0.85 });
      let hand: THREE.Object3D | null = null;
      model.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          (o as THREE.Mesh).material = mat;
          o.frustumCulled = false;
        }
        if (o.name.endsWith('RightHand')) hand = o;
      });
      const root = new THREE.Group();
      root.add(model);
      const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      shadow.position.y = 0.006;
      root.add(shadow);
      const mixer = new THREE.AnimationMixer(model);
      const actions = {
        idle: mixer.clipAction(clips.idle),
        walk: mixer.clipAction(clips.walk),
        work: mixer.clipAction(clips.work),
      };
      actions.idle.play();
      actions.idle.time = Math.random() * clips.idle.duration;
      this.group.add(root);
      return {
        role, root, mixer, actions, anim: 'idle', hand, state: 'stand',
        x: 0, z: 0, yaw: 0, speed: rand(0.95, 1.2), path: [], pathI: 0, timer: 0, blocked: 0,
        goals: [], lane: null, onArrive: null, carrier: null, container: null, carryKind: 'none', face: null,
      };
    };

    // Cashiers: Havas green shirts.
    for (const lane of this.lanes) {
      const n = make('cashier', { skin: pick(SKIN), hair: pick(HAIR), shirt: '#3fae3a', pants: '#1f1f1f', shoes: '#151515' }, rand(1.62, 1.78));
      this.place(n, lane.cashier[0], lane.cashier[1], lane.cashierYaw);
      lane.cashierNpc = n;
      this.npcs.push(n);
    }
    // Floor staff: the same green Havas T-shirts, stocking shelves.
    for (let i = 0; i < this.opts.staff; i++) {
      const n = make('staff', { skin: pick(SKIN), hair: pick(HAIR), shirt: '#3fae3a', pants: '#26323a', shoes: '#151515' }, rand(1.65, 1.8));
      const sp = pick(this.spots);
      this.place(n, sp.x, sp.z, this.yawTo(sp.x, sp.z, sp.face));
      n.state = 'browse';
      n.face = sp.face;
      n.timer = rand(4, 12);
      this.setAnim(n, 'work');
      this.npcs.push(n);
    }
    // Shoppers: start already spread around the store, so it is busy from the first second.
    for (let i = 0; i < this.opts.shoppers; i++) {
      const outfit = { skin: pick(SKIN), hair: pick(HAIR), shirt: pick(SHIRT), pants: pick(PANTS), shoes: pick(['#151515', '#3b2a1a', '#e5e5e5']) };
      const n = make('shopper', outfit, rand(1.55, 1.85));
      const r = Math.random();
      n.carryKind = (r < 0.7 ? 'basket' : 'none') as Npc['carryKind']; // Havas shoppers use green baskets (no trolleys in the store)
      if (n.carryKind !== 'none') {
        n.container = n.carryKind === 'basket' ? buildBasket() : buildTrolley(this.opts.logo);
        n.root.add(n.container.group);
        if (n.carryKind === 'trolley') n.container.group.position.set(0, 0, 0.62);
        n.carrier = new Carrier(this.scene, n.container, this.opts.productMesh);
      }
      const sp = pick(this.spots);
      this.place(n, sp.x, sp.z, 0);
      this.planVisit(n, i % 3 === 0 ? 1 : 0);
      this.npcs.push(n);
    }
    this.ready = true;
  }

  private place(n: Npc, x: number, z: number, yaw: number) {
    n.x = x;
    n.z = z;
    n.yaw = yaw;
    n.root.position.set(x, 0, z);
    n.root.rotation.y = yaw;
  }

  private yawTo(x: number, z: number, p: Pt) {
    return Math.atan2(p[0] - x, p[1] - z);
  }

  private setAnim(n: Npc, a: Anim) {
    if (n.anim === a) return;
    const from = n.actions[n.anim];
    const to = n.actions[a];
    to.reset().play();
    from.crossFadeTo(to, 0.25, false);
    n.anim = a;
  }

  private goTo(n: Npc, x: number, z: number, then: () => void): boolean {
    const p = this.nav.findPath([n.x, n.z], [x, z]);
    if (!p) return false;
    n.path = p;
    n.pathI = 1;
    n.state = 'walk';
    n.onArrive = then;
    this.setAnim(n, 'walk');
    return true;
  }

  /** A shopper picks 2–4 shelves to visit, then goes to the till. */
  private planVisit(n: Npc, skip = 0) {
    n.goals = [];
    const count = 2 + Math.floor(Math.random() * 3) - skip;
    for (let i = 0; i < count; i++) {
      const sp = pick(this.spots);
      n.goals.push({ x: sp.x + rand(-0.3, 0.3), z: sp.z + rand(-0.3, 0.3), face: sp.face, pi: pick(sp.pis) });
    }
    this.nextGoal(n);
  }

  private nextGoal(n: Npc) {
    const g = n.goals.shift();
    if (!g) return this.toCheckout(n);
    const ok = this.goTo(n, g.x, g.z, () => {
      n.state = 'browse';
      n.face = g.face;
      n.timer = rand(2.5, 6);
      this.setAnim(n, Math.random() < 0.6 ? 'work' : 'idle');
      // Put the product in the basket/trolley a moment into browsing.
      if (n.carrier && g.pi >= 0) {
        const from = new THREE.Vector3(g.face[0], 1.1, g.face[1]);
        setTimeout(() => n.carrier?.add(g.pi, from), 1200);
        if (Math.random() < 0.4) setTimeout(() => n.carrier?.add(g.pi, from), 2000);
      }
    });
    if (!ok) this.nextGoal(n);
  }

  private toCheckout(n: Npc) {
    const lane = [...this.lanes].sort((a, b) => a.queue.length - b.queue.length)[0];
    if (!lane || lane.queue.length >= lane.slots.length) {
      // Tills are full: browse a little longer.
      return this.planVisit(n, 1);
    }
    lane.queue.push(n);
    n.lane = lane;
    n.state = 'queue';
    this.walkToSlot(n);
  }

  private walkToSlot(n: Npc) {
    const lane = n.lane!;
    const i = lane.queue.indexOf(n);
    const [x, z] = lane.slots[i];
    this.goTo(n, x, z, () => {
      n.state = i === 0 ? 'pay' : 'queue';
      n.face = lane.exit;
      n.timer = i === 0 ? rand(5, 8) : 0;
      this.setAnim(n, 'idle');
    });
    n.state = 'walk';
  }

  private leave(n: Npc) {
    const lane = n.lane!;
    lane.queue.shift();
    n.lane = null;
    lane.queue.forEach((q) => this.walkToSlot(q));
    n.carrier?.clear();
    this.goTo(n, lane.exit[0], lane.exit[1], () => {
      this.goTo(n, this.exitPt[0], this.exitPt[1], () => {
        n.state = 'away';
        n.root.visible = false;
        n.timer = rand(2, 7);
      });
      n.state = 'leave';
    });
    n.state = 'leave';
  }

  private respawn(n: Npc) {
    n.root.visible = true;
    this.place(n, this.entrance[0], this.entrance[1], Math.PI);
    this.planVisit(n);
  }

  /** Circles the player collides with. */
  colliders(): { x: number; z: number; r: number }[] {
    return this.npcs.filter((n) => n.root.visible).map((n) => ({ x: n.x, z: n.z, r: n.carryKind === 'trolley' ? 0.45 : 0.28 }));
  }

  update(dt: number, player: Pt, camera: THREE.Camera) {
    if (!this.ready) return;
    const camPos = camera.position;
    for (const n of this.npcs) {
      if (n.state === 'away') {
        n.timer -= dt;
        if (n.timer <= 0) this.respawn(n);
        continue;
      }
      this.think(n, dt, player);
      // Animate at full rate nearby, at a lower rate far away (cheaper on phones).
      const far = Math.hypot(n.x - camPos.x, n.z - camPos.z) > 14;
      n.mixer.update(far ? dt * (Math.random() < 0.5 ? 2 : 0) : dt);
      n.carrier?.update(dt);
      if (n.carryKind === 'basket' && n.hand && n.container) {
        // Basket hangs from the right hand but stays upright.
        n.root.updateMatrixWorld(true);
        const p = n.hand.getWorldPosition(new THREE.Vector3());
        n.root.worldToLocal(p);
        n.container.group.position.set(p.x, p.y - 0.33, p.z);
      }
    }
  }

  private think(n: Npc, dt: number, player: Pt) {
    switch (n.state) {
      case 'walk':
      case 'leave':
      case 'queue': {
        if (n.path.length && n.pathI < n.path.length) this.walk(n, dt, player);
        else this.faceTowards(n, dt);
        break;
      }
      case 'browse': {
        this.faceTowards(n, dt);
        n.timer -= dt;
        if (n.timer <= 0) {
          if (n.role === 'staff') {
            const sp = pick(this.spots);
            this.goTo(n, sp.x, sp.z, () => {
              n.state = 'browse';
              n.face = sp.face;
              n.timer = rand(6, 14);
              this.setAnim(n, 'work');
            });
          } else this.nextGoal(n);
        }
        break;
      }
      case 'pay': {
        this.faceTowards(n, dt);
        n.timer -= dt;
        const cashier = n.lane!.cashierNpc;
        if (cashier) this.setAnim(cashier, 'work');
        if (Math.random() < dt * 1.4) this.opts.onScan(n.lane!.cashier[0], n.lane!.cashier[1]);
        if (n.timer <= 0) {
          if (cashier) this.setAnim(cashier, 'idle');
          this.leave(n);
        }
        break;
      }
      default:
        this.faceTowards(n, dt);
    }
  }

  private walk(n: Npc, dt: number, player: Pt) {
    const [tx, tz] = n.path[n.pathI];
    const dx = tx - n.x;
    const dz = tz - n.z;
    const L = Math.hypot(dx, dz);
    // Give way to the player and to other people just ahead.
    const fx = Math.sin(n.yaw);
    const fz = Math.cos(n.yaw);
    const ahead = (px: number, pz: number, r: number) => {
      const ax = px - n.x;
      const az = pz - n.z;
      const d = Math.hypot(ax, az);
      return d < r && (ax * fx + az * fz) / (d || 1) > 0.55;
    };
    const blocked = ahead(player[0], player[1], 1.0) || this.npcs.some((o) => o !== n && o.root.visible && o.state !== 'away' && ahead(o.x, o.z, 0.75));
    if (blocked && n.blocked < 2.5) {
      n.blocked += dt;
      this.setAnim(n, 'idle');
      return;
    }
    n.blocked = blocked ? n.blocked : 0;
    this.setAnim(n, 'walk');
    n.actions.walk.timeScale = n.speed / 1.15;
    if (L < 0.08) {
      n.pathI++;
      if (n.pathI >= n.path.length) {
        n.path = [];
        const cb = n.onArrive;
        n.onArrive = null;
        if (n.state === 'walk' || n.state === 'leave' || n.state === 'queue') this.setAnim(n, 'idle');
        cb?.();
      }
      return;
    }
    const step = Math.min(L, n.speed * dt);
    n.x += (dx / L) * step;
    n.z += (dz / L) * step;
    const want = Math.atan2(dx, dz);
    n.yaw += wrapAngle(want - n.yaw) * Math.min(1, dt * 8);
    n.root.position.set(n.x, 0, n.z);
    n.root.rotation.y = n.yaw;
  }

  private faceTowards(n: Npc, dt: number) {
    if (!n.face) return;
    const want = this.yawTo(n.x, n.z, n.face);
    n.yaw += wrapAngle(want - n.yaw) * Math.min(1, dt * 5);
    n.root.rotation.y = n.yaw;
  }

  get count() {
    return this.npcs.length;
  }
}

function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
