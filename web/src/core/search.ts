import type { Catalog, Product } from './types';

/** Lower-case, unify apostrophes (o‘, o', oʻ), ё→е, collapse spaces. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[ʻʼ‘’'`´]/g, '')
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ')
    .trim();
}

export class Search {
  private readonly index: { p: Product; text: string; words: string[] }[];

  constructor(private readonly catalog: Catalog) {
    this.index = catalog.products.map((p) => {
      const cat = catalog.cats[p.cat];
      const text = norm([p.brand, p.name.uz, p.name.ru, p.name.en, cat?.name.uz, cat?.name.ru, cat?.name.en].join(' '));
      return { p, text, words: text.split(' ') };
    });
  }

  /** Every query word must match the start of some word or appear inside the text. Empty query → promotions. */
  find(query: string, limit = 24): Product[] {
    const q = norm(query);
    if (!q) return this.catalog.products.filter((p) => p.promo).slice(0, limit);
    const terms = q.split(' ');
    const scored: { p: Product; s: number }[] = [];
    for (const e of this.index) {
      let s = 0;
      for (const t of terms) {
        if (e.words.includes(t)) s += 3; // whole word beats a prefix ("sut" → milk before "sutli shokolad")
        else if (e.words.some((w) => w.startsWith(t))) s += 2;
        else if (e.text.includes(t)) s += 1;
        else {
          s = -1;
          break;
        }
      }
      if (s > 0) scored.push({ p: e.p, s: s + (norm(e.p.name.uz).startsWith(q) ? 1 : 0) });
    }
    return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.p);
  }
}
