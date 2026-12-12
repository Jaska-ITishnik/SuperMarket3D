import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FONT, HAVAS, LOGO_ASPECT } from '../brand';
import { formatSum } from '../core/pricing';
import type { Catalog, Layout, Product } from '../core/types';
import { FIXTURE_GREEN } from './fixtures';

/**
 * The room, built to match the store in the review video (docs/havas-store-model.md):
 * beige tiles, white walls with high windows, an open ceiling with linear LED lights on cables,
 * and the green frieze carrying rows of yellow A4 price posters.
 */

const tex = (c: HTMLCanvasElement, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

function floorTexture(): THREE.CanvasTexture {
  // 60×60 cm cream tiles, 2×2 per texture.
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const tones = ['#e8e1d4', '#e4ddcf', '#ebe4d8', '#e6dfd2'];
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      g.fillStyle = tones[j * 2 + i];
      g.fillRect(i * 256, j * 256, 256, 256);
      for (let k = 0; k < 300; k++) {
        g.fillStyle = `rgba(110,100,85,${Math.random() * 0.04})`;
        g.fillRect(i * 256 + Math.random() * 256, j * 256 + Math.random() * 256, 2 + Math.random() * 4, 2 + Math.random() * 4);
      }
    }
  g.strokeStyle = '#cfc6b6';
  g.lineWidth = 3;
  for (let k = 0; k <= 2; k++) {
    g.beginPath();
    g.moveTo(k * 256, 0);
    g.lineTo(k * 256, 512);
    g.moveTo(0, k * 256);
    g.lineTo(512, k * 256);
    g.stroke();
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function blindsTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#f2f4f5');
  gr.addColorStop(1, '#d4d9dc');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < 64; y += 6) g.fillRect(0, y, 64, 1.5);
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Yellow A4 price poster in the Havas style: product name on top, big price, barcode. */
function paintPoster(g: CanvasRenderingContext2D, p: Product, x: number, y: number, w: number, h: number, sale: boolean) {
  g.save();
  g.translate(x, y);
  g.fillStyle = sale ? HAVAS.orange : '#f7d900';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.lineWidth = 2;
  g.strokeRect(1, 1, w - 2, h - 2);
  g.fillStyle = '#1b1b1b';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (sale) {
    g.fillStyle = '#ffffff';
    g.font = `900 ${Math.round(h * 0.075)}px ${FONT}`;
    g.fillText('CHEGIRMA', w / 2, h * 0.08, w * 0.9);
    g.fillStyle = '#1b1b1b';
  }
  // Name: up to three short uppercase lines, as on the real posters.
  const words = `${p.name.uz} ${p.size}${p.brand ? ' ' + p.brand : ''}`.toUpperCase().split(' ');
  g.font = `800 ${Math.round(h * 0.06)}px ${FONT}`;
  const lines: string[] = [];
  let line = '';
  for (const wd of words) {
    const t = line ? `${line} ${wd}` : wd;
    if (g.measureText(t).width > w * 0.86 && line) {
      lines.push(line);
      line = wd;
    } else line = t;
  }
  if (line) lines.push(line);
  const top = sale ? 0.2 : 0.14;
  lines.slice(0, 3).forEach((l, i) => g.fillText(l, w / 2, h * (top + i * 0.075), w * 0.9));
  if (sale && p.promo?.type === 'sale') {
    g.font = `700 ${Math.round(h * 0.07)}px ${FONT}`;
    const old = formatSum(p.promo.old, 'uz', false);
    g.fillText(old, w / 2, h * 0.47);
    const ow = g.measureText(old).width;
    g.fillRect(w / 2 - ow / 2, h * 0.47, ow, h * 0.008);
  }
  g.font = `900 ${Math.round(h * 0.17)}px ${FONT}`;
  g.fillText(formatSum(p.price, 'uz', false), w / 2, h * (sale ? 0.62 : 0.56), w * 0.92);
  g.font = `600 ${Math.round(h * 0.035)}px ${FONT}`;
  g.fillText(p.unit === 'kg' ? 'so‘m / kg' : 'so‘m', w / 2, h * (sale ? 0.72 : 0.67));
  // Barcode.
  const bx = w * 0.2;
  const by = h * 0.8;
  g.fillStyle = '#1b1b1b';
  let s = p.id.length * 7;
  for (let xx = bx; xx < w - bx; ) {
    s = (s * 9301 + 49297) % 233280;
    const tw = 1 + (s % 3);
    if (s % 5) g.fillRect(xx, by, tw, h * 0.1);
    xx += tw + 1;
  }
  g.restore();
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
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0, 'YXZ');
    group.add(m);
    return m;
  };

  // Floor.
  const ft = floorTexture();
  ft.repeat.set(W / 1.2, D / 1.2);
  add(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.22 }), cx, 0, cz, 0, -Math.PI / 2).name = 'floor';

  // Open ceiling: painted slab, beams across the room, hanging rods.
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.12 });
  add(new THREE.PlaneGeometry(W, D), ceilMat, cx, height, cz, 0, Math.PI / 2);
  const beam = new THREE.BoxGeometry(0.3, 0.45, D);
  for (let x = x0 + 4; x < x1 - 1; x += 4) add(beam, ceilMat, x, height - 0.225, cz);
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bdc0, roughness: 0.5, metalness: 0.5 });

  // Linear LED lines along the aisles, on cables.
  const LIGHT_Y = 3.55;
  const lineXs = [1.6, 4.55, 7.25, 9.95, 12.65, 15.35, 18.3, 21.5];
  const seg = 1.5;
  const ledGeo = new THREE.BoxGeometry(0.07, 0.05, seg - 0.04);
  const ledMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.4 });
  const housingGeo = new THREE.BoxGeometry(0.09, 0.03, seg - 0.02);
  const nSeg = Math.floor((D - 2) / seg);
  const leds = new THREE.InstancedMesh(ledGeo, ledMat, lineXs.length * nSeg);
  const housings = new THREE.InstancedMesh(housingGeo, steel, lineXs.length * nSeg);
  const cables: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  let k = 0;
  for (const lx of lineXs) {
    for (let i = 0; i < nSeg; i++) {
      const z = z1 - 1 - (i + 0.5) * seg;
      m.makeTranslation(lx, LIGHT_Y, z);
      leds.setMatrixAt(k, m);
      m.makeTranslation(lx, LIGHT_Y + 0.035, z);
      housings.setMatrixAt(k, m);
      k++;
      if (i % 2 === 0) {
        const c = new THREE.CylinderGeometry(0.004, 0.004, height - LIGHT_Y, 4);
        c.translate(lx, LIGHT_Y + (height - LIGHT_Y) / 2, z);
        cables.push(c);
      }
    }
  }
  group.add(leds, housings);
  group.add(new THREE.Mesh(mergeGeometries(cables), steel));

  // Walls: white, door gap at the entrance.
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf3f3f1, roughness: 0.92 });
  const wall = (w: number, x: number, z: number, ry: number, y0 = 0, h = height) =>
    add(new THREE.BoxGeometry(w, h, 0.14), wallMat, x, y0 + h / 2, z, ry);
  const e = layout.entrance;
  wall(W, cx, z0 - 0.07, 0);
  wall(D, x0 - 0.07, cz, Math.PI / 2);
  wall(D, x1 + 0.07, cz, Math.PI / 2);
  wall(e.x0 - x0, (x0 + e.x0) / 2, z1 + 0.07, 0);
  wall(x1 - e.x1, (e.x1 + x1) / 2, z1 + 0.07, 0);
  wall(e.x1 - e.x0, (e.x0 + e.x1) / 2, z1 + 0.07, 0, 2.6, height - 2.6);

  // Entrance: brown-framed glass doors; bright street beyond.
  const frame = new THREE.MeshStandardMaterial({ color: 0x6b3f22, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xcfe6f2, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false });
  const dw = e.x1 - e.x0;
  add(new THREE.PlaneGeometry(dw, 2.6), glass, (e.x0 + e.x1) / 2, 1.3, z1 + 0.02).renderOrder = 5;
  for (const fx of [e.x0, e.x0 + dw / 3, e.x0 + (2 * dw) / 3, e.x1]) add(new THREE.BoxGeometry(0.08, 2.6, 0.1), frame, fx, 1.3, z1 + 0.03);
  add(new THREE.BoxGeometry(dw, 0.1, 0.1), frame, (e.x0 + e.x1) / 2, 2.6, z1 + 0.03);
  add(new THREE.PlaneGeometry(dw + 2, 3), new THREE.MeshBasicMaterial({ color: 0xdde9ee }), (e.x0 + e.x1) / 2, 1.5, z1 + 1.5);
  // Opening-hours poster on the door.
  {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 360;
    const g = c.getContext('2d')!;
    g.fillStyle = '#f7d900';
    g.fillRect(0, 0, 256, 360);
    g.fillStyle = '#ffffff';
    g.fillRect(20, 40, 216, 250);
    g.fillStyle = '#1b1b1b';
    g.font = `800 24px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('ISH VAQTI', 128, 28);
    g.font = `600 18px ${FONT}`;
    ['Du–Ju  08:00–23:00', 'Shanba  08:00–23:00', 'Yakshanba  08:00–23:00'].forEach((t, i) => g.fillText(t, 128, 90 + i * 50));
    g.drawImage(logo, 128 - 25 * LOGO_ASPECT, 300, 50 * LOGO_ASPECT, 50);
    add(new THREE.PlaneGeometry(0.42, 0.59), new THREE.MeshBasicMaterial({ map: tex(c) }), e.x0 + dw / 6, 1.45, z1 + 0.0);
  }

  // High windows with brown frames and blinds on the side and back walls.
  const blinds = new THREE.MeshStandardMaterial({ map: blindsTexture(), roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 0.15 });
  const winGeo = new THREE.PlaneGeometry(1.9, 0.55);
  const winFrame = new THREE.BoxGeometry(2.0, 0.65, 0.06);
  const windows = (along: 'x' | 'z', fixed: number, from: number, to: number, ry: number, inward: number) => {
    for (let t = from + 1.5; t < to - 1; t += 3.2) {
      const [x, z] = along === 'x' ? [t, fixed] : [fixed, t];
      add(winFrame, frame, x, 3.95, z, ry);
      const wm = add(winGeo, blinds, along === 'x' ? x : x + inward * 0.035, 3.95, along === 'x' ? z + inward * 0.035 : z, ry);
      if (inward < 0) wm.rotation.y += Math.PI;
    }
  };
  windows('x', z0, x0, x1, 0, 1);
  windows('z', x0, z0, z1 - 1, Math.PI / 2, 1);
  windows('z', x1, z0, z1 - 1, Math.PI / 2, -1);

  // Front wall behind the tills: grey panels with green trim (as in the checkout photo).
  const grey = new THREE.MeshStandardMaterial({ color: 0xc9cdcf, roughness: 0.75 });
  const trim = new THREE.MeshStandardMaterial({ color: FIXTURE_GREEN, roughness: 0.5 });
  for (let x = x0 + 0.1; x < 18.4; x += 1.25) {
    add(new THREE.BoxGeometry(1.2, 2.45, 0.03), grey, x + 0.6, 1.25, z1 - 0.02);
    add(new THREE.BoxGeometry(0.05, 2.5, 0.04), trim, x, 1.25, z1 - 0.015);
  }
  add(new THREE.BoxGeometry(18.4, 0.05, 0.05), trim, 9.2, 2.5, z1 - 0.02);

  // Green frieze with yellow price posters: along the walls and around the central gondola block.
  const FRIEZE_Y0 = 2.62;
  const FRIEZE_H = 0.78;
  const friezeMat = new THREE.MeshStandardMaterial({ color: FIXTURE_GREEN, roughness: 0.55 });
  const posterProducts = catalog.products.filter((p) => p.price > 2000);
  const POSTERS = 48;
  const pc = document.createElement('canvas');
  const PW = 200;
  const PH = 280;
  const cols = 8;
  pc.width = PW * cols;
  pc.height = PH * Math.ceil(POSTERS / cols);
  const pg = pc.getContext('2d')!;
  for (let i = 0; i < POSTERS; i++) {
    const p = posterProducts[(i * 7) % posterProducts.length];
    paintPoster(pg, p, (i % cols) * PW, Math.floor(i / cols) * PH, PW, PH, !!p.promo && p.promo.type === 'sale' && i % 3 === 0);
  }
  const posterTex = tex(pc);
  const pos: number[] = [];
  const uv: number[] = [];
  let pi = 0;
  const posterW = 0.3;
  const posterH = 0.42;
  const frieze = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => {
    // A board from a→b; posters on the face whose normal is (nx, nz).
    const len = Math.hypot(bx - ax, bz - az);
    const ry = Math.atan2(nx, nz);
    add(new THREE.BoxGeometry(len, FRIEZE_H, 0.04), friezeMat, (ax + bx) / 2, FRIEZE_Y0 + FRIEZE_H / 2, (az + bz) / 2, ry);
    const tx = (bx - ax) / len;
    const tz = (bz - az) / len;
    for (let t = 0.45; t < len - 0.3; t += 0.58) {
      const px = ax + tx * t + nx * 0.025;
      const pz = az + tz * t + nz * 0.025;
      const cyy = FRIEZE_Y0 + FRIEZE_H / 2;
      const i = pi++ % POSTERS;
      const u0 = (i % cols) / cols;
      const u1 = u0 + 1 / cols;
      const rows = Math.ceil(POSTERS / cols);
      const v1 = 1 - Math.floor(i / cols) / rows;
      const v0 = v1 - 1 / rows;
      // Viewer's right when facing the poster (looking along −n).
      const rx = nz;
      const rz = -nx;
      const hw = posterW / 2;
      const hh = posterH / 2;
      const P = (sx: number, sy: number) => [px + rx * hw * sx, cyy + hh * sy, pz + rz * hw * sx];
      pos.push(...P(-1, -1), ...P(1, -1), ...P(1, 1), ...P(-1, -1), ...P(1, 1), ...P(-1, 1));
      uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    }
  };
  // Walls (posters face into the room).
  frieze(x0 + 0.6, z0 + 0.08, x1 - 0.6, z0 + 0.08, 0, 1);
  frieze(x0 + 0.08, z0 + 0.6, x0 + 0.08, z1 - 5.2, 1, 0);
  frieze(x1 - 0.08, z1 - 2.4, x1 - 0.08, z0 + 0.6, -1, 0);
  frieze(x0 + 0.6, z1 - 0.08, 18.2, z1 - 0.08, 0, -1);
  // Hanging rectangle over the gondola block, posters on the outside faces.
  const bx0 = 2.2;
  const bx1 = 17.7;
  const bz0 = -17.2;
  const bz1 = -6.0;
  frieze(bx0, bz1, bx1, bz1, 0, 1);
  frieze(bx1, bz0, bx0, bz0, 0, -1);
  frieze(bx0, bz0, bx0, bz1, -1, 0);
  frieze(bx1, bz1, bx1, bz0, 1, 0);
  const pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  pgeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  pgeo.computeVertexNormals();
  const posters = new THREE.Mesh(pgeo, new THREE.MeshBasicMaterial({ map: posterTex, side: THREE.DoubleSide }));
  posters.name = 'price-posters';
  group.add(posters);
  // Rods holding the hanging frieze.
  for (const [rx, rz] of [[bx0, bz0], [bx1, bz0], [bx0, bz1], [bx1, bz1], [(bx0 + bx1) / 2, bz0], [(bx0 + bx1) / 2, bz1]]) {
    add(new THREE.CylinderGeometry(0.006, 0.006, height - FRIEZE_Y0 - FRIEZE_H, 4), steel, rx, FRIEZE_Y0 + FRIEZE_H + (height - FRIEZE_Y0 - FRIEZE_H) / 2, rz);
  }

  // Pink round promo signs, in pairs, on the front frieze.
  {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#e84f8c';
    g.beginPath();
    g.arc(64, 64, 62, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.font = `900 26px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('AKSIYA', 64, 60);
    g.font = `700 18px ${FONT}`;
    g.fillText('-50%', 64, 86);
    const mat = new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, alphaTest: 0.3 });
    for (const x of [6.0, 6.5, 13.0, 13.5]) add(new THREE.CircleGeometry(0.22, 24), mat, x, FRIEZE_Y0 + FRIEZE_H / 2, bz1 + 0.05);
  }

  // CCTV domes.
  const dome = new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const domeMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.3 });
  for (const [x, z] of [[3, -3], [12, -10], [20, -15], [6, -18]]) add(dome, domeMat, x, height - 0.46, z, 0, Math.PI);

  return { group, relabel: () => {} };
}
