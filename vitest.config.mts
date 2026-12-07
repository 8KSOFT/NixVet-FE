import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// `fileURLToPath`, não `new URL().pathname`: no Windows o pathname vira `/D:/...` e o alias quebra.
const src = fileURLToPath(new URL('./src', import.meta.url));

const config = defineConfig({
  resolve: { alias: { '@': src } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    // userEvent digita tecla a tecla; em máquina carregada (CI compartilhado) 5 s é pouco.
    testTimeout: 15_000,
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary', 'lcov'],
      include: ['src/lib/**', 'src/hooks/**', 'src/components/**'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/components/ui/**', 'src/locales/**'],
      // Piso que só sobe (mesmo padrão do teto de lint): ao cobrir mais, aumente o número no mesmo PR.
      // Recalibrado em 07/12/2026 na troca do vitest 3 para o 5: o remapeamento do v8 passou a contar as
      // funções e desvios dos arquivos sem teste (antes ficavam de fora), então os números mudaram de escala.
      // Hoje: statements 23,9%, lines 22,9%, functions 12,6%, branches 38,9% (components/ e hooks/ quase sem
      // teste), lib/ 95,4% (com o teste dos hooks de `lib/i18n/plans.ts`, que antes nem entrava na conta).
      thresholds: {
        statements: 23,
        lines: 22,
        functions: 12,
        branches: 38,
        'src/lib/**': { statements: 94, lines: 94 },
      },
    },
  },
});

export default config;
