#!/usr/bin/env node
/**
 * Deploy local: roda os testes nesta máquina e, só se passarem, chama o
 * webhook da 8khost. Substitui o job `deploy` do GitHub Actions, que a
 * 8KSOFT deixou de usar.
 *
 * Uso:
 *   EIGHTK_WEBHOOK_URL=... EIGHTK_WEBHOOK_TOKEN=... node scripts/deploy.mjs
 *
 * A 8khost faz o clone do SHA enviado, então ele já tem de estar no
 * `origin/main`: o script recusa árvore suja, branch diferente de `main` e
 * commit ainda não enviado.
 *
 * O contrato do webhook é o mesmo do GitHub: evento `push`, corpo com
 * `ref`/`after`, HMAC-SHA256 do corpo com o token.
 */
import { createHmac } from 'node:crypto';
import { execSync } from 'node:child_process';

// Checagens deste repositório, na ordem: as mesmas que o CI fazia. O build
// só prova que compila; a URL que não resolve garante que nada dele fale
// com ambiente real (a 8khost faz o build de verdade com o Vault).
const CHECAGENS = [
  'npx tsc --noEmit',
  'npx eslint . --max-warnings=63',
  'npm run test:coverage',
  'npm run build',
];
const AMBIENTE = {
  NEXT_PUBLIC_API_URL: 'https://api.ci.invalid',
  NEXT_TELEMETRY_DISABLED: '1',
};

const sh = (cmd) => execSync(cmd, { encoding: 'utf8' }).trim();

function falhar(msg) {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
}

const { EIGHTK_WEBHOOK_URL: url, EIGHTK_WEBHOOK_TOKEN: token } = process.env;
if (!url || !token) falhar('defina EIGHTK_WEBHOOK_URL e EIGHTK_WEBHOOK_TOKEN.');

if (sh('git rev-parse --abbrev-ref HEAD') !== 'main') falhar('deploy só da main.');
if (sh('git status --porcelain')) falhar('há alterações não commitadas.');
sh('git fetch -q origin main');
const sha = sh('git rev-parse HEAD');
if (sha !== sh('git rev-parse origin/main'))
  falhar('HEAD diferente de origin/main: faça pull/push antes.');

for (const cmd of CHECAGENS) {
  console.log(`\n▶ ${cmd}`);
  try {
    execSync(cmd, {
      stdio: 'inherit',
      env: { ...process.env, ...AMBIENTE },
    });
  } catch {
    falhar(`falhou: ${cmd} — deploy cancelado.`);
  }
}

const msg = sh('git log -1 --format=%s');
const body = JSON.stringify({
  ref: 'refs/heads/main',
  after: sha,
  head_commit: { id: sha, message: msg },
});
const sig = 'sha256=' + createHmac('sha256', token).update(body).digest('hex');

const resp = await fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-github-event': 'push',
    'x-github-delivery': `local-${Date.now()}`,
    'x-hub-signature-256': sig,
  },
  body,
});
console.log(`\n${resp.status} ${await resp.text()}`);
if (resp.status !== 200 && resp.status !== 201) falhar('a 8khost recusou o deploy.');
console.log(`✓ deploy de ${sha.slice(0, 7)} disparado.`);
