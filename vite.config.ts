/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { romsPlugin } from './vite-plugin-roms.ts';

// Static single-page app (ADR-0002). `base: './'` lets dist/ be served from any path.
export default defineConfig({
  base: './',
  plugins: [react(), romsPlugin()],
  worker: { format: 'es' },
  test: {
    // Core modules must run without a DOM. UI tests opt in per file with
    // a `// @vitest-environment jsdom` comment at the top.
    environment: 'node',
    // Emulator tests run millions of cycles; with every test file in parallel on a 4-core machine
    // a 2M-cycle snapshot test took 7 s, over Vitest's 5 s default.
    testTimeout: 20000,
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.{ts,mjs}'],
  },
});
