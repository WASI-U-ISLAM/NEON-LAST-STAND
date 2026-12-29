import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    minify: 'esbuild',
    target: ['es2020', 'safari14'],
  },
  server: {
    host: true, // also reachable from phones on the same Wi-Fi
    port: 5173,
    open: false,
  },
  preview: {
    host: true,
    port: 5173,
  },
});
