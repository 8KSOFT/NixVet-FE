import { chromium, type APIRequestContext, type Browser } from '@playwright/test';
import {
  SENHA, USUARIOS, criarPelaApi, entrar, exigirSenha, lerPelaApi, sessaoDe, type Papel,
} from './ajuda';
import { abrirCorreio } from './correio';

/**
 * Deixa a clínica de teste pronta e grava uma sessão por papel. Idempotente: o que já existe é mantido.
 *
 * Admin de clínica sem horário e sem tipo de atendimento é mandado para o cadastro guiado em toda tela,
 * e o seed cria a DEMO sem os dois.
 */
export default async function globalSetup() {
  exigirSenha();
  const correio = await abrirCorreio(Number(process.env.E2E_SMTP_PORT ?? 1026));
  const navegador = await chromium.launch();
  try {
    await gravarSessao(navegador, 'admin', prepararClinica);
    await gravarSessao(navegador, 'veterinario');
    await gravarSessao(navegador, 'recepcao');
  } catch (erro) {
    correio.close();
    throw erro;
  } finally {
    await navegador.close();
  }
  return () => {
    correio.close();
  };
}

async function gravarSessao(navegador: Browser, papel: Papel, antes?: (api: APIRequestContext) => Promise<void>) {
  const contexto = await navegador.newContext({
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    locale: 'pt-BR',
  });
  // Sem a resposta gravada, o aviso de cookies cobre o rodapé em toda tela.
  await contexto.addInitScript(() => localStorage.setItem('nixvet-consent-analytics', 'denied'));
  const pagina = await contexto.newPage();
  const resposta = pagina.waitForResponse((r) => r.url().endsWith('/auth/login') && r.request().method() === 'POST');
  await entrar(pagina, USUARIOS[papel].email, SENHA);
  const login = await resposta;
  if (!login.ok()) {
    const dica = login.status() === 429 ? 'A API aceita 10 logins por minuto: espere e rode de novo.' : 'Confira E2E_PASSWORD.';
    throw new Error(`Login de ${papel} falhou (${login.status()}). ${dica}`);
  }
  if (antes) {
    await antes(contexto.request);
    await pagina.goto('/dashboard');
  }
  await pagina.waitForURL('**/dashboard');
  await contexto.storageState({ path: sessaoDe(papel) });
  await contexto.close();
}

async function prepararClinica(api: APIRequestContext) {
  const { missing = [] } = await lerPelaApi<{ missing?: string[] }>(api, 'tenants/me/onboarding');
  if (missing.includes('businessHours')) {
    // Todos os dias: o teste da Agenda marca para amanhã, seja qual for o dia da semana.
    await criarPelaApi(api, 'availability/config/business-hours/batch', {
      days: [0, 1, 2, 3, 4, 5, 6], open_time: '08:00', close_time: '18:00', is_closed: false,
    });
  }
  if (missing.includes('appointmentTypes')) {
    await criarPelaApi(api, 'appointment-types', { name: 'Consulta', duration_minutes: 30 });
  }
  if (missing.length > 0) await criarPelaApi(api, 'tenants/me/onboarding/complete');

  const equipe = await todos<{ email: string }>(api, 'users/staff');
  for (const papel of ['veterinario', 'recepcao'] as const) {
    const { email, nome, role } = USUARIOS[papel];
    if (!equipe.some((u) => u.email === email)) {
      await criarPelaApi(api, 'users', { name: nome, email, role, password: SENHA });
    }
  }
  await prepararEscala(api);
}

/** Sem escala, o veterinário não oferece horário nenhum na Agenda. */
async function prepararEscala(api: APIRequestContext) {
  const vera = (await todos<{ id: string; email: string }>(api, 'users/veterinarians')).find((v) => v.email === USUARIOS.veterinario.email);
  if (!vera) throw new Error('Veterinário do e2e não apareceu em /users/veterinarians.');
  const rota = 'availability/config/veterinarian-schedules';
  const escalas = await lerPelaApi<{ user_id: string; day_of_week: number }[]>(api, rota);
  for (let dia = 0; dia < 7; dia++) {
    if (escalas.some((e) => e.user_id === vera.id && e.day_of_week === dia)) continue;
    await criarPelaApi(api, rota, { user_id: vera.id, day_of_week: dia, start_time: '08:00', end_time: '18:00' });
  }
}

/** Todas as páginas de uma lista: cada rodada deixa mais uma conta no banco. */
async function todos<T>(api: APIRequestContext, rota: string): Promise<T[]> {
  const itens: T[] = [];
  for (let pagina = 1; ; pagina++) {
    const { data, totalPages } = await lerPelaApi<{ data: T[]; totalPages: number }>(api, `${rota}?page=${pagina}&limit=50`);
    itens.push(...data);
    if (pagina >= totalPages) return itens;
  }
}
