import { randomInt, randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { USUARIOS, alterarPelaApi, criarPelaApi, dados, lerPelaApi, postarNaApi, unico } from './ajuda';

/**
 * Encaixe e criação offline: quem usa é o app, este front ainda não tem tela para isso. Os testes falam direto com a
 * API para garantir que a trava de horário do banco (PV-204) vale também para esses dois caminhos.
 */

/** Meia-noite em Brasília, sempre fora da grade (8h às 18h), num dia sorteado para as rodadas não se esbarrarem. */
function madrugada() {
  const inicio = new Date(Date.now() + randomInt(60, 3000) * 86_400_000);
  inicio.setUTCHours(3, 0, 0, 0);
  return { start_time: inicio.toISOString(), end_time: new Date(inicio.getTime() + 30 * 60_000).toISOString() };
}

async function prepararConsulta(request: APIRequestContext) {
  const { data: vets } = await lerPelaApi<{ data: { id: string; email: string }[] }>(
    request,
    'users/veterinarians?page=1&limit=50',
  );
  const vet = vets.find((v) => v.email === USUARIOS.veterinario.email);
  if (!vet) throw new Error('Veterinário do e2e não apareceu em /users/veterinarians.');
  const pet = await criarPelaApi(request, 'patients', {
    name: unico('Campo'), species: 'Canino', breed: 'SRD', sex: 'Macho', age: 3, weight: 7, no_tutor_reason: 'EMERGENCIA',
  });
  return { patient_id: pet.id, veterinarian_id: vet.id, price: 100, ...madrugada() };
}

async function consultasDe(request: APIRequestContext, patientId: string) {
  const { data } = await lerPelaApi<{ data: { id: string }[] }>(
    request,
    `consultations?patient_id=${patientId}&page=1&limit=50`,
  );
  return data.map((c) => c.id);
}

test('encaixe dispensa a grade, mas não passa por cima de horário ocupado', async ({ request }) => {
  const consulta = await prepararConsulta(request);
  const encaixe = { ...consulta, encaixe: true };

  // Sem encaixe, fora da grade é recusado: prova que o 201 seguinte vem do encaixe.
  expect((await postarNaApi(request, 'consultations', consulta)).status()).toBe(400);
  const primeira = await criarPelaApi(request, 'consultations', encaixe);

  const emCima = await postarNaApi(request, 'consultations', encaixe);
  expect(emCima.status()).toBe(409);
  expect(await emCima.text()).toContain('Conflito de agendamento');

  // PV-204: cancelamento e falta liberam o horário também para o encaixe.
  await alterarPelaApi(request, `consultations/${primeira.id}/cancel`);
  const segunda = await criarPelaApi(request, 'consultations', encaixe);
  await alterarPelaApi(request, `consultations/${segunda.id}/no-show`);
  const terceira = await criarPelaApi(request, 'consultations', encaixe);

  await alterarPelaApi(request, `consultations/${terceira.id}/cancel`);
});

test('consulta offline reenviada devolve a mesma, sem duplicar', async ({ request }) => {
  const id = randomUUID();
  const consulta = { ...(await prepararConsulta(request)), id, encaixe: true };

  // O aparelho reconecta e envia duas vezes ao mesmo tempo.
  const juntas = await Promise.all([1, 2].map(() => postarNaApi(request, 'consultations', consulta)));
  for (const resposta of juntas) expect((await dados<{ id: string }>(resposta)).id).toBe(id);

  // A resposta se perdeu e o aparelho tenta de novo mais tarde.
  expect((await criarPelaApi(request, 'consultations', consulta)).id).toBe(id);
  expect(await consultasDe(request, consulta.patient_id)).toEqual([id]);

  // Cancelada na clínica antes do último reenvio: continua cancelada.
  await alterarPelaApi(request, `consultations/${id}/cancel`);
  const tardia = await criarPelaApi<{ id: string; status: string }>(request, 'consultations', consulta);
  expect(tardia).toMatchObject({ id, status: 'cancelled' });
  expect(await consultasDe(request, consulta.patient_id)).toEqual([id]);
});
