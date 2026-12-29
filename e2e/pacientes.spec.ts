import { expect, test } from '@playwright/test';
import { buscarEEscolher, cpfValido, criarPelaApi, escolher, unico, vigiarFalhas } from './ajuda';

test('cadastra o responsável com CEP e, para ele, um paciente que aparece na busca', async ({ page }) => {
  const falhas = vigiarFalhas(page);
  // O CEP é consultado num serviço externo: aqui a resposta é fixa.
  await page.route('https://viacep.com.br/**', (rota) =>
    rota.fulfill({ json: { cep: '01001-000', logradouro: 'Praça da Sé', bairro: 'Sé', localidade: 'São Paulo', uf: 'SP' } }),
  );
  const tutor = unico('Tutora');
  const pet = unico('Rex');

  await page.goto('/owners');
  await page.getByRole('button', { name: 'Novo Responsável' }).click();
  let dialogo = page.getByRole('dialog');
  await dialogo.getByLabel('Nome *').fill(tutor);
  await dialogo.getByLabel('CPF *').fill(cpfValido());
  await dialogo.getByLabel('Telefone *').pressSequentially('11912345678');
  await expect(dialogo.getByLabel('Telefone *')).toHaveValue('(11) 91234-5678');
  await dialogo.getByLabel('Email *').fill('tutora@exemplo.com');
  await dialogo.getByLabel('CEP *').pressSequentially('01001000');
  await dialogo.getByRole('button', { name: 'Buscar' }).click();
  await expect(dialogo.getByLabel('Cidade *')).toHaveValue('São Paulo');
  await expect(dialogo.getByLabel('Bairro *')).toHaveValue('Sé');
  await dialogo.getByLabel('Número *').fill('10');
  await dialogo.getByRole('button', { name: 'Criar' }).click();
  await expect(dialogo).toBeHidden();

  await page.goto('/patients');
  await page.getByRole('button', { name: 'Novo Paciente' }).click();
  dialogo = page.getByRole('dialog');
  await dialogo.getByLabel('Nome *').fill(pet);
  await dialogo.getByText('Informar responsável').click();
  await buscarEEscolher(page, dialogo, 'Selecione o responsável *', tutor);
  await escolher(page, dialogo, 'Espécie *', /^canino/i);
  await dialogo.getByPlaceholder('Digite a raça (mín. 3 letras)').fill('Labrador');
  await dialogo.getByRole('button', { name: /^labrador/i }).first().click();
  await dialogo.getByLabel('Idade (anos) *').fill('3');
  await dialogo.getByLabel('Peso (kg) *').fill('12.5');
  await escolher(page, dialogo, 'Sexo *', /^macho/i);
  await dialogo.getByRole('button', { name: 'Criar' }).click();
  await expect(dialogo).toBeHidden();

  // Criar já abre o atendimento do paciente novo.
  await expect(page).toHaveURL(/\/medical-records\/prontuario\//);
  await expect(page.getByText(pet).first()).toBeVisible();

  await page.goto('/patients');
  await page.getByPlaceholder('Buscar por nome ou nº do chip...').fill(pet);
  const linha = page.getByRole('row').filter({ hasText: pet });
  await expect(linha).toContainText(tutor);
  expect(falhas).toEqual([]);
});

test('formulário vazio aponta os campos obrigatórios e não cria nada', async ({ page }) => {
  await page.goto('/patients');
  await page.getByRole('button', { name: 'Novo Paciente' }).click();
  const dialogo = page.getByRole('dialog');
  let criou = false;
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/patients')) criou = true;
  });
  await dialogo.getByRole('button', { name: 'Criar' }).click();
  await expect(dialogo.getByText('Obrigatório', { exact: true }).first()).toBeVisible();
  await expect(dialogo).toBeVisible();
  expect(criou).toBe(false);
});

test('busca sem resultado mostra o aviso de vazio', async ({ page, request }) => {
  await criarPelaApi(request, 'patients', {
    name: unico('Mia'), species: 'Felino', breed: 'SRD', sex: 'Fêmea', age: 2, weight: 4, no_tutor_reason: 'ABANDONO',
  });
  await page.goto('/patients');
  await page.getByPlaceholder('Buscar por nome ou nº do chip...').fill('zzzz-ninguem');
  await expect(page.getByText('Nenhum paciente encontrado para "zzzz-ninguem".')).toBeVisible();
});
