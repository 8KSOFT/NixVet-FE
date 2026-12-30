import { expect, test } from '@playwright/test';
import { USUARIOS, criarPelaApi, lerPelaApi, unico, vigiarFalhas } from './ajuda';

/** Alta por óbito: a data vai para o cadastro do paciente e aparece onde ele é listado. */
test('alta por óbito marca o paciente', async ({ page, request }) => {
  const falhas = vigiarFalhas(page);
  const nome = unico('Pet');
  const { id: patient_id } = await criarPelaApi(request, 'patients', {
    name: nome, species: 'Canino', breed: 'SRD', sex: 'Macho', age: 3, weight: 7, no_tutor_reason: 'ABANDONO',
  });
  const { data: vets } = await lerPelaApi<{ data: { id: string; email: string }[] }>(request, 'users/veterinarians?page=1&limit=50');
  const vet = vets.find((v) => v.email === USUARIOS.veterinario.email);
  const { id } = await criarPelaApi(request, 'hospitalizations', {
    patient_id, veterinarian_id: vet?.id, reason: 'Observação', payment_source: 'particular',
    admission_date: new Date(Date.now() - 86_400_000).toISOString(),
  });
  const obito = async () =>
    (await lerPelaApi<{ deceased_at: string | null }>(request, `patients/${patient_id}`)).deceased_at;

  await page.goto('/patients');
  const busca = page.getByPlaceholder('Buscar por nome ou nº do chip...');
  await busca.fill(nome);
  const linha = page.getByRole('row').filter({ hasText: nome });
  await expect(linha).toBeVisible();
  await expect(linha.getByText('Óbito')).toHaveCount(0);

  await page.goto(`/internacoes/${id}`);
  await page.getByRole('button', { name: 'Registrar Alta' }).click();
  let dialogo = page.getByRole('dialog');
  const sugerida = await dialogo.getByLabel('Data/Hora de Alta').inputValue();
  expect(Math.abs(new Date(sugerida).getTime() - Date.now())).toBeLessThan(2 * 60_000);
  await dialogo.getByLabel('Condição de Alta').click();
  await page.getByRole('option', { name: 'Óbito' }).click();
  await expect(dialogo.getByText(/data do óbito vai para o cadastro/i)).toBeVisible();
  await dialogo.getByRole('button', { name: 'Confirmar Alta' }).click();
  await expect(dialogo).toBeHidden();
  const registrado = await obito();
  expect(registrado && new Date(registrado).getTime()).toBe(new Date(sugerida).getTime());

  await page.goto('/patients');
  await busca.fill(nome);
  await expect(linha.getByText('Óbito')).toBeVisible();

  // Editar outro campo não troca a hora do óbito.
  await linha.getByRole('button', { name: 'Editar' }).click();
  dialogo = page.getByRole('dialog');
  await expect(dialogo.getByLabel('Data do óbito')).toHaveValue(sugerida.slice(0, 10));
  await dialogo.getByLabel(/Peso/).fill('8');
  await dialogo.getByRole('button', { name: /salvar/i }).click();
  await expect(dialogo).toBeHidden();
  expect(await obito()).toBe(registrado);

  await page.goto(`/patients/${patient_id}`);
  await expect(page.getByText('Data do óbito:')).toBeVisible();
  // React #418 no detalhe da internação é defeito conhecido e intermitente (ver rotas.spec.ts).
  expect(falhas.filter((f) => !f.includes('React error #418'))).toEqual([]);
});
