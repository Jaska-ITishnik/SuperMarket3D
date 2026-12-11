import * as THREE from 'three/webgpu';
import type { Quality } from '../core/settings';

export const QUALITY: Record<Quality, { pixelRatio: number; antialias: boolean; label: number; env: boolean }> = {
  low: { pixelRatio: 1, antialias: false, label: 128, env: false },
  medium: { pixelRatio: 1.5, antialias: true, label: 256, env: true },
  high: { pixelRatio: 2, antialias: true, label: 256, env: true },
};

export interface RendererInfo {
  renderer: THREE.WebGPURenderer;
  backend: 'WebGPU' | 'WebGL2';
}

/**
 * WebGPU when the browser has it, WebGL 2 otherwise (three.js picks the backend);
 * `?renderer=webgl` forces WebGL 2 for testing. Throws if neither works.
 */
export const FORCE_WEBGL_KEY = 'havas3d.forceWebGL';

export async function createRenderer(canvas: HTMLCanvasElement, quality: Quality, forceWebGL: boolean): Promise<RendererInfo> {
  const q = QUALITY[quality];
  try {
    // Set after WebGPU failed on this device before (see watchWebGPU).
    if (localStorage.getItem(FORCE_WEBGL_KEY)) forceWebGL = true;
  } catch {
    /* ignore */
  }
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: q.antialias, forceWebGL, powerPreference: 'high-performance' });
  await renderer.init();
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatio));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  const isGPU = (renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;
  return { renderer, backend: isGPU ? 'WebGPU' : 'WebGL2' };
}

/**
 * Some drivers expose WebGPU but fail on real work (seen with software GPUs: buffer creation errors,
 * dropped device). Repeated GPU errors switch this browser to WebGL 2 for good and reload once.
 */
export function watchWebGPU(onFail: () => void) {
  let errors = 0;
  const check = (msg: string) => {
    // These never appear on a healthy GPU: one is enough. Other GPU errors: allow three.
    const fatal = /Instance dropped|popErrorScope|createBuffer failed|device.*lost/i.test(msg);
    if (fatal || (/GPU|WebGPU/i.test(msg) && ++errors >= 3)) {
      try {
        localStorage.setItem(FORCE_WEBGL_KEY, '1');
      } catch {
        /* ignore */
      }
      onFail();
    }
  };
  addEventListener('error', (e) => check(String(e.message)));
  addEventListener('unhandledrejection', (e) => check(String((e.reason as Error)?.message ?? e.reason)));
}
