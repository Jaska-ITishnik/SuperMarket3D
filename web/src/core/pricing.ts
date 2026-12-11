import type { Lang, Product } from './types';

export const VAT_RATE = 12;

export interface LineCalc {
  total: number;
  saved: number;
  free: number;
}

/** qty is pieces for unit 'pc' and kilograms for unit 'kg'. */
export function lineTotal(p: Product, qty: number): LineCalc {
  if (qty <= 0) return { total: 0, saved: 0, free: 0 };
  if (p.unit === 'kg') {
    const total = Math.round(p.price * qty);
    const saved = p.promo?.type === 'sale' ? Math.round(p.promo.old * qty) - total : 0;
    return { total, saved, free: 0 };
  }
  const n = Math.floor(qty);
  if (p.promo?.type === 'bogo') {
    const free = Math.floor(n / 2);
    return { total: p.price * (n - free), saved: p.price * free, free };
  }
  const saved = p.promo?.type === 'sale' ? (p.promo.old - p.price) * n : 0;
  return { total: p.price * n, saved, free: 0 };
}

/** VAT already contained in a VAT-inclusive total. */
export const vatIncluded = (total: number, rate = VAT_RATE) => Math.round((total * rate) / (100 + rate));

const CURRENCY: Record<Lang, string> = { uz: 'so‘m', ru: 'сум', en: 'UZS' };

export function formatSum(n: number, lang: Lang, withCurrency = true): string {
  const digits = Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return withCurrency ? `${digits} ${CURRENCY[lang]}` : digits;
}

export function formatKg(kg: number, lang: Lang): string {
  const s = kg.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  return (lang === 'en' ? s : s.replace('.', ',')) + (lang === 'ru' ? ' кг' : ' kg');
}
