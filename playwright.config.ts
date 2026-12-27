import { defineConfig, devices } from '@playwright/test';

/** Joga a versão final (`dist/index.html`) em um navegador de verdade. */
export default defineConfig({
  testDir: 'testes-navegador',
  timeout: 90_000,
  workers: 3,
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4179' },
  webServer: {
    command: 'npm run build && npx vite preview --port 4179 --strictPort',
    url: 'http://localhost:4179',
    reuseExistingServer: false,
  },
  projects: [
    { name: 'computador', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'celular', use: { ...devices['Pixel 7 landscape'] } },
  ],
});
