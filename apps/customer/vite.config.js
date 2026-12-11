import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
// Build output: apps/customer/dist (Vite's default), the Output Directory of the Vercel project.
export default defineConfig({
  plugins: [react()],
  // Staff and customer read .env from their own folder, as before the move.
  server: { proxy: { '/api': { target: 'http://localhost:8080', ws: true } }, fs: { allow: [repo] } },
});
