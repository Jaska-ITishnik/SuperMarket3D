import type { Lang } from './types';

export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  lang: Lang;
  quality: Quality;
  sensitivity: number;
  sound: boolean;
  bob: boolean;
}

const KEY = 'havas3d.settings';
const LOADING = 'havas3d.loading';

function defaultQuality(): Quality {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const touch = matchMedia('(pointer: coarse)').matches;
  if (mem <= 2) return 'low';
  if (mem <= 4 || touch) return 'medium';
  return 'high';
}

function defaultLang(): Lang {
  const l = navigator.language.slice(0, 2);
  return l === 'ru' ? 'ru' : l === 'en' ? 'en' : 'uz';
}

export function loadSettings(): Settings {
  const base: Settings = {
    lang: defaultLang(),
    quality: defaultQuality(),
    sensitivity: 1,
    sound: true,
    bob: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
  try {
    Object.assign(base, JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    /* ignore */
  }
  return base;
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export const lowerQuality = (q: Quality): Quality => (q === 'high' ? 'medium' : 'low');

/**
 * Crash guard: if the previous visit never finished loading (tab killed, GPU hang),
 * start one quality step lower this time.
 */
export function beginLoadGuard(s: Settings) {
  try {
    if (localStorage.getItem(LOADING)) {
      s.quality = lowerQuality(s.quality);
      saveSettings(s);
    }
    localStorage.setItem(LOADING, '1');
  } catch {
    /* ignore */
  }
}

export function endLoadGuard() {
  try {
    localStorage.removeItem(LOADING);
  } catch {
    /* ignore */
  }
}
