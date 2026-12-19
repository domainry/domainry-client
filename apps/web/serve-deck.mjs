import { preview } from 'vite';
import { localBridge, proxy } from './deck-preview.mjs';

const web = process.argv.includes('--web');
await preview({
  configFile: false,
  build: { outDir: 'dist' },
  plugins: web ? [{
    name: 'deck-local',
    configurePreviewServer(server) {
      server.middlewares.use(localBridge);
    },
  }] : [],
  preview: {
    host: '127.0.0.1', port: 4173, strictPort: true,
    cors: false, proxy: web ? proxy : undefined,
    headers: { 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' },
  },
});
