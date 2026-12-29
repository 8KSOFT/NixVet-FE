import { defineConfig, devices } from '@playwright/test';
import { sessaoDe } from './e2e/ajuda';

/**
 * Testes de ponta a ponta no navegador, contra a stack inteira (front + API + banco).
 *
 * Não sobem a stack sozinhos. Como subir tudo localmente, com um banco só para isso: `e2e/README.md`.
 */
const config = defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  // Cada teste cria os próprios dados, então os arquivos rodam em paralelo. Poucos processos: a API limita
  // requisições por rota e por usuário, e quase todos usam a sessão do admin.
  workers: 2,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    // Sessão do admin gravada pelo setup. Quem precisa de outro papel (ou de nenhum) troca com `test.use`.
    storageState: sessaoDe('admin'),
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
});

export default config;
