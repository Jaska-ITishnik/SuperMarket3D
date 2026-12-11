/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        // three.js changes rarely: its own hashed chunk stays cached between releases.
        manualChunks: { three: ['three/webgpu'] },
      },
    },
  },
  test: { environment: 'node' },
});
