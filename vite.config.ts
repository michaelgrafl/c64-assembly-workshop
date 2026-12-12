/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Static single-page app (ADR-0002). `base: './'` lets dist/ be served from any path.
export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    // Core modules must run without a DOM. UI tests opt in per file with
    // a `// @vitest-environment jsdom` comment at the top.
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.{ts,mjs}'],
  },
});
