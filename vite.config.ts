import { existsSync, readdirSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const artDir = new URL('./public/art/diary/', import.meta.url);
export default defineConfig({
  plugins: [react()],
  define: {
    __DIARY_ART__: JSON.stringify(
      existsSync(artDir) ? readdirSync(artDir).filter((name) => name.endsWith('.png')) : [],
    ),
  },
});
