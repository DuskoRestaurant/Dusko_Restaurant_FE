import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
// Output keeps the pre-migration path (dist) so Vercel's Output Directory setting
// does not have to change. It can later point at apps/admin/dist and drop this.
export default defineConfig({
  plugins: [react()],
  envDir: repo, // admin used to live at the repo root and read the root .env
  build: { outDir: fileURLToPath(new URL('../../dist', import.meta.url)), emptyOutDir: true },
  server: { port: 5173, proxy: { '/api': { target: 'http://localhost:8080', ws: true }, '/health': 'http://localhost:8080' }, fs: { allow: [repo] } },
});
