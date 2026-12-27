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
  },
});
