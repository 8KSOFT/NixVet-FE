# Testes de ponta a ponta

Navegador de verdade contra a stack local inteira (front, API e banco). **Nunca aponte para produção**: os testes
criam responsáveis, pacientes, consultas, contas a pagar e usuários, e trocam senha.

## Preparar uma vez

Use um banco só para isso, para não misturar com o de desenvolvimento. Os comandos rodam no Git Bash, na pasta do
`NixVet-BE`, com os contêineres `nixvet_postgres` e `nixvet_redis` no ar e o `.env` local de sempre.

```bash
export DB_NAME=nixvet_e2e SEED_ADMIN_PASSWORD='escolha-uma-senha'
docker exec nixvet_postgres createdb -U postgres nixvet_e2e
npx sequelize db:migrate --env development
npx sequelize db:seed:all --env development
node -r dotenv/config database/ensure-schema.js
# Contas a pagar exige o plano Clínica.
docker exec nixvet_postgres psql -U postgres -d nixvet_e2e -c "update tenants set billing_plan='clinica' where code='DEMO'"
```

No front: `npx playwright install chromium`.

## Rodar

```bash
# API, em NixVet-BE (depois de `npm run build`). Turnstile vazio libera o login; 1026 é o correio de teste.
DB_NAME=nixvet_e2e REDIS_DB=5 SMTP_HOST=localhost SMTP_PORT=1026 TURNSTILE_SECRET_KEY= node dist/main

# Front, neste repositório (depois de `npm run build`)
npx next start -p 3000

# Testes
E2E_PASSWORD='a-senha-do-seed' npm run test:e2e
E2E_PASSWORD='a-senha-do-seed' npm run test:e2e -- agenda   # um arquivo só
```

| Variável | Padrão |
| --- | --- |
| `E2E_PASSWORD` | obrigatória, a mesma `SEED_ADMIN_PASSWORD` |
| `E2E_BASE_URL` | `http://localhost:3000` |
| `E2E_API_URL` | `http://localhost:8537/api` |
| `E2E_TENANT` / `E2E_EMAIL` | `DEMO` / `admin@nixvet.com` |
| `E2E_SMTP_PORT` | `1026` |

## Como funciona

- `global-setup.ts` prepara a clínica (horário, tipo de atendimento, equipe, escala do veterinário) e grava uma sessão
  por papel em `e2e/.auth/`. Pode rodar quantas vezes quiser sobre o mesmo banco.
- `correio.ts` recebe os e-mails que a API envia, para o teste ler o código de "esqueci a senha". Nada sai da máquina.
- Cada teste cria os próprios dados, com nome único (`unico()`), e não depende da ordem.

## Cuidados

- A API aceita **10 logins por minuto e 60 por hora por IP**. Teste novo usa a sessão pronta
  (`test.use({ storageState: sessaoDe('recepcao') })`); login pela tela só em `auth.spec.ts`.
- Antes de digitar no login, espere a tela responder (`abrirLogin`): o que é digitado antes de o JavaScript assumir é
  apagado.
- O limite geral é de 30 requisições por 10 segundos, por rota e usuário: repetir um teste em sequência
  (`--repeat-each`) pode dar 429 sem haver defeito.
- `<label>` de `Select` e de campo com busca não está ligado ao botão: use `escolher()` e `buscarEEscolher()`.
