import { FONT, HAVAS } from '../brand';
import { formatSum } from '../core/pricing';
import type { Product } from '../core/types';

/**
 * Packaging art drawn with Canvas 2D at load time. Each product owns one square atlas cell:
 *   ┌───────────────front (76%)──────────┬side┐
 *   │ cap band · brand · picture · name  │ bar│
 *   └────────────────────────────────────┴code┘
 * Boxes print `front` on their front/back and `side` on their sides; cans and bottles wrap the
 * whole cell around (front centred on the shopper). A product with `image` (a real packshot)
 * gets the photo on its front instead of the generated design.
 */
export interface Rect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export interface Cell {
  full: Rect;
  front: Rect;
  side: Rect;
  /** UV of a flat background-colour spot and of a cap-colour spot. */
  bg: [number, number];
  cap: [number, number];
}

export interface Atlas {
  canvas: HTMLCanvasElement;
  cells: Cell[];
  /** Pixel rectangle of the product's front design, for UI thumbnails. */
  frontRect(i: number): [number, number, number, number];
}

export const FRONT = 0.76;
const SIDE0 = 0.78;

let emojiOk: boolean | null = null;
/** True if this device draws colour emoji (otherwise packs get no picture rather than tofu boxes). */
function hasColorEmoji(): boolean {
  if (emojiOk !== null) return emojiOk;
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.font = '14px sans-serif';
  g.textBaseline = 'top';
  g.fillText('🍓', 0, 0);
  const d = g.getImageData(0, 0, 16, 16).data;
  emojiOk = false;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && Math.abs(d[i] - d[i + 1]) > 40) emojiOk = true;
  return emojiOk;
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const w of text.split(' ')) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

function rnd(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function paintProduce(ctx: CanvasRenderingContext2D, p: Product, s: number, seed: number) {
  const { bg, cap } = p.colors;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);
  const r = rnd(seed * 97 + 13);
  // Mottled skin: large soft blotches of lighter/darker tone, then fine speckles.
  for (let k = 0; k < 40; k++) {
    const g = ctx.createRadialGradient(r() * s, r() * s, 0, r() * s, r() * s, s * (0.08 + r() * 0.2));
    const light = r() > 0.5;
    g.addColorStop(0, light ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  for (let k = 0; k < 220; k++) ctx.fillRect(r() * s, r() * s, s * 0.008, s * 0.008);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let k = 0; k < 120; k++) ctx.fillRect(r() * s, r() * s, s * 0.006, s * 0.006);
  ctx.fillStyle = cap;
  ctx.fillRect(s * 0.46, 0, s * 0.08, s * 0.06);
}

function paintFront(ctx: CanvasRenderingContext2D, p: Product, w: number, h: number, img: HTMLImageElement | null) {
  const { bg, fg, cap } = p.colors;
  const gr = ctx.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, shade(bg, 0.25));
  gr.addColorStop(0.55, bg);
  gr.addColorStop(1, shade(bg, -0.12));
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, w, h);
  if (img) {
    const k = Math.min(w / img.width, (h * 0.88) / img.height);
    ctx.drawImage(img, (w - img.width * k) / 2, h * 0.12 + (h * 0.88 - img.height * k) / 2, img.width * k, img.height * k);
    ctx.fillStyle = cap;
    ctx.fillRect(0, 0, w, h * 0.12);
    return;
  }
  ctx.fillStyle = cap;
  ctx.fillRect(0, 0, w, h * 0.12);
  // Diagonal ribbon in the brand colour.
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  ctx.quadraticCurveTo(w * 0.5, h * 0.48, w, h * 0.66);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (p.brand) {
    ctx.font = `900 ${Math.round(h * 0.13)}px ${FONT}`;
    ctx.lineWidth = h * 0.02;
    ctx.strokeStyle = shade(bg, 0.6);
    ctx.strokeText(p.brand.toUpperCase(), w / 2, h * 0.23, w * 0.92);
    ctx.fillStyle = fg;
    ctx.fillText(p.brand.toUpperCase(), w / 2, h * 0.23, w * 0.92);
  }
  if (p.art && hasColorEmoji()) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.47, h * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `${Math.round(h * 0.21)}px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.fillText(p.art, w / 2, h * 0.485);
  }
  ctx.fillStyle = fg;
  ctx.font = `700 ${Math.round(h * 0.082)}px ${FONT}`;
  wrap(ctx, p.name.uz, w * 0.9).forEach((l, k) => ctx.fillText(l, w / 2, h * (0.7 + k * 0.09), w * 0.94));
  ctx.font = `800 ${Math.round(h * 0.075)}px ${FONT}`;
  const tw = ctx.measureText(p.size).width + h * 0.08;
  ctx.fillStyle = fg;
  roundRect(ctx, w / 2 - tw / 2, h * 0.855, tw, h * 0.1, h * 0.05);
  ctx.fill();
  ctx.fillStyle = shade(bg, 0.3);
  ctx.fillText(p.size, w / 2, h * 0.907);
}

function paintSide(ctx: CanvasRenderingContext2D, p: Product, w: number, h: number, seed: number) {
  const { bg, fg, cap } = p.colors;
  ctx.fillStyle = shade(bg, -0.06);
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = cap;
  ctx.fillRect(0, 0, w, h * 0.12);
  // Brand written vertically.
  ctx.save();
  ctx.translate(w * 0.5, h * 0.42);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(w * 0.42)}px ${FONT}`;
  ctx.fillText((p.brand || p.name.uz).toUpperCase(), 0, 0, h * 0.5);
  ctx.restore();
  // Barcode.
  const bx = w * 0.1;
  const by = h * 0.74;
  const bw = w * 0.8;
  const bh = h * 0.2;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx, by, bw, bh);
  const r = rnd(seed * 31 + 7);
  ctx.fillStyle = '#111';
  for (let x = bx + bw * 0.08; x < bx + bw * 0.92; ) {
    const t = 1 + Math.floor(r() * 3);
    if (r() > 0.4) ctx.fillRect(x, by + bh * 0.08, t, bh * 0.72);
    x += t + 1;
  }
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = new URL(src, document.baseURI).href;
  });
}

export async function buildLabelAtlas(products: Product[], cell: number): Promise<Atlas> {
  const images = await Promise.all(products.map((p) => (p.image ? loadImage(p.image) : Promise.resolve(null))));
  const cols = Math.ceil(Math.sqrt(products.length));
  const rows = Math.ceil(products.length / cols);
  const W = 2 ** Math.ceil(Math.log2(cols * cell));
  const H = 2 ** Math.ceil(Math.log2(rows * cell));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const cells: Cell[] = [];
  const m = 2;
  const U = (px: number) => px / W;
  const V = (py: number) => 1 - py / H;
  products.forEach((p, i) => {
    const x = (i % cols) * cell;
    const y = Math.floor(i / cols) * cell;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, cell, cell);
    ctx.clip();
    if (p.pack === 'produce') paintProduce(ctx, p, cell, i + 1);
    else {
      paintFront(ctx, p, cell * FRONT, cell, images[i]);
      ctx.translate(cell * FRONT, 0);
      ctx.fillStyle = p.colors.bg;
      ctx.fillRect(0, 0, cell * (SIDE0 - FRONT), cell);
      ctx.translate(cell * (SIDE0 - FRONT), 0);
      paintSide(ctx, p, cell * (1 - SIDE0), cell, i + 1);
    }
    ctx.restore();
    const rect = (a: number, b: number): Rect => ({ u0: U(x + a * cell + m), u1: U(x + b * cell - m), v0: V(y + cell - m), v1: V(y + m) });
    cells.push({
      full: rect(0, 1),
      front: p.pack === 'produce' ? rect(0, 1) : rect(0, FRONT),
      side: p.pack === 'produce' ? rect(0, 1) : rect(SIDE0, 1),
      bg: [U(x + cell * (FRONT + 0.01)), V(y + cell * 0.5)],
      cap: [U(x + cell * 0.38), V(y + cell * 0.05)],
    });
  });
  const frontRect = (i: number): [number, number, number, number] => {
    const x = (i % cols) * cell;
    const y = Math.floor(i / cols) * cell;
    return [x, y, products[i].pack === 'produce' ? cell : cell * FRONT, cell];
  };
  return { canvas, cells, frontRect };
}

/** Shelf price tag in Havas style: yellow tag, green header; promotions get an orange header. */
export function paintTag(ctx: CanvasRenderingContext2D, p: Product, x: number, y: number, w: number, h: number) {
  const promo = p.promo;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = HAVAS.yellow;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = promo ? HAVAS.orange : HAVAS.green;
  ctx.fillRect(0, 0, w, h * 0.22);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(h * 0.13)}px ${FONT}`;
  ctx.fillText(`${p.brand ? p.brand + ' · ' : ''}${p.name.uz}`.slice(0, 34), w * 0.04, h * 0.115, w * (promo ? 0.66 : 0.92));
  if (promo) {
    ctx.textAlign = 'right';
    ctx.font = `900 ${Math.round(h * 0.13)}px ${FONT}`;
    ctx.fillText('AKSIYA', w * 0.97, h * 0.115);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = HAVAS.ink;
  ctx.font = `italic 900 ${Math.round(h * 0.42)}px ${FONT}`;
  const price = formatSum(p.price, 'uz', false);
  ctx.fillText(price, w * 0.05, h * 0.57, w * 0.68);
  const pw = Math.min(w * 0.68, ctx.measureText(price).width);
  ctx.font = `700 ${Math.round(h * 0.12)}px ${FONT}`;
  ctx.fillText(p.unit === 'kg' ? 'so‘m/kg' : 'so‘m', w * 0.07 + pw, h * 0.66);
  ctx.font = `600 ${Math.round(h * 0.11)}px ${FONT}`;
  ctx.fillStyle = '#4b4f52';
  ctx.fillText(p.size, w * 0.05, h * 0.89);
  if (promo?.type === 'sale') {
    ctx.textAlign = 'right';
    ctx.fillStyle = HAVAS.orange;
    ctx.font = `800 ${Math.round(h * 0.15)}px ${FONT}`;
    const old = formatSum(promo.old, 'uz', false);
    ctx.fillText(old, w * 0.96, h * 0.89);
    const ow = ctx.measureText(old).width;
    ctx.fillRect(w * 0.96 - ow, h * 0.885, ow, h * 0.022);
  } else if (promo?.type === 'bogo') {
    ctx.fillStyle = HAVAS.orange;
    ctx.beginPath();
    ctx.arc(w * 0.86, h * 0.6, h * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = `900 ${Math.round(h * 0.2)}px ${FONT}`;
    ctx.fillText('1+1', w * 0.86, h * 0.61);
  }
  ctx.restore();
}

export interface TagAtlas {
  canvas: HTMLCanvasElement;
  cells: Rect[];
}

export function buildTagAtlas(products: Product[], cell: number): TagAtlas {
  const cw = cell;
  const ch = cell / 2;
  const cols = Math.ceil(Math.sqrt(products.length / 2));
  const rows = Math.ceil(products.length / cols);
  const W = 2 ** Math.ceil(Math.log2(cols * cw));
  const H = 2 ** Math.ceil(Math.log2(rows * ch));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const cells = products.map((p, i) => {
    const x = (i % cols) * cw;
    const y = Math.floor(i / cols) * ch;
    paintTag(ctx, p, x, y, cw, ch);
    return { u0: (x + 2) / W, u1: (x + cw - 2) / W, v0: 1 - (y + ch - 2) / H, v1: 1 - (y + 2) / H };
  });
  return { canvas, cells };
}
