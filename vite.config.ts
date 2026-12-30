import { realpathSync } from 'node:fs';
import { defineConfig } from 'vite';

const realRoot = realpathSync(process.cwd());
if (process.cwd() !== realRoot) {
  process.chdir(realRoot);
}

export default defineConfig({
  base: './',
  root: realRoot,
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'vendor-three';
          if (id.includes('node_modules/katex')) return 'vendor-katex';
          if (id.includes('/src/circuits/knowledge/')) return 'circuits-knowledge';
          if (id.includes('/src/circuits/catalog/')) return 'circuits-catalog';
          return undefined;
        },
      },
    },
  },
});
