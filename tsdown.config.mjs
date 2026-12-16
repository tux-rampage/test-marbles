import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: './index.ts',
  format: {
    esm: {
      outDir: './dist/esm',
    },
    cjs: {
      outDir: './dist/cjs',
    },
  },
  unbundle: true,
  clean: true,
});
