import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { trocarIdioma } from '@/lib/i18n/instance';
import type { SituacaoNfse as Situacao } from '@/app/types/billing';
import { SituacaoNfse } from './SituacaoNfse';

describe('SituacaoNfse', () => {
  afterEach(async () => {
    await trocarIdioma('pt');
  });

  it.each([
    ['ISSUED', 'NFS-e emitida'],
    ['PROCESSING', 'NFS-e em emissão'],
    ['ERROR', 'Erro na emissão da NFS-e'],
    ['CANCELLED', 'NFS-e cancelada'],
    ['NOT_REQUESTED', 'NFS-e não solicitada'],
    ['AWAITING', 'Aguardando a NFS-e'],
  ] as const)('%s → %s', (status, texto) => {
    render(<SituacaoNfse status={status} />);
    expect(screen.getByText(texto)).toBeInTheDocument();
  });

  it('nota não solicitada mostra o motivo', () => {
    render(<SituacaoNfse status="NOT_REQUESTED" detalhe="Faltam as alíquotas da NFS-e." />);
    expect(screen.getByText('Faltam as alíquotas da NFS-e.')).toBeInTheDocument();
  });

  it('nota emitida não repete motivo antigo', () => {
    render(<SituacaoNfse status="ISSUED" detalhe="erro velho" />);
    expect(screen.queryByText('erro velho')).not.toBeInTheDocument();
  });

  it('situação desconhecida cai em "aguardando", nunca na chave crua', () => {
    render(<SituacaoNfse status={'NOVO' as Situacao} />);
    expect(screen.getByText('Aguardando a NFS-e')).toBeInTheDocument();
  });

  it('traduz em inglês', async () => {
    await trocarIdioma('en');
    render(<SituacaoNfse status="ERROR" />);
    expect(screen.getByText('Service invoice failed')).toBeInTheDocument();
  });
});
