import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/conductor-harmony-rail/',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
