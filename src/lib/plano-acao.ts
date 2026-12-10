import { PLAN_RANK, type PlanId } from '@/lib/plans';

export type AcaoDoPlano = 'atual' | 'assinar' | 'upgrade' | 'downgrade';

interface Situacao {
  status?: string | null;
  billingPlan?: string | null;
  hasSubscription?: boolean;
}

const STATUS_DE_ASSINANTE = ['active', 'overdue', 'read_only'];

/**
 * O que o botão de cada cartão de plano faz. Sem assinatura no Asaas (trial,
 * clínica liberada à mão, cancelada) todo plano é "assinar", o atual
 * inclusive: não há o que trocar.
 */
export function acaoDoPlano(plano: PlanId, s: Situacao | null | undefined): AcaoDoPlano {
  if (!s?.hasSubscription || !STATUS_DE_ASSINANTE.includes(s.status ?? '')) return 'assinar';
  if (s.billingPlan === plano) return 'atual';
  const atual = PLAN_RANK[s.billingPlan as PlanId];
  if (!atual) return 'assinar';
  return PLAN_RANK[plano] > atual ? 'upgrade' : 'downgrade';
}
