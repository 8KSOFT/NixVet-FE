import { randomInt } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  USUARIOS, alterarPelaApi, cpfValido, criarPelaApi, lerPelaApi, unico, vigiarFalhas,
} from './ajuda';

/**
 * Relatórios que leem datas e situações direto do banco. Os testes de unidade simulam a resposta do banco e não viram
 * a data chegar em outro formato ("Invalid Date" na tela) nem o óbito contado como alta.
 */

async function criarTutorComPet(request: APIRequestContext) {
  const tutor = unico('Aaa Paga');
  const { id: tutor_id } = await criarPelaApi(request, 'tutors', {
    name: tutor, cpf: cpfValido(), phone: '51999999999', email: 'paga@exemplo.com', cep: '90010-000', address: 'Rua A, 1',
  });
  const pet = await criarPelaApi(request, 'patients', {
    name: unico('Pet'), species: 'Canino', breed: 'SRD', sex: 'Macho', age: 3, weight: 7, tutor_id,
  });
  return { tutor, tutor_id, patient_id: pet.id };
}

async function internar(request: APIRequestContext, patient_id: string, admission_date: string) {
  const { data: vets } = await lerPelaApi<{ data: { id: string; email: string }[] }>(request, 'users/veterinarians?page=1&limit=50');
  const vet = vets.find((v) => v.email === USUARIOS.veterinario.email);
  if (!vet) throw new Error('Veterinário do e2e não apareceu em /users/veterinarians.');
  return criarPelaApi(request, 'hospitalizations', {
    patient_id, veterinarian_id: vet.id, reason: 'Observação', admission_date, payment_source: 'particular',
  });
}

test('financeiro do responsável mostra valores e a data do último pagamento', async ({ page, request }) => {
  const falhas = vigiarFalhas(page);
  const { tutor, tutor_id, patient_id } = await criarTutorComPet(request);
  for (const [dia, valor] of [['2026-11-05', 200.1], ['2026-11-12', 350.25]] as const) {
    const { id } = await internar(request, patient_id, `${dia}T12:00:00Z`);
    await criarPelaApi(request, 'financial-reports/entries', {
      entry_date: `${dia}T12:00:00Z`, type: 'revenue', category: 'hospitalization', payment_source: 'particular',
      payment_method: 'pix', gross_amount: valor, net_amount: valor, reference_type: 'hospitalization', reference_id: id,
      description: 'Internação',
    });
  }
  const gasto = await lerPelaApi<{ ultimo_pagamento: string }>(request, `financial-reports/tutors/${tutor_id}/spending`);
  expect(gasto.ultimo_pagamento).toBe('2026-11-12');

  // A tela não tem busca: a lista responde só com o responsável criado aqui.
  const lista = await lerPelaApi<{ data: { id: string }[] }>(request, `tutors?page=1&limit=20&search=${encodeURIComponent(tutor)}`);
  await page.route(/\/api\/tutors\?/, (rota) => rota.fulfill({ json: { success: true, message: '', data: lista } }));
  await page.goto('/owners');
  // O card do celular também está no HTML, só que oculto.
  const tabela = page.getByRole('table');
  await tabela.getByRole('row').filter({ hasText: tutor }).getByRole('button').first().click();
  const painel = tabela.locator('dl').filter({ hasText: 'Ticket médio' });
  await expect(painel).toContainText('R$ 550,35');
  await expect(painel).toContainText('12/11/2026');
  await tabela.getByRole('button', { name: /histórico/i }).click();
  await expect(tabela.getByText(/05\/11\/2026/)).toBeVisible();
  expect(falhas).toEqual([]);
});

test('ocupação separa alta, transferência e óbito', async ({ page, request }) => {
  // Dia sorteado no passado, para as rodadas não se esbarrarem.
  const inicio = Date.UTC(2000, 0, 1, 12) + randomInt(0, 9000) * 86_400_000;
  const dia = (n: number) => new Date(inicio + n * 86_400_000).toISOString();
  const { patient_id } = await criarTutorComPet(request);
  const ocupacao = () =>
    lerPelaApi<{ outcomes: Record<string, number> }>(
      request,
      `hospitalizations/reports/occupancy?from=${dia(0).slice(0, 10)}&to=${dia(3).slice(0, 10)}`,
    );
  const antes = (await ocupacao()).outcomes;
  let ultima = '';
  for (const discharge_condition of ['improved', 'referred', 'deceased']) {
    const { id } = await internar(request, patient_id, dia(0));
    await alterarPelaApi(request, `hospitalizations/${id}/discharge`, { actual_discharge_date: dia(2), discharge_condition });
    ultima = id;
  }
  const depois = (await ocupacao()).outcomes;
  for (const desfecho of ['discharged', 'transferred', 'deceased']) {
    expect((depois[desfecho] ?? 0) - (antes[desfecho] ?? 0), desfecho).toBe(1);
  }

  // Óbito também é internação encerrada: a conta continua podendo ser gerada.
  await page.goto(`/internacoes/${ultima}`);
  await expect(page.getByText('Óbito').first()).toBeVisible();
  await page.getByRole('tab', { name: /custos/i }).click();
  await expect(page.getByRole('button', { name: /fatura/i })).toBeVisible();
});

test('CPF inválido e microchip repetido dizem o que está errado', async ({ page, request }) => {
  await page.goto('/owners');
  await page.getByRole('button', { name: 'Novo Responsável' }).click();
  let dialogo = page.getByRole('dialog');
  await dialogo.getByLabel('CPF *').pressSequentially('52998224726');
  await dialogo.getByRole('button', { name: 'Criar' }).click();
  await expect(dialogo.getByText('CPF inválido')).toBeVisible();

  const chip = `98${String(Date.now()).slice(-13)}`;
  const dono = unico('Primeiro');
  await criarPelaApi(request, 'patients', {
    name: dono, species: 'Canino', breed: 'SRD', sex: 'Macho', age: 3, weight: 7, no_tutor_reason: 'ABANDONO', chip_number: chip,
  });
  const outro = unico('Segundo');
  await criarPelaApi(request, 'patients', {
    name: outro, species: 'Canino', breed: 'SRD', sex: 'Macho', age: 3, weight: 7, no_tutor_reason: 'ABANDONO',
  });
  await page.goto('/patients');
  await page.getByPlaceholder('Buscar por nome ou nº do chip...').fill(outro);
  await page.getByRole('row').filter({ hasText: outro }).getByRole('button', { name: 'Editar' }).click();
  dialogo = page.getByRole('dialog');
  await dialogo.locator('#chip_number').fill(chip);
  await dialogo.locator('button[type="submit"]').click();
  await expect(page.getByText(`Este microchip já está cadastrado para o paciente ${dono}.`)).toBeVisible();
});
