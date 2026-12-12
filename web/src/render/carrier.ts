import * as THREE from 'three/webgpu';
import { HAVAS_HEX, LOGO_ASPECT } from '../brand';

/** Inside of a container, in its local space: products are packed into this box. */
export interface Inner {
  w: number;
  d: number;
  h: number;
  /** Local Y of the container's floor. */
  y: number;
  /** Fill from the +Z end (1) or the −Z end (−1): the end away from the shopper, so items stay in sight. */
  fillFrom: 1 | -1;
}

export interface ContainerModel {
  group: THREE.Group;
  inner: Inner;
}

function slotTexture(): THREE.CanvasTexture {
  // Basket wall: plastic with rounded slots (alpha cut-outs).
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'destination-out';
  for (let y = 0; y < 2; y++)
    for (let x = 0; x < 4; x++) {
      g.beginPath();
      g.roundRect(8 + x * 30, 14 + y * 56, 22, 42, 8);
      g.fill();
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function wireTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#fff';
  g.lineWidth = 4;
  for (let k = 0; k <= 64; k += 16) {
    g.beginPath();
    g.moveTo(k, 0);
    g.lineTo(k, 64);
    g.moveTo(0, k);
    g.lineTo(64, k);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

let mats: { plastic: THREE.Material; handle: THREE.Material; wire: THREE.Material; steel: THREE.Material; rubber: THREE.Material } | null = null;
function materials() {
  mats ??= {
    plastic: new THREE.MeshStandardMaterial({ color: HAVAS_HEX.orange, roughness: 0.45, map: slotTexture(), alphaTest: 0.5, side: THREE.DoubleSide }),
    handle: new THREE.MeshStandardMaterial({ color: HAVAS_HEX.green, roughness: 0.5 }),
    wire: new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.3, metalness: 0.85, map: wireTexture(), alphaTest: 0.5, side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ color: 0xcfd5da, roughness: 0.3, metalness: 0.85 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.9 }),
  };
  return mats;
}

function panel(w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, ry = 0, rx = 0, rep: [number, number] = [1, 1]) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rep[0], uv.getY(i) * rep[1]);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0, 'YXZ');
  return m;
}

/** Hand basket in Havas orange with green handles. Origin: centre of the floor. */
export function buildBasket(): ContainerModel {
  const { plastic, handle } = materials();
  const W = 0.42;
  const D = 0.3;
  const H = 0.22;
  const group = new THREE.Group();
  group.add(
    panel(W, H, plastic, 0, H / 2, D / 2, 0, 0, [2, 1]),
    panel(W, H, plastic, 0, H / 2, -D / 2, Math.PI, 0, [2, 1]),
    panel(D, H, plastic, W / 2, H / 2, 0, Math.PI / 2, 0, [1.5, 1]),
    panel(D, H, plastic, -W / 2, H / 2, 0, -Math.PI / 2, 0, [1.5, 1]),
  );
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.01, D), new THREE.MeshStandardMaterial({ color: HAVAS_HEX.orange, roughness: 0.5 }));
  floor.position.y = 0.005;
  const bar = (w: number, d: number, x: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), handle);
    m.position.set(x, H, z);
    group.add(m);
  };
  bar(W + 0.02, 0.02, 0, D / 2);
  bar(W + 0.02, 0.02, 0, -D / 2);
  bar(0.02, D, W / 2, 0);
  bar(0.02, D, -W / 2, 0);
  for (const s of [-1, 1]) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.009, 6, 18, Math.PI), handle);
    arc.position.set(0, H, s * 0.07);
    arc.rotation.y = 0;
    arc.rotation.x = s * 0.35;
    group.add(arc);
  }
  group.add(floor);
  return { group, inner: { w: W - 0.02, d: D - 0.02, h: H, y: 0.012, fillFrom: -1 } };
}

/** Shopping trolley: wire basket, steel frame, green handle, logo plate. Origin: floor under its centre. */
export function buildTrolley(logo?: HTMLImageElement): ContainerModel {
  const { wire, steel, handle, rubber } = materials();
  const group = new THREE.Group();
  const W = 0.54;
  const D = 0.82;
  const H = 0.42;
  const Y = 0.48;
  const basket = new THREE.Group();
  basket.position.y = Y;
  basket.add(
    panel(W, H, wire, 0, H / 2, D / 2, 0, 0, [W / 0.05, H / 0.05]),
    panel(W, H, wire, 0, H / 2, -D / 2, Math.PI, 0, [W / 0.05, H / 0.05]),
    panel(D, H, wire, W / 2, H / 2, 0, Math.PI / 2, 0, [D / 0.05, H / 0.05]),
    panel(D, H, wire, -W / 2, H / 2, 0, -Math.PI / 2, 0, [D / 0.05, H / 0.05]),
    panel(W, D, wire, 0, 0.005, 0, 0, -Math.PI / 2, [W / 0.05, D / 0.05]),
  );
  group.add(basket);
  const tube = (len: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z', mat = steel, r = 0.012) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
    m.position.set(x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    group.add(m);
  };
  // Top rim, legs, base rails.
  tube(W, 0, Y + H, D / 2, 'x');
  tube(W, 0, Y + H, -D / 2, 'x');
  tube(D, W / 2, Y + H, 0, 'z');
  tube(D, -W / 2, Y + H, 0, 'z');
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) tube(Y - 0.08, sx * (W / 2 - 0.03), 0.08 + (Y - 0.08) / 2, sz * (D / 2 - 0.05), 'y');
  tube(D, -W / 2 + 0.03, 0.12, 0, 'z');
  tube(D, W / 2 - 0.03, 0.12, 0, 'z');
  // Handle at the back (−Z: the shopper pushes towards +Z... the player stands behind it).
  tube(0.2, W / 2, Y + H + 0.09, -D / 2 - 0.06, 'y');
  tube(0.2, -W / 2, Y + H + 0.09, -D / 2 - 0.06, 'y');
  tube(W + 0.04, 0, Y + H + 0.19, -D / 2 - 0.06, 'x', handle, 0.02);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12), rubber);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx * (W / 2 - 0.03), 0.05, sz * (D / 2 - 0.05));
      group.add(wheel);
    }
  if (logo) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#356C2D';
    g.fillRect(0, 0, 256, 128);
    g.drawImage(logo, 128 - 50 * LOGO_ASPECT, 4, 120 * LOGO_ASPECT, 120);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }));
    plate.position.set(0, Y + H + 0.05, -D / 2 - 0.065);
    plate.rotation.y = Math.PI;
    group.add(plate);
  }
  return { group, inner: { w: W - 0.04, d: D - 0.04, h: H, y: Y + 0.01, fillFrom: 1 } };
}

interface Packed {
  pi: number;
  mesh: THREE.Mesh;
  dims: [number, number, number];
}

interface Flight {
  item: Packed;
  from: THREE.Vector3;
  t: number;
}

/**
 * What the shopper carries: a basket (held in view) or a trolley (pushed ahead).
 * Taken products fly from the shelf into it and are packed in rows and layers.
 */
export class Carrier {
  readonly items: Packed[] = [];
  private flights: Flight[] = [];
  private model: ContainerModel;
  private readonly tmp = new THREE.Vector3();

  constructor(
    private readonly scene: THREE.Scene,
    model: ContainerModel,
    private readonly productMesh: (pi: number) => { geometry: THREE.BufferGeometry; material: THREE.Material; dims: [number, number, number] },
  ) {
    this.model = model;
  }

  get group() {
    return this.model.group;
  }

  /** Swap container (basket ↔ trolley); contents move over. */
  setModel(model: ContainerModel) {
    for (const it of this.items) this.model.group.remove(it.mesh);
    this.model = model;
    this.layout();
  }

  add(pi: number, fromWorld: THREE.Vector3) {
    const { geometry, material, dims } = this.productMesh(pi);
    const mesh = new THREE.Mesh(geometry, material);
    const item = { pi, mesh, dims };
    this.items.push(item);
    mesh.position.copy(fromWorld);
    this.scene.add(mesh);
    this.flights.push({ item, from: fromWorld.clone(), t: 0 });
    this.layout();
  }

  /** Removes the most recently added item of a product; returns its world position (for the fly-back). */
  remove(pi: number): THREE.Vector3 | null {
    for (let k = this.items.length - 1; k >= 0; k--) {
      if (this.items[k].pi !== pi) continue;
      const [it] = this.items.splice(k, 1);
      const p = it.mesh.getWorldPosition(new THREE.Vector3());
      it.mesh.removeFromParent();
      this.flights = this.flights.filter((f) => f.item !== it);
      this.layout();
      return p;
    }
    return null;
  }

  clear() {
    for (const it of this.items) it.mesh.removeFromParent();
    this.items.length = 0;
    this.flights.length = 0;
  }

  update(dt: number) {
    if (!this.flights.length) return;
    this.model.group.updateMatrixWorld(true);
    for (const f of this.flights) {
      f.t = Math.min(1, f.t + dt / 0.45);
      const slot = f.item.mesh.userData.slot as THREE.Vector3 | undefined;
      if (!slot) continue;
      const to = this.model.group.localToWorld(this.tmp.copy(slot));
      const e = 1 - (1 - f.t) ** 3;
      f.item.mesh.position.lerpVectors(f.from, to, e);
      f.item.mesh.position.y += Math.sin(Math.PI * f.t) * 0.25;
      f.item.mesh.rotation.y = (1 - e) * 2.5;
      if (f.t >= 1) this.settle(f.item);
    }
    this.flights = this.flights.filter((f) => f.t < 1);
  }

  private settle(it: Packed) {
    const slot = it.mesh.userData.slot as THREE.Vector3 | undefined;
    if (!slot) {
      it.mesh.removeFromParent();
      return;
    }
    this.model.group.add(it.mesh);
    it.mesh.position.copy(slot);
    // Lying items: the pack's height axis turns to +X.
    it.mesh.rotation.set(0, 0, it.mesh.userData.lie ? -Math.PI / 2 : 0);
  }

  /** Shelf-packing: rows along X, rows stack along Z, then layers upward. Items that do not fit stay listed only. */
  private layout() {
    const { w, d, h, y, fillFrom } = this.model.inner;
    let x = -w / 2;
    let z = -d / 2;
    let layerY = y;
    let rowD = 0;
    let layerH = 0;
    for (const it of this.items) {
      let [iw, ih, id] = it.dims;
      // Tall bottles and boxes lie down so they fit under the rim.
      const lie = ih > iw && ih > id && ih > h * 0.9;
      if (lie) [iw, ih, id] = [it.dims[1], it.dims[0], it.dims[2]];
      if (x + iw > w / 2) {
        x = -w / 2;
        z += rowD + 0.005;
        rowD = 0;
      }
      if (z + id > d / 2) {
        z = -d / 2;
        x = -w / 2;
        layerY += layerH + 0.004;
        layerH = 0;
        rowD = 0;
      }
      const fits = layerY + ih < y + h * 1.5;
      // Mesh origin is the pack's bottom centre; lying, that bottom faces −X and the centre sits at mid-height.
      const zc = (z + id / 2) * -fillFrom;
      const slot = !fits ? undefined : lie ? new THREE.Vector3(x, layerY + ih / 2, zc) : new THREE.Vector3(x + iw / 2, layerY, zc);
      it.mesh.userData.slot = slot;
      it.mesh.userData.lie = lie;
      x += iw + 0.005;
      rowD = Math.max(rowD, id);
      layerH = Math.max(layerH, ih);
      const flying = this.flights.some((f) => f.item === it);
      if (!flying) this.settle(it);
    }
  }
}
