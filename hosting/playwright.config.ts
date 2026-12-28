import { defineConfig } from '@playwright/test';

/** Roda contra os emuladores, pelo `npm run test:navegador`. Um teste por vez: todos usam a mesma base. */
export default defineConfig({
  testDir: 'navegador',
  outputDir: 'test-results',
  workers: 1,
  forbidOnly: true,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5000',
    locale: 'pt-BR',
    // O teste intercepta a página, e o Chrome passa a vê-la como um site da internet, que precisa de
    // permissão para falar com os emuladores nesta máquina.
    permissions: ['local-network-access'],
  },
});
