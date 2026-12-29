import { expect, test } from '@playwright/test';
import { sessaoDe } from './ajuda';

/** Produtos abre sem a permissão de Configurações; o resto de Configurações continua fechado (PV-190, PV-203). */
for (const papel of ['veterinario', 'recepcao'] as const) {
  test.describe(papel, () => {
    test.use({ storageState: sessaoDe(papel) });

    test('abre Produtos e é barrado em Equipe', async ({ page }) => {
      await page.goto('/settings/produtos');
      await expect(page.getByRole('heading', { name: /Produtos/ }).first()).toBeVisible();
      await expect(page).toHaveURL(/\/settings\/produtos/);

      await page.goto('/settings/team');
      await expect(page).toHaveURL(/\/dashboard/);
    });
  });
}

test.describe('recepção no Balcão', () => {
  test.use({ storageState: sessaoDe('recepcao') });

  test('o botão Estoque abre a gestão de produtos', async ({ page }) => {
    await page.goto('/balcao');
    await page.getByRole('link', { name: 'Estoque' }).click();
    await expect(page).toHaveURL(/\/settings\/produtos/);
    await expect(page.getByRole('heading', { name: /Produtos/ }).first()).toBeVisible();
  });
});
