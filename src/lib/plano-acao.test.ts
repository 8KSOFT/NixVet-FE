import { describe, expect, it } from 'vitest';
import { acaoDoPlano } from './plano-acao';

describe('acaoDoPlano', () => {
  const assinante = { status: 'active', billingPlan: 'clinica', hasSubscription: true };

  it('assinante: atual, upgrade e downgrade', () => {
    expect(acaoDoPlano('clinica', assinante)).toBe('atual');
    expect(acaoDoPlano('hospital', assinante)).toBe('upgrade');
    expect(acaoDoPlano('essencial', assinante)).toBe('downgrade');
    expect(acaoDoPlano('clinica', { ...assinante, status: 'overdue' })).toBe('atual');
  });

  it('sem assinatura no Asaas todo plano é assinar', () => {
    expect(acaoDoPlano('clinica', { ...assinante, hasSubscription: false })).toBe('assinar');
    expect(acaoDoPlano('clinica', { ...assinante, status: 'trial' })).toBe('assinar');
    expect(acaoDoPlano('clinica', { hasSubscription: true })).toBe('assinar');
    expect(acaoDoPlano('clinica', null)).toBe('assinar');
  });

  it('plano fora do catálogo (enterprise) não vira upgrade nem downgrade', () => {
    expect(acaoDoPlano('clinica', { ...assinante, billingPlan: 'enterprise' })).toBe('assinar');
  });
});
