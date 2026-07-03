import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The dev server proxies /api and the socket.io endpoint to the backend on
// :4000, so the frontend can use same-origin paths in dev and you avoid CORS
// headaches. In production you'll point VITE_API_URL at your deployed API.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:4000', ws: true },
    },
  },
});
