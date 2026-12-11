import { lineTotal, vatIncluded } from './pricing';
import type { Product } from './types';

export const MAX_PCS = 99;
export const MAX_KG = 10;

export interface CartLine {
  product: Product;
  qty: number;
  total: number;
  saved: number;
  free: number;
}

export interface CartSummary {
  lines: CartLine[];
  total: number;
  saved: number;
  vat: number;
  /** Pieces plus one per weighed line. */
  count: number;
}

interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** Shopping cart, independent of the 3D scene. Emits 'change' on every update. */
export class Cart extends EventTarget {
  readonly items = new Map<string, number>();

  constructor(
    private readonly products: Map<string, Product>,
    private readonly store: KV | null = null,
    private readonly key = 'havas3d.cart',
  ) {
    super();
    this.load();
  }

  private clamp(p: Product, qty: number): number {
    if (p.unit === 'kg') return Math.min(MAX_KG, Math.max(0, Math.round(qty * 1000) / 1000));
    return Math.min(MAX_PCS, Math.max(0, Math.floor(qty)));
  }

  qty(id: string): number {
    return this.items.get(id) ?? 0;
  }

  /** Sets the quantity; returns the quantity actually stored (after limits). */
  set(id: string, qty: number): number {
    const p = this.products.get(id);
    if (!p) return 0;
    const q = this.clamp(p, qty);
    if (q <= 0) this.items.delete(id);
    else this.items.set(id, q);
    this.changed();
    return q;
  }

  add(id: string, qty = 1): number {
    return this.set(id, this.qty(id) + qty);
  }

  remove(id: string, qty = 1): number {
    return this.set(id, this.qty(id) - qty);
  }

  clear(): void {
    this.items.clear();
    this.changed();
  }

  get isEmpty(): boolean {
    return this.items.size === 0;
  }

  summary(): CartSummary {
    const lines: CartLine[] = [];
    let total = 0;
    let saved = 0;
    let count = 0;
    for (const [id, qty] of this.items) {
      const product = this.products.get(id);
      if (!product) continue;
      const c = lineTotal(product, qty);
      lines.push({ product, qty, ...c });
      total += c.total;
      saved += c.saved;
      count += product.unit === 'kg' ? 1 : qty;
    }
    return { lines, total, saved, vat: vatIncluded(total), count };
  }

  private changed(): void {
    this.save();
    this.dispatchEvent(new Event('change'));
  }

  private save(): void {
    try {
      this.store?.setItem(this.key, JSON.stringify([...this.items]));
    } catch {
      /* storage full or blocked: the cart still works for this visit */
    }
  }

  private load(): void {
    try {
      const raw = this.store?.getItem(this.key);
      if (!raw) return;
      for (const [id, qty] of JSON.parse(raw) as [string, number][]) {
        const p = this.products.get(id);
        if (p && typeof qty === 'number') {
          const q = this.clamp(p, qty);
          if (q > 0) this.items.set(id, q);
        }
      }
    } catch {
      /* corrupt entry: start empty */
    }
  }
}
