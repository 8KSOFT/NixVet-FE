import { randomInt } from 'node:crypto';
import { expect, type APIRequestContext, type APIResponse, type Locator, type Page } from '@playwright/test';

export const TENANT = process.env.E2E_TENANT ?? 'DEMO';
export const SENHA = process.env.E2E_PASSWORD ?? '';
export const API = (process.env.E2E_API_URL ?? 'http://localhost:8537/api').replace(/\/+$/, '');

/** Papéis com sessão pronta. Veterinário e recepção são criados pelo setup, com a mesma senha do admin. */
export const USUARIOS = {
  admin: { email: process.env.E2E_EMAIL ?? 'admin@nixvet.com', nome: 'Administrador', role: 'admin' },
  veterinario: { email: 'vet.e2e@exemplo.com', nome: 'Vera E2E', role: 'veterinarian' },
  recepcao: { email: 'recepcao.e2e@exemplo.com', nome: 'Rita E2E', role: 'reception' },
} as const;
export type Papel = keyof typeof USUARIOS;

/** Sessão gravada uma vez pelo setup e reaproveitada: a API aceita só 10 logins por minuto. */
export const sessaoDe = (papel: Papel) => `e2e/.auth/${papel}.json`;
export const SEM_SESSAO = { cookies: [], origins: [] };

/** Abaixo de 1200 px o projeto é "mobile". */
export const CELULAR = { width: 375, height: 812 };

/** Falha cedo e com mensagem clara, em vez de um 401 misterioso no meio do teste. */
export function exigirSenha() {
  if (!SENHA) {
    throw new Error('Defina E2E_PASSWORD (a mesma SEED_ADMIN_PASSWORD usada para criar o admin do tenant DEMO).');
  }
}

/**
 * Abre o login e espera a tela responder. O nome da marca só aparece depois que o JavaScript assume;
 * antes disso, o que se digita é apagado.
 */
export async function abrirLogin(page: Page) {
  await page.goto('/login');
  await expect(page.locator('h1')).toBeVisible();
}

/** Login pela tela. Só o setup e os testes de autenticação usam. */
export async function entrar(page: Page, email: string, senha: string) {
  await abrirLogin(page);
  await page.locator('input[name="tenantCode"]').fill(TENANT);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(senha);
  await page.locator('button[type="submit"]').click();
}

/** Corpo de uma resposta da API já sem o envelope `{ success, message, data }`; erro vira exceção legível. */
export async function dados<T>(resposta: APIResponse): Promise<T> {
  if (!resposta.ok()) throw new Error(`${resposta.status()} em ${resposta.url()}: ${await resposta.text()}`);
  const corpo = await resposta.json();
  return (corpo?.data ?? corpo) as T;
}

/** POST direto na API com a sessão da página: prepara dado sem depender de outra tela. */
export async function criarPelaApi<T = { id: string }>(req: APIRequestContext, rota: string, data?: unknown): Promise<T> {
  return dados<T>(await postarNaApi(req, rota, data));
}

/** O mesmo POST com a resposta crua, para conferir uma recusa. */
export async function postarNaApi(req: APIRequestContext, rota: string, data?: unknown): Promise<APIResponse> {
  return req.post(`${API}/${rota}`, { headers: await cabecalhos(req), data });
}

export async function alterarPelaApi<T = unknown>(req: APIRequestContext, rota: string, data?: unknown): Promise<T> {
  return dados<T>(await req.patch(`${API}/${rota}`, { headers: await cabecalhos(req), data }));
}

export async function lerPelaApi<T>(req: APIRequestContext, rota: string): Promise<T> {
  return dados<T>(await req.get(`${API}/${rota}`, { headers: await cabecalhos(req) }));
}

async function cabecalhos(req: APIRequestContext): Promise<Record<string, string>> {
  const { cookies } = await req.storageState();
  const valor = (nome: string) => cookies.find((c) => c.name === nome)?.value ?? '';
  return { 'x-csrf-token': valor('nixvet_csrf'), 'x-tenant-id': valor('nixvet_tenant_id') };
}

/**
 * Registra o que uma página não deveria fazer: erro de JavaScript não tratado e resposta 5xx da API.
 * Confira no fim do teste com `expect(falhas).toEqual([])`.
 */
export function vigiarFalhas(page: Page): string[] {
  const falhas: string[] = [];
  page.on('pageerror', (e) => falhas.push(`erro de JS: ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 500) falhas.push(`HTTP ${r.status()} em ${r.request().method()} ${new URL(r.url()).pathname}`);
  });
  return falhas;
}

/**
 * Botão que abre a lista de um campo (`Select` ou busca), pelo rótulo. Esses campos ainda não ligam o
 * `<label>` ao botão, então `getByLabel` não os encontra.
 */
export function lista(raiz: Page | Locator, rotulo: string): Locator {
  return raiz.locator('label').filter({ hasText: rotulo }).locator('..').getByRole('combobox');
}

export async function escolher(page: Page, raiz: Page | Locator, rotulo: string, opcao: string | RegExp) {
  await lista(raiz, rotulo).click();
  await page.getByRole('option', { name: opcao }).first().click();
}

/** Escolhe em um campo com busca no servidor (paciente, responsável). */
export async function buscarEEscolher(page: Page, raiz: Page | Locator, rotulo: string, nome: string) {
  await lista(raiz, rotulo).click();
  await page.locator('[cmdk-input]').fill(nome);
  await page.getByRole('option', { name: nome }).click();
  await expect(lista(raiz, rotulo)).toContainText(nome);
}

/** Nada na página passa da largura da tela. */
export async function semRolagemLateral(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra, 'a página rola para o lado').toBeLessThanOrEqual(0);
}

/** Nome novo a cada chamada: os testes rodam várias vezes sobre o mesmo banco. */
export const unico = (prefixo: string) => `${prefixo} ${Date.now().toString(36)}${randomInt(1000)}`;

/** CPF válido e novo a cada chamada, só dígitos. */
export function cpfValido(): string {
  const d = Array.from({ length: 9 }, () => randomInt(10));
  for (let i = 0; i < 2; i++) {
    const soma = d.reduce((acc, x, k) => acc + x * (d.length + 1 - k), 0);
    const resto = soma % 11;
    d.push(resto < 2 ? 0 : 11 - resto);
  }
  return d.join('');
}
