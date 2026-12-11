import type { Product } from '../core/types';
import { formatSum } from '../core/pricing';

/**
 * All packaging art is drawn with Canvas 2D at load time (no image files):
 * one square cell per product in a label atlas, one wide cell per product in a price-tag atlas.
 */
export interface Cell {
  /** UV rectangle of the cell (inset to avoid bleeding), v measured bottom-up. */
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** UV of a flat background-colour spot and of a cap-colour spot inside the cell. */
  bg: [number, number];
  cap: [number, number];
}

export interface Atlas {
  canvas: HTMLCanvasElement;
  cells: Cell[];
  /** Pixel rectangle of a cell, for drawing thumbnails in the UI. */
  rect(i: number): [number, number, number, number];
}

const FONT = 'Rubik, "Segoe UI", system-ui, sans-serif';

function makeAtlas(count: number, cw: number, ch: number, paint: (ctx: CanvasRenderingContext2D, i: number, x: number, y: number) => void, capAt = 0.06): Atlas {
  const cols = Math.ceil(Math.sqrt(count * (ch / cw)));
  const rows = Math.ceil(count / cols);
  const W = 2 ** Math.ceil(Math.log2(cols * cw));
  const H = 2 ** Math.ceil(Math.log2(rows * ch));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const cells: Cell[] = [];
  const m = 2;
  for (let i = 0; i < count; i++) {
    const x = (i % cols) * cw;
    const y = Math.floor(i / cols) * ch;
    paint(ctx, i, x, y);
    const v = (py: number) => 1 - py / H;
    cells.push({
      u0: (x + m) / W,
      u1: (x + cw - m) / W,
      v0: v(y + ch - m),
      v1: v(y + m),
      bg: [(x + cw * 0.04) / W, v(y + ch * 0.96)],
      cap: [(x + cw * 0.5) / W, v(y + ch * capAt)],
    });
  }
  return { canvas, cells, rect: (i) => [(i % cols) * cw, Math.floor(i / cols) * ch, cw, ch] };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const tryLine = line ? `${line} ${w}` : w;
    if (ctx.measureText(tryLine).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = tryLine;
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

/** Deterministic 0..1 noise from a seed. */
function rnd(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

export function paintLabel(ctx: CanvasRenderingContext2D, p: Product, x: number, y: number, s: number, seed = 1) {
  const { bg, fg, cap } = p.colors;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, s, s);
  ctx.clip();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  if (p.pack === 'produce') {
    // Skin: soft gradient and speckles.
    const g = ctx.createRadialGradient(s * 0.35, s * 0.35, s * 0.05, s * 0.5, s * 0.5, s * 0.7);
    g.addColorStop(0, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    const r = rnd(seed * 97 + 13);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let k = 0; k < 60; k++) ctx.fillRect(r() * s, r() * s, s * 0.012, s * 0.012);
    ctx.fillStyle = cap;
    ctx.fillRect(s * 0.47, 0, s * 0.06, s * 0.08);
    ctx.restore();
    return;
  }

  // Cap / lid band.
  ctx.fillStyle = cap;
  ctx.fillRect(0, 0, s, s * 0.12);
  // Decorative swoosh in the brand colour.
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.ellipse(s * 0.5, s * 1.05, s * 0.75, s * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  if (p.brand) {
    ctx.font = `800 ${Math.round(s * 0.15)}px ${FONT}`;
    ctx.fillText(p.brand.toUpperCase(), s / 2, s * 0.29, s * 0.9);
  }
  ctx.font = `600 ${Math.round(s * 0.1)}px ${FONT}`;
  const lines = wrap(ctx, p.name.uz, s * 0.86);
  lines.forEach((l, k) => ctx.fillText(l, s / 2, s * (0.48 + k * 0.115), s * 0.9));

  // Size pill.
  ctx.font = `700 ${Math.round(s * 0.085)}px ${FONT}`;
  const tw = ctx.measureText(p.size).width + s * 0.08;
  ctx.fillStyle = fg;
  roundRect(ctx, s / 2 - tw / 2, s * 0.8, tw, s * 0.11, s * 0.05);
  ctx.fill();
  ctx.fillStyle = bg;
  ctx.fillText(p.size, s / 2, s * 0.857);
  ctx.restore();
}

/** Shelf price tag in the store's own style: white tag, red/yellow for promotions. */
export function paintTag(ctx: CanvasRenderingContext2D, p: Product, x: number, y: number, w: number, h: number) {
  const promo = p.promo;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = promo ? '#ffd21f' : '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = promo ? '#d62d20' : '#138a43';
  ctx.fillRect(0, 0, w, h * 0.2);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 ${Math.round(h * 0.13)}px ${FONT}`;
  ctx.fillText(`${p.brand ? p.brand + ' · ' : ''}${p.name.uz}`.slice(0, 34), w * 0.04, h * 0.105, w * 0.92);

  ctx.fillStyle = '#1b1b1b';
  ctx.font = `italic 800 ${Math.round(h * 0.42)}px ${FONT}`;
  const price = formatSum(p.price, 'uz', false);
  ctx.fillText(price, w * 0.05, h * 0.56, w * 0.7);
  const pw = Math.min(w * 0.7, ctx.measureText(price).width);
  ctx.font = `600 ${Math.round(h * 0.12)}px ${FONT}`;
  ctx.fillText(p.unit === 'kg' ? 'so‘m/kg' : 'so‘m', w * 0.07 + pw, h * 0.66);
  ctx.font = `500 ${Math.round(h * 0.11)}px ${FONT}`;
  ctx.fillStyle = '#555';
  ctx.fillText(p.size, w * 0.05, h * 0.88);

  if (promo?.type === 'sale') {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#d62d20';
    ctx.font = `700 ${Math.round(h * 0.15)}px ${FONT}`;
    const old = formatSum(promo.old, 'uz', false);
    ctx.fillText(old, w * 0.96, h * 0.88);
    const ow = ctx.measureText(old).width;
    ctx.fillRect(w * 0.96 - ow, h * 0.875, ow, h * 0.02);
  } else if (promo?.type === 'bogo') {
    ctx.fillStyle = '#d62d20';
    ctx.beginPath();
    ctx.arc(w * 0.86, h * 0.58, h * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = `800 ${Math.round(h * 0.2)}px ${FONT}`;
    ctx.fillText('1+1', w * 0.86, h * 0.59);
  }
  ctx.restore();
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

export function buildLabelAtlas(products: Product[], cell: number): Atlas {
  return makeAtlas(products.length, cell, cell, (ctx, i, x, y) => paintLabel(ctx, products[i], x, y, cell, i + 1));
}

export function buildTagAtlas(products: Product[], cell: number): Atlas {
  return makeAtlas(products.length, cell, cell / 2, (ctx, i, x, y) => paintTag(ctx, products[i], x, y, cell, cell / 2));
}
