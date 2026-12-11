import * as THREE from 'three/webgpu';
import { SPEC, rotRad } from '../core/fixtures';
import { loc } from '../core/i18n';
import type { Catalog, Fixture, Layout } from '../core/types';
import { BRAND } from './fixtures';

function floorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const tones = ['#e9e4da', '#e4dfd4', '#ece7de', '#e6e1d6'];
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      g.fillStyle = tones[j * 2 + i];
      g.fillRect(i * 256, j * 256, 256, 256);
      // faint marble-ish noise
      for (let k = 0; k < 400; k++) {
        g.fillStyle = `rgba(120,110,95,${Math.random() * 0.05})`;
        g.fillRect(i * 256 + Math.random() * 256, j * 256 + Math.random() * 256, 3, 3);
      }
    }
  g.strokeStyle = '#c9c1b3';
  g.lineWidth = 4;
  for (let k = 0; k <= 2; k++) {
    g.beginPath();
    g.moveTo(k * 256, 0);
    g.lineTo(k * 256, 512);
    g.moveTo(0, k * 256);
    g.lineTo(512, k * 256);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A hanging department sign whose text follows the UI language. */
class Sign {
  readonly canvas = document.createElement('canvas');
  readonly tex: THREE.CanvasTexture;
  constructor(private text: () => string, private color: string) {
    this.canvas.width = 512;
    this.canvas.height = 128;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.draw();
  }
  draw() {
    const g = this.canvas.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = this.color;
    g.fillRect(0, 0, 24, 128);
    g.fillStyle = '#1d2a22';
    g.font = '700 56px Rubik, "Segoe UI", system-ui, sans-serif';
    g.textBaseline = 'middle';
    g.fillText(this.text(), 48, 66, 440);
    this.tex.needsUpdate = true;
  }
}

export interface Hall {
  group: THREE.Group;
  relabel(): void;
}

export function buildHall(layout: Layout, catalog: Catalog): Hall {
  const { x0, x1, z0, z1, height } = layout.hall;
  const W = x1 - x0;
  const D = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const group = new THREE.Group();

  const tex = floorTexture();
  tex.repeat.set(W / 1.2, D / 1.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28, metalness: 0 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, 0, cz);
  floor.name = 'floor';
  group.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0xeceae6, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(cx, height, cz);
  group.add(ceil);

  // Walls, with a gap for the entrance in the front wall (z = z1).
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf3efe7, roughness: 0.9 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: BRAND.green, roughness: 0.6 });
  const wall = (w: number, x: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, height, 0.12), wallMat);
    m.position.set(x, height / 2, z);
    m.rotation.y = ry;
    group.add(m);
    const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, 0.14), stripeMat);
    s.position.set(x, 2.55, z);
    s.rotation.y = ry;
    group.add(s);
  };
  const e = layout.entrance;
  wall(W, cx, z0 - 0.06, 0);
  wall(D, x0 - 0.06, cz, Math.PI / 2);
  wall(D, x1 + 0.06, cz, Math.PI / 2);
  wall(e.x0 - x0, (x0 + e.x0) / 2, z1 + 0.06, 0);
  wall(x1 - e.x1, (e.x1 + x1) / 2, z1 + 0.06, 0);
  // Glass doors.
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(e.x1 - e.x0, 2.6, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xcfe9ff, roughness: 0.05, transparent: true, opacity: 0.25 }),
  );
  door.position.set((e.x0 + e.x1) / 2, 1.3, z1 + 0.06);
  group.add(door);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(e.x1 - e.x0, height - 2.6, 0.12), wallMat);
  lintel.position.set((e.x0 + e.x1) / 2, 2.6 + (height - 2.6) / 2, z1 + 0.06);
  group.add(lintel);

  // Ceiling light panels: emissive quads (lighting itself is hemisphere + environment).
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

  // Store name on the back wall.
  group.add(brandBoard(cx, z0 + 0.01));

  // Department signs: above gondolas (facing both aisle ends) and on walls above wall units.
  const signs: Sign[] = [];
  const signGeo = new THREE.PlaneGeometry(1.8, 0.45);
  for (const f of layout.fixtures) {
    if (!f.cats?.length) continue;
    const color = catalog.cats[f.cats[0]]?.color ?? '#138a43';
    const sign = new Sign(() => f.cats!.map((c) => loc(catalog.cats[c].name)).join(' · '), color);
    signs.push(sign);
    const mat = new THREE.MeshBasicMaterial({ map: sign.tex, side: THREE.DoubleSide });
    placeSign(group, f, new THREE.Mesh(signGeo, mat));
  }

  return { group, relabel: () => signs.forEach((s) => s.draw()) };
}

function placeSign(group: THREE.Group, f: Fixture, mesh: THREE.Mesh) {
  const sp = SPEC[f.type];
  if (f.type === 'gondola') {
    // Hangs over the end of the gondola nearest the entrance, readable from the front aisle.
    const half = f.w / 2;
    const dz = f.rot === 90 || f.rot === 270 ? half : 0;
    const dx = f.rot === 0 || f.rot === 180 ? half : 0;
    mesh.position.set(f.x + dx, 2.75, f.z + dz);
    group.add(mesh);
    return;
  }
  // Wall units and islands: above the unit, facing its front.
  const a = rotRad(f);
  mesh.rotation.y = a;
  const off = f.type === 'freezer' || f.type === 'produce' ? 0 : -sp.d / 2 + 0.05;
  mesh.position.set(f.x + Math.sin(a) * off, f.type === 'freezer' || f.type === 'produce' ? 2.4 : 2.62, f.z + Math.cos(a) * off);
  if (f.type === 'freezer' || f.type === 'produce') {
    // Islands get a sign readable from the front aisle (towards +Z).
    mesh.rotation.y = 0;
  }
  group.add(mesh);
}

function brandBoard(x: number, z: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#138a43';
  g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#ffc928';
  g.beginPath();
  g.arc(128, 128, 84, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#138a43';
  g.font = '900 110px Rubik, "Segoe UI", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('H', 128, 134);
  g.fillStyle = '#ffffff';
  g.textAlign = 'left';
  g.font = '900 120px Rubik, "Segoe UI", system-ui, sans-serif';
  g.fillText('HAVAS 3D', 250, 112);
  g.font = '500 38px Rubik, "Segoe UI", system-ui, sans-serif';
  g.fillText('norasmiy demo · неофициальное демо', 254, 200);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshBasicMaterial({ map: t }));
  mesh.position.set(x, 3.4, z);
  return mesh;
}
