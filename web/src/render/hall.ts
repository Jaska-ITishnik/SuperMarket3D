import * as THREE from 'three/webgpu';
import { FONT, HAVAS, HAVAS_HEX, LOGO_ASPECT } from '../brand';
import { SPEC, rotRad } from '../core/fixtures';
import { loc } from '../core/i18n';
import type { Catalog, Fixture, Layout } from '../core/types';

function canvasTex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function floorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const tones = ['#e7e6e1', '#e2e1dc', '#eae9e4', '#e4e3de'];
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      g.fillStyle = tones[j * 2 + i];
      g.fillRect(i * 256, j * 256, 256, 256);
      for (let k = 0; k < 500; k++) {
        g.fillStyle = `rgba(90,90,80,${Math.random() * 0.05})`;
        g.fillRect(i * 256 + Math.random() * 256, j * 256 + Math.random() * 256, 2 + Math.random() * 3, 2 + Math.random() * 3);
      }
    }
  g.strokeStyle = '#c4c3bc';
  g.lineWidth = 3;
  for (let k = 0; k <= 2; k++) {
    g.beginPath();
    g.moveTo(k * 256, 0);
    g.lineTo(k * 256, 512);
    g.moveTo(0, k * 256);
    g.lineTo(512, k * 256);
    g.stroke();
  }
  const t = canvasTex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Green board with the official logo and "HAVAS" wordmark, used on walls and over the doors. */
function logoBoard(logo: HTMLImageElement, w: number, h: number, subtitle = ''): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  const H = 256;
  c.width = Math.round((H * w) / h);
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = HAVAS.green;
  g.fillRect(0, 0, c.width, H);
  g.fillStyle = HAVAS.orange;
  g.fillRect(0, H - 18, c.width, 10);
  g.fillStyle = HAVAS.yellow;
  g.fillRect(0, H - 8, c.width, 8);
  const lh = H * 0.8;
  const lw = lh * LOGO_ASPECT;
  const totalW = lw + 30 + Math.min(c.width * 0.6, 520);
  let x = Math.max(16, (c.width - totalW) / 2);
  g.drawImage(logo, x, (H - 18 - lh) / 2, lw, lh);
  x += lw + 30;
  g.fillStyle = '#ffffff';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(H * 0.42)}px ${FONT}`;
  g.fillText('HAVAS', x, subtitle ? H * 0.38 : H * 0.47, c.width - x - 16);
  if (subtitle) {
    g.fillStyle = HAVAS.yellow;
    g.font = `700 ${Math.round(H * 0.15)}px ${FONT}`;
    g.fillText(subtitle, x + 4, H * 0.72, c.width - x - 20);
  }
  return canvasTex(c);
}

/** A hanging department sign whose text follows the UI language: Havas green with yellow text. */
class Sign {
  readonly canvas = document.createElement('canvas');
  readonly tex: THREE.CanvasTexture;
  constructor(
    private text: () => string,
    private color: string,
  ) {
    this.canvas.width = 512;
    this.canvas.height = 128;
    this.tex = canvasTex(this.canvas);
    this.draw();
  }
  draw() {
    const g = this.canvas.getContext('2d')!;
    g.fillStyle = HAVAS.green;
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = HAVAS.yellow;
    g.fillRect(0, 118, 512, 10);
    g.fillStyle = this.color;
    g.beginPath();
    g.arc(52, 60, 22, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 4;
    g.stroke();
    g.fillStyle = HAVAS.yellow;
    g.font = `800 50px ${FONT}`;
    g.textBaseline = 'middle';
    g.fillText(this.text(), 92, 62, 400);
    this.tex.needsUpdate = true;
  }
}

/** Numbered checkout lamp: logo + till number. */
function checkoutLamp(logo: HTMLImageElement, n: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = HAVAS.green;
  g.fillRect(0, 0, 256, 128);
  g.drawImage(logo, 14, 12, 104 * LOGO_ASPECT, 104);
  g.fillStyle = HAVAS.yellow;
  g.font = `900 92px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), 180, 70);
  return canvasTex(c);
}

export interface Hall {
  group: THREE.Group;
  relabel(): void;
}

export function buildHall(layout: Layout, catalog: Catalog, logo: HTMLImageElement): Hall {
  const { x0, x1, z0, z1, height } = layout.hall;
  const W = x1 - x0;
  const D = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const group = new THREE.Group();

  const tex = floorTexture();
  tex.repeat.set(W / 1.2, D / 1.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.22, metalness: 0 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, 0, cz);
  floor.name = 'floor';
  group.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0xf0f0ee, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(cx, height, cz);
  group.add(ceil);

  // Walls with a Havas band: green, thin orange line, yellow line; skirting in green.
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.9 });
  const green = new THREE.MeshStandardMaterial({ color: HAVAS_HEX.green, roughness: 0.6 });
  const orange = new THREE.MeshStandardMaterial({ color: HAVAS_HEX.orange, roughness: 0.6 });
  const yellow = new THREE.MeshStandardMaterial({ color: HAVAS_HEX.yellow, roughness: 0.6 });
  const wall = (w: number, x: number, z: number, ry: number) => {
    const add = (mat: THREE.Material, hh: number, y: number, depth: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, depth), mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      group.add(m);
    };
    add(wallMat, height, height / 2, 0.12);
    add(green, 0.55, 3.2, 0.14);
    add(orange, 0.06, 2.895, 0.14);
    add(yellow, 0.05, 2.84, 0.14);
    add(green, 0.12, 0.06, 0.14);
  };
  const e = layout.entrance;
  wall(W, cx, z0 - 0.06, 0);
  wall(D, x0 - 0.06, cz, Math.PI / 2);
  wall(D, x1 + 0.06, cz, Math.PI / 2);
  wall(e.x0 - x0, (x0 + e.x0) / 2, z1 + 0.06, 0);
  wall(x1 - e.x1, (e.x1 + x1) / 2, z1 + 0.06, 0);
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(e.x1 - e.x0, 2.6, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xcfe9ff, roughness: 0.05, transparent: true, opacity: 0.22 }),
  );
  door.position.set((e.x0 + e.x1) / 2, 1.3, z1 + 0.06);
  group.add(door);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(e.x1 - e.x0, height - 2.6, 0.12), green);
  lintel.position.set((e.x0 + e.x1) / 2, 2.6 + (height - 2.6) / 2, z1 + 0.06);
  group.add(lintel);

  // Ceiling light panels.
  const panelGeo = new THREE.PlaneGeometry(1.4, 0.5);
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.2 });
  const nx = Math.floor(W / 3.5);
  const nz = Math.floor(D / 3);
  const panels = new THREE.InstancedMesh(panelGeo, panelMat, nx * nz);
  const m = new THREE.Matrix4();
  const rot = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  let k = 0;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      m.copy(rot).setPosition(x0 + (i + 0.5) * (W / nx), height - 0.01, z0 + (j + 0.5) * (D / nz));
      panels.setMatrixAt(k++, m);
    }
  group.add(panels);

  // Logo boards: back wall (seen from the entrance) and above the doors (inside).
  const board = (w: number, h: number, x: number, y: number, z: number, ry: number, sub = '') => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: logoBoard(logo, w, h, sub) }));
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    group.add(mesh);
  };
  board(5, 1.1, cx, 3.35, z0 + 0.15, 0, 'supermarket');
  board(e.x1 - e.x0, 0.9, (e.x0 + e.x1) / 2, 3.25, z1 - 0.05, Math.PI);

  // Department signs.
  const signs: Sign[] = [];
  const signGeo = new THREE.PlaneGeometry(1.8, 0.45);
  for (const f of layout.fixtures) {
    if (!f.cats?.length) continue;
    const color = catalog.cats[f.cats[0]]?.color ?? HAVAS.green;
    const sign = new Sign(() => f.cats!.map((c) => loc(catalog.cats[c].name)).join(' · '), color);
    signs.push(sign);
    placeSign(group, f, new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({ map: sign.tex, side: THREE.DoubleSide })));
  }

  // Checkout lamps with the logo and till number.
  let n = 0;
  for (const f of layout.fixtures) {
    if (f.type !== 'checkout') continue;
    n++;
    const sp = SPEC.checkout;
    const a = rotRad(f);
    const lx = -f.w / 2 + 0.1;
    const lz = -sp.d / 2 + 0.05;
    const wx = f.x + lx * Math.cos(a) + lz * Math.sin(a);
    const wz = f.z - lx * Math.sin(a) + lz * Math.cos(a);
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.25, 0.06),
      new THREE.MeshBasicMaterial({ map: checkoutLamp(logo, n) }),
    );
    lamp.position.set(wx, sp.h + 1.42, wz);
    lamp.rotation.y = a + Math.PI / 2;
    group.add(lamp);
  }

  return { group, relabel: () => signs.forEach((s) => s.draw()) };
}

function placeSign(group: THREE.Group, f: Fixture, mesh: THREE.Mesh) {
  const sp = SPEC[f.type];
  if (f.type === 'gondola') {
    const half = f.w / 2;
    const dz = f.rot === 90 || f.rot === 270 ? half : 0;
    const dx = f.rot === 0 || f.rot === 180 ? half : 0;
    mesh.position.set(f.x + dx, 2.55, f.z + dz);
    group.add(mesh);
    return;
  }
  const island = f.type === 'freezer' || f.type === 'produce';
  const a = rotRad(f);
  const off = island ? 0 : -sp.d / 2 + 0.05;
  mesh.rotation.y = island ? 0 : a;
  mesh.position.set(f.x + Math.sin(a) * off, island ? 2.3 : 2.45, f.z + Math.cos(a) * off);
  group.add(mesh);
}
