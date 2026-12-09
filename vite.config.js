import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    allowedHosts: true,
    port: 5173,
    // In API mode set VITE_API_URL=/api — Vite then proxies /api to the
    // Express backend (see backend/), so the browser never needs to know
    // the backend's host. Override with API_PROXY_TARGET if it changes.
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET || 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
