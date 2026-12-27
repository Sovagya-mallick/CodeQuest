import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC (instead of esbuild) so NestJS decorator metadata is emitted in tests.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
