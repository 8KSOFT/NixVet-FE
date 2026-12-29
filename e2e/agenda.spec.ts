import { expect, test } from '@playwright/test';
import { USUARIOS, alterarPelaApi, buscarEEscolher, criarPelaApi, escolher, lista, unico, vigiarFalhas } from './ajuda';

/** Amanhã no fuso da clínica, no formato do campo de data. */
const amanha = () => new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

test('agenda uma consulta, abre os detalhes e cancela, liberando o horário', async ({ page, request }) => {
  const falhas = vigiarFalhas(page);
  const pet = unico('Bidu');
  await criarPelaApi(request, 'patients', {
    name: pet, species: 'Canino', breed: 'SRD', sex: 'Macho', age: 4, weight: 9, no_tutor_reason: 'EMERGENCIA',
  });

  await page.goto('/calendar?create=1');
  const dialogo = page.getByRole('dialog');
  await buscarEEscolher(page, dialogo, 'Paciente *', pet);
  await dialogo.locator('input[type="date"]').fill(amanha());
  await escolher(page, dialogo, 'Veterinário *', USUARIOS.veterinario.nome);
  await lista(dialogo, 'Horário disponível *').click();
  const opcao = page.getByRole('option').first();
  const horario = (await opcao.innerText()).trim();
  await opcao.click();
  // Máscara de moeda: os dígitos entram pela direita.
  const valor = dialogo.locator('input[inputmode="decimal"]');
  await valor.pressSequentially('12345');
  await expect(valor).toHaveValue('123,45');

  const criacao = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/consultations'));
  await dialogo.getByRole('button', { name: 'Agendar' }).click();
  expect((await criacao).status()).toBe(201);
  // PV-201: o dia enviado é o escolhido, não o anterior.
  const enviado = (await criacao).request().postDataJSON() as { start_time: string; price: number };
  const [dia, hora] = new Date(enviado.start_time)
    .toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' })
    .split(' ');
  expect(dia).toBe(amanha());
  expect(hora.slice(0, 5)).toBe(horario);
  expect(enviado.price).toBe(123.45);
  await expect(dialogo).toBeHidden();

  // Amanhã pode cair em outro mês: a visão Dia, um passo à frente, serve sempre.
  await page.getByRole('tab', { name: 'Dia' }).click();
  await page.locator('button:has(svg.lucide-chevron-right)').first().click();
  await page.getByText(pet).first().click();
  const detalhes = page.getByRole('dialog');
  await expect(detalhes).toContainText(USUARIOS.veterinario.nome);
  await expect(detalhes).toContainText('Agendada');
  await detalhes.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText('Consulta cancelada.')).toBeVisible();

  // PV-204: a confirmação promete que "o horário fica liberado na agenda". Não basta aparecer na lista,
  // a API precisa aceitar outra consulta nele.
  await page.goto('/calendar?create=1');
  await buscarEEscolher(page, dialogo, 'Paciente *', pet);
  await dialogo.locator('input[type="date"]').fill(amanha());
  await escolher(page, dialogo, 'Veterinário *', USUARIOS.veterinario.nome);
  await escolher(page, dialogo, 'Horário disponível *', horario);
  await valor.pressSequentially('5000');
  const segunda = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/consultations'));
  await dialogo.getByRole('button', { name: 'Agendar' }).click();
  expect((await segunda).status()).toBe(201);
  const { data } = (await (await segunda).json()) as { data: { id: string } };
  expect(falhas).toEqual([]);

  // Devolve o horário, para as rodadas seguintes não esgotarem o dia.
  await alterarPelaApi(request, `consultations/${data.id}/cancel`);
});
