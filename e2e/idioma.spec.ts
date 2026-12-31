import { expect, test } from '@playwright/test';
import en from '../src/locales/en/common.json';
import es from '../src/locales/es/common.json';
import { vigiarFalhas } from './ajuda';

/**
 * Com inglês ou espanhol salvo, a página abre em português (o HTML do servidor) e traduz em seguida, sem o
 * React #418. O motivo está em src/hooks/useTranslation.tsx. As telas daqui davam o erro em toda abertura.
 */
const TELAS = [
  { rota: '/owners', titulo: (l: typeof en) => l.owners.title },
  { rota: '/medical-records', titulo: (l: typeof en) => l.medicalRecords.title },
  { rota: '/balcao', titulo: (l: typeof en) => l.balcao.title },
  { rota: '/profile', titulo: (l: typeof en) => l.profile.title },
];

for (const [idioma, textos] of [['en', en], ['es', es as unknown as typeof en]] as const) {
  test(`app em ${idioma} abre traduzido e sem erro`, async ({ page }) => {
    const falhas = vigiarFalhas(page);
    await page.addInitScript((l) => localStorage.setItem('nixvet-lang', l), idioma);
    for (const { rota, titulo } of TELAS) {
      await page.goto(rota);
      await expect(page.locator('main').getByText(titulo(textos), { exact: true }).first()).toBeVisible();
      expect(falhas, rota).toEqual([]);
    }
  });
}
