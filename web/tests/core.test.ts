import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Cart, MAX_PCS } from '../src/core/cart';
import { fixtureAABB, toWorld } from '../src/core/fixtures';
import { NavGrid, pathLength } from '../src/core/pathfind';
import { placeProducts } from '../src/core/placement';
import { formatSum, lineTotal, vatIncluded } from '../src/core/pricing';
import { Search, norm } from '../src/core/search';
import type { Catalog, Layout, Product } from '../src/core/types';

const catalog: Catalog = JSON.parse(readFileSync(new URL('../public/data/catalog.json', import.meta.url), 'utf8'));
const layout: Layout = JSON.parse(readFileSync(new URL('../public/data/layout.json', import.meta.url), 'utf8'));
const byId = new Map(catalog.products.map((p) => [p.id, p]));
const P = (id: string) => byId.get(id)!;

class MemStore {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

describe('pricing', () => {
  it('plain piece price', () => {
    expect(lineTotal(P('kefir'), 3)).toEqual({ total: 35700, saved: 0, free: 0 });
  });
  it('sale saves the difference', () => {
    expect(lineTotal(P('sut-25'), 2)).toEqual({ total: 25800, saved: 3200, free: 0 });
  });
  it('1+1: every second item is free', () => {
    expect(lineTotal(P('danone-straw'), 3)).toEqual({ total: 11000, saved: 5500, free: 1 });
    expect(lineTotal(P('danone-straw'), 4).free).toBe(2);
  });
  it('weighed goods round to whole sum', () => {
    expect(lineTotal(P('olma'), 0.755).total).toBe(11287);
    expect(lineTotal(P('shaftoli'), 0.5)).toEqual({ total: 12475, saved: 2000, free: 0 });
  });
  it('VAT 12% is extracted from the inclusive total', () => {
    expect(vatIncluded(112000)).toBe(12000);
  });
  it('formats sums with grouped digits', () => {
    expect(formatSum(1234567, 'en')).toBe('1 234 567 UZS');
  });
});

describe('cart', () => {
  it('adds, limits, removes and persists', () => {
    const store = new MemStore();
    const cart = new Cart(byId, store);
    let events = 0;
    cart.addEventListener('change', () => events++);
    cart.add('kefir');
    cart.add('kefir', 200);
    expect(cart.qty('kefir')).toBe(MAX_PCS);
    cart.add('olma', 0.4567);
    expect(cart.qty('olma')).toBe(0.457);
    cart.add('nope');
    expect(cart.items.has('nope')).toBe(false);
    expect(events).toBe(3); // unknown id is ignored without an event
    const again = new Cart(byId, store);
    expect(again.qty('kefir')).toBe(MAX_PCS);
    again.remove('kefir', 99);
    expect(again.items.has('kefir')).toBe(false);
  });
  it('summary totals lines, savings and VAT', () => {
    const cart = new Cart(byId);
    cart.add('sut-25', 2);
    cart.add('danone-straw', 2);
    cart.add('olma', 1);
    const s = cart.summary();
    expect(s.total).toBe(25800 + 5500 + 14950);
    expect(s.saved).toBe(3200 + 5500);
    expect(s.count).toBe(5);
    expect(s.vat).toBe(vatIncluded(s.total));
  });
  it('ignores corrupt storage', () => {
    const store = new MemStore();
    store.setItem('havas3d.cart', '{oops');
    expect(new Cart(byId, store).isEmpty).toBe(true);
  });
});

describe('search', () => {
  const s = new Search(catalog);
  it('normalises apostrophes and case', () => {
    expect(norm("Ko‘k CHOY")).toBe(norm("ko'k choy"));
  });
  it('finds by Uzbek, Russian and English names and brand', () => {
    expect(s.find('sut')[0].cat).toBe('dairy');
    expect(s.find('молоко').map((p) => p.id)).toContain('sut-32');
    expect(s.find("lay's").length).toBe(3);
    expect(s.find('bulgor').every((p) => p.brand === "Bulg'or" || p.name.uz.includes("Bulg'or"))).toBe(true);
  });
  it('empty query suggests promotions', () => {
    expect(s.find('').every((p) => p.promo)).toBe(true);
  });
});

describe('layout and placement', () => {
  const pl = placeProducts(layout, catalog);
  it('every product is on some shelf with a stand spot', () => {
    for (const p of catalog.products) expect(pl.spots.has(p.id), p.id).toBe(true);
  });
  it('fills shelves with thousands of items and a tag per cell', () => {
    expect(pl.items.length).toBeGreaterThan(8000);
    expect(pl.holders.length).toBeGreaterThan(300);
    expect(pl.tags.length).toBeGreaterThan(100);
  });
  it('rotation 90 turns the front towards +X', () => {
    const f = { id: 't', type: 'gondola' as const, x: 0, z: 0, rot: 90 as const, w: 2 };
    const [x, z] = toWorld(f, 0, 1);
    expect(x).toBeCloseTo(1);
    expect(z).toBeCloseTo(0);
  });
  it('fixtures stay inside the hall and do not overlap', () => {
    const boxes = layout.fixtures.map(fixtureAABB);
    const h = layout.hall;
    boxes.forEach((b, i) => {
      expect(b.minX >= h.x0 - 1e-6 && b.maxX <= h.x1 + 1e-6 && b.minZ >= h.z0 - 1e-6 && b.maxZ <= h.z1 + 1e-6, layout.fixtures[i].id).toBe(true);
      boxes.forEach((o, k) => {
        if (k <= i) return;
        const overlap = b.minX < o.maxX && b.maxX > o.minX && b.minZ < o.maxZ && b.maxZ > o.minZ;
        expect(overlap, `${layout.fixtures[i].id} × ${layout.fixtures[k].id}`).toBe(false);
      });
    });
  });
});

describe('navigation', () => {
  const nav = new NavGrid(layout.hall, layout.fixtures.map(fixtureAABB));
  const pl = placeProducts(layout, catalog);
  const start: [number, number] = [layout.spawn.x, layout.spawn.z];
  it('reaches every product from the entrance', () => {
    for (const p of catalog.products as Product[]) {
      const s = pl.spots.get(p.id)!;
      const path = nav.findPath(start, [s.x, s.z]);
      expect(path, p.id).not.toBeNull();
    }
  });
  it('smoothed path never crosses a fixture', () => {
    const s = pl.spots.get('sut-32')!;
    const path = nav.findPath(start, [s.x, s.z])!;
    for (let k = 1; k < path.length; k++) expect(nav.lineFree(path[k - 1], path[k])).toBe(true);
    expect(pathLength(path)).toBeGreaterThan(Math.hypot(s.x - start[0], s.z - start[1]) - 0.5);
  });
});
