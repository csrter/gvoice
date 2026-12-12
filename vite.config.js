import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Build output goes to ./dist and is loaded by Electron over file://
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
