import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    watch: {
      usePolling: true,
    },
    // Forwards local frontend API calls to the NestJS backend on port 3000.
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
