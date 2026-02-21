import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    void mode;
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        // Proxy Codeforces API to avoid browser CORS issues.
        proxy: {
          '/api/cf': {
            target: 'https://codeforces.com',
            changeOrigin: true,
            secure: true,
            rewrite: (p) => p.replace(/^\/api\/cf/, '/api'),
          },
          '/api/vjudge': {
            target: 'https://vjudge.net',
            changeOrigin: true,
            secure: true,
            rewrite: (p) => p.replace(/^\/api\/vjudge/, ''),
          },
        },
      },
      plugins: [react()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
