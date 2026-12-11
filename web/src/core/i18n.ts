import type { L10n, Lang } from './types';

type Dict = Record<string, [string, string, string]>;
const IDX: Record<Lang, number> = { uz: 0, ru: 1, en: 2 };

let dict: Dict = {};
let lang: Lang = 'uz';
const listeners = new Set<() => void>();

export function setDict(d: Dict) {
  dict = d;
}

export function getLang(): Lang {
  return lang;
}

export function setLang(l: Lang) {
  lang = l;
  document.documentElement.lang = l;
  listeners.forEach((f) => f());
}

export function onLang(f: () => void): void {
  listeners.add(f);
}

/** Translate a key; `{name}` placeholders are filled from vars. Missing keys show the key itself. */
export function t(key: string, vars?: Record<string, string | number>): string {
  const row = dict[key];
  let s = row ? row[IDX[lang]] ?? row[0] : key;
  if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, String(vars[k]));
  return s;
}

export const loc = (v: L10n) => v[lang] ?? v.uz;

/** Fill every [data-i18n] element under root. */
export function applyDom(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n!);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-label]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nLabel!));
  });
}
