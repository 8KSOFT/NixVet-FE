import { expect, test } from '@playwright/test';
import { vigiarFalhas } from './ajuda';

/**
 * Toda tela principal abre sem erro de JavaScript e sem 5xx da API. Pega a quebra que `tsc` e os testes
 * unitários não veem: coluna renomeada no banco, campo que a API deixou de mandar, tradução faltando.
 */
const ROTAS = [
  '/dashboard', '/patients', '/owners', '/calendar', '/medical-records', '/prescriptions', '/exams',
  '/internacoes', '/vaccines', '/bulario', '/followups', '/tasks', '/termos', '/balcao', '/whatsapp', '/ajuda', '/profile',
  '/financeiro', '/financeiro/lancamentos', '/financeiro/contas-pagar', '/financeiro/fluxo-caixa',
  '/financeiro/orcamentos', '/financeiro/receitas', '/financeiro/clientes',
  '/settings', '/settings/hours', '/settings/team', '/settings/produtos', '/settings/specialties',
];

for (const rota of ROTAS) {
  test(`${rota} abre sem quebrar`, async ({ page }) => {
    const falhas = vigiarFalhas(page);
    await page.goto(rota);
    await page.waitForLoadState('networkidle');
    expect(new URL(page.url()).pathname).toBe(rota);
    // Enquanto carrega, a tela pode ter só o esqueleto, sem texto nenhum.
    await expect.poll(async () => (await page.locator('main').innerText()).trim()).not.toBe('');
    const texto = await page.locator('main').innerText();
    // "patients.form.nameLabel" na tela é chave sem tradução.
    expect(texto).not.toMatch(/\b[a-z][A-Za-z]+\.[a-z][A-Za-z]+\.[a-zA-Z]+\b/);
    expect(falhas).toEqual([]);
  });
}
