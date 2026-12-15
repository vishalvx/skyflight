import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths let the same build run from a project page on
  // GitHub Pages (/skyflight/) and from any static host.
  base: './',
  build: { chunkSizeWarningLimit: 800 },
});
