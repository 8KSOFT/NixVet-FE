'use client';

import React from 'react';
import Link from 'next/link';
import { useTranslation } from '@/hooks/useTranslation';
import { ChevronRight, CreditCard } from 'lucide-react';
import { usePodeGerirAssinatura } from '@/hooks/usePodeGerirAssinatura';
import { usePlanText } from '@/lib/i18n/plans';
import { PLAN_BY_ID, type PlanId } from '@/lib/plans';
import { cn } from '@/lib/utils';

interface Props {
  billingPlan: string | null;
  collapsed: boolean;
  blocked?: boolean;
  onNavigate?: () => void;
}

/** Rodapé do menu: mostra o plano e leva à tela onde ele é visto e trocado. */
export function AtalhoDoPlano({ billingPlan, collapsed, blocked, onNavigate }: Props) {
  const { t } = useTranslation('common');
  const planText = usePlanText();
  // `undefined` antes do cliente: plano e papel não existem no HTML do servidor.
  const podeGerir = usePodeGerirAssinatura();
  if (!podeGerir) return null;

  const plano = billingPlan ? PLAN_BY_ID[billingPlan as PlanId] : undefined;
  const rotulo = plano ? t('billing.shortcut.plan', { plan: planText(plano).name }) : t('billing.shortcut.choose');

  return (
    <div className="shrink-0 border-t border-white/5 px-4 py-2">
      <Link
        href={blocked ? '/billing/upgrade' : '/settings/billing'}
        onClick={() => onNavigate?.()}
        title={rotulo}
        className={cn(
          'flex items-center gap-2 rounded-wa bg-white/10 px-3 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-white/20',
          collapsed && 'justify-center px-0',
        )}
      >
        <CreditCard className="size-4 shrink-0" aria-hidden />
        {collapsed ? (
          <span className="sr-only">{rotulo}</span>
        ) : (
          <>
            <span className="flex-1 truncate">{rotulo}</span>
            <ChevronRight className="size-3.5 shrink-0 opacity-70" aria-hidden />
          </>
        )}
      </Link>
    </div>
  );
}
