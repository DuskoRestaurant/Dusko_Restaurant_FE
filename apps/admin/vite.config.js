import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
// Build output: apps/admin/dist (Vite's default), the Output Directory of the Vercel project.
export default defineConfig({
  plugins: [react()],
  envDir: repo, // admin used to live at the repo root and read the root .env
  server: { port: 5173, proxy: { '/api': { target: 'http://localhost:8080', ws: true }, '/health': 'http://localhost:8080' }, fs: { allow: [repo] } },
});
