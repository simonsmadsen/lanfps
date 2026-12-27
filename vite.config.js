import { defineConfig } from 'vite';
import play from './server/plugin.js';
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  plugins: [play()],
  server: { port: 5210, strictPort: true },
  build: { chunkSizeWarningLimit: 2000 },
});
