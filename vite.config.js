import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveTheme } from './src/theme.js';

const theme = resolveTheme(process.env.GHOST_RELAY_THEME);
const apiTarget = `http://127.0.0.1:${process.env.PORT ?? 8080}`;

export default defineConfig({
  server: { proxy: { '/api': apiTarget } },
  preview: { proxy: { '/api': apiTarget } },
  plugins: [
    react(),
    {
      name: 'ghost-relay-theme',
      transformIndexHtml(html) {
        return html
          .replace('__APP_THEME__', theme.name)
          .replace('__APP_THEME_COLOR__', theme.color);
      },
    },
  ],
});
