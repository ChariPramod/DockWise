import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// The browser calls the API at VITE_API_BASE (default http://127.0.0.1:8000, which the
// backend's CORS settings allow from http://localhost:5173). Set VITE_API_BASE=/ to call
// the same origin instead: `npm run dev` and `npm run preview` then forward /api to
// DOCKWISE_API_PROXY, so no CORS setup is needed whatever port the page is served on.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.DOCKWISE_API_PROXY || 'http://127.0.0.1:8000';
  const proxy = { '/api': { target, changeOrigin: true } };

  return {
    plugins: [react()],
    server: { port: 5173, proxy },
    preview: { port: 4173, proxy },
    build: {
      sourcemap: true,
      rollupOptions: {
        output: {
          // Keep the two big libraries in their own long-lived chunks.
          manualChunks: {
            leaflet: ['leaflet', 'react-leaflet'],
            recharts: ['recharts'],
          },
        },
      },
    },
  };
});
