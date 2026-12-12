import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HAVAS_HEX } from '../brand';
import { SPEC, rotRad } from '../core/fixtures';
import type { Fixture } from '../core/types';

export const BRAND = HAVAS_HEX;

/** Fixture green as seen in the store (brighter than the logo green). */
export const FIXTURE_GREEN = 0x3fae3a;

type MatKey =
  | 'metal' | 'metalDark' | 'white' | 'green' | 'yellow' | 'wood' | 'woodDark' | 'glow' | 'fridgeIn'
  | 'glass' | 'chrome' | 'belt' | 'black' | 'perforated' | 'pallet' | 'wire' | 'greyPanel';

function perforatedTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e6e8ea';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#9da3a8';
  for (let y = 4; y < 64; y += 8) for (let x = 4; x < 64; x += 8) g.fillRect(x, y, 2.5, 2.5);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(30, 30);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function wireTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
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
  t.repeat.set(12, 12);
  return t;
}

function slatTexture(): THREE.CanvasTexture {
  // Pine slats of the bread racks.
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#dcbc8c';
  g.fillRect(0, 0, 128, 64);
  for (let x = 0; x < 128; x += 16) {
    g.fillStyle = 'rgba(120,80,40,0.25)';
    g.fillRect(x, 0, 3, 64);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(x + 4, 0, 2, 64);
  }
  for (let k = 0; k < 40; k++) {
    g.fillStyle = `rgba(140,90,40,${Math.random() * 0.15})`;
    g.fillRect(Math.random() * 128, Math.random() * 64, 1 + Math.random() * 3, 8 + Math.random() * 20);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 4);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function materials(): Record<MatKey, THREE.Material> {
  const s = (color: number, roughness: number, metalness = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  return {
    metal: s(0xdfe2e4, 0.45, 0.25),
    metalDark: s(0x9aa1a7, 0.5, 0.4),
    white: s(0xf4f5f5, 0.55),
    green: s(FIXTURE_GREEN, 0.45),
    yellow: s(0xf5d800, 0.5),
    wood: s(0xffffff, 0.75, 0, { map: slatTexture() }),
    woodDark: s(0xc9a46e, 0.8),
    glow: s(0xffffff, 1, 0, { emissive: 0xffffff, emissiveIntensity: 1.8 }),
    fridgeIn: s(0xf2f6f8, 0.6, 0, { emissive: 0xdde8ee, emissiveIntensity: 0.35 }),
    glass: s(0xd8eef8, 0.05, 0, { transparent: true, opacity: 0.16, depthWrite: false }),
    chrome: s(0xd9dcdf, 0.3, 0.45),
    belt: s(0x1e1f21, 0.85),
    black: s(0x17181a, 0.5),
    perforated: s(0xffffff, 0.7, 0.1, { map: perforatedTexture() }),
    pallet: s(0xc8a26a, 0.85),
    wire: s(0xf4f5f5, 0.35, 0.3, { map: wireTexture(), alphaTest: 0.5, side: THREE.DoubleSide, transparent: false }),
    greyPanel: s(0xc8ccce, 0.7),
  };
}

/** Collects boxes and tubes per material in world space, then merges them: a few draw calls for the whole store. */
class Builder {
  private parts = new Map<MatKey, THREE.BufferGeometry[]>();
  private m = new THREE.Matrix4();

  at(f: Fixture) {
    this.m.makeRotationY(rotRad(f)).setPosition(f.x, 0, f.z);
    return this;
  }

  private push(mat: MatKey, g: THREE.BufferGeometry) {
    g.applyMatrix4(this.m);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    // Non-indexed everywhere so geometries of any origin merge.
    this.parts.get(mat)!.push(g.index ? g.toNonIndexed() : g);
  }

  box(mat: MatKey, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    g.translate(x, y + h / 2, z);
    this.push(mat, g);
  }

  /** Thin plane facing +Z (or rotated about Y). */
  plane(mat: MatKey, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    this.push(mat, g);
  }

  tube(mat: MatKey, len: number, r: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z') {
    const g = new THREE.CylinderGeometry(r, r, len, 8);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    this.push(mat, g);
  }

  build(): THREE.Group {
    const mats = materials();
    const group = new THREE.Group();
    for (const [k, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mats[k]);
      mesh.name = `fixtures-${k}`;
      if (k === 'glass') mesh.renderOrder = 5;
      group.add(mesh);
      list.forEach((g) => g.dispose());
    }
    return group;
  }
}

/** Metal shelving: plinth, back panel, uprights, shelves with a yellow price rail on each. */
function shelving(b: Builder, f: Fixture, double: boolean, endMat: MatKey = 'metal') {
  const sp = SPEC[f.type];
  const { d, h } = sp;
  const w = f.w;
  const backZ = double ? 0 : -d / 2 + 0.03;
  b.box('metalDark', w, 0.12, d - 0.06, 0, 0, double ? 0 : 0.0);
  b.box('perforated', w, h - 0.12, 0.03, 0, 0.12, backZ);
  for (const x of [-w / 2, w / 2]) b.box(endMat, 0.03, h, d, x, 0, 0);
  // Uprights every bay.
  const bays = Math.max(1, Math.round(w / sp.bay));
  for (let i = 1; i < bays; i++) b.box('metal', 0.03, h, 0.04, -w / 2 + (i * w) / bays, 0, backZ);
  for (const side of double ? [1, -1] : [1]) {
    for (const zn of sp.zones) {
      if (zn.bin) continue;
      const depth = zn.depth + 0.02;
      const cz = side * (zn.front - depth / 2 + 0.01);
      b.box('metal', w - 0.04, 0.025, depth, 0, zn.y - 0.025, cz);
      b.box('yellow', w - 0.04, 0.038, 0.01, 0, zn.y - 0.058, side * (zn.front + 0.012));
    }
  }
}

export function buildFixtures(fixtures: Fixture[]): THREE.Group {
  const b = new Builder();
  for (const f of fixtures) {
    const sp = SPEC[f.type];
    const { d, h } = sp;
    const w = f.w;
    b.at(f);
    switch (f.type) {
      case 'gondola':
        shelving(b, f, true, 'metal');
        // Grey end panels with a thin green edge, as on the store's gondolas.
        for (const x of [-w / 2 - 0.016, w / 2 + 0.016]) {
          b.box('metal', 0.012, h - 0.12, d - 0.06, x, 0.12, 0);
          b.box('green', 0.014, 0.05, d, x, h - 0.05, 0);
        }
        break;
      case 'wallShelf':
        shelving(b, f, false, 'green');
        break;
      case 'impulse':
        shelving(b, f, false, 'metal');
        break;
      case 'bakery': {
        // Pine frame, slatted back and shelves.
        b.box('wood', w, h, 0.03, 0, 0, -d / 2 + 0.02);
        for (const x of [-w / 2, w / 2]) b.box('woodDark', 0.04, h, d, x, 0, 0);
        const bays = Math.round(w / sp.bay);
        for (let i = 1; i < bays; i++) b.box('woodDark', 0.03, h, d - 0.04, -w / 2 + (i * w) / bays, 0, 0);
        b.box('woodDark', w, 0.25, d, 0, 0, 0);
        for (const zn of sp.zones) {
          b.box('wood', w - 0.06, 0.02, zn.depth + 0.04, 0, zn.y - 0.02, zn.front - zn.depth / 2);
          b.box('woodDark', w - 0.06, 0.06, 0.015, 0, zn.y - 0.02, zn.front + 0.02);
          b.box('yellow', w - 0.08, 0.035, 0.008, 0, zn.y - 0.06, zn.front + 0.03);
        }
        b.box('woodDark', w, 0.04, d, 0, h - 0.04, 0);
        break;
      }
      case 'glassFridge': {
        // White cabinet, lit inside, glass doors with white frames and vertical handles.
        b.box('white', w, 0.14, d, 0, 0, 0);
        b.box('white', w, 0.22, d, 0, h - 0.22, 0);
        b.box('fridgeIn', w - 0.04, h - 0.36, 0.03, 0, 0.14, -d / 2 + 0.03);
        for (const x of [-w / 2, w / 2]) b.box('white', 0.04, h, d, x, 0, 0);
        for (const zn of sp.zones) {
          b.box('chrome', w - 0.06, 0.015, zn.depth, 0, zn.y - 0.015, zn.front - zn.depth / 2);
          b.box('yellow', w - 0.08, 0.035, 0.008, 0, zn.y - 0.05, zn.front + 0.005);
        }
        const doors = Math.max(1, Math.round(w / sp.bay));
        const dw = w / doors;
        for (let i = 0; i < doors; i++) {
          const cx = -w / 2 + (i + 0.5) * dw;
          b.plane('glass', dw - 0.06, h - 0.4, cx, 0.14 + (h - 0.36) / 2, d / 2 - 0.005);
          b.box('white', 0.035, h - 0.36, 0.03, cx - dw / 2 + 0.018, 0.14, d / 2 - 0.02);
          b.box('chrome', 0.02, 0.6, 0.03, cx + dw / 2 - 0.08, 0.8, d / 2 + 0.02);
          b.box('glow', dw - 0.1, 0.025, 0.02, cx, h - 0.26, d / 2 - 0.06);
        }
        break;
      }
      case 'multideck': {
        // Open refrigerated case: perforated white back, green side panels, canopy light, air grille at the base.
        b.box('white', w, 0.38, d, 0, 0, 0);
        b.box('black', w - 0.02, 0.04, 0.02, 0, 0.3, d / 2 + 0.002);
        b.box('perforated', w, h - 0.38, 0.03, 0, 0.38, -d / 2 + 0.03);
        b.box('white', w, 0.14, d * 0.55, 0, h - 0.14, -d / 2 + (d * 0.55) / 2);
        b.box('glow', w - 0.06, 0.02, 0.03, 0, h - 0.16, -d / 2 + d * 0.5);
        for (const x of [-w / 2, w / 2]) b.box('green', 0.04, h, d, x, 0, 0);
        for (const zn of sp.zones) {
          b.box('white', w - 0.08, 0.02, zn.depth, 0, zn.y - 0.02, zn.front - zn.depth / 2);
          b.box('yellow', w - 0.08, 0.04, 0.01, 0, zn.y - 0.06, zn.front + 0.01);
        }
        break;
      }
      case 'produce': {
        // Stepped stand: green frame, metal steps, a price rail under each crate row.
        for (const x of [-w / 2, w / 2]) b.box('green', 0.05, h, d, x, 0, 0);
        b.box('green', w, 0.08, 0.05, 0, h - 0.08, -d / 2 + 0.03);
        b.box('metalDark', w, 0.45, d, 0, 0, 0);
        for (const zn of sp.zones) {
          b.box('metal', w - 0.1, 0.02, zn.depth + 0.06, 0, zn.y - 0.02, zn.front - zn.depth / 2);
          b.box('metal', w - 0.1, zn.y - 0.45 + 0.001, 0.02, 0, 0.45, zn.front - zn.depth - 0.02);
          b.box('yellow', w - 0.1, 0.04, 0.01, 0, zn.y + 0.05, zn.front + 0.02);
        }
        break;
      }
      case 'freezerCombo':
      case 'freezer': {
        const fd = f.type === 'freezer' ? d : 0.86;
        const fz = d / 2 - fd / 2;
        const fh = 0.85;
        // Chest: white body, steel rim, sloping glass lids, light inside.
        // Hollow chest: base, floor of the well, four insulated walls.
        b.box('metalDark', w, 0.08, fd, 0, 0, fz);
        b.box('white', w, 0.3, fd, 0, 0.08, fz);
        b.box('white', w, fh - 0.08, 0.07, 0, 0.08, fz + fd / 2 - 0.035);
        b.box('white', w, fh - 0.08, 0.07, 0, 0.08, fz - fd / 2 + 0.035);
        for (const x of [-w / 2 + 0.035, w / 2 - 0.035]) b.box('white', 0.07, fh - 0.08, fd, x, 0.08, fz);
        b.box('chrome', w + 0.02, 0.03, 0.05, 0, fh - 0.03, fz + fd / 2);
        b.box('chrome', w + 0.02, 0.03, 0.05, 0, fh - 0.03, fz - fd / 2);
        b.box('fridgeIn', w - 0.14, 0.01, fd - 0.14, 0, 0.38, fz);
        const lids = Math.max(1, Math.round(w / 1.0));
        for (let i = 0; i < lids; i++) {
          const cx = -w / 2 + (i + 0.5) * (w / lids);
          b.plane('glass', w / lids - 0.04, fd - 0.06, cx, fh + 0.01, fz, 0, -Math.PI / 2 + 0.05);
          b.box('chrome', 0.02, 0.02, fd - 0.06, cx - w / lids / 2 + 0.01, fh - 0.01, fz);
        }
        b.box('yellow', w, 0.045, 0.01, 0, fh - 0.11, fz + fd / 2 + 0.006);
        if (f.type === 'freezerCombo') shelving(b, { ...f, type: 'freezerCombo' }, false, 'metal');
        break;
      }
      case 'wireBin': {
        const hh = h;
        b.plane('wire', w, hh - 0.15, 0, 0.15 + (hh - 0.15) / 2, d / 2);
        b.plane('wire', w, hh - 0.15, 0, 0.15 + (hh - 0.15) / 2, -d / 2);
        b.plane('wire', d, hh - 0.15, w / 2, 0.15 + (hh - 0.15) / 2, 0, Math.PI / 2);
        b.plane('wire', d, hh - 0.15, -w / 2, 0.15 + (hh - 0.15) / 2, 0, Math.PI / 2);
        b.box('white', w, 0.03, d, 0, 0.18, 0);
        b.tube('chrome', w, 0.012, 0, hh, d / 2, 'x');
        b.tube('chrome', w, 0.012, 0, hh, -d / 2, 'x');
        b.tube('chrome', d, 0.012, w / 2, hh, 0, 'z');
        b.tube('chrome', d, 0.012, -w / 2, hh, 0, 'z');
        b.box('yellow', w * 0.5, 0.06, 0.01, 0, hh - 0.1, d / 2 + 0.01);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('black', 0.05, 0.12, 0.05, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05));
        break;
      }
      case 'melonCage': {
        b.plane('wire', w, h - 0.08, 0, h / 2, d / 2);
        b.plane('wire', w, h - 0.08, 0, h / 2, -d / 2);
        b.plane('wire', d, h - 0.08, w / 2, h / 2, 0, Math.PI / 2);
        b.plane('wire', d, h - 0.08, -w / 2, h / 2, 0, Math.PI / 2);
        b.box('pallet', w, 0.1, d, 0, 0, 0);
        b.tube('metalDark', w, 0.015, 0, h, d / 2, 'x');
        b.tube('metalDark', w, 0.015, 0, h, -d / 2, 'x');
        break;
      }
      case 'pallet': {
        // Euro pallet: deck boards and blocks.
        for (let i = 0; i < 5; i++) b.box('pallet', w, 0.022, 0.1, 0, 0.122, -d / 2 + 0.05 + (i * (d - 0.1)) / 4);
        for (const x of [-w / 2 + 0.05, 0, w / 2 - 0.05]) for (const z of [-d / 2 + 0.05, 0, d / 2 - 0.05]) b.box('pallet', 0.1, 0.1, 0.1, x, 0, z);
        break;
      }
      case 'checkout': {
        // Till: cabinet with a stainless top; belt on the entry side; POS screen, printer, scanner.
        b.box('greyPanel', w, 0.85, d, 0, 0, 0);
        b.box('chrome', w + 0.02, 0.03, d + 0.02, 0, 0.85, 0);
        b.box('belt', w * 0.55, 0.012, d * 0.62, -w * 0.18, 0.88, 0.06);
        b.box('chrome', w, 0.06, 0.04, 0, 0.88, d / 2 - 0.02);
        b.box('black', 0.12, 0.12, 0.1, w * 0.18, 0.88, -d * 0.18);
        b.box('metalDark', 0.32, 0.12, 0.26, w * 0.32, 0.88, -d * 0.25);
        b.box('metalDark', 0.04, 0.3, 0.04, w * 0.2, 0.88, -d * 0.36);
        b.box('black', 0.36, 0.25, 0.03, w * 0.2, 1.15, -d * 0.33, -0.25);
        b.box('glow', 0.32, 0.2, 0.002, w * 0.2, 1.175, -d * 0.31, -0.25);
        b.box('black', 0.08, 0.05, 0.12, w * 0.05, 0.88, -d * 0.1);
        // Divider bar between lanes.
        b.tube('chrome', w * 0.8, 0.015, 0, 1.0, d / 2 + 0.4, 'x');
        for (const x of [-w * 0.4, w * 0.4]) b.tube('chrome', 1.0, 0.015, x, 0.5, d / 2 + 0.4, 'y');
        break;
      }
      case 'scale':
        b.box('white', 0.5, 0.82, 0.4, 0, 0, 0);
        b.box('chrome', 0.42, 0.02, 0.32, 0, 0.92, 0.02);
        b.box('white', 0.42, 0.1, 0.34, 0, 0.82, 0.02);
        b.box('white', 0.3, 0.18, 0.06, 0, 0.92, -0.16);
        b.box('glow', 0.22, 0.06, 0.005, 0, 1.0, -0.128);
        break;
      case 'acUnit':
        b.box('white', w * 0.85, h, d, 0, 0, 0);
        for (let i = 0; i < 8; i++) b.box('metal', w * 0.7, 0.012, 0.01, 0, h - 0.45 + i * 0.04, d / 2 + 0.003);
        b.box('metalDark', w * 0.4, 0.06, 0.01, 0, 1.0, d / 2 + 0.003);
        break;
      case 'basketStack':
        break; // baskets are real basket meshes, added by the scene
      case 'barrier':
        b.tube('chrome', w, 0.02, 0, 0.95, 0, 'x');
        b.tube('chrome', w, 0.02, 0, 0.55, 0, 'x');
        for (let x = -w / 2; x <= w / 2 + 1e-6; x += w / Math.max(1, Math.round(w / 1.0))) b.tube('chrome', 0.95, 0.022, x, 0.475, 0, 'y');
        break;
    }
  }
  return b.build();
}
