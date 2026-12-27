import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  // Tudo num único index.html: abre sem servidor e pode ser publicado como uma página só.
  plugins: [viteSingleFile()],
  build: { chunkSizeWarningLimit: 4000 },
  test: { include: ['testes/**/*.test.ts'] },
});
