import { defineConfig } from 'vite';

// Base relativa perquè la build es pugui servir des de qualsevol subdirectori.
export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
  },
  build: {
    assetsInlineLimit: 0,
  },
});
