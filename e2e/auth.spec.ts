import { expect, test } from '@playwright/test';
import { SEM_SESSAO, SENHA, TENANT, USUARIOS, abrirLogin, criarPelaApi, entrar, sessaoDe, unico } from './ajuda';
import { codigoRecebido } from './correio';

// Estes testes entram pela tela, então descartam a sessão do setup.
test.use({ storageState: SEM_SESSAO });

/** Conferir ou gravar senha é caro de propósito e leva segundos em máquina ocupada. */
const SENHA_LENTA = { timeout: 30_000 };

test('senha errada mostra o motivo e continua no login', async ({ page }) => {
  await entrar(page, USUARIOS.admin.email, 'senha-errada-123');
  await expect(page.getByText(/credenciais inv[aá]lidas/i)).toBeVisible(SENHA_LENTA);
  await expect(page).toHaveURL(/\/login/);
});

test('login leva ao dashboard, sobrevive a recarregar e não deixa token nem e-mail ao alcance de script', async ({ page }) => {
  await entrar(page, USUARIOS.admin.email, SENHA);
  await expect(page).toHaveURL(/\/dashboard/, SENHA_LENTA);
  await expect(page.getByText(`Bem-vindo, ${USUARIOS.admin.nome}!`)).toBeVisible();

  const guardado = await page.evaluate(() => ({ local: JSON.stringify(localStorage), cookies: document.cookie }));
  expect(guardado.local).toContain(USUARIOS.admin.nome);
  expect(guardado.local).not.toContain(USUARIOS.admin.email);
  expect(guardado.local).not.toMatch(/eyJ[\w-]+\./);
  expect(guardado.cookies).not.toMatch(/nixvet_(access|refresh)/);

  await page.reload();
  await expect(page.getByRole('heading').first()).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard/, SENHA_LENTA);
});

test.describe('antes de o JavaScript carregar', () => {
  test.use({ javaScriptEnabled: false });

  test('enviar o login não põe a senha no endereço da página', async ({ page }) => {
    await page.goto('/login');
    await page.locator('input[name="tenantCode"]').fill(TENANT);
    await page.locator('input[name="email"]').fill('ninguem@exemplo.com');
    await page.locator('input[name="password"]').fill('nao-e-uma-senha');
    const envio = page.waitForRequest((r) => r.isNavigationRequest());
    await page.locator('button[type="submit"]').click();
    expect((await envio).url()).not.toContain('nao-e-uma-senha');
  });
});

test('tela interna sem sessão cai no login', async ({ page }) => {
  await page.goto('/patients');
  await expect(page).toHaveURL(/\/login/);
});

test('esqueci a senha: o código do e-mail troca a senha e a antiga deixa de valer', async ({ page, browser }) => {
  const email = `${unico('reset').replace(' ', '.')}@exemplo.com`;
  const nova = `${SENHA}-nova`;
  const admin = await browser.newContext({ storageState: sessaoDe('admin') });
  await criarPelaApi(admin.request, 'users', { name: 'Conta Reset', email, role: 'reception', password: SENHA });
  await admin.close();

  await abrirLogin(page);
  await page.getByRole('link', { name: 'Esqueceu sua senha?' }).click();
  await page.getByLabel('Código da clínica').fill(TENANT);
  await page.getByLabel('E-mail').fill(email);
  await page.getByRole('button', { name: 'Enviar código' }).click();
  await expect(page.getByRole('heading', { name: 'Criar nova senha' })).toBeVisible();
  const codigo = await codigoRecebido(email);

  // Senhas diferentes param na tela, sem gastar o código.
  await page.getByLabel('Código de 6 dígitos').fill(codigo);
  await page.getByLabel('Nova senha', { exact: true }).fill(nova);
  await page.getByLabel('Confirme a nova senha').fill('outra-coisa-9');
  await page.getByRole('button', { name: 'Redefinir senha' }).click();
  await expect(page.getByText('As senhas não conferem.')).toBeVisible();

  // Código errado mostra o motivo que veio da API.
  await page.getByLabel('Confirme a nova senha').fill(nova);
  await page.getByLabel('Código de 6 dígitos').fill(codigo === '000000' ? '111111' : '000000');
  await page.getByRole('button', { name: 'Redefinir senha' }).click();
  await expect(page.getByText(/Código inválido ou expirado/)).toBeVisible();

  await page.getByLabel('Código de 6 dígitos').fill(codigo);
  await page.getByRole('button', { name: 'Redefinir senha' }).click();
  await expect(page).toHaveURL(/\/login/, SENHA_LENTA);

  await entrar(page, email, SENHA);
  await expect(page.getByText(/credenciais inv[aá]lidas/i)).toBeVisible(SENHA_LENTA);
  await entrar(page, email, nova);
  await expect(page).toHaveURL(/\/dashboard/, SENHA_LENTA);
});
