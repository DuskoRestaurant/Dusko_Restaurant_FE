import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Component tests (React). Pure-function tests stay on node --test in tests/*.test.js.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['apps/**/*.test.{js,jsx}', 'packages/**/*.test.{js,jsx}'],
    setupFiles: ['./tests/vitest.setup.js'],
    css: false,
  },
});
