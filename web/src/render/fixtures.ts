import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPEC, rotRad } from '../core/fixtures';
import type { Fixture } from '../core/types';

import { HAVAS_HEX } from '../brand';

export const BRAND = HAVAS_HEX;

type MatKey = 'steel' | 'dark' | 'panel' | 'brand' | 'yellow' | 'orange' | 'wood' | 'glow' | 'cold' | 'belt' | 'glass';

function materials(): Record<MatKey, THREE.Material> {
  const s = (color: number, roughness: number, metalness = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  return {
    steel: s(0xd5d9de, 0.45, 0.35),
    dark: s(0x3a3f47, 0.7, 0.1),
    panel: s(0xf1f2f4, 0.8),
    brand: s(BRAND.green, 0.5),
    yellow: s(BRAND.yellow, 0.45),
    orange: s(BRAND.orange, 0.5),
    wood: s(0xb98a5a, 0.75),
    glow: s(0xffffff, 1, 0, { emissive: 0xffffff, emissiveIntensity: 1.6 }),
    cold: s(0xdcefff, 0.9, 0, { emissive: 0x9fd4ff, emissiveIntensity: 0.35 }),
    belt: s(0x202225, 0.9),
    glass: s(0xbfe6ff, 0.1, 0, { transparent: true, opacity: 0.18 }),
  };
}

/** Collects boxes per material in world space, then merges them: a few draw calls for all fixtures. */
class Builder {
  private parts = new Map<MatKey, THREE.BufferGeometry[]>();
  private m = new THREE.Matrix4();

  at(f: Fixture) {
    this.m.makeRotationY(rotRad(f)).setPosition(f.x, 0, f.z);
    return this;
  }

  box(mat: MatKey, w: number, h: number, d: number, x: number, y: number, z: number) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y + h / 2, z);
    g.applyMatrix4(this.m);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat)!.push(g);
  }

  build(): THREE.Group {
    const mats = materials();
    const group = new THREE.Group();
    for (const [k, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mats[k]);
      mesh.name = `fixtures-${k}`;
      group.add(mesh);
      list.forEach((g) => g.dispose());
    }
    return group;
  }
}

function shelfUnit(b: Builder, f: Fixture, sides: (1 | -1)[], back: MatKey) {
  const sp = SPEC[f.type];
  const { d, h, levels } = sp;
  const w = f.w;
  const backZ = sp.double ? 0 : -d / 2 + 0.03;
  b.box('dark', w, 0.1, d - 0.04, 0, 0, 0);
  b.box(back, w, h, 0.04, 0, 0, backZ);
  for (const x of [-w / 2, w / 2]) b.box(sp.double ? 'brand' : 'steel', 0.04, h, d, x, 0, 0);
  for (const s of sides) {
    const depth = sp.double ? d / 2 - 0.02 : d - 0.06;
    const cz = sp.double ? (s * d) / 4 : backZ + 0.02 + depth / 2;
    for (const y of levels) {
      b.box('steel', w - 0.04, 0.02, depth, 0, y - 0.02, cz);
      // Brand-coloured shelf edge strip under the price tags.
      b.box('yellow', w - 0.04, 0.035, 0.012, 0, y - 0.055, s * (d / 2 - 0.002));
    }
  }
}

export function buildFixtures(fixtures: Fixture[]): THREE.Group {
  const b = new Builder();
  for (const f of fixtures) {
    const sp = SPEC[f.type];
    b.at(f);
    switch (f.type) {
      case 'gondola':
        shelfUnit(b, f, [1, -1], 'panel');
        b.box('brand', f.w, 0.08, sp.d, 0, sp.h, 0);
        b.box('orange', f.w + 0.01, 0.025, sp.d + 0.01, 0, sp.h + 0.08, 0);
        break;
      case 'wallShelf':
        shelfUnit(b, f, [1], 'panel');
        b.box('brand', f.w, 0.1, sp.d, 0, sp.h, 0);
        b.box('yellow', f.w, 0.025, sp.d + 0.01, 0, sp.h + 0.1, 0);
        break;
      case 'fridge':
        shelfUnit(b, f, [1], 'cold');
        b.box('dark', f.w, 0.25, sp.d, 0, sp.h, 0);
        b.box('glow', f.w - 0.1, 0.04, 0.04, 0, sp.h - 0.03, sp.d / 2 - 0.05);
        break;
      case 'freezer': {
        const { d, h, levels } = sp;
        b.box('panel', f.w, levels[0], d, 0, 0, 0);
        b.box('cold', f.w - 0.1, 0.01, d - 0.1, 0, levels[0], 0);
        for (const z of [-d / 2, d / 2]) b.box('panel', f.w, h - levels[0], 0.05, 0, levels[0], z * 0.98);
        for (const x of [-f.w / 2, f.w / 2]) b.box('panel', 0.05, h - levels[0], d, x * 0.99, levels[0], 0);
        b.box('brand', f.w + 0.02, 0.04, d + 0.02, 0, h, 0);
        b.box('dark', f.w, 0.08, d, 0, 0, 0);
        break;
      }
      case 'produce': {
        const { d, levels } = sp;
        b.box('wood', f.w, levels[0], d, 0, 0, 0);
        // Crate walls around each 0.5 m bay.
        const bays = Math.round(f.w / 0.5);
        for (let i = 0; i <= bays; i++) b.box('wood', 0.03, 0.12, d, -f.w / 2 + (i * f.w) / bays, levels[0], 0);
        for (const z of [-d / 2, d / 2]) b.box('wood', f.w, 0.14, 0.03, 0, levels[0], z);
        break;
      }
      case 'checkout': {
        const { d, h } = sp;
        b.box('dark', f.w, h - 0.05, d, 0, 0, 0);
        // Havas green front panel with a yellow stripe, facing the customer lane.
        b.box('brand', f.w - 0.04, h - 0.2, 0.02, 0, 0.08, d / 2 + 0.005);
        b.box('yellow', f.w - 0.04, 0.05, 0.025, 0, h - 0.25, d / 2 + 0.006);
        b.box('belt', f.w * 0.6, 0.02, d * 0.7, -f.w * 0.18, h - 0.05, 0);
        b.box('steel', f.w * 0.35, 0.04, d * 0.8, f.w * 0.3, h - 0.05, 0);
        b.box('panel', 0.3, 0.25, 0.05, f.w * 0.3, h, -d * 0.3);
        b.box('steel', 0.05, 1.3, 0.05, -f.w / 2 + 0.1, h, -d / 2 + 0.05);
        break;
      }
      case 'scale':
        b.box('steel', 0.4, 0.8, 0.4, 0, 0, 0);
        b.box('steel', 0.45, 0.03, 0.45, 0, 0.8, 0);
        b.box('dark', 0.3, 0.2, 0.04, 0, 0.83, -0.2);
        b.box('glow', 0.22, 0.06, 0.01, 0, 0.93, -0.175);
        break;
    }
  }
  return b.build();
}
