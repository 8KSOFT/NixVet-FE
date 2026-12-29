import { expect, test } from '@playwright/test';
import { CELULAR, criarPelaApi, semRolagemLateral, sessaoDe, unico } from './ajuda';

const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

test('Contas a pagar: cards no celular, tabela no desktop (PV-217)', async ({ page, request }) => {
  const descricao = unico('Aluguel');
  await criarPelaApi(request, 'payables', { description: descricao, category: 'rent', due_date: hoje(), amount: 1234.5 });

  await page.setViewportSize(CELULAR);
  await page.goto('/financeiro/contas-pagar');
  const card = page.locator('div.rounded-lg').filter({ hasText: descricao }).filter({ has: page.locator('dl') }).last();
  await expect(card).toBeVisible();
  await expect(card).toContainText('1.234,50');
  await expect(card).toContainText('Pendente');
  await expect(page.getByRole('table')).toBeHidden();
  await semRolagemLateral(page);

  await card.getByRole('button', { name: 'Pagar' }).click();
  await expect(page.getByRole('dialog')).toContainText(descricao);
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 1200, height: 800 });
  await expect(page.getByRole('row').filter({ hasText: descricao })).toBeVisible();
  await expect(card).toBeHidden();
});

test.describe('barra de ações no rodapé (PV-224)', () => {
  test('admin: quatro atalhos e "Mais"; some no desktop e nas telas que usam o rodapé', async ({ page }) => {
    await page.setViewportSize(CELULAR);
    await page.goto('/dashboard');
    const barra = page.getByRole('navigation', { name: 'Ações rápidas' });
    await expect(barra.getByRole('button')).toHaveText(['Agenda', 'Paciente', 'Atendimento', 'Receita', 'Mais']);
    await semRolagemLateral(page);

    await barra.getByRole('button', { name: 'Mais' }).click();
    const folha = page.getByRole('dialog');
    await expect(folha.getByRole('button', { name: 'Novo Responsável' })).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Nova Tarefa' })).toBeVisible();
    await page.keyboard.press('Escape');

    await barra.getByRole('button', { name: 'Agenda' }).click();
    await expect(page.getByRole('dialog', { name: 'Agendar Consulta' })).toBeVisible();

    for (const rota of ['/balcao', '/whatsapp']) {
      await page.goto(rota);
      await expect(page.locator('main')).toBeVisible();
      await expect(barra).toHaveCount(0);
    }
    await page.goto('/dashboard');
    await expect(barra).toBeVisible();
    await page.setViewportSize({ width: 1200, height: 800 });
    await expect(barra).toBeHidden();
  });

  test.describe('recepção', () => {
    test.use({ storageState: sessaoDe('recepcao'), viewport: CELULAR });

    test('só vê o que pode usar', async ({ page }) => {
      await page.goto('/dashboard');
      const barra = page.getByRole('navigation', { name: 'Ações rápidas' });
      await expect(barra.getByRole('button', { name: 'Agenda' })).toBeVisible();
      await expect(barra.getByRole('button', { name: /Receita|Atendimento/ })).toHaveCount(0);
      await barra.getByRole('button', { name: 'Mais' }).click();
      await expect(page.getByRole('dialog').getByRole('button', { name: /Prescrição|Atendimento|Equipe/ })).toHaveCount(0);
    });
  });
});
