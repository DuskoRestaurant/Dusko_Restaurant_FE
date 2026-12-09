import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
// Output keeps the pre-migration path (staff-app/dist) so Vercel's Output Directory setting
// does not have to change. It can later point at apps/staff/dist and drop this.
export default defineConfig({
  plugins: [react()],
  // Staff and customer read .env from their own folder, as before the move.
  build: { outDir: fileURLToPath(new URL('../../staff-app/dist', import.meta.url)), emptyOutDir: true },
  server: { proxy: { '/api': { target: 'http://localhost:8080', ws: true } }, fs: { allow: [repo] } },
});
