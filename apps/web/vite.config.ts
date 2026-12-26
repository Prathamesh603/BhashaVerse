import { defineConfig } from 'vite';
export default defineConfig({ build: { chunkSizeWarningLimit: 4000 }, server: { port: 5173 } });
